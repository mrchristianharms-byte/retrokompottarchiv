import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { decodeHTML } from 'entities';

export const SHORT_VIDEO_MAX_SECONDS = 300;
export const CATEGORY_STATUSES = ['established', 'new'];
// Single game systems, media or channels describe where something runs or was published, not a recurring series.
const FORBIDDEN_CATEGORY_NAMES = /^(?:c64|commodore|amiga|atari|sega|nintendo|playstation|video|videos|podcast|audio|youtube|patreon|rss|preview)$/i;

export class InputError extends Error {}

function fail(file, reason) {
  throw new InputError(`Eingang ${basename(file)}: ${reason}`);
}

export async function readInput(file, { optional = false } = {}) {
  let text;
  try {
    text = await readFile(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') {
      if (optional) return undefined;
      fail(file, 'fehlt');
    }
    fail(file, `nicht lesbar (${error.code ?? 'unbekannter Fehler'})`);
  }
  try {
    return JSON.parse(text);
  } catch {
    fail(file, 'kein gültiges JSON');
  }
}

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = value => typeof value === 'string' && value.trim() !== '';
const isDate = value => isText(value) && !Number.isNaN(Date.parse(value));
const isDuration = value => Number.isSafeInteger(value) && value > 0;

function isPrivateLink(url) {
  try {
    const parsed = new URL(url);
    return !['http:', 'https:'].includes(parsed.protocol) || Boolean(parsed.username || parsed.password || parsed.hash)
      || [...parsed.searchParams.keys()].some(key => /auth|token|key|secret|password|credential|signature|(?:^|[-_])sig(?:$|[-_])|policy|expires|x-amz-|x-goog-|hmac/i.test(key));
  } catch {
    return true;
  }
}

const withoutAuth = url => (isText(url) && !isPrivateLink(url) ? new URL(url).href : undefined);
export const stripPrivateLinks = text => text.replace(/https?:\/\/[^\s<>"']+/gi, link => (isPrivateLink(link) ? '' : link)).trim();
const safeId = id => (stripPrivateLinks(id) === id.trim() ? id : createHash('sha256').update(id).digest('hex').slice(0, 16));

export function validateEpisodes(file, data) {
  if (!Array.isArray(data)) fail(file, 'erwartet eine Liste von Folgen');
  data.forEach((episode, index) => {
    if (!isObject(episode) || !isText(episode.guid) || !isText(episode.title) || !isDate(episode.publishedAt)) {
      fail(file, `Eintrag ${index} ohne gültige guid, title oder publishedAt`);
    }
    if (episode.durationSeconds !== undefined && !isDuration(episode.durationSeconds)) {
      fail(file, `Eintrag ${index} mit ungültiger durationSeconds`);
    }
    if (episode.chapters !== undefined && (!Array.isArray(episode.chapters)
      || episode.chapters.some(chapter => !isObject(chapter) || !isText(chapter.title)
        || !Number.isSafeInteger(chapter.startSeconds) || chapter.startSeconds < 0))) {
      fail(file, `Eintrag ${index} mit ungültigen Kapiteln`);
    }
  });
  return data;
}

export function validateVideos(file, data) {
  if (!isObject(data) || !Array.isArray(data.videos)) fail(file, 'erwartet ein Objekt mit videos');
  if (data.complete !== true) fail(file, 'ist unvollständig (complete ist nicht true); YouTube-Import erneut ausführen');
  data.videos.forEach((video, index) => {
    if (!isObject(video) || !isText(video.id) || !isText(video.title) || !isDate(video.publishedAt)) {
      fail(file, `Video ${index} ohne gültige id, title oder publishedAt`);
    }
    if (video.durationSeconds !== null && video.durationSeconds !== undefined && !Number.isSafeInteger(video.durationSeconds)) {
      fail(file, `Video ${index} mit ungültiger durationSeconds`);
    }
  });
  return data;
}

export function validatePlaylists(file, data) {
  if (!isObject(data) || !Array.isArray(data.playlists)) fail(file, 'erwartet ein Objekt mit playlists');
  if (data.complete !== true) fail(file, 'ist unvollständig (complete ist nicht true); YouTube-Import erneut ausführen');
  data.playlists.forEach((playlist, index) => {
    if (!isObject(playlist) || !isText(playlist.title) || !Array.isArray(playlist.videos)
      || playlist.videos.some(entry => !isObject(entry) || !isText(entry.videoId))) {
      fail(file, `Playlist ${index} ohne gültigen Titel oder Videoliste`);
    }
  });
  return data;
}

export function validateCatalog(file, data) {
  if (!isObject(data) || !Array.isArray(data.categories)) fail(file, 'erwartet ein Objekt mit categories');
  const names = new Set();
  const categories = data.categories.map((category, index) => {
    if (!isObject(category) || !isText(category.name)) fail(file, `Kategorie ${index} ohne Namen`);
    const { name } = category;
    if (names.has(name)) fail(file, `Kategorie ${index} ist doppelt`);
    names.add(name);
    if (FORBIDDEN_CATEGORY_NAMES.test(name.trim())) {
      fail(file, `Kategorie ${index} ist ein Spielsystem, Medium oder Kanal und keine Reihe`);
    }
    if (!CATEGORY_STATUSES.includes(category.status)) {
      fail(file, `Kategorie ${index} hat ungültigen Status (erlaubt: ${CATEGORY_STATUSES.join(', ')})`);
    }
    const patterns = category.patterns ?? [];
    const playlists = category.playlists ?? [];
    if (!Array.isArray(patterns) || !patterns.every(isText) || !Array.isArray(playlists) || !playlists.every(isText)) {
      fail(file, `Kategorie ${index} hat ungültige patterns oder playlists`);
    }
    if (patterns.length === 0 && playlists.length === 0) fail(file, `Kategorie ${index} hat keine Regeln`);
    const regexes = patterns.map((pattern, patternIndex) => {
      try {
        return new RegExp(pattern, 'iu');
      } catch {
        fail(file, `Kategorie ${index} hat ein ungültiges Muster ${patternIndex}`);
      }
    });
    return { name, status: category.status, regexes, playlists, titleOnly: category.titleOnly === true };
  });
  const ignoredPlaylists = data.ignoredPlaylists ?? [];
  if (!Array.isArray(ignoredPlaylists) || !ignoredPlaylists.every(isText)) fail(file, 'ignoredPlaylists ist ungültig');
  return { categories, ignoredPlaylists };
}

const pairList = value => Array.isArray(value)
  && value.every(pair => Array.isArray(pair) && pair.length === 2 && pair.every(isText) && pair[0] !== pair[1]);

export function validateDecisions(file, data) {
  if (data === undefined) return { merge: [], separate: [] };
  if (!isObject(data) || !pairList(data.merge ?? []) || !pairList(data.separate ?? [])) {
    fail(file, 'erwartet merge und separate als Listen von Paaren aus Versionsschlüsseln');
  }
  return { merge: data.merge ?? [], separate: data.separate ?? [] };
}

export function validateBaseline(file, data) {
  if (data === undefined) return undefined;
  if (!isObject(data) || !Array.isArray(data.versionKeys) || !data.versionKeys.every(isText)) {
    fail(file, 'erwartet versionKeys als Liste');
  }
  if (data.legacyPatreonDecisions !== undefined
    && (!isObject(data.legacyPatreonDecisions)
      || !pairList(data.legacyPatreonDecisions.merge) || !pairList(data.legacyPatreonDecisions.separate))) {
    fail(file, 'legacyPatreonDecisions enthält ungültige Entscheidungen');
  }
  return data;
}

export function validateThemen(file, data) {
  if (data === undefined) return undefined;
  if (!isObject(data) || !Array.isArray(data.themen)
    || data.themen.some(thema => !isObject(thema) || !isText(thema.name) || !Number.isSafeInteger(thema.anzahl))) {
    fail(file, 'erwartet themen mit name und anzahl');
  }
  return data;
}

// Builds source versions; short YouTube videos are excluded before aggregation.
export function buildVersions({ rss, patreon, videos, playlists, ignoredPlaylists = [] }) {
  const ignored = new Set(ignoredPlaylists);
  const playlistsByVideo = new Map();
  for (const playlist of playlists.playlists) {
    if (ignored.has(playlist.title)) continue;
    for (const entry of playlist.videos) {
      const titles = playlistsByVideo.get(entry.videoId) ?? new Set();
      titles.add(playlist.title);
      playlistsByVideo.set(entry.videoId, titles);
    }
  }
  const episode = (source, prefix, publicUrl) => item => ({
    key: `${prefix}:${safeId(item.guid)}`,
    source,
    title: stripPrivateLinks(item.title),
    publishedAt: new Date(item.publishedAt).toISOString(),
    durationSeconds: item.durationSeconds ?? null,
    ...(item.chapters !== undefined ? {
      chapters: item.chapters.map(({ title, startSeconds }) => {
        const decoded = decodeHTML(title);
        const safe = stripPrivateLinks(decoded);
        return { startSeconds, title: safe === decoded.trim() ? title : (safe || '[Privater Link entfernt]') };
      }),
    } : {}),
    ...(publicUrl && withoutAuth(item.audioUrl) ? { url: withoutAuth(item.audioUrl) } : {}),
  });
  const versions = [
    ...rss.map(episode('retrokompott-rss', 'rss', true)),
    ...patreon.map(post => ({
      key: `patreon-apify:${post.id}`,
      source: 'retrokompott-patreon',
      title: isText(post.title) ? stripPrivateLinks(post.title) || null : null,
      publishedAt: isDate(post.publishedAt) ? new Date(post.publishedAt).toISOString() : null,
      durationSeconds: isDuration(post.durationSeconds) ? post.durationSeconds : null,
      ...(Array.isArray(post.chapters) ? {
        chapters: post.chapters.map(({ title, startSeconds }) => ({
          title: stripPrivateLinks(title) || '[Privater Link entfernt]', startSeconds,
        })),
      } : {}),
      ...(withoutAuth(post.url) ? { url: withoutAuth(post.url) } : {}),
      ...(isText(post.postType) ? { postType: post.postType } : {}),
      isPublic: typeof post.isPublic === 'boolean' ? post.isPublic : null,
      isPaid: typeof post.isPaid === 'boolean' ? post.isPaid : null,
      ...(post.isPublic === false ? { accessNotice: 'Inhalt auf Patreon nur für berechtigte Mitglieder zugänglich' } : {}),
    })),
  ];
  const excludedShortVideos = [];
  const unknownDurationVideos = [];
  for (const video of videos.videos) {
    const duration = isDuration(video.durationSeconds) ? video.durationSeconds : null;
    if (duration !== null && duration <= SHORT_VIDEO_MAX_SECONDS) {
      excludedShortVideos.push(video.id);
      continue;
    }
    if (duration === null) unknownDurationVideos.push(video.id);
    versions.push({
      key: `youtube:${video.id}`,
      source: 'youtube',
      title: video.title,
      publishedAt: new Date(video.publishedAt).toISOString(),
      durationSeconds: duration,
      url: `https://www.youtube.com/watch?v=${encodeURIComponent(video.id)}`,
      playlists: [...(playlistsByVideo.get(video.id) ?? [])].sort(),
    });
  }
  return { versions, excludedShortVideos, unknownDurationVideos };
}
