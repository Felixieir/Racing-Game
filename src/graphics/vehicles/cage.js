// Turns authored design curves into smooth subdivision surfaces for the lower body and
// the greenhouse. Vehicle space: front -z, right +x, up +y, origin on the ground between
// the axles (see CONTRACT.md).
import { clamp, curve, lerp, sat, smooth } from '../core/math.js'
import { catmullClark, creaseKey, quadsToGeo } from '../core/geo.js'

/**
 * Open bottom box lattice, mirrored across x = 0. place(i, j, k) is asked for i >= 0 only
 * and returns [x, y, z]. uv carries (s, v): s runs 0..3 from front centre over the front
 * corner (1) and rear corner (2) to the rear centre, v runs 0..1 up the walls and 1..2
 * across the top towards the centre line.
 */
export function boxCage(I, J, K, place, sharp = null) {
  const ids = new Map()
  const verts = []
  const quads = []
  const coords = []
  const at = (i, j, k) => {
    const key = (i + I) * 4096 + j * 64 + k
    let id = ids.get(key)
    if (id !== undefined) return id
    const a = Math.abs(i)
    const p = place(a, j, k)
    let s
    let v = j / J
    if (k === 0 && j < J) s = a / I
    else if (k === K && j < J) s = 3 - a / I
    else {
      s = 1 + k / K
      if (k === 0) s = a / I
      if (k === K) s = 3 - a / I
      if (j === J) v = 1 + (k === 0 || k === K ? 0 : 1 - a / I)
    }
    id = verts.length / 5
    verts.push(i < 0 ? -p[0] : p[0], p[1], p[2], s, v)
    coords.push([a, j, k])
    ids.set(key, id)
    return id
  }
  for (let j = 0; j < J; j++) {
    for (let i = -I; i < I; i++) {
      quads.push(at(i, j, 0), at(i, j + 1, 0), at(i + 1, j + 1, 0), at(i + 1, j, 0))
      quads.push(at(i, j, K), at(i + 1, j, K), at(i + 1, j + 1, K), at(i, j + 1, K))
    }
    for (let k = 0; k < K; k++) {
      quads.push(at(I, j, k), at(I, j + 1, k), at(I, j + 1, k + 1), at(I, j, k + 1))
      quads.push(at(-I, j, k), at(-I, j, k + 1), at(-I, j + 1, k + 1), at(-I, j + 1, k))
    }
  }
  for (let k = 0; k < K; k++) {
    for (let i = -I; i < I; i++) quads.push(at(i, J, k), at(i, J, k + 1), at(i + 1, J, k + 1), at(i + 1, J, k))
  }
  let creases = null
  if (sharp) {
    creases = new Map()
    for (let q = 0; q < quads.length; q += 4) {
      for (let e = 0; e < 4; e++) {
        const a = quads[q + e]
        const b = quads[q + ((e + 1) & 3)]
        const s = sharp(coords[a], coords[b])
        if (s > 0) creases.set(creaseKey(a, b), s)
      }
    }
  }
  return { verts, quads, creases }
}

export function smoothCage(cage, levels) {
  return quadsToGeo(catmullClark(cage.verts, cage.quads, levels, 5, cage.creases))
}

const c = knots => (typeof knots === 'number' ? () => knots : typeof knots === 'function' ? knots : curve(knots))

/** Pre-evaluates all curves of a design so that builders can query the shape anywhere. */
export function prepare(d) {
  const F = -d.wheelbase / 2
  const R = d.wheelbase / 2
  const s = {
    d,
    F,
    R,
    center: c(d.center),
    crest: c(d.crest),
    crestX: c(d.crestX),
    wide: c(d.wide),
    sill: c(d.sill),
    valley: c(d.valley ?? 0),
    waist: c(d.waist ?? 0)
  }
  /** Height of the bonnet or deck surface at lateral fraction a of the crest width. */
  s.deck = (z, a) => {
    const yc = s.center(z)
    const ys = s.crest(z)
    const t = smooth(0.12, 0.92, a)
    return lerp(yc, ys, t) - s.valley(z) * Math.exp(-(((a - 0.62) / 0.2) ** 2))
  }
  s.deckAt = (x, z) => s.deck(z, sat(Math.abs(x) / s.crestX(z)))
  return s
}

const ROWS = [0, 0.13, 0.37, 0.62, 0.85, 1]
const ACROSS = [0, 0.3, 0.58, 0.82, 1]

export function lowerCage(s) {
  const { d, F, R } = s
  const rows = d.rows || ROWS
  const J = rows.length - 1
  const I = 4
  const nose = d.nose
  const tail = d.tail
  const zf = nose.corner[J][2]
  const zr = tail.corner[J][2]
  const stations = d.stations || [
    lerp(zf, F - 0.42, 0.45),
    F - 0.42,
    F - 0.2,
    F + 0.06,
    F + 0.32,
    F + 0.62,
    lerp(F + 0.62, R - 0.62, 0.34),
    lerp(F + 0.62, R - 0.62, 0.68),
    R - 0.62,
    R - 0.32,
    R - 0.06,
    R + 0.2,
    R + 0.42,
    lerp(zr, R + 0.42, 0.45)
  ]
  const K = stations.length + 1
  const profile = d.profile || [-0.04, -0.018, -0.02, 0, -0.022]
  const face = (end, i, j) => {
    const a = ACROSS[i]
    const [cy, cz] = end.center[j]
    const [ex, ey, ez] = end.corner[j]
    const w = Math.pow(a, end.bow || 2.4)
    return [ex * a, lerp(cy, ey, Math.pow(a, end.rise || 2)), lerp(cz, ez, w)]
  }
  const place = (i, j, k) => {
    if (k === 0) return face(nose, i, j)
    if (k === K) return face(tail, i, j)
    const z = stations[k - 1]
    if (j === J) {
      const a = ACROSS[i]
      const cx = s.crestX(z)
      // stations bend with the plan shape of nose and tail
      const bf = (nose.center[J][1] - nose.corner[J][2]) * (1 - w01(k, K, 0)) * (1 - Math.pow(a, 2))
      const br = (tail.center[J][1] - tail.corner[J][2]) * (1 - w01(K - k, K, 0)) * (1 - Math.pow(a, 2))
      const zz = z + bf + br
      return [a * cx, s.deck(zz, a), zz]
    }
    const y0 = s.sill(z)
    const y1 = s.crest(z)
    const x = s.wide(z) + profile[j] - s.waist(z) * [0, 0.35, 1, 0.55, 0.15][j]
    return [x, lerp(y0, y1, rows[j]), z]
  }
  const sharp = (a, b) => {
    // crisp tail lip and optional nose edge
    if (a[1] === J && b[1] === J && a[2] === K && b[2] === K) return tail.lip ?? 1.6
    if (a[1] === J && b[1] === J && a[2] === 0 && b[2] === 0) return nose.lip ?? 0
    if (a[0] === I && b[0] === I && a[1] === J && b[1] === J) return d.shoulderCrease ?? 0
    if (d.crease && a[0] === I && b[0] === I && a[1] === d.crease.row && b[1] === d.crease.row) return d.crease.sharp
    return 0
  }
  return boxCage(I, J, K, place, sharp)
}
const w01 = (k, K, o) => smooth(0, 1, clamp((k - o) / (K * 0.42), 0, 1))

const RISE = [0, 0.3, 0.62, 0.9, 1]
export function cabinCage(s) {
  const g = s.d.cabin
  const I = 3
  const J = 4
  const K = 6
  const across = [0, 0.38, 0.74, 1]
  const beltX = c(g.beltX)
  const railX = c(g.railX)
  const railY = c(g.railY)
  const roofY = c(g.roofY)
  const sink = g.sink ?? 0.03
  const base = (x, z) => [x, s.deckAt(x, z) - sink, z]
  const place = (i, j, k) => {
    const a = across[i]
    const f = RISE[j]
    const arch = 4 * f * (1 - f)
    if (k === 0 || k === K) {
      const front = k === 0
      const e = front ? g.front : g.rear
      const zb = lerp(e.base[0], e.baseCorner[1], Math.pow(a, e.bow || 2.1))
      const zt = lerp(e.top[0], e.topCorner[1], Math.pow(a, e.bow || 2.1))
      const xb = e.baseCorner[0] * a
      const xt = e.topCorner[0] * a
      const yb = e.base[1] !== undefined ? lerp(e.base[1], s.deckAt(e.baseCorner[0], e.baseCorner[1]) - sink, a * a) : base(xb, zb)[1]
      const yt = lerp(e.top[1], railY(e.topCorner[1]), a * a)
      const sgn = front ? -1 : 1
      const push = (e.bulge ?? 0.025) * arch
      return [lerp(xb, xt, f) + (i === I ? (g.bulge ?? 0.025) * arch : 0), lerp(yb, yt, f) + push * 0.8, lerp(zb, zt, f) + sgn * push * 0.5]
    }
    const t = k / K
    const zb = lerp(g.front.baseCorner[1], g.rear.baseCorner[1], t)
    const zt = lerp(g.front.topCorner[1], g.rear.topCorner[1], t)
    if (j === J) {
      const x = railX(zt) * a
      // roof stations bow with the glass edges
      const bf = (g.front.top[0] - g.front.topCorner[1]) * (1 - a * a) * (1 - t) ** 1.5
      const br = (g.rear.top[0] - g.rear.topCorner[1]) * (1 - a * a) * t ** 1.5
      const z = zt + bf + br
      return [x, lerp(roofY(z), railY(zt), Math.pow(a, 2.6)), z]
    }
    const xb = beltX(zb)
    return [lerp(xb, railX(zt), f) + (g.bulge ?? 0.025) * arch, lerp(s.deckAt(xb, zb) - sink, railY(zt), f), lerp(zb, zt, f)]
  }
  return boxCage(I, J, K, place)
}
