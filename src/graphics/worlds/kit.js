// Static props of a world: every part goes into a spatial chunk and shares one material with
// procedural surface patterns, so hundreds of objects cost only a handful of draw calls.
import { Geo, append } from '../core/geo.js'
import { GLYPH_GLSL } from '../core/font.js'
import { shaderMaterial } from '../core/shaderlib.js'

export const SURF = {
  plain: 0, concrete: 1, stone: 2, planks: 3, shingles: 4, metal: 5, sign: 6, lamp: 7, stripes: 8, plaster: 9, glass: 10,
  tyres: 11, corrugated: 12, hedge: 13, fabric: 14, crowd: 15, windows: 16, tiles: 17, rock: 18, checker: 19
}
/** Brightness groups for lamps: strength is a uniform per channel. */
export const GLOW = { none: 0, always: 1, lamps: 2, neon: 3, blink: 4, start: 5, water: 6 }

const enc = v => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(Math.sqrt(v) * 255))
const b = v => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255))

/** Box centred at the origin whose texture coordinates are metres on every face. */
export function block(w, h, d, { bottom = false } = {}) {
  const g = new Geo(24, 36)
  const [x, y, z] = [w / 2, h / 2, d / 2]
  const face = (o, u, v, lu, lv, n) => {
    const a = g.nv
    for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) g.v(o[0] + u[0] * i * lu + v[0] * j * lv, o[1] + u[1] * i * lu + v[1] * j * lv, o[2] + u[2] * i * lu + v[2] * j * lv, n[0], n[1], n[2], i * lu, j * lv)
    g.quad(a, a + 1, a + 2, a + 3)
  }
  face([-x, -y, z], [1, 0, 0], [0, 1, 0], w, h, [0, 0, 1])
  face([x, -y, -z], [-1, 0, 0], [0, 1, 0], w, h, [0, 0, -1])
  face([x, -y, z], [0, 0, -1], [0, 1, 0], d, h, [1, 0, 0])
  face([-x, -y, -z], [0, 0, 1], [0, 1, 0], d, h, [-1, 0, 0])
  face([-x, y, z], [1, 0, 0], [0, 0, -1], w, d, [0, 1, 0])
  if (bottom) face([-x, -y, -z], [1, 0, 0], [0, 0, 1], w, d, [0, -1, 0])
  return g
}

/** Gable roof prism: ridge along z, eaves overhang included in w and d. */
export function gable(w, rise, d, thick = 0.22) {
  const g = new Geo(40, 60)
  const x = w / 2
  const z = d / 2
  const l = Math.hypot(x, rise)
  const nx = rise / l
  const ny = x / l
  for (const s of [1, -1]) {
    const a = g.nv
    g.v(s * x, 0, s * z, s * nx, ny, 0, 0, 0)
    g.v(s * x, 0, -s * z, s * nx, ny, 0, d, 0)
    g.v(0, rise, -s * z, s * nx, ny, 0, d, l)
    g.v(0, rise, s * z, s * nx, ny, 0, 0, l)
    g.quad(a, a + 1, a + 2, a + 3)
    // underside and edge
    const b = g.nv
    g.v(s * x, -thick, s * z, -s * nx, -ny, 0, 0, 0)
    g.v(s * x, -thick, -s * z, -s * nx, -ny, 0, d, 0)
    g.v(0, rise - thick, -s * z, -s * nx, -ny, 0, d, l)
    g.v(0, rise - thick, s * z, -s * nx, -ny, 0, 0, l)
    g.quad(b, b + 3, b + 2, b + 1)
    const e = g.nv
    g.v(s * x, 0, s * z, s, 0, 0, 0, thick)
    g.v(s * x, -thick, s * z, s, 0, 0, 0, 0)
    g.v(s * x, -thick, -s * z, s, 0, 0, d, 0)
    g.v(s * x, 0, -s * z, s, 0, 0, d, thick)
    g.quad(e, e + 1, e + 2, e + 3)
  }
  for (const s of [1, -1]) {
    const a = g.nv
    for (const [px, py] of [[-x, 0], [0, rise], [x, 0], [x, -thick], [0, rise - thick], [-x, -thick]]) g.v(px, py, s * z, 0, 0, s, px, py)
    if (s > 0) {
      g.quad(a, a + 5, a + 4, a + 1)
      g.quad(a + 1, a + 4, a + 3, a + 2)
    } else {
      g.quad(a, a + 1, a + 4, a + 5)
      g.quad(a + 1, a + 2, a + 3, a + 4)
    }
  }
  return g
}

/** Vertical triangle under a gable, facing +z. */
export function gableWall(w, rise) {
  const g = new Geo(3, 3)
  g.v(-w / 2, 0, 0, 0, 0, 1, 0, 0)
  g.v(w / 2, 0, 0, 0, 0, 1, w, 0)
  g.v(0, rise, 0, 0, 0, 1, w / 2, rise)
  g.tri(0, 1, 2)
  return g
}

class Chunk {
  constructor() {
    this.geo = new Geo(2048, 6144)
    this.runs = []
  }
}

/**
 * extend adds patterns and lights of one world to its copy of the shader:
 * { uniforms, defines, pars, surf: else-if branches with ids from 32, extra: irradiance expression }
 */
export function createKit(ctx, { light, signs = null, cell = 128, lampColor = [1, 0.8, 0.55], extend = null } = {}) {
  const { THREE } = ctx
  const chunks = new Map()
  const vis = [1, 1]
  const kit = {
    triangles: 0,
    /** style: { color, rough, metal, surf, glow, alpha }. matrix: 3x4 from geo.js (M). */
    add(geo, style, matrix = null, visibility = null) {
      if (!geo || !geo.ni) return kit
      let x
      let y
      let z
      if (matrix) [x, y, z] = [matrix[3], matrix[7], matrix[11]]
      else {
        const m = Math.floor(geo.nv / 2) * 3
        ;[x, y, z] = [geo.pos[m], geo.pos[m + 1], geo.pos[m + 2]]
      }
      const key = Math.floor(x / cell) + ':' + Math.floor(z / cell)
      let c = chunks.get(key)
      if (!c) chunks.set(key, (c = new Chunk()))
      const from = c.geo.nv
      append(c.geo, geo, matrix)
      const v = visibility || (light ? light(x, y, z, vis) : vis)
      c.runs.push([from, c.geo.nv, style, b(v[0]), b(v[1])])
      return kit
    },
    /** Uploads all chunks. Returns the created meshes. */
    finish(material = kit.material, moving = false) {
      const list = []
      for (const c of chunks.values()) {
        const { geo } = c
        const n = geo.nv
        const color = new Uint8Array(n * 4)
        const mat = new Uint8Array(n * 4)
        const vs = new Uint8Array(n * 4)
        for (const [from, to, s, sun, sky] of c.runs) {
          const k = s.color || [0.5, 0.5, 0.5]
          const px = [enc(k[0]), enc(k[1]), enc(k[2]), b(s.alpha ?? 1)]
          const mx = [b(s.rough ?? 0.75), b(s.metal ?? 0), s.glow || 0, s.surf || 0]
          const vx = [sun, sky, 0, 0]
          for (let i = from; i < to; i++) {
            color.set(px, i * 4)
            mat.set(mx, i * 4)
            vs.set(vx, i * 4)
          }
        }
        const nor = new Int16Array(n * 4)
        for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) nor[i * 4 + k] = Math.round(geo.nor[i * 3 + k] * 32767)
        const g = ctx.own(new THREE.BufferGeometry())
        g.setAttribute('position', new THREE.BufferAttribute(geo.pos.slice(0, n * 3), 3))
        g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true))
        g.setAttribute('uv', new THREE.BufferAttribute(geo.uv.slice(0, n * 2), 2))
        g.setAttribute('aColor', new THREE.BufferAttribute(color, 4, true))
        g.setAttribute('aMat', new THREE.BufferAttribute(mat, 4, false))
        g.setAttribute('aVis', new THREE.BufferAttribute(vs, 4, true))
        g.setIndex(new THREE.BufferAttribute(n < 65536 ? Uint16Array.from(geo.idx.subarray(0, geo.ni)) : geo.idx.slice(0, geo.ni), 1))
        g.computeBoundingSphere()
        const mesh = new THREE.Mesh(g, material)
        mesh.name = 'props'
        mesh.matrixAutoUpdate = moving
        mesh.renderOrder = 15
        ctx.root.add(mesh)
        list.push(mesh)
        kit.triangles += geo.ni / 3
      }
      chunks.clear()
      return list
    }
  }
  /** One mesh of its own for an object that moves; build receives a kit with add(). */
  kit.moving = build => {
    const saved = [...chunks]
    chunks.clear()
    const add = kit.add
    // a single chunk regardless of extent
    kit.add = (geo, style, matrix = null, visibility = [1, 1]) => {
      if (!chunks.size) chunks.set('m', new Chunk())
      const c = chunks.get('m')
      const from = c.geo.nv
      append(c.geo, geo, matrix)
      c.runs.push([from, c.geo.nv, style, b(visibility[0]), b(visibility[1])])
      return kit
    }
    build(kit)
    const [mesh] = kit.finish(kit.material, true)
    kit.add = add
    for (const [k, c] of saved) chunks.set(k, c)
    return mesh
  }
  const uGlow = { value: [0, 1, 1, 1, 1, 1, 1, 1] }
  const uStart = { value: new THREE.Vector4(0, 0, 0, 0) }
  kit.glow = uGlow.value
  kit.startLights = uStart.value
  const signTexture = signs ? ctx.texture(signs.flipped(), signs.width, signs.height, { srgb: true, clamp: true, aniso: Math.min(8, ctx.quality.tier.aniso) }) : null
  kit.uniforms = { uSigns: { value: signTexture }, uGlow, uStart, uLampCol: { value: new THREE.Vector3(...lampColor) }, ...extend?.uniforms }
  kit.material = ctx.own(
    shaderMaterial(ctx, {
      surface: true,
      shadow: true,
      head: true,
      uniforms: kit.uniforms,
      defines: { ...(signTexture ? { SIGNS: 1 } : {}), ...(ctx.quality.tier.shadowTaps > 1 ? { FINE: 1 } : {}), ...extend?.defines },
      vertex: KIT_VERT,
      fragment: extend ? extended(extend) : KIT_FRAG
    })
  )
  return kit
}

const KIT_VERT = /* glsl */ `
attribute vec4 aColor, aMat, aVis;
varying vec4 vCol, vMat;
varying vec2 vVis, vUv;
varying vec3 vN;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vAxW = w.xyz;
  vCol = aColor;
  vMat = vec4(aMat.x / 255.0, aMat.y / 255.0, aMat.z + 0.1, aMat.w + 0.1);
  vVis = aVis.xy;
  vUv = uv;
  vN = mat3(modelMatrix) * normal;
  gl_Position = projectionMatrix * viewMatrix * w;
  axFar();
}`

const KIT_FRAG = /* glsl */ `
varying vec4 vCol, vMat;
varying vec2 vVis, vUv;
varying vec3 vN;
uniform float uGlow[8];
uniform vec4 uStart;
uniform vec3 uLampCol;
#ifdef SIGNS
uniform sampler2D uSigns;
#endif
float h21(vec2 p) { return texture2D(uAxNoise, (floor(p) + 0.5) / 256.0).a; }
float h21b(vec2 p) { return texture2D(uAxNoise, (floor(p) * vec2(3.0, 5.0) + 0.5) / 256.0).a; }
// joint mask of a running bond: x distance to the joint in metres, yz cell id
vec3 bond(vec2 uv, vec2 size, float shift) {
  float row = floor(uv.y / size.y);
  float off = shift > 0.0 ? shift * mod(row, 2.0) * size.x : (h21(vec2(row, 7.0)) - 0.5) * size.x * 2.0;
  vec2 q = vec2(uv.x + off, uv.y);
  vec2 id = vec2(floor(q.x / size.x), row);
  vec2 f = abs(fract(q / size) - 0.5) * size;
  vec2 d = size * 0.5 - f;
  return vec3(min(d.x, d.y), id);
}
void main() {
  int surf = int(vMat.w);
  int glow = int(vMat.z);
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 albedo = vCol.rgb * vCol.rgb;
  float rough = vMat.x, metal = vMat.y;
  float dist = length(vAxW - cameraPosition);
  vec2 uv = vUv;
  vec2 fw = fwidth(uv);
  float px = max(max(fw.x, fw.y), 1e-4);
  vec4 grime = texture2D(uAxNoise, uv * 0.043 + vAxW.xz * 0.0021);
  vec3 bump = vec3(0.0);
  vec3 glowCol = vec3(0.0);
  float ao = 1.0;
  float alpha = 1.0;
  vec3 T = normalize(abs(N.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : cross(vec3(0.0, 1.0, 0.0), N));
  vec3 B = cross(N, T);
  if (surf == ${SURF.concrete}) {
    vec4 f = texture2D(uAxNoise, uv * 0.31);
    albedo *= 0.72 + grime.r * 0.45 + (f.r - 0.5) * 0.25;
    float seam = min(abs(fract(uv.x / 3.0) - 0.5) * 3.0, abs(fract(uv.y / 1.5) - 0.5) * 1.5);
    albedo *= 1.0 - 0.35 * (1.0 - smoothstep(0.012, 0.02 + px, seam)) * (1.0 - smoothstep(0.03, 0.12, px));
    // rain streaks
    albedo *= 1.0 - 0.28 * smoothstep(0.5, 0.8, texture2D(uAxNoise, vec2(uv.x * 0.21, uv.y * 0.012)).r) * step(abs(N.y), 0.5);
    bump = vec3(f.r - 0.5, f.g - 0.5, 0.0) * 0.12;
  } else if (surf == ${SURF.stone}) {
    vec2 w = uv + (texture2D(uAxNoise, uv * 0.35).rg - 0.5) * 0.16;
    vec3 q = bond(w, vec2(0.62, 0.3), 0.0);
    vec3 q2 = bond(w + 3.1, vec2(0.34, 0.15), 0.0);
    bool small = h21b(q.yz) > 0.72;
    vec3 u = small ? q2 : q;
    // courses stay visible for longer than single stones when seen at a flat angle
    float blur = smoothstep(0.16, 0.7, fw.x) ;
    float gone = smoothstep(0.07, 0.24, fw.y);
    float course = abs(fract(w.y / 0.3) - 0.5) * 0.3;
    float joint = mix(u.x, 0.15 - course, blur);
    float j = mix(smoothstep(0.004, 0.03 + min(px, 0.05) * 0.5, joint), 0.86, max(gone, blur * 0.5));
    float tone = mix(h21(u.yz + 11.0), h21(vec2(floor(w.y / 0.3), floor(w.x / 6.0))) * 0.5 + 0.25, blur);
    vec4 f = texture2D(uAxNoise, uv * 0.9);
    albedo *= (0.6 + tone * 0.7) * (0.75 + f.r * 0.5) * mix(vec3(1.0), vec3(1.08, 1.0, 0.9), fract(tone * 7.0));
    albedo = mix(vec3(0.12, 0.112, 0.1), albedo, j);
    // moss and lichen in patches
    albedo = mix(albedo, vec3(0.075, 0.08, 0.04), smoothstep(0.62, 0.82, grime.g) * 0.4);
    ao = 0.6 + 0.4 * j;
    bump = vec3(f.r - 0.5, f.g - 0.5, 0.0) * 0.5 * j;
    rough = 0.92;
  } else if (surf == ${SURF.planks} || surf == ${SURF.corrugated}) {
    bool cor = surf == ${SURF.corrugated};
    float w = cor ? 0.09 : 0.17;
    float k = uv.x / w;
    float id = floor(k), fr = fract(k);
    float far_ = smoothstep(0.03, 0.12, px);
    if (cor) {
      bump = vec3(cos(fr * 6.2832) * 0.55 * (1.0 - far_), 0.0, 0.0);
      albedo *= 0.8 + grime.r * 0.35;
    } else {
      vec4 g = texture2D(uAxNoise, vec2(uv.x * 2.3 + id * 0.37, uv.y * 0.11));
      albedo *= mix(0.62 + h21(vec2(id, 3.0)) * 0.6, 0.92, far_) * (0.7 + g.r * 0.6);
      float gap = smoothstep(0.0, 0.05 + px * 3.0, min(fr, 1.0 - fr));
      ao = mix(0.4 + 0.6 * gap, 0.9, far_);
      bump = vec3((g.r - 0.5) * 0.4, 0.0, 0.0);
    }
  } else if (surf == ${SURF.shingles} || surf == ${SURF.tiles}) {
    vec3 q = bond(uv, surf == ${SURF.shingles} ? vec2(0.22, 0.17) : vec2(0.3, 0.3), surf == ${SURF.shingles} ? 0.5 : 1.0);
    float far_ = smoothstep(0.04, 0.16, px);
    float row = fract(uv.y / 0.17);
    albedo *= mix(0.6 + h21(q.yz) * 0.7, 0.95, far_) * (0.8 + grime.r * 0.4);
    ao = mix(smoothstep(0.0, 0.035 + px, q.x) * 0.5 + 0.5, 0.88, far_);
    if (surf == ${SURF.shingles}) bump = vec3(0.0, mix(0.35, 0.0, far_) * (1.0 - row), 0.0);
  } else if (surf == ${SURF.metal}) {
    vec4 f = texture2D(uAxNoise, uv * 0.7);
    albedo *= 0.8 + f.b * 0.3;
    rough = clamp(rough + (grime.r - 0.5) * 0.3, 0.12, 1.0);
    // rust runs from the seams
    float ru = smoothstep(0.62, 0.82, grime.g) * (1.0 - metal * 0.4);
    albedo = mix(albedo, vec3(0.11, 0.045, 0.018), ru * 0.35);
  } else if (surf == ${SURF.sign}) {
    #ifdef SIGNS
      vec4 t = texture2D(uSigns, uv);
      if (t.a < 0.4) discard;
      albedo = t.rgb;
      rough = 0.42;
      if (glow > 0) glowCol = t.rgb * uGlow[glow] * vCol.a * 2.0;
      // retroreflective sheeting
      #ifdef AX_HEAD
        else for (int i = 0; i < AX_HEAD; i++) { vec3 l; float q = axHead(i, vAxW, l); glowCol += t.rgb * q * 0.06; }
      #endif
    #endif
  } else if (surf == ${SURF.stripes}) {
    float far_ = smoothstep(0.4, 1.0, px);
    float k = clamp((0.5 - abs(fract(uv.x) - 0.5) * 2.0) / max(fw.x * 2.0, 1e-3) + 0.5, 0.0, 1.0);
    albedo = mix(albedo, vec3(0.62), mix(k, 0.5, far_));
    albedo *= 0.8 + grime.r * 0.3;
  } else if (surf == ${SURF.plaster}) {
    vec4 f = texture2D(uAxNoise, uv * 1.3);
    albedo *= 0.84 + grime.r * 0.2 + (f.r - 0.5) * 0.12;
    bump = vec3(f.r - 0.5, f.g - 0.5, 0.0) * 0.18;
  } else if (surf == ${SURF.glass}) {
    rough = 0.06;
    albedo *= 0.3;
    metal = 0.22;
    if (glow > 0) {
      float on = step(0.35, h21(floor(uv) + floor(vAxW.xz * 0.05)));
      glowCol = mix(vec3(1.0, 0.62, 0.28), vec3(1.0, 0.8, 0.5), h21(uv + 3.0)) * uGlow[glow] * vCol.a * on * (0.5 + 0.6 * texture2D(uAxNoise, uv * 0.4).r);
    }
  } else if (surf == ${SURF.tyres}) {
    float row = abs(fract(uv.y / 0.22) - 0.5) * 2.0;
    albedo *= 0.7 + 0.5 * texture2D(uAxNoise, uv * 1.7).r;
    ao = 0.35 + 0.65 * smoothstep(1.0, 0.55, row);
    bump = vec3(0.0, (fract(uv.y / 0.22) - 0.5) * 1.6, 0.0);
  } else if (surf == ${SURF.hedge}) {
    vec4 f = texture2D(uAxNoise, uv * 0.8);
    vec4 g = texture2D(uAxNoise, uv * 2.9);
    float k = f.r * 0.6 + g.b * 0.5;
    albedo *= 0.35 + k * 1.2;
    bump = vec3(f.r - 0.5, f.g - 0.5, 0.0) * 1.6;
    rough = 1.0;
  } else if (surf == ${SURF.fabric}) {
    float fold = sin(uv.x * 9.0 + sin(uv.y * 2.0 + uAxTime * 1.8) * 0.8 + uAxTime * 1.2);
    bump = vec3(fold * 0.22, 0.0, 0.0);
    albedo *= 0.9 + fold * 0.08;
  } else if (surf == ${SURF.crowd}) {
    // spectators: one person per cell with head, shirt and a little movement
    vec2 q = uv * vec2(1.9, 1.25);
    vec2 id = floor(q);
    vec4 h = texture2D(uAxNoise, (id * vec2(3.0, 7.0) + 0.5) / 256.0);
    float jump = abs(sin(uAxTime * (2.0 + h.a * 3.0) + h.a * 40.0)) * step(0.62, h.a) * 0.12;
    vec2 f = fract(q) - vec2(0.5, 0.0) - vec2((h.a - 0.5) * 0.25, jump);
    float body = step(abs(f.x), 0.30 - smoothstep(0.35, 0.62, f.y) * 0.16) * step(f.y, 0.62);
    float head = step(length((f - vec2(0.0, 0.74)) * vec2(1.0, 0.72)), 0.12);
    vec3 shirt = 0.5 + 0.5 * cos(6.2831 * (h.a * 3.0 + vec3(0.0, 0.33, 0.67)));
    shirt = mix(shirt * shirt, vec3(0.6), step(0.7, fract(h.a * 13.0)));
    vec3 c = vec3(0.03);
    c = mix(c, shirt * 0.55, body);
    c = mix(c, mix(vec3(0.5, 0.3, 0.2), vec3(0.16, 0.08, 0.05), fract(h.a * 29.0)), head);
    float empty = step(h.a, 0.08);
    float far_ = smoothstep(0.2, 0.6, px);
    albedo = mix(mix(c, vec3(0.05), empty), vec3(0.17, 0.15, 0.15) * (0.7 + h.a * 0.6), far_);
    rough = 0.95;
  } else if (surf == ${SURF.windows}) {
    // facade grid: uv in metres, colour is the wall
    vec2 g = vec2(2.4, 3.1);
    vec2 id = floor(uv / g);
    vec2 f = fract(uv / g);
    vec2 a = smoothstep(vec2(0.0), max(fw / g, 0.002), f - vec2(0.16, 0.2)) * smoothstep(vec2(0.0), max(fw / g, 0.002), vec2(0.84, 0.86) - f);
    float win = a.x * a.y;
    albedo *= 0.85 + grime.r * 0.25;
    float hh = h21(id + 17.0);
    albedo = mix(albedo, vec3(0.012, 0.016, 0.022), win);
    rough = mix(rough, 0.07, win);
    metal = mix(metal, 0.16, win);
    glowCol = win * step(1.0 - vCol.a, hh) * mix(vec3(1.0, 0.64, 0.3), vec3(0.75, 0.88, 1.0), step(0.75, fract(hh * 17.0))) * uGlow[glow] * (0.35 + 0.65 * fract(hh * 7.0));
  } else if (surf == ${SURF.checker}) {
    vec2 k = floor(uv);
    float c = mod(k.x + k.y, 2.0);
    albedo = mix(vec3(0.02), vec3(0.66), mix(c, 0.5, smoothstep(0.4, 1.2, px)));
  } else if (surf == ${SURF.rock}) {
    vec4 f = texture2D(uAxNoise, uv * 0.12);
    vec4 g = texture2D(uAxNoise, uv * 0.61);
    albedo *= 0.55 + f.r * 0.6 + (g.r - 0.5) * 0.5;
    bump = vec3(f.r - 0.5 + (g.r - 0.5) * 0.8, f.g - 0.5 + (g.g - 0.5) * 0.8, 0.0) * 1.5;
    ao = 0.6 + 0.4 * smoothstep(0.3, 0.6, g.r);
  } /* more patterns */ else albedo *= 0.88 + grime.r * 0.2;
  if (surf == ${SURF.lamp}) {
    glowCol = vCol.rgb * vCol.rgb * uGlow[glow] * vCol.a * 8.0;
    albedo *= 0.25;
  }
  if (glow == ${GLOW.start}) {
    // starting lights: uv.x holds the lamp index
    float on = step(uv.x + 0.5, uStart.x) * uStart.y;
    glowCol = vec3(1.0, 0.012, 0.004) * on * 1.7 + vec3(0.02, 1.0, 0.16) * uStart.z * 1.6 * step(uv.x + 0.5, 90.0);
    albedo = vec3(0.03);
  }
  vec3 n = normalize(N + (T * bump.x + B * bump.y) * (1.0 / (1.0 + dist * 0.02)));
  float wet = uAxWet.x * clamp(vVis.y * 2.0 - 0.6, 0.0, 1.0);
  albedo *= 1.0 - wet * 0.32 * (1.0 - metal);
  rough = mix(rough, rough * 0.55, wet);
  float spec = mix(0.04, dot(albedo, vec3(0.333)) * 0.9 + 0.08, metal);
  vec3 c = axShade(vAxW, n, albedo * (1.0 - metal * 0.75), clamp(rough, 0.05, 1.0), spec, vec2(vVis.x, vVis.y * ao), vec3(0.0) /* extra */);
  c += glowCol / uAxGrade.x;
  gl_FragColor = vec4(axTone(axFog(c, vAxW)), alpha);
  #include <colorspace_fragment>
}`

const extended = ({ pars = '', surf = '', extra = '' }) =>
  KIT_FRAG.replace('void main() {', () => pars + '\nvoid main() {')
    .replace('/* more patterns */', () => surf)
    .replace('vec3(0.0) /* extra */', () => extra || 'vec3(0.0)')
