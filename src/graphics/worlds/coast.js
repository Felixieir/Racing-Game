// PACIFIC COAST: highway around a headland, open sea on one side, beaches and cliffs, palms,
// white villas and a hazy coastal range on the other. The sun sets over the water.
import { bell, clamp, lerp, makeRng, sat, smooth } from '../core/math.js'
import { mountainTile } from '../core/erosion.js'
import { tiled } from '../core/texgen.js'
import { createRoad } from '../track/road.js'
import { createLand, Field, meshLand } from './land.js'
import { createSurface } from './surface.js'
import { createKit } from './kit.js'
import { createVerge } from './verge.js'
import { signSheet } from './signs.js'
import { createProps } from './props.js'
import { startLights } from './alpine.js'
import { createOcean, oceanMaterial } from './water.js'

const rad = Math.PI / 180
// the sun of the evening stands over the sea when seen from the start, slightly to the left
const SUNSET = { sunAzimuth: -14, sunElevation: 7 }

export const coast = {
  id: 'coast',
  lighting: {
    base: { altitude: 20, groundAlbedo: [0.17, 0.16, 0.12] },
    sunset: { ...SUNSET }
  },
  build({ ctx, path, lighting, shadows }) {
    const { half } = path
    const { quality } = ctx
    const P = plan(path)
    const { SEA, D, beach, bridge } = P
    const timing = {}
    const noise = tiled(ctx.noise.fields.r, ctx.noise.size)
    const tile = mountainTile(5)
    const T = tiled(tile.data, tile.size)

    /** Height of the coastal plain or cliff top a place belongs to. */
    const plateau = (x, z, f) => lerp(f.y, SEA + 7 + noise(x / 640 + 0.3, z / 640) * 16, smooth(70, 300, f.d))
    const relief = (x, z, f) => {
      const d = D(x, z)
      const top = plateau(x, z, f)
      if (d > 0) return shoreline(d, top - SEA, beach(x, z), noise(x / 31, z / 31)) + SEA
      const inland = -d
      const e = Math.max(0, f.d - half)
      const q = Math.min(inland, e * 1.1)
      const u = noise(x / 330 + 0.4, z / 330 + 0.11)
      // rolling hills beside the road, lower inside of the loop
      const inside = smooth(-0.3, 0.3, f.inside)
      const slope = lerp(0.07, 0.46, smooth(0.3, 0.62, u))
      const cap = lerp(lerp(5, 34, smooth(0.32, 0.66, noise(x / 610 + 0.7, z / 610 + 0.2))), 15, inside)
      let h = cap * (1 - Math.exp((-slope * q) / cap))
      h += (noise(x / 70, z / 70) - 0.42) * 5 * smooth(8, 60, q)
      h += T(x / 1900 + 0.21, z / 1900 + 0.55) * 190 * smooth(60, 700, inland) * smooth(60, 420, f.d)
      h += (T(x / 7000 + 0.13, z / 7000 + 0.36) * 1250 + 50) * smooth(260, 1900, inland)
      return top + h
    }

    const t1 = performance.now()
    const land = createLand(ctx, path, { relief, verge: 2.4, blend: 8, walls: { max: 4.2, from: 2.2 }, peak: 1500, floor: SEA, bridges: bridge ? [bridge] : [] })
    timing.land = performance.now() - t1
    const f = {}
    // distance to the waterline, needed by the sea and the ground
    const line = pair(path, (x, z) => {
      const d = D(x, z)
      if (d < -80) return d - 20
      land.probe(x, z, f)
      return d - waterline(plateau(x, z, f) - SEA, beach(x, z))
    })
    const t2 = performance.now()
    const surface = createSurface(ctx, {
      layers: [
        ['grass', 11, [0x3a3a1c, 0x5a5229, 0x7d6c38, 0xa08a4e, 0xc2ab6e]],
        ['forest', 12, [0x2b2a18, 0x3f3b22, 0x57502f, 0x6f6640, 0x3f4a26]],
        ['gravel', 14, [0x6a5d4a, 0x8c7c63, 0xab9a7e, 0xc6b698]],
        ['rock', 13, [0x57493b, 0x7d6a55, 0xa08a6e, 0xbfa888]],
        ['sand', 15, [0xb99c74, 0xcdb189, 0xddc49d, 0xebd6b4]]
      ],
      scales: [3.2, 4.4, 3.6, 11, 5.5],
      forest: [0.035, 0.042, 0.018],
      shore: { level: SEA }
    })
    const { mean } = surface
    timing.surface = performance.now() - t2
    const paint = (x, y, z, ny, g, w) => {
      const e = g.d - half
      const d = D(x, z)
      const b = beach(x, z)
      w[0] = smooth(0.34, 0.6, noise(x / 150 + 0.2, z / 150)) * smooth(6, 26, e) * (d > 0 ? 0 : 1)
      w[1] = smooth(3.4, 0.8, e)
      const under = smooth(SEA + 0.6, SEA - 0.6, y)
      w[2] = smooth(1, 4, d) * (1 - b) * (1 - under * 0.7)
      w[3] = Math.max(smooth(1.2, 4.5, d) * smooth(0.25, 0.6, b), under * smooth(2, 9, line(x, z)))
      if (w[3] > 0.5) w[1] *= 1 - w[3]
    }
    const t0 = performance.now()
    let tris = 0
    const skip = (x, z, size) => line(x + size / 2, z + size / 2) > size * 0.75 + 110
    for (const n of meshLand(ctx, land, { paint, material: surface.material, onPatch: m => ctx.root.add(m), skip })) tris = n
    timing.mesh = performance.now() - t0

    const deck = (x, y, z, s, lat) => (land.spanned(s) > 0.02 ? [land.sunlit(x, y + 1.2, z), 1] : land.visibility(x, y, z, s, lat, []))
    createRoad(ctx, path, { center: 'double', centerColor: [0.78, 0.5, 0.06], tint: 0.3, dirt: [0.4, 0.33, 0.23], dirtAmount: 0.35 }, deck)
    const signs = signSheet(['apex', 'start', 'volta', 'krato', 'helio', 'nordlys', 'meridian', 'arcus', 'bendLeft', 'bendRight'])
    const kit = createKit(ctx, { light: (x, y, z, out) => land.light(x, z, out), signs: signs.raster })
    const props = createProps(ctx, { path, land, kit, signs })
    const t4 = performance.now()
    createVerge(ctx, land, { material: surface.material, paint, kit, stone: [0.4, 0.36, 0.29], barrier: () => 'none' })
    timing.verge = performance.now() - t4
    props.gantry(path.closed ? 0 : 6)
    props.obstacles('concrete')
    kit.finish()

    const t5 = performance.now()
    const sea = oceanMaterial(ctx, { wind: [-P.ax, -P.az] })
    const ocean = createOcean(ctx, land, SEA, {
      material: sea,
      finest: quality.tier.water ? 4 : 6,
      shore: (x, z, out) => {
        out[0] = line(x, z)
        out[1] = beach(x, z)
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
      visibility: (x, y, z) => land.visibility(x, y, z),
      ground: (x, z) => Math.max(land.height(x, z), SEA),
      surface: { dirt: 0.004 },
      update(frame) {
        startLights(kit, frame.state)
      }
    }
  }
}

/** Distance between the upper edge of the shore and the still water. */
const waterline = (H, sand) => lerp(2.2 + H * 0.72, clamp(H * 4.6, 18, 46), sand)

/** Height above the sea for a point d metres beyond the edge of land that stands H high. */
function shoreline(d, H, sand, rough) {
  const at = clamp(H * 4.6, 18, 46)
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
  const { half, center } = path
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
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2
    const c = outline(path, P, [Math.cos(a), Math.sin(a)], sun)
    let score = 0
    for (let k = 0; k < P.length; k += 2) {
      const p = P[k]
      const wet = side => [14, 40, 90].map(e => (c.at(p.x + p.rx * side * (half + e), p.z + p.rz * side * (half + e)) > 0 ? 1 : 0))
      const l = wet(-1)
      const r = wet(1)
      const [sl, sr] = [l[0] + l[1] + l[2], r[0] + r[1] + r[2]]
      const early = p.s < 260 || (path.closed && p.s > path.length - 110) ? 2.5 : 1
      score += (Math.max(sl, sr) - Math.min(sl, sr) * 1.6) * early
    }
    score /= P.length
    // open water below the setting sun
    for (const s of [0, 90, 200]) {
      path.at(Math.min(s, path.length), q)
      for (const r of [160, 420, 1100, 2400]) score += c.at(q.x + sun[0] * r, q.z + sun[1] * r) > 0 ? 0.16 : -0.1
    }
    if (!best || score > best.score) best = { score, ...c }
  }
  const raw = best.at
  const [ax, az_] = best.axis

  /** Beaches alternate with cliffs; the start always has a beach. */
  const rand = makeRng('coast' + Math.round(path.length))
  const phase = rand()
  const share = P.map(p => {
    const toStart = path.closed ? Math.min(p.s, path.length - p.s + 40) : p.s
    const first = smooth(235, 185, toStart)
    const wave = smooth(0.35, 0.6, Math.sin((p.s / 330 + phase) * Math.PI * 2) * 0.5 + 0.5)
    return Math.max(first, wave * smooth(9.5, 7.5, p.y - SEA)) * smooth(11, 8.5, p.y - SEA)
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
    // far coasts are mostly rock
    return lerp(v / sum, 0.15, smooth(300, 700, Math.sqrt(near)))
  })
  const D = pair(path, raw)
  const out = { SEA, D, beach, bridge: null, ax, az: az_, sun, start, P, score: best.score }
  plans.set(path, out)
  return out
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
