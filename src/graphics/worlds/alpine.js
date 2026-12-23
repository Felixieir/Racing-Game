// ALPINE PASS: valley road between a mountain lake and steep, forested flanks below
// snow covered peaks.
import { clamp, lerp, makeRng, sat, smooth } from '../core/math.js'
import { mountainTile } from '../core/erosion.js'
import { tiled } from '../core/texgen.js'
import { createRoad } from '../track/road.js'
import { createLand, meshLand } from './land.js'
import { createSurface } from './surface.js'
import { createPlants, Items } from './scatter.js'
import { createShade } from './shade.js'

export const alpine = {
  id: 'alpine',
  lighting: { base: { altitude: 900, groundAlbedo: [0.11, 0.14, 0.08] } },
  build({ ctx, path, lighting, shadows }) {
    ctx.canopy = true
    const { half } = path
    const tile = mountainTile(5)
    const T = tiled(tile.data, tile.size)
    const noise = tiled(ctx.noise.fields.r, ctx.noise.size)
    const [cx, cz] = [path.center.x, path.center.z]
    const sun = lighting.sunDir
    const sunAz = Math.atan2(sun[2], sun[0])
    const sunEl = Math.asin(sun[1])
    const gap = smooth(0.62, 0.3, sunEl) // low sun needs an opening between the peaks
    let low = Infinity
    for (let i = 0; i < path.count; i++) low = Math.min(low, path.y[i])
    const lake = low - 5.5

    const relief = (x, z, f) => {
      const R = Math.hypot(x - cx, z - cz)
      const reach = Math.max(0, R - path.radius)
      const u = noise(x / 460 + 0.4, z / 460 + 0.11)
      const e = Math.max(0, f.d - half)
      let out = 0
      const mix = smooth(-0.35, 0.3, f.inside)
      if (mix < 1) {
        // flank outside: rises quickly, then levels out into rolling alps
        const open = smooth(0.4, 0.68, noise(x / 1900 + 0.9, z / 1900 + 0.3))
        const slope = lerp(0.72, 0.12, open)
        const cap = lerp(74, 16, open)
        out = f.y + cap * (1 - Math.exp((-slope * e * (0.5 + 0.9 * u)) / cap))
        const mid = T(x / 2300 + 0.21, z / 2300 + 0.55)
        out += (mid - 0.12) * 330 * smooth(40, 620, e)
        let amp = smooth(260, 1900, reach)
        if (gap > 0 && amp > 0) {
          let da = Math.abs(Math.atan2(z - cz, x - cx) - sunAz)
          if (da > Math.PI) da = Math.PI * 2 - da
          amp *= 1 - gap * 0.86 * smooth(0.8, 0.25, da)
        }
        if (amp > 0) out += amp * (T(x / 7600 + 0.13, z / 7600 + 0.36) * 1700 + 40)
      }
      if (mix > 0) {
        // basin with a lake inside
        const inn = lerp(f.y, lake - 9, smooth(3, 78, e) * (0.62 + 0.5 * u)) + (u - 0.5) * 7 * smooth(10, 50, e)
        out = lerp(out, inn, mix)
      }
      return out
    }
    const treeline = 330
    /** Woodland density 0..1, shared by trees, ground cover, ambient light and distant tint. */
    const canopy = (x, z, y) => {
      const c = smooth(0.4, 0.58, noise(x / 700 + 0.13, z / 700 + 0.71) * 0.62 + noise(x / 190, z / 190) * 0.38)
      const line = smooth(treeline + 60, treeline - 70, y + noise(x / 420, z / 420) * 120)
      return c * line * smooth(lake + 1, lake + 5, y)
    }
    const timing = {}
    const t1 = performance.now()
    const land = createLand(ctx, path, { relief, canopy, verge: 2.4, blend: 26, walls: { max: 4.2, from: 2.4 }, peak: 2100, tunnels: [], tunnelCover: 12 })
    timing.land = performance.now() - t1
    const t2 = performance.now()
    const surface = createSurface(ctx, {
      layers: [
        ['grass', 1],
        ['forest', 2],
        ['gravel', 4],
        ['rock', 3],
        ['snow', 5]
      ]
    })
    timing.surface = performance.now() - t2
    const paint = (x, y, z, ny, f, w) => {
      const e = f.d - half
      w[0] = noise(x / 145, z / 145) * smooth(8, 30, e)
      w[1] = smooth(3.2, 0.6, e) + smooth(2.2, 0, y - lake) * 0.9
      w[2] = smooth(520, 760, y + noise(x / 800, z / 800) * 260) * 0.45
      w[3] = smooth(700, 900, y + noise(x / 1000 + 0.3, z / 1000) * 420 - 210)
    }
    const items = new Items()
    const rand = makeRng('alpine')
    const step = 6.2 / Math.sqrt(ctx.quality.tier.trees)
    const f = {}
    const vis = [1, 1]
    const t3 = performance.now()
    const reach = 260
    for (let z = path.box.z0 - reach; z < path.box.z1 + reach; z += step) {
      for (let x = path.box.x0 - reach; x < path.box.x1 + reach; x += step) {
        const px = x + (rand() - 0.5) * step * 1.1
        const pz = z + (rand() - 0.5) * step * 1.1
        const pick = rand()
        const size = rand()
        const turn = rand()
        const tint = rand()
        const rough = land.near.at(px, pz)
        const c = canopy(px, pz, rough)
        if (c < 0.05) continue
        land.probe(px, pz, f)
        const e = f.d - half
        if (e < 5 || f.d > reach) continue
        const chance = c * (f.inside > 0 ? 0.55 : 0.95) * lerp(1, 0.4, smooth(90, reach, f.d)) * smooth(4, 13, e + (size - 0.5) * 6)
        if (pick > chance) continue
        const y = land.height(px, pz, f)
        if (y < lake + 0.9) continue
        const hx = land.near.at(px + 6, pz) - land.near.at(px - 6, pz)
        const hz = land.near.at(px, pz + 6) - land.near.at(px, pz - 6)
        if (hx * hx + hz * hz > 140) continue
        land.light(px, pz, vis)
        const kind = pick * 997 % 1 < 0.72 ? (turn > 0.5 ? 0 : 1) : 2
        items.add(px, y - 0.15, pz, lerp(8.5, 21, Math.pow(size, 0.8)), turn * 6.28, kind, tint, vis[0], vis[1])
      }
    }
    const plants = createPlants(ctx, items, [{ name: 'spruce', seed: 1 }, { name: 'spruce', seed: 2 }, { name: 'larch', seed: 1 }], { cells: ['spruce', 'larch', 'bark'], shadows, radius: 64 })
    createShade(ctx, land, plants.set)
    timing.trees = performance.now() - t3
    timing.count = plants.count
    const group = ctx.root
    const t0 = performance.now()
    const all = meshLand(ctx, land, { paint, material: surface.material, onPatch: m => group.add(m) })
    let tris = 0
    for (const n of all) tris = n
    timing.mesh = performance.now() - t0
    createRoad(ctx, path, {}, (x, y, z) => land.light(x, z, []))
    return {
      land,
      tris,
      timing,
      visibility: (x, y, z) => land.light(x, z),
      ground: (x, z) => land.height(x, z),
      surface: { dirt: 0.004 },
      update(frame) {
        plants.update(frame.camera)
      }
    }
  }
}
