// City facades: tower mesher with an anti aliased window shader, the light map of the streets
// and the strip of shop fronts along the course that wet asphalt and car paint mirror.
import { clamp, hash3, lerp, sat } from './math.js'
import { cached } from './texgen.js'
import { shaderMaterial } from './shaderlib.js'

// --- rooms -------------------------------------------------------------------------------------
const ROOMS = 256
/**
 * One texel per room: rgb holds the light level for a quiet, a normal and a busy house, a the
 * character of the room (light colour, curtains). The smaller levels keep the contrast of the
 * first one, so distant towers still sparkle instead of turning into grey boxes.
 */
export const roomLights = () =>
  cached('rooms', () => {
    const n = ROOMS
    const data = new Uint8Array(n * n * 4)
    const share = [0.2, 0.42, 0.7]
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const o = (y * n + x) * 4
        for (let c = 0; c < 3; c++) {
          // whole floors tend to be busy or empty
          const busy = share[c] * (0.35 + 1.3 * hash3(x >> 3, y, 11 + c))
          const lit = hash3(x, y, 21 + c) < busy
          const v = hash3(x, y, 31 + c)
          data[o + c] = (lit ? 0.3 + 0.7 * v * v : 0.018 * v) * 255
        }
        data[o + 3] = hash3(x, y, 41) * 255
      }
    }
    const mips = [{ data, width: n, height: n }]
    let prev = Float32Array.from(data)
    const spread = (f, m, c) => {
      let s = 0
      for (let i = c; i < f.length; i += 4) s += (f[i] - m) ** 2
      return Math.sqrt(s / (f.length / 4))
    }
    const mean = [0, 1, 2, 3].map(c => {
      let s = 0
      for (let i = c; i < prev.length; i += 4) s += prev[i]
      return s / (n * n)
    })
    const first = mean.map((m, c) => spread(prev, m, c))
    for (let k = n >> 1; k >= 1; k >>= 1) {
      const next = new Float32Array(k * k * 4)
      for (let y = 0; y < k; y++) {
        for (let x = 0; x < k; x++) {
          for (let c = 0; c < 4; c++) {
            const a = (y * 2 * k * 2 + x * 2) * 4 + c
            next[(y * k + x) * 4 + c] = (prev[a] + prev[a + 4] + prev[a + k * 8] + prev[a + k * 8 + 4]) / 4
          }
        }
      }
      const out = new Uint8Array(k * k * 4)
      for (let c = 0; c < 4; c++) {
        const gain = k > 2 ? Math.min(12, (first[c] * 0.62) / (spread(next, mean[c], c) || 1)) : 1
        let sum = 0
        for (let i = c; i < next.length; i += 4) sum += out[i] = clamp(mean[c] + (next[i] - mean[c]) * gain, 0, 255)
        const fix = c < 3 ? mean[c] / (sum / (k * k) || 1) : 1
        for (let i = c; i < next.length; i += 4) out[i] = Math.min(255, out[i] * fix)
      }
      mips.push({ data: out, width: k, height: k })
      prev = next
    }
    return { size: n, data, mips, mean: mean.map(v => v / 255) }
  })

// --- facade styles -----------------------------------------------------------------------------
export const FAC = { blank: 0, shop: 1, flat: 2, brick: 3, band: 4, glass: 5, deco: 6, glow: 7, media: 8, deck: 9, shed: 10, gallery: 11, lobby: 12 }
// bay, floor (metres), bays per room, occupancy | window x0 x1 y0 y1 in one bay | light colour
// from .. to (0 cool, 1 warm), gloss, room depth | panes, brightness, wall pattern, relief
const STYLES = [
  [3.2, 3.4, 1, 0, 0, 0, 0, 0, 0, 0, 0.1, 4, 1, 1, 2, 0],
  [4.6, 4.4, 2, 3, 0.03, 0.97, 0.07, 0.72, 0.45, 0.85, 0.5, 6, 3, 1.35, 0, 0.6],
  [3.1, 3.2, 1, 1, 0.17, 0.83, 0.26, 0.84, 0.4, 1, 0.45, 4.2, 2, 1, 0, 0.5],
  [2.35, 3.5, 1, 1, 0.24, 0.76, 0.23, 0.8, 0.45, 1, 0.4, 4.2, 2, 0.95, 1, 0.7],
  [1.6, 3.7, 3, 2, 0, 1, 0.3, 0.88, 0.05, 0.6, 0.6, 9, 1, 0.8, 2, 0.4],
  [1.5, 3.9, 4, 2, 0, 1, 0.06, 0.97, 0, 0.62, 1, 9, 1, 0.66, 5, 0.1],
  [1.9, 3.7, 2, 1, 0.27, 0.73, 0.08, 0.9, 0.25, 0.95, 0.5, 6, 1, 0.95, 4, 0.8],
  [4, 4, 1, 3, 0, 1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 0],
  [4, 4, 1, 3, 0, 1, 0, 1, 0, 1, 0.3, 1, 1, 1, 5, 0],
  [5.6, 3, 24, 3, 0, 1, 0.38, 0.9, 0.3, 0.5, 0, 14, 1, 0.5, 2, 1],
  [6, 8.6, 1, 1, 0.08, 0.92, 0.7, 0.84, 0.2, 0.7, 0.3, 9, 6, 0.8, 3, 0.4],
  [3.5, 2.95, 1, 1, 0, 1, 0.37, 0.95, 0.55, 0.9, 0.2, 1.5, 1, 0.8, 2, 1],
  [3.6, 5.6, 5, 3, 0.02, 0.98, 0.03, 0.8, 0.45, 0.85, 0.8, 11, 1, 1.15, 5, 0.3]
]
export const floorOf = style => STYLES[style][1]

const enc = v => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(Math.sqrt(v) * 255))
const byte = v => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255))
const grow = (a, n) => {
  if (n <= a.length) return a
  const b = new a.constructor(Math.max(n, a.length * 2))
  b.set(a)
  return b
}

/** Axes of a wall from corner a to b, left to right as seen from outside; o points outwards. */
export function facing(a, b) {
  const w = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6
  const ux = (b[0] - a[0]) / w
  const uz = (b[1] - a[1]) / w
  return { a, b, w, ux, uz, nx: -uz, nz: ux, at: (x, o = 0) => [a[0] + ux * x - uz * o, a[1] + uz * x + ux * o] }
}

/**
 * Collects the walls of a whole city in one mesh. Footprints are convex polygons [[x, z], ...]
 * in the order left front, right front, right back, left back as seen from the front.
 */
export class City {
  constructor(vertices = 16384, towers = []) {
    this.nv = 0
    this.ni = 0
    this.pos = new Float32Array(vertices * 3)
    this.uv = new Float32Array(vertices * 2)
    this.nor = new Int8Array(vertices * 4)
    this.kind = new Uint8Array(vertices * 4)
    this.col = new Uint8Array(vertices * 4)
    this.idx = new Uint32Array(vertices * 2)
    /** Rough volumes for the painted panorama. */
    this.towers = towers
  }
  vert(x, y, z, nx, ny, nz, u, v, k, c) {
    const i = this.nv++
    if (i * 3 + 3 > this.pos.length) for (const [key, w] of [['pos', 3], ['uv', 2], ['nor', 4], ['kind', 4], ['col', 4]]) this[key] = grow(this[key], this.nv * w)
    this.pos[i * 3] = x
    this.pos[i * 3 + 1] = y
    this.pos[i * 3 + 2] = z
    this.uv[i * 2] = u
    this.uv[i * 2 + 1] = v
    this.nor[i * 4] = nx * 127
    this.nor[i * 4 + 1] = ny * 127
    this.nor[i * 4 + 2] = nz * 127
    this.kind.set(k, i * 4)
    this.col.set(c, i * 4)
    return i
  }
  tri(a, b, c) {
    this.idx = grow(this.idx, this.ni + 3)
    this.idx[this.ni++] = a
    this.idx[this.ni++] = b
    this.idx[this.ni++] = c
  }
  /** Upright (or leaning) wall from corner a to b, left to right as seen from outside. */
  wall(a, b, y0, y1, o, a1 = a, b1 = b, na = null, nb = null) {
    const style = o.style ?? 0
    const [bay, floor] = STYLES[style]
    const w = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (w < 0.05 || (y1 <= y0 && !Array.isArray(y1))) return
    const n = o.bays ?? Math.max(1, Math.round(w / (o.bay ?? bay)))
    const base = o.base ?? y0
    const k = floor / (o.floor ?? floor)
    const [ya, yb] = Array.isArray(y1) ? y1 : [y1, y1]
    // normal from the lower edge and the lean of the wall
    const ux = (b[0] - a[0]) / w
    const uz = (b[1] - a[1]) / w
    const h = Math.max(ya, yb) - y0
    const lx = (a1[0] + b1[0] - a[0] - b[0]) / 2
    const lz = (a1[1] + b1[1] - a[1] - b[1]) / 2
    const lean = (-uz * lx + ux * lz) / h
    const l = Math.hypot(1, lean)
    const nn = [-uz / l, -lean / l, ux / l]
    const p = na || nn
    const q = nb || nn
    const kind = [style, o.seed ?? 0, o.kind ?? 0, byte((o.lit ?? 1) / 2)]
    const c = o.color || [0.2, 0.2, 0.2]
    const col = [enc(c[0]), enc(c[1]), enc(c[2]), byte(o.power ?? 1)]
    const u = o.u ?? 0
    const i = this.vert(a[0], y0, a[1], p[0], p[1], p[2], u, (y0 - base) * k, kind, col)
    this.vert(b[0], y0, b[1], q[0], q[1], q[2], u + n * bay, (y0 - base) * k, kind, col)
    this.vert(b1[0], yb, b1[1], q[0], q[1], q[2], u + n * bay, (yb - base) * k, kind, col)
    this.vert(a1[0], ya, a1[1], p[0], p[1], p[2], u, (ya - base) * k, kind, col)
    this.tri(i, i + 1, i + 2)
    this.tri(i, i + 2, i + 3)
  }
  /** Horizontal lid. */
  cap(poly, y, o = {}) {
    const c = o.roof || [0.05, 0.052, 0.056]
    const col = [enc(c[0]), enc(c[1]), enc(c[2]), 255]
    const i = this.nv
    for (const [x, z] of poly) this.vert(x, y, z, 0, 1, 0, x, z, [0, o.seed ?? 0, 0, 0], col)
    for (let k = 1; k < poly.length - 1; k++) this.tri(i, i + k, i + k + 1)
  }
  /** Free quad p0 .. p3, counter clockwise from outside, u along p0 p1 and v along p0 p3 in metres. */
  face(p0, p1, p2, p3, o = {}) {
    const e = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]]
    const f = [p3[0] - p0[0], p3[1] - p0[1], p3[2] - p0[2]]
    let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]
    const l = Math.hypot(...n) || 1
    n = n.map(v => v / l)
    const c = o.color || [0.2, 0.2, 0.2]
    const kind = [o.style ?? 0, o.seed ?? 0, o.kind ?? 0, byte((o.lit ?? 1) / 2)]
    const col = [enc(c[0]), enc(c[1]), enc(c[2]), byte(o.power ?? 1)]
    const u0 = o.u ?? 0
    const w = Math.hypot(...e)
    const h = Math.hypot(...f)
    const i = this.vert(...p0, ...n, u0, 0, kind, col)
    this.vert(...p1, ...n, u0 + w, 0, kind, col)
    this.vert(...p2, ...n, u0 + w, h, kind, col)
    this.vert(...p3, ...n, u0, h, kind, col)
    this.tri(i, i + 1, i + 2)
    this.tri(i, i + 2, i + 3)
  }
  /** Box on a wall frame from facing(): x along the wall, o outwards. Skips the hidden back. */
  box(f, x0, x1, y0, y1, o0, o1, o = {}, { top = true, under = false, ends = true, back = false } = {}) {
    const [a, b, c, d] = [f.at(x0, o1), f.at(x1, o1), f.at(x1, o0), f.at(x0, o0)]
    this.wall(a, b, y0, y1, o)
    if (ends) {
      this.wall(b, c, y0, y1, o)
      this.wall(d, a, y0, y1, o)
    }
    if (back) this.wall(c, d, y0, y1, o)
    if (top) this.face([a[0], y1, a[1]], [b[0], y1, b[1]], [c[0], y1, c[1]], [d[0], y1, d[1]], o)
    if (under) this.face([d[0], y0, d[1]], [c[0], y0, c[1]], [b[0], y0, b[1]], [a[0], y0, a[1]], o)
  }
  /**
   * o: { style, color, seed, lit, base, floor, bay, power, kind, sides: [style per edge],
   *      top: polygon at y1, smooth: round walls, roof: colour or false }
   */
  prism(poly, y0, y1, o = {}) {
    const n = poly.length
    const top = o.top || poly
    let na = null
    if (o.smooth) {
      const cx = poly.reduce((s, p) => s + p[0], 0) / n
      const cz = poly.reduce((s, p) => s + p[1], 0) / n
      na = poly.map(([x, z]) => {
        const l = Math.hypot(x - cx, z - cz) || 1
        return [(x - cx) / l, 0, (z - cz) / l]
      })
    }
    let u = 0
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      const side = o.sides?.[i]
      if (side === null) continue
      const s = side !== undefined ? { ...o, style: side } : o
      this.wall(poly[i], poly[j], y0, Array.isArray(y1) ? [y1[i], y1[j]] : y1, na ? { ...s, u } : s, top[i], top[j], na?.[i], na?.[j])
      if (na) u += Math.max(1, Math.round(Math.hypot(poly[j][0] - poly[i][0], poly[j][1] - poly[i][1]) / (o.bay ?? STYLES[o.style ?? 0][0]))) * STYLES[o.style ?? 0][0]
    }
    if (o.roof !== false) {
      if (Array.isArray(y1)) {
        const c = this.nv
        const col = [enc(0.05), enc(0.052), enc(0.056), 255]
        top.forEach(([x, z], i) => this.vert(x, y1[i], z, 0, 1, 0, x, z, [0, 0, 0, 0], col))
        for (let k = 1; k < n - 1; k++) this.tri(c, c + k, c + k + 1)
      } else this.cap(top, y1, o)
    }
    if (o.volume !== false) {
      let x = 0
      let z = 0
      for (const p of poly) {
        x += p[0] / n
        z += p[1] / n
      }
      const r = poly.reduce((m, p) => Math.max(m, Math.hypot(p[0] - x, p[1] - z)), 0)
      this.towers.push({ x, z, r: r * 0.86, y0, y1: Array.isArray(y1) ? Math.max(...y1) : y1, style: o.style ?? 0, seed: o.seed ?? 0, lit: o.lit ?? 1, color: o.color || [0.2, 0.2, 0.2] })
    }
  }
  get triangles() {
    return this.ni / 3
  }
  finish(ctx, material, order = 16) {
    if (!this.ni) return null
    const { THREE } = ctx
    const n = this.nv
    const g = ctx.own(new THREE.BufferGeometry())
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, n * 3), 3))
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv.slice(0, n * 2), 2))
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor.slice(0, n * 4), 4, true))
    g.setAttribute('aKind', new THREE.BufferAttribute(this.kind.slice(0, n * 4), 4, false))
    g.setAttribute('aCol', new THREE.BufferAttribute(this.col.slice(0, n * 4), 4, true))
    g.setIndex(new THREE.BufferAttribute(n < 65536 ? Uint16Array.from(this.idx.subarray(0, this.ni)) : this.idx.slice(0, this.ni), 1))
    g.computeBoundingSphere()
    const mesh = new THREE.Mesh(g, material)
    mesh.name = 'city'
    mesh.matrixAutoUpdate = false
    mesh.renderOrder = order
    ctx.root.add(mesh)
    return mesh
  }
}

// --- light map of the streets ------------------------------------------------------------------
/** Irradiance of all lamps and signs in world coordinates, for everything beside the road. */
export const GLOW_GLSL = /* glsl */ `
uniform sampler2D uAxGlow;  // rgb square root of the irradiance on the ground, a ground height
uniform vec4 uAxGlowP;      // origin x and z, 1 / extent, peak irradiance
uniform vec4 uAxGlowQ;      // lowest ground, range of heights, height of the lamps, unused
vec3 axGlow(vec3 w, vec3 n) {
  vec2 uv = (w.xz + n.xz * 1.6 - uAxGlowP.xy) * uAxGlowP.z;
  vec2 e = abs(uv - 0.5);
  if (max(e.x, e.y) > 0.5) return vec3(0.0);
  vec4 g = texture2D(uAxGlow, uv);
  float h = w.y - uAxGlowQ.x - g.a * uAxGlowQ.y;
  // floors catch the full cone, walls less, ceilings only what the street throws back
  float k = n.y > 0.0 ? mix(0.46, 1.0, n.y) : mix(0.46, 0.2, -n.y);
  k *= mix(1.0, 0.1, smoothstep(uAxGlowQ.z * 0.55, uAxGlowQ.z * 1.7, h)) * exp(-max(h - uAxGlowQ.z, 0.0) * 0.07);
  return g.rgb * g.rgb * uAxGlowP.w * k * smoothstep(0.5, 0.47, max(e.x, e.y));
}
`
/**
 * lights: [{ x, y, z, power, color, k, reach }] with irradiance = power cos^k / d^2.
 * level(x, z) returns the ground height.
 */
export function createGlow(ctx, { x0, z0, span, size = 1024, lights, level, lampHeight = 9, gain = 1 }) {
  const { u } = ctx
  const map = new Float32Array(size * size * 3)
  const cell = span / size
  for (const l of lights) {
    const reach = l.reach ?? 24
    const n = Math.ceil(reach / cell)
    const cx = (l.x - x0) / cell - 0.5
    const cz = (l.z - z0) / cell - 0.5
    const h2 = l.y * l.y
    const k = l.k ?? 2
    for (let j = Math.max(0, Math.ceil(cz - n)); j <= Math.min(size - 1, cz + n); j++) {
      for (let i = Math.max(0, Math.ceil(cx - n)); i <= Math.min(size - 1, cx + n); i++) {
        const r2 = ((i - cx) ** 2 + (j - cz) ** 2) * cell * cell
        const edge = 1 - r2 / (reach * reach)
        if (edge <= 0) continue
        const d2 = r2 + h2
        const e = ((l.power * Math.pow(h2 / d2, k / 2)) / d2) * Math.min(1, edge * 2.5)
        const o = (j * size + i) * 3
        map[o] += e * l.color[0]
        map[o + 1] += e * l.color[1]
        map[o + 2] += e * l.color[2]
      }
    }
  }
  // ground heights on a coarse grid
  const G = 65
  const heights = new Float32Array(G * G)
  let lo = Infinity
  let hi = -Infinity
  for (let j = 0; j < G; j++) {
    for (let i = 0; i < G; i++) {
      const h = level(x0 + (i / (G - 1)) * span, z0 + (j / (G - 1)) * span)
      heights[j * G + i] = h
      lo = Math.min(lo, h)
      hi = Math.max(hi, h)
    }
  }
  const range = Math.max(hi - lo, 1)
  let peak = 1e-6
  for (let i = 0; i < map.length; i++) if (map[i] > peak) peak = map[i]
  // a few hot spots below signs must not waste the precision of the rest
  const sample = []
  for (let i = 0; i < map.length; i += 97) if (map[i] > peak * 0.002) sample.push(map[i])
  sample.sort((a, b) => a - b)
  peak = Math.min(peak, (sample[Math.floor(sample.length * 0.995)] || peak) * 1.6)
  const data = new Uint8Array(size * size * 4)
  const inv = 1 / peak
  for (let j = 0; j < size; j++) {
    const v = ((j + 0.5) / size) * (G - 1)
    const b = v | 0
    const tv = v - b
    for (let i = 0; i < size; i++) {
      const q = (j * size + i) * 3
      const o = (j * size + i) * 4
      for (let c = 0; c < 3; c++) data[o + c] = Math.min(255, Math.sqrt(map[q + c] * inv) * 255 + 0.5)
      const w = ((i + 0.5) / size) * (G - 1)
      const a = w | 0
      const tu = w - a
      const p = b * G + a
      const h = (heights[p] * (1 - tu) + heights[p + 1] * tu) * (1 - tv) + (heights[p + G] * (1 - tu) + heights[p + G + 1] * tu) * tv
      data[o + 3] = ((h - lo) / range) * 255 + 0.5
    }
  }
  glowUniforms(ctx)
  u.uAxGlow.value = ctx.texture(data, size, size, { clamp: true, mipmaps: false })
  u.uAxGlowP.value.set(x0, z0, 1 / span, peak * gain)
  u.uAxGlowQ.value.set(lo, range, lampHeight, 0)
  return { peak }
}
/** The light map belongs to the shared uniforms, materials may be created before it is baked. */
export function glowUniforms(ctx) {
  const { THREE, u } = ctx
  u.uAxGlow ??= { value: null }
  u.uAxGlowP ??= { value: new THREE.Vector4() }
  u.uAxGlowQ ??= { value: new THREE.Vector4(0, 1, 9, 0) }
  return { uAxGlow: u.uAxGlow, uAxGlowP: u.uAxGlowP, uAxGlowQ: u.uAxGlowQ }
}

// --- window shader -----------------------------------------------------------------------------
const VERT = /* glsl */ `
attribute vec4 aKind, aCol;
varying vec4 vCol;
varying vec2 vUv;
varying vec3 vN;
flat varying ivec4 vKind;
void main() {
  vAxW = position;
  vCol = aCol;
  vUv = uv;
  vN = normal;
  vKind = ivec4(aKind + 0.5);
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  axFar();
}`

export const PANORAMA = /* glsl */ `
uniform sampler2D uAxEnv;
uniform float uAxEnvGain;
vec3 axPanorama(vec3 r) {
  return textureLod(uAxEnv, vec2(atan(r.z, r.x) * 0.15915494 + 0.5, asin(clamp(r.y, -1.0, 1.0)) * 0.31830989 + 0.5), 0.0).rgb * uAxEnvGain;
}
`

const FRAG = /* glsl */ `
varying vec4 vCol;
varying vec2 vUv;
varying vec3 vN;
flat varying ivec4 vKind; // style, seed, variant, light level
uniform sampler2D uRooms;
uniform vec4 uSA[${STYLES.length}], uSB[${STYLES.length}], uSC[${STYLES.length}], uSD[${STYLES.length}];
${PANORAMA}
${GLOW_GLSL}
// box filtered pulse train, 1 between a and b of every unit
float pulse(float x, float a, float b, float w) {
  vec2 e = vec2(x - 0.5 * w, x + 0.5 * w);
  vec2 i = floor(e) * (b - a) + clamp(fract(e) - a, 0.0, b - a);
  return clamp((i.y - i.x) / w, 0.0, 1.0);
}
vec3 lampTint(float k) {
  return k < 0.5 ? mix(vec3(0.60, 0.80, 1.06), vec3(1.0, 0.86, 0.66), k * 2.0) : mix(vec3(1.0, 0.86, 0.66), vec3(1.05, 0.56, 0.20), k * 2.0 - 1.0);
}
vec4 cellHash(vec2 p) { return textureLod(uAxNoise, (floor(p) + 0.5) / 256.0, 0.0); }
#ifdef INSIDE
// what the eye meets behind the glass: a box room with lamps, shelves, desks or doors
float slab(float x, float a, float b, float w) { return clamp((x - a) / w + 0.5, 0.0, 1.0) * clamp((b - x) / w + 0.5, 0.0, 1.0); }
vec3 inside(int st, vec2 p, vec3 d, vec3 R, vec2 id, vec4 r, float soft) {
  d = vec3(abs(d.x) < 1e-3 ? 1e-3 : d.x, abs(d.y) < 1e-3 ? 1e-3 : d.y, max(d.z, 0.02));
  vec3 q = vec3(p, 0.0);
  vec3 k = (vec3(d.x > 0.0 ? R.x : 0.0, d.y > 0.0 ? R.y : 0.0, R.z) - q) / d;
  float t = min(k.x, min(k.y, k.z));
  vec3 h = q + d * t;
  bool back = t == k.z, side = !back && t == k.x;
  float deep = h.z / R.z;
  vec3 c = vec3(0.62);
  vec2 s = vec2(back ? h.x : h.z, h.y);
  if (st == ${FAC.shop} || st == ${FAC.lobby}) {
    // calm rooms in warm light: few large shapes, colour only as an accent
    bool lobby = st == ${FAC.lobby};
    float w = 0.02 + soft * (1.0 + h.z * 0.5);
    float use = fract(r.a * 5.3 + id.x * 0.37);
    vec3 accent = 0.5 + 0.5 * cos(6.2832 * (r.a * 3.1 + vec3(0.0, 0.33, 0.67)));
    if (back || side) {
      c = vec3(0.50, 0.44, 0.36) * (0.4 + 0.6 * smoothstep(0.2, 3.0, h.y));
      if (lobby) {
        // panelled wall with a glowing niche
        c = vec3(0.50, 0.38, 0.26) * (0.62 + 0.3 * slab(fract(s.x / 1.8), 0.03, 0.97, w / 1.8));
        c += vec3(1.0, 0.75, 0.45) * exp(-abs(h.y - 3.0) * 4.0) * 0.7;
      } else if (use < 0.42) {
        // shelves: dark boards, goods in groups of one muted tone, light from above each row
        float q = (h.y - 0.3) / 0.56;
        float f = fract(q);
        float n = cellHash(vec2(floor(s.x / 1.15), floor(q)) + id * 7.0).a;
        float goods = slab(f, 0.06, 0.38 + 0.4 * n, w / 0.56) * step(0.0, q) * step(q, 4.0);
        c *= mix(1.0, 0.5 + 0.7 * f, step(0.0, q) * step(q, 4.0));
        c = mix(c, mix(vec3(0.17, 0.12, 0.08), accent * 0.3, 0.3) * (0.5 + n), goods * 0.85);
        c *= 1.0 - 0.75 * slab(f, -0.1, 0.07, w / 0.56) * step(h.y, 2.6);
      } else if (use < 0.76) {
        // kitchen or bar: dark counter, tiled wall, back lit menu above
        c *= 0.55;
        c = mix(c, vec3(0.075, 0.05, 0.034), slab(h.y, -1.0, 1.08, w));
        c += vec3(1.0, 0.7, 0.4) * 0.5 * slab(h.y, 1.08, 1.15, w);
        float board = slab(h.y, 2.05, 2.75, w) * slab(abs(fract(s.x / 3.2) - 0.5), -1.0, 0.44, w / 3.2);
        float line = slab(fract((h.y - 2.05) / 0.175), 0.3, 0.62, w / 0.175) * slab(fract(s.x / 1.07), 0.12, 0.8, w / 1.07);
        c = mix(c, vec3(1.25, 1.08, 0.82) * (1.0 - 0.6 * line * (1.0 - smoothstep(0.04, 0.1, w))), board);
      } else {
        // boutique: washed wall with one large panel
        float panel = slab(abs(fract(s.x / 4.6) - 0.5) * 4.6, -1.0, 0.95, w) * slab(h.y, 0.75, 2.45, w);
        c = mix(c * 1.15, mix(vec3(0.3), accent, 0.55) * 0.5, panel);
      }
    } else if (d.y > 0.0) {
      vec2 g = abs(fract(h.xz / vec2(1.6, 2.0)) - 0.5) * vec2(1.6, 2.0);
      c = vec3(0.17, 0.15, 0.13) + vec3(1.0, 0.88, 0.7) * 1.7 * (1.0 - smoothstep(0.12 - w, 0.17 + w, length(g)));
    } else c = vec3(0.24, 0.2, 0.16) * (1.0 - 0.5 * deep);
    // dark figures and display tables between the window and the room
    float z = 0.75 + 0.6 * fract(r.a * 11.0);
    if (h.z > z) {
      vec2 m = p + d.xy / d.z * z;
      float n = cellHash(vec2(floor(m.x / 1.55) + id.x * 7.0, id.y + 5.0)).a;
      vec2 e = vec2((fract(m.x / 1.55) - 0.5) * 1.55 + (n - 0.5) * 0.5, m.y);
      float v = 0.02 + soft * 1.4;
      if (n > 0.6) {
        float body = slab(abs(e.x), -1.0, 0.13 + 0.09 * smoothstep(1.5, 1.32, e.y) - 0.05 * smoothstep(0.9, 0.2, e.y), v) * slab(e.y, -1.0, 1.5, v);
        body = max(body, 1.0 - smoothstep(0.1 - v, 0.12 + v, length(e - vec2(0.0, 1.64))));
        c *= 1.0 - 0.9 * body;
      } else if (n < 0.34 && !lobby) {
        c *= 1.0 - 0.82 * slab(abs(e.x), -1.0, 0.62, v) * slab(e.y, -1.0, 0.84, v);
        c = mix(c, accent * 0.32, slab(abs(e.x), -1.0, 0.4, v) * slab(e.y, 0.84, 1.06 + n * 0.5, v) * 0.7);
      }
    }
    c *= 1.0 - 0.25 * deep;
  } else if (st == ${FAC.gallery}) {
    // open access corridor: doors, small windows and a lamp per flat
    float x = fract(h.x / 3.5);
    float door = step(abs(x - 0.24), 0.13) * step(h.y, 2.1);
    float win = step(abs(x - 0.66), 0.17) * step(abs(h.y - 1.5), 0.5);
    c = vec3(0.42, 0.40, 0.36);
    if (back) c = mix(mix(c, vec3(0.10, 0.16, 0.18), door), vec3(1.0, 0.75, 0.45) * (0.05 + r.g * 1.6), win);
    c += vec3(1.0, 0.85, 0.6) * exp(-length(vec2((x - 0.45) * 3.5, h.y - 2.3)) * 2.2) * 1.5;
    c *= 0.55 + 0.45 * smoothstep(0.0, 2.2, h.y);
  } else if (st == ${FAC.deck}) {
    c = vec3(0.2) * (0.5 + 0.5 * smoothstep(0.0, 2.5, h.y));
    if (!back && d.y > 0.0) c = vec3(0.22) + 3.2 * step(abs(fract(h.x / 5.6) - 0.5), 0.02) * step(abs(fract(h.z / 5.0) - 0.5), 0.2);
    else if (back) c *= 0.7;
    // parked cars as dark lumps
    float w = cellHash(vec2(floor(h.x / 2.7), id.y * 3.0)).a;
    if (h.y < 1.35 * step(0.4, w)) c *= 0.3;
  } else if (st == ${FAC.flat} || st == ${FAC.brick}) {
    if (back || side) {
      c = mix(vec3(0.62, 0.54, 0.44), vec3(0.46, 0.52, 0.54), step(0.6, fract(r.a * 9.0)));
      // cupboards and pictures
      vec4 n = cellHash(vec2(s.x / 0.8, s.y / 1.1) + id * 13.0);
      c *= 0.65 + 0.5 * step(0.45, n.a) * step(s.y, 2.0) + 0.3 * n.r;
    } else c = d.y > 0.0 ? vec3(0.82) : vec3(0.24);
    vec2 l = h.xz - R.xz * vec2(0.5, 0.55);
    c *= 0.55 + 0.9 * exp(-dot(l, l) * 0.22) * (0.4 + 0.6 * h.y / R.y);
  } else {
    // offices: ceiling grid, distant wall, rows of desks with screens
    if (!back && !side && d.y > 0.0) {
      vec2 g = abs(fract(h.xz / vec2(1.5, 2.4)) - 0.5);
      c = vec3(0.42) + 2.1 * step(g.x, 0.12) * step(g.y, 0.32);
    } else if (back || side) {
      vec4 n = cellHash(vec2(s.x / 1.5, 1.0) + id * 5.0);
      c = vec3(0.5) * (0.6 + 0.6 * n.a);
      if (s.y < 1.25) c = mix(c * 0.4, vec3(0.35, 0.55, 0.8), step(0.7, cellHash(vec2(s.x / 0.7, 3.0) + id).a) * step(0.8, s.y));
    } else c = vec3(0.16);
    c *= 1.0 - 0.45 * deep;
  }
  return c;
}
#endif
void main() {
  int st = vKind.x;
  vec3 N = normalize(vN);
  vec3 toEye = cameraPosition - vAxW;
  float dist = length(toEye);
  vec3 v = toEye / dist;
  vec3 wall = vCol.rgb * vCol.rgb;
  float E = 1.0 / uAxGrade.x; // lamps are given as seen on the screen
  vec3 c;
  if (st == ${FAC.glow}) {
    // luminous edges, crowns and signs without lettering
    float k = 1.0;
    if (vKind.z == 1) k = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(vUv.y * 0.16 - uAxTime * 1.6 + float(vKind.y)), 3.0);
    else if (vKind.z == 2) k = 0.55 + 0.45 * sin(uAxTime * 0.9 + float(vKind.y) * 0.4);
    else if (vKind.z == 3) k = step(0.5, fract(uAxTime * 0.45 + float(vKind.y) * 0.13));
    c = wall * vCol.a * 6.0 * k * E;
    gl_FragColor = vec4(axTone(axFog(c, vAxW)), 1.0);
    #include <colorspace_fragment>
    return;
  }
  vec4 A = uSA[st], B = uSB[st], C = uSC[st], D = uSD[st];
  vec2 g = vUv / A.xy;
  vec2 w = max(fwidth(g), 1e-4);
  float px = max(w.x * A.x, w.y * A.y); // metres per pixel
  vec4 grime = texture2D(uAxNoise, vUv * 0.021 + vAxW.xz * 0.0013 + float(vKind.y) * 0.17);
  float vert = step(abs(N.y), 0.5);
  float win = pulse(g.x, B.x, B.y, w.x) * pulse(g.y, B.z, B.w, w.y) * vert;
  if (B.y >= 1.0) win = pulse(g.y, B.z, B.w, w.y) * vert;
  if (B.y <= 0.0) win = 0.0;

  // --- the room behind this window
  vec2 room = vec2(g.x / A.z, g.y);
  vec2 rw = fwidth(room);
  float small = clamp(max(rw.x, rw.y) * 1.2 - 0.2, 0.0, 1.0);
  vec2 id = floor(room);
  vec2 shift = vec2(float(vKind.y) * 37.0, float(vKind.y) * 11.0 + float(st) * 5.0);
  vec4 r = textureGrad(uRooms, (mix(id + 0.5, room, small) + shift) / ${ROOMS}.0, dFdx(room) / ${ROOMS}.0, dFdy(room) / ${ROOMS}.0);
  int occ = int(A.w + 0.5);
  float lit = occ == 0 ? r.r : occ == 1 ? r.g : occ == 2 ? r.b : max(max(r.r, r.g), max(r.b, 0.1));
  bool office = st == ${FAC.band} || st == ${FAC.glass};
  if (office) lit = mix(lit, 0.6 * smoothstep(0.04, 0.4, lit), 0.6);
  lit *= float(vKind.w) / 127.5;
  // a house buys its lamps in one colour, flats are more personal
  vec3 tint = lampTint(mix(C.x, C.y, mix(fract(float(vKind.y) * 0.618 + 0.3), r.a, office ? 0.22 : 0.65)));
  // the odd violet, green or red room
  float odd = fract(r.a * 23.7);
  if (small < 0.5 && odd > 0.93 && (st == ${FAC.flat} || st == ${FAC.brick})) tint = odd > 0.977 ? vec3(1.0, 0.16, 0.72) : odd > 0.953 ? vec3(0.18, 0.75, 1.0) : vec3(0.75, 0.25, 1.0);

  vec3 glow = tint * lit * D.y;
  vec2 f = fract(g);
  if (office) {
    // blinds and lamps differ from bay to bay, ceilings are brighter than desks
    glow *= mix(0.78 + 0.5 * cellHash(floor(g) + shift).b, 1.0, smoothstep(0.35, 0.8, w.x));
    glow *= mix(0.62 + 0.72 * smoothstep(B.z, B.w, f.y), 1.0, smoothstep(0.25, 0.6, w.y));
  }
  float bars = 0.0;
  float near_ = 1.0 - smoothstep(0.05, 0.13, px);
  float grid = 1.0 - smoothstep(0.35, 0.7, px);
  float shut = 0.0;
  if (grid > 0.0 && win > 0.0) {
    // panes and frames
    vec2 span = vec2(max(B.y - B.x, 1e-3), max(B.w - B.z, 1e-3));
    vec2 m = (f - B.xz) / span * vec2(D.x, st == ${FAC.brick} ? 2.0 : 1.0);
    vec2 mw = w / span * vec2(D.x, 1.0);
    vec2 bar = (office ? vec2(0.07, 0.05) : vec2(0.045, 0.05)) / (A.xy * span) * vec2(D.x, 1.0);
    bars = max(1.0 - pulse(m.x, bar.x, 1.0 - bar.x, mw.x), 1.0 - pulse(m.y, bar.y, 1.0 - bar.y, mw.y));
    #ifdef INSIDE
    if (near_ > 0.0) {
      vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), N));
      vec3 d = vec3(dot(-v, T), -v.y, max(dot(v, N), 0.02));
      vec3 R = vec3(A.x * A.z, A.y, C.w);
      vec3 scene = inside(st, fract(room) * R.xy, d, R, id + shift, r, px);
      if (st == ${FAC.shop}) {
        // a few posters on the glass
        float n = cellHash(vec2(floor(g.x * D.x), 9.0) + shift).a;
        vec2 e = vec2(fract(g.x * D.x), f.y);
        scene = mix(scene, mix(vec3(0.34, 0.3, 0.25), vec3(0.12, 0.1, 0.1), step(0.9, n)), step(0.8, n) * slab(e.x, 0.24, 0.78, mw.x) * slab(e.y, 0.26, 0.5, w.y));
      }
      if (st == ${FAC.flat} || st == ${FAC.brick}) {
        // curtains and blinds
        float cu = fract(r.a * 7.3);
        float drawn = step(0.45, cu) * step(f.x * 0.9, (cu - 0.3) * 1.5);
        scene = mix(scene, vec3(0.62, 0.55, 0.46) * (0.75 + 0.25 * sin(vUv.x * 46.0 + sin(vUv.x * 9.0) * 2.0)), drawn * 0.85);
      }
      glow = mix(glow * 0.62, glow * scene * 1.15, near_);
    } else glow *= 0.62;
    #else
      glow *= 0.62;
    #endif
    if (st == ${FAC.shop}) shut = step(lit, 0.16);
  } else glow *= 0.62;
  // dark strips between the storeys of glass towers
  float glass = win;
  if (st == ${FAC.glass}) glow *= mix(0.8, 0.12 + 0.88 * smoothstep(0.24 - w.y, 0.26 + w.y, f.y), clamp(1.4 - w.y * 2.0, 0.0, 1.0));

  // --- wall ----------------------------------------------------------------------------------
  int pat = int(D.z + 0.5);
  vec3 alb = wall * (0.72 + grime.r * 0.5);
  float fine = 1.0 - smoothstep(0.03, 0.12, px);
  if (pat == 1) {
    vec2 b = vUv / vec2(0.26, 0.085);
    b.x += 0.5 * mod(floor(b.y), 2.0);
    vec2 e = abs(fract(b) - 0.5);
    float joint = max(smoothstep(0.42, 0.48, e.x), smoothstep(0.36, 0.46, e.y));
    alb *= mix(1.0, (0.7 + 0.6 * cellHash(b).a) * (1.0 - joint * 0.4), fine);
  } else if (pat == 3) {
    alb *= 1.0 - 0.4 * (1.0 - smoothstep(0.02, 0.12, px)) * pow(abs(fract(vUv.x / 0.3) - 0.5) * 2.0, 3.0);
  } else if (pat == 2 || pat == 4) {
    vec2 e = pat == 2 ? abs(fract(g * vec2(0.5, 1.0) + vec2(0.0, 0.06)) - 0.5) * A.xy * vec2(2.0, 1.0) : abs(fract(vUv / vec2(1.2, 0.62)) - 0.5) * vec2(1.2, 0.62);
    vec2 lim = pat == 2 ? A.xy * vec2(1.0, 0.5) : vec2(0.6, 0.31);
    float seam = max(smoothstep(lim.x - 0.03 - px, lim.x - 0.01, e.x), smoothstep(lim.y - 0.03 - px, lim.y - 0.01, e.y));
    alb *= 1.0 - 0.45 * seam * fine;
  }
  // streaks below the sills
  alb *= 1.0 - 0.3 * smoothstep(0.5, 0.8, texture2D(uAxNoise, vec2(vUv.x * 0.13, vUv.y * 0.009)).r) * vert;
  float high = smoothstep(0.0, 60.0, vAxW.y - uAxGlowQ.x);
  float ao = mix(0.5, 1.0, high);
  // recessed windows: shade above, a lit sill below
  float rim = D.w * vert * (1.0 - smoothstep(0.15, 0.5, w.y));
  ao *= 1.0 - 0.45 * rim * smoothstep(0.0, 0.1, B.z - f.y) * step(f.y, B.z) * step(f.y, B.z - 0.03);
  vec3 lamp = axGlow(vAxW, N);
  float ndl = max(dot(N, uAxSun), 0.0);
  float sun = ndl * smoothstep(12.0, 55.0, vAxW.y - uAxGlowQ.x);
  c = alb * (axAmbient(N) * ao + lamp * 0.31831 + uAxSunCol * sun * 0.31831);
  // light leaving the windows brushes the wall around them
  if (st > 1) c += alb * tint * lit * D.y * E * 0.22 * step(0.001, B.y) * vert;
  if (vKind.z > 0 && vert > 0.5) {
    // floodlit bases and tops
    float up = vKind.z == 1 ? exp(-vUv.y * 0.055) : vKind.z == 2 ? exp(-vUv.y * 0.03) : 0.0;
    vec3 wash = vKind.z == 1 ? vec3(1.0, 0.66, 0.36) : mix(vec3(0.15, 0.6, 1.0), vec3(1.0, 0.2, 0.7), step(0.5, fract(float(vKind.y) * 0.37)));
    c += alb * wash * up * 2.4 * E * (1.0 - win);
  }
  // --- glass ---------------------------------------------------------------------------------
  if (win > 0.0) {
    vec3 n = N;
    vec2 pane = floor(vec2(g.x * D.x, g.y));
    n.xz += (cellHash(pane + shift).rg - 0.5) * 0.03 * (1.0 - smoothstep(0.05, 0.3, px));
    vec3 q = reflect(-v, normalize(n));
    float nv = clamp(dot(N, v), 0.0, 1.0);
    float F = mix(0.04, 0.12, C.z) + mix(0.5, 0.85, C.z) * pow(1.0 - nv, 5.0);
    // the painted skyline is too coarse for a mirror: the sky above it and a band of haze
    float up_ = max(q.y, 0.0);
    vec3 mirror = (axPanorama(normalize(vec3(q.x, up_ + 0.36, q.z))) + axAmbient(vec3(N.x, 0.0, N.z)) * 0.55 * exp(-up_ * 5.0)) * mix(0.5, 1.0, high);
    vec3 pane_ = mirror * F + vec3(0.004) * axAmbient(N);
    if (st == ${FAC.gallery} || st == ${FAC.deck}) pane_ = vec3(0.0);
    pane_ += glow * E * (1.0 - F);
    if (st == ${FAC.media}) {
      // led facade: broad waves of colour on a coarse pixel grid
      vec2 cell = vUv / 0.8;
      vec2 e = floor(cell);
      float z = sin(e.x * 0.11 + uAxTime * 0.5 + float(vKind.y)) + sin(e.y * 0.09 - uAxTime * 0.8) + sin((e.x + e.y) * 0.05 + uAxTime * 0.33);
      float pick = fract(float(vKind.y) * 0.37);
      vec3 ha = pick < 0.34 ? vec3(1.0, 0.10, 0.55) : pick < 0.67 ? vec3(0.05, 0.75, 1.0) : vec3(1.0, 0.42, 0.06);
      vec3 hb = pick < 0.34 ? vec3(0.16, 0.12, 1.0) : pick < 0.67 ? vec3(0.42, 0.10, 0.95) : vec3(0.85, 0.05, 0.42);
      vec3 hue = mix(ha, hb, 0.5 + 0.5 * sin(z * 1.1 + vUv.y * 0.03));
      float dot_ = mix(pulse(cell.x, 0.15, 0.85, fwidth(cell.x)) * pulse(cell.y, 0.15, 0.85, fwidth(cell.y)), 0.5, smoothstep(0.3, 1.0, px));
      pane_ = hue * (0.10 + 0.55 * smoothstep(-0.8, 2.4, z)) * dot_ * E * float(vKind.w) / 127.5 + mirror * F * 0.5;
    }
    vec3 frame = alb * 0.5 * (axAmbient(N) * ao + lamp * 0.31831) + glow * E * 0.03;
    if (shut > 0.5) {
      float rib = abs(fract(vUv.y / 0.11) - 0.5) * 2.0;
      pane_ = vec3(0.16, 0.165, 0.17) * (0.55 + 0.5 * rib * fine) * (0.8 + grime.g * 0.4) * (axAmbient(N) * ao + lamp * 0.31831);
    }
    c = mix(c, mix(pane_, frame, bars * grid), glass);
  }
  #ifdef AX_HEAD
    if (dist < 90.0) {
      vec3 l;
      float q = axHead(0, vAxW, l);
      c += mix(alb, vec3(0.02), win) * q * max(dot(N, l), 0.0) * 0.31831;
    }
  #endif
  gl_FragColor = vec4(axTone(axFog(c, vAxW)), 1.0);
  #include <colorspace_fragment>
}`

export function facadeMaterial(ctx) {
  const { THREE } = ctx
  const rooms = roomLights()
  const t = ctx.texture(rooms.data, rooms.size, rooms.size, { aniso: Math.min(8, ctx.quality.tier.aniso), mipmaps: false })
  t.mipmaps = rooms.mips
  t.minFilter = THREE.LinearMipmapLinearFilter
  const row = k => ({ value: STYLES.map(s => new THREE.Vector4(...s.slice(k, k + 4))) })
  return ctx.own(
    shaderMaterial(ctx, {
      head: true,
      uniforms: { uRooms: { value: t }, uSA: row(0), uSB: row(4), uSC: row(8), uSD: { value: STYLES.map(s => new THREE.Vector4(s[12], s[13], s[14], s[15])) } },
      defines: ctx.quality.tier.water > 0 ? { INSIDE: 1 } : {},
      vertex: VERT,
      fragment: FRAG
    })
  )
}

// --- strip of the street walls -----------------------------------------------------------------
export const STRIP = { rows: 32, bend: 14 }
/** Same light colours as lampTint in the window shader. */
const tintOf = k => (k < 0.5 ? [lerp(0.6, 1, k * 2), lerp(0.8, 0.86, k * 2), lerp(1.06, 0.66, k * 2)] : [lerp(1, 1.05, k * 2 - 1), lerp(0.86, 0.56, k * 2 - 1), lerp(0.66, 0.2, k * 2 - 1)])
const rowOf = y => (Math.max(y, 0) / (Math.max(y, 0) + STRIP.bend)) * STRIP.rows

/**
 * Emission of everything that stands along the course, one layer for the left and one for the
 * right side: x runs along the course, y is the height above the road on a hyperbolic scale.
 */
export class Strip {
  constructor(path) {
    this.path = path
    this.width = clamp(2 ** Math.ceil(Math.log2(path.length / 0.7)), 512, 4096)
    this.light = [0, 1].map(() => new Float32Array(this.width * STRIP.rows * 3))
    this.cover = [0, 1].map(() => new Float32Array(this.width * STRIP.rows))
  }
  each(side, s0, s1, y0, y1, fn) {
    const { width: W, path } = this
    const k = W / path.length
    const a = s0 * k
    const b = Math.max(s1 * k, a + 0.02)
    const r0 = rowOf(y0)
    const r1 = Math.max(rowOf(y1), r0 + 0.02)
    const layer = side > 0 ? 1 : 0
    for (let j = Math.max(0, Math.floor(r0)); j < Math.min(STRIP.rows, Math.ceil(r1)); j++) {
      const wy = Math.min(r1, j + 1) - Math.max(r0, j)
      for (let i = Math.floor(a); i < Math.ceil(b); i++) {
        let q = i
        if (path.closed) q = ((i % W) + W) % W
        else if (i < 0 || i >= W) continue
        fn(layer, j * W + q, wy * (Math.min(b, i + 1) - Math.max(a, i)))
      }
    }
  }
  /**
   * Adds a light in screen units. Tubes and screens are far brighter than a display can show, so
   * they get a multiple of that: without it no wet street would mirror them as a streak.
   */
  add(side, s0, s1, y0, y1, color, gain = 1, boost = 4) {
    gain *= boost
    this.each(side, s0, s1, y0, y1, (l, o, w) => {
      const m = this.light[l]
      for (let c = 0; c < 3; c++) m[o * 3 + c] += color[c] * gain * w
    })
  }
  /** Lit rooms of one wall between two course positions, sa at its left end seen from the road. */
  windows(side, sa, sb, y0, y1, o, gain = 1) {
    const S = STYLES[o.style]
    const rooms = roomLights()
    const w = Math.abs(sb - sa)
    const bays = Math.max(1, Math.round(w / S[0]))
    const n = Math.ceil(bays / S[2])
    const occ = Math.min(2, S[3])
    const seed = o.seed ?? 0
    const lit = (o.lit ?? 1) * S[13] * 0.62 * (S[5] - S[4]) * gain
    for (let j = 0, y = y0; y + S[1] * 0.6 < y1 && y - y0 < 64; j++, y += S[1]) {
      for (let i = 0; i < n; i++) {
        const q = (((j + seed * 11 + o.style * 5) & 255) * 256 + ((i + seed * 37) & 255)) * 4
        const l = (S[3] === 3 ? Math.max(rooms.data[q], rooms.data[q + 1], rooms.data[q + 2], 26) : rooms.data[q + occ]) / 255
        if (l < 0.05) continue
        const a = lerp(sa, sb, (i * S[2]) / bays)
        const b = lerp(sa, sb, Math.min(1, ((i + 1) * S[2]) / bays))
        this.add(side, Math.min(a, b), Math.max(a, b), y + S[1] * S[6], y + S[1] * S[7], tintOf(lerp(S[8], S[9], rooms.data[q + 3] / 255)), l * lit, 1)
      }
    }
  }
  /** Marks a stretch as built up to a height: no sky is mirrored from there. */
  block(side, s0, s1, top) {
    this.each(side, s0, s1, 0, top, (l, o, w) => {
      this.cover[l][o] = Math.min(1, this.cover[l][o] + w)
    })
  }
  finish(ctx, { wall, gain = 1, peak = 9 }) {
    const { THREE, u } = ctx
    const n = this.width * STRIP.rows
    const data = new Uint8Array(n * 4 * 2)
    // linear light to sRGB through a table over the square root
    const table = Uint8Array.from({ length: 1025 }, (_, i) => {
      const x = (i / 1024) ** 2
      return Math.round(255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055))
    })
    for (let l = 0; l < 2; l++) {
      const m = this.light[l]
      const c = this.cover[l]
      for (let i = 0; i < n; i++) {
        const o = (l * n + i) * 4
        for (let q = 0; q < 3; q++) data[o + q] = table[(Math.sqrt(sat(m[i * 3 + q] / peak)) * 1024) | 0]
        data[o + 3] = c[i] * 255
      }
    }
    u.uAxFacade = {
      value: ctx.texture(data, this.width, STRIP.rows, { depth: 2, srgb: true, wrapS: this.path.closed ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping })
    }
    u.uAxFacadeP = { value: new THREE.Vector4(1 / this.path.length, wall, gain * peak, STRIP.bend) }
    this.light = this.cover = null
  }
}

/**
 * Reflections of a wet street. Every lobe is a narrow ellipse: upright light sources are smeared
 * far up and down but hardly sideways, exactly as on real asphalt at night.
 */
export const MIRROR = /* glsl */ `
#ifndef AX_PANORAMA
#define AX_PANORAMA
${PANORAMA}
#endif
uniform highp sampler2DArray uAxFacade; // left and right street wall: emission, cover
uniform vec4 uAxFacadeP; // 1 / length, distance of the walls, gain, bend of the height scale
uniform vec4 uMirL;      // street lamps: period, height, lateral distance, radiance
uniform vec4 uMirU;      // underpass: start, end, lateral distance of the light lines, height
uniform vec4 uMirB;      // crash barrier: lateral distance, height of the top, of the light line, radiance
uniform vec3 uMirUCol;
uniform vec4 uMirS[MIRROR_SPOTS]; // large lights ahead: position, half width
uniform vec4 uMirC[MIRROR_SPOTS]; // colour, half height
float axBell(float x) { return exp(-min(x * x, 40.0)); }
/** Light of one street wall at the hit point; taps along the height smear upright lights. */
vec4 axWall(float side, float s, vec3 d, float t, float a, float el, float hd, out float y) {
  y = d.y * t;
  float bow = uAxFacadeP.w;
  float run = a * t * 2.0 + 0.2;
  float across = t * (a * el * 1.3 + 0.0025) / max(abs(d.z) / hd, 0.07);
  float size = float(textureSize(uAxFacade, 0).x);
  vec4 f = vec4(0.0);
  float sum = 0.0;
  for (int i = -MIRROR_TAPS; i <= MIRROR_TAPS; i++) {
    float k = float(i) / float(MIRROR_TAPS);
    float h = y + (k + 0.6 * k * abs(k)) * run;
    float w = exp(-k * k * 1.9) * (h < 0.0 ? 0.35 : 1.0);
    h = abs(h);
    // the mip level covers the gap between two taps and the width of the lobe
    float lod = log2(max(max(run * (0.8 + 0.8 * abs(k)) / float(MIRROR_TAPS) * bow * ${STRIP.rows}.0 / ((h + bow) * (h + bow)), across * uAxFacadeP.x * size), 1.0));
    f += textureLod(uAxFacade, vec3(s * uAxFacadeP.x, h / (h + bow), side > 0.0 ? 1.0 : 0.0), lod) * w;
    sum += w;
  }
  return f / sum;
}
/**
 * w position, r mirrored ray, q course coordinates, dir forward xz and curvature,
 * a half width of the lobe, led colour of the barrier line and warmth of the lamps
 */
vec3 axMirror(vec3 w, vec3 r, vec2 q, vec3 dir, float a, vec4 led, float inner) {
  vec3 d = vec3(dot(r.xz, dir.xy), max(r.y, 0.006), dot(r.xz, vec2(-dir.y, dir.x)));
  float W = mix(uAxFacadeP.y, uMirU.z + 3.0, inner);
  // straight ray against the bent course: solve for the nearer wall
  float bend = 0.5 * dir.z * d.x * d.x;
  float cr = max(W - q.y, 0.3), cl = max(W + q.y, 0.3);
  float dr = d.z * d.z + 4.0 * bend * cr, dl = d.z * d.z - 4.0 * bend * cl;
  float tr = dr > 0.0 && d.z + sqrt(dr) > 1e-4 ? 2.0 * cr / (d.z + sqrt(dr)) : 1e4;
  float tl = dl > 0.0 && sqrt(dl) - d.z > 1e-4 ? 2.0 * cl / (sqrt(dl) - d.z) : 1e4;
  float side = tr < tl ? 1.0 : -1.0;
  float t = min(min(tr, tl), 1200.0);
  float hd = max(length(d.xz), 1e-4);
  float el = d.y / hd;
  float y;
  float s = q.x + d.x * t / max(1.0 + dir.z * 0.5 * (q.y + side * W), 0.45);
  vec4 f = axWall(side, s, d, t, a, el, hd, y);
  // where the ray just grazes the inner wall of a bend the outer one shines through softly
  float graze = (side > 0.0 ? dr : dl) / max(d.z * d.z, 1e-5);
  if (graze < 0.35) {
    float t2 = min(max(tr, tl), 1200.0), y2;
    if (t2 > 1100.0) t2 = side > 0.0 ? tl : tr;
    float s2 = q.x + d.x * min(t2, 400.0) / max(1.0 + dir.z * 0.5 * (q.y - side * W), 0.45);
    f = mix(axWall(-side, s2, d, min(t2, 400.0), a, el, hd, y2), f, smoothstep(0.0, 0.35, graze));
  }
  float air = exp(-uAxFog.x * 1.5 * t) * smoothstep(420.0, 160.0, t);
  vec3 far_ = axPanorama(vec3(r.x, max(r.y, 0.02) + a * 0.35, r.z));
  vec3 c = f.rgb * uAxFacadeP.z * air / uAxGrade.x + far_ * (1.0 - f.a * mix(1.0, air, 0.6));
  // lamps hang in two rows above the street
  vec2 az = d.xz / hd;
  vec3 lampCol = mix(vec3(0.80, 0.93, 1.1), vec3(1.05, 0.72, 0.38), led.a);
  float lamps = 0.0;
  float k0 = floor((q.x + clamp(az.x * uMirL.y / el, -150.0, 150.0)) / uMirL.x);
  float off = 1.0 - inner;
  for (int i = -MIRROR_LAMPS; i <= MIRROR_LAMPS; i++) {
    float sk = (k0 + float(i) + 0.5) * uMirL.x;
    float ds = sk - q.x;
    float on = step(sk, uMirU.x) + step(uMirU.y, sk);
    for (int j = 0; j < 2; j++) {
      vec2 p = vec2(ds, (j == 0 ? uMirL.z : -uMirL.z) - q.y - dir.z * 0.5 * ds * ds);
      float l = length(p);
      if (dot(p, az) < 0.5) continue;
      float sv = a * 1.5 + 0.35 / l, sl = a * el * 1.1 + 0.42 / l + 0.004;
      float cross_ = (p.x * az.y - p.y * az.x) / l;
      lamps += on * axBell((uMirL.y / l - el) / sv) * axBell(cross_ / sl) * min(0.09 / (l * l * sv * sl), 1.0);
    }
  }
  c += lampCol * lamps * uMirL.w / uAxGrade.x;
  // light lines below the ceiling of the underpass
  if (uMirU.y > uMirU.x) {
    float tc = uMirU.w / d.y;
    float sc = q.x + d.x * tc;
    float in_ = smoothstep(uMirU.x - 4.0, uMirU.x + 1.0, sc) * smoothstep(uMirU.y + 4.0, uMirU.y - 1.0, sc);
    if (in_ > 0.0) {
      float xc = abs(q.y + d.z * tc + bend * tc * tc);
      float wd = 0.16 + a * el * tc * 1.4;
      c = mix(c, uMirUCol / uAxGrade.x * (axBell((xc - uMirU.z) / wd) * 0.16 / wd * 3.4 + 0.05), in_ * step(tc, t * 1.4));
    }
  }
  // the barrier hides the pavement and carries a light line of its own
  float gap = max(uMirB.x - side * q.y, 0.0);
  float tb = t * gap / max(W - side * q.y, 0.3);
  float yb = d.y * tb;
  float soft = a * tb * 1.2 + 0.03;
  c *= mix(0.07, 1.0, smoothstep(uMirB.y - soft, uMirB.y + soft, yb));
  c += led.rgb * uMirB.w / uAxGrade.x * axBell((yb - uMirB.z) / (0.05 + soft)) * 0.05 / (0.05 + soft);
  // screens, gantries and landmarks straight ahead
  float rh = max(length(r.xz), 1e-4);
  for (int i = 0; i < MIRROR_SPOTS; i++) {
    if (uMirC[i].w <= 0.0) continue;
    vec3 p = uMirS[i].xyz - w;
    float l = length(p.xz);
    if (dot(p.xz, r.xz) <= 0.0) continue;
    float x = (p.x * r.z - p.z * r.x) / (l * rh);
    float e = p.y / l - r.y / rh;
    float wl = uMirS[i].w / l, wv = uMirC[i].w / l;
    float sl = wl + a * el * 1.2 + 0.006, sv = wv + a * 1.5;
    c += uMirC[i].rgb / uAxGrade.x * axBell(x / sl) * axBell(e / sv) * (wl * wv) / (sl * sv);
  }
  return c;
}
/** Share of light that a water film over asphalt sends back, k its closedness 0..1. */
float axSheen(float nv, float k) { return (0.02 + 0.98 * pow(1.0 - clamp(nv, 0.0, 1.0), 5.0)) * k; }
`

/** Uniforms of MIRROR that belong to one world. */
export function mirrorUniforms(ctx, { spots = 3 } = {}) {
  const { THREE } = ctx
  const v = (...a) => ({ value: new THREE.Vector4(...a) })
  return {
    uMirL: v(30, 9, 8, 9),
    uMirU: v(0, 0, 4, 6),
    uMirB: v(9.5, 0.9, 0.65, 3),
    uMirUCol: { value: new THREE.Vector3(1, 0.95, 0.85) },
    uMirS: { value: Array.from({ length: spots }, () => new THREE.Vector4()) },
    uMirC: { value: Array.from({ length: spots }, () => new THREE.Vector4()) }
  }
}

// --- painted surroundings ----------------------------------------------------------------------
/**
 * Paints the skyline as seen from eye into rows of an equirectangular map: emission in screen
 * units and cover. Returns lookup(azimuth, y) -> [r, g, b, cover] | null.
 */
export function paintSkyline(towers, eye, { columns = 1024, step = Math.PI / 512, from = -0.12, to = 1.15, haze = 0.0011, glow = [0, 0, 0], wall = [0.01, 0.012, 0.018] }) {
  const rows = Math.ceil((to - from) / step)
  const rgb = new Float32Array(columns * rows * 3)
  const cover = new Uint8Array(columns * rows)
  const rooms = roomLights()
  const list = []
  for (const t of towers) {
    const d = Math.hypot(t.x - eye[0], t.z - eye[2])
    if (d < t.r * 1.3 + 8 || d > 2600) continue
    const e1 = Math.atan2(t.y1 - eye[1], d)
    if (e1 < 0.004) continue
    list.push({ t, d, e0: Math.atan2(t.y0 - eye[1], d), e1, a: Math.atan2(t.z - eye[2], t.x - eye[0]), w: Math.atan2(t.r * 0.8, d) })
  }
  list.sort((a, b) => b.d - a.d)
  for (const { t, d, e0, e1, a, w } of list) {
    const c0 = ((a - w) / (Math.PI * 2) + 0.5) * columns
    const c1 = ((a + w) / (Math.PI * 2) + 0.5) * columns
    const r0 = Math.max(0, Math.round((e0 - from) / step))
    const r1 = Math.min(rows, Math.round((e1 - from) / step))
    const clear = Math.exp(-haze * d)
    const S = STYLES[t.style]
    const occ = Math.min(2, S[3])
    const share = Math.max(0.12, (S[5] - S[4]) * (S[7] - S[6])) * S[13] * t.lit
    const base = [0, 1, 2].map(c => lerp(glow[c], wall[c] * (0.5 + t.color[c] * 2), clear))
    if (t.style === FAC.glow) continue
    for (let i = Math.round(c0); i < Math.max(Math.round(c0) + 1, Math.round(c1)); i++) {
      const x = ((i % columns) + columns) % columns
      for (let j = r0; j < r1; j++) {
        const o = (j * columns + x) * 3
        const q = (((j * 3 + t.seed * 7) & 255) * 256 + ((i * 2 + t.seed * 29) & 255)) * 4
        const l = (rooms.data[q + occ] / 255) * share * clear
        const k = rooms.data[q + 3] / 255
        const warm = lerp(S[8], S[9], k)
        rgb[o] = base[0] + l * lerp(0.62, 1.05, warm)
        rgb[o + 1] = base[1] + l * lerp(0.82, 0.62, warm)
        rgb[o + 2] = base[2] + l * lerp(1.06, 0.28, warm)
        cover[j * columns + x] = 255
      }
    }
  }
  const out = [0, 0, 0, 1]
  const lookup = (azimuth, y) => {
    const j = Math.floor((Math.asin(clamp(y, -1, 1)) - from) / step)
    if (j < 0 || j >= rows) return null
    const i = Math.min(columns - 1, Math.max(0, Math.floor((azimuth / (Math.PI * 2) + 0.5) * columns)))
    const o = j * columns + i
    if (!cover[o]) return null
    out[0] = rgb[o * 3]
    out[1] = rgb[o * 3 + 1]
    out[2] = rgb[o * 3 + 2]
    return out
  }
  /** Adds a bright patch, for example a sign or a landmark. */
  lookup.spot = (x, y, z, w, h, color) => {
    const d = Math.hypot(x - eye[0], z - eye[2])
    const a = (Math.atan2(z - eye[2], x - eye[0]) / (Math.PI * 2) + 0.5) * columns
    const e = (Math.atan2(y - eye[1], d) - from) / step
    const dw = Math.max(0.5, (w / d / (Math.PI * 2)) * columns)
    const dh = Math.max(0.5, h / d / step)
    for (let j = Math.max(0, Math.floor(e - dh)); j <= Math.min(rows - 1, e + dh); j++) {
      for (let i = Math.floor(a - dw); i <= a + dw; i++) {
        const o = j * columns + (((i % columns) + columns) % columns)
        for (let c = 0; c < 3; c++) rgb[o * 3 + c] = Math.max(rgb[o * 3 + c], color[c])
        cover[o] = 255
      }
    }
  }
  /** Mirrors are never sharp enough for single windows: each tower turns into soft columns of light. */
  lookup.soften = (up = 5, wide = 1) => {
    const part = new Float32Array(rgb.length)
    for (const [r, dj, di, from_, to_] of [[up, 1, 0, rgb, part], [wide, 0, 1, part, rgb]]) {
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < columns; i++) {
          const o = j * columns + i
          if (!cover[o]) continue
          let n = 0
          let [x, y, z] = [0, 0, 0]
          for (let k = -r; k <= r; k++) {
            const jj = j + k * dj
            if (jj < 0 || jj >= rows) continue
            const e = jj * columns + ((i + k * di + columns) % columns)
            if (!cover[e]) continue
            const w = r + 1 - Math.abs(k)
            n += w
            x += from_[e * 3] * w
            y += from_[e * 3 + 1] * w
            z += from_[e * 3 + 2] * w
          }
          to_[o * 3] = x / n
          to_[o * 3 + 1] = y / n
          to_[o * 3 + 2] = z / n
        }
      }
    }
    return lookup
  }
  return lookup
}
