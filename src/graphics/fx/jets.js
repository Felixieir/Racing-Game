// Exhaust flames, nitro jets and light beams. They stay attached to the car, so they are
// drawn as oriented sprites and not as particles: one instanced draw call for all cars.
import { shaderMaterial } from '../core/shaderlib.js'
import { BLEND, VERTEX_LIGHT } from './glsl.js'

export const JET = { nitro: 0, pop: 1, plasma: 2, beam: 3 }
const MAX = 72

const VERT = /* glsl */ `
${VERTEX_LIGHT}
attribute vec4 aJ; // root, length
attribute vec4 aD; // direction, radius
attribute vec4 aE; // kind, power, seed
varying vec4 vE;
varying vec3 vQ;
varying float vK;
void main() {
  vec3 d = aD.xyz;
  vec3 f = normalize(cameraPosition - aJ.xyz);
  float facing = abs(dot(f, d));
  vec3 w;
  vE = aE;
  vQ = position;
  if (position.z < 0.5) {
    // seen from the side: a blade that turns around its axis towards the camera
    vec3 side = normalize(cross(d, f) + vec3(0.0, 1e-4, 0.0));
    float wide = aD.w * (aE.x > 2.5 ? 0.6 + position.y * 7.0 : 2.4);
    w = aJ.xyz + d * position.y * aJ.w + side * position.x * wide;
    vK = sqrt(max(1.0 - facing * facing, 0.0));
  } else {
    // seen from behind: a disc at the root
    vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), f) + vec3(1e-4, 0.0, 0.0));
    vec3 u = cross(f, r);
    w = aJ.xyz + d * aJ.w * 0.1 + f * 0.05 + (r * position.x + u * (position.y * 2.0 - 1.0)) * aD.w * (aE.x > 2.5 ? 0.0 : 3.6);
    vK = facing * facing;
  }
  vK *= axFogT(w);
  vAxW = w;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
  axFar();
}`

const FRAG = /* glsl */ `
varying vec4 vE;
varying vec3 vQ;
varying float vK;
uniform float uNow;
void main() {
  float x = vQ.x;
  float y = vQ.y;
  vec3 c;
  if (vE.x > 2.5) {
    // headlight beam in mist
    float a = exp(-x * x * 3.4) * (1.0 - x * x) * smoothstep(0.0, 0.05, y) * pow(1.0 - y, 1.7);
    c = vec3(0.95, 0.97, 1.0) * a * vE.y;
  } else {
    float n = texture2D(uAxNoise, vec2(x * 0.07 + vE.z, y * 0.16 - uNow * 2.3 + vE.z * 3.0)).r;
    float n2 = texture2D(uAxNoise, vec2(x * 0.19 - vE.z, y * 0.42 - uNow * 4.1)).g;
    float body, core;
    if (vQ.z < 0.5) {
      float lick = x + (n - 0.5) * y * 1.5;
      float wide = mix(0.62, 0.1, pow(y, 0.8));
      body = exp(-pow(lick / wide, 2.0) * 2.2) * pow(1.0 - y, 1.1) * smoothstep(0.0, 0.03, y);
      core = exp(-pow(lick / (wide * 0.42), 2.0) * 2.0) * pow(max(1.0 - y * 1.35, 0.0), 1.4);
      body *= 0.55 + n2 * 0.95;
    } else {
      float r = length(vec2(x, y * 2.0 - 1.0));
      if (r > 1.0) discard;
      float e = r + (n - 0.5) * 0.5;
      body = exp(-e * e * 7.0) * (1.0 - r);
      core = exp(-r * r * 42.0);
    }
    vec3 inner, outer;
    if (vE.x < 0.5) {
      // nitro: blue white with standing shock cells
      float cells = 0.72 + 0.5 * cos(y * 30.0 - 0.6) * (1.0 - y);
      inner = vec3(2.6, 3.1, 4.0) * (vQ.z < 0.5 ? cells : 1.0);
      outer = mix(vec3(0.12, 0.5, 2.2), vec3(2.2, 0.62, 0.16), smoothstep(0.35, 1.0, y + (n2 - 0.5) * 0.4) * (1.0 - vQ.z));
    } else if (vE.x < 1.5) {
      inner = vec3(3.6, 2.3, 0.9);
      outer = mix(vec3(2.8, 0.95, 0.12), vec3(1.5, 0.16, 0.02), y);
    } else {
      inner = vec3(1.2, 3.2, 3.4);
      outer = mix(vec3(0.05, 1.1, 1.7), vec3(0.45, 0.2, 2.0), y);
    }
    c = (inner * core * 1.5 + outer * body) * vE.y;
  }
  c = axTone(c * vK / uAxGrade.x);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
  gl_FragColor.a = 0.0;
}`

export function createJets(ctx) {
  const { THREE } = ctx
  const quad = []
  for (const z of [0, 1]) for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) quad.push(x, y, z)
  const geometry = ctx.own(new THREE.InstancedBufferGeometry())
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(quad), 3))
  geometry.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7])
  const buffer = new THREE.InstancedInterleavedBuffer(new Float32Array(MAX * 12), 12, 1)
  buffer.setUsage(THREE.DynamicDrawUsage)
  ;['aJ', 'aD', 'aE'].forEach((name, i) => geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, 4, i * 4)))
  geometry.instanceCount = 0
  const uniforms = { uNow: { value: 0 } }
  const material = ctx.own(shaderMaterial(ctx, { vertex: VERT, fragment: FRAG, uniforms, side: THREE.DoubleSide, ...BLEND }))
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'jets'
  mesh.frustumCulled = false
  mesh.matrixAutoUpdate = false
  mesh.renderOrder = 970
  mesh.visible = false
  ctx.root.add(mesh)
  let n = 0
  return {
    mesh,
    begin() {
      n = 0
    },
    add(kind, x, y, z, dx, dy, dz, length, radius, power, seed) {
      if (n >= MAX) return
      const a = buffer.array
      const o = n++ * 12
      a[o] = x
      a[o + 1] = y
      a[o + 2] = z
      a[o + 3] = length
      a[o + 4] = dx
      a[o + 5] = dy
      a[o + 6] = dz
      a[o + 7] = radius
      a[o + 8] = kind
      a[o + 9] = power
      a[o + 10] = seed
    },
    end(now) {
      uniforms.uNow.value = now % 512
      mesh.visible = n > 0
      geometry.instanceCount = n
      if (n) buffer.needsUpdate = true
    }
  }
}
