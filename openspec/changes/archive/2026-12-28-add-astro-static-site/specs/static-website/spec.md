# Spec Delta

## Purpose

Ermöglicht die lokale Entwicklung und statische Bereitstellung einer eigenständigen Website über GitHub Pages.

## ADDED Requirements

### Requirement: Statische Startseite erzeugen
Das Projekt SHALL mit `npm run build` eine statische Startseite unter `docs/index.html` erzeugen, die den Text „Hello World“ sichtbar darstellt.

#### Scenario: Erfolgreicher Build
- **WHEN** nach der Installation der Abhängigkeiten `npm run build` ausgeführt wird
- **THEN** endet der Befehl erfolgreich und `docs/index.html` enthält die Startseite mit „Hello World“

### Requirement: Lokale Entwicklung
Das Projekt SHALL mit `npm run dev` einen lokalen Entwicklungsserver für die Startseite bereitstellen.

#### Scenario: Entwicklungsserver starten
- **WHEN** nach der Installation der Abhängigkeiten `npm run dev` ausgeführt wird
- **THEN** startet der Server und die angezeigte lokale URL liefert die Hello-World-Startseite

### Requirement: Eigenständige Seitenausgabe
Die generierte Seite SHALL Pure.css lokal verwenden und beim Laden keine Ressourcen von externen Diensten oder Domains benötigen.

#### Scenario: Laden ohne externe Ressourcen
- **WHEN** die generierte Startseite mit deaktiviertem externem Netzwerkzugriff über einen lokalen Webserver geöffnet wird
- **THEN** werden der Seiteninhalt und die Pure.css-Gestaltung ohne externe Netzwerkanfragen geladen

### Requirement: GitHub-Pages-Unterpfad
Die Build-Ausgabe SHALL unter dem GitHub-Pages-Repository-Unterpfad funktionieren, einschließlich aller für die Darstellung benötigten lokalen Ressourcen.

#### Scenario: Startseite unter Repository-Unterpfad
- **WHEN** der Inhalt von `docs/` unter `/retrokompottarchiv/` ausgeliefert und die Startseite aufgerufen wird
- **THEN** werden die Startseite und ihre lokalen Ressourcen erfolgreich geladen
