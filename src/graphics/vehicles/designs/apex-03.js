import { patch } from '../parts.js'
import { archPanel, axleBeam, dashShelf, lightBar, mudFlaps, rockRails, roofRack, skidPlate, snorkel, spareWheel, towHook } from '../parts-offroad.js'
import { TORN } from './brands-offroad.js'

const CLAD = { color: [0.026, 0.026, 0.028], rough: 0.7, metal: 0 }
const INK = { color: [0.66, 0.66, 0.64], rough: 0.4, metal: 0 }
const ROOF = { color: [0.03, 0.031, 0.034], rough: 0.42, metal: 0.1 }
// line along the flank, broken at the door
const LINE = [
  [[-0.7, 0.868], [-0.055, 0.868], [-0.03, 0.898], [-0.7, 0.898]],
  [[-0.028, 0.908], [0.7, 0.908], [0.7, 0.938], [-0.003, 0.938]]
]

// TORN 4: short, tall and square shouldered. Everything carries the tear of the brand: lamps are
// one block ripped in two halves that slipped apart, with light on the torn edges; the light bar,
// the window line and the wheel arch cladding make the same step.
export default {
  name: 'TORN 4',
  class: 'offroad',
  lean: true,
  loose: [1.2, 1.25, 1.3, 1.6],
  length: 3.84,
  width: 1.72,
  height: 1.75,
  wheelbase: 2.45,
  wheels: { front: { r: 0.395, w: 0.27, x: 0.912, rim: 0.245 }, rear: { r: 0.395, w: 0.27, x: 0.912, rim: 0.245 } },
  stations: [-1.68, -1.54, -1.34, -1.1, -0.82, -0.45, -0.02, 0.42, 0.8, 1.08, 1.32, 1.52, 1.64, 1.73],
  center: [[-1.9, 1.1], [-1.7, 1.135], [-1.2, 1.165], [-0.6, 1.185], [0, 1.18], [1.9, 1.18]],
  crest: [[-1.85, 1.08], [-1.6, 1.112], [-1.2, 1.128], [-0.6, 1.138], [0.5, 1.14], [1.85, 1.14]],
  crestX: [[-1.85, 0.705], [-1.5, 0.752], [-0.6, 0.768], [1.4, 0.768], [1.85, 0.715]],
  wide: [[-1.85, 0.805], [-1.6, 0.848], [-1.2, 0.858], [0, 0.855], [1.3, 0.858], [1.6, 0.85], [1.85, 0.81]],
  sill: [[-1.95, 0.6], [-1.62, 0.6], [-1.2, 0.5], [-0.7, 0.465], [0.7, 0.465], [1.2, 0.5], [1.62, 0.59], [1.95, 0.59]],
  profile: [-0.03, -0.012, 0, 0, -0.008],
  shoulderCrease: [[-1.9, 1.2], [-0.8, 1.2], [-0.4, 0.6], [1.9, 0.6]],
  arch: { lip: -0.056, gap: 0.068, spread: 0.12 },
  nose: {
    center: [[0.585, -1.82], [0.665, -1.905], [0.79, -1.925], [0.93, -1.92], [1.035, -1.905], [1.105, -1.86]],
    corner: [[0.72, 0.6, -1.66], [0.79, 0.67, -1.74], [0.812, 0.79, -1.765], [0.805, 0.93, -1.76], [0.78, 1.035, -1.745], [0.705, 1.09, -1.7]],
    bow: 3.2
  },
  tail: {
    center: [[0.58, 1.81], [0.665, 1.895], [0.81, 1.92], [0.97, 1.92], [1.09, 1.91], [1.15, 1.88]],
    corner: [[0.72, 0.59, 1.68], [0.79, 0.67, 1.76], [0.815, 0.81, 1.79], [0.81, 0.97, 1.79], [0.785, 1.085, 1.78], [0.715, 1.14, 1.75]],
    bow: 3.6,
    lip: 0.6
  },
  cabin: {
    front: { base: [-0.76, 1.175], baseCorner: [0.715, -0.52], top: [-0.45, 1.69], topCorner: [0.632, -0.28], bulge: 0.02 },
    rear: { base: [1.86, 1.175], baseCorner: [0.7, 1.68], top: [1.76, 1.66], topCorner: [0.62, 1.58], bulge: 0.02 },
    beltX: [[-0.52, 0.715], [0, 0.752], [0.6, 0.76], [1.2, 0.752], [1.68, 0.7]],
    railX: [[-0.28, 0.632], [0.4, 0.66], [1.1, 0.658], [1.58, 0.62]],
    railY: [[-0.28, 1.65], [0.3, 1.69], [1.0, 1.69], [1.58, 1.645]],
    roofY: [[-0.45, 1.69], [0.2, 1.745], [1.0, 1.75], [1.76, 1.66]],
    bulge: 0.012
  },
  roof: ROOF,
  windows: {
    // the sill of the rear window tears off and climbs
    side: { poly: [[1.035, -0.2], [1.5, -0.2], [1.55, 0.36], [1.6, 0.22], [1.9, 0.22], [1.88, 0.84], [1.09, 0.87]], round: 0.035 },
    back: { poly: [[2.2, 0.16], [3.8, 0.16], [3.78, 0.86], [2.22, 0.86]], round: 0.1 },
    pillar: [1.5, 0.045],
    belt: 0.016
  },
  sculpt: ({ smooth }) => (x, y, z, nx, ny, nz) => {
    // plateau on the bonnet, bumpers step out below the lamps
    if (ny > 0.6 && z < -0.7) return [0, 0.02 * smooth(0.52, 0.46, x) * smooth(-1.86, -1.74, z), 0]
    const low = smooth(0.835, 0.79, y)
    return [0.075 * low * smooth(1.4, 1.56, Math.abs(z)) * smooth(0.5, 0.8, x), 0, (z < 0 ? -0.05 : 0.04) * low * smooth(0.45, 0.7, Math.abs(nz))]
  },
  front: {
    lights: [
      {
        points: [[0.445, 0.9, -1.9], [0.447, 1.032, -1.9], [0.618, 1.032, -1.84], [0.588, 0.9, -1.85]],
        dir: [-0.14, -0.02, 0.99],
        depth: 0.06,
        round: 0.016,
        lamps: [[0.522, 0.955, -1.88, 0.039]],
        drl: [[[0.464, 1.013, -1.89], [0.597, 1.013, -1.85], [0.575, 0.917, -1.86]]],
        sharp: true,
        drlSize: 0.0075
      },
      {
        points: [[0.612, 0.856, -1.84], [0.642, 0.988, -1.83], [0.772, 0.988, -1.77], [0.782, 0.856, -1.77]],
        dir: [-0.3, -0.02, 0.95],
        depth: 0.06,
        round: 0.016,
        lamps: [[0.71, 0.936, -1.8, 0.039]],
        drl: [[[0.654, 0.971, -1.83], [0.632, 0.875, -1.84], [0.764, 0.875, -1.78]]],
        amber: [[[0.69, 0.975, -1.81], [0.756, 0.975, -1.78]]],
        sharp: true,
        drlSize: 0.0075
      }
    ],
    vents: [
      { center: true, poly: [[0, 1.012], [0.415, 1.012], [0.415, 0.905], [0, 0.905]], depth: 0.055, fill: 'mesh', round: 0.02 },
      { center: true, poly: [[0, 0.745], [0.4, 0.745], [0.44, 0.665], [0, 0.665]], depth: 0.06, fill: 'mesh', round: 0.02, slats: 1, slatStyle: 'black', slatSize: 0.009, lods: 2 },
      { poly: [[0.53, 0.665], [0.7, 0.68], [0.71, 0.765], [0.52, 0.765]], depth: 0.045, fill: 'black', round: 0.02, lamps: [[0.612, 0.717, -1.87, 0.03, 'bowl']], lampDepth: 0.012, lods: 2 }
    ],
    badge: { at: [0, 0.952, -1.92], shapes: TORN.emblem, lift: 0.008 }
  },
  rear: {
    lights: [
      {
        poly: [[0.672, 0.992], [0.79, 1.022], [0.788, 1.115], [0.67, 1.115]],
        round: 0.014,
        depth: 0.04,
        elements: [
          { type: 'tail', line: [[0.685, 1.1, 1.86], [0.685, 1.012, 1.86], [0.775, 1.035, 1.8]], size: 0.0075, depth: 0.008, sharp: true },
          { type: 'amber', line: [[0.715, 1.085, 1.84], [0.77, 1.085, 1.8]], size: 0.011, depth: 0.016 }
        ]
      },
      {
        poly: [[0.645, 0.845], [0.765, 0.845], [0.768, 0.995], [0.647, 0.965]],
        round: 0.014,
        depth: 0.04,
        elements: [
          { type: 'tail', line: [[0.66, 0.95, 1.87], [0.752, 0.973, 1.82], [0.752, 0.862, 1.82]], size: 0.0075, depth: 0.008, sharp: true },
          { type: 'brake', line: [[0.668, 0.918, 1.87], [0.728, 0.928, 1.84]], size: 0.013, depth: 0.016 },
          { type: 'reverse', line: [[0.668, 0.872, 1.87], [0.728, 0.872, 1.84]], size: 0.01, depth: 0.016 }
        ]
      }
    ],
    vents: [],
    plate: [0.632, 1.94, 0],
    exhaust: [[-0.55, 0.52, 1.84, 0.034]]
  },
  // heat vents in the bonnet, torn like the lamps
  top: {
    vents: [
      { poly: [[0.47, -1.12], [0.52, -1.12], [0.535, -0.96], [0.485, -0.99]], depth: 0.025, fill: 'gap', round: 0.006, minor: true, lods: 1 },
      { poly: [[0.51, -0.965], [0.56, -0.935], [0.575, -0.8], [0.525, -0.8]], depth: 0.025, fill: 'gap', round: 0.006, minor: true, lods: 1 }
    ]
  },
  side: { handles: [[0.36, 1.035, 0.17, 0.028, 'black']] },
  gaps: [
    { view: 'side', closed: true, line: [[-0.5, 1.2], [-0.55, 1.05], [-0.56, 0.7], [-0.54, 0.56], [0.52, 0.56], [0.56, 0.7], [0.56, 1.2]], round: 0.05 },
    // clamshell bonnet: the shut line runs around the wing below the shoulder
    { view: 'side', line: [[-0.56, 1.066], [-1.2, 1.062], [-1.7, 1.053]], where: (x, y, z) => z < -0.55 },
    { view: 'front', line: [[0, 1.062], [0.5, 1.062], [0.72, 1.056]], where: (x, y, z) => z < -1.6 },
    { view: 'rear', on: 'all', closed: true, center: true, line: [[0, 0.8], [0.57, 0.8], [0.61, 0.84], [0.615, 1.2], [0.575, 1.71], [0, 1.71]], round: 0.04 }
  ],
  decals: [
    ...LINE.map(poly => ({ view: 'side', poly, round: 0.002, style: ROOF, grain: 0.1, lods: 0 })),
    { view: 'front', center: true, poly: [[0, 1.046], [0.635, 1.046], [0.655, 1.002], [0.8, 1.002], [0.81, 0.842], [0.604, 0.842], [0.582, 0.886], [0, 0.886]], round: 0.012, style: 'gloss', grain: 0.09 }
  ],
  letters: [
    { lines: TORN.logo, size: 0.07, weight: 0.24, view: 'side', at: [0.86, 0.655, 0.1], style: INK },
    { lines: TORN.four, size: 0.07, weight: 0.24, view: 'side', at: [0.86, 0.655, -0.2], style: INK },
    { lines: TORN.logo, size: 0.045, weight: 0.24, view: 'rear', at: [-0.42, 0.87, 1.92] },
    { lines: TORN.four, size: 0.045, weight: 0.24, view: 'rear', at: [0.52, 0.87, 1.92] }
  ],
  mirror: { at: [0.75, 1.17, -0.4], style: 'black', w: 0.17, h: 0.19 },
  cladding: { height: [[-1.9, 0.24], [-1.62, 0.24], [-1.4, 0.14], [-0.7, 0.12], [0.7, 0.12], [1.4, 0.14], [1.62, 0.22], [1.9, 0.22]], style: CLAD },
  *extra(h) {
    const { trim, STYLE, M, box, lod } = h
    const [f, r] = h.axles
    const arch = { round: 0.05, lip: y => 0.952 - 0.022 * h.smooth(0.7, 0.98, y), style: CLAD }
    archPanel(h, f, { ...arch, outline: [[-0.62, 0.2], [-0.58, 0.72], [-0.38, 0.972], [-0.02, 0.972], [0.02, 0.94], [0.36, 0.94], [0.58, 0.7], [0.65, 0.2]], foot: [0.62, 0.5] })
    yield
    archPanel(h, r, { ...arch, outline: [[-0.65, 0.2], [-0.58, 0.7], [-0.38, 0.972], [-0.02, 0.972], [0.02, 0.94], [0.36, 0.94], [0.56, 0.72], [0.6, 0.2]], foot: [0.5, 0.61] })
    yield
    if (lod === 1 || lod === 2) for (const poly of LINE) h.both(trim, patch(poly, h.surf, 'side', { step: 0.35 }), ROOF)
    yield
    dashShelf(h, -0.43)
    axleBeam(h, f, { diff: 0.14, arm: 0.62, top: 0.8 })
    axleBeam(h, r, { diff: 0, arm: -0.62, top: 0.8 })
    yield
    const y = roofRack(h, { z: [-0.22, 1.5], half: 0.56, lift: 0.03, rail: 0.06, slats: 8 })
    lightBar(h, { at: [y + 0.05, -0.305], half: 0.5, height: 0.08, cells: 6, shift: 0.013, slant: 0.03 })
    yield
    spareWheel(h, { at: [0, 1.085, 2.055], spec: { r: 0.375, w: 0.25, rim: 0.245, style: 'bolt', finish: 'graphite' } })
    if (lod < 2) trim.add(box(0.2, 0.2, 0.12, 0, 1), STYLE.black, M.t(0, 1.07, 1.93))
    yield
    snorkel(h, { path: [[0.84, 1.03, -0.78], [0.855, 1.1, -0.74], [0.85, 1.22, -0.64], [0.79, 1.48, -0.45], [0.752, 1.68, -0.32], [0.748, 1.75, -0.29]] })
    rockRails(h, { x: 0.87, y: 0.44, z: [-0.62, 0.62] })
    skidPlate(h, { path: [[0.635, -1.93], [0.57, -1.89], [0.48, -1.7], [0.44, -1.45]], half: [0.36, 0.42], bow: 0.05, ribs: 5 })
    yield
    mudFlaps(h, { x: 0.79, w: 0.25, y: [0.22, 0.5], tilt: -0.05, text: { lines: TORN.logo, size: 0.045, style: 'satin' } })
    for (const x of [-0.3, 0.3]) towHook(h, { x, y: 0.64, z: -1.93 })
  },
  spoilers: [
    { kind: 'roof', out: 0.09, lap: 0.08, kick: 0, thick: 0.022, width: 0.98, drop: 0.03, style: 'black' },
    { kind: 'roof', out: 0.2, lap: 0.12, kick: 0.03, thick: 0.03, width: 1.04, drop: 0.06 },
    { kind: 'hatch', rise: 0.15, out: 0.12, chord: 0.24, span: 1.3, plate: 0.2, angle: 0.16, style: 'carbon', base: { out: 0.09, lap: 0.1, kick: 0, thick: 0.022, width: 0.98, style: 'black' } }
  ],
  brakes: { caliper: [0.5, 0.02, 0.02] },
  rims: [
    { style: 'bolt', finish: 'graphite', accent: 'dark' },
    { style: 'hexa', finish: 'white' },
    { style: 'rally', finish: 'bronze' }
  ],
  interior: { floor: 0.64, seatZ: 0.26, dashZ: -0.43, zRear: 1.45, rear: true, accent: [0.05, 0.16, 0.42], insert: [0.09, 0.1, 0.12] }
}
