// Assembles complete vehicles from a design description. Pure CPU work, results are
// plain typed arrays that are cached per design, variant and level of detail.
import { catmull, clamp, curve, lerp, polygonDistance, sat, smooth, TAU } from '../core/math.js'
import { append, bounds, box, circle, compact, computeNormals, ellipsoid, extrude, flip, Geo, grid, inset, lathe, M, roundedRect, split, transform, tube, V, wall } from '../core/geo.js'
import { Bucket } from '../core/bucket.js'
import { cabinCage, lowerCage, prepare, smoothSteps, thin } from './cage.js'
import { band, bezel, boundary, discRegion, lineField, nearest, obliqueRegion, recess, refine, rightHalf, roundPoly, sculpt, seam, slice, symmetric, viewRegion } from './features.js'
import { buildInterior, steeringWheel } from './interior.js'
import { bridge, drape, edgeAt, emblem, flare, lettering, patch, roofEdge, roofSpoiler, scoop, skinOf, strokes, widthOf } from './parts.js'
import { buildCaliper, buildWheel } from './wheels.js'
import { CH, PAT } from './materials.js'

const FLIP = M.s(-1, 1, 1)
/** Position and normal tolerance of adaptive meshes per level of detail. */
const LEAN = [[0.0009, 0.05], [0.0075, 0.34], [0.011, 0.3], [0.024, 0.6]]
const STYLE = {
  paint: { color: [1, 1, 1], rough: 0.4, metal: 0.5 },
  black: { color: [0.012, 0.012, 0.013], rough: 0.32, metal: 0.1 },
  gloss: { color: [0.008, 0.008, 0.009], rough: 0.06, metal: 0.2 },
  plastic: { color: [0.02, 0.02, 0.021], rough: 0.62, metal: 0 },
  gap: { color: [0.004, 0.004, 0.004], rough: 0.95, metal: 0 },
  rubber: { color: [0.012, 0.012, 0.012], rough: 0.9, metal: 0 },
  carbon: { color: [0.028, 0.029, 0.032], rough: 0.3, metal: 0.25, pattern: PAT.carbon },
  honey: { color: [0.03, 0.03, 0.032], rough: 0.35, metal: 0.5, pattern: PAT.honey },
  mesh: { color: [0.05, 0.05, 0.053], rough: 0.4, metal: 0.7, pattern: PAT.mesh },
  chrome: { color: [0.86, 0.87, 0.88], rough: 0.06, metal: 1 },
  satin: { color: [0.36, 0.37, 0.39], rough: 0.3, metal: 1 },
  steel: { color: [0.42, 0.41, 0.4], rough: 0.24, metal: 1 },
  soot: { color: [0.008, 0.008, 0.008], rough: 0.95, metal: 0 },
  mirror: { color: [0.9, 0.92, 0.95], rough: 0.02, metal: 1 },
  bowl: { color: [0.022, 0.023, 0.026], rough: 0.22, metal: 0.7 },
  lens: { color: [0.02, 0.022, 0.025], rough: 0.03, metal: 0, alpha: 0.05 },
  smoked: { color: [0.02, 0.002, 0.003], rough: 0.05, metal: 0.8, alpha: 0.32 },
  redLens: { color: [0.3, 0.003, 0.006], rough: 0.05, metal: 0.7, alpha: 0.5 },
  plate: { color: [0.78, 0.79, 0.8], rough: 0.4, metal: 0, pattern: PAT.plate }
}
const LAMP = {
  head: { color: [1, 0.96, 0.9], rough: 0.1, metal: 0, channel: CH.head, pattern: PAT.lens },
  beam: { color: [1, 0.96, 0.9], rough: 0.04, metal: 0.85, channel: CH.head, pattern: PAT.projector },
  drl: { color: [0.9, 0.95, 1], rough: 0.2, metal: 0, channel: CH.drl, pattern: PAT.led },
  tail: { color: [0.95, 0.006, 0.012], rough: 0.2, metal: 0, channel: CH.tail, pattern: PAT.led },
  brake: { color: [0.95, 0.006, 0.012], rough: 0.2, metal: 0, channel: CH.brake, pattern: PAT.led },
  reverse: { color: [0.55, 0.57, 0.62], rough: 0.2, metal: 0, channel: CH.reverse },
  amber: { color: [1, 0.3, 0.01], rough: 0.2, metal: 0, channel: CH.left, pattern: PAT.led },
  // coarse levels: one dark surface stands for a whole lamp and brightens as its parts would
  front: { color: [0.05, 0.053, 0.058], rough: 0.14, metal: 0, channel: CH.front },
  rear: { color: [0.4, 0.006, 0.01], rough: 0.2, metal: 0, channel: CH.rear, pattern: PAT.led }
}

/** Overwrites uv with a metric planar projection so patterns keep their real size. */
function planar(g, a, b) {
  for (let i = 0; i < g.nv; i++) {
    g.uv[i * 2] = g.pos[i * 3 + a]
    g.uv[i * 2 + 1] = g.pos[i * 3 + b]
  }
  return g
}
const both = (bucket, g, style, m = null) => {
  bucket.add(g, style, m)
  bucket.add(g, style, m ? M.mul(FLIP, m) : FLIP)
}
/** Point on the tangent plane of the closest surface vertex; keeps guide curves smooth. */
const snap = (g, p) => {
  const q = nearest(g, p[0], p[1], p[2])
  const d = V.dot(V.sub(p, q.p), q.n)
  return { p: V.mad(p, q.n, -d), n: q.n }
}
const outline = (poly, w, h) => poly.map(p => [p[0] * w, p[1] * h])

/** Lamp element: bezel, bowl and lens looking along direction n. */
function projector(b, p, n, size, lod, lamp = LAMP.beam) {
  const z = V.mul(V.norm(n), -1)
  const x = V.norm(V.cross([0, 1, 0], z))
  const y = V.cross(z, x)
  // lathe axis is x, map it onto the viewing direction
  const m = M.basis(V.norm(n), y, x, p)
  const s = size
  if (lod > 1) {
    b.add(lathe([[0, s * 0.94], [0.004, s * 1.12], [-0.012, s * 1.2]], 8), STYLE.satin, m)
    b.add(lathe([[-0.004, s * 0.96], [0.006, 0]], 8), lamp, m)
    return
  }
  b.add(lathe([[-0.03 * (s / 0.03), s * 0.5], [0, s * 1.02], [0.004, s * 1.06], [0.004, s * 1.16], [-0.012, s * 1.2]], lod ? 12 : 24), STYLE.satin, m)
  b.add(lathe([[-0.016, s * 0.98], [-0.003, s * 0.86], [0.004, s * 0.55], [0.006, 0]], lod ? 12 : 22), lamp, m)
}
/** Reflector bowl with a lit core for round lamps, opens along n. */
function dish(b, p, n, size, depth, lod, lamp = LAMP.beam) {
  const z = V.mul(V.norm(n), -1)
  const x = V.norm(V.cross([0, 1, 0], z))
  const m = M.basis(V.norm(n), V.cross(z, x), x, p)
  const s = size
  const seg = lod ? 12 : 28
  b.add(lathe(lod ? [[-0.004, s * 1.1], [0.003, s], [-depth * 0.7, s * 0.66]] : [[-0.006, s * 1.1], [0.003, s * 1.07], [0.003, s], [-depth * 0.3, s * 0.86], [-depth * 0.7, s * 0.66], [-depth, s * 0.42]], seg), STYLE.chrome, m)
  b.add(lathe(lod ? [[-depth * 0.72, s * 0.7], [-depth * 0.6, 0]] : [[-depth, s * 0.46], [-depth * 0.72, s * 0.4], [-depth * 0.62, s * 0.24], [-depth * 0.6, 0]], seg), lamp, m)
}
/** Light guide along 3D guide points that hugs the surface patch. */
function guide(b, patch, points, depth, radius, style, sides = 6, closed = false, sharp = false) {
  // `sharp`: straight stretches with crisp corners instead of a smooth curve
  const n = sides < 4 ? 2 : 4
  if (sharp) points = points.flatMap((p, i) => (i ? Array.from({ length: n }, (_, k) => V.mix(points[i - 1], p, (k + 1) / n)) : [p]))
  const pts = points.map(p => {
    const q = snap(patch, p)
    return V.mad(q.p, q.n, -depth)
  })
  const line = pts.length > 2 && !sharp ? catmull(pts, sides < 4 ? 3 : 5, closed) : pts
  b.add(tube(line, radius, sides, { closed }), style)
}

/** Aerofoil wing between -span/2 and span/2. */
function wing({ span, chord, thick = 0.018, y, z, angle = 0.12, curveY = 0, sweep = 0, seg = 14, gurney = true, n = 12 }) {
  const prof = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const c = 1 - t
    const h = thick * 2.4 * Math.sqrt(c) * (1 - c) + thick * 0.28 * c
    prof.push([c * chord, h * 0.35 - Math.sin(c * Math.PI) * chord * 0.05])
  }
  for (let i = 1; i <= n; i++) {
    const c = i / n
    const h = thick * 2.4 * Math.sqrt(c) * (1 - c) + thick * 0.28 * c
    prof.push([c * chord, -h - Math.sin(c * Math.PI) * chord * 0.05])
  }
  if (gurney) prof[0] = [chord, thick * 0.9]
  const nu = prof.length - 1
  const g = grid(nu, seg, (u, v) => {
    const a = v * 2 - 1
    const p = prof[Math.round(u * nu)]
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    const zz = p[0] - chord * 0.5
    return [a * span * 0.5, y + p[1] * c + zz * s + curveY * (1 - a * a), z + zz * c - p[1] * s + sweep * a * a, a * span * 0.5, p[0]]
  })
  return g
}

function* buildBody(d, lod) {
  const paint = new Bucket()
  const trim = new Bucket()
  const glass = new Bucket()
  const driver = new Bucket()
  const steer = new Bucket()
  const fine = lod === 0
  // `lean: true` in a design: adaptive body meshes and lighter wheels that keep the triangle
  // budgets (75k, 20k, 6k, 2.5k). Flat panels merge, outlines of all cuts are refined.
  const { lean } = d
  const level = (lean ? [3, 3, 2, 2] : [3, 2, 1])[lod] ?? 1
  // `loose`: factor on the tolerances for cars with rich detail, for the far levels or as [lod0, ...]
  const loose = (Array.isArray(d.loose) ? d.loose[lod] : lod && d.loose) || 1
  const tight = LEAN[lod].map(v => v * loose)
  const sharpen = lean ? (g, fn, k = 1) => refine(g, fn, [0.0005, 0.0032, 0.012, 0.03][lod] * k * loose, [0.007, 0.042, 0.07, 0.13][lod] * k * loose) : g => g
  const cutter = lean ? slice : split
  const small = lean && lod ? 2 : lod
  const s = prepare(d)
  const { F, R } = s
  const lowerFull = yield* smoothSteps(lowerCage(s), level)
  yield
  const cabinFull = yield* smoothSteps(cabinCage(s), level)
  // cabin.sculpt(h) => (x, y, z, nx, ny, nz, s, v) => [dx, dy, dz]: free form of the greenhouse, e.g. a double bubble
  if (d.cabin.sculpt) {
    const fn = d.cabin.sculpt({ F, R, s, smooth, sat, lerp, curve })
    sculpt(cabinFull, (x, y, z, nx, ny, nz, u, v) => {
      const q = fn(Math.abs(x), y, z, Math.abs(nx), ny, nz, u, v)
      return q ? [Math.sign(x) * q[0], q[1], q[2]] : null
    })
  }

  // exact outer dimensions after smoothing
  const lb = bounds(lowerFull)
  const cb = bounds(cabinFull)
  const sx = d.width / 2 / lb.hi[0]
  const sz = d.length / (lb.hi[2] - lb.lo[2])
  const sy = d.height / cb.hi[1]
  const fit = g => {
    for (let i = 0; i < g.nv; i++) {
      g.pos[i * 3] *= sx
      g.pos[i * 3 + 1] *= sy
      g.pos[i * 3 + 2] *= sz
    }
    return g
  }
  fit(lowerFull)
  fit(cabinFull)
  yield
  const deckAt = (x, z) => s.deckAt(x / sx, z / sz) * sy

  // --- sculpting ------------------------------------------------------------
  const wf = d.wheels.front
  const wr = d.wheels.rear
  const gap = d.arch?.gap ?? 0.04
  const lipOut = d.arch?.lip ?? 0.012
  const spread = d.arch?.spread ?? 0.2
  const axles = [
    { z: F, w: wf, Ra: wf.r + gap, lip: wf.x + lipOut },
    { z: R, w: wr, Ra: wr.r + gap, lip: wr.x + lipOut }
  ]
  sculpt(lowerFull, (x, y, z, nx) => {
    const ax = Math.abs(x)
    if (ax < 0.45) return null
    let dx = 0
    for (const a of axles) {
      const dy = y - a.w.r
      const r = dy > 0 ? Math.hypot(z - a.z, dy) : Math.abs(z - a.z)
      if (r > a.Ra + spread) continue
      const k = Math.pow(1 - sat((r - a.Ra) / spread), 1.7) * smooth(0.12, 0.62, Math.abs(nx))
      const ridge = (d.arch?.ridge ?? (lean ? 0 : 0.006)) * Math.exp(-(((r - a.Ra - 0.018) / 0.016) ** 2))
      dx += (a.lip - ax) * k + ridge * smooth(0.3, 0.7, Math.abs(nx))
    }
    return dx ? [Math.sign(x) * dx, 0, 0] : null
  })
  if (d.sculpt) {
    const fn = d.sculpt({ F, R, s, smooth, sat, lerp, curve })
    sculpt(lowerFull, (x, y, z, nx, ny, nz) => {
      const q = fn(Math.abs(x), y, z, Math.abs(nx), ny, nz)
      return q ? [Math.sign(x) * q[0], q[1], q[2]] : null
    })
  }

  yield
  let body = lean ? thin(lowerFull, level, ...tight) : rightHalf(lowerFull)
  yield
  const cabin = lean ? thin(cabinFull, level, ...tight, 0.004 + lod * 0.004) : rightHalf(cabinFull)

  yield

  // --- cabin opening ----------------------------------------------------------
  const rim = []
  for (let i = 0; i < cabin.nv; i++) if (cabin.uv[i * 2 + 1] < 1e-6) rim.push([cabin.pos[i * 3], cabin.pos[i * 3 + 2], cabin.uv[i * 2]])
  rim.sort((a, b) => a[2] - b[2])
  const basePoly = [...rim, ...rim.slice().reverse().filter(p => p[0] > 1e-4).map(p => [-p[0], p[1]])]
  const baseDist = (x, z) => polygonDistance(basePoly, x, z)
  body = split(body, (x, y, z, u, v, nx, ny) => (y < 0.5 || ny < 0.1 ? 1 : baseDist(x, z) + 0.022)).outside
  yield
  if (lod < 2) {
    // black cowl panel in front of the windscreen
    const zc = d.cabin.front.baseCorner[1] * sz + 0.03
    const cowlField = (x, y, z, u, v, nx, ny) => (ny < 0.3 || z > zc + 0.2 ? 1 : Math.max(baseDist(x, z) - (d.cowl ?? 0.04), z - zc))
    const cowl = cutter(sharpen(body, cowlField, 1.5), cowlField)
    body = cowl.outside
    both(trim, cowl.inside, STYLE.plastic)
  }

  const styleOf = (name, fallback) => (typeof name === 'object' ? name : STYLE[name] || fallback)
  const clad = d.cladding ?? { height: 0.05, style: 'black' }
  const cladTop = clad && (typeof clad.height === 'number' ? () => clad.height : curve(clad.height))
  const cladField = (x, y, z) => y - (s.sill(z / sz) * sy + cladTop(z))

  // --- wheel arches -------------------------------------------------------------
  for (const a of axles) {
    yield
    const arch = (x, y, z) => {
      if (x < 0.42 || Math.abs(z - a.z) > 0.7) return 1
      const dy = y - a.w.r
      return (dy > 0 ? Math.hypot(z - a.z, dy) : Math.abs(z - a.z)) - a.Ra
    }
    const cut = cutter(sharpen(body, arch, 1.5), arch)
    body = cut.outside
    if (lod < 3) {
      let edge = body
      // cut points lie between pulled out and untouched vertices: put them back on the lip line
      if (lean) for (const i of new Set(body.edges)) body.pos[i * 3] = lerp(body.pos[i * 3], a.lip, smooth(0.3, 0.7, body.nor[i * 3]))
      if (lean && lod < 2) {
        // rolled lip along the exact cut, `arch.roll`: metres outwards and into the opening
        const [out, into] = d.arch?.roll ?? [0.005, 0.007]
        const lip = p => {
          const l = Math.hypot(p[2] - a.z, Math.max(0, p[1] - a.w.r)) || 1
          return [p[0] + out, p[1] - (into * Math.max(0, p[1] - a.w.r)) / l, p[2] - (into * (p[2] - a.z)) / l]
        }
        both(paint, wall(body, body.edges, lip), STYLE.paint)
        edge = body.clone()
        for (const i of new Set(body.edges)) edge.pos.set(lip([body.pos[i * 3], body.pos[i * 3 + 1], body.pos[i * 3 + 2]]), i * 3)
      }
      let rim = wall(edge, body.edges, p => [Math.min(p[0], a.lip) - 0.032, p[1], p[2]])
      // `lean`: the return is black below the edge of the cladding and behind black flares
      if (lean && d.flares?.style) {
        both(trim, rim, STYLE.black)
        rim = new Geo()
      } else if (lean && clad) {
        const q = split(rim, cladField)
        both(trim, q.inside, styleOf(clad.style, STYLE.black))
        rim = q.outside
      }
      both(paint, rim, STYLE.paint)
    }
    const seg = [26, 14, 8][lod] ?? 8
    const inner = a.w.x - a.w.w - 0.1
    both(trim, lathe([[a.lip - 0.028, a.Ra + 0.003], [inner, a.Ra + 0.003], [inner, 0.02]], seg, { arc: TAU * 0.68, start: -TAU * 0.34 }), STYLE.rubber, M.t(0, a.w.r, a.z))
  }

  // --- lamps, grilles and vents ------------------------------------------------
  const anchors = { head: [], tail: [], exhaust: [] }
  const front = d.front || {}
  const rear = d.rear || {}
  // Light guides are point lists, or for round lamps (`disc`) arcs { ring: share of the
  // radius, from, to, size, depth, type: LAMP name or style: STYLE name }.
  const arcs = (local, lid, region, list, style, depth, size) => {
    if (!list.length) return
    const sink = (region.sink ||= region.fit(lid))
    for (const e of list) {
      const closed = Math.abs((e.to ?? 360) - (e.from ?? 0)) >= 360
      const line = region.arc(e.ring, e.from, e.to, fine ? 15 : 26).map(p => sink(p, e.depth ?? depth))
      local.add(tube(fine ? catmull(line, 2, closed) : line, e.size ?? size, fine ? 6 : 3, { closed }), e.style ? styleOf(e.style) : e.type ? LAMP[e.type] : style)
    }
  }

  // light elements of a recessed lamp or opening
  const glow = (local, lid, fn, dir, list) => {
    for (const e of list || []) {
      if (lod > (e.lods ?? 3) || lod > 1 !== !!e.far) continue
      const st = LAMP[e.type || 'tail']
      if (e.ring) arcs(local, lid, fn, [e], st, 0.01, 0.0065)
      if (e.line) guide(local, lid, e.line, e.depth ?? 0.01, e.size ?? 0.0065, st, fine ? 6 : lean ? 3 : 4, e.closed, e.sharp)
      if (e.disc) {
        const q = snap(lid, e.disc)
        const at = V.mad(q.p, dir, e.depth ?? 0.012)
        // `face`: turn the disc towards the lamp axis instead of straight back, always at the front
        const out = V.mul(dir, -1)
        const side = V.norm(V.cross(out, [0, 1, 0]))
        const m = e.face || dir[2] > 0 ? M.basis(out, V.cross(side, out), side, at) : M.basis([0, 0, 1], [0, 1, 0], [-1, 0, 0], at)
        if (e.inner) local.add(lathe([[0, e.size], [0.006, e.size * 0.97], [0.006, e.inner], [0, e.inner * 0.94]], fine ? 28 : 14), st, m)
        else local.add(lathe([[0, e.size], [0.005, e.size * 0.9], [0.008, 0]], fine ? 22 : 12), st, m)
      }
    }
  }

  // rings get wider and finally close at the coarse levels
  const coarse = disc => (lod > 1 && disc.hole ? { ...disc, hole: lod > 2 ? 0 : Math.min(disc.hole, 0.6) } : disc)
  for (const h of front.lights || []) {
    yield
    // outline: `points` as a polygon or `disc` for round lamps (see discRegion)
    const fn = h.disc ? discRegion(coarse(h.disc), h.dir) : obliqueRegion(h.points, h.dir, h.round ?? 0.02, 0.14)
    if (h.disc?.hole) fn.grain = [0, 0.045, 0.035, 0][lod]
    const inward = V.norm(h.dir)
    const mid = h.disc ? h.disc.at : h.points.reduce((a, p) => V.mad(a, p, 1 / h.points.length), [0, 0, 0])
    if (lod > 1) {
      const { inside, outside } = cutter(sharpen(body, fn), fn)
      body = outside
      both(trim, inside, h.disc?.hole ? LAMP.drl : LAMP.front)
      if (h.anchor !== false) anchors.head.push(mid)
      continue
    }
    const r = recess(sharpen(body, fn), fn, h.depth ?? 0.05, inward, cutter)
    body = r.rest
    if (!r.lid.ni) continue
    both(trim, r.walls, STYLE.black)
    both(trim, planar(r.floor, 0, 1), styleOf(h.bowl, STYLE.bowl))
    both(glass, inset(r.lid, 0.0015), styleOf(h.cover, STYLE.lens))
    // slim dark seal around the cover
    if (lean && lod < 2) both(trim, bezel(body, fn, 0.0035), STYLE.gap)
    else if (fine) {
      const ring = band(body, fn, 0.0035)
      body = ring.rest
      both(trim, ring.band, STYLE.gap)
    }
    const local = new Bucket()
    for (const [x, y, z, size, kind] of h.disc ? [] : h.lamps || []) {
      const q = snap(r.lid, [x, y, z])
      const at = V.mad(q.p, inward, (h.depth ?? 0.05) * 0.42)
      projector(local, at, V.norm(V.mix(V.mul(inward, -1), [0, 0, -1], 0.75)), size, small, kind === 'drl' ? LAMP.drl : LAMP.beam)
      anchors.head.push(V.mad(q.p, q.n, 0.01))
    }
    // round lamps hold [across, up, size, 'bowl' | 'drl'] measured from the centre
    for (const [a, b, size, kind] of (h.disc && h.lamps) || []) {
      const q = snap(r.lid, fn.local(a, b))
      const facing = V.norm(V.mix(V.mul(inward, -1), [0, 0, -1], 0.5))
      if (kind === 'bowl') dish(local, V.mad(q.p, inward, 0.012), facing, size, (h.depth ?? 0.05) * 0.8, lod)
      else projector(local, V.mad(q.p, inward, (h.depth ?? 0.05) * 0.42), facing, size, small, kind === 'drl' ? LAMP.drl : LAMP.beam)
      anchors.head.push(V.mad(q.p, q.n, 0.01))
    }
    for (const line of h.drl || []) guide(local, r.lid, line, h.drlDepth ?? 0.012, h.drlSize ?? 0.0055, LAMP.drl, fine ? 6 : lean ? 3 : 4, false, h.sharp)
    for (const line of h.amber || []) guide(local, r.lid, line, 0.014, 0.005, LAMP.amber, lean && !fine ? 3 : 5)
    if (h.disc) arcs(local, r.lid, fn, h.arcs || [], LAMP.drl, 0.012, 0.0055)
    glow(local, r.lid, fn, inward, h.elements)
    mergeStyled(trim, local)
    // `anchor: false`: light signature without a beam of its own
    if (!h.lamps?.length && h.anchor !== false) anchors.head.push(mid)
  }

  for (const v of [...(front.vents || []).map(q => ['front', q]), ...(rear.vents || []).map(q => ['rear', q]), ...(d.side?.vents || []).map(q => ['side', q]), ...(d.top?.vents || []).map(q => ['top', q])]) {
    yield
    const [view, q] = v
    // `lods`: last level that shows the opening
    if ((lod > 1 && q.minor) || lod > (q.lods ?? 3)) continue
    if (lod > 1 && q.far) {
      // `far`: plain outline of a slim light bar, glows flat in the body at the coarse levels
      const fn = viewRegion(view, q.center ? symmetric(q.far) : q.far, 0.008, q.where)
      const { inside, outside } = cutter(sharpen(body, fn), fn)
      body = outside
      both(trim, inside, LAMP[q.elements?.[0].type || 'drl'])
      continue
    }
    const poly = q.center ? symmetric(q.poly) : q.poly
    const fn = viewRegion(view, poly, q.round ?? 0.02, q.where)
    const dir = q.dir || { front: [0, 0, 1], rear: [0, 0, -1], side: [-1, 0, 0], top: [0, -1, 0] }[view]
    // `minor` openings of lean cars are flat dark patches on the second level, narrow ones lie on top
    const narrow = lean && lod === 1 && widthOf(poly) < 0.05
    if (narrow) fn.thin = Math.max(0.016, widthOf(poly) * 0.9)
    if (narrow && q.minor && !q.where) {
      both(trim, patch(q.poly, lowerFull, view), styleOf(q.fill, STYLE.gap))
      continue
    }
    if (lean && lod && q.minor) {
      fn.grain = 0.07
      const cut = cutter(sharpen(body, fn), fn)
      body = cut.outside
      both(trim, cut.inside, styleOf(q.fill, STYLE.gap))
      continue
    }
    const r = recess(sharpen(body, fn), fn, q.depth ?? 0.05, lod > 1 ? V.mul(dir, 0.2) : dir, cutter)
    body = r.rest
    if (!r.lid.ni) continue
    const axes = { front: [0, 1], rear: [0, 1], side: [2, 1], top: [0, 2] }[view]
    both(trim, r.walls, styleOf(q.rim, STYLE.black))
    both(trim, planar(r.floor, axes[0], axes[1]), lod > 1 ? STYLE.gap : styleOf(q.fill, STYLE.honey))
    // `lean`: swept bars, `slatDir: 'v'` for upright ones, `slatDepth` and `slatSink` in metres
    if (q.slats && lod < 2 && lean) both(trim, sweptSlats(r.lid, view, fn.poly, q, dir, lod), styleOf(q.slatStyle, STYLE.satin))
    else if (q.slats && lod < 2) {
      const pts = q.poly
      const lo = Math.min(...pts.map(p => p[1]))
      const hi = Math.max(...pts.map(p => p[1]))
      const depth = q.depth ?? 0.05
      const bars = grid2slats(r.lid, view, lo, hi, q.slats, depth, q.slatSize ?? 0.007)
      both(trim, bars, styleOf(q.slatStyle, STYLE.satin))
    }
    // far levels: lamps inside an opening are plain discs, light lines marked `far` are thick guides
    if (lod > 1 && q.elements?.some(e => e.far)) {
      const local = new Bucket()
      glow(local, r.lid, fn, V.norm(dir), q.elements)
      mergeStyled(trim, local)
    }
    if (lod > 1 && lean) for (const [x, y, z, size] of q.lamps || []) {
      const at = V.mad(snap(r.lid, [x, y, z]).p, dir, 0.004)
      both(trim, lathe([[0, size * 1.1], [0.002, 0]], 7), LAMP.front, M.basis(V.mul(dir, -1), [0, 1, 0], V.cross(V.mul(dir, -1), [0, 1, 0]), at))
      if (view === 'front' && !front.lights?.length) anchors.head.push(at)
    }
    // openings may hold lights too: `elements` as in rear lamps (type drl, amber, tail ...)
    // and `lamps` [x, y, z, size, 'bowl' | 'drl'] sunk by `lampDepth`
    if (lod < 2 && (q.elements || q.lamps)) {
      const local = new Bucket()
      glow(local, r.lid, fn, V.norm(dir), q.elements)
      for (const [x, y, z, size, kind] of q.lamps || []) {
        const at = V.mad(snap(r.lid, [x, y, z]).p, dir, q.lampDepth ?? 0.02)
        const facing = V.norm(q.facing || V.mul(dir, -1))
        if (kind === 'bowl') dish(local, at, facing, size, size * 0.7, lod)
        else projector(local, at, facing, size, small, kind ? LAMP[kind] : LAMP.beam)
        if (view === 'front' && !front.lights?.length) anchors.head.push(at)
      }
      mergeStyled(trim, local)
    }
    if (q.frame && fine) {
      const edge = band(sharpen(body, fn), fn, q.frame, cutter)
      body = edge.rest
      both(trim, inset(edge.band, 0.002), styleOf(q.frameStyle, STYLE.satin))
    }
  }

  for (const t of rear.lights || []) {
    yield
    // `far`: plain outline for the coarse levels, where slim shapes would fall apart
    const half = lod > 1 && t.far ? t.far : t.poly
    const poly = t.center ? symmetric(half) : half
    const fn = t.disc ? discRegion(coarse(t.disc), t.dir) : t.points ? obliqueRegion((lod > 1 && t.far) || t.points, t.dir, t.round ?? 0.012, 0.14) : viewRegion('rear', poly, t.round ?? 0.012, t.where)
    if (t.disc?.hole) fn.grain = [0, 0.045, 0.035, 0][lod]
    const mid = t.anchor || t.disc?.at || (t.points ? t.points.reduce((a, p) => V.mad(a, p, 1 / t.points.length), [0, 0, 0]) : [d.width * 0.36, (poly[0][1] + poly[1][1]) / 2, d.length / 2 - 0.05])
    anchors.tail.push(mid)
    if (lod > 1) {
      const { inside, outside } = cutter(sharpen(body, fn), fn)
      body = outside
      both(trim, inside, LAMP.rear)
      continue
    }
    const depth = t.depth ?? 0.035
    const dir = t.dir ? V.norm(t.dir) : [0, 0, -1]
    const r = recess(sharpen(body, fn), fn, depth, dir, cutter)
    body = r.rest
    if (!r.lid.ni) continue
    both(trim, r.walls, STYLE.black)
    // the bowl catches the light of the brake lamp
    both(trim, planar(r.floor, 0, 1), { channel: CH.brake, ...styleOf(t.bowl, { color: [0.09, 0.004, 0.005], rough: 0.25, metal: 0.5, pattern: PAT.reflector }) })
    both(glass, inset(r.lid, 0.0015), styleOf(t.cover, STYLE.smoked))
    if (lean && lod < 2) both(trim, bezel(body, fn, 0.003), STYLE.gap)
    else if (fine) {
      const ring = band(body, fn, 0.003)
      body = ring.rest
      both(trim, ring.band, STYLE.gap)
    }
    const local = new Bucket()
    glow(local, r.lid, fn, dir, t.elements)
    mergeStyled(trim, local)
  }

  // --- shut lines -----------------------------------------------------------------
  if (lod < 2) {
    // `on: 'cabin'` cuts the line into the greenhouse only, 'all' into both (tailgate);
    // `center: true` mirrors a half outline given from the centre line outwards
    for (const g of d.gaps || []) {
      if (g.on === 'cabin') continue
      yield
      const fn = gapField(g)
      const mask = g.where
      const keep = d => (d < 0 ? Math.min(d, -0.04) : Math.max(d, 0.04))
      const line = mask ? (...a) => (mask(a[0], a[1], a[2], a[5], a[6], a[7]) ? fn(...a) : keep(fn(...a))) : fn
      line.reach = fn.reach
      if (lean) {
        const dense = sharpen(body, line, fine ? 1.8 : 3.4)
        yield
        both(trim, seam(dense, line, g.width ?? 0.0055, fine ? 0.004 : 0), STYLE.gap)
        continue
      }
      const q = band(body, line, (g.width ?? 0.0045) / 2)
      body = q.rest
      both(trim, inset(q.band, -0.003), STYLE.gap)
    }
    for (const h of d.side?.handles || []) {
      yield
      // [z, y, width, height, style?]: flush outline, with a style ('paint', 'black', 'chrome')
      // a grip that stands off the door over a dark cup
      const [z, y, w = 0.17, hh = 0.028, grip] = h
      if (grip) {
        const cup = viewRegion('side', roundedRect(w * 0.6, hh * 1.7, hh * 0.8, 4).map(p => [p[0] + z, p[1] + y]), 0, null, true)
        const r = recess(sharpen(body, cup), cup, 0.016, [-1, 0, 0], cutter)
        body = r.rest
        both(trim, r.walls, STYLE.black)
        both(trim, r.floor, STYLE.gap)
        const ends = [-0.46, 0.46].map(k => nearest(lowerFull, d.width / 2, y, z + k * w))
        const n = V.norm(V.add(ends[0].n, ends[1].n))
        const [e0, e1] = ends.map((q, i) => V.mad([0, y, z + (i - 0.5) * w * 0.92], [1, 0, 0], q.p[0] - ((y - q.p[1]) * q.n[1] + (z + (i - 0.5) * w * 0.92 - q.p[2]) * q.n[2]) / q.n[0]))
        const along = V.norm(V.sub(e0, e1))
        const up = V.norm(V.cross(n, along))
        const bar = box(w, hh, 0.02, fine ? 0.008 : 0, 2)
        // bowed grip, both ends rest on the door
        for (let i = 0; i < bar.nv; i++) bar.pos[i * 3 + 2] += 0.012 * (1 - (bar.pos[i * 3] / (w / 2)) ** 4) + 0.004
        both(grip === 'paint' ? paint : trim, computeNormals(bar), grip === 'paint' ? STYLE.paint : styleOf(grip), M.basis(along, up, V.cross(along, up), V.mul(V.add(e0, e1), 0.5)))
        continue
      }
      const fn = viewRegion('side', roundedRect(w, hh, hh * 0.45, 4).map(p => [p[0] + z, p[1] + y]), 0, null, true)
      const ring = lean ? null : band(body, fn, 0.0025)
      if (lean) {
        both(trim, seam(sharpen(body, fn), fn, 0.004, fine ? 0.004 : 0), STYLE.gap)
        continue
      }
      body = ring.rest
      both(trim, ring.band, STYLE.gap)
    }
  }

  // --- lower cladding ---------------------------------------------------------------
  yield
  if (clad) {
    const q = cutter(body, cladField)
    body = q.outside
    both(trim, planar(q.inside, 2, 1), styleOf(clad.style, STYLE.black))
  }
  // --- livery: areas cut out of the paint, see `paintArea`; `on: 'cabin' | 'all'` includes the roof
  for (const q of d.decals || []) {
    if (q.on === 'cabin' || lod > (q.lods ?? 3)) continue
    yield
    const r = yield* paintArea(body, q, sharpen, cutter, lod)
    body = r.rest
    both(trim, r.area, styleOf(q.style, STYLE.gloss))
  }
  yield
  both(paint, lean ? compact(body) : body, STYLE.paint)
  yield

  // --- wheel arch flares as own parts: { lip: outer x, profile, from, to, style }, see parts.js
  if (d.flares) {
    for (const [i, a] of axles.entries()) {
      const o = { ...d.flares, ...(i ? d.flares.rear : d.flares.front) }
      if (o.skip) continue
      yield
      const g = flare(lowerFull, { z: a.z, y: a.w.r, r: a.Ra }, { ...o, lip: o.lip ?? a.w.x + 0.014, seg: [30, 16, 9, 7][lod], lod })
      if (o.style) both(trim, g, styleOf(o.style))
      else both(paint, g, STYLE.paint)
    }
  }
  // --- air scoops: { on: 'cabin', z, length, x, width, height, style, mouthStyle ... }, see `scoop` in parts.js
  for (const q of d.scoops || []) {
    if (lod > 2) continue
    yield
    const { shell, mouth } = scoop(q.on === 'cabin' ? cabinFull : lowerFull, q, lod)
    const put = q.x ? (b, g, st) => both(b, g, st) : (b, g, st) => b.add(g, st)
    put(q.style ? trim : paint, shell, q.style ? styleOf(q.style) : STYLE.paint)
    put(trim, mouth, styleOf(q.mouthStyle, STYLE.soot))
  }
  // --- lettering: { lines: strokes in units of the cap height | text, size, weight, view: 'side' |
  // 'front' | 'rear' | 'top', at: [x, y, z], turn, slant, lift, style, lods }
  for (const q of d.letters || []) {
    if (lod > (q.lods ?? (q.size > 0.15 ? 1 : 0))) continue
    const flat = q.text ? lettering(q.text, q.size, q.weight, lod ? 1 : lean && q.size < 0.15 ? 0.8 : 0.5) : strokes(q.lines.map(l => l.map(p => [p[0] * q.size, p[1] * q.size])), (q.weight ?? 0.16) * q.size)
    const { lo, hi } = bounds(flat)
    for (let i = 0; i < flat.nv; i++) {
      const k = i * 3
      flat.pos[k + 1] -= (lo[1] + hi[1]) / 2
      flat.pos[k] += flat.pos[k + 1] * (q.slant ?? 0) - (lo[0] + hi[0]) / 2
    }
    const [x, y, z] = q.at
    const surface = q.on === 'cabin' ? cabinFull : lowerFull
    for (const [view, at] of q.view === 'side' ? [['right', q.at], ['left', [-x, y, z]]] : [[q.view, q.at]]) {
      yield
      trim.add(drape(flat, surface, { view, at, turn: q.turn, lift: q.lift }), styleOf(q.style, STYLE.chrome))
    }
  }

  // --- splitter, side blades, diffuser -------------------------------------------------
  yield
  const edge = lowerFull
  const step = [0.06, 0.12, 0.3][lod]
  if (d.splitter && lod < 3) {
    const { out = 0.035, thick = 0.012, y = 0.115, from = -9, to = F - 0.42, style = 'carbon' } = d.splitter
    both(trim, planar(skirt(edge, z => z > from && z < to, out, thick, y, 0.22, lean && step), 0, 2), styleOf(style, STYLE.carbon))
  }
  yield
  if (d.blade && lod < 3) {
    const { out = 0.022, thick = 0.014, y = 0.135, from = F + 0.44, to = R - 0.45, style = 'carbon' } = d.blade
    both(trim, planar(skirt(edge, (z, x) => z > from && z < to && x > 0.3, out, thick, y, 0.1, lean && step), 0, 2), styleOf(style, STYLE.carbon))
  }
  yield
  if (rear.diffuser && lod < 3) {
    const q = rear.diffuser
    const zr = d.length + lb.lo[2] * sz
    const n = lod ? 4 : 8
    const w = q.width ?? 0.6
    const zEnd = (q.z ?? zr - 0.1)
    const plate = grid(n * 2, n, (u, v) => {
      const a = u * 2 - 1
      const z = lerp(R + wr.r + 0.05, zEnd, v)
      return [a * w, lerp(0.13, q.y ?? 0.3, v * v * 0.55 + v * 0.45), z]
    }, { flipped: false })
    trim.add(planar(plate, 0, 2), styleOf(q.style, STYLE.black))
    trim.add(grid(n * 2, 1, (u, v) => [(u * 2 - 1) * w, (q.y ?? 0.3) + v * 0.02, zEnd]), STYLE.black)
    const fins = q.fins ?? 4
    for (let i = 0; i < fins; i++) {
      const x = lerp(-w * 0.72, w * 0.72, fins === 1 ? 0.5 : i / (fins - 1))
      const top = (q.y ?? 0.3) + 0.01
      const fin = extrude([[zEnd - 0.5, 0.14], [zEnd + 0.03, q.finLow ?? 0.17], [zEnd + 0.035, top - 0.02], [zEnd - 0.02, top], [zEnd - 0.5, 0.16]], 0.008, 0.002)
      trim.add(planar(transform(fin, M.mul(M.t(x, 0, 0), [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0])), 2, 1), styleOf(q.finStyle, STYLE.carbon))
    }
  }

  // --- underbody ------------------------------------------------------------------------
  yield
  if (lod < 3) {
    const z0 = lb.lo[2] * sz + 0.12
    const z1 = lb.hi[2] * sz - 0.16
    const n = 24
    const half = z => {
      for (const a of axles) if (Math.abs(z - a.z) < a.Ra + 0.02) return a.w.x - a.w.w - 0.08
      return Math.min(s.wide(z / sz) * sx - 0.06, 0.86)
    }
    const y = z => Math.max(0.125, s.sill(z / sz) * sy + 0.012)
    // `lean`: reaches the lower edges of nose and tail and follows their bow
    const end = (e, a) => lerp(e.center[0][1], e.corner[0][2], Math.abs(a) ** (e.bow || 2.4)) * sz
    if (lean) trim.add(
      grid(lod ? 4 : 6, lod ? 14 : n, (u, v) => {
        const a = u * 2 - 1
        const z = lerp(end(d.nose, a) + 0.035, end(d.tail, a) - 0.035, v)
        const w = lerp(half(z), Math.min(half(z), (v < 0.5 ? d.nose : d.tail).corner[0][0] * sx - 0.03), smooth(0.12, 0.02, Math.min(v, 1 - v)))
        return [a * w, y(z), z]
      }),
      STYLE.plastic
    )
    else trim.add(
      grid(2, n, (u, v) => {
        const z = lerp(z0, z1, v)
        const taper = smooth(0, 0.12, v) * smooth(1, 0.9, v)
        return [(u * 2 - 1) * half(z) * lerp(0.8, 1, taper), y(z), z]
      }, { flipped: false }),
      STYLE.plastic
    )
  }

  // --- exhaust --------------------------------------------------------------------------
  yield
  for (const e of rear.exhaust || []) {
    // shape: 'oval', or 'side' for pipes that leave the sill sideways
    const [x, y, z, r, shape] = e
    anchors.exhaust.push([x, y, z])
    if (x > 0) anchors.exhaust.push([-x, y, z])
    if (lod > 1) continue
    const seg = lod ? (lean ? 9 : 12) : 24
    const pipe = new Bucket()
    pipe.add(lathe([[-0.16, r * 0.96], [0, r], [0.005, r * 0.97], [0.004, r * 0.88], [-0.02, r * 0.85]], seg), rear.exhaustStyle || STYLE.steel)
    pipe.add(lathe([[-0.02, r * 0.86], [-0.13, r * 0.8], [-0.13, 0]], seg), STYLE.soot)
    const sy2 = shape === 'oval' ? 0.72 : 1
    const m = M.mul(M.t(x, y, z), M.s(1, sy2, 1), shape === 'side' ? M.mul(M.ry(-0.35), M.id()) : M.basis([0, 0, 1], [0, 1, 0], [-1, 0, 0]))
    mergeStyled(trim, pipe, m, x > 0)
  }

  // --- greenhouse --------------------------------------------------------------------------
  yield
  const windowed = lod < 2 ? sharpen(cabin, (x, y, z, u, v) => windowField(d, u, v), lod ? 0.6 : 1) : cabin
  yield
  yield* buildGlasshouse(d, lod, windowed, { paint, trim, glass }, both, styleOf, { sharpen, cutter, deckAt })
  yield

  // --- attachments ---------------------------------------------------------------------------
  const surf = lowerFull
  if (d.mirror && lod < 3) {
    const [x, y, z] = d.mirror.at
    const w = d.mirror.w ?? 0.19
    const h = d.mirror.h ?? 0.118
    const cap = box(w, h, 0.105, 0.048, lean ? [3, 1, 1][lod] : lod ? 2 : 5)
    for (let i = 0; i < cap.nv; i++) {
      const k = i * 3
      const t = cap.pos[k] / w + 0.5
      const front = sat(0.5 - cap.pos[k + 2] / 0.105)
      // teardrop towards the front, slimmer root, slightly raked outer end
      cap.pos[k + 1] *= lerp(1.04, 0.78, front) * lerp(0.86, 1.04, smooth(0, 0.6, t)) * lerp(1, 0.84, smooth(0.72, 1, t))
      cap.pos[k + 1] += 0.012 * t
      // flat back for the glass, swept so that it faces the driver
      const cz = cap.pos[k + 2]
      cap.pos[k + 2] = (cz > 0 ? Math.min(cz * 1.5, 0.0525) : cz * lerp(1, 1.35, front)) + 0.045 * t
    }
    computeNormals(cap)
    const at = M.t(x + w * 0.5, y + 0.035, z)
    both(d.mirror.style ? trim : paint, cap, d.mirror.style ? styleOf(d.mirror.style) : STYLE.paint, at)
    if (lod < 2) {
      const back = M.mul(M.t(x + w * 0.51, y + 0.041, z + 0.0755), M.ry(-Math.atan(0.045 / w)))
      const round = lean ? 4 - lod * 2 : 5
      both(trim, extrude(roundedRect(w * 0.86, h * 0.74, 0.034, round), 0.003), STYLE.black, back)
      both(trim, extrude(roundedRect(w * 0.8, h * 0.66, 0.03, round), 0.003), STYLE.mirror, M.mul(back, M.t(0, 0, 0.0018), M.rx(-0.035)))
    }
    const foot = nearest(surf, x - 0.05, y - 0.05, z - 0.01)
    both(trim, tube([V.mad(foot.p, foot.n, -0.012), [x + 0.005, y - 0.022, z + 0.002], [x + w * 0.22, y + 0.004, z + 0.012]], t => lerp(0.03, 0.02, t), lod > 1 ? 4 : lean && lod ? 5 : 8, { flat: 0.5 }), STYLE.gloss)
  }
  if (d.wipers !== false && lod < 1) {
    const zb = d.cabin.front.base[0] * sz
    for (const [x0, x1] of [[-0.05, -0.62], [0.5, -0.06]]) {
      const pts = [0, 0.33, 0.66, 1].map(t => {
        const x = lerp(x0, x1, t)
        const q = nearest(cabinFull, x, deckAt(0, zb) + 0.02 + 0.03 * t, zb + 0.05)
        return V.mad(q.p, q.n, 0.012)
      })
      trim.add(tube(pts, 0.0065, 5), STYLE.rubber)
    }
  }
  // brand emblem: badge { at, shapes, size, style, depth } at either end, see `emblem` in parts.js
  for (const e of [front.badge, rear.badge]) {
    if (!e?.shapes || lod > 1) continue
    const q = snap(surf, e.at)
    const x = V.norm(V.cross([0, 1, 0], q.n))
    trim.add(emblem(e.shapes, e.depth, lod), styleOf(e.style, STYLE.chrome), M.basis(x, V.cross(q.n, x), q.n, V.mad(q.p, q.n, e.lift ?? 0.003)))
  }
  // rear wiper of hatchbacks: [x of the pivot, x of the tip, y]
  if (rear.wiper && fine) {
    const [x0, x1, y] = rear.wiper
    const pts = [0, 0.3, 0.65, 1].map(t => {
      const q = nearest(cabinFull, lerp(x0, x1, t), y + 0.02 * t, d.cabin.rear.base[0] * sz)
      return V.mad(q.p, q.n, 0.014)
    })
    trim.add(tube(pts, t => lerp(0.01, 0.0055, t), 5), STYLE.black)
    trim.add(ellipsoid(0.022, 0.022, 0.018, 10, 6), STYLE.black, M.t(...V.mad(pts[0], [0, 0, -1], 0.004)))
  }
  if (Array.isArray(front.badge) && lod < 2) {
    const q = snap(surf, front.badge)
    const tri = extrude([[-0.032, -0.022], [0.032, -0.022], [0, 0.034]], 0.005, 0.0015)
    const n = q.n
    const x = V.norm(V.cross([0, 1, 0], n))
    trim.add(tri, STYLE.chrome, M.basis(x, V.cross(n, x), n, V.mad(q.p, n, 0.002)))
  }
  for (const [end, sgn] of [
    [front, -1],
    [rear, 1]
  ]) {
    if (!end.plate || lod > 1) continue
    const [y, , tilt = 0] = end.plate
    // sit in front of the most protruding body point behind the plate
    let z = 0
    for (let i = 0; i < surf.nv; i++) {
      const k = i * 3
      if (Math.abs(surf.pos[k]) < 0.25 && Math.abs(surf.pos[k + 1] - y) < 0.07) z = sgn < 0 ? Math.min(z, surf.pos[k + 2]) : Math.max(z, surf.pos[k + 2])
    }
    z += sgn * 0.006
    const m = M.mul(M.t(0, y, z), sgn < 0 ? M.ry(Math.PI) : M.id(), M.rx(-tilt))
    trim.add(box(0.46, 0.112, 0.012, lean && lod ? 0 : 0.004, 1), STYLE.plastic, m)
    trim.add(grid(1, 1, (u, v) => [(u - 0.5) * 0.445, (v - 0.5) * 0.098, 0.0068]), STYLE.plate, m)
  }
  if (d.antenna && lod < 2) {
    const [z] = d.antenna
    const q = nearest(cabinFull, 0, d.height, z)
    trim.add(transform(extrude([[-0.075, 0], [0.06, 0], [0.072, 0.045], [0.05, 0.05], [-0.02, 0.018]], 0.03, 0.01), M.mul(M.t(0, q.p[1] - 0.003, z), [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0])), STYLE.gloss)
  }
  yield
  // a generator there builds the parts of rich cars in several steps
  const extra = d.extra?.({ paint, trim, glass, both, lod, fine, s, F, R, surf, cabin: cabinFull, STYLE, LAMP, nearest, snap, planar, M, V, box, tube, lathe, grid, extrude, ellipsoid, roundedRect, wing, lerp, smooth, circle, PAT, CH, emblem, strokes, lettering, drape, flare, styleOf, axles, deckAt, dish, projector, skinOf })
  if (extra?.next) yield* extra

  // --- interior --------------------------------------------------------------------------------
  yield
  let steering = null
  let eye = [-0.36, 1.0, 0.2]
  if (lod < 2) {
    const beltX = curve(d.cabin.beltX)
    const it = lean ? { ...d.interior, lean } : d.interior || {}
    const zf = d.cabin.front.base[0] * sz + 0.12
    const zr = it.zRear ?? 0.92
    const m = {
      floor: it.floor ?? 0.185,
      zFront: zf,
      zRear: zr,
      shelf: it.shelf ?? d.cabin.rear.base[0] * sz - 0.16,
      halfWidth: z => {
        // plan width of the opening, narrower towards the curved windscreen base
        const c = d.cabin.front.baseCorner
        const t = sat((z / sz - d.cabin.front.base[0]) / (c[1] - d.cabin.front.base[0]))
        return (z / sz < c[1] ? c[0] * Math.sqrt(t) : beltX(z / sz)) * sx
      },
      belt: z => deckAt(beltX(Math.max(z / sz, d.cabin.front.baseCorner[1])) * sx, z),
      seatX: it.seatX ?? -0.36,
      seatZ: it.seatZ ?? 0.32,
      dashZ: it.dashZ ?? -0.36,
      dashY: it.dashY ?? deckAt(0, d.cabin.front.base[0] * sz) - 0.02,
      roof: d.height,
      // inside of the greenhouse, for the roll cage
      rail: {
        x: z => curve(d.cabin.railX)(z / sz) * sx,
        y: z => curve(d.cabin.railY)(z / sz) * sy,
        top: d.cabin.front.topCorner[1] * sz,
        base: d.cabin.front.baseCorner.map((c, i) => c * (i ? sz : sx))
      },
      single: it.single
    }
    const r = buildInterior(trim, driver, m, it, lod)
    yield
    steering = r.steering
    eye = r.eye
    for (const [g, st, mat] of steeringWheel(it, lod)) steer.add(g, st, mat || null)
    // inner skin of pillars and roof
    const skin = inset(lean ? thin(cabinFull, level, ...(lod ? LEAN[2] : [0.003, 0.15]), 0.02) : cabin, -0.018)
    for (let i = 0; i < skin.nv * 3; i++) skin.nor[i] *= -1
    for (let i = 0; i < skin.ni; i += 3) {
      const t = skin.idx[i]
      skin.idx[i] = skin.idx[i + 1]
      skin.idx[i + 1] = t
    }
    const trimmed = (x, y, z, u, v) => -windowField(d, u, v)
    yield
    const solid = cutter(sharpen(skin, trimmed, 2), trimmed).inside
    both(trim, solid, { color: it.headliner || [0.12, 0.12, 0.125], rough: 0.95, metal: 0, pattern: PAT.fabric })
  }

  anchors.steering = steering
  anchors.eye = eye
  anchors.hood = [0, deckAt(0, F + 0.35) + 0.05, F + 0.3]
  anchors.length = d.length
  anchors.width = d.width
  anchors.height = d.height
  anchors.zFront = lb.lo[2] * sz
  anchors.zRear = lb.hi[2] * sz
  anchors.axles = [F, R]
  anchors.spoiler = { z: lb.hi[2] * sz, y: s.center(2.1) * sy }
  if (lod < 3) anchors.roof = roofEdge(cabinFull)
  anchors.deck = deckAt
  return { paint, trim, glass, driver, steer, anchors }
}

/** Copies a bucket into another one, keeping the per part styles. */
function mergeStyled(dst, src, m = null, mirrored = true) {
  const { geo } = src
  for (let r = 0; r < src.runs.length; r++) {
    const [from, to, style] = src.runs[r]
    const part = new Geo(to - from, 64)
    part.nv = to - from
    part.pos.set(geo.pos.subarray(from * 3, to * 3))
    part.nor.set(geo.nor.subarray(from * 3, to * 3))
    part.uv.set(geo.uv.subarray(from * 2, to * 2))
    for (let i = 0; i < geo.ni; i += 3) {
      if (geo.idx[i] >= from && geo.idx[i] < to) part.tri(geo.idx[i] - from, geo.idx[i + 1] - from, geo.idx[i + 2] - from)
    }
    dst.add(part, style, m)
    if (mirrored) dst.add(part, style, m ? M.mul(FLIP, m) : FLIP)
  }
}

/**
 * Cuts a decal out of a painted surface. Either stripes: [x0, x1] along the car, numbers or
 * functions of z (`above`: lower end), or a region { view, poly, round, center } / { disc, dir }; `where` as filter.
 */
function* paintArea(g, q, sharpen, cutter, lod = 0) {
  if (q.stripe) {
    const [a, b] = q.stripe.map(v => (typeof v === 'function' ? v : () => v))
    const ok = (x, y, z, nx, ny, nz) => (q.where ? q.where(x, y, z, nx, ny, nz) : true)
    const o = cutter(g, (x, y, z, u, v, nx, ny, nz) => (ok(x, y, z, nx, ny, nz) ? Math.max(x - b(z), (q.above ?? -1) - y) : 1))
    if (!o.inside.ni) return { area: o.inside, rest: o.outside }
    yield
    const i = cutter(o.inside, (x, y, z) => a(z) - x)
    return { area: i.inside, rest: append(o.outside, i.outside) }
  }
  const fn = q.disc ? discRegion(q.disc, q.dir) : viewRegion(q.view, q.center ? symmetric(q.poly) : q.poly, q.round ?? 0.004, q.where)
  // `grain`: metres, one number or one per level
  fn.grain = Array.isArray(q.grain) ? q.grain[lod] : (q.grain ?? 0.07) * [1, 1.5, 4, 6][lod]
  const dense = sharpen(g, fn)
  yield
  const { inside, outside } = cutter(dense, fn)
  return { area: inside, rest: outside }
}

/** Distance field of a shut line. */
function gapField(g) {
  if (!g.closed) return lineField(g.smooth === false ? g.line : catmull(g.line, 6, false), g.view)
  return viewRegion(g.view, roundPoly(g.center ? symmetric(g.line) : g.line, g.round ?? 0.06, 6), 0, null, true)
}

/** Horizontal slats that follow a patch: thin strips cut from the patch itself. */
function grid2slats(lid, view, lo, hi, count, depth, size) {
  const out = new Geo()
  const axis = view === 'top' ? 2 : 1
  const push = { front: [0, 0, 1], rear: [0, 0, -1], side: [-1, 0, 0], top: [0, -1, 0] }[view]
  for (let i = 0; i < count; i++) {
    const c = lerp(lo, hi, (i + 0.5) / count)
    const a = split(lid, (x, y, z) => (axis === 1 ? y : z) - (c + size)).inside
    if (!a.ni) continue
    const strip = split(a, (x, y, z) => c - size - (axis === 1 ? y : z)).inside
    if (!strip.ni) continue
    for (let k = 0; k < strip.nv; k++) for (let q = 0; q < 3; q++) strip.pos[k * 3 + q] += push[q] * depth * 0.22
    append(out, strip)
    append(out, wall(strip, boundary(strip), p => V.mad(p, push, depth * 0.5)))
  }
  return out
}

/** Grille bars swept along the opening: smooth however coarse the patch is. */
function sweptSlats(lid, view, poly, { slats, slatSize = 0.007, slatDepth = 0.022, slatSink = 0.012, slatDir = 'h' }, dir, lod) {
  const out = new Geo()
  const [a, b, c] = { front: [0, 1, 2], rear: [0, 1, 2], side: [2, 1, 0], top: [0, 2, 1] }[view]
  const [u, v, pu, pv] = slatDir === 'v' ? [b, a, 1, 0] : [a, b, 0, 1]
  // depth of the opening at (p, q) in the view plane
  const depth = (p, q) => {
    let best = 1e9
    let h = 0
    for (let i = 0; i < lid.ni; i += 3) {
      const [i0, i1, i2] = [lid.idx[i] * 3, lid.idx[i + 1] * 3, lid.idx[i + 2] * 3]
      const [x0, y0] = [lid.pos[i0 + u], lid.pos[i0 + v]]
      const [x1, y1] = [lid.pos[i1 + u] - x0, lid.pos[i1 + v] - y0]
      const [x2, y2] = [lid.pos[i2 + u] - x0, lid.pos[i2 + v] - y0]
      const det = x1 * y2 - x2 * y1
      if (Math.abs(det) < 1e-12) continue
      const s = ((p - x0) * y2 - x2 * (q - y0)) / det
      const t = (x1 * (q - y0) - (p - x0) * y1) / det
      const off = Math.max(-s, -t, s + t - 1)
      if (off < best) {
        best = off
        h = lid.pos[i0 + c] * (1 - s - t) + lid.pos[i1 + c] * s + lid.pos[i2 + c] * t
      }
      if (off <= 0) break
    }
    return h
  }
  // the outline may reach beyond the edge of the body
  const { lo: near, hi: far } = bounds(lid)
  const range = poly.map(p => p[pv])
  const [lo, hi] = [Math.max(near[v], Math.min(...range)), Math.min(far[v], Math.max(...range))]
  const sign = Math.sign(dir[c]) || 1
  for (let i = 0; i < slats; i++) {
    const at = lerp(lo, hi, (i + 0.5) / slats)
    const hits = []
    for (let k = 0; k < poly.length; k++) {
      const [p, q] = [poly[k], poly[(k + 1) % poly.length]]
      if (p[pv] < at !== q[pv] < at) hits.push(p[pu] + ((q[pu] - p[pu]) * (at - p[pv])) / (q[pv] - p[pv]))
    }
    hits.sort((x, y) => x - y)
    for (let k = 0; k + 1 < hits.length; k += 2) {
      // only the right half, the rest is mirrored
      const from = Math.max(near[u], hits[k])
      const to = Math.min(far[u], hits[k + 1])
      if (to - from < 0.01) continue
      const n = Math.max(1, Math.round((to - from) / (lod ? 0.16 : 0.07)))
      const line = Array.from({ length: n + 1 }, (_, j) => {
        const p = lerp(from, to, j / n)
        return [p, depth(p, at)]
      })
      // section: chamfered nose towards the viewer, straight flanks
      const e = Math.min(slatSize * 0.45, 0.004)
      const ring = [[-slatSize, slatDepth], [-slatSize, e], [-slatSize + e, 0], [slatSize - e, 0], [slatSize, e], [slatSize, slatDepth]]
      for (let j = 0; j < ring.length - 1; j++) {
        const g = grid(n, 1, (s, t) => {
          const [p, h] = line[Math.round(s * n)]
          const [o, d] = ring[j + (t > 0.5 ? 1 : 0)]
          const q = [0, 0, 0]
          q[u] = p
          q[v] = at + o
          q[c] = h + sign * (slatSink + d)
          return q
        })
        // outward winding for every view
        const want = [0, 0, 0]
        want[v] = ring[j + 1][1] - ring[j][1]
        want[c] = sign * (ring[j][0] - ring[j + 1][0])
        append(out, V.dot([g.nor[0], g.nor[1], g.nor[2]], want) < 0 ? flip(g) : g)
      }
    }
  }
  return out
}

/** Thin blade that follows the lower body edge. */
function skirt(g, keep, out, thick, y, deep, quick = false) {
  const pts = []
  let rim = []
  // the lower border of the cage has v = 0
  if (quick) for (let i = 0; i < g.nv; i++) g.uv[i * 2 + 1] < 1e-6 && keep(g.pos[i * 3 + 2], g.pos[i * 3]) && rim.push(i)
  else rim = new Set(boundary(g, (x, yy, z) => x > -1e-3 && keep(z, x)))
  for (const i of rim) {
    if (g.pos[i * 3] >= -1e-6) pts.push([g.pos[i * 3], g.pos[i * 3 + 2], g.uv[i * 2]])
  }
  pts.sort((a, b) => a[2] - b[2])
  const raw = pts.filter((p, i) => !i || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 0.004)
  if (raw.length < 3) return new Geo()
  // even spacing: the body edge is sampled irregularly, which would fold the offset line
  const run = [0]
  for (let i = 1; i < raw.length; i++) run.push(run[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]))
  const total = run[run.length - 1]
  const n = Math.max(6, Math.round(total / (quick || 0.05)))
  const line = []
  for (let i = 0, k = 0; i <= n; i++) {
    const at = (i / n) * total
    while (k < run.length - 2 && run[k + 1] < at) k++
    const t = sat((at - run[k]) / (run[k + 1] - run[k] || 1))
    line.push([lerp(raw[k][0], raw[k + 1][0], t), lerp(raw[k][1], raw[k + 1][1], t)])
  }
  const centred = line[0][0] < 1e-3
  const nrm = line.map((_, i) => {
    const a = line[Math.max(0, i - 2)]
    const b = line[Math.min(n, i + 2)]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]
  })
  if (centred) nrm[0] = [0, nrm[0][1] < 0 ? -1 : 1]
  const ring = [
    [-deep, thick],
    [out - 0.004, thick],
    [out, thick * 0.6],
    [out, 0],
    [-deep, 0]
  ]
  const at = (i, k) => {
    const [o, h] = ring[k]
    const u = i / n
    const ends = smooth(0, 0.09, 1 - u) * (centred ? 1 : smooth(0, 0.09, u))
    const q = o > 0 ? o * (0.3 + 0.7 * ends) : o
    return [Math.max(0, line[i][0] + nrm[i][0] * q), y + h, line[i][1] + nrm[i][1] * q]
  }
  const blade = grid(n, 4, (u, v) => at(Math.round(u * n), Math.round(v * 4)), { flipped: true })
  // closed ends
  for (const i of centred ? [n] : [0, n]) {
    const cap = new Geo()
    const p = ring.map((_, k) => at(i, k))
    const q = p.map(c => cap.v(c[0], c[1], c[2], 0, 0, 0, c[0], c[1]))
    for (let k = 1; k < 4; k++) i ? cap.tri(q[0], q[k], q[k + 1]) : cap.tri(q[0], q[k + 1], q[k])
    append(blade, computeNormals(cap))
  }
  return blade
}

// Window outlines live in the (s, v) parameters of the cabin cage, scaled to metres.
const SCALE = { ws: [0.74, 0.95], side: [1.7, 0.45], back: [0.6, 0.95] }
const WINDOWS = {
  ws: { poly: [[-0.955, -0.2], [0.955, -0.2], [0.925, 0.93], [-0.925, 0.93]], round: 0.05 },
  side: { poly: [[1.035, -0.2], [1.93, -0.2], [1.9, 0.28], [1.62, 0.9], [1.1, 0.915]], round: 0.05 },
  back: { poly: [[2.12, -0.2], [3.88, -0.2], [3.84, 0.9], [2.16, 0.9]], round: 0.06 }
}
const fieldCache = new WeakMap()
function windowSet(d) {
  let set = fieldCache.get(d)
  if (set) return set
  set = {}
  for (const k of ['ws', 'side', 'back']) {
    const w = d.windows?.[k] === null ? null : { ...WINDOWS[k], ...(d.windows?.[k] || {}) }
    if (!w) continue
    const [a, b] = SCALE[k]
    set[k] = { poly: roundPoly(outline(w.poly, a, b), w.round, 6), a, b, w }
  }
  fieldCache.set(d, set)
  return set
}
/** Signed distance to the nearest window outline, negative inside glass. only: a single window */
function windowField(d, u, v, only = null) {
  const set = windowSet(d)
  let best = 1
  for (const k in set) {
    if (only && k !== only) continue
    const q = set[k]
    const f = v > 1.02 ? 1 : polygonDistance(q.poly, u * q.a, v * q.b)
    if (f < best) best = f
  }
  return best
}

function* buildGlasshouse(d, lod, cabin, { paint, trim, glass }, both, styleOf, { sharpen, cutter, deckAt }) {
  const g = d.windows || {}
  const { lean } = d
  let inside
  let shell
  if (lean && lod > 1) {
    // window by window: coarse faces reach across the pillars in between
    inside = new Geo()
    shell = cabin
    for (const k in windowSet(d)) {
      const field = (x, y, z, u, v) => windowField(d, u, v, k)
      const q = cutter(sharpen(shell, field), field)
      append(inside, q.inside)
      shell = q.outside
      yield
    }
  } else ({ inside, outside: shell } = cutter(cabin, cabin.field?.fn || ((x, y, z, u, v) => windowField(d, u, v))))
  const tint = { color: g.tint || [0.012, 0.016, 0.018], rough: 0.02, metal: 0, alpha: g.alpha ?? 0.42 }
  if (lod > 1) {
    both(trim, inside, { color: [0.01, 0.012, 0.014], rough: 0.05, metal: 0.35 })
  } else {
    // ceramic frit band, clear pane slightly recessed, rubber seal
    if (lean) both(trim, bezel(shell, (x, y, z, u, v) => windowField(d, u, v), g.seal ?? 0.007), g.sealStyle ? styleOf(g.sealStyle) : STYLE.rubber)
    yield
    const border = (x, y, z, u, v) => windowField(d, u, v) + (g.frit ?? 0.022)
    const frit = cutter(sharpen(inside, border, 1.5), border)
    let pane = frit.inside
    both(trim, inset(frit.outside, -0.003), STYLE.gloss)
    yield
    // pillar: [s, half width] or a list of them for cars with rear doors
    for (const [c, w] of g.pillar ? (Array.isArray(g.pillar[0]) ? g.pillar : [g.pillar]) : []) {
      if (lean) {
        // one side after the other, large panes have no vertex inside a slim pillar
        const f = cutter(pane, (x, y, z, u) => (u > 1.98 || u < 1 ? -1 : u - c + w / 1.7))
        const b = cutter(f.outside, (x, y, z, u) => (u > 1.98 || u < 1 ? 1 : u - c - w / 1.7))
        pane = append(f.inside, b.outside)
        both(trim, inset(b.inside, -0.002), STYLE.gloss)
        continue
      }
      const q = cutter(pane, (x, y, z, u) => (u < 1.05 || u > 1.98 ? 1 : Math.abs(u - c) * 1.7 - w))
      pane = q.outside
      both(trim, inset(q.inside, -0.002), STYLE.gloss)
    }
    // belt: height of the sill trim along the lower edge of the side windows
    if (g.belt) {
      const q = cutter(pane, (x, y, z, u) => (u < 1.02 || u > 1.98 ? 1 : y - deckAt(x, z) - g.belt))
      pane = q.outside
      both(trim, inset(q.inside, 0.002), styleOf(g.beltStyle, STYLE.gloss))
    }
    both(glass, inset(pane, -0.003), tint)
    if (lod === 0 && !lean) {
      const seal = split(shell, (x, y, z, u, v) => windowField(d, u, v) - (g.seal ?? 0.007))
      shell = seal.outside
      both(trim, seal.inside, g.sealStyle ? styleOf(g.sealStyle) : STYLE.rubber)
    }
  }
  for (const q of d.decals || []) {
    if ((q.on !== 'cabin' && q.on !== 'all') || lod > (q.lods ?? 3)) continue
    const r = yield* paintArea(shell, q, sharpen, cutter, lod)
    shell = r.rest
    both(trim, r.area, styleOf(q.style, STYLE.gloss))
  }
  yield
  const roof = d.roof || 'body'
  if (roof !== 'body') {
    const edge = (x, y, z, u, v) => (g.roofLine ?? 0.955) - v
    const cut = cutter(shell, edge)
    // roof may also be a style object of its own, e.g. a white roof
    both(trim, planar(cut.inside, 0, 2), styleOf(typeof roof === 'object' ? roof : { black: 'gloss', carbon: 'carbon', glass: 'gloss' }[roof] || 'gloss'))
    shell = cut.outside
  }
  if (lod < 2) for (const q of d.gaps || []) {
    if (!q.on || q.on === 'body') continue
    yield
    const fn = gapField(q)
    both(trim, seam(sharpen(shell, fn, lod ? 3.4 : 1.8), fn, q.width ?? 0.0055, lod ? 0 : 0.004), STYLE.gap)
  }
  if (g.pillars === 'black') both(trim, shell, STYLE.gloss)
  else {
    // blackout: areas of the painted pillars in (s, v) that turn gloss black, e.g. A pillars
    for (const poly of g.blackout || []) {
      const field = (x, y, z, u, v) => polygonDistance(poly.scaled ||= poly.map(p => [p[0] * 1.7, p[1] * 0.45]), u * 1.7, v * 0.45)
      const q = cutter(sharpen(shell, field), field)
      shell = q.outside
      both(trim, q.inside, STYLE.gloss)
    }
    both(paint, shell, STYLE.paint)
  }
}

const styleOfSpoiler = name => (typeof name === 'object' ? name : STYLE[name])
/** Spoiler variants 0..2: factory lip, raised blade, full wing. */
function buildSpoiler(d, variant, lod, anchors) {
  const paint = new Bucket()
  const trim = new Bucket()
  const custom = d.spoilers?.[variant]
  if (custom === null || lod > 2) return { paint, trim }
  const kind = custom?.kind ?? ['none', 'blade', 'wing'][variant]
  const y0 = anchors.spoiler.y
  const z0 = anchors.spoiler.z
  const seg = (d.lean ? [18, 6, 3] : [18, 10, 4])[lod]
  // points along the wing profile and bevels of the plates
  const n = d.lean ? [12, 6, 4][lod] : 12
  const [corners, bevel] = d.lean && lod ? [1, 0] : [4, 0.002]
  if (kind === 'none') return { paint, trim }
  // `build(h)`: free form spoiler of a single design, h.edge is the rear edge of the roof
  if (custom?.build) {
    custom.build({ paint, trim, lod, seg, edge: anchors.roof, anchors, STYLE, LAMP, M, V, box, tube, grid, lathe, extrude, transform, roundPoly, roofSpoiler, wing: o => wing({ n, ...o }), caps, planar, lerp, smooth })
    return { paint, trim }
  }
  // hatchbacks: 'roof' continues the roof line, options see `roofSpoiler` in parts.js
  if (kind === 'roof') {
    const { blade, lamp } = roofSpoiler(anchors.roof, custom, seg)
    if (custom.style) trim.add(planar(blade, 0, 2), STYLE[custom.style])
    else paint.add(blade, STYLE.paint)
    if (lamp && lod < 2) trim.add(lamp, LAMP.brake)
    return { paint, trim }
  }
  // 'hatch': wing on two struts above the roof edge; rise and out from that edge, strut: share of
  // the half span, plate: height of the end plates, base: options of a roof spoiler below it
  if (kind === 'hatch') {
    const o = { span: d.width * 0.78, chord: 0.2, rise: 0.13, out: 0.12, angle: 0.12, curveY: 0.012, thick: 0.022, style: 'carbon', strut: 0.6, plate: 0.13, ...custom }
    const [ye, ze] = edgeAt(anchors.roof, 0)
    const [y, z] = [ye + o.rise, ze + o.out]
    const st = o.style === 'paint' ? null : STYLE[o.style] || STYLE.carbon
    const main = planar(wing({ n, ...o, y, z, seg }), 0, 2)
    if (st) trim.add(main, st)
    else paint.add(main, STYLE.paint)
    const upright = [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0]
    const c = o.chord
    const plate = roundPoly([[-c * 0.62, -o.plate * 0.62], [c * 0.62, -o.plate * 0.62], [c * 0.68, o.plate * 0.38], [-c * 0.5, o.plate * 0.38]], 0.025, lod ? 2 : 4)
    for (const s of [-1, 1]) {
      trim.add(planar(transform(extrude(plate, 0.009, lod ? 0 : 0.002), M.mul(M.t(s * (o.span / 2 + 0.004), y + 0.01, z), upright)), 2, 1), styleOfSpoiler(o.plateStyle) || st || STYLE.carbon)
      const x = s * (o.span / 2) * o.strut
      const [yb, zb] = edgeAt(anchors.roof, x)
      const foot = [[zb - 0.13 - z, yb - 0.012 - y], [zb - 0.015 - z, yb - 0.02 - y], [c * 0.2, -0.022], [-c * 0.28, -0.012]]
      trim.add(transform(extrude(foot, 0.012, lod ? 0 : 0.003), M.mul(M.t(x, y, z), upright)), STYLE.gloss)
    }
    if (o.base) {
      const { blade, lamp } = roofSpoiler(anchors.roof, o.base, seg)
      if (o.base.style) trim.add(planar(blade, 0, 2), STYLE[o.base.style])
      else paint.add(blade, STYLE.paint)
      if (lamp && lod < 2) trim.add(lamp, LAMP.brake)
    }
    return { paint, trim }
  }
  // 'bridge': blade across the boot whose ends bend down to the deck, see `bridge` in parts.js
  if (kind === 'bridge') {
    const g = planar(bridge(x => anchors.deck(x, custom.z ?? 2.3), custom, seg), 0, 2)
    if (custom.style) trim.add(g, styleOfSpoiler(custom.style))
    else paint.add(g, STYLE.paint)
    return { paint, trim }
  }
  if (kind === 'blade') {
    const o = { span: d.width * 0.76, chord: 0.17, y: y0 + 0.075, z: z0 - 0.13, angle: 0.16, curveY: 0.012, sweep: -0.05, thick: 0.02, ...custom }
    const g = wing({ n, ...o, seg })
    ;(o.style ? trim : paint).add(planar(g, 0, 2), o.style ? STYLE[o.style] : STYLE.paint)
    caps(o.style ? trim : paint, o, o.style ? STYLE[o.style] : STYLE.paint)
    for (const s of [-1, 1]) trim.add(box(0.014, 0.085, 0.09, 0.005, 1), STYLE.gloss, M.t(s * o.span * 0.3, o.y - 0.04, o.z + 0.005))
  } else {
    const o = { span: d.width * 0.88, chord: 0.27, y: y0 + 0.27, z: z0 - 0.17, angle: 0.13, curveY: 0.015, sweep: 0, thick: 0.026, style: 'carbon', ...custom }
    const st = STYLE[o.style] || STYLE.carbon
    trim.add(planar(wing({ n, ...o, seg }), 0, 2), st)
    const plate = roundPoly([[-0.19, -0.1], [0.17, -0.1], [0.19, 0.055], [-0.12, 0.055]], 0.03, corners)
    for (const s of [-1, 1]) {
      const m = M.mul(M.t(s * (o.span / 2 + 0.004), o.y + 0.01, o.z), [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0])
      trim.add(planar(transform(extrude(plate, 0.01, bevel), m), 2, 1), st)
      // swan neck struts
      const x = s * o.span * (o.strut ?? 0.27)
      const pts = [[-0.1, y0 - o.y - 0.03], [0.03, y0 - o.y - 0.03], [0.0, -0.05], [0.03, 0.045], [0.0, 0.055], [-0.07, 0.02], [-0.075, -0.06]]
      trim.add(transform(extrude(roundPoly(pts, 0.03, Math.min(3, corners)), 0.011, bevel), M.mul(M.t(x, o.y, o.z), [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0])), STYLE.black)
    }
  }
  return { paint, trim }
}
function caps(bucket, o, style) {
  for (const s of [-1, 1]) bucket.add(ellipsoid(0.006, o.thick * 0.55, o.chord * 0.47, 10, 6), style, M.mul(M.t((s * o.span) / 2, o.y - 0.004, o.z + o.sweep), M.rx(-o.angle)))
}

// --- public, cached ---------------------------------------------------------------
const store = new Map()
const memo = (key, fn) => {
  let hit = store.get(key)
  if (!hit) store.set(key, (hit = fn()))
  return hit
}
const pack = parts => {
  const out = {}
  for (const k in parts) out[k] = parts[k] instanceof Bucket ? (parts[k].empty ? null : parts[k].data()) : parts[k]
  return out
}
const bodies = new Map() // under construction
const recent = new Set() // cars by last use, their models take about 13 MB each
let room = 8
/** Models of this many cars stay in memory, at least eight. */
export const keepModels = cars => (room = Math.max(8, cars))
function touch(id) {
  recent.delete(id)
  recent.add(id)
  for (const old of recent) {
    if (recent.size <= room) break
    recent.delete(old)
    for (const map of [store, bodies]) for (const key of map.keys()) if (key.split(':')[1] === old) map.delete(key)
  }
}
/** Works on a body for a few milliseconds, true once it is complete. */
function advance(d, lod) {
  touch(d.id)
  const key = `b:${d.id}:${lod}`
  if (store.has(key)) return true
  const work = bodies.get(key) ?? buildBody(d, lod)
  bodies.delete(key)
  const { done, value } = work.next()
  if (done) store.set(key, pack(value))
  else bodies.set(key, work)
  return done
}
function bodyData(d, lod) {
  while (!advance(d, lod));
  return store.get(`b:${d.id}:${lod}`)
}
const spoilerData = (d, variant, lod) => memo(`s:${d.id}:${variant}:${lod}`, () => pack(buildSpoiler(d, variant, lod, bodyData(d, lod).anchors)))
const wheelData = (d, variant, lod) =>
  memo(`w:${d.id}:${variant}:${lod}`, () => {
    const rims = d.rims || [{ style: 'split5', finish: 'silver' }, { style: 'twin10', finish: 'graphite' }, { style: 'mesh', finish: 'bronze' }]
    const spec = rims[clamp(variant | 0, 0, rims.length - 1)]
    const make = (w, rear) => ({ ...w, lean: d.lean, rim: w.rim ?? w.r * 0.74, dish: rear ? 0.085 : 0.05, ...d.brakes, ...spec, caliperAngle: rear ? -Math.PI * 0.5 : Math.PI * 0.5 })
    return pack({
      front: buildWheel(make(d.wheels.front, false), lod),
      rear: buildWheel(make(d.wheels.rear, true), lod),
      caliperFront: buildCaliper(make(d.wheels.front, false), lod),
      caliperRear: buildCaliper(make(d.wheels.rear, true), lod)
    })
  })

// --- final assembly -----------------------------------------------------------------
/** Bone slots used by the trim shader. */
export const BONE = { body: 0, wheel: 1, hub: 5, steer: 9, driver: 10, count: 11 }
const mirrorData = (d, wheel = false) => {
  const position = d.position.slice()
  const normal = d.normal.slice()
  for (let i = 0; i < position.length; i += 3) position[i] = -position[i]
  for (let i = 0; i < normal.length; i += 4) normal[i] = -normal[i]
  const index = d.index.slice()
  for (let i = 0; i < index.length; i += 3) {
    const t = index[i + 1]
    index[i + 1] = index[i + 2]
    index[i + 2] = t
  }
  let { uv } = d
  if (wheel) {
    uv = uv.slice()
    for (let i = 0; i < uv.length; i += 2) uv[i] = 1 - uv[i]
  }
  return { ...d, position, normal, index, uv }
}
/** Concatenates bucket data. parts: [data, bone, paintMask]. */
function concat(parts, bones) {
  parts = parts.filter(p => p[0])
  let nv = 0
  let ni = 0
  for (const [d] of parts) {
    nv += d.position.length / 3
    ni += d.index.length
  }
  const out = {
    position: new Float32Array(nv * 3),
    normal: new Int16Array(nv * 4),
    uv: new Float32Array(nv * 2),
    color: new Uint8Array(nv * 4),
    mat: new Uint8Array(nv * 4),
    index: nv < 65536 ? new Uint16Array(ni) : new Uint32Array(ni),
    triangles: ni / 3
  }
  if (bones) out.bone = new Uint8Array(nv * 4)
  let v = 0
  let q = 0
  for (const [d, bone, mask] of parts) {
    const n = d.position.length / 3
    out.position.set(d.position, v * 3)
    out.normal.set(d.normal, v * 4)
    out.uv.set(d.uv, v * 2)
    out.color.set(d.color, v * 4)
    out.mat.set(d.mat, v * 4)
    for (let i = 0; i < d.index.length; i++) out.index[q + i] = d.index[i] + v
    if (bones) for (let i = 0; i < n; i++) out.bone[(v + i) * 4] = bone
    // body colour is resolved per car at runtime, alpha 0 marks painted vertices
    if (mask) for (let i = 0; i < n; i++) out.color[(v + i) * 4 + 3] = 0
    v += n
    q += d.index.length
  }
  return out
}

/**
 * Ready to upload vehicle: LOD 0/1 give { paint, trim, glass }, coarser levels one single
 * mesh in `trim` that contains the painted surfaces as well.
 */
export function assemble(d, { rims = 0, spoiler = 0 }, lod) {
  touch(d.id)
  return memo(`a:${d.id}:${rims}:${spoiler}:${lod}`, () => {
    const b = bodyData(d, lod)
    const s = spoilerData(d, spoiler, lod)
    const w = wheelData(d, rims, lod)
    const merged = lod > 1
    const trim = [
      [b.trim, BONE.body],
      [s.trim, BONE.body],
      [b.steer, BONE.steer],
      [b.driver, BONE.driver],
      [w.front && mirrorData(w.front, true), BONE.wheel],
      [w.front, BONE.wheel + 1],
      [w.rear && mirrorData(w.rear, true), BONE.wheel + 2],
      [w.rear, BONE.wheel + 3]
    ]
    if (lod < 2) {
      trim.push([mirrorData(w.caliperFront), BONE.hub], [w.caliperFront, BONE.hub + 1], [mirrorData(w.caliperRear), BONE.hub + 2], [w.caliperRear, BONE.hub + 3])
    }
    if (merged) trim.push([b.paint, BONE.body, true], [s.paint, BONE.body, true])
    return {
      trim: concat(trim, true),
      paint: merged ? null : concat([[b.paint], [s.paint]], false),
      glass: merged ? null : b.glass,
      anchors: b.anchors
    }
  })
}

/** true if `assemble` can answer at once. */
export const assembled = (d, { rims = 0, spoiler = 0 }, lod) => store.has(`a:${d.id}:${rims}:${spoiler}:${lod}`)

/** Does the work of `assemble` ahead of time in steps of a few milliseconds each. */
export function* assembleSteps(d, variant, lod) {
  while (!advance(d, lod)) yield
  yield
  wheelData(d, variant.rims ?? 0, lod)
  yield
  spoilerData(d, variant.spoiler ?? 0, lod)
  yield
  assemble(d, variant, lod)
}
