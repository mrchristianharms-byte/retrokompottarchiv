import { fileURLToPath } from 'node:url';
import { backfillRssDurations, importRssFeed } from './rss-import.mjs';
import { extractChapters } from './chapters.mjs';

export { elapsedSeconds, extractChapters } from './chapters.mjs';

const feedUrl = 'https://www.medienpublikation.de/retrocompod/podcastgen/feed.xml';
const archivePath = fileURLToPath(new URL('../data/fetch/retrokompott-rss-feed.json', import.meta.url));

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
