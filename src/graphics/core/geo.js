// Indexed triangle meshes in plain typed arrays plus the modelling operations
// used by the vehicle and world builders. No THREE dependency, runs in Node.
import { TAU, clamp, sat } from './math.js'

const grow = (array, need) => {
  if (need <= array.length) return array
  const next = new array.constructor(Math.max(need, array.length * 2))
  next.set(array)
  return next
}

export class Geo {
  constructor(vertices = 64, indices = 192) {
    this.nv = 0
    this.ni = 0
    this.pos = new Float32Array(vertices * 3)
    this.nor = new Float32Array(vertices * 3)
    this.uv = new Float32Array(vertices * 2)
    this.idx = new Uint32Array(indices)
  }
  reserve(vertices, indices) {
    this.pos = grow(this.pos, (this.nv + vertices) * 3)
    this.nor = grow(this.nor, (this.nv + vertices) * 3)
    this.uv = grow(this.uv, (this.nv + vertices) * 2)
    this.idx = grow(this.idx, this.ni + indices)
    return this
  }
  v(x, y, z, nx = 0, ny = 1, nz = 0, u = 0, v = 0) {
    const i = this.nv++
    if (i * 3 + 3 > this.pos.length) {
      this.nv--
      this.reserve(1, 0)
      this.nv++
    }
    const p = i * 3
    this.pos[p] = x
    this.pos[p + 1] = y
    this.pos[p + 2] = z
    this.nor[p] = nx
    this.nor[p + 1] = ny
    this.nor[p + 2] = nz
    this.uv[i * 2] = u
    this.uv[i * 2 + 1] = v
    return i
  }
  tri(a, b, c) {
    if (this.ni + 3 > this.idx.length) this.reserve(0, 3)
    this.idx[this.ni++] = a
    this.idx[this.ni++] = b
    this.idx[this.ni++] = c
  }
  quad(a, b, c, d) {
    this.tri(a, b, c)
    this.tri(a, c, d)
  }
  get triangles() {
    return this.ni / 3
  }
  clone() {
    const g = new Geo(0, 0)
    g.nv = this.nv
    g.ni = this.ni
    g.pos = this.pos.slice(0, this.nv * 3)
    g.nor = this.nor.slice(0, this.nv * 3)
    g.uv = this.uv.slice(0, this.nv * 2)
    g.idx = this.idx.slice(0, this.ni)
    return g
  }
}

// --- 3x4 affine matrices, row major, stored as 12 numbers -------------------
export const M = {
  id: () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0],
  t: (x, y, z) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z],
  s: (x, y = x, z = x) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0],
  rx: a => {
    const c = Math.cos(a)
    const s = Math.sin(a)
    return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0]
  },
  ry: a => {
    const c = Math.cos(a)
    const s = Math.sin(a)
    return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]
  },
  rz: a => {
    const c = Math.cos(a)
    const s = Math.sin(a)
    return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]
  },
  mul(...list) {
    let a = list[0]
    for (let n = 1; n < list.length; n++) {
      const b = list[n]
      const r = new Array(12)
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 4; j++) {
          r[i * 4 + j] =
            a[i * 4] * b[j] + a[i * 4 + 1] * b[4 + j] + a[i * 4 + 2] * b[8 + j] + (j === 3 ? a[i * 4 + 3] : 0)
        }
      }
      a = r
    }
    return a
  },
  /** Orthonormal basis with columns x, y, z and an origin. */
  basis: (x, y, z, o = [0, 0, 0]) => [x[0], y[0], z[0], o[0], x[1], y[1], z[1], o[1], x[2], y[2], z[2], o[2]],
  apply: (m, p) => [
    m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3],
    m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7],
    m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11]
  ]
}

export const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  mad: (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]),
  norm: a => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1
    return [a[0] / l, a[1] / l, a[2] / l]
  },
  mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

// --- basic operations --------------------------------------------------------
export function computeNormals(g) {
  const { pos, nor, idx, nv, ni } = g
  nor.fill(0, 0, nv * 3)
  for (let i = 0; i < ni; i += 3) {
    const a = idx[i] * 3
    const b = idx[i + 1] * 3
    const c = idx[i + 2] * 3
    const ux = pos[b] - pos[a]
    const uy = pos[b + 1] - pos[a + 1]
    const uz = pos[b + 2] - pos[a + 2]
    const vx = pos[c] - pos[a]
    const vy = pos[c + 1] - pos[a + 1]
    const vz = pos[c + 2] - pos[a + 2]
    const nx = uy * vz - uz * vy
    const ny = uz * vx - ux * vz
    const nz = ux * vy - uy * vx
    for (const k of [a, b, c]) {
      nor[k] += nx
      nor[k + 1] += ny
      nor[k + 2] += nz
    }
  }
  normalizeNormals(g)
  return g
}
export function normalizeNormals(g) {
  const { nor, nv } = g
  for (let i = 0; i < nv * 3; i += 3) {
    const l = Math.hypot(nor[i], nor[i + 1], nor[i + 2]) || 1
    nor[i] /= l
    nor[i + 1] /= l
    nor[i + 2] /= l
  }
}

/** Appends src to dst. Matrix is optional; negative determinants flip the winding. */
export function append(dst, src, m = null) {
  dst.reserve(src.nv, src.ni)
  const base = dst.nv
  if (!m) {
    dst.pos.set(src.pos.subarray(0, src.nv * 3), base * 3)
    dst.nor.set(src.nor.subarray(0, src.nv * 3), base * 3)
  } else {
    // inverse transpose for normals through cofactors
    const [a, b, c, tx, d, e, f, ty, g, h, i, tz] = m
    const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g)
    const s = det < 0 ? -1 : 1
    const n = [e * i - f * h, f * g - d * i, d * h - e * g, c * h - b * i, a * i - c * g, b * g - a * h, b * f - c * e, c * d - a * f, a * e - b * d]
    const o = base * 3
    for (let k = 0; k < src.nv * 3; k += 3) {
      const x = src.pos[k]
      const y = src.pos[k + 1]
      const z = src.pos[k + 2]
      dst.pos[o + k] = a * x + b * y + c * z + tx
      dst.pos[o + k + 1] = d * x + e * y + f * z + ty
      dst.pos[o + k + 2] = g * x + h * y + i * z + tz
      const p = src.nor[k]
      const q = src.nor[k + 1]
      const r = src.nor[k + 2]
      const nx = (n[0] * p + n[1] * q + n[2] * r) * s
      const ny = (n[3] * p + n[4] * q + n[5] * r) * s
      const nz = (n[6] * p + n[7] * q + n[8] * r) * s
      const l = Math.hypot(nx, ny, nz) || 1
      dst.nor[o + k] = nx / l
      dst.nor[o + k + 1] = ny / l
      dst.nor[o + k + 2] = nz / l
    }
    if (det < 0) {
      dst.uv.set(src.uv.subarray(0, src.nv * 2), base * 2)
      for (let k = 0; k < src.ni; k += 3) {
        dst.idx[dst.ni++] = src.idx[k] + base
        dst.idx[dst.ni++] = src.idx[k + 2] + base
        dst.idx[dst.ni++] = src.idx[k + 1] + base
      }
      dst.nv += src.nv
      return dst
    }
  }
  dst.uv.set(src.uv.subarray(0, src.nv * 2), base * 2)
  for (let k = 0; k < src.ni; k++) dst.idx[dst.ni++] = src.idx[k] + base
  dst.nv += src.nv
  return dst
}
export const transform = (g, m) => append(new Geo(g.nv, g.ni), g, m)
/** Returns geometry plus its mirror image across x = 0. */
export function withMirror(g) {
  const out = new Geo(g.nv * 2, g.ni * 2)
  append(out, g)
  append(out, g, M.s(-1, 1, 1))
  return out
}
export function flip(g) {
  for (let i = 0; i < g.nv * 3; i++) g.nor[i] = -g.nor[i]
  for (let i = 0; i < g.ni; i += 3) {
    const t = g.idx[i + 1]
    g.idx[i + 1] = g.idx[i + 2]
    g.idx[i + 2] = t
  }
  return g
}
/** Moves every vertex along its normal (negative = inwards). */
export function inset(g, d) {
  const o = g.clone()
  for (let i = 0; i < o.nv * 3; i++) o.pos[i] += o.nor[i] * d
  return o
}
export function displace(g, fn) {
  for (let i = 0; i < g.nv; i++) {
    const k = i * 3
    const r = fn(g.pos[k], g.pos[k + 1], g.pos[k + 2], g.nor[k], g.nor[k + 1], g.nor[k + 2], g.uv[i * 2], g.uv[i * 2 + 1])
    if (!r) continue
    g.pos[k] = r[0]
    g.pos[k + 1] = r[1]
    g.pos[k + 2] = r[2]
  }
  return g
}
export function bounds(g) {
  const lo = [Infinity, Infinity, Infinity]
  const hi = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < g.nv * 3; i++) {
    const c = i % 3
    if (g.pos[i] < lo[c]) lo[c] = g.pos[i]
    if (g.pos[i] > hi[c]) hi[c] = g.pos[i]
  }
  return { lo, hi }
}

/**
 * Splits a mesh along the zero set of fn(x, y, z, u, v, nx, ny, nz).
 * Negative values are inside. New vertices are shared so normals stay smooth and
 * `edges` lists the cut as vertex pairs in the winding order of each part.
 */
export function split(g, fn) {
  const { pos, nor, uv, idx } = g
  const f = new Float32Array(g.nv)
  let any = false
  let all = true
  for (let i = 0; i < g.nv; i++) {
    const k = i * 3
    let v = fn(pos[k], pos[k + 1], pos[k + 2], uv[i * 2], uv[i * 2 + 1], nor[k], nor[k + 1], nor[k + 2])
    if (Math.abs(v) < 1e-7) v = 1e-7
    f[i] = v
    if (v < 0) any = true
    else all = false
  }
  const inside = new Geo(any ? 256 : 0, any ? 768 : 0)
  const outside = new Geo(all ? 0 : g.nv, all ? 0 : g.ni)
  inside.edges = []
  outside.edges = []
  if (!any) {
    append(outside, g)
    return { inside, outside }
  }
  if (all) {
    append(inside, g)
    return { inside, outside }
  }
  const mapIn = new Int32Array(g.nv).fill(-1)
  const mapOut = new Int32Array(g.nv).fill(-1)
  const copy = (dst, map, i) => {
    if (map[i] >= 0) return map[i]
    const k = i * 3
    return (map[i] = dst.v(pos[k], pos[k + 1], pos[k + 2], nor[k], nor[k + 1], nor[k + 2], uv[i * 2], uv[i * 2 + 1]))
  }
  const cuts = new Map()
  const lerpAt = (a, b, t) => {
    const p = a * 3
    const q = b * 3
    const s = 1 - t
    return [
      pos[p] * s + pos[q] * t,
      pos[p + 1] * s + pos[q + 1] * t,
      pos[p + 2] * s + pos[q + 2] * t,
      uv[a * 2] * s + uv[b * 2] * t,
      uv[a * 2 + 1] * s + uv[b * 2 + 1] * t,
      nor[p] * s + nor[q] * t,
      nor[p + 1] * s + nor[q + 1] * t,
      nor[p + 2] * s + nor[q + 2] * t
    ]
  }
  const cut = (a, b) => {
    if (a > b) {
      const t = a
      a = b
      b = t
    }
    const key = a * 16777216 + b
    let hit = cuts.get(key)
    if (hit) return hit
    let lo = 0
    let hi = 1
    let flo = f[a]
    let fhi = f[b]
    let t = flo / (flo - fhi)
    let p = lerpAt(a, b, t)
    for (let n = 0; n < 2; n++) {
      const v = fn(p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7])
      if (Math.abs(v) < 1e-5) break
      if (v < 0 === flo < 0) {
        lo = t
        flo = v
      } else {
        hi = t
        fhi = v
      }
      t = lo + (hi - lo) * clamp(flo / (flo - fhi), 0.05, 0.95)
      p = lerpAt(a, b, t)
    }
    const l = Math.hypot(p[5], p[6], p[7]) || 1
    const put = d => d.v(p[0], p[1], p[2], p[5] / l, p[6] / l, p[7] / l, p[3], p[4])
    hit = [put(inside), put(outside)]
    cuts.set(key, hit)
    return hit
  }
  for (let i = 0; i < g.ni; i += 3) {
    let a = idx[i]
    let b = idx[i + 1]
    let c = idx[i + 2]
    const sa = f[a] < 0
    const sb = f[b] < 0
    const sc = f[c] < 0
    if (sa === sb && sb === sc) {
      if (sa) inside.tri(copy(inside, mapIn, a), copy(inside, mapIn, b), copy(inside, mapIn, c))
      else outside.tri(copy(outside, mapOut, a), copy(outside, mapOut, b), copy(outside, mapOut, c))
      continue
    }
    // rotate so that a is the lone vertex
    if (sb !== sa && sb !== sc) {
      const t = a
      a = b
      b = c
      c = t
    } else if (sc !== sa && sc !== sb) {
      const t = c
      c = b
      b = a
      a = t
    }
    const p = cut(a, b)
    const q = cut(a, c)
    if (f[a] < 0) {
      inside.tri(copy(inside, mapIn, a), p[0], q[0])
      inside.edges.push(p[0], q[0])
      const vb = copy(outside, mapOut, b)
      const vc = copy(outside, mapOut, c)
      outside.tri(p[1], vb, vc)
      outside.tri(p[1], vc, q[1])
      outside.edges.push(q[1], p[1])
    } else {
      outside.tri(copy(outside, mapOut, a), p[1], q[1])
      outside.edges.push(p[1], q[1])
      const vb = copy(inside, mapIn, b)
      const vc = copy(inside, mapIn, c)
      inside.tri(p[0], vb, vc)
      inside.tri(p[0], vc, q[0])
      inside.edges.push(q[0], p[0])
    }
  }
  return { inside, outside }
}

/** Keeps only the part of a mesh where fn is positive. */
export const cutAway = (g, fn) => split(g, fn).outside

/**
 * Builds a strip from boundary edges of g. `to(p, n)` maps an edge vertex to the
 * far side of the strip. The visible side faces away from the surface region.
 */
export function wall(g, edges, to) {
  const out = new Geo(edges.length * 2, edges.length * 3)
  const map = new Map()
  const vert = i => {
    let e = map.get(i)
    if (e) return e
    const k = i * 3
    const p = [g.pos[k], g.pos[k + 1], g.pos[k + 2]]
    const n = [g.nor[k], g.nor[k + 1], g.nor[k + 2]]
    const q = to(p, n)
    e = [out.v(p[0], p[1], p[2], 0, 0, 0, 0, 0), out.v(q[0], q[1], q[2], 0, 0, 0, 0, 1)]
    map.set(i, e)
    return e
  }
  for (let i = 0; i < edges.length; i += 2) {
    const a = vert(edges[i])
    const b = vert(edges[i + 1])
    out.quad(b[0], a[0], a[1], b[1])
  }
  return computeNormals(out)
}

/** Parametric grid. fn(u, v) returns [x, y, z]. */
export function grid(nu, nv, fn, { closeU = false, closeV = false, flipped = false } = {}) {
  const cu = closeU ? nu : nu + 1
  const cv = closeV ? nv : nv + 1
  const g = new Geo(cu * cv, nu * nv * 6)
  for (let j = 0; j < cv; j++) {
    for (let i = 0; i < cu; i++) {
      const p = fn(i / nu, j / nv)
      g.v(p[0], p[1], p[2], 0, 0, 0, p[3] ?? i / nu, p[4] ?? j / nv)
    }
  }
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * cu + i
      const b = j * cu + ((i + 1) % cu)
      const c = ((j + 1) % cv) * cu + ((i + 1) % cu)
      const d = ((j + 1) % cv) * cu + i
      if (flipped) g.quad(a, d, c, b)
      else g.quad(a, b, c, d)
    }
  }
  return computeNormals(g)
}

/**
 * Surface of revolution around the x axis. Profile points are [x, radius, hard?].
 * Corners sharper than `crease` radians (or flagged hard) get split normals.
 */
export function lathe(profile, segments = 48, { crease = 0.6, arc = TAU, start = 0 } = {}) {
  const n = profile.length
  const rows = []
  const dir = i => {
    const dx = profile[i + 1][0] - profile[i][0]
    const dr = profile[i + 1][1] - profile[i][1]
    const l = Math.hypot(dx, dr) || 1
    return [-dr / l, dx / l]
  }
  let acc = 0
  for (let i = 0; i < n; i++) {
    if (i) acc += Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1])
    const a = i > 0 ? dir(i - 1) : dir(0)
    const b = i < n - 1 ? dir(i) : dir(n - 2)
    const angle = Math.acos(clamp(a[0] * b[0] + a[1] * b[1], -1, 1))
    if (i > 0 && i < n - 1 && (angle > crease || profile[i][2])) {
      rows.push([profile[i], a, acc, true])
      rows.push([profile[i], b, acc, false])
    } else {
      const nx = a[0] + b[0]
      const nr = a[1] + b[1]
      const l = Math.hypot(nx, nr) || 1
      rows.push([profile[i], [nx / l, nr / l], acc, false])
    }
  }
  const full = arc >= TAU - 1e-6
  const g = new Geo(rows.length * (segments + 1), rows.length * segments * 6)
  for (const [p, nrm, s] of rows) {
    for (let k = 0; k <= segments; k++) {
      const a = start + (k / segments) * arc
      const c = Math.cos(a)
      const d = Math.sin(a)
      g.v(p[0], p[1] * c, p[1] * d, nrm[0], nrm[1] * c, nrm[1] * d, k / segments, s / (acc || 1))
    }
  }
  const w = segments + 1
  for (let r = 0; r < rows.length - 1; r++) {
    if (rows[r][3]) continue
    for (let k = 0; k < segments; k++) {
      const a = r * w + k
      g.quad(a, a + 1, a + w + 1, a + w)
    }
  }
  g.full = full
  return g
}

/** Tube along a polyline. radius may be a number or fn(t). */
export function tube(path, radius, sides = 8, { caps = true, closed = false, flat = 1 } = {}) {
  const n = path.length
  const g = new Geo(n * (sides + 1) + 2, n * sides * 6)
  let up = null
  const rings = []
  for (let i = 0; i < n; i++) {
    const a = path[closed ? (i - 1 + n) % n : Math.max(0, i - 1)]
    const b = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]
    const t = V.norm(V.sub(b, a))
    if (!up) up = Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
    const side = V.norm(V.cross(up, t))
    up = V.norm(V.cross(t, side))
    const r = typeof radius === 'function' ? radius(i / (n - 1)) : radius
    const ring = []
    for (let k = 0; k <= sides; k++) {
      const q = (k / sides) * TAU
      const c = Math.cos(q)
      const s = Math.sin(q) * flat
      const nx = side[0] * c + up[0] * s
      const ny = side[1] * c + up[1] * s
      const nz = side[2] * c + up[2] * s
      ring.push(g.v(path[i][0] + nx * r, path[i][1] + ny * r, path[i][2] + nz * r, nx, ny, nz, k / sides, i / (n - 1)))
    }
    rings.push([ring, t])
  }
  const count = closed ? n : n - 1
  for (let i = 0; i < count; i++) {
    const a = rings[i][0]
    const b = rings[(i + 1) % n][0]
    for (let k = 0; k < sides; k++) g.quad(a[k], a[k + 1], b[k + 1], b[k])
  }
  if (caps && !closed) {
    for (const [end, sgn] of [
      [0, -1],
      [n - 1, 1]
    ]) {
      const [ring, t] = rings[end]
      const c = g.v(path[end][0], path[end][1], path[end][2], t[0] * sgn, t[1] * sgn, t[2] * sgn, 0.5, 0.5)
      const rim = ring.map(i =>
        g.v(g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2], t[0] * sgn, t[1] * sgn, t[2] * sgn, 0, 0)
      )
      for (let k = 0; k < sides; k++) {
        if (sgn > 0) g.tri(c, rim[k], rim[k + 1])
        else g.tri(c, rim[k + 1], rim[k])
      }
    }
  }
  return g
}

/** Axis aligned box with rounded edges (r = 0 gives a plain box with hard edges). */
export function box(w, h, d, r = 0, seg = 2) {
  const g = new Geo()
  const hx = w / 2
  const hy = h / 2
  const hz = d / 2
  r = Math.min(r, hx, hy, hz)
  const n = r > 0 ? seg : 0
  const stops = half => {
    const list = []
    if (!n) return [-half, half]
    for (let i = 0; i <= n; i++) list.push(-half + r - r * Math.tan((1 - i / n) * (Math.PI / 4)))
    for (let i = n; i >= 0; i--) list.push(half - r + r * Math.tan((1 - i / n) * (Math.PI / 4)))
    return list
  }
  const face = (ax, ay, az, sgn) => {
    const half = [hx, hy, hz]
    const su = stops(half[ax])
    const sv = stops(half[ay])
    const start = g.nv
    for (const b of sv) {
      for (const a of su) {
        const p = [0, 0, 0]
        p[ax] = a
        p[ay] = b
        p[az] = half[az] * sgn
        const nrm = [0, 0, 0]
        if (r > 0) {
          const c = [0, 1, 2].map(i => clamp(p[i], -half[i] + r, half[i] - r))
          const dlt = V.norm(V.sub(p, c))
          for (let i = 0; i < 3; i++) {
            p[i] = c[i] + dlt[i] * r
            nrm[i] = dlt[i]
          }
        } else nrm[az] = sgn
        g.v(p[0], p[1], p[2], nrm[0], nrm[1], nrm[2], a / w + 0.5, b / h + 0.5)
      }
    }
    const nu = su.length
    for (let j = 0; j < sv.length - 1; j++) {
      for (let i = 0; i < nu - 1; i++) {
        const a = start + j * nu + i
        if (sgn > 0) g.quad(a, a + 1, a + nu + 1, a + nu)
        else g.quad(a, a + nu, a + nu + 1, a + 1)
      }
    }
  }
  face(0, 1, 2, 1)
  face(0, 1, 2, -1)
  face(1, 2, 0, 1)
  face(1, 2, 0, -1)
  face(2, 0, 1, 1)
  face(2, 0, 1, -1)
  return g
}

export function ellipsoid(rx, ry, rz, nu = 16, nv = 10) {
  const g = new Geo((nu + 1) * (nv + 1), nu * nv * 6)
  for (let j = 0; j <= nv; j++) {
    const t = (j / nv) * Math.PI
    for (let i = 0; i <= nu; i++) {
      const a = (i / nu) * TAU
      const x = Math.sin(t) * Math.cos(a)
      const y = Math.cos(t)
      const z = Math.sin(t) * Math.sin(a)
      const n = V.norm([x / rx, y / ry, z / rz])
      g.v(x * rx, y * ry, z * rz, n[0], n[1], n[2], i / nu, j / nv)
    }
  }
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i
      if (j > 0) g.tri(a, a + 1, a + nu + 2)
      if (j < nv - 1) g.tri(a, a + nu + 2, a + nu + 1)
    }
  }
  return g
}

/** Ear clipping for simple polygons without holes. Returns index triples. */
export function triangulate(poly) {
  const n = poly.length
  const order = []
  let area = 0
  for (let i = 0, j = n - 1; i < n; j = i++) area += (poly[j][0] - poly[i][0]) * (poly[j][1] + poly[i][1])
  for (let i = 0; i < n; i++) order.push(area > 0 ? i : n - 1 - i)
  const out = []
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  let guard = 0
  while (order.length > 3 && guard++ < 20000) {
    let cutEar = false
    for (let i = 0; i < order.length; i++) {
      const ia = order[(i + order.length - 1) % order.length]
      const ib = order[i]
      const ic = order[(i + 1) % order.length]
      const a = poly[ia]
      const b = poly[ib]
      const c = poly[ic]
      if (cross(a, b, c) <= 1e-12) continue
      let ok = true
      for (const k of order) {
        if (k === ia || k === ib || k === ic) continue
        const p = poly[k]
        if (cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0) {
          ok = false
          break
        }
      }
      if (!ok) continue
      out.push(ia, ib, ic)
      order.splice(i, 1)
      cutEar = true
      break
    }
    if (!cutEar) order.splice(0, 1)
  }
  if (order.length === 3) out.push(order[0], order[1], order[2])
  // report triangles in the original orientation of the polygon
  if (area <= 0) for (let i = 0; i < out.length; i += 3) [out[i + 1], out[i + 2]] = [out[i + 2], out[i + 1]]
  out.ccw = area > 0
  return out
}

/** Extrudes a 2D polygon (x, y) along z from -depth/2 to depth/2 with an optional chamfer. */
export function extrude(poly, depth, bevel = 0) {
  const g = new Geo()
  const tris = triangulate(poly)
  const ccw = tris.ccw
  const n = poly.length
  const h = depth / 2
  const shrink = []
  for (let i = 0; i < n; i++) {
    const a = poly[(i + n - 1) % n]
    const b = poly[i]
    const c = poly[(i + 1) % n]
    const n1 = [b[1] - a[1], a[0] - b[0]]
    const n2 = [c[1] - b[1], b[0] - c[0]]
    const l1 = Math.hypot(n1[0], n1[1]) || 1
    const l2 = Math.hypot(n2[0], n2[1]) || 1
    let nx = n1[0] / l1 + n2[0] / l2
    let ny = n1[1] / l1 + n2[1] / l2
    const l = Math.hypot(nx, ny) || 1
    nx /= l
    ny /= l
    const cosHalf = Math.max(0.35, nx * (n1[0] / l1) + ny * (n1[1] / l1))
    const s = (ccw ? 1 : -1) * (bevel / cosHalf)
    shrink.push([b[0] - nx * s, b[1] - ny * s])
  }
  for (const sgn of [1, -1]) {
    const base = g.nv
    for (const p of shrink) g.v(p[0], p[1], h * sgn, 0, 0, sgn, p[0], p[1])
    for (let i = 0; i < tris.length; i += 3) {
      const front = (sgn > 0) === ccw
      if (front) g.tri(base + tris[i], base + tris[i + 1], base + tris[i + 2])
      else g.tri(base + tris[i], base + tris[i + 2], base + tris[i + 1])
    }
  }
  const rings = bevel > 0 ? [[shrink, h], [poly, h - bevel], [poly, -h + bevel], [shrink, -h]] : [[poly, h], [poly, -h]]
  for (let r = 0; r < rings.length - 1; r++) {
    const [pa, za] = rings[r]
    const [pb, zb] = rings[r + 1]
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      const a = [pa[i][0], pa[i][1], za]
      const b = [pa[j][0], pa[j][1], za]
      const c = [pb[j][0], pb[j][1], zb]
      const d = [pb[i][0], pb[i][1], zb]
      let nn = V.cross(V.sub(d, a), V.sub(b, a))
      nn = V.norm(ccw ? nn : V.mul(nn, -1))
      const ids = [a, b, c, d].map(p => g.v(p[0], p[1], p[2], nn[0], nn[1], nn[2], p[0], p[1]))
      if (ccw) g.quad(ids[0], ids[3], ids[2], ids[1])
      else g.quad(ids[0], ids[1], ids[2], ids[3])
    }
  }
  return g
}

/**
 * Catmull-Clark subdivision of a quad cage. Vertices carry `dim` channels
 * (x, y, z, u, v, ...). creases maps an edge key to a sharpness value.
 */
export function catmullClark(verts, quads, levels, dim = 5, creases = null) {
  const key = (a, b) => (a < b ? a * 1048576 + b : b * 1048576 + a)
  let P = Float64Array.from(verts)
  let Q = Uint32Array.from(quads)
  let sharp = creases
  for (let level = 0; level < levels; level++) {
    const nv = P.length / dim
    const nq = Q.length / 4
    const edges = new Map()
    const edgeA = []
    const edgeB = []
    const edgeF = []
    const faceEdge = new Uint32Array(nq * 4)
    for (let q = 0; q < nq; q++) {
      for (let e = 0; e < 4; e++) {
        const a = Q[q * 4 + e]
        const b = Q[q * 4 + ((e + 1) & 3)]
        const k = key(a, b)
        let id = edges.get(k)
        if (id === undefined) {
          id = edgeA.length
          edges.set(k, id)
          edgeA.push(a)
          edgeB.push(b)
          edgeF.push(q, -1)
        } else edgeF[id * 2 + 1] = q
        faceEdge[q * 4 + e] = id
      }
    }
    const ne = edgeA.length
    const out = new Float64Array((nv + ne + nq) * dim)
    const fBase = (nv + ne) * dim
    const eBase = nv * dim
    for (let q = 0; q < nq; q++) {
      for (let c = 0; c < dim; c++) {
        out[fBase + q * dim + c] =
          (P[Q[q * 4] * dim + c] + P[Q[q * 4 + 1] * dim + c] + P[Q[q * 4 + 2] * dim + c] + P[Q[q * 4 + 3] * dim + c]) / 4
      }
    }
    const valence = new Uint16Array(nv)
    const fSum = new Float64Array(nv * dim)
    const rSum = new Float64Array(nv * dim)
    const bSum = new Float64Array(nv * dim)
    const bCount = new Uint8Array(nv)
    const bSharp = new Float64Array(nv)
    const nextSharp = sharp ? new Map() : null
    for (let q = 0; q < nq; q++) {
      for (let e = 0; e < 4; e++) {
        const v = Q[q * 4 + e]
        for (let c = 0; c < dim; c++) fSum[v * dim + c] += out[fBase + q * dim + c]
      }
    }
    for (let e = 0; e < ne; e++) {
      const a = edgeA[e]
      const b = edgeB[e]
      const f0 = edgeF[e * 2]
      const f1 = edgeF[e * 2 + 1]
      valence[a]++
      valence[b]++
      let s = f1 < 0 ? 99 : 0
      if (sharp && s === 0) s = sharp.get(key(a, b)) || 0
      const w = Math.min(1, s)
      for (let c = 0; c < dim; c++) {
        const mid = (P[a * dim + c] + P[b * dim + c]) / 2
        const smoothE = f1 < 0 ? mid : (mid * 2 + out[fBase + f0 * dim + c] + out[fBase + f1 * dim + c]) / 4
        out[eBase + e * dim + c] = smoothE + (mid - smoothE) * w
        rSum[a * dim + c] += mid
        rSum[b * dim + c] += mid
        if (s > 0) {
          bSum[a * dim + c] += P[b * dim + c]
          bSum[b * dim + c] += P[a * dim + c]
        }
      }
      if (s > 0) {
        bCount[a]++
        bCount[b]++
        bSharp[a] += s
        bSharp[b] += s
        if (nextSharp && s > 1 && f1 >= 0) {
          nextSharp.set(key(a, nv + e), s - 1)
          nextSharp.set(key(b, nv + e), s - 1)
        }
      }
    }
    for (let v = 0; v < nv; v++) {
      const n = valence[v]
      const sharpV = bCount[v] >= 2 ? Math.min(1, bSharp[v] / bCount[v]) : 0
      for (let c = 0; c < dim; c++) {
        const k = v * dim + c
        const old = P[k]
        const smoothV = (fSum[k] / n + (2 * rSum[k]) / n + (n - 3) * old) / n
        let r = smoothV
        if (sharpV > 0) {
          const hard = bCount[v] === 2 ? (old * 6 + bSum[k]) / 8 : old
          r = smoothV + (hard - smoothV) * sharpV
        }
        out[k] = r
      }
    }
    const nextQ = new Uint32Array(nq * 16)
    for (let q = 0; q < nq; q++) {
      const f = nv + ne + q
      for (let e = 0; e < 4; e++) {
        const o = q * 16 + e * 4
        nextQ[o] = Q[q * 4 + e]
        nextQ[o + 1] = nv + faceEdge[q * 4 + e]
        nextQ[o + 2] = f
        nextQ[o + 3] = nv + faceEdge[q * 4 + ((e + 3) & 3)]
      }
    }
    P = out
    Q = nextQ
    sharp = nextSharp
  }
  return { verts: P, quads: Q, dim }
}
export const creaseKey = (a, b) => (a < b ? a * 1048576 + b : b * 1048576 + a)

/** Converts a quad mesh with [x, y, z, u, v] vertices to a Geo with smooth normals. */
export function quadsToGeo({ verts, quads, dim }) {
  const nv = verts.length / dim
  const g = new Geo(nv, (quads.length / 4) * 6)
  for (let i = 0; i < nv; i++) {
    const k = i * dim
    g.v(verts[k], verts[k + 1], verts[k + 2], 0, 0, 0, verts[k + 3], verts[k + 4])
  }
  for (let q = 0; q < quads.length; q += 4) {
    const [a, b, c, d] = [quads[q], quads[q + 1], quads[q + 2], quads[q + 3]]
    // split along the shorter diagonal for calmer shading
    const dist = (i, j) =>
      (g.pos[i * 3] - g.pos[j * 3]) ** 2 + (g.pos[i * 3 + 1] - g.pos[j * 3 + 1]) ** 2 + (g.pos[i * 3 + 2] - g.pos[j * 3 + 2]) ** 2
    if (dist(a, c) <= dist(b, d)) g.quad(a, b, c, d)
    else {
      g.tri(a, b, d)
      g.tri(b, c, d)
    }
  }
  return computeNormals(g)
}

/** Drops unused vertices. */
export function compact(g) {
  const map = new Int32Array(g.nv).fill(-1)
  const o = new Geo(g.nv, g.ni)
  for (let i = 0; i < g.ni; i++) {
    const v = g.idx[i]
    if (map[v] < 0) {
      const k = v * 3
      map[v] = o.v(g.pos[k], g.pos[k + 1], g.pos[k + 2], g.nor[k], g.nor[k + 1], g.nor[k + 2], g.uv[v * 2], g.uv[v * 2 + 1])
    }
    g.idx[i] = map[v]
    o.idx[o.ni++] = map[v]
  }
  return o
}

/** Rounded rectangle outline, counter clockwise, centred on the origin. */
export function roundedRect(w, h, r, seg = 4) {
  const pts = []
  r = Math.min(r, w / 2, h / 2)
  for (const [cx, cy, a0] of [
    [w / 2 - r, h / 2 - r, 0],
    [-w / 2 + r, h / 2 - r, Math.PI / 2],
    [-w / 2 + r, -h / 2 + r, Math.PI],
    [w / 2 - r, -h / 2 + r, Math.PI * 1.5]
  ]) {
    for (let i = 0; i <= seg; i++) {
      const a = a0 + (i / seg) * (Math.PI / 2)
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r])
    }
  }
  return pts
}
export const circle = (r, n = 24, cx = 0, cy = 0) =>
  Array.from({ length: n }, (_, i) => [cx + Math.cos((i / n) * TAU) * r, cy + Math.sin((i / n) * TAU) * r])
export { sat }
