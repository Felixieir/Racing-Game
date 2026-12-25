// Parts of the super cars: triangular lens tiles, lattice grilles, faceted covers, rim faces.
// Pure geometry in vehicle space (front -z, right +x, up +y), see parts.js.
import { clamp, lerp, TAU } from '../core/math.js'
import { append, Geo, M, V } from '../core/geo.js'

/** Flat face through points in order, turned towards `out`. */
function face(g, pts, out) {
  let n = V.norm(V.cross(V.sub(pts[1], pts[0]), V.sub(pts[2], pts[0])))
  if (V.dot(n, out) < 0) {
    pts = pts.slice().reverse()
    n = V.mul(n, -1)
  }
  const at = pts.map(p => g.v(...p, ...n, p[0] + p[2], p[1]))
  for (let i = 2; i < at.length; i++) g.tri(at[0], at[i - 1], at[i])
}

/** Inward directions of the views and the 3D point that belongs to their coordinates. */
export const VIEW = {
  front: { dir: [0, 0, 1], at: (a, b) => [a, b, -3] },
  rear: { dir: [0, 0, -1], at: (a, b) => [a, b, 3] },
  side: { dir: [-1, 0, 0], at: (a, b) => [2, b, a] },
  top: { dir: [0, -1, 0], at: (a, b) => [a, 3, b] }
}

/**
 * Shoots points along `dir` onto a surface: p => { p, n } of the first hit. near: list of points
 * whose surroundings are searched. Points that miss land on the closest vertex.
 */
export function cast(surf, dir, near, reach = 0.09) {
  const d = V.norm(dir)
  const e = V.norm(V.cross(Math.abs(d[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], d))
  const f = V.cross(d, e)
  const flat = p => [V.dot(p, e), V.dot(p, f), V.dot(p, d)]
  const q = near.map(flat)
  const [a0, a1] = [Math.min(...q.map(p => p[0])) - reach, Math.max(...q.map(p => p[0])) + reach]
  const [b0, b1] = [Math.min(...q.map(p => p[1])) - reach, Math.max(...q.map(p => p[1])) + reach]
  const at = (list, k) => [list[k], list[k + 1], list[k + 2]]
  const tris = []
  for (let i = 0; i < surf.ni; i += 3) {
    const k = [surf.idx[i] * 3, surf.idx[i + 1] * 3, surf.idx[i + 2] * 3]
    const P = k.map(c => flat(at(surf.pos, c)))
    if (P.every(p => p[0] < a0) || P.every(p => p[0] > a1) || P.every(p => p[1] < b0) || P.every(p => p[1] > b1)) continue
    const N = k.map(c => at(surf.nor, c))
    if (V.dot(V.add(V.add(N[0], N[1]), N[2]), d) > -0.03) continue
    const area = (P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[1][1] - P[0][1]) * (P[2][0] - P[0][0])
    if (Math.abs(area) > 1e-10) tris.push({ P, N, area })
  }
  return p => {
    const [x, y] = flat(p)
    let best = null
    let miss = null
    for (const { P, N, area } of tris) {
      const u = ((P[1][0] - x) * (P[2][1] - y) - (P[1][1] - y) * (P[2][0] - x)) / area
      const v = ((P[2][0] - x) * (P[0][1] - y) - (P[2][1] - y) * (P[0][0] - x)) / area
      const w = 1 - u - v
      if (u < -1e-5 || v < -1e-5 || w < -1e-5) {
        const off = Math.hypot(P[0][0] - x, P[0][1] - y)
        if (!miss || off < miss.off) miss = { off, z: P[0][2], n: N[0] }
        continue
      }
      const z = P[0][2] * u + P[1][2] * v + P[2][2] * w
      if (!best || z < best.z) best = { z, n: V.norm(V.add(V.add(V.mul(N[0], u), V.mul(N[1], v)), V.mul(N[2], w))) }
    }
    const hit = best || miss || { z: 0, n: V.mul(d, -1) }
    return { p: V.add(V.add(V.mul(e, x), V.mul(f, y)), V.mul(d, hit.z)), n: hit.n }
  }
}

/** Triangles of a strip between two lines with the same number of points: up, down, up ... */
export const strip = (low, high) => {
  const out = []
  for (let i = 0; i < low.length; i++) {
    if (high[i] && low[i + 1]) out.push([low[i], low[i + 1], high[i]])
    if (high[i + 1] && low[i + 1]) out.push([low[i + 1], high[i + 1], high[i]])
  }
  return out
}

/**
 * Lens tile over a triangle. gap: distance of all edges to the triangle, sink: depth of its face
 * below the body, peak: height of the middle, so that every tile shows three facets.
 */
export function tile(hit, tri, { gap = 0.004, sink = 0.008, thick = 0.01, peak = 0.004 } = {}, lod = 0) {
  const g = new Geo()
  const q = tri.map(hit)
  const n = V.norm(q.reduce((s, e) => V.add(s, e.n), [0, 0, 0]))
  const [a, b, c] = q.map(e => e.p)
  const l = [V.len(V.sub(b, c)), V.len(V.sub(c, a)), V.len(V.sub(a, b))]
  const round = l[0] + l[1] + l[2]
  const mid = V.mul(V.add(V.add(V.mul(a, l[0]), V.mul(b, l[1])), V.mul(c, l[2])), 1 / round)
  const k = 1 - (gap * round) / V.len(V.cross(V.sub(b, a), V.sub(c, a)))
  if (k < 0.12) return g
  const top = [a, b, c].map(p => V.mad(V.mix(mid, p, k), n, -sink))
  if (lod) {
    face(g, top, n)
    return g
  }
  const tip = V.mad(mid, n, peak - sink)
  for (let i = 0; i < 3; i++) {
    const [p, r] = [top[i], top[(i + 1) % 3]]
    face(g, [p, r, tip], n)
    face(g, [p, r, V.mad(r, n, -thick), V.mad(p, n, -thick)], V.sub(V.mix(p, r, 0.5), mid))
  }
  return g
}

/**
 * Grille of equilateral triangles inside an outline of a view. cell: length of a side, size: width
 * of the bars, sink: distance to the body, depth: of the bars, turn and origin of the pattern, holes: round gaps [x, y, r],
 * fold: 3 = triangles, 2 = squares, e.g. for a window net.
 */
export function lattice(surf, view, poly, { cell = 0.08, size = 0.006, sink = 0.02, depth = 0.014, turn = 0, origin = [0, 0], holes = [], fold = 3 } = {}, lod = 0) {
  const g = new Geo()
  const { dir, at } = VIEW[view]
  const hit = cast(surf, dir, poly.map(p => at(...p)))
  const out = V.mul(dir, -1)
  const step = fold === 3 ? (cell * Math.sqrt(3)) / 2 : cell
  for (let f = 0; f < fold; f++) {
    const t = turn + (f * Math.PI) / fold
    const [u, w] = [[Math.cos(t), Math.sin(t)], [-Math.sin(t), Math.cos(t)]]
    const off = p => (p[0] - origin[0]) * w[0] + (p[1] - origin[1]) * w[1]
    const all = poly.map(off)
    for (let k = Math.ceil(Math.min(...all) / step); k * step < Math.max(...all); k++) {
      const c = k * step
      const cuts = []
      for (let i = 0; i < poly.length; i++) {
        const [p, q] = [poly[i], poly[(i + 1) % poly.length]]
        const [a, b] = [off(p) - c, off(q) - c]
        if (a < 0 === b < 0) continue
        const s = a / (a - b)
        cuts.push((lerp(p[0], q[0], s) - origin[0]) * u[0] + (lerp(p[1], q[1], s) - origin[1]) * u[1])
      }
      for (const [x, y, r] of holes) {
        const h = r * r - (off([x, y]) - c) ** 2
        const m = (x - origin[0]) * u[0] + (y - origin[1]) * u[1]
        // the opening splits the bar, both new ends lie on its edge
        if (h > 0 && cuts.length > 1 && m > Math.min(...cuts) && m < Math.max(...cuts)) cuts.push(m - Math.sqrt(h), m + Math.sqrt(h))
      }
      cuts.sort((a, b) => a - b)
      for (let i = 0; i + 1 < cuts.length; i += 2) {
        const [s0, s1] = [cuts[i], cuts[i + 1]]
        if (s1 - s0 < size) continue
        const n = Math.max(1, Math.ceil((s1 - s0) / (lod ? 0.25 : 0.12)))
        const line = Array.from({ length: n + 1 }, (_, j) => [-1, 1].map(o => {
          const s = lerp(s0, s1, j / n)
          const p = [0, 1].map(q => origin[q] + u[q] * s + w[q] * (c + (o * size) / 2))
          return V.mad(hit(at(...p)).p, dir, sink)
        }))
        for (let j = 0; j < n; j++) {
          const [a, b] = [line[j], line[j + 1]]
          face(g, [a[0], a[1], b[1], b[0]], out)
          if (lod) continue
          const side = V.norm(V.sub(a[1], a[0]))
          for (const o of [0, 1]) face(g, [a[o], b[o], V.mad(b[o], dir, depth), V.mad(a[o], dir, depth)], o ? side : V.mul(side, -1))
        }
      }
    }
  }
  return g
}

/** Slim bar between two points that faces n, w: width, h: height above the line. */
export function bar(p, q, n, { w = 0.02, h = 0.008, foot = 0.006 } = {}, lod = 0) {
  const g = new Geo()
  const s = V.norm(V.cross(V.sub(q, p), n))
  const at = (o, side, up) => V.mad(V.mad(o, s, side * w * 0.5), n, up)
  if (lod) {
    face(g, [at(p, -1, h * 0.6), at(p, 1, h * 0.6), at(q, 1, h * 0.6), at(q, -1, h * 0.6)], n)
    return g
  }
  face(g, [at(p, -0.55, h), at(p, 0.55, h), at(q, 0.55, h), at(q, -0.55, h)], n)
  for (const o of [-1, 1]) face(g, [at(p, o * 0.55, h), at(q, o * 0.55, h), at(q, o, -foot), at(p, o, -foot)], V.mad(n, s, o))
  return g
}

/**
 * Faceted cover from named points of the right half. faces: 'a b c' with optional kind behind a
 * colon; a name with a minus is the mirrored point. Returns flat panes per kind and the edges
 * between them as { p, q, n, kinds }.
 */
export function facets(points, faces, inner) {
  const at = name => (name[0] === '-' ? [-points[name.slice(1)][0], ...points[name.slice(1)].slice(1)] : points[name])
  const flip = name => (name[0] === '-' ? name.slice(1) : points[name][0] < 1e-6 ? name : '-' + name)
  const panes = {}
  const edges = new Map()
  const add = (names, kind) => {
    const p = names.map(at)
    const mid = V.mul(p.reduce((s, q) => V.add(s, q), [0, 0, 0]), 1 / p.length)
    let n = V.norm(V.cross(V.sub(p[1], p[0]), V.sub(p[2], p[0])))
    if (V.dot(n, V.sub(mid, inner)) < 0) n = V.mul(n, -1)
    face((panes[kind] ||= new Geo()), p, n)
    names.forEach((a, i) => {
      const b = names[(i + 1) % names.length]
      const key = [a, b].sort().join()
      const e = edges.get(key) || { p: at(a), q: at(b), n: [0, 0, 0], kinds: [] }
      e.n = V.add(e.n, n)
      e.kinds.push(kind)
      edges.set(key, e)
    })
  }
  for (const f of faces) {
    const [names, kind = 'pane'] = f.split(':')
    const list = names.trim().split(' ')
    add(list, kind)
    const other = list.map(flip)
    if (other.slice().sort().join() !== list.slice().sort().join()) add(other, kind)
  }
  return { panes, edges: [...edges.values()].map(e => ({ ...e, n: V.norm(e.n) })) }
}

/**
 * Dive plane along the corner of the front bumper. from, to: [z, y] of its ends in the side view,
 * out: largest width, lip: height of the turned up outer edge.
 */
export function canard(surf, { from, to, out = 0.08, lip = 0.022, thick = 0.006 }, lod = 0) {
  const g = new Geo()
  const at = t => VIEW.side.at(lerp(from[0], to[0], t), lerp(from[1], to[1], t))
  const hit = cast(surf, VIEW.side.dir, [at(0), at(1)])
  const n = lod ? 3 : 8
  const rows = Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n
    const { p, n: q } = hit(at(t))
    const o = V.norm([q[0], 0, q[2]])
    const w = out * Math.sin(Math.PI * Math.min(1, 0.06 + t * 0.62) * 0.8) ** 0.8
    const a = V.mad(p, o, -0.012)
    const b = V.mad(p, o, w)
    const c = V.add(V.mad(b, o, lip * 0.25), [0, lip * Math.min(1, t * 2.5), 0])
    return [a, b, c].flatMap(e => [e, V.add(e, [0, -thick, 0])])
  })
  for (let i = 0; i < n; i++) {
    const [p, q] = [rows[i], rows[i + 1]]
    for (const [a, b, up] of [[0, 2, 1], [2, 4, 1], [1, 3, -1], [3, 5, -1]]) face(g, [p[a], q[a], q[b], p[b]], [a > 1 ? -up * 0.4 : 0, up, 0])
    face(g, [p[4], q[4], q[5], p[5]], [1, 0, -0.3])
  }
  for (const [r, z] of [[rows[0], -1], [rows[n], 1]]) face(g, [r[0], r[2], r[4], r[5], r[3], r[1]], [0, 0, z])
  return g
}

/** Rim faces, kit: { around, coarse() }; same signature as RIMS in wheels.js. */
export const superRims = ({ around, coarse }) => ({
  // triangulated frame whose outer cells are filled like a mosaic
  tessera: (R, f, hub) => {
    const n = 5
    const node = (r, a) => {
      const rr = r * R
      return [lerp(hub, f - 0.004, Math.pow(clamp((rr - 0.05) / (R * 0.93 - 0.05), 0, 1), 0.6)), Math.cos(a) * rr, Math.sin(a) * rr]
    }
    const w = TAU / n
    const [a, b, c, d, e] = [node(0.2, 0), node(0.6, 0), node(0.98, -w / 4), node(0.98, w / 4), node(0.2, w)]
    const b2 = node(0.6, w)
    const c2 = node(0.98, w * 0.75)
    const m = node(0.5, w / 2)
    const k = coarse() ? 1 : 0
    const frame = new Geo()
    const X = [1, 0, 0]
    for (const [p, q, s] of [[a, b, 0.036], [b, c, 0.024], [b, d, 0.024], [b, m, 0.02], [m, b2, 0.02], [m, d, 0.018], [m, c2, 0.018], [m, V.mix(a, e, 0.5), 0.018]]) append(frame, bar(p, q, X, { w: s, h: 0, foot: 0.024 }, k))
    const fill = new Geo()
    const pane = (...p) => {
      const mid = V.mul(p.reduce((s, q) => V.add(s, q), [0, 0, 0]), 1 / 3)
      const tip = V.add(mid, [-0.02, 0, 0])
      const set = p.map(q => V.add(V.mix(mid, q, 0.86), [-0.008, 0, 0]))
      for (let i = 0; i < 3; i++) face(fill, [set[i], set[(i + 1) % 3], tip], X)
    }
    pane(b, c, d)
    pane(m, d, c2)
    return [[around(frame, n), 'main'], [around(fill, n), 'accent']]
  },
  // ten blades in pairs that lean into the direction of travel, every pair with a bright edge
  ten: (R, f, hub) => {
    const at = (r, a, sink = 0) => [lerp(hub, f - 0.004, Math.pow(clamp((r - 0.05) / (R * 0.97 - 0.05), 0, 1), 0.5)) - sink, Math.cos(a) * r, Math.sin(a) * r]
    const [main, edge] = [new Geo(), new Geo()]
    const X = [1, 0, 0]
    const k = coarse() ? 1 : 0
    for (const [a0, a1, w] of [[-0.1, 0.02, 0.026], [0.22, 0.42, 0.026]]) {
      const [p, m, q] = [at(0.055, a0), at(R * 0.5, lerp(a0, a1, 0.42)), at(R * 0.97, a1)]
      append(main, bar(p, m, X, { w: w * 1.2, h: 0, foot: 0.03 }, k))
      append(main, bar(m, q, X, { w, h: 0, foot: 0.026 }, k))
      if (!k) append(edge, bar(at(R * 0.42, lerp(a0, a1, 0.34), -0.001), at(R * 0.95, a1, -0.001), X, { w: 0.006, h: 0.0015, foot: 0 }, 0))
    }
    return [[around(main, 5), 'main'], [around(edge, 5), 'accent']]
  },
  // nine slim forks for the race track
  fork: (R, f, hub) => {
    const at = (r, a) => [lerp(hub, f - 0.004, Math.pow(clamp((r - 0.05) / (R * 0.97 - 0.05), 0, 1), 0.65)), Math.cos(a) * r, Math.sin(a) * r]
    const g = new Geo()
    const k = coarse() ? 1 : 0
    const [p, m] = [at(0.055, 0), at(R * 0.56, 0)]
    append(g, bar(p, m, [1, 0, 0], { w: 0.02, h: 0, foot: 0.03 }, k))
    for (const s of [-1, 1]) append(g, bar(m, at(R * 0.975, s * 0.2), [1, 0, 0], { w: 0.0155, h: 0, foot: 0.026 }, k))
    return [[around(g, 9), 'main']]
  }
})
export { face, M }
