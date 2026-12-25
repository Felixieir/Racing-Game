import { TENEBRA } from './brands-hyper.js'
import { facets, inlay, louvres, plane, pylonWing, snorkel, straight, tunnels, upright } from '../parts-hyper.js'
import { transform } from '../../core/geo.js'
import { lerp, smooth } from '../../core/math.js'

// TENEBRA: the moment before the eclipse. Every surface is a plane, every edge a knife: a nose that
// almost touches the road, ridges that run from the light slit to the roof intake, a dorsal fin.
// The front carries one slit of light, broken in the middle; the tail a thin burning frame around
// nothing, with the exhaust high in its centre.
const VIOLET = [0.24, 0.1, 0.5]
// all lines are straight between their knots: centre, ridge and shoulder of the deck, flank crease
const mid = straight([[-2.3, 0.345], [-1.9, 0.418], [-1.35, 0.562], [-0.98, 0.655], [0, 0.67], [0.8, 0.7], [1.6, 0.8], [2.35, 0.905]])
const ridge = straight([[-2.3, 0.35], [-1.9, 0.455], [-1.73, 0.55], [-1.6, 0.652], [-1.47, 0.718], [-1.35, 0.745], [-1.12, 0.745], [-0.84, 0.728], [-0.5, 0.695], [0, 0.69], [0.6, 0.735], [1.35, 0.815], [2.35, 0.903]])
const shoulder = straight([[-1.92, 0.474], [-1.73, 0.578], [-1.6, 0.675], [-1.47, 0.742], [-1.35, 0.772], [-1.12, 0.758], [-0.84, 0.722], [-0.5, 0.69], [0, 0.69], [0.6, 0.752], [1.35, 0.843], [2.35, 0.9]])
const crease = straight([[-1.92, 0.425], [-1.73, 0.535], [-1.6, 0.64], [-1.47, 0.718], [-1.35, 0.75], [-1.2, 0.715], [-1.06, 0.62], [-0.84, 0.49], [-0.6, 0.47], [1.35, 0.785], [2.35, 0.8]])
const top = straight([[-1.92, 0.7], [-1.6, 0.8], [-1.35, 0.815], [-0.4, 0.785], [0.3, 0.795], [0.9, 0.85], [1.35, 0.88], [1.9, 0.845], [2.35, 0.79]])
const widest = straight([[-1.92, 0.87], [-1.6, 0.96], [-1.35, 0.998], [-1.1, 0.985], [-0.8, 0.95], [0.2, 0.955], [0.8, 1.0], [1.35, 1.025], [1.9, 0.985], [2.35, 0.9]])
const tuck = straight([[-1.92, 0.03], [-1.35, 0.01], [-0.9, 0.06], [0, 0.085], [0.8, 0.055], [1.35, 0.01], [1.9, 0.03], [2.35, 0.05]])
// planes of the canopy: three panes in front, two on each side, chamfer, roof, long fall to the tail
const PANES = [
  plane([0, 0.66, -0.98], [0, 1.065, -0.06], [0.24, 0.66, -0.98]),
  plane([0.24, 0.66, -0.98], [0.22, 1.065, -0.06], [0.6, 0.7, -0.5]),
  plane([0.6, 0.7, -0.5], [0.69, 0.69, 0.15], [0.415, 1.035, 0.2]),
  plane([0.69, 0.69, 0.15], [0.415, 1.035, 0.2], [0.42, 0.84, 1.75]),
  plane([0.28, 1.08, 0.3], [0.415, 1.035, 0.2], [0.28, 1.045, 0.7]),
  plane([0, 1.065, -0.06], [0.2, 1.065, -0.06], [0, 1.08, 0.3]),
  plane([0, 1.08, 0.3], [0.2, 1.08, 0.3], [0, 1.045, 0.7]),
  plane([0, 1.045, 0.7], [0.2, 1.045, 0.7], [0, 0.87, 1.98])
]
// line of the roof and the rear window in the middle of the car
const spine = straight([[-0.06, 1.065], [0.3, 1.08], [0.7, 1.045], [1.98, 0.87]])
const VOID = [[0, 0.782], [0.62, 0.782], [0.79, 0.725], [0.83, 0.6], [0.71, 0.43], [0.6, 0.385], [0, 0.385]]
export default {
  name: 'TENEBRA',
  class: 'hyper',
  lean: true,
  loose: [1.3, 1.2, 1.2, 1.6],
  length: 4.65,
  width: 2.05,
  height: 1.08,
  wheelbase: 2.7,
  wheels: { front: { r: 0.34, w: 0.27, x: 0.985 }, rear: { r: 0.365, w: 0.35, x: 1.01 } },
  arch: { gap: 0.034, spread: 0.1 },
  stations: [-1.86, -1.73, -1.6, -1.47, -1.35, -1.2, -1.06, -0.84, -0.6, -0.2, 0.2, 0.6, 0.9, 1.12, 1.35, 1.6, 1.85, 2.08],
  rows: [0, 0.14, 0.42, 0.74, 0.87, 1],
  crease: { row: 3, sharp: 3 },
  line: crease,
  profile: (z, j) => [-tuck(z) - 0.035, -tuck(z), -tuck(z) * 0.53, 0, (top(z) - widest(z)) / 2][j],
  center: mid,
  crest: shoulder,
  crestX: top,
  wide: widest,
  deck: (z, a) => (a < 0.58 ? lerp(mid(z), ridge(z), a / 0.58) : lerp(ridge(z), shoulder(z), (a - 0.58) / 0.42)) - lerp(mid(z), shoulder(z), smooth(0.12, 0.92, a)),
  sill: straight([[-2.3, 0.108], [-0.95, 0.12], [0.95, 0.13], [1.7, 0.2], [2.0, 0.31], [2.35, 0.34]]),
  shoulderCrease: 3,
  creases: [{ row: 1, sharp: 2 }, { col: 0, sharp: 3 }, { col: 2, sharp: 3 }, { end: 'nose', sharp: 3 }, { end: 'tail', sharp: 3 }, { face: 'nose', row: 3, sharp: 3 }, { face: 'tail', row: 3, sharp: 3 }],
  nose: {
    center: [[0.108, -2.16], [0.155, -2.24], [0.225, -2.265], [0.3, -2.29], [0.322, -2.297], [0.345, -2.3]],
    corner: [[0.8, 0.108, -1.8], [0.85, 0.17, -1.85], [0.87, 0.29, -1.875], [0.88, 0.425, -1.895], [0.8, 0.45, -1.9], [0.7, 0.475, -1.9]],
    bow: 1.3,
    rise: 1.3,
    lip: 3
  },
  tail: {
    center: [[0.34, 2.19], [0.42, 2.225], [0.58, 2.26], [0.8, 2.3], [0.85, 2.325], [0.905, 2.35]],
    corner: [[0.79, 0.32, 2.0], [0.865, 0.42, 2.03], [0.9, 0.58, 2.06], [0.905, 0.79, 2.1], [0.85, 0.845, 2.115], [0.795, 0.9, 2.13]],
    bow: 1.4,
    rise: 1.5,
    lip: 3
  },
  cabin: {
    front: { base: [-0.98, 0.655], baseCorner: [0.6, -0.5], top: [-0.06, 1.065], topCorner: [0.4, 0.06], bulge: 0.02 },
    rear: { base: [1.98, 0.86], baseCorner: [0.42, 1.75], top: [0.72, 1.045], topCorner: [0.34, 0.66], bulge: 0 },
    beltX: [[-0.5, 0.6], [-0.1, 0.685], [0.3, 0.69], [0.8, 0.6], [1.3, 0.49], [1.75, 0.42]],
    railX: [[0.06, 0.415], [0.35, 0.415], [0.66, 0.34]],
    railY: [[0.06, 1.03], [0.35, 1.04], [0.66, 1.01]],
    roofY: [[-0.06, 1.065], [0.15, 1.078], [0.4, 1.08], [0.72, 1.045]],
    bulge: 0.01,
    sculpt: () => facets(PANES, straight([[-0.98, 0.5], [0, 0.6], [1, 0.65], [1.98, 0.75]]))
  },
  sculpt: ({ F }) => (x, y, z, nx, ny) => {
    // the ridges stay above the wheel arches
    if (z > -0.95 || ny < 0.2 || x < 0.36 || x > 0.8 || y < 0.44) return null
    const over = 0.341 + Math.sqrt(Math.max(0, 0.378 ** 2 - (z - F) ** 2))
    return y < over ? [0, (over - y) * smooth(0.36, 0.42, x), 0] : null
  },
  roof: 'black',
  windows: {
    ws: { poly: [[-0.965, -0.2], [0.965, -0.2], [0.95, 0.93], [-0.95, 0.93]], round: 0.02 },
    side: { poly: [[1.03, -0.2], [1.52, -0.2], [1.72, 0.55], [1.6, 0.9], [1.05, 0.92]], round: 0.015 },
    back: { poly: [[2.18, -0.05], [3.82, -0.05], [3.78, 0.92], [2.22, 0.92]], round: 0.015 },
    blackout: [[[0.9, -0.3], [1.12, -0.3], [1.13, 0.97], [0.9, 0.97]]]
  },
  front: {
    lights: [
      {
        points: [[0.075, 0.307, -2.29], [0.55, 0.349, -2.1], [0.74, 0.374, -1.98], [0.9, 0.432, -1.86], [0.82, 0.452, -1.89], [0.55, 0.379, -2.09], [0.075, 0.327, -2.29]],
        dir: [-0.3, -0.12, 0.94],
        round: 0,
        depth: 0.03,
        sharp: true,
        lamps: [[0.655, 0.381, -2.02, 0.0115], [0.715, 0.393, -1.98, 0.0125], [0.775, 0.408, -1.94, 0.0135]],
        drlSize: 0.005,
        drlDepth: 0.006,
        drl: [[[0.085, 0.317, -2.29], [0.55, 0.364, -2.1], [0.6, 0.372, -2.06]]],
        amber: [[[0.82, 0.427, -1.9], [0.885, 0.434, -1.86]]]
      }
    ],
    vents: [
      { center: true, poly: [[0, 0.14], [0.6, 0.14], [0.77, 0.2], [0.8, 0.315], [0.56, 0.27], [0, 0.215]], depth: 0.1, fill: 'gap', round: 0.006, slats: 1, slatStyle: 'gloss', slatSize: 0.01, slatDepth: 0.06 }
    ],
    badge: { at: [0, 0.4, -2.1], shapes: TENEBRA.emblem, depth: 0.004 }
  },
  rear: {
    lights: [
      {
        poly: [[0.045, 0.852], [0.78, 0.842], [0.845, 0.832], [0.8, 0.868], [0.045, 0.878]],
        far: [[0.04, 0.845], [0.84, 0.835], [0.8, 0.87], [0.04, 0.88]],
        round: 0,
        depth: 0.025,
        anchor: [0.74, 0.8, 2.12],
        where: (x, y, z, nx, ny) => ny < 0.7,
        elements: [
          { type: 'brake', sharp: true, line: [[0.06, 0.865, 2.32], [0.62, 0.857, 2.2]], size: 0.007, depth: 0.006 },
          { type: 'amber', sharp: true, line: [[0.65, 0.857, 2.19], [0.8, 0.852, 2.12]], size: 0.006, depth: 0.006 }
        ]
      }
    ],
    vents: [
      { center: true, poly: VOID, depth: 0.13, fill: 'gap', round: 0.004, elements: [{ type: 'reverse', sharp: true, line: [[0.3, 0.4, 2.2], [0.5, 0.4, 2.17]], size: 0.006, depth: 0.01 }] }
    ],
    exhaust: [[0.062, 0.67, 2.25, 0.044]],
    plate: [0.475, 2.2, 0]
  },
  side: {
    vents: [
      { poly: [[0.36, 0.33], [0.62, 0.4], [0.92, 0.5], [0.95, 0.66], [0.72, 0.62], [0.55, 0.5]], depth: 0.1, fill: 'gap', round: 0.005, slats: 3, slatStyle: 'gloss', slatSize: 0.007 },
      { poly: [[-0.93, 0.22], [-0.86, 0.22], [-0.62, 0.42], [-0.86, 0.46], [-0.93, 0.44]], depth: 0.05, fill: 'gap', round: 0.005 }
    ],
    handles: [[0.3, 0.6, 0.14, 0.014]]
  },
  top: {
    vents: [-1.17, -1.07, -0.97].map(z => ({ poly: [[0.55, z], [0.72, z + 0.05], [0.72, z + 0.088], [0.55, z + 0.04]], depth: 0.03, fill: 'gap', round: 0.002, minor: true }))
  },
  gaps: [
    { view: 'side', closed: true, line: [[-0.62, 0.98], [-0.76, 0.5], [-0.62, 0.2], [0.22, 0.2], [0.36, 0.33], [0.5, 0.62], [0.52, 0.98]], round: 0.01 },
    { view: 'top', smooth: false, line: [[0, -2.14], [0.3, -2.05], [0.46, -1.72], [0.55, -0.98]] },
    { view: 'top', closed: true, center: true, line: [[0, 2.24], [0.62, 2.1], [0.68, 1.95], [0.68, 1.2], [0.56, 0.9], [0, 0.9]], round: 0.01 }
  ],
  letters: [
    { lines: TENEBRA.logo, size: 0.027, weight: 0.15, view: 'rear', at: [0, 0.818, 2.3], style: 'satin' }
  ],
  mirror: { at: [0.77, 0.76, -0.36], w: 0.18, h: 0.07, style: 'gloss' },
  splitter: { out: 0.05, y: 0.092, thick: 0.012 },
  blade: { out: 0.05, y: 0.115 },
  cladding: { height: 0.03, style: 'carbon' },
  extra(h) {
    const { trim, both, lod, planar, extrude, STYLE } = h
    // roof intake that runs out into the dorsal fin, chevrons over the engine
    snorkel(h, { z: [0.04, 1.0], width: [0.34, 0.24], height: 0.062, y: spine, end: [0.007, 1.094] })
    louvres(h, { rows: [0.98, 1.17, 1.36, 1.55].map(z => [[0.02, z], [0.325, z + 0.13]]), y: (x, z) => spine(z) + 0.003, chord: 0.13, rise: 0.024 })
    // skirt that kicks up in front of the rear wheel
    const skirt = extrude([[-0.84, 0.1], [0.62, 0.1], [0.9, 0.31], [0.84, 0.35], [0.56, 0.165], [-0.84, 0.135]], 0.014, lod ? 0 : 0.004)
    if (lod < 3) both(trim, planar(transform(skirt, upright(0.975)), 2, 1), STYLE.carbon)
    // dorsal fin
    const fin = extrude([[0.5, 1.03], [0.62, 1.085], [2.24, 1.125], [2.17, 1.02], [2.325, 0.895], [1.4, 0.93]], 0.014, lod ? 0 : 0.004)
    trim.add(planar(fin, 0, 1), STYLE.gloss, upright())
    // burning frame around the void
    const out = VOID.map(([x, y], i) => [x + (i > 1 && i < 5 ? 0.02 : 0), y + (i < 3 ? 0.018 : i > 3 ? -0.016 : 0), 2.3 - 0.25 * x * x])
    const ring = [...out, ...out.slice(0, -1).reverse().map(([x, y, z]) => [-x, y, z])]
    inlay(h, { line: ring, type: 'tail', width: 0.024, core: 0.0095, sharp: true, single: true, steps: 9, far: 0.022 })
    // hexagonal bezel of the exhaust
    if (lod < 2) {
      const hex = (w, t) => [[-w, 0], [-w * 0.72, t], [w * 0.72, t], [w, 0], [w * 0.72, -t], [-w * 0.72, -t]]
      const ring = (w, t, z) => u => { const p = hex(w, t)[Math.round(u * 6) % 6]; return [p[0], 0.67 + p[1], z] }
      const band = (a, b, st) => trim.add(h.grid(6, 1, (u, v) => (v ? b : a)(u), { flipped: true }), st)
      band(ring(0.155, 0.072, 2.262), ring(0.143, 0.061, 2.266), STYLE.satin)
      band(ring(0.143, 0.061, 2.266), ring(0.13, 0.054, 2.14), STYLE.black)
    }
    tunnels(h, { z: [1.7, 2.24], x: [0.1, 0.72], y: [0.12, 0.33], top: 0.39, low: 0.17, bow: 0.16, fins: 2 })
  },
  spoilers: [
    { kind: 'none' },
    { kind: 'split', build: h => pylonWing(h, { span: 1.62, chord: a => 0.2 - 0.05 * a, y: 1.01, z: 2.18, angle: 0.14, lift: a => 0.05 * a, sweep: a => -0.14 * a, thick: 0.08, style: h.STYLE.gloss, pylons: [{ x: 0.52, line: [[2.1, 0.86], [2.12, 1.02]], width: 0.08 }] }) },
    { kind: 'race', build: h => pylonWing(h, { span: 1.84, chord: 0.28, y: 1.2, z: 2.14, angle: 0.12, sweep: a => -0.1 * a, thick: 0.08, style: h.STYLE.carbon, flap: { chord: 0.1, y: 1.255, z: 2.32, angle: 0.42 }, pylons: [{ x: 0.42, line: [[1.96, 0.86], [1.98, 1.05], [2.06, 1.24], [2.14, 1.2]] }], plate: { shape: [[1.88, 1.1], [2.26, 1.08], [2.36, 1.32], [2.0, 1.28]], round: 0.004 } }) }
  ],
  brakes: { ceramic: true, caliper: VIOLET },
  rims: [
    { style: 'claw', finish: 'black', accent: 'graphite' },
    { style: 'facet', finish: 'graphite', accent: 'polished' },
    { style: 'split5', finish: 'gold' }
  ],
  interior: { seatX: -0.31, seatZ: 0.16, dashZ: -0.52, zRear: 0.75, floor: 0.09, accent: VIOLET, insert: [0.06, 0.06, 0.07], accentLight: [0.35, 0.12, 0.8] }
}
