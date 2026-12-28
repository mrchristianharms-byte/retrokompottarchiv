# Spec Delta

## Purpose

Stellt Episoden des Retrokompott-Podcasts als lokale, versionierte Datenbasis für die Website bereit.

## ADDED Requirements

### Requirement: RSS-Import per npm starten
`npm run import:rss` SHALL den Feed unter `https://www.medienpublikation.de/retrocompod/podcastgen/feed.xml` abrufen und die Episoden in `src/data/retrokompott-rss-feed.json` speichern. Der Website-Build SHALL den Import nicht auslösen.

#### Scenario: Erster Import
- **WHEN** noch keine Episoden gespeichert sind und der Feed erfolgreich gelesen wird
- **THEN** enthält die JSON-Datei alle verfügbaren Episoden aus dem Feed, jeweils einmal pro GUID

#### Scenario: Website ohne Feed-Zugriff bauen
- **WHEN** `npm run build` ausgeführt wird
- **THEN** wird kein RSS-Import gestartet

### Requirement: Vorhandene Episoden inkrementell ergänzen
Der Import SHALL nur bisher unbekannte GUIDs mit einem Veröffentlichungsdatum ab dem jüngsten gespeicherten Datum ergänzen. Bereits gespeicherte Episoden SHALL unverändert bleiben.

#### Scenario: Wiederholter Import
- **WHEN** der Feed bekannte GUIDs sowie unbekannte GUIDs mit älterem, gleichem und neuerem Datum enthält
- **THEN** werden nur die unbekannten GUIDs mit gleichem oder neuerem Datum jeweils einmal ergänzt

#### Scenario: Keine neuen Episoden
- **WHEN** keine Episode die Importkriterien erfüllt
- **THEN** bleibt die JSON-Datei unverändert

### Requirement: Unveränderten Feed nicht erneut verarbeiten
Bei vorhandener Datendatei SHALL der Abruf deren Änderungszeitpunkt als `If-Modified-Since` senden. Ohne Datei SHALL der Abruf keinen solchen Header senden.

#### Scenario: Server bestätigt unveränderten Feed
- **WHEN** der Server `304 Not Modified` antwortet
- **THEN** endet der Import erfolgreich ohne Feed-Verarbeitung oder Änderungen an der Datendatei

#### Scenario: Server liefert den Feed
- **WHEN** der Server `200 OK` mit dem Feed antwortet
- **THEN** gelten die normalen Regeln zum inkrementellen Ergänzen

### Requirement: Strukturierte Episoden und Kapitel speichern
Jede Episode SHALL GUID, Titel, Veröffentlichungsdatum, Beschreibung, Audio-URL und `chapters` enthalten. Die Kapitel SHALL erkannte Zeitmarken aus den Beschreibungsfeldern als chronologisch geordnete Objekte mit `startSeconds` und `title` enthalten.

#### Scenario: Folge mit Kapitelmarken
- **WHEN** eine importierte Folge eine erkennbare Kapitelmarke mit Titel bei `00:01:33` in `description` oder `itunes:summary` enthält
- **THEN** wird ein Kapitel mit `startSeconds: 93` und dem zugehörigen Titel gespeichert

#### Scenario: Kapitelmarken nach 24 Stunden in Folge 100
- **WHEN** das RSS-Fixture für Folge 100 mit `itunes:duration` von `28:49:46` und Kapitelmarken bei `28:32:38` und `28:46:28` in `itunes:summary` importiert wird
- **THEN** werden die Kapitel mit `startSeconds` von `102758` und `103588` sowie den jeweils zugehörigen Titeln in dieser Reihenfolge gespeichert

#### Scenario: Folge ohne erkennbare Kapitelmarken
- **WHEN** die Beschreibungsfelder keine Kapitelmarken oder nur beiläufige Uhrzeiten enthalten
- **THEN** wird `chapters` als leeres Array gespeichert

### Requirement: Importfehler melden und Daten erhalten
Bei einem Abruf-, Parse-, Validierungs- oder Schreibfehler SHALL der Befehl mit einer verständlichen Fehlermeldung und einem Exitcode ungleich null enden. Eine vorhandene Datendatei SHALL dadurch nicht beschädigt oder überschrieben werden.

#### Scenario: Ungültiger Feed oder ungültige lokale Daten
- **WHEN** der Feed nicht verarbeitet werden kann oder die vorhandene JSON-Datei ungültig ist
- **THEN** schlägt der Import fehl und die vorhandene Datei bleibt unverändert
