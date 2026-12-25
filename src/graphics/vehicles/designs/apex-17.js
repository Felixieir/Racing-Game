import { VANTA } from './brands-sport.js'

// VANTA 4S: electric four seater with a long roof that ends in a cut-off tail. Folded surfaces with
// hard edges: overhanging nose, two ridges on the bonnet, a door panel that turns inwards, a hollow
// tail. The emblem is a blade split in two, its gap is the upright line of light at both ends.
const EMBER = [0.62, 0.05, 0.08]
// two separate flaps at the end of the roof with the third brake light between them
const flaps = ({ trim, wing, transform, planar, box, M, STYLE, LAMP, seg, lod }, lift = 0) => {
  for (const s of [-1, 1]) {
    const flap = wing({ span: 0.49, chord: 0.21, y: 0, z: 0, angle: 0.08 + lift, curveY: 0, sweep: -0.012, thick: 0.02, seg: Math.max(2, seg >> 2) })
    trim.add(planar(transform(flap, M.mul(M.t(s * 0.292, 1.226 + lift * 0.18, 1.86), M.rz(-s * 0.055))), 0, 2), STYLE.gloss)
    if (lod < 2) for (const x of [0.17, 0.42]) trim.add(box(0.012, 0.05, 0.09, 0), STYLE.black, M.t(s * x, 1.2, 1.79))
  }
  if (lod < 2) trim.add(box(0.075, 0.012, 0.014, 0), LAMP.brake, M.t(0, 1.207, 1.81))
}
export default {
  name: 'VANTA 4S',
  class: 'electric',
  lean: true,
  length: 4.7,
  width: 1.96,
  height: 1.33,
  wheelbase: 2.85,
  wheels: { front: { r: 0.358, w: 0.255, x: 0.948 }, rear: { r: 0.364, w: 0.295, x: 0.962 } },
  stations: [-1.8, -1.63, -1.44, -1.22, -0.96, -0.6, -0.18, 0.24, 0.66, 1.0, 1.25, 1.48, 1.72, 1.95],
  rows: [0, 0.13, 0.34, 0.7, 0.85, 1],
  crease: { row: 3, sharp: 3.2 },
  line: [[-2.0, 0.545], [-1.8, 0.6], [-1.45, 0.665], [-1.0, 0.69], [0, 0.725], [1.0, 0.79], [1.6, 0.83], [2.3, 0.86]],
  // the lower door panel turns inwards towards the rear wheel
  profile: (z, j) => [-0.11, -0.072, z < -0.8 ? 0.006 : z > 0.8 ? -0.05 : 0.006 - 0.035 * (z + 0.8), 0.022, -0.046][j],
  // hollow along the middle of the bonnet between two ridges
  deck: (z, a) => (z > -0.6 ? 0 : Math.min(1, (-0.6 - z) * 2.5) * Math.min(1, (z + 2.35) * 2.5)) * (a < 0.1 ? -0.012 : a < 0.4 ? 0.014 : a < 0.7 ? -0.014 : 0),
  center: [[-2.2, 0.565], [-2.0, 0.63], [-1.7, 0.705], [-1.3, 0.79], [-0.88, 0.87], [0, 0.92], [1.0, 0.95], [1.8, 0.965], [2.2, 0.97], [2.4, 0.972]],
  crest: [[-1.93, 0.63], [-1.8, 0.705], [-1.55, 0.79], [-1.25, 0.826], [-0.8, 0.836], [0, 0.852], [0.7, 0.885], [1.2, 0.932], [1.55, 0.952], [1.9, 0.95], [2.12, 0.942], [2.4, 0.935]],
  crestX: [[-1.93, 0.765], [-1.75, 0.79], [-1.3, 0.8], [-0.5, 0.792], [0.4, 0.792], [1.0, 0.812], [1.5, 0.82], [1.9, 0.8], [2.12, 0.766], [2.4, 0.7]],
  wide: [[-1.98, 0.87], [-1.8, 0.926], [-1.45, 0.956], [-1.0, 0.936], [-0.2, 0.914], [0.5, 0.924], [1.0, 0.954], [1.45, 0.98], [1.85, 0.958], [2.14, 0.89], [2.4, 0.82]],
  waist: [[-1.0, 0], [-0.4, 0.016], [0.1, 0.022], [0.6, 0.012], [1.0, 0]],
  sill: [[-2.3, 0.145], [-1.8, 0.145], [-0.9, 0.15], [0.9, 0.165], [1.7, 0.21], [2.1, 0.29], [2.4, 0.32]],
  valley: [[-2.1, 0], [-1.7, 0.02], [-1.2, 0.03], [-0.8, 0.012], [-0.4, 0]],
  shoulderCrease: [[-2.3, 2], [-1.2, 2], [0, 2.4], [1.2, 3], [2.4, 3]],
  creases: [
    { end: 'tail', sharp: 3 }, { end: 'nose', sharp: 2 }, { face: 'nose', row: 4, sharp: 3 }, { face: 'tail', row: 4, sharp: 3 }, { face: 'tail', row: 1, sharp: 3 },
    { row: 2, sharp: [[-1.05, 0], [-0.8, 3], [0.8, 3], [1.05, 0]] },
    { col: 1, sharp: [[-2.3, 3], [-0.8, 2.6], [-0.5, 0]] }, { col: 3, sharp: [[-2.1, 0], [-1.7, 2], [-0.7, 2], [-0.4, 0]] }
  ],
  nose: {
    center: [[0.15, -2.1], [0.21, -2.16], [0.33, -2.2], [0.44, -2.245], [0.532, -2.305], [0.568, -2.21]],
    corner: [[0.8, 0.15, -1.88], [0.858, 0.21, -1.925], [0.882, 0.33, -1.945], [0.888, 0.47, -1.965], [0.862, 0.585, -1.985], [0.768, 0.632, -1.932]],
    bow: 2.7,
    lip: 2.4
  },
  tail: {
    center: [[0.33, 2.24], [0.45, 2.345], [0.58, 2.305], [0.75, 2.32], [0.9, 2.4], [0.972, 2.405]],
    corner: [[0.8, 0.31, 2.05], [0.87, 0.44, 2.125], [0.89, 0.6, 2.105], [0.888, 0.77, 2.11], [0.862, 0.885, 2.14], [0.768, 0.942, 2.12]],
    bow: 3,
    lip: 3.2
  },
  cabin: {
    front: { base: [-0.92, 0.862], baseCorner: [0.725, -0.42], top: [-0.02, 1.296], topCorner: [0.555, 0.2], bulge: 0.026 },
    rear: { base: [2.26, 0.96], baseCorner: [0.67, 2.02], top: [1.78, 1.21], topCorner: [0.535, 1.72], bulge: 0.026 },
    beltX: [[-0.42, 0.725], [0, 0.756], [0.6, 0.766], [1.2, 0.758], [1.7, 0.724], [2.02, 0.67]],
    railX: [[0.2, 0.555], [0.7, 0.576], [1.2, 0.568], [1.72, 0.535]],
    railY: [[0.2, 1.262], [0.7, 1.286], [1.2, 1.254], [1.72, 1.172]],
    roofY: [[-0.02, 1.296], [0.3, 1.325], [0.7, 1.327], [1.2, 1.297], [1.78, 1.21]],
    bulge: 0.02
  },
  roof: 'black',
  flake: 0.45,
  pearl: 0.7,
  metallic: 0.72,
  windows: {
    alpha: 0.5,
    ws: { poly: [[-0.97, -0.2], [0.97, -0.2], [0.945, 0.93], [-0.945, 0.93]], round: 0.03 },
    side: { poly: [[1.026, -0.2], [1.82, -0.2], [1.9, 0.4], [1.74, 0.86], [1.075, 0.925]], round: 0.014 },
    back: { poly: [[2.14, -0.2], [3.86, -0.2], [3.8, 0.88], [2.2, 0.88]], round: 0.02 },
    pillar: [[1.36, 0.013], [1.64, 0.013]],
    blackout: [[[0.9, -0.3], [1.13, -0.3], [1.14, 0.97], [0.9, 0.97]]]
  },
  front: {
    lights: [
      {
        // slit under the brow
        points: [[0.4, 0.497, -2.225], [0.4, 0.517, -2.236], [0.62, 0.53, -2.145], [0.85, 0.568, -1.971], [0.875, 0.55, -1.938], [0.84, 0.523, -1.989], [0.62, 0.502, -2.137]],
        dir: [-0.42, 0.08, 0.9],
        round: 0.004,
        depth: 0.035,
        bowl: 'black',
        sharp: true,
        drlSize: 0.0052,
        drlDepth: 0.006,
        drl: [[[0.425, 0.509, -2.226], [0.62, 0.521, -2.142], [0.845, 0.558, -1.976]]],
        lamps: [[0.66, 0.512, -2.115, 0.0085], [0.715, 0.518, -2.083, 0.0085], [0.77, 0.526, -2.045, 0.0085]]
      }
    ],
    vents: [
      // upright line of light, from the undercut over the edge of the nose to the bonnet
      { center: true, poly: [[0, 0.3], [0.0065, 0.3], [0.0065, 0.665], [0, 0.665]], far: [[0, 0.3], [0.014, 0.3], [0.014, 0.665], [0, 0.665]], depth: 0.012, fill: 'black', round: 0.002, elements: [{ type: 'drl', line: [[0, 0.315, -2.19], [0, 0.4, -2.224], [0, 0.47, -2.26], [0, 0.525, -2.29], [0, 0.545, -2.275], [0, 0.6, -2.105], [0, 0.65, -1.92]], size: 0.0052, depth: 0.004 }] },
      { center: true, poly: [[0, 0.13], [0.54, 0.13], [0.6, 0.19], [0.53, 0.262], [0.08, 0.282], [0, 0.252]], depth: 0.09, fill: 'mesh', round: 0.006, slats: 3, slatStyle: 'gloss', slatSize: 0.008, slatDepth: 0.05 },
      // fangs with the main beams
      { poly: [[0.68, 0.19], [0.84, 0.19], [0.888, 0.27], [0.884, 0.465], [0.842, 0.485], [0.8, 0.345], [0.66, 0.24]], depth: 0.07, fill: 'black', round: 0.008, lamps: [[0.848, 0.425, -1.978, 0.019, 'head'], [0.85, 0.365, -1.97, 0.019, 'head']], lampDepth: 0.03, facing: [0.12, 0, -1] }
    ],
    badge: { at: [0, 0.4, -2.224], shapes: VANTA.emblem, depth: 0.005 }
  },
  rear: {
    lights: [
      {
        poly: [[0.07, 0.853], [0.5, 0.866], [0.86, 0.872], [0.884, 0.85], [0.888, 0.66], [0.868, 0.61], [0.846, 0.65], [0.838, 0.795], [0.8, 0.822], [0.5, 0.828], [0.07, 0.836]],
        round: 0.004,
        depth: 0.035,
        anchor: [0.68, 0.84, 2.24],
        far: [[0.07, 0.882], [0.885, 0.884], [0.885, 0.62], [0.825, 0.62], [0.8, 0.784], [0.07, 0.792]],
        elements: [
          { type: 'tail', sharp: true, line: [[0.09, 0.8475, 2.366], [0.5, 0.857, 2.315], [0.8, 0.86, 2.17], [0.864, 0.846, 2.115], [0.873, 0.64, 2.1]], size: 0.0052 },
          { type: 'brake', sharp: true, line: [[0.26, 0.839, 2.35], [0.5, 0.841, 2.312], [0.8, 0.842, 2.165], [0.848, 0.825, 2.12]], size: 0.0065 },
          { type: 'amber', sharp: true, line: [[0.857, 0.79, 2.112], [0.86, 0.66, 2.112]], size: 0.0055 }
        ]
      },
      {
        center: true,
        poly: [[0, 0.815], [0.0065, 0.815], [0.0065, 0.575], [0, 0.575]],
        round: 0.002,
        depth: 0.014,
        anchor: [0, 0.7, 2.31],
        far: [[0, 0.815], [0.02, 0.815], [0.02, 0.575], [0, 0.575]],
        elements: [{ type: 'tail', line: [[0, 0.8, 2.345], [0, 0.7, 2.31], [0, 0.59, 2.31]], size: 0.0052, depth: 0.005 }]
      }
    ],
    vents: [
      { center: true, poly: [[0, 0.25], [0.8, 0.25], [0.8, 0.36], [0.72, 0.435], [0.36, 0.45], [0.3, 0.492], [0, 0.492]], depth: 0.03, fill: 'gloss', round: 0.008, elements: [{ type: 'reverse', sharp: true, line: [[0.42, 0.4, 2.27], [0.6, 0.392, 2.21]], size: 0.0055 }] },
      { poly: [[0.85, 0.36], [0.888, 0.4], [0.89, 0.55], [0.868, 0.53]], depth: 0.05, fill: 'black', round: 0.006, minor: true }
    ],
    diffuser: { y: 0.33, width: 0.74, fins: 6, z: 2.2, finLow: 0.21 },
    exhaust: null,
    plate: [0.405, 2.3, 0]
  },
  side: {
    vents: [{ poly: [[-1.03, 0.645], [-0.6, 0.678], [-0.7, 0.618], [-0.985, 0.5]], depth: 0.06, fill: 'black', round: 0.006, slats: 1, slatStyle: 'gloss', slatSize: 0.006 }],
    handles: [[0.32, 0.792, 0.17, 0.022], [0.98, 0.836, 0.16, 0.022]]
  },
  gaps: [
    { view: 'side', closed: true, line: [[-0.44, 1.02], [-0.54, 0.82], [-0.58, 0.6], [-0.55, 0.3], [-0.46, 0.225], [0.44, 0.225], [0.52, 0.31], [0.57, 0.6], [0.55, 0.84], [0.5, 1.02]], round: 0.025 },
    { view: 'side', smooth: false, line: [[0.5, 0.225], [0.86, 0.225], [0.95, 0.3], [1.0, 0.52], [1.12, 0.73], [1.2, 0.87], [1.2, 1.02]] },
    { view: 'top', smooth: false, line: [[0.3, -2.2], [0.46, -2.13], [0.62, -1.9], [0.665, -1.5], [0.69, -1.0], [0.725, -0.5]] },
    { view: 'side', smooth: false, line: [[-1.83, 0.1], [-1.81, 0.3], [-1.77, 0.45], [-1.83, 0.575]] },
    { view: 'side', smooth: false, line: [[1.84, 0.1], [1.86, 0.4], [1.93, 0.62], [2.05, 0.7]] },
    { view: 'side', closed: true, line: [[1.62, 0.855], [1.76, 0.86], [1.74, 0.925], [1.62, 0.92]], round: 0.008 }
  ],
  letters: [
    { lines: VANTA.logo, size: 0.034, weight: 0.17, view: 'rear', at: [-0.4, 0.7, 2.285], style: 'chrome' },
    { lines: VANTA.model, size: 0.034, weight: 0.17, view: 'rear', at: [0.4, 0.7, 2.285], style: { color: EMBER, rough: 0.3, metal: 0.3 } }
  ],
  mirror: { at: [0.8, 0.9, -0.26], w: 0.175, h: 0.082, style: 'gloss' },
  splitter: { out: 0.042, y: 0.118 },
  blade: { out: 0.036, thick: 0.018 },
  cladding: { height: [[-2.3, 0.03], [-1.0, 0.06], [-0.7, 0.085], [0.7, 0.085], [1.0, 0.07], [1.8, 0.06], [2.4, 0.03]], style: 'black' },
  spoilers: [
    { build: h => flaps(h) },
    {
      build: h => {
        flaps(h, 0.12)
        const { trim, wing, planar, box, M, STYLE, seg, lod } = h
        trim.add(planar(wing({ span: 1.46, chord: 0.17, y: 1.035, z: 2.33, angle: 0.18, curveY: 0, sweep: -0.13, thick: 0.02, seg }), 0, 2), STYLE.carbon)
        if (lod < 2) for (const x of [-0.42, 0.42]) trim.add(box(0.014, 0.08, 0.09, 0), STYLE.gloss, M.t(x, 0.995, 2.27))
      }
    },
    { kind: 'hatch', span: 1.5, chord: 0.25, rise: 0.13, out: 0.2, angle: 0.12, plate: 0.15 }
  ],
  brakes: { caliper: EMBER },
  rims: [
    { style: 'facet', finish: 'black', accent: 'graphite' },
    { style: 'claw', finish: 'dark', accent: 'polished' },
    { style: 'slot', finish: 'polished', accent: 'black' }
  ],
  interior: { floor: 0.2, seatZ: 0.16, dashZ: -0.48, zRear: 1.5, rear: true, leather: [0.05, 0.05, 0.055], insert: [0.03, 0.03, 0.034], accent: EMBER, accentLight: [0.9, 0.08, 0.12] }
}
