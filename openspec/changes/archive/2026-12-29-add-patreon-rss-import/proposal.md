# Proposal

## Why

Patreon soll neben dem bestehenden Retrokompott-Feed als zweite Datenquelle nutzbar sein, ohne die private RSS-Zugangs-URL offenzulegen.

## What Changes

- `npm run import:patreon` liest die authentifizierte Feed-URL aus einer lokalen, von Git ignorierten `.env`-Datei.
- Der Befehl nutzt den vorhandenen inkrementellen RSS-Import und schreibt in `src/data/retrokompott-patreon-public.json`.
- Links mit einem `auth`-Abfrageparameter werden nicht in die JSON-Ausgabe übernommen.
- Private Feed-Links, Zugangsdaten und nicht zur Veröffentlichung freigegebene Inhalte bleiben außerhalb von Git und Website-Build.

## Capabilities

### New Capabilities

- `patreon-rss-import`: Inkrementeller Import aus einem authentifizierten Patreon-RSS-Feed in einen getrennten, lokalen Datensatz.

### Modified Capabilities

Keine.

## Impact

- Neuer Patreon-Einstiegspunkt, npm-Skript, lokale Konfiguration und Tests.
- Keine neue RSS-Bibliothek, keine Änderung am bestehenden Importbefehl und keine Veröffentlichung der Patreon-Daten.
