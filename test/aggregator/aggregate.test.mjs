import assert from 'node:assert/strict';
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { FILES, aggregate } from '../../src/aggregator/aggregate.mjs';
import { groupVersions } from '../../src/aggregator/merge.mjs';
import { readPatreonArchive } from '../../src/importers/patreon-apify.mjs';

const dataDir = fileURLToPath(new URL('../../src/data/', import.meta.url));

async function copyInputs(t) {
  const directory = await mkdtemp(join(tmpdir(), 'aggregate-real-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await Promise.all(['fetch', 'merge'].map(folder => mkdir(join(directory, folder))));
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
  let originalDecisions;
  let originalBaseline;
  try {
    originalDecisions = JSON.parse(await readFile(join(directory, FILES.decisions), 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  try {
    originalBaseline = JSON.parse(await readFile(join(directory, FILES.baseline), 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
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

  await t.test('Patreon: reale Posts und ihr versionsbezogener Zugang bleiben erhalten', async t => {
    const posts = await readPatreonArchive(join(directory, FILES.patreon));
    const versions = first.items.flatMap(item => item.versions).filter(version => version.source === 'retrokompott-patreon');
    assert.equal(versions.length, posts.length);
    for (const post of posts) {
      const version = versions.find(entry => entry.key === `patreon-apify:${post.id}`);
      assert.ok(version);
      assert.equal(version.isPublic, post.isPublic ?? null);
      assert.equal(version.isPaid, post.isPaid ?? null);
      if (post.postType) assert.equal(version.postType, post.postType);
      if (post.url) assert.equal(version.url, post.url);
      if (!post.chapters) assert.equal(version.chapters, undefined);
      else assert.deepEqual(version.chapters.map(chapter => chapter.startSeconds), post.chapters.map(chapter => chapter.startSeconds));
      if (post.isPublic === false) assert.match(version.accessNotice, /berechtigte Mitglieder/);
      else assert.equal(version.accessNotice, undefined);
      if (!post.title) assert.equal(version.title, null);
      if (!post.publishedAt) assert.equal(version.publishedAt, null);
    }
    for (const [label, predicate] of [
      ['öffentliche Posts', post => post.isPublic === true],
      ['Mitglieder-Posts', post => post.isPublic === false],
      ['Posts mit unbekanntem Status', post => post.isPublic == null],
      ['Posts mit fehlendem Titel oder Datum', post => !post.title || !post.publishedAt],
    ]) {
      await t.test(label, t => {
        if (!posts.some(predicate)) t.skip(`Keine passenden lokalen ${label} vorhanden.`);
      });
    }
  });

  await t.test('Patreon: reale HTML-Kapitel werden versionsbezogen ausgewertet', t => {
    const item = first.items.find(entry => entry.versions.some(version =>
      version.source === 'retrokompott-patreon' && version.title?.includes('Retrokompott - 289 - Happy Computer Part 2')));
    if (!item) {
      t.skip('Patreon-Folge 289 ist in den lokalen Daten nicht vorhanden.');
      return;
    }
    const post = item.versions.find(version =>
      version.source === 'retrokompott-patreon' && version.title?.includes('Retrokompott - 289 - Happy Computer Part 2'));
    assert.equal(post.chapters.length, 23);
    assert.equal(post.chapters[1].startSeconds, 93);
    assert.ok(post.chapters.some(chapter => chapter.rubrics.length > 0));
    if (!item.versions.some(version => version.source === 'retrokompott-rss' && version.chapters?.length)) {
      assert.equal(item.chapterSource, post.key);
      assert.ok(first.rubrics.some(rubric => rubric.chapters.some(chapter => chapter.versionKey === post.key)));
    }
  });

  await t.test('Patreon: fehlende Merkmale erzwingen keine automatische Zusammenführung', t => {
    const versions = first.items.flatMap(item => item.versions);
    const missing = versions.filter(version =>
      version.source === 'retrokompott-patreon' && (!version.title || !version.publishedAt));
    if (!missing.length) {
      t.skip('Keine lokalen Patreon-Posts mit fehlendem Titel oder Datum vorhanden.');
      return;
    }
    const groups = groupVersions(versions).groups;
    assert.ok(missing.every(version => groups.some(group => group.length === 1 && group[0].key === version.key)));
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

  await t.test('Patreon: alte Entscheidungen und Baselines bleiben getrennt', async t => {
    const versions = first.items.flatMap(item => item.versions);
    assert.ok(versions.filter(version => version.source === 'retrokompott-patreon')
      .every(version => version.key.startsWith('patreon-apify:')));
    assert.ok(versions.every(version => !version.key.startsWith('patreon:')));
    const decisions = JSON.parse(await readFile(join(directory, FILES.decisions), 'utf8'));
    assert.deepEqual(decisions.merge, originalDecisions?.merge ?? []);
    assert.deepEqual(decisions.separate, originalDecisions?.separate ?? []);
    const oldDecisions = [...decisions.merge, ...decisions.separate]
      .filter(pair => pair.some(key => key.startsWith('patreon:')));
    const oldBaseline = originalBaseline?.versionKeys.some(key => key.startsWith('patreon:')) ?? false;
    if (!originalBaseline) {
      assert.equal(first.newItemsCoverage.available, false);
      assert.match(first.newItemsCoverage.reason, /Kein bestätigter Datenstand/);
    }
    await t.test('veraltete Entscheidungen melden', t => {
      if (!oldDecisions.length) {
        t.skip('Keine alten Patreon-RSS-Entscheidungen in den lokalen Daten vorhanden.');
        return;
      }
      assert.ok(oldDecisions.every(pair => first.summary.staleDecisions.some(stale =>
        JSON.stringify(stale) === JSON.stringify(pair))));
    });
    await t.test('alten Datenstand sperren', t => {
      if (!oldBaseline) {
        t.skip('Keine alte Patreon-RSS-Baseline in den lokalen Daten vorhanden.');
        return;
      }
      assert.equal(first.newItemsCoverage.available, false);
      assert.match(first.newItemsCoverage.reason, /neu bestätigen/);
    });

    await aggregate({ ...options, confirmBaseline: true });
    const confirmed = JSON.parse(await readFile(join(directory, FILES.baseline), 'utf8'));
    assert.ok(confirmed.versionKeys.every(key => !key.startsWith('patreon:')));
    assert.deepEqual(new Set(confirmed.versionKeys), new Set(versions.map(version => version.key)));
    const after = await aggregate(options);
    assert.equal(after.newItemsCoverage.available, true);
    const preserved = JSON.parse(await readFile(join(directory, FILES.decisions), 'utf8'));
    assert.deepEqual(preserved.merge, originalDecisions?.merge ?? []);
    assert.deepEqual(preserved.separate, originalDecisions?.separate ?? []);
  });

  assert.ok(!(await readdir(join(directory, 'merge'))).some(file => file.endsWith('.tmp')));
});
