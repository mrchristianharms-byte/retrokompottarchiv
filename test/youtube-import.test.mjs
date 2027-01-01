import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { importYoutube } from '../src/importers/youtube.mjs';

const execFileAsync = promisify(execFile);
const sourceDirectory = fileURLToPath(new URL('../src/importers/youtube/', import.meta.url));

function youtubeFixture(mode) {
  const state = {
    uploads: [['new', 'private', 'unlisted', 'upcoming'], ['old', 'oldest', 'oldest']],
    listings: [['PL0'], ['PL1'], ['PL2']],
    members: { PL0: [['old']], PL1: [['new', 'old'], ['new']], PL2: [['oldest']] },
    durations: {},
    requests: [],
  };
  const duration = id => (id in state.durations ? state.durations[id] : 62);
  const records = {
    extra: { date: '2025-01-04T00:00:00Z' },
    new: { date: '2025-01-03T00:00:00Z' },
    old: { date: '2025-01-02T00:00:00Z' },
    oldest: { date: '2025-01-01T00:00:00Z' },
    private: { date: '2024-01-01T00:00:00Z', privacy: 'private' },
    unlisted: { date: '2024-01-01T00:00:00Z', privacy: 'unlisted' },
    upcoming: { date: '2026-01-01T00:00:00Z', upcoming: true },
  };
  const snippet = id => ({
    title: `Titel ${id}`, description: `Beschreibung ${id}`,
    publishedAt: records[id]?.date ?? '2025-01-01T00:00:00Z',
    liveBroadcastContent: records[id]?.upcoming ? 'upcoming' : 'none',
  });
  const json = data => new Response(JSON.stringify(data), { status: 200 });
  const html = data => new Response(`<script>var ytInitialData = ${JSON.stringify(data)};</script>`, { status: 200 });
  const continuation = token => ({ continuationItemRenderer: { continuationEndpoint: { continuationCommand: { token } } } });
  const content = (items, next) => [...items, ...(next ? [continuation(next)] : [])];
  const videoItems = ids => ids.map(videoId => ({
    playlistVideoRenderer: { videoId, title: { simpleText: `Titel ${videoId}` } },
  }));
  const playlistItems = ids => ids.map(playlistId => ({
    playlistRenderer: { playlistId, title: { simpleText: `Playlist ${playlistId}` } },
  }));
  const initialData = (items, metadata = {}) => ({
    metadata: {
      channelMetadataRenderer: { externalId: 'UCfixture', title: 'Fixture' },
      ...metadata,
    },
    contents: { twoColumnBrowseResultsRenderer: { tabs: [
      { tabRenderer: { selected: true, content: { contents: items } } },
    ] } },
  });
  const page = (pages, index, prefix) => ({
    items: pages[index],
    next: index + 1 < pages.length ? `${prefix}:${index + 1}` : undefined,
  });
  const playlistPage = (kind, id, index) => {
    const pages = kind === 'uploads' ? state.uploads : kind === 'listings' ? state.listings : state.members[id];
    assert.ok(pages, `Fehlende Fixture-Seiten für ${kind}`);
    return page(pages, index, kind === 'members' ? `members:${id}` : kind);
  };

  const fetchImpl = async (input, options = {}) => {
    const url = new URL(input);
    const body = options.body ? JSON.parse(options.body) : null;
    const request = { path: url.pathname, query: url.search, body };
    state.requests.push(request);
    if (state.intercept) {
      const response = await state.intercept(request);
      if (response) return response;
    }
    if (mode === 'api') {
      assert.equal(url.hostname, 'www.googleapis.com');
      assert.equal(options.headers['x-goog-api-key'], 'fixture-api-secret');
      assert.doesNotMatch(url.href, /fixture-api-secret/);
      const resource = url.pathname.split('/').at(-1);
      if (resource === 'channels') return json({ items: [{ id: 'UCfixture', snippet: { title: 'Fixture' } }] });
      if (resource === 'videos') return json({ items: url.searchParams.get('id').split(',').map(id => ({
        id, snippet: snippet(id),
        contentDetails: duration(id) === null ? {} : { duration: typeof duration(id) === 'number' ? `PT${duration(id)}S` : duration(id) },
        status: { privacyStatus: records[id]?.privacy ?? 'public' },
      })) });
      const token = url.searchParams.get('pageToken');
      const index = token ? Number(token.split(':').at(-1)) : 0;
      if (resource === 'playlists') {
        const result = playlistPage('listings', null, index);
        return json({
          items: result.items.map(id => ({ id, snippet: { title: `Playlist ${id}`, description: `Beschreibung ${id}` } })),
          nextPageToken: result.next,
        });
      }
      assert.equal(resource, 'playlistItems');
      const id = url.searchParams.get('playlistId');
      const uploads = id === 'UUfixture';
      const result = playlistPage(uploads ? 'uploads' : 'members', id, index);
      return json({
        items: result.items.map(videoId => uploads
          ? { contentDetails: { videoId } }
          : { snippet: { title: `Titel ${videoId}`, resourceId: { videoId } }, status: { privacyStatus: 'public' } }),
        nextPageToken: result.next,
      });
    }

    assert.equal(url.hostname, 'www.youtube.com');
    if (url.pathname === '/youtubei/v1/player') {
      const id = body.videoId;
      return json({
        videoDetails: {
          videoId: id, title: `Titel ${id}`, shortDescription: `Beschreibung ${id}`,
          ...(duration(id) === null ? {} : { lengthSeconds: String(duration(id)) }),
          isPrivate: records[id]?.privacy === 'private', isUpcoming: Boolean(records[id]?.upcoming),
        },
        microformat: { playerMicroformatRenderer: {
          publishDate: records[id]?.date, isUnlisted: records[id]?.privacy === 'unlisted',
        } },
      });
    }
    if (url.pathname === '/youtubei/v1/browse') {
      const [kind, part, last] = body.continuation.split(':');
      const id = kind === 'members' ? part : null;
      const index = Number(kind === 'members' ? last : part);
      const result = playlistPage(kind, id, index);
      const items = kind === 'listings' ? playlistItems(result.items) : videoItems(result.items);
      return json({ onResponseReceivedActions: [{ appendContinuationItemsAction: {
        continuationItems: content(items, result.next),
      } }] });
    }
    if (url.pathname === '/@Fixture') return html(initialData([]));
    if (url.pathname === '/@Fixture/playlists') {
      const result = playlistPage('listings', null, 0);
      return html(initialData(content(playlistItems(result.items), result.next)));
    }
    if (url.pathname === '/playlist') {
      const id = url.searchParams.get('list');
      const uploads = id === 'UUfixture';
      const result = playlistPage(uploads ? 'uploads' : 'members', id, 0);
      const items = content(videoItems(result.items), result.next);
      return html(initialData([{ playlistVideoListRenderer: { contents: items } }],
        { playlistMetadataRenderer: { title: `Playlist ${id}`, description: `Beschreibung ${id}` } }));
    }
    throw new Error(`Unerwartete Fixture-Anfrage: ${url.pathname}`);
  };
  return { state, fetchImpl };
}

async function setupImporter(t, mode) {
  const directory = await mkdtemp(join(tmpdir(), 'youtube-import-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const { state, fetchImpl } = youtubeFixture(mode);
  return {
    state,
    options: {
      channel: '@Fixture',
      apiKey: mode === 'api' ? 'fixture-api-secret' : null,
      videosPath: join(directory, 'videos.json'),
      playlistsPath: join(directory, 'playlists.json'),
      fetchImpl,
      log: () => {},
    },
  };
}

test('YouTube-Module laden isoliert ohne Abhängigkeiten oder Netzwerkzugriff', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'youtube-modules-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  for (const name of [
    'archive-cache.mjs', 'fetch-youtube.mjs', 'fetch-youtube-videos.mjs',
    'fetch-youtube-playlists.mjs', 'youtube-data-api.mjs',
  ]) {
    await copyFile(join(sourceDirectory, name), join(directory, name));
  }
  const script = `
    import assert from 'node:assert/strict';
    globalThis.fetch = () => { throw new Error('Unerwarteter Netzwerkzugriff'); };
    const { createYoutubeSources } = await import(process.argv[1]);
    assert.equal(createYoutubeSources().videos.mode, 'scraper');
    assert.equal(createYoutubeSources({ apiKey: 'fixture-key' }).videos.mode, 'api');
  `;
  const { stdout, stderr } = await execFileAsync(process.execPath, [
    '--input-type=module', '-e', script, join(directory, 'fetch-youtube.mjs'),
  ], { cwd: directory });
  assert.equal(stdout, '');
  assert.equal(stderr, '');
});

test('fehlender oder ungültiger Kanal scheitert vor dem Netzwerkzugriff', async () => {
  for (const channel of ['', 'https://example.test/@falsch', '@ungültig!']) {
    await assert.rejects(importYoutube({
      channel, apiKey: null, fetchImpl: () => assert.fail('Unerwarteter Netzwerkzugriff'),
    }), /YOUTUBE_KANAL fehlt oder ist kein gültiger YouTube-Handle/);
  }
});

test('CLI lädt die lokale .env und meldet fehlende Kanalkonfiguration ohne Schlüssel', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'youtube-cli-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await writeFile(join(directory, '.env'), 'YOUTUBE_KANAL=\nGOOGLE_YT_DATA_API_KEY=fixture-api-secret\n');
  const env = { ...process.env };
  delete env.YOUTUBE_KANAL;
  delete env.GOOGLE_YT_DATA_API_KEY;
  const entrypoint = fileURLToPath(new URL('../src/importers/youtube.mjs', import.meta.url));
  await assert.rejects(execFileAsync(process.execPath, ['--env-file-if-exists=.env', entrypoint], {
    cwd: directory, env,
  }), error => {
    assert.equal(error.code, 1);
    assert.match(error.stderr, /YOUTUBE_KANAL/);
    assert.doesNotMatch(error.stderr, /fixture-api-secret/);
    return true;
  });
});

test('API-Fehler geben keinen Schlüssel aus und wechseln nicht zum anonymen Abruf', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'youtube-api-error-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const urls = [];
  const logs = [];
  const secret = 'fixture-api-secret';
  await assert.rejects(importYoutube({
    channel: '@Fixture',
    apiKey: secret,
    videosPath: join(directory, 'videos.json'),
    playlistsPath: join(directory, 'playlists.json'),
    log: message => logs.push(message),
    fetchImpl: async (url, options) => {
      urls.push(url);
      assert.equal(options.headers['x-goog-api-key'], secret);
      return {
        ok: false,
        status: 403,
        json: async () => ({ error: { errors: [{ reason: 'forbidden' }], message: `Fehler ${secret}` } }),
      };
    },
  }), error => {
    assert.match(error.message, /403/);
    assert.doesNotMatch(error.message, /fixture-api-secret/);
    return true;
  });
  assert.equal(urls.length, 1);
  assert.equal(new URL(urls[0]).hostname, 'www.googleapis.com');
  assert.doesNotMatch(urls[0] + logs.join(''), /fixture-api-secret/);
});

test('ohne API-Schlüssel wird ausschließlich der öffentliche Abruf gewählt', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'youtube-anonymous-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const urls = [];
  await assert.rejects(importYoutube({
    channel: 'https://www.youtube.com/@Fixture',
    apiKey: null,
    videosPath: join(directory, 'videos.json'),
    playlistsPath: join(directory, 'playlists.json'),
    log: () => {},
    fetchImpl: async url => {
      urls.push(url);
      return { ok: false, status: 404 };
    },
  }), /404/);
  assert.equal(urls.length, 1);
  assert.equal(new URL(urls[0]).hostname, 'www.youtube.com');
});

test('ein API-Schlüssel erscheint weder in den gespeicherten Daten noch in Ausgaben', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'youtube-secret-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const videosPath = join(directory, 'videos.json');
  const playlistsPath = join(directory, 'playlists.json');
  const logs = [];
  const { fetchImpl } = youtubeFixture('api');
  await importYoutube({
    channel: '@Fixture', apiKey: 'fixture-api-secret', videosPath, playlistsPath,
    fetchImpl, log: message => logs.push(message),
  });
  const output = (await readFile(videosPath, 'utf8')) + (await readFile(playlistsPath, 'utf8')) + logs.join('');
  assert.doesNotMatch(output, /fixture-api-secret/);
});

for (const mode of ['api', 'scraper']) {
  test(`${mode}: Video-Erstimport paginiert, filtert und lädt bekannte Details nicht erneut`, async t => {
    const { state, options } = await setupImporter(t, mode);
    const first = await importYoutube(options);
    assert.equal(first.videos.complete, true);
    assert.deepEqual(first.videos.videos.map(video => video.id), ['new', 'old', 'oldest']);
    assert.deepEqual(first.videos.videos[0], {
      id: 'new', title: 'Titel new', description: 'Beschreibung new',
      duration: 'PT1M2S', durationSeconds: 62, publishedAt: '2025-01-03T00:00:00Z',
    });
    const saved = JSON.parse(await readFile(options.videosPath, 'utf8'));
    assert.deepEqual(saved.videos, first.videos.videos);
    assert.ok(state.requests.some(request => mode === 'api'
      ? request.query.includes('pageToken=uploads%3A1')
      : request.body?.continuation === 'uploads:1'));

    state.requests.length = 0;
    const second = await importYoutube(options);
    assert.equal(second.videos.newVideos, 0);
    assert.deepEqual(second.videos.videos.map(video => video.id), ['new', 'old', 'oldest']);
    const requestedIds = state.requests.flatMap(request => {
      if (mode === 'api' && request.path.endsWith('/videos')) {
        return new URLSearchParams(request.query).get('id').split(',');
      }
      return request.body?.videoId ? [request.body.videoId] : [];
    });
    for (const known of ['new', 'old', 'oldest']) assert.ok(!requestedIds.includes(known));
  });

  test(`${mode}: Playlists erhalten Reihenfolge und werden gezielt inkrementell geprüft`, async t => {
    const { state, options } = await setupImporter(t, mode);
    const first = await importYoutube(options);
    assert.equal(first.playlists.complete, true);
    assert.equal(first.playlists.playlists.length, 3);
    const target = first.playlists.playlists.find(playlist => playlist.id === 'PL1');
    assert.deepEqual(target.videos.map(video => [video.position, video.videoId]), [
      [1, 'new'], [2, 'old'], [3, 'new'],
    ]);
    assert.deepEqual(JSON.parse(await readFile(options.playlistsPath, 'utf8')), first.playlists);

    state.requests.length = 0;
    const second = await importYoutube(options);
    assert.equal(second.playlists, null);
    assert.ok(!state.requests.some(request => request.path.endsWith('/playlists')
      || (request.path.endsWith('/playlistItems') && !request.query.includes('playlistId=UUfixture'))
      || (request.path === '/playlist' && !request.query.includes('list=UUfixture'))
      || request.body?.continuation?.startsWith('listings:')
      || request.body?.continuation?.startsWith('members:')));

    state.uploads[0].unshift('extra');
    state.members.PL1[0].unshift('extra');
    state.requests.length = 0;
    const third = await importYoutube(options);
    assert.deepEqual(third.videos.newVideoIds, ['extra']);
    const fetched = state.requests.flatMap(request => {
      const query = new URLSearchParams(request.query);
      if (mode === 'api' && request.path.endsWith('/playlistItems')) {
        const id = query.get('playlistId');
        return id !== 'UUfixture' ? [id] : [];
      }
      if (mode === 'scraper' && request.path === '/playlist') {
        const id = query.get('list');
        return id !== 'UUfixture' ? [id] : [];
      }
      return [];
    });
    assert.ok(fetched.includes('PL0'));
    assert.ok(fetched.includes('PL1'));
    assert.ok(!fetched.includes('PL2'));
    assert.equal(third.playlists.playlists.find(playlist => playlist.id === 'PL1').videos[0].videoId, 'extra');
  });

  test(`${mode}: fehlerhafte Upload-Antworten werden nicht als leerer Erfolg gespeichert`, async t => {
    const { state, options } = await setupImporter(t, mode);
    state.intercept = request => {
      const query = new URLSearchParams(request.query);
      if (mode === 'api' && request.path.endsWith('/playlistItems') && query.get('playlistId') === 'UUfixture') {
        return new Response('{}', { status: 200 });
      }
      if (mode === 'scraper' && request.path === '/playlist' && query.get('list') === 'UUfixture') {
        return new Response('<html>Keine Playlist-Daten</html>', { status: 200 });
      }
    };
    await assert.rejects(importYoutube(options), /Ergebnisliste|keine lesbaren Daten/);
    await assert.rejects(readFile(options.videosPath), { code: 'ENOENT' });
  });

  test(`${mode}: Rate-Limits werden begrenzt und mit Wartezeit wiederholt`, async t => {
    const { state, options } = await setupImporter(t, mode);
    let attempts = 0;
    const delays = [];
    options.sleep = async milliseconds => { delays.push(milliseconds); };
    state.intercept = request => {
      const channel = mode === 'api' ? request.path.endsWith('/channels') : request.path === '/@Fixture';
      if (channel && attempts++ === 0) {
        return new Response(JSON.stringify({ error: { errors: [{ reason: 'rateLimitExceeded' }] } }), {
          status: 429, headers: { 'retry-after': '0' },
        });
      }
    };
    const result = await importYoutube(options);
    assert.equal(result.videos.complete, true);
    assert.equal(attempts, mode === 'api' ? 3 : 2);
    assert.deepEqual(delays, [30000]);
  });

  test(`${mode}: dauerhaftes Rate-Limit bricht nach begrenzten Versuchen ab`, async t => {
    const { state, options } = await setupImporter(t, mode);
    const delays = [];
    options.sleep = async milliseconds => { delays.push(milliseconds); };
    state.intercept = () => new Response(JSON.stringify({ error: { errors: [{ reason: 'rateLimitExceeded' }] } }), {
      status: 429, headers: { 'retry-after': '0' },
    });
    await assert.rejects(importYoutube(options), /429/);
    assert.equal(state.requests.length, 4);
    assert.deepEqual(delays, [30000, 60000, 120000]);
    await assert.rejects(readFile(options.videosPath), { code: 'ENOENT' });
  });

  test(`${mode}: unterbrochener Videoimport setzt mit erhaltenen Teildaten fort`, async t => {
    const { state, options } = await setupImporter(t, mode);
    state.intercept = request => {
      const query = new URLSearchParams(request.query);
      const continuation = mode === 'api'
        ? request.path.endsWith('/playlistItems') && query.get('pageToken') === 'uploads:1'
        : request.body?.continuation === 'uploads:1';
      if (continuation) return new Response('{}', { status: 403 });
    };
    await assert.rejects(importYoutube(options), /403/);
    const partial = JSON.parse(await readFile(options.videosPath, 'utf8'));
    assert.equal(partial.complete, false);
    assert.deepEqual(partial.videos.map(video => video.id), ['new']);
    assert.deepEqual(partial.pendingPlaylistVideoIds, ['new']);

    state.intercept = null;
    const resumed = await importYoutube(options);
    assert.equal(resumed.videos.complete, true);
    assert.deepEqual(resumed.videos.videos.map(video => video.id), ['new', 'old', 'oldest']);
    assert.equal(resumed.playlists.complete, true);
    assert.equal(JSON.parse(await readFile(options.videosPath, 'utf8')).pendingPlaylistVideoIds, undefined);
  });

  test(`${mode}: nach Playlist-Fehler gehen neue Videozuordnungen beim Folgelauf nicht verloren`, async t => {
    const { state, options } = await setupImporter(t, mode);
    await importYoutube(options);
    state.uploads[0].unshift('extra');
    state.members.PL1[0].unshift('extra');
    state.intercept = request => {
      const query = new URLSearchParams(request.query);
      const playlist = mode === 'api'
        ? request.path.endsWith('/playlistItems') && query.get('playlistId') === 'PL0'
        : request.path === '/playlist' && query.get('list') === 'PL0';
      if (playlist) return new Response('{}', { status: 403 });
    };
    await assert.rejects(importYoutube(options), /Playlist/);
    assert.deepEqual(JSON.parse(await readFile(options.videosPath, 'utf8')).pendingPlaylistVideoIds, ['extra']);

    state.intercept = null;
    const resumed = await importYoutube(options);
    assert.equal(resumed.videos.newVideos, 0);
    assert.equal(resumed.playlists.complete, true);
    assert.equal(resumed.playlists.playlists.find(playlist => playlist.id === 'PL1').videos[0].videoId, 'extra');
    assert.equal(JSON.parse(await readFile(options.videosPath, 'utf8')).pendingPlaylistVideoIds, undefined);
  });
}

for (const mode of ['api', 'scraper']) {
  test(`${mode}: Videos ohne gültige Laufzeit bleiben ausstehend und werden später nachgeladen`, async t => {
    const { state, options } = await setupImporter(t, mode);
    state.durations = { new: null, old: mode === 'api' ? 'P0D' : 0 };
    const requestedVideoIds = () => state.requests.flatMap(request => {
      if (mode === 'api' && request.path.endsWith('/videos')) return new URLSearchParams(request.query).get('id').split(',');
      return request.body?.videoId ? [request.body.videoId] : [];
    });

    const first = await importYoutube(options);
    assert.deepEqual(first.videos.videos.map(video => video.id), ['oldest']);
    assert.equal(first.videos.complete, false);
    assert.deepEqual([...first.videos.pendingDurationVideoIds].sort(), ['new', 'old']);
    assert.ok(first.videos.videos.every(video => Number.isSafeInteger(video.durationSeconds) && video.durationSeconds > 0));

    state.requests.length = 0;
    state.intercept = request => {
      const query = new URLSearchParams(request.query);
      const continuation = mode === 'api'
        ? request.path.endsWith('/playlistItems') && query.get('pageToken') === 'uploads:1'
        : request.body?.continuation === 'uploads:1';
      if (continuation) return new Response('{}', { status: 403 });
    };
    await assert.rejects(importYoutube(options), /403/);
    assert.deepEqual(requestedVideoIds().filter(id => id === 'new' || id === 'old').sort(), ['new', 'old']);
    const interrupted = JSON.parse(await readFile(options.videosPath, 'utf8'));
    assert.equal(interrupted.complete, false);
    assert.deepEqual([...interrupted.pendingDurationVideoIds].sort(), ['new', 'old']);
    assert.deepEqual(interrupted.videos.map(video => video.id), ['oldest']);

    state.intercept = null;
    state.durations = {};
    state.requests.length = 0;
    const resumed = await importYoutube(options);
    assert.equal(resumed.videos.complete, true);
    assert.equal(resumed.videos.pendingDurationVideoIds, undefined);
    assert.deepEqual(resumed.videos.videos.map(video => video.id), ['new', 'old', 'oldest']);
    assert.equal(requestedVideoIds().filter(id => id === 'new').length, 1);
    assert.equal(resumed.playlists.complete, true);
    assert.deepEqual(resumed.playlists.playlists.find(playlist => playlist.id === 'PL1').videos.map(video => video.videoId),
      ['new', 'old', 'new']);
    const saved = JSON.parse(await readFile(options.videosPath, 'utf8'));
    assert.equal(saved.pendingDurationVideoIds, undefined);
    assert.equal(saved.pendingPlaylistVideoIds, undefined);
  });

  test(`${mode}: ausstehende Videos werden auch ohne neue Uploads und hinter dem Grenzdatum erneut geprüft`, async t => {
    const { state, options } = await setupImporter(t, mode);
    await importYoutube(options);
    const cache = JSON.parse(await readFile(options.videosPath, 'utf8'));
    const oldest = cache.videos.find(video => video.id === 'oldest');
    oldest.durationSeconds = null;
    await writeFile(options.videosPath, JSON.stringify(cache));

    state.durations = { oldest: null };
    const failed = await importYoutube(options);
    assert.equal(failed.videos.complete, false);
    assert.deepEqual(failed.videos.pendingDurationVideoIds, ['oldest']);
    assert.equal(failed.videos.videos.find(video => video.id === 'oldest').title, 'Titel oldest');

    state.durations = {};
    const fixed = await importYoutube(options);
    assert.equal(fixed.videos.complete, true);
    assert.deepEqual(fixed.videos.newVideoIds, ['oldest']);
    assert.equal(fixed.videos.videos.find(video => video.id === 'oldest').durationSeconds, 62);
  });
}

test('Scraper lehnt eine unerkannte, aber syntaktisch gültige Upload-Struktur ab', async t => {
  const { state, options } = await setupImporter(t, 'scraper');
  state.intercept = request => {
    if (request.path === '/playlist') {
      return new Response('<script>var ytInitialData = {};</script>', { status: 200 });
    }
  };
  await assert.rejects(importYoutube(options), /keine erkennbare Videoliste/);
  await assert.rejects(readFile(options.videosPath), { code: 'ENOENT' });
});

test('ungültiges lokales JSON bleibt unverändert und startet keinen Netzwerkabruf', async t => {
  const { state, options } = await setupImporter(t, 'api');
  await writeFile(options.videosPath, '{ ungueltig');
  await assert.rejects(importYoutube(options), /JSON|position|property|Expected/i);
  assert.equal(await readFile(options.videosPath, 'utf8'), '{ ungueltig');
  assert.equal(state.requests.length, 0);
});

test('erschöpfte API-Quote wird ohne stillen Quellwechsel gemeldet', async t => {
  const { state, options } = await setupImporter(t, 'api');
  state.intercept = request => {
    if (request.path.endsWith('/channels')) {
      return new Response(JSON.stringify({ error: { errors: [{ reason: 'quotaExceeded' }] } }), { status: 403 });
    }
  };
  await assert.rejects(importYoutube(options), /quotaExceeded/);
  assert.equal(state.requests.length, 1);
});
