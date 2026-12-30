# Tasks

## 1. Referenz und lokaler Einstieg

- [x] 1.1 Die freigegebenen fünf YouTube-Referenzmodule aus der in `design.md` genannten Revision integrieren und an Projektkonventionen anpassen; mit isolierten Tests unter `test/` prüfen, dass beide Quellen ohne zusätzliche npm-Abhängigkeiten geladen werden und beim Modulimport keine Netzwerkzugriffe stattfinden.
- [x] 1.2 `npm run import:youtube` und einen projektspezifischen Einstieg ergänzen, der `YOUTUBE_KANAL` und optional `GOOGLE_YT_DATA_API_KEY` aus Umgebung beziehungsweise `.env` liest; Tests für fehlenden/ungültigen Kanal, beide Quellen und fehlenden stillen API-Fallback ergänzen.
- [x] 1.3 Die README um Einrichtung mit Platzhaltern, npm-Befehl, versionierbare Ausgabe und die vereinbarten Inkrementierungsgrenzen ergänzen; mit Tests synthetischer Schlüssel sowie `git check-ignore` prüfen, dass Schlüssel weder ausgegeben noch gespeichert werden und `.env` ignoriert bleibt.

## 2. Metadaten und inkrementelle Synchronisation

- [x] 2.1 Videodaten in `src/data/youtube-videos.json` integrieren; in beiden Modi mit synthetischen mehrseitigen Antworten Felder, öffentliche Sichtbarkeit, vollständige Pagination und ID-Deduplizierung prüfen. Beim zweiten inkrementellen Lauf verifizieren, dass bekannte Videodetails nicht erneut abgerufen werden.
- [x] 2.2 Öffentliche Playlists in `src/data/youtube-playlists.json` integrieren; in beiden Modi mit Tests für Playlist- und Eintrags-Pagination, Reihenfolge, doppelte Zugehörigkeiten und vollständigen Erstimport prüfen, dass ein vollständiger Cache ohne neue Videos den Playlist-Abruf überspringt. Bei neuen IDs die Suche über Playlist-Kandidaten einschließlich eines irrelevanten Kandidaten und den Abbruch nach dem Finden aller IDs testen.
- [x] 2.3 Fehler, Quoten- und Rate-Limit-Antworten, ungültige Daten sowie Unterbrechung und Wiederaufnahme behandeln; mit Tests prüfen, dass kein Fehlschlag als vollständiger Erfolg erscheint und vorhandene beziehungsweise bereits gespeicherte Teildaten nutzbar bleiben.

## 3. Integration

- [x] 3.1 `node --test` und `npm run build` ausführen; prüfen, dass der Build keinen YouTube-Abruf startet und bestehende Podcast-Importe unverändert funktionieren.
- [x] 3.2 Den konfigurierten öffentlichen Kanal importieren und beide JSON-Dateien auf Kanalzuordnung, vollständigen Status, Metadaten und Playlist-Einträge prüfen; einen zweiten inkrementellen Lauf verifizieren. Der anonyme Erstversuch wurde durch ein YouTube-Rate-Limit unterbrochen und behielt seine Teildaten; der Nutzer bestätigte den erfolgreichen API-Import. Ein anschließender anonymer inkrementeller Lauf fand keine neuen Videos und übersprang den Playlist-Abruf.
