// Procedural vegetation: a painted foliage atlas, plant meshes made of folded branch cards
// and software rendered impostors that carry colour, normals and occlusion.
import { catmull, clamp, lerp, makeRng, sat, smooth, TAU } from '../core/math.js'
import { cached, normalize, tileFbm } from '../core/texgen.js'

// --- painting ------------------------------------------------------------------------------
const CELL = 256
const COLS = 4
const ROWS = 2
// slots are shared by foliage that never grows in the same world
export const LEAF = { spruce: 0, larch: 1, leaves: 2, bark: 3, grass: 4, flowers: 5, palm: 6, shrub: 7, fan: 0, agave: 1, rings: 2, needle: 4, blossom: 5 }

class Sheet {
  constructor(size) {
    this.size = size
    this.rgb = new Float32Array(size * size * 3)
    this.a = new Float32Array(size * size)
  }
  /** Tapered line with soft edges, drawn over what is already there. */
  stroke(x0, y0, x1, y1, w0, w1, c) {
    const { size, rgb, a } = this
    const m = Math.max(w0, w1) / 2 + 1
    const ax = Math.max(0, Math.floor(Math.min(x0, x1) - m))
    const bx = Math.min(size - 1, Math.ceil(Math.max(x0, x1) + m))
    const ay = Math.max(0, Math.floor(Math.min(y0, y1) - m))
    const by = Math.min(size - 1, Math.ceil(Math.max(y0, y1) + m))
    const ex = x1 - x0
    const ey = y1 - y0
    const l = 1 / (ex * ex + ey * ey || 1)
    for (let y = ay; y <= by; y++) {
      for (let x = ax; x <= bx; x++) {
        const px = x + 0.5 - x0
        const py = y + 0.5 - y0
        const t = clamp((px * ex + py * ey) * l, 0, 1)
        const dx = px - ex * t
        const dy = py - ey * t
        const k = sat((w0 + (w1 - w0) * t) / 2 + 0.5 - Math.sqrt(dx * dx + dy * dy))
        if (k <= 0) continue
        const i = y * size + x
        rgb[i * 3] += (c[0] - rgb[i * 3]) * k
        rgb[i * 3 + 1] += (c[1] - rgb[i * 3 + 1]) * k
        rgb[i * 3 + 2] += (c[2] - rgb[i * 3 + 2]) * k
        a[i] += (1 - a[i]) * k
      }
    }
  }
  /** Leaf blade: ellipse with a bright rib. */
  leaf(x, y, angle, length, width, c) {
    const dx = Math.cos(angle)
    const dy = Math.sin(angle)
    this.stroke(x, y, x + dx * length, y + dy * length, width, width * 0.35, c)
    this.stroke(x, y, x + dx * length * 0.8, y + dy * length * 0.8, 1, 0.5, c.map(v => v * 1.25))
  }
}
const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k]
const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]

/** Needle covered twigs along a stem from the left edge to the right. */
function conifer(sheet, rand, { dark, light, wood, twigs, needle, spread, reach }) {
  const S = sheet.size
  const mid = S / 2
  const list = []
  for (let i = 0; i < twigs; i++) {
    const t = (i + 0.4) / twigs
    for (const side of [-1, 1]) {
      const x = 6 + t * (S - 34)
      const l = reach * S * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, 0.18 + t * 0.82))) * (0.78 + rand() * 0.4) * (1 - t * 0.35)
      const a = side * lerp(1.15, 0.62, t) + (rand() - 0.5) * 0.24
      list.push([x + rand() * 5, mid, x + Math.cos(a) * l, mid + Math.sin(a) * l, t])
    }
  }
  list.push([2, mid, S - 14, mid, 0.6])
  for (const pass of [0, 1]) {
    for (const [x0, y0, x1, y1, t] of list) {
      if (!pass) {
        sheet.stroke(x0, y0, x1, y1, 3.2, 1.4, wood)
        continue
      }
      const l = Math.hypot(x1 - x0, y1 - y0)
      const n = Math.round(l * spread)
      const a = Math.atan2(y1 - y0, x1 - x0)
      for (let k = 0; k < n; k++) {
        const q = (k + rand()) / n
        const side = k % 2 ? 1 : -1
        const b = a + side * (0.55 + rand() * 0.5) * (1 - q * 0.45)
        const len = needle * (0.7 + rand() * 0.6) * (1 - q * 0.25)
        const px = x0 + (x1 - x0) * q
        const py = y0 + (y1 - y0) * q
        const c = mixc(dark, light, sat(rand() * 0.55 + q * 0.45 + (t - 0.5) * 0.3))
        sheet.stroke(px, py, px + Math.cos(b) * len, py + Math.sin(b) * len, 1.9, 0.8, c)
      }
    }
  }
}

const PAINT = {
  spruce(s, rand) {
    conifer(s, rand, { dark: [0.07, 0.115, 0.055], light: [0.25, 0.335, 0.155], wood: [0.2, 0.14, 0.09], twigs: 11, needle: 13, spread: 0.62, reach: 0.44 })
  },
  larch(s, rand) {
    conifer(s, rand, { dark: [0.16, 0.2, 0.07], light: [0.43, 0.47, 0.2], wood: [0.25, 0.18, 0.12], twigs: 9, needle: 11, spread: 0.36, reach: 0.42 })
  },
  leaves(s, rand) {
    const S = s.size
    for (let i = 0; i < 17; i++) {
      const a = rand() * TAU
      s.stroke(S / 2, S / 2, S / 2 + Math.cos(a) * S * 0.38, S / 2 + Math.sin(a) * S * 0.38, 2.4, 1, [0.2, 0.16, 0.11])
    }
    for (let i = 0; i < 300; i++) {
      const a = rand() * TAU
      const r = Math.sqrt(rand()) * S * 0.42
      const t = i / 300
      const c = mixc([0.13, 0.2, 0.07], [0.42, 0.52, 0.2], sat(t * 0.75 + rand() * 0.35))
      s.leaf(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r, a + (rand() - 0.5) * 2.2, 13 + rand() * 9, 8 + rand() * 4, c)
    }
  },
  bark(s, rand) {
    const S = s.size
    s.a.fill(1)
    const f = normalize(tileFbm(S, 8, 5, 0.6, 91))
    for (let i = 0; i < S * S; i++) {
      const c = mixc([0.17, 0.13, 0.1], [0.36, 0.3, 0.25], f[i])
      s.rgb.set(c, i * 3)
    }
    for (let i = 0; i < 260; i++) {
      const x = rand() * S
      const y = rand() * S
      const l = 14 + rand() * 40
      s.stroke(x, y, x + (rand() - 0.5) * 7, y + l, 1.2 + rand() * 3, 0.6, shade([0.3, 0.25, 0.2], 0.25 + rand() * 1.1))
    }
  },
  grass(s, rand) {
    const S = s.size
    for (let i = 0; i < 95; i++) {
      const x = S * (0.12 + 0.76 * rand())
      const h = S * (0.35 + 0.6 * rand()) * (1 - Math.abs(x / S - 0.5) * 0.7)
      const lean = (rand() - 0.5) * 0.7 + (x / S - 0.5) * 0.9
      const c = mixc([0.17, 0.24, 0.08], [0.48, 0.52, 0.24], rand())
      let px = x
      let py = S
      for (let k = 1; k <= 5; k++) {
        const t = k / 5
        const nx = x + lean * h * t * t
        const ny = S - h * (t - 0.12 * t * t)
        s.stroke(px, py, nx, ny, lerp(5, 1.2, (k - 1) / 5), lerp(5, 1.2, t), shade(c, 0.55 + 0.6 * t))
        px = nx
        py = ny
      }
    }
  },
  flowers(s, rand) {
    PAINT.grass(s, rand)
    const S = s.size
    const tones = [[0.95, 0.93, 0.85], [0.95, 0.75, 0.15], [0.55, 0.42, 0.85], [0.92, 0.9, 0.95]]
    for (let i = 0; i < 26; i++) {
      const x = S * (0.15 + 0.7 * rand())
      const y = S * (0.12 + 0.5 * rand())
      const c = tones[i % 4]
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * TAU
        s.stroke(x, y, x + Math.cos(a) * 6, y + Math.sin(a) * 6, 4.4, 3, shade(c, 0.85 + rand() * 0.2))
      }
      s.stroke(x - 1, y, x + 1, y, 4, 4, [0.7, 0.5, 0.1])
    }
  },
  palm(s, rand) {
    const S = s.size
    const mid = S / 2
    for (let i = 0; i < 58; i++) {
      const t = (i + 0.5) / 58
      const x = 8 + t * (S - 30)
      for (const side of [-1, 1]) {
        const l = S * 0.44 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.86)) * (0.85 + rand() * 0.25)
        const a = side * lerp(1.2, 0.45, t)
        const c = mixc([0.13, 0.22, 0.07], [0.4, 0.47, 0.19], rand() * 0.7 + (side > 0 ? 0.25 : 0))
        s.stroke(x, mid, x + Math.cos(a) * l, mid + Math.sin(a) * l, 4.6, 1, c)
      }
    }
    s.stroke(0, mid, S - 12, mid, 5, 2, [0.42, 0.4, 0.2])
  },
  /** Fan palm leaf: stalk from the left edge, blades radiate from its end and split at the tips. */
  fan(s, rand) {
    const S = s.size
    const mid = S / 2
    const c0 = 66
    for (const pass of [0, 1]) {
      for (let i = 0; i < 38; i++) {
        const t = (i + 0.5) / 38
        const a = lerp(-1.62, 1.62, pass ? t : (i * 0.618) % 1)
        const l = Math.min(S - c0 - 8, (mid - 5) / Math.max(0.1, Math.abs(Math.sin(a)))) * (0.86 + rand() * 0.14) * lerp(1, 0.72, Math.abs(a) / 1.62)
        const c = mixc([0.12, 0.19, 0.07], [0.46, 0.52, 0.22], sat(rand() * 0.6 + pass * 0.3))
        const [x, y] = [c0 + Math.cos(a) * l * 0.66, mid + Math.sin(a) * l * 0.66]
        s.stroke(c0, mid, x, y, pass ? 3 : 9, pass ? 6 : 12, c)
        for (const d of [-0.09, 0.09]) s.stroke(x, y, c0 + Math.cos(a + d) * l, mid + Math.sin(a + d) * l, 5, 0.8, shade(c, 1.12))
      }
    }
    s.stroke(0, mid, c0 + 12, mid, 6, 4, [0.4, 0.4, 0.2])
  },
  /** Bark of palms: pale, with the scars of old leaves as rings. */
  rings(s, rand) {
    const S = s.size
    s.a.fill(1)
    const f = normalize(tileFbm(S, 8, 5, 0.6, 77))
    for (let i = 0; i < S * S; i++) s.rgb.set(mixc([0.3, 0.26, 0.21], [0.56, 0.51, 0.43], f[i]), i * 3)
    for (let y = 0; y < S; y += 9 + rand() * 9) {
      const c = shade([0.33, 0.28, 0.22], 0.5 + rand() * 0.6)
      let py = y
      for (let x = 0; x < S; x += 16) {
        const ny = y + (rand() - 0.5) * 5
        s.stroke(x, py, x + 16, ny, 1.4 + rand() * 1.8, 1.4, c)
        py = ny
      }
    }
    for (let i = 0; i < 120; i++) {
      const [x, y] = [rand() * S, rand() * S]
      s.stroke(x, y, x + (rand() - 0.5) * 3, y + 6 + rand() * 16, 1.4, 0.6, shade([0.4, 0.35, 0.29], 0.45 + rand()))
    }
  },
  /** One fleshy blade with pale margins, tip to the right. */
  agave(s) {
    const S = s.size
    const mid = S / 2
    for (let i = 0; i <= 60; i++) {
      const q = (i / 60) * 2 - 1
      const k = Math.abs(q)
      const x1 = lerp(S - 8, S * 0.3, k ** 1.9)
      const c = mixc(mixc([0.27, 0.37, 0.31], [0.44, 0.55, 0.47], 1 - k * 1.1), [0.66, 0.66, 0.42], smooth(0.7, 0.82, k))
      s.stroke(0, mid + q * S * 0.27, x1, mid + q * S * 0.03, 6, 2.4, c)
    }
    s.stroke(S - 26, mid, S - 3, mid, 4, 1, [0.16, 0.1, 0.06])
  },
  /** Bundles of needles for pines and cypresses. */
  needle(s, rand) {
    const S = s.size
    for (let i = 0; i < 120; i++) {
      const t = i / 120
      const b = rand() * TAU
      const r = Math.sqrt(rand()) * S * 0.36
      const x = S / 2 + Math.cos(b) * r
      const y = S / 2 + Math.sin(b) * r
      const base = mixc([0.055, 0.085, 0.045], [0.25, 0.32, 0.14], sat(t * 0.8 + rand() * 0.25))
      for (let k = 0; k < 17; k++) {
        const a = b + (rand() - 0.5) * 3.4
        const l = 15 + rand() * 15
        s.stroke(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, 2.6, 0.9, shade(base, 0.75 + rand() * 0.5))
      }
    }
  },
  /** Bougainvillea: papery bracts over a few green leaves. */
  blossom(s, rand) {
    const S = s.size
    for (let i = 0; i < 420; i++) {
      const a = rand() * TAU
      const r = Math.sqrt(rand()) * S * 0.42
      const t = i / 420
      const c = rand() < 0.5 ? mixc([0.12, 0.19, 0.07], [0.36, 0.44, 0.2], rand()) : mixc([0.36, 0.08, 0.24], [0.74, 0.33, 0.55], sat(t * 0.6 + rand() * 0.4))
      s.leaf(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r, a + (rand() - 0.5) * 2.6, 9 + rand() * 7, 9 + rand() * 4, c)
    }
  },
  shrub(s, rand) {
    const S = s.size
    for (let i = 0; i < 46; i++) {
      let x = S / 2 + (rand() - 0.5) * 30
      let y = S
      let a = -Math.PI / 2 + (rand() - 0.5) * 1.9
      let w = 3.6
      for (let k = 0; k < 7; k++) {
        const l = S * 0.13 * (0.7 + rand() * 0.6)
        const nx = x + Math.cos(a) * l
        const ny = y + Math.sin(a) * l
        s.stroke(x, y, nx, ny, w, w * 0.75, [0.3, 0.24, 0.17])
        if (k > 1) {
          for (let q = 0; q < 7; q++) {
            const b = rand() * TAU
            s.leaf(lerp(x, nx, rand()), lerp(y, ny, rand()), b, 7 + rand() * 5, 4.4, mixc([0.25, 0.27, 0.14], [0.52, 0.5, 0.3], rand()))
          }
        }
        x = nx
        y = ny
        w *= 0.75
        a += (rand() - 0.5) * 0.8
      }
    }
  }
}

/** Spreads colours into transparent texels so that filtering never picks up black. */
function bleed(sheet) {
  const { size, rgb, a } = sheet
  let sum = [0, 0, 0]
  let n = 0
  for (let i = 0; i < a.length; i++) {
    if (a[i] < 0.5) continue
    n++
    for (let c = 0; c < 3; c++) sum[c] += rgb[i * 3 + c]
  }
  sum = sum.map(v => v / Math.max(1, n))
  for (let i = 0; i < size * size; i++) for (let c = 0; c < 3; c++) rgb[i * 3 + c] = lerp(sum[c], rgb[i * 3 + c], sat(a[i] * 1.6))
}

/** Mip chain whose alpha coverage stays constant, so foliage keeps its density far away. */
export function coverageMips(width, height, rgba, cell) {
  const levels = [{ data: rgba, width, height }]
  const target = new Map()
  const coverage = (data, w, x0, y0, s, k) => {
    let n = 0
    for (let y = y0; y < y0 + s; y++) for (let x = x0; x < x0 + s; x++) if (data[(y * w + x) * 4 + 3] * k > 127) n++
    return n / (s * s)
  }
  for (let y = 0; y < height; y += cell) for (let x = 0; x < width; x += cell) target.set(x + ':' + y, coverage(rgba, width, x, y, cell, 1))
  let prev = levels[0]
  for (let l = 1; prev.width > 1 || prev.height > 1; l++) {
    const w = Math.max(1, prev.width >> 1)
    const h = Math.max(1, prev.height >> 1)
    const out = new Uint8Array(w * h * 4)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let r = 0
        let g = 0
        let b = 0
        let a = 0
        let k = 0
        for (let q = 0; q < 4; q++) {
          const o = (Math.min(prev.height - 1, y * 2 + (q >> 1)) * prev.width + Math.min(prev.width - 1, x * 2 + (q & 1))) * 4
          const al = prev.data[o + 3]
          const f = al + 2
          r += prev.data[o] * f
          g += prev.data[o + 1] * f
          b += prev.data[o + 2] * f
          a += al
          k += f
        }
        const o = (y * w + x) * 4
        out[o] = r / k
        out[o + 1] = g / k
        out[o + 2] = b / k
        out[o + 3] = a / 4
      }
    }
    const s = cell >> l
    if (s >= 2) {
      for (const [key, want] of target) {
        if (want <= 0 || want >= 1) continue
        const [cx, cy] = key.split(':').map(v => +v >> l)
        let lo = 0.5
        let hi = 6
        for (let q = 0; q < 9; q++) {
          const m = (lo + hi) / 2
          if (coverage(out, w, cx, cy, s, m) < want) lo = m
          else hi = m
        }
        for (let y = cy; y < cy + s; y++) for (let x = cx; x < cx + s; x++) out[(y * w + x) * 4 + 3] = Math.min(255, out[(y * w + x) * 4 + 3] * hi)
      }
    }
    prev = { data: out, width: w, height: h }
    levels.push(prev)
  }
  return levels
}

/** Foliage atlas with only the requested cells painted. */
export const foliageAtlas = names =>
  cached('foliage:' + names.join(), () => {
    const W = CELL * COLS
    const H = CELL * ROWS
    const data = new Uint8Array(W * H * 4)
    for (const name of names) {
      const sheet = new Sheet(CELL)
      PAINT[name](sheet, makeRng('leaf-' + name))
      bleed(sheet)
      const id = LEAF[name]
      const ox = (id % COLS) * CELL
      const oy = Math.floor(id / COLS) * CELL
      for (let y = 0; y < CELL; y++) {
        for (let x = 0; x < CELL; x++) {
          const i = y * CELL + x
          // image rows run downwards, texture rows upwards
          const o = ((oy + CELL - 1 - y) * W + ox + x) * 4
          for (let c = 0; c < 3; c++) data[o + c] = sat(sheet.rgb[i * 3 + c]) * 255
          data[o + 3] = sat(sheet.a[i]) * 255
        }
      }
    }
    return { width: W, height: H, levels: coverageMips(W, H, data, CELL) }
  })
const uvOf = (name, u, v) => {
  const id = LEAF[name]
  const m = 1.5 / CELL
  return [((id % COLS) + clamp(u, m, 1 - m)) / COLS, (Math.floor(id / COLS) + clamp(v, m, 1 - m)) / ROWS]
}

// --- plant meshes ----------------------------------------------------------------------------
class Plant {
  constructor() {
    this.pos = []
    this.nor = []
    this.uv = []
    this.ao = [] // occlusion, sway
    this.idx = []
  }
  v(p, n, uv, ao, sway = 0) {
    const l = Math.hypot(n[0], n[1], n[2]) || 1
    this.pos.push(p[0], p[1], p[2])
    this.nor.push(n[0] / l, n[1] / l, n[2] / l)
    this.uv.push(uv[0], uv[1])
    this.ao.push(sat(ao), sat(sway))
    return this.pos.length / 3 - 1
  }
  tri(a, b, c) {
    this.idx.push(a, b, c)
  }
  quad(a, b, c, d) {
    this.idx.push(a, b, c, a, c, d)
  }
  /** Tapered trunk through points [x, y, z, radius]. */
  trunk(path, sides = 6, repeat = 0.35, ao = [0.45, 0.8], cell = 'bark') {
    let row = null
    let along = 0
    path.forEach((p, i) => {
      if (i) along += Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1], p[2] - path[i - 1][2])
      const next = []
      for (let k = 0; k <= sides; k++) {
        const a = (k / sides) * TAU
        const n = [Math.cos(a), 0.05, Math.sin(a)]
        next.push(this.v([p[0] + n[0] * p[3], p[1], p[2] + n[2] * p[3]], n, uvOf(cell, (k / sides) * 0.98, (along * repeat) % 1), lerp(ao[0], ao[1], i / (path.length - 1)), p[1] / 20))
      }
      if (row) for (let k = 0; k < sides; k++) this.quad(row[k], next[k], next[k + 1], row[k + 1])
      row = next
    })
  }
  get triangles() {
    return this.idx.length / 3
  }
}

/** Branch along curve points, folded along its stem; cell is the painted texture. */
function frond(plant, points, width, cell, { fold = 0.6, up = [0, 1, 0], radial, ao = [0.4, 1], rows = null, bend = 0.55 }) {
  const n = points.length
  const cols = []
  for (let i = 0; i < n; i++) {
    const a = points[Math.max(0, i - 1)]
    const b = points[Math.min(n - 1, i + 1)]
    const t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const l = Math.hypot(...t) || 1
    const d = t.map(v => v / l)
    let s = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]]
    const sl = Math.hypot(...s) || 1
    s = s.map(v => v / sl)
    const nn = [s[1] * d[2] - s[2] * d[1], s[2] * d[0] - s[0] * d[2], s[0] * d[1] - s[1] * d[0]]
    const u = i / (n - 1)
    const w = (rows ? rows[i] : 1) * width
    const p = points[i]
    const shadeAt = lerp(ao[0], ao[1], u)
    const nor = k => [radial[0] * bend + nn[0] * (1 - bend) + s[0] * k * 0.35, radial[1] * bend + nn[1] * (1 - bend) + s[1] * k * 0.35, radial[2] * bend + nn[2] * (1 - bend) + s[2] * k * 0.35]
    const drop = Math.sin(fold) * w
    const out = Math.cos(fold) * w
    cols.push([
      plant.v([p[0] - s[0] * out - nn[0] * drop, p[1] - s[1] * out - nn[1] * drop, p[2] - s[2] * out - nn[2] * drop], nor(-1), uvOf(cell, u, 0), shadeAt * 0.92, u),
      plant.v(p, nor(0), uvOf(cell, u, 0.5), shadeAt * 0.9, u),
      plant.v([p[0] + s[0] * out - nn[0] * drop, p[1] + s[1] * out - nn[1] * drop, p[2] + s[2] * out - nn[2] * drop], nor(1), uvOf(cell, u, 1), shadeAt * 0.92, u)
    ])
  }
  for (let i = 0; i + 1 < n; i++) {
    plant.quad(cols[i][0], cols[i + 1][0], cols[i + 1][1], cols[i][1])
    plant.quad(cols[i][1], cols[i + 1][1], cols[i + 1][2], cols[i][2])
  }
}

/** All plants are modelled one unit tall and scaled per instance. */
export const PLANTS = {
  spruce: {
    cells: ['spruce', 'bark'],
    aspect: 0.5,
    build(rand, o = {}) {
      const p = new Plant()
      const cell = o.cell || 'spruce'
      const slim = o.slim || 0.19
      p.trunk([[0, -0.02, 0, 0.016], [0, 0.4, 0, 0.011], [0, 0.97, 0, 0.002]], 5, 3)
      const whorls = o.whorls || 17
      const base = o.base ?? 0.07
      // dark inner cone: closes the view between the whorls
      let last = null
      for (let i = 0; i <= 5; i++) {
        const t = i / 5
        const r = (slim * Math.pow(1 - t, 0.8) * 0.5 + 0.004) * (o.core ?? 1)
        const row = []
        for (let k = 0; k <= 7; k++) {
          const a = (k / 7) * TAU + i * 0.45
          row.push(p.v([Math.cos(a) * r, lerp(base + 0.02, 0.95, t) - (k % 2) * 0.02, Math.sin(a) * r], [Math.cos(a), 0.4, Math.sin(a)], uvOf(cell, 0.18 + (k % 2) * 0.5, 0.3 + (i % 2) * 0.4), 0.16 + t * 0.3, 0))
        }
        if (last) for (let k = 0; k < 7; k++) p.quad(last[k], row[k], row[k + 1], last[k + 1])
        last = row
      }
      const gap = (0.96 - base) / whorls
      for (let w = 0; w < whorls; w++) {
        const t = (w + 0.2) / whorls
        const r = slim * Math.pow(1 - t, 0.72) + 0.012
        const n = Math.round(lerp(7, 4, Math.sqrt(t)))
        const turn = w * 2.4 + rand()
        for (let k = 0; k < n; k++) {
          const a = turn + ((k + rand() * 0.5) / n) * TAU
          const l = r * (0.74 + rand() * 0.42)
          const y = lerp(base, 0.968, Math.pow(t, 0.8)) + (rand() - 0.5) * gap * 1.5 * (1 - t)
          const sag = lerp(0.62, -0.42, Math.pow(t, 0.8)) * (0.75 + rand() * 0.5)
          const d = [Math.cos(a), 0, Math.sin(a)]
          const at = q => [d[0] * l * q, y - l * sag * (q * 1.35 - q * q * 0.55), d[2] * l * q]
          const points = t > 0.62 ? [at(0.02), at(1)] : [at(0.02), at(0.55), at(1)]
          frond(p, points, l * (o.width || 0.47) + 0.004, cell, { fold: lerp(1.02, 0.7, t), radial: [d[0], 0.55, d[2]], ao: [0.2 + t * 0.34, 0.84 + 0.16 * t] })
        }
      }
      return p
    }
  },
  larch: {
    cells: ['larch', 'bark'],
    aspect: 0.5,
    build: rand => PLANTS.spruce.build(rand, { cell: 'larch', slim: 0.2, whorls: 14, base: 0.18, width: 0.46 })
  },
  /** Round crowned broadleaf tree. */
  broad: {
    cells: ['leaves', 'bark'],
    aspect: 1,
    build(rand, { crown = 0.34, base = 0.62, clusters = 34, flat = 0.82, trunk = 0.026, cell = 'leaves' } = {}) {
      const p = new Plant()
      p.trunk([[0, -0.02, 0, trunk], [0.01, 0.2, 0, trunk * 0.72], [0.02, base * 0.75, 0.01, trunk * 0.5], [0, base + 0.12, 0, trunk * 0.16]], 6, 3)
      for (let b = 0; b < 5; b++) {
        const a = (b / 5) * TAU + rand() * 0.6
        const y = base * (0.5 + rand() * 0.28)
        const r = crown * (0.55 + rand() * 0.25)
        p.trunk([[0.01, y, 0, trunk * 0.45], [Math.cos(a) * r * 0.5, y + 0.1, Math.sin(a) * r * 0.5, trunk * 0.3], [Math.cos(a) * r, y + 0.22, Math.sin(a) * r, trunk * 0.1]], 4, 3)
      }
      for (let i = 0; i < clusters; i++) {
        // even distribution over the crown, denser at the surface
        const v = 1 - (2 * (i + 0.5)) / clusters
        const a = i * 2.39996 + rand() * 0.5
        const rr = Math.sqrt(1 - v * v)
        const k = 0.66 + 0.34 * rand()
        const d = [Math.cos(a) * rr, v, Math.sin(a) * rr]
        const c = [d[0] * crown * k, base + d[1] * crown * flat * k, d[2] * crown * k]
        const s = crown * (0.5 + rand() * 0.16)
        const n = [d[0] + (rand() - 0.5) * 1.1, d[1] * 0.8 + 0.25 + (rand() - 0.5), d[2] + (rand() - 0.5) * 1.1]
        const l = Math.hypot(...n)
        const m = n.map(q => q / l)
        const h = Math.abs(m[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
        let x = [h[1] * m[2] - h[2] * m[1], h[2] * m[0] - h[0] * m[2], h[0] * m[1] - h[1] * m[0]]
        const xl = Math.hypot(...x)
        x = x.map(q => q / xl)
        const y = [m[1] * x[2] - m[2] * x[1], m[2] * x[0] - m[0] * x[2], m[0] * x[1] - m[1] * x[0]]
        const vs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, w]) => {
          const q = [0, 1, 2].map(j => c[j] + (x[j] * u + y[j] * w) * s)
          const o = [q[0], (q[1] - base) / flat, q[2]]
          const depth = Math.hypot(...o) / crown
          return p.v(q, [o[0] * 1.4, o[1] + 0.12, o[2] * 1.4], uvOf(cell, u * 0.5 + 0.5, w * 0.5 + 0.5), smooth(0.1, 1.15, depth) * lerp(0.62, 1, sat((q[1] - base + crown) / (2 * crown))), q[1])
        })
        p.quad(...vs)
      }
      return p
    }
  },
  birch: {
    cells: ['leaves', 'bark'],
    aspect: 0.5,
    build: rand => PLANTS.broad.build(rand, { crown: 0.21, base: 0.62, clusters: 26, flat: 1.7, trunk: 0.013 })
  },
  /** Tuft of three crossed cards, one unit wide. */
  grass: {
    cells: ['grass'],
    aspect: 1,
    build(rand, cell = 'grass', tall = 0.58) {
      const p = new Plant()
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI + rand() * 0.4
        const c = Math.cos(a) * 0.5
        const s = Math.sin(a) * 0.5
        const lean = (rand() - 0.5) * 0.24
        const q = [[-c, -0.04, -s], [c, -0.04, s], [c - s * lean, tall, s + c * lean], [-c - s * lean, tall, -s + c * lean]]
        const uv = [[0, 0], [1, 0], [1, 1], [0, 1]]
        p.quad(...q.map((v, i) => p.v(v, [v[0] * 0.4, 1, v[2] * 0.4], uvOf(cell, ...uv[i]), i > 1 ? 1 : 0.3, i > 1 ? 1 : 0)))
      }
      return p
    }
  },
  flowers: { cells: ['flowers'], aspect: 1, build: rand => PLANTS.grass.build(rand, 'flowers', 0.62) },
  shrub: {
    cells: ['shrub'],
    aspect: 1,
    build(rand) {
      const p = new Plant()
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI + rand() * 0.3
        const c = Math.cos(a) * 0.5
        const s = Math.sin(a) * 0.5
        const q = [[-c, -0.03, -s], [c, -0.03, s], [c, 0.97, s], [-c, 0.97, -s]]
        const uv = [[0, 0], [1, 0], [1, 1], [0, 1]]
        p.quad(...q.map((v, i) => p.v(v, [v[0], 0.7 + v[1] * 0.4, v[2]], uvOf('shrub', ...uv[i]), 0.4 + v[1] * 0.6, v[1] * 0.4)))
      }
      return p
    }
  },
  palm: {
    cells: ['palm', 'bark'],
    aspect: 1,
    build(rand) {
      const p = new Plant()
      const lean = [0.09 + rand() * 0.05, 0.02]
      const path = [0, 0.18, 0.4, 0.62, 0.8].map((y, i) => [lean[0] * y * y * 1.6, y - 0.02, lean[1] * y, lerp(0.021, 0.0125, i / 4)])
      p.trunk(path, 7, 4)
      const top = path[4]
      for (let k = 0; k < 17; k++) {
        const a = (k / 17) * TAU * 2.0 + rand() * 0.3
        const lift = lerp(1.15, -0.45, k / 17) + (rand() - 0.5) * 0.2
        const l = 0.36 * (0.85 + rand() * 0.25)
        const d = [Math.cos(a), Math.sin(a)]
        const at = q => [top[0] + d[0] * l * q * Math.cos(lift * (1 - q * 0.5)), top[1] + l * (Math.sin(lift) * q - 0.72 * q * q), top[2] + d[1] * l * q * Math.cos(lift * (1 - q * 0.5))]
        frond(p, [at(0.02), at(0.36), at(0.7), at(1)], 0.075, 'palm', { fold: 0.7, radial: [d[0] * 0.6, 0.9, d[1] * 0.6], ao: [0.5, 1], bend: 0.4 })
      }
      return p
    }
  },
  /** Tall slender fan palm with a skirt of dry leaves. */
  fanPalm: {
    cells: ['fan', 'rings', 'bark'],
    aspect: 0.5,
    build(rand) {
      const p = new Plant()
      const [lx, lz] = [(rand() - 0.5) * 0.09, (rand() - 0.5) * 0.09]
      const path = [[0, 0.019], [0.05, 0.0135], [0.3, 0.0112], [0.6, 0.0098], [0.87, 0.0092]].map(([y, r]) => [lx * y * y, y - 0.015, lz * y * y, r])
      p.trunk(path, 7, 5, [0.6, 0.85], 'rings')
      const [tx, ty, tz] = path[4]
      p.trunk([[tx, ty - 0.13, tz, 0.017], [tx, ty - 0.08, tz, 0.031], [tx, ty - 0.02, tz, 0.029], [tx, ty + 0.012, tz, 0.008]], 7, 9, [0.3, 0.55])
      const n = 34
      for (let k = 0; k < n; k++) {
        const t = k / (n - 1)
        const a = k * 2.39996 + rand() * 0.3
        const lift = lerp(1.35, -1.05, Math.pow(t, 0.85)) + (rand() - 0.5) * 0.24
        const l = 0.156 * (0.88 + rand() * 0.24) * lerp(0.86, 1, t)
        const [dx, dz] = [Math.cos(a), Math.sin(a)]
        const at = q => [tx + dx * l * q * Math.cos(lift), ty + l * (Math.sin(lift) * q - 0.32 * q * q), tz + dz * l * q * Math.cos(lift)]
        frond(p, [at(0.04), at(0.5), at(1)], 0.07, 'fan', { fold: 0.34, up: Math.abs(lift) > 1.2 ? [dx, 0.4, dz] : [0, 1, 0], radial: [dx * Math.cos(lift), Math.sin(lift) + 0.35, dz * Math.cos(lift)], ao: [lerp(0.55, 0.22, t), lerp(1, 0.6, t)], bend: 0.6 })
      }
      return p
    }
  },
  /** Stout date palm with a dense, arching crown. */
  datePalm: {
    cells: ['palm', 'rings'],
    aspect: 1,
    build(rand) {
      const p = new Plant()
      p.trunk([[0, -0.02, 0, 0.05], [0, 0.08, 0, 0.041], [0, 0.4, 0, 0.038], [0, 0.49, 0, 0.055], [0, 0.56, 0, 0.022]], 8, 7, [0.6, 0.6], 'rings')
      const n = 36
      for (let k = 0; k < n; k++) {
        const t = k / (n - 1)
        const a = k * 2.39996 + rand() * 0.3
        const lift = lerp(1.42, -0.28, Math.pow(t, 0.9)) + (rand() - 0.5) * 0.16
        const l = 0.46 * (0.9 + rand() * 0.18)
        const [dx, dz] = [Math.cos(a), Math.sin(a)]
        const at = q => [dx * l * q * Math.cos(lift * (1 - q * 0.45)), 0.54 + l * (Math.sin(lift) * q - 0.78 * q * q), dz * l * q * Math.cos(lift * (1 - q * 0.45))]
        frond(p, [at(0.03), at(0.34), at(0.68), at(1)], 0.068, 'palm', { fold: 0.62, radial: [dx * 0.7, 0.8, dz * 0.7], ao: [0.3, lerp(1, 0.72, t)], bend: 0.45 })
      }
      return p
    }
  },
  /** Wind shaped umbrella pine. */
  pine: { cells: ['needle', 'bark'], aspect: 1, build: rand => PLANTS.broad.build(rand, { cell: 'needle', crown: 0.4, base: 0.71, clusters: 40, flat: 0.42, trunk: 0.021 }) },
  /** Sprawling bush of uneven lobes with a few long shoots. */
  bougainvillea: {
    cells: ['blossom'],
    aspect: 1,
    build(rand) {
      const p = new Plant()
      const card = (c, n, s, ao) => {
        const h = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
        let x = [h[1] * n[2] - h[2] * n[1], h[2] * n[0] - h[0] * n[2], h[0] * n[1] - h[1] * n[0]]
        const l = Math.hypot(...x)
        x = x.map(q => q / l)
        const y = [n[1] * x[2] - n[2] * x[1], n[2] * x[0] - n[0] * x[2], n[0] * x[1] - n[1] * x[0]]
        p.quad(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, w]) => {
          const q = [0, 1, 2].map(j => c[j] + (x[j] * u + y[j] * w) * s)
          return p.v(q, [q[0], q[1] + 0.15, q[2]], uvOf('blossom', u * 0.5 + 0.5, w * 0.5 + 0.5), ao * lerp(0.4, 1, sat(q[1] * 2.2)), q[1] * 0.6)
        }))
      }
      const turn = rand() * TAU
      for (let b = 0; b < 4; b++) {
        const a = turn + b * 2.1 + rand() * 0.7
        const r = b ? 0.17 + rand() * 0.1 : 0.03
        const size = b ? 0.17 + rand() * 0.07 : 0.25
        const at = [Math.cos(a) * r, size * 0.8, Math.sin(a) * r]
        for (let i = 0; i < 11; i++) {
          const v = 1 - (1.5 * (i + 0.5)) / 11
          const t = i * 2.39996 + rand()
          const rr = Math.sqrt(Math.max(0, 1 - v * v))
          const d = [Math.cos(t) * rr, v, Math.sin(t) * rr]
          const n = [d[0] + (rand() - 0.5) * 1.2, d[1] + 0.3, d[2] + (rand() - 0.5) * 1.2]
          const l = Math.hypot(...n)
          const k = size * (0.55 + rand() * 0.45)
          card([at[0] + d[0] * k, Math.max(0.03, at[1] + d[1] * k), at[2] + d[2] * k], n.map(q => q / l), size * (0.42 + rand() * 0.2), 0.6 + rand() * 0.4)
        }
      }
      // shoots stick out of the outline
      for (let i = 0; i < 9; i++) {
        const a = i * 2.39996 + rand()
        const r = 0.2 + rand() * 0.2
        card([Math.cos(a) * r, 0.34 + rand() * 0.24 - r * 0.4, Math.sin(a) * r], [Math.cos(a + 1.5), 0.3, Math.sin(a + 1.5)].map(q => q / 1.044), 0.075 + rand() * 0.04, 1)
      }
      return p
    }
  },
  cypress: { cells: ['needle', 'bark'], aspect: 0.5, build: rand => PLANTS.spruce.build(rand, { cell: 'needle', slim: 0.085, whorls: 15, base: 0.03, width: 0.95, core: 1.5 }) },
  /** Rosette of thick blades. */
  agave: {
    cells: ['agave'],
    aspect: 1,
    build(rand) {
      const p = new Plant()
      for (let k = 0; k < 22; k++) {
        const t = k / 21
        const a = k * 2.39996
        const lift = lerp(1.4, 0.3, Math.sqrt(t)) + (rand() - 0.5) * 0.14
        const l = lerp(0.46, 0.56, t) * (0.9 + rand() * 0.18)
        const [dx, dz] = [Math.cos(a), Math.sin(a)]
        const at = q => [dx * (0.02 + l * q * Math.cos(lift)), l * (Math.sin(lift) * q + 0.1 * q * (1 - q)) - 0.02, dz * (0.02 + l * q * Math.cos(lift))]
        frond(p, [at(0), at(0.5), at(1)], 0.17, 'agave', { fold: -0.42, up: Math.abs(lift) > 1.2 ? [-dx, 0.3, -dz] : [0, 1, 0], radial: [dx * 0.5, 1, dz * 0.5], ao: [0.3, 1], bend: 0.35 })
      }
      return p
    }
  }
}
/** Mean linear colour of the opaque part of an atlas cell. */
export function cellColour(atlas, name) {
  const id = LEAF[name]
  const x0 = (id % COLS) * CELL
  const y0 = Math.floor(id / COLS) * CELL
  const d = atlas.levels[0].data
  const sum = [0, 0, 0, 0]
  for (let y = 0; y < CELL; y += 3) {
    for (let x = 0; x < CELL; x += 3) {
      const o = ((y0 + y) * atlas.width + x0 + x) * 4
      if (d[o + 3] < 128) continue
      for (let c = 0; c < 3; c++) sum[c] += (d[o + c] / 255) ** 2.2
      sum[3]++
    }
  }
  return sum.slice(0, 3).map(v => v / Math.max(1, sum[3]))
}

/** Cached plant variants: name plus seed. */
export const plantMesh = (name, seed) =>
  cached(`plant:${name}:${seed}`, () => {
    const p = PLANTS[name].build(makeRng(`${name}-${seed}`))
    return {
      position: Float32Array.from(p.pos),
      normal: Float32Array.from(p.nor),
      uv: Float32Array.from(p.uv),
      ao: Float32Array.from(p.ao),
      index: Uint16Array.from(p.idx),
      triangles: p.idx.length / 3
    }
  })

// --- impostors -------------------------------------------------------------------------------
/**
 * Renders plants orthographically into an atlas. entries: [{ name, seed }]. Every plant gets a
 * 128 x 256 or 256 x 256 cell. Returns colour and normal/occlusion layers plus cell rects.
 */
export const impostorAtlas = (entries, cells) =>
  cached('impostor:' + entries.map(e => e.name + e.seed).join(), () => {
    const atlas = foliageAtlas(cells)
    const H = 256
    const W = Math.max(1024, 2 ** Math.ceil(Math.log2(entries.reduce((n, e) => n + Math.round(H * PLANTS[e.name].aspect), 0))))
    const colour = new Uint8Array(W * H * 4)
    const shape = new Uint8Array(W * H * 4)
    const rects = []
    let pen = 0
    for (const { name, seed } of entries) {
      const aspect = PLANTS[name].aspect
      const w = Math.round(H * aspect)
      raster(plantMesh(name, seed), atlas, colour, shape, W, pen, w, H, aspect)
      rects.push([pen / W, 0, w / W, 1, aspect])
      pen += w
    }
    return { width: W, height: H, colour: coverageMips(W, H, colour, 128), shape, rects }
  })
/** Transparent texels take the mean of the cell so that filtering stays neutral. */
function fillEmpty(px, alpha, W, ox, w, h) {
  const s = [0, 0, 0]
  let n = 0
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * W + ox + x) * 4
      if (alpha[o + 3] < 90) continue
      n++
      for (let c = 0; c < 3; c++) s[c] += px[o + c]
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * W + ox + x) * 4
      const k = 1 - Math.min(1, alpha[o + 3] / 90)
      if (k > 0) for (let c = 0; c < 3; c++) px[o + c] += (s[c] / n - px[o + c]) * k
    }
  }
}
function raster(mesh, atlas, colour, shape, W, ox, w, h, aspect) {
  const SS = 2
  const sw = w * SS
  const sh = h * SS
  const depth = new Float32Array(sw * sh).fill(-1e9)
  const rgb = new Float32Array(sw * sh * 3)
  const nrm = new Float32Array(sw * sh * 3)
  const { position: P, normal: N, uv: U, ao: A, index: I } = mesh
  const tex = atlas.levels[1]
  const X = v => (v / aspect + 0.5) * sw
  const Y = v => (v / 1.02 + 0.004) * sh
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t]
    const b = I[t + 1]
    const c = I[t + 2]
    const ax = X(P[a * 3])
    const ay = Y(P[a * 3 + 1])
    const bx = X(P[b * 3])
    const by = Y(P[b * 3 + 1])
    const cx = X(P[c * 3])
    const cy = Y(P[c * 3 + 1])
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
    if (Math.abs(area) < 1e-6) continue
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx)))
    const x1 = Math.min(sw - 1, Math.ceil(Math.max(ax, bx, cx)))
    const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy)))
    const y1 = Math.min(sh - 1, Math.ceil(Math.max(ay, by, cy)))
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5
        const py = y + 0.5
        const wb = ((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) / area
        const wc = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) / area
        const wa = 1 - wb - wc
        if (wa < 0 || wb < 0 || wc < 0) continue
        const z = P[a * 3 + 2] * wa + P[b * 3 + 2] * wb + P[c * 3 + 2] * wc
        const i = y * sw + x
        if (z < depth[i]) continue
        const u = U[a * 2] * wa + U[b * 2] * wb + U[c * 2] * wc
        const v = U[a * 2 + 1] * wa + U[b * 2 + 1] * wb + U[c * 2 + 1] * wc
        const q = (clamp(Math.floor(v * tex.height), 0, tex.height - 1) * tex.width + clamp(Math.floor(u * tex.width), 0, tex.width - 1)) * 4
        if (tex.data[q + 3] < 110) continue
        depth[i] = z
        for (let k = 0; k < 3; k++) {
          rgb[i * 3 + k] = tex.data[q + k]
          // cards seen from behind keep their outward bent normal
          nrm[i * 3 + k] = k < 2 ? N[a * 3 + k] * wa + N[b * 3 + k] * wb + N[c * 3 + k] * wc : A[a * 2] * wa + A[b * 2] * wb + A[c * 2] * wc
        }
      }
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let n = 0
      const s = [0, 0, 0]
      const m = [0, 0, 0]
      for (let q = 0; q < SS * SS; q++) {
        const i = (y * SS + ((q / SS) | 0)) * sw + x * SS + (q % SS)
        if (depth[i] < -1e8) continue
        n++
        for (let k = 0; k < 3; k++) {
          s[k] += rgb[i * 3 + k]
          m[k] += nrm[i * 3 + k]
        }
      }
      if (!n) continue
      const o = (y * W + ox + x) * 4
      for (let k = 0; k < 3; k++) colour[o + k] = Math.max(1, s[k] / n)
      colour[o + 3] = (n / (SS * SS)) * 255
      shape[o] = clamp(((m[0] / n) * 0.5 + 0.5) * 255, 1, 255)
      shape[o + 1] = clamp(((m[1] / n) * 0.5 + 0.5) * 255, 1, 255)
      shape[o + 2] = clamp((m[2] / n) * 255, 1, 255)
      shape[o + 3] = 255
    }
  }
  fillEmpty(shape, colour, W, ox, w, h)
  fillEmpty(colour, colour, W, ox, w, h)
}
export { catmull, frond, PAINT, Plant, uvOf }
