import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildItems, FILES } from '../aggregator/shared.mjs';
import {
  InputError, buildVersions, readInput, validateCatalog, validateEpisodes, validatePlaylists, validateVideos,
} from '../aggregator/inputs.mjs';
import { groupVersions, itemDuration } from '../aggregator/merge.mjs';
import { categoryReport, totals } from '../aggregator/categories.mjs';
import { chapterReports, validateRubricCatalog } from '../aggregator/chapters.mjs';
import { readPatreonArchive } from '../importers/patreon-apify.mjs';

const defaultDataDir = fileURLToPath(new URL('../data/', import.meta.url));

function topTen(entries) {
  return entries
    .filter(entry => entry.count > 0)
    .map(({ name, count }) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'de') || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .slice(0, 10);
}

export async function publicStatistics({ dataDir = defaultDataDir, now = new Date() } = {}) {
  const path = name => join(dataDir, FILES[name]);
  const rss = validateEpisodes(path('rss'), await readInput(path('rss')));
  const videos = validateVideos(path('videos'), await readInput(path('videos')));
  const playlists = validatePlaylists(path('playlists'), await readInput(path('playlists')));
  const catalog = validateCatalog(path('catalog'), await readInput(path('catalog')));
  const rubricCatalog = validateRubricCatalog(path('rubricCatalog'), await readInput(path('rubricCatalog')));
  let patreon;
  try {
    patreon = await readPatreonArchive(path('patreon'));
  } catch (error) {
    throw new InputError(`Eingang ${FILES.patreon}: ${error.message}`);
  }
  if (!patreon) throw new InputError(`Eingang ${FILES.patreon}: fehlt`);
  const { versions } = buildVersions({
    rss, patreon, videos, playlists, ignoredPlaylists: catalog.ignoredPlaylists,
  });
  const { groups } = groupVersions(versions);
  const items = buildItems(groups, catalog, rubricCatalog);
  const categories = categoryReport(items, catalog);
  const rubrics = chapterReports(items, rubricCatalog).rubrics;
  const youtubeVersions = versions.filter(version => version.source === 'youtube');
  const podcastItems = items.filter(item => item.versions.some(version => version.source === 'retrokompott-rss'));

  // Publish only aggregate counts and catalog names, never Patreon post contents.
  return {
    generatedAt: now.toISOString(),
    itemCount: items.length,
    videoCount: youtubeVersions.length,
    podcastCount: podcastItems.length,
    patreonPostCount: patreon.length,
    categoryCount: categories.filter(category => category.count > 0).length,
    categorizedItemCount: items.filter(item => item.categories.length > 0).length,
    chapterItemCount: items.filter(item => item.chapterSource !== null).length,
    videoHoursKnown: totals(youtubeVersions).durationHoursKnown,
    // Restrict selection to RSS so a different source cannot fill an unknown podcast duration.
    podcastHoursKnown: totals(podcastItems.map(item =>
      itemDuration(item.versions.filter(version => version.source === 'retrokompott-rss')))).durationHoursKnown,
    categories: topTen(categories),
    rubrics: topTen(rubrics),
  };
}
