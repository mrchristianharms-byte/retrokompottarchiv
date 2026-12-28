# Proposal

## Why

Die Website soll später auf eine versionierte Datenbasis zugreifen können, ohne den Podcast-Feed beim Build oder im Browser abzurufen. Der RSS-Import ist die erste Quelle für dieses Archiv.

## What Changes

- `npm run import:rss` ruft den Retrokompott-RSS-Feed ab und speichert strukturierte Episoden in `src/data/retrokompott-rss-feed.json`.
- Der erste Lauf übernimmt alle verfügbaren Folgen. Weitere Läufe ergänzen nur unbekannte GUIDs ab dem jüngsten gespeicherten Veröffentlichungsdatum.
- Erkannte Zeitmarken aus den Feed-Beschreibungsfeldern werden als Kapitel mit Startzeit in Sekunden und Titel gespeichert.

## Capabilities

### New Capabilities

- `podcast-rss-import`: Inkrementeller RSS-Import mit versionierter JSON-Ausgabe und strukturierten Kapitelmarken.

### Modified Capabilities

Keine.

## Impact

- Ein neuer Importbereich unter `src/importers/`, eine RSS-Parser-Bibliothek als Entwicklungsabhängigkeit und ein npm-Skript.
- Keine Änderung an Astro-Seiten oder am Website-Build. Weitere Importer, ein Podcast-Player und Audio-Downloads sind nicht Teil dieses Changes.
