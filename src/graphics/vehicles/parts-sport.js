// Rim faces and one-off parts of the sports and electric cars. Pure geometry, see parts.js.
import { clamp, lerp, smooth, TAU } from '../core/math.js'
import { append, computeNormals, Geo, lathe, V } from '../core/geo.js'

/** Spoke with a ridge along its middle, `sink`: how far the edges fall back. */
function blade(steps, fn) {
  const g = new Geo()
  const rings = Array.from({ length: steps + 1 }, (_, i) => {
    const { r, a, w, x, h, sink = 0.012, lean = 0 } = fn(i / steps)
    const at = (off, depth) => {
      const q = a + Math.asin(clamp(off / Math.max(r, 0.01), -0.95, 0.95))
      return [x - depth, Math.cos(q) * r, Math.sin(q) * r]
    }
    return [at(-w, h), at(-w, sink), at(w * lean, 0), at(w, sink), at(w, h)]
  })
  for (let e = 0; e < 4; e++) {
    const base = g.nv
    for (let i = 0; i <= steps; i++) for (const p of [rings[i][e], rings[i][e + 1]]) g.v(...p, 0, 0, 0, i / steps, e / 4)
    for (let i = 0; i < steps; i++) g.quad(base + i * 2, base + i * 2 + 2, base + i * 2 + 3, base + i * 2 + 1)
  }
  return computeNormals(g)
}

/** Additional RIMS for wheels.js, kit: { beam, around, pierced, coarse() }; same signature as there. */
export const sportRims = ({ beam, around, pierced, coarse }) => ({
  // paired parallel spokes that step outwards at 45 degrees like the traces of a circuit
  trace: (R, f, hub, q) => {
    const one = side => beam(q, t => {
      const r = lerp(0.05, R * 0.975, t)
      const off = lerp(0.02, 0.07, clamp((t - 0.5) * 3, 0, 1))
      return { r, a: side * Math.asin(off / Math.max(r, off * 1.05)), w: lerp(0.0125, 0.0095, t) + 0.004 * smooth(0.85, 1, t), x: lerp(hub, f - 0.005, Math.pow(t, 0.66)), h: 0.026 }
    })
    return [[around(append(one(1), one(-1)), 5), 'main']]
  },
  // nine spokes that swing like a wave
  wave: (R, f, hub, q) => [[around(beam(q + 2, t => ({
    r: lerp(0.05, R * 0.98, t),
    a: 0.2 * Math.sin(t * TAU * 0.78),
    w: lerp(0.017, 0.009, smooth(0, 0.8, t)) + 0.007 * smooth(0.82, 1, t),
    x: lerp(hub, f - 0.004, Math.pow(t, 0.6)),
    h: lerp(0.034, 0.02, t)
  })), 9), 'main']],
  // crossed wire spokes with a centre barrel
  wire: (R, f, hub, q) => {
    const lace = (side, sink) => around(beam(q > 2 ? 2 : 1, t => ({ r: lerp(0.045, R * 0.97, t), a: side * 0.62 * (1 - t), w: 0.0036, x: lerp(hub + 0.018 - sink, f - 0.016 - sink * 0.4, t), h: 0.005 })), coarse() ? 12 : 18, side * 0.08)
    const barrel = lathe([[hub - 0.03, 0.05], [hub + 0.02, 0.046], [hub + 0.034, 0.036], [hub + 0.036, 0.02], [hub + 0.05, 0.012], [hub + 0.05, 0]], coarse() ? 10 : 20)
    return [[append(append(lace(1, 0), lace(-1, 0)), lace(1, 0.03)), 'main'], [barrel, 'accent']]
  },
  // smooth disc with oval openings
  petal: (R, f, hub, q) => {
    const x = r => lerp(hub, f - 0.006, smooth(0.05, R * 0.62, r))
    const n = 8
    const hole = t => 1 / Math.hypot(Math.cos(t) / (R * 0.225), Math.sin(t) / (R * (0.105 + 0.04 * Math.cos(t))))
    const ring = pierced({ n, r1: R * 0.34, r2: R * 0.94, rc: R * 0.65, x, hole, depth: 0.03 }, q)
    const seg = coarse() ? 16 : 32
    const line = (a, b, m) => Array.from({ length: m + 1 }, (_, i) => { const r = lerp(a, b, i / m); return [x(r), r] })
    return [[append(around(ring, n), append(lathe([[f - 0.012, R * 0.985], [f - 0.006, R * 0.94]], seg), lathe(line(R * 0.34, 0.05, coarse() ? 1 : 3), seg))), 'main']]
  },
  // closed aero disc with narrow slots and a trim ring
  slot: (R, f, hub, q) => {
    const x = r => lerp(hub + 0.02, f - 0.004, smooth(0.05, R * 0.75, r))
    const n = 10
    const hole = t => 1 / Math.hypot(Math.cos(t) / (R * 0.2), Math.sin(t) / (R * (0.045 + 0.018 * Math.cos(t))))
    const ring = pierced({ n, r1: R * 0.46, r2: R * 0.93, rc: R * 0.7, x, hole, depth: 0.018 }, q)
    const seg = coarse() ? 16 : 36
    const line = (a, b, m) => Array.from({ length: m + 1 }, (_, i) => { const r = lerp(a, b, i / m); return [x(r), r] })
    const trim = lathe([[x(R * 0.44) - 0.002, R * 0.455], [x(R * 0.44) + 0.004, R * 0.45], [x(R * 0.42) + 0.004, R * 0.425], [x(R * 0.42) - 0.002, R * 0.42]], seg)
    return [[append(around(ring, n), append(lathe([[f - 0.01, R * 0.985], [f - 0.004, R * 0.93]], seg), lathe(line(R * 0.46, 0.03, coarse() ? 1 : 4), seg))), 'main'], [trim, 'accent']]
  },
  // floating halo ring in front of six short arms
  halo: (R, f, hub, q) => {
    const arms = around(beam(q, t => ({ r: lerp(0.05, R * 0.975, t), a: 0, w: lerp(0.03, 0.02, smooth(0, 0.5, t)) + 0.016 * smooth(0.6, 1, t), x: lerp(hub, f - 0.012, Math.pow(t, 0.7)), h: 0.022 })), 6)
    const [a, b, s] = [R * 0.8, R * 0.62, f - 0.001]
    const ring = lathe([[s - 0.02, a], [s - 0.003, a], [s, a - 0.004], [s, b + 0.004], [s - 0.003, b], [s - 0.02, b]], coarse() ? 18 : 40)
    return [[arms, 'main'], [ring, 'accent']]
  },
  // broad ridged blades with hard edges
  facet: (R, f, hub, q) => [[around(blade(Math.max(2, q >> 1), t => ({
    r: lerp(0.045, R * 0.98, t),
    a: 0.1 * t,
    w: lerp(0.02, R * 0.33, Math.pow(t, 1.5)),
    x: lerp(hub + 0.006, f - 0.002, Math.pow(t, 0.55)),
    h: 0.034,
    sink: lerp(0.008, 0.02, t),
    lean: lerp(0, -0.35, t)
  })), 5), 'main'], [around(beam(2, t => ({ r: lerp(0.06, R * 0.95, t), a: TAU / 10 + 0.05, w: 0.0085, x: lerp(hub - 0.004, f - 0.022, Math.pow(t, 0.7)), h: 0.016 })), 5), 'accent']],
  // swept vanes that carry an outer ring
  orbit: (R, f, hub, q) => {
    const vanes = around(beam(q + 1, t => ({ r: lerp(0.05, R * 0.97, t), a: 0.7 * Math.pow(t, 1.6), w: lerp(0.0125, 0.0075, t), x: lerp(hub, f - 0.012, Math.pow(t, 0.55)), h: 0.02 })), 12)
    const s = f - 0.002
    const ring = lathe([[s - 0.018, R * 0.9], [s, R * 0.895], [s, R * 0.8], [s - 0.018, R * 0.795]], coarse() ? 18 : 40)
    return [[vanes, 'main'], [ring, 'accent']]
  }
})
/**
 * Line at height y around one end of the body as n + 1 even points { p, n } on the right half,
 * from the centre outwards. end: 1 rear, -1 front, keep(x, z): limits of the line.
 */
export function contour(surf, y, end, keep, n = 16) {
  const hits = []
  for (let i = 0; i < surf.ni; i += 3) {
    for (let e = 0; e < 3; e++) {
      const [a, b] = [surf.idx[i + e] * 3, surf.idx[i + ((e + 1) % 3)] * 3]
      if (a > b || surf.pos[a + 1] < y === surf.pos[b + 1] < y) continue
      const t = (y - surf.pos[a + 1]) / (surf.pos[b + 1] - surf.pos[a + 1])
      const mix = l => [0, 1, 2].map(k => lerp(l[a + k], l[b + k], t))
      const p = mix(surf.pos)
      if (p[0] > -0.001 && p[2] * end > 0 && keep(p[0], p[2])) hits.push({ p, n: V.norm(mix(surf.nor)), a: Math.atan2(p[0], p[2] * end - 1) })
    }
  }
  hits.sort((p, q) => p.a - q.a)
  const run = [0]
  for (let i = 1; i < hits.length; i++) run.push(run[i - 1] + V.len(V.sub(hits[i].p, hits[i - 1].p)))
  const out = []
  for (let i = 0, k = 0; i <= n && hits.length > 1; i++) {
    const s = (run[run.length - 1] * i) / n
    while (k < run.length - 2 && run[k + 1] < s) k++
    const t = clamp((s - run[k]) / (run[k + 1] - run[k] || 1), 0, 1)
    out.push({ p: V.mix(hits[k].p, hits[k + 1].p, t), n: V.norm(V.mix(hits[k].n, hits[k + 1].n, t)) })
  }
  return out
}

/**
 * Mid mounted V engine under a rear window: tub, heads, plenum with runners, brace and silencer.
 * h: kit of `extra`, z: [front, rear], y: height of the crankcase, half(z): half width of the
 * opening, rim(z): height of its edge, heads / plenum: styles.
 */
export function engineBay(h, { z: [z0, z1], y = 0.56, half, rim, heads, plenum }) {
  const { trim, both, box, tube, grid, M, STYLE, lod } = h
  if (lod > 1) return
  const n = lod ? 6 : 12
  trim.add(grid(n, 4, (u, v) => {
    const [a, z] = [u * 2 - 1, lerp(z0, z1, v)]
    return [a * half(z), lerp(y - 0.1, rim(z), Math.abs(a) ** 5), z]
  }, { flipped: true }), { color: [0.012, 0.012, 0.013], rough: 0.8, metal: 0 })
  const mid = z0 + 0.5
  const metal = { color: [0.5, 0.51, 0.53], rough: 0.32, metal: 1 }
  trim.add(box(0.5, 0.16, 0.6, lod ? 0 : 0.03), { color: [0.05, 0.05, 0.055], rough: 0.5, metal: 0.7 }, M.t(0, y, mid))
  const cover = box(0.17, 0.075, 0.54, lod ? 0 : 0.026, 2)
  for (const s of [-1, 1]) {
    trim.add(cover, heads, M.mul(M.t(s * 0.255, y + 0.115, mid), M.rz(-s * 0.5)))
    for (let i = 0; i < (lod ? 0 : 4); i++) {
      const z = mid - 0.2 + i * 0.133
      trim.add(tube([[s * 0.06, y + 0.2, z], [s * 0.135, y + 0.235, z], [s * 0.19, y + 0.195, z], [s * 0.2, y + 0.12, z]], 0.024, 8), metal)
    }
  }
  trim.add(box(0.17, 0.085, 0.56, lod ? 0 : 0.034, 3), plenum, M.t(0, y + 0.215, mid))
  if (!lod) for (const x of [-0.045, 0, 0.045]) trim.add(tube(Array.from({ length: 13 }, (_, i) => [x + 0.009 * Math.sin((i / 12) * TAU), y + 0.258, mid - 0.24 + i * 0.04]), 0.005, 5), metal)
  // strut brace in front of the silencer
  const [a, b] = [mid - 0.26, mid + 0.44]
  for (const s of [-1, 1]) trim.add(tube([[s * (half(a) - 0.03), rim(a) - 0.05, a], [0, y + 0.3, mid + 0.1], [-s * (half(b) - 0.03), rim(b) - 0.05, b]], 0.0135, lod ? 4 : 8), STYLE.gloss)
  trim.add(tube([[-0.36, y + 0.07, z1 - 0.2], [0.36, y + 0.07, z1 - 0.2]], 0.1, lod ? 8 : 16), metal)
}
