# youtube-channel-import Specification

## Purpose

Ermöglicht den wiederholbaren Import öffentlich zugänglicher YouTube-Kanalvideos und Playlists als getrennte, versionierbare Metadaten.

## Requirements

### Requirement: YouTube-Import lokal konfigurieren und starten
`npm run import:youtube` SHALL den Kanal aus `YOUTUBE_KANAL` und optional `GOOGLE_YT_DATA_API_KEY` aus der lokalen Umgebung beziehungsweise `.env` im Projektstamm beziehen.

#### Scenario: Fehlender oder ungültiger Kanal
- **WHEN** `YOUTUBE_KANAL` fehlt oder keinen gültigen YouTube-Handle beziehungsweise keine gültige Handle-URL bezeichnet
- **THEN** endet der Befehl mit einem erklärenden Fehler, bevor ein Abruf oder eine Änderung der Datensätze erfolgt

#### Scenario: Konfiguration außerhalb der Versionskontrolle
- **WHEN** die lokale `.env` einen Kanal und gegebenenfalls einen API-Schlüssel enthält
- **THEN** bleibt die `.env` von Git ausgeschlossen und der Schlüssel erscheint weder in Datensätzen noch in Ausgaben oder Fehlermeldungen

### Requirement: Abruf mit und ohne API-Schlüssel
Der Import SHALL mit `GOOGLE_YT_DATA_API_KEY` die YouTube Data API und ohne diesen Schlüssel einen anonymen Abruf öffentlicher YouTube-Daten verwenden.

#### Scenario: Schlüssel vorhanden
- **WHEN** ein API-Schlüssel konfiguriert ist
- **THEN** werden Video- und Playlist-Metadaten über die offizielle API abgerufen

#### Scenario: Kein Schlüssel vorhanden
- **WHEN** kein API-Schlüssel konfiguriert ist
- **THEN** werden Video- und Playlist-Metadaten ohne Anmeldung über öffentliche YouTube-Seiten abgerufen

#### Scenario: API-Abruf schlägt fehl
- **WHEN** der konfigurierte API-Abruf scheitert, beispielsweise wegen eines ungültigen Schlüssels oder überschrittener Quote
- **THEN** meldet der Import den Fehler ohne Schlüssel und wechselt nicht stillschweigend zum anonymen Abruf

### Requirement: Öffentliche Videometadaten speichern
Der Import SHALL öffentlich verfügbare Kanalvideos in `src/data/fetch/youtube-videos.json` als versionierbare Metadaten speichern. Neu gespeicherte Videos SHALL eine gültige Laufzeit in Sekunden besitzen.

#### Scenario: Erster Videoimport
- **WHEN** für den konfigurierten Kanal noch kein vollständiger Datensatz vorhanden ist
- **THEN** werden die verfügbaren Seiten der Upload-Liste verarbeitet und Videos mit ID, Titel, Beschreibung, Dauer und Veröffentlichungsdatum gespeichert

#### Scenario: Nicht öffentliche Videos
- **WHEN** ein Kanalvideo privat, nicht gelistet oder noch nicht öffentlich verfügbar ist
- **THEN** wird es nicht in das Videoarchiv aufgenommen

#### Scenario: Keine Videodateien
- **WHEN** der Import ausgeführt wird
- **THEN** werden nur Metadaten und keine Video- oder Audiodateien heruntergeladen

#### Scenario: Öffentlichem Video fehlt eine gültige Laufzeit
- **WHEN** die gewählte Quelle für ein öffentliches Video keine gültige Laufzeit liefert
- **THEN** wird das Video nicht ohne Laufzeit gespeichert, seine ID als ausstehend erhalten und der unvollständige Zustand ausdrücklich gemeldet

#### Scenario: Ausstehendes Video später erneut prüfen
- **WHEN** ein erneuter Import startet und Video-IDs wegen fehlender Laufzeiten ausstehen
- **THEN** werden diese IDs erneut geprüft, auch wenn sie älter als der inkrementelle Grenzzeitpunkt sind oder keine neuen Uploads vorliegen

#### Scenario: Nachträglich verfügbare Laufzeit
- **WHEN** für ein ausstehendes öffentliches Video eine gültige Laufzeit verfügbar wird
- **THEN** wird das Video gespeichert, aus den ausstehenden IDs entfernt und wie ein neues Video bei der Playlist-Zuordnung berücksichtigt

### Requirement: Öffentliche Playlists und Zugehörigkeiten speichern
Der Import SHALL öffentliche Playlists des Kanals mit ihren öffentlich sichtbaren Einträgen in `src/data/fetch/youtube-playlists.json` als versionierbare Metadaten speichern.

#### Scenario: Erster Playlistimport
- **WHEN** für den Kanal noch kein vollständiger Playlist-Datensatz vorhanden ist
- **THEN** werden die verfügbaren Playlist-Seiten und Einträge abgerufen und für jede Playlist mindestens ID, Titel, Beschreibung, URL und geordnete Videozugehörigkeiten gespeichert

#### Scenario: Reihenfolge und mehrfache Einträge
- **WHEN** ein Video mehrfach oder an einer bestimmten Position in einer Playlist erscheint
- **THEN** bleiben die öffentlich sichtbaren Einträge einschließlich ihrer Reihenfolge und Mehrfachzuordnungen erhalten

### Requirement: Inkrementell nach Referenzstrategie aktualisieren
Wiederholte Importe SHALL neue Videos anhand ihrer YouTube-ID ergänzen und Playlists nach der vereinbarten Strategie der Referenzimplementierung prüfen.

#### Scenario: Wiederholter Import ohne neue Videos
- **WHEN** keine neuen Videos gefunden werden und ein vollständiger Playlist-Datensatz desselben Kanals vorliegt
- **THEN** werden keine Videoeinträge dupliziert und der Playlist-Abruf wird übersprungen

#### Scenario: Neue Videos
- **WHEN** neue Video-IDs gefunden werden und ein vollständiger Playlist-Datensatz desselben Kanals vorliegt
- **THEN** werden Details nur für unbekannte Videos geladen und mögliche Playlists geprüft, bis alle neuen IDs gefunden wurden oder die verfügbaren Playlists durchsucht sind

#### Scenario: Playlist-Kandidaten ohne neue Videos
- **WHEN** bei der gezielten Suche ein geprüfter Playlist-Kandidat keine neue Video-ID enthält
- **THEN** wird die Suche fortgesetzt, bis alle neuen IDs gefunden wurden oder keine weiteren Kandidaten verfügbar sind

#### Scenario: Bekannte Einschränkungen
- **WHEN** Titel oder Beschreibungen älterer Videos beziehungsweise Playlists ohne neu importierte Videos geändert werden
- **THEN** garantiert der inkrementelle Lauf keine Aktualisierung dieser Änderungen

### Requirement: Abruffehler und unvollständige Läufe erkennbar halten
Der Import MUST Fehler und unvollständige Abrufe melden und MUST NOT einen fehlgeschlagenen Lauf als vollständigen Erfolg ausgeben.

#### Scenario: Unterbrechung oder Fehler beim Import
- **WHEN** eine benötigte Seite oder Playlist nicht verarbeitet werden kann
- **THEN** endet der Lauf mit einem Fehler und vorhandene beziehungsweise bereits gespeicherte Teildaten bleiben für einen erneuten Abruf nutzbar

#### Scenario: Build und bestehende Datensätze
- **WHEN** der Website-Build oder ein bestehender RSS-Import ausgeführt wird
- **THEN** wird kein YouTube-Abruf gestartet und die bestehenden Podcast-Datensätze behalten ihr bisheriges Verhalten
