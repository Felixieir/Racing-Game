// Sandstone country: one geological column for the whole landscape, bodies of rock built from
// it (canyon walls, mesas, spires, arches) and the two materials that show it.
import { Geo } from '../core/geo.js'
import { clamp, hash3, lerp, makeRng, polygonDistance, sat, smooth, TAU } from '../core/math.js'
import { shaderMaterial } from '../core/shaderlib.js'
import { byte, cached, eachWorley, normalize, normals, terrainLayer, TERRAIN_LAYER_SIZE as L, tiled, tileFbm } from '../core/texgen.js'
import { Field } from './land.js'

// --- geology -------------------------------------------------------------------------------
const BASE = -36
const SPAN = 192
/** Beds from the bottom up: thickness, hardness, width of the joint blocks, linear colour. */
const BEDS = [
  [28, 0.2, 5, [0.37, 0.15, 0.088]],
  [11, 0.16, 3, [0.4, 0.158, 0.088]],
  [1.7, 0.8, 2.6, [0.55, 0.32, 0.19]],
  [3.3, 0.15, 3, [0.35, 0.128, 0.076]],
  [14, 1, 7, [0.51, 0.22, 0.112]],
  [2.4, 0.1, 3, [0.27, 0.135, 0.12]],
  [10.6, 0.92, 5, [0.47, 0.172, 0.088]],
  [2.6, 1, 3.4, [0.62, 0.45, 0.31]],
  [2.6, 0.12, 3, [0.32, 0.125, 0.08]],
  [2, 0.75, 2.8, [0.5, 0.235, 0.125]],
  [3, 0.15, 3, [0.28, 0.13, 0.112]],
  [22.6, 1, 9, [0.55, 0.26, 0.138]],
  [2.4, 0.1, 3, [0.26, 0.105, 0.076]],
  [8.6, 0.85, 4.6, [0.46, 0.178, 0.092]],
  [4, 1, 4, [0.63, 0.47, 0.33]],
  [4.2, 0.18, 3, [0.3, 0.13, 0.095]],
  [25, 1, 10, [0.5, 0.203, 0.102]],
  [2.4, 0.1, 3, [0.25, 0.12, 0.105]],
  [6.6, 0.95, 5, [0.39, 0.2, 0.132]],
  [5, 0.2, 3, [0.36, 0.155, 0.095]],
  [23, 0.95, 9, [0.59, 0.37, 0.232]],
  [7, 0.25, 4, [0.4, 0.175, 0.108]]
]
/** Upper edges of the beds that form cliffs: natural heights for a rim. */
export const RIMS = [4.7, 22, 37.6, 42.2, 67.8, 82.8, 112, 121, 149]

const column = () =>
  cached('canyon:column', () => {
    const N = SPAN * 10
    const out = new Float32Array(N)
    const run = new Float32Array(N)
    const bed = new Uint8Array(N)
    const tops = []
    let t = 0
    let sum = 0
    BEDS.forEach(([thick, hard], b) => {
      for (let k = Math.round(t * 10); k < Math.min(N, Math.round((t + thick) * 10)); k++) {
        const u = (k + 0.5) / 10 - t
        bed[k] = b
        // ledges are rounded at the top, soft beds hollowed out below the next ledge
        out[k] = hard > 0.5 ? 0.5 * hard - 0.6 * Math.exp((u - thick) / 0.5) - 0.3 * Math.exp(-u / 0.35) : -(0.35 + 1.05 * (u / thick)) * (1 - hard) * Math.min(1, thick / 3)
        run[k] = sum
        sum += hard > 0.5 ? 0.006 : 0.1
      }
      t += thick
      tops.push(BASE + t)
    })
    return { N, out, run, bed, tops }
  })

/** Gentle folds of the beds; the shader repeats this exactly. */
export const dip = (x, z) => 2.4 * Math.sin(x * 0.0061 + z * 0.0043 + 1.3) + 1.7 * Math.sin(z * 0.0097 - x * 0.0052)
const DIP = 'float dip(vec2 p) { return 2.4 * sin(p.x * 0.0061 + p.y * 0.0043 + 1.3) + 1.7 * sin(p.y * 0.0097 - p.x * 0.0052); }'

/** Mesh rows between two levels; every ledge gets a crisp edge. */
function levels(t0, t1, step) {
  const cuts = [t0]
  for (const t of column().tops) if (t > cuts[cuts.length - 1] + step * 0.34 && t < t1 - 0.3) cuts.push(t)
  cuts.push(t1)
  const rows = []
  for (let i = 0; i + 1 < cuts.length; i++) {
    const a = cuts[i] + (i ? 0.08 : 0)
    const b = cuts[i + 1] - (i + 2 < cuts.length ? 0.08 : 0)
    const n = Math.max(1, Math.round((b - a) / step))
    for (let k = 0; k <= n; k++) rows.push(lerp(a, b, k / n))
  }
  return rows
}

/** Irregular vertical joints along an outline: [identity of the block, distance to the joint]. */
function joint(a, width, seed, out) {
  const c = a / width
  const i = Math.floor(c)
  const at = k => k + (hash3(k, seed, 3) - 0.5) * 0.7
  const k = c < at(i) ? i - 1 : c > at(i + 1) ? i + 1 : i
  out[0] = hash3(k, seed, 7)
  out[1] = Math.min(c - at(k), at(k + 1) - c) * width
}

// --- outlines ------------------------------------------------------------------------------
/**
 * Lets the level of a rim change in long steps only: short towers and narrow notches would
 * look like shards. levels in steps of spacing metres, least = shortest run in metres.
 */
export function settle(levels, spacing, least, closed) {
  const n = levels.length
  for (let pass = 0; pass < 80; pass++) {
    let first = 0
    if (closed) while (first < n && levels[first] === levels[(first + n - 1) % n]) first++
    if (first === n) break
    const runs = []
    for (let k = 0; k < n; k++) {
      const t = levels[(first + k) % n]
      if (!runs.length || runs[runs.length - 1].t !== t) runs.push({ t, at: first + k, size: 0 })
      runs[runs.length - 1].size++
    }
    const m = runs.length
    let k = -1
    runs.forEach((r, i) => {
      if (r.size * spacing < least && (k < 0 || r.size < runs[k].size)) k = i
    })
    if (k < 0 || m < 2) break
    const beside = []
    if (closed || k > 0) beside.push(runs[(k + m - 1) % m].t)
    if (closed || k < m - 1) beside.push(runs[(k + 1) % m].t)
    const { t, at, size } = runs[k]
    const next = t > Math.max(...beside) ? Math.max(...beside) : Math.min(...beside)
    for (let i = 0; i < size; i++) levels[(at + i) % n] = next
  }
  return levels
}

/** Completes an outline: normals pointing out, constant winding. m = crest point of a vertex. */
export function closeRing(points) {
  let area = 0
  const n = points.length
  for (let i = 0; i < n; i++) area += points[i].x * points[(i + 1) % n].z - points[(i + 1) % n].x * points[i].z
  const ring = area > 0 ? points.slice().reverse() : points
  for (let i = 0; i < n; i++) {
    const a = ring[(i + n - 2) % n]
    const b = ring[(i + 2) % n]
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1
    ring[i].nx = -(b.z - a.z) / l
    ring[i].nz = (b.x - a.x) / l
  }
  return ring
}

/** Free standing body: irregular outline around a centre, long bodies are stretched and turned. */
export function outline(noise, { x, z, r, stretch = 1, turn = 0, seed = 0, rough = 0.3, step }) {
  const c = Math.cos(turn)
  const s = Math.sin(turn)
  const raw = []
  const count = 96
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU
    const ca = Math.cos(a)
    const sa = Math.sin(a)
    const k = r * (1 + rough * ((noise(ca * 0.16 + seed * 0.317, sa * 0.16 + seed * 0.571) - 0.5) * 2.4 + (noise(ca * 0.44 + seed * 0.713, sa * 0.44) - 0.5) * 1.1))
    const u = ca * k * stretch
    const v = sa * k
    const reach = r * (stretch - 1)
    const m = clamp(u, -reach, reach) * 0.96
    raw.push({ x: x + u * c - v * s, z: z + u * s + v * c, mx: x + m * c, mz: z + m * s })
  }
  return closeRing(resample(raw, step))
}

function resample(raw, step) {
  const n = raw.length
  const arc = [0]
  for (let i = 0; i < n; i++) arc.push(arc[i] + Math.hypot(raw[(i + 1) % n].x - raw[i].x, raw[(i + 1) % n].z - raw[i].z))
  const count = Math.max(9, Math.round(arc[n] / step))
  const out = []
  let k = 0
  for (let i = 0; i < count; i++) {
    const a = (i / count) * arc[n]
    while (arc[k + 1] < a) k++
    const t = (a - arc[k]) / (arc[k + 1] - arc[k] || 1)
    const p = raw[k]
    const q = raw[(k + 1) % n]
    out.push({ x: lerp(p.x, q.x, t), z: lerp(p.z, q.z, t), mx: lerp(p.mx, q.mx, t), mz: lerp(p.mz, q.mz, t) })
  }
  return out
}

// --- light -----------------------------------------------------------------------------------
/** Fine height raster of the rock close to the course for crisp shadows and enclosed places. */
export function createSolids(ctx, path, floor) {
  const m = 120
  const { box } = path
  const step = 3
  const x0 = box.x0 - m
  const z0 = box.z0 - m
  const nx = Math.ceil((box.x1 - box.x0 + m * 2) / step) + 2
  const nz = Math.ceil((box.z1 - box.z0 + m * 2) / step) + 2
  const low = Math.min(...path.y) - 60
  const top = new Field(x0, z0, step, nx, nz)
  top.data.fill(low)
  let peak = low
  const sunDir = ctx.u.uAxSun.value
  const flat = Math.hypot(sunDir.x, sunDir.z) || 1e-3
  const sx = sunDir.x / flat
  const sz = sunDir.z / flat
  const rise = sunDir.y / flat
  const DIRS = Array.from({ length: 8 }, (_, i) => [Math.cos((i / 8) * TAU + 0.3), Math.sin((i / 8) * TAU + 0.3)])
  const solids = {
    top,
    /** ring: outline, y: height of its rim in the world. */
    add(ring, y, inset = 1) {
      const poly = []
      const skip = Math.max(1, Math.floor(ring.length / 130))
      for (let i = 0; i < ring.length; i += skip) poly.push([ring[i].x, ring[i].z])
      let [ax, az, bx, bz] = [Infinity, Infinity, -Infinity, -Infinity]
      for (const [x, z] of poly) [ax, az, bx, bz] = [Math.min(ax, x), Math.min(az, z), Math.max(bx, x), Math.max(bz, z)]
      const i0 = Math.max(0, Math.floor((ax - x0) / step))
      const i1 = Math.min(nx - 1, Math.ceil((bx - x0) / step))
      const j0 = Math.max(0, Math.floor((az - z0) / step))
      const j1 = Math.min(nz - 1, Math.ceil((bz - z0) / step))
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const x = x0 + i * step
          const z = z0 + j * step
          const d = -polygonDistance(poly, x, z) - inset
          if (d <= 0) continue
          const h = typeof y === 'function' ? y(x, z, d) : y
          const q = j * nx + i
          if (h > top.data[q]) top.data[q] = h
          if (h > peak) peak = h
        }
      }
    },
    /** True inside of a rock, with a margin in metres. */
    solid(x, z, y) {
      return top.at(x, z) > y
    },
    sun(x, y, z, first = 3) {
      let v = 1
      for (let t = first; t < 380 && v > 0; t += Math.max(2.4, t * 0.15)) {
        const h = y + t * rise
        if (h > peak) break
        v = Math.min(v, 0.5 + (h - top.at(x + sx * t, z + sz * t)) / (0.9 + t * 0.03))
      }
      return sat(v)
    },
    sky(x, y, z) {
      let sum = 0
      for (const [dx, dz] of DIRS) {
        let e = 0
        for (const t of [5, 11, 22, 44]) e = Math.max(e, (top.at(x + dx * t, z + dz * t) - y) / t)
        sum += 1 - e / Math.sqrt(1 + e * e)
      }
      return sum / 8
    },
    /** Rasters of the light at ground level, after the last body has been added. */
    bake() {
      const near = floor
      solids.groundSun = top.like().fill((x, z) => solids.sun(x, near(x, z) + 0.9, z, 2.5))
      solids.groundSky = top.like().fill((x, z, i) => (top.data[i] > near(x, z) ? 0.4 : solids.sky(x, near(x, z) + 0.9, z)))
      // share of rock within a few metres, where debris covers the ground
      const wide = 3
      const line = new Float32Array(nx * nz)
      for (let j = 0; j < nz; j++) {
        for (let i = 0; i < nx; i++) {
          let sum = 0
          for (let k = -wide; k <= wide; k++) sum += top.data[j * nx + clamp(i + k, 0, nx - 1)] > low + 1 ? 1 : 0
          line[j * nx + i] = sum / (wide * 2 + 1)
        }
      }
      solids.foot = top.like().fill((x, z, q) => {
        let sum = 0
        for (let k = -wide; k <= wide; k++) sum += line[clamp(q + k * nx, 0, line.length - 1)]
        return sat((sum / (wide * 2 + 1)) * 2.2)
      })
    }
  }
  return solids
}

// --- bodies ----------------------------------------------------------------------------------
/**
 * Collects rock in spatial chunks. shade(x, y, z, nx, nz) => [sun, sky], floor(x, z) is the
 * height of the desert, datum the level of the column in the world.
 */
export function createRock(ctx, { path, floor, datum, shade, noise }) {
  const { THREE } = ctx
  const { half } = path
  const geology = column()
  const chunks = new Map()
  const steps = []
  const pr = {}
  let triangles = 0

  /**
   * Turns a grid of n columns by m rows into triangles. seen(i, i2, j) selects the quads,
   * span columns share one chunk.
   */
  function sheet({ n, m, P, W, closed, seen, key, span = 56, lift = 2.2, ao = null }) {
    const cols = closed ? n : n - 1
    const N = new Float32Array(n * m * 3)
    for (let i = 0; i < cols; i++) {
      const i2 = (i + 1) % n
      for (let j = 0; j + 1 < m; j++) {
        if (!seen(i, i2, j)) continue
        const a = (i * m + j) * 3
        const b = (i2 * m + j) * 3
        const c = a + 3
        const d = b + 3
        const ux = P[d] - P[a]
        const uy = P[d + 1] - P[a + 1]
        const uz = P[d + 2] - P[a + 2]
        const vx = P[c] - P[b]
        const vy = P[c + 1] - P[b + 1]
        const vz = P[c + 2] - P[b + 2]
        const x = uy * vz - uz * vy
        const y = uz * vx - ux * vz
        const z = ux * vy - uy * vx
        for (const q of [a, b, c, d]) {
          N[q] += x
          N[q + 1] += y
          N[q + 2] += z
        }
      }
    }
    const vis = [1, 1]
    for (let from = 0; from < cols; from += span) {
      const to = Math.min(cols, from + span)
      const width = to - from + 1
      const map = new Int32Array(width * m).fill(-1)
      const index = []
      const coarse = []
      const use = []
      const id = (k, j) => {
        const q = k * m + j
        if (map[q] < 0) {
          map[q] = use.length
          use.push(((from + k) % n) * m + j)
        }
        return map[q]
      }
      for (let k = 0; k < width - 1; k++) {
        const i = from + k
        const i2 = (i + 1) % n
        for (let j = 0; j + 1 < m; j++) {
          if (!seen(i, i2, j)) continue
          const a = id(k, j)
          const b = id(k + 1, j)
          const c = id(k, j + 1)
          const d = id(k + 1, j + 1)
          index.push(a, b, d, a, d, c)
        }
      }
      if (!index.length) continue
      // the same vertices in double steps for the view from afar
      for (let k = 0; k < width - 1; k += 2) {
        const k2 = Math.min(k + 2, width - 1)
        for (let j = 0; j + 1 < m; j += 2) {
          const j2 = Math.min(j + 2, m - 1)
          let any = false
          for (let c = k; c < k2 && !any; c++) for (let r = j; r < j2 && !any; r++) any = seen((from + c) % n, (from + c + 1) % n, r)
          if (!any) continue
          const a = id(k, j)
          const b = id(k2, j)
          const c = id(k, j2)
          const d = id(k2, j2)
          coarse.push(a, b, d, a, d, c)
        }
      }
      const count = use.length
      const position = new Float32Array(count * 3)
      const normal = new Int16Array(count * 4)
      const weight = new Uint8Array(count * 4)
      const light = new Uint8Array(count * 4)
      let [sx, sz] = [0, 0]
      for (let v = 0; v < count; v++) {
        const q = use[v]
        const [x, y, z] = [P[q * 3], P[q * 3 + 1], P[q * 3 + 2]]
        const l = 1 / (Math.hypot(N[q * 3], N[q * 3 + 1], N[q * 3 + 2]) || 1)
        const nx = N[q * 3] * l
        const ny = N[q * 3 + 1] * l
        const nz = N[q * 3 + 2] * l
        position[v * 3] = x
        position[v * 3 + 1] = y
        position[v * 3 + 2] = z
        normal[v * 4] = nx * 32767
        normal[v * 4 + 1] = ny * 32767
        normal[v * 4 + 2] = nz * 32767
        for (let c = 0; c < 4; c++) weight[v * 4 + c] = sat(W[q * 4 + c]) * 255
        shade(x + nx * lift, y + Math.max(ny, 0) * lift * 0.5, z + nz * lift, vis)
        light[v * 4] = vis[0] * 255
        light[v * 4 + 1] = vis[1] * 255 * (ao ? ao[q] : 1)
        sx += x
        sz += z
      }
      const name = key || Math.floor(sx / count / 150) + ':' + Math.floor(sz / count / 150)
      if (!chunks.has(name)) chunks.set(name, [])
      chunks.get(name).push({ position, normal, weight, light, index, coarse, count })
      triangles += index.length / 3
    }
  }

  /**
   * Cliffs along a closed outline.
   * top(q, i), apron(q, i)  level of the rim and of the debris at the foot
   * bench(q, i)             width of the terraces on soft beds, 0 = sheer wall
   * swell, pillar           depth of buttresses and width of the great joints
   * hollows                 [{ i, w, h, d }] alcoves: column, half width, height, depth
   */
  function mass(ring, { top, apron, bench = () => 0.25, step = 1.3, seed = 1, swell = 3, pillar = 14, ledge = 1, lumps = 1.3, dome = 2.4, hollows = [], key = null, span, crown = null }) {
    const n = ring.length
    const arc = new Float32Array(n)
    for (let i = 1; i < n; i++) arc[i] = arc[i - 1] + Math.hypot(ring[i].x - ring[i - 1].x, ring[i].z - ring[i - 1].z)
    const rim = ring.map((q, i) => top(q, i))
    // distance along the outline to the next step of the rim
    const cut = new Float32Array(n).fill(1e3)
    for (let k = 0; k < n * 4; k++) {
      const i = k < n * 2 ? k % n : n - 1 - (k % n)
      const l = k < n * 2 ? (i + n - 1) % n : (i + 1) % n
      if (rim[i] !== rim[l]) cut[i] = cut[l] = 0
      else cut[i] = Math.min(cut[i], cut[l] + Math.hypot(ring[i].x - ring[l].x, ring[i].z - ring[l].z))
    }
    const deb = ring.map((q, i) => apron(q, i))
    const ground = ring.map(q => floor(q.x, q.z))
    const fold = ring.map(q => datum - dip(q.x, q.z))
    let low = Infinity
    for (let i = 0; i < n; i++) low = Math.min(low, ground[i] - fold[i])
    const rows = levels(Math.max(BASE + 1, low - 2.5), Math.max(...rim), step)
    const caps = 5
    const wall = rows.length
    const m = wall + caps
    const P = new Float32Array(n * m * 3)
    const O = new Float32Array(n * m)
    const W = new Float32Array(n * m * 4)
    const { out, run, bed, N } = geology
    const big = [0, 0]
    const small = [0, 0]
    for (let i = 0; i < n; i++) {
      const q = ring[i]
      const a = arc[i]
      let room = 1e3
      if (path.project(q.x, q.z, pr).distance < half + 60) room = pr.distance - half - 2.3
      // no terraces beside a step: its front stays broad instead of pointed
      const terrace = bench(q, i) * lerp(0.12, 1, smooth(4, 60, cut[i]))
      const zero = run[clamp(Math.floor((Math.min(deb[i], rim[i] - 4) - BASE) * 10), 0, N - 1)]
      const depth = ledge * (0.55 + 0.95 * noise(a / 61 + seed * 0.37, seed * 0.11))
      const broad = (noise(a / 190 + seed * 0.21, 0.37 + seed * 0.13) - 0.5) * 3.4 * swell + (noise(a / 71 + seed * 0.53, 0.77) - 0.5) * 1.5 * swell
      joint(a, pillar, seed, big)
      const column_ = (big[0] - 0.5) * swell * 0.9 - (1 - smooth(0, pillar * 0.12, big[1])) * swell * 0.62
      let last = -1
      let block = 0
      for (let j = 0; j < wall; j++) {
        const t = Math.min(rows[j], rim[i])
        const k = clamp(Math.floor((Math.min(rows[j], rim[i] - 0.06) - BASE) * 10), 0, N - 1)
        const b = bed[k]
        const hard = BEDS[b][1]
        if (b !== last) {
          const w = Math.max(BEDS[b][2] * (pillar / 14), step * 2.2)
          joint(a + b * 37.7, w, seed + b * 13, small)
          block = ((small[0] - 0.5) * Math.min(1.7, w * 0.24) - (1 - smooth(0, w * 0.13, small[1])) * 0.55) * (0.35 + 0.65 * hard)
          last = b
        }
        let o = out[k] * depth + (broad + column_ * (0.45 + 0.55 * hard)) * smooth(-4, 12, t - deb[i] + 6) + block * ledge + (noise(a / 23 + seed, t / 58) - 0.5) * lumps * 1.7 + (noise(a / 7.3, t / 19 + seed) - 0.5) * lumps * 0.8 - (run[k] - zero) * terrace
        for (const c of hollows) {
          const d = Math.min(Math.abs(i - c.i), n - Math.abs(i - c.i)) / c.w
          const h = (t - (ground[i] - fold[i])) / c.h
          if (d < 1 && h < 1) o -= c.d * Math.sqrt(1 - d * d) * smooth(1, 0.72, h + d * d * 0.35) * (0.55 + 0.45 * sat(h * 1.6))
        }
        let rubble = 0
        if (t < deb[i] + 0.6) {
          // debris leans against the wall at its angle of repose
          const gully = (0.5 - Math.abs(noise(a / (pillar * 1.7) + seed * 0.3, 0.35) - 0.5) * 3.2) * Math.min((deb[i] - t) * 0.5, pillar * 0.6)
          const s = (deb[i] - t) * 1.38 + 0.5 - gully + (noise(q.x / 17, q.z / 17 + t / 40) - 0.5) * 2.4 + (noise(q.x / 4.1, q.z / 4.1 + t / 9) - 0.5) * 0.9
          rubble = smooth(-1.1, 0.5, s - o)
          o = Math.max(o, s)
        }
        o = Math.min(o, room)
        const v = i * m + j
        O[v] = o
        P[v * 3] = q.x + q.nx * o
        P[v * 3 + 1] = t + fold[i]
        P[v * 3 + 2] = q.z + q.nz * o
        W[v * 4] = rubble
        W[v * 4 + 1] = (0.35 + 0.65 * hard) * smooth(0.36, 0.6, noise(a / 47 + seed * 0.7, 0.21 + b * 0.13)) * (1 - rubble)
        W[v * 4 + 3] = 0
      }
      // rounded edge and an uneven plateau up to the crest
      const e = (i * m + wall - 1) * 3
      const [ex, ey, ez] = [P[e], P[e + 1], P[e + 2]]
      const dx = q.mx - ex
      const dz = q.mz - ez
      const far = Math.hypot(dx, dz) || 1
      // the front of a step is broken, not cut
      const l = cut[i] ? 0 : 1
      const [tx, tz] = [ring[(i + 1) % n].x - ring[(i + n - 1) % n].x, ring[(i + 1) % n].z - ring[(i + n - 1) % n].z]
      const tl = l / (Math.hypot(tx, tz) || 1)
      for (let c = 0; c < caps; c++) {
        const d = c === caps - 1 ? 1 : Math.min([0.5, 2.6, 0.32 * far, 0.68 * far][c], far * [0.2, 0.4, 0.6, 0.8][c]) / far
        const v = i * m + wall + c
        const shift = tl ? (noise((ex + dx * d) / 13 + seed * 0.3, (ez + dz * d) / 13 + rim[i] * 0.05) - 0.5) * Math.min(13, d * far * 0.9) * (c === caps - 1 ? 0 : 1) : 0
        const x = ex + dx * d + tx * tl * shift
        const z = ez + dz * d + tz * tl * shift
        P[v * 3] = x
        P[v * 3 + 2] = z
        const swellTop = c ? dome * (d * (2 - d)) * (0.5 + noise(x / 83 + 0.3, z / 83)) + (noise(x / 29, z / 29) - 0.5) * Math.min(2.2, far * 0.1) : 0
        P[v * 3 + 1] = (crown && c === caps - 1 ? crown(q) : ey) + 0.22 + swellTop
        O[v] = O[i * m + wall - 1]
        W[v * 4 + 3] = c ? 0.75 : 0.2
        W[v * 4 + 1] = 0.2
      }
    }
    // hollows are darker, exposed edges lighter
    const ao = new Float32Array(n * m)
    for (let i = 0; i < n; i++) {
      const l = (i + n - 2) % n
      const r = (i + 2) % n
      for (let j = 0; j < m; j++) {
        const v = i * m + j
        const up = Math.min(wall - 1, j + 2)
        const up2 = Math.min(wall - 1, j + 5)
        const mean = (O[l * m + j] + O[r * m + j] + O[i * m + up] * 1.4 + O[i * m + up2] * 1.2 + O[i * m + Math.max(0, j - 2)] * 0.6) / 5.2
        const d = j < wall ? O[v] - mean : 0
        W[v * 4 + 2] = sat(0.62 + d * 0.32)
        ao[v] = sat(1.02 + Math.min(d, 0) * 0.3)
      }
    }
    const foot = ring.map((q, i) => ground[i] - fold[i] - 0.9)
    sheet({
      n,
      m,
      P,
      W,
      ao,
      closed: true,
      key,
      span,
      seen: (i, i2, j) => j >= wall - 1 || ((rows[j] < rim[i] - 1e-3 || rows[j] < rim[i2] - 1e-3) && (rows[j + 1] > foot[i] || rows[j + 1] > foot[i2]))
    })
    /** Position of the face in column i at a level of the geological column. */
    const edge = (i, t) => {
      let j = 0
      while (j < wall - 1 && rows[j] < t) j++
      const v = (i * m + j) * 3
      return rim[i] < t ? null : [P[v], P[v + 1], P[v + 2]]
    }
    return { edge, fold }
  }

  /**
   * Spire of thin beds: slender waist, resistant cap. lean shifts the top, cap > 1 makes a
   * balanced rock.
   */
  function spire(x, z, height, r, { seed = 1, cap = 1.12, neck = 0.75, lean = 0.05, sides = 14, step = 0.7 }) {
    const g = floor(x, z)
    const rows = Math.max(9, Math.round((height + 1) / step))
    const m = rows + 4
    const P = new Float32Array(sides * m * 3)
    const W = new Float32Array(sides * m * 4)
    const ao = new Float32Array(sides * m)
    const fold = dip(x, z)
    const la = hash3(seed, 5) * TAU
    const capAt = height - Math.min(height * 0.22, r * (cap > 1.4 ? 2 : 0.9))
    for (let i = 0; i < sides; i++) {
      const a = -(i / sides) * TAU
      const ca = Math.cos(a)
      const sa = Math.sin(a)
      for (let j = 0; j < m; j++) {
        const v = i * m + j
        const h = Math.min(height, (j / (rows - 1)) * (height + 1) - 1)
        const t = g + h + fold - datum
        // the same thin beds run through all spires of a group
        const thin = noise(0.13, t * 0.031) * 0.55 + noise(0.61, t * 0.083) * 0.45
        const u = sat(h / height)
        let k = lerp(1.45, neck, smooth(0, 0.8, u)) * (0.76 + 0.46 * smooth(0.32, 0.66, thin))
        if (h < 2) k *= 1 + (2 - h) * 0.24
        const w = smooth(capAt - 0.5, capAt + 0.35, h)
        k = lerp(k * (1 - (cap > 1.4 ? 0.34 : 0) * smooth(capAt - 3, capAt - 0.4, h)), cap * neck * (1.12 - 0.3 * smooth(capAt, height, h) ** 3), w)
        // plan is a rounded polygon that turns slowly, so no two sides look alike
        k *= 1 + (noise(ca * 0.19 + seed * 0.31, sa * 0.19 + h * 0.013) - 0.5) * 1.25 + (noise(ca * 0.46 + seed, sa * 0.46 + h * 0.05) - 0.5) * 0.5
        if (j >= rows) k *= [0.86, 0.6, 0.3, 0][j - rows]
        const off = lean * height * u * u
        P[v * 3] = x + ca * r * k + Math.cos(la) * off
        P[v * 3 + 1] = g + h + (j >= rows ? r * [0.07, 0.12, 0.13, 0.13][j - rows] : 0)
        P[v * 3 + 2] = z + sa * r * k + Math.sin(la) * off
        W[v * 4] = 1 - smooth(-0.2, 1.1, h)
        W[v * 4 + 1] = 0.35
        W[v * 4 + 2] = 0.4 + 0.5 * smooth(0.3, 0.68, thin)
        ao[v] = 0.72 + 0.28 * smooth(0.25, 0.6, thin) - 0.25 * (cap > 1.4 ? smooth(capAt - 3, capAt - 0.4, h) * (1 - w) : 0)
      }
    }
    sheet({ n: sides, m, P, W, ao, closed: true, seen: () => true, span: sides, lift: 1.4 })
  }

  /**
   * Natural arch across the course: a fin of rock with a window. f = frame { x, y, z, rx, rz,
   * fx, fz } at the road; w, h half width and height of the window, left and right the ends of
   * the fin, tall its height, depth its thickness.
   */
  function arch(f, { w, h, left, right, tall, depth, seed = 1 }) {
    const { out, N } = geology
    const n = 116
    const face = 14
    const over = 5
    const under = 6
    const m = face * 2 + over + under + 1
    const P = new Float32Array(n * m * 3)
    const W = new Float32Array(n * m * 4)
    const ao = new Float32Array(n * m)
    const fold = dip(f.x, f.z)
    const bed = y => out[clamp(Math.floor((f.y + y - datum + fold - BASE) * 10), 0, N - 1)]
    const top = x => tall * (1 - 0.3 * smooth(-w, right, x)) + (noise(x / 41 + seed, 0.3) - 0.5) * 7 - 6 * smooth(right - 9, right, x) - 5 * smooth(8 - left, -left, x)
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1)
      const a = lerp(Math.PI * 1.07, -Math.PI * 0.07, u)
      const ca = Math.cos(a)
      const sa = Math.sin(a)
      // the window leans a little and its edge is broken, both only away from the road
      const wide = 1 + (noise(u * 0.9 + seed * 0.37, 0.71) - 0.42) * 0.3 * Math.abs(sa) + (ca < 0 ? 0.06 : 0)
      const ix = Math.sign(ca) * Math.abs(ca) ** 0.72 * w * wide - Math.max(0, sa) * w * 0.12
      const iy = (sa > 0 ? sa ** 0.8 * h : sa * h) * (1 + (noise(u * 2.7 + seed, 0.17) - 0.4) * 0.22 * Math.max(0, sa))
      const dx = ix
      const dy = Math.max(iy - 1, 0.001)
      const k = Math.min((dx < 0 ? left : right) / Math.max(Math.abs(dx), 0.01), (top(ix) - 1) / dy)
      let ex = dx * k
      let ey = iy < 1 ? iy : Math.min(1 + dy * k, top(ex))
      if (ey < top(ex) - 0.5) ex += Math.sign(ex) * (bed(ey) * 1.1 - 4.5 * smooth(0, tall, ey) + (noise(ey / 21, seed) - 0.5) * 5)
      else ey += (noise(ex / 13, seed * 0.7) - 0.5) * 2.4
      const len = Math.hypot(ex - ix, ey - iy)
      for (let j = 0; j < m; j++) {
        const v = i * m + j
        // around the section: near face, crest, far face, soffit
        let rho
        let z
        if (j < face) [rho, z] = [j / (face - 1), -1]
        else if (j < face + over) [rho, z] = [1, -1 + (2 * (j - face + 1)) / (over + 1)]
        else if (j < face * 2 + over) [rho, z] = [1 - (j - face - over) / (face - 1), 1]
        else [rho, z] = [0, 1 - (2 * (j - face * 2 - over + 1)) / (under + 1)]
        let x = lerp(ix, ex, rho)
        let y = lerp(iy, ey, rho)
        const b = bed(y)
        const lump = (noise(x / 38 + seed + z * 0.21, y / 44) - 0.5) * 4.6 + (noise(x / 12 + z * 0.33, y / 17 + seed) - 0.5) * 1.8
        const edge = lerp(0.62, 1, smooth(0, 2.4, rho * len)) * lerp(1, 0.66, smooth(len - 2.6, len, rho * len))
        const thick = (depth * 0.5 * (1.12 - 0.34 * smooth(0, tall, y)) + b * 1.1 + lump) * edge
        const onFace = Math.abs(z) === 1
        if (!onFace) {
          const q = 1 - z * z
          if (rho) y += q * 0.9 + (noise(x / 9, z * 0.4 + seed) - 0.5) * 1.4 * q
          else {
            y += Math.max(0, sa) * q * (0.7 + (noise(x / 8 + z, seed) - 0.5) * 1.6)
            x += Math.sign(ix) * (1 - Math.max(0, sa)) * (q * 0.7 + b * 0.5)
          }
        }
        const lz = z * thick + (noise(x / 97 + seed, 0.57) - 0.5) * depth * 0.5
        P[v * 3] = f.x + f.rx * x + f.fx * lz
        P[v * 3 + 1] = f.y + y
        P[v * 3 + 2] = f.z + f.rz * x + f.fz * lz
        W[v * 4] = 1 - smooth(0.2, 1.8, y + (noise(x / 9, z) - 0.5) * 2)
        W[v * 4 + 1] = onFace ? smooth(0.4, 0.6, noise(x / 60 + 0.3, seed + z * 0.2)) : 0.3
        W[v * 4 + 2] = sat(0.62 + (b + lump * 0.25) * 0.28)
        W[v * 4 + 3] = rho === 1 && !onFace && y > top(x) - 4 ? 0.6 : 0
        ao[v] = sat(0.94 + b * 0.16) * (rho === 0 ? 0.62 : lerp(0.8, 1, smooth(0, 3, rho * len)))
      }
    }
    // the last row repeats the first one and closes the section
    for (let i = 0; i < n; i++) {
      const v = i * m + m - 1
      for (let c = 0; c < 3; c++) P[v * 3 + c] = P[i * m * 3 + c]
      for (let c = 0; c < 4; c++) W[v * 4 + c] = W[i * m * 4 + c]
      ao[v] = ao[i * m]
    }
    sheet({ n, m, P, W, ao, closed: false, seen: () => true, span: n, lift: 1.2 })
  }

  return {
    mass,
    spire,
    arch,
    get triangles() {
      return triangles
    },
    /** Rock far from the camera is drawn with a quarter of its triangles. */
    update(camera) {
      const c = camera.position
      for (const { geometry, fine, coarse } of steps) {
        const { center, radius } = geometry.boundingSphere
        const far = Math.hypot(center.x - c.x, center.y - c.y, center.z - c.z) - radius > 190
        geometry.setDrawRange(far ? fine : 0, far ? coarse : fine)
      }
    },
    /** Uploads everything; casters receive the chunks for the shadow pass. */
    finish(material, shadows) {
      const meshes = []
      for (const [key, parts] of chunks) {
        const nv = parts.reduce((s, p) => s + p.count, 0)
        const ni = parts.reduce((s, p) => s + p.index.length, 0)
        const nc = parts.reduce((s, p) => s + p.coarse.length, 0)
        const position = new Float32Array(nv * 3)
        const normal = new Int16Array(nv * 4)
        const weight = new Uint8Array(nv * 4)
        const light = new Uint8Array(nv * 4)
        const index = nv < 65536 ? new Uint16Array(ni + nc) : new Uint32Array(ni + nc)
        let r = ni
        let v = 0
        let q = 0
        for (const p of parts) {
          position.set(p.position, v * 3)
          normal.set(p.normal, v * 4)
          weight.set(p.weight, v * 4)
          light.set(p.light, v * 4)
          for (let i = 0; i < p.index.length; i++) index[q + i] = p.index[i] + v
          for (let i = 0; i < p.coarse.length; i++) index[r + i] = p.coarse[i] + v
          r += p.coarse.length
          v += p.count
          q += p.index.length
        }
        const g = ctx.own(new THREE.BufferGeometry())
        g.setAttribute('position', new THREE.BufferAttribute(position, 3))
        g.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true))
        g.setAttribute('aW', new THREE.BufferAttribute(weight, 4, true))
        g.setAttribute('aVis', new THREE.BufferAttribute(light, 4, true))
        g.setIndex(new THREE.BufferAttribute(index, 1))
        g.computeBoundingSphere()
        g.setDrawRange(0, ni)
        steps.push({ geometry: g, fine: ni, coarse: nc })
        const mesh = new THREE.Mesh(g, material)
        mesh.name = 'sandstone'
        mesh.matrixAutoUpdate = false
        mesh.renderOrder = 14
        ctx.root.add(mesh)
        meshes.push(mesh)
        if (shadows && !String(key).startsWith('far')) {
          const c = new THREE.Mesh(g, shadows.material)
          c.matrixAutoUpdate = false
          c.layers.set(1)
          shadows.casters.add(c)
        }
      }
      chunks.clear()
      return meshes
    }
  }
}

/** Broken block of about one metre: a box cut by random planes, stands in the sand at y = 0. */
export function fragment(seed) {
  const rand = makeRng('fragment' + seed)
  const [a, b, c] = [0.55 + rand() * 0.35, 0.34 + rand() * 0.26, 0.5 + rand() * 0.3]
  let faces = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]].map(f => f.map(i => [i & 4 ? a : -a, i & 2 ? b : -b, i & 1 ? c : -c]))
  for (let k = 0; k < 9; k++) {
    const t = rand() * TAU
    const y = (rand() - 0.35) * 1.1
    const l = Math.hypot(1, y)
    const n = [Math.cos(t) / l, y / l, Math.sin(t) / l]
    const d = (a * Math.abs(n[0]) + b * Math.abs(n[1]) + c * Math.abs(n[2])) * (0.66 + rand() * 0.2)
    const side = p => p[0] * n[0] + p[1] * n[1] + p[2] * n[2] - d
    const rim = []
    faces = faces
      .map(f => {
        const out = []
        f.forEach((p, i) => {
          const q = f[(i + 1) % f.length]
          const [u, v] = [side(p), side(q)]
          if (u <= 0) out.push(p)
          if (u * v < 0) {
            const e = p.map((w, j) => w + ((q[j] - w) * u) / (u - v))
            out.push(e)
            rim.push(e)
          }
        })
        return out
      })
      .filter(f => f.length > 2)
    if (rim.length > 2) {
      // the cut itself, corners sorted around its centre
      const m = [0, 1, 2].map(j => rim.reduce((s, p) => s + p[j], 0) / rim.length)
      const u = [-n[2], 0, n[0]]
      const ul = Math.hypot(...u) || 1
      const v = [(n[1] * u[2] - n[2] * u[1]) / ul, (n[2] * u[0] - n[0] * u[2]) / ul, (n[0] * u[1] - n[1] * u[0]) / ul]
      const angle = p => Math.atan2((p[0] - m[0]) * v[0] + (p[1] - m[1]) * v[1] + (p[2] - m[2]) * v[2], ((p[0] - m[0]) * u[0] + (p[2] - m[2]) * u[2]) / ul)
      const sorted = rim.sort((p, q) => angle(p) - angle(q))
      faces.push(sorted.filter((p, i) => Math.hypot(...p.map((w, j) => w - sorted[(i + 1) % sorted.length][j])) > 1e-4))
    }
  }
  const g = new Geo(120, 420)
  for (const f of faces) {
    if (f.length < 3) continue
    const e = (i, j) => [0, 1, 2].map(k => f[i][k] - f[j][k])
    const [u, v] = [e(1, 0), e(2, 0)]
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    const out = Math.sign(n[0] * f[0][0] + n[1] * f[0][1] + n[2] * f[0][2]) || 1
    const l = Math.hypot(...n) || 1
    n = n.map(w => (w * out) / l)
    // slightly rounded normals soften the edges
    const id = f.map(p => {
      const r = p.map((w, k) => n[k] + (w / Math.hypot(...p)) * 0.3)
      const h = Math.hypot(...r)
      return g.v(p[0], p[1] + b * 0.55, p[2], r[0] / h, r[1] / h, r[2] / h, 0, 0)
    })
    for (let i = 1; i + 1 < id.length; i++) out > 0 ? g.tri(id[0], id[i], id[i + 1]) : g.tri(id[0], id[i + 1], id[i])
  }
  return g
}

// --- textures --------------------------------------------------------------------------------
const srgb = v => byte(Math.pow(sat(v), 1 / 2.2))

/** Colours of the column: one texel is 9 cm high, alpha holds the hardness. */
const strataTexture = () =>
  cached('canyon:strata', () => {
    const W = 64
    const H = 2048
    const { bed, tops } = column()
    const fine = tiled(normalize(tileFbm(256, 8, 5, 0.62, 71)), 256)
    const slow = tiled(normalize(tileFbm(256, 4, 4, 0.5, 29)), 256)
    const data = new Uint8Array(W * H * 4)
    const cream = [0.63, 0.45, 0.31]
    const wine = [0.24, 0.115, 0.1]
    for (let y = 0; y < H; y++) {
      const v = y / H
      const t = v * SPAN
      const b = bed[Math.min(bed.length - 1, Math.floor(t * 10))]
      const [, hard, , c] = BEDS[b]
      const up = tops[b] - BASE - t
      const soft = 1 - hard
      const gap = hard < 0.5 ? 1 - 0.42 * Math.exp(-up / 0.3) : 1 - 0.2 * Math.exp((up - BEDS[b][0]) / 0.2)
      for (let x = 0; x < W; x++) {
        const u = x / W
        // thin even layers in soft beds, long crossing sweeps in the massive ones
        const l = hard > 0.5 ? fine(u, v * 10 + u) * 0.6 + fine(u * 2, v * 29) * 0.4 : fine(u, v * 23) * 0.65 + fine(u * 2 + 0.4, v * 61) * 0.35
        const s = slow(u, v * 13)
        const tone = (1 + (l - 0.5) * (0.62 + soft * 0.75)) * (0.9 + 0.2 * s) * gap
        const pale = smooth(0.6, 0.78, l) * (0.18 + soft * 0.3)
        const dark = smooth(0.4, 0.24, l) * (0.12 + soft * 0.3)
        const o = (y * W + x) * 4
        for (let q = 0; q < 3; q++) data[o + q] = srgb(lerp(lerp(c[q], cream[q], pale), wine[q], dark) * tone)
        data[o + 3] = byte(hard)
      }
    }
    return { W, H, data }
  })

/** Broken sandstone face: rg normal, b brightness, a height. One repetition is wider than high. */
const faceTexture = () =>
  cached('canyon:face', () => {
    const S = 512
    const base = normalize(tileFbm(S, 4, 7, 0.55, 5))
    const warp = normalize(tileFbm(S, 4, 4, 0.5, 9))
    const at = tiled(base, S)
    const h = new Float32Array(S * S)
    const tone = new Float32Array(S * S)
    eachWorley(S, 3, 7, 11, (i, f1, f2, id) => {
      h[i] = id * 0.42 + 0.5 * smooth(0, 0.08, f2 - f1)
      tone[i] = id
    }, warp, base, 0.09)
    eachWorley(S, 8, 21, 23, (i, f1, f2, id) => {
      h[i] += id * 0.24 + 0.2 * smooth(0, 0.12, f2 - f1)
      tone[i] = tone[i] * 0.55 + id * 0.45
    }, warp, base, 0.05)
    const out = new Uint8Array(S * S * 4)
    for (let y = 0, i = 0; y < S; y++) {
      for (let x = 0; x < S; x++, i++) {
        const u = x / S
        const v = y / S
        const lam = at(u, v * 9)
        const lam2 = at(u * 2 + 0.3, v * 26)
        h[i] += (lam - 0.5) * 0.95 + (lam2 - 0.5) * 0.4 + (at(u * 6, v * 6) - 0.5) * 0.3
        tone[i] = 0.5 + (tone[i] - 0.5) * 0.45 + (lam - 0.5) * 0.7 + (at(u * 5 + 0.2, v * 5) - 0.5) * 0.5
      }
    }
    normalize(h)
    const [nx, ny] = normals(h, S, 7)
    for (let i = 0; i < S * S; i++) {
      out[i * 4] = byte(nx[i] * 0.5 + 0.5)
      out[i * 4 + 1] = byte(ny[i] * 0.5 + 0.5)
      out[i * 4 + 2] = byte(tone[i] * (0.62 + 0.55 * smooth(0.1, 0.6, h[i])))
      out[i * 4 + 3] = byte(h[i])
    }
    return { S, data: out }
  })

/** Dried mud: curled plates with deep cracks. Same packing as the terrain layers. */
const clayLayer = () =>
  cached('canyon:clay', () => {
    const n = L * L
    const warp = normalize(tileFbm(L, 4, 4, 0.5, 3))
    const warp2 = normalize(tileFbm(L, 4, 4, 0.5, 8))
    const fine = normalize(tileFbm(L, 32, 4, 0.6, 12))
    const h = new Float32Array(n)
    const id_ = new Float32Array(n)
    eachWorley(L, 7, 7, 31, (i, f1, f2, id) => {
      const d = f2 - f1
      h[i] = 0.62 * smooth(0.015, 0.1, d) + 0.16 * Math.exp(-((d - 0.14) ** 2) * 130)
      id_[i] = id
    }, warp, warp2, 0.05)
    eachWorley(L, 19, 19, 37, (i, f1, f2) => (h[i] -= 0.17 * smooth(0.09, 0.01, f2 - f1)))
    for (let i = 0; i < n; i++) h[i] += (fine[i] - 0.5) * 0.1
    normalize(h)
    const [nx, ny] = normals(h, L, 3.2)
    const albedo = new Uint8Array(n * 4)
    const detail = new Uint8Array(n * 4)
    for (let i = 0; i < n; i++) {
      const k = (0.32 + 0.72 * smooth(0.08, 0.6, h[i])) * (0.86 + id_[i] * 0.2) * (0.86 + fine[i] * 0.28)
      albedo.set([srgb(0.56 * k), srgb(0.36 * k), srgb(0.235 * k), byte(h[i])], i * 4)
      detail.set([byte(nx[i] * 0.5 + 0.5), byte(ny[i] * 0.5 + 0.5), byte(0.92), byte(0.35 + 0.65 * smooth(0, 0.5, h[i]))], i * 4)
    }
    return { albedo, detail }
  })

export const SAND = [0xa06a4f, 0xb87f63, 0xcc9779, 0xdcb093]
const groundLayers = () =>
  cached('canyon:ground', () => {
    const list = [terrainLayer('sand', 6, SAND), terrainLayer('gravel', 4, [0x5e463c, 0x866455, 0xa98370, 0xc7a48e]), clayLayer(), terrainLayer('gravel', 9, [0x8a5540, 0xa96f54, 0xc28c6e, 0xd8a98c])]
    const albedo = new Uint8Array(L * L * 4 * 4)
    const detail = new Uint8Array(L * L * 4 * 4)
    const mean = list.map((t, i) => {
      albedo.set(t.albedo, i * L * L * 4)
      detail.set(t.detail, i * L * L * 4)
      const sum = [0, 0, 0]
      for (let k = 0; k < t.albedo.length; k += 64) for (let c = 0; c < 3; c++) sum[c] += (t.albedo[k + c] / 255) ** 2.2
      return sum.map(v => v / (t.albedo.length / 64))
    })
    return { albedo, detail, mean }
  })

// --- materials -------------------------------------------------------------------------------
/** Direction in which wind, ripples and sand sheets travel. */
export const WIND = [0.83, 0.56]

/** Sheets of sand blowing over open ground: 0..1. Shared with the road. */
export const SHEETS = /* glsl */ `
float sandSheets(vec2 p) {
  vec2 q = vec2(dot(p, vec2(${WIND[0]}, ${WIND[1]})), dot(p, vec2(${-WIND[1]}, ${WIND[0]})));
  float a = texture2D(uAxNoise, vec2(q.x * 0.0105 - uAxTime * 0.062, q.y * 0.061)).r;
  float b = texture2D(uAxNoise, vec2(q.x * 0.034 - uAxTime * 0.23, q.y * 0.19 + 0.4)).g;
  float c = texture2D(uAxNoise, p * 0.0037 + vec2(uAxTime * -0.004, 0.2)).r;
  return smoothstep(0.52, 0.8, a * 0.62 + b * 0.48) * smoothstep(0.42, 0.62, c) * (1.0 - uAxWet.x);
}
`

/** A few fixed lamps for materials without the light strip: irradiance at a point. */
export const SPOTS = /* glsl */ `
#ifdef SPOTS
uniform vec4 uSpot[SPOTS]; // position, power
uniform vec3 uSpotCol[SPOTS];
vec3 spotLight(vec3 w, vec3 n) {
  vec3 c = vec3(0.0);
  for (int i = 0; i < SPOTS; i++) {
    vec3 l = uSpot[i].xyz - w;
    float d = dot(l, l);
    c += uSpotCol[i] * uSpot[i].w * (0.2 + 0.8 * max(dot(n, l) * inversesqrt(d), 0.0)) / (d + 5.0) * smoothstep(1800.0, 200.0, d);
  }
  return c;
}
#endif
`
/** lamps: [{ x, y, z, power, color }]; empty lists switch the feature off. */
export const spotSetup = (THREE, lamps) =>
  lamps.length
    ? { defines: { SPOTS: lamps.length }, uniforms: { uSpot: { value: lamps.map(l => new THREE.Vector4(l.x, l.y, l.z, l.power)) }, uSpotCol: { value: lamps.map(l => new THREE.Vector3(...l.color)) } } }
    : { defines: {}, uniforms: {} }

export function createStone(ctx, { datum, lamps = [] }) {
  const { THREE } = ctx
  const strata = strataTexture()
  const face = faceTexture()
  const layers = groundLayers()
  const aniso = Math.min(8, ctx.quality.tier.aniso)
  const uniforms = {
    uStrata: { value: ctx.texture(strata.data, strata.W, strata.H, { srgb: true, aniso: 4 }) },
    uFace: { value: ctx.texture(face.data, face.S, face.S, { aniso: Math.min(4, aniso) }) },
    uLayA: { value: ctx.texture(layers.albedo, L, L, { depth: 4, srgb: true, aniso }) },
    uLayN: { value: ctx.texture(layers.detail, L, L, { depth: 4, aniso: Math.min(4, aniso) }) },
    uGeo: { value: new THREE.Vector4(datum, 1 / SPAN, BASE, 0) },
    uMean: { value: layers.mean.map(m => new THREE.Vector3(...m)) }
  }
  const spots = spotSetup(THREE, lamps)
  const FINE = ctx.quality.tier.shadowTaps > 1 ? { FINE: 1 } : {}
  const vertex = /* glsl */ `
attribute vec4 aW;
attribute vec4 aVis;
varying vec4 vW, vVis;
varying vec3 vN;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vAxW = w.xyz;
  vW = aW;
  vVis = aVis;
  vN = normal;
  gl_Position = projectionMatrix * viewMatrix * w;
  axFar();
}`
  const head = /* glsl */ `
varying vec4 vW, vVis;
varying vec3 vN;
uniform sampler2DArray uLayA, uLayN;
uniform vec3 uMean[4];
// red walls and sand throw warm light into every shaded corner
vec3 bounce(vec3 w, vec3 n, float open) {
  return uAxSunCol * max(uAxSun.y + 0.12, 0.0) * vec3(0.55, 0.285, 0.165) * (0.12 + 0.38 * (1.0 - open)) * (0.75 - 0.35 * n.y);
}
`
  const rock = ctx.own(
    shaderMaterial(ctx, {
      surface: true,
      shadow: true,
      head: true,
      uniforms,
      defines: FINE,
      vertex,
      fragment: /* glsl */ `
${head}
uniform sampler2D uStrata, uFace;
uniform vec4 uGeo;
${DIP}
void main() {
  // aW: rubble, desert varnish, exposure, sand
  vec3 N = normalize(vN);
  vec3 w = vAxW;
  float dist = length(w - cameraPosition);
  float t = w.y - uGeo.x + dip(w.xz);
  float ax = smoothstep(0.35, 0.65, abs(N.x) / (abs(N.x) + abs(N.z) + 1e-4));
  vec4 m = texture2D(uAxNoise, vec2(w.x + w.z, w.z - w.x) * 0.0037 + t * 0.0009);
  // three scales of broken faces, the finest one gives way to the coarsest with distance
  float far = step(165.0, dist);
  float w1 = mix(1.0 - smoothstep(55.0, 160.0, dist), smoothstep(170.0, 330.0, dist), far);
  float s1 = mix(0.139, 0.0091, far);
  vec2 bend = vec2(m.r - 0.5, (m.g - 0.5) * 0.3) * 9.0;
  vec2 pz = vec2(w.x, t) + bend;
  vec2 px = vec2(w.z, t) + bend;
  vec4 d1 = mix(texture2D(uFace, pz * s1), texture2D(uFace, px * s1 + 0.31), ax);
  vec4 d2 = mix(texture2D(uFace, pz * 0.0337 + 0.47), texture2D(uFace, px * 0.0337 + 0.13), ax);
  d1 = mix(vec4(0.5, 0.5, 0.5, 0.5), d1, w1);
  float ragged = (d2.a - 0.5) * 1.5 + (d1.a - 0.5) * 0.4 + (m.g - 0.5) * 1.3;
  vec4 st = texture2D(uStrata, vec2((w.x * 0.8 + w.z * 0.6) * 0.012, (t + ragged - uGeo.z) * uGeo.y));
  vec3 alb = st.rgb * (0.46 + 1.08 * d1.b) * (0.5 + 1.0 * d2.b) * (0.8 + 0.4 * m.r);
  float open = vW.z;
  alb *= 0.74 + 0.42 * open;
  float steep = smoothstep(0.75, 0.35, N.y);
  // freshly broken faces have not darkened yet
  float cell = mix(texture2D(uAxNoise, pz * 0.0051 + 0.2).b, texture2D(uAxNoise, px * 0.0051 + 0.7).b, ax);
  alb = mix(alb, st.rgb * vec3(1.16, 1.1, 1.02) * (0.6 + 0.75 * d1.b), smoothstep(0.7, 0.74, cell + (d2.a - 0.5) * 0.12) * 0.55 * steep);
  // desert varnish runs down from the ledges in dark curtains
  float s = mix(texture2D(uAxNoise, vec2(w.x * 0.071, t * 0.0062)).r, texture2D(uAxNoise, vec2(w.z * 0.071 + 0.37, t * 0.0062)).r, ax);
  float s2 = mix(texture2D(uAxNoise, vec2(w.x * 0.27, t * 0.017 + 0.3)).g, texture2D(uAxNoise, vec2(w.z * 0.27 + 0.61, t * 0.017 + 0.3)).g, ax);
  float v = smoothstep(0.47, 0.72, s * 0.72 + s2 * 0.4 + (vW.y - 0.5) * 0.22 - (1.0 - st.a) * 0.12) * steep * smoothstep(0.0, 0.35, vW.y);
  alb = mix(alb, alb * vec3(0.3, 0.27, 0.31) + vec3(0.012, 0.009, 0.009), v * 0.82);
  // sand settles on every level ledge
  float sand = max(smoothstep(0.6, 0.86, N.y + (d1.a - 0.5) * 0.3) * 0.85, vW.w * smoothstep(0.45, 0.8, N.y));
  alb = mix(alb, uMean[0] * (0.72 + 0.56 * d1.b), sand * 0.8);
  vec3 T = mix(vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), ax);
  vec2 q = (d1.rg - 0.5) * 1.7 * w1 + (d2.rg - 0.5) * 1.9;
  vec3 off = (T * q.x + vec3(0.0, q.y, 0.0)) * (1.0 - 0.7 * sand);
  float ao = (0.62 + 0.38 * smoothstep(0.05, 0.5, d1.a)) * (0.7 + 0.3 * smoothstep(0.1, 0.5, d2.a));
  float rough = 0.94 - v * 0.24;
  vec2 dx = dFdx(w.xz) * 0.21, dy = dFdy(w.xz) * 0.21;
  float rub = smoothstep(0.2, 0.8, vW.x + (d2.a - 0.5) * 0.7) * smoothstep(0.35, 0.6, N.y);
  if (rub > 0.01) {
    vec4 a = textureGrad(uLayA, vec3(w.xz * 0.21, 3.0), dx, dy);
    vec4 b = textureGrad(uLayN, vec3(w.xz * 0.21, 3.0), dx, dy);
    vec4 a2 = textureGrad(uLayA, vec3(w.zx * 0.057 + 0.3, 3.0), dx.yx * 0.27, dy.yx * 0.27);
    alb = mix(alb, mix(a.rgb, alb, 0.3) * (0.55 + 0.9 * a2.a) * (0.62 + 0.4 * m.r + 0.36 * s), rub);
    off = mix(off, vec3(b.r - 0.5, 0.0, b.g - 0.5) * 2.2, rub);
    ao = mix(ao, b.a * (0.6 + 0.4 * a2.a), rub);
  }
  vec3 n = normalize(N + off);
  float wet = uAxWet.x;
  alb *= 1.0 - wet * 0.5;
  rough = mix(rough, rough * 0.5, wet);
  float sky = vVis.y * ao;
  vec3 c = axShade(w, n, alb, clamp(rough, 0.25, 1.0), mix(0.028, 0.05, wet), vec2(vVis.x, sky), bounce(w, n, vVis.y) * ao);
  gl_FragColor = vec4(axTone(axFog(c, w)), 1.0);
  #include <colorspace_fragment>
}`
    })
  )
  const ground = ctx.own(
    shaderMaterial(ctx, {
      surface: true,
      shadow: true,
      head: true,
      uniforms: { ...uniforms, ...spots.uniforms },
      defines: { ...FINE, ...spots.defines },
      vertex,
      fragment: /* glsl */ `
${head}
${SHEETS}
${SPOTS}
void main() {
  // aW: gravel, clay, rubble, distance from the road edge / 12.75 m
  vec3 N = normalize(vN);
  vec3 w = vAxW;
  float dist = length(w - cameraPosition);
  vec4 macro = texture2D(uAxNoise, w.xz * 0.0021);
  vec4 meso = texture2D(uAxNoise, w.xz * 0.0163 + 0.3);
  vec4 small = texture2D(uAxNoise, w.zx * 0.083 + 0.19);
  float e = vW.w * 12.75;
  vec4 g = vW;
  g.x = smoothstep(0.24, 0.74, g.x + (meso.g - 0.5) * 0.9 + (small.r - 0.5) * 0.35);
  g.x = max(g.x, 1.0 - smoothstep(0.5, 1.7, e + (meso.r - 0.5) * 1.8 + (small.g - 0.5) * 0.8));
  g.y = smoothstep(0.34, 0.66, g.y + (meso.r - 0.5) * 0.5 + (small.g - 0.5) * 0.25);
  g.z = smoothstep(0.25, 0.7, g.z + (meso.b - 0.5) * 0.5);
  float very = smoothstep(120.0, 380.0, dist);
  float far = smoothstep(24.0, 85.0, dist);
  vec3 alb = vec3(0.0), off = vec3(0.0);
  float rough = 0.0, ao = 0.0, sum = 0.0;
  vec2 dx = dFdx(w.xz), dy = dFdy(w.xz);
  float turn = 0.0;
  #ifdef FINE
    turn = smoothstep(0.44, 0.56, texture2D(uAxNoise, w.xz * 0.031 + 0.57).r);
  #endif
  if (very < 1.0) {
    vec4 k = vec4((1.0 - g.x) * (1.0 - g.y), g.x, g.y * (1.0 - g.x), 0.0) * (1.0 - g.z);
    k.w = g.z;
    float z = mix(1.0, 0.27, step(0.5, far));
    float soft = 1.0 - 0.6 * far;
    const mat2 R = mat2(0.52, 0.61, -0.61, 0.52);
    for (int i = 0; i < 4; i++) {
      float W = i == 0 ? k.x : i == 1 ? k.y : i == 2 ? k.z : k.w;
      if (W < 0.02) continue;
      float S = (i == 0 ? 0.31 : i == 1 ? 0.37 : i == 2 ? 0.235 : 0.21) * z;
      vec4 a = textureGrad(uLayA, vec3(w.xz * S, float(i)), dx * S, dy * S);
      vec4 b = textureGrad(uLayN, vec3(w.xz * S, float(i)), dx * S, dy * S);
      if (turn > 0.01 && i > 0) {
        // patches with a turned copy break up the repetition; ripples keep their direction
        vec4 b2 = textureGrad(uLayN, vec3(R * w.xz * S + 0.37, float(i)), R * dx * S, R * dy * S);
        b2.rg = (b2.rg - 0.5) * R * 1.25 + 0.5;
        a = mix(a, textureGrad(uLayA, vec3(R * w.xz * S + 0.37, float(i)), R * dx * S, R * dy * S), turn);
        b = mix(b, b2, turn);
      }
      float q = W * (0.25 + a.a);
      q *= q;
      alb += a.rgb * q;
      off += vec3(b.r - 0.5, 0.0, b.g - 0.5) * q * soft;
      rough += b.b * q;
      ao += mix(b.a, 0.92, 0.8 * far) * q;
      sum += q;
    }
    sum = max(sum, 1e-4);
    alb /= sum; off /= sum; rough /= sum; ao /= sum;
  }
  if (very > 0.0) {
    vec3 m = mix(mix(uMean[0], uMean[2], g.y), uMean[1], g.x);
    m = mix(m, uMean[3], g.z);
    vec4 b1 = texture2D(uAxNoise, w.xz * 0.0072 + 0.61);
    alb = mix(alb, m, very);
    off = mix(off, vec3(b1.g - 0.5, 0.0, b1.b - 0.5) * 0.3, very);
    rough = mix(rough, 0.95, very);
    ao = mix(ao, 0.94, very);
  }
  // redder and paler stretches, darker desert pavement
  alb *= mix(vec3(0.94, 0.8, 0.72), vec3(1.1, 1.08, 1.06), smoothstep(0.3, 0.7, macro.r)) * (0.8 + meso.r * 0.4) * (0.88 + 0.24 * small.r);
  // tracks of cars that left the road
  if (e > 1.4 && e < 11.5 && dist < 130.0) {
    float lane = e - 5.4 - (texture2D(uAxNoise, w.xz * 0.0061 + 0.4).r - 0.5) * 13.0;
    float tr = 1.0 - smoothstep(0.1, 0.26, abs(abs(lane) - 0.8));
    tr *= smoothstep(0.5, 0.6, texture2D(uAxNoise, w.xz * 0.0049 + 0.13).g) * smoothstep(1.6, 2.6, e) * (1.0 - g.x * 0.6);
    alb *= 1.0 - 0.3 * tr;
    ao *= 1.0 - 0.25 * tr;
  }
  float sheet = sandSheets(w.xz) * smoothstep(3.0, 14.0, dist) * (1.0 - 0.6 * very);
  alb = mix(alb, uMean[0] * 1.32, sheet * 0.5);
  vec3 n = normalize(N + off * 2.0 * (1.0 - 0.6 * sheet));
  float wet = uAxWet.x;
  alb *= 1.0 - wet * 0.46;
  rough = mix(rough, rough * 0.58, wet);
  vec3 extra = bounce(w, n, vVis.y) * 0.7;
  #ifdef SPOTS
    extra += spotLight(w, n);
  #endif
  vec3 c = axShade(w, n, alb, clamp(rough, 0.2, 1.0), mix(0.026, 0.05, wet), vec2(vVis.x, vVis.y * ao), extra);
  gl_FragColor = vec4(axTone(axFog(c, w)), 1.0);
  #include <colorspace_fragment>
}`
    })
  )
  return { rock, ground, uniforms, mean: layers.mean }
}
