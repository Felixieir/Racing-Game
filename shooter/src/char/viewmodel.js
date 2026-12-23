import * as THREE from 'three'
import { Body, cutMesh, GRIP, soldierMaterial } from './body.js'
import { buildRifle, EJECT, MUZZLE, SIGHT } from './rifle.js'
import { clamp, damp, lerp, rand, smooth } from '../world/util.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
// Handhaltungen relativ zum Gewehr: Handgelenk, Fingerrichtung, Handflächennormale
export const HANDS = {
  right: { p: V(.043, -.036, .128), f: V(-.12, -.3, -.95), n: V(-1, .05, .12) },
  fore: { p: V(-.05, -.054, -.216), f: V(.16, .06, -.98), n: V(1, .1, .16) },
  mag: { p: V(-.046, -.19, -.012), f: V(.14, .16, -.97), n: V(1, 0, .14) },
  low: { p: V(-.16, -.42, .12), f: V(.1, .4, -.9), n: V(1, .1, .1) },
  latch: { p: V(-.075, -.03, .055), f: V(.35, .12, -.92), n: V(.95, 0, .35) },
}
const mixHand = (a, b, t, o) => { o.p.lerpVectors(a.p, b.p, t); o.f.lerpVectors(a.f, b.f, t).normalize(); o.n.lerpVectors(a.n, b.n, t).normalize(); return o }
export const FINGERS = { right: [[.35, .75, .5, .1], [1.05, 1.25, .8], [1.15, 1.25, .8], [1.2, 1.2, .8]], left: GRIP }
export const THUMB = { right: [[.1, .55, -.55], [.1, .45, -.2], [0, .5, 0]], left: [[.1, .6, -.3], [.1, .35, -.1], [0, .3, 0]] }

export class ViewModel {
  constructor(assets, scene) {
    const b = this.body = new Body(assets.soldier, soldierMaterial(0x3f4433, 1, { hands: true })); this.group = new THREE.Group(); this.group.matrixAutoUpdate = true; scene.add(this.group)
    for (const m of [...b.meshes]) if (/visor/i.test(m.name)) { m.parent.remove(m) } else { cutMesh(m, n => /(Left|Right)(Arm|ForeArm|Hand)/.test(n), .335); m.castShadow = false }
    this.gun = buildRifle(); this.group.add(b.root, this.gun)
    const own = new Map(); this.group.traverse(o => { if (o.isMesh && o.material.isMeshStandardMaterial) { let m = own.get(o.material); if (!m) { const q = o.material; m = q.clone(); m.defines = { ...q.defines, NO_DYN: 1 }; m.onBeforeCompile = q.onBeforeCompile; const k = q.customProgramCacheKey; m.customProgramCacheKey = () => k.call(q) + 'ich'; own.set(q, m) } o.material = m } })
    this.group.traverse(o => { if (o.isMesh) { o.onBeforeRender = r => r.getContext().depthRange(0, .55); o.onAfterRender = r => r.getContext().depthRange(0, 1) } })
    this.flash = this.makeFlash(); this.gun.add(this.flash)
    this.S = { ads: 0, sprint: 0, rz: 0, rzv: 0, rx: 0, rxv: 0, ry: 0, ryv: 0, sx: 0, sy: 0, bob: 0, amp: 0, reload: -1, land: 0, low: 0, raise: 0, bolt: 0, lean: 0, toss: -1 }
    this.H = { p: V(), f: V(), n: V() }; this.muzzle = V(); this.eject = V(); this.flashT = 0
  }
  makeFlash() {
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uS: { value: 0 }, uI: { value: 0 } },
      vertexShader: 'varying vec2 v; void main(){ v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }',
      fragmentShader: `varying vec2 v; uniform float uS, uI; float h(float n){ return fract( sin( n * 91.7 + uS ) * 4375.5 ); }
        void main(){ float r = length( v ), a = atan( v.y, v.x ); float s = 0.; for( int i = 0; i < 6; i++ ){ float k = float( i ), t = h( k ) * 6.283, w = abs( mod( a - t + 3.1416, 6.2832 ) - 3.1416 ); s += smoothstep( .16 + h( k + 9. ) * .2, 0., w ) * smoothstep( .35 + h( k + 3. ) * .65, .0, r ); }
          float c = exp( -r * r * 26. ) * 3.4 + s * .9 + exp( -r * r * 7. ) * .4; gl_FragColor = vec4( vec3( 1., .62, .27 ) * c * uI * smoothstep( 1., .7, r ), 1. ); }` })
    const g = new THREE.Group(), a = new THREE.Mesh(new THREE.PlaneGeometry(.36, .36), m), b = new THREE.Mesh(new THREE.PlaneGeometry(.42, .17).rotateY(Math.PI / 2).translate(0, 0, -.13), m), c = new THREE.Mesh(new THREE.PlaneGeometry(.42, .17).rotateY(Math.PI / 2).rotateZ(Math.PI / 2).translate(0, 0, -.13), m); g.add(a, b, c); g.children.forEach(o => { o.renderOrder = 30; o.frustumCulled = false }); g.position.copy(MUZZLE); g.visible = false; g.mat = m; return g
  }
  fire(ads) {
    const S = this.S, k = lerp(1, .62, ads); S.rzv += 1.5 * k; S.rxv += rand(1.5, 2.1) * k; S.ryv += rand(-.9, .9) * k; S.bolt = 1; this.flashT = .042
    this.flash.mat.uniforms.uS.value = rand(100); this.flash.mat.uniforms.uI.value = rand(9, 15); this.flash.rotation.z = rand(6.28); this.flash.scale.setScalar(rand(.75, 1.2)); this.flash.visible = true
  }
  reload(empty) { this.S.reload = 0; this.S.empty = empty; this.S.dur = empty ? 2.55 : 2.05 }
  toss() { this.S.toss = 0 }
  cancelReload() { this.S.reload = -1; this.gun.mag.visible = true; this.gun.mag.position.set(0, 0, 0) }
  // on(name): Animationsereignisse für Ton und Munition
  update(dt, cam, st, on) {
    const S = this.S, g = this.gun; S.ads = damp(S.ads, st.ads ? 1 : 0, 13, dt); S.sprint = damp(S.sprint, st.sprint ? 1 : 0, 9, dt); S.low = damp(S.low, st.blocked, 12, dt); S.raise = damp(S.raise, 1, 5, dt); S.lean = damp(S.lean, st.strafe * .5, 7, dt)
    // Federn: Rückstoß; Trägheit beim Umsehen
    const n = Math.max(1, Math.ceil(dt / .008)), h = dt / n; for (let i = 0; i < n; i++) { S.rzv += (-S.rz * 330 - S.rzv * 25) * h; S.rz += S.rzv * h; S.rxv += (-S.rx * 270 - S.rxv * 21) * h; S.rx += S.rxv * h; S.ryv += (-S.ry * 270 - S.ryv * 21) * h; S.ry += S.ryv * h }
    S.sx = damp(S.sx, clamp(st.dx * .0035, -.09, .09), 10, dt); S.sy = damp(S.sy, clamp(st.dy * .0035, -.07, .07), 10, dt); S.land = damp(S.land, 0, 8, dt); if (st.landed) S.land = Math.min(1, st.landed)
    const mv = st.grounded ? st.speed : 0; S.amp = damp(S.amp, clamp(mv / 4.5, 0, 1.35), 8, dt); S.bob = st.stride
    const t = st.time, hip = 1 - S.ads * .92, br = Math.sin(t * 1.25) * .0016 + Math.sin(t * .63) * .001, bx = Math.sin(S.bob) * S.amp, by = -Math.abs(Math.cos(S.bob)) * S.amp
    let R = 0, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, H = mixHand(HANDS.fore, HANDS.fore, 0, this.H), magY = 0, magV = true
    if (S.reload >= 0) {
      const p0 = S.reload; S.reload += dt; const q = S.reload, D = S.dur, at = (v, f) => { if (p0 < v && q >= v) on(f) }
      at(.32, 'magOut'); at(.42, 'magDrop'); at(1.12, 'magIn'); if (S.empty) at(1.62, 'bolt')
      R = smooth(0, .26, q) * (1 - smooth(D - .42, D, q)); const L = HANDS, s = (a, b) => smooth(a, b, q)
      if (q < .3) mixHand(L.fore, L.mag, s(.05, .28), H); else if (q < .62) mixHand(L.mag, L.low, s(.32, .6), H); else if (q < 1.12) mixHand(L.low, L.mag, s(.72, 1.1), H); else if (S.empty && q < 1.95) { if (q < 1.6) mixHand(L.mag, L.latch, s(1.24, 1.55), H); else mixHand(L.latch, L.fore, s(1.7, 1.95), H) } else mixHand(L.mag, L.fore, s(S.empty ? 1.94 : 1.3, S.empty ? 1.95 : 1.66), H)
      if (S.empty && q >= 1.95) mixHand(L.fore, L.fore, 0, H)
      magV = q < .44 || q > .74; magY = q < .5 ? -s(.3, .46) * .2 : -(1 - s(.74, 1.12)) * .3
      const j = Math.exp(-Math.pow((q - 1.13) * 13, 2)), k = S.empty ? Math.exp(-Math.pow((q - 1.62) * 14, 2)) : 0; y += j * .016 - k * .004; rx += j * .05; x += k * .012; rz += k * .06
      if (q >= D) { S.reload = -1; on('reloaded') }
    }
    if (S.toss >= 0) { const p0 = S.toss; S.toss += dt; const q = S.toss; if (p0 < .3 && q >= .3) on('toss'); const w = smooth(0, .16, q) * (1 - smooth(.45, .75, q)); y -= w * .05; x += w * .05; rz -= w * .25; ry -= w * .2; mixHand(H, { p: V(-.24, lerp(-.2, .12, smooth(.12, .32, q)), lerp(.15, -.45, smooth(.18, .36, q))), f: V(.2, .7, -.7), n: V(.4, -.6, -.7) }, w, H); if (q > .75) S.toss = -1 }
    g.mag.visible = magV; g.mag.position.set(0, magY, magY * -.12); g.mag.rotation.x = magY * .5
    S.bolt = Math.max(0, S.bolt - dt * 17); g.bolt.position.z = st.empty && S.reload < 1.62 ? .038 : Math.sin(Math.min(1, S.bolt) * Math.PI) * .04
    // Grundhaltung: Hüfte <-> Visier
    const a = S.ads * (1 - R) * (1 - S.sprint), aim = { x: 0, y: -SIGHT.y, z: -.245 - SIGHT.z - .0 }
    x += lerp(.098, aim.x, a) + bx * .0085 * hip + S.sx * .22 * hip; y += lerp(-.158, aim.y, a) + by * .011 * hip + br * (.6 + hip * .6) - S.sy * .16 * hip - S.land * .035 - (1 - S.raise) * .34; z += lerp(-.285, aim.z, a) + S.rz * .95 + S.low * .12
    rx += S.rx * lerp(.055, .022, a) * 1.0 + S.sy * .9 * hip + br * 1.6 * hip - S.land * .1 - S.low * .5 * hip + (1 - S.raise) * -.6; ry += S.sx * 1.1 * hip + S.ry * .03 * lerp(1, .35, a) + lerp(.035, 0, a) + bx * .006 * hip; rz += S.sx * -.9 * hip + bx * .014 * hip - S.lean * .06 * hip - lerp(.02, 0, a)
    const sp = S.sprint * (1 - R); x += sp * .015; y -= sp * .045; z += sp * .055; rx -= sp * .28; ry += sp * .78; rz += sp * .3; if (sp > .01) { x += Math.sin(S.bob) * .022 * sp; y += -Math.abs(Math.cos(S.bob)) * .02 * sp; rz += Math.sin(S.bob) * .06 * sp }
    x -= R * .02; y += R * .028; z += R * .03; rx += R * .2; rz -= R * .5; ry -= R * .16
    g.position.set(x, y, z); g.rotation.set(rx, ry, rz, 'YXZ')
    this.group.position.copy(cam.position); this.group.quaternion.copy(cam.quaternion); this.group.updateMatrixWorld(true)
    this.pose(H); g.lens.material.uniforms.uOn.value = 1
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.flash.visible = false; else this.flash.mat.uniforms.uI.value *= .7 }
    this.muzzle.copy(MUZZLE).applyMatrix4(g.matrixWorld); this.eject.copy(EJECT).applyMatrix4(g.matrixWorld)
  }
  pose(H) {
    const b = this.body, G = this.gun.matrixWorld, q = this.group.quaternion, tp = V(), f = V(), n = V()
    b.root.position.set(0, -1.73, -.09); b.root.updateMatrixWorld(true)
    b.fingers('Right', FINGERS.right, THUMB.right); b.fingers('Left', FINGERS.left, THUMB.left)
    const R = HANDS.right; b.armIK('Right', tp.copy(R.p).applyMatrix4(G), f.copy(R.f).transformDirection(G), n.copy(R.n).transformDirection(G), V(.55, -1, .1).applyQuaternion(q))
    b.armIK('Left', tp.copy(H.p).applyMatrix4(G), f.copy(H.f).transformDirection(G), n.copy(H.n).transformDirection(G), V(-.55, -1, .1).applyQuaternion(q))
  }
  setVisible(v) { this.group.visible = v }
}
