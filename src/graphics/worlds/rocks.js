// Boulders and outcrops: faceted by random cutting planes, merged into chunks that use the
// ground material of the world, so moss, snow and wetness match the terrain.
import { computeNormals, Geo } from '../core/geo.js'
import { clamp, makeRng, sat } from '../core/math.js'

function icosphere(level) {
  const t = (1 + Math.sqrt(5)) / 2
  let v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(p => p.map(q => q / Math.hypot(1, t)))
  let f = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1]
  for (let l = 0; l < level; l++) {
    const mid = new Map()
    const m = (a, b) => {
      const k = a < b ? a * 65536 + b : b * 65536 + a
      if (!mid.has(k)) {
        const p = [0, 1, 2].map(i => v[a][i] + v[b][i])
        const n = Math.hypot(...p)
        mid.set(k, v.push(p.map(q => q / n)) - 1)
      }
      return mid.get(k)
    }
    const next = []
    for (let i = 0; i < f.length; i += 3) {
      const [a, b, c] = [f[i], f[i + 1], f[i + 2]]
      const [x, y, z] = [m(a, b), m(b, c), m(c, a)]
      next.push(a, x, z, b, y, x, c, z, y, x, y, z)
    }
    f = next
  }
  return { v, f }
}
const SPHERES = []

/** Unit boulder (radius about 1). flat < 1 gives slabs, sharp adds more cutting planes. */
export function boulder(seed, { level = 2, flat = 0.72, cuts = 9, rough = 0.06 } = {}) {
  const s = (SPHERES[level] ??= icosphere(level))
  const rand = makeRng('rock' + seed)
  const planes = []
  for (let i = 0; i < cuts; i++) {
    const a = rand() * 6.283
    const y = rand() * 1.7 - 0.7
    const r = Math.sqrt(Math.max(0, 1 - Math.min(1, y * y)))
    planes.push([Math.cos(a) * r, y, Math.sin(a) * r, 0.62 + rand() * 0.3])
  }
  const ax = 0.85 + rand() * 0.4
  const az = 0.85 + rand() * 0.4
  const g = new Geo(s.v.length, s.f.length)
  for (const [x, y, z] of s.v) {
    let r = 1.05
    for (const [px, py, pz, h] of planes) {
      const d = x * px + y * py + z * pz
      if (d > 0.05) r = Math.min(r, h / d)
    }
    r *= 1 + (Math.sin(x * 7.1 + seed) * Math.sin(y * 6.3 + seed * 1.7) * Math.sin(z * 6.7)) * rough
    g.v(x * r * ax, y * r * flat, z * r * az, 0, 1, 0, 0, 0)
  }
  for (let i = 0; i < s.f.length; i += 3) g.tri(s.f[i], s.f[i + 1], s.f[i + 2])
  computeNormals(g)
  return g
}

/**
 * list: [{ x, y, z, size, turn, tilt, seed, flat, weights }]. Height y is the ground, the
 * stone sinks in by `sink` of its size. geo replaces the boulder by an own shape that stands
 * on y = 0.
 */
export function createRocks(ctx, land, material, list, { cell = 170, sink = 0.28, kinds = 7 } = {}) {
  const { THREE } = ctx
  const lib = new Map()
  const shape = (k, level, flat) => {
    const key = k + ':' + level + ':' + flat
    if (!lib.has(key)) lib.set(key, boulder(k * 13 + 5, { level, flat }))
    return lib.get(key)
  }
  const chunks = new Map()
  for (const r of list) {
    const key = Math.floor(r.x / cell) + ':' + Math.floor(r.z / cell)
    if (!chunks.has(key)) chunks.set(key, [])
    chunks.get(key).push(r)
  }
  const vis = [1, 1]
  let triangles = 0
  for (const rocks of chunks.values()) {
    const parts = rocks.map(r => [r, r.geo || shape((r.seed ?? 0) % kinds, r.size > 2.2 ? 2 : 1, r.flat ?? 0.72)])
    let nv = 0
    let ni = 0
    for (const [, g] of parts) {
      nv += g.nv
      ni += g.ni
    }
    const position = new Float32Array(nv * 3)
    const normal = new Int16Array(nv * 4)
    const weight = new Uint8Array(nv * 4)
    const light = new Uint8Array(nv * 4)
    const index = nv < 65536 ? new Uint16Array(ni) : new Uint32Array(ni)
    let o = 0
    let q = 0
    for (const [r, g] of parts) {
      const c = Math.cos(r.turn || 0)
      const s = Math.sin(r.turn || 0)
      const tilt = r.tilt || 0
      const ct = Math.cos(tilt)
      const st = Math.sin(tilt)
      land.light(r.x, r.z, vis)
      const w = r.weights || [0, 0, 1, 0]
      for (let i = 0; i < g.nv; i++) {
        const rot = (a, k) => {
          const x0 = a[k]
          const y0 = a[k + 1] * ct - a[k + 2] * st
          const z0 = a[k + 1] * st + a[k + 2] * ct
          return [x0 * c + z0 * s, y0, -x0 * s + z0 * c]
        }
        const p = rot(g.pos, i * 3)
        const n = rot(g.nor, i * 3)
        const v = o + i
        position[v * 3] = r.x + p[0] * r.size
        position[v * 3 + 1] = r.y + (p[1] + (r.geo ? 0 : (r.flat ?? 0.72) * (1 - 2 * sink))) * r.size
        position[v * 3 + 2] = r.z + p[2] * r.size
        normal[v * 4] = n[0] * 32767
        normal[v * 4 + 1] = n[1] * 32767
        normal[v * 4 + 2] = n[2] * 32767
        weight[v * 4] = sat(w[0]) * 255
        weight[v * 4 + 1] = sat(w[1]) * 255
        // plants settle on level tops
        weight[v * 4 + 2] = sat(w[2] - clamp((n[1] - 0.72) * 1.6, 0, 0.5) * (r.moss ?? 1)) * 255
        weight[v * 4 + 3] = sat(w[3]) * 255
        light[v * 4] = vis[0] * 255
        light[v * 4 + 1] = vis[1] * 255 * sat(0.55 + 0.5 * p[1])
      }
      for (let i = 0; i < g.ni; i++) index[q + i] = g.idx[i] + o
      o += g.nv
      q += g.ni
    }
    const g = ctx.own(new THREE.BufferGeometry())
    g.setAttribute('position', new THREE.BufferAttribute(position, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true))
    g.setAttribute('aW', new THREE.BufferAttribute(weight, 4, true))
    g.setAttribute('aVis', new THREE.BufferAttribute(light, 4, true))
    g.setIndex(new THREE.BufferAttribute(index, 1))
    g.computeBoundingSphere()
    const mesh = new THREE.Mesh(g, material)
    mesh.name = 'rocks'
    mesh.matrixAutoUpdate = false
    mesh.renderOrder = 14
    ctx.root.add(mesh)
    triangles += ni / 3
  }
  return triangles
}
