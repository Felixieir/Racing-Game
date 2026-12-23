// Small dependency free maths toolbox shared by every graphics module.
export const TAU = Math.PI * 2
export const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x)
export const sat = x => (x < 0 ? 0 : x > 1 ? 1 : x)
export const lerp = (a, b, t) => a + (b - a) * t
export const unlerp = (a, b, x) => (x - a) / (b - a)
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

/** Gradient noise with optional integer period so results can tile. */
export function makeNoise(seed = 1) {
  const rand = makeRng(seed)
  const perm = new Uint8Array(512)
  const p = Uint8Array.from({ length: 256 }, (_, i) => i)
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    const t = p[i]
    p[i] = p[j]
    p[j] = t
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255]
  const gx = new Float32Array(256)
  const gy = new Float32Array(256)
  for (let i = 0; i < 256; i++) {
    const a = (i / 256) * TAU
    gx[i] = Math.cos(a) * 1.5
    gy[i] = Math.sin(a) * 1.5
  }
  /** 2D Perlin noise, roughly -1..1. period 0 disables tiling. */
  function n2(x, y, period = 0) {
    let xi = Math.floor(x)
    let yi = Math.floor(y)
    const xf = x - xi
    const yf = y - yi
    let xj = xi + 1
    let yj = yi + 1
    if (period) {
      xi = mod(xi, period)
      yi = mod(yi, period)
      xj = mod(xj, period)
      yj = mod(yj, period)
    }
    xi &= 255
    yi &= 255
    xj &= 255
    yj &= 255
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10)
    const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10)
    const a = perm[perm[xi] + yi]
    const b = perm[perm[xj] + yi]
    const c = perm[perm[xi] + yj]
    const d = perm[perm[xj] + yj]
    const x1 = lerp(gx[a] * xf + gy[a] * yf, gx[b] * (xf - 1) + gy[b] * yf, u)
    const x2 = lerp(gx[c] * xf + gy[c] * (yf - 1), gx[d] * (xf - 1) + gy[d] * (yf - 1), u)
    return x1 + (x2 - x1) * v
  }
  function fbm(x, y, octaves = 4, lacunarity = 2, gain = 0.5, period = 0) {
    let sum = 0
    let amp = 1
    let norm = 0
    for (let o = 0; o < octaves; o++) {
      sum += amp * n2(x + o * 17.13 * (period ? 0 : 1), y - o * 9.71 * (period ? 0 : 1), period)
      norm += amp
      amp *= gain
      x *= lacunarity
      y *= lacunarity
      period *= lacunarity
    }
    return sum / norm
  }
  /** Ridged multifractal, 0..1 with sharp crests near 1. */
  function ridge(x, y, octaves = 5, lacunarity = 2.05, gain = 0.5) {
    let sum = 0
    let amp = 0.5
    let prev = 1
    let norm = 0
    for (let o = 0; o < octaves; o++) {
      let n = 1 - Math.abs(n2(x + o * 31.7, y + o * 11.3))
      n *= n
      sum += n * amp * prev
      norm += amp
      prev = sat(n * 1.4)
      amp *= gain
      x *= lacunarity
      y *= lacunarity
    }
    return sum / norm
  }
  return { n2, fbm, ridge }
}

/** Tileable Worley noise: returns [f1, f2, cellId] for a point in a period x period lattice. */
export function worley(x, y, period, seed, out = [0, 0, 0]) {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  let f1 = 9
  let f2 = 9
  let id = 0
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const cx = xi + i
      const cy = yi + j
      const hx = mod(cx, period)
      const hy = mod(cy, period)
      const px = cx + hash3(hx, hy, seed) - x
      const py = cy + hash3(hx, hy, seed + 57) - y
      const d = px * px + py * py
      if (d < f1) {
        f2 = f1
        f1 = d
        id = hash3(hx, hy, seed + 131)
      } else if (d < f2) f2 = d
    }
  }
  out[0] = Math.sqrt(f1)
  out[1] = Math.sqrt(f2)
  out[2] = id
  return out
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

/** Unsigned distance to an open polyline. */
export function polylineDistance(line, x, y) {
  let d = Infinity
  for (let i = 0; i < line.length - 1; i++) {
    const ax = line[i][0]
    const ay = line[i][1]
    const ex = line[i + 1][0] - ax
    const ey = line[i + 1][1] - ay
    const t = sat(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1))
    const dx = x - ax - ex * t
    const dy = y - ay - ey * t
    const q = dx * dx + dy * dy
    if (q < d) d = q
  }
  return Math.sqrt(d)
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
export const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
export const scale3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k]
