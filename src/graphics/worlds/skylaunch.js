// SKY LAUNCH: a basalt plateau above a sea of clouds. Long run-up, steel ramp, a gorge below
// the flight path and a measured landing field.
import { clamp, lerp, makeRng, smooth } from '../core/math.js'
import { mountainTile } from '../core/erosion.js'
import { tiled } from '../core/texgen.js'
import { M } from '../core/geo.js'
import { createLamps } from '../core/lamps.js'
import { createGlow, GLOW_GLSL, glowUniforms } from '../core/facade.js'
import { createHalos } from '../fx/glows.js'
import { createRoad } from '../track/road.js'
import { createLand, Field, meshLand } from './land.js'
import { createSurface } from './surface.js'
import { createShade, sunTest } from './shade.js'
import { createVerge, sweep } from './verge.js'
import { block, createKit, GLOW, SURF } from './kit.js'
import { signSheet } from './signs.js'
import { face } from './props.js'
import { startLights } from './alpine.js'
import { COLUMNS, contours, createCliffs, island } from './basalt.js'
import { auroraPaint, createAurora, createCloudSea, createVeils } from './cloudsea.js'
import { createBeacons, createLetters, createLines, INK } from './neon-props.js'
import { createVenue, PATTERNS } from './motorsport-props.js'
import { createCrowd, createFlags, createParked, People, POSE, SHIRTS } from './motorsport-crowd.js'
import { FACES } from './motorsport-signs.js'
import { airship, balloon, bladeLamp, CONCRETE, createDisplays, CYAN, DARK, drones, framer, gate, jumpMarks, launchRamp, lightKerbs, markers, ORANGE, PURE, screenFrame, skyBridge, SLAB, startGate, WHITE } from './skylaunch-props.js'

const DROP = 44 // the clouds lie this far below the lowest point of the course
const FIELD = 37 // half width of the paved landing field
const PAINTS = [[0.55, 0.55, 0.54], [0.03, 0.03, 0.032], [0.2, 0.21, 0.22], [0.012, 0.03, 0.12], [0.36, 0.012, 0.016], [0.02, 0.09, 0.05], [0.5, 0.26, 0.02], [0.1, 0.22, 0.38]]
const STANDS = [300, 480, 660, 840] // metres behind the launch edge
const SPONSORS = ['volta', 'krato', 'helio', 'nordlys', 'meridian', 'arcus', 'zendo', 'kestrel', 'lumora']

/** Sections of a course with ramps: gorge below the flight path and the landing field. */
export function layout(path) {
  return path.ramps.map((r, i) => {
    const next = path.ramps[i + 1]?.start ?? path.length
    const room = next - r.end
    const gorge = room > 460 ? { start: r.end + 12, end: r.end + 12 + clamp(room * 0.09, 60, 120) } : null
    const from = gorge ? gorge.end + 16 : r.end + 24
    const to = Math.max(from, Math.min(next - 40, r.end + 1000))
    return { ...r, gorge, from, to }
  })
}

export const skylaunch = {
  id: 'skylaunch',
  lighting: {
    base: { altitude: 1600, mie: 0.7, groundAlbedo: [0.27, 0.28, 0.27], fogFalloff: 0.05, cloudShadow: 0.2, cirrus: 0.7, cloudCover: 0.28 },
    clear: { sunElevation: 36, sunAzimuth: 128, fogDensity: 0.0016, fogFalloff: 0.05, cloudCover: 0.26, cloudShadow: 0.2 },
    sunset: { sunElevation: 10, sunAzimuth: 24, fogDensity: 0.0018, fogFalloff: 0.045, cloudCover: 0.3, cloudShadow: 0.12 },
    night: { sunElevation: 30, sunAzimuth: 70, fogDensity: 0.0014, fogFalloff: 0.05, cloudCover: 0.14, cloudShadow: 0.12 },
    rain: { fogDensity: 0.0024, fogFalloff: 0.03, cloudCover: 0.75 }
  },
  build({ ctx, path, lighting, shadows }) {
    const { half } = path
    const jumps = layout(path)
    const lit = lighting.lamps > 0.05
    ctx.strip = lit
    ctx.canopy = true
    if (lit) glowUniforms(ctx)
    const on = (s, margin = 0) => jumps.find(j => s > j.from - margin && s < j.to + margin)
    const tile = mountainTile(5)
    const T = tiled(tile.data, tile.size)
    const noise = tiled(ctx.noise.fields.r, ctx.noise.size)
    let low = Infinity
    for (let i = 0; i < path.count; i++) low = Math.min(low, path.y[i])
    const level = low - DROP
    const floor = level - 44
    ctx.u.uAxFog.value.z = level + 6
    const sun = lighting.sunDir
    const sunAz = Math.atan2(sun[2], sun[0])
    const gap = smooth(0.62, 0.3, Math.asin(sun[1]))
    const q = {}
    const timing = {}
    let clock = performance.now()
    const lap = name => {
      timing[name] = performance.now() - clock
      clock = performance.now()
    }

    // --- plateau ------------------------------------------------------------------------------
    const breadth = s => {
      let r = path.closed ? 40 : lerp(88, 40, smooth(90, 210, s))
      for (const j of jumps) {
        r = Math.max(r, lerp(40, 60, smooth(j.start - 90, j.start, s) * smooth(j.end + 60, j.end + 30, s)))
        r = Math.max(r, lerp(40, 122, smooth(j.from - 40, j.from + 30, s) * smooth(j.to + 130, j.to - 30, s)))
      }
      return r
    }
    const lobes = []
    const ahead = path.closed ? 0 : 74
    for (let s = -ahead; s <= path.length + ahead; s += 16) {
      path.at(s, q)
      const over = path.closed ? 0 : s < 0 ? s : Math.max(0, s - path.length)
      lobes.push([q.x + q.fx * over, q.z + q.fz * over, breadth(clamp(s, 0, path.length))])
    }
    const cuts = jumps.filter(j => j.gorge).map(j => {
      const { x, z, fx, fz, rx, rz } = path.at((j.gorge.start + j.gorge.end) / 2, {})
      return { x, z, fx, fz, rx, rz, w: (j.gorge.end - j.gorge.start) / 2 }
    })
    const { box } = path
    const margin = 330
    const rim = new Field(box.x0 - margin, box.z0 - margin, 10, Math.ceil((box.x1 - box.x0 + margin * 2) / 10) + 1, Math.ceil((box.z1 - box.z0 + margin * 2) / 10) + 1)
    rim.fill((x, z) => {
      let d = Infinity
      for (const [lx, lz, r] of lobes) d = Math.min(d, Math.hypot(x - lx, z - lz) - r)
      return d
    })
    const f0 = {}
    /** Distance to the rim of the main plateau, positive outside. */
    const shelf = (x, z, d) => {
      const cx = clamp(x, rim.x0, rim.x0 + (rim.nx - 1) * 10)
      const cz = clamp(z, rim.z0, rim.z0 + (rim.nz - 1) * 10)
      let e = rim.at(cx, cz) + Math.hypot(x - cx, z - cz)
      if (e > 60) return e
      e += (noise(x / 230 + 0.3, z / 230) - 0.5) * 46 + (noise(x / 66, z / 66 + 0.4) - 0.5) * 17
      e = Math.min(e, d - half - 17)
      for (const c of cuts) {
        const t = (x - c.x) * c.fx + (z - c.z) * c.fz
        const l = (x - c.x) * c.rx + (z - c.z) * c.rz
        if (Math.abs(l) < 330) e = Math.max(e, c.w - Math.abs(t) + (noise(l / 120 + 0.2, t > 0 ? 0.2 : 0.7) - 0.5) * 30 * smooth(12, 40, Math.abs(l)))
      }
      return e
    }

    // --- free standing tablelands ---------------------------------------------------------------
    const rand = makeRng('skylaunch' + Math.round(path.length))
    const isles = []
    const spots = Math.round(clamp(path.length / 95, 10, 20))
    for (let tries = 0; isles.length < spots && tries < 600; tries++) {
      path.at(rand() * (path.length + 500) - 100, q)
      const side = rand() > 0.5 ? 1 : -1
      const away = 250 + rand() ** 1.4 * 900
      const thin = isles.length % 3 === 2
      const r = thin ? 16 + rand() * 20 : 55 + rand() ** 1.5 * 130
      const x = q.x + q.rx * side * away + q.fx * (rand() - 0.5) * 200
      const z = q.z + q.rz * side * away + q.fz * (rand() - 0.5) * 200
      const cx = clamp(x, rim.x0, rim.x0 + (rim.nx - 1) * 10)
      const cz = clamp(z, rim.z0, rim.z0 + (rim.nz - 1) * 10)
      if (rim.at(cx, cz) + Math.hypot(x - cx, z - cz) < r * 1.35 + 70) continue
      if (isles.some(i => Math.hypot(x - i.x, z - i.z) < (r + i.r) * 1.3 + 40)) continue
      isles.push({ x, z, r, stretch: thin ? 1.1 : 1 + rand() * 0.45, turn: rand() * 6.283, seed: isles.length + 1, y: level + (thin ? 26 + rand() * 60 : 22 + rand() ** 1.6 * 105) })
    }
    const isle = (x, z) => {
      let d = Infinity
      for (const i of isles) d = Math.min(d, Math.hypot(x - i.x, z - i.z) - i.r * 1.12)
      return d
    }

    // --- terrain --------------------------------------------------------------------------------
    /** Height of the turf without the drop at the rim. */
    const turf = (x, z, f) => {
      const out = Math.max(0, f.d - half)
      const roll = (noise(x / 95 + 0.1, z / 95) - 0.5) * 7 + (noise(x / 31, z / 31 + 0.6) - 0.5) * 2.2
      const k = calm(x, z, f)
      // the ground falls away from the course, so the clouds stay in view for the driver
      return f.y - 0.25 + roll * smooth(8, 40, out) * k - lerp(smooth(96, 150, out) * 9, 13 * (1 - Math.exp(-Math.max(0, out - 5) / 21)), k)
    }
    /** 0 where the ground has to be level for the landing field and its stands. */
    const calm = (x, z, f) => {
      let k = 1
      if (f.d > 120 || (!jumps.length && path.closed)) return k
      const s = f.exact ? f.s : path.project(x, z, q).s
      if (!path.closed) k = 1 - smooth(150, 100, s) * smooth(66, 50, f.d)
      for (const j of jumps) {
        k = Math.min(k, 1 - smooth(j.from - 60, j.from - 10, s) * smooth(j.to + 60, j.to, s) * smooth(118, 84, f.d))
      }
      return k
    }
    const peaks = (x, z, d) => {
      let amp = smooth(760, 2000, d)
      if (amp <= 0) return 0
      if (gap > 0) {
        let da = Math.abs(Math.atan2(z - path.center.z, x - path.center.x) - sunAz)
        if (da > Math.PI) da = Math.PI * 2 - da
        amp *= 1 - gap * 0.9 * smooth(0.85, 0.3, da)
      }
      return amp * Math.max(0, T(x / 7000 + 0.13, z / 7000 + 0.36) * 1750 - 430)
    }
    const relief = (x, z, f) => {
      const e = shelf(x, z, f.d)
      if (e < -11) return turf(x, z, f)
      const deep = floor + peaks(x, z, f.d)
      return e > -3 ? deep : lerp(turf(x, z, f), deep, smooth(-11, -3, e))
    }
    const land = createLand(ctx, path, { relief, verge: 9, blend: 14, floor: level, peak: 1500, bridges: cuts.map((c, i) => jumps.filter(j => j.gorge)[i].gorge), tuck: s => (on(s, 1) ? FIELD - half + 0.4 : jumps.some(j => s > j.start - 2 && s < j.end + 5) ? 5 : 4.6) })
    lap('land')
    const surface = createSurface(ctx, {
      layers: [
        ['grass', 11, [0x2b2f1b, 0x434828, 0x5f6138, 0x837b4c, 0xa3966a]],
        ['forest', 12, [0x2e2a19, 0x4a4124, 0x6b5a30, 0x8a7440, 0x5a6232]],
        ['gravel', 14, [0x34322f, 0x4c4a46, 0x67645f, 0x87837c]],
        ['rock', 13, [0x2b2b2e, 0x3f4043, 0x565759, 0x737372]],
        ['snow', 5]
      ],
      scales: [3.1, 4.1, 3.2, 9, 7],
      extend: { paint: COLUMNS, ...(lit ? { pars: GLOW_GLSL, extra: 'axGlow(w, n)' } : {}) }
    })
    const { mean } = surface
    const paint = (x, y, z, ny, f, w) => {
      const e = f.d - half
      w[0] = smooth(0.3, 0.72, noise(x / 74 + 0.7, z / 74)) * smooth(3, 14, e) * 0.8
      w[1] = smooth(2.4, 0.4, e) * 0.7 + smooth(0.58, 0.78, noise(x / 38 + 0.3, z / 38)) * 0.6
      const h = y - level
      const wild = smooth(300, 700, f.d) // peaks beyond the clouds
      w[2] = wild * smooth(40, 190, h + noise(x / 500, z / 500) * 110)
      w[3] = wild * smooth(120, 330, h + noise(x / 700, z / 700) * 170)
    }
    lap('surface')

    const cliffs = createCliffs(ctx, surface.material, { cell: 680 })
    const fr = {}
    const wr = [0, 0, 0, 0]
    const cover = (x, z) => {
      land.probe(x, z, fr)
      paint(x, 0, z, 1, fr, wr)
      return [wr[0], wr[1], 0, 0]
    }
    const outer = { x0: rim.x0 + 160, z0: rim.z0 + 160, x1: rim.x0 + (rim.nx - 1) * 10 - 160, z1: rim.z0 + (rim.nz - 1) * 10 - 160 }
    const lines = contours((x, z) => {
      land.probe(x, z, f0)
      return shelf(x, z, f0.d)
    }, outer, 8)
    const top = (x, z) => {
      land.probe(x, z, fr)
      return turf(x, z, fr)
    }
    // the height field already drops at the rim, so the light is taken at the height of the turf
    const shine = (x, z) => [land.sunlit(x, top(x, z) + 1.5, z), 0.95]
    lines.forEach((line, i) => cliffs.rim(line, { top, foot: floor - 6, size: () => 6.6, inset: 22, light: shine, cover, seed: i * 7 }))
    for (const i of isles) {
      const crown = (x, z) => i.y + (noise(x / 80 + i.seed, z / 80) - 0.5) * Math.min(18, i.r * 0.3) + smooth(i.r, 0, Math.hypot(x - i.x, z - i.z)) * i.r * 0.07
      const line = island(noise, i)
      const size = clamp(i.r * 0.12, 4.5, 11)
      const inner = cliffs.rim(line, { top: crown, foot: floor - 6, size: () => size, inset: Math.min(i.r * 0.34, size * 2.4), cover: (x, z) => [smooth(0.42, 0.66, noise(x / 120 + 0.7, z / 120)), 0.12, 0, smooth(level + 95, level + 150, i.y) * 0.4], seed: 100 + i.seed })
      cliffs.cap(inner, [i.x, i.z], { top: crown, cover: () => [0.4, 0.1, 0, 0] })
    }
    timing.cliffs = cliffs.finish()
    lap('rims')

    const spots2 = [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5], [0.5, 0], [0, 0.5], [1, 0.5], [0.5, 1], [0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]
    const skip = (x, z, size) => {
      for (const [u, v] of spots2) {
        const [px, pz] = [x + u * size, z + v * size]
        land.probe(px, pz, f0)
        if (shelf(px, pz, f0.d) < 60 + size * 0.36) return false
        if (floor + peaks(px, pz, f0.d) > level - 30) return false
      }
      return true
    }
    const all = meshLand(ctx, land, { paint, material: surface.material, skip, patch: 8, onPatch: m => ctx.root.add(m) })
    let tris = 0
    for (const n of all) tris = n
    lap('mesh')

    const clouds = createCloudSea(ctx, land, level, {
      edge: (x, z) => {
        land.probe(x, z, f0)
        return Math.min(shelf(x, z, f0.d), isle(x, z))
      },
      depth: (x, z) => {
        land.probe(x, z, f0)
        return level - floor - peaks(x, z, f0.d)
      }
    })
    timing.cloudTriangles = clouds.triangles
    lap('clouds')

    const north = path.yaw[0] + 0.35
    skylaunch.envPaint = lighting.night ? auroraPaint(north, (lighting.rain ? 0.2 : 1.5) / lighting.exposure) : null
    if (lighting.night) createAurora(ctx, { center: [path.center.x, path.center.z], heading: north, power: lighting.rain ? 0.2 : 1.5 })

    // --- shadows of ramp and buildings ----------------------------------------------------------
    const at = framer(path)
    const blocks = shadowBlocks({ path, jumps, at })
    createShade(ctx, land, { count: 0, a: [], kind: [] }, { blocks })
    const direct = sunTest(blocks.filter(b => b.k > 0), sun)

    // --- course -------------------------------------------------------------------------------------
    const { shot, marks, emissive } = jumpMarks(ctx.THREE, jumps, half, FIELD)
    const see = (x, y, z, s, lat) => (land.spanned(s) > 0.02 ? [land.sunlit(x, y + 1, z), 1] : land.visibility(x, y, z, s, lat, []))
    createRoad(ctx, path, { section: 220, verge: { wall: 0.8, trees: 5, share: 0.3, color: [0.12, 0.12, 0.12] }, albedo: [0.078, 0.08, 0.085], center: 'none', patches: 0, dirtAmount: 0.1, wear: 0.8, start: true, grid: false, marks, emissive }, see)
    for (const j of jumps) {
      if (j.to - j.from < 20) continue
      createRoad(ctx, path, { section: 220, verge: { wall: 1.4, trees: 8, share: 0.45, color: [0.12, 0.12, 0.12] }, half: FIELD, bands: [[-FIELD, -23, -half], [half, 23, FIELD]], range: [j.from, j.to], albedo: [0.128, 0.13, 0.133], center: 'none', edge: -9, wear: 0, patches: 0, dirtAmount: 0.12, start: false, grid: false, marks, emissive }, see)
    }
    // paved ground below the ramps, shaded by the structure above it
    ctx.canopy = false
    for (const j of jumps) {
      if (solidPart(j.height) === 1) continue
      const E = half + SLAB
      const bands = []
      for (let i = 0; i <= 12; i++) bands.push((i / 6 - 1) * E)
      const under = (y, s, lat) => (Math.abs(lat) < half + 1 && s < j.end ? 0.42 : 0.9)
      createRoad(ctx, path, { flat: true, half: E, bands: [bands], range: [j.start + (j.end - j.start) * solidPart(j.height) - 6, j.end + 6], albedo: [0.2, 0.2, 0.198], tint: 0.12, center: 'none', edge: -9, wear: 0, patches: 0.25, dirtAmount: 0.25, start: false, grid: false }, (x, y, z, s, lat) => [land.sunlit(x, y + 1, z) * direct(x, y - 0.4, z), under(y, s, lat)])
    }
    const signs = signSheet(['apex', 'start', 'volta', 'krato', 'helio', 'nordlys', 'meridian', 'arcus'], FACES)
    const kit = createKit(ctx, {
      light: (x, y, z, out) => {
        land.light(x, z, out)
        out[0] *= direct(x, y + 0.4, z)
        return out
      },
      signs: signs.raster,
      cell: 380,
      lampColor: [0.86, 0.93, 1],
      extend: { surf: PATTERNS, ...(lit ? { pars: GLOW_GLSL, extra: 'axGlow(vAxW, n)' } : {}) }
    })
    kit.glow[GLOW.lamps] = lighting.lamps
    const V = createVenue(ctx, { kit, signs, sun: (x, y, z) => land.sunlit(x, y, z) * direct(x, y, z), lit })
    ctx.canopy = true
    createVerge(ctx, land, { material: surface.material, paint, kit, barrier: () => 'none', posts: false, section: 260, skip: s => Boolean(on(s)) })
    const venue = { ctx, path, land, kit, V, signs, jumps, at, lighting, lit, rand: makeRng('sky venue'), letters: createLetters(ctx), lines: createLines(ctx, lighting.night ? {} : lit ? { gain: 0.7, glare: 0.55 } : { gain: 0.42, glare: 0.12 }), beacons: createBeacons(ctx), displays: createDisplays(ctx), lamps: [], flags: [], moving: [], walkers: [], parked: [] }
    runUp(venue)
    if (!path.closed) paddock(venue, (x, z) => (land.probe(x, z, f0), shelf(x, z, f0.d)))
    jumps.forEach((j, i) => {
      launchRamp(venue, j, { title: 'SKY LAUNCH' })
      if (j.gorge) skyBridge(venue, j.gorge)
      if (j.to - j.from > 20) landing(venue, j, i)
    })
    aloft(venue, level)
    const boards = scoreboard(venue, shot)
    kit.finish()
    for (const k of ['letters', 'lines', 'beacons', 'displays']) venue[k].finish()
    timing.kit = kit.triangles
    lap('props')
    createCrowd(ctx, populate(venue), { lit, wet: lighting.rain ?? 0 })
    createFlags(ctx, venue.flags, { lit, wind: 0.75 })
    createParked(ctx, venue.parked.map(({ m, van }, i) => ({ x: m[3], y: m[7], z: m[11], turn: Math.atan2(m[2], m[0]), color: PAINTS[(i * 7) % PAINTS.length], van, sun: 1, sky: 1 })), { lit })
    lap('people')
    if (lit) illuminate(venue, lighting)
    lap('lamps')

    return {
      land,
      tris,
      timing,
      horizon: sky =>
        land.horizon(sky, (x, z, h, up) => {
          if (h < level + 3) return [0.8, 0.82, 0.84]
          const rock = smooth(0.24, 0.46, 1 - up)
          const snow = smooth(level + 210, level + 420, h) * (1 - rock)
          return [0, 1, 2].map(c => lerp(lerp(mean[0][c], mean[3][c], rock), mean[4][c], snow))
        }),
      visibility: (x, y, z) => {
        const v = land.visibility(x, y, z)
        return [v[0] * direct(x, y + 0.5, z), v[1]]
      },
      ground: (x, z) => land.height(x, z),
      surface: { dirt: 0.003, dust: [0.36, 0.34, 0.3] },
      update(frame) {
        startLights(kit, frame.state)
        boards(frame)
        for (const m of venue.moving) m(frame.time)
      }
    }
  }
}

const solidPart = H => (H > 11 ? 7.5 / H : 1)

/** Boxes that throw shadows on the ground, heights above the course. */
function shadowBlocks({ path, jumps, at }) {
  const { half } = path
  const list = []
  const box = (m, w, d, y0, y1, k = 0.86) => list.push({ x: m[3], z: m[11], turn: Math.atan2(m[2], m[10]), w, d, y0, y1, k, base: m[7] })
  const start = path.closed ? 0 : 6
  box(at(start), half * 2 + 6, 1.6, 7.6, 10.8)
  for (const j of jumps) {
    const L = j.end - j.start
    const foot = L * solidPart(j.height)
    const n = Math.max(2, Math.round(L / 9))
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) * L) / n
      const y = (j.height * a) / L
      box(at(j.start + a), half * 2 + 1.2, L / n + 0.6, a < foot ? 0 : y - 1.9, y - 0.1)
    }
    const s0 = j.end - 2.5
    const top = j.height + 21
    for (const sg of [-1, 1]) for (let k = 0; k < 3; k++) box(at(s0, sg * (half + 5.1 - k * 0.6)), 2.2 - k * 0.4, 3.6 - k * 0.9, (top * k) / 3, (top * (k + 1)) / 3)
    box(at(s0), half * 2 + 10, 1.7, j.height + 12.6, j.height + 16.6)
    if (j.to - j.from > 20) {
      for (const [m, w] of stands(at, j)) {
        const depth = 14 * 0.84
        box(M.mul(m, M.t(0, 0, -depth / 2)), w, depth, 0, 4.6)
        box(M.mul(m, M.t(0, 0, -depth + 0.2)), w, 0.5, 0, 12.6)
        box(M.mul(m, M.t(0, 0, 0.85 - depth / 2)), w, depth + 5, 13, 13.7)
      }
    }
    // the deck itself lies above its own shadow
    list.push({ ...list[list.length - 1], ...(m => ({ x: m[3], z: m[11], turn: Math.atan2(m[2], m[10]) }))(at((j.start + j.end) / 2)), w: half * 2 + 1.2, d: L, y0: 0, y1: 0, k: -60 })
  }
  return list
}

/** Frames of all grandstand sections at the landing field with their widths. */
function stands(at, j) {
  const list = []
  STANDS.forEach((d, i) => {
    const s = j.end + d
    if (s < j.from + 40 || s > j.to - 40) return
    for (const sg of [-1, 1]) for (const k of i % 3 ? [-1, 0, 1] : [-0.5, 0.5]) list.push([at(s + k * 30.4, sg * (FIELD + 9.4), -0.3, (-sg * Math.PI) / 2), 30, k, sg, i])
  })
  return list
}

/** Everything between the start and the foot of the ramp. */
function runUp(T) {
  const { path, kit, at, jumps, lamps, flags, lines, letters, displays, V, signs, lighting } = T
  const { half } = path
  startGate(T, path.closed ? 0 : 6, 'SKY LAUNCH')
  if (!path.closed) {
    // the tarmac reaches beyond both ends of the course
    const pad = { color: [0.088, 0.09, 0.094], rough: 0.92, surf: SURF.concrete }
    kit.add(block(half * 2 + 7, 0.5, 26), pad, at(-13, 0, -0.262))
    kit.add(block(half * 2 + 7, 0.5, 30), pad, at(path.length + 14.96, 0, -0.262))
  }
  jumps.forEach((j, i) => {
    const from = i ? jumps[i - 1].to + 40 : path.closed ? 8 : 9
    lightKerbs(T, from, j.start - 1, j.start)
    for (const d of [400, 300, 200]) {
      const s = j.end - d
      if (s > from + 24 && s < j.start - 30) gate(T, s, { color: d > 300 ? CYAN : d > 200 ? [0.25, 0.75, 1] : [1, 0.62, 0.08], label: String(d) })
    }
    gate(T, j.start - 1.5, { color: ORANGE, label: String(Math.round(j.end - j.start)), clear: 8.4 })
    let k = 0
    for (let s = from + 16; s < j.start - 8; s += 32, k++) {
      const side = k % 2 ? 1 : -1
      const lat = side * (half + 1.7)
      const [x, , z] = [at(s, lat)[3], 0, at(s, lat)[11]]
      const top = bladeLamp(kit, at(s, lat, -0.3), side, 1)
      lamps.push({ s, lat: side * (half + 0.3), h: 7, x: top[0], y: top[1], z: top[2], gx: x, gz: z, power: 26 * 49, color: [0.86, 0.94, 1], k: 2, reach: 34 })
      // banners between the lamps
      for (const sg of [-1, 1]) {
        const m = at(s + 16, sg * (half + 2.4), -0.5)
        kit.add(face(1.5, 5.4, [0, 0, 1, 1]), { color: k % 2 ? [0.6, 0.13, 0.01] : [0.02, 0.24, 0.42], rough: 0.7, surf: SURF.fabric }, M.mul(m, M.t(-sg * 0.8, 4.3, 0)))
        kit.add(face(1.5, 5.4, [0, 0, 1, 1]), { color: k % 2 ? [0.6, 0.13, 0.01] : [0.02, 0.24, 0.42], rough: 0.7, surf: SURF.fabric }, M.mul(m, M.t(-sg * 0.8, 4.3, -0.02), M.ry(Math.PI)))
        kit.add(face(0.09, 7.6, [0, 0, 1, 1]), WHITE, M.mul(m, M.t(0, 3.5, 0.02)))
        letters.text(M.mul(m, M.t(-sg * 0.8, 6.5, 0.03)), 'APEX', 0.92, [0.62, 0.62, 0.6], { mode: INK.paint, vertical: true, weight: 0.6 })
      }
    }
    // speed read-out in front of the ramp
    const m = screenFrame(kit, at(j.start - 34, half + 9.5, -1.6, -0.3), 9.6, 5, 5)
    letters.text(M.mul(m, M.t(-3.2, 1.35, 0.05)), 'SPEED', 0.72, PURE, { mode: INK.solid, power: 1.2 })
    letters.text(M.mul(m, M.t(3.6, -1.75, 0.05)), 'KM/H', 0.72, PURE, { mode: INK.solid, power: 1.2 })
    displays.field(M.mul(m, M.t(-0.75, -0.5, 0.04)), 3, 3, 3.1, ORANGE, 2)
  })
}

/** Stand, tents and trucks around the start. */
function paddock(T, edge) {
  const { path, kit, at, V, rand, walkers, parked } = T
  const { half } = path
  const safe = m => edge(m[3], m[11]) < -9
  const put = (s, lat, turn, build) => {
    const m = at(s, lat, -0.27, turn)
    if (safe(m)) build(m)
  }
  for (const k of [-0.5, 0.5]) put(48 + k * 26.4, -(half + 11), Math.PI / 2, m => V.stand(m, { w: 26, rows: 9, roof: 4.4, seat: [[0.55, 0.12, 0.01], [0.5, 0.5, 0.49]], back: 'louvre', sign: ['volta', 'nordlys'], ends: [k < 0, k > 0], share: 0.95 }))
  put(66, half + 15, -Math.PI / 2, m => V.tower(m, { floors: 3 }))
  for (let i = 0; i < 5; i++) put(2 + i * 9.5, half + 12, -Math.PI / 2, m => V.pagoda(m, 6, i % 2 ? [0.55, 0.12, 0.01] : [0.62, 0.62, 0.6]))
  for (let i = 0; i < 3; i++) put(-14 + i * 22, half + 27, -Math.PI / 2, m => V.truck(m, (i * 3) % 8, { awning: true }))
  put(44, half + 28, -Math.PI / 2, m => V.motorhome(m, 1))
  for (let i = 0; i < 26; i++) put(-46 + (i % 13) * 2.9, (i < 13 ? -1 : 1) * (half + 22 + (i % 3) * 0.2), (rand() < 0.5 ? 0 : Math.PI) + Math.PI / 2, m => rand() < 0.86 && parked.push({ m, van: rand() < 0.2 }))
  // people between tents and course
  for (let i = 0; i < 150; i++) {
    const right = rand() < 0.7
    const s = right ? -8 + rand() * 66 : 14 + rand() * 74
    const lat = right ? half + 3.4 + rand() ** 1.5 * 16 : -(half + 3 + rand() ** 2 * 5)
    put(s, lat, 0, m => walkers.push(m))
  }
  for (let i = 0; i < 8; i++) put(-4 + i * 15, (i % 2 ? 1 : -1) * (half + 5.4), 0, m => {
    kit.add(face(0.08, 8, [0, 0, 1, 1]), WHITE, M.mul(m, M.t(0, 4, 0)))
    kit.add(face(0.08, 8, [0, 0, 1, 1]), WHITE, M.mul(m, M.t(0, 4, 0), M.ry(Math.PI / 2)))
    T.flags.push({ x: m[3], y: m[7] + 7.2, z: m[11], w: 2.4, h: 1.5, kind: i % 5, a: i % 2 ? [0.02, 0.24, 0.42] : [0.6, 0.13, 0.01], b: [0.6, 0.6, 0.58], sun: 1, sky: 1 })
  })
}

/** Apron with its boards, stands, masts and screens. */
function landing(T, j, index) {
  const { path, kit, at, lamps, letters, displays, V, signs, lines, beacons } = T
  // kerb around the paved field, the ground lies a little deeper
  const edge = { x0: FIELD - path.half, step: 24 }
  for (const sg of [-1, 1]) {
    for (let s = j.from; s < j.to - 1; s += 100) kit.add(sweep(path, s, Math.min(j.to, s + 100), sg, [[-0.3, 0.012], [0.12, 0.05], [0.2, -0.9]], edge), CONCRETE)
    for (const [s, turn] of [[j.from, 0], [j.to, Math.PI]]) kit.add(face(FIELD - path.half, 1.2, [0, 0, FIELD - path.half, 1.2]), CONCRETE, at(s, (sg * (FIELD + path.half)) / 2, -0.59, turn))
  }
  markers(T, j, FIELD)
  // stands with their backs to the clouds
  for (const [m, w, k, sg, i] of stands(at, j)) {
    const wide = i % 3 ? 1 : 0.5
    V.stand(m, { w, rows: 14, roof: 5.4, seat: i % 2 ? [[0.02, 0.2, 0.36], [0.5, 0.5, 0.49]] : [[0.55, 0.12, 0.01], [0.5, 0.5, 0.49]], back: 'louvre', sign: [SPONSORS[(i * 3 + (sg > 0 ? 1 : 4)) % 9], SPONSORS[(i * 3 + (sg > 0 ? 2 : 6) + Math.round(k)) % 9]], ends: [k === -wide, k === wide], share: 0.94 })
  }
  // boards at the border of the field, open in front of the numbers
  for (const sg of [-1, 1]) {
    for (let s = j.from + 8, n = 0; s < j.to - 8; s += 12, n++) {
      const d = (((s - j.end) % 50) + 50) % 50
      if (d > 43 || d < 7) continue
      const m = at(s, sg * (FIELD + 4.4), -0.25, (-sg * Math.PI) / 2)
      const name = SPONSORS[Math.floor((s - j.from) / 50 + (sg > 0 ? 0 : 4)) % SPONSORS.length]
      kit.add(face(11.4, 1.25, signs.uv(name)), { color: [1, 1, 1], surf: SURF.sign, glow: GLOW.always, alpha: T.lit ? 0.45 : 0.06 }, M.mul(m, M.t(0, 0.72, 0.03)))
      kit.add(face(11.8, 1.45, [0, 0, 1, 1]), DARK, M.mul(m, M.t(0, 0.72, 0)))
      kit.add(face(11.8, 1.45, [0, 0, 1, 1]), DARK, M.mul(m, M.t(0, 0.72, -0.02), M.ry(Math.PI)))
    }
  }
  // floodlights
  let k = 0
  for (let s = j.from + 14; s < j.to; s += 62, k++) {
    for (const sg of [-1, 1]) {
      if (stands(at, j).some(([m, w, , side]) => side === sg && Math.abs(path.project(m[3], m[11], {}).s - s) < w * 0.7)) continue
      const lat = sg * (FIELD + 6.4)
      V.flood(at(s, lat, -0.3, (-sg * Math.PI) / 2), 17)
      const p = at(s, sg * (FIELD - 5))
      lamps.push({ s, lat: sg * (FIELD - 5), h: 17, x: p[3], y: 17, z: p[11], gx: p[3], gz: p[11], power: 9 * 289, color: [1, 0.97, 0.92], k: 1.7, reach: 64 })
    }
  }
  // screens turned towards the approaching car
  const board = (s, lat, turn, w, h, lift) => {
    const m = screenFrame(kit, at(s, lat, -0.3, turn), w, h, lift)
    const a = h / 11
    letters.text(M.mul(m, M.t(-w * 0.45, h * 0.385, 0.05)), 'JUMP DISTANCE', 0.85 * a, PURE, { mode: INK.solid, power: 1.2, align: 0 })
    displays.field(M.mul(m, M.t(0, h * 0.155, 0.04)), 0, 6, 4.4 * a, CYAN, 1.9)
    for (const [r, x, name, c] of [[1, -0.25, 'LAST', PURE], [2, 0.25, 'BEST', ORANGE]]) {
      letters.text(M.mul(m, M.t(w * (x - 0.2), -h * 0.185, 0.05)), name, 0.8 * a, PURE, { mode: INK.solid, power: 1.1, align: 0 })
      displays.field(M.mul(m, M.t(w * x, -h * 0.35, 0.04)), r, 5, 2.6 * a, c, 1.7)
    }
    lines.line(M.apply(m, [-w * 0.46, -h * 0.075, 0.06]), M.apply(m, [w * 0.46, -h * 0.075, 0.06]), 0.09, CYAN, { power: 1 })
  }
  for (const d of [230, 570, 760]) {
    const s = j.end + d
    if (s < j.from + 10 || s > j.to - 30) continue
    for (const sg of [-1, 1]) board(s, sg * (FIELD + 13), -sg * 0.42, 24, 11, 6)
  }
  // portal at the end of the field
  const s = Math.min(j.to + 6, path.length - 4)
  if (!path.closed || s < path.length - 40) {
    const m = at(s)
    const w = (path.half + 3) * 2
    gate(T, s, { color: ORANGE, label: 'END', clear: 9 })
    beacons.add(...[0, 1, 2].map(c => M.apply(m, [w / 2, 12, 0])[c]), 1.2, [1, 0.05, 0.03], 1.2, 1)
  }
}

/** Balloons, airship and at night a swarm of drones. */
function aloft(T, level) {
  const { path, kit, at, jumps, beacons, moving, lighting } = T
  const j = jumps[0]
  const a = j ? j.start : path.length * 0.3
  const place = (mesh, m) => {
    mesh.matrixAutoUpdate = false
    mesh.matrix.set(m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8], m[9], m[10], m[11], 0, 0, 0, 1)
    mesh.matrixWorldNeedsUpdate = true
  }
  const SETS = [[[0.55, 0.1, 0.01], [0.6, 0.58, 0.54], [0.03, 0.12, 0.3]], [[0.02, 0.25, 0.4], [0.6, 0.6, 0.58], [0.6, 0.35, 0.02]], [[0.5, 0.02, 0.05], [0.62, 0.42, 0.04], [0.16, 0.02, 0.2]], [[0.04, 0.28, 0.18], [0.6, 0.58, 0.5], [0.5, 0.05, 0.02]]]
  const spots = [[a - 190, -128, 24, 1], [a + 60, 205, 66, 1.15], [a + 330, -230, 88, 1.2], [a + 620, 190, 52, 1.05], [a + 900, -170, 74, 1.1]]
  if (!(lighting.rain > 0.3)) {
    spots.forEach(([s, lat, y, k], i) => {
      const m = at(s, lat, y, i * 1.3)
      const mesh = kit.moving(q => balloon(q, M.id(), k, SETS[i % 4]))
      const sway = t => place(mesh, M.mul(M.t(Math.sin(t * 0.05 + i) * 5, Math.sin(t * 0.09 + i * 2) * 3.4, Math.cos(t * 0.04 + i) * 5), m, M.ry(t * 0.02)))
      sway(0)
      moving.push(sway)
    })
  }
  if (j) airship(T, at(j.end + 210, -96, j.height + 78, Math.PI / 2 - 0.5), 'APEX RACING', { power: lighting.night ? 1.4 : 0.5 })
  if (lighting.night && j) drones(beacons, at(j.end + 420, 60, j.height + 150), 'APEX', 6.5, [0.35, 0.8, 1], 2.4)
}

/** Fills the stands. */
function populate({ ctx, V, land, rand, lit, walkers }) {
  const people = new People()
  const light = [1, 1]
  const share = clamp(0.3 + ctx.quality.tier.trees * 0.62, 0.45, 1)
  for (const q of V.seats) {
    const c0 = M.apply(q.m, [(q.a + q.b) / 2, q.y + 1.1, q.z])
    const sunny = land.sunlit(c0[0], c0[1], c0[2])
    const sky = q.roof ? lerp(0.85, 0.5, q.row / q.rows) : 0.95
    for (let x = q.a; x <= q.b; x += 0.56) {
      if (rand() > q.share * share) continue
      const r = rand()
      const c = M.apply(q.m, [x + (rand() - 0.5) * 0.16, q.y, q.z + (rand() - 0.5) * 0.1])
      const pose = r < 0.36 ? POSE.sit : r < 0.52 ? POSE.cap : r < 0.66 ? POSE.clap : r < 0.78 ? POSE.stand : r < 0.92 ? POSE.cheer : POSE.photo
      people.add(c[0], c[1], c[2], 1.62 + rand() * 0.24, pose, rand(), SHIRTS[Math.floor(rand() * SHIRTS.length)], sunny, sky, lit ? 0.12 : 0)
    }
  }
  for (const m of walkers) {
    land.light(m[3], m[11], light)
    people.add(m[3], m[7], m[11], 1.62 + rand() * 0.24, rand() < 0.75 ? POSE.stand : rand() < 0.5 ? POSE.photo : POSE.cheer, rand(), SHIRTS[Math.floor(rand() * SHIRTS.length)], light[0], 0.95, 0)
  }
  return people
}

/** Light of all lamps on course, field and structures. */
function illuminate({ ctx, path, land, V, lamps, jumps }, lighting) {
  const e = lighting.lamps / lighting.exposure
  const list = lamps.map(l => ({ ...l, power: l.power * e }))
  // light lines of kerbs and parapets, only on the road itself
  const seams = []
  for (const j of jumps) {
    for (let s = j.start + 3; s < j.end; s += 6) {
      const k = (s - j.start) / (j.end - j.start)
      const color = CYAN.map((v, c) => lerp(v, ORANGE[c], smooth(0.1, 0.85, k)))
      for (const sg of [-1, 1]) seams.push({ s, lat: sg * path.half, h: 1.5, power: 9 * e, color, k: 1, reach: 14 })
    }
  }
  createLamps(ctx, path, {
    lamps: [...list, ...seams],
    rows: { period: 32, height: 7, half: [0.75, 0.13], lateral: path.half + 0.2, count: 2, radiance: [7, 7.6, 8].map(v => v * e), share: s => (jumps.some(j => s > j.start - 8 && s < j.from) ? 0 : 0.6) },
    span: FIELD + 3,
    reach: 64
  })
  const { box } = path
  const margin = 90
  const span = Math.max(box.x1 - box.x0, box.z1 - box.z0) + margin * 2
  createGlow(ctx, {
    x0: (box.x0 + box.x1 - span) / 2,
    z0: (box.z0 + box.z1 - span) / 2,
    span,
    size: 1024,
    lights: list.map(l => ({ x: l.gx, y: l.h, z: l.gz, power: l.power, color: l.color, k: l.k, reach: l.reach })),
    level: (x, z) => Math.max(land.height(x, z), path.y[0] - 14),
    lampHeight: 17
  })
  createHalos(ctx, [...V.lamps.map(l => ({ ...l, color: l.color.map(v => v * e) })), ...lamps.filter(l => l.h < 10).map(l => ({ x: l.x, y: l.y - 0.1, z: l.z, radius: 1.3, color: l.color.map(v => v * 1.1 * e) }))])
}

/** Measures flights of the player and feeds the displays. */
function scoreboard({ path, jumps, displays }, shot) {
  const q = {}
  const metres = v => (v > 0 ? v.toFixed(1) : '---')
  let flight = null
  let last = 0
  let best = 0
  let clock = 0
  let fade = 0
  const show = () => {
    displays.set(1, metres(last).padStart(5))
    displays.set(2, metres(best).padStart(5))
  }
  const reset = () => {
    flight = null
    last = 0
    shot.set(-1e5, 0, -1e5, 0)
    displays.set(0, '  0.0M')
    show()
  }
  reset()
  displays.set(3, '  0')
  return frame => {
    const { state } = frame
    if (state.time < clock - 0.25) reset()
    clock = state.time
    const car = state.cars.find(c => c.id === state.playerId)
    if (!car) return
    path.project(car.position.x, car.position.z, q)
    displays.set(3, String(Math.min(999, Math.round(Math.abs(car.speed) * 3.6))).padStart(3))
    const j = jumps.find((r, i) => q.s > r.end - 0.5 && q.s < (jumps[i + 1]?.start ?? Infinity))
    const d = j ? q.s - j.end : 0
    if (car.airborne && j && d > 0) flight = { j, d }
    else if (flight) {
      last = Math.max(0, d || flight.d)
      best = Math.max(best, last)
      shot.z = q.s
      shot.w = 1
      flight = null
      show()
    }
    fade = flight ? 1 : Math.max(0, fade - frame.dt * 1.5)
    shot.x = q.s
    shot.y = fade
    displays.set(0, (flight ? flight.d : last).toFixed(1).padStart(5) + 'M')
  }
}
