// Vehicle surface shaders: metallic clear coat paint, a data driven trim material that
// covers rubber, metal, carbon, lamps and interior in one draw call, and glass.
import { patch } from '../core/shaderlib.js'

/** Live light channels addressed by the aMat.z attribute. */
export const CH = { none: 0, drl: 1, head: 2, tail: 3, brake: 4, reverse: 5, left: 6, right: 7, dash: 8, flame: 9, fog: 10, glow: 11 }
/** Procedural patterns addressed by the aMat.w attribute. */
export const PAT = { none: 0, carbon: 1, mesh: 2, tyre: 3, disc: 4, brushed: 5, honey: 6, plate: 7, lens: 8, fabric: 9, gauge: 10, reflector: 11, tread: 12 }
export const CHANNELS = 12

const VPARS = /* glsl */ `
attribute vec4 aColor;
attribute vec4 aMat;
varying vec4 vPart;
varying vec2 vSurf;
varying vec2 vPuv;
varying vec3 vObj;
flat varying ivec2 vKind;
`
const VMAIN = /* glsl */ `
vPart = vec4(aColor.rgb * aColor.rgb, aColor.a);
vSurf = aMat.xy / 255.0;
vKind = ivec2(aMat.zw + 0.5);
vPuv = uv;
vObj = position;
#ifdef USE_INSTANCING
  vObj = (instanceMatrix * vec4(position, 1.0)).xyz;
#endif
`
const BONES = /* glsl */ `
attribute vec4 aBone;
uniform mat4 uBones[11];
`
const FPARS = /* glsl */ `
varying vec4 vPart;
varying vec2 vSurf;
varying vec2 vPuv;
varying vec3 vObj;
flat varying ivec2 vKind;
uniform float uChan[${CHANNELS}];
uniform vec4 uCarA; // dirt, damage, wheel blur, rpm 0..1
uniform vec4 uCarB; // speed, time, plate id, seed
float axSeg(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, r = b - a; return length(q - r * clamp(dot(q, r) / dot(r, r), 0.0, 1.0)); }
`
const DIRT = /* glsl */ `
float axDirt(vec3 p, vec3 n) {
  if (uCarA.x <= 0.0) return 0.0;
  float g = texture2D(uAxNoise, p.zy * 0.9 + p.x * 0.31).r * 0.6 + texture2D(uAxNoise, p.zy * 4.3 + p.x).g * 0.4;
  float low = 1.0 - smoothstep(0.08, 0.95, p.y);
  float arch = exp(-pow(min(abs(p.z - 1.32), abs(p.z + 1.32)) * 2.2, 2.0)) * 0.35;
  return clamp(uCarA.x * smoothstep(0.28, 0.72, g * 0.6 + low * 0.75 + arch) * 1.15, 0.0, 0.92);
}
`

/** Per car uniforms; one object is shared by all materials of the same car. */
export function carUniforms(THREE) {
  return {
    uChan: { value: new Float32Array(CHANNELS) },
    uCarA: { value: new THREE.Vector4(0, 0, 0, 0) },
    uCarB: { value: new THREE.Vector4(0, 0, 0, 0) },
    uAxVis: { value: new THREE.Vector2(1, 1) },
    uPaint: { value: new THREE.Vector4(0.9, 0.35, 0, 0) }, // flake, pearl shift, stripe, unused
    uBody: { value: new THREE.Color(1, 0, 0) },
    uBones: { value: Array.from({ length: 11 }, () => new THREE.Matrix4()) }
  }
}

export function paintMaterial(ctx, uniforms, lite = false) {
  const { THREE } = ctx
  const m = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0.55,
    roughness: 0.42,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    envMapIntensity: 1
  })
  patch(ctx, m, {
    key: lite ? 'paint-lite' : 'paint',
    vis: 'uniform',
    shadow: true,
    head: !lite,
    uniforms,
    vertexPars: VPARS,
    vertexMain: VMAIN,
    pars: FPARS + DIRT + 'uniform vec4 uPaint;',
    color: /* glsl */ `
vec3 axVd = normalize(vViewPosition);
float axNv = clamp(dot(normalize(vNormal), axVd), 0.0, 1.0);
// pigment darkens and shifts slightly towards grazing angles like a metallic base coat
diffuseColor.rgb = mix(diffuseColor.rgb * (0.78 + 0.22 * axNv), diffuseColor.rgb * diffuseColor.rgb * 0.9 + diffuseColor.rgb * 0.25, (1.0 - axNv) * uPaint.y);
float axD = axDirt(vObj, vNormal);
float axScr = 0.0;
if (uCarA.y > 0.01) {
  float s = texture2D(uAxNoise, vObj.zy * vec2(0.6, 7.0)).r * 0.55 + texture2D(uAxNoise, vObj.zx * vec2(2.1, 9.0)).g * 0.45;
  axScr = smoothstep(0.80 - uCarA.y * 0.28, 0.86 - uCarA.y * 0.22, s + 0.12 * smoothstep(1.3, 2.2, abs(vObj.z)));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.16, 0.165), axScr);
}
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.115, 0.092, 0.066), axD);`,
    rough: /* glsl */ `
roughnessFactor = mix(roughnessFactor, 0.95, max(axD, axScr * 0.7));
metalnessFactor = mix(metalnessFactor, 0.0, axD);`,
    normal: lite
      ? ''
      : /* glsl */ `
{ // metallic flakes tilt the base coat only
  float fd = length(vViewPosition);
  float fk = uPaint.x * (1.0 - smoothstep(3.0, 14.0, fd));
  if (fk > 0.0) {
    vec2 fp = (abs(vNormal.y) > 0.6 ? vObj.xz : vObj.zy) * 210.0;
    vec4 r = texture2D(uAxNoise, fp * 0.0039);
    vec2 cell = texture2D(uAxNoise, floor(fp) * 0.00391).ga - 0.5;
    normal = normalize(normal + vec3(cell, 0.0) * 0.16 * fk + vec3(r.rb - 0.5, 0.0) * 0.03 * fk);
  }
}`,
    output: 'outgoingLight *= 1.0;',
    light: '',
    ambient: /* glsl */ `
#ifdef USE_CLEARCOAT
  { // dirt and scratches break the mirror finish
    float k = 1.0 - max(axD * 0.95, axScr * 0.85);
    material.clearcoat *= k;
  }
#endif`
  })
  return ctx.own(m)
}

const PATTERNS = /* glsl */ `
float axPat = 1.0;
int axK = vKind.y;
vec3 axEm = vec3(0.0);
if (axK == ${PAT.carbon}) {
  vec2 q = vPuv * 160.0;
  vec2 c = floor(q);
  float tw = mod(c.x + c.y, 4.0) < 2.0 ? 1.0 : 0.0;
  vec2 f = fract(q) - 0.5;
  float shade = tw > 0.5 ? 1.0 - abs(f.x) * 0.9 : 0.55 + (0.5 - abs(f.y)) * 0.5;
  float far = clamp(max(fwidth(q.x), fwidth(q.y)) * 1.3, 0.0, 1.0);
  diffuseColor.rgb *= mix(0.55 + shade * 0.75, 1.0, far);
} else if (axK == ${PAT.mesh} || axK == ${PAT.honey}) {
  vec2 q = vPuv * (axK == ${PAT.mesh} ? vec2(70.0, 70.0) : vec2(34.0, 34.0));
  float d;
  if (axK == ${PAT.mesh}) { vec2 f = abs(fract(vec2(q.x + q.y, q.x - q.y)) - 0.5); d = 0.5 - max(f.x, f.y); d = 1.0 - smoothstep(0.08, 0.2, d); }
  else {
    vec2 r = vec2(1.0, 1.732); vec2 h = r * 0.5;
    vec2 a = mod(q, r) - h, b = mod(q - h, r) - h;
    vec2 g = dot(a, a) < dot(b, b) ? a : b; g = abs(g);
    d = 0.5 - max(dot(g, normalize(r)), g.x);
    d = 1.0 - smoothstep(0.05, 0.13, d);
  }
  float far = clamp(max(fwidth(q.x), fwidth(q.y)) * 1.2, 0.0, 1.0);
  axPat = mix(d, 0.45, far);
  diffuseColor.rgb *= mix(0.05, 1.0, axPat);
} else if (axK == ${PAT.tyre}) {
  float r = vPuv.y;
  float rib = smoothstep(0.45, 0.5, abs(fract(vPuv.x * 90.0) - 0.5)) * step(0.80, r);
  diffuseColor.rgb *= 1.0 - rib * 0.4;
  float ring = smoothstep(0.012, 0.0, abs(r - 0.3)) + smoothstep(0.012, 0.0, abs(r - 0.76));
  float letters = 0.0;
  float t = fract(vPuv.x * 2.0) * 9.0;
  if (t < 4.0 && r > 0.44 && r < 0.62) {
    vec2 g = vec2(fract(t), (r - 0.44) / 0.18);
    int li = int(floor(t));
    float w = 0.09;
    float s = 9.0;
    if (li == 0) s = min(min(axSeg(g, vec2(0.12, 0.0), vec2(0.45, 1.0)), axSeg(g, vec2(0.45, 1.0), vec2(0.78, 0.0))), axSeg(g, vec2(0.25, 0.35), vec2(0.65, 0.35)));
    if (li == 1) s = min(min(axSeg(g, vec2(0.15, 0.0), vec2(0.15, 1.0)), axSeg(g, vec2(0.15, 1.0), vec2(0.7, 0.95))), min(axSeg(g, vec2(0.7, 0.95), vec2(0.7, 0.5)), axSeg(g, vec2(0.7, 0.5), vec2(0.15, 0.5))));
    if (li == 2) s = min(min(axSeg(g, vec2(0.15, 0.0), vec2(0.15, 1.0)), axSeg(g, vec2(0.15, 1.0), vec2(0.72, 1.0))), min(axSeg(g, vec2(0.15, 0.5), vec2(0.6, 0.5)), axSeg(g, vec2(0.15, 0.0), vec2(0.72, 0.0))));
    if (li == 3) s = min(axSeg(g, vec2(0.12, 0.0), vec2(0.75, 1.0)), axSeg(g, vec2(0.12, 1.0), vec2(0.75, 0.0)));
    letters = 1.0 - smoothstep(w, w + 0.06, s);
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42), letters * 0.75);
  diffuseColor.rgb += ring * 0.02;
} else if (axK == ${PAT.tread}) {
  vec2 q = vec2(vPuv.x * 74.0, vPuv.y * 5.0);
  float sipe = smoothstep(0.40, 0.46, abs(fract(q.x + abs(vPuv.y - 0.5) * 5.0) - 0.5));
  float edge = smoothstep(0.22, 0.32, abs(vPuv.y - 0.5));
  axPat = 1.0 - sipe * mix(0.35, 0.8, edge) * (1.0 - uCarA.z);
  diffuseColor.rgb *= axPat;
} else if (axK == ${PAT.disc}) {
  float r = vPuv.y;
  float a = vPuv.x * 60.0;
  float row = floor(r * 5.0);
  vec2 h = vec2(fract(a + row * 0.37) - 0.5, (fract(r * 5.0) - 0.5) * 1.0);
  float hole = 1.0 - smoothstep(0.16, 0.22, length(h * vec2(1.0, 0.75)));
  hole *= 1.0 - uCarA.z;
  float groove = texture2D(uAxNoise, vec2(r * 2.3, 0.37)).a;
  diffuseColor.rgb *= (1.0 - hole * 0.85) * (0.85 + groove * 0.3);
} else if (axK == ${PAT.brushed}) {
  diffuseColor.rgb *= 0.86 + 0.28 * texture2D(uAxNoise, vPuv * vec2(0.4, 9.0)).a;
} else if (axK == ${PAT.lens}) {
  vec2 f = abs(fract(vPuv * vec2(26.0, 14.0)) - 0.5);
  axPat = 0.72 + 0.5 * smoothstep(0.5, 0.1, max(f.x, f.y));
} else if (axK == ${PAT.fabric}) {
  diffuseColor.rgb *= 0.8 + 0.4 * texture2D(uAxNoise, vPuv * 11.0).a;
} else if (axK == ${PAT.reflector}) {
  vec2 f = fract(vPuv * vec2(9.0, 5.0)) - 0.5;
  diffuseColor.rgb *= 0.6 + 0.8 * smoothstep(0.5, 0.0, length(f));
} else if (axK == ${PAT.gauge}) {
  // two dials with live needles
  vec2 g = vec2(vPuv.x * 2.0, vPuv.y);
  float side = floor(g.x);
  vec2 p = vec2(fract(g.x), g.y) * 2.0 - 1.0;
  float rr = length(p);
  float an = atan(p.x, -p.y) / 6.2831853 + 0.5;
  float tick = step(0.8, rr) * step(rr, 0.94) * step(0.72, abs(fract(an * 20.0) - 0.5) * 2.0) * step(0.1, an) * step(an, 0.9);
  float val = side < 0.5 ? uCarA.w : clamp(uCarB.x / 95.0, 0.0, 1.0);
  float na = (0.12 + val * 0.76 - 0.5) * 6.2831853;
  vec2 nd = vec2(sin(na), cos(na));
  nd = vec2(-nd.x, -nd.y) * -1.0;
  float needle = step(rr, 0.86) * step(0.0, dot(p, nd)) * (1.0 - smoothstep(0.02, 0.05, abs(p.x * nd.y - p.y * nd.x)));
  float red = side < 0.5 ? step(0.76, an) : 0.0;
  axEm += (vec3(0.75, 0.85, 1.0) * tick * mix(1.0, 0.25, red) + vec3(1.0, 0.1, 0.05) * tick * red + vec3(1.0, 0.16, 0.05) * needle) * 1.6;
  axEm += vec3(0.01, 0.014, 0.02) * step(rr, 0.97);
}
`

export function trimMaterial(ctx, uniforms, { lite = false } = {}) {
  const { THREE } = ctx
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 1, side: THREE.FrontSide })
  patch(ctx, m, {
    key: lite ? 'trim-lite' : 'trim',
    vis: 'uniform',
    shadow: true,
    head: !lite,
    uniforms,
    vertexPars: VPARS + BONES,
    vertexNormal: 'mat4 axBoneM = uBones[int(aBone.x + 0.5)];\nobjectNormal = mat3(axBoneM) * objectNormal;',
    vertexMain: VMAIN + 'transformed = (axBoneM * vec4(transformed, 1.0)).xyz;\nif (aBone.x > 0.5) vObj = transformed;',
    pars: FPARS + DIRT + 'uniform vec3 uBody;',
    color: /* glsl */ `
vec3 axBase = mix(uBody, vPart.rgb, step(0.5, vPart.a));
diffuseColor.rgb = axBase;
${lite ? 'float axPat = 1.0; vec3 axEm = vec3(0.0);' : PATTERNS}
float axD = axDirt(vObj, vNormal) * 0.8;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.115, 0.092, 0.066), axD);`,
    rough: /* glsl */ `
roughnessFactor = mix(max(vSurf.x, 0.03), 0.95, axD);
metalnessFactor = vSurf.y * (1.0 - axD);`,
    emissive: /* glsl */ `
if (vKind.x > 0) totalEmissiveRadiance += axBase * uChan[vKind.x] * axPat;
totalEmissiveRadiance += axEm * uChan[${CH.dash}];`
  })
  return ctx.own(m)
}

/** Tinted glazing and lamp covers: reflections stay at full strength over transparency. */
export function glassMaterial(ctx, uniforms) {
  const { THREE } = ctx
  const m = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.02,
    metalness: 0,
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
    envMapIntensity: 1
  })
  patch(ctx, m, {
    key: 'glass',
    vis: 'uniform',
    shadow: true,
    uniforms,
    vertexPars: VPARS,
    vertexMain: VMAIN,
    pars: FPARS + DIRT,
    color: /* glsl */ `
diffuseColor = vec4(vPart.rgb, vPart.a);
float axD = axDirt(vObj, vNormal) * 0.35;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.085, 0.065), axD);
diffuseColor.a = mix(diffuseColor.a, 1.0, axD);`,
    rough: 'roughnessFactor = mix(max(vSurf.x, 0.02), 0.8, axD); metalnessFactor = 0.0;',
    emissive: 'if (vKind.x > 0) totalEmissiveRadiance += vPart.rgb * uChan[vKind.x];',
    output: /* glsl */ `
float axF = 0.04 + 0.96 * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 5.0);
vec3 axSpec = totalSpecular * 1.15;
float axA = clamp(diffuseColor.a + axF * 0.85, 0.0, 1.0);
outgoingLight = totalDiffuse * diffuseColor.a + totalEmissiveRadiance + axSpec;
diffuseColor.a = axA;`,
    finish: /* glsl */ `
{ // tone map as if composited over mid grey, then restore premultiplied form
  float t = axFogT(vAxW);
  gl_FragColor.rgb = axTone(gl_FragColor.rgb * t + axFogColor(vAxW) * (1.0 - t) * gl_FragColor.a);
}`
  })
  // three multiplies by alpha at the end; the colour above is premultiplied already
  const inner = m.onBeforeCompile
  m.onBeforeCompile = (shader, r) => {
    inner(shader, r)
    shader.fragmentShader = shader.fragmentShader.replace('#include <premultiplied_alpha_fragment>', '')
  }
  return ctx.own(m)
}
