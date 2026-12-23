// A single screen filling triangle for things that happen in the lens: glare of a low sun,
// a light vignette and the tunnel vision of nitro. No render target is needed.
import { shaderMaterial } from '../core/shaderlib.js'
import { BLEND } from './glsl.js'

export function createLens(ctx, lighting) {
  const { THREE } = ctx
  const uniforms = {
    uSunS: { value: new THREE.Vector4(0, 0, 0, 1.5) }, // screen place, strength, aspect
    uLens: { value: new THREE.Vector4(0.24, 0, 0, 0) } // vignette, nitro, speed, time
  }
  const geometry = ctx.own(new THREE.BufferGeometry())
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
  const material = ctx.own(
    shaderMaterial(ctx, {
      uniforms,
      ...BLEND,
      depthTest: false,
      vertex: 'varying vec2 vP; void main() { vP = position.xy; vAxW = vec3(0.0); gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragment: /* glsl */ `
varying vec2 vP;
uniform vec4 uSunS, uLens;
void main() {
  float r = length(vP * vec2(0.82, 0.74));
  float dark = uLens.x * smoothstep(0.55, 1.25, r) + uLens.y * 0.16 * smoothstep(0.35, 1.1, r);
  vec3 add = vec3(0.0);
  if (uSunS.z > 0.002) {
    vec2 d = (vP - uSunS.xy) * vec2(uSunS.w, 1.0);
    float q = dot(d, d);
    float ray = texture2D(uAxNoise, vec2(atan(d.y, d.x) * 0.35, 0.21)).r;
    add += uAxSunCol * uSunS.z * (0.012 * exp(-q * 9.0) + 0.007 * exp(-q * 1.3) + 0.006 * ray * ray * exp(-sqrt(q) * 2.6));
    // faint reflections between the lens elements
    vec2 a = (vP + uSunS.xy * 0.42) * vec2(uSunS.w, 1.0);
    vec2 b = (vP + uSunS.xy * 0.95) * vec2(uSunS.w, 1.0);
    add += uAxSunCol * uSunS.z * (vec3(0.5, 1.0, 0.7) * 0.0035 * smoothstep(0.075, 0.06, length(a)) + vec3(0.6, 0.7, 1.0) * 0.0028 * smoothstep(0.17, 0.12, length(b)));
  }
  if (uLens.y > 0.01) {
    float an = atan(vP.y, vP.x);
    float n = texture2D(uAxNoise, vec2(an * 6.0, r * 0.09 - uLens.w * 1.3)).a * 0.5 + texture2D(uAxNoise, vec2(an * 13.0, r * 0.14 - uLens.w * 2.1)).g * 0.5;
    add += vec3(0.7, 0.85, 1.0) * smoothstep(0.6, 0.82, n) * smoothstep(0.62, 1.3, r) * uLens.y * 0.12 / uAxGrade.x;
  }
  gl_FragColor = vec4(axTone(add), 1.0);
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb, dark);
}`
    })
  )
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'lens'
  mesh.frustumCulled = false
  mesh.matrixAutoUpdate = false
  mesh.renderOrder = 1000
  ctx.root.add(mesh)
  const v = new THREE.Vector4()
  const glare = lighting.night ? 0 : (1 - lighting.overcast) * lighting.sunScale
  let open = 0
  return {
    mesh,
    uniforms,
    /** visible: share of the sun that reaches the camera. */
    update(camera, dt, now, { visible, nitro, speed }) {
      const s = ctx.u.uAxSun.value
      v.set(s.x, s.y, s.z, 0).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix)
      open += (visible - open) * (dt > 0 ? 1 - Math.exp(-dt * 7) : 1)
      const x = v.x / v.w
      const y = v.y / v.w
      const out = Math.max(Math.abs(x), Math.abs(y))
      const w = v.w > 0 ? glare * open * Math.max(0, 1 - Math.max(0, out - 0.9) / 0.55) : 0
      const p = camera.projectionMatrix.elements
      uniforms.uSunS.value.set(x, y, w, p[5] / p[0])
      uniforms.uLens.value.set(0.2 + 0.08 * speed, nitro, speed, now % 256)
    }
  }
}
