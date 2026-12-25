// Tyres, rims, brake discs and calipers. Axis of rotation is x, +x is the outer face.
import { clamp, lerp, smooth, TAU } from '../core/math.js'
import { append, box, computeNormals, ellipsoid, Geo, lathe, M, tube, V } from '../core/geo.js'
import { Bucket } from '../core/bucket.js'
import { PAT } from './materials.js'
import { sportRims } from './parts-sport.js'
import { superRims } from './parts-super.js'

const C = {
  rubber: { color: [0.014, 0.014, 0.015], rough: 0.92, metal: 0 },
  sidewall: { color: [0.02, 0.02, 0.021], rough: 0.68, metal: 0, pattern: PAT.tyre },
  tread: { color: [0.02, 0.02, 0.02], rough: 0.95, metal: 0, pattern: PAT.tread },
  silver: { color: [0.62, 0.63, 0.65], rough: 0.28, metal: 1 },
  polished: { color: [0.82, 0.83, 0.85], rough: 0.12, metal: 1 },
  graphite: { color: [0.11, 0.115, 0.125], rough: 0.32, metal: 0.9 },
  black: { color: [0.018, 0.018, 0.02], rough: 0.24, metal: 0.55 },
  bronze: { color: [0.42, 0.25, 0.11], rough: 0.3, metal: 1 },
  gold: { color: [0.72, 0.48, 0.14], rough: 0.28, metal: 1 },
  white: { color: [0.78, 0.79, 0.8], rough: 0.35, metal: 0.1 },
  dark: { color: [0.02, 0.02, 0.022], rough: 0.6, metal: 0.5 },
  disc: { color: [0.42, 0.41, 0.4], rough: 0.3, metal: 1, pattern: PAT.disc },
  ceramic: { color: [0.16, 0.15, 0.145], rough: 0.36, metal: 0.65, pattern: PAT.disc },
  hat: { color: [0.05, 0.05, 0.055], rough: 0.5, metal: 0.6 }
}

// spokes without bevels, set while coarse levels of `lean` wheels are built
let plain = false

/** One spoke as a bevelled beam following fn(t) = { r, a, w, z, h }. */
function beam(steps, fn) {
  const g = new Geo()
  const rings = []
  for (let i = 0; i <= steps; i++) {
    const { r, a, w, x, h } = fn(i / steps)
    const b = Math.min(w * 0.32, 0.006)
    const at = (off, depth) => {
      const q = a + Math.asin(clamp(off / Math.max(r, 0.01), -0.9, 0.9))
      return [x - depth, Math.cos(q) * r, Math.sin(q) * r]
    }
    rings.push(plain ? [at(-w * 1.05, h), at(-w, 0), at(w, 0), at(w * 1.05, h)] : [at(-w * 1.05, h), at(-w, b * 1.2), at(-w + b, 0), at(w - b, 0), at(w, b * 1.2), at(w * 1.05, h)])
  }
  // separate strips keep the bevels crisp
  for (let e = 0; e < rings[0].length - 1; e++) {
    const base = g.nv
    for (let i = 0; i <= steps; i++) {
      for (const p of [rings[i][e], rings[i][e + 1]]) g.v(p[0], p[1], p[2], 0, 0, 0, i / steps, e / 5)
    }
    for (let i = 0; i < steps; i++) {
      const k = base + i * 2
      g.quad(k, k + 2, k + 3, k + 1)
    }
  }
  return computeNormals(g)
}
const around = (g, n, phase = 0) => {
  const out = new Geo(g.nv * n, g.ni * n)
  for (let i = 0; i < n; i++) append(out, g, M.rx(phase + (i / n) * TAU))
  return out
}

/**
 * Pressed rim disc with n openings between the radii r1 and r2. x(r): face of the disc,
 * rc: radius of the opening centres, hole(angle): size of an opening, 0 = outwards.
 */
function pierced({ n, r1, r2, rc, x, hole, depth = 0.02 }, q) {
  const half = (Math.PI / n) * rc
  const side = q > 2 ? 4 : 2
  const [u0, u1] = [r1 - rc, r2 - rc]
  const rim = []
  for (const [a, b] of [[[u1, -half], [u1, half]], [[u1, half], [u0, half]], [[u0, half], [u0, -half]], [[u0, -half], [u1, -half]]]) {
    for (let i = 0; i < side; i++) rim.push([lerp(a[0], b[0], i / side), lerp(a[1], b[1], i / side)])
  }
  const edge = rim.map(([u, v]) => {
    const t = Math.atan2(v, u)
    const l = hole(t)
    return [Math.cos(t) * l, Math.sin(t) * l]
  })
  const wide = (p, k) => [p[0] * k, p[1] * k]
  const rings = [edge.map(p => [...p, depth]), edge.map(p => [...p, 0.004]), edge.map(p => [...wide(p, 1.05), 0]), rim.map(p => [...p, 0])]
  const g = new Geo()
  for (let k = plain ? 1 : 0; k < 3; k++) {
    if (plain && k === 1) continue
    const base = g.nv
    const m = rim.length
    for (let i = 0; i <= m; i++) {
      for (const [u, v, sink] of [rings[plain && k === 2 ? 1 : k][i % m], rings[k + 1][i % m]]) {
        const [r, a] = [rc + u, v / rc]
        g.v(x(r) - sink, Math.cos(a) * r, Math.sin(a) * r, 0, 0, 0, i / m, k / 3)
      }
    }
    for (let i = 0; i < m; i++) g.quad(base + i * 2, base + i * 2 + 1, base + i * 2 + 3, base + i * 2 + 2)
  }
  computeNormals(g)
  // the face takes its normals from the profile, so that sectors join without a star pattern
  for (let i = g.nv - (rim.length + 1) * 2; i < g.nv; i++) {
    const [, y, z] = [0, 1, 2].map(k => g.pos[i * 3 + k])
    const r = Math.hypot(y, z)
    const n = V.norm([1, ((x(r - 0.002) - x(r + 0.002)) / 0.004) * (y / r), ((x(r - 0.002) - x(r + 0.002)) / 0.004) * (z / r)])
    g.nor.set(n, i * 3)
  }
  return g
}
/** Radius of a rounded polygon from edges [angle, distance]; p = roundness, high is sharp. */
const facets = (edges, p) => t => edges.reduce((s, [a, d]) => s + Math.max(0, Math.cos(t - a) / d) ** p, 0) ** (-1 / p)

/**
 * Rim face designs. R is the rim radius, f the outer face x of the rim lip, hub the
 * recessed hub face x. Each returns [[geo, finish], ...].
 */
const RIMS = {
  // five split spokes, the APEX signature wheel
  split5: (R, f, hub, q) => {
    const one = side =>
      beam(q, t => ({
        r: lerp(0.052, R * 0.975, t),
        a: side * lerp(0.1, 0.235, smooth(0.05, 1, t)),
        w: lerp(0.019, 0.0125, t) + 0.006 * smooth(0.85, 1, t),
        x: lerp(hub, f - 0.006, Math.pow(t, 0.72)) + 0.01 * Math.sin(t * Math.PI),
        h: lerp(0.036, 0.022, t)
      }))
    const g = append(one(1), one(-1))
    return [[around(g, 5), 'main']]
  },
  // ten slim spokes in pairs
  twin10: (R, f, hub, q) => {
    const one = side =>
      beam(q, t => ({
        r: lerp(0.05, R * 0.975, t),
        a: side * lerp(0.06, 0.115, t),
        w: lerp(0.0125, 0.0085, t) + 0.005 * smooth(0.88, 1, t),
        x: lerp(hub, f - 0.008, Math.pow(t, 0.6)),
        h: 0.026
      }))
    return [[around(append(one(1), one(-1)), 10), 'main']]
  },
  // swept turbine blades
  turbine: (R, f, hub, q) => {
    const one = beam(q + 2, t => ({
      r: lerp(0.05, R * 0.98, t),
      a: 0.55 * t * t,
      w: lerp(0.011, 0.026, t),
      x: lerp(hub, f - 0.006, Math.pow(t, 0.8)),
      h: lerp(0.03, 0.018, t)
    }))
    return [[around(one, 14), 'main']]
  },
  // motorsport mesh with Y shaped ends
  mesh: (R, f, hub, q) => {
    const stem = beam(3, t => ({ r: lerp(0.05, R * 0.56, t), a: 0, w: lerp(0.012, 0.009, t), x: lerp(hub, hub + (f - hub) * 0.45, t), h: 0.024 }))
    const arm = side =>
      beam(q, t => ({
        r: lerp(R * 0.54, R * 0.975, t),
        a: side * lerp(0, TAU / 28, t),
        w: lerp(0.008, 0.0085, t) + 0.004 * smooth(0.85, 1, t),
        x: lerp(hub + (f - hub) * 0.43, f - 0.012, t),
        h: 0.02
      }))
    return [[around(append(append(stem, arm(1)), arm(-1)), 14), 'main']]
  },
  // classic five spoke muscle wheel with polished lip
  classic5: (R, f, hub, q) => {
    const one = beam(q, t => ({
      r: lerp(0.05, R * 0.86, t),
      a: 0,
      w: lerp(0.036, 0.027, smooth(0, 0.6, t)) + 0.012 * smooth(0.8, 1, t),
      x: lerp(hub + 0.012, f - 0.035, Math.pow(t, 0.8)),
      h: 0.034
    }))
    return [[around(one, 5), 'main']]
  },
  // steel look disc with round holes, off road
  beadlock: (R, f, hub, q) => {
    const one = beam(q, t => ({ r: lerp(0.05, R * 0.9, t), a: 0, w: lerp(0.026, 0.034, t), x: lerp(hub, f - 0.03, smooth(0, 0.7, t)), h: 0.03 }))
    const bolts = new Geo()
    for (let i = 0; i < 24; i++) append(bolts, box(0.012, 0.014, 0.014, 0.003, 1), M.mul(M.rx((i / 24) * TAU), M.t(f + 0.003, R * 0.95, 0)))
    return [[around(one, 8), 'main'], [bolts, 'accent']]
  },
  // aero disc for electric cars: closed blades with slits
  aero: (R, f, hub, q) => {
    const one = beam(q, t => ({
      r: lerp(0.055, R * 0.975, t),
      a: 0.12 * t,
      w: lerp(0.02, R * 0.43, Math.pow(t, 1.15)),
      x: lerp(hub, f - 0.004, Math.pow(t, 0.5)),
      h: 0.014
    }))
    const edge = beam(q, t => ({ r: lerp(0.08, R * 0.96, t), a: 0.12 * t, w: 0.0045, x: lerp(hub, f - 0.004, Math.pow(t, 0.5)) + 0.004, h: 0.006 }))
    return [[around(one, 7), 'main'], [around(edge, 7), 'accent']]
  },
  // centre lock race wheel with ten straight forged spokes
  forged: (R, f, hub, q) => {
    const one = beam(q, t => ({
      r: lerp(0.045, R * 0.98, t),
      a: 0,
      w: lerp(0.017, 0.0095, smooth(0, 0.7, t)) + 0.006 * smooth(0.85, 1, t),
      x: lerp(hub, f - 0.004, Math.pow(t, 0.62)),
      h: lerp(0.034, 0.02, t)
    }))
    return [[around(one, 10), 'main']]
  },
  // friendly retro disc: ring of round holes and a domed hub cap in the accent finish
  dial: (R, f, hub, q) => {
    const x = r => lerp(hub + 0.012, f - 0.012, smooth(0.07, R * 0.6, r)) - 0.012 * smooth(R * 0.8, R * 0.97, r)
    const n = 9
    const ring = pierced({ n, r1: R * 0.47, r2: R * 0.86, rc: R * 0.665, x, hole: () => R * 0.142 }, q)
    const line = (a, b, m) => Array.from({ length: m + 1 }, (_, i) => { const r = lerp(a, b, i / m); return [x(r), r] })
    const m = plain ? 1 : 3
    const seg = plain ? 18 : 36
    const disc = append(lathe(line(R * 0.98, R * 0.86, m > 1 ? 2 : 1), seg), lathe(line(R * 0.47, 0.05, m), seg))
    const cap = lathe([[hub + 0.006, 0.088], [hub + 0.022, 0.084], [hub + 0.036, 0.064], [hub + 0.044, 0.034], [hub + 0.046, 0]], seg)
    return [[append(around(ring, n), disc), 'main'], [cap, 'accent']]
  },
  // rally wheel: flat face with rounded windows
  rally: (R, f, hub, q) => {
    const x = r => lerp(hub, f - 0.008, smooth(0.045, R * 0.5, r))
    const n = 8
    const hole = facets([[0, R * 0.19], [Math.PI, R * 0.2], [1.36, R * 0.19], [-1.36, R * 0.19]], 9)
    const ring = pierced({ n, r1: R * 0.36, r2: R * 0.93, rc: R * 0.66, x, hole, depth: 0.026 }, q)
    const seg = plain ? 16 : 32
    const disc = append(lathe([[f - 0.012, R * 0.985], [f - 0.008, R * 0.93]], seg), lathe([[x(R * 0.36), R * 0.36], [x(R * 0.26), R * 0.26], [x(0.05), 0.05]], seg))
    return [[append(around(ring, n), disc), 'main']]
  },
  // honeycomb: six large hexagonal openings leave broad angular spokes
  hexa: (R, f, hub, q) => {
    const x = r => lerp(hub, f - 0.006, clamp((r - 0.07) / (R * 0.55 - 0.07), 0, 1))
    const n = 6
    const hole = facets([0, 1, 2, 3, 4, 5].map(i => [(i / 6) * TAU, R * 0.235]), 22)
    const ring = pierced({ n, r1: R * 0.31, r2: R * 0.94, rc: R * 0.635, x, hole, depth: 0.03 }, q)
    const seg = plain ? 12 : 30
    const disc = append(lathe([[f - 0.012, R * 0.985], [f - 0.006, R * 0.94]], seg), lathe([[x(R * 0.31), R * 0.31], [x(0.05), 0.05]], seg))
    return [[append(around(ring, n), disc), 'main']]
  },
  // five paws with three claws each
  claw: (R, f, hub, q) => {
    const one = k =>
      beam(q, t => ({
        r: lerp(0.05, R * 0.975, t),
        a: k * lerp(0.13, 0.235, t) + 0.2 * t * t,
        w: lerp(0.0135, k ? 0.0075 : 0.0125, t) + 0.004 * smooth(0.88, 1, t),
        x: lerp(hub, f - 0.005 - Math.abs(k) * 0.008, Math.pow(t, 0.7)),
        h: lerp(0.034, 0.02, t)
      }))
    return [[around(one(0), 5), 'main'], [around(append(one(1), one(-1)), 5), 'accent']]
  },
  // lightning: broad spokes with a double kink
  bolt: (R, f, hub, q) => {
    const kink = [0, 0.05, 0.13, -0.045, -0.02, 0.03, 0.08]
    const one = beam(q > 2 ? 6 : 3, t => {
      const i = Math.min(5, Math.floor(t * 6 + 1e-6))
      return {
        r: lerp(0.05, R * 0.965, t),
        a: lerp(kink[i], kink[i + 1], t * 6 - i),
        w: lerp(0.026, 0.021, smooth(0, 0.6, t)) + 0.006 * smooth(0.85, 1, t),
        x: lerp(hub, f - 0.008, Math.pow(t, 0.7)),
        h: 0.03
      }
    })
    return [[around(one, 6), 'main']]
  }
}
Object.assign(RIMS, sportRims({ beam, around, pierced, coarse: () => plain }), superRims({ around, coarse: () => plain }))
export const RIM_STYLES = Object.keys(RIMS)
export const RIM_FINISHES = Object.keys(C)

/**
 * spec: { r, w, rim (radius of the rim), style, finish, accent, disc, ceramic, center }
 * lean (set by `lean` designs): fewer segments, simplified tread and backside.
 * Returns the spinning assembly for the right hand side (outer face +x), centred on the hub.
 */
export function buildWheel(spec, lod = 0) {
  const b = new Bucket()
  const { r, w, lean } = spec
  const R = spec.rim ?? r * 0.735
  const seg = (lean ? [54, 24, 14, 10] : [64, 36, 20])[lod] ?? 14
  const h = w / 2
  const f = h - 0.012
  const side = (1 - R / r) * r
  // tyre: rounded shoulders, bulging sidewall, circumferential grooves on LOD 0
  const sw = dir => [
    [dir * (h - 0.016), R + 0.002],
    [dir * (h - 0.006), R + side * 0.12],
    [dir * (h + 0.002), R + side * 0.36],
    [dir * (h + 0.001), R + side * 0.6],
    [dir * (h - 0.008), R + side * 0.82],
    [dir * (h - 0.022), r - 0.006]
  ]
  const thinner = (p, keep) => (lean && lod > 0 ? p.filter((_, i) => keep.includes(i)) : p)
  const wallProfile = thinner(sw(1), lod > 1 ? [0, 5] : [0, 2, 4, 5])
  const inner = lean ? sw(-1).filter((_, i) => i === 0 || i === 3 || i === 5).reverse() : sw(-1).reverse()
  const g1 = lathe(wallProfile.slice().reverse(), seg)
  // v runs from tread to rim, the pattern expects 0 at the rim
  for (let i = 0; i < g1.nv; i++) {
    g1.uv[i * 2] = 1 - g1.uv[i * 2]
    g1.uv[i * 2 + 1] = 1 - g1.uv[i * 2 + 1]
  }
  b.add(g1, C.sidewall)
  if (lod < 2) b.add(lathe(inner.slice().reverse(), seg, {}), C.rubber)
  const tw = h - 0.022
  let tread = []
  if (lod === 0) {
    const grooves = spec.slick ? [] : lean ? [-0.42, 0.42] : [-0.55, -0.19, 0.19, 0.55]
    tread.push([-tw, r - 0.006], [-tw + 0.012, r - 0.001])
    for (const k of grooves) {
      const c = k * tw
      tread.push([c - 0.006, r, true], [c - 0.0045, r - 0.008, true], [c + 0.0045, r - 0.008, true], [c + 0.006, r, true])
    }
    tread.push([tw - 0.012, r - 0.001], [tw, r - 0.006])
  } else tread = lean && lod > 1 ? [[-tw, r - 0.002], [tw, r - 0.002]] : [[-tw, r - 0.006], [-tw * 0.8, r], [tw * 0.8, r], [tw, r - 0.006]]
  b.add(lathe(tread, seg), spec.slick ? C.rubber : C.tread)
  // barrel and lip
  const main = C[spec.finish] || C.silver
  const accent = C[spec.accent] || main
  const barrel = [
    [-h + 0.02, R + 0.004],
    [-h + 0.02, R - 0.012],
    [-h * 0.3, R - 0.03],
    [f - 0.05, R - 0.03],
    [f - 0.02, R - 0.014],
    [f - 0.003, R - 0.009],
    [f + 0.004, R - 0.002],
    [f, R + 0.005]
  ]
  b.add(lathe(thinner(barrel, lod > 1 ? [3, 6] : [2, 4, 6, 7]).reverse(), seg), lod > 1 ? main : { ...accent })
  const hub = f - (spec.dish ?? 0.05)
  if (lean && lod > 1) {
    // from afar: flat spokes in front of the brake disc, or one plain face
    const dark = { color: main.color.map(c => c * 0.3), rough: 0.5, metal: 0.6 }
    b.add(lathe([[f - 0.05, R - 0.03], [f - 0.05, 0]], seg), lod > 2 ? { color: main.color.map(c => c * 0.55), rough: 0.4, metal: 0.8 } : dark)
    plain = true
    if (lod < 3) for (const [g] of (RIMS[spec.style] || RIMS.split5)(R, f, hub, 1)) b.add(topFaces(g), main)
    plain = false
    return b
  }
  if (lod < 3) {
    const design = RIMS[spec.style] || RIMS.split5
    plain = !!lean && lod > 0
    for (const [g, role] of design(R, f, hub, (lean ? [6, 2] : [7, 4, 2])[lod] ?? 2)) b.add(g, role === 'accent' ? accent : main)
    plain = false
  }
  // hub, lug nuts or centre lock
  b.add(lathe([[hub - 0.05, 0.075], [hub - 0.012, 0.07], [hub + 0.004, 0.058], [hub + 0.007, 0.036]], Math.max(12, seg >> 1)), main)
  if (lod < 2) {
    b.add(lathe([[hub + 0.004, 0.034], [hub + 0.012, 0.031], [hub + 0.013, 0.0]], 20), C.black)
    if (spec.centerLock) {
      b.add(lathe([[hub + 0.005, 0.03], [hub + 0.034, 0.026], [hub + 0.036, 0.012], [hub + 0.03, 0.0]], 6), { color: spec.lockColor || [0.5, 0.02, 0.02], rough: 0.3, metal: 0.9 })
    } else if (lod === 0) {
      const nut = lathe([[0, 0.0085], [0.012, 0.0085], [0.015, 0.006], [0.015, 0]], 6)
      for (let i = 0; i < 5; i++) b.add(nut, C.polished, M.mul(M.rx((i / 5) * TAU + 0.31), M.t(hub + 0.002, 0.05, 0)))
      b.add(box(0.008, 0.012, 0.03, 0.002, 1), C.dark, M.mul(M.rx(1.1), M.t(f - 0.012, R - 0.026, 0)))
    }
  }
  // brake disc spins with the wheel
  const dr = spec.disc ?? R * 0.82
  const dx = f - 0.115
  const face = spec.ceramic ? C.ceramic : C.disc
  b.add(lathe([[dx - 0.015, dr], [dx + 0.015, dr], [dx + 0.015, dr * 0.58]], Math.max(16, seg)), face)
  b.add(lathe([[dx - 0.015, dr * 0.58], [dx - 0.015, dr]], Math.max(16, seg >> 1)), face)
  if (lod < 2) b.add(lathe([[dx + 0.013, dr * 0.6], [dx + 0.03, dr * 0.52], [dx + 0.05, 0.075]], seg >> 1), C.hat)
  // backing plate hides the hollow barrel from inside
  const back = lean && lod ? 12 : 24
  b.add(lathe([[-h + 0.034, R - 0.028], [-h + 0.034, 0.02]], back), C.dark)
  if (lod < 2) b.add(lathe([[-h + 0.03, 0.02], [-h + 0.03, R - 0.028]], back), C.dark)
  return b
}

/** Keeps only the outward facing strips of rim spokes. */
function topFaces(g) {
  const out = new Geo()
  for (let i = 0; i < g.ni; i += 3) {
    const t = [g.idx[i], g.idx[i + 1], g.idx[i + 2]]
    if (t.every(v => g.nor[v * 3] < 0.6)) continue
    const q = t.map(v => out.v(...[0, 1, 2].map(k => g.pos[v * 3 + k]), 1, 0, 0))
    out.tri(...q)
  }
  return out
}

/** Calipers and hubs do not spin. Right hand side, sits behind the axle. */
export function buildCaliper(spec, lod = 0) {
  const b = new Bucket()
  const R = spec.rim ?? spec.r * 0.735
  const f = spec.w / 2 - 0.012
  const dr = spec.disc ?? R * 0.82
  const dx = f - 0.115
  const arc = 0.62
  const n = lod ? 4 : 10
  const g = new Geo()
  const rows = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const a = (t - 0.5) * arc * 2
    const end = 1 - Math.pow(Math.abs(t - 0.5) * 2, 6) * 0.45
    const top = dr + 0.018 * end
    const low = dr * 0.72
    const hw = 0.052 * (0.86 + 0.14 * end)
    const prof = [[-hw, low], [-hw, top - 0.01], [-hw + 0.012, top], [hw - 0.012, top], [hw, top - 0.012], [hw, low]]
    rows.push(prof.map(([x, r]) => [dx + x, Math.cos(a) * r, Math.sin(a) * r]))
  }
  for (let e = 0; e < 5; e++) {
    const base = g.nv
    for (const row of rows) for (const p of [row[e], row[e + 1]]) g.v(p[0], p[1], p[2])
    for (let i = 0; i < n; i++) {
      const k = base + i * 2
      g.quad(k, k + 2, k + 3, k + 1)
    }
  }
  for (const [row, s] of [[rows[0], 1], [rows[n], -1]]) {
    const ids = row.map(p => g.v(p[0], p[1], p[2]))
    for (let i = 1; i < 5; i++) s > 0 ? g.tri(ids[0], ids[i], ids[i + 1]) : g.tri(ids[0], ids[i + 1], ids[i])
  }
  computeNormals(g)
  const turn = M.rx(spec.caliperAngle ?? Math.PI * 0.5)
  b.add(g, { color: spec.caliper || [0.55, 0.02, 0.02], rough: 0.32, metal: 0.25 }, turn)
  if (!lod) {
    for (const o of [-0.3, 0, 0.3]) b.add(ellipsoid(0.01, 0.018, 0.018, 10, 6), { color: [0.1, 0.1, 0.1], rough: 0.4, metal: 0.6 }, M.mul(turn, M.rx(o), M.t(dx + 0.05, dr * 0.86, 0)))
    b.add(tube([[dx - 0.05, 0, 0], [dx - 0.16, 0, 0]], 0.05, 12), C.dark)
    b.add(tube([[dx - 0.12, 0.02, -0.02], [-0.35, 0.05, 0.03]], 0.02, 8), C.dark)
    b.add(tube([[dx - 0.12, -0.06, 0.02], [-0.4, -0.05, 0.16]], 0.016, 8), C.dark)
  }
  return b
}
