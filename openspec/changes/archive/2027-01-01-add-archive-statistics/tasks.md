# Tasks

## 1. Öffentliche Statistikdaten

- [x] 1.1 Gemeinsame Aggregationsschritte bei Bedarf extrahieren und einen ausschließlich öffentlichen, offline arbeitenden Auswertungspfad ergänzen; bestehende Aggregatortests prüfen unverändertes Verhalten.
- [x] 1.2 RSS-, YouTube- und Katalogeingänge validieren und private Eingänge, Entscheidungen und Ausgabedateien ausschließen; Tests prüfen fehlende, ungültige und unvollständige Eingaben sowie Unabhängigkeit von privaten Dateien.
- [x] 1.3 Beitrags-, Video- und Podcastzahlen sowie auf zehn Einträge begrenzte Kategorie- und Rubrikranglisten als minimale Projektion erzeugen; Tests prüfen Mehrfachzuordnungen, mehrere RSS-Versionen, Kurzvideos, unbekannte Laufzeiten, Gleichstände und leere Listen.
- [x] 1.4 Kapitel ausschließlich aus der ausgewählten öffentlichen RSS-Version auswerten; Tests prüfen wiederholte Kapitel und das Fehlen eines Patreon-Fallbacks. Tests unter `test/aggregator/` verwenden weiterhin ausschließlich echte Daten aus `src/data/`.

## 2. Statistikseite und Einstieg

- [x] 2.1 Die deutschsprachige, responsive Statistikseite statisch und ohne clientseitiges JavaScript rendern; Tests prüfen Kennzahlen, Ranglisten, leere Zustände, Zähleinheiten und Erstellungszeitpunkt.
- [x] 2.2 Die Startseite basispfadgerecht mit der Statistikseite verlinken; ein Build-Test prüft das tatsächliche Linkziel unter `/retrokompottarchiv`.
- [x] 2.3 Das README um Aufruf, öffentliche Datenbasis, Zähleinheiten, Datenstand und Fehlerverhalten ergänzen; die dokumentierten Build-Schritte werden überprüft.
- [x] 2.4 Eine Prüfung des Produktionsbuilds für alle geladenen CSS-Dateien und Inline-Styles ergänzen; sie misst die gzip-Summe und schlägt oberhalb von 10.000 Bytes fehl.

## 3. Integration

- [x] 3.1 `npm test` und `npm run build` ausführen; die gebaute Statistikseite einschließlich Link und CSS-Budget überprüfen.
- [x] 3.2 Kontrollieren, dass die gebaute Ausgabe nur die vorgesehene Statistikprojektion enthält und keine privaten Daten oder Beitrags- und Kapitellisten veröffentlicht.
