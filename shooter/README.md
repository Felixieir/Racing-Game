# Nebelwald

Taktischer Ego-Shooter im Browser mit Three.js (WebGL 2). Eine Burgruine in einem Kiefernwald muss gegen acht Wellen gepanzerter Soldaten gehalten werden, danach geht es auf Wunsch endlos weiter.

Das Projekt ist eigenständig und berührt das Rennspiel im übrigen Repository nicht.

## Starten

```sh
cd shooter
npm ci
npm run dev      # Entwicklung
npm run build    # fertige Seite in dist/, läuft unter jedem Unterpfad
npm test         # Tests der Spiellogik
```

## Steuerung

| Aktion | Taste |
| --- | --- |
| Bewegen, sprinten | W A S D, Umschalt |
| Umsehen, schießen, zielen | Maus, linke Taste, rechte Taste |
| Nachladen, Granate | R, G oder mittlere Maustaste |
| Ducken, springen, lehnen | C, Leertaste, Q und E |
| Ausrüstung auffüllen, Feuermodus | F, B |
| Pause | Esc oder P |

Gamepads mit Standardbelegung und Touch-Geräte werden ebenfalls unterstützt.

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `src/gfx` | Materialien, Schatten, Nachbearbeitung (Umgebungsverdeckung, Nebel mit Lichtstrahlen, Bloom, Belichtung, AgX), Qualitätsstufen |
| `src/world` | Gelände, Wald, Ruine, Requisiten, Kollision |
| `src/char` | Soldaten mit inverser Kinematik und Ragdoll, Gewehr, Ich-Ansicht |
| `src/game` | Spieler, Gegner-KI, Wegfindung, Wellen, Effekte, synthetischer Klang |
| `src/ui` | Anzeige, Eingabe, Gestaltung |
| `tools` | Aufbereitung der 3D-Daten nach `public/assets` |

`?test=niedrig|mittel|hoch|ultra` erzwingt eine Qualitätsstufe und stellt `window.nebelwald` für automatische Prüfungen bereit.

Die Assets sind fertig eingecheckt. Neu erzeugen: `cd tools && sh build.sh` (benötigt die in `build.sh` genannten Quellpakete).

## Quellen und Lizenzen

| Inhalt | Quelle | Lizenz |
| --- | --- | --- |
| Kiefernwald, Ruine Montaigle, `evening_road_01_puresky`, `mossy_rock`, `brown_planks_04`, `rough_linen` | [Poly Haven](https://polyhaven.com), teils über [BabylonJS/Assets](https://github.com/BabylonJS/Assets) | CC0 |
| Explosives Fass | [BabylonJS/Assets](https://github.com/BabylonJS/Assets), verändert | CC BY 4.0 |
| Soldat „Vanguard“ mit Animationen | Mixamo, über die Beispiele von [three.js](https://github.com/mrdoob/three.js) | Mixamo-Nutzungsbedingungen |
| three.js, three-mesh-bvh | npm | MIT |
| Barlow Semi Condensed | Fontsource | OFL 1.1 |

Gewehr, Sandsäcke, Effekte und sämtliche Klänge entstehen im Code.
