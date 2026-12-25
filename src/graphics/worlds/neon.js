// NEON CITY: a harbour metropolis after dark. The town is planned from the course alone: where
// the water lies, which streets cross, where motorways pass overhead and how high the quarters
// grow. Wet asphalt mirrors the street walls through a baked strip instead of a second pass.
import { M } from '../core/geo.js'
import { clamp, lerp, makeRng, mod, smooth } from '../core/math.js'
import { createLamps } from '../core/lamps.js'
import { City, createGlow, FAC, facadeMaterial, facing, floorOf, GLOW_GLSL, glowUniforms, MIRROR, mirrorUniforms, paintSkyline, Strip } from '../core/facade.js'
import { createRoad } from '../track/road.js'
import { startLights } from './alpine.js'
import { block, createKit, SURF } from './kit.js'
import { createProps } from './props.js'
import { signSheet } from './signs.js'
import { sweep } from './verge.js'
import {
  ADS, bin, bollard, chevronBoard, containers, crane, crates, createBeacons, createHarbour, createLetters, createLines, createScreens, createSteam,
  createTraffic, deck, ferrisWheel, groundMaterial, HUE, INK, KIT_SURF, LINE, pillar, planter, railing, routeY, shelter, signBridge, stall, startGantry,
  streetLamp, suspension, trafficLight, vending
} from './neon-props.js'
import { createLife, sideStreet } from './neon-life.js'

const TAU = Math.PI * 2
const OFF = 7 // street wall behind the road edge
const BASIN = 540 // width of the harbour
const SINK = 0.45 // the coarse ground stays below road and pavement

export const neon = {
  id: 'neon',
  apron: [56, 150],
  lighting: {
    clear: {
      night: 1, sunElevation: 2, sunAzimuth: 38, energy: 4.2, sunScale: 0, stars: 0, mie: 1.2,
      nightScale: [0.022, 0.047, 0.1], nightBase: [0.0014, 0.0042, 0.0155], cityGlow: [0.022, 0.017, 0.02], skyTint: [1, 1, 1]
    },
    sunset: {
      night: 1, sunElevation: 2, sunAzimuth: 24, energy: 5, sunScale: 0, stars: 0, mie: 2.2,
      nightScale: [0.105, 0.045, 0.045], nightBase: [0.0054, 0.0024, 0.0125], cityGlow: [0.036, 0.014, 0.016], skyTint: [1, 1, 1]
    },
    sunrise: {
      night: 1, sunElevation: 2, sunAzimuth: -32, energy: 5, sunScale: 0, stars: 0.12, mie: 1.8,
      nightScale: [0.075, 0.05, 0.078], nightBase: [0.0036, 0.0036, 0.0135], cityGlow: [0.028, 0.017, 0.021], skyTint: [1, 1, 1]
    },
    night: {
      night: 1, sunElevation: 30, sunAzimuth: 60, energy: 4.2, sunScale: 0, stars: 0,
      nightScale: [0.003, 0.004, 0.006], nightBase: [0.0014, 0.0021, 0.0048], cityGlow: [0.034, 0.022, 0.019]
    },
    rain: {
      night: 1, sunElevation: 30, energy: 4.2, sunScale: 0, stars: 0, overcast: 1, overcastLevel: 0.004,
      nightScale: [0.003, 0.004, 0.006], nightBase: [0.0036, 0.0042, 0.0066], cityGlow: [0.032, 0.024, 0.024]
    },
    any: {
      exposure: 5, contrast: 1.05, saturation: 1.1, tint: [1, 1, 1], fill: 2.2, fillTint: [1, 1, 1], envGain: 1.5, shadow: 0, cloudShadow: 0,
      lamps: 1, headlights: 1, wetness: 0.55, fogDensity: 0.00085, fogFalloff: 0.0045, cloudCover: 0.45, cirrus: 0.3
    }
  },
  build
}

// --- plan of the town --------------------------------------------------------------------------
const plans = new WeakMap()
function planOf(path) {
  if (!plans.has(path)) plans.set(path, plan(path))
  return plans.get(path)
}

const overlap = (a, b, gap) => {
  for (const [p, q] of [[a, b], [b, a]]) {
    for (let i = 0; i < p.length; i++) {
      const j = (i + 1) % p.length
      const nx = p[j][1] - p[i][1]
      const nz = p[i][0] - p[j][0]
      const l = Math.hypot(nx, nz) || 1
      let a0 = Infinity
      let a1 = -Infinity
      let b0 = Infinity
      let b1 = -Infinity
      for (const v of p) {
        const d = (v[0] * nx + v[1] * nz) / l
        a0 = Math.min(a0, d)
        a1 = Math.max(a1, d)
      }
      for (const v of q) {
        const d = (v[0] * nx + v[1] * nz) / l
        b0 = Math.min(b0, d)
        b1 = Math.max(b1, d)
      }
      if (a0 > b1 + gap || b0 > a1 + gap) return false
    }
  }
  return true
}
/** Footprints already in use, hashed on a coarse grid. */
class Taken {
  constructor(size = 64) {
    this.size = size
    this.map = new Map()
  }
  *cells(poly) {
    const xs = poly.map(p => p[0])
    const zs = poly.map(p => p[1])
    for (let i = Math.floor(Math.min(...xs) / this.size); i <= Math.floor(Math.max(...xs) / this.size); i++)
      for (let j = Math.floor(Math.min(...zs) / this.size); j <= Math.floor(Math.max(...zs) / this.size); j++) yield i * 4096 + j
  }
  add(poly) {
    for (const k of this.cells(poly)) this.map.has(k) ? this.map.get(k).push(poly) : this.map.set(k, [poly])
    return poly
  }
  hits(poly, gap = 0) {
    for (const k of this.cells(poly)) for (const q of this.map.get(k) || []) if (overlap(poly, q, gap)) return true
    return false
  }
}
/** Rectangle in the corner order of City: front (towards +z for a = 0), right, back, left. */
const rect = (x, z, w, d, a = 0) => {
  const c = Math.cos(a)
  const s = Math.sin(a)
  return [[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]].map(([u, v]) => [x + u * c + v * s, z - u * s + v * c])
}

const QUARTERS = {
  neon: { led: [1, 0.1, 0.55], warm: 0.35, lots: [10, 21], depth: [14, 21], cross: [80, 60] },
  harbour: { led: [0.08, 0.7, 1], warm: 0.6, lots: [18, 32], depth: [18, 25], cross: [100, 60] },
  finance: { led: [0.55, 0.78, 1], warm: 0.1, lots: [26, 42], depth: [24, 30], cross: [110, 50] },
  works: { led: [1, 0.45, 0.06], warm: 0.85, lots: [24, 44], depth: [22, 30], cross: [130, 60] },
  home: { led: [0.2, 0.9, 0.75], warm: 0.7, lots: [13, 24], depth: [14, 20], cross: [85, 60] }
}

function plan(path) {
  const { half, length, closed } = path
  const n = Math.max(12, Math.round(length / 8))
  const P = Array.from({ length: closed ? n : n + 1 }, (_, i) => ({ ...path.at((i / n) * length, {}), s: (i / n) * length }))
  const q = {}
  const dist = (x, z) => {
    let b = Infinity
    for (const p of P) {
      const d = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z)
      if (d < b) b = d
    }
    return Math.sqrt(b)
  }
  const level0 = path.box.y0
  const flat = path.box.y1 - level0 < 0.3
  const knots = P.filter((_, i) => i % 3 === 0)
  /** Height of the streets: exact beside the course, a smooth surface between its legs. */
  const ground = (x, z) => {
    if (flat) return level0
    let sum = 0
    let w = 0
    for (const k of knots) {
      const e = 1 / ((k.x - x) ** 2 + (k.z - z) ** 2 + 400) ** 2
      sum += k.y * e
      w += e
    }
    const h = sum / w
    if (dist(x, z) > half + 40) return h
    path.project(x, z, q)
    return lerp(q.y, h, smooth(half + 12, half + 34, q.distance))
  }
  const early = s => (closed ? Math.min(mod(s, length), length - mod(s, length)) : Math.abs(s - path.line))

  // --- harbour: the side of the town that the course follows for the longest time
  let bay = null
  for (let k = 0; k < 72; k++) {
    const a = (k / 72) * TAU
    const nx = Math.cos(a)
    const nz = Math.sin(a)
    let top = -Infinity
    for (const p of P) top = Math.max(top, p.x * nx + p.z * nz)
    let score = 0
    for (const p of P) {
      const e = top - (p.x * nx + p.z * nz)
      if (e < 24) score += (1 - e / 48) * (early(p.s) < 170 ? -0.6 : 1)
    }
    // the first straight should run towards the water
    score += 3 * (P[0].fx * nx + P[0].fz * nz)
    if (!bay || score > bay.score) bay = { score, nx, nz, top }
  }
  const { nx, nz } = bay
  const ux = -nz
  const uz = nx
  const shore = bay.top + half + 13
  const U = (x, z) => x * ux + z * uz
  const V = (x, z) => x * nx + z * nz
  const XZ = (u, v) => [u * ux + v * nx, u * uz + v * nz]
  const quay = P.filter(p => shore - V(p.x, p.z) < half + 40 && Math.abs(p.rx * nx + p.rz * nz) > 0.8).map(p => p.s)
  const mid = quay.length ? quay[Math.floor(quay.length / 2)] : length * 0.3
  const run = { from: mid, to: mid }
  for (const s of quay) {
    if (Math.abs(s - mid) > 500) continue
    run.from = Math.min(run.from, s)
    run.to = Math.max(run.to, s)
  }
  /** Open view across the water on this side of the course. */
  const open = (s, side) => {
    path.at(s, q)
    const c = (q.rx * nx + q.rz * nz) * side
    return c > 0.3 && (shore - V(q.x, q.z)) / c < half + 62
  }

  // --- elevated roads, straight lines across the town
  const crossings = (px, pz, dx, dz) => {
    const out = []
    for (let i = 0; i < P.length - (closed ? 0 : 1); i++) {
      const a = P[i]
      const b = P[(i + 1) % P.length]
      const sa = (a.x - px) * dz - (a.z - pz) * dx
      const sb = (b.x - px) * dz - (b.z - pz) * dx
      if (sa === 0 || sa * sb < 0) out.push({ s: a.s + (sa / (sa - sb || 1)) * (length / n), sin: Math.abs(a.fx * dz - a.fz * dx) })
    }
    return out
  }
  const usable = (list, taken = []) => list.length > 0 && list.length < 4 && list.every(c => c.sin > 0.62 && early(c.s) > 120 && (closed || length - c.s > 60) && taken.every(t => Math.abs(t.s - c.s) > 95))
  const lo = [Infinity, Infinity]
  const hi = [-Infinity, -Infinity]
  for (const p of P) {
    for (const [i, v] of [U(p.x, p.z), V(p.x, p.z)].entries()) {
      lo[i] = Math.min(lo[i], v)
      hi[i] = Math.max(hi[i], v)
    }
  }
  const pick = (from, to, make, rate, taken) => {
    let best = null
    for (let c = from; c <= to; c += 8) {
      const line = make(c)
      const list = crossings(...line)
      if (!usable(list, taken)) continue
      const score = rate(list)
      if (!best || score > best.score) best = { score, line, list }
    }
    return best
  }
  const routes = []
  // the bridge leaves at the end of the promenade, so the view over the water stays open
  const bridge = pick(lo[0] - 20, hi[0] + 20, u => [...XZ(u, 0), nx, nz], list => {
    const share = list.map(c => (c.s - run.from) / Math.max(run.to - run.from, 1))
    return list.length + Math.max(...share.map(k => 3 * Math.exp(-(((k - 0.92) / 0.13) ** 2)))) - (share.some(k => k > -0.12 && k < 0.6) ? 3 : 0)
  })
  const south = lo[1] - 900
  const far = shore + BASIN
  {
    // without a suitable crossing the bridge still leaves the town beside the course
    const line = bridge ? bridge.line : [...XZ(hi[0] + 90, 0), nx, nz]
    const v0 = V(line[0], line[1])
    const deckY = Math.max(...(bridge ? bridge.list.map(c => path.at(c.s, q).y) : [level0])) + 10.6
    routes.push({
      x: line[0] + nx * (south - v0), z: line[1] + nz * (south - v0), dx: nx, dz: nz, length: far + 260 - south, y0: deckY, dy: 21, t0: shore - 190 - south, t1: shore + 150 - south,
      lanes: [-5.4, -2.2, 2.2, 5.4], speed: 25, gap: 30, crossings: bridge?.list || [], bridge: [shore - 26 - south, far + 26 - south]
    })
  }
  // the second one keeps its distance from the start, the bridge and itself
  const apart = (a, b) => (closed ? Math.min(mod(a - b, length), mod(b - a, length)) : Math.abs(a - b))
  const ring = pick(lo[1] + 30, shore - 90, v => [...XZ(0, v), ux, uz], list => {
    const others = [0, ...routes[0].crossings.map(c => c.s)]
    const room = Math.min(...list.map((c, i) => Math.min(...[...others, ...list.slice(0, i).map(e => e.s)].map(o => apart(c.s, o)))))
    return list.length + Math.min(room, 260) / 200
  }, routes[0].crossings)
  if (ring) {
    const u0 = lo[0] - 1100
    let y = Math.max(...ring.list.map(c => path.at(c.s, q).y)) + 9.4
    // both motorways pass above each other
    if (Math.abs(y - routes[0].y0) < 5.5) y = routes[0].y0 + 7
    routes.push({ x: ring.line[0] + ux * u0, z: ring.line[1] + uz * u0, dx: ux, dz: uz, length: hi[0] - lo[0] + 2200, y0: y, dy: 0, t0: 0, t1: 1, lanes: [-5.4, -2.2, 2.2, 5.4], speed: 23, gap: 36, crossings: ring.list })
  }
  const over = routes.flatMap(r => r.crossings.map(c => c.s))

  // --- covered street on a straight without neighbours
  let under = null
  for (let L = 104; L >= 72 && !under; L -= 8) {
    let best = 0
    for (let s = 150; s + L < (closed ? length : path.to) - 150; s += 8) {
      let bend = 0
      for (let e = 0; e <= L; e += 8) bend = Math.max(bend, Math.abs(path.bend(s + e, 30)))
      if (bend > 1 / 250 || path.ramps.some(r => r.end > s - 20 && r.start < s + L + 20)) continue
      if (over.some(o => o > s - 45 && o < s + L + 45) || (s + L > run.from - 30 && s < run.to + 30)) continue
      let clear = true
      for (const e of [0, L / 2, L]) {
        for (const sg of [-1, 1]) {
          path.at(s + e, q)
          const x = q.x + q.rx * sg * (half + 26)
          const z = q.z + q.rz * sg * (half + 26)
          if (dist(x, z) < half + 20 || V(x, z) > shore - 10) clear = false
        }
      }
      if (!clear) continue
      const score = 2000 - Math.abs(s - length * 0.62) - bend * 6e4
      if (score > best) {
        best = score
        under = { from: s, to: s + L }
      }
    }
  }

  // --- quarters
  const works = ring ? ring.list.map(c => c.s).sort((a, b) => early(b) - early(a))[0] : length * 0.68
  const quarter = s => {
    const e = closed && mod(s, length) > length / 2 ? mod(s, length) - length : closed ? mod(s, length) : s
    if (e > -170 && e < 240) return 'neon'
    if (s > run.from - 30 && s < run.to + 20) return 'harbour'
    if (s >= run.to + 20 && s < run.to + 330) return 'finance'
    if (Math.abs(s - works) < 130) return 'works'
    return 'home'
  }
  // town centre, opposite bank, quarter behind the start, a last cluster beyond the bay
  const money = path.at(clamp(run.to + 170, 0, length), {})
  const inward = 60 * (path.inner || 1)
  const bank = XZ((lo[0] + hi[0]) / 2 - 60, far + 150)
  const west = XZ(lo[0] - 420, shore - 330)
  const hearts = [
    { x: money.x - money.rx * inward, z: money.z - money.rz * inward, h: 205, r: 190 },
    { x: bank[0], z: bank[1], h: 215, r: 300 },
    { x: P[0].x - P[0].fx * 260, z: P[0].z - P[0].fz * 260, h: 130, r: 170 },
    { x: west[0], z: west[1], h: 165, r: 210 }
  ]
  const tall = (x, z) => hearts.reduce((s, c) => s + c.h * Math.exp(-((x - c.x) ** 2 + (z - c.z) ** 2) / (2 * c.r * c.r)), 24)

  // --- lots along the course
  const rand = makeRng('neon' + Math.round(length))
  const taken = new Taken()
  const solid = new Taken() // without the motorways
  for (const r of routes) {
    for (let t = 0; t < r.length; t += 80) {
      const e = Math.min(t + 80, r.length)
      taken.add([[t, 11], [e, 11], [e, -11], [t, -11]].map(([a, b]) => [r.x + r.dx * a - r.dz * b, r.z + r.dz * a + r.dx * b]))
    }
  }
  if (!closed) {
    // the street goes on behind both ends of a stage
    for (const [p, sg] of [[P[0], -1], [P[P.length - 1], 1]]) {
      taken.add([[0, -1], [150, -1], [150, 1], [0, 1]].map(([a, b]) => [p.x + p.fx * a * sg + p.rx * b * (half + OFF), p.z + p.fz * a * sg + p.rz * b * (half + OFF)]))
    }
  }
  const at = (s, lat) => {
    path.at(s, q)
    return [q.x + q.rx * lat, q.z + q.rz * lat]
  }
  const lots = []
  const streets = []
  for (const side of [1, -1]) {
    let s = closed ? 0 : -8
    const end = closed ? length : length + 8
    let next = 46 + rand() * 40 + (side > 0 ? 0 : 24)
    while (s < end - 6) {
      const Q = QUARTERS[quarter(s)]
      if (under && s > under.from - 9.5 && s < under.to + 5) {
        s = under.to + 5
        next = s + 60
        continue
      }
      if (s > next) {
        streets.push({ s: s + 6.5, side })
        s += 13
        next = s + Q.cross[0] + rand() * Q.cross[1]
        continue
      }
      const w = lerp(Q.lots[0], Q.lots[1], rand())
      const bend = path.bend(s + w / 2, 24)
      const setback = OFF + (quarter(s) === 'finance' && rand() > 0.5 ? 3.5 : 0)
      let ds = w / clamp(1 + bend * side * (half + OFF), 0.4, 2.2)
      if (under && s < under.from && s + ds > under.from - 9) ds = under.from - 9 - s
      if (s + ds > end - 7) ds = end - s
      const s0 = clamp(s, 0, length)
      const s1 = clamp(s + ds, 0, length)
      s += ds
      if (s1 - s0 < 5) continue
      if (open(s0, side) || open(s1, side)) continue
      const deep = lerp(Q.depth[0], Q.depth[1], rand())
      for (const k of [1, 0.72, 0.5]) {
        const front = side * (half + setback)
        const back = side * (half + setback + deep * k)
        const [a, b] = side > 0 ? [s1, s0] : [s0, s1]
        const poly = [at(a, front), at(b, front), at(b, back), at(a, back)]
        const f = facing(poly[0], poly[1])
        const bx = poly[2][0] - poly[3][0]
        const bz = poly[2][1] - poly[3][1]
        if (bx * f.ux + bz * f.uz < f.w * 0.4 || f.w < 5) continue
        const free = [poly[2], poly[3], [(poly[2][0] + poly[3][0]) / 2, (poly[2][1] + poly[3][1]) / 2]].every(p => dist(p[0], p[1]) > half + OFF + 1 && V(p[0], p[1]) < shore - 3)
        const fm = f.at(f.w / 2)
        if (!free || dist(fm[0], fm[1]) < half + OFF - 1.6 || taken.hits(poly, -0.6)) continue
        path.at((s0 + s1) / 2, q)
        lots.push({ s0, s1, side, poly, f, y: q.y, quarter: quarter((s0 + s1) / 2), seed: Math.floor(rand() * 1e6) })
        taken.add(solid.add(poly))
        break
      }
    }
  }

  // --- blocks on the street grid behind
  const blocks = []
  const pitch = [58, 54]
  const R = 330
  const wet = (x, z) => V(x, z) > shore - 12 && V(x, z) < far + 14
  const angle = Math.atan2(-uz, ux)
  const parts = [[0, 0, 43, 39]]
  for (const a of [-11, 11]) for (const b of [-10, 10]) parts.push([a, b, 20, 18])
  for (let j = Math.floor((lo[1] - R) / pitch[1]); j * pitch[1] < shore; j++) {
    for (let i = Math.floor((lo[0] - R) / pitch[0]); i * pitch[0] < hi[0] + R; i++) {
      const u = (i + 0.5) * pitch[0]
      const v = (j + 0.5) * pitch[1]
      for (const [k, [du, dv, w, d]] of parts.entries()) {
        const [x, z] = XZ(u + du, v + dv)
        const free = dist(x, z)
        if (free < half + OFF + d * 0.5 + 2) continue
        const poly = rect(x, z, w, d, angle)
        if (poly.some(p => wet(p[0], p[1]) || dist(p[0], p[1]) < half + OFF + 1.5) || taken.hits(poly, 0.8)) continue
        taken.add(solid.add(poly))
        blocks.push({ x, z, w, d, a: angle, h: tall(x, z) * (0.5 + 0.95 * rand()) * (k ? 0.62 : 1) + 8, free, y: ground(x, z), seed: Math.floor(rand() * 1e6) })
        if (!k) break
      }
    }
  }
  // what is left below the motorways and between the houses becomes a yard
  const yards = []
  for (const side of [1, -1]) {
    for (let s = 24; s < length - 24; s += 4) {
      if (open(s, side) || (under && s > under.from - 22 && s < under.to + 22) || streets.some(t => t.side === side && Math.abs(t.s - s) < 14)) continue
      const poly = [[s - 7, 12.4], [s + 7, 12.4], [s + 7, 17], [s - 7, 17]].map(([a, e]) => at(a, side * (half + e)))
      if (solid.hits(poly, 0.4) || poly.some(p => dist(p[0], p[1]) < half + 11.5 || V(p[0], p[1]) > shore - 8)) continue
      // pillars stand below the middle of the deck
      if (poly.some(p => routes.some(r => Math.abs((p[1] - r.z) * r.dx - (p[0] - r.x) * r.dz) < 3.4))) continue
      yards.push({ s, side })
      s += 12
    }
  }

  // opposite bank in rows, then a loose skyline up to the horizon
  const skyline = []
  for (let row = 0; row < 3; row++) {
    for (let u = lo[0] - 900; u < hi[0] + 900; u += 34 + rand() * 24) {
      const [x, z] = XZ(u, far + 34 + row * 62 + rand() * 18)
      const poly = rect(x, z, 40, 34, angle)
      if (taken.hits(poly, 3)) continue
      taken.add(poly)
      skyline.push({ x, z, w: 22 + rand() * 18, d: 20 + rand() * 16, a: angle, h: tall(x, z) * (0.35 + 1.05 * rand() ** 1.4) + 14, y: ground(x, z), seed: Math.floor(rand() * 1e6), bank: row === 0 })
    }
  }
  const reach = path.radius + R
  for (let k = 0, tries = 0; k < 430 && tries < 2600; tries++) {
    const a = rand() * TAU
    const r = reach * 0.9 + 1900 * rand() ** 1.35
    const x = path.center.x + Math.cos(a) * r
    const z = path.center.z + Math.sin(a) * r
    if (wet(x, z) || (V(x, z) > shore && r > 2100)) continue
    const poly = rect(x, z, 48, 44, angle)
    if (dist(x, z) < half + 90 || taken.hits(poly, 6)) continue
    taken.add(poly)
    // towers gather in a few directions, which gives the horizon its rhythm
    const boost = 1 + 1.1 * Math.exp(-((mod(a * 2.3, 1.9) - 0.9) ** 2) * 9)
    skyline.push({ x, z, w: 24 + rand() * 28, d: 22 + rand() * 24, a: angle, h: (tall(x, z) * 0.6 + 26) * (0.5 + 1.1 * rand()) * boost, y: ground(x, z), seed: Math.floor(rand() * 1e6) })
    k++
  }
  // wheel on a pier in the axis of the start straight
  const toward = P[0].fx * nx + P[0].fz * nz
  let wheel = null
  if (toward > 0.45) {
    const t = (shore + 66 - V(P[0].x, P[0].z)) / toward
    if (t < 900) wheel = [P[0].x + P[0].fx * t - P[0].rx * 6, P[0].z + P[0].fz * t - P[0].rz * 6]
  }
  if (!wheel) {
    const p = path.at(lerp(run.from, run.to, 0.4), {})
    const e = shore + 70 - V(p.x, p.z)
    wheel = [p.x + nx * e, p.z + nz * e]
  }
  return { dist, ground, solid, level0, nx, nz, ux, uz, shore, far, U, V, XZ, lo, hi, run, open, routes, under, quarter, lots, streets, yards, blocks, skyline, wheel, over, early, tall }
}

// --- houses ------------------------------------------------------------------------------------
const WORDS = {
  tall: ['HOTEL', 'KARAOKE', 'RAMEN', 'SUSHI', 'BAR', 'JAZZ', 'CLUB', 'ARCADE', 'NOODLE', 'DINER', 'BOWLING', 'KAZOKU', 'ONDORI', 'BILLIARD', 'TATTOO', 'CINEMA', 'SPA', 'CASINO', 'LOUNGE', 'ROOFTOP', 'DANCE', 'GRILL'],
  shop: ['RAMEN 24', 'CLUB ION', 'KAZOKU', 'PULSE ARCADE', 'ONDORI', 'BAR LUNA', 'SUSHI TEN', 'NIGHT MARKET', 'VINYL ROOM', 'NOODLE HOUSE', 'COCKTAILS', 'CAFE AURORA', 'NEON DINER', 'KYOMO SHOP', 'TEA HOUSE', 'STUDIO 9'],
  home: ['MARKET 24H', 'PHARMACY', 'BAKERY', 'LAUNDRY', 'BOOKS', 'FLOWERS', 'BARBER', 'CAFE MIRA', 'PIZZERIA', 'GROCERY', 'KIOSK', 'GYM', 'TAILOR', 'BIKES', 'OPTICIAN'],
  bank: ['MERIDIAN', 'NEXARA', 'ORBIQ', 'ZENTARO', 'LUMARA', 'VOLTA', 'ARCUS', 'NORDLYS', 'HELIO'],
  works: ['KRATO TYRES', 'HARBOUR FREIGHT', 'DOCK 7', 'VOLTA DEPOT', 'COLD STORE', 'PIER PARKING', 'HELIO OIL', 'STEEL WORKS'],
  hotel: ['HOTEL MIRELLE', 'MIRADOR', 'HARBOUR VIEW', 'GRAND QUAY', 'AQUA LOUNGE', 'PIER ONE', 'OYSTER BAR'],
  court: ['CASA NOVA', 'PARKSIDE', 'MIRA COURT', 'LINDEN']
}
const NEONS = [HUE.pink, HUE.cyan, HUE.red, HUE.amber, HUE.violet, HUE.teal, HUE.green, HUE.magenta, HUE.blue, HUE.yellow, HUE.warm, HUE.white]
const COOLS = [HUE.white, HUE.cyan, HUE.blue, [0.8, 0.9, 1]]
const WALLS = [[0.17, 0.15, 0.14], [0.2, 0.19, 0.18], [0.13, 0.14, 0.16], [0.24, 0.21, 0.17], [0.11, 0.115, 0.125], [0.19, 0.12, 0.09]]
const BRICKS = [[0.21, 0.09, 0.055], [0.16, 0.075, 0.055], [0.24, 0.15, 0.1], [0.12, 0.1, 0.095]]
const DARK = { style: FAC.blank, color: [0.022, 0.023, 0.028] }
const IRON = [0.06, 0.06, 0.065]
const pickOf = (list, r) => list[Math.floor(r * list.length) % list.length]
/** Frame on a wall: x to the right as seen from outside, z outwards. */
const onWall = (f, x, y, o = 0) => {
  const p = f.at(x, o)
  return M.basis([f.ux, 0, f.uz], [0, 1, 0], [f.nx, 0, f.nz], [p[0], y, p[1]])
}
/** Footprint moved back from all sides, unchanged where it would get too thin. */
const inset = (poly, k, d = k) => {
  const f = facing(poly[0], poly[1])
  const h = facing(poly[2], poly[3])
  if (facing(poly[1], poly[2]).w < 2 * d + 2 || f.w < 2 * k + 2) return poly
  return [f.at(k, -d), f.at(f.w - k, -d), h.at(k, -d), h.at(h.w - k, -d)]
}
const centre = poly => [poly.reduce((s, p) => s + p[0] / poly.length, 0), poly.reduce((s, p) => s + p[1] / poly.length, 0)]

/** Boxes, shafts and tanks that give roofs their outline. */
function roofscape(c, city, poly, y, rand, { tank = 0.2, mast = 0.25 } = {}) {
  const f = facing(poly[0], poly[1])
  const d = facing(poly[1], poly[2]).w
  if (f.w < 7 || d < 7) return
  const n = 1 + Math.floor(rand() * 2.6)
  for (let i = 0; i < n; i++) {
    const w = 2.2 + rand() * Math.min(4.5, f.w * 0.3)
    const x = 1 + rand() * (f.w - w - 2)
    const o = -(1.6 + rand() * Math.max(0.1, d - 6))
    city.box(f, x, x + w, y - 0.6, y + 1.5 + rand() * 1.9, o - 2.4, o, { color: [0.16, 0.165, 0.17], style: FAC.blank }, { back: true })
  }
  if (rand() < tank) {
    const p = f.at(f.w * (0.25 + rand() * 0.5), -d * 0.4)
    const ringOf = k => Array.from({ length: 8 }, (_, i) => [p[0] + Math.cos((-i / 8) * TAU) * k, p[1] + Math.sin((-i / 8) * TAU) * k])
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) c.lines.line([p[0] + a, y - 0.5, p[1] + b], [p[0] + a, y + 2.2, p[1] + b], 0.16, IRON, { mode: LINE.cable })
    city.prism(ringOf(1.5), y + 2.2, y + 5, { style: FAC.blank, color: [0.14, 0.09, 0.06], smooth: true, roof: false, volume: false })
    city.prism(ringOf(1.62), y + 5, y + 6.1, { style: FAC.blank, color: [0.1, 0.1, 0.1], smooth: true, top: ringOf(0.1), roof: false, volume: false })
  }
  if (rand() < mast) {
    const p = f.at(f.w * (0.2 + rand() * 0.6), -d * (0.3 + rand() * 0.4))
    c.lines.line([p[0], y, p[1]], [p[0], y + 6 + rand() * 5, p[1]], 0.09, IRON, { mode: LINE.cable })
  }
}

/** Sign that sticks out of a wall, readable for drivers coming along the street. */
function blade(c, city, lot, f, x, y0, h, text, color, style, rand) {
  const w = style === 'thin' ? 0.95 : 1.35
  const o0 = 0.35
  const box = style === 'box'
  city.box(f, x - 0.13, x + 0.13, y0, y0 + h, o0, o0 + w, box ? { style: FAC.glow, color, power: 0.2 } : DARK, { back: true, under: true })
  const cap = Math.min(w * 0.62, ((h - 0.5) / (text.length * 1.33)) * 1.02)
  const step = clamp(((h - 0.6) / text.length / cap) * 6, 7.4, 9.6)
  const total = (text.length * step * cap) / 6
  const mode = rand() < 0.08 ? INK.faulty : INK.tube
  const frame = rand() > 0.5 ? color : HUE.white
  for (const s of [1, -1]) {
    // two faces, one for each driving direction
    const p = f.at(x + s * 0.145, o0 + w / 2)
    const m = M.basis([f.nx * -s, 0, f.nz * -s], [0, 1, 0], [f.ux * s, 0, f.uz * s], [p[0], y0 + h - (h - total) / 2 + cap * 0.12, p[1]])
    if (box) {
      c.letters.text(m, text, cap, [0, 0, 0], { mode: INK.ink, weight: 0.62, vertical: true, step })
      continue
    }
    c.letters.text(m, text, cap, color, { mode, vertical: true, step, power: 1.15, seed: lot.seed & 255 })
    const b = (o, y) => {
      const e = f.at(x + s * 0.15, o)
      return [e[0], y, e[1]]
    }
    const [l, r, lower, upper] = [o0 + 0.07, o0 + w - 0.07, y0 + 0.08, y0 + h - 0.08]
    c.lines.chain([b(l, lower), b(r, lower), b(r, upper), b(l, upper), b(l, lower)], 0.045, frame, { power: 1.1, halo: 0.14 })
  }
  const S = lot.S(x)
  c.strip.add(lot.side, S - 0.7, S + 0.7, y0 - lot.y, y0 - lot.y + h, color, box ? 1.1 : 0.75)
  const g = f.at(x, 1.6)
  c.spill(g[0], 4.5, g[1], 13 * Math.min(2, h / 5), color, 13)
}

/** Light box or neon lettering above a shop front. */
function fascia(c, city, lot, f, x0, x1, y, text, color, rand) {
  const w = x1 - x0
  const h = 0.92
  const kind = rand()
  const mid = (x0 + x1) / 2
  const S = [lot.S(x0), lot.S(x1)].sort((a, b) => a - b)
  const v = y - lot.y
  if (kind < 0.42) {
    // light box: cream with dark letters or a deep colour with white ones
    const cream = kind < 0.13
    const tone = cream ? [0.62, 0.52, 0.38] : color.map(k => 0.3 * k * k + 0.012)
    city.box(f, x0 + 0.12, x1 - 0.12, y, y + h, 0, 0.24, { style: FAC.glow, color: tone, power: 0.2 }, { under: true })
    c.letters.text(onWall(f, mid, y + 0.2, 0.27), text, 0.52, cream ? [0, 0, 0] : [1, 0.97, 0.92], { mode: cream ? INK.ink : INK.solid, power: 1.05, weight: 0.62, fit: w * 0.72 })
    for (const e of [y + 0.03, y + h - 0.03]) {
      const [a, b] = [f.at(x0 + 0.14, 0.26), f.at(x1 - 0.14, 0.26)]
      c.lines.line([a[0], e, a[1]], [b[0], e, b[1]], 0.05, cream ? HUE.warm : color, { power: 0.9, halo: 0.12 })
    }
    c.strip.add(lot.side, S[0], S[1], v, v + h, tone, 1.3)
  } else {
    city.box(f, x0 + 0.12, x1 - 0.12, y, y + h, 0, 0.16, DARK, { under: true })
    c.letters.text(onWall(f, mid, y + 0.2, 0.2), text, 0.54, color, { mode: rand() < 0.07 ? INK.faulty : kind < 0.75 ? INK.tube : INK.solid, power: 1.3, fit: w * 0.78, seed: lot.seed & 255 })
    c.strip.add(lot.side, S[0] + 0.5, S[1] - 0.5, v + 0.15, v + 0.75, color, 1)
  }
  const g = f.at(mid, 1.2)
  c.spill(g[0], 3.6, g[1], 9 + w * 0.7, color.map(k => k * 0.7 + 0.12), 11)
}

function awning(city, f, x0, x1, y, color, out = 1.5) {
  const P = (x, h, o) => {
    const p = f.at(x, o)
    return [p[0], h, p[1]]
  }
  const o = { color, style: FAC.blank }
  city.face(P(x0, y - 0.55, out), P(x1, y - 0.55, out), P(x1, y, 0.05), P(x0, y, 0.05), o)
  city.face(P(x0, y - 0.1, 0.05), P(x1, y - 0.1, 0.05), P(x1, y - 0.62, out), P(x0, y - 0.62, out), { ...o, color: color.map(v => v * 0.8) })
  city.face(P(x0, y - 0.82, out), P(x1, y - 0.82, out), P(x1, y - 0.55, out), P(x0, y - 0.55, out), { ...o, color: color.map(v => v * 1.15) })
}

function glowEdge(c, f, y, color, lot, width = 0.08) {
  const a = f.at(0, 0.06)
  const b = f.at(f.w, 0.06)
  c.lines.line([a[0], y, a[1]], [b[0], y, b[1]], width, color, { power: 1.3, halo: 0.35 })
  c.strip.add(lot.side, lot.s0, lot.s1, y - lot.y - 0.2, y - lot.y + 0.2, color, 0.8)
}

/** Framed led screen on a wall; mirrored by the road and lighting the pavement. */
function billboard(c, city, lot, f, x, y, w, h, ad, o = 0.32) {
  city.box(f, x - w / 2 - 0.22, x + w / 2 + 0.22, y - 0.22, y + h + 0.22, 0, o, DARK, { under: true })
  c.screens.add(onWall(f, x, y + h / 2, o + 0.03), w, h, ad, 1, ad * 3)
  const tone = ADS[ad][2]
  c.strip.add(lot.side, lot.S(x) - w / 2, lot.S(x) + w / 2, y - lot.y, y - lot.y + h, tone, 0.85)
  const p = f.at(x, 3)
  c.spill(p[0], Math.min(y - lot.y, 7), p[1], w * h * 1.3, tone.map(v => v * 0.8 + 0.1), 24)
}

/** One house of the street wall, at human scale. */
function house(c, lot) {
  const { side, s0, s1, poly, f, quarter: Q } = lot
  const { w } = f
  lot.S = x => (side > 0 ? s1 - (x / w) * (s1 - s0) : s0 + (x / w) * (s1 - s0))
  const [cx, cz] = centre(poly)
  const city = c.near(cx, cz)
  const rand = makeRng(lot.seed + 3)
  if (Q === 'works') return depot(c, lot, city, rand)
  const y0 = lot.y + 0.16
  const seed = lot.seed & 255
  const base = { seed, base: y0 }
  const accent = pickOf(NEONS, rand())
  const mirror = (style, a, b, o) => c.strip.windows(side, lot.S(0), lot.S(w), a - lot.y, b - lot.y, { style, seed, ...o })
  const deep = facing(poly[1], poly[2]).w

  // --- ground floor
  const grand = Q === 'finance' || (Q === 'harbour' && rand() > 0.45)
  const gs = grand ? FAC.lobby : FAC.shop
  const y = y0 + floorOf(gs)
  const wall = Q === 'finance' ? [0.1, 0.105, 0.115] : pickOf(WALLS, rand())
  const lit = Q === 'neon' ? 1.25 : Q === 'home' ? 0.95 : 1.1
  city.prism(poly, y0 - 1, y, { ...base, style: gs, color: wall, lit, roof: false, volume: false, sides: [gs, grand ? gs : FAC.blank, FAC.blank, grand ? gs : FAC.blank] })
  mirror(gs, y0, y, { lit })
  const step = w / Math.max(1, Math.round(w / (grand ? 14 : 9)))
  for (let x = step / 2; x < w; x += step) {
    const p = f.at(x, 1.5)
    c.spill(p[0], 2.6, p[1], 15 * lit, grand ? [1, 0.85, 0.66] : [1, 0.82, 0.62], 12)
  }
  if (Q === 'finance') return bank(c, lot, city, rand, { y0, y, base, wall, deep, mirror })

  // --- upper floors
  const styles = Q === 'neon' ? [FAC.brick, FAC.flat, FAC.deco, FAC.band, FAC.gallery, FAC.media] : Q === 'harbour' ? [FAC.glass, FAC.flat, FAC.deco, FAC.band] : [FAC.flat, FAC.brick, FAC.gallery, FAC.flat, FAC.deco]
  let style = pickOf(styles, rand())
  if (style === FAC.media && rand() < 0.4) style = FAC.band
  const color = style === FAC.brick ? pickOf(BRICKS, rand()) : wall
  const range = Q === 'neon' ? [3, 9] : Q === 'harbour' ? [5, 13] : [3, 11]
  const floors = Math.round(lerp(range[0], range[1], rand() ** 1.25) * (style === FAC.media ? 0.7 : 1))
  const fh = floorOf(style)
  const rim = style === FAC.glass ? 0.2 : style === FAC.deco ? 0.28 : 0.72
  const upper = { ...base, base: y, color, style, lit: Q === 'neon' ? 1 : 0.9, kind: style !== FAC.media && rand() > 0.86 ? 1 : 0 }
  let body = poly
  let top = y + floors * fh + rim
  if (rand() < 0.3 && floors > 5 && deep > 13) {
    // upper storeys step back
    const yb = y + (2 + Math.floor(rand() * (floors - 4))) * fh
    city.prism(poly, y, yb + rim, upper)
    body = inset(poly, 0.01, 2.6)
    city.prism(body, yb, top, { ...upper, base: yb })
  } else city.prism(poly, y, top, upper)
  mirror(style, y, top, { lit: upper.lit })
  c.strip.block(side, s0, s1, top - lot.y)
  const roof = facing(body[0], body[1])
  if (style === FAC.brick || style === FAC.deco) city.box(roof, -0.12, w + 0.12, top - 0.1, top + 0.45, -0.1, 0.42, { style: FAC.blank, color: color.map(v => v * 1.15) }, { under: true })
  // balconies as continuous bands or single boxes
  if (style === FAC.flat && rand() > 0.25) {
    const n = Math.max(1, Math.round(w / 3.1))
    const bay = w / n
    const each = rand() > 0.5
    const list = each ? Array.from({ length: Math.floor(n / 2) }, (_, i) => [(i * 2 + 0.6) * bay, (i * 2 + 1.7) * bay]) : [[0.25, w - 0.25]]
    const o = { style: FAC.blank, color: each ? [0.12, 0.13, 0.14] : color.map(v => v * 1.2) }
    for (let j = 0; j < floors; j++) for (const [a, b] of list) if (b < w) city.box(f, a, b, y + j * fh - 0.12, y + j * fh + 0.94, 0, 1.15, o, { under: true })
  }
  if (style === FAC.gallery) {
    const [a, b] = [f.at(0, 0.03), f.at(w, 0.03)]
    for (let j = 0; j <= floors; j++) c.lines.line([a[0], y + j * fh + 0.04, a[1]], [b[0], y + j * fh + 0.04, b[1]], 0.05, [1, 0.72, 0.42], { power: 0.4 })
  }
  // air conditioners below the windows
  if (style === FAC.brick || style === FAC.flat) {
    for (let k = 0; k < Math.min(9, floors * 1.4); k++) {
      const x = 0.8 + rand() * (w - 1.8)
      const yb = y + Math.floor(rand() * floors) * fh + 0.05
      city.box(f, x, x + 0.86, yb, yb + 0.6, 0, 0.36, { style: FAC.blank, color: [0.34, 0.34, 0.33] }, { under: true })
    }
  }
  roofscape(c, city, body, top, rand, { tank: style === FAC.brick ? 0.5 : 0.16 })

  // --- shop fronts
  if (grand) c.letters.text(onWall(f, w / 2, y - 0.95, 0.14), pickOf(WORDS.hotel, rand()), 0.62, HUE.warm, { mode: INK.solid, power: 1.5, fit: w * 0.6 })
  else {
    const shops = Math.max(1, Math.round(w / 9.5))
    const names = Q === 'neon' ? WORDS.shop : Q === 'harbour' ? WORDS.hotel : WORDS.home
    for (let i = 0; i < shops; i++) {
      const a = (w * i) / shops
      const b = (w * (i + 1)) / shops
      fascia(c, city, lot, f, a, b, y0 + 3.36, pickOf(names, rand()), pickOf(NEONS, rand()), rand)
      if (rand() > 0.55) awning(city, f, a + 0.5, b - 0.5, y0 + 3.34, pickOf([[0.35, 0.03, 0.03], [0.03, 0.12, 0.1], [0.05, 0.06, 0.2], [0.3, 0.22, 0.12], [0.02, 0.02, 0.025]], rand()))
    }
  }

  // --- signs
  const height = top - y
  if (Q === 'neon' || rand() < 0.42) {
    const n = Q === 'neon' ? 1 + Math.floor(rand() * Math.min(2.7, w / 7)) : 1
    for (let i = 0; i < n; i++) {
      const word = pickOf(WORDS.tall, rand())
      const h = clamp(word.length * (0.85 + rand() * 0.5) + 0.8, 2.6, Math.min(height + 1.5, 12))
      const x = n === 1 ? (rand() > 0.5 ? 0.5 : w - 0.5) : 0.5 + ((w - 1) * i) / (n - 1)
      const lift = y0 + 4.6 + rand() * Math.max(0, height - h - 1)
      const look = rand()
      if (h / word.length > 0.45) blade(c, city, lot, f, x, Math.min(lift, y0 + 13), h, word, pickOf(NEONS, rand()), look > 0.72 ? 'box' : look > 0.36 ? 'thin' : 'wide', rand)
    }
  }
  if (height > 9 && rand() < (Q === 'neon' ? 0.42 : 0.12)) {
    // led screen on the upper floors
    const sh = Math.min(height * 0.62, 5 + rand() * 6)
    const sw = Math.min(w * 0.84, sh * (0.8 + rand() * 1.3))
    billboard(c, city, lot, f, w / 2, y + 1.2 + rand() * Math.max(0, height - sh - 2.4), sw, sh, Math.floor(rand() * ADS.length))
  } else if (height > 7 && rand() < 0.3 && style !== FAC.media) {
    // name on a frame above the roof
    c.letters.text(onWall(roof, w / 2, top + 0.6, -0.3), pickOf(Q === 'home' ? WORDS.court : WORDS.hotel, rand()), 1.5, accent, { mode: INK.tube, power: 1.4, fit: w * 0.86 })
    for (let x = w * 0.16; x < w * 0.9; x += 2.6) {
      const p = roof.at(x, -0.5)
      c.lines.line([p[0], top, p[1]], [p[0], top + 2, p[1]], 0.08, IRON, { mode: LINE.cable })
    }
  }
  if (rand() < (Q === 'neon' ? 0.4 : 0.16)) glowEdge(c, roof, top + 0.06, accent, lot)
}

/** Warehouses and car parks of the port. */
function depot(c, lot, city, rand) {
  const { side, s0, s1, poly, f } = lot
  const { w } = f
  const y0 = lot.y + 0.16
  const seed = lot.seed & 255
  const base = { seed, base: y0 }
  const kind = rand()
  let top
  if (kind < 0.34) {
    // open car park with a luminous board
    top = y0 + (4 + Math.floor(rand() * 3)) * floorOf(FAC.deck) + 1
    city.prism(poly, y0 - 1, top, { ...base, style: FAC.deck, color: [0.25, 0.25, 0.25] })
    c.strip.windows(side, lot.S(0), lot.S(w), 0, top - lot.y, { style: FAC.deck, seed })
    city.box(f, w * 0.5 - 3, w * 0.5 + 3, top - 2.6, top + 0.6, 0, 0.12, { style: FAC.blank, color: [0.02, 0.05, 0.16] })
    c.letters.text(onWall(f, w / 2, top - 1.6, 0.14), 'PARKING', 1.1, HUE.white, { mode: INK.solid, power: 1.3, fit: 5.2 })
    const S = lot.S(w * 0.5)
    c.strip.add(side, S - 3, S + 3, top - lot.y - 2.6, top - lot.y + 0.6, [0.2, 0.35, 0.9], 0.7)
  } else {
    top = y0 + (1 + Math.floor(rand() * 1.6)) * floorOf(FAC.shed) + 0.4
    const color = kind < 0.67 ? pickOf([[0.1, 0.13, 0.17], [0.17, 0.17, 0.16], [0.16, 0.075, 0.05]], rand()) : pickOf(BRICKS, rand())
    city.prism(poly, y0 - 1, top, { ...base, style: FAC.shed, color, lit: 1.3 })
    c.strip.windows(side, lot.S(0), lot.S(w), 0, top - lot.y, { style: FAC.shed, seed, lit: 1.3 })
    // loading bays with a warm lamp above each door
    const doors = Math.max(1, Math.floor(w / 8))
    for (let i = 0; i < doors; i++) {
      const x = (w * (i + 0.5)) / doors
      const lit = rand() > 0.55
      city.box(f, x - 2, x + 2, y0, y0 + 4.2, -0.1, 0.06, lit ? { style: FAC.lobby, seed, base: y0, bays: 1 } : { style: FAC.shed, color: [0.3, 0.3, 0.29] }, { ends: false, top: false })
      const p = f.at(x, 0.9)
      c.halos.add(p[0], y0 + 5, p[1], 1.2, [1, 0.6, 0.25], 0.9)
      c.spill(p[0], 5, p[1], 46, [1, 0.6, 0.25], 14)
      const S = lot.S(x)
      c.strip.add(side, S - 1.6, S + 1.6, 0.2, lit ? 4 : 1, [1, 0.62, 0.3], lit ? 0.9 : 0.2)
      c.strip.add(side, S - 0.5, S + 0.5, 4.8, 5.4, [1, 0.62, 0.3], 2.4)
    }
    c.letters.text(onWall(f, w / 2, y0 + 5.8, 0.1), pickOf(WORDS.works, rand()), 1.5, [0.75, 0.72, 0.66], { mode: INK.paint, weight: 0.7, fit: w * 0.7 })
  }
  roofscape(c, city, poly, top, rand, { tank: 0, mast: 0.4 })
  c.strip.block(side, s0, s1, top - lot.y)
}

/** Podium with a skyscraper set back from the street. */
function bank(c, lot, city, rand, { y0, y, base, wall, deep, mirror }) {
  const { side, s0, s1, poly, f } = lot
  const { w } = f
  const style = rand() > 0.5 ? FAC.glass : FAC.band
  const top = y + (2 + Math.floor(rand() * 3)) * floorOf(style)
  city.prism(poly, y, top, { ...base, base: y, style, color: wall, lit: 1.1 })
  mirror(style, y, top, { lit: 1.1 })
  glowEdge(c, f, top + 0.05, pickOf(COOLS, rand()), lot, 0.09)
  const [x, z] = centre(poly)
  const h = clamp(c.plan.tall(x, z) * (0.6 + 0.7 * rand()), 46, 236)
  tower(c, city, { x, z, w: w - 4, d: deep - 4, a: Math.atan2(-f.uz, f.ux), y: top, h, seed: lot.seed, free: 0 })
  c.letters.text(onWall(f, w / 2, top - 2.4, 0.12), pickOf(WORDS.bank, rand()), 1.3, HUE.white, { mode: INK.solid, power: 1.5, fit: w * 0.5 })
  const S = lot.S(w / 2)
  c.strip.add(side, S - w * 0.2, S + w * 0.2, top - lot.y - 2.3, top - lot.y - 1.2, [0.8, 0.9, 1], 0.8)
  c.strip.block(side, s0, s1, Math.min(top + h, 90) - lot.y)
  // canopy above the entrance
  const [a, b] = [w * 0.5 - 4, w * 0.5 + 4]
  city.box(f, a, b, y0 + 4.3, y0 + 4.7, 0, 3, { style: FAC.blank, color: [0.05, 0.052, 0.058] })
  city.face(...[f.at(a), f.at(b), f.at(b, 3), f.at(a, 3)].map(p => [p[0], y0 + 4.29, p[1]]), { style: FAC.glow, color: [1, 0.86, 0.66], power: 0.24 })
}

// --- towers ------------------------------------------------------------------------------------
const GLASS = [[0.05, 0.07, 0.09], [0.07, 0.075, 0.08], [0.035, 0.05, 0.075], [0.09, 0.085, 0.075], [0.04, 0.065, 0.065]]
/** Buildings with distinct outlines. t: { x, z, w, d, a, y, h, seed, free: distance to the course }. */
function tower(c, city, t, detail = true) {
  const rand = makeRng(t.seed + 17)
  const { x, z, w, d, a, y, h } = t
  const R = (kw, kd, turn = 0) => rect(x, z, w * kw, d * kd, a + turn)
  const seed = t.seed & 255
  const kind = Math.floor(rand() * 9)
  const color = pickOf(GLASS, rand())
  const stone = pickOf(WALLS, rand())
  const loud = rand() < 0.4 ? pickOf(NEONS, rand()) : pickOf(COOLS, rand())
  const base = { seed, base: y, color, style: FAC.glass, lit: 0.75 + rand() * 0.6 }
  const floors = s => Math.max(3, Math.round(h / floorOf(s)))
  if (h < 42) {
    // ordinary block with a flat roof
    const style = pickOf([FAC.flat, FAC.brick, FAC.band, FAC.gallery, FAC.deco], rand())
    const top = y + floors(style) * floorOf(style) + 0.7
    const poly = R(1, 1)
    city.prism(poly, y - 1.5, top, { ...base, style, color: style === FAC.brick ? pickOf(BRICKS, rand()) : stone })
    if (detail && t.free < 130) roofscape(c, city, poly, top, rand)
    return
  }
  const edges = (poly, y0, y1, upper = poly, power = 0.85) => poly.forEach((p, i) => c.lines.line([p[0], y0, p[1]], [upper[i][0], y1, upper[i][1]], 0.22, loud, { power, halo: 0.5 }))
  const outline = (poly, heights) => poly.forEach((p, i) => {
    const j = (i + 1) % poly.length
    const [u, v] = Array.isArray(heights) ? [heights[i], heights[j]] : [heights, heights]
    c.lines.line([p[0], u, p[1]], [poly[j][0], v, poly[j][1]], 0.26, loud, { power: 1.1, halo: 0.6 })
  })
  const beacon = (px, py, pz, size = 3) => c.halos.add(px, py, pz, size, HUE.red, 1.6, 1 + rand() * 6)
  const spire = (y0, len) => {
    c.lines.line([x, y0, z], [x, y0 + len, z], 0.5, [0.7, 0.8, 0.95], { power: 0.35 })
    beacon(x, y0 + len, z)
  }
  let top = y + h
  if (kind < 2) {
    // stepped tower with stone piers and a lantern
    const style = kind ? FAC.deco : FAC.band
    const cuts = [0, 0.42 + rand() * 0.14, 0.72 + rand() * 0.08, 0.9, 1].map(k => y + Math.round(k * floors(style)) * floorOf(style))
    for (const [i, k] of [1, 0.8, 0.6, 0.38].entries()) city.prism(R(k, k), i ? cuts[i] - 0.1 : y - 1.5, cuts[i + 1] + 0.4, { ...base, style, color: stone, base: cuts[i], kind: i > 1 ? 1 : 0, volume: i < 2 })
    top = cuts[4]
    city.prism(R(0.22, 0.22), top, top + 6, { style: FAC.glow, color: loud, power: 0.5, volume: false, top: R(0.05, 0.05), roof: false })
    spire(top + 5, 16 + rand() * 12)
  } else if (kind === 2) {
    // round glass tower with light rings
    const r = Math.min(w, d) * 0.5
    const ring = k => Array.from({ length: 14 }, (_, i) => [x + Math.cos((-i / 14) * TAU) * r * k, z + Math.sin((-i / 14) * TAU) * r * k])
    const f = floors(FAC.glass)
    top = y + f * 3.9
    city.prism(ring(1), y - 1.5, top, { ...base, smooth: true })
    city.prism(ring(0.78), top, top + 7, { ...base, base: top, smooth: true, lit: 2, volume: false })
    if (detail) for (const k of [0.35, 0.68, 1]) outline(ring(1.01), y + f * k * 3.9)
    spire(top + 7, 10)
  } else if (kind === 3) {
    // tapering tower with a luminous crown
    top = y + floors(FAC.glass) * 3.9
    const crown = R(0.55, 0.55)
    city.prism(R(1, 1), y - 1.5, top, { ...base, top: crown })
    city.prism(crown, top, top + 9, { style: FAC.glow, color: loud, power: 0.16, volume: false, top: R(0.44, 0.44) })
    if (detail) edges(R(1, 1), y, top, crown)
    beacon(x, top + 11, z)
  } else if (kind === 4) {
    // blade with a slanted roof
    const poly = R(0.86, 1)
    const low = top - Math.min(w * 0.7, h * 0.2)
    city.prism(poly, y - 1.5, [low, top, top, low], base)
    if (detail) outline(poly, [low, top, top, low].map(v => v + 0.2))
    beacon(poly[1][0], top + 1.5, poly[1][1])
  } else if (kind === 5) {
    // turning tower
    const n = detail ? 9 : 5
    const f = floors(FAC.glass)
    const total = rand() > 0.5 ? 0.9 : -0.9
    for (let i = 0; i < n; i++) {
      const y1 = y + Math.round((f * i) / n) * 3.9
      const y2 = y + Math.round((f * (i + 1)) / n) * 3.9
      const upper = R(0.8, 0.8, (total * (i + 1)) / n)
      city.prism(R(0.8, 0.8, (total * i) / n), i ? y1 : y - 1.5, y2, { ...base, top: upper, roof: i === n - 1 ? undefined : false, volume: i % 3 === 0 })
      if (detail && i % 3 === 2) outline(upper, y2)
    }
    top = y + f * 3.9
    beacon(x, top + 2, z)
  } else if (kind === 6) {
    // twin slabs joined by bridges
    const f = floors(FAC.band)
    top = y + f * 3.7
    for (const [sg, k] of [[-1, 1], [1, 0.84]]) {
      const poly = rect(x + Math.cos(a) * sg * w * 0.3, z - Math.sin(a) * sg * w * 0.3, w * 0.34, d * 0.9, a)
      const yt = y + Math.round(f * k) * 3.7 + 0.8
      city.prism(poly, y - 1.5, yt, { ...base, style: FAC.band, color: stone, seed: (seed + sg) & 255 })
      if (detail) outline(poly, yt + 0.1)
      beacon(poly[0][0], yt + 1.6, poly[0][1], 2.6)
    }
    for (const k of [0.45, 0.7]) {
      const yb = y + Math.round(f * k) * 3.7
      city.prism(rect(x, z, w * 0.3, d * 0.4, a), yb, yb + 3.7, { ...base, base: yb, lit: 2, volume: false })
    }
  } else {
    // slab with a recessed crown, some with a luminous facade or a name
    const style = rand() < 0.22 && t.free < 420 ? FAC.media : kind === 7 ? FAC.glass : FAC.band
    top = y + Math.round(h / floorOf(style)) * floorOf(style)
    const poly = R(1, 0.92)
    city.prism(poly, y - 1.5, top, { ...base, style, color: style === FAC.band ? stone : color })
    city.prism(R(0.7, 0.6), top, top + 6, { style: FAC.blank, color: IRON, volume: false })
    if (detail && rand() > 0.35) edges(poly, y + 8, top)
    if (detail && rand() > 0.4) outline(poly, top + 0.2)
    if (h > 70) spire(top + 6, 9 + rand() * 9)
    if (detail && rand() > 0.4) {
      const word = pickOf(WORDS.bank, rand())
      for (const i of [0, 2]) {
        const g = facing(poly[i], poly[(i + 1) % 4])
        c.letters.text(onWall(g, g.w / 2, top + 1.4, -0.4), word, 3.6, loud, { mode: INK.solid, power: 1.5, fit: g.w * 0.86 })
      }
    }
  }
  c.peaks.push({ x, y: top, z, w: Math.max(w, d), color: loud })
}

// --- assembly ----------------------------------------------------------------------------------
function build({ ctx, path, lighting, shadows }) {
  const clock = performance.now()
  const timing = {}
  let last = clock
  const lap = name => {
    const now = performance.now()
    timing[name] = Math.round(now - last)
    last = now
  }
  const { half, length } = path
  const tier = ctx.quality.tier
  const E = 1 / lighting.exposure
  ctx.strip = true
  // no sun, no shadow map: shaders must not declare a shadow sampler that nothing is bound to
  if (!shadows) ctx.shadowTaps = 0
  glowUniforms(ctx)
  const p = planOf(path)
  lap('plan')
  const q = {}
  const rand = makeRng('street' + Math.round(length))

  // --- collectors
  const towers = []
  const cells = new Map()
  const cell = key => cells.get(key) || cells.set(key, new City(8192, towers)).get(key)
  const near = (x, z) => cell(`${Math.floor(x / 260)}:${Math.floor(z / 260)}`)
  const distant = (x, z) => cell(`far${x > path.center.x ? 1 : 0}${z > path.center.z ? 1 : 0}`)
  const strip = new Strip(path)
  const letters = createLetters(ctx)
  const lines = createLines(ctx)
  const halos = createBeacons(ctx)
  const screens = createScreens(ctx)
  const lights = []
  const spill = (x, y, z, power, color, reach = 16) => lights.push({ x, y, z, power: power * E, color, k: 2, reach })
  const c = { plan: p, near, strip, letters, lines, halos, screens, spill, peaks: [], spots: [] }

  const signs = signSheet(['volta', 'krato', 'helio', 'nordlys', 'meridian', 'arcus', 'stripes'])
  const kit = createKit(ctx, {
    cell: 190,
    signs: signs.raster,
    light: (x, y, z, out) => {
      out[0] = 0
      out[1] = 1
      return out
    },
    extend: { uniforms: glowUniforms(ctx), pars: GLOW_GLSL, surf: KIT_SURF, extra: 'axGlow(vAxW, N)' }
  })
  const props = createProps(ctx, { path, land: { height: p.ground }, kit, signs })
  const at = (s, lat, y = 0) => {
    path.at(s, q)
    return [q.x + q.rx * lat, q.y + y, q.z + q.rz * lat]
  }

  // --- houses and towers
  for (const lot of p.lots) house(c, lot)
  lap('houses')
  for (const b of p.blocks) tower(c, near(b.x, b.z), b, b.free < 420)
  for (const b of p.skyline) tower(c, distant(b.x, b.z), { ...b, free: 900 }, b.bank)
  lap('towers')

  // --- street lamps
  const period = length / Math.max(1, Math.round(length / 30))
  const lampLat = half - 1.4
  const lampH = 9
  const power = 8 * lampH * lampH * E
  const inside = s => p.under && s > p.under.from - 3 && s < p.under.to + 3
  const warmth = s => QUARTERS[p.quarter(s)].warm
  const led = s => QUARTERS[p.quarter(s)].led
  const lamps = []
  for (let k = 0; (k + 0.5) * period < length; k++) {
    const s = (k + 0.5) * period
    if (inside(s)) continue
    const warm = warmth(s)
    const color = [lerp(0.86, 1.06, warm), lerp(0.93, 0.76, warm), lerp(1.05, 0.44, warm)]
    for (const side of [-1, 1]) {
      lamps.push({ s, lat: side * lampLat, h: lampH, power, color, k: 2.4, reach: 36 })
      const h = at(s, side * lampLat, lampH)
      lights.push({ x: h[0], y: lampH, z: h[2], power, color, k: 2.4, reach: 34 })
      streetLamp(kit, props.frame(s, side * (half + 1.7), side > 0 ? Math.PI : 0, h[1] - lampH + 0.15), { height: lampH - 0.35, arm: 3, color, lines, accent: led(s) })
      halos.add(h[0], h[1] - 0.1, h[2], 1.7, color, 1.1)
      const f = at(s, side * (half + 2.6))
      lights.push({ x: f[0], y: 4.7, z: f[2], power: 42 * E, color: [1, 0.74, 0.45], k: 2, reach: 13 })
    }
  }

  // the side streets are lit as far as one can look into them
  for (const [i, t] of p.streets.entries()) {
    if (p.open(t.s, t.side) || inside(t.s)) continue
    const lane = sideStreet(path, t)
    for (const [k, e] of [15, 33].entries()) {
      const b = (i + k) % 2 ? 5.7 : -5.7
      const [x, z] = lane.at(e, b)
      if (p.solid.hits([[-0.3, -0.3], [0.3, -0.3], [0.3, 0.3], [-0.3, 0.3]].map(([u, v]) => [x + u, z + v]), 0.1)) break
      const y = streetLevel(p, half, x, z)
      const c1 = lane.at(e, 0)
      // the arm points across the street
      const m = M.mul(M.t(x, y, z), M.ry(Math.atan2(z - c1[1], c1[0] - x)))
      streetLamp(kit, m, { height: 7.6, arm: 2.6, color: [1.05, 0.78, 0.46], lines })
      const h = M.apply(m, [2.6, 7.7, 0])
      lights.push({ x: h[0], y: 7.7, z: h[2], power: 560 * E, color: [1.05, 0.78, 0.46], k: 2, reach: 26 })
      halos.add(h[0], h[1], h[2], 1.3, [1.05, 0.78, 0.46], 0.9)
    }
  }

  // --- crash barriers with a light line that draws the course
  const PROFILE = [[0, -0.05], [0.02, 0.1], [0.17, 0.3], [0.22, 0.92], [0.42, 0.92], [0.46, 0.1], [0.46, -0.05]]
  for (const side of [-1, 1]) {
    const n = Math.ceil(length / 64)
    for (let i = 0; i < n; i++) kit.add(sweep(path, (length * i) / n, (length * (i + 1)) / n, side, PROFILE, { x0: 0.42 }), { color: [0.4, 0.4, 0.4], rough: 0.8, surf: SURF.concrete })
    // the light line runs over the same nodes, so no bend can swallow it; longer pieces on straights
    const node = length / n / Math.max(1, Math.round(length / n / 4))
    for (let s = 0; s < length - 0.01; ) {
      const bend = Math.abs(path.bend(s + node, 12))
      const e = Math.min(length, s + node * clamp(Math.floor(0.4 / (Math.sqrt(bend) + 0.02) / node), 1, 4))
      lines.line(at(s + 0.1, side * (half + 0.56), 0.66), at(e - 0.1, side * (half + 0.56), 0.66), 0.075, led((s + e) / 2), { power: 1.7, halo: 0.24 })
      s = e
    }
  }
  lap('barriers')

  pavement(ctx, path, p)
  groundMesh(ctx, path, p)
  lap('ground')
  furnish({ path, p, c, kit, props, at, rand })
  Object.assign(timing, createLife(ctx, path, p, { shop: OFF, floor: (x, z) => streetLevel(p, half, x, z), wet: lighting.rain }))
  lap('street')

  startGantry(kit, { letters, lines, screens }, props.frame(path.line, 0, 0, path.at(path.line, q).y), half + 1.5, path.closed ? {} : { title: 'APEX NIGHT SPRINT', sub: 'START' })
  if (!path.closed) startGantry(kit, { letters, lines, screens }, props.frame(path.finish, 0, 0, path.at(path.finish, q).y), half + 1.5, { title: 'FINISH', sub: 'APEX  NIGHT  SPRINT', lights: false })
  props.ends(null)
  props.obstacles('concrete')
  motorways(c, path, p)
  harbour({ ctx, path, p, c, kit, rand })
  if (p.under) underpass({ path, p, c, at, lamps, lights, E })
  lap('landmarks')

  const material = facadeMaterial(ctx)
  let triangles = 0
  for (const [key, m] of cells) {
    triangles += m.triangles
    m.finish(ctx, material, key.startsWith('far') ? 18 : 16)
  }
  letters.finish()
  lines.finish()
  halos.finish()
  screens.finish()
  createTraffic(ctx, p.routes)
  const vents = []
  for (let s = 60; s < length - 30; s += 90 + rand() * 90) {
    const side = rand() > 0.5 ? 1 : -1
    if (inside(s) || p.open(s, side)) continue
    const v = at(s, side * (half + 3.4), 0.1)
    vents.push({ x: v[0], y: v[1], z: v[2] })
  }
  createSteam(ctx, vents)
  kit.finish()
  lap('upload')

  // --- light on the street
  const span = Math.max(path.box.x1 - path.box.x0, path.box.z1 - path.box.z0) + 180
  createGlow(ctx, { x0: path.center.x - span / 2, z0: path.center.z - span / 2, span, lights, level: p.ground, lampHeight: lampH })
  createLamps(ctx, path, {
    lamps,
    rows: { period, height: lampH, half: [0.75, 0.17], lateral: lampLat, count: 2, radiance: [26 * E, 24 * E, 20 * E], share: s => (inside(s) ? 0.25 : 1) },
    span: half + 9
  })
  strip.finish(ctx, { wall: half + OFF })
  lap('light')

  // --- road
  const mirror = mirrorUniforms(ctx)
  mirror.uMirL.value.set(period, lampH, lampLat, 11)
  if (p.under) mirror.uMirU.value.set(p.under.from, p.under.to, 4, 6.2)
  mirror.uMirB.value.set(half + 0.55, 0.92, 0.66, 2.4)
  /** 1 inside the covered street, with a soft step at the portals. */
  const cover = (s, a, b) => (p.under ? smooth(p.under.from - a, p.under.from + b, s) * smooth(p.under.to + a, p.under.to - b, s) : 0)
  createRoad(
    ctx,
    path,
    {
      lanes: 4,
      center: 'double',
      centerColor: [0.74, 0.55, 0.08],
      dirtAmount: 0.18,
      dirt: [0.07, 0.07, 0.072],
      patches: 0.85,
      albedo: [0.092, 0.094, 0.1],
      zebra: zebras(path, p),
      mirror: {
        glsl: ROAD_MIRROR,
        uniforms: mirror,
        defines: { MIRROR_SPOTS: 3, MIRROR_LAMPS: tier.water ? 1 : 0, MIRROR_TAPS: tier.shadowTaps > 1 ? 2 : 1 },
        at: s => [...led(s), warmth(s), cover(s, 5, 5)]
      }
    },
    (x, y, z, s) => [0, 1 - cover(s, 4, 14) * 0.42]
  )
  lap('road')

  timing.triangles = Math.round(triangles)
  timing.total = Math.round(performance.now() - clock)
  const eye = [path.center.x, p.level0 + 14, path.center.z]
  const ahead = []
  const eyeAt = { x: 0, z: 0 }
  return {
    timing,
    surface: { dirt: 0.0016, dirtMax: 0.35, roughness: 0.22, dust: 0, loose: [0.05, 0.05, 0.05] },
    visibility(x, y, z) {
      if (!p.under) return [0, 1]
      path.project(x, z, q)
      return [0, 1 - (Math.abs(q.lateral) < half + 2 ? cover(q.s, 5, 5) * 0.85 : 0)]
    },
    ground: p.ground,
    horizon() {
      const look = paintSkyline(towers, eye, { glow: [0.05, 0.036, 0.034] })
      for (const t of c.peaks) look.spot(t.x, t.y - 3, t.z, t.w * 0.4, 4, t.color.map(v => v * 0.6 + 0.08))
      look.soften()
      const out = [0, 0, 0, 1]
      return (azimuth, y) => {
        const h = look(azimuth, y)
        if (!h) return null
        for (let i = 0; i < 3; i++) out[i] = h[i] * E
        return out
      }
    },
    update(frame) {
      startLights(kit, frame.state)
      // the road mirrors the three most prominent large lights ahead
      const cam = frame.camera.position
      eyeAt.x = cam.x
      eyeAt.z = cam.z
      const e = frame.camera.matrixWorld.elements
      ahead.length = 0
      for (const t of c.spots) {
        const dx = t.x - cam.x
        const dz = t.z - cam.z
        const d = Math.hypot(dx, dz)
        if (d < 6 || d > t.far || (-dx * e[8] - dz * e[10]) / d < 0.5) continue
        ahead.push([(t.w * t.h * t.power) / (d * d), t])
      }
      ahead.sort((a, b) => b[0] - a[0])
      for (let i = 0; i < 3; i++) {
        const t = ahead[i]?.[1]
        mirror.uMirC.value[i].set(0, 0, 0, 0)
        if (!t) continue
        mirror.uMirC.value[i].set(t.color[0] * t.power, t.color[1] * t.power, t.color[2] * t.power, t.h / 2)
        mirror.uMirS.value[i].set(t.x, t.y, t.z, t.w / 2)
      }
    }
  }
}

const ROAD_MIRROR = /* glsl */ `
${MIRROR}
vec3 roadMirror(float s, float x, vec3 n, float wet, float gloss, float rough, float paint) {
  if (wet <= 0.0) return vec3(0.0);
  vec3 v = cameraPosition - vAxW;
  float dist = length(v);
  v /= dist;
  vec3 up = normalize(vN);
  vec3 m = normalize(mix(up, n, mix(0.35, 1.0, gloss) / (1.0 + dist * 0.06)));
  vec3 r = reflect(-v, m);
  float a = mix(0.12, 0.034, gloss);
  vec3 c = axMirror(vAxW, r, vec2(s, x), vDir.xyz, a, vLed, vDir.w);
  // even a thin film of water carries most of the reflection
  return c * axSheen(dot(up, v), pow(wet, 0.6) * mix(0.66, 1.0, gloss) * (1.0 - 0.45 * paint));
}
`

/** Pedestrian crossings where a side street meets the course. */
function zebras(path, p) {
  const out = []
  for (const t of p.streets) {
    if (t.side < 0 || p.early(t.s) < 45 || Math.abs(t.s - (path.finish ?? -1e4)) < 30 || p.open(t.s, 1) || out.length > 5) continue
    if (p.under && t.s > p.under.from - 20 && t.s < p.under.to + 20) continue
    if (Math.abs(path.bend(t.s, 30)) > 1 / 160) continue
    out.push([t.s, 3.6])
  }
  return out
}

// --- ground ------------------------------------------------------------------------------------
const KERB = [[-0.3, -0.06], [0.02, -0.02], [0.3, -0.02], [0.34, 0.15], [0.7, 0.155], [3.4, 0.16], [7.2, 0.17], [11, 0.17], [11.2, -0.75]]
function pavement(ctx, path, p) {
  const { THREE } = ctx
  const { half, length } = path
  const material = groundMaterial(ctx, { paving: true })
  const n = Math.round(length / 4)
  const m = KERB.length
  const per = 48
  const q = {}
  for (const side of [-1, 1]) {
    for (let from = 0; from < n; from += per) {
      const count = Math.min(per, n - from) + 1
      const pos = new Float32Array(count * m * 3)
      const nor = new Float32Array(count * m * 3)
      const road = new Float32Array(count * m * 3)
      const idx = []
      for (let i = 0; i < count; i++) {
        const s = ((from + i) / n) * length
        path.at(path.closed && from + i === n ? 0 : s, q)
        // tight inside bends and the quay limit the width
        const k = q.curvature * -side
        const room = k > 1e-4 ? 1 / k - half - 1.5 : 99
        const c = (q.rx * p.nx + q.rz * p.nz) * side
        const sea = c > 0.1 ? (p.shore - p.V(q.x, q.z)) / c - half - 0.25 : 99
        const dry = p.under && s > p.under.from && s < p.under.to ? 0.5 : 0
        for (let j = 0; j < m; j++) {
          const o = i * m + j
          const e = Math.min(KERB[j][0], Math.max(room, 1), Math.max(sea, 1))
          const lat = side * (half + e)
          pos.set([q.x + q.rx * lat, q.y + KERB[j][1], q.z + q.rz * lat], o * 3)
          nor[o * 3 + 1] = 1
          road.set([s, e, dry], o * 3)
          if (!i || !j) continue
          const a = o - m - 1
          if (side > 0) idx.push(a, a + 1, o, a, o, o - 1)
          else idx.push(a, o, a + 1, a, o - 1, o)
        }
      }
      const g = ctx.own(new THREE.BufferGeometry())
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
      g.setAttribute('aRoad', new THREE.BufferAttribute(road, 3))
      g.setIndex(idx)
      g.computeBoundingSphere()
      const mesh = new THREE.Mesh(g, material)
      mesh.name = 'pavement'
      mesh.matrixAutoUpdate = false
      mesh.renderOrder = 12
      ctx.root.add(mesh)
    }
  }
}

/** Height of the visible ground: sunk beside the course, where road and pavement cover it. */
const streetLevel = (p, half, x, z) => p.ground(x, z) - SINK * smooth(half + 46, half + 26, p.dist(x, z))

/** Streets and squares of the whole town, cut off at the quays. */
function groundMesh(ctx, path, p) {
  const { THREE } = ctx
  const { half } = path
  const RINGS = [2600, 1500, 900, 560, 330, 190, 120]
  const axis = (lo, hi) => {
    const n = Math.ceil((hi - lo + 160) / 15)
    return [...RINGS.map(e => lo - e), ...Array.from({ length: n + 1 }, (_, i) => lo - 80 + ((hi - lo + 160) * i) / n), ...RINGS.map(e => hi + e)].sort((a, b) => a - b)
  }
  const us = axis(p.lo[0], p.hi[0])
  const vs = [...axis(p.lo[1], p.hi[1]).filter(v => v < p.shore - 1 || v > p.far + 1), p.shore, p.far].sort((a, b) => a - b)
  const nu = us.length
  const pos = new Float32Array(nu * vs.length * 3)
  const nor = new Float32Array(nu * vs.length * 3)
  const idx = []
  for (const [j, v] of vs.entries()) {
    for (const [i, u] of us.entries()) {
      const [x, z] = p.XZ(u, v)
      const o = j * nu + i
      pos.set([x, streetLevel(p, half, x, z), z], o * 3)
      nor[o * 3 + 1] = 1
      if (!i || !j || vs[j - 1] === p.shore) continue
      const a = o - nu - 1
      idx.push(a, a + 1, o, a, o, o - 1)
    }
  }
  const g = ctx.own(new THREE.BufferGeometry())
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  g.setIndex(idx)
  const mesh = new THREE.Mesh(g, groundMaterial(ctx))
  mesh.name = 'ground'
  mesh.frustumCulled = false
  mesh.matrixAutoUpdate = false
  mesh.renderOrder = 19
  ctx.root.add(mesh)
}

// --- pavements ---------------------------------------------------------------------------------
const BOARDS = [
  [{ x: -4.6, w: 5.6, h: 2.3, lines: ['HARBOUR', 'SKY BRIDGE'], color: [0.01, 0.1, 0.32], arrow: '<' }, { x: 3.6, w: 6.2, h: 2.3, lines: ['CENTRAL', 'NEON DISTRICT'], color: [0.01, 0.1, 0.32] }],
  [{ x: 0, w: 8, h: 2.3, lines: ['FINANCIAL CENTER', 'TERMINAL 2'], color: [0.01, 0.16, 0.1] }],
  [{ x: -3.8, w: 6, h: 2.3, lines: ['PORT AREA', 'DOCK 7'], color: [0.01, 0.1, 0.32] }, { x: 4, w: 5, h: 2.3, lines: ['OLD TOWN'], color: [0.3, 0.13, 0.01], arrow: '>' }]
]
function furnish({ path, p, c, kit, props, at, rand }) {
  const { half, length } = path
  const { halos, letters, screens } = c
  const q = {}
  const covered = s => p.under && s > p.under.from - 8 && s < p.under.to + 8
  const decked = s => p.over.some(o => Math.abs(o - s) < 12)
  // frame on the pavement: z towards the road
  const beside = (s, side, e, turn = 0) => {
    path.at(s, q)
    const lat = side * (half + e)
    return M.mul(M.t(q.x + q.rx * lat, q.y + 0.16, q.z + q.rz * lat), M.ry(q.yaw - (side * Math.PI) / 2 + turn))
  }
  const shift = (m, x, z = 0) => M.mul(m, M.t(x, 0, z))
  const wall = OFF - 0.55 // in front of the shops
  let k = 0
  for (const side of [-1, 1]) {
    for (let s = 8 + rand() * 8; s < length - 6; s += 9 + rand() * 9) {
      k++
      if (covered(s) || p.early(s) < 5 || p.streets.some(t => t.side === side && Math.abs(t.s - s) < 8)) continue
      const Q = p.quarter(s)
      const r = rand()
      if (p.open(s, side)) {
        if (r < 0.35) planter(kit, beside(s, side, 3.4), { w: 3, tree: rand() > 0.35, seed: k, light: [0.1, 0.6, 1] })
        else if (r < 0.75) for (let i = 0; i < 3; i++) bollard(kit, shift(beside(s, side, 2.4), i * 2.4), [0.2, 0.7, 1])
        continue
      }
      if (Q === 'works') {
        if (r < 0.3) crates(kit, beside(s, side, 5, rand() * 0.6), k)
        else if (r < 0.5) for (let i = 0; i < 3; i++) kit.add(block(0.5, 0.9, 0.5), { color: [0.06, 0.12, 0.2], rough: 0.5, metal: 0.4 }, M.mul(beside(s, side, 5.4), M.t(i * 0.8, 0.45, 0)))
        else if (r < 0.7) bin(kit, beside(s, side, 5.8))
        continue
      }
      if (r < 0.2) planter(kit, beside(s, side, 2.7), { w: 2.4, tree: Q !== 'neon' || rand() > 0.6, seed: k, light: rand() > 0.5 ? QUARTERS[Q].led : null })
      else if (r < 0.34 && Q !== 'finance') {
        const n = 1 + Math.floor(rand() * 2.6)
        for (let i = 0; i < n; i++) vending(kit, shift(beside(s, side, wall), i * 1.12), pickOf([[0.5, 0.03, 0.03], [0.05, 0.12, 0.4], [0.62, 0.62, 0.6], [0.05, 0.3, 0.2]], rand()))
        const g = at(s, side * (half + wall - 1))
        c.spill(g[0], 1.6, g[2], 7, [0.8, 0.95, 1], 7)
      } else if (r < 0.42 && !decked(s)) shelter(kit, screens, beside(s, side, 3.3), k)
      else if (r < 0.52) crates(kit, beside(s, side, wall - 0.2, rand() * 0.5), k)
      else if (r < 0.62) bin(kit, beside(s, side, 2.2))
      else if (r < 0.74 && Q === 'neon') {
        stall(kit, halos, letters, beside(s, side, 4.2), { color: pickOf([[0.42, 0.02, 0.02], [0.03, 0.08, 0.3], [0.4, 0.2, 0.02]], rand()), text: pickOf(['NOODLES', 'YAKITORI', 'TAKOYAKI', 'TEA', 'GYOZA'], rand()) })
        const g = at(s, side * (half + 3.2))
        c.spill(g[0], 2.2, g[2], 12, [1, 0.6, 0.3], 9)
      } else for (let i = 0; i < 4; i++) bollard(kit, shift(beside(s, side, 1.9), i * 1.7), Q === 'finance' ? [0.7, 0.85, 1] : null)
    }
  }
  // yards: containers near the harbour, screens on a hoarding elsewhere
  for (const [i, y] of p.yards.entries()) {
    const Q = p.quarter(y.s)
    const m = beside(y.s, y.side, 14.4)
    if (Q === 'works' || Q === 'harbour') containers(kit, m, { rows: 1, high: 3, seed: i })
    else {
      kit.add(block(13.6, 2.5, 0.16), { color: [0.05, 0.055, 0.065], rough: 0.5, metal: 0.3, surf: SURF.metal }, M.mul(m, M.t(0, 1.25, 0)))
      if (i % 2) screens.add(M.mul(m, M.t(0, 5.2, 0.4)), 9.6, 4.6, i % ADS.length, 1, i)
      else for (const x of [-4.6, 0, 4.6]) crates(kit, shift(m, x, 1.5), i * 3 + x)
      if (i % 2) for (const x of [-3.6, 3.6]) kit.add(block(0.24, 7.4, 0.24), { color: [0.035, 0.038, 0.044], rough: 0.45, metal: 0.4 }, M.mul(m, M.t(x, 3.7, 0.1)))
    }
    const g = at(y.s, y.side * (half + 12))
    c.spill(g[0], 6, g[2], 130, [1, 0.8, 0.55], 22)
  }
  for (const t of p.streets) {
    if (covered(t.s) || p.open(t.s, t.side) || decked(t.s)) continue
    const m = props.frame(t.s - 8, t.side * (half + 1.5), 0, path.at(t.s - 8, q).y + 0.15)
    trafficLight(kit, halos, m, { arm: -t.side * Math.min(7, half * 0.7) })
  }
  // arrows on the outside of tight bends
  let next = 0
  for (let s = 20; s < length - 20; s += 6) {
    const bend = path.bend(s, 26)
    if (Math.abs(bend) < 1 / 105 || s < next || covered(s)) continue
    const side = bend > 0 ? 1 : -1
    chevronBoard(kit, letters, props.frame(s, side * (half + 1.62), side * 0.55, path.at(s, q).y + 0.15), -side, [1, 0.5, 0.05])
    c.strip.add(side, s - 1.2, s + 1.2, 1.3, 2.3, [1, 0.5, 0.05], 1.1)
    next = s + 15
  }
  // direction signs above the road
  for (const [i, share] of [0.13, 0.44, 0.76].entries()) {
    const s = length * share
    let best = null
    for (let t = s - 90; t <= s + 90; t += 10) {
      if (covered(t - 30) || covered(t + 30) || p.over.some(o => Math.abs(o - t) < 45) || p.early(t) < 90 || Math.abs(path.bend(t, 40)) > 1 / 300) continue
      if (best === null || Math.abs(t - s) < Math.abs(best - s)) best = t
    }
    if (best !== null) signBridge(kit, { letters }, props.frame(best, 0, 0, path.at(best, q).y), half + 1.6, 6.6, BOARDS[i])
  }
}

// --- landmarks ---------------------------------------------------------------------------------
function motorways(c, path, p) {
  const { half } = path
  for (const [i, r] of p.routes.entries()) {
    for (let t = 0; t < r.length; t += 120) {
      const e = Math.min(r.length, t + 120)
      const x = r.x + r.dx * (t + e) * 0.5
      const z = r.z + r.dz * (t + e) * 0.5
      const away = p.dist(x, z)
      const city = away < 420 ? c.near(x, z) : c.near(path.center.x, path.center.z)
      deck(city, c.lines, r, t, e, { light: away < 300 ? (i ? HUE.amber : HUE.cyan) : null, step: away < 300 ? 24 : 60 })
      for (let k = t + 16; k < e; k += 32) {
        const px = r.x + r.dx * k
        const pz = r.z + r.dz * k
        const v = p.V(px, pz)
        if (p.dist(px, pz) < half + 5.5 || (r.bridge && v > p.shore - 4 && v < p.far + 4)) continue
        pillar(city, r, k, p.ground(px, pz) - 0.5)
      }
      if (away > 520) continue
      // slender lamps in the middle of the deck
      for (let k = t + 14; k < e; k += 40) {
        if (r.bridge && k > r.bridge[0] && k < r.bridge[1]) continue
        const x1 = r.x + r.dx * k
        const z1 = r.z + r.dz * k
        const y = routeY(r, k)
        c.lines.line([x1, y, z1], [x1, y + 8, z1], 0.14, [0.12, 0.12, 0.13], { mode: LINE.cable })
        for (const s of [-1, 1]) c.halos.add(x1 - r.dz * s * 1.6, y + 8, z1 + r.dx * s * 1.6, 1.7, [1, 0.76, 0.46], 0.9)
      }
    }
  }
}

function harbour({ ctx, path, p, c, kit, rand }) {
  const { lines, halos, letters } = c
  const { shore, far, XZ, nx, nz, ux, uz } = p
  const water = p.ground(...XZ((p.lo[0] + p.hi[0]) / 2, shore)) - 2.3
  const west = p.lo[0] - 2600
  const east = p.hi[0] + 2600
  createHarbour(ctx, { quad: [XZ(west, shore), XZ(east, shore), XZ(east, far), XZ(west, far)], level: water, normal: [nx, nz], far, eye: [path.center.x, p.level0 + 14, path.center.z] })
  // quay walls look at the water
  const city = c.near(...XZ((p.lo[0] + p.hi[0]) / 2, shore - 5))
  const steps = 40
  for (const [v, sg] of [[shore, 1], [far, -1]]) {
    for (let i = 0; i < steps; i++) {
      const ends = [i, i + 1].map(k => XZ(lerp(p.lo[0] - 900, p.hi[0] + 900, k / steps), v))
      if (facing(...ends).nx * nx * sg + facing(...ends).nz * nz * sg < 0) ends.reverse()
      city.wall(ends[0], ends[1], water - 1, ends.map(e => p.ground(...e) + 0.1), { style: FAC.blank, color: [0.2, 0.2, 0.2] })
    }
  }
  const [bridge] = p.routes
  suspension(city, lines, halos, bridge, bridge.bridge[0], bridge.bridge[1], { water, tower: 122 + p.level0 })
  // railing and lanterns along the promenade
  const ends = [p.run.from, p.run.to].map(s => path.at(s, {})).map(e => p.U(e.x, e.z)).sort((a, b) => a - b)
  const rail = []
  for (let u = ends[0] - 70; u <= ends[1] + 60; u += 5) {
    const [x, z] = XZ(u, shore - 0.5)
    rail.push([x, p.ground(x, z) + 0.05, z])
  }
  railing(lines, rail)
  for (let u = ends[0] - 62; u < ends[1] + 60; u += 17) {
    const [x, z] = XZ(u, shore - 1.2)
    const y = p.ground(x, z)
    lines.line([x, y, z], [x, y + 3.3, z], 0.09, IRON, { mode: LINE.cable })
    halos.add(x, y + 3.4, z, 1.2, [1, 0.78, 0.5], 1)
    c.spill(x, 3.4, z, 34, [1, 0.76, 0.48], 13)
  }
  // wheel on its pier, facing the start
  const [wx, wz] = p.wheel
  const start = path.at(0, {})
  const yaw = Math.atan2(start.x - wx, start.z - wz)
  const deckY = p.level0 + 0.4
  const pier = rect(wx, wz, 58, 34, yaw)
  city.prism(pier, water - 1, deckY, { style: FAC.blank, color: [0.2, 0.2, 0.2], roof: [0.09, 0.085, 0.08], volume: false })
  for (let i = 0; i < 4; i++) {
    const f = facing(pier[i], pier[(i + 1) % 4])
    const [a, b] = [f.at(0, 0.05), f.at(f.w, 0.05)]
    lines.line([a[0], deckY + 0.1, a[1]], [b[0], deckY + 0.1, b[1]], 0.12, HUE.magenta, { power: 1.2, halo: 0.4 })
  }
  const reach = p.V(wx, wz) - shore
  city.prism(rect(wx - (nx * reach) / 2, wz - (nz * reach) / 2, 6, reach, Math.atan2(nx, nz)), water - 1, deckY - 0.1, { style: FAC.blank, color: [0.2, 0.2, 0.2], roof: [0.1, 0.095, 0.09], volume: false })
  const R = 31
  ferrisWheel(lines, halos, city, M.mul(M.t(wx, deckY + R + 6, wz), M.ry(yaw)), R, deckY)
  const front = facing(pier[0], pier[1])
  city.box(front, 8, 50, deckY, deckY + 4.4, -9, -3, { style: FAC.shop, seed: 91, base: deckY, lit: 1.4, color: [0.2, 0.18, 0.16] }, { back: true })
  letters.text(onWall(front, 29, deckY + 5, -3), 'STARLIGHT PIER', 2.6, HUE.pink, { mode: INK.tube, power: 1.6, fit: 40 })
  c.spots.push({ x: wx, y: deckY + R + 6, z: wz, w: R * 1.6, h: R * 1.6, color: [0.7, 0.3, 0.9], power: 0.5, far: 700 })
  // cranes on the opposite quay, boats with cabin light
  for (const [i, k] of [-0.32, -0.24, 1.18, 1.27].entries()) {
    const [x, z] = XZ(lerp(p.lo[0], p.hi[0], k), far + 14)
    crane(kit, lines, halos, M.mul(M.t(x, p.ground(x, z), z), M.ry(Math.atan2(-nx, -nz))), { height: 44 + i * 3, lift: i % 2 ? 0.7 : 0 })
  }
  for (let i = 0; i < 9; i++) {
    const [x, z] = XZ(lerp(p.lo[0] - 60, p.hi[0] + 60, (i + rand() * 0.7) / 9), shore + 34 + rand() * 260)
    if (Math.hypot(x - wx, z - wz) < 60) continue
    const l = 9 + rand() * 26
    const hull = rect(x, z, l, l * 0.24, Math.atan2(-uz, ux) + (rand() - 0.5) * 0.5)
    city.prism(hull, water, water + 1.4 + l * 0.03, { style: FAC.blank, color: [0.34, 0.35, 0.36], volume: false, roof: [0.16, 0.13, 0.1] })
    city.box(facing(hull[0], hull[1]), l * 0.25, l * 0.72, water + 1.4, water + 3.8 + l * 0.05, -l * 0.2, -l * 0.04, { style: FAC.shop, seed: i * 7, base: water + 1.2, lit: 1.3, color: [0.4, 0.4, 0.4] }, { back: true })
    halos.add(x, water + 6 + l * 0.12, z, 1.6, [1, 0.9, 0.75], 1)
    halos.add(hull[1][0], water + 2.4, hull[1][1], 1.2, HUE.green, 0.8)
    halos.add(hull[0][0], water + 2.4, hull[0][1], 1.2, HUE.red, 0.8)
  }
}

/** Street below an office block: tiled walls, ceiling with two lines of light, lit portals. */
function underpass({ path, p, c, at, lamps, lights, E }) {
  const { half } = path
  const { from, to } = p.under
  const mid = at((from + to) / 2, 0)
  const city = c.near(mid[0], mid[2])
  const clear = 6.9
  const lat0 = half + 1.35
  const n = Math.round((to - from) / 8)
  const warm = [1, 0.94, 0.84]
  for (let i = 0; i < n; i++) {
    const a = lerp(from, to, i / n)
    const b = lerp(from, to, (i + 1) / n)
    for (const side of [-1, 1]) {
      const [A, B] = (side > 0 ? [b, a] : [a, b]).map(s => at(s, side * lat0))
      city.wall([A[0], A[2]], [B[0], B[2]], A[1] - 0.5, A[1] + 1.4, { style: FAC.blank, color: [0.07, 0.075, 0.085] })
      city.wall([A[0], A[2]], [B[0], B[2]], A[1] + 1.4, A[1] + clear, { style: FAC.blank, color: [0.42, 0.43, 0.44] })
      c.lines.line(at(a, side * (lat0 - 0.05), 1.42), at(b, side * (lat0 - 0.05), 1.42), 0.06, HUE.cyan, { power: 1.4, halo: 0.2 })
      c.lines.line(at(a + 0.6, side * 4, clear - 0.12), at(b - 0.6, side * 4, clear - 0.12), 0.24, [1, 0.95, 0.85], { power: 2, halo: 0.5 })
      const o = at((a + b) / 2, side * 4)
      lamps.push({ s: (a + b) / 2, lat: side * 4, h: clear, power: 2.6 * clear * clear * E, color: warm, k: 2, reach: 20 })
      lights.push({ x: o[0], y: clear, z: o[2], power: 2.6 * clear * clear * E, color: warm, k: 2, reach: 20 })
    }
    city.face(at(b, -lat0, clear), at(b, lat0, clear), at(a, lat0, clear), at(a, -lat0, clear), { style: FAC.blank, color: [0.24, 0.24, 0.245] })
  }
  // office block above, spanning the street
  const lat = half + OFF + 3
  const base = at(from, 0)[1]
  const flat = v => [v[0], v[2]]
  const outline = [at(from, -lat), at(from, lat), at(to, lat), at(to, -lat)].map(flat)
  const y1 = base + clear + 1.6
  for (const side of [-1, 1]) {
    const pier = (side > 0 ? [at(from, lat0), at(from, lat), at(to, lat), at(to, lat0)] : [at(from, -lat), at(from, -lat0), at(to, -lat0), at(to, -lat)]).map(flat)
    city.prism(pier, base - 1, base + clear + 0.02, { style: FAC.lobby, seed: 33, base: base + 0.16, color: [0.1, 0.105, 0.115], sides: [FAC.blank, side > 0 ? FAC.lobby : null, FAC.blank, side > 0 ? null : FAC.lobby], roof: false, volume: false })
  }
  city.prism(outline, base + clear, y1, { style: FAC.blank, color: [0.03, 0.032, 0.037], roof: false, volume: false })
  const y2 = y1 + 9 * floorOf(FAC.glass)
  city.prism(outline, y1, y2, { style: FAC.glass, base: y1, seed: 57, color: [0.05, 0.065, 0.085], lit: 1.1 })
  city.prism(inset(outline, 6, 8), y2, y2 + 5 * floorOf(FAC.band), { style: FAC.band, base: y2, seed: 58, color: [0.13, 0.135, 0.14] })
  for (const [i, ad] of [[0, 4], [2, 0]]) {
    const f = facing(outline[i], outline[i + 1])
    const [a, b] = [f.at(0, 0.1), f.at(f.w, 0.1)]
    for (const y of [base + clear + 0.06, y1 - 0.06]) c.lines.line([a[0], y, a[1]], [b[0], y, b[1]], 0.1, HUE.cyan, { power: 2, halo: 0.4 })
    c.letters.text(onWall(f, f.w / 2, base + clear + 0.42, 0.12), 'ORBIQ PASSAGE', 0.85, HUE.white, { mode: INK.solid, weight: 0.55, power: 1.6, tracking: 2.4 })
    const w = Math.min(16, f.w * 0.62)
    const h = w * 0.5
    city.box(f, f.w / 2 - w / 2 - 0.3, f.w / 2 + w / 2 + 0.3, y1 + 2.7, y1 + 3.3 + h, 0, 0.38, DARK, { under: true })
    c.screens.add(onWall(f, f.w / 2, y1 + 3 + h / 2, 0.42), w, h, ad, 1, ad)
    const o = f.at(f.w / 2, 0.4)
    const g = f.at(f.w / 2, 5)
    c.spots.push({ x: o[0], y: y1 + 3 + h / 2, z: o[1], w, h, color: ADS[ad][2], power: 1, far: 240 })
    c.spill(g[0], 9, g[1], 220, ADS[ad][2], 26)
  }
  for (const side of [-1, 1]) {
    c.strip.block(side, from, to, 60)
    c.strip.add(side, from, to, 1.35, 1.5, HUE.cyan, 1.5)
  }
}
