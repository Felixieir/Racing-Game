// SKY LAUNCH: a basalt plateau above a sea of clouds. Long run-up, steel ramp, a gorge below
// the flight path and a measured landing field.
import { clamp, hash3, lerp, makeRng, sat, smooth } from '../core/math.js'
import { mountainTile } from '../core/erosion.js'
import { tiled } from '../core/texgen.js'
import { createRoad } from '../track/road.js'
import { createLand, Field, meshLand } from './land.js'
import { createSurface } from './surface.js'
import { createVerge } from './verge.js'
import { createKit } from './kit.js'
import { signSheet } from './signs.js'
import { createProps } from './props.js'
import { startLights } from './alpine.js'
import { COLUMNS, contours, createCliffs, island } from './basalt.js'
import { auroraPaint, createAurora, createCloudSea, createVeils } from './cloudsea.js'

const DROP = 44 // the clouds lie this far below the lowest point of the course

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
      let r = path.closed ? 40 : lerp(70, 40, smooth(90, 200, s))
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
      for (const j of jumps) {
        if (f.d > 120) continue
        const s = f.exact ? f.s : path.project(x, z, q).s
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
    const land = createLand(ctx, path, { relief, verge: 9, blend: 14, floor: level, peak: 1500, bridges: cuts.map((c, i) => jumps.filter(j => j.gorge)[i].gorge) })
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
      extend: { paint: COLUMNS }
    })
    const { mean } = surface
    const paint = (x, y, z, ny, f, w) => {
      const e = f.d - half
      w[0] = smooth(0.3, 0.72, noise(x / 74 + 0.7, z / 74)) * smooth(3, 14, e) * 0.8
      w[1] = smooth(4, 0.8, e) * 0.95 + smooth(0.6, 0.78, noise(x / 38 + 0.3, z / 38)) * 0.5
      const h = y - level
      const wild = smooth(300, 700, f.d) // peaks beyond the clouds
      w[2] = wild * smooth(40, 190, h + noise(x / 500, z / 500) * 110)
      w[3] = wild * smooth(120, 330, h + noise(x / 700, z / 700) * 170)
    }
    lap('surface')

    const cliffs = createCliffs(ctx, surface.material)
    const fr = {}
    const wr = [0, 0, 0, 0]
    const cover = (x, z) => {
      land.probe(x, z, fr)
      paint(x, 0, z, 1, fr, wr)
      return [wr[0], wr[1], 0, 0]
    }
    const lit = (x, z) => land.light(x, z, [1, 1])
    const outer = { x0: rim.x0 + 160, z0: rim.z0 + 160, x1: rim.x0 + (rim.nx - 1) * 10 - 160, z1: rim.z0 + (rim.nz - 1) * 10 - 160 }
    const lines = contours((x, z) => {
      land.probe(x, z, f0)
      return shelf(x, z, f0.d)
    }, outer, 8)
    const top = (x, z) => {
      land.probe(x, z, fr)
      return turf(x, z, fr)
    }
    lines.forEach((line, i) => cliffs.rim(line, { top, foot: floor - 6, size: () => 6.6, inset: 22, light: lit, cover, seed: i * 7 }))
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
    const all = meshLand(ctx, land, { paint, material: surface.material, skip, onPatch: m => ctx.root.add(m) })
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

    if (lighting.night) createAurora(ctx, { center: [path.center.x, path.center.z], heading: path.yaw[0] + 0.35, power: lighting.rain ? 0.2 : 1.5 })

    // --- road -------------------------------------------------------------------------------------
    createRoad(ctx, path, { center: 'none', patches: 0.2 }, (x, y, z, s, lat) => (land.spanned(s) > 0.02 ? [land.sunlit(x, y + 1, z), 1] : land.visibility(x, y, z, s, lat, [])))
    const signs = signSheet(['apex', 'start', 'volta', 'krato', 'helio', 'nordlys', 'meridian', 'arcus'])
    const kit = createKit(ctx, { light: (x, y, z, out) => land.light(x, z, out), signs: signs.raster })
    const props = createProps(ctx, { path, land, kit, signs })
    createVerge(ctx, land, { material: surface.material, paint, kit, barrier: () => 'none', posts: false })
    props.gantry(path.closed ? 0 : 6)
    kit.finish()
    lap('props')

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
      visibility: (x, y, z) => land.visibility(x, y, z),
      ground: (x, z) => land.height(x, z),
      surface: { dirt: 0.003, dust: [0.36, 0.34, 0.3] },
      update(frame) {
        startLights(kit, frame.state)
      }
    }
  }
}
