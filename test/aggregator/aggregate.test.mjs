import assert from 'node:assert/strict';
import { copyFile, mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { FILES, aggregate } from '../../src/aggregator/aggregate.mjs';

const dataDir = fileURLToPath(new URL('../../src/data/', import.meta.url));

async function copyInputs(t) {
  const directory = await mkdtemp(join(tmpdir(), 'aggregate-real-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  for (const name of ['rss', 'patreon', 'videos', 'playlists', 'catalog', 'rubricCatalog']) {
    try {
      await copyFile(join(dataDir, FILES[name]), join(directory, FILES[name]));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      t.skip(`Quelldatei fehlt: ${FILES[name]}`);
      return null;
    }
  }
  for (const name of ['themen', 'decisions', 'baseline']) {
    try {
      await copyFile(join(dataDir, FILES[name]), join(directory, FILES[name]));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  return directory;
}

test('Aggregation: reale Quelldaten werden offline und reproduzierbar ausgewertet', async t => {
  const directory = await copyInputs(t);
  if (!directory) return;

  const originalFetch = globalThis.fetch;
  globalThis.fetch = () => { throw new Error('Unerwarteter Netzwerkzugriff'); };
  t.after(() => { globalThis.fetch = originalFetch; });
  const logs = [];
  const options = { dataDir: directory, now: new Date(), log: message => logs.push(message) };
  const first = await aggregate(options);
  const second = await aggregate(options);
  const saved = JSON.parse(await readFile(join(directory, FILES.aggregated), 'utf8'));
  const review = JSON.parse(await readFile(join(directory, FILES.chaptersReview), 'utf8'));

  await t.test('Aggregation: Ergebnis und Ausgaben sind reproduzierbar', () => {
    assert.ok(JSON.stringify(first) === JSON.stringify(second), 'Aggregation ist nicht reproduzierbar');
    assert.ok(JSON.stringify(first) === JSON.stringify(saved), 'Gespeichertes Ergebnis weicht ab');
    assert.ok(first.sources['retrokompott-rss'] > 0);
    assert.ok(first.items.length > 0);
    assert.equal(new Set(first.items.map(item => item.id)).size, first.items.length);
  });

  await t.test('Aggregation: mehrfache Quellen werden als Versionen erhalten', () => {
    const multiSource = first.items.filter(item => new Set(item.versions.map(version => version.source)).size > 1);
    assert.ok(multiSource.length > 0);
    assert.ok(multiSource.every(item => item.versions.every(version => version.key)));
  });

  await t.test('Kapitel: bevorzugte Quelle und Prüfliste sind konsistent', () => {
    const byId = new Map(first.items.map(item => [item.id, item]));
    const withRssChapters = first.items.filter(item => item.versions.some(version =>
      version.source === 'retrokompott-rss' && version.chapters?.length));
    assert.ok(withRssChapters.length > 0);
    assert.ok(withRssChapters.every(item =>
      item.versions.find(version => version.key === item.chapterSource)?.source === 'retrokompott-rss'));
    assert.equal(review.count, review.items.length);
    assert.ok(review.items.every(entry => byId.get(entry.itemId)?.chapterSource === entry.versionKey));
  });

  await t.test('Rubriken: Folge 149 behält sieben Quickie-Kapitel', () => {
    const item = first.items.find(entry => entry.seriesKeys?.includes('podcast:149'));
    assert.ok(item, 'Podcast-Folge 149 fehlt');
    const source = item.versions.find(version => version.key === item.chapterSource);
    assert.ok(source);
    const starts = source.chapters.filter(chapter => chapter.rubrics.includes('Retro Quickie'))
      .map(chapter => chapter.startSeconds);
    assert.deepEqual(starts, [5562, 7223, 10328, 11431, 15510, 16038, 16277]);
  });

  await t.test('Rubriken: Origin umfasst die Folgen 101 bis 105', () => {
    const facts = first.rubrics.find(rubric => rubric.name === 'Retro Facts');
    const origin = facts?.subrubrics.find(subrubric => subrubric.name === 'Origin');
    assert.ok(origin?.consecutiveRuns.some(run =>
      run.seriesKey === 'podcast' && run.first === 101 && run.last === 105));
  });

  await t.test('Kategorien: Abdeckung zählt eindeutige Beiträge', () => {
    const assigned = first.items.filter(item => item.categories.length > 0).length;
    assert.equal(first.coverage.items, first.items.length);
    assert.equal(first.coverage.assigned, assigned);
    assert.equal(first.coverage.unassigned, first.items.length - assigned);
    assert.equal(first.coverage.targetReached, assigned / first.items.length >= 0.9);
    assert.ok(logs.some(line => line.startsWith('Rubrikabdeckung: ')));
  });

  assert.ok(!(await readdir(directory)).some(file => file.endsWith('.tmp')));
});
