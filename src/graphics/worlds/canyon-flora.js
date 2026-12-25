// Desert plants for the shared vegetation system: columnar and barrel cacti, joshua trees,
// ocotillo, dead wood, sagebrush and straw, plus tumbleweeds that roll beside the road.
import { clamp, lerp, makeRng, sat, smooth, TAU } from '../core/math.js'
import { shaderMaterial } from '../core/shaderlib.js'
import { foliageAtlas, frond, LEAF, PAINT, Plant, PLANTS, uvOf } from './flora.js'
import { createPlants, createTufts, Items, tuftAtlas } from './scatter.js'
import { createShade } from './shade.js'

const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
const tone = (c, k) => [c[0] * k, c[1] * k, c[2] * k]

// --- painting ---------------------------------------------------------------------------------
Object.assign(LEAF, { cactus: 0, blade: 1, sage: 2, straw: 4, twigs: 5, spikes: 6 })
Object.assign(PAINT, {
  /** Ribs run upwards, pale spines sit on their crests. */
  cactus(s, rand) {
    const S = s.size
    const ribs = 13
    s.a.fill(1)
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const u = (x / S) * ribs
        const k = Math.abs(u - Math.floor(u) - 0.5) * 2 // 0 on the crest
        const c = mixc([0.5, 0.505, 0.375], [0.185, 0.2, 0.135], smooth(0.2, 1, k))
        const o = (y * S + x) * 3
        const v = 0.86 + rand() * 0.28
        s.rgb[o] = c[0] * v
        s.rgb[o + 1] = c[1] * v
        s.rgb[o + 2] = c[2] * v
      }
    }
    for (let r = 0; r < ribs; r++) {
      const x = ((r + 0.5) / ribs) * S
      for (let y = 2; y < S; y += 7) for (let q = 0; q < 4; q++) s.stroke(x, y, x + (rand() - 0.5) * 13, y + (rand() - 0.5) * 9, 1.5, 0.7, [0.8, 0.74, 0.58])
    }
  },
  /** One stiff yucca blade, tip to the right. */
  blade(s) {
    const S = s.size
    const mid = S / 2
    for (let i = 0; i <= 40; i++) {
      const q = (i / 40) * 2 - 1
      const c = mixc([0.4, 0.42, 0.3], [0.66, 0.63, 0.45], Math.abs(q) ** 2)
      s.stroke(0, mid + q * S * 0.2, lerp(S - 6, S * 0.4, Math.abs(q) ** 1.7), mid + q * S * 0.02, 6, 2, c)
    }
  },
  /** Grey desert shrub: more pale twigs than leaves. */
  sage(s, rand) {
    const S = s.size
    for (let i = 0; i < 46; i++) {
      let x = S / 2 + (rand() - 0.5) * 30
      let y = S
      let a = -Math.PI / 2 + (rand() - 0.5) * 2.1
      let w = 3
      const lean = (rand() - 0.5) * 0.4
      const wood = mixc([0.34, 0.28, 0.22], [0.62, 0.54, 0.44], rand())
      for (let k = 0; k < 6; k++) {
        const l = S * 0.135 * (0.55 + rand() * 0.75)
        const nx = x + Math.cos(a) * l
        const ny = y + Math.sin(a) * l
        s.stroke(x, y, nx, ny, w, w * 0.72, wood)
        if (k > 1) {
          for (let q = 0; q < 6; q++) {
            const t = rand()
            const c = mixc([0.36, 0.34, 0.28], [0.69, 0.66, 0.57], sat(rand() * 0.8 + ((S - ny) / S) * 0.35))
            s.leaf(lerp(x, nx, t), lerp(y, ny, t), a + (rand() - 0.5) * 2, 5 + rand() * 6, 2.6, c)
          }
        }
        x = nx
        y = ny
        w *= 0.74
        a += lean + (rand() - 0.5) * 0.75
      }
    }
  },
  /** Bleached bunch grass. */
  straw(s, rand) {
    const S = s.size
    for (let i = 0; i < 88; i++) {
      const x = S * (0.24 + 0.52 * rand())
      const h = S * (0.3 + 0.64 * rand())
      const lean = (rand() - 0.5) * 1.1 + (x / S - 0.5) * 1.5
      const c = mixc([0.5, 0.39, 0.22], [0.86, 0.75, 0.5], rand())
      let px = x
      let py = S
      for (let k = 1; k <= 5; k++) {
        const t = k / 5
        const nx = x + lean * h * t * t * 0.8
        const ny = S - h * (t - 0.16 * t * t)
        s.stroke(px, py, nx, ny, lerp(3.8, 1.1, (k - 1) / 5), lerp(3.8, 1.1, t), tone(c, 0.55 + 0.55 * t))
        px = nx
        py = ny
      }
    }
  },
  /** Ball of dry, tangled twigs. */
  twigs(s, rand) {
    const S = s.size
    for (let i = 0; i < 150; i++) {
      const a = rand() * TAU
      let r = S * 0.03
      let b = a
      let x = S / 2 + Math.cos(a) * r
      let y = S / 2 + Math.sin(a) * r
      const c = mixc([0.36, 0.26, 0.16], [0.74, 0.6, 0.41], rand())
      const bend = (rand() - 0.5) * 0.55
      let w = 3
      const end = S * (0.3 + rand() * 0.17)
      while (r < end) {
        r += S * 0.05
        b += bend + (rand() - 0.5) * 0.3
        const nx = S / 2 + Math.cos(b) * r
        const ny = S / 2 + Math.sin(b) * r
        s.stroke(x, y, nx, ny, w, w * 0.85, tone(c, 0.6 + 0.5 * (r / end)))
        x = nx
        y = ny
        w = Math.max(1.2, w * 0.85)
      }
    }
  },
  /** Burst of stiff dagger leaves around a branch end. */
  spikes(s, rand) {
    const S = s.size
    for (let i = 0; i < 130; i++) {
      const a = rand() * TAU
      const l = S * (0.28 + rand() * 0.19)
      const k = i / 130
      const c = mixc([0.35, 0.335, 0.235], [0.64, 0.62, 0.46], sat(k * 0.7 + rand() * 0.4))
      s.stroke(S / 2 + Math.cos(a) * 6, S / 2 + Math.sin(a) * 6, S / 2 + Math.cos(a) * l, S / 2 + Math.sin(a) * l, 7, 1.2, tone(c, 0.72 + k * 0.4))
    }
  }
})

// --- plants -------------------------------------------------------------------------------------
/** Round limb along points [x, y, z, radius] in any direction. */
function limb(plant, pts, sides, cell, { ao = [0.55, 1], tall = 1 } = {}) {
  let row = null
  let ref = [1, 0, 0.01]
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(pts.length - 1, i + 1)]
    let d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const l = Math.hypot(...d) || 1
    d = d.map(v => v / l)
    const k = ref[0] * d[0] + ref[1] * d[1] + ref[2] * d[2]
    let u = ref.map((v, c) => v - d[c] * k)
    const ul = Math.hypot(...u)
    u = ul > 0.05 ? u.map(v => v / ul) : [0, 0, 1]
    ref = u
    const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]]
    const t = i / (pts.length - 1)
    const next = []
    for (let s = 0; s <= sides; s++) {
      const q = (s / sides) * TAU
      const n = [0, 1, 2].map(c => u[c] * Math.cos(q) + v[c] * Math.sin(q))
      next.push(plant.v([p[0] + n[0] * p[3], p[1] + n[1] * p[3], p[2] + n[2] * p[3]], n, uvOf(cell, (s / sides) * 0.98 + 0.01, 0.02 + t * 0.96 * tall), lerp(ao[0], ao[1], t) * (n[1] < -0.5 ? 0.7 : 1), 0))
    }
    // the winding follows from u, v and the growing direction
    if (row) for (let s = 0; s < sides; s++) plant.quad(row[s], row[s + 1], next[s + 1], next[s])
    row = next
  })
}

/** Card around a centre with a given facing. */
function card(plant, c, n, size, cell, ao = 1, sway = 0) {
  const h = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
  let x = [h[1] * n[2] - h[2] * n[1], h[2] * n[0] - h[0] * n[2], h[0] * n[1] - h[1] * n[0]]
  const l = Math.hypot(...x)
  x = x.map(v => v / l)
  const y = [n[1] * x[2] - n[2] * x[1], n[2] * x[0] - n[0] * x[2], n[0] * x[1] - n[1] * x[0]]
  const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => {
    const o = [0, 1, 2].map(k => (x[k] * u + y[k] * v) * size)
    return plant.v([c[0] + o[0], c[1] + o[1], c[2] + o[2]], [o[0] * 0.8 + n[0] * size * 0.3, o[1] + size * 0.7, o[2] * 0.8 + n[2] * size * 0.3], uvOf(cell, u * 0.5 + 0.5, v * 0.5 + 0.5), ao * (0.75 + 0.25 * v), sway)
  })
  plant.quad(...q)
}

Object.assign(PLANTS, {
  /** Columnar cactus, one unit tall, with up to four arms. */
  saguaro: {
    cells: ['cactus'],
    aspect: 0.5,
    build(rand) {
      const p = new Plant()
      const r = 0.036 + rand() * 0.008
      limb(p, [[0, -0.04, 0, r * 0.82], [0, 0.08, 0, r * 0.9], [0, 0.35, 0, r], [0, 0.62, 0, r * 1.05], [0, 0.88, 0, r * 0.94], [0, 0.95, 0, r * 0.74], [0, 0.985, 0, r * 0.42], [0, 1, 0, 0.002]], 10, 'cactus', { ao: [0.6, 1] })
      const arms = Math.floor(rand() * 4.4)
      const turn = rand() * TAU
      for (let k = 0; k < arms; k++) {
        const a = turn + k * 2.3 + rand() * 0.8
        const [dx, dz] = [Math.cos(a), Math.sin(a)]
        const y = 0.34 + rand() * 0.24
        const out = 0.1 + rand() * 0.055
        const top = Math.min(0.97, y + 0.14 + rand() * 0.3)
        const q = r * (0.68 + rand() * 0.16)
        limb(p, [[dx * 0.01, y, dz * 0.01, q * 0.8], [dx * out * 0.55, y - 0.004, dz * out * 0.55, q * 0.95], [dx * out * 0.9, y + 0.022, dz * out * 0.9, q], [dx * out * 1.02, y + 0.07, dz * out * 1.02, q], [dx * out * 1.03, top - 0.06, dz * out * 1.03, q], [dx * out * 1.03, top - 0.018, dz * out * 1.03, q * 0.7], [dx * out * 1.03, top, dz * out * 1.03, 0.002]], 7, 'cactus', { ao: [0.6, 1], tall: 0.6 })
      }
      return p
    }
  },
  barrel: {
    cells: ['cactus'],
    aspect: 1,
    build() {
      const p = new Plant()
      limb(p, [[0, -0.05, 0, 0.26], [0, 0.12, 0, 0.35], [0, 0.36, 0, 0.4], [0, 0.6, 0, 0.36], [0, 0.78, 0, 0.25], [0, 0.86, 0, 0.1], [0, 0.85, 0, 0.002]], 13, 'cactus', { ao: [0.5, 1] })
      return p
    }
  },
  /** Forked trunk, every branch ends in a ball of daggers. */
  joshua: {
    cells: ['bark', 'spikes'],
    aspect: 1,
    build(rand) {
      const p = new Plant()
      const ends = []
      const grow = (x, y, z, dx, dy, dz, r, depth) => {
        const l = (depth ? 0.17 : 0.34) * (0.8 + rand() * 0.45)
        const m = [x + dx * l * 0.5 + (rand() - 0.5) * 0.03, y + dy * l * 0.5, z + dz * l * 0.5 + (rand() - 0.5) * 0.03]
        const e = [x + dx * l, Math.min(0.9, y + dy * l + 0.02), z + dz * l]
        limb(p, [[x, y, z, r], [...m, r * 0.86], [...e, r * 0.74]], depth ? 5 : 7, 'bark', { ao: [0.5 + depth * 0.1, 0.8], tall: 0.5 })
        if (depth > 2 || (depth > 0 && rand() < 0.22) || e[1] > 0.84) return ends.push([...e, dx, dy, dz])
        const n = depth ? 2 : 3
        const turn = rand() * TAU
        for (let k = 0; k < n; k++) {
          const a = turn + (k / n) * TAU + (rand() - 0.5) * 0.9
          const s = 0.62 + rand() * 0.25
          const q = [dx * 0.45 + Math.cos(a) * s, 0.72 + rand() * 0.3, dz * 0.45 + Math.sin(a) * s]
          const len = Math.hypot(...q)
          grow(...e, q[0] / len, q[1] / len, q[2] / len, r * 0.72, depth + 1)
        }
      }
      grow(0, -0.03, 0, (rand() - 0.5) * 0.24, 1, (rand() - 0.5) * 0.24, 0.036, 0)
      for (const [x, y, z, dx, dy, dz] of ends) {
        const c = [x + dx * 0.03, y + dy * 0.03, z + dz * 0.03]
        for (let k = 0; k < 4; k++) {
          const a = k * 0.785 + rand() * 0.4
          card(p, c, k === 3 ? [0.1, 0.99, 0.1] : [Math.cos(a), 0.15, Math.sin(a)], 0.105 + rand() * 0.02, 'spikes', 0.95, 0.1)
        }
        card(p, [x - dx * 0.05, y - dy * 0.05, z - dz * 0.05], [Math.cos(x * 99), 0.2, Math.sin(x * 99)], 0.07, 'spikes', 0.5, 0)
      }
      return p
    }
  },
  /** Wands of thorny wood that fan out from the ground. */
  ocotillo: {
    cells: ['bark'],
    aspect: 1,
    build(rand) {
      const p = new Plant()
      for (let k = 0; k < 13; k++) {
        const a = k * 2.39996
        const s = 0.1 + 0.36 * Math.sqrt((k + 0.5) / 13)
        const h = 0.72 + rand() * 0.28
        const [dx, dz] = [Math.cos(a), Math.sin(a)]
        limb(p, [[dx * 0.015, -0.03, dz * 0.015, 0.0125], [dx * s * 0.42, h * 0.45, dz * s * 0.42, 0.011], [dx * s * 0.84, h * 0.84, dz * s * 0.84, 0.008], [dx * s, h, dz * s, 0.003]], 4, 'bark', { ao: [0.6, 1] })
      }
      return p
    }
  },
  /** Bare, weathered tree. */
  snag: {
    cells: ['bark'],
    aspect: 1,
    build(rand) {
      const p = new Plant()
      const grow = (x, y, z, d, r, l, depth) => {
        const bend = (rand() - 0.5) * 0.5
        const e = [x + d[0] * l, Math.min(0.99, y + d[1] * l), z + d[2] * l]
        limb(p, [[x, y, z, r], [x + d[0] * l * 0.5 + bend * l * 0.2, y + d[1] * l * 0.5, z + d[2] * l * 0.5 - bend * l * 0.16, r * 0.82], [...e, depth > 2 ? 0.0015 : r * 0.6]], depth ? 4 : 7, 'bark', { ao: [0.6 + depth * 0.1, 0.95], tall: 0.6 })
        if (depth > 2) return
        const n = depth ? 2 : 4
        for (let k = 0; k < n; k++) {
          const a = rand() * TAU
          const s = 0.7 + rand() * 0.5
          const q = [d[0] * 0.7 + Math.cos(a) * s, d[1] * 0.8 + 0.12 + rand() * 0.35, d[2] * 0.7 + Math.sin(a) * s]
          const len = Math.hypot(...q)
          const t = depth ? 1 : 0.55 + 0.45 * ((k + 1) / n)
          grow(x + (e[0] - x) * t, y + (e[1] - y) * t, z + (e[2] - z) * t, q.map(v => v / len), r * 0.55, l * (0.62 + rand() * 0.25), depth + 1)
        }
      }
      grow(0, -0.03, 0, [0.13, 0.98, -0.08], 0.034, 0.36, 0)
      return p
    }
  },
  /** Several leaning fans of different size, so no two sides look alike. */
  sagebrush: {
    cells: ['sage'],
    aspect: 1,
    build(rand) {
      const p = new Plant()
      const uv = [[0, 0], [1, 0], [1, 1], [0, 1]]
      for (let k = 0; k < 6; k++) {
        const a = k * 2.4 + rand()
        const d = k ? 0.1 + rand() * 0.16 : 0
        const [ox, oz] = [Math.cos(a) * d, Math.sin(a) * d]
        const w = (k ? 0.26 : 0.4) + rand() * 0.1
        const h = k ? 0.34 + rand() * 0.36 : 0.86
        for (const turn of [0.2, 1.75]) {
          const b = a + turn
          const [c, s] = [Math.cos(b) * w, Math.sin(b) * w]
          const [lx, lz] = [ox * 0.9 + (rand() - 0.5) * 0.1, oz * 0.9 + (rand() - 0.5) * 0.1]
          const q = [[ox - c, -0.03, oz - s], [ox + c, -0.03, oz + s], [ox + c + lx, h, oz + s + lz], [ox - c + lx, h, oz - s + lz]]
          p.quad(...q.map((v, i) => p.v(v, [v[0], 0.6 + v[1] * 0.5, v[2]], uvOf('sage', ...uv[i]), 0.4 + v[1] * 0.75, v[1] * 0.25)))
        }
      }
      return p
    }
  },
  yucca: {
    cells: ['blade'],
    aspect: 1,
    build(rand) {
      const p = new Plant()
      for (let k = 0; k < 30; k++) {
        const t = k / 29
        const a = k * 2.39996
        const lift = lerp(1.45, 0.12, Math.sqrt(t)) + (rand() - 0.5) * 0.16
        const l = 0.5 * (0.88 + rand() * 0.2)
        const [dx, dz] = [Math.cos(a), Math.sin(a)]
        const at = q => [dx * (0.02 + l * q * Math.cos(lift)), l * Math.sin(lift) * q + 0.03, dz * (0.02 + l * q * Math.cos(lift))]
        frond(p, [at(0), at(0.55), at(1)], 0.05, 'blade', { fold: -0.4, up: Math.abs(lift) > 1.2 ? [-dx, 0.3, -dz] : [0, 1, 0], radial: [dx * 0.5, 1, dz * 0.5], ao: [0.35, 1], bend: 0.35 })
      }
      return p
    }
  },
  straw: { cells: ['straw'], aspect: 1, build: rand => PLANTS.grass.build(rand, 'straw', 0.62) },
  brush: { cells: ['sage'], aspect: 1, build: rand => PLANTS.grass.build(rand, 'sage', 0.66) }
})
// tufts look their colour up under the name of the plant
Object.assign(LEAF, { brush: LEAF.sage })
PAINT.brush = PAINT.sage

// --- sowing -------------------------------------------------------------------------------------
const KINDS = [{ name: 'saguaro', seed: 1 }, { name: 'saguaro', seed: 4 }, { name: 'saguaro', seed: 9 }, { name: 'joshua', seed: 2 }, { name: 'ocotillo', seed: 1 }, { name: 'snag', seed: 3 }, { name: 'barrel', seed: 1 }, { name: 'sagebrush', seed: 1 }]
const BARREL = 6
const SAGE = 7

const HERBS = [{ name: 'straw', seed: 1, keep: 0.72 }, { name: 'straw', seed: 2, keep: 0.72 }, { name: 'brush', seed: 1, keep: 0.8 }, { name: 'yucca', seed: 1, keep: 0.95 }]

/**
 * open(x, z) is false on rock, floor(x, z, f) the height of the sand, light(x, z, out) the
 * baked light there. avoid: discs { x, z, r } kept free for buildings.
 */
export function plantDesert(ctx, { path, land, floor, light, open, shadows, avoid = [], timing = {} }) {
  const { half } = path
  const { tier } = ctx.quality
  const rand = makeRng('desert-plants')
  const items = new Items()
  const f = {}
  const vis = [1, 1]
  const n = land.noise
  const free = (x, z, r) => avoid.every(a => Math.hypot(x - a.x, z - a.z) > a.r + r)
  const put = (x, z, kind, size) => {
    const y = floor(x, z, f)
    light(x, z, vis)
    items.add(x, y - 0.04, z, size, rand() * TAU, kind, rand(), vis[0], vis[1])
  }
  const m = 250
  const { box } = path
  const cell = 9.5 / Math.sqrt(tier.trees)
  for (let gz = box.z0 - m; gz < box.z1 + m; gz += cell) {
    for (let gx = box.x0 - m; gx < box.x1 + m; gx += cell) {
      const x = gx + rand() * cell
      const z = gz + rand() * cell
      const [a, b, c] = [rand(), rand(), rand()]
      land.probe(x, z, f)
      const e = f.d - half
      if (e < 3.6 || f.d > m) continue
      // stands of plants with bare sand in between, more of them where they pass the driver
      const stand = smooth(0.4, 0.6, n(x / 310 + 0.8, z / 310 + 0.2))
      const near = smooth(70, 14, e)
      const chance = lerp(0.16, 0.6, stand) * lerp(0.4, 1.15, near)
      if (a > chance || !open(x, z) || !free(x, z, 1.5)) continue
      if (e > 7 && b < 0.13) {
        // cacti on one side of the country, joshua trees on the other
        const wood = n(x / 460 + 0.35, z / 460 + 0.6)
        const kind = c < 0.09 ? 5 : c < 0.2 ? 4 : wood > 0.52 ? 3 : Math.floor(c * 97) % 3
        put(x, z, kind, kind === 3 ? 4 + c * 4 : kind === 4 ? 3 + c * 9 : kind === 5 ? 5 + c * 30 : 4.2 + ((c * 31) % 1) * 5.2)
      } else if (b < 0.2) put(x, z, BARREL, 0.45 + c * 0.7)
      else put(x, z, SAGE, 0.8 + c * c * 1.5)
    }
  }
  // single tall ones close to the road for the sense of speed
  const p = {}
  for (let s = 30; s < path.length - 20; s += 17 + rand() * 34) {
    const side = rand() > 0.5 ? 1 : -1
    path.at(s, p)
    const e = half + 6.5 + rand() * 7
    const x = p.x + p.rx * side * e
    const z = p.z + p.rz * side * e
    if (path.project(x, z, f).distance < half + 6 || !open(x, z) || !free(x, z, 3)) continue
    const wood = n(x / 460 + 0.35, z / 460 + 0.6)
    const k = rand()
    if (k < 0.5) put(x, z, wood > 0.52 ? 3 : Math.floor(rand() * 3), 4.4 + rand() * 4)
    else if (k < 0.62) put(x, z, 5, 5 + rand() * 2.5)
    else for (let i = 0; i < 3; i++) put(x + (rand() - 0.5) * 4, z + (rand() - 0.5) * 4, k < 0.8 ? SAGE : BARREL, k < 0.8 ? 1 + rand() : 0.5 + rand() * 0.6)
  }
  const plants = createPlants(ctx, items, KINDS, { cells: ['cactus', 'bark', 'spikes', 'sage'], shadows, radius: 60, tint: [1.15, 1, 1.12] })
  createShade(ctx, land, plants.set, { strength: 0.6, shape: (kind, t) => (kind < 3 ? 0.055 : kind === 3 ? 0.05 + 0.16 * smooth(0.35, 0.7, t) : kind === SAGE ? 0.42 * (1 - t * 0.7) : kind === BARREL ? 0.36 : 0.05 + 0.08 * t) })
  timing.plants = plants.count

  let tufts = null
  if (tier.grass > 0) {
    const sow = function* () {
      const r = makeRng('desert-tufts')
      const herbs = new Items()
      const g = {}
      const v = [1, 1]
      const per = 2.1 / tier.grass
      let k = 0
      for (let s = 0; s < path.length; s += 1.5) {
        path.at(s, g)
        for (const side of [-1, 1]) {
          for (let e = 1.9; e < 27; e += per * (1 + e * 0.06)) {
            const q = half + e + (r() - 0.5) * per
            const j = (r() - 0.5) * 1.8
            const x = g.x + g.rx * side * q + g.fx * j
            const z = g.z + g.rz * side * q + g.fz * j
            const [a, b, c, d] = [r(), r(), r(), r()]
            const patch = smooth(0.38, 0.6, n(x / 90 + 0.1, z / 90 + 0.7))
            if (a > lerp(0.2, 0.8, patch) * smooth(1.2, 3.6, e + b * 1.5)) continue
            const y = floor(x, z, f)
            if (f.d < half + 1.5 || !open(x, z) || !free(x, z, 0)) continue
            light(x, z, v)
            herbs.add(x, y - 0.03, z, 0.42 + b * b * 0.66, d * TAU, c > 0.9 ? 3 : c > 0.62 ? 2 : c > 0.3 ? 1 : 0, a, v[0], v[1])
          }
        }
        if (++k % 14 === 0) yield
      }
      yield
      tufts = createTufts(ctx, herbs, HERBS, { ground: [0.45, 0.24, 0.13], radius: 44, capacity: 1300 })
      timing.tufts = tufts.count
    }
    tuftAtlas(HERBS)
    ctx.job(sow(), 2)
  }
  return {
    update(camera) {
      plants.update(camera)
      tufts?.update(camera)
    }
  }
}
// the yucca tuft uses its blade cell for the mean colour
Object.assign(LEAF, { yucca: LEAF.blade })
PAINT.yucca = PAINT.blade

// --- tumbleweeds ------------------------------------------------------------------------------------
/** A handful of dry balls that the wind keeps rolling along the course near the camera. */
export function createTumbleweeds(ctx, { path, floor, light, open, count = 7 }) {
  const { THREE } = ctx
  const atlas = foliageAtlas(['twigs'])
  const { data, width, height } = atlas.levels[0]
  const tex = ctx.texture(data, width, height, { srgb: true, clamp: true, aniso: 2 })
  const ball = new Plant()
  for (const nrm of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.58, 0.58, 0.58], [-0.58, 0.58, 0.58], [0.58, -0.58, 0.58]]) card(ball, [0, 0, 0], nrm, 1, 'twigs')
  const g = ctx.own(new THREE.InstancedBufferGeometry())
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(ball.pos), 3))
  g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(ball.uv), 2))
  g.setIndex(ball.idx)
  const iA = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage)
  const iB = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage)
  g.setAttribute('iA', iA)
  g.setAttribute('iB', iB)
  g.instanceCount = count
  const material = ctx.own(
    shaderMaterial(ctx, {
      head: true,
      side: THREE.DoubleSide,
      alphaToCoverage: true,
      uniforms: { uLeaves: { value: tex } },
      vertex: /* glsl */ `
attribute vec4 iA, iB; // centre, size | roll, heading, sun, sky
varying vec2 vUv, vS;
varying vec3 vN;
void main() {
  float c = cos(iB.x), s = sin(iB.x), d = cos(iB.y), e = sin(iB.y);
  vec3 p = position;
  p.yz = mat2(c, s, -s, c) * p.yz;
  p.xz = mat2(d, -e, e, d) * p.xz;
  vN = p;
  vUv = uv;
  vS = iB.zw;
  vec4 w = vec4(iA.xyz + p * iA.w, 1.0);
  vAxW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
      fragment: /* glsl */ `
varying vec2 vUv, vS;
varying vec3 vN;
uniform sampler2D uLeaves;
void main() {
  vec4 t = texture2D(uLeaves, vUv);
  float a = clamp((t.a - 0.4) / max(fwidth(t.a), 0.1) + 0.5, 0.0, 1.0);
  if (a < 0.25) discard;
  vec3 n = normalize(vN + vec3(0.0, 0.2, 0.0));
  float l = clamp((dot(n, uAxSun) + 0.45) / 1.45, 0.0, 1.0) * vS.x * axCloudShadow(vAxW);
  float ao = 0.45 + 0.55 * length(vN);
  vec3 c = t.rgb * ao * (uAxSunCol * 0.31831 * l + axAmbient(n) * vS.y);
  #ifdef AX_HEAD
    for (int i = 0; i < AX_HEAD; i++) { vec3 h; float q = axHead(i, vAxW, h); c += t.rgb * q * vec3(1.0, 0.95, 0.86) * 0.12 * ao; }
  #endif
  gl_FragColor = vec4(axTone(axFog(c, vAxW)), a);
  #include <colorspace_fragment>
}`
    })
  )
  const mesh = new THREE.Mesh(g, material)
  mesh.name = 'tumbleweeds'
  mesh.frustumCulled = false
  mesh.matrixAutoUpdate = false
  mesh.renderOrder = 26
  ctx.root.add(mesh)
  const { half } = path
  const rand = makeRng('tumble')
  const list = Array.from({ length: count }, () => ({ s: NaN }))
  const p = {}
  const q = {}
  const vis = [1, 1]
  let first = true
  return function update(frame) {
    const cam = frame.camera.position
    path.project(cam.x, cam.z, q)
    const here = q.s
    path.at(here, p)
    const e = frame.camera.matrixWorld.elements
    const dir = -e[8] * p.fx - e[10] * p.fz < 0 ? -1 : 1
    list.forEach((w, i) => {
      let ahead = (w.s - here) * dir
      if (path.closed && Math.abs(ahead) > path.length / 2) ahead -= Math.sign(ahead) * path.length
      if (!(ahead > -14 && ahead < 210)) {
        w.s = here + dir * (first ? 14 + (i / count) * 150 + rand() * 16 : 95 + rand() * 95)
        if (path.closed) w.s = ((w.s % path.length) + path.length) % path.length
        w.side = rand() > 0.5 ? 1 : -1
        w.lat = 3.4 + rand() ** 1.5 * 11
        w.size = 0.3 + rand() * 0.34
        w.speed = (2 + rand() * 4.5) * (rand() > 0.25 ? 1 : -1)
        w.hop = rand() * 9
        w.roll = rand() * TAU
      }
      const v = w.speed * (0.75 + 0.35 * Math.sin(frame.time * 0.5 + w.hop))
      w.s += v * frame.dt
      w.lat = clamp(w.lat + Math.sin(frame.time * 0.21 + w.hop) * 0.6 * frame.dt, 2.6, 15)
      w.roll += (v * frame.dt) / w.size
      path.at(path.closed ? ((w.s % path.length) + path.length) % path.length : clamp(w.s, 0, path.length), p)
      const x = p.x + p.rx * w.side * (half + w.lat)
      const z = p.z + p.rz * w.side * (half + w.lat)
      const seen = open(x, z) && path.project(x, z, q).distance > half + 1.8
      const y = floor(x, z) + w.size * 0.82 + Math.abs(Math.sin(w.roll * 0.5 + w.hop)) * w.size * 0.4
      light(x, z, vis)
      iA.array.set([x, y, z, seen ? w.size : 0], i * 4)
      iB.array.set([w.roll, p.yaw + Math.PI, vis[0], vis[1]], i * 4)
    })
    first = false
    iA.needsUpdate = iB.needsUpdate = true
  }
}
