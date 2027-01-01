export const MAX_DAYS_APART = 14;
const DAY_MS = 86_400_000;
const SOURCE_ORDER = ['retrokompott-rss', 'retrokompott-patreon', 'youtube'];

// Numbers directly followed by ".<digit>" belong to a date such as "06.03.2023", not to the episode.
const NUMBER = String.raw`(\d{1,3})\b(?![.,/]\d)`;
const VIDEOSTAMMTISCH_NUMBER = [
  // Newer titles put the number first: "Dizzy - 218 - Retrokompott Video Stammtisch - 06.03.2023".
  /[-–]\s*(\d{1,3})\s*[-–]\s*(?:best\s*of\s*)?retro\s*kompott\s*video[\s-]*stammtisch/iu,
  new RegExp(String.raw`video[\s-]*stammtisch\s*[-–#:]?\s*\(?${NUMBER}`, 'iu'),
  /\((\d{1,3})\)/u,
];
const firstNumber = (title, patterns) => {
  for (const pattern of patterns) {
    const match = pattern.exec(title);
    if (match) return Number(match[1]);
  }
  return null;
};
const isVideostammtisch = title => /video[\s-]*stammtisch/iu.test(title);

// First matching format wins, so e.g. "Top 3 Talk 39 - die besten Videostammtische" is never a Videostammtisch number.
// Best-of clips reuse the number of the full Videostammtisch but are separate, much shorter contributions.
const SERIES = [
  ['top3talk', title => firstNumber(title, [new RegExp(String.raw`\btop\s*3\s*talk\s*[-–#]?\s*${NUMBER}`, 'iu')])],
  ['moviekompott', title => firstNumber(title, [new RegExp(String.raw`movie[\s-]*kompott\s*[-–#]?\s*${NUMBER}`, 'iu')])],
  ['videostammtisch-bestof', title => (/best\s*of\b/iu.test(title) && isVideostammtisch(title) ? firstNumber(title, VIDEOSTAMMTISCH_NUMBER) : null)],
  ['videostammtisch', title => (isVideostammtisch(title) ? firstNumber(title, VIDEOSTAMMTISCH_NUMBER.slice(0, 2)) : null)],
  ['stammtisch', title => firstNumber(title, [new RegExp(String.raw`(?<!video[\s-]?)(?:audio[\s-]*)?stammtisch\s*[-–#:]?\s*${NUMBER}`, 'iu')])],
  ['podcast', title => firstNumber(title, [new RegExp(String.raw`^retro\s*kompott\s*(?:podcast\s*)?[-–]?\s*(?:folge\s*)?${NUMBER}`, 'iu')])],
];
const NULLNUMMER = /^retro\s*kompott\s*[-–]?\s*die\s+nullnummer\b/iu;

export function seriesKey(title) {
  if (!title) return null;
  if (NULLNUMMER.test(title)) return 'podcast:0';
  for (const [format, number] of SERIES) {
    const value = number(title);
    if (value !== null) return `${format}:${value}`;
  }
  return null;
}

export const isPreview = title => /\bpreview\b/iu.test(title);
// Split uploads ("PART 1/2", "Teil 1") may be partial, so their durations never prove a conflict.
// "Part" can also name the topic part of a complete episode, so it does not affect the item duration.
export const isPartial = title => /\b(?:part|teil)\s*\d/iu.test(title);
const isFull = version => !isPreview(version.title) && !isPartial(version.title);

const MONTHS = 'january|february|march|april|may|june|july|august|september|october|november|december';
export function normalizeTitle(title) {
  return (title ?? '').toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '')
    .replace(/\b(?:preview|vollversion)\b/gu, ' ')
    .replace(/\b\d{1,2}[./]\d{1,2}[./]\d{2,4}\b/gu, ' ')
    .replace(new RegExp(`\\b(?:${MONTHS})\\s+\\d{1,2},?\\s+\\d{4}\\b`, 'gu'), ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

// A shorter full version below half the longer one indicates a clip or different content.
function durationsCompatible(a, b) {
  if (!isFull(a) || !isFull(b) || a.durationSeconds === null || b.durationSeconds === null) return true;
  return Math.min(a.durationSeconds, b.durationSeconds) >= Math.max(a.durationSeconds, b.durationSeconds) / 2;
}

const exactTitle = title => title.toLowerCase().replace(/\s+/gu, ' ').trim();
// A late re-upload keeps the complete, distinctive original title; generic short titles never qualify.
const isLateArchiveCopy = (a, b) => exactTitle(a.title) === exactTitle(b.title)
  && normalizeTitle(a.title).length >= 15 && durationsCompatible(a, b);

const daysApart = (a, b) => Math.abs(Date.parse(a.publishedAt) - Date.parse(b.publishedAt)) / DAY_MS;
const pairKey = (a, b) => (a < b ? `${a}\n${b}` : `${b}\n${a}`);

function automaticEdges(versions) {
  const edges = [];
  const candidates = [];
  const bySeries = new Map();
  const byTitle = new Map();
  for (const version of versions) {
    if (!version.title || !version.publishedAt) continue;
    const key = seriesKey(version.title);
    if (key) {
      bySeries.set(key, [...(bySeries.get(key) ?? []), version]);
    } else {
      const title = normalizeTitle(version.title);
      if (title) byTitle.set(title, [...(byTitle.get(title) ?? []), version]);
    }
  }

  for (const [key, group] of bySeries) {
    const conflicts = [];
    for (let i = 0; i < group.length; i += 1) {
      for (let j = i + 1; j < group.length; j += 1) {
        if (!durationsCompatible(group[i], group[j])) conflicts.push([group[i], group[j]]);
      }
    }
    if (conflicts.length) {
      for (const [a, b] of conflicts) candidates.push({ reason: 'series-duration-conflict', seriesKey: key, pair: [a, b] });
      continue;
    }
    for (let i = 1; i < group.length; i += 1) edges.push([group[0].key, group[i].key, 'series']);
  }

  for (const group of byTitle.values()) {
    const sources = [...new Set(group.map(version => version.source))];
    for (let s = 0; s < sources.length; s += 1) {
      for (let t = s + 1; t < sources.length; t += 1) {
        const left = group.filter(version => version.source === sources[s]);
        const right = group.filter(version => version.source === sources[t]);
        const fits = (a, b) => daysApart(a, b) <= MAX_DAYS_APART && durationsCompatible(a, b);
        for (const a of left) {
          for (const b of right) {
            if (fits(a, b)) {
              const unique = left.filter(other => fits(other, b)).length === 1 && right.filter(other => fits(a, other)).length === 1;
              if (unique) edges.push([a.key, b.key, 'title-within-14-days']);
              else candidates.push({ reason: 'ambiguous-title', pair: [a, b] });
            } else if (left.length === 1 && right.length === 1 && isLateArchiveCopy(a, b)) {
              edges.push([a.key, b.key, 'identical-title-archive-upload']);
            } else {
              candidates.push({ reason: 'same-title', pair: [a, b] });
            }
          }
        }
      }
    }
  }
  return { edges, candidates };
}

export function groupVersions(versions, decisions = { merge: [], separate: [] }) {
  const known = new Set(versions.map(version => version.key));
  const parent = new Map(versions.map(version => [version.key, version.key]));
  const find = key => {
    while (parent.get(key) !== key) {
      parent.set(key, parent.get(parent.get(key)));
      key = parent.get(key);
    }
    return key;
  };
  const staleDecisions = [...decisions.merge, ...decisions.separate].filter(pair => pair.some(key => !known.has(key)));
  const separate = decisions.separate.filter(pair => pair.every(key => known.has(key)));
  const separated = new Set(separate.map(([a, b]) => pairKey(a, b)));
  const blocked = [];
  const join = (a, b) => {
    const rootA = find(a);
    const rootB = find(b);
    if (rootA === rootB) return true;
    // A confirmed separation must never end up in one item, not even via a third version.
    const violates = separate.some(([x, y]) => {
      const rootX = find(x);
      const rootY = find(y);
      return (rootX === rootA && rootY === rootB) || (rootX === rootB && rootY === rootA);
    });
    if (violates) return false;
    parent.set(rootB, rootA);
    return true;
  };

  for (const [a, b] of decisions.merge) {
    if (known.has(a) && known.has(b) && !separated.has(pairKey(a, b)) && !join(a, b)) blocked.push([a, b]);
  }
  const { edges, candidates } = automaticEdges(versions);
  for (const [a, b] of edges) {
    if (separated.has(pairKey(a, b)) || !join(a, b)) blocked.push([a, b]);
  }

  const decided = new Set([...decisions.merge, ...decisions.separate].map(([a, b]) => pairKey(a, b)));
  const seen = new Set();
  const openCandidates = [];
  for (const candidate of candidates) {
    const [a, b] = candidate.pair;
    const id = pairKey(a.key, b.key);
    if (decided.has(id) || seen.has(id) || find(a.key) === find(b.key)) continue;
    seen.add(id);
    openCandidates.push(candidate);
  }

  const groups = new Map();
  for (const version of versions) {
    const root = find(version.key);
    groups.set(root, [...(groups.get(root) ?? []), version]);
  }
  return { groups: [...groups.values()], candidates: openCandidates, staleDecisions, blocked };
}

export function compareVersions(a, b) {
  return SOURCE_ORDER.indexOf(a.source) - SOURCE_ORDER.indexOf(b.source)
    || (a.publishedAt ?? '\uffff').localeCompare(b.publishedAt ?? '\uffff')
    || a.key.localeCompare(b.key);
}

const isPodcast = version => version.source !== 'youtube';

// Prefers the longest full podcast version, then the longest full YouTube version.
export function itemDuration(versions) {
  const full = versions.filter(version => !isPreview(version.title) && version.durationSeconds !== null);
  for (const pool of [full.filter(isPodcast), full.filter(version => !isPodcast(version))]) {
    if (pool.length) {
      const best = pool.reduce((a, b) => (b.durationSeconds > a.durationSeconds ? b : a));
      return { durationSeconds: best.durationSeconds, durationSource: best.key };
    }
  }
  return { durationSeconds: null, durationSource: null };
}
