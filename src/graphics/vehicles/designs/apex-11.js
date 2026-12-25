import { contour } from '../parts-sport.js'
import { MORO } from './brands-sport.js'

// MORO 6: classic gran turismo. Long bonnet, cabin set back, one falling line from the roof to the
// tail. Everything upright: oval grille with chrome bars, light blades in oval lamps, three upright
// slits as rear lamps, the bars of the outlet behind the front wheel.
const COGNAC = [0.27, 0.1, 0.035]
// upright rear lamp slit: x, bottom, top, lean, colour of the lowest part
const slit = (x, y0, y1, z, low, far) => ({
  far,
  poly: [[x - 0.019, y0], [x + 0.019, y0], [x + 0.025, y1], [x - 0.013, y1]],
  round: 0.017,
  depth: 0.04,
  anchor: [x, (y0 + y1) / 2, z],
  elements: [
    { type: 'tail', line: [[x - 0.007, y0 + 0.05, z], [x - 0.002, y1 - 0.016, z]], size: 0.0055 },
    { type: 'brake', line: [[x + 0.008, y0 + 0.05, z], [x + 0.013, y1 - 0.016, z]], size: 0.0065 },
    { type: low, line: [[x, y0 + 0.014, z], [x + 0.002, y0 + 0.036, z]], size: 0.0085 }
  ]
})
export default {
  name: 'MORO 6',
  class: 'sport',
  lean: true,
  length: 4.6,
  width: 1.9,
  height: 1.3,
  wheelbase: 2.7,
  wheels: { front: { r: 0.342, w: 0.245, x: 0.916 }, rear: { r: 0.35, w: 0.285, x: 0.93 } },
  stations: [-1.72, -1.56, -1.4, -1.2, -0.98, -0.7, -0.36, 0.02, 0.4, 0.7, 0.95, 1.18, 1.4, 1.62, 1.84],
  rows: [0, 0.13, 0.31, 0.7, 0.86, 1],
  crease: { row: 3, sharp: 2 },
  line: [[-1.95, 0.56], [-1.6, 0.665], [-1.2, 0.71], [-0.5, 0.695], [0.3, 0.675], [0.75, 0.705], [1.2, 0.775], [1.55, 0.78], [1.9, 0.74], [2.2, 0.69]],
  profile: [-0.1, -0.062, -0.004, 0.012, -0.034],
  center: [[-2.14, 0.575], [-1.95, 0.668], [-1.7, 0.742], [-1.35, 0.81], [-0.9, 0.868], [-0.42, 0.908], [0.5, 0.925], [1.4, 0.925], [1.85, 0.897], [2.12, 0.862], [2.36, 0.856]],
  crest: [[-1.83, 0.655], [-1.7, 0.742], [-1.5, 0.808], [-1.2, 0.838], [-0.75, 0.822], [-0.1, 0.8], [0.4, 0.812], [0.9, 0.872], [1.3, 0.918], [1.6, 0.91], [1.85, 0.866], [2.05, 0.822], [2.36, 0.78]],
  crestX: [[-1.83, 0.69], [-1.65, 0.738], [-1.35, 0.765], [-0.7, 0.768], [0.2, 0.765], [0.8, 0.778], [1.3, 0.79], [1.7, 0.762], [2.1, 0.69], [2.36, 0.62]],
  wide: [[-1.88, 0.82], [-1.68, 0.886], [-1.35, 0.926], [-0.9, 0.898], [-0.2, 0.866], [0.35, 0.868], [0.85, 0.916], [1.3, 0.952], [1.65, 0.926], [2.05, 0.8], [2.36, 0.7]],
  waist: [[-0.95, 0], [-0.4, 0.02], [0.1, 0.03], [0.6, 0.014], [0.95, 0]],
  sill: [[-2.24, 0.14], [-1.7, 0.14], [-0.9, 0.15], [0.9, 0.16], [1.7, 0.2], [2.1, 0.27], [2.36, 0.3]],
  valley: [[-2.1, 0], [-1.75, 0.014], [-1.3, 0.032], [-0.8, 0.024], [-0.42, 0.008], [0, 0]],
  shoulderCrease: 0.8,
  creases: [{ col: 1, sharp: [[-2.0, 1.6], [-0.7, 1.2], [-0.4, 0]] }, { end: 'tail', sharp: 1.0 }, { row: 2, sharp: [[-1.0, 0], [-0.75, 1.8], [0.75, 1.8], [1.0, 0]] }],
  nose: {
    center: [[0.14, -2.12], [0.21, -2.2], [0.33, -2.24], [0.45, -2.26], [0.54, -2.25], [0.578, -2.18]],
    corner: [[0.75, 0.14, -1.83], [0.808, 0.21, -1.87], [0.834, 0.34, -1.885], [0.834, 0.48, -1.88], [0.782, 0.59, -1.86], [0.69, 0.655, -1.83]],
    bow: 1.95,
    lip: 0.5
  },
  tail: {
    center: [[0.3, 2.19], [0.4, 2.25], [0.53, 2.28], [0.66, 2.295], [0.78, 2.32], [0.856, 2.365]],
    corner: [[0.7, 0.29, 1.98], [0.765, 0.4, 2.03], [0.8, 0.54, 2.05], [0.79, 0.68, 2.055], [0.75, 0.765, 2.055], [0.672, 0.823, 2.05]],
    bow: 2.1,
    lip: 1.8
  },
  cabin: {
    front: { base: [-0.44, 0.905], baseCorner: [0.695, -0.05], top: [0.33, 1.268], topCorner: [0.52, 0.5], bulge: 0.03 },
    rear: { base: [2.02, 0.876], baseCorner: [0.47, 1.62], top: [1.0, 1.246], topCorner: [0.475, 0.94], bulge: 0.045 },
    beltX: [[-0.05, 0.695], [0.3, 0.72], [0.8, 0.705], [1.25, 0.62], [1.62, 0.47]],
    railX: [[0.5, 0.52], [0.7, 0.53], [0.94, 0.475]],
    railY: [[0.5, 1.224], [0.7, 1.234], [0.94, 1.196]],
    roofY: [[0.33, 1.268], [0.6, 1.296], [0.8, 1.288], [1.0, 1.246]],
    bulge: 0.03
  },
  roof: 'body',
  windows: {
    alpha: 0.36,
    ws: { poly: [[-0.965, -0.2], [0.965, -0.2], [0.935, 0.93], [-0.935, 0.93]], round: 0.05 },
    side: { poly: [[1.028, -0.2], [1.95, -0.2], [1.9, 0.3], [1.66, 0.88], [1.085, 0.915]], round: 0.055 },
    pillar: [1.4, 0.014],
    seal: 0.011,
    sealStyle: { color: [0.66, 0.66, 0.67], rough: 0.24, metal: 0.55 }
  },
  front: {
    lights: [
      {
        disc: { at: [0.69, 0.632, -1.87], r: 0.087, ry: 0.108, n: 2.2 },
        dir: [-0.24, -0.36, 0.9],
        depth: 0.07,
        lamps: [[0, 0, 0.032]],
        drlSize: 0.0052,
        drlDepth: 0.016,
        drl: [
          [[0.635, 0.592, -1.952], [0.635, 0.66, -1.852]], [[0.663, 0.572, -1.952], [0.663, 0.694, -1.782]],
          [[0.717, 0.572, -1.91], [0.717, 0.694, -1.77]], [[0.745, 0.592, -1.872], [0.745, 0.664, -1.796]]
        ],
        arcs: [{ ring: 0.95, size: 0.006, depth: 0.001, style: 'chrome' }, { ring: 0.8, from: 235, to: 305, size: 0.0045, depth: 0.02, type: 'amber' }]
      }
    ],
    vents: [
      {
        center: true,
        poly: [[0, 0.2], [0.19, 0.205], [0.3, 0.245], [0.345, 0.33], [0.34, 0.415], [0.285, 0.48], [0.16, 0.518], [0, 0.525]],
        depth: 0.1,
        fill: 'mesh',
        round: 0.05,
        slatDir: 'v',
        slats: 6,
        slatStyle: 'chrome',
        slatSize: 0.0055,
        slatDepth: 0.034,
        slatSink: 0.014,
        frame: 0.011,
        frameStyle: 'chrome'
      },
      { poly: [[0.47, 0.235], [0.64, 0.25], [0.74, 0.29], [0.745, 0.335], [0.66, 0.35], [0.52, 0.33], [0.46, 0.285]], depth: 0.07, fill: 'mesh', round: 0.028, frame: 0.005, frameStyle: 'chrome' }
    ],
    badge: { at: [0, 0.605, -2.125], shapes: MORO.emblem, depth: 0.004 }
  },
  rear: {
    lights: [slit(0.515, 0.6, 0.782, 2.193, 'reverse'), slit(0.592, 0.605, 0.776, 2.157, 'amber', [[0.47, 0.8], [0.72, 0.8], [0.72, 0.59], [0.47, 0.59]]), slit(0.669, 0.61, 0.768, 2.115, 'amber')],
    vents: [{ center: true, poly: [[0, 0.255], [0.66, 0.255], [0.715, 0.3], [0.71, 0.36], [0.64, 0.392], [0, 0.392]], depth: 0.04, fill: 'black', round: 0.035, frame: 0.005, frameStyle: 'chrome' }],
    diffuser: { y: 0.3, width: 0.36, fins: 3, z: 2.1, finLow: 0.21 },
    exhaust: [[0.49, 0.322, 2.185, 0.04], [0.583, 0.322, 2.15, 0.04]],
    plate: [0.55, 2.28, 0]
  },
  side: {
    vents: [{ poly: [[-0.85, 0.42], [-0.72, 0.42], [-0.68, 0.605], [-0.81, 0.605]], depth: 0.05, fill: 'mesh', round: 0.022, slatDir: 'v', slats: 3, slatStyle: 'chrome', slatSize: 0.0055, slatDepth: 0.03, frame: 0.005, frameStyle: 'chrome' }],
    handles: [[0.52, 0.712, 0.16, 0.021, 'chrome']]
  },
  gaps: [
    { view: 'side', closed: true, line: [[-0.2, 1.0], [-0.29, 0.76], [-0.325, 0.52], [-0.3, 0.3], [-0.2, 0.215], [0.61, 0.215], [0.73, 0.3], [0.775, 0.46], [0.785, 0.62], [0.77, 0.8], [0.73, 1.0]], round: 0.06 },
    { view: 'top', line: [[0, -2.135], [0.17, -2.11], [0.33, -1.99], [0.42, -1.76], [0.47, -1.4], [0.53, -0.8], [0.64, -0.14]] },
    { view: 'side', line: [[-1.785, 0.1], [-1.75, 0.27], [-1.735, 0.4], [-1.76, 0.53]] },
    { view: 'side', line: [[1.745, 0.1], [1.755, 0.35], [1.775, 0.44], [1.83, 0.452], [2.2, 0.452]] },
    { view: 'rear', center: true, line: [[0, 0.452], [0.4, 0.452], [0.72, 0.452]] },
    { view: 'top', closed: true, center: true, line: [[0, 2.3], [0.42, 2.19], [0.54, 2.04], [0.57, 1.8], [0.54, 1.45], [0, 1.4]], round: 0.09 },
    { view: 'side', closed: true, line: [[1.3, 0.785], [1.4, 0.785], [1.4, 0.885], [1.3, 0.885]], round: 0.049 }
  ],
  letters: [
    { lines: MORO.logo, size: 0.036, weight: 0.17, view: 'rear', at: [0, 0.722, 2.303], style: 'chrome' },
    { lines: MORO.model, size: 0.042, weight: 0.17, view: 'rear', at: [0.42, 0.722, 2.24], style: 'chrome' }
  ],
  mirror: { at: [0.765, 0.868, 0.08], w: 0.17, h: 0.105 },
  cladding: { height: [[-2.3, -0.05], [-1.0, -0.05], [-0.9, 0.03], [0.9, 0.03], [1.0, -0.05], [2.4, -0.05]], style: 'chrome' },
  spoilers: [
    { kind: 'none' },
    { kind: 'blade', span: 1.04, chord: 0.13, y: 0.905, z: 2.24, angle: 0.16, curveY: 0.01, sweep: -0.09, style: 'chrome' },
    { kind: 'wing', span: 1.5, chord: 0.25, y: 1.13, z: 2.2 }
  ],
  *extra({ lod, both, trim, tube, surf, V, STYLE }) {
    // slim two-piece bumpers, laid around the corners
    if (lod > 2) return
    const bar = (y, end, keep, r) => {
      const line = contour(surf, y, end, keep, [20, 9, 5][lod]).map(q => V.mad(q.p, q.n, r * 0.7))
      both(trim, tube(line, t => r * (0.5 + 0.5 * Math.min(1, 14 * Math.min(t, 1 - t))), [10, 5, 3][lod]), STYLE.chrome)
    }
    bar(0.452, 1, (x, z) => x > 0.4 && z > 1.8, 0.017)
    yield
    bar(0.43, -1, (x, z) => x > 0.47 && z < -1.78, 0.013)
  },
  brakes: { caliper: [0.42, 0.012, 0.012] },
  rims: [
    { style: 'wire', finish: 'polished', accent: 'polished' },
    { style: 'petal', finish: 'silver' },
    { style: 'classic5', finish: 'gold', accent: 'polished' }
  ],
  interior: { floor: 0.19, seatZ: 0.58, dashZ: -0.02, dashY: 0.835, zRear: 1.3, rear: true, leather: COGNAC, insert: [0.13, 0.05, 0.02], accent: [0.5, 0.4, 0.3], dash: [0.05, 0.028, 0.018], accentLight: [0.6, 0.35, 0.12] }
}
