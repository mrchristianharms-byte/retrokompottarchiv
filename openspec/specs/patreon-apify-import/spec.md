# patreon-apify-import Specification

## Purpose

Importiert öffentlich sichtbare Patreon-Posts über Apify in einen getrennten lokalen Datenbestand und hält ihn anhand stabiler Post-IDs aktuell.

## Requirements

### Requirement: Patreon-Import über Apify starten
`npm run import:patreon` SHALL den Actor `solidcode/patreon-scraper` für `https://www.patreon.com/retrokompott` über Apify starten und `APIFY_TOKEN` aus der lokalen Umgebung verwenden. Fehlende oder ungültige Konfiguration MUST den Import vor einer Änderung des lokalen Bestands abbrechen.

#### Scenario: Fehlender Token
- **WHEN** `APIFY_TOKEN` fehlt oder leer ist
- **THEN** endet der Befehl mit einem erklärenden Fehler, ohne einen Actor-Lauf zu starten oder lokale Daten zu ändern

#### Scenario: Actor-Eingabe
- **WHEN** ein Lauf gestartet wird
- **THEN** sind Posts eingeschaltet, die Creator-URL gesetzt und höchstens ein Creator angefordert

### Requirement: Accountweites Monatsbudget berücksichtigen
Der Import SHALL `APIFY_LIMIT_PER_MONTH` als accountweites Budget in USD für den aktuellen Apify-Abrechnungszyklus verwenden. Vor jedem Actor-Lauf SHALL er den aktuellen Gesamtverbrauch und das Account-Limit ermitteln und das verbleibende Budget berücksichtigen.

#### Scenario: Andere Apify-Nutzung
- **WHEN** andere Actors oder Apify-Dienste im aktuellen Abrechnungszyklus bereits Budget verbraucht haben
- **THEN** verringert dieser Verbrauch das für den Patreon-Import verbleibende Budget

#### Scenario: Budget erschöpft
- **WHEN** das verbleibende Budget null oder negativ ist
- **THEN** startet kein weiterer Actor-Lauf und der Import meldet das erschöpfte Budget sowie den Apify-Abrechnungszeitraum

#### Scenario: Verbrauch unbekannt
- **WHEN** Account-Verbrauch, Abrechnungszeitraum oder Account-Limit nicht verlässlich ermittelt werden können
- **THEN** startet kein weiterer Actor-Lauf und der Import meldet den Grund

#### Scenario: Account-Limit zu hoch
- **WHEN** das bei Apify eingestellte accountweite Ausgabenlimit höher als `APIFY_LIMIT_PER_MONTH` ist
- **THEN** startet der Import keinen Actor und fordert zur manuellen Anpassung des Apify-Account-Limits auf

#### Scenario: Laufkosten begrenzen
- **WHEN** ein Actor-Lauf gestartet wird
- **THEN** erhält er höchstens das nach der aktuellen Account-Auskunft verbleibende Monatsbudget als `maxTotalChargeUsd`

#### Scenario: Automatischer Nachlauf
- **WHEN** ein normaler Lauf einen zusätzlichen Vollabruf auslöst
- **THEN** werden Verbrauch und Abrechnungszeitraum erneut geprüft und der Nachlauf erhält höchstens das noch verfügbare Budget; ein neues Monatsbudget wird nicht angesetzt

#### Scenario: Nachlauf ohne nachweisbares Budget
- **WHEN** nach dem ersten Lauf kein ausreichendes oder verlässlich ermittelbares Budget für den Nachlauf vorhanden ist
- **THEN** wird kein weiterer Actor gestartet, die mögliche Importlücke gemeldet und der lokale Bestand nicht verändert

#### Scenario: Ungültiges Kostenlimit
- **WHEN** `APIFY_LIMIT_PER_MONTH` fehlt, ungültig oder nicht positiv ist
- **THEN** wird kein Actor gestartet und ein erklärender Fehler ausgegeben

### Requirement: Actor-Abschluss abwarten
Der Import SHALL Actor-Läufe asynchron starten und deren Status bis zum erfolgreichen Abschluss überwachen. Ein fehlgeschlagener, abgebrochener, zeitlich begrenzter oder anderweitig unvollständiger Lauf MUST NOT als erfolgreicher Import behandelt werden.

#### Scenario: Actor noch aktiv
- **WHEN** der Actor noch läuft
- **THEN** wartet der Import weiter und verarbeitet dessen Dataset nicht als fertiges Ergebnis

#### Scenario: Actor fehlgeschlagen oder Kostenlimit erreicht
- **WHEN** der Actor fehlschlägt oder erkennbar durch ein Laufzeit- oder Kostenlimit abgeschnitten wurde
- **THEN** meldet der Import den Grund und verändert den bisherigen Bestand nicht

### Requirement: Initial alle verfügbaren Posts anfordern
Wenn noch kein Apify-Bestand existiert, SHALL der Import einen vollständigen Actor-Lauf mit `maxPostsPerCreator: 0` anfordern und die Ergebnisse für einen neuen lokalen Bestand abrufen. Vorhandene Patreon-RSS-Daten MUST NOT als Eingabe, Identitätsnachweis oder Migrationsquelle dienen.

#### Scenario: Erster Import bei vorhandenem RSS-Altbestand
- **WHEN** noch kein Apify-Bestand existiert, aber der ehemalige Patreon-RSS-Bestand vorhanden ist
- **THEN** wird ein vollständiger Actor-Lauf gestartet und ausschließlich dessen Ergebnisse bilden den neuen Bestand

#### Scenario: Referenzumfang
- **WHEN** der erste Vollabruf abgeschlossen ist
- **THEN** wird die Zahl importierter Posts ausgewiesen und mit dem bekannten Anhaltspunkt von etwa 1.806 Posts verglichen, ohne diese Zahl als zeitloses Vollständigkeitskriterium auszugeben

#### Scenario: Beschädigter Apify-Bestand
- **WHEN** ein Apify-Bestand vorhanden, aber ungültig oder unlesbar ist
- **THEN** bricht der Import mit einem erklärenden Fehler ab und behandelt ihn nicht als fehlenden Erstbestand

### Requirement: Dataset vollständig paginiert lesen
Der Import SHALL nach erfolgreichem Actor-Abschluss alle Seiten des zugehörigen Post-Datasets mit Offset und Limit abrufen. Er SHALL Seitengrenzen und erkennbare Inkonsistenzen prüfen und Creator-Datensätze nicht als Posts speichern.

#### Scenario: Mehrere Seiten
- **WHEN** das Ergebnis mehr Posts enthält als auf eine Dataset-Seite passen
- **THEN** werden alle Seiten ohne ausgelassene oder doppelt gespeicherte Post-IDs übernommen

#### Scenario: Creator und Posts im selben Dataset
- **WHEN** das Ergebnis einen `recordType: "creator"` und mehrere `recordType: "post"` enthält
- **THEN** werden nur die Post-Datensätze als Posts übernommen und gezählt

#### Scenario: Fehlende oder widersprüchliche Seite
- **WHEN** eine Seite fehlt, ein Seitenabruf scheitert oder die Paginierungsangaben widersprüchlich sind
- **THEN** endet der Import mit einem Fehler und der vorhandene Bestand bleibt unverändert

#### Scenario: Vollständigkeit des Actors nicht nachweisbar
- **WHEN** alle Dataset-Seiten vorliegen, aber die Vollständigkeit gegenüber der Patreon-Quelle wegen einer unbekannten Actor-Grenze nicht nachweisbar ist
- **THEN** wird nur der vollständige Dataset-Abruf bestätigt und die ungeklärte Quellvollständigkeit ausdrücklich gemeldet

### Requirement: Neueste Posts inkrementell pflegen
Bei vorhandenem gültigem Apify-Bestand SHALL ein regulärer Import zunächst die neuesten 20 Posts des Creators anfordern und anhand ihrer Post-IDs ergänzen oder aktualisieren. Nicht abgerufene Bestands-Posts MUST erhalten bleiben.

#### Scenario: Bekannte und neue Posts
- **WHEN** das aktuelle Ergebnis bekannte und neue Post-IDs enthält
- **THEN** werden bekannte Posts aktualisiert, neue hinzugefügt und ältere lokale Posts nicht gelöscht

#### Scenario: Wiederholter Import
- **WHEN** derselbe Post erneut geliefert wird
- **THEN** existiert er nach dem Import genau einmal und seine verfügbaren aktualisierten Felder sind übernommen

#### Scenario: Unerwartet leeres Ergebnis
- **WHEN** ein regulärer Lauf für einen nicht leeren Bestand keine Posts liefert
- **THEN** wird das Ergebnis als ungeklärter Fehler gemeldet und der lokale Bestand bleibt unverändert

### Requirement: Fehlende Überschneidung automatisch nachholen
Enthält ein regulärer Abruf Posts, aber keine im bestehenden Apify-Bestand bekannte Post-ID, SHALL der Import bei nachweisbarem Restbudget automatisch einen zusätzlichen vollständigen Actor-Lauf starten, bevor der Bestand als erfolgreich aktualisiert gilt.

#### Scenario: Mehr als 20 neue Posts
- **WHEN** keiner der 20 neuesten Posts bereits lokal bekannt und nachweisbar Restbudget vorhanden ist
- **THEN** startet ein zusätzlicher Lauf mit `maxPostsPerCreator: 0` und sein gesamtes Dataset wird paginiert eingelesen

#### Scenario: Nachlauf schlägt fehl
- **WHEN** der automatische Vollabruf nicht erfolgreich und konsistent abgeschlossen werden kann
- **THEN** meldet der Import die mögliche Lücke und lässt den bisherigen lokalen Bestand unverändert

### Requirement: Öffentlich sichtbare Post-Daten erhalten
Der Import SHALL alle öffentlich gelisteten Post-Typen einschließlich sichtbarer Teaser bezahlter Posts speichern. Post-ID, verfügbare Metadaten, sichtbarer Text und Teaser SHALL erhalten bleiben; `isPublic` und `isPaid` SHALL unabhängig voneinander abgebildet werden.

#### Scenario: Bezahlter Post mit Teaser
- **WHEN** ein bezahlter Post mit öffentlich sichtbarem Teaser geliefert wird
- **THEN** wird der Teaser gespeichert und die gelieferten Werte für `isPaid` und `isPublic` bleiben getrennt erhalten

#### Scenario: Fehlende optionale Metadaten
- **WHEN** ein Post ohne ein optionales Text-, Titel- oder Datumsfeld geliefert wird
- **THEN** bleibt der Post anhand seiner ID erhalten und fehlende Werte werden nicht erfunden

#### Scenario: Nullable Felder
- **WHEN** ein Post für `teaserText`, `content` oder `patronCount` den Wert `null` enthält
- **THEN** bleibt der Post gültig und die fehlenden Informationen werden nicht als leerer Inhalt oder null Mitglieder interpretiert

#### Scenario: Unabhängige Sichtbarkeitskennzeichen
- **WHEN** ein Post `isPublic: false` und `isPaid: false` enthält
- **THEN** bleiben beide Werte erhalten und der Post wird nicht allein anhand von `isPaid` als öffentlich eingeordnet

#### Scenario: Mitglieder-Post ohne sichtbaren Text
- **WHEN** ein öffentlich gelisteter Post `isPublic: false` und weder sichtbaren Inhalt noch Teaser besitzt
- **THEN** bleibt der Post mit seinen verfügbaren Metadaten und seiner öffentlichen URL im lokalen Bestand erhalten

#### Scenario: Öffentliche Post-URL
- **WHEN** ein Post eine öffentliche Patreon-URL ohne Zugangsdaten oder Signatur enthält
- **THEN** bleibt die URL lokal erhalten, unabhängig davon, ob der vollständige Post-Inhalt öffentlich zugänglich ist

#### Scenario: Keine Berechtigung für geschützte Inhalte
- **WHEN** der Actor nur einen Teaser eines eingeschränkten Posts sieht
- **THEN** werden keine geschützten Inhalte abgerufen oder Zugangsbeschränkungen umgangen

### Requirement: Kapitelmarken aus HTML übernehmen
Der Import SHALL Kapitelmarken aus dem HTML-Inhalt eines Posts im RSS-kompatiblen Format mit `title` und `startSeconds` auswerten. Vorhandene Bestände SHALL ohne erneuten Apify-Abruf beim Lesen ergänzt und beim nächsten Speichern dauerhaft übernommen werden.

#### Scenario: HTML mit Kapitelmarken
- **WHEN** ein Post gültige Kapitelmarken im HTML-Inhalt enthält
- **THEN** werden ihre Titel und Startsekunden dedupliziert und nach Startzeit sortiert als `chapters` bereitgestellt

#### Scenario: Inhalt wird aktualisiert
- **WHEN** sich der HTML-Inhalt eines Posts ändert und keine separaten Kapitel geliefert werden
- **THEN** werden frühere abgeleitete Kapitel durch die aktuell erkennbaren Kapitel ersetzt

#### Scenario: Kein Kapitel im HTML
- **WHEN** der Post weder Kapitel noch erkennbare Kapitelmarken enthält
- **THEN** werden keine Kapitel erfunden

### Requirement: Apify-Bestand und Zugangsdaten schützen
Der Apify-Bestand SHALL versionierbar sein und MAY beim Website-Build für aggregierte Statistikkennzahlen gelesen werden; die Bestandsdatei MUST NOT veröffentlicht werden. Tokens, Zugangsdaten und authentifizierte Links MUST NOT in gespeicherte Posts, Aggregationsausgaben, Logs oder Fehlermeldungen gelangen.

#### Scenario: Versionierter Bestand
- **WHEN** der Apify-Bestand versioniert wird
- **THEN** bleibt er von der Website-Ausgabe ausgeschlossen und enthält keine Tokens, Zugangsdaten oder authentifizierten Links

#### Scenario: Fehler bei Apify
- **WHEN** ein API-Aufruf fehlschlägt
- **THEN** ist der Fehler nachvollziehbar, aber Token und authentifizierte URL erscheinen nicht in der Ausgabe

#### Scenario: Geschützter Link in Post-Daten
- **WHEN** ein gelieferter Post einen authentifizierten Link enthält
- **THEN** wird der Link entfernt und der übrige öffentlich sichtbare Inhalt bleibt erhalten

#### Scenario: Signierter Dataset-Link
- **WHEN** eine Actor-Antwort einen signierten Dataset-Link enthält
- **THEN** erscheint die Signatur weder in gespeicherten Post-Daten noch in Logs oder Fehlermeldungen

### Requirement: Bestand nur nach erfolgreichem Import ersetzen
Der Import SHALL validierte Ergebnisse atomar speichern. Fehler bei Abruf, Verarbeitung, Validierung oder Speicherung MUST ausdrücklich gemeldet werden und dürfen den zuvor gültigen Bestand nicht beschädigen.

#### Scenario: Ungültiger Post
- **WHEN** ein gelieferter Post keine gültige stabile ID besitzt
- **THEN** scheitert der Import mit einem Hinweis auf den ungültigen Eingang und der alte Bestand bleibt erhalten
