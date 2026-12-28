# Proposal

## Why

Das Projekt benötigt eine einfache Grundlage, um eine statische Website lokal zu entwickeln und über GitHub Pages bereitzustellen.

## What Changes

- Astro erzeugt eine statische Hello-World-Startseite als `docs/index.html`.
- Pure.css wird lokal eingebunden; die erzeugte Seite benötigt keine externen Ressourcen.
- npm-Befehle ermöglichen Entwicklung und Build.
- Die Ausgabe funktioniert auch unter dem Repository-Unterpfad von GitHub Pages.

## Capabilities

### New Capabilities

- `static-website`: Lokale Entwicklung und Erzeugung einer eigenständigen statischen Website für GitHub Pages.

### Modified Capabilities

Keine.

## Impact

- Neue Astro-Konfiguration und Seitenquelle sowie Anpassungen an npm-Paketdateien.
- Neue Abhängigkeiten für Astro und Pure.css; bestehender OpenSpec-Befehl bleibt erhalten.
- Build-Ausgabe liegt in `docs/`; die Einrichtung oder Automatisierung des GitHub-Pages-Deployments ist nicht Teil dieser Änderung.
