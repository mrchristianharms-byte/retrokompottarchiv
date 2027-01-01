# Retrokompottarchiv

Voraussetzungen: Node.js ab 22.23.4 und npm ab 9.6.5.

```sh
npm ci
npm run dev
```

Die Startseite ist standardmäßig unter <http://localhost:4321/retrokompottarchiv/> erreichbar. Die Quelle ist [index.astro](src/pages/index.astro); Pure.css wird lokal eingebunden.

```sh
npm run build
```

Der Build erzeugt `docs/index.html` und alle benötigten Dateien in `docs/`. Der Ordner wird nicht eingecheckt. Für GitHub Pages muss `docs/` nach dem Build als Artefakt veröffentlicht werden, zum Beispiel über GitHub Actions. Der Build ist auf den Repository-Unterpfad `/retrokompottarchiv/` eingestellt.

## Statistikübersicht

- Seite: <http://localhost:4321/retrokompottarchiv/statistiken/>.
- Statisch, ohne clientseitiges JavaScript; CSS-Budget: 10.000 Bytes gzip.
- Daten: ausschließlich öffentlicher RSS, YouTube sowie Kategorien- und Rubrikkataloge; keine Patreon-Daten oder privaten Entscheidungen.
- Kennzahlen: eindeutige Beiträge, YouTube-Videos und Beiträge mit öffentlicher Podcast-Version.
- Jeweils die zehn häufigsten Kategorien und Kapitelrubriken; Mehrfachzuordnungen sind möglich.
- Videos bis einschließlich fünf Minuten ausgeschlossen, Videos ohne bekannte Laufzeit enthalten.
- Build benötigt gültige öffentliche RSS-, YouTube-, Kategorien- und Rubrikdateien in `src/data/`; YouTube-Dateien müssen `complete: true` enthalten.
- Kein Netzwerkzugriff beim Build; Berechnungsstand entspricht dem Buildzeitpunkt.

## Podcast-Daten importieren

```sh
npm run import:retrokompott
```

Der erste Abruf speichert alle verfügbaren Folgen samt Kapitelmarken in `src/data/retrokompott-rss-feed.json`. Weitere Abrufe senden den Änderungszeitpunkt dieser Datei als `If-Modified-Since`. Bei `304 Not Modified` wird kein Feed übertragen; liefert der Server `200 OK`, werden nur unbekannte RSS-GUIDs mit mindestens dem jüngsten gespeicherten Veröffentlichungsdatum ergänzt. Ohne neue Folgen bleibt die Datei unverändert. Der statische Build ruft den Feed nicht ab.

Für den privaten Patreon-Feed eine `.env` im Projektstamm mit `PATREON_RSS_URL=<privater RSS-Link>` anlegen und `npm run import:patreon` ausführen. Alternativ wird die vorhandene Variable `PATREON_URL` unterstützt; `PATREON_RSS_URL` hat Vorrang. Weiterleitungen werden zum Schutz des privaten Links nicht automatisch verfolgt. Die `.env` und `src/data/retrokompott-patreon-public.json` bleiben lokal und werden nicht eingecheckt oder veröffentlicht. Links mit `auth`-Parameter werden vollständig entfernt; betroffene Folgen bleiben ohne Audio-Link erhalten.

Beide Podcast-Importer speichern die Laufzeit aus `itunes:duration` als `durationSeconds` (ganze Sekunden). Fehlt der Wert oder ist er ungültig, bleibt das Feld weg und die Laufzeit gilt als unbekannt. Für bereits gespeicherte Folgen ohne Laufzeit gibt es einen ausdrücklich zu aktivierenden Rückfülllauf:

```sh
npm run import:retrokompott -- --backfill-durations
npm run import:patreon -- --backfill-durations
```

Er lädt den Feed ohne `If-Modified-Since`, ergänzt nur fehlende Laufzeiten bekannter GUIDs, fügt keine Folgen hinzu und meldet, wie viele Folgen weiterhin ohne Laufzeit sind (z. B. weil sie nicht mehr im Feed stehen). Der normale Import bleibt unverändert.

Die manuell gepflegten Themensummen in `src/data/retrokompott-patreon-themen.json` bleiben ebenfalls lokal und werden beim Import nicht automatisch aktualisiert.

## YouTube-Metadaten importieren

In der lokalen `.env` `YOUTUBE_KANAL=<YouTube-Handle-oder-Kanal-URL>` und für den bevorzugten Abruf über die offizielle YouTube Data API `GOOGLE_YT_DATA_API_KEY=<API-Schlüssel>` setzen. Die `.env` wird nicht eingecheckt. Ohne Schlüssel werden als Alternative öffentliche YouTube-Seiten verwendet; nach einem API-Fehler erfolgt kein automatischer Wechsel.

```sh
npm run import:youtube
```

Für den anonymen Fallback den Schlüssel beim Aufruf ausdrücklich leer setzen:

```sh
GOOGLE_YT_DATA_API_KEY='' npm run import:youtube
```

Der Import speichert öffentliche Videometadaten in `src/data/youtube-videos.json` und Playlists mit Videozuordnungen in `src/data/youtube-playlists.json`. Die JSON-Dateien können versioniert werden. Weitere Läufe laden Details nur für neue Video-IDs. Ohne neue Videos werden Playlists nicht erneut abgerufen; mit neuen Videos werden Playlist-Kandidaten durchsucht, bis die IDs gefunden sind. Dadurch können Änderungen älterer Videos, unabhängige Playlist-Änderungen und weitere Playlist-Zuordnungen eines bereits gefundenen Videos fehlen. Die anonyme Quelle verwendet inoffizielle YouTube-Schnittstellen und kann sich ändern oder Anfragen begrenzen.

Öffentliche Videos ohne gültige Laufzeit (z. B. laufende Livestreams mit `P0D`) werden nicht gespeichert, sondern in `pendingDurationVideoIds` vorgemerkt; `complete` ist dann `false` und der Import gibt eine Warnung aus. Jeder weitere Lauf prüft diese Videos unabhängig vom Veröffentlichungsdatum erneut, speichert sie bei gültiger Laufzeit und ordnet sie den Playlists zu. Bereits gespeicherte Videos ohne Laufzeit bleiben erhalten, bis eine gültige Laufzeit vorliegt. Nicht öffentliche Videos werden verworfen.

## Beiträge aggregieren und kategorisieren

```sh
npm run aggregate
npm run aggregate -- --confirm-baseline
```

Der Aggregator arbeitet ausschließlich offline mit den lokalen Dateien in `src/data`. Er liest:
- `retrokompott-rss-feed.json`
- `retrokompott-patreon-public.json`
- `youtube-videos.json` und `youtube-playlists.json` (beide müssen `complete: true` sein)
- den versionierten Kategorienkatalog `retrokompott-kategorien.json`
- den versionierten Kapitelrubrik-Katalog `retrokompott-rubriken.json`

Fehlt ein Eingang, ist er ungültig oder unvollständig, bricht der Lauf mit dem Dateinamen ab. Vorhandene Ergebnisse bleiben dann unverändert. Alle Ausgaben werden atomar über `*.json.tmp` geschrieben. Sie sind von Git ausgeschlossen, weil sie private Patreon-Titel enthalten können, und werden nicht im Website-Build veröffentlicht:

| Datei | Inhalt |
|---|---|
| `retrokompott-aggregated.json` | Gesamtergebnis: Beiträge mit Versionen, Kategorieauswertung, Abdeckung, Dublettenkandidaten |
| `retrokompott-unassigned.json` | Überarbeitungsliste der Beiträge ohne Kategorie (`uncategorized`) oder mit neuer Kategorie (`new-category`) |
| `retrokompott-chapters-review.json` | Ungeklärte Kapitel und Retro-Facts-Kapitel ohne Unterrubrik |
| `retrokompott-merge-decisions.json` | Offene Dublettenkandidaten und lokale Entscheidungen `merge` / `separate` |
| `retrokompott-baseline.json` | Bestätigter Datenstand (Versionsschlüssel), nur mit `--confirm-baseline` |

**Beiträge und Dubletten.** Jede Veröffentlichung ist eine Version mit stabilem Schlüssel: `rss:<guid>`, `patreon:<guid>` oder `youtube:<id>`.
- YouTube-Videos mit höchstens 300 Sekunden werden ausgeschlossen. Videos ohne Laufzeit bleiben enthalten und werden gemeldet.
- Versionen mit gleichem Format und gleicher Folgennummer werden zusammengeführt, auch bei abweichendem Titel oder späterem Archiv-Upload. Formate sind Podcast, Stammtisch (inkl. Audiostammtisch), Videostammtisch, Videostammtisch-Best-Of, Moviekompott und Top 3 Talk. Previews sind Versionen desselben Beitrags.
- Ohne Folgennummer genügt ein gleicher Titel aus verschiedenen Quellen innerhalb von 14 Tagen. Ein identischer, ausreichend langer Titel genügt auch bei späterem Archiv-Upload.
- Widersprechende Vollversionen (die kürzere ist kleiner als die Hälfte der längeren), mehrdeutige oder entfernte Treffer bleiben getrennt und erscheinen als `candidates`.
- Patreon-Versionen enthalten keine Links oder Beschreibungen.

**Laufzeit.** Die Laufzeit eines Beitrags ist die längste Podcast-Vollversion, sonst die längste YouTube-Vollversion. Previews zählen nicht. Ohne geeignete Version ist die Laufzeit `null` und wird in `unknownDurationCount` gezählt.

**Kategorien.** Kategorien sind wiederkehrende Reihen, unabhängig von Medium und Kanal. Regeln stehen in `retrokompott-kategorien.json`:
- `patterns` sind Regex auf alle Titel.
- `playlists` ordnen YouTube-Versionen zu. `ignoredPlaylists` sind gemischte Playlists ohne pauschale Zuordnung.
- Bei `titleOnly` (Retrokompott Podcast) zählen nur Titel.
- Spielsysteme, Medien und Kanäle sind als Kategorienamen unzulässig.

`categories` im Ergebnis enthält pro Kategorie die Beitragsliste, `count`, `durationSecondsKnown`/`durationHoursKnown`, `unknownDurationCount`, `firstPublishedAt`, `lastPublishedAt` und `questionable` (höchstens ein Beitrag). Ein Beitrag kann mehreren Kategorien angehören, zählt in `summary` aber nur einmal.

**Abdeckung.** `coverage` teilt die Zahl der eindeutigen Beiträge mit mindestens einer Kategorie durch alle eindeutigen Beiträge nach dem Kurzvideo-Ausschluss. Unter 90 % meldet der Lauf eine Warnung und `targetReached: false`.

**Überarbeitung.** Ausführliche Anleitung mit Prüfbefehlen: [KATEGORIEN-PFLEGE.md](KATEGORIEN-PFLEGE.md). Ein Titelmuster lässt sich vor dem Eintragen mit `npm run aggregate:match -- '<regex>'` gegen alle Beiträge testen.
1. `retrokompott-unassigned.json` prüfen und Muster oder Playlists im Katalog ergänzen. Eine neue Reihe zuerst mit `"status": "new"` anlegen. Ihre Beiträge bleiben mit Grund `new-category` in der Überarbeitungsliste, bis die Kategorie auf `established` gesetzt wird.
2. Dublettenkandidaten aus `candidates` in `retrokompott-merge-decisions.json` als Paar von Versionsschlüsseln nach `merge` oder `separate` verschieben. Die Entscheidungen bleiben bei weiteren Läufen erhalten; `separate` verhindert auch eine indirekte Verbindung.
3. `npm run aggregate -- --confirm-baseline` bestätigt den aktuellen Datenstand.

Danach weist `newItemsCoverage` für neu hinzugekommene Beiträge (ohne Version im bestätigten Datenstand) die Abdeckung nur mit etablierten Kategorien aus und warnt unter 90 %.

## Begriffe und Kapitelrubriken

| Begriff | Bedeutung und JSON-Feld |
|---|---|
| Quelle | Herkunft einer Veröffentlichung: `source` (`retrokompott-rss`, `retrokompott-patreon` oder `youtube`) |
| Veröffentlichung / Version | Ein importierter Datensatz; `versions` enthält die Veröffentlichungen eines Beitrags |
| Beitrag | Ein zusammengeführter Inhalt, ein Element von `items` |
| Kategorie | Wiederkehrende Reihe von Beiträgen, z. B. Retrokompott Podcast; `categories` |
| Kapitel | Abschnitt einer Veröffentlichung mit Startzeit `startSeconds`; `versions[].chapters` |
| Rubrik | Wiederkehrender gesprochener Kapiteltyp, z. B. Retro Talk; `rubrics` am Kapitel und als Auswertung im Gesamtergebnis |
| Unterrubrik | Wiederkehrendes Format oder Thema innerhalb einer Rubrik, z. B. Retro Facts / Origin; `subrubrics` |

`chapterSource` enthält den Versionsschlüssel der ausgewählten Kapitelquelle: zuerst Retrokompott-RSS mit Kapiteln, sonst Patreon mit Kapiteln, sonst `null`. Die Kapitel anderer Versionen bleiben an diesen erhalten, werden aber nicht zusätzlich in Rubrikübersicht und Prüfliste gezählt. Zeitmarken gelten ausschließlich für ihre jeweilige Version.

Die Kapiteldauer ergibt sich aus der nächsten Marke beziehungsweise beim letzten Kapitel aus der Laufzeit derselben Version. Musik (`music`) und Kapitel unter 120 Sekunden (`short`) bleiben erhalten, erhalten aber keine Rubrik. Genau 120 Sekunden sind zulässig. Unbekannte oder widersprüchliche Dauern sowie nicht zugeordnete Titel stehen zur Prüfung (`review`); erkannte Retro-Facts-Kapitel ohne Themen-Unterrubrik ebenfalls. Rubriken und ihre Unterrubriken werden durch Titelregeln im Rubrikkatalog bestimmt. `consecutiveRuns` zeigt aufeinanderfolgende Folgen derselben Reihe als zusätzliches Indiz, nicht als automatische Zuordnung. Pflege und Beispiele: [KATEGORIEN-PFLEGE.md](KATEGORIEN-PFLEGE.md#kapitelrubriken-pflegen).

Der Aggregationslauf zeigt die Rubrikabdeckung als Anteil der Kapitel mit mindestens einer Rubrik an allen Kapiteln der ausgewählten Quellen mit mindestens 120 Sekunden, ausgenommen Musik. Kapitel mit unbekannter Dauer werden separat gezählt und nicht in die Quote aufgenommen. Ein zugeordnetes Kapitel zählt auch dann, wenn seine Unterrubrik noch geprüft werden muss.

Retro-Talk-Interviews erhalten direkt die Rubrik `Interview`. Retro-Facts-Kapitel können mehrere Themen-Unterrubriken haben, etwa `SNES` und `Geheimtipps`.

## development

Tests ausführen: `npm test`; mit Coverage: `npm run test:coverage`. Die Testdateien unter `test/` folgen der Verzeichnisstruktur von `src/` und sind nach dem getesteten Modul benannt; Integrationstests stehen beim jeweiligen Einstiegspunkt. Aggregator-Tests verwenden ausschließlich lokale Daten aus `src/data/`; fehlen benötigte Dateien, werden die betroffenen Tests mit Hinweis übersprungen. Deshalb sind künstliche Fehler- und Grenzfälle dort nicht mehr abgedeckt.

Wird komplett per Github Copilot und OpenSpec gemacht, Skillaufrufe direkt in VS Code.

```sh
/openspec-explore          ← optional, Idee klären
/openspec-propose ...      ← Plan erzeugen
(Dateien per Chat anpassen)
/openspec-apply-change     ← Code schreiben
/openspec-archive-change   ← fertig
```
