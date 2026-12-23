// Procedural texture synthesis into typed arrays. Everything tiles, nothing needs a DOM.
// Results are cached per module so a second scene starts instantly; GPU copies are per view.
import { clamp, hash3, lerp, makeRng, mod, sat, smooth, worley } from './math.js'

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
export function tileWorley(size, period, seed, fn) {
  const out = new Float32Array(size * size)
  const w = [0, 0, 0]
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      worley((x / size) * period, (y / size) * period, period, seed, w)
      out[y * size + x] = fn(w[0], w[1], w[2])
    }
  }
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
    const stones = tileWorley(size, 84, 3, (f1, f2, id) => {
      const dome = 1 - smooth(0.05, 0.62, f1)
      return dome * (0.55 + id * 0.45)
    })
    const tint = tileWorley(size, 84, 3, (f1, f2, id) => id)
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

// --- terrain layers ----------------------------------------------------------
// Every layer yields linear-light style authored sRGB colour + height and normal/rough/ao.
const L = 512
const ramp = (stops, t) => {
  t = clamp(t, 0, 1) * (stops.length - 1)
  const i = Math.min(stops.length - 2, Math.floor(t))
  const k = t - i
  const a = stops[i]
  const b = stops[i + 1]
  return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)]
}
const hex = h => [(h >> 16) & 255, (h >> 8) & 255, h & 255].map(v => v / 255)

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
  grass(seed = 1, palette = [0x2f3d17, 0x48591f, 0x64752c, 0x879143, 0xa3a35a]) {
    const height = tileFbm(L, 16, 4, 0.5, seed).map(v => v * 0.25)
    const tone = tileFbm(L, 8, 4, 0.5, seed + 3)
    strokes(L, 15000, seed + 9, { len: [7, 19], width: 0.9 }, height, tone)
    const broad = normalize(tileFbm(L, 3, 4, 0.5, seed + 5))
    return finish(height, 2.2, 0.92, i => ramp(palette.map(hex), tone[i] * 0.62 + broad[i] * 0.3 + (height[i] - 0.5) * 0.25))
  },
  forest(seed = 2, palette = [0x241a10, 0x3a2a19, 0x523b22, 0x6b4d2c, 0x4e4a24]) {
    const height = normalize(tileFbm(L, 8, 6, 0.55, seed)).map(v => v * 0.5)
    const tone = tileFbm(L, 8, 4, 0.5, seed + 3)
    strokes(L, 9000, seed + 9, { len: [5, 17], width: 0.8 }, height, tone)
    const moss = normalize(tileFbm(L, 4, 5, 0.55, seed + 5))
    return finish(height, 2.4, 0.95, i => {
      const c = ramp(palette.slice(0, 4).map(hex), tone[i] * 0.8 + (height[i] - 0.4) * 0.4)
      const m = smooth(0.58, 0.8, moss[i])
      const g = hex(palette[4])
      return [lerp(c[0], g[0], m), lerp(c[1], g[1], m), lerp(c[2], g[2], m)]
    })
  },
  rock(seed = 3, palette = [0x4a4744, 0x6b6763, 0x8a857e, 0xa8a297]) {
    const warp = tileFbm(L, 6, 5, 0.55, seed)
    const warp2 = tileFbm(L, 6, 5, 0.55, seed + 40)
    const cracks = new Float32Array(L * L)
    const facets = new Float32Array(L * L)
    const w = [0, 0, 0]
    for (let y = 0; y < L; y++) {
      for (let x = 0; x < L; x++) {
        const i = y * L + x
        const u = x / L + (warp[i] - 0.5) * 0.16
        const v = y / L + (warp2[i] - 0.5) * 0.16
        worley(u * 7, v * 4, 28, seed + 2, w)
        const c1 = smooth(0, 0.09, w[1] - w[0])
        const tilt = (w[2] - 0.5) * 0.7
        worley(u * 21 + 3, v * 14, 84, seed + 7, w)
        const c2 = smooth(0, 0.12, w[1] - w[0])
        cracks[i] = Math.min(c1, 0.45 + 0.55 * c2)
        facets[i] = tilt + (w[2] - 0.5) * 0.35 - w[0] * 0.35
      }
    }
    // the lattice above does not tile perfectly, cross fade the seams
    seamless(cracks, L)
    seamless(facets, L)
    const fine = tileFbm(L, 32, 4, 0.6, seed + 11)
    const strata = tileFbm(L, 4, 6, 0.6, seed + 13)
    const height = facets.map((v, i) => 0.5 + v * 0.42 + (fine[i] - 0.5) * 0.34 + (strata[i] - 0.5) * 0.4)
    for (let i = 0; i < height.length; i++) height[i] *= 0.35 + 0.65 * cracks[i]
    normalize(height)
    return finish(height, 7.5, 0.86, i => {
      const c = ramp(palette.map(hex), 0.18 + strata[i] * 0.62 + (fine[i] - 0.5) * 0.5 + facets[i] * 0.22)
      const k = 0.45 + 0.55 * cracks[i]
      return [c[0] * k, c[1] * k, c[2] * k]
    })
  },
  gravel(seed = 4, palette = [0x55504a, 0x77716a, 0x98918a, 0xb4ada3]) {
    const height = new Float32Array(L * L)
    const tone = new Float32Array(L * L)
    for (const [period, amp, s] of [
      [13, 1, 0],
      [29, 0.72, 5],
      [61, 0.45, 9]
    ]) {
      const w = [0, 0, 0]
      for (let y = 0; y < L; y++) {
        for (let x = 0; x < L; x++) {
          worley((x / L) * period, (y / L) * period, period, seed + s, w)
          if (w[2] < 0.35 && period < 40) continue
          const h = amp * Math.sqrt(Math.max(0, 1 - (w[0] / (0.38 + w[2] * 0.2)) ** 2))
          const i = y * L + x
          if (h > height[i]) {
            height[i] = h
            tone[i] = w[2]
          }
        }
      }
    }
    const fine = tileFbm(L, 64, 3, 0.6, seed + 11)
    for (let i = 0; i < height.length; i++) height[i] = height[i] * 0.86 + fine[i] * 0.14
    return finish(height, 5, 0.9, i => {
      const c = ramp(palette.map(hex), tone[i] * 0.75 + (fine[i] - 0.5) * 0.6 + 0.1)
      const k = 0.5 + 0.5 * smooth(0.02, 0.4, height[i])
      return [c[0] * k, c[1] * k, c[2] * k]
    })
  },
  snow(seed = 5, palette = [0xcfdcec, 0xe4ecf6, 0xf5f8fc, 0xffffff]) {
    const a = normalize(tileFbm(L, 4, 5, 0.45, seed))
    const b = tileFbm(L, 32, 4, 0.6, seed + 3)
    const height = a.map((v, i) => v * 0.8 + b[i] * 0.2)
    return finish(height, 3, 0.55, i => ramp(palette.map(hex), 0.3 + height[i] * 0.7))
  },
  sand(seed = 6, palette = [0xa8875c, 0xc4a272, 0xd9bb8b, 0xe8d0a6]) {
    const warp = tileFbm(L, 4, 4, 0.5, seed)
    const fine = tileFbm(L, 64, 3, 0.7, seed + 3)
    const height = field(L, (u, v, i) => 0.5 + 0.32 * Math.sin((v * 16 + (warp[i] - 0.5) * 5) * 6.28318) + (fine[i] - 0.5) * 0.5)
    normalize(height)
    return finish(height, 2.2, 0.93, i => ramp(palette.map(hex), 0.25 + height[i] * 0.4 + (fine[i] - 0.5) * 0.8))
  },
  strata(seed = 7, palette = [0x6e2f1c, 0x94452a, 0xb8613a, 0xd08a5c, 0xe0ab80]) {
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
    return finish(height, 6, 0.9, i => ramp(palette.map(hex), layer[i] * 0.72 + (fine[i] - 0.5) * 0.55 + 0.14))
  },
  concrete(seed = 8, palette = [0x6d6d6c, 0x868583, 0x9c9a96, 0xb0aea8]) {
    const a = normalize(tileFbm(L, 4, 6, 0.6, seed))
    const fine = tileFbm(L, 64, 3, 0.7, seed + 3)
    const pits = tileWorley(L, 40, seed, (f1, f2, id) => (id > 0.7 ? smooth(0.05, 0.22, f1) : 1))
    const height = a.map((v, i) => (0.6 + v * 0.2 + (fine[i] - 0.5) * 0.25) * (0.7 + 0.3 * pits[i]))
    return finish(height, 2, 0.85, i => ramp(palette.map(hex), a[i] * 0.7 + (fine[i] - 0.5) * 0.5 + 0.15))
  }
}
function seamless(f, size) {
  const m = size >> 3
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < m; x++) {
      const t = smooth(0, 1, 0.5 + (0.5 * x) / m)
      const a = y * size + x
      const b = y * size + size - 1 - x
      const mean = (f[a] + f[b]) / 2
      f[a] = lerp(mean, f[a], t * 2 - 1)
      f[b] = lerp(mean, f[b], t * 2 - 1)
    }
  }
  for (let x = 0; x < size; x++) {
    for (let y = 0; y < m; y++) {
      const t = smooth(0, 1, 0.5 + (0.5 * y) / m)
      const a = y * size + x
      const b = (size - 1 - y) * size + x
      const mean = (f[a] + f[b]) / 2
      f[a] = lerp(mean, f[a], t * 2 - 1)
      f[b] = lerp(mean, f[b], t * 2 - 1)
    }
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
