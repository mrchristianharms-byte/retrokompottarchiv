# chapter-rubrics Specification

## Purpose

Macht gesprochene Kapitel aus lokalen Veröffentlichungen über wiederkehrende Rubriken und gemeinsame Themen innerhalb und zwischen Beiträgen auffindbar.

## Requirements

### Requirement: Kapitel veröffentlichungsbezogen erhalten
Der Aggregator SHALL tatsächlich verfügbare Kapitel der importierten Retrokompott-RSS- und Patreon-Apify-Veröffentlichungen einschließlich Kapitelmarken aus deren HTML-Inhalt mit Titel und Startsekunde an der jeweiligen Version im Aggregat ausgeben. Kapitel aus dem früheren Patreon-RSS-Bestand MUST NOT übernommen werden.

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

### Requirement: Gesprochene Kapitel anhand eigener Regeln zuordnen
Der Aggregator SHALL eine eigenständige Liste von Rubriken mit Titelmustern für inhaltlich gesprochene Kapitel verwenden, die mindestens zwei Minuten lang sind. Er SHALL die Titel jeder Veröffentlichung unabhängig prüfen und dabei Groß- und Kleinschreibung ignorieren.

#### Scenario: Retro Quickie in Einzahl und Mehrzahl
- **WHEN** ein Kapitel mit „Retro Quickie“ oder „Retro Quickies“ beginnt und mindestens zwei Minuten dauert
- **THEN** wird es der Rubrik „Retro Quickie“ zugeordnet

#### Scenario: Mehrere Kapitel derselben Rubrik
- **WHEN** ein Beitrag wie Podcast-Folge 149 mehrere mindestens zwei Minuten lange Retro-Quickie-Kapitel mit verschiedenen Startzeiten enthält
- **THEN** bleiben alle Kapitel einzeln auffindbar und werden jeweils der Rubrik zugeordnet

#### Scenario: Beitragskategorien bleiben unabhängig
- **WHEN** Kapitel einer Veröffentlichung Rubriken erhalten
- **THEN** verändern sie weder die Kategorien ihres Beitrags noch deren Abdeckungsberechnung

#### Scenario: Retro-Talk-Interview
- **WHEN** ein für Rubriken geeignetes Retro-Talk-Kapitel ein Interview bezeichnet
- **THEN** wird es direkt der Rubrik „Interview“ ohne Unterrubrik zugeordnet, nicht der Rubrik „Retro Talk“

### Requirement: Kurze Kapitel von Rubriken ausschließen
Der Aggregator SHALL Kapitel mit einer bekannten Dauer unter 120 Sekunden erhalten, aber weder Rubriken noch Unterrubriken zuordnen. Ihre Dauer SHALL aus den Zeitmarken derselben Veröffentlichung bestimmt werden.

#### Scenario: Kapitel kürzer als zwei Minuten
- **WHEN** ein Kapitel mit einem passenden Rubriktitel 119 Sekunden dauert
- **THEN** bleibt es mit Titel und Startzeit erhalten, erhält keine Rubrik und wird nicht als unzugeordnetes Sprachkapitel gezählt

#### Scenario: Kapitel genau zwei Minuten lang
- **WHEN** ein gesprochenes Kapitel mit passendem Rubriktitel genau 120 Sekunden dauert
- **THEN** wird es nicht aufgrund der Mindestdauer ausgeschlossen und kann seiner Rubrik zugeordnet werden

#### Scenario: Dauer aus der nächsten Marke
- **WHEN** nach einem Kapitel eine spätere Kapitelmarke derselben Version vorliegt
- **THEN** wird die Differenz der Startzeiten als Dauer verwendet, sofern sie nicht der bekannten Laufzeit dieser Version widerspricht

#### Scenario: Letztes Kapitel mit bekannter Versionslaufzeit
- **WHEN** das letzte Kapitel einer Version beginnt und deren gültige Laufzeit bekannt und nicht kürzer als die Startzeit ist
- **THEN** wird die Differenz zwischen Versionslaufzeit und Kapitelstart als Dauer verwendet

#### Scenario: Fehlende oder widersprüchliche Dauer
- **WHEN** ein Kapitelende nicht bestimmbar ist, aufeinanderfolgende Marken denselben Start haben oder Zeitmarken der bekannten Versionslaufzeit widersprechen
- **THEN** wird keine Dauer geraten und das Kapitel ohne Rubrikzuordnung mit Prüfgrund zur manuellen Überarbeitung ausgewiesen, sofern es nicht eindeutig als Musik erkannt wurde

### Requirement: Wiederkehrende Unterrubriken zuordnen
Der Rubrikenkatalog SHALL Unterrubriken mit zugehöriger übergeordneter Rubrik und eigenen Titelmustern abbilden. Die Unterrubrik SHALL ihren Kapitelvorkommen über verschiedene Beiträge hinweg zugeordnet werden können.

#### Scenario: Mehrteiliges Retro-Facts-Hauptthema
- **WHEN** Kapitel verschiedener Beiträge als „Retro Facts“ zum selben geprüften Hauptthema mit unterschiedlichen Teilnummern erkannt werden
- **THEN** werden sie der Rubrik „Retro Facts“ und derselben thematischen Unterrubrik zugeordnet, ohne ihre eigenen Titel oder Startzeiten zu verlieren

#### Scenario: Unterart von Retro Talk
- **WHEN** ein Retro-Talk-Kapitel eine geprüfte Unterrubrik wie „Neu in der Sammlung“ anhand ihres Musters trifft
- **THEN** erhält es sowohl die Rubrik „Retro Talk“ als auch die passende Unterrubrik

#### Scenario: Spielenews ohne Retro-Talk-Präfix
- **WHEN** ein mindestens zwei Minuten langes Kapitel als „Spielenews von Andy“ oder „Magisthans Spielekiste“ bezeichnet ist, auch ohne Retro-Talk-Präfix
- **THEN** wird es der Rubrik „Retro Talk“ und der Unterrubrik „Spielenews von Andy“ zugeordnet

#### Scenario: Thema statt Beitragskategorie
- **WHEN** ein geprüftes Retro-Facts-Hauptthema ein Spielsystem bezeichnet
- **THEN** darf dieses als Themen-Unterrubrik verwendet werden, ohne eine Beitragskategorie für das Spielsystem anzulegen

#### Scenario: Kein bekanntes Unterthema
- **WHEN** ein gesprochenes Kapitel einer Rubrik, aber keinem bekannten Unterrubrik-Muster entspricht
- **THEN** bleibt die Rubrik erhalten und es wird keine Unterrubrik erfunden

#### Scenario: Retro-Facts-Hauptthema noch nicht bekannt
- **WHEN** ein für Rubriken geeignetes Retro-Facts-Kapitel keinem geprüften Hauptthema zugeordnet werden kann
- **THEN** bleibt es der Rubrik „Retro Facts“ zugeordnet und wird mit dem Grund „fehlende Unterrubrik“ zur Prüfung aufgeführt

### Requirement: Aufeinanderfolgende Beiträge als Themenreihen auswerten
Der Aggregator SHALL für Kapitel derselben Unterrubrik aufeinanderfolgende, eindeutig nummerierte Beiträge derselben Beitragsreihe als zusätzliches Indiz ausweisen, ohne allein daraus eine Rubrikzuordnung abzuleiten.

#### Scenario: Origin in den Folgen 101 bis 105
- **WHEN** die Retro-Facts-Kapitel der Podcast-Folgen 101 bis 105 derselben Unterrubrik „Origin“ zugeordnet sind
- **THEN** weist die Unterrubrik diese fünf aufeinanderfolgenden Podcast-Beiträge als zusammenhängenden Lauf mit ihren Beitragskennungen aus

#### Scenario: Abweichende Teilnummer im Kapiteltitel
- **WHEN** ein Kapiteltitel und sein Beitragstitel unterschiedliche Teilnummern angeben
- **THEN** bleiben beide Originaltitel erhalten und aus der Folgenreihenfolge wird keine Korrektur erfunden

#### Scenario: Unterbrechung oder andere Beitragsreihe
- **WHEN** eine Folgennummer im Unterrubrik-Lauf fehlt oder ein Beitrag zu einer anderen Beitragsreihe gehört
- **THEN** wird über diese Grenze kein zusammenhängender Lauf behauptet

#### Scenario: Fehlende oder mehrdeutige Folgenummer
- **WHEN** die Nummer oder Beitragsreihe eines Beitrags nicht eindeutig bestimmt werden kann
- **THEN** wird der Beitrag keinem fortlaufenden Nummernlauf zugeordnet und seine Rubrikzuordnung bleibt unverändert

#### Scenario: Mehrere Kapitel im selben Beitrag
- **WHEN** mehrere Kapitel desselben Beitrags dieselbe Unterrubrik tragen
- **THEN** zählt der Beitrag bei der Prüfung der Folgenreihenfolge nur einmal

### Requirement: Musik und unklare Kapitel unterscheiden
Der Aggregator SHALL erkannte Musikkapitel erhalten, aber nicht Rubriken oder Unterrubriken zuordnen. Unklare Kapitel SHALL von Musik unterscheidbar für eine manuelle Prüfung ausgewiesen werden.

#### Scenario: Musikkapitel
- **WHEN** ein Kapitel durch eine geprüfte Musik-Ausschlussregel erkannt wird
- **THEN** bleibt es mit Titel und Startzeit erhalten, erhält keine Rubrik und zählt nicht als unzugeordnetes Sprachkapitel

#### Scenario: Titel enthält ein mehrdeutiges Musikwort
- **WHEN** ein Kapiteltitel nicht eindeutig als Musik erkennbar ist
- **THEN** wird er nicht allein aufgrund eines allgemeinen Musikworts als Musik ausgeschlossen

#### Scenario: Keine sichere Zuordnung
- **WHEN** ein Kapitel weder eindeutig als Musik noch durch eine Rubrikregel erkannt wird
- **THEN** wird es ohne erfundene Rubrik mit Herkunft und Startzeit zur manuellen Prüfung ausgewiesen

### Requirement: Rubriken und Prüffälle lokal auswerten
Der Aggregator SHALL Rubriken mit ihren Unterrubriken und den zugeordneten Kapitelvorkommen auswerten sowie eine lokale Überarbeitungsliste für ungeklärte Kapitel bereitstellen.

#### Scenario: Abdeckung der Kapitelrubriken
- **WHEN** der Aggregator Kapitel aus den ausgewählten Quellen auswertet
- **THEN** zeigt er den Anteil der Kapitel mit mindestens einer Rubrik an allen mindestens zwei Minuten langen Kapiteln ohne Musik und weist Kapitel mit unbekannter Dauer separat aus

#### Scenario: Mehrere Beiträge zu einem Thema
- **WHEN** Kapitel verschiedener Beiträge zu derselben Unterrubrik gehören
- **THEN** zeigt deren Auswertung jedes Vorkommen aus der jeweils ausgewählten Kapitelquelle mit Beitrag, Veröffentlichung, Kapiteltitel und Startzeit

#### Scenario: Wiederholter Offline-Lauf
- **WHEN** dieselben lokalen Quelldaten und Regeln erneut aggregiert werden
- **THEN** sind Zuordnungen und Überarbeitungsliste abgesehen vom Erstellungszeitpunkt reproduzierbar und benötigen keinen Netzwerkzugriff

#### Scenario: Ungültiger Rubrikenkatalog
- **WHEN** der Katalog fehlerhafte Muster, doppelte Namen innerhalb derselben Ebene oder ungültige Zuordnungen enthält
- **THEN** wird der Fehler ausdrücklich gemeldet und es werden keine erfolgreichen Ergebnisse vorgetäuscht

### Requirement: Private Daten der Kapitel schützen
Der Aggregator SHALL bei Kapitelinformationen denselben Schutz privater Zugangsdaten und Ausgaben wie bei den übrigen lokalen Aggregationsdaten einhalten.

#### Scenario: Privater Link im Kapiteltitel
- **WHEN** ein Kapiteltitel einen privaten Link oder Zugangsdaten enthält
- **THEN** gelangen diese nicht in Aggregationsausgabe, Überarbeitungsliste oder Konsolenausgabe

#### Scenario: Lokal erzeugte Auswertungen
- **WHEN** Kapitel aus privaten Patreon-Veröffentlichungen verarbeitet werden
- **THEN** bleiben die daraus erzeugten Daten lokal, werden nicht versioniert und nicht im Website-Build veröffentlicht

### Requirement: Datenbegriffe dokumentieren
Das README SHALL die Begriffe Quelle, Veröffentlichung beziehungsweise Version, Beitrag, Kategorie, Kapitel, Rubrik und Unterrubrik samt ihrer Beziehungen eindeutig erklären.

#### Scenario: Begriff und JSON-Feld
- **WHEN** ein Leser das README zur Datenstruktur verwendet
- **THEN** kann er Beitrag und Veröffentlichung sowie Beitragskategorie und Kapitelrubrik unterscheiden und die bestehenden englischen JSON-Feldnamen zuordnen
