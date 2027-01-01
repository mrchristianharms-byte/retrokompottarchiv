# Spec Delta

## MODIFIED Requirements

### Requirement: Lokale Quellen gemeinsam aggregieren
Der Aggregator SHALL die lokalen Retrokompott-RSS-, Patreon-Apify-Post-, YouTube-Video- und YouTube-Playlist-Daten zu einer gemeinsamen Beitragsliste zusammenführen und zu jedem Beitrag seine verfügbaren Quellen und Versionen erhalten.

#### Scenario: Beitrag in mehreren Quellen
- **WHEN** derselbe Beitrag über mehrere Quellen veröffentlicht wurde und sicher zugeordnet werden kann
- **THEN** enthält die Beitragsliste einen gemeinsamen Beitrag mit den jeweiligen Quellen und Versionen

#### Scenario: Fehlende oder ungültige Quelldaten
- **WHEN** eine benötigte lokale Quelldatei fehlt, ungültig oder unvollständig ist
- **THEN** meldet der Aggregator den betroffenen Eingang ausdrücklich und gibt keinen vollständigen erfolgreichen Lauf vor

#### Scenario: Patreon-Post ohne optionale Metadaten
- **WHEN** ein gültiger Patreon-Post keinen Titel oder kein Veröffentlichungsdatum liefert
- **THEN** bleibt er anhand seiner Post-ID nachvollziehbar, fehlende Werte bleiben unbekannt und eine unsichere Zusammenführung wird nicht erzwungen

### Requirement: Private Daten lokal schützen
Das gemeinsame Ergebnis mit Patreon-Inhalten SHALL lokal und von der Versionskontrolle ausgeschlossen bleiben. Private Feed-URLs, Zugangsdaten und authentifizierte Links MUST NOT in Ausgaben, Fehlermeldungen oder exportierten Beiträgen erscheinen.

#### Scenario: Patreon-Beitrag im Archiv
- **WHEN** ein Patreon-Beitrag mit öffentlichen Quellen zusammengeführt wird
- **THEN** bleiben seine Patreon-Inhalte und das aggregierte Ergebnis lokal und werden nicht im Website-Build veröffentlicht

#### Scenario: Authentifizierter Link
- **WHEN** ein Eingang einen Link mit `auth`-Abfrageparameter enthält
- **THEN** wird der Link nicht in das aggregierte Ergebnis übernommen

## ADDED Requirements

### Requirement: Patreon-Zugang pro Version kennzeichnen
Die lokale Aggregation SHALL für jede Patreon-Version deren sicheren öffentlichen Post-Link und den Zugangsstatus aus `isPublic` ausweisen, soweit verfügbar. Nicht öffentliche Inhalte SHALL mit einem Hinweis auf die erforderliche Freischaltung auf Patreon für berechtigte Mitglieder gekennzeichnet werden.

#### Scenario: Inhalt für Mitglieder
- **WHEN** eine Patreon-Version `isPublic: false` enthält
- **THEN** bleibt ihre öffentliche Post-URL, soweit verfügbar, erhalten und die Version trägt den Hinweis „Inhalt auf Patreon nur für berechtigte Mitglieder zugänglich“, unabhängig von `isPaid`

#### Scenario: Öffentlicher Inhalt
- **WHEN** eine Patreon-Version `isPublic: true` enthält
- **THEN** wird sie als auf Patreon öffentlich gekennzeichnet und erhält keinen Hinweis auf eine erforderliche Mitglieder-Freischaltung

#### Scenario: Unbekannter Zugangsstatus
- **WHEN** `isPublic` fehlt oder unbekannt ist
- **THEN** wird der Zugang als unbekannt ausgewiesen und weder öffentlicher Inhalt noch eine erforderliche Freischaltung behauptet

#### Scenario: Weitere Versionen desselben Beitrags
- **WHEN** ein Beitrag neben einem nicht öffentlichen Patreon-Post weitere öffentliche Versionen besitzt
- **THEN** gilt der Freischaltungshinweis nur für die Patreon-Version, nicht pauschal für den gesamten Beitrag

### Requirement: Patreon-Neustart ohne alte Identitäten auswerten
Der Aggregator SHALL Apify-Post-IDs von bisherigen Patreon-RSS-GUIDs unterscheiden und alte Zuordnungsentscheidungen oder Datenstände nicht automatisch auf neue Posts übertragen.

#### Scenario: Gleiche Kennung verschiedener Quellen
- **WHEN** eine Apify-Post-ID und eine frühere Patreon-RSS-GUID denselben Text besitzen
- **THEN** werden sie nicht allein deshalb als dieselbe Version oder als bestätigte Dublettenentscheidung behandelt

#### Scenario: Veraltete Entscheidungen und Datenstand
- **WHEN** bestehende Entscheidungen oder ein bestätigter Datenstand alte Patreon-RSS-Schlüssel enthalten
- **THEN** werden die veralteten Referenzen gemeldet, die Abdeckung neuer Beiträge bis zur ausdrücklichen Neubestätigung nicht als verlässlich ausgegeben und andere lokale Entscheidungen nicht automatisch gelöscht
