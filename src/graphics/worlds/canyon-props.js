// Man-made things of the desert highway: filling station with diner, telegraph line, cattle
// fences, railway bridge across the gorge, wind pump, oil pumps, billboards and road signs.
import { box, extrude, lathe, M, roundedRect, tube } from '../core/geo.js'
import { hash3, lerp, makeRng, TAU } from '../core/math.js'
import { block, GLOW, SURF } from './kit.js'
import { face } from './props.js'
import { words } from './signs.js'

const RUST = { color: [0.215, 0.092, 0.05], rough: 0.88, metal: 0.1, surf: SURF.metal }
const WOOD = { color: [0.2, 0.145, 0.105], rough: 0.92, surf: SURF.planks }
const POLE = { color: [0.13, 0.095, 0.07], rough: 0.95 }
const WIRE = { color: [0.05, 0.048, 0.05], rough: 0.7 }
const ZINC = { color: [0.4, 0.4, 0.39], rough: 0.55, metal: 0.65, surf: SURF.metal }
const CONCRETE = { color: [0.42, 0.37, 0.31], rough: 0.92, surf: SURF.concrete }
const DARK = { color: [0.035, 0.035, 0.038], rough: 0.7 }
const CREAM = { color: [0.62, 0.55, 0.43], rough: 0.8, surf: SURF.plaster }
const TEAL = { color: [0.09, 0.3, 0.29], rough: 0.55 }
const RED = { color: [0.46, 0.045, 0.03], rough: 0.45 }

// --- faces ---------------------------------------------------------------------------------------
const W = [240, 238, 230]
const INK = [24, 22, 22]
const mesa = (r, x, y, w, h, c) => r.poly([[x, y + h], [x + w * 0.1, y + h * 0.45], [x + w * 0.16, y + h * 0.42], [x + w * 0.18, y], [x + w * 0.52, y], [x + w * 0.55, y + h * 0.42], [x + w * 0.62, y + h * 0.5], [x + w * 0.74, y + h * 0.8], [x + w * 0.78, y + h * 0.3], [x + w * 0.86, y + h * 0.3], [x + w * 0.9, y + h * 0.8], [x + w, y + h]], c)
const plate = (r, x, y, w, h, c, edge = W) => {
  r.rect(x, y, w, h, edge, 10)
  r.rect(x + 5, y + 5, w - 10, h - 10, c, 7)
}
export const FACES = {
  mirage: [384, 128, (r, x, y, w, h) => {
    r.rect(x, y, w, h, [30, 12, 16])
    r.text('MIRAGE', x + 26, y + 84, 62, [255, 96, 60], { weight: 0.42, slant: 0.24, tracking: 3, fit: w - 60 })
    r.line([[x + 26, y + 104], [x + w - 34, y + 104]], 5, [80, 230, 220])
  }],
  diner: [256, 64, (r, x, y, w, h) => {
    r.rect(x, y, w, h, [16, 20, 26])
    r.text('DINER', x + 24, y + 46, 34, [90, 235, 225], { weight: 0.4, tracking: 6, fit: w - 48 })
  }],
  open: [192, 72, (r, x, y, w, h) => {
    r.rect(x, y, w, h, [26, 14, 14])
    r.text('OPEN 24H', x + 14, y + 47, 28, [255, 190, 70], { weight: 0.4, tracking: 2.4, fit: w - 28 })
  }],
  gorge: [320, 128, (r, x, y, w, h) => {
    plate(r, x, y, w, h, [104, 62, 36])
    mesa(r, x + 18, y + 22, 84, 40, W)
    words(r, x + 116, y + 56, w - 134, 30, [['RED GORGE', W, { weight: 0.5, tracking: 1.6 }]])
    words(r, x + 18, y + 104, w - 36, 24, [['SCENIC DRIVE', [236, 208, 160], { weight: 0.42, tracking: 2 }]])
  }],
  wells: [320, 128, (r, x, y, w, h) => {
    plate(r, x, y, w, h, [18, 92, 62])
    r.text('COPPER WELLS', x + 18, y + 54, 26, W, { weight: 0.48, tracking: 1.4, fit: 212 })
    r.text('14', x + w - 20, y + 54, 28, W, { weight: 0.5, align: 1 })
    r.text('DRY CREEK', x + 18, y + 102, 26, W, { weight: 0.48, tracking: 1.4, fit: 212 })
    r.text('38', x + w - 20, y + 102, 28, W, { weight: 0.5, align: 1 })
  }],
  services: [320, 128, (r, x, y, w, h) => {
    plate(r, x, y, w, h, [22, 66, 142])
    // petrol pump and cup
    r.rect(x + 26, y + 30, 38, 68, W, 5)
    r.rect(x + 33, y + 38, 24, 18, [22, 66, 142])
    r.line([[x + 64, y + 52], [x + 78, y + 60], [x + 78, y + 90], [x + 70, y + 90]], 5, W)
    r.rect(x + 104, y + 54, 40, 40, W, 9)
    r.ring(x + 148, y + 70, 12, 6, W)
    words(r, x + 184, y + 58, w - 204, 26, [['FUEL FOOD', W, { weight: 0.48 }]])
    words(r, x + 184, y + 98, w - 204, 26, [['800 M', W, { weight: 0.48 }]])
  }],
  route: [96, 112, (r, x, y, w, h) => {
    r.poly([[x + 8, y + 14], [x + 30, y + 20], [x + 48, y + 8], [x + 66, y + 20], [x + 88, y + 14], [x + 90, y + 58], [x + 76, y + 90], [x + 48, y + 108], [x + 20, y + 90], [x + 6, y + 58]], INK)
    r.poly([[x + 13, y + 20], [x + 31, y + 26], [x + 48, y + 15], [x + 65, y + 26], [x + 83, y + 20], [x + 85, y + 57], [x + 72, y + 86], [x + 48, y + 102], [x + 24, y + 86], [x + 11, y + 57]], W)
    r.text('DESERT', x + 48, y + 42, 13, INK, { weight: 0.5, align: 0.5, tracking: 1 })
    r.text('17', x + 48, y + 80, 36, INK, { weight: 0.6, align: 0.5 })
  }],
  cola: [384, 144, (r, x, y, w, h) => {
    r.rect(x, y, w, h, [186, 30, 24])
    r.poly([[x, y + h], [x, y + 104], [x + 130, y + 84], [x + 260, y + 118], [x + w, y + 88], [x + w, y + h]], [246, 226, 184])
    r.text('RATTLER', x + 22, y + 72, 52, [250, 236, 206], { weight: 0.62, slant: 0.26, tracking: 2, fit: 256 })
    r.text('COLA', x + 296, y + 72, 30, [250, 206, 90], { weight: 0.5, slant: 0.26, fit: 70 })
    r.text('ICE COLD SINCE 1949', x + 24, y + 130, 17, [150, 28, 22], { weight: 0.5, tracking: 2.4, fit: 230 })
  }],
  motel: [384, 144, (r, x, y, w, h) => {
    r.rect(x, y, w, h, [38, 128, 132])
    r.disc(x + 316, y + 56, 34, [250, 190, 84])
    mesa(r, x + 210, y + 66, 170, 50, [170, 74, 46])
    r.rect(x, y + 112, w, 32, [28, 34, 44])
    r.text('MIRAGE', x + 20, y + 52, 40, [252, 244, 224], { weight: 0.6, slant: 0.16, tracking: 2, fit: 190 })
    r.text('MOTEL', x + 20, y + 96, 34, [255, 214, 120], { weight: 0.5, tracking: 5, fit: 170 })
    r.text('POOL - AIR CON - 12 KM AHEAD', x + 20, y + 134, 16, W, { weight: 0.44, tracking: 1.6, fit: w - 40 })
  }],
  gems: [384, 144, (r, x, y, w, h) => {
    r.rect(x, y, w, h, [236, 214, 168])
    r.rect(x, y, w, 14, [160, 62, 34])
    r.rect(x, y + h - 14, w, 14, [160, 62, 34])
    r.poly([[x + 22, y + 66], [x + 44, y + 38], [x + 82, y + 38], [x + 104, y + 66], [x + 63, y + 116]], [54, 150, 146])
    r.poly([[x + 44, y + 66], [x + 63, y + 38], [x + 82, y + 66], [x + 63, y + 116]], [126, 208, 196])
    r.text('DUSTY JOE', x + 124, y + 66, 38, [110, 36, 22], { weight: 0.62, tracking: 1.6, fit: 240 })
    r.text('ROCKS + GEMS + HONEY', x + 124, y + 106, 22, INK, { weight: 0.46, tracking: 1.6, fit: 240 })
  }]
}

// --- small parts -----------------------------------------------------------------------------------
const pipe = (a, b, r = 0.05, sides = 6) => tube([a, b], r, sides)
/** Straight beam with a rectangular section between two points of the xy plane or any other. */
function beam(kit, m, style, a, b, w, h) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const l = Math.hypot(...d)
  const yaw = Math.atan2(d[0], d[2])
  const pitch = -Math.asin(d[1] / l)
  kit.add(block(w, h, l, { bottom: true }), style, M.mul(m, M.t((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), M.ry(yaw), M.rx(pitch)))
}
const drum = lathe([[0, 0.28], [0.28, 0.292], [0.3, 0.28], [0.58, 0.292], [0.6, 0.28], [0.88, 0.285], [0.88, 0]], 12)

/** Poles with sagging wires on one side of the course. skip(s) leaves gaps. */
export function telegraph(kit, path, { side, lateral, floor, skip, spacing = 43, detail = 1 }) {
  const count = Math.floor(path.length / spacing)
  const p = {}
  const q = {}
  const rand = makeRng('poles')
  const tops = []
  for (let i = 0; i < count; i++) {
    const s = ((i + 0.5) / count) * path.length
    path.at(s, p)
    const lat = side * (path.half + lateral)
    const x = p.x + p.rx * lat
    const z = p.z + p.rz * lat
    if (skip(s, x, z) || path.project(x, z, q).distance < path.half + lateral - 2) {
      tops.push(null)
      continue
    }
    const m = M.mul(M.t(x, floor(x, z), z), M.ry(p.yaw), M.rz((rand() - 0.5) * 0.06), M.rx((rand() - 0.5) * 0.05))
    kit.add(tube([[0, -0.6, 0], [0, 4, 0], [0, 8.4, 0]], (t => 0.15 - 0.05 * t), 7), POLE, m)
    const ends = []
    for (const [y, w] of [[7.9, 2.3], [7.15, 1.7]]) {
      kit.add(block(w, 0.13, 0.1), POLE, M.mul(m, M.t(0, y, 0.12)))
      if (y > 7.5) for (const sg of [-1, 1]) beam(kit, m, POLE, [sg * 0.7, y - 0.05, 0.13], [0, y - 0.72, 0.13], 0.05, 0.05)
      for (const k of [-0.46, 0.46]) {
        kit.add(lathe([[0, 0.03], [0.05, 0.06], [0.13, 0.05], [0.15, 0]], 6), { color: [0.1, 0.24, 0.2], rough: 0.2 }, M.mul(m, M.t(k * w, y + 0.06, 0.12), M.rz(Math.PI / 2)))
        ends.push(at(m, [k * w, y + 0.2, 0.12]))
      }
    }
    tops.push({ ends, x, z })
  }
  for (let i = 0; i < count; i++) {
    const a = tops[i]
    const b = tops[(i + 1) % count]
    if (!a || !b || (!path.closed && i === count - 1) || Math.hypot(a.x - b.x, a.z - b.z) > spacing * 1.7) continue
    if ([0.25, 0.5, 0.75].some(t => skip(-1, lerp(a.x, b.x, t), lerp(a.z, b.z, t)))) continue
    const n = detail > 0.9 ? 7 : 5
    a.ends.forEach((e, k) => {
      const f = b.ends[k]
      const line = []
      for (let j = 0; j <= n; j++) {
        const t = j / n
        line.push([lerp(e[0], f[0], t), lerp(e[1], f[1], t) - 4 * t * (1 - t) * (0.8 + 0.25 * hash3(i, k)), lerp(e[2], f[2], t)])
      }
      kit.add(tube(line, 0.017, 3, { caps: false }), WIRE)
    })
  }
  return tops.filter(Boolean).length
}
/** Point of a local frame in the world. */
const at = (m, [x, y, z]) => [m[0] * x + m[1] * y + m[2] * z + m[3], m[4] * x + m[5] * y + m[6] * z + m[7], m[8] * x + m[9] * y + m[10] * z + m[11]]

/** Cattle fence: leaning posts and three strands of wire. */
export function fence(kit, path, { from, to, side, lateral, floor, skip }) {
  const p = {}
  const rand = makeRng('fence' + Math.round(from) + side)
  let last = null
  for (let s = from; s < to; s += 5.2) {
    path.at(path.closed ? s % path.length : s, p)
    const lat = side * (path.half + lateral + (rand() - 0.5) * 0.4)
    const x = p.x + p.rx * lat
    const z = p.z + p.rz * lat
    if (skip(s, x, z)) {
      last = null
      continue
    }
    const y = floor(x, z)
    const h = 1.25 + rand() * 0.25
    const m = M.mul(M.t(x, y, z), M.ry(rand() * 3), M.rz((rand() - 0.5) * 0.22), M.rx((rand() - 0.5) * 0.2))
    kit.add(tube([[0, -0.3, 0], [0, h, 0]], 0.055 + rand() * 0.02, 5), { color: [0.24, 0.19, 0.145], rough: 0.95 }, m)
    if (last) for (const k of [0.42, 0.78, 1.12]) kit.add(tube([[last[0], last[1] + k, last[2]], [(last[0] + x) / 2, (last[1] + y) / 2 + k - 0.05, (last[2] + z) / 2], [x, y + k, z]], 0.009, 3, { caps: false }), WIRE)
    last = [x, y, z]
  }
}

/** Large painted board on timber posts. */
export function billboard(kit, m, signs, name, width = 9) {
  const [pw, ph] = signs.size(name)
  const h = (width * ph) / pw
  const lift = 2.3
  const o = M.mul(m, M.t(0, lift + h / 2, 0))
  kit.add(face(width, h, signs.uv(name), 0.09), { color: [0.92, 0.9, 0.86], surf: SURF.sign }, o)
  kit.add(block(width, h, 0.14, { bottom: true }), { ...WOOD, color: [0.15, 0.11, 0.085] }, o)
  for (const y of [-h / 2 - 0.08, h / 2 + 0.08]) kit.add(block(width + 0.3, 0.16, 0.24, { bottom: true }), WOOD, M.mul(o, M.t(0, y, 0)))
  for (const k of [-0.4, 0, 0.4]) {
    kit.add(block(0.24, lift + h + 0.6, 0.24), WOOD, M.mul(m, M.t(k * width, (lift + h) / 2 - 0.3, -0.22)))
    beam(kit, m, WOOD, [k * width, lift + h * 0.55, -0.3], [k * width, -0.3, -2.3], 0.16, 0.16)
  }
  kit.add(block(width * 0.94, 0.06, 0.7), WOOD, M.mul(m, M.t(0, lift - 0.35, 0.3)))
}

/** Wind pump: lattice tower, tail vane and a wheel that turns. Returns update(time). */
export function windPump(kit, m, turn) {
  const H = 10.5
  const w = y => lerp(1.35, 0.22, y / H)
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) kit.add(pipe([a * w(0), -0.3, b * w(0)], [a * w(H), H, b * w(H)], 0.05, 4), ZINC, m)
  for (let y = 0.3; y < H - 1.4; y += 1.7) {
    const y2 = y + 1.7
    for (const [a, b, c, d] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) {
      kit.add(pipe([a * w(y), y, b * w(y)], [c * w(y2), y2, d * w(y2)], 0.022, 3), ZINC, m)
      kit.add(pipe([a * w(y2), y2, b * w(y2)], [c * w(y2), y2, d * w(y2)], 0.026, 3), ZINC, m)
    }
  }
  kit.add(block(1.3, 0.08, 1.3, { bottom: true }), WOOD, M.mul(m, M.t(0, H - 1.5, 0)))
  const head = M.mul(m, M.t(0, H + 0.25, 0), M.ry(turn))
  kit.add(box(0.4, 0.42, 0.9, 0.06), RUST, head)
  kit.add(pipe([0, 0, -0.3], [0, 0.1, -2.9], 0.035, 4), ZINC, head)
  kit.add(extrude([[0, -0.75], [1.3, -0.55], [1.3, 0.62], [0, 0.85]], 0.03), { ...RED, color: [0.42, 0.08, 0.05], rough: 0.7 }, M.mul(head, M.t(0, 0.1, -2.7), M.ry(Math.PI / 2)))
  // stock tank and overhead cistern
  kit.add(lathe([[-0.2, 2.1], [0.75, 2.1], [0.75, 2.02], [0.55, 2.0], [0.55, 0]], 22), { ...ZINC, color: [0.3, 0.29, 0.27] }, M.mul(m, M.t(4.6, 0, 1.2), M.rz(Math.PI / 2)))
  kit.add(lathe([[0, 1.98], [0.01, 0]], 20), { color: [0.02, 0.035, 0.032], rough: 0.06 }, M.mul(m, M.t(4.6, 0.62, 1.2), M.rz(Math.PI / 2)))
  const wheel = kit.moving(k => {
    k.add(tube([[0, 0, -0.05], [0, 0, 0.35]], 0.12, 7), RUST)
    for (const r of [0.85, 1.75]) {
      const ring = Array.from({ length: 19 }, (_, i) => [Math.cos((i / 18) * TAU) * r, Math.sin((i / 18) * TAU) * r, 0.2])
      k.add(tube(ring, 0.022, 3, { caps: false }), ZINC)
    }
    for (let i = 0; i < 18; i++) k.add(block(0.4, 1.18, 0.025, { bottom: true }), { ...ZINC, color: i % 9 ? [0.36, 0.35, 0.33] : [0.4, 0.09, 0.06] }, M.mul(M.rz((i / 18) * TAU), M.t(0, 1.32, 0.2), M.ry(0.5)))
    for (let i = 0; i < 6; i++) k.add(pipe([0, 0, 0.2], [Math.cos((i / 6) * TAU) * 1.75, Math.sin((i / 6) * TAU) * 1.75, 0.2], 0.022, 3), ZINC)
  })
  const [x, y, z] = at(head, [0, 0.02, 0.5])
  const yaw = Math.atan2(head[2], head[10])
  wheel.position.set(x, y, z)
  wheel.rotation.order = 'YXZ'
  return time => wheel.rotation.set(0, yaw, time * 1.5 + Math.sin(time * 0.3) * 0.8)
}

/** Nodding oil pump. Returns update(time). */
export function pumpJack(kit, m, phase = 0) {
  const steel = { color: [0.1, 0.13, 0.14], rough: 0.6, metal: 0.4, surf: SURF.metal }
  const paint = { color: [0.48, 0.27, 0.035], rough: 0.6, metal: 0.2, surf: SURF.metal }
  const top = 5.2
  kit.add(block(9.6, 0.5, 2.6), CONCRETE, M.mul(m, M.t(-0.6, 0.05, 0)))
  for (const z of [-0.75, 0.75]) {
    beam(kit, m, steel, [1.3, 0.2, z], [0, top, z * 0.28], 0.26, 0.26)
    beam(kit, m, steel, [-1.5, 0.2, z], [0, top, z * 0.28], 0.26, 0.26)
    beam(kit, m, steel, [0.72, 2.2, z * 0.7], [-0.82, 2.2, z * 0.7], 0.16, 0.16)
  }
  kit.add(block(1.5, 1.7, 0.9), steel, M.mul(m, M.t(-3.3, 1.1, 0)))
  kit.add(block(1.5, 1, 1), RUST, M.mul(m, M.t(-4.8, 0.8, 0.1)))
  kit.add(lathe([[0, 0.3], [0.9, 0.24], [0.9, 0.36], [1.05, 0.36], [1.05, 0]], 10), RUST, M.mul(m, M.t(3.9, 0.1, 0), M.rz(Math.PI / 2)))
  const walking = kit.moving(k => {
    k.add(block(7.2, 0.62, 0.34, { bottom: true }), paint, M.t(0.1, 0.2, 0))
    // horse head: its curved front keeps the rod upright
    const head = []
    for (let i = 0; i <= 8; i++) {
      const a = lerp(-0.42, 0.42, i / 8)
      head.push([Math.cos(a) * 3.95, Math.sin(a) * 3.95 + 0.1])
    }
    head.push([3.15, 1.15], [2.9, -0.5])
    k.add(extrude(head, 0.42), paint)
    k.add(block(0.5, 0.4, 1.9, { bottom: true }), steel, M.t(-3.2, -0.02, 0))
  })
  const crank = kit.moving(k => {
    k.add(tube([[0, 0, -0.75], [0, 0, 0.75]], 0.14, 7), steel)
    for (const z of [-0.72, 0.72]) {
      k.add(block(0.34, 2.1, 0.14, { bottom: true }), steel, M.t(0, 0.55, z))
      k.add(extrude(roundedRect(1.5, 1, 0.3, 3), 0.3), paint, M.t(0, 1.35, z))
    }
  })
  const rods = kit.moving(k => {
    for (const z of [-0.86, 0.86]) k.add(block(0.12, 1, 0.1, { bottom: true }), steel, M.t(0, 0.5, z))
  })
  const line = kit.moving(k => k.add(pipe([0, 0, 0], [0, 1, 0], 0.028, 4), DARK))
  const yaw = Math.atan2(m[2], m[10])
  for (const o of [walking, crank, rods, line]) o.rotation.order = 'YXZ'
  const place = (o, p) => o.position.set(...at(m, p))
  place(walking, [0, top + 0.12, 0])
  place(crank, [-3.3, 2.3, 0])
  return time => {
    const c = time * 0.95 + phase
    const pin = [-3.3 - Math.sin(c) * 0.62, 2.3 + Math.cos(c) * 0.62]
    const tilt = Math.asin((pin[1] - 2.3) / 3.2) * 1.15
    walking.rotation.set(0, yaw, -tilt)
    crank.rotation.set(0, yaw, c + Math.PI)
    const end = [-3.2 * Math.cos(tilt), top + 0.1 + 3.2 * Math.sin(tilt)]
    const dx = end[0] - pin[0]
    const dy = end[1] - pin[1]
    place(rods, [pin[0], pin[1], 0])
    rods.rotation.set(0, yaw, Math.atan2(-dx, dy))
    rods.scale.set(1, Math.hypot(dx, dy), 1)
    const tip = top + 0.2 - Math.sin(tilt) * 3.95 - 1.3
    place(line, [3.95, 1, 0])
    line.rotation.set(0, yaw, 0)
    line.scale.set(1, Math.max(0.2, tip - 1), 1)
  }
}

/**
 * Railway through truss bridge across the road. m: frame at the road, x across, y at the rails;
 * left and right are the distances to the rock on both sides.
 */
export function trussBridge(kit, m, left, right) {
  const L = left + right
  const n = Math.max(6, Math.round(L / 4.7))
  const B = 2.7
  const H = 6
  const X = i => -left + (i / n) * L
  for (const z of [-B, B]) {
    for (let i = 0; i < n; i++) {
      beam(kit, m, RUST, [X(i), -0.4, z], [X(i + 1), -0.4, z], 0.44, 0.52)
      if (i > 0 && i < n - 1) beam(kit, m, RUST, [X(i), H, z], [X(i + 1), H, z], 0.42, 0.42)
      if (i > 0) beam(kit, m, RUST, [X(i), -0.3, z], [X(i), H, z], 0.26, 0.26)
      // diagonals fall towards the middle, the outer ones form the portal
      const mid = i < n / 2
      const a = i === 0 ? [X(0), -0.3, z] : mid ? [X(i), H, z] : [X(i), -0.3, z]
      const b = i === 0 ? [X(1), H, z] : i === n - 1 ? [X(n), -0.3, z] : mid ? [X(i + 1), -0.3, z] : [X(i + 1), H, z]
      beam(kit, m, RUST, i === n - 1 ? [X(n - 1), H, z] : a, b, i === 0 || i === n - 1 ? 0.42 : 0.2, i === 0 || i === n - 1 ? 0.42 : 0.3)
      if (i) for (const y of [-0.25, H - 0.1]) kit.add(block(0.95, 0.85, 0.08, { bottom: true }), RUST, M.mul(m, M.t(X(i), y, z + Math.sign(z) * 0.24)))
    }
  }
  for (let i = 0; i <= n; i++) {
    kit.add(block(0.34, 0.66, B * 2, { bottom: true }), RUST, M.mul(m, M.t(X(i), -0.62, 0)))
    if (i > 0 && i < n) {
      kit.add(block(0.26, 0.3, B * 2, { bottom: true }), RUST, M.mul(m, M.t(X(i), H, 0)))
      if (i < n - 1) {
        beam(kit, m, RUST, [X(i), H, -B], [X(i + 1), H, B], 0.13, 0.13)
        beam(kit, m, RUST, [X(i), H, B], [X(i + 1), H, -B], 0.13, 0.13)
      }
    }
  }
  for (const z of [-0.95, 0.95]) kit.add(block(L, 0.5, 0.26, { bottom: true }), RUST, M.mul(m, M.t((right - left) / 2, -0.5, z)))
  const sleepers = Math.round(L / 0.72)
  for (let i = 0; i < sleepers; i++) kit.add(block(0.26, 0.2, 2.9, { bottom: true }), POLE, M.mul(m, M.t(-left + ((i + 0.5) / sleepers) * L, -0.16, 0)))
  for (const z of [-0.72, 0.72]) kit.add(block(L, 0.15, 0.08), { color: [0.2, 0.13, 0.1], rough: 0.4, metal: 0.7 }, M.mul(m, M.t((right - left) / 2, 0, z)))
  // masonry portals where the line disappears into the rock
  const stone = { color: [0.36, 0.22, 0.15], rough: 0.95, surf: SURF.stone }
  for (const [x, sg] of [[-left, -1], [right, 1]]) {
    const o = M.mul(m, M.t(x - sg * 0.6, 0, 0))
    for (const z of [-3.9, 3.9]) kit.add(block(2.4, 9.4, 1.7), stone, M.mul(o, M.t(0, 2.2, z)))
    kit.add(block(2.6, 1.7, 9.8, { bottom: true }), stone, M.mul(o, M.t(0, 7.3, 0)))
    kit.add(block(3.4, 3.4, 10.4, { bottom: true }), stone, M.mul(o, M.t(sg * 0.3, -2.5, 0)))
    kit.add(block(0.3, 7.4, 6.4), { color: [0.012, 0.01, 0.01], rough: 1 }, M.mul(o, M.t(sg * 0.9, 2.8, 0)))
  }
  // a short ore train waits on the bridge
  for (let k = 0; k < 3; k++) {
    const o = M.mul(m, M.t(-left * 0.45 + k * 8.6, 0.12, 0))
    const c = [[0.3, 0.1, 0.055], [0.17, 0.2, 0.2], [0.33, 0.14, 0.07]][k]
    kit.add(extrude([[-3.7, 2.9], [-3.7, 1.5], [-2.2, 0.75], [2.2, 0.75], [3.7, 1.5], [3.7, 2.9]], 2.7), { color: c, rough: 0.85, surf: SURF.metal }, o)
    kit.add(block(7.6, 0.16, 2.9), { color: c, rough: 0.8 }, M.mul(o, M.t(0, 2.92, 0)))
    for (let q = -3; q <= 3; q++) for (const z of [-1.4, 1.4]) kit.add(block(0.12, 1.5, 0.1), RUST, M.mul(o, M.t(q * 1.12, 2.15, z)))
    kit.add(lathe([[0, 1.2], [0.5, 0.7], [0.62, 0]], 9), { color: [0.12, 0.075, 0.055], rough: 1, surf: SURF.rock }, M.mul(o, M.t(-1.2, 2.85, 0), M.rz(Math.PI / 2), M.s(1, 1, 2)))
    kit.add(lathe([[0, 1.25], [0.42, 0.7], [0.5, 0]], 9), { color: [0.12, 0.075, 0.055], rough: 1, surf: SURF.rock }, M.mul(o, M.t(1.5, 2.85, 0), M.rz(Math.PI / 2), M.s(1, 1, 1.8)))
    kit.add(block(7.9, 0.24, 0.5, { bottom: true }), DARK, M.mul(o, M.t(0, 0.72, 0)))
    for (const x of [-2.7, -1.6, 1.6, 2.7]) for (const z of [-0.72, 0.72]) kit.add(tube([[x, 0.42, z - 0.06], [x, 0.42, z + 0.06]], 0.42, 12), DARK, o)
  }
}

/** Old pick-up truck, nose towards +x. */
export function pickup(kit, m, color) {
  const paint = { color, rough: 0.6, metal: 0.15 }
  kit.add(extrude([[-2.6, 0.55], [2.45, 0.55], [2.6, 0.8], [2.55, 1.12], [1.2, 1.22], [0.75, 1.86], [-0.5, 1.88], [-0.62, 1.2], [-2.6, 1.16]], 1.75, 0.05), paint, m)
  kit.add(extrude([[0.98, 1.24], [0.68, 1.76], [-0.4, 1.78], [-0.46, 1.24]], 1.82), { color: [0.02, 0.025, 0.03], rough: 0.08, metal: 0.3 }, m)
  kit.add(block(0.06, 0.5, 1.5), { color: [0.02, 0.025, 0.03], rough: 0.08, metal: 0.3 }, M.mul(m, M.t(0.98, 1.5, 0), M.rz(0.62)))
  kit.add(block(1.75, 0.08, 1.45), DARK, M.mul(m, M.t(-1.6, 1.17, 0)))
  kit.add(block(0.12, 0.2, 1.8, { bottom: true }), ZINC, M.mul(m, M.t(2.66, 0.6, 0)))
  for (const x of [-1.6, 1.62]) for (const z of [-0.8, 0.8]) {
    kit.add(tube([[x, 0.38, z - 0.12], [x, 0.38, z + 0.12]], 0.38, 14), DARK, m)
    kit.add(tube([[x, 0.38, z - 0.13], [x, 0.38, z + 0.13]], 0.2, 10), ZINC, m)
  }
}

/** Lamps of the filling station in the world, for halos and light on the ground. */
export const stationLamps = m =>
  [[-5, 4.2, 3.6, 5, 60, [1, 0.8, 0.52]], [5, 3, -2.4, 4, 34, [1, 0.7, 0.42]], [-16, 8.4, 9, 7, 40, [1, 0.3, 0.16]]].map(([x, y, z, radius, power, color]) => {
    const [px, py, pz] = at(m, [x, y, z])
    return { x: px, y: py, z: pz, radius, power, color }
  })

/** Filling station with diner. m: frame on its level pad, +z points to the road. */
export function station(kit, m, signs) {
  const glass = { color: [0.2, 0.24, 0.25], rough: 0.06, metal: 0.2, surf: SURF.glass, glow: GLOW.lamps, alpha: 0.9 }
  const neon = (c, a = 0.5) => ({ color: c, surf: SURF.lamp, glow: GLOW.neon, alpha: a })
  const add = (g, style, x, y, z, ...more) => kit.add(g, style, M.mul(m, M.t(x, y, z), ...more))
  add(block(40, 0.5, 23), { color: [0.27, 0.245, 0.22], rough: 0.95, surf: SURF.concrete }, 0, -0.17, 0)
  // --- diner
  add(block(15, 3.5, 7), CREAM, 4, 1.8, -7)
  add(block(15.06, 0.9, 7.06), TEAL, 4, 0.5, -7)
  add(block(16.6, 0.34, 9), { color: [0.7, 0.67, 0.6], rough: 0.7 }, 4, 3.75, -6.4)
  add(block(16.7, 0.1, 9.1, { bottom: true }), neon([1, 0.13, 0.05], 0.36), 4, 3.72, -6.4)
  add(block(15, 0.75, 7.2), CREAM, 4, 4.25, -7)
  for (let i = 0; i < 5; i++) {
    add(block(2, 1.55, 0.12), glass, -2 + i * 2.3, 1.95, -3.47)
    add(block(2.14, 0.08, 0.2), ZINC, -2 + i * 2.3, 1.14, -3.46)
  }
  add(block(1.15, 2.3, 0.12), glass, 9.6, 1.3, -3.47)
  add(block(1.35, 2.5, 0.08), RED, 9.6, 1.35, -3.5)
  add(block(0.12, 1.5, 4.4), glass, 11.5, 1.95, -7)
  add(block(3.4, 1.1, 2.2), ZINC, 1, 5.1, -8.4)
  add(lathe([[0, 0.35], [0.9, 0.35], [1, 0.5], [1.15, 0]], 9), ZINC, 6.5, 4.6, -9, M.rz(Math.PI / 2))
  add(block(1.7, 0.9, 0.5), RED, -3.2, 0.62, -3)
  add(block(2.2, 0.08, 0.5), WOOD, 6.8, 0.52, -2.9)
  for (const x of [5.9, 7.7]) add(block(0.08, 0.45, 0.4), DARK, x, 0.28, -2.9)
  // roof sign on a frame
  for (const x of [-1.6, 1.8, 5.2]) add(pipe([0, 0, 0], [0, 3.3, 0], 0.06, 5), RUST, x + 2.2, 4.4, -4.6)
  add(face(9.6, 3.2, signs.uv('mirage'), 0.12), { color: [1, 1, 1], surf: SURF.sign, glow: GLOW.neon, alpha: 0.8 }, 4, 6.9, -4.4)
  add(block(9.7, 3.3, 0.18, { bottom: true }), DARK, 4, 6.9, -4.42)
  // --- canopy with pumps
  add(block(13.5, 0.55, 7.4, { bottom: true }), { color: [0.68, 0.64, 0.56], rough: 0.7 }, -5, 4.75, 3.6)
  add(block(13.6, 0.2, 7.5, { bottom: true }), neon([1, 0.13, 0.05], 0.4), -5, 4.74, 3.6)
  add(block(13.66, 0.16, 7.56, { bottom: true }), TEAL, -5, 4.95, 3.6)
  for (const x of [-9.4, -0.6]) {
    add(tube([[0, 0, 0], [0, 4.5, 0]], 0.17, 10), { color: [0.66, 0.62, 0.54], rough: 0.5 }, x, 0, 3.6)
    add(block(0.5, 0.9, 0.5), RED, x, 0.45, 3.6)
  }
  add(block(7, 0.2, 1.5), { color: [0.5, 0.46, 0.4], rough: 0.9, surf: SURF.concrete }, -5, 0.14, 3.6)
  for (const x of [-6.9, -5, -3.1]) {
    add(box(0.68, 1.55, 0.5, 0.08), RED, x, 1.02, 3.6)
    add(block(0.5, 0.34, 0.54), { color: [0.7, 0.68, 0.6], rough: 0.4 }, x, 1.42, 3.6)
    add(lathe([[0, 0.05], [0.1, 0.2], [0.24, 0.25], [0.4, 0.2], [0.48, 0]], 12), { color: [1, 0.86, 0.62], surf: SURF.lamp, glow: GLOW.lamps, alpha: 0.25 }, x, 1.8, 3.6, M.rz(Math.PI / 2))
    add(tube([[0.36, 1.2, 0.1], [0.62, 0.75, 0.2], [0.5, 0.4, 0.15], [0.38, 0.95, 0.24]], 0.025, 5), DARK, x, 0, 3.6)
  }
  for (const x of [-9, -5, -1]) add(block(1.7, 0.07, 0.5, { bottom: true }), { color: [1, 0.86, 0.62], surf: SURF.lamp, glow: GLOW.lamps, alpha: 0.9 }, x, 4.45, 3.6)
  // --- sign by the road
  for (const x of [-1.5, 1.5]) add(tube([[0, -0.4, 0], [0, 10.6, 0]], 0.13, 8), { color: [0.6, 0.56, 0.48], rough: 0.5 }, -16 + x, 0, 9)
  const tower = M.mul(m, M.t(-16, 0, 9), M.ry(Math.PI / 2))
  for (const sg of [1, -1]) {
    const o = M.mul(tower, M.ry(sg > 0 ? 0 : Math.PI))
    const sign = (name, w, h, y, a) => kit.add(face(w, h, signs.uv(name), 0.16), { color: [1, 1, 1], surf: SURF.sign, glow: GLOW.neon, alpha: a }, M.mul(o, M.t(0, y, 0)))
    sign('mirage', 6.6, 2.2, 9.3, 0.9)
    sign('diner', 4.8, 1.2, 7.3, 0.9)
    sign('open', 3.2, 1.2, 5.8, 0.8)
  }
  for (const [w, h, y] of [[6.7, 2.3, 9.3], [4.9, 1.3, 7.3], [3.3, 1.3, 5.8]]) kit.add(block(w, h, 0.28, { bottom: true }), DARK, M.mul(tower, M.t(0, y, 0)))
  kit.add(extrude([[-3.4, 0], [-2.2, 0.9], [3, 0.9], [3, 1.5], [4.4, 0.45], [3, -0.6], [3, 0], [-3.4, 0]], 0.2), neon([1, 0.62, 0.1], 0.3), M.mul(tower, M.t(0, 10.75, 0)))
  // --- clutter
  ;[[14.4, -4, 0], [15, -4.5, 0], [14.5, -5.1, 0], [15.1, -3.7, 1]].forEach(([x, z, k]) => add(drum, { color: k ? [0.12, 0.2, 0.32] : [0.36, 0.1, 0.05], rough: 0.6, metal: 0.2, surf: SURF.metal }, x, 0.08, z, M.rz(Math.PI / 2)))
  for (let k = 0; k < 4; k++) add(lathe([[0, 0.2], [0.02, 0.34], [0.1, 0.36], [0.18, 0.34], [0.2, 0.2]], 13), DARK, 13.2, 0.08 + k * 0.2, -3.2, M.rz(Math.PI / 2))
  add(lathe([[-1.7, 0], [-1.6, 0.3], [-1.3, 0.52], [1.3, 0.52], [1.6, 0.3], [1.7, 0]], 14), { color: [0.62, 0.6, 0.55], rough: 0.4 }, 16.4, 1, -8.6)
  for (const x of [15.4, 17.4]) add(block(0.3, 0.6, 0.9), CONCRETE, x, 0.3, -8.6)
  pickup(kit, M.mul(m, M.t(3.2, 0.08, 0.8), M.ry(0.25)), [0.1, 0.27, 0.27])
  pickup(kit, M.mul(m, M.t(17.2, 0, 3.4), M.ry(2.2)), [0.3, 0.12, 0.06])
}

/** Slender lattice mast with a blinking light. */
export function radioMast(kit, m, height = 46) {
  const r = 0.55
  const foot = [0, 1, 2].map(i => [Math.cos((i / 3) * TAU) * r, Math.sin((i / 3) * TAU) * r])
  for (const [x, z] of foot) kit.add(pipe([x, -0.5, z], [x, height, z], 0.07, 4), { color: [0.5, 0.12, 0.08], rough: 0.6, metal: 0.3 }, m)
  for (let y = 0; y < height - 1; y += 2.4) for (let i = 0; i < 3; i++) kit.add(pipe([foot[i][0], y, foot[i][1]], [foot[(i + 1) % 3][0], y + 2.4, foot[(i + 1) % 3][1]], 0.035, 3), { color: Math.floor(y / 9.6) % 2 ? [0.5, 0.12, 0.08] : [0.6, 0.58, 0.55], rough: 0.6, metal: 0.3 }, m)
  for (let i = 0; i < 3; i++) kit.add(pipe([foot[i][0], height * 0.92, foot[i][1]], [foot[i][0] * 38, 0, foot[i][1] * 38], 0.02, 3), WIRE, m)
  kit.add(box(0.5, 0.5, 0.5, 0.1), { color: [1, 0.05, 0.02], surf: SURF.lamp, glow: GLOW.blink, alpha: 1 }, M.mul(m, M.t(0, height + 0.3, 0)))
}
