// Water surfaces: calm lakes and the ocean share one shader (depth tinted absorption,
// reflections from the surroundings panorama, sun glitter, shore foam), plus waterfalls.
import { laceTexture, waterTexture } from '../core/texgen.js'
import { shaderMaterial } from '../core/shaderlib.js'

export function waterMaterial(ctx, { shallow = [0.09, 0.2, 0.19], deep = [0.006, 0.035, 0.045], clarity = 0.55, waves = 0, foam = 0.5, scale = 1 } = {}) {
  const { THREE } = ctx
  const w = waterTexture()
  return ctx.own(
    shaderMaterial(ctx, {
      shadow: true,
      head: false,
      uniforms: {
        uWater: { value: ctx.texture(w.data, w.size, w.size, { aniso: 4 }) },
        uShallow: { value: new THREE.Vector3(...shallow) },
        uDeep: { value: new THREE.Vector3(...deep) },
        uWaterP: { value: new THREE.Vector4(clarity, waves, foam, scale) }
      },
      defines: waves > 0 ? { OCEAN: 1 } : {},
      vertex: /* glsl */ `
attribute float aDepth;
attribute vec2 aVis;
varying float vDepth;
varying vec2 vVis;
varying vec3 vWave;
uniform vec4 uWaterP;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWave = vec3(0.0);
  #ifdef OCEAN
    // three long swells, flattened towards the beach
    float k = uWaterP.y * smoothstep(0.0, 9.0, aDepth) * smoothstep(900.0, 250.0, distance(w.xyz, cameraPosition));
    vec3 a = vec3(w.x * 0.055 + w.z * 0.031, w.x * -0.021 + w.z * 0.083, w.x * 0.121 - w.z * 0.067) + uAxTime * vec3(0.62, 0.81, 1.13);
    vec3 s = sin(a), c = cos(a);
    w.y += k * dot(s, vec3(0.5, 0.32, 0.16));
    vWave = k * vec3(dot(c, vec3(0.5, 0.32, 0.16) * vec3(0.055, -0.021, 0.121)), 0.0, dot(c, vec3(0.5, 0.32, 0.16) * vec3(0.031, 0.083, -0.067)));
  #endif
  vAxW = w.xyz;
  vDepth = aDepth;
  vVis = aVis;
  gl_Position = projectionMatrix * viewMatrix * w;
  axFar();
}`,
      fragment: /* glsl */ `
varying float vDepth;
varying vec2 vVis;
varying vec3 vWave;
uniform sampler2D uWater, uAxEnv;
uniform float uAxEnvGain;
uniform vec3 uShallow, uDeep;
uniform vec4 uWaterP;
vec3 surroundings(vec3 r, float lod) {
  return textureLod(uAxEnv, vec2(atan(r.z, r.x) * 0.15915494 + 0.5, asin(clamp(r.y, -1.0, 1.0)) * 0.31830989 + 0.5), 0.0).rgb * uAxEnvGain;
}
void main() {
  vec3 w = vAxW;
  vec3 v = cameraPosition - w;
  float dist = length(v);
  v /= dist;
  vec2 p = w.xz * uWaterP.w;
  float t = uAxTime;
  vec4 a = texture2D(uWater, p * 0.071 + t * vec2(0.012, 0.009));
  vec4 b = texture2D(uWater, p * 0.023 + t * vec2(-0.006, 0.0045) + 0.4);
  vec4 c0 = texture2D(uWater, p * 0.24 + t * vec2(0.021, -0.017));
  float near_ = 1.0 / (1.0 + dist * 0.018);
  vec2 s = (a.rg - 0.5) * 0.55 + (b.rg - 0.5) * 0.5 + (c0.rg - 0.5) * 0.45 * near_;
  #ifdef OCEAN
    float amp = 0.42;
  #else
    float amp = 0.16 + uAxWet.y * 0.2;
  #endif
  // glancing views see the calm average of many ripples
  amp *= mix(0.35, 1.0, near_) ;
  vec3 n = normalize(vec3(s.x * amp - vWave.x, 1.0, s.y * amp - vWave.z));
  float nv = max(dot(n, v), 0.0);
  float f = 0.02 + 0.98 * pow(1.0 - nv, 5.0);
  vec3 r = reflect(-v, n);
  r.y = abs(r.y) + 0.004;
  float shade = vVis.x;
  #ifdef AX_SHADOW
    shade *= axShadow(w, vec3(0.0, 1.0, 0.0));
  #endif
  shade *= axCloudShadow(w);
  vec3 refl = surroundings(normalize(r), 0.0) * mix(0.75, 1.0, vVis.y);
  // sun glitter widens with distance
  vec3 h = normalize(v + uAxSun);
  float nh = max(dot(n, h), 0.0);
  float rough = mix(0.0035, 0.02, smoothstep(10.0, 400.0, dist));
  float d = nh * nh * (rough - 1.0) + 1.0;
  refl += uAxSunCol * min(rough / (3.14 * d * d), 260.0) * 0.06 * shade;
  // light scattered back from the water body and the bed
  float depth = max(vDepth, 0.0);
  float path = depth * (1.0 + 0.6 * (1.0 - nv)) * uWaterP.x;
  vec3 light = uAxSunCol * 0.31831 * max(uAxSun.y, 0.0) * shade + uAxUp * vVis.y;
  vec3 body = mix(uShallow, uDeep, 1.0 - exp(-path * vec3(0.62, 0.36, 0.3))) * light;
  #ifdef OCEAN
    // crests let light through
    body += uShallow * light * smoothstep(0.1, 0.9, a.a * 0.6 + b.a * 0.5) * 0.5;
  #endif
  vec3 c = mix(body, refl, f);
  // foam along the shore
  float wash = depth - 0.22 - 0.16 * sin(t * 0.9 + b.a * 9.0 + w.x * 0.05);
  float fo = smoothstep(0.55, 0.0, wash) * smoothstep(0.25, 0.7, c0.b + a.b * 0.4) * uWaterP.z;
  #ifdef OCEAN
    fo = max(fo, smoothstep(0.72, 0.95, a.a * 0.55 + b.a * 0.5 + length(vWave) * 0.8) * 0.55 * near_);
    // breakers rolling towards the beach
    float roll = sin(depth * 2.1 + t * 0.75 + (b.a - 0.5) * 3.0);
    fo = max(fo, smoothstep(0.78, 0.98, roll) * smoothstep(3.4, 1.2, depth) * smoothstep(0.2, 0.6, c0.b + a.b * 0.5));
  #endif
  c = mix(c, vec3(0.78) * (light + uAxUp * 0.25), clamp(fo, 0.0, 1.0) * 0.85);
  float alpha = smoothstep(-0.02, 0.55, depth);
  alpha = max(alpha * mix(0.82, 1.0, f), clamp(fo, 0.0, 1.0));
  gl_FragColor = vec4(axTone(axFog(c, w)), alpha);
  #include <colorspace_fragment>
}`,
      transparent: true,
      depthWrite: false
    })
  )
}

/** Grid of water cells wherever the ground lies below level. */
export function createLake(ctx, land, level, { cell = 7, inside = true, material, x0 = land.near.x0, z0 = land.near.z0, x1 = land.near.x0 + (land.near.nx - 1) * land.near.step, z1 = land.near.z0 + (land.near.nz - 1) * land.near.step }) {
  const { THREE } = ctx
  const nx = Math.ceil((x1 - x0) / cell)
  const nz = Math.ceil((z1 - z0) / cell)
  const id = new Int32Array((nx + 1) * (nz + 1)).fill(-1)
  const f = {}
  const pos = []
  const dep = []
  const vis = []
  const index = []
  const wet = (i, j) => {
    const x = x0 + (i + 0.5) * cell
    const z = z0 + (j + 0.5) * cell
    if (land.near.at(x, z) > level + 0.9) return false
    land.probe(x, z, f)
    return (!inside || f.inside > 0.05) && f.d > land.path.half + 3
  }
  const l = [1, 1]
  const vertex = (i, j) => {
    const q = j * (nx + 1) + i
    if (id[q] < 0) {
      const x = x0 + i * cell
      const z = z0 + j * cell
      id[q] = pos.length / 3
      pos.push(x, level, z)
      dep.push(level - land.height(x, z, f))
      land.light(x, z, l)
      vis.push(l[0], l[1])
    }
    return id[q]
  }
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      if (!wet(i, j)) continue
      const a = vertex(i, j)
      const b = vertex(i + 1, j)
      const c = vertex(i + 1, j + 1)
      const d = vertex(i, j + 1)
      index.push(a, d, c, a, c, b)
    }
  }
  if (!index.length) return null
  const g = ctx.own(new THREE.BufferGeometry())
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pos), 3))
  g.setAttribute('aDepth', new THREE.BufferAttribute(Float32Array.from(dep), 1))
  g.setAttribute('aVis', new THREE.BufferAttribute(Float32Array.from(vis), 2))
  g.setIndex(index)
  g.computeBoundingSphere()
  const mesh = new THREE.Mesh(g, material)
  mesh.name = 'water'
  mesh.matrixAutoUpdate = false
  mesh.renderOrder = 910
  ctx.root.add(mesh)
  return mesh
}

/**
 * Falling water. path: [{ x, y, z, width }] from the lip to the pool, side: unit vector
 * across the fall. Adds mist cards at the bottom.
 */
export function createWaterfall(ctx, { path, side, visibility = [1, 1], mist = 9 }) {
  const { THREE } = ctx
  const n = path.length
  const pos = []
  const uv = []
  const idx = []
  let along = 0
  path.forEach((p, i) => {
    if (i) along += Math.hypot(p.x - path[i - 1].x, p.y - path[i - 1].y, p.z - path[i - 1].z)
    for (let k = 0; k <= 4; k++) {
      const u = k / 4 - 0.5
      const bulge = (0.25 - u * u) * 1.1
      pos.push(p.x + side[0] * p.width * u + side[2] * bulge, p.y, p.z + side[2] * p.width * u - side[0] * bulge)
      uv.push(u + 0.5, along, p.width, i / (n - 1))
    }
  })
  for (let i = 0; i < n - 1; i++) {
    for (let k = 0; k < 4; k++) {
      const a = i * 5 + k
      idx.push(a, a + 1, a + 5, a + 1, a + 6, a + 5)
    }
  }
  const g = ctx.own(new THREE.BufferGeometry())
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pos), 3))
  g.setAttribute('aFlow', new THREE.BufferAttribute(Float32Array.from(uv), 4))
  g.setIndex(idx)
  g.computeBoundingSphere()
  const uVis = { value: new THREE.Vector2(...visibility) }
  const fall = new THREE.Mesh(
    g,
    ctx.own(
      shaderMaterial(ctx, {
        uniforms: { uVis },
        vertex: `attribute vec4 aFlow; varying vec4 vFlow;
void main() { vFlow = aFlow; vec4 w = modelMatrix * vec4(position, 1.0); vAxW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; axFar(); }`,
        fragment: /* glsl */ `
varying vec4 vFlow;
uniform vec2 uVis;
void main() {
  float x = vFlow.x, y = vFlow.y;
  vec2 p = vec2(x * vFlow.z, y);
  // strands stretch while the water accelerates
  float t = uAxTime;
  float a = texture2D(uAxNoise, vec2(p.x * 0.19, p.y * 0.021 - t * 0.31)).r;
  float b = texture2D(uAxNoise, vec2(p.x * 0.47 + 0.3, p.y * 0.034 - t * 0.47)).g;
  float c = texture2D(uAxNoise, vec2(p.x * 1.3, p.y * 0.09 - t * 0.85)).r;
  float d = a * 0.5 + b * 0.34 + c * 0.24;
  float edge = smoothstep(0.0, 0.22, x) * smoothstep(1.0, 0.78, x);
  float body = smoothstep(0.38 - 0.16 * edge, 0.72, d * (0.55 + 0.6 * edge));
  float alpha = clamp(body * 1.5, 0.0, 1.0) * smoothstep(0.0, 0.06, vFlow.w + 0.03) * edge;
  vec3 light = uAxSunCol * 0.31831 * uVis.x * 0.62 * axCloudShadow(vAxW) + mix(uAxHorizon, uAxUp, 0.6) * uVis.y;
  vec3 col = mix(vec3(0.42, 0.52, 0.56), vec3(0.95), smoothstep(0.42, 0.7, d)) * light;
  gl_FragColor = vec4(axTone(axFog(col, vAxW)), alpha * 0.95);
  #include <colorspace_fragment>
}`,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    )
  )
  fall.name = 'waterfall'
  fall.matrixAutoUpdate = false
  fall.renderOrder = 915
  ctx.root.add(fall)
  const end = path[n - 1]
  const card = ctx.own(new THREE.InstancedBufferGeometry())
  card.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
  card.setIndex([0, 1, 2, 0, 2, 3])
  const seed = new Float32Array(mist * 4)
  for (let i = 0; i < mist; i++) seed.set([(i / mist - 0.5) * end.width * 1.5, (i * 0.618) % 1, 3.5 + ((i * 0.37) % 1) * 4, i * 1.7], i * 4)
  card.setAttribute('iA', new THREE.InstancedBufferAttribute(seed, 4))
  card.instanceCount = mist
  card.boundingSphere = new THREE.Sphere(new THREE.Vector3(end.x, end.y + 4, end.z), 16)
  const spray = new THREE.Mesh(
    card,
    ctx.own(
      shaderMaterial(ctx, {
        uniforms: { uVis, uBase: { value: new THREE.Vector3(end.x, end.y, end.z) }, uSide: { value: new THREE.Vector3(...side) } },
        vertex: `attribute vec4 iA; varying vec2 vQ; varying float vLife; varying float vSeed; uniform vec3 uBase, uSide;
void main() {
  vLife = fract(uAxTime * 0.16 + iA.y);
  vSeed = iA.w;
  vec3 c = uBase + uSide * iA.x + vec3(0.0, vLife * 6.5 + 0.3, 0.0) + vec3(uSide.z, 0.0, -uSide.x) * vLife * 5.0;
  float r = iA.z * (0.5 + vLife);
  vQ = position.xy;
  vec4 v = viewMatrix * vec4(c, 1.0);
  vAxW = c;
  v.xy += position.xy * r;
  gl_Position = projectionMatrix * v;
}`,
        fragment: `varying vec2 vQ; varying float vLife; varying float vSeed; uniform vec2 uVis;
void main() {
  float n = texture2D(uAxNoise, vQ * 0.12 + vSeed + vLife * 0.05).r;
  float a = smoothstep(1.0, 0.15, length(vQ)) * smoothstep(0.25, 0.7, n) * smoothstep(0.0, 0.15, vLife) * smoothstep(1.0, 0.4, vLife);
  vec3 light = uAxSunCol * 0.31831 * uVis.x * 0.6 + uAxUp * uVis.y;
  gl_FragColor = vec4(axTone(axFog(vec3(0.85) * light, vAxW)), a * 0.36);
  #include <colorspace_fragment>
}`,
        transparent: true,
        depthWrite: false
      })
    )
  )
  spray.name = 'mist'
  spray.matrixAutoUpdate = false
  spray.renderOrder = 916
  ctx.root.add(spray)
  return { fall, spray }
}

// --- open sea --------------------------------------------------------------------------------
/**
 * Wash of the waves on a beach, shared by the sand and the water so that both meet without a
 * seam. above: metres over the still water. Returns wetness of the sand, water film and foam.
 */
export const WASH = /* glsl */ `
uniform sampler2D uLace;
// foam that covers the given share of the surface: closed, a net, loose strands
float axLace(vec2 p, float cover) {
  vec2 e = fwidth(p);
  float soft = mix(0.13, 0.5, clamp((e.x + e.y) * 1.6, 0.0, 1.0));
  float v = texture2D(uLace, p * 0.071).r + (texture2D(uLace, p * 0.227 + 0.31).g - 0.5) * 0.36;
  return clamp(0.5 + (v - 1.0 + cover) / (2.0 * soft), 0.0, 1.0) * smoothstep(0.0, 0.12, cover);
}
float axBeat(vec2 p, float t) { return t * 0.128 + textureLod(uAxNoise, p * 0.0031, 0.0).r * 1.7; }
vec3 axWash(vec2 p, float above, float t) {
  float ph = fract(axBeat(p, t));
  vec4 m = texture2D(uAxNoise, p * 0.017 + 0.3);
  // quick rush up the sand, slow retreat
  float run = ph < 0.27 ? sin(ph * 5.8178) : 0.5 + 0.5 * cos((ph - 0.27) * 4.3036);
  float film = 0.05 + run * (0.16 + 0.42 * m.r) - above;
  float rush = smoothstep(0.36, 0.16, ph);
  // a closed line leads, the sheet behind it tears into a net and dissolves on the way back
  float front = smoothstep(0.03 + 0.06 * rush + 0.04 * m.g, 0.0, film);
  float sheet = (0.2 + 0.42 * rush) * smoothstep(1.0, 0.45, ph) * exp(-max(film, 0.0) * 2.2);
  float foam = smoothstep(0.0, 0.01, film) * axLace(p + ph * 0.5, max(front * mix(0.45, 1.15, rush), sheet)) * mix(0.75, 1.0, rush);
  return vec3(smoothstep(0.72 + 0.2 * m.g, 0.34, above), smoothstep(0.0, 0.05, film), clamp(foam, 0.0, 1.0));
}
`

const laces = new WeakMap()
/** Foam texture for WASH, one per graphics context. */
export function laceMap(ctx) {
  if (!laces.has(ctx)) {
    const l = laceTexture()
    laces.set(ctx, ctx.texture(l.data, l.size, l.size, { aniso: Math.min(4, ctx.quality.tier.aniso) }))
  }
  return laces.get(ctx)
}

const PIXEL = /* glsl */ `
  vec2 fx = dFdx(w.xz), fy = dFdy(w.xz);
  float foot = max(length(fx), length(fy));
`

/**
 * Sea surface for createOcean. Colours are what the water body scatters back: shallow over
 * pale sand, middle, deep. wind: direction the waves travel to, choppy scales the slopes.
 */
export function oceanMaterial(ctx, { shallow = [0.1, 0.33, 0.29], middle = [0.012, 0.115, 0.13], deep = [0.003, 0.024, 0.038], wind = [0, 1], choppy = 1, glitter = 1, foam = 1 } = {}) {
  const { THREE } = ctx
  const w = waterTexture()
  const rich = ctx.quality.tier.water > 0
  return ctx.own(
    shaderMaterial(ctx, {
      shadow: rich,
      uniforms: {
        uWater: { value: ctx.texture(w.data, w.size, w.size, { aniso: rich ? 8 : 2 }) },
        uShallow: { value: new THREE.Vector3(...shallow) },
        uMiddle: { value: new THREE.Vector3(...middle) },
        uDeep: { value: new THREE.Vector3(...deep) },
        uWind: { value: new THREE.Vector4(...wind, choppy, glitter) },
        uFoam: { value: foam },
        uLace: { value: laceMap(ctx) }
      },
      defines: rich ? { RICH: 1 } : {},
      vertex: /* glsl */ `
attribute vec4 aSea;
attribute vec4 aShore;
varying vec4 vSea;
varying vec4 vShore;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vAxW = w.xyz;
  vSea = aSea;
  vShore = aShore;
  gl_Position = projectionMatrix * viewMatrix * w;
  axFar();
}`,
      fragment: /* glsl */ `
varying vec4 vSea;   // depth, distance to the waterline, share of sand, sheltered water
varying vec4 vShore; // direction towards the shore, sun and sky visibility
uniform sampler2D uWater;
uniform float uFoam;
uniform vec3 uShallow, uMiddle, uDeep;
uniform vec4 uWind;
${WASH}
void main() {
  vec3 w = vAxW;
  vec3 v = cameraPosition - w;
  float dist = length(v);
  v /= dist;
  ${PIXEL}
  float t = uAxTime;
  float depth = max(vSea.x, 0.0);
  float q = max(vSea.y, 0.0);
  vec2 go = uWind.xy;
  vec2 cross_ = vec2(-go.y, go.x);
  // gusts darken and roughen the surface in large patches
  vec4 g0 = texture2D(uAxNoise, w.xz * 0.00105 - go * t * 0.0011);
  float gust = clamp(0.45 + g0.r * 1.35, 0.55, 1.5) * uWind.z;
  // waves of four sizes travelling with the wind, each vanishing below the pixel size
  vec2 p = vec2(dot(w.xz, cross_), dot(w.xz, go));
  vec4 a = texture2D(uWater, p * vec2(0.0079, 0.0125) + vec2(0.0007, -0.0125 * 3.4) * t);
  vec4 b = texture2D(uWater, p * vec2(0.029, 0.043) + vec2(0.0045, -0.043 * 1.9) * t + 0.37);
  vec4 k = 1.0 - smoothstep(0.05, 0.4, foot * vec4(0.0125, 0.043, 0.142, 0.42));
  vec2 s = (a.rg - 0.5) * 0.62 * k.x + (b.rg - 0.5) * 0.72 * k.y;
  #ifdef RICH
    vec4 c1 = texture2D(uWater, p * vec2(0.119, 0.142) + vec2(-0.017, -0.142 * 1.05) * t + 0.11);
    vec4 d1 = texture2D(uWater, p * 0.42 + vec2(0.05, -0.31) * t);
    s += (c1.rg - 0.5) * 0.78 * k.z + (d1.rg - 0.5) * 0.7 * k.w;
  #else
    vec4 c1 = b;
    k.zw = vec2(0.0);
  #endif
  float swell = 1.0 - vSea.w;
  gust *= mix(0.5, 1.0, swell);
  s *= gust;
  float calm = smoothstep(0.0, 26.0, q);
  s *= mix(0.35, 1.0, calm);
  // variance of all slopes that are too small to be drawn
  float var = 0.0011 + dot(1.0 - k * k, vec4(0.0028, 0.0037, 0.0044, 0.0036)) * gust * gust * calm;
  s = cross_ * s.x + go * s.y;
  float foam = 0.0;
  float lift = 0.0;
  float beat = axBeat(w.xz, t);
  #ifdef RICH
    if (q < 150.0) {
      // swell slows down in shallow water: crests turn parallel to the beach and break
      float tau = log(1.0 + 0.0857 * q) * 8.33;
      float wave = beat + tau * 0.128;
      float x = fract(wave);
      float id = floor(wave);
      vec4 along = texture2D(uAxNoise, w.xz * 0.0125 + id * 0.37);
      float power = smoothstep(0.3, 0.55, along.r) * vSea.z * swell;
      float near_ = smoothstep(150.0, 40.0, q) * smoothstep(-1.0, 7.0, q) * swell;
      float front = smoothstep(0.8, 0.97, x) * (1.0 - smoothstep(0.985, 1.0, x));
      float back = smoothstep(0.0, 0.03, x) * exp(-x * 7.0);
      s += vShore.xy * (back * 0.3 - front * 0.55) * near_ * mix(0.35, 1.0, power) * mix(0.5, 1.0, vSea.z);
      lift = (front + exp(-x * 9.0)) * near_ * power;
      float breaking = smoothstep(34.0, 17.0, q) * smoothstep(-2.0, 1.0, q);
      // the lip is closed white water, the sheet it leaves behind tears into a net and fades
      float lip = smoothstep(0.95, 0.985, x) + smoothstep(0.12, 0.0, x);
      float sheet = 0.78 * exp(-x * 2.6) * smoothstep(1.0, 0.6, x);
      float cover = breaking * power * max(lip * 1.2, sheet);
      // rocky shores churn all the time
      float churn = smoothstep(9.0 + 5.0 * sin(beat * 6.2832), 0.5, q) * (1.0 - vSea.z) * swell;
      cover = max(cover, churn * 0.72);
      foam = axLace(w.xz + id * 3.7, cover) * mix(0.7, 1.0, cover);
    }
  #endif
  // white caps far out
  float caps = smoothstep(0.86, 1.02, a.a * 0.62 + b.a * 0.5 + (gust - 1.0) * 0.32) * smoothstep(0.35, 0.75, c1.a) * calm * (1.0 - smoothstep(200.0, 900.0, dist));
  foam = max(foam, caps * 0.75);
  vec3 wash = axWash(w.xz, -vSea.x, t);
  foam = max(foam, wash.z * vSea.z * smoothstep(1.3, 0.2, depth) * swell) * uFoam;
  #ifdef RICH
    // rain dimples the surface
    s += (texture2D(uWater, w.xz * 0.9 + vec2(0.7, -0.4) * t).rg - 0.5) * 0.5 * uAxWet.y * k.w;
  #endif
  // facets leaning towards the viewer are the ones that can be seen at a flat angle
  float flat_ = length(v.xz) + 1e-4;
  vec2 to = v.xz / flat_;
  float tv = v.y / flat_;
  float open = tv - dot(s, to); // zero where a wave turns its back on the viewer
  float soft = open > 0.4 ? open : 0.05 * log(1.0 + exp(open * 20.0));
  float lean = soft - open + var / (tv + 0.8 * sqrt(var));
  vec3 n = normalize(vec3(to.x * lean - s.x, 1.0, to.y * lean - s.y));
  float nv = clamp(dot(n, v), 0.0, 1.0);
  float f = 0.02 + 0.98 * pow(1.0 - nv, 5.0);
  vec3 r = reflect(-v, n);
  r.y = abs(r.y) + 0.004;
  float shade = vShore.z * axCloudShadow(w);
  #ifdef AX_SHADOW
    shade *= axShadow(w, vec3(0.0, 1.0, 0.0));
  #endif
  vec3 refl = axSkyColor(normalize(r)) * mix(0.7, 1.0, vShore.w);
  // sun glitter: probability that a facet mirrors the sun (Cox and Munk)
  vec3 h = normalize(v + uAxSun);
  if (h.y > 0.05) {
    vec2 e = -h.xz / h.y - s;
    float width = var + 0.0016;
    float hit = exp(-dot(e, e) / (2.0 * width)) / (6.2832 * width);
    float fs = 0.02 + 0.98 * pow(1.0 - clamp(dot(h, v), 0.0, 1.0), 5.0);
    float glint = hit * fs / (4.0 * h.y * h.y * h.y * h.y * max(v.y, 0.06));
    refl += uAxSunCol * min(glint, 26.0) * 0.16 * uWind.w * shade / max(f, 0.05);
  }
  // light scattered back by the water body and the sea bed
  vec3 light = uAxSunCol * 0.31831 * max(uAxSun.y, 0.0) * shade + uAxUp * vShore.w;
  vec3 body = mix(uShallow, uMiddle, 1.0 - exp(-depth * vec3(0.75, 0.42, 0.36)));
  body = mix(body, uDeep, 1.0 - exp(-max(depth - 1.5, 0.0) * 0.16));
  vec3 c = body * light;
  // wave crests glow against the sun
  float through = pow(clamp(dot(-v, normalize(vec3(uAxSun.x, 0.12, uAxSun.z))), 0.0, 1.0), 3.0) * 1.6 + 0.25;
  c += mix(uMiddle, uShallow, 0.55) * uAxSunCol * 0.31831 * shade * through * (lift * 0.55 + smoothstep(0.62, 1.05, a.a * 0.55 + b.a * 0.55) * 0.1);
  float clear_ = exp(-depth * (1.15 + 0.5 / max(v.y, 0.12)) * 0.62);
  float alpha = 1.0 - (1.0 - f) * clear_;
  c = (refl * f + c * (1.0 - f) * (1.0 - clear_)) / max(alpha, 1e-3);
  vec3 white = vec3(0.82) * (uAxSunCol * 0.31831 * (max(uAxSun.y, 0.0) * 0.8 + 0.16) * shade + mix(uAxHorizon, uAxUp, 0.7) * vShore.w);
  foam = clamp(foam, 0.0, 1.0);
  c = mix(c, white, foam * 0.92);
  alpha = max(alpha * smoothstep(0.0, 0.05, vSea.x), foam * smoothstep(-0.03, 0.02, vSea.x));
  // haze ends early, so that the horizon stays a line
  vec3 seen = cameraPosition - v * min(dist, 2600.0 + dist * 0.12);
  gl_FragColor = vec4(axTone(axFog(c, seen)), alpha);
  #include <colorspace_fragment>
}`,
      transparent: true,
      depthWrite: false
    })
  )
}

/**
 * Sea from the shoreline to the horizon: a balanced quadtree with small cells along the coast
 * and huge ones far out, without cracks between the levels.
 * shore(x, z, out, quick) fills out = [distance seaward of the waterline, share of sand 0..1,
 * shelter 0..1 where harbours and lagoons keep the swell out]; only the distance when quick.
 */
export function createOcean(ctx, land, level, { material, shore, finest = 4, reach = 15000, chunk = 420, near = 24 }) {
  const { THREE } = ctx
  const [cx, cz] = land.center
  const K = Math.ceil(Math.log2((reach * 2) / finest))
  const root = finest * 2 ** K
  const [ox, oz] = [cx - root / 2, cz - root / 2]
  const f = {}
  const at = [0, 0, 0]
  const id = (i, j, l) => (l * 16384 + i) * 16384 + j
  const leaves = new Map()
  const add = (i, j, l) => leaves.set(id(i, j, l), [i, j, l])
  const dry = (i, j, l) => {
    const size = finest * 2 ** l
    shore(ox + (i + 0.5) * size, oz + (j + 0.5) * size, at, true)
    return at[0] < -(size * 0.75 + 12)
  }
  const visit = (i, j, l) => {
    const size = finest * 2 ** l
    const [x, z] = [ox + (i + 0.5) * size, oz + (j + 0.5) * size]
    let want = finest
    if (l) {
      shore(x, z, at, true)
      land.probe(x, z, f)
      const r = size * 0.71
      const d = Math.max(0, f.d - r)
      want = Math.max(finest * (1 + d / 110), Math.max(0, Math.abs(at[0]) - r - near) * 0.34)
    }
    if (size > want * 1.01) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) visit(i * 2 + a, j * 2 + b, l - 1)
    else add(i, j, l)
  }
  visit(0, 0, K)
  /** Level of the leaf that covers cell i, j of level l, or -1 where the cell is divided. */
  const covering = (i, j, l) => {
    if (i < 0 || j < 0 || i >= 2 ** (K - l) || j >= 2 ** (K - l)) return l
    for (let q = l; q <= K; q++) if (leaves.has(id(i >> (q - l), j >> (q - l), q))) return q
    return -1
  }
  const SIDES = [[-1, 0], [0, 1], [1, 0], [0, -1]]
  const queue = [...leaves.values()]
  while (queue.length) {
    const cell = queue.pop()
    const [i, j, l] = cell
    if (!leaves.has(id(i, j, l))) continue
    for (const [a, b] of SIDES) {
      const q = covering(i + a, j + b, l)
      if (q <= l + 1) continue
      const [pi, pj] = [(i + a) >> (q - l), (j + b) >> (q - l)]
      leaves.delete(id(pi, pj, q))
      for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        add(pi * 2 + u, pj * 2 + v, q - 1)
        queue.push([pi * 2 + u, pj * 2 + v, q - 1])
      }
      queue.push(cell)
      break
    }
  }
  const chunks = new Map()
  for (const cell of leaves.values()) {
    const [i, j, l] = cell
    if (dry(i, j, l)) continue
    const size = finest * 2 ** l
    let key = 'far'
    if (size * 3 <= chunk) {
      const [x, z] = [ox + (i + 0.5) * size - cx, oz + (j + 0.5) * size - cz]
      const r = Math.hypot(x, z)
      // patches grow with the distance: rings of eight sectors
      if (r > chunk * 2.4) key = Math.floor(Math.log2(r / chunk)) + '/' + Math.floor((Math.atan2(z, x) / Math.PI + 1) * 3.999)
      else key = Math.floor(x / chunk) + ':' + Math.floor(z / chunk)
    }
    if (!chunks.has(key)) chunks.set(key, [])
    chunks.get(key).push(cell)
  }
  const light = [1, 1]
  const meshes = []
  let triangles = 0
  for (const cells of chunks.values()) {
    const ids = new Map()
    const pos = []
    const sea = []
    const dir = []
    const index = []
    // vertices are addressed in half cells of the finest level
    const vertex = (u, v) => {
      const key = u * 65536 + v
      let n = ids.get(key)
      if (n !== undefined) return n
      n = pos.length / 3
      ids.set(key, n)
      const x = ox + (u * finest) / 2
      const z = oz + (v * finest) / 2
      const edge = Math.max(Math.abs(x - cx), Math.abs(z - cz)) > root * 0.499
      // the rim moves out to where the horizon line is less than a pixel away
      pos.push(edge ? cx + (x - cx) * 9 : x, level, edge ? cz + (z - cz) * 9 : z)
      shore(x + 4, z, at, true)
      const x1 = at[0]
      shore(x - 4, z, at, true)
      const x0 = at[0]
      shore(x, z + 4, at, true)
      const z1 = at[0]
      shore(x, z - 4, at, true)
      const gx = x0 - x1
      const gz = at[0] - z1
      const l = Math.max(Math.hypot(gx, gz), 4)
      shore(x, z, at)
      sea.push(at[0] > 260 ? 30 : level - land.height(x, z, f), at[0], at[1], at[2])
      land.light(x, z, light)
      dir.push(gx / l, gz / l, light[0], light[1])
      return n
    }
    for (const [i, j, l] of cells) {
      const s = 2 ** (l + 1) // cell size in half steps
      const [u, v, h] = [i * s, j * s, s / 2]
      const loop = []
      const corners = [[u, v], [u, v + s], [u + s, v + s], [u + s, v]]
      const mids = [[u, v + h], [u + h, v + s], [u + s, v + h], [u + h, v]]
      let split = false
      for (let k = 0; k < 4; k++) {
        loop.push(vertex(...corners[k]))
        const [a, b] = SIDES[k]
        if (l && covering(i + a, j + b, l) < 0) {
          loop.push(vertex(...mids[k]))
          split = true
        }
      }
      if (!split) index.push(loop[0], loop[1], loop[2], loop[0], loop[2], loop[3])
      else {
        const c = vertex(u + h, v + h)
        for (let k = 0; k < loop.length; k++) index.push(c, loop[k], loop[(k + 1) % loop.length])
      }
    }
    const g = ctx.own(new THREE.BufferGeometry())
    g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pos), 3))
    g.setAttribute('aSea', new THREE.BufferAttribute(Float32Array.from(sea), 4))
    g.setAttribute('aShore', new THREE.BufferAttribute(Float32Array.from(dir), 4))
    g.setIndex(index)
    g.computeBoundingSphere()
    triangles += index.length / 3
    const mesh = new THREE.Mesh(g, material)
    mesh.name = 'ocean'
    mesh.matrixAutoUpdate = false
    mesh.renderOrder = 910
    ctx.root.add(mesh)
    meshes.push(mesh)
  }
  return { meshes, triangles }
}

/**
 * Foam around things standing in the sea. list: [{ x, z, r, power }], r = radius at the
 * water level. All rings share one mesh.
 */
export function createSurf(ctx, land, level, list, { width = 3.2, sides = 18 } = {}) {
  if (!list.length) return null
  const { THREE } = ctx
  const pos = []
  const uv = []
  const index = []
  const light = [1, 1]
  list.forEach((o, n) => {
    const base = pos.length / 3
    land.light(o.x, o.z, light)
    const wide = width * (0.6 + 0.5 * (o.power ?? 1))
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * 6.2832
      for (const k of [0, 1]) {
        const r = k ? o.r + wide : o.r * 0.72
        pos.push(o.x + Math.cos(a) * r, level + 0.05, o.z + Math.sin(a) * r)
        uv.push(k ? 1 : (o.r * -0.28) / wide, n * 0.37, light[0], light[1])
      }
      if (i < sides) index.push(base + i * 2, base + i * 2 + 2, base + i * 2 + 1, base + i * 2 + 1, base + i * 2 + 2, base + i * 2 + 3)
    }
  })
  const g = ctx.own(new THREE.BufferGeometry())
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pos), 3))
  g.setAttribute('aRing', new THREE.BufferAttribute(Float32Array.from(uv), 4))
  g.setIndex(index)
  g.computeBoundingSphere()
  const material = ctx.own(
    shaderMaterial(ctx, {
      uniforms: { uLace: { value: laceMap(ctx) } },
      vertex: 'attribute vec4 aRing; varying vec4 vRing;\nvoid main() { vRing = aRing; vec4 w = modelMatrix * vec4(position, 1.0); vAxW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; gl_Position.z -= 0.0004 * gl_Position.w; axFar(); }',
      fragment: /* glsl */ `
varying vec4 vRing;
${WASH}
void main() {
  vec2 p = vAxW.xz;
  float x = max(vRing.x, 0.0);
  float ph = fract(axBeat(p, uAxTime) + vRing.y);
  // every wave throws a collar of foam that spreads and breaks up into lace
  float ring = smoothstep(0.2 + 0.8 * ph, 0.05, x) * mix(0.95, 0.35, ph);
  float foam = axLace(p + vRing.y * 9.0, ring) * smoothstep(1.0, 0.6, x) * mix(0.7, 1.0, ring);
  vec3 white = vec3(0.82) * (uAxSunCol * 0.31831 * (max(uAxSun.y, 0.0) * 0.8 + 0.16) * vRing.z * axCloudShadow(vAxW) + mix(uAxHorizon, uAxUp, 0.7) * vRing.w);
  gl_FragColor = vec4(axTone(axFog(white, vAxW)), foam * 0.9);
  #include <colorspace_fragment>
}`,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  )
  const mesh = new THREE.Mesh(g, material)
  mesh.name = 'surf'
  mesh.matrixAutoUpdate = false
  mesh.renderOrder = 912
  ctx.root.add(mesh)
  return mesh
}
