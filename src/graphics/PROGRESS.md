# APEX Grafik – Fortschritt

Zuständig: Claude, ausschließlich für `src/graphics/`. Branch: `claude/graphics`, Basis `main`.
Dieses Dokument ist der Einstiegspunkt, um nach einer Unterbrechung nahtlos weiterzuarbeiten. **Wie** gebaut wird, steht in [GUIDE.md](GUIDE.md).

## Stand in einem Satz

Kern, Effekte, Kameras und alle sechs Welten stehen, 14 von 25 Fahrzeugen sind fertig, die übrigen elf sind in Arbeit (Stand 24. Dezember 2026).

## Fertige Modelle

| Klasse | Fertig | In Arbeit |
| --- | --- | --- |
| Kompaktwagen | `apex-02` VICO 16, `apex-04` LYNX S, `apex-08` VICO R | |
| Sportwagen | `apex-01` AERA R1 (Hero), `apex-07` KAIRO S2, `apex-09` ONDA RT, `apex-11` MORO 6 | |
| Muscle Cars | `apex-05` VOLTAR 8, `apex-15` BASALT V8 | |
| Supersportwagen | `apex-16` KAIRO GT | `apex-18` VOLTAR V10, `apex-21` TESSERA |
| Hypercars | | `apex-22` SIROCCO 9, `apex-24` TENEBRA, `apex-25` AERA RX |
| Offroad | | `apex-03` TORN 4, `apex-06` ORSA HF, `apex-13` TORN RS, `apex-20` SENDA X |
| Rennwagen | `apex-10` LYNX CS | `apex-19` AERA R7 |
| Elektro-Sportwagen | `apex-12` AXIOM GT, `apex-14` HALO K, `apex-17` VANTA 4S | `apex-23` HALO ZERO |

Für Fahrzeuge in Arbeit erscheint ein fertiges Modell derselben Klasse in der gewählten Farbe.

Jedes fertige Auto hat eine gewölbte Karosserie aus einer Unterteilungsfläche, eingeschnittene Fugen und Öffnungen, Scheinwerfer mit Tagfahrlicht, Rück- und Bremslicht, Glas mit sichtbarem Innenraum, Spiegel, drei Felgen- und drei Spoilervarianten, drehende Räder, lenkbare Vorderräder, Bremsscheiben, Auspuff (außer Elektro), Schmutz und Schäden.

## Fertige Strecken

| Welt | Kennungen im Spiel | Stand |
| --- | --- | --- |
| ALPINE PASS | `ridge` | fertig: Gebirge, Serpentinen, Wasserfall, Tunnel, Nadelwald, Bergsee, Schneegipfel, Häuser, Seilbahn |
| Tannenpass (Variante) | `forest` | fährt mit der Alpenwelt, eigener Charakter fehlt |
| NEON CITY | `metro` | fertig: Straßenschluchten, Hochhäuser mit Fenstern und Innenräumen, Neonreklamen, Hängebrücke, Hochstraßen, Hafen, spiegelnder Asphalt |
| PACIFIC COAST | `coast` | fertig: Ozean mit Brandung, Strand, Palmen, Klippen, Brücken, Pier, Ort |
| RED CANYON | `dunes` | fertig: Tafelberge, Felsbogen, Schluchten, Staub, Kakteen. Feinschliff offen |
| APEX MOTORSPORT und Dragstrip | unbekannte Kennungen, `mode: 'drag'` | fertig: Tribünen, Boxengasse, Ampeln, Curbs, Reifenstapel, Zuschauer, Fahrerlager. Feinschliff offen |
| SKY LAUNCH | `mode: 'jump'` | fertig: Hochplateau über den Wolken, Anlauf mit Entfernungsangaben, Rampe, Schlucht mit Bogenbrücke, Landefeld mit Weitenzonen, Anzeigetafeln mit gemessener Sprungweite, nachts Polarlicht |
| Studio für Garage und Händler | jede Strecke bei `phase: 'menu'` | fertig |

Alle Welten folgen genau `state.track` (Punkte, Breite, Rampen, Hindernisse). Drei zusätzliche Streckenvorschläge mit passender Landschaft liegen in `track/blueprints.js`.

## Offene Aufgaben (Reihenfolge)

1. Elf Fahrzeuge fertigstellen (siehe oben)
2. RED CANYON und APEX MOTORSPORT in allen Wetterlagen abnehmen, Dreiecke im Canyon senken
3. `forest` mit eigenem Charakter
4. Dauertest über alle Strecken, Wetter und Phasen, Test im echten Spiel
5. Pull Request mit Integrationsanleitung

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
- SKY LAUNCH misst die Weite für seine Anzeigetafeln selbst aus `airborne` und der Streckenposition. Die Wertung bleibt Sache des Spiels, bei schrägem Flug können beide leicht abweichen.
- NEON CITY hat keine Fußgänger und keine parkenden Autos, Seitenstraßen sind dunkel.
- Die Startaufstellung auf der Fahrbahn ist aufgemalt und folgt noch nicht den tatsächlichen Startplätzen.
- Bremslicht bei Tag könnte kräftiger sein, Scheinwerfer weit entfernter Autos wirken blassgrau.

## Performance-Ergebnisse

Gemessen mit `dev/tools/bench.mjs` (Node, ein Kern, Qualität hoch, Kamera hinter dem Auto bei s = 60 m). Der erste Wert ist die Wartezeit bis zum ersten Bild, der Rest wird über die nächsten Bilder verteilt nachgeladen.

| Welt | Aufbau bis erstes Bild | Zeichenaufrufe | Dreiecke (mit Hero-Auto) | Geometrie |
| --- | --- | --- | --- | --- |
| ALPINE PASS | 2,0 s | 64 | 229 000 | 17 MB |
| PACIFIC COAST | 2,8 s | 85 | 293 000 | 18 MB |
| NEON CITY | 1,4 s | 45 | 233 000 | 20 MB |
| RED CANYON | 2,8 s | 74 | 345 000 | 25 MB |
| APEX MOTORSPORT | 2,5 s | 74 | 391 000 | 25 MB |
| SKY LAUNCH | 2,2 s | 89 | 391 000 | 19 MB |

- Ein Neustart derselben Strecke dauert etwa 8 ms, weil die fertige Welt geparkt wird.
- Hero-Auto, nächste bis fernste Stufe: 138 000 / 47 700 / 12 100 / 8 400 Dreiecke. Übrige Autos 65 000 bis 75 000 in der nächsten Stufe.
- Regen kostet zwei zusätzliche Zeichenaufrufe für die Spiegelungen.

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
- `node src/graphics/dev/tools/bench.mjs --track=ridge --list=60,400`: Aufbauzeit, Größe und Zeichenaufrufe nach Namen
- `node src/graphics/dev/tools/cars.mjs apex-05`: Dreiecke und Bauzeit der Fahrzeuge
- `node --test`: Tests
