import * as THREE from 'three'
import { ViewModel } from '../char/viewmodel.js'
import { SoldierView } from '../char/soldier.js'
import { ARENA } from '../world/terrain.js'
import { clamp, damp, lerp, rand } from '../world/util.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), _a = V(), _b = V(), _e = new THREE.Euler(0, 0, 0, 'YXZ')
export const MAG = 30, MAX_AMMO = 210, MAX_NADES = 4
export class Player {
  constructor(game) { this.g = game; this.vm = new ViewModel(game.assets, game.scene); this.eye = V(); this.pos = V(); this.vel = V()
    // Unsichtbarer Körper, der nur den eigenen Schatten wirft
    const m = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); this.shade = new SoldierView(game.assets, m, game.scene); this.shade.world = game.W; this.shade.gun.children.forEach(o => { o.material = m }); this.reset() }
  reset() {
    const x = 1.5, z = 56; this.pos.set(x, this.g.T.height(x, z), z); this.vel.set(0, 0, 0); this.yaw = .12; this.pitch = .04; this.hp = 100; this.dead = false; this.h = 1.78; this.eyeH = 1.66; this.mag = MAG; this.ammo = 120; this.nades = 2; this.stam = 1; this.cool = 0; this.ground = true; this.stride = 0; this.speed = 0; this.crouched = false; this.lean = 0; this.kp = 0; this.kpv = 0; this.ky = 0; this.kyv = 0; this.heat = 0; this.hurtT = 9; this.suppress = 0; this.shake = 0; this.out = 0; this.ads = false; this.fov = 72; this.time = 0; this.deadT = 0; this.stepI = 0; this.heartT = 0; this.sprint = false; this.semi = false; this.held = false; this.burstN = 0; this.eyeY = this.pos.y + 1.66
    const S = this.vm.S; Object.assign(S, { reload: -1, raise: 0, ads: 0, toss: -1, sprint: 0 }); this.setVisible(true)
  }
  setVisible(v) { this.vm.setVisible(v); this.shade.root.visible = this.shade.gun.visible = v }
  get reloading() { return this.vm.S.reload >= 0 }
  hurt(d, from, boom) {
    if (this.dead || this.g.state !== 'play') return; this.hp -= d; this.hurtT = 0; this.kpv += rand(.3, .9) * Math.min(2, d / 9); this.kyv += rand(-1, 1) * Math.min(2, d / 9); this.shake = Math.min(1, this.shake + d * .012); this.g.sound.hurt(); if (from) this.g.hud.damage(Math.atan2(-(from.x - this.pos.x), -(from.z - this.pos.z)))
    if (this.hp <= 0) { this.hp = 0; this.dead = true; this.deadT = 0; this.setVisible(false); this.g.onDeath() }
  }
  reload() { if (this.reloading || this.mag >= MAG + 1 || this.ammo <= 0 || this.dead || this.vm.S.toss >= 0) return; this.vm.reload(this.mag === 0) }
  toss() { if (this.nades <= 0 || this.reloading || this.vm.S.toss >= 0 || this.dead) return; this.nades--; this.vm.toss() }
  event(e) {
    const g = this.g; if (e === 'reloaded') { const cap = this.vm.S.empty ? MAG : MAG + 1, n = Math.min(cap - this.mag, this.ammo); this.mag += n; this.ammo -= n } else if (e === 'magDrop') { g.sound.step(.6, null, true) }
    else if (e === 'toss') { const d = this.dir(_a, .13); g.throwNade(_b.copy(this.eye).addScaledVector(d, .4).add(V(-.12, -.05, 0)).clone(), d.clone().multiplyScalar(15).addScaledVector(this.vel, .7)); g.sound.play(g.sound.b?.noise, { g: .1, dur: .2, lp: 1500, rev: 0 }) } else g.sound.reload(e)
  }
  dir(out, up = 0) { return out.set(0, 0, -1).applyEuler(_e.set(this.pitch + up, this.yaw, 0)) }
  update(dt, I) {
    const g = this.g, S = this.vm.S; this.time += dt; if (this.dead) { this.die(dt); return }
    // Umsehen
    const sens = I.sens * lerp(1, .52, S.ads); this.yaw -= I.dx * sens; this.pitch = clamp(this.pitch - I.dy * sens, -1.5, 1.5)
    // Haltung und Tempo
    const wantC = I.crouch, up = this.h < 1.7 && !wantC && g.W.raycast(_a.copy(this.pos).setY(this.pos.y + .5), V(0, 1, 0), 1.35, { terrain: false }); this.crouched = wantC || !!up
    this.h = this.crouched ? 1.2 : 1.78; this.eyeH = damp(this.eyeH, this.crouched ? 1.06 : 1.66, 11, dt)
    const mx = I.mx, mz = I.mz, ml = Math.min(1, Math.hypot(mx, mz)); this.ads = I.ads && !this.reloading && S.toss < 0 && !I.sprint
    if (I.ads && I.sprint) this.ads = !this.reloading
    this.sprint = I.sprint && !this.ads && mz < -.3 && !this.crouched && this.stam > .03 && !this.firing && !this.reloading; if (this.sprint && ml > .1) this.stam = Math.max(0, this.stam - dt / 9); else this.stam = Math.min(1, this.stam + dt / 5)
    const max = this.sprint ? 6.1 : this.crouched ? 1.9 : this.ads ? 2.2 : 3.7, c = Math.cos(this.yaw), s = Math.sin(this.yaw), nx = ml ? mx / Math.max(1, Math.hypot(mx, mz)) : 0, nz = ml ? mz / Math.max(1, Math.hypot(mx, mz)) : 0
    const wx = (nx * c + nz * s) * max, wz = (-nx * s + nz * c) * max, acc = this.ground ? 11 : 2.2; this.vel.x = damp(this.vel.x, wx, acc, dt); this.vel.z = damp(this.vel.z, wz, acc, dt); this.vel.y -= 15 * dt
    if (I.jump && this.ground && !this.crouched) { this.vel.y = 4.9; this.ground = false; g.sound.step(1.1) }
    const vy = this.vel.y, wasG = this.ground, n = Math.max(1, Math.ceil(this.vel.length() * dt / .16)); let sl = 0
    for (let i = 0; i < n; i++) { this.pos.addScaledVector(this.vel, dt / n); sl = g.W.resolve(this.pos, this.vel, .33, this.h) || sl }
    // Am Boden halten, wenn es sanft bergab geht
    if (!sl && wasG && vy <= 0) { const y = g.T.height(this.pos.x, this.pos.z); if (this.pos.y - y < .32) { this.pos.y = y; sl = 1; this.vel.y = 0 } } this.ground = sl > .5; let landed = 0; if (this.ground && !wasG && vy < -3) { landed = clamp(-vy / 9, .2, 1); g.sound.step(1.8); if (vy < -11) this.hurt((-vy - 11) * 8) }
    this.speed = Math.hypot(this.vel.x, this.vel.z)
    if (this.ground && this.speed > .4) { this.stride += dt * (this.sprint ? 9.6 : this.crouched ? 5 : 3.1 + this.speed * 1.25); const k = Math.floor((this.stride + 1.57) / Math.PI); if (k !== this.stepI) { this.stepI = k; const hard = this.pos.y > g.T.height(this.pos.x, this.pos.z) + .12; g.sound.step(this.sprint ? 1.7 : this.crouched ? .45 : 1, null, hard) } }
    // Grenze des Einsatzgebiets
    const R = Math.hypot(this.pos.x, this.pos.z); this.out = clamp((R - ARENA) / 5, 0, 1.5); if (R > ARENA + 7) { const k = (ARENA + 7) / R; this.pos.x *= k; this.pos.z *= k }
    // Seitlich lehnen
    let L = I.lean || 0; if (L) { const o = _a.copy(this.pos).setY(this.pos.y + this.eyeH), d = V(c * L, 0, -s * L); const h = g.W.raycast(o, d, .75, { terrain: false }); if (h) L *= clamp((h.t - .25) / .5, 0, 1) } this.lean = damp(this.lean, L, 9, dt)
    this.shoot(dt, I)
    // Rückstoß der Kamera, teils bleibend, teils federnd
    const st = Math.max(1, Math.ceil(dt / .008)), h = dt / st; for (let i = 0; i < st; i++) { this.kpv += (-this.kp * 120 - this.kpv * 17) * h; this.kp += this.kpv * h; this.kyv += (-this.ky * 120 - this.kyv * 17) * h; this.ky += this.kyv * h }
    this.hurtT += dt; if (this.hurtT > 5.5 && this.hp < 100) this.hp = Math.min(100, this.hp + dt * 14); this.suppress = Math.max(0, this.suppress - dt * .8); this.shake = Math.max(0, this.shake - dt * 1.7); if (this.hp < 35) { this.heartT -= dt; if (this.heartT < 0) { this.heartT = lerp(.55, .95, this.hp / 35); g.sound.heart() } }
    // Kamera
    const A = S.ads, bob = S.amp * (1 - A * .8), sh = this.shake * this.shake, T = this.time; this.eyeY = damp(this.eyeY, this.pos.y + this.eyeH, this.ground ? 22 : 60, dt); if (Math.abs(this.eyeY - this.pos.y - this.eyeH) > .5) this.eyeY = this.pos.y + this.eyeH
    const cam = g.cam; this.eye.set(this.pos.x + c * this.lean * .36, this.eyeY - Math.abs(this.lean) * .07, this.pos.z - s * this.lean * .36); cam.position.copy(this.eye); cam.position.y += -Math.abs(Math.cos(this.stride)) * .034 * bob - S.land * .09; cam.position.addScaledVector(_a.set(c, 0, -s), Math.sin(this.stride) * .017 * bob)
    cam.rotation.set(this.pitch + this.kp * .022 + sh * .05 * Math.sin(T * 47), this.yaw + this.ky * .02 + sh * .05 * Math.sin(T * 39 + 2), -this.lean * .15 - Math.sin(this.stride) * .0035 * bob + sh * .04 * Math.sin(T * 31) - (I.mx || 0) * .008, 'YXZ')
    const f = lerp(I.fov, 48, A) + (this.sprint ? 4 : 0); this.fov = damp(this.fov, f, 14, dt); if (Math.abs(cam.fov - this.fov) > .01) { cam.fov = this.fov; cam.updateProjectionMatrix() } cam.updateMatrixWorld(true)
    this.shade.update(dt, { pos: _b.copy(this.pos).add(_a.set(s * .12, 0, c * .12)), yaw: this.yaw, speed: this.ground ? this.speed : 0, back: nz > .5, aim: this.dir(_a).clone(), aiming: !this.sprint, crouch: this.crouched })
    const fw = g.W.raycast(this.eye, this.dir(_b), .95, { terrain: false }); this.vm.update(dt, cam, { ads: this.ads, sprint: this.sprint && ml > .1 && this.ground, blocked: fw && fw.kind !== 'flesh' ? 1 - fw.t / .95 : 0, strafe: nx, dx: I.dx, dy: I.dy, grounded: this.ground, speed: this.speed, stride: this.stride, time: T, landed, empty: this.mag === 0 }, e => this.event(e))
  }
  shoot(dt, I) {
    const g = this.g, S = this.vm.S; this.cool -= dt; this.heat = Math.max(0, this.heat - dt * 3.4); if (!I.fire) { this.held = false; this.burstN = 0 } this.firing = I.fire && !this.reloading && this.mag > 0
    if (I.semi) { I.semi = false; this.semi = !this.semi; g.sound.click(2, .3); g.hud.note(this.semi ? 'Einzelfeuer' : 'Dauerfeuer') }
    if (!I.fire || this.cool > 0 || S.toss >= 0) return; if (this.semi && this.held) return
    if (this.mag <= 0) { if (!this.held) { g.sound.dry(); if (this.ammo > 0) this.reload() } this.held = true; return }
    if (this.reloading) { if (S.reload < .3 && !S.empty) this.vm.cancelReload(); else return } if (S.sprint > .35) return
    this.held = true; this.cool = 60 / 760; this.mag--; this.burstN++; g.stats.shots++; const A = S.ads, d = this.dir(_a).clone(), sp = lerp(.017 + this.speed * .004 + (this.ground ? 0 : .03), .0009 + this.speed * .0012, A) * (this.crouched ? .75 : 1) + this.heat * lerp(.011, .0035, A), a = rand(6.28), r = Math.sqrt(Math.random()) * sp
    this.heat = Math.min(1, this.heat + .15); const R = V(Math.cos(this.yaw), 0, -Math.sin(this.yaw)), U = V().crossVectors(R, d); d.addScaledVector(R, Math.cos(a) * r).addScaledVector(U, Math.sin(a) * r).normalize()
    this.vm.fire(A); g.sound.shot(); const m = this.vm.muzzle.clone(); g.fx.muzzle(m, d, true); g.fx.shell(this.vm.eject, V().copy(R).multiplyScalar(rand(1.8, 2.8)).addScaledVector(U, rand(1, 1.9)).add(this.vel))
    const kk = lerp(1, .7, A) * (this.crouched ? .8 : 1); this.kpv += 1.7 * kk; this.pitch = Math.min(1.5, this.pitch + (.0052 + Math.min(this.burstN, 9) * .0004) * kk); const kx = Math.sin(this.burstN * 1.1) * .003 + rand(-.0022, .0022); this.yaw += kx * kk; this.kyv += rand(-.7, .7) * kk
    g.fireRay(this.eye, d, 34, m)
  }
  die(dt) { this.deadT += dt; const c = this.g.cam, k = Math.min(1, this.deadT / .9), e = k * k * (3 - 2 * k); c.position.set(this.pos.x, lerp(this.eye.y, this.g.T.height(this.pos.x, this.pos.z) + .28, e), this.pos.z); c.rotation.set(this.pitch * (1 - e) + .12 * e, this.yaw, e * 1.15, 'YXZ'); c.updateMatrixWorld(true) }
}
