import { fileURLToPath } from 'node:url';
import { backfillRssDurations, importRssFeed } from './rss-import.mjs';

const feedUrl = 'https://www.medienpublikation.de/retrocompod/podcastgen/feed.xml';
const archivePath = fileURLToPath(new URL('../data/retrokompott-rss-feed.json', import.meta.url));

export function elapsedSeconds(timestamp) {
  return timestamp.split(':').reduce((seconds, part) => seconds * 60 + Number(part), 0);
}

function chaptersFrom(text) {
  if (!text) return [];

  // In compact Podcast Generator lists, a two-digit hour can touch the preceding title.
  const markers = [...text.matchAll(/^[ \t]*(\d+:[0-5]\d:[0-5]\d)(?=[ \t]|$)|(?<!:)(\d{2}:[0-5]\d:[0-5]\d)(?=[ \t]|$)/gm)]
    .filter(marker => !/^[ \t]+Uhr\b/i.test(text.slice(marker.index + marker[0].length)));
  if (markers.length < 2 && !markers[0]?.[1]) return [];

  return markers.flatMap((marker, index) => {
    const startSeconds = elapsedSeconds(marker[1] ?? marker[2]);
    const title = text.slice(marker.index + marker[0].length, markers[index + 1]?.index)
      .trim().replace(/^[-–—:]\s*/, '').split(/\r?\n/, 1)[0].trim();
    return title && Number.isSafeInteger(startSeconds) ? [{ startSeconds, title }] : [];
  });
}

export function extractChapters(item) {
  return [...chaptersFrom(item.descriptionSnippet), ...chaptersFrom(item.chapterSummarySnippet)];
}

export function importRss({ path = archivePath, url = feedUrl } = {}) {
  return importRssFeed({ path, url, extractChapters });
}

export function backfillRss({ path = archivePath, url = feedUrl } = {}) {
  return backfillRssDurations({ path, url });
}

if (import.meta.main) {
  try {
    if (process.argv.includes('--backfill-durations')) {
      const { filled, missing } = await backfillRss();
      console.log(`${filled} Laufzeiten ergänzt, ${missing} Episoden weiterhin ohne Laufzeit.`);
    } else {
      const added = await importRss();
      console.log(`${added} neue RSS-Episoden importiert.`);
    }
  } catch (error) {
    console.error(`RSS-Import fehlgeschlagen: ${error.message}`);
    process.exitCode = 1;
  }
}
