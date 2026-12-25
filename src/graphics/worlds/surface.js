// Ground material: five textured layers blended by height, biplanar rock on slopes, macro
// variation against tiling, distance simplification, wetness and snow.
import { cached, terrainLayer, TERRAIN_LAYER_SIZE as L } from '../core/texgen.js'
import { shaderMaterial } from '../core/shaderlib.js'
import { laceMap, WASH } from './water.js'

/**
 * layers: five [builder, seed, palette] entries: base, second, loose, rock, top (snow).
 * scales: metres per repetition of each layer.
 * leafy: share of plants in the first two layers, they do not mirror the sky and glow against
 * the light (default: 1 for grass and forest floor).
 * shore: { level, reach } makes the top layer a beach: wet sand and the wash of the waves
 * above the water level.
 * extend adds features of one world: { uniforms, defines, attributes, vertex, pars, weights, paint, extra },
 * GLSL for the vertex stage (attributes, vertex), declarations (pars), the layer weights g, the
 * finished albedo alb, normal offset off, rough, ao and leaf (paint) and additional irradiance (extra).
 * share: another surface with the same layers whose textures are used again.
 */
export function createSurface(ctx, options) {
  const { THREE } = ctx
  const o = {
    scales: [3.2, 4.4, 3.6, 12, 7],
    rock: [0.24, 0.46], // steepness where rock begins and dominates
    bump: 1,
    forest: [0.02, 0.034, 0.018], // colour of distant tree cover
    snowline: 1e5,
    tint: [1, 1, 1],
    shore: null,
    ...options
  }
  const leafy = o.leafy ?? o.layers.slice(0, 2).map(l => (l[0] === 'grass' || l[0] === 'forest' ? 1 : 0))
  const key = o.layers.map(l => l.flat().join('.')).join('|')
  const data = cached('surface:' + key, () => {
    const albedo = new Uint8Array(L * L * 4 * 5)
    const detail = new Uint8Array(L * L * 4 * 5)
    const mean = []
    o.layers.forEach(([name, seed, palette], i) => {
      const t = terrainLayer(name, seed, palette)
      albedo.set(t.albedo, i * L * L * 4)
      detail.set(t.detail, i * L * L * 4)
      const sum = [0, 0, 0]
      for (let k = 0; k < t.albedo.length; k += 64) for (let c = 0; c < 3; c++) sum[c] += (t.albedo[k + c] / 255) ** 2.2
      mean.push(sum.map(v => v / (t.albedo.length / 64)))
    })
    return { albedo, detail, mean }
  })
  const aniso = Math.min(8, ctx.quality.tier.aniso)
  const x = o.extend || {}
  const uniforms = {
    uLayA: o.share?.uniforms.uLayA || { value: ctx.texture(data.albedo, L, L, { depth: 5, srgb: true, aniso }) },
    uLayN: o.share?.uniforms.uLayN || { value: ctx.texture(data.detail, L, L, { depth: 5, aniso: Math.min(4, aniso) }) },
    uScaleA: { value: new THREE.Vector4(...o.scales.slice(0, 4).map(v => 1 / v)) },
    uScaleB: { value: new THREE.Vector4(1 / o.scales[4], o.rock[0], o.rock[1], o.bump) },
    uMean: { value: data.mean.map(m => new THREE.Vector3(...m)) },
    uForest: { value: new THREE.Vector4(...o.forest, o.snowline) },
    uTintS: { value: new THREE.Vector3(...o.tint) },
    uLeafy: { value: new THREE.Vector2(...leafy) },
    ...x.uniforms
  }
  if (o.shore) {
    uniforms.uShore = { value: new THREE.Vector2(o.shore.level, o.shore.reach ?? 1) }
    uniforms.uLace = { value: laceMap(ctx) }
  }
  const material = ctx.own(
    shaderMaterial(ctx, {
      surface: true,
      shadow: true,
      head: true,
      uniforms,
      defines: { ...(ctx.quality.tier.shadowTaps > 1 ? { FINE: 1 } : {}), ...(o.shore ? { SHORE: 1 } : {}), ...x.defines },
      vertex: /* glsl */ `
${x.attributes || ''}
attribute vec4 aW;
attribute vec4 aVis;
varying vec4 vWgt;
varying vec4 vVis;
varying vec3 vN;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vAxW = w.xyz;
  vWgt = aW;
  vVis = aVis;
  vN = normal;
  ${x.vertex || ''}
  gl_Position = projectionMatrix * viewMatrix * w;
  axFar();
}`,
      fragment: /* glsl */ `
varying vec4 vWgt;
varying vec4 vVis;
varying vec3 vN;
uniform sampler2DArray uLayA, uLayN;
uniform vec4 uScaleA, uScaleB, uForest;
uniform vec3 uMean[5];
uniform vec3 uTintS;
uniform vec2 uLeafy;
#ifdef SHORE
${WASH}
uniform vec2 uShore;
#endif
vec4 gAlb; vec4 gNrm;
float gTurn = 0.0;
${x.pars || ''}
void layer(float i, vec2 uv, vec2 dx, vec2 dy) {
  gAlb = textureGrad(uLayA, vec3(uv, i), dx, dy);
  gNrm = textureGrad(uLayN, vec3(uv, i), dx, dy);
  #ifdef FINE
    // patches with a turned and rescaled copy break up the repetition
    if (gTurn > 0.01) {
      const mat2 T = mat2(0.52, 0.61, -0.61, 0.52);
      vec4 n = textureGrad(uLayN, vec3(T * uv + 0.37, i), T * dx, T * dy);
      n.rg = (n.rg - 0.5) * T * 1.25 + 0.5;
      gAlb = mix(gAlb, textureGrad(uLayA, vec3(T * uv + 0.37, i), T * dx, T * dy), gTurn);
      gNrm = mix(gNrm, n, gTurn);
    }
  #endif
}
void main() {
  vec3 N = normalize(vN);
  vec3 w = vAxW;
  float dist = length(w - cameraPosition);
  vec4 macro = texture2D(uAxNoise, w.xz * 0.0023);
  vec4 meso = texture2D(uAxNoise, w.xz * 0.017 + 0.3);
  float steep = 1.0 - N.y + (meso.r - 0.5) * 0.16 + (macro.g - 0.5) * 0.1;
  float rock = smoothstep(uScaleB.y, uScaleB.z, steep);
  vec4 g = vWgt;
  float least = 0.2;
  ${x.weights || ''}
  // organic layer borders
  g.x = smoothstep(0.18, 0.82, g.x + (meso.g - 0.5) * 0.55);
  g.y = smoothstep(0.12, 0.7, g.y + (meso.b - 0.5) * 0.5);
  float snow = smoothstep(0.25, 0.62, g.w + (meso.r - 0.5) * 0.5) * smoothstep(0.62, 0.34, steep);
  rock = max(rock, smoothstep(0.3, 0.75, g.z + (meso.g - 0.5) * 0.4));
  float far = smoothstep(26.0, 90.0, dist);
  float very = smoothstep(140.0, 420.0, dist);
  vec3 alb = vec3(0.0);
  vec3 off = vec3(0.0);
  float rough = 0.0, ao = 0.0, sum = 0.0;
  vec2 dx = dFdx(w.xz), dy = dFdy(w.xz);
  gTurn = smoothstep(0.44, 0.56, texture2D(uAxNoise, w.xz * 0.031 + 0.57).r);
  if (very < 1.0) {
    vec4 k = vec4((1.0 - g.x) * (1.0 - g.y), g.x * (1.0 - g.y), g.y, 0.0) * (1.0 - rock) * (1.0 - snow);
    // larger second scale hides the repetition once details blur
    float z = mix(1.0, 0.27, step(0.5, far));
    float soft = 1.0 - 0.65 * far;
    #define LAYER(I, W, S) if (W > 0.02) { \\
      layer(I, w.xz * S * z, dx * S * z, dy * S * z); \\
      float q = W * (0.25 + gAlb.a); q *= q; \\
      alb += gAlb.rgb * q; off += vec3(gNrm.r - 0.5, 0.0, gNrm.g - 0.5) * q * soft; rough += gNrm.b * q; ao += mix(gNrm.a, 0.9, 0.9 - 0.9 * soft) * q; sum += q; }
    LAYER(0.0, k.x, uScaleA.x)
    LAYER(1.0, k.y, uScaleA.y)
    LAYER(2.0, k.z, uScaleA.z)
    if (snow > 0.02) { LAYER(4.0, snow, uScaleB.x) }
    float r = rock * (1.0 - snow);
    if (r > 0.02) {
      // two dominant projections
      vec3 b = pow(abs(N), vec3(3.0));
      b /= b.x + b.y + b.z;
      float s = uScaleA.w * mix(1.0, 0.36, step(0.5, far));
      vec3 ra = vec3(0.0), ro = vec3(0.0); float rr = 0.0, rh = 0.0, rq = 0.0;
      if (b.x > 0.12) { layer(3.0, w.zy * s, dFdx(w.zy) * s, dFdy(w.zy) * s); ra += gAlb.rgb * b.x; ro += vec3(0.0, gNrm.g - 0.5, gNrm.r - 0.5) * b.x; rr += gNrm.b * b.x; rh += gNrm.a * b.x; rq += b.x; }
      if (b.z > 0.12) { layer(3.0, w.xy * s, dFdx(w.xy) * s, dFdy(w.xy) * s); ra += gAlb.rgb * b.z; ro += vec3(gNrm.r - 0.5, gNrm.g - 0.5, 0.0) * b.z; rr += gNrm.b * b.z; rh += gNrm.a * b.z; rq += b.z; }
      if (b.y > 0.12) { layer(3.0, w.xz * s, dx * s, dy * s); ra += gAlb.rgb * b.y; ro += vec3(gNrm.r - 0.5, 0.0, gNrm.g - 0.5) * b.y; rr += gNrm.b * b.y; rh += gNrm.a * b.y; rq += b.y; }
      float q = r * r * 1.3;
      alb += ra / rq * q; off += ro / rq * q * 1.5; rough += rr / rq * q; ao += rh / rq * q; sum += q;
    }
    sum = max(sum, 1e-4);
    alb /= sum; off /= sum; rough /= sum; ao /= sum;
  }
  if (very > 0.0) {
    // gullies and ribs run down the slope, two scales
    float ax = smoothstep(0.35, 0.65, abs(N.x) / (abs(N.x) + abs(N.z) + 1e-4));
    vec4 r1 = mix(texture2D(uAxNoise, w.xy * vec2(0.0105, 0.0026)), texture2D(uAxNoise, w.zy * vec2(0.0105, 0.0026) + 0.17), ax);
    vec4 r2 = mix(texture2D(uAxNoise, w.xy * vec2(0.034, 0.0095) + 0.37), texture2D(uAxNoise, w.zy * vec2(0.034, 0.0095) + 0.71), ax);
    vec4 b1 = texture2D(uAxNoise, w.xz * 0.0072 + 0.61);
    float ribs = (r1.r - 0.5) * 1.1 + (r2.r - 0.5) * 0.7;
    float slope = smoothstep(0.08, 0.4, steep);
    vec3 m = mix(mix(uMean[0], uMean[1], g.x), uMean[2], g.y);
    m = mix(m, uMean[3] * (0.62 + r2.g * 0.5 + b1.g * 0.4), rock);
    float s2 = clamp(snow - smoothstep(0.02, 0.3, ribs) * slope * 0.9, 0.0, 1.0);
    m = mix(m, uMean[4], s2);
    vec3 side = normalize(vec3(-N.z, 0.0, N.x) + 1e-4);
    vec3 bend = side * ((r1.g - 0.5) * 0.9 + (r2.g - 0.5) * 0.7) * slope + vec3(b1.g - 0.5, 0.0, b1.b - 0.5) * 0.35;
    alb = mix(alb, m, very);
    off = mix(off, bend, very); rough = mix(rough, 0.92, very); ao = mix(ao, clamp(0.86 + ribs * 0.55, 0.35, 1.0), very);
  }
  // colour drift over tens and hundreds of metres
  alb *= (0.74 + macro.r * 0.52) * (0.86 + meso.r * 0.28) * (0.87 + 0.26 * texture2D(uAxNoise, w.zx * 0.083 + 0.19).r) * uTintS;
  // distant woodland: dark, bumpy canopy in place of single trees
  float wood = vVis.z * smoothstep(110.0, 260.0, dist) * (1.0 - rock * 0.75);
  if (wood > 0.01) {
    vec4 c = texture2D(uAxNoise, w.xz * 0.041);
    float d = smoothstep(0.32, 0.62, wood + (c.g - 0.5) * 0.7 + (meso.r - 0.5) * 0.4);
    alb = mix(alb, uForest.rgb * (0.55 + c.r * 1.1), d);
    off += (vec3(texture2D(uAxNoise, w.xz * 0.041 + vec2(0.006, 0.0)).r - c.r, 0.0, texture2D(uAxNoise, w.xz * 0.041 + vec2(0.0, 0.006)).r - c.r)) * -5.0 * d;
    ao *= 1.0 - 0.25 * d;
  }
  vec3 n = normalize(N + off * 2.0 * uScaleB.w * (1.0 - 0.45 * very));
  float leaf = mix(uLeafy.x, uLeafy.y, g.x) * (1.0 - g.y) * (1.0 - rock) * (1.0 - snow);
  ${x.paint || ''}
  // blades let the light through when seen against the sun
  float glow = leaf * pow(clamp(dot(w - cameraPosition, uAxSun) / dist, 0.0, 1.0), 3.0);
  alb *= 1.0 + glow * vec3(1.15, 1.05, 0.5);
  float wet = uAxWet.x * (1.0 - snow);
  alb *= 1.0 - wet * 0.45;
  rough = mix(rough, rough * 0.62, wet);
  #ifdef SHORE
    alb *= 1.0 - uAxWet.x * snow * 0.42;
    float above = w.y - uShore.x;
    rough = max(rough, 0.86 * snow);
    if (above < 1.6 * uShore.y) {
      // sand keeps the water of the last waves, the wash itself runs across it as a thin film
      vec3 q = axWash(w.xz, above / uShore.y, uAxTime);
      q *= mix(0.4, 1.0, snow);
      alb = mix(alb * (1.0 - 0.5 * q.x), vec3(0.72), q.z);
      rough = mix(mix(rough, 0.3, q.x * snow), mix(0.12, 0.8, q.z), max(q.y, q.z));
      n = normalize(mix(n, N, q.x * 0.75));
    }
  #endif
  vec3 c = axShade(w, n, alb, clamp(rough, least, 1.0), mix(0.03, 0.05, wet) * (1.0 - leaf * (0.9 - 0.5 * wet)), vec2(vVis.x, vVis.y * ao), ${x.extra || 'vec3(0.0)'});
  gl_FragColor = vec4(axTone(axFog(c, w)), 1.0);
  #include <colorspace_fragment>
}`
    })
  )
  return { material, uniforms, mean: data.mean, options: o }
}
