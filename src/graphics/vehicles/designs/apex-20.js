import { inlay } from '../parts-hyper.js'
import { archPanel, dashShelf, mudFlaps, skidPlate, towHook } from '../parts-offroad.js'
import { RIDGE, SENDA } from './brands-offroad.js'

const CLAD = { color: [0.03, 0.031, 0.032], rough: 0.68, metal: 0 }
const MOSS = [0.34, 0.4, 0.1]
const INK = { color: [0.02, 0.021, 0.023], rough: 0.4, metal: 0 }
/** The skyline of the brand between two points of a view: base height, height of the summit. */
const ridge = (x0, x1, y, h, z) => RIDGE.map(([t, k]) => [x0 + (x1 - x0) * t, y + h * k, z(x0 + (x1 - x0) * t)])
const nose = x => -2.33 + 0.26 * (x / 0.85) ** 2.5
const stern = x => 2.28 - 0.2 * (x / 0.85) ** 2.6

// SENDA X: long distance wagon for the trail. A smooth pebble on tall wheels, terraced like the
// contour lines of a map; the skyline of a mountain range is drawn in light across nose and tail.
export default {
  name: 'SENDA X',
  class: 'offroad',
  lean: true,
  loose: [1.3, 1.3, 1.3, 1.8],
  length: 4.6,
  width: 1.88,
  height: 1.66,
  wheelbase: 2.86,
  wheels: { front: { r: 0.385, w: 0.265, x: 0.95, rim: 0.25 }, rear: { r: 0.385, w: 0.265, x: 0.95, rim: 0.25 } },
  stations: [-1.98, -1.82, -1.62, -1.43, -1.2, -0.92, -0.55, -0.12, 0.35, 0.8, 1.15, 1.43, 1.66, 1.86, 2.02],
  rows: [0, 0.16, 0.42, 0.7, 0.87, 1],
  crease: { row: 3, sharp: 1.1 },
  line: [[-2.1, 0.8], [-1.43, 0.87], [-0.6, 0.86], [0.4, 0.88], [1.43, 0.97], [2.1, 0.99]],
  profile: [-0.045, -0.03, -0.022, 0.004, -0.03],
  center: [[-2.2, 0.96], [-1.9, 1.02], [-1.43, 1.065], [-1.0, 1.085], [0, 1.1], [1.2, 1.12], [2.2, 1.12]],
  crest: [[-2.1, 0.93], [-1.85, 0.985], [-1.43, 1.035], [-1.0, 1.035], [-0.4, 1.03], [0.5, 1.045], [1.43, 1.085], [2.1, 1.08]],
  crestX: [[-2.1, 0.66], [-1.8, 0.745], [-1.43, 0.785], [-0.6, 0.79], [0.6, 0.795], [1.43, 0.79], [1.8, 0.765], [2.1, 0.7]],
  wide: [[-2.1, 0.8], [-1.8, 0.885], [-1.43, 0.93], [-0.9, 0.915], [0, 0.905], [0.9, 0.92], [1.43, 0.935], [1.8, 0.9], [2.1, 0.82]],
  waist: [[-1.0, 0], [-0.5, 0.02], [0.4, 0.026], [1.0, 0]],
  sill: [[-2.3, 0.44], [-1.9, 0.42], [-1.0, 0.36], [1.0, 0.36], [1.8, 0.43], [2.25, 0.48]],
  valley: [[-2.1, 0], [-1.7, 0.014], [-1.2, 0.018], [-0.8, 0]],
  shoulderCrease: 0.3,
  arch: { lip: -0.03, gap: 0.062, spread: 0.12 },
  nose: {
    center: [[0.43, -2.2], [0.53, -2.29], [0.69, -2.33], [0.83, -2.325], [0.925, -2.29], [0.98, -2.17]],
    corner: [[0.76, 0.43, -1.97], [0.83, 0.53, -2.04], [0.86, 0.69, -2.07], [0.85, 0.82, -2.065], [0.79, 0.91, -2.04], [0.68, 0.955, -1.97]],
    bow: 2.5,
    lip: 0.2
  },
  tail: {
    center: [[0.47, 2.16], [0.58, 2.24], [0.75, 2.275], [0.93, 2.28], [1.06, 2.26], [1.12, 2.21]],
    corner: [[0.76, 0.46, 1.99], [0.83, 0.57, 2.06], [0.86, 0.75, 2.085], [0.855, 0.93, 2.085], [0.82, 1.04, 2.07], [0.73, 1.095, 2.03]],
    bow: 2.6,
    lip: 0.6
  },
  cabin: {
    front: { base: [-1.14, 1.075], baseCorner: [0.715, -0.76], top: [-0.3, 1.6], topCorner: [0.59, -0.06], bulge: 0.034 },
    rear: { base: [2.12, 1.12], baseCorner: [0.675, 1.86], top: [1.6, 1.575], topCorner: [0.555, 1.44], bulge: 0.034 },
    beltX: [[-0.76, 0.715], [-0.2, 0.765], [0.7, 0.775], [1.4, 0.74], [1.86, 0.675]],
    railX: [[-0.06, 0.59], [0.5, 0.62], [1.0, 0.61], [1.44, 0.555]],
    railY: [[-0.06, 1.555], [0.5, 1.612], [1.0, 1.598], [1.44, 1.53]],
    roofY: [[-0.3, 1.6], [0.2, 1.652], [0.8, 1.655], [1.6, 1.575]],
    bulge: 0.024
  },
  roof: 'glass',
  windows: {
    side: { poly: [[1.026, -0.2], [1.95, -0.2], [1.9, 0.42], [1.76, 0.88], [1.07, 0.91]], round: 0.05 },
    back: { poly: [[2.12, 0.1], [3.88, 0.1], [3.84, 0.9], [2.16, 0.9]], round: 0.08 },
    pillar: [[1.38, 0.03], [1.74, 0.026]],
    belt: 0.012,
    alpha: 0.36
  },
  sculpt: ({ smooth }) => (x, y, z, nx, ny) => {
    let dx = 0
    let dy = 0
    // terraces of a map run along the flank
    if (nx > 0.5) for (const [h, d] of [[0.745, 0.014], [0.63, 0.012]]) dx -= d * smooth(h + 0.012 + z * 0.018, h - 0.012 + z * 0.018, y) * smooth(-1.05, -0.8, z) * smooth(1.05, 0.8, z)
    // raised middle of the bonnet
    if (ny > 0.6 && z < -0.8) dy += 0.016 * smooth(0.5, 0.42, x) * smooth(-2.14, -1.9, z)
    return dx || dy ? [dx, dy, 0] : null
  },
  front: {
    lights: [
      {
        points: [[0.555, 0.775, nose(0.555)], [0.59, 0.872, nose(0.59)], [0.8, 0.905, nose(0.8)], [0.835, 0.82, nose(0.835)], [0.78, 0.765, nose(0.78)]],
        dir: [-0.2, -0.05, 0.97],
        depth: 0.055,
        round: 0.02,
        lamps: [[0.645, 0.822, nose(0.645), 0.032], [0.742, 0.83, nose(0.742), 0.032]],
        drl: [[[0.6, 0.86, nose(0.6)], [0.79, 0.89, nose(0.79)]]],
        amber: [[[0.7, 0.782, nose(0.7)], [0.785, 0.782, nose(0.785)]]],
        drlSize: 0.006
      }
    ],
    vents: [
      { center: true, poly: [[0, 0.745], [0.42, 0.745], [0.47, 0.7], [0.44, 0.655], [0, 0.655]], depth: 0.06, fill: 'mesh', round: 0.022 },
      { center: true, poly: [[0, 0.6], [0.5, 0.6], [0.54, 0.55], [0.5, 0.5], [0, 0.5]], depth: 0.07, fill: 'mesh', round: 0.025, slats: 1, slatStyle: 'black', slatSize: 0.01, lods: 2 },
      { poly: [[0.6, 0.56], [0.76, 0.58], [0.78, 0.66], [0.7, 0.69], [0.6, 0.65]], depth: 0.045, fill: 'black', round: 0.025, lamps: [[0.685, 0.622, nose(0.685), 0.028, 'bowl']], lampDepth: 0.012, lods: 2 }
    ],
    badge: { at: [0, 0.93, -2.29], shapes: SENDA.emblem, size: 0.9, lift: 0.004 }
  },
  rear: {
    lights: [
      {
        center: true,
        poly: [...ridge(0, 0.83, 0.945, 0.085, () => 0).map(p => [p[0], p[1] + 0.028]), [0.83, 0.872], [0.5, 0.872], [0.44, 0.9], [0, 0.9]],
        far: [[0, 0.98], [0.83, 0.98], [0.83, 0.89], [0, 0.89]],
        round: 0.008,
        depth: 0.035,
        anchor: [0.7, 0.92, 2.2],
        where: (x, y, z, nx, ny) => z > 1.85 && ny < 0.8,
        elements: [
          { type: 'tail', line: ridge(0, 0.815, 0.945, 0.085, stern), size: 0.0058, sharp: true },
          { type: 'brake', line: [[0.52, 0.905, stern(0.52)], [0.65, 0.905, stern(0.65)]], size: 0.012, depth: 0.012 },
          { type: 'amber', line: [[0.68, 0.905, stern(0.68)], [0.815, 0.905, stern(0.815)]], size: 0.009, depth: 0.012 }
        ]
      }
    ],
    vents: [{ center: true, poly: [[0, 0.62], [0.5, 0.62], [0.6, 0.67], [0.6, 0.78], [0.5, 0.82], [0, 0.82]], depth: 0.03, fill: 'black', round: 0.03 }, { poly: [[0.66, 0.6], [0.78, 0.62], [0.78, 0.665], [0.66, 0.645]], depth: 0.03, fill: 'black', round: 0.012, elements: [{ type: 'reverse', line: [[0.675, 0.625, 2.17], [0.765, 0.642, 2.12]], size: 0.01, depth: 0.01 }] }],
    plate: [0.72, 2.27, 0],
    exhaust: [[0.5, 0.5, 2.19, 0.036, 'oval']]
  },
  side: { handles: [[0.2, 0.965, 0.17, 0.026], [0.98, 0.985, 0.17, 0.026]] },
  gaps: [
    { view: 'side', closed: true, line: [[-0.56, 1.25], [-0.7, 1.0], [-0.74, 0.72], [-0.71, 0.5], [-0.62, 0.45], [0.31, 0.45], [0.36, 0.52], [0.38, 0.72], [0.37, 1.0], [0.35, 1.25]], round: 0.05 },
    { view: 'side', line: [[0.37, 0.45], [0.8, 0.45], [0.9, 0.52], [0.95, 0.68], [1.06, 0.84], [1.2, 0.96], [1.24, 1.25]] },
    { view: 'top', line: [[0, -2.14], [0.3, -2.13], [0.52, -2.05], [0.62, -1.88], [0.68, -1.43], [0.7, -1.1], [0.735, -0.8]] },
    { view: 'rear', on: 'all', closed: true, center: true, line: [[0, 0.84], [0.62, 0.84], [0.66, 0.9], [0.67, 1.15], [0.55, 1.6], [0, 1.6]], round: 0.05 },
    { view: 'side', closed: true, line: [[1.62, 0.9], [1.78, 0.905], [1.78, 1.02], [1.62, 1.015]], round: 0.03 }
  ],
  decals: [{ view: 'front', center: true, poly: [[0, 0.915], [0.3, 0.925], [0.6, 0.9], [0.82, 0.925], [0.86, 0.82], [0.79, 0.75], [0.5, 0.75], [0, 0.765]], round: 0.02, style: 'gloss', grain: 0.09, where: (x, y, z) => z < -1.8 }],
  letters: [
    { lines: SENDA.logo, size: 0.042, weight: 0.17, view: 'rear', at: [0, 0.865, 2.29], style: 'satin' },
    { lines: SENDA.logo, size: 0.05, weight: 0.18, view: 'side', at: [0.9, 0.555, 0.1], style: 'satin' },
    { lines: SENDA.x, size: 0.05, weight: 0.24, view: 'side', at: [0.9, 0.555, -0.21], style: { color: MOSS, rough: 0.35, metal: 0 } }
  ],
  mirror: { at: [0.75, 1.1, -0.56], style: 'black', w: 0.18, h: 0.14 },
  cladding: { height: [[-2.3, 0.16], [-1.95, 0.13], [-1.0, 0.1], [1.0, 0.1], [1.9, 0.13], [2.25, 0.16]], style: CLAD },
  extra: h => {
    const { trim, both, tube, box, grid, M, STYLE, lod } = h
    const [f, r] = h.axles
    // arch surrounds rise in two steps like contour lines
    const n = [14, 10, 6, 4][lod]
    const outline = [[-0.55, 0.2], ...Array.from({ length: n + 1 }, (_, i) => [-0.545 * Math.cos((Math.PI * i) / n), 0.4 + 0.535 * Math.sin((Math.PI * i) / n)]), [0.55, 0.2]]
    const step = { outline, round: 0, style: CLAD, lip: 0.968, outer: [[0, 0], [0.006, 0.52], [0.034, 0.56], [0.042, 1]], dense: lod > 2 ? 0.4 : 1 }
    archPanel(h, f, { ...step, foot: [0.44, 0.34] })
    archPanel(h, r, { ...step, foot: [0.34, 0.44] })
    // the skyline between the lamps
    inlay(h, { line: ridge(0, 0.56, 0.805, 0.075, nose), width: 0.013, core: 0.0062, sharp: true })
    // roof rails and a slender box
    const rail = [[0.6, 1.585, 0.0], [0.625, 1.652, 0.12], [0.632, 1.668, 0.6], [0.612, 1.652, 1.15], [0.575, 1.572, 1.36]]
    both(trim, tube(rail, 0.014, lod > 1 ? 4 : 8), STYLE.satin)
    if (lod < 3) for (const z of [0.3, 1.0]) trim.add(box(1.24, 0.022, 0.05, lod ? 0 : 0.006, 2), STYLE.black, M.t(0, 1.676, z))
    const pod = grid([10, 6, 4, 3][lod] * 2, [14, 8, 5, 4][lod], (u, v) => {
      const a = u * Math.PI * 2
      const t = v * 2 - 1
      const k = Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 2.8))
      const c = Math.cos(a)
      const s = Math.sin(a)
      const p = (q, e) => Math.sign(q) * Math.abs(q) ** e
      return [-0.24 + p(c, 0.5) * 0.3 * k ** 0.5, 1.755 + p(s, 0.6) * (s < 0 ? 0.075 : 0.13) * k ** 0.8 + 0.03 * t, 0.66 + t * 0.98]
    })
    trim.add(pod, STYLE.gloss)
    dashShelf(h, -0.66)
    skidPlate(h, { path: [[0.5, -2.31], [0.43, -2.24], [0.36, -2.0], [0.34, -1.7]], half: [0.36, 0.44], bow: 0.07, ribs: 4 })
    mudFlaps(h, { x: 0.82, w: 0.25, y: [0.17, 0.4], tilt: -0.05, front: false })
    for (const x of [-0.42, 0.42]) towHook(h, { x, y: 0.5, z: -2.27, style: { color: MOSS, rough: 0.5, metal: 0 } })
  },
  spoilers: [
    { kind: 'roof', out: 0.13, kick: 0.01, lap: 0.1, width: 0.97, thick: 0.024, drop: 0.03, style: 'gloss' },
    { kind: 'roof', out: 0.24, lap: 0.12, kick: 0.035, thick: 0.03, width: 1.02, drop: 0.05 },
    { kind: 'hatch', rise: 0.13, out: 0.14, chord: 0.25, span: 1.36, plate: 0.18, angle: 0.15, style: 'carbon', base: { out: 0.1, lap: 0.1, kick: 0, thick: 0.022, width: 0.97, style: 'gloss' } }
  ],
  brakes: { caliper: MOSS },
  rims: [
    { style: 'aero', finish: 'graphite', accent: 'silver' },
    { style: 'rally', finish: 'white' },
    { style: 'beadlock', finish: 'bronze' }
  ],
  interior: { floor: 0.5, seatZ: 0.12, dashZ: -0.66, zRear: 1.5, rear: true, leather: [0.3, 0.2, 0.12], insert: [0.1, 0.1, 0.1], accent: MOSS }
}
