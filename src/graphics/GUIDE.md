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
| `track/` | `path.js` (Streckenabfragen), `road.js` (Fahrbahn), `blueprints.js` (Streckenvorschläge für das Spiel) |
| `worlds/` | Welten und gemeinsame Bausteine |
| `vehicles/` | Karosseriesystem, Räder, Innenraum, Materialien, Flotte; `designs/` eine Datei je Auto, `parts-*.js` Bauteile je Klasse |
| `fx/` | Partikel, Reifenspuren, Flammen, Lichthöfe, Regen, Linseneffekte, Spiegelungen auf nasser Straße (`wet.js`); Einstieg `effects.js` |
| `cameras/` | reine Posenrechner (`rig.js`, `viewpoints.js`), schreiben nie auf eine Kamera |
| `dev/` | Testseiten, Werkzeuge, Tests, `fixtures/` mit Strecken des Spiels und einem vollständigen Vertragsbild (wird nie vom Spiel geladen) |

`core/view.js` verbindet alles: Beim ersten `update` werden Strecke, Welt und Licht aufgelöst, dann `theme.build(...)`, Umgebungskarte, Flotte und Effekte.

**Welten werden geparkt und wiederverwendet.** `dispose()` gibt den gesamten Grafikspeicher frei, behält aber die fertig berechnete Welt der letzten Strecke. Ein Neustart derselben Strecke baut deshalb nichts neu auf. Daraus folgt für jede Welt:

- Kein Sitzungszustand in `build()`: nichts aus `state.cars` merken, in `update(frame)` immer `frame.state` lesen. `frame.time` beginnt bei jedem Neustart wieder bei 0.
- Typisierte Arrays von Geometrien und Texturen nach dem Hochladen nicht verwerfen, Three.js lädt sie beim nächsten Rennen erneut hoch.
- `ctx.scene` nicht in Variablen festhalten. Fahrzeuge und Effekte leben in `ctx.fork('session')` und werden wirklich gelöscht.

### Wichtige Eigenheiten

- **Tonemapping steckt im Material** (`axTone`), weil der Vertrag `NoToneMapping` vorgibt. Eigene Shader immer mit `shaderMaterial(ctx, …)` bauen und mit `gl_FragColor = vec4(axTone(axFog(c, vAxW)), a); #include <colorspace_fragment>` beenden. Lampenwerte mit `1 / lighting.exposure` skalieren, damit sie bei Nacht nicht überstrahlen.
- **`ctx.strip = true`** (Lampenlicht) und **`ctx.canopy = true`** (gebackene Baumschatten) müssen gesetzt sein, *bevor* das erste Material entsteht.
- `grid(nu, nv, fn)` erzeugt Normalen in Richtung du × dv; `{ flipped: true }` dreht sie. Unsichtbare Flächen sind fast immer falsch herum.
- `lathe(profil)` rotiert um die **X-Achse**, das Profil läuft in +x, damit die Normalen nach außen zeigen. Für stehende Teile `M.rz(Math.PI / 2)`.
- `box()` hat normierte UVs, `block()` aus `worlds/kit.js` hat UVs in Metern. Alle Oberflächenmuster (`SURF`) erwarten Meter.
- Zufall nur über `makeRng('name')`, nie `Math.random()`: gleiche Strecke ergibt gleiche Welt.
- Teure, streckenunabhängige Daten über `cached(schlüssel, fn)` aus `core/texgen.js` wiederverwenden.
- Alles, was GPU-Speicher belegt, über `ctx.own(...)` oder `ctx.texture(...)` anlegen, alles Sichtbare unter `ctx.root` hängen. Dann räumt `dispose()` vollständig auf.
- Arbeit, die nicht im ersten Bild sichtbar ist, als Generator über `ctx.job(gen(), priorität)` verteilen (`yield` etwa alle 3 ms).
- **Spiegelung der Fahrbahn im Auto** (`core/mirror.js`): Lack, Scheiben und Spiegel rechnen Asphalt, Randlinien und den eigenen Schatten analytisch. Aktiv, wenn `ctx.roadMirror` gesetzt ist (Qualität ab „medium“, nicht im Studio). Die Helligkeit des Asphalts steht als `roadAlbedo` in der Lichtvoreinstellung.

## 3. Eine Welt bauen

Vorlage: `worlds/alpine.js` mit `worlds/alpine-props.js`. Jede Welt hat eine eigene Datei `worlds/<name>.js` und einen Eintrag in `registry.js`, dort entscheiden Kennung, `mode` und `phase` über die Welt.

**Zwei Welten aus einem Aufbau:** ALPINE PASS und Tannenpass unterscheiden sich nur durch ein Objekt mit Vorgaben (`ALPS`, `WOODS` am Anfang von `alpine.js`): Höhe der Berge, Baumgrenze, Dichte und Arten der Bäume, Bodenfarben, Laub. Eine weitere Jahreszeit ist ein drittes Objekt.

```js
export const coast = {
  id: 'coast',
  lighting: { base: {}, clear: {}, sunset: {}, night: {}, rain: {}, any: {} }, // überschreibt sky/presets.js
  tunnels: path => false,            // true, wenn Tunnel vorkommen (Scheinwerfer am Tag)
  apron: [56, 150],                  // offene Strecken: Meter Straße vor dem Anfang und hinter dem Ende
  build({ ctx, path, state, lighting, sky, shadows, theme }) {
    // … alles aufbauen …
    return {
      surface: {                                 // Angaben für Effekte und Schmutz
        dirt: 0.004, dirtMax: 0.6,               // Verschmutzung je Sekunde und Obergrenze
        roughness: 0.25,                         // Unruhe der Fahrbahn (Federn, Kamera)
        dust: [0.45, 0.38, 0.28],                // Staubfarbe neben der Straße
        loose: 0,                                // 0 Asphalt … 1 loser Boden: Staub statt Reifenrauch
        track: [0.012, 0.012, 0.013]             // Farbe der Reifenspuren
      },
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
- `path.line` Startlinie, `path.finish` Ziel offener Strecken (sonst `null`), `path.rows` Startkästen malen, `path.from`/`path.to` Enden des befahrbaren Teils

Auf Rundkursen liegt die Startlinie laut Vertrag bei `s = 0`. Offene Strecken verlängert `core/view.js` um `theme.apron`, damit die Straße weder hinter dem Feld noch an der Ziellinie abbricht. `s` zählt dann ab dem neuen Anfang, die Startlinie steht 5 m vor dem vordersten wartenden Auto. Deshalb nie `0`, `6` oder `length` als Start oder Ziel annehmen. `props.ends()` setzt Zielbogen und Absperrungen.

**Befahrbar ist exakt `±path.half`.** Innerhalb dieser Breite darf nichts stehen, was nicht in `state.track.obstacles` steht. Feste Dinge beginnen frühestens bei `half + 0.4`. Fahrbahn und Gelände müssen dort exakt der Vertragshöhe folgen; `createLand`, `createRoad` und `createVerge` erledigen das.

### Bausteine

| Baustein | Zweck |
| --- | --- |
| `createRoad(ctx, path, stil, sichtbarkeit)` | Fahrbahn mit Markierung, Reifenspur, Nässe, Curbs, Rampen; Stiloptionen am Dateianfang: `marks` (eigene Farbe und Gummispuren als GLSL), `zebra`, `mirror` (Lichter in nasser Straße), `half`/`bands`/`range`/`flat` für befestigte Flächen neben der Strecke, `section` (Länge eines Zeichenaufrufs), `verge` (was sich am Rand in nasser Straße spiegelt) |
| `createLand(ctx, path, { relief, canopy, verge, blend, walls, peak, tunnels, focus, tuck, bridges })` | Höhenfeld um die Strecke, Licht, Sichtbarkeit; `height`, `probe`, `light`, `horizon`. `tuck` senkt das Gelände unter befestigte Flächen, `bridges` hält es unter Brücken frei |
| `createSurface(ctx, { layers })` + `meshLand(ctx, land, { paint, material })` | Bodenmaterial aus fünf Schichten und adaptives Geländenetz |
| `createVerge(ctx, land, { barrier, … })`, `sweep(...)` | Bankett, Stützmauern, Leitplanken, Zäune, Pfosten; beliebige Profile entlang der Strecke |
| `createKit(ctx, { light, signs, extend })` | Sammelt alle festen Bauteile in räumliche Blöcke mit einem Material: `kit.add(geo, stil, matrix)`, am Ende einmal `kit.finish()`. `kit.moving(k => …)` liefert ein bewegliches Einzelobjekt |
| `SURF`, `GLOW` | Oberflächenmuster und Leuchtgruppen. `kit.glow[i]` steuert die Helligkeit einer Gruppe, `kit.startLights` die Startampel |
| `signSheet(namen, extra)`, `createProps(...)` | Schilder, Werbetafeln, Startbogen, Kurvenpfeile, Masten, Hindernisse |
| `Items`, `createPlants`, `createTufts` | Vegetation: nah als Modell, fern als Impostor in einem Zeichenaufruf. `entries: [{ name, seed, tint }]`, `tint` färbt eine Art um (Herbstlaub) |
| `createLeaves`, `leafLitter` (`leaves.js`) | fallende Blätter um die Kamera, liegendes Laub als `marks` der Fahrbahn |
| `createRocks`, `boulder` | Felsen im Bodenmaterial |
| `canyon-rock.js` | geschichtete Felswände und Tafelberge entlang einer Linie; `settle()` glättet den Verlauf der Oberkante, `rock.update(camera)` wechselt auf ein grobes Netz |
| `createShade`, `sunTest` (`shade.js`) | gebackener Schatten aus einer Liste von Quadern oder aus einem eigenen Strahltest |
| `motorsport-props.js` | Tribünen, Boxen, Fahrerlager; auch SKY LAUNCH nutzt sie |
| `motorsport-crowd.js` | `People` sammelt Personen (`add(x, y, z, größe, POSE.…, zufall, farbe, sonne, himmel, lampe)`), `createCrowd` zeichnet sie mit zwei Dreiecken je Person, `createParked` parkende Autos, `createFlags` Fahnen |
| `planSpectators`, `createSpectators` (`spectators.js`) | Zuschauer offener Straßen: hinter Absperrungen an Start und Ziel, Gruppen in den engsten Kurven, abgestellte Autos. Erst planen, dann `spots` beim Pflanzen freihalten, dann bauen |
| `createLife`, `sideStreet` (`neon-life.js`) | Zuschauer, Passanten und geparkte Autos in NEON CITY, Lage der Seitenstraßen |
| `motorsport-screens.js` | Anzeigen mit Rundenzeit, Geschwindigkeit und Sprungweite aus dem Spielzustand |
| `cloudsea.js`, `basalt.js` | Wolkenmeer und Basaltsäulen von SKY LAUNCH |
| `waterMaterial`, `createLake`, `createWaterfall` | See, Meer (`waves > 0`), Wasserfall |
| `createLamps`, `findTunnel`, `createTunnel` | Lampenlicht auf Fahrbahn und Lack, Tunnel |
| `mountainTile` (`core/erosion.js`) | erodiertes Gebirge als Kachel |
| `createHalos` (`fx/glows.js`) | Lichthöfe um Lampen und Schilder, gesammelt in einem Zeichenaufruf |
| `ctx.lampAt(s, seitlich)` | Lampenlicht an einer Stelle der Strecke, für Rauch, Gischt und eigene Shader |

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
- **`mirror`, `splitter`, `blade`, `cladding`, `brakes`, `rims` (drei Varianten), `spoilers` (drei Varianten), `interior`.** Ein Spoiler ist eine fertige Art (`roof`, `hatch`, `wing`, `blade`, `bridge`) oder `{ kind, build: h => … }` mit eigener Form.
- **Freie Flächen:** `stations` und `rows` legen fest, wo der Käfig Punkte hat, `line` + `crease` ziehen eine Kante durch die Flanke, `profile` formt sie im Querschnitt, `deck(z, a)` hebt oder senkt Haube und Heck (z. B. Luftkanäle).
- **Leuchten:** Jede hat einen Kanal aus `CH` in `materials.js` (`drl`, `head`, `tail`, `brake`, …), `car.js` steuert die Helligkeit. Ab Stufe 2 übernehmen `LAMP.front` und `LAMP.rear` mit den Kanälen `front` und `rear`: dunkel, wenn die Scheinwerfer aus sind, und beim Bremsen auch von weitem hell. `far: [[x, y], …]` an einer Leuchte ist ihr einfacher Umriss für diese Stufen, Elemente mit `far: true` erscheinen nur dort und ersetzen feine Lichtlinien, `lods` begrenzt Leuchten und Öffnungen auf nahe Stufen.
- **Felgen:** Formen und Oberflächen sind in `wheels.js` angemeldet (`RIM_STYLES`, `RIM_FINISHES`). Ein Test prüft, dass jede im Auto genannte Felge existiert.
- **`pulls: true`:** Frontantrieb, die Vorderräder qualmen beim Anfahren (Kompaktwagen haben das von selbst).
- **Druck und Schrift:** `decals` (Flächen in Seiten-, Drauf-, Front- oder Heckansicht), `letters` (Schriftzüge aus Linien). `loose` steuert die Vereinfachung je Detailstufe.
- **Bauteile je Klasse:** `parts-hyper.js` (Finnen, Flügel, Tunnel, Lichtlinien), `parts-super.js`, `parts-sport.js` (Motorraum), `parts-offroad.js` (Träger, Leitern, Unterfahrschutz), Markenzeichen in `designs/brands*.js`.
- **Grenzen je Auto** (Dreiecke der vier Detailstufen): 76 000 / 22 000 / 6 600 / 2 900. `node src/graphics/dev/tools/cars.mjs apex-07` misst nach.
- **`extra(h)`:** eigene Geometrie mit allen Helfern (Dachträger, Lufthutze, Überrollkäfig, Startnummern, Streben). Dauert sie länger als etwa 10 ms, als Generator schreiben (`*extra(h)`) und zwischen den Teilen `yield` setzen.
- **Bau in kleinen Schritten:** `assemble` liefert ein Modell sofort (erstes Bild), `assembleSteps` baut die übrigen Detailstufen zwischen den Bildern. Bis eine Stufe fertig ist, bleibt die bisherige sichtbar. Im Speicher bleiben die Modelle der zuletzt benutzten acht Autos (etwa 13 MB je Auto).

Anspruch: Man erkennt das Auto an Silhouette, Lichtsignatur und Front, auch in Grau. Keine Kästen, keine Kopie eines realen Modells. Pflicht je Auto: eigene Scheinwerfer mit Tagfahrlicht, Rück- und Bremslicht, Glas mit sichtbarem Innenraum, Spiegel, Grill oder Lufteinlass, Auspuff (außer Elektro), drei Felgen, drei Spoilervarianten, Fugen von Türen und Hauben.

Häufige Fehler: Haube oder Luftkanal liegt tiefer als das Radhaus, dann schaut der Reifen durch das Blech; Helm oder Hutablage ragen durch eine schmale Kabine (`interior.seatX`, `floor`, `shelf`); Radhaus schneidet die Leuchte an; Radlauf (`wide`) schmaler als `wheels.x`; Scheibenbasis steht höher als die Haube; Öffnung liegt außerhalb der Fläche und erscheint nicht; Punkte einer Leuchte laufen nicht im gleichen Sinn um.

## 5. Prüfen

Alles aus dem Hauptordner des Projekts starten. Bilder immer selbst ansehen und ehrlich beurteilen, dann verbessern.

```
node src/graphics/dev/tools/shoot.mjs bild.png "play.html?track=ridge&views=s=30|s=270|s=900|s=1300" --w=1920 --h=1080
node src/graphics/dev/tools/shoot.mjs auto.png "car.html?sheet&car=apex-07" --w=1920 --h=1080
node src/graphics/dev/tools/bench.mjs --track=ridge --passes=1
node src/graphics/dev/tools/cars.mjs
node src/graphics/dev/tools/clear.mjs --track=ridge,ridge-sprint
node src/graphics/dev/tools/soak.mjs --sets=ridge:clear,ridge:rain:countdown --steps=12
node --test
```

- `npm run dev` und dann `/src/graphics/dev/`: **Labor** zum Selbstfahren mit einfacher Physik, Autopilot, Gegnern und Bedienfeld (Strecke, Wetter, Qualität, Auto, Farbe, Schaden, Kamera). Tasten: Pfeile oder WASD, Leertaste Handbremse, Umschalt Nitro, C Kamera, B Rückblick, R Neustart, H Bedienfeld. Auf dem iPad gibt es Bildschirmtasten.
- `soak.mjs`: fährt viele Sitzungen über die öffentliche Schnittstelle und prüft Grafikfehler, Speicherreste nach `dispose()`, unveränderten Zustand und unveränderte Kamera. Format `strecke:wetter:phase`.

- `clear.mjs`: vergleicht jedes Dreieck, jede Pflanze und jede Person einer Welt mit dem befahrbaren Korridor des Vertrags, ohne `--track` alle 15 Kurse. Nach jeder Änderung an Bauten oder Pflanzen laufen lassen.
- Tests in `dev/tests/`: `contract` (Vertrag, Neustarts, unveränderter Zustand), `drivable` (Fahrkorridor, Streckenvorschläge), `fleet` (25 Autos, Maße, Grenzen, Felgen, Bau in Schritten), `geo`, `path` (Verlängerung, Startlinie, Ziel), `rig` (Kameras, Zuordnung der Welten).

- `play.html`: vollständige Kette wie im Spiel. Parameter: `track` (coast, ridge, metro, dunes, forest, jeweils auch mit `-sprint`, dunes-jump, coast-drag, alpenpass, apex-ring, red-canyon, preview), `theme`, `weather` (clear, sunset, sunrise, night, rain), `s`, `lateral`, `phase`, `mode`, `cars`, `car`, `color`, `rims`, `spoiler`, `speed`, `steer`, `brake`, `drift`, `damage`, `boost`, `orbit`, `pitch`, `dist`, `height`, `fov`, `eye=x,y,z,tx,ty,tz`, `quality`, `steps`, `run`. `views=a|b|c` rendert mehrere Ansichten einer Szene in ein Blatt.
- `field=24&phase=countdown&time=0` stellt die Startaufstellung des Spiels auf (vorderste Reihe bei 24 m, auf Rundkursen −5 m).
- `play.html&run` bewegt die Autos wirklich vorwärts (nötig für Rauch, Gischt, Spuren). Dazu `steps` (Bilder vor der Aufnahme), `slide` (Schwimmwinkel), `hit` (Kollision), `land` (Landung), `side` und `cam=chase|near|hood|cockpit|rear|garage` mit `focus=front|rear|wheel|side|interior` für die Kameras aus `cameras/rig.js`.
- `car.html`: Fahrzeug allein. `sheet` zeigt sechs Ansichten, sonst `yaw`, `pitch`, `dist`, `fov`, `tx/ty/tz`; außerdem `lod`, `cockpit`, `weather`, `brake`, `steer`, `rims`, `spoiler`, `color`, `dirt`, `damage`.
- Die Rechner hier haben keine Grafikkarte (Softwarerendering): Bildzeiten sagen nichts über echte Geräte. Aussagekräftig sind Zeichenaufrufe, Dreiecke, Speicher und Aufbauzeit.
- Mehrere Ansichten in einem Aufruf sind viel schneller als mehrere Aufrufe. Höchstens zwei bis drei Seiten gleichzeitig rendern (`--parallel=2`).
