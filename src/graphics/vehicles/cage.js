// Turns authored design curves into smooth subdivision surfaces for the lower body and
// the greenhouse. Vehicle space: front -z, right +x, up +y, origin on the ground between
// the axles (see CONTRACT.md).
import { clamp, curve, lerp, sat, smooth } from '../core/math.js'
import { catmullClark, creaseKey, Geo, quadsToGeo } from '../core/geo.js'

/**
 * Open bottom box lattice, mirrored across x = 0. place(i, j, k) is asked for i >= 0 only
 * and returns [x, y, z]. uv carries (s, v): s runs 0..3 from front centre over the front
 * corner (1) and rear corner (2) to the rear centre, v runs 0..1 up the walls and 1..2
 * across the top towards the centre line.
 */
function boxCage(I, J, K, place, sharp = null) {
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

/** Subdivides a cage and returns it as geometry, in two steps. */
export function* smoothSteps(cage, levels) {
  const fine = catmullClark(cage.verts, cage.quads, levels, 5, cage.creases)
  yield
  const g = quadsToGeo(fine)
  g.quads = fine.quads
  return g
}

/** The same in one go. */
export function smoothCage(cage, levels) {
  const work = smoothSteps(cage, levels)
  work.next()
  return work.next().value
}

/**
 * Adaptive right half (x >= 0) of a smoothed cage. The subdivision levels form a quad tree;
 * faces merge while the surface stays within `tol` metres and normals within `bend` radians.
 * `slide` also limits the drift along the surface, needed where cuts are made in (s, v).
 */
export function thin(g, levels, tol, bend = 0.03, slide = Infinity) {
  const { quads, pos, nor, uv } = g
  // vertex c of face q on level l; children keep the corner of their parent as vertex 0
  const vert = (l, q, c) => {
    for (; l < levels; l++) {
      q = q * 4 + c
      c = 0
    }
    return quads[q * 4 + c]
  }
  const limit = Math.cos(bend)
  const drift = (m, a, b) => {
    const p = m * 3
    const i = a * 3
    const j = b * 3
    const dx = pos[p] - (pos[i] + pos[j]) / 2
    const dy = pos[p + 1] - (pos[i + 1] + pos[j + 1]) / 2
    const dz = pos[p + 2] - (pos[i + 2] + pos[j + 2]) / 2
    const nx = nor[p]
    const ny = nor[p + 1]
    const nz = nor[p + 2]
    const h = Math.abs(dx * nx + dy * ny + dz * nz)
    if (h > tol) return h
    const t = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - h * h))
    // open edges keep their outline
    if (t > (uv[m * 2 + 1] < 1e-6 ? tol : slide)) return Infinity
    const ex = nor[i] + nor[j]
    const ey = nor[i + 1] + nor[j + 1]
    const ez = nor[i + 2] + nor[j + 2]
    return ex * nx + ey * ny + ez * nz < limit * Math.hypot(ex, ey, ez) ? Infinity : h
  }
  const roots = quads.length / 4 / 4 ** levels
  const error = []
  for (let l = levels - 1; l >= 0; l--) {
    const n = roots * 4 ** l
    const e = new Float32Array(n)
    const finer = error[l + 1]
    for (let q = 0; q < n; q++) {
      let sum = 0
      if (finer) sum = Math.max(finer[q * 4], finer[q * 4 + 1], finer[q * 4 + 2], finer[q * 4 + 3])
      if (sum <= tol) {
        const c = [0, 1, 2, 3].map(k => vert(l, q, k))
        let own = 0
        for (let k = 0; k < 4 && own <= tol; k++) own = Math.max(own, drift(vert(l + 1, q * 4 + k, 1), c[k], c[(k + 1) & 3]))
        if (own <= tol) {
          const m = vert(l + 1, q * 4, 2)
          own = Math.max(own, Math.min(drift(m, c[0], c[2]), drift(m, c[1], c[3])))
        }
        sum += own
      }
      e[q] = sum
    }
    error[l] = e
  }
  const leaves = []
  const used = new Uint8Array(g.nv)
  const visit = (l, q) => {
    if (l < levels && error[l][q] > tol) {
      for (let c = 0; c < 4; c++) visit(l + 1, q * 4 + c)
      return
    }
    leaves.push(l, q)
    for (let c = 0; c < 4; c++) used[vert(l, q, c)] = 1
  }
  for (let q = 0; q < roots; q++) if (pos[vert(0, q, 0) * 3] + pos[vert(0, q, 1) * 3] + pos[vert(0, q, 2) * 3] + pos[vert(0, q, 3) * 3] > 1e-3) visit(0, q)
  const out = new Geo(leaves.length, leaves.length * 4)
  const map = new Int32Array(g.nv).fill(-1)
  const add = i => (map[i] < 0 ? (map[i] = out.v(Math.max(0, pos[i * 3]), pos[i * 3 + 1], pos[i * 3 + 2], nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2], uv[i * 2], uv[i * 2 + 1])) : map[i])
  // vertices of finer neighbours between corner e and e + 1
  const between = (l, q, e, list) => {
    if (l >= levels) return
    const m = vert(l + 1, q * 4 + e, 1)
    if (!used[m]) return
    between(l + 1, q * 4 + e, 0, list)
    list.push(m)
    between(l + 1, q * 4 + ((e + 1) & 3), 3, list)
  }
  const gap = (a, b) => (pos[a * 3] - pos[b * 3]) ** 2 + (pos[a * 3 + 1] - pos[b * 3 + 1]) ** 2 + (pos[a * 3 + 2] - pos[b * 3 + 2]) ** 2
  for (let i = 0; i < leaves.length; i += 2) {
    const l = leaves[i]
    const q = leaves[i + 1]
    const ring = []
    let hang = 0
    for (let e = 0; e < 4; e++) {
      ring.push(vert(l, q, e))
      const n = ring.length
      between(l, q, e, ring)
      if (ring.length > n) hang = n
    }
    const n = ring.length
    if (n === 4) {
      const k = gap(ring[0], ring[2]) <= gap(ring[1], ring[3]) ? 0 : 1
      out.quad(add(ring[k]), add(ring[k + 1]), add(ring[k + 2]), add(ring[(k + 3) & 3]))
    } else if (n === 5) {
      for (let k = 1; k < 4; k++) out.tri(add(ring[hang]), add(ring[(hang + k) % 5]), add(ring[(hang + k + 1) % 5]))
    } else {
      const m = add(vert(l + 1, q * 4, 2))
      for (let k = 0; k < n; k++) out.tri(m, add(ring[k]), add(ring[(k + 1) % n]))
    }
  }
  return out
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
    waist: c(d.waist ?? 0),
    line: d.line ? c(d.line) : null
  }
  /** Height of the bonnet or deck surface at lateral fraction a of the crest width. */
  s.deck = (z, a) => {
    const yc = s.center(z)
    const ys = s.crest(z)
    const t = smooth(0.12, 0.92, a)
    // `deck(z, a)`: free height offset of bonnet and deck, a = 0 centre .. 1 shoulder
    return lerp(yc, ys, t) - s.valley(z) * Math.exp(-(((a - 0.62) / 0.2) ** 2)) + (d.deck ? d.deck(z, a) : 0)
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
  // `line`: height curve of a feature line that row `crease.row` follows instead of a fixed share
  const mark = d.crease?.row
  const height = (z, j) => {
    const [y0, y1] = [s.sill(z), s.crest(z)]
    if (!s.line) return lerp(y0, y1, rows[j])
    return j <= mark ? lerp(y0, s.line(z), rows[j] / rows[mark]) : lerp(s.line(z), y1, (rows[j] - rows[mark]) / (1 - rows[mark]))
  }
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
    // profile may also be a function (z, row) => offset
    const x = s.wide(z) + (typeof profile === 'function' ? profile(z, j) : profile[j]) - s.waist(z) * [0, 0.35, 1, 0.55, 0.15][j]
    return [x, height(z, j), z]
  }
  // further creases: { row } along the flank, { col } along bonnet and deck, { end: 'nose' | 'tail' }
  // for the upright corner edge, { face: 'nose' | 'tail', row } across that end; sharp: number or
  // curve over z
  const along = [zf, ...stations, zr]
  const extra = (d.creases || []).map(e => ({ ...e, at: c(e.sharp) }))
  // `shoulderCrease`: one number or a curve over z
  const ridge = Array.isArray(d.shoulderCrease) ? c(d.shoulderCrease) : () => d.shoulderCrease ?? 0
  const sharp = (a, b) => {
    // crisp tail lip and optional nose edge
    if (a[1] === J && b[1] === J && a[2] === K && b[2] === K) return tail.lip ?? 1.6
    if (a[1] === J && b[1] === J && a[2] === 0 && b[2] === 0) return nose.lip ?? 0
    if (a[0] === I && b[0] === I && a[1] === J && b[1] === J) return ridge((along[a[2]] + along[b[2]]) / 2)
    if (d.crease && a[0] === I && b[0] === I && a[1] === d.crease.row && b[1] === d.crease.row) return d.crease.sharp
    for (const e of extra) {
      const hit = e.face ? a[1] === e.row && b[1] === e.row && a[2] === b[2] && a[2] === (e.face === 'nose' ? 0 : K) : e.end ? a[0] === I && b[0] === I && a[2] === b[2] && a[2] === (e.end === 'nose' ? 0 : K) : e.col !== undefined ? a[1] === J && b[1] === J && a[0] === e.col && b[0] === e.col : a[0] === I && b[0] === I && a[1] === e.row && b[1] === e.row
      if (hit) return e.at((along[a[2]] + along[b[2]]) / 2)
    }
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
