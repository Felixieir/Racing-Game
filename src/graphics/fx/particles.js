// One pool for all short lived effects. The CPU writes a particle once, when it is born; the
// vertex shader evaluates its path in closed form. Thousands of particles therefore cost one
// partial buffer update and one draw call.
import { shaderMaterial } from '../core/shaderlib.js'
import { BLEND, VERTEX_HEAD, VERTEX_LIGHT } from './glsl.js'

export const KIND = { smoke: 0, dust: 1, spray: 2, spark: 3, chip: 4, drop: 5, ion: 6 }
const STRIDE = 20

const VERT = /* glsl */ `
${VERTEX_LIGHT}
${VERTEX_HEAD}
attribute vec4 aP; // birth place, birth time
attribute vec4 aV; // start velocity, life
attribute vec4 aS; // first size, last size, kind, ground height
attribute vec4 aC; // albedo or glow, opacity
attribute vec4 aL; // sun, sky, lamp light, seed
uniform float uNow;
uniform vec3 uWind, uLamp;
varying vec4 vLit;
varying vec4 vDark; // shaded side, height above ground
varying vec4 vQ;    // sprite space, unrotated space
varying vec4 vX;    // noise offset, mode, erosion
varying vec3 vSunL;
// drag, vertical acceleration, spin, mode: 0 puff .. 0.4 fine mist, 1 glowing streak,
// 2 splinter, 3 water streak
const vec4 K[7] = vec4[7](
  vec4(1.7, 0.55, 0.5, 0.0), vec4(1.3, 0.14, 0.35, 0.0), vec4(2.1, -1.1, 0.3, 0.4),
  vec4(0.8, -9.8, 0.0, 1.0), vec4(0.4, -9.8, 11.0, 2.0), vec4(0.6, -9.8, 0.0, 3.0),
  vec4(2.6, 0.0, 0.0, 1.0));
void main() {
  gl_Position = vec4(0.0, 0.0, 2.0, 1.0); // outside the clip volume
  vLit = vDark = vQ = vX = vec4(0.0);
  vSunL = vec3(0.0);
  vAxW = vec3(0.0);
  float age = uNow - aP.w;
  float t = age / max(aV.w, 1e-3);
  if (t < 0.0 || t >= 1.0) return;
  vec4 k = K[int(aS.z + 0.5)];
  float slow = exp(-k.x * age);
  float run = (1.0 - slow) / k.x;
  bool heavy = k.y < -5.0;
  vec3 p = aP.xyz + aV.xyz * run + uWind * (heavy ? 0.0 : age - run);
  vec3 vel = aV.xyz * slow;
  float ground = aS.w;
  if (heavy) {
    // ballistic with one bounce
    float G = -k.y;
    float v1 = sqrt(max(aV.y * aV.y + 2.0 * G * max(aP.y - ground, 0.0), 0.0));
    float t1 = (aV.y + v1) / G;
    if (age < t1) {
      p.y = aP.y + aV.y * age - 0.5 * G * age * age;
      vel.y = aV.y - G * age;
    } else {
      float q = age - t1;
      float v2 = v1 * 0.36;
      p.y = ground + max(v2 * q - 0.5 * G * q * q, 0.0) + 0.012;
      vel.y = v2 * q > 0.5 * G * q * q ? v2 - G * q : 0.0;
    }
  } else p.y += 0.5 * k.y * age * age;
  float size = mix(aS.x, aS.y, 1.0 - (1.0 - t) * (1.0 - t));
  bool puff = k.w < 0.5;
  if (puff) p.y = max(p.y, ground + size * 0.4);
  vec3 f = cameraPosition - p;
  float dist = length(f);
  f /= max(dist, 1e-3);
  vec2 c = position.xy;
  vec3 w;
  float alpha = aC.a;
  if (puff || k.w == 2.0) {
    float a = aL.w * 6.2831 + age * k.z * (aL.w > 0.5 ? 1.0 : -1.0);
    vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), f) + vec3(1e-4, 0.0, 0.0));
    vec3 u = cross(f, r);
    vec2 q = vec2(c.x * cos(a) - c.y * sin(a), c.x * sin(a) + c.y * cos(a));
    w = p + (r * q.x + u * q.y) * size * 0.5;
    vQ = vec4(c, q);
    vSunL = vec3(dot(uAxSun, r), dot(uAxSun, u), dot(uAxSun, f));
  } else {
    // stretched along the path covered during an exposure of a fiftieth of a second
    float l = length(vel);
    vec3 ax = l > 0.05 ? vel / l : vec3(0.0, 1.0, 0.0);
    vec3 side = normalize(cross(ax, f) + vec3(1e-4, 0.0, 0.0));
    // at least about two pixels wide, thinner lines would break up into dots
    float width = max(size, dist * 0.0032);
    alpha *= min(1.0, size / width * 2.2);
    w = p + ax * c.y * max(l * 0.02, width) * 0.5 + side * c.x * width * 0.5;
    vQ = vec4(c, c);
  }
  if (puff) {
    // grows in quickly, thins out slowly, never fills the lens
    alpha *= smoothstep(0.0, 0.08, t) * (1.0 - t) * (1.0 - 0.35 * t) * smoothstep(1.2, 4.2, dist);
    float phase = 1.0 + 1.5 * pow(max(-dot(f, uAxSun), 0.0), 5.0);
    vec3 sun = uAxSunCol * 0.31831 * aL.x * axCloudShadow(p) * phase;
    vec3 amb = (axAmbient(vec3(0.0, 1.0, 0.0)) * 0.7 + axAmbient(vec3(0.0)) * 0.3) * aL.y + uLamp * aL.z * 0.31831 + fxHead(w) * 0.2;
    vLit = vec4(axTone(axFog(aC.rgb * (amb * 1.08 + sun * 0.85), w)), alpha);
    vDark = vec4(axTone(axFog(aC.rgb * (amb * 0.66 + sun * 0.2), w)), (w.y - ground) / max(size * 0.22, 0.12));
  } else if (k.w == 1.0) {
    // hot metal cools from white over orange to a dull red
    vec3 hot = aS.z > 5.5 ? aC.rgb : aC.rgb * mix(mix(vec3(1.0, 0.7, 0.34), vec3(1.0, 0.36, 0.05), smoothstep(0.0, 0.16, t)), vec3(0.7, 0.09, 0.006), smoothstep(0.2, 0.8, t));
    vLit = vec4(axTone(hot * axFogT(w) / uAxGrade.x), alpha * (1.0 - t * t));
  } else {
    vec3 amb = axAmbient(vec3(0.0, 1.0, 0.0)) * aL.y + uAxSunCol * 0.25 * aL.x + uLamp * aL.z * 0.31831 + fxHead(w) * 0.25;
    vLit = vec4(axTone(axFog(aC.rgb * amb, w)), alpha * (1.0 - t * t * t));
  }
  vX = vec4(fract(aL.w * vec2(37.7, 71.3)), k.w, 0.12 + 0.5 * t);
  vAxW = w;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
  axFar();
}`

const FRAG = /* glsl */ `
varying vec4 vLit;
varying vec4 vDark;
varying vec4 vQ;
varying vec4 vX;
varying vec3 vSunL;
void main() {
  float a;
  vec3 c = vLit.rgb;
  float cover = 1.0;
  if (vX.z < 0.5) {
    float r2 = dot(vQ.xy, vQ.xy);
    if (r2 >= 1.0 || vLit.a <= 0.001) discard;
    vec4 n = texture2D(uAxNoise, vQ.xy * 0.13 + vX.xy);
    #ifdef FX_FINE
      n = n * 0.68 + texture2D(uAxNoise, vQ.xy * 0.41 + vX.yx) * 0.32;
    #endif
    float d = 1.0 - sqrt(r2) + (n.r - 0.5) * (0.95 - vX.z * 1.6);
    a = smoothstep(vX.w * 0.55, vX.w * 0.55 + 0.8, d) * smoothstep(1.0, 0.55, r2) * vLit.a * clamp(vDark.w, 0.0, 1.0);
    float l = 0.5 + 0.4 * dot(vec3(vQ.zw, sqrt(1.0 - r2)), vSunL) + (n.g - 0.5) * 0.6;
    c = mix(vDark.rgb, c, clamp(l, 0.0, 1.0));
  } else if (vX.z < 1.5) {
    // bright head, the tail fades and reddens
    float y = vQ.y * 0.5 + 0.5;
    a = exp(-vQ.x * vQ.x * 4.5) * y * (1.0 - y * y * y * y) * 1.7 * vLit.a;
    c *= mix(vec3(1.0, 0.5, 0.3), vec3(1.0), y);
    cover = 0.45;
  } else if (vX.z < 2.5) {
    // splinters: triangles of different proportions
    float y = vQ.y * 0.5 + 0.5;
    a = step(abs(vQ.x + (vX.x - 0.5) * y), (1.0 - y) * (0.35 + 0.65 * vX.y)) * vLit.a;
  }
  else a = (1.0 - vQ.x * vQ.x) * (1.0 - vQ.y * vQ.y) * vLit.a;
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * cover);
}`

export function createParticles(ctx, capacity) {
  const { THREE } = ctx
  const data = new Float32Array(capacity * STRIDE)
  for (let i = 0; i < capacity; i++) data[i * STRIDE + 3] = -1e6
  const buffer = new THREE.InstancedInterleavedBuffer(data, STRIDE, 1)
  buffer.setUsage(THREE.DynamicDrawUsage)
  const geometry = ctx.own(new THREE.InstancedBufferGeometry())
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  ;['aP', 'aV', 'aS', 'aC', 'aL'].forEach((name, i) => geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, 4, i * 4)))
  geometry.instanceCount = capacity
  const uniforms = { uNow: { value: 0 }, uWind: { value: new THREE.Vector3(0.7, 0, 0.35) }, uLamp: { value: new THREE.Vector3(1, 0.85, 0.65) } }
  const material = ctx.own(shaderMaterial(ctx, { vertex: VERT, fragment: FRAG, uniforms, head: true, defines: ctx.quality.tier.shadowTaps > 1 ? { FX_FINE: 1 } : {}, ...BLEND }))
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'particles'
  mesh.frustumCulled = false
  mesh.matrixAutoUpdate = false
  mesh.renderOrder = 960
  mesh.visible = false
  ctx.root.add(mesh)
  // written downwards: the newest particles, usually the farthest from a chase camera, are
  // drawn first
  let cursor = capacity
  let low = capacity
  let high = -1
  let wrapped = false
  let until = -1
  const pool = {
    mesh,
    uniforms,
    capacity,
    emitted: 0,
    emit(kind, x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, ground, sun, sky, lamp, seed) {
      if (--cursor < 0) {
        cursor = capacity - 1
        wrapped = true
      }
      const now = uniforms.uNow.value
      const o = cursor * STRIDE
      data[o] = x
      data[o + 1] = y
      data[o + 2] = z
      data[o + 3] = now
      data[o + 4] = vx
      data[o + 5] = vy
      data[o + 6] = vz
      data[o + 7] = life
      data[o + 8] = s0
      data[o + 9] = s1
      data[o + 10] = kind
      data[o + 11] = ground
      data[o + 12] = r
      data[o + 13] = g
      data[o + 14] = b
      data[o + 15] = a
      data[o + 16] = sun
      data[o + 17] = sky
      data[o + 18] = lamp
      data[o + 19] = seed
      low = Math.min(low, cursor)
      high = Math.max(high, cursor)
      until = Math.max(until, now + life)
      pool.emitted++
    },
    /** Uploads the particles born since the last call. */
    flush(now) {
      uniforms.uNow.value = now
      mesh.visible = now <= until
      if (high < 0) return
      if (wrapped) buffer.addUpdateRange(0, capacity * STRIDE)
      else buffer.addUpdateRange(low * STRIDE, (high - low + 1) * STRIDE)
      buffer.needsUpdate = true
      low = capacity
      high = -1
      wrapped = false
    }
  }
  return pool
}
