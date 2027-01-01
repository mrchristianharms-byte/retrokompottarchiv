# Spec Delta

## MODIFIED Requirements

### Requirement: Kapitel veröffentlichungsbezogen erhalten
Der Aggregator SHALL tatsächlich verfügbare Kapitel der importierten Retrokompott-RSS- und Patreon-Apify-Veröffentlichungen mit Titel und Startsekunde an der jeweiligen Version im Aggregat ausgeben. Kapitel aus dem früheren Patreon-RSS-Bestand MUST NOT übernommen werden.

#### Scenario: Beitrag mit mehreren Veröffentlichungen
- **WHEN** ein Beitrag mehrere Versionen enthält und nur eine davon Kapitel besitzt
- **THEN** stehen Titel und Startzeiten ausschließlich bei dieser Version und werden nicht auf andere Versionen übertragen

#### Scenario: Mehrere Kapitel mit gleichem Titel
- **WHEN** eine Veröffentlichung mehrere Kapitel mit gleichem Titel und unterschiedlichen Startzeiten enthält
- **THEN** bleiben alle diese Kapitel als einzelne Abschnitte erhalten

#### Scenario: Keine Kapitel vorhanden
- **WHEN** eine Veröffentlichung keine Kapitel enthält
- **THEN** werden für sie keine Kapitel oder Startzeiten erfunden

#### Scenario: Ungültige Kapitelangabe
- **WHEN** ein vorhandenes Kapitel keinen gültigen Titel oder keine nichtnegative ganzzahlige Startsekunde besitzt
- **THEN** meldet der Aggregator den betroffenen Eingang und ersetzt keine bestehenden Ergebnisse durch eine erfolgreiche Ausgabe

#### Scenario: Ehemalige Patreon-RSS-Kapitel
- **WHEN** der alte Patreon-RSS-Bestand Kapitel enthält, der neue Apify-Post aber keine tatsächlichen Kapitel liefert
- **THEN** werden die alten Kapitel nicht übertragen und für die Apify-Version keine Kapitel erfunden

### Requirement: Kapitelquelle pro Beitrag auswählen
Der Aggregator SHALL für die beitragsbezogene Kapitelauswertung höchstens eine Veröffentlichung auswählen und ihre Kennung am Beitrag ausweisen. Retrokompott-RSS mit Kapiteln hat Vorrang vor tatsächlich vorhandenen Kapiteln eines Patreon-Apify-Posts.

#### Scenario: Beide Quellen besitzen Kapitel
- **WHEN** ein Beitrag eine Retrokompott-RSS-Version und eine Patreon-Apify-Version mit jeweils mindestens einem Kapitel enthält
- **THEN** wird die Retrokompott-RSS-Version als Kapitelquelle ausgewählt und nur ihre Kapitel fließen in Rubrik- und Prüfauswertungen ein

#### Scenario: Patreon als Fallback
- **WHEN** keine Retrokompott-RSS-Version des Beitrags Kapitel enthält, aber eine Patreon-Apify-Version tatsächliche Kapitel besitzt
- **THEN** wird die Patreon-Version als Kapitelquelle ausgewählt und ihre eigenen Titel und Startzeiten werden verwendet

#### Scenario: Keine verfügbare Kapitelquelle
- **WHEN** weder Retrokompott-RSS noch Patreon-Apify Kapitel zum Beitrag liefern
- **THEN** wird keine Kapitelquelle ausgewählt und es werden keine Kapitel für den Beitrag erfunden

#### Scenario: Kapitel ohne Rubrik oder nur Musik oder Kurzkapitel
- **WHEN** die bevorzugte Retrokompott-RSS-Version Kapitel enthält, die keine Rubrik treffen oder ausschließlich Musik oder kürzer als zwei Minuten sind
- **THEN** bleibt sie die Kapitelquelle und Patreon wird nicht ersatzweise verwendet

#### Scenario: Quellen bleiben getrennt
- **WHEN** Kapitel einer Version ausgewählt werden
- **THEN** bleiben Kapitel anderer Versionen an ihrer eigenen Quelle erhalten, ihre Zeitmarken werden nicht vermischt und nur die ausgewählte Version wird für die beitragsbezogenen Auswertungen gezählt

#### Scenario: Mehrere geeignete Versionen einer Quelle
- **WHEN** mehrere Versionen derselben bevorzugten Quelle Kapitel enthalten
- **THEN** wird die erste nach der bestehenden Versionsreihenfolge aus Veröffentlichungsdatum und Versionsschlüssel ausgewählt
