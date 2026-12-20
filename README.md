# MW4 Warzone – Waffen-Konfigurator

Ein 3D-Waffen-Konfigurator im Browser für **MW4 Warzone (Season 1 Reloaded, Datenstand 20.12.2026)**.
Waffe wählen, Aufsätze an die Montagepunkte stecken, Meta-Builds laden, Freischaltstufen nachschlagen
und Tarnungs-Fortschritt abhaken.

## Starten

Die Seite lädt JSON- und GLB-Dateien per `fetch` und braucht deshalb einen Webserver
(per Doppelklick auf `index.html` funktioniert es nicht):

```bash
python3 -m http.server 8000
# dann http://localhost:8000 öffnen
```

Alternativ läuft das Repo ohne Build-Schritt auf GitHub Pages (Quelle: Branch, Ordner `/`).
three.js liegt lokal unter `vendor/`, es wird kein CDN gebraucht.

### Einzelne HTML-Datei

`mw4-konfigurator.html` enthält CSS, JavaScript und three.js in einer Datei und lässt sich direkt
per Doppelklick öffnen, auch ohne Webserver. Modelle, Bilder und JSON lädt sie aus diesem öffentlichen
Repo (`raw.githubusercontent.com`, festgelegt auf einen Commit), sie braucht also Internet.
Neu erzeugen nach Änderungen an `app/`:

```bash
npm install esbuild
python3 tools/build_standalone.py --esbuild node_modules/.bin/esbuild
```

## Funktionen

- **Waffenliste** mit Suche, Kategorie-Filter und Meta-Platzierungen (Fernkampf, Nahkampf, Sniper, Sniper-Support).
- **3D-Ansicht** (drehen, zoomen, verschieben). Aufsätze werden an die `Socket_*`-Knoten des Waffenmodells
  gehängt, die passenden `Default_*`-Teile werden ausgeblendet. Versatz und Skalierung kommen aus `manifest.json`.
- **Aufsätze je Slot** mit Vorschaubild, Freischaltstufe und Hinweisen (Meta, ungeprüft, abweichende Stufe, Event).
  Zu jedem Aufsatz steht, über welche anderen Waffen er sich ebenfalls freischalten lässt (`Freischaltungen.json`).
- **Apex-Sperren:** Ist ein Apex-Aufsatz gewählt, werden die laut Daten gesperrten Slots deaktiviert.
- **Builds:** Meta-Builds mit Build-Code (kopierbar) und Stufen, mit einem Klick in 3D laden.
- **Tarnungen:** Militär-, Spezial- und Gold-Tarnung je Waffe abhaken (wird im Browser gespeichert).
- **Daten:** Werte aus den Patchnotes (Schaden/Reichweite, ADS, Mündungsgeschwindigkeit) und Quellen.
- **Teilen:** Waffe und Aufsätze stehen in der URL (`#w=…&a=…`), „Link kopieren“ teilt den Build.
- **Übersichten:** alle Übersichtsbilder (Waffen, Builds, Aufsätze je Kategorie) als Galerie.

## Aufbau

```
index.html          Einstieg
app/main.js         Daten laden, Oberfläche, Zustand
app/viewer.js       3D-Ansicht (three.js)
app/styles.css      Gestaltung
mw4-konfigurator.html  Einzeldatei-Version (erzeugt von tools/build_standalone.py)
vendor/three/       three.js 0.187 (MIT-Lizenz)
data/               Datenpaket (unverändert aus den vier ZIPs MW4-1 … MW4-4)
```

### Datenpaket `data/`

| Pfad | Inhalt |
| --- | --- |
| `manifest.json` | 37 Waffenmodelle mit erlaubten Aufsätzen je Socket, Versatz/Skalierung, Presets; Katalog der 703 Aufsätze |
| `MW4-Warzone.json` | Waffenwerte, Slots, Apex und Sperren, Meta-Builds, Tarnungs-Aufgaben, Meta-Ranking, Patchwerte, Quellen |
| `Freischaltungen.json` | Je Aufsatz alle Freischaltwege (Waffe + gemeldete Stufe) |
| `Aufsaetze.csv` | Dieselben Zuordnungen als Tabelle (Semikolon, UTF-8) |
| `Weapons/*.glb`, `Previews/*.png` | Waffenmodelle und Vorschaubilder |
| `Parts/*.glb`, `PartPreviews/*.png` | Aufsatzmodelle und Vorschaubilder |
| `Builds/*.png`, `Builds.jpg`, `Waffen.jpg` | Renderings der Meta-Builds und Gesamtübersichten |
| `Uebersichten/*.jpg` | Übersichtsbilder je Aufsatz-Kategorie |

## Hinweise

Fanprojekt ohne Verbindung zu Activision oder Infinity Ward. Die 3D-Modelle sind eigene, stilisierte
Nachbildungen („original stylized fan models“). Freischaltstufen und Builds stammen aus Community-Quellen
(codmunity.gg, wzstats.gg u. a., siehe `sources` in `MW4-Warzone.json`) und können vom Spiel abweichen.
