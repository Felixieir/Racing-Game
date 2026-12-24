// APEX MOTORSPORT: permanent circuit on race day in green, wooded hills. The same venue turns
// into a drag strip for short straight courses. All positions follow from the plan of the
// course (motorsport-plan.js, motorsport-layout.js), nothing here knows a particular track.
import { clamp, lerp, makeRng, mod, smooth } from '../core/math.js'
import { tiled } from '../core/texgen.js'
import { Geo, M } from '../core/geo.js'
import { createRoad } from '../track/road.js'
import { createLamps } from '../core/lamps.js'
import { createGlow, GLOW_GLSL, glowUniforms } from '../core/facade.js'
import { createHalos } from '../fx/glows.js'
import { startLights } from './alpine.js'
import { createLand, meshLand } from './land.js'
import { createSurface } from './surface.js'
import { createPlants, Items } from './scatter.js'
import { createShade } from './shade.js'
import { block, createKit, GLOW, SURF } from './kit.js'
import { sweep } from './verge.js'
import { signSheet } from './signs.js'
import { createProps } from './props.js'
import { FACES, LIVERY, SPONSORS } from './motorsport-signs.js'
import { plan } from './motorsport-plan.js'
import { BANK, layout, PIT } from './motorsport-layout.js'
import { buildBarriers, createFence, createTrackside, landHooks, LAWN, MEADOW, tracksideHooks, TRAP, tyrePile } from './motorsport-ground.js'
import { C, createVenue, MS, PATTERNS, racer } from './motorsport-props.js'
import { createCrowd, createFlags, createParked, People, POSE, SHIRTS } from './motorsport-crowd.js'
import { createScreens, SHOW } from './motorsport-screens.js'
import { roadMarks } from './motorsport-marks.js'

const SEATS = [
  [[0.42, 0.016, 0.022], [0.5, 0.5, 0.49]],
  [[0.014, 0.07, 0.32], [0.5, 0.5, 0.49]],
  [[0.52, 0.3, 0.012], [0.06, 0.062, 0.07]]
]
const CARS = [[0.55, 0.55, 0.54], [0.03, 0.03, 0.032], [0.2, 0.21, 0.22], [0.4, 0.41, 0.42], [0.012, 0.03, 0.12], [0.36, 0.012, 0.016], [0.02, 0.09, 0.05], [0.09, 0.1, 0.11], [0.5, 0.26, 0.02], [0.1, 0.22, 0.38]]
const WALL_BACK = { color: [0.5, 0.5, 0.49], rough: 0.7 }
const PAINT = { color: [0.62, 0.62, 0.6], rough: 0.6 }

export const motorsport = {
  id: 'motorsport',
  lighting: {
    base: { altitude: 420, groundAlbedo: [0.13, 0.15, 0.08] },
    clear: { sunElevation: 46, sunAzimuth: 128, cloudCover: 0.42, cloudShadow: 0.4, exposure: 1.62, saturation: 1.1 },
    sunset: { sunElevation: 11, sunAzimuth: 58, lamps: 0.55 },
    night: { lamps: 1, cityGlow: [0.012, 0.011, 0.01] },
    rain: { lamps: 0.7 }
  },
  build({ ctx, path, state, lighting, shadows }) {
    const P = plan(path)
    const G = layout(P)
    const { stage } = P
    const lit = lighting.lamps > 0.05
    const strip = P.kind === 'strip'
    const { tier } = ctx.quality
    ctx.canopy = true
    ctx.strip = lit
    if (lit) glowUniforms(ctx)
    const { half } = path
    const noise = tiled(ctx.noise.fields.r, ctx.noise.size)
    const timing = {}
    const clock = name => {
      const t = performance.now()
      return () => (timing[name] = Math.round(performance.now() - t))
    }
    const { center } = stage
    const f = {}
    const p = {}

    // --- landscape ----------------------------------------------------------------------------
    const relief = (x, z, q) => {
      const e = Math.max(0, q.d - half)
      const u = noise(x / 520 + 0.4, z / 520 + 0.11)
      const v = noise(x / 210 + 0.8, z / 210 + 0.31)
      const outside = smooth(0.35, -0.3, q.inside)
      const R = Math.max(0, Math.hypot(x - center.x, z - center.z) - stage.radius)
      let out = q.y + (v - 0.5) * 3.4 * smooth(40, 110, e)
      out += outside * (smooth(50, 330, e) * (6 + 34 * u * u) + smooth(150, 900, e) * 46 * noise(x / 1100, z / 1100 + 0.6))
      out += smooth(500, 2300, R) * (60 + 260 * noise(x / 2600 + 0.3, z / 2600 + 0.2) ** 1.5)
      return G.flatten(x, z, out)
    }
    const wild = (x, z) => smooth(0.47, 0.6, noise(x / 640 + 0.13, z / 640 + 0.71) * 0.58 + noise(x / 170, z / 170) * 0.42)
    /** Density of the woods: close to the course where the plan asks for it, never on built ground. */
    const woods = (x, z, q) => {
      let c = wild(x, z)
      if (q.exact) {
        const e = q.d - half
        const m = P.mood(q.s)
        const wall = P.wall(q.s, q.side)
        if (m === 'wood') c = Math.max(c, 0.92 * smooth(wall + 5, wall + 9, e))
        else if (m === 'open') c *= smooth(24, 60, e) * 0.7
        else c *= smooth(44, 70, e)
        if (G.bank(q.s, q.side) > 0.02 && e < wall + BANK.end + 1) return 0
      }
      return c > 0.05 ? c * smooth(4, 7, G.gap(x, z)) : 0
    }
    let done = clock('land')
    const tuck = (s, side) => Math.max(4.6, P.wall(s, side) + lerp(2.5, 24.5, smooth(0, 0.3, G.bank(s, side))))
    const land = createLand(ctx, stage, { relief, canopy: wild, verge: 20, blend: 60, margin: 420, peak: 420, tuck })
    const ground = (x, z) => {
      const h = land.height(x, z, f)
      return f.exact ? h + G.hill(f.s, f.side, f.d - half) : h
    }
    done()

    done = clock('surface')
    const layers = [['grass', 11, LAWN], ['grass', 12, MEADOW], ['gravel', 13, TRAP], ['rock', 3], ['gravel', 4]]
    const surface = createSurface(ctx, { layers, scales: [2.6, 3.4, 2.2, 12, 5], rock: [0.5, 0.75], extend: landHooks(lit) })
    done()

    // --- road ---------------------------------------------------------------------------------
    const style = {
      albedo: [0.082, 0.083, 0.087],
      center: 'none',
      edge: 0.24,
      wear: strip ? 0 : 0.95,
      patches: strip ? 0 : 0.18,
      dirtAmount: 0.12,
      start: !strip,
      grid: path.closed,
      marks: roadMarks(ctx, P)
    }
    const see = (x, y, z, s, lat) => land.visibility(x, y, z, s, lat, [])
    const road = createRoad(ctx, stage, style, see)
    const asphalt = road.material.uniforms.uAsphalt

    done = clock('trackside')
    const trackside = createSurface(ctx, { layers, scales: [2.6, 3.4, 2.2, 12, 5], rock: [0.5, 0.75], share: surface, extend: tracksideHooks(ctx, { asphalt, lit, strip }) })
    P.meadow = (x, z, e) => smooth(2, 12, e) * smooth(0.42, 0.62, noise(x / 90, z / 90))
    timing.strip = createTrackside(ctx, land, P, G, { material: trackside.material })
    done()

    // --- light and shade of the buildings --------------------------------------------------------
    const blocks = shadowBlocks(P, G)
    const direct = sunTest(blocks, lighting.sunDir)
    const vis = [1, 1]
    const sun = (x, y, z) => land.light(x, z, vis)[0] * direct(x, y, z)

    // --- woods --------------------------------------------------------------------------------
    done = clock('trees')
    const items = new Items()
    const rand = makeRng('motorsport')
    const gap = 7.4 / Math.sqrt(tier.trees)
    const reach = 300
    for (let z = stage.box.z0 - reach; z < stage.box.z1 + reach; z += gap) {
      for (let x = stage.box.x0 - reach; x < stage.box.x1 + reach; x += gap) {
        const px = x + (rand() - 0.5) * gap * 1.1
        const pz = z + (rand() - 0.5) * gap * 1.1
        const [pick, size, turn, tint] = [rand(), rand(), rand(), rand()]
        land.probe(px, pz, f)
        if (f.d > reach || (f.exact && f.d < half + P.wall(f.s, f.side) + 5)) continue
        const c = woods(px, pz, f)
        if (c < 0.05 || pick > c) continue
        land.light(px, pz, vis)
        const spruce = noise(px / 120 + 0.3, pz / 120) > 0.55
        const kind = spruce ? (tint < 0.7 ? 2 : 0) : tint < 0.1 ? 2 : tint < 0.4 ? 0 : tint < 0.72 ? 1 : 3
        items.add(px, land.height(px, pz, f) - 0.15, pz, lerp(9, 19, size) * (kind === 3 ? 0.8 : 1), turn * 6.28, kind, size, vis[0], vis[1])
      }
    }
    const plants = createPlants(ctx, items, [{ name: 'broad', seed: 1 }, { name: 'broad', seed: 2 }, { name: 'spruce', seed: 1 }, { name: 'birch', seed: 1 }], { cells: ['leaves', 'spruce', 'bark'], shadows, radius: 60, tint: [0.7, 0.7, 0.78] })
    createShade(ctx, land, plants.set, { blocks })
    timing.trees_ = plants.count
    done()

    done = clock('mesh')
    const paint = (x, y, z, ny, q, w) => {
      w[0] = smooth(0.35, 0.65, noise(x / 145, z / 145))
    }
    let tris = 0
    for (const n of meshLand(ctx, land, { paint, material: surface.material, onPatch: m => ctx.root.add(m) })) tris = n
    done()

    // --- buildings and equipment -------------------------------------------------------------------
    done = clock('kit')
    const signs = signSheet(['apex', 'start', 'volta', 'krato', 'helio', 'nordlys', 'meridian', 'arcus', 'checker'], FACES)
    ctx.canopy = false // the baked map only holds for the ground
    const light = (x, y, z, out) => {
      land.light(x, z, out)
      out[0] *= direct(x, y + 0.4, z)
      return out
    }
    const kit = createKit(ctx, { light, signs: signs.raster, cell: 230, extend: { surf: PATTERNS, ...(lit ? { pars: GLOW_GLSL, extra: 'axGlow(vAxW, n)' } : {}) } })
    kit.glow[GLOW.lamps] = lighting.lamps
    const props = createProps(ctx, { path: stage, land, kit, signs })
    const V = createVenue(ctx, { kit, signs, sun, lit })
    const screens = createScreens(ctx, LIVERY.map(c => c[0]))
    ctx.canopy = true
    const scene = { ctx, P, G, V, kit, props, signs, screens, half, lit, strip, rand, sun, ground, flags: [], cars: [], walkers: [], moving: [] }
    barriers(scene, land)
    dress(scene)
    timing.kit_ = kit.triangles
    kit.finish()
    timing.kit_ = kit.triangles
    screens.finish()
    done()

    // --- spectators, flags, parked cars ---------------------------------------------------------------
    done = clock('people')
    const rain = lighting.rain ?? state.weather.rain ?? 0
    const people = populate(scene, rain)
    timing.people_ = people.count
    createCrowd(ctx, people, { lit, wet: rain })
    createFlags(ctx, scene.flags, { lit })
    createParked(ctx, scene.cars, { lit })
    done()
    if (lit) floodlight(scene, lighting)

    const drag = strip && dragClock(path, screens)
    return {
      land,
      tris,
      timing,
      P,
      horizon: sky => land.horizon(sky, (x, z, h) => [0, 1, 2].map(c => lerp(surface.mean[0][c], [0.02, 0.034, 0.018][c], wild(x, z, h)))),
      visibility: (x, y, z) => {
        const v = land.visibility(x, y, z)
        return [v[0] * direct(x, y, z), v[1]]
      },
      ground,
      surface: { dirt: 0.002, roughness: 0.12 },
      update(frame) {
        plants.update(frame.camera)
        startLights(kit, frame.state)
        if (strip) dragTree(kit, frame.state)
        if (drag) drag(frame.state)
        for (const m of scene.moving) m(frame.time)
      }
    }
  }
}

// --- light ---------------------------------------------------------------------------------------
/** Boxes that throw shadows, heights above their own ground (base). */
function shadowBlocks(P, G) {
  const { half } = P.stage
  const list = []
  const solid = (q, a, b, y0, y1, w = q.w, k = 0.86) => {
    const c = G.spot(q.s, q.side * (half + q.e + (a + b) / 2))
    list.push({ x: c.x, z: c.z, turn: c.yaw - (q.side * Math.PI) / 2, w, d: Math.abs(b - a), y0, y1, k, base: c.y })
  }
  for (const q of G.sites) {
    if (q.type === 'stand') {
      const rise = i => 1.5 + i * 0.41 + i * i * 0.0042
      const depth = q.rows * 0.84
      const H = rise(q.rows - 1) + (q.roof || 1.15)
      solid(q, 0, depth / 2, 0, 1.3)
      solid(q, depth / 2, depth, 0, rise(q.rows >> 1) - 0.3)
      solid(q, depth, depth + 0.4, 0, H)
      if (q.roof) solid(q, -3.3, depth + 1.6, H + 0.5, H + 1)
    } else if (q.type === 'pits') {
      solid(q, 1.8, PIT.depth, 0, 13.2)
      solid(q, -1.8, 1.8, 5.1, 5.4)
    } else if (q.type === 'tower') {
      const h = (q.floors || 6) * 3.9
      solid(q, 0.2, 9, 0, h, 9)
      solid(q, -1.8, 10.8, h + 0.2, h + 4.6, 13)
    } else if (q.type === 'screen') solid(q, 0.2, 0.8, q.lift, q.lift + q.h2, q.w2)
  }
  const across = (s, w, d, y0, y1, k = 0.86) => {
    const c = G.spot(s, 0)
    list.push({ x: c.x, z: c.z, turn: c.yaw, w, d, y0, y1, k, base: c.y })
  }
  for (const b of G.bridges) across(b.s, half * 2 + P.wall(G.wrap(b.s), 1) + P.wall(G.wrap(b.s), -1) + 6, 3.4, 7.4, 11)
  across(P.lead + (P.stage.closed ? 0 : 6), half * 2 + 4.6, 1.9, 7.3, 9.8)
  if (!P.stage.closed) across(P.end, half * 2 + 4.6, 1.9, 7.3, 9.8)
  if (G.arch !== null) {
    const R = archRadius(P, G)
    for (let i = 0; i < 6; i++) {
      const a = ((i + 0.5) / 6) * Math.PI
      const c = G.spot(G.arch, Math.cos(a) * (R + 1.2))
      const y = Math.sin(a) * (R + 1.2) * 0.74
      list.push({ x: c.x, z: c.z, turn: c.yaw, w: R * 0.56 * Math.max(0.35, Math.sin(a)), d: 2.6, y0: Math.max(0, y - 2.2), y1: y + 1.4, k: 0.86, base: c.y })
    }
  }
  return list
}

/** Is the way to the sun free? Slab test against all boxes, far ones drop out early. */
function sunTest(blocks, d) {
  const flat = Math.hypot(d[0], d[2]) || 1e-3
  const list = blocks.map(b => ({ ...b, r: Math.hypot(b.w, b.d) / 2, c: Math.cos(b.turn), s: Math.sin(b.turn) }))
  return (x, y, z) => {
    for (const b of list) {
      const dx = b.x - x
      const dz = b.z - z
      // distance of the box from the ray as seen from above
      const side = Math.abs(dx * d[2] - dz * d[0]) / flat
      const along = (dx * d[0] + dz * d[2]) / flat
      if (side > b.r || along < -b.r) continue
      const u = -(dx * b.c - dz * b.s)
      const v = -(dx * b.s + dz * b.c)
      const du = d[0] * b.c - d[2] * b.s
      const dv = d[0] * b.s + d[2] * b.c
      let t0 = 0.25
      let t1 = 400
      for (const [o, q, lo, hi] of [[u, du, -b.w / 2, b.w / 2], [v, dv, -b.d / 2, b.d / 2], [y - b.base, d[1], b.y0, b.y1]]) {
        if (Math.abs(q) < 1e-6) {
          if (o < lo || o > hi) t1 = -1
          continue
        }
        const a = (lo - o) / q
        const e = (hi - o) / q
        t0 = Math.max(t0, Math.min(a, e))
        t1 = Math.min(t1, Math.max(a, e))
      }
      if (t1 > t0) return 0
    }
    return 1
  }
}

const archRadius = (P, G) => P.stage.half + Math.max(P.wall(G.arch, 1), P.wall(G.arch, -1)) + 1.6

/** Floodlight masts light the track, everything around them and the cars. */
function floodlight({ ctx, P, G, V, half, ground }, lighting) {
  const { stage } = P
  const power = (1080 * lighting.lamps) / lighting.exposure
  const color = [1, 0.96, 0.88]
  const h = 14.6
  const k = 2.8
  const lamps = G.masts.map(m => ({ s: m.s, lat: m.side * (half + m.e - 1.2), h, power, color, k, reach: 62 }))
  createLamps(ctx, stage, {
    lamps,
    rows: { period: G.period, height: h, half: [1.7, 0.5], lateral: half + 5, count: 2, radiance: color.map(v => (30 * v * lighting.lamps) / lighting.exposure) },
    span: half + 12,
    reach: 62
  })
  const lights = lamps.map(l => {
    const c = G.spot(l.s, l.lat)
    return { x: c.x, y: h, z: c.z, power, color, k, reach: 62 }
  })
  const span = Math.max(stage.box.x1 - stage.box.x0, stage.box.z1 - stage.box.z0) + 220
  createGlow(ctx, { x0: stage.center.x - span / 2, z0: stage.center.z - span / 2, span, lights, level: ground, lampHeight: h })
  const e = lighting.lamps / lighting.exposure
  createHalos(ctx, V.lamps.map(l => ({ ...l, color: l.color.map(v => v * e) })))
}

// --- course equipment -----------------------------------------------------------------------------
function barriers({ ctx, P, G, V, kit, props, signs, half, lit, strip }, land) {
  const { stage } = P
  const q = {}
  const pits = G.pits
  const near = s => pits && s > pits.from - 24 && s < pits.to + 24
  const kindAt = (s, side) => {
    if (strip) return s > P.lead - 6 && s < P.end + 40 ? 'wall+' : 'wall'
    // the pit wall stays open towards the garages
    if (pits && side === pits.side && (near(s) || near(s - stage.length))) return 'wall'
    if (P.wall(s, side) > 11) return 'tyres'
    const m = P.mood(s)
    return m === 'start' || m === 'arena' || m === 'finish' ? 'wall+' : 'rail'
  }
  const fences = buildBarriers(kit, P, kindAt, { stack: MS.stack, belt: MS.belt })
  createFence(ctx, P, land, fences, { lit })
  /** Sign that follows the bend of a wall. sec: lower and upper edge as [lateral, height]. */
  const print = (name, s, side, w, wall, sec) => {
    const [u0, v0, u1, v1] = signs.uv(name)
    const g = new Geo(16, 32)
    for (let i = 0; i <= 5; i++) {
      const at = G.wrap(s + (i / 5 - 0.5) * w)
      stage.at(at, q)
      const u = side > 0 ? lerp(u1, u0, i / 5) : lerp(u0, u1, i / 5)
      sec.forEach(([l, h], j) => {
        const lat = side * (half + wall(at) + l - 0.02)
        g.v(q.x + q.rx * lat, q.y + h, q.z + q.rz * lat, -q.rx * side, 0, -q.rz * side, u, j ? v1 : v0)
      })
      if (!i) continue
      const a = g.nv - 4
      if (side > 0) g.quad(a, a + 1, a + 3, a + 2)
      else g.quad(a, a + 2, a + 3, a + 1)
    }
    kit.add(g, { color: [1, 1, 1], surf: SURF.sign })
  }
  // sponsors on the walls in groups, the way they are sold
  let k = 0
  for (let s = 6; s < stage.length - 6; s += 6.4) {
    const n = Math.floor(s / 6.4)
    if (n % 7 === 6) k++
    for (const side of [-1, 1]) {
      if (!kindAt(s, side).startsWith('wall') || n % 7 > 5) continue
      const name = SPONSORS[(k * 5 + (side > 0 ? 3 : 0) + (n % 2 ? 1 : 0)) % SPONSORS.length]
      print(name, s, side, 5.2, u => P.wall(u, side), [[0.015, 0.15], [0.082, 0.85]])
    }
  }
  // printed belts on the tyre stacks
  for (const c of P.corners) {
    for (let s = c.from + 4; s < c.to; s += 32) {
      const at = Math.round(s / 8) * 8 + 4
      if (kindAt(G.wrap(at), c.out) !== 'tyres') continue
      print(SPONSORS[(c.index * 3 + Math.round(s / 32)) % SPONSORS.length], at, c.out, 6.2, u => P.wall(u, c.out) - 1.31, [[0, 0.17], [0, 0.95]])
    }
  }
  for (const b of G.signs) {
    stage.at(b.s, q)
    V.board(props.frame(b.s, b.side * (half + b.e), b.side * 0.25, q.y), b.name, b.w, b.h, b.lift)
  }
  for (const m of G.masts) {
    stage.at(m.s, q)
    if (m.free) V.flood(props.frame(m.s, m.side * (half + m.e), (-m.side * Math.PI) / 2, q.y), 14.6)
  }
  props.obstacles(strip ? 'concrete' : 'tyres')
}

/** Puts every site of the layout into the scene. */
function dress(scene) {
  const { P, G, V, kit, props, screens, half, lit, strip, rand, ground, flags, cars, walkers, moving, sun } = scene
  const { stage } = P
  const at = (s, side, e, turn = 0) => {
    const c = G.spot(s, side * (half + e))
    return M.mul(M.t(c.x, c.y, c.z), M.ry(c.yaw - (side * Math.PI) / 2 + turn))
  }
  const flat = s => {
    const c = G.spot(s, 0)
    return M.mul(M.t(c.x, c.y, c.z), M.ry(c.yaw))
  }
  const flag = (m, x, y, z, w = 2.3, pole = 0) => {
    const [a, b] = LIVERY[Math.floor(rand() * LIVERY.length)]
    const q = M.apply(m, [x, y, z])
    flags.push({ x: q[0], y: q[1] + pole, z: q[2], w, h: w * 0.64, kind: Math.floor(rand() * 5), a, b, sun: 1, sky: 1, limp: 0.1 })
    if (pole) kit.add(block(0.09, pole + w * 0.7, 0.09), C.alu, M.mul(m, M.t(x, y + (pole + w * 0.7) / 2, z)))
  }
  const line = P.lead + (stage.closed ? 0 : 6)
  V.portal(flat(line), half, { title: 'portal', sub: 'start' })
  const car = racer(kit)

  for (const q of G.sites) {
    if (q.type === 'stand') {
      const seat = SEATS[q.main ? 0 : (q.tone ?? 0)]
      const m = at(q.s, q.side, q.e)
      const names = [SPONSORS[(q.index * 5 + 1) % 12], SPONSORS[(q.index * 5 + 4) % 12]]
      const neighbour = d => G.sites.some(o => o.type === 'stand' && o !== q && o.side === q.side && Math.abs(o.s - q.s - d) < 2 && Math.abs(o.e - q.e) < 0.5)
      const next = [neighbour(q.side * (q.w + 0.4)), neighbour(-q.side * (q.w + 0.4))]
      const got = V.stand(m, { w: q.w, rows: q.rows, roof: q.roof, seat, sign: names, back: q.roof ? 'panel' : 'truss', name: q.main ? (q.index % 3 === 1 ? 'arena' : null) : q.arena && q.index % 3 === 1 ? 'arena' : null, ends: [!next[0], !next[1]], share: q.main ? 0.92 : q.corner ? 0.75 : 0.84 })
      if (q.roof) for (const x of [-q.w * 0.3, q.w * 0.3]) flag(m, x, got.H + 2.2, 3.1, 2.4, 1.6)
      else for (const x of [-q.w / 2 + 0.3, q.w / 2 - 0.3]) flag(m, x, got.H, -got.depth, 2, 1.8)
    } else if (q.type === 'pits') pitComplex(scene, q, at, car, flag)
    else if (q.type === 'tower') V.tower(at(q.s, q.side, q.e + 2), { floors: q.floors })
    else if (q.type === 'screen') {
      const m = V.screenFrame(at(q.s, q.side, q.e + 1.5, q.side * (strip ? 1.15 : 0.62)), q.w2, q.h2, q.lift)
      screens.add(m, q.w2, q.h2, q.show, q.s % 7)
    } else if (q.type === 'post') {
      const m = at(q.s, q.side, q.e)
      V.post(m, q.side)
      flag(m, -1.5, 1.6, -0.2, 0.9)
    } else if (q.type === 'camera') V.camera(at(q.s, q.side, q.e + 1.4), q.h)
    else if (q.type === 'paddock') paddock(scene, q)
    else if (q.type === 'fair') fair(scene, q)
    else if (q.type === 'cars') {
      const { rect } = q
      const yaw = Math.atan2(-rect.ux, -rect.uz)
      const n = Math.floor(rect.hw / 1.3)
      const step = 1 / Math.min(1, tierShare(scene) + 0.1)
      for (let v = -rect.hd + 4; v < rect.hd - 3; v += 8) {
        for (let i = 0; i < n; i += step) {
          if (rand() > 0.86) continue
          const u = -rect.hw + 1.3 + Math.round(i) * 2.6 + (rand() - 0.5) * 0.3
          const x = rect.x + rect.ux * u - rect.uz * v
          const z = rect.z + rect.uz * u + rect.ux * v
          cars.push({ x, y: ground(x, z), z, turn: yaw + (rand() > 0.3 ? Math.PI / 2 : -Math.PI / 2) + (rand() - 0.5) * 0.06, color: CARS[Math.floor(rand() ** 1.4 * CARS.length)], tall: rand() > 0.72, sun: sun(x, 1, z) })
        }
      }
    } else if (q.type === 'wheel') {
      const m = M.mul(at(q.s, q.side, q.e + 8), M.ry(q.side * 0.9))
      const w = V.ferris(m, 18)
      moving.push(t => place(w.mesh, M.mul(w.hub, M.rz(t * 0.045))))
    }
  }

  for (const b of G.bridges) {
    const s = G.wrap(b.s)
    V.bridge(flat(b.s), half + P.wall(s, -1) + 1.5, half + P.wall(s, 1) + 1.5, ['volta', 'meridian'])
  }
  if (G.arch !== null) V.tyreArch(M.mul(flat(G.arch), M.t(0, -0.2, 0), M.s(1, 0.74, 1)), archRadius(P, G))
  if (!stage.closed) {
    const m = flat(P.end)
    V.portal(m, half, { title: 'finishing', sub: strip ? 'volta' : 'krato', lights: false })
    if (strip) {
      for (const sg of [-1, 1]) {
        kit.add(block(5.4, 2.4, 0.5), C.dark, M.mul(m, M.t(sg * half * 0.55, 11.3, 0)))
        screens.add(M.mul(m, M.t(sg * half * 0.55, 11.3, 0.26)), 5, 2, SHOW.clock, sg < 0 ? 0 : 1, 1.6)
      }
    }
  }
  if (strip) dragStrip(scene, at, flat, line)
  else if (P.course > 700) {
    // airship above the middle of the venue
    const ship = V.airship()
    const o = G.spot(line + 330, half + 60)
    const mid = [lerp(stage.center.x, o.x, 0.5), stage.center.y + 118, lerp(stage.center.z, o.z, 0.5)]
    moving.push(t => {
      const a = t * 0.011 + 0.6
      place(ship, M.mul(M.t(mid[0] + Math.cos(a) * 190, mid[1] + Math.sin(t * 0.13) * 2, mid[2] + Math.sin(a) * 150), M.ry(-a + Math.PI)))
    })
  }
  // flags along the start straight
  if (!strip && G.main.length) {
    const a = G.main[G.main.length - 1]
    for (let i = 0; i < 7; i++) {
      const s = a.s + 36 + i * 9
      if (s > P.start.to - 40) break
      const m = at(s, a.side, P.wall(G.wrap(s), a.side) + 2.2)
      if (G.gap(m[3], m[11]) > 0.6) flag(m, 0, 0, 0, 2.4, 7.5)
    }
  }
}

/** Moves a mesh to a 3x4 matrix. */
function place(mesh, m) {
  const e = mesh.matrix.elements
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) e[c * 4 + r] = m[r * 4 + c]
  e[3] = e[7] = e[11] = 0
  e[15] = 1
  mesh.matrixAutoUpdate = false
  mesh.matrixWorldNeedsUpdate = true
}

function pitComplex({ P, G, V, kit, half, walkers }, q, at, car, flag) {
  const { stage } = P
  const { side, wall } = q
  for (let i = 0; i < q.n; i++) {
    const m = at(q.from + (i + 0.5) * PIT.bay, side, q.e)
    const team = Math.floor(i / 2) % 8
    V.garage(m, i, { w: PIT.bay, depth: PIT.depth - 0.6, team, car: i % 2 ? car : null })
    if (i % 4 === 1) flag(m, 0, 13.5, 0.6, 2.2, 1.9)
    // box of the team on the working lane, wheels and trolleys in front of the garage
    const box = { color: LIVERY[team][0], rough: 0.6 }
    for (const [x, z, w, d] of [[0, 1.1, 5.6, 0.14], [0, 4.5, 5.6, 0.14], [-2.75, 2.8, 0.14, 3.4], [2.75, 2.8, 0.14, 3.4]]) kit.add(block(w, 0.02, d), i % 2 ? box : PAINT, M.mul(m, M.t(x, 0.055, z)))
    for (let k = 0; k < 2; k++) walkers.push({ m, x: (k ? 1.6 : -1.8) + (i % 3) * 0.3, y: 0.06, z: 0.9 + ((i * 7 + k * 3) % 5) * 0.5, team: LIVERY[team][0] })
  }
  V.gableEnd(M.mul(at(q.from + 0.5 * PIT.bay, side, q.e), M.t((side * PIT.bay) / 2, 0, 0)), side, PIT.depth - 0.6)
  V.gableEnd(M.mul(at(q.to - 0.5 * PIT.bay, side, q.e), M.t((-side * PIT.bay) / 2, 0, 0)), -side, PIT.depth - 0.6)
  const mid = q.from + Math.floor(q.n * 0.56) * PIT.bay
  V.podium(at(mid, side, q.e - 1.9), 13)
  // lane behind the wall, closed at both ends
  const a = q.from - 22
  const b = q.to + 22
  const g = (l0, l1, y = 0.02) => sweep(stage, a, b, side, [[wall + l0, y], [wall + l1, y]], { step: 8 })
  kit.add(g(0.42, PIT.lane + 0.4), { color: [0.1, 0.101, 0.106], rough: 0.9, surf: MS.paving, alpha: 0 }, null, [1, 0.9])
  kit.add(g(3.1, 3.25, 0.035), PAINT, null, [1, 0.9])
  kit.add(g(7.6, 7.75, 0.035), PAINT, null, [1, 0.9])
  for (let s = q.from + 6, i = 0; s < q.to - 4; s += PIT.bay * 2, i++) V.timing(at(s, side, wall + 2.4), i % 8)
  for (const [s, turn] of [[a + 1, 0], [b - 1, Math.PI]]) {
    const m = M.mul(at(s, side, wall + 7.4), M.ry((side * Math.PI) / 2 + turn))
    kit.add(block(PIT.lane - 0.6, 1, 0.5), { color: [0.5, 0.014, 0.018], rough: 0.5, surf: SURF.stripes }, M.mul(m, M.t(0, 0.52, 0)))
    for (let i = -3; i <= 3; i++) tyrePile(kit, M.mul(m, M.t(i * 2.05, 0, -0.85)), MS.stack, 3)
  }
}

/** Trucks, motorhomes and tents of the teams on level ground, local x along the course. */
function paddock({ G, V, kit, walkers, rand, strip }, q) {
  const { rect } = q
  const yaw = Math.atan2(-rect.ux, -rect.uz) - (q.side * Math.PI) / 2
  const o = M.mul(M.t(rect.x, rect.y, rect.z), M.ry(yaw))
  const w = rect.hw * 2 - 1
  const d = rect.hd * 2 - 1
  kit.add(block(w, 0.3, d), { color: [0.13, 0.131, 0.136], rough: 0.92, surf: MS.paving, alpha: 0 }, M.mul(o, M.t(0, -0.12, 0)), [1, 0.95])
  const y = 0.03
  const rows = []
  // local z grows towards the course
  for (let z = d / 2 - 7; z > -d / 2 + 5; z -= 14) rows.push(z)
  rows.forEach((z, r) => {
    const step = r % 2 ? 18 : 29
    let i = 0
    for (let x = -w / 2 + step / 2; x < w / 2 - step / 2 + 1; x += step, i++) {
      const team = (i + r * 3) % 8
      const m = M.mul(o, M.t(x, y, z))
      if (r % 2) V.motorhome(M.mul(m, M.ry(strip ? 0 : Math.PI)), team)
      else V.truck(M.mul(m, M.t(-1, 0, 0)), team, { awning: i % 2 === 0 })
      for (let k = 0; k < 5; k++) walkers.push({ m, x: (rand() - 0.5) * 14, y: 0, z: 5 + rand() * 4, team: rand() < 0.4 ? LIVERY[team][0] : null })
    }
  })
}

/** Tents, stalls and visitors behind the main stand. */
function fair({ V, walkers, rand, flags, kit }, q) {
  const { rect } = q
  const yaw = Math.atan2(-rect.ux, -rect.uz) - (q.side * Math.PI) / 2
  const o = M.mul(M.t(rect.x, rect.y - 0.05, rect.z), M.ry(yaw))
  const w = rect.hw * 2
  const d = rect.hd * 2
  const names = [['grill', [0.5, 0.3, 0.02]], ['gelato', [0.5, 0.16, 0.24]], ['shop', [0.45, 0.012, 0.016]], ['grill', [0.02, 0.16, 0.4]]]
  let i = 0
  for (let z = d / 2 - 8; z > -d / 2 + 6; z -= 13) {
    for (let x = -w / 2 + 8; x < w / 2 - 6; x += 11.5, i++) {
      const m = M.mul(o, M.t(x + (rand() - 0.5) * 2, 0, z), M.ry((rand() - 0.5) * 0.2))
      if (i % 3 === 1) {
        const [name, color] = names[(i / 3 | 0) % 4]
        V.stall(m, name, color)
      } else V.pagoda(m, i % 3 ? 5 : 6, i % 4 === 2 ? [0.45, 0.014, 0.018] : undefined)
      for (let k = 0; k < 6; k++) walkers.push({ m, x: (rand() - 0.5) * 9, y: 0, z: 3 + rand() * 5, team: null })
    }
  }
}

/** Everything that only a drag strip has. */
function dragStrip({ P, G, V, kit, props, screens, half, signs, walkers }, at, flat, line) {
  const { stage } = P
  for (const sg of [-1, 1]) V.tree(M.mul(flat(line + 7), M.t(sg * (half + 0.62), 0, 0)))
  const marks = [[18.3, 'ft60'], [201.2, 'eighth'], [300, 'half'], [402.3, 'quarter']]
  for (const [d, name] of marks) {
    if (line + d > P.end + 1) continue
    for (const sg of [-1, 1]) {
      const m = M.mul(flat(line + d), M.t(sg * (half + 1.5), 0, 0), M.ry(sg * 0.25))
      V.board(m, name, 1.9, 1.27, 1.25)
    }
  }
  for (const [d, name] of [[36, 'braking'], [150, 'sand']]) {
    for (const sg of [-1, 1]) V.board(M.mul(flat(P.end + d), M.t(sg * (half + 1.5), 0, 0), M.ry(sg * 0.25)), name, name === 'sand' ? 3.4 : 1.9, name === 'sand' ? 0.85 : 1.27, 1.25)
  }
  // lane numbers on the wall beside the line, sand and a net at the very end
  for (const sg of [-1, 1]) V.board(M.mul(flat(line + 2), M.t(sg * (half + 1.45), 0, 0)), sg < 0 ? 'lane1' : 'lane2', 1.1, 1.1, 1.3)
  const a = stage.length - 96
  const n = 12
  for (let i = 0; i < n; i++) {
    const m = flat(a + (i + 0.5) * 7.5)
    // rising, raked bed
    kit.add(block(half * 2 + 0.6, 0.6, 7.6), { color: [0.42, 0.33, 0.2], rough: 1, surf: SURF.plaster }, M.mul(m, M.t(0, -0.27 + Math.min(i, 5) * 0.09, 0), M.rx(0.012)), [1, 1])
  }
  const end = flat(stage.length - 5)
  for (let i = -3; i <= 3; i++) kit.add(block(0.18, 5.4, 0.18), C.steel, M.mul(end, M.t((i / 3) * (half + 0.8), 2.6, 0)))
  for (let y = 0.9; y < 5.3; y += 0.55) kit.add(block(half * 2 + 1.6, 0.035, 0.035), { color: [0.55, 0.2, 0.02], rough: 0.8 }, M.mul(end, M.t(0, y, 0.12)))
  for (let i = -6; i <= 6; i++) kit.add(block(0.035, 4.6, 0.035), { color: [0.55, 0.2, 0.02], rough: 0.8 }, M.mul(end, M.t((i / 6) * (half + 0.7), 2.9, 0.12)))
  for (let i = -4; i <= 4; i++) tyrePile(kit, M.mul(end, M.t(i * (half / 4.2), 0, -1.6)), MS.stack, 3)
  // crews on the staging area
  for (let i = 0; i < 14; i++) walkers.push({ m: flat(line - 14 - (i % 7) * 4), x: (i % 2 ? 1 : -1) * (half + 2.2 + (i % 3) * 0.7), y: 0, z: 0, team: LIVERY[i % 8][0] })
}

const tierShare = ({ ctx }) => clamp(0.3 + ctx.quality.tier.trees * 0.62, 0.45, 1)

/** Fills seats, banks and yards with people. */
function populate({ ctx, P, G, V, half, rand, walkers, flags, sun, lit }, rain) {
  const people = new People()
  const share = tierShare({ ctx })
  const wet = rain > 0.3
  const { stage } = P
  const pick = () => SHIRTS[Math.floor(rand() * SHIRTS.length)]
  const pose = sits => {
    const r = rand()
    if (sits) return r < 0.5 ? POSE.sit : r < 0.68 ? POSE.cap : r < 0.8 ? POSE.clap : r < 0.87 ? POSE.stand : r < 0.93 ? POSE.cheer : r < 0.96 ? POSE.scarf : POSE.photo
    return r < 0.45 ? POSE.stand : r < 0.62 ? POSE.photo : r < 0.8 ? POSE.cheer : r < 0.88 ? POSE.scarf : POSE.stand
  }
  const PONCHO = [[0.55, 0.36, 0.02], [0.5, 0.5, 0.48], [0.03, 0.2, 0.42], [0.5, 0.03, 0.04], [0.04, 0.3, 0.16]]
  const add = (x, y, z, stand, shirt, sky, open, sunny) => {
    const umbrella = wet && open && rand() < 0.42
    const c = wet && open && rand() < 0.7 ? PONCHO[Math.floor(rand() * 5)] : shirt
    people.add(x, y, z, umbrella ? 2.35 : 1.62 + rand() * 0.24, umbrella ? POSE.umbrella : stand, rand(), c, sunny, sky, lit && !open ? 0.12 : 0)
  }
  // fans of one team sit together
  let block_ = null
  let colour = null
  for (const q of V.seats) {
    if (q.m !== block_) {
      block_ = q.m
      colour = rand() < 0.62 ? LIVERY[Math.floor(rand() * 8)][0] : null
    }
    const step = q.stand ? 0.66 : 0.54
    const c0 = M.apply(q.m, [(q.a + q.b) / 2, q.y + 1.1, q.z])
    const sunny = sun(c0[0], c0[1], c0[2])
    const sky = q.roof ? lerp(0.85, 0.5, q.row / q.rows) : 0.95
    for (let x = q.a; x <= q.b; x += step) {
      if (rand() > q.share * share) continue
      const c = M.apply(q.m, [x + (rand() - 0.5) * 0.16, q.y, q.z + (rand() - 0.5) * 0.1])
      add(c[0], c[1], c[2], pose(!q.stand && q.rows > 1), q.team || (colour && rand() < 0.46 ? colour : pick()), sky, !q.roof, sunny)
      if (q.rows > 6 && rand() < 0.004) {
        const [a, b] = LIVERY[Math.floor(rand() * 8)]
        flags.push({ x: c[0], y: c[1] + 2, z: c[2], w: 1.5, h: 1, kind: Math.floor(rand() * 5), a, b, sun: sunny, sky, limp: 0.15 })
      }
    }
  }
  for (const q of walkers) {
    if (rand() > share + 0.15) continue
    const c = M.apply(q.m, [q.x, q.y, q.z])
    add(c[0], c[1], c[2], rand() < 0.8 ? POSE.stand : POSE.photo, q.team || pick(), 0.9, true, sun(c[0], c[1] + 1, c[2]))
  }
  // grass banks: loose groups with blankets of the same colour
  const p = {}
  for (const side of [-1, 1]) {
    for (let s = 0; s < stage.length; s += 0.95) {
      const k = G.bank(s, side)
      if (k < 0.5) continue
      stage.at(s, p)
      const wall = P.wall(s, side)
      for (let d = 4.2; d < 18; d += 1.5) {
        const crowd = Math.sin(s * 0.13 + d * 0.5) * 0.5 + Math.sin(s * 0.041 + d * 0.21 + side) * 0.5
        if (rand() > (0.42 + 0.42 * crowd) * share * k) continue
        const q = s + (rand() - 0.5) * 0.9
        const e = wall + d + (rand() - 0.5) * 0.9
        const c = G.spot(q, side * (half + e))
        add(c.x, c.y - 0.08 + G.hill(q, side, e), c.z, rand() < 0.35 ? POSE.cap : pose(false), crowd > 0.4 && rand() < 0.4 ? LIVERY[Math.floor(s / 60) % 8][0] : pick(), 1, true, sun(c.x, c.y + 2, c.z))
        if (rand() < 0.012) {
          const [a, b] = LIVERY[Math.floor(rand() * 8)]
          flags.push({ x: c.x, y: c.y + G.hill(q, side, e) + 2.1, z: c.z, w: 1.6, h: 1.05, kind: Math.floor(rand() * 5), a, b, sun: 1, sky: 1, limp: 0.15 })
        }
      }
    }
  }
  return people
}

// --- drag race ---------------------------------------------------------------------------------------
/** Amber while waiting, green at the start. */
function dragTree(kit, state) {
  const wait = state.phase === 'countdown'
  const go = state.phase === 'racing' && state.time < 5
  kit.glow[GLOW.neon] = wait ? 1 : 0.02
  kit.glow[GLOW.water] = go ? 1 : 0.02
  kit.glow[GLOW.blink] = 0.02
}

/** Time displays above the finish: they run with the race and stop when a car of the lane is through. */
function dragClock(path, screens) {
  const pr = {}
  const done = [0, 0]
  let last = 0
  return state => {
    if (state.time < last || state.phase === 'countdown' || state.phase === 'menu') done.fill(0)
    last = state.time
    const now = state.phase === 'countdown' || state.phase === 'menu' ? 0 : state.time
    for (const c of state.cars) {
      path.project(c.position.x, c.position.z, pr)
      const lane = pr.lateral < 0 ? 0 : 1
      if (!done[lane] && pr.s >= path.length - 1) done[lane] = now
    }
    const [a, b] = done
    screens.clock.set(a || now, b || now, a && (!b || a <= b) ? 1 : b ? 2 : 0, 0)
  }
}
