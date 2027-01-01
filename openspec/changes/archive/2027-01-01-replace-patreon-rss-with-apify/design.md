# Design

## Context

Der bisherige Importer schreibt RSS-Episoden mit `guid` in `retrokompott-patreon-public.json`; der Aggregator verlangt Titel und Datum und bildet `patreon:<guid>` als Versionsschlüssel. Kapitel, manuelle Entscheidungen und ein bestätigter Datenstand können sich darauf beziehen. Die öffentliche Statistik verwendet bereits ausschließlich RSS- und YouTube-Daten.

Der Actor liefert Creator und Posts; ein Dataset enthält nur, was der Actor zuvor gesammelt hat. `maxResults: 1` begrenzt Creator, nicht Posts. Ein höherer Dataset-Offset kann keinen auf 20 Posts begrenzten Actor-Lauf vervollständigen. Siehe Proposal für die fachlichen Ziele.

### Beobachtete Actor-Antwort

Eine vom Betreiber bereitgestellte synchrone Stichprobe mit `maxPostsPerCreator: 10` enthält einen `recordType: "creator"` und zehn `recordType: "post"`-Objekte. Die folgenden Typen beschreiben nur diese Stichprobe, nicht alle möglichen Actor-Antworten:

| Post-Felder | Beobachtete Typen |
|---|---|
| `recordType`, `id`, `creatorVanity`, `creatorId`, `title`, `publishedAt`, `url`, `postType`, `thumbnailUrl` | String |
| `isPaid`, `isPublic` | Boolean |
| `patronCount` | Zahl oder `null` |
| `commentCount`, `likeCount` | Zahl |
| `teaserText`, `content` | String oder `null` |

Alle zehn Posts waren vom Typ `podcast` und nach `publishedAt` absteigend sortiert. Acht hatten `isPublic: false`; alle zehn hatten `isPaid: false`. Die Merkmale sind unabhängig und dürfen nicht ineinander umgerechnet werden. Laut Betreiber ist bei `isPublic: true` der Post-Inhalt auf Patreon öffentlich; bei `isPublic: false` ist die Post-Seite aufrufbar, der Inhalt erfordert aber eine entsprechende Freischaltung für Mitglieder. `teaserText` war bei sieben, `content` bei acht Posts `null`. Die Stichprobe belegt weder, dass andere Typen oder Feldwerte ausgeschlossen sind, noch dass der Actor stets tatsächlich die neuesten Posts auswählt.

Die separate asynchrone Startantwort zeigte zunächst `READY`, eine `defaultDatasetId` und eine `posts`-Ansicht im `output`. Sie belegt nicht den Abschluss dieses Laufs. Die anschließenden Paginierungsversuche verwendeten einen Platzhalter statt einer Dataset-ID und schlugen fehl; eine funktionierende Post-Ansicht oder vollständige Paginierung ist damit nicht nachgewiesen. Token, signierte URLs, konkrete IDs und Post-Inhalte werden nicht als Beispiele oder Testdaten übernommen.

## Goals / Non-Goals

**Goals:**
- Einen nachvollziehbaren, wiederholbaren lokalen Import mit atomarer Bestandsaktualisierung und sichtbaren Integritätsgrenzen ermöglichen.
- Alle öffentlich gelisteten Post-Typen ohne erfundene Metadaten in die bestehende lokale Aggregation integrieren.

**Non-Goals:**
- Alte Patreon-RSS-Daten, Kapitel, IDs oder Entscheidungen migrieren.
- Geschützte Inhalte abrufen oder Patreon-Daten auf der Website veröffentlichen.
- Aus der Anzahl der Dataset-Einträge allein garantierte Vollständigkeit gegenüber Patreon ableiten.

## Decisions

### Getrennter Apify-Bestand und expliziter Neustart

Die neue, git-ignorierte Datei `src/data/retrokompott-patreon-posts.json` besitzt ein eigenes, validierbares Format und speichert Posts mit Apify-ID, verfügbaren Metadaten einschließlich Creator-Bezug und Zählern, `postType`, `isPublic`, `isPaid`, sichtbarem `content` und `teaserText`. Eine öffentliche Patreon-Post-URL ohne Zugangsdaten oder Signatur ist kein privater Link und bleibt lokal erhalten; dasselbe gilt für entsprechende Vorschaubild-URLs. Aus der öffentlichen URL wird nicht auf die Zugänglichkeit des gesamten Post-Inhalts geschlossen. `null` und fehlende optionale Werte bleiben unbekannt; authentifizierte oder signierte Links werden vor dem Speichern entfernt. Der Import liest die alte RSS-Datei niemals ein; ihre vorhandenen Inhalte werden beim Umstieg verworfen, nicht konvertiert. Andere lokale Dateien werden nicht pauschal gelöscht.

Ein eigener Dateiname verhindert, dass ein vorhandener RSS-Bestand versehentlich als initialisierter Apify-Bestand gilt. Eine beschädigte neue Datei ist ein Fehler, kein Anlass für einen vermeintlichen Erstlauf. Tests bilden die beobachteten nullable Felder und unabhängigen Sichtbarkeitswerte mit künstlichen, nicht sensitiven Importer-Testdaten ab. Ungeklärte oder ungültige Daten dürfen nicht still verworfen werden.

### Asynchrone Läufe und Dataset-Seiten

Der Import startet den Actor asynchron mit `startUrls`, `includePosts: true`, `maxResults: 1` und `maxPostsPerCreator: 0` für einen Vollabruf beziehungsweise `20` für einen regulären Abruf. Das positive accountweite Budget in USD steht in `APIFY_LIMIT_PER_MONTH` und beträgt laut Vorgabe 5 USD je Apify-Abrechnungszyklus, nicht je Lauf. Vor jedem Actor-Start fragt der Import über [`GET /v2/users/me/limits`](https://docs.apify.com/api/v2/users-me-limits-get) `monthlyUsageCycle`, `current.monthlyUsageUsd` und `limits.maxMonthlyUsageUsd` ab. Er berechnet das verbleibende Budget und übergibt höchstens diesen Betrag als [`maxTotalChargeUsd`](https://docs.apify.com/api/v2/actors-runs-post). Der Status wird bis zum erfolgreichen Abschluss überwacht; Fehler, Timeout und erkennbare Limit-Abbrüche führen zu einem expliziten Fehler.

Der Abrechnungszyklus stammt von Apify und wird nicht als Kalendermonat angenommen. Ist der Verbrauch unlesbar, unvollständig oder nicht aktuell genug, startet kein Lauf. Für einen automatischen Nachlauf werden Verbrauch und Zyklus erneut abgerufen; solange die Kosten des ersten Laufs noch nicht verlässlich berücksichtigt sind, wird kein weiterer Lauf gestartet. Reicht das Budget nicht oder erlaubt der Actor kein entsprechend kleines Lauf-Limit, bleibt der Bestand unverändert und die Lücke wird gemeldet. Die Variable allein setzt keine Account-Grenze: Vor einem Lauf muss das in Apify konfigurierte `maxMonthlyUsageUsd` höchstens dem Budget entsprechen; andernfalls wird eine manuelle Anpassung in der Apify Console verlangt. Der Import verändert keine Account-Einstellungen.

Die Account-Grenze ist die maßgebliche Schutzmaßnahme gegen parallele oder externe Nutzung. Eine Momentaufnahme und das laufbezogene Limit allein können Kosten anderer Dienste, verzögerte Verbuchung oder gleichzeitig gestartete Actors nicht zuverlässig begrenzen. Auch Dataset-Zugriffe und Speicherung können Verbrauch verursachen; eine absolute punktgenaue Kostengarantie wird nicht behauptet. Siehe [Apify Billing](https://docs.apify.com/account/billing) und [Usage Limits](https://docs.apify.com/account/subscriptions).

Erst danach wird das zum Lauf gehörige Dataset mit Offset und Limit vollständig gelesen. Der Actor nennt `view=posts` im Run-Output; deren tatsächliches Filter- und Paginierungsverhalten muss unabhängig geprüft werden. `recordType` unterscheidet Posts und Creator; Creator zählen nicht als Posts. Paginierungsmetadaten, Seitengrößen und IDs werden auf Widersprüche geprüft. Alle Seiten eines erfolgreichen 20-Post-Laufs werden ebenfalls gelesen. Die Eigenschaft, dass der begrenzte Actor-Lauf tatsächlich die neuesten Posts liefert, muss anhand des Actor-Vertrags überprüft werden; andernfalls darf der Import diese Garantie nicht still behaupten.

Alternative: synchroner Actor-Endpunkt und Dataset-Abruf nur der ersten Seite. Dies begrenzt die Laufzeit und übersieht bei großen Beständen Daten.

### Inkrementelle Aktualisierung und Lückenerkennung

Nur ein vollständig validierter Apify-Bestand ermöglicht den regulären Abruf der neuesten 20 Posts. Post-IDs sind Upsert-Schlüssel: neu gelieferte Felder aktualisieren bekannte Posts, noch nicht abgerufene Bestands-Posts bleiben erhalten. Hat ein reguläres, nicht leeres Ergebnis keine gemeinsame Post-ID mit dem Bestand, löst dies bei ausreichendem und nachweisbarem Restbudget einen weiteren Actor-Lauf für alle Posts aus; ein leerer unerwarteter Abruf ist ein Fehler. Der vollständige Nachlauf und der erste Abruf werden mit dem Bestand zusammengeführt und erst nach vollständiger Prüfung atomar gespeichert. Schlägt einer der erforderlichen Schritte fehl, bleibt der ursprüngliche Bestand unverändert.

Ein ausdrücklicher Vollabruf soll auch unabhängig von einer Lücke ausführbar sein, damit ältere Änderungen oder unklare Vollständigkeit später überprüft werden können. Ein Vollabruf darf nicht aus Abwesenheit eines Posts dessen Löschung ableiten. Alternative: automatisch lediglich Dataset-Seiten nachladen; das kann keine Posts liefern, die der 20-Post-Actor-Lauf nie gesammelt hat.

### Aggregation und bestehende Schutzgrenze

Der Aggregator liest das neue Post-Format und verwendet einen eigenständigen Versionsschlüssel `patreon-apify:<id>` statt des alten `patreon:<guid>`. Jede Patreon-Version enthält ihre öffentliche Post-URL, sofern verfügbar, und den Zugangsstatus aus `isPublic`. Bei `false` wird an der Version der Hinweis „Inhalt auf Patreon nur für berechtigte Mitglieder zugänglich“ ausgegeben; bei `true` entfällt der Hinweis, bei fehlendem oder unbekanntem Status wird keine öffentliche Zugänglichkeit behauptet. `isPaid` bleibt unabhängig. Der Hinweis gilt nur für die betroffene Patreon-Version, nicht pauschal für andere Versionen desselben Beitrags.

Alte gleichlautende GUIDs dürfen keine bestehenden Merge-Entscheidungen auf neue Posts übertragen. Betroffene Referenzen werden als veraltet ausgewiesen; ein bestätigter Datenstand mit alten Patreon-Schlüsseln muss vor einer verlässlichen Auswertung neuer Beiträge ausdrücklich neu bestätigt werden. Andere manuell gepflegte Entscheidungen bleiben erhalten.

Vorhandene Titel und Daten können für die bestehenden konservativen Zuordnungs- und Kategorieregeln verwendet werden. Fehlende Titel oder Daten bleiben unbekannt; ein Post ohne hinreichende Merkmale bleibt eigenständig und wird gegebenenfalls als unzugeordnet ausgewiesen. Weder Laufzeiten noch Kapitel oder Medientypen werden aus fehlenden Angaben erfunden. Kapitel werden nur verwendet, wenn die neue Quelle sie tatsächlich mit gültigen Zeitmarken liefert; Retrokompott-RSS behält Vorrang. Die Zugangskennzeichnung gilt zunächst für die lokale Aggregation; die öffentlichen Statistik-Eingaben und ihr Build bleiben ohne Patreon-Daten.

### Stilllegung der alten Capability

Die vier RSS-Anforderungen werden im Delta entfernt. `retire_capabilities: true` in der Change-Metadatei erlaubt OpenSpec bei der späteren Synchronisierung beziehungsweise Archivierung, die danach leere Hauptspec vollständig zu entfernen. Die neue Capability erhält eine eigene Hauptspec. Historische archivierte Changes bleiben unverändert.

## Risks / Trade-offs

- **[Quellumfang]** Actor-Schutzgrenzen oder Kostenlimits können einen Vollabruf verkürzen → erkennbare Abbrüche als Fehler behandeln; ansonsten nur vollständig paginiertes Dataset bestätigen und nicht belegte Quellvollständigkeit ausdrücklich melden. Die etwa 1.806 Posts dienen als veränderlicher Vergleichswert.
- **[Kosten]** Andere Apify-Nutzung, verzögerte Verbuchung oder ein automatischer Nachlauf können das Monatsbudget beanspruchen → Account-Limit bei Apify setzen, vor jedem Lauf aktuellen Gesamtverbrauch prüfen, das Lauf-Limit auf das verbleibende Budget begrenzen und bei unklaren Daten keinen Lauf starten. Einmalige Abfrage und Lauf-Limit allein garantieren keine strikte accountweite Obergrenze.
- **[Lücken]** Ein 20-Post-Abruf erkennt weder Änderungen an älteren Posts noch garantiert er historische Vollständigkeit → gelegentlichen ausdrücklichen Vollabruf ermöglichen und diese Grenze dokumentieren.
- **[Datenverlust]** Der Neuaufbau verwirft die alten Patreon-RSS-Kapitel und kann alte Entscheidungen und Abdeckungsmessungen ungültig machen → vor dem Umstieg dokumentieren, veraltete Referenzen melden und keine fremden lokalen Dateien automatisch löschen.
- **[Sichtbare Inhalte]** Öffentliche Teaser können personenbezogene Angaben oder Links enthalten → lokal halten, niemals im öffentlichen Build verarbeiten und Zugangsdaten beziehungsweise authentifizierte Links vor dem Speichern entfernen.

## Migration Plan

1. Neuen Importer, neue Datenvalidierung und Aggregationsanpassungen mit isolierten Tests bereitstellen; den bisherigen öffentlichen RSS-Import unverändert lassen.
2. Patreon-RSS-Importer, spezifische Tests, Skriptoptionen und Dokumentation ersetzen. Den konkreten alten Patreon-RSS-Datenbestand verwerfen, aber keine anderen lokalen Daten ungefragt entfernen oder transformieren.
3. Einen vollständigen Apify-Import ausdrücklich starten, Dataset- und Postzahlen einschließlich Unsicherheit prüfen und erst danach lokal aggregieren. Veraltete Entscheidungen prüfen und den Datenstand bei Bedarf ausdrücklich neu bestätigen.
4. Bei einem Rollback den vorherigen Programmstand und gegebenenfalls eine vom Betreiber zuvor gesicherte alte lokale Datei wiederherstellen; kein automatisches Downgrade oder Vermischen beider Datenformate.
