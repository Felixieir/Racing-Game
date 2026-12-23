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
export { V }
