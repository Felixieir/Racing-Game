// Video walls of the race venue: timing tower, live picture, animated logo, flag, sponsors and
// a running clock. All pictures are drawn in one fragment shader, one draw call for all.
import { ATLAS, glyphIndex } from '../core/font.js'
import { M } from '../core/geo.js'
import { shaderMaterial } from '../core/shaderlib.js'

export const SHOW = { timing: 0, live: 1, logo: 2, flag: 3, ads: 4, clock: 5 }

const L = 12
const WORDS = ['APEX', 'LAP', 'VOLTA', 'KRATO', 'HELIO', 'TESSARO', 'FERROX', 'KESTREL', 'OKTARA', 'LUMORA', 'LIVE', 'FASTEST LAP']
const CODES = ['VAN', 'KEL', 'ORT', 'SOL', 'NAK', 'BRU', 'HOL', 'MIR', 'TAV', 'ERI', 'JUN', 'PAX', 'RIO', 'DEM', 'LUX', 'QIN', 'ZOR', 'FEN', 'WES', 'ABE']

const VERT = /* glsl */ `
attribute vec4 aS;
attribute float aPow;
varying vec2 vUv;
varying vec3 vN;
flat varying vec4 vS;
flat varying float vPow;
void main() {
  vUv = uv;
  vS = aS;
  vN = normal;
  vPow = aPow;
  vAxW = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  axFar();
}`

const FRAG = /* glsl */ `
varying vec2 vUv;
varying vec3 vN;
flat varying vec4 vS; // show, seed, width, height
flat varying float vPow;
uniform int uWords[${WORDS.length * L}];
uniform int uLens[${WORDS.length}];
uniform int uCodes[${CODES.length * 3}];
uniform vec3 uTeam[8];
uniform vec4 uClock; // seconds of both lanes, winner, phase
uniform sampler2D uAxGlyph;
float h1(float n) { return fract(sin(n * 127.1) * 43758.5); }
float gl(int g, vec2 q, float size, float weight) {
  if (g < 0 || q.x < 0.0 || q.x > 1.0 || q.y < -0.16 || q.y > 1.16) return 0.0;
  vec2 u = vec2(((q.x - 0.5) * 6.12 + 4.0) / 8.0, (q.y * 6.0 + 1.0) / 8.0);
  float d = (1.0 - textureLod(uAxGlyph, (vec2(float(g % ${ATLAS.cols}), float(g / ${ATLAS.cols})) + u) / ${ATLAS.cols}.0, 0.0).r) * 2.0;
  float aa = clamp(fwidth(q.y) * 6.0, 0.03, 1.4);
  return smoothstep(weight + aa * 0.7, weight - aa * 0.7, d);
}
// word row centred at p = 0, size = height of the letters
float word(vec2 p, float size, int row, float weight) {
  int n = uLens[row];
  vec2 q = vec2(p.x / (size * 0.98) + float(n) * 0.5, p.y / size + 0.5);
  int i = int(floor(q.x));
  if (i < 0 || i >= n) return 0.0;
  return gl(uWords[row * ${L} + i], vec2(fract(q.x), q.y), size, weight);
}
float digit(vec2 p, float size, int v, float weight) {
  return gl(uZero + clamp(v, 0, 9), vec2(p.x / (size * 0.98) + 0.5, p.y / size + 0.5), size, weight);
}
// value with two decimals, right aligned at p = 0
float number(vec2 p, float size, float value, float weight) {
  float c = size * 0.86;
  float k = floor(-p.x / c);
  if (k < 0.0 || k > 4.0) return 0.0;
  vec2 q = vec2(p.x + (k + 0.5) * c, p.y);
  if (k == 2.0) return smoothstep(size * 0.11, size * 0.07, length(q + vec2(0.0, size * 0.42)));
  float e = k < 2.0 ? k : k - 1.0;
  int v = int(mod(floor(value * 100.0 / pow(10.0, e) + 0.001), 10.0));
  if (k == 4.0 && value < 10.0) return 0.0;
  return digit(q, size, v, weight);
}
vec3 bands(vec2 p, float t) {
  float k = fract((p.x + p.y * 0.6) * 0.8 - t * 0.12);
  vec3 c = mix(vec3(0.30, 0.004, 0.008), vec3(0.62, 0.012, 0.016), smoothstep(0.0, 0.5, k));
  c = mix(c, vec3(0.015, 0.016, 0.02), step(0.62, k));
  return c + vec3(0.25) * smoothstep(0.02, 0.0, abs(k - 0.6));
}
vec3 show(vec2 p, float asp, float t) {
  int kind = int(vS.x + 0.5);
  vec2 c = p - vec2(asp * 0.5, 0.5);
  if (kind == 4 || kind == 1) {
    // cuts between pictures
    float beat = floor(t / 7.0 + vS.y);
    if (kind == 1 && mod(beat, 4.0) == 3.0) kind = 2;
  }
  if (kind == 0) {
    vec3 col = vec3(0.012, 0.014, 0.02);
    float head = step(0.92, p.y);
    float rows = floor(asp < 0.7 ? 15.0 : 8.0);
    float y = (0.92 - p.y) / 0.92 * rows;
    int i = int(floor(y));
    float size = 0.92 / rows * 0.56;
    float mid = 0.92 - (float(i) + 0.5) * 0.92 / rows;
    vec2 q = vec2(p.x, p.y - mid);
    if (head > 0.5) {
      col = vec3(0.45, 0.01, 0.014);
      col = mix(col, vec3(0.9), word(vec2(p.x - asp * 0.3, p.y - 0.96), 0.045, 1, 0.8));
      float lap = 7.0 + floor(t / 40.0);
      col = mix(col, vec3(0.9), max(digit(vec2(p.x - asp * 0.62, p.y - 0.96), 0.045, int(mod(lap / 10.0, 10.0)), 0.8), digit(vec2(p.x - asp * 0.62 - 0.04, p.y - 0.96), 0.045, int(mod(lap, 10.0)), 0.8)));
    } else if (i < int(rows)) {
      // neighbours swap places from time to time
      float turn = floor(t / 6.0 + float(i / 2) * 0.37);
      int who = i;
      if (h1(turn + float(i / 2) * 3.1) > 0.62) who = i % 2 == 0 ? i + 1 : i - 1;
      col = mix(vec3(0.022, 0.024, 0.032), vec3(0.036, 0.04, 0.05), float(i % 2));
      col = mix(col, uTeam[who % 8] * 1.3, step(abs(p.x - asp * 0.2), asp * 0.018));
      int place = i + 1;
      col = mix(col, vec3(0.8), digit(vec2(q.x - asp * 0.13, q.y), size, place % 10, 0.62));
      if (place > 9) col = mix(col, vec3(0.8), digit(vec2(q.x - asp * 0.13 + size * 0.85, q.y), size, 1, 0.62));
      for (int k = 0; k < 3; k++) col = mix(col, vec3(0.9), gl(uCodes[who * 3 + k], vec2((q.x - asp * 0.27) / (size * 0.95) - float(k), q.y / size + 0.5), size, 0.62));
      float gap_ = float(i) * 1.37 + h1(float(who) + floor(t * 0.8)) * 0.4;
      if (asp > 0.42 && i > 0) col = mix(col, vec3(0.55, 0.75, 0.3), number(vec2(q.x - asp * 0.95, q.y), size * 0.86, gap_, 0.5));
    }
    return col;
  }
  if (kind == 1) {
    // pictures from a camera beside the course
    float shot = floor(t / 7.0 + vS.y);
    float side = h1(shot) > 0.5 ? 1.0 : -1.0;
    float hor = 0.62 + 0.1 * h1(shot + 4.0);
    vec3 col = mix(vec3(0.5, 0.62, 0.8), vec3(0.16, 0.32, 0.62), smoothstep(hor, 1.0, p.y));
    float hill = hor + 0.06 + 0.05 * sin(p.x * 5.0 + shot) + 0.03 * sin(p.x * 13.0 + shot * 2.0);
    col = mix(col, vec3(0.03, 0.075, 0.025) * (0.7 + 0.6 * h1(floor(p.x * 40.0))), smoothstep(hill + 0.01, hill, p.y));
    if (p.y < hor) {
      float z = 0.12 / (hor - p.y + 0.02);
      float x = (c.x * side - 0.28 * z * z * 0.12) * z * 6.0;
      float s = z * 14.0 + t * 9.0;
      float road = smoothstep(2.6, 2.5, abs(x));
      col = mix(vec3(0.045, 0.12, 0.03) * (0.8 + 0.4 * step(0.5, fract(s * 0.2))), vec3(0.075), road);
      float kerb = smoothstep(2.5, 2.55, abs(x)) * smoothstep(3.05, 3.0, abs(x));
      col = mix(col, mix(vec3(0.55, 0.02, 0.02), vec3(0.65), step(0.5, fract(s * 0.9))), kerb);
      for (int i = 0; i < 4; i++) {
        float ph = fract(t * 0.11 + float(i) * 0.21 + shot * 0.3);
        float cz = 0.35 + 2.4 * ph * ph;
        float cy = hor + 0.02 - 0.12 / cz;
        float cx = side * (sin(float(i) * 2.0) * 1.1 / (cz * 6.0) + 0.28 * cz * cz * 0.12);
        vec2 q = (p - vec2(asp * 0.5 + cx, cy)) * cz * 7.0;
        float body = smoothstep(0.03, -0.03, max(abs(q.x) - 0.75 + 0.3 * smoothstep(0.2, 0.6, q.y), abs(q.y - 0.32) - 0.3));
        col = mix(col, uTeam[(i * 3 + int(shot)) % 8] * (0.7 + q.y), body);
        col = mix(col, vec3(0.01), smoothstep(0.03, -0.03, max(abs(q.x) - 0.42, abs(q.y - 0.46) - 0.1)) + smoothstep(0.03, -0.03, max(abs(abs(q.x) - 0.6) - 0.15, abs(q.y - 0.05) - 0.1)));
      }
    }
    vec2 tag = vec2(p.x - asp + 0.17, p.y - 0.9);
    col = mix(col, vec3(0.6, 0.01, 0.015), smoothstep(0.005, 0.0, max(abs(tag.x) - 0.125, abs(tag.y) - 0.05)));
    col = mix(col, vec3(0.9), word(tag, 0.052, 10, 0.7));
    return col * smoothstep(0.0, 0.25, mod(t + vS.y * 7.0, 7.0));
  }
  if (kind == 2) {
    vec3 col = bands(p, t);
    float w = min(asp * 0.2, 0.42);
    return mix(col, vec3(0.95), word(vec2(c.x - c.y * 0.18, c.y), w, 0, 0.86));
  }
  if (kind == 3) {
    float wv = sin(p.x * 5.0 - t * 3.0) * 0.07 + sin(p.x * 9.0 + p.y * 3.0 - t * 4.1) * 0.03;
    vec2 q = floor(vec2(p.x * 5.0, (p.y + wv) * 5.0));
    return vec3(0.9 * mod(q.x + q.y, 2.0) + 0.015) * (0.75 + 2.4 * (cos(p.x * 5.0 - t * 3.0) * 0.1));
  }
  if (kind == 5) {
    float lane = step(0.0, c.x);
    float sec = vS.y < 0.5 ? uClock.x : uClock.y;
    vec3 col = vec3(0.008, 0.009, 0.012);
    float win = step(abs(uClock.z - vS.y - 1.0), 0.1);
    float size = min(asp * 0.24, 0.62);
    vec3 ink = mix(vec3(1.0, 0.36, 0.01), vec3(0.1, 1.0, 0.25), win * step(0.5, fract(t * 2.0)));
    float full = number(vec2(p.x - asp * 0.93, c.y), size, 88.88, 0.72) * 0.05;
    return col + ink * max(number(vec2(p.x - asp * 0.93, c.y), size, sec, 0.72), full);
  }
  // sponsors slide through
  float k = floor(t / 5.0 + vS.y);
  int ad = 2 + int(mod(k * 3.0 + vS.y, 8.0));
  float in_ = smoothstep(0.0, 0.5, fract(t / 5.0 + vS.y) * 5.0);
  vec3 tone = 0.5 + 0.5 * cos(6.283 * (float(ad) * 0.137 + vec3(0.0, 0.33, 0.67)));
  tone = tone * tone * 0.7;
  float sl = smoothstep(0.02, 0.0, abs(fract(p.x * 0.7 - p.y * 0.5 + t * 0.05) - 0.5) - 0.18);
  vec3 col = mix(tone * 0.55, tone, sl);
  int n = uLens[ad];
  return mix(col, vec3(0.95), word(vec2(c.x + (1.0 - in_) * asp, c.y), min(0.5, asp * 0.86 / float(n)), ad, 0.76));
}
void main() {
  float asp = vS.z / vS.w;
  vec2 p = vUv / vS.w;
  vec3 c = show(p, asp, uAxTime + vS.y * 11.0);
  // single diodes up close
  float px = max(fwidth(vUv.x), fwidth(vUv.y));
  vec2 d = abs(fract(vUv / 0.05) - 0.5);
  float dots = mix(1.35 * smoothstep(0.5, 0.2, max(d.x, d.y)), 0.92, smoothstep(0.008, 0.03, px));
  c *= dots * vPow;
  vec3 v = normalize(cameraPosition - vAxW);
  c = c / uAxGrade.x + axSkyColor(reflect(-v, vN)) * 0.025;
  gl_FragColor = vec4(axTone(axFog(c, vAxW)), 1.0);
  #include <colorspace_fragment>
}`

export function createScreens(ctx, team) {
  const { THREE } = ctx
  const pos = []
  const nor = []
  const uv = []
  const par = []
  const clock = { value: new THREE.Vector4(0, 0, 0, 0) }
  const api = {
    clock: clock.value,
    count: 0,
    /** m: centre of the picture, z towards the viewer. seed doubles as the lane of a clock. */
    add(m, w, h, show, seed = 0, power = 1) {
      const n = [m[2], m[6], m[10]]
      for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        pos.push(...M.apply(m, [(a - 0.5) * w, (b - 0.5) * h, 0.02]))
        nor.push(...n)
        uv.push(a * w, b * h)
        par.push(show, seed, w, h, power)
      }
      api.count++
    },
    finish() {
      if (!api.count) return null
      const g = ctx.own(new THREE.BufferGeometry())
      g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pos), 3))
      g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(nor), 3))
      g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(uv), 2))
      const buffer = new THREE.InterleavedBuffer(Float32Array.from(par), 5)
      g.setAttribute('aS', new THREE.InterleavedBufferAttribute(buffer, 4, 0))
      g.setAttribute('aPow', new THREE.InterleavedBufferAttribute(buffer, 1, 4))
      const idx = []
      for (let i = 0; i < api.count * 4; i += 4) idx.push(i, i + 1, i + 2, i, i + 2, i + 3)
      g.setIndex(idx)
      g.computeBoundingSphere()
      const words = new Int32Array(WORDS.length * L).fill(-1)
      WORDS.forEach((t, i) => [...t].forEach((ch, k) => (words[i * L + k] = ch === ' ' ? -1 : glyphIndex(ch))))
      const codes = Int32Array.from(CODES.flatMap(c => [...c].map(glyphIndex)))
      const material = ctx.own(
        shaderMaterial(ctx, {
          vertex: VERT,
          fragment: FRAG.replaceAll('uZero', glyphIndex('0')),
          uniforms: { uWords: { value: words }, uLens: { value: WORDS.map(w => w.length) }, uCodes: { value: codes }, uTeam: { value: team.map(c => new THREE.Vector3(...c)) }, uClock: clock }
        })
      )
      const mesh = new THREE.Mesh(g, material)
      mesh.name = 'screens'
      mesh.matrixAutoUpdate = false
      mesh.renderOrder = 14
      ctx.root.add(mesh)
      return mesh
    }
  }
  return api
}
