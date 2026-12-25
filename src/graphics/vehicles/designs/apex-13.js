import { archPanel, dashShelf, deckTray, lampBlock, lightBar, mudFlaps, skidPlate, spareWheel, towHook, wishbones } from '../parts-offroad.js'
import { TORN } from './brands-offroad.js'

const CLAD = { color: [0.026, 0.026, 0.028], rough: 0.7, metal: 0 }
const DARK = { color: [0.03, 0.031, 0.034], rough: 0.42, metal: 0.1 }
const WHITE = { color: [0.76, 0.76, 0.73], rough: 0.36, metal: 0 }

// TORN RS: desert raid coupe. A narrow hull between four wings that stand clear of it on long
// suspension; the tear of the brand runs right through the car: one half of every lamp sits in
// the hull, the other half in the wing. The spare wheel lies visible under the deck glass.
export default {
  name: 'TORN RS',
  class: 'offroad',
  lean: true,
  loose: [1.4, 1.2, 1.3, 1.4],
  length: 4.4,
  width: 1.66,
  height: 1.53,
  wheelbase: 2.95,
  wheels: { front: { r: 0.42, w: 0.31, x: 1.01, rim: 0.245 }, rear: { r: 0.42, w: 0.31, x: 1.01, rim: 0.245 } },
  stations: [-1.86, -1.7, -1.5, -1.25, -0.95, -0.55, -0.1, 0.4, 0.85, 1.2, 1.5, 1.72, 1.86, 1.97],
  center: [[-2.1, 0.95], [-1.9, 0.985], [-1.475, 1.03], [-1.0, 1.065], [0, 1.08], [1.0, 1.1], [1.8, 1.09], [2.15, 1.06]],
  crest: [[-2.0, 0.935], [-1.8, 0.955], [-1.4, 0.99], [-0.9, 1.02], [0, 1.035], [1.0, 1.055], [1.7, 1.06], [2.05, 1.045]],
  crestX: [[-2.0, 0.56], [-1.7, 0.625], [-1.2, 0.665], [-0.7, 0.72], [0, 0.745], [0.8, 0.735], [1.3, 0.7], [1.8, 0.665], [2.05, 0.63]],
  wide: [[-2.0, 0.665], [-1.7, 0.72], [-1.2, 0.755], [-0.7, 0.8], [0, 0.83], [0.7, 0.825], [1.2, 0.785], [1.7, 0.755], [2.05, 0.705]],
  waist: [[-1, 0], [-0.5, 0.03], [0.4, 0.04], [0.9, 0]],
  sill: [[-2.2, 0.55], [-1.6, 0.47], [-1.0, 0.42], [0, 0.41], [1.0, 0.42], [1.6, 0.5], [2.2, 0.6]],
  shoulderCrease: 0.8,
  arch: { lip: -0.255, gap: 0.1, spread: 0.1 },
  nose: {
    center: [[0.56, -2.08], [0.645, -2.17], [0.75, -2.2], [0.85, -2.185], [0.915, -2.13], [0.955, -2.03]],
    corner: [[0.58, 0.55, -1.97], [0.645, 0.64, -2.05], [0.665, 0.75, -2.075], [0.65, 0.85, -2.06], [0.615, 0.91, -2.01], [0.555, 0.94, -1.93]],
    bow: 2.6
  },
  tail: {
    center: [[0.6, 2.06], [0.69, 2.16], [0.8, 2.2], [0.92, 2.2], [1.0, 2.185], [1.055, 2.15]],
    corner: [[0.62, 0.6, 1.94], [0.685, 0.69, 2.03], [0.705, 0.8, 2.06], [0.7, 0.92, 2.06], [0.68, 1.0, 2.045], [0.635, 1.045, 2.01]],
    bow: 2.8,
    lip: 1
  },
  cabin: {
    front: { base: [-1.0, 1.065], baseCorner: [0.69, -0.68], top: [-0.42, 1.49], topCorner: [0.56, -0.25], bulge: 0.03 },
    rear: { base: [1.86, 1.09], baseCorner: [0.605, 1.62], top: [0.62, 1.49], topCorner: [0.53, 0.5], bulge: 0.05 },
    beltX: [[-0.68, 0.69], [-0.2, 0.735], [0.4, 0.74], [1.0, 0.7], [1.62, 0.605]],
    railX: [[-0.25, 0.56], [0.1, 0.585], [0.5, 0.55]],
    railY: [[-0.25, 1.445], [0.1, 1.48], [0.5, 1.45]],
    roofY: [[-0.42, 1.49], [0.05, 1.53], [0.62, 1.49]],
    bulge: 0.02
  },
  roof: DARK,
  windows: {
    side: { poly: [[1.05, -0.2], [1.42, -0.2], [1.47, 0.34], [1.52, 0.18], [1.72, 0.18], [1.67, 0.6], [1.55, 0.86], [1.11, 0.88]], round: 0.03 },
    back: { poly: [[2.15, 0.06], [3.85, 0.06], [3.8, 0.92], [2.2, 0.92]], round: 0.08 },
    pillar: [1.44, 0.04],
    belt: 0.014,
    alpha: 0.3
  },
  sculpt: ({ smooth }) => (x, y, z, nx, ny) => {
    // raised spine on the bonnet
    if (ny > 0.55 && z < -0.9) return [0, 0.028 * smooth(0.3, 0.24, x) * smooth(-2.02, -1.85, z), 0]
    return null
  },
  front: {
    lights: [
      {
        points: [[0.43, 0.8, -2.16], [0.432, 0.888, -2.13], [0.6, 0.888, -2.05], [0.572, 0.8, -2.1]],
        dir: [-0.2, -0.04, 0.98],
        depth: 0.055,
        round: 0.012,
        lamps: [[0.5, 0.838, -2.12, 0.03]],
        drl: [[[0.446, 0.873, -2.14], [0.578, 0.873, -2.07], [0.56, 0.811, -2.1]]],
        sharp: true,
        drlSize: 0.0068
      }
    ],
    vents: [
      { center: true, poly: [[0, 0.878], [0.4, 0.878], [0.4, 0.806], [0, 0.806]], depth: 0.05, fill: 'mesh', round: 0.016 },
      { center: true, poly: [[0, 0.74], [0.5, 0.74], [0.54, 0.66], [0.46, 0.605], [0, 0.605]], depth: 0.08, fill: 'mesh', round: 0.025, slats: 1, slatStyle: 'black', slatSize: 0.01 }
    ],
    badge: { at: [0, 0.842, -2.19], shapes: TORN.emblem, size: 0.8, lift: 0.006 }
  },
  rear: {
    lights: [
      {
        poly: [[0.45, 0.895], [0.6, 0.895], [0.628, 0.99], [0.45, 0.99]],
        round: 0.012,
        depth: 0.04,
        elements: [
          { type: 'tail', line: [[0.462, 0.976, 2.14], [0.61, 0.976, 2.09], [0.588, 0.907, 2.1]], size: 0.0075, depth: 0.008, sharp: true },
          { type: 'brake', line: [[0.475, 0.938, 2.14], [0.572, 0.938, 2.11]], size: 0.013, depth: 0.016 }
        ]
      }
    ],
    vents: [
      { center: true, poly: [[0, 0.985], [0.42, 0.985], [0.42, 0.9], [0, 0.9]], depth: 0.04, fill: 'honey', round: 0.016 },
      { center: true, poly: [[0, 0.655], [0.44, 0.655], [0.5, 0.82], [0.44, 0.85], [0.3, 0.8], [0, 0.8]], depth: 0.05, fill: 'mesh', round: 0.02, elements: [{ type: 'reverse', line: [[0.34, 0.69, 2.15], [0.44, 0.69, 2.13]], size: 0.011, depth: 0.012 }] }
    ],
    plate: [0.73, 2.21, 0],
    badge: { at: [0, 0.945, 2.2], shapes: TORN.emblem, lift: 0.006 },
    exhaust: [[0.815, 0.53, 0.6, 0.044, 'side'], [0.815, 0.53, 0.72, 0.044, 'side']]
  },
  side: {
    handles: [[0.24, 0.935, 0.15, 0.026, 'black']],
    vents: [{ poly: [[0.5, 0.72], [0.74, 0.74], [0.78, 0.96], [0.62, 0.95], [0.58, 0.86], [0.52, 0.85]], depth: 0.07, fill: 'mesh', round: 0.02, dir: [-0.8, 0, 0.6] }]
  },
  top: {
    // radiator outlets beside the spine
    vents: [{ poly: [[0.33, -1.7], [0.5, -1.66], [0.53, -1.4], [0.5, -1.28], [0.35, -1.3]], depth: 0.05, fill: 'mesh', round: 0.03, slats: 3, slatStyle: 'black', slatSize: 0.012 }]
  },
  gaps: [
    { view: 'side', closed: true, line: [[-0.68, 1.1], [-0.74, 0.9], [-0.74, 0.56], [0.36, 0.56], [0.45, 0.7], [0.45, 1.1]], round: 0.06 },
    { view: 'top', line: [[0, -1.98], [0.3, -1.97], [0.5, -1.9], [0.58, -1.7], [0.63, -1.2], [0.69, -0.76]] },
    { view: 'rear', line: [[0, 1.02], [0.45, 1.02], [0.66, 1.015]] }
  ],
  letters: [
    { lines: TORN.logo, size: 0.075, weight: 0.24, view: 'side', at: [0.82, 0.66, 0.02], style: WHITE },
    { lines: TORN.rs, size: 0.075, weight: 0.24, view: 'side', at: [0.82, 0.66, -0.36], style: WHITE }
  ],
  mirror: { at: [0.72, 1.075, -0.56], style: 'black', w: 0.16, h: 0.13 },
  cladding: { height: [[-2.1, 0.05], [-0.8, 0.08], [0.8, 0.08], [2.1, 0.05]], style: CLAD },
  extra: h => {
    const { trim, both, tube, STYLE, lod, s } = h
    const [f, r] = h.axles
    const wing = { base: 0.845, round: 0.07, lip: y => 1.026 - 0.03 * h.smooth(0.75, 1.04, y), outer: [[0, 0], [0, 0.86], [0.022, 1]], inner: [[0.014, 1], [0.002, 0.93], [0, 0]] }
    archPanel(h, f, { ...wing, outline: [[-0.7, 0.2], [-0.68, 0.64], [-0.47, 1.0], [-0.02, 1.04], [0.02, 1.01], [0.42, 1.0], [0.66, 0.68], [0.7, 0.2]], foot: [0.62, 0.42] })
    archPanel(h, r, { ...wing, outline: [[-0.7, 0.2], [-0.66, 0.68], [-0.42, 1.03], [-0.02, 1.05], [0.02, 1.02], [0.46, 1.01], [0.68, 0.68], [0.7, 0.2]], foot: [0.42, 0.62] })
    if (lod < 2) for (const a of [f, r]) for (const dz of [-0.3, 0.3]) both(trim, tube([[0.7, 0.93, a.z + dz], [0.88, 0.955, a.z + dz]], 0.018, lod ? 4 : 6), STYLE.black)
    lampBlock(h, { at: [0.935, 0.79, -2.085], size: [0.15, 0.1, 0.12], beam: [0.012, 0.004, 0.03], lines: [['drl', [[-0.058, 0.036], [-0.066, -0.037], [0.06, -0.037]], 0.0068], ['amber', [[-0.02, 0.04], [0.058, 0.04]], 0.005]] })
    lampBlock(h, { at: [0.935, 0.88, 2.09], size: [0.15, 0.1, 0.12], face: 1, lines: [['tail', [[-0.058, 0.036], [-0.066, -0.037], [0.06, -0.037]], 0.0075], ['brake', [[-0.03, 0], [0.05, 0]], 0.012], ['amber', [[-0.02, 0.034], [0.058, 0.034]], 0.007]] })
    for (const a of [f, r]) wishbones(h, a, { top: 0.93 })
    lightBar(h, { at: [1.545, -0.5], half: 0.44, height: 0.075, deep: 0.12, cells: 6, shift: 0.012, slant: 0.03, bow: 0.05 })
    deckTray(h, { z: [0.72, 1.8], y: [0.8, 0.8], half: z => h.lerp(0.66, 0.56, (z - 0.72) / 1.08), rim: z => 1.05 })
    spareWheel(h, { at: [0, 0.975, 1.22], n: [0, 1, 0.12], spec: { r: 0.4, w: 0.28, rim: 0.245, style: 'petal', finish: 'white' } })
    dashShelf(h, -0.66)
    skidPlate(h, { path: [[0.6, -2.19], [0.53, -2.13], [0.45, -1.95], [0.41, -1.6]], half: [0.44, 0.5], bow: 0.08, ribs: 5 })
    mudFlaps(h, { x: 0.86, w: 0.3, y: [0.2, 0.5], tilt: -0.05, front: false, text: { lines: TORN.logo, size: 0.05, style: 'satin' } })
    for (const x of [-0.34, 0.34]) towHook(h, { x, y: 0.6, z: -2.17 })
    towHook(h, { x: 0, y: 0.6, z: 2.17, dir: 1 })
  },
  spoilers: [
    { kind: 'bridge', half: 0.62, rise: 0.06, chord: 0.2, z: 2.06, angle: 0.16, style: 'black' },
    { kind: 'blade', span: 1.3, chord: 0.24, y: 1.2, z: 2.08, angle: 0.18 },
    { kind: 'wing', span: 1.6, chord: 0.3, y: 1.42, z: 2.06, angle: 0.16 }
  ],
  brakes: { caliper: [0.5, 0.02, 0.02] },
  rims: [
    { style: 'petal', finish: 'white' },
    { style: 'bolt', finish: 'black' },
    { style: 'forged', finish: 'gold' }
  ],
  interior: { floor: 0.55, seatZ: 0.05, dashZ: -0.66, zRear: 0.62, shelf: 0.72, cage: true, accent: [0.5, 0.16, 0.02], insert: [0.12, 0.12, 0.13] }
}
