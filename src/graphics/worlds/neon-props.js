// Everything NEON CITY is furnished with: lettering, light lines, halos, led screens, street
// furniture, gantries, elevated roads with moving traffic, the harbour bridge and its water.
import { box, ellipsoid, extrude, Geo, lathe, M, roundedRect, tube } from '../core/geo.js'
import { ATLAS, glyphIndex, glyphWidth, textWidth } from '../core/font.js'
import { clamp, lerp, makeRng, smooth } from '../core/math.js'
import { waterTexture } from '../core/texgen.js'
import { shaderMaterial } from '../core/shaderlib.js'
import { facing, FAC, GLOW_GLSL, PANORAMA } from '../core/facade.js'
import { block, GLOW, SURF } from './kit.js'

const TAU = Math.PI * 2
/** Premultiplied output: alpha 0 adds light, alpha 1 covers. */
const BLEND = { transparent: true, depthWrite: false, premultipliedAlpha: true }
const enc = v => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(Math.sqrt(v) * 255))
const byte = v => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255))

export const HUE = {
  white: [0.82, 0.92, 1],
  warm: [1, 0.72, 0.4],
  amber: [1, 0.46, 0.08],
  red: [1, 0.05, 0.04],
  pink: [1, 0.08, 0.42],
  magenta: [0.95, 0.06, 0.85],
  violet: [0.42, 0.14, 1],
  blue: [0.06, 0.26, 1],
  cyan: [0.03, 0.75, 1],
  teal: [0.02, 0.85, 0.6],
  green: [0.1, 1, 0.24],
  yellow: [1, 0.78, 0.08]
}

const instanced = (ctx, corners, index, attributes, count) => {
  const { THREE } = ctx
  const g = ctx.own(new THREE.InstancedBufferGeometry())
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(corners), 3))
  g.setIndex(index)
  for (const [name, array, size, normalized = false] of attributes) g.setAttribute(name, new THREE.InstancedBufferAttribute(array, size, normalized))
  g.instanceCount = count
  return g
}
const QUAD = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]
const show = (ctx, name, geometry, material, order) => {
  const mesh = new ctx.THREE.Mesh(geometry, material)
  mesh.name = name
  mesh.frustumCulled = false
  mesh.matrixAutoUpdate = false
  mesh.renderOrder = order
  ctx.root.add(mesh)
  return mesh
}
const OUTPUT = /* glsl */ `
// light and coverage in front of what is already there
vec4 axOver(vec3 light, float a) {
  float t = axFogT(vAxW);
  vec4 o = vec4(axTone(light * t + axFogColor(vAxW) * (1.0 - t) * a), 1.0);
  return o;
}
`

// --- lettering ---------------------------------------------------------------------------------
export const INK = { tube: 0, solid: 1, ink: 2, paint: 3, faulty: 4, run: 5 }
/** All lettering of the city in one draw call, drawn from the distance field of the font. */
export function createLetters(ctx) {
  const { THREE } = ctx
  const pos = []
  const uv = []
  const col = []
  const par = []
  const api = {
    count: 0,
    /**
     * m: frame with x along the base line, y up and z towards the reader. h: cap height.
     * align 0 left, 0.5 centred, 1 right; vertical text hangs down from the origin.
     */
    text(m, text, h, color, { mode = INK.tube, weight = mode === INK.tube || mode === INK.faulty ? 0.24 : 0.5, power = 1, align = 0.5, tracking = 1.5, vertical = false, fit = 0, seed = 0, step = 7.9 } = {}) {
      if (fit > 0) h = Math.min(h, fit / Math.max(textWidth(text, tracking), 1e-3))
      const k = h / 6
      let pen = -textWidth(text, tracking) * h * align
      let down = -h
      let i = 0
      for (const ch of text) {
        const w = glyphWidth(ch)
        if (ch !== ' ') {
          const cx = vertical ? 0 : pen + (w / 2) * k
          const y = vertical ? down : 0
          const g = glyphIndex(ch)
          const gx = g % ATLAS.cols
          const gy = Math.floor(g / ATLAS.cols)
          const e = 0.03
          for (const [a, b] of [[e, e], [1 - e, e], [1 - e, 1 - e], [e, 1 - e]]) {
            const p = M.apply(m, [cx + (a * 8 - 4) * k, y + (b * 8 - 1) * k, 0])
            pos.push(p[0], p[1], p[2])
            uv.push(gx + a, gy + b)
            col.push(enc(color[0]), enc(color[1]), enc(color[2]), byte(power / 2))
            par.push(mode, byte(weight), seed & 255, i & 255)
          }
          api.count++
        }
        pen += (w + tracking) * k
        down -= (ch === ' ' ? step * 0.5 : step) * k
        i++
      }
      return h
    },
    finish() {
      if (!api.count) return null
      const g = ctx.own(new THREE.BufferGeometry())
      const n = pos.length / 3
      g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pos), 3))
      g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(uv), 2))
      g.setAttribute('aC', new THREE.BufferAttribute(Uint8Array.from(col), 4, true))
      g.setAttribute('aP', new THREE.BufferAttribute(Uint8Array.from(par), 4, false))
      const idx = new Uint32Array((n / 4) * 6)
      for (let i = 0, o = 0; i < n; i += 4) for (const q of [0, 1, 2, 0, 2, 3]) idx[o++] = i + q
      g.setIndex(new THREE.BufferAttribute(n < 65536 ? Uint16Array.from(idx) : idx, 1))
      return show(ctx, 'letters', g, ctx.own(shaderMaterial(ctx, { vertex: LETTER_VERT, fragment: LETTER_FRAG, ...BLEND })), 930)
    }
  }
  return api
}
const LETTER_VERT = /* glsl */ `
attribute vec4 aC, aP;
varying vec2 vUv;
varying vec4 vC;
flat varying vec4 vP;
void main() {
  vUv = uv;
  vC = vec4(aC.rgb * aC.rgb, aC.a * 2.0);
  vP = aP;
  vAxW = position;
  // a step towards the camera keeps the letters clear of their board at any distance
  vec3 f = cameraPosition - position;
  float d = length(f);
  gl_Position = projectionMatrix * viewMatrix * vec4(position + f / d * min(0.01 + d * 0.0025, d * 0.2), 1.0);
  axFar();
}`
const LETTER_FRAG = /* glsl */ `
varying vec2 vUv;
varying vec4 vC;
flat varying vec4 vP; // mode, weight, seed, place in the word
uniform sampler2D uAxGlyph;
${GLOW_GLSL}
${OUTPUT}
void main() {
  int mode = int(vP.x + 0.5);
  float w = vP.y / 255.0;
  vec2 q = fract(vUv);
  float d = (1.0 - textureLod(uAxGlyph, vUv / ${ATLAS.cols}.0, 0.0).r) * 2.0;
  float aa = clamp(fwidth(vUv.y) * 6.0, 0.03, 1.7);
  float edge = smoothstep(0.03, 0.14, min(min(q.x, q.y), min(1.0 - q.x, 1.0 - q.y)));
  float cov = smoothstep(w + aa, w - aa, d);
  float halo = exp(-d * 1.9) * edge;
  vec3 light;
  float a = cov;
  float power = vC.a;
  if (mode == ${INK.ink}) light = vec3(0.004) * cov;
  else if (mode == ${INK.paint}) light = vC.rgb * cov * (axGlow(vAxW, vec3(0.0, 0.2, 0.0)) * 0.6 + axAmbient(vec3(0.0)) + 0.16 / uAxGrade.x);
  else {
    if (mode == ${INK.faulty}) {
      float t = uAxTime * 1.3 + vP.z;
      float n = textureLod(uAxNoise, vec2(floor(t * 9.0) * 0.137 + vP.w * 0.21, vP.z * 0.031), 0.0).a;
      power *= mod(vP.w + vP.z, 5.0) < 1.0 ? mix(0.05, 1.0, step(0.52, n)) : 1.0;
    } else if (mode == ${INK.run}) power *= 0.12 + 0.88 * pow(max(0.0, sin(uAxTime * 5.0 - vP.w * 1.1)), 2.0);
    bool tube = mode == ${INK.tube} || mode == ${INK.faulty};
    float l = dot(vC.rgb, vec3(0.3, 0.5, 0.2));
    // the gas column burns out to white, the glass keeps the colour
    vec3 hot = tube ? mix(vC.rgb * 1.6, vec3(0.7 + l), 0.42 * smoothstep(w, 0.0, d)) : vC.rgb;
    light = (hot * cov * (tube ? 1.5 : 1.0) + vC.rgb * halo * (tube ? 0.42 : 0.14)) * power / uAxGrade.x;
    a = cov * 0.85;
  }
  gl_FragColor = axOver(light, a);
  #include <colorspace_fragment>
  gl_FragColor.a = a;
}`

// --- light lines and cables --------------------------------------------------------------------
export const LINE = { light: 0, cable: 1, run: 2, pulse: 3 }
/**
 * Thin things: led strips, neon outlines, cables, railings. Ribbons turn to the camera and
 * never get thinner than a pixel, they fade instead of flickering.
 */
export function createLines(ctx, { gain = 1, glare = 1 } = {}) {
  const A = []
  const B = []
  const C = []
  const D = []
  const api = {
    count: 0,
    /** halo: reach of the glow around the line in metres. */
    line(a, b, width, color, { power = 1, mode = LINE.light, halo = 0, seed = 0 } = {}) {
      A.push(a[0], a[1], a[2], width)
      B.push(b[0], b[1], b[2], halo * glare)
      C.push(enc(color[0]), enc(color[1]), enc(color[2]), byte((power * (mode === LINE.cable ? 1 : gain)) / 4))
      D.push(mode, seed & 255, 0, 0)
      api.count++
    },
    chain(points, width, color, o) {
      for (let i = 0; i + 1 < points.length; i++) api.line(points[i], points[i + 1], width, color, o)
    },
    finish() {
      if (!api.count) return null
      const g = instanced(ctx, [-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], [0, 1, 2, 0, 2, 3], [
        ['iA', Float32Array.from(A), 4],
        ['iB', Float32Array.from(B), 4],
        ['iC', Uint8Array.from(C), 4, true],
        ['iD', Uint8Array.from(D), 4]
      ], api.count)
      return show(ctx, 'lines', g, ctx.own(shaderMaterial(ctx, { vertex: LINE_VERT, fragment: LINE_FRAG, side: ctx.THREE.DoubleSide, ...BLEND })), 925)
    }
  }
  return api
}
const LINE_VERT = /* glsl */ `
attribute vec4 iA, iB, iC, iD;
varying vec4 vC;
varying vec3 vL; // across, core share, dimming
flat varying float vMode;
void main() {
  vec3 p = mix(iA.xyz, iB.xyz, position.y);
  vec3 f = cameraPosition - p;
  float dist = length(f);
  vec3 dir = iB.xyz - iA.xyz;
  vec3 s = cross(dir, f);
  float l = length(s);
  s = l > 1e-5 ? s / l : vec3(0.0, 1.0, 0.0);
  float w = max(iA.w, dist * 0.0013);
  float r = w * 0.5 + max(iB.w, w * 0.35);
  vC = vec4(iC.rgb * iC.rgb, iC.a * 4.0);
  vMode = iD.x;
  if (iD.x == ${LINE.run}.0) vC.a *= 0.25 + 1.1 * pow(0.5 + 0.5 * sin(dot(p, vec3(0.21, 0.33, 0.17)) - uAxTime * 2.6 + iD.y), 4.0);
  else if (iD.x == ${LINE.pulse}.0) vC.a *= 0.6 + 0.4 * sin(uAxTime * 1.4 + iD.y);
  vL = vec3(position.x * r / (w * 0.5), iB.w / w, iA.w / w);
  vAxW = p + s * position.x * r;
  gl_Position = projectionMatrix * viewMatrix * vec4(vAxW + f / dist * min(0.02 + dist * 0.0012, dist * 0.2), 1.0);
  axFar();
}`
const LINE_FRAG = /* glsl */ `
varying vec4 vC;
varying vec3 vL;
flat varying float vMode;
${OUTPUT}
void main() {
  float x = abs(vL.x);
  float core = smoothstep(1.5, 0.55, x) * vL.z;
  if (vMode == ${LINE.cable}.0) {
    gl_FragColor = axOver(vC.rgb * (axAmbient(vec3(0.0)) + 0.05 / uAxGrade.x) * core, core);
    #include <colorspace_fragment>
    gl_FragColor.a = core;
    return;
  }
  float reach = 1.0 + 2.0 * vL.y;
  float h = max(1.0 - x / reach, 0.0);
  float l = dot(vC.rgb, vec3(0.3, 0.5, 0.2));
  vec3 c = mix(vC.rgb, vec3(0.6 + l), 0.3 * smoothstep(1.0, 0.0, x)) * core * 1.3 + vC.rgb * h * h * h * step(0.01, vL.y) * 0.3 * vL.z;
  gl_FragColor = axOver(c * vC.a / uAxGrade.x, 0.0);
  #include <colorspace_fragment>
  gl_FragColor.a = 0.0;
}`

// --- halos -------------------------------------------------------------------------------------
/**
 * Soft glow of all fixed lamps, steady (blink 0) or flashing like aviation lights (blink = phase).
 * One draw call for both; the halos of fx/glows.js cannot flash.
 */
export function createBeacons(ctx) {
  const A = []
  const B = []
  const api = {
    count: 0,
    add(x, y, z, radius, color, power = 1, blink = 0) {
      A.push(x, y, z, radius)
      B.push(color[0] * power, color[1] * power, color[2] * power, blink)
      api.count++
    },
    finish() {
      if (!api.count) return null
      const g = instanced(ctx, QUAD, [0, 1, 2, 0, 2, 3], [['iA', Float32Array.from(A), 4], ['iB', Float32Array.from(B), 4]], api.count)
      return show(ctx, 'beacons', g, ctx.own(shaderMaterial(ctx, { vertex: HALO_VERT, fragment: HALO_FRAG, ...BLEND })), 960)
    }
  }
  return api
}
const HALO_VERT = /* glsl */ `
attribute vec4 iA, iB;
varying vec3 vC;
varying vec2 vQ;
void main() {
  vec3 f = cameraPosition - iA.xyz;
  float dist = length(f);
  f /= max(dist, 1e-3);
  vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), f) + vec3(1e-4, 0.0, 0.0));
  vec3 u = cross(f, r);
  float size = max(iA.w, dist * 0.0055);
  float on = iB.w > 0.0 ? 0.04 + 0.96 * smoothstep(0.62, 0.9, sin(uAxTime * 2.6 + iB.w)) : 1.0;
  vC = iB.rgb * on * mix(1.0, iA.w / size, 0.6) * smoothstep(1.0, 5.0, dist);
  vQ = position.xy;
  vAxW = iA.xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(iA.xyz + f * min(0.3 + iA.w * 0.2, dist * 0.2) + (r * position.x + u * position.y) * size, 1.0);
  axFar();
}`
const HALO_FRAG = /* glsl */ `
varying vec3 vC;
varying vec2 vQ;
${OUTPUT}
void main() {
  float r = length(vQ);
  float k = max(1.0 - r, 0.0);
  float a = exp(-r * r * 90.0) * 1.4 + k * k * k * 0.22 + exp(-r * r * 9.0) * k * 0.1;
  gl_FragColor = axOver(vC * a / uAxGrade.x, 0.0);
  #include <colorspace_fragment>
  gl_FragColor.a = 0.0;
}`

// --- led screens -------------------------------------------------------------------------------
/** Invented brands of the city: headline, second line, main colour as mirrored by the street. */
export const ADS = [
  ['VOLTA', 'ENERGY', [1, 0.62, 0.05]],
  ['LUMARA', 'SKIN OF LIGHT', [1, 0.25, 0.4]],
  ['KYOMO', 'ICE COLD', [0.05, 0.6, 0.9]],
  ['ZENTARO', 'MODEL 9', [0.3, 0.2, 1]],
  ['ORBIQ', 'BEYOND', [0.1, 0.35, 0.95]],
  ['NEXARA', 'LIVE TONIGHT', [0.9, 0.1, 0.7]],
  ['APEX GP', 'NIGHT RACE', [1, 0.08, 0.06]],
  ['MIRADOR', 'SKY HOTEL', [1, 0.42, 0.16]],
  ['VELOURA', 'PARFUM', [0.75, 0.3, 0.95]],
  ['HELIO', 'OIL', [1, 0.35, 0.05]]
]
export function createScreens(ctx) {
  const { THREE } = ctx
  const pos = []
  const uv = []
  const par = []
  const api = {
    count: 0,
    /** m: centre of the screen, z towards the viewer. */
    add(m, w, h, ad, power = 1, seed = 0) {
      for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const p = M.apply(m, [(a - 0.5) * w, (b - 0.5) * h, 0])
        pos.push(p[0], p[1], p[2])
        uv.push(a * w, b * h)
        par.push(ad % ADS.length, seed, w, h, power)
      }
      api.count++
    },
    finish() {
      if (!api.count) return null
      const n = pos.length / 3
      const g = ctx.own(new THREE.BufferGeometry())
      g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pos), 3))
      g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(uv), 2))
      const data = Float32Array.from(par)
      const buffer = new THREE.InterleavedBuffer(data, 5)
      g.setAttribute('aS', new THREE.InterleavedBufferAttribute(buffer, 4, 0))
      g.setAttribute('aPow', new THREE.InterleavedBufferAttribute(buffer, 1, 4))
      const idx = []
      for (let i = 0; i < n; i += 4) idx.push(i, i + 1, i + 2, i, i + 2, i + 3)
      g.setIndex(idx)
      const L = 14
      const words = new Int32Array(ADS.length * 2 * L).fill(-1)
      const lens = []
      ADS.forEach((ad, i) => {
        for (const row of [0, 1]) {
          ;[...ad[row]].forEach((ch, k) => (words[(i * 2 + row) * L + k] = ch === ' ' ? -1 : glyphIndex(ch)))
          lens.push(ad[row].length)
        }
      })
      const material = ctx.own(
        shaderMaterial(ctx, {
          vertex: SCREEN_VERT,
          fragment: SCREEN_FRAG,
          uniforms: { uWords: { value: words }, uLens: { value: lens }, uTone: { value: ADS.map(a => new THREE.Vector3(...a[2])) } },
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -2
        })
      )
      return show(ctx, 'screens', g, material, 14)
    }
  }
  return api
}
const SCREEN_VERT = /* glsl */ `
attribute vec4 aS;
attribute float aPow;
varying vec2 vUv;
flat varying vec4 vS;
flat varying float vPow;
void main() {
  vUv = uv;
  vS = aS;
  vPow = aPow;
  vAxW = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  axFar();
}`
const SCREEN_FRAG = /* glsl */ `
varying vec2 vUv;
flat varying vec4 vS; // brand, seed, width, height
flat varying float vPow;
uniform int uWords[${ADS.length * 28}];
uniform int uLens[${ADS.length * 2}];
uniform vec3 uTone[${ADS.length}];
uniform sampler2D uAxGlyph;
float n1(vec2 p) { return textureLod(uAxNoise, p, 0.0).r; }
// one line of lettering, p in heights of the screen, centred on at, size = cap height
float word(vec2 p, vec2 at, float size, float fit, int row, float weight) {
  int n = uLens[row];
  float cell = min(size * 1.02, fit / float(n));
  size = cell / 1.02;
  vec2 q = vec2((p.x - at.x) / cell + float(n) * 0.5, (p.y - at.y) / size + 0.5);
  int i = int(floor(q.x));
  if (i < 0 || i >= n || q.y < -0.16 || q.y > 1.16) return 0.0;
  int g = uWords[row * 14 + i];
  if (g < 0) return 0.0;
  vec2 u = vec2(((fract(q.x) - 0.5) * 6.12 + 4.0) / 8.0, (q.y * 6.0 + 1.0) / 8.0);
  float d = (1.0 - textureLod(uAxGlyph, (vec2(float(g % ${ATLAS.cols}), float(g / ${ATLAS.cols})) + u) / ${ATLAS.cols}.0, 0.0).r) * 2.0;
  float aa = clamp(fwidth(p.y) / size * 6.0, 0.03, 1.4);
  return smoothstep(weight + aa * 0.7, weight - aa * 0.7, d);
}
mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
vec3 art(int ad, vec2 p, float asp, float t) {
  vec3 tone = uTone[ad];
  vec2 c = p - vec2(asp * 0.5, 0.5);
  vec3 col;
  bool tall = asp < 0.8;
  float fit = asp * 0.88;
  vec2 at = vec2(asp * 0.5, tall ? 0.72 : 0.56);
  float size = tall ? 0.2 : 0.34;
  vec3 ink = vec3(1.0);
  float shade = 0.0;
  if (ad == 0) {
    // bolt of lightning over a sun yellow field
    float ray = 0.5 + 0.5 * sin(atan(c.y, c.x) * 14.0 + t * 0.7);
    col = mix(vec3(1.0, 0.60, 0.02), vec3(1.0, 0.80, 0.16), ray * 0.6 + 0.4 * p.y);
    float z = abs(c.x + 0.16 * sign(c.y) + c.y * 0.5) - 0.06 - 0.05 * abs(c.y);
    col = mix(col, vec3(1.0, 0.95, 0.75), smoothstep(0.02, 0.0, z) * (0.35 + 0.3 * step(0.86, fract(t * 1.7))));
    ink = vec3(0.02);
  } else if (ad == 1) {
    // flowing silk
    float f = p.x * 2.4 + 0.5 * sin(p.y * 4.0 + t * 0.6) + 0.35 * sin(p.x * 5.0 - t * 0.4);
    float w = 0.5 + 0.5 * sin(f * 3.0 + p.y * 3.0);
    col = mix(vec3(0.55, 0.05, 0.14), vec3(1.0, 0.45, 0.42), w * w);
    col += vec3(1.0, 0.75, 0.55) * pow(w, 14.0) * 0.7;
  } else if (ad == 2) {
    // rising bubbles and a cold can
    col = mix(vec3(0.0, 0.10, 0.32), vec3(0.02, 0.55, 0.85), p.y + 0.15 * sin(p.x * 5.0 + t));
    vec2 q = vec2(p.x * 7.0, p.y * 7.0 - t * 0.9);
    vec4 h = textureLod(uAxNoise, (floor(q) + 0.5) / 256.0, 0.0);
    float b = length(fract(q) - 0.5 - (h.rg - 0.5) * 0.5) - 0.10 - 0.22 * h.a;
    col += vec3(0.4, 0.8, 1.0) * smoothstep(0.05, 0.0, abs(b)) * 0.6;
    if (!tall) { at.x = asp * 0.4; fit = asp * 0.66; }
    vec2 k = p - vec2(tall ? asp * 0.5 : asp * 0.86, tall ? 0.32 : 0.5);
    float can = max(abs(k.x) - 0.12, abs(k.y) - 0.26);
    col = mix(col, mix(vec3(0.75, 0.85, 0.95), vec3(0.1, 0.25, 0.8), step(abs(k.y), 0.15)) * (0.45 + 0.75 * exp(-pow((k.x + 0.05) * 14.0, 2.0))), smoothstep(0.006, 0.0, can));
  } else if (ad == 3) {
    // turning rings of light
    col = vec3(0.012, 0.012, 0.05) + tone * 0.12 * p.y;
    for (int i = 0; i < 3; i++) {
      vec2 q = turn(t * 0.25 * (float(i) + 1.0) + float(i)) * c;
      float r = length(q * vec2(1.0, 1.6 + float(i) * 0.5)) - 0.36 - 0.05 * float(i);
      col += mix(vec3(0.2, 0.3, 1.0), vec3(0.7, 0.2, 1.0), float(i) * 0.5) * exp(-abs(r) * 60.0) * 1.3;
    }
  } else if (ad == 4) {
    // planet rise
    vec2 q = c - vec2(asp * 0.22, -0.55);
    float r = length(q);
    col = vec3(0.004, 0.01, 0.04) + step(0.985, n1(floor(p * 60.0) / 256.0 * 7.0)) * 0.5;
    float lim = smoothstep(0.72, 0.70, r);
    vec3 pl = mix(vec3(0.01, 0.10, 0.35), vec3(0.15, 0.55, 0.9), n1(q * vec2(0.3, 0.9) + t * 0.004)) * (0.25 + 1.2 * smoothstep(0.2, 0.75, r));
    col = mix(col, pl, lim) + vec3(0.2, 0.6, 1.0) * exp(-abs(r - 0.71) * 26.0) * 0.9;
  } else if (ad == 5) {
    // equalizer
    float n = floor(p.x * 18.0);
    float h = 0.12 + 0.62 * n1(vec2(n * 0.137, floor(t * 6.0) * 0.031)) * (0.6 + 0.4 * sin(t * 2.0 + n));
    vec2 q = abs(fract(vec2(p.x * 18.0, p.y * 22.0)) - 0.5);
    float on = step(p.y, h) * step(q.x, 0.38) * step(q.y, 0.36);
    col = vec3(0.03, 0.0, 0.05) + mix(vec3(0.1, 0.4, 1.0), vec3(1.0, 0.05, 0.55), p.y * 1.5) * on * 0.8;
    shade = 0.5;
  } else if (ad == 6) {
    // race broadcast: checker and speed lines
    float sl = n1(vec2(p.x * 0.05 - t * 0.35, floor(p.y * 40.0) * 0.071));
    col = mix(vec3(0.16, 0.0, 0.0), vec3(0.9, 0.03, 0.02), smoothstep(0.5, 0.75, sl) + 0.35 * p.y);
    vec2 q = floor(vec2(p.x + p.y * 0.3, p.y) * 9.0);
    if (p.y < 0.23) col = mod(q.x + q.y, 2.0) < 1.0 ? vec3(0.85) : vec3(0.02);
    if (!tall) at.y = 0.64;
  } else if (ad == 7) {
    // layered ridges below a low sun
    col = mix(vec3(1.0, 0.42, 0.10), vec3(0.35, 0.05, 0.35), p.y);
    col = mix(col, vec3(1.0, 0.85, 0.5), smoothstep(0.21, 0.2, length(c - vec2(asp * 0.18, 0.02))));
    for (int i = 0; i < 4; i++) {
      float k = float(i);
      float y = 0.42 - k * 0.09 + 0.16 * (n1(vec2(p.x * 0.10 + k * 0.31 + t * 0.002 * (k + 1.0), k * 0.17)) - 0.5) * 2.0;
      col = mix(col, mix(vec3(0.7, 0.16, 0.2), vec3(0.06, 0.01, 0.10), k / 3.0), smoothstep(0.006, 0.0, p.y - y));
    }
  } else if (ad == 8) {
    // glass flacon in violet mist
    float m = n1(p * 0.16 + t * 0.006) * 0.6 + n1(p * 0.37 - t * 0.009) * 0.4;
    col = mix(vec3(0.10, 0.01, 0.20), vec3(0.85, 0.35, 0.95), smoothstep(0.35, 0.75, m));
    vec2 k = p - vec2(tall ? asp * 0.5 : asp * 0.14, tall ? 0.34 : 0.42);
    float f = max(abs(k.x) - 0.11, abs(k.y) - 0.17);
    f = min(f, max(abs(k.x) - 0.045, abs(k.y - 0.22) - 0.05));
    col = mix(col, vec3(1.0, 0.8, 0.95) * (0.3 + 0.9 * abs(k.x) * 8.0), smoothstep(0.008, 0.0, f));
    if (!tall) { at.x = asp * 0.6; fit = asp * 0.68; }
  } else {
    // drops of oil in front of a warm gradient
    col = mix(vec3(0.9, 0.16, 0.01), vec3(1.0, 0.5, 0.06), 0.5 + 0.5 * sin(p.x * 2.0 + t * 0.5) * p.y);
    float r = length(c * vec2(1.0, 1.0)) - 0.42;
    col = mix(col, vec3(1.0, 0.72, 0.25), smoothstep(0.01, 0.0, abs(r) - 0.03));
  }
  float a = word(p, at, size, fit, ad * 2, 0.62);
  float b = word(p, at - vec2(0.0, tall ? 0.14 : 0.30), size * 0.38, fit * 0.86, ad * 2 + 1, 0.42);
  col *= 1.0 - shade * smoothstep(0.35, 0.0, abs(p.y - at.y));
  return mix(col, ink, max(a, b));
}
void main() {
  vec2 size = vS.zw;
  vec2 p = vUv / size.y;
  float t = uAxTime + vS.y * 7.0;
  vec3 c = art(int(vS.x + 0.5), p, size.x / size.y, t);
  // diodes and module joints up close
  float px = max(fwidth(vUv.x), fwidth(vUv.y));
  float near_ = 1.0 - smoothstep(0.012, 0.05, px);
  if (near_ > 0.0) {
    vec2 q = abs(fract(vUv / 0.06) - 0.5);
    c *= mix(1.0, 1.5 * smoothstep(0.5, 0.2, max(q.x, q.y)), near_);
  }
  vec2 m = min(fract(vUv / 0.96), 1.0 - fract(vUv / 0.96)) * 0.96;
  c *= 1.0 - 0.25 * smoothstep(0.012 + px, 0.0, min(m.x, m.y)) * (1.0 - smoothstep(0.02, 0.1, px));
  vec3 v = normalize(cameraPosition - vAxW);
  gl_FragColor = vec4(axTone(axFog(c * vPow * 1.15 / uAxGrade.x, vAxW)), 1.0);
  #include <colorspace_fragment>
}`

// --- moving traffic ----------------------------------------------------------------------------
/**
 * Lights of cars on straight elevated or side roads. route: { x, z, dx, dz, length, y0, dy,
 * t0, t1, lanes: [lateral, ...] with the sign giving the direction, speed, gap }.
 */
export function createTraffic(ctx, routes) {
  const rand = makeRng('traffic')
  const A = []
  const B = []
  const C = []
  let n = 0
  for (const r of routes) {
    for (const lane of r.lanes) {
      const way = lane > 0 ? 1 : -1
      for (let t = rand() * r.gap; t < r.length; t += r.gap * (0.35 + rand() * 1.5)) {
        A.push(r.x, r.y0, r.z, r.length)
        B.push(r.dx, r.dz, way * r.speed * (0.85 + rand() * 0.3), t)
        C.push(lane, r.dy || 0, r.t0 || 0, r.t1 || 1)
        n++
      }
    }
  }
  if (!n) return null
  const g = instanced(ctx, QUAD, [0, 1, 2, 0, 2, 3], [['iA', Float32Array.from(A), 4], ['iB', Float32Array.from(B), 4], ['iC', Float32Array.from(C), 4]], n)
  return show(ctx, 'traffic', g, ctx.own(shaderMaterial(ctx, {
    vertex: /* glsl */ `
attribute vec4 iA, iB, iC;
varying vec3 vC;
varying vec3 vQ;
void main() {
  float t = mod(iB.w + iB.z * uAxTime, iA.w);
  vec3 dir = vec3(iB.x, 0.0, iB.y);
  vec3 side = vec3(-iB.y, 0.0, iB.x);
  vec3 p = iA.xyz + dir * t + side * iC.x + vec3(0.0, iC.y * smoothstep(iC.z, iC.w, t) + 0.75, 0.0);
  vec3 f = cameraPosition - p;
  float dist = length(f);
  f /= dist;
  float face = dot(f, dir) * sign(iB.z);
  vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), f) + vec3(1e-4, 0.0, 0.0));
  vec3 u = cross(f, r);
  float size = max(0.42, dist * 0.0026);
  // lamps sit 0.65 m from the middle, foreshortened from the side
  float gap = 0.65 * abs(dot(r, side));
  float half_ = gap + size;
  vQ = vec3(position.x * half_ / size, position.y, gap / size);
  float ends = smoothstep(0.0, 40.0, t) * smoothstep(iA.w, iA.w - 40.0, t);
  vC = (face > 0.0 ? vec3(1.0, 0.96, 0.88) * (0.5 + 2.4 * pow(face, 6.0)) : vec3(1.0, 0.04, 0.02) * 1.0) * ends * mix(1.0, 0.42 / size, 0.55);
  vAxW = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p + f * min(0.9, dist * 0.2) + r * position.x * half_ + u * position.y * size, 1.0);
  axFar();
}`,
    fragment: /* glsl */ `
varying vec3 vC;
varying vec3 vQ;
${OUTPUT}
void main() {
  float a = length(vec2(vQ.x - vQ.z, vQ.y)), b = length(vec2(vQ.x + vQ.z, vQ.y));
  float k = exp(-a * a * 14.0) + exp(-b * b * 14.0) + 0.12 * (max(1.0 - a, 0.0) + max(1.0 - b, 0.0));
  gl_FragColor = axOver(vC * k * 1.3 / uAxGrade.x, 0.0);
  #include <colorspace_fragment>
  gl_FragColor.a = 0.0;
}`,
    ...BLEND
  })), 955)
}

// --- streaks of car lamps on the wet road ------------------------------------------------------
/** Mirror images of head and tail lamps, stretched towards the viewer by the wet asphalt. */
export function createStreaks(ctx, capacity = 96) {
  const { THREE } = ctx
  const a = new Float32Array(capacity * 4)
  const b = new Float32Array(capacity * 4)
  const g = instanced(ctx, [-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], [0, 1, 2, 0, 2, 3], [['iA', a, 4], ['iB', b, 4]], 0)
  for (const k of ['iA', 'iB']) g.attributes[k].setUsage(THREE.DynamicDrawUsage)
  const mesh = show(ctx, 'streaks', g, ctx.own(shaderMaterial(ctx, {
    vertex: /* glsl */ `
attribute vec4 iA, iB; // lamp, height above the road | colour
varying vec4 vS; // distance from the lamp, to the camera, across, height of the lamp
varying vec4 vC; // colour, place along the streak
flat varying float vEye;
void main() {
  vec3 base = vec3(iA.x, iA.y - iA.w, iA.z);
  vec2 e = cameraPosition.xz - iA.xz;
  float D = length(e);
  e /= max(D, 1e-3);
  float eye = max(cameraPosition.y - base.y, 0.2);
  float mid = D * iA.w / (iA.w + eye);
  float to = min(D - 0.4, mid * 2.6 + 2.0);
  float x = mix(0.05, max(to, 0.1), position.y);
  float wide = 0.2 + 0.065 * x + D * 0.002;
  vec3 p = base + vec3(e.x * x - e.y * position.x * wide, 0.02, e.y * x + e.x * position.x * wide);
  vS = vec4(x, D, position.x, iA.w);
  vEye = eye;
  vC = vec4(iB.rgb, position.y);
  vAxW = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  axFar();
}`,
    fragment: /* glsl */ `
varying vec4 vS;
varying vec4 vC;
flat varying float vEye;
${OUTPUT}
void main() {
  float x = max(vS.x, 0.02), y = max(vS.y - vS.x, 0.05);
  vec4 big = texture2D(uAxNoise, vAxW.xz * 0.047 + 0.21);
  vec4 fine = texture2D(uAxNoise, vAxW.xz * 1.9);
  float el = vEye / y;
  float tilt = (vS.w / x - el) * 0.5;
  float s = 0.10 + 0.05 * big.g;
  float lobe = exp(-tilt * tilt / (s * s));
  float across = exp(-vS.z * vS.z * 5.0) * smoothstep(1.0, 0.7, abs(vS.z)) * smoothstep(1.0, 0.55, vC.w) * smoothstep(0.0, 0.08, vC.w);
  float fr = 0.02 + 0.98 * pow(1.0 - clamp(el / sqrt(1.0 + el * el), 0.0, 1.0), 5.0);
  vec3 c = vC.rgb * lobe * across * fr * (0.55 + fine.r * 0.9) * uAxWet.x;
  gl_FragColor = axOver(c / uAxGrade.x, 0.0);
  #include <colorspace_fragment>
  gl_FragColor.a = 0.0;
}`,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -6,
    ...BLEND
  })), 5)
  let n = 0
  return {
    mesh,
    begin() {
      n = 0
    },
    add(p, height, color, power) {
      if (n >= capacity || power < 0.01) return
      a.set([p[0], p[1], p[2], height], n * 4)
      b.set([color[0] * power, color[1] * power, color[2] * power, 0], n * 4)
      n++
    },
    end() {
      mesh.visible = n > 0
      g.instanceCount = n
      g.attributes.iA.needsUpdate = g.attributes.iB.needsUpdate = n > 0
    }
  }
}

// --- steam -------------------------------------------------------------------------------------
/** Vapour above street vents: [{ x, y, z }]. */
export function createSteam(ctx, vents) {
  if (!vents.length) return null
  const per = 7
  const A = []
  for (const [i, v] of vents.entries()) for (let k = 0; k < per; k++) A.push(v.x, v.y, v.z, k / per + i * 0.37)
  const g = instanced(ctx, QUAD, [0, 1, 2, 0, 2, 3], [['iA', Float32Array.from(A), 4]], vents.length * per)
  return show(ctx, 'steam', g, ctx.own(shaderMaterial(ctx, {
    vertex: /* glsl */ `
attribute vec4 iA;
varying vec4 vC;
varying vec3 vQ;
uniform vec3 uAxUp, uAxHorizon;
${GLOW_GLSL}
void main() {
  float life = fract(uAxTime * 0.11 + iA.w);
  float seed = fract(iA.w * 7.13);
  vec3 p = iA.xyz + vec3(life * 1.6 + 0.4 * sin(iA.w * 40.0 + uAxTime * 0.5), life * 5.2 + 0.2, 0.5 * sin(iA.w * 23.0) * life);
  float r = 0.35 + life * 1.9;
  float a = smoothstep(0.0, 0.12, life) * pow(1.0 - life, 1.6) * 0.34;
  a *= smoothstep(1.5, 5.0, distance(cameraPosition, p)) * smoothstep(170.0, 90.0, distance(cameraPosition, p));
  vC = vec4(axGlow(p, vec3(0.0, 0.7, 0.0)) * 0.34 + mix(uAxHorizon, uAxUp, 0.5), a);
  vQ = vec3(position.xy, seed + life * 0.25);
  vAxW = p;
  vec4 v = viewMatrix * vec4(p, 1.0);
  v.xy += position.xy * r;
  gl_Position = projectionMatrix * v;
}`,
    fragment: /* glsl */ `
varying vec4 vC;
varying vec3 vQ;
void main() {
  float n = texture2D(uAxNoise, vQ.xy * 0.13 + vQ.z).r * 0.65 + texture2D(uAxNoise, vQ.xy * 0.31 - vQ.z).g * 0.35;
  float r = length(vQ.xy);
  float a = vC.a * smoothstep(1.0, 0.2, r) * smoothstep(0.28, 0.68, n);
  gl_FragColor = vec4(axTone(axFog(vC.rgb, vAxW)), 1.0);
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}`,
    ...BLEND
  })), 940)
}
// --- harbour -----------------------------------------------------------------------------------
/**
 * Black water between the quay and the opposite bank. The panorama is looked up through the
 * plane of the far bank, so lights stay below their buildings while the viewer moves.
 */
export function createHarbour(ctx, { quad, level, normal, far, eye }) {
  const { THREE } = ctx
  const w = waterTexture()
  const g = ctx.own(new THREE.BufferGeometry())
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(quad.flatMap(([x, z]) => [x, level, z])), 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  g.computeBoundingSphere()
  const material = ctx.own(
    shaderMaterial(ctx, {
      side: THREE.DoubleSide,
      uniforms: {
        uWater: { value: ctx.texture(w.data, w.size, w.size, { aniso: 4 }) },
        uFar: { value: new THREE.Vector3(normal[0], normal[1], far) },
        uEye: { value: new THREE.Vector3(...eye) }
      },
      vertex: 'void main() { vAxW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); axFar(); }',
      fragment: /* glsl */ `
uniform sampler2D uWater;
uniform vec3 uFar, uEye;
${PANORAMA}
${GLOW_GLSL}
vec3 bank(vec3 r) {
  float q = dot(r.xz, uFar.xy);
  float t = q > 1e-3 ? min((uFar.z - dot(vAxW.xz, uFar.xy)) / q, 2600.0) : 2600.0;
  vec3 h = vAxW + r * max(t, 1.0) - uEye;
  return axPanorama(normalize(vec3(h.x, max(h.y, 0.0), h.z)));
}
void main() {
  vec3 v = cameraPosition - vAxW;
  float dist = length(v);
  v /= dist;
  float t = uAxTime;
  vec2 p = vAxW.xz;
  vec4 a = texture2D(uWater, p * 0.063 + t * vec2(0.010, 0.008));
  vec4 b = texture2D(uWater, p * 0.019 + t * vec2(-0.004, 0.0035) + 0.4);
  vec4 e = texture2D(uWater, p * 0.21 + t * vec2(0.02, -0.016));
  float near_ = 1.0 / (1.0 + dist * 0.012);
  vec2 s = (a.rg - 0.5) * 0.5 + (b.rg - 0.5) * 0.45 + (e.rg - 0.5) * 0.4 * near_;
  vec3 n = normalize(vec3(s.x * 0.17, 1.0, s.y * 0.17));
  float f = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
  vec3 r = reflect(-v, n);
  r.y = abs(r.y) + 0.002;
  // waves smear every light far towards the viewer
  vec3 c = vec3(0.0);
  float sum = 0.0;
  for (int i = 0; i < 6; i++) {
    float k = float(i);
    float w = exp(-k * 0.42);
    c += bank(normalize(vec3(r.x, r.y * 0.75 + k * (0.018 + 0.03 * (1.0 - near_)) + (e.b - 0.5) * 0.02, r.z))) * w;
    sum += w;
  }
  c *= f / sum * 1.25;
  c += (vec3(0.004, 0.012, 0.016) * uAxUp + vec3(0.004, 0.006, 0.007) * axGlow(vAxW, vec3(0.0, 1.0, 0.0))) ;
  gl_FragColor = vec4(axTone(axFog(c, vAxW)), 1.0);
  #include <colorspace_fragment>
}`
    })
  )
  const mesh = show(ctx, 'harbour', g, material, 20)
  mesh.frustumCulled = true
  return mesh
}

// --- ground ------------------------------------------------------------------------------------
/** Wet asphalt and paving of the streets beside the course, lit by the baked light map. */
export function groundMaterial(ctx, { paving = false } = {}) {
  return ctx.own(
    shaderMaterial(ctx, {
      head: true,
      defines: paving ? { PAVING: 1 } : {},
      vertex: /* glsl */ `
#ifdef PAVING
attribute vec3 aRoad;
varying vec3 vRoad;
#endif
varying vec3 vN;
void main() {
  vAxW = position;
  vN = normal;
  #ifdef PAVING
    vRoad = aRoad;
  #endif
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  axFar();
}`,
      fragment: /* glsl */ `
varying vec3 vN;
#ifdef PAVING
varying vec3 vRoad; // course position, distance from the road edge, dryness
#endif
${PANORAMA}
${GLOW_GLSL}
void main() {
  vec3 v = cameraPosition - vAxW;
  float dist = length(v);
  v /= dist;
  vec2 p = vAxW.xz;
  vec4 big = texture2D(uAxNoise, p * 0.011);
  vec4 mid = texture2D(uAxNoise, p * 0.071 + 0.2);
  vec4 fine = texture2D(uAxNoise, p * 0.83);
  vec3 alb = vec3(0.075, 0.076, 0.08) * (0.6 + big.r * 0.5 + (fine.r - 0.5) * 0.5);
  float wet = uAxWet.x;
  float pool = smoothstep(0.56, 0.70, big.g * 0.55 + mid.r * 0.45);
  float rough = mix(0.5, 0.06, pool);
  #ifdef PAVING
    // slabs, a dark drainage line and the kerb stone
    vec2 q = vRoad.xy / vec2(0.6, 0.6);
    float px = max(fwidth(q.x), fwidth(q.y));
    q.x += 0.5 * mod(floor(q.y), 2.0);
    vec2 e = abs(fract(q) - 0.5);
    float joint = smoothstep(0.46 - px, 0.49, max(e.x, e.y)) * (1.0 - smoothstep(0.15, 0.6, px));
    float tone = textureLod(uAxNoise, (floor(q) + 0.5) / 256.0, 0.0).a;
    alb = mix(vec3(0.15, 0.15, 0.155), vec3(0.20, 0.19, 0.18), tone * (1.0 - smoothstep(0.2, 0.8, px))) * (0.7 + mid.g * 0.5);
    alb *= 1.0 - 0.5 * joint;
    alb = mix(alb, vec3(0.24), step(0.98, vRoad.y) * step(vRoad.y, 1.3));
    // guidance strip for the blind
    alb = mix(alb, vec3(0.42, 0.28, 0.05), step(abs(vRoad.y - 3.1), 0.16) * 0.8);
    wet *= 1.0 - vRoad.z;
  #endif
  alb *= 1.0 - 0.45 * wet;
  vec3 N = normalize(vN + vec3(fine.g - 0.5, 0.0, fine.b - 0.5) * 0.05 * (1.0 - pool) / (1.0 + dist * 0.03));
  vec3 lamp = axGlow(vAxW, vec3(0.0, 1.0, 0.0));
  vec3 c = alb * (axAmbient(N) * 0.7 + lamp * 0.31831);
  float nv = max(dot(N, v), 0.0);
  vec3 r = reflect(-v, N);
  float fr = (0.02 + 0.98 * pow(1.0 - nv, 5.0)) * wet * mix(0.45, 1.0, pool);
  c += (axPanorama(vec3(r.x, abs(r.y) + rough * 0.25, r.z)) * 0.5 + lamp * 0.012) * fr;
  #ifdef AX_HEAD
    if (dist < 120.0) {
      vec3 l;
      float h = axHead(0, vAxW, l);
      c += alb * h * (max(l.y, 0.0) * 0.31831 + 0.02);
    }
  #endif
  gl_FragColor = vec4(axTone(axFog(c, vAxW)), 1.0);
  #include <colorspace_fragment>
}`
    })
  )
}

// --- street furniture --------------------------------------------------------------------------
export const PAINT = {
  steel: { color: [0.2, 0.21, 0.23], rough: 0.4, metal: 0.7, surf: SURF.metal },
  dark: { color: [0.035, 0.038, 0.044], rough: 0.45, metal: 0.4 },
  black: { color: [0.012, 0.013, 0.016], rough: 0.3, metal: 0.3 },
  concrete: { color: [0.36, 0.36, 0.36], rough: 0.88, surf: SURF.concrete },
  glass: { color: [0.1, 0.13, 0.15], rough: 0.06, surf: SURF.glass }
}
const lamp = (color, power, glow = GLOW.lamps) => ({ color, surf: SURF.lamp, glow, alpha: power })
const at = (m, x, y, z, ry = 0) => M.mul(m, M.t(x, y, z), M.ry(ry))
const post = (r0, r1, h, seg = 8) => lathe([[0, r0], [h, r1], [h, 0]], seg)
const upright = m => M.mul(m, M.rz(Math.PI / 2))

/** Slim street lamp. m: ground frame, x towards the road. Returns the place of the lamp head. */
export function streetLamp(kit, m, { height = 9, arm = 3.4, color, accent, lines }) {
  kit.add(post(0.13, 0.07, height, 7), PAINT.dark, upright(m))
  kit.add(post(0.21, 0.19, 0.85, 8), PAINT.dark, upright(m))
  kit.add(tube([[0, height - 0.12, 0], [arm * 0.35, height + 0.24, 0], [arm, height + 0.3, 0]], 0.05, 6), PAINT.dark, m)
  kit.add(box(1.5, 0.1, 0.34, 0.04, 1), PAINT.dark, at(m, arm, height + 0.27, 0))
  kit.add(block(1.3, 0.03, 0.24, { bottom: true }), lamp(color, 0.55), at(m, arm, height + 0.21, 0))
  // smaller head for the pavement
  kit.add(tube([[0, 4.7, 0], [-0.9, 4.82, 0]], 0.035, 5), PAINT.dark, m)
  kit.add(block(0.62, 0.06, 0.22, { bottom: true }), lamp([1, 0.72, 0.42], 0.4), at(m, -0.95, 4.76, 0))
  if (accent) {
    const a = M.apply(m, [0.12, 1.3, 0])
    const b = M.apply(m, [0.1, 3.1, 0])
    lines.line(a, b, 0.05, accent, { power: 1.3, halo: 0.22 })
  }
  return M.apply(m, [arm, height + 0.2, 0])
}

/** Signal mast with an arm above the lanes. m: x towards the road, z towards approaching cars. */
export function trafficLight(kit, halos, m, { arm = 6, height = 6.3 } = {}) {
  kit.add(post(0.14, 0.1, height, 8), PAINT.dark, upright(m))
  kit.add(tube([[0, height - 0.2, 0], [arm, height + 0.15, 0]], 0.07, 6), PAINT.dark, m)
  const head = (o, on) => {
    kit.add(extrude(roundedRect(0.4, 1.12, 0.08, 2), 0.24), PAINT.black, o)
    kit.add(extrude(roundedRect(0.62, 1.34, 0.1, 2), 0.02), PAINT.black, at(o, 0, 0, -0.1))
    const tones = [[1, 0.03, 0.02], [1, 0.45, 0.03], [0.05, 1, 0.45]]
    for (let i = 0; i < 3; i++) {
      const y = 0.34 - i * 0.34
      kit.add(extrude(Array.from({ length: 10 }, (_, k) => [Math.cos(k * 0.628) * 0.13, Math.sin(k * 0.628) * 0.13]), 0.04), i === on ? lamp(tones[i], 0.5) : { color: tones[i].map(v => v * 0.05), rough: 0.3 }, at(o, 0, y, 0.13))
      if (i === on) halos.add(...M.apply(o, [0, y, 0.2]), 0.55, tones[i], 0.7)
    }
  }
  head(at(m, arm - 0.3, height - 0.42, 0), 2)
  head(at(m, arm * 0.52, height - 0.5, 0), 2)
  head(at(m, 0.28, 3, 0.1), 2)
}

export function bollard(kit, m, color) {
  kit.add(lathe([[0, 0.11], [0.78, 0.1], [0.84, 0.07], [0.84, 0]], 9), PAINT.steel, upright(m))
  if (color) kit.add(lathe([[0.66, 0.108], [0.72, 0.106]], 9), lamp(color, 0.35), upright(m))
}

/** Glazed bus stop with a lit advertisement. m: x along the street, z towards the road. */
export function shelter(kit, screens, m, ad) {
  const w = 4.6
  kit.add(block(w, 0.14, 1.7), PAINT.dark, at(m, 0, 2.55, 0))
  kit.add(block(w - 0.3, 0.03, 0.4, { bottom: true }), lamp([0.8, 0.92, 1], 0.4), at(m, 0, 2.46, 0))
  for (const x of [-w / 2 + 0.08, w / 2 - 0.08]) for (const z of [-0.7, 0.7]) kit.add(block(0.08, 2.5, 0.08), PAINT.dark, at(m, x, 1.25, z))
  kit.add(block(w - 0.2, 1.9, 0.03), PAINT.glass, at(m, 0, 1.35, -0.72))
  kit.add(block(w * 0.62, 0.07, 0.42), PAINT.steel, at(m, -0.5, 0.48, -0.35))
  for (const x of [-1.6, 0.6]) kit.add(block(0.06, 0.45, 0.36), PAINT.steel, at(m, x, 0.24, -0.35))
  const s = at(m, w / 2 - 0.02, 1.4, 0, 0)
  kit.add(block(0.16, 2.1, 1.3), PAINT.dark, s)
  screens.add(M.mul(s, M.ry(Math.PI / 2), M.t(0, 0, 0.09)), 1.14, 1.86, ad, 0.8, ad)
  screens.add(M.mul(s, M.ry(-Math.PI / 2), M.t(0, 0, 0.09)), 1.14, 1.86, ad + 3, 0.8, ad)
}

/** Drinks machine, SURF 40 paints the rows of cans. m: z towards the customer. */
export function vending(kit, m, color) {
  kit.add(block(1.05, 1.86, 0.78), { color, rough: 0.35, metal: 0.1 }, at(m, 0, 0.93, 0))
  const g = new Geo(4, 6)
  for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) g.v((a - 0.5) * 0.86, 0.62 + b * 1.12, 0.395, 0, 0, 1, a, b)
  g.quad(0, 1, 2, 3)
  kit.add(g, { color: [1, 1, 1], surf: CITY_SURF.vending, glow: GLOW.lamps, rough: 0.2 }, m)
  kit.add(block(0.7, 0.2, 0.05), PAINT.black, at(m, 0, 0.34, 0.38))
}

/** Raised bed with a clipped hedge, optionally with a small tree. */
export function planter(kit, m, { w = 2.6, tree = false, seed = 0, light = null } = {}) {
  kit.add(block(w, 0.62, 0.95), { color: [0.09, 0.092, 0.098], rough: 0.6, surf: SURF.concrete }, at(m, 0, 0.31, 0))
  kit.add(box(w - 0.16, 0.6, 0.78, 0.18, 2), { color: [0.05, 0.11, 0.035], rough: 1, surf: SURF.hedge }, at(m, 0, 0.85, 0))
  if (light) kit.add(block(w - 0.1, 0.05, 0.97), lamp(light, 0.22), at(m, 0, 0.14, 0))
  if (tree) {
    const h = 2.6 + (seed % 5) * 0.16
    kit.add(tube([[0, 0.5, 0], [0.05, h * 0.6, 0.03], [0, h, 0]], t => 0.075 - t * 0.03, 6), { color: [0.09, 0.07, 0.05], rough: 0.95 }, m)
    const rand = makeRng(seed + 71)
    for (let i = 0; i < 5; i++) kit.add(ellipsoid(0.75 + rand() * 0.35, 0.6 + rand() * 0.3, 0.75 + rand() * 0.3, 9, 6), { color: [0.045 + rand() * 0.02, 0.1 + rand() * 0.04, 0.03], rough: 1, surf: SURF.hedge }, at(m, (rand() - 0.5) * 1.1, h + 0.1 + rand() * 0.9, (rand() - 0.5) * 1.1, rand() * 6))
  }
}

export function bin(kit, m) {
  kit.add(lathe([[0, 0.26], [0.9, 0.28], [0.96, 0.24], [0.96, 0]], 10), { color: [0.05, 0.09, 0.07], rough: 0.5, metal: 0.4 }, upright(m))
}

/** Delivery boxes on a trolley. */
export function crates(kit, m, seed) {
  const rand = makeRng(seed + 5)
  let y = 0.2
  kit.add(block(1.3, 0.08, 0.85), PAINT.steel, at(m, 0, 0.16, 0))
  for (let i = 0; i < 3; i++) {
    const h = 0.32 + rand() * 0.25
    const n = rand() > 0.5 ? 2 : 1
    for (let k = 0; k < n; k++) kit.add(block(1.15 / n - 0.03, h, 0.72), { color: rand() > 0.4 ? [0.3, 0.2, 0.11] : [0.12, 0.2, 0.34], rough: 0.9 }, at(m, (k - (n - 1) / 2) * (1.15 / n), y + h / 2, 0, (rand() - 0.5) * 0.12))
    y += h
    if (rand() > 0.8) break
  }
}

/** Food stall with cloth roof and paper lanterns. m: z towards the road. */
export function stall(kit, halos, letters, m, { color = [0.5, 0.03, 0.03], text = 'YATAI' } = {}) {
  kit.add(block(2.8, 0.95, 1.1), { color: [0.17, 0.09, 0.045], rough: 0.8, surf: SURF.planks }, at(m, 0, 0.48, 0))
  kit.add(block(3, 0.06, 1.3), { color: [0.3, 0.2, 0.12], rough: 0.6 }, at(m, 0, 0.98, 0.05))
  for (const x of [-1.38, 1.38]) for (const z of [-0.5, 0.5]) kit.add(block(0.07, 2.5, 0.07), { color: [0.12, 0.07, 0.04], rough: 0.8 }, at(m, x, 1.25, z))
  const roof = extrude([[-0.95, 0], [0.95, 0], [0.95, 0.06], [0, 0.5], [-0.95, 0.06]], 3.3)
  kit.add(roof, { color, rough: 0.9, surf: SURF.fabric }, M.mul(at(m, 0, 2.42, 0), M.ry(Math.PI / 2)))
  kit.add(block(3.3, 0.42, 0.03), { color, rough: 0.9, surf: SURF.fabric }, at(m, 0, 2.28, 0.95))
  letters.text(at(m, 0, 2.14, 0.98), text, 0.26, [0.9, 0.86, 0.75], { mode: INK.paint, weight: 0.6 })
  kit.add(block(2.5, 0.05, 0.12, { bottom: true }), lamp([1, 0.62, 0.3], 0.5), at(m, 0, 2.3, 0.1))
  for (const x of [-1.5, 1.5]) {
    kit.add(ellipsoid(0.17, 0.22, 0.17, 10, 8), lamp([1, 0.12, 0.03], 0.16), at(m, x, 2, 0.95))
    halos.add(...M.apply(m, [x, 2, 0.95]), 0.8, [1, 0.2, 0.05], 0.35)
  }
}

/** Surface patterns that only this world adds to the shared props material. */
export const CITY_SURF = { vending: 40, container: 41, deck: 42 }
export const KIT_SURF = /* glsl */ `
  else if (surf == ${CITY_SURF.vending}) {
    // rows of cans behind lit glass, always a few of the same kind side by side
    vec2 q = uv * vec2(6.0, 4.0);
    vec2 id = floor(q);
    vec2 f = fract(q) - vec2(0.5, 0.42);
    float h = h21(floor(id * vec2(0.34, 1.0)) + floor(vAxW.xz));
    float w = 0.04 + px * 4.0;
    float can = (1.0 - smoothstep(0.32 - w, 0.32 + w, abs(f.x))) * (1.0 - smoothstep(0.34 - w, 0.34 + w, abs(f.y)));
    vec3 tone = mix(vec3(0.5), 0.5 + 0.5 * cos(6.2832 * (h * 3.0 + vec3(0.0, 0.33, 0.67))), 0.6);
    vec3 c = mix(vec3(0.42, 0.47, 0.5) * (0.6 + 0.8 * uv.y), tone * (0.12 + 0.24 * exp(-pow((f.x + 0.1) * 5.0, 2.0))), can);
    glowCol = c * 0.8;
    albedo = vec3(0.02);
    rough = 0.1;
  } else if (surf == ${CITY_SURF.container}) {
    float k = abs(fract(uv.x / 0.28) - 0.5) * 2.0;
    float far_ = smoothstep(0.05, 0.2, px);
    bump = vec3((step(0.5, fract(uv.x / 0.28)) - 0.5) * 0.9 * (1.0 - far_), 0.0, 0.0);
    albedo *= (0.65 + grime.r * 0.5) * mix(0.8 + 0.3 * smoothstep(0.2, 0.6, k), 0.95, far_);
    albedo = mix(albedo, vec3(0.10, 0.045, 0.02), smoothstep(0.6, 0.8, grime.g) * 0.5);
  }
`

/** Freight containers stacked in rows. m: x along the stack. */
export function containers(kit, m, { rows = 2, high = 3, seed = 0 } = {}) {
  const tones = [[0.30, 0.05, 0.03], [0.03, 0.12, 0.26], [0.30, 0.17, 0.03], [0.04, 0.18, 0.12], [0.24, 0.24, 0.24], [0.17, 0.05, 0.11]]
  const rand = makeRng(seed + 311)
  for (let i = 0; i < rows; i++) {
    const h = 1 + Math.floor(rand() * high)
    for (let k = 0; k < h; k++) {
      const x = (i - (rows - 1) / 2) * 12.5 + (rand() - 0.5) * 0.3
      kit.add(block(12.1, 2.58, 2.44), { color: tones[Math.floor(rand() * tones.length)], rough: 0.6, metal: 0.2, surf: CITY_SURF.container }, at(m, x, 1.3 + k * 2.62, (rand() - 0.5) * 0.12))
    }
  }
}

/** Ship to shore crane. m: x along the quay, z towards the water. */
export function crane(kit, lines, halos, m, { height = 46, reach = 44, lift = 0.0 } = {}) {
  const red = { color: [0.42, 0.05, 0.03], rough: 0.5, metal: 0.3, surf: SURF.metal }
  const beam = (a, b, t) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const z = [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l]
    const x = Math.abs(z[1]) > 0.9 ? [1, 0, 0] : [z[2] / Math.hypot(z[0], z[2]), 0, -z[0] / Math.hypot(z[0], z[2])]
    const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]]
    kit.add(block(t, t, l, { bottom: true }), red, M.mul(m, M.basis(x, y, z, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2])))
  }
  const w = 9
  for (const x of [-w, w]) {
    beam([x, 0, -8], [x, height * 0.72, -7], 1.1)
    beam([x, 0, 8], [x, height, 6], 1.2)
    beam([x, height * 0.3, -7.6], [x, height * 0.3, 7.6], 0.9)
    beam([x, height * 0.3, -7.6], [x, height * 0.7, 6.6], 0.7)
    beam([x * 0.35, height * 0.7, -26], [x * 0.35, height * 0.7 + lift * reach, reach], 1)
    lines.line(M.apply(m, [x * 0.35, height, 6]), M.apply(m, [x * 0.35, height * 0.7 + lift * reach * 0.8, reach * 0.8]), 0.16, [0.25, 0.05, 0.04], { mode: LINE.cable })
    lines.line(M.apply(m, [x * 0.35, height, 6]), M.apply(m, [x * 0.35, height * 0.7, -24]), 0.16, [0.25, 0.05, 0.04], { mode: LINE.cable })
  }
  for (const y of [height * 0.72, height]) beam([-w, y, y === height ? 6 : -7], [w, y, y === height ? 6 : -7], 1)
  beam([-w, height * 0.7, 6.4], [w, height * 0.7, 6.4], 1.1)
  kit.add(block(8, 4, 9), { color: [0.3, 0.31, 0.32], rough: 0.6, surf: SURF.corrugated }, at(m, 0, height * 0.7 + 3, -19))
  for (let i = 0; i < 5; i++) halos.add(...M.apply(m, [0, height * 0.7 - 1.2, -18 + i * 13]), 2.2, [1, 0.86, 0.62], 1.1)
  halos.add(...M.apply(m, [0, height + 1.5, 6]), 2.4, HUE.red, 1.5, 1 + (height % 7))
}

// --- gantries ----------------------------------------------------------------------------------
/**
 * Start portal: two black pylons with light edges, a curved led header and the starting
 * lights. m: road frame, x right, z towards approaching drivers. w: lateral place of the pylons.
 */
export function startGantry(kit, { letters, lines, screens, halos }, m, w, clear = 6.6) {
  const H = clear + 3.1
  for (const s of [-1, 1]) {
    const o = at(m, s * w, 0, 0)
    kit.add(block(2.2, 0.8, 2.6), PAINT.concrete, at(o, 0, 0.2, 0))
    kit.add(extrude([[-0.75, 0], [0.75, 0], [0.45, H + 1.6], [-0.45, H + 1.6]], 1.5, 0.06), PAINT.black, o)
    for (const z of [0.78, -0.78]) {
      for (const x of [-1, 1]) lines.line(M.apply(o, [x * 0.76, 0.7, z]), M.apply(o, [x * 0.46, H + 1.6, z]), 0.07, HUE.red, { power: 1.8, halo: 0.3 })
      letters.text(at(o, 0, H - 0.4, z > 0 ? z + 0.02 : z - 0.02, z > 0 ? 0 : Math.PI), 'APEX', 0.9, HUE.white, { mode: INK.solid, vertical: true, power: 1.3 })
    }
  }
  // header, slightly bowed in plan
  const n = 14
  const W = w - 0.4
  for (const [z0, turn] of [[0.55, 0], [-0.55, Math.PI]]) {
    for (let i = 0; i < n; i++) {
      const x = lerp(-W, W, (i + 0.5) / n)
      kit.add(block((2 * W) / n + 0.02, 2.5, 0.14, { bottom: true }), PAINT.black, at(m, x, clear + 1.35, z0, 0))
    }
    const f = at(m, 0, clear + 1.35, z0 + (turn ? -0.09 : 0.09), turn)
    letters.text(at(f, 0, -0.12, 0), 'APEX NIGHT CIRCUIT', 1.06, HUE.white, { mode: INK.solid, weight: 0.6, power: 1.7, fit: W * 1.36 })
    letters.text(at(f, 0, -0.9, 0), 'START  FINISH', 0.42, HUE.red, { mode: INK.solid, weight: 0.55, power: 1.6, tracking: 3 })
    for (const s of [-1, 1]) screens.add(at(f, s * W * 0.84, 0, 0), W * 0.24, 2.1, 6, 1, 2)
  }
  for (const y of [clear + 0.08, clear + 2.62]) for (const z of [0.64, -0.64]) lines.line(M.apply(m, [-W, y, z]), M.apply(m, [W, y, z]), 0.07, HUE.red, { power: 2, halo: 0.3 })
  kit.add(block(2 * W, 0.12, 1.1, { bottom: true }), PAINT.dark, at(m, 0, clear + 0.06, 0))
  kit.add(block(2 * W, 0.12, 1.1), PAINT.dark, at(m, 0, clear + 2.64, 0))
  // five double lamps for the countdown
  const housing = extrude(roundedRect(0.66, 1.22, 0.1, 3), 0.3, 0.02)
  const lens = lathe([[-0.02, 0.18], [0.05, 0.17], [0.09, 0.1], [0.1, 0]], 14)
  for (let i = 0; i < 5; i++) {
    const o = at(m, (i - 2) * 0.98, clear - 0.6, 0.66)
    kit.add(housing, PAINT.dark, o)
    for (const y of [0.29, -0.29]) {
      const g = lens.clone()
      for (let k = 0; k < g.nv; k++) g.uv[k * 2] = i
      kit.add(g, { color: [0.3, 0.02, 0.02], rough: 0.3, glow: GLOW.start }, M.mul(o, M.t(0, y, 0.16), M.ry(-Math.PI / 2)))
    }
  }
}

/** Motorway sign bridge. boards: [{ x, w, h, lines: [text, ...], color, arrow }]. */
export function signBridge(kit, { letters }, m, w, clear, boards) {
  const steel = PAINT.steel
  for (const s of [-1, 1]) {
    kit.add(block(1, 1, 1), PAINT.concrete, at(m, s * w, 0.3, 0))
    kit.add(post(0.2, 0.16, clear + 2.6, 9), steel, upright(at(m, s * w, 0, 0)))
  }
  for (const y of [clear + 0.5, clear + 2.2]) kit.add(tube([[-w, y, 0], [w, y, 0]], 0.09, 6), steel, m)
  const n = Math.round(w)
  for (let i = 0; i < n; i++) {
    const a = lerp(-w, w, i / n)
    const b = lerp(-w, w, (i + 1) / n)
    kit.add(tube([[a, clear + (i % 2 ? 0.5 : 2.2), 0], [b, clear + (i % 2 ? 2.2 : 0.5), 0]], 0.04, 4), steel, m)
  }
  for (const b of boards) {
    const o = at(m, b.x, clear + b.h / 2 - 0.1, 0.3)
    kit.add(extrude(roundedRect(b.w, b.h, 0.16, 3), 0.08), { color: [0.7, 0.72, 0.72], rough: 0.4 }, o)
    kit.add(extrude(roundedRect(b.w - 0.14, b.h - 0.14, 0.12, 3), 0.1), { color: b.color, rough: 0.45, surf: SURF.lamp, glow: GLOW.lamps, alpha: 0.16 }, o)
    const rows = b.lines.length
    b.lines.forEach((t, i) => letters.text(at(o, b.arrow ? 0.35 : 0, b.h * (0.5 - (i + 0.86) / (rows + 0.55)), 0.07), t, Math.min(0.52, (b.h / rows) * 0.52), [0.95, 0.97, 1], { mode: INK.solid, weight: 0.5, power: 0.9, fit: b.w * 0.74 }))
    if (b.arrow) letters.text(at(o, -b.w * 0.41, -0.2, 0.07), b.arrow, 0.55, [0.95, 0.97, 1], { mode: INK.solid, weight: 0.6, power: 0.9 })
    // luminaires below the board
    kit.add(block(b.w * 0.8, 0.1, 0.2), steel, at(m, b.x, clear - 0.22, 0.85))
  }
}

/** Led board with running arrows for the outside of bends. m: z towards the approaching driver. */
export function chevronBoard(kit, letters, m, dir, color) {
  kit.add(block(2.5, 1.15, 0.12, { bottom: true }), PAINT.black, at(m, 0, 1.75, 0))
  for (const x of [-0.9, 0.9]) kit.add(block(0.08, 1.3, 0.08), PAINT.dark, at(m, x, 0.6, -0.05))
  letters.text(at(m, 0, 1.4, 0.08), dir < 0 ? '<<<' : '>>>', 0.72, color, { mode: INK.run, weight: 0.8, power: 1.9, tracking: 1.6, seed: 0 })
}

// --- elevated roads and the bridge -------------------------------------------------------------
/** Height of a route: level, then a smooth ramp between t0 and t1. */
export const routeY = (r, t) => r.y0 + (r.dy || 0) * smooth(r.t0 || 0, r.t1 || 1, t)
const routeP = (r, t, lat, y) => [r.x + r.dx * t - r.dz * lat, routeY(r, t) + y, r.z + r.dz * t + r.dx * lat]

/** Box girder deck with parapets along a straight route. */
export function deck(city, lines, r, from, to, { half = 7.4, depth = 1.9, color = [0.3, 0.3, 0.31], light = null, step = 24, rail = 1.05 } = {}) {
  const n = Math.max(1, Math.round((to - from) / step))
  const o = { color, style: FAC.blank }
  const P = (t, lat, y) => routeP(r, t, lat, y)
  for (let i = 0; i < n; i++) {
    const a = lerp(from, to, i / n)
    const b = lerp(from, to, (i + 1) / n)
    for (const s of [-1, 1]) {
      // outside of parapet and slab, sloping web, underside, inner face
      const [p, q] = s > 0 ? [b, a] : [a, b]
      city.face(P(p, s * half, -0.4), P(q, s * half, -0.4), P(q, s * half, rail), P(p, s * half, rail), { ...o, u: 0 })
      city.face(P(p, s * half * 0.5, -depth), P(q, s * half * 0.5, -depth), P(q, s * half, -0.4), P(p, s * half, -0.4), { ...o, color: color.map(v => v * 0.8) })
      city.face(P(q, s * (half - 0.25), 0), P(p, s * (half - 0.25), 0), P(p, s * (half - 0.25), rail), P(q, s * (half - 0.25), rail), o)
      if (light) lines.line(P(a, s * (half + 0.04), -0.24), P(b, s * (half + 0.04), -0.24), 0.09, light, { power: 1.1, halo: 0.25 })
    }
    city.face(P(a, -half * 0.5, -depth), P(b, -half * 0.5, -depth), P(b, half * 0.5, -depth), P(a, half * 0.5, -depth), { ...o, color: color.map(v => v * 0.75) })
    city.face(P(a, half, 0), P(b, half, 0), P(b, -half, 0), P(a, -half, 0), { ...o, color: [0.05, 0.05, 0.053] })
  }
}

/** Hammerhead pillar below a deck. */
export function pillar(city, r, t, ground, { half = 7.4, depth = 1.9, color = [0.3, 0.3, 0.31] } = {}) {
  const top = routeY(r, t) - depth
  if (top - ground < 1.5) return
  const o = { color, style: FAC.blank }
  const c = routeP(r, t, 0, 0)
  const f = facing([c[0] - r.dz * -1.9 - r.dx * 1.1, c[2] + r.dx * -1.9 - r.dz * 1.1], [c[0] - r.dz * 1.9 - r.dx * 1.1, c[2] + r.dx * 1.9 - r.dz * 1.1])
  city.box(f, 0, 3.8, ground - 1, top - 1.6, -2.2, 0, o, { back: true, top: false })
  // cross head widens upwards
  const w = half * 0.55
  const a = f.at(1.9 - 1.9, 0)
  const b = f.at(1.9 + 1.9, 0)
  const a1 = f.at(1.9 - w, 0)
  const b1 = f.at(1.9 + w, 0)
  const y0 = top - 1.6
  const back = -2.2
  const a2 = f.at(0, back)
  const b2 = f.at(3.8, back)
  const a3 = f.at(1.9 - w, back)
  const b3 = f.at(1.9 + w, back)
  city.wall(a, b, y0, top, o, a1, b1)
  city.wall(b2, a2, y0, top, o, b3, a3)
  city.face([b[0], y0, b[1]], [b2[0], y0, b2[1]], [b3[0], top, b3[1]], [b1[0], top, b1[1]], o)
  city.face([a2[0], y0, a2[1]], [a[0], y0, a[1]], [a1[0], top, a1[1]], [a3[0], top, a3[1]], o)
}

/** Suspension bridge between t0 and t1 of a route. Everything glows from below. */
export function suspension(city, lines, halos, r, t0, t1, { half = 8.2, water = -2, tower = 118, tint = HUE.cyan } = {}) {
  const span = t1 - t0
  const at1 = t0 + span * 0.24
  const at2 = t1 - span * 0.24
  const stone = { color: [0.42, 0.44, 0.47], style: FAC.blank, kind: 1 }
  for (const t of [at1, at2]) {
    for (const s of [-1, 1]) {
      // legs lean inwards
      const leg = (y0, y1, k0, k1) => {
        const e = (k, w, d) => {
          const c = routeP(r, t, s * lerp(half + 2.4, half - 0.6, k), 0)
          return [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([a, b]) => [c[0] - r.dz * a * w - r.dx * b * d, c[2] + r.dx * a * w - r.dz * b * d])
        }
        city.prism(e(k0, 1.7, 2.6), y0, y1, { ...stone, top: e(k1, 1.5, 2.2), base: water, volume: false })
      }
      const mid = routeY(r, t) + 4
      leg(water - 2, mid, 0, 0.35)
      leg(mid, tower, 0.35, 1)
      const p = routeP(r, t, s * (half - 0.6), 0)
      halos.add(p[0], tower + 2.4, p[2], 4.5, HUE.red, 1.8, 1 + t * 0.01)
      for (const d of [-2.4, 2.4]) lines.line([routeP(r, t + d, s * (half + 1.2), 0)[0], mid, routeP(r, t + d, s * (half + 1.2), 0)[2]], [routeP(r, t + d, s * (half - 0.4), 0)[0], tower, routeP(r, t + d, s * (half - 0.4), 0)[2]], 0.35, tint, { power: 1.1, halo: 0.6 })
    }
    for (const y of [tower - 5, lerp(routeY(r, t), tower, 0.55)]) {
      const c = routeP(r, t, 0, 0)
      const f = facing([c[0] + r.dz * half - r.dx * 1.6, c[2] - r.dx * half - r.dz * 1.6], [c[0] - r.dz * half - r.dx * 1.6, c[2] + r.dx * half - r.dz * 1.6])
      city.box(f, 0, f.w, y - 2.4, y + 2.4, -3.2, 0, stone, { back: true, under: true })
    }
  }
  // main cables: parabola between the towers, straight to the anchorages
  const y = t => {
    const deckAt = routeY(r, t)
    if (t < at1) return lerp(routeY(r, t0) + 2, tower - 1, (t - t0) / (at1 - t0))
    if (t > at2) return lerp(tower - 1, routeY(r, t1) + 2, (t - at2) / (t1 - at2))
    const q = (t - at1) / (at2 - at1)
    return lerp(deckAt + 5, tower - 1, (2 * q - 1) ** 2)
  }
  const n = Math.round(span / 12)
  for (const s of [-1, 1]) {
    let prev = null
    for (let i = 0; i <= n; i++) {
      const t = lerp(t0, t1, i / n)
      const c = routeP(r, t, s * (half - 0.4), 0)
      const p = [c[0], y(t), c[2]]
      if (prev) lines.line(prev, p, 0.42, tint, { power: 0.75, halo: 0.5 })
      const h = routeY(r, t) + 1
      if (p[1] > h + 1.5) lines.line([c[0], h, c[2]], p, 0.13, [0.55, 0.75, 0.9], { power: 0.28 })
      halos.add(p[0], p[1], p[2], 1.3, [0.8, 0.95, 1], 0.7)
      if (i % 2) {
        const q = routeP(r, t, s * half, 0)
        halos.add(q[0], h + 7, q[2], 2.6, [1, 0.78, 0.5], 1.2)
        lines.line([q[0], h, q[2]], [q[0], h + 7, q[2]], 0.12, [0.1, 0.1, 0.11], { mode: LINE.cable })
      }
      prev = p
    }
  }
}

/** Big wheel. m: centre of the axle, z along the axle. */
export function ferrisWheel(lines, halos, city, m, radius, ground) {
  const P = (a, r, z) => M.apply(m, [Math.cos(a) * r, Math.sin(a) * r, z])
  const n = 36
  for (const z of [-1.6, 1.6]) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU
      const b = ((i + 1) / n) * TAU
      lines.line(P(a, radius, z), P(b, radius, z), 0.34, i % 6 < 3 ? HUE.magenta : HUE.cyan, { power: 1.25, halo: 0.7 })
      lines.line(P(a, radius * 0.86, z), P(b, radius * 0.86, z), 0.16, HUE.violet, { power: 0.9 })
      if (i % 2 === 0) lines.line(P(a, 2, z * 0.4), P(a, radius, z), 0.12, i % 4 ? HUE.cyan : HUE.pink, { power: 0.75, mode: LINE.run, seed: i })
    }
  }
  for (let i = 0; i < 18; i++) {
    const p = P(((i + 0.5) / 18) * TAU, radius + 1.6, 0)
    halos.add(p[0], p[1], p[2], 2.2, i % 3 ? [1, 0.75, 0.45] : HUE.pink, 0.9)
    const f = facing([p[0] - m[0] * 1.3, p[2] - m[8] * 1.3], [p[0] + m[0] * 1.3, p[2] + m[8] * 1.3])
    city.box(f, 0, 2.6, p[1] - 1.5, p[1] + 1.2, -1.1, 1.1, { style: FAC.glow, color: [1, 0.7, 0.4], power: 0.07 }, { back: true, under: true })
  }
  halos.add(...M.apply(m, [0, 0, 2.4]), 7, HUE.magenta, 1.2)
  const foot = m[7] - ground
  for (const z of [-3.4, 3.4]) for (const x of [-1, 1]) lines.line(M.apply(m, [0, 0, z * 0.7]), M.apply(m, [x * radius * 0.42, -foot, z * 2]), 0.8, [0.8, 0.85, 1], { power: 0.22 })
}

/** Railing with posts along points [[x, y, z], ...]. */
export function railing(lines, points, { height = 1.1, color = [0.3, 0.32, 0.34] } = {}) {
  const lift = (p, h) => [p[0], p[1] + h, p[2]]
  for (let i = 0; i < points.length; i++) {
    lines.line(points[i], lift(points[i], height), 0.06, color, { mode: LINE.cable })
    if (i) for (const h of [height, height * 0.55]) lines.line(lift(points[i - 1], h), lift(points[i], h), h === height ? 0.06 : 0.035, color, { mode: LINE.cable })
  }
}
