// Small dependency free maths toolbox shared by every graphics module.
export const TAU = Math.PI * 2
export const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x)
export const sat = x => (x < 0 ? 0 : x > 1 ? 1 : x)
export const lerp = (a, b, t) => a + (b - a) * t
export const smooth = (a, b, x) => {
  const t = sat((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
/** Smooth bell, 1 at x = 0, 0 for |x| >= 1. */
export const bell = x => {
  const t = 1 - x * x
  return t > 0 ? t * t : 0
}
/** Frame rate independent exponential approach. */
export const damp = (a, b, lambda, dt) => a + (b - a) * (1 - Math.exp(-lambda * dt))
export const wrapAngle = a => {
  a = (a + Math.PI) % TAU
  return a < 0 ? a + Math.PI : a - Math.PI
}
export const mod = (a, n) => ((a % n) + n) % n
export const finite = (x, fallback = 0) => (Number.isFinite(x) ? x : fallback)

export function hashString(text) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}
/** Deterministic 0..1 hash of up to three integers. */
export function hash3(x, y = 0, z = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}
/** Mulberry32 generator with a few convenience helpers. */
export function makeRng(seed) {
  let s = (typeof seed === 'string' ? hashString(seed) : seed) >>> 0
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  next.range = (a, b) => a + (b - a) * next()
  next.int = (a, b) => Math.floor(a + (b - a + 1) * next())
  next.pick = list => list[Math.floor(next() * list.length)]
  next.sign = () => (next() < 0.5 ? -1 : 1)
  next.gauss = () => (next() + next() + next() + next() - 2) * 0.86
  return next
}

/**
 * Monotone cubic (PCHIP) through [x, y] knots. No overshoot, C1, clamps outside.
 * Used for all authored design curves.
 */
export function curve(knots) {
  const n = knots.length
  if (n === 1) return () => knots[0][1]
  const x = new Float64Array(n)
  const y = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    x[i] = knots[i][0]
    y[i] = knots[i][1]
  }
  const d = new Float64Array(n - 1)
  const m = new Float64Array(n)
  for (let i = 0; i < n - 1; i++) d[i] = (y[i + 1] - y[i]) / (x[i + 1] - x[i])
  m[0] = d[0]
  m[n - 1] = d[n - 2]
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) m[i] = 0
    else {
      const h0 = x[i] - x[i - 1]
      const h1 = x[i + 1] - x[i]
      const w1 = 2 * h1 + h0
      const w2 = h1 + 2 * h0
      m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
    }
  }
  return t => {
    if (t <= x[0]) return y[0]
    if (t >= x[n - 1]) return y[n - 1]
    let i = 0
    while (t > x[i + 1]) i++
    const h = x[i + 1] - x[i]
    const s = (t - x[i]) / h
    const s2 = s * s
    const s3 = s2 * s
    return (
      (2 * s3 - 3 * s2 + 1) * y[i] +
      (s3 - 2 * s2 + s) * h * m[i] +
      (-2 * s3 + 3 * s2) * y[i + 1] +
      (s3 - s2) * h * m[i + 1]
    )
  }
}

/** Closed or open Catmull-Rom resampling of a point list (arrays of equal length). */
export function catmull(points, perSegment = 8, closed = true) {
  const n = points.length
  const dim = points[0].length
  const out = []
  const segs = closed ? n : n - 1
  const at = i => (closed ? points[mod(i, n)] : points[clamp(i, 0, n - 1)])
  for (let i = 0; i < segs; i++) {
    const p0 = at(i - 1)
    const p1 = at(i)
    const p2 = at(i + 1)
    const p3 = at(i + 2)
    for (let k = 0; k < perSegment; k++) {
      const t = k / perSegment
      const t2 = t * t
      const t3 = t2 * t
      const p = new Array(dim)
      for (let c = 0; c < dim; c++) {
        p[c] =
          0.5 *
          (2 * p1[c] +
            (p2[c] - p0[c]) * t +
            (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 +
            (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t3)
      }
      out.push(p)
    }
  }
  if (!closed) out.push([...points[n - 1]])
  return out
}

/** Signed distance (negative inside) to a closed 2D polygon given as [[x, y], ...]. */
export function polygonDistance(poly, x, y) {
  let d = Infinity
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const ax = poly[i][0]
    const ay = poly[i][1]
    const bx = poly[j][0]
    const by = poly[j][1]
    const ex = bx - ax
    const ey = by - ay
    const wx = x - ax
    const wy = y - ay
    const t = sat((wx * ex + wy * ey) / (ex * ex + ey * ey || 1))
    const dx = wx - ex * t
    const dy = wy - ey * t
    const q = dx * dx + dy * dy
    if (q < d) d = q
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside
  }
  return inside ? -Math.sqrt(d) : Math.sqrt(d)
}

/** sRGB hex or css string to linear rgb triple. */
export function linearColor(value) {
  let r = 1
  let g = 1
  let b = 1
  if (typeof value === 'number') {
    r = ((value >> 16) & 255) / 255
    g = ((value >> 8) & 255) / 255
    b = (value & 255) / 255
  } else if (typeof value === 'string') {
    let hex = value.trim().replace(/^#/, '')
    if (hex.length === 3 || hex.length === 4) hex = [...hex.slice(0, 3)].map(c => c + c).join('')
    const n = parseInt(hex.slice(0, 6), 16)
    if (/^[0-9a-f]{6}/i.test(hex) && Number.isFinite(n)) return linearColor(n)
    const m = /rgba?\(([^)]+)\)/i.exec(value)
    if (!m) return [0.5, 0.5, 0.5]
    const parts = m[1].split(/[\s,/]+/).map(Number)
    r = finite(parts[0]) / 255
    g = finite(parts[1]) / 255
    b = finite(parts[2]) / 255
  } else if (Array.isArray(value)) return value.slice(0, 3)
  const f = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))
  return [f(r), f(g), f(b)]
}
