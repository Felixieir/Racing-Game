// The APEX lettering: an own chamfered stroke alphabet used for plates, tyres, road signs,
// banners and neon. Glyphs are drawn on a grid of 4 x 6 units.
import { clamp, sat } from './math.js'

const S = {
  A: [[0, 0, 0, 4.6, 1.4, 6, 2.6, 6, 4, 4.6, 4, 0], [0, 2.3, 4, 2.3]],
  B: [[0, 0, 0, 6, 3, 6, 4, 5.1, 4, 4, 3.1, 3.2, 0, 3.2], [3.1, 3.2, 4, 2.3, 4, 0.9, 3, 0, 0, 0]],
  C: [[4, 4.8, 2.9, 6, 1.2, 6, 0, 4.8, 0, 1.2, 1.2, 0, 2.9, 0, 4, 1.2]],
  D: [[0, 0, 0, 6, 2.6, 6, 4, 4.6, 4, 1.4, 2.6, 0, 0, 0]],
  E: [[4, 6, 0, 6, 0, 0, 4, 0], [0, 3.1, 3.2, 3.1]],
  F: [[4, 6, 0, 6, 0, 0], [0, 3, 3.2, 3]],
  G: [[4, 4.9, 2.9, 6, 1.2, 6, 0, 4.8, 0, 1.2, 1.2, 0, 2.8, 0, 4, 1.2, 4, 2.9, 2.2, 2.9]],
  H: [[0, 0, 0, 6], [4, 0, 4, 6], [0, 3, 4, 3]],
  I: [[0, 0, 0, 6]],
  J: [[3.6, 6, 3.6, 1.2, 2.5, 0, 1.1, 0, 0, 1.2]],
  K: [[0, 0, 0, 6], [4, 6, 0, 2.6], [1.3, 3.7, 4, 0]],
  L: [[0, 6, 0, 0, 3.6, 0]],
  M: [[0, 0, 0, 6, 2.4, 3, 4.8, 6, 4.8, 0]],
  N: [[0, 0, 0, 6, 4, 0, 4, 6]],
  O: [[1.2, 0, 0, 1.2, 0, 4.8, 1.2, 6, 2.8, 6, 4, 4.8, 4, 1.2, 2.8, 0, 1.2, 0]],
  P: [[0, 0, 0, 6, 2.9, 6, 4, 5, 4, 3.6, 2.9, 2.6, 0, 2.6]],
  Q: [[1.2, 0, 0, 1.2, 0, 4.8, 1.2, 6, 2.8, 6, 4, 4.8, 4, 1.2, 2.8, 0, 1.2, 0], [2.4, 1.6, 4.3, -0.3]],
  R: [[0, 0, 0, 6, 2.9, 6, 4, 5, 4, 3.6, 2.9, 2.6, 0, 2.6], [2, 2.6, 4, 0]],
  S: [[4, 4.9, 2.9, 6, 1.1, 6, 0, 5, 0, 4, 1, 3.2, 3, 2.8, 4, 2, 4, 1, 2.9, 0, 1.1, 0, 0, 1.1]],
  T: [[0, 6, 4, 6], [2, 6, 2, 0]],
  U: [[0, 6, 0, 1.2, 1.2, 0, 2.8, 0, 4, 1.2, 4, 6]],
  V: [[0, 6, 2, 0, 4, 6]],
  W: [[0, 6, 1, 0, 2.5, 4, 4, 0, 5, 6]],
  X: [[0, 0, 4, 6], [0, 6, 4, 0]],
  Y: [[0, 6, 2, 3, 4, 6], [2, 3, 2, 0]],
  Z: [[0, 6, 4, 6, 0, 0, 4, 0]],
  0: [[1.2, 0, 0, 1.2, 0, 4.8, 1.2, 6, 2.6, 6, 3.8, 4.8, 3.8, 1.2, 2.6, 0, 1.2, 0]],
  1: [[0, 4.7, 1.5, 6, 1.5, 0]],
  2: [[0, 4.8, 1.2, 6, 2.8, 6, 4, 4.9, 4, 3.9, 0, 0.7, 0, 0, 4, 0]],
  3: [[0, 5, 1.1, 6, 2.9, 6, 4, 5, 4, 4, 3, 3.1, 1.4, 3.1], [3, 3.1, 4, 2.2, 4, 1, 2.9, 0, 1.1, 0, 0, 1]],
  4: [[3, 0, 3, 6, 0, 2, 4.2, 2]],
  5: [[3.8, 6, 0.2, 6, 0, 3.4, 2.8, 3.4, 4, 2.4, 4, 1.1, 2.8, 0, 1.1, 0, 0, 0.9]],
  6: [[3.8, 5.1, 2.8, 6, 1.2, 6, 0, 4.8, 0, 1.2, 1.2, 0, 2.8, 0, 4, 1.1, 4, 2.4, 2.9, 3.4, 1.1, 3.4, 0, 2.4]],
  7: [[0, 6, 4, 6, 1.4, 0]],
  8: [[1.1, 3.1, 0, 4, 0, 5, 1.1, 6, 2.9, 6, 4, 5, 4, 4, 2.9, 3.1, 1.1, 3.1, 0, 2.2, 0, 1, 1.1, 0, 2.9, 0, 4, 1, 4, 2.2, 2.9, 3.1]],
  9: [[0.2, 0.9, 1.2, 0, 2.8, 0, 4, 1.2, 4, 4.8, 2.8, 6, 1.2, 6, 0, 4.9, 0, 3.6, 1.1, 2.6, 2.9, 2.6, 4, 3.6]],
  '-': [[0, 3, 2.6, 3]],
  '.': [[0, 0.05, 0.1, 0.05]],
  ',': [[0.3, 0.2, 0, -1]],
  '/': [[0, -0.4, 3, 6.4]],
  ':': [[0, 1.2, 0.1, 1.2], [0, 4.4, 0.1, 4.4]],
  '+': [[0, 3, 3.2, 3], [1.6, 1.4, 1.6, 4.6]],
  '!': [[0, 6, 0, 1.9], [0, 0.05, 0.1, 0.05]],
  '?': [[0, 5, 1.1, 6, 2.9, 6, 4, 5, 4, 4, 2, 2.6, 2, 1.8], [2, 0.05, 2.1, 0.05]],
  '%': [[0, 0, 4, 6], [0.3, 5, 0.9, 5], [3.2, 1, 3.7, 1]],
  '>': [[0, 6, 3, 3, 0, 0]],
  '<': [[3, 6, 0, 3, 3, 0]],
  '^': [[0, 2, 2, 5, 4, 2]],
  '&': [[4, 0, 0.8, 4.6, 0.8, 5.4, 1.5, 6, 2.4, 6, 3, 5.3, 3, 4.5, 0, 2, 0, 1, 1, 0, 2.4, 0, 4, 2]],
  '*': [[0, 1.2, 0.1, 1.2], [2.6, 1.2, 2.7, 1.2]],
  '#': [[1, 0, 1.6, 6], [2.8, 0, 3.4, 6], [0, 2, 4, 2], [0.3, 4, 4.3, 4]]
}
for (const [umlaut, base, w] of [['Ä', 'A', 4], ['Ö', 'O', 4], ['Ü', 'U', 4]]) {
  S[umlaut] = [...S[base], [w * 0.27, 7.3, w * 0.27 + 0.1, 7.3], [w * 0.73, 7.3, w * 0.73 + 0.1, 7.3]]
}
const WIDTH = {}
for (const k in S) WIDTH[k] = Math.max(...S[k].map(l => Math.max(...l.filter((_, i) => i % 2 === 0))))
export const GLYPHS = Object.keys(S).sort((a, b) => a.codePointAt(0) - b.codePointAt(0))
export const glyphIndex = ch => Math.max(0, GLYPHS.indexOf(ch))
export const glyphWidth = ch => (ch === ' ' ? 2 : WIDTH[ch] ?? 4)

/** Distance from (x, y) in glyph units to the centre line of a glyph. */
export function glyphDistance(ch, x, y) {
  const lines = S[ch]
  if (!lines) return 9
  let best = 81
  for (const l of lines) {
    for (let i = 0; i + 3 < l.length; i += 2) {
      const ax = l[i]
      const ay = l[i + 1]
      const ex = l[i + 2] - ax
      const ey = l[i + 3] - ay
      const t = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey), 0, 1)
      const d = (x - ax - ex * t) ** 2 + (y - ay - ey * t) ** 2
      if (d < best) best = d
    }
  }
  return Math.sqrt(best)
}

/** Text width in units of the cap height. */
export function textWidth(text, tracking = 1.5) {
  let w = 0
  for (const ch of text) w += glyphWidth(ch) + tracking
  return Math.max(0, w - tracking) / 6
}

export const ATLAS = { size: 512, cols: 8 }
let atlas = null
/** Distance field of all glyphs for shader lettering, single channel 512 x 512. */
export function glyphAtlas() {
  if (atlas) return atlas
  const { size, cols } = ATLAS
  const cell = size / cols
  const data = new Uint8Array(size * size)
  GLYPHS.forEach((ch, n) => {
    const ox = (n % cols) * cell
    const oy = Math.floor(n / cols) * cell
    const shift = 2 - WIDTH[ch] / 2
    for (let j = 0; j < cell; j++) {
      for (let i = 0; i < cell; i++) {
        const d = glyphDistance(ch, ((i + 0.5) / cell) * 8 - 2 - shift, ((j + 0.5) / cell) * 8 - 1)
        data[(oy + j) * size + ox + i] = Math.round(sat(1 - d / 2) * 255)
      }
    }
  })
  return (atlas = data)
}

/** GLSL lookup: glyph i at p, where p is 0..1 over the cap height and centred at x = 1/3. */
export const GLYPH_GLSL = /* glsl */ `
uniform sampler2D uAxGlyph;
float axGlyph(int i, vec2 p, float weight) {
  vec2 q = vec2((p.x * 6.0 + 2.0) / 8.0, (p.y * 6.0 + 1.0) / 8.0);
  if (q.x < 0.02 || q.x > 0.98 || q.y < 0.02 || q.y > 0.98) return 0.0;
  vec2 cell = vec2(float(i % ${ATLAS.cols}), float(i / ${ATLAS.cols}));
  float d = (1.0 - textureLod(uAxGlyph, (cell + q) / ${ATLAS.cols}.0, 0.0).r) * 2.0;
  float aa = clamp(fwidth(p.y) * 6.0, 0.02, 1.2);
  return smoothstep(weight + aa * 0.7, weight - aa * 0.7, d);
}
`

/** Tiny software canvas for signs, banners and decals. Colours are sRGB 0..255 [r,g,b,a?]. */
export class Raster {
  constructor(width, height, fill = [0, 0, 0, 0]) {
    this.width = width
    this.height = height
    this.data = new Uint8Array(width * height * 4)
    this.fill(fill)
  }
  fill(c) {
    for (let i = 0; i < this.data.length; i += 4) {
      this.data[i] = c[0]
      this.data[i + 1] = c[1]
      this.data[i + 2] = c[2]
      this.data[i + 3] = c[3] ?? 255
    }
    return this
  }
  blend(x, y, c, k) {
    if (k <= 0 || x < 0 || y < 0 || x >= this.width || y >= this.height) return
    const o = (y * this.width + x) * 4
    const a = k * ((c[3] ?? 255) / 255)
    for (let q = 0; q < 3; q++) this.data[o + q] += (c[q] - this.data[o + q]) * a
    this.data[o + 3] += (255 - this.data[o + 3]) * a
  }
  /**
   * Generic coverage fill, fn returns a signed distance in pixels (negative inside). steep: how
   * fast it may change per pixel (1 for true distances), lets whole blocks be decided at once.
   */
  shape(x0, y0, x1, y1, c, fn, steep = 0) {
    const ax = Math.max(0, Math.floor(x0))
    const ay = Math.max(0, Math.floor(y0))
    const bx = Math.min(this.width - 1, Math.ceil(x1))
    const by = Math.min(this.height - 1, Math.ceil(y1))
    const B = steep > 0 ? 8 : 1e9
    for (let v = ay; v <= by; v += B) {
      const w = Math.min(by, v + B - 1)
      for (let u = ax; u <= bx; u += B) {
        const e = Math.min(bx, u + B - 1)
        let full = false
        if (steep > 0) {
          const d = fn((u + e + 1) / 2, (v + w + 1) / 2)
          const r = (Math.hypot(e - u, w - v) / 2) * steep + 0.5
          if (d > r) continue
          full = d < -r
        }
        for (let y = v; y <= w; y++) for (let x = u; x <= e; x++) this.blend(x, y, typeof c === 'function' ? c(x, y) : c, full ? 1 : sat(0.5 - fn(x + 0.5, y + 0.5)))
      }
    }
    return this
  }
  /** y grows downwards; all drawing calls use image coordinates with the origin top left. */
  rect(x, y, w, h, c, r = 0) {
    const cx = x + w / 2
    const cy = y + h / 2
    return this.shape(x - 1, y - 1, x + w + 1, y + h + 1, c, (px, py) => {
      const dx = Math.abs(px - cx) - w / 2 + r
      const dy = Math.abs(py - cy) - h / 2 + r
      return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r
    }, 1)
  }
  frame(x, y, w, h, c, thick, r = 0) {
    const cx = x + w / 2
    const cy = y + h / 2
    return this.shape(x - 1, y - 1, x + w + 1, y + h + 1, c, (px, py) => {
      const dx = Math.abs(px - cx) - w / 2 + r
      const dy = Math.abs(py - cy) - h / 2 + r
      const d = Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r
      return Math.abs(d + thick / 2) - thick / 2
    }, 1)
  }
  disc(x, y, r, c) {
    return this.shape(x - r - 1, y - r - 1, x + r + 1, y + r + 1, c, (px, py) => Math.hypot(px - x, py - y) - r, 1)
  }
  ring(x, y, r, thick, c) {
    return this.shape(x - r - 1, y - r - 1, x + r + 1, y + r + 1, c, (px, py) => Math.abs(Math.hypot(px - x, py - y) - r + thick / 2) - thick / 2, 1)
  }
  line(pts, thick, c) {
    const xs = pts.map(p => p[0])
    const ys = pts.map(p => p[1])
    const m = thick / 2 + 1
    return this.shape(Math.min(...xs) - m, Math.min(...ys) - m, Math.max(...xs) + m, Math.max(...ys) + m, c, (px, py) => {
      let best = 1e9
      for (let i = 0; i + 1 < pts.length; i++) {
        const ex = pts[i + 1][0] - pts[i][0]
        const ey = pts[i + 1][1] - pts[i][1]
        const t = clamp(((px - pts[i][0]) * ex + (py - pts[i][1]) * ey) / (ex * ex + ey * ey || 1), 0, 1)
        best = Math.min(best, Math.hypot(px - pts[i][0] - ex * t, py - pts[i][1] - ey * t))
      }
      return best - thick / 2
    }, 1)
  }
  poly(pts, c) {
    const xs = pts.map(p => p[0])
    const ys = pts.map(p => p[1])
    return this.shape(Math.min(...xs) - 1, Math.min(...ys) - 1, Math.max(...xs) + 1, Math.max(...ys) + 1, c, (px, py) => {
      let best = 1e9
      let inside = false
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [ax, ay] = pts[j]
        const [bx, by] = pts[i]
        const ex = bx - ax
        const ey = by - ay
        const t = clamp(((px - ax) * ex + (py - ay) * ey) / (ex * ex + ey * ey || 1), 0, 1)
        best = Math.min(best, Math.hypot(px - ax - ex * t, py - ay - ey * t))
        if (ay > py !== by > py && px < ((bx - ax) * (py - ay)) / (by - ay) + ax) inside = !inside
      }
      return inside ? -best : best
    }, 1)
  }
  /** x, y is the baseline anchor, size the cap height in pixels. align: 0 left, 0.5 centre, 1 right. */
  text(text, x, y, size, c, { weight = 0.46, tracking = 1.5, align = 0, slant = 0, fit = 0 } = {}) {
    if (fit > 0) size = Math.min(size, fit / Math.max(textWidth(text, tracking), 1e-3))
    const u = size / 6
    let pen = x - textWidth(text, tracking) * size * align
    for (const ch of text) {
      const w = glyphWidth(ch)
      if (S[ch]) {
        this.shape(pen - 2 * u, y - 8 * u, pen + (w + 2) * u + slant * size, y + 1.6 * u, c, (px, py) => {
          const gy = (y - py) / u
          return (glyphDistance(ch, (px - pen) / u - slant * gy, gy) - weight) * u
        }, 1 + Math.abs(slant))
      }
      pen += (w + tracking) * u
    }
    return this
  }
  /** Rows flipped for WebGL, where the first texel row is the bottom of the image. */
  flipped() {
    const out = new Uint8Array(this.data.length)
    const row = this.width * 4
    for (let y = 0; y < this.height; y++) out.set(this.data.subarray(y * row, (y + 1) * row), (this.height - 1 - y) * row)
    return out
  }
}
