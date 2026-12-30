# Design

## Context

Die bestehenden Importer sind ausführbare Node-Module und schreiben getrennte JSON-Dateien unter `src/data/`. Der Patreon-Importer lädt lokale Konfiguration über die eingebaute Node-Unterstützung für `.env`; Tests liegen unter `test/`. Die einzige bestehende Hauptspezifikation betrifft den separaten Patreon-Import.

Die auf Wunsch des Nutzers freigegebene Referenz unter `prettyOldPixel/src/shared/` enthält einen gemeinsamen YouTube-Einstieg, Quellen für Data API und anonymen Abruf sowie eine JSON-Cacheverwaltung. Untersucht wurde Revision `f2d742fff68e786f8ed7b711923ee3e74dc637ce`. Der Nutzer hat bestätigt, dass das Referenzkonto ihm gehört und die Übernahme erlaubt ist.

## Goals / Non-Goals

**Goals:**
- Vorhandene YouTube-Logik wiederverwenden und mit einem dünnen projektspezifischen CLI-Adapter integrieren.
- Beide Quellen anhand derselben Ergebnisstruktur und isolierter Tests absichern.
- Fehler und unvollständige Abrufe erkennbar halten, ohne API-Schlüssel oder andere Zugangsdaten zu veröffentlichen.

**Non-Goals:**
- Private Inhalte, OAuth-Anmeldung, Videodownloads und die Darstellung der Daten auf der Website.
- Ein zusätzlicher Vollabgleich alter Videos oder Playlists, der über die gewählte Referenzstrategie hinausgeht.

## Decisions

- **Gemeinsamer Einstieg statt zweier separater npm-Läufe:** `npm run import:youtube` lädt `.env`, verlangt `YOUTUBE_KANAL` und startet die kombinierte Synchronisation. Der Kanal wird vor Netzwerkzugriffen validiert; der Standardkanal des Ursprungsprojekts darf nicht unbemerkt verwendet werden. Alternative separate Befehle würden den abgestimmten Ablauf erschweren.
- **Vorhandene Referenzmodule statt zweiter Implementierung:** Die fünf benötigten `src/shared/`-Module aus dem genannten Repository dienen als Grundlage; ihre Schnittstellen und Pfade werden in das Projekt integriert und, wo für Anforderungen oder vorhandene Projektkonventionen nötig, angepasst. Die Module verwenden Node-Funktionen und benötigen laut Referenz keine zusätzlichen npm-Pakete. Der bestehende RSS-Importer wird nicht für das abweichende YouTube-Datenmodell verbogen.
- **Quellenwahl über optionalen Schlüssel:** Der Adapter übergibt `GOOGLE_YT_DATA_API_KEY` nur bei vorhandenem Wert. Mit Schlüssel wird ausschließlich die API verwendet, ohne Schlüssel der öffentliche Abruf. Ein API-Fehler führt nicht automatisch zu einem Quellenwechsel. Schlüssel dürfen nicht in URLs, Logs, JSON oder Tests mit echten Zugangsdaten gelangen.
- **Getrennte Archive:** `src/data/youtube-videos.json` und `src/data/youtube-playlists.json` übernehmen die Cache-Struktur der Referenz mit Kanalinformationen, Status und Zeitstempeln. Video-IDs identifizieren Videos; Playlists besitzen geordnete Einträge mit Position und Video-ID. Beide Dateien sind für Versionierung vorgesehen, `.env` bleibt ignoriert.
- **Inkrementell wie die Referenz:** Der erste vollständige Lauf paginiert die öffentlichen Uploads und Playlists; Folgeläufe laden Videodetails nur für unbekannte Video-IDs. Bei vollständigem Playlist-Cache ohne neue Videos entfällt der Playlist-Abruf. Mit neuen Video-IDs prüft der Import mögliche Playlist-Kandidaten, bis alle IDs gefunden oder die verfügbaren Playlists durchsucht sind. Dabei können auch Kandidaten ohne neues Video abgerufen werden, da ihre Zugehörigkeit erst durch den Abruf bekannt wird. Ein unvollständiger Cache löst erneut einen umfassenden Abruf aus.
- **Fortschritt und Fehler:** Zwischenergebnisse dürfen wie in der Referenz sicher über temporäre Dateien gespeichert werden. Ein Fehler muss als Fehler gemeldet werden; ein unvollständiger Lauf darf nicht als vollständig ausgegeben werden. Vorhandene Daten müssen nach einem abgebrochenen Lauf wiederverwendbar bleiben. Ein unerwartetes Antwortformat darf nicht als leerer erfolgreicher Erstimport erscheinen.
- **Tests ohne echte Geheimnisse:** Beide Quellen werden mit synthetischen HTTP-Antworten und temporären Archiven getestet. Tests prüfen Erstlauf, mehrseitige Antworten, Folgeimporte, Playlist-Reihenfolge, Fehler und Geheimhaltung. Öffentliche Live-Abrufe sind getrennt von automatisierten Tests und benötigen für den anonymen Weg keinen Schlüssel.

## Risks / Trade-offs

- [Geänderte alte Videos oder Playlists bleiben unerkannt] → Diese bewusst gewählte Referenzstrategie in der README dokumentieren; insbesondere Playlist-Änderungen ohne neue Videos und weitere Zuordnungen einer bereits gefundenen neuen ID können fehlen.
- [Anonymer Abruf hängt von inoffiziellen YouTube-Seiten und Schnittstellen ab] → Strukturänderungen und HTTP-Fehler explizit melden; begrenzte Wiederholungen und Tests für beide Modi vorsehen. Der Erstlauf kann viele Anfragen erfordern und Nutzungsbedingungen oder Rate-Limits unterliegen.
- [API-Quote oder fehlende Berechtigungen] → Fehler ohne Schlüssel melden und keinen stillen Wechsel auf eine andere Quelle durchführen. Ein API-Schlüssel gewährt keinen Zugriff auf private Inhalte.
- [Teilweise gespeicherte Dateien werden für vollständig gehalten] → Fortschrittsstatus und Wiederaufnahme testen; nur einen erfolgreich abgeschlossenen Abruf als vollständig ausweisen.
- [Privater Schlüssel gelangt in das Repository] → `.env` ignoriert lassen und nur synthetische Schlüssel in Tests verwenden; Ausgaben und Datensätze gezielt prüfen.
