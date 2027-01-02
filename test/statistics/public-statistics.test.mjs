import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { FILES } from '../../src/aggregator/aggregate.mjs';
import { publicStatistics } from '../../src/statistics/public-statistics.mjs';

const date = '2024-01-01T00:00:00.000Z';

async function fixture(t) {
  const dataDir = await mkdtemp(join(tmpdir(), 'public-statistics-'));
  t.after(() => rm(dataDir, { recursive: true, force: true }));
  await Promise.all(['fetch', 'merge'].map(folder => mkdir(join(dataDir, folder))));
  const data = {
    rss: [
      {
        guid: 'rss-149', title: 'Retrokompott Podcast 149', publishedAt: date, durationSeconds: 1000,
        chapters: [{ title: 'Quickie eins', startSeconds: 0 }, { title: 'Quickie zwei', startSeconds: 200 }],
      },
      { guid: 'rss-149-extra', title: 'Retrokompott Podcast 149', publishedAt: date, durationSeconds: 1000 },
      { guid: 'rss-150', title: 'Retrokompott Podcast 150', publishedAt: date, durationSeconds: 1000 },
    ],
    patreon: {
      version: 1,
      posts: [
        { recordType: 'post', id: 'public', isPublic: true },
        { recordType: 'post', id: 'members', isPublic: false, content: 'Nicht veröffentlichen' },
      ],
    },
    videos: {
      complete: true,
      videos: [
        { id: 'long', title: 'Retrokompott Podcast 149', publishedAt: date, durationSeconds: 1000 },
        { id: 'unknown', title: 'Retrokompott Podcast 150', publishedAt: date, durationSeconds: null },
        { id: 'edge', title: 'Eine weitere Reihe', publishedAt: date, durationSeconds: 301 },
        { id: 'short', title: 'Kurzer Clip', publishedAt: date, durationSeconds: 300 },
      ],
    },
    playlists: { complete: true, playlists: [] },
    catalog: {
      categories: Array.from({ length: 12 }, (_, i) => ({
        name: `Reihe ${String(i).padStart(2, '0')}`, status: 'established', patterns: ['Retrokompott'],
      })),
    },
    rubricCatalog: {
      musicPatterns: [],
      rubrics: ['Alpha', 'Beta'].map(name => ({ name, patterns: ['Quickie'], subrubrics: [] })),
    },
  };
  const write = (key, value) => writeFile(join(dataDir, FILES[key]), JSON.stringify(value));
  await Promise.all(Object.entries(data).map(([key, value]) => write(key, value)));
  return { dataDir, data, write };
}

test('Statistik: öffentliche Zahlen und Ranglisten berücksichtigen Versionen und Mehrfachzuordnungen', async t => {
  const { dataDir } = await fixture(t);
  const result = await publicStatistics({ dataDir, now: new Date(date) });
  assert.equal(result.generatedAt, date);
  assert.equal(result.itemCount, 3);
  assert.equal(result.videoCount, 3);
  assert.equal(result.podcastCount, 2);
  assert.equal(result.patreonPostCount, 2);
  assert.deepEqual(result.categories, Array.from({ length: 10 }, (_, i) => ({
    name: `Reihe ${String(i).padStart(2, '0')}`, count: 2,
  })));
  assert.deepEqual(result.rubrics, [{ name: 'Alpha', count: 2 }, { name: 'Beta', count: 2 }]);
  assert.deepEqual(Object.keys(result).sort(), ['categories', 'generatedAt', 'itemCount', 'patreonPostCount', 'podcastCount', 'rubrics', 'videoCount']);
});

test('Statistik: reine YouTube-Beiträge zählen nicht als Podcast-Beiträge', async t => {
  const { dataDir, write } = await fixture(t);
  await write('rss', []);
  const result = await publicStatistics({ dataDir, now: new Date(date) });
  assert.equal(result.itemCount, 3);
  assert.equal(result.podcastCount, 0);
});

test('Statistik: Patreon-Posts zählen unabhängig vom Status nur in der separaten Zahl', async t => {
  const { dataDir, data, write } = await fixture(t);
  const options = { dataDir, now: new Date(date) };
  const before = await publicStatistics(options);
  await write('patreon', {
    ...data.patreon,
    posts: [...data.patreon.posts, { recordType: 'post', id: 'unknown', title: 'Retrokompott Podcast 150' }],
  });
  const after = await publicStatistics(options);
  assert.equal(after.patreonPostCount, 3);
  assert.deepEqual({ ...after, patreonPostCount: before.patreonPostCount }, before);
});

test('Statistik: private Entscheidungen und Ausgabedateien beeinflussen das Ergebnis nicht', async t => {
  const { dataDir, write } = await fixture(t);
  const options = { dataDir, now: new Date(date) };
  const before = await publicStatistics(options);
  await write('decisions', { separate: [['rss:rss-149', 'youtube:long']] });
  await write('aggregated', { secret: 'private Daten' });
  await write('themen', { invalid: true });
  await write('baseline', { invalid: true });
  const filesBefore = await Promise.all(['fetch', 'merge'].map(folder => readdir(join(dataDir, folder))));
  assert.deepEqual(await publicStatistics(options), before);
  assert.deepEqual(await Promise.all(['fetch', 'merge'].map(folder => readdir(join(dataDir, folder)))), filesBefore);
});

test('Statistik: fehlende, ungültige und unvollständige Eingänge melden den Dateinamen', async t => {
  const { dataDir, data, write } = await fixture(t);
  await rm(join(dataDir, FILES.rss));
  await assert.rejects(publicStatistics({ dataDir }), /retrokompott-rss-feed\.json: fehlt/u);
  await write('rss', data.rss);
  await writeFile(join(dataDir, FILES.catalog), '{');
  await assert.rejects(publicStatistics({ dataDir }), /retrokompott-kategorien\.json: kein gültiges JSON/u);
  await write('catalog', data.catalog);
  await write('videos', { ...data.videos, complete: false });
  await assert.rejects(publicStatistics({ dataDir }), /youtube-videos\.json: ist unvollständig/u);
  await write('videos', data.videos);
  await rm(join(dataDir, FILES.patreon));
  await assert.rejects(publicStatistics({ dataDir }), /retrokompott-patreon-posts\.json: fehlt/u);
  await write('patreon', { version: 1, posts: [data.patreon.posts[0], data.patreon.posts[0]] });
  await assert.rejects(publicStatistics({ dataDir }), /retrokompott-patreon-posts\.json: .*doppelte IDs/u);
});

test('Statistik: gültige leere Daten ergeben Nullwerte ohne Ranglisten', async t => {
  const { dataDir, write } = await fixture(t);
  await write('rss', []);
  await write('videos', { complete: true, videos: [] });
  await write('patreon', { version: 1, posts: [] });
  const result = await publicStatistics({ dataDir, now: new Date(date) });
  assert.deepEqual(result, { generatedAt: date, itemCount: 0, videoCount: 0, podcastCount: 0, patreonPostCount: 0, categories: [], rubrics: [] });
});
