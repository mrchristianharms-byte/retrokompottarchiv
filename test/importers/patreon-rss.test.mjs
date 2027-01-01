import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { copyFile, mkdir, mkdtemp, readFile, rm, stat, symlink, utimes, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { backfillPatreon, importPatreon, normalizePatreonEpisode } from '../../src/importers/patreon-rss.mjs';
import { importRss } from '../../src/importers/retrokompott-rss.mjs';
import { parseFeed } from '../../src/importers/rss-import.mjs';

const execFileAsync = promisify(execFile);
const entrypoint = fileURLToPath(new URL('../../src/importers/patreon-rss.mjs', import.meta.url));
const initialDate = 'Mon, 09 Sep 2019 20:42:00 +0000';
const newerDate = 'Tue, 10 Sep 2019 20:42:00 +0000';
const olderDate = 'Sun, 08 Sep 2019 20:42:00 +0000';

function item(guid, date = initialDate, description = 'Testfolge', audio = 'https://example.test/audio.mp3', extra = '') {
  return `<item><guid isPermaLink="false">${guid}</guid><title>Folge ${guid}</title>
    <pubDate>${date}</pubDate><description><![CDATA[${description}]]></description>
    <enclosure url="${audio.replaceAll('&', '&amp;')}" type="audio/mpeg" length="123"/>${extra}</item>`;
}

function rss(...items) {
  return `<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"><channel><title>Test</title>${items.join('')}</channel></rss>`;
}

async function setup(t, initialXml) {
  const directory = await mkdtemp(join(tmpdir(), 'patreon-rss-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const state = { xml: initialXml, status: 200, headers: [], location: undefined };
  const server = createServer((request, response) => {
    state.headers.push(request.headers['if-modified-since']);
    if (state.location) response.setHeader('location', state.location);
    response.writeHead(state.status).end(state.status === 304 ? undefined : state.xml);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  return {
    directory, state, path: join(directory, 'patreon.json'),
    url: `http://127.0.0.1:${server.address().port}/feed?auth=test-secret`,
  };
}

test('Patreon: fehlende Konfiguration beendet den Befehl ohne Import', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'patreon-config-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const env = { ...process.env };
  delete env.PATREON_RSS_URL;
  delete env.PATREON_URL;
  await assert.rejects(execFileAsync(process.execPath, [entrypoint], { cwd: directory, env }), error => {
    assert.equal(error.code, 1);
    assert.match(error.stderr, /PATREON_RSS_URL bzw\. PATREON_URL fehlt/);
    return true;
  });
});

test('Patreon: importiert getrennt, berücksichtigt Datum und GUID und behandelt 304 und HTTP-Fehler', async t => {
  const { directory, state, path, url } = await setup(t, rss(item('initial')));
  const publicPath = join(directory, 'public.json');
  await writeFile(publicPath, 'bestehende öffentliche Daten');
  assert.equal(await importPatreon({ path, url }), 1);
  assert.equal(JSON.parse(await readFile(path, 'utf8'))[0].audioUrl, 'https://example.test/audio.mp3');
  assert.equal(await readFile(publicPath, 'utf8'), 'bestehende öffentliche Daten');

  await utimes(path, 1000, 1000.5);
  const original = await readFile(path, 'utf8');
  const { mtimeMs } = await stat(path);
  state.status = 304;
  assert.equal(await importPatreon({ path, url }), 0);
  assert.equal(await readFile(path, 'utf8'), original);
  assert.equal((await stat(path)).mtimeMs, mtimeMs);

  state.status = 200;
  state.xml = rss(item('initial', newerDate), item('equal'), item('older', olderDate),
    item('new', newerDate), item('new', newerDate));
  assert.equal(await importPatreon({ path, url }), 2);
  assert.deepEqual(JSON.parse(await readFile(path, 'utf8')).map(episode => episode.guid),
    ['initial', 'equal', 'new']);
  assert.deepEqual(state.headers, [undefined, 'Thu, 01 Jan 1970 00:16:40 GMT',
    'Thu, 01 Jan 1970 00:16:40 GMT']);

  const previous = await readFile(path, 'utf8');
  state.status = 403;
  await assert.rejects(importPatreon({ path, url }), error => {
    assert.match(error.message, /HTTP 403/);
    assert.doesNotMatch(error.message, /test-secret|auth=/);
    return true;
  });
  const isolatedImporters = join(directory, 'src', 'importers');
  await mkdir(isolatedImporters, { recursive: true });
  for (const name of ['patreon-rss.mjs', 'rss-import.mjs', 'retrokompott-rss.mjs']) {
    await copyFile(fileURLToPath(new URL(`../../src/importers/${name}`, import.meta.url)), join(isolatedImporters, name));
  }
  await symlink(fileURLToPath(new URL('../../node_modules', import.meta.url)), join(directory, 'node_modules'));
  const env = { ...process.env, PATREON_URL: url };
  delete env.PATREON_RSS_URL;
  await assert.rejects(execFileAsync(process.execPath, [join(isolatedImporters, 'patreon-rss.mjs')], {
    cwd: directory, env,
  }), error => {
    assert.match(error.stderr, /HTTP 403/);
    assert.doesNotMatch(error.stderr, /test-secret|auth=/);
    return true;
  });
  state.status = 200;
  state.xml = '<rss><channel>test-secret';
  await assert.rejects(execFileAsync(process.execPath, [join(isolatedImporters, 'patreon-rss.mjs')], {
    cwd: directory, env,
  }), error => {
    assert.match(error.stderr, /Abruf oder Verarbeitung fehlgeschlagen/);
    assert.doesNotMatch(error.stderr, /test-secret|auth=/);
    return true;
  });
  assert.equal(await readFile(path, 'utf8'), previous);
});

test('Patreon: folgt keinen Weiterleitungen mit privater Feed-URL', async t => {
  const { path, url, state } = await setup(t, rss(item('initial')));
  const destination = await setup(t, rss(item('unexpected')));
  state.status = 302;
  state.location = destination.url;
  await assert.rejects(importPatreon({ path, url }));
  assert.equal(destination.state.headers.length, 0);
});

test('Patreon: auth-Links fehlen bereits nach Konvertierung und dauerhaft in der JSON-Datei', async t => {
  const description = '00:00:01 Start https://example.test/public\n'
    + '00:01:00 Mitte https://example.test/path(foo)?x=1&%61uth=private-text\n'
    + '00:02:00 Ende https://example.test/chapter?x=1&amp;AUTH=private-chapter '
    + 'https://example.test/other?x=1&#38;auth=private-entity';
  const xml = rss(item('protected', initialDate, description,
    'https://example.test/audio?format=mp3&auth=private-audio'));
  const [parsed] = await parseFeed(xml);
  const converted = normalizePatreonEpisode(parsed);
  assert.equal(converted.audioUrl, undefined);
  assert.match(converted.description, /https:\/\/example\.test\/public/);
  assert.deepEqual(converted.chapters.map(chapter => chapter.title), [
    'Start https://example.test/public', 'Mitte', 'Ende',
  ]);
  assert.doesNotMatch(JSON.stringify(converted), /private-(text|chapter|audio|entity)|[?&](?:%61uth|auth)=/i);

  const { path, url } = await setup(t, xml);
  assert.equal(await importPatreon({ path, url }), 1);
  const saved = await readFile(path, 'utf8');
  assert.deepEqual(JSON.parse(saved), [converted]);
  assert.doesNotMatch(saved, /private-(text|chapter|audio|entity)|[?&](?:%61uth|auth)=/i);
  assert.equal(await importPatreon({ path, url }), 0);
  assert.equal(await readFile(path, 'utf8'), saved);
  await assert.rejects(importRss({ path, url }), /Ungueltige Episodendaten/);
});

test('Patreon: Rückfüllung ergänzt Laufzeiten ohne auth-Links und folgt keinen Weiterleitungen', async t => {
  const audio = 'https://example.test/audio?auth=private-audio';
  const { path, url, state } = await setup(t, rss(item('a', initialDate, 'Testfolge', audio)));
  assert.equal(await importPatreon({ path, url }), 1);
  state.xml = rss(item('a', initialDate, 'Testfolge', audio, '<itunes:duration>45:00</itunes:duration>'));
  assert.deepEqual(await backfillPatreon({ path, url }), { filled: 1, missing: 0 });
  const saved = await readFile(path, 'utf8');
  assert.equal(JSON.parse(saved)[0].durationSeconds, 2700);
  assert.doesNotMatch(saved, /private-audio|auth=/);
  assert.equal(state.headers.at(-1), undefined);

  const destination = await setup(t, rss(item('a')));
  state.status = 302;
  state.location = destination.url;
  await assert.rejects(backfillPatreon({ path, url }), error => {
    assert.doesNotMatch(error.message, /test-secret|auth=/);
    return true;
  });
  assert.equal(destination.state.headers.length, 0);
  assert.equal(await readFile(path, 'utf8'), saved);
  assert.throws(() => backfillPatreon({ path, url: 'kein-link' }), /PATREON_RSS_URL/);
});
