# Tasks

## 1. Lokalen Patreon-Importer einrichten

- [x] 1.1 `npm run import:patreon` und den Patreon-Einstiegspunkt mit `PATREON_RSS_URL` aus der `.env` im Projektstamm ergänzen. Die vorhandene Ignore-Regel für `.env` beibehalten, die Patreon-Ausgabe ebenfalls ignorieren, die Einrichtung ohne echte URL dokumentieren und mit `git check-ignore` sowie einem Test für fehlende Konfiguration prüfen.
- [x] 1.2 Den gemeinsamen Importer wiederverwenden und Fehlermeldungen gegen die Ausgabe geheimer URLs absichern. Mit synthetischem RSS unter `test/` Erstimport, getrennte Ausgaben, `If-Modified-Since`, `304`, inkrementellen Import bei `200` und fehlerhafte Antworten ohne Token-Ausgabe prüfen.
- [x] 1.3 Links mit `auth`-Abfrageparametern direkt nach dem RSS-Parsing und vor der JSON-Speicherung vollständig entfernen; betroffene Episoden ohne `audioUrl` erhalten und beim erneuten Einlesen akzeptieren. Die unveränderte Retrokompott-Validierung mit Tests prüfen.
- [x] 1.4 Einen eigenen Test unter `test/` ergänzen, der nach dem Parsing sowohl die konvertierten Episodendaten als auch die gespeicherte JSON-Datei auf das vollständige Fehlen von Links mit `auth`-Parametern prüft. Audio-Links, Beschreibungen und Kapiteltitel sowie den Erhalt unbetroffener Links abdecken.

## 2. Kapitel und Integration prüfen

- [x] 2.1 Die Kapitel-Erkennung anhand der tatsächlichen Patreon-Folge 288 „Happy Computer Part 1“ prüfen, nicht anhand synthetischer Kapiteltexte: Den Import mit einem lokal eingerichteten privaten Link ausführen und die gespeicherten Kapitelmarken inhaltlich mit dem Original abgleichen. Mindestens drei unabhängig ausgewählte Kapitel vor, innerhalb und gegen Ende der Folge auf Titel, Startsekunden und Reihenfolge prüfen; die zuvor erkannten 25 Marken als Ausgangswert berücksichtigen. Keine Zugangsdaten oder privaten Inhalte einchecken oder protokollieren.
- [x] 2.2 Mit `node --test` die bisherigen Importtests und mit `npm run build` prüfen, dass kein Patreon-Abruf oder privater Datensatz in den Website-Build gelangt.
