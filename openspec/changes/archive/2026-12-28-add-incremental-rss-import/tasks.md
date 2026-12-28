# Tasks

## 1. Feed verarbeiten

- [x] 1.1 `rss-parser` als Entwicklungsabhängigkeit hinzufügen und unter `src/importers/` Feed-Abruf und Normalisierung implementieren; mit `npm ci` und synthetischem RSS GUID, Datum, Beschreibung und Audio-URL prüfen.
- [x] 1.2 Kapitelmarken aus `description` und `itunes:summary` extrahieren; mit `node --test` kompakte und mehrzeilige Kapitellisten, Sekundenumrechnung, Sortierung und beiläufige Uhrzeiten prüfen.
- [x] 1.3 Folge 100 als minimales lokales RSS-Fixture nachbilden und mit `node --test` ohne Netzwerk über den regulären Feed-Parser und die Kapitel-Extraktion prüfen: `itunes:duration` bleibt `28:49:46` (103786 Sekunden); `28:32:38` und `28:46:28` ergeben `102758` und `103588` Sekunden mit den zugehörigen synthetischen Titeln, ohne Tagesumbruch.

## 2. Datensatz und npm-Befehl

- [x] 2.1 Erstimport, inklusive Datumsgrenze, GUID-Deduplizierung und atomare JSON-Speicherung implementieren; mit `node --test` in einem temporären Verzeichnis Erstimport, gleiche und ältere Daten, unveränderten Bestand bei Leerlauf und Dateierhalt bei Fehlern prüfen.
- [x] 2.2 `npm run import:rss` einrichten und in der README Ausgabe, Datumsgrenze und Trennung vom Build dokumentieren; den Befehl gegen den öffentlichen Feed ausführen und die JSON-Ausgabe auf Pflichtfelder, eindeutige GUIDs und strukturierte Kapitel prüfen.

## 3. Integration prüfen

- [x] 3.1 Den Import wiederholen und bei unverändertem Feed nachweisen, dass die Datendatei unverändert bleibt. `npm run build` separat ausführen und prüfen, dass weiterhin `docs/index.html` ohne Feed-Abruf entsteht.
