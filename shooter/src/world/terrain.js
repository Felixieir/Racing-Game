import { bin as laden } from '../gfx/bin.js'
import * as THREE from 'three'
import { pbr, terrainMaterial } from '../gfx/materials.js'
import { clamp, noise, smooth } from './util.js'

export const ARENA = 66 // Radius des Einsatzgebiets

export class Terrain {
  static async load() {
    const [meta, bin] = await Promise.all([fetch('./assets/height.json').then(r => r.json()), laden('height.bin')])
    return new Terrain(meta, new Uint16Array(bin))
  }
  constructor(meta, raw) {
    this.S = meta.size; this.half = meta.half; this.paths = meta.paths
    this.h = Float32Array.from(raw, v => meta.min + v / 65535 * (meta.max - meta.min))
  }
  height(x, z) {
    const S = this.S, u = clamp(x + this.half, 0, S - 1.001), v = clamp(z + this.half, 0, S - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, H = this.h, k = j * S + i
    // gleiche Dreiecksaufteilung wie das Mesh, damit Füße exakt aufsetzen
    return a + b < 1 ? H[k] + (H[k + 1] - H[k]) * a + (H[k + S] - H[k]) * b : H[k + S + 1] + (H[k + S] - H[k + S + 1]) * (1 - a) + (H[k + 1] - H[k + S + 1]) * (1 - b)
  }
  normal(x, z, out = new THREE.Vector3()) { const e = .6; return out.set(this.height(x - e, z) - this.height(x + e, z), 2 * e, this.height(x, z - e) - this.height(x, z + e)).normalize() }
  pathDist(x, z) {
    let d = 1e9
    for (const p of this.paths) for (let i = 0; i < p.length - 1; i++) {
      const ax = p[i][0], az = p[i][1], dx = p[i + 1][0] - ax, dz = p[i + 1][1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1)
      d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t))
    }
    return d
  }
  // canopy(x,z) liefert 0..1 Lichtdurchlass für die Umgebungsverschattung
  build(scene, canopy) {
    const mat = terrainMaterial([pbr('ground0'), pbr('ground1'), pbr('ground2')]), N = 8, C = (this.S - 1) / N, n = new THREE.Vector3()
    this.group = new THREE.Group()
    for (let cz = 0; cz < N; cz++) for (let cx = 0; cx < N; cx++) {
      const g = new THREE.BufferGeometry(), V = C + 1, pos = new Float32Array(V * V * 3), nor = new Float32Array(V * V * 3), spl = new Float32Array(V * V * 3), idx = []
      for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
        const x = cx * C + i - this.half, z = cz * C + j - this.half, k = (j * V + i) * 3
        pos[k] = x; pos[k + 1] = this.h[(cz * C + j) * this.S + cx * C + i]; pos[k + 2] = z
        this.normal(x, z, n); n.toArray(nor, k)
        const pd = this.pathDist(x, z) + (noise(x * .5, z * .5) - .5) * 1.6
        spl[k] = Math.max(smooth(2.3, .9, pd), smooth(19, 11, Math.hypot(x, z) + (noise(x * .2, z * .2) - .5) * 8) * .55)
        spl[k + 1] = Math.max(smooth(.88, .74, n.y), smooth(.72, .9, noise(x * .13 + 60, z * .13)) * .5)
        spl[k + 2] = canopy(x, z)
      }
      for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) { const a = j * V + i; idx.push(a, a + V, a + 1, a + 1, a + V, a + V + 1) }
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aSplat', new THREE.BufferAttribute(spl, 3)); g.setIndex(idx)
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; this.group.add(m)
    }
    scene.add(this.group)
  }
  raycast(o, d, max) {
    let t = 0, py = o.y - this.height(o.x, o.z); if (py < 0) return null
    for (let s = .35; t < max; s = clamp(py * .5, .35, 3)) {
      const nt = Math.min(max, t + s), y = o.y + d.y * nt - this.height(o.x + d.x * nt, o.z + d.z * nt)
      if (y < 0) { let a = t, b = nt; for (let i = 0; i < 9; i++) { const m = (a + b) / 2; if (o.y + d.y * m < this.height(o.x + d.x * m, o.z + d.z * m)) b = m; else a = m } return b }
      t = nt; py = y; if (nt >= max) break
    }
    return null
  }
}
