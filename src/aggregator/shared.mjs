import { compareVersions, itemDuration, seriesKey, isPreview } from './merge.mjs';
import { categorize } from './categories.mjs';
import { classifyChapters } from './chapters.mjs';

export const FILES = {
  rss: 'retrokompott-rss-feed.json',
  patreon: 'retrokompott-patreon-posts.json',
  videos: 'youtube-videos.json',
  playlists: 'youtube-playlists.json',
  catalog: 'retrokompott-kategorien.json',
  rubricCatalog: 'retrokompott-rubriken.json',
  themen: 'retrokompott-patreon-themen.json',
  decisions: 'retrokompott-merge-decisions.json',
  baseline: 'retrokompott-baseline.json',
  aggregated: 'retrokompott-aggregated.json',
  unassigned: 'retrokompott-unassigned.json',
  chaptersReview: 'retrokompott-chapters-review.json',
};

export function buildItems(groups, catalog, rubricCatalog) {
  return groups.map(group => {
    const versions = [...group].sort(compareVersions);
    const [representative] = versions;
    const series = [...new Set(versions.map(version => seriesKey(version.title)).filter(Boolean))].sort();
    return {
      id: `item:${representative.key}`,
      title: representative.title,
      publishedAt: versions.map(version => version.publishedAt).filter(Boolean).sort()[0] ?? null,
      ...(series.length ? { seriesKeys: series } : {}),
      categories: categorize(versions, catalog),
      ...itemDuration(versions),
      chapterSource: versions.find(version => version.chapters?.length)?.key ?? null,
      versions: versions.map(version => ({
        ...version,
        ...(version.chapters ? { chapters: classifyChapters(version.chapters, version.durationSeconds, rubricCatalog) } : {}),
        ...(isPreview(version.title) ? { preview: true } : {}),
      })),
    };
  }).sort((a, b) => (a.publishedAt ?? '\uffff').localeCompare(b.publishedAt ?? '\uffff') || a.id.localeCompare(b.id));
}
