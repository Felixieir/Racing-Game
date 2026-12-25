// Large numbers of plants and rocks. Every item exists once in a static far set (one draw
// call for everything); items close to the camera are swapped for detailed meshes through
// small dynamic instance buffers. Both sides cross fade with a dither pattern.
import { clamp } from '../core/math.js'
import { SHADOW, shaderMaterial } from '../core/shaderlib.js'
import { cellColour, foliageAtlas, impostorAtlas, plantMesh } from './flora.js'

const BIN = 32

/** Collects items { x, y, z, size, turn, kind, tint, sun, sky } into binned typed arrays. */
export class Items {
  constructor() {
    this.a = []
    this.b = []
    this.kind = []
  }
  add(x, y, z, size, turn, kind, tint = 0.5, sun = 1, sky = 1) {
    this.a.push(x, y, z, size)
    this.b.push(((turn / 6.2832) % 1) * 255, clamp(tint, 0, 1) * 255, clamp(sun, 0, 1) * 255, clamp(sky, 0, 1) * 255)
    this.kind.push(kind)
  }
  get count() {
    return this.kind.length
  }
  /** Sorts by ground bins for fast neighbourhood queries. */
  finish() {
    const n = this.count
    let x0 = Infinity
    let z0 = Infinity
    let x1 = -Infinity
    let z1 = -Infinity
    for (let i = 0; i < n; i++) {
      x0 = Math.min(x0, this.a[i * 4])
      x1 = Math.max(x1, this.a[i * 4])
      z0 = Math.min(z0, this.a[i * 4 + 2])
      z1 = Math.max(z1, this.a[i * 4 + 2])
    }
    if (!n) x0 = z0 = x1 = z1 = 0
    const nx = Math.floor((x1 - x0) / BIN) + 1
    const nz = Math.floor((z1 - z0) / BIN) + 1
    const start = new Uint32Array(nx * nz + 1)
    const bin = i => Math.floor((this.a[i * 4 + 2] - z0) / BIN) * nx + Math.floor((this.a[i * 4] - x0) / BIN)
    for (let i = 0; i < n; i++) start[bin(i) + 1]++
    for (let i = 0; i < nx * nz; i++) start[i + 1] += start[i]
    const fill = start.slice()
    const a = new Float32Array(n * 4)
    const b = new Uint8Array(n * 4)
    const kind = new Uint8Array(n)
    for (let i = 0; i < n; i++) {
      const o = fill[bin(i)]++
      for (let q = 0; q < 4; q++) {
        a[o * 4 + q] = this.a[i * 4 + q]
        b[o * 4 + q] = this.b[i * 4 + q]
      }
      kind[o] = this.kind[i]
    }
    return { count: n, a, b, kind, x0, z0, nx, nz, start }
  }
}

/** Instance buffers that follow the camera. meshes[k] shows items of kind k. */
function createNearSet(ctx, set, meshes, { radius, capacity, behind = 14, sorted = true, stride = 1.2 }) {
  const { THREE } = ctx
  const views = meshes.map(({ geometry, material, order = 25 }) => {
    const g = ctx.own(new THREE.InstancedBufferGeometry())
    for (const k in geometry.attributes) g.setAttribute(k, geometry.attributes[k])
    g.setIndex(geometry.index)
    const iA = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage)
    const iB = new THREE.InstancedBufferAttribute(new Uint8Array(capacity * 4), 4, true).setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('iA', iA)
    g.setAttribute('iB', iB)
    g.instanceCount = 0
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6)
    const mesh = new THREE.Mesh(g, material)
    mesh.frustumCulled = false
    mesh.matrixAutoUpdate = false
    mesh.renderOrder = order
    return { mesh, g, iA, iB, n: 0 }
  })
  const last = { x: 1e9, z: 0, fx: 0, fz: 0 }
  const picks = []
  return {
    meshes: views.map(v => v.mesh),
    get total() {
      return views.reduce((n, v) => n + v.n, 0)
    },
    update(camera, reach = radius) {
      const e = camera.matrixWorld.elements
      const l = Math.hypot(e[8], e[10]) || 1
      const fx = -e[8] / l
      const fz = -e[10] / l
      const { x, z } = camera.position
      if (Math.hypot(x - last.x, z - last.z) < stride && fx * last.fx + fz * last.fz > 0.998 && reach === last.reach) return
      Object.assign(last, { x, z, fx, fz, reach })
      picks.length = 0
      const i0 = Math.max(0, Math.floor((x - reach - set.x0) / BIN))
      const i1 = Math.min(set.nx - 1, Math.floor((x + reach - set.x0) / BIN))
      const j0 = Math.max(0, Math.floor((z - reach - set.z0) / BIN))
      const j1 = Math.min(set.nz - 1, Math.floor((z + reach - set.z0) / BIN))
      const r2 = reach * reach
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const q = j * set.nx + i
          for (let k = set.start[q]; k < set.start[q + 1]; k++) {
            const dx = set.a[k * 4] - x
            const dz = set.a[k * 4 + 2] - z
            const d = dx * dx + dz * dz
            if (d > r2) continue
            const f = dx * fx + dz * fz
            if (f < -behind || f * 2.4 + behind + 8 < Math.abs(dx * fz - dz * fx)) continue
            picks.push(d, k)
          }
        }
      }
      // front to back keeps overdraw low and drops the farthest ones when space runs out
      const order = []
      for (let i = 0; i < picks.length; i += 2) order.push(i)
      if (sorted) order.sort((p, q) => picks[p] - picks[q])
      for (const v of views) v.n = 0
      for (const p of order) {
        const k = picks[p + 1]
        const v = views[set.kind[k]]
        if (!v || v.n >= capacity) continue
        const n = v.n++
        for (let q = 0; q < 4; q++) {
          v.iA.array[n * 4 + q] = set.a[k * 4 + q]
          v.iB.array[n * 4 + q] = set.b[k * 4 + q]
        }
      }
      for (const v of views) {
        v.g.instanceCount = v.n
        v.mesh.visible = v.n > 0
        v.iA.needsUpdate = v.iB.needsUpdate = true
      }
    }
  }
}

/** Uploads an atlas together with its coverage preserving mip chain. */
function chainTexture(ctx, levels, srgb) {
  const t = ctx.texture(levels[0].data, levels[0].width, levels[0].height, { srgb, clamp: true, aniso: 4, mipmaps: false })
  t.mipmaps = levels
  t.minFilter = ctx.THREE.LinearMipmapLinearFilter
  return t
}

/** Leaf texture of these entries. Paint it while the world is built, later it would cost a frame. */
export const tuftAtlas = entries => foliageAtlas([...new Set(entries.map(e => e.name))])

/**
 * Grass, herbs and flowers around the camera. They take the colour of the ground they grow
 * on. entries: [{ name, seed, keep }], keep = share of the painted colour.
 */
export function createTufts(ctx, items, entries, { ground, radius = 36, capacity = 1500, tint = [1, 1, 1] }) {
  const { THREE } = ctx
  const set = items.finish()
  const atlas = tuftAtlas(entries)
  const leaves = chainTexture(ctx, atlas.levels, true)
  const uReach = { value: new THREE.Vector2(radius * 0.7, radius) }
  const shadow = ctx.shadowTaps > 0
  const near = createNearSet(
    ctx,
    set,
    entries.map(e => {
      const m = plantMesh(e.name, e.seed)
      const g = ctx.own(new THREE.BufferGeometry())
      g.setAttribute('position', new THREE.BufferAttribute(m.position, 3))
      g.setAttribute('uv', new THREE.BufferAttribute(m.uv, 2))
      g.setAttribute('aAo', new THREE.BufferAttribute(m.ao, 2))
      g.setIndex(new THREE.BufferAttribute(m.index, 1))
      const material = ctx.own(
        shaderMaterial(ctx, {
          head: true,
          uniforms: {
            uLeaves: { value: leaves },
            uReach,
            uGroundCol: { value: new THREE.Vector4(...ground.map((v, i) => v * tint[i]), e.keep ?? 0.2) },
            uCellCol: { value: new THREE.Vector3(...cellColour(atlas, e.name)) }
          },
          defines: { ...(shadow ? { AX_SHADOW: 1 } : {}), ...(ctx.canopy ? { AX_CANOPY: 1 } : {}) },
          vertex: /* glsl */ `
attribute vec4 iA, iB;
attribute vec2 aAo;
varying vec2 vUv, vShade;
varying vec4 vTone;
uniform vec2 uReach;
uniform sampler2D uAxNoise;
${shadow ? SHADOW : ''}
#ifdef AX_CANOPY
uniform sampler2D uAxCanopy;
uniform vec4 uAxCanopyP;
#endif
void main() {
  float a = iB.x * 6.2831853;
  float c = cos(a), s = sin(a);
  float d = distance(iA.xz, cameraPosition.xz);
  float grow = 1.0 - smoothstep(uReach.x, uReach.y, d);
  vec3 p = position * iA.w * vec3(1.0, (0.75 + iB.y * 0.6) * grow, 1.0);
  p.xz = mat2(c, -s, s, c) * p.xz;
  float gust = sin(uAxTime * 1.9 + iA.x * 0.23 + iA.z * 0.17) * 0.6 + sin(uAxTime * 4.3 + iA.x * 1.3) * 0.25;
  p.xz += vec2(0.09, 0.05) * gust * aAo.y * iA.w;
  vec4 w = vec4(iA.xyz + p, 1.0);
  vAxW = w.xyz;
  vUv = uv;
  vec4 macro = textureLod(uAxNoise, iA.xz * 0.0023, 0.0);
  vec4 meso = textureLod(uAxNoise, iA.xz * 0.017 + 0.3, 0.0);
  vTone.rgb = vec3((0.74 + macro.r * 0.52) * (0.86 + meso.r * 0.28)) * vec3(0.9 + iB.y * 0.25, 0.95 + iB.y * 0.12, 0.95);
  vTone.a = aAo.x;
  vShade = iB.zw;
  #ifdef AX_CANOPY
    float shade = textureLod(uAxCanopy, (iA.xz - uAxCanopyP.xy) * uAxCanopyP.z, 0.0).r;
  #else
    float shade = 1.0;
  #endif
  #ifdef AX_SHADOW
    float live = axShadow(iA.xyz + vec3(0.0, 0.25, 0.0), vec3(0.0, 1.0, 0.0));
    shade = mix(shade, live, axShEdge);
  #endif
  vShade.x *= shade;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
          fragment: /* glsl */ `
varying vec2 vUv, vShade;
varying vec4 vTone;
uniform sampler2D uLeaves;
uniform vec4 uGroundCol;
uniform vec3 uCellCol;
void main() {
  vec4 t = texture2D(uLeaves, vUv);
  float a = clamp((t.a - 0.4) / max(fwidth(t.a), 0.1) + 0.5, 0.0, 1.0);
  if (a < 0.25) discard;
  float l = dot(t.rgb, vec3(0.3, 0.5, 0.2)) / dot(uCellCol, vec3(0.3, 0.5, 0.2));
  vec3 alb = mix(uGroundCol.rgb * l, t.rgb, uGroundCol.a) * vTone.rgb;
  vec3 v = normalize(cameraPosition - vAxW);
  float s = vShade.x * axCloudShadow(vAxW);
  float back = pow(clamp(dot(-v, uAxSun), 0.0, 1.0), 4.0) * 0.8;
  float ao = vTone.a;
  vec3 c = alb * uAxSunCol * 0.31831 * s * (max(uAxSun.y, 0.12) * (0.35 + 0.75 * ao) + back * ao * vec3(1.1, 1.15, 0.6));
  c += alb * axAmbient(vec3(0.0, 1.0, 0.0)) * vShade.y * (0.4 + 0.6 * ao);
  #ifdef AX_HEAD
    for (int i = 0; i < AX_HEAD; i++) { vec3 h; float q = axHead(i, vAxW, h); if (q > 0.0005) c += alb * q * vec3(1.0, 0.95, 0.86) * 0.14 * ao; }
  #endif
  gl_FragColor = vec4(axTone(axFog(c, vAxW)), a);
  #include <colorspace_fragment>
}`,
          side: THREE.DoubleSide,
          alphaToCoverage: true
        })
      )
      return { geometry: g, material, order: 24 }
    }),
    { radius, capacity, behind: 6, sorted: false, stride: 1.6 }
  )
  for (const m of near.meshes) {
    m.name = 'tufts'
    ctx.root.add(m)
  }
  return {
    count: set.count,
    update(camera) {
      const reach = radius * ctx.quality.detail
      uReach.value.set(reach * 0.7, reach)
      near.update(camera, reach)
    },
    stats: () => near.total
  }
}

const FOLIAGE = /* glsl */ `
vec3 leafLight(vec3 w, vec3 n, vec3 albedo, float ao, vec2 vis) {
  vec3 v = normalize(cameraPosition - w);
  float s = vis.x * axCloudShadow(w);
  float d = dot(n, uAxSun);
  float wrap = clamp((d + 0.32) / 1.32, 0.0, 1.0);
  // light shining through needles and leaves against the sun
  float back = pow(clamp(dot(-v, uAxSun), 0.0, 1.0), 3.0) * 0.55 + 0.10;
  vec3 c = albedo * uAxSunCol * 0.31831 * s * (wrap * wrap * mix(0.35, 1.0, ao) + back * ao * vec3(1.15, 1.2, 0.55));
  c += albedo * axAmbient(n) * vis.y * (0.25 + 0.75 * ao);
  c += axSkyColor(reflect(-v, n)) * 0.012 * vis.y * ao;
  #ifdef AX_HEAD
    for (int i = 0; i < AX_HEAD; i++) {
      vec3 l;
      float q = axHead(i, w, l);
      if (q > 0.0005) c += albedo * q * vec3(1.0, 0.95, 0.86) * (max(dot(n, l), 0.0) * 0.25 + 0.06) * ao;
    }
  #endif
  return c;
}
// colour of one kind of plant, trunks and branches keep theirs
vec3 ownColour(vec3 t, vec3 own) { return mix(vec3(1.0), own, smoothstep(0.85, 1.05, t.g / max(t.r, 0.001))); }
float cutout(float a) { return clamp((a - 0.42) / max(fwidth(a), 0.08) + 0.5, 0.0, 1.0); }
`

/**
 * Plants from flora.js. entries: [{ name, seed, tint }] define the kinds used by the item set,
 * tint recolours one kind, for example autumn leaves.
 * Returns { update(camera), casters } where casters is a mesh for the shadow pass.
 */
export function createPlants(ctx, items, entries, { cells, radius = 62, tint = [1, 1, 1], shadows = null, capacity = 150 }) {
  const { THREE } = ctx
  const set = items.finish()
  const atlas = foliageAtlas(cells)
  const imp = impostorAtlas(entries, cells)
  const leaves = chainTexture(ctx, atlas.levels, true)
  const colour = chainTexture(ctx, imp.colour, true)
  const shape = ctx.texture(imp.shape, imp.width, imp.height, { clamp: true })
  const uFade = { value: new THREE.Vector2(radius - 14, radius - 2) }
  const uTint = { value: new THREE.Vector3(...tint) }

  const nearMaterial = (own = [1, 1, 1]) => ctx.own(
    shaderMaterial(ctx, {
      head: true,
      uniforms: { uLeaves: { value: leaves }, uFade, uTint, uOwn: { value: new THREE.Vector3(...own) } },
      vertex: /* glsl */ `
attribute vec4 iA, iB;
attribute vec2 aAo;
varying vec2 vUv, vAo;
varying vec3 vN, vC;
varying vec2 vS;
varying float vFade;
uniform vec2 uFade;
void main() {
  float a = iB.x * 6.2831853;
  float c = cos(a), s = sin(a);
  mat3 r = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
  vec3 p = r * position * iA.w * vec3(0.86 + iB.y * 0.3, 1.0, 0.86 + iB.y * 0.3);
  float sway = aAo.y * iA.w * 0.012;
  p.x += sin(uAxTime * 1.7 + iA.x * 0.31 + p.y * 0.4) * sway;
  p.z += cos(uAxTime * 1.3 + iA.z * 0.27 + p.y * 0.3) * sway;
  vec4 w = vec4(iA.xyz + p, 1.0);
  vAxW = w.xyz;
  vN = r * normal;
  vUv = uv;
  vAo = aAo;
  vS = iB.zw;
  vC = vec3(0.78 + iB.y * 0.44, 0.84 + iB.y * 0.32, 0.86 + fract(iB.y * 7.0) * 0.25);
  vFade = smoothstep(uFade.x, uFade.y, distance(iA.xz, cameraPosition.xz));
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
      fragment: /* glsl */ `
varying vec2 vUv, vAo, vS;
varying vec3 vN, vC;
varying float vFade;
uniform sampler2D uLeaves;
uniform vec3 uTint, uOwn;
${FOLIAGE}
void main() {
  vec4 t = texture2D(uLeaves, vUv);
  float a = cutout(t.a);
  if (a < 0.25 || axIGN(gl_FragCoord.xy) < vFade) discard;
  vec3 c = leafLight(vAxW, normalize(vN), t.rgb * vC * uTint * ownColour(t.rgb, uOwn), vAo.x, vS);
  gl_FragColor = vec4(axTone(axFog(c, vAxW)), a);
  #include <colorspace_fragment>
}`,
      side: THREE.DoubleSide,
      alphaToCoverage: true
    })
  )
  const plain = nearMaterial()
  const meshes = entries.map(e => {
    const m = plantMesh(e.name, e.seed)
    const g = ctx.own(new THREE.BufferGeometry())
    g.setAttribute('position', new THREE.BufferAttribute(m.position, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(m.normal, 3))
    g.setAttribute('uv', new THREE.BufferAttribute(m.uv, 2))
    g.setAttribute('aAo', new THREE.BufferAttribute(m.ao, 2))
    g.setIndex(new THREE.BufferAttribute(m.index, 1))
    return { geometry: g, material: e.tint ? nearMaterial(e.tint) : plain }
  })
  const near = createNearSet(ctx, set, meshes, { radius, capacity })
  for (const m of near.meshes) ctx.root.add(m)

  // --- far set: one camera facing card per plant ---------------------------------------------
  const quad = new Float32Array([-0.5, 0, 0.5, 0, 0.5, 1, -0.5, 1])
  const cell = new Float32Array(set.count * 4)
  const form = new Float32Array(set.count * 4) // aspect and colour of the kind
  for (let i = 0; i < set.count; i++) {
    const r = imp.rects[set.kind[i]]
    cell.set(r.slice(0, 4), i * 4)
    form[i * 4] = r[4]
    form.set(entries[set.kind[i]].tint || [1, 1, 1], i * 4 + 1)
  }
  const card = ctx.own(new THREE.InstancedBufferGeometry())
  card.setAttribute('position', new THREE.BufferAttribute(quad, 2))
  card.setIndex([0, 1, 2, 0, 2, 3])
  card.setAttribute('iA', new THREE.InstancedBufferAttribute(set.a, 4))
  card.setAttribute('iB', new THREE.InstancedBufferAttribute(set.b, 4, true))
  card.setAttribute('iCell', new THREE.InstancedBufferAttribute(cell, 4))
  card.setAttribute('iForm', new THREE.InstancedBufferAttribute(form, 4))
  card.instanceCount = set.count
  card.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6)
  const farMaterial = ctx.own(
    shaderMaterial(ctx, {
      head: true,
      uniforms: { uCard: { value: colour }, uShape: { value: shape }, uFade, uTint },
      vertex: /* glsl */ `
attribute vec4 iA, iB, iCell, iForm;
varying vec2 vUv, vS;
varying vec3 vC, vR, vF, vOwn;
varying float vFade;
uniform vec2 uFade;
void main() {
  vec3 d = cameraPosition - iA.xyz;
  float l = length(d.xz);
  vFade = smoothstep(uFade.x, uFade.y, l);
  vF = vec3(d.x / max(l, 0.01), 0.0, d.z / max(l, 0.01));
  vR = vec3(vF.z, 0.0, -vF.x);
  float flip = iB.x > 0.5 ? -1.0 : 1.0;
  vec3 p = vR * position.x * iForm.x * iA.w * (0.86 + iB.y * 0.3) + vec3(0.0, position.y * 1.02 - 0.004, 0.0) * iA.w;
  vec4 w = vec4(iA.xyz + p, 1.0);
  vAxW = w.xyz;
  vR *= flip;
  vUv = iCell.xy + vec2(position.x * flip + 0.5, position.y) * iCell.zw;
  vS = iB.zw;
  vC = vec3(0.78 + iB.y * 0.44, 0.84 + iB.y * 0.32, 0.86 + fract(iB.y * 7.0) * 0.25);
  vOwn = iForm.yzw;
  gl_Position = projectionMatrix * viewMatrix * w;
  axFar();
  if (vFade <= 0.0) gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
}`,
      fragment: /* glsl */ `
varying vec2 vUv, vS;
varying vec3 vC, vR, vF, vOwn;
varying float vFade;
uniform sampler2D uCard, uShape;
uniform vec3 uTint;
${FOLIAGE}
void main() {
  vec4 t = texture2D(uCard, vUv);
  float a = cutout(t.a);
  if (a < 0.25 || axIGN(gl_FragCoord.xy) >= vFade) discard;
  vec3 q = texture2D(uShape, vUv).rgb;
  vec2 m = q.xy * 2.0 - 1.0;
  vec3 n = normalize(vR * m.x + vec3(0.0, m.y, 0.0) + vF * sqrt(max(0.05, 1.0 - dot(m, m))));
  vec3 c = leafLight(vAxW, n, t.rgb * vC * uTint * ownColour(t.rgb, vOwn), q.z, vS);
  gl_FragColor = vec4(axTone(axFog(c, vAxW)), a);
  #include <colorspace_fragment>
}`,
      side: THREE.DoubleSide,
      alphaToCoverage: true
    })
  )
  const far = new THREE.Mesh(card, farMaterial)
  far.name = 'plants-far'
  far.frustumCulled = false
  far.matrixAutoUpdate = false
  far.renderOrder = 26
  ctx.root.add(far)

  // --- shadow casters: crossed cards for the closest plants -----------------------------------
  let casters = null
  if (shadows) {
    const cross = ctx.own(new THREE.BufferGeometry())
    cross.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0, 0, 0, -0.5, 0, 0, 0.5, 0, 1, 0.5, 0, 1, -0.5]), 3))
    cross.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1]), 2))
    cross.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7])
    casters = createNearSet(
      ctx,
      set,
      entries.map((e, k) => ({
        geometry: cross,
        material: ctx.own(
          new THREE.ShaderMaterial({
            uniforms: { uCard: { value: colour }, uCell: { value: new THREE.Vector4(...imp.rects[k].slice(0, 4)) }, uAspect: { value: imp.rects[k][4] } },
            vertexShader: `attribute vec4 iA, iB; uniform vec4 uCell; uniform float uAspect; varying vec2 vUv;
void main() { float a = iB.x * 6.2831853; float c = cos(a), s = sin(a); vec3 p = position * iA.w; p.xz *= uAspect * (0.86 + iB.y * 0.3); p.xz = mat2(c, -s, s, c) * p.xz;
vUv = uCell.xy + uv * uCell.zw; gl_Position = projectionMatrix * viewMatrix * vec4(iA.xyz + p, 1.0); }`,
            fragmentShader: 'uniform sampler2D uCard; varying vec2 vUv; void main() { if (texture2D(uCard, vUv, 1.0).a < 0.5) discard; gl_FragColor = vec4(1.0); }',
            side: THREE.DoubleSide,
            colorWrite: false
          })
        )
      })),
      { radius: shadows.range * 1.5, capacity: 220, behind: shadows.range }
    )
    for (const m of casters.meshes) {
      m.layers.set(1)
      shadows.casters.add(m)
    }
  }
  return {
    set,
    count: set.count,
    update(camera) {
      const reach = radius * ctx.quality.detail
      uFade.value.set(reach - 14 * ctx.quality.detail, reach - 1)
      near.update(camera, reach)
      casters?.update(camera)
    },
    stats: () => near.total
  }
}
