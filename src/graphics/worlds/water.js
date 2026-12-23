// Water surfaces: calm lakes and the ocean share one shader (depth tinted absorption,
// reflections from the surroundings panorama, sun glitter, shore foam), plus waterfalls.
import { waterTexture } from '../core/texgen.js'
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
