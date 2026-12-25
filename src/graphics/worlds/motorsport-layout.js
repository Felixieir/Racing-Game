// Decides where buildings, stands, car parks, spectators' banks and masts stand. Pure geometry
// on the plan of the course: the landscape is shaped around the result afterwards. Everything
// is tested against the course and against each other, so any track gets a sensible venue.
import { clamp, lerp, makeRng, mod, smooth } from '../core/math.js'

/** Cross section of a grass bank for spectators, distances from the barrier. */
export const BANK = { toe: 2.6, crest: 15.5, back: 18.5, end: 28, h: 4.9 }
export const PIT = { lane: 14.4, bay: 6.6, depth: 9.6 }

/** Height of the bank at a distance d behind the barrier, 0..1. */
export const bankAt = d => (d < BANK.toe || d > BANK.end ? 0 : d < BANK.crest ? (d - BANK.toe) / (BANK.crest - BANK.toe) : d < BANK.back ? 1 : smooth(BANK.end, BANK.back, d))

export function layout(P) {
  const { stage, kind, pit } = P
  const { half, closed, length } = stage
  const strip = kind === 'strip'
  const p = {}
  const pr = {}
  const rand = makeRng('motorsport:layout')
  const sites = []
  const rects = []
  const wrap = s => (closed ? mod(s, length) : clamp(s, 0, length))

  /** Point beside the course. */
  const spot = (s, lat, along = 0) => {
    stage.at(wrap(s), p)
    return { x: p.x + p.rx * lat + p.fx * along, z: p.z + p.rz * lat + p.fz * along, y: p.y, yaw: p.yaw, ux: p.fx, uz: p.fz }
  }
  /** Footprint with its front at distance e from the edge of the road. */
  const rect = (s, side, e, w, d, grow = 0.4) => {
    const c = spot(s, side * (half + e + d / 2))
    return { ...c, hw: w / 2 + grow, hd: d / 2 + grow, s, side }
  }
  const overlaps = (a, b) => {
    const dx = b.x - a.x
    const dz = b.z - a.z
    const r = Math.hypot(a.hw, a.hd) + Math.hypot(b.hw, b.hd)
    if (dx * dx + dz * dz > r * r) return false
    for (const [ux, uz] of [[a.ux, a.uz], [-a.uz, a.ux], [b.ux, b.uz], [-b.uz, b.ux]]) {
      const ext = q => Math.abs(q.ux * ux + q.uz * uz) * q.hw + Math.abs(q.ux * uz - q.uz * ux) * q.hd
      if (Math.abs(dx * ux + dz * uz) > ext(a) + ext(b)) return false
    }
    return true
  }
  /** True when the footprint stays behind the barriers of every part of the course. */
  const offRoad = (r, gap) => {
    const nu = Math.max(1, Math.ceil(r.hw / 4))
    const nv = Math.max(1, Math.ceil(r.hd / 4))
    for (let i = -nu; i <= nu; i++) {
      for (let j = -nv; j <= nv; j++) {
        if (Math.abs(i) !== nu && Math.abs(j) !== nv) continue
        const u = (i / nu) * r.hw
        const v = (j / nv) * r.hd
        stage.project(r.x + r.ux * u - r.uz * v, r.z + r.uz * u + r.ux * v, pr)
        if (pr.distance < half + P.wall(pr.s, pr.lateral >= 0 ? 1 : -1) + gap) return false
      }
    }
    return true
  }
  const fits = (r, gap = 1) => offRoad(r, gap) && rects.every(q => !overlaps(q, r))
  const put = (type, s, side, e, w, d, o = {}) => {
    const r = rect(s, side, e, w, d, o.grow)
    if (!fits(r, o.gap)) return null
    rects.push(r)
    const site = { type, s, side, e, w, d, rect: r, ...o }
    sites.push(site)
    return site
  }
  /** Smallest distance at which a straight front of width w clears the barrier, also in bends. */
  const front = (s, side, w, gap = 3) => {
    let e = 0
    for (const d of [-0.5, -0.25, 0, 0.25, 0.5]) e = Math.max(e, P.wall(wrap(s + d * w), side))
    e += gap
    for (let k = 0; k < 10; k++) {
      let short = 0
      for (const d of [-0.5, -0.25, 0, 0.25, 0.5]) {
        const q = spot(s, side * (half + e), d * w)
        stage.project(q.x, q.z, pr)
        short = Math.max(short, P.wall(pr.s, side) + half + gap - 0.4 - pr.distance)
      }
      if (short < 0.05) break
      e += short
    }
    return e
  }
  /** Stand with as many rows as there is room for. */
  const stand = (s, side, w, rows, o = {}) => {
    const e = front(s, side, w, o.gap ?? 3)
    for (let r = rows; r >= Math.min(rows, 8); r -= 2) {
      const site = put('stand', s, side, e, w, r * 0.84 + (o.roof ? 2 : 0.6), { rows: r, ...o, gap: 1 })
      if (site) return site
    }
    return null
  }
  /** Level ground: { x, z, ux, uz, hw, hd, y, soft }. */
  const pads = []
  const level = (site, soft = 26, dip = 0) => {
    pads.push({ ...site.rect, soft, dip })
    return site
  }

  // --- start, pits and main stand ----------------------------------------------------------------
  const a = P.start.from + 6
  const b = P.start.to - 6
  let pits = null
  const o = { sites, rects, pads, pits: null, main: [], portal: [], bridges: [], arch: null, tower: null }
  if (!strip) {
    const lo = closed ? Math.max(a, -128) : Math.max(a, 4)
    const hi = Math.min(b, closed ? 128 : 190)
    const wall = Math.max(P.wall(wrap(lo + 20), pit), P.wall(wrap((lo + hi) / 2), pit), P.wall(wrap(hi - 20), pit))
    for (let n = Math.floor((hi - lo) / PIT.bay); n >= 6 && !pits; n -= 2) {
      const mid = lo + (n * PIT.bay) / 2
      pits = put('pits', mid, pit, wall + PIT.lane, n * PIT.bay, PIT.depth, { n, from: lo, to: lo + n * PIT.bay, wall })
    }
    if (pits) {
      o.pits = pits
      o.tower = put('tower', pits.to + 8.5, pit, pits.e, 13, 13, { grow: 0.2 }) || put('tower', pits.from - 8.5, pit, pits.e, 13, 13, { grow: 0.2 })
      for (const d of [54, 40, 28]) {
        const yard = put('paddock', (pits.from + pits.to) / 2, pit, pits.e + PIT.depth + 2, Math.min(200, pits.to - pits.from + 14), d, { gap: 4 })
        if (!yard) continue
        level(yard, 24, 0.5)
        break
      }
    }
    // main stand opposite, its middle a little behind the line so that it fills the first view
    const far = -pit
    const w = 24
    const m0 = closed ? Math.max(a, -72) : a + 6
    const m1 = Math.min(b - 10, m0 + 8 * (w + 0.4))
    for (let s = m0 + w / 2, i = 0; s + w / 2 <= m1; s += w + 0.4, i++) {
      const site = stand(s, far, w, 24, { roof: 5.2, main: true, index: i, grow: -0.7 })
      if (site) o.main.push(site)
    }
    const last = o.main[o.main.length - 1]
    if (last) {
      put('screen', last.s + 24, far, front(last.s + 24, far, 14, 4), 15, 6, { w2: 14.4, h2: 8.1, lift: 4.4, show: 1 })
      const depth = last.d + 3
      const mid = (o.main[0].s + last.s) / 2
      const fair = put('fair', mid, far, last.e + depth, Math.min(150, (o.main.length + 1) * w), 44, { gap: 4 }) || put('fair', mid, far, last.e + depth, 70, 26, { gap: 4 })
      if (fair) {
        level(fair, 26)
        const lot = put('cars', mid + 10, far, fair.e + fair.d + 4, 96, 50, { gap: 4 })
        if (lot) level(lot, 30)
      }
      for (const [ds, e] of [[74, 34], [90, 52], [60, 70], [-80, 60], [120, 40]]) {
        const wheel = put('wheel', last.s + ds, far, e, 46, 16, { gap: 4 })
        if (!wheel) continue
        level(wheel, 24)
        break
      }
    }
    // footbridge at the end of the straight
    if (b - 34 > 120) o.bridges.push({ s: b - 34, kind: 'foot' })
  } else {
    // drag strip: stands on both sides from the staging area to the finish
    const { line } = P.stage
    const w = 24
    for (const side of [-1, 1]) {
      const until = P.lead + P.course * 0.86
      let i = 0
      for (let s = line + 6 + (side > 0 ? 24 : 0); s + w / 2 < until; s += w + 1.6, i++) stand(s + w / 2, side, w, side > 0 ? 14 : 18, { roof: i < 4 ? 4.6 : 0, index: i, tone: side > 0 ? 0 : 1, gap: 4.4, grow: 0.1 })
      put('screen', P.end + 46, side, 5, 13, 6, { w2: 12.8, h2: 7.2, lift: 3, show: side > 0 ? 1 : 2 })
    }
    o.tower = put('tower', line + 13, 1, 11, 13, 13, { grow: 0.2, floors: 4 })
    for (const [side, s0] of [[1, 6], [-1, 6]]) {
      const yard = put('paddock', s0 + 22, side, 7, 60, 34, { gap: 2, drag: true })
      if (yard) level(yard, 20, 0.5)
    }
    const wheel = put('wheel', P.end + 130, -1, 46, 46, 16)
    if (wheel) level(wheel, 24)
  }

  // --- arena ---------------------------------------------------------------------------------------
  if (P.arena) {
    const w = 17
    for (const side of [1, -1]) {
      // the screens take their places first
      for (const ds of [0, 40, -40, 80, -80]) {
        const s = P.arena.at + ds
        if (put('screen', s, side, front(s, side, 14, 3.4), 16, 6, { w2: 14.4, h2: 8.1, lift: 5, show: side > 0 ? 0 : 1 })) break
      }
      let i = 0
      for (let s = P.arena.from + 6; s < P.arena.to - 6; s += w + 1.4, i++) {
        const big = side > 0 ? i % 7 < 3 : i % 7 > 2 && i % 7 < 6
        stand(s, side, w, big ? 20 : 14, { roof: big ? 4.6 : 0, index: i, arena: true, tone: i % 3, grow: 0.1 })
      }
    }
  }

  // --- bends ----------------------------------------------------------------------------------------
  const signs = []
  const wantBank = [new Float32Array(P.n + 1), new Float32Array(P.n + 1)]
  const want = (from, to, side) => {
    for (let s = from; s <= to; s += P.ds) if (closed || (s > 0 && s < length)) wantBank[side > 0 ? 1 : 0][Math.min(P.n, Math.round(wrap(s) / P.ds))] = 1
  }
  P.corners.forEach((c, i) => {
    const side = c.out
    const calm = P.mood(c.apex) !== 'arena' && P.mood(c.apex) !== 'start'
    if (calm && i % 2 === 0) {
      const at = c.from + 8
      for (let k = 0; k < 3; k++) stand(at + (k - 1) * 17.4, side, 16, 11, { index: k, tone: (i >> 1) % 3, corner: true, grow: 0.1 })
    }
    // people stand where cars brake, the rest of a wooded part belongs to the trees
    if (calm && (c.drop > 11 || i % 3 === 0)) want(c.from - 44, c.from + Math.min(70, (c.to - c.from) * 0.7), side)
    if (c.drop > 11) {
      for (const [d, name] of [[50, 'b50'], [100, 'b100'], [150, 'b150']]) {
        const s = c.from - d
        if (!closed && s < 20) continue
        signs.push({ s: wrap(s), side, name, w: 0.95, h: 1.27, e: Math.min(P.wall(wrap(s), side) - 0.55, 3.2), lift: 0.55 })
      }
    }
    signs.push({ s: wrap(c.apex), side, name: 't' + (i + 1), w: 1.3, h: 1.3, e: P.wall(wrap(c.apex), side) + 1.5, lift: 1.7 })
    put('post', c.from - 14, side, P.wall(wrap(c.from - 14), side) + 1.5, 4.4, 2.6, { grow: 0, gap: 0.8 })
    if (i % 2) put('camera', c.apex + 10, side, front(c.apex + 10, side, 3, 2.6), 3, 3, { h: 6.5 })
    else put('camera', c.to + 14, -side, front(c.to + 14, -side, 3, 2.6), 3, 3, { h: 5 })
  })
  if (P.fast) {
    want(P.fast.from, P.fast.from + P.fast.len, -pit)
    if (P.fast.len > 90) o.arch = P.fast.at + 10
  }

  // --- marshal posts, floodlights -----------------------------------------------------------------------
  if (!strip) for (let s = 90; s < length - 30; s += 150) put('post', s, (s / 150) & 1 ? 1 : -1, P.wall(s, (s / 150) & 1 ? 1 : -1) + 1.5, 4.4, 2.6, { grow: 0, gap: 0.8 })
  const masts = []
  // the light pattern of cars repeats every 32 m, in step with the lead of a drag strip
  const count = closed ? Math.round(length / 34) : Math.floor(length / 32)
  const period = closed ? length / count : 32
  for (let i = 0; i < count; i++) {
    const s = (i + 0.5) * period
    let side = i % 2 ? 1 : -1
    for (const sg of strip ? [-1, 1] : [side, -side]) {
      const e = P.wall(s, sg) + (strip ? 1.5 : 2)
      const r = rect(s, sg, e, 1, 1, 0.1)
      const hit = rects.find(q => overlaps(q, r))
      if (hit && !(sg === side && strip)) {
        if (!strip) continue
      }
      masts.push({ s, side: sg, e, free: !hit })
      if (!hit) rects.push(r)
      if (!strip) break
    }
  }

  // --- car parks behind everything else ------------------------------------------------------------------
  let parks = sites.filter(q => q.type === 'cars').length
  for (const e of [40, 52, 66, 84]) {
    for (let s = strip ? 60 : 160; s < length - 60 && parks < 3; s += 70) {
      for (const side of [-1, 1]) {
        const m = P.mood(s)
        if (parks > 2 || m === 'wood') continue
        const site = put('cars', s, side, e, 74, 34, { gap: 26 })
        if (!site) continue
        level(site, 30, 0)
        parks++
        s += 210
        break
      }
    }
  }

  // --- banks only where nothing else stands ---------------------------------------------------------------
  const bank = wantBank.map((list, k) => {
    const side = k ? 1 : -1
    const out = new Float32Array(P.n + 1)
    for (let i = 0; i <= P.n; i++) {
      const s = i * P.ds
      if (!list[i] || strip) continue
      const wall = P.wall(s, side)
      const bend = stage.bend(s, 26) * -side
      if (P.free(s, side) < wall + BANK.end + 3 || (bend > 0 && 1 / bend < half + wall + BANK.end + 14)) continue
      const r = rect(s, side, wall + 2, P.ds + 6, BANK.end - 3)
      if (rects.some(q => q.hw > 1 && overlaps(q, r))) continue
      out[i] = 1
    }
    // soft ends
    for (let r = 0; r < 2; r++) {
      const src = out.slice()
      for (let i = 0; i <= P.n; i++) {
        let sum = 0
        for (let q = -3; q <= 3; q++) sum += src[closed ? mod(i + q, P.n) : clamp(i + q, 0, P.n)]
        out[i] = Math.min(src[i] > 0 ? 1 : 0.6, sum / 7)
      }
    }
    return out
  })
  const pick = (list, s) => {
    const q = wrap(s) / P.ds
    const i = Math.min(P.n - 1, q | 0)
    return lerp(list[i], list[i + 1], q - i)
  }
  o.bank = (s, side) => pick(bank[side > 0 ? 1 : 0], s)
  /** Raised ground behind the barrier, e = distance from the edge of the road. */
  o.hill = (s, side, e) => {
    const k = o.bank(s, side)
    return k > 0.01 ? k * BANK.h * bankAt(e - P.wall(s, side)) : 0
  }
  /** Distance to the closest claimed footprint, only useful below 20 m. */
  o.gap = (x, z) => {
    let best = 40
    for (const q of rects) {
      const dx = x - q.x
      const dz = z - q.z
      if (Math.abs(dx) + Math.abs(dz) > (q.hw + q.hd) * 1.5 + 40) continue
      const u = Math.max(0, Math.abs(dx * q.ux + dz * q.uz) - q.hw)
      const v = Math.max(0, Math.abs(dz * q.ux - dx * q.uz) - q.hd)
      best = Math.min(best, Math.hypot(u, v))
    }
    return best
  }
  /** Pulls the landscape to the level of car parks and yards. */
  o.flatten = (x, z, y) => {
    for (const q of pads) {
      const dx = x - q.x
      const dz = z - q.z
      const u = Math.abs(dx * q.ux + dz * q.uz) - q.hw
      const v = Math.abs(dz * q.ux - dx * q.uz) - q.hd
      if (u > q.soft || v > q.soft) continue
      const d = Math.hypot(Math.max(0, u), Math.max(0, v))
      if (d < q.soft) y = lerp(q.y - 0.07 - (q.dip && Math.max(u, v) < -6 ? q.dip : 0), y, smooth(2, q.soft, d))
    }
    return y
  }
  return Object.assign(o, { signs, masts, period, rand, spot, front, wrap })
}
