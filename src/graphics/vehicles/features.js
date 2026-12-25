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

/** Cheap lower bound of the distance to an outline, lets refine() skip remote vertices. */
const boxReach = poly => {
  const lo = [0, 1].map(k => Math.min(...poly.map(p => p[k])))
  const hi = [0, 1].map(k => Math.max(...poly.map(p => p[k])))
  return (a, b) => Math.max(lo[0] - a, a - hi[0], lo[1] - b, b - hi[1])
}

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
  const reach = boxReach(poly)
  fn.reach = (x, y, z) => reach(x * e1[0] + y * e1[1] + z * e1[2], x * e2[0] + y * e2[1] + z * e2[2])
  return fn
}
/**
 * Round lamp outline seen along dir: disc = { at, r, ry, n: 2 round .. 4 squarish, turn,
 * lid: [height, tilt] cuts the top off like an eyelid }. arc() returns guide points in
 * degrees, 0 = outwards, 90 = up.
 */
export function discRegion({ at, r, ry = r, n = 2, turn = 0, lid = null, hole = 0 }, dir, slack = 0.13) {
  const w = V.norm(dir)
  let e1 = V.norm(V.cross([0, 1, 0], w))
  const up = V.cross(w, e1)
  if (e1[0] < 0) e1 = V.mul(e1, -1)
  const x1 = V.add(V.mul(e1, Math.cos(turn)), V.mul(up, Math.sin(turn)))
  const y1 = V.add(V.mul(up, Math.cos(turn)), V.mul(e1, -Math.sin(turn)))
  const top = lid ? [Math.sin(lid[1] || 0), Math.cos(lid[1] || 0), lid[0]] : null
  const fn = (x, y, z, u, v, nx, ny, nz) => {
    const p = [x - at[0], y - at[1], z - at[2]]
    if (Math.abs(V.dot(p, w)) > slack || nx * w[0] + ny * w[1] + nz * w[2] > -0.02) return 1
    const a = V.dot(p, x1)
    const b = V.dot(p, y1)
    const k = n === 2 ? Math.hypot(a / r, b / ry) : (Math.abs(a / r) ** n + Math.abs(b / ry) ** n) ** (1 / n)
    let d = k > 1e-4 ? Math.hypot(a, b) * (1 - 1 / k) : -Math.min(r, ry)
    // `hole`: share of the radius that stays bodywork, leaves a ring
    if (hole) d = Math.max(d, k > 1e-4 ? Math.hypot(a, b) * (hole / k - 1) : hole * Math.min(r, ry))
    return top ? Math.max(d, a * top[0] + b * top[1] - top[2]) : d
  }
  fn.reach = (x, y, z) => {
    const p = [x - at[0], y - at[1], z - at[2]]
    return Math.hypot(V.dot(p, x1), V.dot(p, y1)) - Math.max(r, ry)
  }
  fn.local = (a, b) => V.add(at, V.add(V.mul(x1, a), V.mul(y1, b)))
  // smooth depth of the lens below `at`: c0 + c1 a + c2 b + c3 (a² + b²) fitted to the patch,
  // so that rings stay plane curves however coarse or bulged the patch is
  fn.fit = lid => {
    const m = [0, 1, 2, 3].map(() => [0, 0, 0, 0, 0])
    const row = [1, 0, 0, 0]
    for (let i = 0; i < lid.nv; i++) {
      const p = V.sub([lid.pos[i * 3], lid.pos[i * 3 + 1], lid.pos[i * 3 + 2]], at)
      row[1] = V.dot(p, x1)
      row[2] = V.dot(p, y1)
      row[3] = row[1] ** 2 + row[2] ** 2
      const h = V.dot(p, w)
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) m[r][c] += row[r] * row[c]
        m[r][4] += row[r] * h
      }
    }
    for (let k = 0; k < 4; k++) {
      m[k][k] += 1e-9
      for (let r = 0; r < 4; r++) {
        if (r === k) continue
        const f = m[r][k] / m[k][k]
        for (let c = k; c < 5; c++) m[r][c] -= f * m[k][c]
      }
    }
    const [c0, c1, c2, c3] = m.map((r, i) => r[4] / r[i])
    return (q, depth) => {
      const p = V.sub(q, at)
      const [a, b] = [V.dot(p, x1), V.dot(p, y1)]
      return V.mad(fn.local(a, b), w, c0 + c1 * a + c2 * b + c3 * (a * a + b * b) + depth)
    }
  }
  fn.arc = (share, from = 0, to = 360, step = 15) => {
    const count = Math.max(3, Math.round(Math.abs(to - from) / step))
    const full = Math.abs(to - from) >= 360
    return Array.from({ length: full ? count : count + 1 }, (_, i) => {
      const t = ((from + ((to - from) * i) / count) * Math.PI) / 180
      const [c, s] = [Math.cos(t), Math.sin(t)]
      const a = Math.sign(c) * Math.abs(c) ** (2 / n) * r * share
      let b = Math.sign(s) * Math.abs(s) ** (2 / n) * ry * share
      if (top) b = Math.min(b, (top[2] - a * top[0]) / top[1] - Math.min(r, ry) * (1 - share))
      return fn.local(a, b)
    })
  }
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
  const reach = boxReach(shape)
  fn.reach = (x, y, z) => reach(v.a ? (v.a === 1 ? y : z) : x, v.b === 1 ? y : z)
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

/**
 * Subdivides triangles in place where a cut along the zero set of the distance field fn
 * would leave the outline by more than `tol`; straight stretches keep their large faces.
 */
export function refine(g, fn, tol, min = tol * 14) {
  let f = new Float32Array(g.nv * 2)
  const eval1 = i => {
    const k = i * 3
    return fn(g.pos[k], g.pos[k + 1], g.pos[k + 2], g.uv[i * 2], g.uv[i * 2 + 1], g.nor[k], g.nor[k + 1], g.nor[k + 2])
  }
  const { reach, thin } = fn
  // `fn.thin`: width of a narrow shape, faces that it crosses divide down to that size
  if (thin) min = Math.min(min, thin)
  for (let i = 0; i < g.nv; i++) {
    const far = reach ? reach(g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2]) : 0
    f[i] = far > 0.2 ? far : eval1(i)
  }
  const { max, abs, min: least } = Math
  const len2 = (a, b) => (g.pos[a * 3] - g.pos[b * 3]) ** 2 + (g.pos[a * 3 + 1] - g.pos[b * 3 + 1]) ** 2 + (g.pos[a * 3 + 2] - g.pos[b * 3 + 2]) ** 2
  // field at a barycentric point of a triangle
  const probe = (a, b, c, u, v, w) => {
    const { pos, nor, uv } = g
    const q = k => pos[a * 3 + k] * u + pos[b * 3 + k] * v + pos[c * 3 + k] * w
    const n = k => nor[a * 3 + k] * u + nor[b * 3 + k] * v + nor[c * 3 + k] * w
    const t = k => uv[a * 2 + k] * u + uv[b * 2 + k] * v + uv[c * 2 + k] * w
    return fn(q(0), q(1), q(2), t(0), t(1), n(0), n(1), n(2))
  }
  let list = []
  for (let i = 0; i < g.ni; i += 3) {
    const [a, b, c] = [g.idx[i], g.idx[i + 1], g.idx[i + 2]]
    const near = least(abs(f[a]), abs(f[b]), abs(f[c]))
    // wide enough for the neighbours of every face that may divide, otherwise cracks open along shared edges
    if (near * near < 9 * max(len2(a, b), len2(b, c), len2(c, a))) list.push(i)
  }
  const cuts = new Map()
  const key = (a, b) => (a < b ? a * 1048576 + b : b * 1048576 + a)
  for (let pass = 0; pass < 9; pass++) {
    cuts.clear()
    for (const i of list) {
      const [a, b, c] = [g.idx[i], g.idx[i + 1], g.idx[i + 2]]
      const e = [len2(a, b), len2(b, c), len2(c, a)]
      const long = max(e[0], e[1], e[2])
      if (long < min * min) continue
      const [fa, fb, fc] = [f[a], f[b], f[c]]
      const near = least(abs(fa), abs(fb), abs(fc))
      if (near * near > long * 0.36) continue
      const [sa, sb, sc] = [fa < 0, fb < 0, fc < 0]
      let off
      // `fn.grain`: size of the smallest detail, larger faces near the outline always divide
      if (fn.grain && long > fn.grain * fn.grain && near * near < long * 0.3) off = 1
      else if (sa === sb && sb === sc) {
        // outline dips into the face without reaching a corner
        off = probe(a, b, c, 1 / 3, 1 / 3, 1 / 3) < 0 !== sa || probe(a, b, c, 0.5, 0.5, 0) < 0 !== sa || probe(a, b, c, 0, 0.5, 0.5) < 0 !== sa || probe(a, b, c, 0.5, 0, 0.5) < 0 !== sa ? 1 : 0
        if (thin && !off && !sa) {
          const [p, q, r] = [fa / (fa + fb), fb / (fb + fc), fc / (fc + fa)]
          if (probe(a, b, c, 1 - p, p, 0) < 0 || probe(a, b, c, 0, 1 - q, q) < 0 || probe(a, b, c, r, 0, 1 - r) < 0) off = 1
        }
      } else {
        // centre of the straight cut compared with the true outline
        const ab = sa !== sb ? fa / (fa - fb) : -1
        const bc = sb !== sc ? fb / (fb - fc) : -1
        const ca = sc !== sa ? fc / (fc - fa) : -1
        const w = [0, 0, 0]
        if (ab >= 0) {
          w[0] += 1 - ab
          w[1] += ab
        }
        if (bc >= 0) {
          w[1] += 1 - bc
          w[2] += bc
        }
        if (ca >= 0) {
          w[2] += 1 - ca
          w[0] += ca
        }
        off = abs(probe(a, b, c, w[0] / 2, w[1] / 2, w[2] / 2))
      }
      if (off < tol) continue
      const share = off > tol * 5 ? 0.3 : 0.99
      if (e[0] >= long * share) cuts.set(key(a, b), -1)
      if (e[1] >= long * share) cuts.set(key(b, c), -1)
      if (e[2] >= long * share) cuts.set(key(c, a), -1)
    }
    if (!cuts.size) break
    const mid = (a, b) => {
      const id = key(a, b)
      const hit = cuts.get(id)
      if (hit === undefined) return -1
      if (hit >= 0) return hit
      const { pos, nor, uv } = g
      const p = a * 3
      const q = b * 3
      const n = V.norm([nor[p] + nor[q], nor[p + 1] + nor[q + 1], nor[p + 2] + nor[q + 2]])
      // curved midpoint from both end normals
      const lift = ((pos[q] - pos[p]) * (nor[q] - nor[p]) + (pos[q + 1] - pos[p + 1]) * (nor[q + 1] - nor[p + 1]) + (pos[q + 2] - pos[p + 2]) * (nor[q + 2] - nor[p + 2])) / 8
      const x = pos[p] < 1e-6 && pos[q] < 1e-6 ? 0 : (pos[p] + pos[q]) / 2 + n[0] * lift
      const i = g.v(x, (pos[p + 1] + pos[q + 1]) / 2 + n[1] * lift, (pos[p + 2] + pos[q + 2]) / 2 + n[2] * lift, n[0], n[1], n[2], (uv[a * 2] + uv[b * 2]) / 2, (uv[a * 2 + 1] + uv[b * 2 + 1]) / 2)
      if (i >= f.length) {
        const next = new Float32Array(f.length * 2 + 64)
        next.set(f)
        f = next
      }
      f[i] = eval1(i)
      cuts.set(id, i)
      return i
    }
    const next = []
    for (const i of list) {
      let [a, b, c] = [g.idx[i], g.idx[i + 1], g.idx[i + 2]]
      let m = [mid(a, b), mid(b, c), mid(c, a)]
      const n = (m[0] >= 0) + (m[1] >= 0) + (m[2] >= 0)
      next.push(i)
      if (!n) continue
      // rotate: one cut lies on edge ab, two cuts lie on ab and bc
      while (n === 1 ? m[0] < 0 : n === 2 && m[2] >= 0) {
        ;[a, b, c] = [b, c, a]
        m = [m[1], m[2], m[0]]
      }
      const tris = n === 1 ? [a, m[0], c, m[0], b, c] : n === 3 ? [a, m[0], m[2], b, m[1], m[0], c, m[2], m[1], m[0], m[1], m[2]] : len2(a, m[1]) < len2(m[0], c) ? [m[0], b, m[1], a, m[0], m[1], a, m[1], c] : [m[0], b, m[1], a, m[0], c, m[0], m[1], c]
      for (let k = 0; k < 3; k++) g.idx[i + k] = tris[k]
      for (let k = 3; k < tris.length; k += 3) {
        next.push(g.ni)
        g.tri(tris[k], tris[k + 1], tris[k + 2])
      }
    }
    list = next
  }
  g.field = { fn, f }
  return g
}

/**
 * Counterpart of split() for adaptive meshes, works in place: g becomes the outside part.
 * Vertices close to the outline move onto it, which avoids slivers. With `line` the field
 * belongs to a line that may end anywhere: both sides stay in g with separate borders
 * (`g.edges` outside, `g.inner` inside), cuts stop where the field jumps, `pins` are ends.
 */
export function slice(g, fn, { snap = 0.3, line = false } = {}) {
  const n = g.nv
  const inside = line ? g : new Geo()
  const outer = []
  const inner = []
  const pins = new Set()
  const done = () => {
    g.field = null
    g.edges = outer
    if (line) g.inner = inner
    else inside.edges = inner
    return { inside, outside: g, pins }
  }
  let f = g.field?.fn === fn ? g.field.f : null
  const field = (p, q, t) => {
    const s = 1 - t
    const { pos, nor, uv } = g
    const a = p * 3
    const b = q * 3
    return fn(pos[a] * s + pos[b] * t, pos[a + 1] * s + pos[b + 1] * t, pos[a + 2] * s + pos[b + 2] * t, uv[p * 2] * s + uv[q * 2] * t, uv[p * 2 + 1] * s + uv[q * 2 + 1] * t, nor[a] * s + nor[b] * t, nor[a + 1] * s + nor[b + 1] * t, nor[a + 2] * s + nor[b + 2] * t)
  }
  let any = false
  if (!f) {
    f = new Float32Array(n)
    for (let i = 0; i < n; i++) f[i] = field(i, i, 0)
  }
  for (let i = 0; i < n; i++) {
    if (f[i] < 0) any = true
    if (Math.abs(f[i]) < 1e-7) f[i] = 1e-7
  }
  if (!any) return done()
  const key = (a, b) => (a < b ? a * 1048576 + b : b * 1048576 + a)
  // crossing of every cut edge: t counts from the lower index
  const roots = new Map()
  for (let i = 0; i < g.ni; i += 3) {
    const { idx } = g
    const s = (f[idx[i]] < 0) + (f[idx[i + 1]] < 0) + (f[idx[i + 2]] < 0)
    if (s === 0 || s === 3) continue
    for (let e = 0; e < 3; e++) {
      let a = idx[i + e]
      let b = idx[i + ((e + 1) % 3)]
      if (f[a] < 0 === f[b] < 0) continue
      if (a > b) [a, b] = [b, a]
      const id = key(a, b)
      if (roots.has(id)) continue
      let lo = 0
      let hi = 1
      let flo = f[a]
      let fhi = f[b]
      let t = flo / (flo - fhi)
      let v = field(a, b, t)
      for (let k = 0; k < 4 && Math.abs(v) > 2e-5; k++) {
        if (v < 0 === flo < 0) {
          lo = t
          flo = v
        } else {
          hi = t
          fhi = v
        }
        t = lo + (hi - lo) * clamp(flo / (flo - fhi), 0.05, 0.95)
        v = field(a, b, t)
      }
      roots.set(id, { a, b, t, real: !line || Math.abs(v) < 0.006, hit: null })
    }
  }
  // pull close vertices onto the outline; open mesh borders only slide along themselves
  const wish = new Map()
  const flag = new Uint8Array(n)
  for (const r of roots.values()) {
    if (!r.real) continue
    for (const [v, w, t] of [[r.a, r.b, r.t], [r.b, r.a, 1 - r.t]]) {
      if (t >= snap) continue
      flag[v] = 1
      const list = wish.get(v)
      if (list) list.push([t, w])
      else wish.set(v, [[t, w]])
    }
  }
  if (wish.size) {
    const { pos, nor, uv, idx } = g
    const fans = new Map()
    for (let i = 0; i < g.ni; i++) {
      const v = idx[i]
      if (!flag[v]) continue
      const fan = fans.get(v)
      const at = i - (i % 3)
      if (fan) fan.push(at)
      else fans.set(v, [at])
    }
    const facing = (i, x, y, z) => {
      const a = idx[i] * 3
      const b = idx[i + 1] * 3
      const c = idx[i + 2] * 3
      const u = [pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]]
      const w = [pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]]
      const q = V.cross(u, w)
      const l = V.len(q)
      return q[0] * x + q[1] * y + q[2] * z > 0.25 * l && l > 0.06 * Math.max(V.dot(u, u), V.dot(w, w))
    }
    for (const [v, list] of wish) {
      const fan = fans.get(v)
      const seen = new Map()
      for (const i of fan) for (let e = 0; e < 3; e++) if (idx[i + e] !== v) seen.set(idx[i + e], (seen.get(idx[i + e]) || 0) + 1)
      const border = [...seen].filter(([, c]) => c === 1).map(([w]) => w)
      const ok = list.filter(([, w]) => !border.length || border.includes(w)).sort((p, q) => p[0] - q[0])[0]
      if (!ok) continue
      const [t, w] = ok
      const a = v * 3
      const b = w * 3
      const keep = [pos[a], pos[a + 1], pos[a + 2], nor[a], nor[a + 1], nor[a + 2], uv[v * 2], uv[v * 2 + 1]]
      for (let k = 0; k < 3; k++) {
        pos[a + k] += (pos[b + k] - pos[a + k]) * t
        nor[a + k] += (nor[b + k] - nor[a + k]) * t
      }
      const l = Math.hypot(nor[a], nor[a + 1], nor[a + 2]) || 1
      for (let k = 0; k < 3; k++) nor[a + k] /= l
      uv[v * 2] += (uv[w * 2] - uv[v * 2]) * t
      uv[v * 2 + 1] += (uv[w * 2 + 1] - uv[v * 2 + 1]) * t
      if (fan.every(i => facing(i, nor[a], nor[a + 1], nor[a + 2]))) {
        f[v] = 0
        continue
      }
      for (let k = 0; k < 3; k++) {
        pos[a + k] = keep[k]
        nor[a + k] = keep[k + 3]
      }
      uv[v * 2] = keep[6]
      uv[v * 2 + 1] = keep[7]
    }
  }
  // vertex indices of the inside part; on a line only border vertices get a twin
  const twin = new Map()
  const into = i => {
    if (line && f[i] < 0) return i
    let v = twin.get(i)
    if (v === undefined) {
      const k = i * 3
      twin.set(i, (v = inside.v(g.pos[k], g.pos[k + 1], g.pos[k + 2], g.nor[k], g.nor[k + 1], g.nor[k + 2], g.uv[i * 2], g.uv[i * 2 + 1])))
    }
    return v
  }
  const cut = (a, b) => {
    const r = roots.get(key(a, b))
    if (r.hit) return r.hit
    const { pos, nor, uv } = g
    const s = 1 - r.t
    const p = r.a * 3
    const q = r.b * 3
    const mix = k => pos[p + k] * s + pos[q + k] * r.t
    const m = V.norm([nor[p] * s + nor[q] * r.t, nor[p + 1] * s + nor[q + 1] * r.t, nor[p + 2] * s + nor[q + 2] * r.t])
    const all = [mix(0), mix(1), mix(2), m[0], m[1], m[2], uv[r.a * 2] * s + uv[r.b * 2] * r.t, uv[r.a * 2 + 1] * s + uv[r.b * 2 + 1] * r.t]
    return (r.hit = [inside.v(...all), g.v(...all)])
  }
  const rims = new Map()
  const count = g.ni
  let dead = 0
  // result of one face: the first outside triangle reuses its slot
  let slot = -1
  const out = (a, b, c) => {
    if (slot < 0) return g.tri(a, b, c)
    g.idx[slot] = a
    g.idx[slot + 1] = b
    g.idx[slot + 2] = c
    slot = -1
  }
  const span = (p, i, q, j) => (p.pos[i * 3] - q.pos[j * 3]) ** 2 + (p.pos[i * 3 + 1] - q.pos[j * 3 + 1]) ** 2 + (p.pos[i * 3 + 2] - q.pos[j * 3 + 2]) ** 2
  for (let i = 0; i < count; i += 3) {
    let a = g.idx[i]
    let b = g.idx[i + 1]
    let c = g.idx[i + 2]
    if (f[a] > 0 && f[b] > 0 && f[c] > 0) continue
    if (line && f[a] < 0 && f[b] < 0 && f[c] < 0) continue
    const neg = (f[a] < 0) + (f[b] < 0) + (f[c] < 0)
    const pos = (f[a] > 0) + (f[b] > 0) + (f[c] > 0)
    slot = i
    if (!neg || !pos) {
      let side = neg ? 0 : 1
      if (!neg && !pos) {
        const mid = [0, 1, 2].map(k => (g.pos[a * 3 + k] + g.pos[b * 3 + k] + g.pos[c * 3 + k]) / 3)
        side = fn(...mid, g.uv[a * 2], g.uv[a * 2 + 1], g.nor[a * 3], g.nor[a * 3 + 1], g.nor[a * 3 + 2]) < 0 ? 0 : 1
      }
      for (const [p, q] of [[a, b], [b, c], [c, a]]) {
        if (f[p] !== 0 || f[q] !== 0) continue
        const id = key(p, q)
        const e = rims.get(id) || [null, null]
        e[side] = [p, q]
        rims.set(id, e)
      }
      if (side) slot = -1
      else if (line) out(into(a), into(b), into(c))
      else inside.tri(into(a), into(b), into(c))
    } else if (neg + pos === 2) {
      // outline runs through one corner
      while (f[a] !== 0) [a, b, c] = [b, c, a]
      if (!roots.get(key(b, c)).real) {
        pins.add(a).add(into(a))
        slot = -1
        continue
      }
      const p = cut(b, c)
      const t = into(a)
      if (f[b] < 0) {
        inside.tri(t, into(b), p[0])
        out(a, p[1], c)
        inner.push(p[0], t)
        outer.push(a, p[1])
      } else {
        out(a, b, p[1])
        inside.tri(t, p[0], into(c))
        outer.push(p[1], a)
        inner.push(t, p[0])
      }
    } else {
      // rotate so that a is the lone vertex
      while (f[b] < 0 !== f[c] < 0) [a, b, c] = [b, c, a]
      const ab = roots.get(key(a, b)).real
      const ac = roots.get(key(a, c)).real
      if (!ab || !ac) {
        if (ab || ac) {
          const p = ab ? cut(a, b) : cut(a, c)
          pins.add(p[0]).add(p[1])
          if (ab) out(a, p[1], c)
          else out(a, b, p[1])
          out(p[1], b, c)
        }
        slot = -1
        continue
      }
      const p = cut(a, b)
      const q = cut(a, c)
      const near = span(g, p[1], g, c) < span(g, b, g, q[1])
      if (f[a] < 0) {
        inside.tri(into(a), p[0], q[0])
        if (near) {
          out(p[1], b, c)
          out(p[1], c, q[1])
        } else {
          out(p[1], b, q[1])
          out(b, c, q[1])
        }
        inner.push(p[0], q[0])
        outer.push(q[1], p[1])
      } else {
        out(a, p[1], q[1])
        const [vb, vc] = [into(b), into(c)]
        if (near) {
          inside.tri(p[0], vb, vc)
          inside.tri(p[0], vc, q[0])
        } else {
          inside.tri(p[0], vb, q[0])
          inside.tri(vb, vc, q[0])
        }
        outer.push(p[1], q[1])
        inner.push(q[0], p[0])
      }
    }
    if (slot >= 0) {
      // nothing left outside
      g.idx[i] = 0xffffffff
      dead++
      slot = -1
    }
  }
  if (dead) {
    let w = 0
    for (let i = 0; i < g.ni; i += 3) {
      if (g.idx[i] === 0xffffffff) continue
      if (w !== i) g.idx.copyWithin(w, i, i + 3)
      w += 3
    }
    g.ni = w
  }
  for (const [e, o] of rims.values()) {
    if (!e || !o) continue
    inner.push(into(e[0]), into(e[1]))
    outer.push(o[0], o[1])
  }
  return done()
}

/** Splits a thin band around fn = 0 out of a surface. Returns { band, rest }. */
export function band(g, fn, half, cutter = split) {
  const a = cutter(g, (...q) => fn(...q) - half)
  if (!a.inside.ni) return { band: a.inside, rest: g }
  const b = cutter(a.inside, (...q) => -(fn(...q) + half))
  return { band: b.inside, rest: cutter === slice ? append(a.outside, b.outside) : append(b.outside, a.outside) }
}

/** Moves border vertices of g by `by` within the surface, along the gradient of fn. */
function creep(g, edges, fn, by, pins = null) {
  const from = new Map()
  const h = 0.0015
  for (const i of edges) {
    if (from.has(i)) continue
    const k = i * 3
    const p = [g.pos[k], g.pos[k + 1], g.pos[k + 2]]
    from.set(i, p)
    if (pins?.has(i)) continue
    const n = [g.nor[k], g.nor[k + 1], g.nor[k + 2]]
    const a = V.norm(V.cross(Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], n))
    const b = V.cross(n, a)
    const at = d => fn(p[0] + d[0], p[1] + d[1], p[2] + d[2], g.uv[i * 2], g.uv[i * 2 + 1], n[0], n[1], n[2])
    const [ga, gb] = [a, b].map(d => at(V.mul(d, h)) - at(V.mul(d, -h)))
    const l = Math.hypot(ga, gb)
    if (l < h * 0.1 || l > h * 4) continue
    const q = V.add(p, V.add(V.mul(a, (ga / l) * by), V.mul(b, (gb / l) * by)))
    // the mirror plane stays closed
    g.pos.set([p[0] < 1e-6 ? 0 : Math.max(0, q[0]), q[1], q[2]], k)
  }
  return from
}

/**
 * Shut line: one cut along fn = 0 whose sides move apart by `width`, closed by a dark V
 * groove (or a flush strip with depth 0). Works in place, returns the groove.
 */
export function seam(g, fn, width, depth = 0) {
  const { pins } = slice(g, fn, { line: true })
  const groove = new Geo()
  const { inner, edges } = g
  if (!inner?.length) return groove
  const was = creep(g, inner, fn, -width / 2, pins)
  creep(g, edges, fn, width / 2, pins)
  const maps = [new Map(), new Map()]
  const at = (i, sink) => {
    let id = maps[sink].get(i)
    if (id !== undefined) return id
    const k = i * 3
    const n = [g.nor[k], g.nor[k + 1], g.nor[k + 2]]
    const p = sink ? V.mad(was.get(i), n, -depth) : [g.pos[k], g.pos[k + 1], g.pos[k + 2]]
    maps[sink].set(i, (id = groove.v(p[0], p[1], p[2], n[0], n[1], n[2], 0, sink)))
    return id
  }
  for (let k = 0; k < inner.length; k += 2) {
    const [i0, i1, o1, o0] = [at(inner[k], 0), at(inner[k + 1], 0), at(edges[k], 0), at(edges[k + 1], 0)]
    if (depth > 0) {
      const [b0, b1] = [at(inner[k], 1), at(inner[k + 1], 1)]
      groove.quad(i1, i0, b0, b1)
      groove.quad(o0, o1, b1, b0)
    } else groove.quad(i1, i0, o0, o1)
  }
  return groove
}

/** Widens a fresh cut-out of g by `width` and returns the strip that lines its border. */
export function bezel(g, fn, width) {
  const strip = new Geo()
  const { edges } = g
  const was = creep(g, edges, fn, width)
  const map = new Map()
  const at = (i, old) => {
    let id = map.get(i * 2 + old)
    if (id !== undefined) return id
    const k = i * 3
    const p = old ? was.get(i) : [g.pos[k], g.pos[k + 1], g.pos[k + 2]]
    map.set(i * 2 + old, (id = strip.v(p[0], p[1], p[2], g.nor[k], g.nor[k + 1], g.nor[k + 2], 0, old)))
    return id
  }
  for (let k = 0; k < edges.length; k += 2) strip.quad(at(edges[k + 1], 0), at(edges[k], 0), at(edges[k], 1), at(edges[k + 1], 1))
  return strip
}

/** Signed distance to an open polyline in 2D; beyond the ends the result is 1. */
export function lineField(line, view) {
  const v = VIEWS[view]
  const fn = (x, y, z, u, w, nx, ny, nz) => {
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
  const reach = boxReach(line)
  fn.reach = (x, y, z) => reach(v.a ? (v.a === 1 ? y : z) : x, v.b === 1 ? y : z)
  return fn
}

/**
 * Cuts a region out of the surface and closes it with walls and a recessed floor.
 * Returns { rest, lid, walls, floor }: lid is the original patch, floor the inset copy.
 */
export function recess(g, fn, depth, dir = null, cutter = split) {
  const { inside, outside } = cutter(g, fn)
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
    const d = fn(g.pos[k], g.pos[k + 1], g.pos[k + 2], g.nor[k], g.nor[k + 1], g.nor[k + 2], g.uv[i * 2], g.uv[i * 2 + 1])
    if (!d) continue
    g.pos[k] += d[0]
    g.pos[k + 1] += d[1]
    g.pos[k + 2] += d[2]
  }
  return computeNormals(g)
}
export { flip, inset, sat, smooth }
