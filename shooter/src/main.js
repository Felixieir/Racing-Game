import * as THREE from 'three'
import { patchChunks, SUN_TAPS, texturesLoading, U } from './gfx/materials.js'
import { Assets } from './gfx/assets.js'
import { Pipeline } from './gfx/pipeline.js'
import { TIERS } from './gfx/quality.js'
import { buildLevel } from './world/level.js'
import { Game, WIN_WAVE } from './game/game.js'
import { enemyMaterials } from './game/enemies.js'
import { SoldierView } from './char/soldier.js'
import { Sound } from './game/audio.js'
import { Hud, wrapHud } from './ui/hud.js'
import { Input } from './ui/input.js'
import { clamp, damp, smooth } from './world/util.js'

const $ = id => document.getElementById(id), store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('nebelwald.' + k)) ?? d } catch { return d } }, set: (k, v) => { try { localStorage.setItem('nebelwald.' + k, JSON.stringify(v)) } catch { /* privater Modus */ } } }
const test = new URLSearchParams(location.search).get('test'), O = { q: 'auto', s: 20, fov: 72, vol: 80, toggleAds: false, fps: false, ...store.get('opt', {}) }
const canvas = $('view'), sound = new Sound(), input = new Input(canvas, O), hudEl = new Hud(), hud = wrapHud(hudEl)
let r, scene, cam, L, A, P, G, q, tier, pane = 'home', back = 'home', ready = false, running = false
const applyOpt = () => { O.sens = O.s * .0001; sound.setVol(O.vol / 100); $('fps').hidden = !O.fps }
applyOpt(); if (input.touch) document.documentElement.classList.add('istouch')

const KEYS = [['Bewegen', 'W A S D'], ['Umsehen und schießen', 'Maus, linke Taste'], ['Durchs Visier zielen', 'Rechte Maustaste'], ['Sprinten', 'Umschalt'], ['Nachladen', 'R'], ['Granate', 'G'], ['Ducken', 'C'], ['Springen', 'Leertaste'], ['Um die Ecke lehnen', 'Q und E'], ['Ausrüstung auffüllen', 'F'], ['Feuermodus wechseln', 'B'], ['Pause', 'Esc oder P']]
const pairs = (el, L) => { el.textContent = ''; for (const [a, b] of L) { const d = document.createElement('div'), t = document.createElement('dt'), v = document.createElement('dd'); t.textContent = a; v.textContent = b; d.append(t, v); el.append(d) } }
const TKEYS = [['Bewegen', 'Links ziehen'], ['Sprinten', 'Weit nach oben ziehen'], ['Umsehen', 'Rechts ziehen'], ['Schießen und dabei zielen', 'Feuer halten und ziehen'], ['Durchs Visier zielen', 'Visier'], ['Nachladen', 'Laden'], ['Aufstehen', 'Sprung oder Ducken']]
pairs($('klist'), input.touch ? TKEYS : KEYS)

function autoTier() {
  if (input.touch || Math.min(screen.width, screen.height) < 600) return 'niedrig'; const g = r.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'), n = String(e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER))
  if (/swiftshader|llvmpipe|software|basic render/i.test(n)) return 'niedrig'; if (/RTX|RX [5-9]\d{3}|Apple M\d|Radeon Pro|GTX 1[06][678]0|Arc/i.test(n)) return 'hoch'; return /Intel|UHD|Iris|Mali|Adreno|Vega/i.test(n) ? 'niedrig' : 'mittel'
}
const fog = () => { const V = P.mVol.uniforms; V.uSun.value.copy(L.sunDir); V.uSunCol.value.set(14.3, 10.9, 7.15); V.uFogCol.value.set(.19, .245, .31); V.uSkyFog.value.set(.5, .56, .6); V.uBaseY.value = 1; V.uDens.value = .0098 }
function setTier(t) { tier = t; Object.assign(q, TIERS[t]); L.forest.lodDist = q.lod; L.forest._sig = ''; P.scale = 1; P.setQuality(q); fog() }

async function boot() {
  const lb = $('lbar'), lt = $('ltext'), step = (t, k) => { lt.textContent = t; lb.style.transform = `scaleX(${k})`; return new Promise(f => setTimeout(f, 16)) }
  try { r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }) } catch { lt.textContent = 'WebGL 2 steht in diesem Browser nicht zur Verfügung. Bitte aktivieren Sie die Hardwarebeschleunigung oder verwenden Sie einen aktuellen Browser.'; lb.parentElement.hidden = true; return }
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); running = false; $('load').hidden = false; $('ready').hidden = true; lt.textContent = 'Die Grafikkarte hat die Verbindung verloren. Bitte laden Sie die Seite neu.'; show('home'); $('menu').classList.remove('off') })
  patchChunks(); tier = test || (O.q === 'auto' ? autoTier() : O.q); if (!TIERS[tier]) tier = 'mittel'; q = { ...TIERS[tier] }; SUN_TAPS.value = q.taps
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, .06, 420)
  await step('Umgebung wird geladen', .04); let n = 0; A = await new Assets().load(x => { step('Umgebung wird geladen', .04 + ++n * .08); return x })
  L = await buildLevel(r, scene, A, q, step); L.probe(); P = new Pipeline(r, scene, cam, q); fog()
  await step('Einheiten rücken an', .9); G = new Game({ scene, cam, level: L, assets: A, sound, hud })
  // Alle Shader und Texturen vorab übersetzen, damit das Spiel später nicht stockt
  const d = new SoldierView(A, enemyMaterials().schuetze, scene); d.world = L.world; d.update(.016, { pos: new THREE.Vector3(1.5, G.T.height(1.5, 50), 50), yaw: 0, speed: 0, aim: new THREE.Vector3(0, 0, -1), aiming: true, crouch: false }); G.player.update(.016, input.I); G.fx.muzzle(new THREE.Vector3(1.5, 7, 50), new THREE.Vector3(0, 0, -1), false); G.fx.shell(G.player.pos, new THREE.Vector3()); for (const k in G.fx.dec) G.fx.hole(G.player.pos, new THREE.Vector3(0, 1, 0), k); G.fx.scorch(G.player.pos)
  G.fx.update(.01, cam, P.mVol.uniforms); await Promise.all(texturesLoading); await step('Letzte Vorbereitungen', .96); L.update(cam, 0); if (r.compileAsync) await r.compileAsync(scene, cam); P.render(.016, L.sun); d.dispose(); G.fx.clear(); G.player.setVisible(false)
  await step('Bereit', 1); $('load').hidden = true; $('ready').hidden = false; best(); ready = true; canvas.classList.add('on'); running = true; last = performance.now(); requestAnimationFrame(frame); $('go').focus({ preventScroll: true })
}
const best = () => { const b = store.get('best', null); $('best').textContent = b ? `Bestwert: ${b.score.toLocaleString('de-DE')} Punkte, Welle ${b.wave}` : '' }

// --- Menüsteuerung
function show(id) { pane = id; $('menu').dataset.p = id; $('menu').scrollTop = 0; for (const e of document.querySelectorAll('.pane')) e.hidden = e.id !== id }
function play() { $('menu').classList.add('off'); document.activeElement?.blur?.(); hud.show(true); $('touch').hidden = !input.touch; input.clear(); input.on = true; input.lock(); sound.init(); G.state = G.held || 'play'; G.held = null; canvas.classList.add('on') }
function pause() { if (!input.on || G.state !== 'play') return; input.on = false; input.unlock(); G.held = G.state; G.state = 'pause'; hud.show(false); $('touch').hidden = true; show('pausep'); $('menu').classList.remove('off'); $('resume').focus({ preventScroll: true }) }
function begin() { sound.init(); G.held = null; input.I.crouch = false; input.m.a = false; input.t.a = false; const d = document.querySelector('#diff input:checked')?.value || 'normal'; G.start(d); play(); if (input.touch) document.documentElement.requestFullscreen?.().then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {}) }
function toMenu() { G.clear(); G.state = 'menu'; G.held = null; G.player.setVisible(false); hud.show(false); input.on = false; input.unlock(); Object.assign(P.fx, { hurt: 0, dead: 0, ads: 0 }); shotT = 0; show('home'); best(); $('menu').classList.remove('off') }
function finish(won) {
  input.on = false; input.unlock(); $('touch').hidden = true; hud.show(false); const S = G.stats, w = G.wave, b = store.get('best', null), rec = !b || G.score > b.score; if (rec && G.score > 0) store.set('best', { score: G.score, wave: w })
  $('etitle').textContent = won ? 'Ruine gehalten' : 'Gefallen'; $('etext').textContent = won ? `Alle ${WIN_WAVE} Wellen abgewehrt.` : w ? `Der Gegner hat Sie in Welle ${w} überwältigt.` : 'Der Einsatz ist gescheitert.'
  const m = Math.floor(S.t / 60), s = Math.floor(S.t % 60); pairs($('stats'), [['Punkte' + (rec && G.score ? ' (Bestwert)' : ''), G.score.toLocaleString('de-DE')], ['Abschüsse', S.kills], ['Kopftreffer', S.heads], ['Trefferquote', S.shots ? Math.round(S.hits / S.shots * 100) + ' %' : '–'], ['Zeit', m + ':' + String(s).padStart(2, '0')], ['Welle', w]]); $('more').hidden = !won; show('end'); $('menu').classList.remove('off'); $('again').focus({ preventScroll: true })
}
input.pause = pause; input.action = a => { if (G?.state === 'play') G.player[a]() }
$('go').onclick = begin; $('resume').onclick = play; $('again').onclick = begin; $('quit').onclick = $('home2').onclick = toMenu; $('more').onclick = () => { G.endless = true; G.rest = 8; G.held = 'play'; play() }
for (const b of document.querySelectorAll('[data-go]')) b.onclick = () => { back = pane; show(b.dataset.go) }; for (const b of document.querySelectorAll('.back')) b.onclick = () => show(back)
$('full').onclick = () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {}) }
for (const [id, k, num] of [['o-q', 'q'], ['o-s', 's', 1], ['o-f', 'fov', 1], ['o-v', 'vol', 1], ['o-t', 'toggleAds', 2], ['o-p', 'fps', 2]]) { const e = $(id); num === 2 ? e.checked = O[k] : e.value = O[k]; const f = () => { O[k] = num === 2 ? e.checked : num ? +e.value : e.value; $('o-fv').textContent = O.fov + '°'; applyOpt(); if (k === 'q' && ready) setTier(O.q === 'auto' ? autoTier() : O.q); const { sens, ...sv } = O; store.set('opt', sv) }; e.addEventListener('input', f); $('o-fv').textContent = O.fov + '°' }
document.addEventListener('click', e => { if (e.target.closest('button')) { sound.init(); sound.ui() } }); addEventListener('resize', () => { if (P) P.resize() }); document.addEventListener('visibilitychange', () => { if (document.hidden) pause() })

// --- Kamerafahrten im Menü
const SHOTS = [[[20, 1.5, 33], [23, 2.1, 29.5], [0, 7.5, 0]], [[-31, 1.8, -21], [-27, 1.4, -24], [0, 8, 2]], [[4, 1.1, 58], [-1, 1.7, 55], [-6, 6.5, 20]], [[31, 1.7, -39], [27, 1.5, -43], [40, 5.5, -62]]]; let shotT = 0
function menuCam(dt) { shotT += dt; const D = 15, i = Math.floor(shotT / D) % SHOTS.length, k = (shotT % D) / D, [a, b, t] = SHOTS[i], x = a[0] + (b[0] - a[0]) * k, z = a[2] + (b[2] - a[2]) * k, h = a[1] + (b[1] - a[1]) * k; cam.position.set(x, G.T.height(x, z) + h, z); cam.lookAt(t[0], t[1], t[2]); if (cam.fov !== 58) { cam.fov = 58; cam.updateProjectionMatrix() } cam.updateMatrixWorld(true); P.fx.fade = Math.min(1, smooth(0, .06, k) * smooth(1, .94, k)) }

// --- Hauptschleife mit dynamischer Auflösung
let last = 0, acc = 0, cnt = 0, slow = 0, fast = 0, fpsT = 0, fpsN = 0
function adapt(ms) {
  if (O.q !== 'auto' || test) return; acc += ms; if (++cnt < 45) return; const m = acc / cnt; acc = cnt = 0; if (m > 21.5) { slow++; fast = 0 } else if (m < 14) { fast++; slow = 0 } else slow = fast = 0
  if (slow >= 2) { slow = 0; if (P.scale > .62) { P.scale = Math.max(.6, P.scale - (m > 32 ? .2 : .1)); P.resize() } else { const o = Object.keys(TIERS), i = o.indexOf(tier); if (i > 0) setTier(o[i - 1]) } } else if (fast >= 6 && P.scale < 1) { fast = 0; P.scale = Math.min(1, P.scale + .1); P.resize() }
}
function tick(dt, blind) {
  if (G.state === 'pause') dt = 0
  if (G.state === 'menu') menuCam(dt); else if (dt > 0) {
    const I = input.poll(dt); if (G.state !== 'play') Object.assign(I, { mx: 0, mz: 0, dx: 0, dy: 0, fire: false, ads: false, jump: false }); G.update(dt, I); input.flush(); const p = G.player, X = P.fx; X.fade = damp(X.fade, 1, 3, dt); X.ads = p.vm.S.ads; X.hurt = damp(X.hurt, p.dead ? .5 : clamp((55 - p.hp) / 75, 0, .75) + (p.hurtT < .25 ? .35 : 0) + p.out * .5, 8, dt); X.dead = damp(X.dead, p.dead ? 1 : 0, 2, dt); U.zoom = cam.fov / 72
    sound.listener(p.eye, p.yaw); sound.quiet = G.alive > 0; hud.update(G, dt); if (input.touch) document.querySelector('[data-t=use]').hidden = !hudEl._p || !hudEl._p.startsWith('Ausrüstung auf')
    if ((G.state === 'dead' || G.state === 'won') && input.on) { G.endT += dt; if (G.endT > (G.state === 'dead' ? 2.6 : 1.8)) finish(G.state === 'won') }
  }
  G.fx.update(dt, cam, P.mVol.uniforms); if (blind) return; L.update(cam, dt); const M = G.fx.moteU; M.tS.value = L.sun.shadow.map?.texture || null; M.uSM.value.copy(L.sun.shadow.matrix); M.uPx.value = P.h / (2 * Math.tan(cam.fov * Math.PI / 360)); r.info.reset(); P.render(dt, L.sun)
}
function frame(t) {
  if (!running) return; requestAnimationFrame(frame); const ms = t - last; last = t; if (ms <= 0) return; tick(Math.min(.05, ms / 1000)); if (ms < 250) adapt(ms); fpsT += ms; fpsN++; if (fpsT > 500) { if (O.fps) $('fps').textContent = Math.round(1000 * fpsN / fpsT) + ' Bilder/s, ' + tier + ', ' + Math.round(P.scale * 100) + ' %'; fpsT = fpsN = 0 }
}
if (test) window.nebelwald = { get G() { return G }, get P() { return P }, get L() { return L }, get r() { return r }, cam: () => cam, input, tick, sound, stop() { running = false }, ready: () => ready }
boot().catch(e => { console.error(e); $('ltext').textContent = 'Beim Laden ist ein Fehler aufgetreten. Bitte laden Sie die Seite neu.' })
