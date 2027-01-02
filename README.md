# Retrokompottarchiv

## Start und Build

- Voraussetzungen: Node.js ab 22.23.4 und npm ab 9.6.5.
- Installieren: `npm ci`; lokal starten: `npm run dev`.
- Startseite: <http://localhost:4321/retrokompottarchiv/>.
- Build: `npm run build`; Ausgabe in `docs/`, für GitHub Pages separat veröffentlichen.
- Basispfad: `/retrokompottarchiv/`; Pure.css wird lokal eingebunden.

## Statistik

- Seite: <http://localhost:4321/retrokompottarchiv/statistiken/>.
- Statisch, ohne clientseitiges JavaScript; CSS-Budget: 10.000 Bytes gzip.
- Daten: öffentlicher RSS, YouTube und alle Patreon-Posts, einschließlich Posts für Mitglieder; keine privaten Entscheidungen.
- Die drei Quellen führen zu eindeutigen Beiträgen; Versionen desselben Beitrags werden nach den Aggregationsregeln zusammengeführt.
- Kennzahlen: Quellenumfang, Beiträge, Kategorien, kategorisierte Beiträge, Beiträge mit Kapiteln sowie bekannte Video- und Podcastlaufzeiten in Tagen und Stunden. Die Videolaufzeit summiert berücksichtigte YouTube-Videos einzeln; die Podcastlaufzeit zählt je Beitrag die längste bekannte RSS-Vollversion.
- Jeweils die zehn häufigsten Kategorien und Kapitelrubriken; Mehrfachzuordnungen sind möglich.
- Videos bis einschließlich fünf Minuten ausgeschlossen, Videos ohne bekannte Laufzeit enthalten.
- Build benötigt gültige RSS-, Patreon- und YouTube-Dateien in `src/data/fetch/` sowie Kategorien- und Rubrikdateien in `src/data/merge/`; YouTube-Dateien müssen `complete: true` enthalten.
- Kein Netzwerkzugriff beim Build; Berechnungsstand entspricht dem Buildzeitpunkt.

## Öffentlichen Podcast importieren

- Import: `npm run import:retrokompott`.
- Speicherung: `src/data/fetch/retrokompott-rss-feed.json` mit Folgen, verfügbaren Laufzeiten und Kapiteln.
- Folgeimporte verwenden `If-Modified-Since` und ergänzen unbekannte GUIDs ab dem jüngsten gespeicherten Datum.
- Fehlende Laufzeiten nachtragen: `npm run import:retrokompott -- --backfill-durations`; fügt keine neuen Folgen hinzu.

## Patreon über Apify

- Lokal in `.env` setzen: `APIFY_TOKEN` und `APIFY_LIMIT_PER_MONTH=5`.
- Accountweites Apify-Ausgabenlimit zusätzlich auf höchstens 5 USD pro Apify-Abrechnungszyklus setzen; die Umgebungsvariable setzt dieses Limit nicht.
- Import: `npm run import:patreon`; ausdrücklicher Vollabruf: `npm run import:patreon -- --full`.
- Nach einem fehlgeschlagenen Erstimport vorhandenen Vollabruf ohne neuen Actor-Start übernehmen: `npm run import:patreon -- --resume-dataset DATASET_ID`. Dataset-ID lokal aus der Apify Console einsetzen; Dataset-Zugriffe können Kosten verursachen.
- Erstimport fordert alle verfügbaren Posts an; Folgeimporte aktualisieren die neuesten 20 anhand ihrer IDs, ohne ältere Posts zu löschen.
- Kapitelmarken im HTML-Inhalt werden im RSS-Format als `chapters` mit Titel und Startsekunden übernommen; vorhandene Posts werden beim Lesen ohne Apify-Abruf ergänzt und beim nächsten Speichern übernommen.
- Ohne Überschneidung: automatischer Vollabruf erst nach erneuter Budget- und Verbuchungsprüfung; bei Fehlern bleibt der Bestand unverändert.
- Der gesamte Accountverbrauch zählt; parallele Nutzung und verzögerte Verbuchung lassen sich nicht punktgenau kontrollieren. Auch Dataset-Zugriffe und Speicherung können Kosten verursachen.
- Der [Actor](https://apify.com/solidcode/patreon-scraper) liefert Posts laut Dokumentation absteigend; ein Vollabruf unterliegt einer unbekannten Actor-Sicherheitsgrenze.
- Das Dataset wird ohne die ungeprüfte `posts`-Ansicht vollständig paginiert und mit dem veränderlichen Anhaltspunkt von etwa 1.806 Posts verglichen; die Vollständigkeit gegenüber Patreon ist nicht garantiert.
- Die bereitgestellte Stichprobe umfasste zehn Posts und belegt weder Quellvollständigkeit noch das Verhalten der Ansicht.
- Neubeginn ohne RSS-Datenmigration: alte Kapitel und Entscheidungen werden nicht übernommen; alte RSS-Datenstände und Entscheidungen erfordern eine Neubestätigung.
- Der frühere lokale RSS-Bestand wurde bei diesem Umstieg verworfen; auf anderen Installationen wird er nicht automatisch gelöscht.
- `src/data/fetch/retrokompott-patreon-posts.json` wird versioniert, aber nicht im Website-Build veröffentlicht; `.env` und aggregierte Ergebnisse bleiben lokal und von Git ausgeschlossen.
- Der Bestand enthält auch Texte und Teaser von Posts mit `isPublic: false`; vor einer Veröffentlichung des Git-Repositorys Inhalte und Berechtigungen prüfen.
- Öffentliche Post-URLs bleiben erhalten; authentifizierte oder signierte Links werden entfernt.
- `isPublic: false`: Inhalt auf Patreon nur für berechtigte Mitglieder zugänglich; `isPaid` ist unabhängig davon.
- Manuelle Themensummen in `src/data/merge/retrokompott-patreon-themen.json` werden nicht automatisch aktualisiert.

## YouTube importieren

- Lokal in `.env` setzen: `YOUTUBE_KANAL` und optional `GOOGLE_YT_DATA_API_KEY`.
- Import: `npm run import:youtube`; ohne Schlüssel werden öffentliche Seiten verwendet.
- Anonymer Abruf ausdrücklich: `GOOGLE_YT_DATA_API_KEY='' npm run import:youtube`; nach API-Fehlern kein automatischer Wechsel.
- Speicherung: `src/data/fetch/youtube-videos.json` und `src/data/fetch/youtube-playlists.json`.
- Folgeimporte laden Details nur für neue Video-IDs; ältere Änderungen und unabhängige Playlist-Änderungen können fehlen.
- Öffentliche Videos ohne gültige Laufzeit bleiben in `pendingDurationVideoIds` vorgemerkt und werden erneut geprüft; bis dahin gilt `complete: false`.
- Nicht öffentliche Videos werden verworfen; der anonyme Abruf verwendet inoffizielle Schnittstellen.

## Aggregation und Pflege

- Aggregieren: `npm run aggregate`; Datenstand bestätigen: `npm run aggregate -- --confirm-baseline`.
- Offline-Eingänge: RSS, Patreon und YouTube in `src/data/fetch/`; Kategorien- und Rubrikkataloge in `src/data/merge/`.
- Aggregationsergebnisse, lokale Entscheidungen und Baselines liegen in `src/data/merge/`.
- Fehlende, ungültige oder unvollständige Eingänge brechen den Lauf ab; Ausgaben bleiben lokal.
- Versionsschlüssel: `rss:<guid>`, `patreon-apify:<id>` und `youtube:<id>`; alte `patreon:<guid>`-Entscheidungen werden als veraltet gemeldet.
- Zusammenführung anhand von Folgennummern oder konservativem Titel- und Datumsabgleich; ungeklärte Fälle bleiben `candidates`.
- Laufzeit: längste Podcast-Vollversion, sonst längste YouTube-Vollversion; unbekannte Werte bleiben `null`.
- Kategorien beschreiben wiederkehrende Reihen; Regeln und Pflege: [KATEGORIEN-PFLEGE.md](KATEGORIEN-PFLEGE.md).
- Titelmuster testen: `npm run aggregate:match -- '<regex>'`.
- `retrokompott-aggregated.json`: Beiträge, Versionen, Kategorien, Rubriken und Dublettenkandidaten.
- `retrokompott-unassigned.json`: Beiträge ohne Kategorie oder mit neuer Kategorie.
- `retrokompott-chapters-review.json`: ungeklärte Kapitel; `retrokompott-merge-decisions.json`: lokale `merge`-/`separate`-Entscheidungen.
- `retrokompott-baseline.json`: bestätigter Datenstand; neue Beiträge werden gegenüber diesem Stand ausgewertet.
- Kapitelquelle bevorzugt öffentlichen RSS, sonst verfügbare Patreon-Kapitel; Zeitmarken gelten nur für ihre jeweilige Version.
- Musik und Kapitel unter 120 Sekunden bleiben ohne Rubrik; unklare Dauern und Zuordnungen erscheinen zur Prüfung.
- Abdeckung unter 90 % wird gemeldet; Kapitel mit unbekannter Dauer werden separat gezählt.

## Entwicklung

- Tests: `npm test`; Coverage: `npm run test:coverage`.
- Aggregator-Tests verwenden ausschließlich lokale Daten aus `src/data/`; fehlende Eingänge werden mit Hinweis übersprungen.
- OpenSpec in VS Code: `/openspec-explore`, `/openspec-propose`, `/openspec-apply-change`, `/openspec-archive-change`.
