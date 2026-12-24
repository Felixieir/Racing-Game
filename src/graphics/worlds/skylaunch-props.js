// Everything SKY LAUNCH is furnished with: the steel ramp and its portal, the run-up with its
// lights, the measured landing field, led displays, balloons and the light show in the sky.
import { box, ellipsoid, Geo, lathe, M, tube, V } from '../core/geo.js'
import { ATLAS, glyphDistance, glyphIndex, glyphWidth } from '../core/font.js'
import { clamp, lerp, smooth, TAU } from '../core/math.js'
import { shaderMaterial } from '../core/shaderlib.js'
import { block, GLOW, SURF } from './kit.js'
import { INK, LINE } from './neon-props.js'
import { sweep } from './verge.js'

export const CYAN = [0.02, 0.62, 1]
export const ORANGE = [1, 0.3, 0.025]
export const PURE = [0.86, 0.94, 1]
export const WHITE = { color: [0.6, 0.61, 0.62], rough: 0.38 }
export const DARK = { color: [0.045, 0.048, 0.055], rough: 0.5, metal: 0.25 }
export const STEEL = { color: [0.42, 0.43, 0.45], rough: 0.42, metal: 0.8, surf: SURF.metal }
export const SAFETY = { color: [0.66, 0.15, 0.012], rough: 0.4 }
export const CONCRETE = { color: [0.36, 0.36, 0.35], rough: 0.88, surf: SURF.concrete }
const GRAPHITE = { color: [0.1, 0.105, 0.115], rough: 0.45, metal: 0.5, surf: SURF.metal }

/** Colour of every hundred metres behind the launch edge: the further, the hotter. */
export const ZONES = [[0.5, 0.52, 0.55], [0.02, 0.4, 0.55], [0.02, 0.13, 0.55], [0.17, 0.04, 0.5], [0.52, 0.02, 0.3], [0.6, 0.03, 0.025], [0.68, 0.19, 0.01], [0.7, 0.48, 0.03]]
const zone = d => ZONES[clamp(Math.floor(d / 100), 0, ZONES.length - 1)]
const bright = c => c.map(v => v / Math.max(...c))

/** Frames along the course: x right, y up, z against the driving direction, y above the road. */
export const framer = path => {
  const p = {}
  return (s, lat = 0, y = 0, turn = 0) => {
    path.at(s, p)
    // open courses go on straight beyond their ends
    const over = path.closed ? 0 : s < 0 ? s : Math.max(0, s - path.length)
    return M.mul(M.t(p.x + p.rx * lat + p.fx * over, p.y + y, p.z + p.rz * lat + p.fz * over), M.ry(p.yaw + turn))
  }
}
const spot = m => [m[3], m[7], m[11]]
const mix3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t))

/** Tapered mast with hard edges: [width, depth] at the foot and at the top, lean shifts the top. */
export function spire(h, [w0, d0], [w1, d1], lean = 0) {
  const g = new Geo(24, 36)
  const c = [[-1, 1], [1, 1], [1, -1], [-1, -1]]
  for (let i = 0; i < 4; i++) {
    const [p, q] = [c[i], c[(i + 1) % 4]]
    const [nx, nz] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
    const slope = (nx ? w0 - w1 : d0 - d1) / 2 / h
    const l = Math.hypot(1, slope)
    const wide = nx ? d0 : w0
    const a = g.nv
    for (const [e, u, t] of [[p, 0, 0], [q, wide, 0], [q, wide, 1], [p, 0, 1]]) g.v((e[0] * lerp(w0, w1, t)) / 2 + lean * t, h * t, (e[1] * lerp(d0, d1, t)) / 2, nx / l, slope / l, nz / l, u, h * t)
    g.quad(a, a + 1, a + 2, a + 3)
  }
  const a = g.nv
  for (const e of c) g.v((e[0] * w1) / 2 + lean, h, (e[1] * d1) / 2, 0, 1, 0, e[0], e[1])
  g.quad(a, a + 1, a + 2, a + 3)
  return g
}

// --- markings ----------------------------------------------------------------------------------
/** Paint and light of run-up, ramp and landing field for createRoad({ marks, emissive }). */
export function jumpMarks(THREE, jumps, half, field) {
  const shot = new THREE.Vector4(-1e5, 0, -1e5, 0)
  const list = jumps.length ? jumps : [{ start: 1e6, end: 1e6, from: 1e6, to: 1e6 }]
  return {
    /** Course position and strength of the flying car, the same of the last touch down. */
    shot,
    marks: {
      uniforms: {
        uJump: { value: list.map(j => new THREE.Vector4(j.start, j.end, j.from, j.to)) },
        uShot: { value: shot },
        uField: { value: new THREE.Vector2(half, field) },
        uZone: { value: ZONES.map(c => new THREE.Vector3(...c)) }
      },
      glsl: MARKS.replaceAll('JUMPS', list.length)
    },
    emissive: GLOWS.replaceAll('JUMPS', list.length)
  }
}

const MARKS = /* glsl */ `
uniform sampler2D uAxGlyph;
uniform vec4 uJump[JUMPS]; // foot of the ramp, launch edge, landing field from and to
uniform vec4 uShot;
uniform vec2 uField;       // half width of the course and of the paved field
uniform vec3 uZone[${ZONES.length}];
float digit(int d, vec2 p, float aa) {
  vec2 q = vec2((p.x * 6.0 + 2.0) / 8.0, (p.y * 6.0 + 1.0) / 8.0);
  if (q.x < 0.02 || q.x > 0.98 || q.y < 0.02 || q.y > 0.98) return 0.0;
  int i = ${glyphIndex('0')} + d;
  vec2 cell = vec2(float(i % ${ATLAS.cols}), float(i / ${ATLAS.cols}));
  float f = (1.0 - textureLod(uAxGlyph, (cell + q) / ${ATLAS.cols}.0, 0.0).r) * 2.0;
  return smoothstep(0.62 + aa, 0.62 - aa, f);
}
// p in cap heights, centred below the number
float number(float value, vec2 p, float aa) {
  int v = int(value + 0.5);
  int n = v > 999 ? 4 : v > 99 ? 3 : v > 9 ? 2 : 1;
  float q = p.x / 0.94 + float(n) * 0.5;
  int i = int(floor(q));
  if (q < 0.0 || i >= n || p.y < -0.1 || p.y > 1.1) return 0.0;
  int pw = 1;
  for (int k = 1; k < 4; k++) if (k < n - i) pw *= 10;
  return digit((v / pw) % 10, vec2((fract(q) - 0.5) * 0.94 + 0.3333, p.y), aa);
}
void roadMarks(float s, float x, float fs, float fx, vec4 mid, inout vec3 albedo, inout float rough, inout vec3 ink, inout float paint) {
  float ax = abs(x);
  float half_ = uField.x;
  vec3 orange = vec3(0.7, 0.17, 0.012);
  for (int j = 0; j < JUMPS; j++) {
    vec4 J = uJump[j];
    if (s > J.x - 430.0 && s < J.x && ax < half_) {
      // run-up: metres to the launch edge, then arrows
      float d = J.y - s;
      float k = floor(d / 100.0 + 0.5) * 100.0;
      if (k > J.y - J.x + 8.0 && J.y - k > 40.0) {
        float c = number(k, vec2(x / 3.7, (k - d + 6.0) / 12.0), clamp(max(fs / 12.0, fx / 3.7) * 4.0, 0.02, 1.0));
        ink = mix(ink, vec3(0.74), step(paint, c));
        paint = max(paint, c);
      }
      float r = J.x - s;
      if (r < 92.0 && r > 3.0 && abs(k - d) > 8.0) {
        float c = band(mod(s + ax * 0.9, 12.0) - 6.0, 2.2, fs + fx * 0.9) * smoothstep(half_ - 2.1, half_ - 2.3, ax);
        ink = mix(ink, orange, c);
        paint = max(paint, c);
      }
    } else if (s >= J.x && s < J.y && ax < half_ + 0.1) {
      // deck of steel plates with a lighter border, hazard stripes at the edge
      vec3 deck = vec3(0.075, 0.08, 0.09) * (0.75 + mid.r * 0.5);
      float joint = max(band(mod(s, 5.0) - 2.5, 0.05, fs), band(mod(ax, 3.0) - 1.5, 0.04, fx));
      deck *= 1.0 - joint * 0.55;
      float on = smoothstep(0.0, 1.5, s - J.x);
      albedo = mix(albedo, deck, on);
      rough = mix(rough, 0.5 + mid.g * 0.16, on);
      float c = band(ax - half_ + 0.62, 0.8, fx);
      ink = mix(ink, orange, c);
      paint = max(paint, c);
      float z = J.y - s;
      if (z < 4.0) {
        float w = fs + fx;
        float h = clamp((abs(fract((s + ax) / 2.4) - 0.5) - 0.25) * 2.4 / max(w, 1e-3) + 0.5, 0.0, 1.0);
        ink = mix(vec3(0.012), vec3(0.78, 0.5, 0.02), h);
        paint = 1.0;
      }
    } else if (s >= J.z && s <= J.w) {
      // landing field: ladder of ten metre lines, numbers, border in the colour of the zone
      float d = s - J.y;
      float beside = step(half_ + 0.5, ax);
      float c = band(mod(d + 5.0, 10.0) - 5.0, 0.2, fs) * beside * step(ax, uField.y - 0.9);
      c = max(c, band(mod(d + 25.0, 50.0) - 25.0, 0.55, fs));
      float k = floor(d / 50.0) * 50.0;
      if (beside > 0.5) c = max(c, number(k, vec2((ax - half_ - 13.0) * sign(x) / 5.6, (d - k - 1.4) / 7.4), clamp(max(fs / 7.4, fx / 5.6) * 4.0, 0.02, 1.0)));
      float h = floor(d / 100.0) * 100.0;
      if (ax < half_ - 1.4) c = max(c, number(h, vec2(x / 3.7, (d - h - 2.2) / 13.0), clamp(max(fs / 13.0, fx / 3.7) * 4.0, 0.02, 1.0)));
      ink = mix(ink, vec3(0.74), step(paint, c));
      paint = max(paint, c);
      float border = band(ax - uField.y + 3.0, 3.6, fx);
      float gap = 1.0 - band(mod(d + 5.0, 10.0) - 5.0, 0.5, fs);
      ink = mix(ink, uZone[int(clamp(floor(d / 100.0), 0.0, ${ZONES.length - 1}.0))], border * gap);
      paint = max(paint, border);
      // a stripe of the zone colour also runs along the course
      float inner = band(ax - half_ - 0.75, 0.7, fx);
      ink = mix(ink, uZone[int(clamp(floor(d / 100.0), 0.0, ${ZONES.length - 1}.0))], inner);
      paint = max(paint, inner);
    }
  }
}
`
const GLOWS = /* glsl */ `
#define ROAD_GLOW 1
vec3 roadGlow(float s, float x, float fs, float fx) {
  vec3 c = vec3(0.0);
  float a = abs(s - uShot.x), b = abs(s - uShot.z);
  if (uShot.y > 0.0) c += vec3(0.02, 0.62, 1.0) * uShot.y * (band(a, 0.8, fs) * 2.4 + exp(-a * 0.5) * 0.4);
  if (uShot.w > 0.0) c += vec3(1.0, 0.3, 0.025) * uShot.w * (band(b, 0.9, fs) * 2.6 + exp(-b * 0.5) * 0.5);
  // arrows of light run up the ramp
  for (int j = 0; j < JUMPS; j++) {
    vec4 J = uJump[j];
    if (s < J.x + 2.0 || s > J.y - 4.6 || abs(x) > uField.x - 1.7) continue;
    float q = (s + abs(x) * 1.1) / 7.0;
    float on = band((fract(q) - 0.5) * 7.0, 0.34, fs + fx * 1.1);
    float run = pow(0.5 + 0.5 * cos((floor(q) - uAxTime * 6.0) * 1.2566), 5.0);
    c += mix(vec3(0.02, 0.62, 1.0), vec3(1.0, 0.3, 0.025), smoothstep(0.1, 0.85, (s - J.x) / (J.y - J.x))) * on * (0.2 + 1.9 * run);
  }
  return c / uAxGrade.x;
}
`

// --- led displays ------------------------------------------------------------------------------
/** Displays of single leds whose text may change in every frame. One draw call for all of them. */
export function createDisplays(ctx, { cols = 16, rows = 16 } = {}) {
  const { THREE } = ctx
  const data = new Uint8Array(cols * rows)
  const map = ctx.texture(data, cols, rows, { format: THREE.RedFormat, clamp: true, mipmaps: false })
  const pos = []
  const uv = []
  const par = []
  const col = []
  const said = []
  const api = {
    /** n characters of row r, h: height of the field, m: its centre with z towards the reader. */
    field(m, r, n, h, color, power = 1.5) {
      const w = (n * h * 8) / 11
      for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const p = M.apply(m, [(a - 0.5) * w, (b - 0.5) * h, 0])
        pos.push(p[0], p[1], p[2])
        uv.push(a * n, b)
        par.push(r, n)
        col.push(color[0] * power, color[1] * power, color[2] * power)
      }
      return w
    },
    set(r, text) {
      if (said[r] === text) return
      said[r] = text
      for (let i = 0; i < cols; i++) data[r * cols + i] = i < text.length && text[i] !== ' ' ? glyphIndex(text[i]) + 1 : 0
      map.needsUpdate = true
    },
    finish() {
      if (!pos.length) return null
      const n = pos.length / 3
      const g = ctx.own(new THREE.BufferGeometry())
      g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pos), 3))
      g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(uv), 2))
      g.setAttribute('aRow', new THREE.BufferAttribute(Float32Array.from(par), 2))
      g.setAttribute('aCol', new THREE.BufferAttribute(Float32Array.from(col), 3))
      const idx = []
      for (let i = 0; i < n; i += 4) idx.push(i, i + 1, i + 2, i, i + 2, i + 3)
      g.setIndex(idx)
      const material = ctx.own(shaderMaterial(ctx, { uniforms: { uText: { value: map } }, vertex: LED_VERT, fragment: LED_FRAG, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))
      const mesh = new THREE.Mesh(g, material)
      mesh.name = 'displays'
      mesh.frustumCulled = false
      mesh.matrixAutoUpdate = false
      mesh.renderOrder = 18
      ctx.root.add(mesh)
      return mesh
    }
  }
  return api
}
const LED_VERT = /* glsl */ `
attribute vec2 aRow;
attribute vec3 aCol;
varying vec2 vUv;
varying vec3 vC;
flat varying vec2 vRow;
void main() {
  vUv = uv;
  vC = aCol;
  vRow = aRow;
  vAxW = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  axFar();
}`
const LED_FRAG = /* glsl */ `
varying vec2 vUv;
varying vec3 vC;
flat varying vec2 vRow;
uniform sampler2D uAxGlyph, uText;
void main() {
  vec2 grid = vec2(8.0, 11.0);
  vec2 k = vUv * grid;
  vec2 fw = fwidth(k);
  float w = max(fw.x, fw.y);
  float gone = smoothstep(0.35, 0.95, w);
  vec2 c = mix((floor(k) + 0.5) / grid, vUv, gone);
  float on = 0.0;
  int i = int(floor(c.x));
  if (i >= 0 && float(i) < vRow.y) {
    int g = int(texelFetch(uText, ivec2(i, int(vRow.x + 0.5)), 0).r * 255.0 + 0.5) - 1;
    vec2 p = vec2(c.x - float(i) - 0.5 + 0.3333, (c.y * 11.0 - 1.5) / 8.0);
    vec2 q = vec2((p.x * 6.0 + 2.0) / 8.0, (p.y * 6.0 + 1.0) / 8.0);
    if (g >= 0 && min(q.x, q.y) > 0.02 && max(q.x, q.y) < 0.98) {
      float d = (1.0 - textureLod(uAxGlyph, (vec2(float(g % ${ATLAS.cols}), float(g / ${ATLAS.cols})) + q) / ${ATLAS.cols}.0, 0.0).r) * 2.0;
      float aa = mix(0.1, clamp(w * 0.75, 0.1, 1.4), gone);
      on = smoothstep(0.66 + aa, 0.66 - aa, d);
    }
  }
  float led = mix(smoothstep(0.5, 0.34, length(fract(k) - 0.5)), 0.66, gone);
  vec3 l = vC * (on * led * 1.25 + led * 0.008) / uAxGrade.x + vec3(0.01) * axAmbient(vec3(0.0, 0.0, 1.0));
  gl_FragColor = vec4(axTone(axFog(l, vAxW)), 1.0);
  #include <colorspace_fragment>
}`

// --- run-up ------------------------------------------------------------------------------------
/** Low kerbs with a running light on both sides, colours heat up towards the ramp. */
export function lightKerbs({ kit, lines, path }, from, to, hot = to) {
  const at = framer(path)
  const e = path.half + 0.42
  for (const sg of [-1, 1]) {
    for (let s = from; s < to - 1; s += 48) {
      const end = Math.min(to, s + 48)
      kit.add(sweep(path, s, end, sg, [[0.22, -0.12], [0.26, 0.2], [0.56, 0.2], [0.62, -0.2]], { step: 8 }), WHITE)
      for (let a = s; a < end - 0.5; a += 16) {
        const b = Math.min(end, a + 16)
        lines.line(spot(at(a, sg * e, 0.25)), spot(at(b, sg * e, 0.25)), 0.1, mix3(CYAN, ORANGE, smooth(hot - 260, hot, a)), { power: 1.5, mode: LINE.run, halo: 0.3 })
      }
    }
  }
}

/** Slim lamp post, returns the place of its light. */
export function bladeLamp(kit, m, side, power, h = 7.4) {
  kit.add(spire(h, [0.26, 0.52], [0.14, 0.24], -side * 0.7), WHITE, m)
  const top = M.mul(m, M.t(-side * 1.5, h - 0.02, 0))
  kit.add(box(2, 0.1, 0.42, 0.04, 1), WHITE, top)
  kit.add(block(1.5, 0.03, 0.26, { bottom: true }), { color: [0.86, 0.94, 1], surf: SURF.lamp, glow: GLOW.lamps, alpha: power }, M.mul(top, M.t(-side * 0.1, -0.06, 0)))
  return spot(top)
}

/** Light frame across the run-up, label: metres to the launch edge. */
export function gate({ kit, letters, lines, path }, s, { color, label, clear = 7.6 }) {
  const at = framer(path)
  const lat = path.half + 1.7
  const m = at(s)
  for (const sg of [-1, 1]) kit.add(spire(clear + 1, [1.1, 1.9], [0.6, 1.1], -sg * 0.7), WHITE, M.mul(m, M.t(sg * lat, -0.4, 0)))
  kit.add(block(lat * 2 - 0.6, 0.85, 0.95, { bottom: true }), DARK, M.mul(m, M.t(0, clear + 0.42, 0)))
  const inner = lat - 0.62
  for (const z of [0.62, -0.62]) {
    const pts = [[inner, 0.3, z * 1.5], [inner - 0.45, clear - 0.05, z * 0.9], [-inner + 0.45, clear - 0.05, z * 0.9], [-inner, 0.3, z * 1.5]].map(p => M.apply(m, p))
    lines.chain(pts, 0.15, color, { power: 2, halo: 0.8 })
  }
  kit.add(block(7.2, 2.3, 0.3), DARK, M.mul(m, M.t(0, clear + 1.75, 0.35)))
  letters.text(M.mul(m, M.t(0, clear + 1.02, 0.52)), label, 1.5, color, { mode: INK.solid, power: 1.7, fit: 6.4 })
}

const LENS = lathe([[-0.02, 0.2], [0.05, 0.19], [0.1, 0.12], [0.12, 0]], 14)
/** Portal over the start line with title and starting lights. */
export function startGate({ kit, letters, lines, path }, s, title) {
  const m = framer(path)(s)
  const lat = path.half + 2.6
  const clear = 7.4
  for (const sg of [-1, 1]) {
    kit.add(block(3.2, 0.7, 4), CONCRETE, M.mul(m, M.t(sg * lat, 0, 0)))
    kit.add(spire(clear + 5.4, [1.9, 2.8], [0.8, 1.2], -sg * 0.6), WHITE, M.mul(m, M.t(sg * lat, 0, 0)))
    lines.line(M.apply(m, [sg * (lat - 1), 0.5, 1.45]), M.apply(m, [sg * (lat - 1.25), clear, 1.05]), 0.14, ORANGE, { power: 2, halo: 0.7 })
    kit.add(spire(clear + 3, [0.3, 3], [0.2, 1.5], -sg * 0.35), SAFETY, M.mul(m, M.t(sg * (lat + 0.9), 0, 0)))
  }
  const w = lat * 2 + 0.6
  kit.add(block(w, 3, 1.5, { bottom: true }), DARK, M.mul(m, M.t(0, clear + 1.8, 0)))
  kit.add(block(w + 0.2, 0.18, 1.7, { bottom: true }), SAFETY, M.mul(m, M.t(0, clear + 0.25, 0)))
  kit.add(block(w + 0.2, 0.14, 1.7), WHITE, M.mul(m, M.t(0, clear + 3.36, 0)))
  for (const turn of [0, Math.PI]) letters.text(M.mul(m, M.ry(turn), M.t(0, clear + 0.95, 0.78)), title, 1.75, PURE, { mode: INK.solid, power: 1.5, weight: 0.62, fit: w - 4 })
  kit.add(block(7.6, 0.14, 0.3), STEEL, M.mul(m, M.t(0, clear - 0.02, 0.5)))
  for (let i = 0; i < 5; i++) {
    const q = M.mul(m, M.t((i - 2) * 1.35, clear - 0.72, 0.6))
    kit.add(box(0.72, 1.3, 0.32, 0.08), DARK, q)
    for (const y of [0.3, -0.3]) {
      const g = LENS.clone()
      for (let k = 0; k < g.nv; k++) {
        g.uv[k * 2] = i
        g.uv[k * 2 + 1] = 0
      }
      kit.add(g, { color: [0.3, 0.02, 0.02], rough: 0.3, glow: GLOW.start }, M.mul(q, M.t(0, y, 0.17), M.ry(-Math.PI / 2)))
    }
  }
}

// --- ramp --------------------------------------------------------------------------------------
/** Steel structure below the exact surface of the course, portal over the launch edge. */
export function launchRamp({ kit, letters, lines, beacons, path }, j, { title }) {
  const { half } = path
  const at = framer(path)
  const H = j.height
  const L = j.end - j.start
  const rise = s => (H * (s - j.start)) / L
  const end = j.end - 0.002
  const W = half + 0.6
  const world = (s, lat, y) => spot(at(s, lat, y))
  const strut = (a, b, r0, r1) => {
    kit.add(tube([a, b], t => lerp(r0, r1, t), 8), GRAPHITE)
    kit.add(tube([a, V.mix(a, b, Math.min(0.3, 2.4 / V.len(V.sub(b, a))))], r0 * 1.12, 8), SAFETY)
  }
  // parapets with a band of light, underside with cross beams
  for (const sg of [-1, 1]) {
    for (let s = j.start; s < end - 0.5; s += 25) {
      const e = Math.min(end, s + 25)
      kit.add(sweep(path, s, e, sg, [[0, -0.02], [0.06, 0.45], [0.5, 0.45], [0.6, 0.15], [0.6, -1.75], [0.1, -1.75]], { step: 6 }), WHITE)
      kit.add(sweep(path, s, e, sg, [[0.62, -1.52], [0.62, -1.7]], { step: 6 }), SAFETY)
      for (let a = s; a < e - 0.1; a += 12.5) {
        const b = Math.min(e, a + 12.5)
        lines.line(world(a, sg * (half + 0.28), rise(a) + 0.52), world(b, sg * (half + 0.28), rise(b) + 0.52), 0.13, mix3(CYAN, ORANGE, smooth(j.start + L * 0.1, j.start + L * 0.85, a)), { power: 2.2, mode: LINE.run, halo: 0.6 })
      }
    }
  }
  const shade = [0.4, 0.45]
  kit.add(sweep(path, j.start, end, 1, [[W, -1.74], [-W, -1.74]], { edge: false, step: 10 }), GRAPHITE, null, shade)
  // clad foot, slab below the open part
  const solid = H > 11 ? j.start + (7.5 / H) * L : end
  const skin = { color: [0.5, 0.51, 0.53], rough: 0.45, metal: 0.3, surf: SURF.corrugated }
  for (const sg of [-1, 1]) {
    for (let s = j.start; s < solid - 0.5; s += 40) kit.add(sweep(path, s, Math.min(solid, s + 40), sg, [[0, 0], [0, 0]], { x0: 0.42, step: 6, shape: q => [[0, -1.5], [0, Math.min(-1.5, -rise(q) - 0.5)]] }), skin)
  }
  const y0 = rise(solid)
  kit.add(block(half * 2 + 0.84, y0 - 1.2, 0.3), { ...skin, color: [0.12, 0.125, 0.135] }, at(solid, 0, y0 / 2 - 0.9, Math.PI))
  if (solid < end) {
    // border of the paved ground below, its surface belongs to the road builder
    const E = half + SLAB
    for (const sg of [-1, 1]) kit.add(sweep(path, solid - 6, j.end + 6, sg, [[-0.3, 0.02], [0, 0.02], [0, -1.6]], { x0: SLAB, y0: () => 0, step: 12 }), CONCRETE)
    kit.add(block(E * 2, 1.6, 0.2), CONCRETE, at(j.end + 6.05, 0, -0.79, Math.PI))
    for (let s = solid + 3; s < end; s += 6.2) kit.add(block(half * 2 + 0.7, 0.7, 0.34, { bottom: true }), GRAPHITE, at(s, 0, rise(s) - 2.1), shade)
    const open = end - solid
    const n = Math.max(1, Math.round(open / 31))
    for (let i = 0; i < n; i++) {
      const c = solid + (open * (i + 0.56)) / n
      const reach = (open / n) * 0.47
      for (const sg of [-1, 1]) {
        const foot = world(c, sg * (half + 2.7), 1)
        kit.add(block(3, 1.5, 3.8), CONCRETE, at(c, sg * (half + 2.7), 0.5))
        for (let k = 0; k < 5; k++) {
          const s = clamp(c + (k / 2 - 1) * reach, solid + 0.6, end - 0.6)
          strut(foot, world(s, sg * (half - 0.3), rise(s) - 1.8), 0.44, 0.24)
        }
        // cross bracing between both sides
        for (const k of [-0.45, 0.45]) kit.add(tube([foot, world(c + k * reach, -sg * (half - 1.5), rise(c + k * reach) - 2.2)], 0.16, 6), STEEL)
      }
    }
  }
  // launch edge
  kit.add(block(W * 2 + 0.2, 1.75, 0.5, { bottom: true }), { color: [0.68, 0.36, 0.012], rough: 0.5, surf: SURF.stripes }, at(j.end + 0.26, 0, H - 0.92, Math.PI))
  for (const y of [-0.04, -1.8]) lines.line(world(j.end + 0.55, -W, H + y), world(j.end + 0.55, W, H + y), 0.17, ORANGE, { power: 2.8, halo: 1.3 })
  // lettering along the slope, readable from the stands
  const slope = H / L
  const run = clamp(L * 0.42, 14, 52)
  for (const sg of [-1, 1]) {
    const s = end - run / 2 - 4
    const m = at(s, sg * (W + 0.05), rise(s) - 1.36)
    const l = Math.hypot(1, slope)
    const x = V.mul([-m[2] / l, slope / l, -m[10] / l], sg)
    const z = V.mul([m[0], 0, m[8]], sg)
    letters.text(M.basis(x, V.cross(z, x), z, spot(m)), 'APEX  ' + title, 1.25, [0.01, 0.012, 0.016], { mode: INK.ink, weight: 0.6, fit: run })
  }

  // portal: two pylons carry the title high above the flight path
  const s0 = j.end - 2.5
  const lat = half + 5.4
  const top = H + 21
  const m = at(s0)
  for (const sg of [-1, 1]) {
    kit.add(block(5, 1.6, 7), CONCRETE, M.mul(m, M.t(sg * lat, 0, 0)))
    kit.add(spire(top, [2.8, 4.6], [1, 1.4], -sg * 1.9), WHITE, M.mul(m, M.t(sg * lat, 0, 0)))
    kit.add(spire(top * 0.86, [0.5, 4.9], [0.3, 1.9], -sg * 1.5), SAFETY, M.mul(m, M.t(sg * (lat + 1.3), 0, 0)))
    lines.line(M.apply(m, [sg * (lat - 1.5), 2, 2.4]), M.apply(m, [sg * (lat - 2.4), top - 1, 0.95]), 0.2, CYAN, { power: 2, halo: 1 })
    const peak = M.apply(m, [sg * (lat - 1.9), top + 0.6, 0])
    beacons.add(peak[0], peak[1], peak[2], 1.8, [1, 0.05, 0.03], 1.5, 1 + sg)
    for (let k = 1; k < 7; k++) {
      const s = j.end - k * Math.min(13, (L * 0.8) / 6)
      if (s > j.start + 4) lines.line(M.apply(m, [sg * (lat - 1.9), top - 0.8 - k * 0.35, 0]), world(s, sg * (half + 0.55), rise(s) + 0.4), 0.13, [0.42, 0.43, 0.45], { mode: LINE.cable })
    }
  }
  const beam = H + 14.6
  const w = lat * 2 - 1.6
  kit.add(block(w, 4, 1.7, { bottom: true }), DARK, M.mul(m, M.t(0, beam, 0)))
  kit.add(block(w, 0.22, 1.9, { bottom: true }), SAFETY, M.mul(m, M.t(0, beam - 2.05, 0)))
  kit.add(block(w, 0.18, 1.9), WHITE, M.mul(m, M.t(0, beam + 2.08, 0)))
  kit.add(block(w - 1.4, 0.5, 0.7, { bottom: true }), STEEL, M.mul(m, M.t(0, top - 1.2, 0)))
  for (const turn of [0, Math.PI]) {
    const q = M.mul(m, M.ry(turn))
    letters.text(M.mul(q, M.t(0, beam - 1.15, 0.88)), title, 2.5, PURE, { mode: INK.solid, power: 1.7, weight: 0.64, fit: w - 2.4 })
    for (const [y, c] of [[-2.25, ORANGE], [2.3, CYAN]]) lines.line(M.apply(q, [-w / 2, beam + y, 0.9]), M.apply(q, [w / 2, beam + y, 0.9]), 0.18, c, { power: 2.2, halo: 1 })
  }
}

/** Paved ground beside the open part of the ramp. */
export const SLAB = 6

/** Bridge over the gorge: white fascias with light, a pair of steel arches below. */
export function skyBridge({ kit, lines, path }, g) {
  const { half } = path
  const at = framer(path)
  const [a, b] = [g.start - 5, g.end + 5]
  const world = (s, lat, y) => spot(at(s, lat, y))
  for (const sg of [-1, 1]) {
    for (let s = a; s < b - 0.5; s += 25) {
      const e = Math.min(b, s + 25)
      kit.add(sweep(path, s, e, sg, [[0, -0.02], [0.05, 0.34], [0.42, 0.34], [0.55, 0.1], [0.55, -1.5], [0.05, -1.5]], { step: 8 }), WHITE)
      kit.add(sweep(path, s, e, sg, [[0.57, -1.2], [0.57, -1.42]], { step: 12 }), SAFETY)
      lines.line(world(s, sg * (half + 0.26), 0.4), world(e, sg * (half + 0.26), 0.4), 0.1, CYAN, { power: 1.6, halo: 0.4 })
    }
  }
  const W = half + 0.5
  kit.add(sweep(path, a, b, 1, [[W, -1.48], [-W, -1.48]], { edge: false, step: 12 }), GRAPHITE, null, [0.1, 0.55])
  const mid = (a + b) / 2
  const reach = (b - a) / 2 + 11
  const deep = Math.min(34, reach * 0.55)
  const y = s => -2.6 - deep * ((s - mid) / reach) ** 2
  for (const sg of [-1, 1]) {
    const lat = sg * (half - 1)
    const pts = []
    for (let i = 0; i <= 18; i++) pts.push(world(mid + reach * (i / 9 - 1), lat, y(mid + reach * (i / 9 - 1))))
    kit.add(tube(pts, 0.62, 8), WHITE, null, [0.7, 0.8])
    for (let i = 1; i < 12; i++) {
      const s = mid + reach * (i / 6 - 1)
      if (y(s) < -3.6) kit.add(tube([world(s, lat, y(s)), world(s, lat, -1.4)], 0.2, 6), GRAPHITE, null, [0.6, 0.7])
    }
  }
  for (let i = 1; i < 9; i++) {
    const s = mid + reach * (i / 4.5 - 1)
    const e = mid + reach * ((i + (i < 5 ? 1 : -1)) / 4.5 - 1)
    kit.add(tube([world(s, 1 - half, y(s)), world(s, half - 1, y(s))], 0.24, 6), GRAPHITE, null, [0.3, 0.6])
    kit.add(tube([world(s, 1 - half, y(s)), world(e, half - 1, y(e))], 0.14, 5), GRAPHITE, null, [0.3, 0.6])
  }
}

// --- landing field -----------------------------------------------------------------------------
/** Numbered masts every fifty metres beside the paved field. */
export function markers({ kit, letters, lines, path }, j, field) {
  const at = framer(path)
  for (let d = Math.ceil((j.from - j.end) / 50) * 50; d <= j.to - j.end; d += 50) {
    const big = d % 100 === 0
    const c = bright(zone(d))
    const h = big ? 5.6 : 3.3
    for (const sg of [-1, 1]) {
      const m = at(j.end + d, sg * (field + 1.7), -0.2)
      kit.add(spire(h, [0.5, 0.42], [0.26, 0.22]), WHITE, m)
      kit.add(block(big ? 4.6 : 3, big ? 2 : 1.35, 0.22), DARK, M.mul(m, M.t(0, h, 0.1)))
      letters.text(M.mul(m, M.t(0, h - (big ? 0.68 : 0.45), 0.23)), String(d), big ? 1.36 : 0.9, c, { mode: INK.solid, power: 1.6, fit: big ? 4 : 2.6 })
      lines.line(M.apply(m, [0, 0.3, 0.28]), M.apply(m, [0, h - (big ? 1.1 : 0.75), 0.2]), 0.12, c, { power: 1.8, halo: 0.6 })
    }
  }
}

/** Steel frame with a dark screen, returns the frame of its picture. */
export function screenFrame(kit, m, w, h, lift = 4.5) {
  kit.add(block(w + 0.6, h + 0.6, 0.8), DARK, M.mul(m, M.t(0, lift + h / 2, -0.44)))
  kit.add(block(w + 0.9, 0.25, 1.1), SAFETY, M.mul(m, M.t(0, lift + h + 0.42, -0.44)))
  for (const x of [-w * 0.34, w * 0.34]) {
    kit.add(spire(lift + h * 0.8, [0.9, 1.3], [0.5, 0.6]), WHITE, M.mul(m, M.t(x, 0, -1.25)))
    kit.add(tube([[x, 0.2, -4.4], [x, lift + h * 0.6, -1.4]], 0.14, 6), STEEL, m)
  }
  kit.add(block(w * 0.9, 0.7, 5), CONCRETE, M.mul(m, M.t(0, 0.1, -2.6)))
  return M.mul(m, M.t(0, lift + h / 2, 0))
}

// --- sky ---------------------------------------------------------------------------------------
const HULL = [[0, 1.1], [1.6, 2.3], [4.4, 4.5], [7.6, 6.3], [10.6, 7.05], [13.4, 6.6], [15.8, 4.9], [17.3, 2.6], [17.9, 0]]
/** Hot air balloon: m stands at the centre of the basket floor. */
export function balloon(kit, m, k, colors) {
  const up = M.mul(m, M.t(0, 4.6 * k, 0), M.s(k), M.rz(Math.PI / 2))
  const n = 12
  const vis = [1, 1]
  for (let i = 0; i < n; i++) kit.add(lathe(HULL, 3, { arc: TAU / n, start: (i * TAU) / n }), { color: colors[i % colors.length], rough: 0.62 }, up, vis)
  kit.add(lathe([[7.9, 6.42], [8.9, 6.72], [9.9, 6.98]], 36), { color: colors[2] || colors[0], rough: 0.62 }, M.mul(up, M.s(1, 1.004, 1.004)), vis)
  kit.add(box(1.7 * k, 1.25 * k, 1.7 * k, 0.16 * k), { color: [0.24, 0.13, 0.05], rough: 0.9, surf: SURF.planks }, M.mul(m, M.t(0, 0.62 * k, 0)), vis)
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) kit.add(tube([[x * 0.8 * k, 1.2 * k, z * 0.8 * k], [x * 1.05 * k, 5 * k, z * 1.05 * k]], 0.045 * k, 4), DARK, m, vis)
}

/** Airship with lettering on both sides. */
export function airship({ kit, letters, beacons }, m, text, { power = 0.9 } = {}) {
  const vis = [1, 1]
  const R = 7.4
  const L = 31
  kit.add(ellipsoid(L, R, R, 40, 22), { color: [0.62, 0.63, 0.65], rough: 0.4 }, m, vis)
  for (const [x, c] of [[0.62, SAFETY], [-0.68, DARK]]) {
    // rings follow the hull
    const r = q => R * Math.sqrt(Math.max(0, 1 - q * q)) + 0.05
    kit.add(lathe([[(x - 0.07) * L, r(x - 0.07)], [x * L, r(x)], [(x + 0.07) * L, r(x + 0.07)]], 40), c, m, vis)
  }
  for (let i = 0; i < 4; i++) kit.add(spire(6.4, [8.4, 0.5], [4.6, 0.24], -2.2), SAFETY, M.mul(m, M.rx((i + 0.5) * (Math.PI / 2)), M.t(-24, 3, 0)), vis)
  kit.add(box(8, 2, 2.3, 0.7), DARK, M.mul(m, M.t(3, -R - 0.7, 0)), vis)
  kit.add(box(6, 0.7, 2.36, 0.2), { color: [0.5, 0.6, 0.65], rough: 0.1, metal: 0.4, surf: SURF.glass, glow: GLOW.always, alpha: 0.6 }, M.mul(m, M.t(3.4, -R - 0.5, 0)), vis)
  for (const side of [0, Math.PI]) letters.text(M.mul(m, M.ry(side), M.t(0, -2.1, R + 0.12)), text, 4.2, SAFETY.color, { mode: INK.solid, power, weight: 0.6, fit: 30 })
  for (const [x, c] of [[L, [1, 0.05, 0.03]], [-L, [0.7, 0.85, 1]]]) {
    const p = M.apply(m, [x, 0, 0])
    beacons.add(p[0], p[1], p[2], 1.6, c, 1.2, 2 + Math.sign(x))
  }
}

/** Swarm of drones that writes with points of light, unit: distance between two of them. */
export function drones(beacons, m, text, unit, color, power = 0.8) {
  let pen = 0
  const pts = []
  for (const ch of text) {
    for (let y = 0; y <= 6; y++) for (let x = 0; x <= glyphWidth(ch); x++) if (glyphDistance(ch, x, y) < 0.36) pts.push([pen + x, y])
    pen += glyphWidth(ch) + 2
  }
  for (const [x, y] of pts) {
    const p = M.apply(m, [(x - (pen - 2) / 2) * unit, (y - 3) * unit, 0])
    beacons.add(p[0], p[1], p[2], unit * 0.5, color, power)
  }
  return pts.length
}
