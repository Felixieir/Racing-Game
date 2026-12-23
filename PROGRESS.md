# APEX · Übergabe

Branch codex/gameplay. Basis main f3005d9 ist die Vorschau für Claude. src/graphics bleibt ausschließlich bei Claude. Siehe CONTRACT.md. Lokaler Start mit Node 22.12+ oder 24, npm ci, npm run dev. Prüfen mit npm test und npm run build.

## 01 · Ausgangspunkt
- main war leer. Vertrag, Vite, Three.js r180, WebGL2-Vorschau auf main angelegt und gebaut.
- Erste Strecke Costa Aurea, AERA R1 und KI im Simulationsmodul. Separates Ersatzmodell und Umgebung in src/fallback. Erstes Profil mit Tuning, Fortschritt, lokalem Speichern. Hauptmotiv und Modusbilder für die Oberfläche liegen als WebP vor.
- Nächster Schritt: Einstiegspunkt von Vorschau auf feste Simulationsschritte, Eingabe, Kamera, HUD und Neustart umstellen. Noch kein integrierter Browser-Test.
- Danach alle Modi, Garage, Karriere, Sound, Einstellungen, Touch, Tests, Pages und PR. Originalgrafik und Tests auf Apple-Hardware stehen aus.

## 02 · Erste fahrbare Integration
- src/main.js verbindet createRace mit 120-Hz-Schritten, WebGL-Kamera und Tastatur/Controller/Pointer-Adapter. In Chromium (Software-WebGL) Costa Aurea mit Gegnern gestartet, W gedrückt, Beschleunigung im Bild beobachtet. 404 (vermutlich Favicon) noch zu prüfen. Simulationszeit läuft bei <10 FPS langsamer.
- Noch einfacher Startknopf und Textanzeige. Menü, HUD, Touch-Tasten und weitere Modi in der UI folgen.

## 03 · Simulation, Katalog und Ton
- 5 Streckenthemen, 8 Modi, 25 Datensätze, 5 Meisterschaften mit je 10 Events und Boss, 6 Tuningpfade, lokale JSON-Profile. Web-Audio-Motor, Geräusche und prozeduraler Soundtrack. Eigene 3D-Ersatzgrafik mit Studio und Wetter.
- npm test: 18 Tests bestanden. Headless-Audiotest prüft getrennt Start, Suspend, Resume und Offline-Mix. Kein Hörtest. Die Fahrzeuge teilen sich prozedurale Bauteile. Keine 25 handmodellierten Assets.
- Nächste Integration: UI, Audio und Moduswahl an main.js binden. Browser- und Mobiltests, Dokumentation und PR folgen.

## 04 · Integrierte Oberfläche
- Startmenü, Karriere, Händler, Garage, Einstellungen, HUD inkl. Minimap, Pause und Ergebnisse an Simulation, Web Audio und Profil angebunden. Zweite Startreihe im Fünferfeld. Fallback-Wetter, Licht und Garage integriert.
- Produktionsbuild erfolgreich, Vite meldet großes Bundle (Three.js). Chromium/SwiftShader: Hauptmenü in 1440×900, 1024×768, 390×844 und 844×390 gesehen. Doppelte Abstände korrigiert, Überschneidung zwischen Auto und Preisen in der Tablet-Garage korrigiert, Karriere und Rennstart geprüft. 20 Node-Tests inkl. simulierter Karriere über 50 Events.
- Offen: vollständiger Browserlauf mit Multi-Touch und Import/Export, Pages-Prüfung unter Unterpfad, reale Safari-/Controller-Tests, Claude-Integration.

## 05 · Browserprüfung
- Playwright prüft den Produktionsbuild unter /Racing-Game/ (npm run test:browser). Erfolgreich mit Chromium und Linux-WebKit: Navigation in fünf Größen, Strecken- und Wetterwahl, JSON-Export/Import, Händlerkauf, Spoiler, Reload, Pause, vollständiges Drag-Rennen, Bestzeit und Neustart. Keine JS- oder Konsolenfehler. Zwei gleichzeitige Kontakte, Loslassen und Beschleunigen zusätzlich über Chromium-CDP geprüft.
- Gamepad-Zugriff kann in eingebetteten Seiten gesperrt sein. Abfangen der Ausnahme und Rückfall auf Tastatur/Touch ergänzt. Nitro-Taste auf Touch gibt zugleich Gas. Erneuter Lauf folgt.
- Linux-WebKit ersetzt keine Geräteprüfung auf iPadOS. Performancewerte im Cloud-System mit Software-WebGL nicht auf Zielgeräte übertragbar.

## 06 · Strecken und Steuerung
- „Anpassen“ zeigt Streckenverlauf und Distanz aus denselben Punkten wie Physik und Minimap. Reduzierte Lenkhilfe wählbar, Empfindlichkeit über 100 % verkürzt die Reaktion auf digitale Lenkeingaben. Bestehende Spielstände erhalten die Standardhilfe.
- 23 Node-Tests bestanden, einschließlich simulierter Gamepad-Sperre, Triggern, Lenkhilfe und vollständiger Karriere. npm audit --omit=dev meldete keine bekannten Schwachstellen. Offen: abschließende Browser-/Buildprüfung, Pages-Konfiguration und PR.

## 07 · Ergebnisse und Übergang
- HUD meldet Nitro, Drift, Kontakt und Flug. Resultate zeigen Levelaufstiege und neu verfügbare Modelle. Ein Sieg ermöglicht den direkten Start des nächsten freigeschalteten Events. Garage auf 30 Bilder/s begrenzt. Three-Core und Renderer getrennt im Build, damit sie bei Spieländerungen im Cache bleiben.
- 23 Node-Tests und Produktionsbuild nach Formatierung bestanden. Erweiterte Browserprüfung mit Karrieresieg läuft. Inzwischen ist der Grafik-Zwischenstand 0077022 auf claude/graphics verfügbar. Nur in einer isolierten Kopie integrieren und testen, solange die Grafik parallel entwickelt wird.

## 08 · Grafik-Zwischenstand
- Browserlauf von 0784060 mit Ersatzgrafik erfolgreich in Chromium und Linux-WebKit, inklusive Karrieregewinn, Geld/XP und Folgeevent. Software-Rendering im Cloud-Test war langsam (kurze Messung mit parallelen Tests ca. 3–4 FPS). Keine belastbare Aussage zur Hardwareleistung.
- Neuer Befehl npm run build:graphics -- 00770227243046ab53d8c0fed08ba05f5f145ee0 liest den Grafik-Commit aus dem lokalen Git-Objektspeicher. Temporäre Kopie für Vite, Ausgabe dist, keine Änderung an src/graphics. Vorher ggf. git fetch origin. Normaler Build erkennt das Modul automatisch nach dem späteren Merge.
- Kameraposen und Qualität angebunden, Matrizen vor dem Grafik-Update aktualisiert. „Kompakt“ nutzt die leichte Ersatzgrafik explizit. Vorschau mit 0077022 gebaut, 29 Node-Tests in kombinierter Kopie bestanden, Studio und Coast visuell geprüft. Kameras und Wechsel auf Kompakt in Chromium ohne WebGL-Fehler. Noch kein kompletter Browser-Durchlauf aller Events mit Claude-Grafik.
- Auf claude/graphics sind viele Fahrzeugdesigns und mehrere Welten noch Platzhalter. Auf diesem Branch bewusst kein Grafik-Merge während der parallelen Entwicklung.

## 09 · Spielbare Version und private Vorschau
- Fokus auf spielbare Version. Keine weiteren Erweiterungen vor der Geräteabnahme. Detaillierte Szenen erhalten vor dem Aufbau eine Ladeanzeige und sperren doppelte Eingaben. Grafikstufen Niedrig und Kompakt sparen MSAA beim ersten WebGL-Kontext. Anleitungen und Lizenzhinweise ergänzt.
- Privater Vorschau-Build mit Grafik-Commit 00770227243046ab53d8c0fed08ba05f5f145ee0 in /workspace/scratch/apex-preview. Port 3000, Cloud-Neustart eingerichtet. HTTP 200 für Einstiegsseite und JavaScript auf Netzwerkadresse geprüft. Keine Veröffentlichung auf GitHub Pages.
- Getrennt geprüft: Produktionsbuild mit Ersatzgrafik, 23 Node-Tests. Im kombinierten Build Chromium mit aktivem WebGL2, Sichtprüfung von Garage, Start, Verfolger-, Nah-, Hauben- und Cockpitkamera sowie Wechsel auf Kompakt. Keine WebGL-Fehler im Prüflauf. Ladeanzeige vor und nach Aufbau geprüft.
- Chromium mit Ersatzgrafik abschließend bestanden, einschließlich zweier gleichzeitiger Kontakte, Kauf und Neuladen, Import/Export, Drag-Ziel, Bestzeit, Neustart, Karrieresieg, Auszahlung, Folgeevent und Konsole.
