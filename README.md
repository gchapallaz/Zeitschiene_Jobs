# Lebenslauf-Zeitschiene

## Starten

Da der Browser die TSV-Datei über `fetch()` lädt, sollte die Seite über einen kleinen lokalen Webserver geöffnet werden.

```bash
cd lebenslauf-zeitschiene
python3 -m http.server 8080
```

Danach im Browser öffnen:

```text
http://localhost:8080
```

## Daten aktualisieren

Nur `data/timeline.tsv` bearbeiten. Erwartete Spalten:

```text
Column  ID  Type  CompanyName  CompanyShort  Start  End  Description  Images  URL
```

- `CompanyName`: vollständiger Firmen-/Institutionsname für den Hover
- `CompanyShort`: kurzer Name im Balken; wird bei Bedarf zusätzlich mit `…` gekürzt
- `Start` und `End`: `YYYY-MM-DD`
- leeres `End`: wird als „heute“ behandelt
- `Images`: ein Bilddateiname; ältere Dateien mit `|` werden unterstützt, verwendet wird das erste Bild
- Bilddateien: in `images/` ablegen
- `URL`: optionale externe Zieladresse; `https://` wird bei Bedarf ergänzt

## Verhalten

- Bei Überlappungen steht der Eintrag mit dem neuesten Enddatum links.
- Das Hover-Popover bleibt beim Wechsel vom Balken zum Popover kurz geöffnet.
- Ein Klick auf den Balken fixiert das Popover, bis außerhalb geklickt oder `Esc` gedrückt wird.
- Bild und vollständiger Firmenname öffnen bei vorhandener URL einen neuen Tab.
- Das Popover überdeckt bewusst einen Teil des Balkens; der linke Namensstreifen bleibt sichtbar.

## Typografie anpassen

Alle Schriftdefinitionen stehen am Anfang von `styles.css` unter `:root`:

- Firmenname auf Balken
- Hover generell
- Hover-Firmenname
- Hover-Zeitraum
- Hover-Beschreibung

## Farben

Die fünf Typfarben sind ebenfalls zentral unter `:root` definiert.
