import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildItems, FILES } from '../aggregator/aggregate.mjs';
import {
  buildVersions, readInput, validateCatalog, validateEpisodes, validatePlaylists, validateVideos,
} from '../aggregator/inputs.mjs';
import { groupVersions } from '../aggregator/merge.mjs';
import { categoryReport } from '../aggregator/categories.mjs';
import { chapterReports, validateRubricCatalog } from '../aggregator/chapters.mjs';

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
  const { versions } = buildVersions({
    rss, patreon: [], videos, playlists, ignoredPlaylists: catalog.ignoredPlaylists,
  });
  const { groups } = groupVersions(versions);
  const items = buildItems(groups, catalog, rubricCatalog);

  return {
    generatedAt: now.toISOString(),
    itemCount: items.length,
    videoCount: versions.filter(version => version.source === 'youtube').length,
    podcastCount: items.filter(item => item.versions.some(version => version.source === 'retrokompott-rss')).length,
    categories: topTen(categoryReport(items, catalog)),
    rubrics: topTen(chapterReports(items, rubricCatalog).rubrics),
  };
}
