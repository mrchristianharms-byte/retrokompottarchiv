import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { elapsedSeconds, extractChapters, importRss } from '../src/importers/retrokompott-rss.mjs';
import { normalizeRssEpisode, parseFeed } from '../src/importers/rss-import.mjs';

function item(guid, date, extra = '', description = 'Eine Testfolge') {
  return `<item>
    <guid isPermaLink="false">${guid}</guid>
    <title>Testfolge ${guid}</title>
    <pubDate>${date}</pubDate>
    <description><![CDATA[${description}]]></description>
    <enclosure url="https://example.test/${guid}.mp3" type="audio/mpeg" length="123"/>
    ${extra}
  </item>`;
}

function rss(...items) {
  return `<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd">
    <channel><title>Test-Podcast</title>${items.join('')}</channel>
  </rss>`;
}

const first = 'Mon, 09 Sep 2019 20:42:00 +0000';
const older = 'Sun, 08 Sep 2019 20:42:00 +0000';
const newer = 'Tue, 10 Sep 2019 20:42:00 +0000';

test('Folge 100: RSS-Felder und kompakte Kapitel jenseits von 24 Stunden', async () => {
  const [episode] = await parseFeed(rss(item('100', first, `
    <itunes:duration>28:49:46</itunes:duration>
    <itunes:summary><![CDATA[<p>00:02:05 Auftakt 24:00:00 Tagesgrenze 28:32:38 Thema 228:46:28 Abschluss</p>]]></itunes:summary>
  `)));
  assert.equal(episode.itunes.duration, '28:49:46');
  assert.equal(elapsedSeconds(episode.itunes.duration), 103786);
  assert.deepEqual(normalizeRssEpisode(episode, extractChapters(episode)), {
    guid: '100',
    title: 'Testfolge 100',
    description: 'Eine Testfolge',
    publishedAt: '2019-09-09T20:42:00.000Z',
    audioUrl: 'https://example.test/100.mp3',
    chapters: [
      { startSeconds: 125, title: 'Auftakt' },
      { startSeconds: 86400, title: 'Tagesgrenze' },
      { startSeconds: 102758, title: 'Thema 2' },
      { startSeconds: 103588, title: 'Abschluss' },
    ],
  });
});

test('Kapitel aus beiden Feldern sortieren und beiläufige Uhrzeiten ignorieren', async () => {
  const [marked, unmarked] = await parseFeed(rss(
    item('marked', first, '<itunes:summary>00:01:33 Einstieg</itunes:summary>',
      '00:03:00 Ende\n00:01:33 Einstieg'),
    item('unmarked', first, '', 'Die Aufnahme beginnt um 07:30:00 Uhr und endet um 09:30:00 Uhr.'),
  ));
  assert.deepEqual(normalizeRssEpisode(marked, extractChapters(marked)).chapters, [
    { startSeconds: 93, title: 'Einstieg' },
    { startSeconds: 180, title: 'Ende' },
  ]);
  assert.deepEqual(normalizeRssEpisode(unmarked, extractChapters(unmarked)).chapters, []);
});

function dataUrl(xml) {
  return `data:application/rss+xml,${encodeURIComponent(xml)}`;
}

async function setupArchive(t) {
  const directory = await mkdtemp(join(tmpdir(), 'retrokompott-rss-test-'));
  t.after(() => rm(directory, { recursive: true }));
  return join(directory, 'episodes.json');
}

test('Erstimport und weiterer Abruf: inklusives Datum, GUID-Deduplizierung und kein Leerlauf-Schreiben', async t => {
  const path = await setupArchive(t);
  assert.equal(await importRss({ path, url: dataUrl(rss(item('initial', first))) }), 1);
  const [initial] = JSON.parse(await readFile(path, 'utf8'));
  const updated = dataUrl(rss(
    item('new', newer), item('initial', newer), item('equal', first), item('old', older), item('new', newer),
  ));
  assert.equal(await importRss({ path, url: updated }), 2);
  const json = await readFile(path, 'utf8');
  const stored = JSON.parse(json);
  assert.deepEqual(stored.map(({ guid }) => guid), ['initial', 'equal', 'new']);
  assert.deepEqual(stored[0], initial);
  await utimes(path, 1000, 1000);
  const previous = await stat(path);
  assert.equal(await importRss({ path, url: updated }), 0);
  assert.equal(await readFile(path, 'utf8'), json);
  assert.equal((await stat(path)).mtimeMs, previous.mtimeMs);
});

test('Unicode-Zeichen für Zeilen- und Absatztrennung werden in JSON maskiert', async t => {
  const path = await setupArchive(t);
  const description = 'Zeile\u2028Zeile\u2029Absatz';
  await importRss({ path, url: dataUrl(rss(item('unicode', first, '', description))) });
  const json = await readFile(path, 'utf8');
  assert.doesNotMatch(json, /[\u2028\u2029]/);
  assert.equal(JSON.parse(json)[0].description, description);
});

test('HTTP-Abruf nutzt den Änderungszeitpunkt der JSON-Datei und verarbeitet 304 und 200', async t => {
  const path = await setupArchive(t);
  const requests = [];
  let status = 200;
  let xml = rss(item('initial', first));
  const server = createServer((request, response) => {
    requests.push(request.headers['if-modified-since']);
    response.writeHead(status).end(status === 304 ? undefined : xml);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}/feed.xml`;

  assert.equal(await importRss({ path, url }), 1);
  await utimes(path, 1000, 1000.5);
  const previous = await readFile(path, 'utf8');
  const { mtimeMs } = await stat(path);
  status = 304;
  assert.equal(await importRss({ path, url }), 0);
  assert.equal(await readFile(path, 'utf8'), previous);
  assert.equal((await stat(path)).mtimeMs, mtimeMs);

  status = 200;
  xml = rss(item('initial', first), item('new', newer));
  assert.equal(await importRss({ path, url }), 1);
  assert.deepEqual(JSON.parse(await readFile(path, 'utf8')).map(({ guid }) => guid), ['initial', 'new']);
  assert.deepEqual(requests, [undefined, 'Thu, 01 Jan 1970 00:16:40 GMT', 'Thu, 01 Jan 1970 00:16:40 GMT']);
});

test('Ungültige Feed-Einträge und defektes lokales JSON erhalten die vorhandene Datei', async t => {
  const path = await setupArchive(t);
  await importRss({ path, url: dataUrl(rss(item('initial', first))) });
  const previous = await readFile(path, 'utf8');
  await assert.rejects(importRss({ path, url: dataUrl('<rss><channel>') }));
  assert.equal(await readFile(path, 'utf8'), previous);
  await assert.rejects(importRss({
    path, url: dataUrl(rss(item('valid', newer), item('invalid', 'kein Datum'))),
  }), /Ungueltige RSS-Episode: invalid/);
  assert.equal(await readFile(path, 'utf8'), previous);
  await writeFile(path, '{ broken');
  await assert.rejects(importRss({ path, url: dataUrl(rss(item('valid', newer))) }), /Ungueltiges JSON/);
  assert.equal(await readFile(path, 'utf8'), '{ broken');
});
