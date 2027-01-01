# Tasks

## 1. Datenschutz und lokaler Einstieg

- [x] 1.1 Ergebnis `src/data/retrokompott-aggregated.json`, Überarbeitungsdatei `src/data/retrokompott-unassigned.json`, bestätigten Datenstand `src/data/retrokompott-baseline.json`, Dublettenentscheidungen `src/data/retrokompott-merge-decisions.json` sowie deren `*.json.tmp` vor der Erzeugung von Git ausschließen; `src/data/retrokompott-kategorien.json` bleibt versioniert; mit `git check-ignore` für alle vorgesehenen Pfade prüfen und die lokale Nutzung in der README dokumentieren.
- [x] 1.2 `npm run aggregate` als separaten Offline-Einstieg anlegen; mit isolierten Tests für fehlende, ungültige und unvollständige Eingänge sowie blockiertem Netzwerk prüfen, dass Fehler sichtbar bleiben und ein vorhandenes Ergebnis nicht überschrieben wird.
- [x] 1.3 Ausgabe und lokale Prüfentscheidungen atomar und ohne private Protokollinhalte speichern; mit synthetischen Zugangsdaten und Auth-Links in allen Eingängen, Ergebnissen, Fehlern und temporären Dateien Datenschutz und Aufräumen prüfen.

## 2. Podcast-Laufzeiten

- [x] 2.1 RSS- und Patreon-Konvertierung um optionale `itunes:duration`-Sekunden ergänzen; Tests für Sekunden- und Zeitformate einschließlich über 24 Stunden, ungültige oder fehlende Werte und alte Archive ohne Laufzeit ergänzen.
- [x] 2.2 Einen ausdrücklich aktivierten Laufzeit-Rückfüllmodus für beide Podcast-Importer ergänzen und dokumentieren; Tests für unbedingten Feedabruf, GUID-Abgleich, Ergänzung ohne Datenverlust oder Dubletten und fehlende ältere Feed-Einträge ausführen.
- [x] 2.3 Bestehendes Standardverhalten für 304, unveränderte Dateien, Weiterleitungsschutz und Patreon-Redaktion mit den vorhandenen RSS- und Patreon-Tests sowie einem gezielten Rückfüll-Fehlerfall verifizieren.

## 3. YouTube-Laufzeiten und Wiederaufnahme

- [x] 3.1 API- und anonyme YouTube-Quelle so erweitern, dass öffentliche Videos ohne gültige Laufzeit als ausstehend erkannt und nicht als vollständige Videos gespeichert werden; beide Quellen mit synthetischen Antworten für gültige, fehlende und ungültige Dauern sowie nicht öffentliche Videos testen.
- [x] 3.2 Ausstehende Video-IDs dauerhaft als `pendingDurationVideoIds` in `src/data/youtube-videos.json` speichern und unabhängig von Grenzdatum oder neuen Uploads erneut prüfen; Tests für wiederholten Fehlschlag, Unterbrechung, explizit unvollständigen Status und nachträglich verfügbare Dauern ergänzen.
- [x] 3.3 Nachträglich vervollständigte Videos in die vorhandene ausstehende Playlist-Zuordnung integrieren; API- und Scraper-Tests für Playlist-Fehler, Wiederaufnahme und Erhalt vorhandener Cache-Daten ausführen und das Verhalten in der README dokumentieren.

## 4. Beiträge und Dubletten

- [x] 4.1 Gemeinsames Beitragsmodell mit Quellidentitäten, Originalmetadaten, Versionen und Laufzeiten umsetzen; Tests für reproduzierbare Ergebnisse und Erhalt aller Versionen aus mehreren Quellen ergänzen.
- [x] 4.2 YouTube-Versionen bis einschließlich 300 Sekunden vor der Aggregation ausschließen und fehlende Laufzeiten ausdrücklich behandeln; Tests für 300 und 301 Sekunden, unbekannte Dauer und den Erhalt einer zugehörigen Podcast-Version ausführen.
- [x] 4.3 Konservative Dubletten- und Kandidatenregeln umsetzen; Tests für Format und Folgennummer, abweichende Titel und Dauern, 14-Tage-Indiz, späten Archiv-Upload, gleichnamige unterschiedliche Inhalte und mehrdeutige Kandidaten ergänzen.
- [x] 4.4 Prüfbare Kandidaten und lokale manuelle Entscheidungen in `src/data/retrokompott-merge-decisions.json` über erneute Läufe erhalten; Tests für bestätigte und abgelehnte Zuordnungen, stabile Quellreferenzen und getrennt bleibende ungeklärte Beiträge ergänzen.

## 5. Kategorien und Auswertungen

- [x] 5.1 Die dokumentierten Titelmuster auf alle Quellen anwenden und geprüfte Playlists ergänzen; Tests für Videos ohne Playlist, Formatvarianten, Mehrfachzuordnung und Retrokompott-Podcasts mit ausschließlich titelbasierter Kategorie ausführen.
- [x] 5.2 Gemischte Playlists und vorhandene Patreon-Themensummen ohne erfundene Einzelzuordnungen behandeln; Tests für widersprüchliche Playlist-Einträge, Preview als Versionsmerkmal, den Ausschluss einzelner Spielsysteme und Medien als Kategorien sowie die Meldung von Katalogeinträgen mit nur einem Treffer ergänzen. Allgemeine Schlagworte der Ausgangstabelle gegen die Kategoriendefinition (wiederkehrende Reihe) prüfen.
- [x] 5.3 Kategorie-Beitragslisten, eindeutige Anzahlen und Laufzeitsummen sowie Datum des ersten und letzten Beitrags berechnen; Tests für überlappende Kategorien, längste Podcast-Vollversion vor längster YouTube-Vollversion, unbekannte Dauern und getrennte Gesamtsummen ausführen.
- [x] 5.4 Die Abdeckung über eindeutige Beiträge nach Kurzvideo-Ausschluss berechnen und bei unter 90 % ausdrücklich melden; Tests für Nenner, Mehrfachkategorien, unbekannte Zuordnung und die 90-%-Grenze ergänzen. Das Ausgabeformat und die Berechnung in der README dokumentieren.
- [x] 5.5 Titelmuster und geprüfte Playlist-Regeln in den versionierten Kategorienkatalog `src/data/retrokompott-kategorien.json` mit Status `established`/`new` überführen (initiale Kategorien etabliert); Tests für Laden, ungültigen Status und Ausschluss privater Inhalte ergänzen.
- [x] 5.6 Überarbeitungsdatei `src/data/retrokompott-unassigned.json` bei jedem Lauf atomar neu erzeugen mit Gründen `uncategorized` und `new-category`; Tests für Beiträge ohne Kategorie, nur neue Kategorie, neue plus etablierte Kategorie, Wegfall nach Bestätigung und redigierte Patreon-Einträge ausführen.
- [x] 5.7 Bestätigten Datenstand in `src/data/retrokompott-baseline.json` speichern und Abdeckung neu hinzugekommener Beiträge nur mit etablierten Kategorien separat ausweisen und unter 90 % melden; Tests für leeren Zuwachs, 90-%-Grenze und neue Kategorien ohne Einfluss auf die Quote ergänzen. Überarbeitungsablauf in der README dokumentieren.

## 6. Integration

- [x] 6.1 Gesamte Testsuite und Website-Build ausführen; verifizieren, dass der Build keine Daten abruft und kein Patreon- oder Aggregationsergebnis veröffentlicht.
- [x] 6.2 Sofern alle lokalen Quelldateien vorhanden und vollständig sind, den Aggregator lokal ausführen und mindestens 90 % Abdeckung nach tatsächlicher Gruppierung, Kategorie-Beitragslisten, Laufzeitzähler, Überarbeitungsdatei und Git-Ignorierung prüfen; fehlende Eingänge oder verfehlte Abdeckung ausdrücklich dokumentieren und diese Aufgabe offen lassen.
