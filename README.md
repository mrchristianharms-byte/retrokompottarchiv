# Retrokompottarchiv

Voraussetzungen: Node.js ab 22.23.4 und npm ab 9.6.5.

```sh
npm ci
npm run dev
```

Die Startseite ist standardmäßig unter <http://localhost:4321/retrokompottarchiv/> erreichbar. Die Quelle ist [index.astro](src/pages/index.astro); Pure.css wird lokal eingebunden.

```sh
npm run build
```

Der Build erzeugt `docs/index.html` und alle benötigten Dateien in `docs/`. Der Ordner wird nicht eingecheckt. Für GitHub Pages muss `docs/` nach dem Build als Artefakt veröffentlicht werden, zum Beispiel über GitHub Actions. Der Build ist auf den Repository-Unterpfad `/retrokompottarchiv/` eingestellt.

## Podcast-Daten importieren

```sh
npm run import:retrokompott
```

Der erste Abruf speichert alle verfügbaren Folgen samt Kapitelmarken in `src/data/retrokompott-rss-feed.json`. Weitere Abrufe senden den Änderungszeitpunkt dieser Datei als `If-Modified-Since`. Bei `304 Not Modified` wird kein Feed übertragen; liefert der Server `200 OK`, werden nur unbekannte RSS-GUIDs mit mindestens dem jüngsten gespeicherten Veröffentlichungsdatum ergänzt. Ohne neue Folgen bleibt die Datei unverändert. Der statische Build ruft den Feed nicht ab.

Für den privaten Patreon-Feed eine `.env` im Projektstamm mit `PATREON_RSS_URL=<privater RSS-Link>` anlegen und `npm run import:patreon` ausführen. Alternativ wird die vorhandene Variable `PATREON_URL` unterstützt; `PATREON_RSS_URL` hat Vorrang. Weiterleitungen werden zum Schutz des privaten Links nicht automatisch verfolgt. Die `.env` und `src/data/retrokompott-patreon-public.json` bleiben lokal und werden nicht eingecheckt oder veröffentlicht. Links mit `auth`-Parameter werden vollständig entfernt; betroffene Folgen bleiben ohne Audio-Link erhalten.

Die manuell gepflegten Themensummen in `src/data/retrokompott-patreon-themen.json` bleiben ebenfalls lokal und werden beim Import nicht automatisch aktualisiert.

## development

Wird komplett per Github Copilot und OpenSpec gemacht, Skillaufrufe direkt in VS Code.

```sh
/openspec-explore          ← optional, Idee klären
/openspec-propose ...      ← Plan erzeugen
(Dateien per Chat anpassen)
/openspec-apply-change     ← Code schreiben
/openspec-archive-change   ← fertig
```
