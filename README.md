# Lebenslauf-Zeitschiene für Google Sites

Dieses Paket enthält zwei Ansichten:

- `index.html`: vollständige Vorschauseite mit Überschrift
- `timeline.html`: reduzierte Einbettungsseite nur mit der Zeitschiene

Für Google Sites verwendest du **`timeline.html`**.

## Ordnerstruktur

```text
lebenslauf-zeitschiene-google-sites/
├── index.html
├── timeline.html
├── styles.css
├── script.js
├── data/
│   └── timeline.tsv
└── images/
    ├── Logo_Amenti.png
    └── ...
```

## Auf GitHub Pages aktualisieren

1. Entpacke das ZIP.
2. Lade alle Dateien und Ordner in dein bestehendes GitHub-Repository.
3. Lege deine Bilddateien im Ordner `images/` ab. Bereits vorhandene Bilder beim Aktualisieren nicht löschen.
4. Warte, bis GitHub Pages die Änderungen veröffentlicht hat.

Die Einbettungsadresse lautet anschließend ungefähr:

```text
https://DEIN-BENUTZERNAME.github.io/DEIN-REPOSITORY/timeline.html
```

## In Google Sites einbetten

1. Google Sites öffnen.
2. `Einfügen` → `Einbetten` → `URL`.
3. Die URL zu `timeline.html` einfügen.
4. Das Element auf die volle verfügbare Breite ziehen.
5. Die Höhe so einstellen, dass keine innere vertikale Scrollleiste erscheint.
6. Google Site veröffentlichen.

## TSV aktualisieren

Bearbeite nur `data/timeline.tsv`.

Erwartete Spalten:

```text
Column  ID  Type  CompanyName  CompanyShort  Start  End  Description  Images  URL
```

- `CompanyName`: vollständiger Name im Hover
- `CompanyShort`: kurzer Name auf dem Balken
- `Start`, `End`: Format `YYYY-MM-DD`
- leeres `End`: wird als `heute` behandelt
- `Images`: genau ein Bilddateiname; ältere Werte mit `|` funktionieren, verwendet wird nur das erste Bild
- `URL`: unsichtbares Linkziel für Bild und Firmenname; `https://` wird automatisch ergänzt

## Verhalten

- Neueste Daten stehen oben.
- Balkenlängen entsprechen dem Zeitraum.
- Alle Balken haben dieselbe Breite.
- Bei Überschneidungen liegt der Eintrag mit dem neuesten Enddatum weiter links.
- Das Popover bleibt beim Wechsel vom Balken zum Popover geöffnet.
- Ein Klick auf einen Balken fixiert das Popover; `Esc` oder ein Klick außerhalb schließt es.
- Bild und Firmenname öffnen die URL in einem neuen Tab.
- Das Popover beginnt leicht rechts vom linken Namensstreifen des Balkens.

## Gestaltung ändern

Alle wichtigen Einstellungen stehen am Anfang von `styles.css` in `:root`, unter anderem:

- Balkenbreite und Abstände
- Pixel pro Monat und damit die Gesamthöhe
- Farben nach Typ
- Firmenname auf dem Balken
- Hover-Schrift generell
- Firmenname, Zeitraum und Beschreibung im Hover
- Popover-Breite und sichtbarer Namensstreifen

## Lokal testen

Die TSV-Datei wird mit `fetch()` geladen. Starte daher einen lokalen Webserver:

```bash
cd lebenslauf-zeitschiene-google-sites
python3 -m http.server 8080
```

Vollansicht:

```text
http://localhost:8080/index.html
```

Einbettungsansicht:

```text
http://localhost:8080/timeline.html
```
