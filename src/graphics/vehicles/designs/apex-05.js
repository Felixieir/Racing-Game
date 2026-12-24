import { VOLTAR } from './brands.js'

const ring = (x, y, z, r, n = 9) => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * Math.PI * 2) * r, y + Math.sin((i / n) * Math.PI * 2) * r, z])

// VOLTAR 8: long bonnet, short deck, fastback. A dark mask spans the whole front and holds two
// halo lamps per side, a lightning line of light runs between them. Everything that repeats
// comes in threes and leans forward: tail blades, fender gills, slots in the C pillar.
export default {
  name: 'VOLTAR 8',
  class: 'muscle',
  lean: true,
  loose: [1.3, 1.1, 1.1, 1],
  length: 4.75,
  width: 1.92,
  height: 1.36,
  wheelbase: 2.76,
  wheels: { front: { r: 0.355, w: 0.255, x: 0.91 }, rear: { r: 0.365, w: 0.3, x: 0.93 } },
  center: [[-2.25, 0.795], [-2, 0.845], [-1.6, 0.893], [-1.2, 0.925], [-0.8, 0.95], [-0.5, 0.965], [0, 0.98], [1, 1], [1.6, 1.005], [2.1, 0.995], [2.4, 0.99]],
  crest: [[-2.15, 0.79], [-1.9, 0.842], [-1.6, 0.87], [-1.38, 0.88], [-1, 0.876], [-0.5, 0.878], [0.1, 0.89], [0.6, 0.925], [1, 0.975], [1.38, 1.002], [1.7, 0.998], [2.1, 0.975], [2.35, 0.96]],
  crestX: [[-2.15, 0.72], [-1.9, 0.768], [-1.38, 0.8], [-0.8, 0.785], [0, 0.765], [0.6, 0.775], [1, 0.808], [1.38, 0.828], [1.8, 0.8], [2.3, 0.73]],
  wide: [[-2.15, 0.87], [-1.85, 0.905], [-1.38, 0.925], [-0.8, 0.892], [0, 0.87], [0.6, 0.884], [1, 0.928], [1.38, 0.958], [1.8, 0.935], [2.3, 0.865]],
  waist: [[-1, 0], [-0.4, 0.03], [0.2, 0.04], [0.7, 0.018], [1, 0]],
  sill: [[-2.3, 0.15], [-1.4, 0.155], [0, 0.16], [1.4, 0.175], [2, 0.22], [2.4, 0.27]],
  valley: [[-2.2, 0], [-1.9, 0.015], [-1.4, 0.03], [-0.8, 0.02], [-0.4, 0]],
  shoulderCrease: 1.3,
  arch: { lip: 0.014, roll: [0.007, 0.012] },
  nose: {
    center: [[0.15, -2.2], [0.25, -2.28], [0.42, -2.3], [0.6, -2.32], [0.735, -2.345], [0.81, -2.26]],
    corner: [[0.79, 0.15, -2], [0.85, 0.25, -2.06], [0.868, 0.42, -2.08], [0.868, 0.6, -2.1], [0.838, 0.735, -2.115], [0.73, 0.805, -2.04]],
    bow: 2.6,
    lip: 1.7
  },
  tail: {
    center: [[0.28, 2.28], [0.4, 2.36], [0.55, 2.4], [0.72, 2.4], [0.88, 2.425], [0.995, 2.42]],
    corner: [[0.79, 0.26, 2.08], [0.85, 0.4, 2.14], [0.868, 0.56, 2.17], [0.86, 0.72, 2.17], [0.825, 0.87, 2.18], [0.735, 0.965, 2.16]],
    bow: 2.8,
    lip: 2.2
  },
  cabin: {
    front: { base: [-0.56, 0.97], baseCorner: [0.7, -0.22], top: [0.28, 1.312], topCorner: [0.56, 0.43], bulge: 0.03 },
    rear: { base: [2, 1], baseCorner: [0.58, 1.68], top: [0.98, 1.29], topCorner: [0.515, 0.86], bulge: 0.03 },
    beltX: [[-0.22, 0.7], [0.1, 0.728], [0.6, 0.738], [1.1, 0.715], [1.68, 0.58]],
    railX: [[0.43, 0.555], [0.65, 0.568], [0.86, 0.515]],
    railY: [[0.43, 1.274], [0.65, 1.3], [0.86, 1.256]],
    roofY: [[0.28, 1.312], [0.55, 1.358], [0.74, 1.354], [0.98, 1.29]],
    bulge: 0.026
  },
  roof: 'body',
  windows: {
    side: { poly: [[1.045, -0.2], [1.44, -0.2], [1.62, 0.36], [1.47, 0.87], [1.13, 0.9]], round: 0.035 },
    back: { poly: [[2.24, 0.16], [3.76, 0.16], [3.72, 0.88], [2.28, 0.88]], round: 0.05 },
    belt: 0.012,
    seal: 0.01,
    sealStyle: 'satin'
  },
  sculpt: ({ smooth, lerp, curve }) => {
    const line = curve([[-1.2, 0.735], [0.35, 0.752], [0.8, 0.815], [1.15, 0.885], [2.1, 0.87]])
    return (x, y, z, nx, ny) => {
      if (ny > 0.4 && z < -0.4) {
        // raised centre of the bonnet with firm edges
        const w = smooth(-2.2, -1.85, z) * smooth(-0.45, -0.8, z) * smooth(0.4, 0.8, ny)
        return [0, w * 0.026 * smooth(lerp(0.44, 0.35, w), 0.31, x), 0]
      }
      if (nx < 0.35) return null
      // shoulder line that climbs over the hips, skin drawn in below it
      const s = line(z) - y
      const k = smooth(0.35, 0.8, nx) * smooth(-1.75, -1, z) * smooth(2.15, 1.7, z)
      return [k * (0.004 * Math.exp(-((s / 0.025) ** 2)) - 0.017 * smooth(0, 0.035, s) * smooth(0.3, 0.06, s)), 0, 0]
    }
  },
  scoops: [{ x: 0.165, z: -1.5, length: 0.72, width: 0.25, height: 0.05, taper: 0.86, rake: 0.05, square: 0.8, tail: 0.8 }],
  front: {
    vents: [
      {
        center: true,
        poly: [[0, 0.495], [0.6, 0.495], [0.8, 0.535], [0.85, 0.62], [0.815, 0.728], [0.5, 0.742], [0, 0.732]],
        depth: 0.085,
        fill: 'mesh',
        round: 0.03,
        slats: 3,
        slatStyle: 'black',
        slatSize: 0.0045,
        lamps: [[0.685, 0.628, -2.2, 0.066, 'bowl'], [0.505, 0.62, -2.27, 0.046, 'bowl']],
        lampDepth: 0.02,
        facing: [0.06, 0, -1],
        elements: [
          { type: 'drl', line: ring(0.685, 0.628, -2.2, 0.08), closed: true, size: 0.0065, depth: 0.012 },
          { type: 'drl', line: ring(0.505, 0.62, -2.27, 0.058, 8), closed: true, size: 0.005, depth: 0.014, lods: 0 },
          { type: 'drl', line: [[0.44, 0.645, -2.29], [0.235, 0.66, -2.32]], size: 0.0055, depth: 0.012 },
          { type: 'drl', line: [[0.235, 0.66, -2.32], [0.285, 0.602, -2.32]], size: 0.0055, depth: 0.012 },
          { type: 'drl', line: [[0.285, 0.602, -2.32], [0.08, 0.617, -2.33]], size: 0.0055, depth: 0.012 },
          { type: 'amber', line: [[0.775, 0.575, -2.16], [0.815, 0.64, -2.13], [0.79, 0.7, -2.15]], size: 0.0055, depth: 0.014 }
        ]
      },
      { center: true, poly: [[0, 0.2], [0.5, 0.2], [0.6, 0.26], [0.55, 0.38], [0, 0.395]], depth: 0.07, fill: 'honey', round: 0.025 },
      { poly: [[0.69, 0.235], [0.82, 0.265], [0.835, 0.41], [0.715, 0.385]], depth: 0.06, fill: 'mesh', round: 0.02 }
    ],
    badge: { at: [0, 0.62, -2.33], shapes: VOLTAR.emblem, depth: 0.01, lift: 0.004 }
  },
  rear: {
    lights: [
      {
        points: [[0.2, 0.702, 2.4], [0.5, 0.702, 2.37], [0.76, 0.715, 2.25], [0.87, 0.735, 2.06], [0.875, 0.832, 2.06], [0.76, 0.842, 2.25], [0.5, 0.845, 2.37], [0.2, 0.845, 2.4]],
        dir: [-0.22, 0, -1],
        round: 0.014,
        depth: 0.045,
        bowl: { color: [0.03, 0.003, 0.004], rough: 0.2, metal: 0.4 },
        // three blades per side: brake bar between two running lights, leaning outwards
        elements: [0, 1, 2].flatMap(i => {
          const [x, z] = [[0.27, 2.4], [0.45, 2.37], [0.64, 2.31]][i]
          const bar = (o, type, size) => ({ type, line: [[x + o, 0.722 + i * 0.004, z], [x + o + 0.066, 0.826 - (2 - i) * 0.001, z - 0.01]], size, depth: 0.016 })
          return [bar(-0.036, 'tail', 0.0055), bar(0, 'brake', 0.016), bar(0.036, 'tail', 0.0055)]
        }).concat({ type: 'amber', line: [[0.8, 0.742, 2.2], [0.855, 0.752, 2.1]], size: 0.007, depth: 0.014 }, { type: 'reverse', line: [[0.805, 0.815, 2.2], [0.858, 0.815, 2.1]], size: 0.007, depth: 0.014 })
      }
    ],
    vents: [
      { center: true, poly: [[0, 0.702], [0.192, 0.702], [0.192, 0.845], [0, 0.845]], depth: 0.014, fill: 'gloss', round: 0.008 },
      { center: true, poly: [[0, 0.3], [0.66, 0.3], [0.72, 0.36], [0.66, 0.44], [0.36, 0.455], [0.3, 0.42], [0, 0.42]], depth: 0.05, fill: 'honey', round: 0.02 },
      { poly: [[0.74, 0.525], [0.835, 0.54], [0.835, 0.568], [0.74, 0.555]], depth: 0.006, fill: { color: [0.3, 0.004, 0.006], rough: 0.3, metal: 0.2, pattern: 11 }, round: 0.008, minor: true }
    ],
    plate: [0.545, 2.4, 0],
    badge: { at: [0, 0.773, 2.4], shapes: VOLTAR.emblem },
    exhaust: [[0.51, 0.372, 2.385, 0.05]]
  },
  side: {
    handles: [[0.7, 0.862, 0.18, 0.026, 'chrome']],
    vents: [0, 1, 2].map(i => ({ poly: [[-0.93 + i * 0.062, 0.44], [-0.902 + i * 0.062, 0.44], [-0.842 + i * 0.062, 0.655], [-0.87 + i * 0.062, 0.655]], depth: 0.022, fill: 'gap', round: 0.008, minor: true }))
  },
  gaps: [
    { view: 'side', closed: true, line: [[-0.2, 1.03], [-0.34, 0.86], [-0.4, 0.6], [-0.36, 0.225], [0.78, 0.225], [0.94, 0.42], [0.98, 0.7], [0.88, 1.03]], round: 0.08 },
    { view: 'top', line: [[0, -2.25], [0.35, -2.24], [0.6, -2.17], [0.72, -1.98], [0.755, -1.4], [0.745, -0.7], [0.71, -0.24]] },
    { view: 'rear', on: 'all', closed: true, center: true, line: [[0, 0.866], [0.62, 0.866], [0.7, 0.93], [0.61, 1.06], [0.5, 1.33], [0, 1.33]], round: 0.03 },
    { view: 'side', closed: true, line: [[1.79, 0.8], [1.9, 0.8], [1.9, 0.91], [1.79, 0.91]], round: 0.054 }
  ],
  // slots in the C pillar, lightning stripe below the shoulder
  decals: [
    ...[0, 1, 2].map(i => ({ view: 'side', on: 'cabin', poly: [[1.06 + i * 0.075, 1.05], [1.095 + i * 0.075, 1.05], [1.015 + i * 0.068, 1.18 - i * 0.012], [0.98 + i * 0.068, 1.18 - i * 0.012]], round: 0.006, style: 'gloss', lods: 1 })),
    { view: 'side', poly: [[-1.18, 0.3], [-0.36, 0.3], [0.38, 0.335], [0.3, 0.385], [0.98, 0.42], [0.98, 0.4], [0.42, 0.365], [0.5, 0.31], [-0.36, 0.272], [-1.18, 0.272]], round: 0.001, grain: 0.18, style: 'gloss', lods: 1 }
  ],
  letters: [
    { lines: VOLTAR.logo, size: 0.034, weight: 0.24, slant: 0.15, view: 'rear', at: [-0.46, 0.66, 2.39] },
    { lines: VOLTAR.eight, size: 0.062, weight: 0.24, slant: 0.15, view: 'side', at: [0.92, 0.74, -0.62] }
  ],
  mirror: { at: [0.735, 0.95, -0.08] },
  cladding: { height: 0.05, style: 'black' },
  splitter: { out: 0.035, thick: 0.016, y: 0.136, style: 'rubber' },
  blade: { out: 0.012, thick: 0.024, y: 0.15, style: 'rubber' },
  spoilers: [
    { kind: 'none' },
    { kind: 'bridge', half: 0.755, rise: 0.09, chord: 0.21, thick: 0.028, z: 2.27, angle: 0.16, sweep: -0.08 },
    { kind: 'wing', span: 1.66, y: 1.25, z: 2.24, style: 'gloss' }
  ],
  brakes: { caliper: [0.7, 0.55, 0.02] },
  rims: [
    { style: 'classic5', finish: 'polished' },
    { style: 'bolt', finish: 'graphite', accent: 'polished' },
    { style: 'split5', finish: 'bronze' }
  ],
  interior: { floor: 0.225, seatZ: 0.56, dashZ: -0.16, zRear: 1.42, rear: true, accent: [0.2, 0.11, 0.42], insert: [0.24, 0.22, 0.2], accentLight: [0.42, 0.26, 0.9] }
}
