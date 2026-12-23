// Buildings and landmarks of the mountain world.
import { box, extrude, lathe, M, tube } from '../core/geo.js'
import { clamp, lerp } from '../core/math.js'
import { block, gable, gableWall, GLOW, SURF } from './kit.js'
import { STEEL } from './props.js'

const WOOD = { color: [0.2, 0.115, 0.062], rough: 0.85, surf: SURF.planks }
const WOOD_OLD = { color: [0.19, 0.155, 0.125], rough: 0.92, surf: SURF.planks }
const BEAM = { color: [0.15, 0.085, 0.045], rough: 0.85, surf: SURF.planks }
const STONE = { color: [0.28, 0.26, 0.23], rough: 0.92, surf: SURF.stone }
const PLASTER = { color: [0.5, 0.47, 0.41], rough: 0.9, surf: SURF.plaster }
const SHINGLE = { color: [0.17, 0.145, 0.125], rough: 0.9, surf: SURF.shingles }

function window_(kit, m, w, h, shutter) {
  kit.add(block(w + 0.18, h + 0.18, 0.08), { color: [0.62, 0.6, 0.55], rough: 0.7 }, m)
  kit.add(block(w, h, 0.1), { color: [0.05, 0.06, 0.07], surf: SURF.glass, glow: GLOW.lamps, alpha: 0.16 }, M.mul(m, M.t(0, 0, 0.015)))
  kit.add(block(0.05, h, 0.13), { color: [0.62, 0.6, 0.55], rough: 0.7 }, M.mul(m, M.t(0, 0, 0.012)))
  if (shutter) for (const s of [-1, 1]) kit.add(block(w * 0.52, h + 0.1, 0.05), { color: shutter, rough: 0.7, surf: SURF.planks }, M.mul(m, M.t(s * (w * 0.78 + 0.1), 0, 0.03)))
}

/** Farmhouse with stone base, timber floor, balcony and wide roof. m: ground frame, +z front. */
export function chalet(kit, m, { w = 10.5, d = 12, seed = 0, shutter = [0.34, 0.03, 0.03], plaster = false } = {}) {
  const H1 = 2.7
  const H2 = 2.7
  const rise = w * 0.24
  const at = (x, y, z, ry = 0) => M.mul(m, M.t(x, y, z), M.ry(ry))
  kit.add(block(w, H1 + 3, d), plaster ? PLASTER : STONE, at(0, H1 / 2 - 1.5, 0))
  kit.add(block(w + 0.5, H2, d + 0.3), WOOD, at(0, H1 + H2 / 2, 0))
  for (const s of [1, -1]) kit.add(gableWall(w + 0.5, rise), WOOD, at(0, H1 + H2, (s * (d + 0.3)) / 2, s > 0 ? 0 : Math.PI))
  kit.add(gable(w + 3.2, rise * (w + 3.2) / (w + 0.5), d + 3), SHINGLE, at(0, H1 + H2 - 0.33, 0))
  // purlins below the overhang
  for (const x of [-1, -0.5, 0, 0.5, 1]) kit.add(block(0.22, 0.26, d + 2.8), BEAM, at((x * (w + 0.4)) / 2, H1 + H2 + rise * (1 - Math.abs(x)) - 0.2, 0))
  // balcony across the front
  const z = d / 2
  kit.add(block(w + 0.7, 0.14, 1.3), BEAM, at(0, H1 + 0.05, z + 0.7))
  kit.add(block(w + 0.7, 0.72, 0.06), { ...WOOD, color: [0.25, 0.15, 0.08] }, at(0, H1 + 0.6, z + 1.32))
  kit.add(block(w + 0.8, 0.1, 0.16), BEAM, at(0, H1 + 1.02, z + 1.32))
  kit.add(block(w * 0.8, 0.26, 0.24), { color: [0.4, 0.04, 0.05], rough: 1, surf: SURF.hedge }, at(0, H1 + 1.12, z + 1.46))
  for (const x of [-1, 1]) kit.add(block(0.18, H1 + 0.1, 0.18), BEAM, at((x * w) / 2, H1 / 2, z + 1.25))
  for (const x of [-0.31, 0, 0.31]) window_(kit, at(x * w, H1 + 1.42, z + 0.17), 0.95, 1.15, shutter)
  window_(kit, at(0, H1 + H2 + rise * 0.36, z + 0.17), 0.8, 0.8, null)
  for (const x of [-0.3, 0.3]) window_(kit, at(x * w, 1.45, z + 0.02), 1.0, 1.0, shutter)
  kit.add(block(1.15, 2.1, 0.1), { color: [0.23, 0.13, 0.06], rough: 0.7, surf: SURF.planks }, at(0, 1.05, z + 0.02))
  for (const x of [-0.28, 0.28]) window_(kit, at(x * w, H1 + 1.42, -z - 0.17, Math.PI), 0.9, 1.05, shutter)
  for (const s of [-1, 1]) for (const q of [-0.28, 0.1]) window_(kit, at((s * (w + 0.5)) / 2, H1 + 1.42, q * d, (s * Math.PI) / 2), 0.9, 1.05, shutter)
  kit.add(block(0.85, 2.2, 0.85), STONE, at(w * 0.22, H1 + H2 + rise * 0.7, -d * 0.18))
  kit.add(block(1.05, 0.14, 1.05), { color: [0.3, 0.29, 0.27], rough: 0.9, surf: SURF.concrete }, at(w * 0.22, H1 + H2 + rise * 0.7 + 1.16, -d * 0.18))
  // log pile
  for (let i = 0; i < 14; i++) kit.add(tube([[0, 0, 0], [0, 0, 1.1]], 0.14, 6), { color: [0.36, 0.25, 0.15], rough: 0.9 }, at(-w / 2 - 0.75 - (i % 2) * 0.27, 0.15 + Math.floor(i / 2) * 0.25, -2 + ((seed + i) % 3) * 0.05))
}

export function barn(kit, m, { w = 6, d = 7.5 } = {}) {
  const at = (x, y, z, ry = 0) => M.mul(m, M.t(x, y, z), M.ry(ry))
  kit.add(block(w, 2.6, d), STONE, at(0, -0.9, 0))
  kit.add(block(w + 0.2, 2.8, d + 0.2), WOOD_OLD, at(0, 1.75, 0))
  for (const s of [1, -1]) kit.add(gableWall(w + 0.2, 1.7), WOOD_OLD, at(0, 3.15, s * (d / 2 + 0.1), s > 0 ? 0 : Math.PI))
  kit.add(gable(w + 1.8, 1.7 * (w + 1.8) / (w + 0.2), d + 1.6), SHINGLE, at(0, 2.75, 0))
  kit.add(block(2.1, 2.1, 0.1), { ...WOOD_OLD, color: [0.12, 0.095, 0.075] }, at(0, 1.45, d / 2 + 0.12))
}

/** White chapel with a needle spire, visible from far away. */
export function chapel(kit, m) {
  const at = (x, y, z, ry = 0) => M.mul(m, M.t(x, y, z), M.ry(ry))
  const wall = { color: [0.55, 0.54, 0.5], rough: 0.9, surf: SURF.plaster }
  const roof = { color: [0.12, 0.125, 0.14], rough: 0.7, surf: SURF.shingles }
  kit.add(block(6, 7.5, 10), wall, at(0, 1.75, 0))
  for (const s of [1, -1]) kit.add(gableWall(6, 3.6), wall, at(0, 5.5, s * 5, s > 0 ? 0 : Math.PI))
  kit.add(gable(6.9, 3.6 * 6.9 / 6, 10.6), roof, at(0, 5.2, 0))
  kit.add(block(3.3, 14, 3.3), wall, at(0, 5, 5.6))
  kit.add(lathe([[0, 2.7], [0.7, 1.95], [9.2, 0.03]], 4, { start: Math.PI / 4 }), roof, M.mul(at(0, 12, 5.6), M.rz(Math.PI / 2)))
  kit.add(block(0.1, 1.5, 0.1), { color: [0.8, 0.55, 0.15], rough: 0.3, metal: 0.9 }, at(0, 21.8, 5.6))
  kit.add(block(0.75, 0.1, 0.1), { color: [0.8, 0.55, 0.15], rough: 0.3, metal: 0.9 }, at(0, 22, 5.6))
  for (const s of [0, 1, 2, 3]) {
    const a = (s * Math.PI) / 2
    kit.add(extrude([[-0.5, -1], [0.5, -1], [0.5, 0.6], [0, 1.15], [-0.5, 0.6]], 0.08), { color: [0.03, 0.03, 0.035], rough: 0.9 }, M.mul(at(0, 9.4, 5.6), M.ry(a), M.t(0, 0, 1.64)))
  }
  for (const z of [-3, -0.4, 2.2]) for (const s of [-1, 1]) kit.add(extrude([[-0.42, -1.2], [0.42, -1.2], [0.42, 0.7], [0, 1.3], [-0.42, 0.7]], 0.08), { color: [0.05, 0.07, 0.1], surf: SURF.glass, glow: GLOW.lamps, alpha: 0.2 }, M.mul(at(s * 3, 3, z), M.ry((s * Math.PI) / 2)))
  kit.add(extrude([[-0.7, -1.2], [0.7, -1.2], [0.7, 0.6], [0, 1.4], [-0.7, 0.6]], 0.1), { color: [0.2, 0.11, 0.05], rough: 0.7, surf: SURF.planks }, at(0, 1.2, 7.27))
}

export function summitCross(kit, m, h = 7) {
  kit.add(block(0.34, h, 0.34), WOOD_OLD, M.mul(m, M.t(0, h / 2, 0)))
  kit.add(block(h * 0.5, 0.34, 0.3), WOOD_OLD, M.mul(m, M.t(0, h * 0.72, 0)))
}

export function milestone(kit, m, uv, face) {
  kit.add(extrude([[-0.22, -0.4], [0.22, -0.4], [0.22, 0.62], [0.14, 0.78], [-0.14, 0.78], [-0.22, 0.62]], 0.24, 0.03), { color: [0.56, 0.55, 0.51], rough: 0.9, surf: SURF.concrete }, m)
  kit.add(face(0.38, 0.57, uv, 0.128), { color: [1, 1, 1], surf: SURF.sign }, M.mul(m, M.t(0, 0.4, 0)))
}

/** Tramway station: an open hall towards -z that the cabins enter at rope height. */
function station(kit, m) {
  const at = (x, y, z, ry = 0) => M.mul(m, M.t(x, y, z), M.ry(ry))
  const dark = { color: [0.045, 0.045, 0.05], rough: 0.9 }
  const w = 13
  const d = 11
  kit.add(block(w + 0.6, 5, d + 3), STONE, at(0, -1.1, 0.4))
  for (const s of [-1, 1]) {
    kit.add(block(0.5, 5.2, d), PLASTER, at((s * w) / 2, 4, 0))
    kit.add(block(0.56, 2.7, d + 0.1), WOOD, at((s * w) / 2, 7.4, 0))
    kit.add(block(0.4, 7.4, d - 0.6), dark, at(s * (w / 2 - 0.42), 4.9, 0.2))
    for (const z of [-3.2, 0, 3.2]) window_(kit, at(s * (w / 2 + 0.27), 4.2, z, (s * Math.PI) / 2), 2.2, 1.5, null)
    kit.add(gableWall(w + 0.5, 2.7), WOOD, at(0, 8.7, (s * d) / 2, s > 0 ? 0 : Math.PI))
    kit.add(block(0.35, 7.6, 0.35), BEAM, at(s * 5.4, 4.8, -d / 2 - 1.1))
  }
  kit.add(block(w, 7.4, 0.5), PLASTER, at(0, 5, d / 2 - 0.25))
  kit.add(block(w - 0.8, 7.2, 0.3), dark, at(0, 4.9, d / 2 - 0.65))
  for (const x of [-4, 0, 4]) window_(kit, at(x, 4.4, d / 2 + 0.02), 2, 1.6, null)
  kit.add(block(1.8, 2.4, 0.12), WOOD_OLD, at(-1.9, 2.6, d / 2 + 0.03))
  // lintel and running gear above the opening
  kit.add(block(w, 0.7, 0.6), BEAM, at(0, 8.5, -d / 2))
  for (const x of [-3.2, 3.2]) kit.add(tube([[-0.25, 0, 0], [0.25, 0, 0]], 1.1, 18), { color: [0.4, 0.05, 0.04], rough: 0.5, metal: 0.4 }, at(x, 7.2, 2))
  kit.add(gable(w + 3, (2.7 * (w + 3)) / (w + 0.5), d + 4), SHINGLE, at(0, 8.42, 0))
}

/**
 * Aerial tramway between two ground points. Returns update(time) that moves the cabins.
 */
export function cableCar(ctx, kit, land, from, to) {
  const dx = to.x - from.x
  const dz = to.z - from.z
  const L = Math.hypot(dx, dz)
  const yaw = Math.atan2(-dx, -dz)
  const side = [-dz / L, dx / L]
  const masts = [0, 0.3, 0.64, 1].map((t, i) => {
    const x = from.x + dx * t
    const z = from.z + dz * t
    return { t, x, z, y: land.height(x, z), h: i === 0 || i === 3 ? 7 : 24 }
  })
  for (const [i, q] of masts.entries()) {
    const m = M.mul(M.t(q.x, q.y, q.z), M.ry(yaw))
    if (i === 0 || i === 3) {
      station(kit, i ? M.mul(m, M.ry(Math.PI)) : m)
    } else {
      for (const a of [-1, 1]) for (const c of [-1, 1]) kit.add(tube([[a * 1.9, -2, c * 1.9], [a * 0.4, q.h, c * 0.4]], 0.13, 5), STEEL, m)
      for (let y = 2; y < q.h - 2; y += 3.4) {
        const r0 = lerp(1.7, 0.4, y / q.h)
        const r1 = lerp(1.7, 0.4, (y + 3.4) / q.h)
        for (const c of [-1, 1]) {
          kit.add(tube([[-r0, y, c * r0], [r1, y + 3.4, c * r1]], 0.06, 4), STEEL, m)
          kit.add(tube([[c * r0, y, -r0], [c * r1, y + 3.4, r1]], 0.06, 4), STEEL, m)
        }
      }
      kit.add(block(7.4, 0.5, 0.9), { ...STEEL, color: [0.5, 0.04, 0.03] }, M.mul(m, M.t(0, q.h, 0)))
    }
  }
  /** Rope height with sag between the masts. */
  const rope = t => {
    let i = 0
    while (i < masts.length - 2 && t > masts[i + 1].t) i++
    const a = masts[i]
    const b = masts[i + 1]
    const k = (t - a.t) / (b.t - a.t)
    return lerp(a.y + a.h, b.y + b.h, k) - 4 * k * (1 - k) * (b.t - a.t) * L * 0.045
  }
  for (const s of [-1, 1]) {
    const line = Array.from({ length: 37 }, (_, i) => {
      const t = i / 36
      return [from.x + dx * t + side[0] * s * 3.2, rope(t) + 0.25, from.z + dz * t + side[1] * s * 3.2]
    })
    kit.add(tube(line, 0.045, 4, { caps: false }), { color: [0.05, 0.05, 0.055], rough: 0.5, metal: 0.5 }, null, [1, 1])
  }
  const cabins = [0, 1].map(() =>
    kit.moving(k => {
      k.add(box(2.5, 2.2, 4.2, 0.45, 3), { color: [0.62, 0.03, 0.03], rough: 0.3, metal: 0.2 }, M.t(0, -4.2, 0))
      k.add(box(2.56, 0.95, 4.26, 0.42, 3), { color: [0.05, 0.06, 0.07], surf: SURF.glass, glow: GLOW.lamps, alpha: 0.2 }, M.t(0, -3.85, 0))
      k.add(tube([[0, -3.1, 0], [0.35, -1.6, 0], [0, 0.2, 0]], 0.09, 6), STEEL)
      k.add(block(0.4, 0.3, 1.7), STEEL, M.t(0, 0.2, 0))
    })
  )
  return time => {
    cabins.forEach((mesh, i) => {
      const s = i ? 1 : -1
      const w = (time / 95 + i * 0.5) % 1
      const t = clamp(0.5 - 0.5 * Math.cos(w * 6.2832), 0.004, 0.996)
      mesh.position.set(from.x + dx * t + side[0] * s * 3.2, rope(t), from.z + dz * t + side[1] * s * 3.2)
      mesh.rotation.set(0, yaw, Math.sin(time * 0.9 + i) * 0.012)
    })
  }
}
