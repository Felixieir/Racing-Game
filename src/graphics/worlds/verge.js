// Everything along the road edge: shoulder and embankment strips that join the exact road
// border with the terrain, retaining walls, parapets, guard rails and marker posts.
import { box, extrude, Geo, M } from '../core/geo.js'
import { clamp, lerp } from '../core/math.js'
import { SURF } from './kit.js'

const OUT = [1.55, 2.6, 4, 5.7, 7.5, 9.6]

/** Course positions of the strip: denser than the road needs, without duplicates. */
function* rows(path, step) {
  const n = Math.max(2, Math.round(path.length / step))
  for (let i = 0; i <= n; i++) yield (i / n) * path.length
}

/**
 * options.barrier(s, side) returns 'rail' | 'wall' | 'wood' | 'concrete' | 'none'
 * options.covered(s) > 0 inside of tunnels, where no strip is needed
 * options.skip(s, side) leaves out sections that border on something else, like a paved area
 */
export function createVerge(ctx, land, { material, paint, kit, barrier, stone = [0.235, 0.222, 0.198], posts = true, step = 4, section = 96, skip = null }) {
  const { THREE } = ctx
  const { path, WALL } = land
  const { half } = path
  const S = [...rows(path, step)]
  const p = {}
  const f = {}
  const w = [0, 0, 0, 0]
  const vis = [1, 1]
  const per = Math.max(4, Math.round(section / step))
  const inner = [-0.35, 0.02, 0.55, 1.1, WALL]
  const innerY = [-0.09, -0.018, -0.05, -0.085, -0.1]
  const COLS = inner.length + OUT.length

  for (let from = 0; from < S.length - 1; from += per) {
    const to = Math.min(S.length - 1, from + per)
    const n = to - from + 1
    const position = new Float32Array(n * 2 * COLS * 3)
    const normal = new Int16Array(n * 2 * COLS * 4)
    const weight = new Uint8Array(n * 2 * COLS * 4)
    const light = new Uint8Array(n * 2 * COLS * 4)
    const index = []
    for (let side = 0; side < 2; side++) {
      const sg = side ? 1 : -1
      const base = side * n * COLS
      for (let i = 0; i < n; i++) {
        const s = S[from + i]
        path.at(path.closed && s >= path.length ? 0 : s, p)
        const ry = p.y
        const step_ = land.options.walls ? land.stepAt(s, sg) : 0
        // tight inside bends and neighbouring legs limit the width of the strip
        const c = p.curvature * -sg
        let room = c > 1e-4 ? 1 / c - half - 0.8 : 99
        const reach = half + OUT[OUT.length - 1]
        land.probe(p.x + p.rx * sg * reach, p.z + p.rz * sg * reach, f)
        if (f.d < reach - 1.5) room = Math.min(room, Math.max(1.8, (f.d + reach) / 2 - half - 0.4))
        for (let k = 0; k < COLS; k++) {
          const v = base + i * COLS + k
          const isIn = k < inner.length
          let e = isIn ? inner[k] : OUT[k - inner.length] + (k === inner.length && step_ ? 0.4 : 0)
          const last = k === COLS - 1
          e = Math.min(e, room)
          const x = p.x + p.rx * sg * (half + e)
          const z = p.z + p.rz * sg * (half + e)
          let y
          if (isIn) y = ry + innerY[k]
          else {
            y = land.height(x, z, f)
            if (last) y -= 0.7
          }
          position[v * 3] = x
          position[v * 3 + 1] = y
          position[v * 3 + 2] = z
        }
      }
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < COLS; k++) {
          const v = base + i * COLS + k
          const split = inner.length
          const lo = k === split ? k : Math.max(0, k - 1)
          const hi = k === split - 1 ? k : Math.min(COLS - 1, k + 1)
          const a = base + Math.max(0, i - 1) * COLS + k
          const b = base + Math.min(n - 1, i + 1) * COLS + k
          const c = base + i * COLS + lo
          const d = base + i * COLS + hi
          const t = [0, 1, 2].map(q => position[b * 3 + q] - position[a * 3 + q])
          const u = [0, 1, 2].map(q => (position[d * 3 + q] - position[c * 3 + q]) * sg)
          // right x forward would point down, so take across x along
          let nx = u[1] * t[2] - u[2] * t[1]
          let ny = u[2] * t[0] - u[0] * t[2]
          let nz = u[0] * t[1] - u[1] * t[0]
          const l = Math.hypot(nx, ny, nz) || 1
          const m = ny < 0 ? -1 / l : 1 / l
          nx *= m
          ny *= m
          nz *= m
          normal.set([nx * 32767, ny * 32767, nz * 32767, 0], v * 4)
          const x = position[v * 3]
          const y = position[v * 3 + 1]
          const z = position[v * 3 + 2]
          land.probe(x, z, f)
          f.d = Math.max(f.d, half + (k < split ? inner[k] : OUT[k - split]) - 0.4)
          w[0] = w[1] = w[2] = w[3] = 0
          paint(x, y, z, ny, f, w)
          for (let q = 0; q < 4; q++) weight[v * 4 + q] = clamp(w[q], 0, 1) * 255
          land.light(x, z, vis)
          light[v * 4] = vis[0] * 255
          light[v * 4 + 1] = vis[1] * 255
        }
      }
      for (let i = 0; i < n - 1; i++) {
        const mid = (S[from + i] + S[from + i + 1]) / 2
        if (land.covered(mid, 0.01) > 0.5 || land.spanned(mid, 0.01) > 0.5 || skip?.(mid, sg)) continue
        for (let k = 0; k < COLS - 1; k++) {
          const a = base + i * COLS + k
          const b = a + 1
          const c = a + COLS
          const d = c + 1
          if (k === inner.length - 1) {
            // vertical part is covered by the wall mesh
            if (Math.abs(land.options.walls ? land.stepAt(mid, sg) : 0) > 0.3) continue
          }
          if (sg > 0) index.push(a, b, c, b, d, c)
          else index.push(a, c, b, b, c, d)
        }
      }
    }
    if (index.length) {
      const g = ctx.own(new THREE.BufferGeometry())
      g.setAttribute('position', new THREE.BufferAttribute(position, 3))
      g.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true))
      g.setAttribute('aW', new THREE.BufferAttribute(weight, 4, true))
      g.setAttribute('aVis', new THREE.BufferAttribute(light, 4, true))
      g.setIndex(index)
      g.computeBoundingSphere()
      const mesh = new THREE.Mesh(g, material)
      mesh.name = 'verge'
      mesh.matrixAutoUpdate = false
      mesh.renderOrder = 12
      ctx.root.add(mesh)
    }
  }
  if (kit) {
    if (land.options.walls) buildWalls(land, kit, stone)
    if (barrier) buildBarriers(land, kit, barrier, posts, stone)
  }
}

/** Sweeps a cross section [[lateral, height], ...] along the course. y0(s) adds height. */
export function sweep(path, from, to, side, section, { step = 4, y0 = null, x0 = 0, scaleV = 1, closed = false, edge = true, shape = null } = {}) {
  const n = Math.max(1, Math.round((to - from) / step))
  const m = section.length
  const g = new Geo((n + 1) * m * 2, n * m * 6)
  const p = {}
  const segs = closed ? m : m - 1
  // flat shaded profile: two vertices per segment
  for (let i = 0; i <= n; i++) {
    const s = from + ((to - from) * i) / n
    path.at(path.closed ? ((s % path.length) + path.length) % path.length : s, p)
    const lift = p.y + p.ramp * (y0 ? 0 : 1) + (y0 ? y0(s) : 0)
    const sec = shape ? shape(s) : section
    let along = 0
    for (let k = 0; k < segs; k++) {
      const a = sec[k]
      const b = sec[(k + 1) % m]
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      // sections run from the road side up and over: normals face road, sky, landscape
      const nl = -(b[1] - a[1]) / l
      const nh = (b[0] - a[0]) / l
      for (const [q, u] of [[a, 0], [b, l]]) {
        const lat = side * ((edge ? path.half : 0) + x0 + q[0])
        g.v(p.x + p.rx * lat, lift + q[1], p.z + p.rz * lat, p.rx * nl * side, nh, p.rz * nl * side, s, (along + u) * scaleV)
      }
      along += l
    }
  }
  const row = segs * 2
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < segs; k++) {
      const a = i * row + k * 2
      const b = a + 1
      const c = a + row
      const d = c + 1
      if (side > 0) g.quad(a, b, d, c)
      else g.quad(a, c, d, b)
    }
  }
  return g
}

function spans(path, step, test) {
  const list = []
  const n = Math.round(path.length / step)
  let start = null
  for (let i = 0; i <= n; i++) {
    const s = (i / n) * path.length
    const on = i < n && test(s + path.length / n / 2)
    if (on && start === null) start = s
    if (!on && start !== null) {
      list.push([start, s])
      start = null
    }
  }
  return list
}

function buildWalls(land, kit, stone) {
  const { path, WALL } = land
  for (const sg of [-1, 1]) {
    for (const [a, b] of spans(path, 4, s => Math.abs(land.stepAt(s, sg)) > 0.3 && land.covered(s, 0.01) < 0.5)) {
      for (let s = a; s < b; s += 40) {
        const e = Math.min(b, s + 40)
        const up = land.stepAt((s + e) / 2, sg) > 0
        const face = sweep(path, s, e, sg, [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]], {
          x0: WALL,
          shape: q => {
            const h = land.stepAt(clamp(q, a, b), sg)
            if (up) return [[-0.02, -0.3], [0.1, h + 0.02], [0.02, h + 0.02], [0.02, h + 0.2], [0.55, h + 0.2]]
            return [[-0.42, -0.2], [-0.42, 0.82], [0.02, 0.82], [0.02, 0.7], [-0.1, Math.min(h, 0) - 0.5]]
          }
        })
        kit.add(face, { color: stone, rough: 0.92, surf: SURF.stone })
      }
    }
  }
}

/** Turns the pattern of planks by 90 degrees, so that the grain follows a sweep. */
export function lengthwise(g) {
  for (let i = 0; i < g.nv; i++) {
    const u = g.uv[i * 2]
    g.uv[i * 2] = g.uv[i * 2 + 1]
    g.uv[i * 2 + 1] = u
  }
  return g
}

const RAIL = [[0.06, 0.44], [0.0, 0.47], [0.0, 0.53], [0.075, 0.58], [0.075, 0.63], [0.0, 0.68], [0.0, 0.74], [0.06, 0.77]]

function buildBarriers(land, kit, barrier, posts, stone) {
  const { path } = land
  const { half } = path
  const p = {}
  const at = (s, sg, e, y) => {
    path.at(path.closed ? s % path.length : s, p)
    const lat = sg * (half + e)
    return M.mul(M.t(p.x + p.rx * lat, p.y + p.ramp + y, p.z + p.rz * lat), M.ry(p.yaw))
  }
  const post = box(0.09, 0.95, 0.06)
  const block = box(0.12, 0.2, 0.09)
  const wood = extrude([[-0.09, -0.09], [0.09, -0.09], [0.09, 0.09], [-0.09, 0.09]], 1.05, 0.015)
  const steel = { color: [0.5, 0.52, 0.54], rough: 0.42, metal: 0.85, surf: SURF.metal }
  for (const sg of [-1, 1]) {
    const type = s => (land.covered(s, 0.01) > 0.5 ? 'none' : barrier(s, sg))
    for (const kind of ['rail', 'wood', 'concrete', 'wall']) {
      for (const [a, b] of spans(path, 4, s => type(s) === kind)) {
        for (let s = a; s < b; s += 48) {
          const e = Math.min(b, s + 48)
          if (kind === 'rail') {
            kit.add(sweep(path, s, e, sg, RAIL, { x0: 0.3 }), steel)
            for (let q = s + 1; q < e; q += 4) {
              kit.add(post, { color: [0.36, 0.37, 0.38], rough: 0.6, metal: 0.6, surf: SURF.metal }, at(q, sg, 0.5, 0.38))
              kit.add(block, steel, at(q, sg, 0.41, 0.6))
            }
          } else if (kind === 'wood') {
            for (const y of [0.42, 0.78]) kit.add(lengthwise(sweep(path, s, e, sg, [[-0.07, y - 0.08], [-0.07, y + 0.08], [0.07, y + 0.08], [0.07, y - 0.08]], { x0: 0.42 })), { color: [0.3, 0.19, 0.11], rough: 0.85, surf: SURF.planks })
            for (let q = s + 1.5; q < e; q += 3) kit.add(wood, { color: [0.27, 0.17, 0.1], rough: 0.88, surf: SURF.planks }, M.mul(at(q, sg, 0.6, 0.42), M.rx(Math.PI / 2)))
          } else if (kind === 'concrete') {
            kit.add(sweep(path, s, e, sg, [[0, -0.05], [0.02, 0.08], [0.2, 0.33], [0.26, 0.82], [0.44, 0.82], [0.5, -0.05]], { x0: 0.12 }), { color: [0.42, 0.42, 0.41], rough: 0.85, surf: SURF.concrete })
          } else {
            // low stone parapet with a cap
            kit.add(sweep(path, s, e, sg, [[0, -0.2], [0.02, 0.62], [-0.04, 0.62], [-0.04, 0.74], [0.5, 0.74], [0.5, 0.62], [0.44, 0.62], [0.46, -0.4]], { x0: 0.24 }), { color: stone, rough: 0.9, surf: SURF.stone })
          }
        }
      }
    }
    if (posts) {
      for (let s = 12; s < path.length - 6; s += 25) {
        if (type(s) !== 'none' || land.covered(s, 0.01) > 0.4 || land.spanned(s) > 0) continue
        const m = at(s, sg, 0.75, 0.42)
        kit.add(box(0.11, 0.95, 0.09, 0.02), { color: [0.72, 0.72, 0.7], rough: 0.5 }, m)
        kit.add(box(0.115, 0.16, 0.1), { color: [0.02, 0.02, 0.02], rough: 0.5 }, M.mul(m, M.t(0, 0.24, 0)))
        kit.add(box(0.05, 0.11, 0.108), { color: sg > 0 ? [0.8, 0.8, 0.8] : [0.8, 0.8, 0.8], rough: 0.15, metal: 0.9 }, M.mul(m, M.t(0, 0.24, 0)))
      }
    }
  }
}
export { lerp }
