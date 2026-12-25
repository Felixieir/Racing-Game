// Baked tree shadows: a top down map that continues the look of the dynamic shadow map into
// the distance and replaces it on small devices.
import { clamp, sat } from '../core/math.js'

/**
 * shape(kind, t) optionally gives the radius of a plant at height t, both relative to its height.
 * blocks: buildings and roofs [{ x, z, turn, w, d, y0, y1, k }], heights above the ground around
 * them, k = share of the light they take away.
 */
export function createShade(ctx, land, set, { size = 1024, strength = 0.62, width = 0.2, shape = null, blocks = [] } = {}) {
  const { THREE, u } = ctx
  const { near } = land
  const span = Math.max((near.nx - 1) * near.step, (near.nz - 1) * near.step)
  const k = size / span
  const map = new Float32Array(size * size).fill(1)
  const sun = u.uAxSun.value
  const flat = Math.hypot(sun.x, sun.z) || 1e-3
  const dx = -sun.x / flat
  const dz = -sun.z / flat
  const stretch = Math.min(flat / Math.max(sun.y, 0.05), 5)
  for (let i = 0; i < set.count; i++) {
    const h = set.a[i * 4 + 3]
    const x0 = (set.a[i * 4] - near.x0) * k
    const z0 = (set.a[i * 4 + 2] - near.z0) * k
    const l = Math.min(h * stretch, 62) * k
    const w = h * width * k
    const n = Math.max(1, Math.ceil(l * 0.8))
    for (let q = 0; q <= n; q++) {
      const t = q / n
      const r = (shape ? h * k * shape(set.kind[i], t) : w * (1 - t * 0.8)) + 0.45
      const cx = x0 + dx * l * t
      const cz = z0 + dz * l * t
      const a = strength * (1 - t * 0.35) * Math.min(1, 1.6 / (n * 0.35 + 1))
      const ax = Math.max(0, Math.floor(cx - r))
      const bx = Math.min(size - 1, Math.ceil(cx + r))
      const az = Math.max(0, Math.floor(cz - r))
      const bz = Math.min(size - 1, Math.ceil(cz + r))
      for (let z = az; z <= bz; z++) {
        for (let x = ax; x <= bx; x++) {
          const d = Math.hypot(x + 0.5 - cx, z + 0.5 - cz)
          const c = sat(r + 0.5 - d)
          if (c > 0) map[z * size + x] *= 1 - a * c
        }
      }
    }
  }
  for (const b of blocks) {
    // a box throws the convex hull of its footprint, moved by the shadow of both heights
    const c = Math.cos(b.turn || 0)
    const s = Math.sin(b.turn || 0)
    const pts = []
    for (const y of [b.y0 || 0, b.y1]) {
      const l = Math.min(y * (flat / Math.max(sun.y, 0.05)), 130)
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const p = (u * b.w) / 2
        const q = (v * b.d) / 2
        pts.push([(b.x + p * c + q * s + dx * l - near.x0) * k, (b.z - p * s + q * c + dz * l - near.z0) * k])
      }
    }
    fillHull(map, size, pts, 1 - (b.k ?? 0.8))
  }
  const data = new Uint8Array(size * size)
  for (let i = 0; i < data.length; i++) data[i] = clamp(map[i], 0.24, 1) * 255
  u.uAxCanopy.value = ctx.texture(data, size, size, { format: THREE.RedFormat, clamp: true })
  u.uAxCanopyP.value.set(near.x0, near.z0, 1 / span, 1)
  return (x, z) => {
    const i = Math.floor((x - near.x0) * k)
    const j = Math.floor((z - near.z0) * k)
    return i < 0 || j < 0 || i >= size || j >= size ? 1 : data[j * size + i] / 255
  }
}

/** Darkens the convex hull of some points, soft by about one texel. */
function fillHull(map, size, pts, keep) {
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const half = list => {
    const out = []
    for (const p of list) {
      while (out.length > 1 && cross(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop()
      out.push(p)
    }
    out.pop()
    return out
  }
  const hull = [...half(pts), ...half([...pts].reverse())]
  if (hull.length < 3) return
  let x0 = Infinity
  let x1 = -Infinity
  let z0 = Infinity
  let z1 = -Infinity
  for (const [x, z] of hull) {
    x0 = Math.min(x0, x)
    x1 = Math.max(x1, x)
    z0 = Math.min(z0, z)
    z1 = Math.max(z1, z)
  }
  const edges = hull.map((a, i) => {
    const b = hull[(i + 1) % hull.length]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    return [a[0], a[1], -(b[1] - a[1]) / l, (b[0] - a[0]) / l]
  })
  for (let z = Math.max(0, Math.floor(z0 - 1)); z <= Math.min(size - 1, z1 + 1); z++) {
    for (let x = Math.max(0, Math.floor(x0 - 1)); x <= Math.min(size - 1, x1 + 1); x++) {
      let d = 1
      for (const e of edges) d = Math.min(d, (x + 0.5 - e[0]) * e[2] + (z + 0.5 - e[1]) * e[3] + 0.5)
      if (d > 0) map[z * size + x] *= 1 - (1 - keep) * d
    }
  }
}

/**
 * Is the way to the sun free? Slab test against the same boxes, `base` is the height they stand on.
 * Returns (x, y, z) => 0 | 1.
 */
export function sunTest(blocks, d) {
  const flat = Math.hypot(d[0], d[2]) || 1e-3
  const list = blocks.map(b => ({ ...b, r: Math.hypot(b.w, b.d) / 2, c: Math.cos(b.turn), s: Math.sin(b.turn) }))
  return (x, y, z) => {
    for (const b of list) {
      const dx = b.x - x
      const dz = b.z - z
      // distance of the box from the ray as seen from above
      const side = Math.abs(dx * d[2] - dz * d[0]) / flat
      const along = (dx * d[0] + dz * d[2]) / flat
      if (side > b.r || along < -b.r) continue
      const u = -(dx * b.c - dz * b.s)
      const v = -(dx * b.s + dz * b.c)
      const du = d[0] * b.c - d[2] * b.s
      const dv = d[0] * b.s + d[2] * b.c
      let t0 = 0.25
      let t1 = 400
      for (const [o, q, lo, hi] of [[u, du, -b.w / 2, b.w / 2], [v, dv, -b.d / 2, b.d / 2], [y - b.base, d[1], b.y0, b.y1]]) {
        if (Math.abs(q) < 1e-6) {
          if (o < lo || o > hi) t1 = -1
          continue
        }
        const a = (lo - o) / q
        const e = (hi - o) / q
        t0 = Math.max(t0, Math.min(a, e))
        t1 = Math.min(t1, Math.max(a, e))
      }
      if (t1 > t0) return 0
    }
    return 1
  }
}
