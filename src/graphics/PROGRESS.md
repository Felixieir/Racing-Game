# APEX Grafik – Fortschritt

Zuständig: Claude, ausschließlich für `src/graphics/`. Branch: `claude/graphics`, Basis `main`.
Dieses Dokument ist der Einstiegspunkt, um nach einer Unterbrechung nahtlos weiterzuarbeiten. **Wie** gebaut wird, steht in [GUIDE.md](GUIDE.md).

## Stand in einem Satz

Der Kern (Himmel, Licht, Schatten, Effekte, Kameras), der Hero-Sportwagen und der Alpenpass sind fertig und im Spiel auf `main` integriert (Stand `0077022`). Die weiteren Welten und Fahrzeuge entstehen gerade.

## Fertige Modelle

| Fahrzeug | Klasse | Stand |
| --- | --- | --- |
| `apex-01` AERA R1 | Sportwagen | fertig, vier Detailstufen, Cockpit |
| `apex-02` VICO 16 | Kompaktwagen | fertig |
| `apex-04` LYNX S | Kompaktwagen | fast fertig, Feinschliff offen |
| `apex-07` KAIRO S2 | Sportwagen | fast fertig, Feinschliff offen |
| `apex-08` VICO R | Kompaktwagen (Rallye) | fast fertig, Feinschliff offen |
| übrige bis `apex-25` | alle Klassen | offen, bis dahin erscheint ein fertiges Modell derselben Klasse in der gewählten Farbe |

Jedes fertige Auto hat eine gewölbte Karosserie aus einer Unterteilungsfläche, eingeschnittene Fugen und Öffnungen, Scheinwerfer mit Tagfahrlicht, Rück- und Bremslicht, Glas mit sichtbarem Innenraum, Spiegel, drei Felgen- und drei Spoilervarianten, drehende Räder, lenkbare Vorderräder, Bremsscheiben, Auspuff (außer Elektro), Schmutz und Schäden.

## Fertige Strecken

| Welt | Kennungen im Spiel | Stand |
| --- | --- | --- |
| ALPINE PASS | `ridge` | fertig: Gebirge, Serpentinen, Wasserfall, Tunnel, Nadelwald, Bergsee, Schneegipfel, Häuser, Seilbahn |
| Tannenpass (Variante) | `forest` | fährt mit der Alpenwelt, eigener Charakter fehlt |
| Studio für Garage und Händler | jede Strecke bei `phase: 'menu'` | fertig |
| NEON CITY | `metro` | weit fortgeschritten, läuft ohne Grafikfehler |
| PACIFIC COAST | `coast` | weit fortgeschritten, läuft ohne Grafikfehler |
| RED CANYON | `dunes` | Bausteine für Felsen fertig, Welt noch nicht eingebunden, bis dahin Ersatz durch die Alpenwelt |
| APEX MOTORSPORT und Dragstrip | unbekannte Kennungen, `mode: 'drag'` | Planung, Boden und Schilder fertig, Welt noch nicht eingebunden, bis dahin Ersatz |
| SKY LAUNCH | `mode: 'jump'` | geplant (Hochplateau über einem Wolkenmeer), bis dahin Ersatz |

Alle Welten folgen genau `state.track` (Punkte, Breite, Rampen, Hindernisse). Drei zusätzliche Streckenvorschläge mit passender Landschaft liegen in `track/blueprints.js`.

## Offene Aufgaben (Reihenfolge)

1. Küste, Stadt, Canyon und Rennstrecke abnehmen
2. SKY LAUNCH bauen
3. Fahrzeuge `apex-03` bis `apex-25`
4. `forest` mit eigenem Charakter
5. Dauertest über alle Strecken, Wetter und Phasen, Test im echten Spiel
6. Pull Request mit Integrationsanleitung

## Technische Entscheidungen

- **Nur die übergebene Three-Instanz.** Kein Modul außerhalb von `dev/` importiert `three`. Kein DOM, keine geladenen Dateien: Geometrie, Texturen und Schriften entstehen im Code, deshalb gibt es keine Ladefehler und keine Lizenzfragen.
- **Tonemapping, Nebel und Farbkorrektur liegen im Material**, weil der Vertrag `NoToneMapping` vorgibt.
- **Eigener Schattenpass** über `scene.onBeforeRender`: zwei Karten (nah und weit), keine Änderung an `renderer.shadowMap`.
- **Himmel** aus einer Streuungsrechnung auf der CPU, daraus entsteht auch die Umgebungskarte für Reflexionen. Gesetzt wird `scene.environment`.
- **Fahrzeuge:** ein bis drei Zeichenaufrufe je Auto, Räder und Lenkung über Knochen, Detailstufen nach Bildschirmgröße. Eine Datei je Fahrzeug in `vehicles/designs/`.
- **Welten werden geparkt:** Ein Neustart derselben Strecke übernimmt die fertig berechnete Welt. Der Grafikspeicher wird bei `dispose()` trotzdem vollständig freigegeben.
- **Kameras** sind reine Posenrechner. Der Vertrag verbietet Kamera-Schreibzugriffe, deshalb wendet das Spiel die Pose selbst an.
- **Qualität:** vier Stufen, automatische Wahl nach Gerät, dazu ein Regler zur Laufzeit für Partikel, Gras und Schattenreichweite. Die Auflösung gehört dem Spiel.

## Bekannte Fehler und Grenzen

- Echte Messungen auf iPad oder Desktop-Grafikkarten fehlen. Die Bildrate ist hier nicht messbar (Softwarerendering), belastbar sind nur Zeichenaufrufe, Dreiecke, Speicher und Aufbauzeiten.
- Die Startaufstellung auf der Fahrbahn ist aufgemalt und folgt noch nicht den tatsächlichen Startplätzen.
- Bremslicht bei Tag könnte kräftiger sein, Scheinwerfer weit entfernter Autos wirken blassgrau.

## Performance-Ergebnisse

Gemessen mit `dev/tools/bench.mjs` (Node, ein Kern) und in Chromium mit Softwarerendering.

| Messung | Ergebnis |
| --- | --- |
| Erster Aufbau `ridge`, Qualität hoch | 2,6 s, Neustart derselben Strecke 8 ms |
| Erstes Bild im Browser (Softwarerendering) | 4,2 s, beim Neustart 1,0 s |
| `ridge` in der Verfolgerkamera | etwa 90 Zeichenaufrufe, 310 000 Dreiecke, 17 MB Geometrie |
| Auto, nächste Stufe bis fernste | 138 000 / 47 700 / 12 100 / 8 400 Dreiecke |
| Dauertest `ridge` | keine Grafikfehler, kein Speicherzuwachs nach `dispose()`, Zustand und Kamera unverändert |

## Hinweise für ChatGPT

- **Pflichtteil:** `createGraphics(THREE, scene)` liefert genau `{ update, dispose }` laut `CONTRACT.md`.
- **Optionale Exporte**, bereits in `src/view.js` eingebunden: `setGraphicsQuality('auto' | 'low' | 'medium' | 'high' | 'ultra')`, `CAMERA_MODES`, `createCameraRig(options)`.
- **`TRACK_BLUEPRINTS`** (neu): drei fertige Kurse (`alpenpass`, `apex-ring`, `red-canyon`) mit Kontrollpunkten `[x, y, z]` im selben Format wie `courses` in `src/game/tracks.js`. Übernahme ist freiwillig, die Streckendaten gehören dem Spiel. Kleinste Radien 22 m, 34 m und 74 m.
- **Welt je Strecke:** Die Zuordnung steht in `worlds/registry.js` und richtet sich nach `track.id`, `mode` und `phase`. Neue Strecken-Kennungen bitte sprechend wählen (`alp…`, `metro…`, `coast…`, `canyon…`, `ring…`, `launch…`).
- **`scene.onBeforeRender`, `scene.background` und `scene.environment`** gehören während einer Sitzung der Grafik.
- **Farbraum:** Der Renderer bleibt auf sRGB-Ausgabe und `NoToneMapping`.

## Werkzeuge

- `npm run dev`, dann `/src/graphics/dev/`: Labor zum Selbstfahren
- `node src/graphics/dev/tools/shoot.mjs bild.png "play.html?track=ridge&views=s=30|s=900"`: Bilder ohne sichtbaren Browser
- `node src/graphics/dev/tools/soak.mjs --sets=ridge:clear,ridge:rain:countdown`: Dauertest
- `node src/graphics/dev/tools/bench.mjs --track=ridge`: Aufbauzeit und Größe
- `node --test`: Tests
