// Buildings, boats and landmarks of the coast world. Frames have y up and +z towards the
// viewer; everything that stands in the sea is given relative to its water level.
import { append, box, ellipsoid, extrude, flip, Geo, grid, lathe, M, transform, tube } from '../core/geo.js'
import { lerp, makeRng, smooth } from '../core/math.js'
import { shaderMaterial } from '../core/shaderlib.js'
import { block, gable, gableWall, GLOW, SURF } from './kit.js'
import { DARK, face, STEEL } from './props.js'
import { AMBER, BLUE, INK, WHITE as PAPER } from './signs.js'
import { lengthwise, sweep } from './verge.js'

const WHITE = { color: [0.7, 0.665, 0.6], rough: 0.88, surf: SURF.plaster }
const CREAM = { color: [0.62, 0.52, 0.38], rough: 0.88, surf: SURF.plaster }
const TRIM = { color: [0.74, 0.715, 0.66], rough: 0.6 }
const TILE = { color: [0.42, 0.155, 0.075], rough: 0.85, surf: SURF.shingles }
const TEAK = { color: [0.31, 0.19, 0.105], rough: 0.8, surf: SURF.planks }
const DRIFT = { color: [0.34, 0.285, 0.225], rough: 0.92, surf: SURF.planks }
const STONE = { color: [0.42, 0.365, 0.285], rough: 0.92, surf: SURF.stone }
const PAVE = { color: [0.46, 0.415, 0.34], rough: 0.85, surf: SURF.tiles }
const CONCRETE = { color: [0.5, 0.475, 0.425], rough: 0.88, surf: SURF.concrete }
const GLASS = { color: [0.09, 0.12, 0.14], surf: SURF.glass, glow: GLOW.lamps, alpha: 0.75 }
const POOL = { color: [0.12, 0.68, 0.78], rough: 0.05, surf: SURF.lamp, glow: GLOW.water, alpha: 0.05 }
const GLOBE = { color: [1, 0.8, 0.52], surf: SURF.lamp, glow: GLOW.lamps, alpha: 0.7 }
/** Rooms seen from outside: dark by day, lit at night. */
const ROOM = { color: [0.46, 0.32, 0.2], rough: 0.95, surf: SURF.lamp, glow: GLOW.lamps, alpha: 0.24 }
const STRAW = { color: [0.36, 0.26, 0.13], rough: 1, surf: SURF.hedge }
const HEDGE = { color: [0.09, 0.13, 0.04], rough: 1, surf: SURF.hedge }
const BLOOM = { color: [0.33, 0.07, 0.17], rough: 1, surf: SURF.hedge }
export const CORAL = [0.72, 0.12, 0.06]
export const TURQUOISE = [0.03, 0.4, 0.42]
export const SUN = [0.86, 0.46, 0.04]
const NAVY = [0.015, 0.05, 0.14]

/**
 * Places parts relative to one frame: put(geometry, style, x, y, z, ry, rx). Globes report
 * their position in kit.bulbs, so that the world can light their surroundings.
 */
const builder = (kit, m, vis = null) => (g, style, x = 0, y = 0, z = 0, ry = 0, rx = 0) => {
  if (style === GLOBE) kit.bulbs?.push(M.apply(m, [x, y, z]))
  return kit.add(g, style, rx ? M.mul(m, M.t(x, y, z), M.ry(ry), M.rx(rx)) : ry ? M.mul(m, M.t(x, y, z), M.ry(ry)) : M.mul(m, M.t(x, y, z)), vis)
}
/** Body of revolution around the y axis. */
const turned = (profile, sides = 12, o) => transform(lathe(profile, sides, o), M.rz(Math.PI / 2))
const bothSides = g => append(g.clone(), flip(g.clone()))
const pole = (a, b, r = 0.05, sides = 5) => tube([a, b], r, sides, { caps: false })
const globe = ellipsoid(0.2, 0.2, 0.2, 8, 5)

// --- sign faces ---------------------------------------------------------------------------
const wave = (r, x, y, w, c, t = 7) => r.line(Array.from({ length: 25 }, (_, i) => [x + (w * i) / 24, y + Math.sin(i * 0.785) * 6]), t, c)
const board = (r, x, y, w, h, c) => {
  r.rect(x, y, w, h, PAPER, 12)
  r.rect(x + 5, y + 5, w - 10, h - 10, c, 9)
}
const SEA = [12, 96, 122]
export const FACES = {
  drive: [384, 192, (r, x, y, w, h) => {
    board(r, x, y, w, h, SEA)
    r.disc(x + 70, y + 78, 34, AMBER)
    r.rect(x + 28, y + 86, 84, 34, SEA)
    for (let i = 0; i < 3; i++) wave(r, x + 28, y + 100 + i * 19, 84, PAPER)
    r.text('PACIFIC', x + 134, y + 88, 42, PAPER, { weight: 0.55, fit: 226 })
    r.text('DRIVE', x + 134, y + 146, 42, AMBER, { weight: 0.55, fit: 170 })
  }],
  towns: [384, 192, (r, x, y, w, h) => {
    board(r, x, y, w, h, [16, 92, 62])
    ;[['CALA VERANA', '6'], ['PUNTA MAREA', '19'], ['PORTO ALBA', '33']].forEach(([a, b], i) => {
      r.text(a, x + 26, y + 58 + i * 50, 27, PAPER, { weight: 0.44, fit: 262 })
      r.text(b, x + w - 26, y + 58 + i * 50, 27, PAPER, { weight: 0.44, align: 1 })
    })
  }],
  beach: [128, 128, (r, x, y) => {
    board(r, x + 2, y + 2, 124, 124, BLUE)
    r.shape(x + 22, y + 22, x + 106, y + 66, PAPER, (px, py) => Math.max(Math.hypot(px - x - 64, py - y - 64) - 40, py - y - 60))
    r.line([[x + 64, y + 56], [x + 56, y + 100]], 5, PAPER)
    wave(r, x + 24, y + 104, 80, PAPER, 6)
  }],
  beacon: [128, 128, (r, x, y) => {
    board(r, x + 2, y + 2, 124, 124, [112, 66, 34])
    r.poly([[x + 52, y + 46], [x + 76, y + 46], [x + 84, y + 104], [x + 44, y + 104]], PAPER)
    r.rect(x + 54, y + 26, 20, 16, PAPER)
    r.poly([[x + 50, y + 26], [x + 64, y + 14], [x + 78, y + 26]], PAPER)
    for (const s of [-1, 1]) for (const k of [-1, 1]) r.line([[x + 64 + s * 20, y + 34 + k * 4], [x + 64 + s * 44, y + 34 + k * 13]], 5, AMBER)
  }],
  marina: [128, 128, (r, x, y) => {
    board(r, x + 2, y + 2, 124, 124, BLUE)
    r.poly([[x + 60, y + 18], [x + 60, y + 78], [x + 26, y + 78]], PAPER)
    r.poly([[x + 68, y + 30], [x + 68, y + 78], [x + 100, y + 78]], PAPER)
    r.poly([[x + 22, y + 84], [x + 106, y + 84], [x + 92, y + 104], [x + 34, y + 104]], PAPER)
  }],
  pier: [512, 96, (r, x, y, w, h) => {
    r.rect(x, y, w, h, [16, 74, 92])
    r.rect(x + 6, y + 6, w - 12, 4, AMBER)
    r.rect(x + 6, y + h - 10, w - 12, 4, AMBER)
    r.text('SUNSET PIER', x + w / 2, y + 67, 46, PAPER, { align: 0.5, weight: 0.56, tracking: 5, fit: w - 50 })
  }],
  guard: [256, 64, (r, x, y, w, h) => {
    r.rect(x, y, w, h, [214, 44, 30])
    r.text('LIFEGUARD', x + w / 2, y + 45, 32, PAPER, { align: 0.5, weight: 0.58, tracking: 2, fit: w - 24 })
  }],
  bar: [256, 64, (r, x, y, w, h) => {
    r.rect(x, y, w, h, [18, 128, 124])
    r.text('LA OLA BAR', x + w / 2, y + 45, 30, PAPER, { align: 0.5, weight: 0.5, tracking: 2, fit: w - 24 })
  }],
  surf: [128, 128, (r, x, y) => {
    r.poly([[x + 64, y + 2], [x + 126, y + 64], [x + 64, y + 126], [x + 2, y + 64]], INK)
    r.poly([[x + 64, y + 8], [x + 120, y + 64], [x + 64, y + 120], [x + 8, y + 64]], AMBER)
    r.line([[x + 36, y + 84], [x + 58, y + 78], [x + 92, y + 80]], 7, INK)
    r.disc(x + 70, y + 34, 8, INK)
    r.line([[x + 66, y + 46], [x + 58, y + 60], [x + 72, y + 68], [x + 68, y + 78]], 8, INK)
    r.line([[x + 46, y + 48], [x + 64, y + 50], [x + 86, y + 44]], 6, INK)
  }]
}

// --- houses -------------------------------------------------------------------------------
/** Panorama window with slim frames; stands with its centre in the frame. */
function glazing(put, w, h, x, y, z, ry = 0, panes = Math.max(1, Math.round(w / 1.7))) {
  put(block(w, h, 0.1), GLASS, x, y, z, ry)
  const [c, s] = [Math.cos(ry), Math.sin(ry)]
  for (let i = 0; i <= panes; i++) {
    const u = -w / 2 + (w * i) / panes
    put(block(0.07, h, 0.16), DARK, x + u * c, y, z - u * s, ry)
  }
  put(block(w + 0.1, 0.08, 0.17), DARK, x, y + h / 2, z, ry)
}

/** Post and rail balustrade from a to b in the plane of the frame. */
function railing(put, a, b, y, style = TRIM, gap = 1.5) {
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]]
  const l = Math.hypot(dx, dz)
  const ry = Math.atan2(-dz, dx)
  const [cx, cz] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  put(block(l, 0.07, 0.09), style, cx, y + 1, cz, ry)
  for (const h of [0.35, 0.68]) put(block(l, 0.035, 0.035), style, cx, y + h, cz, ry)
  const n = Math.max(1, Math.round(l / gap))
  for (let i = 0; i <= n; i++) put(block(0.06, 1, 0.06), style, a[0] + (dx * i) / n, y + 0.5, a[1] + (dz * i) / n, ry)
}

function lounger(put, x, y, z, ry, color) {
  const c = { color, rough: 0.9 }
  const [s, k] = [Math.sin(ry), Math.cos(ry)]
  put(block(0.66, 0.1, 1.3), c, x, y + 0.34, z, ry)
  put(block(0.66, 0.1, 0.72), c, x - s * 0.92, y + 0.52, z - k * 0.92, ry, 0.62)
  for (const q of [-0.45, 0.45]) put(block(0.6, 0.3, 0.06), TRIM, x + s * q, y + 0.15, z + k * q, ry)
}

const wedges = (r, h, n, odd) => {
  const g = new Geo(64, 96)
  for (let i = odd; i < n; i += 2) append(g, lathe([[-0.22, r], [-0.03, r * 1.02], [h * 0.7, r * 0.44], [h, 0.02]], 1, { arc: 6.2832 / n, start: (i * 6.2832) / n }))
  return bothSides(transform(g, M.rz(Math.PI / 2)))
}
const canopy = [wedges(1.35, 0.5, 10, 0), wedges(1.35, 0.5, 10, 1)]
function parasol(kit, m, color = CORAL, tilt = 0.12) {
  const t = M.mul(m, M.rx(tilt))
  kit.add(pole([0, -0.4, 0], [0, 2.5, 0], 0.03, 5), TRIM, t)
  kit.add(canopy[0], { color, rough: 0.9 }, M.mul(t, M.t(0, 2.05, 0)))
  kit.add(canopy[1], { color: [0.72, 0.7, 0.66], rough: 0.9 }, M.mul(t, M.t(0, 2.05, 0)))
}
export function beachSet(kit, m, color) {
  parasol(kit, m, color)
  const put = builder(kit, m)
  for (const s of [-1, 1]) lounger(put, s * 1.05, 0, 0.5, Math.PI + s * 0.12, s > 0 ? color : [0.68, 0.66, 0.62])
}

/** Pool with coping, water slightly below the terrace. */
function pool(put, w, d, x, y, z) {
  put(block(w, 0.1, d), POOL, x, y - 0.03, z)
  for (const s of [-1, 1]) {
    put(block(w + 1, 0.16, 0.5), TRIM, x, y + 0.02, z + s * (d / 2 + 0.25))
    put(block(0.5, 0.16, d), TRIM, x + s * (w / 2 + 0.25), y + 0.02, z)
  }
}

/** Terrace on a stone base that levels the slope. y = 0 is the paved surface. */
function terrace(put, w, d, z, deep) {
  put(block(w, deep, d), STONE, 0, -deep / 2 - 0.12, z)
  put(block(w + 0.5, 0.26, d + 0.5), TRIM, 0, -0.17, z)
  put(block(w - 0.7, 0.08, d - 0.7), PAVE, 0, -0.02, z)
}

/** Modern villa: white cubes, cantilevered roofs, panorama windows, pool in front. */
export function villa(kit, m, { w = 15, d = 9, seed = 0, deep = 5, flip: mirror = false } = {}) {
  const put = builder(kit, m)
  const s = mirror ? -1 : 1
  const H = 3.2
  terrace(put, w + 9, d + 13, 3.4, deep)
  // ground floor with a wood clad wing, upper floor set back to one side
  put(block(w, H, d), WHITE, 0, H / 2, -1)
  put(block(w * 0.3, H - 0.5, 0.14), TEAK, -s * w * 0.34, (H - 0.5) / 2, d / 2 - 0.96)
  glazing(put, w * 0.58, H - 0.7, s * w * 0.15, (H - 0.7) / 2 + 0.05, d / 2 - 0.98)
  put(block(w + 2, 0.34, d + 3), TRIM, 0, H + 0.17, -0.2)
  const uw = w * 0.64
  const ux = s * w * 0.16
  put(block(uw, H - 0.2, d * 0.74), WHITE, ux, H * 1.5 + 0.24, -1.6)
  glazing(put, uw * 0.76, H - 1, ux, H * 1.5 + 0.12, d * 0.37 - 1.56)
  put(block(uw + 2.4, 0.3, d * 0.74 + 2.6), TRIM, ux, H * 2 + 0.28, -1.1)
  railing(put, [-w / 2 - 0.8, d / 2 + 1.1], [w / 2 + 0.8, d / 2 + 1.1], H + 0.34)
  for (const x of [-1, 1]) {
    put(block(0.26, H, 0.26), TRIM, (x * w) / 2 + x * 0.6, H / 2, d / 2 + 0.9)
    glazing(put, d * 0.42, H - 1.2, x * (w / 2 + 0.01), H * 0.52, -1.2, Math.PI / 2, 2)
  }
  put(block(1.1, H + 1.4, 1.5), STONE, -s * w * 0.42, H * 1.5 + 0.8, -1.8)
  // pergola beside the pool
  for (const x of [0, 3.2]) for (const z of [0, 3]) put(block(0.16, 2.5, 0.16), TEAK, -s * (w * 0.5 + 0.9 - x), 1.25, d / 2 + 2.4 + z)
  for (let i = 0; i < 7; i++) put(block(4.2, 0.12, 0.1), TEAK, -s * (w * 0.5 - 0.7), 2.55, d / 2 + 2.2 + i * 0.56)
  pool(put, w * 0.55, 3.4, s * w * 0.16, 0.02, d / 2 + 4.3)
  for (let i = 0; i < 3; i++) lounger(put, s * (w * 0.02 + i * 1.5), 0.02, d / 2 + 7.4, 0, i % 2 ? TURQUOISE : [0.68, 0.66, 0.62])
  railing(put, [-w / 2 - 4.2, d / 2 + 5.3], [w / 2 + 4.2, d / 2 + 5.3], 0.02)
  // hedges and flowers soften the corners
  put(block(3.6, 1.3, 1.2), HEDGE, -s * (w / 2 + 2.4), 0.6, d / 2 + 4.4)
  put(block(4.4, 0.9, 1), seed % 2 ? BLOOM : HEDGE, s * (w / 2 + 2.2), 0.42, d / 2 - 0.4)
  for (const x of [-1, 1]) put(globe, GLOBE, x * (w / 2 + 3.9), 1.2, d / 2 + 5.2)
  kit.terraces?.push(M.apply(m, [0, 0, d / 2 + 2.6]))
}

const arch = (w, h, n = 7) => [[-w / 2, 0], [w / 2, 0], ...Array.from({ length: n + 1 }, (_, i) => [(Math.cos((i / n) * Math.PI) * w) / 2, h - w / 2 + (Math.sin((i / n) * Math.PI) * w) / 2])]

/** Hacienda with tiled roofs, arcade and a bell tower. */
export function hacienda(kit, m, { w = 14, d = 9, deep = 5, flip: mirror = false, tone = CREAM } = {}) {
  const put = builder(kit, m)
  const s = mirror ? -1 : 1
  const H = 5.6
  terrace(put, w + 9, d + 12, 2.6, deep)
  const wing = (bw, bh, bd, rise, x, z, ry) => {
    const q = builder(kit, M.mul(m, M.t(x, 0, z), M.ry(ry)))
    q(block(bw, bh, bd), tone, 0, bh / 2, 0)
    for (const e of [1, -1]) q(gableWall(bw, rise), tone, 0, bh, (e * bd) / 2, e > 0 ? 0 : Math.PI)
    q(gable(bw + 1.3, (rise * (bw + 1.3)) / bw, bd + 1.2, 0.2), TILE, 0, bh - 0.12, 0)
  }
  wing(d, H, w, 2, 0, -1.4, Math.PI / 2)
  wing(6.4, 3.6, 8, 1.5, s * (w * 0.5 - 1.2), 4, 0)
  // arcade with a terrace on top
  const aw = w * 0.52
  put(block(aw, 3, 2.6), tone, -s * w * 0.18, 1.5, d / 2 - 0.2)
  put(block(aw + 0.4, 0.22, 2.9), TRIM, -s * w * 0.18, 3.05, d / 2 - 0.2)
  for (let i = 0; i < 4; i++) put(extrude(arch(aw * 0.19, 2.45), 0.12), ROOM, -s * w * 0.18 + (i - 1.5) * aw * 0.24, 0, d / 2 + 1.08)
  railing(put, [-s * w * 0.18 - aw / 2, d / 2 + 1.1], [-s * w * 0.18 + aw / 2, d / 2 + 1.1], 3.14, DARK)
  const pane = { ...GLASS, alpha: 0.85 }
  for (let i = 0; i < 3; i++) put(extrude(arch(1.1, 1.7), 0.14), pane, -s * w * 0.18 + (i - 1) * aw * 0.34, 3.35, d / 2 - 1.38)
  for (const x of [-1.5, 1.5]) put(extrude(arch(1.1, 1.8), 0.14), pane, s * (w * 0.5 - 1.2) + x, 0.8, 8.02)
  for (const x of [-1, 1]) for (const z of [-3, 0]) put(block(0.14, 1.4, 1.1), pane, (x * w) / 2, 3.9, z - 0.4)
  // tower
  put(block(3.4, 9.4, 3.4), tone, -s * (w * 0.5 - 1), 4.7, -2.4)
  put(turned([[0, 2.75], [0.12, 2.75], [1.7, 0.05]], 4, { start: Math.PI / 4 }), TILE, -s * (w * 0.5 - 1), 9.35, -2.4)
  for (let i = 0; i < 4; i++) put(extrude(arch(1, 1.6), 0.1), ROOM, -s * (w * 0.5 - 1) + Math.sin((i * Math.PI) / 2) * 1.68, 7.2, -2.4 + Math.cos((i * Math.PI) / 2) * 1.68, (i * Math.PI) / 2)
  pool(put, w * 0.42, 3, -s * w * 0.2, 0.02, d / 2 + 4)
  put(block(5, 1, 0.9), BLOOM, s * (w / 2 + 2), 0.46, d / 2 + 2.2)
  put(block(w * 0.5, 0.9, 0.8), BLOOM, -s * w * 0.2, 0.4, d / 2 + 6.4)
  for (const x of [-1, 1]) put(globe, GLOBE, x * (w / 2 + 3.6), 1, d / 2 + 4.6)
  kit.terraces?.push(M.apply(m, [0, 0, d / 2 + 2.6]))
}

/** Small white house for distant hillsides. */
export function cottage(kit, m, { w = 8, d = 6, h = 4.4, flat = false, vis }) {
  const put = builder(kit, m, vis)
  put(block(w, h + 3, d), WHITE, 0, h / 2 - 1.5, 0)
  if (flat) put(block(w * 0.5, 2.6, d * 0.7), WHITE, w * 0.2, h + 1.3, -0.4)
  else {
    for (const s of [1, -1]) put(gableWall(d, 1.3), WHITE, (s * w) / 2, h, 0, (s * Math.PI) / 2)
    put(gable(d + 1, 1.5, w + 0.9, 0.2), TILE, 0, h - 0.12, 0, Math.PI / 2)
  }
  for (const x of [-0.3, 0.02, 0.32]) put(block(1.3, 1.5, 0.1), { ...GLASS, alpha: 0.9 }, x * w, h * 0.56, d / 2)
}

// --- seafront -----------------------------------------------------------------------------
/** Striped tower with gallery and lantern, keeper's house and wall. Returns the lamp height. */
export function lighthouse(kit, m, { h = 22 } = {}) {
  const put = builder(kit, m)
  const r = y => lerp(3, 1.95, (y / h) ** 0.8)
  put(turned([[-3, 4.1], [0.5, 4], [0.9, 3.4], [0.9, 0]], 20), STONE)
  const red = { color: [0.55, 0.045, 0.03], rough: 0.6, surf: SURF.plaster }
  for (let i = 0; i < 5; i++) {
    const [a, b] = [0.85 + (i * (h - 0.85)) / 5, 0.85 + ((i + 1) * (h - 0.85)) / 5]
    put(turned([[a, r(a)], [b, r(b)]], 20), i % 2 ? red : WHITE)
  }
  put(turned([[h - 0.9, r(h)], [h - 0.1, 2.9], [h + 0.2, 2.9], [h + 0.22, 0]], 20), TRIM)
  const ring = y => tube(Array.from({ length: 20 }, (_, i) => [Math.cos(i * 0.31416) * 2.75, y, Math.sin(i * 0.31416) * 2.75]), 0.035, 4, { closed: true, caps: false })
  for (const y of [0.75, 1.25]) put(ring(h + y), DARK)
  for (let i = 0; i < 12; i++) put(pole([Math.cos(i * 0.5236) * 2.75, h + 0.2, Math.sin(i * 0.5236) * 2.75], [Math.cos(i * 0.5236) * 2.75, h + 1.25, Math.sin(i * 0.5236) * 2.75], 0.03, 4), DARK)
  // lantern
  put(turned([[h + 0.2, 1.5], [h + 1, 1.5], [h + 1, 0]], 14), red)
  put(turned([[h + 1, 1.4], [h + 3.1, 1.4]], 14), { color: [0.16, 0.18, 0.18], rough: 0.08, metal: 0.2, surf: SURF.glass, glow: GLOW.lamps, alpha: 0.5 })
  for (let i = 0; i < 7; i++) put(pole([Math.cos(i * 0.8976) * 1.42, h + 1, Math.sin(i * 0.8976) * 1.42], [Math.cos(i * 0.8976) * 1.42, h + 3.1, Math.sin(i * 0.8976) * 1.42], 0.05, 4), DARK)
  put(turned([[h + 3, 1.75], [h + 3.15, 1.75], [h + 3.9, 1.1], [h + 4.5, 0.25], [h + 5, 0.28], [h + 5.2, 0.02]], 14), red)
  for (const [y, a] of [[4, 0], [9.5, 0.4], [15, -0.3]]) put(block(0.7, 1.2, 0.2), DARK, Math.sin(a) * r(y), y, Math.cos(a) * r(y), a)
  put(block(1.2, 2.2, 0.3), { ...TEAK, color: [0.05, 0.16, 0.2] }, 0, 1.9, r(1.5) + 0.02)
  // keeper's house
  const q = builder(kit, M.mul(m, M.t(7.6, 0, 1.4), M.ry(-0.5)))
  q(block(5, 4.4, 7), WHITE, 0, 1, 0)
  for (const s of [1, -1]) q(gableWall(5, 1.7), WHITE, 0, 3.2, s * 3.5, s > 0 ? 0 : Math.PI)
  q(gable(5.9, 2, 7.8), { ...TILE, color: [0.4, 0.06, 0.04] }, 0, 3.05, 0)
  for (const z of [-2, 0.2, 2.2]) for (const s of [-1, 1]) q(block(0.1, 1.2, 0.9), { ...GLASS, alpha: 0.9 }, s * 2.5, 1.7, z)
  q(block(0.8, 1.6, 0.8), STONE, 1, 4.6, -1.8)
  return h + 2
}

/** Hut on stilts with ramp and flag. */
export function lifeguard(kit, m, signs, { color = [0.05, 0.36, 0.44] } = {}) {
  const put = builder(kit, m)
  const Y = 1.9
  for (const x of [-1.5, 1.5]) for (const z of [-1.3, 1.3]) put(block(0.2, Y + 0.8, 0.2), DRIFT, x, Y / 2 - 0.4, z)
  for (const z of [-1.3, 1.3]) put(pole([-1.5, 0.1, z], [1.5, Y - 0.2, z], 0.05, 4), DRIFT)
  put(block(4.4, 0.16, 4.2), DRIFT, 0, Y, 0.4)
  put(block(2.9, 2.3, 2.5), { color, rough: 0.75, surf: SURF.planks }, 0, Y + 1.2, -0.3)
  put(block(3, 0.16, 2.6), TRIM, 0, Y + 0.2, -0.3)
  put(block(4.1, 0.14, 4), { color: [0.72, 0.7, 0.66], rough: 0.8 }, 0, Y + 2.62, 0.1, 0, 0.1)
  put(block(2.2, 1, 0.1), { ...GLASS, glow: 0 }, 0, Y + 1.4, 0.96)
  for (const s of [-1, 1]) put(block(0.1, 1, 1.5), { ...GLASS, glow: 0 }, s * 1.46, Y + 1.4, -0.3)
  put(face(2.6, 0.65, signs.uv('guard'), 0), { color: [1, 1, 1], surf: SURF.sign }, 0, Y + 2.2, 1.0)
  railing(put, [-2.15, 2.4], [2.15, 2.4], Y + 0.06, TRIM, 1.1)
  railing(put, [-2.15, -1.6], [-2.15, 2.4], Y + 0.06, TRIM, 1.3)
  put(block(1.2, 0.1, 4.4), DRIFT, 2.9, Y / 2, 0.4 - 1, 0, 0.44)
  put(pole([-1.8, Y, -1.3], [-1.8, Y + 5.2, -1.3], 0.035, 5), TRIM)
  put(block(1.3, 0.8, 0.02), { color: SUN, rough: 0.9, surf: SURF.fabric }, -1.12, Y + 4.7, -1.3)
  put(box(0.2, 1.5, 0.6, 0.09, 2), { color: CORAL, rough: 0.5 }, -1.62, Y + 1.1, -0.2)
}

const surfboard = transform(extrude(Array.from({ length: 14 }, (_, i) => {
  const a = (i / 14) * 6.2832
  return [Math.sin(a) * 0.29 * (1 - 0.22 * Math.cos(a)), Math.cos(a) * 1.15]
}), 0.06, 0.02), M.t(0, 1.15, 0))
function surfboards(kit, m, n = 5) {
  const colors = [CORAL, [0.72, 0.7, 0.66], TURQUOISE, SUN, NAVY, [0.72, 0.5, 0.4]]
  const put = builder(kit, m)
  put(block(n * 0.72 + 0.4, 0.1, 0.1), DRIFT, 0, 1.25, -0.16)
  for (const s of [-1, 1]) put(block(0.1, 1.5, 0.1), DRIFT, s * (n * 0.36 + 0.1), 0.6, -0.16)
  for (let i = 0; i < n; i++) put(surfboard, { color: colors[i % 6], rough: 0.25 }, (i - (n - 1) / 2) * 0.72, 0, 0.12, 0, -0.14)
}

/** Open bar below a thatched roof. */
export function beachBar(kit, m, signs) {
  const put = builder(kit, m)
  put(block(9, 0.7, 7.4), DRIFT, 0, -0.2, 0)
  for (const x of [-3.4, 0, 3.4]) for (const z of [-2.6, 2.6]) put(pole([x, 0, z], [x, 3, z], 0.12, 6), DRIFT)
  put(bothSides(turned([[2.35, 5.8], [2.55, 5.9], [4.6, 1.2], [5, 0.1]], 12)), STRAW)
  put(block(5.6, 1.15, 0.7), TEAK, 0, 0.72, 0.9)
  put(block(6, 0.09, 1), { color: [0.5, 0.36, 0.22], rough: 0.5, surf: SURF.planks }, 0, 1.34, 0.95)
  put(block(5, 2.1, 0.4), TEAK, 0, 1.2, -1.8)
  for (let i = 0; i < 14; i++) put(block(0.1, 0.34, 0.1), { color: [[0.1, 0.3, 0.12], [0.5, 0.2, 0.05], [0.5, 0.5, 0.48], [0.05, 0.2, 0.3]][i % 4], rough: 0.15 }, -2.2 + i * 0.34, 1.7, -1.55)
  for (let i = 0; i < 5; i++) put(turned([[0.15, 0.05], [0.72, 0.04], [0.72, 0.2], [0.8, 0.2], [0.8, 0]], 7), TRIM, -2.2 + i * 1.1, 0, 1.9)
  for (const x of [-2.4, 0, 2.4]) put(globe, GLOBE, x, 2.3, 1.6)
  put(face(3.4, 0.85, signs.uv('bar'), 0), { color: [1, 1, 1], surf: SURF.sign, glow: GLOW.lamps, alpha: 0.3 }, 0, 2.5, 4.6)
  surfboards(kit, M.mul(m, M.t(6.4, 0, 1.4), M.ry(-0.5)), 5)
}

/** Tiers with spectators facing +z, striped canopy above. */
export function grandstand(kit, m, { w = 18, rows = 6, color = TURQUOISE } = {}) {
  const put = builder(kit, m)
  const rise = 0.5
  put(block(w, 1.1, 0.16), { color, rough: 0.5 }, 0, 0.75, 0.08)
  for (let i = 0; i < rows; i++) {
    const y = 0.35 + i * rise
    put(block(w, y + 0.6, 0.86), CONCRETE, 0, y / 2 - 0.3, -0.5 - i * 0.86)
    // the row in front hides the legs, faces end just above the heads
    put(face(w, 0.88, [0, i * 0.8, w * 0.8, i * 0.8 + 0.744]), { color: [0.5, 0.5, 0.5], surf: SURF.crowd }, 0, y + 0.44, -0.5 - i * 0.86)
  }
  const back = -0.2 - rows * 0.86
  put(block(w, rows * rise + 2.3, 0.14), WHITE, 0, (rows * rise + 1.7) / 2, back)
  const n = Math.round(w / 6)
  for (let i = 0; i <= n; i++) {
    const x = -w / 2 + (w * i) / n
    put(pole([x, 0, back - 0.1], [x, rows * rise + 3.4, back - 0.1], 0.09, 6), STEEL)
    put(pole([x, rows * rise + 2.4, back - 0.1], [x, rows * rise + 3.6, 0.2], 0.06, 5), STEEL)
  }
  const roof = block(w + 1, 0.12, rows * 0.86 + 1.4, { bottom: true })
  put(roof, { color, rough: 0.7, surf: SURF.stripes }, 0, rows * rise + 3.4, back / 2 + 0.2, 0, -0.07)
}

/** Tall fabric flag for the start area. */
export function flag(kit, m, color) {
  const put = builder(kit, m)
  put(pole([0, -0.3, 0], [0, 6.2, 0], 0.045, 6), TRIM)
  put(block(0.95, 4.2, 0.02), { color, rough: 0.9, surf: SURF.fabric }, 0.52, 3.9, 0)
  put(block(0.95, 0.5, 0.024), { color: [0.72, 0.7, 0.66], rough: 0.9, surf: SURF.fabric }, 0.52, 4.9, 0)
}

/** Large advertising board on steel legs with lamps. */
export function billboard(kit, m, signs, name, { w = 9, h = 3, lift = 3.2 } = {}) {
  const put = builder(kit, m)
  const [pw, ph] = signs.size(name)
  const fw = Math.min(w, (h * pw) / ph)
  put(block(w + 0.4, h + 0.4, 0.3), TRIM, 0, lift + h / 2, -0.17)
  put(block(w, h, 0.06), DARK, 0, lift + h / 2, 0)
  put(face(fw, (fw * ph) / pw, signs.uv(name), 0.04), { color: [1, 1, 1], surf: SURF.sign, glow: GLOW.lamps, alpha: 0.5 }, 0, lift + h / 2, 0)
  for (const x of [-w * 0.32, w * 0.32]) {
    put(pole([x, -1.5, -0.4], [x, lift + h * 0.8, -0.4], 0.13, 7), STEEL)
    put(pole([x, 0, -2.2], [x, lift + h * 0.4, -0.4], 0.07, 5), STEEL)
    put(pole([x, lift - 0.1, 0], [x, lift - 0.35, 1.1], 0.03, 4), STEEL)
    put(block(0.5, 0.12, 0.2), GLOBE, x, lift - 0.3, 1.1)
  }
}

/** Pleasure pier: the frame stands at the shore end, -z runs out to sea, y = 0 is the deck. */
export function pier(kit, m, signs, { length = 84, width = 6.4, head = 24, depth = 10 } = {}) {
  const put = builder(kit, m, [1, 1])
  const deck = { ...DRIFT, color: [0.36, 0.28, 0.2] }
  const pile = { color: [0.12, 0.095, 0.07], rough: 0.95 }
  const white = { color: [0.72, 0.7, 0.66], rough: 0.6 }
  const plate = (w, d, x, z) => {
    put(lengthwise(block(w, 0.24, d)), deck, x, -0.12, z)
    for (const q of [-0.42, 0, 0.42]) put(block(0.24, 0.42, d), pile, x + q * w, -0.44, z)
  }
  const bent = (w, z, n) => {
    for (let i = 0; i < n; i++) put(pole([0, -depth, 0], [0, -0.3, 0], 0.2, 6), pile, -w / 2 + 0.5 + ((w - 1) * i) / (n - 1), 0, z)
    put(block(w, 0.36, 0.3), pile, 0, -0.8, z)
    for (const s of [-1, 1]) put(pole([-s * (w / 2 - 0.5), -4.6, 0], [s * (w / 2 - 0.5), -1, 0], 0.07, 4), pile, 0, 0, z)
  }
  for (let z = 0; z < length; z += 12) plate(width, Math.min(12, length - z), 0, -z - Math.min(12, length - z) / 2)
  for (let z = 5; z < length; z += 7) bent(width, -z, 2)
  const zh = -length - head / 2
  plate(head, head, 0, zh)
  for (let z = 1.5; z < head; z += 7) bent(head, -length - z, 4)
  // railings with lamps
  const w2 = width / 2 - 0.12
  for (const s of [-1, 1]) {
    for (let z = 4; z < length; z += 20) railing(put, [s * w2, -z], [s * w2, -Math.min(length, z + 20)], 0, white, 2.5)
    railing(put, [s * (head / 2 - 0.12), -length], [s * (head / 2 - 0.12), -length - head], 0, white, 2.4)
    railing(put, [s * w2, -length], [s * (head / 2 - 0.12), -length], 0, white, 2.4)
  }
  railing(put, [-head / 2, -length - head + 0.12], [head / 2, -length - head + 0.12], 0, white, 2.4)
  const lamp = (x, z) => {
    put(pole([0, 0, 0], [0, 3.5, 0], 0.05, 6), white, x, 0, z)
    put(globe, GLOBE, x, 3.65, z)
  }
  for (let z = 10, i = 0; z < length; z += 12, i++) lamp(i % 2 ? w2 : -w2, -z)
  for (const x of [-1, 1]) for (const z of [0.5, head - 0.5]) lamp(x * (head / 2 - 0.4), -length - z)
  // entrance
  for (const s of [-1, 1]) {
    put(block(0.7, 5, 0.7), white, s * (width / 2 + 0.2), 2.5, -2)
    put(globe, GLOBE, s * (width / 2 + 0.2), 5.25, -2)
  }
  put(block(width + 1.6, 1.4, 0.24), { color: [0.02, 0.12, 0.16], rough: 0.5 }, 0, 4.4, -2)
  for (const ry of [0, Math.PI]) put(face(width - 0.5, ((width - 0.5) * 96) / 512, signs.uv('pier'), 0.14), { color: [1, 1, 1], surf: SURF.sign, glow: GLOW.lamps, alpha: 0.6 }, 0, 4.4, -2, ry)
  // pavilion with a round roof
  const px = -head * 0.24
  const pz = zh + head * 0.2
  put(turned([[0, 4.7], [3.3, 4.7]], 10), { color: [0.68, 0.66, 0.6], rough: 0.8, surf: SURF.planks }, px, 0, pz)
  put(turned([[0.9, 4.76], [2.6, 4.76]], 10), { ...GLASS, alpha: 1 }, px, 0, pz)
  put(turned([[3.1, 5.9], [3.3, 5.9], [5.6, 1.5], [5.6, 1.2], [6.6, 1.2], [6.6, 1.5], [7.7, 0.05]], 10), { color: [0.03, 0.24, 0.26], rough: 0.6, surf: SURF.shingles }, px, 0, pz)
  put(pole([0, 7.6, 0], [0, 11, 0], 0.05, 5), white, px, 0, pz)
  put(block(1.6, 0.9, 0.02), { color: CORAL, rough: 0.9, surf: SURF.fabric }, px + 0.82, 10.4, pz)
  // kiosks with awnings
  for (const [x, z, c] of [[head * 0.3, zh + head * 0.34, CORAL], [head * 0.3, zh - head * 0.36, SUN]]) {
    put(block(3.2, 2.7, 2.6), white, x, 1.35, z)
    put(block(3.9, 0.1, 1.9, { bottom: true }), { color: c, rough: 0.8, surf: SURF.stripes }, x - 1.9, 2.5, z, Math.PI / 2, 0.3)
    put(block(0.1, 1.1, 2.1), { ...GLASS, alpha: 0.9 }, x - 1.6, 1.6, z)
  }
}

/** Ferris wheel: static supports go into the kit, the wheel itself is returned as a mesh. */
export function ferrisWheel(kit, m, { r = 9, n = 12 } = {}) {
  const put = builder(kit, m, [1, 1])
  const H = r + 2.3
  const steel = { color: [0.7, 0.69, 0.66], rough: 0.4, metal: 0.1 }
  for (const z of [-1.6, 1.6]) {
    for (const s of [-1, 1]) put(pole([s * r * 0.48, 0, z * 1.35], [0, H, z], 0.17, 7), steel)
    put(pole([-r * 0.26, H * 0.45, z * 1.2], [r * 0.26, H * 0.45, z * 1.2], 0.09, 5), steel)
  }
  put(pole([0, H, -1.8], [0, H, 1.8], 0.22, 8), DARK)
  put(block(r * 1.2, 0.5, 4.8), { color: [0.02, 0.14, 0.18], rough: 0.6 }, 0, 0.25, 0)
  const colors = [CORAL, SUN, TURQUOISE, [0.7, 0.68, 0.63]]
  const mesh = kit.moving(k => {
    const circle = (q, z) => Array.from({ length: n * 3 }, (_, i) => [Math.cos((i / (n * 3)) * 6.2832) * q, Math.sin((i / (n * 3)) * 6.2832) * q, z])
    for (const z of [-0.95, 0.95]) {
      k.add(tube(circle(r, z), 0.085, 5, { closed: true, caps: false }), steel)
      k.add(tube(circle(r * 0.62, z), 0.045, 4, { closed: true, caps: false }), steel)
    }
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.2832
      const [c, s] = [Math.cos(a), Math.sin(a)]
      for (const z of [-0.95, 0.95]) k.add(pole([0, 0, z], [c * r, s * r, z], 0.045, 4), steel)
      k.add(pole([c * r, s * r, -0.95], [c * r, s * r, 0.95], 0.05, 4), steel)
      k.add(ellipsoid(0.92, 0.92, 0.78, 10, 7), { color: colors[i % 4], rough: 0.35 }, M.t(c * r, s * r, 0))
      k.add(ellipsoid(0.95, 0.4, 0.8, 10, 5), { ...GLASS, alpha: 0.5 }, M.t(c * r, s * r, 0))
      for (let q = 0; q < 4; q++) {
        const b = a + (q / 4 / n) * 6.2832
        for (const z of [-1.1, 1.1]) k.add(block(0.2, 0.2, 0.08), { color: q % 2 ? [1, 0.45, 0.2] : [1, 0.85, 0.6], surf: SURF.lamp, glow: GLOW.neon, alpha: 0.8 }, M.t(Math.cos(b) * r, Math.sin(b) * r, z))
      }
      for (let q = 1; q < 4; q++) for (const z of [-1.05, 1.05]) k.add(block(0.15, 0.15, 0.06), { color: [1, 0.35, 0.25], surf: SURF.lamp, glow: GLOW.neon, alpha: 0.7 }, M.t(c * r * q * 0.25, s * r * q * 0.25, z))
    }
  })
  const [x, y, z] = M.apply(m, [0, H, 0])
  mesh.position.set(x, y, z)
  const yaw = Math.atan2(m[2], m[0])
  mesh.rotation.order = 'YXZ'
  return time => mesh.rotation.set(0, yaw, time * 0.11)
}

// --- boats --------------------------------------------------------------------------------
/** Hull with the bow towards -z and the waterline at y = 0. */
function hull(l, b, h, draft = 0.35) {
  const beam = t => (b / 2) * (t < 0.55 ? lerp(0.74, 1, Math.sin((t / 0.55) * 1.5708)) : Math.max(Math.cos(((t - 0.55) / 0.45) * 1.5708), 0.001) ** 0.72)
  const sheer = t => h * (0.82 + 0.5 * t ** 2.2)
  const g = grid(10, 8, (t, v) => {
    const a = (v * 2 - 1) * 1.5708
    const k = 1 - Math.cos(a)
    const keel = lerp(-draft, 0.1, Math.max(0, t - 0.8) * 5)
    return [Math.sign(a) * Math.abs(Math.sin(a)) ** 0.75 * beam(t) * lerp(0.72, 1, k), lerp(keel, sheer(t), k ** 1.1), l * (0.5 - t) - t ** 3 * k * l * 0.05]
  })
  const deck = grid(10, 1, (t, v) => [(v * 2 - 1) * beam(t) * 0.99, sheer(t) - 0.06, l * (0.5 - t) - t ** 3 * l * 0.05], { flipped: true })
  return { hull: g, deck, sheer }
}

/** Sloop; sails up at sea, furled in the harbour. */
export function sailboat(kit, m, { l = 9.5, color = [0.7, 0.68, 0.64], sails = false, stripe = NAVY, vis = [1, 1] } = {}) {
  const put = builder(kit, m, vis)
  const b = l * 0.31
  const h = l * 0.105
  const { hull: g, deck, sheer } = hull(l, b, h, 0.3)
  put(g, { color, rough: 0.25 })
  put(deck, { ...TEAK, color: [0.42, 0.3, 0.18] })
  put(box(b * 0.52, 0.42, l * 0.34, 0.14, 1), { color: [0.7, 0.68, 0.64], rough: 0.3 }, 0, sheer(0.5) + 0.12, -l * 0.02)
  put(block(b * 0.54, 0.16, l * 0.24), { ...GLASS, alpha: 0.4 }, 0, sheer(0.5) + 0.16, -l * 0.02)
  const top = l * 1.3
  const mz = -l * 0.1
  put(pole([0, h, mz], [0, top, mz], 0.055, 6), TRIM)
  put(pole([0, h + 0.9, mz], [0, h + 0.95, l * 0.36], 0.05, 5), TRIM)
  for (const s of [-1, 1]) put(pole([s * b * 0.45, h, mz + 0.3], [0, top * 0.94, mz], 0.012, 3), STEEL)
  put(pole([0, h * 1.2, -l * 0.53], [0, top * 0.94, mz], 0.014, 3), STEEL)
  put(pole([0, h, l * 0.47], [0, top * 0.98, mz], 0.012, 3), STEEL)
  if (sails) {
    const cloth = { color: [0.74, 0.7, 0.62], rough: 0.9 }
    const [y0, y1] = [h + 1.05, top * 0.96]
    put(bothSides(grid(4, 6, (u, v) => [Math.sin(u * 2.6) * 0.5 * (1 - v * 0.7), lerp(y0, y1, v), mz + 0.08 + l * 0.44 * u * (1 - v ** 1.25)])), cloth)
    put(bothSides(grid(4, 6, (u, v) => {
      const fore = [0, lerp(h * 1.25, y1 * 0.9, v), lerp(-l * 0.52, mz - 0.05, v)]
      const aft = [0.1, lerp(h + 0.9, y1 * 0.9, v), lerp(mz + l * 0.06, mz - 0.05, v)]
      return [Math.sin(u * 2.8) * 0.55 * (1 - v), lerp(fore[1], aft[1], u), lerp(fore[2], aft[2], u)]
    })), cloth)
  } else put(tube([[0, h + 1.08, mz + 0.1], [0, h + 1.12, l * 0.34]], 0.14, 6), { color: stripe, rough: 0.9 })
  put(block(0.14, 0.14, 0.14), GLOBE, 0, top + 0.05, mz)
}

/** Motor yacht with flybridge. */
export function yacht(kit, m, { l = 17, vis = [1, 1] } = {}) {
  const put = builder(kit, m, vis)
  const b = l * 0.27
  const h = l * 0.115
  const white = { color: [0.74, 0.72, 0.68], rough: 0.2 }
  const { hull: g, deck, sheer } = hull(l, b, h, 0.5)
  put(g, white)
  put(deck, { ...TEAK, color: [0.42, 0.3, 0.18] })
  const y = sheer(0.4)
  put(box(b * 0.78, 1.5, l * 0.46, 0.35, 1), white, 0, y + 0.62, l * 0.02)
  put(box(b * 0.8, 0.62, l * 0.44, 0.2, 1), { ...GLASS, alpha: 0.4 }, 0, y + 0.8, 0)
  put(block(b * 0.84, 0.16, l * 0.5), white, 0, y + 1.42, l * 0.05)
  put(box(b * 0.62, 0.7, l * 0.22, 0.2, 1), white, 0, y + 1.8, 0)
  put(block(b * 0.64, 0.34, l * 0.18), { ...GLASS, alpha: 0.4 }, 0, y + 2.05, -l * 0.02)
  for (const s of [-1, 1]) put(pole([s * b * 0.36, y + 1.4, l * 0.2], [s * b * 0.24, y + 3.1, l * 0.13], 0.06, 5), white)
  put(block(b * 0.56, 0.12, 0.7), white, 0, y + 3.1, l * 0.13)
  put(pole([0, y + 3.1, l * 0.13], [0, y + 4.4, l * 0.15], 0.03, 4), white)
  put(block(0.16, 0.16, 0.16), GLOBE, 0, y + 4.45, l * 0.15)
  for (const s of [-1, 1]) put(pole([s * b * 0.36, y + 0.62, -l * 0.18], [s * b * 0.06, y + 0.95, -l * 0.49], 0.02, 4), STEEL)
}

/** Floating jetty from the shore along -z with fingers, mooring posts and low lamps. */
export function jetty(kit, m, { length = 36, vis = [1, 1] } = {}) {
  const put = builder(kit, m, vis)
  put(lengthwise(block(2.4, 0.5, length)), DRIFT, 0, 0.25, -length / 2)
  for (let z = 3; z < length; z += 8) {
    for (const s of [-1, 1]) {
      put(pole([0, -4, 0], [0, 2.1, 0], 0.13, 6), { color: [0.16, 0.12, 0.09], rough: 0.95 }, s * 1.35, 0, -z)
      put(block(5.2, 0.4, 0.8), DRIFT, s * 3.7, 0.2, -z - 4)
    }
    put(block(0.16, 0.9, 0.16), TRIM, z % 16 < 8 ? 1 : -1, 0.9, -z)
    put(block(0.2, 0.14, 0.2), GLOBE, z % 16 < 8 ? 1 : -1, 1.4, -z)
  }
}

// --- road ---------------------------------------------------------------------------------
/** Deck arch bridge with balustrades below and beside the road between b.start and b.end. */
export function archBridge(kit, path, b, level) {
  const { half } = path
  const q = {}
  const [from, to] = [b.start - 3, b.end + 3]
  const tone = { color: [0.56, 0.53, 0.47], rough: 0.85, surf: SURF.concrete }
  const pale = { color: [0.66, 0.63, 0.57], rough: 0.8, surf: SURF.plaster }
  const open = [1, 1]
  const y = s => path.at(s, q).y
  // the arch springs from the foot of the banks and touches the deck in the middle
  const rise = s => {
    const t = (s - from) / (to - from)
    return lerp(level + 0.4, y(s) - 2.5, 1 - (2 * t - 1) ** 2)
  }
  const under = -1.35
  const at = (s, lat, h) => {
    path.at(s, q)
    return M.mul(M.t(q.x + q.rx * lat, h, q.z + q.rz * lat), M.ry(q.yaw))
  }
  const n = Math.max(4, Math.round((to - from) / 4.6))
  for (const sg of [-1, 1]) {
    kit.add(sweep(path, from, to, sg, [[-0.4, -0.1], [0.42, -0.03], [0.44, 0.15], [1.72, 0.15], [1.72, -0.42], [1.5, -0.5], [1.5, under], [-half, under]], { step: 3 }), tone, null, open)
    kit.add(sweep(path, from, to, sg, [[1.02, 0.14], [1.02, 0.34], [1.56, 0.34], [1.56, 0.14]], { step: 3 }), pale, null, open)
    kit.add(sweep(path, from, to, sg, [[0.96, 0.86], [0.96, 1.04], [1.62, 1.04], [1.62, 0.86]], { step: 3, closed: true }), pale, null, open)
    const baluster = block(0.3, 0.54, 0.22)
    const count = Math.round((to - from) / 0.62)
    for (let i = 0; i <= count; i++) {
      const s = lerp(from + 0.3, to - 0.3, i / count)
      kit.add(baluster, pale, at(s, sg * (half + 1.29), y(s) + 0.6), open)
    }
    // rib with a box section that thins out towards the crown
    kit.add(sweep(path, from, to, sg, [0, 0, 0, 0], {
      step: 1.6,
      closed: true,
      shape: s => {
        const h = rise(s) - y(s)
        const t = 0.55 + 0.45 * Math.abs(((s - from) / (to - from)) * 2 - 1)
        return [[-1.1, h - t], [-1.1, h + t], [0.5, h + t], [0.5, h - t]]
      }
    }), tone, null, open)
    for (let i = 0; i <= n; i++) {
      const s = lerp(from + 0.6, to - 0.6, i / n)
      const [h0, h1] = [rise(s), y(s) + under]
      if (h1 - h0 > 0.5) kit.add(block(0.9, h1 - h0 + 0.4, 0.75), tone, at(s, sg * (half - 0.3), (h0 + h1) / 2), open)
    }
    // piers at both ends carry lamps
    for (const s of [from, to]) {
      const h = y(s)
      kit.add(block(1.5, h + 1.5 - level + 2, 2.6), tone, at(s, sg * (half + 1.32), (h + 1.5 + level - 2) / 2), open)
      kit.add(block(1.75, 0.22, 2.85), pale, at(s, sg * (half + 1.32), h + 1.55), open)
      kit.add(pole([0, 0, 0], [0, 1.6, 0], 0.07, 6), DARK, at(s, sg * (half + 1.32), h + 1.6), open)
      kit.add(ellipsoid(0.3, 0.3, 0.3, 10, 6), { ...GLOBE, alpha: 1 }, at(s, sg * (half + 1.32), h + 3.4), open)
    }
  }
  for (let i = 0; i <= n; i++) {
    const s = lerp(from + 0.6, to - 0.6, i / n)
    kit.add(block(half * 2 + 1, 0.8, 0.6), tone, at(s, 0, Math.min(rise(s), y(s) + under - 0.4)), open)
  }
  for (const s of [from - 1.4, to + 1.4]) kit.add(block(half * 2 + 4, y(s) - level + 2.4, 3.2), STONE, at(s, 0, (y(s) - 0.35 + level - 2.7) / 2), open)
}

/** White caps on all retaining walls and parapets along the course. */
export function coping(kit, land, style = WHITE) {
  const { path, WALL } = land
  const n = Math.round(path.length / 4)
  const kind = (i, sg) => {
    const h = i < n ? land.stepAt(((i + 0.5) / n) * path.length, sg) : 0
    return h > 0.3 ? 1 : h < -0.3 ? -1 : 0
  }
  for (const sg of [-1, 1]) {
    for (let i = 0; i < n; ) {
      const k = kind(i, sg)
      let j = i + 1
      while (j < n && j - i < 11 && kind(j, sg) === k) j++
      if (k) {
        const [a, b] = [(i / n) * path.length, (j / n) * path.length]
        const cap = k < 0 ? () => [[-0.52, 0.76], [-0.52, 0.93], [0.12, 0.93], [0.12, 0.68]] : s => {
          const h = Math.max(0.3, land.stepAt(Math.min(Math.max(s, a + 2), b - 2), sg))
          return [[-0.07, h + 0.12], [-0.07, h + 0.29], [0.64, h + 0.29], [0.64, h]]
        }
        kit.add(sweep(path, a, b, sg, cap(a), { x0: WALL, shape: cap }), style)
      }
      i = j
    }
  }
}

// --- moving air ---------------------------------------------------------------------------
/** Light beams of the lighthouse, seen against a dark sky. */
export function beacon(ctx, [x, y, z], strength) {
  const { THREE } = ctx
  const pos = []
  const uv = []
  const index = []
  const L = 170
  for (const turn of [0, Math.PI]) {
    for (const up of [0, 1]) {
      const a = pos.length / 3
      for (const [t, s] of [[0, -1], [0, 1], [1, 1], [1, -1]]) {
        const w = lerp(0.5, 9, t) * s
        const [px, py, pz] = [t * L, up ? w : -t * 3, up ? 0 : w]
        pos.push(px * Math.cos(turn), py, px * Math.sin(turn) + pz * Math.cos(turn))
        uv.push(t, s)
      }
      index.push(a, a + 1, a + 2, a, a + 2, a + 3)
    }
  }
  const g = ctx.own(new THREE.BufferGeometry())
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pos), 3))
  g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(uv), 2))
  g.setIndex(index)
  g.computeBoundingSphere()
  const material = ctx.own(
    shaderMaterial(ctx, {
      uniforms: { uPower: { value: strength } },
      vertex: 'varying vec2 vUv;\nvoid main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vAxW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; axFar(); }',
      fragment: /* glsl */ `
varying vec2 vUv;
uniform float uPower;
void main() {
  float a = 1.0 - vUv.y * vUv.y;
  a *= a * exp(-vUv.x * 3.2) * (1.0 - vUv.x) * uPower;
  gl_FragColor = vec4(vec3(1.0, 0.93, 0.78) * a, 1.0);
}`,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending
    })
  )
  const mesh = new THREE.Mesh(g, material)
  mesh.name = 'beacon'
  mesh.renderOrder = 920
  mesh.position.set(x, y, z)
  ctx.root.add(mesh)
  return time => (mesh.rotation.y = -time * 0.55)
}

/** Seagulls circling around places: list of { x, y, z, r }. One mesh, animated on the GPU. */
export function gulls(ctx, places, count = 14) {
  if (!places.length) return null
  const { THREE } = ctx
  const rand = makeRng('gulls')
  const pos = []
  const bird = []
  const way = []
  const index = []
  for (let i = 0; i < count; i++) {
    const c = places[i % places.length]
    const base = pos.length / 3
    // body as a thin rhombus, wings in two joints; x of `bird` is the share of the span
    const shape = [[0, 0, -0.42], [0.07, 0.03, 0], [0, 0, 0.36], [-0.07, 0.03, 0], [0.62, 0, -0.1], [0.6, 0, 0.16], [1.3, 0, 0.12], [-0.62, 0, -0.1], [-0.6, 0, 0.16], [-1.3, 0, 0.12], [0.05, 0.02, -0.14], [0.05, 0.02, 0.14], [-0.05, 0.02, -0.14], [-0.05, 0.02, 0.14]]
    const tri = [0, 3, 1, 1, 3, 2, 10, 11, 4, 4, 11, 5, 4, 5, 6, 12, 7, 13, 7, 8, 13, 7, 9, 8]
    const [r, y, a, v] = [c.r * (0.5 + rand() * 0.8), c.y + rand() * 9, rand() * 6.283, (rand() > 0.5 ? 1 : -1) * (6 + rand() * 3)]
    for (const [px, py, pz] of shape) {
      pos.push(px, py, pz)
      bird.push(Math.abs(px) / 1.3, i * 1.7, 0)
      way.push(c.x + (i % 3) * 4, y, c.z - (i % 4) * 3, r, a, v / r, 0, 0)
    }
    for (const k of tri) index.push(base + k)
  }
  const g = ctx.own(new THREE.BufferGeometry())
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pos), 3))
  g.setAttribute('aBird', new THREE.BufferAttribute(Float32Array.from(bird), 3))
  const w = new THREE.InterleavedBuffer(Float32Array.from(way), 8)
  g.setAttribute('aWay', new THREE.InterleavedBufferAttribute(w, 4, 0))
  g.setAttribute('aTurn', new THREE.InterleavedBufferAttribute(w, 4, 4))
  g.setIndex(index)
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6)
  const material = ctx.own(
    shaderMaterial(ctx, {
      vertex: /* glsl */ `
attribute vec3 aBird;
attribute vec4 aWay, aTurn;
varying float vUp;
void main() {
  float t = uAxTime * aTurn.y + aTurn.x;
  // flaps for a while, then glides
  float beat = sin(uAxTime * 7.0 + aBird.y * 4.0) * smoothstep(-0.2, 0.5, sin(uAxTime * 0.45 + aBird.y * 2.3));
  vec3 p = position;
  p.y += aBird.x * (0.16 + beat * 0.62) - aBird.x * aBird.x * (0.12 + beat * 0.22);
  float bank = sign(aTurn.y) * 0.38;
  p.xy = mat2(cos(bank), sin(bank), -sin(bank), cos(bank)) * p.xy;
  // flight direction is the tangent of the circle
  vec2 dir = vec2(-sin(t), cos(t)) * sign(aTurn.y);
  vec2 side = vec2(-dir.y, dir.x);
  vec3 w = vec3(aWay.x + cos(t) * aWay.w, aWay.y + sin(uAxTime * 0.3 + aBird.y) * 1.6, aWay.z + sin(t) * aWay.w * 0.8);
  w.xz += side * p.x - dir * p.z;
  w.y += p.y;
  vAxW = w;
  vUp = aBird.x;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`,
      fragment: /* glsl */ `
varying float vUp;
void main() {
  vec3 n = normalize(cross(dFdx(vAxW), dFdy(vAxW)));
  vec3 v = normalize(cameraPosition - vAxW);
  n *= sign(dot(n, v));
  vec3 a = mix(vec3(0.72), vec3(0.09), smoothstep(0.72, 0.9, vUp)) * (n.y > 0.0 ? 0.62 : 1.0);
  float d = dot(n, uAxSun);
  vec3 c = a * (uAxSunCol * 0.31831 * (max(d, 0.0) + max(-d, 0.0) * 0.35) + axAmbient(n));
  gl_FragColor = vec4(axTone(axFog(c, vAxW)), 1.0);
  #include <colorspace_fragment>
}`,
      side: THREE.DoubleSide
    })
  )
  const mesh = new THREE.Mesh(g, material)
  mesh.name = 'gulls'
  mesh.frustumCulled = false
  mesh.renderOrder = 27
  ctx.root.add(mesh)
  return mesh
}

/** Sea stack with undercut foot, ledges and a level top. Radius about 1, stands on y = 0. */
export function seaStack(seed, tall = 2.4) {
  const rand = makeRng('stack' + seed)
  const n = 20
  const [p1, p2, p3, p4] = Array.from({ length: 4 }, () => rand() * 6.283)
  const lobes = Array.from({ length: 5 }, (_, i) => [i + 2, rand() * 6.283, (0.24 / (i + 1.5)) * (0.5 + rand())])
  const ledge = Array.from({ length: 10 }, () => (rand() - 0.5) * 0.13)
  const lean = [(rand() - 0.5) * 0.5, (rand() - 0.5) * 0.5]
  // the walls end at uneven heights, a broken summit lies off the middle
  const rim = a => 0.66 + 0.17 * Math.cos(a - p1) + 0.07 * Math.cos(2 * a - p2) + 0.05 * Math.cos(5 * a - p3)
  const peak = [Math.cos(p1) * 0.2, Math.sin(p1) * 0.2]
  const walls = [-0.8, -0.04, 0.08, 0.2, 0.36, 0.52, 0.68, 0.84, 1]
  const roof = [0.86, 0.6, 0.32, 0]
  return grid(n, walls.length + roof.length - 1, (u, v) => {
    const k = Math.round(v * (walls.length + roof.length - 1))
    const a = u * 6.2832
    const t = k < walls.length ? walls[k] : 1
    let r = t < 0 ? 1.2 : lerp(1.04, 0.66, t ** 0.85) * (1 + ledge[k % 10])
    if (k === 2) r *= 0.9 // waves gnaw at the foot
    let q = 1
    for (const [f, p, h] of lobes) q += Math.cos(a * f + p + t * 1.3) * h
    r *= q
    let y = t * rim(a)
    let [x, z] = [Math.cos(a) * r, Math.sin(a) * r]
    if (k >= walls.length) {
      const c = roof[k - walls.length]
      x = lerp(peak[0], x, c)
      z = lerp(peak[1], z, c)
      y = lerp(0.97, y, c ** 1.4) + Math.cos(a * 3 + p4) * 0.05 * c * (1 - c) * 4
    }
    return [x + lean[0] * y, y * tall, z + lean[1] * y]
  }, { closeU: true, flipped: true })
}

/** Natural arch of unit half span, both feet stand in the water. */
export function seaArch(seed) {
  const rand = makeRng('arch' + seed)
  const [p1, p2, p3] = [rand() * 6.283, rand() * 6.283, rand() * 6.283]
  return grid(14, 18, (u, v) => {
    const phi = lerp(-0.42, 3.56, v)
    const a = u * 6.2832
    const c = Math.cos(phi)
    const s = Math.sin(phi)
    // the feet are massive, the crown carries a level remnant of the old cliff top
    const thick = (c > 0 ? 0.46 : 0.62) + 0.3 * smooth(0.55, -0.3, s) + Math.sin(phi * 7 + p1) * 0.035
    const rough = 1 + Math.cos(a * 3 + phi * 2 + p2) * 0.1 + Math.cos(a * 5 - phi * 5 + p3) * 0.07
    const out = Math.cos(a) * thick * rough
    const x = c * (1 + out)
    let y = s * (1.12 + out * 0.95)
    y = Math.min(y, 1.52 + 0.05 * Math.cos(x * 4 + p1) - Math.max(0, x) * 0.16)
    return [x, y, Math.sin(a) * thick * rough * 0.92 + Math.cos(phi * 2 + p2) * 0.08]
  }, { closeU: true })
}
