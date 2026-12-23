// Shared GLSL and the patch that gives every material the same light transport:
// own sun shadows, baked visibility, cloud shadows, headlights, aerial perspective and
// filmic output. The renderer itself stays untouched (NoToneMapping per contract).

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
  return mix(mix(uAxGround, uAxHorizon, smoothstep(0.0, 0.6, k)), uAxUp, smoothstep(0.35, 1.0, k));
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
  c = mix(vec3(0.18), c, uAxGrade.y);
  c += (axIGN(gl_FragCoord.xy) - 0.5) * uAxGrade.w * (0.4 + sqrt(max(l, 0.0)));
  return clamp(c, 0.0, 1.0);
}
float axCloudShadow(vec3 w) {
  if (uAxCloud.w <= 0.0) return 1.0;
  vec2 p = (w.xz - uAxSun.xz * (w.y / max(uAxSun.y, 0.15))) * uAxCloud.x + uAxCloud.yz;
  float n = texture2D(uAxNoise, p).r * 0.7 + texture2D(uAxNoise, p * 3.1).g * 0.3;
  return 1.0 - uAxCloud.w * smoothstep(0.47, 0.66, n);
}
`

/** Sun shadow map lookup, needs COMMON. */
export const SHADOW = /* glsl */ `
uniform highp sampler2DShadow uAxShMap;
uniform mat4 uAxShMat;
uniform vec4 uAxShP; // texel, normal bias, strength, filter radius in texels
float axShadow(vec3 w, vec3 n) {
  if (uAxShP.z <= 0.0) return 1.0;
  vec3 c = (uAxShMat * vec4(w + n * uAxShP.y, 1.0)).xyz;
  vec2 e = abs(c.xy * 2.0 - 1.0);
  float edge = 1.0 - smoothstep(0.82, 0.98, max(e.x, e.y));
  if (edge <= 0.0 || c.z >= 1.0) return 1.0;
  float r = uAxShP.x * uAxShP.w;
  float s = 0.0;
  #if AX_SHADOW > 1
    s += texture(uAxShMap, vec3(c.xy, c.z)) * 4.0;
    s += (texture(uAxShMap, vec3(c.xy + vec2(r, 0.0), c.z)) + texture(uAxShMap, vec3(c.xy - vec2(r, 0.0), c.z))
        + texture(uAxShMap, vec3(c.xy + vec2(0.0, r), c.z)) + texture(uAxShMap, vec3(c.xy - vec2(0.0, r), c.z))) * 2.0;
    s += texture(uAxShMap, vec3(c.xy + vec2(r, r), c.z)) + texture(uAxShMap, vec3(c.xy - vec2(r, r), c.z))
       + texture(uAxShMap, vec3(c.xy + vec2(r, -r), c.z)) + texture(uAxShMap, vec3(c.xy + vec2(-r, r), c.z));
    s /= 16.0;
  #else
    float h = r * 0.55;
    s += texture(uAxShMap, vec3(c.xy + vec2(h, h), c.z)) + texture(uAxShMap, vec3(c.xy - vec2(h, h), c.z))
       + texture(uAxShMap, vec3(c.xy + vec2(h, -h), c.z)) + texture(uAxShMap, vec3(c.xy + vec2(-h, h), c.z));
    s *= 0.25;
  #endif
  return mix(1.0, s, edge * uAxShP.z);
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
  float vert = exp(min(y, 0.0) * 9.0);
  l = normalize(P.xyz - w);
  return P.w * (side * vert * cut + 0.012) / max(z * z, 6.0);
}
`

/**
 * Vertex: exposes world position and squeezes everything beyond 3/4 of the far plane into
 * the last depth sliver, so mountains never get clipped by the supplied camera.
 */
export const VERTEX_PARS = /* glsl */ `
varying vec3 vAxW;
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
 * options.vertexPars / vertexMain / pars / color / rough / normal / light / output  GLSL hooks
 * options.uniforms     extra uniforms
 */
export function patch(ctx, material, options = {}) {
  const o = options
  const { THREE, u } = ctx
  const shadow = o.shadow && ctx.shadowTaps > 0
  const head = o.head && ctx.headlights > 0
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
irradiance *= axVis.y;
iblIrradiance *= axVis.y;
radiance *= axVis.y;
#ifdef USE_CLEARCOAT
  clearcoatRadiance *= axVis.y;
#endif
${o.ambient || ''}`
    )
    if (o.output) fs = once(fs, '#include <opaque_fragment>', o.output + '\n#include <opaque_fragment>')
    fs = once(
      fs,
      '#include <tonemapping_fragment>',
      o.finish ||
        `gl_FragColor.rgb = axTone(axFog(gl_FragColor.rgb, vAxW));`
    )
    const defines = `${shadow ? `#define AX_SHADOW ${ctx.shadowTaps}\n` : ''}${head ? `#define AX_HEAD ${ctx.headlights}\n` : ''}`
    shader.vertexShader = defines + vs
    shader.fragmentShader = defines + fs
  }
  const key = ['ax', o.key || material.type, shadow ? ctx.shadowTaps : 0, head ? ctx.headlights : 0, o.vis || ''].join(':')
  material.customProgramCacheKey = () => key
  return material
}

/** Custom ShaderMaterial with the shared uniforms and output stage already in place. */
export function shaderMaterial(ctx, { vertex, fragment, uniforms = {}, defines = {}, shadow = false, head = false, ...rest }) {
  const { THREE, u } = ctx
  const useShadow = shadow && ctx.shadowTaps > 0
  const useHead = head && ctx.headlights > 0
  const m = new THREE.ShaderMaterial({
    uniforms: { ...u, ...uniforms },
    defines: { ...defines, ...(useShadow ? { AX_SHADOW: ctx.shadowTaps } : {}), ...(useHead ? { AX_HEAD: ctx.headlights } : {}) },
    vertexShader: VERTEX_PARS + vertex,
    fragmentShader: `varying vec3 vAxW;\n${COMMON}\n${useShadow ? SHADOW : ''}\n${useHead ? HEADLIGHTS : ''}\n${fragment}`,
    fog: false,
    toneMapped: false,
    ...rest
  })
  return m
}
