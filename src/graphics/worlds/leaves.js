// Autumn: leaves that drift through the air around the camera and lie on the road.
import { makeRng } from '../core/math.js'
import { shaderMaterial } from '../core/shaderlib.js'

const glslColours = colours => colours.map(c => `vec3(${c.map(v => v.toFixed(4)).join(', ')})`)

/**
 * One draw call of tumbling leaves in a box that follows the camera. Positions wrap around, so
 * they stay fixed in the world while the camera drives through them.
 */
export function createLeaves(ctx, { colours, count = 170, box = [52, 15, 52], wind = [0.9, 0.35], fall = 0.75, size = 0.075 }) {
  const { THREE } = ctx
  const n = Math.round(count * Math.min(1, ctx.quality.tier.particles))
  if (n < 8) return null
  const rand = makeRng('leaves')
  const g = ctx.own(new THREE.InstancedBufferGeometry())
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  g.setAttribute('iL', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, rand), 4))
  g.instanceCount = n
  const [a, b, c] = glslColours(colours)
  const material = ctx.own(
    shaderMaterial(ctx, {
      head: true,
      uniforms: { uBox: { value: new THREE.Vector4(...box, size) }, uDrift: { value: new THREE.Vector3(wind[0], -fall, wind[1]) } },
      vertex: /* glsl */ `
attribute vec4 iL;
uniform vec4 uBox;
uniform vec3 uDrift;
varying vec2 vQ;
varying vec3 vN, vCol;
void main() {
  float t = uAxTime;
  float k = iL.w * 6.2831853;
  vec3 p = iL.xyz * uBox.xyz + uDrift * t * (0.7 + 0.6 * iL.w);
  p.xz += vec2(sin(t * 1.3 + k), cos(t * 1.1 + k * 2.0)) * 0.55;
  vec3 r = mod(p - cameraPosition + uBox.xyz * 0.5, uBox.xyz) - uBox.xyz * 0.5;
  float d = length(r);
  float show = smoothstep(uBox.x * 0.5, uBox.x * 0.36, length(r.xz)) * smoothstep(1.4, 3.2, d);
  float u = t * (1.4 + 2.2 * iL.w) + k * 3.0;
  float v = t * (0.9 + 1.6 * iL.x) + k;
  vec3 x = vec3(cos(v), 0.0, sin(v));
  vec3 y = vec3(-sin(v) * sin(u), cos(u), cos(v) * sin(u));
  vec3 w = cameraPosition + r + (x * position.x + y * position.y * 0.62) * uBox.w * (0.7 + 0.6 * iL.y) * show;
  vAxW = w;
  vN = cross(x, y);
  vQ = position.xy;
  vCol = iL.z < 0.45 ? ${a} : iL.z < 0.8 ? ${b} : ${c};
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`,
      fragment: /* glsl */ `
varying vec2 vQ;
varying vec3 vN, vCol;
void main() {
  if (abs(vQ.y) > (1.0 - vQ.x * vQ.x) * (0.75 + 0.25 * vQ.x)) discard;
  vec3 n = normalize(vN);
  float d = abs(dot(n, uAxSun)) * 0.75 + 0.25;
  vec3 c = vCol * (uAxSunCol * 0.31831 * 0.6 * d * axCloudShadow(vAxW) + axAmbient(vec3(0.0, 0.6, 0.0)) * 0.8);
  #ifdef AX_HEAD
    for (int i = 0; i < AX_HEAD; i++) { vec3 h; float q = axHead(i, vAxW, h); if (q > 0.0005) c += vCol * q * vec3(1.0, 0.95, 0.86) * 0.25; }
  #endif
  c *= 1.0 - 0.35 * smoothstep(0.1, 0.0, abs(vQ.y));
  gl_FragColor = vec4(axTone(axFog(c, vAxW)), 1.0);
  #include <colorspace_fragment>
}`,
      side: THREE.DoubleSide
    })
  )
  const mesh = new THREE.Mesh(g, material)
  mesh.name = 'leaves'
  mesh.frustumCulled = false
  mesh.matrixAutoUpdate = false
  mesh.renderOrder = 26
  ctx.root.add(mesh)
  return mesh
}

/** Road marks for createRoad: leaves gather at the edges and in patches between the wheel tracks. */
export function leafLitter(ctx, half, colours, amount = 1) {
  const [a, b, c] = glslColours(colours)
  return {
    uniforms: { uLitter: { value: new ctx.THREE.Vector2(half, amount) } },
    glsl: /* glsl */ `
uniform vec2 uLitter;
void roadMarks(float s, float x, float fs, float fx, vec4 mid, inout vec3 albedo, inout float rough, inout vec3 ink, inout float paint) {
  float gap = uLitter.x - abs(x);
  float tracks = exp(-pow((abs(abs(x) - uLitter.x * 0.42) - 0.85) / 0.6, 2.0));
  float field = texture2D(uAxNoise, vAxW.xz * 0.019 + 0.6).r;
  float cover = smoothstep(2.8, 0.1, gap + (mid.g - 0.5) * 3.0) * 0.62 + smoothstep(0.5, 0.78, field) * 0.16 * (1.0 - tracks);
  cover *= uLitter.y;
  float px = max(fwidth(vAxW.x), fwidth(vAxW.z));
  float fine = 1.0 - smoothstep(0.025, 0.09, px);
  vec3 col = ${b} * 0.8;
  float on = cover * 0.32 * (1.0 - fine);
  if (fine > 0.0) {
    for (int k = 0; k < 2; k++) {
      vec2 q = vAxW.xz * (k == 0 ? 5.6 : 4.3) + float(k) * 3.7;
      vec2 id = floor(q);
      float h = texture2D(uAxNoise, (id + 0.5) / 256.0).a;
      if (h > cover) continue;
      float r = fract(h * 91.7 + dot(id, vec2(0.317, 0.713)));
      vec2 d = fract(q) - 0.5 - (vec2(r, fract(r * 7.3)) - 0.5) * 0.34;
      float t = r * 40.0;
      d = mat2(cos(t), -sin(t), sin(t), cos(t)) * d / 0.3;
      float leaf = (1.0 - d.x * d.x) * 0.62 - abs(d.y);
      float m = clamp(leaf / max(px * 14.0, 0.05) + 0.5, 0.0, 1.0) * step(abs(d.x), 1.0) * fine;
      col = mix(col, (r < 0.4 ? ${a} : r < 0.75 ? ${b} : ${c}) * (0.55 + 0.6 * fract(r * 13.1)) * (0.8 + 0.2 * smoothstep(0.0, 0.12, abs(d.y))), m);
      on = max(on, m);
    }
  }
  albedo = mix(albedo, col, on);
  rough = mix(rough, 0.8, on);
  paint *= 1.0 - on;
}`
  }
}
