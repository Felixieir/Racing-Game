// Road tunnels: tiled tube with walkways, two rows of luminaires, signs and jet fans, plus a
// masonry portal block on each side that closes the cut in the landscape.
import { box, extrude, Geo, lathe, M } from '../core/geo.js'
import { clamp, lerp, smooth } from '../core/math.js'
import { shaderMaterial } from '../core/shaderlib.js'
import { block, GLOW, SURF } from './kit.js'
import { face } from './props.js'
import { sweep } from './verge.js'

export const TUNNEL = { wall: 1.3, spring: 3.4, crown: 8.4, period: 12, lampHeight: 7.35, lampLateral: 3.6 }

/** Picks a straight enough section for a tunnel, away from start and the given stations. */
export function findTunnel(path, { avoid = [], shapes = [[150, 130], [120, 120], [150, 95], [120, 92], [95, 85]] } = {}) {
  if (path.length < 900 || path.half > 12) return null
  const gapTo = (a, b) => {
    const d = Math.abs(a - b)
    return path.closed ? Math.min(d, path.length - d) : d
  }
  const p = {}
  for (const [L, radius] of shapes) {
    let best = null
    for (let a = 240; a + L < path.length - 220; a += 10) {
      const mid = a + L / 2
      if (avoid.some(s => gapTo(mid, s) < L / 2 + 170)) continue
      if (path.ramps.some(r => r.start < a + L + 80 && r.end > a - 80)) continue
      if (path.obstacles.some(o => gapTo(path.project(o.x, o.z).s, mid) < L / 2 + 20)) continue
      let turn = 0
      let worst = 0
      for (let s = a - 8; s <= a + L + 8; s += 8) {
        const c = Math.abs(path.bend(s, 24))
        turn += c
        worst = Math.max(worst, c)
      }
      if (worst > 1 / radius) continue
      // other legs of the course must not run through the hill
      path.at(mid, p)
      let clear = true
      for (let s = 0; s < path.length; s += 20) {
        if (gapTo(s, mid) < L / 2 + 120) continue
        const q = path.at(s, {})
        if (Math.hypot(q.x - p.x, q.z - p.z) < L / 2 + 64) clear = false
      }
      if (!clear) continue
      const score = -turn * 40 + Math.min(1, gapTo(mid, 0) / 500)
      if (!best || score > best.score) best = { score, start: a, end: a + L }
    }
    if (best) return best
  }
  return null
}

/** Wooded hill above a tunnel for use in relief functions: returns [height, weight]. */
export function tunnelHill(path, t, { height = 30, side = 74, ends = 42 } = {}) {
  const p = path.at((t.start + t.end) / 2, {})
  const L = (t.end - t.start) / 2
  return (x, z, noise) => {
    const dx = x - p.x
    const dz = z - p.z
    const u = dx * p.fx + dz * p.fz
    const v = dx * p.rx + dz * p.rz
    const r = Math.hypot(u / (L + ends), v / side)
    if (r >= 1) return [0, 0]
    return [p.y + height + (noise(x / 90, z / 90) - 0.5) * 14, smooth(1, 0.42, r)]
  }
}

/** Half profile of the tube from the road edge up to the crown: [lateral, height]. */
function profile(half, extra = 0) {
  const w = half + TUNNEL.wall + extra
  const list = [[w, 0]]
  for (const h of [1.2, 2.4, TUNNEL.spring]) list.push([w, h])
  for (let i = 1; i <= 9; i++) {
    const a = (i / 9) * Math.PI * 0.5
    list.push([w * Math.cos(a) ** 0.82, TUNNEL.spring + (TUNNEL.crown + extra - TUNNEL.spring) * Math.sin(a) ** 0.92])
  }
  return list
}

export function createTunnel(ctx, land, kit, t, { power = 1, stone = [0.27, 0.25, 0.22], accent = [0.55, 0.03, 0.03] } = {}) {
  const { THREE } = ctx
  const { path } = land
  const { half } = path
  const right = profile(half)
  const ring = [...right, ...right.slice(0, -1).reverse().map(([x, y]) => [-x, y])]
  const m = ring.length
  const step = 4
  const n = Math.round((t.end - t.start) / step)
  const g = new Geo((n + 1) * m, n * m * 6)
  const local = []
  const p = {}
  // normals point inwards
  const nr = ring.map((_, i) => {
    const a = ring[Math.max(0, i - 1)]
    const b = ring[Math.min(m - 1, i + 1)]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]
  })
  let around = [0]
  for (let i = 1; i < m; i++) around.push(around[i - 1] + Math.hypot(ring[i][0] - ring[i - 1][0], ring[i][1] - ring[i - 1][1]))
  for (let i = 0; i <= n; i++) {
    const s = lerp(t.start - 0.2, t.end + 0.2, i / n)
    path.at(s, p)
    for (let k = 0; k < m; k++) {
      const [lat, h] = ring[k]
      g.v(p.x + p.rx * lat, p.y + h - (h === 0 ? 0.1 : 0), p.z + p.rz * lat, p.rx * nr[k][0], nr[k][1], p.rz * nr[k][0], s, around[k])
      local.push(s, h, lat)
    }
  }
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < m - 1; k++) {
      const a = i * m + k
      g.quad(a, a + 1, a + m + 1, a + m)
    }
  }
  const geometry = ctx.own(new THREE.BufferGeometry())
  geometry.setAttribute('position', new THREE.BufferAttribute(g.pos.slice(0, g.nv * 3), 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(g.nor.slice(0, g.nv * 3), 3))
  geometry.setAttribute('aLocal', new THREE.BufferAttribute(Float32Array.from(local), 3))
  geometry.setIndex(new THREE.BufferAttribute(Uint16Array.from(g.idx.subarray(0, g.ni)), 1))
  const material = ctx.own(
    shaderMaterial(ctx, {
      surface: true,
      head: true,
      side: THREE.DoubleSide,
      uniforms: {
        uTun: { value: new THREE.Vector4(t.start, t.end, TUNNEL.period, power) },
        uLampAt: { value: new THREE.Vector3(TUNNEL.lampLateral, TUNNEL.lampHeight, 0) },
        uAccent: { value: new THREE.Vector3(...accent) }
      },
      vertex: `attribute vec3 aLocal; varying vec3 vL; varying vec3 vN;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vAxW = w.xyz; vL = aLocal; vN = normal; gl_Position = projectionMatrix * viewMatrix * w; axFar(); }`,
      fragment: /* glsl */ `
varying vec3 vL; varying vec3 vN;
uniform vec4 uTun; uniform vec3 uLampAt, uAccent;
void main() {
  vec3 q = vL;
  vec3 N = normalize(vN);
  float wall = 1.0 - smoothstep(${TUNNEL.spring.toFixed(2)} - 0.05, ${TUNNEL.spring.toFixed(2)} + 0.05, q.y);
  vec4 g = texture2D(uAxNoise, vec2(q.x * 0.037, q.y * 0.07 + q.z * 0.05));
  vec4 f = texture2D(uAxNoise, vec2(q.x * 0.41, (q.y + q.z) * 0.43));
  // cream tiles below, sprayed concrete above
  vec2 tile = vec2(q.x / 1.2, q.y / 0.6);
  vec2 e = abs(fract(tile) - 0.5) * vec2(1.2, 0.6);
  float jx = smoothstep(0.592 - fwidth(q.x) * 0.5, 0.596, e.x), jy = smoothstep(0.291 - fwidth(q.y) * 0.5, 0.296, e.y);
  float joint = max(jx * (1.0 - smoothstep(0.05, 0.3, fwidth(q.x))), jy * (1.0 - smoothstep(0.03, 0.15, fwidth(q.y))));
  vec3 cream = vec3(0.56, 0.54, 0.47) * (0.9 + 0.2 * fract(sin(dot(floor(tile), vec2(12.99, 78.2))) * 43758.5)) * (1.0 - joint * 0.55);
  cream = mix(cream, uAccent, smoothstep(0.02, 0.0, abs(q.y - 1.52) - 0.12));
  cream *= mix(0.42 + g.r * 0.4, 1.0, smoothstep(0.0, 1.1, q.y + g.g * 0.5));
  vec3 raw = vec3(0.17, 0.165, 0.155) * (0.6 + g.r * 0.5 + f.r * 0.3);
  raw *= 1.0 - 0.45 * smoothstep(0.55, 0.8, texture2D(uAxNoise, vec2(q.x * 0.09, q.y * 0.012)).r);
  vec3 alb = mix(raw, cream, wall);
  float rough = mix(0.95, 0.28, wall);
  // two rows of luminaires, the closest three of each row
  vec3 light = vec3(0.0);
  float base = floor((q.x - uTun.x) / uTun.z);
  vec3 lp;
  float side = q.y > 0.0 ? 1.0 : 1.0;
  float ang = 0.0;
  vec3 nl = vec3(0.0, N.y, 0.0);
  nl.z = -sign(q.z) * sqrt(max(0.0, 1.0 - N.y * N.y)); // lateral part of the inward normal
  float glint = 0.0;
  for (int r = 0; r < 2; r++) {
    for (int k = -1; k <= 1; k++) {
      lp = vec3(uTun.x + (base + float(k) + 0.5) * uTun.z, uLampAt.y - 0.1, r == 0 ? uLampAt.x : -uLampAt.x);
      vec3 d = lp - vec3(q.x, q.y, q.z);
      float d2 = dot(d, d);
      vec3 l = d / sqrt(d2);
      float c = max(l.y, 0.0);
      light += vec3(1.0, 0.91, 0.77) * (max(dot(nl, vec3(0.0, l.y, l.z)), 0.0) * (0.25 + 0.75 * c) + 0.05) / (d2 + 0.6);
    }
  }
  light *= 88.0 * uTun.w;
  light += vec3(0.62, 0.56, 0.47) * uTun.w; // light bounced between floor and walls
  float in_ = min(q.x - uTun.x, uTun.y - q.x);
  float day = exp(-max(in_, 0.0) * 0.12) * 0.55;
  vec3 c = axShade(vAxW, N, alb, rough, mix(0.03, 0.05, wall), vec2(0.0, day), light);
  // soft vertical streaks of the lamps on glossy tiles
  if (wall > 0.5) {
    vec3 v = normalize(cameraPosition - vAxW);
    float fr = 0.04 + 0.96 * pow(1.0 - clamp(abs(dot(N, v)), 0.0, 1.0), 5.0);
    float ds = abs(fract((q.x - uTun.x) / uTun.z) - 0.5) * uTun.z;
    c += vec3(1.0, 0.91, 0.77) * fr * uTun.w * 1.1 * smoothstep(2.6, 0.0, ds) * smoothstep(0.2, 3.0, q.y);
  }
  gl_FragColor = vec4(axTone(axFog(c, vAxW)), 1.0);
  #include <colorspace_fragment>
}`
    })
  )
  geometry.computeBoundingSphere()
  const tube = new THREE.Mesh(geometry, material)
  tube.name = 'tunnel'
  tube.matrixAutoUpdate = false
  tube.renderOrder = 11
  ctx.root.add(tube)

  // --- fittings -----------------------------------------------------------------------------
  const dark = [0, 0.25]
  const place = (s, lat, y, turn = 0) => {
    path.at(s, p)
    return M.mul(M.t(p.x + p.rx * lat, p.y + y, p.z + p.rz * lat), M.ry(p.yaw + turn))
  }
  for (const sg of [-1, 1]) {
    for (let s = t.start; s < t.end - 1; s += 48) {
      const e = Math.min(t.end, s + 48)
      // raised walkway with a kerb and a cable tray under the roof
      kit.add(sweep(path, s, e, sg, [[0.28, -0.05], [0.3, 0.17], [0.34, 0.2], [TUNNEL.wall + 0.02, 0.2]], {}), { color: [0.33, 0.33, 0.32], rough: 0.9, surf: SURF.concrete }, null, dark)
      kit.add(sweep(path, s, e, sg, [[0, -0.12], [0, 0], [0.34, 0], [0.34, -0.12]].map(([a, b]) => [a, b + 4.6]), { x0: TUNNEL.wall - 1.05 }), { color: [0.3, 0.31, 0.32], rough: 0.5, metal: 0.6, surf: SURF.metal }, null, dark)
    }
    const lamp = box(0.34, 0.1, 1.9, 0.03)
    const glass = box(0.26, 0.05, 1.72)
    for (let s = t.start + TUNNEL.period / 2; s < t.end; s += TUNNEL.period) {
      const o = place(s, sg * TUNNEL.lampLateral, TUNNEL.lampHeight)
      kit.add(lamp, { color: [0.2, 0.2, 0.2], rough: 0.5, metal: 0.5 }, o, dark)
      kit.add(glass, { color: [1, 0.93, 0.8], surf: SURF.lamp, glow: GLOW.lamps }, M.mul(o, M.t(0, -0.06, 0)), dark)
    }
    // escape route signs and red reflectors
    for (let s = t.start + 24; s < t.end - 8; s += 24) {
      const o = place(s, sg * (half + TUNNEL.wall - 0.04), 2.5)
      if (kit.signUv?.has('escape')) kit.add(face(0.96, 0.48, kit.signUv.uv('escape')), { color: [1, 1, 1], surf: SURF.sign, glow: GLOW.always, alpha: 0.4 }, M.mul(o, M.t(-sg * 0.05, 0, 0), M.ry((-sg * Math.PI) / 2)), dark)
      kit.add(box(0.07, 0.54, 1.02), { color: [0.3, 0.31, 0.32], rough: 0.5, metal: 0.5 }, o, dark)
      kit.add(box(0.05, 0.12, 0.12), { color: [0.8, 0.1, 0.05], rough: 0.2, metal: 0.8 }, place(s - 12, sg * (half + 0.29), 0.1), dark)
    }
  }
  const fan = lathe([[-0.9, 0], [-0.9, 0.42], [-0.82, 0.5], [0.82, 0.5], [0.9, 0.42], [0.9, 0]], 18)
  for (let s = t.start + 42; s < t.end - 20; s += 54) {
    for (const x of [-0.75, 0.75]) kit.add(fan, { color: [0.34, 0.36, 0.38], rough: 0.45, metal: 0.7, surf: SURF.metal }, M.mul(place(s, x, TUNNEL.crown - 0.85), M.ry(Math.PI / 2)), dark)
  }
  for (const [s, dir] of [[t.start, 1], [t.end, -1]]) portal(kit, path, s, dir, { stone })
  return { tube, material, lamps: lampList(t) }
}

/** Lamp descriptions for the road light strip. */
export const lampList = (t, power = 1) => {
  const list = []
  for (let s = t.start + TUNNEL.period / 2; s < t.end; s += TUNNEL.period) for (const sg of [-1, 1]) list.push({ s, lat: sg * TUNNEL.lampLateral, h: TUNNEL.lampHeight, power: 105 * power, color: [1, 0.91, 0.77], k: 1.6, reach: 20 })
  return list
}
export const tunnelRows = (tunnels, power = 1) => ({
  period: TUNNEL.period,
  height: TUNNEL.lampHeight - 0.08,
  half: [0.86, 0.13],
  lateral: TUNNEL.lampLateral,
  count: 2,
  radiance: [26 * power, 23.6 * power, 20 * power],
  share: s => {
    for (const t of tunnels) if (s > t.start - 6 && s < t.end + 6) return smooth(t.start - 6, t.start + 4, s) * smooth(t.end + 6, t.end - 4, s)
    return 0
  }
})

function portal(kit, path, s, dir, { stone }) {
  const { half } = path
  const p = path.at(s, {})
  const W = half + 9.8
  const top = 13.1
  const depth = 10.5
  // local frame: x to the right of the course, y up, z out of the tunnel towards the viewer
  const o = M.mul(M.t(p.x, p.y, p.z), M.ry(p.yaw + (dir > 0 ? 0 : Math.PI)), M.t(0, 0, 0.35))
  const right = profile(half, -0.02)
  const arch = [...right, ...right.slice(0, -1).reverse().map(([x, y]) => [-x, y])]
  const n = arch.length
  const front = new Geo()
  const outer = ([x, y], i) => {
    // walk along the rectangle: up the right side, across the top, down the left side
    if (i === 0) return [W, -0.6]
    if (i === n - 1) return [-W, -0.6]
    const a = Math.atan2(y - 1, x)
    const k = Math.min(W / Math.max(Math.abs(Math.cos(a)), 1e-3), (top - 1) / Math.max(Math.sin(a), 1e-3))
    return [clamp(Math.cos(a) * k, -W, W), clamp(1 + Math.sin(a) * k, -0.6, top)]
  }
  const pts = arch.map(([x, y], i) => [[x, i === 0 || i === n - 1 ? -0.6 : y], outer([x, y], i)])
  // corners of the rectangle must be hit exactly
  for (const cx of [W, -W]) {
    let best = 1
    for (let i = 1; i < n - 1; i++) if (Math.hypot(pts[i][1][0] - cx, pts[i][1][1] - top) < Math.hypot(pts[best][1][0] - cx, pts[best][1][1] - top)) best = i
    pts[best][1] = [cx, top]
  }
  for (const [a, b] of pts) {
    front.v(a[0], a[1], 0, 0, 0, 1, a[0], a[1])
    front.v(b[0], b[1], 0, 0, 0, 1, b[0], b[1])
  }
  for (let i = 0; i < n - 1; i++) front.quad(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  const masonry = { color: stone, rough: 0.92, surf: SURF.stone }
  const vis = null
  kit.add(front, masonry, o, vis)
  // paved aprons on both sides, the terrain leaves its cells open here as well
  const out = path.at(s - dir * 7, {})
  const fall = Math.atan2(out.y - p.y, 7)
  for (const sg of [-1, 1]) {
    kit.add(box(W - half - 1.6, 1.8, 8, 0.05), { ...masonry, rough: 0.95 }, M.mul(o, M.rx(-fall), M.t(sg * (W + half + 1.6) * 0.5, -1.04, 3.9)), vis)
    // low wing walls lean into the slope
    kit.add(box(4.6, 6.4, 1.3, 0.05), masonry, M.mul(o, M.t(sg * (W + 1.9), 1.6, -1)), vis)
  }
  // block behind the facade closes the cut in the terrain
  const hull = new Geo()
  const plate = (a, b, c, d, nor) => {
    const u = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const v = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2])
    const i = hull.v(...a, ...nor, 0, 0)
    hull.v(...b, ...nor, u, 0)
    hull.v(...c, ...nor, u, v)
    hull.v(...d, ...nor, 0, v)
    hull.quad(i, i + 1, i + 2, i + 3)
  }
  plate([-W, top, 0], [W, top, 0], [W, top, -depth], [-W, top, -depth], [0, 1, 0])
  plate([W, -0.6, 0], [W, -0.6, -depth], [W, top, -depth], [W, top, 0], [1, 0, 0])
  plate([-W, -0.6, -depth], [-W, -0.6, 0], [-W, top, 0], [-W, top, -depth], [-1, 0, 0])
  kit.add(hull, { ...masonry, surf: SURF.concrete }, o, vis)
  kit.add(box(W * 2 + 0.9, 0.55, 1.1, 0.06), { color: [0.42, 0.41, 0.39], rough: 0.9, surf: SURF.concrete }, M.mul(o, M.t(0, top + 0.1, -0.2)))
  // dressed stones around the opening
  const steps = 25
  const at = q => {
    const x = clamp(q, 0, 1) * (n - 1)
    const i = Math.min(n - 2, Math.floor(x))
    return [lerp(arch[i][0], arch[i + 1][0], x - i), lerp(arch[i][1], arch[i + 1][1], x - i)]
  }
  for (let i = 0; i < steps; i++) {
    const a = at((i + 0.03) / steps)
    const b = at((i + 0.97) / steps)
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const l = Math.hypot(dx, dy)
    const nx = dy / l
    const ny = -dx / l
    const w = i === (steps - 1) / 2 ? 1.35 : 0.85
    const poly = [a, b, [b[0] + nx * w, b[1] + ny * w], [a[0] + nx * w, a[1] + ny * w]]
    const k = 0.9 + ((i * 7) % 5) * 0.05
    kit.add(extrude(poly.reverse(), 0.34, 0.03), { color: [0.33 * k, 0.32 * k, 0.29 * k], rough: 0.88, surf: SURF.concrete }, M.mul(o, M.t(0, 0, 0.12)))
  }
  // buttresses
  for (const sg of [-1, 1]) kit.add(block(1.5, top + 0.4, 0.9), masonry, M.mul(o, M.t(sg * (W - 1.2), top / 2 - 0.4, 0.3)))
  return o
}
