// Mirror images on wet asphalt: lamps of all cars as long streaks and the bodies themselves as
// soft dark smears below them. Two draw calls, no second rendering of the scene.
import { clamp, sat, smooth } from '../core/math.js'
import { shaderMaterial } from '../core/shaderlib.js'
import { BLEND } from './glsl.js'

const HEAD = [1, 0.96, 0.88]
const TAIL = [1, 0.03, 0.015]
const LAMPS = 96
const BODIES = 12

const quad = (ctx, name, attributes, options, order) => {
  const { THREE } = ctx
  const g = ctx.own(new THREE.InstancedBufferGeometry())
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  for (const [key, array] of Object.entries(attributes)) g.setAttribute(key, new THREE.InstancedBufferAttribute(array, 4).setUsage(THREE.DynamicDrawUsage))
  g.instanceCount = 0
  const material = ctx.own(shaderMaterial(ctx, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, ...options }))
  const mesh = new THREE.Mesh(g, material)
  mesh.name = name
  mesh.frustumCulled = false
  mesh.matrixAutoUpdate = false
  mesh.renderOrder = order
  ctx.root.add(mesh)
  return {
    mesh,
    commit(n) {
      mesh.visible = n > 0
      g.instanceCount = n
      if (n) for (const key in attributes) g.attributes[key].needsUpdate = true
    }
  }
}

export function createWetMirror(ctx, lighting) {
  const { THREE } = ctx
  // the same lamps look weaker next to a bright sky, bodies weaker between many lights
  const glare = clamp((lighting.exposure / 5) ** 0.75, 0.3, 1)
  const depth = lighting.night ? 0.5 : 0.85
  const a = new Float32Array(LAMPS * 4)
  const b = new Float32Array(LAMPS * 4)
  const streaks = quad(ctx, 'streaks', { iA: a, iB: b }, { vertex: STREAK_VERT, fragment: STREAK_FRAG, polygonOffsetUnits: -6, ...BLEND }, 5)
  const c = new Float32Array(BODIES * 4)
  const d = new Float32Array(BODIES * 4)
  const e = new Float32Array(BODIES * 4)
  const bodies = quad(ctx, 'smears', { iA: c, iB: d, iC: e }, {
    vertex: BODY_VERT,
    fragment: BODY_FRAG,
    polygonOffsetUnits: -5,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.DstColorFactor,
    blendDst: THREE.ZeroFactor
  }, 3)
  let n = 0
  const lamp = (p, height, color, power) => {
    if (n >= LAMPS || power < 0.01) return
    a.set([p[0], p[1], p[2], height], n * 4)
    b.set([color[0] * power, color[1] * power, color[2] * power, 0], n * 4)
    n++
  }
  return {
    update(camera, fleet) {
      const eye = camera.position
      n = 0
      let k = 0
      for (const car of fleet.order) {
        if (!car.root.visible || car.distance > 170) continue
        const m = car.root.matrixWorld.elements
        const lift = car.state?.airborne ? 0 : 1
        const [dx, dz] = [eye.x - m[12], eye.z - m[14]]
        const away = Math.hypot(dx, dz) || 1
        // share of the front and of the flank that the viewer sees
        const face = (-m[8] * dx - m[10] * dz) / away
        const flank = Math.sqrt(Math.max(0, 1 - face * face))
        if (k < BODIES && away > 3.2 && away < 90 && lift) {
          const { width, length, height = 1.3 } = car.design
          const half = (width * Math.abs(face) + length * flank) / 2
          const reach = (length * Math.abs(face) + width * flank) / 2
          c.set([m[12], m[13], m[14], half], k * 4)
          d.set([reach, height, smooth(90, 55, away) * smooth(3.2, 6, away) * sat(car.sky * 1.5) * depth, 0], k * 4)
          const paint = car.uniforms.uBody.value
          e.set([paint.r, paint.g, paint.b, 0], k * 4)
          k++
        }
        // lamps only shine to the side they face
        if (!car.world.head[0] || !car.world.tail[0]) continue // still being built
        const front = smooth(0.05, 0.6, face) * (car.lamps ?? 1)
        const rear = smooth(0.05, 0.6, -face)
        if (front > 0) for (const h of car.world.head) lamp(h, clamp(h[1] - m[13], 0.2, 1.4), HEAD, front * 2.4 * glare)
        if (rear > 0) for (const h of car.world.tail) lamp(h, clamp(h[1] - m[13], 0.2, 1.4), TAIL, rear * (0.9 + (car.brake || 0) * 1.3) * glare)
      }
      streaks.commit(n)
      bodies.commit(k)
    }
  }
}

// a quad on the road from below the lamp towards the viewer
const STREAK_VERT = /* glsl */ `
attribute vec4 iA, iB; // lamp, height above the road | colour
varying vec4 vS; // distance from the lamp, to the camera, across, height of the lamp
varying vec4 vC; // colour, place along the streak
flat varying float vEye;
void main() {
  vec3 base = vec3(iA.x, iA.y - iA.w, iA.z);
  vec2 e = cameraPosition.xz - iA.xz;
  float D = length(e);
  e /= max(D, 1e-3);
  float eye = max(cameraPosition.y - base.y, 0.2);
  float mid = D * iA.w / (iA.w + eye);
  float to = min(D - 0.4, mid * 2.6 + 2.0);
  float x = mix(0.05, max(to, 0.1), position.y);
  float wide = 0.2 + 0.065 * x + D * 0.002;
  vec3 p = base + vec3(e.x * x - e.y * position.x * wide, 0.02, e.y * x + e.x * position.x * wide);
  vS = vec4(x, D, position.x, iA.w);
  vEye = eye;
  vC = vec4(iB.rgb, position.y);
  vAxW = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  axFar();
}`
const STREAK_FRAG = /* glsl */ `
varying vec4 vS;
varying vec4 vC;
flat varying float vEye;
void main() {
  float x = max(vS.x, 0.02), y = max(vS.y - vS.x, 0.05);
  vec4 big = texture2D(uAxNoise, vAxW.xz * 0.047 + 0.21);
  vec4 fine = texture2D(uAxNoise, vAxW.xz * 1.9);
  float el = vEye / y;
  float tilt = (vS.w / x - el) * 0.5;
  float s = 0.10 + 0.05 * big.g;
  float lobe = exp(-tilt * tilt / (s * s));
  float across = exp(-vS.z * vS.z * 5.0) * smoothstep(1.0, 0.7, abs(vS.z)) * smoothstep(1.0, 0.55, vC.w) * smoothstep(0.0, 0.08, vC.w);
  float fr = 0.02 + 0.98 * pow(1.0 - clamp(el / sqrt(1.0 + el * el), 0.0, 1.0), 5.0);
  vec3 c = vC.rgb * lobe * across * fr * (0.55 + fine.r * 0.9) * uAxWet.x;
  gl_FragColor = vec4(axTone(c * axFogT(vAxW) / uAxGrade.x), 1.0);
  #include <colorspace_fragment>
  gl_FragColor.a = 0.0;
}`

// the body hides a part of the sky that the film of water would show otherwise
const BODY_VERT = /* glsl */ `
attribute vec4 iA, iB, iC; // ground below the car, half width | half depth, height, strength | paint
varying vec4 vS; // distance from the near side, to the camera, across, half width
flat varying vec4 vP;
flat varying vec3 vB;
void main() {
  vec2 e = cameraPosition.xz - iA.xz;
  float D = length(e);
  e /= max(D, 1e-3);
  float eye = max(cameraPosition.y - iA.y, 0.2);
  float near = max(D - iB.x, 0.6);
  // from there on the reflected ray passes above the roof
  float to = min(near * iB.y / (iB.y + eye) * 1.5 + 1.0, near - 0.2);
  float x = position.y * to;
  float wide = iA.w * (1.0 - x / max(near * 1.6, 1.0)) + 0.35 + 0.1 * x;
  vec2 q = e * (iB.x * 0.8 + x);
  vec3 p = vec3(iA.x + q.x - e.y * position.x * wide, iA.y + 0.02, iA.z + q.y + e.x * position.x * wide);
  vS = vec4(x + iB.x * -0.2, near, position.x * wide, iA.w);
  vP = vec4(iC.rgb, iB.z);
  vB = vec3(eye, iB.y, 0.0);
  vAxW = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  axFar();
}`
const BODY_FRAG = /* glsl */ `
varying vec4 vS;
flat varying vec4 vP;
flat varying vec3 vB;
void main() {
  float x = max(vS.x, 0.0);
  float y = max(vS.y - x, 0.2);
  float el = vB.x / y;
  float h = el * x; // height at which the mirrored ray meets the car
  float at = vS.z * (1.0 + x / y); // and its place across
  float rough = 0.05 + 0.1 * x;
  float cover = smoothstep(vB.y + rough, vB.y - rough * 1.6, h) * smoothstep(vS.w + rough * 0.7 + 0.1, vS.w - rough * 0.9 - 0.15, abs(at));
  float nv = el / sqrt(1.0 + el * el);
  float fr = (0.02 + 0.98 * pow(1.0 - clamp(nv, 0.0, 1.0), 5.0)) * 0.72 * pow(uAxWet.x, 0.6);
  vec3 sky = axSkyColor(normalize(vec3(0.0, max(el, 0.02), 1.0)));
  // sills and tyres, painted body, glass
  vec3 c = mix(vec3(0.012), vP.rgb * 0.75, smoothstep(0.18 - rough, 0.4 + rough, h));
  c = mix(c, vec3(0.03), smoothstep(vB.y * 0.62 - rough, vB.y * 0.72 + rough, h));
  vec3 lit = c * axAmbient(vec3(0.0, 0.2, 0.98));
  vec3 road = vec3(0.045) * uAxUp;
  vec3 was = axTone(road + sky * fr), now = axTone(road * 0.9 + lit * fr);
  // the target holds display values, so the factor needs the same curve
  vec3 k = pow(clamp(now / max(was, vec3(1e-3)), 0.0, 1.0), vec3(0.4545));
  gl_FragColor = vec4(mix(vec3(1.0), k, cover * vP.a * axFogT(vAxW)), 1.0);
}`
