import { fileURLToPath } from 'node:url';
import { extractChapters } from './retrokompott-rss.mjs';
import { backfillRssDurations, importRssFeed, normalizeRssEpisode } from './rss-import.mjs';

const archivePath = fileURLToPath(new URL('../data/retrokompott-patreon-public.json', import.meta.url));

function hasAuthParameter(value) {
  const url = URL.parse(value.replace(/&(?:amp|#0*38|#x0*26);/gi, '&'));
  return url && [...url.searchParams.keys()].some(key => key.toLowerCase() === 'auth');
}

function stripAuthLinks(text) {
  return text.replace(/https?:\/\/[^\s<>"']+/gi, link => hasAuthParameter(link) ? '' : link);
}

export function sanitizePatreonItem(item) {
  const sanitize = value => {
    if (typeof value === 'string') return stripAuthLinks(value);
    if (Array.isArray(value)) return value.map(sanitize);
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, sanitize(entry)]));
    }
    return value;
  };
  const result = sanitize(item);
  if (result.enclosure?.url === '') delete result.enclosure.url;
  return result;
}

export function normalizePatreonEpisode(item) {
  const clean = sanitizePatreonItem(item);
  return normalizeRssEpisode(clean, extractChapters(clean), { allowMissingAudio: true });
}

function checkedFeedUrl(url) {
  const parsed = typeof url === 'string' ? URL.parse(url) : null;
  if (!parsed || !['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) {
    throw new Error('PATREON_RSS_URL bzw. PATREON_URL fehlt oder ist keine gueltige HTTP(S)-URL.');
  }
  return url;
}

export function importPatreon({
  path = archivePath, url = process.env.PATREON_RSS_URL ?? process.env.PATREON_URL,
} = {}) {
  return importRssFeed({
    path, url: checkedFeedUrl(url), extractChapters, transformItem: sanitizePatreonItem, allowMissingAudio: true,
    redirect: 'error',
  });
}

export function backfillPatreon({
  path = archivePath, url = process.env.PATREON_RSS_URL ?? process.env.PATREON_URL,
} = {}) {
  return backfillRssDurations({
    path, url: checkedFeedUrl(url), transformItem: sanitizePatreonItem, allowMissingAudio: true, redirect: 'error',
  });
}

if (import.meta.main) {
  try {
    if (process.argv.includes('--backfill-durations')) {
      const { filled, missing } = await backfillPatreon();
      console.log(`${filled} Laufzeiten ergänzt, ${missing} Patreon-Episoden weiterhin ohne Laufzeit.`);
    } else {
      const added = await importPatreon();
      console.log(`${added} neue Patreon-Episoden importiert.`);
    }
  } catch (error) {
    const safeMessage = error.message.match(/^RSS-Abruf fehlgeschlagen: HTTP \d{3}$/)?.[0]
      ?? (error.message.startsWith('PATREON_RSS_URL bzw. PATREON_URL fehlt') ? error.message : 'Abruf oder Verarbeitung fehlgeschlagen.');
    console.error(`Patreon-Import fehlgeschlagen: ${safeMessage}`);
    process.exitCode = 1;
  }
}
