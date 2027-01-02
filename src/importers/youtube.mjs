import { fileURLToPath } from 'node:url';
import { syncYoutube } from './youtube/fetch-youtube.mjs';
import { parseChannelHandle } from './youtube/fetch-youtube-videos.mjs';

const videosCacheFile = fileURLToPath(new URL('../data/fetch/youtube-videos.json', import.meta.url));
const playlistsCacheFile = fileURLToPath(new URL('../data/fetch/youtube-playlists.json', import.meta.url));

function redactKey(value, apiKey) {
  const text = String(value);
  return apiKey ? text.replaceAll(apiKey, '[entfernt]') : text;
}

export async function importYoutube({
  channel = process.env.YOUTUBE_KANAL,
  apiKey = process.env.GOOGLE_YT_DATA_API_KEY,
  videosPath = videosCacheFile,
  playlistsPath = playlistsCacheFile,
  fetchImpl = fetch,
  sleep,
  log = console.log,
} = {}) {
  let handle;
  try {
    handle = parseChannelHandle(channel);
  } catch {
    throw new Error('YOUTUBE_KANAL fehlt oder ist kein gültiger YouTube-Handle.');
  }
  const key = apiKey?.trim() || null;
  try {
    return await syncYoutube({
      channel: handle,
      apiKey: key,
      videosCacheFile: videosPath,
      playlistsCacheFile: playlistsPath,
      fetchImpl,
      sleep,
      log: message => log(redactKey(message, key)),
    });
  } catch (error) {
    throw new Error(redactKey(error instanceof Error ? error.message : error, key));
  }
}

if (import.meta.main) {
  try {
    const result = await importYoutube();
    const pending = result.videos.pendingDurationVideoIds ?? [];
    if (pending.length) {
      console.warn(`Warnung: YouTube-Import unvollständig, ${pending.length} Videos ohne gültige Laufzeit stehen aus. Erneut \`npm run import:youtube\` ausführen.`);
    }
  } catch (error) {
    console.error(`YouTube-Import fehlgeschlagen: ${error.message}`);
    process.exitCode = 1;
  }
}
