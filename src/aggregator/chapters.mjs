import { decodeHTML } from 'entities';
import { basename } from 'node:path';
import { InputError } from './inputs.mjs';

const isText = value => typeof value === 'string' && value.trim().length > 0;
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

export function validateRubricCatalog(file, data) {
  const fail = reason => { throw new InputError(`Eingang ${basename(file)}: ${reason}`); };
  const compile = (patterns, label, allowEmpty = false) => {
    if (!Array.isArray(patterns) || (!allowEmpty && !patterns.length) || !patterns.every(isText)) {
      fail(`${label} enthält ungültige Muster`);
    }
    return patterns.map((pattern, index) => {
      try {
        return new RegExp(pattern, 'iu');
      } catch {
        fail(`${label} hat ein ungültiges Muster ${index}`);
      }
    });
  };
  if (!isObject(data) || !Array.isArray(data.rubrics)) fail('erwartet rubrics und musicPatterns');
  const musicRegexes = compile(data.musicPatterns, 'musicPatterns', true);
  const validateEntries = (entries, label, subrubric = false) => {
    if (!Array.isArray(entries)) fail(`${label} ist keine Liste`);
    const names = new Set();
    return entries.map((entry, index) => {
      if (!isObject(entry) || !isText(entry.name)) fail(`${label} ${index} ohne Namen`);
      const nameKey = entry.name.trim().toLocaleLowerCase('de');
      if (names.has(nameKey)) fail(`${label} ${index} hat einen doppelten Namen`);
      names.add(nameKey);
      const regexes = compile(entry.patterns, `${label} ${index}`);
      if (subrubric) return { name: entry.name, regexes };
      if (entry.requireSubrubric !== undefined && typeof entry.requireSubrubric !== 'boolean') {
        fail(`${label} ${index} hat ungültiges requireSubrubric`);
      }
      return {
        name: entry.name,
        regexes,
        requireSubrubric: entry.requireSubrubric === true,
        subrubrics: validateEntries(entry.subrubrics, `${label} ${index} subrubrics`, true),
      };
    });
  };
  return { musicRegexes, rubrics: validateEntries(data.rubrics, 'rubrics') };
}

function chapterDuration(chapters, index, versionDuration) {
  const start = chapters[index].startSeconds;
  const previous = chapters[index - 1]?.startSeconds;
  const next = chapters[index + 1]?.startSeconds;
  if (previous !== undefined && previous >= start) return null;
  if (next !== undefined && next <= start) return null;
  const end = next ?? versionDuration;
  if (end === null || end === undefined || end < start || (versionDuration !== null && end > versionDuration)) return null;
  return end - start;
}

export function classifyChapters(chapters, versionDuration, catalog) {
  return chapters.map((chapter, index) => {
    const title = decodeHTML(chapter.title);
    const durationSeconds = chapterDuration(chapters, index, versionDuration);
    const base = { ...chapter, durationSeconds, rubrics: [], subrubrics: [], reviewReasons: [] };
    if (catalog.musicRegexes.some(regex => regex.test(title))) return { ...base, classification: 'music' };
    if (durationSeconds === null) return { ...base, classification: 'review', reviewReasons: ['unknown-duration'] };
    if (durationSeconds < 120) return { ...base, classification: 'short' };
    const matched = catalog.rubrics.filter(rubric => rubric.regexes.some(regex => regex.test(title)));
    if (!matched.length) return { ...base, classification: 'review', reviewReasons: ['uncategorized'] };
    const subrubrics = matched.flatMap(rubric => rubric.subrubrics
      .filter(subrubric => subrubric.regexes.some(regex => regex.test(title)))
      .map(subrubric => ({ rubric: rubric.name, name: subrubric.name })));
    const missing = matched.some(rubric => rubric.requireSubrubric
      && !subrubrics.some(subrubric => subrubric.rubric === rubric.name));
    return {
      ...base,
      classification: 'matched',
      rubrics: matched.map(rubric => rubric.name),
      subrubrics,
      reviewReasons: missing ? ['missing-subrubric'] : [],
    };
  });
}

function consecutiveRuns(members, itemsById, keyOwners) {
  const series = new Map();
  for (const id of new Set(members.map(member => member.itemId))) {
    const item = itemsById.get(id);
    if (item.seriesKeys?.length !== 1) continue;
    const key = item.seriesKeys[0];
    const match = /^([^:]+):(\d+)$/u.exec(key);
    if (!match || keyOwners.get(key)?.size !== 1) continue;
    const list = series.get(match[1]) ?? [];
    list.push({ number: Number(match[2]), id });
    series.set(match[1], list);
  }
  const runs = [];
  for (const [seriesKey, entries] of series) {
    entries.sort((a, b) => a.number - b.number || a.id.localeCompare(b.id));
    let run = [];
    const finish = () => {
      if (run.length >= 2) {
        runs.push({ seriesKey, first: run[0].number, last: run.at(-1).number, itemIds: run.map(entry => entry.id) });
      }
    };
    for (const entry of entries) {
      if (run.length && entry.number !== run.at(-1).number + 1) {
        finish();
        run = [];
      }
      run.push(entry);
    }
    finish();
  }
  return runs.sort((a, b) => a.seriesKey.localeCompare(b.seriesKey) || a.first - b.first);
}

export function chapterReports(items, catalog) {
  const itemsById = new Map(items.map(item => [item.id, item]));
  const keyOwners = new Map();
  for (const item of items) {
    for (const key of item.seriesKeys ?? []) {
      const owners = keyOwners.get(key) ?? new Set();
      owners.add(item.id);
      keyOwners.set(key, owners);
    }
  }
  const occurrences = items.flatMap(item => {
    const version = item.versions.find(entry => entry.key === item.chapterSource);
    return (version?.chapters ?? []).map((chapter, chapterIndex) => ({
      itemId: item.id, versionKey: version.key, chapterIndex,
      title: chapter.title, startSeconds: chapter.startSeconds, chapter,
    }));
  });
  const view = ({ itemId, versionKey, chapterIndex, title, startSeconds }) => ({
    itemId, versionKey, chapterIndex, title, startSeconds,
  });
  const rubrics = catalog.rubrics.map(rubric => {
    const members = occurrences.filter(entry => entry.chapter.rubrics.includes(rubric.name));
    return {
      name: rubric.name,
      count: members.length,
      chapters: members.map(view),
      subrubrics: rubric.subrubrics.map(subrubric => {
        const selected = members.filter(entry => entry.chapter.subrubrics
          .some(match => match.rubric === rubric.name && match.name === subrubric.name));
        return {
          name: subrubric.name,
          count: selected.length,
          chapters: selected.map(view),
          consecutiveRuns: consecutiveRuns(selected, itemsById, keyOwners),
        };
      }),
    };
  });
  const review = occurrences.filter(entry => entry.chapter.reviewReasons.length)
    .map(entry => ({ ...view(entry), reasons: entry.chapter.reviewReasons }));
  const eligible = occurrences.filter(({ chapter }) =>
    chapter.classification !== 'music' && chapter.durationSeconds !== null && chapter.durationSeconds >= 120);
  const assigned = eligible.filter(({ chapter }) => chapter.rubrics.length > 0).length;
  const coverage = {
    eligible: eligible.length,
    assigned,
    percent: eligible.length ? Math.round(assigned / eligible.length * 1000) / 10 : null,
    unknownDuration: occurrences.filter(({ chapter }) =>
      chapter.classification !== 'music' && chapter.durationSeconds === null).length,
  };
  return { rubrics, review, coverage };
}
