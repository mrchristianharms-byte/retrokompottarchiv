# Design

## Context

Das Repository enthält bisher ein npm-Paket mit OpenSpec, aber keine Website oder Build-Pipeline. Die Anforderungen stehen im Vorschlag und in der Spezifikation `static-website`.

## Goals / Non-Goals

**Goals:**
- Eine einfache, reproduzierbare Grundlage ohne Serverlaufzeit oder externe Ressourcen zur Seitenlaufzeit.
- Build-Ausgabe für GitHub Pages im Repository-Unterpfad.

**Non-Goals:**
- GitHub-Pages-Einstellungen, Deployment-Automatisierung oder weitere Seiten.

## Decisions

- **Astro mit statischer Ausgabe:** Astro erstellt aus `src/pages/index.astro` die Datei `docs/index.html`; npm-Skripte rufen `astro dev` und `astro build` auf. Ein Server-Rendering-Adapter ist für eine statische Seite unnötig.
- **Pure.css über npm:** Die Seite importiert das lokale Stylesheet aus dem Paket, sodass Astro es in die Ausgabe aufnimmt. Ein CDN wäre einfacher einzubinden, widerspricht aber der eigenständigen Ausgabe.
- **GitHub-Pages-Basispfad:** Astro wird für den Repository-Unterpfad `/retrokompottarchiv/` konfiguriert; generierte Ressourcen müssen diesen Pfad berücksichtigen. Der Entwicklungsserver kann dadurch eine URL mit diesem Unterpfad ausgeben. Root-absolute Ressourcen ohne Basispfad wären bei Project Pages fehlerhaft.
- **Build-Verzeichnis:** `docs/` ist das Astro-Ausgabeverzeichnis und kann als GitHub-Pages-Quelle dienen. Der Build wird als generierte Ausgabe behandelt; die Veröffentlichung selbst bleibt außerhalb des Scopes.
- **Abhängigkeiten:** Astro und Pure.css werden über npm mit Lockfile installiert; der bestehende OpenSpec-Task bleibt unverändert. Benötigte Node-Version und Befehle werden dokumentiert.

## Risks / Trade-offs

- [Anderer Veröffentlichungsunterpfad] → Der konfigurierte Basispfad muss angepasst werden, wenn das Repository umbenannt oder die Seite unter einer anderen Basis veröffentlicht wird.
- [Externe Ressourcen durch künftige Änderungen] → Die Abnahme prüft die Netzwerkanfragen der gebauten Seite sowie die Verfügbarkeit lokaler Ressourcen.
- [Versionskompatibilität] → Bei der Installation Astro-Version und unterstützte Node-Version prüfen und dokumentieren.

## Migration Plan

Abhängigkeiten installieren, Quellen und Konfiguration hinzufügen und den Build lokal prüfen. Für ein Rollback die neuen Quellen, Konfiguration und Abhängigkeiten entfernen; bestehende OpenSpec-Dateien bleiben erhalten. GitHub Pages muss separat auf den Ordner `docs/` konfiguriert werden.
