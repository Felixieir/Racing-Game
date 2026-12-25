// Procedural texture synthesis into typed arrays. Everything tiles, nothing needs a DOM.
// Results are cached per module so a second scene starts instantly; GPU copies are per view.
import { clamp, hash3, lerp, makeRng, mod, sat, smooth } from './math.js'

const cache = new Map()
export function cached(key, build) {
  let hit = cache.get(key)
  if (!hit) cache.set(key, (hit = build()))
  return hit
}

/** Fast tileable value noise fbm, 0..1. period = lattice cells of the first octave. */
export function tileFbm(size, period, octaves, gain, seed) {
  const out = new Float32Array(size * size)
  let amp = 1
  let norm = 0
  const wx = new Float32Array(size)
  const ix = new Int32Array(size)
  for (let o = 0; o < octaves; o++) {
    const p = period << o
    if (p > size) break
    const lattice = new Float32Array(p * p)
    for (let y = 0; y < p; y++) for (let x = 0; x < p; x++) lattice[y * p + x] = hash3(x, y, seed + o * 101)
    for (let x = 0; x < size; x++) {
      const f = (x / size) * p
      ix[x] = Math.floor(f)
      const t = f - ix[x]
      wx[x] = t * t * t * (t * (t * 6 - 15) + 10)
    }
    const row = new Float32Array(p + 1)
    for (let y = 0; y < size; y++) {
      const y0 = ix[y]
      const y1 = (y0 + 1) % p
      const ty = wx[y]
      for (let x = 0; x < p; x++) row[x] = lattice[y0 * p + x] * (1 - ty) + lattice[y1 * p + x] * ty
      row[p] = row[0]
      const base = y * size
      for (let x = 0; x < size; x++) {
        const a = row[ix[x]]
        out[base + x] += amp * (a + (row[ix[x] + 1] - a) * wx[x])
      }
    }
    norm += amp
    amp *= gain
  }
  for (let i = 0; i < out.length; i++) out[i] /= norm
  return out
}
/** Stretches a field so that its values cover 0..1. */
export function normalize(f, lo = 0, hi = 1) {
  let a = Infinity
  let b = -Infinity
  for (let i = 0; i < f.length; i++) {
    if (f[i] < a) a = f[i]
    if (f[i] > b) b = f[i]
  }
  const k = (hi - lo) / (b - a || 1)
  for (let i = 0; i < f.length; i++) f[i] = lo + (f[i] - a) * k
  return f
}
export function field(size, fn) {
  const out = new Float32Array(size * size)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) out[y * size + x] = fn(x / size, y / size, y * size + x)
  return out
}
/**
 * Visits every texel with tileable Worley noise: fn(i, f1, f2, id). Feature points are
 * tabulated once, optional warp fields displace the lookup (in lattice cells).
 */
export function eachWorley(size, px, py, seed, fn, warpX = null, warpY = null, amount = 0) {
  // points with a border of one cell: no lookup has to wrap
  const W = px + 2
  const gx = new Float64Array(W * (py + 2))
  const gy = new Float64Array(W * (py + 2))
  const id = new Float32Array(W * (py + 2))
  for (let y = 0; y < py; y++) {
    for (let x = 0; x < px; x++) {
      const i = (y + 1) * W + x + 1
      gx[i] = Math.fround(hash3(x, y, seed))
      gy[i] = Math.fround(hash3(x, y, seed + 57))
      id[i] = hash3(x, y, seed + 131)
    }
  }
  for (let y = py + 1; y >= 0; y--) {
    for (let x = px + 1; x >= 0; x--) {
      const i = y * W + x
      const q = (((y + py - 1) % py) + 1) * W + ((x + px - 1) % px) + 1
      if (q === i) continue
      gx[i] = gx[q]
      gy[i] = gy[q]
      id[i] = id[q]
    }
  }
  for (let y = 0; y < py + 2; y++) {
    for (let x = 0; x < W; x++) {
      gx[y * W + x] += x - 1
      gy[y * W + x] += y - 1
    }
  }
  for (let y = 0, i = 0; y < size; y++) {
    for (let x = 0; x < size; x++, i++) {
      let u = (x / size) * px
      let v = (y / size) * py
      if (warpX) {
        u += (warpX[i] - 0.5) * amount * px
        v += (warpY[i] - 0.5) * amount * py
        if (u < 0 || u >= px) u -= Math.floor(u / px) * px
        if (v < 0 || v >= py) v -= Math.floor(v / py) * py
      }
      let f1 = 9
      let f2 = 9
      let best = 0
      let q = Math.min(v | 0, py - 1) * W + Math.min(u | 0, px - 1)
      for (let row = 0; row < 3; row++, q += W - 3) {
        for (let k = 0; k < 3; k++, q++) {
          const dx = gx[q] - u
          const dy = gy[q] - v
          const d = dx * dx + dy * dy
          if (d < f2) {
            if (d < f1) {
              f2 = f1
              f1 = d
              best = q
            } else f2 = d
          }
        }
      }
      fn(i, Math.sqrt(f1), Math.sqrt(f2), id[best])
    }
  }
}
export function tileWorley(size, period, seed, fn) {
  const out = new Float32Array(size * size)
  eachWorley(size, period, period, seed, (i, a, b, c) => (out[i] = fn(a, b, c)))
  return out
}
/** Samples a tileable field with wrapping bilinear filtering, uv in 0..1. */
export function sampleField(f, size, u, v) {
  const x = mod(u, 1) * size
  const y = mod(v, 1) * size
  const x0 = Math.floor(x) % size
  const y0 = Math.floor(y) % size
  const x1 = (x0 + 1) % size
  const y1 = (y0 + 1) % size
  const tx = x - Math.floor(x)
  const ty = y - Math.floor(y)
  return lerp(lerp(f[y0 * size + x0], f[y0 * size + x1], tx), lerp(f[y1 * size + x0], f[y1 * size + x1], tx), ty)
}
/** Fast wrapping bilinear lookup for power of two fields: at(u, v) with u, v in repetitions. */
export function tiled(data, size) {
  const m = size - 1
  const big = 4096 // keeps the float to int conversion positive
  return (u, v) => {
    const x = (u + big) * size
    const y = (v + big) * size
    const xi = Math.floor(x)
    const yi = Math.floor(y)
    const a = x - xi
    const b = y - yi
    const i0 = xi & m
    const i1 = (xi + 1) & m
    const j0 = (yi & m) * size
    const j1 = ((yi + 1) & m) * size
    const p = data[j0 + i0]
    const q = data[j1 + i0]
    const top = p + (data[j0 + i1] - p) * a
    return top + (q + (data[j1 + i1] - q) * a - top) * b
  }
}
/** Tangent space normals from a height field; strength is in texels of height. */
export function normals(height, size, strength) {
  const nx = new Float32Array(size * size)
  const ny = new Float32Array(size * size)
  for (let y = 0; y < size; y++) {
    const up = ((y + 1) % size) * size
    const dn = ((y - 1 + size) % size) * size
    const base = y * size
    for (let x = 0; x < size; x++) {
      const dx = (height[base + ((x + 1) % size)] - height[base + ((x - 1 + size) % size)]) * strength
      const dy = (height[up + x] - height[dn + x]) * strength
      const l = 1 / Math.sqrt(dx * dx + dy * dy + 1)
      nx[base + x] = -dx * l
      ny[base + x] = -dy * l
    }
  }
  return [nx, ny]
}
export const byte = v => (v <= 0 ? 0 : v >= 1 ? 255 : (v * 255 + 0.5) | 0)
/** Packs up to four 0..1 fields into RGBA8. */
export function pack(size, r, g, b, a) {
  const n = size * size
  const out = new Uint8Array(n * 4)
  for (let i = 0; i < n; i++) {
    out[i * 4] = byte(typeof r === 'number' ? r : r[i])
    out[i * 4 + 1] = byte(typeof g === 'number' ? g : g[i])
    out[i * 4 + 2] = byte(typeof b === 'number' ? b : b[i])
    out[i * 4 + 3] = byte(typeof a === 'number' ? a : a[i])
  }
  return out
}
const signed = f => f.map(v => v * 0.5 + 0.5)

/** General purpose noise: r/g broad fbm, b cellular, a fine grain. */
export const noiseTexture = () =>
  cached('noise', () => {
    const size = 256
    const r = normalize(tileFbm(size, 4, 6, 0.52, 11))
    const g = normalize(tileFbm(size, 4, 6, 0.52, 47))
    const b = normalize(tileWorley(size, 9, 5, f1 => 1 - f1))
    const a = field(size, (u, v, i) => hash3(i, 3, 9))
    return { size, data: pack(size, r, g, b, a), fields: { r, g, b, a } }
  })

/** Asphalt: rg normal, b albedo variation, a height (used for wetness and roughness). */
export const asphaltTexture = () =>
  cached('asphalt', () => {
    const size = 512
    const stones = new Float32Array(size * size)
    const tint = new Float32Array(size * size)
    eachWorley(size, 84, 84, 3, (i, f1, f2, id) => {
      stones[i] = (1 - smooth(0.05, 0.62, f1)) * (0.55 + id * 0.45)
      tint[i] = id
    })
    const fine = tileFbm(size, 64, 3, 0.6, 21)
    const broad = normalize(tileFbm(size, 3, 5, 0.55, 8))
    const height = new Float32Array(size * size)
    const albedo = new Float32Array(size * size)
    for (let i = 0; i < height.length; i++) {
      height[i] = stones[i] * 0.72 + fine[i] * 0.35 + broad[i] * 0.12
      const t = tint[i]
      const fleck = t > 0.93 ? 0.34 : t < 0.12 ? -0.16 : (t - 0.5) * 0.18
      albedo[i] = sat(0.46 + fleck * stones[i] + (fine[i] - 0.5) * 0.24 + (broad[i] - 0.5) * 0.2)
    }
    normalize(height)
    const [nx, ny] = normals(height, size, 2.6)
    return { size, data: pack(size, signed(nx), signed(ny), albedo, height) }
  })

/** Calm water ripples: rg normal, b foam noise, a height. */
export const waterTexture = () =>
  cached('water', () => {
    const size = 256
    const h = normalize(tileFbm(size, 5, 4, 0.46, 71))
    const h2 = normalize(tileFbm(size, 9, 4, 0.5, 72))
    const height = h.map((v, i) => Math.abs(v - 0.5) * -1.2 + h2[i] * 0.6)
    normalize(height)
    const [nx, ny] = normals(height, size, 5)
    const foam = normalize(tileWorley(size, 12, 14, (f1, f2) => smooth(0.02, 0.3, f2 - f1)))
    return { size, data: pack(size, signed(nx), signed(ny), foam, height) }
  })

/** Replaces the values of a field by their rank, so that all values 0..1 are equally frequent. */
function rank(f) {
  const count = new Uint32Array(4097)
  normalize(f)
  for (let i = 0; i < f.length; i++) count[Math.floor(f[i] * 4095) + 1]++
  for (let i = 1; i < count.length; i++) count[i] += count[i - 1]
  for (let i = 0; i < f.length; i++) {
    const k = Math.floor(f[i] * 4095)
    f[i] = lerp(count[k], count[k + 1], f[i] * 4095 - k) / f.length
  }
  return f
}
/**
 * Foam on water: a net of strands around open holes, r coarse, g fine. A threshold of 1 - c
 * leaves the share c of the surface white.
 */
export const laceTexture = () =>
  cached('lace', () => {
    const size = 256
    const wx = tileFbm(size, 5, 4, 0.55, 171)
    const wy = tileFbm(size, 5, 4, 0.55, 172)
    const net = (period, seed) => {
      const patch = tileFbm(size, 4, 5, 0.55, seed + 9)
      const out = new Float32Array(size * size)
      eachWorley(size, period, period, seed, (i, f1, f2) => (out[i] = 1 - (f2 - f1) * 1.5), wx, wy, 0.3)
      eachWorley(size, period * 2 + 3, period * 2 + 3, seed + 1, (i, f1, f2) => {
        out[i] = Math.max(out[i], 0.82 - (f2 - f1)) + (patch[i] - 0.5) * 0.9
      }, wx, wy, 0.3)
      return rank(out)
    }
    return { size, data: pack(size, net(7, 31), net(10, 47), new Float32Array(size * size), new Float32Array(size * size).fill(1)) }
  })

// --- terrain layers ----------------------------------------------------------
// Every layer yields linear-light style authored sRGB colour + height and normal/rough/ao.
const L = 256
const ramp = (stops, t) => {
  t = clamp(t, 0, 1) * (stops.length - 1)
  const i = Math.min(stops.length - 2, Math.floor(t))
  const k = t - i
  const a = stops[i]
  const b = stops[i + 1]
  return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)]
}
const hex = h => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255]

/** Blades and leaves as short strokes drawn with increasing height. */
function strokes(size, count, seed, { len = [8, 20], width = 1.1, lean = 6.28 }, height, tone) {
  const rand = makeRng(seed)
  for (let n = 0; n < count; n++) {
    let x = rand() * size
    let y = rand() * size
    const a = rand() * lean
    const l = lerp(len[0], len[1], rand())
    const t = rand()
    const top = 0.35 + 0.65 * (n / count)
    let dx = Math.cos(a)
    let dy = Math.sin(a)
    const bend = (rand() - 0.5) * 0.12
    for (let s = 0; s < l; s++) {
      const k = s / l
      const h = top * (0.45 + 0.55 * k)
      const w = width * (1 - k * 0.7)
      const r = Math.ceil(w)
      for (let j = -r; j <= r; j++) {
        for (let i = -r; i <= r; i++) {
          if (i * i + j * j > w * w + 0.3) continue
          const q = mod(Math.round(y) + j, size) * size + mod(Math.round(x) + i, size)
          if (height[q] < h) {
            height[q] = h
            tone[q] = t * 0.7 + k * 0.3
          }
        }
      }
      x += dx
      y += dy
      const c = dx - dy * bend
      dy += dx * bend
      dx = c
    }
  }
}

const layerBuilders = {
  grass(seed = 1, palette = [0x2a3519, 0x3d4a27, 0x536036, 0x6f744b, 0x8c8862]) {
    const P = palette.map(hex)
    const height = tileFbm(L, 16, 4, 0.5, seed).map(v => v * 0.25)
    // only fine structure: anything broader would show up as a repeated pattern on slopes
    const tone = tileFbm(L, 15, 4, 0.55, seed + 3)
    strokes(L, 4600, seed + 9, { len: [6, 16], width: 0.8 }, height, tone)
    const broad = normalize(tileFbm(L, 3, 4, 0.5, seed + 5))
    return finish(height, 2.2, 0.92, i => ramp(P, 0.1 + tone[i] * 0.62 + broad[i] * 0.1 + (height[i] - 0.5) * 0.25))
  },
  forest(seed = 2, palette = [0x2a2519, 0x3d3423, 0x54472b, 0x6a5b38, 0x4c5230]) {
    const P = palette.map(hex)
    const height = normalize(tileFbm(L, 8, 6, 0.55, seed)).map(v => v * 0.5)
    const tone = tileFbm(L, 8, 4, 0.5, seed + 3)
    strokes(L, 2800, seed + 9, { len: [5, 14], width: 0.75 }, height, tone)
    const moss = normalize(tileFbm(L, 4, 5, 0.55, seed + 5))
    const dark = P.slice(0, 4)
    return finish(height, 2.4, 0.95, i => {
      const c = ramp(dark, tone[i] * 0.8 + (height[i] - 0.4) * 0.4)
      const m = smooth(0.58, 0.8, moss[i])
      const g = P[4]
      return [lerp(c[0], g[0], m), lerp(c[1], g[1], m), lerp(c[2], g[2], m)]
    })
  },
  rock(seed = 3, palette = [0x4a4744, 0x6b6763, 0x8a857e, 0xa8a297]) {
    const P = palette.map(hex)
    const warp = tileFbm(L, 6, 5, 0.55, seed)
    const warp2 = tileFbm(L, 6, 5, 0.55, seed + 40)
    const cracks = new Float32Array(L * L)
    const facets = new Float32Array(L * L)
    eachWorley(L, 7, 4, seed + 2, (i, f1, f2, id) => {
      cracks[i] = smooth(0, 0.09, f2 - f1)
      facets[i] = (id - 0.5) * 0.7
    }, warp, warp2, 0.16)
    eachWorley(L, 21, 14, seed + 7, (i, f1, f2, id) => {
      cracks[i] = Math.min(cracks[i], 0.45 + 0.55 * smooth(0, 0.12, f2 - f1))
      facets[i] += (id - 0.5) * 0.35 - f1 * 0.35
    }, warp, warp2, 0.16)
    const fine = tileFbm(L, 32, 4, 0.6, seed + 11)
    const strata = tileFbm(L, 4, 6, 0.6, seed + 13)
    const height = facets.map((v, i) => 0.5 + v * 0.42 + (fine[i] - 0.5) * 0.34 + (strata[i] - 0.5) * 0.4)
    for (let i = 0; i < height.length; i++) height[i] *= 0.55 + 0.45 * cracks[i]
    normalize(height)
    return finish(height, 7.5, 0.86, i => {
      const c = ramp(P, 0.18 + strata[i] * 0.62 + (fine[i] - 0.5) * 0.5 + facets[i] * 0.22)
      const k = 0.66 + 0.34 * cracks[i]
      return [c[0] * k, c[1] * k, c[2] * k]
    })
  },
  gravel(seed = 4, palette = [0x55504a, 0x77716a, 0x98918a, 0xb4ada3]) {
    const P = palette.map(hex)
    const height = new Float32Array(L * L)
    const tone = new Float32Array(L * L)
    for (const [period, amp, s] of [
      [13, 1, 0],
      [29, 0.72, 5],
      [61, 0.45, 9]
    ]) {
      eachWorley(L, period, period, seed + s, (i, f1, f2, id) => {
        if (id < 0.35 && period < 40) return
        const h = amp * Math.sqrt(Math.max(0, 1 - (f1 / (0.38 + id * 0.2)) ** 2))
        if (h > height[i]) {
          height[i] = h
          tone[i] = id
        }
      })
    }
    const fine = tileFbm(L, 64, 3, 0.6, seed + 11)
    for (let i = 0; i < height.length; i++) height[i] = height[i] * 0.86 + fine[i] * 0.14
    return finish(height, 5, 0.9, i => {
      const c = ramp(P, tone[i] * 0.75 + (fine[i] - 0.5) * 0.6 + 0.1)
      const k = 0.5 + 0.5 * smooth(0.02, 0.4, height[i])
      return [c[0] * k, c[1] * k, c[2] * k]
    })
  },
  snow(seed = 5, palette = [0xcfdcec, 0xe4ecf6, 0xf5f8fc, 0xffffff]) {
    const P = palette.map(hex)
    const a = normalize(tileFbm(L, 4, 5, 0.45, seed))
    const b = tileFbm(L, 32, 4, 0.6, seed + 3)
    const height = a.map((v, i) => v * 0.8 + b[i] * 0.2)
    return finish(height, 3, 0.55, i => ramp(P, 0.3 + height[i] * 0.7))
  },
  sand(seed = 6, palette = [0xa8875c, 0xc4a272, 0xd9bb8b, 0xe8d0a6]) {
    const P = palette.map(hex)
    const warp = tileFbm(L, 4, 4, 0.5, seed)
    const fine = tileFbm(L, 64, 3, 0.7, seed + 3)
    const height = field(L, (u, v, i) => 0.5 + 0.32 * Math.sin((v * 16 + (warp[i] - 0.5) * 5) * 6.28318) + (fine[i] - 0.5) * 0.5)
    normalize(height)
    return finish(height, 2.2, 0.93, i => ramp(P, 0.25 + height[i] * 0.4 + (fine[i] - 0.5) * 0.8))
  },
  /** Trodden beach sand: soft dents, fine grain and a few shell fragments. */
  beach(seed = 9, palette = [0xb59c76, 0xcdb68e, 0xdfcba5, 0xeedfc0]) {
    const P = palette.map(hex)
    const broad = normalize(tileFbm(L, 3, 4, 0.5, seed))
    const dents = normalize(tileFbm(L, 11, 3, 0.45, seed + 3))
    const grain = field(L, (u, v, i) => hash3(i, seed, 5))
    const shell = new Float32Array(L * L)
    eachWorley(L, 38, 38, seed + 5, (i, f1, f2, id) => (shell[i] = id > 0.95 ? smooth(0.2, 0.1, f1) : 0))
    const height = broad.map((v, i) => v * 0.5 + dents[i] * 0.42 + grain[i] * 0.05 + shell[i] * 0.06)
    return finish(height, 2.6, 0.92, i => ramp(P, 0.34 + broad[i] * 0.14 + dents[i] * 0.18 + (grain[i] - 0.5) * 0.3 + shell[i] * 0.3))
  },
  /** Dry soil with scattered small stones, for the edges of roads. */
  grit(seed = 10, palette = [0x85704f, 0xa38b67, 0xbda582, 0xd6c4a2]) {
    const P = palette.map(hex)
    const soil = normalize(tileFbm(L, 5, 6, 0.6, seed))
    const grain = field(L, (u, v, i) => hash3(i, seed, 5))
    const stone = new Float32Array(L * L)
    const tone = new Float32Array(L * L)
    for (const [period, rare, amp] of [
      [26, 0.86, 1],
      [47, 0.72, 0.7],
      [82, 0.55, 0.45]
    ]) {
      eachWorley(L, period, period, seed + period, (i, f1, f2, id) => {
        const h = id > rare ? amp * Math.sqrt(Math.max(0, 1 - (f1 / 0.42) ** 2)) : 0
        if (h > stone[i]) {
          stone[i] = h
          tone[i] = (id - rare) / (1 - rare)
        }
      })
    }
    const height = soil.map((v, i) => v * 0.3 + grain[i] * 0.05 + stone[i] * 0.6)
    normalize(height)
    return finish(height, 3.4, 0.92, i => {
      const k = smooth(0, 0.3, stone[i])
      return ramp(P, lerp(0.16 + soil[i] * 0.5 + (grain[i] - 0.5) * 0.24, 0.3 + tone[i] * 0.7, k))
    })
  },
  strata(seed = 7, palette = [0x6e2f1c, 0x94452a, 0xb8613a, 0xd08a5c, 0xe0ab80]) {
    const P = palette.map(hex)
    const warp = tileFbm(L, 4, 5, 0.55, seed)
    const fine = tileFbm(L, 32, 4, 0.62, seed + 3)
    const bandNoise = makeRng(seed + 5)
    const bands = Float32Array.from({ length: 64 }, () => bandNoise())
    const layer = new Float32Array(L * L)
    const height = field(L, (u, v, i) => {
      const t = mod(v * 16 + (warp[i] - 0.5) * 2.4, 16) * 4
      const k = Math.floor(t)
      const f = t - k
      const b = lerp(bands[k % 64], bands[(k + 1) % 64], smooth(0.72, 1, f))
      layer[i] = b
      return b * 0.62 + fine[i] * 0.5
    })
    normalize(height)
    return finish(height, 6, 0.9, i => ramp(P, layer[i] * 0.72 + (fine[i] - 0.5) * 0.55 + 0.14))
  },
  concrete(seed = 8, palette = [0x6d6d6c, 0x868583, 0x9c9a96, 0xb0aea8]) {
    const P = palette.map(hex)
    const a = normalize(tileFbm(L, 4, 6, 0.6, seed))
    const fine = tileFbm(L, 64, 3, 0.7, seed + 3)
    const pits = tileWorley(L, 40, seed, (f1, f2, id) => (id > 0.7 ? smooth(0.05, 0.22, f1) : 1))
    const height = a.map((v, i) => (0.6 + v * 0.2 + (fine[i] - 0.5) * 0.25) * (0.7 + 0.3 * pits[i]))
    return finish(height, 2, 0.85, i => ramp(P, a[i] * 0.7 + (fine[i] - 0.5) * 0.5 + 0.15))
  }
}
function finish(height, strength, rough, colour) {
  const n = L * L
  const albedo = new Uint8Array(n * 4)
  const detail = new Uint8Array(n * 4)
  const [nx, ny] = normals(height, L, strength)
  for (let i = 0; i < n; i++) {
    const c = colour(i)
    albedo[i * 4] = byte(c[0])
    albedo[i * 4 + 1] = byte(c[1])
    albedo[i * 4 + 2] = byte(c[2])
    albedo[i * 4 + 3] = byte(height[i])
    detail[i * 4] = byte(nx[i] * 0.5 + 0.5)
    detail[i * 4 + 1] = byte(ny[i] * 0.5 + 0.5)
    detail[i * 4 + 2] = byte(rough + (0.5 - height[i]) * 0.12)
    detail[i * 4 + 3] = byte(0.45 + 0.55 * smooth(0, 0.55, height[i]))
  }
  return { albedo, detail }
}

/** Builds (or returns the cached) terrain layer. */
export const terrainLayer = (name, seed, palette) =>
  cached(`layer:${name}:${seed}:${palette ? palette.join() : ''}`, () => layerBuilders[name](seed, palette))
export const TERRAIN_LAYER_SIZE = L
