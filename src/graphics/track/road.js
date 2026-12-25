// Road surface for any course: exact contract geometry, analytic markings, rubbered racing
// line, repairs, wetness with puddles and rain ripples, curbs and launch ramps.
import { clamp, lerp, sat, smooth } from '../core/math.js'
import { asphaltTexture } from '../core/texgen.js'
import { shaderMaterial } from '../core/shaderlib.js'

const DEFAULTS = {
  albedo: [0.105, 0.106, 0.11],
  tint: 0, // 0 grey .. 1 brown sand stone aggregate
  center: 'dashed', // dashed | solid | double | none
  centerColor: [0.72, 0.71, 0.67],
  edgeColor: [0.72, 0.71, 0.67],
  edge: 1.15, // distance of the edge line from the drivable limit
  lanes: 2,
  dash: [4, 7],
  paint: 0.85,
  wear: 0.6,
  patches: 0.6,
  dirt: [0.2, 0.17, 0.12],
  dirtAmount: 0.45,
  curb: 0, // width of painted curbs inside the drivable limit
  curbColors: [[0.62, 0.03, 0.03], [0.7, 0.7, 0.68]],
  start: true,
  grid: true,
  half: 0, // own half width for paved areas beside the course, 0 = the course itself
  bands: null, // their lateral stations in metres, one list per strip: [[-36, -9], [9, 36]]
  range: null, // [from, to] limits the surface to a section
  flat: false, // true keeps to the ground below ramps
  section: 90, // rows of one draw call
  marks: null, // paint and rubber of one world: { glsl, uniforms }, glsl defines void roadMarks(...), see ROAD_MARKS below
  zebra: null, // pedestrian crossings: [[course position, length], ...]
  verge: { wall: 0.9, trees: 7, share: 0.55, color: [0.05, 0.06, 0.045] }, // what lines a wet road and shows up in it: barrier, height and share of the trees, albedo
  mirror: null // reflections of a lit street: { glsl, uniforms, defines, at(s) => [led r, g, b, lamp warmth, share of the underpass] }
}

/** Preferred lateral position of a fast driver, used for rubber marks. */
export function racingLine(path, stations) {
  const n = stations.length
  const raw = stations.map(s => clamp(path.bend(s, 50) * -260, -1, 1) * (path.half - 2.8))
  const out = raw.slice()
  for (let pass = 0; pass < 3; pass++) {
    const src = out.slice()
    for (let i = 0; i < n; i++) {
      let sum = 0
      let w = 0
      for (let k = -8; k <= 8; k++) {
        const j = path.closed ? (i + k + n - 1) % (n - 1) : clamp(i + k, 0, n - 1)
        sum += src[j]
        w++
      }
      out[i] = sum / w
    }
  }
  return out
}

export function createRoad(ctx, path, style = {}, visibility = null) {
  const { THREE } = ctx
  const o = { ...DEFAULTS, ...style }
  const half = o.half || path.half
  const [from, to] = o.range || [0, 0]
  const stations = o.range ? [from, ...path.stations(2).filter(s => s > from + 0.01 && s < to - 0.01), to] : path.stations(2)
  const line = racingLine(path, stations)
  const bands = o.bands || [[-1, -1 + 1.4 / half, -0.5, 0, 0.5, 1 - 1.4 / half, 1].map(a => a * half)]
  const lat = bands.flat()
  const seams = new Set(bands.map((b, i) => bands.slice(0, i + 1).flat().length - 1))
  const m = lat.length
  const n = stations.length
  const position = new Float32Array(n * m * 3)
  const normal = new Float32Array(n * m * 3)
  const road = new Float32Array(n * m * 4)
  const vis = new Uint8Array(n * m * 2)
  // simple reflections of sky and roadside for wet courses without an own mirror
  const wet = !o.mirror && ctx.quality.tier.water > 0 && ctx.u.uAxWet.value.x > 0.05
  const dir = (o.mirror || wet) && new Float32Array(n * m * 4)
  const led = o.mirror && new Uint8Array(n * m * 4)
  const p = {}
  const index = []
  for (let i = 0; i < n; i++) {
    const s = stations[i]
    // the last station of a loop reuses the first sample but keeps its own arc length
    const last = path.closed && !o.range && i === n - 1
    path.at(last ? 0 : s, p)
    let slope = p.slope
    for (const r of path.ramps) if (s >= r.start && s < r.end) slope += r.height / (r.end - r.start)
    const y = p.y + (last || o.flat ? 0 : path.rampAt(s))
    const l = Math.hypot(1, slope)
    const curve = Math.abs(path.bend(s, 30))
    const street = o.mirror?.at(s)
    const turn = street ? path.bend(s, 24) : 0
    for (let k = 0; k < m; k++) {
      const v = i * m + k
      const x = p.x + p.rx * lat[k]
      const z = p.z + p.rz * lat[k]
      position.set([x, y, z], v * 3)
      normal.set([(-p.fx * slope) / l, 1 / l, (-p.fz * slope) / l], v * 3)
      road.set([s, lat[k], line[i], sat(0.35 + curve * 55)], v * 4)
      const q = visibility ? visibility(x, y + 0.5, z, s, lat[k]) : [1, 1]
      vis[v * 2] = Math.round(sat(q[0]) * 255)
      vis[v * 2 + 1] = Math.round(sat(q[1]) * 255)
      if (wet) dir.set([p.fx, p.fz, 0, 0], v * 4)
      if (street) {
        dir.set([p.fx, p.fz, turn, street[4]], v * 4)
        for (let c = 0; c < 4; c++) led[v * 4 + c] = Math.round(sat(street[c]) * 255)
      }
    }
    if (i < n - 1) {
      const gap = path.ramps.some(r => stations[i] < r.end && stations[i + 1] >= r.end - 1e-9 && stations[i + 1] - stations[i] < 1e-3)
      if (gap) continue
      for (let k = 0; k < m - 1; k++) {
        if (seams.has(k)) continue
        const a = i * m + k
        index.push(a, a + 1, a + m + 1, a, a + m + 1, a + m)
      }
    }
  }
  const asphalt = asphaltTexture()
  const uniforms = {
    uAsphalt: { value: ctx.texture(asphalt.data, asphalt.size, asphalt.size, { aniso: ctx.quality.tier.aniso }) },
    uRoadA: { value: new THREE.Vector4(half, o.edge, o.lanes, o.curb) },
    uRoadB: { value: new THREE.Vector4(o.dash[0], o.dash[0] + o.dash[1], { none: 0, dashed: 1, solid: 2, double: 3 }[o.center] ?? 1, o.paint) },
    uRoadC: { value: new THREE.Vector4(o.wear, o.patches, o.dirtAmount, o.tint) },
    uRoadD: { value: new THREE.Vector4(path.length, path.closed ? 1 : 0, o.start ? 1 : 0, o.grid && path.rows ? 1 : 0) },
    uRoadE: { value: new THREE.Vector2(path.line, path.finish ?? -1e4) },
    uAlbedo: { value: new THREE.Vector3(...o.albedo) },
    uCenterCol: { value: new THREE.Vector3(...o.centerColor) },
    uEdgeCol: { value: new THREE.Vector3(...o.edgeColor) },
    uDirt: { value: new THREE.Vector3(...o.dirt) },
    uCurb: { value: o.curbColors.map(c => new THREE.Vector3(...c)) },
    ...(o.zebra?.length ? { uZebra: { value: o.zebra.map(z => new THREE.Vector2(...z)) } } : {}),
    ...o.mirror?.uniforms,
    ...(wet ? { uVerge: { value: new THREE.Vector4(o.verge.wall, o.verge.trees, 1 - o.verge.share, 0) }, uVergeCol: { value: new THREE.Vector3(...o.verge.color) } } : {}),
    ...o.marks?.uniforms
  }
  const material = ctx.own(
    shaderMaterial(ctx, {
      surface: true,
      shadow: true,
      head: true,
      uniforms,
      defines: { ...(o.curb > 0 ? { ROAD_CURB: 1 } : {}), ...(ctx.quality.tier.shadowTaps > 1 ? { ROAD_FINE: 1 } : {}), ...(o.zebra?.length ? { ROAD_ZEBRA: o.zebra.length } : {}), ...(o.mirror ? { ROAD_MIRROR: 1, ...o.mirror.defines } : {}), ...(wet ? { ROAD_WET: 1 } : {}), ...(o.marks ? { ROAD_MARKS: 1 } : {}) },
      vertex: ROAD_VERT,
      fragment: ROAD_FRAG + (o.marks?.glsl || '') + (o.mirror?.glsl || '') + (o.emissive || '') + ROAD_MAIN
    })
  )
  // chunked index ranges allow frustum culling without extra vertex data
  const group = new THREE.Group()
  group.name = 'road'
  const attributes = {
    position: new THREE.BufferAttribute(position, 3),
    normal: new THREE.BufferAttribute(normal, 3),
    aRoad: new THREE.BufferAttribute(road, 4),
    aVis: new THREE.BufferAttribute(vis, 2, true),
    ...(dir ? { aDir: new THREE.BufferAttribute(dir, 4) } : {}),
    ...(o.mirror ? { aLed: new THREE.BufferAttribute(led, 4, true) } : {})
  }
  const per = (m - 1) * 6 * o.section
  for (let from = 0; from < index.length; from += per) {
    const part = index.slice(from, from + per)
    const g = ctx.own(new THREE.BufferGeometry())
    for (const k in attributes) g.setAttribute(k, attributes[k])
    g.setIndex(new THREE.BufferAttribute(n * m < 65536 ? Uint16Array.from(part) : Uint32Array.from(part), 1))
    const box = new THREE.Box3()
    const v = new THREE.Vector3()
    for (const i of part) box.expandByPoint(v.set(position[i * 3], position[i * 3 + 1], position[i * 3 + 2]))
    g.boundingBox = box
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere())
    const mesh = new THREE.Mesh(g, material)
    mesh.matrixAutoUpdate = false
    group.add(mesh)
  }
  ctx.root.add(group)
  return { group, material, stations, line, style: o }
}

const ROAD_VERT = /* glsl */ `
attribute vec4 aRoad;
attribute vec2 aVis;
varying vec4 vRoad;
varying vec2 vVis;
varying vec3 vN;
#ifdef ROAD_MIRROR
attribute vec4 aDir, aLed;
varying vec4 vDir, vLed;
#endif
#ifdef ROAD_WET
attribute vec4 aDir;
varying vec4 vDir;
#endif
void main() {
  #ifdef ROAD_MIRROR
    vDir = aDir;
    vLed = aLed;
  #endif
  #ifdef ROAD_WET
    vDir = aDir;
  #endif
  vec4 w = modelMatrix * vec4(position, 1.0);
  vAxW = w.xyz;
  vRoad = aRoad;
  vVis = aVis;
  vN = normal;
  gl_Position = projectionMatrix * viewMatrix * w;
  axFar();
}`

const ROAD_FRAG = /* glsl */ `
varying vec4 vRoad; // s, lateral, racing line, rubber
varying vec2 vVis;
varying vec3 vN;
uniform sampler2D uAsphalt;
uniform vec4 uRoadA, uRoadB, uRoadC, uRoadD;
uniform vec2 uRoadE;
uniform vec3 uAlbedo, uCenterCol, uEdgeCol, uDirt;
uniform vec3 uCurb[2];
#ifdef ROAD_ZEBRA
uniform vec2 uZebra[ROAD_ZEBRA];
#endif
#ifdef ROAD_MIRROR
varying vec4 vDir; // forward xz, curvature, share of the underpass
varying vec4 vLed; // light line of the barrier, warmth of the lamps
#endif
#ifdef ROAD_WET
varying vec4 vDir; // forward xz
uniform vec4 uVerge; // barrier, height of the trees, threshold of their share
uniform vec3 uVergeCol;
// sky above the course and its dark sides as the film of water shows them, m: rippled normal
vec3 wetMirror(float s, float x, vec3 m, float gloss, float film, float paint) {
  vec3 v = cameraPosition - vAxW;
  float dist = length(v);
  v /= dist;
  vec3 up = normalize(vN);
  vec3 r = reflect(-v, normalize(mix(up, m, mix(0.3, 1.0, gloss) / (1.0 + dist * 0.06))));
  r.y = max(r.y, 0.004);
  float across = dot(r.xz, vec2(-vDir.y, vDir.x));
  float side = across < 0.0 ? -1.0 : 1.0;
  float t = (uRoadA.x + 2.0 - x * side) / max(abs(across), 0.015);
  float a = mix(0.17, 0.035, gloss);
  // height above the verge at which the ray leaves the course
  float h = r.y * t;
  float at = s + dot(r.xz, vDir.xy) * t;
  float tall = texture2D(uAxNoise, vec2(at * 0.0121, side * 0.31 + 0.5)).r;
  float H = uVerge.x + uVerge.y * smoothstep(uVerge.z - 0.06, uVerge.z + 0.12, tall) * (0.4 + tall);
  float soft = 0.2 + a * t;
  float dark = smoothstep(H + soft, max(H - soft, -0.5), h);
  vec3 c = mix(mix(axSkyColor(r), axAmbient(r), 0.35 * (1.0 - gloss)), uVergeCol * axAmbient(vec3(0.0, 0.3, 0.0)), dark * 0.9);
  float fr = 0.02 + 0.98 * pow(1.0 - clamp(dot(up, v), 0.0, 1.0), 5.0);
  return c * min(fr, 0.8) * pow(film, 0.6) * mix(0.72, 1.0, gloss) * (1.0 - 0.45 * paint) * vVis.y;
}
#endif
float band(float x, float w, float fw) { return clamp((w * 0.5 - abs(x)) / fw + 0.5, 0.0, 1.0) * min(1.0, w / fw + 0.15); }
float dashes(float s, float on, float period, float fw) {
  float q = abs(mod(s, period) - period * 0.5);
  float d = (on * 0.5 - q) / max(fw, 1e-4) + 0.5;
  return mix(clamp(d, 0.0, 1.0), on / period, smoothstep(period * 0.3, period, fw));
}
// expanding rings of rain drops, returns a normal offset
vec2 ripples(vec2 p, float t) {
  vec2 sum = vec2(0.0);
  for (int k = 0; k < 2; k++) {
    vec2 q = p * (k == 0 ? 3.1 : 4.7) + float(k) * 7.3;
    vec2 id = floor(q);
    vec2 h = texture2D(uAxNoise, (id + 0.5) / 256.0).ag;
    float age = fract(t * (1.1 + h.x * 0.5) + h.x * 17.0);
    vec2 d = fract(q) - 0.5 - (h - 0.5) * 0.45;
    float r = length(d);
    float ring = sin((r - age * 0.45) * 42.0) * smoothstep(0.09, 0.0, abs(r - age * 0.45)) * (1.0 - age);
    sum += d / max(r, 0.02) * ring;
  }
  return sum;
}
`
const ROAD_MAIN = /* glsl */ `
void main() {
  float s = vRoad.x;
  float x = vRoad.y;
  float half_ = uRoadA.x;
  float dist = length(vAxW - cameraPosition);
  float fx = max(fwidth(x), 1e-4);
  float fs = max(fwidth(s), 1e-4);
  if (fs > 50.0) fs = 0.1; // seam of closed courses
  vec2 uv = vAxW.xz;
  vec4 a0 = texture2D(uAsphalt, uv * 0.42);
  vec4 a1 = texture2D(uAsphalt, uv.yx * 0.083 + 0.37);
  vec4 big = texture2D(uAxNoise, uv * 0.011);
  vec4 mid = texture2D(uAxNoise, uv * 0.047 + 0.21);
  float grain = a0.b;
  vec3 albedo = uAlbedo * (0.42 + grain * 1.18) * (0.86 + a1.b * 0.3) * (0.84 + big.r * 0.34);
  albedo *= mix(vec3(1.0), vec3(1.18, 1.02, 0.8), uRoadC.w);
  float rough = 0.93;
  vec2 slope = (a0.rg - 0.5) * 2.0;
  float bump = 0.55 / (1.0 + dist * 0.045);

  // resurfaced rectangles and sealed cracks
  if (uRoadC.y > 0.0) {
    vec2 cell = vec2(s / 23.0, (x + half_) / (half_ * 0.6667));
    vec2 id = floor(cell);
    vec4 h = texture2D(uAxNoise, (id * vec2(7.0, 31.0) + 0.5) / 256.0);
    if (h.a > 1.0 - uRoadC.y * 0.22) {
      vec2 f = fract(cell);
      vec2 lo = vec2(0.08 + h.r * 0.3, 0.06 + h.g * 0.2);
      vec2 hi = vec2(0.62 + h.b * 0.3, 0.94);
      vec2 e = min(f - lo, hi - f) * vec2(23.0, half_ * 0.6667);
      float in_ = clamp(min(e.x / fs, e.y / fx) + 0.5, 0.0, 1.0);
      float seam = in_ * (1.0 - clamp(min(e.x, e.y) / 0.09, 0.0, 1.0));
      albedo = mix(albedo, albedo * (h.g > 0.5 ? 0.72 : 1.22), in_ * 0.8);
      albedo = mix(albedo, vec3(0.018), seam * 0.75);
      rough = mix(rough, 0.55, seam);
    }
    float cr = abs(texture2D(uAxNoise, uv * vec2(0.036, 0.041)).r - 0.5 + (mid.g - 0.5) * 0.12);
    float crack = (1.0 - smoothstep(0.0012, 0.0042 + fx * 0.03, cr)) * smoothstep(0.62, 0.8, big.g) * uRoadC.y;
    crack *= 1.0 - smoothstep(25.0, 70.0, dist);
    albedo = mix(albedo, vec3(0.02), crack * 0.5);
    rough = mix(rough, 0.55, crack * 0.6);
  }
  // rubber along the racing line and polished wheel tracks
  float rl = exp(-pow((x - vRoad.z) / 1.7, 2.0)) * vRoad.w * uRoadC.x;
  float tracks = exp(-pow((abs(abs(x) - half_ * 0.42) - 0.85) / 0.42, 2.0));
  albedo *= 1.0 - rl * (0.42 + mid.r * 0.25);
  albedo *= 1.0 - tracks * 0.10 * uRoadC.x;
  rough -= rl * 0.16 + tracks * 0.05;
  // dust gathers towards the edges
  float edge = smoothstep(half_ - 2.4, half_, abs(x) + (mid.r - 0.5) * 1.6 + (grain - 0.5) * 0.7);
  albedo = mix(albedo, uDirt * (0.55 + grain * 0.9), edge * uRoadC.z);

  // --- paint -------------------------------------------------------------------------
  float paint = 0.0;
  vec3 ink = uEdgeCol;
  float wear = smoothstep(0.16, 0.46, a0.a * 0.55 + mid.g * 0.6);
  float le = band(abs(x) - (half_ - uRoadA.y), 0.15, fx);
  paint = le;
  if (uRoadB.z > 0.5) {
    float c = uRoadB.z < 1.5 ? band(x, 0.15, fx) * dashes(s, uRoadB.x, uRoadB.y, fs)
            : uRoadB.z < 2.5 ? band(x, 0.15, fx) : band(abs(x) - 0.16, 0.13, fx);
    ink = mix(ink, uCenterCol, step(le, c));
    paint = max(paint, c);
  }
  if (uRoadA.z > 2.5) {
    float w = 2.0 * (half_ - uRoadA.y) / uRoadA.z;
    float q = (x + half_ - uRoadA.y) / w;
    float k = abs(q - floor(q + 0.5)) * w;
    float inner = step(0.5, q) * step(q, uRoadA.z - 0.5);
    float mid_ = mod(uRoadA.z, 2.0) < 0.5 && uRoadB.z > 0.5 ? step(0.3, abs(x)) : 1.0;
    float c = band(k, 0.13, fx) * inner * mid_ * dashes(s, uRoadB.x * 0.8, uRoadB.y, fs);
    ink = mix(ink, uEdgeCol, step(paint, c));
    paint = max(paint, c);
  }
  #ifdef ROAD_CURB
    float cw = uRoadA.w;
    float on = smoothstep(0.42, 0.5, vRoad.w) * step(half_ - cw, abs(x) - 0.0);
    // only the inside and exit of bends carry curbs
    float st = step(0.5, fract(s / 2.4));
    vec3 cc = mix(uCurb[0], uCurb[1], mix(st, 0.5, smoothstep(1.0, 3.0, fs)));
    albedo = mix(albedo, cc * (0.75 + grain * 0.4), on);
    rough = mix(rough, 0.6, on);
    paint *= 1.0 - on;
  #endif
  #ifdef ROAD_ZEBRA
    for (int i = 0; i < ROAD_ZEBRA; i++) {
      float in_ = band(s - uZebra[i].x, uZebra[i].y, fs);
      if (in_ <= 0.0) continue;
      float c = in_ * dashes(x, 0.5, 1.0, fx) * step(abs(x), half_ - uRoadA.y - 0.4);
      ink = mix(ink, vec3(0.72), step(0.001, in_));
      paint = mix(paint, c, in_);
    }
  #endif
  // start line and grid boxes
  if (uRoadD.z > 0.5) {
    float ds = uRoadD.y > 0.5 ? mod(s + uRoadD.x * 0.5, uRoadD.x) - uRoadD.x * 0.5 : s - uRoadE.x;
    float dc = abs(s - uRoadE.y) < 1.3 ? s - uRoadE.y : ds; // the finish of an open course
    if (abs(dc) < 1.3 && abs(x) < half_ - uRoadA.y) {
      vec2 q = vec2(dc, x) / 0.65;
      float ck = mod(floor(q.x) + floor(q.y), 2.0);
      ck = mix(ck, 0.5, smoothstep(0.4, 1.3, max(fs, fx) / 0.65));
      float in_ = band(dc, 2.6, fs);
      ink = mix(ink, mix(vec3(0.02), vec3(0.72), ck), in_);
      paint = max(paint, in_);
    }
    if (uRoadD.w > 0.5 && ds < -1.5 && ds > -26.0) {
      float g = mod(-ds - 2.65, 7.0);
      float side = abs(abs(x) - 2.0);
      float bar = band(g - 0.1, 0.2, fs) * step(side, 1.15);
      float leg = band(side - 1.1, 0.11, fx) * step(g, 1.7);
      float c = max(bar, leg) * step(-ds, 2.65 + 7.0 * 2.0 + 1.9);
      ink = mix(ink, vec3(0.72), step(paint, c));
      paint = max(paint, c);
    }
  }
  #ifdef ROAD_MARKS
    roadMarks(s, x, fs, fx, mid, albedo, rough, ink, paint);
  #endif
  paint *= uRoadB.w * mix(1.0, wear, 0.8);
  albedo = mix(albedo, ink * (0.8 + grain * 0.3), paint);
  rough = mix(rough, 0.55, paint);
  bump *= 1.0 - paint * 0.55;

  // --- water ----------------------------------------------------------------------------
  float wet = uAxWet.x * clamp(vVis.y * 2.2 - 0.5, 0.0, 1.0);
  float spec = 0.035;
  float gloss = 0.0;
  vec3 n = normalize(vN);
  if (wet > 0.0) {
    float low = 1.0 - a0.a;
    float pool = smoothstep(0.62 - uAxWet.z * 0.2, 0.72 - uAxWet.z * 0.16, big.r * 0.55 + mid.r * 0.35 + low * 0.18 + tracks * 0.05);
    float film = wet * (0.55 + low * 0.45);
    albedo *= mix(1.0, 0.42, wet);
    rough = mix(rough, mix(0.34, 0.24, uAxWet.y), film);
    rough = mix(rough, 0.05, pool * wet);
    bump *= mix(1.0, 0.45, film) * (1.0 - pool * wet);
    spec = mix(spec, 0.05, wet);
    gloss = pool * wet;
    #ifdef ROAD_FINE
    if (uAxWet.y > 0.05 && dist < 34.0) slope = mix(slope, ripples(uv, uAxTime) * 2.4, pool * 0.8 + 0.2), bump = max(bump, 0.12 * uAxWet.y * (1.0 - dist / 34.0));
    #endif
  }
  n = normalize(n + vec3(-slope.x, 0.0, -slope.y) * bump);
  vec3 extra = vec3(0.0);
  #ifdef AX_STRIP
    extra = axStrip(vec2(s, x));
  #endif
  #ifdef ROAD_MIRROR
    vec3 c = axShade(vAxW, n, albedo, 1.0, 0.0, vVis, extra) + roadMirror(s, x, n, wet, gloss, rough, paint);
  #elif defined(ROAD_WET)
    vec3 c = axShade(vAxW, n, albedo, 1.0, 0.0, vVis, extra) + wetMirror(s, x, n, gloss, wet, paint);
  #else
  vec3 c = axShade(vAxW, n, albedo, clamp(rough, 0.04, 1.0), spec, vVis, extra);
  #endif
  #ifdef ROAD_GLOW
    c += roadGlow(s, x, fs, fx);
  #endif
  gl_FragColor = vec4(axTone(axFog(c, vAxW)), 1.0);
  #include <colorspace_fragment>
}`
