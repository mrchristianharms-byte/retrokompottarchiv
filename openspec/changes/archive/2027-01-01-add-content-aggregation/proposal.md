# Proposal

## Why

Beiträge erscheinen in mehreren Quellen und sind über Playlists sowie unterschiedliche Titel verteilt. Ein gemeinsames lokales Archiv soll zusammengehörige Veröffentlichungen und ihre Kategorien auffindbar machen.

## What Changes

- Retrokompott-RSS, Patreon-RSS und YouTube-Metadaten zu Beiträgen mit erhaltenen Quellen und Versionen zusammenführen.
- Konservative Dublettenregeln und überprüfbare Kandidaten vorsehen; Titel, Laufzeit und Veröffentlichungsdatum können zwischen Versionen abweichen.
- Videos mit höchstens fünf Minuten aus der YouTube-Übernahme ausschließen.
- Den YouTube-Importer so erweitern, dass Videos ohne gültige Laufzeit ausstehend bleiben und später erneut geprüft werden.
- Kategorien anhand von Playlists und quellübergreifenden Titelregeln zuordnen und mindestens 90 % der eindeutigen Beiträge kategorisieren.
- Nicht zugeordnete Beiträge und Beiträge neu eingeführter Kategorien zusätzlich in einer lokalen Überarbeitungsdatei bereitstellen; auch neu hinzukommende Beiträge sollen zu mindestens 90 % etablierten Kategorien zugeordnet werden.
- Kategorieeinträge, Anzahlen und Laufzeiten ausweisen; Podcast-Laufzeiten aus den Feeds ergänzen und fehlende Werte kenntlich machen.
- Die Schutzgrenzen für private Patreon-Inhalte und Zugangsdaten beibehalten.

## Capabilities

### New Capabilities

- `content-aggregation`: Lokale Aggregation, Dublettenprüfung, kategorisierte Beitragslisten und Laufzeitauswertungen.

### Modified Capabilities

- `youtube-channel-import`: Neue Videodaten nur mit gültiger Laufzeit speichern und ausstehende Videos zuverlässig erneut abrufen.

## Dateien

Alle Pfade liegen unter `src/data/`.

| Datei | Rolle | Git |
|---|---|---|
| `retrokompott-rss-feed.json` | Eingang: öffentlicher Podcast-Feed, ergänzt um `durationSeconds` | versioniert |
| `retrokompott-patreon-public.json` | Eingang: Patreon-Feed, ergänzt um `durationSeconds` | ignoriert |
| `retrokompott-patreon-themen.json` | Eingang: manuelle Patreon-Themensummen (nur Hinweis) | ignoriert |
| `youtube-videos.json` | Eingang: YouTube-Videos; neues Feld `pendingDurationVideoIds` für Videos ohne gültige Laufzeit | versioniert |
| `youtube-playlists.json` | Eingang: YouTube-Playlists | versioniert |
| `retrokompott-kategorien.json` | Pflege: Kategorienkatalog mit Titelmustern, geprüften Playlists und Status `established`/`new`; keine Beitragstitel | versioniert |
| `retrokompott-merge-decisions.json` | Pflege: lokale manuelle Entscheidungen zu Dublettenkandidaten | ignoriert |
| `retrokompott-baseline.json` | Pflege: bestätigter Datenstand (Versionsschlüssel) für die Abdeckung neuer Beiträge | ignoriert |
| `retrokompott-aggregated.json` | Ausgabe: Beiträge, Versionen, Kategorien, Laufzeiten, Abdeckung, Kandidaten | ignoriert |
| `retrokompott-unassigned.json` | Ausgabe: Beiträge ohne Kategorie oder mit neuer Kategorie zur Überarbeitung | ignoriert |
| `*.json.tmp` | temporär beim atomaren Schreiben der obigen Ausgaben und Pflegedateien | ignoriert |

## Impact

- Lokale RSS-, Patreon- und YouTube-Daten sowie deren Import und Auswertung.
- Ein lokal auszuführender Aggregationsbefehl und ein vor Veröffentlichung geschütztes Ergebnis.
- Tests für Zuordnung, Dubletten, Datenschutz, Laufzeiten und die messbare Kategorienabdeckung.
