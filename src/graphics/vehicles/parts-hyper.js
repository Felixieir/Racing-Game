// Bolt on parts of the hyper cars: flying blades, venturi tunnels, wings on pylons, fins and
// panels that stand free of the body. Pure geometry in vehicle space, see parts.js.
import { curve, lerp, TAU } from '../core/math.js'
import { append, extrude, Geo, grid, M, transform, V } from '../core/geo.js'
import { roundPoly } from './features.js'
import { ribbon } from './designs/brands-sport.js'

/** Every column of a table becomes a smooth curve over the rows, t runs 0..1. */
const track = rows => {
  const f = rows[0].map((_, k) => curve(rows.map((r, i) => [i, r[k]])))
  return t => f.map(c => c(t * (rows.length - 1)))
}
const pow = (x, e) => Math.sign(x) * Math.abs(x) ** e
/** Matrix for outlines drawn in the side view as [z, y], extruded across the car at x. */
const upright = (x = 0, y = 0, z = 0) => M.mul(M.t(x, y, z), [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0])
/** Picks a value per level of detail, the last one also serves the coarser levels. */
const per = (lod, ...list) => list[Math.min(lod, list.length - 1)]

/**
 * Free flying blade with a lens shaped section. rows: [x, y, z, across x, y, z, width, thickness],
 * the path runs smoothly through all rows. Closed by hiding both ends inside the body.
 */
export function blade(rows, { steps = 24, round = 12, flat = 0.62 } = {}) {
  const at = track(rows)
  const rings = Array.from({ length: steps + 1 }, (_, i) => {
    const v = i / steps
    const q = at(v)
    const t = V.norm(V.sub(at(Math.min(1, v + 0.004)).slice(0, 3), at(Math.max(0, v - 0.004)).slice(0, 3)))
    const a = [q[3], q[4], q[5]]
    const s = V.norm(V.mad(a, t, -V.dot(a, t)))
    return { p: q.slice(0, 3), s, up: V.cross(t, s), w: q[6] / 2, h: q[7] / 2 }
  })
  return grid(round, steps, (u, v) => {
    const f = rings[Math.round(v * steps)]
    const a = u * TAU
    return V.mad(V.mad(f.p, f.s, pow(Math.cos(a), flat) * f.w), f.up, Math.sin(a) * f.h)
  }, { closeU: true })
}

/**
 * Venturi tunnels below the tail, two channels beside a keel. z: [start, end], x: [keel, outer
 * wall], y: [floor, roof at the end], top: upper edge of the end face, bow: sweep of the end face
 * at the outer wall, fins: strakes per side, low: lower edge of keel and outer wall at the end.
 */
export function tunnels(h, { z: [z0, z1], x: [x0, x1], y: [y0, y1], top = y1 + 0.05, low = y0 + 0.05, bow = 0.08, fins = 2, style = h.STYLE.carbon, finStyle = h.STYLE.carbon }) {
  const { trim, lod, planar } = h
  if (lod > 2) return
  const [nu, nv] = per(lod, [14, 10], [8, 4], [6, 2])
  const end = x => z1 - bow * (x / x1) ** 2
  const wall = v => lerp(y0, low, v)
  const roof = v => lerp(y0, y1, 0.35 * v + 0.65 * v * v)
  // section with a flat roof and rounded corners
  const at = (u, v) => {
    const a = u * 2 - 1
    const x = lerp(x0, x1, (1 + pow(Math.sin((a * Math.PI) / 2), 0.55)) / 2)
    return [x, lerp(wall(v), roof(v), Math.max(0, Math.cos((a * Math.PI) / 2)) ** 0.42), lerp(z0, end(x), v)]
  }
  for (const s of [-1, 1]) {
    const m = s > 0 ? null : M.s(-1, 1, 1)
    trim.add(planar(grid(nu, nv, at, { flipped: true }), 0, 2), style, m)
    trim.add(planar(grid(nu, 1, (u, v) => { const p = at(u, 1); return [p[0], lerp(p[1], top, v), p[2]] }), 0, 1), style, m)
    if (lod < 2) for (let i = 0; i < fins; i++) {
      const x = lerp(x0, x1, (i + 1) / (fins + 1))
      const e = end(x)
      const l = [[e - 0.46, y0 + 0.012], [e + 0.012, low - 0.005], [e + 0.03, lerp(low, y1, 0.55)], [e + 0.006, y1 + 0.004], [e - 0.46, lerp(y0, y1, 0.2)]]
      trim.add(planar(transform(extrude(l, 0.007, lod ? 0 : 0.0015), upright(x)), 2, 1), finStyle, m)
    }
  }
  // keel and outer walls
  const keel = (a, b) => trim.add(planar(grid(2, 1, (u, v) => { const x = lerp(a, b, u); return [x, lerp(low, top, v), end(Math.abs(x)) + 0.001] }), 0, 1), style)
  keel(-x0, x0)
}

/** Closed aerofoil outline, trailing edge first, over the upper side: [share of the chord, height]. */
const foil = (n, thick, camber) => Array.from({ length: n * 2 + 1 }, (_, i) => {
  const c = (1 + Math.cos((i / n) * Math.PI)) / 2
  const t = 5 * thick * (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c ** 3 - 0.1036 * c ** 4)
  return [c, (i <= n ? t + 0.004 * c : -t) - camber * Math.sin(Math.PI * c)]
})
/**
 * Wing whose plan, front view and twist follow curves over the share a = 0..1 of the half span.
 * chord, lift (height offset), sweep (offset along z) and angle: number or function of a.
 */
function aerofoil({ span, chord, y, z, angle = 0.1, lift = 0, sweep = 0, thick = 0.11, camber = 0.05, seg = 20, n = 9 }) {
  const f = q => (typeof q === 'function' ? q : () => q)
  const [ch, li, sw, an] = [chord, lift, sweep, angle].map(f)
  const prof = foil(n, thick, camber)
  const m = prof.length - 1
  const at = (i, a) => {
    const k = Math.abs(a)
    const [c, s, l] = [Math.cos(an(k)), Math.sin(an(k)), ch(k)]
    const [p, q] = [(prof[i][0] - 0.5) * l, prof[i][1] * l]
    return [(a * span) / 2, y + li(k) + q * c + p * s, z + sw(k) + p * c - q * s]
  }
  const g = grid(m, seg, (u, v) => {
    const [i, a] = [Math.round(u * m), v * 2 - 1]
    return [...at(i, a), (a * span) / 2, prof[i][0] * ch(Math.abs(a))]
  }, { flipped: true })
  // flat tips
  for (const s of [-1, 1]) {
    const tip = new Geo()
    for (let i = 0; i <= m; i++) tip.v(...at(i, s), s, 0, 0, 0, prof[i][0] * ch(1))
    for (let i = 0; i < n; i++) {
      const [a, b, c, d] = [i, i + 1, m - i - 1, m - i]
      if (s > 0) tip.quad(a, d, c, b)
      else tip.quad(a, b, c, d)
    }
    append(g, tip)
  }
  return g
}
/**
 * Complete wing for `spoilers[].build(h)`: aerofoil options plus style, flap (options of a second
 * element), pylons { x, line: [[z, y], ...] from the body to the wing, width(t), thick, style } and
 * plate { shape: [[z, y], ...] around the wing tip, thick, style }.
 */
export function pylonWing(h, { style = null, flap, pylons, plate, ...o }) {
  const { paint, trim, lod, planar, STYLE } = h
  const put = (g, st) => (st ? trim.add(planar(g, 0, 2), st) : paint.add(planar(g, 0, 2), STYLE.paint))
  const detail = { seg: per(lod, 22, 8, 4), n: per(lod, 9, 5, 3) }
  put(aerofoil({ ...o, ...detail }), style)
  if (flap) put(aerofoil({ ...o, ...detail, ...flap }), flap.style ?? style)
  const flat = (shape, x, thick, st, bevel) => {
    const g = transform(extrude(shape, thick, lod ? 0 : bevel), upright(x))
    if (st) trim.add(planar(g, 2, 1), st)
    else paint.add(g, STYLE.paint)
  }
  for (const s of [-1, 1]) {
    for (const p of pylons || []) flat(ribbon(p.line.flatMap((q, i, l) => (i && lod < 2 ? [0.5, 1].map(k => [lerp(l[i - 1][0], q[0], k), lerp(l[i - 1][1], q[1], k)]) : [q])), p.width ?? 0.09), s * p.x, p.thick ?? 0.012, p.style === undefined ? STYLE.gloss : p.style, 0.003)
    if (plate) flat(roundPoly(plate.shape, plate.round ?? 0.03, per(lod, 4, 1)), s * (o.span / 2 + (plate.thick ?? 0.01) / 2 - 0.001), plate.thick ?? 0.01, plate.style === undefined ? style || STYLE.carbon : plate.style, 0.0025)
  }
}
export { upright, per }

/** Offsets of the vertices that `onto` can reach from any of these points. */
function around(surf, points, radius = 0.09) {
  const lo = [0, 1, 2].map(a => Math.min(...points.map(p => p[a])) - radius * 4.6)
  const hi = [0, 1, 2].map(a => Math.max(...points.map(p => p[a])) + radius * 4.6)
  const out = []
  for (let k = 0; k < surf.nv * 3; k += 3) {
    const [x, y, z] = [surf.pos[k], surf.pos[k + 1], surf.pos[k + 2]]
    if (z > lo[2] && z < hi[2] && x > lo[0] && x < hi[0] && y > lo[1] && y < hi[1]) out.push(k)
  }
  return out
}
/** Smooth projection onto the vertices `near` of a surface: { p, n } next to the guide point. */
function onto(surf, near, guide, radius = 0.09) {
  let p = guide
  let n = [0, 1, 0]
  for (let round = 0; round < 3; round++) {
    let [sum, dist] = [0, 0]
    const dir = [0, 0, 0]
    const reach = radius * (round ? 1 : 2.5)
    for (const k of near) {
      const x = p[0] - surf.pos[k]
      const y = p[1] - surf.pos[k + 1]
      const z = p[2] - surf.pos[k + 2]
      const d = x * x + y * y + z * z
      if (d > reach * reach) continue
      const w = (1 / (d + 1.5e-4)) ** 2
      const [a, b, c] = [surf.nor[k], surf.nor[k + 1], surf.nor[k + 2]]
      dist += w * (x * a + y * b + z * c)
      dir[0] += w * a
      dir[1] += w * b
      dir[2] += w * c
      sum += w
    }
    if (!sum) break
    n = V.norm(dir)
    p = V.mad(p, n, -dist / sum)
  }
  return { p, n }
}
/**
 * Smooth sheet through a net of points, net[row][column] = [x, y, z]. part: share of the columns
 * that is built, so that one net can be split between paint and carbon.
 */
export function sheet(net, { nu = 10, nv = 12, part = [0, 1], flipped = false } = {}) {
  const lines = net.map(track)
  const along = Array.from({ length: nu + 1 }, (_, i) => track(lines.map(l => l(lerp(part[0], part[1], i / nu)))))
  return grid(nu, nv, (u, v) => along[Math.round(u * nu)](v), { flipped })
}
/**
 * Line of light laid into the skin without cutting it: a slim dark strip with a glowing core.
 * line: guide points, width and core: metres or function of the share along the line, type: LAMP
 * name, surf: other surface than the body, far: width of the core on the distant levels.
 */
export function inlay(h, { line, width = 0.016, core = 0.007, type = 'drl', surf = h.surf, base = h.STYLE.gloss, far = 0.014, steps = 22, lift = 0.0026, single = false, sharp = false }) {
  const { trim, both, lod, LAMP } = h
  if (lod > 2) return
  const f = q => (typeof q === 'function' ? q : () => q)
  // `sharp`: straight stretches with mitred corners, divided every 1 / steps metres
  const cut = per(lod, 1, 0.5, 0.2)
  const split = (a, b) => {
    const m = Math.max(1, Math.round(V.len(V.sub(b, a)) * steps * cut))
    return Array.from({ length: m }, (_, k) => V.mix(a, b, (k + 1) / m))
  }
  const m = per(lod, steps, Math.max(6, steps >> 1), Math.max(3, steps >> 3))
  const path = sharp ? line.flatMap((q, i) => (i ? split(line[i - 1], q) : [q])) : Array.from({ length: m + 1 }, (_, i) => track(line)(i / m))
  const n = path.length - 1
  const near = around(surf, path)
  const hits = path.map(q => onto(surf, near, q))
  const loop = V.len(V.sub(path[0], path[n])) < 1e-4
  const rows = hits.map(({ p, n: up }, i) => {
    const [a, b] = [hits[i - 1] || (loop && hits[n - 1]), hits[i + 1] || (loop && hits[1])]
    const [s, e] = [a && V.norm(V.sub(p, a.p)), b && V.norm(V.sub(b.p, p))]
    const t = V.norm(V.add(s || e, e || s))
    return { p, up, side: V.mul(V.norm(V.cross(up, t)), 1 / Math.max(0.5, V.dot(t, s || e))) }
  })
  const strip = (w, high) => grid(1, n, (u, v) => {
    const r = rows[Math.round(v * n)]
    return [...V.mad(V.mad(r.p, r.side, (u - 0.5) * f(w)(v)), r.up, high), u, v]
  }, { flipped: true })
  const put = (g, st) => (single ? trim.add(g, st) : both(trim, g, st))
  if (lod < 2 && base) put(strip(width, lod ? 0.007 : lift), base)
  if (type) put(strip(lod > 1 ? far : core, [lift + 0.0016, 0.009, 0.014][lod]), h.LAMP[type] || LAMP.drl)
}

/** Straight stretches between the knots [[z, value], ...], for bodies made of planes. */
export const straight = knots => z => {
  const n = knots.length - 1
  if (z <= knots[0][0]) return knots[0][1]
  for (let i = 0; i < n; i++) if (z <= knots[i + 1][0]) return lerp(knots[i][1], knots[i + 1][1], (z - knots[i][0]) / (knots[i + 1][0] - knots[i][0]))
  return knots[n][1]
}
/** Plane through three points as [normal, distance], facing away from the centre of the cabin. */
export const plane = (a, b, c, from = [0, 0.7, 0.3]) => {
  const n = V.norm(V.cross(V.sub(b, a), V.sub(c, a)))
  const out = V.dot(n, V.sub(a, from)) < 0 ? V.mul(n, -1) : n
  return [out, V.dot(out, a)]
}
/**
 * Cuts a rounded greenhouse like a gem, for `cabin.sculpt`: every point moves within its section
 * across the car onto the closest of the planes. axis(z): height of the middle of the section.
 */
export const facets = (planes, axis) => (x, y, z) => {
  const c = axis(z)
  let s = Infinity
  for (const [n, d] of planes) {
    const run = n[0] * x + n[1] * (y - c)
    if (run > 1e-6) s = Math.min(s, (d - n[1] * c - n[2] * z) / run)
  }
  return s === Infinity || s < 0.2 ? null : [x * (s - 1), (y - c) * (s - 1), 0]
}

/** Flat four sided face from corner points in order around it; both sides of the car if `both`. */
const face = (a, b, c, d, n = 1) => grid(n, n, (u, v) => V.mix(V.mix(a, b, u), V.mix(d, c, u), v))
/**
 * Faceted roof intake that tapers into a fin. z: [mouth, tail], width: [bottom, top] of the mouth,
 * height above the roof, y(z): roof line, end: [half width, y] at the tail, rake: overhang of the lip.
 */
export function snorkel(h, { z: [z0, z1], width: [w0, w1], height, y, end: [we, ye], rake = 0.05, lip = 0.008, style = h.STYLE.gloss }) {
  const { trim, both, lod, STYLE } = h
  if (lod > 2) return
  const base = y(z0 + rake) - 0.004
  const [b0, t0] = [[w0 / 2, base, z0 + rake], [w1 / 2, y(z0) + height, z0]]
  const [b1, t1] = [[we, y(z1) - 0.02, z1], [we, ye, z1]]
  const m = p => [-p[0], p[1], p[2]]
  both(trim, face(b0, b1, t1, t0, lod ? 1 : 3), style)
  trim.add(face(m(t0), t0, t1, m(t1), lod ? 1 : 3), style)
  // rim of the mouth, duct and its dark end
  const [bi, ti] = [[w0 / 2 - lip * 1.6, base + 0.006, z0 + rake], [w1 / 2 - lip, y(z0) + height - lip, z0 + 0.004]]
  if (lod < 2) {
    both(trim, face(b0, t0, ti, bi), style)
    trim.add(face(t0, m(t0), m(ti), ti), style)
  }
  const back = p => [p[0] * 0.8, p[1] - 0.006, p[2] + 0.16]
  const [be, te] = [[bi[0] * 0.8, base + 0.006, bi[2] + 0.12], back(ti)]
  both(trim, face(bi, ti, te, be), STYLE.soot)
  trim.add(face(ti, m(ti), m(te), te), STYLE.soot)
  trim.add(face(m(bi), bi, be, m(be)), STYLE.soot)
  trim.add(face(be, te, m(te), m(be)), STYLE.soot)
}
/**
 * Louvres over a window: slats from [x, z] inside to [x, z] outside whose rear edge stands off.
 * y(x, z): skin below, chord: length of a slat, rise: height of the rear edge.
 */
export function louvres(h, { rows, y, chord = 0.12, rise = 0.02, style }) {
  const { trim, paint, both, lod, STYLE } = h
  if (lod > 1) return
  for (const [[x0, z0], [x1, z1]] of rows) {
    const n = lod ? 1 : 3
    const at = (u, back, up) => {
      const [x, z] = [lerp(x0, x1, u), lerp(z0, z1, u) + back]
      return [x, y(x, z) + up, z]
    }
    const top = grid(n, 1, (u, v) => at(u, v * chord, 0.002 + v * rise), { flipped: true })
    const rear = grid(n, 1, (u, v) => at(u, chord, 0.002 + rise * (1 - v)), { flipped: true })
    if (style) both(trim, top, style)
    else both(paint, top, STYLE.paint)
    both(trim, rear, STYLE.black)
  }
}
