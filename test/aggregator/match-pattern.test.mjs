import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { matchPattern } from '../../src/aggregator/match-pattern.mjs';

test('Kategorien: reales Suchmuster findet Podcast-Folge 149', async t => {
  let aggregate;
  let catalog;
  try {
    [aggregate, catalog] = await Promise.all([
      readFile(new URL('../../src/data/merge/retrokompott-aggregated.json', import.meta.url), 'utf8'),
      readFile(new URL('../../src/data/merge/retrokompott-kategorien.json', import.meta.url), 'utf8'),
    ]);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    t.skip(`Quelldatei fehlt: ${error.path}`);
    return;
  }
  const pattern = JSON.parse(catalog).categories.find(category => category.name === 'Retrokompott Podcast')?.patterns[0];
  assert.ok(pattern, 'Suchmuster für Retrokompott Podcast fehlt');
  const matches = matchPattern(JSON.parse(aggregate).items, pattern);
  assert.ok(matches.some(item => item.seriesKeys?.includes('podcast:149')));
});
