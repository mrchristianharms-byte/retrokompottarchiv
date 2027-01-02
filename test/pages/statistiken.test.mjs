import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cp, copyFile, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { decodeHTML } from 'entities';
import { FILES } from '../../src/aggregator/aggregate.mjs';
import { publicStatistics } from '../../src/statistics/public-statistics.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const run = promisify(execFile);

async function build(directory) {
  await run(process.execPath, [join(root, 'node_modules/astro/bin/astro.mjs'), 'build'], {
    cwd: directory,
    maxBuffer: 2 * 1024 * 1024,
  });
}

async function cssBytes(html, directory) {
  const styles = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/giu)].map(match => match[1]);
  const attributes = tag => Object.fromEntries([...tag.matchAll(
    /([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gu,
  )].map(match => [match[1].toLowerCase(), decodeHTML(match[2] ?? match[3] ?? match[4])]));
  const links = [...html.matchAll(/<link\b[^>]*>/giu)].map(match => attributes(match[0]))
    .filter(attrs => attrs.rel?.toLowerCase().split(/\s+/u).includes('stylesheet'));
  const assets = new Set();
  for (const link of links) {
    assert.ok(link.href, 'Stylesheet ohne href');
    const url = new URL(link.href, 'http://localhost/retrokompottarchiv/statistiken/');
    assert.equal(url.origin, 'http://localhost', 'Externe Stylesheets können nicht offline geprüft werden');
    assert.ok(url.pathname.startsWith('/retrokompottarchiv/'), 'Stylesheet außerhalb des Basispfads');
    const asset = resolve(directory, 'docs', `.${url.pathname.slice('/retrokompottarchiv'.length)}`);
    assert.ok(asset.startsWith(`${join(directory, 'docs')}/`), 'Stylesheet außerhalb des Builds');
    assets.add(asset);
  }
  for (const asset of assets) styles.push(await readFile(asset, 'utf8'));
  styles.push(...[...html.matchAll(/\sstyle\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/giu)]
    .map(match => decodeHTML(match[1] ?? match[2] ?? match[3])));
  assert.ok(styles.length > 0, 'Kein CSS gefunden');
  for (const css of styles) assert.doesNotMatch(css, /@import\b/iu, 'CSS-Import muss separat berücksichtigt werden');
  return styles.reduce((total, css) => total + gzipSync(css).length, 0);
}

test('Statistikseite: Produktionsbuild zeigt öffentliche Zahlen, Einstieg und CSS-Budget', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'statistics-site-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await Promise.all(['fetch', 'merge'].map(folder => mkdir(join(directory, 'src/data', folder), { recursive: true })));
  for (const folder of ['aggregator', 'importers', 'statistics', 'pages']) {
    await cp(join(root, 'src', folder), join(directory, 'src', folder), { recursive: true });
  }
  await copyFile(join(root, 'astro.config.mjs'), join(directory, 'astro.config.mjs'));
  await mkdir(join(directory, 'node_modules'));
  for (const name of ['astro', 'entities', 'purecss', 'ultrahtml']) {
    await symlink(join(root, 'node_modules', name), join(directory, 'node_modules', name), 'dir');
  }
  const dataDir = join(directory, 'src/data');
  for (const name of ['rss', 'videos', 'playlists', 'catalog', 'rubricCatalog']) {
    try {
      await copyFile(join(root, 'src/data', FILES[name]), join(dataDir, FILES[name]));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      t.skip(`Quelldatei fehlt: ${FILES[name]}`);
      return;
    }
  }
  const privateMarker = 'PRIVATE-STATISTIK-PRUEFUNG';
  await writeFile(join(dataDir, FILES.patreon), JSON.stringify({
    version: 1,
    posts: [
      { recordType: 'post', id: 'public', isPublic: true },
      { recordType: 'post', id: 'members', isPublic: false, content: privateMarker },
    ],
  }));
  await writeFile(join(dataDir, FILES.aggregated), JSON.stringify({ title: privateMarker }));
  await build(directory);

  const html = await readFile(join(directory, 'docs/statistiken/index.html'), 'utf8');
  const home = await readFile(join(directory, 'docs/index.html'), 'utf8');
  const statistics = await publicStatistics({ dataDir });
  const decoded = decodeHTML(html);
  const lists = [...html.matchAll(/<ol\b[^>]*>([\s\S]*?)<\/ol>/giu)].map(match =>
    [...match[1].matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/giu)]
      .map(item => decodeHTML(item[1].replace(/<[^>]*>/gu, '')).trim()));
  const format = new Intl.NumberFormat('de-DE');

  assert.match(home, /href="\/retrokompottarchiv\/statistiken\/"/u);
  assert.match(html, /<html lang="de"/u);
  assert.doesNotMatch(html, /<script\b/iu);
  const values = [...html.matchAll(/class="value(?: [^"]*)?"[^>]*>([^<]+)<\/p>/gu)].map(match => match[1]);
  assert.deepEqual(values, [statistics.videoCount, statistics.podcastCount, 2, statistics.itemCount].map(value => format.format(value)));
  const metrics = [...html.matchAll(/<dt[^>]*>([^<]+)<\/dt>\s*<dd[^>]*>([^<]+)<\/dd>/gu)]
    .map(match => [decodeHTML(match[1]), decodeHTML(match[2])]);
  const duration = hours => {
    const days = Math.floor(hours / 24);
    const remainder = Math.round(hours * 10) % 240 / 10;
    return `${format.format(days)} ${days === 1 ? 'Tag' : 'Tage'} ${format.format(remainder)} ${remainder === 1 ? 'Stunde' : 'Stunden'}`;
  };
  assert.deepEqual(metrics, [
    ['Kategorien', format.format(statistics.categoryCount)],
    ['Video-Laufzeit', duration(statistics.videoHoursKnown)],
    ['Beiträge mit Kategorie', format.format(statistics.categorizedItemCount)],
    ['Beiträge mit Kapiteln', format.format(statistics.chapterItemCount)],
    ['Podcast-Laufzeit', duration(statistics.podcastHoursKnown)],
  ]);
  const arrowGroup = html.match(/<g\b[^>]*marker-end="url\(#arrowhead\)"[^>]*>([\s\S]*?)<\/g>/u);
  assert.ok(arrowGroup, 'Pfeile zur Beitragsbox fehlen');
  assert.equal((arrowGroup[1].match(/<path\b/gu) ?? []).length, 3);
  assert.match(decoded, /YouTube-Videos/u);
  assert.match(decoded, /Alle Videos \(ohne Shorts oder unter 5 min\)/u);
  assert.match(decoded, /Podcast-Beiträge/u);
  assert.match(decoded, /Alle Podcast Beiträge/u);
  assert.match(decoded, /Patreon-Posts/u);
  assert.match(decoded, /teils nur für Mitglieder lesbar/u);
  assert.match(decoded, /Nur bekannte Laufzeiten: berücksichtigte YouTube-Videos einzeln, Podcasts je Beitrag mit der längsten RSS-Vollversion/u);
  assert.match(decoded, /Nach eindeutigen Beiträgen/u);
  assert.match(decoded, /Nach Kapitelvorkommen/u);
  assert.match(decoded, /mehreren Kategorien und ein Kapitel mehreren Rubriken/u);
  assert.match(html, /<time datetime="\d{4}-\d\d-\d\dT[^"]+"/u);
  assert.deepEqual(lists, [statistics.categories, statistics.rubrics].map(entries =>
    entries.map(entry => `${entry.name}${format.format(entry.count)}`)));
  assert.doesNotMatch(html, new RegExp(privateMarker, 'u'));
  const bytes = await cssBytes(html, directory);
  t.diagnostic(`CSS-Budget: ${bytes} / 10000 Bytes gzip`);
  assert.ok(bytes <= 10_000, `CSS-Budget überschritten: ${bytes} Bytes gzip`);

  await writeFile(join(dataDir, FILES.rss), '[]');
  await writeFile(join(dataDir, FILES.videos), JSON.stringify({ complete: true, videos: [] }));
  await writeFile(join(dataDir, FILES.patreon), JSON.stringify({ version: 1, posts: [] }));
  await build(directory);
  const empty = await readFile(join(directory, 'docs/statistiken/index.html'), 'utf8');
  assert.match(empty, /Keine Kategorien zugeordnet/u);
  assert.match(empty, /Keine Rubriken zugeordnet/u);
  assert.equal((empty.match(/class="value(?: [^"]*)?"[^>]*>0<\/p>/gu) ?? []).length, 4);
  assert.equal((empty.match(/<dd[^>]*>0<\/dd>/gu) ?? []).length, 3);
  assert.equal((empty.match(/<dd[^>]*>0 Tage 0 Stunden<\/dd>/gu) ?? []).length, 2);

  await writeFile(join(dataDir, FILES.rss), JSON.stringify([
    { guid: 'rss', title: 'Podcast', publishedAt: '2024-01-01T00:00:00Z', durationSeconds: 86400 },
  ]));
  await writeFile(join(dataDir, FILES.videos), JSON.stringify({
    complete: true, videos: [
      { id: 'video', title: 'Video', publishedAt: '2024-01-01T00:00:00Z', durationSeconds: 95400 },
    ],
  }));
  await build(directory);
  const durations = await readFile(join(directory, 'docs/statistiken/index.html'), 'utf8');
  assert.match(durations, /<dt[^>]*>Video-Laufzeit<\/dt>\s*<dd[^>]*>1 Tag 2,5 Stunden<\/dd>/u);
  assert.match(durations, /<dt[^>]*>Podcast-Laufzeit<\/dt>\s*<dd[^>]*>1 Tag 0 Stunden<\/dd>/u);

  await rm(join(dataDir, FILES.rss));
  await assert.rejects(build(directory), error => {
    assert.match(error.stderr, /retrokompott-rss-feed\.json: fehlt/u);
    return true;
  });
});
