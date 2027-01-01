# Design

## Context

Astro erzeugt eine statische Website unter dem Basispfad `/retrokompottarchiv`. Der bestehende Aggregator liest verpflichtend auch Patreon-Daten und schreibt lokale, von Git ausgeschlossene Auswertungen. Seine Regeln für Versionen, Dubletten, Kategorien und Kapitel sind bereits implementiert; das Gesamtaggregat ist für die Website nicht freigegeben.

## Goals / Non-Goals

**Goals:**

- Öffentliche Zahlen aus denselben fachlichen Regeln unabhängig von privaten lokalen Dateien erzeugen.
- Ein kleines, überprüfbares Ergebnis für das serverseitige Rendern bereitstellen.
- Bestehendes Verhalten des lokalen Gesamtaggregators erhalten.

**Non-Goals:**

- Veröffentlichung von Beitragslisten, privaten Zahlen oder Kapitelinformationen.
- Änderung von Importen, Zuordnungsregeln oder privaten Aggregationsergebnissen.
- Suche, Detailseiten, clientseitige Filter oder neue JavaScript-Abhängigkeiten.

## Decisions

### Separater öffentlicher Aggregationspfad

Eine öffentliche Auswertung liest und validiert nur RSS, YouTube-Videos, Playlists und die beiden öffentlichen Kataloge. Gemeinsame fachliche Funktionen werden aus dem bisherigen Aggregator wiederverwendet oder behutsam extrahiert; die öffentliche Verarbeitung verwendet keine Patreon-Versionen, Themen, Baselines oder lokalen Dublettenentscheidungen. Die Kapitelquelle wird nach der bestehenden Auswahlregel ausschließlich aus den öffentlichen Versionen ermittelt. Es gibt keinen Netzwerkzugriff beim Build.

Alternative: Das lokale Gesamtaggregat filtern. Das ist nicht ausreichend, weil private Versionen bereits Dublettenbildung, Kategorisierung und Kapitelquellen beeinflusst haben können. Ein direkter Aufruf des bisherigen Aggregationslaufs würde zudem private Dateien benötigen und lokale Prüfausgaben überschreiben.

### Minimale Projektion statt Gesamtaggregat

Die Verarbeitung erzeugt aus dem öffentlichen Lauf lediglich Erstellungszeitpunkt, Beitragszahl, Anzahl der YouTube-Versionen und eindeutiger Beiträge mit öffentlicher RSS-Version sowie sortierte Paare aus Name und Anzahl für die zwei Toplisten. Die Seite erhält keine Beitrags- oder Kapitellisten. Die Zählung übernimmt die Kurzvideo-Regel einschließlich der bestehenden Behandlung unbekannter Laufzeiten. Kategorien zählen eindeutige Beiträge, Rubriken einzelne Kapitelvorkommen; Zuordnungen können sich überschneiden.

Alternative: Das vollständige öffentliche Aggregat an die Seite übergeben. Das würde unnötig viele Daten in den Veröffentlichungsweg bringen und die Prüfung auf versehentliche Offenlegung erschweren.

### Statische Darstellung und Budgetprüfung

Eine Astro-Seite unter `src/pages/statistiken.astro` rendert die Projektion zur Buildzeit als semantisches, responsives HTML. Ein mit `import.meta.env.BASE_URL` oder gleichwertig basispfadgerecht erzeugter Link verbindet die bestehende Startseite mit der Übersicht. Die Darstellung benötigt keine Client-Skripte; vorhandenes Pure.css kann verwendet werden, sofern das Budget eingehalten wird.

Nach dem Produktionsbuild werden die von der Statistikseite eingebundenen CSS-Dateien und Inline-Styles jeweils gzip-komprimiert und ihre Größen in Bytes addiert; identische externe Assets werden einmal gezählt. Der Grenzwert beträgt 10.000 Bytes. Dadurch werden auch von Astro inline ausgegebene Styles berücksichtigt. Tests prüfen das tatsächliche HTML und die referenzierten Build-Artefakte statt nur die Größe einer Quelldatei.

Alternative: Nur `pure-min.css` messen. Das würde eigenes CSS und Änderungen der Build-Ausgabe übersehen.

### Fehler und Datenstand

Ungültige, fehlende oder als unvollständig markierte Pflichtdaten brechen den Build mit einer eingangsbezogenen Meldung ab. Der auf der Seite ausgewiesene Erstellungszeitpunkt kennzeichnet den Stand der aus den lokal vorhandenen Importen berechneten Statistik; er behauptet nicht, dass die Quellimporte zu diesem Zeitpunkt aktualisiert wurden.

## Risks / Trade-offs

- [Öffentliche Zahlen unterscheiden sich vom lokalen Gesamtaggregat] → Quellen und Zähleinheiten auf der Seite und im README nennen; private Entscheidungen nicht übernehmen.
- [Unbekannte Videolaufzeiten] → Die bestehende Regel beibehalten und die Zahl als berücksichtigte YouTube-Versionen beschriften, nicht als ausschließlich geprüfte Langvideos.
- [Fehlende oder unvollständige öffentliche Eingänge verhindern den Build] → Eingang und notwendige Aktualisierung ausdrücklich melden; keine veralteten Ergebnisse oder Nullwerte vortäuschen.
- [Rubriken ohne öffentliche Kapitel] → Nur vorhandene Treffer anzeigen und bei weniger als zehn nicht auffüllen.
- [CSS ändert sich durch Bundling] → Das tatsächlich ausgelieferte CSS inklusive Inline-Blöcken nach jedem geprüften Produktionsbuild messen.

## Migration Plan

Öffentlichen Aggregationspfad und Tests ergänzen, danach Seite und Startseitenlink hinzufügen und den Build samt Datenschutz- und CSS-Prüfung validieren. Die bestehenden lokalen Aggregationsdateien bleiben unverändert. Ein Rollback entfernt die neue Seite und den Link sowie den zusätzlichen Auswertungspfad; eine Datenmigration ist nicht nötig.
