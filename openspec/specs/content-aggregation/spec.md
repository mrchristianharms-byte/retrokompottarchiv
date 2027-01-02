# content-aggregation Specification

## Purpose

Führt lokale Podcast- und YouTube-Metadaten zu einem durchsuchbaren, kategorisierten Archiv zusammen, ohne private Patreon-Inhalte zu veröffentlichen.

## Requirements

### Requirement: Daten nach Herkunft trennen
Importierte und konvertierte Quelldaten SHALL unter `src/data/fetch/` liegen. Kategorien- und Rubrikkataloge sowie aggregierte Ergebnisse, lokale Entscheidungen und Baselines SHALL unter `src/data/merge/` liegen.

#### Scenario: Lokale Aggregation
- **WHEN** der Aggregator mit den lokalen Daten ausgeführt wird
- **THEN** liest er die Quelldaten aus `fetch`, verwendet die Kataloge aus `merge` und schreibt seine Ergebnisse nach `merge`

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

### Requirement: Kurze YouTube-Videos ausschließen
Der Aggregator SHALL YouTube-Videos mit einer Laufzeit von höchstens 300 Sekunden aus dem aggregierten Archiv ausschließen.

#### Scenario: Grenze bei fünf Minuten
- **WHEN** ein YouTube-Video genau 300 Sekunden lang ist
- **THEN** wird es nicht in die Beitragsliste übernommen

#### Scenario: Video länger als fünf Minuten
- **WHEN** ein YouTube-Video 301 Sekunden lang ist
- **THEN** wird es nicht aufgrund der Kurzvideo-Regel ausgeschlossen

#### Scenario: Andere Version bleibt erhalten
- **WHEN** ein ausgeschlossenes kurzes YouTube-Video und ein Podcast denselben Beitrag betreffen
- **THEN** bleibt der Podcast als eigene verfügbare Version im Archiv erhalten

#### Scenario: Unbekannte Videolaufzeit
- **WHEN** die Laufzeit eines YouTube-Videos fehlt
- **THEN** wird die ungeklärte Kurzvideo-Prüfung ausdrücklich gemeldet und der Wert nicht als null Sekunden behandelt

### Requirement: Zusammengehörige Versionen konservativ erkennen
Der Aggregator SHALL nur hinreichend sicher zugeordnete Veröffentlichungen zu einem Beitrag bündeln und unsichere Kandidaten getrennt und überprüfbar halten. Unterschiedliche Titel, Laufzeiten und Veröffentlichungszeitpunkte MUST NOT allein einen gemeinsamen Beitrag ausschließen.

#### Scenario: Zeitabstand als Indiz
- **WHEN** Veröffentlichungen verschiedener Quellen höchstens 14 Tage auseinanderliegen
- **THEN** wird dies als unterstützendes Indiz neben weiteren Merkmalen berücksichtigt und nicht allein als Beweis einer Dublette verwendet

#### Scenario: Späterer Archiv-Upload
- **WHEN** starke übereinstimmende Merkmale für denselben Beitrag vorliegen, Veröffentlichungen jedoch mehr als 14 Tage auseinanderliegen
- **THEN** verhindert der Zeitabstand die Zusammenführung nicht grundsätzlich

#### Scenario: Gleiches Format und gleiche Folgennummer
- **WHEN** Format und eindeutige Folgennummer übereinstimmen und keine widersprechenden Merkmale vorliegen
- **THEN** können die Veröffentlichungen anhand dieser und weiterer Merkmale zusammengeführt werden

#### Scenario: Gleicher Titel mit unterschiedlichen Inhalten
- **WHEN** ein langer Beitrag und ein eigenständiger Clip denselben Titel tragen
- **THEN** werden sie nicht allein aufgrund des Titels zusammengeführt

#### Scenario: Unklare Kandidaten
- **WHEN** die verfügbaren Merkmale eine Zuordnung nicht hinreichend belegen
- **THEN** bleiben die Einträge getrennt und ihre Zuordnung ist für eine spätere Prüfung nachvollziehbar

### Requirement: Kategorien als wiederkehrende Reihen definieren
Eine Kategorie SHALL eine Sammlung inhaltlich gleichartiger Beiträge sein, die über einen längeren Zeitraum wiederkehrend erscheinen, etwa als regelmäßige Sendung oder als mehrteilige Reihe zu einem Thema. Kategorien SHALL bei der Orientierung im Archiv helfen und SHALL unabhängig vom Medium gelten.

#### Scenario: Langjährige regelmäßige Reihe
- **WHEN** Beiträge wie der Retrokompott Podcast seit vielen Jahren etwa alle 14 Tage erscheinen
- **THEN** bilden sie gemeinsam eine Kategorie

#### Scenario: Thematische Reihe über Monate
- **WHEN** Beiträge wie Vectrex & Chill über viele Monate zu einem gemeinsamen Thema erscheinen
- **THEN** bilden sie gemeinsam eine Kategorie

#### Scenario: Video und Podcast in derselben Kategorie
- **WHEN** Beiträge einer Reihe teils als Video und teils als Podcast erscheinen
- **THEN** gehören sie derselben Kategorie an; Medium, Quelle oder Kanal sind selbst keine Kategorie

#### Scenario: Einzelner Beitrag ohne Reihe
- **WHEN** ein Muster oder eine Playlist nur einen einzelnen Beitrag oder keine wiederkehrende inhaltliche Gemeinsamkeit trifft
- **THEN** wird daraus keine Kategorie; ein solcher Katalogeintrag wird bei der Auswertung als fraglich gemeldet

#### Scenario: Zeitraum einer Kategorie
- **WHEN** die Kategorieauswertung erzeugt wird
- **THEN** enthält jede Kategorie neben Beitragsliste, Anzahl und Laufzeit auch Datum des ersten und letzten Beitrags

### Requirement: Playlists und Titel für Kategorien nutzen
Der Aggregator SHALL Beiträge anhand wiederkehrender Titelmuster und passender YouTube-Playlists quellenübergreifend kategorisieren. Ein Beitrag MAY mehreren Kategorien angehören.

#### Scenario: Video ohne Playlist
- **WHEN** ein Video keiner Playlist angehört, sein Titel aber ein eindeutiges Formatmuster enthält
- **THEN** erhält es die entsprechende Kategorie

#### Scenario: Retrokompott-Podcast in gemischter Playlist
- **WHEN** ein Retrokompott-Podcast in einer YouTube-Playlist steht
- **THEN** werden seine Kategorien anhand der Titel seiner Versionen bestimmt und nicht allein aus dem Playlist-Namen abgeleitet

#### Scenario: Gemischte Playlist
- **WHEN** eine Playlist Einträge unterschiedlicher Formate enthält
- **THEN** werden ihre Einträge nicht pauschal aufgrund eines irreführenden Playlist-Namens demselben Format zugeordnet

#### Scenario: Spielsystem im Titel
- **WHEN** ein Titel lediglich C64, Amiga, Atari, Sega, Nintendo oder PlayStation als Spielsystem erwähnt
- **THEN** entsteht dadurch keine eigenständige Formatkategorie; vollständige Formatnamen wie „C64 Tops & Flops“ bleiben zulässig

#### Scenario: Preview und fehlende Zuordnung
- **WHEN** ein Titel nur eine Preview kennzeichnet oder keine belastbare Kategorie erkennen lässt
- **THEN** wird Preview als Versionsmerkmal und nicht als Ersatzkategorie behandelt; nicht zugeordnete Beiträge bleiben erkennbar

#### Scenario: Allgemeine Schlagworte ohne Reihe
- **WHEN** ein allgemeines Schlagwort wie Impressionen, Interview, Museum oder Sammlung nur verstreute Einzelbeiträge trifft
- **THEN** wird daraus keine Kategorie; die Beiträge bleiben ohne passende Reihe in der Überarbeitungsdatei

#### Scenario: Ausgangsregeln für Titel
- **WHEN** ein Titel ein Muster der folgenden Liste enthält
- **THEN** wird die angegebene Kategorie als Zuordnungskandidat geprüft; Groß- und Kleinschreibung wird ignoriert und widersprechende Merkmale werden nicht übergangen

| Kategorie | Ausgangsmuster |
|---|---|
| Retrokompott Podcast | `^retro\s*kompott\s*(?:podcast\s*)?(?:[–-]\s*)?(?!.*rahmenpr)(?:die\s+nullnummer\|(?:folge\s*)?\d{1,3}\b\|podcast\b)` (Rahmenprogramme ausgenommen) |
| Stammtisch | `(?<!video[\s-])\bstammtisch\b\|audio[\s-]*stammtisch` |
| Videostammtisch | `video[\s-]*(?:stammtisch\|stamtisch\|statisch)` |
| Moviekompott | `movie[\s-]*kompott` |
| Musikkompott | `musik[\s-]*kompott` |
| Bücherkompott | `b(?:ü\|ue)cher[\s-]*kompott` |
| Unterstützerkompott | `unterst(?:ü\|ue)tzer[\s-]*kompott` |
| Echtzeitkompott | `echtzeit[\s-]*kompott` |
| Retrotagebuch | `retro[\s-]*tagebuch` |
| Cachekompott | `cache[\s-]*kompott` |
| Pixelkompott | `pixel[\s-]*kompott` |
| Retro Classics | `retro\s*classics` |
| Retrokompott Classic | `retro\s*kompott\s+classic\b(?!\s+night)` |
| Findet Schatz | `findet\s+schatz` |
| Top 3 Talk | `\btop\s*3\s*(?:talk)?\b` |
| Schrott zum Sonntag | `schrott\s*(?:\(\?\))?\s*z(?:um)?\.?\s*sonntag` |
| Retro Lagerfeuer | `retro(?:kompott)?\s+lage?r?feu(?:e)?r\|retrolagerfeu(?:e)?r` |
| Ingos Treasure Hunt | `\b(?:ingo.?s?\s+)?treasure\s+hunt\b` |
| Zusammengespielt | `zusammengespielt` |
| Unterstützer-Gala | `(?:unterst(?:ü\|ue)tzer\|retrokompott\|oster\|august)\s+gala\|gala\s+in\s+den\s+mai` |
| Weihnachtsfeier | `weihnachtsfeier` |
| Sommerfest | `sommerfest` |
| Retro Spiele Club | `retro\s*spiele\s*club\|retrospieleclub\|\bRSC\d{3,}` |
| Classic Night | `classic\s+night` |
| Onlinepanel | `online\s*panel` |
| Retrokompott on Tour | `retrokompott\s+on\s+tour`; andernfalls geprüfte Playlist |
| Videospielkrieger | `videospiel\s*krieger` |
| Jung spielt Alt | `jung\s+spielt\s+alt` |
| Ollis Daddelkammer | `ollis\s+dad{1,2}elkammer` |
| Vectrex & Chill | `vectrex\s*(?:&\|und)\s*chill\|vectrexschau` |
| Silent Unboxing | `silent\s+unboxing` |
| Random Game Check | `random\s+game\s+check` |
| Dungeons | `dungeons\s+of\s+(?:darkmetatron\|magiilaro)` |
| Hardware Talk | `hardware\s+talk` |
| C64 Tops & Flops | `c64\s+tops\s*(?:&\|und)\s*flops` |
| C64 Nacht | `c64\s+nacht` |
| Turrican Specials | `turrican.{0,15}special` |
| Robins Nerd Nacht | `robins\s+nerd\s+nacht` |
| Blind Gaming | `blind\s*gam(?:er\|ing)` |
| Mister Monday | `mi?ster\s+(?:fpga\s+)?monday` |
| 10 Minutes Flight Simulator | `10\s+minutes.*(?:flight\s*simulator\|fs2020)` |
| Retro Bingo | `retro\s*bingo` |
| Festpreisrunden | `festpreisrunden?\|verkaufsshows?\|verkaufsrunden?` |
| Quiz | `\bquiz(?:show)?\b` |
| Rahmenprogramm | `\brahmenpr` (auch Tippfehler wie „Rahmenprpogramm“) |
| Big Box | `\bbig[\s-]*box(?:es\|en)?\b` |

### Requirement: Kategorienabdeckung messen
Der Aggregator SHALL die Anzahl eindeutiger Beiträge mit mindestens einer inhaltlichen oder Formatkategorie durch die Anzahl aller eindeutigen Beiträge nach dem Kurzvideo-Ausschluss teilen und das Ergebnis ausweisen. Das Regelwerk SHALL auf dem vereinbarten Datenstand mindestens 90 % erreichen.

#### Scenario: Unkategorisierte Beiträge
- **WHEN** ein Beitrag keiner belastbaren Kategorie zugeordnet werden kann
- **THEN** bleibt er im Nenner enthalten und eine Platzhalter-Kategorie zählt nicht als erfolgreiche Zuordnung

#### Scenario: Mehrere Kategorien
- **WHEN** ein Beitrag mehrere Kategorien besitzt
- **THEN** zählt er für die Abdeckungsquote nur einmal

#### Scenario: Zielwert unterschritten
- **WHEN** weniger als 90 % der eindeutigen Beiträge auf dem vereinbarten Datenstand zugeordnet werden
- **THEN** wird die Abweichung ausdrücklich gemeldet und das Ziel nicht als erreicht ausgegeben

### Requirement: Nicht zugeordnete Beiträge separat zur Überarbeitung bereitstellen
Der Aggregator SHALL zusätzlich zum Hauptergebnis eine lokale, von Git ausgeschlossene Überarbeitungsdatei `src/data/merge/retrokompott-unassigned.json` schreiben. Sie SHALL alle Beiträge ohne Kategorie und alle Beiträge mit mindestens einer noch nicht etablierten Kategorie enthalten.

#### Scenario: Beitrag ohne Kategorie
- **WHEN** ein eindeutiger Beitrag keiner Kategorie zugeordnet wird
- **THEN** erscheint er in der Überarbeitungsdatei mit Beitrags-ID, Quellreferenzen, Titeln, Veröffentlichungszeit und dem Grund „ohne Kategorie“ und bleibt zugleich im Hauptergebnis enthalten

#### Scenario: Neu eingeführte Kategorie
- **WHEN** eine Kategorie im Katalog als neu gekennzeichnet ist und ein Beitrag ihr zugeordnet wird
- **THEN** erhält der Beitrag die Kategorie im Hauptergebnis und wird zusätzlich mit Grund „neue Kategorie“ und dem Kategorienamen in der Überarbeitungsdatei vorgehalten, bis die Kategorie als etabliert bestätigt ist

#### Scenario: Neue Kategorie neben etablierter Kategorie
- **WHEN** ein Beitrag sowohl einer neuen als auch mindestens einer etablierten Kategorie zugeordnet ist
- **THEN** wird er trotzdem mit Grund „neue Kategorie“ in der Überarbeitungsdatei geführt, zählt aber für die Abdeckung mit etablierten Kategorien als zugeordnet

#### Scenario: Überarbeitung abgeschlossen
- **WHEN** ein Beitrag nach Regel- oder Katalogänderung nur noch etablierten Kategorien angehört
- **THEN** erscheint er beim nächsten Lauf nicht mehr in der Überarbeitungsdatei

#### Scenario: Private Inhalte in der Überarbeitungsdatei
- **WHEN** die Überarbeitungsdatei Patreon-Beiträge enthält
- **THEN** ist sie wie das Hauptergebnis von Git ausgeschlossen, wird atomar geschrieben, enthält keine Auth-Links oder Zugangsdaten und wird nicht im Website-Build veröffentlicht

### Requirement: Neue Beiträge auf etablierte Kategorien abdecken
Kategorien SHALL in einem versionierbaren Katalog als etabliert oder neu gekennzeichnet sein. Für Beiträge, die seit dem letzten bestätigten Datenstand hinzugekommen sind, SHALL der Aggregator die Abdeckung mit etablierten Kategorien separat ausweisen; Ziel sind mindestens 90 %.

#### Scenario: Abdeckung neuer Beiträge
- **WHEN** seit dem letzten bestätigten Datenstand neue Beiträge hinzugekommen sind
- **THEN** wird ihre Abdeckung ausschließlich mit etablierten Kategorien berechnet und ausgewiesen; unter 90 % wird die Abweichung ausdrücklich gemeldet

#### Scenario: Kategorie bestätigen
- **WHEN** eine neue Kategorie im Katalog als etabliert markiert wird
- **THEN** zählen ihre Zuordnungen ab dem nächsten Lauf für die Abdeckung und ihre Beiträge verlassen die Überarbeitungsdatei, sofern sie keiner weiteren neuen Kategorie angehören

### Requirement: Beitragslisten und Kategorieauswertungen bereitstellen
Das lokale Ergebnis SHALL für jede Kategorie die zugeordneten eindeutigen Beiträge, deren Anzahl, die bekannte Gesamtlaufzeit und die Anzahl der Beiträge mit unbekannter Laufzeit ausweisen.

#### Scenario: Beitrag in mehreren Kategorien
- **WHEN** ein Beitrag mehreren Kategorien zugeordnet ist
- **THEN** erscheint er in jeder zutreffenden Kategorie, wird aber in der übergreifenden Gesamtauswertung nur einmal gezählt

#### Scenario: Mehrere Vollversionen
- **WHEN** ein Beitrag mehrere Versionen mit bekannter Laufzeit hat
- **THEN** wird für die Kategoriesumme die längste Podcast-Vollversion bevorzugt und sonst die längste YouTube-Vollversion verwendet; die Laufzeiten der einzelnen Versionen bleiben erhalten

#### Scenario: Laufzeit unbekannt
- **WHEN** für einen Beitrag keine geeignete Vollversion mit bekannter Laufzeit vorhanden ist
- **THEN** wird er als Beitrag mit unbekannter Laufzeit gezählt und seine Dauer nicht als null ausgegeben

#### Scenario: Vorläufiger Messstand
- **WHEN** die nachfolgenden Zahlen als Grundlage der weiteren Planung verwendet werden
- **THEN** gelten sie als rohe, überlappende Quelltreffer vor endgültiger Dublettenbildung; die Stunden umfassen ausschließlich bekannte YouTube-Videolaufzeiten über fünf Minuten und sind keine vollständigen Podcast-Laufzeiten

| Kategorie | Roh-Treffer | YouTube-Stunden |
|---|---:|---:|
| Moviekompott | 60 | 1,0 |
| Musikkompott | 9 | — |
| Bücherkompott | 1 | — |
| Unterstützerkompott | 1 | — |
| Retrotagebuch | 2 | — |
| Echtzeitkompott | 1 | — |
| Cachekompott | 36 | 19,8 |
| Pixelkompott | 8 | 2,6 |
| Retro Classics | 2 | 4,2 |
| Retrokompott Podcast | 853 | 2.778,2 |
| Videostammtisch | 585 | 939,3 |
| Stammtisch | 917 | 647,5 |
| Findet Schatz | 6 | — |
| Top 3 Talk | 22 | 47,1 |
| Schrott zum Sonntag | 227 | 481,0 |
| Retro Lagerfeuer | 219 | 302,7 |
| Ingos Treasure Hunt | 75 | 114,9 |
| Zusammengespielt | 28 | 49,7 |
| Unterstützer-Gala | 142 | 189,2 |
| Weihnachtsfeier | 17 | 22,9 |
| Sommerfest | 25 | 35,4 |
| Retro Spiele Club | 43 | 39,9 |
| Classic Night | 21 | 219,8 |
| Onlinepanel | 9 | 22,9 |
| Retrokompott on Tour | 4 | 2,9 |
| Videospielkrieger | 34 | 80,9 |
| Jung spielt Alt | 46 | 123,7 |
| Ollis Daddelkammer | 43 | 76,8 |
| Vectrex & Chill | 34 | 58,8 |
| Silent Unboxing | 32 | 3,4 |
| Random Game Check | 30 | 45,8 |
| Dungeons | 101 | 212,4 |
| Hardware Talk | 18 | 42,7 |
| C64 Tops & Flops | 31 | 73,3 |
| C64 Nacht | 6 | 14,0 |
| Turrican Specials | 2 | 4,8 |
| Robins Nerd Nacht | 7 | 13,6 |
| Blind Gaming | 52 | 45,4 |
| Mister Monday | 28 | 75,8 |
| 10 Minutes Flight Simulator | 150 | 31,6 |
| Retro Bingo | 68 | 115,7 |
| Festpreisrunden | 87 | 131,0 |
| Quiz | 39 | 40,5 |
| Rahmenprogramm | 26 | 61,1 |
| Big Box | 23 | 30,8 |
| Retrokompott Classic | 22 | 214,1 |

### Requirement: Podcast-Laufzeiten ergänzen
Die lokalen Podcast-Daten SHALL verfügbare Laufzeiten aus den jeweiligen Feeds als eindeutig interpretierbare Sekunden bereitstellen; bestehende Einträge ohne Laufzeit bleiben gültig.

#### Scenario: Historischer Eintrag ohne Laufzeit
- **WHEN** ein bereits gespeicherter Eintrag im Feed eine nutzbare Laufzeit besitzt
- **THEN** kann diese ergänzt werden, ohne den Eintrag zu duplizieren oder vorhandene Metadaten zu verlieren

#### Scenario: Feed ohne Laufzeit
- **WHEN** der Feed keine interpretierbare Laufzeit für eine Folge liefert
- **THEN** bleibt ihre Laufzeit unbekannt und die Folge wird weiterhin übernommen

### Requirement: Private Daten lokal schützen
Das gemeinsame Ergebnis mit Patreon-Inhalten SHALL lokal und von der Versionskontrolle ausgeschlossen bleiben. Private Feed-URLs, Zugangsdaten und authentifizierte Links MUST NOT in Ausgaben, Fehlermeldungen oder exportierten Beiträgen erscheinen.

#### Scenario: Patreon-Beitrag im Archiv
- **WHEN** ein Patreon-Beitrag mit öffentlichen Quellen zusammengeführt wird
- **THEN** bleiben seine Patreon-Inhalte und das aggregierte Ergebnis lokal und werden nicht im Website-Build veröffentlicht

#### Scenario: Authentifizierter Link
- **WHEN** ein Eingang einen Link mit `auth`-Abfrageparameter enthält
- **THEN** wird der Link nicht in das aggregierte Ergebnis übernommen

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
