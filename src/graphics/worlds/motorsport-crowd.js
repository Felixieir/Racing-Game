// Life around the race track, three instanced draw calls: thousands of spectators from a small
// painted atlas with recoloured clothes, waving flags and rows of parked cars.
import { Raster } from '../core/font.js'
import { box, extrude, Geo, M, append } from '../core/geo.js'
import { cached } from '../core/texgen.js'
import { GLOW_GLSL } from '../core/facade.js'
import { shaderMaterial } from '../core/shaderlib.js'

const CW = 64
const CH = 96
const POSES = 8
export const POSE = { sit: 0, clap: 1, stand: 2, cheer: 3, scarf: 4, photo: 5, cap: 6, umbrella: 7 }

/**
 * Channels: red = light and shade, green = shirt, blue = skin, alpha = shape. What is neither
 * shirt nor skin becomes trousers and hair.
 */
const atlas = () =>
  cached('motorsport:crowd', () => {
    const r = new Raster(CW * POSES, CH, [0, 0, 0, 0])
    const shirt = v => [v, 255, 0]
    const skin = v => [v, 0, 255]
    const dark = v => [v, 0, 0]
    const limb = (list, w, c) => r.line(list, w, c)
    for (let i = 0; i < POSES; i++) {
      const x = i * CW + 32
      const sits = i === POSE.sit || i === POSE.clap || i === POSE.cap
      // height of the shoulders in the picture, the lower edge is the floor
      const y = sits ? 40 : i === POSE.umbrella ? 46 : 27
      const hip = y + (sits ? 32 : 28)
      if (sits) {
        r.poly([[x - 15, hip - 4], [x + 15, hip - 4], [x + 18, hip + 10], [x - 18, hip + 10]], dark(150))
        limb([[x - 11, hip + 6], [x - 11, 95]], 9, dark(105))
        limb([[x + 11, hip + 6], [x + 11, 95]], 9, dark(105))
      } else {
        limb([[x - 6, hip - 4], [x - 7, 95]], 10, dark(130))
        limb([[x + 6, hip - 4], [x + 7, 95]], 10, dark(110))
      }
      // torso with shaded sides
      r.poly([[x - 14, y + 3], [x - 8, y - 3], [x + 8, y - 3], [x + 14, y + 3], [x + 12, hip], [x - 12, hip]], shirt(150))
      r.poly([[x - 8, y - 2], [x + 7, y - 2], [x + 7, hip - 1], [x - 7, hip - 1]], shirt(205))
      r.rect(x - 3, y - 7, 6, 8, skin(140))
      if (i === POSE.clap) {
        limb([[x - 13, y + 5], [x - 15, y + 19], [x - 2, y + 15]], 7, shirt(170))
        limb([[x + 13, y + 5], [x + 15, y + 19], [x + 2, y + 15]], 7, shirt(140))
        r.disc(x, y + 13, 4.5, skin(210))
      } else if (i === POSE.cheer) {
        limb([[x - 13, y + 4], [x - 21, y - 9], [x - 17, y - 21]], 7, shirt(180))
        limb([[x + 13, y + 4], [x + 21, y - 9], [x + 18, y - 21]], 7, shirt(150))
        r.disc(x - 17, y - 23, 4, skin(220))
        r.disc(x + 18, y - 23, 4, skin(200))
      } else if (i === POSE.scarf) {
        limb([[x - 13, y + 4], [x - 24, y - 6], [x - 25, y - 15]], 7, shirt(180))
        limb([[x + 13, y + 4], [x + 24, y - 6], [x + 25, y - 15]], 7, shirt(150))
        r.rect(x - 29, y - 23, 58, 9, shirt(255))
        for (let k = 0; k < 5; k++) r.rect(x - 25 + k * 12, y - 23, 5, 9, dark(255))
      } else if (i === POSE.photo) {
        limb([[x - 13, y + 5], [x - 14, y + 12], [x - 4, y - 5]], 7, shirt(170))
        limb([[x + 13, y + 5], [x + 14, y + 12], [x + 5, y - 5]], 7, shirt(145))
        r.rect(x - 7, y - 13, 13, 8, dark(60))
      } else if (i === POSE.umbrella) {
        limb([[x + 12, y + 4], [x + 13, y - 8]], 6, shirt(160))
        limb([[x + 11, y - 34], [x + 11, y + 2]], 2, dark(70))
      } else {
        limb([[x - 13, y + 5], [x - 16, y + 18], [x - 11, hip - 2]], 7, shirt(165))
        limb([[x + 13, y + 5], [x + 16, y + 18], [x + 11, hip - 2]], 7, shirt(140))
        r.disc(x - 10, hip, 3.5, skin(190))
        r.disc(x + 10, hip, 3.5, skin(170))
      }
      const hy = y - 13
      r.disc(x, hy, 7.4, skin(190))
      r.disc(x + 1.5, hy - 1, 5, skin(228))
      if (i === POSE.cap || i === POSE.stand) {
        r.shape(x - 9, hy - 9, x + 9, hy - 1, shirt(230), (px, py) => Math.max(Math.hypot(px - x, py - hy) - 8.2, py - hy + 2))
        r.rect(x - 8, hy - 4, 16, 2.4, shirt(120))
      } else r.shape(x - 9, hy - 9, x + 9, hy, dark(90 + i * 14), (px, py) => Math.max(Math.hypot(px - x, py - hy) - 8, py - hy + 2 + Math.abs(px - x) * -0.12))
      if (i === POSE.umbrella) {
        r.shape(x - 32, 2, x + 32, 26, shirt(225), (px, py) => Math.max(Math.hypot((px - x) * 0.72, py - 25) - 22, py - 24))
        for (const k of [-14, 14]) r.line([[x, 3], [x + k, 24]], 1.4, shirt(120))
      }
    }
    return r
  })

const SHIRTS = [[0.62, 0.62, 0.6], [0.5, 0.012, 0.018], [0.02, 0.022, 0.026], [0.012, 0.05, 0.24], [0.62, 0.36, 0.015], [0.03, 0.2, 0.42], [0.55, 0.13, 0.01], [0.2, 0.21, 0.22], [0.02, 0.17, 0.08], [0.5, 0.42, 0.33], [0.42, 0.05, 0.16], [0.3, 0.44, 0.5]]
export { SHIRTS }

/** Instance store: position and height, then bytes for pose, seed and light, then the shirt. */
export class People {
  constructor() {
    this.a = []
    this.b = []
    this.c = []
  }
  add(x, y, z, size, pose, seed, shirt, sun, sky, lamp = 0) {
    this.a.push(x, y, z, size)
    this.b.push(pose * 32, seed * 255, sun * 255, sky * 255)
    this.c.push(Math.sqrt(shirt[0]) * 255, Math.sqrt(shirt[1]) * 255, Math.sqrt(shirt[2]) * 255, lamp * 255)
  }
  get count() {
    return this.a.length / 4
  }
}

/** Splits instances into ground cells so that people behind the camera cost nothing. */
function cells(a, size) {
  const map = new Map()
  for (let i = 0; i < a.length / 4; i++) {
    const key = Math.floor(a[i * 4] / size) + ':' + Math.floor(a[i * 4 + 2] / size)
    if (!map.has(key)) map.set(key, [])
    map.get(key).push(i)
  }
  return [...map.values()]
}

export function createCrowd(ctx, people, { lit = false, wet = 0 } = {}) {
  if (!people.count) return null
  const { THREE } = ctx
  const pic = atlas()
  const picture = ctx.texture(pic.flipped(), pic.width, pic.height, { clamp: true })
  const material = ctx.own(
    shaderMaterial(ctx, {
      uniforms: { uCrowd: { value: picture } },
      defines: wet > 0.3 ? { WET: 1 } : {},
      vertex: /* glsl */ `
attribute vec4 iA, iB, iC;
varying vec2 vUv;
varying vec3 vShirt, vSkin, vCloth, vLight;
varying float vFlash;
${lit ? 'uniform sampler2D uAxNoise;\n' + GLOW_GLSL.replace('texture2D(uAxGlow, uv)', 'textureLod(uAxGlow, uv, 0.0)') : ''}
float h1(float n) { return fract(sin(n * 91.7) * 4375.5); }
void main() {
  float seed = iB.y * 255.0;
  float pose = floor(iB.x * 255.0 / 32.0 + 0.5);
  vec3 d = cameraPosition - iA.xyz;
  float l = max(length(d.xz), 0.01);
  vec3 f = vec3(d.x / l, 0.0, d.z / l);
  vec3 r = vec3(f.z, 0.0, -f.x);
  // a wave runs through the stands from time to time, some people never sit still
  float along = iA.x * 0.045 + iA.z * 0.06;
  float wave = pow(max(sin(along - uAxTime * 1.7), 0.0), 14.0) * step(0.2, sin(uAxTime * 0.23 + 0.6)) * step(0.25, h1(seed + 3.0));
  float beat = uAxTime * (3.0 + 3.0 * h1(seed)) + seed;
  float lively = step(0.72, h1(seed + 1.0));
  float hop = lively * abs(sin(beat)) * 0.07 + wave * 0.16;
  if (wave > 0.35 && pose < 3.0) pose = 3.0;
  float size = iA.w * (pose > 1.5 && pose < 5.5 ? 1.0 : 0.94);
  vec2 q = position.xy;
  float lean = sin(uAxTime * 0.9 + seed * 1.7) * 0.05 * q.y;
  vec3 w = iA.xyz + r * ((q.x) * size * 0.667 + lean) + vec3(0.0, q.y * size + hop, 0.0);
  vAxW = w;
  float flip = h1(seed + 5.0) > 0.5 ? -1.0 : 1.0;
  vUv = vec2((pose + 0.5 + q.x * flip * 0.98) / ${POSES}.0, q.y);
  vShirt = iC.rgb * iC.rgb;
  float s = h1(seed + 9.0);
  vSkin = mix(vec3(0.46, 0.27, 0.18), vec3(0.13, 0.065, 0.04), s * s);
  float t = h1(seed + 11.0);
  vCloth = t < 0.45 ? vec3(0.02, 0.028, 0.055) : t < 0.75 ? vec3(0.03, 0.028, 0.027) : vec3(0.2, 0.17, 0.13);
  // light once per person: upright, facing half up
  float sun = iB.z * (0.42 + 0.58 * max(dot(f, uAxSun), 0.0));
  vLight = uAxSunCol * 0.31831 * sun + mix(uAxHorizon, uAxUp, 0.55) * iB.w;
  vLight += vec3(1.0, 0.94, 0.84) * iC.a / UGRADE;
  ${lit ? 'vLight += axGlow(iA.xyz + vec3(0.0, 0.6, 0.0), vec3(0.0, 0.5, 0.0)) * 0.31831;' : ''}
  // cameras in the dark
  float k = floor(uAxTime * 9.0);
  vFlash = ${lit ? 'step(0.9984, h1(seed * 3.1 + iA.x * 1.7 + iA.z + k * 0.37))' : '0.0'};
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
  axFar();
}`.replace('UGRADE', 'uAxGrade.x').replace('attribute vec4 iA, iB, iC;', 'attribute vec4 iA, iB, iC;\nuniform vec4 uAxGrade;\nuniform vec3 uAxSun, uAxSunCol, uAxHorizon, uAxUp;'),
      fragment: /* glsl */ `
varying vec2 vUv;
varying vec3 vShirt, vSkin, vCloth, vLight;
varying float vFlash;
uniform sampler2D uCrowd;
void main() {
  vec4 t = texture2D(uCrowd, vUv, -0.6);
  float a = clamp((t.a - 0.34) / max(fwidth(t.a), 0.12) + 0.5, 0.0, 1.0);
  if (a < 0.3) discard;
  t.rgb /= max(t.a, 0.2);
  vec3 c = mix(mix(vCloth, vShirt, clamp(t.g, 0.0, 1.0)), vSkin, clamp(t.b, 0.0, 1.0));
  c *= (0.35 + 0.8 * t.r) * (0.62 + 0.38 * smoothstep(0.0, 0.75, vUv.y)) * vLight;
  if (vFlash > 0.5) {
    vec2 q = vec2(fract(vUv.x * ${POSES}.0) - 0.5, (vUv.y - 0.72) * 1.5);
    c += vec3(5.0, 5.2, 5.6) * exp(-dot(q, q) * 26.0) / uAxGrade.x;
  }
  gl_FragColor = vec4(axTone(axFog(c, vAxW)), a);
  #include <colorspace_fragment>
}`,
      alphaToCoverage: true
    })
  )
  const quad = new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3)
  const index = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1)
  let n = 0
  for (const list of cells(people.a, 180)) {
    const g = ctx.own(new THREE.InstancedBufferGeometry())
    g.setAttribute('position', quad)
    g.setIndex(index)
    const a = new Float32Array(list.length * 4)
    const b = new Uint8Array(list.length * 4)
    const c = new Uint8Array(list.length * 4)
    const box3 = new THREE.Box3()
    const v = new THREE.Vector3()
    list.forEach((i, k) => {
      for (let q = 0; q < 4; q++) {
        a[k * 4 + q] = people.a[i * 4 + q]
        b[k * 4 + q] = Math.min(255, people.b[i * 4 + q])
        c[k * 4 + q] = Math.min(255, people.c[i * 4 + q])
      }
      box3.expandByPoint(v.set(a[k * 4], a[k * 4 + 1], a[k * 4 + 2]))
    })
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4))
    g.setAttribute('iB', new THREE.InstancedBufferAttribute(b, 4, true))
    g.setAttribute('iC', new THREE.InstancedBufferAttribute(c, 4, true))
    g.instanceCount = list.length
    g.boundingSphere = box3.getBoundingSphere(new THREE.Sphere())
    g.boundingSphere.radius += 3
    const mesh = new THREE.Mesh(g, material)
    mesh.name = 'crowd'
    mesh.matrixAutoUpdate = false
    mesh.renderOrder = 17
    ctx.root.add(mesh)
    n++
  }
  return { count: people.count, calls: n }
}

// --- flags ---------------------------------------------------------------------------------------
/** list: [{ x, y, z, w, h, kind, a, b, sun, sky }], the pole is at x, z and y is the lower edge. */
export function createFlags(ctx, list, { wind = 0.6, lit = false } = {}) {
  if (!list.length) return null
  const { THREE } = ctx
  const g = ctx.own(new THREE.InstancedBufferGeometry())
  const NU = 9
  const NV = 3
  const pos = []
  const idx = []
  for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) pos.push(i / NU, j / NV, 0)
  for (let j = 0; j < NV; j++) {
    for (let i = 0; i < NU; i++) {
      const a = j * (NU + 1) + i
      idx.push(a, a + 1, a + NU + 2, a, a + NU + 2, a + NU + 1)
    }
  }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3))
  g.setIndex(idx)
  const A = new Float32Array(list.length * 4)
  const B = new Float32Array(list.length * 4)
  const C1 = new Uint8Array(list.length * 4)
  const C2 = new Uint8Array(list.length * 4)
  const e = v => Math.sqrt(v) * 255
  list.forEach((f, i) => {
    A.set([f.x, f.y, f.z, f.w], i * 4)
    B.set([f.h, f.kind, (i * 2.399) % 6.28, f.limp ?? 0], i * 4)
    C1.set([e(f.a[0]), e(f.a[1]), e(f.a[2]), (f.sun ?? 1) * 255], i * 4)
    C2.set([e(f.b[0]), e(f.b[1]), e(f.b[2]), (f.sky ?? 1) * 255], i * 4)
  })
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4))
  g.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 4))
  g.setAttribute('iC', new THREE.InstancedBufferAttribute(C1, 4, true))
  g.setAttribute('iD', new THREE.InstancedBufferAttribute(C2, 4, true))
  g.instanceCount = list.length
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6)
  const material = ctx.own(
    shaderMaterial(ctx, {
      vertex: /* glsl */ `
attribute vec4 iA, iB, iC, iD;
varying vec2 vUv;
varying vec3 vN, vA, vB;
varying vec2 vVis;
flat varying float vKind;
void main() {
  float t = uAxTime * 4.6 + iB.z * 3.0;
  float a = ${wind.toFixed(3)} + 0.22 * sin(uAxTime * 0.7 + iB.z);
  vec3 dir = vec3(cos(a), 0.0, sin(a));
  vec3 side = vec3(-dir.z, 0.0, dir.x);
  float u = position.x, v = position.y;
  float amp = u * 0.13 * iA.w;
  float ph = u * 7.5 - t + v * 0.7;
  float sag = u * u * iA.w * (0.12 + iB.w * 0.7);
  vec3 p = iA.xyz + dir * u * iA.w * (0.96 - iB.w * 0.5) + side * (sin(ph) * amp + sin(ph * 1.7 + 1.0) * amp * 0.35) + vec3(0.0, v * iB.x - sag, 0.0);
  vN = normalize(side - dir * cos(ph) * 0.13 * 7.5 * u);
  vUv = position.xy;
  vA = iC.rgb * iC.rgb;
  vB = iD.rgb * iD.rgb;
  vVis = vec2(iC.a, iD.a);
  vKind = iB.y;
  vAxW = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  axFar();
}`,
      fragment: /* glsl */ `
varying vec2 vUv;
varying vec3 vN, vA, vB;
varying vec2 vVis;
flat varying float vKind;
${lit ? GLOW_GLSL : ''}
void main() {
  float m = 0.0;
  if (vKind < 0.5) m = step(0.0, abs(vUv.x - 0.5) * 1.5 + vUv.y - 1.0 + 0.3) * step(vUv.y, 0.8);
  else if (vKind < 1.5) m = step(0.333, vUv.x) * step(vUv.x, 0.667);
  else if (vKind < 2.5) { vec2 k = floor(vUv * vec2(6.0, 4.0)); m = mod(k.x + k.y, 2.0); }
  else if (vKind < 3.5) m = step(0.34, vUv.y) * step(vUv.y, 0.66);
  else m = step(vUv.x, vUv.y * 0.9);
  vec3 alb = mix(vA, vB, m);
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  float ndl = dot(n, uAxSun);
  // cloth lets about a third of the light through
  vec3 c = alb * (uAxSunCol * 0.31831 * vVis.x * axCloudShadow(vAxW) * (max(ndl, 0.0) + 0.42 * max(-ndl, 0.0) + 0.05) + axAmbient(n) * vVis.y);
  ${lit ? 'c += alb * axGlow(vAxW, vec3(0.0, 1.0, 0.0)) * 0.22;' : ''}
  gl_FragColor = vec4(axTone(axFog(c, vAxW)), 1.0);
  #include <colorspace_fragment>
}`,
      side: THREE.DoubleSide
    })
  )
  const mesh = new THREE.Mesh(g, material)
  mesh.name = 'flags'
  mesh.frustumCulled = false
  mesh.matrixAutoUpdate = false
  mesh.renderOrder = 16
  ctx.root.add(mesh)
  return mesh
}

// --- parked cars -----------------------------------------------------------------------------------
const PART = { paint: 0, glass: 1, dark: 2, front: 3, rear: 4 }
/** Two simple bodies: saloon and van like silhouettes from a side profile. */
const carGeo = () =>
  cached('motorsport:parked', () => {
    const g = new Geo(256, 512)
    const add = (src, part, m) => {
      const from = g.nv
      append(g, src, m)
      for (let i = from; i < g.nv; i++) g.uv[i * 2] = part
    }
    const turn = M.ry(-Math.PI / 2)
    add(extrude([[-2.2, 0.32], [-2.24, 0.62], [-2.05, 0.8], [-0.95, 0.94], [2.02, 0.98], [2.2, 0.72], [2.16, 0.34]], 1.78, 0.1), PART.paint, turn)
    add(extrude([[-1.02, 0.92], [-0.28, 1.4], [1.1, 1.42], [1.86, 0.97]], 1.5, 0.12), PART.glass, turn)
    add(box(1.34, 0.05, 1.32, 0.02, 1), PART.paint, M.t(0, 1.44, 0.4))
    for (const x of [-0.78, 0.78]) for (const z of [-1.35, 1.4]) add(box(0.22, 0.62, 0.62, 0.16, 1), PART.dark, M.t(x, 0.31, z))
    for (const x of [-0.62, 0.62]) {
      add(box(0.36, 0.14, 0.06), PART.front, M.t(x, 0.66, -2.2))
      add(box(0.36, 0.14, 0.06), PART.rear, M.t(x, 0.76, 2.17))
    }
    return g
  })

/** list: [{ x, y, z, turn, color, sun, sky }] */
export function createParked(ctx, list, { lit = false } = {}) {
  if (!list.length) return null
  const { THREE } = ctx
  const src = carGeo()
  const material = ctx.own(
    shaderMaterial(ctx, {
      surface: true,
      vertex: /* glsl */ `
attribute vec4 iA, iC;
attribute vec2 iV;
varying vec3 vN, vCol;
varying vec2 vVis;
flat varying float vPart;
void main() {
  float c = cos(iA.w), s = sin(iA.w);
  mat3 r = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
  vec3 p = position * vec3(1.0, iC.a > 0.5 ? 1.22 : 1.0, 1.0);
  vec3 w = iA.xyz + r * p;
  vAxW = w;
  vN = r * normal;
  vCol = iC.rgb * iC.rgb;
  vVis = iV;
  vPart = uv.x;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
  axFar();
}`,
      fragment: /* glsl */ `
varying vec3 vN, vCol;
varying vec2 vVis;
flat varying float vPart;
${lit ? GLOW_GLSL : ''}
void main() {
  vec3 n = normalize(vN);
  vec3 alb = vCol;
  float rough = 0.22, spec = 0.05;
  if (vPart > 3.5) alb = vec3(0.25, 0.01, 0.01);
  else if (vPart > 2.5) alb = vec3(0.5);
  else if (vPart > 1.5) { alb = vec3(0.02); rough = 0.85; }
  else if (vPart > 0.5) { alb = vec3(0.012, 0.015, 0.018); rough = 0.06; spec = 0.09; }
  vec3 c = axShade(vAxW, n, alb, rough, spec, vVis, ${lit ? 'axGlow(vAxW, n)' : 'vec3(0.0)'});
  gl_FragColor = vec4(axTone(axFog(c, vAxW)), 1.0);
  #include <colorspace_fragment>
}`
    })
  )
  const shared = {
    position: new THREE.BufferAttribute(src.pos.slice(0, src.nv * 3), 3),
    normal: new THREE.BufferAttribute(src.nor.slice(0, src.nv * 3), 3),
    uv: new THREE.BufferAttribute(src.uv.slice(0, src.nv * 2), 2)
  }
  const index = new THREE.BufferAttribute(Uint16Array.from(src.idx.subarray(0, src.ni)), 1)
  const flat = []
  for (const c of list) flat.push(c.x, c.y, c.z, c.turn)
  for (const ids of cells(flat, 260)) {
    const g = ctx.own(new THREE.InstancedBufferGeometry())
    for (const k in shared) g.setAttribute(k, shared[k])
    g.setIndex(index)
    const a = new Float32Array(ids.length * 4)
    const col = new Uint8Array(ids.length * 4)
    const v = new Uint8Array(ids.length * 2)
    const b3 = new THREE.Box3()
    const p = new THREE.Vector3()
    ids.forEach((i, k) => {
      const c = list[i]
      a.set([c.x, c.y, c.z, c.turn], k * 4)
      col.set([Math.sqrt(c.color[0]) * 255, Math.sqrt(c.color[1]) * 255, Math.sqrt(c.color[2]) * 255, c.tall ? 255 : 0], k * 4)
      v.set([(c.sun ?? 1) * 255, (c.sky ?? 1) * 255], k * 2)
      b3.expandByPoint(p.set(c.x, c.y, c.z))
    })
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4))
    g.setAttribute('iC', new THREE.InstancedBufferAttribute(col, 4, true))
    g.setAttribute('iV', new THREE.InstancedBufferAttribute(v, 2, true))
    g.instanceCount = ids.length
    g.boundingSphere = b3.getBoundingSphere(new THREE.Sphere())
    g.boundingSphere.radius += 4
    const mesh = new THREE.Mesh(g, material)
    mesh.name = 'parked'
    mesh.matrixAutoUpdate = false
    mesh.renderOrder = 18
    ctx.root.add(mesh)
  }
  return list.length
}
