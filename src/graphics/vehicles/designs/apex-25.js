import { extrude, transform } from '../../core/geo.js'
import { curve } from '../../core/math.js'
import { inlay, per, pylonWing, snorkel, tunnels, upright } from '../parts-hyper.js'
import { AERA } from './brands-super.js'

const WHITE = { color: [0.78, 0.78, 0.76], rough: 0.34, metal: 0 }
const nose = (x, y) => -2.235 + 0.31 * (Math.abs(x) / 0.9) ** 2.1 + 0.1 * Math.max(0, (y - 0.42) / 0.14) ** 1.6
const stern = x => 2.36 - 0.15 * (Math.abs(x) / 0.87) ** 3
// channels between the hull and the pontoons: depth along the car
const front = curve([[-2.2, 0.02], [-1.8, 0.085], [-1.37, 0.11], [-1.08, 0.08], [-0.8, 0]])
const back = curve([[0.3, 0], [0.6, 0.035], [0.95, 0.075], [1.37, 0.085], [1.8, 0.07], [2.2, 0.03], [2.45, 0]])
const skirt = [[-0.93, 0.13], [0.93, 0.14], [0.9, 0.24], [0.55, 0.215], [-0.5, 0.2], [-0.86, 0.235]]
// tail fins on the haunches, they carry the wing
const FIN = [[1.32, 0.86], [2.36, 0.84], [2.5, 0.9], [2.52, 1.14], [2.3, 1.15], [2.05, 1.06], [1.7, 0.93]]

// AERA RX: the top of the house. A slender hull hangs between four pontoons, wind runs through
// the channels beside it; every lamp is a cross of two blades of light, the wing rests on two
// tail fins that grow out of the haunches.
export default {
  name: 'AERA RX',
  class: 'hyper',
  lean: true,
  loose: [2.2, 2.6, 2.0, 2.8],
  length: 4.66,
  width: 2.03,
  height: 1.09,
  wheelbase: 2.74,
  wheels: { front: { r: 0.345, w: 0.285, x: 0.99 }, rear: { r: 0.368, w: 0.355, x: 1.005 } },
  stations: [-1.86, -1.7, -1.54, -1.37, -1.17, -0.95, -0.66, -0.3, 0.06, 0.4, 0.7, 0.94, 1.16, 1.37, 1.62, 1.88, 2.14],
  rows: [0, 0.16, 0.4, 0.7, 0.86, 1],
  crease: { row: 3, sharp: 1.6 },
  line: [[-1.9, 0.5], [-1.7, 0.58], [-1.37, 0.63], [-0.9, 0.6], [-0.3, 0.53], [0.2, 0.56], [0.6, 0.66], [0.95, 0.74], [1.37, 0.78], [1.9, 0.77], [2.3, 0.75]],
  profile: [-0.09, -0.05, -0.045, 0.004, -0.035],
  center: [[-2.25, 0.41], [-2.0, 0.49], [-1.7, 0.565], [-1.37, 0.62], [-1.0, 0.665], [-0.5, 0.7], [0, 0.72], [0.8, 0.735], [1.4, 0.75], [1.9, 0.785], [2.3, 0.83], [2.5, 0.85]],
  crest: [[-1.92, 0.555], [-1.72, 0.7], [-1.54, 0.775], [-1.37, 0.8], [-1.1, 0.778], [-0.75, 0.7], [-0.3, 0.645], [0.1, 0.652], [0.5, 0.715], [0.85, 0.805], [1.15, 0.872], [1.4, 0.895], [1.8, 0.883], [2.3, 0.866], [2.5, 0.86]],
  crestX: [[-1.92, 0.7], [-1.68, 0.81], [-1.37, 0.86], [-0.95, 0.845], [-0.5, 0.79], [0, 0.775], [0.5, 0.82], [1.0, 0.875], [1.37, 0.895], [1.8, 0.87], [2.2, 0.8], [2.45, 0.735]],
  wide: [[-1.92, 0.87], [-1.72, 0.945], [-1.37, 1.005], [-0.95, 0.95], [-0.4, 0.875], [0.1, 0.872], [0.6, 0.945], [1.0, 1.0], [1.37, 1.024], [1.8, 0.995], [2.2, 0.915], [2.48, 0.835]],
  waist: [[-1.0, 0], [-0.6, 0.06], [-0.1, 0.1], [0.35, 0.085], [0.8, 0.02], [1.0, 0]],
  sill: [[-2.2, 0.105], [-1.8, 0.11], [-0.95, 0.12], [0.95, 0.13], [1.8, 0.23], [2.15, 0.33], [2.5, 0.4]],
  deck: (z, a) => front(z) * (0.35 * Math.exp(-(((a - 0.62) / 0.15) ** 2)) - Math.exp(-(((a - 0.3) / 0.14) ** 2))) - back(z) * Math.exp(-(((a - 0.55) / 0.16) ** 2)),
  shoulderCrease: 0.7,
  creases: [{ end: 'tail', sharp: 1.6 }],
  nose: {
    center: [[0.105, -2.08], [0.155, -2.17], [0.22, -2.22], [0.3, -2.235], [0.365, -2.23], [0.415, -2.15]],
    corner: [[0.79, 0.105, -1.84], [0.86, 0.175, -1.895], [0.9, 0.3, -1.92], [0.905, 0.43, -1.915], [0.855, 0.515, -1.895], [0.715, 0.56, -1.86]],
    bow: 2.05,
    lip: 1.4
  },
  tail: {
    center: [[0.42, 2.26], [0.5, 2.32], [0.6, 2.345], [0.7, 2.36], [0.79, 2.4], [0.855, 2.47]],
    corner: [[0.77, 0.4, 2.12], [0.84, 0.5, 2.17], [0.87, 0.62, 2.2], [0.865, 0.74, 2.215], [0.82, 0.82, 2.22], [0.735, 0.868, 2.23]],
    bow: 2.9,
    lip: 2.6
  },
  cabin: {
    front: { base: [-1.14, 0.66], baseCorner: [0.59, -0.66], top: [-0.2, 1.055], topCorner: [0.455, 0.0], bulge: 0.028 },
    rear: { base: [1.95, 0.785], baseCorner: [0.14, 1.62], top: [0.86, 0.985], topCorner: [0.24, 0.76], bulge: 0.022 },
    beltX: [[-0.66, 0.59], [-0.3, 0.64], [0.1, 0.65], [0.5, 0.59], [0.9, 0.45], [1.3, 0.28], [1.62, 0.14]],
    railX: [[0, 0.455], [0.28, 0.45], [0.52, 0.375], [0.76, 0.24]],
    railY: [[0, 1.015], [0.28, 1.03], [0.52, 1.0], [0.76, 0.94]],
    roofY: [[-0.2, 1.055], [0.04, 1.086], [0.28, 1.09], [0.55, 1.06], [0.86, 0.985]],
    bulge: 0.028
  },
  windows: {
    ws: { poly: [[-0.965, -0.2], [0.965, -0.2], [0.945, 0.93], [-0.945, 0.93]], round: 0.04 },
    side: { poly: [[1.03, -0.2], [1.38, -0.2], [1.58, 0.42], [1.47, 0.82], [1.055, 0.92]], round: 0.03 },
    back: { poly: [[2.35, 0.08], [3.65, 0.08], [3.55, 0.84], [2.45, 0.84]], round: 0.04 },
    blackout: [[[0.9, -0.3], [1.12, -0.3], [1.13, 0.97], [0.9, 0.97]]]
  },
  sculpt: ({ smooth, F, R }) => (x, y, z, nx, ny) => {
    let dy = 0
    // the inner slopes of the pontoons stay above the wheel arches
    for (const [a, r] of [[F, 0.405], [R, 0.432]]) {
      const top = 0.352 + Math.sqrt(Math.max(0, r * r - (z - a) ** 2))
      if (ny > 0.2 && x > 0.3 && x < 0.88 && y > 0.45 && y < top) dy += (top - y) * smooth(0.335, 0.43, x)
    }
    // keel on the bonnet
    if (ny > 0.5 && z < -1.0) dy += 0.018 * Math.exp(-((x / 0.05) ** 2)) * smooth(-2.15, -1.9, z)
    return dy ? [0, dy, 0] : null
  },
  front: {
    lights: [
      {
        points: [[0.555, 0.452, nose(0.555, 0.452)], [0.7, 0.432, nose(0.7, 0.432)], [0.88, 0.49, -1.86], [0.945, 0.63, -1.72], [0.86, 0.655, -1.74], [0.67, 0.585, nose(0.67, 0.56)]],
        dir: [-0.28, -0.3, 0.91],
        round: 0.012,
        depth: 0.052,
        lamps: [[0.675, 0.497, nose(0.675, 0.497), 0.023], [0.86, 0.58, -1.82, 0.023]],
        drlSize: 0.0052,
        drl: [[[0.585, 0.462, nose(0.585, 0.462)], [0.925, 0.628, -1.73]], [[0.7, 0.592, -1.95], [0.86, 0.492, -1.9]]],
        amber: [[[0.875, 0.51, -1.85], [0.925, 0.6, -1.76]]]
      }
    ],
    vents: [
      { center: true, poly: [[0, 0.31], [0.2, 0.305], [0.36, 0.25], [0.3, 0.17], [0, 0.17]], depth: 0.1, fill: 'honey', round: 0.025 },
      { poly: [[0.45, 0.17], [0.76, 0.19], [0.865, 0.27], [0.87, 0.385], [0.72, 0.36], [0.52, 0.31]], depth: 0.14, fill: 'gap', round: 0.028, slats: 2, slatStyle: 'gloss', slatSize: 0.008, slatDepth: 0.05 }
    ],
    badge: { at: [0, 0.372, -2.22], shapes: [[[0, 0.026], [-0.026, -0.018], [0.026, -0.018]]], size: 1.1 }
  },
  rear: {
    lights: [],
    vents: [
      {
        center: true,
        poly: [[0, 0.805], [0.77, 0.805], [0.845, 0.74], [0.83, 0.56], [0.7, 0.475], [0, 0.475]],
        depth: 0.07,
        fill: 'honey',
        round: 0.025,
        where: (x, y, z, nx, ny) => z > 2.02 && ny < 0.7,
        elements: [
          { type: 'tail', line: [[0.36, 0.775, stern(0.36)], [0.815, 0.565, stern(0.815)]], size: 0.0085, depth: 0.012 },
          { type: 'tail', line: [[0.36, 0.52, stern(0.36)], [0.815, 0.765, stern(0.815)]], size: 0.0085, depth: 0.012 },
          { type: 'brake', line: [[0.62, 0.7, stern(0.62)], [0.8, 0.617, stern(0.8)]], size: 0.012, depth: 0.03 },
          { type: 'brake', line: [[0.62, 0.62, stern(0.62)], [0.8, 0.714, stern(0.8)]], size: 0.012, depth: 0.03 },
          { type: 'rear', far: true, line: [[0.36, 0.775, stern(0.36)], [0.815, 0.565, stern(0.815)]], size: 0.018, depth: 0 },
          { type: 'rear', far: true, line: [[0.36, 0.52, stern(0.36)], [0.815, 0.765, stern(0.815)]], size: 0.018, depth: 0 },
          { type: 'amber', line: [[0.735, 0.782, stern(0.735)], [0.8, 0.782, stern(0.8)]], size: 0.007, depth: 0.012 },
          { type: 'reverse', line: [[0.66, 0.51, stern(0.66)], [0.74, 0.55, stern(0.74)]], size: 0.007, depth: 0.012 }
        ]
      }
    ],
    exhaust: [[0.075, 0.69, 2.33, 0.052]],
    plate: [0.565, 2.34, 0]
  },
  side: {
    vents: [
      { poly: [[-0.955, 0.27], [-0.945, 0.5], [-0.86, 0.6], [-0.62, 0.6], [-0.72, 0.5], [-0.8, 0.4], [-0.83, 0.27]], depth: 0.07, fill: 'gap', round: 0.02, slats: 2, slatStyle: 'gloss', slatSize: 0.006 },
      { poly: [[0.36, 0.4], [0.5, 0.3], [0.82, 0.36], [0.935, 0.5], [0.95, 0.69], [0.8, 0.7], [0.58, 0.585]], depth: 0.13, fill: 'gap', round: 0.035, slats: 2, slatStyle: 'gloss', slatSize: 0.008 }
    ],
    handles: [[0.16, 0.6, 0.14, 0.018]]
  },
  top: {
    // breathers over the front wheels
    vents: [{ poly: [[0.8, -1.5], [0.915, -1.48], [0.92, -1.24], [0.8, -1.22]], depth: 0.03, fill: 'gap', round: 0.012, slats: 4, slatStyle: 'gloss', slatSize: 0.007 }]
  },
  gaps: [
    { view: 'side', closed: true, line: [[-0.72, 0.98], [-0.84, 0.72], [-0.6, 0.52], [-0.62, 0.3], [-0.55, 0.21], [0.2, 0.21], [0.3, 0.32], [0.36, 0.5], [0.4, 0.68], [0.36, 0.98]], round: 0.05 },
    { view: 'top', smooth: false, line: [[0, -1.98], [0.22, -1.95], [0.34, -1.78], [0.36, -1.35], [0.46, -0.92]] },
    { view: 'top', closed: true, center: true, line: [[0, 2.3], [0.5, 2.26], [0.66, 2.12], [0.7, 1.6], [0.66, 1.05], [0.5, 0.9], [0, 0.9]], round: 0.05 }
  ],
  decals: [
    { view: 'side', poly: [[-0.95, 0.05], [0.95, 0.05], [0.95, 0.3], [0.42, 0.3], [-0.1, 0.42], [-0.34, 0.42], [0.05, 0.27], [-0.95, 0.25]], round: 0.004, style: 'carbon', grain: 0.12 },
    { view: 'side', poly: [[-0.03, 0.42], [0.44, 0.31], [0.5, 0.31], [0.03, 0.42]], round: 0.001, style: WHITE, grain: 0.09, lods: 1 },
    { view: 'top', center: true, poly: [[0, -2.3], [0.1, -2.3], [0.17, -1.6], [0.3, -0.9], [0.3, -0.6], [0, -0.6]], round: 0.004, style: 'carbon' }
  ],
  letters: [
    { lines: AERA.logo, size: 0.036, weight: 0.15, view: 'rear', at: [0, 0.832, 2.44], style: 'satin' },
    { lines: AERA.rx, size: 0.085, weight: 0.16, slant: 0.14, view: 'side', at: [0.9, 0.33, -0.3], style: WHITE }
  ],
  mirror: { at: [0.755, 0.735, -0.46], w: 0.165, h: 0.08, style: 'carbon' },
  splitter: { out: 0.07, y: 0.085, thick: 0.014 },
  blade: { out: 0.05, y: 0.11 },
  cladding: { height: [[-2.3, 0.03], [-0.95, 0.035], [0.95, 0.05], [1.8, 0.07], [2.38, 0.06]], style: 'carbon' },
  extra(h) {
    const { both, paint, trim, lod, planar, STYLE } = h
    // lines of light continue the cross over the pontoon and towards the nose
    inlay(h, { line: [[0.935, 0.66, -1.72], [0.93, 0.745, -1.56], [0.925, 0.785, -1.37]], width: 0.014, core: 0.0055 })
    inlay(h, { line: [[0.55, 0.44, nose(0.55, 0.44)], [0.36, 0.375, nose(0.36, 0.375)], [0.14, 0.352, nose(0.14, 0.352)]], width: 0.014, core: 0.0055 })
    snorkel(h, { z: [0.0, 1.3], width: [0.26, 0.17], height: 0.075, y: curve([[-0.2, 1.05], [0.04, 1.082], [0.28, 1.085], [0.55, 1.055], [0.86, 0.98], [1.3, 0.905]]), end: [0.01, 0.98], style: STYLE.carbon })
    if (lod < 3) {
      both(trim, planar(transform(extrude(skirt, 0.014, 0), upright(0.985)), 2, 1), STYLE.carbon)
      both(paint, transform(extrude(FIN, 0.02, lod ? 0 : 0.004), upright(0.795)), STYLE.paint)
    }
    tunnels(h, { z: [1.84, 2.4], x: [0.12, 0.72], y: [0.12, 0.4], top: 0.47, low: 0.17, bow: 0.1, fins: per(lod, 3, 2, 1) })
  },
  spoilers: [
    { kind: 'wing', build: h => pylonWing(h, { span: 1.6, chord: a => 0.27 - 0.03 * a * a, y: 1.12, z: 2.36, angle: 0.13, lift: a => -0.02 * (1 - a * a), style: h.STYLE.carbon, flap: { chord: 0.09, y: 1.165, z: 2.525, angle: 0.42 } }) },
    { kind: 'active', build: h => pylonWing(h, { span: 1.6, chord: a => 0.2 - 0.03 * a * a, y: 1.0, z: 2.38, angle: 0.06, style: null }) },
    { kind: 'race', build: h => pylonWing(h, { span: 1.92, chord: 0.3, y: 1.24, z: 2.34, angle: 0.13, style: h.STYLE.carbon, flap: { chord: 0.11, y: 1.3, z: 2.525, angle: 0.45 }, pylons: [{ x: 0.4, line: [[2.1, 0.82], [2.12, 1.05], [2.24, 1.285], [2.34, 1.24]] }], plate: { shape: [[2.12, 1.13], [2.56, 1.13], [2.62, 1.38], [2.2, 1.32]] } }) }
  ],
  brakes: { ceramic: true, caliper: [0.72, 0.5, 0.03] },
  rims: [
    { style: 'facet', finish: 'black', accent: 'polished' },
    { style: 'twin10', finish: 'gold' },
    { style: 'forged', finish: 'graphite', accent: 'silver' }
  ],
  interior: { seatX: -0.31, seatZ: 0.04, dashZ: -0.64, zRear: 0.6, shelf: 0.7, floor: 0.1, accent: [0.6, 0.02, 0.02], insert: [0.07, 0.07, 0.08], accentLight: [0.7, 0.05, 0.04] }
}
