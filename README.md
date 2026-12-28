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

Der Build erzeugt `docs/index.html` und alle benötigten Dateien in `docs/`. Für GitHub Pages die erzeugten Dateien in den Veröffentlichungsbranch übernehmen und `/docs` als Quellordner auswählen. Der Build ist auf den Repository-Unterpfad `/retrokompottarchiv/` eingestellt.

## development

Wird komplett per Github Copilot und OpenSpec gemacht.

```sh
/openspec-explore          ← optional, Idee klären
/openspec-propose ...      ← Plan erzeugen
(Dateien per Chat anpassen)
/openspec-apply-change     ← Code schreiben
/openspec-archive-change   ← fertig
```
