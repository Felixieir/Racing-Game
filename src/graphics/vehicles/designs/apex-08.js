import { VICO } from './brands.js'

const WHITE = { color: [0.74, 0.74, 0.71], rough: 0.32, metal: 0 }
const RED = { color: [0.5, 0.016, 0.014], rough: 0.5, metal: 0 }

// VICO R: rally bred. Goggle face of the small VICO with two spot lamps on the bonnet edge,
// chopped roof with an air vent, black bolted flares, high ground clearance and mud flaps.
// The strap of the goggles is a white band here.
export default {
  name: 'VICO R',
  class: 'compact',
  lean: true,
  loose: [1, 1, 1.2, 1.15],
  length: 3.88,
  width: 1.74,
  height: 1.41,
  wheelbase: 2.49,
  wheels: { front: { r: 0.338, w: 0.225, x: 0.874 }, rear: { r: 0.338, w: 0.225, x: 0.88 } },
  stations: [-1.52, -1.38, -1.23, -1.06, -0.85, -0.5, -0.08, 0.36, 0.76, 1.02, 1.2, 1.36, 1.48, 1.58],
  center: [[-1.84, 0.815], [-1.65, 0.872], [-1.35, 0.925], [-0.88, 0.972], [0, 0.99], [1.2, 0.985], [1.6, 0.975], [1.82, 0.955]],
  crest: [[-1.66, 0.812], [-1.5, 0.856], [-1.24, 0.885], [-0.9, 0.893], [-0.4, 0.905], [0.3, 0.93], [0.8, 0.957], [1.2, 0.976], [1.5, 0.973], [1.66, 0.96]],
  crestX: [[-1.66, 0.6], [-1.45, 0.67], [-1.2, 0.706], [-0.8, 0.718], [0, 0.735], [0.7, 0.745], [1.2, 0.742], [1.5, 0.7], [1.66, 0.632]],
  wide: [[-1.66, 0.782], [-1.46, 0.845], [-1.24, 0.856], [-0.8, 0.838], [0, 0.834], [0.7, 0.842], [1.24, 0.86], [1.48, 0.85], [1.66, 0.795]],
  waist: [[-0.9, 0], [-0.4, 0.022], [0.3, 0.028], [0.9, 0]],
  sill: [[-1.95, 0.225], [-1.2, 0.205], [0, 0.205], [1.2, 0.225], [1.9, 0.31]],
  arch: { lip: -0.03, gap: 0.05 },
  nose: {
    center: [[0.225, -1.83], [0.31, -1.905], [0.44, -1.935], [0.59, -1.935], [0.73, -1.91], [0.82, -1.82]],
    corner: [[0.69, 0.225, -1.63], [0.738, 0.31, -1.685], [0.757, 0.45, -1.71], [0.745, 0.6, -1.71], [0.7, 0.73, -1.685], [0.6, 0.815, -1.63]],
    bow: 2.2
  },
  tail: {
    center: [[0.32, 1.8], [0.42, 1.87], [0.55, 1.9], [0.71, 1.9], [0.86, 1.885], [0.965, 1.85]],
    corner: [[0.69, 0.3, 1.65], [0.74, 0.42, 1.7], [0.755, 0.57, 1.725], [0.732, 0.73, 1.72], [0.705, 0.865, 1.7], [0.64, 0.965, 1.665]],
    bow: 2.4,
    lip: 0.9
  },
  cabin: {
    front: { base: [-0.86, 0.965], baseCorner: [0.665, -0.53], top: [-0.1, 1.366], topCorner: [0.54, 0.03], bulge: 0.03 },
    rear: { base: [1.75, 0.975], baseCorner: [0.62, 1.54], top: [1.36, 1.3], topCorner: [0.49, 1.2], bulge: 0.03 },
    beltX: [[-0.53, 0.665], [-0.1, 0.71], [0.45, 0.728], [1.0, 0.71], [1.54, 0.62]],
    railX: [[0.03, 0.54], [0.5, 0.57], [1.2, 0.49]],
    railY: [[0.03, 1.328], [0.45, 1.36], [0.85, 1.335], [1.2, 1.262]],
    roofY: [[-0.1, 1.366], [0.35, 1.41], [0.85, 1.386], [1.36, 1.3]],
    bulge: 0.028
  },
  roof: WHITE,
  windows: {
    side: { poly: [[1.04, -0.2], [1.52, -0.2], [1.75, 0.36], [1.63, 0.87], [1.13, 0.9]], round: 0.05 },
    back: { poly: [[2.24, 0.16], [3.76, 0.16], [3.74, 0.86], [2.26, 0.86]], round: 0.08 },
    pillar: [1.45, 0.035],
    belt: 0.014
  },
  sculpt: ({ smooth, lerp, sat }) => (x, y, z, nx) => {
    if (nx < 0.35) return null
    const t = sat((z + 1.5) / 3)
    const door = smooth(-0.86, -0.5, z) * smooth(0.86, 0.45, z)
    return [-smooth(0.3, 0.75, nx) * 0.02 * Math.exp(-(((y - lerp(0.47, 0.54, t)) / 0.12) ** 2)) * door, 0, 0]
  },
  flares: { lip: 0.898, style: 'plastic', profile: [[0.128, 0], [0.122, 0.34], [0.098, 0.68], [0.066, 0.93], [0.03, 1], [0.004, 1], [-0.004, 0.9], [-0.004, 0.2]], from: -12, to: 192 },
  scoops: [
    { z: -1.3, length: 0.42, width: 0.44, height: 0.06, taper: 0.8, rake: 0.05, square: 0.7 },
    { on: 'cabin', z: 0.06, length: 0.36, width: 0.3, height: 0.06, taper: 0.7, rake: 0.03, square: 0.7, style: 'gloss' }
  ],
  front: {
    lights: [
      {
        disc: { at: [0.555, 0.675, -1.8], r: 0.112 },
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
        poly: [[0, 0.72], [0.5, 0.745], [0.64, 0.72], [0.68, 0.64], [0.6, 0.57], [0.4, 0.595], [0, 0.625]],
        depth: 0.01,
        fill: 'gloss',
        round: 0.05,
        elements: [{ type: 'drl', line: [[0.075, 0.675, -1.93], [0.25, 0.675, -1.92], [0.435, 0.675, -1.87]], size: 0.0055, depth: 0.004 }]
      },
      { center: true, poly: [[0, 0.3], [0.44, 0.3], [0.5, 0.36], [0.46, 0.5], [0, 0.515]], depth: 0.08, fill: 'mesh', round: 0.035, slats: 1, slatStyle: 'black', slatSize: 0.009 },
      { poly: [[0.565, 0.31], [0.665, 0.33], [0.695, 0.49], [0.55, 0.5]], depth: 0.06, fill: 'mesh', round: 0.03 }
    ],
    badge: { at: [0, 0.675, -1.93], shapes: VICO.emblem }
  },
  rear: {
    lights: [
      {
        disc: { at: [0.6, 0.79, 1.74], r: 0.092 },
        dir: [-0.4, -0.08, -0.91],
        depth: 0.045,
        elements: [
          { type: 'tail', ring: 0.84, size: 0.0085, depth: 0.008 },
          { type: 'brake', disc: [0.6, 0.79, 1.74], size: 0.034, depth: 0.016, face: true },
          { type: 'amber', ring: 0.58, from: 20, to: 160, size: 0.0045, depth: 0.02 },
          { type: 'reverse', ring: 0.58, from: 200, to: 340, size: 0.0045, depth: 0.02 }
        ]
      }
    ],
    vents: [
      // dark band between the lamps: goggles again, seen from behind
      { center: true, poly: [[0, 0.835], [0.42, 0.835], [0.62, 0.8], [0.62, 0.76], [0.42, 0.72], [0, 0.72]], depth: 0.008, fill: 'gloss', round: 0.03 },
      { center: true, poly: [[0, 0.345], [0.4, 0.345], [0.47, 0.47], [0.4, 0.5], [0, 0.5]], depth: 0.05, fill: 'mesh', round: 0.035 },
      { poly: [[0.575, 0.37], [0.68, 0.375], [0.705, 0.55], [0.56, 0.55]], depth: 0.05, fill: 'mesh', round: 0.03 }
    ],
    plate: [0.605, 1.9, 0],
    badge: { at: [0, 0.778, 1.89], shapes: VICO.emblem },
    wiper: [0, 0.32, 1.03],
    exhaust: [[0, 0.405, 1.885, 0.056]]
  },
  side: { handles: [[0.36, 0.862, 0.165, 0.024, 'black']] },
  gaps: [
    { view: 'side', closed: true, line: [[-0.56, 1.02], [-0.68, 0.84], [-0.72, 0.6], [-0.68, 0.262], [0.38, 0.262], [0.6, 0.42], [0.7, 0.66], [0.66, 1.02]], round: 0.09 },
    { view: 'top', line: [[0, -1.78], [0.28, -1.77], [0.46, -1.72], [0.6, -1.53], [0.655, -1.22], [0.668, -0.54]] },
    { view: 'rear', on: 'all', closed: true, center: true, line: [[0, 0.535], [0.42, 0.535], [0.5, 0.61], [0.5, 0.93], [0.56, 1.06], [0.48, 1.4], [0, 1.4]], round: 0.05 }
  ],
  decals: [{ view: 'side', poly: [[-1.62, 0.655], [-0.8, 0.69], [0.2, 0.725], [1.1, 0.76], [1.62, 0.775], [1.62, 0.83], [1.1, 0.845], [0.2, 0.828], [-0.8, 0.775], [-1.62, 0.7]], round: 0.01, grain: 0.1, style: WHITE }],
  letters: [
    { lines: [...VICO.logo, ...VICO.r.map(l => l.map(p => [p[0] + 4.7, p[1]]))], size: 0.05, weight: 0.21, view: 'side', at: [0.85, 0.748, -0.28], turn: 0.035, style: 'gloss', lods: 1 },
    { lines: VICO.logo, size: 0.036, weight: 0.2, view: 'rear', at: [-0.27, 0.778, 1.86] },
    { lines: VICO.r, size: 0.05, weight: 0.24, view: 'rear', at: [0.27, 0.778, 1.86], style: RED }
  ],
  mirror: { at: [0.715, 0.955, -0.38], style: WHITE, w: 0.18, h: 0.125 },
  cladding: { height: 0.05, style: 'plastic' },
  antenna: [1.0],
  // spot lamps, skid plate, tow hook and mud flaps
  extra: ({ trim, glass, both, lod, M, V, STYLE, lathe, tube, box, grid, dish, snap, surf, lerp, R, F }) => {
    if (lod > 2) return
    const n = V.norm([0.05, 0.02, -1])
    const z = V.mul(n, -1)
    const x = V.norm(V.cross([0, 1, 0], z))
    const at = [0.215, 0.912, -1.785]
    const r = 0.083
    const seg = [28, 12, 8][lod]
    const m = M.basis(n, V.cross(z, x), x, at)
    both(trim, lathe([[-0.07, 0], [-0.066, r * 0.5], [-0.045, r * 0.84], [-0.01, r * 1.02], [0.008, r * 1.04], [0.01, r * 0.94]], seg), STYLE.gloss, m)
    if (lod < 2) {
      const half = { add: (g, st, k) => both(trim, g, st, k) }
      dish(half, V.mad(at, n, 0.004), n, r * 0.9, 0.05, lod)
      both(glass, lathe([[0.006, r * 0.96], [0.013, r * 0.5], [0.014, 0]], seg), STYLE.lens, m)
      both(trim, tube([snap(surf, [0.215, 0.8, -1.72]).p, [0.215, 0.82, -1.73]], 0.014, 6), STYLE.black)
      trim.add(tube([[0.37, 0.285, -1.84], [0.37, 0.285, -1.945], [0.37, 0.255, -1.968], [0.37, 0.222, -1.945], [0.37, 0.215, -1.82]], 0.008, lod ? 4 : 7), RED)
    }
    trim.add(grid(6, 3, (u, v) => {
      const a = u * 2 - 1
      return [a * lerp(0.34, 0.42, v), lerp(0.262, 0.17, v ** 0.8), lerp(-1.872 + 0.06 * a * a, -1.5, v)]
    }), STYLE.satin)
    for (const [zw, w] of [[F, 0.79], [R, 0.795]]) both(trim, box(0.23, 0.2, 0.01, 0, 1), WHITE, M.mul(M.t(w, 0.2, zw + 0.405), M.rx(-0.12)))
  },
  spoilers: [
    { kind: 'roof', out: 0.17, lap: 0.12, kick: 0.02, thick: 0.026, width: 1.02, drop: 0.045, style: 'gloss' },
    { kind: 'hatch', rise: 0.1, out: 0.13, chord: 0.2, span: 1.24, plate: 0.13, angle: 0.16, style: 'gloss', base: { out: 0.09, lap: 0.1, kick: -0.01, thick: 0.02, width: 0.98, style: 'gloss' } },
    { kind: 'hatch', rise: 0.19, out: 0.17, chord: 0.27, span: 1.5, plate: 0.25, angle: 0.2, style: 'carbon', base: { out: 0.15, lap: 0.12, kick: 0.015, thick: 0.024, width: 1.02, style: 'gloss' } }
  ],
  brakes: { caliper: [0.55, 0.02, 0.02] },
  rims: [
    { style: 'rally', finish: 'white' },
    { style: 'split5', finish: 'gold' },
    { style: 'dial', finish: 'graphite', accent: 'polished' }
  ],
  interior: { floor: 0.35, seatZ: 0.2, dashZ: -0.5, zRear: 1.3, cage: true, accent: [0.4, 0.02, 0.02], insert: [0.26, 0.4, 0.05], accentLight: [0.5, 0.75, 0.08] }
}
