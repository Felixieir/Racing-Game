// Where things stand in the canyon world. Everything is derived from the course: the gorge
// follows its most winding stretch, the arch gets a long view, mesas stand where drivers look.
import { clamp, lerp, makeRng, smooth, TAU } from '../core/math.js'
import { closeRing, RIMS } from './canyon-rock.js'

const plans = new WeakMap()
export function plan(path) {
  if (!plans.has(path)) plans.set(path, layout(path))
  return plans.get(path)
}

/** Smooth 1D noise 0..1. */
function noise1(x) {
  const i = Math.floor(x)
  const h = k => {
    const v = Math.sin(k * 127.1 + 3.7) * 43758.5453
    return v - Math.floor(v)
  }
  return lerp(h(i), h(i + 1), smooth(0, 1, x - i))
}

/** Azimuth of the sun in clear weather, relative to the start: decides which walls throw shade. */
export const SUN_CLEAR = 122

function layout(path) {
  const { half, length, closed } = path
  const rand = makeRng('canyon' + Math.round(length))
  const datum = path.center.y - 1
  const p = {}
  const q = {}
  const wrap = s => (closed ? ((s % length) + length) % length : clamp(s, 0, length))
  /** Free width beside the course up to the middle between two of its legs, in steps of 12 m. */
  const rooms = new Map()
  const m = {}
  const room = (s, side) => {
    const k = Math.round(wrap(s) / 12) * side || side * 1e6
    if (!rooms.has(k)) {
      path.at(wrap(Math.round(wrap(s) / 12) * 12), m)
      let e = 12
      while (e < 120 && path.project(m.x + m.rx * side * (half + e), m.z + m.rz * side * (half + e), q).distance >= half + e - 3) e += 6
      rooms.set(k, half + (e < 120 ? e - 5 : 120))
    }
    return rooms.get(k)
  }
  const start = s => (closed ? Math.min(wrap(s), length - wrap(s)) : wrap(s))
  const ramped = (a, b) => path.ramps.some(r => r.end + 190 > a && r.start - 60 < b)
  const blocks = path.obstacles.map(o => path.project(o.x, o.z, q).s)
  /** Rim at least h above the ground at height y: the same beds everywhere, on hills a higher one. */
  const rimFor = (y, h) => RIMS.find(t => t >= y - datum + h - 2) ?? RIMS[RIMS.length - 1]
  const site = { datum, walls: [], arches: [], buttes: [], mesas: [], spires: [], pads: [], boards: [], jacks: [], gorge: null, station: null, pump: null, wrap, start, rimFor }
  const taken = []
  const used = path.ramps.map(r => [r.start - 60, r.end + 190])

  /** One wall along the course. near: distance from the road edge, flare: funnel at both ends. */
  const wall = (side, from, to, { rise, depth, near = 5.2, wave = 4.4, flare = 13, fade = 46, seed, swell = 3.2, pillar = 15 }) => {
    path.at(wrap((from + to) / 2), p)
    site.walls.push({
      side,
      from,
      to,
      depth,
      rim: rimFor(p.y, rise),
      seed,
      swell,
      pillar,
      room: s => room(s, side),
      gap: (s, n) => {
        // wider on the inside of bends for the view ahead, funnel shaped at both ends
        const c = -path.bend(wrap(s), 34) * side
        return near + wave * n(s / 210 + side * 0.31, 0.27 + seed) + clamp((c - 0.005) * 850, 0, 11) + flare * (1 - smooth(0, fade, s - from)) ** 2 + flare * (1 - smooth(0, fade, to - s)) ** 2
      },
      bench: ring => (ring.s === undefined ? 0.6 : lerp(0.35, 1.5, smooth(0.36, 0.62, noise1(ring.s / 57 + side * 3.1 + seed)))),
      lower: ring => (ring.s === undefined ? 0 : 0.9 * (1 - smooth(0, Math.min(60, (to - from) * 0.4), Math.min(ring.s - from, to - ring.s))))
    })
    for (let s = from - 14; s <= to + 14; s += 22) {
      path.at(wrap(s), p)
      const d = Math.min(depth, room(s, side) - half) * 0.55
      taken.push({ x: p.x + p.rx * side * (half + near + d), z: p.z + p.rz * side * (half + near + d), r: d + 4 })
    }
  }

  // --- gorge ----------------------------------------------------------------------------------
  if (length > 900) {
    const len = clamp(length * 0.16, 170, 420)
    let best = null
    for (let s = 150; s + len < length - (closed ? 140 : 70); s += 12) {
      if (ramped(s, s + len)) continue
      let turn = 0
      let tight = 0
      let free = 120
      for (let t = s; t <= s + len; t += 12) {
        const k = Math.abs(path.bend(t, 24))
        turn += k * 12
        tight = Math.max(tight, k)
      }
      for (let t = s; t <= s + len; t += 48) free = Math.min(free, room(t, 1), room(t, -1))
      const hits = blocks.filter(b => b > s - 30 && b < s + len + 30).length
      const score = Math.min(turn, 2.4) - Math.max(0, tight - 1 / 48) * 80 + Math.min(free, 70) / 60 - hits * 0.4
      if (!best || score > best.score) best = { score, from: s, to: s + len }
    }
    if (best) {
      site.gorge = best
      used.push([best.from - 40, best.to + 40])
      wall(-1, best.from, best.to - 18, { rise: 62, depth: 62, seed: 8 })
      wall(1, best.from + 14, best.to, { rise: 62, depth: 62, seed: 3 })
    }
  }
  const inGorge = (s, soft = 0) => !!site.gorge && s > site.gorge.from - soft && s < site.gorge.to + soft
  const clear = (x, z, r, gap = 6) => path.project(x, z, q).distance >= half + r + gap && taken.every(t => Math.hypot(x - t.x, z - t.z) > r + t.r)

  // --- a natural arch with a long view of it ----------------------------------------------------
  if (length > 380) {
    let best = null
    for (let s = 90; s < length - 90; s += 10) {
      if (inGorge(s, 90) || ramped(s, s) || start(s) < 90) continue
      if (blocks.some(b => Math.abs(b - s) < 24)) continue
      if (room(s, 1) < half + 40 || room(s, -1) < half + 40) continue
      path.at(s, p)
      let score = -Math.abs(path.bend(s, 40)) * 60
      for (const back of [50, 90, 140, 200, 270]) {
        if (!closed && s - back < 0) continue
        path.at(wrap(s - back), q)
        const dx = p.x - q.x
        const dz = p.z - q.z
        score += smooth(0.93, 0.995, (dx * q.fx + dz * q.fz) / (Math.hypot(dx, dz) || 1))
      }
      if (inGorge(s, 220)) score -= 0.6
      score -= smooth(260, 90, start(s)) * 0.8
      if (!best || score > best.score) best = { score, s }
    }
    if (best) {
      path.at(best.s, p)
      const frame = { x: p.x, y: p.y, z: p.z, rx: p.rx, rz: p.rz, fx: p.fx, fz: p.fz }
      const arch = { s: best.s, frame, w: half + 9, h: 20, left: half + 33, right: half + 26, tall: 36, depth: 13, seed: 4 }
      site.arches.push(arch)
      used.push([best.s - 40, best.s + 40])
      // broken remains of the same fin continue on both sides
      for (const side of [-1, 1]) {
        const len = side < 0 ? 30 : 20
        const e = (side < 0 ? arch.left : arch.right) + len + (side < 0 ? -9 : 5)
        const x = p.x + p.rx * side * e
        const z = p.z + p.rz * side * e
        if (path.project(x, z, q).distance > half + 20) site.buttes.push({ x, z, r: side < 0 ? 11 : 9, stretch: len / 10, turn: Math.atan2(p.rz, p.rx) + 0.06, rim: rimFor(p.y, side < 0 ? 36 : 21), seed: 21 + side, rough: 0.3, swell: 1.9, pillar: 9 })
        for (const k of [0.25, 0.7, 1.1]) taken.push({ x: p.x + p.rx * side * e * k, z: p.z + p.rz * side * e * k, r: 20 })
      }
    }
  }
  const landmarks = [...site.arches.map(a => a.s), ...(site.gorge ? [site.gorge.from, site.gorge.to] : [])]
  const apart = (a, b) => (closed ? Math.min(wrap(a - b), wrap(b - a)) : Math.abs(a - b))

  // --- filling station on level ground beside an almost straight stretch ------------------------
  if (length > 700) {
    let best = null
    for (let s = 110; s < length - 60; s += 14) {
      if (inGorge(s, 75) || ramped(s - 40, s + 40) || start(s) < 110 || landmarks.some(a => apart(a, s) < 95)) continue
      for (const side of [1, -1]) {
        if (room(s, side) < half + 60) continue
        const score = -Math.abs(path.bend(s, 70)) * 240 - Math.max(0, path.bend(s, 60) * side) * 60 + (side > 0 ? 0.2 : 0) + (Math.min(260, ...landmarks.map(a => apart(a, s))) / 260) * 0.8
        if (!best || score > best.score) best = { score, s, side }
      }
    }
    if (best) {
      const { s, side } = best
      path.at(s, p)
      const e = half + 24.5
      const x = p.x + p.rx * side * e
      const z = p.z + p.rz * side * e
      site.station = { s, side, x, z, y: p.y, turn: Math.atan2(-side * p.rx, -side * p.rz) }
      site.pads.push({ x, z, r: 25, y: p.y + 0.02 })
      taken.push({ x, z, r: 31 })
      used.push([s - 75, s + 70])
      // wind pump at the edge of the yard
      const w = { x: x + p.fx * 38 + p.rx * side * 14, z: z + p.fz * 38 + p.rz * side * 14, r: 8 }
      if (clear(w.x, w.z, 8)) {
        site.pump = w
        taken.push(w)
      }
    }
  }

  // --- more rock close to the road: one cutting through a ridge, then cliffs on one side ------------
  const free = () => {
    const out = []
    let at = closed ? 75 : 60
    for (const [a, b] of used.slice().sort((a, b) => a[0] - b[0])) {
      if (a > at) out.push([at, a])
      at = Math.max(at, b)
    }
    const end = length - (closed ? 130 : 50)
    if (end > at) out.push([at, end])
    return out.sort((a, b) => b[1] - b[0] - a[1] + a[0])
  }
  path.at(0, p)
  const [sunX, sunZ] = [Math.cos((SUN_CLEAR * Math.PI) / 180), Math.sin((SUN_CLEAR * Math.PI) / 180)]
  const sun = [p.fx * sunX + p.rx * sunZ, p.fz * sunX + p.rz * sunZ]
  const cliffs = Math.round(length / 400)
  for (let k = 0; k < cliffs + 1; k++) {
    const [a, b] = free()[0] || [0, 0]
    if (b - a < 110) break
    const cut = k === 0 && b - a > 200
    const len = cut ? 92 : clamp((b - a) * 0.42, 80, 190)
    let best = null
    for (let s = a + 10; s + len < b - 10; s += 14) {
      for (const side of cut ? [0] : [1, -1]) {
        let tight = 120
        let shade = 0
        let bend = 0
        for (let t = s; t <= s + len; t += len / 4) {
          path.at(wrap(t), p)
          if (side) shade += ((sun[0] * p.rx + sun[1] * p.rz) * side) / 5
          bend += path.bend(wrap(t), 40) / 5
          tight = Math.min(tight, side ? room(t, side) : Math.min(room(t, 1), room(t, -1)))
        }
        if (tight < half + 24) continue
        // cliffs prefer the outside of bends and the side that throws its shadow over the road
        const centre = Math.abs(s + len / 2 - (a + b) / 2) / (b - a)
        const score = cut ? -Math.abs(bend) * 60 - centre * 3 : bend * side * 70 + shade * 0.5 - Math.max(0, -bend * side - 0.004) * 160 - centre
        if (!best || score > best.score) best = { score, s, side }
      }
    }
    if (!best) {
      used.push([a, b])
      continue
    }
    const { s, side } = best
    used.push([s - 24, s + len + 24])
    const rise = [22, 37, 20, 41, 30][k % 5]
    if (cut) for (const sg of [-1, 1]) wall(sg, s + (sg > 0 ? 8 : 0), s + len - (sg > 0 ? 0 : 10), { rise, depth: 30, near: 3.9, wave: 2.4, flare: 6, fade: 24, seed: 40 + sg, swell: 2, pillar: 10 })
    else wall(side, s, s + len, { rise, depth: 26 + rise * 0.4, near: 4.6, wave: 5, flare: 9, fade: 34, seed: 44 + k * 3, swell: 2.7, pillar: 12 })
  }

  site.open = free()

  // --- billboards and oil pumps in the open ---------------------------------------------------------
  const spots = (count, step, lo, hi, r, accept) => {
    const list = []
    for (let i = 0; i < 240 && list.length < count; i++) {
      const s = 60 + rand() * (length - 120)
      const side = rand() > 0.5 ? 1 : -1
      if (inGorge(s, 60) || ramped(s, s) || start(s) < 70 || list.some(t => apart(t.s, s) < step) || !accept(s, side)) continue
      path.at(s, p)
      const e = half + lerp(lo, hi, rand())
      const x = p.x + p.rx * side * e
      const z = p.z + p.rz * side * e
      if (!clear(x, z, r, lo - r - 1)) continue
      list.push({ s, side, x, z, r })
      taken.push({ x, z, r })
    }
    return list
  }
  site.boards = spots(Math.min(4, Math.floor(length / 520)), length / 7, 9.5, 12, 6, (s, side) => path.bend(s - 60, 60) * side > -0.004 && landmarks.every(a => apart(a, s) > 60))
  site.jacks = spots(Math.min(2, Math.floor(length / 900)), length / 3, 26, 60, 9, () => true)

  // --- hero butte in the middle of the loop -------------------------------------------------------------
  if (closed) {
    let pole = { d: 0 }
    for (let x = path.box.x0; x < path.box.x1; x += 14) {
      for (let z = path.box.z0; z < path.box.z1; z += 14) {
        const d = path.project(x, z, q).distance
        if (Math.sign(q.lateral) === (path.inner || 1) && d > pole.d && clear(x, z, 30)) pole = { d, x, z }
      }
    }
    if (pole.d > 110) {
      const r = clamp(pole.d * 0.2, 24, 52)
      site.buttes.push({ x: pole.x, z: pole.z, r, stretch: 1.7, turn: rand() * 3, rim: rimFor(datum, 80), seed: 5, rough: 0.4, swell: r * 0.09, pillar: 17, lumps: 2, hero: true })
      taken.push({ x: pole.x, z: pole.z, r: r * 2 + 30 })
    }
  }

  // --- outcrops and groups of spires along the open road --------------------------------------------------
  const count = Math.round(length / 80)
  for (let i = 0; i < count; i++) {
    const s = ((i + 0.5 + (rand() - 0.5) * 0.6) / count) * length
    const side = rand() > 0.5 ? 1 : -1
    if (inGorge(s, 50) || start(s) < 50 || ramped(s, s)) continue
    path.at(s, p)
    const { y } = p
    if (rand() < 0.66) {
      const r = 6 + rand() ** 2 * 17
      const stretch = 1.2 + rand() * 1.5
      const e = half + r * 1.5 + 9 + rand() * 48
      const x = p.x + p.rx * side * e
      const z = p.z + p.rz * side * e
      if (!clear(x, z, r * stretch)) continue
      site.buttes.push({ x, z, r, stretch, turn: rand() * 3.1, rim: rimFor(y, r > 14 ? 36 : r > 9 || rand() > 0.5 ? 21 : 4), seed: 30 + i, rough: 0.45, swell: r * 0.13, pillar: 7 + r * 0.3 })
      taken.push({ x, z, r: r * stretch + 4 })
    } else {
      const e = half + 20 + rand() * 40
      const x = p.x + p.rx * side * e
      const z = p.z + p.rz * side * e
      if (!clear(x, z, 12, 4)) continue
      const m = 5 + Math.floor(rand() * 5)
      for (let k = 0; k < m; k++) {
        const a = rand() * TAU
        const d = Math.sqrt(rand()) * 17
        const h = 5 + rand() ** 1.4 * 17
        const w = 0.9 + h * 0.105
        const px = x + Math.cos(a) * d
        const pz = z + Math.sin(a) * d
        if (path.project(px, pz, q).distance < half + 6 + w) continue
        site.spires.push({ x: px, z: pz, h, r: w, seed: i * 17 + k, cap: rand() > 0.84 ? 1.7 : 0.95 + rand() * 0.32, neck: 0.62 + rand() * 0.26, lean: rand() * 0.09 })
      }
      taken.push({ x, z, r: 20 })
    }
  }

  // --- mesas on the horizon: chosen where drivers look along the straights ---------------------------------
  const views = []
  for (let s = 0; s < length; s += 60) {
    path.at(s, p)
    views.push([p.x, p.z, p.fx, p.fz])
  }
  const reach = Math.hypot(path.box.x1 - path.box.x0, path.box.z1 - path.box.z0) / 2
  const seen = views.map(() => 0)
  for (let k = 0; k < 13; k++) {
    let best = null
    const back = k > 8
    for (let i = 0; i < 90; i++) {
      const a = rand() * TAU
      const d = back ? reach + 1100 + rand() * 900 : reach + 170 + rand() ** 1.3 * 900
      const r = back ? 190 + rand() * 260 : 34 + rand() ** 1.6 * 130
      const x = path.center.x + Math.cos(a) * d
      const z = path.center.z + Math.sin(a) * d
      if (path.project(x, z, q).distance < r * 1.6 + 120) continue
      if (!site.mesas.every(m => Math.hypot(x - m.x, z - m.z) > (r + m.r) * 1.5 + 60)) continue
      const gain = views.map(([vx, vz, fx, fz], v) => {
        const dx = x - vx
        const dz = z - vz
        const off = Math.acos(clamp((dx * fx + dz * fz) / Math.hypot(dx, dz), -1, 1)) - 0.17
        return Math.exp(-off * off * 16) * Math.exp(-seen[v] * 1.1)
      })
      const score = gain.reduce((sum, g) => sum + g, rand() * 0.3)
      if (!best || score > best.score) best = { score, gain, x, z, r }
    }
    if (!best) continue
    best.gain.forEach((g, v) => (seen[v] += g))
    const { x, z, r } = best
    const tower = r < 70
    site.mesas.push({ x, z, r, stretch: tower ? 1 + rand() * 0.5 : 1.2 + rand() * 1.3, turn: rand() * 3.1, rim: back ? 149 : tower ? 121 : rand() > 0.5 ? 112 : 82.8, seed: 60 + k, rough: tower ? 0.35 : 0.5 })
  }
  site.ramped = ramped
  return site
}

/** Natural height without rock: plain, long swells, a field of low dunes and a dry river bed. */
export function desert(n, pads, x, z, f) {
  const away = smooth(60, 420, f.d)
  let h = f.y + (n(x / 860 + 0.2, z / 860) - 0.5) * 30 * away + (n(x / 230 + 0.7, z / 230 + 0.1) - 0.5) * 7 * smooth(12, 110, f.d)
  const erg = smooth(0.5, 0.64, n(x / 700 + 0.4, z / 700 + 0.9)) * smooth(9, 40, f.d)
  if (erg > 0) {
    // crescent shaped waves with a steep lee side
    const p = (x * 0.83 + z * 0.56) / 62 + (n(x / 260, z / 260 + 0.3) - 0.5) * 4.2
    const u = p - Math.floor(p)
    h += erg * 4.2 * (u < 0.74 ? smooth(0, 0.74, u) : smooth(1, 0.74, u)) * (0.35 + 0.9 * n(x / 330 + 0.6, z / 330))
  }
  h -= smooth(0.02, 0.007, Math.abs(n(x / 620 + 0.15, z / 620 + 0.55) - 0.5)) * smooth(14, 44, f.d) * 2.4
  h += smooth(1500, 3000, f.d) * 70
  for (const a of pads) {
    const d = Math.hypot(x - a.x, z - a.z)
    if (d < a.r + 16) h = lerp(h, a.y, smooth(a.r + 16, a.r, d))
  }
  return h
}

/** Outline of a gorge wall: its face follows the course, both ends are rounded. */
export function wallRing(path, w, n, fine) {
  const { half } = path
  const { side, from, to, depth } = w
  const p = {}
  const pts = []
  const put = (s, lat, mid, face = false) => {
    path.at(path.closed ? ((s % path.length) + path.length) % path.length : clamp(s, 0, path.length), p)
    const over = path.closed ? 0 : s - clamp(s, 0, path.length)
    pts.push({ x: p.x + p.rx * side * lat + p.fx * over, z: p.z + p.rz * side * lat + p.fz * over, mx: p.x + p.rx * side * mid + p.fx * over, mz: p.z + p.rz * side * mid + p.fz * over, s, face })
  }
  const gap = s => w.gap(s, n)
  const thick = s => Math.max(9, Math.min(depth, w.room(s) - half - gap(s) - 1.5))
  const step = 1.2 * fine
  const count = Math.ceil((to - from) / step)
  for (let i = 0; i <= count; i++) {
    const s = lerp(from, to, i / count)
    put(s, half + gap(s), half + gap(s) + thick(s) * 0.5, true)
  }
  const cap = (at, dir) => {
    const t = thick(at)
    const r = Math.min(t * 0.62, 26)
    const k = Math.max(4, Math.round((t * 1.6) / (step * 1.6)))
    const list = []
    for (let i = 1; i < k; i++) {
      const a = (i / k) * Math.PI
      list.push([at + dir * Math.sin(a) * r, half + gap(at) + (t * (1 - Math.cos(a))) / 2, half + gap(at) + t * 0.5])
    }
    return dir > 0 ? list : list.reverse()
  }
  for (const q of cap(to, 1)) put(...q)
  const back = []
  const m = Math.ceil((to - from) / (5.5 * fine))
  for (let i = 0; i <= m; i++) {
    const s = lerp(to, from, i / m)
    back.push(pts.length)
    put(s, half + gap(s) + thick(s), half + gap(s) + thick(s) * 0.5)
  }
  // the back of a wall inside of a bend would fold over itself
  for (let pass = 0; pass < 14; pass++) {
    for (const i of back.slice(1, -1)) {
      pts[i].x = pts[i].x * 0.5 + (pts[i - 1].x + pts[i + 1].x) * 0.25
      pts[i].z = pts[i].z * 0.5 + (pts[i - 1].z + pts[i + 1].z) * 0.25
    }
  }
  for (const q of cap(from, -1)) put(...q)
  return closeRing(pts)
}

/** Outline of one leg of an arch for the light raster. */
export const legRing = (f, from, to, d) => [[from, -d], [to, -d], [to, d], [from, d]].map(([x, z]) => ({ x: f.x + f.rx * x + f.fx * z, z: f.z + f.rz * x + f.fz * z }))

/**
 * Best place for a bridge between two gorge walls: short, high and with rock on both sides.
 * edges: per side a list of { s, lat } = distance of the cliff at the level of the rails.
 */
export function bridgeSite(path, gorge, edges, wrap) {
  let best = null
  for (let s = gorge.from + 70; s < gorge.to - 70; s += 5) {
    const near = edges.map(list => {
      let sum = 0
      let n = 0
      let lo = Infinity
      let hi = -Infinity
      for (const e of list) {
        if (Math.abs(e.s - s) > 3.4) continue
        sum += e.lat
        n++
        lo = Math.min(lo, e.lat)
        hi = Math.max(hi, e.lat)
      }
      return n > 2 ? { lat: sum / n, lo, hi } : null
    })
    if (near.some(e => !e || e.lat > path.half + 32)) continue
    const score = -(near[0].lat + near[1].lat) * 0.03 - (near[0].hi - near[0].lo + near[1].hi - near[1].lo) * 0.12 - Math.abs(path.bend(wrap(s), 40)) * 30
    if (!best || score > best.score) best = { score, s, left: near[0].hi + 0.8, right: near[1].hi + 0.8 }
  }
  return best
}
