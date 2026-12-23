import * as THREE from 'three'
import { ARENA } from '../world/terrain.js'
import { scanMaterial, pbr, SUN_TAPS } from '../gfx/materials.js'
import { compose } from '../world/forest.js'
import { clamp, pick, rand } from '../world/util.js'
import { Enemy, TYPES } from './enemies.js'
import { FX } from './fx.js'
import { Nav } from './nav.js'
import { MAG, MAX_AMMO, MAX_NADES, Player } from './player.js'
import { waveList, WIN_WAVE } from './waves.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0)
export const DIFF = {
  leicht: { name: 'Leicht', dmg: .42, spread: 1.75, react: 1.6, pause: 1.35, count: .75 }, normal: { name: 'Normal', dmg: .68, spread: 1.35, react: 1.1, pause: 1.05, count: 1 }, schwer: { name: 'Schwer', dmg: 1.1, spread: .92, react: .75, pause: .8, count: 1.25 }
}
export class Game {
  constructor({ scene, cam, level, assets, sound, hud }) {
    Object.assign(this, { scene, cam, L: level, T: level.terrain, W: level.world, assets, sound, hud }); this.enemies = []; this.nades = []; this.drops = []; this.state = 'menu'; this.time = 0; this.diff = DIFF.normal; this.paths = []; this.stats = {}
    this.fx = new FX(scene, level, sound); this.veil = level.forest.trees.filter(t => t.kind === 'firS' && Math.hypot(t.x, t.z) < ARENA + 10)
    this.W.dyn.length = 0; this.barrels(); this.nav = new Nav((x, z) => this.W.touches(x, this.T.height(x, z) + .75, z, .42) || this.W.near(x, z).some(t => Math.hypot(t.x - x, t.z - z) < t.r + .42) || this.W.dyn.some(b => Math.hypot(b.pos.x - x, b.pos.z - z) < .75), (x, z) => this.T.height(x, z)); this.cover = this.nav.coverCells(); this.player = new Player(this); this.nadeMesh()
  }
  // --- Ablauf
  start(diff) { this.diff = DIFF[diff] || DIFF.normal; this.diffKey = diff; this.clear(); this.player.reset(); this.stats = { kills: 0, heads: 0, shots: 0, hits: 0, t: 0 }; this.score = 0; this.wave = 0; this.queue = []; this.rest = 7; this.state = 'play'; this.endless = false; this.intel = null; this.combo = 0; this.comboT = 0; this.hud.reset(); this.hud.banner('Sichern Sie die Burgruine', 'Feindkontakt in Kürze. Munitionskisten sind auf dem Kompass markiert.'); this.sound.radio() }
  clear() { for (const e of this.enemies) e.view.dispose(); this.enemies.length = 0; this.W.dyn = this.W.dyn.filter(d => d.barrel); for (const b of this.W.dyn) { b.dead = false; b.hp = 45; b.fuse = 0; b.mesh.visible = true } for (const n of this.nades) this.scene.remove(n.m); this.nades.length = 0; this.drops.length = 0; this.paths.length = 0; this.fx.clear() }
  nextWave() { this.wave++; this.queue = waveList(this.wave, this.diff.count); this.total = this.queue.length; this.spawnT = 0; const a = rand(6.28); this.front = [a, a + rand(1.6, 3.2), a + rand(3.4, 5)]; this.hud.banner('Welle ' + this.wave, this.total + ' Gegner im Anmarsch'); this.sound.radio() }
  get alive() { return this.enemies.reduce((n, e) => n + !e.dead, 0) }
  spawn(type) {
    const P = this.player.pos, fw = V(-Math.sin(this.player.yaw), 0, -Math.cos(this.player.yaw)); for (let i = 0; i < 40; i++) { const a = pick(this.front) + rand(-.5, .5), R = rand(46, ARENA - 1), x = Math.sin(a) * R, z = Math.cos(a) * R, dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz); if (d < 34 || !this.nav.free(x, z)) continue; const h = this.T.height(x, z) + 1.4, vis = (dx * fw.x + dz * fw.z) / d > .5 && d < 80 && i < 30 && this.W.clear(this.player.eye, V(x, h, z)) && !this.veiled(this.player.eye, V(x, h, z)); if (vis) continue; const e = new Enemy(this, type, x, z); e.known = P.clone(); this.enemies.push(e); this.W.dyn.push(e); return true } return false
  }
  // Junge Fichten verdecken die Sicht, auch wenn sie keine Kugeln aufhalten
  veiled(a, b) { const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz; if (L2 < 9) return false; for (const t of this.veil) { const k = ((t.x - a.x) * dx + (t.z - a.z) * dz) / L2; if (k <= 0 || k >= 1) continue; const px = a.x + dx * k - t.x, pz = a.z + dz * k - t.z, y = (a.y + (b.y - a.y) * k - t.y) / t.H; if (y > .12 && y < .85) { const r = t.R * .62 * (1 - y); if (px * px + pz * pz < r * r) return true } } return false }
  askPath(e, x, z, cb) { this.paths.push({ e, x, z, cb }) }
  pickSpot(e) {
    const P = this.player, K = e.K, kn = e.known || P.pos, eye = V(kn.x, kn.y + 1.5, kn.z), pref = (K.min + K.max) / 2; let best = null, bs = -1e9, n = 0; const flank = Math.random() < (e.type === 'stuermer' ? .5 : .28), fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw)
    for (let i = 0; i < 260 && n < 13; i++) { const c = this.cover[Math.random() * this.cover.length | 0], x = c[0], z = c[1], dp = Math.hypot(x - kn.x, z - kn.z); if (dp < K.min || dp > K.max) continue; const de = Math.hypot(x - e.pos.x, z - e.pos.z); if (de > 40 || de < 1.5) continue; if (this.enemies.some(o => o !== e && !o.dead && o.job && o.job.x !== undefined && Math.hypot(o.job.x - x, o.job.z - z) < 2.5)) continue; n++
      const y = this.T.height(x, z), lo = !this.W.clear(eye, V(x, y + .85, z)), hi = this.W.clear(eye, V(x, y + 1.6, z)), side = (x - P.pos.x) * fx + (z - P.pos.z) * fz, s = (lo ? 1.6 : 0) + (hi ? 1.1 : lo ? -.3 : -1.2) - de * .035 - Math.abs(dp - pref) * .03 + (flank ? -side / dp * 1.3 : 0) + rand(.5); if (s > bs) { bs = s; best = { x, z, cover: lo, stand: hi } } }
    if (!best) { const a = rand(6.28), R = rand(K.min, K.max), x = kn.x + Math.cos(a) * R, z = kn.z + Math.sin(a) * R; if (this.nav.free(x, z)) best = { x, z, cover: false, stand: true } } return best
  }
  // --- Schüsse, Explosionen
  fireRay(o, d, dmg, muzzle) {
    const h = this.W.raycast(o, d, 260); const end = h ? h.point : V().copy(o).addScaledVector(d, 260); if (Math.random() < .55) this.fx.tracer(muzzle, end, false); if (!h) return
    this.fx.impact(h, d); this.sound.impact(h.kind, h.point); if (h.enemy) { this.stats.hits++; const e = h.enemy, was = e.dead; e.damage(dmg * clamp(1.12 - h.t * .003, .7, 1.05), h.part, d, h.point); this.hud.hit(h.part === 'head', e.dead && !was); if (!e.dead) this.sound.hit(h.part === 'head') } else if (h.barrel) { h.barrel.hp -= dmg; if (h.barrel.hp <= 0 && !h.barrel.fuse) h.barrel.fuse = .06; this.hud.hit(false, false) }
    for (const e of this.enemies) if (!e.dead && e.pos.distanceToSquared(h.point) < 12) { e.sup = Math.min(1, e.sup + .3); if (!e.see) e.alert() }
  }
  onKill(e, part, boom) {
    const S = this.stats; S.kills++; let p = e.K.score, x = []; if (part === 'head') { S.heads++; p += 50; x.push('Kopftreffer') } if (boom) { p += 30; x.push('Explosion') } const d = e.pos.distanceTo(this.player.pos); if (d > 45) { p += 40; x.push('Fernschuss') } this.combo = this.comboT > 0 ? this.combo + 1 : 1; this.comboT = 4; if (this.combo > 1) { p += 25 * (this.combo - 1); x.push('Serie ×' + this.combo) } this.score += p; this.hud.feed(e.K.name, p, x); this.sound.kill(); this.drops.push({ p: e.view.gun.position, e, n: e.type === 'schwer' ? 40 : 20 }); this.W.dyn.splice(this.W.dyn.indexOf(e), 1); const dead = this.enemies.filter(q => q.dead); if (dead.length > 9) { dead[0].gone = true }
  }
  explode(p, own = true) {
    this.fx.explode(p); this.sound.boom(p); const P = this.player, R = 7.5, c = V().copy(p); c.y += .35
    for (const e of [...this.enemies]) { if (e.dead) continue; const t = V().copy(e.pos); t.y += 1; const d = t.distanceTo(c); if (d < R && (d < 2 || this.W.clear(c, t, false))) { const was = e.dead; e.damage(190 * (1 - d / R) ** .8, 'body', V().subVectors(t, c).normalize(), null, true); if (e.dead && !was) this.hud.hit(false, true) } }
    const d = P.eye.distanceTo(c); if (d < R * .8 && this.W.clear(c, P.eye, false)) P.hurt(105 * (1 - d / (R * .8)), p, true); P.shake = Math.min(1.2, P.shake + clamp(1.5 - d / 20, 0, 1.2))
    for (const b of this.W.dyn) if (b.barrel && !b.dead && b.pos.distanceTo(c) < 5.5 && !b.fuse) b.fuse = rand(.12, .4)
  }
  nadeMesh() { const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: 0x38402c, roughness: .55, metalness: .3 }), k = new THREE.MeshStandardMaterial({ color: 0x777468, roughness: .4, metalness: .9 }); const b = new THREE.Mesh(new THREE.SphereGeometry(.034, 18, 14), m); b.scale.y = 1.2; const c = new THREE.Mesh(new THREE.CylinderGeometry(.013, .015, .026, 12), k); c.position.y = .048; const h = new THREE.Mesh(new THREE.BoxGeometry(.012, .06, .004), k); h.position.set(0, .03, .035); h.rotation.x = .25; g.add(b, c, h); g.traverse(o => { o.castShadow = true }); this.nm = g }
  throwNade(p, v) { const m = this.nm.clone(); m.position.copy(p); this.scene.add(m); this.nades.push({ m, p, v, t: 2.7, w: V(rand(-9, 9), rand(-4, 4), rand(-9, 9)) }) }
  updNades(dt) {
    for (let i = this.nades.length - 1; i >= 0; i--) { const n = this.nades[i]; n.t -= dt; n.v.y -= 9.8 * dt; const l = n.v.length() * dt; if (l > 1e-5) { const h = this.W.raycast(n.p, V().copy(n.v).normalize(), l + .04, {}); if (h && h.kind !== 'flesh') { const vn = n.v.dot(h.normal); n.v.addScaledVector(h.normal, -1.42 * vn).multiplyScalar(h.kind === 'ground' ? .58 : .7); n.p.addScaledVector(h.normal, .015); n.w.multiplyScalar(.6); if (Math.abs(vn) > 1) this.sound.impact('ground', n.p) } else n.p.addScaledVector(n.v, dt) }
      const y = this.T.height(n.p.x, n.p.z) + .035; if (n.p.y < y) { n.p.y = y; if (n.v.y < 0) n.v.y = 0; n.v.multiplyScalar(Math.exp(-4 * dt)) } n.m.position.copy(n.p); n.m.rotation.x += n.w.x * dt; n.m.rotation.z += n.w.z * dt; if (n.t <= 0) { this.scene.remove(n.m); this.nades.splice(i, 1); this.explode(n.p) } }
  }
  barrels() {
    const part = this.assets.parts('barrel'), mat = scanMaterial(pbr('barrel'), { rough: 1 }); let bb = new THREE.Box3(); for (const p of part) { p.geometry.computeBoundingBox(); bb.union(p.geometry.boundingBox) } const H = bb.max.y - bb.min.y, k = .92 / H, r = .31
    for (const [x, z] of [[11.2, 29.2], [20.4, 29.8], [-14.2, 29.2], [-22.6, 25.8], [27.8, -8.2], [22.8, -14.8], [-23.2, -18.8], [-9, -26.4], [-16.4, -28], [44, 16.4], [-47.6, 4.4], [6.5, 50.6]]) {
      const y = this.T.height(x, z) - .03, ry = rand(6.28), g = new THREE.Group(); for (const p of part) { const m = new THREE.Mesh(p.geometry, mat); m.castShadow = m.receiveShadow = true; g.add(m) } g.applyMatrix4(compose(x, y - bb.min.y * k, z, ry, k)); this.scene.add(g)
      const b = { barrel: true, mesh: g, hp: 45, dead: false, fuse: 0, solid: true, pos: V(x, y, z), r, h: .92, ray: (o, d, t) => { const ox = o.x - x, oz = o.z - z, A = d.x * d.x + d.z * d.z, B = ox * d.x + oz * d.z, C = ox * ox + oz * oz - r * r, q = B * B - A * C; if (q < 0 || A < 1e-8) return null; const s = (-B - Math.sqrt(q)) / A, py = o.y + d.y * s; if (s < 0 || s > t || py < y || py > y + .92) { if (d.y < 0) { const s2 = (y + .92 - o.y) / d.y, X = ox + d.x * s2, Z = oz + d.z * s2; if (s2 > 0 && s2 < t && X * X + Z * Z < r * r) return { t: s2, kind: 'metal', normal: UP.clone(), barrel: b } } return null } return { t: s, kind: 'metal', normal: V((ox + d.x * s) / r, 0, (oz + d.z * s) / r), barrel: b } } }; this.W.dyn.push(b)
    }
  }
  // Aufsammeln und Munitionskisten
  interact(use) {
    const P = this.player; let msg = ''; for (let i = this.drops.length - 1; i >= 0; i--) { const d = this.drops[i]; if (d.e.gone) { this.drops.splice(i, 1); continue } if (d.e.t > .6 && d.p.distanceTo(P.pos) < 1.7 && P.ammo < MAX_AMMO) { P.ammo = Math.min(MAX_AMMO, P.ammo + d.n); this.sound.pickup(); this.hud.note('+' + d.n + ' Schuss'); this.drops.splice(i, 1) } }
    this.crateT = Math.max(0, (this.crateT || 0)); for (const c of this.L.props.ammo) if (c.distanceTo(P.pos) < 2.2) { const full = P.ammo >= MAX_AMMO && P.nades >= MAX_NADES; msg = full ? 'Ausrüstung vollständig' : 'Ausrüstung auffüllen'; if (use && !full) { P.ammo = MAX_AMMO; P.nades = MAX_NADES; this.sound.pickup(); this.sound.reload('magIn'); this.hud.note('Ausrüstung aufgefüllt') } } this.hud.prompt(msg)
  }
  onDeath() { this.state = 'dead'; this.sound.radio(false); this.endT = 0 }
  update(dt, I) {
    this.time += dt; this.pickBudget = 1; const P = this.player
    if (this.state === 'play') { this.stats.t += dt; this.comboT -= dt; if (this.queue.length) { this.spawnT -= dt; const cap = Math.min(10, 4 + Math.floor(this.wave * .75)); if (this.spawnT <= 0 && this.alive < cap) { if (this.spawn(this.queue[0])) this.queue.shift(); this.spawnT = rand(.5, 1.6) } } else if (this.alive === 0) { if (this.wave === WIN_WAVE && !this.endless && this.rest <= 0) { this.state = 'won'; this.endT = 0; this.sound.radio() } else if (this.rest <= 0) { this.rest = 10; if (this.wave) { const b = 150 * this.wave; this.score += b; this.hud.banner('Welle ' + this.wave + ' abgewehrt', '+' + b + ' Punkte. Füllen Sie Ihre Ausrüstung auf.'); this.sound.radio() } } else { this.rest -= dt; if (this.rest <= 0) this.nextWave() } } if (this.queue.length || this.alive) this.rest = 0 }
    P.update(dt, I); if (this.state === 'play') this.interact(I.use); I.use = false
    const q = this.paths.shift(); if (q && !q.e.dead) q.cb(this.nav.path(q.e.pos.x, q.e.pos.z, q.x, q.z)); else if (q) q.e.wait = false
    // Funkkontakt: Wer den Spieler lange nicht sah, erhält die letzte Meldung der Gruppe
    for (const e of this.enemies) { if (!e.dead && e.lostT > 3 && !e.see) { if (this.intel && this.time - this.intelT < 6) e.known = this.intel; else if (e.lostT > 9) { e.known = V(P.pos.x + rand(-7, 7), P.pos.y, P.pos.z + rand(-7, 7)); e.lostT = 4 } } e.update(dt) }
    for (let i = this.enemies.length - 1; i >= 0; i--) { const e = this.enemies[i]; if (e.dead && (e.gone || e.t > 40)) { e.gone = true; e.sk = (e.sk || 0) + dt * .25; e.view.root.position.y -= dt * .25; e.view.gun.position.y -= dt * .25; if (e.view.rag) for (const k in e.view.rag.P) e.view.rag.P[k].p.y -= dt * .25, e.view.rag.still = 9; if (e.sk > .7) { e.view.dispose(); this.enemies.splice(i, 1) } } }
    for (const b of this.W.dyn) if (b.barrel && b.fuse > 0 && !b.dead) { b.fuse -= dt; if (b.fuse <= 0) { b.dead = true; b.mesh.visible = false; this.explode(b.pos) } }
    this.updNades(dt)
  }
}
export { MAG, TYPES, WIN_WAVE }
