// Everything on the ground beside a race track: kerbs, paved and painted run-off, raked gravel
// traps and mown lawn in one mesh with course coordinates, then rails, walls, tyre barriers
// and catch fences along the line that the plan of the course provides.
import { box, Geo, M } from '../core/geo.js'
import { clamp, lerp, mod, smooth } from '../core/math.js'
import { GLOW_GLSL } from '../core/facade.js'
import { shaderMaterial } from '../core/shaderlib.js'
import { block, SURF } from './kit.js'
import { sweep } from './verge.js'

export const LAWN = [0x34451e, 0x495e29, 0x5f7536, 0x778c48, 0x93a35d]
export const MEADOW = [0x343d1b, 0x4c5529, 0x656b38, 0x81824d, 0x9d9966]
export const TRAP = [0x6d614c, 0x8f8167, 0xad9e82, 0xc9bb9d]

const RED = [0.56, 0.018, 0.02]
const BLUE = [0.012, 0.085, 0.4]
const WHITE = [0.68, 0.68, 0.66]

/** Square wave with a softened edge, fades to its mean when it gets too fine. */
export const WAVE = /* glsl */ `
float msWave(float x, float fw) {
  float t = abs(fract(x) - 0.5) * 2.0;
  return mix(clamp((t - 0.5) / max(fw * 2.0, 1e-3) + 0.5, 0.0, 1.0), 0.5, smoothstep(0.35, 1.0, fw));
}
float msIn(float d, float fw) { return clamp(d / max(fw, 1e-4) + 0.5, 0.0, 1.0); }
`

/** Hooks for createSurface: floodlight for the landscape. */
export const landHooks = lit => (lit ? { pars: GLOW_GLSL, extra: 'axGlow(w, n)' } : null)

/** Hooks for createSurface that turn the ground material into the trackside material. */
export function tracksideHooks(ctx, { asphalt, lit, strip }) {
  const { THREE } = ctx
  return {
    defines: strip ? { MS_STRIP: 1 } : {},
    uniforms: {
      uAsphalt: asphalt,
      uKerb: { value: [RED, WHITE, BLUE, WHITE].map(c => new THREE.Vector3(...c)) }
    },
    attributes: 'attribute vec4 aS, aZ;\nattribute vec2 aK;\nvarying vec4 vS, vZ;\nvarying vec2 vK;',
    vertex: 'vS = aS; vZ = aZ; vK = aK;',
    pars: /* glsl */ `
varying vec4 vS; // course position, distance from the road edge, side, width of the kerb
varying vec4 vZ; // paved width, gravel from and to, barrier
varying vec2 vK; // kerb colours, painted run-off
uniform sampler2D uAsphalt;
uniform vec3 uKerb[4];
${WAVE}
${lit ? GLOW_GLSL : ''}`,
    weights: /* glsl */ `
  float e = vS.y;
  float fe = max(fwidth(e), 1e-4);
  float fs = max(fwidth(vS.x), 1e-4);
  if (fs > 50.0) fs = 0.1;
  float trap = vZ.z > vZ.y ? msIn(min(e - vZ.y, vZ.z - e) + (meso.g - 0.5) * 0.5, max(fe, 0.1)) : 0.0;
  g.xy = mix(g.xy, vec2(0.0, 2.0), trap);`,
    paint: /* glsl */ `
  float s = vS.x;
  float lawn = (1.0 - g.y) * (1.0 - rock);
  // the mower leaves bands across and along the course
  float mow = abs(msWave(s / 15.0, fs / 15.0) - msWave(e / 11.0 + 0.2, fe / 11.0));
  alb *= mix(1.0, 0.8 + mow * 0.4, lawn * smoothstep(46.0, 26.0, e));
  n = normalize(mix(n, N, lawn * 0.35));
  // direction of growing distance from the road, for raked gravel and ribbed kerbs
  float ex = dFdx(e), ey = dFdy(e);
  vec2 out_ = vec2(ex * dy.y - ey * dx.y, ey * dx.x - ex * dy.x);
  out_ *= sign(dx.x * dy.y - dx.y * dy.x) / max(length(out_), 1e-6);
  if (trap > 0.0) {
    float ph = (e + 0.35 * sin(s * 0.09) + 0.12 * sin(s * 0.31)) * 9.5;
    float fine = trap * (1.0 - smoothstep(0.1, 0.4, fe));
    alb *= 1.0 + 0.2 * sin(ph) * fine;
    n = normalize(n + vec3(out_.x, 0.0, out_.y) * cos(ph) * 0.3 * fine);
  }
  float kw = vS.w;
  float hard = msIn(vZ.x - e, fe);
  float kerb = kw > 0.2 ? msIn(min(e + 0.03, kw - e), fe) : 0.0;
  #ifdef MS_STRIP
    kerb = 0.0;
  #endif
  if (hard + kerb > 0.0) {
    vec4 a0 = texture2D(uAsphalt, w.xz * 0.42);
    vec4 a1 = texture2D(uAsphalt, w.zx * 0.083 + 0.37);
    vec3 tar = vec3(0.118, 0.119, 0.123) * (0.42 + a0.b * 1.18) * (0.86 + a1.b * 0.3) * (0.84 + macro.r * 0.34);
    float r = 0.93;
    float worn = 0.72 + 0.28 * smoothstep(0.2, 0.5, a0.a * 0.55 + meso.g * 0.6);
    // green safety strip behind the kerb, then painted lanes that slow a car down
    float turf = msIn(min(e - max(kw, 0.35), 0.35 + kw * 1.9 - e), fe) * smoothstep(0.3, 1.0, kw) * (1.0 - vK.y);
    tar = mix(tar, vec3(0.022, 0.12, 0.05) * (0.7 + a0.b * 0.5), turf * worn);
    if (vK.y > 0.02) {
      float q = e - 1.75;
      float first = msIn(min(q, 2.5 - q), fe);
      float id = floor((q - 3.4) / 3.3);
      float f = (q - 3.4) - id * 3.3;
      float line = q > 3.4 ? msIn(min(f, 1.25 - f), fe) : 0.0;
      line = mix(line, 0.38, smoothstep(1.2, 3.0, fe));
      vec3 c = mod(id, 2.0) < 0.5 ? uKerb[0] * 0.95 : uKerb[2];
      float gate = smoothstep(0.02, 0.35, vK.y) * worn;
      float chev = msWave((s + e * 1.1) / 5.0, (fs + fe) / 5.0);
      tar = mix(tar, mix(uKerb[2], uKerb[1], chev) * (0.72 + a0.b * 0.45), first * gate);
      tar = mix(tar, c * (0.72 + a0.b * 0.45), line * gate);
      r = mix(r, 0.62, max(first, line) * gate);
    }
    // tyre marks of cars that ran wide
    float skid = smoothstep(0.62, 0.8, texture2D(uAxNoise, vec2(e * 0.21 + s * 0.012, s * 0.0019)).r) * smoothstep(0.0, 2.0, e);
    tar *= 1.0 - 0.32 * skid;
    vec3 nn = normalize(N + vec3(0.5 - a0.r, 0.0, 0.5 - a0.g) * 1.1 / (1.0 + dist * 0.045));
    if (kerb > 0.0) {
      float st = msWave(s / 3.4, fs / 3.4);
      vec3 c = mix(mix(uKerb[1], uKerb[0], st), mix(uKerb[3], uKerb[2], st), step(0.5, vK.x));
      c *= (0.78 + a0.b * 0.34) * (0.86 + meso.r * 0.2);
      // rubber on the edge that is used most
      c *= 1.0 - 0.42 * smoothstep(0.75, 0.0, e) * smoothstep(0.35, 0.7, texture2D(uAxNoise, vec2(s * 0.021, 0.4)).r);
      float rib = s * 20.94;
      float near = 1.0 - smoothstep(0.05, 0.17, fs);
      nn = normalize(nn + vec3(-out_.y, 0.0, out_.x) * cos(rib) * 0.24 * near);
      tar = mix(tar, c, kerb);
      r = mix(r, 0.55, kerb);
    }
    float k = max(hard, kerb);
    // the same water film as on the road
    float film = uAxWet.x * k;
    float pool = smoothstep(0.62 - uAxWet.z * 0.2, 0.72 - uAxWet.z * 0.16, texture2D(uAxNoise, w.xz * 0.011).r * 0.55 + texture2D(uAxNoise, w.xz * 0.047 + 0.21).r * 0.35 + (1.0 - a0.a) * 0.18) * (1.0 - kerb);
    r = mix(r, mix(0.44, 0.08, pool), film);
    tar *= 1.0 - 0.24 * film;
    nn = normalize(mix(nn, N, film * (0.5 + 0.5 * pool)));
    alb = mix(alb, tar, k);
    n = normalize(mix(n, nn, k));
    rough = mix(rough, r, k);
    ao = mix(ao, 1.0, k);
    leaf *= 1.0 - k;
    least = mix(0.2, 0.05, k);
  }`,
    extra: lit ? 'axGlow(w, n)' : null
  }
}

/**
 * The ground mesh between the road and the landscape behind the barriers. G (layout) adds the
 * grass banks for spectators.
 */
export function createTrackside(ctx, land, P, G, { material, step = 3, section = 160 }) {
  const { THREE } = ctx
  const path = P.stage
  const { half, closed, length } = path
  const n = Math.max(4, Math.round(length / step))
  const f = {}
  const p = {}
  const vis = [1, 1]
  const per = Math.max(8, Math.round(section / step))
  const HIGH = [0.35, 0.8, 0.8, 0.12] // kerb profile between road, crest and lawn
  let triangles = 0
  const q = (list, s) => {
    const v = clamp(s, 0, length) / P.ds
    const i = Math.min(P.n - 1, v | 0)
    return list[i] + (list[i + 1] - list[i]) * (v - i)
  }
  const cols = new Float32Array(18)
  for (let from = 0; from < n; from += per) {
    const to = Math.min(n, from + per)
    // more columns where a bank rises
    let banks = false
    for (let i = from - 1; i <= to + 1; i++) if (G.bank((i / n) * length, -1) > 0 || G.bank((i / n) * length, 1) > 0) banks = true
    const COLS = banks ? 18 : 14
    const rows = to - from + 1
    const count = rows * 2 * COLS
    const position = new Float32Array(count * 3)
    const normal = new Int16Array(count * 4)
    const weight = new Uint8Array(count * 4)
    const light = new Uint8Array(count * 4)
    const aS = new Float32Array(count * 4)
    const aZ = new Float32Array(count * 4)
    const aK = new Uint8Array(count * 2)
    const index = []
    for (let sd = 0; sd < 2; sd++) {
      const sg = sd ? 1 : -1
      const z = P.zones[sd]
      const base = sd * rows * COLS
      for (let i = 0; i < rows; i++) {
        const s = ((from + i) / n) * length
        path.at(closed && s >= length ? 0 : s, p)
        const wall = q(z.wall, s)
        const kerb = q(z.kerb, s)
        const hard = q(z.hard, s)
        const g0 = q(z.g0, s)
        const g1 = q(z.g1, s)
        const c = p.curvature * -sg
        const most = Math.min(q(P.room[sd], s) + 3, c > 1e-4 ? 1 / c - half - 1.2 : 99)
        const list = [-0.4, 0, 0.45, 1.05, 1.5, 1.7, lerp(1.7, wall, 0.3), lerp(1.7, wall, 0.62), wall - 0.5, wall + 0.9]
        if (banks) {
          const b = smooth(0, 0.3, G.bank(s, sg))
          for (const [flat, high] of [[2.6, 2.6], [4.4, 5.8], [6.2, 9], [8.2, 12.3], [10.4, 15.5], [12.6, 18.5], [14.8, 23], [17, 28]]) list.push(wall + lerp(flat, high, b))
        } else list.push(wall + 3.4, wall + 6.8, wall + 11, wall + 17)
        for (let k = 0; k < COLS; k++) cols[k] = k < 3 ? list[k] : Math.max(cols[k - 1] + 0.06, Math.min(list[k], most - (COLS - 1 - k) * 0.06))
        for (let k = 0; k < COLS; k++) {
          const v = base + i * COLS + k
          const e = cols[k]
          const lat = sg * (half + e)
          const x = p.x + p.rx * lat
          const zz = p.z + p.rz * lat
          let y
          if (k < 2) y = p.y - (k ? 0.012 : 0.075)
          else if (k < 6) y = p.y - 0.02 + (P.kind === 'strip' ? 0 : (k < 6 ? HIGH[k - 2] : 0) * 0.052 * (kerb / 1.5)) - (e > 1.2 ? 0.02 : 0)
          else {
            y = land.height(x, zz, f) + (banks ? G.hill(s, sg, e) : 0)
            // the last column dives below the terrain that takes over there
            if (k === COLS - 1) y -= 0.8
          }
          position[v * 3] = x
          position[v * 3 + 1] = y
          position[v * 3 + 2] = zz
          aS.set([s, e, sg, kerb], v * 4)
          aZ.set([hard, g0, g1, wall], v * 4)
          aK[v * 2] = q(z.tint, s) > 0.5 ? 255 : 0
          aK[v * 2 + 1] = clamp(q(z.paint, s), 0, 1) * 255
          land.light(x, zz, vis)
          light[v * 4] = vis[0] * 255
          light[v * 4 + 1] = vis[1] * 255
          weight[v * 4] = P.meadow ? clamp(P.meadow(x, zz, e - wall), 0, 1) * 255 : 0
        }
      }
      for (let i = 0; i < rows; i++) {
        for (let k = 0; k < COLS; k++) {
          const v = base + i * COLS + k
          const a = base + Math.max(0, i - 1) * COLS + k
          const b = base + Math.min(rows - 1, i + 1) * COLS + k
          const c = base + i * COLS + Math.max(0, k - 1)
          const d = base + i * COLS + Math.min(COLS - 1, k + 1)
          const t = [0, 1, 2].map(j => position[b * 3 + j] - position[a * 3 + j])
          const u = [0, 1, 2].map(j => (position[d * 3 + j] - position[c * 3 + j]) * sg)
          const nx = u[1] * t[2] - u[2] * t[1]
          const ny = u[2] * t[0] - u[0] * t[2]
          const nz = u[0] * t[1] - u[1] * t[0]
          const l = (Math.hypot(nx, ny, nz) || 1) * (ny < 0 ? -1 : 1)
          normal[v * 4] = (nx / l) * 32767
          normal[v * 4 + 1] = (ny / l) * 32767
          normal[v * 4 + 2] = (nz / l) * 32767
        }
      }
      for (let i = 0; i < rows - 1; i++) {
        for (let k = 0; k < COLS - 1; k++) {
          const a = base + i * COLS + k
          const c = a + COLS
          if (sg > 0) index.push(a, a + 1, c, a + 1, c + 1, c)
          else index.push(a, c, a + 1, a + 1, c, c + 1)
        }
      }
    }
    const g = ctx.own(new THREE.BufferGeometry())
    g.setAttribute('position', new THREE.BufferAttribute(position, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true))
    g.setAttribute('aW', new THREE.BufferAttribute(weight, 4, true))
    g.setAttribute('aVis', new THREE.BufferAttribute(light, 4, true))
    g.setAttribute('aS', new THREE.BufferAttribute(aS, 4))
    g.setAttribute('aZ', new THREE.BufferAttribute(aZ, 4))
    g.setAttribute('aK', new THREE.BufferAttribute(aK, 2, true))
    g.setIndex(new THREE.BufferAttribute(Uint16Array.from(index), 1))
    g.computeBoundingSphere()
    const mesh = new THREE.Mesh(g, material)
    mesh.name = 'trackside'
    mesh.matrixAutoUpdate = false
    mesh.renderOrder = 12
    ctx.root.add(mesh)
    triangles += index.length / 3
  }
  return triangles
}

// --- barriers ------------------------------------------------------------------------------------
const STEEL = { color: [0.36, 0.37, 0.385], rough: 0.5, metal: 0.6, surf: SURF.metal }
const POST = { color: [0.3, 0.31, 0.33], rough: 0.6, metal: 0.6, surf: SURF.metal }
const WALL = { color: [0.44, 0.44, 0.43], rough: 0.82, surf: SURF.concrete }

/** Contiguous stretches of the course with the same answer of test(s). */
export function runs(path, step, test) {
  const list = []
  const n = Math.round(path.length / step)
  let start = 0
  let last = test(path.length / n / 2)
  for (let i = 1; i <= n; i++) {
    const v = i < n ? test(((i + 0.5) / n) * path.length) : null
    if (v !== last) {
      list.push([(start / n) * path.length, (i / n) * path.length, last])
      start = i
      last = v
    }
  }
  return list
}

/**
 * kindAt(s, side) => 'rail' | 'wall' | 'tyres' | 'none', a trailing '+' adds a catch fence.
 * Returns the fence stretches for createFence.
 */
export function buildBarriers(kit, P, kindAt, { stack, belt }) {
  const path = P.stage
  const { half } = path
  const p = {}
  const fences = []
  const beam = [[0.075, -0.15], [0, -0.08], [0, 0], [0.07, 0.075], [0, 0.15]]
  const post = block(0.1, 1.5, 0.08)
  const arm = block(0.07, 0.07, 0.62)
  const tall = block(0.09, 3.5, 0.09)
  const lean = block(0.08, 0.95, 0.08)
  const place = (s, sg, e, y, turn = 0) => {
    path.at(s, p)
    const lat = sg * (half + e)
    return M.mul(M.t(p.x + p.rx * lat, p.y + p.ramp + y, p.z + p.rz * lat), M.ry(p.yaw + turn))
  }
  for (const sg of [-1, 1]) {
    for (const [a, b, name] of runs(path, 4, s => kindAt(s, sg))) {
      if (!name || name === 'none') continue
      const fence = name.endsWith('+')
      const kind = fence ? name.slice(0, -1) : name
      const wall = s => P.wall(s, sg)
      const line = (s, e, sec, o = {}) => sweep(path, s, e, sg, sec, { step: 4, shape: q => sec.map(([l, h]) => [l + wall(clamp(q, a, b)), h]), ...o })
      for (let s = a; s < b; s += 48) {
        const e = Math.min(b, s + 48)
        if (kind === 'rail' || kind === 'tyres') {
          for (const y of [0.34, 0.68, 1.02]) kit.add(line(s, e, beam.map(([l, h]) => [l, h + y])), STEEL)
          for (let q = s + 1; q < e; q += 4) kit.add(post, POST, place(q, sg, wall(q) + 0.17, 0.42))
        }
        if (kind === 'wall') {
          kit.add(line(s, e, [[0, -0.3], [0.03, 0.1], [0.12, 1.05], [0.34, 1.05], [0.4, -0.3]]), WALL)
          kit.add(line(s, e, [[0.02, 0.86], [0.095, 1.02]], { x0: -0.012 }), { color: RED, rough: 0.5 })
        }
        if (kind === 'tyres') {
          for (let q = s; q < e - 1; q += 8) {
            const r = Math.min(e, q + 8)
            const n = Math.round(q / 8) % 4
            const style = n % 2 ? { color: n === 1 ? WHITE : RED, rough: 0.55, surf: belt } : { color: [0.03, 0.03, 0.032], rough: 0.85, surf: stack }
            kit.add(line(q, r, [[-1.28, -0.12], [-1.28, 0.98], [-1.2, 1.06], [-0.2, 1.06], [-0.12, 0.98]]), style)
          }
        }
        if (fence) {
          for (let q = s + 2; q < e; q += 4) {
            kit.add(tall, POST, place(q, sg, wall(q) + 0.45, 1.75))
            kit.add(lean, POST, M.mul(place(q, sg, wall(q) + 0.2, 3.78), M.rz(sg * 0.62)))
            if (Math.round(q / 4) % 3 === 0) kit.add(arm, POST, M.mul(place(q, sg, wall(q) + 0.75, 1.2, Math.PI / 2), M.rx(-0.9 * sg)))
          }
        }
      }
      if (fence) fences.push({ from: a, to: b, side: sg, wall, y0: kind === 'wall' ? 1.02 : 0.2 })
    }
  }
  return fences
}

/** Wire mesh of all catch fences: thin wires close up, a light veil from afar. */
export function createFence(ctx, P, land, list, { lit = false } = {}) {
  if (!list.length) return null
  const { THREE } = ctx
  const path = P.stage
  const p = {}
  const vis = [1, 1]
  const material = ctx.own(
    shaderMaterial(ctx, {
      surface: true,
      vertex: /* glsl */ `
attribute vec2 aVis;
varying vec2 vUv, vVis;
varying vec3 vN;
void main() {
  vAxW = position;
  vUv = uv;
  vVis = aVis;
  vN = normal;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  axFar();
}`,
      fragment: /* glsl */ `
varying vec2 vUv, vVis;
varying vec3 vN;
${lit ? GLOW_GLSL : ''}
float wires(float x, float gap, float w, float fw) {
  float d = (0.5 - abs(fract(x / gap) - 0.5)) * gap;
  return mix(clamp((w * 0.5 - d) / fw + 0.5, 0.0, 1.0) * min(1.0, w / fw + 0.2), w / gap, smoothstep(gap * 0.25, gap * 0.8, fw));
}
void main() {
  vec2 fw = max(fwidth(vUv), 1e-4);
  float a = max(wires(vUv.x, 0.1, 0.006, fw.x), wires(vUv.y, 0.05, 0.005, fw.y));
  a = max(a, wires(vUv.y + 0.02, 0.92, 0.022, fw.y));
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  vec3 extra = ${lit ? 'axGlow(vAxW, n)' : 'vec3(0.0)'};
  vec3 c = axShade(vAxW, normalize(n + vec3(0.0, 0.6, 0.0)), vec3(0.3, 0.31, 0.32), 0.55, 0.12, vVis, extra);
  float dist = length(vAxW - cameraPosition);
  a = min(a * mix(1.0, 1.5, smoothstep(20.0, 90.0, dist)), 0.9) * smoothstep(420.0, 260.0, dist);
  if (a < 0.004) discard;
  gl_FragColor = vec4(axTone(axFog(c, vAxW)), a);
  #include <colorspace_fragment>
}`,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  )
  const chunks = new Map()
  for (const r of list) {
    for (let s = r.from; s < r.to - 0.01; s += 120) {
      const e = Math.min(r.to, s + 120)
      path.at((s + e) / 2, p)
      const key = Math.round(p.x / 260) + ':' + Math.round(p.z / 260)
      if (!chunks.has(key)) chunks.set(key, new Geo(512, 1024))
      const g = chunks.get(key)
      const n = Math.max(1, Math.round((e - s) / 4))
      const prof = [[0.42, r.y0], [0.42, 3.42], [-0.12, 4.15]]
      for (let i = 0; i <= n; i++) {
        const at = s + ((e - s) * i) / n
        path.at(path.closed ? mod(at, path.length) : at, p)
        const w = path.half + r.wall(at)
        prof.forEach(([l, h], k) => {
          const lat = r.side * (w + l)
          const v = k === 2 ? 0.9 : 0
          g.v(p.x + p.rx * lat, p.y + h, p.z + p.rz * lat, -p.rx * r.side * (1 - v * 0.4), -v * 0.6, -p.rz * r.side * (1 - v * 0.4), at, k === 2 ? prof[1][1] + 0.91 : h)
        })
        if (!i) continue
        const o = g.nv - 6
        for (let k = 0; k < 2; k++) g.quad(o + k, o + k + 1, o + k + 4, o + k + 3)
      }
    }
  }
  for (const src of chunks.values()) {
    const g = ctx.own(new THREE.BufferGeometry())
    const v = new Uint8Array(src.nv * 2)
    for (let i = 0; i < src.nv; i++) {
      land.light(src.pos[i * 3], src.pos[i * 3 + 2], vis)
      v[i * 2] = vis[0] * 255
      v[i * 2 + 1] = vis[1] * 255
    }
    g.setAttribute('position', new THREE.BufferAttribute(src.pos.slice(0, src.nv * 3), 3))
    g.setAttribute('normal', new THREE.BufferAttribute(src.nor.slice(0, src.nv * 3), 3))
    g.setAttribute('uv', new THREE.BufferAttribute(src.uv.slice(0, src.nv * 2), 2))
    g.setAttribute('aVis', new THREE.BufferAttribute(v, 2, true))
    g.setIndex(new THREE.BufferAttribute(Uint32Array.from(src.idx.subarray(0, src.ni)), 1))
    g.computeBoundingSphere()
    const mesh = new THREE.Mesh(g, material)
    mesh.name = 'fence'
    mesh.matrixAutoUpdate = false
    mesh.renderOrder = 60
    ctx.root.add(mesh)
  }
  return chunks.size
}

/** Large tyres around a post, for example at the end of a pit wall. */
export function tyrePile(kit, m, stack, n = 3) {
  for (let i = 0; i < n; i++) kit.add(box(0.66, 0.92, 0.66, 0.24, 1), { color: [0.03, 0.03, 0.032], rough: 0.85, surf: stack }, M.mul(m, M.t((i - (n - 1) / 2) * 0.68, 0.46, 0)))
}
