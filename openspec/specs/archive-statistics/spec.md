# archive-statistics Specification

## Purpose

Die öffentliche Statistikübersicht vermittelt einen ersten Einstieg in Umfang und Schwerpunkte des Retrokompott-Archivs, ohne private Daten zu veröffentlichen.

## Requirements

### Requirement: Statistikseite erreichbar machen
Das Archiv SHALL unter `/statistiken` eine deutschsprachige, statisch erzeugte Statistikübersicht bereitstellen. Die Startseite SHALL darauf verlinken und den konfigurierten Basispfad berücksichtigen.

#### Scenario: Einstieg über die Startseite
- **WHEN** ein Besucher dem Statistiklink auf der Startseite folgt
- **THEN** erreicht er die Statistikübersicht auch bei Bereitstellung unter einem Unterpfad

#### Scenario: Ohne clientseitiges JavaScript
- **WHEN** ein Besucher die Statistikseite ohne JavaScript öffnet
- **THEN** sind alle Kennzahlen und Ranglisten lesbar und die Seite benötigt kein clientseitiges JavaScript

### Requirement: Datenquellen abgrenzen
Die Statistik SHALL öffentliche Retrokompott-RSS- und YouTube-Daten sowie öffentliche Kataloge für Beiträge und Ranglisten verwenden. Sie SHALL den Patreon-Bestand ausschließlich für die separate Anzahl der Posts verwenden. Das private Gesamtaggregat und private lokale Entscheidungen MUST NOT in ihre Berechnung oder Veröffentlichung einfließen.

#### Scenario: Private Daten vorhanden
- **WHEN** das private Gesamtaggregat oder private lokale Entscheidungen vorhanden sind
- **THEN** bleiben sie für Berechnung und Ausgabe der Statistik unberücksichtigt

#### Scenario: Patreon-Bestand vorhanden
- **WHEN** der Patreon-Bestand öffentliche und nur für Mitglieder lesbare Posts enthält
- **THEN** zählt die separate Patreon-Postzahl alle Posts unabhängig von ihrem Zugangsstatus, ohne Postinhalte auszugeben oder die übrigen Kennzahlen und Ranglisten zu verändern

#### Scenario: Keine öffentliche Kapitelquelle
- **WHEN** ein öffentlicher Beitrag keine RSS-Version mit Kapiteln hat
- **THEN** werden für ihn keine Patreon-Kapitel als Fallback verwendet

#### Scenario: Ausgabe begrenzen
- **WHEN** die Statistik veröffentlicht wird
- **THEN** enthält sie ausschließlich benötigte Kennzahlen, öffentliche Kategorie- und Rubriknamen sowie den Datenstand, aber keine Beitrags- oder Kapitellisten

### Requirement: Archivumfang anzeigen
Die Statistik SHALL die Anzahl eindeutiger öffentlicher Beiträge, berücksichtigter öffentlicher YouTube-Videos (Versionen), eindeutiger Podcast-Beiträge mit öffentlicher RSS-Version und Patreon-Posts getrennt und eindeutig beschriftet anzeigen.

#### Scenario: Patreon-Posts und andere Versionen
- **WHEN** ein Patreon-Post denselben Inhalt wie eine RSS- oder YouTube-Version betrifft
- **THEN** zählt er einmal in der separaten Patreon-Postzahl und wird nicht zu den übrigen Kennzahlen addiert

#### Scenario: Mehrere Versionen eines Beitrags
- **WHEN** öffentliche Veröffentlichungen anhand der bestehenden Aggregationsregeln demselben Beitrag zugeordnet werden
- **THEN** zählt der Beitrag einmal und jede berücksichtigte YouTube-Version separat

#### Scenario: Podcast-Beitrag mit mehreren Versionen
- **WHEN** ein öffentlicher Beitrag mindestens eine RSS-Version besitzt
- **THEN** zählt er genau einmal als Podcast-Beitrag, auch wenn weitere RSS- oder YouTube-Versionen vorliegen

#### Scenario: Beitrag nur auf YouTube
- **WHEN** ein öffentlicher Beitrag keine RSS-Version besitzt
- **THEN** zählt er nicht als Podcast-Beitrag

#### Scenario: Kurze und ungeklärte Videos
- **WHEN** ein öffentliches YouTube-Video höchstens 300 Sekunden lang ist oder seine Laufzeit unbekannt ist
- **THEN** wird es bei höchstens 300 Sekunden ausgeschlossen; bei unbekannter Laufzeit bleibt es entsprechend der bestehenden Aggregationsregel enthalten

### Requirement: Häufigste Kategorien anzeigen
Die Statistik SHALL bis zu zehn Kategorien mit ihrer Anzahl eindeutiger öffentlicher Beiträge nach Häufigkeit absteigend anzeigen.

#### Scenario: Beitrag mit mehreren Kategorien
- **WHEN** ein öffentlicher Beitrag mehreren Kategorien zugeordnet ist
- **THEN** zählt er einmal in jeder zugeordneten Kategorie und die Übersicht erläutert mögliche Mehrfachzuordnungen

### Requirement: Häufigste Rubriken anzeigen
Die Statistik SHALL bis zu zehn übergeordnete Rubriken mit ihrer Anzahl zugeordneter Kapitelvorkommen nach Häufigkeit absteigend anzeigen.

#### Scenario: Wiederholte Rubrik in einem Beitrag
- **WHEN** mehrere geeignete Kapitel eines öffentlichen Beitrags derselben Rubrik zugeordnet sind
- **THEN** zählt jedes Kapitelvorkommen einzeln

#### Scenario: Kapitel mit mehreren Rubriken
- **WHEN** ein Kapitel mehreren Rubriken zugeordnet ist
- **THEN** zählt es in jeder zugeordneten Rubrik und die Übersicht erläutert mögliche Mehrfachzuordnungen

### Requirement: Ranglisten nachvollziehbar darstellen
Die Ranglisten SHALL nur vorhandene Kategorien beziehungsweise Rubriken mit mindestens einem Treffer enthalten und bei Gleichstand stabil nach Namen sortiert sein.

#### Scenario: Weniger als zehn Treffer
- **WHEN** weniger als zehn Rubriken oder Kategorien mindestens ein Vorkommen haben
- **THEN** zeigt die jeweilige Liste nur die vorhandenen Einträge ohne erfundene Platzhalter

#### Scenario: Keine zugeordneten Einträge
- **WHEN** keine Rubrik oder Kategorie Treffer hat
- **THEN** weist die entsprechende Liste ausdrücklich auf fehlende Zuordnungen hin

### Requirement: Datenstand und Fehler kenntlich machen
Die Übersicht SHALL ihren Erstellungszeitpunkt als Datenstand ausweisen. Fehlende, ungültige oder unvollständige erforderliche Eingaben einschließlich des Patreon-Bestands MUST den Build mit einer aussagekräftigen Fehlermeldung abbrechen, statt Zahlen zu erfinden.

#### Scenario: Unvollständige YouTube-Daten
- **WHEN** die erforderlichen YouTube-Daten als unvollständig markiert sind
- **THEN** scheitert die Erstellung mit einem Hinweis auf den betroffenen Eingang

#### Scenario: Gültiger leerer Datenbestand
- **WHEN** alle erforderlichen Eingaben gültig und vollständig, aber leer sind
- **THEN** zeigt die Übersicht echte Nullwerte und entsprechende Hinweise zu leeren Ranglisten

### Requirement: CSS-Budget einhalten
Das auf der Statistikseite geladene CSS SHALL insgesamt höchstens 10.000 Bytes gzip umfassen.

#### Scenario: Produktionsbuild prüfen
- **WHEN** das im Produktionsbuild für die Statistikseite ausgelieferte CSS einschließlich Inline-CSS geprüft wird
- **THEN** beträgt die Summe der gzip-Größen der jeweiligen CSS-Assets und Inline-CSS-Blöcke höchstens 10.000 Bytes
