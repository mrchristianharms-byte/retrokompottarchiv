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
Die Statistik SHALL Retrokompott-RSS, YouTube, alle Patreon-Posts und die öffentlichen Kataloge für Beiträge und Ranglisten verwenden. Das private Gesamtaggregat und private lokale Entscheidungen MUST NOT in ihre Berechnung oder Veröffentlichung einfließen.

#### Scenario: Private Daten vorhanden
- **WHEN** das private Gesamtaggregat oder private lokale Entscheidungen vorhanden sind
- **THEN** bleiben sie für Berechnung und Ausgabe der Statistik unberücksichtigt

#### Scenario: Patreon-Bestand vorhanden
- **WHEN** der Patreon-Bestand öffentliche und nur für Mitglieder lesbare Posts enthält
- **THEN** fließen alle Posts unabhängig von ihrem Zugangsstatus in die Kennzahlen ein, ohne Postinhalte auszugeben

#### Scenario: Patreon als Kapitelquelle
- **WHEN** ein Beitrag keine RSS-Version mit Kapiteln, aber eine Patreon-Version mit Kapiteln besitzt
- **THEN** werden die Patreon-Kapitel für die Rubrikauswertung verwendet

#### Scenario: Ausgabe begrenzen
- **WHEN** die Statistik veröffentlicht wird
- **THEN** enthält sie ausschließlich benötigte Kennzahlen, öffentliche Kategorie- und Rubriknamen sowie den Datenstand, aber keine Beitrags- oder Kapitellisten

### Requirement: Archivumfang anzeigen
Die Statistik SHALL die Anzahl eindeutiger Beiträge, berücksichtigter YouTube-Videos (Versionen), eindeutiger Podcast-Beiträge mit öffentlicher RSS-Version und Patreon-Posts getrennt und eindeutig beschriftet anzeigen. Drei Pfeile SHALL die Quellen visuell mit der hervorgehobenen Beitragszahl verbinden.

#### Scenario: Patreon-Posts und andere Versionen
- **WHEN** ein Patreon-Post denselben Inhalt wie eine RSS- oder YouTube-Version betrifft
- **THEN** zählt er einmal in der Patreon-Postzahl und der zusammengeführte Inhalt einmal in der Beitragszahl

#### Scenario: Mehrere Versionen eines Beitrags
- **WHEN** Veröffentlichungen anhand der bestehenden Aggregationsregeln demselben Beitrag zugeordnet werden
- **THEN** zählt der Beitrag einmal und jede berücksichtigte YouTube-Version separat

#### Scenario: Podcast-Beitrag mit mehreren Versionen
- **WHEN** ein Beitrag mindestens eine RSS-Version besitzt
- **THEN** zählt er genau einmal als Podcast-Beitrag, auch wenn weitere RSS- oder YouTube-Versionen vorliegen

#### Scenario: Beitrag nur auf YouTube
- **WHEN** ein Beitrag keine RSS-Version besitzt
- **THEN** zählt er nicht als Podcast-Beitrag

#### Scenario: Kurze und ungeklärte Videos
- **WHEN** ein öffentliches YouTube-Video höchstens 300 Sekunden lang ist oder seine Laufzeit unbekannt ist
- **THEN** wird es bei höchstens 300 Sekunden ausgeschlossen; bei unbekannter Laufzeit bleibt es entsprechend der bestehenden Aggregationsregel enthalten

### Requirement: Weitere Kennzahlen zum Archiv anzeigen
Die hervorgehobene Beitragsbox SHALL die Anzahl genutzter Kategorien, kategorisierter Beiträge und Beiträge mit Kapiteln sowie bekannte Video- und Podcastlaufzeiten getrennt in Tagen und verbleibenden Stunden anzeigen. Zehntelstunden SHALL erhalten bleiben.

#### Scenario: Bekannte und unbekannte Laufzeiten
- **WHEN** YouTube-Videos und RSS-Versionen bekannte und unbekannte Laufzeiten besitzen
- **THEN** werden nur bekannte Laufzeiten berücksichtigt und die Einschränkung wird angezeigt

#### Scenario: Videostunden
- **WHEN** ein Beitrag mehrere berücksichtigte YouTube-Videos besitzt
- **THEN** werden deren bekannte Laufzeiten einzeln zu den Videostunden addiert, auch wenn sie demselben Beitrag zugeordnet sind

#### Scenario: Podcaststunden
- **WHEN** ein Beitrag mehrere RSS-Versionen besitzt
- **THEN** wird nur die längste bekannte RSS-Vollversion zu den Podcaststunden addiert; YouTube- und Patreon-Laufzeiten ersetzen keine unbekannte RSS-Laufzeit

#### Scenario: Katalogeinträge ohne Treffer
- **WHEN** eine Kategorie keinem Beitrag zugeordnet ist
- **THEN** zählt sie nicht zu den genutzten Kategorien

### Requirement: Häufigste Kategorien anzeigen
Die Statistik SHALL bis zu zehn Kategorien mit ihrer Anzahl eindeutiger Beiträge nach Häufigkeit absteigend anzeigen.

#### Scenario: Beitrag mit mehreren Kategorien
- **WHEN** ein Beitrag mehreren Kategorien zugeordnet ist
- **THEN** zählt er einmal in jeder zugeordneten Kategorie und die Übersicht erläutert mögliche Mehrfachzuordnungen

### Requirement: Häufigste Rubriken anzeigen
Die Statistik SHALL bis zu zehn übergeordnete Rubriken mit ihrer Anzahl zugeordneter Kapitelvorkommen nach Häufigkeit absteigend anzeigen.

#### Scenario: Wiederholte Rubrik in einem Beitrag
- **WHEN** mehrere geeignete Kapitel eines Beitrags derselben Rubrik zugeordnet sind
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
