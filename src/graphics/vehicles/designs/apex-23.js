import { blade, inlay, per } from '../parts-hyper.js'
import { HALO } from './brands-sport.js'

const IVORY = { color: [0.72, 0.69, 0.61], rough: 0.32, metal: 0.02 }
const LIME = [0.62, 0.66, 0.1]
const nose = (x, y) => -2.15 + 0.28 * (Math.abs(x) / 0.85) ** 2.15 + 0.06 * Math.max(0, (y - 0.5) / 0.17) ** 2
const stern = x => 2.14 - 0.26 * (Math.abs(x) / 0.84) ** 2.25
/** Right half of a rounded ring around [0, y] from the top to the bottom, a, b: half axes. */
const ring = (y, a, b, z, n = 14, e = 2.7) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = Math.PI * (0.5 - i / n)
    const [c, s] = [Math.max(0, Math.cos(t)), Math.sin(t)]
    const p = [a * c ** (2 / e), y + b * Math.sign(s) * Math.abs(s) ** (2 / e)]
    return [...p, z(...p)]
  })
const flat = pts => pts.map(p => [p[0], p[1]])

// HALO ZERO: electric sports car around one figure, the zero. A ring of light frames the whole
// face, another one the tail, a third is pressed into the flank; behind the black glass bubble
// an ivory hoop spans from haunch to haunch and serves as the wing.
export default {
  name: 'HALO ZERO',
  class: 'electric',
  lean: true,
  loose: [1.5, 1.4, 1.3, 1.6],
  length: 4.34,
  width: 1.9,
  height: 1.2,
  wheelbase: 2.72,
  wheels: { front: { r: 0.338, w: 0.245, x: 0.925 }, rear: { r: 0.348, w: 0.3, x: 0.94 } },
  stations: [-1.8, -1.66, -1.5, -1.36, -1.16, -0.9, -0.55, -0.15, 0.25, 0.62, 0.92, 1.14, 1.36, 1.55, 1.74, 1.88],
  center: [[-2.05, 0.665], [-1.7, 0.735], [-1.36, 0.78], [-0.95, 0.81], [-0.3, 0.84], [0.5, 0.86], [1.1, 0.885], [1.6, 0.9], [2.1, 0.905]],
  crest: [[-1.9, 0.69], [-1.7, 0.765], [-1.36, 0.812], [-1.0, 0.792], [-0.5, 0.762], [0, 0.765], [0.5, 0.8], [0.95, 0.868], [1.36, 0.91], [1.7, 0.9], [2.1, 0.875]],
  crestX: [[-1.9, 0.64], [-1.6, 0.745], [-1.36, 0.785], [-0.9, 0.78], [-0.2, 0.78], [0.5, 0.798], [1.0, 0.83], [1.36, 0.838], [1.75, 0.785], [2.1, 0.69]],
  wide: [[-1.9, 0.8], [-1.65, 0.885], [-1.36, 0.925], [-0.9, 0.9], [-0.3, 0.885], [0.3, 0.892], [0.85, 0.925], [1.36, 0.955], [1.75, 0.91], [2.1, 0.8]],
  waist: [[-1.0, 0], [-0.5, 0.024], [0, 0.03], [0.5, 0.02], [1.0, 0]],
  sill: [[-2.1, 0.125], [-1.8, 0.125], [-0.9, 0.14], [0.9, 0.15], [1.7, 0.2], [2.1, 0.28]],
  valley: [[-1.9, 0], [-1.6, 0.016], [-1.2, 0.024], [-0.8, 0]],
  shoulderCrease: 0,
  nose: {
    center: [[0.14, -2.03], [0.22, -2.11], [0.34, -2.15], [0.49, -2.15], [0.6, -2.1], [0.665, -1.96]],
    corner: [[0.75, 0.14, -1.8], [0.82, 0.22, -1.85], [0.85, 0.35, -1.875], [0.845, 0.49, -1.87], [0.785, 0.61, -1.845], [0.665, 0.68, -1.79]],
    bow: 2.15,
    lip: 0
  },
  tail: {
    center: [[0.3, 1.98], [0.39, 2.07], [0.53, 2.12], [0.69, 2.14], [0.83, 2.15], [0.91, 2.12]],
    corner: [[0.74, 0.29, 1.8], [0.81, 0.39, 1.86], [0.845, 0.54, 1.885], [0.84, 0.7, 1.885], [0.795, 0.81, 1.875], [0.69, 0.875, 1.855]],
    bow: 2.25,
    lip: 1
  },
  cabin: {
    front: { base: [-1.02, 0.805], baseCorner: [0.655, -0.58], top: [-0.1, 1.16], topCorner: [0.49, 0.12], bulge: 0.036 },
    rear: { base: [1.7, 0.897], baseCorner: [0.49, 1.34], top: [0.86, 1.135], topCorner: [0.45, 0.8], bulge: 0.036 },
    beltX: [[-0.58, 0.655], [-0.2, 0.705], [0.35, 0.715], [0.85, 0.67], [1.34, 0.49]],
    railX: [[0.12, 0.49], [0.45, 0.505], [0.8, 0.45]],
    railY: [[0.12, 1.13], [0.45, 1.145], [0.8, 1.1]],
    roofY: [[-0.1, 1.16], [0.2, 1.196], [0.45, 1.197], [0.86, 1.135]],
    bulge: 0.036
  },
  roof: 'glass',
  windows: {
    alpha: 0.36,
    pillars: 'black',
    ws: { poly: [[-0.97, -0.2], [0.97, -0.2], [0.945, 0.93], [-0.945, 0.93]], round: 0.05 },
    side: { poly: [[1.026, -0.2], [1.62, -0.2], [1.7, 0.4], [1.6, 0.86], [1.07, 0.925]], round: 0.06 }
  },
  // the pressed ring on the flank
  sculpt: ({ smooth }) => (x, y, z, nx) => {
    if (nx < 0.35) return null
    const r = Math.hypot((z + 0.03) / 0.84, (y - 0.505 - z * 0.03) / 0.215)
    const d = 0.034 * smooth(1.02, 0.78, r) - 0.008 * Math.exp(-(((r - 1.1) / 0.09) ** 2))
    return d ? [-d, 0, 0] : null
  },
  front: {
    lights: [{ disc: { at: [0.575, 0.475, nose(0.575, 0.475)], r: 0.062 }, dir: [-0.2, -0.04, 0.98], depth: 0.055, lamps: [[0, 0, 0.041]] }],
    vents: [
      { center: true, poly: [[0, 0.275], [0.4, 0.275], [0.47, 0.25], [0.45, 0.2], [0, 0.2]], depth: 0.06, fill: 'mesh', round: 0.022, slats: 1, slatStyle: IVORY, slatSize: 0.007, slatDepth: 0.03, lods: 2 },
      { poly: [[0.6, 0.205], [0.72, 0.215], [0.775, 0.28], [0.755, 0.325], [0.65, 0.29]], depth: 0.06, fill: 'gap', round: 0.022 }
    ],
    badge: { at: [0, 0.475, -2.15], shapes: HALO.emblem, size: 1, lift: 0.004 }
  },
  rear: {
    lights: [
      {
        center: true,
        poly: flat(ring(0.665, 0.735, 0.122, () => 0)),
        far: [[0, 0.785], [0.72, 0.77], [0.72, 0.56], [0, 0.545]],
        round: 0.004,
        depth: 0.026,
        anchor: [0.66, 0.665, 2.0],
        where: (x, y, z, nx, ny) => z > 1.75 && ny < 0.8,
        elements: [
          { type: 'tail', line: ring(0.665, 0.718, 0.106, stern, 18), size: 0.0068, depth: 0.006 },
          { type: 'brake', line: [[0.43, 0.665, stern(0.43)], [0.63, 0.665, stern(0.63)]], size: 0.013, depth: 0.012 },
          { type: 'amber', line: [[0.45, 0.715, stern(0.45)], [0.62, 0.712, stern(0.62)]], size: 0.0065, depth: 0.012 },
          { type: 'reverse', line: [[0.45, 0.615, stern(0.45)], [0.6, 0.618, stern(0.6)]], size: 0.0065, depth: 0.012 }
        ]
      }
    ],
    vents: [{ center: true, poly: [[0, 0.33], [0.55, 0.33], [0.66, 0.36], [0.67, 0.43], [0.55, 0.47], [0, 0.47]], depth: 0.04, fill: 'black', round: 0.035 }],
    diffuser: { y: 0.32, width: 0.56, fins: 4, z: 1.98, finLow: 0.18 },
    exhaust: null,
    plate: [0.405, 2.09, 0]
  },
  side: { handles: [[0.27, 0.74, 0.15, 0.021]] },
  gaps: [
    { view: 'side', closed: true, line: [[-0.5, 1.0], [-0.62, 0.77], [-0.67, 0.5], [-0.63, 0.28], [-0.53, 0.205], [0.42, 0.205], [0.53, 0.29], [0.57, 0.5], [0.56, 0.78], [0.5, 1.0]], round: 0.07 },
    { view: 'top', line: [[0, -1.965], [0.25, -1.945], [0.45, -1.85], [0.55, -1.65], [0.58, -1.3], [0.61, -0.95], [0.665, -0.65]] },
    { view: 'top', closed: true, center: true, line: [[0, 2.06], [0.42, 2.0], [0.56, 1.86], [0.56, 1.58], [0.46, 1.38], [0, 1.38]], round: 0.08 },
    { view: 'side', closed: true, line: [[-0.9, 0.62], [-0.78, 0.62], [-0.78, 0.74], [-0.9, 0.74]], round: 0.058 }
  ],
  decals: [{ view: 'front', center: true, poly: flat(ring(0.475, 0.75, 0.128, () => 0)), round: 0.004, style: 'gloss', grain: 0.07, where: (x, y, z) => z < -1.7 }],
  letters: [
    { lines: HALO.zero, size: 0.046, weight: 0.19, view: 'rear', at: [0, 0.665, 2.15], style: IVORY },
    { lines: HALO.logo, size: 0.04, weight: 0.18, view: 'side', at: [0.88, 0.24, 0.06], style: IVORY }
  ],
  mirror: { at: [0.725, 0.83, -0.42], w: 0.165, h: 0.09, style: IVORY },
  splitter: { out: 0.03, y: 0.115, style: 'black' },
  blade: { out: 0.025, style: 'black' },
  cladding: { height: [[-2.1, 0.02], [-0.9, 0.035], [0.9, 0.045], [1.6, 0.05], [2.1, 0.03]], style: 'black' },
  extra: h => {
    inlay(h, { line: ring(0.475, 0.742, 0.121, nose, 18), width: 0.022, core: 0.0125, steps: 44 })
  },
  spoilers: [
    {
      kind: 'active',
      build: h => {
        const side = [
          [0.815, 0.85, 1.42, 0.1, -0.1, 1, 0.16, 0.03],
          [0.8, 0.945, 1.56, 0.1, -0.12, 1, 0.19, 0.036],
          [0.7, 1.03, 1.73, 0.06, -0.14, 1, 0.21, 0.036],
          [0.45, 1.075, 1.86, 0.03, -0.15, 1, 0.21, 0.032]
        ]
        const rows = [...side.map(r => r.map((v, i) => (i === 0 || i === 3 ? -v : v))), [0, 1.088, 1.9, 0, -0.15, 1, 0.21, 0.03], ...side.slice().reverse()]
        h.trim.add(blade(rows, { steps: per(h.lod, 40, 18, 10), round: per(h.lod, 12, 8, 4) }), IVORY)
      }
    },
    { kind: 'bridge', half: 0.62, rise: 0.05, chord: 0.18, z: 2.02, angle: 0.12, style: 'gloss' },
    { kind: 'wing', span: 1.56, chord: 0.26, y: 1.18, z: 2.0, angle: 0.13 }
  ],
  brakes: { caliper: LIME },
  rims: [
    { style: 'halo', finish: 'black', accent: 'white' },
    { style: 'orbit', finish: 'polished', accent: 'dark' },
    { style: 'wave', finish: 'graphite' }
  ],
  interior: { floor: 0.18, seatZ: 0.14, dashZ: -0.5, zRear: 0.72, leather: [0.5, 0.47, 0.41], insert: [0.05, 0.05, 0.055], accent: LIME, accentLight: [0.55, 0.6, 0.15] }
}
