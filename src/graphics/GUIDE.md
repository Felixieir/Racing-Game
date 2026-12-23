# APEX Grafik – Bauanleitung

Für alle, die an `src/graphics/` weiterbauen. Der Stand der Arbeit steht in `PROGRESS.md`, hier steht, **wie** gebaut wird.

## 1. Regeln

- Nur Dateien in `src/graphics/` ändern. `CONTRACT.md` im Hauptordner ist verbindlich: keine Kamera-Schreibzugriffe, keine Renderschleife, kein Renderer, kein DOM, keine Änderung am übergebenen Zustand.
- Außerhalb von `dev/` importiert kein Modul `three`. Die Instanz kommt über `ctx.THREE`. Kein DOM, kein `document`, kein Canvas: Texturen entstehen als `Uint8Array` und laufen auch in Node.
- Alle Inhalte sind selbst erzeugt (Geometrie, Texturen, Schriften, Marken). Keine echten Marken, Logos oder Fahrzeugkopien, keine fremden Dateien.
- Einheiten: Meter, Sekunden, Radiant, Y nach oben. Fahrzeuge: Front −Z, rechts +X, Ursprung am Boden zwischen den Achsen. `yaw` positiv = links, Vorwärts = (−sin yaw, 0, −cos yaw).
- Farben im Code sind **lineare** RGB-Werte 0..1. Asphalt etwa 0.1, helle Putzwand 0.5, Schnee 0.8. Nichts über 0.8, fast nichts unter 0.01.
- Kommentare im Code knapp und englisch, Dokumente deutsch. Kein auskommentierter Code, keine Debug-Reste.

## 2. Aufbau

| Ordner | Inhalt |
| --- | --- |
| `index.js` | Fabrik `createGraphics(THREE, scene)` laut Vertrag |
| `core/` | Kontext, Qualität, Mathe, Geometrie (`geo.js`), Texturen (`texgen.js`), Schrift und Raster (`font.js`), Shaderbausteine (`shaderlib.js`), Schatten, Lampen, Erosion |
| `sky/` | Atmosphäre, Wolken, Lichtvoreinstellungen je Wetter |
| `track/` | `path.js` (Streckenabfragen), `road.js` (Fahrbahn) |
| `worlds/` | Welten und gemeinsame Bausteine |
| `vehicles/` | Karosseriesystem, Räder, Innenraum, Materialien, Flotte |
| `fx/`, `cameras/` | Effekte, Kameraposen |
| `dev/` | Testseiten, Werkzeuge, Tests (wird nie vom Spiel geladen) |

`core/view.js` verbindet alles: Beim ersten `update` werden Strecke, Welt und Licht aufgelöst, dann `theme.build(...)`, Umgebungskarte, Flotte und Effekte.

### Wichtige Eigenheiten

- **Tonemapping steckt im Material** (`axTone`), weil der Vertrag `NoToneMapping` vorgibt. Eigene Shader immer mit `shaderMaterial(ctx, …)` bauen und mit `gl_FragColor = vec4(axTone(axFog(c, vAxW)), a); #include <colorspace_fragment>` beenden. Lampenwerte mit `1 / lighting.exposure` skalieren, damit sie bei Nacht nicht überstrahlen.
- **`ctx.strip = true`** (Lampenlicht) und **`ctx.canopy = true`** (gebackene Baumschatten) müssen gesetzt sein, *bevor* das erste Material entsteht.
- `grid(nu, nv, fn)` erzeugt Normalen in Richtung du × dv; `{ flipped: true }` dreht sie. Unsichtbare Flächen sind fast immer falsch herum.
- `lathe(profil)` rotiert um die **X-Achse**, das Profil läuft in +x, damit die Normalen nach außen zeigen. Für stehende Teile `M.rz(Math.PI / 2)`.
- `box()` hat normierte UVs, `block()` aus `worlds/kit.js` hat UVs in Metern. Alle Oberflächenmuster (`SURF`) erwarten Meter.
- Zufall nur über `makeRng('name')`, nie `Math.random()`: gleiche Strecke ergibt gleiche Welt.
- Teure, streckenunabhängige Daten über `cached(schlüssel, fn)` aus `core/texgen.js` wiederverwenden.
- Alles, was GPU-Speicher belegt, über `ctx.own(...)` oder `ctx.texture(...)` anlegen, alles Sichtbare unter `ctx.root` hängen. Dann räumt `dispose()` vollständig auf.
- Arbeit, die nicht im ersten Bild sichtbar ist, als Generator über `ctx.job(gen(), priorität)` verteilen.

## 3. Eine Welt bauen

Vorlage: `worlds/alpine.js` mit `worlds/alpine-props.js`. Jede Welt hat eine eigene Datei `worlds/<name>.js`, die bereits in `registry.js` eingetragen ist (`null` = noch nicht fertig).

```js
export const coast = {
  id: 'coast',
  lighting: { base: {}, clear: {}, sunset: {}, night: {}, rain: {}, any: {} }, // überschreibt sky/presets.js
  tunnels: path => false,            // true, wenn Tunnel vorkommen (Scheinwerfer am Tag)
  build({ ctx, path, state, lighting, sky, shadows, theme }) {
    // … alles aufbauen …
    return {
      surface: { dirt: 0.004, dirtMax: 0.6, roughness: 0.25, dust: [0.45, 0.38, 0.28] }, // Verschmutzung, Fahrbahnunruhe, Staubfarbe neben der Straße
      visibility: (x, y, z) => [sonne, himmel],  // 0..1 am Punkt, z. B. dunkel im Tunnel
      ground: (x, z) => höhe,
      horizon: sky => fn,                        // optional: Relief für die Umgebungsspiegelung
      update(frame, fleet) {},                   // frame: { time, dt, camera, state, focus }
      dispose() {}
    }
  }
}
```

### Strecke

`path` (aus `track/path.js`) kapselt `state.track`. Keine Annahmen über eine bestimmte Strecke: Kurse können offen oder geschlossen, 400 m oder 6 km lang, eben oder hügelig sein und andere Breiten haben.

- `path.at(s, out)` → `x, y, z, yaw, fx, fz` (vorwärts), `rx, rz` (rechts), `slope`, `curvature`, `ramp`
- `path.project(x, z, out)` → `s, lateral, distance, y`; `path.bend(s, fenster)` → mittlere Krümmung (positiv = links)
- `path.half`, `length`, `closed`, `box`, `center`, `radius`, `inner` (Innenseite eines Rundkurses, −1/+1), `ramps`, `obstacles`

**Befahrbar ist exakt `±path.half`.** Innerhalb dieser Breite darf nichts stehen, was nicht in `state.track.obstacles` steht. Feste Dinge beginnen frühestens bei `half + 0.4`. Fahrbahn und Gelände müssen dort exakt der Vertragshöhe folgen; `createLand`, `createRoad` und `createVerge` erledigen das.

### Bausteine

| Baustein | Zweck |
| --- | --- |
| `createRoad(ctx, path, stil, sichtbarkeit)` | Fahrbahn mit Markierung, Reifenspur, Nässe, Curbs, Rampen; Stiloptionen am Dateianfang, `emissive` für eigenes Licht (GLSL) |
| `createLand(ctx, path, { relief, canopy, verge, blend, walls, peak, tunnels, focus })` | Höhenfeld um die Strecke, Licht, Sichtbarkeit; `height`, `probe`, `light`, `horizon` |
| `createSurface(ctx, { layers })` + `meshLand(ctx, land, { paint, material })` | Bodenmaterial aus fünf Schichten und adaptives Geländenetz |
| `createVerge(ctx, land, { barrier, … })`, `sweep(...)` | Bankett, Stützmauern, Leitplanken, Zäune, Pfosten; beliebige Profile entlang der Strecke |
| `createKit(ctx, { light, signs })` | Sammelt alle festen Bauteile in räumliche Blöcke mit einem Material: `kit.add(geo, stil, matrix)`, am Ende einmal `kit.finish()`. `kit.moving(k => …)` liefert ein bewegliches Einzelobjekt |
| `SURF`, `GLOW` | Oberflächenmuster und Leuchtgruppen. `kit.glow[i]` steuert die Helligkeit einer Gruppe, `kit.startLights` die Startampel |
| `signSheet(namen, extra)`, `createProps(...)` | Schilder, Werbetafeln, Startbogen, Kurvenpfeile, Masten, Hindernisse |
| `Items`, `createPlants`, `createTufts`, `createNearSet` | Vegetation: nah als Modell, fern als Impostor in einem Zeichenaufruf |
| `createRocks`, `boulder` | Felsen im Bodenmaterial |
| `waterMaterial`, `createLake`, `createWaterfall` | See, Meer (`waves > 0`), Wasserfall |
| `createLamps`, `findTunnel`, `createTunnel` | Lampenlicht auf Fahrbahn und Lack, Tunnel |
| `mountainTile` (`core/erosion.js`) | erodiertes Gebirge als Kachel |

Gemeinsame Bausteine dürfen **ergänzt** werden (neue Option mit unverändertem Standard, neues `SURF`-Muster). Bestehendes Verhalten nicht ändern, andere Welten hängen daran.

### Zielwerte je Welt (Qualität „high“)

- höchstens etwa 110 Zeichenaufrufe und 450 000 Dreiecke in der Verfolgerkamera
- Aufbau in Node (`bench.mjs`) höchstens etwa 2,5 s, Geometrie höchstens etwa 20 MB
- `ctx.quality.tier` beachten: `trees`, `grass`, `particles`, `water` skalieren Dichte und Reichweite

## 4. Ein Fahrzeug bauen

Jedes Fahrzeug ist eine Datei `vehicles/designs/apex-XX.js`, Vorlage `apex-01.js`. Das System baut daraus eine Unterteilungsfläche (Käfig → Catmull-Clark), schneidet Leuchten, Öffnungen und Fugen ein und erzeugt vier Detailstufen.

- **Maße:** `length`, `width`, `height`, `wheelbase`, `wheels.front/rear { r, w, x }` (`x` = Außenkante des Reifens). Die Achsen liegen immer bei ±`wheelbase / 2`. Gesamtmaße werden exakt eingehalten.
- **Kurven** `[[z, wert], …]`: `center` (Höhe der Mittellinie), `crest`/`crestX` (Schulterkante: Höhe, Abstand), `wide` (größte Breite), `sill` (Unterkante), `waist` (Einzug), `valley` (Mulde zwischen Haube und Kotflügel).
- **`nose`/`tail`:** je sechs Punkte von unten nach oben für Mitte `[y, z]` und Ecke `[x, y, z]`, `bow` bestimmt die Rundung im Grundriss, `lip` die Schärfe der Abrisskante.
- **`cabin`:** Glashaus mit Front- und Heckscheibe, Gürtellinie, Dachlinie. `windows` passt die Scheibenumrisse an, `roof` ist `body`, `black`, `carbon` oder `glass`.
- **`sculpt`:** freie Verschiebung der Fläche für Sicken, Hutzen, Kanten.
- **`front`, `rear`, `side`, `top`:** Leuchten, Öffnungen (`vents`), Diffusor, Auspuff, Kennzeichen, Griffe. **`gaps`:** Türen, Hauben, Stoßfänger.
- **`mirror`, `splitter`, `blade`, `cladding`, `brakes`, `rims` (drei Varianten), `spoilers` (drei Varianten), `interior`.**
- **`extra(h)`:** eigene Geometrie mit allen Helfern (Dachträger, Lufthutze, Überrollkäfig, Startnummern, Streben).

Anspruch: Man erkennt das Auto an Silhouette, Lichtsignatur und Front, auch in Grau. Keine Kästen, keine Kopie eines realen Modells. Pflicht je Auto: eigene Scheinwerfer mit Tagfahrlicht, Rück- und Bremslicht, Glas mit sichtbarem Innenraum, Spiegel, Grill oder Lufteinlass, Auspuff (außer Elektro), drei Felgen, drei Spoilervarianten, Fugen von Türen und Hauben.

Häufige Fehler: Radhaus schneidet die Leuchte an; Radlauf (`wide`) schmaler als `wheels.x`; Scheibenbasis steht höher als die Haube; Öffnung liegt außerhalb der Fläche und erscheint nicht; Punkte einer Leuchte laufen nicht im gleichen Sinn um.

## 5. Prüfen

Alles aus dem Hauptordner des Projekts starten. Bilder immer selbst ansehen und ehrlich beurteilen, dann verbessern.

```
node src/graphics/dev/tools/shoot.mjs bild.png "play.html?track=ridge&views=s=30|s=270|s=900|s=1300" --w=1920 --h=1080
node src/graphics/dev/tools/shoot.mjs auto.png "car.html?sheet&car=apex-07" --w=1920 --h=1080
node src/graphics/dev/tools/bench.mjs --track=ridge --passes=1
node --test
```

- `play.html`: vollständige Kette wie im Spiel. Parameter: `track` (coast, ridge, metro, dunes, forest, ridge-sprint, dunes-jump, coast-drag, preview), `theme`, `weather` (clear, sunset, night, rain), `s`, `lateral`, `phase`, `mode`, `cars`, `car`, `color`, `rims`, `spoiler`, `speed`, `steer`, `brake`, `drift`, `damage`, `boost`, `orbit`, `pitch`, `dist`, `height`, `fov`, `eye=x,y,z,tx,ty,tz`, `quality`, `steps`, `run`. `views=a|b|c` rendert mehrere Ansichten einer Szene in ein Blatt.
- `car.html`: Fahrzeug allein. `sheet` zeigt sechs Ansichten, sonst `yaw`, `pitch`, `dist`, `fov`, `tx/ty/tz`; außerdem `lod`, `cockpit`, `weather`, `brake`, `steer`, `rims`, `spoiler`, `color`, `dirt`, `damage`.
- Die Rechner hier haben keine Grafikkarte (Softwarerendering): Bildzeiten sagen nichts über echte Geräte. Aussagekräftig sind Zeichenaufrufe, Dreiecke, Speicher und Aufbauzeit.
- Mehrere Ansichten in einem Aufruf sind viel schneller als mehrere Aufrufe. Höchstens zwei Seiten gleichzeitig rendern (`--parallel=2`).
