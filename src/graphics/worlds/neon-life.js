// Life on the pavements of the city: spectators behind the barrier, passers-by in front of the
// shops and cars parked in the side streets. Instanced and lit by the lamps around them.
import { clamp, makeRng } from '../core/math.js'
import { createCrowd, createParked, People, POSE, SHIRTS } from './motorsport-crowd.js'

/** Share of pavement places in use: along the barrier, in front of the houses. */
const BUSY = { neon: [0.36, 0.5], harbour: [0.16, 0.24], finance: [0.08, 0.16], works: [0.02, 0.05], home: [0.16, 0.26] }
const PAINTS = [[0.02, 0.021, 0.024], [0.5, 0.5, 0.49], [0.2, 0.21, 0.22], [0.012, 0.03, 0.11], [0.3, 0.012, 0.016], [0.36, 0.37, 0.38], [0.02, 0.07, 0.06], [0.06, 0.05, 0.045]]
const CAB = [0.62, 0.34, 0.01]

/** Coordinates of a side street: e metres behind the road edge, b across it. */
export function sideStreet(path, { s, side }) {
  const { x, z, rx, rz } = path.at(s, {})
  const [dx, dz] = [rx * side, rz * side]
  return { dx, dz, at: (e, b) => [x + dx * (path.half + e) - dz * b, z + dz * (path.half + e) + dx * b] }
}

/** p: plan of the town, shop: distance of the shop fronts from the road, floor(x, z): height of the side streets. */
export function createLife(ctx, path, p, { shop, floor, wet = 0 }) {
  const { half, length } = path
  const share = clamp(0.3 + ctx.quality.tier.trees * 0.62, 0.45, 1)
  const rand = makeRng('life' + Math.round(length))
  const q = {}
  const pick = list => list[Math.floor(rand() * list.length) % list.length]

  // --- people
  const people = new People()
  const busy = s => 0.5 + 0.5 * Math.sin(s * 0.071 + 1) * Math.sin(s * 0.019 + 2.2)
  const stand = (s, lat, watching) => {
    path.at(s, q)
    const umbrella = wet > 0.3 && rand() < 0.62
    const r = rand()
    const pose = umbrella ? POSE.umbrella : watching ? (r < 0.4 ? POSE.stand : r < 0.7 ? POSE.photo : r < 0.92 ? POSE.cheer : POSE.clap) : POSE.stand
    people.add(q.x + q.rx * lat, q.y + 0.16, q.z + q.rz * lat, umbrella ? 2.35 : 1.6 + rand() * 0.26, pose, rand(), pick(SHIRTS), 0, 0.75)
  }
  for (const side of [-1, 1]) {
    for (let s = 3; s < length - 3; s += 1.1) {
      if (p.under && s > p.under.from - 6 && s < p.under.to + 6) continue
      const [front, back] = BUSY[p.quarter(s)] || BUSY.home
      const quay = p.open(s, side)
      const start = Math.exp(-((p.early(s) / 60) ** 2))
      const k = share * (0.35 + 1.3 * busy(s + side * 90))
      if (rand() < (front + 0.5 * start) * k) stand(s + rand(), side * (half + 1.15 + rand() * 0.5), true)
      if (rand() < back * k * (quay ? 0.4 : 1)) stand(s + rand(), side * (half + (quay ? 1.3 + rand() * 1.2 : shop - 1.5 + rand() * 0.9)), false)
    }
  }
  createCrowd(ctx, people, { lit: true, wet })

  // --- parked cars, nose to tail along both walls of a side street
  const cars = []
  for (const t of p.streets) {
    if (p.open(t.s, t.side)) continue
    const { dx, dz, at } = sideStreet(path, t)
    for (const wall of [-1, 1]) {
      for (let e = 14 + rand() * 1.5; e < 40; e += 5.4 + rand() * 1.4) {
        const [x, z] = at(e, wall * 4.7)
        const shape = [at(e - 2.4, wall * 4.7 - 1), at(e + 2.4, wall * 4.7 - 1), at(e + 2.4, wall * 4.7 + 1), at(e - 2.4, wall * 4.7 + 1)]
        if (p.solid.hits(shape, 0.2) || p.dist(x, z) < half + 12 || p.V(x, z) > p.shore - 4) break
        if (rand() > 0.72 * share) continue
        const nose = rand() < 0.85 ? wall : -wall
        cars.push({ x, y: floor(x, z), z, turn: Math.atan2(-dx * nose, -dz * nose) + (rand() - 0.5) * 0.04, color: rand() < 0.2 ? CAB : pick(PAINTS), tall: rand() < 0.35, sun: 0, sky: 0.45 })
      }
    }
  }
  createParked(ctx, cars, { lit: true })
  return { people: people.count, cars: cars.length }
}
