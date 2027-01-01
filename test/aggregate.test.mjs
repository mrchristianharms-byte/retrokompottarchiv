import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { FILES, aggregate } from '../src/aggregator/aggregate.mjs';
import { InputError } from '../src/aggregator/inputs.mjs';
import { matchPattern } from '../src/aggregator/match-pattern.mjs';
import { chapterReports, classifyChapters, validateRubricCatalog } from '../src/aggregator/chapters.mjs';

const realCatalog = JSON.parse(await readFile(new URL('../src/data/retrokompott-kategorien.json', import.meta.url), 'utf8'));
const realRubricCatalog = JSON.parse(await readFile(new URL('../src/data/retrokompott-rubriken.json', import.meta.url), 'utf8'));
const DAY = 86_400_000;
const at = day => new Date(Date.UTC(2020, 0, 1) + day * DAY).toISOString();
const ep = (guid, title, day, extra = {}) => ({
  guid, title, publishedAt: at(day), description: 'Beschreibung', audioUrl: `https://example.org/${guid}.mp3`, chapters: [], ...extra,
});
const vid = (id, title, day, durationSeconds = 3600) => ({ id, title, description: 'Text', duration: '', durationSeconds, publishedAt: at(day) });
const miniCatalog = {
  categories: [
    { name: 'Reihe A', status: 'established', patterns: ['reihe a'] },
    { name: 'Reihe Neu', status: 'new', patterns: ['reihe neu'] },
  ],
};

async function setup(t, { rss = [], patreon = [], videos = [], playlists = [], catalog = realCatalog, files = {} } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'aggregate-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const inputs = {
    rss, patreon,
    videos: { channel: {}, complete: true, videos },
    playlists: { channel: {}, complete: true, playlists },
    catalog,
    rubricCatalog: realRubricCatalog,
    ...files,
  };
  for (const [name, data] of Object.entries(inputs)) {
    if (data !== undefined) await writeFile(join(dir, FILES[name]), typeof data === 'string' ? data : JSON.stringify(data));
  }
  const logs = [];
  return {
    dir,
    logs,
    run: (options = {}) => aggregate({ dataDir: dir, now: new Date('2027-01-01T00:00:00Z'), log: message => logs.push(message), ...options }),
    read: async name => JSON.parse(await readFile(join(dir, FILES[name]), 'utf8')),
    write: (name, data) => writeFile(join(dir, FILES[name]), JSON.stringify(data)),
  };
}

const itemOf = (result, key) => result.items.find(item => item.versions.some(version => version.key === key));
const sameItem = (result, a, b) => itemOf(result, a) === itemOf(result, b);

test('läuft offline, schreibt Ergebnis und Überarbeitungsdatei und ist reproduzierbar', async t => {
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = () => {
    fetchCalls += 1;
    throw new Error('kein Netzwerk');
  };
  t.after(() => { globalThis.fetch = originalFetch; });
  const env = await setup(t, {
    rss: [ep('r1', 'Retrokompott - 012 - Thema', 0)],
    patreon: [ep('p1', 'Moviekompott 055 - Film', 3)],
    videos: [vid('y1', 'RETROKOMPOTT – Folge 012 – Anderer Titel', 700), vid('y2', 'Etwas ohne Reihe', 20)],
  });
  const first = await env.run();
  const second = await env.run();
  assert.equal(fetchCalls, 0);
  assert.deepEqual(second, first);
  assert.deepEqual(await env.read('aggregated'), JSON.parse(JSON.stringify(first)));
  assert.equal(first.items.length, 3);
  assert.deepEqual(itemOf(first, 'rss:r1').versions.map(version => version.source), ['retrokompott-rss', 'youtube']);
  assert.deepEqual((await env.read('unassigned')).items.map(item => item.id), ['item:youtube:y2']);
  assert.ok(!(await readdir(env.dir)).some(file => file.endsWith('.tmp')));
});

for (const [name, change, message] of [
  ['fehlende RSS-Datei', { rss: undefined }, /retrokompott-rss-feed\.json: fehlt/],
  ['ungültiges Patreon-JSON', { patreon: '{kaputt' }, /retrokompott-patreon-public\.json: kein gültiges JSON/],
  ['unvollständige Videos', { videos: { complete: false, videos: [] } }, /youtube-videos\.json: ist unvollständig/],
  ['unvollständige Playlists', { playlists: { complete: false, playlists: [] } }, /youtube-playlists\.json: ist unvollständig/],
  ['Folge ohne Datum', { rss: [{ guid: 'x', title: 'Geheimer Titel' }] }, /retrokompott-rss-feed\.json: Eintrag 0/],
  ['ungültiger Kategoriestatus', { catalog: { categories: [{ name: 'X', status: 'draft', patterns: ['x'] }] } }, /ungültigen Status/],
]) {
  test(`${name} wird gemeldet und überschreibt kein vorhandenes Ergebnis`, async t => {
    const env = await setup(t, { rss: [ep('r1', 'Retrokompott - 001 - A', 0)] });
    await env.run();
    const before = await readFile(join(env.dir, FILES.aggregated), 'utf8');
    const { rss, patreon, videos, playlists, catalog } = change;
    const files = { ...(Object.hasOwn(change, 'rss') ? { rss } : {}), patreon, catalog };
    if (videos) files.videos = videos;
    if (playlists) files.playlists = playlists;
    for (const [file, data] of Object.entries(files)) {
      if (data === undefined && file === 'rss') await rm(join(env.dir, FILES.rss));
      else if (data !== undefined) await writeFile(join(env.dir, FILES[file]), typeof data === 'string' ? data : JSON.stringify(data));
    }
    await assert.rejects(env.run(), error => error instanceof InputError && message.test(error.message) && !/Geheimer/.test(error.message));
    assert.equal(await readFile(join(env.dir, FILES.aggregated), 'utf8'), before);
    assert.ok(!(await readdir(env.dir)).some(file => file.endsWith('.tmp')));
  });
}

test('private Links und Zugangsdaten erscheinen weder in Ergebnissen noch in Ausgaben', async t => {
  const secret = 'geheimes-token-123';
  const env = await setup(t, {
    rss: [ep('r1', 'Retrokompott - 001 - A', 0, { audioUrl: `https://example.org/a.mp3?token=${secret}` })],
    patreon: [
      ep(`https://patreon.example/post?auth=${secret}`, `Moviekompott 001 https://patreon.example/x?auth=${secret}`, 1,
        { audioUrl: `https://patreon.example/a.mp3?auth=${secret}`, description: secret }),
    ],
    videos: [vid('y1', 'Einzelstück', 2)],
  });
  const result = await env.run();
  for (const name of ['aggregated', 'unassigned', 'decisions', 'chaptersReview']) {
    assert.doesNotMatch(await readFile(join(env.dir, FILES[name]), 'utf8'), new RegExp(`${secret}|auth=`));
  }
  assert.doesNotMatch(env.logs.join('\n'), /Moviekompott|Einzelstück|Retrokompott - 001/);
  const patreon = result.items.flatMap(item => item.versions).find(version => version.source === 'retrokompott-patreon');
  assert.equal(patreon.url, undefined);
  assert.equal(patreon.description, undefined);
  assert.equal(itemOf(result, 'rss:r1').versions[0].url, undefined);
});

test('Kapitel bleiben an ihrer Version und ungültige Kapitel blockieren die Ausgabe', async t => {
  const env = await setup(t, {
    rss: [ep('r', 'Retrokompott - 012 - A', 0, {
      chapters: [{ startSeconds: 0, title: 'Intro' }, { startSeconds: 100, title: 'Intro' }],
    })],
    patreon: [ep('p', 'Retrokompott - 012 - A', 1, {
      chapters: [{ startSeconds: 50, title: 'Patreon' }],
    })],
    videos: [vid('v', 'Retrokompott - 012 - A', 2)],
  });
  const item = itemOf(await env.run(), 'rss:r');
  assert.deepEqual(item.versions.find(v => v.key === 'rss:r').chapters.map(({ startSeconds, title }) => ({ startSeconds, title })), [
    { startSeconds: 0, title: 'Intro' }, { startSeconds: 100, title: 'Intro' },
  ]);
  assert.deepEqual(item.versions.find(v => v.key === 'patreon:p').chapters.map(({ startSeconds, title }) => ({ startSeconds, title })), [{ startSeconds: 50, title: 'Patreon' }]);
  assert.equal(item.versions.find(v => v.key === 'youtube:v').chapters, undefined);
  const before = await readFile(join(env.dir, FILES.aggregated), 'utf8');
  await env.write('rss', [ep('bad', 'Ungültig', 0, { chapters: [{ startSeconds: -1, title: 'Kapitel' }] })]);
  await assert.rejects(env.run(), /ungültigen Kapiteln/);
  assert.equal(await readFile(join(env.dir, FILES.aggregated), 'utf8'), before);
});

test('Kapitel schützen HTML-kodierte private Links', async t => {
  const secret = 'kapitel-token-123';
  const env = await setup(t, {
    patreon: [ep('p', 'Folge', 0, {
      chapters: [{ startSeconds: 0, title: `Gespräch https&#58;&#47;&#47;example.org/a?x=1&amp;token=${secret}` }],
    })],
  });
  const result = await env.run();
  assert.equal(itemOf(result, 'patreon:p').versions[0].chapters[0].title, 'Gespräch');
  assert.doesNotMatch(JSON.stringify(result) + env.logs.join('\n'), new RegExp(secret));
});

test('Kapitelquelle bevorzugt RSS und fällt nur bei fehlenden Kapiteln auf Patreon zurück', async t => {
  const chapter = title => [{ startSeconds: 0, title }];
  const env = await setup(t, {
    rss: [
      ep('r1-later', 'Retrokompott - 001 - A', 2, { chapters: chapter('Titelmusik') }),
      ep('r1-first', 'Retrokompott - 001 - A', 1, { chapters: chapter('Unbekannt') }),
      ep('r2', 'Retrokompott - 002 - B', 2),
      ep('r3', 'Retrokompott - 003 - C', 3),
      ep('r4', 'Retrokompott - 004 - D', 4, { chapters: chapter('Titelmusik') }),
    ],
    patreon: [
      ep('p1', 'Retrokompott - 001 - A', 0, { chapters: chapter('Retro Talk') }),
      ep('p2', 'Retrokompott - 002 - B', 2, { chapters: chapter('Retro Talk') }),
      ep('p3', 'Retrokompott - 003 - C', 3),
      ep('p4', 'Retrokompott - 004 - D', 4, { chapters: chapter('Retro Talk') }),
    ],
  });
  const result = await env.run();
  assert.equal(itemOf(result, 'rss:r1-first').chapterSource, 'rss:r1-first');
  assert.equal(itemOf(result, 'rss:r2').chapterSource, 'patreon:p2');
  assert.equal(itemOf(result, 'rss:r3').chapterSource, null);
  assert.equal(itemOf(result, 'rss:r4').chapterSource, 'rss:r4');
});

test('Rubrikregeln prüfen Schreibweise, Entities und überlappende Zuordnungen', () => {
  const catalog = validateRubricCatalog('rubriken.json', {
    musicPatterns: ['^musik:'],
    rubrics: [
      { name: 'Talk', patterns: ['^retro talk'], subrubrics: [
        { name: 'Interview', patterns: ['interview'] },
        { name: 'Jürgen', patterns: ['jürgen'] },
      ] },
      { name: 'Weitere', patterns: ['interview'], subrubrics: [] },
    ],
  });
  const [chapter] = classifyChapters([{ title: 'RETRO TALK - Interview mit J&uuml;rgen', startSeconds: 0 }], 120, catalog);
  assert.deepEqual(chapter.rubrics, ['Talk', 'Weitere']);
  assert.deepEqual(chapter.subrubrics, [{ rubric: 'Talk', name: 'Interview' }, { rubric: 'Talk', name: 'Jürgen' }]);
  assert.equal(chapter.title, 'RETRO TALK - Interview mit J&uuml;rgen');
  for (const bad of [
    { musicPatterns: [], rubrics: [{ name: 'A', patterns: ['('], subrubrics: [] }] },
    { musicPatterns: [], rubrics: [{ name: 'A', patterns: ['x'], subrubrics: [] }, { name: 'a', patterns: ['y'], subrubrics: [] }] },
    { musicPatterns: [], rubrics: [{ name: 'A', patterns: [], subrubrics: [] }] },
    { musicPatterns: [], rubrics: [{ name: 'A', patterns: ['x'], requireSubrubric: 'yes', subrubrics: [] }] },
  ]) assert.throws(() => validateRubricCatalog('rubriken.json', bad), InputError);
});

test('Retro Facts erkennt bekannte Themen und meldet fehlende Unterrubriken', () => {
  const catalog = validateRubricCatalog('rubriken.json', realRubricCatalog);
  const chapters = [
    { startSeconds: 0, title: 'Retro Facts: Thema - Origin Part I' },
    { startSeconds: 120, title: 'Retro Facts: Thema - Origin Part II' },
    { startSeconds: 240, title: 'Retro Facts: Originelles anderes Thema' },
    { startSeconds: 360, title: 'Retro Facts: Thema - Sega Mega Drive PART 2' },
    { startSeconds: 480, title: 'Retro Facts: Werbung - Dragonbox' },
  ];
  const result = classifyChapters(chapters, 600, catalog);
  assert.deepEqual(result.slice(0, 2).map(c => c.subrubrics), [
    [{ rubric: 'Retro Facts', name: 'Origin' }], [{ rubric: 'Retro Facts', name: 'Origin' }],
  ]);
  assert.deepEqual(result[2].reviewReasons, ['missing-subrubric']);
  assert.deepEqual(result[3].subrubrics, [{ rubric: 'Retro Facts', name: 'Mega Drive' }]);
  assert.deepEqual(result[4].rubrics, []);
  assert.deepEqual(result[4].reviewReasons, ['uncategorized']);
});

test('Retro-Talk-Interviews bilden eine eigene Rubrik ohne Unterrubrik', () => {
  const catalog = validateRubricCatalog('rubriken.json', realRubricCatalog);
  const classify = title => classifyChapters([{ title, startSeconds: 0 }], 120, catalog)[0];
  for (const title of ['Retro Talk - Interview mit Mev Dinc', 'Retrotalk - Jürgen im Interview']) {
    const chapter = classify(title);
    assert.deepEqual(chapter.rubrics, ['Interview']);
    assert.deepEqual(chapter.subrubrics, []);
  }
  assert.deepEqual(classify('Retro Talk - Neu in der Sammlung').rubrics, ['Retro Talk']);
  assert.deepEqual(classify('Retro Talk - Interview mit Mev Dinc').subrubrics, []);
  assert.deepEqual(classify('Retro Talk - Interview mit Mev Dinc').reviewReasons, []);
  assert.deepEqual(classifyChapters([{ title: 'Retro Talk - Interview', startSeconds: 0 }], 119, catalog)[0].rubrics, []);
});

test('Wiederkehrende Retro-Talk-Formate erkennen auch eindeutige Titel ohne Präfix', () => {
  const catalog = validateRubricCatalog('rubriken.json', realRubricCatalog);
  const examples = [
    ['Retro Talk - Findet Schatz - Stundenglas Part 1', 'Findet Schatz'],
    ['Stundenglas Part 19', 'Findet Schatz'],
    ['Retro Talk - BFG 5 - The Hobbit', 'BFG'],
    ['BFG Liebesgrüße aus Moskau', 'BFG'],
    ['Retro Talk - Spectrum Spiele August 2026 (Jungsi)', 'Spectrum News'],
    ['Spectrum News September (Jungsi)', 'Spectrum News'],
    ['Retro Talk - Spielenews von Andi', 'Spielenews von Andy'],
    ['Spielenews von Andy / MagisthansSpielekiste (28)', 'Spielenews von Andy'],
    ['Magisthans Spielekiste (67)', 'Spielenews von Andy'],
    ['Retro Talk - Best Of Videostammtisch Apidya', 'Videostammtisch'],
    ['Best Of Video Stammtisch - Last Ninja', 'Videostammtisch'],
    ['Retro Talk - Retro Stories 01 - Willkommen in Wien', 'Retro Stories'],
    ['Retro Talk - Auspackaudio (Andreas)', 'Auspackaudio'],
    ['Einspieler: Auspackaudio (Andreas)', 'Auspackaudio'],
    ['Retro Talk - Dungeoncrawler Jam (Kordanor)', 'Dungeon Crawler Game Jam'],
    ['Retro Talk - Dungeon Crawler Game Jam 2022 (Kordanor)', 'Dungeon Crawler Game Jam'],
  ];
  for (const [title, name] of examples) {
    const [chapter] = classifyChapters([{ title, startSeconds: 0 }], 120, catalog);
    assert.deepEqual(chapter.rubrics, ['Retro Talk'], title);
    assert.ok(chapter.subrubrics.some(match => match.rubric === 'Retro Talk' && match.name === name), title);
  }
  for (const title of ['Spielenews von Bob', 'Spectrum Spiele August 2026', 'Musik: BFG']) {
    const [chapter] = classifyChapters([{ title, startSeconds: 0 }], 120, catalog);
    assert.ok(!chapter.rubrics.includes('Retro Talk'), title);
  }
  const [short] = classifyChapters([{ title: 'Spielenews von Andy', startSeconds: 0 }], 119, catalog);
  assert.deepEqual(short.rubrics, []);
  const [unknown] = classifyChapters([{ title: 'BFG 1', startSeconds: 0 }], null, catalog);
  assert.deepEqual(unknown.reviewReasons, ['unknown-duration']);
  const [news] = classifyChapters([{ title: 'Retro News Flash 46 (Andy)', startSeconds: 0 }], 120, catalog);
  assert.deepEqual(news.rubrics, ['Retro News']);
});

test('Warm-up und Abspann erhalten keine Rubrik', () => {
  const catalog = validateRubricCatalog('rubriken.json', realRubricCatalog);
  for (const title of ['Retro Warm Up - auf in eine neue Runde', 'Retro Credits - kurz vor Schluss', 'Abspann']) {
    const [chapter] = classifyChapters([{ title, startSeconds: 0 }], 120, catalog);
    assert.deepEqual(chapter.rubrics, []);
    assert.deepEqual(chapter.reviewReasons, ['uncategorized']);
  }
});

test('Retro-Facts-Themen erkennen die vereinbarten Reihen und Schreibvarianten', () => {
  const catalog = validateRubricCatalog('rubriken.json', realRubricCatalog);
  const examples = [
    ['Dt. Firmen', 'Retro Facts: Thema - Dt. Spielefirmen'],
    ['Filmumsetzungen', 'Das Thema - Filmunsetzungen PART1'],
    ["PC's im Wandel", 'Retro Facts - PCs im Wandel der Zeit'],
    ['Int. Wirtschaft', 'Retro Facts: Internationale Wirtschaft PART1'],
    ['Rainbow Arts', 'Retro Facts - Rainbow Arts bis 1988'],
    ['SNES', 'Retro Facts - SNES PART 1'],
    ['LYNX', 'Retro Facts: Das Thema LYNX PART 2'],
    ['SIM X', 'Retro Facts: SIM X Part 1'],
    ['Das ASM Jahr', 'Retro Facts: Thema - ASM 1991 Part I'],
    ['Dreamcast', 'Retro Facts: Dreamcats Part I'],
    ['Sega Saturn', 'Retro Facts: Sega Saturn Part I'],
    ['Skurrile Hardware', 'Retro Facts: Nachschlag Skurrile Hardware von Axel'],
    ['Mega Drive', 'Retro Facts: Sega Mega Drive PART 1'],
    ['CPC', 'Retro Facts: CPC Part 2 Teil 1'],
    ['Franzoesische Spiele', 'Retro Facts: Französische Spiele PART I'],
    ['Amiga Jumpn Runs', 'Retro Facts: Amiga Jumpn Runs Part I'],
    ['Die C16 Familie', 'Retro Facts: Die C16 Familie Part I'],
    ['C64 unpublished', 'Retro Facts: C64 unveroeffentlicht PART I'],
    ['LucasArts', 'Retro Facts: Lucasarts Part I'],
    ['Filme zu Spiele', 'Retro Facts: Filme zu Computerspielen Part I'],
    ['Metroidvanias', 'Retro Facts: Thema - Metroidvanias Part I'],
    ['MSX', 'Retro Facts: Thema - MSX Part I'],
    ['C64 Marathon', 'Retro Facts: Thema - C64 Marathon I'],
    ['Legend Entertainment', 'Retro Facts: Thema - Legend Entertainment Part I'],
    ['Besondere Handhelds', 'Retro Facts: Thema - besondere Handhelds Part 1'],
    ['DDR Computer', 'Retro Facts: Thema - DDR Computer Part 1'],
    ['C64 Discmags', 'Retro Facts: Thema - C64 Discmags Part 2'],
    ['Arcade', 'Retro Facts: Thema - Arcades Part 1'],
    ['Artventure', 'Retro Facts: Thema - Artventures Part I'],
    ['XBOX', 'Retro Facts: Thema - XBox Part I'],
    ['N64', 'Retro Facts: N64 Part I'],
    ['Sharp MZ', 'Retro Facts: SharpMZ Part I'],
    ['Vectrex', 'Retro Facts: Vectrex Part II'],
    ['Chris Sawyer', 'Retro Facts: Chris Sawyer Part 1'],
    ['Geheimtipps', 'Retro Facts: Sega Saturn Geheimtipps Part 1'],
    ['Sir-Tech', 'Retro Facts: Sir-Tech Part 1'],
    ['Danielle Bunten', 'Retro Facts: Danielle Bunten Part 1'],
    ['Tetris', 'Retro Facts: Tetris Varianten Part 1'],
    ['Sammeln', 'Retro Facts: Sammeln, ein Jahr danach Part 1'],
    ['Epyx', 'Retro Facts: Epyx Part 1'],
    ['Tele Match', 'Retro Facts: Telematch 1983 Part 1'],
    ['Low Cost Hits', 'Retro Facts: Low Cost Hits 1 (DC,PS1,SNES,Vectrex)'],
    ['Davilex', 'Retro Facts: Davilex Part 1'],
    ['Happy Computer', 'Retro Facts: Happy Computer Part 1'],
    ['Oliver Twins', 'Retro Facts: Oliver Twins Part 1'],
    ['Maniac', 'Retro Facts: Maniac 1996 Part 1'],
  ];
  for (const [name, title] of examples) {
    const [chapter] = classifyChapters([{ title, startSeconds: 0 }], 120, catalog);
    assert.ok(chapter.subrubrics.some(s => s.rubric === 'Retro Facts' && s.name === name), `${name}: ${title}`);
  }
  const classify = title => classifyChapters([{ title, startSeconds: 0 }], 120, catalog)[0];
  assert.deepEqual(classify('Retro Facts: SNES Geheimtipps Part 1').subrubrics.map(s => s.name), ['SNES', 'Geheimtipps']);
  assert.deepEqual(classify('Retro Facts: Low Cost Hits 1 (DC,PS1,SNES,Vectrex)').subrubrics.map(s => s.name), ['Low Cost Hits']);
  assert.deepEqual(classify('Retro Facts: Werbung - Dragonbox').rubrics, []);
});

test('Kapiteldauer und Musik bestimmen die Zuordnung konservativ', () => {
  const catalog = validateRubricCatalog('rubriken.json', realRubricCatalog);
  const chapters = [
    { startSeconds: 0, title: 'Retro Quickie kurz' },
    { startSeconds: 119, title: 'Retro Quickie genau' },
    { startSeconds: 239, title: 'Titelmusik' },
    { startSeconds: 360, title: 'Retro Talk - Musikgeschichte' },
    { startSeconds: 500, title: 'Retro Talk - unklar' },
  ];
  const result = classifyChapters(chapters, 620, catalog);
  assert.deepEqual(result.map(c => [c.durationSeconds, c.classification]), [
    [119, 'short'], [120, 'matched'], [121, 'music'], [140, 'matched'], [120, 'matched'],
  ]);
  assert.deepEqual(result[0].rubrics, []);
  assert.deepEqual(result[1].rubrics, ['Retro Quickie']);
  assert.deepEqual(result[2].rubrics, []);
  assert.deepEqual(classifyChapters([{ startSeconds: 0, title: 'Retro Talk' }], null, catalog)[0].reviewReasons, ['unknown-duration']);
  assert.equal(classifyChapters([{ startSeconds: 150, title: 'Retro Talk' }], 120, catalog)[0].durationSeconds, null);
  assert.deepEqual(classifyChapters([
    { startSeconds: 0, title: 'Retro Talk' }, { startSeconds: 0, title: 'Retro Talk' },
  ], 300, catalog).map(c => c.durationSeconds), [null, null]);
  const overlap = validateRubricCatalog('rubriken.json', {
    musicPatterns: ['titelmusik'],
    rubrics: [{ name: 'Talk', patterns: ['titelmusik'], subrubrics: [] }],
  });
  const [music] = classifyChapters([{ startSeconds: 0, title: 'Titelmusik' }], null, overlap);
  assert.equal(music.classification, 'music');
  assert.deepEqual(music.rubrics, []);
});

test('Rubrikauswertung und Prüfung nutzen nur die bevorzugte Kapitelquelle', async t => {
  const secret = 'kapitel-review-geheim';
  const env = await setup(t, {
    rss: [ep('r', 'Retrokompott - 101 - Origin', 0, {
      durationSeconds: 600,
      chapters: [
        { startSeconds: 0, title: 'Retro Talk - Interview' },
        { startSeconds: 180, title: `Retro Facts: Neues Thema https&#58;&#47;&#47;example.org/?token=${secret}` },
        { startSeconds: 360, title: 'Titelmusik' },
      ],
    })],
    patreon: [ep('p', 'Retrokompott - 101 - Origin', 1, {
      durationSeconds: 600,
      chapters: [{ startSeconds: 0, title: 'Retro Talk - Interview' }],
    })],
  });
  const result = await env.run();
  const interview = result.rubrics.find(r => r.name === 'Interview');
  assert.equal(interview.count, 1);
  assert.equal(interview.chapters[0].versionKey, 'rss:r');
  const review = await env.read('chaptersReview');
  assert.equal(review.count, 1);
  assert.deepEqual(review.items[0].reasons, ['missing-subrubric']);
  assert.equal(review.items[0].versionKey, 'rss:r');
  assert.doesNotMatch(JSON.stringify(result) + JSON.stringify(review) + env.logs.join('\n'), new RegExp(secret));
  assert.deepEqual((await env.run()).rubrics, result.rubrics);
});

test('Rubrikabdeckung zählt geeignete Kapitel nur aus der bevorzugten Quelle', async t => {
  const env = await setup(t, {
    rss: [
      ep('r1', 'Retrokompott - 101 - Origin', 0, {
        chapters: [
          { startSeconds: 0, title: 'Retro Facts: Neues Thema' },
          { startSeconds: 120, title: 'Retro Talk' },
          { startSeconds: 240, title: 'Unbekannt' },
          { startSeconds: 360, title: 'Titelmusik' },
          { startSeconds: 490, title: 'Retro Talk kurz' },
          { startSeconds: 609, title: 'Retro Talk ohne Dauer' },
        ],
      }),
      ep('r2', 'Retrokompott - 102 - Weiter', 2),
    ],
    patreon: [
      ep('p1', 'Retrokompott - 101 - Origin', 1, {
        durationSeconds: 300, chapters: [{ startSeconds: 0, title: 'Retro Talk' }],
      }),
      ep('p2', 'Retrokompott - 102 - Weiter', 2, {
        durationSeconds: 120, chapters: [{ startSeconds: 0, title: 'Retro Quickie' }],
      }),
    ],
  });
  await env.run();
  assert.ok(env.logs.includes('Rubrikabdeckung: 3/4 (75 %); 1 Kapitel mit unbekannter Dauer ausgeschlossen.'));
});

test('Rubrikabdeckung ohne geeignete Kapitel ist nicht definiert', async t => {
  const env = await setup(t);
  await env.run();
  assert.ok(env.logs.includes('Rubrikabdeckung: 0/0 (– %); 0 Kapitel mit unbekannter Dauer ausgeschlossen.'));
});

test('aufeinanderfolgende Folgen berücksichtigen Reihen, Lücken und mehrdeutige Schlüssel', () => {
  const catalog = validateRubricCatalog('rubriken.json', realRubricCatalog);
  const makeItem = (id, keys, count = 1) => ({
    id, seriesKeys: keys, chapterSource: `rss:${id}`,
    versions: [{ key: `rss:${id}`, chapters: Array.from({ length: count }, (_, i) => ({
      title: `Retro Facts: Origin Part ${i + 1}`, startSeconds: i * 120,
      rubrics: ['Retro Facts'], subrubrics: [{ rubric: 'Retro Facts', name: 'Origin' }], reviewReasons: [],
    })) }],
  });
  const items = [
    ...[101, 102, 103, 104, 105, 107, 109, 110].map(n => makeItem(`p${n}`, [`podcast:${n}`], n === 103 ? 2 : 1)),
    makeItem('duplicate', ['podcast:110'], 0),
    makeItem('ambiguous', ['podcast:108', 'stammtisch:108']),
    makeItem('s1', ['stammtisch:1']), makeItem('s2', ['stammtisch:2']),
    makeItem('no-key', []),
  ];
  items[2].title = 'Retrokompott - 103 - Origin Part III';
  items[2].versions[0].chapters[0].title = 'Retro Facts: Thema - Origin Part II';
  const origin = chapterReports(items, catalog).rubrics.find(r => r.name === 'Retro Facts').subrubrics.find(s => s.name === 'Origin');
  assert.deepEqual(origin.consecutiveRuns, [
    { seriesKey: 'podcast', first: 101, last: 105, itemIds: ['p101', 'p102', 'p103', 'p104', 'p105'] },
    { seriesKey: 'stammtisch', first: 1, last: 2, itemIds: ['s1', 's2'] },
  ]);
  assert.equal(origin.chapters.filter(c => c.itemId === 'p103').length, 2);
  assert.equal(items[2].title, 'Retrokompott - 103 - Origin Part III');
  assert.equal(origin.chapters.find(c => c.itemId === 'p103').title, 'Retro Facts: Thema - Origin Part II');
});

test('Folge 149 behält sieben getrennte Quickie-Kapitel', async t => {
  const starts = [5562, 7223, 10328, 11431, 15510, 16038, 16277];
  const env = await setup(t, {
    rss: [ep('r149', 'Retrokompott - 149 - Sid Meier', 0, {
      durationSeconds: 17099,
      chapters: starts.map((startSeconds, i) => ({ startSeconds, title: `Retro Quickie ${i + 1}` })),
    })],
  });
  const quickies = (await env.run()).rubrics.find(r => r.name === 'Retro Quickie');
  assert.equal(quickies.count, 7);
  assert.deepEqual(quickies.chapters.map(c => c.startSeconds), starts);
});

test('YouTube-Videos bis 300 Sekunden werden ausgeschlossen, unbekannte Dauern gemeldet', async t => {
  const env = await setup(t, {
    rss: [ep('r1', 'Besondere Sonderfolge zum Jubiläum', 0)],
    videos: [
      vid('short', 'Besondere Sonderfolge zum Jubiläum', 1, 300),
      vid('long', 'Reihe A Teil', 2, 301),
      vid('unknown', 'Reihe A Teil zwei', 3, null),
    ],
    catalog: miniCatalog,
  });
  const result = await env.run();
  assert.equal(itemOf(result, 'youtube:short'), undefined);
  assert.deepEqual(itemOf(result, 'rss:r1').versions.map(version => version.key), ['rss:r1']);
  assert.ok(itemOf(result, 'youtube:long'));
  assert.equal(itemOf(result, 'youtube:unknown').durationSeconds, null);
  assert.equal(result.summary.excludedShortVideos, 1);
  assert.deepEqual(result.summary.unknownDurationVideos, ['unknown']);
  assert.match(env.logs.join('\n'), /1 YouTube-Videos ohne Laufzeit: Kurzvideo-Prüfung ungeklärt/);
});

test('Dubletten werden konservativ erkannt', async t => {
  const env = await setup(t, {
    rss: [
      ep('r12', 'Retrokompott - 012 - Thema', 0),
      ep('st', 'Retrokompott Stammtisch 131 - 30.07.2021 (Preview)', 10),
      ep('near', 'Sonderfolge Spezial Abend', 20),
      ep('late', 'OFF TOPIC - CACHEKOMPOTT 110 - Ein langer Titel', 30),
      ep('generic', 'Neuigkeiten', 40),
      ep('clip', 'Das große Gespräch', 50, { durationSeconds: 7200 }),
      ep('amb', 'Doppelt hochgeladen', 60),
      ep('c1', 'Retrokompott - 020 - Konflikt', 70, { durationSeconds: 10000 }),
    ],
    patreon: [ep('pst', 'Retrokompott Audiostammtisch 131', 11)],
    videos: [
      vid('y12', 'RETROKOMPOTT – Folge 012 – Anderer Titel', 800, 9000),
      vid('yst', 'Corona Sommerfest 2021 - 08 - Audio Stammtisch 131', 11, 16000),
      vid('ynear', 'Sonderfolge: Spezial-Abend (Preview)', 23, 1200),
      vid('ylate', 'OFF TOPIC - CACHEKOMPOTT 110 - Ein langer Titel', 1500, 5000),
      vid('ygeneric', 'Neuigkeiten', 80),
      vid('yclip', 'Das große Gespräch', 51, 400),
      vid('amb1', 'Doppelt hochgeladen', 61), vid('amb2', 'Doppelt hochgeladen', 62),
      vid('yc1', 'Retrokompott - 020 - Konflikt', 71, 3000),
      vid('vs', 'Dizzy - 218 - Retrokompott Video Stammtisch - 06.03.2023', 90, 7000),
      vid('vsb', 'Dizzy - Best of Retrokompott VideoStammtisch - 218 (06.03.2023)', 95, 900),
      vid('top', 'Top 3 Talk 39 - die besten Videostammtische', 100),
    ],
  });
  const result = await env.run();
  assert.ok(sameItem(result, 'rss:r12', 'youtube:y12'), 'Format und Nummer trotz Titel und Jahren Abstand');
  assert.ok(sameItem(result, 'rss:st', 'patreon:pst') && sameItem(result, 'rss:st', 'youtube:yst'), 'Preview und Vollversionen');
  assert.ok(sameItem(result, 'rss:near', 'youtube:ynear'), 'gleicher Titel innerhalb von 14 Tagen');
  assert.ok(sameItem(result, 'rss:late', 'youtube:ylate'), 'später Archiv-Upload mit identischem Titel');
  assert.ok(!sameItem(result, 'rss:generic', 'youtube:ygeneric'), 'kurzer Titel mit großem Abstand');
  assert.ok(!sameItem(result, 'rss:clip', 'youtube:yclip'), 'Clip mit gleichem Titel');
  assert.ok(!sameItem(result, 'rss:amb', 'youtube:amb1') && !sameItem(result, 'rss:amb', 'youtube:amb2'), 'mehrdeutig');
  assert.ok(!sameItem(result, 'rss:c1', 'youtube:yc1'), 'widersprechende Dauer bei gleicher Nummer');
  assert.ok(!sameItem(result, 'youtube:vs', 'youtube:vsb'), 'Best-Of-Clip ist eigener Beitrag');
  assert.deepEqual(itemOf(result, 'youtube:vs').seriesKeys, ['videostammtisch:218']);
  assert.deepEqual(itemOf(result, 'youtube:top').seriesKeys, ['top3talk:39']);
  const reasons = result.candidates.map(candidate => `${candidate.reason}:${candidate.versions.map(v => v.key).join(',')}`).sort();
  assert.deepEqual(reasons, [
    'ambiguous-title:rss:amb,youtube:amb1',
    'ambiguous-title:rss:amb,youtube:amb2',
    'same-title:rss:clip,youtube:yclip',
    'same-title:rss:generic,youtube:ygeneric',
    'series-duration-conflict:rss:c1,youtube:yc1',
  ]);
});

test('manuelle Entscheidungen bleiben erhalten und steuern die Zuordnung', async t => {
  const env = await setup(t, {
    rss: [ep('generic', 'Neuigkeiten', 0), ep('r5', 'Retrokompott - 005 - A', 10)],
    patreon: [ep('p5', 'Retrokompott - 005 - A', 10)],
    videos: [vid('ygeneric', 'Neuigkeiten', 90), vid('y5', 'Retrokompott 005 Upload', 400)],
  });
  const first = await env.run();
  assert.equal(first.candidates.length, 1);
  await env.write('decisions', {
    merge: [['rss:generic', 'youtube:ygeneric']],
    separate: [['rss:r5', 'youtube:y5'], ['rss:weg', 'youtube:weg']],
  });
  const second = await env.run();
  assert.ok(sameItem(second, 'rss:generic', 'youtube:ygeneric'));
  assert.ok(!sameItem(second, 'rss:r5', 'youtube:y5'), 'auch nicht über die Patreon-Version verbunden');
  assert.ok(sameItem(second, 'rss:r5', 'patreon:p5'));
  assert.deepEqual(second.candidates, []);
  assert.deepEqual(second.summary.staleDecisions, [['rss:weg', 'youtube:weg']]);
  assert.equal(second.summary.blockedByDecisions.length, 1);
  const decisions = await env.read('decisions');
  assert.deepEqual(decisions.merge, [['rss:generic', 'youtube:ygeneric']]);
  assert.equal(decisions.separate.length, 2);
  assert.ok(itemOf(second, 'rss:r5').id.startsWith('item:rss:'), 'stabile Referenz über Versionsschlüssel');
});

test('Kategorien aus Titeln und geprüften Playlists', async t => {
  const env = await setup(t, {
    rss: [ep('r1', 'Retrokompott - 100 - Amiga Spiele', 0), ep('r2', 'Retrokompott Stammtisch 300 (Preview)', 5)],
    videos: [
      vid('y1', 'Retrokompott - 100 - Amiga Spiele', 1),
      vid('solo', 'Retro Lagerfeuer ohne Playlist', 10),
      vid('pl', 'Ein Fundstück', 20),
      vid('multi', 'Retro Lagerfeuer - Big Box Festpreisrunde', 30),
      vid('mixed', 'Sonstiges Video', 40),
      vid('amiga', 'Amiga 500 Spiele', 50),
    ],
    playlists: [
      { title: 'Ingos Treasure Hunt', videos: [{ videoId: 'pl' }] },
      { title: 'Schrott zum Sonntag', videos: [{ videoId: 'y1' }] },
      { title: 'RETROKOMPOTT', videos: [{ videoId: 'mixed' }] },
    ],
  });
  const result = await env.run();
  assert.deepEqual(itemOf(result, 'rss:r1').categories, ['Retrokompott Podcast'], 'nur titelbasiert trotz Playlist');
  assert.deepEqual(itemOf(result, 'rss:r2').categories, ['Stammtisch'], 'Preview ist keine Kategorie');
  assert.deepEqual(itemOf(result, 'youtube:solo').categories, ['Retro Lagerfeuer']);
  assert.deepEqual(itemOf(result, 'youtube:pl').categories, ['Ingos Treasure Hunt']);
  assert.deepEqual(itemOf(result, 'youtube:multi').categories, ['Retro Lagerfeuer', 'Festpreisrunden', 'Big Box']);
  assert.deepEqual(itemOf(result, 'youtube:mixed').categories, [], 'gemischte Playlist ordnet nicht pauschal zu');
  assert.deepEqual(itemOf(result, 'youtube:amiga').categories, [], 'Spielsystem ist keine Kategorie');
  assert.ok(result.questionableCategories.includes('Ingos Treasure Hunt'));
  assert.ok(!result.questionableCategories.includes('Retro Lagerfeuer'));
});

test('Katalog lehnt Spielsysteme und Medien ab; der versionierte Katalog ist gültig und ohne private Inhalte', async t => {
  for (const name of ['Amiga', 'PlayStation', 'Podcast', 'Patreon']) {
    const env = await setup(t, { catalog: { categories: [{ name, status: 'established', patterns: ['x'] }] } });
    await assert.rejects(env.run(), /Spielsystem, Medium oder Kanal/);
  }
  const text = JSON.stringify(realCatalog);
  assert.doesNotMatch(text, /https?:|auth|patreon\.com/i);
  assert.ok(realCatalog.categories.every(category => category.status === 'established'));
  const env = await setup(t);
  await env.run();
});

test('Kategorieauswertung mit Laufzeiten, Zeitraum und überlappenden Kategorien', async t => {
  const env = await setup(t, {
    rss: [
      ep('a', 'Reihe A eins', 0, { durationSeconds: 3000 }),
      ep('p', 'Reihe A Preview', 30, { durationSeconds: 900 }),
    ],
    patreon: [ep('b', 'Reihe A und Reihe Neu', 10)],
    videos: [
      vid('ya', 'Reihe A eins', 2, 5000),
      vid('yb', 'Reihe A und Reihe Neu', 12, 5000),
      vid('yp', 'Reihe A Preview', 31, 800),
    ],
    catalog: miniCatalog,
  });
  const result = await env.run();
  assert.equal(itemOf(result, 'rss:a').durationSeconds, 3000, 'Podcast vor längerer YouTube-Version');
  assert.equal(itemOf(result, 'patreon:b').durationSeconds, 5000, 'sonst YouTube');
  assert.equal(itemOf(result, 'rss:p').durationSeconds, null, 'Preview ist keine Vollversion');
  const [a, fresh] = result.categories;
  assert.deepEqual([a.count, a.durationSecondsKnown, a.unknownDurationCount], [3, 8000, 1]);
  assert.equal(a.firstPublishedAt, at(0));
  assert.equal(a.lastPublishedAt, at(30));
  assert.deepEqual([fresh.count, fresh.durationSecondsKnown], [1, 5000]);
  assert.deepEqual([result.summary.items, result.summary.durationSecondsKnown, result.summary.unknownDurationCount], [3, 8000, 1]);
});

test('Abdeckung zählt eindeutige Beiträge und meldet Werte unter 90 %', async t => {
  const titles = count => Array.from({ length: 10 }, (_, index) => (index < count ? `Reihe A ${index}` : `Einzeln ${index}`));
  const env = await setup(t, { rss: titles(9).map((title, index) => ep(`r${index}`, title, index * 30)), catalog: miniCatalog });
  const reached = await env.run();
  assert.deepEqual([reached.coverage.items, reached.coverage.assigned, reached.coverage.percent, reached.coverage.targetReached], [10, 9, 90, true]);
  assert.doesNotMatch(env.logs.join('\n'), /WARNUNG/);
  await env.write('rss', titles(8).map((title, index) => ep(`r${index}`, title, index * 30)));
  const missed = await env.run();
  assert.equal(missed.coverage.targetReached, false);
  assert.match(env.logs.join('\n'), /WARNUNG: Abdeckung unter 90 %/);
});

test('Überarbeitungsdatei führt unzugeordnete und neue Kategorien bis zur Bestätigung', async t => {
  const env = await setup(t, {
    rss: [ep('none', 'Einzelstück', 0), ep('new', 'Reihe Neu 1', 20), ep('both', 'Reihe A und Reihe Neu', 40), ep('ok', 'Reihe A 1', 60)],
    patreon: [ep('priv', 'Privater Titel', 80, { audioUrl: 'https://patreon.example/a.mp3?auth=x' })],
    catalog: miniCatalog,
  });
  await env.run();
  const unassigned = await env.read('unassigned');
  const reasons = Object.fromEntries(unassigned.items.map(item => [item.versions[0].key, item.reasons]));
  assert.deepEqual(reasons, {
    'rss:none': ['uncategorized'],
    'rss:new': ['new-category'],
    'rss:both': ['new-category'],
    'patreon:priv': ['uncategorized'],
  });
  assert.ok(unassigned.items.every(item => item.id && item.title && item.publishedAt && item.versions.every(version => !version.url)));
  await env.write('catalog', { categories: miniCatalog.categories.map(category => ({ ...category, status: 'established' })) });
  await env.run();
  assert.deepEqual((await env.read('unassigned')).items.map(item => item.versions[0].key), ['rss:none', 'patreon:priv']);
});

test('bestätigter Datenstand misst neue Beiträge nur mit etablierten Kategorien', async t => {
  const env = await setup(t, { rss: [ep('a', 'Reihe A 1', 0)], catalog: miniCatalog });
  const initial = await env.run();
  assert.equal(initial.newItemsCoverage.available, false);
  assert.match(env.logs.join('\n'), /nicht verfügbar/);
  await env.run({ confirmBaseline: true });
  assert.deepEqual((await env.read('baseline')).versionKeys, ['rss:a']);

  const empty = await env.run();
  assert.deepEqual([empty.newItemsCoverage.items, empty.newItemsCoverage.targetReached], [0, true]);

  const grown = Array.from({ length: 9 }, (_, index) => ep(`n${index}`, `Reihe A neu ${index}`, 100 + index * 30));
  await env.write('rss', [ep('a', 'Reihe A 1', 0), ...grown, ep('x', 'Reihe Neu Start', 500)]);
  const result = await env.run();
  assert.deepEqual([result.newItemsCoverage.items, result.newItemsCoverage.assigned, result.newItemsCoverage.targetReached], [10, 9, true]);
  assert.deepEqual(itemOf(result, 'rss:x').categories, ['Reihe Neu'], 'neue Kategorie erhöht die Quote nicht');

  await env.write('rss', [ep('a', 'Reihe A 1', 0), ...grown.slice(0, 8), ep('x', 'Reihe Neu Start', 500), ep('y', 'Einzeln', 600)]);
  const missed = await env.run();
  assert.equal(missed.newItemsCoverage.targetReached, false);
  assert.match(env.logs.join('\n'), /WARNUNG: Abdeckung neuer Beiträge unter 90 %/);
});

test('matchPattern trifft Titel jeder Version ohne Groß-/Kleinschreibung', () => {
  const items = [
    { title: 'A', versions: [{ title: 'Anderer Titel' }, { title: '20 Years Ago: Max Payne 2' }] },
    { title: 'B', versions: [{ title: 'Nichts' }] },
  ];
  assert.deepEqual(matchPattern(items, '20\\s*years\\s*ago').map(item => item.title), ['A']);
  assert.throws(() => matchPattern(items, '('), SyntaxError);
});
