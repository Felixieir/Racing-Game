# APEX Grafik – Fortschritt

Zuständig: Claude (nur `src/graphics/`). Branch: `claude/graphics`, Basis `main`.
Dieses Dokument ist der Einstiegspunkt, um nach einer Unterbrechung nahtlos weiterzuarbeiten.

## Stand in einem Satz

Grundgerüst, Himmel, Schattenpass und Karosseriesystem laufen; als Nächstes werden Fahrzeug-Laufzeit, Labor und Alpenwelt fertig.

## Erledigt

- [x] Mathe-, Geometrie- und Texturwerkzeuge ohne Three-Import (`core/`), Node-Tests in `dev/tests/`
- [x] Himmel mit Einfachstreuung auf der CPU, Umgebungsreflexion, Lichtvoreinstellungen (`sky/`)
- [x] Eigener Schattenpass ohne Eingriff in die Renderer-Konfiguration (`core/shadows.js`)
- [x] Karosserie aus Designkurven, Catmull-Clark-geglättet, mit echten Ausschnitten (`vehicles/`)

## Offen (Reihenfolge)

- [ ] Fahrzeug-Laufzeit (Räder, Lenkung, Lichter, LOD), Hero-Wagen `apex-01` optisch abnehmen
- [ ] `index.js` mit exakter Fabrik `createGraphics(THREE, scene)`
- [ ] Alpenstrecke inkl. Tunnel, Wasserfall, See, Wald
- [ ] Effekte, Kamera-Posenrechner, Tests, Messungen
- [ ] Weitere fünf Welten, Fahrzeuge `apex-02` bis `apex-25`

## Technische Entscheidungen

- Es wird ausschließlich die übergebene Three-Instanz genutzt. Kein Modul in `src/graphics/` außerhalb von `dev/` importiert `three`.
- Tonemapping, Nebel und Farbkorrektur liegen im Material, weil der Vertrag `NoToneMapping` vorgibt.
- Kameras: Der Vertrag verbietet Kamera-Schreibzugriffe. Geplant ist ein reiner Posenrechner, den Codex optional anwendet.

## Werkzeuge

- `npm run dev` und dann `/src/graphics/dev/index.html` (Labor)
- `node src/graphics/dev/tools/shoot.mjs bild.png "shape.html"` erzeugt Screenshots ohne sichtbaren Browser
- `node --test` führt die Grafiktests aus
