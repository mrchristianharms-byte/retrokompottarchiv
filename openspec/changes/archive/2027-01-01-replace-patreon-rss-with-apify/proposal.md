# Proposal

## Why

Der bisherige private Patreon-RSS-Feed bildet nicht alle öffentlich gelisteten Patreon-Posts ab. Ein neuer Apify-Import soll den lokalen Bestand vollständig neu aufbauen und anschließend aktuell halten.

## What Changes

- **BREAKING:** Patreon-RSS-Import, Konfiguration, Rückfülllauf und zugehörige Spezifikation vollständig ersetzen; den alten RSS-Datenbestand nicht migrieren oder als Apify-Daten interpretieren. Der öffentliche Retrokompott-RSS-Import bleibt erhalten.
- Den Actor `solidcode/patreon-scraper` asynchron starten, seinen Abschluss überwachen und dessen Dataset seitenweise abrufen. Der Erstlauf fordert alle verfügbaren Posts an; spätere Läufe rufen zunächst die neuesten 20 ab.
- Bei fehlender Überschneidung mit dem bestehenden Apify-Bestand automatisch einen zusätzlichen vollständigen Actor-Lauf starten, sofern das verbleibende accountweite Monatsbudget ausreicht. Das Budget von 5 USD je Abrechnungszyklus wird über `APIFY_LIMIT_PER_MONTH` konfiguriert und nicht für jeden Lauf neu angesetzt.
- Alle öffentlich gelisteten Post-Typen einschließlich öffentlich sichtbarer Teaser von Mitglieder-Posts lokal speichern; `isPublic` und `isPaid` separat erhalten und Beiträge anhand der Post-ID ergänzen oder aktualisieren. Nicht öffentliche Inhalte werden mit einem Hinweis auf die erforderliche Patreon-Freischaltung gekennzeichnet.
- Lokale Aggregation, Kapitelverarbeitung und bestehende manuelle Entscheidungen an die neue Quelle anpassen, ohne Daten oder Identitäten aus dem alten Feed zu übernehmen. Veraltete Entscheidungen und Datenstände sichtbar machen.
- Die öffentliche Statistik bleibt unverändert und verwendet weiterhin keine Patreon-Daten.

## Capabilities

### New Capabilities

- `patreon-apify-import`: Asynchroner, paginierter Erst- und inkrementeller Folgeimport öffentlich sichtbarer Patreon-Posts über Apify.

### Modified Capabilities

- `patreon-rss-import`: Alle bisherigen Anforderungen entfernen und die obsolet gewordene Capability stilllegen.
- `content-aggregation`: Patreon-Posts statt Patreon-RSS-Episoden verarbeiten und den Neustart ohne Datenmigration berücksichtigen.
- `chapter-rubrics`: Kapitel ausschließlich anhand tatsächlich verfügbarer Daten verarbeiten; ehemalige RSS-Patreon-Kapitel werden nicht übernommen.

## Impact

- Betroffen sind Patreon-Importer und -Tests, npm-Skript, lokale ignorierte Daten, Aggregation und README. Der gemeinsame RSS-Code bleibt für den öffentlichen Feed bestehen.
- Externe Abhängigkeit sind die Apify Actor-, Dataset- und Account-Limits-APIs mit `APIFY_TOKEN` und `APIFY_LIMIT_PER_MONTH` aus der lokalen Umgebung. Das accountweite Apify-Limit muss ebenfalls passend eingestellt sein. Es werden ausschließlich öffentlich zugängliche Post-Daten angefordert; Zugangsbeschränkungen werden nicht umgangen.
- Der bisherige lokale Patreon-Bestand und daraus abgeleitete Kapitel werden nicht übernommen. Die tatsächliche Zahl und Vollständigkeit der importierbaren Posts hängen vom Actor, seinen Grenzen und dem Quellbestand ab; die genannten 1.806 Posts sind ein aktueller Anhaltspunkt, keine permanente Konstante.
