# Design

## Context

Das Projekt ist eine statische Astro-Website mit npm-Skripten, aber ohne Importer oder versionierten Datensatz. Bei der Feed-Prüfung standen GUID, Veröffentlichungsdatum und Audio-Verweis für alle 727 gefundenen Episoden zur Verfügung. Zeitähnliche Werte kamen überwiegend in `itunes:summary` vor, nicht in `description`.

## Goals / Non-Goals

- Einen manuell gestarteten RSS-Importer schaffen, dessen Ergebnis sich im Repo prüfen und versionieren lässt.
- Ein normalisiertes Episodenformat für die spätere Verwendung durch die Website definieren.
- Kein automatischer Import, keine Player-Integration und kein Framework für hypothetische weitere Quellen.

## Decisions

- **Separater Node-Importer:** `npm run import:rss` startet ein Modul in `src/importers/`. Node `fetch` übernimmt den HTTP-Abruf mit Zeitlimit und Statusprüfung. `rss-parser` verarbeitet das XML als Entwicklungsabhängigkeit; die relevanten iTunes-Felder werden explizit eingelesen. Anders als bei einem eigenen XML-Parser bleiben Feed-Parsing und Kapitel-Erkennung getrennt.
- **Gemeinsamer RSS-Import:** `rss-import.mjs` bündelt Abruf, Parsing, Normalisierung und Speicherung. `retrokompott-rss.mjs` übergibt Feed-URL, Zieldatei und seine feedspezifische Kapitel-Erkennung.
- **Versionierte JSON-Datei:** `src/data/retrokompott-rss-feed.json` enthält ein Array normalisierter Objekte mit `guid`, `title`, `publishedAt` (ISO-8601 in UTC), `description`, `audioUrl` und `chapters`. Importer und Datenablage bleiben getrennt; weder der Feed noch seine Audio-Dateien werden beim Build abgerufen.
- **Datumsgrenze aus dem Bestand:** Das Maximum von `publishedAt` bildet die inklusive Untergrenze. Die GUID wird als undurchsichtige ID behandelt und gegen Bestand sowie die bereits für diesen Lauf angenommenen Folgen geprüft. Neue Datensätze werden in stabiler Reihenfolge (nach Datum und GUID) angehängt, statt den Bestand neu zu sortieren oder einen separaten Fortschrittsmarker zu pflegen.
- **Bedingter HTTP-Abruf:** Den Dateiänderungszeitpunkt (`mtime`) als HTTP-Datum in `If-Modified-Since` verwenden. `304 Not Modified` beendet den Import ohne Schreiben. Bei `200 OK` wird der vollständige Feed weiterhin nach Veröffentlichungsdatum und GUID gefiltert.
- **Kapitel aus Beschreibungstext:** `description` und `itunes:summary` für die Kapitel-Erkennung auswerten. Markengrenzen anhand tatsächlich vorkommender Feed-Formate erkennen, auch bei kompakten Listen ohne Zeilenumbrüche. Nur valide Marken mit zugehörigem Titel übernehmen; gleiche Zeit und gleicher Titel werden zusammengeführt. `startSeconds` enthält eine nichtnegative ganze Sekundenzahl. Die Beschreibung bleibt ein eigenes Datenfeld.
- **Atomare Speicherung:** Fehlt die lokale Datei, beginnt der Import mit leerem Bestand. Ungültige oder unlesbare vorhandene Daten sind ein Fehler, kein leeres Archiv. Bei Änderungen JSON erst vollständig in eine temporäre Datei im selben Verzeichnis schreiben und dann umbenennen; ohne neue Einträge wird nicht geschrieben.

## Risks / Trade-offs

- [Zeitangaben in Fließtext] → Repräsentative synthetische Fixtures testen Listen mit und ohne Zeilenumbrüche sowie beiläufige Uhrzeiten; keine kompletten Feed-Texte als Testdaten kopieren.
- [Zeitmarken über 24 Stunden] → Kapitelpositionen als verstrichene Zeit ohne Tagesumbruch umrechnen. Ein minimales lokales RSS-Fixture nach Folge 100 übernimmt die echte `itunes:duration` (`28:49:46`, 103786 Sekunden) und Kapitelzeiten aus `itunes:summary`, aber verwendet synthetische Kapiteltexte. Der Test prüft die Dauer als vom RSS-Parser gelesenen Feldwert; das JSON-Schema wird nicht um ein Dauerfeld erweitert.
- [Verspätete Episoden] → Unbekannte GUIDs mit älterem Datum werden absichtlich nicht nachgetragen. Derselbe Zeitpunkt bleibt zulässig, um zeitgleiche Veröffentlichungen nicht zu verlieren.
- [Fehlerhafte Quelldaten] → Fehler melden, statt einen partiellen Import zu speichern, der die Untergrenze vorzeitig verschieben könnte.
