import { VICO } from './brands.js'

// VICO 16: cheeky two door city hatch. Bubble cabin, wheels at the corners. The VICO face
// is a pair of goggles: two ring lamps joined by a light bridge on a black band, the strap
// runs along the flank to the ring shaped tail lamps.
export default {
  name: 'VICO 16',
  class: 'compact',
  lean: true,
  length: 3.75,
  width: 1.72,
  height: 1.42,
  wheelbase: 2.44,
  wheels: { front: { r: 0.32, w: 0.2, x: 0.842 }, rear: { r: 0.32, w: 0.2, x: 0.846 } },
  stations: [-1.47, -1.34, -1.19, -1.03, -0.83, -0.5, -0.08, 0.36, 0.74, 0.99, 1.17, 1.32, 1.43, 1.52],
  center: [[-1.79, 0.77], [-1.6, 0.825], [-1.3, 0.885], [-0.92, 0.945], [0, 0.97], [1.2, 0.965], [1.55, 0.955], [1.75, 0.935]],
  crest: [[-1.6, 0.775], [-1.45, 0.82], [-1.22, 0.855], [-0.9, 0.87], [-0.4, 0.88], [0.3, 0.9], [0.8, 0.927], [1.2, 0.95], [1.45, 0.95], [1.6, 0.94]],
  crestX: [[-1.6, 0.6], [-1.42, 0.665], [-1.2, 0.705], [-0.8, 0.72], [0, 0.735], [0.7, 0.745], [1.2, 0.748], [1.45, 0.712], [1.6, 0.645]],
  wide: [[-1.6, 0.735], [-1.42, 0.82], [-1.22, 0.858], [-0.8, 0.836], [0, 0.826], [0.7, 0.84], [1.22, 0.866], [1.42, 0.84], [1.6, 0.765]],
  waist: [[-0.9, 0], [-0.4, 0.016], [0.3, 0.02], [0.9, 0]],
  sill: [[-1.9, 0.17], [-1.2, 0.165], [0, 0.17], [1.2, 0.185], [1.83, 0.25]],
  nose: {
    center: [[0.17, -1.8], [0.26, -1.875], [0.39, -1.905], [0.55, -1.905], [0.69, -1.88], [0.775, -1.79]],
    corner: [[0.655, 0.17, -1.6], [0.7, 0.26, -1.655], [0.722, 0.4, -1.68], [0.72, 0.56, -1.68], [0.69, 0.69, -1.655], [0.6, 0.775, -1.6]],
    bow: 2.2
  },
  tail: {
    center: [[0.26, 1.74], [0.36, 1.8], [0.5, 1.83], [0.66, 1.83], [0.81, 1.815], [0.935, 1.78]],
    corner: [[0.655, 0.24, 1.585], [0.705, 0.36, 1.635], [0.732, 0.52, 1.66], [0.73, 0.68, 1.655], [0.705, 0.82, 1.635], [0.645, 0.94, 1.6]],
    bow: 2.4,
    lip: 0.4
  },
  cabin: {
    front: { base: [-0.92, 0.94], baseCorner: [0.665, -0.6], top: [-0.2, 1.375], topCorner: [0.56, -0.07], bulge: 0.03 },
    rear: { base: [1.74, 0.94], baseCorner: [0.63, 1.55], top: [1.49, 1.34], topCorner: [0.53, 1.33], bulge: 0.034 },
    beltX: [[-0.6, 0.665], [-0.2, 0.712], [0.4, 0.73], [1.0, 0.718], [1.55, 0.63]],
    railX: [[-0.07, 0.56], [0.5, 0.592], [1.33, 0.53]],
    railY: [[-0.07, 1.335], [0.4, 1.372], [0.9, 1.355], [1.33, 1.305]],
    roofY: [[-0.2, 1.375], [0.35, 1.42], [0.9, 1.408], [1.49, 1.34]],
    bulge: 0.028
  },
  roof: 'black',
  windows: {
    side: { poly: [[1.04, -0.2], [1.78, -0.2], [1.76, 0.4], [1.66, 0.88], [1.13, 0.9]], round: 0.07 },
    back: { poly: [[2.2, 0.13], [3.8, 0.13], [3.78, 0.88], [2.22, 0.88]], round: 0.09 },
    pillar: [1.49, 0.035],
    belt: 0.014
  },
  // goggle strap: a soft raised band along the flank, hollow door skin below it
  sculpt: ({ smooth, lerp, sat }) => (x, y, z, nx) => {
    if (nx < 0.35) return null
    const t = sat((z + 1.5) / 3)
    const line = lerp(0.672, 0.79, t)
    const k = smooth(0.3, 0.75, nx)
    const strap = smooth(-0.06, -0.035, y - line) * smooth(0.045, 0.02, y - line)
    const door = smooth(-0.86, -0.5, z) * smooth(0.86, 0.45, z)
    const hollow = Math.exp(-(((y - lerp(0.42, 0.5, t)) / 0.12) ** 2)) * door
    return [k * (0.006 * strap - 0.016 * hollow), 0, 0]
  },
  front: {
    lights: [
      {
        disc: { at: [0.555, 0.655, -1.78], r: 0.112 },
        dir: [-0.28, -0.1, 0.95],
        depth: 0.075,
        lamps: [[0, 0, 0.05, 'bowl']],
        arcs: [
          { ring: 0.85, size: 0.008, depth: 0.01 },
          { ring: 0.66, from: 205, to: 335, size: 0.005, depth: 0.02, type: 'amber' }
        ]
      }
    ],
    vents: [
      {
        center: true,
        poly: [[0, 0.7], [0.5, 0.725], [0.64, 0.7], [0.68, 0.62], [0.6, 0.55], [0.4, 0.575], [0, 0.605]],
        depth: 0.01,
        fill: 'gloss',
        round: 0.05,
        elements: [{ type: 'drl', line: [[0.075, 0.655, -1.9], [0.25, 0.655, -1.89], [0.435, 0.655, -1.84]], size: 0.0055, depth: 0.004 }]
      },
      { center: true, poly: [[0, 0.225], [0.34, 0.225], [0.47, 0.3], [0.44, 0.4], [0, 0.4]], depth: 0.07, fill: 'honey', round: 0.045, slats: 3, slatStyle: 'black', slatSize: 0.0065 },
      { poly: [[0.555, 0.3], [0.66, 0.3], [0.66, 0.4], [0.555, 0.4]], depth: 0.04, fill: 'gloss', round: 0.046, lamps: [[0.606, 0.35, -1.76, 0.034, 'bowl']], lampDepth: 0.014, facing: [0.12, 0, -1] }
    ],
    badge: { at: [0, 0.655, -1.9], shapes: VICO.emblem }
  },
  rear: {
    lights: [
      {
        disc: { at: [0.605, 0.775, 1.68], r: 0.092 },
        dir: [-0.4, -0.08, -0.91],
        depth: 0.045,
        elements: [
          { type: 'tail', ring: 0.84, size: 0.0085, depth: 0.008 },
          { type: 'brake', disc: [0.605, 0.775, 1.68], size: 0.034, depth: 0.016, face: true },
          { type: 'amber', ring: 0.58, from: 20, to: 160, size: 0.0045, depth: 0.02 },
          { type: 'reverse', ring: 0.58, from: 200, to: 340, size: 0.0045, depth: 0.02 }
        ]
      }
    ],
    vents: [
      { center: true, poly: [[0, 0.285], [0.54, 0.285], [0.49, 0.41], [0.42, 0.435], [0, 0.435]], depth: 0.03, fill: { color: [0.035, 0.035, 0.038], rough: 0.55, metal: 0 }, round: 0.04, slats: 7, slatDir: 'v', slatStyle: 'black', slatSize: 0.005 },
      { poly: [[0.62, 0.42], [0.71, 0.43], [0.71, 0.465], [0.62, 0.455]], depth: 0.006, fill: { color: [0.3, 0.004, 0.006], rough: 0.3, metal: 0.2, pattern: 11 }, round: 0.012, minor: true }
    ],
    plate: [0.62, 1.8, 0],
    badge: { at: [0, 0.84, 1.82], shapes: VICO.emblem },
    wiper: [0, 0.34, 1.0],
    exhaust: [[0.33, 0.352, 1.79, 0.034]]
  },
  side: { handles: [[0.36, 0.835, 0.165, 0.024, 'paint']] },
  gaps: [
    { view: 'side', closed: true, line: [[-0.6, 1.0], [-0.72, 0.8], [-0.755, 0.55], [-0.7, 0.225], [0.4, 0.225], [0.6, 0.36], [0.7, 0.6], [0.66, 1.0]], round: 0.1 },
    { view: 'top', line: [[0, -1.74], [0.28, -1.73], [0.46, -1.68], [0.6, -1.5], [0.655, -1.2], [0.67, -0.6]] },
    { view: 'rear', on: 'all', closed: true, center: true, line: [[0, 0.48], [0.42, 0.48], [0.505, 0.56], [0.5, 0.92], [0.57, 1.05], [0.5, 1.4], [0, 1.4]], round: 0.05 },
    { view: 'side', closed: true, line: [[0.9, 0.745], [1.03, 0.745], [1.03, 0.875], [0.9, 0.875]], round: 0.064 }
  ],
  letters: [
    { lines: VICO.logo, size: 0.036, weight: 0.2, view: 'rear', at: [-0.31, 0.845, 1.8] },
    { lines: VICO.sixteen, size: 0.042, weight: 0.2, view: 'rear', at: [0.35, 0.845, 1.8] }
  ],
  mirror: { at: [0.715, 0.93, -0.45], style: 'gloss', w: 0.18, h: 0.125 },
  cladding: { height: 0.045, style: 'black' },
  splitter: { out: 0.012, thick: 0.03, y: 0.145, style: 'plastic' },
  antenna: [1.12],
  spoilers: [
    { kind: 'roof', out: 0.085, lap: 0.1, kick: -0.012, thick: 0.02, width: 0.96, style: 'gloss' },
    { kind: 'roof', out: 0.2, lap: 0.14, kick: 0.012, thick: 0.024, width: 1.02, drop: 0.05, style: 'gloss' },
    { kind: 'hatch', rise: 0.1, out: 0.11, chord: 0.17, span: 1.16, plate: 0.1, style: 'gloss', base: { out: 0.085, lap: 0.1, kick: -0.012, thick: 0.02, width: 0.96, style: 'gloss' } }
  ],
  brakes: { caliper: [0.05, 0.05, 0.055] },
  rims: [
    { style: 'dial', finish: 'silver', accent: 'polished' },
    { style: 'turbine', finish: 'white' },
    { style: 'split5', finish: 'black' }
  ],
  interior: { floor: 0.33, seatZ: 0.16, dashZ: -0.55, zRear: 1.36, rear: true, accent: [0.62, 0.6, 0.55], insert: [0.3, 0.29, 0.27], accentLight: [0.6, 0.45, 0.02] }
}
