# patreon-rss-import Specification

## Purpose

Ergänzt Patreon als zweite RSS-Quelle für lokale Retrokompott-Daten, ohne private Zugangsdaten oder Inhalte zu veröffentlichen.

## Requirements

### Requirement: Patreon-Import mit lokaler URL starten
`npm run import:patreon` SHALL `PATREON_RSS_URL` aus einer lokalen `.env` lesen. Die Datei SHALL vom Versionskontrollsystem ausgeschlossen sein. Fehlermeldungen und Konsolenausgaben MUST NOT die authentifizierte URL oder ihren Token enthalten.

#### Scenario: Fehlende Konfiguration
- **WHEN** keine gültige Patreon-RSS-URL konfiguriert ist
- **THEN** endet der Befehl mit einem erklärenden Fehler und startet keinen Import

#### Scenario: HTTP-Fehler beim privaten Feed
- **WHEN** Patreon den Abruf ablehnt
- **THEN** meldet der Befehl den HTTP-Status ohne private URL oder Token und lässt vorhandene Daten unverändert

### Requirement: Getrennten lokalen Patreon-Datensatz pflegen
Der Import SHALL `src/data/retrokompott-patreon-public.json` im bestehenden Episodenformat führen; `audioUrl` entfällt, wenn der Audio-Link einen `auth`-Parameter enthält. Die Datei SHALL lokal bleiben und weder eingecheckt noch im Website-Build veröffentlicht werden. Der bestehende Retrokompott-Import SHALL unverändert bleiben.

#### Scenario: Erster erfolgreicher Import
- **WHEN** der konfigurierte Feed zum ersten Mal erfolgreich geladen wird
- **THEN** werden seine Episoden in die getrennte JSON-Datei übernommen, ohne den bestehenden Retrokompott-Datensatz zu ändern

#### Scenario: Inkrementeller Abruf
- **WHEN** die Patreon-Datei bereits existiert
- **THEN** wird ihr Änderungszeitpunkt als `If-Modified-Since` gesendet; bei `304` bleibt die Datei unverändert, bei `200` werden nur bisher unbekannte GUIDs ab dem jüngsten gespeicherten Veröffentlichungsdatum ergänzt

### Requirement: Authentifizierte Links nicht exportieren
Links mit einem `auth`-Abfrageparameter SHALL direkt nach dem RSS-Parsing bei der Datenkonvertierung vollständig entfernt werden und MUST NOT in den konvertierten Episodendaten oder der gespeicherten Patreon-JSON-Ausgabe erscheinen. Betroffene Episoden SHALL erhalten bleiben.

#### Scenario: Audio-Link mit auth
- **WHEN** eine Episode einen Audio-Link mit `auth`-Abfrageparameter enthält
- **THEN** wird die Episode ohne das Feld `audioUrl` gespeichert und der Link erscheint nicht in der Ausgabe

#### Scenario: Link mit auth im Text
- **WHEN** eine Beschreibung oder ein Kapiteltitel einen Link mit `auth`-Abfrageparameter enthält
- **THEN** wird der gesamte Link bereits bei der Datenkonvertierung entfernt und der übrige Text bleibt erhalten

#### Scenario: Wiederholter Import
- **WHEN** ein zuvor ohne `audioUrl` gespeicherter Patreon-Eintrag erneut eingelesen wird
- **THEN** wird er als gültig akzeptiert und nicht dupliziert

### Requirement: Kapitel aus dem Patreon-Feed prüfen
Der Import SHALL erkannte Kapitel als chronologisch geordnete `chapters` mit `startSeconds` und `title` speichern. Folgen ohne erkannte Kapitel SHALL ein leeres Array erhalten.

#### Scenario: Kapitelmarken in Folge 288
- **WHEN** Folge 288 „Happy Computer Part 1“ aus dem authentifizierten Patreon-Feed importiert wird
- **THEN** stimmen Titel und Startsekunden von mindestens drei unabhängig im Original geprüften Kapitelmarken vor, innerhalb und gegen Ende der Folge mit der chronologisch sortierten JSON-Ausgabe überein, ohne private Feed-Inhalte oder Zugangsdaten einzuchecken oder zu protokollieren
