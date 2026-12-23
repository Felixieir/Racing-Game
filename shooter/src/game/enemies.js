import * as THREE from 'three'
import { soldierMaterial } from '../char/body.js'
import { SoldierView } from '../char/soldier.js'
import { angDiff, clamp, damp, pick, rand } from '../world/util.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), _a = V(), _b = V(), _c = V(), _d = V(), _e = V()
export const TYPES = {
  schuetze: { name: 'Schütze', hp: 100, run: 4.2, walk: 1.5, dmg: 9, rpm: 610, burst: [3, 5], pause: [.7, 1.5], spread: 1, tint: 0x596049, min: 13, max: 32, score: 100 },
  stuermer: { name: 'Stürmer', hp: 85, run: 5.1, walk: 2.3, dmg: 7, rpm: 760, burst: [4, 8], pause: [.5, 1], spread: 1.35, tint: 0x74603f, min: 5, max: 13, score: 120 },
  praezision: { name: 'Scharfschütze', hp: 90, run: 3.9, walk: 1.4, dmg: 24, rpm: 80, burst: [1, 1], pause: [1.7, 2.6], spread: .4, tint: 0x3a4a3a, min: 27, max: 48, score: 160 },
  schwer: { name: 'Gepanzerter', hp: 250, run: 3.2, walk: 1.3, dmg: 10, rpm: 540, burst: [8, 14], pause: [1, 1.8], spread: 1.25, tint: 0x33363b, min: 8, max: 23, score: 240 },
}
let mats
export const enemyMaterials = () => mats ||= Object.fromEntries(Object.entries(TYPES).map(([k, t]) => [k, soldierMaterial(t.tint, k === 'schwer' ? .7 : 1)]))
// Kleinster Abstand Strahl/Strecke; liefert Strahlparameter oder -1
export function rayCapsule(o, d, a, b, r) {
  _a.subVectors(b, a); _b.subVectors(o, a); const A = _a.dot(_a), B = _a.dot(d), C = _a.dot(_b), D = d.dot(_b), den = A - B * B; let s = den > 1e-6 ? (C - B * D) / den : 0; s = clamp(s, 0, 1); let t = B * s - D; if (t < 0) { t = 0; s = clamp(C / (A || 1), 0, 1) }
  _c.copy(o).addScaledVector(d, t); _d.copy(a).addScaledVector(_a, s); const q = _c.distanceToSquared(_d); return q > r * r ? -1 : Math.max(0, t - Math.sqrt(r * r - q))
}

export class Enemy {
  constructor(game, type, x, z) {
    this.g = game; this.type = type; this.K = TYPES[type]; this.hp = this.K.hp; this.pos = V(x, game.T.height(x, z), z); this.vel = V(); this.yaw = Math.atan2(x, z); this.view = new SoldierView(game.assets, enemyMaterials()[type], game.scene); this.view.world = game.W; this.view.yaw = this.yaw
    this.path = null; this.job = null; this.see = false; this.seeT = 0; this.lostT = 0; this.scan = rand(.2); this.react = 0; this.burst = 0; this.next = rand(.5, 1.5); this.speed = 0; this.crouch = false; this.aim = V(-x, 0, -z).normalize(); this.aimT = V(); this.hurtT = 0; this.stepD = 0; this.dead = false; this.solid = false; this.stuck = 0; this.t = 0; this.sup = 0; this.caps = null; this.r = .35; this.h = 1.8; this.frame = Math.random() * 2 | 0; if (type === 'schwer') this.view.root.scale.setScalar(1.06)
  }
  get wantAim() { return this.see || (this.job?.kind === 'hold' && this.job.out) }
  // Trefferzonen aus den Knochenpositionen
  ray(o, d, max) {
    _e.copy(this.pos).y += .95; const l = _e.sub(o); const t0 = l.dot(d); if (t0 < -1.5 || l.lengthSq() - t0 * t0 > 2.4) return null
    const w = k => this.view.b.world(k, V()), H = w('Head'); H.y += .09; const T = w('HeadTop_End'), parts = [[H, T.lerp(H, .45), .125, 'head'], [w('Hips'), w('Neck'), .205, 'body'], [w('LeftUpLeg'), w('LeftLeg'), .1, 'leg'], [w('LeftLeg'), w('LeftFoot'), .085, 'leg'], [w('RightUpLeg'), w('RightLeg'), .1, 'leg'], [w('RightLeg'), w('RightFoot'), .085, 'leg'], [w('LeftArm'), w('LeftForeArm'), .07, 'arm'], [w('LeftForeArm'), w('LeftHand'), .06, 'arm'], [w('RightArm'), w('RightForeArm'), .07, 'arm'], [w('RightForeArm'), w('RightHand'), .06, 'arm']]
    let best = null; for (const [a, b, r, part] of parts) { const t = rayCapsule(o, d, a, b, r); if (t >= 0 && t < max) { max = t; best = { t, kind: 'flesh', part, enemy: this, normal: d.clone().negate() } } } return best
  }
  damage(dmg, part, dir, point, boom) {
    if (this.dead) return; const m = { head: this.type === 'schwer' ? 3.2 : 4.4, body: 1, leg: .72, arm: .62 }[part] || 1; this.hp -= dmg * m; this.hurtT = .35; this.sup = Math.min(1, this.sup + .5); this.view.flinch.addScaledVector(dir, part === 'head' ? .7 : .45); this.alert(); this.react = Math.max(this.react, .16)
    if (this.hp <= 0) { this.dead = true; this.view.die(this.vel, _a.copy(dir).multiplyScalar(boom ? 8 : part === 'head' ? 2.6 : 3.4).add(_b.set(0, boom ? 5 : .5, 0)).clone(), point, this.g.T); this.g.onKill(this, part, boom); return }
    if (this.job?.kind !== 'move' && Math.random() < .3) this.job = null
  }
  alert() { this.known = this.g.player.pos.clone(); this.lostT = 0 }
  perceive(dt) {
    this.scan -= dt; if (this.scan > 0) return; this.scan = rand(.13, .24); const P = this.g.player, e = this.view.head(V()), t = _a.copy(P.eye); t.y -= .12; const d = e.distanceTo(t); let s = false
    if (!P.dead && d < 78) { s = this.g.W.clear(e, t) && !this.g.veiled(e, t); if (!s) { t.y -= P.h * .4; s = d < 50 && this.g.W.clear(e, t) && !this.g.veiled(e, t) } }
    if (s && !this.see) { this.react = rand(.4, .85) * this.g.diff.react * (this.lostT < 2.5 ? .55 : 1) + d * .005; this.seeT = 0 } this.see = s; if (s) { this.alert(); this.g.intel = this.known.clone(); this.g.intelT = this.g.time }
  }
  move(x, z, run) { const g = this.g; if (this.wait) return; this.wait = true; g.askPath(this, x, z, p => { this.wait = false; if (p) { this.path = p; this.pi = 0; this.run = run } else { this.job = null; this.next = 1 } }) }
  think(dt) {
    const g = this.g, P = g.player, K = this.K, J = this.job, dist = this.pos.distanceTo(P.pos)
    if (!J) { if (g.pickBudget-- <= 0) return; const s = g.pickSpot(this); if (!s) return; this.job = { kind: 'move', x: s.x, z: s.z, cover: s.cover, stand: s.stand, t: 0 }; this.path = null; this.move(s.x, s.z, true); return }
    J.t += dt
    if (J.kind === 'move') {
      if (!this.path && !this.wait) { this.job = { kind: 'hold', cover: J.cover, stand: J.stand, t: 0, end: rand(3.5, 8) * (this.type === 'stuermer' ? .5 : 1), out: !J.cover, sw: rand(.5, 1.2) }; return }
      // Freies Schussfeld auf mittlere Distanz: langsamer werden und im Gehen feuern
      this.run = !(this.see && this.react <= 0 && dist < K.max * .8 && this.hurtT <= 0 && this.type !== 'praezision'); if (J.t > 22) this.job = null
    } else {
      J.sw -= dt; if (J.sw < 0) { J.out = !J.out || !J.cover; J.sw = J.out ? rand(1.8, 3.6) : rand(.8, 2) * (1 + this.sup) } if (J.cover && this.hurtT > .3 && J.out && Math.random() < .5) { J.out = false; J.sw = rand(.9, 1.8) }
      if (J.t > J.end || (this.lostT > 4.5 && J.t > 2) || (dist < 4 && this.type !== 'stuermer' && J.t > 1.5)) { if (this.burst <= 0) this.job = null }
    }
  }
  update(dt) {
    if (this.dead) { this.t += dt; this.view.update(dt); return }
    const g = this.g, P = g.player, K = this.K, J = this.job; this.hurtT -= dt; this.sup = Math.max(0, this.sup - dt * .35); this.lostT += dt; if (this.see) this.seeT += dt; if (this.see) this.react -= dt
    this.perceive(dt); this.think(dt)
    // Fortbewegung entlang des Pfads, Abstand zu Kameraden
    let tx = 0, tz = 0, sp = 0; if (this.path) { const n = this.path[this.pi]; tx = n[0] - this.pos.x; tz = n[1] - this.pos.z; const d = Math.hypot(tx, tz); if (d < (this.pi < this.path.length - 1 ? .7 : .3)) { if (++this.pi >= this.path.length) this.path = null } else { tx /= d; tz /= d; sp = this.run ? K.run : K.walk } }
    if (sp) for (const o of g.enemies) { if (o === this || o.dead) continue; const dx = this.pos.x - o.pos.x, dz = this.pos.z - o.pos.z, q = Math.hypot(dx, dz); if (q < 1.6 && q > .01) { tx += dx / q * (1.6 - q) * .7; tz += dz / q * (1.6 - q) * .7 } }
    const a = this.hurtT > 0 ? 3 : 9; this.vel.x = damp(this.vel.x, tx * sp, a, dt); this.vel.z = damp(this.vel.z, tz * sp, a, dt); this.vel.y -= 16 * dt; const ox = this.pos.x, oz = this.pos.z
    this.pos.addScaledVector(this.vel, dt); g.W.resolve(this.pos, this.vel, .3, this.crouch ? 1.2 : 1.75); const real = Math.hypot(this.pos.x - ox, this.pos.z - oz) / Math.max(dt, .001); this.speed = damp(this.speed, real, 10, dt)
    if (sp && real < sp * .25) { this.stuck += dt; if (this.stuck > .9) { this.stuck = 0; this.path = null; this.job = null } } else this.stuck = 0
    // Blick- und Zielrichtung
    const mv = this.speed > .5, aiming = (this.see || (this.lostT < 3 && !this.run)) && !(this.path && this.run) && !(J?.kind === 'hold' && J.cover && !J.out)
    const mz = this.view.muzzle, tgt = this.aimT; if (this.see) { tgt.copy(P.eye); tgt.y -= .22 } else if (this.known) tgt.copy(this.known).setY(this.known.y + 1.3); else tgt.set(0, 6, 0)
    const to = _a.subVectors(tgt, _b.copy(this.pos).setY(this.pos.y + (this.crouch ? 1 : 1.42))), ty = Math.atan2(-to.x, -to.z), my = Math.atan2(-this.vel.x, -this.vel.z); let back = false, want = ty
    if (mv) { if (aiming) { const r = angDiff(ty, my); if (Math.abs(r) > 1.9) { back = true; want = my + Math.PI } else want = ty + clamp(r, -1, 1) } else want = my } this.yaw += clamp(angDiff(this.yaw, want), -1, 1) * (1 - Math.exp(-9 * dt)) * 1.4
    this.crouch = J?.kind === 'hold' && !mv && (J.cover ? !J.out || !J.stand : this.type === 'praezision'); to.normalize()
    const far = this.pos.distanceTo(g.cam.position), s = { pos: this.pos, yaw: this.yaw, speed: this.speed, back, aim: to, aiming, crouch: this.crouch }; this.acc = (this.acc || 0) + dt; if (far < 34 || (++this.frame & 1)) { this.view.update(this.acc, s); this.acc = 0 }
    if (mv) { this.stepD += real * dt; if (this.stepD > (this.speed > 3 ? 1.25 : .75)) { this.stepD = 0; if (far < 22) g.sound.step(this.speed > 3 ? 1.6 : .8, this.pos) } }
    // Feuerstöße
    this.next -= dt; if (this.burst > 0) { if (this.next <= 0) { this.shoot(mz); this.burst--; this.next = this.burst ? 60 / K.rpm : rand(...K.pause) * g.diff.pause } } else if (this.see && aiming && this.react <= 0 && this.next <= 0 && this.view.aimK > .82 && Math.abs(angDiff(this.yaw, ty)) < 1) this.burst = Math.round(rand(K.burst[0], K.burst[1]))
  }
  shoot(m) {
    const g = this.g, P = g.player, K = this.K, d = m.distanceTo(P.eye); g.sound.shotAt(m); this.view.kick = 1
    const run = clamp(P.speed / 6, 0, 1), sig = (.0095 + .026 * Math.exp(-this.seeT * .75)) * K.spread * g.diff.spread * (1 + run * 1.1 + (this.speed > 1 ? .5 : 0) + this.sup * .7) * (P.crouched ? 1.12 : 1), gs = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.2
    const dir = _a.copy(P.eye); dir.y -= .3; dir.sub(m).normalize(); const r = V().crossVectors(dir, V(0, 1, 0)).normalize(), u = V().crossVectors(r, dir); dir.addScaledVector(r, gs() * sig).addScaledVector(u, gs() * sig).normalize(); const D = dir.clone()
    // Vom Kopf aus prüfen, damit niemand durch seine eigene Deckung schießt
    const h = g.W.raycast(m, D, 120, { skip: this }), hp = rayCapsule(m, D, V().copy(P.pos).setY(P.pos.y + .25), V().copy(P.eye).setY(P.eye.y - .05), .29); const lim = h ? h.t : 120
    g.fx.muzzle(m, D, false)
    if (hp >= 0 && hp < lim) { g.fx.tracer(m, _b.copy(m).addScaledVector(D, hp).clone(), true); P.hurt(K.dmg * g.diff.dmg * Math.min(1.1, .62 + g.wave * .06) * rand(.85, 1.15) * clamp(1.15 - d * .006, .6, 1.1), this.pos) }
    else { const e = h ? h.point : V().copy(m).addScaledVector(D, 120); g.fx.tracer(m, e, true); if (h && h.kind !== 'flesh') { if (h.point.distanceTo(P.eye) < 40) { g.fx.impact(h, D); g.sound.impact(h.kind, h.point) } } const t = _b.subVectors(P.eye, m).dot(D); if (t > 0 && t < lim + 2) { const q = _c.copy(m).addScaledVector(D, t); const mi = q.distanceTo(P.eye); if (mi < 2) { g.sound.whiz(q); P.suppress = Math.min(1, P.suppress + .22 * (2 - mi)) } } }
  }
}
