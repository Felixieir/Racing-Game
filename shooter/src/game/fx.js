import * as THREE from 'three'
import { U } from '../gfx/materials.js'
import { clamp, pick, rand } from '../world/util.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = V(), _s = V(), _a = V(), UP = V(0, 1, 0), Z = V(0, 0, 1)
const N = 900
// Vier Rauchwolken, ein weicher Punkt und Splitter in einem Atlas (R = Dichte, G = Beleuchtung von oben)
function atlas() {
  const S = 128, c = document.createElement('canvas'); c.width = S * 4; c.height = S * 2; const g = c.getContext('2d'), im = g.createImageData(S * 4, S * 2), D = im.data
  for (let t = 0; t < 8; t++) {
    const bl = []; if (t < 4) for (let i = 0; i < 34; i++) { const a = rand(6.28), r = Math.sqrt(Math.random()) * .56; bl.push([Math.cos(a) * r, Math.sin(a) * r, rand(.14, .36)]) }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = (x + .5) / S * 2 - 1, v = (y + .5) / S * 2 - 1, r = Math.hypot(u, v); let d = 0, l = .5
      if (t < 4) { let lt = 0, w = 0; for (const [bx, by, br] of bl) { const q = Math.hypot(u - bx, v - by) / br; if (q < 1) { const k = (1 - q * q) ** 1.4; d += k * .5; lt += k * (.5 - (v - by) / br * .55); w += k } } d = Math.min(1, d) * clamp((1 - r) * 3.2, 0, 1); l = w ? lt / w : .5 } else if (t === 4) d = Math.exp(-r * r * 7) * clamp((1 - r) * 4, 0, 1)
      else if (t === 5) d = Math.max(0, 1 - Math.abs(v) * 1.15) ** 3 * clamp((1 - Math.abs(u)) * 2.5, 0, 1); else if (t === 6) { const a = Math.atan2(v, u); d = r < .5 + .28 * Math.sin(a * 3 + 1) + .13 * Math.sin(a * 5) ? 1 : 0; l = .35 + .3 * Math.sin(u * 5 + v * 3) } else { d = clamp((.95 - r) * 9, 0, 1) * clamp((r - .55) * 3, 0, 1) }
      const i = ((t >> 2) * S + y) * S * 4 * 4 + ((t % 4) * S + x) * 4; D[i] = d * 255; D[i + 1] = clamp(l, 0, 1) * 255; D[i + 2] = 0; D[i + 3] = 255
    }
  }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t
}
const SMOKE = 0, DOT = 4, STREAK = 5, CHIP = 6

export class FX {
  constructor(scene, level, audio) {
    this.scene = scene; this.L = level; this.T = level.terrain; this.W = level.world; this.audio = audio; this.P = []; this.n = 0; this.time = 0
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv)
    this.aP = new Float32Array(N * 4); this.aC = new Float32Array(N * 4); this.aV = new Float32Array(N * 4); this.aT = new Float32Array(N * 2)
    const at = (n, a, s) => { const b = new THREE.InstancedBufferAttribute(a, s).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); return b }
    this.bP = at('iP', this.aP, 4); this.bC = at('iC', this.aC, 4); this.bV = at('iV', this.aV, 4); this.bT = at('iT', this.aT, 2)
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { t: { value: atlas() } },
      vertexShader: `attribute vec4 iP, iC, iV; attribute vec2 iT; varying vec2 vU; varying vec4 vC; varying float vA, vNear;
        void main(){ vec4 c = viewMatrix * vec4( iP.xyz, 1. ); vec2 q = position.xy; vC = iC; vA = iT.y;
          if( iV.w > 0. ){ vec3 v = mat3( viewMatrix ) * iV.xyz; vec3 d = normalize( v ), s = normalize( cross( d, normalize( c.xyz ) ) ); c.xyz += d * q.x * iV.w + s * q.y * iP.w; }
          else { float a = iV.x, k = cos( a ), z = sin( a ); c.xy += mat2( k, z, -z, k ) * q * iP.w; }
          vNear = iT.x < 3.5 ? smoothstep( .25, 1.3, -c.z ) : 1.; vU = ( vec2( mod( iT.x, 4. ), floor( iT.x / 4. ) ) + vec2( uv.x, 1. - uv.y ) * .98 + .01 ) / vec2( 4., 2. ); gl_Position = projectionMatrix * c; }`,
      fragmentShader: 'uniform sampler2D t; varying vec2 vU; varying vec4 vC; varying float vA, vNear; void main(){ vec4 s = texture2D( t, vU ); float a = s.r * vC.a * vNear; if( a < .003 ) discard; gl_FragColor = vec4( vC.rgb * mix( .45, 1.35, s.g ) * a, a * ( 1. - vA ) ); }' })
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 15; g.instanceCount = 0; scene.add(this.mesh)
    this.decals(); this.casings(); this.motes(); this.flashK = 0; this.blastK = 0; this.blastPos = V(); this.shake = 0
  }
  add(p, v, o) { if (this.P.length >= N) this.P.shift(); this.P.push({ p: p.clone(), v: v.clone(), t: 0, life: o.life, s0: o.s0, s1: o.s1 ?? o.s0, c: o.c, a: o.a ?? 1, tile: o.tile ?? DOT, add: o.add || 0, drag: o.drag || 0, g: o.g || 0, rot: rand(6.28), rv: o.rv ?? rand(-.6, .6), len: o.len || 0, fade: o.fade ?? 1, bounce: o.bounce, inn: o.inn || 0 }) }
  lit(p) { return this.W.clear(_a.copy(p).addScaledVector(UP, .3), _p.copy(p).addScaledVector(this.L.sunDir, 45), true) ? 1 : .32 }
  // Einschlag je nach Material
  impact(h, d, big = 1) {
    const p = h.point, n = h.normal, k = h.kind, L = this.lit(p) * big, o = p.clone().addScaledVector(n, .03), R = V().copy(d).reflect(n)
    const col = { ground: [.30, .22, .15], stone: [.62, .57, .48], wood: [.42, .3, .19], sand: [.6, .5, .36], metal: [.35, .33, .3], flesh: [.16, .025, .018] }[k] || [.4, .35, .3], c = col.map(v => v * (1.2 + L * 3.4))
    if (k !== 'metal') for (let i = 0; i < (k === 'flesh' ? 4 : 6); i++) this.add(o, V().copy(n).multiplyScalar(rand(.6, 2.6)).add(V(rand(-.5, .5), rand(.1, .9), rand(-.5, .5))), { tile: SMOKE + (Math.random() * 4 | 0), life: rand(.45, 1.3), s0: .06, s1: rand(.4, .95) * (k === 'flesh' ? .5 : 1), c, a: k === 'flesh' ? .55 : .42, drag: 4, g: -.25 })
    const chips = { ground: 9, stone: 9, wood: 8, sand: 7, metal: 0, flesh: 5 }[k]
    for (let i = 0; i < chips; i++) this.add(o, V().copy(n).multiplyScalar(rand(1.5, 4.5)).add(V(rand(-1.8, 1.8), rand(.4, 2.6), rand(-1.8, 1.8))), { tile: CHIP, life: rand(.4, .95), s0: rand(.008, .028), c: c.map(v => v * .55), g: 9.8, rv: rand(-14, 14), bounce: true })
    if (k === 'stone' || k === 'metal') for (let i = 0; i < (k === 'metal' ? 11 : 4); i++) this.add(o, V().copy(R).multiplyScalar(rand(3, 10)).add(V(rand(-3, 3), rand(-1, 4), rand(-3, 3))), { tile: STREAK, life: rand(.12, .38), s0: .011, c: [26, 13, 4], add: 1, g: 9.8, len: .13, drag: 1.5, bounce: true })
    if (k === 'stone' || k === 'wood' || k === 'metal') this.hole(p, n, k)
  }
  tracer(a, b, enemy) { const d = V().subVectors(b, a), l = d.length(); if (l < 4) return; d.multiplyScalar(1 / l); const v = 210, len = Math.min(3.4, l * .4); this.add(V().copy(a).addScaledVector(d, len * .6), d.multiplyScalar(v), { tile: STREAK, life: Math.max(.016, (l - len) / v), s0: enemy ? .034 : .02, c: enemy ? [22, 8, 2.4] : [15, 10, 4.5], add: 1, len, fade: 0 }) }
  muzzle(p, d, own) { const L = this.lit(p); for (let i = 0; i < (own ? 2 : 3); i++) this.add(V().copy(p).addScaledVector(d, rand(.05, .3)), V().copy(d).multiplyScalar(rand(1, 3)).add(V(rand(-.2, .2), rand(.1, .5), rand(-.2, .2))), { tile: Math.random() * 4 | 0, life: rand(.35, .85), s0: .07, s1: rand(.35, .7), c: [.8 + L * 1.6, .78 + L * 1.35, .75 + L], a: own ? .085 : .16, drag: 5, g: -.4 })
    if (!own) { // unregelmäßiger Feuerball mit Strahlen statt runder Scheibe
      this.add(V().copy(p).addScaledVector(d, .12), V(), { tile: DOT, life: .05, s0: .55, c: [7, 3.6, 1.2], add: 1, fade: 0 }); for (let i = 0; i < 2; i++) this.add(V().copy(p).addScaledVector(d, .06 + i * .13), V(), { tile: Math.random() * 4 | 0, life: .05, s0: rand(.2, .32), c: [46, 25, 9], add: 1, fade: 0 })
      this.add(V().copy(p).addScaledVector(d, .3), V().copy(d).multiplyScalar(.01), { tile: STREAK, life: .045, s0: .13, len: .8, c: [40, 22, 8], add: 1, fade: 0 }); const sd = V(-d.z, 0, d.x).normalize(), a0 = rand(6.28); for (let i = 0; i < 5; i++) { const a = a0 + i * 1.257 + rand(-.3, .3), q = V().copy(sd).multiplyScalar(Math.cos(a)).add(V(0, Math.sin(a), 0)).addScaledVector(d, .5), l = rand(.22, .5); this.add(V().copy(p).addScaledVector(q, l * .45), q.multiplyScalar(.01), { tile: STREAK, life: .045, s0: .05, len: l, c: [36, 19, 6], add: 1, fade: 0 }) }
    }
    this.L.flash.position.copy(p).addScaledVector(d, .25); this.flashK = own ? 20 : 34; this.flashPos = p }
  explode(p) {
    const T = this.T; for (let i = 0; i < 26; i++) this.add(V(rand(-.5, .5), rand(0, .7), rand(-.5, .5)).add(p), V(rand(-4, 4), rand(1, 7), rand(-4, 4)), { tile: Math.random() * 4 | 0, life: rand(.22, .6), s0: rand(.7, 1.4), s1: rand(2.4, 4.4), c: pick([[26, 11, 2.6], [18, 6, 1.2], [34, 18, 6]]), a: .8, add: .85, drag: 4 })
    this.add(p, V(), { tile: DOT, life: .13, s0: 7, s1: 9, c: [30, 19, 9], add: 1, a: .8 })
    const L = this.lit(p); for (let i = 0; i < 38; i++) { const a = rand(6.28), s = rand(1, 5.5); this.add(V(rand(-.7, .7), rand(0, 1), rand(-.7, .7)).add(p), V(Math.cos(a) * s, rand(1, 5.5), Math.sin(a) * s), { tile: Math.random() * 4 | 0, life: rand(2.4, 6), s0: 1, s1: rand(3.4, 6.4), c: pick([[.14, .12, .1], [.22, .19, .16], [.3, .25, .2]]).map(v => v * (.7 + L * 2.2)), a: .8, drag: 2, g: -.5, inn: .12 }) }
    for (let i = 0; i < 22; i++) { const a = i / 22 * 6.28; this.add(V(Math.cos(a) * .6, .15, Math.sin(a) * .6).add(p), V(Math.cos(a) * rand(6, 10), rand(.2, 1), Math.sin(a) * rand(6, 10)), { tile: Math.random() * 4 | 0, life: rand(.8, 1.7), s0: .5, s1: rand(1.6, 2.7), c: [.42, .34, .25].map(v => v * (.8 + L * 2.4)), a: .3, drag: 3.4 }) }
    for (let i = 0; i < 40; i++) this.add(p, V(rand(-9, 9), rand(3, 14), rand(-9, 9)), { tile: CHIP, life: rand(.8, 2), s0: rand(.02, .07), c: [.12, .09, .06], g: 9.8, rv: rand(-14, 14), bounce: true })
    for (let i = 0; i < 34; i++) this.add(p, V(rand(-13, 13), rand(1, 15), rand(-13, 13)), { tile: STREAK, life: rand(.3, .9), s0: .022, len: .32, c: [30, 14, 4], add: 1, g: 9.8, drag: 1, bounce: true })
    this.L.blast.position.copy(p).y += 1; this.blastPos.copy(p).y += 1; this.blastK = 1; this.scorch(p)
  }
  update(dt, cam, vol) {
    this.time += dt; const P = this.P, T = this.T; let n = 0
    for (let i = 0; i < P.length; i++) {
      const q = P[i]; q.t += dt; if (q.t >= q.life) continue
      if (q.drag) q.v.multiplyScalar(Math.exp(-q.drag * dt)); q.v.y -= q.g * dt; q.p.addScaledVector(q.v, dt); q.rot += q.rv * dt
      if (q.bounce) { const y = T.height(q.p.x, q.p.z) + .012; if (q.p.y < y) { q.p.y = y; q.v.set(q.v.x * .4, Math.abs(q.v.y) * .3, q.v.z * .4); q.rv *= .3 } }
      const k = q.t / q.life, s = q.s0 + (q.s1 - q.s0) * (1 - (1 - k) * (1 - k)), a = q.a * (q.fade ? (1 - k) * (q.tile === CHIP ? Math.min(1, (1 - k) * 5) / Math.max(.001, 1 - k) : 1) : 1) * (q.inn ? Math.min(1, q.t / q.inn) : 1), j = n * 4
      this.aP[j] = q.p.x; this.aP[j + 1] = q.p.y; this.aP[j + 2] = q.p.z; this.aP[j + 3] = s; this.aC[j] = q.c[0]; this.aC[j + 1] = q.c[1]; this.aC[j + 2] = q.c[2]; this.aC[j + 3] = a
      if (q.len) { this.aV[j] = q.v.x; this.aV[j + 1] = q.v.y; this.aV[j + 2] = q.v.z; this.aV[j + 3] = q.len } else { this.aV[j] = q.rot; this.aV[j + 3] = 0 } this.aT[n * 2] = q.tile; this.aT[n * 2 + 1] = q.add; P[n++] = q
    }
    P.length = n; this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0; for (const b of [this.bP, this.bC, this.bV]) { b.clearUpdateRanges(); b.addUpdateRange(0, n * 4); b.needsUpdate = true } this.bT.clearUpdateRanges(); this.bT.addUpdateRange(0, n * 2); this.bT.needsUpdate = true
    this.flashK *= Math.exp(-46 * dt); if (this.flashK < .05) this.flashK = 0; this.L.flash.intensity = this.flashK; this.blastK *= Math.exp(-7 * dt); if (this.blastK < .01) this.blastK = 0; this.L.blast.intensity = this.blastK * 900
    if (this.blastK > .02) { vol.uFlash.value = this.blastK * 90; vol.uFlashPos.value.copy(this.blastPos) } else { vol.uFlash.value = this.flashK * .22; if (this.flashPos) vol.uFlashPos.value.copy(this.flashPos) }
    this.updCasings(dt)
  }

  // Einschusslöcher und Brandflecken
  decals() {
    const mk = kind => { const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.translate(S / 2, S / 2)
      const blob = (r, col, j = .25, n = 22) => { g.fillStyle = col; g.beginPath(); for (let i = 0; i <= n; i++) { const a = i / n * 6.283, q = r * (1 + (i % n ? rand(-j, j) : 0)); g.lineTo(Math.cos(a) * q, Math.sin(a) * q) } g.fill() }
      const rad = (r, a, b) => { const q = g.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(-S / 2, -S / 2, S, S) }
      if (kind === 'stone') { rad(60, 'rgba(70,62,52,.6)', 'rgba(70,62,52,0)'); for (let i = 0; i < 12; i++) blob(rand(24, 38), 'rgba(168,156,136,.16)', .3); blob(23, 'rgba(120,110,95,.9)', .25); blob(12, 'rgba(34,30,26,.96)', .25) }
      else if (kind === 'wood') { rad(48, 'rgba(40,24,12,.6)', 'rgba(40,24,12,0)'); g.strokeStyle = 'rgba(196,160,112,.75)'; for (let i = 0; i < 14; i++) { g.lineWidth = rand(1, 3); g.beginPath(); const x = rand(-13, 13), s = Math.random() < .5 ? -1 : 1; g.moveTo(x, s * 8); g.lineTo(x + rand(-4, 4), s * rand(16, 38)); g.stroke() } blob(12, 'rgba(18,10,6,.97)', .22) }
      else if (kind === 'metal') { rad(46, 'rgba(30,26,22,.75)', 'rgba(30,26,22,0)'); blob(21, 'rgba(176,172,164,.85)', .14); blob(13, 'rgba(8,8,8,.98)', .16) }
      else { rad(62, 'rgba(6,5,4,.93)', 'rgba(8,6,4,0)'); for (let i = 0; i < 46; i++) { const a = rand(6.28); g.strokeStyle = `rgba(6,5,4,${rand(.15, .5)})`; g.lineWidth = rand(1, 5); g.beginPath(); g.moveTo(Math.cos(a) * 14, Math.sin(a) * 14); g.lineTo(Math.cos(a) * rand(34, 62), Math.sin(a) * rand(34, 62)); g.stroke() } }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: .95, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }) }
    this.dec = {}; const pl = new THREE.PlaneGeometry(1, 1)
    for (const k of ['stone', 'wood', 'metal']) { const m = new THREE.InstancedMesh(pl, mk(k), 70); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.renderOrder = 5; m.i = 0; this.scene.add(m); this.dec[k] = m }
    this.scorchMat = mk('scorch'); this.scorches = []
  }
  hole(p, n, k) { const m = this.dec[k], s = { stone: .11, wood: .075, metal: .055 }[k] * rand(.8, 1.3); _q.setFromUnitVectors(Z, n).multiply(_q2.setFromAxisAngle(Z, k === 'wood' ? 0 : rand(6.28))); m.setMatrixAt(m.i, _m.compose(_p.copy(p).addScaledVector(n, .004), _q, _s.set(s, s, s))); m.i = (m.i + 1) % 70; m.count = Math.max(m.count, m.i || 70); m.instanceMatrix.needsUpdate = true }
  scorch(p) { // Quad an das Gelände angeschmiegt
    const n = 7, R = 2.7, g = new THREE.PlaneGeometry(R * 2, R * 2, n, n).rotateX(-Math.PI / 2), a = g.attributes.position, r = rand(6.28); g.rotateY(r); for (let i = 0; i < a.count; i++) { const x = a.getX(i) + p.x, z = a.getZ(i) + p.z; a.setXYZ(i, x, this.T.height(x, z) + .025, z) } g.computeVertexNormals()
    const m = new THREE.Mesh(g, this.scorchMat); m.receiveShadow = true; m.renderOrder = 4; this.scene.add(m); this.scorches.push(m); if (this.scorches.length > 12) { const o = this.scorches.shift(); this.scene.remove(o); o.geometry.dispose() } }

  casings() {
    const pts = [[0, .0], [.0045, 0], [.0047, .0015], [.0038, .003], [.0047, .005], [.0046, .033], [.0033, .037], [.0033, .044], [.0027, .044]].map(p => new THREE.Vector2(p[0], p[1] - .022)), g = new THREE.LatheGeometry(pts, 10); g.scale(1.25, 1.25, 1.25)
    const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0xc09a50, roughness: .28, metalness: 1 }), 48); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; this.scene.add(m); this.cas = { m, a: [], i: 0 } }
  shell(p, v) { const C = this.cas, o = { p: p.clone(), v: v.clone(), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rand(6), rand(6), rand(6))), w: V(rand(-22, 22), rand(-9, 9), rand(-22, 22)), n: 0 }; C.a[C.i] = o; C.i = (C.i + 1) % 48 }
  updCasings(dt) { const C = this.cas; let ch = false; C.a.forEach((o, i) => { if (o.rest) return; ch = true; o.v.y -= 9.8 * dt; o.p.addScaledVector(o.v, dt); const w = o.w.length(); o.q.premultiply(_q.setFromAxisAngle(_a.copy(o.w).divideScalar(w || 1), w * dt)); const y = this.T.height(o.p.x, o.p.z) + .008; if (o.p.y < y) { o.p.y = y; if (o.n++ === 0) this.audio?.casing(o.p); if (o.n > 3 || Math.abs(o.v.y) < .5) o.rest = true; o.v.set(o.v.x * .45, Math.abs(o.v.y) * .32, o.v.z * .45); o.w.multiplyScalar(.5) } C.m.setMatrixAt(i, _m.compose(o.p, o.q, _s.set(1, 1, 1))) }); C.m.count = C.a.length; if (ch) C.m.instanceMatrix.needsUpdate = true }

  // Schwebeteilchen, die nur im Sonnenlicht aufleuchten
  motes() {
    const n = 520, p = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) p[i] = Math.random(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3))
    this.moteU = { uTime: U.uTime, uCam: U.uCam, tS: { value: null }, uSM: { value: new THREE.Matrix4() }, uPx: { value: 1 } }
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.moteU,
      vertexShader: `#include <common>\n#include <packing>\nuniform float uTime, uPx; uniform vec3 uCam; uniform sampler2D tS; uniform mat4 uSM; varying float vB;
        void main(){ vec3 B = vec3( 17., 8., 17. ), q = position * B + vec3( sin( uTime * .31 + position.y * 40. ) * .7 + uTime * .22, sin( uTime * .23 + position.x * 50. ) * .5 - uTime * .05, cos( uTime * .27 + position.x * 30. ) * .7 + uTime * .1 );
          vec3 w = mod( q - uCam + B * .5, B ) - B * .5 + uCam; vec4 s = uSM * vec4( w, 1. ); float vis = step( s.z - .0012, unpackRGBAToDepth( texture2D( tS, s.xy ) ) ); vec4 v = viewMatrix * vec4( w, 1. ); float d = -v.z;
          vB = vis * smoothstep( 8.5, 5., d ) * smoothstep( .35, 1., d ) * ( .35 + .65 * fract( position.x * 91. ) ) * ( .6 + .4 * sin( uTime * 2.3 + position.z * 80. ) ); gl_Position = projectionMatrix * v; gl_PointSize = clamp( uPx * ( .0045 + .006 * fract( position.y * 57. ) ) / d, 1., 9. ); }`,
      fragmentShader: 'varying float vB; void main(){ float r = length( gl_PointCoord - .5 ) * 2.; float a = smoothstep( 1., .2, r ) * vB; if( a < .01 ) discard; gl_FragColor = vec4( vec3( 1., .82, .55 ) * a * 2.3, 1. ); }' }))
    m.frustumCulled = false; m.renderOrder = 14; this.scene.add(m); this.moteMesh = m
  }
  clear() { this.P.length = 0; for (const k in this.dec) { this.dec[k].count = this.dec[k].i = 0 } for (const s of this.scorches) { this.scene.remove(s); s.geometry.dispose() } this.scorches.length = 0; this.cas.a.length = 0; this.cas.m.count = 0; this.cas.i = 0 }
}
