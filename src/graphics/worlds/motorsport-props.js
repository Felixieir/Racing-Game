// Buildings and equipment of the race venue. Every builder adds parts to the kit relative to a
// local frame: x along the course, y up, z towards the road.
import { box, ellipsoid, extrude, Geo, lathe, M, tube } from '../core/geo.js'
import { lerp, makeRng } from '../core/math.js'
import { block, GLOW, SURF } from './kit.js'
import { face } from './props.js'
import { LIVERY } from './motorsport-signs.js'

export const MS = { seats: 32, stack: 33, belt: 34, bay: 35, curtain: 36, paving: 37, livery: 38, membrane: 39, truss: 40, louvre: 41, awning: 42, steps: 43 }

/** Surface patterns of this world for createKit({ extend }). */
export const PATTERNS = /* glsl */ `
  else if (surf == ${MS.seats}) {
    // backs of folding seats, half a metre each
    vec2 q = vec2(uv.x / 0.5, uv.y);
    vec2 f = vec2(abs(fract(q.x) - 0.5) * 0.5, q.y);
    float seat = smoothstep(0.215 + fw.x, 0.2 - fw.x, f.x) * smoothstep(0.05 - fw.y, 0.08 + fw.y, f.y) * smoothstep(0.47 + fw.y, 0.43 - fw.y, f.y);
    float gone = smoothstep(0.12, 0.4, fw.x);
    seat = mix(seat, 0.62, gone);
    vec3 dark = vec3(0.05, 0.05, 0.052);
    albedo = mix(dark, albedo * (0.8 + 0.35 * mix(h21(vec2(floor(q.x), 3.0)), 0.5, gone)), seat);
    ao = 0.55 + 0.45 * smoothstep(0.0, 0.4, uv.y);
    rough = mix(0.9, 0.5, seat);
  } else if (surf == ${MS.stack}) {
    // tyre stacks side by side
    float c = uv.x / 0.62;
    float f = fract(c) - 0.5;
    float row = uv.y / 0.215;
    float rf = fract(row);
    float gone = smoothstep(0.1, 0.4, fw.x);
    float su = sign(dot(T, dFdx(vAxW)) * dFdx(uv.x) + dot(T, dFdy(vAxW)) * dFdy(uv.x));
    if (abs(N.y) < 0.5) {
      bump = vec3(su * f * 2.6, (rf - 0.5) * 0.9, 0.0) * (1.0 - gone);
      ao = mix((0.22 + 0.78 * smoothstep(0.5, 0.36, abs(f))) * (0.45 + 0.55 * smoothstep(0.0, 0.16, min(rf, 1.0 - rf))), 0.6, gone);
    } else ao = mix(0.3 + 0.7 * smoothstep(0.12, 0.2, length(vec2(f * 0.62, fract(uv.y / 0.62) * 0.62 - 0.31))), 0.6, gone);
    float h = h21(vec2(floor(c), floor(row)));
    albedo = mix(albedo * (0.7 + h * 0.8), vec3(0.5, 0.5, 0.48), step(0.965, h) * (1.0 - gone));
  } else if (surf == ${MS.belt}) {
    // conveyor belt bolted around the stacks, painted in the middle
    float edge = smoothstep(0.16, 0.18 + fw.y, uv.y) * smoothstep(1.02, 1.0 - fw.y, uv.y);
    albedo = mix(vec3(0.035), albedo, edge) * (0.78 + grime.r * 0.35);
    vec2 bolt = vec2(abs(fract(uv.x / 0.8) - 0.5) * 0.8, min(abs(uv.y - 0.27), abs(uv.y - 0.9)));
    albedo *= 1.0 - 0.7 * smoothstep(0.035, 0.02, length(bolt)) * (1.0 - smoothstep(0.02, 0.06, px));
    float ripple = sin(uv.x * 10.1);
    bump = vec3(ripple * 0.18, 0.0, 0.0) * (1.0 - smoothstep(0.1, 0.3, px));
  } else if (surf == ${MS.bay}) {
    // walls of a garage: cabinets, tool boards, a light band below the ceiling
    vec2 id = floor(vec2(uv.x / 1.05, uv.y / 1.02));
    vec2 f = fract(vec2(uv.x / 1.05, uv.y / 1.02));
    float h = h21(id + floor(vAxW.xz * 0.11));
    vec3 base = vec3(0.42, 0.43, 0.45);
    float gap = step(0.03, f.x) * step(f.x, 0.97) * step(0.04, f.y);
    vec3 c = base;
    if (uv.y < 1.02) c = mix(albedo, vec3(0.16, 0.165, 0.175), step(0.4, h)) * (0.86 + 0.2 * step(0.1, fract(f.y * 4.0)));
    else if (uv.y < 2.05) {
      vec2 k = floor(vec2(uv.x, uv.y) * vec2(5.2, 4.1));
      float t = h21(k + 31.0);
      c = mix(vec3(0.2, 0.205, 0.215), mix(vec3(0.36, 0.36, 0.37), albedo * 1.2, step(0.8, fract(t * 7.0))), step(0.6, t) * step(0.2, fract(uv.y * 4.1)));
    } else if (uv.y < 2.5) c = albedo;
    albedo = mix(c * mix(0.6, 1.0, gap), base * 0.7, smoothstep(0.12, 0.4, px));
    glowCol = albedo * uGlow[glow] * vCol.a * (0.55 + 0.7 * smoothstep(0.0, 4.2, uv.y));
    rough = 0.45;
  } else if (surf == ${MS.curtain}) {
    // glass front: mullions, floor slabs, dim rooms with lamps and guests behind the panes
    float fl = 3.9;
    vec2 cell = vec2(1.6, fl);
    vec2 id = floor(uv / cell);
    vec2 f = fract(uv / cell) * cell;
    float bar = 1.0 - smoothstep(0.035, 0.035 + fw.x, min(f.x, cell.x - f.x)) * smoothstep(0.05, 0.05 + fw.y, min(abs(f.y - 0.95), 9.0));
    float slab = smoothstep(0.34 + fw.y, 0.34 - fw.y, f.y);
    vec3 v = normalize(vAxW - cameraPosition);
    // the ceiling and back wall move against the pane
    vec2 q = uv + vec2(dot(v, T), v.y) / max(abs(dot(v, N)), 0.25) * 2.4;
    vec2 ri = floor(vec2(q.x / 4.8, uv.y / fl));
    float rh = h21(ri + 5.0);
    float ry = fract(q.y / fl);
    vec3 room = mix(vec3(0.10, 0.075, 0.05), vec3(0.05, 0.06, 0.075), step(0.5, rh)) * (0.5 + ry);
    float lamp = smoothstep(0.1, 0.03, length(vec2((fract(q.x / 1.6) - 0.5) * 1.6, (ry - 0.9) * 1.6)));
    float pid = floor(uv.x / 0.9);
    float ph = h21(vec2(pid, id.y + 40.0));
    float body = step(0.55, ph) * smoothstep(0.24, 0.2, abs(fract(uv.x / 0.9) * 0.9 - 0.45)) * step(f.y, 1.5 + ph * 0.45);
    room = mix(room + lamp * vec3(1.6, 1.25, 0.8), vec3(0.02), body * 0.8);
    float far_ = smoothstep(0.25, 0.8, px);
    room = mix(room, vec3(0.09, 0.075, 0.055), far_);
    float solid = max(bar * (1.0 - far_ * 0.6), slab);
    glowCol = room * uGlow[glow] * vCol.a * (1.0 - solid);
    albedo = mix(vec3(0.012, 0.016, 0.02), albedo, solid);
    metal = mix(0.42, 0.1, solid);
    rough = mix(0.05, 0.4, solid);
  } else if (surf == ${MS.paving}) {
    vec4 f = texture2D(uAxNoise, uv * 0.37);
    vec4 k = texture2D(uAxNoise, uv * 0.021 + 0.4);
    albedo *= (0.68 + f.r * 0.34 + f.a * 0.16 * (1.0 - smoothstep(0.05, 0.2, px))) * (0.8 + k.r * 0.4);
    if (vCol.a > 0.5) {
      // parking bays along x, double rows
      float a = abs(fract(uv.x / 2.6) - 0.5) * 2.6;
      float line = clamp((a - 1.3 + 0.06) / max(fw.x, 0.004) + 0.5, 0.0, 1.0) * min(1.0, 0.12 / max(fw.x, 0.12) + 0.1);
      albedo = mix(albedo, vec3(0.6), line * step(fract(uv.y / 16.0), 0.64));
    }
    rough = 0.9;
  } else if (surf == ${MS.livery}) {
    // sides of trucks and motorhomes: sweeping bands over the team colour
    float k = uv.y - 1.45 - 0.42 * sin(uv.x * 0.36 + 0.4);
    vec3 second = mix(vec3(0.62), vec3(0.6, 0.03, 0.03), step(0.5, vCol.a));
    float aa = max(fw.y, 0.01);
    albedo = mix(albedo, second, smoothstep(-aa, aa, k) * smoothstep(0.34 + aa, 0.34 - aa, k));
    albedo = mix(albedo, second * 0.8, smoothstep(0.52 - aa, 0.52 + aa, k) * smoothstep(0.62 + aa, 0.62 - aa, k));
    albedo *= 0.9 + grime.r * 0.14;
    rough = 0.32;
  } else if (surf == ${MS.membrane}) {
    float seam = abs(fract(uv.x / 3.0) - 0.5) * 3.0;
    albedo *= 0.92 + 0.08 * smoothstep(0.02, 0.05 + fw.x, 1.5 - seam);
    bump = vec3(0.0, sin(uv.x * 2.09) * 0.05, 0.0);
    // daylight and lamps shine through the fabric
    if (N.y < 0.0) glowCol = uAxSunCol * uAxGrade.x * max(uAxSun.y, 0.0) * 0.045 * vVis.x * albedo;
    if (glow > 0) glowCol += albedo * uGlow[glow] * vCol.a;
  } else if (surf == ${MS.truss}) {
    // scaffold below a temporary stand
    vec2 cell = vec2(2.6, 2.2);
    vec2 f = fract(uv / cell);
    vec2 d = min(f, 1.0 - f) * cell;
    float w = 0.045;
    float dia = min(abs(f.x - f.y), abs(f.x + f.y - 1.0)) * 1.68;
    float aa = max(px, 0.004);
    float m = max(1.0 - smoothstep(w, w + aa, min(d.x, d.y)), 1.0 - smoothstep(w * 0.7, w * 0.7 + aa, dia));
    m = mix(m, 0.16, smoothstep(0.12, 0.5, px));
    albedo = mix(vec3(0.02, 0.021, 0.023) * (0.6 + grime.r), albedo, m);
    metal *= m;
    ao = mix(0.5, 1.0, m);
  } else if (surf == ${MS.louvre}) {
    float f = fract(uv.y / 0.32);
    float gone = smoothstep(0.06, 0.2, fw.y);
    bump = vec3(0.0, (0.5 - f) * 0.9 * (1.0 - gone), 0.0);
    ao = mix(0.45 + 0.55 * smoothstep(0.0, 0.3, f), 0.8, gone);
    albedo *= 0.92 + grime.r * 0.12;
  } else if (surf == ${MS.awning}) {
    float k = clamp((0.25 - abs(fract(uv.x / 0.8) - 0.5)) * 0.8 / max(fw.x, 0.004) + 0.5, 0.0, 1.0);
    albedo = mix(albedo, vec3(0.62, 0.61, 0.58), mix(k, 0.5, smoothstep(0.3, 0.7, fw.x)));
    if (N.y < 0.0) glowCol = uAxSunCol * uAxGrade.x * max(uAxSun.y, 0.0) * 0.05 * vVis.x * albedo;
  } else if (surf == ${MS.steps}) {
    // concrete steps with a yellow edge
    albedo *= 0.8 + grime.r * 0.35;
    albedo = mix(albedo, vec3(0.6, 0.42, 0.03), smoothstep(0.06 + fw.y, 0.06, abs(uv.y - 0.36)) * (1.0 - smoothstep(0.05, 0.3, px) * 0.7));
  }
`

const C = {
  white: { color: [0.6, 0.6, 0.59], rough: 0.4 },
  dark: { color: [0.035, 0.037, 0.042], rough: 0.5, metal: 0.2 },
  red: { color: [0.5, 0.014, 0.018], rough: 0.36 },
  steel: { color: [0.42, 0.43, 0.45], rough: 0.45, metal: 0.8, surf: SURF.metal },
  alu: { color: [0.6, 0.61, 0.62], rough: 0.35, metal: 0.8 },
  concrete: { color: [0.36, 0.36, 0.35], rough: 0.88, surf: SURF.concrete },
  slab: { color: [0.27, 0.27, 0.265], rough: 0.9 },
  glass: { color: [0.2, 0.24, 0.26], rough: 0.08, metal: 0.4, surf: SURF.glass },
  rubber: { color: [0.022, 0.022, 0.024], rough: 0.9 }
}
export { C }
const paint = (color, o = {}) => ({ color, rough: 0.42, ...o })
const lampOf = (power = 1, color = [1, 0.97, 0.9]) => ({ color, surf: SURF.lamp, glow: GLOW.lamps, alpha: power })

const wheel = lathe([[0, 0.16], [0.02, 0.35], [0.3, 0.35], [0.33, 0.16]], 10)
const cyl = (r, h, n = 10) => lathe([[0, r], [h, r], [h, 0.001]], n)

/** Everything below shares the kit and the sign sheet. sun(x, y, z) tells how much sun reaches a point. */
export function createVenue(ctx, { kit, signs, sun = () => 1, lit = false }) {
  const add = (g, style, ...m) => kit.add(g, style, m.length > 1 ? M.mul(...m) : m[0])
  const print = (name, w, h, m, o = {}) => kit.add(face(w, h, signs.uv(name)), { color: [1, 1, 1], surf: SURF.sign, ...o }, m)
  const lamps = [] // world positions for halos: [x, y, z, radius, colour]
  const glowAt = (m, p, radius, color) => {
    const q = M.apply(m, p)
    lamps.push({ x: q[0], y: q[1], z: q[2], radius, color })
  }
  const seatsOut = []

  /** Rows, walls and roof of one straight section of a stand. */
  function stand(m, { w = 24, rows = 20, lift = 1.5, roof = 0, seat = [[0.45, 0.02, 0.025], [0.5, 0.5, 0.49]], back = 'truss', sign = null, name = null, ends = [true, true], share = 1, glass = false } = {}) {
    const D = 0.84
    const rise = i => lift + i * 0.41 + i * i * 0.0042
    const depth = rows * D
    const top = rise(rows - 1)
    const aisles = w > 14 ? [[-w / 2, -w / 2 + 0.6], [-0.6, 0.6], [w / 2 - 0.6, w / 2]] : [[-w / 2, -w / 2 + 0.6], [w / 2 - 0.6, w / 2]]
    const spans = []
    for (let i = 0; i < aisles.length - 1; i++) spans.push([aisles[i][1], aisles[i + 1][0]])
    const strip = (g, x0, x1, ya, yb, za, zb, ny, nz, len) => {
      const a = g.nv
      g.v(x0, ya, za, 0, ny, nz, 0, 0)
      g.v(x1, ya, za, 0, ny, nz, x1 - x0, 0)
      g.v(x1, yb, zb, 0, ny, nz, x1 - x0, len)
      g.v(x0, yb, zb, 0, ny, nz, 0, len)
      g.quad(a, a + 1, a + 2, a + 3)
    }
    // three rows share one light sample, that is enough for a soft edge of the roof shadow
    for (let from = 0; from < rows; from += 3) {
      const to = Math.min(rows, from + 3)
      const treads = new Geo(32, 64)
      const steps = new Geo(64, 128)
      const chairs = [new Geo(32, 64), new Geo(32, 64)]
      for (let i = from; i < to; i++) {
        const y = rise(i)
        const z = -i * D
        strip(treads, -w / 2, w / 2, y, y, z, z - D, 1, 0, D)
        const y0 = i ? rise(i - 1) : 0
        if (!i) {
          strip(treads, -w / 2, w / 2, 0, y, z, z, 0, 1, y)
          continue
        }
        spans.forEach(([a, b], k) => strip(chairs[(k + (i > rows * 0.55 ? 1 : 0)) % 2], a, b, y0, y, z, z, 0, 1, y - y0))
        for (const [a, b] of aisles) {
          // one step in between
          const mid = (y0 + y) / 2
          strip(steps, a, b, mid, y, z, z, 0, 1, 0.4)
          strip(steps, a, b, y0, mid, z + 0.42, z + 0.42, 0, 1, 0.4)
          strip(steps, a, b, mid, mid, z + 0.42, z, 1, 0, 0.3)
        }
      }
      const c = M.apply(m, [0, rise(from + 1) + 1, -(from + 1) * D])
      const v = [sun(c[0], c[1], c[2]), roof ? lerp(0.82, 0.42, from / rows) : 0.92]
      kit.add(treads, C.slab, m, v)
      kit.add(steps, { color: [0.42, 0.42, 0.41], rough: 0.9, surf: MS.steps }, m, v)
      chairs.forEach((g, k) => kit.add(g, { color: seat[k % seat.length], rough: 0.5, surf: MS.seats }, m, v))
    }
    const H = roof ? top + roof : top + 1.15
    // parapet in front, side panels following the rake, back wall
    add(block(w, 1.05, 0.12), C.white, m, M.t(0, lift + 0.45, 0.12))
    add(block(w, 0.07, 0.07), C.steel, m, M.t(0, lift + 1.12, 0.12))
    if (sign) for (let i = 0; i < 2; i++) print(sign[i % sign.length], w * 0.44, w * 0.44 * 0.1875 > 1 ? 1 : w * 0.0825, M.mul(m, M.t((i - 0.5) * w * 0.5, lift + 0.45, 0.19)))
    for (const sg of [-1, 1]) {
      if (!ends[sg > 0 ? 1 : 0]) continue
      const g = new Geo(rows * 2 + 4, rows * 6)
      for (let i = 0; i <= rows; i++) {
        const z = -i * D
        g.v((sg * w) / 2, 0, z, sg, 0, 0, -z, 0)
        g.v((sg * w) / 2, rise(Math.min(i, rows - 1)) + 1, z, sg, 0, 0, -z, rise(i) + 1)
        if (i) {
          const a = (i - 1) * 2
          if (sg > 0) g.quad(a, a + 2, a + 3, a + 1)
          else g.quad(a, a + 1, a + 3, a + 2)
        }
      }
      kit.add(g, back === 'truss' ? { ...C.steel, surf: MS.truss } : { color: [0.5, 0.5, 0.49], rough: 0.5, surf: MS.louvre }, m)
      add(tube([[(sg * w) / 2, lift + 1, 0], [(sg * w) / 2, rise(rows - 1) + 1.05, -depth]], 0.045, 5), C.steel, m)
    }
    add(block(w, H, 0.25), back === 'truss' ? { ...C.steel, surf: MS.truss } : { color: [0.48, 0.48, 0.47], rough: 0.5, surf: MS.louvre }, m, M.t(0, H / 2, -depth - 0.15))
    if (roof) {
      const over = 3.4
      const zb = -depth - 1.6
      const L = over - zb
      // slightly curved skin, rising towards the track
      const n = 6
      const at = t => [H + 0.2 + 2.1 * Math.sin(t * 1.35), zb + L * t]
      const under = [0, 0.4]
      for (const up of [1, -1]) {
        const skin = new Geo(32, 64)
        for (let i = 0; i <= n; i++) {
          const [y, z] = at(i / n)
          const [y2, z2] = at(i / n + 0.01)
          const l = Math.hypot(y2 - y, z2 - z)
          const ny = ((z2 - z) / l) * up
          const nz = (-(y2 - y) / l) * up
          for (const x of [-w / 2, w / 2]) skin.v(x, y - (up > 0 ? 0 : 0.16), z, 0, ny, nz, x + w / 2, (i / n) * L)
          if (!i) continue
          const a = skin.nv - 4
          if (up > 0) skin.quad(a, a + 2, a + 3, a + 1)
          else skin.quad(a, a + 1, a + 3, a + 2)
        }
        kit.add(skin, { color: [0.62, 0.62, 0.61], rough: 0.55, surf: MS.membrane, glow: lit && up < 0 ? GLOW.lamps : 0, alpha: 0.22 }, m, up > 0 ? [1, 1] : [1, 0.4])
      }
      const [yf, zf] = at(1)
      kit.add(block(w, 0.62, 0.16), C.red, M.mul(m, M.t(0, yf - 0.02, zf + 0.05)), [1, 1])
      kit.add(block(w, 0.16, 0.5), { ...C.white, ...(lit ? lampOf(0.5) : {}) }, M.mul(m, M.t(0, yf - 0.45, zf - 0.35)), under)
      if (lit) glowAt(m, [0, yf - 0.6, zf], 1.6, [0.5, 0.48, 0.42])
      for (let i = 0; i <= Math.round(w / 8); i++) {
        const x = -w / 2 + 0.3 + (i * (w - 0.6)) / Math.round(w / 8)
        // tapered girder with a raking column behind the last row
        const poly = []
        for (let k = 0; k <= n; k++) poly.push([at(k / n)[1], at(k / n)[0] - 0.18])
        for (let k = n; k >= 0; k--) poly.push([at(k / n)[1], at(k / n)[0] - 0.35 - 1.05 * Math.sin((1 - k / n) * 2.4) * 0.9])
        kit.add(extrude(poly, 0.2), C.white, M.mul(m, M.t(x, 0, 0), M.basis([0, 0, 1], [0, 1, 0], [-1, 0, 0])), under)
        add(block(0.34, H + 0.6, 0.6), C.white, m, M.t(x, (H + 0.6) / 2, -depth - 0.9))
        kit.add(tube([[x, H * 0.55, -depth - 0.6], [x, at(0.42)[0] - 0.7, at(0.42)[1]]], 0.09, 6), C.white, m, under)
      }
      if (glass) add(block(w, 2.5, 0.12), { color: [0.55, 0.55, 0.54], rough: 0.4, surf: MS.curtain, glow: GLOW.always, alpha: 0.9 }, m, M.t(0, top + 2.3, -depth + 0.5))
      if (name) print(name, Math.min(17, w * 0.9), Math.min(17, w * 0.9) * 0.096, M.mul(m, M.t(0, yf + 1.15, zf + 0.12)), { glow: GLOW.always, alpha: lit ? 0.5 : 0.12 })
    }
    // places for spectators
    for (let i = 0; i < rows; i++) for (const [a, b] of spans) seatsOut.push({ m, a: a + 0.2, b: b - 0.2, y: rise(i), z: -i * D - 0.42, row: i, rows, share, roof: roof ? H : 0 })
    return { depth, top, H, w }
  }

  /** One garage with the lounge above. i counts the boxes along the pit lane. */
  function garage(m, i, { w = 6.6, depth = 9, team = 0, car = null }) {
    const [a, b] = LIVERY[team]
    const inside = [0, 0.55]
    const put = (g, s, ...q) => kit.add(g, s, M.mul(m, ...q), inside)
    const open = w - 0.7
    put(block(open, 0.04, depth), paint([0.36, 0.37, 0.38], { rough: 0.25, glow: 0 }), M.t(0, 0.05, -depth / 2))
    const bay = { color: a, surf: MS.bay, glow: GLOW.always, alpha: 0.42 }
    put(block(open, 4.1, 0.1), bay, M.t(0, 2.05, -depth + 0.1))
    for (const sg of [-1, 1]) put(block(depth, 4.1, 0.1), bay, M.t((sg * open) / 2, 2.05, -depth / 2), M.ry((-sg * Math.PI) / 2))
    put(block(open, 0.1, depth, { bottom: true }), paint([0.3, 0.31, 0.32], { surf: MS.membrane, glow: GLOW.always, alpha: 0.3 }), M.t(0, 4.15, -depth / 2))
    for (const x of [-1.5, 1.5]) put(block(0.24, 0.05, depth * 0.8, { bottom: true }), { color: [1, 0.98, 0.94], surf: SURF.lamp, glow: GLOW.always, alpha: 0.6 }, M.t(x, 4.06, -depth / 2))
    // car on its marks, tyres and tools
    if (car) car(M.mul(m, M.t(0, 0.07, -4.6), M.ry(Math.PI)), a, b, inside)
    for (let k = 0; k < 3; k++) put(cyl(0.34, 0.9 + (k % 2) * 0.32, 10), k === 1 ? { ...C.rubber, color: [0.03, 0.03, 0.032] } : C.rubber, M.t(-open / 2 + 0.55 + k * 0.74, 0.05, -1.2), M.rz(Math.PI / 2))
    put(block(0.9, 1, 0.5), paint(b), M.t(open / 2 - 0.6, 0.55, -1.6))
    put(block(0.6, 0.38, 0.06), { color: [0.1, 0.5, 0.8], surf: SURF.lamp, glow: GLOW.always, alpha: 0.12 }, M.t(open / 2 - 0.6, 1.5, -1.6))
    // pillars, lintel with the name of the team
    for (const sg of [-1, 1]) add(block(0.36, 4.9, 0.7), C.white, m, M.t((sg * w) / 2, 2.45, 0.1))
    add(block(w, 0.95, 0.5, { bottom: true }), C.dark, m, M.t(0, 4.65, 0.1))
    print('team' + team, 4.6, 0.8, M.mul(m, M.t(0, 4.66, 0.37)), { glow: GLOW.always, alpha: 0.1 })
    // lounge: slab, balcony, glass front, roof
    add(block(w, 0.34, 5.2, { bottom: true }), C.white, m, M.t(0, 5.25, -0.7))
    add(block(w, 7.8, 0.2), { color: [0.5, 0.51, 0.52], surf: MS.curtain, glow: GLOW.always, alpha: lit ? 1.5 : 0.8 }, m, M.t(0, 5.42 + 3.9, -1.7))
    add(block(w, 0.3, 2.6, { bottom: true }), C.white, m, M.t(0, 9.3, -0.7))
    for (const y of [5.42, 9.45]) {
      const z = y < 6 ? 1.8 : 0.5
      add(block(w, 0.95, 0.03), { ...C.glass, color: [0.35, 0.42, 0.45] }, m, M.t(0, y + 0.5, z))
      add(block(w, 0.06, 0.08), C.alu, m, M.t(0, y + 1.02, z))
      add(block(0.05, 1, 0.05), C.alu, m, M.t(-w / 2, y + 0.5, z))
      seatsOut.push({ m, a: -w / 2 + 0.3, b: w / 2 - 0.3, y: y + 0.03, z: z - 0.35, row: 0, rows: 1, share: 0.8, stand: true, roof: 0 })
    }
    add(block(w, 0.5, 7.6, { bottom: true }), C.white, m, M.t(0, 13.35, -2.9))
    add(block(w, 0.2, 0.12), { ...C.red, glow: 0 }, m, M.t(0, 13.35, 0.95))
    add(block(w, 13.4, 0.3), { color: [0.46, 0.46, 0.45], rough: 0.55, surf: MS.louvre }, m, M.t(0, 6.7, -depth - 0.2), M.ry(Math.PI))
    add(block(w, 0.3, depth - 5), C.slab, m, M.t(0, 13.2, -depth / 2 - 1.8))
  }

  /** End walls of the pit building. */
  function gableEnd(m, sg, depth = 9) {
    add(block(depth + 0.6, 13.4, 0.3), { color: [0.46, 0.46, 0.45], rough: 0.55, surf: MS.louvre }, m, M.t(sg * 0.15, 6.7, -depth / 2), M.ry((sg * Math.PI) / 2))
  }

  /** Race control: slim tower with a glass cab that overlooks the course. */
  function tower(m, { floors = 6 } = {}) {
    const w = 9
    const h = floors * 3.9
    add(block(w, h, w), { color: [0.55, 0.55, 0.54], rough: 0.5, surf: MS.louvre }, m, M.t(0, h / 2, -w / 2))
    add(block(3.2, h - 1, 0.3), { color: [0.5, 0.51, 0.52], surf: MS.curtain, glow: GLOW.always, alpha: lit ? 1.6 : 0.8 }, m, M.t(0, h / 2, 0.1))
    for (const sg of [-1, 1]) add(block(0.5, h + 5, 0.9), C.red, m, M.t(sg * 2.1, (h + 5) / 2, 0.2))
    // cab wider than the shaft
    const cab = w + 4
    add(block(cab, 0.5, cab, { bottom: true }), C.white, m, M.t(0, h + 0.25, -w / 2))
    add(block(cab - 0.8, 3.6, cab - 0.8), { color: [0.5, 0.51, 0.52], surf: MS.curtain, glow: GLOW.always, alpha: lit ? 1.8 : 0.9 }, m, M.t(0, h + 2.3, -w / 2))
    add(block(cab + 0.8, 0.6, cab + 0.8, { bottom: true }), C.white, m, M.t(0, h + 4.4, -w / 2))
    add(block(cab + 0.84, 0.18, cab + 0.84), C.red, m, M.t(0, h + 4.36, -w / 2))
    print('control', 7.6, 0.95, M.mul(m, M.t(0, h - 1.2, 0.32)), { glow: GLOW.always, alpha: 0.2 })
    for (const [x, z, l] of [[-2, -3, 7], [1.5, -6, 5], [3, -2, 3.5]]) add(tube([[x, h + 4.6, z], [x, h + 4.6 + l, z]], 0.05, 5), C.steel, m)
    for (const [x, z] of [[-3, -7], [2.6, -7.4]]) add(lathe([[0, 0.05], [0.25, 0.7], [0.32, 0.72]], 12), C.white, m, M.t(x, h + 5.6, z), M.rz(1.1))
    return { h: h + 5, w: cab }
  }

  /** Desks with a roof and monitors on the pit wall. */
  function timing(m, team) {
    const [a, b] = LIVERY[team]
    add(block(4.4, 0.12, 1.5), C.dark, m, M.t(0, 0.35, -0.75))
    add(block(4.4, 1, 0.5), paint(a), m, M.t(0, 0.9, -0.2))
    for (const x of [-2.1, 2.1]) add(block(0.08, 2.7, 0.08), C.steel, m, M.t(x, 1.35, -1.35))
    for (const x of [-2.1, 2.1]) add(block(0.08, 2.5, 0.08), C.steel, m, M.t(x, 1.4, -0.1))
    add(block(4.8, 0.14, 2.1, { bottom: true }), paint(a), m, M.t(0, 2.72, -0.7), M.rx(0.08))
    add(block(4.82, 0.1, 0.1), paint(b), m, M.t(0, 2.86, 0.36))
    add(block(4.1, 0.46, 0.08), C.dark, m, M.t(0, 1.75, -0.3))
    for (let i = 0; i < 5; i++) add(face(0.68, 0.38, [0, 0, 1, 1]), { color: i % 2 ? [0.1, 0.55, 0.4] : [0.15, 0.4, 0.9], surf: SURF.lamp, glow: GLOW.always, alpha: 0.1 }, m, M.t(-1.7 + i * 0.85, 1.75, -0.35), M.ry(Math.PI))
    print('team' + team, 3, 0.56, M.mul(m, M.t(0, 0.95, 0.07)))
    seatsOut.push({ m, a: -1.8, b: 1.8, y: 0.62, z: -1, row: 0, rows: 1, share: 0.75, team: a, roof: 2.6 })
  }

  /** Race transporter with trailer. */
  function truck(m, team, { awning = false } = {}) {
    const [a, b] = LIVERY[team]
    add(block(13.6, 2.9, 2.6), { color: a, surf: MS.livery, rough: 0.3, alpha: team % 2 ? 1 : 0.3 }, m, M.t(0, 2.55, 0))
    add(block(13.4, 0.5, 2.3), C.dark, m, M.t(0, 0.9, 0))
    print('team' + team, 7.2, 1.35, M.mul(m, M.t(-1.4, 3.05, 1.32)))
    print('team' + team, 7.2, 1.35, M.mul(m, M.t(1.4, 3.05, -1.32), M.ry(Math.PI)))
    // tractor
    add(box(2.3, 2.9, 2.5, 0.22, 1), paint(b, { rough: 0.3 }), m, M.t(8.7, 1.95, 0))
    add(block(0.1, 1.05, 2.2), C.glass, m, M.t(9.82, 2.55, 0))
    for (const x of [-5.4, -4.2, 6.6, 9.2]) for (const z of [-1.2, 0.9]) add(wheel, C.rubber, m, M.t(x, 0.5, z), M.ry(-Math.PI / 2), M.s(1, 1.35, 1.35))
    if (awning) {
      add(block(10, 0.1, 5, { bottom: true }), { color: a, surf: MS.awning, rough: 0.7 }, m, M.t(-1, 3.7, 3.8), M.rx(0.09))
      for (const x of [-5.8, 3.8]) add(tube([[x, 0, 6.1], [x, 3.5, 6.1]], 0.05, 5), C.alu, m)
    }
  }

  /** Two storey hospitality unit of a team. */
  function motorhome(m, team) {
    const [a, b] = LIVERY[team]
    add(block(14, 3.4, 7), { color: [0.4, 0.41, 0.42], surf: MS.curtain, glow: GLOW.always, alpha: lit ? 1.4 : 0.7 }, m, M.t(0, 1.75, 0))
    add(block(14.8, 0.45, 8.4, { bottom: true }), paint(a), m, M.t(0, 3.6, 0.4))
    add(block(12, 3, 6), { color: a, surf: MS.livery, rough: 0.3, alpha: team % 2 ? 1 : 0.3 }, m, M.t(-0.6, 5.3, -0.4))
    add(block(12.6, 0.3, 6.8, { bottom: true }), paint(b), m, M.t(-0.6, 6.95, -0.3))
    print('team' + team, 7, 1.3, M.mul(m, M.t(-0.6, 5.4, 2.64)), { glow: GLOW.always, alpha: 0.12 })
    for (let i = 0; i < 8; i++) add(block(0.05, 1, 0.05), C.alu, m, M.t(-7 + i * 2, 4.3, 4.5))
    add(block(14.6, 0.06, 0.06), C.alu, m, M.t(0, 4.8, 4.5))
  }

  /** White tent with a pointed roof. */
  function pagoda(m, s = 5, color = [0.62, 0.62, 0.6]) {
    const g = new Geo(16, 24)
    const h = s * 0.55
    const quads = [[[-1, 1], [1, 1]], [[1, 1], [1, -1]], [[1, -1], [-1, -1]], [[-1, -1], [-1, 1]]]
    for (const [p, q] of quads) {
      const nx = (p[0] + q[0]) / 2
      const nz = (p[1] + q[1]) / 2
      const steps = [[1, 0], [0.42, 0.3], [0.05, 1]]
      for (let k = 0; k < 2; k++) {
        const [r0, y0] = steps[k]
        const [r1, y1] = steps[k + 1]
        const slope = Math.atan2((r0 - r1) * s * 0.5, (y1 - y0) * h)
        const n = [nx * Math.cos(slope), Math.sin(slope), nz * Math.cos(slope)]
        const a0 = g.nv
        for (const [c, r, y] of [[p, r0, y0], [q, r0, y0], [q, r1, y1], [p, r1, y1]]) g.v((c[0] * r * s) / 2, 2.5 + y * h, (c[1] * r * s) / 2, n[0], n[1], n[2], (c[0] + c[1]) * r * s * 0.5, y * h)
        g.quad(a0, a0 + 1, a0 + 2, a0 + 3)
      }
    }
    kit.add(g, { color, rough: 0.7, surf: MS.membrane }, m)
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) add(block(0.08, 2.5, 0.08), C.alu, m, M.t(x * s * 0.48, 1.25, z * s * 0.48))
    add(block(s, 0.35, 0.03), { color, rough: 0.7 }, m, M.t(0, 2.36, s * 0.5))
  }

  /** Stall with a striped canopy and a counter. */
  function stall(m, name, color) {
    add(block(4.2, 1.1, 0.5), paint(color), m, M.t(0, 0.55, 1.2))
    add(block(4.4, 0.06, 0.7), C.alu, m, M.t(0, 1.12, 1.25))
    add(block(4.2, 2.5, 0.1), { color: [0.25, 0.22, 0.2], surf: MS.bay, glow: GLOW.always, alpha: 0.25 }, m, M.t(0, 1.25, -1.2))
    for (const sg of [-1, 1]) add(block(0.1, 2.6, 2.5), paint([0.4, 0.4, 0.39]), m, M.t(sg * 2.1, 1.3, 0))
    add(block(4.6, 0.1, 3.4, { bottom: true }), { color, surf: MS.awning, rough: 0.75 }, m, M.t(0, 2.75, 0.4), M.rx(0.16))
    print(name, 3.2, 0.8, M.mul(m, M.t(0, 3.4, 1.1)), { glow: GLOW.always, alpha: 0.3 })
    add(block(3.3, 0.9, 0.08), C.dark, m, M.t(0, 3.4, 1.04))
  }

  /** Marshal post: hut, light panel for the drivers and fire extinguishers. */
  function post(m, side = 1) {
    add(block(2.4, 0.3, 2), C.concrete, m, M.t(0, 0.1, -1.2))
    add(block(2.2, 1, 0.08), paint([0.6, 0.2, 0.01]), m, M.t(0, 0.75, -0.3))
    for (const sg of [-1, 1]) add(block(0.08, 2.3, 1.7), paint([0.55, 0.55, 0.53]), m, M.t(sg * 1.08, 1.35, -1.15))
    add(block(2.2, 2.3, 0.08), paint([0.55, 0.55, 0.53]), m, M.t(0, 1.35, -2))
    add(block(2.7, 0.12, 2.5, { bottom: true }), paint([0.6, 0.2, 0.01]), m, M.t(0, 2.56, -1.05), M.rx(-0.07))
    for (let i = 0; i < 3; i++) add(lathe([[0, 0.09], [0.45, 0.09], [0.55, 0.03]], 8), paint([0.55, 0.012, 0.012]), m, M.t(-0.7 + i * 0.26, 0.26, 0), M.rz(Math.PI / 2))
    // panel towards approaching cars
    const q = M.mul(m, M.t(1.9, 0, -0.2), M.ry(side * 0.9))
    add(tube([[0, 0, -0.1], [0, 3.1, -0.1]], 0.06, 6), C.steel, q)
    add(block(1.05, 1.05, 0.14, { bottom: true }), C.dark, q, M.t(0, 3.1, 0))
    add(face(0.92, 0.92, [0, 0, 1, 1]), { color: [0.03, 0.75, 0.16], surf: SURF.lamp, glow: GLOW.always, alpha: 0.32 }, q, M.t(0, 3.1, 0.08))
    if (lit) glowAt(q, [0, 3.1, 0.2], 0.9, [0.03, 0.5, 0.12])
    seatsOut.push({ m, a: -0.7, b: 0.7, y: 0.26, z: -0.9, row: 0, rows: 1, share: 0.9, stand: true, team: [0.62, 0.17, 0.006], roof: 2.4 })
  }

  /** Scaffold for television cameras. */
  function camera(m, h = 7) {
    for (const x of [-0.9, 0.9]) for (const z of [-0.9, 0.9]) add(tube([[x, 0, z], [x, h + 1.1, z]], 0.045, 5), C.alu, m)
    for (let y = 0.3; y < h; y += 1.9) {
      for (const sg of [-1, 1]) {
        add(tube([[-0.9, y, sg * 0.9], [0.9, y + 1.9, sg * 0.9]], 0.026, 4), C.alu, m)
        add(tube([[sg * 0.9, y + 1.9, -0.9], [sg * 0.9, y, 0.9]], 0.026, 4), C.alu, m)
      }
    }
    add(block(2.1, 0.12, 2.1, { bottom: true }), { color: [0.24, 0.17, 0.1], surf: SURF.planks, rough: 0.8 }, m, M.t(0, h, 0))
    for (const z of [-0.95, 0.95]) add(block(1.9, 0.05, 0.05), C.alu, m, M.t(0, h + 1.05, z))
    add(block(1.9, 0.75, 0.04), paint([0.012, 0.085, 0.4]), m, M.t(0, h + 0.5, 0.98))
    // camera on its tripod
    add(tube([[0.2, h, 0.2], [0.2, h + 1.25, 0.2]], 0.05, 5), C.dark, m)
    add(block(0.32, 0.36, 0.7, { bottom: true }), C.dark, m, M.t(0.2, h + 1.45, 0.25))
    add(cyl(0.13, 0.5, 9), C.dark, m, M.t(0.2, h + 1.45, 0.5), M.ry(-Math.PI / 2))
    add(block(2.6, 0.06, 2.6, { bottom: true }), { color: [0.55, 0.55, 0.53], rough: 0.7 }, m, M.t(0, h + 2.7, 0), M.rx(0.1))
    for (const x of [-0.9, 0.9]) for (const z of [-0.9, 0.9]) add(block(0.04, 1.7, 0.04), C.alu, m, M.t(x, h + 1.85, z))
    seatsOut.push({ m, a: -0.5, b: -0.2, y: h + 0.06, z: -0.3, row: 0, rows: 1, share: 1.2, stand: true, team: [0.03, 0.03, 0.035], roof: 2.5 })
  }

  /** Portal over the start line with working lights. half: distance of the legs. */
  function portal(m, half, { clear = 7.2, title = 'portal', sub = 'start', lights = true } = {}) {
    const w = half + 1.5
    const L = w * 2
    for (const sg of [-1, 1]) {
      add(block(2.2, 0.8, 2.6), C.concrete, m, M.t(sg * w, 0.1, 0))
      add(block(1.3, clear + 2.6, 1.7), C.white, m, M.t(sg * w, (clear + 2.6) / 2, 0))
      add(block(0.34, clear + 2.62, 1.74), C.red, m, M.t(sg * (w - 0.5), (clear + 2.6) / 2, 0))
      add(block(0.08, clear - 0.4, 0.1), { color: [1, 0.96, 0.9], surf: SURF.lamp, glow: GLOW.always, alpha: lit ? 0.35 : 0.2 }, m, M.t(sg * (w - 0.7), clear / 2 + 0.4, 0.84))
      print('crest', 1.2, 1.2, M.mul(m, M.t(sg * w, 4.2, 0.87)))
    }
    add(block(L + 1.6, 2.5, 1.9, { bottom: true }), C.dark, m, M.t(0, clear + 1.4, 0))
    add(block(L + 1.7, 0.22, 2), C.red, m, M.t(0, clear + 2.7, 0))
    add(block(L + 1.7, 0.12, 2, { bottom: true }), C.white, m, M.t(0, clear + 0.1, 0))
    for (const [z, turn] of [[0.96, 0], [-0.96, Math.PI]]) {
      const q = M.mul(m, M.t(0, clear + 1.42, z), M.ry(turn))
      print(title, 9.6, 1.92, q, { glow: GLOW.always, alpha: lit ? 0.34 : 0.2 })
      const room = (L - 10.4) / 2
      for (const sg of [-1, 1]) if (room > 2.4) print(sub, room - 0.3, Math.min(1.5, (room - 0.3) * 0.1875 * 1.6), M.mul(q, M.t(sg * (5 + room / 2), 0, 0)), { glow: GLOW.always, alpha: lit ? 0.3 : 0.18 })
    }
    if (lights) {
      const lens = lathe([[-0.02, 0.2], [0.05, 0.19], [0.1, 0.12], [0.12, 0]], 14)
      add(block(7.4, 0.12, 0.3, { bottom: true }), C.steel, m, M.t(0, clear - 0.09, 0.62))
      for (let i = 0; i < 5; i++) {
        const q = M.mul(m, M.t((i - 2) * 1.35, clear - 0.98, 0.7))
        add(box(0.78, 1.7, 0.34, 0.08, 1), C.dark, q)
        add(block(0.12, 0.34, 0.12), C.steel, q, M.t(0, 0.95, -0.05))
        for (const y of [0.54, 0, -0.54]) {
          const g = lens.clone()
          for (let k = 0; k < g.nv; k++) {
            g.uv[k * 2] = i
            g.uv[k * 2 + 1] = 0
          }
          add(g, { color: [0.3, 0.02, 0.02], rough: 0.3, glow: GLOW.start }, q, M.t(0, y, 0.18), M.ry(-Math.PI / 2))
        }
      }
    }
    return { w, top: clear + 2.8, bottom: clear + 0.1 }
  }

  /** Footbridge for spectators with stair towers behind the barriers. */
  function bridge(m, left, right, [s1, s2], { clear = 7.3 } = {}) {
    const L = left + right
    const mid = (right - left) / 2
    add(block(L, 0.5, 3, { bottom: true }), C.white, m, M.t(mid, clear + 0.25, 0))
    add(block(L, 0.3, 3.6, { bottom: true }), C.white, m, M.t(mid, clear + 4, 0))
    for (const [z, turn, name] of [[1.5, 0, s1], [-1.5, Math.PI, s2]]) {
      add(block(L, 1.9, 0.14), C.dark, m, M.t(mid, clear + 1.2, z))
      add(block(L, 0.12, 0.18), C.red, m, M.t(mid, clear + 2.2, z))
      const n = Math.max(1, Math.floor(L / 11))
      for (let i = 0; i < n; i++) print(i % 2 ? s2 : name, 9.4, 1.76, M.mul(m, M.t(mid + ((i - (n - 1) / 2) * L) / n, clear + 1.2, z * 1.06), M.ry(turn)), { glow: GLOW.always, alpha: lit ? 0.3 : 0.12 })
      for (let x = -left; x <= right + 0.01; x += L / Math.round(L / 3)) add(block(0.1, 3.6, 0.1), C.steel, m, M.t(x, clear + 2.2, z))
    }
    for (const [x, sg] of [[-left, -1], [right, 1]]) {
      // tower with flights of stairs
      for (const dx of [0.3, 3.6]) for (const z of [-1.5, 1.5]) add(block(0.26, clear + 4, 0.26), C.white, m, M.t(x + sg * dx, (clear + 4) / 2, z))
      const n = 4
      for (let i = 0; i < n; i++) {
        const y0 = (clear * i) / n
        const y1 = (clear * (i + 1)) / n
        const [xa, xb] = i % 2 ? [3.4, 0.5] : [0.5, 3.4]
        const len = Math.hypot(xb - xa, y1 - y0)
        const a = Math.atan2(y1 - y0, sg * (xb - xa))
        add(block(len, 0.22, 1.2, { bottom: true }), { ...C.slab, surf: MS.steps }, m, M.t(x + (sg * (xa + xb)) / 2, (y0 + y1) / 2, i % 2 ? -0.75 : 0.75), M.rz(a))
        add(block(len, 0.07, 0.07), C.steel, m, M.t(x + (sg * (xa + xb)) / 2, (y0 + y1) / 2 + 1.05, i % 2 ? -1.4 : 1.4), M.rz(a))
      }
      add(block(4.2, 0.3, 3.6, { bottom: true }), C.white, m, M.t(x + sg * 1.95, clear + 4, 0))
      print('crest', 2.4, 2.4, M.mul(m, M.t(x + sg * 1.95, clear + 2, 1.7)))
    }
    seatsOut.push({ m, a: -left + 1, b: right - 1, y: clear + 0.5, z: 0.7, row: 0, rows: 1, share: 0.35, stand: true, roof: 3.6 })
  }

  /** Arch in the shape of half a racing tyre. R: clear radius. */
  function tyreArch(m, R, { width = 2.6 } = {}) {
    const seg = 48
    const T = 2.5
    const h = width / 2
    const prof = [[-h, R], [-h, R + 0.55], [-h * 0.98, R + T * 0.72], [-h * 0.72, R + T], [h * 0.72, R + T], [h * 0.98, R + T * 0.72], [h, R + 0.55], [h, R]]
    // axis along the course: the lathe turns around x, so x becomes z
    const turn = M.basis([0, 0, 1], [1, 0, 0], [0, 1, 0])
    add(lathe(prof, seg, { arc: Math.PI }), { color: [0.024, 0.024, 0.026], rough: 0.75 }, m, turn)
    add(lathe([[h * 0.999, R], [-h * 0.999, R]], seg, { arc: Math.PI }), { color: [0.1, 0.1, 0.1], rough: 0.7 }, m, turn)
    for (const x of [-0.62, 0, 0.62]) add(lathe([[x - 0.07, R + T + 0.02], [x + 0.07, R + T + 0.02]], seg, { arc: Math.PI }), { color: [0.01, 0.01, 0.01], rough: 0.9 }, m, turn)
    // bent lettering and a yellow ring on both sidewalls
    const [u0, v0, u1, v1] = signs.uv('tyreText')
    for (const side of [1, -1]) {
      const g = new Geo(80, 240)
      const n = 40
      const span = 0.8
      for (let i = 0; i <= n; i++) {
        const t = i / n
        const a = Math.PI / 2 + side * (0.5 - t) * Math.PI * span
        for (const [r, v] of [[R + 0.52, v0], [R + 1.78, v1]]) g.v(Math.cos(a) * r, Math.sin(a) * r, side * (h + 0.03), 0, 0, side, lerp(u0, u1, t), v)
        if (i) {
          const k = g.nv - 4
          g.quad(k, k + 2, k + 3, k + 1)
        }
      }
      kit.add(g, { color: [1, 1, 1], surf: SURF.sign, glow: GLOW.always, alpha: lit ? 0.4 : 0.05 }, m)
      const ring = new Geo(98, 288)
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI
        for (const r of [R + 0.06, R + 0.3]) ring.v(Math.cos(a) * r, Math.sin(a) * r, side * (h + 0.02), 0, 0, side, a * r, r - R)
        if (i) {
          const k = ring.nv - 4
          if (side > 0) ring.quad(k, k + 1, k + 3, k + 2)
          else ring.quad(k, k + 2, k + 3, k + 1)
        }
      }
      kit.add(ring, paint([0.6, 0.32, 0.01]), m)
    }
    for (const sg of [-1, 1]) add(block(T + 1.6, 1.4, width + 1.2), C.concrete, m, M.t(sg * (R + T / 2), 0.1, 0))
  }

  /** Mast with a bank of floodlights, dozens of them stand around the course: few triangles. */
  function flood(m, h, { arm = 1.2, wide = 3.4 } = {}) {
    add(tube([[0, -0.5, 0], [0, h, 0]], t => lerp(0.2, 0.1, t), 6, { caps: false }), { ...C.steel, color: [0.3, 0.31, 0.32] }, m)
    add(block(0.9, 0.9, 0.9), C.concrete, m, M.t(0, 0.1, 0))
    const q = M.mul(m, M.t(0, h, arm * 0.4), M.rx(0.62))
    for (const y of [-0.42, 0.42]) add(block(wide, 0.74, 0.2, { bottom: true }), C.dark, q, M.t(0, y, 0))
    const lens = lit ? { color: [1, 0.97, 0.9], surf: SURF.lamp, glow: GLOW.lamps, alpha: 1 } : { color: [0.34, 0.36, 0.38], rough: 0.12, metal: 0.6 }
    for (let i = 0; i < 8; i++) add(face(wide / 4 - 0.2, 0.56, [0, 0, 1, 1]), lens, q, M.t((((i % 4) - 1.5) * wide) / 4, i < 4 ? -0.42 : 0.42, 0.11))
    if (lit) glowAt(q, [0, 0, 0.5], 2.6, [1.15, 1.1, 1])
  }

  /** Large screen on a steel frame, returns the frame of its picture. */
  function screenFrame(m, w, h, lift = 4) {
    add(block(w + 0.5, h + 0.5, 0.7), C.dark, m, M.t(0, lift + h / 2, -0.4))
    for (const x of [-w * 0.36, w * 0.36]) {
      add(block(0.4, lift + h, 0.4), C.steel, m, M.t(x, (lift + h) / 2, -1))
      add(tube([[x, 0.2, -4], [x, lift + h * 0.7, -1]], 0.12, 6), C.steel, m)
    }
    add(block(w * 0.9, 0.7, 4.4), C.concrete, m, M.t(0, 0.2, -2.3))
    return M.mul(m, M.t(0, lift + h / 2, 0))
  }

  /** Braking distance board or bend number on two short posts. */
  function board(m, name, w, h, lift = 0.7) {
    print(name, w, h, M.mul(m, M.t(0, lift + h / 2, 0.05)))
    add(block(w + 0.06, h + 0.06, 0.06), C.dark, m, M.t(0, lift + h / 2, 0))
    for (const x of [-w * 0.32, w * 0.32]) add(block(0.07, lift + h * 0.5, 0.07), C.steel, m, M.t(x, (lift + h * 0.5) / 2 - 0.1, -0.06))
  }

  /** Starting tree of a drag strip, lamps driven by the start light uniform. */
  function tree(m) {
    add(block(0.9, 0.35, 0.9), paint([0.6, 0.42, 0.02]), m, M.t(0, 0.17, 0))
    add(block(0.22, 3.1, 0.22), C.dark, m, M.t(0, 1.6, 0))
    const lens = lathe([[-0.02, 0.11], [0.03, 0.1], [0.06, 0.06], [0.07, 0]], 12)
    for (const sg of [-1, 1]) {
      add(box(0.36, 2.5, 0.2, 0.05, 1), C.dark, m, M.t(sg * 0.32, 1.85, 0))
      const rows = [2.9, 2.62, 2.28, 1.98, 1.68, 1.32, 0.98]
      rows.forEach((y, i) => {
        const g = lens.clone()
        for (let k = 0; k < g.nv; k++) {
          g.uv[k * 2] = i
          g.uv[k * 2 + 1] = sg
        }
        const bulb = i < 5 ? [1, 0.45, 0.03] : i === 5 ? [0.04, 1, 0.2] : [1, 0.03, 0.02]
        add(g, { color: bulb, rough: 0.3, glow: i < 5 ? GLOW.neon : i === 5 ? GLOW.water : GLOW.blink, surf: SURF.lamp, alpha: 0.5 }, m, M.t(sg * 0.32, y, 0.1), M.ry(-Math.PI / 2))
      })
    }
  }

  /** Winners' balcony above the pit lane. */
  function podium(m, w = 13) {
    add(block(w, 0.4, 4.6, { bottom: true }), C.white, m, M.t(0, 5.24, 2.2))
    for (const x of [-w / 2 + 0.6, w / 2 - 0.6]) add(block(0.5, 5.1, 0.5), C.white, m, M.t(x, 2.55, 4))
    add(block(w, 4.2, 0.3), C.dark, m, M.t(0, 7.5, -0.6))
    const names = ['volta', 'krato', 'kestrel', 'helio', 'lumora', 'meridian', 'oktara', 'tessaro', 'zendo']
    for (let i = 0; i < 9; i++) print(names[i], w * 0.31, w * 0.31 * 0.1875, M.mul(m, M.t(((i % 3) - 1) * w * 0.325, 6.35 + Math.floor(i / 3) * 1.05, -0.43)))
    print('podium', 5.4, 1.08, M.mul(m, M.t(0, 10.2, -0.38)), { glow: GLOW.always, alpha: 0.24 })
    add(block(5.8, 1.3, 0.24), C.dark, m, M.t(0, 10.2, -0.55))
    for (const [x, h, c] of [[0, 1.1, [0.6, 0.4, 0.04]], [-1.7, 0.8, [0.45, 0.46, 0.48]], [1.7, 0.55, [0.35, 0.17, 0.06]]]) {
      add(block(1.6, h, 1.3), C.white, m, M.t(x, 5.44 + h / 2, 1.4))
      add(block(1.62, 0.12, 1.32), paint(c), m, M.t(x, 5.44 + h, 1.4))
    }
    add(block(w, 0.95, 0.05), { ...C.glass, color: [0.35, 0.42, 0.45] }, m, M.t(0, 5.95, 4.45))
    add(block(w, 0.07, 0.1), C.alu, m, M.t(0, 6.46, 4.45))
    seatsOut.push({ m, a: -w / 2 + 0.6, b: w / 2 - 0.6, y: 5.45, z: 3.7, row: 0, rows: 1, share: 0.7, stand: true, roof: 0 })
  }

  /** Legs of a big wheel, the wheel itself is returned as a part that can turn. */
  function ferris(m, R = 18) {
    const h = R + 3.5
    for (const z of [-2.6, 2.6]) {
      for (const sg of [-1, 1]) add(tube([[0, h, z * 0.75], [sg * R * 0.52, 0, z * 1.5]], 0.34, 8), C.white, m)
      add(tube([[-R * 0.3, h * 0.42, z * 1.18], [R * 0.3, h * 0.42, z * 1.18]], 0.16, 6), C.white, m)
    }
    add(lathe([[-2.4, 0.001], [-2.4, 0.9], [2.4, 0.9], [2.4, 0.001]], 14), C.red, m, M.t(0, h, 0), M.ry(Math.PI / 2))
    add(block(R * 1.2, 0.5, 9), C.concrete, m, M.t(0, 0.1, 0))
    add(block(R * 0.5, 0.3, 4), C.white, m, M.t(0, 3.1, 3.4))
    for (const x of [-R * 0.22, R * 0.22]) add(block(0.2, 3, 0.2), C.white, m, M.t(x, 1.5, 5))
    const n = 18
    const bulb = lit ? { color: [1, 0.55, 0.22], surf: SURF.lamp, glow: GLOW.lamps, alpha: 0.45 } : C.white
    const mesh = kit.moving(k => {
      for (const z of [-1.3, 1.3]) {
        const ring = r => Array.from({ length: 37 }, (_, i) => [Math.cos((i / 36) * 6.2832) * r, Math.sin((i / 36) * 6.2832) * r, z])
        k.add(tube(ring(R), 0.16, 5), C.white)
        k.add(tube(ring(R * 0.86), 0.09, 4), bulb)
        for (let i = 0; i < n; i++) {
          const a = (i / n) * 6.2832
          k.add(tube([[Math.cos(a) * 0.9, Math.sin(a) * 0.9, z], [Math.cos(a) * R, Math.sin(a) * R, z]], 0.07, 4), i % 2 ? bulb : C.white)
        }
      }
      const cabin = ellipsoid(1.5, 1.35, 1.35, 10, 7)
      const tones = [[0.55, 0.02, 0.03], [0.6, 0.6, 0.58], [0.02, 0.12, 0.42], [0.62, 0.36, 0.02]]
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.5) / n) * 6.2832
        k.add(cabin, { color: tones[i % 4], rough: 0.3 }, M.t(Math.cos(a) * (R + 1.1), Math.sin(a) * (R + 1.1), 0))
        k.add(ellipsoid(1.53, 0.72, 1.38, 10, 5), { ...C.glass, color: [0.05, 0.06, 0.07] }, M.t(Math.cos(a) * (R + 1.1), Math.sin(a) * (R + 1.1) + 0.12, 0))
      }
    })
    return { mesh, hub: M.mul(m, M.t(0, h, 0)) }
  }

  /** Airship with a sponsor's name on both flanks, nose towards -z. */
  function airship() {
    return kit.moving(k => {
      const turn = M.ry(Math.PI / 2)
      const L = 19
      const R = 5.4
      const prof = Array.from({ length: 19 }, (_, i) => {
        const t = -1 + (i / 18) * 2
        return [t * L, R * Math.sqrt(Math.max(0, 1 - Math.abs(t) ** (t < 0 ? 2.3 : 1.75))) + 0.001]
      })
      k.add(lathe(prof, 20), { color: [0.62, 0.62, 0.61], rough: 0.38 }, turn)
      k.add(lathe(prof.slice(12).map(([x, r]) => [x, r + 0.03]), 20), { color: [0.5, 0.014, 0.018], rough: 0.38 }, turn)
      for (let i = 0; i < 4; i++) k.add(extrude([[0, 0], [5.4, 0.4], [5.8, 3.6], [3, 3.6]], 0.3), { color: [0.5, 0.014, 0.018], rough: 0.4 }, M.mul(M.rz((i * Math.PI) / 2 + Math.PI / 4), M.basis([0, 0, 1], [0, 1, 0], [-1, 0, 0]), M.t(12.4, 2.2, 0)))
      k.add(box(1.7, 1.6, 6, 0.5), { color: [0.3, 0.31, 0.33], rough: 0.4 }, M.t(0, -R - 0.5, -2))
      k.add(box(1.74, 0.6, 5, 0.2), { ...C.glass, color: [0.03, 0.035, 0.04] }, M.t(0, -R - 0.35, -2.3))
      // the lettering follows the curved flank
      const [u0, v0, u1, v1] = signs.uv('kestrel')
      for (const sg of [-1, 1]) {
        const g = new Geo(64, 96)
        for (let i = 0; i <= 10; i++) {
          for (const [q, v] of [[-0.36, v0], [0, (v0 + v1) / 2], [0.36, v1]]) {
            const z = (i / 10 - 0.5) * 17 - 1
            const t = z / L
            const r = R * Math.sqrt(Math.max(0, 1 - Math.abs(t) ** (t < 0 ? 2.3 : 1.75))) + 0.06
            g.v(sg * Math.cos(q) * r, Math.sin(q) * R, z, sg * Math.cos(q), Math.sin(q), 0, sg > 0 ? lerp(u1, u0, i / 10) : lerp(u0, u1, i / 10), v)
          }
          if (!i) continue
          const a = g.nv - 6
          for (let j = 0; j < 2; j++) {
            if (sg > 0) g.quad(a + j, a + j + 1, a + j + 4, a + j + 3)
            else g.quad(a + j, a + j + 3, a + j + 4, a + j + 1)
          }
        }
        k.add(g, { color: [1, 1, 1], surf: SURF.sign, glow: GLOW.lamps, alpha: 0.1 })
      }
    })
  }

  return { stand, garage, podium, ferris, airship, gableEnd, tower, timing, truck, motorhome, pagoda, stall, post, camera, portal, bridge, tyreArch, flood, screenFrame, board, tree, print, add, seats: seatsOut, lamps }
}

/** Single seater without a brand, small enough to fill the garages. */
export function racer(kit) {
  const body = extrude([[-2.5, 0.12], [-2.45, 0.24], [-1.2, 0.42], [-0.5, 0.52], [0.1, 0.5], [0.35, 0.92], [0.7, 0.98], [2.1, 0.44], [2.3, 0.3], [2.3, 0.1]], 0.62)
  const pods = extrude([[-0.5, 0.08], [-0.35, 0.42], [0.2, 0.5], [1.5, 0.34], [1.8, 0.1]], 1.5)
  const turn = M.ry(-Math.PI / 2)
  return (m, a, b, vis) => {
    const put = (g, s, ...q) => kit.add(g, s, M.mul(m, ...q), vis)
    put(body, { color: a, rough: 0.25 }, turn)
    put(pods, { color: b, rough: 0.25 }, turn)
    put(block(1.95, 0.05, 0.5), { color: b, rough: 0.3 }, M.t(0, 0.16, -2.4))
    put(block(1.1, 0.06, 0.4), { color: b, rough: 0.3 }, M.t(0, 1, 2.35))
    for (const x of [-0.55, 0.55]) put(block(0.04, 0.75, 0.55), { color: a, rough: 0.3 }, M.t(x, 0.72, 2.3))
    for (const x of [-1, 1]) for (const z of [-1.7, 1.6]) put(wheel, C.rubber, M.t(x * 0.88 - (x > 0 ? 0 : 0.33) + 0.02, 0.36, z))
  }
}

/** Seeded random choice helper for the placement code. */
export const picker = name => {
  const r = makeRng(name)
  const f = (a, b) => (b === undefined ? a[Math.floor(r() * a.length) % a.length] : a + r() * (b - a))
  f.r = r
  return f
}
