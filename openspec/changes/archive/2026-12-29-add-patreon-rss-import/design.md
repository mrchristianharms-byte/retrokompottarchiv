# Design

## Context

`rss-import.mjs` bündelt HTTP-Abruf, RSS-Parsing, Normalisierung und atomare JSON-Speicherung. Der bisherige Retrokompott-Importer konfiguriert die Quelle und seine Kapitel-Erkennung. Ohne Authentifizierung antwortete Patreon mit HTTP 404. Der authentifizierte Abruf lieferte HTTP 200 und 140 RSS-Einträge. Bei Folge 288 erkannte die bestehende Freitext-Extraktion 25 Kapitelmarken.

## Goals / Non-Goals

- Einen zweiten, separat startbaren Import ohne zusätzliche RSS-Bibliothek einrichten.
- Zugangsdaten und die Ausgabe des authentifizierten Feeds lokal halten.
- Kein automatischer Abruf beim Astro-Build und keine Veröffentlichung der Patreon-Daten.

## Decisions

- **Adapter statt zweitem Importkern:** Ein Patreon-Einstiegspunkt in `src/importers/` übergibt `PATREON_RSS_URL` und den separaten Dateipfad an `importRssFeed`. Das bestehende Episodenformat sowie Datums-, GUID- und HTTP-Logik werden wiederverwendet.
- **Lokale Konfiguration statt fest codierter URL:** Node lädt die Projektdatei `.env` mit seinen eingebauten Optionen. `PATREON_RSS_URL` hat Vorrang; die bereits lokal verwendete Variable `PATREON_URL` wird alternativ unterstützt. Git ignoriert `.env`-Dateien auf allen Ebenen und soll auch die Patreon-Ausgabedatei ignorieren. Die Dokumentation nennt nur Variablennamen und einen Platzhalter; einen erneuerten privaten Link trägt der Betreiber lokal ein.
- **Fehler ohne geheime URL:** Der allgemeine Importer gibt bei HTTP-Fehlern den Status, aber nicht die vollständige Anfrage-URL aus. Der Patreon-Einstiegspunkt protokolliert auch bei Netzwerk- und Parsefehlern keine Rohfehler, die Zugangsdaten oder Feed-Inhalte enthalten könnten, und folgt keinen Weiterleitungen.
- **Keine Links mit `auth` exportieren:** Patreon-spezifische Aufbereitung entfernt solche Links unmittelbar nach dem RSS-Parsing und vor der Datenkonvertierung vollständig, auch aus Beschreibungs- und Kapiteltexten. Bei betroffenen Audio-Links entfällt `audioUrl`; die Episode selbst bleibt erhalten. Ein eigener Test prüft sowohl die konvertierten Daten als auch die gespeicherte JSON-Datei. Die gemeinsame Validierung muss dieses Patreon-Ergebnis beim erneuten Einlesen akzeptieren, ohne die Pflichtfelder des bestehenden Retrokompott-Imports zu lockern.
- **Bestehende Kapitel-Erkennung wiederverwenden:** Der authentifizierte Feed lieferte für Folge 288 25 erkannte Freitextmarken. Die inhaltliche Richtigkeit muss anhand der Originalfolge unabhängig geprüft werden: repräsentative Titel und Positionen mit der gespeicherten JSON-Ausgabe vergleichen, nicht nur die Anzahl oder das Ergebnis derselben Extraktionsfunktion. Der explizit gestartete Live-Test benötigt den lokalen Zugang; private Feed-Daten und Erwartungen bleiben lokal und werden nicht eingecheckt oder protokolliert. Für strukturierte Kapitel-Tags wird ohne nachgewiesenen Bedarf kein weiterer Parser eingeführt.

## Risks / Trade-offs

- [Authentifizierte Daten können private Links oder Inhalte enthalten] → Ausgabe lokal halten, nicht in Astro einbinden und nur synthetische Testdaten einchecken.
- [Patreon lieferte beim Live-Test kein `Last-Modified` und antwortete trotz `If-Modified-Since` mit `200` und vollständigem Feed] → Den bedingten Abruf beibehalten, aber bei `200` weiterhin nach Datum und GUID filtern. `304` mit synthetischen Antworten testen; nicht als erwartetes Live-Ergebnis voraussetzen.
