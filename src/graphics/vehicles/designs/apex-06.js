import { curve } from '../../core/math.js'
import { patch } from '../parts.js'
import { archPanel, dashShelf, lampPod, mudFlaps, skidPlate, towHook, wiper } from '../parts-offroad.js'
import { claw, ORSA, talon } from './brands-offroad.js'

const WHITE = { color: [0.76, 0.76, 0.73], rough: 0.34, metal: 0 }
const taper = (a, b) => t => a + (b - a) * t ** 1.4
const THREE = [0, 1, 2]
const lerp2 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
// front corner at lamp height: metres along the skin -> x, z
const cornerX = curve([[0, 0.655], [0.065, 0.71], [0.14, 0.765], [0.2, 0.8], [0.275, 0.83]])
const cornerZ = curve([[0, -1.885], [0.065, -1.85], [0.14, -1.8], [0.2, -1.75], [0.275, -1.68]])
const corner = ([c, y]) => [cornerX(c), y, cornerZ(c)]
// claw strokes i = 0..2 as [root, tip]
const FRONT = i => [[0.04 + i * 0.064, 0.776], [0.002 + i * 0.064, 0.604 + i * 0.016]]
const slit = (i, n) => claw(...FRONT(i), 0.036, 0.09, n).map(p => corner(p).slice(0, 2))
const REAR = i => [[0.608 + i * 0.066, 0.884], [0.542 + i * 0.068, 0.65 + i * 0.01]]
const FLANK = i => [[0.86 - i * 0.05, 0.752 - i * 0.118], [-0.62 + i * 0.22, 0.69 - i * 0.118]]
const PILLAR = i => [[1.42 + i * 0.07, 1.285 - i * 0.012], [1.4 + i * 0.07, 1.07 + i * 0.012]]
const BONNET = i => [[0.31 + i * 0.075, -1.06 - i * 0.02], [0.25 + i * 0.075, -1.33 + i * 0.03]]

// ORSA HF: a bear on gravel. Short nose with a pod of four lamps whose outline swells like the
// knuckles of a paw, boxy blisters over the wheels, upright cabin with a heavy rear pillar.
// Three claw strokes sign the head and tail lamps, the rear pillar and the emblem.
export default {
  name: 'ORSA HF',
  class: 'offroad',
  lean: true,
  loose: [1.6, 1.05, 1.2, 1.2],
  length: 4.03,
  width: 1.76,
  height: 1.44,
  wheelbase: 2.53,
  wheels: { front: { r: 0.338, w: 0.24, x: 0.918, rim: 0.232 }, rear: { r: 0.338, w: 0.24, x: 0.922, rim: 0.232 } },
  stations: [-1.67, -1.5, -1.3, -1.08, -0.84, -0.46, -0.04, 0.4, 0.8, 1.04, 1.26, 1.46, 1.6, 1.72],
  center: [[-2.0, 0.82], [-1.75, 0.888], [-1.3, 0.938], [-0.8, 0.968], [0, 0.985], [1.2, 0.98], [1.7, 0.965], [1.95, 0.945]],
  crest: [[-1.75, 0.808], [-1.5, 0.862], [-1.2, 0.893], [-0.8, 0.912], [0, 0.93], [0.8, 0.945], [1.3, 0.955], [1.75, 0.945]],
  crestX: [[-1.75, 0.67], [-1.45, 0.735], [-1.0, 0.762], [0, 0.765], [0.8, 0.765], [1.3, 0.755], [1.75, 0.69]],
  wide: [[-1.75, 0.82], [-1.5, 0.862], [-1.2, 0.872], [-0.7, 0.865], [0, 0.865], [0.7, 0.87], [1.25, 0.88], [1.5, 0.872], [1.75, 0.82]],
  waist: [[-0.9, 0], [-0.4, 0.04], [0.4, 0.045], [0.9, 0]],
  sill: [[-2.0, 0.27], [-1.2, 0.245], [0, 0.24], [1.2, 0.255], [2.0, 0.35]],
  line: [[-1.8, 0.735], [-1.2, 0.792], [0, 0.822], [1.2, 0.85], [1.8, 0.86]],
  crease: { row: 4, sharp: 1.3 },
  profile: [-0.045, -0.02, -0.012, -0.004, 0],
  arch: { lip: -0.04, gap: 0.052, spread: 0.16 },
  nose: {
    center: [[0.265, -1.95], [0.35, -2.01], [0.48, -2.025], [0.62, -2.02], [0.735, -1.995], [0.82, -1.93]],
    corner: [[0.72, 0.265, -1.74], [0.775, 0.35, -1.8], [0.8, 0.48, -1.82], [0.795, 0.62, -1.815], [0.765, 0.735, -1.79], [0.67, 0.808, -1.74]],
    bow: 2.8
  },
  tail: {
    center: [[0.36, 1.9], [0.45, 1.965], [0.6, 1.995], [0.76, 1.995], [0.885, 1.985], [0.955, 1.955]],
    corner: [[0.72, 0.34, 1.75], [0.775, 0.45, 1.805], [0.79, 0.61, 1.83], [0.775, 0.77, 1.825], [0.75, 0.885, 1.81], [0.68, 0.945, 1.785]],
    bow: 3,
    lip: 0.8
  },
  cabin: {
    front: { base: [-0.93, 0.962], baseCorner: [0.7, -0.62], top: [-0.36, 1.392], topCorner: [0.59, -0.2], bulge: 0.03 },
    rear: { base: [1.9, 0.975], baseCorner: [0.665, 1.66], top: [1.68, 1.365], topCorner: [0.565, 1.48], bulge: 0.028 },
    beltX: [[-0.62, 0.7], [-0.1, 0.738], [0.6, 0.747], [1.1, 0.738], [1.66, 0.665]],
    railX: [[-0.2, 0.59], [0.4, 0.618], [1.0, 0.612], [1.48, 0.565]],
    railY: [[-0.2, 1.354], [0.3, 1.392], [0.95, 1.386], [1.48, 1.33]],
    roofY: [[-0.36, 1.392], [0.2, 1.44], [0.9, 1.434], [1.68, 1.365]],
    bulge: 0.026
  },
  windows: {
    side: { poly: [[1.034, -0.2], [1.64, -0.2], [1.77, 0.32], [1.7, 0.87], [1.114, 0.9]], round: 0.05 },
    back: { poly: [[2.24, 0.14], [3.76, 0.14], [3.74, 0.86], [2.26, 0.86]], round: 0.08 },
    pillar: [1.53, 0.035],
    belt: 0.014
  },
  sculpt: ({ smooth }) => (x, y, z, nx, ny) => {
    // power dome on the bonnet
    if (ny < 0.5 || z > -0.6) return null
    return [0, 0.02 * smooth(0.235, 0.19, x) * smooth(-1.86, -1.6, z) * smooth(-0.86, -1.1, z), 0]
  },
  scoops: [{ on: 'cabin', z: -0.16, length: 0.5, width: 0.4, height: 0.07, taper: 0.72, rake: 0.04, square: 0.7 }],
  front: {
    lights: [
      {
        disc: { at: [0.568, 0.69, -1.92], r: 0.079, n: 2.4, lid: [0.052, -0.3] },
        dir: [-0.24, -0.06, 0.96],
        depth: 0.07,
        lamps: [[0, -0.008, 0.044, 'bowl']],
        arcs: [{ ring: 0.84, from: 175, to: 365, size: 0.0055, depth: 0.012 }, { ring: 0.62, from: 200, to: 340, size: 0.0045, depth: 0.022, type: 'amber' }]
      }
    ],
    vents: [
      { center: true, poly: [[0, 0.715], [0.45, 0.712], [0.43, 0.59], [0.37, 0.565], [0, 0.56]], depth: 0.06, fill: 'mesh', round: 0.025 },
      { center: true, poly: [[0, 0.465], [0.5, 0.46], [0.56, 0.37], [0.5, 0.295], [0, 0.29]], depth: 0.09, fill: 'mesh', round: 0.035, slats: 1, slatStyle: 'black', slatSize: 0.01 },
      { poly: [[0.64, 0.35], [0.725, 0.37], [0.75, 0.53], [0.665, 0.535]], depth: 0.06, fill: 'mesh', round: 0.028 },
      // daytime light: claws around the corner
      ...THREE.map(i => ({
        poly: slit(i),
        dir: [-0.6, 0, 0.8],
        depth: 0.026,
        fill: 'gloss',
        round: 0,
        lods: 0,
        elements: [{ type: 'drl', line: talon(...FRONT(i), 0.09, 2).map(corner), size: taper(0.0115, 0.003), depth: 0.008 }]
      }))
    ],
    badge: { at: [0, 0.512, -2.02], shapes: ORSA.emblem }
  },
  rear: {
    vents: [
      { center: true, poly: [[0, 0.37], [0.42, 0.37], [0.47, 0.44], [0.42, 0.5], [0, 0.5]], depth: 0.05, fill: 'mesh', round: 0.035 },
      { poly: [[0.6, 0.42], [0.7, 0.43], [0.725, 0.58], [0.61, 0.58]], depth: 0.05, fill: 'mesh', round: 0.03, elements: [{ type: 'reverse', line: [[0.625, 0.5, 1.93], [0.695, 0.5, 1.9]], size: 0.011, depth: 0.012 }] },
      ...THREE.map(i => {
        const line = (dx, to) => talon(REAR(i)[0], lerp2(...REAR(i), to), 0.09, 2).map(([x, y]) => [x + dx, y, 1.9 - i * 0.04])
        return {
          poly: claw(...REAR(i), 0.052, 0.09),
          round: 0,
          depth: 0.036,
          fill: { color: [0.13, 0.004, 0.006], rough: 0.2, metal: 0.6 },
          lods: 1,
          elements: [
            { type: 'tail', line: line(-0.007, 0.97), size: taper(0.011, 0.003), depth: 0.008 },
            { type: ['brake', 'brake', 'amber'][i], line: line(0.011, 0.62), size: taper(0.009, 0.004), depth: 0.014 }
          ]
        }
      })
    ],
    plate: [0.62, 1.99, 0],
    badge: { at: [0, 0.8, 1.99], shapes: ORSA.emblem },
    wiper: [0, 0.34, 1.03],
    exhaust: [[-0.36, 0.4, 1.975, 0.056]]
  },
  side: { handles: [[0.42, 0.872, 0.165, 0.024, 'black']] },
  top: { vents: THREE.map(i => ({ poly: claw(...BONNET(i), 0.036, 0.08), depth: 0.022, fill: 'gap', round: 0, minor: true, lods: 0 })) },
  gaps: [
    { view: 'side', closed: true, line: [[-0.62, 1.02], [-0.67, 0.84], [-0.68, 0.6], [-0.66, 0.3], [0.44, 0.3], [0.63, 0.45], [0.72, 0.68], [0.68, 1.02]], round: 0.09 },
    { view: 'top', line: [[0, -1.9], [0.3, -1.89], [0.5, -1.85], [0.63, -1.7], [0.685, -1.4], [0.705, -0.65]] },
    { view: 'rear', on: 'all', line: [[0, 0.535], [0.42, 0.535], [0.49, 0.61], [0.49, 0.93], [0.57, 1.05], [0.55, 1.26]], round: 0.05 }
  ],
  letters: [
    { lines: ORSA.logo, size: 0.042, weight: 0.24, view: 'side', at: [0.86, 0.744, 0.42], slant: 0.18, turn: 0.04, style: 'gloss' },
    { lines: ORSA.logo, size: 0.036, weight: 0.24, view: 'rear', at: [-0.3, 0.8, 1.97], slant: 0.18 },
    { lines: ORSA.hf, size: 0.036, weight: 0.24, view: 'rear', at: [0.33, 0.8, 1.97], slant: 0.18 }
  ],
  decals: THREE.flatMap(i => [
    { view: 'side', poly: claw(...FLANK(i), 0.078, 0.02), round: 0, grain: 0.09, style: WHITE, lods: 0 },
    { view: 'side', on: 'cabin', poly: claw(...PILLAR(i), 0.034, 0.1), round: 0, grain: 0.05, where: (x, y, z) => x > 0.4 && z > 1, lods: 0 }
  ]),
  mirror: { at: [0.735, 0.955, -0.5], style: 'gloss', w: 0.18, h: 0.128 },
  wipers: false,
  cladding: { height: 0.05, style: 'plastic' },
  antenna: [1.15],
  *extra(h) {
    const [f, r] = h.axles
    const lip = y => 0.93 - 0.03 * h.smooth(0.62, 0.86, y)
    archPanel(h, f, { outline: [[-0.54, 0.1], [-0.52, 0.55], [-0.36, 0.824], [0.39, 0.824], [0.56, 0.52], [0.58, 0.1]], round: 0.13, foot: [0.33, 0.28], lip })
    yield
    archPanel(h, r, { outline: [[-0.58, 0.1], [-0.56, 0.52], [-0.4, 0.846], [0.38, 0.846], [0.53, 0.57], [0.53, 0.1]], round: 0.13, foot: [0.28, 0.4], lip })
    yield
    lampPod(h, { lamps: [[0.105, 0.092], [0.305, 0.082]], at: [0.805, -2.075], half: 0.415, bow: 0.055, deep: 0.3, margin: 0.018, waist: 0.84, shell: 'black' })
    yield
    skidPlate(h, { path: [[0.285, -1.99], [0.23, -1.93], [0.195, -1.75], [0.185, -1.5]], half: [0.4, 0.44], bow: 0.09, ribs: 5 })
    mudFlaps(h, { x: [0.8, 0.805], w: 0.24, y: [0.1, 0.31], style: WHITE, text: { lines: ORSA.logo, size: 0.04, style: 'black' } })
    towHook(h, { x: 0.32, y: 0.3, z: -1.96 })
    dashShelf(h, -0.58)
    // the claws as thin sheets for the far levels
    if (h.lod) for (const i of THREE) {
      yield
      const lay = (poly, view, style, on = h.surf) => h.both(h.trim, patch(poly, on, view, { step: 0.3 }), style)
      if (h.lod > 1) lay(claw(...REAR(i), 0.052, 0.09, 2), 'rear', { ...h.LAMP.tail, color: [0.7, 0.02, 0.015] })
      if (h.lod > 2) continue
      lay(slit(i, 2), 'front', h.LAMP.drl)
      lay(claw(...FLANK(i), 0.078, 0.02, 3), 'side', WHITE)
      if (h.lod < 2) lay(claw(...PILLAR(i), 0.034, 0.1), 'side', h.STYLE.gloss, h.cabin)
    }
    yield
    wiper(h, { from: [0.13, 1.01], to: [0.17, 1.34], pivot: [0.12, 0.975] })
  },
  spoilers: [
    { kind: 'hatch', rise: 0.075, out: 0.13, chord: 0.24, span: 1.3, plate: 0.17, angle: 0.14, thick: 0.03, style: 'paint', plateStyle: 'gloss', base: { out: 0.05, lap: 0.12, kick: 0, thick: 0.02, width: 1, style: 'gloss' } },
    { kind: 'roof', out: 0.2, lap: 0.14, kick: 0.035, thick: 0.03, width: 1.04, drop: 0.07 },
    { kind: 'hatch', rise: 0.2, out: 0.17, chord: 0.28, span: 1.56, plate: 0.27, angle: 0.2, style: 'carbon', base: { out: 0.15, lap: 0.12, kick: 0.015, thick: 0.024, width: 1.02, style: 'gloss' } }
  ],
  brakes: { caliper: [0.55, 0.02, 0.02] },
  rims: [
    { style: 'forged', finish: 'white' },
    { style: 'claw', finish: 'gold' },
    { style: 'rally', finish: 'graphite', accent: 'polished' }
  ],
  interior: { floor: 0.375, seatZ: 0.13, dashZ: -0.58, zRear: 1.35, cage: true, accent: [0.4, 0.02, 0.02], insert: [0.35, 0.05, 0.03], accentLight: [0.8, 0.12, 0.08] }
}
