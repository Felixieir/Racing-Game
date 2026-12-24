// Landscape around an arbitrary course. The theme supplies relief(x, z, f) and paint(...);
// this module keeps the drivable corridor exact, adds retaining walls and tunnels to the
// height function, bakes light visibility and builds the adaptive terrain mesh.
import { clamp, lerp, sat, smooth } from '../core/math.js'
import { tiled } from '../core/texgen.js'

/** Regular grid with bilinear lookups, clamped at the border. */
export class Field {
  constructor(x0, z0, step, nx, nz) {
    this.x0 = x0
    this.z0 = z0
    this.step = step
    this.nx = nx
    this.nz = nz
    this.data = new Float32Array(nx * nz)
  }
  fill(fn) {
    for (let j = 0, i = 0; j < this.nz; j++) for (let k = 0; k < this.nx; k++, i++) this.data[i] = fn(this.x0 + k * this.step, this.z0 + j * this.step, i)
    return this
  }
  like() {
    return new Field(this.x0, this.z0, this.step, this.nx, this.nz)
  }
  at(x, z) {
    const u = clamp((x - this.x0) / this.step, 0, this.nx - 1.001)
    const v = clamp((z - this.z0) / this.step, 0, this.nz - 1.001)
    const i = u | 0
    const j = v | 0
    const a = u - i
    const b = v - j
    const d = this.data
    const o = j * this.nx + i
    return (d[o] * (1 - a) + d[o + 1] * a) * (1 - b) + (d[o + this.nx] * (1 - a) + d[o + this.nx + 1] * a) * b
  }
  inside(x, z) {
    return x >= this.x0 && z >= this.z0 && x <= this.x0 + (this.nx - 1) * this.step && z <= this.z0 + (this.nz - 1) * this.step
  }
}
/** Edge length of the finest terrain leaves in metres. */
const FINEST = 48
const cover = (x0, z0, x1, z1, step) => new Field(x0, z0, step, Math.ceil((x1 - x0) / step) + 2, Math.ceil((z1 - z0) / step) + 2)

/**
 * options:
 *   relief(x, z, f)   natural height; f = { d, y, inside, s, side } (distance to the centre
 *                     line, smoothed road height, -1 outside .. 1 inside of the loop)
 *   verge, blend      level strip beyond the road edge and width of the transition
 *   walls             { max, from, where } highest retaining wall and relief that needs one, or
 *                     null; where(s, side) optionally limits walls to parts of the course
 *   tunnels           [{ start, end }] course sections covered by the landscape
 *   bridges           [{ start, end }] sections where the ground below the road stays natural
 *   floor             lowest visible level (the sea) for light, silhouettes and placement
 *   margin            size of the finely sampled surroundings
 *   tuck(s, side)     distance from the road edge up to which the terrain mesh stays hidden below
 *                     ground meshes of the world (default 4.6, made for createVerge)
 */
export function createLand(ctx, path, options) {
  const o = { verge: 2.6, blend: 34, margin: 460, walls: null, tunnels: [], extent: 3072, ...options }
  const { half, box } = path
  const sideIn = path.inner || 1

  // --- guide: distance, smoothed road height and side for the wider surroundings --------
  const gx0 = box.x0 - o.margin
  const gz0 = box.z0 - o.margin
  const guideD = cover(gx0, gz0, box.x1 + o.margin, box.z1 + o.margin, 16)
  const guideY = guideD.like()
  const guideI = guideD.like()
  {
    const p = {}
    const list = []
    const count = Math.max(8, Math.round(path.length / 11))
    for (let i = 0; i <= count; i++) {
      path.at((i / count) * path.length, p)
      list.push(p.x, p.y, p.z, p.rx, p.rz)
    }
    guideD.fill((x, z, i) => {
      let best = Infinity
      let sum = 0
      let sy = 0
      let si = 0
      for (let q = 0; q < list.length; q += 5) {
        const dx = x - list[q]
        const dz = z - list[q + 2]
        const d2 = dx * dx + dz * dz
        if (d2 < best) best = d2
        const w = 1 / (d2 * d2 + 900)
        sum += w
        sy += w * list[q + 1]
        si += (w * (dx * list[q + 3] + dz * list[q + 4])) / Math.sqrt(d2 + 1)
      }
      guideY.data[i] = sy / sum
      guideI.data[i] = clamp((si / sum) * sideIn * 1.6, -1, 1)
      return Math.sqrt(best)
    })
  }
  const pr = {}
  /** Relation of a point to the course. */
  function probe(x, z, f) {
    const cx = clamp(x, guideD.x0, guideD.x0 + (guideD.nx - 1) * 16)
    const cz = clamp(z, guideD.z0, guideD.z0 + (guideD.nz - 1) * 16)
    const beyond = Math.hypot(x - cx, z - cz)
    f.d = guideD.at(cx, cz) + beyond
    f.y = guideY.at(cx, cz)
    f.inside = guideI.at(cx, cz)
    f.side = 0
    f.s = -1
    f.exact = false
    if (f.d < 56) {
      path.project(x, z, pr)
      f.d = pr.distance
      f.s = pr.s
      f.side = pr.lateral < 0 ? -1 : 1
      f.lateral = pr.lateral
      f.index = pr.index
      f.road = pr.y
      f.y = lerp(pr.y, f.y, smooth(half + 3, half + 40, pr.distance))
      f.exact = true
    }
    return f
  }

  // --- tunnels ----------------------------------------------------------------------------
  const tunnels = o.tunnels
  // meshLand leaves out the cells that step up onto the tube, the ground stays below the roof
  // of the portal block (10 m deep) until this gap is covered
  const mouth = 0.6 + (1.42 * FINEST) / ctx.quality.tier.cells
  /** 1 inside of a tunnel, falling to 0 outside of its portals. */
  function covered(s, soft = 5) {
    let k = 0
    for (const t of tunnels) k = Math.max(k, smooth(t.start - soft * 0.4, t.start + soft, s) * smooth(t.end + soft * 0.4, t.end - soft, s))
    return k
  }

  const bridges = o.bridges || []
  /** 1 where the course runs on a bridge, falling to 0 at its abutments. */
  function spanned(s, soft = 3) {
    let k = 0
    for (const b of bridges) k = Math.max(k, smooth(b.start - soft, b.start + soft, s) * smooth(b.end + soft, b.end - soft, s))
    return k
  }

  // --- retaining walls: signed step of the ground right next to the road -----------------
  const stationStep = 4
  const count = Math.ceil(path.length / stationStep)
  const steps = [new Float32Array(count + 1), new Float32Array(count + 1)]
  const WALL = 1.55 // distance of the wall face from the road edge
  const f0 = {}
  if (o.walls) {
    const p = {}
    for (let side = 0; side < 2; side++) {
      const sg = side ? 1 : -1
      const raw = new Float32Array(count + 1)
      for (let i = 0; i <= count; i++) {
        path.at(i * stationStep, p)
        const e = half + 11
        const x = p.x + p.rx * sg * e
        const z = p.z + p.rz * sg * e
        probe(x, z, f0)
        // a neighbouring part of the course closer than expected means a hairpin
        const free = f0.d > e - 3
        const rise = o.relief(x, z, f0) - p.y
        const need = Math.abs(rise) - o.walls.from
        raw[i] = free ? Math.sign(rise) * clamp(need * 0.62, 0, o.walls.max) : clamp((f0.y - p.y) * 0.42, -o.walls.max, o.walls.max)
        for (const t of tunnels) if (p.s > t.start - 26 && p.s < t.end + 26) raw[i] = 0
        if (o.walls.where && !o.walls.where(p.s, sg)) raw[i] = 0
      }
      const out = steps[side]
      for (let i = 0; i <= count; i++) {
        let sum = 0
        let n = 0
        let lo = Infinity
        for (let k = -4; k <= 4; k++) {
          const j = path.closed ? (i + k + count) % count : clamp(i + k, 0, count)
          sum += raw[j]
          n++
          lo = Math.min(lo, Math.abs(raw[j]))
        }
        const v = sum / n
        out[i] = Math.abs(v) < 0.45 ? 0 : v
      }
    }
  }
  const stepAt = (s, side) => {
    const a = steps[side > 0 ? 1 : 0]
    const q = clamp(s / stationStep, 0, count - 0.001)
    const i = q | 0
    return a[i] + (a[i + 1] - a[i]) * (q - i)
  }

  // --- height ------------------------------------------------------------------------------
  /** Cheap smooth noise 0..1 for irregular transitions, argument in repetitions. */
  const noise = tiled(ctx.noise.fields.r, ctx.noise.size)
  const f1 = {}
  /** Finished ground height. f (optional) receives the relation to the course. */
  function height(x, z, f = f1) {
    probe(x, z, f)
    const natural = o.relief(x, z, f)
    if (!f.exact) return natural
    const e = f.d - half
    let base = f.y - 0.07
    if (e > WALL - 0.05 && o.walls) base += stepAt(f.s, f.side)
    const soft = o.blend * (0.55 + 0.9 * noise(x * 0.0021, z * 0.0021))
    let k = smooth(o.verge, o.verge + soft, e)
    if (bridges.length) k = Math.max(k, spanned(f.s))
    if (tunnels.length) {
      const c = covered(f.s, 0.3)
      if (c > 0) {
        // the hill closes above the tube, its slope starts right behind the masonry of the portal
        const top = f.road + o.tunnelCover
        let into = Infinity
        for (const t of tunnels) if (f.s > t.start - 12 && f.s < t.end + 12) into = Math.min(f.s - t.start, t.end - f.s)
        const slope = top - 0.6 + Math.max(0, into - mouth) * 0.9 + Math.max(0, f.d - half - 9) * 0.9
        k = Math.max(k, c)
        return lerp(base, Math.min(slope, Math.max(natural, top + (natural - top) * smooth(half + 4, half + 30, f.d))), k)
      }
    }
    return lerp(base, natural, k)
  }
  /** Height used by the terrain mesh, tucked away below road and verge. */
  function meshHeight(x, z, f = f1) {
    const h = height(x, z, f)
    if (!f.exact) return h
    const e = f.d - half
    const tuck = o.tuck ? o.tuck(f.s, f.side) : 4.6
    if (e > tuck + 3) return h
    if (tunnels.length && covered(f.s, 0.01) > 0.5) return h
    if (bridges.length && spanned(f.s) > 0.5) return h
    const low = Math.min(f.road, h) - 0.9
    return lerp(low, h, smooth(tuck, tuck + 3, e))
  }

  // --- coarse rasters for light and for placing things ----------------------------------------
  const near = cover(gx0, gz0, box.x1 + o.margin, box.z1 + o.margin, 9)
  const visible = o.floor === undefined ? height : (x, z) => Math.max(height(x, z), o.floor)
  near.fill((x, z) => visible(x, z))
  const cx = path.center.x
  const cz = path.center.z
  const far = cover(cx - o.extent, cz - o.extent, cx + o.extent, cz + o.extent, 72)
  far.fill((x, z) => (near.inside(x, z) ? near.at(x, z) : visible(x, z)))
  const quick = (x, z) => (near.inside(x, z) ? near.at(x, z) : far.at(x, z))

  const sun = ctx.u.uAxSun.value
  const flat = Math.hypot(sun.x, sun.z) || 1
  const sx = sun.x / flat
  const sz = sun.z / flat
  const rise = sun.y / flat
  function sunlit(x, y, z, first = 14) {
    let v = 1
    let t = first
    for (let k = 0; k < 15 && v > 0; k++) {
      const top = y + t * rise
      if (top > o.peak) break
      const gap = top - quick(x + sx * t, z + sz * t)
      v = Math.min(v, 0.5 + gap / (2.4 + t * 0.045))
      t *= 1.42
    }
    return sat(v)
  }
  const bakeSun = field => {
    const out = field.like()
    return out.fill((x, z, i) => sunlit(x, field.data[i] + 1.2, z, field.step * 1.5))
  }
  const sunNear = bakeSun(near)
  const sunFar = bakeSun(far)
  const DIRS = [0, 1, 2, 3, 4, 5].map(i => [Math.cos((i / 6) * 6.283 + 0.4), Math.sin((i / 6) * 6.283 + 0.4)])
  const skyNear = near.like().fill((x, z, i) => {
    const h = near.data[i]
    let sum = 0
    for (const [dx, dz] of DIRS) {
      let top = 0
      for (const t of [14, 34, 80]) top = Math.max(top, (near.at(x + dx * t, z + dz * t) - h) / t)
      sum += 1 - top / Math.sqrt(1 + top * top)
    }
    return (sum / 6) * (1 - 0.3 * (o.canopy ? o.canopy(x, z, h) : 0))
  })
  const skyFar = far.like().fill((x, z, i) => {
    const h = far.data[i]
    let sum = 0
    for (const [dx, dz] of DIRS) {
      const top = Math.max(0, (far.at(x + dx * 150, z + dz * 150) - h) / 150)
      sum += 1 - top / Math.sqrt(1 + top * top)
    }
    return sum / 6
  })
  /** Baked [sun, sky] visibility at ground level. */
  function light(x, z, out = [1, 1]) {
    const n = near.inside(x, z)
    out[0] = n ? sunNear.at(x, z) : sunFar.at(x, z)
    out[1] = n ? skyNear.at(x, z) : skyFar.at(x, z)
    return out
  }

  /** Light at a point near the course, dark inside of tunnels. s and lateral are optional. */
  function visibility(x, y, z, s = null, lateral = 0, out = [1, 1]) {
    light(x, z, out)
    if (!tunnels.length) return out
    if (s === null) {
      const p = path.project(x, z, pv)
      s = p.s
      lateral = p.lateral
    }
    if (Math.abs(lateral) > half + 3) return out
    for (const t of tunnels) {
      const depth = Math.min(s - t.start, t.end - s)
      if (depth < -6) continue
      const k = smooth(-1.5, 2.5, depth)
      out[0] *= 1 - k
      out[1] = lerp(out[1], 0.6 * Math.exp(-Math.max(depth, 0) * 0.13), smooth(-6, 2, depth))
    }
    return out
  }
  const pv = {}

  /**
   * Silhouette of the landscape for reflections: returns relief(azimuth, y) as used by the
   * environment map. cover(x, z, h, up) gives the linear ground colour.
   */
  function horizon(sky, cover, columns = 512) {
    const steps = []
    for (let r = 55; r < o.extent * 0.98; r *= 1.12) steps.push(r)
    const K = steps.length
    const top = new Float32Array(columns * K)
    const rgb = new Float32Array(columns * K * 3)
    const u = ctx.u
    const fog = u.uAxFog.value.x
    const eye = path.center.y + 6
    for (let i = 0; i < columns; i++) {
      const az = ((i + 0.5) / columns - 0.5) * Math.PI * 2
      const ax = Math.cos(az)
      const az_ = Math.sin(az)
      let best = -1
      for (let k = 0; k < K; k++) {
        const r = steps[k]
        const x = cx + ax * r
        const z = cz + az_ * r
        const h = quick(x, z)
        const e = (h - eye) / Math.hypot(r, h - eye)
        if (e > best) best = e
        const q = i * K + k
        top[q] = best
        const d = 12 + r * 0.02
        const gx = (quick(x - d, z) - quick(x + d, z)) / (2 * d)
        const gz = (quick(x, z - d) - quick(x, z + d)) / (2 * d)
        const l = 1 / Math.hypot(gx, 1, gz)
        const lit = Math.max(0, (gx * sun.x + sun.y + gz * sun.z) * l) * light(x, z, tmp)[0]
        const c = cover(x, z, h, l)
        const t = Math.exp(-fog * r * 0.8)
        for (let n = 0; n < 3; n++) {
          const L = c[n] * ((sky.sun[n] * lit) / Math.PI + sky.up[n] * 0.75 + sky.horizon[n] * 0.2)
          rgb[q * 3 + n] = L * t + sky.horizon[n] * (1 - t)
        }
      }
    }
    const out = [0, 0, 0, 1]
    return (azimuth, y) => {
      const i = Math.min(columns - 1, Math.max(0, Math.floor((azimuth / (Math.PI * 2) + 0.5) * columns)))
      if (y > top[i * K + K - 1] || y < -0.35) return null
      let k = 0
      while (top[i * K + k] < y) k++
      const q = (i * K + k) * 3
      out[0] = rgb[q]
      out[1] = rgb[q + 1]
      out[2] = rgb[q + 2]
      out[3] = y < 0 ? 1 - smooth(0.05, 0.35, -y) : 1
      return out
    }
  }
  const tmp = [1, 1]

  return { options: o, path, probe, horizon, height, meshHeight, covered, spanned, stepAt, WALL, near, far, quick, noise, sunlit, light, visibility, center: [cx, cz] }
}

/**
 * Adaptive terrain mesh: quadtree cells become finer towards the course. Leaves are merged
 * into patches, one draw call each.
 * paint(x, y, z, ny, f, out) fills four layer weights 0..1.
 * skip(x, z, size) leaves out cells nobody can see, e.g. the deep sea bed.
 */
export function* meshLand(ctx, land, { paint, material, base = FINEST, patch = 4, onPatch, skip = null }) {
  const { THREE } = ctx
  const [cx, cz] = land.center
  const root = base * 2 ** Math.ceil(Math.log2((land.options.extent * 2) / base))
  const patches = new Map()
  const f = {}
  // cell size as a multiple of the finest one, by distance to the course
  const target = d => (d < 14 ? 1 : d < 55 ? 2 : d < 170 ? 4 : d < 560 ? 8 : 16)
  const CELLS = ctx.quality.tier.cells
  const visit = (x, z, size) => {
    const r = size * 0.71
    land.probe(x + size / 2, z + size / 2, f)
    let d = Math.max(0, f.d - r)
    for (const q of land.options.focus || []) if (Math.hypot(x + size / 2 - q.x, z + size / 2 - q.z) < r + q.r) d = Math.min(d, q.d ?? 0)
    if (size > base && size / base > target(d)) {
      const h = size / 2
      visit(x, z, h)
      visit(x + h, z, h)
      visit(x, z + h, h)
      visit(x + h, z + h, h)
      return
    }
    if (skip?.(x, z, size)) return
    const P = Math.max(base * patch, size * 2)
    const key = `${P}:${Math.floor((x - cx) / P)}:${Math.floor((z - cz) / P)}`
    if (!patches.has(key)) patches.set(key, [])
    patches.get(key).push([x, z, size])
  }
  visit(cx - root / 2, cz - root / 2, root)

  const G = CELLS + 3
  const H = new Float32Array(G * G)
  const under = new Uint8Array(G * G)
  const away = new Float32Array(G * G)
  const w = [0, 0, 0, 0]
  const vis = [1, 1]
  const ring = CELLS + 1
  // neighbours of equal size share their border vertices, only level changes need skirts
  const sizes = new Map()
  const slot = (x, z) => `${Math.round((x - cx + root) / base * 4)}:${Math.round((z - cz + root) / base * 4)}`
  for (const leaves of patches.values()) for (const [x, z, size] of leaves) sizes.set(slot(x, z), size)
  const same = (x, z, size) => sizes.get(slot(x, z)) === size
  const order = [...patches.values()].sort((a, b) => a[0][2] - b[0][2])
  let triangles = 0
  for (const leaves of order) {
    const maxV = leaves.length * (ring * ring + ring * 4)
    const position = new Float32Array(maxV * 3)
    const normal = new Int16Array(maxV * 4)
    const weight = new Uint8Array(maxV * 4)
    const light = new Uint8Array(maxV * 4)
    const index = []
    let nv = 0
    for (const [x0, z0, size] of leaves) {
      const c = size / CELLS
      const holes = land.options.tunnels.length && size <= base * 2
      for (let j = 0; j < G; j++) {
        for (let i = 0; i < G; i++) {
          const q = j * G + i
          H[q] = land.meshHeight(x0 + (i - 1) * c, z0 + (j - 1) * c, f)
          if (!holes) continue
          under[q] = f.exact && land.covered(f.s, 0.01) > 0.5 ? 1 : 0
          away[q] = f.exact ? f.d : Infinity
        }
      }
      const start = nv
      for (let j = 0; j < ring; j++) {
        for (let i = 0; i < ring; i++) {
          const q = (j + 1) * G + i + 1
          const x = x0 + i * c
          const z = z0 + j * c
          const y = H[q]
          const gx = (H[q - 1] - H[q + 1]) / (2 * c)
          const gz = (H[q - G] - H[q + G]) / (2 * c)
          const l = 1 / Math.sqrt(gx * gx + gz * gz + 1)
          put(x, y, z, gx * l, l, gz * l)
        }
      }
      for (let j = 0; j < CELLS; j++) {
        for (let i = 0; i < CELLS; i++) {
          if (holes) {
            // cells between the open road and the hill above it would close the mouth of a tunnel
            const q = (j + 1) * G + i + 1
            const n = under[q] + under[q + 1] + under[q + G] + under[q + G + 1]
            if (n > 0 && n < 4 && Math.min(away[q], away[q + 1], away[q + G], away[q + G + 1]) < land.path.half + 1.6) continue
          }
          const a = start + j * ring + i
          const b = a + 1
          const d = a + ring
          const e = d + 1
          // shorter diagonal keeps ridges crisp
          const ya = position[a * 3 + 1] + position[e * 3 + 1]
          const yb = position[b * 3 + 1] + position[d * 3 + 1]
          const da = Math.abs(position[a * 3 + 1] - position[e * 3 + 1])
          const db = Math.abs(position[b * 3 + 1] - position[d * 3 + 1])
          if (da < db || (da === db && ya > yb)) index.push(a, d, e, a, e, b)
          else index.push(a, d, b, b, d, e)
        }
      }
      // skirts close the gaps between levels
      const drop = c * 0.9 + 0.4
      const edge = (from, step, flip) => {
        const s0 = nv
        for (let k = 0; k < ring; k++) {
          const v = start + from + k * step
          position.set([position[v * 3], position[v * 3 + 1] - drop, position[v * 3 + 2]], nv * 3)
          for (let q = 0; q < 4; q++) {
            normal[nv * 4 + q] = normal[v * 4 + q]
            weight[nv * 4 + q] = weight[v * 4 + q]
            light[nv * 4 + q] = light[v * 4 + q]
          }
          nv++
        }
        for (let k = 0; k < CELLS; k++) {
          const a = start + from + k * step
          const b = a + step
          const d = s0 + k
          if (flip) index.push(a, b, d, b, d + 1, d)
          else index.push(a, d, b, b, d, d + 1)
        }
      }
      if (!same(x0, z0 - size, size)) edge(0, 1, true)
      if (!same(x0, z0 + size, size)) edge(CELLS * ring, 1, false)
      if (!same(x0 - size, z0, size)) edge(0, ring, false)
      if (!same(x0 + size, z0, size)) edge(CELLS, ring, true)
    }
    function put(x, y, z, nx, ny, nz) {
      position[nv * 3] = x
      position[nv * 3 + 1] = y
      position[nv * 3 + 2] = z
      normal[nv * 4] = nx * 32767
      normal[nv * 4 + 1] = ny * 32767
      normal[nv * 4 + 2] = nz * 32767
      land.probe(x, z, f)
      w[0] = w[1] = w[2] = w[3] = 0
      paint(x, y, z, ny, f, w)
      for (let q = 0; q < 4; q++) weight[nv * 4 + q] = sat(w[q]) * 255
      land.light(x, z, vis)
      light[nv * 4] = vis[0] * 255
      light[nv * 4 + 1] = vis[1] * 255
      if (land.options.canopy) light[nv * 4 + 2] = sat(land.options.canopy(x, z, y)) * 255
      nv++
    }
    const g = ctx.own(new THREE.BufferGeometry())
    g.setAttribute('position', new THREE.BufferAttribute(position.slice(0, nv * 3), 3))
    g.setAttribute('normal', new THREE.BufferAttribute(normal.slice(0, nv * 4), 4, true))
    g.setAttribute('aW', new THREE.BufferAttribute(weight.slice(0, nv * 4), 4, true))
    g.setAttribute('aVis', new THREE.BufferAttribute(light.slice(0, nv * 4), 4, true))
    g.setIndex(new THREE.BufferAttribute(nv < 65536 ? Uint16Array.from(index) : Uint32Array.from(index), 1))
    g.computeBoundingSphere()
    triangles += index.length / 3
    const mesh = new THREE.Mesh(g, material)
    mesh.name = 'terrain'
    mesh.matrixAutoUpdate = false
    mesh.renderOrder = 20
    onPatch(mesh)
    yield triangles
  }
}
