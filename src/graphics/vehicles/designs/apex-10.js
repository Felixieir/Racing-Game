import { LYNX } from './brands.js'

const WHITE = { color: [0.76, 0.76, 0.74], rough: 0.3, metal: 0 }
const YELLOW = { color: [0.72, 0.42, 0.01], rough: 0.5, metal: 0 }
/** Claw mark: long blade between two points of the side view, thickest at two thirds. */
const slash = (z0, y0, z1, y1, w) => {
  const at = (t, o) => [z0 + (z1 - z0) * t - o * 0.3, y0 + (y1 - y0) * t + o]
  return [at(0, -0.008), at(0.35, -w * 0.42), at(0.66, -w * 0.5), at(1, -0.008), at(1, 0.008), at(0.66, w * 0.5), at(0.35, w * 0.42), at(0, 0.008)]
}

// LYNX CS: touring car for the race track. Cat face over a full width intake, low coupe roof,
// square flares over slick tyres, claw marks as livery and as bonnet louvres.
export default {
  name: 'LYNX CS',
  class: 'race',
  pulls: true,
  lean: true,
  loose: [1.3, 1.55, 1.4, 1],
  length: 4.24,
  width: 1.84,
  height: 1.29,
  wheelbase: 2.64,
  wheels: { front: { r: 0.335, w: 0.27, x: 0.938 }, rear: { r: 0.335, w: 0.27, x: 0.944 } },
  center: [[-2.02, 0.63], [-1.8, 0.7], [-1.5, 0.765], [-1.2, 0.815], [-0.95, 0.858], [0, 0.9], [1.2, 0.935], [1.6, 0.94], [1.95, 0.93], [2.1, 0.935]],
  crest: [[-1.95, 0.655], [-1.75, 0.722], [-1.5, 0.778], [-1.28, 0.802], [-0.95, 0.8], [-0.4, 0.812], [0.3, 0.85], [0.8, 0.888], [1.3, 0.918], [1.6, 0.92], [2.05, 0.905]],
  crestX: [[-1.95, 0.64], [-1.65, 0.735], [-1.32, 0.775], [-0.8, 0.765], [0, 0.765], [0.7, 0.782], [1.3, 0.8], [1.6, 0.765], [2.05, 0.69]],
  wide: [[-1.95, 0.82], [-1.65, 0.885], [-1.32, 0.905], [-0.8, 0.885], [0, 0.875], [0.7, 0.885], [1.32, 0.912], [1.65, 0.895], [2.05, 0.835]],
  waist: [[-0.95, 0], [-0.5, 0.018], [0.2, 0.024], [0.8, 0.012], [1, 0]],
  sill: [[-2.1, 0.11], [-1.3, 0.115], [0, 0.12], [1.3, 0.13], [1.75, 0.17], [2.1, 0.24]],
  valley: [[-2.05, 0], [-1.6, 0.015], [-1.1, 0.028], [-0.8, 0.012], [0, 0]],
  shoulderCrease: 1,
  arch: { lip: 0.018, gap: 0.032, roll: [0.007, 0.014] },
  nose: {
    center: [[0.11, -2.03], [0.2, -2.1], [0.34, -2.125], [0.48, -2.125], [0.58, -2.095], [0.635, -2]],
    corner: [[0.75, 0.11, -1.76], [0.81, 0.2, -1.81], [0.83, 0.34, -1.835], [0.81, 0.5, -1.835], [0.76, 0.605, -1.815], [0.665, 0.665, -1.765]],
    bow: 2
  },
  tail: {
    center: [[0.25, 1.98], [0.36, 2.05], [0.5, 2.08], [0.66, 2.08], [0.82, 2.075], [0.935, 2.06]],
    corner: [[0.75, 0.23, 1.82], [0.81, 0.36, 1.87], [0.83, 0.52, 1.895], [0.81, 0.68, 1.89], [0.775, 0.82, 1.875], [0.7, 0.91, 1.85]],
    bow: 2.9,
    lip: 1.8
  },
  cabin: {
    front: { base: [-0.98, 0.868], baseCorner: [0.69, -0.6], top: [-0.1, 1.245], topCorner: [0.545, 0.06], bulge: 0.028 },
    rear: { base: [1.9, 0.948], baseCorner: [0.64, 1.68], top: [1.42, 1.196], topCorner: [0.485, 1.26], bulge: 0.03 },
    beltX: [[-0.6, 0.69], [-0.2, 0.728], [0.4, 0.748], [1, 0.74], [1.68, 0.64]],
    railX: [[0.06, 0.54], [0.5, 0.566], [1.26, 0.485]],
    railY: [[0.06, 1.206], [0.42, 1.24], [0.85, 1.222], [1.26, 1.158]],
    roofY: [[-0.1, 1.245], [0.3, 1.29], [0.8, 1.278], [1.42, 1.196]],
    bulge: 0.024
  },
  roof: 'body',
  windows: {
    // sun strip above the windscreen
    ws: { poly: [[-0.955, -0.2], [0.955, -0.2], [0.935, 0.79], [-0.935, 0.79]], round: 0.04 },
    side: { poly: [[1.04, -0.2], [1.66, -0.2], [1.9, 0.44], [1.86, 0.6], [1.62, 0.87], [1.12, 0.9]], round: 0.025 },
    back: { poly: [[2.2, 0.12], [3.8, 0.12], [3.76, 0.88], [2.24, 0.88]], round: 0.05 },
    pillar: [1.37, 0.03],
    belt: 0.012,
    blackout: [[[-0.01, 0.76], [1.02, 0.76], [1.02, 0.955], [-0.01, 0.955]], [[0.9, -0.3], [1.1, -0.3], [1.16, 0.97], [0.86, 0.97]]]
  },
  // wide body: square shoulders over the wheels that run out into bumpers and door
  sculpt: ({ smooth, lerp, sat, curve }) => {
    const wide = curve([[-2.02, 0], [-1.86, 0.45], [-1.66, 0.97], [-1.5, 1], [-1.02, 1], [-0.8, 0.78], [-0.45, 0.22], [-0.1, 0], [0.12, 0], [0.45, 0.24], [0.84, 0.8], [1.02, 1], [1.62, 1], [1.8, 0.93], [1.96, 0.6], [2.08, 0.3]])
    const top = curve([[-2, 0.6], [-1.6, 0.735], [-1.3, 0.75], [-0.9, 0.725], [-0.3, 0.6], [0.2, 0.62], [0.9, 0.79], [1.3, 0.83], [1.7, 0.815], [2.08, 0.74]])
    return (x, y, z, nx) => {
      if (x < 0.6) return null
      const w = sat(wide(z)) * smooth(0.012, -0.045, y - top(z)) * smooth(0.1, 0.45, nx)
      const s = y - lerp(0.27, 0.36, sat((z + 0.95) / 1.9))
      const hollow = smooth(0.35, 0.8, nx) * smooth(-0.8, -0.5, z) * smooth(0.8, 0.5, z) * 0.02 * Math.exp(-((s / 0.07) ** 2))
      return [Math.max(0, 0.956 - x) * w - hollow, 0, 0]
    }
  },
  front: {
    lights: [
      {
        points: [[0.35, 0.53, -2.1], [0.58, 0.537, -2.02], [0.76, 0.588, -1.88], [0.885, 0.7, -1.62], [0.725, 0.68, -1.84], [0.52, 0.615, -2.01]],
        dir: [-0.38, -0.2, 0.9],
        round: 0.012,
        depth: 0.05,
        lamps: [[0.56, 0.578, -2.02, 0.024], [0.66, 0.607, -1.94, 0.024]],
        drl: [[[0.365, 0.533, -2.095], [0.475, 0.539, -2.06], [0.6, 0.55, -2], [0.745, 0.596, -1.89], [0.86, 0.683, -1.66]]]
      }
    ],
    vents: [
      { center: true, poly: [[0, 0.16], [0.52, 0.16], [0.61, 0.25], [0.53, 0.4], [0.24, 0.44], [0, 0.44]], depth: 0.09, fill: 'honey', round: 0.02, slats: 2, slatStyle: 'black', slatSize: 0.006 },
      { center: true, poly: [[0, 0.548], [0.31, 0.538], [0.31, 0.552], [0.12, 0.578], [0, 0.582]], depth: 0.012, fill: 'gloss', round: 0.006 },
      {
        poly: [[0.665, 0.22], [0.835, 0.3], [0.84, 0.47], [0.71, 0.42]],
        depth: 0.06,
        fill: 'mesh',
        round: 0.018,
        elements: [0, 1, 2].map(i => ({ type: 'drl', line: [[0.685 + i * 0.012, 0.28 + i * 0.043, -1.92], [0.76 + i * 0.008, 0.312 + i * 0.046, -1.86], [0.828, 0.352 + i * 0.047, -1.79]], size: 0.004, depth: 0.014 }))
      }
    ],
    badge: { at: [0, 0.505, -2.12], shapes: LYNX.emblem }
  },
  rear: {
    lights: [
      {
        points: [[0.35, 0.755, 2.08], [0.58, 0.795, 2.04], [0.765, 0.845, 1.88], [0.855, 0.88, 1.68], [0.855, 0.775, 1.68], [0.765, 0.72, 1.89], [0.58, 0.71, 2.04], [0.37, 0.725, 2.08]],
        dir: [-0.4, -0.05, -0.92],
        round: 0.01,
        depth: 0.035,
        elements: [
          { type: 'tail', line: [[0.38, 0.75, 2.08], [0.58, 0.779, 2.04], [0.745, 0.82, 1.91], [0.845, 0.858, 1.71]], size: 0.0055 },
          { type: 'brake', line: [[0.41, 0.742, 2.08], [0.58, 0.753, 2.04], [0.745, 0.78, 1.91], [0.845, 0.818, 1.71]], size: 0.0085 },
          { type: 'tail', line: [[0.39, 0.733, 2.08], [0.58, 0.726, 2.04], [0.745, 0.74, 1.91], [0.845, 0.784, 1.71]], size: 0.0055 }
        ]
      }
    ],
    vents: [
      {
        center: true,
        poly: [[0, 0.737], [0.34, 0.723], [0.36, 0.737], [0.34, 0.757], [0, 0.777]],
        depth: 0.012,
        fill: 'gloss',
        round: 0.004,
        lods: 1,
        elements: [{ type: 'tail', line: [[0, 0.757, 2.08], [0.18, 0.753, 2.08], [0.335, 0.741, 2.07]], size: 0.0045, depth: 0.006 }]
      },
      { center: true, poly: [[0, 0.275], [0.54, 0.275], [0.7, 0.42], [0.62, 0.52], [0.3, 0.49], [0, 0.49]], depth: 0.07, fill: 'mesh', round: 0.02 },
      // rain light
      { center: true, poly: [[0, 0.535], [0.1, 0.535], [0.1, 0.59], [0, 0.59]], depth: 0.012, fill: 'gloss', round: 0.008, lods: 0, elements: [0, 1].map(i => ({ type: 'brake', line: [[0, 0.552 + i * 0.021, 2.08], [0.085, 0.552 + i * 0.021, 2.08]], size: 0.007, depth: 0.006 })) }
    ],
    diffuser: { y: 0.285, width: 0.6, fins: 5, z: 2.02, finLow: 0.12, finStyle: 'black' },
    badge: { at: [0, 0.855, 2.07], shapes: LYNX.emblem },
    exhaust: [[0.945, 0.165, 0.74, 0.042, 'side']]
  },
  top: { vents: [0, 1, 2].map(i => ({ poly: [[0.17 + i * 0.1, -1.6 + i * 0.045], [0.205 + i * 0.1, -1.62 + i * 0.045], [0.325 + i * 0.1, -1.25 + i * 0.045], [0.3 + i * 0.1, -1.22 + i * 0.045]], depth: 0.03, fill: 'gap', round: 0.008, minor: true })) },
  side: { handles: [[0.52, 0.775, 0.13, 0.024]] },
  gaps: [
    { view: 'side', closed: true, line: [[-0.58, 0.95], [-0.7, 0.76], [-0.745, 0.52], [-0.7, 0.175], [0.5, 0.175], [0.68, 0.3], [0.76, 0.55], [0.72, 0.95]], round: 0.08 },
    { view: 'top', line: [[0, -1.97], [0.25, -1.96], [0.44, -1.91], [0.6, -1.74], [0.69, -1.38], [0.71, -1], [0.715, -0.62]] },
    { view: 'rear', on: 'all', closed: true, center: true, line: [[0, 0.61], [0.5, 0.61], [0.6, 0.7], [0.63, 0.88], [0.58, 1], [0.45, 1.26], [0, 1.26]], round: 0.03 }
  ],
  decals: [
    { view: 'side', poly: [[-0.27, 0.395], [0.21, 0.395], [0.21, 0.735], [-0.27, 0.735]], round: 0.05, grain: 0.14, style: WHITE },
    { view: 'side', poly: slash(-0.78, 0.24, 1.28, 0.9, 0.085), round: 0.002, grain: 0.15, style: WHITE },
    { view: 'side', poly: slash(-0.44, 0.2, 1.52, 0.83, 0.07), round: 0.002, grain: 0.15, style: 'gloss', lods: 0 },
    { view: 'side', poly: slash(-0.08, 0.17, 1.2, 0.58, 0.055), round: 0.002, grain: 0.15, style: WHITE, lods: 0 },
    { view: 'top', on: 'cabin', center: true, poly: [[0, 0.22], [0.27, 0.22], [0.27, 0.7], [0, 0.7]], round: 0.05, grain: 0.14, style: WHITE }
  ],
  letters: [
    { text: '41', size: 0.23, weight: 0.8, view: 'side', at: [0.88, 0.565, -0.03], style: 'gloss' },
    { text: '41', size: 0.32, weight: 0.8, view: 'top', on: 'cabin', at: [0, 1.29, 0.46], turn: Math.PI, style: 'gloss' },
    { text: 'KRATO', size: 0.055, view: 'side', at: [0.88, 0.695, -0.47], style: WHITE },
    { lines: LYNX.logo, size: 0.055, weight: 0.24, slant: 0.2, view: 'front', on: 'cabin', at: [0, 1.185, -0.25], style: WHITE },
    { lines: LYNX.logo.map((l, i) => l.map(p => [p[0] + [0, 1, 1, 2, 3, 3][i] * 1.1, p[1]])), size: 0.034, weight: 0.22, slant: 0.2, view: 'rear', at: [-0.08, 0.655, 2.08], style: WHITE },
    { lines: LYNX.cs, size: 0.046, weight: 0.26, slant: 0.2, view: 'rear', at: [0.46, 0.665, 2.06], style: WHITE }
  ],
  mirror: { at: [0.75, 0.87, -0.44], style: 'gloss', w: 0.17, h: 0.1 },
  cladding: { height: [[-2.05, 0.035], [-1, 0.05], [0.9, 0.055], [2, 0.03]], style: 'plastic' },
  splitter: { out: 0.085, thick: 0.014, y: 0.082, style: 'rubber' },
  blade: { out: 0.055, thick: 0.014, y: 0.092, from: -0.84, to: 0.84, style: 'rubber' },
  antenna: [1.02],
  // dive planes, splitter rods, bonnet pins and tow loops
  extra: ({ trim, both, lod, M, V, STYLE, extrude, tube, lathe, snap, surf }) => {
    if (lod > 1) return
    for (const [y, out] of [[0.2, 0.075], [0.33, 0.06]]) {
      const plane = extrude([[0.7, 1.9], [0.8 + out * 0.4, 1.885], [0.86 + out, 1.72], [0.87 + out, 1.62], [0.8, 1.6]], 0.006)
      both(trim, plane, STYLE.gloss, M.mul(M.t(0, y, 0), M.t(0, 0, -1.75), M.rx(-0.2), M.t(0, 0, 1.75), M.rx(-Math.PI / 2)))
    }
    both(trim, tube([[0.34, 0.3, -2.07], [0.34, 0.095, -2.17]], 0.005, 5), STYLE.steel)
    if (lod) return
    for (const p of [[0.46, 0.7, -1.82], [0.6, 0.83, -0.92]]) {
      const q = snap(surf, p)
      both(trim, lathe([[0, 0.02], [0.004, 0.019], [0.005, 0.008], [0.014, 0.006], [0.015, 0]], 12), STYLE.steel, M.basis(q.n, V.norm(V.cross(q.n, [1, 0, 0])), V.norm(V.cross(q.n, V.cross(q.n, [1, 0, 0]))), q.p))
    }
    for (const [x, y, z, s] of [[-0.4, 0.17, -2.08, -1], [-0.52, 0.31, 2.03, 1]]) trim.add(tube([[x - 0.028, y, z], [x - 0.03, y, z + s * 0.055], [x, y, z + s * 0.085], [x + 0.03, y, z + s * 0.055], [x + 0.028, y, z]], 0.008, 7), YELLOW)
  },
  spoilers: [
    { kind: 'wing', span: 1.6, chord: 0.25, y: 1.145, z: 1.93, style: 'carbon' },
    { kind: 'roof', out: 0.15, lap: 0.12, kick: 0, thick: 0.024, width: 1, drop: 0.05, style: 'gloss' },
    {
      // double element wing on swan necks
      build: ({ trim, lod, seg, anchors, STYLE, M, wing, extrude, transform, roundPoly, planar }) => {
        const [y, z] = [anchors.spoiler.y + 0.27, anchors.spoiler.z - 0.2]
        const upright = [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0]
        trim.add(planar(wing({ span: 1.84, chord: 0.25, thick: 0.024, y, z, angle: 0.1, curveY: 0.012, seg, gurney: false }), 0, 2), STYLE.carbon)
        trim.add(planar(wing({ span: 1.84, chord: 0.11, thick: 0.014, y: y + 0.045, z: z + 0.185, angle: 0.55, curveY: 0.012, seg }), 0, 2), STYLE.carbon)
        const plate = roundPoly([[-0.17, -0.14], [0.21, -0.14], [0.27, 0.12], [-0.13, 0.07]], 0.03, lod ? 2 : 4)
        const neck = roundPoly([[-0.2, -0.31], [-0.06, -0.31], [-0.09, -0.06], [-0.03, 0.045], [-0.07, 0.055], [-0.16, -0.03]], 0.03, lod ? 1 : 3)
        for (const s of [-1, 1]) {
          trim.add(planar(transform(extrude(plate, 0.01, lod ? 0 : 0.002), M.mul(M.t(s * 0.924, y, z), upright)), 2, 1), STYLE.carbon)
          trim.add(transform(extrude(neck, 0.012, lod ? 0 : 0.003), M.mul(M.t(s * 0.44, y, z), upright)), STYLE.gloss)
        }
      }
    }
  ],
  brakes: { caliper: [0.72, 0.42, 0.01] },
  rims: [
    { style: 'twin10', finish: 'graphite', centerLock: true, lockColor: [0.72, 0.42, 0.01], slick: true },
    { style: 'split5', finish: 'gold', centerLock: true, lockColor: [0.55, 0.02, 0.02], slick: true },
    { style: 'turbine', finish: 'white', centerLock: true, lockColor: [0.55, 0.02, 0.02], slick: true }
  ],
  interior: { floor: 0.2, seatZ: 0.3, dashZ: -0.44, zRear: 1.2, cage: [0.62, 0.62, 0.63], single: true, accent: [0.45, 0.02, 0.02], accentLight: [0.72, 0.42, 0.01] }
}
