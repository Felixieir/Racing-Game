// Equipment of the rally and off-road cars ORSA, TORN and SENDA: arch cladding, lamp pods, light
// bars, roof racks, spare wheels, skid plates, mud flaps. Every builder takes the kit h that a
// design receives in `extra(h)` and adds its parts to the buckets, simplified with h.lod.
import { catmull, lerp, sat } from '../core/math.js'
import { append, box, ellipsoid, Geo, grid, lathe, M, tube, V } from '../core/geo.js'
import { roundPoly } from './features.js'
import { buildWheel } from './wheels.js'

/** Lathe axis x along n, y stays up. */
const facing = (n, at) => {
  const x = V.norm(n)
  const z = V.norm(V.cross(x, Math.abs(x[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0]))
  return M.basis(x, V.cross(z, x), z, at)
}
/** Copies a finished bucket such as a wheel. */
const merge = (dst, src, m) => {
  const start = dst.geo.nv
  append(dst.geo, src.geo, m)
  for (const [from, to, style] of src.runs) dst.runs.push([start + from, start + to, style])
}
/** Lamp face of the far levels: dark by day, lit by the head channel at night. */
const dimLamp = h => ({ color: [0.2, 0.21, 0.23], rough: 0.12, metal: 0.4, channel: h.CH.head })

/** Outer skin of the flank as height field x(z, y), as smooth as the mesh. */
function flank(surf, z0, z1) {
  const near = []
  for (let i = 0; i < surf.nv * 3; i += 3) {
    const [x, y, z] = [surf.pos[i], surf.pos[i + 1], surf.pos[i + 2]]
    if (x > 0.4 && surf.nor[i] > 0.12 && z > z0 && z < z1) near.push([x, y, z, surf.nor[i], surf.nor[i + 1], surf.nor[i + 2]])
  }
  return (z, y) => {
    let sum = 0
    let acc = 0
    for (const [px, py, pz, nx, ny, nz] of near) {
      const w = 1 / ((pz - z) ** 2 + (py - y) ** 2 + 4e-5) ** 2
      acc += (px - ((y - py) * ny + (z - pz) * nz) / Math.max(nx, 0.25)) * w
      sum += w
    }
    return acc / sum
  }
}

/**
 * Arch surround with a free outline: boxy blisters or angular cladding. a: entry of h.axles,
 * outline: [dz from the wheel centre, y] around the arch, closed below the feet; foot: heights of
 * the front and rear end; lip: outer x, a number or a function of y; outer / inner: rows
 * [metres from the outline / arch edge, 0 body .. 1 lip]. base: inner x of a wing that stands clear
 * of the body, otherwise the panel grows out of the flank. Without a style it takes the body colour.
 */
export function archPanel(h, a, { outline, round = 0.08, foot = [0.25, 0.25], lip, base: clear, outer = [[0, 0], [0.012, 0.75], [0.03, 1]], inner = [[0.016, 1], [0.003, 0.94], [0, 0.1]], hole = -0.006, style, dense = 1 }) {
  const { lod, both, paint, trim, surf, styleOf, STYLE } = h
  const R = a.Ra + hole
  const cy = a.w.r
  const poly = roundPoly(outline.map(([z, y]) => [a.z + z, y]), round, lod ? 2 : 4)
  const cast = (z0, y0, dz, dy) => {
    let best = 0
    poly.forEach(([z, y], i) => {
      const [q, p] = poly[(i + 1) % poly.length]
      const det = dz * (p - y) - dy * (q - z)
      if (Math.abs(det) < 1e-9) return
      const t = ((z - z0) * (p - y) - (y - y0) * (q - z)) / det
      const s = ((z - z0) * dy - (y - y0) * dz) / det
      if (t > best && s > -1e-6 && s < 1 + 1e-6) best = t
    })
    return best
  }
  // the feet are sampled by height, the arch by angle, corners of the outline are always met
  const stops = (lo, hi, n, keys) => {
    const list = keys.filter(k => k > lo + 0.01 && k < hi - 0.01)
    for (let i = 0; i <= n; i++) {
      const k = lerp(lo, hi, i / n)
      if (i === 0 || i === n || list.every(q => Math.abs(q - k) > (hi - lo) / n / 2.2)) list.push(k)
    }
    return list.sort((p, q) => p - q)
  }
  const n = Math.max(3, Math.round([18, 10, 6, 5][lod] * dense))
  // side 0: front, 1: rear; a foot above the wheel centre cuts the arch horizontally
  const level = (side, y) => {
    const d = side ? 1 : -1
    return [[a.z + d * cast(a.z, y, d, 0), y], [a.z + d * Math.sqrt(Math.max(0, R * R - Math.max(0, y - cy) ** 2)), y]]
  }
  const leg = side => (foot[side] > cy ? [foot[side]] : stops(foot[side], cy, lod ? 1 : 2, poly.filter(p => side === (p[0] > a.z ? 1 : 0)).map(p => p[1])).slice(0, -1)).map(y => level(side, y))
  const [t0, t1] = foot.map(y => (y > cy ? Math.asin((y - cy) / R) + 0.12 : 0))
  const path = [
    ...leg(0),
    ...stops(t0, Math.PI - t1, n, poly.filter(p => p[1] > cy).map(p => Math.atan2(p[1] - cy, a.z - p[0]))).map(t => {
      const [c, s] = [-Math.cos(t), Math.sin(t)]
      const r = cast(a.z, cy, c, s)
      return [[a.z + c * r, cy + s * r], [a.z + c * R, cy + s * R]]
    }),
    ...leg(1).reverse()
  ]
  const skin = clear ? null : flank(surf, a.z - 0.9, a.z + 0.9)
  const thinned = (rows, last) => (lod < 1 ? rows : rows.filter((_, i) => i === 0 || i === rows.length - 1 || (lod < 2 && i === last)))
  const rows = [...thinned(outer, 1).map(r => [0, ...r]), ...thinned(inner, 1).map(r => [1, ...r])]
  const pts = path.map(([o, e]) => {
    const l = Math.hypot(e[0] - o[0], e[1] - o[1]) || 1e-6
    const base = clear ?? skin(o[0], Math.max(o[1], 0.2))
    return rows.map(([side, d, f]) => {
      const t = side ? 1 - Math.min(0.5, d / l) : Math.min(0.5, d / l)
      const y = lerp(o[1], e[1], t)
      return [lerp(base - 0.003, Math.max(typeof lip === 'function' ? lip(y) : lip, base + 0.004), f), y, lerp(o[0], e[0], t)]
    })
  })
  const g = new Geo()
  const mid = pts[pts.length >> 1]
  const flat = k => k > 0 && k < rows.length - 1 && V.dot(V.norm(V.sub(mid[k], mid[k - 1])), V.norm(V.sub(mid[k + 1], mid[k]))) > 0.86
  for (let k = 0; k < rows.length - 1;) {
    let e = k + 1
    while (flat(e)) e++
    const from = k
    append(g, grid(pts.length - 1, e - k, (u, v) => pts[Math.round(u * (pts.length - 1))][from + Math.round(v * (e - from))]))
    k = e
  }
  if (clear && lod < 2) append(g, grid(pts.length - 1, 1, (u, v) => pts[Math.round(u * (pts.length - 1))][v ? rows.length - 1 : 0], { flipped: true }))
  // closed feet
  if (lod < 2) for (const [q, flipped] of [[pts[0], false], [pts[pts.length - 1], true]]) append(g, grid(rows.length - 1, 1, (u, v) => { const p = q[Math.round(u * (rows.length - 1))]; return v ? [q[0][0] - 0.02, p[1], p[2]] : p }, { flipped }))
  if (style) both(trim, g, styleOf(style, STYLE.plastic))
  else both(paint, g, STYLE.paint)
}

/** Round auxiliary lamp looking along n; pair: mirrored, shell: style of the housing, guard: stone guard. */
export function roundLamp(h, { at, n = [0, 0, -1], r = 0.08, deep = 0.07, shell = 'gloss', pair = true, guard = false }) {
  const { lod, trim, glass, both, dish, STYLE, styleOf } = h
  const put = pair ? both : (b, g, st, m) => b.add(g, st, m)
  const m = facing(n, at)
  if (lod > 1) {
    put(trim, lathe([[-deep, r * 0.6], [0, r]], lod > 2 ? 5 : 8), styleOf(shell), m)
    put(trim, lathe([[0, r], [0.004, 0]], lod > 2 ? 5 : 8), dimLamp(h), m)
    return
  }
  const seg = lod ? 12 : 22
  put(trim, lathe(lod ? [[-deep, r * 0.4], [-deep * 0.45, r * 0.94], [0.008, r * 1.03]] : [[-deep, 0], [-deep * 0.95, r * 0.5], [-deep * 0.62, r * 0.86], [-deep * 0.15, r * 1.02], [0.008, r * 1.03], [0.01, r * 0.94]], seg), styleOf(shell), m)
  dish({ add: (g, st, k) => put(trim, g, st, k) }, V.mad(at, V.norm(n), 0.004), n, r * 0.9, deep * 0.7, lod)
  put(glass, lathe(lod ? [[0.006, r * 0.96], [0.014, 0]] : [[0.006, r * 0.96], [0.013, r * 0.5], [0.014, 0]], seg), STYLE.lens, m)
  if (guard && !lod) for (const a of [0, Math.PI / 2]) put(trim, tube([[0.012, -r * 0.99, 0], [0.024, -r * 0.4, 0], [0.024, r * 0.4, 0], [0.012, r * 0.99, 0]], 0.0035, 4), STYLE.black, M.mul(m, M.rx(a)))
}

/**
 * Housing with a row of round lamps in front of the nose. lamps: [[x, r], ...] on the right half,
 * at: [y, z] of the front edge on the centre line, half: half width, bow: set back of the ends,
 * deep: length. The outline swells around every lamp like the knuckles of a paw.
 */
export function lampPod(h, { lamps, at: [y0, z0], half, bow = 0.08, deep = 0.3, margin = 0.02, waist = 0.8, drop = 0.02, rake = 0, shell = 'gloss', style }) {
  const { lod, paint, trim, STYLE, styleOf } = h
  const put = (g, st = style) => (st ? trim.add(g, styleOf(st)) : paint.add(g, STYLE.paint))
  const zAt = x => z0 + bow * (x / half) ** 2
  const all = lamps.flatMap(([x, r]) => (x ? [[-x, r], [x, r]] : [[x, r]]))
  // half height: full at the lamps, `waist` in between
  const tall = x => {
    const big = Math.max(...all.map(q => q[1]))
    return Math.max(big * waist, ...all.map(([c, r]) => lerp(big * waist, r, Math.cos(Math.min(1, Math.abs(x - c) / (r * 1.25)) * Math.PI * 0.5) ** 0.7))) + margin
  }
  const seg = [52, 24, 14, 8][lod]
  const ring = (u, grow, back) => {
    const t = u * Math.PI * 2
    const [c, s] = [Math.cos(t), Math.sin(t)]
    const x = Math.sign(c) * Math.abs(c) ** 0.42 * half
    const hh = tall(x) * Math.abs(s) ** 0.42
    return [x * grow, y0 + Math.sign(s) * hh * grow - back * drop - rake * 0, zAt(x) + back * deep]
  }
  const rows = lod > 1 ? [[1, 0], [0.86, 1]] : [[0.955, 0.15], [0.965, 0.01], [0.985, 0], [1, 0.03], [1, 0.4], [0.86, 1]]
  put(grid(seg, rows.length - 1, (u, v) => ring(u, ...rows[Math.round(v * (rows.length - 1))])))
  const n = lod ? 8 : 22
  const front = grid(lod > 1 ? 4 : n, 1, (u, v) => {
    const x = (u * 2 - 1) * half * 0.955
    const e = (1 - Math.min(1, Math.abs(u * 2 - 1)) ** (2 / 0.42)) ** 0.21
    return [x, y0 + (v ? 1 : -1) * tall(x) * 0.955 * e, zAt(x) + (lod > 1 ? 0 : 0.044)]
  }, { flipped: true })
  trim.add(front, STYLE.black)
  for (const [x, r] of lamps) roundLamp(h, { at: [x, y0, zAt(x) - 0.004], n: [x * 0.22, 0.01, -1], r, deep: 0.05, shell, pair: x > 0 })
}

/** Mud flaps behind the wheels. x: centre, w: width, y: [lower, upper edge], text: { lines, size } on the rear pair. */
export function mudFlaps(h, { x, w = 0.23, y = [0.1, 0.3], gap = 0.012, tilt = -0.1, style = 'black', text, front = true }) {
  const { lod, trim, both, axles, styleOf, strokes, STYLE } = h
  if (lod > 2) return
  for (const [i, a] of axles.entries()) {
    if (!i && !front) continue
    const at = M.mul(M.t(x[i] ?? x, (y[0] + y[1]) / 2, a.z + a.Ra + gap), M.rx(tilt))
    both(trim, box(w, y[1] - y[0], 0.01, 0, 1), styleOf(style), at)
    if (!i || !text || lod) continue
    const g = strokes(text.lines.map(l => l.map(p => [p[0] * text.size, p[1] * text.size])), text.size * 0.2)
    const wide = Math.max(...text.lines.flat().map(p => p[0])) * text.size
    for (const s of [-1, 1]) trim.add(g, styleOf(text.style, STYLE.chrome), M.mul(M.t(s * (x[i] ?? x), (y[0] + y[1]) / 2, a.z + a.Ra + gap), M.rx(tilt), M.t(-wide / 2, -text.size / 2 + (text.up ?? 0), 0.006)))
  }
}

/** Skid plate rolling under the nose. path: [y, z] from the front edge backwards, half: half width at both ends. */
export function skidPlate(h, { path, half = [0.4, 0.46], bow = 0.08, ribs = 5, style = 'satin' }) {
  const { lod, trim, styleOf, STYLE } = h
  if (lod > 2) return
  const at = (a, t, lift = 0) => {
    const k = t * (path.length - 1)
    const i = Math.min(path.length - 2, Math.floor(k))
    const [p, q] = [path[i], path[i + 1]]
    const [y, z] = [lerp(p[0], q[0], k - i), lerp(p[1], q[1], k - i)]
    return [a * lerp(half[0], half[1], t), y - lift + 0.02 * a ** 4 * (1 - t), z - lift + bow * a * a * (1 - t)]
  }
  const n = path.length - 1
  trim.add(grid(lod ? 4 : 10, lod ? n : n * 2, (u, v) => at(u * 2 - 1, v)), styleOf(style))
  trim.add(grid(lod ? 4 : 10, 1, (u, v) => { const p = at(u * 2 - 1, 0); return v ? [p[0], p[1] + 0.006, p[2] + 0.012] : p }, { flipped: true }), styleOf(style))
  // pressed beads
  if (!lod) for (let i = 0; i < ribs; i++) {
    const a = lerp(-0.72, 0.72, ribs === 1 ? 0.5 : i / (ribs - 1))
    trim.add(tube([0.06, 0.3, 0.6, 0.9].map(t => at(a, t, 0.001)), 0.011, 5, { flat: 0.6 }), STYLE.black)
  }
}

/** Single wiper of a rally screen. from, to: [x, y] on the windscreen, pivot: [x, y] of the arm. */
export function wiper(h, { from, to, pivot }) {
  const { lod, trim, nearest, cabin, STYLE, s } = h
  if (lod) return
  const [b, t] = [s.d.cabin.front.base, s.d.cabin.front.top]
  const on = ([x, y], out) => {
    const q = nearest(cabin, x, y, lerp(b[0], t[0], sat((y - b[1]) / (t[1] - b[1]))))
    return V.mad([x, y, q.p[2] - ((x - q.p[0]) * q.n[0] + (y - q.p[1]) * q.n[1]) / q.n[2]], q.n, out)
  }
  const mix = k => [lerp(from[0], to[0], k), lerp(from[1], to[1], k)]
  trim.add(tube([0, 0.25, 0.5, 0.75, 1].map(k => on(mix(k), 0.01)), 0.0065, 4), STYLE.rubber)
  trim.add(tube([on(pivot, 0.03), on(mix(0.12), 0.03), on(mix(0.5), 0.02)], k => lerp(0.012, 0.006, k), 5), STYLE.black)
}

/** Tow eye below the bumper, path in the plane x. */
export function towHook(h, { x, y, z, dir = -1, size = 0.05, style = { color: [0.5, 0.016, 0.014], rough: 0.5, metal: 0 } }) {
  if (h.lod > 1) return
  const s = size
  h.trim.add(tube([[x, y + s * 0.7, z - dir * 0.1], [x, y + s * 0.7, z + dir * s * 0.5], [x, y, z + dir * s], [x, y - s * 0.7, z + dir * s * 0.5], [x, y - s * 0.8, z - dir * 0.1]], 0.0085, h.lod ? 4 : 7), h.styleOf(style))
}

/** Closed loop of a rectangle with round corners in the plane y. */
const loop = (half, z0, z1, y, r, n) =>
  [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]].flatMap(([sx, sz, from]) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const t = ((from + (i / n) * 90) * Math.PI) / 180
      return [sx * (half - r) + Math.cos(t) * r, y, (sz > 0 ? z1 - r : z0 + r) + Math.sin(t) * r]
    })
  )

/**
 * Roof rack with slats between two frames. z: [front, rear], half: half width, lift: floor above
 * the crown of the roof, rail: height of the upper frame. Returns the height of the floor.
 */
export function roofRack(h, { z: [z0, z1], half, lift = 0.05, rail = 0.075, slats = 7, feet = 3, r = 0.013, round = 0.09, style = 'black' }) {
  const { lod, trim, both, nearest, cabin, styleOf, s } = h
  const st = styleOf(style)
  const roof = (x, z) => nearest(cabin, x, s.d.height + 0.02, z).p[1]
  const y = Math.max(roof(0, z0), roof(0, (z0 + z1) / 2), roof(0, z1)) + lift
  const [mid, long] = [(z0 + z1) / 2, z1 - z0]
  if (lod > 2) {
    trim.add(box(half * 2, 0.05, long, 0, 1), st, M.t(0, y + 0.02, mid))
    return y
  }
  const sides = [6, 4, 3][lod]
  const steps = [4, 2, 1][lod]
  for (const k of lod > 1 ? [rail] : [0, rail]) trim.add(tube(loop(half, z0, z1, y + k, round, steps), lod > 1 ? r * 1.3 : r, sides, { closed: true }), st)
  const n = [slats, Math.ceil(slats * 0.7), 3][lod]
  for (let i = 0; i < n; i++) trim.add(box(half * 2 - 0.01, 0.014, Math.min(0.07, (long / n) * 0.62), 0, 1), st, M.t(0, y, lerp(z0 + 0.09, z1 - 0.09, i / (n - 1))))
  if (lod > 1) return y
  // posts and feet
  const posts = lod ? 2 : 4
  for (let i = 0; i < posts; i++) both(trim, box(0.016, rail, 0.016, 0, 1), st, M.t(half, y + rail / 2, lerp(z0 + round, z1 - round, i / (posts - 1))))
  for (let i = 0; i < feet; i++) {
    const z = lerp(z0 + 0.12, z1 - 0.12, i / (feet - 1))
    const b = roof(half - 0.02, z) - 0.02
    both(trim, box(0.035, y - b, 0.08, 0, 1), st, M.t(half - 0.02, (y + b) / 2, z))
  }
  return y
}

/**
 * LED bar of square reflectors looking forwards. at: [y, z] of the front edge on the centre line,
 * half: half width, cells per side, bow: set back of the ends. shift > 0 tears the bar in two
 * halves at a slanted gap, the right one sits higher.
 */
export function lightBar(h, { at: [y, z], half, height = 0.075, deep = 0.06, cells = 6, bow = 0.03, shift = 0, slant = 0.03, style = 'black' }) {
  const { lod, trim, glass, styleOf, STYLE, LAMP } = h
  const hh = height / 2
  for (const s of [-1, 1]) {
    // t: 0 centre .. 1 end, v: -1 .. 1 upwards, d: depth behind the front edge
    const at = (t, v, d) => [s * lerp(shift ? 0.012 : 0, half, t) + slant * v * (shift ? 1 : 0) * (1 - t), y + s * shift + v * hh, z + bow * t * t + d]
    const front = (t0, t1, v0, v1, d, d1 = d) => grid(1, 1, (a, b) => at(lerp(t1, t0, s > 0 ? a : 1 - a), lerp(v0, v1, b), b > 0.5 ? d1 : d))
    const n = lod > 1 ? 1 : 4
    const ring = lod ? [[-1, 0], [1, 0], [1, 1], [-1, 1], [-1, 0]] : [[-0.82, 0], [0.82, 0], [1, 0.12], [1, 0.75], [0.6, 1], [-0.6, 1], [-1, 0.75], [-1, 0.12], [-0.82, 0]]
    trim.add(grid(ring.length - 1, n, (a, b) => { const q = ring[Math.round(a * (ring.length - 1))]; return at(b, q[0], q[1] * deep) }, { flipped: s > 0 }), styleOf(style))
    for (const t of [0, 1]) trim.add(grid(1, 1, (a, b) => at(t, a * 2 - 1, b * deep), { flipped: (s > 0) === (t > 0) }), styleOf(style))
    if (lod > 1) {
      trim.add(front(0.03, 0.97, -0.75, 0.75, -0.003), dimLamp(h))
      continue
    }
    const k = lod ? Math.ceil(cells / 2) : cells
    for (let i = 0; i < k; i++) {
      const [a, b] = [(i + 0.08) / k * 0.95 + 0.025, (i + 0.92) / k * 0.95 + 0.025]
      const [c, d] = [lerp(a, b, 0.26), lerp(a, b, 0.74)]
      trim.add(front(a, b, 0.36, 0.76, 0.0, -0.003), STYLE.chrome)
      trim.add(front(a, b, -0.76, -0.36, -0.003, 0.0), STYLE.chrome)
      trim.add(front(a, c, -0.36, 0.36, -0.002), STYLE.chrome)
      trim.add(front(d, b, -0.36, 0.36, -0.002), STYLE.chrome)
      const core = front(c, d, -0.36, 0.36, -0.003)
      for (let q = 0; q < core.nv; q++) core.uv[q * 2 + 1] = 0.8
      trim.add(core, LAMP.beam)
    }
    glass.add(front(0.01, 0.99, -0.84, 0.84, -0.007), STYLE.lens)
  }
}

/** Spare wheel with its axis along n. spec as in `rims`, plus r, w and rim. */
export function spareWheel(h, { at, n = [0, 0, 1], spec }) {
  const { lod, trim } = h
  if (lod > 2) {
    trim.add(lathe([[-spec.w / 2, spec.r * 0.9], [spec.w / 2, spec.r * 0.96], [spec.w / 2, 0]], 8), h.STYLE.rubber, facing(n, at))
    return
  }
  merge(trim, buildWheel({ disc: 0.05, dish: 0.04, lean: true, ...spec }, lod + 1), facing(n, at))
}

/** Raised air intake: path of the duct from the wing up the windscreen pillar, the head looks forwards. */
export function snorkel(h, { path, r = 0.036, head = [0.1, 0.1, 0.15], style = 'plastic' }) {
  const { lod, trim, styleOf, STYLE } = h
  if (lod > 2) return
  const line = lod < 2 ? catmull(path, lod ? 2 : 4, false) : path
  trim.add(tube(line, r, [10, 6, 4][lod]), styleOf(style))
  const [x, y, z] = path[path.length - 1]
  const [w, t, l] = head
  trim.add(box(w, t, l, lod ? 0 : 0.026, 2), styleOf(style), M.t(x, y + t * 0.3, z - l * 0.2))
  if (lod < 2) trim.add(grid(1, 1, (u, v) => [x - (u - 0.5) * w * 0.78, y + t * (0.3 + (v - 0.5) * 0.74), z - l * 0.7 - 0.002, u * w, v * t]), STYLE.mesh)
}

/** Rock rails below the doors with tread pads. */
export function rockRails(h, { x, y, z: [z0, z1], r = 0.032, style = 'black' }) {
  const { lod, trim, both, styleOf } = h
  if (lod > 2) return
  const path = [[x - 0.16, y + 0.05, z0], [x - 0.02, y, z0 + 0.12], [x, y, z0 + 0.22], [x, y, z1 - 0.22], [x - 0.02, y, z1 - 0.12], [x - 0.16, y + 0.05, z1]]
  both(trim, tube(lod > 1 ? [path[0], path[1], path[4], path[5]] : path, r, [8, 5, 3][lod]), styleOf(style))
  if (lod) return
  for (const t of [0.27, 0.5, 0.73]) both(trim, box(0.06, 0.012, 0.16, 0.004, 1), h.STYLE.rubber, M.t(x, y + r, lerp(z0, z1, t)))
}

/** Rigid axle with differential, arms and coil springs, seen below tall bodies. diff: x of the housing. */
export function axleBeam(h, a, { diff = 0.1, arm = 0.6, top = 0.72, spring = { color: [0.42, 0.02, 0.016], rough: 0.4, metal: 0.2 } }) {
  const { lod, trim, both, STYLE } = h
  if (lod > 1) return
  const [x, y, z] = [a.w.x - a.w.w - 0.02, a.w.r, a.z]
  const n = lod ? 5 : 8
  trim.add(tube([[-x, y, z], [x, y, z]], 0.042, n), STYLE.black)
  trim.add(ellipsoid(0.12, 0.135, 0.15, n + 2, lod ? 4 : 7), STYLE.black, M.t(diff, y, z))
  both(trim, tube([[x - 0.12, y - 0.05, z], [x - 0.2, y + 0.06, z + arm]], 0.024, n - 1), STYLE.black)
  // springs: ribbed sleeve around the damper
  const ribs = lod ? 2 : 6
  both(trim, lathe(Array.from({ length: ribs * 2 + 1 }, (_, i) => [lerp(0.05, top - y, i / (ribs * 2)), i % 2 ? 0.055 : 0.04]).reverse(), n + 2), spring, M.basis([0, 1, 0], [-1, 0, 0], [0, 0, 1], [x - 0.14, y, z]))
}

/** Closes the slit between dashboard and windscreen base, visible from high seats. dashZ as in `interior`. */
export function dashShelf(h, dashZ, color = [0.062, 0.062, 0.066]) {
  const { lod, trim, deckAt, nearest, surf, s } = h
  if (lod > 1) return
  const { base: [z0], baseCorner: [xc, zc], bow = 2.1 } = s.d.cabin.front
  const y = deckAt(0, z0) + 0.018
  trim.add(grid(lod ? 8 : 18, 1, (u, v) => {
    const a = u * 2 - 1
    const z = lerp(z0, zc, Math.abs(a) ** bow)
    if (v) return [a * xc * 0.97, y, Math.max(z + 0.01, dashZ - 0.12)]
    // tucked under the edge of the bonnet
    const { p, n } = nearest(surf, a * xc * 0.97, y, z - 0.04)
    return [a * xc * 0.97, p[1] - ((a * xc * 0.97 - p[0]) * n[0] + (z - 0.04 - p[2]) * n[2]) / Math.max(0.3, n[1]) - 0.006, z - 0.04]
  }, { flipped: true }), { color, rough: 0.76, metal: 0 })
}

/**
 * Lamp in a housing of its own, for wings that stand clear of the body. at: centre, size: [width,
 * height, depth], face: -1 looks forwards, 1 rearwards; lines: [LAMP name, [[x, y], ...], radius]
 * and beam: [x, y, radius] measured from the centre, x outwards.
 */
export function lampBlock(h, { at, size: [w, t, d], face = -1, lines = [], beam }) {
  const { lod, trim, glass, both, projector, STYLE, LAMP } = h
  const [x, y, z] = at
  both(trim, box(w, t, d, lod ? 0 : 0.012, 2), STYLE.black, M.t(x, y, z - (face * d) / 2))
  const quad = (k, out) => grid(1, 1, (u, v) => [x + (u - 0.5) * w * k * -face * -1, y + (v - 0.5) * t * k, z + face * out], { flipped: face < 0 })
  if (lod > 1) return both(trim, quad(0.86, 0.002), beam ? dimLamp(h) : { ...LAMP.tail, color: [0.7, 0.02, 0.015] })
  both(trim, quad(0.9, 0.0015), STYLE.bowl)
  for (const [type, line, r = 0.0065] of lines) both(trim, tube(line.map(([a, b]) => [x + a, y + b, z + face * 0.006]), r, lod ? 3 : 6), LAMP[type])
  if (beam) projector({ add: (g, st, m) => both(trim, g, st, m) }, [x + beam[0], y + beam[1], z + face * 0.006], [0, 0, face], beam[2], lod ? 2 : 0)
  if (!lod) both(glass, quad(0.94, 0.016), STYLE.lens)
}

/** Double wishbones with twin spring struts. inner: x of the pivots, top: height of the strut mounts. */
export function wishbones(h, a, { inner = 0.42, top = 0.95, spring = { color: [0.42, 0.02, 0.016], rough: 0.4, metal: 0.2 } }) {
  const { lod, trim, both, STYLE } = h
  if (lod > 1) return
  const n = lod ? 4 : 7
  const [x, y, z] = [a.w.x - a.w.w + 0.02, a.w.r, a.z]
  for (const [dy, dz, r] of [[-0.09, 0.2, 0.022], [0.12, 0.13, 0.016]]) both(trim, tube([[inner, y + dy + 0.04, z - dz], [x, y + dy, z], [inner, y + dy + 0.04, z + dz]], r, n), STYLE.black)
  const ribs = lod ? 2 : 6
  for (const dz of lod ? [0] : [-0.075, 0.075]) {
    const [p, q] = [[x - 0.03, y - 0.05, z + dz], [x - 0.07, top, z + dz * 1.5]]
    const l = V.len(V.sub(q, p))
    both(trim, lathe([[0, 0.024], [l, 0.024]].reverse(), n), STYLE.satin, facing(V.sub(q, p), p))
    both(trim, lathe(Array.from({ length: ribs * 2 + 1 }, (_, i) => [lerp(l * 0.28, l * 0.96, i / (ribs * 2)), i % 2 ? 0.046 : 0.034]).reverse(), n + 2), spring, facing(V.sub(q, p), p))
  }
}

/** Open tray below a deck window. z: [front, rear], y: floor height at both ends, half(z), rim(z): opening. */
export function deckTray(h, { z: [z0, z1], y: [y0, y1], half, rim, style = 'plastic' }) {
  const { lod, trim, styleOf } = h
  if (lod > 1) return
  trim.add(grid(lod ? 8 : 14, lod ? 3 : 6, (u, v) => {
    const [a, z] = [u * 2 - 1, lerp(z0, z1, v)]
    return [a * half(z), lerp(lerp(y0, y1, v), rim(z), Math.abs(a) ** 7), z]
  }, { flipped: true }), styleOf(style))
}
