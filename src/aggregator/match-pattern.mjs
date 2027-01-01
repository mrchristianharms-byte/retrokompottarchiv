import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FILES } from './aggregate.mjs';

const defaultDataDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../data');

// Same flags as the category catalog, so a tested pattern behaves identically there.
export function matchPattern(items, pattern) {
  const regex = new RegExp(pattern, 'iu');
  return items.filter(item => item.versions.some(version => version.title && regex.test(version.title)));
}

export function formatMatch(item) {
  return `${item.publishedAt?.slice(0, 10) ?? '–'}  ${item.categories.join('|') || '-'}  ${item.title ?? '–'}`;
}

async function main([pattern]) {
  if (!pattern) {
    console.error('Aufruf: npm run aggregate:match -- "<regex>"');
    process.exitCode = 1;
    return;
  }
  let items;
  try {
    ({ items } = JSON.parse(await readFile(path.join(defaultDataDir, FILES.aggregated), 'utf8')));
  } catch {
    console.error(`${FILES.aggregated} fehlt oder ist ungültig; zuerst npm run aggregate ausführen.`);
    process.exitCode = 1;
    return;
  }
  let hits;
  try {
    hits = matchPattern(items, pattern);
  } catch (error) {
    console.error(`Ungültiges Muster: ${error.message}`);
    process.exitCode = 1;
    return;
  }
  for (const item of hits) console.log(formatMatch(item));
  const unassigned = hits.filter(item => item.categories.length === 0).length;
  console.log(`${hits.length} Treffer, davon ${unassigned} ohne Kategorie`);
}

if (import.meta.main) {
  await main(process.argv.slice(2));
}
