// Tyre marks: a ring buffer of ground quads. Every wheel lays its own strip, the oldest
// quads are overwritten, everything is one draw call.
import { shaderMaterial } from '../core/shaderlib.js'
import { BLEND } from './glsl.js'

const STRIDE = 8
const LIFT = 0.014

export function createSkids(ctx, { capacity = 900, color = [0.012, 0.012, 0.013], life = 55 } = {}) {
  const { THREE } = ctx
  const data = new Float32Array(capacity * 4 * STRIDE)
  for (let i = 0; i < capacity * 4; i++) data[i * STRIDE + 6] = -1e6
  const buffer = new THREE.InterleavedBuffer(data, STRIDE)
  buffer.setUsage(THREE.DynamicDrawUsage)
  const index = new (capacity * 4 > 65535 ? Uint32Array : Uint16Array)(capacity * 6)
  for (let i = 0; i < capacity; i++) index.set([0, 1, 3, 0, 3, 2].map(v => v + i * 4), i * 6)
  const geometry = ctx.own(new THREE.BufferGeometry())
  geometry.setAttribute('position', new THREE.InterleavedBufferAttribute(buffer, 3, 0))
  geometry.setAttribute('aMark', new THREE.InterleavedBufferAttribute(buffer, 4, 3))
  geometry.setIndex(new THREE.BufferAttribute(index, 1))
  const uniforms = { uNow: { value: 0 }, uMark: { value: new THREE.Vector4(...color, life) } }
  const material = ctx.own(
    shaderMaterial(ctx, {
      uniforms,
      ...BLEND,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -6,
      vertex: /* glsl */ `
attribute vec4 aMark; // across, strength, distance, birth
varying vec4 vMark;
void main() {
  vMark = aMark;
  vAxW = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  axFar();
}`,
      fragment: /* glsl */ `
varying vec4 vMark;
uniform float uNow;
uniform vec4 uMark;
void main() {
  float age = uNow - vMark.w;
  float a = vMark.y * (1.0 - smoothstep(uMark.w * 0.55, uMark.w, age));
  if (a <= 0.004) discard;
  float x = abs(vMark.x);
  // heavier shoulders and fine ribs of a loaded tyre
  a *= (1.0 - smoothstep(0.72, 1.0, x)) * (0.72 + 0.28 * smoothstep(0.3, 0.75, x)) * (0.82 + 0.18 * smoothstep(0.1, 0.4, abs(fract(vMark.x * 2.5) - 0.5)));
  vec4 n = texture2D(uAxNoise, vec2(vMark.x * 0.09 + vMark.z * 0.013, vMark.z * 0.19));
  a *= 0.55 + 0.8 * n.a * n.r * 1.6;
  a = clamp(a, 0.0, 0.86) * axFogT(vAxW);
  gl_FragColor = vec4(axTone(uMark.rgb), 1.0);
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}`
    })
  )
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'tyre-marks'
  mesh.frustumCulled = false
  mesh.matrixAutoUpdate = false
  mesh.visible = false
  ctx.root.add(mesh)
  let cursor = 0
  let low = capacity
  let high = -1
  let all = false
  const put = (o, x, y, z, across, strength, s, now) => {
    data[o] = x
    data[o + 1] = y + LIFT
    data[o + 2] = z
    data[o + 3] = across
    data[o + 4] = strength
    data[o + 5] = s
    data[o + 6] = now
  }
  return {
    mesh,
    uniforms,
    /** Fresh memory for one wheel. */
    track: () => ({ on: false, x: 0, y: 0, z: 0, ax: 0, az: 0, s: 0, k: 0 }),
    /** Extends the strip of a wheel to a new contact point; strength 0 ends it. */
    lay(m, x, y, z, width, strength, now) {
      if (strength <= 0.02) {
        m.on = false
        return
      }
      const dx = x - m.x
      const dz = z - m.z
      const l = Math.hypot(dx, dz)
      if (m.on && l < 0.3) return
      if (!m.on || l > 6) {
        m.on = true
        m.fresh = true
        m.x = x
        m.y = y
        m.z = z
        m.k = 0
        return
      }
      const ax = (-dz / l) * width * 0.5
      const az = (dx / l) * width * 0.5
      if (m.fresh) {
        m.ax = ax
        m.az = az
        m.fresh = false
      }
      const o = cursor * 4 * STRIDE
      put(o, m.x + m.ax, m.y, m.z + m.az, -1, m.k, m.s, now)
      put(o + STRIDE, m.x - m.ax, m.y, m.z - m.az, 1, m.k, m.s, now)
      put(o + STRIDE * 2, x + ax, y, z + az, -1, strength, m.s + l, now)
      put(o + STRIDE * 3, x - ax, y, z - az, 1, strength, m.s + l, now)
      low = Math.min(low, cursor)
      high = Math.max(high, cursor)
      if (++cursor >= capacity) {
        cursor = 0
        all = true
      }
      m.x = x
      m.y = y
      m.z = z
      m.ax = ax
      m.az = az
      m.s += l
      m.k = strength
    },
    flush(now) {
      uniforms.uNow.value = now
      if (high < 0) return
      mesh.visible = true
      if (all) buffer.addUpdateRange(0, data.length)
      else buffer.addUpdateRange(low * 4 * STRIDE, (high - low + 1) * 4 * STRIDE)
      buffer.needsUpdate = true
      low = capacity
      high = -1
      all = false
    }
  }
}
