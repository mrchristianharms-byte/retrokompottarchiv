export const COVERAGE_TARGET = 0.9;

// Title patterns apply to every version; playlists only to YouTube versions and never override a title-only category.
export function categorize(versions, catalog) {
  const names = new Set();
  for (const category of catalog.categories) {
    if (category.regexes.some(regex => versions.some(version => version.title && regex.test(version.title)))) names.add(category.name);
  }
  const titleOnly = catalog.categories.some(category => category.titleOnly && names.has(category.name));
  if (!titleOnly) {
    for (const category of catalog.categories) {
      if (category.playlists.some(playlist => versions.some(version => version.playlists?.includes(playlist)))) {
        names.add(category.name);
      }
    }
  }
  return catalog.categories.map(category => category.name).filter(name => names.has(name));
}

const ratio = (part, total) => (total === 0 ? null : part / total);
const percent = value => (value === null ? null : Math.round(value * 1000) / 10);

export function coverage(items, isAssigned, { emptyReached = false } = {}) {
  const assigned = items.filter(isAssigned).length;
  const value = ratio(assigned, items.length);
  return {
    items: items.length,
    assigned,
    unassigned: items.length - assigned,
    percent: percent(value),
    targetPercent: COVERAGE_TARGET * 100,
    targetReached: value === null ? emptyReached : value >= COVERAGE_TARGET,
  };
}

const sumKnown = items => items.reduce((sum, item) => sum + (item.durationSeconds ?? 0), 0);
const hours = seconds => Math.round(seconds / 360) / 10;

export function categoryReport(items, catalog) {
  return catalog.categories.map(category => {
    const members = items.filter(item => item.categories.includes(category.name));
    const known = sumKnown(members);
    return {
      name: category.name,
      status: category.status,
      count: members.length,
      durationSecondsKnown: known,
      durationHoursKnown: hours(known),
      unknownDurationCount: members.filter(item => item.durationSeconds === null).length,
      firstPublishedAt: members.find(item => item.publishedAt)?.publishedAt ?? null,
      lastPublishedAt: members.filter(item => item.publishedAt).at(-1)?.publishedAt ?? null,
      // A category is a recurring series; a single hit cannot establish one.
      questionable: members.length <= 1,
      items: members.map(item => ({ id: item.id, title: item.title, publishedAt: item.publishedAt })),
    };
  });
}

export function totals(items) {
  const known = sumKnown(items);
  return {
    items: items.length,
    durationSecondsKnown: known,
    durationHoursKnown: hours(known),
    unknownDurationCount: items.filter(item => item.durationSeconds === null).length,
  };
}

export function unassignedReport(items, catalog) {
  const fresh = new Set(catalog.categories.filter(category => category.status === 'new').map(category => category.name));
  return items.flatMap(item => {
    const newCategories = item.categories.filter(name => fresh.has(name));
    const reasons = [
      ...(item.categories.length === 0 ? ['uncategorized'] : []),
      ...(newCategories.length ? ['new-category'] : []),
    ];
    if (!reasons.length) return [];
    return [{
      id: item.id,
      reasons,
      newCategories,
      categories: item.categories,
      title: item.title,
      publishedAt: item.publishedAt,
      versions: item.versions.map(({ key, source, title, publishedAt }) => ({ key, source, title, publishedAt })),
    }];
  });
}

const PATREON_THEMEN_ALIASES = { Retrokompott: 'Retrokompott Podcast', 'Top 3': 'Top 3 Talk', Unterstuetzerkompott: 'Unterstützerkompott' };

// Manual Patreon sums stay aggregate numbers; they are compared, never turned into per-item assignments.
export function patreonThemenReport(themen, items, catalog) {
  if (!themen) return null;
  const names = new Set(catalog.categories.map(category => category.name));
  const patreonVersions = items.flatMap(item => item.versions
    .filter(version => version.source === 'retrokompott-patreon')
    .map(() => item.categories));
  return {
    stand: themen.stand ?? null,
    themen: themen.themen.map(({ name, anzahl }) => {
      const category = PATREON_THEMEN_ALIASES[name] ?? (names.has(name) ? name : null);
      return {
        name,
        anzahlManuell: anzahl,
        kategorie: category,
        patreonVersionenNachRegeln: category ? patreonVersions.filter(categories => categories.includes(category)).length : null,
      };
    }),
  };
}
