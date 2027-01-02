import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeHTML } from 'entities';
import { ELEMENT_NODE, TEXT_NODE, parse } from 'ultrahtml';
import { extractChapters, normalizeChapters } from './chapters.mjs';

const API_URL = 'https://api.apify.com/v2';
const ACTOR_PATH = '/acts/solidcode~patreon-scraper/runs';
const CREATOR_URL = 'https://www.patreon.com/retrokompott';
export const archivePath = fileURLToPath(new URL('../data/fetch/retrokompott-patreon-posts.json', import.meta.url));
const sleepDefault = ms => new Promise(resolve => setTimeout(resolve, ms));
class PaginationError extends Error {}

function configuration(token, monthlyLimit) {
  if (typeof token !== 'string' || !token.trim()) {
    throw new Error('APIFY_TOKEN fehlt.');
  }
  if (typeof monthlyLimit !== 'string' || !monthlyLimit.trim()) {
    throw new Error('APIFY_LIMIT_PER_MONTH fehlt oder ist ungültig.');
  }
  const limit = Number(monthlyLimit);
  if (!Number.isFinite(limit) || limit <= 0) {
    throw new Error('APIFY_LIMIT_PER_MONTH muss eine positive Zahl in USD sein.');
  }
  return { token: token.trim(), limit };
}

async function apifyResponse(path, { token, fetchImpl, method = 'GET', body } = {}) {
  let response;
  try {
    response = await fetchImpl(`${API_URL}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      redirect: 'error',
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new Error('Apify-Anfrage fehlgeschlagen: Netzwerk- oder Weiterleitungsfehler.');
  }
  if (!response.ok) throw new Error(`Apify-Anfrage fehlgeschlagen: HTTP ${response.status}.`);
  return response;
}

async function responseJson(response) {
  try {
    return await response.json();
  } catch {
    throw new Error('Apify-Anfrage fehlgeschlagen: ungültige JSON-Antwort.');
  }
}

async function apifyJson(path, options) {
  return responseJson(await apifyResponse(path, options));
}

export async function readApifyBudget({
  token = process.env.APIFY_TOKEN,
  monthlyLimit = process.env.APIFY_LIMIT_PER_MONTH,
  fetchImpl = fetch,
  now = new Date(),
} = {}) {
  const config = configuration(token, monthlyLimit);
  const response = await apifyJson('/users/me/limits', { token: config.token, fetchImpl });
  const cycle = response?.data?.monthlyUsageCycle;
  const usage = response?.data?.current?.monthlyUsageUsd;
  const accountLimit = response?.data?.limits?.maxMonthlyUsageUsd;
  const start = Date.parse(cycle?.startAt);
  const end = Date.parse(cycle?.endAt);
  const time = now instanceof Date ? now.getTime() : NaN;
  if (!Number.isFinite(usage) || usage < 0 || !Number.isFinite(accountLimit) || accountLimit < 0
    || !Number.isFinite(start) || !Number.isFinite(end) || !Number.isFinite(time)
    || start > end || time < start || time > end) {
    throw new Error('Apify-Budgetabfrage lieferte ungültigen Verbrauch, Account-Limit oder Abrechnungszeitraum.');
  }
  if (accountLimit > config.limit) {
    throw new Error('Das Apify-Account-Limit liegt über APIFY_LIMIT_PER_MONTH; bitte das Account-Limit in Apify anpassen.');
  }
  const remainingUsd = Math.floor(Math.max(0, Math.min(config.limit, accountLimit) - usage) * 1_000_000) / 1_000_000;
  if (remainingUsd <= 0) {
    throw new Error(`Apify-Monatsbudget für ${cycle.startAt} bis ${cycle.endAt} ausgeschöpft.`);
  }
  return { remainingUsd, usageUsd: usage, cycle: { startAt: cycle.startAt, endAt: cycle.endAt } };
}

const isApifyId = value => typeof value === 'string' && /^[A-Za-z0-9]+$/.test(value);

export async function runPatreonActor({
  token = process.env.APIFY_TOKEN,
  monthlyLimit = process.env.APIFY_LIMIT_PER_MONTH,
  maxPosts,
  fetchImpl = fetch,
  sleep = sleepDefault,
  now = () => new Date(),
  maxPolls = 1800,
  priorRun,
} = {}) {
  if (![0, 20].includes(maxPosts)) throw new Error('Ungültige Anzahl für den Patreon-Abruf.');
  if (!Number.isSafeInteger(maxPolls) || maxPolls <= 0) throw new Error('Ungültige Anzahl für die Actor-Statusabfrage.');
  const { token: cleanToken } = configuration(token, monthlyLimit);
  const budget = await readApifyBudget({ token: cleanToken, monthlyLimit, fetchImpl, now: now() });
  if (priorRun) {
    const sameCycle = priorRun.budget.cycle.startAt === budget.cycle.startAt
      && priorRun.budget.cycle.endAt === budget.cycle.endAt;
    if (!sameCycle || budget.usageUsd + 1e-9 < priorRun.budget.usageUsd + priorRun.usageTotalUsd) {
      throw new Error('Mögliche Importlücke: Kosten des ersten Laufs sind im aktuellen Accountverbrauch nicht nachweisbar.');
    }
  }
  const query = new URLSearchParams({ maxTotalChargeUsd: String(budget.remainingUsd) });
  const response = await apifyJson(`${ACTOR_PATH}?${query}`, {
    token: cleanToken,
    fetchImpl,
    method: 'POST',
    body: { startUrls: [CREATOR_URL], includePosts: true, maxPostsPerCreator: maxPosts, maxResults: 1 },
  });
  let run = response?.data;
  if (!isApifyId(run?.id)) throw new Error('Apify-Actor lieferte keine gültige Lauf-ID.');
  const runId = run.id;
  for (let count = 0; count <= maxPolls; count += 1) {
    if (run?.id !== runId) throw new Error('Apify-Actor lieferte eine widersprüchliche Lauf-ID.');
    if (run.status === 'SUCCEEDED') {
      if (!isApifyId(run.defaultDatasetId)) throw new Error('Apify-Actor lieferte keine gültige Dataset-ID.');
      if (typeof run.statusMessage === 'string'
        && /(?:limit|budget|charge).{0,40}(?:reached|exceeded|exhausted)|(?:reached|exceeded|exhausted).{0,40}(?:limit|budget|charge)/i.test(run.statusMessage)) {
        throw new Error('Apify-Actor wurde erkennbar durch ein Limit abgeschnitten.');
      }
      if (Number.isFinite(run.usageTotalUsd) && run.usageTotalUsd >= budget.remainingUsd) {
        throw new Error('Apify-Actor hat das Laufkostenlimit erreicht.');
      }
      return { run, budget };
    }
    if (['FAILED', 'TIMING-OUT', 'TIMED-OUT', 'ABORTING', 'ABORTED'].includes(run?.status)) {
      throw new Error(`Apify-Actor nicht erfolgreich abgeschlossen (${run.status}).`);
    }
    if (!['READY', 'RUNNING'].includes(run?.status)) throw new Error('Apify-Actor lieferte einen ungültigen Status.');
    if (count === maxPolls) throw new Error('Zeitüberschreitung beim Warten auf den Apify-Actor.');
    await sleep(2000);
    const updated = await apifyJson(`/actor-runs/${runId}`, { token: cleanToken, fetchImpl });
    run = updated?.data;
  }
  throw new Error('Apify-Actor konnte nicht abgeschlossen werden.');
}

function paginationValue(response, name) {
  const value = response.headers.get(`X-Apify-Pagination-${name}`);
  if (value === null || !/^(?:0|[1-9]\d*)$/.test(value) || !Number.isSafeInteger(Number(value))) {
    throw new Error(`Apify-Dataset: ungültiger oder fehlender Pagination-${name}-Header.`);
  }
  return Number(value);
}

export async function readPatreonDataset({
  datasetId,
  token = process.env.APIFY_TOKEN,
  fetchImpl = fetch,
  pageSize = 100,
} = {}) {
  if (!isApifyId(datasetId)) throw new Error('Ungültige Apify-Dataset-ID.');
  if (typeof token !== 'string' || !token.trim()) throw new Error('APIFY_TOKEN fehlt.');
  if (!Number.isSafeInteger(pageSize) || pageSize <= 0) throw new Error('Ungültige Apify-Seitengröße.');
  const posts = [];
  const ids = new Set();
  let offset = 0;
  let expectedTotal;
  do {
    const query = new URLSearchParams({ format: 'json', offset: String(offset), limit: String(pageSize) });
    const response = await apifyResponse(`/datasets/${datasetId}/items?${query}`, { token: token.trim(), fetchImpl });
    const pageOffset = paginationValue(response, 'Offset');
    const pageLimit = paginationValue(response, 'Limit');
    const count = paginationValue(response, 'Count');
    const total = paginationValue(response, 'Total');
    const items = await responseJson(response);
    const problems = [
      ...(!Array.isArray(items) ? ['Ergebnis ist keine Liste'] : []),
      ...(pageOffset !== offset ? ['Offset stimmt nicht mit der Anfrage überein'] : []),
      ...(pageLimit <= 0 || pageLimit > pageSize ? ['Limit ist ungültig'] : []),
      ...(Array.isArray(items) && count !== items.length ? ['Count stimmt nicht mit der Anzahl der Einträge überein'] : []),
      ...(count > pageLimit ? ['Count überschreitet das Limit'] : []),
      ...(offset + count > total ? ['Seite überschreitet Total'] : []),
      ...(expectedTotal !== undefined && expectedTotal !== total ? ['Total hat sich geändert'] : []),
      ...(count === 0 && offset < total ? ['leere Seite vor Dataset-Ende'] : []),
    ];
    if (problems.length) {
      const actualCount = Array.isArray(items) ? items.length : 'keine Liste';
      throw new PaginationError(`Apify-Dataset: widersprüchliche Pagination oder ungültige Ergebnisse: ${problems.join('; ')}. `
        + `Angefordert: Offset=${offset}, Limit=${pageSize}; Header: Offset=${pageOffset}, Limit=${pageLimit}, `
        + `Count=${count}, Total=${total}; Einträge=${actualCount}`
        + (expectedTotal === undefined ? '.' : `; vorheriges Total=${expectedTotal}.`));
    }
    expectedTotal = total;
    for (const item of items) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        throw new Error('Apify-Dataset: ungültiger Datensatz.');
      }
      if (item.recordType === 'creator') continue;
      if (item.recordType !== 'post') throw new Error('Apify-Dataset: unbekannter Datensatztyp.');
      if (typeof item.id !== 'string' || !item.id.trim()) throw new Error('Apify-Dataset: Post ohne gültige ID.');
      if (ids.has(item.id)) throw new Error('Apify-Dataset: doppelte Post-ID.');
      ids.add(item.id);
      posts.push(item);
    }
    offset += count;
  } while (offset < expectedTotal);
  return posts;
}

async function readDatasetWithRetry({ datasetId, token, fetchImpl, sleep, log }) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await readPatreonDataset({ datasetId, token, fetchImpl });
    } catch (error) {
      if (!(error instanceof PaginationError) || attempt === 2) throw error;
      log(`WARNUNG: Dataset-Pagination widersprüchlich; erneuter Abruf in 6 Sekunden (${attempt + 1}/2).`);
      await sleep(6000);
    }
  }
}

async function verifiedFullDataset(datasetId, { token, fetchImpl }) {
  if (!isApifyId(datasetId)) throw new Error('Ungültige Apify-Dataset-ID.');
  const dataset = (await apifyJson(`/datasets/${datasetId}`, { token, fetchImpl }))?.data;
  if (dataset?.id !== datasetId || !isApifyId(dataset.actRunId) || !isApifyId(dataset.actId)) {
    throw new Error('Apify-Dataset kann keinem Actor-Lauf zugeordnet werden.');
  }
  const [actorResponse, runResponse, input] = await Promise.all([
    apifyJson('/actors/solidcode~patreon-scraper', { token, fetchImpl }),
    apifyJson(`/actor-runs/${dataset.actRunId}`, { token, fetchImpl }),
    apifyJson(`/actor-runs/${dataset.actRunId}/key-value-store/records/INPUT`, { token, fetchImpl }),
  ]);
  const run = runResponse?.data;
  const maxCharge = run?.options?.maxTotalChargeUsd;
  if (actorResponse?.data?.id !== dataset.actId || run?.id !== dataset.actRunId || run.actId !== dataset.actId
    || run.status !== 'SUCCEEDED' || run.defaultDatasetId !== datasetId
    || (run.exitCode != null && run.exitCode !== 0)
    || !Number.isFinite(maxCharge) || maxCharge <= 0
    || !Number.isFinite(run.usageTotalUsd) || run.usageTotalUsd < 0 || run.usageTotalUsd >= maxCharge
    || (typeof run.statusMessage === 'string'
      && /(?:limit|budget|charge).{0,40}(?:reached|exceeded|exhausted)|(?:reached|exceeded|exhausted).{0,40}(?:limit|budget|charge)/i.test(run.statusMessage))) {
    throw new Error('Apify-Dataset stammt nicht aus einem nachweislich erfolgreichen und ungekürzten Patreon-Actor-Lauf.');
  }
  if (!input || input.includePosts !== true || input.maxPostsPerCreator !== 0 || input.maxResults !== 1
    || !Array.isArray(input.startUrls) || input.startUrls.length !== 1 || input.startUrls[0] !== CREATOR_URL) {
    throw new Error('Apify-Dataset stammt nicht aus dem erwarteten vollständigen Retrokompott-Abruf.');
  }
  return datasetId;
}

const SECRET_KEY = /auth|token|secret|password|credential|signature|cookie|api.?key/i;
const SECRET_PARAMETER = /auth|token|secret|password|credential|signature|(?:^|[-_])sig(?:$|[-_])|(?:^|[-_])key(?:$|[-_])|policy|expires|x-amz-|x-goog-|hmac/i;
const POST_ID = /^[A-Za-z0-9_-]+$/;
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const HTML_BLOCKS = new Set(['article', 'blockquote', 'br', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'ol', 'p', 'section', 'tr', 'ul']);

function htmlText(node) {
  if (node.type === TEXT_NODE) return decodeHTML(node.value).replaceAll('\u00a0', ' ');
  const name = node.type === ELEMENT_NODE ? node.name.toLowerCase() : '';
  if (['script', 'style', 'template'].includes(name)) return '';
  const content = (node.children ?? []).map(htmlText).join('');
  return HTML_BLOCKS.has(name) ? `\n${content}\n` : content;
}

export function extractPatreonChapters(content) {
  if (content == null || content === '') return [];
  return normalizeChapters(extractChapters({ descriptionSnippet: htmlText(parse(content)) }));
}

function isSafeLink(link) {
  const parsed = URL.parse(decodeHTML(link));
  return parsed && ['http:', 'https:'].includes(parsed.protocol) && !parsed.username && !parsed.password
    && !parsed.hash && ![...parsed.searchParams.keys()].some(key => SECRET_PARAMETER.test(key));
}

function sanitizeValue(value, token) {
  if (typeof value === 'string') {
    const text = token ? value.replaceAll(token, '[entfernt]') : value;
    return text.replace(/https?:\/\/[^\s<>"']+/gi, link => isSafeLink(link) ? link : '');
  }
  if (value === null || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) return value;
  if (Array.isArray(value)) return value.map(item => sanitizeValue(item, token));
  if (isObject(value)) {
    return Object.fromEntries(Object.entries(value)
      .filter(([key]) => !SECRET_KEY.test(key))
      .map(([key, entry]) => [key, sanitizeValue(entry, token)]));
  }
  throw new Error('Apify-Post enthält einen ungültigen Wert.');
}

export function normalizePatreonPost(post, { token } = {}) {
  if (!isObject(post) || post.recordType !== 'post' || typeof post.id !== 'string' || !POST_ID.test(post.id)) {
    throw new Error('Apify-Post ohne gültigen Typ oder stabile ID.');
  }
  for (const key of ['title', 'publishedAt', 'url', 'thumbnailUrl', 'postType', 'creatorId', 'creatorVanity', 'content', 'teaserText']) {
    if (post[key] !== undefined && post[key] !== null && typeof post[key] !== 'string') {
      throw new Error(`Apify-Post enthält ungültiges Feld ${key}.`);
    }
  }
  for (const key of ['isPublic', 'isPaid']) {
    if (post[key] !== undefined && post[key] !== null && typeof post[key] !== 'boolean') {
      throw new Error(`Apify-Post enthält ungültiges Feld ${key}.`);
    }
  }
  for (const key of ['patronCount', 'commentCount', 'likeCount']) {
    if (post[key] !== undefined && post[key] !== null && (!Number.isSafeInteger(post[key]) || post[key] < 0)) {
      throw new Error(`Apify-Post enthält ungültiges Feld ${key}.`);
    }
  }
  if (post.publishedAt != null && post.publishedAt !== '' && !Number.isFinite(Date.parse(post.publishedAt))) {
    throw new Error('Apify-Post enthält ein ungültiges Veröffentlichungsdatum.');
  }
  if (post.durationSeconds != null && (!Number.isSafeInteger(post.durationSeconds) || post.durationSeconds <= 0)) {
    throw new Error('Apify-Post enthält eine ungültige Laufzeit.');
  }
  if (post.chapters != null && (!Array.isArray(post.chapters) || post.chapters.some(chapter =>
    !isObject(chapter) || typeof chapter.title !== 'string' || !chapter.title.trim()
    || !Number.isSafeInteger(chapter.startSeconds) || chapter.startSeconds < 0))) {
    throw new Error('Apify-Post enthält ungültige Kapitel.');
  }
  return sanitizeValue(post, token);
}

function withPatreonChapters(post, token) {
  if (post.chapters?.length || !post.content) return post;
  const chapters = normalizeChapters(extractPatreonChapters(post.content).map(chapter => ({
    ...chapter,
    title: sanitizeValue(chapter.title, token).trim() || '[Privater Link entfernt]',
  })));
  return chapters.length ? { ...post, chapters } : post;
}

export async function readPatreonArchive(path = archivePath) {
  let text;
  try {
    text = await readFile(path, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return undefined;
    throw new Error('Apify-Bestand kann nicht gelesen werden.', { cause: error });
  }
  let archive;
  try {
    archive = JSON.parse(text);
  } catch {
    throw new Error('Apify-Bestand enthält ungültiges JSON.');
  }
  if (!isObject(archive) || archive.version !== 1 || !Array.isArray(archive.posts)) {
    throw new Error('Apify-Bestand hat ein ungültiges Format.');
  }
  const posts = archive.posts.map(post => normalizePatreonPost(post));
  if (new Set(posts.map(post => post.id)).size !== posts.length || JSON.stringify(posts) !== JSON.stringify(archive.posts)) {
    throw new Error('Apify-Bestand enthält doppelte IDs oder unsichere Daten.');
  }
  return posts.map(post => withPatreonChapters(post));
}

export async function writePatreonArchive(posts, { path = archivePath, token } = {}) {
  if (!Array.isArray(posts)) throw new Error('Apify-Bestand erwartet eine Liste von Posts.');
  const normalized = posts.map(post => withPatreonChapters(normalizePatreonPost(post, { token }), token));
  if (new Set(normalized.map(post => post.id)).size !== normalized.length) {
    throw new Error('Apify-Bestand enthält doppelte Post-IDs.');
  }
  const directory = dirname(path);
  await mkdir(directory, { recursive: true });
  const temporary = await mkdtemp(join(directory, '.patreon-apify-'));
  try {
    const file = join(temporary, 'posts.json');
    await writeFile(file, `${JSON.stringify({ version: 1, posts: normalized }, null, 2)}\n`, { mode: 0o600 });
    await rename(file, path);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}

async function settledRun(result, { token, fetchImpl, sleep }) {
  await sleep(10_000);
  const response = await apifyJson(`/actor-runs/${result.run.id}`, { token, fetchImpl });
  const run = response?.data;
  const charged = run?.chargedEventCounts;
  const accounted = run?.accountedChargedEventCounts;
  const validCounts = value => isObject(value)
    && Object.values(value).every(count => Number.isSafeInteger(count) && count >= 0);
  if (run?.id !== result.run.id || run.status !== 'SUCCEEDED'
    || run.defaultDatasetId !== result.run.defaultDatasetId
    || !Number.isFinite(run.usageTotalUsd) || run.usageTotalUsd < 0
    || !validCounts(charged) || !validCounts(accounted)
    || new Set([...Object.keys(charged), ...Object.keys(accounted)]).size === 0
    || [...new Set([...Object.keys(charged), ...Object.keys(accounted)])]
      .some(key => (charged[key] ?? 0) !== (accounted[key] ?? 0))) {
    throw new Error('Mögliche Importlücke: Kosten des ersten Laufs sind noch nicht verlässlich verbucht.');
  }
  if (run.usageTotalUsd >= result.budget.remainingUsd) {
    throw new Error('Mögliche Importlücke: Der erste Lauf hat sein Kostenlimit erreicht.');
  }
  return { budget: result.budget, usageTotalUsd: run.usageTotalUsd };
}

export async function importPatreon({
  path = archivePath,
  token = process.env.APIFY_TOKEN,
  monthlyLimit = process.env.APIFY_LIMIT_PER_MONTH,
  full = false,
  resumeDatasetId,
  fetchImpl = fetch,
  sleep = sleepDefault,
  now = () => new Date(),
  log = console.log,
} = {}) {
  const { token: cleanToken } = configuration(token, monthlyLimit);
  const existing = await readPatreonArchive(path);
  if (resumeDatasetId !== undefined && (existing !== undefined || full)) {
    throw new Error('Ein vorhandenes Dataset kann nur für den Erstimport ohne --full übernommen werden.');
  }
  const firstIsFull = full || existing === undefined;
  const options = { token: cleanToken, monthlyLimit, fetchImpl, sleep, now };
  let first;
  let datasetId;
  if (resumeDatasetId !== undefined) {
    datasetId = await verifiedFullDataset(resumeDatasetId, { token: cleanToken, fetchImpl });
  } else {
    first = await runPatreonActor({ ...options, maxPosts: firstIsFull ? 0 : 20 });
    datasetId = first.run.defaultDatasetId;
  }
  const incoming = await readDatasetWithRetry({ datasetId, token: cleanToken, fetchImpl, sleep, log });
  const normalized = incoming.map(post => normalizePatreonPost(post, { token: cleanToken }));
  if (resumeDatasetId !== undefined && normalized.length === 0) {
    throw new Error('Das vorhandene Dataset enthält keine Posts; Erstimport abgebrochen.');
  }
  if (existing?.length && !firstIsFull && normalized.length === 0) {
    throw new Error('Mögliche Importlücke: Der reguläre Abruf enthält keine Posts.');
  }
  let fetched = normalized;
  let fullCount = firstIsFull ? normalized.length : undefined;
  if (!firstIsFull && normalized.length && !normalized.some(post => existing.some(old => old.id === post.id))) {
    let followUp;
    try {
      const priorRun = await settledRun(first, { token: cleanToken, fetchImpl, sleep });
      followUp = await runPatreonActor({ ...options, maxPosts: 0, priorRun });
      const all = await readDatasetWithRetry({ datasetId: followUp.run.defaultDatasetId, token: cleanToken, fetchImpl, sleep, log });
      const allIds = new Set(all.map(post => post.id));
      if (!existing.some(post => allIds.has(post.id)) || normalized.some(post => !allIds.has(post.id))) {
        throw new Error('Das vollständige Dataset belegt keinen lückenlosen Anschluss an beide Bestände.');
      }
      fetched = [...all.map(post => normalizePatreonPost(post, { token: cleanToken })), ...normalized];
      fullCount = all.length;
    } catch (error) {
      throw new Error(`Mögliche Importlücke: Automatischer Vollabruf nicht abgeschlossen; Bestand unverändert. ${error.message}`, { cause: error });
    }
  }
  const byId = new Map((existing ?? []).map(post => [post.id, post]));
  for (const post of fetched) {
    const previous = byId.get(post.id);
    const merged = { ...previous, ...post };
    if (previous && post.content !== undefined && post.content !== previous.content && post.chapters === undefined) {
      delete merged.chapters;
    }
    byId.set(post.id, merged);
  }
  await writePatreonArchive([...byId.values()], { path, token: cleanToken });
  log(`${normalized.length} Posts im ersten Dataset, ${byId.size} Posts im lokalen Bestand.`);
  if (fullCount !== undefined) {
    log(`Vollständiges Dataset: ${fullCount} Posts; Vergleichswert ca. 1806 Posts. Quellvollständigkeit wegen unbekannter Actor-Grenze nicht nachweisbar.`);
  }
  return { posts: byId.size, fetched: normalized.length, fullCount };
}

if (import.meta.main) {
  try {
    const args = process.argv.slice(2);
    if (!(args.length === 0 || (args.length === 1 && args[0] === '--full')
      || (args.length === 2 && args[0] === '--resume-dataset' && isApifyId(args[1])))) {
      throw new Error('Aufruf: npm run import:patreon [-- --full | --resume-dataset DATASET_ID]');
    }
    await importPatreon({ full: args[0] === '--full', resumeDatasetId: args[0] === '--resume-dataset' ? args[1] : undefined });
  } catch (error) {
    console.error(`Patreon-Import fehlgeschlagen: ${error.message}`);
    process.exitCode = 1;
  }
}
