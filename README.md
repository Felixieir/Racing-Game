# APEX

[APEX im Browser spielen](https://felixieir.github.io/Racing-Game/)

APEX ist ein 3D-Arcade-Rennspiel für WebGL 2 mit Three.js r180, ES-Modulen und Vite. Es gibt fünf Schauplätze, acht Spielmodi, 25 abstimmbare Fahrzeugprofile und fünf Meisterschaften mit je zehn Events.

## Lokal spielen

Node 22.12+ oder 24 und npm installieren. Im Checkout ausführen

```sh
npm ci
npm run dev
```

Die von Vite ausgegebene Adresse unter `/Racing-Game/` im Browser öffnen. Auf der Startseite einen Modus wählen, über **Anpassen** Strecke, Bedingungen, Rundenzahl und Fahrzeug einstellen und das Rennen starten. Für iPad oder Smartphone im selben Netz funktioniert auch `npm run dev -- --host 0.0.0.0`. Manche Controller-Funktionen brauchen HTTPS oder localhost.

## Steuerung

| Funktion | Tastatur | Standard-Gamepad | Touch |
| --- | --- | --- | --- |
| Gas, Bremse, Rückwärtsgang | W/S oder ↑/↓ | RT/LT | Rechte Pfeile |
| Lenken | A/D oder ←/→ | Linker Stick | Linke Pfeile |
| Handbremse | Leertaste | B | Drift |
| Nitro | Shift oder N bei Gas | A bei Gas | Blitz gibt zugleich Gas |
| Kamera | C | X | Kamerasymbol |
| Zurücksetzen | R | Y | Kreispfeil |
| Pause | Esc oder P | Start | Pausensymbol |

Beim Weitsprung Gas in der Luft lösen. Mit Gas und Bremse die Fahrzeugnase senken oder anheben. Am Controller dafür den linken Stick vertikal bewegen. Für Drifts in die Kurve lenken, die Handbremse kurz ziehen und gegenlenken. Bei Drag-Rennen Nitro schon beim Anfahren gedrückt halten. Die Schaltung arbeitet automatisch.

Unter **Einstellungen** lassen sich Lenkhilfe, Empfindlichkeit, automatisches Gas, Gegner, Touch-Tasten, Grafik und Lautstärken anpassen. Musik und Geräusche erzeugt die Web Audio API nach der ersten Interaktion.

## Karriere und Spielstände

Schnelle Rennen speichern Bestwerte. Credits und Erfahrung kommen aus der Karriere. Fünf verschiedene Siege einer Meisterschaft schalten ihr Bossrennen frei. Wer den Boss besiegt, erreicht die nächste Meisterschaft. Im Händler Fahrzeuge kaufen und in der Garage auswählen, aufrüsten und gestalten.

Der Spielstand liegt pro Browser und Website unter `apex.profile.v1` in localStorage. Privatmodus, das Löschen von Websitedaten oder eine neue Domain können den Zugriff darauf beenden. Vor dem Wechsel über die Einstellungen eine JSON-Datei exportieren und danach importieren. Ein Import wird vor der Übernahme validiert und bestätigt.

## Grafik und Zusammenarbeit

Der gemeinsame [Vertrag](CONTRACT.md) trennt Spiel und Grafik. Claude betreut `src/graphics/`. Der Einstiegspunkt `src/view.js` bindet dessen Fabrik automatisch ein, wenn `src/graphics/index.js` beim Build vorhanden ist. Die integrierte Grafik enthält 25 eigene Fahrzeugmodelle. **Kompakt** verwendet die einfachere Darstellung aus `src/fallback/`.

Zum isolierten Testen vor dem Zusammenführen sind Git und tar erforderlich. Die folgenden Befehle lesen den Grafikstand aus Git und bauen eine temporäre Kopie. Beide Branches bleiben unverändert.

```sh
git fetch origin
npm run build:graphics -- origin/claude/graphics
npm run preview
```

Für eine exakte Wiederholung statt des Branchnamens den Commit aus [PROGRESS.md](PROGRESS.md) angeben. Der normale Build überschreibt `dist/` wieder mit dem aktuellen Checkout.

## Prüfung und Auslieferung

```sh
npm test
npm run build
npx playwright install chromium webkit
npm run test:browser
BROWSER=webkit node e2e/browser.mjs
```

Die Browserprüfung startet einen eigenen lokalen Server unter dem Pfad `/Racing-Game/`. Mit `CHROMIUM=/pfad/zur/chromium` lässt sich ein vorhandener Browser wählen. Linux-WebKit liefert einen zusätzlichen Kompatibilitätstest. Eine Prüfung auf iPadOS und mit physischen Controllern bleibt erforderlich.

Der statische Inhalt von `dist/` lässt sich unter einem GitHub-Pages-Projektpfad ausliefern. Vite verwendet den Basispfad `/Racing-Game/`. Ein Webserver ist erforderlich. Das Öffnen von index.html als lokale Datei genügt nicht.

## Architektur

- `src/main.js` verwaltet die Sitzungen, DOM-Aktionen und festen Physikschritte von 1/120 s.
- `src/game/` enthält Streckensampling, Fahrmodell, Kontakte, Gegner, Rennregeln, Katalog und Profil.
- `src/view.js` besitzt Renderer und Kamera. Die grafische Darstellung liest Zustand und Kollisionsereignisse.
- `src/ui/`, `src/input.js` und `src/audio.js` liefern Menüs und HUD, Eingabegeräte und prozeduralen Ton.
- `tests/` umfasst unter anderem die automatisierte Karriere mit 50 Events. `e2e/` prüft die gebaute Anwendung im Browser.

Die Menübilder wurden für APEX generiert. Inter und Barlow Condensed kommen über Fontsource, die Symbole über Lucide. Alle Laufzeitressourcen werden mit der Anwendung ausgeliefert.
