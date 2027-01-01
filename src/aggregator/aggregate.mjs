import { rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  InputError, buildVersions, readInput, validateBaseline, validateCatalog, validateDecisions,
  validateEpisodes, validatePlaylists, validateThemen, validateVideos,
} from './inputs.mjs';
import { groupVersions } from './merge.mjs';
import { categoryReport, coverage, patreonThemenReport, totals, unassignedReport } from './categories.mjs';
import { chapterReports, validateRubricCatalog } from './chapters.mjs';
import { readPatreonArchive } from '../importers/patreon-apify.mjs';
import { buildItems, FILES } from './shared.mjs';

export { buildItems, FILES } from './shared.mjs';

const defaultDataDir = fileURLToPath(new URL('../data/', import.meta.url));

// Writes every output to a temporary file first, so a failure never leaves a half-written result behind.
async function writeAllAtomically(outputs) {
  const temporary = outputs.map(({ path }) => `${path}.tmp`);
  try {
    for (const [index, { data }] of outputs.entries()) {
      await writeFile(temporary[index], `${JSON.stringify(data, null, 2)}\n`);
    }
    for (const [index, { path }] of outputs.entries()) await rename(temporary[index], path);
  } catch (error) {
    await Promise.all(temporary.map(file => rm(file, { force: true })));
    throw error;
  }
}

const candidateView = ({ reason, seriesKey: key, pair }) => ({
  reason,
  ...(key ? { seriesKey: key } : {}),
  versions: pair.map(({ key: versionKey, source, title, publishedAt, durationSeconds }) => ({
    key: versionKey, source, title, publishedAt, durationSeconds,
  })),
});

function legacyPatreonDecisions(decisions) {
  const normalize = pairs => pairs.filter(pair => pair.some(key => key.startsWith('patreon:')))
    .map(pair => [...pair].sort())
    .sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : JSON.stringify(a) > JSON.stringify(b) ? 1 : 0));
  return { merge: normalize(decisions.merge), separate: normalize(decisions.separate) };
}

export async function aggregate({ dataDir = defaultDataDir, confirmBaseline = false, now = new Date(), log = console.log } = {}) {
  const path = name => join(dataDir, FILES[name]);
  const rss = validateEpisodes(path('rss'), await readInput(path('rss')));
  let patreon;
  try {
    patreon = await readPatreonArchive(path('patreon'));
  } catch (error) {
    throw new InputError(`Eingang ${FILES.patreon}: ${error.message}`);
  }
  if (!patreon) throw new InputError(`Eingang ${FILES.patreon}: fehlt`);
  const videos = validateVideos(path('videos'), await readInput(path('videos')));
  const playlists = validatePlaylists(path('playlists'), await readInput(path('playlists')));
  const catalog = validateCatalog(path('catalog'), await readInput(path('catalog')));
  const rubricCatalog = validateRubricCatalog(path('rubricCatalog'), await readInput(path('rubricCatalog')));
  const themen = validateThemen(path('themen'), await readInput(path('themen'), { optional: true }));
  const decisionsFile = await readInput(path('decisions'), { optional: true });
  const decisions = validateDecisions(path('decisions'), decisionsFile);
  const baseline = validateBaseline(path('baseline'), await readInput(path('baseline'), { optional: true }));

  const { versions, excludedShortVideos, unknownDurationVideos } = buildVersions({
    rss, patreon, videos, playlists, ignoredPlaylists: catalog.ignoredPlaylists,
  });
  const { groups, candidates, staleDecisions, blocked } = groupVersions(versions, decisions);
  const items = buildItems(groups, catalog, rubricCatalog);

  const established = new Set(catalog.categories.filter(category => category.status === 'established').map(category => category.name));
  const hasEstablished = item => item.categories.some(name => established.has(name));
  const legacyDecisions = legacyPatreonDecisions(decisions);
  const hasLegacyDecisions = legacyDecisions.merge.length > 0 || legacyDecisions.separate.length > 0;
  const confirmedLegacyDecisions = baseline?.legacyPatreonDecisions
    ? legacyPatreonDecisions(baseline.legacyPatreonDecisions) : { merge: [], separate: [] };
  const staleBaseline = baseline && (baseline.versionKeys.some(key => key.startsWith('patreon:'))
    || (hasLegacyDecisions && JSON.stringify(legacyDecisions) !== JSON.stringify(confirmedLegacyDecisions)));
  const baselineKeys = baseline && !staleBaseline && new Set(baseline.versionKeys);
  const newItems = baselineKeys ? items.filter(item => item.versions.every(version => !baselineKeys.has(version.key))) : null;
  const generatedAt = now.toISOString();
  const categories = categoryReport(items, catalog);
  const unassigned = unassignedReport(items, catalog);
  const chapterResults = chapterReports(items, rubricCatalog);

  const result = {
    generatedAt,
    sources: {
      'retrokompott-rss': rss.length,
      'retrokompott-patreon': patreon.length,
      youtube: videos.videos.length,
      youtubePlaylists: playlists.playlists.length,
    },
    summary: {
      ...totals(items),
      versions: versions.length,
      excludedShortVideos: excludedShortVideos.length,
      unknownDurationVideos,
      candidates: candidates.length,
      staleDecisions,
      blockedByDecisions: blocked,
    },
    coverage: coverage(items, item => item.categories.length > 0),
    newItemsCoverage: newItems
      ? { available: true, baselineConfirmedAt: baseline.confirmedAt ?? null, ...coverage(newItems, hasEstablished, { emptyReached: true }) }
      : { available: false, reason: staleBaseline
        ? 'Alter Patreon-RSS-Datenstand oder alte Entscheidungen sind nicht bestätigt; mit --confirm-baseline neu bestätigen.'
        : 'Kein bestätigter Datenstand; mit --confirm-baseline bestätigen.' },
    questionableCategories: categories.filter(category => category.questionable).map(category => category.name),
    categories,
    rubrics: chapterResults.rubrics,
    patreonThemen: patreonThemenReport(themen, items, catalog),
    candidates: candidates.map(candidateView),
    items,
  };
  const outputs = [
    { path: path('aggregated'), data: result },
    { path: path('unassigned'), data: { generatedAt, count: unassigned.length, items: unassigned } },
    { path: path('chaptersReview'), data: { generatedAt, count: chapterResults.review.length, items: chapterResults.review } },
    {
      path: path('decisions'),
      data: {
        hinweis: 'Paare aus candidates nach Prüfung nach merge (derselbe Beitrag) oder separate (verschiedene Beiträge) verschieben.',
        merge: decisions.merge,
        separate: decisions.separate,
        candidates: result.candidates,
      },
    },
  ];
  if (confirmBaseline) {
    outputs.push({ path: path('baseline'), data: {
      confirmedAt: generatedAt,
      versionKeys: versions.map(version => version.key).sort(),
      ...(hasLegacyDecisions ? { legacyPatreonDecisions: legacyDecisions } : {}),
    } });
  }
  await writeAllAtomically(outputs);

  const { coverage: all, newItemsCoverage: fresh } = result;
  log(`${items.length} Beiträge aus ${versions.length} Versionen; ${excludedShortVideos.length} Kurzvideos ausgeschlossen.`);
  log(`Abdeckung: ${all.assigned}/${all.items} (${all.percent ?? '–'} %), Ziel ${all.targetPercent} %.`);
  if (!all.targetReached) log(`WARNUNG: Abdeckung unter ${all.targetPercent} %, Ziel nicht erreicht.`);
  if (!fresh.available) log(`Abdeckung neuer Beiträge: nicht verfügbar (${fresh.reason}).`);
  else {
    log(`Abdeckung neuer Beiträge mit etablierten Kategorien: ${fresh.assigned}/${fresh.items} (${fresh.percent ?? '–'} %).`);
    if (!fresh.targetReached) log(`WARNUNG: Abdeckung neuer Beiträge unter ${fresh.targetPercent} %, Ziel nicht erreicht.`);
  }
  if (unknownDurationVideos.length) log(`${unknownDurationVideos.length} YouTube-Videos ohne Laufzeit: Kurzvideo-Prüfung ungeklärt.`);
  if (result.questionableCategories.length) log(`${result.questionableCategories.length} fragliche Kategorien mit höchstens einem Beitrag.`);
  log(`${unassigned.length} Beiträge in ${FILES.unassigned}, ${candidates.length} Dublettenkandidaten in ${FILES.decisions}.`);
  const chapterCoverage = chapterResults.coverage;
  log(`Rubrikabdeckung: ${chapterCoverage.assigned}/${chapterCoverage.eligible} (${chapterCoverage.percent ?? '–'} %); ${chapterCoverage.unknownDuration} Kapitel mit unbekannter Dauer ausgeschlossen.`);
  log(`${chapterResults.review.length} Kapitel zur Prüfung in ${FILES.chaptersReview}.`);
  if (staleDecisions.length) log(`${staleDecisions.length} Entscheidungen verweisen auf unbekannte Versionen.`);
  if (confirmBaseline) log(`Datenstand bestätigt: ${FILES.baseline}.`);
  return result;
}

if (import.meta.main) {
  try {
    await aggregate({ confirmBaseline: process.argv.includes('--confirm-baseline') });
  } catch (error) {
    console.error(`Aggregation fehlgeschlagen: ${error instanceof InputError ? error.message : 'unerwarteter Fehler'}`);
    if (!(error instanceof InputError) && error?.code) console.error(`Fehlercode: ${error.code}`);
    process.exitCode = 1;
  }
}
