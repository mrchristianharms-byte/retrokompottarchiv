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

## YouTube-Metadaten importieren

In der lokalen `.env` `YOUTUBE_KANAL=<YouTube-Handle-oder-Kanal-URL>` und für den bevorzugten Abruf über die offizielle YouTube Data API `GOOGLE_YT_DATA_API_KEY=<API-Schlüssel>` setzen. Die `.env` wird nicht eingecheckt. Ohne Schlüssel werden als Alternative öffentliche YouTube-Seiten verwendet; nach einem API-Fehler erfolgt kein automatischer Wechsel.

```sh
npm run import:youtube
```

Für den anonymen Fallback den Schlüssel beim Aufruf ausdrücklich leer setzen:

```sh
GOOGLE_YT_DATA_API_KEY='' npm run import:youtube
```

Der Import speichert öffentliche Videometadaten in `src/data/youtube-videos.json` und Playlists mit Videozuordnungen in `src/data/youtube-playlists.json`. Die JSON-Dateien können versioniert werden. Weitere Läufe laden Details nur für neue Video-IDs. Ohne neue Videos werden Playlists nicht erneut abgerufen; mit neuen Videos werden Playlist-Kandidaten durchsucht, bis die IDs gefunden sind. Dadurch können Änderungen älterer Videos, unabhängige Playlist-Änderungen und weitere Playlist-Zuordnungen eines bereits gefundenen Videos fehlen. Die anonyme Quelle verwendet inoffizielle YouTube-Schnittstellen und kann sich ändern oder Anfragen begrenzen.

## development

Wird komplett per Github Copilot und OpenSpec gemacht, Skillaufrufe direkt in VS Code.

```sh
/openspec-explore          ← optional, Idee klären
/openspec-propose ...      ← Plan erzeugen
(Dateien per Chat anpassen)
/openspec-apply-change     ← Code schreiben
/openspec-archive-change   ← fertig
```
