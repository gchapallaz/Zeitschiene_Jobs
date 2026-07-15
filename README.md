# Lebenslauf-Zeitschiene – Dark / Google Sites

Dieses Paket enthält zwei Ansichten derselben TSV-gesteuerten Zeitschiene:

- `index.html`: normale Vorschauseite mit diskreten Scrollbars
- `timeline.html`: reduzierte Einbettungsseite für Google Sites ohne sichtbare Scrollbars

## Dateien

```text
lebenslauf-zeitschiene-dark-google-sites/
├── index.html
├── timeline.html
├── styles.css
├── script.js
├── data/
│   └── timeline.tsv
└── images/
    └── README.txt
```

## Lokal testen

```bash
cd lebenslauf-zeitschiene-dark-google-sites
python3 -m http.server 8080
```

Danach öffnen:

- `http://localhost:8080/index.html`
- `http://localhost:8080/timeline.html`

Die Dateien müssen über einen Webserver geöffnet werden. Ein direktes Öffnen mit `file://` kann das Laden der TSV verhindern.

## In Google Sites einbetten

Verwende die veröffentlichte URL von `timeline.html`, zum Beispiel:

```text
https://DEIN-NAME.github.io/DEIN-REPOSITORY/timeline.html
```

Stelle den Einbettungsbereich in Google Sites ungefähr auf **2100–2200 px Höhe**. Dadurch passt die aktuelle Zeitschiene ohne sichtbare interne Scrollbar. Wenn du `--timeline-pixels-per-month` oder den abgedeckten Zeitraum änderst, muss die Einbettungshöhe eventuell angepasst werden.

## Farben und Transparenz ändern

Alle Grundfarben stehen am Anfang von `styles.css`:

```css
--color-self-employed: #BAAC86;
--color-study: #8686BA;
--color-internship: #6F6F9A;
--color-job: #BA86A5;
--color-civil-service: #829A6F;
```

Die gemeinsame Transparenz aller Balken wird hier eingestellt:

```css
--timeline-bar-opacity: 80%;
```

Die Kontur verwendet automatisch dieselbe Grundfarbe ohne Transparenz. Der farbige Glanz wird über diese beiden Werte gesteuert:

```css
--timeline-bar-glow-opacity: 24%;
--timeline-bar-hover-glow-opacity: 42%;
```

## Hover-Bild

Pro TSV-Zeile wird genau das erste Bild aus `Images` verwendet. Das Layout ist für ungefähr **315 × 85 px** optimiert. Bild und Firmenname öffnen die URL aus der Spalte `URL` in einem neuen Tab.

## Datumsformat

Im Hover wird der Zeitraum als `MM.YYYY – MM.YYYY` ausgegeben. Bei laufenden Einträgen erscheint `MM.YYYY – heute`.

## Daten aktualisieren

Ändere nur:

```text
data/timeline.tsv
```

und lade neue Logos nach:

```text
images/
```
