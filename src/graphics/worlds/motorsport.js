// APEX MOTORSPORT: permanent circuit on race day in green, wooded hills. The same venue turns
// into a drag strip for short straight courses. All positions follow from the plan of the
// course (motorsport-plan.js), nothing here knows a particular track.
import { clamp, lerp, makeRng, mod, smooth } from '../core/math.js'
import { asphaltTexture, tiled } from '../core/texgen.js'
import { M } from '../core/geo.js'
import { createRoad } from '../track/road.js'
import { createLamps } from '../core/lamps.js'
import { createGlow, GLOW_GLSL, glowUniforms } from '../core/facade.js'
import { createHalos } from '../fx/glows.js'
import { startLights } from './alpine.js'
import { createLand, meshLand } from './land.js'
import { createSurface } from './surface.js'
import { createPlants, Items } from './scatter.js'
import { createShade } from './shade.js'
import { createKit, SURF } from './kit.js'
import { signSheet } from './signs.js'
import { createProps, face } from './props.js'
import { FACES, SPONSORS } from './motorsport-signs.js'
import { LEAD, plan } from './motorsport-plan.js'
import { buildBarriers, createFence, createTrackside, landHooks, LAWN, MEADOW, tracksideHooks, TRAP } from './motorsport-ground.js'

export const motorsport = {
  id: 'motorsport',
  lighting: {
    base: { altitude: 420, groundAlbedo: [0.13, 0.15, 0.08] },
    clear: { sunElevation: 46, sunAzimuth: 128, cloudCover: 0.42, cloudShadow: 0.4, exposure: 1.62, saturation: 1.1 },
    sunset: { sunElevation: 11, sunAzimuth: 58, lamps: 0.55 },
    night: { lamps: 1, cityGlow: [0.012, 0.011, 0.01] },
    rain: { lamps: 0.7 }
  },
  build({ ctx, path, lighting, shadows }) {
    const P = plan(path)
    const { stage } = P
    const lit = lighting.lamps > 0.05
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

    // --- landscape ----------------------------------------------------------------------------
    const relief = (x, z, f) => {
      const e = Math.max(0, f.d - half)
      const u = noise(x / 520 + 0.4, z / 520 + 0.11)
      const v = noise(x / 210 + 0.8, z / 210 + 0.31)
      const outside = smooth(0.35, -0.3, f.inside)
      const R = Math.max(0, Math.hypot(x - center.x, z - center.z) - stage.radius)
      let out = f.y + (v - 0.5) * 3.4 * smooth(40, 110, e)
      out += outside * (smooth(50, 330, e) * (6 + 34 * u * u) + smooth(150, 900, e) * 46 * noise(x / 1100, z / 1100 + 0.6))
      out += smooth(500, 2300, R) * (60 + 260 * noise(x / 2600 + 0.3, z / 2600 + 0.2) ** 1.5)
      return out
    }
    const canopy = (x, z, y) => smooth(0.47, 0.6, noise(x / 640 + 0.13, z / 640 + 0.71) * 0.58 + noise(x / 170, z / 170) * 0.42)
    let done = clock('land')
    const land = createLand(ctx, stage, { relief, canopy, verge: 20, blend: 60, margin: 420, peak: 420, tuck: (s, side) => Math.max(4.6, P.wall(s, side) + 2.5) })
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
      wear: 0.95,
      patches: 0.18,
      dirtAmount: 0.12,
      start: path.closed,
      grid: path.closed
    }
    const see = (x, y, z, s, lat) => land.visibility(x, y, z, s, lat, [])
    const road = createRoad(ctx, path, style, see)
    const asphalt = road.material.uniforms.uAsphalt

    done = clock('trackside')
    const trackside = createSurface(ctx, { layers, scales: [2.6, 3.4, 2.2, 12, 5], rock: [0.5, 0.75], share: surface, extend: tracksideHooks(ctx, { asphalt, lit, strip: P.kind === 'strip' }) })
    P.meadow = (x, z, e) => smooth(2, 12, e) * smooth(0.42, 0.62, noise(x / 90, z / 90))
    timing.strip = createTrackside(ctx, land, P, { material: trackside.material })
    done()

    // --- woods --------------------------------------------------------------------------------
    done = clock('trees')
    const items = new Items()
    const rand = makeRng('motorsport')
    const f = {}
    const vis = [1, 1]
    const gap = 7.4 / Math.sqrt(ctx.quality.tier.trees)
    const reach = 300
    for (let z = stage.box.z0 - reach; z < stage.box.z1 + reach; z += gap) {
      for (let x = stage.box.x0 - reach; x < stage.box.x1 + reach; x += gap) {
        const px = x + (rand() - 0.5) * gap * 1.1
        const pz = z + (rand() - 0.5) * gap * 1.1
        const [pick, size, turn, tint] = [rand(), rand(), rand(), rand()]
        const c = canopy(px, pz, 0)
        if (c < 0.05 || pick > c) continue
        land.probe(px, pz, f)
        const wall = f.exact ? P.wall(f.s, f.side) : 30
        if (f.d < half + wall + 9 || f.d > reach) continue
        land.light(px, pz, vis)
        items.add(px, land.height(px, pz, f) - 0.15, pz, lerp(9, 19, size), turn * 6.28, Math.floor(tint * 3.99), size, vis[0], vis[1])
      }
    }
    const plants = createPlants(ctx, items, [{ name: 'broad', seed: 1 }, { name: 'broad', seed: 2 }, { name: 'spruce', seed: 1 }, { name: 'birch', seed: 1 }], { cells: ['leaves', 'spruce', 'bark'], shadows, radius: 60, tint: [1.5, 1.5, 1.35] })
    createShade(ctx, land, plants.set)
    timing.count = plants.count
    done()

    done = clock('mesh')
    const paint = (x, y, z, ny, q, w) => {
      w[0] = smooth(0.35, 0.65, noise(x / 145, z / 145))
    }
    let tris = 0
    for (const n of meshLand(ctx, land, { paint, material: surface.material, onPatch: m => ctx.root.add(m) })) tris = n
    done()

    // --- barriers and boards --------------------------------------------------------------------
    done = clock('kit')
    const signs = signSheet(['apex', 'start', 'volta', 'krato', 'helio', 'nordlys', 'meridian', 'arcus', 'checker'], FACES)
    ctx.canopy = false // the baked map only holds for the ground
    const kit = createKit(ctx, { light: (x, y, z, out) => land.light(x, z, out), signs: signs.raster, cell: 230, extend: lit ? { pars: GLOW_GLSL, extra: 'axGlow(vAxW, n)' } : null })
    ctx.canopy = true
    const props = createProps(ctx, { path: stage, land, kit, signs })
    const kindAt = (s, side) => {
      const m = P.mood(s)
      if (P.kind === 'strip') return 'wall+'
      if (P.wall(s, side) > 11) return 'tyres'
      return m === 'start' || m === 'arena' ? 'wall+' : 'rail'
    }
    const fences = buildBarriers(kit, P, kindAt, { stack: SURF.tyres, belt: SURF.stripes })
    createFence(ctx, P, land, fences, { lit })
    let k = 0
    for (let s = 6; s < stage.length - 6; s += 9) {
      for (const side of [-1, 1]) {
        if (!kindAt(s, side).startsWith('wall')) continue
        const m = M.mul(props.frame(s, side * (half + P.wall(s, side) + 0.02), -side * Math.PI / 2, stage.at(s, f).y), M.t(0, 0.52, 0))
        const name = SPONSORS[k++ % SPONSORS.length]
        kit.add(face(5.4, 0.72, signs.uv(name)), { color: [1, 1, 1], surf: SURF.sign }, m)
      }
    }
    props.gantry(P.lead + (path.closed ? 0 : 6))
    props.obstacles('tyres')
    kit.finish()
    done()
    return {
      land,
      tris,
      timing,
      P,
      horizon: sky => land.horizon(sky, (x, z, h) => [0, 1, 2].map(c => lerp(surface.mean[0][c], [0.02, 0.034, 0.018][c], canopy(x, z, h)))),
      visibility: (x, y, z) => land.visibility(x, y, z),
      ground: (x, z) => land.height(x, z),
      surface: { dirt: 0.002, roughness: 0.12 },
      update(frame) {
        plants.update(frame.camera)
        startLights(kit, frame.state)
      }
    }
  }
}
