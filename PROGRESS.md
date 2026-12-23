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
