import { patch } from '../parts.js'
import { canard, cast, lattice, VIEW } from '../parts-super.js'
import { RIM_STYLES } from '../wheels.js'
import { AERA } from './brands-super.js'

const own = (name, other) => (RIM_STYLES.includes(name) ? name : other)
const WHITE = { color: [0.76, 0.76, 0.74], rough: 0.3, metal: 0 }
const RED = { color: [0.62, 0.02, 0.015], rough: 0.45, metal: 0 }
/** Slanted band of the livery: o above the edge of the black wedge, w wide. */
const flow = (o, w, a = -0.72, b = 2.03) => {
  const y = z => 0.19 + o + (z + 0.72) * 0.198
  return [[a, y(a)], [b, y(b)], [b, y(b) + w], [a, y(a) + w]]
}
/** Wing on swan necks that hold it from above. */
const swan = (y, z, span, second) => ({ trim, lod, seg, STYLE, M, wing, extrude, transform, roundPoly, planar }) => {
  const upright = [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0]
  trim.add(planar(wing({ span, chord: 0.31, thick: 0.026, y, z, angle: 0.1, curveY: 0.014, seg, gurney: !second }), 0, 2), STYLE.carbon)
  if (second) trim.add(planar(wing({ span, chord: 0.13, thick: 0.014, y: y + 0.06, z: z + 0.215, angle: 0.6, curveY: 0.014, seg }), 0, 2), STYLE.carbon)
  const plate = roundPoly([[-0.21, -0.17], [0.19, -0.17], [0.27, 0.05], [0.2, 0.1 + (second ? 0.05 : 0)], [-0.17, 0.055]], 0.03, lod ? 2 : 4)
  const neck = roundPoly([[-0.4, -0.32], [-0.19, -0.32], [-0.225, -0.1], [-0.165, 0.005], [-0.06, 0.04], [0.05, 0.02], [0.055, 0.046], [-0.06, 0.074], [-0.195, 0.042], [-0.29, -0.08]], 0.022, lod ? 1 : 4)
  for (const s of [-1, 1]) {
    trim.add(planar(transform(extrude(plate, 0.011, lod ? 0 : 0.002), M.mul(M.t(s * (span / 2 + 0.005), y, z), upright)), 2, 1), STYLE.carbon)
    trim.add(transform(extrude(neck, 0.014, lod ? 0 : 0.003), M.mul(M.t(s * 0.4, y, z), upright)), STYLE.gloss)
  }
}

// AERA R7: the race car of the brand. Box arches grow out of a drawn in door, the air that enters
// under the wedge lamps leaves through bonnet, fenders and the cut behind the front wheels.
export default {
  name: 'AERA R7',
  class: 'race',
  lean: true,
  loose: [1.5, 1.72, 1.8, 1.7],
  length: 4.6,
  width: 1.93,
  height: 1.2,
  wheelbase: 2.68,
  wheels: { front: { r: 0.343, w: 0.295, x: 0.974 }, rear: { r: 0.35, w: 0.32, x: 0.992 } },
  center: [[-2.16, 0.56], [-1.9, 0.62], [-1.5, 0.695], [-1.1, 0.755], [-0.75, 0.8], [0, 0.845], [0.8, 0.895], [1.3, 0.915], [1.8, 0.915], [2.1, 0.925], [2.3, 0.955]],
  crest: [[-2.05, 0.62], [-1.8, 0.705], [-1.5, 0.785], [-1.2, 0.8], [-0.85, 0.78], [-0.3, 0.77], [0.3, 0.795], [0.8, 0.86], [1.2, 0.905], [1.5, 0.91], [1.9, 0.895], [2.3, 0.9]],
  crestX: [[-2.05, 0.68], [-1.75, 0.775], [-1.34, 0.815], [-0.9, 0.795], [-0.3, 0.78], [0.4, 0.785], [0.9, 0.83], [1.34, 0.855], [1.8, 0.825], [2.3, 0.755]],
  wide: [[-2.05, 0.83], [-1.75, 0.905], [-1.34, 0.94], [-0.9, 0.89], [-0.3, 0.865], [0.3, 0.875], [0.8, 0.925], [1.34, 0.96], [1.8, 0.935], [2.3, 0.85]],
  waist: [[-1, 0], [-0.5, 0.03], [0.1, 0.045], [0.65, 0.025], [1, 0]],
  sill: [[-2.25, 0.105], [-1.8, 0.105], [-0.9, 0.11], [0.9, 0.12], [1.6, 0.21], [2.0, 0.35], [2.3, 0.42]],
  valley: [[-2.1, 0], [-1.7, 0.012], [-1.2, 0.018], [-0.8, 0.014], [0, 0], [1, 0], [1.6, 0.014], [2.2, 0]],
  shoulderCrease: 1.1,
  arch: { lip: 0.012, gap: 0.03, roll: [0.007, 0.014] },
  nose: {
    center: [[0.1, -2.14], [0.2, -2.21], [0.32, -2.235], [0.43, -2.24], [0.51, -2.22], [0.57, -2.12]],
    corner: [[0.78, 0.1, -1.84], [0.84, 0.2, -1.88], [0.865, 0.34, -1.9], [0.855, 0.47, -1.905], [0.81, 0.565, -1.885], [0.71, 0.635, -1.84]],
    bow: 2.2,
    lip: 0.6
  },
  tail: {
    center: [[0.43, 2.12], [0.51, 2.2], [0.61, 2.24], [0.73, 2.25], [0.855, 2.265], [0.957, 2.32]],
    corner: [[0.79, 0.4, 1.96], [0.85, 0.49, 2.01], [0.875, 0.6, 2.04], [0.87, 0.73, 2.045], [0.84, 0.835, 2.045], [0.76, 0.905, 2.06]],
    bow: 2.7,
    lip: 2.4
  },
  cabin: {
    front: { base: [-0.74, 0.79], baseCorner: [0.7, -0.38], top: [0.1, 1.164], topCorner: [0.53, 0.28], bulge: 0.028 },
    rear: { base: [1.86, 0.91], baseCorner: [0.5, 1.5], top: [0.84, 1.17], topCorner: [0.49, 0.76], bulge: 0.03 },
    beltX: [[-0.38, 0.7], [-0.1, 0.742], [0.35, 0.75], [0.9, 0.7], [1.5, 0.5]],
    railX: [[0.28, 0.525], [0.5, 0.54], [0.76, 0.495]],
    railY: [[0.28, 1.125], [0.5, 1.145], [0.76, 1.11]],
    roofY: [[0.1, 1.164], [0.38, 1.2], [0.58, 1.198], [0.84, 1.17]],
    bulge: 0.026
  },
  roof: 'body',
  windows: {
    ws: { poly: [[-0.955, -0.2], [0.955, -0.2], [0.935, 0.78], [-0.935, 0.78]], round: 0.04 },
    side: { poly: [[1.04, -0.2], [1.6, -0.2], [1.78, 0.34], [1.56, 0.87], [1.12, 0.9]], round: 0.025 },
    back: { poly: [[2.24, 0.14], [3.76, 0.14], [3.72, 0.86], [2.28, 0.86]], round: 0.04 },
    belt: 0.012,
    // sun strip and A pillars
    blackout: [[[-0.01, 0.75], [1.02, 0.75], [1.02, 0.955], [-0.01, 0.955]], [[0.9, -0.3], [1.1, -0.3], [1.16, 0.97], [0.86, 0.97]]]
  },
  sculpt: ({ smooth, lerp, sat, curve }) => {
    // arches: flat sides with firm shoulders, the front one ends in a cut, the rear one grows from the door
    const out = curve([[-2.14, 0], [-1.98, 0.4], [-1.78, 0.97], [-1.6, 1], [-0.96, 1], [-0.9, 0.5], [-0.84, 0.05], [-0.78, 0], [0.1, 0], [0.4, 0.16], [0.74, 0.72], [0.95, 1], [1.65, 1], [1.85, 0.92], [2.08, 0.6], [2.28, 0.3]])
    const top = curve([[-2.1, 0.63], [-1.75, 0.755], [-1.34, 0.787], [-0.95, 0.76], [-0.4, 0.64], [0.2, 0.66], [0.85, 0.83], [1.34, 0.872], [1.8, 0.862], [2.28, 0.8]])
    return (x, y, z, nx, ny) => {
      let [dx, dy] = [0, 0]
      if (x > 0.6 && nx > 0.08) {
        const w = sat(out(z)) * smooth(0.006, -0.026, y - top(z)) * smooth(0.1, 0.45, nx)
        dx = Math.max(0, lerp(0.986, 1.004, smooth(-1, 1, z)) - x) * w
        // door drawn in below a rising edge
        const s = lerp(0.6, 0.7, sat((z + 0.8) / 1.6)) - y
        dx -= smooth(0.35, 0.8, nx) * smooth(-0.86, -0.72, z) * smooth(0.85, 0.35, z) * 0.034 * smooth(-0.01, 0.05, s) * smooth(0.42, 0.16, s)
      }
      if (ny > 0.6 && z < -0.6) dy = 0.016 * smooth(lerp(0.3, 0.5, smooth(-2, -0.9, z)) + 0.03, lerp(0.3, 0.5, smooth(-2, -0.9, z)) - 0.02, x) * smooth(-2.1, -1.75, z)
      return dx || dy ? [dx, dy, 0] : null
    }
  },
  scoops: [{ on: 'cabin', z: 0.16, length: 0.46, width: 0.3, height: 0.062, taper: 0.5, rake: 0.05, square: 0.75, style: 'carbon' }],
  front: {
    lights: [
      {
        points: [[0.44, 0.528, -2.1], [0.47, 0.567, -2.03], [0.66, 0.655, -1.83], [0.83, 0.735, -1.52], [0.872, 0.68, -1.64], [0.82, 0.575, -1.88]],
        dir: [-0.4, -0.45, 0.8],
        round: 0.01,
        depth: 0.05,
        cover: { color: [0.5, 0.3, 0.01], rough: 0.03, metal: 0, alpha: 0.13 },
        lamps: [[0.605, 0.592, -1.965, 0.026], [0.715, 0.638, -1.85, 0.026]]
      }
    ],
    vents: [
      { center: true, poly: [[0, 0.15], [0.63, 0.15], [0.51, 0.39], [0.35, 0.435], [0, 0.445]], depth: 0.09, fill: 'honey', round: 0.015, slats: 2, slatStyle: 'gloss', slatSize: 0.007 },
      { poly: [[0.71, 0.16], [0.85, 0.19], [0.875, 0.44], [0.81, 0.47], [0.735, 0.4]], depth: 0.08, fill: 'mesh', round: 0.015 }
    ],
    badge: [0, 0.5, -2.23]
  },
  rear: {
    lights: [
      {
        poly: [[0.4, 0.79], [0.62, 0.838], [0.9, 0.832], [0.9, 0.722], [0.7, 0.69], [0.52, 0.762]],
        round: 0.006,
        depth: 0.035,
        anchor: [0.68, 0.78, 2.1],
        elements: [
          { type: 'tail', line: [[0.43, 0.789, 2.25], [0.63, 0.82, 2.2], [0.88, 0.814, 2.0]], size: 0.0085, sharp: true },
          { type: 'tail', line: [[0.53, 0.775, 2.24], [0.7, 0.708, 2.17], [0.88, 0.737, 2.0]], size: 0.0085, sharp: true },
          { type: 'brake', line: [[0.64, 0.777, 2.19], [0.76, 0.775, 2.12], [0.88, 0.777, 2.0]], size: 0.0145, sharp: true },
          { type: 'amber', line: [[0.8, 0.752, 2.1], [0.885, 0.757, 1.99]], size: 0.004 }
        ]
      }
    ],
    vents: [
      { center: true, poly: [[0, 0.776], [0.345, 0.776], [0.362, 0.789], [0.345, 0.802], [0, 0.802]], depth: 0.012, fill: 'gloss', round: 0.003, lods: 1, elements: [{ type: 'tail', line: [[0, 0.789, 2.26], [0.2, 0.789, 2.26], [0.34, 0.789, 2.25]], size: 0.0075, depth: 0.006 }] },
      { center: true, poly: [[0, 0.545], [0.5, 0.545], [0.78, 0.53], [0.8, 0.6], [0.68, 0.655], [0.5, 0.715], [0, 0.715]], depth: 0.08, fill: 'mesh', round: 0.012 },
      // rain light
      { center: true, poly: [[0, 0.465], [0.1, 0.465], [0.1, 0.52], [0, 0.52]], depth: 0.012, fill: 'gloss', round: 0.006, lods: 1, elements: [0, 1].map(i => ({ type: 'brake', line: [[0, 0.481 + i * 0.022, 2.2], [0.088, 0.481 + i * 0.022, 2.2]], size: 0.007, depth: 0.006 })) }
    ],
    diffuser: { y: 0.42, width: 0.8, fins: 6, z: 2.24, finLow: 0.19 },
    exhaust: [[0.33, 0.625, 2.26, 0.052]]
  },
  side: {
    vents: [
      { poly: [[-0.935, 0.13], [-0.8, 0.13], [-0.735, 0.4], [-0.78, 0.6], [-0.935, 0.7]], depth: 0.1, fill: 'gap', round: 0.012 },
      { poly: [[0.68, 0.28], [0.85, 0.24], [0.88, 0.6], [0.77, 0.665]], depth: 0.09, fill: 'mesh', round: 0.02, slats: 2, slatStyle: 'gloss' }
    ],
    handles: [[0.4, 0.742, 0.13, 0.022]]
  },
  top: {
    vents: [
      { poly: [[0.67, -1.52], [0.885, -1.5], [0.9, -1.17], [0.68, -1.14]], depth: 0.045, fill: 'gap', round: 0.015, slats: 5, slatStyle: 'gloss', slatSize: 0.012, slatDepth: 0.03, minor: true },
      { center: true, poly: [[0, -1.74], [0.29, -1.7], [0.41, -1.32], [0.17, -1.18], [0, -1.17]], depth: 0.075, fill: 'mesh', round: 0.02, slats: 3, slatStyle: 'gloss', slatSize: 0.012 }
    ]
  },
  gaps: [
    { view: 'side', closed: true, line: [[-0.36, 1.0], [-0.49, 0.78], [-0.54, 0.5], [-0.49, 0.18], [0.42, 0.18], [0.56, 0.32], [0.61, 0.6], [0.56, 1.0]], round: 0.06 },
    { view: 'top', line: [[0, -2.1], [0.3, -2.07], [0.46, -1.97], [0.6, -1.7], [0.63, -1.2], [0.7, -0.45]] },
    { view: 'top', line: [[0, 2.24], [0.56, 2.17], [0.71, 2.0], [0.72, 1.62], [0.56, 1.46]] }
  ],
  // livery in black and white on any paint: three lines of air above a black wedge
  decals: [
    { view: 'side', poly: [[-0.34, 0.35], [0.17, 0.35], [0.24, 0.7], [-0.27, 0.7]], round: 0.035, grain: 0.14, style: WHITE },
    { view: 'rear', center: true, poly: [[0, 0.35], [0.97, 0.35], [0.97, 0.742], [0.88, 0.742], [0.45, 0.772], [0, 0.772]], round: 0.001, grain: 0.2, style: 'gloss', where: (x, y, z) => z > 1.98 },
    { view: 'side', poly: [[-0.72, 0.08], [2.06, 0.08], [2.06, 0.742], [-0.72, 0.19]], round: 0.001, grain: 0.2, style: 'gloss' },
    { view: 'side', poly: flow(0.02, 0.028), round: 0.001, grain: 0.2, style: WHITE, lods: 0 },
    { view: 'side', poly: flow(0.072, 0.014), round: 0.001, grain: 0.16, style: WHITE, lods: 0 },
    { view: 'top', center: true, poly: [[0, -1.5], [0.35, -1.5], [0.43, -1.32], [0.53, -0.3], [0, -0.3]], round: 0.001, grain: 0.2, style: 'gloss', lods: 2 },
    { view: 'top', on: 'cabin', center: true, poly: [[0, -0.1], [0.36, -0.1], [0.3, 1.2], [0, 1.2]], round: 0.001, grain: 0.2, style: 'gloss', lods: 2 },
    { view: 'top', center: true, poly: [[0, 1.7], [0.24, 1.7], [0.2, 2.36], [0, 2.36]], round: 0.001, grain: 0.2, style: 'gloss', lods: 2 }
  ],
  letters: [
    { text: '19', size: 0.24, weight: 0.8, view: 'side', at: [0.88, 0.525, -0.05], style: 'gloss', lift: 0.006 },
    { text: '19', size: 0.2, weight: 0.8, view: 'top', on: 'cabin', at: [0, 1.2, 0.735], turn: Math.PI, style: WHITE, lods: 1 },
    { lines: AERA.logo, size: 0.052, weight: 0.2, view: 'front', on: 'cabin', at: [0, 1.1, -0.06], style: WHITE },
    { lines: AERA.logo, size: 0.075, weight: 0.2, view: 'side', at: [0.95, 0.27, 0.12], style: WHITE },
    { text: 'KRATO', size: 0.045, view: 'side', at: [0.97, 0.815, 1.34], style: WHITE },
    { text: 'APEX GT', size: 0.04, view: 'front', at: [0, 0.128, -2.2], style: WHITE },
    { lines: AERA.logo, size: 0.034, weight: 0.2, view: 'rear', at: [-0.055, 0.745, 2.26], style: WHITE },
    { lines: AERA.r7, size: 0.034, weight: 0.22, view: 'rear', at: [0.105, 0.745, 2.26], style: WHITE }
  ],
  cowl: 0.015,
  mirror: { at: [0.76, 0.85, -0.24], style: 'gloss', w: 0.17, h: 0.09 },
  splitter: { out: 0.1, thick: 0.014, y: 0.075, style: 'carbon' },
  blade: { out: 0.06, thick: 0.014, y: 0.085, from: -0.86, to: 0.86, style: 'carbon' },
  cladding: { height: [[-2.25, 0.03], [-1, 0.03], [0.9, 0.035], [1.7, 0.05], [2.3, 0.03]], style: 'black' },
  antenna: [1.0],
  spoilers: [
    { kind: 'swan', build: swan(1.215, 2.2, 1.9, false) },
    { kind: 'blade', span: 1.42, chord: 0.2, y: 1.01, z: 2.24, angle: 0.24, curveY: 0.01, sweep: -0.06, style: 'carbon' },
    { kind: 'swan', build: swan(1.27, 2.2, 1.96, true) }
  ],
  brakes: { caliper: [0.72, 0.42, 0.01] },
  rims: [
    { style: own('fork', 'split5'), finish: 'white', centerLock: true, slick: true },
    { style: 'forged', finish: 'gold', centerLock: true, slick: true },
    { style: 'twin10', finish: 'black', centerLock: true, lockColor: [0.72, 0.42, 0.01], slick: true }
  ],
  interior: { floor: 0.17, seatZ: 0.3, dashZ: -0.34, zRear: 1.02, cage: [0.66, 0.66, 0.64], single: true, accent: [0.5, 0.03, 0.02], accentLight: [0.72, 0.42, 0.01] },
  extra: h => {
    const { trim, both, lod, M, V, STYLE, LAMP, extrude, tube, lathe, snap, surf, cabin } = h
    if (lod > 1) return
    // yellow running lights: a long line under the lamps and a short one above
    const glow = { ...LAMP.drl, color: [1, 0.62, 0.05], pattern: 0 }
    const lamp = cast(surf, [-0.4, -0.45, 0.8], [[0.4, 0.5, -2.15], [0.9, 0.75, -1.5]])
    for (const line of [[[0.465, 0.535, -2.085], [0.6, 0.549, -2.01], [0.735, 0.573, -1.92], [0.81, 0.602, -1.83], [0.842, 0.645, -1.72], [0.853, 0.69, -1.6]], [[0.6, 0.62, -1.9], [0.7, 0.668, -1.78], [0.8, 0.712, -1.6]]]) {
      both(trim, tube(line.map(p => { const q = lamp(p); return V.mad(q.p, q.n, -0.012) }), 0.0062, lod ? 4 : 6), glow)
    }
    // dive planes and fences of the splitter
    both(trim, canard(surf, { from: [-1.99, 0.235], to: [-1.72, 0.3], out: 0.06 }, lod), STYLE.carbon)
    both(trim, canard(surf, { from: [-1.95, 0.37], to: [-1.74, 0.43], out: 0.05 }, lod), STYLE.carbon)
    const upright = [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0]
    both(trim, extrude([[-1.98, 0.08], [-1.74, 0.08], [-1.74, 0.19], [-1.8, 0.2]], 0.008), STYLE.carbon, M.mul(M.t(0.955, 0, 0), upright))
    both(trim, extrude([[1.85, 0.12], [2.26, 0.17], [2.28, 0.42], [2.1, 0.43], [1.85, 0.27]], 0.01), STYLE.carbon, M.mul(M.t(0.805, 0, 0), upright))
    both(trim, tube([[0.36, 0.27, -2.18], [0.36, 0.09, -2.3]], 0.005, 5), STYLE.steel)
    // window net of the driver
    const net = [[-0.02, 0.86], [0.62, 0.88], [0.6, 1.02], [0.44, 1.1], [0.22, 1.09]]
    trim.add(lattice(cabin, 'side', net, { cell: 0.075, size: 0.017, sink: 0.03, fold: 2, turn: 0.1 }, 1), RED, M.s(-1, 1, 1))
    if (lod) {
      // the stripe is too slim for a clean cut into the coarser body
      for (const [a, b] of [[-0.72, 0.67], [1.75, 2.03]]) both(trim, patch(flow(0.02, 0.028, a, b), surf, 'side', { lift: 0.012, step: 0.25 }), WHITE)
      return
    }
    // bonnet pins, fuel couplings, tow loops
    const disc = (at, s, on, profile) => {
      const q = snap(on, at)
      const x = V.norm(V.cross(q.n, [1, 0, 0.01]))
      s(lathe(profile, 14), M.basis(q.n, x, V.cross(q.n, x), q.p))
    }
    for (const p of [[0.42, 0.62, -1.9], [0.56, 0.8, -0.98]]) disc(p, (g, m) => both(trim, g, STYLE.steel, m), surf, [[0, 0.02], [0.004, 0.019], [0.005, 0.008], [0.014, 0.006], [0.015, 0]])
    for (const p of [[0.6, 0.93, 1.3], [0.64, 0.93, 1.42]]) disc(p, (g, m) => trim.add(g, STYLE.steel, m), surf, [[-0.004, 0.042], [0.008, 0.04], [0.01, 0.03], [0.004, 0.027], [0.004, 0]])
    for (const [x, y, z, s] of [[-0.44, 0.24, -2.16, -1], [-0.6, 0.49, 2.14, 1]]) trim.add(tube([[x - 0.03, y, z], [x - 0.032, y, z + s * 0.06], [x, y, z + s * 0.092], [x + 0.032, y, z + s * 0.06], [x + 0.03, y, z]], 0.009, 7), RED)
  }
}
