import { BASALT } from './brands.js'

const COPPER = { color: [0.5, 0.21, 0.09], rough: 0.3, metal: 0.9 }
const STONE = { color: [0.34, 0.35, 0.34], rough: 0.4, metal: 0.4 }
/** z of the front and rear face at distance x from the centre line. */
const front = x => -2.36 + 0.175 * (x / 0.92) ** 3.2
const back = x => 2.46 - 0.21 * (x / 0.92) ** 3.2
const bar = (type, y, x0, x1, size, z = back, o = {}) => ({ type, line: [x0, x0 + (x1 - x0) * 0.4, x0 + (x1 - x0) * 0.75, x1].map(x => [x, y, z(x)]), size, depth: 0.014, ...o })
const post = (type, x, y0, y1, size, z = back) => ({ type, line: [[x, y0, z(x)], [x, y1, z(x)]], size, depth: 0.014 })

// BASALT V8: broad notchback hewn from one block. A knife edge runs along the flank, the bonnet
// carries a faceted power dome, brows and tail lights climb outwards in steps like basalt
// columns, louvres shade the upright rear window, four pipes leave the bumper.
export default {
  name: 'BASALT V8',
  class: 'muscle',
  lean: true,
  loose: [1.3, 1.25, 1.25, 1],
  length: 4.85,
  width: 1.98,
  height: 1.35,
  wheelbase: 2.84,
  wheels: { front: { r: 0.365, w: 0.275, x: 0.94 }, rear: { r: 0.375, w: 0.32, x: 0.955 } },
  rows: [0, 0.14, 0.42, 0.7, 0.87, 1],
  crease: { row: 3, sharp: 2.4 },
  line: [[-2.2, 0.695], [-1.42, 0.735], [-0.6, 0.738], [0.3, 0.752], [1, 0.808], [1.42, 0.842], [2.4, 0.822]],
  profile: [-0.075, -0.035, -0.022, 0.012, -0.045],
  creases: [
    { col: 1, sharp: [[-2.3, 0.6], [-2, 2], [-0.7, 2], [-0.3, 0]] },
    { col: 2, sharp: [[-2.3, 0], [-2, 1.6], [-0.8, 1.4], [-0.3, 0]] },
    { end: 'nose', sharp: 1.4 },
    { end: 'tail', sharp: 1.8 }
  ],
  // power dome between the inner columns of the cage
  deck: (z, a) => (z < -0.3 && a < 0.45 ? 0.044 * Math.min(1, Math.max(0, (z + 2.32) / 0.5)) * Math.min(1, (-0.3 - z) / 0.3) : 0),
  center: [[-2.28, 0.835], [-2.05, 0.872], [-1.6, 0.905], [-1.2, 0.928], [-0.8, 0.95], [-0.5, 0.968], [0, 0.985], [1, 1], [1.5, 1.01], [2, 1.012], [2.45, 1.005]],
  crest: [[-2.2, 0.838], [-1.95, 0.882], [-1.6, 0.902], [-1.42, 0.908], [-1, 0.905], [-0.4, 0.91], [0.2, 0.92], [0.7, 0.945], [1.1, 0.978], [1.42, 0.994], [1.8, 0.994], [2.2, 0.985], [2.42, 0.975]],
  crestX: [[-2.2, 0.785], [-1.95, 0.82], [-1.42, 0.84], [-0.8, 0.828], [0, 0.812], [0.6, 0.818], [1.1, 0.842], [1.42, 0.856], [1.9, 0.838], [2.4, 0.785]],
  wide: [[-2.2, 0.915], [-1.9, 0.945], [-1.42, 0.958], [-0.8, 0.935], [0, 0.918], [0.6, 0.93], [1.1, 0.965], [1.42, 0.98], [1.9, 0.962], [2.4, 0.905]],
  waist: [[-1, 0], [-0.4, 0.022], [0.2, 0.03], [0.7, 0.014], [1.05, 0]],
  sill: [[-2.35, 0.14], [-1.4, 0.15], [0, 0.155], [1.45, 0.17], [2.05, 0.22], [2.45, 0.27]],
  valley: [[-2.2, 0], [-1.9, 0.01], [-1.4, 0.022], [-0.8, 0.014], [-0.4, 0]],
  shoulderCrease: 1.7,
  arch: { lip: 0.016, roll: [0.009, 0.014] },
  nose: {
    center: [[0.14, -2.26], [0.24, -2.34], [0.44, -2.355], [0.66, -2.375], [0.775, -2.385], [0.845, -2.3]],
    corner: [[0.84, 0.14, -2.08], [0.905, 0.24, -2.14], [0.93, 0.44, -2.165], [0.935, 0.68, -2.18], [0.9, 0.775, -2.185], [0.8, 0.842, -2.11]],
    bow: 3.2,
    lip: 2.2
  },
  tail: {
    center: [[0.27, 2.32], [0.4, 2.42], [0.56, 2.45], [0.76, 2.455], [0.9, 2.475], [1.01, 2.47]],
    corner: [[0.84, 0.25, 2.14], [0.905, 0.4, 2.21], [0.93, 0.56, 2.24], [0.935, 0.8, 2.245], [0.895, 0.9, 2.25], [0.8, 0.98, 2.23]],
    bow: 3.2,
    lip: 2.4
  },
  cabin: {
    front: { base: [-0.5, 0.98], baseCorner: [0.745, -0.17], top: [0.32, 1.302], topCorner: [0.585, 0.47], bulge: 0.026 },
    rear: { base: [1.66, 1.008], baseCorner: [0.64, 1.42], top: [1.12, 1.286], topCorner: [0.55, 1.02], bulge: 0.022 },
    beltX: [[-0.17, 0.745], [0.1, 0.772], [0.6, 0.782], [1, 0.768], [1.42, 0.64]],
    railX: [[0.47, 0.58], [0.7, 0.594], [1.02, 0.55]],
    railY: [[0.47, 1.266], [0.7, 1.29], [1.02, 1.252]],
    roofY: [[0.32, 1.302], [0.6, 1.348], [0.88, 1.344], [1.12, 1.286]],
    bulge: 0.02
  },
  roof: 'body',
  windows: {
    side: { poly: [[1.045, -0.2], [1.63, -0.2], [1.735, 0.2], [1.62, 0.87], [1.13, 0.9]], round: 0.018 },
    back: { poly: [[2.22, 0.12], [3.78, 0.12], [3.74, 0.88], [2.26, 0.88]], round: 0.03 },
    pillar: [1.45, 0.03],
    belt: 0.014
  },
  sculpt: ({ smooth, sat, lerp }) => (x, y, z, nx) => {
    if (nx < 0.35) return null
    // chiselled hollow in the lower door that ends at a rising edge
    const s = y - lerp(0.3, 0.4, sat((z + 0.9) / 1.8))
    return [-smooth(0.35, 0.8, nx) * smooth(-0.95, -0.6, z) * smooth(0.98, 0.62, z) * 0.024 * smooth(-0.012, 0.02, s) * smooth(0.26, 0.06, s), 0, 0]
  },
  front: {
    lights: [
      {
        points: [[0.33, 0.652], [0.62, 0.652], [0.915, 0.66], [0.915, 0.748], [0.73, 0.748], [0.722, 0.722], [0.53, 0.722], [0.522, 0.696], [0.33, 0.696]].map(([x, y]) => [x, y, front(x)]),
        dir: [-0.25, -0.02, 0.96],
        round: 0.005,
        depth: 0.05,
        lamps: [[0.45, 0.672, -2.35, 0.0155], [0.62, 0.678, -2.31, 0.0195], [0.79, 0.686, -2.26, 0.0225]],
        // stepped brow
        elements: [bar('drl', 0.688, 0.34, 0.527, 0.0048, front), bar('drl', 0.714, 0.527, 0.727, 0.0048, front), bar('drl', 0.74, 0.727, 0.905, 0.0048, front), post('drl', 0.527, 0.688, 0.714, 0.0048, front), post('drl', 0.727, 0.714, 0.74, 0.0048, front), post('amber', 0.905, 0.672, 0.722, 0.006, front)]
      }
    ],
    vents: [
      { center: true, poly: [[0, 0.21], [0.52, 0.21], [0.69, 0.32], [0.72, 0.45], [0.6, 0.612], [0, 0.612]], depth: 0.1, fill: 'honey', round: 0.012, slats: 2, slatStyle: 'black', slatSize: 0.011, slatDepth: 0.04, slatSink: 0.018 },
      { center: true, poly: [[0, 0.648], [0.312, 0.648], [0.312, 0.698], [0, 0.706]], depth: 0.02, fill: 'gloss', round: 0.004 },
      { poly: [[0.79, 0.25], [0.89, 0.3], [0.905, 0.46], [0.845, 0.54], [0.775, 0.44]], depth: 0.06, fill: 'honey', round: 0.01 }
    ],
    badge: { at: [0, 0.678, -2.37], shapes: BASALT.emblem, depth: 0.008 }
  },
  rear: {
    lights: [
      {
        points: [[0.32, 0.742], [0.6, 0.742], [0.8, 0.746], [0.925, 0.752], [0.925, 0.892], [0.712, 0.892], [0.7, 0.845], [0.52, 0.845], [0.508, 0.8], [0.32, 0.8]].map(([x, y]) => [x, y, back(x)]),
        far: [[0.5, 0.735], [0.925, 0.745], [0.925, 0.9], [0.5, 0.86]].map(([x, y]) => [x, y, back(x)]),
        dir: [-0.22, 0, -1],
        round: 0.005,
        depth: 0.04,
        bowl: { color: [0.03, 0.003, 0.004], rough: 0.2, metal: 0.4 },
        elements: [
          bar('tail', 0.758, 0.34, 0.9, 0.0055),
          bar('brake', 0.782, 0.34, 0.9, 0.0105),
          bar('tail', 0.807, 0.53, 0.9, 0.0055),
          bar('brake', 0.829, 0.53, 0.9, 0.0105),
          bar('tail', 0.853, 0.722, 0.9, 0.0055),
          bar('brake', 0.875, 0.722, 0.9, 0.0105)
        ]
      }
    ],
    vents: [
      { center: true, lods: 1, poly: [[0, 0.742], [0.312, 0.742], [0.312, 0.8], [0, 0.8]], depth: 0.012, fill: 'gloss', round: 0.004, elements: [{ type: 'tail', line: [[0, 0.758, 2.46], [0.3, 0.758, 2.455]], size: 0.0045, depth: 0.007, lods: 1 }] },
      { center: true, poly: [[0, 0.29], [0.7, 0.29], [0.79, 0.37], [0.71, 0.475], [0.36, 0.475], [0.3, 0.42], [0, 0.42]], depth: 0.05, fill: 'honey', round: 0.012 },
      { poly: [[0.8, 0.545], [0.885, 0.555], [0.885, 0.578], [0.8, 0.57]], depth: 0.006, fill: { color: [0.3, 0.004, 0.006], rough: 0.3, metal: 0.2, pattern: 11 }, round: 0.004, minor: true }
    ],
    plate: [0.585, 2.45, 0],
    exhaust: [[0.475, 0.38, 2.445, 0.042], [0.6, 0.38, 2.43, 0.042]]
  },
  top: { vents: [{ poly: [[0.315, -1.5], [0.4, -1.56], [0.43, -1.38], [0.425, -1.16], [0.33, -1.1], [0.3, -1.28]], depth: 0.035, fill: 'gap', round: 0.008, slats: 4, slatStyle: 'black', slatSize: 0.011, slatDepth: 0.02, slatSink: 0.004 }] },
  side: {
    handles: [[0.8, 0.855, 0.18, 0.024, 'gloss']],
    vents: [{ poly: [[-0.97, 0.5], [-0.93, 0.4], [-0.82, 0.4], [-0.775, 0.5], [-0.815, 0.61], [-0.925, 0.61]], depth: 0.035, fill: 'honey', round: 0.008 }]
  },
  gaps: [
    { view: 'side', closed: true, line: [[-0.15, 1.03], [-0.3, 0.87], [-0.37, 0.6], [-0.33, 0.225], [0.86, 0.225], [1, 0.42], [1.05, 0.7], [0.98, 1.03]], round: 0.045 },
    { view: 'top', line: [[0, -2.29], [0.4, -2.28], [0.66, -2.21], [0.79, -2.02], [0.815, -1.5], [0.805, -0.8], [0.755, -0.19]] },
    { view: 'top', closed: true, center: true, line: [[0, 1.72], [0.62, 1.7], [0.71, 1.78], [0.735, 2.24], [0.67, 2.4], [0, 2.44]], round: 0.04 },
    { view: 'side', closed: true, line: [[1.95, 0.87], [2.06, 0.87], [2.09, 0.915], [2.06, 0.96], [1.95, 0.96], [1.92, 0.915]], round: 0.012 }
  ],
  // broad dark stripes with a fine light edge from nose to tail
  decals: [
    { stripe: [0.055, 0.235], above: 0.8, on: 'all', style: 'gloss' },
    { stripe: [0.25, 0.264], above: 0.8, on: 'all', style: STONE, lods: 1 }
  ],
  letters: [
    { lines: BASALT.logo.map(l => l.map(p => [p[0] * 1.25, p[1]])), size: 0.03, weight: 0.3, view: 'rear', at: [0, 0.692, 2.45], lift: 0.002 },
    { lines: BASALT.v8, size: 0.06, weight: 0.26, view: 'side', at: [0.95, 0.8, -0.6], style: COPPER }
  ],
  mirror: { at: [0.785, 0.96, -0.02], style: 'gloss', w: 0.2, h: 0.115 },
  cladding: { height: 0.06, style: 'black' },
  splitter: { out: 0.045, thick: 0.018, y: 0.124, style: 'rubber' },
  blade: { out: 0.02, thick: 0.028, y: 0.138, style: 'rubber' },
  // louvres over the rear window
  *extra({ trim, both, lod, cabin, skinOf, grid, tube, STYLE, lerp }) {
    if (lod > 1) return
    const n = lod ? 4 : 8
    const skin = skinOf(cabin, -0.6, 0.6, 1.1, 1.75)
    // z of the glass at height y, so that every blade runs level
    const depth = (x, y) => {
      let [lo, hi] = [1.05, 1.78]
      for (let i = 0; i < 12; i++) skin(x, (lo + hi) / 2) > y ? (lo = (lo + hi) / 2) : (hi = (lo + hi) / 2)
      return (lo + hi) / 2
    }
    const half = t => lerp(0.535, 0.455, t)
    for (let i = 0; i < 5; i++) {
      yield
      const y = lerp(1.066, 1.236, i / 4)
      const w = half((y - 1.03) / 0.24)
      const line = Array.from({ length: n + 1 }, (_, k) => { const x = lerp(-w, w, k / n); return [x, depth(x, y)] })
      const blade = [[0.012, 0.004], [0.016, 0.012], [0.02, 0.072], [0.012, 0.074], [0.004, 0.012]]
      trim.add(grid(blade.length - 1, n, (u, v) => {
        const [x, z] = line[Math.round(v * n)]
        const [h, o] = blade[Math.round(u * (blade.length - 1))]
        return [x, y + h, z + o]
      }), STYLE.black)
    }
    both(trim, tube([0, 0.25, 0.5, 0.75, 1].map(t => { const y = lerp(1.045, 1.262, t); return [half(t) * 0.97, y + 0.014, depth(half(t) * 0.97, y) + 0.022] }), 0.011, lod ? 4 : 6), STYLE.black)
  },
  spoilers: [
    { kind: 'bridge', half: 0.8, rise: 0.085, chord: 0.2, thick: 0.03, z: 2.33, angle: 0.13, sweep: -0.04 },
    { kind: 'none' },
    { kind: 'wing', span: 1.78, chord: 0.29, y: 1.3, z: 2.29, style: 'carbon' }
  ],
  brakes: { caliper: [0.5, 0.21, 0.09] },
  rims: [
    { style: 'hexa', finish: 'graphite', accent: 'polished' },
    { style: 'classic5', finish: 'black' },
    { style: 'forged', finish: 'silver' }
  ],
  interior: { floor: 0.215, seatZ: 0.6, dashZ: -0.11, zRear: 1.34, rear: true, accent: [0.42, 0.17, 0.07], insert: [0.05, 0.05, 0.052], accentLight: [0.62, 0.27, 0.1] }
}
