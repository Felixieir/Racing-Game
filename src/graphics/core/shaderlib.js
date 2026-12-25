// Shared GLSL and the patch that gives every material the same light transport:
// own sun shadows, baked visibility, cloud shadows, headlights, aerial perspective and
// filmic output. The renderer itself stays untouched (NoToneMapping per contract).

import { ROWS } from './lamps.js'
import { ROAD } from './mirror.js'

/** Dither of about one step of the 8 bit output, which is much finer in the darks. */
export const DITHER = 'c += (axIGN(gl_FragCoord.xy) - 0.5) * uAxGrade.w * (0.05 + 1.3 * sqrt(max(l, 0.0)));'

export const COMMON = /* glsl */ `
uniform sampler2D uAxSky;
uniform sampler2D uAxNoise;
uniform vec4 uAxFog;    // density, height falloff, base height, wetness haze
uniform vec4 uAxGrade;  // exposure, contrast, saturation, dither
uniform vec3 uAxTint;
uniform vec3 uAxSun;    // direction towards the sun or moon
uniform vec3 uAxSunCol; // irradiance colour of the sun
uniform vec3 uAxUp;     // ambient radiance from above / horizon / ground
uniform vec3 uAxHorizon;
uniform vec3 uAxGround;
uniform vec4 uAxCloud;  // scale, offset x, offset z, shadow strength
uniform float uAxTime;
uniform vec4 uAxWet;    // wetness, rain amount, puddle level, lamps on

vec3 axSkyColor(vec3 d) {
  float v = 0.5 + 0.5 * sign(d.y) * sqrt(abs(d.y));
  return textureLod(uAxSky, vec2(atan(d.z, d.x) * 0.15915494 + 0.5, v), 0.0).rgb;
}
vec3 axAmbient(vec3 n) {
  float k = n.y * 0.5 + 0.5;
  return mix(mix(uAxGround, uAxHorizon, smoothstep(0.05, 0.85, k)), uAxUp, smoothstep(0.35, 1.0, k));
}
// Exponential height fog, returns transmittance
float axFogT(vec3 w) {
  vec3 d = w - cameraPosition;
  float l = length(d);
  float k = uAxFog.y * d.y;
  float slab = abs(k) > 1e-4 ? (1.0 - exp(-k)) / k : 1.0;
  float od = uAxFog.x * exp(-uAxFog.y * (cameraPosition.y - uAxFog.z)) * slab * l;
  return exp(-od);
}
vec3 axFogColor(vec3 w) {
  vec3 v = normalize(w - cameraPosition);
  v.y = max(v.y, 0.0) * 0.6 + 0.012;
  return axSkyColor(normalize(v));
}
vec3 axFog(vec3 c, vec3 w) {
  float t = axFogT(w);
  return t > 0.997 ? c : mix(axFogColor(w), c, t);
}
float axIGN(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
// Filmic curve (Hill ACES fit) followed by a light grade
vec3 axTone(vec3 c) {
  c *= uAxGrade.x;
  c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c;
  vec3 a = c * (c + 0.0245786) - 0.000090537;
  vec3 b = c * (0.983729 * c + 0.4329510) + 0.238081;
  c = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * (a / b);
  c = clamp(c, 0.0, 1.0) * uAxTint;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uAxGrade.z);
  // contrast around middle grey as a power, a linear one would cut off the shadows
  c = 0.18 * pow(max(c, 0.0) * 5.5556, vec3(uAxGrade.y));
  ${DITHER}
  return clamp(c, 0.0, 1.0);
}
float axCloudShadow(vec3 w) {
  if (uAxCloud.w <= 0.0) return 1.0;
  vec2 p = (w.xz - uAxSun.xz * (w.y / max(uAxSun.y, 0.15))) * uAxCloud.x + uAxCloud.yz;
  float n = textureLod(uAxNoise, p, 0.0).r * 0.7 + textureLod(uAxNoise, p * 3.1, 0.0).g * 0.3;
  return 1.0 - uAxCloud.w * smoothstep(0.47, 0.66, n);
}
`

/** Sun shadow map lookup, needs COMMON. */
export const SHADOW = /* glsl */ `
uniform highp sampler2DShadow uAxShMap;
uniform mat4 uAxShMat;
uniform mat4 uAxShNear;
uniform vec4 uAxShP; // atlas texel in x, normal bias, strength, filter radius in texels
uniform vec4 uAxShA; // atlas width of the wide map, size of the close map in x and y, texel in y
float axShEdge = 0.0; // 1 where the dynamic map covers the point
float axTap(vec2 uv, float z, vec2 r) {
  #if AX_SHADOW > 1
    float s = texture(uAxShMap, vec3(uv, z)) * 4.0;
    s += (texture(uAxShMap, vec3(uv + vec2(r.x, 0.0), z)) + texture(uAxShMap, vec3(uv - vec2(r.x, 0.0), z))
        + texture(uAxShMap, vec3(uv + vec2(0.0, r.y), z)) + texture(uAxShMap, vec3(uv - vec2(0.0, r.y), z))) * 2.0;
    s += texture(uAxShMap, vec3(uv + r, z)) + texture(uAxShMap, vec3(uv - r, z))
       + texture(uAxShMap, vec3(uv + vec2(r.x, -r.y), z)) + texture(uAxShMap, vec3(uv + vec2(-r.x, r.y), z));
    return s / 16.0;
  #else
    vec2 h = r * 0.55;
    return (texture(uAxShMap, vec3(uv + h, z)) + texture(uAxShMap, vec3(uv - h, z))
          + texture(uAxShMap, vec3(uv + vec2(h.x, -h.y), z)) + texture(uAxShMap, vec3(uv + vec2(-h.x, h.y), z))) * 0.25;
  #endif
}
float axShadow(vec3 w, vec3 n) {
  if (uAxShP.z <= 0.0) return 1.0;
  vec2 r = vec2(uAxShP.x, uAxShA.w) * uAxShP.w;
  float s = 1.0;
  float k = 0.0;
  #ifdef AX_SHNEAR
    vec3 q = (uAxShNear * vec4(w + n * uAxShP.y * 0.16, 1.0)).xyz;
    vec2 f = abs(q.xy * 2.0 - 1.0);
    k = 1.0 - smoothstep(0.84, 0.96, max(f.x, f.y));
    if (k > 0.0) s = axTap(q.xy * uAxShA.yz + vec2(uAxShA.x, 0.0), q.z, r * 1.5);
  #endif
  if (k < 1.0) {
    vec3 c = (uAxShMat * vec4(w + n * uAxShP.y, 1.0)).xyz;
    vec2 e = abs(c.xy * 2.0 - 1.0);
    float edge = 1.0 - smoothstep(0.82, 0.98, max(e.x, e.y));
    float t = edge <= 0.0 || c.z >= 1.0 ? 1.0 : mix(1.0, axTap(vec2(c.x * uAxShA.x, c.y), c.z, r), edge);
    s = mix(t, s, k);
    axShEdge = max(edge, k);
  } else axShEdge = 1.0;
  return mix(1.0, s, uAxShP.z);
}
`

/** Car headlights as analytic low beam patterns. */
export const HEADLIGHTS = /* glsl */ `
uniform vec4 uAxHeadP[AX_HEAD]; // position, intensity
uniform vec4 uAxHeadD[AX_HEAD]; // direction, lamp half distance
// Irradiance (before cosine) at w; l receives the direction to the light
float axHead(int i, vec3 w, out vec3 l) {
  vec4 P = uAxHeadP[i];
  l = vec3(0.0, 1.0, 0.0);
  if (P.w <= 0.0) return 0.0;
  vec3 d = w - P.xyz;
  vec3 f = uAxHeadD[i].xyz;
  float z = dot(d, f);
  if (z < 0.15) return 0.0;
  vec3 r = normalize(vec3(-f.z, 0.0, f.x));
  vec3 u = cross(r, f);
  float x = dot(d, r);
  float y = dot(d, u) / z;
  float a = (abs(x) - uAxHeadD[i].w) / z;
  float side = exp(-a * a * 5.5) * 0.75 + exp(-a * a * 40.0) * 0.6;
  float cut = 1.0 - smoothstep(-0.012, 0.03 + 0.05 * step(0.0, x) * smoothstep(0.0, 0.3, x / z), y);
  // hot spot right below the cut: light reaches far without burning out the first metres
  float below = min(y, 0.0);
  float vert = exp(below * 26.0) * 0.9 + exp(below * 7.0) * 0.1;
  l = normalize(P.xyz - w);
  return P.w * (side * vert * cut * smoothstep(0.15, 1.6, z) + 0.007 * smoothstep(1.0, 9.0, z)) * (1.0 + 0.04 * z) / max(z * z, 6.0);
}
`

/**
 * Lighting for environment surfaces (road, terrain, rock, buildings): one physically based
 * sun lobe, hemispheric ambient, cheap sky reflection and headlights. Much lighter than the
 * built in standard material and consistent with it.
 */
export const SURFACE = /* glsl */ `
#ifdef AX_CANOPY
uniform sampler2D uAxCanopy; // baked tree shadows
uniform vec4 uAxCanopyP;     // origin, 1 / extent, strength
#endif
#ifdef AX_STRIP
uniform sampler2D uAxStrip;  // light arriving from lamps and signs, x along the course, y across
uniform vec4 uAxStripP;      // 1 / length, half span, strength, unused
vec3 axStrip(vec2 road) {
  float k = abs(road.y) / uAxStripP.y;
  if (k > 1.6) return vec3(0.0);
  return texture2D(uAxStrip, vec2(road.x * uAxStripP.x, road.y / uAxStripP.y * 0.5 + 0.5)).rgb * uAxStripP.z * (1.0 - smoothstep(0.9, 1.6, k));
}
#endif
// vis: sun and sky visibility, extra: additional irradiance, spec: reflectance at normal
// incidence; below 0.03 the mirror at grazing angles fades out as well (plants, dust)
vec3 axShade(vec3 w, vec3 n, vec3 albedo, float rough, float spec, vec2 vis, vec3 extra) {
  vec3 v = normalize(cameraPosition - w);
  float ndl = dot(n, uAxSun);
  float sun = 0.0;
  if (ndl > 0.0 && vis.x > 0.002) {
    sun = vis.x * axCloudShadow(w);
    float live = 0.0;
    #ifdef AX_SHADOW
      sun *= axShadow(w, n);
      live = axShEdge;
    #endif
    #ifdef AX_CANOPY
      if (live < 1.0) sun *= mix(texture2D(uAxCanopy, (w.xz - uAxCanopyP.xy) * uAxCanopyP.z).r, 1.0, live);
    #endif
  }
  ndl = max(ndl, 0.0);
  vec3 e = uAxSunCol * ndl * sun;
  vec3 c = albedo * (e * 0.31831 + axAmbient(n) * vis.y + extra * 0.31831);
  float nv = clamp(dot(n, v), 0.0, 1.0);
  float a2 = max(rough * rough, 0.0025);
  a2 *= a2;
  float f90 = min(spec * 33.4, 1.0);
  if (sun > 0.0) {
    vec3 h = normalize(v + uAxSun);
    float nh = clamp(dot(n, h), 0.0, 1.0);
    float lh = clamp(dot(uAxSun, h), 0.12, 1.0);
    float d = nh * nh * (a2 - 1.0) + 1.0;
    float f = spec + (f90 - spec) * pow(1.0 - lh, 5.0);
    c += e * min(a2 / (d * d) * 0.0796 * f / (lh * lh * (rough + 0.5)), 24.0);
  }
  float fr = spec + (max(min(1.0 - rough, f90), spec) - spec) * pow(1.0 - nv, 5.0);
  if (fr > 0.012) {
    vec3 r = reflect(-v, n);
    r.y = max(r.y, 0.03);
    c += mix(axSkyColor(r), axAmbient(r), clamp(rough * 1.3 - 0.1, 0.0, 1.0)) * fr * vis.y * (1.0 - 0.6 * rough);
  }
  #ifdef AX_HEAD
    for (int i = 0; i < AX_HEAD; i++) {
      vec3 l;
      float q = axHead(i, w, l);
      if (q > 0.0005) {
        vec3 lit = vec3(1.0, 0.95, 0.86) * q;
        // rough asphalt sends much of the grazing light back, which keeps the road readable
        c += albedo * lit * (max(dot(n, l), 0.0) * 0.31831 + 0.16);
        vec3 h = normalize(v + l);
        float nh = clamp(dot(n, h), 0.0, 1.0);
        float d = nh * nh * (a2 - 1.0) + 1.0;
        c += lit * max(dot(n, l), 0.0) * min(a2 / (d * d) * 0.08 * (spec + (f90 - spec) * pow(1.0 - nv, 5.0)) * 2.0, 6.0);
      }
    }
  #endif
  return c;
}
`

/**
 * Vertex: exposes world position and squeezes everything beyond 3/4 of the far plane into
 * the last depth sliver, so mountains never get clipped by the supplied camera.
 */
export const VERTEX_PARS = /* glsl */ `
varying vec3 vAxW;
uniform float uAxTime;
void axFar() {
  float a = projectionMatrix[2][2];
  float b = projectionMatrix[3][2];
  float w = gl_Position.w;
  float d0 = 0.75 * b / (a + 1.0);
  if (projectionMatrix[2][3] < 0.0 && w > d0) {
    float n0 = -a + b / d0;
    gl_Position.z = w * (n0 + (0.9999995 - n0) * (1.0 - d0 / w));
  }
}
`

const once = (text, find, insert) => {
  if (!text.includes(find)) throw new Error('shader anchor missing: ' + find)
  return text.replace(find, insert)
}

/**
 * Adds the shared lighting model to a built in material.
 * options.key          unique cache key for custom code
 * options.shadow       receives the sun shadow map
 * options.vis          'attribute' (vec2 aVis: sun, sky) or 'uniform' (uAxVis) or none
 * options.head         lit by headlights
 * options.rows         mirrors the road and the lamp rows of the course (needs per car uniforms)
 * options.vertexPars / vertexMain / pars / color / rough / normal / light / output  GLSL hooks
 * options.uniforms     extra uniforms
 */
export function patch(ctx, material, options = {}) {
  const o = options
  const { THREE, u } = ctx
  const shadow = o.shadow && ctx.shadowTaps > 0
  const head = o.head && ctx.headlights > 0
  const road = o.rows && ctx.roadMirror
  const rows = o.rows && ctx.strip
  material.fog = false
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, u, o.uniforms)
    let vs = shader.vertexShader
    let fs = shader.fragmentShader
    vs = once(
      vs,
      '#include <common>',
      `#include <common>
${VERTEX_PARS}
${o.vis === 'attribute' ? 'attribute vec2 aVis;\nvarying vec2 vAxVis;' : ''}
${o.vertexPars || ''}`
    )
    if (o.vertexMain) vs = once(vs, '#include <begin_vertex>', '#include <begin_vertex>\n' + o.vertexMain)
    if (o.vertexNormal) vs = once(vs, '#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + o.vertexNormal)
    vs = once(
      vs,
      '#include <fog_vertex>',
      `{
  vec4 axw = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    axw = instanceMatrix * axw;
  #endif
  vAxW = (modelMatrix * axw).xyz;
}
${o.vis === 'attribute' ? 'vAxVis = aVis;' : ''}
${o.vertexEnd || ''}
axFar();`
    )
    fs = once(
      fs,
      '#include <common>',
      `#include <common>
varying vec3 vAxW;
${o.vis === 'attribute' ? 'varying vec2 vAxVis;' : o.vis === 'uniform' ? 'uniform vec2 uAxVis;' : ''}
${COMMON}
${shadow ? SHADOW : ''}
${head ? HEADLIGHTS : ''}
${road || rows ? ROAD : ''}
${rows ? ROWS : ''}
${o.pars || ''}`
    )
    if (o.start) fs = once(fs, '#include <map_fragment>', o.start + '\n#include <map_fragment>')
    if (o.color) fs = once(fs, '#include <color_fragment>', '#include <color_fragment>\n' + o.color)
    if (o.rough) fs = once(fs, '#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + o.rough)
    if (o.normal) fs = once(fs, '#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + o.normal)
    if (o.coatNormal) fs = once(fs, '#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>\n' + o.coatNormal)
    if (o.emissive) fs = once(fs, '#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + o.emissive)
    const vis = o.vis === 'attribute' ? 'vAxVis' : o.vis === 'uniform' ? 'uAxVis' : 'vec2(1.0)'
    let lights = THREE.ShaderChunk.lights_fragment_begin
    lights = once(
      lights,
      'getDirectionalLightInfo( directionalLight, directLight );',
      'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= axSunVis;'
    )
    fs = once(
      fs,
      '#include <lights_fragment_begin>',
      `vec2 axVis = ${vis};
vec3 axNw = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
float axSunVis = axVis.x * axCloudShadow(vAxW);
float axOpen = axSunVis;
${shadow ? 'if (axSunVis > 0.001) axSunVis *= axShadow(vAxW, axNw);' : ''}
${o.light || ''}
${lights}
${
  head
    ? `for (int i = 0; i < AX_HEAD; i++) {
  vec3 axL;
  float axE = axHead(i, vAxW, axL);
  if (axE > 0.0005) {
    directLight.color = vec3(1.0, 0.95, 0.86) * axE;
    directLight.direction = normalize((viewMatrix * vec4(axL, 0.0)).xyz);
    RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  }
}`
    : ''
}
${o.lamps || ''}`
    )
    fs = once(
      fs,
      '#include <lights_fragment_maps>',
      `#include <lights_fragment_maps>
${
  road
    ? `{
  vec3 axQ = axRowLocal(vAxW);
  vec3 axV = normalize(vAxW - cameraPosition);
  vec2 axP;
  vec4 axM = axRoadMirror(axQ, reflect(axV, inverseTransformDirection(geometryNormal, viewMatrix)), material.roughness, axOpen, axP);
  radiance = mix(radiance, axM.rgb${rows ? ' + axRowLight(vec3(axP.x, 0.0, axP.y)) * uCarRow.w * 0.033' : ''}, axM.a);
  #ifdef USE_CLEARCOAT
    axM = axRoadMirror(axQ, reflect(axV, inverseTransformDirection(geometryClearcoatNormal, viewMatrix)), 0.01, axOpen, axP);
    clearcoatRadiance = mix(clearcoatRadiance, axM.rgb${rows ? ' + axRowLight(vec3(axP.x, 0.0, axP.y)) * uCarRow.w * 0.033' : ''}, axM.a);
  #endif
}`
    : ''
}
irradiance *= axVis.y;
iblIrradiance *= axVis.y;
radiance *= axVis.y;
#ifdef USE_CLEARCOAT
  clearcoatRadiance *= axVis.y;
#endif
${
  rows
    ? `if (uCarRow.w > 0.0) {
  vec3 axQ = axRowLocal(vAxW);
  vec3 axV = normalize(cameraPosition - vAxW);
  vec3 axNn = inverseTransformDirection(geometryNormal, viewMatrix);
  irradiance += axRowLight(axQ) * uCarRow.w * clamp(0.32 + 0.68 * axNn.y, 0.12, 1.0);
  radiance += axRowMirror(axQ, reflect(-axV, axNn), material.roughness);
  #ifdef USE_CLEARCOAT
    clearcoatRadiance += axRowMirror(axQ, reflect(-axV, inverseTransformDirection(geometryClearcoatNormal, viewMatrix)), 0.015);
  #endif
}`
    : ''
}
${o.ambient || ''}`
    )
    if (o.output) fs = once(fs, '#include <opaque_fragment>', o.output + '\n#include <opaque_fragment>')
    fs = once(
      fs,
      '#include <tonemapping_fragment>',
      o.finish ||
        `gl_FragColor.rgb = axTone(axFog(gl_FragColor.rgb, vAxW));`
    )
    const defines = `${shadow ? `#define AX_SHADOW ${ctx.shadowTaps}\n${ctx.shadowNear ? '#define AX_SHNEAR\n' : ''}` : ''}${head ? `#define AX_HEAD ${ctx.headlights}\n` : ''}`
    shader.vertexShader = defines + vs
    shader.fragmentShader = defines + fs
  }
  const key = ['ax', o.key || material.type, shadow ? ctx.shadowTaps : 0, head ? ctx.headlights : 0, o.vis || '', rows ? 'rows' : '', road ? 'road' : ''].join(':')
  material.customProgramCacheKey = () => key
  return material
}

/** Custom ShaderMaterial with the shared uniforms and output stage already in place. */
export function shaderMaterial(ctx, { vertex, fragment, uniforms = {}, defines = {}, shadow = false, head = false, surface = false, ...rest }) {
  const { THREE, u } = ctx
  const useShadow = shadow && ctx.shadowTaps > 0
  const useHead = head && ctx.headlights > 0
  const strip = surface && ctx.strip
  const m = new THREE.ShaderMaterial({
    uniforms: { ...u, ...uniforms },
    defines: { ...defines, ...(useShadow ? { AX_SHADOW: ctx.shadowTaps, ...(ctx.shadowNear ? { AX_SHNEAR: 1 } : {}) } : {}), ...(useHead ? { AX_HEAD: ctx.headlights } : {}), ...(strip ? { AX_STRIP: 1 } : {}), ...(surface && ctx.canopy ? { AX_CANOPY: 1 } : {}) },
    vertexShader: VERTEX_PARS + vertex,
    fragmentShader: `varying vec3 vAxW;\n${COMMON}\n${useShadow ? SHADOW : ''}\n${useHead ? HEADLIGHTS : ''}\n${surface ? SURFACE : ''}\n${fragment}`,
    fog: false,
    toneMapped: false,
    ...rest
  })
  return m
}
