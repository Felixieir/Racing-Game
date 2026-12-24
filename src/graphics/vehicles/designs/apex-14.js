import { HALO } from './brands-sport.js'

// HALO K: small electric city racer. A black glass bubble on round wheel arches, wheels at the very
// corners. The brand mark is the ring: around the eyes, around the tail lamps, on the wheels and as
// an ivory hoop that runs around the whole car behind the doors.
const IVORY = { color: [0.72, 0.69, 0.61], rough: 0.32, metal: 0.02 }
const PINK = [0.78, 0.09, 0.24]
const eye = [0.565, 0.545, -1.685]
export default {
  name: 'HALO K',
  class: 'electric',
  lean: true,
  loose: 1.04,
  length: 3.6,
  width: 1.74,
  height: 1.38,
  wheelbase: 2.42,
  wheels: { front: { r: 0.312, w: 0.205, x: 0.846 }, rear: { r: 0.316, w: 0.225, x: 0.856 } },
  stations: [-1.45, -1.32, -1.16, -0.94, -0.66, -0.3, 0.05, 0.4, 0.7, 0.94, 1.14, 1.32, 1.47],
  rows: [0, 0.14, 0.4, 0.7, 0.87, 1],
  crease: { row: 3, sharp: 0.7 },
  profile: [-0.075, -0.04, -0.014, 0.004, -0.02],
  center: [[-1.66, 0.62], [-1.5, 0.7], [-1.25, 0.785], [-0.98, 0.838], [-0.4, 0.875], [0.4, 0.905], [1.0, 0.938], [1.45, 0.955], [1.82, 0.955]],
  crest: [[-1.56, 0.665], [-1.44, 0.738], [-1.2, 0.79], [-0.9, 0.79], [-0.4, 0.792], [0.1, 0.815], [0.6, 0.868], [0.95, 0.92], [1.25, 0.94], [1.45, 0.925], [1.58, 0.905], [1.8, 0.88]],
  crestX: [[-1.56, 0.635], [-1.4, 0.68], [-1.1, 0.705], [-0.4, 0.71], [0.4, 0.715], [0.9, 0.732], [1.25, 0.725], [1.58, 0.628], [1.8, 0.56]],
  wide: [[-1.62, 0.775], [-1.45, 0.832], [-1.2, 0.852], [-0.8, 0.826], [-0.2, 0.802], [0.35, 0.81], [0.85, 0.852], [1.2, 0.87], [1.45, 0.842], [1.62, 0.775]],
  waist: [[-0.85, 0], [-0.35, 0.02], [0.05, 0.026], [0.45, 0.014], [0.85, 0]],
  sill: [[-1.78, 0.145], [-1.4, 0.145], [-0.8, 0.15], [0.8, 0.16], [1.35, 0.2], [1.6, 0.25], [1.8, 0.27]],
  valley: [[-1.6, 0], [-1.3, 0.012], [-1.0, 0.016], [-0.6, 0]],
  shoulderCrease: 0,
  nose: {
    center: [[0.155, -1.68], [0.235, -1.745], [0.35, -1.77], [0.475, -1.775], [0.58, -1.75], [0.632, -1.665]],
    corner: [[0.69, 0.15, -1.55], [0.75, 0.23, -1.595], [0.782, 0.35, -1.612], [0.785, 0.49, -1.61], [0.735, 0.605, -1.592], [0.635, 0.668, -1.56]],
    bow: 2.3,
    lip: 0
  },
  tail: {
    center: [[0.27, 1.71], [0.37, 1.775], [0.52, 1.8], [0.69, 1.81], [0.85, 1.805], [0.95, 1.76]],
    corner: [[0.69, 0.26, 1.57], [0.75, 0.37, 1.615], [0.782, 0.53, 1.632], [0.775, 0.71, 1.628], [0.725, 0.84, 1.612], [0.628, 0.906, 1.58]],
    bow: 2.35,
    lip: 0.3
  },
  cabin: {
    front: { base: [-1.02, 0.826], baseCorner: [0.655, -0.6], top: [-0.24, 1.318], topCorner: [0.53, 0.02], bulge: 0.036 },
    rear: { base: [1.62, 0.948], baseCorner: [0.54, 1.28], top: [1.0, 1.296], topCorner: [0.5, 0.98], bulge: 0.036 },
    beltX: [[-0.6, 0.655], [-0.2, 0.698], [0.4, 0.708], [0.9, 0.676], [1.28, 0.54]],
    railX: [[0.02, 0.53], [0.5, 0.558], [0.98, 0.5]],
    railY: [[0.02, 1.28], [0.5, 1.306], [0.98, 1.252]],
    roofY: [[-0.24, 1.318], [0.15, 1.37], [0.55, 1.376], [1.0, 1.296]],
    bulge: 0.036
  },
  roof: 'glass',
  windows: {
    alpha: 0.36,
    pillars: 'black',
    ws: { poly: [[-0.97, -0.2], [0.97, -0.2], [0.945, 0.93], [-0.945, 0.93]], round: 0.05 },
    side: { poly: [[1.026, -0.2], [1.54, -0.2], [1.53, 0.5], [1.475, 0.915], [1.075, 0.925]], round: 0.05 }
  },
  front: {
    lights: [
      { disc: { at: eye, r: 0.118, hole: 0.8 }, dir: [-0.22, -0.14, 0.96], depth: 0.034, anchor: false, arcs: [{ ring: 0.9, size: 0.0078, depth: 0.005 }] },
      { disc: { at: eye, r: 0.046 }, dir: [-0.22, -0.14, 0.96], depth: 0.05, lamps: [[0, 0, 0.03]] }
    ],
    vents: [
      { center: true, poly: [[0, 0.235], [0.34, 0.235], [0.42, 0.26], [0.4, 0.3], [0.32, 0.318], [0, 0.318]], depth: 0.06, fill: 'mesh', round: 0.03, slats: 1, slatStyle: IVORY, slatSize: 0.007, slatDepth: 0.03, lods: 2 },
      { poly: [[0.6, 0.23], [0.68, 0.235], [0.72, 0.28], [0.7, 0.335], [0.63, 0.32], [0.585, 0.275]], depth: 0.05, fill: 'black', round: 0.028, minor: true }
    ],
    badge: { at: [0, 0.585, -1.742], shapes: HALO.emblem, depth: 0.004 }
  },
  rear: {
    lights: [
      {
        disc: { at: [0.555, 0.705, 1.735], r: 0.112, hole: 0.56 },
        dir: [-0.26, 0, -0.96],
        depth: 0.035,
        elements: [
          { type: 'tail', ring: 0.9, size: 0.0068, depth: 0.006 },
          { type: 'brake', ring: 0.7, from: -25, to: 205, size: 0.0085, depth: 0.012 },
          { type: 'amber', ring: 0.7, from: 212, to: 268, size: 0.0065, depth: 0.012 },
          { type: 'reverse', ring: 0.7, from: 275, to: 328, size: 0.0065, depth: 0.012 }
        ]
      }
    ],
    vents: [{ center: true, poly: [[0, 0.2], [0.6, 0.2], [0.64, 0.3], [0.63, 0.375], [0.54, 0.42], [0, 0.42]], depth: 0.04, fill: 'black', round: 0.035, slats: 2, slatStyle: 'gloss', slatSize: 0.007 }],
    diffuser: { y: 0.29, width: 0.5, fins: 3, z: 1.68, finLow: 0.21 },
    exhaust: null,
    plate: [0.505, 1.8, 0]
  },
  side: { handles: [[0.24, 0.712, 0.14, 0.021]] },
  // hoop: one slanted plane cut out of body and greenhouse
  decals: [
    { view: 'side', poly: [[0.655, 0], [0.855, 0], [0.66, 1.42], [0.46, 1.42]], round: 0.002, style: IVORY, on: 'all', grain: [0.07, 0.4, 0.2, 0.2] },
    { view: 'top', center: true, poly: [[0, 0.467], [0.75, 0.467], [0.75, 0.667], [0, 0.667]], round: 0.002, where: (x, y) => y > 1.2, style: IVORY, on: 'cabin', grain: [0.07, 0.4, 0.2, 0.2] }
  ],
  gaps: [
    { view: 'side', closed: true, line: [[-0.5, 1.0], [-0.57, 0.76], [-0.6, 0.5], [-0.58, 0.31], [-0.48, 0.225], [0.4, 0.225], [0.52, 0.31], [0.55, 0.5], [0.53, 0.76], [0.5, 1.0]], round: 0.07 },
    { view: 'top', line: [[0, -1.655], [0.2, -1.645], [0.36, -1.58], [0.45, -1.42], [0.49, -1.2], [0.54, -0.96], [0.62, -0.68]] },
    { view: 'side', line: [[-1.39, 0.612], [-1.5, 0.61], [-1.61, 0.6]] },
    { view: 'side', line: [[1.4, 0.615], [1.55, 0.62], [1.665, 0.64]] },
    { view: 'top', closed: true, center: true, line: [[0, 1.77], [0.38, 1.71], [0.5, 1.6], [0.5, 1.42], [0.42, 1.2], [0, 1.2]], round: 0.07 },
    { view: 'side', closed: true, line: [[-0.79, 0.62], [-0.68, 0.62], [-0.68, 0.73], [-0.79, 0.73]], round: 0.054 }
  ],
  letters: [
    { lines: HALO.logo, size: 0.036, weight: 0.18, view: 'rear', at: [0, 0.71, 1.815], style: IVORY },
    { lines: HALO.k, size: 0.04, weight: 0.2, view: 'side', at: [0.81, 0.33, 0.68], slant: 0.12, style: { color: PINK, rough: 0.3, metal: 0.1 } }
  ],
  mirror: { at: [0.715, 0.862, -0.44], w: 0.165, h: 0.1, style: IVORY },
  splitter: { out: 0.022, y: 0.122, style: 'black' },
  blade: { out: 0.02, style: 'black' },
  cladding: { height: [[-1.78, 0.03], [-0.9, 0.05], [0.9, 0.055], [1.5, 0.06], [1.8, 0.03]], style: 'black' },
  spoilers: [
    { kind: 'none' },
    { kind: 'roof', out: 0.15, kick: 0.02, lap: 0.1, width: 0.96, style: 'gloss' },
    { kind: 'wing', span: 1.36, chord: 0.22, y: 1.2, z: 1.66 }
  ],
  brakes: { caliper: PINK },
  rims: [
    { style: 'halo', finish: 'dark', accent: 'white' },
    { style: 'petal', finish: 'white' },
    { style: 'orbit', finish: 'polished', accent: 'dark' }
  ],
  interior: { floor: 0.2, seatZ: 0.06, dashZ: -0.58, zRear: 0.85, leather: [0.5, 0.47, 0.41], insert: [0.05, 0.05, 0.055], accent: PINK, accentLight: [0.8, 0.15, 0.35] }
}
