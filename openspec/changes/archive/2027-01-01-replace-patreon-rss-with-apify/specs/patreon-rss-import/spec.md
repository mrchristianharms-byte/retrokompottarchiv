# Spec Delta

## REMOVED Requirements

### Requirement: Patreon-Import mit lokaler URL starten
**Reason**: Der private Patreon-RSS-Import wird vollständig durch den Apify-Import ersetzt.

**Migration**: Keine Datenmigration. `npm run import:patreon` verwendet künftig `APIFY_TOKEN` und den neuen Actor.

### Requirement: Getrennten lokalen Patreon-Datensatz pflegen
**Reason**: Der RSS-basierte Episodenbestand wird verworfen und nicht mehr als Patreon-Quelle verwendet.

**Migration**: Einen neuen lokalen Bestand ausschließlich aus einem vollständigen Apify-Lauf aufbauen.

### Requirement: Authentifizierte Links nicht exportieren
**Reason**: Die RSS-spezifische Konvertierung entfällt mit dem Importer.

**Migration**: Der neue Apify-Import schützt gespeicherte Daten und Ausgaben eigenständig vor Zugangsdaten und authentifizierten Links.

### Requirement: Kapitel aus dem Patreon-Feed prüfen
**Reason**: Der Patreon-RSS-Feed und seine Kapitel werden nicht mehr importiert.

**Migration**: Keine Kapitel übernehmen oder erfinden; nur tatsächlich verfügbare Kapitel anderer Quellen verwenden.
