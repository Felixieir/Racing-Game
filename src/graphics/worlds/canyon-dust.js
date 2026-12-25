// Dust of the desert: whirlwinds far out on the plain, veils of sand that the wind drives low
// over the ground, and the sand that licks over the asphalt.
import { makeRng, TAU } from '../core/math.js'
import { shaderMaterial } from '../core/shaderlib.js'
import { SHEETS, WIND } from './canyon-rock.js'

/** Paint hook of the road: tongues of sand from the edges and sheets drifting across. */
export const ROAD_SAND = /* glsl */ `
${SHEETS}
void roadMarks(float s, float x, float fs, float fx, vec4 mid, inout vec3 albedo, inout float rough, inout vec3 ink, inout float paint) {
  vec2 w = vAxW.xz;
  float e = uRoadA.x - abs(x);
  float grain = texture2D(uAxNoise, w * 0.83).r;
  float shape = texture2D(uAxNoise, w * 0.0117 + 0.37).g;
  float wave = texture2D(uAxNoise, w * vec2(0.057, 0.049)).b;
  // drifts end in soft fingers, cars keep their wheel tracks open
  float reach = 0.3 + 2.5 * smoothstep(0.52, 0.7, shape) + 1.2 * (wave - 0.5);
  float sand = smoothstep(reach + 0.35, reach - 1.1, e + (mid.r - 0.5) * 2.2 + (grain - 0.5) * 0.9);
  float tracks = exp(-pow((abs(abs(x) - uRoadA.x * 0.42) - 0.85) / 0.5, 2.0));
  sand *= 1.0 - 0.75 * tracks;
  float film = smoothstep(0.46, 0.76, shape * 0.55 + mid.g * 0.5) * 0.15 * smoothstep(0.35, 0.65, grain * 0.6 + wave * 0.4);
  float drift = sandSheets(w) * smoothstep(4.0, 18.0, length(vAxW - cameraPosition)) * 0.26;
  float cover = clamp(sand * 0.92 + film + drift, 0.0, 0.94);
  vec3 c = uDirt * (0.72 + 0.5 * grain) * (0.88 + 0.24 * wave);
  albedo = mix(albedo, c, cover);
  rough = mix(rough, 0.96, cover);
  paint *= 1.0 - min(cover * 1.15, 0.96);
}
`

/** One draw call: whirlwinds of soft puffs and long veils close to the ground. */
export function createDust(ctx, { path, floor, color, calm = false }) {
  if (calm) return null
  const { THREE } = ctx
  const rand = makeRng('dust')
  const A = []
  const B = []
  const reach = Math.hypot(path.box.x1 - path.box.x0, path.box.z1 - path.box.z0) / 2
  const p = {}
  const far = ctx.quality.tier.grass > 0 ? 1 : 0.6
  // whirlwinds: x, y, z, share of the height | height, phase, strength, kind
  for (let k = 0; k < 4; k++) {
    const a = k * 1.7 + rand() * 0.6
    const d = reach * 0.55 + 230 + rand() * 260
    const x = path.center.x + Math.cos(a) * d
    const z = path.center.z + Math.sin(a) * d
    if (path.project(x, z, p).distance < 130) continue
    const h = 46 + rand() * 46
    const n = Math.round(20 * far)
    for (let i = 0; i < n; i++) {
      A.push(x, floor(x, z) - 1, z, (i + 0.5) / n)
      B.push(h, k * 2.3, 0.34 + rand() * 0.12, 0)
    }
  }
  // veils: they travel with the wind and fade in and out
  for (let i = 0; i < 26 * far; i++) {
    const s = rand() * path.length
    path.at(s, p)
    const e = (rand() > 0.5 ? 1 : -1) * (path.half + 40 + rand() * 150)
    const x = p.x + p.rx * e
    const z = p.z + p.rz * e
    if (path.project(x, z, {}).distance < path.half + 34) continue
    A.push(x, floor(x, z), z, 0)
    B.push(26 + rand() * 30, rand() * TAU, 0.2 + rand() * 0.16, 1)
  }
  const g = ctx.own(new THREE.InstancedBufferGeometry())
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4))
  g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(B), 4))
  g.instanceCount = A.length / 4
  const material = ctx.own(
    shaderMaterial(ctx, {
      transparent: true,
      depthWrite: false,
      uniforms: { uDust: { value: new THREE.Vector3(...color) } },
      vertex: /* glsl */ `
attribute vec4 iA, iB;
varying vec3 vP; // corner, share of the height
varying vec2 vS; // strength, phase
void main() {
  vec3 c = iA.xyz;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec2 size;
  float a = iB.z;
  if (iB.w < 0.5) {
    float t = iA.w, h = iB.x, k = iB.y;
    float way = uAxTime * 0.045 + k * 3.1;
    c.xz += vec2(cos(way), sin(way * 1.3)) * 34.0;
    float turn = k * 9.0 + uAxTime * (2.7 - 1.8 * t) + t * 23.0;
    float r = h * (0.01 + 0.075 * t * t);
    float lean = h * 0.16 * t * t * sin(uAxTime * 0.23 + k * 2.0) + h * 0.035 * sin(t * 6.0 - uAxTime * 0.7 + k);
    c += vec3(cos(turn) * r + lean, h * t * (0.96 + 0.04 * sin(turn)), sin(turn) * r + lean * 0.6);
    size = vec2(h * (0.03 + 0.125 * pow(t, 1.35)));
    a *= smoothstep(1.0, 0.55, t) * (0.55 + 0.45 * smoothstep(0.0, 0.12, t));
    vP = vec3(position.xy, t);
  } else {
    float u = fract(uAxTime * 0.021 + iB.y * 0.159);
    c.xz += vec2(${WIND[0]}, ${WIND[1]}) * (u - 0.5) * 190.0;
    size = vec2(iB.x, 1.6 + iB.x * 0.07);
    c.y += size.y * 0.72;
    up = vec3(0.0, 1.0, 0.0);
    a *= sin(u * 3.14159);
    vP = vec3(position.xy, -1.0);
  }
  vec3 w = c + right * position.x * size.x + up * position.y * size.y;
  float d = length(w - cameraPosition);
  // nothing in front of the lens
  a *= smoothstep(26.0, 80.0, d);
  vS = vec2(a, iB.y + iA.w * 5.0);
  vAxW = w;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`,
      fragment: /* glsl */ `
varying vec3 vP;
varying vec2 vS;
uniform vec3 uDust;
void main() {
  float veil = step(vP.z, -0.5);
  vec2 q = mix(vP.xy * 0.11, vP.xy * vec2(0.17, 0.035) - vec2(uAxTime * 0.06, 0.0), veil) + vS.y * 0.37;
  float n = texture2D(uAxNoise, q).r * 0.65 + texture2D(uAxNoise, q * 2.7 + 0.3).g * 0.35;
  float l = mix(length(vP.xy), length(vec2(vP.x, vP.y > 0.0 ? vP.y : vP.y * 0.8)), veil);
  float a = vS.x * smoothstep(1.0, 0.25, l + (n - 0.5) * 1.3) * (0.4 + 1.2 * n);
  if (a < 0.004) discard;
  vec3 v = normalize(vAxW - cameraPosition);
  // fine dust scatters forward
  float k = 0.55 + 0.9 * pow(max(dot(v, uAxSun), 0.0), 6.0);
  vec3 c = uDust * (uAxSunCol * 0.31831 * k * axCloudShadow(vAxW) + axAmbient(vec3(0.0, 1.0, 0.0)));
  gl_FragColor = vec4(axTone(axFog(c, vAxW)), a);
  #include <colorspace_fragment>
}`
    })
  )
  const mesh = new THREE.Mesh(g, material)
  mesh.name = 'dust'
  mesh.frustumCulled = false
  mesh.matrixAutoUpdate = false
  mesh.renderOrder = 40
  ctx.root.add(mesh)
  return mesh
}
