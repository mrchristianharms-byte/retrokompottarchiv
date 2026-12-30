# Proposal

## Why

Die öffentlichen YouTube-Videos und Playlists des Retrokompott-Kanals sollen zusammen mit den Podcast-Daten als vollständige Metadaten im Archiv verfügbar sein. Wiederholte Abrufe sollen vorhandene Daten inkrementell ergänzen, statt den gesamten Kanal jedes Mal neu zu laden.

## What Changes

- Ein npm-Ziel importiert öffentliche Video- und Playlist-Metadaten des in `YOUTUBE_KANAL` konfigurierten Kanals nach `src/data/`.
- Der Abruf unterstützt die offizielle YouTube Data API mit optionalem Schlüssel und den öffentlichen, anonymen Abruf ohne Schlüssel. Die freigegebene Referenzimplementierung aus `prettyOldPixel/src/shared/` dient als Grundlage.
- Separate, versionierbare JSON-Datensätze erhalten Videometadaten und Playlist-Zuordnungen. Der Erstlauf paginiert die verfügbaren öffentlichen Daten; weitere Läufe folgen der inkrementellen Strategie der Referenz.
- Die bekannten Grenzen bei nachträglich geänderten Videos und Playlists werden dokumentiert. Private Inhalte und das Herunterladen von Videodateien sind nicht Bestandteil.

## Capabilities

### New Capabilities

- `youtube-channel-import`: Öffentliche YouTube-Kanalvideos und Playlists mit oder ohne API-Schlüssel lokal und inkrementell als Metadaten importieren.

### Modified Capabilities

Keine.

## Impact

- Ein neuer Import-Einstiegspunkt und ein npm-Skript ergänzen die bestehenden RSS-Importe; YouTube- und Podcast-Datensätze bleiben getrennt.
- `YOUTUBE_KANAL` und optional `GOOGLE_YT_DATA_API_KEY` werden lokal konfiguriert; Schlüssel dürfen weder versioniert noch ausgegeben werden.
- Tests unter `test/` decken beide Abrufwege, wiederholte Läufe und Fehler ab. Die README beschreibt Einrichtung, Daten und Grenzen.
- Der Import greift auf YouTube beziehungsweise die YouTube Data API zu; der Website-Build startet keinen Abruf.
