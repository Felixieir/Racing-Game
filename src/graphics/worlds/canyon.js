// RED CANYON: desert highway through red sandstone country. Wide sand plains with mesas on the
// horizon alternate with cuttings, cliffs and a deep gorge. canyon-plan.js decides what stands
// where, canyon-rock.js builds the rock, canyon-props.js everything man-made.
import { M } from '../core/geo.js'
import { createLamps } from '../core/lamps.js'
import { clamp, lerp, makeRng, smooth } from '../core/math.js'
import { tiled } from '../core/texgen.js'
import { createHalos } from '../fx/glows.js'
import { createRoad } from '../track/road.js'
import { startLights } from './alpine.js'
import { createDust, ROAD_SAND } from './canyon-dust.js'
import { createTumbleweeds, plantDesert } from './canyon-flora.js'
import { bridgeSite, desert, legRing, plan, SUN_CLEAR, wallRing } from './canyon-plan.js'
import { billboard, FACES, fence, pumpJack, station, stationLamps, telegraph, trussBridge, windPump } from './canyon-props.js'
import { createRock, createSolids, createStone, fragment, outline, RIMS, settle, SPOTS, spotSetup } from './canyon-rock.js'
import { createKit, GLOW } from './kit.js'
import { createLand, meshLand } from './land.js'
import { createSpectators, planSpectators } from './spectators.js'
import { createProps } from './props.js'
import { boulder, createRocks } from './rocks.js'
import { signSheet } from './signs.js'
import { createVerge } from './verge.js'

const FROM_SHEET = ['apex', 'start', 'go', 'finish', 'stripes', 'volta', 'krato', 'helio', 'nordlys', 'meridian', 'arcus', 'bendLeft', 'bendRight', 'serpentine', 'rocks', 'limit80', 'noPassing', 'km1', 'km2', 'km3', 'km4']
const SPONSORS = ['volta', 'krato', 'helio', 'apex', 'meridian', 'nordlys', 'arcus']

export const canyon = {
  id: 'canyon',
  apron: [56, 200],
  lighting: {
    base: { altitude: 1400, groundAlbedo: [0.4, 0.2, 0.115], roadAlbedo: [0.16, 0.148, 0.136], cloudCover: 0.26, cirrus: 0.4 },
    clear: { sunElevation: 42, sunAzimuth: SUN_CLEAR, exposure: 1.45, fill: 2.7, fillTint: [1.05, 1, 0.97], fogDensity: 0.00017, fogFalloff: 0.0032 },
    sunset: { sunElevation: 8, sunAzimuth: -62 },
    night: { sunElevation: 38, sunAzimuth: 120 },
    rain: { fogDensity: 0.0007 }
  },
  build({ ctx, path, lighting, shadows }) {
    const site = plan(path)
    const yard = site.station && M.mul(M.t(site.station.x, site.station.y, site.station.z), M.ry(site.station.turn))
    const dark = lighting.lamps > 0.05 && !!yard
    ctx.canopy = true
    ctx.strip = dark
    const lamps = dark ? stationLamps(yard).map(l => ({ ...l, power: (l.power * lighting.lamps) / lighting.exposure })) : []
    const timing = {}
    let t0 = performance.now()
    const lap = name => {
      timing[name] = Math.round(performance.now() - t0)
      t0 = performance.now()
    }
    const { half } = path
    const { quality } = ctx
    const fine = clamp(12 / quality.tier.cells, 0.75, 1.5)
    const n = tiled(ctx.noise.fields.r, ctx.noise.size)

    // --- desert floor ---------------------------------------------------------------------
    // mesas on the horizon are part of the coarse height rasters, so they block sun and view
    const far = site.mesas.map(m => {
      const ring = outline(n, { ...m, step: Math.max(9, m.r * 0.09) * fine })
      return { ...m, ring, inside: within(ring), y: site.datum + m.rim }
    })
    let solid = true
    const relief = (x, z, f) => {
      const h = desert(n, site.pads, x, z, f)
      if (solid && f.d > 100) for (const b of far) if (b.y > h && b.inside(x, z)) return b.y
      return h
    }
    const land = createLand(ctx, path, { relief, verge: 2.6, blend: 15, walls: null, peak: site.datum + 150 })
    const sand = fn => (x, z, f) => {
      solid = false
      const h = fn(x, z, f)
      solid = true
      return h
    }
    const floor = sand(land.height)
    lap('land')

    // --- light between the rocks ------------------------------------------------------------
    const stone = createStone(ctx, { datum: site.datum, lamps })
    lap('stone')
    const solids = createSolids(ctx, path, (x, z) => land.near.at(x, z))
    const light = (x, z, out = [1, 1]) => {
      land.light(x, z, out)
      if (solids.top.inside(x, z)) {
        out[0] *= solids.groundSun.at(x, z)
        out[1] *= solids.groundSky.at(x, z)
      }
      return out
    }
    const shade = (x, y, z, out) => {
      land.light(x, z, out)
      if (out[0] < 0.95 && y > land.near.at(x, z) + 4) out[0] = land.sunlit(x, y, z, 40)
      if (solids.top.inside(x, z)) {
        out[0] *= solids.sun(x, y, z, 2.6)
        out[1] = lerp(0.35, 1, solids.sky(x, y, z))
      } else out[1] = 1
      return out
    }

    // --- rock -------------------------------------------------------------------------------
    const rock = createRock(ctx, { path, floor, datum: site.datum, shade, noise: n })
    const near = [
      ...site.walls.map(w => ({ ...w, ring: wallRing(path, w, n, fine) })),
      ...site.buttes.map(b => ({ ...b, ring: outline(n, { ...b, step: clamp(b.r * 0.07, 1.25, 3.4) * fine }) }))
    ]
    for (const b of near) solids.add(b.ring, site.datum + b.rim - 1, 1.2)
    for (const a of site.arches) {
      solids.add(legRing(a.frame, -a.left, -a.w - 1, a.depth * 0.5), a.frame.y + a.tall - 2, 0)
      solids.add(legRing(a.frame, a.w + 1, a.right, a.depth * 0.5), a.frame.y + a.tall * 0.75, 0)
    }
    solids.bake()
    lap('solids')
    const faces = []
    for (const b of near) {
      const { rim, seed } = b
      const steps = RIMS.filter(t => t <= rim + 0.1)
      const pick = makeRng('rim' + seed)() * 10
      // the rim steps down to lower ledges in places. Both faces of a wall share its line
      const level = v => steps[Math.max(0, steps.length - 1 - (v > 0.66 ? 1 : 0) - (v > 0.86 ? 1 : 0) - (v > 1.3 ? 1 : 0))]
      const line = b.side
        ? settle(Array.from({ length: Math.ceil((b.to - b.from + 80) / 3) }, (_, k) => {
            const s = b.from - 40 + k * 3
            return level(n(s * 0.012 + pick, seed * 0.37) + b.lower({ s }))
          }), 3, 26, false)
        : settle(b.ring.map((q, i) => level(n(Math.round(i / 11) * 0.056 * (b.ring.length / 200 + 0.6) + pick, seed * 0.37))), (Math.PI * 2 * b.r) / b.ring.length, Math.max(9, b.r * 0.8), true)
      const body = rock.mass(b.ring, {
        seed,
        step: 1.35 * fine,
        swell: b.swell ?? 3,
        pillar: b.pillar ?? 14,
        lumps: b.lumps ?? 1.3,
        bench: b.bench || (() => 0.3),
        top: (q, i) => (b.side ? line[clamp(Math.round((q.s - b.from + 40) / 3), 0, line.length - 1)] : line[i]),
        apron: q => floor(q.x, q.z) - site.datum + 1.2 + 6 * n(q.x / 37, q.z / 37 + seed) ** 2
      })
      if (b.side) faces.push({ wall: b, ring: b.ring, ...body })
    }
    lap('rock')
    for (const b of far) {
      const base = floor(b.ring[0].x, b.ring[0].z) - site.datum
      const lower = RIMS[Math.max(0, RIMS.indexOf(b.rim) - 1)]
      const line = settle(b.ring.map((q, i) => (n(i * 0.031 + b.seed * 0.7, 0.4) > 0.68 ? lower : b.rim)), (Math.PI * 2 * b.r) / b.ring.length, b.r * 0.9, true)
      rock.mass(b.ring, {
        seed: b.seed,
        step: 7 * fine,
        swell: b.r * 0.055,
        pillar: b.r * 0.24,
        lumps: b.r * 0.03,
        ledge: 2.4,
        bench: () => 1.5,
        dome: 5,
        key: 'far' + (b.x > path.center.x ? 1 : 0) + (b.z > path.center.z ? 1 : 0),
        span: 1e4,
        top: (q, i) => line[i],
        apron: (q, i) => base + (b.rim - base) * lerp(0.26, 0.5, n(i * 0.013 + b.seed, 0.9))
      })
    }
    for (const a of site.arches) rock.arch(a.frame, a)
    for (const s of site.spires) rock.spire(s.x, s.z, s.h, s.r, s)
    rock.finish(stone.rock, shadows)
    timing.rockTriangles = rock.triangles
    lap('far')

    // --- ground, road and its edges -----------------------------------------------------------
    const foot = (x, z) => (solids.top.inside(x, z) ? solids.foot.at(x, z) : 0)
    const paint = (x, y, z, ny, f, w) => {
      const debris = foot(x, z)
      let yardGravel = 0
      for (const a of site.pads) yardGravel = Math.max(yardGravel, smooth(a.r + 9, a.r - 2, Math.hypot(x - a.x, z - a.z)))
      w[0] = Math.max(smooth(0.47, 0.62, n(x / 190 + 0.2, z / 190)) * 0.8 + debris * 0.3, yardGravel)
      w[1] = smooth(0.42, 0.33, n(x / 230 + 0.7, z / 230 + 0.1)) * smooth(0.965, 0.995, ny) * (1 - debris) * (1 - yardGravel)
      w[2] = debris * 0.9
      w[3] = f.exact ? (f.d - half) / 12.75 : 1
    }
    const flatLand = { ...land, height: floor, meshHeight: sand(land.meshHeight), light }
    let tris = 0
    for (const count of meshLand(ctx, flatLand, { paint, material: stone.ground, patch: 8, onPatch: m => ctx.root.add(m) })) tris = count
    lap('mesh')
    const visibility = (x, y, z, s, lat, out = [1, 1]) => {
      land.light(x, z, out)
      if (solids.top.inside(x, z)) {
        out[0] *= solids.sun(x, y, z, 2)
        // the walls glow in the light of the other side, a road in the shade is never black
        out[1] *= lerp(0.5, 1, solids.groundSky.at(x, z))
      }
      return out
    }
    createRoad(ctx, path, { section: 200, verge: { wall: 0.6, trees: 5, share: 0.3, color: [0.16, 0.09, 0.06] }, albedo: [0.205, 0.193, 0.18], tint: 0.35, center: 'double', centerColor: [0.6, 0.34, 0.035], lanes: path.width >= 14 ? 4 : 2, dash: [3, 9], patches: 0.8, wear: 0.7, dirt: stone.mean[0], dirtAmount: 0.75, marks: { glsl: ROAD_SAND, uniforms: {} } }, (x, y, z, s, lat) => visibility(x, y, z, s, lat, [1, 1]))
    lap('road')

    // --- man-made things ------------------------------------------------------------------------
    const signs = signSheet(FROM_SHEET, FACES)
    const spots = spotSetup(ctx.THREE, lamps)
    const kit = createKit(ctx, { light: (x, y, z, out) => light(x, z, out), signs: signs.raster, extend: dark ? { ...spots, pars: SPOTS, extra: 'spotLight(vAxW, n)' } : null })
    kit.signUv = signs
    kit.glow[GLOW.lamps] = kit.glow[GLOW.neon] = kit.glow[GLOW.blink] = lighting.lamps
    const props = createProps(ctx, { path, land: flatLand, kit, signs })
    createVerge(ctx, flatLand, {
      material: stone.ground,
      paint,
      kit,
      section: 240,
      barrier: (s, side) => (path.bend(s, 40) * side > 0.0052 ? 'rail' : 'none')
    })
    lap('verge')
    const watch = planSpectators(path, flatLand, { free: (x, z, r) => foot(x, z) < 0.05 && site.pads.every(a => Math.hypot(x - a.x, z - a.z) > a.r + r) })
    createSpectators(ctx, watch, { land: flatLand, kit, lighting })
    const movers = furnish({ ctx, path, site, yard, kit, props, signs, floor, foot, faces, dark, lighting })
    for (const mesh of kit.finish()) {
      const c = new ctx.THREE.Mesh(mesh.geometry, shadows.material)
      c.matrixAutoUpdate = false
      c.layers.set(1)
      shadows.casters.add(c)
    }
    if (dark) createHalos(ctx, lamps.map(l => ({ x: l.x, y: l.y, z: l.z, radius: l.radius, color: l.color.map(v => (v * 0.35 * lighting.lamps) / lighting.exposure) })))
    lap('props')

    // --- stones, plants, dust -------------------------------------------------------------------
    const open = (x, z) => foot(x, z) < 0.42
    createRocks(ctx, flatLand, stone.rock, debris({ path, site, near, floor, foot, n, tier: quality.tier }), { cell: 240, sink: 0.3 })
    lap('stones')
    const avoid = [...site.pads.map(a => ({ ...a, r: a.r + 3 })), ...site.boards.map(b => ({ ...b, r: 4 })), ...site.jacks]
    if (site.pump) avoid.push({ ...site.pump, r: 7 })
    avoid.push(...watch.spots)
    const plants = plantDesert(ctx, { path, land, floor, light, open, shadows, avoid, timing })
    const roll = createTumbleweeds(ctx, { path, floor, light, open, count: quality.tier.grass > 0 ? 7 : 4 })
    createDust(ctx, { path, floor, color: stone.mean[0], calm: lighting.wet > 0.3 })
    lap('flora')

    return {
      site,
      land,
      tris,
      timing,
      horizon: sky => land.horizon(sky, (x, z, h) => (h > site.datum + 30 ? [0.4, 0.17, 0.09] : stone.mean[0])),
      visibility: (x, y, z) => visibility(x, y, z),
      ground: (x, z) => floor(x, z),
      surface: { dirt: 0.012, dirtMax: 0.5, dust: [0.5, 0.27, 0.16], loose: 0.2, track: [0.3, 0.15, 0.09] },
      update(frame) {
        rock.update(frame.camera)
        plants.update(frame.camera)
        roll(frame)
        for (const move of movers) move(frame.time)
        startLights(kit, frame.state)
      }
    }
  }
}

/** Point in polygon test with bounds, for the outline of a mesa. */
function within(ring) {
  let [ax, az, bx, bz] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const { x, z } of ring) [ax, az, bx, bz] = [Math.min(ax, x), Math.min(az, z), Math.max(bx, x), Math.max(bz, z)]
  return (x, z) => {
    if (x < ax || z < az || x > bx || z > bz) return false
    let k = false
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i]
      const b = ring[j]
      if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) k = !k
    }
    return k
  }
}

/** Everything man-made. Returns the functions that move wind pump and oil pumps. */
function furnish({ ctx, path, site, yard, kit, props, signs, floor, foot, faces, dark, lighting }) {
  const { half, length, closed } = path
  const movers = []
  const p = {}
  const q = {}
  const free = (x, z, r = 0) => foot(x, z) < 0.05 && site.pads.every(a => Math.hypot(x - a.x, z - a.z) > a.r + r)
  const spot = (s, side, e) => {
    path.at(site.wrap(s), p)
    return [p.x + p.rx * side * (half + e), p.z + p.rz * side * (half + e)]
  }
  const sign = (s, side, name, width, options = {}) => {
    if (!closed && (s < 5 || s > length - 5)) return
    if (free(...spot(s, side, 3.2))) props.sign(props.frame(s, side * (half + 1.9 + width / 2), side * -0.06), name, width, options)
  }

  // start: gantry and boards of the sponsors along the straight
  props.gantry(path.line, { sub: closed ? 'start' : 'go' })
  props.ends()
  let k = 0
  for (let s = path.line - (closed ? 64 : 20); s < path.line + 96; s += 8.5) {
    // the crowd stands beside the grid
    if ((s > path.line - 42 && s < path.line + 23) || Math.abs(path.bend(site.wrap(s), 30)) > 0.003) continue
    for (const side of [-1, 1]) if (free(...spot(s, side, 4.1))) props.board(props.frame(s, side * (half + 4.1), side * -0.18), SPONSORS[k++ % SPONSORS.length], 6.4, 1.1)
  }
  props.chevrons()
  props.obstacles('concrete')

  // signs announce what comes
  if (site.gorge) {
    sign(site.gorge.from - 165, 1, 'gorge', 4, { posts: 2, height: 1.9 })
    sign(site.gorge.from - 60, 1, 'rocks', 1.25)
    sign(site.gorge.to + 70, 1, 'route', 0.95)
  }
  if (site.station) {
    sign(site.station.s - 235, 1, 'services', 3.8, { posts: 2, height: 1.9 })
    sign(site.station.s + 90, 1, 'wells', 4, { posts: 2, height: 1.8 })
  }
  sign(130, 1, 'route', 0.95)
  for (let i = 1; i <= 4 && i * 500 < length - 40; i++) sign(i * 500, 1, 'km' + i, 0.6, { height: 1.1 })
  for (const [i, b] of site.boards.entries()) {
    path.at(b.s, p)
    billboard(kit, props.at(b.x, b.z, p.yaw - b.side * 0.3), signs, ['cola', 'motel', 'gems'][i % 3], 9)
  }

  // a telegraph line follows the course on the side with more room
  const blocked = (s, x, z) => !free(x, z, 3) || (s >= 0 && site.ramped(s, s))
  const share = side => {
    let sum = 0
    for (let s = 20; s < length; s += 40) if (!blocked(s, ...spot(s, side, 13))) sum++
    return sum
  }
  const wires = share(1) > share(-1) ? 1 : -1
  telegraph(kit, path, { side: wires, lateral: 13, floor, skip: blocked, detail: ctx.quality.tier.trees })
  // cattle fences along the open country
  for (const [a, b] of site.open.slice(0, 3)) fence(kit, path, { from: a + 6, to: Math.min(b - 6, a + 190), side: -wires, lateral: 15, floor, skip: blocked })
  for (const j of site.jacks) movers.push(pumpJack(kit, props.at(j.x, j.z, (j.x * 0.7) % 3), j.s))
  if (site.pump) movers.push(windPump(kit, props.at(site.pump.x, site.pump.z, 0.4), 2.2))

  // railway high above the gorge
  if (site.gorge) {
    const edges = [-1, 1].map(side => {
      const list = []
      const { ring, edge, fold, wall } = faces.find(f => f.wall.side === side && f.wall.from < site.gorge.to && f.wall.to > site.gorge.from)
      ring.forEach((v, i) => {
        if (!v.face) return
        path.at(site.wrap(v.s), p)
        const at = edge(i, p.y + 17 - fold[i])
        if (at && wall) list.push({ s: v.s, lat: path.project(at[0], at[2], q).distance })
      })
      return list
    })
    const b = bridgeSite(path, site.gorge, edges, site.wrap)
    if (b) {
      path.at(site.wrap(b.s), p)
      trussBridge(kit, props.frame(b.s, 0, 0, p.y + 17), b.left, b.right)
    }
  }

  if (yard) {
    station(kit, yard, signs)
    const { s, side } = site.station
    // two street lamps guide drivers into the yard
    const list = []
    for (const d of [-27, 21]) {
      props.mast(props.frame(s + d, side * (half + 1.9), side > 0 ? 0 : Math.PI), { height: 8.4, arm: 2.6, color: [0.36, 0.33, 0.3], thick: 0.08 })
      list.push({ s: site.wrap(s + d), lat: side * (half - 0.9), h: 8.4, power: (190 * lighting.lamps) / lighting.exposure, color: [1, 0.72, 0.42], k: 2.2, reach: 30 })
    }
    if (dark) {
      createLamps(ctx, path, {
        lamps: list,
        rows: { period: 48, height: 8.4, half: [0.36, 0.14], lateral: side * (half - 0.9), count: 1, radiance: [9, 6.4, 3.8].map(v => (v * lighting.lamps) / lighting.exposure), share: t => (Math.abs(t - s) < 60 ? 1 : 0) }
      })
      createHalos(ctx, list.map(l => {
        path.at(l.s, p)
        return { x: p.x + p.rx * l.lat, y: p.y + l.h, z: p.z + p.rz * l.lat, radius: 2.6, color: l.color.map(v => (v * lighting.lamps) / lighting.exposure) }
      }))
    }
  }
  return movers
}

/** Boulders below the cliffs, in the dry river bed and small stones beside the asphalt. */
function debris({ path, site, near, floor, foot, n, tier }) {
  const rand = makeRng('debris')
  const list = []
  const q = {}
  const pebbles = [3, 8, 14, 21].map(seed => boulder(seed, { level: 0, flat: 0.8, cuts: 6 }))
  const blocks = [1, 2, 3, 4, 5, 6, 7, 8].map(fragment)
  const put = (x, z, size, gap = 1.1) => {
    if (path.project(x, z, q).distance < path.half + gap + size * 1.2 || site.pads.some(a => Math.hypot(x - a.x, z - a.z) < a.r)) return
    const small = size < 0.42
    list.push({ x, z, y: floor(x, z) + (small ? size * 0.2 : 0), size, turn: rand() * 6.28, tilt: (rand() - 0.5) * 0.6, weights: [0, 0.25 + rand() * 0.4, 0.75, 0], moss: 0, geo: small ? pebbles[list.length % 4] : blocks[list.length % 8] })
  }
  const many = tier.grass > 0 ? 1 : 0.5
  for (const b of near) {
    const step = Math.max(1, Math.round(5 / many / Math.hypot(b.ring[1].x - b.ring[0].x, b.ring[1].z - b.ring[0].z)))
    for (let i = 0; i < b.ring.length; i += step) {
      const v = b.ring[i]
      if (b.side && !v.face) continue
      const e = 1.5 + rand() * 7
      put(v.x + v.nx * e, v.z + v.nz * e, 0.3 + rand() ** 3 * 2.1)
    }
  }
  const p = {}
  for (let s = 6; s < path.length; s += 2.4 / many) {
    path.at(s, p)
    for (const side of [-1, 1]) {
      const e = path.half + 1.4 + rand() ** 1.7 * 16
      const x = p.x + p.rx * side * e
      const z = p.z + p.rz * side * e
      const gravel = smooth(0.46, 0.6, n(x / 190 + 0.2, z / 190))
      if (rand() < 0.35 + 0.5 * gravel && foot(x, z) < 0.6) put(x, z, 0.07 + rand() ** 3 * 0.34, 0.5)
      // the dry river bed carries rounded blocks
      const w = path.half + 8 + rand() * 52
      const [bx, bz] = [p.x + p.rx * side * w, p.z + p.rz * side * w]
      if (Math.abs(n(bx / 620 + 0.15, bz / 620 + 0.55) - 0.5) < 0.012 && foot(bx, bz) < 0.3) put(bx, bz, 0.35 + rand() ** 2 * 1.5)
    }
  }
  return list
}
