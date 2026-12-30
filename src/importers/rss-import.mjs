import { mkdir, mkdtemp, open, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import Parser from 'rss-parser';

const parser = new Parser({
  customFields: {
    item: [
      ['description', 'description', { includeSnippet: true }],
      ['itunes:summary', 'chapterSummary', { includeSnippet: true }],
    ],
  },
});

export async function parseFeed(xml) {
  const { items } = await parser.parseString(xml);
  return items;
}

function validUrl(value) {
  const url = typeof value === 'string' && URL.parse(value);
  return url && (url.protocol === 'https:' || url.protocol === 'http:');
}

function nonempty(value) {
  return typeof value === 'string' && value.trim() !== '';
}

function validEpisode(episode, allowMissingAudio = false) {
  return episode && nonempty(episode.guid) && nonempty(episode.title)
    && typeof episode.publishedAt === 'string' && Number.isFinite(Date.parse(episode.publishedAt))
    && typeof episode.description === 'string'
    && (validUrl(episode.audioUrl) || (allowMissingAudio && episode.audioUrl === undefined))
    && Array.isArray(episode.chapters) && episode.chapters.every(chapter =>
      chapter && Number.isSafeInteger(chapter.startSeconds) && chapter.startSeconds >= 0
      && nonempty(chapter.title));
}

export function normalizeRssEpisode(item, chapters, { allowMissingAudio = false } = {}) {
  const episode = {
    guid: item.guid,
    title: item.title,
    publishedAt: item.isoDate,
    description: item.descriptionSnippet ?? '',
    ...(item.enclosure?.url === undefined ? {} : { audioUrl: item.enclosure.url }),
    chapters: [...new Map(chapters.map(chapter => [JSON.stringify(chapter), chapter])).values()]
      .sort((a, b) => a.startSeconds - b.startSeconds),
  };
  if (!validEpisode(episode, allowMissingAudio)) {
    throw new Error(`Ungueltige RSS-Episode: ${item.guid ?? item.title ?? '(ohne Kennung)'}`);
  }
  return episode;
}

async function readArchive(path, allowMissingAudio) {
  let file;
  try {
    file = await open(path, 'r');
  } catch (error) {
    if (error.code === 'ENOENT') return { episodes: [] };
    throw error;
  }
  let json;
  let modifiedAt;
  try {
    json = await file.readFile('utf8');
    ({ mtime: modifiedAt } = await file.stat());
  } finally {
    await file.close();
  }
  let episodes;
  try {
    episodes = JSON.parse(json);
  } catch (error) {
    throw new Error(`Ungueltiges JSON in ${path}: ${error.message}`, { cause: error });
  }
  if (!Array.isArray(episodes) || !episodes.every(episode => validEpisode(episode, allowMissingAudio))
      || new Set(episodes.map(episode => episode.guid)).size !== episodes.length) {
    throw new Error(`Ungueltige Episodendaten in ${path}`);
  }
  return { episodes, modifiedAt };
}

async function writeArchive(path, episodes) {
  const directory = dirname(path);
  await mkdir(directory, { recursive: true });
  const tempDirectory = await mkdtemp(join(directory, '.rss-import-'));
  const tempPath = join(tempDirectory, 'episodes.json');
  try {
    const json = JSON.stringify(episodes, null, 2)
      .replaceAll('\u2028', '\\u2028')
      .replaceAll('\u2029', '\\u2029');
    await writeFile(tempPath, `${json}\n`);
    await rename(tempPath, path);
  } finally {
    await rm(tempDirectory, { recursive: true });
  }
}

export async function importRssFeed({
  path, url, extractChapters = () => [], transformItem = item => item, allowMissingAudio = false,
  redirect = 'follow',
}) {
  const { episodes: existing, modifiedAt } = await readArchive(path, allowMissingAudio);
  const latest = existing.reduce((date, episode) => Math.max(date, Date.parse(episode.publishedAt)), -Infinity);
  const seen = new Set(existing.map(episode => episode.guid));
  const response = await fetch(url, {
    headers: modifiedAt ? { 'If-Modified-Since': modifiedAt.toUTCString() } : undefined,
    signal: AbortSignal.timeout(30_000),
    redirect,
  });
  if (response.status === 304 && modifiedAt) return 0;
  if (!response.ok) throw new Error(`RSS-Abruf fehlgeschlagen: HTTP ${response.status}`);

  const added = [];
  for (const rawItem of await parseFeed(await response.text())) {
    const item = transformItem(rawItem);
    if (seen.has(item.guid)) continue;
    const episode = normalizeRssEpisode(item, extractChapters(item), { allowMissingAudio });
    if (Date.parse(episode.publishedAt) < latest) continue;
    seen.add(episode.guid);
    added.push(episode);
  }
  if (added.length) {
    added.sort((a, b) => Date.parse(a.publishedAt) - Date.parse(b.publishedAt)
      || (a.guid < b.guid ? -1 : Number(a.guid > b.guid)));
    await writeArchive(path, [...existing, ...added]);
  }
  return added.length;
}
