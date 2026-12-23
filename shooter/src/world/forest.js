import * as THREE from 'three'
import { foliageDepth, foliageMaterial, pbr, scanMaterial, tex, U } from '../gfx/materials.js'
import { clamp, noise, rng, smooth } from './util.js'
import { ARENA } from './terrain.js'

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _v = new THREE.Vector3()
export const compose = (x, y, z, ry, s, rx = 0, rz = 0) => _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), typeof s === 'number' ? _s.setScalar(s) : _s.copy(s)).clone()

export class Forest {
  constructor(scene, assets, terrain, quality) {
    this.scene = scene; this.A = assets; this.T = terrain; this.q = quality
    this.mats = {
      trunkA: scanMaterial(pbr('trunkA')), trunkB: scanMaterial(pbr('trunkB')), trunkC: scanMaterial(pbr('trunkC')), bark: scanMaterial(pbr('bark')),
      log: scanMaterial(pbr('log')), roots: scanMaterial(pbr('roots')), sticks: scanMaterial(pbr('sticks')),
      needles: foliageMaterial(pbr('needles'), { trans: .85, wind: 1, cutoff: .36 }),
      sapling: foliageMaterial(pbr('needles'), { trans: 1, wind: 1.2, cutoff: .36 }),
      fern: foliageMaterial(pbr('fern', { repeat: false }), { trans: 1.3, wind: .9, fade: true, tint: 0xc4c8a6 }),
      grass: foliageMaterial(pbr('grass', { repeat: false }), { trans: 1.1, wind: .8, fade: true, cutoff: .5, tint: 0xd8dcb4 }),
      cover: foliageMaterial(pbr('cover', { repeat: false }), { trans: 0, wind: 0, fade: true, cutoff: .5 }),
    }
    this.trees = []; this.trunks = []; this.lodDist = quality.lod
  }
  // Baumstandorte: Poisson-artig, Lichtung um Ruine und Wege frei
  plant(blocked) {
    const r = rng(2024), T = this.T, grid = new Map(), key = (x, z) => (Math.floor(x / 4)) + ',' + Math.floor(z / 4)
    const free = (x, z, d) => { for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const t of grid.get(key(x + i * 4, z + j * 4)) || []) if (Math.hypot(t.x - x, t.z - z) < Math.max(d, t.d) * .5 + d * .5) return false; return true }
    const W = this.A.meta.trees
    for (let i = 0; i < 9000 && this.trees.length < 620; i++) {
      const a = r() * 6.283, R = Math.sqrt(r()) * 118, x = Math.cos(a) * R, z = Math.sin(a) * R, inner = R < ARENA + 4
      const dens = noise(x * .05 + 3, z * .05), rr = r()
      const sp = inner ? 3.1 + (1 - dens) * 6.5 : 3 + (1 - dens) * 3
      if (R < 25 && (R < 19 || rr < .7)) continue
      if (T.pathDist(x, z) < 2.6 || !free(x, z, sp) || blocked(x, z, 1.4)) continue
      const kind = rr < .24 ? 'firA' : rr < .46 ? 'firB' : rr < .62 ? 'firC' : rr < .74 ? 'pineA' : rr < .84 ? 'pineB' : 'firS'
      const s = (kind === 'firS' ? .75 + r() * .7 : .82 + r() * .42), t = { x, z, d: sp, kind, s, y: T.height(x, z) - (kind === 'firS' ? .12 : .34) * s, ry: r() * 6.283, tilt: (r() - .5) * .05, tz: (r() - .5) * .05 }
      t.m = compose(x, t.y, z, t.ry, s, t.tilt, t.tz); t.R = W[kind].crown * s; t.H = W[kind].h * s
      this.trees.push(t); const k = key(x, z); grid.has(k) ? grid.get(k).push(t) : grid.set(k, [t])
      if (R < ARENA + 8) this.trunks.push({ x, z, r: Math.max(.09, W[kind].r * s * (kind === 'firS' ? 1.4 : 1)), y0: t.y - 1, y1: t.y + t.H * .9, soft: kind === 'firS' })
    }
    // Baumkronendichte als grobe Umgebungsverschattung
    const G = 128; this.canopyMap = new Float32Array(G * G).fill(1)
    for (const t of this.trees) { const rad = t.R * 1.25; for (let gz = Math.floor((t.z - rad) / 2 + 64); gz <= (t.z + rad) / 2 + 64; gz++) for (let gx = Math.floor((t.x - rad) / 2 + 64); gx <= (t.x + rad) / 2 + 64; gx++) { if (gx < 0 || gz < 0 || gx >= G || gz >= G) continue; const d = Math.hypot((gx - 64) * 2 - t.x, (gz - 64) * 2 - t.z) / rad; if (d < 1) this.canopyMap[gz * G + gx] *= 1 - .34 * (1 - d * d) } }
  }
  canopy(x, z) { const u = clamp(x / 2 + 64, 0, 126.9), v = clamp(z / 2 + 64, 0, 126.9), i = u | 0, j = v | 0, a = u - i, b = v - j, M = this.canopyMap; const q = (M[j * 128 + i] * (1 - a) + M[j * 128 + i + 1] * a) * (1 - b) + (M[(j + 1) * 128 + i] * (1 - a) + M[(j + 1) * 128 + i + 1] * a) * b; return .5 + .5 * q }

  buildTrees() {
    this.kinds = {}
    for (const k of ['firA', 'firB', 'firC', 'firS', 'pineA', 'pineB']) {
      const n = this.trees.filter(t => t.kind === k).length
      this.kinds[k] = [0, 1, 2].map(l => this.A.parts(`${k}_L${l}`).map(p => {
        const im = new THREE.InstancedMesh(p.geometry, this.mats[p.mat], Math.max(1, n)); im.count = 0; im.frustumCulled = false; im.receiveShadow = l < 2; im.matrixAutoUpdate = false
        im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.scene.add(im); return im
      }))
    }
    this.needleDepth = foliageDepth(this.mats.needles.normalMap, .36)
    this._fr = new THREE.Frustum(); this._sp = new THREE.Sphere()
  }
  // Einmalige Schattenwerfer für die statische Schattenkarte
  shadowCasters() {
    const g = new THREE.Group()
    for (const k in this.kinds) {
      const list = this.trees.filter(t => t.kind === k); if (!list.length) continue
      for (const p of this.A.parts(`${k}_L0`)) { const im = new THREE.InstancedMesh(p.geometry, this.mats[p.mat], list.length); list.forEach((t, i) => im.setMatrixAt(i, t.m)); im.castShadow = true; im.frustumCulled = false; if (p.mat === 'needles') im.customDepthMaterial = this.needleDepth; g.add(im) }
    }
    return g
  }
  updateTrees(cam, force) {
    const cp = cam.position, [d0, d1] = this.lodDist
    this._fr.setFromProjectionMatrix(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
    for (const k in this.kinds) for (const l of this.kinds[k]) for (const im of l) im.count = 0
    for (const t of this.trees) {
      this._sp.center.set(t.x, t.y + t.H * .5, t.z); this._sp.radius = t.H * .55 + 1
      if (!force && !this._fr.intersectsSphere(this._sp)) continue
      const d = Math.hypot(t.x - cp.x, t.z - cp.z) * (U.zoom || 1)
      let l = t.lod ?? 2; if (d < d0 - 1.5) l = 0; else if (d > d0 + 1.5 && d < d1 - 3) l = 1; else if (d > d1 + 3) l = 2; else if (t.lod === undefined) l = d < d0 ? 0 : d < d1 ? 1 : 2
      t.lod = l
      for (const im of this.kinds[t.kind][l]) t.m.toArray(im.instanceMatrix.array, im.count++ * 16)
    }
    for (const k in this.kinds) for (const l of this.kinds[k]) for (const im of l) { im.visible = im.count > 0; if (im.count) { im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, im.count * 16); im.instanceMatrix.needsUpdate = true } }
  }

  // Bodenbewuchs in Zellen; pro Frame werden nur sichtbare Zellen in gemeinsame Instanzpuffer kopiert
  buildGround(blocked) {
    const r = rng(77), CS = 8, T = this.T, dens = 1.35; this.cells = new Map(); this.CS = CS
    const types = this.types = [
      ...[0, 1, 2, 3].map(i => ({ n: 'grass' + i, mat: 'grass', per: .5, s: [.9, 1.7], w: (x, z, p) => smooth(.42, .7, noise(x * .16 + 9, z * .16)) * smooth(1.2, 2.6, p) * 1.8 + .12 })),
      ...[0, 1, 2].map(i => ({ n: 'fern' + i, mat: 'fern', per: .42, s: [.45, 1.15], w: (x, z, p) => smooth(.46, .68, noise(x * .12 + 40, z * .12 + 4)) * smooth(1.6, 3.4, p) * 2.2 })),
      { n: 'cover', mat: 'cover', per: 1.1, s: [.35, .75], flat: true, w: (x, z, p) => .6 + .4 * smooth(1, 3, p) },
      ...[0, 1].map(i => ({ n: 'sticks' + i, mat: 'sticks', per: .28, s: [.7, 1.6], flat: true, w: () => .8 })),
    ]
    for (const t of types) { const p = this.A.parts(t.n)[0]; t.mesh = new THREE.InstancedMesh(p.geometry, this.mats[t.mat], 1); t.mesh.frustumCulled = false; t.mesh.receiveShadow = true; t.mesh.matrixAutoUpdate = false; this.scene.add(t.mesh); t.max = 0 }
    const n = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), M = Math.ceil((ARENA + 34) / CS)
    for (let cz = -M; cz < M; cz++) for (let cx = -M; cx < M; cx++) {
      if (Math.hypot(cx + .5, cz + .5) * CS > ARENA + 30) continue
      const lists = types.map(t => {
        const o = [], cnt = CS * CS * t.per * dens
        for (let i = 0; i < cnt; i++) {
          const x = (cx + r()) * CS, z = (cz + r()) * CS, pd = T.pathDist(x, z), s = t.s[0] + r() * (t.s[1] - t.s[0]), ry = r() * 6.283
          if (r() > t.w(x, z, pd) || blocked(x, z, .12)) continue
          T.normal(x, z, n); q1.setFromUnitVectors(up, t.flat ? n : n.lerp(up, .55).normalize()); q2.setFromAxisAngle(up, ry); q1.multiply(q2)
          _m.compose(_p.set(x, T.height(x, z) + (t.n === 'cover' ? .012 + r() * .018 : -.015), z), q1, _s.set(s, s * (t.flat ? 1 : .85 + r() * .5), s)); const b = o.length; o.length += 16; for (let k = 0; k < 16; k++) o[b + k] = _m.elements[k]
        }
        return new Float32Array(o)
      })
      this.cells.set(cx + ',' + cz, { x: (cx + .5) * CS, z: (cz + .5) * CS, y: T.height((cx + .5) * CS, (cz + .5) * CS), lists })
    }
    const cap = types.map(() => 0), R = 46 + CS
    // Obergrenze: alle Zellen im Sichtradius um den ungünstigsten Punkt
    const sums = types.map((_, i) => { let m = 0; for (const c of this.cells.values()) m = Math.max(m, c.lists[i].length / 16); return m })
    types.forEach((t, i) => { cap[i] = Math.ceil(sums[i] * Math.PI * R * R / (CS * CS) * .8) + 32; t.cap = cap[i]; t.mesh.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(cap[i] * 16), 16).setUsage(THREE.DynamicDrawUsage); t.mesh.count = 0 })
    this._sig = ''
  }
  updateGround(cam) {
    const R = this.q.radius, cp = cam.position, vis = []; U.uFadeFar.value = R; let sig = ''
    const cx0 = Math.floor((cp.x - R) / this.CS), cx1 = Math.floor((cp.x + R) / this.CS), cz0 = Math.floor((cp.z - R) / this.CS), cz1 = Math.floor((cp.z + R) / this.CS)
    for (let z = cz0; z <= cz1; z++) for (let x = cx0; x <= cx1; x++) {
      const c = this.cells.get(x + ',' + z); if (!c) continue
      const d = Math.hypot(c.x - cp.x, c.z - cp.z); if (d > R + 5) continue
      this._sp.center.set(c.x, c.y, c.z); this._sp.radius = 7.5; if (d > 9 && !this._fr.intersectsSphere(this._sp)) continue
      vis.push(c); sig += x + z * 100 + ';'
    }
    if (sig === this._sig) return; this._sig = sig
    this.types.forEach((t, i) => { const a = t.mesh.instanceMatrix.array; let n = 0; for (const c of vis) { const l = c.lists[i], k = Math.min(l.length / 16, Math.ceil(l.length / 16 * this.q.grass / 1.35)); if (n + k > t.cap) break; a.set(k * 16 === l.length ? l : l.subarray(0, k * 16), n * 16); n += k } t.mesh.count = n; t.mesh.visible = n > 0; t.mesh.instanceMatrix.clearUpdateRanges(); t.mesh.instanceMatrix.addUpdateRange(0, n * 16); t.mesh.instanceMatrix.needsUpdate = true })
  }
  update(cam) { this.updateTrees(cam); this.updateGround(cam) }
}
