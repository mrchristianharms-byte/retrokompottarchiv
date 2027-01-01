# Tasks

## 1. Apify-Import und lokaler Bestand

- [x] 1.1 Actor-Eingabe, Status- und Dataset-API anhand der öffentlichen Dokumentation prüfen, insbesondere die Reihenfolge der 20 Posts und das Filter- und Paginierungsverhalten der angegebenen Post-Ansicht; Ergebnisse und Grenzen der vorliegenden Zehn-Post-Stichprobe im README dokumentieren.
- [x] 1.2 Das accountweite Monatsbudget aus `APIFY_LIMIT_PER_MONTH` sowie den Apify-Verbrauch, Abrechnungszyklus und das Account-Limit vor jedem Lauf prüfen; Importertests für andere Account-Nutzung, ungültige oder nicht verfügbare Angaben, erschöpftes Budget und zu hohes Account-Limit ausführen.
- [x] 1.3 Den asynchronen Actor-Start mit Token aus der Umgebung, `maxTotalChargeUsd` höchstens in Höhe des verfügbaren Restbudgets und begrenzter Statusabfrage implementieren; isolierte Importertests für Eingaben, Status, Timeout und Limit-Abbruch ausführen.
- [x] 1.4 Das fertige Dataset vollständig seitenweise lesen, Creator anhand von `recordType` von Posts unterscheiden und Paginierung sowie Post-IDs validieren; Importertests für mehrere Seiten, gemischte Datensätze, Duplikate, inkonsistente Angaben und fehlgeschlagene Seiten ausführen.
- [x] 1.5 Einen getrennten, git-ignorierten Apify-Bestand mit allen Post-Typen, getrenntem `isPublic`/`isPaid`, sichtbaren Texten, Teasern und verfügbaren Metadaten atomar schreiben; Importertests für `null`, die Kombination `isPublic: false`/`isPaid: false`, erhaltene öffentliche Post-URLs, entfernte authentifizierte oder signierte Links, unveränderte Bestände bei Fehlern und wiederholte Imports ausführen.
- [x] 1.6 Erstlauf mit `maxPostsPerCreator: 0`, regulären Abruf mit 20 Posts und ID-Upsert sowie ausdrücklich startbaren Vollabruf implementieren; Importertests für neuen Bestand, vorhandenen RSS-Altbestand ohne Migration, Aktualisierungen und beschädigten Apify-Bestand ausführen.
- [x] 1.7 Bei fehlender Überschneidung den Verbrauch erneut prüfen und einen zusätzlichen Vollabruf nur bei nachweisbarem Restbudget auslösen; beide Ergebnisse erst gemeinsam speichern und Importertests für Lücken, verzögerte Verbuchung, Budgetmangel und fehlgeschlagenen Nachlauf ausführen.
- [x] 1.8 Dataset-Vollständigkeit von der nicht belegten Quellvollständigkeit unterscheiden und die Anzahl mit dem veränderlichen Anhaltspunkt von etwa 1.806 Posts vergleichen; Importertests für Hinweise, erkennbare Kürzungen und nicht nachweisbare Vollständigkeit ausführen.

## 2. Aggregation und Kapitel

- [x] 2.1 Die Aggregation auf das neue Post-Format und `patreon-apify:<id>` umstellen; mit tatsächlichen Daten aus `src/data/` prüfen, dass alle Post-Typen erhalten bleiben und vorhandene Quellen weiterhin verarbeitet werden.
- [x] 2.2 Fehlende optionale Titel, Daten, Laufzeiten und Kapitel ohne erfundene Werte behandeln und konservative Zuordnung sicherstellen; die Aggregat-Ausgabe anhand tatsächlich vorhandener lokaler Posts prüfen.
- [x] 2.3 Alte Patreon-RSS-Versionen, Entscheidungen und Baselines von neuen IDs trennen, veraltete Referenzen melden und die Neubestätigung des Datenstands verlangen; die Ausgabe mit tatsächlichen lokalen Daten prüfen, ohne andere Entscheidungen zu löschen. Alte RSS-Referenzen und Baselines sind nicht mehr vorhanden; ihre Testfälle wurden daher übersprungen.
- [x] 2.4 Kapitelquellen und Rubrikenauswertung auf tatsächlich verfügbare Daten beschränken; anhand lokaler Quelldaten prüfen, dass der öffentliche RSS-Vorrang bestehen bleibt und keine früheren Patreon-RSS-Kapitel übernommen werden.
- [x] 2.5 Pro Patreon-Version öffentliche Post-URL und Zugangsstatus erhalten und bei `isPublic: false` den Mitglieder-Freischaltungshinweis ausgeben; anhand tatsächlicher lokaler Posts öffentliche, nicht öffentliche und verfügbare unbekannte Statusfälle prüfen und nicht vorhandene Fälle mit Hinweis überspringen.
- [x] 2.6 Aggregator-Tests ausschließlich mit tatsächlichen Daten aus `src/data/` ausführen; bei fehlenden benötigten lokalen Dateien mit Hinweis überspringen, keine künstlichen Aggregator-Testdaten einführen.

## 3. Ablösung und Dokumentation

- [x] 3.1 Patreon-RSS-Importer, spezifische Tests, Konfiguration und Rückfülloption ersetzen; prüfen, dass `npm run import:patreon` den Apify-Importer verwendet und der gemeinsame öffentliche RSS-Importer unverändert funktioniert.
- [x] 3.2 Den konkreten alten Patreon-RSS-Datenbestand beim Umstieg verwerfen, aber keine Daten migrieren oder andere lokale Dateien automatisch löschen; anhand der Importpfade und Tests prüfen, dass der Altbestand niemals gelesen wird.
- [x] 3.3 README und Git-Ausschlüsse für Token, accountweites Monatsbudget und erforderliches Apify-Limit, automatischen Nachlauf, Erst- und Vollabruf, Datenverlust, begrenzte Vollständigkeitsgarantie und Datenschutz aktualisieren; dokumentierte Befehle und Ausschlüsse prüfen.

## 4. Integration prüfen

- [x] 4.1 `npm test` und `npm run build` ausführen und prüfen, dass die öffentliche Statistik weiterhin keine Patreon-Daten oder privaten Entscheidungen verwendet.
- [x] 4.2 Mit einem ausdrücklich vom Betreiber gestarteten vollständigen Apify-Lauf Dataset-Seiten und Postzahl prüfen, den Vergleich zu etwa 1.806 Posts und mögliche Actor-Grenzen ausweisen und anschließend die lokale Aggregation prüfen; ohne Freigabe und Token keinen kostenpflichtigen Lauf auslösen.
