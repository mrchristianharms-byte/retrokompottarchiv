# Tasks

## 1. Kapitel und Datenschutz

- [x] 1.1 RSS- und Patreon-Kapitel mit Titel und Startsekunde an ihrer jeweiligen Version übernehmen und Eingaben validieren; Tests für mehrere Versionen, fehlende Kapitel, gleiche Titel mit verschiedenen Startzeiten und ungültige Daten ausführen.
- [x] 1.2 Kapitel und abgeleitete Ausgaben auf private Links einschließlich HTML-kodierter Links bereinigen; mit gezielten Datenschutztests prüfen, dass keine Zugangsdaten in Ausgaben oder Logs erscheinen.
- [x] 1.3 Pro Beitrag `chapterSource` anhand nichtleerer Kapitellisten bestimmen: Retrokompott-RSS vor Patreon, andernfalls `null`; Tests für beide Quellen, Patreon-Fallback, keine Kapitel, nur Musik oder ungeklärte RSS-Kapitel und mehrere Versionen derselben Quelle ausführen.

## 2. Rubrikkatalog und Zuordnung

- [x] 2.1 `src/data/retrokompott-rubriken.json` aus öffentlich geprüften Titeln mit Rubriken und wiederkehrenden Unterrubriken anlegen; Retro Talk, Retro Facts und Retro Quickie/Quickies sowie weitere geprüfte Reihen abdecken und Katalogversionierung prüfen.
- [x] 2.2 Katalogstruktur, Rubrik- und Unterrubriknamen sowie Regexe validieren und Titel mit `iu` sowie HTML-Entity-Normalisierung zuordnen; Tests für Varianten, Mehrfachzuordnung, ungültige Regeln und unveränderte Beitragskategorien ausführen.
- [x] 2.3 Retro-Facts-Hauptthemen über verschiedene Beiträge und Teilbezeichnungen mit denselben Unterrubriken verbinden; fehlende Unterrubriken zur Prüfung vormerken und mit Positiv- und Negativbeispielen testen.
- [x] 2.4 Geprüfte Musik-Ausschlussregeln und die Zustände `music`, `short`, `matched` und `review` umsetzen; Tests für Musik, mehrdeutige Titel und Vorrang des Musikausschlusses ausführen.
- [x] 2.5 Unterrubrik-Auswertung um Läufe aufeinanderfolgender Folgennummern derselben Beitragsreihe ergänzen; Tests für Origin in Podcast-Folgen 101–105, abweichende Teilnummern, Lücken, mehrere Kapitel je Beitrag sowie mehrdeutige oder verschiedene Reihen ausführen, ohne Zuordnungen aus der Reihenfolge zu erfinden.
- [x] 2.6 Kapiteldauer aus der nächsten Marke beziehungsweise der Laufzeit derselben Version ermitteln; Tests für 119 und 120 Sekunden, letztes Kapitel, fehlende Laufzeit, gleiche Zeitmarken und widersprüchliche Laufzeiten ausführen und unklare Dauern zur Prüfung vormerken.

## 3. Auswertung und Pflege

- [x] 3.1 Rubrikenübersicht samt einzelnen Kapitelvorkommen und Reviewdatei ausschließlich aus der jeweils ausgewählten Kapitelquelle erzeugen; Tests für doppelte Quellen ohne doppelte Zählung, korrekte Versionsreferenzen, reproduzierbare Offline-Läufe und Folge 149 mit sieben getrennten Quickies ausführen.
- [x] 3.2 Reviewdatei und temporäre Ausgabe in `.gitignore` aufnehmen und prüfen, dass private Kapitel weder versioniert noch im Website-Build veröffentlicht werden; Katalog bleibt versionierbar.
- [x] 3.3 Pflegeanleitung für neue Rubrik-, Unterrubrik- und Musikregeln einschließlich Zwei-Minuten-Grenze, Prüfung der Reviewdatei und Interpretation aufeinanderfolgender Folgen ergänzen; beschriebene Dateinamen und Befehle gegen die Umsetzung prüfen.
- [x] 3.4 README-Glossar zu Quelle, Veröffentlichung/Version, Beitrag, Kategorie, Kapitel, Rubrik und Unterrubrik sowie ihren JSON-Feldern, der RSS-vor-Patreon-Auswahl und versionsgebundenen Zeitmarken ergänzen; Begriffe und Beispiele mit dem tatsächlichen Ergebnis abgleichen.

## 4. Integration

- [x] 4.1 Bestehende und neue Aggregator- und Importtests sowie `node --test` ausführen; prüfen, dass Kategorien, Dubletten und Baseline unverändert bleiben.
- [x] 4.2 `npm run aggregate` mit lokalen Echtdaten ausführen und Rubriken, Retro-Facts-Themen, unklare Kapitel und Musikausschlüsse stichprobenartig prüfen; keine privaten Titel veröffentlichen.
- [x] 4.3 `npm run build` ausführen und das Build-Ergebnis auf aggregierte und private Kapitelinhalte prüfen.
