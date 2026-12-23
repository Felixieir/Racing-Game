# APEX · Übergabe

**Aktueller Fokus ist eine durchgehend spielbare Version.** Die letzte Änderung am Spielcode auf `codex/gameplay` ist `15dac81`. Die Basis `main` war leer und enthält seit `f3005d9` das gemeinsame Grundgerüst und [CONTRACT.md](CONTRACT.md). Claude betreut `src/graphics/` auf `claude/graphics`. Auf dem Gameplay-Branch gibt es keine Änderungen in diesem Ordner.

## Weiterarbeiten

1. `git fetch origin` ausführen und die jüngsten Commits beider Branches mit dem unten genannten Stand vergleichen. Lokale Änderungen erhalten.
2. Mit Node 22.12+ oder 24 die Abhängigkeiten über `npm ci` installieren. `npm run dev` startet das Spiel. Details stehen in [README.md](README.md).
3. `npm test` und `npm run build` prüfen Simulation, Profil und den Produktionsbuild. `npm run test:browser` baut nochmals und prüft das Spiel unter `/Racing-Game/`. Chromium und WebKit für Playwright müssen installiert sein.
4. Zum isolierten Grafiktest `npm run build:graphics -- 00770227243046ab53d8c0fed08ba05f5f145ee0` ausführen. `npm run preview` startet dann den kombinierten Stand aus `dist/`. Für die neueste verfügbare Grafik die SHA durch `origin/claude/graphics` ersetzen. Der nächste normale Build überschreibt `dist/` wieder.
5. Die private Vorschau dieser Cloud-Umgebung läuft aus der getrennten Kopie `/workspace/scratch/apex-preview` auf Port 3000 mit Neustart beim Aufwachen. Sie enthält den Grafikstand `0077022`. GitHub Pages ist über relative Pfade vorbereitet. Es gab keine öffentliche Bereitstellung.

## Stand und Architektur

| Commit | Ergebnis |
| --- | --- |
| `f3005d9` | Vertrag vor Spielcode, Three.js r180, Vite, WebGL2-Testszene |
| `d5de383`, `576bad4` | Erste fahrbare Strecke Costa Aurea mit AERA R1 und vier Gegnern, eigener Fallback, Eingabe und Kamera |
| `16112eb` | Acht Modi, fünf Streckenthemen, 25 Fahrzeugprofile, Tuning, 50 Karriere-Events und Web Audio |
| `5b6ec91` | Deutsche Menüs, Garage, Händler, Einstellungen, HUD, Touch-Tasten und Ergebnisse |
| `a6797ac`, `dc74192` | Browserprüfungen, Schutz gegen gesperrte Gamepad-API, Streckenvorschau und Lenkhilfe |
| `0784060` | Levelmeldungen, Folgeevent, 30-Hz-Garage, getrennte Three.js-Bundles |
| `4e7a4a9` | Isolierter Grafikbuild und Unterstützung der optionalen Kamera- und Qualitätsfunktionen |
| `15dac81` | Ladeanzeige und Schutz gegen doppelte Eingaben beim Szenenaufbau, Anleitung und Lizenzhinweise |

- Die Simulation integriert in 1/120-Sekunden-Schritten entlang der Streckenmittellinie mit seitlichem Versatz. Lenkhilfe und Reifenkräfte unterstützen die Arcade-Steuerung. Die Federung ist ein vereinfachtes Feder-Dämpfer-Modell.
- Renderer und Kamera liegen in `src/view.js`. Die Grafik erhält den Zustand mit aktualisierter Kameramatrix. Ohne Grafikmodul oder bei der Einstellung **Kompakt** wird `src/fallback/` verwendet.
- Lokale Profile liegen unter `apex.profile.v1`. Das Spiel speichert nach Ergebnis, Kauf, Tuning oder Einstellungsänderung. Schnelle Rennen werten Rekorde, Karriere-Events zusätzlich Credits und XP.
- Der Browser aktiviert Web Audio über die erste Nutzerinteraktion. Motor, Effekte und Musik sind synthetisiert.

## Nachweise

- Frische Installation aus Git-Stand `15dac81`, 23 bestandene Node-Tests und erfolgreicher Vite-Build. Ein Test gewinnt alle 50 Karriere-Events auf Normal mit geskripteten Eingaben und kauft Fahrzeuge aus den Belohnungen.
- Chromium mit Ersatzgrafik hat Navigation in fünf Größen, zwei gleichzeitige Kontakte, Gas, Händlerkauf, Spoiler, Neuladen, Export/Import, Kamera, Pause, vollständiges Drag-Rennen, Bestzeit, Neustart, Karrieresieg, Auszahlung und Folgerennen geprüft. Keine JS- oder Konsolenfehler im erfolgreichen Lauf. Linux-WebKit hat den Durchlauf mit Tastatur auf `0784060` bestanden.
- Isolierter Grafikstand `0077022` mit Gameplay in einer separaten Kopie. 29 Tests einschließlich der Grafiktests bestanden. Garage und Küstenstart in Chromium mit WebGL 2 visuell geprüft. Verfolger-, Nah-, Hauben- und Cockpitansicht, Ladeanzeige und Wechsel auf Kompakt funktionierten ohne gemeldeten WebGL-Fehler.
- Kombinierter Produktionsbuild aus `15dac81` und `0077022` in Chromium. Das Karriere-Event „Startsignal“ auf Einfach und Grafikstufe Niedrig endete nach 10,864 s Spielzeit auf Platz 1. Im localStorage standen danach 200 XP und 8.200 CR statt der anfänglichen 5.000 CR. Keine gemeldeten Konsolen- oder WebGL-Fehler.
- Der Audiotest prüfte Start, Unterbrechung, Fortsetzung, Offline-Mix und Stummschaltung. Ein Hörtest auf Zielgeräten fehlt.

## Offen und bekannte Grenzen

- Kein Geräteversuch auf iPadOS, iPhone, Desktop-Safari oder mit einem physischen Controller. Vor weiteren Erweiterungen dort Fahrgefühl, Mehrfingereingaben, Ton und Bildrate prüfen. Das Gamepad wurde bislang mit simulierten Eingaben getestet.
- In der Cloud lief Software-WebGL bei parallelen Prüfungen teilweise mit 3–4 Bildern/s. Unter 10 Bildern/s läuft die Simulation durch die Zeitbegrenzung langsamer. Diese Messungen erlauben keine Aussage über die Leistung auf realer Mobilhardware.
- Die Ersatzgrafik nutzt gemeinsame Karosseriebauteile. Bei Claude sind noch mehrere Welten und viele individuelle Fahrzeugdesigns offen. Erst nach Abschluss seiner parallelen Arbeit den finalen Grafikstand integrieren. Vor dem Zusammenführen alle Modi und Streckenthemen mit den fertigen Assets erneut prüfen.
