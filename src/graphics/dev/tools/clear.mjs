// Drivability of the finished worlds, measured without a GPU:
//   node src/graphics/dev/tools/clear.mjs [--track=ridge,forest] [--weather=clear] [--room=3]
// Every triangle and every plant or person of a world is compared with the corridor the contract
// declares drivable. Reports how far the visible road leaves the height of the contract and what
// stands in the way below 3 m. Exit code 1 if a car would hit something it cannot see coming.
import * as THREE from 'three'
import { createView } from '../../core/view.js'
import { createPath } from '../../track/path.js'
import { TEST_TRACKS } from '../fixtures/tracks.js'
import { opt } from './args.mjs'

const ALL = ['ridge', 'coast', 'metro', 'dunes', 'forest', 'ridge-sprint', 'coast-sprint', 'metro-sprint', 'dunes-sprint', 'forest-sprint', 'dunes-jump', 'coast-drag', 'alpenpass', 'apex-ring', 'red-canyon']
const ROOM = +(opt.room || 3) // free height above the road
const STEP = 0.8 // distance of the samples on a triangle

/** Compares all geometry of a built world with the corridor of the track. */
export function inspect(track, { weather = 'clear', quality = 'high' } = {}) {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(60, 1.5, 0.1, 1800)
  const p0 = track.points[0]
  camera.position.set(p0.x, p0.y + 3, p0.z)
  const mode = track.ramps.length ? 'jump' : track.closed ? 'circuit' : track.length < 700 ? 'drag' : 'sprint'
  const state = {
    phase: 'countdown', time: 0, mode, playerId: 'player', camera, weather: { preset: weather, rain: 0, fog: 0.2 }, track, collisions: [],
    cars: [{ id: 'player', vehicleId: 'apex-01', position: { x: p0.x, y: p0.y, z: p0.z }, yaw: p0.yaw, pitch: 0, roll: 0, speed: 0, steer: 0, rpm: 900, gear: 1, brake: 0, drift: 0, damage: 0, nitro: 1, boosting: false, airborne: false, color: '#e52535', rims: 0, spoiler: 0 }]
  }
  const view = createView(THREE, scene, { quality })
  view.update(state, 0)
  view.finish()
  scene.updateMatrixWorld(true)
  const path = createPath(track)
  const half = path.half
  const [a, b] = path.closed ? [-1, path.length + 1] : [1, path.length - 1]

  // cells of 8 m that touch the corridor
  const cells = new Set()
  const key = (i, j) => i * 100003 + j
  const q = {}
  for (let s = 0; s < path.length; s += 4) {
    path.at(s, q)
    const r = Math.ceil((half + 5) / 8)
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) cells.add(key(Math.floor(q.x / 8) + i, Math.floor(q.z / 8) + j))
  }
  const near = (x, z) => cells.has(key(Math.floor(x / 8), Math.floor(z / 8)))
  const hit = {}
  const found = new Map()
  let road = 0
  let worst = 0
  let samples = 0
  const blocked = (x, z) => track.obstacles.some(o => Math.hypot(x - o.x, z - o.z) < o.radius + 0.6)
  const check = (name, x, y, z) => {
    if (!near(x, z)) return
    path.project(x, z, hit)
    if (Math.abs(hit.lateral) > half - 0.03 || hit.s < a || hit.s > b) return
    samples++
    const h = y - path.surface(x, z)
    if (name === 'road') {
      // ramps are walls at their launch edge, everything else has to follow the contract
      if (!path.ramps.some(r => Math.abs(hit.s - r.end) < 1) && Math.abs(h) < ROOM && Math.abs(h) > road) [road, worst] = [Math.abs(h), hit.s]
      return
    }
    if (h < 0.03 || h > ROOM || blocked(x, z)) return
    const e = found.get(name) ?? { n: 0, s: hit.s, lateral: hit.lateral, h, places: new Set() }
    e.n++
    e.places.add(Math.round(hit.s / 10) * 10)
    if (Math.abs(hit.lateral) < Math.abs(e.lateral)) Object.assign(e, { s: hit.s, lateral: hit.lateral, h })
    found.set(name, e)
  }
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  // the sky surrounds everything, mist and leaves are no obstacles
  const soft = new Set(['sky', 'mist', 'leaves', 'tufts', 'clouds'])
  const visit = o => {
    if (soft.has(o.name) || o === view.live.session.root) return
    if (o.isMesh && !o.layers.isEnabled(1)) {
      const g = o.geometry
      const name = o.name || o.parent?.name || 'unnamed'
      const base = g.attributes.iA
      if (base && g.instanceCount < 1e9) {
        for (let i = 0; i < g.instanceCount; i++) check(name, base.getX(i), base.getY(i) + 1, base.getZ(i))
      } else if (g.attributes.position?.itemSize === 3 && !(g.instanceCount < 1e9)) {
        const pos = g.attributes.position
        const n = g.index ? g.index.count : pos.count
        for (let i = 0; i + 2 < n; i += 3) {
          for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(pos, g.index ? g.index.getX(i + k) : i + k).applyMatrix4(o.matrixWorld)
          const [p, r, t] = v
          const long = Math.max(p.distanceTo(r), r.distanceTo(t), t.distanceTo(p))
          if (long > 400 || !(near(p.x, p.z) || near(r.x, r.z) || near(t.x, t.z) || long > 8)) continue
          const m = Math.min(24, Math.max(1, Math.ceil(long / STEP)))
          for (let x = 0; x <= m; x++) for (let y = 0; y <= m - x; y++) {
            const [ka, kb] = [x / m, y / m]
            const kc = 1 - ka - kb
            check(name, p.x * ka + r.x * kb + t.x * kc, p.y * ka + r.y * kb + t.y * kc, p.z * ka + r.z * kb + t.z * kc)
          }
        }
      }
    }
    for (const c of o.children) visit(c)
  }
  visit(scene)
  view.dispose()
  return { road, worst, samples, found }
}

if (process.argv[1]?.endsWith('clear.mjs')) {
  let bad = 0
  for (const id of opt.track ? opt.track.split(',') : ALL) {
    const t = performance.now()
    const { road, worst, samples, found } = inspect(TEST_TRACKS[id](), { weather: opt.weather || 'clear', quality: opt.quality || 'high' })
    const list = [...found].sort((x, y) => y[1].n - x[1].n)
    if (road > 0.1 || list.length) bad++
    console.log(id.padEnd(14), `road off by ${(road * 100).toFixed(1)} cm at s ${worst.toFixed(0)}, ${samples} samples, ${((performance.now() - t) / 1000).toFixed(1)} s`, list.length ? '' : 'clear')
    for (const [name, e] of list) console.log(`   ${name}: ${e.n} at s ${e.s.toFixed(1)}, lateral ${e.lateral.toFixed(2)}, height ${e.h.toFixed(2)}, near s ${[...e.places].sort((x, y) => x - y).slice(0, 14).join(' ')}`)
  }
  process.exitCode = bad ? 1 : 0
}
