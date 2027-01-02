# Kategorien manuell pflegen

Diese Anleitung beschreibt, wie die automatische Zuordnung von Beiträgen zu Kategorien verbessert wird. Ziel ist, dass mindestens 90 % aller Beiträge – und 90 % der neu hinzukommenden Beiträge – in mindestens einer Kategorie landen.

## Was ist eine Kategorie?

Eine Kategorie ist eine **wiederkehrende Reihe** inhaltlich gleichartiger Beiträge über einen längeren Zeitraum, z. B. der Retrokompott Podcast (alle 14 Tage seit 2015) oder Vectrex & Chill (über viele Monate). Ob ein Beitrag als Video oder Podcast erscheint, spielt keine Rolle.

**Keine** Kategorien sind:

- Spielsysteme (C64, Amiga, Atari, Sega, Nintendo, PlayStation …)
- Medien oder Kanäle (Video, Podcast, YouTube, Patreon, RSS, Preview)
- allgemeine Schlagworte, die nur verstreute Einzelbeiträge treffen (z. B. Interview, Museum, Sammlung, Impressionen)

Die Namen von Spielsystemen, Medien und Kanälen lehnt der Aggregator ab.

## Beteiligte Dateien

Kataloge und Aggregationsergebnisse liegen in [src/data/merge](src/data/merge); importierte Quellen liegen in [src/data/fetch](src/data/fetch).

| Datei | Zweck | Bearbeiten? |
|---|---|---|
| `retrokompott-kategorien.json` | Kategorienkatalog mit Titelmustern und Playlists (versioniert) | **ja** |
| `retrokompott-unassigned.json` | Überarbeitungsliste: Beiträge ohne Kategorie oder mit neuer Kategorie | nein, wird bei jedem Lauf neu erzeugt |
| `retrokompott-aggregated.json` | Gesamtergebnis mit Beiträgen, Kategorienbericht und Abdeckung | nein, wird erzeugt |
| `retrokompott-baseline.json` | bestätigter Datenstand für die Abdeckung neuer Beiträge | nur über `--confirm-baseline` |

## Arbeitsablauf

1. Aggregation ausführen:

   ```bash
   npm run aggregate
   ```

   Die Konsole zeigt Abdeckung, Anzahl nicht zugeordneter Beiträge und fragliche Kategorien.

2. Nicht zugeordnete Beiträge ansehen:

   ```bash
   jq -r '.items[] | "\(.publishedAt[:10])  \(.reasons | join(","))  \(.title)"' src/data/merge/retrokompott-unassigned.json
   ```

   Jede Zeile zeigt Datum, Grund und Titel. Nur die Titel reichen meist schon:

   ```bash
   jq -r '.items[].title' src/data/merge/retrokompott-unassigned.json
   ```

   - `uncategorized`: Der Beitrag passt zu keiner Regel.
   - `new-category`: Der Beitrag gehört zu einer Kategorie mit Status `new` (siehe unten).

3. Wiederkehrende Titelbestandteile suchen, z. B. „20 years ago“, „Einkaufsführer“, „Retrokompott präsentiert“. Ein einzelner Beitrag rechtfertigt keine Kategorie; ein Beitrag, der zu keiner Reihe gehört, darf unzugeordnet bleiben.

4. Muster vor dem Eintragen testen. Der folgende Befehl zeigt alle Beiträge, deren Titel (in irgendeiner Version) das Muster trifft, mit ihren bisherigen Kategorien:

   ```bash
   npm run aggregate:match -- '20\s*years\s*ago'
   ```

   Das Muster in einfachen Anführungszeichen übergeben und Backslashes hier **nicht** verdoppeln (anders als in JSON). Jede Zeile zeigt Datum, bisherige Kategorien (`-` für keine) und Titel; am Ende steht die Zahl der Treffer und wie viele davon noch ohne Kategorie sind. Der Befehl liest `retrokompott-aggregated.json`, daher vorher `npm run aggregate` ausführen. Die Logik liegt in [match-pattern.mjs](src/aggregator/match-pattern.mjs).

   Auf Fehltreffer achten: Trifft das Muster auch Beiträge, die nicht zur Reihe gehören, wird es enger gefasst.

5. Regel in [retrokompott-kategorien.json](src/data/merge/retrokompott-kategorien.json) eintragen (siehe nächster Abschnitt).

6. Aggregation erneut ausführen und prüfen:
   - Sind die Beiträge aus `retrokompott-unassigned.json` verschwunden?
   - Stimmen Anzahl, Laufzeit sowie erster und letzter Beitrag der Kategorie im Kategorienbericht?
   - Erscheint die Kategorie nicht unter den fraglichen Kategorien?

   Kategorienübersicht ausgeben:

   ```bash
   node -e 'const a=require("./src/data/merge/retrokompott-aggregated.json");for(const c of a.categories)console.log(String(c.count).padStart(4),String(c.durationHoursKnown).padStart(7),"h",c.status.padEnd(11),c.firstPublishedAt?.slice(0,10),c.lastPublishedAt?.slice(0,10),c.name)'
   ```

7. Tests ausführen und den Katalog committen:

   ```bash
   node --test
   git add src/data/merge/retrokompott-kategorien.json
   ```

## Aufbau des Katalogs

```json
{
  "ignoredPlaylists": ["RETROKOMPOTT", "Shorts"],
  "categories": [
    {
      "name": "Videostammtisch",
      "status": "established",
      "patterns": ["video[\\s-]*(?:stammtisch|stamtisch|statisch)"],
      "playlists": ["Retrokompott Videostammtisch"]
    }
  ]
}
```

| Feld | Bedeutung |
|---|---|
| `name` | eindeutiger Name der Reihe |
| `status` | `established` (bestätigt) oder `new` (neu, noch in Prüfung) |
| `patterns` | reguläre Ausdrücke auf den Titel; gelten für **alle** Quellen (RSS, Patreon, YouTube) |
| `playlists` | exakte YouTube-Playlist-Titel; gelten nur für YouTube-Versionen |
| `titleOnly` | optional `true`: Trifft diese Kategorie per Titel, werden Playlist-Zuordnungen für den Beitrag ignoriert (z. B. Podcast-Folgen, die in thematischen Playlists stecken) |
| `ignoredPlaylists` | Sammel-Playlists, die nie eine Kategorie ergeben |

Jede Kategorie braucht mindestens ein Muster oder eine Playlist. Ein Beitrag kann mehreren Kategorien angehören. Er erhält eine Kategorie, wenn **eine** seiner Versionen das Muster trifft.

### Regeln für Muster

- Groß-/Kleinschreibung spielt keine Rolle (Flags `iu`).
- In JSON müssen Backslashes verdoppelt werden: `\s` wird als `"\\s"` geschrieben.
- Schreibvarianten und Tippfehler abdecken: `retro\\s*kompott`, `video[\\s-]*(?:stammtisch|stamtisch)`, `\\brahmenpr` (trifft auch „Rahmenprpogramm“).
- Wortgrenzen `\\b` verwenden, damit z. B. `quiz` nicht in längeren Wörtern trifft.
- Abgrenzung zu ähnlichen Reihen per negativem Lookahead/Lookbehind:
  - `retro\\s*kompott\\s+classic\\b(?!\\s+night)` schließt „Classic Night“ aus.
  - `(?<!video[\\s-]?)\\bstammtisch\\b` trennt Stammtisch von Videostammtisch.
- Lieber den immer gleichbleibenden Teil einer Reihe als Muster nehmen (Reihenname), nicht Spieltitel oder Systeme.

### Playlists nutzen

Die Playlist-Titel stehen in `src/data/fetch/youtube-playlists.json`. Eine Playlist eignet sich als Regel, wenn sie genau eine Reihe abbildet. Sammel-Playlists (gemischte Inhalte) gehören nach `ignoredPlaylists`. Zusätzlich sollte immer ein Titelmuster existieren, damit auch Videos ohne Playlist und Podcast-Versionen zugeordnet werden.

## Neue Kategorie einführen

1. Kategorie mit `"status": "new"` anlegen.
2. Aggregation ausführen. Alle Beiträge dieser Kategorie erscheinen zusätzlich in `retrokompott-unassigned.json` mit `reason: "new-category"` und lassen sich dort gesammelt prüfen.
3. Neue Kategorien zählen für die Gesamtabdeckung, aber **nicht** für die Abdeckung neuer Beiträge. So hebt eine ungeprüfte Kategorie diese Quote nicht künstlich an.
4. Passt die Zuordnung, den Status auf `established` setzen. Die Beiträge verschwinden dann aus der Überarbeitungsliste.

## Fragliche Kategorien

Kategorien mit höchstens einem Beitrag meldet der Aggregator als fraglich (`questionableCategories` in `retrokompott-aggregated.json`). Dann gilt:

- Muster zu eng? → Schreibvarianten ergänzen und mit dem Testbefehl prüfen.
- Keine echte Reihe? → Kategorie entfernen.

## Datenstand bestätigen (Baseline)

Nach einer Überarbeitung den aktuellen Stand bestätigen:

```bash
npm run aggregate -- --confirm-baseline
```

Die Baseline speichert die Versionsschlüssel aller aktuellen Beiträge. Bei späteren Läufen (nach neuen Importen) weist `newItemsCoverage` in `retrokompott-aggregated.json` aus, wie viele der **neu hinzugekommenen** Beiträge eine etablierte Kategorie haben. Liegt der Wert unter 90 %, lohnt sich eine erneute Überarbeitung nach dem obigen Ablauf.

## Dubletten sind ein anderes Thema

Landet ein Beitrag doppelt in der Liste (gleicher Inhalt auf mehreren Kanälen), wird das nicht im Kategorienkatalog korrigiert, sondern über `retrokompott-merge-decisions.json` mit Paaren von Versionsschlüsseln:

```json
{
  "merge": [["rss:<guid>", "youtube:<videoId>"]],
  "separate": [["rss:<guid>", "youtube:<videoId>"]]
}
```

Offene Kandidaten stehen unter `candidates` in `retrokompott-aggregated.json`.

## Kapitelrubriken pflegen

Kapitel werden getrennt von Beitragskategorien behandelt. Der versionierte Katalog [retrokompott-rubriken.json](src/data/merge/retrokompott-rubriken.json) enthält ausschließlich öffentliche Regeln; die erzeugten Dateien können private Patreon-Titel enthalten und bleiben lokal.

Retro-Talk-Interviews gehören direkt zur Rubrik `Interview`, nicht zur Rubrik `Retro Talk`. Bei Retro Facts sind mehrere Unterrubriken möglich, etwa `SNES` und `Geheimtipps`; Spielsysteme sind hier Themen von Kapiteln und keine Beitragskategorien. Auch das frühe Kapitel „Das Thema - Filmunsetzungen“ wird als Retro Facts / Filmumsetzungen erkannt.

Wiederkehrende Retro-Talk-Formate werden ab fünf verschiedenen Beiträgen als Unterrubriken aufgenommen. Eindeutige Titelvarianten ohne Retro-Talk-Präfix können ebenfalls zugeordnet werden, etwa „Spielenews von Andy“, „Magisthans Spielekiste“ und nummerierte „Stundenglas“-Teile als `Findet Schatz`. `Retro News Flash` bleibt der Rubrik `Retro News` zugeordnet.

Warm-up und Abspann sind keine Rubriken. Nicht zugeordnete Kapitel dieser Art erscheinen ab 120 Sekunden wie andere unbekannte Titel in der Prüfliste.

1. `npm run aggregate` ausführen. Für jeden Beitrag werden Kapitel der Retrokompott-RSS-Version verwendet, falls vorhanden, sonst die der Patreon-Version. Die Zeitmarken gelten nur für diese Version.
2. Ungeklärte Kapitel ansehen:

   ```bash
   jq -r '.items[] | "\(.versionKey)  \(.startSeconds)s  \(.reasons | join(","))  \(.title)"' src/data/merge/retrokompott-chapters-review.json
   ```

   `uncategorized` bedeutet keine passende Rubrik, `missing-subrubric` ein Retro-Facts-Kapitel ohne bekanntes Thema und `unknown-duration` eine fehlende oder widersprüchliche Dauer. Die Datei wird bei jedem Lauf neu erzeugt und darf nicht veröffentlicht werden.
3. Wiederkehrende gesprochene Abschnitte im Katalog unter `rubrics` ergänzen. `patterns` sind Regexe auf den Kapiteltitel mit den Flags `iu`. Für eine Unterrubrik unter dem passenden Elternteil `subrubrics` mit eigenem `name` und `patterns` eintragen. JSON benötigt doppelte Backslashes:

   ```json
   {
     "name": "Retro Facts",
     "patterns": ["^retro\\s*facts\\b(?!\\s*[:–-]?\\s*werbung\\b)"],
     "requireSubrubric": true,
     "subrubrics": [
       { "name": "Origin", "patterns": ["\\borigin\\b"] }
     ]
   }
   ```

   Dieses Beispiel zeigt die Struktur; Muster müssen auf die Rubrik und ihr Thema eingegrenzt und auf Fehltreffer geprüft werden. `requireSubrubric: true` meldet Treffer ohne Unterrubrik zur Prüfung. Titel mit HTML-Entities werden zum Vergleich dekodiert.
4. Nur eindeutig als Musik erkennbare Titel mit `musicPatterns` ausschließen. Musik und Kapitel unter 120 Sekunden bleiben in ihren Versionen, erhalten aber keine Rubrik. Die Dauer kommt von der nächsten Kapitelmarke oder bei der letzten Marke von der Laufzeit derselben Version; bei fehlenden oder widersprüchlichen Zeiten bleibt sie unbekannt und das Kapitel wird geprüft. Genau 120 Sekunden sind zulässig.
5. Erneut `npm run aggregate` ausführen und die Rubrikenübersicht überprüfen:

   ```bash
   jq -r '.rubrics[] | "\(.name): \(.count)"' src/data/merge/retrokompott-aggregated.json
   ```

   Unter `subrubrics[].consecutiveRuns` zeigen `seriesKey`, `first`, `last` und `itemIds` aufeinanderfolgende Folgen derselben Beitragsreihe. Dies ist nur ein zusätzliches Indiz; weder ein fehlendes Kapitel noch seine Teilnummer wird daraus ergänzt. Die Zahlen in `count` zählen Kapitelvorkommen der gewählten Quelle, nicht unterschiedliche Beiträge.
