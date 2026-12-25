import { Geo } from '../../core/geo.js'
import { bar, cast, face, facets, lattice, strip, tile, VIEW } from '../parts-super.js'
import { engineBay } from '../parts-sport.js'
import { RIM_STYLES } from '../wheels.js'
import { curve, lerp, smooth } from '../../core/math.js'
import { TESSERA } from './brands-super.js'

const COPPER = { color: [0.62, 0.27, 0.11], rough: 0.3, metal: 1 }
const own = (name, other) => (RIM_STYLES.includes(name) ? name : other)
// lamp: rows of points on the surface, the tiles stand in between like peaks
const LOW = [[0.4, 0.492, -2.07], [0.565, 0.518, -1.955], [0.715, 0.55, -1.82], [0.835, 0.572, -1.67]]
const HIGH = [[0.5, 0.545, -1.92], [0.655, 0.595, -1.79], [0.785, 0.64, -1.65], [0.86, 0.625, -1.54]]
const NOSTRIL = [[0.17, 0.15], [0.78, 0.16], [0.86, 0.225], [0.862, 0.4], [0.815, 0.44]]
const GILL = [[0.34, 0.565], [0.86, 0.755], [0.885, 0.6], [0.845, 0.36], [0.79, 0.25]]
const TAIL = [[0, 0.5], [0.27, 0.5], [0.33, 0.425], [0.52, 0.425], [0.84, 0.64], [0.81, 0.69], [0, 0.69]]
const bay = curve([[0.8, 0.44], [1.3, 0.42], [1.76, 0.3]])

// TESSERA: mid engined wedge laid out like a mosaic. Lamps, grilles, engine cover and rims are
// made of triangles; the body itself stays calm, two long creases carry the wedge.
export default {
  name: 'TESSERA',
  class: 'super',
  lean: true,
  length: 4.5,
  width: 1.98,
  height: 1.15,
  wheelbase: 2.68,
  wheels: { front: { r: 0.337, w: 0.25, x: 0.952 }, rear: { r: 0.362, w: 0.325, x: 0.974 } },
  rows: [0, 0.14, 0.4, 0.68, 0.85, 1],
  crease: { row: 3, sharp: 3 },
  creases: [{ row: 2, sharp: [[-1.1, 0], [-0.7, 1.6], [0.9, 2.2], [1.2, 0]] }, { face: 'nose', row: 4, sharp: 3 }],
  line: [[-1.9, 0.4], [-1.4, 0.49], [-0.9, 0.49], [-0.4, 0.515], [0.2, 0.6], [0.7, 0.7], [1.2, 0.77], [1.7, 0.78], [2.2, 0.765]],
  // long triangular facet in the door that feeds the intake
  profile: (z, j) => [-0.055, -0.03, lerp(-0.03, -0.088, smooth(-1, 0.8, z) * smooth(1.5, 1, z)), 0.01, -0.045][j],
  center: [[-2.2, 0.41], [-1.9, 0.495], [-1.6, 0.58], [-1.3, 0.66], [-1.0, 0.735], [-0.6, 0.8], [0.4, 0.86], [1.2, 0.905], [1.7, 0.935], [2.05, 0.95], [2.2, 0.955]],
  crest: [[-1.9, 0.525], [-1.7, 0.645], [-1.48, 0.76], [-1.25, 0.785], [-0.95, 0.757], [-0.5, 0.742], [0, 0.765], [0.5, 0.815], [0.95, 0.875], [1.3, 0.9], [1.7, 0.905], [2.2, 0.9]],
  crestX: [[-1.9, 0.7], [-1.6, 0.765], [-1.3, 0.79], [-0.8, 0.785], [0, 0.79], [0.6, 0.815], [1.1, 0.84], [1.4, 0.84], [1.8, 0.81], [2.15, 0.77]],
  wide: [[-1.9, 0.86], [-1.6, 0.925], [-1.3, 0.955], [-0.9, 0.925], [-0.3, 0.905], [0.2, 0.915], [0.7, 0.955], [1.2, 0.99], [1.6, 0.975], [2.1, 0.9]],
  waist: [[-0.95, 0], [-0.4, 0.03], [0.2, 0.05], [0.6, 0.03], [0.95, 0]],
  sill: [[-2.3, 0.11], [-1.7, 0.115], [-0.9, 0.12], [0.9, 0.13], [1.6, 0.18], [2.05, 0.3], [2.2, 0.33]],
  valley: [[-2.1, 0], [-1.85, 0.012], [-1.6, -0.006], [-1.34, -0.016], [-1.05, -0.006], [-0.8, 0.01], [-0.4, 0]],
  shoulderCrease: [[-1.9, 0.6], [-1.2, 0.5], [-0.4, 1.2], [0.6, 1.8], [2.2, 2.2]],
  nose: {
    center: [[0.1, -2.1], [0.155, -2.19], [0.215, -2.245], [0.28, -2.29], [0.35, -2.33], [0.41, -2.2]],
    corner: [[0.78, 0.1, -1.78], [0.85, 0.17, -1.82], [0.885, 0.27, -1.84], [0.88, 0.37, -1.86], [0.83, 0.462, -1.87], [0.715, 0.52, -1.81]],
    bow: 1.6,
    lip: 0.8
  },
  tail: {
    center: [[0.34, 2.0], [0.43, 2.06], [0.58, 2.1], [0.74, 2.115], [0.87, 2.13], [0.955, 2.19]],
    corner: [[0.78, 0.3, 1.82], [0.86, 0.41, 1.88], [0.9, 0.56, 1.92], [0.9, 0.72, 1.93], [0.86, 0.83, 1.94], [0.78, 0.9, 1.97]],
    bow: 2.6,
    lip: 2.4
  },
  cabin: {
    front: { base: [-1.26, 0.67], baseCorner: [0.72, -0.68], top: [-0.22, 1.118], topCorner: [0.5, 0.0], bulge: 0.03 },
    rear: { base: [0.76, 0.865], baseCorner: [0.64, 0.64], top: [0.42, 1.12], topCorner: [0.46, 0.44], bulge: 0.01 },
    beltX: [[-0.64, 0.72], [-0.2, 0.762], [0.3, 0.765], [0.64, 0.74]],
    railX: [[0, 0.5], [0.2, 0.51], [0.44, 0.47]],
    railY: [[0, 1.076], [0.2, 1.09], [0.44, 1.07]],
    roofY: [[-0.2, 1.118], [0.1, 1.15], [0.42, 1.12]],
    bulge: 0.024
  },
  roof: 'black',
  windows: {
    pillars: 'black',
    alpha: 0.34,
    ws: { poly: [[-0.97, -0.2], [0.97, -0.2], [0.945, 0.93], [-0.945, 0.93]], round: 0.04 },
    side: { poly: [[1.03, -0.2], [1.84, -0.2], [1.9, 0.2], [1.66, 0.9], [1.08, 0.915]], round: 0.03 },
    back: { poly: [[2.2, 0.2], [3.8, 0.2], [3.76, 0.9], [2.24, 0.9]], round: 0.04 }
  },
  front: {
    lights: [{ points: [...LOW, ...HIGH.slice(0, 3).reverse()], dir: [-0.25, -0.62, 0.75], round: 0.008, depth: 0.045, lamps: [[0.61, 0.56, -1.87, 0.0195], [0.745, 0.592, -1.735, 0.0175]] }],
    vents: [{ poly: NOSTRIL, depth: 0.1, fill: 'gap', round: 0.012 }],
    badge: { at: [0, 0.4, -2.28], shapes: TESSERA.emblem, depth: 0.004 }
  },
  rear: {
    lights: [{ center: true, poly: [[0, 0.768], [0.835, 0.768], [0.872, 0.842], [0, 0.842]], round: 0.006, depth: 0.03, anchor: [0.62, 0.8, 2.0], cover: { color: [0.05, 0.004, 0.005], rough: 0.05, metal: 0.6, alpha: 0.22 }, elements: [] }],
    vents: [{ center: true, poly: TAIL, depth: 0.08, fill: 'gap', round: 0.012 }],
    exhaust: [[0.064, 0.605, 2.13, 0.05]],
    plate: [0.425, 2.05, 0]
  },
  side: { vents: [{ poly: GILL, depth: 0.12, fill: 'gap', round: 0.012 }], handles: [[0.2, 0.68, 0.14, 0.018]] },
  top: {
    vents: [
      { center: true, poly: [[0, 0.83], [0.44, 0.83], [0.42, 1.3], [0.3, 1.74], [0, 1.76]], depth: 0.34, fill: 'gap', round: 0.03, lods: 1 },
      // louvres over the front wheels
      ...[0, 1, 2].map(i => ({ poly: [[0.62, -1.4 + i * 0.1], [0.75, -1.44 + i * 0.1], [0.74, -1.36 + i * 0.1]], depth: 0.03, fill: 'black', round: 0.004, minor: true }))
    ]
  },
  gaps: [
    { view: 'side', closed: true, line: [[-0.5, 1.0], [-0.64, 0.74], [-0.69, 0.5], [-0.65, 0.25], [-0.55, 0.18], [0.2, 0.18], [0.29, 0.28], [0.3, 0.5], [0.27, 0.68], [0.24, 1.0]], round: 0.05 },
    { view: 'top', line: [[0, -2.06], [0.26, -1.99], [0.42, -1.84], [0.63, -0.74]] },
    { view: 'side', line: [[-1.8, 0.1], [-1.75, 0.3], [-1.735, 0.42], [-1.69, 0.52]] },
    { view: 'side', line: [[1.76, 0.1], [1.78, 0.4], [1.8, 0.6], [1.85, 0.75]] },
    { view: 'top', closed: true, center: true, line: [[0, 2.1], [0.55, 2.05], [0.7, 1.9], [0.71, 1.5], [0.72, 0.95], [0, 0.95]], round: 0.05 }
  ],
  letters: [{ lines: TESSERA.logo, size: 0.034, weight: 0.17, view: 'rear', at: [0, 0.727, 2.11], style: 'chrome' }],
  cowl: 0.015,
  mirror: { at: [0.8, 0.8, -0.44], w: 0.18, h: 0.095, style: 'gloss' },
  splitter: { out: 0.045, y: 0.095 },
  blade: { out: 0.03 },
  cladding: { height: [[-2.3, 0.02], [-0.9, 0.035], [0.9, 0.05], [1.7, 0.07], [2.2, 0.04]], style: 'black' },
  spoilers: [
    { kind: 'none' },
    { kind: 'blade', span: 1.5, chord: 0.18, y: 1.03, z: 2.08, angle: 0.12, curveY: 0.012, sweep: -0.05 },
    {
      // wing on two triangular trusses
      build: ({ trim, lod, seg, STYLE, wing, extrude, transform, planar, M }) => {
        const [y, z] = [1.19, 2.03]
        const upright = [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0]
        trim.add(planar(wing({ span: 1.76, chord: 0.27, thick: 0.024, y, z, angle: 0.12, curveY: 0.012, seg }), 0, 2), STYLE.carbon)
        for (const s of [-1, 1]) {
          trim.add(planar(transform(extrude([[-0.2, 0.05], [0.0, -0.15], [0.19, 0.075]], 0.01, lod ? 0 : 0.002), M.mul(M.t(s * 0.884, y, z), upright)), 2, 1), STYLE.carbon)
          for (const [x, dz] of [[0.36, -0.08], [0.66, 0.02]]) trim.add(bar([s * 0.5, y - 0.012, z - 0.02], [s * x, 0.92, z + dz - 0.1], [0, 0, 1], { w: 0.03, h: 0.012, foot: 0.012 }, 0), STYLE.gloss)
          trim.add(bar([s * 0.36, 0.955, z - 0.18], [s * 0.66, 0.935, z - 0.08], [0, 1, 0.1], { w: 0.03, h: 0.004 }, 0), STYLE.gloss)
        }
      }
    }
  ],
  brakes: { caliper: COPPER.color },
  rims: [
    { style: own('tessera', 'facet'), finish: 'polished', accent: 'graphite' },
    { style: 'mesh', finish: 'black' },
    { style: 'hexa', finish: 'bronze' }
  ],
  interior: { floor: 0.16, seatZ: -0.06, dashZ: -0.66, dashY: 0.715, zRear: 0.42, shelf: 0.5, leather: [0.05, 0.05, 0.055], accent: [0.3, 0.12, 0.05], accentLight: COPPER.color },
  extra: h => {
    const { trim, paint, glass, both, lod, planar, STYLE, LAMP, surf, cabin } = h
    // faceted engine cover: roof edge, two rows of peaks, tail; the skirt stands on the deck
    const top = cast(cabin, VIEW.top.dir, [[0, 0, 0.42], [0.5, 0, 0.42]])
    const deck = cast(surf, VIEW.top.dir, [[0, 0, 0.7], [0.75, 0, 2.1]])
    const on = (x, z, up = -0.01) => [x, deck([x, 0, z]).p[1] + up, z]
    const P = {
      a: [0, top([0, 0, 0.38]).p[1] - 0.004, 0.38], e: [0.445, top([0.445, 0, 0.36]).p[1] - 0.004, 0.36],
      b: [0.235, 1.082, 0.88], f: [0.56, 0.99, 0.86], c: [0, 1.045, 1.36], g: [0.5, 0.968, 1.4],
      d: [0.22, 0.995, 1.8], i: on(0, 2.08, 0.004), k: on(0.42, 2.02, 0.002),
      p: on(0.735, 0.56), q: on(0.715, 1.22), r: on(0.63, 1.72)
    }
    const { panes, edges } = facets(P, ['-b a b', 'a e b', 'e f b', '-b b c', 'b f g', 'b g c', '-d c d', 'c g d', '-d d i', 'd k i', 'g k d', 'e p f:side', 'p q f:side', 'f q g:side', 'q r g:side', 'g r k:side'], [0, 0.6, 1.2])
    if (lod < 2) glass.add(panes.pane, { color: [0.012, 0.014, 0.018], rough: 0.02, metal: 0, alpha: 0.2 })
    else trim.add(panes.pane, { color: [0.01, 0.012, 0.014], rough: 0.05, metal: 0.35 })
    trim.add(panes.side, STYLE.gloss)
    if (lod < 3) for (const e of edges) if (e.kinds.includes('pane')) paint.add(bar(e.p, e.q, e.n, { w: 0.026, h: 0.006 }, lod), STYLE.paint)
    engineBay(h, { z: [0.8, 1.76], y: 0.545, half: bay, rim: () => 0.88, heads: COPPER, plenum: STYLE.satin })
    if (lod > 1) return
    // grilles
    both(trim, lattice(surf, 'front', NOSTRIL.map(([x, y]) => [lerp(0.6, x, 0.985), Math.max(0.178, lerp(0.3, y, 0.97))]), { cell: 0.105, size: 0.0075, sink: 0.02 }, lod), STYLE.gloss)
    both(trim, lattice(surf, 'side', GILL, { cell: 0.13, size: 0.009, sink: 0.018, turn: 0.35, origin: [0.86, 0.755] }, lod), STYLE.gloss)
    trim.add(lattice(surf, 'rear', [...TAIL, ...TAIL.slice().reverse().filter(p => p[0]).map(p => [-p[0], p[1]])], { cell: 0.105, size: 0.0075, sink: 0.02, origin: [0, 0.69], holes: [[0.064, 0.605, 0.052], [-0.064, 0.605, 0.052]] }, lod), STYLE.gloss)
    // lamps: standing tiles give the light signature at both ends, hanging ones carry the beams
    const lit = k => ({ ...LAMP[k], pattern: 0 })
    const dir = [-0.25, -0.62, 0.75]
    const front = cast(surf, dir, [...LOW, ...HIGH])
    const nose = cast(surf, VIEW.front.dir, [[0.18, 0.42, 0], [0.42, 0.5, 0]])
    strip(LOW, HIGH).forEach((t, i) => {
      if (i < 5) both(trim, tile(front, t, { gap: 0.006, sink: i % 2 ? 0.032 : 0.012 }, lod), i % 2 ? STYLE.bowl : lit('drl'))
    })
    // sparks that run on towards the emblem
    for (const [x, y, w] of [[0.355, 0.462, 0.05], [0.282, 0.447, 0.036], [0.227, 0.438, 0.024]]) {
      const t = [[x - w * 0.62, y - w * 0.3, -3], [x + w * 0.62, y - w * 0.3, -3], [x + w * 0.1, y + w * 0.36, -3]]
      both(trim, tile(nose, t, { gap: -0.002, sink: -0.001, thick: 0.003, peak: 0 }, 1), STYLE.gloss)
      both(trim, tile(nose, t, { gap: 0.002, sink: -0.002, thick: 0.003, peak: 0.003 }, lod), lit('drl'))
    }
    // folded diffuser
    const fold = new Geo()
    for (let i = -4; i < 4; i++) {
      const at = (k, up = 0) => [k * 0.172, (k % 2 ? 0.365 : 0.215) + up, 1.99 - Math.abs(k) ** 2 * 0.008]
      const root = k => [k * 0.172, 0.13, 1.7]
      face(fold, [at(i), at(i + 1), root(i + 1), root(i)], [0, -1, 0.4])
      face(fold, [at(i), at(i + 1), at(i + 1, 0.014), at(i, 0.014)], [0, 0, 1])
    }
    trim.add(planar(fold, 0, 2), STYLE.carbon)
    const s = 0.1
    const rear = cast(surf, VIEW.rear.dir, [[0, 0.76, 2], [0.9, 0.85, 2]])
    for (let i = 0; i < 9; i++) {
      const up = [[i * s - s / 2, 0.773, 3], [i * s + s / 2, 0.773, 3], [i * s, 0.837, 3]]
      const down = [[i * s, 0.837, 3], [i * s + s / 2, 0.773, 3], [i * s + s, 0.837, 3]]
      const put = i ? (g, st) => both(trim, g, st) : (g, st) => trim.add(g, st)
      put(tile(rear, up, { gap: 0.0035, sink: 0.007 }, lod), lit(i > 7 ? 'amber' : 'tail'))
      if (i < 8) both(trim, tile(rear, down, { gap: 0.0035, sink: 0.012 }, lod), lit(i ? 'brake' : 'reverse'))
    }
  }
}
