# APEX Grafik – Fortschritt

Zuständig: Claude, ausschließlich für `src/graphics/`. Branch: `claude/graphics`, Basis `main`.
Dieses Dokument ist der Einstiegspunkt, um nach einer Unterbrechung nahtlos weiterzuarbeiten. **Wie** gebaut wird, steht in [GUIDE.md](GUIDE.md).

## Stand in einem Satz

Alle 25 Fahrzeuge in 8 Klassen, alle sechs Welten samt Herbstwald und Studio, Licht, Wetter, Effekte und Kameras sind fertig und im echten Spiel getestet. Offen sind Messungen auf echten Geräten und Feinschliff (Stand 25. Dezember 2026).

## Fertige Modelle

| Klasse | Fahrzeuge |
| --- | --- |
| Kompaktwagen | `apex-02` VICO 16, `apex-04` LYNX S, `apex-08` VICO R |
| Sportwagen | `apex-01` AERA R1 (Hero), `apex-07` KAIRO S2, `apex-09` ONDA RT, `apex-11` MORO 6 |
| Muscle Cars | `apex-05` VOLTAR 8, `apex-15` BASALT V8 |
| Supersportwagen | `apex-16` KAIRO GT, `apex-18` VOLTAR V10, `apex-21` TESSERA |
| Hypercars | `apex-22` SIROCCO 9, `apex-24` TENEBRA, `apex-25` AERA RX |
| Offroad | `apex-03` TORN 4, `apex-06` ORSA HF, `apex-13` TORN RS, `apex-20` SENDA X |
| Rennwagen | `apex-10` LYNX CS, `apex-19` AERA R7 |
| Elektro-Sportwagen | `apex-12` AXIOM GT, `apex-14` HALO K, `apex-17` VANTA 4S, `apex-23` HALO ZERO |

Jedes Auto ist eine eigene Form mit eigener Datei und hat: gewölbte Karosserie aus einer Unterteilungsfläche, eingeschnittene Fugen und Öffnungen, eigene Lichtsignatur mit Tagfahrlicht, Rück- und Bremslicht, Glas mit sichtbarem Innenraum, Spiegel, Grill oder Lufteinlass, Auspuff (außer Elektro), Bremsscheiben, drei Felgen- und drei Spoilervarianten, drehende Räder, lenkbare Vorderräder, Lack in jeder Farbe mit Umgebungsspiegelung, Schmutz und Schäden. Unbekannte Kennungen bekommen dauerhaft dasselbe der 25 Modelle.

## Fertige Strecken

Rundkurs und Sprint teilen sich je Kennung dieselbe Welt. Auf offenen Strecken geht die Straße vor dem Start und hinter dem Ziel weiter.

| Welt | Kennungen im Spiel | Inhalt |
| --- | --- | --- |
| ALPINE PASS | `ridge` | Gebirge, Serpentinen, Wasserfall, Tunnel, Nadelwald, Bergsee, Schneegipfel, Häuser, Seilbahn |
| Tannenpass | `forest` | Herbstwald: bunte Laubbäume zwischen Fichten, fallende Blätter, Laub auf der Straße, niedrigere bewaldete Berge |
| NEON CITY | `metro` | Straßenschluchten, Hochhäuser mit Fenstern und Innenräumen, Neonreklamen, Hängebrücke, Hochstraßen, Hafen, spiegelnder Asphalt, Zuschauer, Passanten, geparkte Autos, beleuchtete Seitenstraßen |
| PACIFIC COAST | `coast` | Ozean mit Brandung, Strand, Palmen, Klippen, Brücken, Pier, Ort, Leuchtturm |
| RED CANYON | `dunes` | Tafelberge, Felsbogen, Schluchten, Staub, Kakteen, Ölpumpen, lange Geraden |
| APEX MOTORSPORT und Dragstrip | unbekannte Kennungen, `mode: 'drag'` | Tribünen, Boxengasse, Startampeln, Curbs, Reifenstapel, Zuschauer, Fahrerlager |
| SKY LAUNCH | `mode: 'jump'` | Hochplateau über den Wolken, Anlauf mit Entfernungsangaben, Rampe, Schlucht mit Bogenbrücke, Landefeld mit Weitenzonen, Anzeigetafeln mit gemessener Sprungweite, nachts Polarlicht |
| Studio | jede Strecke bei `phase: 'menu'` | Garage und Händler |

An den offenen Straßen stehen Zuschauer hinter Absperrungen an Start und Ziel und in den engsten Kurven, bei Regen mit Schirmen.

Alle Welten folgen genau `state.track` (Punkte, Breite, Rampen, Hindernisse). Drei zusätzliche Streckenvorschläge mit passender Landschaft liegen in `track/blueprints.js`.

## Licht, Wetter, Effekte, Kameras

- **Licht und Wetter:** `clear`, `sunset`, `night`, `rain` laut Vertrag, dazu freiwillig `sunrise`. Regen ist mit jeder Voreinstellung kombinierbar. Streuungshimmel, ziehende Wolken mit Schatten, Nebel, dynamische Autoschatten, gebackene Landschaftsschatten, Scheinwerfer, nasse Straßen mit Spiegelungen.
- **Effekte:** Reifenrauch, Reifenspuren, Funken mit Aufprallblitz, Auspuffflammen, Nitro, Staub, Gischt, Regen auf der Linse, Geschwindigkeitsgefühl, dezentes Wackeln, Schmutz am Auto.
- **Kameras:** Verfolger, nah, Haube, Cockpit, Rückblick, inszenierter Start, Sprungkamera, Garage, Ergebnis.

## Offene Aufgaben (Reihenfolge)

1. Auf echtem iPad und Desktop messen, danach die Schwellen der automatischen Qualität (`core/quality.js`) anpassen
2. PACIFIC COAST: Abschnitte im Landesinneren reicher gestalten, Pflanzen nachts von Laternen beleuchten, Lampen im Wasser spiegeln, ankernde Boote schaukeln lassen
3. Lack spiegelt Himmel, Straße, Lampen und die mittlere Umgebung. Spiegelungen einzelner Gebäude und anderer Autos fehlen
4. Mehr Abwechslung und Landmarken entlang langer Kurse, SKY LAUNCH mit abwechslungsreicherem Boden
5. Wechselndes Wetter während eines Rennens (der Vertrag legt das Wetter je Rennen fest, das bräuchte eine gemeinsame Änderung)

## Technische Entscheidungen

- **Nur die übergebene Three-Instanz.** Kein Modul außerhalb von `dev/` importiert `three`. Kein DOM, keine geladenen Dateien: Geometrie, Texturen und Schriften entstehen im Code, deshalb gibt es keine Ladefehler und keine Lizenzfragen.
- **Tonemapping, Nebel und Farbkorrektur liegen im Material**, weil der Vertrag `NoToneMapping` vorgibt.
- **Eigener Schattenpass** über `scene.onBeforeRender`: zwei Karten (nah und weit), keine Änderung an `renderer.shadowMap`.
- **Himmel** aus einer Streuungsrechnung auf der CPU, daraus entsteht auch die Umgebungskarte für Reflexionen. Gesetzt wird `scene.environment`.
- **Fahrzeuge:** ein bis drei Zeichenaufrufe je Auto, Räder und Lenkung über Knochen, vier Detailstufen nach Bildschirmgröße. Eine Datei je Fahrzeug in `vehicles/designs/`.
- **Autos werden in kleinen Schritten gebaut** und die Modelle der letzten acht Autos behalten. Bis eine Detailstufe fertig ist, bleibt die bisherige sichtbar.
- **Welten werden geparkt:** Ein Neustart derselben Strecke übernimmt die fertig berechnete Welt. Der Grafikspeicher wird bei `dispose()` trotzdem vollständig freigegeben.
- **Kameras** sind reine Posenrechner. Der Vertrag verbietet Kamera-Schreibzugriffe, deshalb wendet das Spiel die Pose selbst an.
- **Qualität:** vier Stufen, automatische Wahl nach Gerät, dazu ein Regler zur Laufzeit für Partikel, Gras und Detailstufen. Die Auflösung gehört dem Spiel.

## Bekannte Fehler und Grenzen

- **Keine Messung auf echten Geräten.** Hier gibt es nur Softwarerendering. Belastbar sind Zeichenaufrufe, Dreiecke, Speicher und Aufbauzeiten, nicht die Bildrate. Ob auf dem iPad 60 beziehungsweise 30 Bilder je Sekunde erreicht werden, ist nicht belegt.
- Der Aufbau einer neuen Welt blockiert das Spiel hier 1,7 bis 2,8 Sekunden (Ladebildschirm). Auf älteren iPads dauert das länger.
- SKY LAUNCH misst die Weite für seine Anzeigetafeln selbst aus `airborne` und der Streckenposition. Die Wertung bleibt Sache des Spiels, bei schrägem Flug können beide leicht abweichen.
- Auf dem Vorschlag `alpenpass` weicht die Fahrbahn am äußersten Rand der engsten Kehre bis zu 8,6 cm von der Vertragshöhe ab, auf allen Spielstrecken höchstens 1,7 cm.
- Rücklichter von `apex-04`, `apex-20` und `apex-24` wirken in den fernen Detailstufen leicht gezackt.
- Zuschauer sind flache Bilder, die sich zur Kamera drehen. Direkt daneben sieht man das.

## Performance-Ergebnisse

Gemessen mit `dev/tools/bench.mjs` (Node, ein Kern, Qualität hoch, Kamera hinter dem Auto bei s = 60 m). Der erste Wert ist die Wartezeit bis zum ersten Bild, der Rest wird über die nächsten Bilder verteilt nachgeladen.

| Welt | Aufbau bis erstes Bild | Zeichenaufrufe | Dreiecke (mit Hero-Auto) | Geometrie |
| --- | --- | --- | --- | --- |
| ALPINE PASS | 2,2 s | 66 | 230 000 | 17 MB |
| Tannenpass | 2,5 s | 62 | 234 000 | 16 MB |
| PACIFIC COAST | 2,8 s | 86 | 294 000 | 18 MB |
| NEON CITY | 1,7 s | 55 | 242 000 | 20 MB |
| RED CANYON | 2,8 s | 63 | 352 000 | 23 MB |
| APEX MOTORSPORT | 2,2 s | 74 | 391 000 | 25 MB |
| Dragstrip | 1,9 s | 66 | 338 000 | 12 MB |
| SKY LAUNCH | 2,3 s | 89 | 391 000 | 19 MB |

- Mit fünf Autos am Start: 87 bis 124 Zeichenaufrufe, 320 000 bis 496 000 Dreiecke.
- Ein Neustart derselben Strecke dauert etwa 8 ms, weil die fertige Welt geparkt wird.
- Hero-Auto, nächste bis fernste Stufe: 138 000 / 47 700 / 12 200 / 8 400 Dreiecke. Übrige Autos 61 000 bis 76 000 in der nächsten Stufe, 2 100 bis 2 800 in der fernsten.
- Regen kostet zwei zusätzliche Zeichenaufrufe für die Spiegelungen.
- Weitere Detailstufen der Autos entstehen in Schritten zwischen den Bildern. Die allermeisten bleiben unter 12 ms, die längsten dauern beim ersten Rennen rund 60 ms (vorher 360 ms). Mit fünf neuen Autos ist alles nach etwa 75 Bildern fertig, also noch im Countdown (3 s).
- Autos im Arbeitsspeicher: höchstens rund 104 MB, auch wenn man beim Händler alle 25 ansieht.

## Prüfungen

| Prüfung | Ergebnis |
| --- | --- |
| `node --test` (Spiel und Grafik) | 44 von 44 bestanden |
| Fahrkorridor (`clear.mjs`, 15 Kurse) | frei bis 3 m Höhe, nichts ragt in die Fahrbahn |
| Dauertest (`soak.mjs`) | keine Grafikfehler, keine Speicherreste nach `dispose()`, Zustand und Kamera unverändert |
| Echtes Spiel im Browser (`e2e/browser.mjs` mit zwei zusätzlichen Wartezeiten, siehe unten) | bestanden: Menü, Spielstand, Kauf, zwei Berührungen gleichzeitig, Karriere, Pause, Drag, Bestzeit, Neustart, Konsole ohne Fehler |
| Produktions-Build | läuft |

## Hinweise für ChatGPT

- **Pflichtteil:** `createGraphics(THREE, scene)` liefert genau `{ update, dispose }` laut `CONTRACT.md`. An `src/view.js` muss nichts geändert werden.
- **Optionale Exporte**, bereits in `src/view.js` eingebunden: `setGraphicsQuality('auto' | 'low' | 'medium' | 'high' | 'ultra')`, `CAMERA_MODES`, `createCameraRig(options)`.
- **Vorhanden, aber im Spiel noch ungenutzt:**
  - Rückblick: `rig.update(state, dt, { mode: 'rear', aspect })`, solange eine Taste gehalten wird.
  - Garage: `rig.update(state, dt, { mode: 'garage', focus, aspect })` mit `focus` = `'front'`, `'rear'`, `'wheel'`, `'side'` oder `'interior'` für Nahansichten beim Anpassen, ohne `focus` umkreist die Kamera das Auto.
  - Sonnenaufgang: `weather.preset: 'sunrise'`. Der Vertrag nennt ihn nicht, unbekannte Werte fallen auf `clear` zurück.
  - `TRACK_BLUEPRINTS`: drei fertige Kurse (`alpenpass` 2772 m, `apex-ring` 2444 m, `red-canyon` 2958 m) mit Kontrollpunkten `[x, y, z]` im selben Format wie `courses` in `src/game/tracks.js`. Kleinste Radien 22 m, 34 m und 74 m. Übernahme ist freiwillig, die Streckendaten gehören dem Spiel.
- **Welt je Strecke:** Die Zuordnung steht in `worlds/registry.js` und richtet sich nach `track.id`, `mode` und `phase`. Neue Kennungen bitte sprechend wählen (`alp…`, `tann…`, `metro…`, `coast…`, `canyon…`, `ring…`, `launch…`). Unbekannte Kennungen fahren auf APEX MOTORSPORT.
- **`scene.onBeforeRender`, `scene.background` und `scene.environment`** gehören während einer Sitzung der Grafik.
- **Farbraum:** Der Renderer bleibt auf sRGB-Ausgabe und `NoToneMapping`.
- **Startaufstellung:** Auf offenen Strecken steht die Startlinie 5 m vor dem vordersten Auto, das beim ersten Bild wartet. Die aufgemalten Startkästen passen zu `src/game/sim.js` (Reihen alle 7 m, seitlich ±2 m, vorderste Reihe 5 m hinter der Linie). Ändert sich dieses Raster, bitte Bescheid geben.
- **Browsertest:** `e2e/browser.mjs` drückt Tasten noch während des Ladebildschirms, das Spiel verwirft sie dort. Auf langsamen Rechnern hilft es, vorher auf `#speed` zu warten und nach dem Karrieresieg auf `#rank` mit dem Text „Zeitfahren“.

## Werkzeuge

- `npm run dev`, dann `/src/graphics/dev/`: Labor zum Selbstfahren
- `node src/graphics/dev/tools/shoot.mjs bild.png "play.html?track=ridge&views=s=30|s=900"`: Bilder ohne sichtbaren Browser
- `node src/graphics/dev/tools/clear.mjs`: Fahrkorridor aller Kurse, `--track=ridge,forest` für einzelne
- `node src/graphics/dev/tools/soak.mjs --sets=ridge:clear,ridge:rain:countdown`: Dauertest
- `node src/graphics/dev/tools/bench.mjs --track=ridge --list=60,400`: Aufbauzeit, Größe und Zeichenaufrufe nach Namen (Sprung mit `--track=dunes-jump --mode=jump`)
- `node src/graphics/dev/tools/cars.mjs apex-05`: Dreiecke und Bauzeit der Fahrzeuge
- `node --test`: Tests
