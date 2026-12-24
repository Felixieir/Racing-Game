// A sea of clouds below the course, its thin mist around the rocks, and northern lights.
import { clamp, lerp, makeRng, sat, smooth } from '../core/math.js'
import { cached, eachWorley, normalize, pack, tileFbm } from '../core/texgen.js'
import { shaderMaterial } from '../core/shaderlib.js'
import { createOcean } from './water.js'

const SIZE = 512
/** Cauliflower relief of stratocumulus: rg slope, b height, a thin places. */
const billows = () =>
  cached('billows', () => {
    const n = SIZE
    const h = new Float32Array(n * n)
    const wx = tileFbm(n, 6, 5, 0.55, 271)
    const wy = tileFbm(n, 6, 5, 0.55, 272)
    // domes on domes, each generation leans on the one before
    for (const [period, seed, amp, warp] of [[5, 281, 1, 0.16], [11, 282, 0.5, 0.1], [25, 283, 0.25, 0.05], [53, 284, 0.12, 0.025]]) {
      eachWorley(n, period, period, seed, (i, f1) => (h[i] += amp * Math.sqrt(Math.max(0, 1.02 - f1 * f1 * 1.1))), wx, wy, warp)
    }
    normalize(h)
    const slope = [new Float32Array(n * n), new Float32Array(n * n)]
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const i = y * n + x
        const dx = h[y * n + ((x + 1) % n)] - h[y * n + ((x + n - 1) % n)]
        const dy = h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x]
        slope[0][i] = 0.5 + dx * 2.6
        slope[1][i] = 0.5 + dy * 2.6
      }
    }
    const thin = normalize(tileFbm(n, 4, 5, 0.5, 285))
    return { size: n, data: pack(n, slope[0], slope[1], h, thin) }
  })

const FIELD = /* glsl */ `
uniform sampler2D uBillow;
uniform vec4 uDeck; // level, height of the big domes, of the small ones, gathering far out
const mat2 TURN = mat2(0.8, 0.6, -0.6, 0.8);
vec2 deckA(vec2 p) { return p * 0.00062 + uAxTime * vec2(0.00062, 0.00031); }
vec2 deckB(vec2 p) { return TURN * p * 0.0023 + uAxTime * vec2(-0.0009, 0.0011) + 0.31; }
`

/**
 * edge(x, z): distance to the nearest rock, negative inside. depth(x, z): height of the deck
 * above the ground. glow: light of the course on the clouds next to it.
 */
export function createCloudSea(ctx, land, level, { edge, depth, glow = [0, 0, 0], reach = 9000, big = 34, small = 13 }) {
  const { THREE } = ctx
  const tile = billows()
  const rich = ctx.quality.tier.water > 0
  const uniforms = {
    uBillow: { value: ctx.texture(tile.data, tile.size, tile.size, { aniso: rich ? 4 : 1 }) },
    uDeck: { value: new THREE.Vector4(level, big, small, 330) },
    uGlow: { value: new THREE.Vector3(...glow) }
  }
  const material = ctx.own(
    shaderMaterial(ctx, {
      uniforms,
      defines: rich ? { RICH: 1 } : {},
      transparent: true,
      vertex: /* glsl */ `
attribute vec4 aSea;
varying vec2 vSea;
${FIELD}
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  float dist = length(w.xz - cameraPosition.xz);
  float a = textureLod(uBillow, deckA(w.xz), 2.0).b;
  float b = textureLod(uBillow, deckB(w.xz), 2.0).b;
  // towers gather far out, the deck stays calm at the cliffs
  float out_ = smoothstep(700.0, 4200.0, aSea.y);
  float calm = smoothstep(-20.0, 130.0, aSea.y);
  w.y += (a - 0.5) * (uDeck.y + uDeck.w * out_ * smoothstep(0.5, 0.95, a)) * mix(0.35, 1.0, calm) * (1.0 - smoothstep(5000.0, 9000.0, dist));
  w.y += (b - 0.5) * uDeck.z * (1.0 - smoothstep(500.0, 1500.0, dist));
  vAxW = w.xyz;
  vSea = aSea.xy;
  gl_Position = projectionMatrix * viewMatrix * w;
  axFar();
}`,
      fragment: /* glsl */ `
varying vec2 vSea; // height above the ground, distance to the rocks
uniform vec3 uGlow;
${FIELD}
void main() {
  vec3 w = vAxW;
  vec3 v = w - cameraPosition;
  float dist = length(v);
  v /= dist;
  vec2 pa = deckA(w.xz), pb = deckB(w.xz);
  vec4 a = texture2D(uBillow, pa);
  vec4 b = texture2D(uBillow, pb);
  float kb = 1.0 - smoothstep(900.0, 3600.0, dist);
  vec2 s = (a.rg - 0.5) * 2.5 + (b.rg - 0.5) * TURN * 1.7 * kb;
  float h = a.b * 0.62 + mix(0.5, b.b, kb) * 0.38;
  #ifdef RICH
    float kc = 1.0 - smoothstep(120.0, 640.0, dist);
    if (kc > 0.0) {
      vec4 c = texture2D(uBillow, w.xz * 0.0091 + uAxTime * vec2(0.0021, -0.0016));
      s += (c.rg - 0.5) * 0.85 * kc;
      h += (c.b - 0.5) * 0.16 * kc;
    }
  #endif
  vec3 n = normalize(vec3(-s.x, 0.62, -s.y));
  // domes shade their neighbours when the sun is low
  float flat_ = max(length(uAxSun.xz), 1e-3);
  vec2 to = uAxSun.xz / flat_;
  float high = texture2D(uBillow, pa + to * 0.045).b * 0.62 + texture2D(uBillow, pb + TURN * to * 0.05).b * 0.38;
  float rise = uAxSun.y / flat_;
  float shade = smoothstep(0.02, 0.42, high - h - rise * 0.42) * 0.85;
  float mu = dot(n, uAxSun);
  float lit = clamp(mu * 0.62 + 0.38, 0.0, 1.0);
  lit = mix(lit * lit * 0.55 + lit * 0.45, 0.35, uAxWet.y * 0.6) * (1.0 - shade);
  // crests let the light through when seen against the sun
  float back = clamp(dot(v, uAxSun), 0.0, 1.0);
  float thin = smoothstep(0.45, 0.85, h);
  vec3 sun = uAxSunCol * 0.31831 * (lit * 1.12 + pow(back, 5.0) * (0.25 + 0.75 * thin) * (1.0 - shade) * 0.9);
  vec3 sky = mix(uAxHorizon, uAxUp, 0.45 + 0.4 * n.y) * mix(0.3, 0.92, smoothstep(0.2, 0.78, h));
  vec3 c = 0.7 * (sun * mix(0.55, 1.0, smoothstep(0.2, 0.7, h)) + sky);
  c += uGlow * exp(-max(vSea.y, 0.0) * 0.011) * (0.35 + 0.65 * h) / uAxGrade.x;
  // the deck thins out around rocks
  float cover = smoothstep(2.0, 40.0, vSea.y + (h - 0.5) * 46.0) * smoothstep(-6.0, 26.0, vSea.x + (h - 0.5) * 34.0);
  gl_FragColor = vec4(axTone(axFog(c, w)), cover);
  #include <colorspace_fragment>
}`
    })
  )
  const shore = (x, z, out) => {
    const e = edge(x, z)
    // peaks far out have no distance, the height above their flanks serves instead
    const h = e > 0 ? depth(x, z) : 99
    out[0] = lerp(h * 6, e, smooth(0, 36, h))
    out[1] = 0
    out[2] = 0
  }
  const sea = createOcean(ctx, land, level, { material, shore, finest: 14, reach, chunk: 1100, near: 60 })
  for (const m of sea.meshes) {
    m.name = 'clouds'
    m.renderOrder = 905
    m.geometry.deleteAttribute('aShore')
    // room for the domes that rise above the flat mesh
    m.geometry.boundingSphere.radius += 140
  }
  return { ...sea, uniforms, material }
}

/** Slow veils of mist: list of { x, y, z, size, k }. Soft sprites in one draw call. */
export function createVeils(ctx, list, { alpha = 0.5 } = {}) {
  if (!list.length) return null
  const { THREE } = ctx
  const g = ctx.own(new THREE.InstancedBufferGeometry())
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(Float32Array.from(list.flatMap(v => [v.x, v.y, v.z, v.size])), 4))
  g.setAttribute('iB', new THREE.InstancedBufferAttribute(Float32Array.from(list.flatMap((v, i) => [v.k ?? 1, (i * 0.618) % 1])), 2))
  g.instanceCount = list.length
  const material = ctx.own(
    shaderMaterial(ctx, {
      uniforms: { uAlpha: { value: alpha } },
      transparent: true,
      depthWrite: false,
      vertex: /* glsl */ `
attribute vec4 iA;
attribute vec2 iB;
varying vec4 vQ;
varying vec3 vLight;
void main() {
  float life = fract(uAxTime * 0.021 + iB.y);
  vec3 c = iA.xyz + vec3(18.0, 5.0, 9.0) * (life - 0.5) * 2.0;
  vec3 f = cameraPosition - c;
  float dist = length(f);
  f /= dist;
  vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), f));
  vec3 u = cross(f, r);
  vec3 w = c + (r * position.x * 1.7 + u * position.y * 0.62) * iA.w;
  vAxW = w;
  float back = pow(clamp(dot(-f, uAxSun), 0.0, 1.0), 4.0);
  vLight = 0.92 * (uAxSunCol * 0.31831 * (0.62 + back) + mix(uAxHorizon, uAxUp, 0.5) * 0.85);
  vQ = vec4(position.xy, iB.y, iB.x * sin(life * 3.14159) * smoothstep(iA.w * 0.5, iA.w * 1.6, dist));
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
  axFar();
}`,
      fragment: /* glsl */ `
varying vec4 vQ;
varying vec3 vLight;
uniform float uAlpha;
void main() {
  float r = dot(vQ.xy, vQ.xy);
  if (r > 1.0) discard;
  vec4 a = texture2D(uAxNoise, vQ.xy * vec2(0.11, 0.07) + vQ.z * 7.0 + uAxTime * vec2(0.002, 0.0));
  float k = (1.0 - r) * (1.0 - r) * smoothstep(0.3, 0.75, a.r * 0.7 + a.g * 0.45);
  gl_FragColor = vec4(axTone(axFog(vLight, vAxW)), k * vQ.w * uAlpha);
  #include <colorspace_fragment>
}`
    })
  )
  const mesh = new THREE.Mesh(g, material)
  mesh.name = 'veils'
  mesh.frustumCulled = false
  mesh.matrixAutoUpdate = false
  mesh.renderOrder = 912
  ctx.root.add(mesh)
  return mesh
}

/** Colour of the northern lights by height, shared with the painted environment map. */
const CURTAIN = [[0.05, 0.75, 0.36], [0.03, 0.42, 0.55], [0.34, 0.08, 0.5]]

/** Curtains of light north of the course. heading: direction they fill. */
export function createAurora(ctx, { center, heading, power = 1 }) {
  const { THREE } = ctx
  const pos = []
  const uv = []
  const idx = []
  const COLS = 84
  const rand = makeRng('aurora')
  ;[[5200, 1050, 1900, 2.3, 0], [6900, 1500, 2600, 2.6, 1.7], [9000, 2300, 3300, 2.2, 4.1]].forEach(([R, low, tall, arc, seed]) => {
    const base = pos.length / 3
    const tilt = (rand() - 0.5) * 0.7
    for (let i = 0; i <= COLS; i++) {
      const t = i / COLS
      const a = heading + tilt + (t - 0.5) * arc
      const wave = Math.sin(t * 9 + seed) * 0.1 + Math.sin(t * 23 + seed * 2.1) * 0.035
      const r = R * (1 + wave)
      const [x, z] = [center[0] - Math.sin(a) * r, center[1] - Math.cos(a) * r]
      const y = low + Math.sin(t * 5 + seed) * 260
      pos.push(x, y, z, x * 1.04, y + tall, z * 1.04)
      uv.push(t * arc * 3 + seed, 0, t, t * arc * 3 + seed, 1, t)
      if (i < COLS) {
        const q = base + i * 2
        idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3)
      }
    }
  })
  const g = ctx.own(new THREE.BufferGeometry())
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pos), 3))
  g.setAttribute('aU', new THREE.BufferAttribute(Float32Array.from(uv), 3))
  g.setIndex(idx)
  const material = ctx.own(
    shaderMaterial(ctx, {
      uniforms: { uCol: { value: CURTAIN.map(c => new THREE.Vector3(...c)) }, uPower: { value: power } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertex: /* glsl */ `
attribute vec3 aU;
varying vec3 vU;
void main() {
  vU = aU;
  vec4 w = vec4(position, 1.0);
  vAxW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
  axFar();
}`,
      fragment: /* glsl */ `
varying vec3 vU;
uniform vec3 uCol[3];
uniform float uPower;
void main() {
  float t = uAxTime;
  float x = vU.x;
  float fold = texture2D(uAxNoise, vec2(x * 0.045 + t * 0.0016, t * 0.0021)).r;
  float ray = texture2D(uAxNoise, vec2(x * 0.42 + fold * 0.4 + t * 0.004, t * 0.006 + vU.y * 0.012)).g;
  float patch_ = smoothstep(0.38, 0.72, texture2D(uAxNoise, vec2(x * 0.021 - t * 0.0011, 0.37)).r * 0.75 + fold * 0.35);
  // sharp lower hem, rays fade upwards
  float y = clamp(vU.y + (fold - 0.5) * 0.16, 0.0, 1.0);
  float hem = smoothstep(0.02, 0.1, y);
  float k = hem * exp(-y * mix(5.2, 2.4, ray)) * (0.35 + 1.1 * ray * ray) * patch_;
  k *= smoothstep(0.0, 0.12, vU.z) * smoothstep(1.0, 0.88, vU.z);
  vec3 c = mix(uCol[0], uCol[1], smoothstep(0.1, 0.45, y));
  c = mix(c, uCol[2], smoothstep(0.35, 0.85, y));
  gl_FragColor = vec4(axTone(c * k * uPower / uAxGrade.x), 1.0);
  #include <colorspace_fragment>
}`
    })
  )
  const mesh = new THREE.Mesh(g, material)
  mesh.name = 'aurora'
  mesh.frustumCulled = false
  mesh.matrixAutoUpdate = false
  mesh.renderOrder = 902
  ctx.root.add(mesh)
  return mesh
}

/** Matching glow for the reflection map: envPaint(direction, radiance). */
export const auroraPaint = (heading, power) => (d, L) => {
  if (d[1] < 0.12) return
  const a = Math.atan2(-d[0], -d[2]) - heading
  const k = smooth(1.5, 0.4, Math.abs(Math.atan2(Math.sin(a), Math.cos(a)))) * smooth(0.12, 0.24, d[1]) * smooth(0.75, 0.3, d[1]) * power
  if (k <= 0) return
  const t = sat((d[1] - 0.18) * 2)
  for (let c = 0; c < 3; c++) L[c] += lerp(CURTAIN[0][c], CURTAIN[2][c], t) * k * (0.7 + 0.3 * Math.sin(a * 13)) * clamp(1 - t * 0.5, 0, 1)
}
