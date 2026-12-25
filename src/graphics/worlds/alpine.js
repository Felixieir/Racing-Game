// ALPINE PASS: valley road between a mountain lake and steep, forested flanks below
// snow covered peaks.
import { lerp, makeRng, smooth } from '../core/math.js'
import { mountainTile } from '../core/erosion.js'
import { tiled } from '../core/texgen.js'
import { createRoad } from '../track/road.js'
import { createLand, meshLand } from './land.js'
import { createSurface } from './surface.js'
import { createPlants, createTufts, Items, tuftAtlas } from './scatter.js'
import { createShade } from './shade.js'
import { createKit } from './kit.js'
import { createVerge } from './verge.js'
import { createRocks } from './rocks.js'
import { createTunnel, findTunnel, lampList, tunnelHill, tunnelRows } from './tunnel.js'
import { createLamps } from '../core/lamps.js'
import { M } from '../core/geo.js'
import { signSheet } from './signs.js'
import { createSpectators, planSpectators } from './spectators.js'
import { createProps, face } from './props.js'
import { barn, cableCar, chalet, chapel, milestone, summitCross } from './alpine-props.js'
import { createLake, createWaterfall, waterMaterial } from './water.js'
import { createLeaves, leafLitter } from './leaves.js'

const HERBS = [{ name: 'grass', seed: 1 }, { name: 'grass', seed: 2 }, { name: 'flowers', seed: 1, keep: 0.75 }]

/** High summer mountains with open meadows. */
const ALPS = {
  peaks: 1, // height of the mountains around the course
  treeline: 330,
  snowline: 560,
  woods: [0.4, 0.58], // range of the noise in which a meadow turns into forest
  density: [0.95, 0.55], // trees on the mountain side and towards the lake
  layers: [['grass', 1], ['forest', 2], ['gravel', 4], ['rock', 3], ['snow', 5]],
  litter: 0, // forest floor below the trees next to the road
  far: [0.02, 0.034, 0.018], // colour of distant woods
  trees: [{ name: 'spruce', seed: 1 }, { name: 'spruce', seed: 2 }, { name: 'larch', seed: 1 }],
  cells: ['spruce', 'larch', 'bark'],
  kind: (r, v) => (r < 0.72 ? (v > 0.5 ? 0 : 1) : 2),
  tall: [8.5, 21],
  small: 1, // height of broadleaf trees compared to that
  leaves: null
}
/** Dense mixed forest in autumn below lower, wooded mountains. */
const WOODS = {
  ...ALPS,
  peaks: 0.4,
  treeline: 640,
  snowline: 1300,
  woods: [0.27, 0.44],
  density: [1, 0.85],
  layers: [['grass', 1, [0x34361a, 0x4e4c26, 0x696131, 0x857642, 0xa29262]], ['forest', 2, [0x432d17, 0x6c451f, 0x965f25, 0xbd8330, 0x6e6632]], ['gravel', 4], ['rock', 3], ['snow', 5]],
  litter: 0.95,
  far: [0.052, 0.04, 0.012],
  trees: [
    { name: 'spruce', seed: 1 },
    { name: 'spruce', seed: 2 },
    { name: 'larch', seed: 1, tint: [3.3, 1.55, 1.2] },
    { name: 'birch', seed: 1, tint: [2.7, 0.98, 0.75] },
    { name: 'broad', seed: 1, tint: [2.1, 0.42, 0.6] },
    { name: 'broad', seed: 2, tint: [2.3, 0.72, 0.6] }
  ],
  cells: ['spruce', 'larch', 'leaves', 'bark'],
  /** group: noise that gathers broadleaf trees in stands */
  kind(r, v, group) {
    const share = 0.12 + 0.62 * smooth(0.38, 0.6, group)
    if (r < share) return v < 0.4 ? 3 : v < 0.7 ? 4 : 5
    return r < share + 0.16 ? 2 : v > 0.5 ? 0 : 1
  },
  small: 0.72,
  leaves: [[0.42, 0.23, 0.025], [0.36, 0.11, 0.018], [0.2, 0.045, 0.016]]
}

export const alpine = {
  id: 'alpine',
  apron: [56, 150],
  lighting: { base: { altitude: 900, groundAlbedo: [0.11, 0.14, 0.08] }, sunset: { sunElevation: 15, sunAzimuth: 52 }, sunrise: { sunElevation: 13, sunAzimuth: -48, fogDensity: 0.0009, fogFalloff: 0.02 } },
  /** Tells the renderer early whether headlights are needed in daylight. */
  tunnels: path => plan(path).tunnels.length > 0,
  build({ ctx, path, lighting, shadows }, look = ALPS) {
    const { fall, tunnels } = plan(path)
    ctx.canopy = true
    ctx.strip = tunnels.length > 0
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

    const hills = tunnels.map(t => tunnelHill(path, t))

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
        if (amp > 0) out += amp * (T(x / 7600 + 0.13, z / 7600 + 0.36) * 1700 + 40) * look.peaks
      }
      if (mix > 0) {
        // basin with a lake inside
        const inn = lerp(f.y, lake - 9, smooth(3, 78, e) * (0.62 + 0.5 * u)) + (u - 0.5) * 7 * smooth(10, 50, e)
        out = lerp(out, inn, mix)
      }
      for (const hill of hills) {
        const [h, k] = hill(x, z, noise)
        if (k > 0) out = lerp(out, Math.max(h, out), k)
      }
      if (fall) {
        const dx = x - fall.x
        const dz = z - fall.z
        const a = dx * fall.ax + dz * fall.az // across the fall
        const b = dx * fall.bx + dz * fall.bz // into the mountain
        const m = smooth(132, 62, Math.hypot(a, b * 0.9 - 14))
        if (m > 0) out = lerp(out, cliff(a, b), m)
      }
      return out
    }
    /** Rock wall with a notch for the water and a plunge pool below. */
    const cliff = (a, b) => {
      const off = Math.abs(a)
      const rough = (noise(a / 74 + 0.2, 0.31) - 0.5) * 44 + (noise(a / 23, 0.7) - 0.5) * 13 + (noise(a / 9, b / 40) - 0.5) * 3
      const lip = 2 - Math.min(26, off * 0.42) * 0.55 + rough * smooth(3, 24, off)
      // two steps with a wooded ledge between them away from the water
      const mid = smooth(16, 40, off) * (6 + 12 * noise(a / 50, 0.12))
      const share = 0.45 + 0.25 * noise(a / 66, 0.83)
      const k = smooth(-3.2, 3.4, b - lip) * share + smooth(-3.2, 3.4, b - lip - mid) * (1 - share)
      const ledge = smooth(-9, -2, b - lip) * 0.13 // broken rock at the foot
      const top = fall.top + Math.max(0, b) * 0.34 + (noise(a / 80, b / 80 + 0.4) - 0.5) * 16 * smooth(5, 30, Math.abs(a)) - 3.4 * smooth(7, 2.5, Math.abs(a))
      const pool = fall.pool - 2.6 * smooth(15, 4, Math.hypot(a, (b + 9) * 1.25))
      const apron = lerp(pool, fall.road - 0.6, smooth(-22, -58, b)) + Math.abs(a) * 0.05
      return lerp(apron, top, Math.max(k, ledge))
    }
    /** Woodland density 0..1, shared by trees, ground cover, ambient light and distant tint. */
    const canopy = (x, z, y) => {
      const c = smooth(look.woods[0], look.woods[1], noise(x / 700 + 0.13, z / 700 + 0.71) * 0.62 + noise(x / 190, z / 190) * 0.38)
      const line = smooth(look.treeline + 60, look.treeline - 70, y + noise(x / 420, z / 420) * 120)
      return c * line * smooth(lake + 1, lake + 5, y)
    }
    const timing = {}
    const t1 = performance.now()
    const land = createLand(ctx, path, { relief, canopy, verge: 2.4, blend: 26, walls: { max: 4.2, from: 2.4 }, peak: 2100, tunnels, tunnelCover: 12, focus: fall ? [{ x: fall.x, z: fall.z, r: 58, d: 0 }] : [] })
    timing.land = performance.now() - t1
    const t2 = performance.now()
    const surface = createSurface(ctx, {
      layers: look.layers,
      forest: look.far
    })
    const mean = surface.mean
    timing.surface = performance.now() - t2
    const paint = (x, y, z, ny, f, w) => {
      const e = f.d - half
      w[0] = noise(x / 145, z / 145) * smooth(8, 30, e)
      if (look.litter) w[0] = Math.max(w[0], look.litter * canopy(x, z, y) * smooth(0.8, 5, e))
      w[1] = smooth(3.2, 0.6, e) * (f.exact ? 1 - land.covered(f.s, 1) : 1) + smooth(2.2, 0, y - lake) * 0.9
      w[2] = smooth(470, 720, y + noise(x / 800, z / 800) * 260) * 0.5
      w[3] = smooth(look.snowline, look.snowline + 200, y + noise(x / 1000 + 0.3, z / 1000) * 420 - 210)
      if (fall) {
        const d = Math.hypot(x - fall.x, z - fall.z)
        if (d < 62) w[2] = Math.max(w[2], smooth(62, 30, d) * (0.55 + 0.45 * smooth(0.95, 0.75, ny)))
      }
    }
    const q = {}
    const sites = findSites(land, path, lake, fall, tunnels)
    const watch = planSpectators(path, land, { water: lake, free: (x, z, r) => sites.every(s => Math.hypot(x - s.x, z - s.z) > s.r + r) })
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
        const chance = c * look.density[f.inside > 0 ? 1 : 0] * lerp(1, 0.4, smooth(90, reach, f.d)) * smooth(4, 13, e + (size - 0.5) * 6)
        if (pick > chance) continue
        const y = land.height(px, pz, f)
        if (y < lake + 0.9) continue
        const hx = land.near.at(px + 6, pz) - land.near.at(px - 6, pz)
        const hz = land.near.at(px, pz + 6) - land.near.at(px, pz - 6)
        if (hx * hx + hz * hz > 140) continue
        if (fall && Math.hypot(px - fall.x + fall.bx * 12, pz - fall.z + fall.bz * 12) < 34) continue
        if (sites.some(s => Math.hypot(px - s.x, pz - s.z) < s.r) || watch.spots.some(s => Math.hypot(px - s.x, pz - s.z) < s.r)) continue
        land.light(px, pz, vis)
        const kind = look.kind((pick * 997) % 1, turn, noise(px / 170 + 0.37, pz / 170 + 0.82))
        items.add(px, y - 0.15, pz, lerp(look.tall[0], look.tall[1], Math.pow(size, 0.8)) * (kind > 2 ? look.small : 1), turn * 6.28, kind, tint, vis[0], vis[1])
      }
    }
    const plants = createPlants(ctx, items, look.trees, { cells: look.cells, shadows, radius: 64, tint: [1.75, 1.75, 1.7] })
    createShade(ctx, land, plants.set)
    timing.trees = performance.now() - t3
    timing.count = plants.count
    const group = ctx.root
    const t0 = performance.now()
    const all = meshLand(ctx, land, { paint, material: surface.material, onPatch: m => group.add(m) })
    let tris = 0
    for (const n of all) tris = n
    timing.mesh = performance.now() - t0
    const lampPower = 1.7 / lighting.exposure
    if (tunnels.length) createLamps(ctx, path, { lamps: tunnels.flatMap(t => lampList(t, lampPower)), rows: tunnelRows(tunnels, lampPower) })
    createRoad(ctx, path, look.leaves ? { marks: leafLitter(ctx, half, look.leaves) } : {}, (x, y, z, s, lat) => land.visibility(x, y, z, s, lat, []))
    const signs = signSheet(['apex', 'start', 'go', 'finish', 'stripes', 'volta', 'krato', 'helio', 'nordlys', 'meridian', 'arcus', 'bendLeft', 'bendRight', 'serpentine', 'rocks', 'elk', 'limit80', 'noPassing', 'tunnel', 'escape', 'pass', 'villages', 'scenic', 'km1', 'km2', 'km3', 'km4'])
    const kit = createKit(ctx, { light: (x, y, z, out) => land.light(x, z, out), signs: signs.raster })
    kit.signUv = signs
    const props = createProps(ctx, { path, land, kit, signs })
    const t4 = performance.now()
    createVerge(ctx, land, {
      material: surface.material,
      paint,
      kit,
      barrier: (s, side) => {
        const st = land.stepAt(s, side)
        if (st < -0.3) return 'none' // the retaining wall already ends in a parapet
        if (st > 0.3) return 'none'
        path.at(s, q)
        const bend = path.bend(s, 40) * side
        land.probe(q.x + q.rx * side * (half + 9), q.z + q.rz * side * (half + 9), f)
        const fall = land.height(q.x + q.rx * side * (half + 9), q.z + q.rz * side * (half + 9)) - q.y
        if (fall < -1.6 || bend > 0.006) return 'rail'
        return noise(s / 900 + side * 0.2, 0.3) > 0.52 ? 'wood' : 'none'
      }
    })
    timing.verge = performance.now() - t4
    props.gantry(path.line, { sub: path.closed ? 'start' : 'go' })
    props.ends()
    timing.chevrons = props.chevrons()
    props.obstacles('concrete')
    Object.assign(timing, createSpectators(ctx, watch, { land, kit, lighting }))
    // boards welcome the drivers on the start straight, signs follow along the course
    const free = (at, side, room = 7) => {
      if (land.covered(at, 0.01) > 0.05 || Math.abs(land.stepAt(at, side)) > 0.3) return false
      land.probe(...edge(at, side, room), f)
      return f.d > half + room - 1.5
    }
    const edge = (at, side, e) => {
      path.at(at, q)
      return [q.x + q.rx * side * (half + e), q.z + q.rz * side * (half + e)]
    }
    ;['volta', 'krato', 'helio', 'meridian', 'arcus', 'nordlys'].forEach((name, i) => {
      const at = path.line + 34 + i * 13
      for (const side of [-1, 1]) if (at < path.length * 0.2 && free(at, side, 3.6)) props.board(props.frame(at, side * (half + 2.7), side * -0.5), name, 5.6, 1.05)
    })
    const plan2 = [['pass', 0.055, 2.6, 2], ['serpentine', 0.12, 1.1, 1], ['villages', 0.31, 2.7, 2], ['elk', 0.4, 1.1, 1], ['scenic', 0.47, 1, 1], ['limit80', 0.58, 0.95, 1], ['rocks', 0.66, 1.1, 1], ['noPassing', 0.82, 0.95, 1]]
    for (const [name, share, width, n] of plan2) {
      for (let k = 0; k < 6; k++) {
        const at = share * path.length + k * 14
        if (at > path.length - 20 || !free(at, 1, 4)) continue
        props.sign(props.frame(at, half + (n > 1 ? 3.6 : 2.6)), name, width, { posts: n, height: 1.9 })
        break
      }
    }
    for (const t of tunnels) if (free(t.start - 75, 1, 4)) props.sign(props.frame(t.start - 75, half + 2.7), 'tunnel', 1.1, { height: 1.9 })
    for (let km = 1; km * 500 < path.length - 30 && km <= 4; km++) if (free(km * 500, 1, 3)) milestone(kit, props.frame(km * 500, half + 1.3), signs.uv('km' + km), face)
    const move = []
    for (const site of sites) {
      const m = M.mul(M.t(site.x, site.y, site.z), M.ry(site.turn))
      if (site.kind === 'chalet') chalet(kit, m, site)
      else if (site.kind === 'barn') barn(kit, m)
      else if (site.kind === 'chapel') chapel(kit, m)
      else if (site.kind === 'cross') summitCross(kit, m)
      else if (site.kind === 'cable') move.push(cableCar(ctx, kit, land, site, site.to))
    }
    for (const t of tunnels) createTunnel(ctx, land, kit, t, { power: lampPower })
    kit.finish()

    // --- water ------------------------------------------------------------------------------
    const water = waterMaterial(ctx, { shallow: [0.075, 0.185, 0.17], deep: [0.005, 0.036, 0.045] })
    createLake(ctx, land, lake, { material: water })
    if (fall) {
      createLake(ctx, land, fall.pool - 0.35, { material: water, cell: 3, inside: false, x0: fall.x - 30, z0: fall.z - 30, x1: fall.x + 30, z1: fall.z + 30 })
      const lipAt = 2.6
      const list = []
      const H = fall.top - 3.2 - fall.pool
      for (let i = 0; i <= 14; i++) {
        const t = i / 14
        const b = i < 3 ? lipAt + 9 - i * 4 : lipAt - 1.6 - Math.sqrt(t - 0.14) * 4.6
        const y = i < 3 ? land.height(fall.x + fall.bx * b, fall.z + fall.bz * b) + 0.35 : fall.top - 3 - H * ((t - 0.14) / 0.86) ** 1.25
        list.push({ x: fall.x + fall.bx * b, y, z: fall.z + fall.bz * b, width: lerp(5.4, 7.4, t) })
      }
      createWaterfall(ctx, { path: list, side: [fall.ax, 0, fall.az], visibility: land.light(fall.x - fall.bx * 10, fall.z - fall.bz * 10) })
    }

    // --- grass and flowers next to the road, built during the countdown ---------------------
    let tufts = null
    if (ctx.quality.tier.grass > 0) {
      const sow = function* () {
        const r = makeRng('tufts')
        const herbs = new Items()
        const g = {}
        const v = [1, 1]
        const per = 1.25 / ctx.quality.tier.grass
        let n = 0
        for (let s = 0; s < path.length; s += 1) {
          path.at(s, g)
          for (const side of [-1, 1]) {
            if (land.covered(s, 0.01) > 0.3) continue
            const [ox, oz, rx, rz] = [g.x, g.z, g.rx * side, g.rz * side]
            const wall = Math.abs(land.stepAt(s, side)) > 0.3
            for (let e = wall ? 2.4 : 1.5; e < 21; e += per * (1 + e * 0.05)) {
              const q = half + e + (r() - 0.5) * per
              const j = (r() - 0.5) * 1.3
              const x = ox + rx * q + g.fx * j
              const z = oz + rz * q + g.fz * j
              const [a, b, c, d] = [r(), r(), r(), r()]
              const wood = canopy(x, z, g.y)
              if (a > lerp(1, 0.25, wood) * smooth(0.9, 3.4, e + b * 1.6)) continue
              const f2 = {}
              const y = land.height(x, z, f2)
              if (f2.d < half + 1.2 || y < lake + 0.5) continue
              land.light(x, z, v)
              const bloom = noise(x / 60 + 0.3, z / 60) > 0.56 && c > 0.72 && e > 3
              herbs.add(x, y - 0.02, z, 0.62 + b * 0.62, d * 6.28, bloom ? 2 : c > 0.5 ? 1 : 0, a, v[0], v[1])
            }
          }
          if (++n % 12 === 0) yield
        }
        yield
        tufts = createTufts(ctx, herbs, HERBS, { ground: mean[0], radius: 40, capacity: 1700 })
        timing.tufts = tufts.count
      }
      tuftAtlas(HERBS)
      ctx.job(sow(), 2)
    }

    // --- boulders ---------------------------------------------------------------------------
    const stones = []
    const pr = makeRng('alpine-stones')
    const drop = (x, z, size, seed) => {
      land.probe(x, z, f)
      if (f.d - half < size + 2.4) return
      const y = land.height(x, z, f)
      if (y < lake - 1.5) return
      stones.push({ x, y, z, size, turn: pr() * 6.28, tilt: (pr() - 0.5) * 0.5, seed, flat: 0.6 + pr() * 0.25 })
    }
    for (let i = 0; i < 260; i++) {
      // small groups along the course and on the lake shore
      path.at(pr() * path.length, q)
      const sd = pr() > 0.5 ? 1 : -1
      const e = half + 5 + pr() ** 1.8 * 60
      const [x, z, big] = [q.x + q.rx * sd * e, q.z + q.rz * sd * e, pr() ** 3]
      if (noise(x / 210 + 0.6, z / 210) < 0.5) continue
      const n = 1 + Math.floor(pr() * 4)
      for (let k = 0; k < n; k++) drop(x + (pr() - 0.5) * 9, z + (pr() - 0.5) * 9, (0.35 + big * 2.6) * (0.5 + pr() * 0.7), Math.floor(pr() * 7))
    }
    if (fall) {
      for (let i = 0; i < 46; i++) {
        const a = (pr() - 0.5) * 62
        const b = -4 - pr() * 26
        if (Math.hypot(a, (b + 9) * 1.25) < 6) continue
        drop(fall.x + fall.ax * a + fall.bx * b, fall.z + fall.az * a + fall.bz * b, 0.5 + pr() ** 2 * 2.8, Math.floor(pr() * 7))
      }
    }
    timing.rocks = createRocks(ctx, land, surface.material, stones)
    if (look.leaves) createLeaves(ctx, { colours: look.leaves })
    return {
      fall,
      sites,
      horizon: sky =>
        land.horizon(sky, (x, z, h, up) => {
          const rock = smooth(0.24, 0.46, 1 - up)
          const snow = smooth(look.snowline, look.snowline + 200, h) * (1 - rock)
          const wood = canopy(x, z, h) * (1 - rock)
          return [0, 1, 2].map(c => lerp(lerp(lerp(mean[0][c], look.far[c], wood), mean[3][c], rock), mean[4][c], snow))
        }),
      land,
      tris,
      timing,
      tunnels,
      visibility: (x, y, z) => land.visibility(x, y, z),
      ground: (x, z) => land.height(x, z),
      surface: { dirt: 0.004 },
      update(frame) {
        plants.update(frame.camera)
        tufts?.update(frame.camera)
        for (const fn of move) fn(frame.time)
        startLights(kit, frame.state)
      }
    }
  }
}

/** Same generator for the lower course through an autumn forest. */
export const forest = {
  ...alpine,
  id: 'forest',
  lighting: {
    ...alpine.lighting,
    base: { altitude: 500, groundAlbedo: [0.15, 0.115, 0.055] },
    sunset: { ...alpine.lighting.sunset, fill: 4.2 },
    clear: { fill: 2.7, sunElevation: 30, sunAzimuth: 132, sunTint: [1.05, 0.99, 0.9], exposure: 1.75, fogDensity: 0.0002 }
  },
  build: args => alpine.build(args, WOODS)
}

/** Starting lights follow the contract phases: all red during the countdown, then green. */
export function startLights(kit, state) {
  const v = kit.startLights
  if (state.phase === 'countdown') v.set(5, 1, 0, 0)
  else v.set(0, 0, state.phase === 'racing' && state.time < 5 ? 1 : 0, 0)
}

/** Level places near the course for houses, a chapel on a hill and the cable car. */
function findSites(land, path, lake, fall, tunnels) {
  const rand = makeRng('sites' + Math.round(path.length))
  const { half } = path
  const list = []
  const f = {}
  const p = {}
  const far = (x, z, r) => list.every(s => Math.hypot(x - s.x, z - s.z) > r + s.r) && (!fall || Math.hypot(x - fall.x, z - fall.z) > 110)
  const level = (x, z, r) => {
    const h = land.quick(x, z)
    let d = 0
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) d = Math.max(d, Math.abs(land.quick(x + a * r, z + b * r) - h))
    return d / r
  }
  const facing = (x, z) => {
    path.project(x, z, p)
    return Math.atan2(p.x - x, p.z - z)
  }
  const covered = s => tunnels.some(t => s > t.start - 60 && s < t.end + 60)
  const shutters = [[0.34, 0.03, 0.03], [0.05, 0.17, 0.09], [0.06, 0.11, 0.24]]
  let tries = 0
  while (list.length < 9 && tries++ < 500) {
    const s = rand() * path.length
    if (covered(s)) continue
    path.at(s, p)
    const side = rand() > 0.35 ? -(path.inner || 1) : path.inner || 1
    const e = half + 17 + rand() * 62
    const x = p.x + p.rx * side * e
    const z = p.z + p.rz * side * e
    land.probe(x, z, f)
    if (f.d < half + 14 || !far(x, z, 9) || level(x, z, 8) > 0.34) continue
    const y = land.height(x, z, f)
    if (y < lake + 2.5) continue
    // hamlets: the first house attracts one or two more
    const kind = list.length % 4 === 3 ? 'barn' : 'chalet'
    list.push({ kind, x, y: y + 0.1, z, r: 9.5, turn: facing(x, z), seed: list.length, w: 9.5 + rand() * 2.4, d: 11 + rand() * 2.5, shutter: shutters[list.length % 3], plaster: rand() > 0.5 })
  }
  const pick = (count, near, away, score, r) => {
    let best = null
    for (let i = 0; i < count; i++) {
      const a = rand() * 6.283
      const s = rand() * path.length
      path.at(s, p)
      const d = near + rand() * (away - near)
      const x = p.x + Math.cos(a) * d
      const z = p.z + Math.sin(a) * d
      land.probe(x, z, f)
      if (f.d < near * 0.9 || !far(x, z, r)) continue
      const h = land.quick(x, z)
      if (h < lake + 3) continue
      const v = score(x, z, h)
      if (!best || v > best.v) best = { v, x, z, y: h, r }
    }
    return best
  }
  const hill = pick(160, 55, 150, (x, z, h) => (h - path.center.y) * 0.05 - level(x, z, 9) * 6, 13)
  if (hill) list.push({ ...hill, kind: 'chapel', y: land.height(hill.x, hill.z), turn: facing(hill.x, hill.z) })
  const peak = pick(200, 150, 420, (x, z, h) => h - level(x, z, 6) * 20, 4)
  if (peak) list.push({ ...peak, kind: 'cross', y: land.height(peak.x, peak.z), turn: facing(peak.x, peak.z) })
  const top = pick(260, 260, 440, (x, z, h) => h * 0.02 - level(x, z, 14) * 3, 10)
  if (top) {
    // valley station: level ground on the line towards the course
    path.project(top.x, top.z, p)
    const dx = p.x - top.x
    const dz = p.z - top.z
    const l = Math.hypot(dx, dz)
    const d = l - half - 34
    const from = { x: top.x + (dx / l) * d, z: top.z + (dz / l) * d }
    if (far(from.x, from.z, 10)) list.push({ kind: 'cable', ...from, y: 0, r: 11, to: { x: top.x, z: top.z } })
  }
  return list
}

/** Landmarks derived from the course; cached because several systems ask for them. */
const plans = new WeakMap()
function plan(path) {
  if (!plans.has(path)) {
    const fall = findFall(path)
    const tunnel = findTunnel(path, { avoid: fall ? [fall.s, fall.s - 120] : [] })
    plans.set(path, { fall, tunnels: tunnel ? [tunnel] : [] })
  }
  return plans.get(path)
}

/**
 * Looks for a place where the driver heads straight towards the outer flank: the best
 * stage for a waterfall. Returns its foot, axes (a across, b into the rock) and levels.
 */
function findFall(path) {
  if (path.length < 500) return null
  const out = -(path.inner || 1)
  const p = {}
  const v = {}
  let best = null
  for (let s = 0; s < path.length; s += 12) {
    path.at(s, p)
    for (const side of path.closed ? [out] : [1, -1]) {
      const e = path.half + 84
      const x = p.x + p.rx * side * e
      const z = p.z + p.rz * side * e
      const pr = path.project(x, z)
      if (pr.distance < e - 6) continue
      let score = 0
      for (const back of [70, 110, 160, 220]) {
        const at = path.closed ? s - back : Math.max(0, s - back)
        path.at(at, v)
        const dx = x - v.x
        const dz = z - v.z
        const l = Math.hypot(dx, dz)
        const c = (dx * v.fx + dz * v.fz) / l
        score += Math.max(0, c - 0.72) * (l < 260 ? 1 : 0.4)
      }
      if (s < 60 || s > path.length - 60) score *= 0.5
      if (!best || score > best.score) {
        const l = Math.hypot(p.rx, p.rz)
        best = { score, s, x, z, bx: (p.rx * side) / l, bz: (p.rz * side) / l, road: p.y }
      }
    }
  }
  if (!best || best.score < 0.25) return null
  best.ax = -best.bz
  best.az = best.bx
  best.pool = best.road - 0.8
  best.top = best.road + 47
  return best
}
