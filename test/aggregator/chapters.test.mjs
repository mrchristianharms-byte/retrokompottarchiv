import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { classifyChapters, validateRubricCatalog } from '../../src/aggregator/chapters.mjs';

async function loadChapters(t) {
  let episodes;
  let rules;
  try {
    [episodes, rules] = await Promise.all([
      readFile(new URL('../../src/data/fetch/retrokompott-rss-feed.json', import.meta.url), 'utf8'),
      readFile(new URL('../../src/data/merge/retrokompott-rubriken.json', import.meta.url), 'utf8'),
    ]);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    t.skip(`Quelldatei fehlt: ${error.path}`);
    return null;
  }
  const catalog = validateRubricCatalog('retrokompott-rubriken.json', JSON.parse(rules));
  return JSON.parse(episodes).flatMap(episode => {
    const chapters = episode.chapters ?? [];
    return classifyChapters(chapters, episode.durationSeconds ?? null, catalog)
      .map((chapter, index) => ({ chapter, original: chapters[index] }));
  });
}

test('Rubriken: echte Kapitel behalten Titel und Zeitmarken', async t => {
  const chapters = await loadChapters(t);
  if (!chapters) return;
  assert.ok(chapters.length > 0);
  assert.ok(chapters.every(({ chapter, original }) =>
    chapter.title === original.title && chapter.startSeconds === original.startSeconds));
});

test('Rubriken: Musik, kurze und unklare Kapitel bleiben ohne Zuordnung', async t => {
  const chapters = await loadChapters(t);
  if (!chapters) return;
  for (const classification of ['music', 'short', 'review']) {
    const entries = chapters.filter(({ chapter }) => chapter.classification === classification);
    assert.ok(entries.length > 0, `Keine Kapitel mit Status ${classification}`);
    if (classification !== 'review') {
      assert.ok(entries.every(({ chapter }) => chapter.rubrics.length === 0 && chapter.subrubrics.length === 0));
    }
  }
  const unknown = chapters.filter(({ chapter }) => chapter.reviewReasons.includes('unknown-duration'));
  assert.ok(unknown.length > 0);
  assert.ok(unknown.every(({ chapter }) => chapter.durationSeconds === null && chapter.rubrics.length === 0));
});

test('Rubriken: wiederkehrende Retro-Talk-Formate werden zugeordnet', async t => {
  const chapters = await loadChapters(t);
  if (!chapters) return;
  for (const name of ['Findet Schatz', 'BFG', 'Spectrum News', 'Spielenews von Andy']) {
    const matching = chapters.filter(({ chapter }) =>
      chapter.subrubrics.some(subrubric => subrubric.rubric === 'Retro Talk' && subrubric.name === name));
    assert.ok(matching.length > 0, `Keine Kapitel für ${name}`);
    assert.ok(matching.every(({ chapter }) => chapter.rubrics.includes('Retro Talk') && chapter.durationSeconds >= 120));
  }
});

test('Rubriken: echte Interviews und Origin-Kapitel erhalten ihre Rubriken', async t => {
  const chapters = await loadChapters(t);
  if (!chapters) return;
  const interviews = chapters.filter(({ chapter }) => chapter.rubrics.includes('Interview'));
  assert.ok(interviews.length > 0);
  assert.ok(interviews.every(({ chapter }) =>
    !chapter.rubrics.includes('Retro Talk') && chapter.subrubrics.length === 0));
  const origin = chapters.filter(({ chapter }) =>
    chapter.subrubrics.some(subrubric => subrubric.rubric === 'Retro Facts' && subrubric.name === 'Origin'));
  assert.equal(origin.length, 5);
  assert.ok(origin.every(({ chapter }) => chapter.rubrics.includes('Retro Facts')));
});
