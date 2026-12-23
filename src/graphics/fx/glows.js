// Lens glow around lamps. Sprites sit slightly in front of the lamp, so walls and cars hide
// them through the ordinary depth test, and they keep a minimum size so that lamps stay
// visible as points far down the road.
import { shaderMaterial } from '../core/shaderlib.js'
import { BLEND, VERTEX_LIGHT } from './glsl.js'

const VERT = /* glsl */ `
${VERTEX_LIGHT}
attribute vec4 aG; // place, radius
attribute vec4 aH; // colour (display referred radiance), streak
varying vec4 vH;
varying vec2 vQ;
void main() {
  vec3 f = cameraPosition - aG.xyz;
  float dist = length(f);
  f /= max(dist, 1e-3);
  vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), f) + vec3(1e-4, 0.0, 0.0));
  vec3 u = cross(f, r);
  float size = max(aG.w, dist * 0.0052);
  float dim = aG.w / size;
  vec3 w = aG.xyz + f * min(0.35, dist * 0.2) + (r * position.x * (1.0 + aH.w * 1.6) + u * position.y) * size;
  vH = vec4(aH.rgb * mix(1.0, dim, 0.55) * mix(axFogT(w), 1.0, 0.12) * smoothstep(0.4, 2.2, dist), aH.w);
  vQ = position.xy;
  vAxW = w;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
  axFar();
}`

const FRAG = /* glsl */ `
varying vec4 vH;
varying vec2 vQ;
void main() {
  vec2 q = vec2(vQ.x * (1.0 + vH.w * 1.6), vQ.y);
  float r = length(q);
  float k = max(1.0 - r, 0.0);
  float a = exp(-r * r * 38.0) * 1.1 + k * k * k * 0.32;
  if (vH.w > 0.0) a += exp(-abs(q.y) * 34.0) * pow(1.0 - abs(vQ.x), 3.0) * vH.w * 0.6;
  gl_FragColor = vec4(axTone(vH.rgb * a / uAxGrade.x), 1.0);
  #include <colorspace_fragment>
  gl_FragColor.a = 0.0;
}`

export function createGlows(ctx, capacity) {
  const { THREE } = ctx
  const geometry = ctx.own(new THREE.InstancedBufferGeometry())
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  const buffer = new THREE.InstancedInterleavedBuffer(new Float32Array(capacity * 8), 8, 1)
  buffer.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('aG', new THREE.InterleavedBufferAttribute(buffer, 4, 0))
  geometry.setAttribute('aH', new THREE.InterleavedBufferAttribute(buffer, 4, 4))
  geometry.instanceCount = 0
  const material = ctx.own(shaderMaterial(ctx, { vertex: VERT, fragment: FRAG, ...BLEND }))
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'glows'
  mesh.frustumCulled = false
  mesh.matrixAutoUpdate = false
  mesh.renderOrder = 980
  mesh.visible = false
  ctx.root.add(mesh)
  let n = 0
  return {
    mesh,
    begin() {
      n = 0
    },
    add(x, y, z, radius, r, g, b, streak = 0) {
      if (n >= capacity || r + g + b < 0.004) return
      const a = buffer.array
      const o = n++ * 8
      a[o] = x
      a[o + 1] = y
      a[o + 2] = z
      a[o + 3] = radius
      a[o + 4] = r
      a[o + 5] = g
      a[o + 6] = b
      a[o + 7] = streak
    },
    end() {
      mesh.visible = n > 0
      geometry.instanceCount = n
      if (n) buffer.needsUpdate = true
    }
  }
}

/** Fixed lights of a world, for example street lamps: [{ x, y, z, radius, color, streak }]. */
export function createHalos(ctx, list) {
  if (!list.length) return null
  const g = createGlows(ctx, list.length)
  g.begin()
  for (const l of list) g.add(l.x, l.y, l.z, l.radius ?? 0.8, l.color[0], l.color[1], l.color[2], l.streak ?? 0)
  g.end()
  g.mesh.name = 'halos'
  return g.mesh
}
