// Columnar basalt: tablelands whose rims break off in clusters of columns. Outlines come from
// a distance field, so every course gets its own cliffs. All meshes use the ground material of
// the world, COLUMNS draws the single columns into it.
import { clamp, hash3, lerp, sat, smooth } from '../core/math.js'

// Directed segments per cell, inside on the left. Corners: 1 near left, 2 near right, 4 far
// right, 8 far left; edges: 0 near, 1 right, 2 far, 3 left.
const CASES = [[], [0, 3], [1, 0], [1, 3], [2, 1], [0, 3, 2, 1], [2, 0], [2, 3], [3, 2], [0, 2], [1, 0, 3, 2], [1, 2], [3, 1], [0, 1], [3, 0], []]

/** Closed outlines of fn(x, z) = 0 with the negative side on the left: lists of [x, z]. */
export function contours(fn, { x0, z0, x1, z1 }, step) {
  const nx = Math.ceil((x1 - x0) / step) + 1
  const nz = Math.ceil((z1 - z0) / step) + 1
  const v = new Float32Array(nx * nz)
  for (let j = 0, i = 0; j < nz; j++) for (let k = 0; k < nx; k++, i++) v[i] = k && j && k < nx - 1 && j < nz - 1 ? fn(x0 + k * step, z0 + j * step) : step
  const next = new Map()
  const at = new Map()
  const point = (id, a, b, x, z, ex, ez) => {
    const t = clamp(v[a] / (v[a] - v[b] || 1e-6), 0.02, 0.98)
    at.set(id, [x0 + (x + ex * t) * step, z0 + (z + ez * t) * step])
  }
  const n = nx * nz
  const edge = (e, k, j) => {
    const i = j * nx + k
    const id = [i, n + i + 1, i + nx, n + i][e]
    if (!at.has(id)) {
      if (e === 0) point(id, i, i + 1, k, j, 1, 0)
      else if (e === 1) point(id, i + 1, i + 1 + nx, k + 1, j, 0, 1)
      else if (e === 2) point(id, i + nx, i + nx + 1, k, j + 1, 1, 0)
      else point(id, i, i + nx, k, j, 0, 1)
    }
    return id
  }
  for (let j = 0; j < nz - 1; j++) {
    for (let k = 0; k < nx - 1; k++) {
      const i = j * nx + k
      const c = CASES[(v[i] < 0 ? 1 : 0) | (v[i + 1] < 0 ? 2 : 0) | (v[i + nx + 1] < 0 ? 4 : 0) | (v[i + nx] < 0 ? 8 : 0)]
      for (let q = 0; q < c.length; q += 2) next.set(edge(c[q], k, j), edge(c[q + 1], k, j))
    }
  }
  const lines = []
  for (const from of [...next.keys()]) {
    if (!next.has(from)) continue
    const line = []
    let id = from
    while (next.has(id)) {
      line.push(at.get(id))
      const to = next.get(id)
      next.delete(id)
      id = to
    }
    if (line.length > 5) lines.push(line)
  }
  return lines
}

/** Even spacing along a closed line, gap(x, z) is the wanted distance of the points. */
export function resample(line, gap, seed = 0) {
  const n = line.length
  const soft = line.map((p, i) => {
    const a = line[(i + n - 1) % n]
    const b = line[(i + 1) % n]
    return [(a[0] + p[0] * 2 + b[0]) / 4, (a[1] + p[1] * 2 + b[1]) / 4]
  })
  const out = []
  let need = 0
  for (let i = 0; i < n; i++) {
    const a = soft[i]
    const b = soft[(i + 1) % n]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    let t = need
    while (t < l) {
      const p = [lerp(a[0], b[0], t / l), lerp(a[1], b[1], t / l)]
      out.push(p)
      t += gap(p[0], p[1]) * (0.7 + 0.6 * hash3(out.length, seed, 3))
    }
    need = t - l
  }
  // the last cluster would become a sliver
  if (out.length > 4 && Math.hypot(out[0][0] - out.at(-1)[0], out[0][1] - out.at(-1)[1]) < gap(...out[0]) * 0.4) out.pop()
  return out
}

/** Collects flat shaded faces in spatial chunks with the attributes of the ground material. */
export function createCliffs(ctx, material, { cell = 420 } = {}) {
  const { THREE } = ctx
  const chunks = new Map()
  const ROCK = [0, 0, 1, 0]
  let c = null
  const chunk = (x, z) => {
    const key = Math.floor(x / cell) + ':' + Math.floor(z / cell)
    if (!chunks.has(key)) chunks.set(key, { pos: [], nor: [], w: [], vis: [], idx: [] })
    c = chunks.get(key)
  }
  /** a, b, d, e counter clockwise as seen from outside. sky: [lower, upper] visibility for a, b and d, e. */
  const quad = (a, b, d, e, w, sun, sky) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const v = [e[0] - a[0], e[1] - a[1], e[2] - a[2]]
    let [nx, ny, nz] = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    const l = Math.hypot(nx, ny, nz)
    if (l < 1e-6) return
    nx /= l
    ny /= l
    nz /= l
    const o = c.pos.length / 3
    ;[a, b, d, e].forEach((p, i) => {
      c.pos.push(p[0], p[1], p[2])
      c.nor.push(nx * 32767, ny * 32767, nz * 32767, 0)
      c.w.push(w[0] * 255, w[1] * 255, w[2] * 255, w[3] * 255)
      c.vis.push(sun * 255, sky[i > 1 ? 1 : 0] * 255, 0, 0)
    })
    c.idx.push(o, o + 1, o + 2, o, o + 2, o + 3)
  }
  const api = {
    quad,
    chunk,
    /**
     * Rim of a tableland. line: outline with the rock on the left. top(x, z): ground level,
     * foot: lower end, size(x, z): width of a cluster, inset: how far the lip reaches inwards in
     * metres, light(x, z): [sun, sky] on top, cover(x, z): layer weights on level faces.
     */
    rim(line, { top, foot, size, inset = 20, light = () => [1, 1], cover = () => [0, 0, 0, 0], seed = 0 }) {
      const P = resample(line, size, seed)
      const n = P.length
      if (n < 5) return P
      // neighbours share the turf behind their broken crests, only the fronts are individual
      const inner = []
      const edge = P.map((p, i) => {
        const [a, b] = [P[(i + n - 1) % n], P[(i + 1) % n]]
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
        const [ox, oz] = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]
        const k = size(p[0], p[1]) / 7
        const r = 4.6 * k
        const [x0, z0, x1, z1] = [p[0] - ox * r, p[1] - oz * r, p[0] - ox * inset, p[1] - oz * inset]
        inner.push([x1, z1])
        return [[x0, top(x0, z0) - 0.35 * k * hash3(i, seed, 5), z0], [x1, top(x1, z1) + 0.05, z1]]
      })
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n
        const [a, b] = [P[i], P[j]]
        const [mx, mz] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
        const [ox, oz] = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l] // outwards
        const k = size(mx, mz) / 7
        const h = q => hash3(i, seed + 11, q)
        chunk(mx, mz)
        const crest = top(mx, mz) - [0, 0.15, 0.6, 1.3, 2.7][Math.floor(h(1) * 4.99)] * k
        const at = (p, out, y) => [p[0] + ox * out, y, p[1] + oz * out]
        const lit = light(mx, mz)
        const w = cover(mx, mz)
        const [[ia, ja], [ib, jb]] = [edge[i], edge[j]]
        const levels = [crest]
        for (let y = crest, q = 0; q < 6 && y > foot + 6; q++) levels.push((y -= (7 + 20 * h(10 + q)) * lerp(1, k, 0.6)) < foot + 6 ? foot : y)
        if (levels.at(-1) > foot) levels.push(foot)
        const span = Math.max(crest - foot, 1)
        const sky = y => lerp(0.42, 0.8, sat((y - foot) / span))
        let out = (h(2) - 0.5) * 3.4 * k
        const turf = [lit[1], lit[1]]
        quad(at(a, out, crest), ia, ib, at(b, out, crest), w, lit[0], turf)
        quad(ia, ja, jb, ib, w, lit[0], turf)
        for (let q = 0; q + 1 < levels.length; q++) {
          const [hi, lo] = [levels[q], levels[q + 1]]
          const low = out + (hi - lo) * (0.03 + 0.05 * h(20 + q))
          const s = [sky(lo), sky(hi)]
          quad(at(b, low, lo), at(a, low, lo), at(a, out, hi), at(b, out, hi), ROCK, 1, s)
          quad(at(a, low, lo), [ia[0], lo, ia[2]], q ? [ia[0], hi, ia[2]] : ia, at(a, out, hi), ROCK, 1, s)
          quad([ib[0], lo, ib[2]], at(b, low, lo), at(b, out, hi), q ? [ib[0], hi, ib[2]] : ib, ROCK, 1, s)
          if (lo <= foot) break
          // broken ledge
          const step = (0.5 + 2.6 * h(30 + q) ** 2) * k
          levels[q + 1] = lo - 0.3 * step
          quad(at(a, low + step, levels[q + 1]), at(a, low - 0.4, lo), at(b, low - 0.4, lo), at(b, low + step, levels[q + 1]), [w[0], sat(w[1] + 0.35), 0.1, w[3]], 1, [sky(lo), sky(lo)])
          out = low + step
        }
      }
      return inner
    },
    /** Closes the top of a free standing body: rings from the inner edge of its rim to the centre. */
    cap(inner, center, { top, light = () => [1, 1], cover = () => [0, 0, 0, 0], rings = 3 }) {
      const n = inner.length
      chunk(center[0], center[1])
      const at = (p, t) => {
        const x = lerp(p[0], center[0], t)
        const z = lerp(p[1], center[1], t)
        return [x, top(x, z) + (t ? 0 : 0.05), z]
      }
      for (let r = 0; r < rings; r++) {
        const [t0, t1] = [r / rings, (r + 1) / rings]
        const step = Math.max(1, Math.min(n >> 2, 2 ** r))
        for (let i = 0; i < n; i += step) {
          const [p, q] = [inner[i], inner[Math.min(i + step, n) % n]]
          const [a, b] = [at(p, t0), at(q, t0)]
          const lit = light(a[0], a[2])
          quad(a, at(p, t1), at(q, t1), b, cover(a[0], a[2]), lit[0], [lit[1], lit[1]])
        }
      }
    },
    finish() {
      let triangles = 0
      for (const q of chunks.values()) {
        const n = q.pos.length / 3
        const g = ctx.own(new THREE.BufferGeometry())
        g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(q.pos), 3))
        g.setAttribute('normal', new THREE.BufferAttribute(Int16Array.from(q.nor), 4, true))
        g.setAttribute('aW', new THREE.BufferAttribute(Uint8Array.from(q.w), 4, true))
        g.setAttribute('aVis', new THREE.BufferAttribute(Uint8Array.from(q.vis), 4, true))
        g.setIndex(new THREE.BufferAttribute(n < 65536 ? Uint16Array.from(q.idx) : Uint32Array.from(q.idx), 1))
        g.computeBoundingSphere()
        const mesh = new THREE.Mesh(g, material)
        mesh.name = 'cliffs'
        mesh.matrixAutoUpdate = false
        mesh.renderOrder = 14
        ctx.root.add(mesh)
        triangles += q.idx.length / 3
      }
      chunks.clear()
      return triangles
    }
  }
  return api
}

/** Irregular outline around a centre, rock on the left, for free standing tablelands. */
export function island(noise, { x, z, r, stretch = 1, turn = 0, seed = 0, rough = 0.34 }) {
  const n = clamp(Math.round((r * 6.3) / 6), 14, 160)
  const c = Math.cos(turn)
  const s = Math.sin(turn)
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2
    const [u, v] = [Math.cos(a), Math.sin(a)]
    const k = r * (1 + (noise(u * 0.09 + seed * 0.37, v * 0.09 + seed * 0.11) - 0.5) * rough * 3 + (noise(u * 0.31 + seed * 0.7, v * 0.31) - 0.5) * rough)
    return [x + (u * c * stretch - (v * s) / stretch) * k, z + (u * s * stretch + (v * c) / stretch) * k]
  })
}

/** Extension of the ground material (`paint` of createSurface): five or six sided columns in steep rock. */
export const COLUMNS = /* glsl */ `
  float bas = rock * smoothstep(0.62, 0.4, N.y) * (1.0 - smoothstep(420.0, 900.0, dist));
  if (bas > 0.01) {
    vec2 tg = normalize(vec2(-N.z, N.x) + 1e-5);
    float t = dot(w.xz, tg);
    float px = max(length(vec2(dFdx(t), dFdy(t))), length(vec2(dFdx(w.y), dFdy(w.y)))) + 1e-4;
    float u = t / 1.35 + (texture2D(uAxNoise, vec2(t * 0.011, 0.31)).r - 0.5) * 3.0 + sin(w.y * 0.05 + t * 0.03) * 0.16;
    float id = floor(u), f = fract(u);
    float near_ = 1.0 - smoothstep(0.22, 0.85, px);
    vec4 r0 = texture2D(uAxNoise, (vec2(id, 3.0) + 0.5) / 256.0);
    float face = f < 0.27 ? -1.0 : f > 0.73 ? 1.0 : 0.0;
    float joint = smoothstep(0.42 - px * 0.3, 0.5, abs(f - 0.5));
    // drums break at individual heights
    float h = w.y / (1.7 + r0.g * 2.4) + r0.a * 7.0;
    float drum = smoothstep(0.455 - px * 0.12, 0.5, abs(fract(h) - 0.5));
    float tone = texture2D(uAxNoise, (vec2(id, floor(h)) * vec2(5.0, 3.0) + 0.5) / 256.0).a;
    n = normalize(n * vec3(0.75, 1.0, 0.75) + vec3(tg.x, 0.0, tg.y) * face * 0.75 * near_ * bas);
    alb *= mix(1.0, 0.66 + 0.62 * tone, near_ * bas);
    alb *= 1.0 - bas * near_ * max(joint * 0.72, drum * 0.45);
    ao *= 1.0 - bas * near_ * joint * 0.45;
    // bundles of columns remain visible once single ones blur
    float far_ = texture2D(uAxNoise, vec2(t * 0.021, w.y * 0.0021)).r;
    alb *= mix(1.0, 0.55 + far_ * 0.95, bas * (1.0 - near_) * 0.8);
    // lichen on sheltered faces
    alb = mix(alb, vec3(0.105, 0.115, 0.05), bas * smoothstep(0.58, 0.8, meso.g) * 0.38);
  }
`
