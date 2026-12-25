// PACIFIC COAST: highway around a headland, open sea on one side, beaches and cliffs, palms,
// white villas and a hazy coastal range on the other. The sun sets over the water.
import { bell, clamp, lerp, makeRng, smooth } from '../core/math.js'
import { mountainTile } from '../core/erosion.js'
import { noiseTexture, tiled } from '../core/texgen.js'
import { createLamps } from '../core/lamps.js'
import { createGlow, GLOW_GLSL, glowUniforms } from '../core/facade.js'
import { M } from '../core/geo.js'
import { createHalos } from '../fx/glows.js'
import { createRoad } from '../track/road.js'
import { createLand, Field, meshLand } from './land.js'
import { createSurface } from './surface.js'
import { createPlants, createTufts, Items, tuftAtlas } from './scatter.js'
import { createShade } from './shade.js'
import { createKit, GLOW } from './kit.js'
import { createVerge } from './verge.js'
import { createRocks } from './rocks.js'
import { signSheet } from './signs.js'
import { createSpectators, planSpectators } from './spectators.js'
import { createProps } from './props.js'
import { startLights } from './alpine.js'
import { createOcean, createSurf, oceanMaterial } from './water.js'
import { archBridge, beachBar, beachSet, beacon, billboard, coping, CORAL, cottage, FACES, ferrisWheel, flag, grandstand, gulls, hacienda, jetty, lifeguard, lighthouse, pier, sailboat, seaArch, seaStack, SUN, TURQUOISE, villa, yacht } from './coast-props.js'

const rad = Math.PI / 180
// the sun of the evening stands over the sea when seen from the start, slightly to the left
const SUNSET = { sunAzimuth: -14, sunElevation: 5.2 }

export const coast = {
  id: 'coast',
  apron: [56, 150],
  lighting: {
    base: { altitude: 20, groundAlbedo: [0.17, 0.16, 0.12] },
    clear: { sunAzimuth: 118, sunElevation: 46 },
    // a dark, saturated sky needs a short exposure; sun and ambient light on the ground make up for it
    sunset: { ...SUNSET, exposure: 1, sunScale: 1.9, fill: 4.4, fillTint: [1.12, 0.98, 0.92], envGain: 2.4, mie: 1.6, skyTint: [1.3, 0.92, 1.12], tint: [1.03, 0.965, 0.89], saturation: 1.18, cloudCover: 0.5 },
    night: { sunAzimuth: -22, sunElevation: 24 }
  },
  build({ ctx, path, lighting, shadows }) {
    ctx.canopy = true
    ctx.strip = lighting.lamps > 0.05
    // lamps only light the ground beside the road when it is dark
    const dark = lighting.lamps > 0.8
    if (dark) glowUniforms(ctx)
    const { half } = path
    const { quality } = ctx
    const P = plan(path)
    const { SEA, D, beach, bridge, house, pads } = P
    const timing = {}
    const tile = mountainTile(5)
    const T = tiled(tile.data, tile.size)
    const f = {}
    const q = {}

    /** Height of the coastal plain or cliff top a place belongs to. */
    const plateau = (x, z, g) => lerp(g.y, SEA + 7 + noise(x / 640 + 0.3, z / 640) * 16, smooth(70, 300, g.d))
    /** Rock of the lighthouse: broken flanks around a level top. */
    const islet = (x, z) => {
      const d = Math.hypot(x - house.x, z - house.z)
      const r = d + (noise(x / 26 + 0.1, z / 26) - 0.42) * 16 * smooth(9, 18, d)
      if (r > house.r * 2.4) return -1e3
      const y = r < house.r ? lerp(house.y, SEA - 1, smooth(house.r * 0.42, house.r, r) * 0.82 + smooth(house.r * 0.5, house.r * 0.62, r) * 0.18) : SEA - 1 - (r - house.r) * 0.55
      return y + (noise(x / 9, z / 9) - 0.42) * 1.6 * smooth(10, 14, r)
    }
    /** Undisturbed ground: shore and sea bed or rolling hills in front of the coastal range. */
    const nature = (x, z, g) => {
      const d = D(x, z)
      const top = plateau(x, z, g)
      if (d > 0) {
        const y = shoreline(d, top - SEA, beach(x, z), noise(x / 31, z / 31)) + SEA
        return house ? Math.max(y, islet(x, z)) : y
      }
      const inland = -d
      const e = Math.max(0, g.d - half)
      const r = Math.min(inland, e * 1.1)
      const u = noise(x / 330 + 0.4, z / 330 + 0.11)
      // hills are lower inside of the loop
      const inside = path.closed ? smooth(-0.3, 0.3, g.inside) : 0
      const slope = lerp(0.07, 0.46, smooth(0.3, 0.62, u))
      const cap = lerp(lerp(5, 34, smooth(0.32, 0.66, noise(x / 610 + 0.7, z / 610 + 0.2))), 15, inside)
      let h = cap * (1 - Math.exp((-slope * r) / cap))
      h += (noise(x / 70, z / 70) - 0.42) * 5 * smooth(8, 60, r)
      // the evening sun has to pass above the hills and reach the road
      const free = P.sunroom(x, z)
      if (h > free) h = free + (h - free) * 0.2
      h += T(x / 1900 + 0.21, z / 1900 + 0.55) * 190 * smooth(60, 700, inland) * smooth(60, 420, g.d)
      h += (T(x / 7000 + 0.13, z / 7000 + 0.36) * 1250 + 50) * smooth(260, 1900, inland)
      return top + h
    }
    // houses stand on terraces that are cut into the slope
    for (const p of pads) {
      p.y = nature(p.x, p.z, { d: p.d, y: p.road, inside: p.inside }) + 0.5
      p.front = nature(p.x + p.fx * 14, p.z + p.fz * 14, { d: p.d - 13, y: p.road, inside: p.inside })
      p.y = Math.min(p.y, p.front + 4.6)
    }
    const relief = (x, z, g) => {
      let h = nature(x, z, g)
      for (const p of pads) {
        const r = Math.hypot(x - p.x, z - p.z)
        if (r < 34) h = Math.min(h, lerp(p.y - 0.45, h, smooth(15, 34, r)))
      }
      return h
    }
    /** Low coastal scrub, shared by plants, ground colour and distant hills. */
    const scrub = (x, z, y) => smooth(0.4, 0.62, noise(x / 420 + 0.13, z / 420 + 0.71) * 0.6 + noise(x / 118, z / 118) * 0.4) * smooth(-4, -16, D(x, z)) * smooth(520, 240, y)

    const t1 = performance.now()
    const outer = (s, side, e) => {
      path.at(path.closed ? ((s % path.length) + path.length) % path.length : clamp(s, 0, path.length), q)
      return [q.x + q.rx * side * (half + e), q.z + q.rz * side * (half + e)]
    }
    const wet = (s, side, e = 14) => D(...outer(s, side, e)) > 0
    const land = createLand(ctx, path, {
      relief,
      canopy: (x, z, y) => scrub(x, z, y) * 0.8,
      verge: 2.4,
      blend: 8,
      walls: { max: 4.2, from: 2.2, where: (s, side) => !wet(s, side) || (beach(...outer(s, side, 14)) < 0.5 && !P.sheltered(...outer(s, side, 14))) },
      peak: 1500,
      floor: SEA,
      bridges: bridge ? [bridge] : [],
      focus: house ? [{ x: house.x, z: house.z, r: house.r + 4, d: 0 }] : []
    })
    timing.land = performance.now() - t1
    // distance to the waterline, needed by the sea and the ground
    const line = pair(path, (x, z) => {
      const d = D(x, z)
      if (d < -80) return d - 20
      land.probe(x, z, f)
      const r = d - waterline(plateau(x, z, f) - SEA, beach(x, z))
      return house ? Math.min(r, Math.hypot(x - house.x, z - house.z) - house.r * 0.96) : r
    })
    const t2 = performance.now()
    const surface = createSurface(ctx, {
      layers: [
        ['grass', 11, [0x5e552c, 0x8a7a42, 0xad9859, 0xcab475, 0xe1ce99]],
        ['forest', 12, [0x3d3d1f, 0x5a5630, 0x776e3f, 0x948757, 0x566231]],
        ['grit', 14, [0x86704e, 0xa58c67, 0xbfa782, 0xd9c7a5]],
        ['rock', 13, [0x5b4c3c, 0x826d56, 0xa68f71, 0xc4ac8b]],
        ['beach', 15, [0xb59a72, 0xcdb48a, 0xdec9a1, 0xeddebd]]
      ],
      scales: [3.2, 4.4, 2.3, 11, 4.2],
      forest: [0.05, 0.056, 0.024],
      shore: { level: SEA },
      // upright blades catch a low sun that only grazes the ground
      extend: {
        ...(dark ? { pars: GLOW_GLSL, extra: 'axGlow(w, n)' } : null),
        paint: 'n = normalize(n + vec3(uAxSun.x, 0.0, uAxSun.z) * (0.32 * (1.0 - uAxSun.y) * leaf));'
      }
    })
    const { mean } = surface
    timing.surface = performance.now() - t2
    const paint = (x, y, z, ny, g, w) => {
      const e = g.d - half
      const d = D(x, z)
      const b = beach(x, z)
      const sand = smooth(-1.5, 1.5, d) * smooth(0.45, 0.7, b)
      w[0] = Math.max(smooth(0.36, 0.6, noise(x / 150 + 0.2, z / 150)), scrub(x, z, y)) * smooth(4, 20, e) * (d > 0 ? 0 : 1)
      w[1] = smooth(2.2, 0.7, e)
      const under = smooth(SEA + 0.6, SEA - 0.6, y)
      w[2] = smooth(1, 4, d) * smooth(0.6, 0.35, b) * (1 - under * 0.7) * smooth(0.985, 0.93, ny)
      w[3] = Math.max(sand * smooth(0.1, 1.5, e), under * smooth(2, 9, line(x, z)), smooth(SEA + 1.8, SEA + 0.7, y) * smooth(0.2, 0.34, b))
      if (w[3] > 0.5) w[1] *= 1 - w[3]
    }
    const t0 = performance.now()
    let tris = 0
    const skip = (x, z, size) => line(x + size / 2, z + size / 2) > size * 0.75 + 110
    for (const n of meshLand(ctx, land, { paint, material: surface.material, onPatch: m => ctx.root.add(m), skip })) tris = n
    timing.mesh = performance.now() - t0

    const deck = (x, y, z, s, lat) => (land.spanned(s) > 0.02 ? [land.sunlit(x, y + 1.2, z), 1] : land.visibility(x, y, z, s, lat, []))
    createRoad(ctx, path, { verge: { wall: 0.9, trees: 6, share: 0.32, color: [0.08, 0.075, 0.055] }, center: 'double', centerColor: [0.78, 0.5, 0.06], tint: 0.3, dirt: [0.4, 0.33, 0.23], dirtAmount: 0.35 }, deck)
    const t3 = performance.now()
    const signs = signSheet(['apex', 'start', 'go', 'finish', 'stripes', 'volta', 'krato', 'helio', 'nordlys', 'meridian', 'arcus', 'bendLeft', 'bendRight', 'limit80', 'noPassing'], FACES)
    const kit = createKit(ctx, { light: (x, y, z, out) => land.light(x, z, out), signs: signs.raster, extend: dark ? { pars: GLOW_GLSL, extra: 'axGlow(vAxW, n)' } : null })
    kit.bulbs = []
    kit.terraces = []
    kit.glow[GLOW.lamps] = kit.glow[GLOW.neon] = kit.glow[GLOW.water] = lighting.lamps * (dark ? 1.8 : 1)
    const props = createProps(ctx, { path, land, kit, signs })
    const scene = decorate({ ctx, path, land, kit, props, signs, P, lighting, wet, outer })
    illuminate({ ctx, path, land, kit, scene, lighting, SEA, dark })
    timing.props = performance.now() - t3
    const t4 = performance.now()
    createVerge(ctx, land, {
      material: surface.material,
      paint,
      kit,
      stone: [0.44, 0.39, 0.31],
      posts: false,
      barrier: (s, side) => {
        if (Math.abs(land.stepAt(s, side)) > 0.3) return 'none'
        if (scene.gaps.some(g => g.side === side && Math.abs(g.s - s) < g.r)) return 'none'
        const [x, z] = outer(s, side, 9)
        if (wet(s, side) && beach(x, z) > 0.5) return 'none'
        const fall = land.height(x, z) - path.at(s, q).y
        return fall < -1.6 || path.bend(s, 40) * side > 0.007 ? 'rail' : 'none'
      }
    })
    coping(kit, land)
    timing.verge = performance.now() - t4
    kit.finish()

    // --- plants -----------------------------------------------------------------------------
    const t6 = performance.now()
    const plants = createPlants(ctx, scatter({ path, land, P, scene, scrub, tier: quality.tier }), KINDS.map(name => ({ name, seed: 1 })), {
      cells: ['fan', 'palm', 'rings', 'bark', 'needle', 'blossom', 'agave', 'shrub'],
      shadows,
      radius: 64,
      capacity: 260,
      tint: [1.7, 1.65, 1.5]
    })
    createShade(ctx, land, plants.set, { shape: (kind, t) => CROWNS[kind](t) })
    timing.plants = performance.now() - t6
    timing.count = plants.count
    let tufts = null
    if (quality.tier.grass > 0) {
      tuftAtlas(HERBS)
      ctx.job(sow({ ctx, path, land, D, beach, SEA, ground: mean[0].map(v => v * (1 - 0.42 * lighting.wet)), done: t => (tufts = t) }), 2)
    }

    // --- rocks and sea ----------------------------------------------------------------------
    const t5 = performance.now()
    const stones = boulders({ path, land, P, line })
    timing.rocks = createRocks(ctx, land, surface.material, stones.list)
    createSurf(ctx, land, SEA, stones.surf)
    const ocean = createOcean(ctx, land, SEA, {
      material: oceanMaterial(ctx, { wind: [-P.ax, -P.az] }),
      finest: quality.tier.water ? 4 : 6,
      shore: (x, z, out, quick) => {
        out[0] = line(x, z)
        if (quick) return out
        out[1] = beach(x, z)
        out[2] = P.sheltered(x, z)
        return out
      }
    })
    timing.ocean = performance.now() - t5
    timing.sea = ocean.triangles
    return {
      plan: P,
      tris,
      timing,
      land,
      horizon: sky =>
        land.horizon(sky, (x, z, h, up) => {
          if (h < SEA + 0.1) return [0.06, 0.11, 0.13]
          const rock = smooth(0.24, 0.46, 1 - up)
          return [0, 1, 2].map(c => lerp(lerp(mean[0][c], mean[1][c], 0.5), mean[3][c], rock))
        }),
      visibility: (x, y, z) => {
        const g = land.probe(x, z, {})
        return g.exact && g.d < half + 2 && land.spanned(g.s) > 0.02 ? [land.sunlit(x, y + 0.6, z), 1] : land.visibility(x, y, z)
      },
      ground: (x, z) => Math.max(land.height(x, z), SEA),
      surface: { dirt: 0.004 },
      update(frame) {
        plants.update(frame.camera)
        tufts?.update(frame.camera)
        for (const fn of scene.move) fn(frame.time)
        startLights(kit, frame.state)
      }
    }
  }
}

const KINDS = ['fanPalm', 'palm', 'datePalm', 'pine', 'cypress', 'bougainvillea', 'agave', 'shrub']
/** Radius at height t for the baked shadows, both relative to the size of the plant. */
const CROWNS = [
  t => (t < 0.76 ? 0.011 : 0.13 * Math.sin(Math.min(1, (t - 0.74) / 0.2) * 2.4)),
  t => (t < 0.7 ? 0.016 : 0.26 * Math.sin(Math.min(1, (t - 0.68) / 0.3) * 2.4)),
  t => (t < 0.42 ? 0.045 : 0.36 * Math.sin(Math.min(1, (t - 0.38) / 0.5) * 2.4)),
  t => (t < 0.52 ? 0.022 : 0.38 * Math.sin(Math.min(1, (t - 0.48) / 0.48) * 2.6)),
  t => 0.085 * Math.sin(Math.min(1, t * 1.1 + 0.12) * 2.9),
  t => (t < 0.12 ? 0.05 : 0.4 * Math.sin(Math.min(1, t) * 2.8)),
  t => 0.4 * (1 - t * 0.6),
  t => 0.4 * (1 - t * 0.5)
]

/** Furniture, houses and landmarks. Returns places to keep free and things that move. */
function decorate({ ctx, path, land, kit, props, signs, P, lighting, wet, outer }) {
  const { half } = path
  const { SEA, D, beach, bridge, house, pads, dock } = P
  const L = path.length
  const rand = makeRng('coast-props' + Math.round(L))
  const f = {}
  const q = {}
  const spots = [] // { x, z, r } occupied ground
  const gaps = [] // { s, side, r } openings in the guard rails
  const move = []
  const use = (x, z, r) => spots.push({ x, z, r })
  const clear = (x, z, r) => land.probe(x, z, f).d > half + r && spots.every(p => Math.hypot(p.x - x, p.z - z) > p.r + r)
  const seaSide = (s, e = 14) => (wet(s, -1, e) ? -1 : wet(s, 1, e) ? 1 : 0)
  const fromStart = s => (path.closed ? Math.min(s, L - s) : s)

  props.gantry(path.line, { sub: path.closed ? 'start' : 'go' })
  props.ends()
  props.obstacles('concrete')

  // --- seafront landmarks -------------------------------------------------------------------
  if (house) {
    const turn = Math.atan2(P.start.x - house.x, P.start.z - house.z)
    const top = lighthouse(kit, M.mul(M.t(house.x, house.y - 0.3, house.z), M.ry(turn + 0.5)))
    if (lighting.lamps > 0.3) move.push(beacon(ctx, [house.x, house.y - 0.3 + top, house.z], 0.5 * lighting.lamps ** 2))
  }
  if (dock) {
    const m = M.mul(M.t(dock.x, dock.y, dock.z), M.ry(Math.atan2(-dock.dx, -dock.dz)))
    pier(kit, m, signs, { length: dock.length, depth: 11 })
    move.push(ferrisWheel(kit, M.mul(m, M.t(5.4, 0, -dock.length - 13), M.ry(0.5))))
    for (let l = 0; l <= dock.length; l += 5) use(dock.x + dock.dx * l, dock.z + dock.dz * l, 6)
    gaps.push({ s: dock.s, side: dock.side, r: 9 })
  }
  if (bridge) archBridge(kit, path, bridge, SEA)

  // --- houses -------------------------------------------------------------------------------
  pads.forEach((p, i) => {
    const m = M.mul(M.t(p.x, p.y, p.z), M.ry(Math.atan2(p.fx, p.fz)))
    const deep = clamp(p.y - p.front + 2, 3, 8)
    if (i % 3 === 2) hacienda(kit, m, { deep, flip: i % 2 > 0 })
    else villa(kit, m, { deep, seed: i, flip: i % 2 > 0, w: 14 + (i % 4) })
    use(p.x + p.fx * 3, p.z + p.fz * 3, 14)
  })
  // white houses on the slopes across the bay share one mesh
  const far = kit.moving(k => {
    const v = [1, 1]
    let n = 0
    for (let i = 0; i < 900 && n < 70; i++) {
      const a = rand() * 6.283
      const r = path.radius * 0.7 + 90 + rand() ** 1.4 * 900
      const x = path.center.x + Math.cos(a) * r
      const z = path.center.z + Math.sin(a) * r
      const d = D(x, z)
      if (d > -18 || d < -230 || P.away(x, z) < 120 || noise(x / 260 + 0.4, z / 260) < 0.44) continue
      const y = land.height(x, z)
      land.light(x, z, v)
      const [gx, gz] = [D(x + 14, z) - D(x - 14, z), D(x, z + 14) - D(x, z - 14)]
      cottage(k, M.mul(M.t(x, y, z), M.ry(Math.atan2(gx, gz) + (rand() - 0.5) * 0.5)), { w: 7 + rand() * 6, d: 6 + rand() * 2, h: 3.4 + rand() * 2.6, flat: rand() > 0.55, vis: v })
      n++
    }
    if (!n) cottage(k, M.t(path.center.x, SEA - 40, path.center.z), {})
  })
  far.name = 'village'

  // --- start area -----------------------------------------------------------------------------
  const dry = wet(30, 1) && !wet(30, -1) ? -1 : 1
  if (L > 380) {
    for (const s of [13, 33]) {
      const [x, z] = outer(s, dry, 9)
      if (!clear(x, z, 5) || Math.abs(land.stepAt(s, dry)) > 0.3) continue
      grandstand(kit, props.frame(s, dry * (half + 5.4), (-dry * Math.PI) / 2), { w: 18, color: s < 20 ? TURQUOISE : CORAL })
      for (const e of [6, 11]) for (const o of [-5, 5]) use(...outer(s + o, dry, e), 6)
    }
    ;['volta', 'krato', 'helio', 'meridian', 'arcus', 'nordlys'].forEach((name, i) => {
      const s = 50 + i * 12
      if (s > L * 0.25 || Math.abs(land.stepAt(s, dry)) > 0.3) return
      props.board(props.frame(s, dry * (half + 2.6), dry * -0.5), name, 5.6, 1.05)
    })
    ;[CORAL, SUN, TURQUOISE, CORAL, SUN, TURQUOISE].forEach((c, i) => {
      for (const side of [-1, 1]) {
        const s = 5.5 + i * 5.5
        if (Math.abs(land.stepAt(s, side)) < 0.3) flag(kit, props.frame(s, side * (half + 2.1), 0.25 * side), c)
      }
    })
  }
  const watch = planSpectators(path, land, { water: SEA, free: clear, room: 0.35 })
  createSpectators(ctx, watch, { land, kit, lighting })
  spots.push(...watch.spots)

  // --- beaches ----------------------------------------------------------------------------------
  const colors = [CORAL, TURQUOISE, SUN, [0.05, 0.12, 0.3]]
  let towers = 0
  let bar = false
  let last = -1e3
  for (let s = 18; s < L - 12; s += 6.5) {
    const side = seaSide(s, 20)
    if (!side || P.sheltered(...outer(s, side, 20))) continue
    if (beach(...outer(s, side, 14)) < 0.85) continue
    path.at(s, q)
    const look = Math.atan2(q.rx * side, q.rz * side) // towards the water
    if (s - last > 105) {
      const [x, z] = outer(s, side, 17)
      if (clear(x, z, 5)) {
        lifeguard(kit, props.at(x, z, look, 0), signs, { color: towers % 2 ? [0.62, 0.2, 0.12] : [0.05, 0.36, 0.44] })
        use(x, z, 5)
        towers++
        last = s
        continue
      }
    }
    if (!bar && s > 60 && towers) {
      const [x, z] = outer(s, side, 13)
      if (clear(x, z, 8)) {
        beachBar(kit, props.at(x, z, look, 0.5), signs)
        use(x, z, 9)
        bar = true
        continue
      }
    }
    const crowd = fromStart(s) < 260 ? 1 : 0.35
    for (const e of [15, 21.5]) {
      if (rand() > crowd * 0.75) continue
      const [x, z] = outer(s + (rand() - 0.5) * 3, side, e + (rand() - 0.5) * 2.4)
      if (!clear(x, z, 2) || land.height(x, z) < SEA + 1.3) continue
      beachSet(kit, props.at(x, z, look + Math.PI + (rand() - 0.5) * 0.5, 0), colors[Math.floor(rand() * 4)])
      use(x, z, 2)
    }
  }

  // --- harbour in the lagoon -------------------------------------------------------------------
  const hulls = [[0.7, 0.68, 0.64], [0.7, 0.68, 0.64], [0.03, 0.07, 0.18], [0.5, 0.06, 0.04]]
  if (bridge) {
    const to = Math.atan2(bridge.x - bridge.cx, bridge.z - bridge.cz)
    for (const turn of [2.2, 3.5]) {
      const a = to + turn
      const dir = [Math.sin(a), Math.cos(a)]
      // walk out from the middle until the bank rises
      let r = 10
      while (r < bridge.R && land.height(bridge.cx + dir[0] * r, bridge.cz + dir[1] * r) < SEA - 0.4) r += 2
      const length = Math.min(38, r - 14)
      if (length < 18) continue
      const m = M.mul(M.t(bridge.cx + dir[0] * (r + 3), SEA, bridge.cz + dir[1] * (r + 3)), M.ry(a))
      jetty(kit, m, { length: length + 3 })
      for (let l = 8; l < length; l += 8) {
        for (const sd of [-1, 1]) {
          if (rand() < 0.12) continue
          const o = M.mul(m, M.t(sd * 7, 0, -l - 4.6), M.ry((sd * Math.PI) / 2 + Math.PI))
          if (rand() < 0.22) yacht(kit, o, { l: 11 + rand() * 2 })
          else sailboat(kit, o, { l: 8 + rand() * 3, color: hulls[Math.floor(rand() * 4)] })
        }
      }
    }
  }
  // boats at anchor off the coast
  for (let i = 0, n = 0; i < 90 && n < 7; i++) {
    const s = rand() * L
    const side = seaSide(s, 60)
    if (!side) continue
    const [x, z] = outer(s, side, 70 + rand() * 90)
    if (D(x, z) < 45 || P.away(x, z) < 60 || !clear(x, z, 16) || (house && Math.hypot(x - house.x, z - house.z) < 60)) continue
    const m = M.mul(M.t(x, SEA, z), M.ry(rand() * 6.28), M.rz((rand() - 0.5) * 0.05))
    sailboat(kit, m, { l: 8.5 + rand() * 4, color: hulls[Math.floor(rand() * 4)], sails: rand() > 0.6 })
    use(x, z, 16)
    n++
  }
  cruise({ kit, path, P, move })

  // --- signs, boards, lamps ------------------------------------------------------------------------
  const plate = (name, at, side, width, o) => {
    for (let k = 0; k < 7; k++) {
      const s = at + k * 9
      if (s > L - 20 || Math.abs(land.stepAt(s, side)) > 0.3 || land.spanned(s) > 0) continue
      const e = width > 1.5 ? 3.5 : 2.5
      const [x, z] = outer(s, side, e)
      if (!clear(x, z, e - 1.6)) continue
      props.sign(props.frame(s, side * (half + e)), name, width, { height: 1.9, ...o })
      use(x, z, 1.5)
      return
    }
  }
  plate('drive', 128, 1, 3, { posts: 2 })
  plate('beach', 152, 1, 1.05)
  if (dock) plate('surf', Math.max(60, dock.s - 90), 1, 1.1)
  if (house) plate('beacon', 176, 1, 1.05)
  if (bridge) plate('marina', bridge.s - 110, 1, 1.05)
  plate('limit80', L * 0.46, 1, 0.95)
  plate('towns', L * 0.56, 1, 3, { posts: 2 })
  plate('noPassing', L * 0.72, 1, 0.95)
  plate('drive', L * 0.86, 1, 3, { posts: 2 })
  props.chevrons({ radius: 96 })
  ;['apex', 'helio', 'nordlys', 'volta'].forEach((name, i) => {
    for (let k = 0; k < 9; k++) {
      const s = L * (0.2 + i * 0.21) + k * 12
      if (s > L - 40) break
      const side = path.bend(s + 40, 40) > 0 ? 1 : -1
      const [x, z] = outer(s, side, 13)
      if (wet(s, side, 22) || !clear(x, z, 6)) continue
      billboard(kit, props.frame(s, side * (half + 13), side * -0.45), signs, name, { lift: 3.4 })
      use(x, z, 6)
      break
    }
  })
  const lamps = lampPosts({ ctx, path, land, props, lighting, seaSide, fromStart, bridge, spots })
  if (L > 300) {
    const at = [30, L * 0.3, L * 0.6].map(s => {
      const [x, z] = outer(s, seaSide(s, 40) || 1, 40)
      return { x, y: SEA + 13, z, r: 22 }
    })
    if (house) at.push({ x: house.x, y: SEA + 24, z: house.z, r: 20 })
    gulls(ctx, at, ctx.quality.tier.water ? 16 : 8)
  }
  return { spots, gaps, move, lamps }
}

/** Light of street lamps, terraces and globes on everything beside the road, and their glare. */
function illuminate({ ctx, path, land, kit, scene, lighting, SEA, dark }) {
  if (lighting.lamps < 0.3) return
  const f = {}
  const level = (x, z) => Math.max(land.height(x, z, f), SEA)
  const power = lighting.lamps / lighting.exposure
  const warm = [1, 0.7, 0.4]
  const glare = lighting.lamps ** 2
  const halos = scene.lamps.map(l => ({ x: l.x, y: l.top, z: l.z, radius: 1.5, color: [2 * glare, 1.35 * glare, 0.72 * glare] }))
  for (const [x, y, z] of kit.bulbs) halos.push({ x, y, z, radius: 0.85, color: [1.7 * glare, 1.1 * glare, 0.5 * glare] })
  createHalos(ctx, halos)
  if (!dark) return
  const lights = scene.lamps.map(l => ({ x: l.x, y: l.h, z: l.z, power: l.power, color: l.color, k: l.k, reach: l.reach }))
  for (const [x, y, z] of kit.bulbs) {
    const h = clamp(y - level(x, z), 1.8, 3.6)
    lights.push({ x, y: h, z, power: 6 * h * h * power, color: warm, k: 1, reach: 12 })
  }
  for (const [x, , z] of kit.terraces) lights.push({ x, y: 4, z, power: 11 * 16 * power, color: warm, k: 1, reach: 20 })
  const { box } = path
  const margin = 110
  const span = Math.max(box.x1 - box.x0, box.z1 - box.z0) + margin * 2
  createGlow(ctx, { x0: (box.x0 + box.x1 - span) / 2, z0: (box.z0 + box.z1 - span) / 2, span, size: ctx.quality.tier.water ? 1024 : 512, lights, level, lampHeight: 8.2 })
}

/** Street lamps in the town section by the start and around the bridge. */
function lampPosts({ ctx, path, land, props, lighting, seaSide, fromStart, bridge, spots }) {
  const { half } = path
  const n = Math.max(4, Math.round(path.length / 34))
  const period = path.length / n
  const lamps = []
  const p = {}
  const height = 8.2
  // hardly visible in daylight, pools of warm light at night
  const power = (13 * height * height * lighting.lamps ** 5) / lighting.exposure
  // one side for the whole course, so that car bodies can mirror the row
  const side = seaSide(20) > 0 ? -1 : 1
  const e = 1.9
  for (let i = 0; i < n; i++) {
    const s = (i + 0.5) * period
    const near = fromStart(s) < 300 || (bridge && Math.abs(s - bridge.s) < 130)
    if ((!near && i % 6 > 2) || land.spanned(s) > 0) continue
    const wall = land.stepAt(s, side)
    const lift = wall > 0.3 ? wall + 0.2 : 0
    path.at(s, p)
    const turn = side > 0 ? 0 : Math.PI
    props.mast(lift ? props.frame(s, side * (half + 1.95), turn, p.y + lift) : props.frame(s, side * (half + e), turn), { height: height - lift, arm: 2.6, color: [0.6, 0.6, 0.57], thick: 0.075 })
    lamps.push({ s, lat: side * (half - 0.9), h: height, power, color: [1, 0.74, 0.44], k: 2.2, reach: 30 })
    spots.push({ x: p.x + p.rx * side * (half + e), z: p.z + p.rz * side * (half + e), r: 1.4 })
  }
  if (bridge) for (const s of [bridge.start - 3, bridge.end + 3]) for (const sg of [-1, 1]) lamps.push({ s, lat: sg * (half + 1), h: 3.4, power: power * 0.25, color: [1, 0.74, 0.44], k: 1, reach: 18 })
  for (const l of lamps) {
    path.at(l.s, p)
    Object.assign(l, { x: p.x + p.rx * l.lat, z: p.z + p.rz * l.lat, top: p.y + l.h })
  }
  if (!ctx.strip) return lamps
  const lit = s => (lamps.some(l => Math.abs(l.s - s) < period * 0.6) ? 1 : 0)
  createLamps(ctx, path, {
    lamps,
    rows: { period, height, half: [0.36, 0.14], lateral: -side * (half - 0.9), count: 1, radiance: [9, 6.6, 4].map(v => (v * lighting.lamps) / lighting.exposure), share: lit }
  })
  return lamps
}

/** Boats under way: slow, wide ellipses in open water. */
function cruise({ kit, path, P, move }) {
  const { SEA, D, sun, house } = P
  const list = []
  const from = path.at(Math.min(80, path.length * 0.2), {})
  const right = [-sun[1], sun[0]]
  const ring = [0, 1, 2, 3].map(i => [Math.cos(i * 1.5708) * 95, Math.sin(i * 1.5708) * 95])
  // one sail right of the setting sun, others spread over the open water
  for (const [a, r, kind] of [[9, 620, 'sail'], [-9, 900, 'sail'], [24, 460, 'yacht'], [-30, 420, 'sail'], [42, 700, 'yacht']]) {
    const [c, s] = [Math.cos(a * rad), Math.sin(a * rad)]
    const dir = [sun[0] * c + right[0] * s, sun[1] * c + right[1] * s]
    const [x, z] = [from.x + dir[0] * r, from.z + dir[1] * r]
    if (!ring.every(([u, v]) => D(x + u, z + v) > 30 && P.away(x + u, z + v) > 50)) continue
    if (house && Math.hypot(x - house.x, z - house.z) < 130) continue
    list.push({ x, z, kind, dir })
  }
  list.forEach((b, i) => {
    const { bulbs } = kit
    kit.bulbs = null // their lamps travel with them
    const mesh = kit.moving(k => (b.kind === 'sail' ? sailboat(k, M.id(), { l: 11 + (i % 2) * 2, sails: true }) : yacht(k, M.id(), { l: 19 })))
    kit.bulbs = bulbs
    mesh.name = 'boat'
    const way = i % 2 ? 1 : -1
    const speed = b.kind === 'sail' ? 2.4 : 5
    const yaw = Math.atan2(b.dir[0], b.dir[1])
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)]
    move.push(time => {
      const a = i * 1.3 + (time * speed * way) / 90
      const [u, w] = [Math.cos(a) * 90, Math.sin(a) * 38]
      const [du, dw] = [-Math.sin(a) * 90 * way, Math.cos(a) * 38 * way]
      mesh.position.set(b.x + u * c + w * s, SEA + Math.sin(time * 0.9 + i) * 0.12, b.z - u * s + w * c)
      mesh.rotation.set(Math.sin(time * 0.7 + i) * 0.02, Math.atan2(-(du * c + dw * s), du * s - dw * c), (b.kind === 'sail' ? 0.12 : 0) + Math.sin(time * 0.8 + i * 2) * 0.03, 'YXZ')
    })
  })
}

/** Decides where plants grow. Returns the item set for createPlants. */
function scatter({ path, land, P, scene, scrub, tier }) {
  const { half } = path
  const { SEA, D, beach, pads } = P
  const L = path.length
  const items = new Items()
  const rand = makeRng('coast-plants')
  const f = {}
  const q = {}
  const vis = [1, 1]
  const kind = Object.fromEntries(KINDS.map((k, i) => [k, i]))
  const busy = (x, z, r) => scene.spots.some(p => Math.abs(p.x - x) < p.r + r && Math.hypot(p.x - x, p.z - z) < p.r + r)
  const put = (name, x, z, size, { room = 2.4, own = 0.6, sink = 0.12, low = 1.6 } = {}) => {
    const turn = rand() * 6.283
    const tint = rand()
    if (land.probe(x, z, f).d < half + room || busy(x, z, own)) return
    const y = land.height(x, z, f)
    if (y < SEA + low) return
    land.light(x, z, vis)
    items.add(x, y - sink, z, size, turn, kind[name], tint, vis[0], vis[1])
  }
  const beside = (s, side, e) => {
    path.at(path.closed ? ((s % L) + L) % L : clamp(s, 0, L), q)
    return [q.x + q.rx * side * (half + e), q.z + q.rz * side * (half + e)]
  }
  // --- avenue along the start and in front of the beaches
  const town = path.closed ? s => Math.min(s, L - s) < 250 : s => s < 250
  for (const side of [-1, 1]) {
    for (let s = 4 + (side > 0 ? 7 : 0); s < L; s += 14.5) {
      const [a, b, c] = [rand(), rand(), rand()]
      if (land.spanned(s) > 0 || Math.abs(land.stepAt(s, side)) > 0.3) continue
      const [x, z] = beside(s + (a - 0.5) * 2, side, 4 + b * 0.6)
      // further on the rows only continue in groups
      const row = D(x, z) < -14 ? noise(s / 260 + side * 0.31, 0.37) > 0.52 : beach(x, z) > 0.6 && c > 0.35
      if (!town(s) && !row) continue
      put('fanPalm', x, z, 12.5 + rand() * 5, { own: 0.3 })
    }
  }
  // --- low planting right behind the verge
  for (const side of [-1, 1]) {
    for (let s = 3; s < L; s += 2.6 / tier.trees) {
      const [a, b, c, d] = [rand(), rand(), rand(), rand()]
      if (land.spanned(s) > 0) continue
      const e = (Math.abs(land.stepAt(s, side)) > 0.3 ? 3.2 : 2.5) + a * a * 7
      const [x, z] = beside(s, side, e)
      const bed = noise(s / 44 + side * 0.4, 0.61)
      if (D(x, z) > 1 || bed < 0.45) continue
      if (c < 0.3) put('agave', x, z, 0.8 + b * 0.8, { own: 0.4, sink: 0.04, room: 2 })
      else if (d > 0.35) put('shrub', x, z, 0.7 + b * b * 1.3, { own: 0.4, room: 2 })
    }
  }
  // --- leaning coconut palms on the upper beach
  for (let s = 10; s < L; s += 17) {
    for (const side of [-1, 1]) {
      const [x, z] = beside(s, side, 11)
      if (D(x, z) < 2 || beach(x, z) < 0.6 || rand() < 0.42) continue
      const n = 1 + Math.floor(rand() * 3)
      for (let i = 0; i < n; i++) put('palm', ...beside(s + (rand() - 0.5) * 7, side, 7.5 + rand() * 6), 7.5 + rand() * 4.5, { low: 2.2 })
    }
  }
  // --- gardens around the houses
  for (const p of pads) {
    const at = (u, v) => [p.x + p.fz * u + p.fx * v, p.z - p.fx * u + p.fz * v]
    const mix = rand()
    for (const [u, v] of [[-14.5, 2], [-15.5, 9], [15, 4], [16, 11], [-9, 17], [6, 18.5]]) {
      const name = mix > 0.5 ? (rand() > 0.35 ? 'fanPalm' : 'datePalm') : rand() > 0.4 ? 'datePalm' : 'palm'
      put(name, ...at(u + rand() * 2 - 1, v + rand() * 2 - 1), name === 'fanPalm' ? 11 + rand() * 5 : 6.5 + rand() * 3, { own: 0, room: 4 })
    }
    for (let i = -2; i <= 2; i++) put('cypress', ...at(i * 3.4 + rand(), -9.5 - rand()), 7 + rand() * 4, { own: -4, room: 4 })
    for (let i = 0; i < 6; i++) put('bougainvillea', ...at((rand() - 0.5) * 32, 15.4 + rand() * 2), 2.2 + rand() * 1.8, { own: 0, room: 3, sink: 0.05 })
  }
  // --- slopes: scrub everywhere, groves of pines and palms in places
  const step = 6.4 / Math.sqrt(tier.trees)
  const reach = 230
  for (let z = path.box.z0 - reach; z < path.box.z1 + reach; z += step) {
    for (let x = path.box.x0 - reach; x < path.box.x1 + reach; x += step) {
      const px = x + (rand() - 0.5) * step * 1.2
      const pz = z + (rand() - 0.5) * step * 1.2
      const [a, b, c] = [rand(), rand(), rand()]
      if (D(px, pz) > -3) continue
      const d = P.away(px, pz) - half
      if (d < 2 || d > reach) continue
      const thin = lerp(1, 0.45, smooth(80, reach, d))
      const grove = noise(px / 210 + 0.55, pz / 210 + 0.2)
      if (grove > 0.53 && a < smooth(0.53, 0.6, grove) * 0.3 * thin && d > 9) {
        const south = noise(px / 520 + 0.8, pz / 520) > 0.45
        const name = south ? (b > 0.72 ? 'datePalm' : b > 0.3 ? 'fanPalm' : 'palm') : b > 0.28 ? 'pine' : 'cypress'
        put(name, px, pz, { fanPalm: 10 + c * 7, palm: 8 + c * 4, datePalm: 6.5 + c * 3, pine: 8 + c * 5.5, cypress: 7 + c * 5 }[name], { own: 1.5, room: 8 })
        continue
      }
      if (a > (0.12 + 0.75 * scrub(px, pz, 0)) * thin * smooth(1.5, 9, d + b * 4)) continue
      if (d < 34 && c < 0.2) put('agave', px, pz, 0.9 + b * 0.9, { own: 0.5, sink: 0.04 })
      else if (d < 60 && c > 0.975) put('bougainvillea', px, pz, 2 + b * 1.6, { own: 0.8, sink: 0.05 })
      else put('shrub', px, pz, 0.9 + b * b * 2.1, { own: 0.5, room: 2.2 + b })
    }
  }
  return items
}

const HERBS = [{ name: 'grass', seed: 1, keep: 0.05 }, { name: 'grass', seed: 2, keep: 0.05 }]

/** Dry grass beside the road, built during the countdown. */
function* sow({ ctx, path, land, D, beach, SEA, ground, done }) {
  const r = makeRng('coast-tufts')
  const { half } = path
  const herbs = new Items()
  const g = {}
  const v = [1, 1]
  const f = {}
  const per = 1.35 / ctx.quality.tier.grass
  let n = 0
  for (let s = 0; s < path.length; s += 1.05) {
    path.at(s, g)
    for (const side of [-1, 1]) {
      if (land.spanned(s) > 0) continue
      const wall = Math.abs(land.stepAt(s, side)) > 0.3
      for (let e = wall ? 2.4 : 1.2; e < 18; e += per * (1 + e * 0.05)) {
        const w = half + e + (r() - 0.5) * per
        const j = (r() - 0.5) * 1.3
        const x = g.x + g.rx * side * w + g.fx * j
        const z = g.z + g.rz * side * w + g.fz * j
        const [a, b, c, d] = [r(), r(), r(), r()]
        const shore = D(x, z)
        // a few blades hold the dunes, none grow on the open beach
        const dry = shore > 0 ? smooth(9, 1, shore) * lerp(1, 0.45, beach(x, z)) : 1
        if (a > smooth(0.6, 3, e + b * 1.4) * dry * lerp(0.5, 1, smooth(0.3, 0.55, noise(x / 38, z / 38)))) continue
        const y = land.height(x, z, f)
        if (f.d < half + 1 || y < SEA + 1.8) continue
        land.light(x, z, v)
        herbs.add(x, y - 0.02, z, 0.6 + b * 0.7, d * 6.28, c > 0.5 ? 1 : 0, a, v[0], v[1])
      }
    }
    if (++n % 12 === 0) yield
  }
  yield
  done(createTufts(ctx, herbs, HERBS, { ground, radius: 38, capacity: 1500, tint: [1.04, 1, 0.94] }))
}

/** Boulders below the cliffs and around the lighthouse, sea stacks in the surf. */
function boulders({ path, land, P, line }) {
  const { SEA, beach, house, dock, bridge } = P
  const { half } = path
  const rand = makeRng('coast-rocks')
  const list = []
  const surf = []
  const f = {}
  const q = {}
  const drop = (x, z, size) => {
    const [turn, tilt, seed, flat] = [rand() * 6.28, (rand() - 0.5) * 0.6, Math.floor(rand() * 7), 0.6 + rand() * 0.3]
    if (land.probe(x, z, f).d < half + size + 3) return
    const y = land.height(x, z, f)
    if (y < SEA - 2.4) return
    list.push({ x, y, z, size, turn, tilt, seed, flat, moss: 0.4 })
    if (size > 1.6 && y < SEA + 0.1 && y + size > SEA) surf.push({ x, z, r: size * 0.92, power: Math.min(1, size / 4) })
  }
  const quay = (x, z) => {
    if (!dock) return 999
    const u = clamp((x - dock.x) * dock.dx + (z - dock.z) * dock.dz, 0, dock.length + 26)
    return Math.hypot(x - dock.x - dock.dx * u, z - dock.z - dock.dz * u)
  }
  const passage = (x, z) => (bridge ? Math.hypot(x - bridge.x - bridge.ox * 40, z - bridge.z - bridge.oz * 40) : 999)
  const stacks = []
  for (let i = 0; i < 900; i++) {
    path.at(rand() * path.length, q)
    const side = rand() > 0.5 ? 1 : -1
    const e = half + 8 + rand() ** 1.5 * 130
    const [x, z] = [q.x + q.rx * side * e, q.z + q.rz * side * e]
    const w = line(x, z)
    if (P.away(x, z) < half + 8 || quay(x, z) < 17 || P.sheltered(x, z) > 0.4) continue
    const hard = 1 - beach(x, z)
    if (hard < 0.5) {
      // single rocks give the beaches some scale
      if (i % 9 === 0 && w > -5 && w < 7) drop(x, z, 0.5 + rand() ** 2 * 1.5)
      continue
    }
    if (w > -7 && w < 8 && rand() < hard) {
      const n = 1 + Math.floor(rand() * 3)
      for (let k = 0; k < n; k++) drop(x + (rand() - 0.5) * 8, z + (rand() - 0.5) * 8, 0.7 + rand() ** 2.4 * 4.2)
    } else if (w > 14 && w < 95 && stacks.length < 11 && passage(x, z) > 62 && stacks.every(s => Math.hypot(s.x - x, s.z - z) > 24) && (!house || Math.hypot(x - house.x, z - house.z) > 58)) {
      const arch = !stacks.length && w > 26
      const size = arch ? 9.5 : 3.4 + rand() ** 1.6 * 6.5
      stacks.push({ x, z })
      if (arch) {
        // the opening looks along the coast
        const turn = Math.atan2(q.fx, q.fz) + 0.35
        list.push({ x, y: SEA - 0.4, z, size, turn, geo: seaArch(i) })
        for (const k of [-1, 1]) surf.push({ x: x + Math.cos(turn) * k * size, z: z - Math.sin(turn) * k * size, r: size * 0.62, power: 1 })
        continue
      }
      list.push({ x, y: SEA - 0.4, z, size, turn: rand() * 6.28, tilt: (rand() - 0.5) * 0.1, geo: seaStack(i, 1.5 + rand() * 1.4) })
      surf.push({ x, z, r: size * 1.08, power: 1 })
      // broken pieces around its foot
      for (let k = 0; k < 3; k++) {
        const a = rand() * 6.28
        const r = size * (1.15 + rand() * 0.8)
        const s = size * (0.16 + rand() * 0.22)
        const [u, v] = [x + Math.cos(a) * r, z + Math.sin(a) * r]
        list.push({ x: u, y: SEA - 0.5, z: v, size: s, turn: a, tilt: 0.2, seed: k, flat: 0.7, moss: 0.3 })
        surf.push({ x: u, z: v, r: s, power: 0.5 })
      }
    }
  }
  if (house) {
    for (let i = 0; i < 46; i++) {
      const a = rand() * 6.28
      const r = house.r * (0.72 + rand() * 0.55)
      drop(house.x + Math.cos(a) * r, house.z + Math.sin(a) * r, 0.8 + rand() ** 2 * 3)
    }
  }
  return { list, surf }
}

/** Width of a beach below land that stands H high. */
const strand = H => clamp(H * 6, 24, 52)
/** Distance between the upper edge of the shore and the still water. */
const waterline = (H, sand) => lerp(2.2 + H * 0.72, strand(H), sand)

/** Height above the sea for a point d metres beyond the edge of land that stands H high. */
function shoreline(d, H, sand, rough) {
  const at = strand(H)
  let soft
  if (d < at) {
    const u = 1 - d / at
    soft = H * (0.62 * u ** 1.6 + 0.38 * u)
  } else {
    const q = d - at
    soft = q < 40 ? -0.078 * q : -3.1 - (q - 40) * 0.045
  }
  if (sand > 0.995) return Math.max(soft, -18)
  const foot = 2.2 + H * 0.72
  const u = d / foot
  // broken cliff: an edge, a steep face with a ledge, a shallow shelf below
  const ledge = 0.28 * smooth(0.35, 0.6, rough)
  const hard = u < 1.12 ? lerp(H, -0.9, smooth(0.16, 0.62, u) * (1 - ledge) + smooth(0.6, 1.12, u) * ledge) : -0.9 - (d - foot * 1.12) * 0.13
  return Math.max(lerp(hard, soft, sand), -18)
}

const noise = tiled(noiseTexture().fields.r, noiseTexture().size)

/** Evaluates fn on a fine raster around the course and a coarse one for the far coast. */
function pair(path, fn) {
  const { box, center } = path
  const m = 460
  const near = new Field(box.x0 - m, box.z0 - m, 8, Math.ceil((box.x1 - box.x0 + m * 2) / 8) + 2, Math.ceil((box.z1 - box.z0 + m * 2) / 8) + 2).fill(fn)
  const R = 3072
  const far = new Field(center.x - R, center.z - R, 48, (R * 2) / 48 + 1, (R * 2) / 48 + 1).fill((x, z) => (near.inside(x, z) ? near.at(x, z) : fn(x, z)))
  return (x, z) => (near.inside(x, z) ? near.at(x, z) : far.inside(x, z) ? far.at(x, z) : 400)
}

const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}

/**
 * Coastline for any course. The land is a headland that carries the course plus a mainland
 * behind it; the direction of the open sea is the one that gives the best views.
 */
const plans = new WeakMap()
function plan(path) {
  if (plans.has(path)) return plans.get(path)
  const { half } = path
  const q = {}
  const P = []
  for (let s = 0; s <= path.length; s += 6) {
    path.at(Math.min(s, path.length), q)
    P.push({ s, x: q.x, y: q.y, z: q.z, rx: q.rx, rz: q.rz, fx: q.fx, fz: q.fz })
  }
  let low = Infinity
  for (const p of P) low = Math.min(low, p.y)
  const SEA = low - 5
  const start = P[0]
  const az = path.yaw[0] - SUNSET.sunAzimuth * rad
  const sun = [-Math.sin(az), -Math.cos(az)]

  let best = null
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2
    const c = outline(path, P, [Math.cos(a), Math.sin(a)], sun)
    let score = 0
    for (let k = 0; k < P.length; k += 3) {
      const p = P[k]
      const wet = side => [14, 70].reduce((n, e) => n + (c.at(p.x + p.rx * side * (half + e), p.z + p.rz * side * (half + e)) > 0 ? 1 : 0), 0)
      const [sl, sr] = [wet(-1), wet(1)]
      const early = p.s < 260 || (path.closed && p.s > path.length - 110) ? 2.5 : 1
      score += (Math.max(sl, sr) - Math.min(sl, sr) * 1.6) * early
    }
    score /= P.length / 3
    // open water below the setting sun
    score += 0.5 * (Math.cos(a) * sun[0] + Math.sin(a) * sun[1])
    for (const s of [0, 90, 200]) {
      path.at(Math.min(s, path.length), q)
      for (const r of [160, 420, 1100, 2400]) score += c.at(q.x + sun[0] * r, q.z + sun[1] * r) > 0 ? 0.16 : -0.1
    }
    if (!best || score > best.score) best = { score, ...c }
  }
  const [ax, az_] = best.axis
  // distance to the centre line, and how high hills may rise before they shade the course
  const m = 460
  const road = new Field(path.box.x0 - m, path.box.z0 - m, 16, Math.ceil((path.box.x1 - path.box.x0 + m * 2) / 16) + 2, Math.ceil((path.box.z1 - path.box.z0 + m * 2) / 16) + 2).fill((x, z) => {
    let d2 = Infinity
    for (const p of P) d2 = Math.min(d2, (x - p.x) ** 2 + (z - p.z) ** 2)
    return Math.sqrt(d2)
  })
  const shaded = road.like().fill((x, z) => {
    for (let l = 0; l < 300; l += 12) if (road.at(x - sun[0] * l, z - sun[1] * l) < half + 10) return 2.5 + l * 0.15
    return 300
  })
  const away = (x, z) => (road.inside(x, z) ? road.at(x, z) : 460)
  // natural shorelines wander, more so away from the course
  const free = (x, z) => {
    const r = away(x, z)
    return best.at(x, z) + (noise(x / 560 + 0.4, z / 560) - 0.42) * 110 * smooth(70, 420, r) + (noise(x / 140, z / 140 + 0.6) - 0.42) * 34 * smooth(26, 130, r)
  }
  const bridge = findBridge(path, best.at, SEA)
  const raw = (x, z) => {
    const d = free(x, z)
    return bridge ? -smin(-d, -basin(bridge, x, z), 14) : d
  }

  /** Beaches alternate with cliffs; the start always has a beach. */
  const rand = makeRng('coast' + Math.round(path.length))
  const phase = rand()
  const share = P.map(p => {
    const toStart = path.closed ? Math.min(p.s, path.length - p.s + 40) : p.s
    const first = smooth(235, 185, toStart)
    const wave = smooth(0.35, 0.6, Math.sin((p.s / 330 + phase) * Math.PI * 2) * 0.5 + 0.5)
    const inlet = bridge ? smooth(50, 95, Math.abs(p.s - bridge.s)) : 1
    return Math.max(first, wave * smooth(9.5, 7.5, p.y - SEA)) * smooth(11, 8.5, p.y - SEA) * inlet
  })
  const beach = pair(path, (x, z) => {
    let sum = 0
    let v = 0
    let near = Infinity
    for (let k = 0; k < P.length; k += 2) {
      const d2 = (x - P[k].x) ** 2 + (z - P[k].z) ** 2
      const w = 1 / (d2 * d2 + 4e5)
      sum += w
      v += w * share[k]
      near = Math.min(near, d2)
    }
    // far coasts are mostly rock, the basin behind the bridge has gentle banks
    const b = lerp(v / sum, 0.15, smooth(300, 700, Math.sqrt(near)))
    return bridge ? lerp(b, 0.35, smooth(-14, 22, bridge.R - Math.hypot(x - bridge.cx, z - bridge.cz))) : b
  })
  const D = pair(path, raw)
  const house = findRock(path, D, away, SEA)
  const sunroom = (x, z) => (shaded.inside(x, z) ? shaded.at(x, z) : 300)
  /** 1 on the lagoon behind the bridge, where no swell arrives. */
  const sheltered = (x, z) => {
    if (!bridge) return 0
    const u = (x - bridge.x) * bridge.ox + (z - bridge.z) * bridge.oz
    return smooth(22, -14, u) * smooth(bridge.R + 40, bridge.R + 20, Math.hypot(x - bridge.cx, z - bridge.cz))
  }
  const out = { SEA, D, beach, bridge, house, sunroom, sheltered, away, ax, az: az_, sun, start, P, score: best.score, pads: findPads(path, D, away), dock: findDock(path, { D, beach, away, sun, house }) }
  plans.set(path, out)
  return out
}

/** Basin inside of the course and the channel that joins it to the sea, positive over water. */
function basin(b, x, z) {
  const round = b.R - Math.hypot(x - b.cx, z - b.cz)
  // the channel runs across the course from the open water to the basin
  const u = (x - b.x) * b.ox + (z - b.z) * b.oz
  const v = Math.abs((x - b.x) * -b.oz + (z - b.z) * b.ox)
  const wide = b.r + Math.max(0, u - 10) * 0.5 + Math.max(0, -u - 34) * 0.35
  const channel = u > 160 || u < -b.R ? -99 : wide - v
  return Math.max(round, channel)
}

/** Straight, high section with the sea on one side and room for a basin on the other. */
function findBridge(path, raw, SEA) {
  const { half } = path
  if (path.length < 700) return null
  const q = {}
  let best = null
  for (let s = 220; s < path.length - 230; s += 8) {
    path.at(s, q)
    const bend = Math.abs(path.bend(s, 60))
    const H = q.y - SEA
    if (bend > 1 / 130 || H < 5.8 || path.ramps.some(r => s > r.start - 80 && s < r.end + 140)) continue
    if (path.obstacles.some(o => Math.hypot(o.x - q.x, o.z - q.z) < 60)) continue
    for (const side of [-1, 1]) {
      const at = e => [q.x + q.rx * side * e, q.z + q.rz * side * e]
      if (raw(...at(half + 10)) < 4 || raw(...at(half + 80)) < 55) continue
      let R = 0
      for (let r = 46; r <= 104; r += 4) if (path.project(...at(-(r + half + 3)), {}).distance > r + half + 1.5) R = r
      if (!R) continue
      const score = H * 0.12 + R * 0.03 - bend * 90
      if (!best || score > best.score) {
        const c = at(-(R + half + 3))
        const l = Math.hypot(q.rx, q.rz)
        const r = 25
        const reach = r - 2.2 - H * 0.1
        best = { score, s, side, H, R, r, x: q.x, y: q.y, z: q.z, ox: (q.rx * side) / l, oz: (q.rz * side) / l, cx: c[0], cz: c[1], start: s - reach, end: s + reach }
      }
    }
  }
  return best
}

/** Building sites on the land side: place, direction of the front, distance and height of the road. */
function findPads(path, D, away) {
  const { half } = path
  const L = path.length
  const q = {}
  const list = []
  const wanted = [70, 140, 212]
  for (let s = 310; s < L - 180; s += 130) wanted.push(s)
  if (path.closed) wanted.push(L - 130, L - 62)
  for (const s0 of wanted) {
    if (s0 > L - 20) continue
    let best = null
    for (let s = Math.max(58, s0 - 30); s <= s0 + 30; s += 10) {
      path.at(Math.min(s, L), q)
      for (const side of [-1, 1]) {
        for (const e of [30, 37, 45, 55]) {
          const [x, z] = [q.x + q.rx * side * (half + e), q.z + q.rz * side * (half + e)]
          if (away(x, z) < half + e - 4 || list.some(p => Math.hypot(p.x - x, p.z - z) < 52)) continue
          if ([[0, 0], [17, 0], [-17, 0], [0, 17], [0, -17]].some(([a, b]) => D(x + a, z + b) > -7)) continue
          const cost = e * 0.02 + Math.abs(s - s0) * 0.008
          // fronts look at the road and at the drivers who come closer
          if (!best || cost < best.cost) best = { cost, x, z, fx: -q.rx * side - q.fx * 0.4, fz: -q.rz * side - q.fz * 0.4, d: half + e, road: q.y, inside: path.closed ? side * path.inner : 0 }
        }
      }
    }
    if (!best) continue
    const l = Math.hypot(best.fx, best.fz)
    best.fx /= l
    best.fz /= l
    list.push(best)
  }
  return list
}

/** Pier from a beach near the start; its head should stand beside the setting sun. */
function findDock(path, { D, beach, away, sun, house }) {
  const { half } = path
  const q = {}
  const from = path.at(Math.min(10, path.length), {})
  const angle = (x, z) => {
    const a = Math.atan2(x - from.x, z - from.z) - Math.atan2(sun[0], sun[1])
    return Math.atan2(Math.sin(a), Math.cos(a))
  }
  const length = 78
  let best = null
  for (let s = 70; s < Math.min(path.length * 0.4, 420); s += 12) {
    path.at(s, q)
    for (const side of [-1, 1]) {
      const at = e => [q.x + q.rx * side * (half + e), q.z + q.rz * side * (half + e)]
      const [x, z] = at(4)
      if (D(...at(16)) < 4 || beach(...at(16)) < 0.7) continue
      for (let t = -50; t <= 50; t += 10) {
        const [c, k] = [Math.cos(t * rad), Math.sin(t * rad)]
        const [dx, dz] = [(q.rx * c - q.rz * k) * side, (q.rx * k + q.rz * c) * side]
        let free = D(x + dx * 45, z + dz * 45) > 12 && D(x + dx * 100, z + dz * 100) > 40
        for (let l = 12; l < 110 && free; l += 8) {
          const [u, v] = [x + dx * l, z + dz * l]
          free = away(u, v) > half + 5 + l * 0.4 && (!house || Math.hypot(u - house.x, v - house.z) > 64)
        }
        if (!free) continue
        const [hx, hz] = [x + dx * (length + 12), z + dz * (length + 12)]
        const r = Math.hypot(hx - from.x, hz - from.z)
        const a = angle(hx, hz)
        const across = Math.abs(((hx - from.x) * dz - (hz - from.z) * dx) / r)
        const cost = Math.abs(Math.abs(a) - 7 * rad) * 8 + Math.abs(r - 240) / 150 + (1 - across) * 0.7 + (house && Math.abs(a - angle(house.x, house.z)) < 7 * rad ? 1 : 0)
        if (!best || cost < best.cost) best = { cost, s, side, x, y: q.y + 0.14, z, dx, dz, length }
      }
    }
  }
  return best
}

/** Rock for the lighthouse: off the coast and close to where the start straight points. */
function findRock(path, D, away, SEA) {
  const p = path.at(Math.min(50, path.length * 0.1), {})
  let best = null
  for (let a = -11; a <= 60; a += 1.5) {
    for (let r = 200; r <= 520; r += 20) {
      const yaw = p.yaw - a * rad
      const [x, z] = [p.x - Math.sin(yaw) * r, p.z - Math.cos(yaw) * r]
      const d = D(x, z)
      if (d < 44 || d > 210 || away(x, z) < path.half + 52) continue
      const cost = Math.abs(a + 4.5) * 0.5 + Math.abs(r - 330) / 70 + d / 70
      if (!best || cost < best.cost) best = { cost, x, z, r: 25, y: SEA + 9.5 }
    }
  }
  return best
}

/** Signed distance to the edge of the land, positive over the sea, for the sea direction a. */
function outline(path, P, axis, sun) {
  const [ax, az] = axis
  const { center, half } = path
  const L = P.map(p => (p.x - center.x) * -az + (p.z - center.z) * ax)
  const T = P.map(p => (p.x - center.x) * ax + (p.z - center.z) * az)
  const l0 = Math.min(...L)
  const l1 = Math.max(...L)
  const t0 = Math.min(...T)
  const t1 = Math.max(...T)
  const n = Math.max(2, Math.ceil((l1 - l0) / 9))
  const step = Math.max((l1 - l0) / n, 0.01)
  const env = new Float32Array(n + 1).fill(-Infinity)
  for (let i = 0; i + 1 < P.length; i++) {
    const m = Math.max(1, Math.ceil(Math.abs(L[i + 1] - L[i]) / 3))
    for (let k = 0; k <= m; k++) {
      const c = Math.round((lerp(L[i], L[i + 1], k / m) - l0) / step)
      env[c] = Math.max(env[c], lerp(T[i], T[i + 1], k / m))
    }
  }
  const deep = t0 - 4000
  const pts = [[l0, deep]]
  for (let k = 0; k <= n; k++) if (env[k] > -1e9) pts.push([l0 + k * step, env[k]])
  pts.push([l1, deep])
  // the mainland reaches a little into the course and curves back into bays on both sides
  const base = t0 + (t1 - t0) * 0.1 - 6
  const [sl, st] = [sun[0] * -az + sun[1] * ax, sun[0] * ax + sun[1] * az]
  const angle = Math.atan2(sl, st)
  // where the sun stands along the coast the land has to make room for it
  const give = Math.max(0, Math.tan(Math.min(Math.abs(angle) - 68 * rad, 1.2)))
  const mainland = (t, l) => {
    const u = l < l0 ? l0 - l : l > l1 ? l - l1 : 0
    const open = u > 0 && Math.sign(l - (l0 + l1) / 2) === Math.sign(sl) ? give : 0
    const edge = base - 85 * bell((u - 230) / 230) - u * open
    return (t - edge) / Math.hypot(1, open)
  }
  // capes frame the open water, never in front of the sun
  const capes = []
  for (const [a, b, r0, r1] of [
    [[l0 - 2500, base - 700], [l0 - 1420, t1 + 1950], 700, 110],
    [[l1 + 2100, base - 700], [l1 + 1380, t1 + 850], 640, 120]
  ]) {
    for (let k = 0; k < 9; k++) {
      const close = [0.35, 0.7, 1].some(t => {
        const w = Math.atan2(lerp(a[0], b[0], t) - (l0 + l1) / 2, lerp(a[1], b[1], t) - (t0 + t1) / 2) - angle
        return Math.abs(Math.atan2(Math.sin(w), Math.cos(w))) < 17 * rad
      })
      if (!close) break
      b[1] -= 420
    }
    if (b[1] > a[1]) capes.push([a, b, r0, r1])
  }
  const at = (x, z) => {
    const l = (x - center.x) * -az + (z - center.z) * ax
    const t = (x - center.x) * ax + (z - center.z) * az
    let d2 = Infinity
    let inside = false
    for (let k = 0; k + 1 < pts.length; k++) {
      const [al, at_] = pts[k]
      const [bl, bt] = pts[k + 1]
      const [ex, ey] = [bl - al, bt - at_]
      const u = clamp(((l - al) * ex + (t - at_) * ey) / (ex * ex + ey * ey || 1), 0, 1)
      d2 = Math.min(d2, (l - al - ex * u) ** 2 + (t - at_ - ey * u) ** 2)
      if (l >= al && l < bl && t < at_ + (ey * (l - al)) / (ex || 1)) inside = true
    }
    let d = smin((inside ? -1 : 1) * Math.sqrt(d2) - half, mainland(t, l), 70)
    for (const [a, b, r0, r1] of capes) {
      const [ex, ey] = [b[0] - a[0], b[1] - a[1]]
      const u = clamp(((l - a[0]) * ex + (t - a[1]) * ey) / (ex * ex + ey * ey), 0, 1)
      d = smin(d, Math.hypot(l - a[0] - ex * u, t - a[1] - ey * u) - lerp(r0, r1, u), 260)
    }
    return d
  }
  return { at, axis }
}
