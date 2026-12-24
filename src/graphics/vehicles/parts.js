// Bolt on parts shared by the designs: emblems, logotypes, start numbers, hatch spoilers
// and wheel arch flares. Pure geometry in vehicle space (front -z, right +x, up +y).
import { lerp, sat, smooth } from '../core/math.js'
import { append, computeNormals, extrude, Geo, grid, lathe, M, split, V } from '../core/geo.js'
import { glyphDistance, glyphWidth } from '../core/font.js'

const FLAT = M.basis([0, 0, 1], [0, 1, 0], [-1, 0, 0])

/**
 * Brand emblem in the xy plane facing +z. shapes: point lists (counter clockwise) or
 * { ring: [outer, inner], at: [x, y] }, all in metres.
 */
export function emblem(shapes, depth = 0.005, lod = 0) {
  const out = new Geo()
  for (const s of shapes) {
    if (!s.ring) append(out, extrude(s, depth, lod ? 0 : 0.0012))
    else {
      const [a, b] = s.ring
      const [x, y] = s.at || [0, 0]
      const section = lod ? [[0, a], [depth, a], [depth, b]] : [[0, a], [depth * 0.7, a], [depth, a - 0.0015], [depth, b + 0.0015], [depth * 0.7, b], [0, b]]
      append(out, lathe(section, lod ? 12 : a > 0.03 ? 32 : 18), M.mul(M.t(x, y, 0), FLAT))
    }
  }
  return out
}

/**
 * Flat lettering from strokes: polylines [[x, y], ...] with mitred corners, line width w.
 * Long segments are divided every `step` metres so that the result can be draped.
 */
export function strokes(lines, w, step = 0.05) {
  const g = new Geo()
  for (const line of lines) {
    const closed = line.length > 3 && Math.hypot(line[0][0] - line.at(-1)[0], line[0][1] - line.at(-1)[1]) < 1e-6
    const p = closed ? line.slice(0, -1) : line
    const n = p.length
    const dir = (a, b) => {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
    }
    const sides = p.map((q, i) => {
      const d0 = i || closed ? dir(p[(i + n - 1) % n], q) : dir(q, p[i + 1])
      const d1 = i < n - 1 || closed ? dir(q, p[(i + 1) % n]) : d0
      const m = [-(d0[1] + d1[1]), d0[0] + d1[0]]
      const l = Math.hypot(...m) || 1
      const k = (w / 2) / Math.max(0.35, (m[0] * -d1[1] + m[1] * d1[0]) / l)
      return [m[0] / l * k, m[1] / l * k]
    })
    const count = closed ? n : n - 1
    for (let i = 0; i < count; i++) {
      const a = p[i]
      const b = p[(i + 1) % n]
      const sa = sides[i]
      const sb = sides[(i + 1) % n]
      const m = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step))
      append(g, grid(1, m, (u, v) => {
        const k = u * 2 - 1
        return [lerp(a[0] + sa[0] * k, b[0] + sb[0] * k, v), lerp(a[1] + sa[1] * k, b[1] + sb[1] * k, v), 0]
      }, { flipped: true }))
    }
  }
  return g
}

/** Flat text in the xy plane with the APEX alphabet, for start numbers. weight in glyph units. */
export function lettering(text, height, weight = 0.62, cell = 0.5) {
  const out = new Geo()
  const k = height / 6
  let x0 = 0
  for (const ch of String(text)) {
    const w = glyphWidth(ch)
    if (ch !== ' ') {
      const [a, b] = [w + weight * 2, 6 + weight * 2]
      const g = grid(Math.round(a / cell), Math.round(b / cell), (u, v) => [u * a - weight, v * b - weight, 0])
      const { inside } = split(g, (x, y) => glyphDistance(ch, x, y) - weight)
      append(out, inside, M.mul(M.t(x0 * k, 0, 0), M.s(k, k, 1)))
    }
    x0 += w + weight * 2 + 0.7
  }
  return out
}

/**
 * Drapes a flat part over a body surface. place: { view: 'left' | 'right' | 'front' | 'rear' |
 * 'top', at: [x, y, z], turn, lift }. The part reads upright when seen from that side.
 */
export function drape(flat, surf, { view, at, turn = 0, lift = 0.0015 }) {
  const [right, up, out] = {
    right: [[0, 0, -1], [0, 1, 0], [1, 0, 0]],
    left: [[0, 0, 1], [0, 1, 0], [-1, 0, 0]],
    front: [[-1, 0, 0], [0, 1, 0], [0, 0, -1]],
    rear: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
    top: [[1, 0, 0], [0, 0, -1], [0, 1, 0]]
  }[view]
  const [c, s] = [Math.cos(turn), Math.sin(turn)]
  let reach = 0.08
  for (let i = 0; i < flat.nv; i++) reach = Math.max(reach, Math.hypot(flat.pos[i * 3], flat.pos[i * 3 + 1]) + 0.06)
  // only surface points around the part matter
  const near = []
  for (let i = 0; i < surf.nv; i++) {
    const d = V.sub([surf.pos[i * 3], surf.pos[i * 3 + 1], surf.pos[i * 3 + 2]], at)
    const n = [surf.nor[i * 3], surf.nor[i * 3 + 1], surf.nor[i * 3 + 2]]
    if (V.dot(n, out) > 0.15 && Math.hypot(V.dot(d, right), V.dot(d, up)) < reach) near.push([d, n, V.dot(d, right), V.dot(d, up)])
  }
  const g = append(new Geo(flat.nv, flat.ni), flat)
  if (!near.length) return g
  for (let i = 0; i < g.nv; i++) {
    const k = i * 3
    const a = g.pos[k] * c - g.pos[k + 1] * s
    const b = g.pos[k] * s + g.pos[k + 1] * c
    // blend the tangent planes of the closest points
    let h = 0
    let sum = 0
    let nrm = [0, 0, 0]
    for (const [d, n, x, y] of near) {
      const w = 1 / ((x - a) ** 2 + (y - b) ** 2 + 2e-5) ** 2
      const e = V.dot(d, out) - ((a - x) * V.dot(n, right) + (b - y) * V.dot(n, up)) / V.dot(n, out)
      h += e * w
      sum += w
      nrm = V.mad(nrm, n, w)
    }
    nrm = V.norm(nrm)
    const p = V.mad(V.add(V.add(at, V.mul(right, a)), V.mul(up, b)), out, h / sum)
    for (let q = 0; q < 3; q++) {
      g.pos[k + q] = p[q] + nrm[q] * lift
      g.nor[k + q] = nrm[q]
    }
  }
  return g
}

/** Rear edge of the roof as [x, y, z] from the centre line outwards, for hatch spoilers. */
export function roofEdge(cabin, steps = 8) {
  const out = []
  for (let i = 0; i <= steps; i++) {
    const s = 3 - (i / steps) * 0.96
    let best = 1e9
    let k = 0
    for (let q = 0; q < cabin.nv; q++) {
      if (cabin.pos[q * 3] < -1e-5) continue
      const d = (cabin.uv[q * 2] - s) ** 2 + (cabin.uv[q * 2 + 1] - 0.985) ** 2
      if (d < best) {
        best = d
        k = q
      }
    }
    out.push([cabin.pos[k * 3], cabin.pos[k * 3 + 1], cabin.pos[k * 3 + 2]])
  }
  return out
}

/** Height and z of the roof edge at x. */
export function edgeAt(edge, x) {
  const n = edge.length - 1
  const a = Math.min(Math.abs(x), edge[n][0])
  let i = 0
  while (i < n - 1 && edge[i + 1][0] < a) i++
  const t = sat((a - edge[i][0]) / (edge[i + 1][0] - edge[i][0] || 1))
  return [lerp(edge[i][1], edge[i + 1][1], t), lerp(edge[i][2], edge[i + 1][2], t)]
}

/**
 * Spoiler that continues the roof of a hatchback. edge: roofEdge(); out: length behind the
 * roof, kick: rise of the trailing edge, lap: overlap on the roof, thick, width: share of the
 * roof width, drop: how far the ends run down beside the rear window.
 * Returns { blade, lamp }; lamp is the strip for the third brake light.
 */
export function roofSpoiler(edge, { out = 0.14, kick = 0.015, lap = 0.12, thick = 0.022, width = 1, drop = 0.03, bow = 0.25, lamp = 0.17 }, seg = 16) {
  const w = edge.at(-1)[0] * width
  const at = x => edgeAt(edge, x)
  const [yc, zc] = at(0)
  const profile = a => {
    const x = a * w
    const [y, z] = at(x)
    const end = Math.abs(a)
    const fall = drop * smooth(0.55, 1, end) ** 1.5
    const zt = lerp(zc, z, 0.75) + out * (1 - bow * end ** 3)
    const yt = lerp(yc, y, 0.8) + kick - fall
    const slope = (kick - fall) / out
    return [
      [y - 0.004, z - lap],
      [y + 0.007 - fall * 0.1, z - lap * 0.45],
      [lerp(y, yt, 0.55) + 0.008, lerp(z, zt, 0.45)],
      [yt, zt],
      [yt - thick * 0.25, zt + 0.004],
      [yt - thick, zt - 0.004],
      [yt - thick * 1.25 - slope * out * 0.5, lerp(z, zt, 0.4)],
      [y - thick * 1.9 - fall, z - 0.012]
    ].map(p => [x, ...p])
  }
  const blade = grid(seg, 7, (u, v) => profile(u * 2 - 1)[Math.round(v * 7)], { flipped: true })
  for (const s of [-1, 1]) {
    const cap = new Geo()
    const q = profile(s).map(p => cap.v(...p, 0, 0, 0, p[2], p[1]))
    for (let i = 1; i < q.length - 1; i++) s > 0 ? cap.tri(q[0], q[i + 1], q[i]) : cap.tri(q[0], q[i], q[i + 1])
    append(blade, computeNormals(cap))
  }
  const strip = lamp && grid(6, 1, (u, v) => {
    const p = profile(((u * 2 - 1) * lamp) / w)
    return [p[4][0], lerp(p[5][1], p[4][1], lerp(0.12, 0.88, v)), lerp(p[5][2], p[4][2], v) + 0.002]
  })
  return { blade, lamp: strip }
}

/**
 * Wheel arch flare as its own part. a: { z, y, r } arch centre and radius; lip: outer x of the
 * flare; profile: [radius offset, 0..1 between body and lip] from the body to the arch edge,
 * `from`, `to` in degrees, 0 = forwards, 90 = up. surf is the smooth body.
 */
export function flare(surf, a, { lip, profile = [[0.115, 0], [0.085, 0.72], [0.07, 0.97], [0.03, 1], [0.004, 1], [-0.006, 0.93], [-0.006, 0.2]], from = -24, to = 204, seg = 28, lod = 0 }) {
  // far levels keep the outer edge, the widest line and the arch edge
  if (lod) profile = profile.filter((q, i, all) => !i || (lod < 2 && i % 2 === 0) || i === all.findIndex(o => o[1] >= 1) || i === all.length - 1)
  // outer skin sampled as height field x(z, y) around the wheel
  const near = []
  const reach = a.r + profile[0][0] + 0.12
  for (let i = 0; i < surf.nv; i++) {
    const k = i * 3
    if (surf.pos[k] < 0.4 || Math.abs(surf.pos[k + 2] - a.z) > reach || surf.nor[k] < 0.12) continue
    near.push([surf.pos[k], surf.pos[k + 1], surf.pos[k + 2], surf.nor[k], surf.nor[k + 1], surf.nor[k + 2]])
  }
  const skin = (z, y) => {
    let sum = 0
    let h = 0
    for (const [px, py, pz, nx, ny, nz] of near) {
      const w = 1 / ((pz - z) ** 2 + (py - y) ** 2 + 4e-5) ** 2
      h += (px - ((y - py) * ny + (z - pz) * nz) / Math.max(nx, 0.25)) * w
      sum += w
    }
    return h / sum
  }
  const rows = profile.length - 1
  const g = new Geo()
  const at = (i, k) => {
    const t = ((from + ((to - from) * i) / seg) * Math.PI) / 180
    const [o, f] = profile[k]
    const [c, s] = [Math.cos(t), Math.sin(t)]
    const r = a.r + o
    const y = s >= 0 ? a.y + s * r : a.y + s * a.r * 1.4
    const z = a.z - c * (s >= 0 ? r : r)
    const base = skin(z, Math.max(y, 0.16))
    return [k === 0 ? base - 0.003 : lerp(base, Math.max(lip, base + 0.004), f), y, z]
  }
  const pts = Array.from({ length: seg + 1 }, (_, i) => profile.map((_, k) => at(i, k)))
  // crisp edges where the section turns sharply, smooth elsewhere
  const turn = k => {
    if (k === 0 || k === rows) return 1
    const [p, q, r] = [pts[seg >> 1][k - 1], pts[seg >> 1][k], pts[seg >> 1][k + 1]]
    return V.dot(V.norm(V.sub(q, p)), V.norm(V.sub(r, q)))
  }
  for (let k = 0; k < rows;) {
    let e = k + 1
    while (e < rows && turn(e) > 0.8) e++
    const [k0, m] = [k, e - k]
    append(g, grid(seg, m, (u, v) => pts[Math.round(u * seg)][k0 + Math.round(v * m)]))
    k = e
  }
  return g
}

/** Height y(x, z) of the upward facing skin of a mesh inside a rectangle, as smooth as the mesh. */
export function skinOf(surf, x0, x1, z0, z1, margin = 0.12) {
  const near = []
  for (let i = 0; i < surf.nv; i++) {
    const k = i * 3
    const [x, z] = [surf.pos[k], surf.pos[k + 2]]
    if (surf.nor[k + 1] < 0.35 || x < x0 - margin || x > x1 + margin || z < z0 - margin || z > z1 + margin) continue
    near.push([x, surf.pos[k + 1], z, surf.nor[k], surf.nor[k + 1], surf.nor[k + 2]])
  }
  return (x, z) => {
    let sum = 0
    let h = 0
    for (const [px, py, pz, nx, ny, nz] of near) {
      const w = 1 / ((px - x) ** 2 + (pz - z) ** 2 + 4e-5) ** 2
      h += (py - ((x - px) * nx + (z - pz) * nz) / ny) * w
      sum += w
    }
    return h / sum
  }
}

/**
 * Air scoop on bonnet or roof. z: mouth, length: to the tail, negative values open rearwards;
 * width and height of the mouth, taper: width share at the tail, rake: overhang of the upper
 * lip, square: 0 round .. 1 boxy. Returns { shell, mouth }, mouth is the dark inside.
 */
export function scoop(surf, { x = 0, z, length, width = 0.34, height = 0.05, taper = 0.72, rake = 0.03, lip = 0.007, square = 0.6, tail = 1 }, lod = 0) {
  const dir = Math.sign(length)
  const [nu, nv] = [[20, 10], [10, 5], [6, 2]][lod] || [6, 2]
  const skin = skinOf(surf, x - width / 2, x + width / 2, Math.min(z, z + length), Math.max(z, z + length))
  const [e1, e2] = [lerp(1, 0.42, square), lerp(1, 0.36, square)]
  // u across, t from the mouth to the tail, d: wall thickness, back: metres into the duct
  const at = (u, t, d = 0, back = 0) => {
    const a = (u - 0.5) * Math.PI
    const k = Math.abs(Math.cos(a)) < 1e-6 ? 0 : Math.abs(Math.cos(a)) ** e2
    const w = (width / 2) * lerp(1, taper, t ** 1.3) - d
    const h = height * (1 - t * t * (3 - 2 * t)) ** tail
    const px = x + Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** e1 * w
    const pz = z + length * t + dir * (back - rake * k * (1 - t) ** 2)
    return [px, skin(px, pz) - 0.004 + Math.max(0, h - d) * k, pz]
  }
  const flipped = dir > 0
  const shell = grid(nu, nv, (u, v) => at(u, v), { flipped })
  const mouth = new Geo()
  if (lod > 1) {
    append(mouth, grid(nu, 1, (u, v) => (v < 0.5 ? at(u, 0) : [lerp(x - width / 2, x + width / 2, u), skin(x, z) - 0.004, z]), { flipped: !flipped }))
    return { shell, mouth }
  }
  append(shell, grid(nu, 1, (u, v) => at(u, 0, v < 0.5 ? 0 : lip), { flipped: !flipped }))
  const depth = Math.min(0.14, Math.abs(length) * 0.5)
  append(mouth, grid(nu, 1, (u, v) => at(u, 0, lip, v * depth), { flipped: !flipped }))
  const floor = (u, v) => {
    const px = lerp(x - width / 2 + lip, x + width / 2 - lip, u)
    const pz = z + dir * v * depth
    return [px, skin(px, pz) + 0.002, pz]
  }
  append(mouth, grid(4, 1, floor, { flipped: true }))
  // back wall of the duct
  append(mouth, grid(nu, 1, (u, v) => { const p = at(u, 0, lip, depth); return v < 0.5 ? p : [p[0], skin(p[0], p[2]), p[2]] }, { flipped: !flipped }))
  return { shell, mouth }
}
