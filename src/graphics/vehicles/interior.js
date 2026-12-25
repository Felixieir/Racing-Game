// Cabin fittings: tub, dashboard, seats, wheel, instruments and a driver figure.
import { curve, lerp, smooth, TAU } from '../core/math.js'
import { append, box, computeNormals, ellipsoid, Geo, grid, lathe, M, normalizeNormals, tube } from '../core/geo.js'
import { PAT } from './materials.js'

const loft = (rows, flipped = false) => {
  const nu = rows[0].length - 1
  const nv = rows.length - 1
  return grid(nu, nv, (u, v) => rows[Math.round(v * nv)][Math.round(u * nu)], { flipped })
}

/** Sport seat facing -z, origin at the hip point on the cabin floor. */
function seat(style, nu = 12) {
  const shell = new Geo()
  // cushion and backrest as one swept profile, bolsters by lateral height curve
  const path = [
    [-0.27, 0.17, 0.02],
    [-0.2, 0.2, 0.03],
    [-0.04, 0.165, 0.05],
    [0.1, 0.155, 0.055],
    [0.17, 0.2, 0.06],
    [0.215, 0.34, 0.07],
    [0.265, 0.52, 0.07],
    [0.3, 0.64, 0.045],
    [0.32, 0.7, 0.02],
    [0.335, 0.8, 0.012],
    [0.35, 0.85, 0.01]
  ]
  const half = curve([[0, 0.23], [0.4, 0.245], [0.62, 0.25], [0.76, 0.215], [0.86, 0.13], [1, 0.095]])
  const nv = path.length - 1
  const front = (u, v) => {
    const i = Math.round(v * nv)
    const [z, y, bolster] = path[i]
    const a = u * 2 - 1
    const w = half(v)
    const lift = bolster * smooth(0.55, 0.95, Math.abs(a))
    const back = i > 4
    return [a * w, y + (back ? 0 : lift), z - (back ? lift * 1.15 : 0)]
  }
  append(shell, grid(nu, nv, front, { flipped: true }))
  const rear = (u, v) => {
    const p = front(u, v)
    const i = Math.round(v * nv)
    return i > 4 ? [p[0] * 1.02, p[1], p[2] + 0.075 * (1 - Math.abs(u * 2 - 1) ** 4 * 0.5)] : [p[0] * 1.02, p[1] - 0.085, p[2] + 0.02]
  }
  append(shell, grid(nu, nv, rear))
  // rim joining both skins
  for (const u of [0, 1]) {
    append(shell, grid(1, nv, (a, v) => (a < 0.5 ? front(u, v) : rear(u, v)), { flipped: u === 1 }))
  }
  append(shell, grid(nu, 1, (u, a) => (a < 0.5 ? front(u, 1) : rear(u, 1)), { flipped: true }))
  append(shell, grid(nu, 1, (u, a) => (a < 0.5 ? front(u, 0) : rear(u, 0))))
  const insert = grid(nu >> 1, nv, (u, v) => {
    const p = front(0.24 + u * 0.52, v)
    return [p[0], p[1] + 0.004, p[2] - 0.004]
  }, { flipped: true })
  return [
    [shell, style.leather],
    [insert, style.insert]
  ]
}

/** Upper body, arms and helmet of the driver; origin at the hip point. */
function driver(style, reach, lod = 0) {
  const parts = []
  // `lean` designs use a simpler figure on the second level of detail
  const low = style.lean && lod > 0
  const limb = low ? 5 : 9
  const suit = { color: style.suit || [0.085, 0.09, 0.105], rough: 0.85, metal: 0, pattern: PAT.fabric }
  const torso = loft(
    [
      [0.1, 0.17, 0.15, 0.1],
      [0.12, 0.3, 0.165, 0.115],
      [0.17, 0.46, 0.195, 0.12],
      [0.205, 0.58, 0.2, 0.1],
      [0.225, 0.645, 0.13, 0.075],
      [0.23, 0.68, 0.06, 0.055]
    ].map(([z, y, w, d]) => Array.from({ length: 13 }, (_, i) => [Math.sin((i / 12) * TAU) * w, y, z - Math.cos((i / 12) * TAU) * d]))
  )
  parts.push([torso, suit])
  for (const s of [-1, 1]) {
    parts.push([
      tube([[s * 0.185, 0.575, 0.2], [s * 0.25, 0.44, 0.06], [s * 0.225, 0.4, -0.1], [s * 0.17, reach[1] + 0.02, reach[0] + 0.03]], t => lerp(0.058, 0.036, t), limb),
      suit
    ])
    parts.push([ellipsoid(0.034, 0.045, 0.042, low ? 6 : 9, low ? 4 : 7), { color: [0.02, 0.02, 0.022], rough: 0.7, metal: 0 }, M.t(s * 0.165, reach[1] + 0.02, reach[0] + 0.01)])
    parts.push([tube([[s * 0.09, 0.2, 0.08], [s * 0.13, 0.27, -0.24], [s * 0.1, 0.12, -0.5]], t => lerp(0.085, 0.05, t), limb), suit])
    // harness
    parts.push([tube([[s * 0.07, 0.655, 0.2], [s * 0.075, 0.5, 0.055], [s * 0.05, 0.27, 0.0]], 0.018, 5, { flat: 0.35 }), { color: style.accent || [0.4, 0.02, 0.02], rough: 0.7, metal: 0 }])
  }
  const around = low ? 14 : 24
  const helmet = ellipsoid(0.125, 0.14, 0.15, around, low ? 8 : 16)
  for (let i = 0; i < helmet.nv; i++) {
    const k = i * 3
    // chin bar and flatter base, fading out towards the ears so that the shell stays closed
    helmet.pos[k + 2] -= 0.018 * smooth(-0.02, -0.08, helmet.pos[k + 1]) * smooth(0.03, -0.07, helmet.pos[k + 2])
    helmet.pos[k + 1] = Math.max(helmet.pos[k + 1], -0.118)
  }
  computeNormals(helmet)
  // first and last column of the mesh meet at the ear: shared normals hide the seam
  for (let i = 0; i < helmet.nv * 3; i += (around + 1) * 3) {
    for (let k = i; k < i + 3; k++) helmet.nor[k] = helmet.nor[k + around * 3] = helmet.nor[k] + helmet.nor[k + around * 3]
  }
  normalizeNormals(helmet)
  const head = M.t(0, 0.8, 0.185)
  parts.push([helmet, { color: style.helmet || [0.75, 0.76, 0.78], rough: 0.22, metal: 0.1 }, head])
  const visor = grid(low ? 7 : 12, low ? 2 : 5, (u, v) => {
    const a = (u - 0.5) * 2.5
    const e = lerp(-0.18, 0.42, v)
    return [Math.sin(a) * Math.cos(e) * 0.1285, Math.sin(e) * 0.1435, -Math.cos(a) * Math.cos(e) * 0.1535]
  }, { flipped: true })
  parts.push([visor, { color: [0.01, 0.012, 0.016], rough: 0.05, metal: 0.8 }, head])
  const stripe = grid(low ? 1 : 2, low ? 8 : 14, (u, v) => {
    const x = (u - 0.5) * 0.05
    const e = lerp(0.55, 2.9, v)
    return [x, Math.sin(e) * 0.1425, -Math.cos(e) * 0.1525]
  }, { flipped: true })
  parts.push([stripe, { color: style.accent || [0.6, 0.02, 0.03], rough: 0.25, metal: 0.1 }, head])
  return parts
}

/** Steering wheel in its own frame: rotation axis z, rim in the xy plane, driver at +z. */
export function steeringWheel(style, lod = 0) {
  const parts = []
  const low = style.lean && lod > 0
  const n = low ? 12 : lod ? 18 : 36
  const R = 0.172
  const rim = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU
    // flat bottom
    const y = Math.max(Math.sin(a) * R, -R * 0.84)
    rim.push([Math.cos(a) * R, y, 0])
  }
  parts.push([tube(rim, 0.0155, low ? 4 : lod ? 6 : 10, { closed: true }), { color: style.wheel || [0.05, 0.05, 0.054], rough: 0.7, metal: 0, pattern: PAT.leather }])
  const dark = { color: [0.16, 0.165, 0.175], rough: 0.34, metal: 0.9 }
  for (const [x, y] of [
    [R, 0.012],
    [-R, 0.012],
    [0, -R * 0.84]
  ]) {
    parts.push([tube([[x * 0.2, y * 0.3 - 0.005, -0.014], [x * 0.97, y, 0]], 0.017, low ? 4 : 6, { flat: 0.45 }), dark])
  }
  parts.push([box(0.1, 0.085, 0.04, 0.016, low ? 1 : 2), { color: [0.045, 0.045, 0.048], rough: 0.6, metal: 0, pattern: PAT.leather }, M.t(0, -0.004, -0.008)])
  const r = low ? 0 : 0.002
  parts.push([box(0.022, 0.016, 0.004, r, 1), { color: style.accentLight || [0.55, 0.03, 0.03], rough: 0.3, metal: 0.6 }, M.t(0, 0.002, 0.014)])
  parts.push([box(0.012, 0.03, 0.006, r, 1), { color: style.accentLight || [0.55, 0.03, 0.03], rough: 0.4, metal: 0 }, M.t(0, R, 0.0)])
  parts.push([tube([[0, 0, -0.01], [0, -0.01, -0.2]], 0.032, low ? 5 : 10), dark])
  return parts
}

/**
 * Adds the fixed interior to bucket b. m: measurements { floor, zFront, zRear, halfWidth(z),
 * belt(z), seatX, seatZ, dashZ, dashY }. Returns anchors for steering wheel and eye point.
 */
export function buildInterior(b, driverBucket, m, style, lod = 0) {
  const leather = { color: style.leather || [0.075, 0.073, 0.076], rough: 0.6, metal: 0, pattern: PAT.leather }
  const insert = { color: style.insert || [0.1, 0.1, 0.108], rough: 0.85, metal: 0, pattern: PAT.fabric }
  const soft = { color: style.dash || [0.062, 0.062, 0.066], rough: 0.76, metal: 0, pattern: PAT.leather }
  const accent = { color: style.accent || [0.4, 0.02, 0.025], rough: 0.45, metal: 0.1 }
  const carbon = { color: [0.045, 0.047, 0.05], rough: 0.25, metal: 0.4, pattern: PAT.carbon }
  const metal = { color: [0.4, 0.41, 0.43], rough: 0.3, metal: 1 }
  const n = lod ? 4 : 10
  // floor and side walls up to the window line
  const zs = Array.from({ length: n + 1 }, (_, i) => lerp(m.zFront, m.zRear, i / n))
  b.add(loft(zs.map(z => [[-m.halfWidth(z) * 0.94, m.floor, z], [0, m.floor + 0.015, z], [m.halfWidth(z) * 0.94, m.floor, z]]), true), soft)
  for (const s of [-1, 1]) {
    const rows = zs.map(z => {
      const w = m.halfWidth(z) - 0.035
      const y = m.belt(z) - 0.012
      return [
        [s * w * 0.94, m.floor, z],
        [s * (w - 0.03), lerp(m.floor, y, 0.35), z],
        [s * (w - 0.075), lerp(m.floor, y, 0.62), z],
        [s * (w - 0.02), lerp(m.floor, y, 0.74), z],
        [s * w, y, z]
      ]
    })
    b.add(loft(rows, s > 0), leather)
    if (!lod) {
      b.add(loft(rows.map(r => [2, 3].map(i => [r[i][0] - s * 0.004, r[i][1], r[i][2]])), s > 0), accent)
    }
  }
  // dashboard: swept section with a cowl over the instruments
  const across = lod ? 8 : 22
  const dash = [
    [-0.36, 0.0],
    [-0.12, 0.045],
    [-0.02, 0.04],
    [0.012, 0.012],
    [0.0, -0.05],
    [-0.04, -0.12],
    [-0.05, -0.2],
    [-0.12, -0.34]
  ]
  const dashRow = ([dz, dy], hood) =>
    Array.from({ length: across + 1 }, (_, i) => {
      const a = (i / across) * 2 - 1
      // `lean` cars: the dash top follows the windscreen base
      const w = (style.lean ? Math.min(m.halfWidth(m.dashZ), m.halfWidth(m.dashZ + dz)) : m.halfWidth(m.dashZ)) - 0.03
      const x = a * w
      const k = Math.exp(-(((x - m.seatX) / 0.17) ** 2)) * hood
      const wrap = Math.abs(a) ** 3 * 0.05
      return [x, m.dashY + dy + k * 0.035, m.dashZ + dz + wrap + k * 0.035]
    })
  b.add(loft(dash.map((p, i) => dashRow(p, i > 0 && i < 4 ? 1 : 0)), true), soft)
  if (!lod) {
    b.add(loft([dashRow([0.016, -0.012], 0), dashRow([0.005, -0.048], 0)], true), accent)
    // instrument binnacle and centre display
    b.add(grid(1, 1, (u, v) => [m.seatX + (u - 0.5) * 0.272, m.dashY - 0.066 + v * 0.115, m.dashZ + 0.062 - v * 0.012], {}), { color: [0.004, 0.004, 0.005], rough: 0.2, metal: 0, pattern: PAT.gauge })
    // hood that shades the dials: inner skin, lip, outer skin
    const arch = [[0.05, 0.975], [0.1, 0.985], [0.108, 1.0], [0.104, 1.03], [0.03, 1.055], [-0.05, 1.05]].map(([z, k]) =>
      Array.from({ length: 21 }, (_, i) => {
        const a = Math.PI * (1 - i / 20)
        return [m.seatX + Math.cos(a) * 0.146 * k, m.dashY - 0.075 + Math.sin(a) ** 0.42 * 0.132 * k, m.dashZ + z - Math.abs(Math.cos(a)) * 0.012]
      })
    )
    b.add(loft(arch), soft)
    b.add(box(0.26, 0.15, 0.014, 0.006, 2), { color: [0.006, 0.006, 0.007], rough: 0.12, metal: 0.2 }, M.mul(M.t(0.0, m.dashY - 0.045, m.dashZ + 0.035), M.rx(-0.2)))
    b.add(grid(1, 1, (u, v) => [(u - 0.5) * 0.236, (v - 0.5) * 0.126, 0.0085]), { color: [0.01, 0.01, 0.012], rough: 0.14, metal: 0, pattern: PAT.screen }, M.mul(M.t(0.0, m.dashY - 0.045, m.dashZ + 0.035), M.rx(-0.2)))
    for (const x of [-0.62, 0.17, 0.32, 0.62]) {
      // air vents: slim metal ring, dark throat and three blades
      const at = M.mul(M.t(x * (m.halfWidth(m.dashZ) / 0.78), m.dashY - 0.03, m.dashZ + 0.012), M.ry(-Math.PI / 2))
      b.add(lathe([[0, 0.034], [0.01, 0.036], [0.012, 0.031], [0.004, 0.029]], style.lean ? 14 : 20), metal, at)
      b.add(lathe([[0.004, 0.029], [0.003, 0]], 20), { color: [0.012, 0.012, 0.013], rough: 0.9, metal: 0 }, at)
      for (const y of [-0.013, 0, 0.013]) b.add(box(0.004, 0.0035, 0.05 - Math.abs(y) * 0.9, style.lean ? 0 : 0.001, 1), { color: [0.07, 0.07, 0.074], rough: 0.5, metal: 0 }, M.mul(at, M.t(0.007, y, 0)))
    }
  }
  // centre console with selector
  b.add(box(0.2, m.dashY - m.floor - 0.27, m.seatZ - m.dashZ + 0.32, 0.03, style.lean && lod ? 1 : 2), soft, M.t(0, (m.dashY + m.floor - 0.27) / 2 + 0.01, (m.seatZ + m.dashZ) / 2 + 0.12))
  if (!lod) {
    const top = m.dashY - 0.245
    b.add(box(0.15, 0.012, m.seatZ - m.dashZ + 0.1, 0.005, 1), carbon, M.t(0, top, (m.seatZ + m.dashZ) / 2 + 0.02))
    b.add(tube([[0, top, m.dashZ + 0.28], [0, top + 0.075, m.dashZ + 0.3]], 0.009, 8), metal)
    b.add(ellipsoid(0.021, 0.026, 0.024, 12, 8), leather, M.t(0, top + 0.09, m.dashZ + 0.303))
  }
  // seats
  const seats = m.single ? [m.seatX] : [m.seatX, -m.seatX]
  for (const x of seats) {
    for (const [g, st] of seat({ leather, insert }, style.lean && lod ? 4 : 12)) b.add(g, st, M.t(x, m.floor, m.seatZ))
  }
  // `rear: true`: bench with two head restraints behind the front seats, needs zRear >= 1.1
  if (style.rear) {
    const hw = m.halfWidth(m.zRear - 0.2) - 0.1
    const z0 = m.zRear - 0.14
    const y0 = m.floor + 0.1
    const profile = [[-0.5, 0.06], [-0.49, 0.17], [-0.36, 0.2], [-0.12, 0.17], [-0.05, 0.21], [0.02, 0.42], [0.08, 0.6], [0.11, 0.62], [0.16, 0.58]]
    const cells = lod ? 6 : 16
    b.add(
      grid(cells, profile.length - 1, (u, v) => {
        const [z, y] = profile[Math.round(v * (profile.length - 1))]
        // two shaped places with a flat middle
        const place = Math.cos((u * 2 - 1) * Math.PI) * -0.5 + 0.5
        const soften = 1 - Math.abs(u * 2 - 1) ** 6
        return [(u * 2 - 1) * hw, y0 + y * lerp(0.93, 1, soften) - (y < 0.2 ? 0 : 0.012) * (1 - place), z0 + z + 0.02 * (1 - place)]
      }, { flipped: true }),
      leather
    )
    for (const s of [-1, 1]) b.add(box(0.24, 0.13, 0.075, lod ? 0 : 0.03, 2), leather, M.t(s * hw * 0.52, y0 + 0.7, z0 + 0.13))
  }
  // bulkhead and parcel shelf
  const w = m.halfWidth(m.zRear) - 0.03
  b.add(loft([[[-w, m.floor, m.zRear], [w, m.floor, m.zRear]], [[-w, m.belt(m.zRear) - 0.02, m.zRear + 0.06], [w, m.belt(m.zRear) - 0.02, m.zRear + 0.06]], [[-w * 0.8, m.belt(m.shelf) - 0.03, m.shelf], [w * 0.8, m.belt(m.shelf) - 0.03, m.shelf]]], true), soft)
  if (style.cage && style.lean) {
    // cage that follows roof rails and A pillars from the inside
    const bar = { color: style.cage === true ? [0.5, 0.5, 0.52] : style.cage, rough: 0.35, metal: 0.4 }
    const { rail } = m
    const n = lod ? 4 : 8
    const hz = m.seatZ + 0.42
    const hw = m.halfWidth(hz) - 0.1
    const [cx, cy] = [rail.x(hz) - 0.06, rail.y(hz) - 0.055]
    const [tz, bz] = [rail.top + 0.09, rail.base[1] + 0.13]
    const [tx, ty] = [rail.x(rail.top) - 0.055, rail.y(rail.top) - 0.055]
    const foot = [rail.base[0] - 0.075, m.belt(bz) - 0.02]
    b.add(tube([[-hw, m.floor, hz], [-hw, m.belt(hz) + 0.05, hz], [-cx, cy - 0.06, hz], [-cx + 0.07, cy, hz], [cx - 0.07, cy, hz], [cx, cy - 0.06, hz], [hw, m.belt(hz) + 0.05, hz], [hw, m.floor, hz]], 0.021, n), bar)
    for (const s of [-1, 1]) {
      b.add(tube([[s * hw, m.floor + 0.17, hz], [-s * (cx - 0.07), cy, hz]], 0.018, n), bar)
      b.add(tube([[s * (cx - 0.03), cy - 0.02, hz], [s * tx, ty, tz], [s * foot[0], foot[1], bz], [s * foot[0], m.floor, bz + 0.02]], 0.019, n), bar)
      b.add(tube([[s * (cx - 0.05), cy - 0.02, hz], [s * hw * 0.78, m.floor + 0.3, hz + 0.72]], 0.018, n), bar)
      b.add(tube([[s * hw, m.floor + 0.3, hz], [s * foot[0], m.floor + 0.12, bz + 0.02]], 0.018, n), bar)
    }
    b.add(tube([[-tx, ty, tz], [tx, ty, tz]], 0.018, n), bar)
  } else if (style.cage) {
    const bar = { color: style.cage === true ? [0.5, 0.5, 0.52] : style.cage, rough: 0.35, metal: 0.4 }
    const hz = m.seatZ + 0.42
    const hw = m.halfWidth(hz) - 0.1
    const top = m.roof - 0.055
    const hoop = [[-hw, m.floor, hz], [-hw, top - 0.2, hz], [-hw * 0.74, top, hz], [hw * 0.74, top, hz], [hw, top - 0.2, hz], [hw, m.floor, hz]]
    b.add(tube(hoop, 0.021, 8), bar)
    b.add(tube([[-hw, 0.35, hz], [hw * 0.74, top, hz]], 0.018, 8), bar)
    b.add(tube([[hw, 0.35, hz], [-hw * 0.74, top, hz]], 0.018, 8), bar)
    for (const s of [-1, 1]) {
      b.add(tube([[s * hw * 0.74, top, hz], [s * hw * 0.78, top - 0.02, m.dashZ + 0.42], [s * (hw + 0.03), m.dashY, m.dashZ - 0.02], [s * (hw + 0.03), m.floor, m.dashZ]], 0.019, 8), bar)
      b.add(tube([[s * hw * 0.8, top - 0.05, hz], [s * hw * 0.75, m.floor + 0.3, hz + 0.75]], 0.018, 8), bar)
      b.add(tube([[s * hw, m.floor + 0.3, hz], [s * (hw + 0.03), m.floor + 0.12, m.dashZ]], 0.018, 8), bar)
    }
  }
  const wheelPos = [m.seatX, m.dashY - 0.065, m.dashZ + 0.215]
  const reach = [wheelPos[2] - m.seatZ, wheelPos[1] - m.floor]
  if (driverBucket) for (const [g, st, mat] of driver(style, reach, lod)) driverBucket.add(g, st, M.mul(M.t(m.seatX, m.floor, m.seatZ), mat || M.id()))
  return { steering: { position: wheelPos, tilt: 0.32 }, eye: [m.seatX, m.floor + 0.8, m.seatZ + 0.05] }
}
