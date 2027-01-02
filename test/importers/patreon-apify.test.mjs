import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { extractPatreonChapters, importPatreon, normalizePatreonPost, readApifyBudget, readPatreonArchive, readPatreonDataset, runPatreonActor, writePatreonArchive } from '../../src/importers/patreon-apify.mjs';

const now = new Date('2027-01-15T12:00:00Z');
const cycle = { startAt: '2027-01-02T00:00:00Z', endAt: '2027-02-01T23:59:59Z' };
const budget = (usage = 1.25, maximum = 5) => ({
  data: {
    monthlyUsageCycle: cycle,
    current: { monthlyUsageUsd: usage },
    limits: { maxMonthlyUsageUsd: maximum },
  },
});
const json = data => new Response(JSON.stringify(data), { status: 200 });

test('Patreon-Apify: Accountverbrauch begrenzt das verfügbare Monatsbudget', async () => {
  const result = await readApifyBudget({
    token: 'fixture-secret',
    monthlyLimit: '5',
    now,
    fetchImpl: async (url, options) => {
      assert.equal(url, 'https://api.apify.com/v2/users/me/limits');
      assert.equal(options.headers.Authorization, 'Bearer fixture-secret');
      assert.equal(options.redirect, 'error');
      return json(budget(1.25));
    },
  });
  assert.deepEqual(result, { remainingUsd: 3.75, usageUsd: 1.25, cycle });
});

test('Patreon-Apify: fehlende oder ungültige Konfiguration verhindert Anfragen', async () => {
  for (const [token, monthlyLimit] of [['', '5'], ['fixture-secret', ''], ['fixture-secret', '0'],
    ['fixture-secret', '-1'], ['fixture-secret', 'NaN'], ['fixture-secret', 'Infinity']]) {
    await assert.rejects(readApifyBudget({
      token, monthlyLimit, now, fetchImpl: () => assert.fail('Unerwartete Anfrage'),
    }), /APIFY_TOKEN|APIFY_LIMIT_PER_MONTH/);
  }
});

test('Patreon-Apify: unbrauchbare Accountdaten und ausgeschöpftes Budget verhindern den Lauf', async () => {
  const cases = [
    [budget(5), /ausgeschöpft/],
    [budget(0, 6), /Account-Limit/],
    [budget(-1), /ungültigen Verbrauch/],
    [{ data: { ...budget().data, current: {} } }, /ungültigen Verbrauch/],
    [{ data: { ...budget().data, monthlyUsageCycle: { ...cycle, endAt: '2027-01-01T00:00:00Z' } } }, /Abrechnungszeitraum/],
  ];
  for (const [data, expected] of cases) {
    await assert.rejects(readApifyBudget({
      token: 'fixture-secret', monthlyLimit: '5', now, fetchImpl: async () => json(data),
    }), expected);
  }
});

test('Patreon-Apify: Netzwerk- und API-Fehler nennen keine Zugangsdaten', async () => {
  for (const fetchImpl of [
    async () => { throw new Error('fixture-secret'); },
    async () => new Response('fixture-secret', { status: 403 }),
    async () => new Response('fixture-secret', { status: 200 }),
  ]) {
    await assert.rejects(readApifyBudget({ token: 'fixture-secret', monthlyLimit: '5', now, fetchImpl }), error => {
      assert.match(error.message, /Apify-Anfrage fehlgeschlagen/);
      assert.doesNotMatch(error.message, /fixture-secret/);
      return true;
    });
  }
});

test('Patreon-Apify: Actor startet mit Restbudget und wartet auf erfolgreichen Abschluss', async () => {
  const calls = [];
  const statuses = ['RUNNING', 'SUCCEEDED'];
  const fetchImpl = async (input, options) => {
    const url = new URL(input);
    calls.push({ url, options });
    if (url.pathname.endsWith('/users/me/limits')) return json(budget(1.25));
    if (options.method === 'POST') return json({ data: { id: 'run1', status: 'READY' } });
    return json({ data: { id: 'run1', status: statuses.shift(), defaultDatasetId: 'data1' } });
  };
  const result = await runPatreonActor({
    token: 'fixture-secret', monthlyLimit: '5', maxPosts: 20, fetchImpl, now: () => now, sleep: async () => {},
  });
  assert.equal(result.run.defaultDatasetId, 'data1');
  assert.equal(calls.length, 4);
  assert.equal(calls[1].url.searchParams.get('maxTotalChargeUsd'), '3.75');
  assert.deepEqual(JSON.parse(calls[1].options.body), {
    startUrls: ['https://www.patreon.com/retrokompott'], includePosts: true, maxPostsPerCreator: 20, maxResults: 1,
  });
  assert.ok(calls.every(call => !call.url.href.includes('fixture-secret')));
});

test('Patreon-Apify: Actor-Fehler, Limit und Wartezeitüberschreitung bleiben Fehler', async () => {
  const outcomes = [
    [{ id: 'run1', status: 'FAILED' }, /FAILED/],
    [{ id: 'run1', status: 'SUCCEEDED', defaultDatasetId: 'data1', statusMessage: 'Budget limit reached' }, /Limit abgeschnitten/],
    [{ id: 'run1', status: 'SUCCEEDED', defaultDatasetId: 'data1', usageTotalUsd: 3.75 }, /Laufkostenlimit/],
    [{ id: 'run1', status: 'RUNNING' }, /Zeitüberschreitung/],
    [{ id: 'run1', status: 'SUCCEEDED' }, /Dataset-ID/],
  ];
  for (const [run, expected] of outcomes) {
    const fetchImpl = async url => new URL(url).pathname.endsWith('/users/me/limits')
      ? json(budget(1.25)) : json({ data: run });
    await assert.rejects(runPatreonActor({
      token: 'fixture-secret', monthlyLimit: '5', maxPosts: 0, fetchImpl, now: () => now,
      sleep: async () => {}, maxPolls: 1,
    }), expected);
  }
});

function datasetPage(items, { offset = 0, limit = 2, count = items.length, total = items.length } = {}) {
  return new Response(JSON.stringify(items), {
    status: 200,
    headers: {
      'X-Apify-Pagination-Offset': String(offset),
      'X-Apify-Pagination-Limit': String(limit),
      'X-Apify-Pagination-Count': String(count),
      'X-Apify-Pagination-Total': String(total),
    },
  });
}

test('Patreon-Apify: Dataset-Seiten vollständig lesen und Creator nicht als Post zählen', async () => {
  const requests = [];
  const fetchImpl = async input => {
    const url = new URL(input);
    requests.push(url);
    if (url.searchParams.get('offset') === '0') {
      return datasetPage([{ recordType: 'creator' }, { recordType: 'post', id: 'a' }], { total: 3 });
    }
    return datasetPage([{ recordType: 'post', id: 'b' }], { offset: 2, total: 3 });
  };
  const result = await readPatreonDataset({ datasetId: 'data1', token: 'fixture-secret', fetchImpl, pageSize: 2 });
  assert.deepEqual(result.map(item => item.id), ['a', 'b']);
  assert.deepEqual(requests.map(url => url.searchParams.get('offset')), ['0', '2']);
  assert.ok(requests.every(url => !url.searchParams.has('view') && !url.href.includes('fixture-secret')));
});

test('Patreon-Apify: ungültige Dataset-Seiten und doppelte Post-IDs scheitern', async () => {
  const cases = [
    () => new Response('[]', { status: 500 }),
    () => new Response('[]', { status: 200 }),
    () => datasetPage([{ recordType: 'post', id: 'a' }], { total: 2, count: 2 }),
    () => datasetPage([{ recordType: 'other', id: 'a' }]),
    () => datasetPage([{ recordType: 'post' }]),
    () => datasetPage([{ recordType: 'post', id: 'a' }, { recordType: 'post', id: 'a' }]),
  ];
  for (const fetchImpl of cases) {
    await assert.rejects(readPatreonDataset({ datasetId: 'data1', token: 'fixture-secret', fetchImpl, pageSize: 2 }),
      /Apify-Anfrage|Apify-Dataset/);
  }
  let page = 0;
  await assert.rejects(readPatreonDataset({
    datasetId: 'data1', token: 'fixture-secret', pageSize: 2,
    fetchImpl: async () => {
      page += 1;
      return page === 1
        ? datasetPage([{ recordType: 'post', id: 'a' }], { total: 2 })
        : datasetPage([{ recordType: 'post', id: 'b' }], { offset: 1, total: 3 });
    },
  }), /widersprüchliche Pagination/);
});

test('Patreon-Apify: Pagination-Fehler nennt nur sichere Messwerte und konkrete Abweichung', async () => {
  await assert.rejects(readPatreonDataset({
    datasetId: 'data1', token: 'fixture-secret', pageSize: 2,
    fetchImpl: async () => datasetPage([{ recordType: 'post', id: 'private-post' }], { count: 2, total: 2 }),
  }), error => {
    assert.match(error.message, /Count stimmt nicht mit der Anzahl der Einträge überein/);
    assert.match(error.message, /Offset=0, Limit=2; Header: Offset=0, Limit=2, Count=2, Total=2; Einträge=1/);
    assert.doesNotMatch(error.message, /fixture-secret|private-post/);
    return true;
  });
});

test('Patreon-Apify: Postdaten bleiben erhalten und vertrauliche Links werden entfernt', () => {
  const post = normalizePatreonPost({
    recordType: 'post', id: '123', title: null, isPublic: false, isPaid: false,
    patronCount: null, content: null, teaserText: 'Hallo https://example.test/x?signature=private Ende',
    url: 'https://www.patreon.com/retrokompott/posts/test-123',
    thumbnailUrl: 'https://example.test/image?x-amz-credential=private',
    apiToken: 'private', other: { text: 'fixture-secret' },
  }, { token: 'fixture-secret' });
  assert.equal(post.url, 'https://www.patreon.com/retrokompott/posts/test-123');
  assert.equal(post.isPublic, false);
  assert.equal(post.isPaid, false);
  assert.equal(post.content, null);
  assert.equal(post.patronCount, null);
  assert.equal(post.thumbnailUrl, '');
  assert.equal(post.teaserText, 'Hallo  Ende');
  assert.equal(post.other.text, '[entfernt]');
  assert.ok(!JSON.stringify(post).includes('private'));
});

test('Patreon-Apify: HTML-Kapitel entsprechen dem RSS-Format', () => {
  const content = `
    <p><strong>00:01:33</strong> Einstieg &amp; <em>Begrüßung</em></p>
    <ul><li>00:05:00 - Gespräch</li><li>24:00:00 Abschluss</li></ul>
    <p>00:01:33 Einstieg &amp; Begrüßung</p>
    <p>Die Sendung beginnt um 07:30:00 Uhr.</p>
    <script>00:06:00 Versteckt</script>`;
  assert.deepEqual(extractPatreonChapters(content), [
    { startSeconds: 93, title: 'Einstieg & Begrüßung' },
    { startSeconds: 300, title: 'Gespräch' },
    { startSeconds: 86400, title: 'Abschluss' },
  ]);
  assert.deepEqual(extractPatreonChapters('<p>Beginn um 07:30:00 Uhr.</p>'), []);
  assert.deepEqual(extractPatreonChapters(null), []);
});

test('Patreon-Apify: vorhandene Posts erhalten Kapitel beim Lesen und Schreiben', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'patreon-chapters-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const path = join(directory, 'posts.json');
  const original = JSON.stringify({ version: 1, posts: [{
    recordType: 'post', id: 'legacy', content: '<p>00:01:33 Einführung</p><p>00:05:00 Thema</p>',
  }] });
  await writeFile(path, original);
  const posts = await readPatreonArchive(path);
  assert.deepEqual(posts[0].chapters, [
    { startSeconds: 93, title: 'Einführung' },
    { startSeconds: 300, title: 'Thema' },
  ]);
  assert.equal(await readFile(path, 'utf8'), original);
  await writePatreonArchive(posts, { path });
  assert.deepEqual(JSON.parse(await readFile(path, 'utf8')).posts[0].chapters, posts[0].chapters);
});

test('Patreon-Apify: Bestand wird validiert und atomar ersetzt', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'patreon-test-'));
  const path = join(directory, 'posts.json');
  try {
    assert.equal(await readPatreonArchive(path), undefined);
    const first = { recordType: 'post', id: '123', title: 'Erster Post' };
    await writePatreonArchive([first], { path });
    const before = await readFile(path, 'utf8');
    await assert.rejects(writePatreonArchive([first, { recordType: 'post' }], { path }), /stabile ID/);
    assert.equal(await readFile(path, 'utf8'), before);
    await writePatreonArchive([{ ...first, title: 'Aktualisiert' }], { path });
    assert.equal((await readPatreonArchive(path))[0].title, 'Aktualisiert');
    await writeFile(path, '{"version":1,"posts":');
    await assert.rejects(readPatreonArchive(path), /ungültiges JSON/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

function importApi({ datasets, afterUsage = 1.5, accounted = { post: 1 }, failSecond = false }) {
  const starts = [];
  let limitsCalls = 0;
  const fetchImpl = async (input, options) => {
    const url = new URL(input);
    if (url.pathname.endsWith('/users/me/limits')) {
      limitsCalls += 1;
      return json(budget(limitsCalls === 1 ? 1.25 : afterUsage));
    }
    if (options.method === 'POST') {
      starts.push(JSON.parse(options.body).maxPostsPerCreator);
      if (failSecond && starts.length === 2) return new Response('', { status: 500 });
      return json({ data: { id: `run${starts.length}`, status: 'SUCCEEDED', defaultDatasetId: `data${starts.length}` } });
    }
    if (url.pathname.endsWith('/actor-runs/run1')) {
      return json({ data: {
        id: 'run1', status: 'SUCCEEDED', defaultDatasetId: 'data1', usageTotalUsd: 0.2,
        chargedEventCounts: { post: 1 }, accountedChargedEventCounts: accounted,
      } });
    }
    const match = /\/datasets\/data(\d+)\/items$/.exec(url.pathname);
    assert.ok(match);
    const items = datasets[Number(match[1]) - 1];
    return datasetPage(items, { limit: 100 });
  };
  return { fetchImpl, starts };
}

test('Patreon-Apify: aktualisierte Inhalte ersetzen veraltete HTML-Kapitel', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'patreon-update-chapters-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const path = join(directory, 'posts.json');
  await writePatreonArchive([{
    recordType: 'post', id: '1', content: '<p>00:01:00 Alt</p>',
  }], { path });
  let api = importApi({ datasets: [[{
    recordType: 'post', id: '1', content: '<p>00:02:00 Neu</p>',
  }]] });
  const options = { path, token: 'fixture-secret', monthlyLimit: '5', now: () => now, sleep: async () => {}, log: () => {} };
  await importPatreon({ ...options, fetchImpl: api.fetchImpl });
  assert.deepEqual((await readPatreonArchive(path))[0].chapters, [{ startSeconds: 120, title: 'Neu' }]);
  api = importApi({ datasets: [[{ recordType: 'post', id: '1', content: '<p>Ohne Kapitel</p>' }]] });
  await importPatreon({ ...options, fetchImpl: api.fetchImpl });
  assert.equal((await readPatreonArchive(path))[0].chapters, undefined);
});

test('Patreon-Apify: Erst-, Folge- und expliziter Vollimport mit ID-Upsert', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'patreon-import-'));
  const path = join(directory, 'posts.json');
  const post = (id, title) => ({ recordType: 'post', id, title });
  try {
    await writeFile(join(directory, 'retrokompott-patreon-public.json'), 'alter RSS-Bestand');
    let api = importApi({ datasets: [[post('1', 'alt')]] });
    const messages = [];
    const options = { path, token: 'fixture-secret', monthlyLimit: '5', now: () => now, sleep: async () => {}, log: message => messages.push(message) };
    await importPatreon({ ...options, fetchImpl: api.fetchImpl });
    assert.deepEqual(api.starts, [0]);
    assert.ok(messages.some(message => /1 Posts.*1806.*Quellvollständigkeit.*nicht nachweisbar/.test(message)));
    api = importApi({ datasets: [[post('1', 'neu'), post('2', 'weiter')]] });
    await importPatreon({ ...options, fetchImpl: api.fetchImpl });
    assert.deepEqual(api.starts, [20]);
    assert.deepEqual((await readPatreonArchive(path)).map(item => item.title), ['neu', 'weiter']);
    api = importApi({ datasets: [[post('1', 'noch neuer')]] });
    await importPatreon({ ...options, full: true, fetchImpl: api.fetchImpl });
    assert.deepEqual(api.starts, [0]);
    assert.equal((await readPatreonArchive(path)).length, 2);
    await writeFile(path, 'kaputt');
    api = importApi({ datasets: [] });
    await assert.rejects(importPatreon({ ...options, fetchImpl: api.fetchImpl }), /ungültiges JSON/);
    assert.deepEqual(api.starts, []);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('Patreon-Apify: Nachlauf nur bei verbuchten Kosten und gemeinsam atomar speichern', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'patreon-gap-'));
  const path = join(directory, 'posts.json');
  const post = id => ({ recordType: 'post', id });
  const options = { path, token: 'fixture-secret', monthlyLimit: '5', now: () => now, sleep: async () => {}, log: () => {} };
  try {
    await writePatreonArchive([post('old')], { path });
    const before = await readFile(path, 'utf8');
    for (const config of [{ accounted: { post: 0 } }, { afterUsage: 1.25 }, { afterUsage: 5 }, { failSecond: true }]) {
      const api = importApi({ datasets: [[post('new')], [post('middle')]], ...config });
      await assert.rejects(importPatreon({ ...options, fetchImpl: api.fetchImpl }), /Importlücke/);
      assert.equal(await readFile(path, 'utf8'), before);
      assert.equal(api.starts.length, config.failSecond ? 2 : 1);
    }
    const truncated = importApi({ datasets: [[post('new')], [post('new'), post('middle')]] });
    await assert.rejects(importPatreon({ ...options, fetchImpl: truncated.fetchImpl }), /keinen lückenlosen Anschluss/);
    assert.equal(await readFile(path, 'utf8'), before);
    const api = importApi({ datasets: [[post('new')], [post('new'), post('middle'), post('old')]] });
    await importPatreon({ ...options, fetchImpl: api.fetchImpl });
    assert.deepEqual(api.starts, [20, 0]);
    assert.deepEqual((await readPatreonArchive(path)).map(item => item.id).sort(), ['middle', 'new', 'old']);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('Patreon-Apify: vorübergehende Pagination-Inkonsistenz wird vor Speicherung erneut geprüft', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'patreon-retry-'));
  const path = join(directory, 'posts.json');
  const api = importApi({ datasets: [[{ recordType: 'post', id: '1' }]] });
  let pages = 0;
  const waits = [];
  const messages = [];
  try {
    await importPatreon({
      path, token: 'fixture-secret', monthlyLimit: '5', now: () => now, log: message => messages.push(message),
      sleep: async ms => waits.push(ms),
      fetchImpl: async (url, options) => {
        if (new URL(url).pathname.endsWith('/datasets/data1/items') && pages++ === 0) {
          return datasetPage([{ recordType: 'post', id: '1' }], { limit: 100, count: 2, total: 2 });
        }
        return api.fetchImpl(url, options);
      },
    });
    assert.deepEqual(waits, [6000]);
    assert.ok(messages.some(message => /Pagination widersprüchlich/.test(message)));
    assert.deepEqual(api.starts, [0]);
    assert.equal((await readPatreonArchive(path)).length, 1);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('Patreon-Apify: vorhandener Erstlauf wird ohne Actor-Start geprüft und übernommen', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'patreon-resume-'));
  const path = join(directory, 'posts.json');
  const requests = [];
  const dataset = { id: 'data1', actRunId: 'run1', actId: 'actor1', urlSigningSecretKey: 'fixture-secret' };
  const run = { id: 'run1', actId: 'actor1', status: 'SUCCEEDED', defaultDatasetId: 'data1',
    options: { maxTotalChargeUsd: 3 }, usageTotalUsd: 0.2 };
  const input = { startUrls: ['https://www.patreon.com/retrokompott'], includePosts: true,
    maxPostsPerCreator: 0, maxResults: 1 };
  const fetchImpl = async (url, options) => {
    requests.push({ path: new URL(url).pathname, method: options.method });
    if (new URL(url).pathname === '/v2/datasets/data1') return json({ data: dataset });
    if (new URL(url).pathname === '/v2/actors/solidcode~patreon-scraper') return json({ data: { id: 'actor1' } });
    if (new URL(url).pathname === '/v2/actor-runs/run1') return json({ data: run });
    if (new URL(url).pathname === '/v2/actor-runs/run1/key-value-store/records/INPUT') return json(input);
    if (new URL(url).pathname === '/v2/datasets/data1/items') return datasetPage([{ recordType: 'post', id: '1' }], { limit: 100 });
    assert.fail('Unerwartete Anfrage');
  };
  const options = { path, token: 'fixture-secret', monthlyLimit: '5', resumeDatasetId: 'data1', fetchImpl, log: () => {} };
  try {
    run.status = 'RUNNING';
    await assert.rejects(importPatreon(options), /nicht aus einem nachweislich erfolgreichen/);
    await assert.rejects(readFile(path), { code: 'ENOENT' });
    run.status = 'SUCCEEDED';
    input.maxPostsPerCreator = 20;
    await assert.rejects(importPatreon(options), /nicht aus dem erwarteten vollständigen/);
    input.maxPostsPerCreator = 0;
    await importPatreon(options);
    assert.equal((await readPatreonArchive(path)).length, 1);
    assert.ok(requests.every(request => request.method === 'GET'));
    assert.doesNotMatch(await readFile(path, 'utf8'), /fixture-secret/);
    await assert.rejects(importPatreon(options), /nur für den Erstimport/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
