// Modelling helpers that cut functional details into a smooth body surface.
import { clamp, polygonDistance, sat, smooth } from '../core/math.js'
import { append, computeNormals, flip, Geo, inset, split, V, wall } from '../core/geo.js'

/** Rounds the corners of a polygon with quadratic arcs. */
export function roundPoly(poly, r, seg = 4) {
  const out = []
  const n = poly.length
  for (let i = 0; i < n; i++) {
    const a = poly[(i + n - 1) % n]
    const b = poly[i]
    const c = poly[(i + 1) % n]
    const rr = b[2] ?? r
    const la = Math.hypot(a[0] - b[0], a[1] - b[1])
    const lc = Math.hypot(c[0] - b[0], c[1] - b[1])
    const ka = Math.min(rr, la * 0.48) / (la || 1)
    const kc = Math.min(rr, lc * 0.48) / (lc || 1)
    const p = [b[0] + (a[0] - b[0]) * ka, b[1] + (a[1] - b[1]) * ka]
    const q = [b[0] + (c[0] - b[0]) * kc, b[1] + (c[1] - b[1]) * kc]
    for (let k = 0; k <= seg; k++) {
      const t = k / seg
      const s = 1 - t
      out.push([p[0] * s * s + b[0] * 2 * s * t + q[0] * t * t, p[1] * s * s + b[1] * 2 * s * t + q[1] * t * t])
    }
  }
  return out
}

/** Mirrors a half outline given from the centre line outwards into a closed polygon. */
export const symmetric = half => [...half, ...half.slice().reverse().filter(p => p[0] > 1e-6).map(p => [-p[0], p[1], p[2]])]

/** Projects 3D guide points onto the plane facing dir and returns a region function. */
export function obliqueRegion(points, dir, round = 0.02, slack = 0.12) {
  const w = V.norm(dir)
  const e1 = V.norm(V.cross([0, 1, 0], w))
  const e2 = V.cross(w, e1)
  const poly = roundPoly(points.map(p => [V.dot(p, e1), V.dot(p, e2), p[3]]), round)
  const depth = points.map(p => V.dot(p, w))
  const lo = Math.min(...depth) - slack
  const hi = Math.max(...depth) + slack
  const fn = (x, y, z, u, v, nx, ny, nz) => {
    const p = [x, y, z]
    const d = V.dot(p, w)
    if (d < lo || d > hi || nx * w[0] + ny * w[1] + nz * w[2] > -0.02) return 1
    return polygonDistance(poly, V.dot(p, e1), V.dot(p, e2))
  }
  fn.poly = poly
  fn.basis = { e1, e2, w }
  return fn
}
const VIEWS = {
  front: { a: 0, b: 1, ok: (x, y, z, nx, ny, nz) => z < -1 && nz < 0.15 },
  rear: { a: 0, b: 1, ok: (x, y, z, nx, ny, nz) => z > 1 && nz > -0.15 },
  side: { a: 2, b: 1, ok: (x, y, z, nx) => x > 0.4 && nx > 0.12 },
  top: { a: 0, b: 2, ok: (x, y, z, nx, ny) => ny > 0.25 }
}
// surface parts outside the view keep their side but never reach the outline itself
const away = d => (d < 0 ? Math.min(d, -0.04) : Math.max(d, 0.04))

/**
 * Region from an orthographic view: front/rear use (x, y), side (z, y), top (x, z).
 * With outline = true the region is used for a line along its border, otherwise everything
 * outside the view counts as outside.
 */
export function viewRegion(view, poly, round = 0.02, extra = null, outline = false) {
  const v = VIEWS[view]
  const shape = round > 0 ? roundPoly(poly, round) : poly
  const fn = (x, y, z, u, w, nx, ny, nz) => {
    const ok = v.ok(x, y, z, nx, ny, nz) && !(extra && !extra(x, y, z, nx, ny, nz))
    if (!ok && !outline) return 1
    const p = [x, y, z]
    const d = polygonDistance(shape, p[v.a], p[v.b])
    return ok ? d : away(d)
  }
  fn.poly = shape
  return fn
}

/** Nearest vertex of a surface: { p, n }. */
export function nearest(g, x, y, z) {
  let best = Infinity
  let k = 0
  for (let i = 0; i < g.nv * 3; i += 3) {
    const d = (g.pos[i] - x) ** 2 + (g.pos[i + 1] - y) ** 2 + (g.pos[i + 2] - z) ** 2
    if (d < best) {
      best = d
      k = i
    }
  }
  return { p: [g.pos[k], g.pos[k + 1], g.pos[k + 2]], n: [g.nor[k], g.nor[k + 1], g.nor[k + 2]], d: Math.sqrt(best) }
}

/** Splits a thin band around fn = 0 out of a surface. Returns { band, rest }. */
export function band(g, fn, half) {
  const a = split(g, (...q) => fn(...q) - half)
  if (!a.inside.ni) return { band: a.inside, rest: g }
  const b = split(a.inside, (...q) => -(fn(...q) + half))
  return { band: b.inside, rest: append(b.outside, a.outside) }
}

/** Signed distance to an open polyline in 2D; beyond the ends the result is 1. */
export function lineField(line, view) {
  const v = VIEWS[view]
  return (x, y, z, u, w, nx, ny, nz) => {
    const p = [x, y, z]
    const px = p[v.a]
    const py = p[v.b]
    let best = Infinity
    let sign = 1
    let end = false
    for (let i = 0; i < line.length - 1; i++) {
      const ax = line[i][0]
      const ay = line[i][1]
      const ex = line[i + 1][0] - ax
      const ey = line[i + 1][1] - ay
      const raw = ((px - ax) * ex + (py - ay) * ey) / (ex * ex + ey * ey || 1)
      const t = clamp(raw, 0, 1)
      const dx = px - ax - ex * t
      const dy = py - ay - ey * t
      const d = dx * dx + dy * dy
      if (d < best) {
        best = d
        sign = ex * dy - ey * dx < 0 ? -1 : 1
        end = (i === 0 && raw < 0) || (i === line.length - 2 && raw > 1)
      }
    }
    const d = sign * Math.sqrt(best)
    return end || !v.ok(x, y, z, nx, ny, nz) ? away(d) : d
  }
}

/**
 * Cuts a region out of the surface and closes it with walls and a recessed floor.
 * Returns { rest, lid, walls, floor }: lid is the original patch, floor the inset copy.
 */
export function recess(g, fn, depth, dir = null) {
  const { inside, outside } = split(g, fn)
  const move = dir ? p => V.mad(p, dir, depth) : (p, n) => V.mad(p, n, -depth)
  const walls = inside.ni ? wall(outside, outside.edges, move) : new Geo()
  const floor = inside.clone()
  for (let i = 0; i < floor.nv; i++) {
    const k = i * 3
    const q = move([floor.pos[k], floor.pos[k + 1], floor.pos[k + 2]], [floor.nor[k], floor.nor[k + 1], floor.nor[k + 2]])
    floor.pos.set(q, k)
  }
  return { rest: outside, lid: inside, walls, floor }
}

/** Keeps triangles whose centroid lies at x >= 0. */
export function rightHalf(g) {
  const out = new Geo(g.nv, g.ni)
  const map = new Int32Array(g.nv).fill(-1)
  const add = i => {
    if (map[i] >= 0) return map[i]
    const k = i * 3
    return (map[i] = out.v(Math.max(0, g.pos[k]), g.pos[k + 1], g.pos[k + 2], g.nor[k], g.nor[k + 1], g.nor[k + 2], g.uv[i * 2], g.uv[i * 2 + 1]))
  }
  for (let i = 0; i < g.ni; i += 3) {
    const [a, b, c] = [g.idx[i], g.idx[i + 1], g.idx[i + 2]]
    if (g.pos[a * 3] + g.pos[b * 3] + g.pos[c * 3] > 1e-4) out.tri(add(a), add(b), add(c))
  }
  return out
}

/** Ordered open boundary edges of a mesh, optionally filtered by midpoint. */
export function boundary(g, filter = null) {
  const seen = new Map()
  for (let i = 0; i < g.ni; i += 3) {
    for (let e = 0; e < 3; e++) {
      const a = g.idx[i + e]
      const b = g.idx[i + ((e + 1) % 3)]
      const key = a < b ? a * 1048576 + b : b * 1048576 + a
      if (seen.has(key)) seen.set(key, null)
      else seen.set(key, [a, b])
    }
  }
  const out = []
  for (const e of seen.values()) {
    if (!e) continue
    if (filter) {
      const p = [0, 1, 2].map(c => (g.pos[e[0] * 3 + c] + g.pos[e[1] * 3 + c]) / 2)
      if (!filter(p[0], p[1], p[2])) continue
    }
    out.push(e[0], e[1])
  }
  return out
}

/** Smoothly sculpts a surface; fn returns a displacement along x, y, z or null. */
export function sculpt(g, fn) {
  for (let i = 0; i < g.nv; i++) {
    const k = i * 3
    const d = fn(g.pos[k], g.pos[k + 1], g.pos[k + 2], g.nor[k], g.nor[k + 1], g.nor[k + 2])
    if (!d) continue
    g.pos[k] += d[0]
    g.pos[k + 1] += d[1]
    g.pos[k + 2] += d[2]
  }
  return computeNormals(g)
}
export { flip, inset, sat, smooth }
