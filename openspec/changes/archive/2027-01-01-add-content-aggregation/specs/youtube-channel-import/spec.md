# Spec Delta

## MODIFIED Requirements

### Requirement: Öffentliche Videometadaten speichern
Der Import SHALL öffentlich verfügbare Kanalvideos in `src/data/youtube-videos.json` als versionierbare Metadaten speichern. Neu gespeicherte Videos SHALL eine gültige Laufzeit in Sekunden besitzen.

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
