import { bar, cast, VIEW } from '../parts-super.js'
import { RIM_STYLES } from '../wheels.js'
import { VOLTAR } from './brands.js'
import { V10 } from './brands-super.js'

const own = (name, other) => (RIM_STYLES.includes(name) ? name : other)
const MOUTH = [[0, 0.165], [0.56, 0.165], [0.7, 0.225], [0.63, 0.395], [0, 0.405]]
const PANEL = [[0.19, 0.692], [0.8, 0.692], [0.872, 0.74], [0.842, 0.822], [0.19, 0.822]]

// VOLTAR V10: front mid engine, the crew sits just ahead of the rear axle behind an endless
// bonnet. The mask of the VOLTAR 8 has become a slit with one bolt of light, the threes turn
// into five strokes per side, ten in all: in the mouth, in the tail and in the wheels.
export default {
  name: 'VOLTAR V10',
  class: 'super',
  lean: true,
  loose: [1, 1, 1.08, 1.25],
  length: 4.68,
  width: 1.97,
  height: 1.24,
  wheelbase: 2.74,
  wheels: { front: { r: 0.348, w: 0.265, x: 0.945 }, rear: { r: 0.36, w: 0.335, x: 0.968 } },
  rows: [0, 0.14, 0.4, 0.68, 0.85, 1],
  crease: { row: 3, sharp: 2.8 },
  line: [[-2.0, 0.5], [-1.4, 0.655], [-0.9, 0.655], [-0.3, 0.625], [0.3, 0.62], [0.8, 0.7], [1.2, 0.79], [1.6, 0.8], [2.3, 0.75]],
  profile: [-0.045, -0.03, -0.046, 0.012, -0.04],
  center: [[-2.2, 0.625], [-1.95, 0.68], [-1.6, 0.735], [-1.2, 0.785], [-0.8, 0.825], [-0.4, 0.86], [0, 0.885], [0.8, 0.92], [1.4, 0.94], [1.9, 0.945], [2.2, 0.945], [2.4, 0.957]],
  crest: [[-2.05, 0.615], [-1.8, 0.7], [-1.55, 0.765], [-1.33, 0.79], [-1, 0.788], [-0.5, 0.785], [0, 0.8], [0.5, 0.835], [0.95, 0.895], [1.35, 0.93], [1.7, 0.93], [2.1, 0.908], [2.35, 0.905]],
  crestX: [[-2.05, 0.72], [-1.75, 0.765], [-1.36, 0.8], [-0.8, 0.785], [0, 0.76], [0.5, 0.775], [1, 0.825], [1.36, 0.845], [1.8, 0.81], [2.3, 0.735]],
  wide: [[-2.05, 0.86], [-1.75, 0.915], [-1.36, 0.945], [-0.8, 0.9], [-0.2, 0.875], [0.4, 0.885], [0.9, 0.95], [1.36, 0.985], [1.8, 0.955], [2.3, 0.87]],
  waist: [[-1, 0], [-0.5, 0.025], [0.1, 0.045], [0.6, 0.025], [0.95, 0]],
  sill: [[-2.3, 0.125], [-1.4, 0.13], [0, 0.135], [1.36, 0.155], [1.9, 0.22], [2.35, 0.3]],
  valley: [[-2.1, 0], [-1.7, 0.01], [-1.36, 0.012], [-0.9, 0.028], [-0.4, 0.014], [0, 0]],
  shoulderCrease: [[-2.1, 1.4], [-1, 1.2], [-0.2, 0.7], [0.6, 1.6], [1.2, 2.6], [2.3, 2.6]],
  arch: { lip: 0.014 },
  nose: {
    center: [[0.13, -2.12], [0.22, -2.21], [0.34, -2.25], [0.47, -2.275], [0.575, -2.3], [0.63, -2.2]],
    corner: [[0.79, 0.13, -1.86], [0.85, 0.22, -1.93], [0.872, 0.34, -1.955], [0.868, 0.47, -1.965], [0.83, 0.56, -1.96], [0.73, 0.612, -1.89]],
    bow: 2.2,
    lip: 1.6
  },
  tail: {
    center: [[0.32, 2.2], [0.43, 2.29], [0.58, 2.33], [0.73, 2.345], [0.86, 2.365], [0.957, 2.41]],
    corner: [[0.79, 0.29, 2.0], [0.86, 0.43, 2.07], [0.888, 0.58, 2.1], [0.882, 0.74, 2.11], [0.84, 0.86, 2.125], [0.745, 0.912, 2.12]],
    bow: 2.6,
    lip: 2.4
  },
  cabin: {
    front: { base: [-0.34, 0.862], baseCorner: [0.69, 0.06], top: [0.42, 1.2], topCorner: [0.52, 0.58], bulge: 0.03 },
    rear: { base: [2.02, 0.95], baseCorner: [0.5, 1.72], top: [1.02, 1.19], topCorner: [0.475, 0.95], bulge: 0.026 },
    beltX: [[0.06, 0.69], [0.4, 0.715], [0.9, 0.7], [1.3, 0.645], [1.72, 0.5]],
    railX: [[0.58, 0.515], [0.75, 0.52], [0.95, 0.475]],
    railY: [[0.58, 1.16], [0.75, 1.186], [0.95, 1.15]],
    roofY: [[0.42, 1.2], [0.7, 1.24], [1.02, 1.192]],
    bulge: 0.028
  },
  roof: 'body',
  windows: {
    // the sill of the side window makes the step of a bolt
    side: { poly: [[1.045, -0.2], [1.4, -0.2], [1.44, 0.2], [1.68, 0.32], [1.5, 0.87], [1.12, 0.9]], round: 0.02 },
    back: { poly: [[2.2, 0.1], [3.8, 0.1], [3.74, 0.9], [2.26, 0.9]], round: 0.04 },
    belt: 0.01
  },
  sculpt: ({ smooth, lerp }) => (x, y, z, nx, ny) => {
    if (ny < 0.4 || z > -0.1) return null
    // power dome that widens towards the windscreen, firm edges
    const edge = lerp(0.2, 0.4, smooth(-2.2, -0.5, z))
    const w = smooth(-2.2, -1.7, z) * smooth(-0.15, -0.5, z)
    return [0, w * 0.034 * smooth(edge + 0.05, edge - 0.03, x) + w * 0.01 * smooth(0.06, 0, x), 0]
  },
  front: {
    vents: [
      {
        center: true,
        poly: [[0, 0.492], [0.27, 0.492], [0.33, 0.462], [0.62, 0.482], [0.83, 0.545], [0.858, 0.592], [0.62, 0.577], [0.36, 0.56], [0.3, 0.552], [0, 0.552]],
        depth: 0.05,
        fill: 'gloss',
        round: 0.008,
        lamps: [[0.62, 0.527, -2.1, 0.021], [0.72, 0.546, -2.04, 0.021]],
        lampDepth: 0.024,
        elements: [
          { type: 'drl', line: [[0.838, 0.582, -1.98], [0.7, 0.57, -2.08], [0.47, 0.548, -2.17]], size: 0.006, depth: 0.01, sharp: true },
          { type: 'drl', line: [[0.47, 0.548, -2.17], [0.53, 0.495, -2.15]], size: 0.006, depth: 0.01, sharp: true },
          { type: 'drl', line: [[0.53, 0.495, -2.15], [0.35, 0.488, -2.21], [0.29, 0.515, -2.23], [0.11, 0.522, -2.27]], size: 0.006, depth: 0.01, sharp: true },
          { type: 'amber', line: [[0.765, 0.53, -2.02], [0.835, 0.558, -1.97]], size: 0.005, depth: 0.012 }
        ]
      },
      { center: true, poly: MOUTH, depth: 0.09, fill: 'mesh', round: 0.02 },
      { poly: [[0.745, 0.2], [0.845, 0.235], [0.862, 0.42], [0.78, 0.43]], depth: 0.07, fill: 'gap', round: 0.014, slats: 2, slatStyle: 'gloss' }
    ],
    badge: { at: [0, 0.6, -2.29], shapes: VOLTAR.emblem, depth: 0.008, lift: 0.004 }
  },
  rear: {
    lights: [{ poly: PANEL, round: 0.01, depth: 0.035, anchor: [0.62, 0.76, 2.2], bowl: { color: [0.02, 0.003, 0.004], rough: 0.2, metal: 0.4 }, cover: { color: [0.03, 0.004, 0.005], rough: 0.05, metal: 0.6, alpha: 0.2 }, elements: [] }],
    vents: [
      { center: true, poly: [[0, 0.692], [0.186, 0.692], [0.186, 0.822], [0, 0.822]], depth: 0.004, fill: 'gloss', round: 0.004 },
      { center: true, poly: [[0, 0.36], [0.5, 0.36], [0.62, 0.4], [0.56, 0.5], [0.34, 0.5], [0.28, 0.47], [0, 0.47]], depth: 0.05, fill: 'honey', round: 0.012 },
      { poly: [[0.735, 0.42], [0.86, 0.46], [0.872, 0.62], [0.8, 0.6]], depth: 0.05, fill: 'gap', round: 0.012, slats: 2, slatStyle: 'gloss' }
    ],
    diffuser: { y: 0.33, width: 0.72, fins: 6, z: 2.24, finLow: 0.235 },
    plate: [0.555, 2.35, 0]
  },
  side: {
    handles: [[0.64, 0.745, 0.15, 0.02]],
    vents: [
      // hot air of the front wheel house
      { poly: [[-0.93, 0.6], [-0.86, 0.645], [-0.42, 0.622], [-0.555, 0.47], [-0.465, 0.462], [-0.7, 0.275], [-0.9, 0.25]], depth: 0.06, fill: 'gap', round: 0.008 },
      // outlet of the side pipes
      { poly: [[0.46, 0.1], [0.87, 0.1], [0.85, 0.262], [0.56, 0.262]], depth: 0.075, fill: 'gap', round: 0.02 }
    ]
  },
  top: {
    vents: [
      { poly: [[0.36, -1.34], [0.545, -1.3], [0.665, -0.86], [0.475, -0.8]], depth: 0.055, fill: 'gap', round: 0.014, slats: 4, slatStyle: 'gloss', slatSize: 0.01, slatDepth: 0.03 }
    ]
  },
  gaps: [
    { view: 'side', closed: true, line: [[0.0, 1.0], [-0.14, 0.82], [-0.21, 0.58], [-0.17, 0.21], [0.42, 0.21], [0.66, 0.34], [0.82, 0.58], [0.82, 0.8], [0.72, 1.0]], round: 0.06 },
    { view: 'top', line: [[0, -2.2], [0.4, -2.17], [0.68, -2.02], [0.775, -1.7], [0.79, -1.0], [0.735, -0.3], [0.7, 0.02]] },
    { view: 'rear', on: 'all', closed: true, center: true, line: [[0, 0.845], [0.62, 0.845], [0.71, 0.89], [0.62, 0.945], [0.515, 1.0], [0.468, 1.12], [0.43, 1.185], [0, 1.185]], round: 0.03 },
    { view: 'side', line: [[1.77, 0.1], [1.8, 0.35], [1.84, 0.6], [1.9, 0.72]] },
    { view: 'side', line: [[-1.8, 0.1], [-1.77, 0.3], [-1.76, 0.44], [-1.72, 0.56]] }
  ],
  letters: [
    { lines: VOLTAR.logo, size: 0.036, weight: 0.24, slant: 0.15, view: 'rear', at: [0, 0.757, 2.35], style: 'chrome' },
    { lines: V10, size: 0.036, weight: 0.24, slant: 0.15, view: 'rear', at: [0.62, 0.655, 2.3], style: 'chrome' },
    { lines: V10, size: 0.044, weight: 0.24, slant: 0.15, view: 'side', at: [0.92, 0.7, -0.66], style: 'chrome' }
  ],
  cowl: 0.018,
  mirror: { at: [0.735, 0.865, 0.2], w: 0.18, h: 0.1 },
  splitter: { out: 0.045, y: 0.105 },
  blade: { out: 0.028, y: 0.125, to: 0.46 },
  cladding: { height: [[-2.3, 0.02], [-0.9, 0.035], [0.9, 0.04], [1.7, 0.06], [2.35, 0.03]], style: 'black' },
  spoilers: [
    { kind: 'none' },
    { kind: 'blade', span: 1.44, chord: 0.17, y: 1.035, z: 2.28, angle: 0.14, curveY: 0.012, sweep: -0.07 },
    { kind: 'wing', span: 1.72, chord: 0.28, y: 1.23, z: 2.2 }
  ],
  brakes: { caliper: [0.7, 0.55, 0.02] },
  rims: [
    { style: own('ten', 'turbine'), finish: 'graphite', accent: 'polished', centerLock: true, lockColor: [0.7, 0.55, 0.02] },
    { style: 'twin10', finish: 'polished', centerLock: true, lockColor: [0.1, 0.1, 0.11] },
    { style: 'bolt', finish: 'gold' }
  ],
  interior: { floor: 0.19, seatZ: 0.76, dashZ: 0.1, zRear: 1.36, accent: [0.42, 0.33, 0.02], accentLight: [0.7, 0.55, 0.02] },
  extra: h => {
    const { trim, both, lod, STYLE, LAMP, V, surf } = h
    if (lod > 1) return
    // five leaning strokes per side
    const mouth = cast(surf, VIEW.front.dir, MOUTH.map(p => VIEW.front.at(...p)))
    const tail = cast(surf, VIEW.rear.dir, PANEL.map(p => VIEW.rear.at(...p)))
    const side = cast(surf, VIEW.side.dir, [[2, 0.25, -0.93], [2, 0.65, -0.4]])
    const stroke = (hit, a, b, sink, o, style) => {
      const [p, q] = [hit(a), hit(b)]
      const n = V.norm(V.add(p.n, q.n))
      both(trim, bar(V.mad(p.p, n, -sink), V.mad(q.p, n, -sink), n, o, lod), style)
    }
    for (let i = 0; i < 5; i++) {
      const x = 0.055 + i * 0.112
      stroke(mouth, [x, 0.17, -3], [x + 0.095, 0.4, -3], 0.022, { w: 0.02, h: 0.012, foot: 0.02 }, STYLE.gloss)
      // running light and brake light share a stroke that grows towards the outside
      const [u, t] = [0.325 + i * 0.1, i / 4]
      const [y0, y1, lean] = [0.722 - t * 0.012, 0.786 + t * 0.02, 0.05 + t * 0.012]
      stroke(tail, [u, y0, 3], [u + lean, y1, 3], 0.012, { w: 0.014, h: 0.006 }, { ...LAMP.tail, pattern: 0 })
      stroke(tail, [u + 0.026, y0, 3], [u + 0.026 + lean, y1, 3], 0.014, { w: 0.03, h: 0.004 }, { ...LAMP[i > 3 ? 'amber' : 'brake'], pattern: 0 })
      const k = (i + 0.6) / 5.2
      stroke(side, [2, 0.27, -0.9 + 0.18 * k], [2, 0.625, -0.915 + 0.47 * k], 0.022, { w: 0.016, h: 0.01, foot: 0.02 }, STYLE.gloss)
    }
    stroke(tail, [0.232, 0.722, 3], [0.282, 0.786, 3], 0.014, { w: 0.014, h: 0.004 }, LAMP.reverse)
    // twin pipes ahead of the rear wheel
    const { tube } = h
    for (const z of [0.6, 0.73]) {
      both(trim, tube([[0.72, 0.182, z - 0.16], [0.84, 0.18, z - 0.07], [0.945, 0.178, z]], 0.048, lod ? 9 : 20, { caps: false }), STYLE.steel)
      both(trim, tube([[0.942, 0.178, z - 0.003], [0.84, 0.18, z - 0.07], [0.78, 0.182, z - 0.12]], 0.041, lod ? 9 : 16), STYLE.soot)
    }
  }
}
