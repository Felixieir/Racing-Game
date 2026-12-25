// People who watch a race on an open road: behind barriers on both sides of the start and the
// finish, in small groups at the tightest bends, their cars on the grass behind them.
import { clamp, lerp, makeRng, smooth } from '../core/math.js'
import { box, extrude, M, tube } from '../core/geo.js'
import { SURF } from './kit.js'
import { createCrowd, createParked, People, POSE, SHIRTS } from './motorsport-crowd.js'

const FRONT = 4.3 // metres between road edge and barrier
const CLOTH = [[0.5, 0.02, 0.02], [0.55, 0.55, 0.53], [0.02, 0.022, 0.026]]
const PAINTS = [[0.03, 0.03, 0.032], [0.5, 0.5, 0.49], [0.2, 0.21, 0.22], [0.02, 0.05, 0.16], [0.32, 0.014, 0.018], [0.38, 0.39, 0.4], [0.03, 0.09, 0.06], [0.42, 0.2, 0.02]]
const STEEL = { color: [0.5, 0.51, 0.52], rough: 0.4, metal: 0.8 }

/**
 * Decides where people stand and cars park. Call it before the plants: they keep off `spots`.
 * water: level of lakes and the sea, free(x, z, r): false where something else stands,
 * bends: number of groups along the course, room: how far plants keep off, 1 = all of the zone.
 */
export function planSpectators(path, land, { water = -1e5, free = () => true, bends = 5, room = 1 } = {}) {
  const { half, length, closed } = path
  const rand = makeRng('spectators' + Math.round(length))
  const q = {}
  const f = {}
  const wrap = s => (closed ? ((s % length) + length) % length : clamp(s, path.from ?? 0, path.to ?? length))
  const blocked = (s, side) => land.covered(s, 1) > 0.05 || (land.spanned?.(s) ?? 0) > 0.2 || (land.options.walls && Math.abs(land.stepAt(s, side)) > 0.3)
  /** Ground for somebody e metres beside the road or null. */
  const place = (s, side, e, steep = 0.62, low = -1.5, high = 5) => {
    const at = wrap(s)
    path.at(at, q)
    const x = q.x + q.rx * side * (half + e)
    const z = q.z + q.rz * side * (half + e)
    land.probe(x, z, f)
    if (f.d < half + e - 1.2) return null
    const y = land.height(x, z)
    if (y - q.y < low || y - q.y > high || y < water + 0.6) return null
    const gx = land.height(x + 0.8, z) - land.height(x - 0.8, z)
    const gz = land.height(x, z + 0.8) - land.height(x, z - 0.8)
    return Math.hypot(gx, gz) / 1.6 > steep ? null : { x, y, z, yaw: q.yaw }
  }
  const plan = { people: [], rails: [], cars: [], spots: [] }
  const keep = (p, r) => plan.spots.push({ x: p.x, z: p.z, r: r * room })

  const zone = (from, to, light) => {
    for (const side of [-1, 1]) {
      for (let s = from; s < to; s += 2.2) {
        if (blocked(wrap(s), side)) continue
        const p = place(s, side, FRONT, 0.45)
        if (!p || !free(p.x, p.z, 1.2)) continue
        const n = place(s + 2.2, side, FRONT, 0.45)
        if (n) plan.rails.push({ a: p, b: n, side, k: Math.floor((s - from) / 2.2) })
        keep(p, 3.4)
        for (let row = 0; row < 4; row++) {
          for (let i = 0; i < 4; i++) {
            if (rand() > [0.86, 0.7, 0.46, 0.24][row]) continue
            const c = place(s + (i + rand() * 0.7) * 0.55, side, FRONT + 0.6 + row * 0.85 + rand() * 0.4)
            if (c && free(c.x, c.z, 0.4)) plan.people.push({ ...c, light, watching: row < 2 })
          }
        }
        if (Math.floor((s - from) / 2.2) % 3 === 0) {
          const far = place(s, side, FRONT + 4)
          if (far) keep(far, 3.6)
        }
      }
      // a row of cars, noses towards the road
      for (let s = from + 4; s < to - 2; s += 3.2) {
        const c = !blocked(wrap(s), side) && place(s, side, FRONT + 9.4 + rand() * 0.6, 0.17, -1.6, 2.6)
        if (!c || rand() > 0.62 || !free(c.x, c.z, 2.8)) continue
        plan.cars.push({ ...c, turn: c.yaw + (side * Math.PI) / 2 + (rand() - 0.5) * 0.16 + (rand() < 0.2 ? Math.PI : 0), light })
        keep(c, 4)
      }
    }
  }
  zone(path.line - 34, path.line + 16, 1)
  if (!closed) zone(path.finish - 20, path.finish + 26, 1)

  // the tightest bends, first choice is the outside behind the chevron boards
  const list = []
  for (let s = 60; s < length - 60; s += 8) list.push([Math.abs(path.bend(s, 26)), s])
  list.sort((a, b) => b[0] - a[0])
  const used = [path.line, closed ? path.line + length : path.finish]
  for (const [k, s] of list) {
    if (k < 1 / 150 || used.length >= bends + 2) break
    if (used.some(u => Math.abs(u - s) < 110)) continue
    const outside = path.bend(s, 26) > 0 ? 1 : -1
    let best = null
    for (const side of [outside, -outside]) {
      for (const d of [0, 12, -12]) {
        if (blocked(wrap(s + d), side)) continue
        const crowd = []
        for (let i = 0; i < 26; i++) {
          const c = place(s + d + (rand() + rand() - 1) * 8, side, 5.4 + rand() ** 1.6 * 4.2)
          if (c && free(c.x, c.z, 0.5)) crowd.push(c)
        }
        if (crowd.length > 11 && crowd.length > (best?.crowd.length ?? 0) + 4) best = { crowd, side, s: s + d }
      }
    }
    if (!best) continue
    used.push(s)
    for (const c of best.crowd) {
      plan.people.push({ ...c, light: 0.25, watching: true })
      keep(c, 1.6)
    }
    for (const d of [-3.4, 0.4]) {
      const c = place(best.s + d, best.side, 13.5 + rand(), 0.2, -1.8, 3.4)
      if (!c || !free(c.x, c.z, 2.8)) continue
      plan.cars.push({ ...c, turn: c.yaw + (best.side * Math.PI) / 2 + (rand() - 0.5) * 0.5, light: 0.1 })
      keep(c, 4)
    }
  }
  return plan
}

/** Builds what the plan holds. kit has to be open for barriers. */
export function createSpectators(ctx, plan, { land, kit, lighting }) {
  const rand = makeRng('watching' + plan.people.length)
  const share = clamp(0.3 + ctx.quality.tier.trees * 0.62, 0.45, 1)
  const wet = lighting.rain ?? 0
  const night = smooth(0.05, 0.6, lighting.headlights)
  const v = [1, 1]
  const people = new People()
  for (const p of plan.people) {
    if (rand() > share) continue
    land.light(p.x, p.z, v)
    const umbrella = wet > 0.3 && rand() < 0.5
    const r = rand()
    const pose = umbrella ? POSE.umbrella : !p.watching ? POSE.stand : r < 0.4 ? POSE.stand : r < 0.62 ? POSE.photo : r < 0.84 ? POSE.cheer : r < 0.93 ? POSE.clap : POSE.scarf
    people.add(p.x, p.y - 0.02, p.z, umbrella ? 2.35 : lerp(1.6, 1.86, rand()), pose, rand(), SHIRTS[Math.floor(rand() * SHIRTS.length)], v[0], v[1], 0.16 * night * p.light)
  }
  createCrowd(ctx, people, { wet })

  for (const { a, b, side, k } of plan.rails) {
    const dx = b.x - a.x
    const dz = b.z - a.z
    const w = Math.hypot(dx, dz)
    const m = M.mul(M.t((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), M.mul(M.ry(Math.atan2(-dz, dx)), M.rz(Math.atan2(b.y - a.y, w))))
    const l = w / 2 - 0.05
    kit.add(tube([[-l, 0, 0], [-l, 1.08, 0], [l, 1.08, 0], [l, 0, 0]], 0.022, 5), STEEL, m)
    kit.add(extrude([[-l + 0.05, 0.2], [l - 0.05, 0.2], [l - 0.05, 0.98], [-l + 0.05, 0.98]], 0.012), { color: CLOTH[Math.floor(k / 2) % 3], rough: 0.85, surf: SURF.fabric }, M.mul(m, M.t(0, 0, side * 0.01)))
    for (const x of [-l, l]) kit.add(box(0.05, 0.03, 0.62, 0, 1), STEEL, M.mul(m, M.t(x, 0.02, 0)))
  }

  createParked(
    ctx,
    plan.cars.map(c => {
      land.light(c.x, c.z, v)
      return { x: c.x, y: c.y, z: c.z, turn: c.turn, color: PAINTS[Math.floor(rand() * PAINTS.length)], tall: rand() < 0.4, sun: v[0], sky: v[1] }
    })
  )
  return { people: people.count, cars: plan.cars.length }
}
