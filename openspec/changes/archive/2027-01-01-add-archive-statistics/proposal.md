# Proposal

## Why

Das Archiv bietet bisher keinen Überblick über seinen Umfang oder seine inhaltlichen Schwerpunkte. Eine kompakte Statistikseite soll einen ersten Einstieg ermöglichen, ohne private Patreon-Daten zu veröffentlichen.

## What Changes

- Eine statisch erzeugte Statistikübersicht unter `/statistiken` zeigt die Anzahl eindeutiger Beiträge, berücksichtigter YouTube-Versionen und eindeutiger Podcast-Beiträge sowie die jeweils zehn häufigsten Kategorien und Rubriken.
- Die Statistik wird ausschließlich aus öffentlichen RSS- und YouTube-Daten berechnet; das private Gesamtaggregat bleibt lokal.
- Die Startseite verlinkt auf die Statistik. Die Seite funktioniert ohne clientseitiges JavaScript und hält ein CSS-Budget von höchstens 10 kB gzip ein.
- Zähleinheiten, Mehrfachzuordnungen und der Datenstand werden verständlich ausgewiesen. Fehlende oder ungültige Daten führen nicht zu vorgetäuschten Nullwerten.

## Capabilities

### New Capabilities

- `archive-statistics`: Öffentliche, statisch erzeugte Archivübersicht mit Kennzahlen, Ranglisten und Einstieg über die Startseite.

### Modified Capabilities

Keine.

## Impact

- Astro-Seiten, öffentliche Aggregationsverarbeitung, Tests und README.
- Bestehende Aggregations- und Rubrikregeln werden wiederverwendet; private Daten, lokale Entscheidungen und vorhandene lokale Ausgaben dürfen nicht unbemerkt in die öffentliche Statistik einfließen.
- GitHub-Pages-Basispfad und CSS-Budget müssen beim Build berücksichtigt werden; keine neue Laufzeitabhängigkeit ist vorgesehen.
