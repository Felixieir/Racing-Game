// Everything that hangs or falls in the air around the camera: rain, splashes on the road
// and fine dust in sunlight. Positions repeat in a box that travels with the camera and are
// evaluated in the vertex shader. Streaks follow the motion relative to the camera, which
// makes driving speed visible without any post processing.
import { makeRng } from '../core/math.js'
import { shaderMaterial } from '../core/shaderlib.js'
import { BLEND, VERTEX_HEAD, VERTEX_LIGHT } from './glsl.js'

const VERT = /* glsl */ `
${VERTEX_LIGHT}
${VERTEX_HEAD}
attribute vec4 aR;
uniform vec3 uBox, uCenter, uShift, uRel, uLampAir;
uniform vec4 uField; // width, exposure, opacity, minimum distance to the camera
varying vec4 vC;
varying vec2 vQ;
void main() {
  vec3 q = fract(aR.xyz + uShift) - 0.5;
  vec3 p = q * uBox + uCenter;
  vec3 f = cameraPosition - p;
  float dist = length(f);
  f /= max(dist, 1e-3);
  float l = length(uRel);
  vec3 ax = l > 0.01 ? uRel / l : vec3(0.0, 1.0, 0.0);
  vec3 side = normalize(cross(ax, f) + vec3(1e-4, 0.0, 0.0));
  float width = max(uField.x, dist * 0.0011);
  float stretch = clamp(l * uField.y, width, 1.9);
  vec3 w = p + ax * position.y * stretch * 0.5 + side * position.x * width * 0.5;
  vec3 e = smoothstep(vec3(0.5), vec3(0.36), abs(q));
  float a = uField.z * e.x * e.y * e.z * smoothstep(uField.w, uField.w + 1.4, dist) * (0.55 + 0.45 * aR.w) * uField.x / width;
  float glint = pow(max(-dot(f, uAxSun), 0.0), 6.0);
  vec3 c = axAmbient(vec3(0.0, 0.35, 0.0)) * 1.1 + uLampAir + fxHead(p) * 0.075;
  #ifdef FX_MOTES
    c = uAxSunCol * (0.1 + 0.9 * glint) * axCloudShadow(p) + axAmbient(vec3(0.0)) * 0.4;
    a *= 0.35 + glint * 1.6;
  #else
    c += uAxSunCol * 0.16 * glint;
  #endif
  vC = vec4(axTone(axFog(c, p)), a);
  vQ = position.xy;
  vAxW = w;
  gl_Position = a > 0.002 ? projectionMatrix * viewMatrix * vec4(w, 1.0) : vec4(0.0, 0.0, 2.0, 1.0);
}`

const FRAG = /* glsl */ `
varying vec4 vC;
varying vec2 vQ;
void main() {
  float a = (1.0 - vQ.x * vQ.x) * (1.0 - vQ.y * vQ.y) * vC.a;
  gl_FragColor = vec4(vC.rgb, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}`

const SPLASH_VERT = /* glsl */ `
${VERTEX_LIGHT}
${VERTEX_HEAD}
attribute vec4 aR;
uniform float uNow;
uniform vec3 uCenter, uPlaneX, uPlaneZ, uLampAir; // plane: tangents of the road along x and z
uniform vec4 uField; // extent, size, opacity, share
varying vec4 vC;
varying vec3 vQ;
void main() {
  float beat = uNow * (3.6 + aR.z * 2.2) + aR.w * 7.0;
  float turn = floor(beat);
  float t = beat - turn;
  vec2 h = fract(aR.xy + turn * vec2(0.7548777, 0.5698403));
  // positions stay fixed in the world while the window moves with the camera
  vec2 q = fract(h - uCenter.xz / uField.x) - 0.5;
  vec2 d = q * uField.x;
  vec3 p = uCenter + uPlaneX * d.x + uPlaneZ * d.y;
  vec3 f = cameraPosition - p;
  float dist = length(f);
  vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), f));
  float size = uField.y * (0.5 + t * 1.1);
  vec3 w = p + r * position.x * size + vec3(0.0, (position.y * 0.5 + 0.5) * size * 0.9, 0.0);
  float a = uField.z * (1.0 - t) * smoothstep(0.5, 0.3, max(abs(q.x), abs(q.y))) * step(aR.w, uField.w) * smoothstep(1.5, 3.0, dist);
  vC = vec4(axTone(axFog(axAmbient(vec3(0.0, 1.0, 0.0)) * 1.1 + uLampAir + fxHead(p + vec3(0.0, 0.1, 0.0)) * 0.09, p)), a);
  vQ = vec3(position.xy, t);
  vAxW = w;
  gl_Position = a > 0.003 ? projectionMatrix * viewMatrix * vec4(w, 1.0) : vec4(0.0, 0.0, 2.0, 1.0);
}`

const SPLASH_FRAG = /* glsl */ `
varying vec4 vC;
varying vec3 vQ;
void main() {
  // a low crown with a rising droplet
  float y = vQ.y * 0.5 + 0.5;
  float crown = exp(-pow((abs(vQ.x) - 0.42 - 0.2 * y) * 4.5, 2.0)) * smoothstep(0.55, 0.0, y) * 0.8;
  float drop = exp(-vQ.x * vQ.x * 60.0 - pow((y - 0.25 - vQ.z * 0.55) * 7.0, 2.0));
  float a = crown + drop + exp(-y * y * 60.0 - vQ.x * vQ.x * 3.0) * 0.6;
  a = clamp(a, 0.0, 1.0) * vC.a;
  gl_FragColor = vec4(vC.rgb, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}`

const quadGeometry = (ctx, count, seed) => {
  const { THREE } = ctx
  const rand = makeRng(seed)
  const g = ctx.own(new THREE.InstancedBufferGeometry())
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
  g.setAttribute('aR', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, rand), 4))
  g.setIndex([0, 1, 2, 0, 2, 3])
  g.instanceCount = count
  return g
}

export function createField(ctx, lighting) {
  const { THREE } = ctx
  const { tier } = ctx.quality
  const rain = lighting.rain > 0.02
  const motes = !rain && !lighting.night && tier.water > 0
  if (!rain && !motes) return null
  const count = Math.round(rain ? tier.particles * 1.5 * (0.35 + 0.65 * lighting.rain) : tier.particles * 0.16)
  const box = rain ? new THREE.Vector3(26, 15, 26) : new THREE.Vector3(26, 9, 26)
  const fall = rain ? new THREE.Vector3(1.1, -9.2, 0.7) : new THREE.Vector3(0.5, -0.05, 0.3)
  const u = {
    uBox: { value: box },
    uCenter: { value: new THREE.Vector3() },
    uShift: { value: new THREE.Vector3() },
    uRel: { value: new THREE.Vector3(0, -9, 0) },
    uLampAir: { value: new THREE.Vector3() },
    uField: { value: new THREE.Vector4(rain ? 0.0062 : 0.006, rain ? 0.034 : 0.012, 0, 0.4) }
  }
  const mesh = new THREE.Mesh(quadGeometry(ctx, count, 'field'), ctx.own(shaderMaterial(ctx, { vertex: VERT, fragment: FRAG, uniforms: u, head: true, defines: motes ? { FX_MOTES: 1 } : {}, ...BLEND })))
  mesh.name = rain ? 'rain' : 'motes'
  const all = [mesh]
  let drops = null
  const s = { uNow: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uPlaneX: { value: new THREE.Vector3(1, 0, 0) }, uPlaneZ: { value: new THREE.Vector3(0, 0, 1) }, uLampAir: u.uLampAir, uField: { value: new THREE.Vector4(30, 0.06, 0, 1) } }
  if (rain && tier.water > 0) {
    drops = new THREE.Mesh(quadGeometry(ctx, Math.round(tier.particles * 0.42), 'splash'), ctx.own(shaderMaterial(ctx, { vertex: SPLASH_VERT, fragment: SPLASH_FRAG, uniforms: s, head: true, ...BLEND })))
    drops.name = 'splashes'
    all.push(drops)
  }
  for (const m of all) {
    m.frustumCulled = false
    m.matrixAutoUpdate = false
    m.renderOrder = 950
    ctx.root.add(m)
  }
  const offset = new THREE.Vector3()
  const last = new THREE.Vector3()
  const speed = new THREE.Vector3()
  let known = false
  const wrap = v => v - Math.floor(v)
  return {
    meshes: all,
    /**
     * open: share of open sky above the camera, cabin: camera sits inside of a car,
     * plane: { x, y, z, slopeX, slopeZ } road plane in front of the camera, lamp: rgb.
     */
    update(camera, dt, now, { open, cabin, plane, lamp }) {
      const c = camera.position
      const e = camera.matrixWorld.elements
      if (dt > 0 && known) {
        const k = 1 / dt
        const vx = (c.x - last.x) * k
        const vy = (c.y - last.y) * k
        const vz = (c.z - last.z) * k
        // a camera cut must not smear the streaks
        if (vx * vx + vy * vy + vz * vz < 160 * 160) speed.lerp(offset.set(vx, vy, vz), 0.35)
      }
      last.copy(c)
      known = true
      u.uCenter.value.set(c.x - e[8] * box.x * 0.34, c.y - e[9] * box.y * 0.2, c.z - e[10] * box.z * 0.34)
      const w = u.uCenter.value
      const t = now % 4096
      u.uShift.value.set(wrap((fall.x * t - w.x) / box.x), wrap((fall.y * t - w.y) / box.y), wrap((fall.z * t - w.z) / box.z))
      u.uRel.value.copy(fall).sub(speed)
      u.uField.value.z = (rain ? 0.55 + 0.25 * lighting.rain : 0.5 * Math.min(1, 0.25 + speed.length() / 45)) * open
      u.uField.value.w = cabin ? 1.9 : 0.35
      u.uLampAir.value.set(...lamp).multiplyScalar(0.03)
      mesh.visible = u.uField.value.z > 0.01
      if (drops) {
        s.uNow.value = now % 1024
        s.uCenter.value.set(plane.x, plane.y, plane.z)
        s.uPlaneX.value.set(1, plane.slopeX, 0)
        s.uPlaneZ.value.set(0, plane.slopeZ, 1)
        s.uField.value.z = 0.5 * open
        s.uField.value.w = 0.25 + 0.75 * lighting.rain
        drops.visible = open > 0.02
      }
    }
  }
}
