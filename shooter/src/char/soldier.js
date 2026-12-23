import * as THREE from 'three'
import { Body, GRIP } from './body.js'
import { buildRifleLow, MUZZLE } from './rifle.js'
import { FINGERS, HANDS, THUMB } from './viewmodel.js'
import { angDiff, clamp, damp, rand } from '../world/util.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q1 = new THREE.Quaternion(), _p = V(), _s = V(), _a = V(), _b = V(), _c = V()
const HOLD = { p: V(-.047, -.075, .018), f: V(.12, .05, -.98), n: V(1, .05, .14) }

// Dargestellter Soldat: Beinanimation aus Mocap-Clips, Oberkörper/Arme/Hocke per IK, Ragdoll beim Tod
export class SoldierView {
  constructor(assets, material, scene) {
    this.scene = scene; this.b = new Body(assets.soldier, material); this.root = this.b.root; scene.add(this.root); this.gun = buildRifleLow(); scene.add(this.gun)
    const c = this.b.clips; this.act = { idle: c.Idle, walk: c.Walk, run: c.Run }; for (const k in this.act) { this.act[k].reset().play(); this.act[k].setEffectiveWeight(k === 'idle' ? 1 : 0); this.act[k].time = rand(1) }
    this.b.fingers('Right', FINGERS.right, THUMB.right); this.b.fingers('Left', GRIP, THUMB.left); this.fq = {}; for (const k in this.b.bones) if (/Hand(Thumb|Index|Middle|Ring|Pinky)/.test(k)) this.fq[k] = this.b.bones[k].quaternion.clone()
    this.yaw = 0; this.crouch = 0; this.aimK = 0; this.kick = 0; this.flinch = V(); this.lean = 0; this.muzzle = V(); this.rag = null; this.gunV = null; this.aimDir = V(0, 0, -1); this.vis = true
  }
  // s: {pos, yaw, speed, back, aim(Vektor), aiming, crouch, dead}
  update(dt, s) {
    const b = this.b, B = b.bones, R = this.root
    if (this.rag) { this.ragdoll(dt); return }
    this.crouch = damp(this.crouch, s.crouch ? 1 : 0, 8, dt); this.aimK = damp(this.aimK, s.aiming ? 1 : 0, 9, dt); this.kick = damp(this.kick, 0, 16, dt); this.flinch.multiplyScalar(Math.exp(-7 * dt)); this.lean = damp(this.lean, s.lean || 0, 7, dt)
    const sp = s.speed, w = clamp(sp / 1.4, 0, 1), r = clamp((sp - 1.9) / 1.7, 0, 1); this.act.idle.setEffectiveWeight(1 - w); this.act.walk.setEffectiveWeight(w * (1 - r)); this.act.run.setEffectiveWeight(w * r)
    const dir = s.back ? -1 : 1; this.act.walk.timeScale = dir * Math.max(.6, sp / 1.55); this.act.run.timeScale = dir * Math.max(.7, sp / 4.3)
    b.mixer.update(dt); R.position.copy(s.pos); R.quaternion.setFromAxisAngle(UP, s.yaw); R.updateMatrixWorld(true)
    const fwd = _a.set(0, 0, -1).applyQuaternion(R.quaternion).clone(), rgt = V(1, 0, 0).applyQuaternion(R.quaternion), c = this.crouch
    // Hocke: Becken absenken, Füße bleiben stehen
    if (c > .01) {
      const feet = {}; for (const k of ['Left', 'Right']) { const f = B[k + 'Foot']; f.matrixWorld.decompose(_p, _q, _s); feet[k] = { p: _p.clone(), q: _q.clone() } }
      feet.Left.p.addScaledVector(fwd, .2 * c); feet.Right.p.addScaledVector(fwd, -.2 * c)
      const h = B.Hips; b.world('Hips', _c); _c.y -= c * .43; h.parent.worldToLocal(_c); h.position.copy(_c); h.updateMatrixWorld(true)
      for (const k of ['Left', 'Right']) { const t = feet[k]; b.world(k + 'UpLeg', _c); b.limb(b.leg[k], k + 'UpLeg', k + 'Leg', _c.clone(), t.p, V().copy(fwd).addScaledVector(rgt, k === 'Right' ? .28 : -.2)); b.setQ(k + 'Foot', t.q); B[k + 'ToeBase'].updateMatrixWorld(true) }
    }
    // Oberkörper auf Zielrichtung drehen (leicht seitlich eingedreht)
    const aim = this.aimDir.lerp(s.aim, 1 - Math.exp(-14 * dt)).normalize(), ay = Math.atan2(-aim.x, -aim.z), dy = clamp(angDiff(s.yaw, ay), -1.15, 1.15) * this.aimK, pitch = Math.asin(clamp(aim.y, -1, 1)) * this.aimK
    const bl = -.62 * (.35 + .65 * this.aimK), fold = c * .32 + .1 + w * .06, twist = (k, y, p, l = 0) => { const o = B[k]; o.matrixWorld.decompose(_p, _q, _s); const q = _q.clone(); q.premultiply(_q1.setFromAxisAngle(_b.copy(fwd).applyAxisAngle(UP, dy).cross(UP), p)); q.premultiply(_q1.setFromAxisAngle(_b.copy(fwd), l)); q.premultiply(_q1.setFromAxisAngle(UP, y)); b.setQ(k, q) }
    const hx = this.flinch.dot(rgt), hz = this.flinch.dot(fwd)
    twist('Spine', (dy + bl) / 3, pitch / 3 - fold / 2 + hz * .3, this.lean * .12 - hx * .3); twist('Spine1', (dy + bl) / 3, pitch / 3 - fold / 2 + hz * .3, this.lean * .12 - hx * .3); twist('Spine2', (dy + bl) / 3, pitch / 3 + hz * .2, this.lean * .06)
    // Kopf blickt entlang der Waffe
    const look = V().copy(aim).lerp(_b.copy(fwd), 1 - Math.max(.55, this.aimK)).normalize(); b.setQ('Neck', b.bones.Neck.getWorldQuaternion(new THREE.Quaternion()))
    const hr = V().crossVectors(look, UP).normalize(), hu = V().crossVectors(hr, look).addScaledVector(hr, .16 * this.aimK).normalize(); b.orient('Head', V(0, 1, 0), V(1, 0, 0), hu, hr); B.Head.updateMatrixWorld(true)
    for (const k of ['LeftShoulder', 'RightShoulder']) { B[k].quaternion.copy(b.local[k]); b.refresh(B[k]); b.refresh(B[k.replace('Shoulder', 'Arm')]) }
    // Gewehr: im Anschlag an der Schulter oder gesenkt vor dem Körper
    const sh = b.world('RightArm', V()), g = this.gun, k = this.aimK, side = V().crossVectors(aim, UP).normalize()
    const carry = V().copy(fwd).multiplyScalar(.62).addScaledVector(rgt, -.62).addScaledVector(UP, -.48 + (sp > 2.5 ? .55 : 0)).normalize(), gd = V().copy(carry).lerp(aim, k).normalize(), gr = V().crossVectors(gd, UP).normalize(), gu = V().crossVectors(gr, gd)
    const hold = V().copy(sh).addScaledVector(gd, .33 - this.kick * .05).addScaledVector(side, -.045).addScaledVector(UP, .035), low = V().copy(sh).addScaledVector(fwd, .25).addScaledVector(rgt, -.09).addScaledVector(UP, -.27); g.position.lerpVectors(low, hold, k)
    g.quaternion.setFromRotationMatrix(_m.makeBasis(gr, gu, gd.negate())); g.rotateX(this.kick * .06); g.updateMatrixWorld(true)
    const G = g.matrixWorld, RH = HANDS.right, dn = V(0, -1, 0)
    b.armIK('Right', _a.copy(RH.p).applyMatrix4(G).clone(), V().copy(RH.f).transformDirection(G), V().copy(RH.n).transformDirection(G), V().copy(dn).addScaledVector(rgt, .75))
    b.armIK('Left', _a.copy(HOLD.p).applyMatrix4(G).clone(), V().copy(HOLD.f).transformDirection(G), V().copy(HOLD.n).transformDirection(G), V().copy(dn).addScaledVector(rgt, -.45))
    for (const f in this.fq) B[f].quaternion.copy(this.fq[f])
    this.muzzle.copy(MUZZLE).applyMatrix4(G)
  }
  head(out) { return this.b.world('Head', out).add(_p.set(0, .1, 0)) }

  // --- Ragdoll: Verlet-Punkte mit Längenbedingungen, Knochen folgen den Punkten
  die(vel, impulse, at, T) {
    const b = this.b, K = { hip: 'Hips', lh: 'LeftUpLeg', rh: 'RightUpLeg', ch: 'Spine2', nk: 'Neck', hd: 'HeadTop_End', ls: 'LeftArm', rs: 'RightArm', le: 'LeftForeArm', re: 'RightForeArm', lw: 'LeftHand', rw: 'RightHand', lk: 'LeftLeg', rk: 'RightLeg', lf: 'LeftFoot', rf: 'RightFoot' }, P = {}
    for (const n in K) { const p = b.world(K[n], V()), d = at ? p.distanceTo(at) : 1, k = Math.exp(-d * d * 7); P[n] = { p, o: p.clone(), v: vel.clone().multiplyScalar(.9).addScaledVector(impulse, .16 + k), r: /h$|ch|nk|hip/.test(n) ? .12 : n === 'hd' ? .1 : .065 } }
    const C = [], rp = b.rp, link = (a, c, k = 1, min) => C.push({ a: P[a], b: P[c], l: min || rp[K[a]].distanceTo(rp[K[c]]), k, min: !!min })
    for (const [a, c] of [['hip', 'lh'], ['hip', 'rh'], ['lh', 'rh'], ['hip', 'ch'], ['lh', 'ch'], ['rh', 'ch'], ['ch', 'nk'], ['ch', 'ls'], ['ch', 'rs'], ['ls', 'rs'], ['nk', 'ls'], ['nk', 'rs'], ['nk', 'hd'], ['ls', 'le'], ['le', 'lw'], ['rs', 're'], ['re', 'rw'], ['lh', 'lk'], ['lk', 'lf'], ['rh', 'rk'], ['rk', 'rf']]) link(a, c)
    for (const [a, c] of [['ls', 'lh'], ['rs', 'rh'], ['ls', 'rh'], ['rs', 'lh']]) link(a, c, .18)
    link('hd', 'ls', 1, .27); link('hd', 'rs', 1, .27); link('lf', 'lh', 1, .34); link('rf', 'rh', 1, .34); link('lk', 'rk', 1, .16); link('lf', 'rf', 1, .15); link('lw', 'ls', 1, .2); link('rw', 'rs', 1, .2); link('lk', 'ch', 1, .42); link('rk', 'ch', 1, .42); link('le', 'hip', 1, .24); link('re', 'hip', 1, .24)
    this.rag = { P, C, t: 0, T, h: { L: V(1, 0, 0), R: V(1, 0, 0), La: V(0, 1, 0), Ra: V(0, 1, 0) }, still: 0 }; b.mixer.stopAllAction()
    this.gunV = { v: vel.clone().addScaledVector(impulse, .25).add(V(rand(-.6, .6), rand(.8, 1.8), rand(-.6, .6))), w: V(rand(-4, 4), rand(-3, 3), rand(-4, 4)), rest: false }
    b.mixer.update(0)
  }
  ragdoll(dt) {
    const R = this.rag, P = R.P, T = R.T; R.t += dt; const b = this.b
    if (R.still < 1.2 && R.t < 9) {
      const n = Math.min(4, Math.max(1, Math.ceil(dt / .009))), h = Math.min(dt / n, .012); let mv = 0
      for (let s = 0; s < n; s++) {
        for (const k in P) { const q = P[k]; q.o.copy(q.p); q.v.y -= 9.81 * h; q.v.multiplyScalar(1 - .35 * h); q.p.addScaledVector(q.v, h) }
        for (let it = 0; it < 7; it++) {
          for (const c of R.C) { _a.subVectors(c.b.p, c.a.p); const l = _a.length() || 1e-5; if (c.min && l > c.l) continue; const d = (l - c.l) / l * .5 * c.k; c.a.p.addScaledVector(_a, d); c.b.p.addScaledVector(_a, -d) }
          for (const k in P) { const q = P[k], y = T.height(q.p.x, q.p.z) + q.r; q.g = q.p.y < y; if (q.g) q.p.y = y; if (it % 3 === 0) for (const t of this.world.near(q.p.x, q.p.z)) { const dx = q.p.x - t.x, dz = q.p.z - t.z, m = t.r + q.r, d = Math.hypot(dx, dz); if (d < m && d > 1e-4) { q.p.x += dx / d * (m - d); q.p.z += dz / d * (m - d) } } }
        }
        for (const k in P) { const q = P[k]; q.v.subVectors(q.p, q.o).multiplyScalar(1 / h); if (q.g) { q.v.x *= 1 - Math.min(1, 9 * h); q.v.z *= 1 - Math.min(1, 9 * h) } if (q.v.lengthSq() > 200) q.v.setLength(14); mv = Math.max(mv, q.v.lengthSq()) }
      }
      R.still = mv < .12 ? R.still + dt : 0
    }
    // Punkte -> Knochen
    const p = k => P[k].p, up = V().subVectors(_a.addVectors(p('ls'), p('rs')).multiplyScalar(.5), _b.addVectors(p('lh'), p('rh')).multiplyScalar(.5)).normalize(), hr = V().subVectors(p('rh'), p('lh')).normalize(), cr = V().subVectors(p('rs'), p('ls')).normalize(), mid = V().addVectors(hr, cr).normalize()
    const B = b.bones, hp = B.Hips; hp.position.copy(p('hip')); hp.parent.worldToLocal(hp.position); b.refresh(hp); const Y = V(0, 1, 0), X = V(1, 0, 0)
    b.orient('Hips', Y, X, up, hr); b.orient('Spine', Y, X, up, mid); b.orient('Spine1', Y, X, up, mid); b.orient('Spine2', Y, X, up, cr); const nd = V().subVectors(p('hd'), p('nk')).normalize(); b.orient('Neck', Y, X, V().addVectors(up, nd).normalize(), cr); b.orient('Head', Y, X, nd, cr)
    for (const [s, a, e, w, L, kA, kB, kE, hk] of [['Left', 'ls', 'le', 'lw', b.arm.Left, 'LeftArm', 'LeftForeArm', 'LeftHand', 'La'], ['Right', 'rs', 're', 'rw', b.arm.Right, 'RightArm', 'RightForeArm', 'RightHand', 'Ra'], ['Left', 'lh', 'lk', 'lf', b.leg.Left, 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'L'], ['Right', 'rh', 'rk', 'rf', b.leg.Right, 'RightUpLeg', 'RightLeg', 'RightFoot', 'R']]) {
      const u = V().subVectors(p(e), p(a)).normalize(), f = V().subVectors(p(w), p(e)).normalize(), h = V().crossVectors(u, f), H = R.h[hk]; const legs = kA.includes('Leg')
      const def = legs ? V().copy(hr).negate() : V().crossVectors(u, V().crossVectors(up, cr)).normalize(); if (h.length() > .12) { h.normalize(); if (legs && h.dot(def) < 0) h.negate(); H.lerp(h, .35).normalize() } else if (R.t < .05) H.copy(def)
      if (!legs) b.refresh(B[s + 'Shoulder']); b.orient(kA, L.d0, L.h0, u, H); b.orient(kB, L.d1, L.h0, f, H); B[kE].quaternion.slerp(b.local[kE], .08); b.refresh(B[kE])
    }
    // Fallendes Gewehr
    const g = this.gun, W = this.gunV
    if (!W.rest) { W.v.y -= 9.81 * dt; g.position.addScaledVector(W.v, dt); const a = W.w.length(); if (a > .01) g.quaternion.premultiply(_q.setFromAxisAngle(_b.copy(W.w).divideScalar(a), a * dt)); const y = T.height(g.position.x, g.position.z) + .03; if (g.position.y < y) { g.position.y = y; if (Math.abs(W.v.y) < 1) { W.rest = true; const n = T.normal(g.position.x, g.position.z, V()), f = V(0, 0, -1).applyQuaternion(g.quaternion).addScaledVector(n, 0).projectOnPlane(n).normalize(); W.q = new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(n, V().crossVectors(V().copy(f).negate(), n), V().copy(f).negate())) } W.v.multiplyScalar(.35); W.v.y = Math.abs(W.v.y) * .6; W.w.multiplyScalar(.4) } }
    else if (W.q) g.quaternion.slerp(W.q, 1 - Math.exp(-14 * dt))
    g.updateMatrixWorld(true)
  }
  sink(d) { this.root.position.y -= d; this.gun.position.y -= d }
  dispose() { this.scene.remove(this.root, this.gun); this.b.meshes.forEach(m => m.skeleton.dispose()) }
}
