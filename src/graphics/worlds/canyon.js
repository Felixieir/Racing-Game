// RED CANYON: desert highway through red sandstone country. Wide sand plains with mesas on the
// horizon alternate with a deep gorge; the bodies of rock come from canyon-rock.js.
import { clamp, lerp, makeRng, sat, smooth, TAU } from '../core/math.js'
import { createRoad } from '../track/road.js'
import { startLights } from './alpine.js'
import { closeRing, createRock, createSolids, createStone, outline, RIMS } from './canyon-rock.js'
import { createTumbleweeds, plantDesert } from './canyon-flora.js'
import { createKit } from './kit.js'
import { createLand, meshLand } from './land.js'
import { createProps } from './props.js'
import { signSheet } from './signs.js'
import { createVerge } from './verge.js'

export const canyon = {
  id: 'canyon',
  lighting: {
    base: { altitude: 1400, groundAlbedo: [0.4, 0.2, 0.115], roadAlbedo: [0.16, 0.148, 0.136], cloudCover: 0.26, cirrus: 0.4 },
    clear: { sunElevation: 48, sunAzimuth: 122, exposure: 1.45, fogDensity: 0.00017, fogFalloff: 0.0032 },
    sunset: { sunElevation: 8, sunAzimuth: -62 },
    night: { sunElevation: 38, sunAzimuth: 120 },
    rain: { fogDensity: 0.0007 }
  },
  build({ ctx, path, state, lighting, shadows }) {
    ctx.canopy = true
    const timing = {}
    const lap = (name, t) => (timing[name] = performance.now() - t)
    let t0 = performance.now()
    const { half } = path
    const site = plan(path)
    const { quality } = ctx
    const fine = clamp(12 / quality.tier.cells, 0.75, 1.5)

    // --- desert floor ---------------------------------------------------------------------
    const far = [] // bodies that belong to the coarse height rasters
    let solid = true
    const relief = (x, z, f) => {
      let h = desert(land_.noise, x, z, f)
      if (solid) for (const b of far) h = Math.max(h, b.at(x, z))
      return h
    }
    const land_ = { noise: null }
    // the landscape needs its noise before the first height is asked for
    const { r, size } = { r: ctx.noise.fields.r, size: ctx.noise.size }
    land_.noise = tile(r, size)
    const n = land_.noise
    for (const m of site.mesas) {
      const ring = outline(n, { ...m, step: Math.max(9, m.r * 0.09) * fine })
      const [ax, az, bx, bz] = bounds(ring)
      const poly = ring.map(q => [q.x, q.z])
      const rimY = site.datum + m.rim
      far.push({ ...m, ring, at: (x, z) => (x < ax || z < az || x > bx || z > bz || !inside(poly, x, z) ? -1e3 : rimY) })
    }
    const land = createLand(ctx, path, { relief, verge: 2.6, blend: 15, walls: null, peak: site.datum + 150, floor: undefined })
    const flat = fn => (x, z, f) => {
      solid = false
      const h = fn(x, z, f)
      solid = true
      return h
    }
    const floor = flat(land.height)
    lap('land', t0)

    // --- rock -------------------------------------------------------------------------------
    t0 = performance.now()
    const stone = createStone(ctx, { datum: site.datum })
    lap('stone', t0)
    t0 = performance.now()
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
    const rock = createRock(ctx, { path, floor, datum: site.datum, shade, noise: n })
    const near = []
    for (const w of site.walls) near.push({ ...w, ring: wallRing(path, w, n, fine) })
    for (const b of site.buttes) near.push({ ...b, ring: outline(n, { ...b, step: clamp(b.r * 0.07, 1.25, 3.4) * fine }) })
    for (const b of near) solids.add(b.ring, site.datum + b.rim - 1, 1.2)
    for (const a of site.arches) {
      solids.add(legRing(a.frame, -a.left, -a.w - 1, a.depth * 0.5), a.frame.y + a.tall - 2, 0)
      solids.add(legRing(a.frame, a.w + 1, a.right, a.depth * 0.5), a.frame.y + a.tall * 0.75, 0)
    }
    solids.bake()
    for (const b of near) {
      const { rim, seed } = b
      const rand = makeRng('rim' + seed)
      const steps = RIMS.filter(t => t <= rim + 0.1)
      const pick = rand() * 10
      rock.mass(b.ring, {
        seed,
        step: 1.35 * fine,
        swell: b.swell ?? 3,
        pillar: b.pillar ?? 14,
        lumps: b.lumps ?? 1.3,
        bench: b.bench || (() => 0.3),
        top: (q, i) => {
          // the rim steps down to lower ledges in places
          const v = n(i * 0.0051 * (b.ring.length / 200 + 0.6) + pick, seed * 0.37) + (b.lower?.(q) ?? 0)
          return steps[Math.max(0, steps.length - 1 - (v > 0.66 ? 1 : 0) - (v > 0.86 ? 1 : 0) - (v > 1.3 ? 1 : 0))]
        },
        apron: b.apron || (q => floor(q.x, q.z) - site.datum + 1.2 + 6 * n(q.x / 37, q.z / 37 + seed) ** 2)
      })
    }
    lap('rock', t0)
    t0 = performance.now()
    for (const b of far) {
      const q0 = b.ring[0]
      const base = floor(q0.x, q0.z) - site.datum
      const lower = RIMS[Math.max(0, RIMS.indexOf(b.rim) - 1)]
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
        top: (q, i) => (n(i * 0.031 + b.seed * 0.7, 0.4) > 0.68 ? lower : b.rim),
        apron: (q, i) => base + (b.rim - base) * lerp(0.26, 0.5, n(i * 0.013 + b.seed, 0.9))
      })
    }
    for (const a of site.arches) rock.arch(a.frame, a)
    for (const s of site.spires) rock.spire(s.x, s.z, s.h, s.r, s)
    rock.finish(stone.rock, shadows)
    timing.rockTriangles = rock.triangles
    lap('far', t0)

    // --- ground, road and its edges -----------------------------------------------------------
    t0 = performance.now()
    const paint = (x, y, z, ny, f, w) => {
      const foot = solids.top.inside(x, z) ? solids.foot.at(x, z) : 0
      w[0] = smooth(0.47, 0.62, n(x / 190 + 0.2, z / 190)) * 0.8 + foot * 0.3
      w[1] = smooth(0.42, 0.33, n(x / 230 + 0.7, z / 230 + 0.1)) * smooth(0.965, 0.995, ny) * (1 - foot)
      w[2] = foot * 0.9
      w[3] = f.exact ? (f.d - half) / 12.75 : 1
    }
    const flatLand = { ...land, height: floor, meshHeight: flat(land.meshHeight), light }
    let tris = 0
    for (const count of meshLand(ctx, flatLand, { paint, material: stone.ground, onPatch: m => ctx.root.add(m) })) tris = count
    lap('mesh', t0)
    const visibility = (x, y, z, s, lat, out = [1, 1]) => {
      land.light(x, z, out)
      if (solids.top.inside(x, z)) {
        out[0] *= solids.sun(x, y, z, 2)
        // the walls glow in the light of the other side, a road in the shade is never black
        out[1] *= lerp(0.5, 1, solids.groundSky.at(x, z))
      }
      return out
    }
    createRoad(ctx, path, { albedo: [0.205, 0.193, 0.18], tint: 0.35, center: 'double', centerColor: [0.6, 0.34, 0.035], lanes: path.width >= 14 ? 4 : 2, dash: [3, 9], patches: 0.8, wear: 0.7, dirt: stone.mean[0], dirtAmount: 0.75 }, (x, y, z, s, lat) => visibility(x, y, z, s, lat, [1, 1]))
    const signs = signSheet(['apex', 'start', 'volta', 'krato', 'helio', 'nordlys', 'meridian', 'arcus', 'bendLeft', 'bendRight', 'serpentine', 'rocks', 'limit80', 'noPassing', 'km1', 'km2', 'km3', 'km4'])
    const kit = createKit(ctx, { light: (x, y, z, out) => light(x, z, out), signs: signs.raster })
    kit.signUv = signs
    const props = createProps(ctx, { path, land: flatLand, kit, signs })
    t0 = performance.now()
    createVerge(ctx, flatLand, {
      material: stone.ground,
      paint,
      kit,
      barrier: (s, side) => (path.bend(s, 40) * side > 0.0052 ? 'rail' : 'none')
    })
    lap('verge', t0)
    props.gantry(path.closed ? 0 : 6)
    timing.chevrons = props.chevrons()
    props.obstacles('concrete')
    kit.finish()

    // --- plants -----------------------------------------------------------------------------
    t0 = performance.now()
    const open = (x, z) => !solids.top.inside(x, z) || solids.foot.at(x, z) < 0.42
    const plants = plantDesert(ctx, { path, land, floor, light, open, shadows, timing })
    const roll = createTumbleweeds(ctx, { path, floor, light, open, count: quality.tier.grass > 0 ? 7 : 4 })
    lap('flora', t0)

    return {
      site,
      land,
      tris,
      timing,
      horizon: sky => land.horizon(sky, (x, z, h) => (h > land.near.at(x, z) + 20 ? [0.4, 0.17, 0.09] : stone.mean[0])),
      visibility: (x, y, z) => visibility(x, y, z),
      ground: (x, z) => floor(x, z),
      surface: { dirt: 0.012, dirtMax: 0.5, dust: [0.5, 0.27, 0.16], loose: 0.2, track: [0.3, 0.15, 0.09] },
      update(frame) {
        plants.update(frame.camera)
        roll(frame)
        startLights(kit, frame.state)
      }
    }
  }
}

/** Plain, long swells, a field of low dunes and a dry river bed. */
function desert(n, x, z, f) {
  const away = smooth(60, 420, f.d)
  let h = f.y + (n(x / 860 + 0.2, z / 860) - 0.5) * 30 * away + (n(x / 230 + 0.7, z / 230 + 0.1) - 0.5) * 7 * smooth(12, 110, f.d)
  const erg = smooth(0.5, 0.64, n(x / 700 + 0.4, z / 700 + 0.9)) * smooth(9, 40, f.d)
  if (erg > 0) {
    // crescent shaped waves with a steep lee side
    const p = (x * 0.83 + z * 0.56) / 62 + (n(x / 260, z / 260 + 0.3) - 0.5) * 4.2
    const u = p - Math.floor(p)
    h += erg * 4.2 * (u < 0.74 ? smooth(0, 0.74, u) : smooth(1, 0.74, u)) * (0.35 + 0.9 * n(x / 330 + 0.6, z / 330))
  }
  const wash = Math.abs(n(x / 620 + 0.15, z / 620 + 0.55) - 0.5)
  h -= smooth(0.02, 0.007, wash) * smooth(14, 44, f.d) * 2.4
  return h + smooth(1500, 3000, f.d) * 70
}

const tile = (data, size) => {
  const m = size - 1
  return (u, v) => {
    const x = (u + 4096) * size
    const y = (v + 4096) * size
    const xi = Math.floor(x)
    const yi = Math.floor(y)
    const a = x - xi
    const b = y - yi
    const i0 = xi & m
    const i1 = (xi + 1) & m
    const j0 = (yi & m) * size
    const j1 = ((yi + 1) & m) * size
    const top = data[j0 + i0] + (data[j0 + i1] - data[j0 + i0]) * a
    return top + (data[j1 + i0] + (data[j1 + i1] - data[j1 + i0]) * a - top) * b
  }
}

function bounds(ring) {
  let [ax, az, bx, bz] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const { x, z } of ring) [ax, az, bx, bz] = [Math.min(ax, x), Math.min(az, z), Math.max(bx, x), Math.max(bz, z)]
  return [ax, az, bx, bz]
}
function inside(poly, x, y) {
  let k = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i]
    const [bx, by] = poly[j]
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) k = !k
  }
  return k
}

/** Outline of a gorge wall: its face follows the course, both ends are rounded. */
function wallRing(path, w, n, fine) {
  const { half } = path
  const { side, from, to, depth } = w
  const p = {}
  const pts = []
  const put = (s, lat, mid) => {
    path.at(path.closed ? ((s % path.length) + path.length) % path.length : clamp(s, 0, path.length), p)
    const over = path.closed ? 0 : s - clamp(s, 0, path.length)
    pts.push({
      x: p.x + p.rx * side * lat + p.fx * over,
      z: p.z + p.rz * side * lat + p.fz * over,
      mx: p.x + p.rx * side * mid + p.fx * over,
      mz: p.z + p.rz * side * mid + p.fz * over,
      s
    })
  }
  const gap = s => w.gap(s, n)
  const thick = s => Math.max(9, Math.min(depth, w.room(s) - half - gap(s) - 1.5))
  const step = 1.2 * fine
  const count = Math.ceil((to - from) / step)
  for (let i = 0; i <= count; i++) {
    const s = lerp(from, to, i / count)
    put(s, half + gap(s), half + gap(s) + thick(s) * 0.5)
  }
  const cap = (at, dir) => {
    const t = thick(at)
    const r = Math.min(t * 0.62, 26)
    const k = Math.max(4, Math.round((t * 1.6) / (step * 1.6)))
    const list = []
    for (let i = 1; i < k; i++) {
      const a = (i / k) * Math.PI
      list.push([at + dir * Math.sin(a) * r, half + gap(at) + (t * (1 - Math.cos(a))) / 2, half + gap(at) + t * 0.5])
    }
    return dir > 0 ? list : list.reverse()
  }
  for (const q of cap(to, 1)) put(...q)
  const back = []
  const m = Math.ceil((to - from) / (5.5 * fine))
  for (let i = 0; i <= m; i++) {
    const s = lerp(to, from, i / m)
    back.push(pts.length)
    put(s, half + gap(s) + thick(s), half + gap(s) + thick(s) * 0.5)
  }
  // the back of a wall inside of a bend would fold over itself
  for (let pass = 0; pass < 14; pass++) {
    for (const i of back.slice(1, -1)) {
      pts[i].x = pts[i].x * 0.5 + (pts[i - 1].x + pts[i + 1].x) * 0.25
      pts[i].z = pts[i].z * 0.5 + (pts[i - 1].z + pts[i + 1].z) * 0.25
    }
  }
  for (const q of cap(from, -1)) put(...q)
  return closeRing(pts)
}

/** Outline of one leg of an arch for the light raster. */
function legRing(f, from, to, d) {
  return [[from, -d], [to, -d], [to, d], [from, d]].map(([x, z]) => ({ x: f.x + f.rx * x + f.fx * z, z: f.z + f.rz * x + f.fz * z }))
}

// --- where things stand ------------------------------------------------------------------------
const plans = new WeakMap()
/** Gorge, arch, buttes and mesas derived from the course. */
function plan(path) {
  if (!plans.has(path)) plans.set(path, layout(path))
  return plans.get(path)
}

function layout(path) {
  const { half, length, closed } = path
  const rand = makeRng('canyon' + Math.round(length))
  const datum = path.center.y - 1
  const p = {}
  const q = {}
  const wrap = s => (closed ? ((s % length) + length) % length : clamp(s, 0, length))
  /** Free width beside the course up to the middle between two of its legs. */
  const room = (s, side, max = 120) => {
    path.at(wrap(s), p)
    for (let e = 12; e < max; e += 6) {
      const d = half + e
      if (path.project(p.x + p.rx * side * d, p.z + p.rz * side * d, q).distance < d - 3) return half + e - 5
    }
    return half + max
  }
  const start = s => (closed ? Math.min(wrap(s), length - wrap(s)) : wrap(s))
  const ramped = (a, b) => path.ramps.some(r => r.end + 190 > a && r.start - 60 < b)
  const blocks = path.obstacles.map(o => path.project(o.x, o.z, q).s)
  const site = { datum, walls: [], arches: [], buttes: [], mesas: [], spires: [], gorge: null }
  const taken = []

  // the gorge takes the most winding stretch, seen from a car the view keeps opening up anew
  if (length > 900) {
    const len = clamp(length * 0.16, 170, 420)
    let best = null
    for (let s = 150; s + len < length - (closed ? 140 : 70); s += 12) {
      if (ramped(s, s + len)) continue
      let turn = 0
      let tight = 0
      let free = 120
      for (let t = s; t <= s + len; t += 12) {
        const k = Math.abs(path.bend(t, 24))
        turn += k * 12
        tight = Math.max(tight, k)
      }
      for (let t = s; t <= s + len; t += 48) free = Math.min(free, room(t, 1), room(t, -1))
      const hits = blocks.filter(b => b > s - 30 && b < s + len + 30).length
      const score = Math.min(turn, 2.4) - Math.max(0, tight - 1 / 48) * 80 + Math.min(free, 70) / 60 - hits * 0.4
      if (!best || score > best.score) best = { score, from: s, to: s + len }
    }
    if (best) {
      site.gorge = best
      for (const side of [-1, 1]) {
        const { from, to } = best
        const a = from + (side > 0 ? 14 : 0)
        const b = to - (side > 0 ? 0 : 18)
        const cache = new Map()
        site.walls.push({
          side,
          from: a,
          to: b,
          depth: 62,
          rim: 67.8,
          seed: side > 0 ? 3 : 8,
          swell: 3.2,
          pillar: 15,
          room: s => {
            const k = Math.round(s / 12)
            if (!cache.has(k)) cache.set(k, room(k * 12, side))
            return cache.get(k)
          },
          gap: (s, n) => {
            // wider on the inside of bends for the view ahead, funnel shaped at both ends
            const c = -path.bend(wrap(s), 34) * side
            return 5.2 + 4.4 * n(s / 210 + side * 0.31, 0.27) + clamp((c - 0.005) * 850, 0, 11) + 13 * (1 - smooth(0, 46, s - a)) ** 2 + 13 * (1 - smooth(0, 46, b - s)) ** 2
          },
          bench: ring => (ring.s === undefined ? 0.6 : lerp(0.35, 1.5, smooth(0.36, 0.62, noise1(ring.s / 57 + side * 3.1)))),
          lower: ring => (ring.s === undefined ? 0 : 0.9 * (1 - smooth(0, 60, Math.min(ring.s - a, b - ring.s))))
        })
      }
    }
  }
  const inGorge = (s, soft = 0) => site.gorge && s > site.gorge.from - soft && s < site.gorge.to + soft

  // a natural arch with a long view of it
  if (length > 380) {
    let best = null
    for (let s = 90; s < length - 90; s += 10) {
      if (inGorge(s, 90) || ramped(s, s) || start(s) < 90) continue
      if (blocks.some(b => Math.abs(b - s) < 24)) continue
      if (room(s, 1, 60) < half + 40 || room(s, -1, 60) < half + 40) continue
      path.at(s, p)
      let score = -Math.abs(path.bend(s, 40)) * 60
      for (const back of [50, 90, 140, 200, 270]) {
        if (!closed && s - back < 0) continue
        path.at(wrap(s - back), q)
        const dx = p.x - q.x
        const dz = p.z - q.z
        const c = (dx * q.fx + dz * q.fz) / (Math.hypot(dx, dz) || 1)
        score += smooth(0.93, 0.995, c)
      }
      if (inGorge(s, 220)) score -= 0.6
      score -= smooth(260, 90, start(s)) * 0.8
      if (!best || score > best.score) best = { score, s }
    }
    if (best) {
      path.at(best.s, p)
      const frame = { x: p.x, y: p.y, z: p.z, rx: p.rx, rz: p.rz, fx: p.fx, fz: p.fz }
      site.arches.push({ s: best.s, frame, w: half + 9, h: 20, left: half + 33, right: half + 26, tall: 36, depth: 13, seed: 4 })
    }
  }

  // --- free standing rock ---------------------------------------------------------------------
  const clear = (x, z, r, gap = 6) => {
    if (path.project(x, z, q).distance < half + r + gap) return false
    return taken.every(t => Math.hypot(x - t.x, z - t.z) > r + t.r)
  }
  if (site.gorge) for (let s = site.gorge.from - 20; s <= site.gorge.to + 20; s += 24) for (const side of [-1, 1]) {
    path.at(wrap(s), p)
    taken.push({ x: p.x + p.rx * side * (half + 34), z: p.z + p.rz * side * (half + 34), r: 34 })
  }
  // broken remains of the same fin continue on both sides of the arch
  for (const a of site.arches) {
    path.at(a.s, p)
    for (const side of [-1, 1]) {
      const len = side < 0 ? 30 : 20
      const e = (side < 0 ? a.left : a.right) + len + (side < 0 ? -3 : 5)
      const x = p.x + p.rx * side * e
      const z = p.z + p.rz * side * e
      if (path.project(x, z, q).distance > half + 20) site.buttes.push({ x, z, r: side < 0 ? 11 : 9, stretch: len / 10, turn: Math.atan2(p.rz, p.rx) + 0.06, rim: side < 0 ? 37.6 : 22, seed: 21 + side, rough: 0.3, swell: 1.9, pillar: 9 })
      taken.push({ x: p.x + p.rx * side * (e - len * 0.4), z: p.z + p.rz * side * (e - len * 0.4), r: len * 1.4 + 8 })
    }
  }
  // hero butte in the middle of the loop
  if (closed) {
    let pole = { d: 0 }
    for (let x = path.box.x0; x < path.box.x1; x += 14) {
      for (let z = path.box.z0; z < path.box.z1; z += 14) {
        const d = path.project(x, z, q).distance
        if (Math.sign(q.lateral) === (path.inner || 1) && d > pole.d && clear(x, z, 30)) pole = { d, x, z }
      }
    }
    if (pole.d > 110) {
      const r = clamp(pole.d * 0.2, 24, 52)
      site.buttes.push({ x: pole.x, z: pole.z, r, stretch: 1.7, turn: rand() * 3, rim: 82.8, seed: 5, rough: 0.4, swell: r * 0.09, pillar: 17, lumps: 2, apron: null, hero: true })
      taken.push({ x: pole.x, z: pole.z, r: r * 2 + 30 })
    }
  }
  // outcrops and groups of spires along the open road
  const count = Math.round(length / 95)
  for (let i = 0; i < count; i++) {
    const s = ((i + 0.5 + (rand() - 0.5) * 0.6) / count) * length
    const side = rand() > 0.5 ? 1 : -1
    if (inGorge(s, 50) || start(s) < 50 || ramped(s, s)) continue
    path.at(s, p)
    const kind = rand()
    if (kind < 0.62) {
      const r = 6 + rand() ** 2 * 17
      const stretch = 1.2 + rand() * 1.5
      const e = half + r * 1.5 + 9 + rand() * 48
      const x = p.x + p.rx * side * e
      const z = p.z + p.rz * side * e
      if (!clear(x, z, r * stretch, 6)) continue
      site.buttes.push({ x, z, r, stretch, turn: rand() * 3.1, rim: r > 14 ? 37.6 : r > 9 ? 22 : 4.7 + (rand() > 0.5 ? 17.3 : 0), seed: 30 + i, rough: 0.45, swell: r * 0.13, pillar: 7 + r * 0.3 })
      taken.push({ x, z, r: r * stretch + 4 })
    } else {
      const e = half + 20 + rand() * 40
      const x = p.x + p.rx * side * e
      const z = p.z + p.rz * side * e
      const m = 5 + Math.floor(rand() * 5)
      if (!clear(x, z, 12, 4)) continue
      for (let k = 0; k < m; k++) {
        const a = rand() * TAU
        const d = Math.sqrt(rand()) * 17
        const h = 5 + rand() ** 1.4 * 17
        const px = x + Math.cos(a) * d
        const pz = z + Math.sin(a) * d
        const w = 0.9 + h * 0.105
        if (path.project(px, pz, q).distance < half + 6 + w) continue
        site.spires.push({ x: px, z: pz, h, r: w, seed: i * 17 + k, cap: rand() > 0.84 ? 1.7 : 0.95 + rand() * 0.32, neck: 0.62 + rand() * 0.26, lean: rand() * 0.09 })
      }
      taken.push({ x, z, r: 20 })
    }
  }

  // --- mesas on the horizon: chosen where drivers look along the straights --------------------
  const views = []
  for (let s = 0; s < length; s += 60) {
    path.at(s, p)
    views.push([p.x, p.z, p.fx, p.fz])
  }
  const reach = Math.hypot(path.box.x1 - path.box.x0, path.box.z1 - path.box.z0) / 2
  const seen = views.map(() => 0)
  for (let k = 0; k < 13; k++) {
    let best = null
    for (let i = 0; i < 90; i++) {
      const a = rand() * TAU
      const back = k > 8
      const d = back ? reach + 1100 + rand() * 900 : reach + 170 + rand() ** 1.3 * 900
      const r = back ? 190 + rand() * 260 : 34 + rand() ** 1.6 * 130
      const x = path.center.x + Math.cos(a) * d
      const z = path.center.z + Math.sin(a) * d
      if (path.project(x, z, q).distance < r * 1.6 + 120) continue
      if (!site.mesas.every(m => Math.hypot(x - m.x, z - m.z) > (r + m.r) * 1.5 + 60)) continue
      let score = rand() * 0.3
      const gain = views.map(([vx, vz, fx, fz], v) => {
        const dx = x - vx
        const dz = z - vz
        const l = Math.hypot(dx, dz)
        const off = Math.acos(clamp((dx * fx + dz * fz) / l, -1, 1)) - 0.17
        return Math.exp(-off * off * 16) * Math.exp(-seen[v] * 1.1)
      })
      for (const g of gain) score += g
      if (!best || score > best.score) best = { score, gain, x, z, r }
    }
    if (!best) continue
    best.gain.forEach((g, v) => (seen[v] += g))
    const { x, z, r } = best
    const tower = r < 70
    site.mesas.push({ x, z, r, stretch: tower ? 1 + rand() * 0.5 : 1.2 + rand() * 1.3, turn: rand() * 3.1, rim: k > 8 ? 149 : tower ? 121 : rand() > 0.5 ? 112 : 82.8, seed: 60 + k, rough: tower ? 0.35 : 0.5 })
  }
  return site
}

/** Smooth 1D noise 0..1. */
function noise1(x) {
  const i = Math.floor(x)
  const h = k => {
    const v = Math.sin(k * 127.1 + 3.7) * 43758.5453
    return v - Math.floor(v)
  }
  return lerp(h(i), h(i + 1), smooth(0, 1, x - i))
}
