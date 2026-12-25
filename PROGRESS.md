# APEX · Übergabe

## Freigabe und Integration

- Claude hat die gesamte Grafik in [PR #2](https://github.com/Felixieir/Racing-Game/pull/2) und in `src/graphics/PROGRESS.md` als fertig gemeldet. Die Veröffentlichung ist vom Nutzer freigegeben.
- Auf `codex/gameplay` sind `main` (5334df9) und `claude/graphics` (7429803) konfliktfrei integriert. Die Freigabe erfolgt über den gemeinsamen Pull Request auf `main`. Kein zusätzlicher Merge oder manueller Workflow für die Grafik nötig.
- Die integrierte Kamera verarbeitet auch die stückweise lineare Haubenkurve des TENEBRA. Der ältere Kameraersatz entfällt. Der Streckentest prüft die erwartete Welt direkt, da die Grafik ihre interne Tabelle nicht mehr exportiert. Der Browsertest wartet auf die bedienbare Rennanzeige.
- iPad-Anpassungen aus `4b6769d` betreffen Pixelbudget, Antialiasing, Ausrichtungswechsel, größere Touch-Ziele und Daumenbewegung zwischen den Pfeilen bei gehaltenem Gas.
- Frische Installation und Vite-Build unter `/Racing-Game/` erfolgreich. Vite weist auf die Größe des Hauptpakets hin (rund 439 kB gzip).
- [GitHub Pages](https://felixieir.github.io/Racing-Game/) ist öffentlich eingerichtet. Der Workflow `.github/workflows/pages.yml` testet und baut auf `main`, danach wird `dist/` veröffentlicht. Nach dem Merge den erfolgreichen Lauf, die ausgelieferten Dateien und einen anonymen Spielstart prüfen.

## Freigabetests für `a08a96b`

- `npm test` mit 46 bestandenen Tests. Simuliert wurden 1.000 Starts (25 Fahrzeuge × 5 Strecken × 8 Modi), 40 Fahrten bis zum Ergebnis oder zur freien Runde und die Karriere über 50 Events.
- Separate Prüfung der 3D-Szenen in Node mit 40 Strecken-Modus-Paaren und 25 Fahrzeugen im Studio. 425 Szenenaktualisierungen ohne Fehler bei Kameramatrizen, Transformationen, Geometrie und Freigabe der beobachteten Ressourcen.
- Chromium und Linux-WebKit mit Kompaktgrafik haben die Menüs, fünf Bildschirmgrößen, Export und Import, Kauf, Tuning, Neuladen, Pause, Drag-Rennen, Neustart und Karrieresieg samt Folgeevent geprüft. Keine gemeldeten Browserfehler. Chromium hat zusätzlich den Wechsel der Lenkrichtung bei gehaltenem Gas mit zwei Touch-Kontakten und alle vier TENEBRA-Kameras mit Detailgrafik geprüft.
- Die Cloud verwendet Software-WebGL. Tests auf einem physischen iPad oder in Safari auf iPadOS und belastbare Messwerte zur Bildrate stehen aus.

## Weiterarbeiten

1. `git fetch origin` ausführen und die jüngsten Commits beider Branches mit dem unten genannten Stand vergleichen. Lokale Änderungen erhalten.
2. Mit Node 22.12+ oder 24 die Abhängigkeiten über `npm ci` installieren. `npm run dev` startet das Spiel. Details stehen in [README.md](README.md).
3. `npm test` und `npm run build` prüfen Simulation, Profil und den Produktionsbuild. `npm run test:browser` baut nochmals und prüft das Spiel unter `/Racing-Game/`. Chromium und WebKit für Playwright müssen installiert sein.
4. Der normale Build enthält die integrierte Grafik. Für den Browsertest mit dieser Grafik `APEX_QUALITY=auto node e2e/browser.mjs` verwenden. Die Voreinstellung des Tests ist Kompakt.

## Frühere Meilensteine und Architektur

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

## Frühere Nachweise

- Frische Installation aus Git-Stand `15dac81`, 23 bestandene Node-Tests und erfolgreicher Vite-Build. Ein Test gewinnt alle 50 Karriere-Events auf Normal mit geskripteten Eingaben und kauft Fahrzeuge aus den Belohnungen.
- Chromium mit Ersatzgrafik hat Navigation in fünf Größen, zwei gleichzeitige Kontakte, Gas, Händlerkauf, Spoiler, Neuladen, Export/Import, Kamera, Pause, vollständiges Drag-Rennen, Bestzeit, Neustart, Karrieresieg, Auszahlung und Folgerennen geprüft. Keine JS- oder Konsolenfehler im erfolgreichen Lauf. Linux-WebKit hat den Durchlauf mit Tastatur auf `0784060` bestanden.
- Isolierter Grafikstand `0077022` mit Gameplay in einer separaten Kopie. 29 Tests einschließlich der Grafiktests bestanden. Garage und Küstenstart in Chromium mit WebGL 2 visuell geprüft. Verfolger-, Nah-, Hauben- und Cockpitansicht, Ladeanzeige und Wechsel auf Kompakt funktionierten ohne gemeldeten WebGL-Fehler.
- Kombinierter Produktionsbuild aus `15dac81` und `0077022` in Chromium. Das Karriere-Event „Startsignal“ auf Einfach und Grafikstufe Niedrig endete nach 10,864 s Spielzeit auf Platz 1. Im localStorage standen danach 200 XP und 8.200 CR statt der anfänglichen 5.000 CR. Keine gemeldeten Konsolen- oder WebGL-Fehler.
- Der Audiotest prüfte Start, Unterbrechung, Fortsetzung, Offline-Mix und Stummschaltung. Ein Hörtest auf Zielgeräten fehlt.

## Geräte und frühere Grenzen

- Kein Geräteversuch auf iPadOS, iPhone, Desktop-Safari oder mit einem physischen Controller. Vor weiteren Erweiterungen dort Fahrgefühl, Mehrfingereingaben, Ton und Bildrate prüfen. Das Gamepad wurde bislang mit simulierten Eingaben getestet.
- In der Cloud lief Software-WebGL bei parallelen Prüfungen teilweise mit 3–4 Bildern/s. Unter 10 Bildern/s läuft die Simulation durch die Zeitbegrenzung langsamer. Diese Messungen erlauben keine Aussage über die Leistung auf realer Mobilhardware.
- Die Ersatzgrafik nutzt gemeinsame Karosseriebauteile. Der neue integrierte Detailstand ist oben beschrieben.
