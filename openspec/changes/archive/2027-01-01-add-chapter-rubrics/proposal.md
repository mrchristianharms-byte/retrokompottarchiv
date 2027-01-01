# Proposal

## Why

Podcast-Importe enthalten Kapitelmarken, die im aggregierten Archiv bisher verloren gehen. Wiederkehrende gesprochene Abschnitte und ihre über mehrere Beiträge verteilten Themen lassen sich dadurch nicht gemeinsam auffinden.

## What Changes

- Kapitel mit Titel und Startzeit an der jeweiligen RSS- oder Patreon-Veröffentlichung im Aggregat erhalten; keine Kapitel oder Zeitmarken für andere Versionen erfinden.
- Pro Beitrag eine Kapitelquelle auswählen: Retrokompott-RSS hat Vorrang, Patreon dient bei fehlenden RSS-Kapiteln als Fallback. Rubrikauswertung und Überarbeitungsliste verwenden nur die ausgewählte Version.
- Einen gepflegten, vom Beitrags-Kategorienkatalog getrennten Rubriken- und Unterrubriken-Katalog mit Regeln auf Kapiteltitel einführen.
- Wiederkehrende Rubriken wie Retro Talk, Retro Facts und Retro Quickie sowie nachvollziehbare Unterrubriken und mehrteilige Retro-Facts-Themen über Beiträge hinweg zuordnen.
- Bei Unterrubriken zusätzlich aufeinanderfolgende Folgen derselben Beitragsreihe als Indiz für zusammenhängende Themenreihen auswerten, ohne allein dadurch eine Zuordnung zu erzwingen.
- Musikkapitel erhalten, aber von der Zuordnung und deren Auswertung ausschließen. Unklare Kapitel für die Prüfung sichtbar machen, statt sie als gesprochen oder Musik zu erraten.
- Kapitel unter zwei Minuten ebenfalls erhalten, aber nicht Rubriken zuordnen. Fehlende oder widersprüchliche Zeitangaben zur Prüfung ausweisen.
- Kapitelzuordnungen und eine lokale Überarbeitungsliste ausgeben; bestehende Beitragskategorien, Dublettenentscheidungen und Abdeckungsberechnung bleiben unverändert.
- Die Begriffe Quelle, Veröffentlichung/Version, Beitrag, Kategorie, Kapitel, Rubrik und Unterrubrik im README eindeutig dokumentieren; bestehende JSON-Feldnamen nicht umbenennen.

## Capabilities

### New Capabilities

- `chapter-rubrics`: Kapitel quellenbezogen erhalten und gesprochene Inhalte mit Rubriken und wiederkehrenden Unterrubriken strukturieren.

### Modified Capabilities

Keine.

## Impact

- Offline-Aggregator, Eingabeprüfung, ergänzter versionierter Regelkatalog und lokal erzeugte JSON-Ausgaben.
- Tests für Zuordnung, Quelle und Zeitmarke, Ausschlüsse, Datenschutz und bestehendes Aggregationsverhalten.
- README und Pflegeanleitung; keine Website-Anzeige, kein Audio-Download und keine Änderung der Feed-Importer geplant.
