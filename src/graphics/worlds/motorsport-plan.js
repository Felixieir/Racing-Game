// Reads a course like a circuit designer: where are the straights, bends and braking zones,
// how much run-off fits beside the road, where do barriers stand and which part of the
// venue gets which character. Works for any contract track.
import { createPath } from '../track/path.js'
import { clamp, lerp, mod, smooth } from '../core/math.js'

export const STEP = 4 // metres between the stations of the plan
export const LEAD = 64 // staging area in front of a drag strip
export const TAIL = 330 // braking zone behind it

/** 'circuit' closed course, 'strip' short straight one for drag races, 'sprint' any other. */
export function courseKind(path) {
  if (path.closed) return 'circuit'
  if (path.length > 1700 || path.ramps.length) return 'sprint'
  let bend = 0
  for (let s = 0; s < path.length; s += 10) bend = Math.max(bend, Math.abs(path.bend(s, 40)))
  return bend < 1 / 900 && path.box.y1 - path.box.y0 < path.length * 0.03 ? 'strip' : 'sprint'
}

/** Straight continuation of a path, positions keep counting beyond its last sample. */
export function extend(path, lead, tail) {
  const a = path.at(0, {})
  const b = path.at(path.length, {})
  const points = []
  for (let d = lead; d > 0; d -= 8) points.push({ x: a.x - a.fx * d, y: a.y, z: a.z - a.fz * d, s: lead - d, yaw: a.yaw })
  for (let i = 0; i < path.count; i++) points.push({ x: path.x[i], y: path.y[i], z: path.z[i], s: lead + path.s[i], yaw: path.yaw[i] })
  for (let d = 8; d <= tail; d += 8) points.push({ x: b.x + b.fx * d, y: b.y, z: b.z + b.fz * d, s: lead + path.length + d, yaw: b.yaw })
  const shift = o => ({ ...o, start: o.start + lead, end: o.end + lead })
  return createPath({ closed: false, length: points[points.length - 1].s, width: path.width, points, ramps: path.ramps.map(shift), obstacles: path.obstacles })
}

/** How far an open course can run on straight without meeting itself again. */
function runOut(path, most) {
  const b = path.at(path.length, {})
  const pr = {}
  let d = 16
  for (; d < most; d += 8) {
    path.project(b.x + b.fx * d, b.z + b.fz * d, pr)
    if (pr.distance < Math.min(d - 1, path.half * 2 + 34)) break
  }
  return Math.max(24, d - 16)
}

const plans = new WeakMap()
export function plan(path) {
  if (!plans.has(path)) plans.set(path, build(path))
  return plans.get(path)
}

function build(path) {
  const kind = courseKind(path)
  const strip = kind === 'strip'
  const lead = strip ? LEAD : 0
  /** The scenery is built around this course, it is longer than the drivable one for a strip. */
  const stage = strip ? extend(path, LEAD, TAIL) : path.closed ? path : extend(path, 0, runOut(path, 260))
  const { half, closed } = stage
  const n = Math.max(8, Math.round(stage.length / STEP))
  const ds = stage.length / n
  const at = i => (closed ? mod(i, n) : clamp(i, 0, n))
  const count = n + 1
  const p = {}
  const bend = new Float32Array(count)
  for (let i = 0; i < count; i++) bend[i] = strip ? 0 : stage.bend(i * ds, 26)

  // --- speed of a race car: finds braking zones and tells slow bends from fast ones --------
  const speed = new Float32Array(count)
  for (let i = 0; i < count; i++) speed[i] = Math.min(78, Math.sqrt(15 / Math.max(Math.abs(bend[i]), 1e-4)))
  for (let k = 0; k < (closed ? 2 : 1); k++) {
    for (let i = 1; i < count; i++) speed[i] = Math.min(speed[i], Math.sqrt(speed[at(i - 1)] ** 2 + 2 * 7.5 * ds))
    if (closed) speed[0] = Math.min(speed[0], speed[n])
    for (let i = count - 2; i >= 0; i--) speed[i] = Math.min(speed[i], Math.sqrt(speed[at(i + 1)] ** 2 + 2 * 15 * ds))
    if (closed) speed[n] = Math.min(speed[n], speed[0])
  }
  const brake = new Float32Array(count)
  for (let i = 0; i < count; i++) brake[i] = clamp((speed[i] - speed[at(i + 1)]) / (0.16 * ds), 0, 1)

  // --- bends ------------------------------------------------------------------------------
  const corners = []
  const turning = i => (Math.abs(bend[at(i)]) > 1 / 210 ? Math.sign(bend[at(i)]) : 0)
  let first = 0
  if (closed) while (first < n && turning(first)) first++
  for (let i = first; i < first + n; ) {
    const sg = turning(i)
    if (!sg) {
      i++
      continue
    }
    let j = i
    let apex = i
    while (j < first + n && turning(j) === sg) {
      if (Math.abs(bend[at(j)]) > Math.abs(bend[at(apex)])) apex = j
      j++
    }
    const arc = bend.reduce((sum, _, k) => sum + (k >= i && k < j ? Math.abs(bend[at(k)]) * ds : 0), 0) || (j - i) * ds * Math.abs(bend[at(apex)])
    if (arc > 0.22) {
      let top = 0
      for (let k = i - 40; k < i; k++) if (closed || k >= 0) top = Math.max(top, speed[at(k)])
      const v = speed[at(apex)]
      corners.push({ from: i * ds, to: j * ds, apex: apex * ds, radius: 1 / Math.abs(bend[at(apex)]), out: sg, drop: Math.max(0, top - v), speed: v, arc, index: corners.length })
    }
    i = j
  }

  // --- free space beside the course ----------------------------------------------------------
  const pr = {}
  const room = [new Float32Array(count), new Float32Array(count)]
  for (let i = 0; i < count; i++) {
    stage.at(i * ds, p)
    for (const side of [-1, 1]) {
      let e = 3
      for (; e < 64; e += 3) {
        const lat = side * (half + e)
        stage.project(p.x + p.rx * lat, p.z + p.rz * lat, pr)
        if (pr.distance < half + e - 1.5) break
      }
      room[side > 0 ? 1 : 0][i] = e - 3
    }
  }

  // --- zones beside the road, interpolated per station: kerb, asphalt, gravel, barrier -------
  const zone = () => ({ kerb: new Float32Array(count), tint: new Float32Array(count), hard: new Float32Array(count), g0: new Float32Array(count), g1: new Float32Array(count), wall: new Float32Array(count), paint: new Float32Array(count) })
  const zones = [zone(), zone()]
  const near = strip ? 1.15 : 4.2
  for (const z of zones) {
    z.wall.fill(near)
    z.hard.fill(strip ? 0.9 : 0.7)
  }
  const reach = (from, to, fn) => {
    for (let i = Math.floor(from / ds); i <= Math.ceil(to / ds); i++) if (closed || (i >= 0 && i <= n)) fn(at(i), i * ds)
  }
  for (const c of corners) {
    const outer = zones[c.out > 0 ? 1 : 0]
    const inner = zones[c.out > 0 ? 0 : 1]
    c.style = ['gravel', 'paint', 'mixed'][c.index % 3]
    c.width = clamp(7 + c.drop * 0.42 + c.speed * 0.16 + (c.arc > 1.2 ? 4 : 0), 9, 30)
    // the inside and the exit of a bend carry the kerbs
    reach(c.from - 6, c.to + 6, (i, s) => {
      const k = smooth(c.from - 6, c.from + 6, s) * smooth(c.to + 6, c.to - 6, s)
      inner.kerb[i] = Math.max(inner.kerb[i], 1.5 * k)
      inner.wall[i] = Math.max(inner.wall[i], lerp(near, 7, k))
      inner.hard[i] = Math.max(inner.hard[i], lerp(0.7, 3.6, k))
    })
    reach(c.apex - 4, c.to + 34, (i, s) => {
      const k = smooth(c.apex - 4, c.apex + 10, s) * smooth(c.to + 34, c.to + 18, s)
      if (1.5 * k > outer.kerb[i]) {
        outer.kerb[i] = 1.5 * k
        outer.tint[i] = 1
      }
    })
    const lead_ = clamp(c.drop * 1.3, 18, 60)
    reach(c.from - lead_, c.to + 40, (i, s) => {
      const k = smooth(c.from - lead_, c.from + 8, s) * smooth(c.to + 40, c.to - 4, s)
      const w = lerp(near, c.width, k)
      if (w <= outer.wall[i]) return
      outer.wall[i] = w
      outer.hard[i] = Math.max(outer.hard[i], c.style === 'gravel' ? lerp(0.7, 3.2, k) : c.style === 'paint' ? Math.max(0.7, w - 2.6) : lerp(0.7, Math.min(7.5, w * 0.42), k))
      outer.paint[i] = Math.max(outer.paint[i], c.style === 'gravel' ? 0 : k)
    })
  }
  for (const side of [-1, 1]) {
    const q = side > 0 ? 1 : 0
    const z = zones[q]
    const free = i => Math.max(2.2, Math.min(room[q][i] - 1.5, bend[i] * side < 0 ? 1 / Math.max(-bend[i] * side, 1e-4) - half - 5 : 99))
    for (let i = 0; i < count; i++) z.wall[i] = Math.min(z.wall[i], free(i))
    // barriers never turn sharply against the direction of travel
    for (let k = 0; k < (closed ? 2 : 1); k++) {
      for (let i = 1; i < count; i++) z.wall[i] = Math.min(z.wall[i], z.wall[i - 1] + 0.42 * ds)
      if (closed) z.wall[0] = Math.min(z.wall[0], z.wall[n])
      for (let i = count - 2; i >= 0; i--) z.wall[i] = Math.min(z.wall[i], z.wall[i + 1] + 0.34 * ds)
      if (closed) z.wall[n] = Math.min(z.wall[n], z.wall[0])
    }
    for (const list of [z.wall, z.hard, z.kerb]) blur(list, closed, 2)
    for (let i = 0; i < count; i++) {
      z.wall[i] = Math.min(z.wall[i], free(i))
      z.hard[i] = Math.min(z.hard[i], z.wall[i] - 0.3)
      z.g0[i] = z.hard[i] + 0.6
      z.g1[i] = z.wall[i] - 2
      if (z.g1[i] - z.g0[i] < 4 || z.hard[i] < 1.4) z.g1[i] = z.g0[i] - 1
    }
    blur(z.g1, closed, 1)
  }
  const pick = (list, s) => {
    const q = (closed ? mod(s, stage.length) : clamp(s, 0, stage.length)) / ds
    const i = Math.min(n - 1, q | 0)
    return list[i] + (list[i + 1] - list[i]) * (q - i)
  }
  const side = sg => zones[sg > 0 ? 1 : 0]
  const o = {
    kind,
    stage,
    lead,
    /** Length and last station of the drivable course. */
    course: path.length,
    end: lead + path.length,
    n,
    ds,
    corners,
    zones,
    at,
    room,
    speed,
    brake,
    /** Distance of the barrier from the edge of the road. */
    wall: (s, sg) => pick(side(sg).wall, s),
    hard: (s, sg) => pick(side(sg).hard, s),
    gravel: (s, sg) => Math.max(0, pick(side(sg).g1, s) - pick(side(sg).g0, s)),
    free: (s, sg) => pick(room[sg > 0 ? 1 : 0], s),
    slow: s => pick(brake, s)
  }
  return Object.assign(o, character(o))
}

function blur(list, closed, r) {
  const n = list.length - 1
  const src = list.slice()
  for (let i = 0; i <= n; i++) {
    let sum = 0
    for (let k = -r; k <= r; k++) sum += src[closed ? mod(i + k, n) : clamp(i + k, 0, n)]
    list[i] = sum / (r * 2 + 1)
  }
}

/**
 * Divides the course into parts with their own look. mood(s) returns
 * 'start' | 'arena' | 'wood' | 'open' | 'finish'.
 */
function character({ kind, stage, corners, room, n, ds, end }) {
  const { length, closed, half } = stage
  const straight = s => Math.abs(stage.bend(s, 40)) < 1 / 420
  let a = 0
  let b = 0
  const most = closed ? Math.min(330, length * 0.16) : Math.min(260, length * 0.3)
  while (b < most && straight(b + 8)) b += 8
  if (closed) while (a > -most && straight(a - 8)) a -= 8
  const start = { from: a, to: Math.max(b, 60) }
  const inStart = s => {
    const q = closed ? mod(s + length / 2, length) - length / 2 : s
    return q > start.from - 10 && q < start.to + 10
  }
  // the pits lie inside of a loop when there is room, otherwise on the side with more space
  const space = sg => {
    let least = 99
    for (let s = start.from + 20; s < start.to - 20; s += 8) least = Math.min(least, room[sg > 0 ? 1 : 0][Math.round((closed ? mod(s, length) : s) / ds)])
    return least
  }
  const prefer = stage.inner || 1
  const pit = space(prefer) > 40 || space(prefer) >= space(-prefer) ? prefer : -prefer

  // the arena surrounds the slowest group of bends away from the start
  let arena = null
  if (kind !== 'strip') {
    for (let s = 0; s < length; s += 20) {
      let k = 0
      for (let d = -120; d <= 120; d += 20) if (closed || (s + d > 0 && s + d < length)) k += Math.min(Math.abs(stage.bend(s + d, 24)), 1 / 45) * 20
      let far = closed ? Math.abs(mod(s + length / 2, length) - length / 2) : s
      k *= smooth(260, 520, far)
      if (!closed) k *= smooth(end - 60, end - 200, s)
      if (!arena || k > arena.score) arena = { score: k, at: s }
    }
    if (arena.score < 0.8 || length < 900) arena = null
    else Object.assign(arena, { from: arena.at - 150, to: arena.at + 150 })
  }
  const near = (s, r) => {
    if (!r) return false
    const mid = (r.from + r.to) / 2
    let d = Math.abs(s - mid)
    if (closed) d = Math.min(d, length - d)
    return d < (r.to - r.from) / 2
  }
  // winding parts run through the woods, fast ones over open meadows
  const busy = new Float32Array(n + 1)
  for (let i = 0; i <= n; i++) {
    let k = 0
    for (let d = -100; d <= 100; d += 20) k += Math.abs(stage.bend(i * ds + d, 24)) * 20
    busy[i] = k
  }
  const sorted = [...busy].sort((x, y) => x - y)
  const middle = sorted[Math.floor(sorted.length * 0.42)]
  const mood = s => {
    if (kind === 'strip') return 'start'
    if (inStart(s)) return 'start'
    if (!closed && s > end - 170) return 'finish'
    if (near(s, arena)) return 'arena'
    const i = Math.round((closed ? mod(s, length) : clamp(s, 0, length)) / ds)
    return busy[Math.min(n, i)] > middle ? 'wood' : 'open'
  }
  // longest fast part for the sponsor bridge
  let fast = null
  for (let s = 0; s < length; s += 10) {
    if (mood(s) !== 'open') continue
    let k = 0
    while (k < 400 && mood(s + k) === 'open' && Math.abs(stage.bend(s + k, 30)) < 1 / 240 && (closed || s + k < length)) k += 10
    if (!fast || k > fast.len) fast = { from: s, len: k, at: s + k / 2 }
  }
  return { start, pit, arena, mood, fast: fast && fast.len > 60 ? fast : null, half, corners }
}
