// Roadside furniture shared by all worlds: signs, chevrons, sponsor boards, start gantry,
// light masts, tyre walls and fences. Everything is placed relative to the course.
import { box, extrude, Geo, lathe, M, roundedRect, tube } from '../core/geo.js'
import { clamp } from '../core/math.js'
import { block, GLOW, SURF } from './kit.js'

const STEEL = { color: [0.42, 0.43, 0.45], rough: 0.45, metal: 0.8, surf: SURF.metal }
const DARK = { color: [0.05, 0.052, 0.058], rough: 0.55, metal: 0.3 }

/** Flat rectangle facing +z with sign sheet coordinates. */
export function face(w, h, [u0, v0, u1, v1], bulge = 0) {
  const g = new Geo(4, 6)
  g.v(-w / 2, -h / 2, bulge, 0, 0, 1, u0, v0)
  g.v(w / 2, -h / 2, bulge, 0, 0, 1, u1, v0)
  g.v(w / 2, h / 2, bulge, 0, 0, 1, u1, v1)
  g.v(-w / 2, h / 2, bulge, 0, 0, 1, u0, v1)
  g.quad(0, 1, 2, 3)
  return g
}

export function createProps(ctx, { path, land, kit, signs }) {
  const p = {}
  const { half } = path
  const ground = (x, z) => land.height(x, z)
  const api = {
    /** Local frame beside the course: x right, y up, z towards approaching drivers. */
    frame(s, lateral, turn = 0, y = null) {
      path.at(path.closed ? ((s % path.length) + path.length) % path.length : clamp(s, 0, path.length), p)
      const x = p.x + p.rx * lateral
      const z = p.z + p.rz * lateral
      const h = y ?? (Math.abs(lateral) > half ? ground(x, z) : p.y)
      return M.mul(M.t(x, h, z), M.ry(p.yaw + turn))
    },
    /** Free frame in world space. */
    at: (x, z, turn = 0, lift = 0) => M.mul(M.t(x, ground(x, z) + lift, z), M.ry(turn)),
    sign(m, name, width, { height = 2.1, glow = 0, posts = 1, back = STEEL } = {}) {
      const [pw, ph] = signs.size(name)
      const h = (width * ph) / pw
      const o = M.mul(m, M.t(0, height + h / 2, 0))
      kit.add(face(width, h, signs.uv(name), 0.022), { color: [1, 1, 1], surf: SURF.sign, glow, alpha: 1 }, o)
      const shape = pw === ph && pw === 128 && /serp|rocks|elk/.test(name) ? [[0, h * 0.45], [-width * 0.47, -h * 0.4], [width * 0.47, -h * 0.4]] : pw === 96 && !/bend/.test(name) ? Array.from({ length: 16 }, (_, i) => [Math.cos((i / 16) * 6.283) * width * 0.48, Math.sin((i / 16) * 6.283) * h * 0.48]) : [[-width / 2, -h / 2], [width / 2, -h / 2], [width / 2, h / 2], [-width / 2, h / 2]]
      kit.add(extrude(shape, 0.03), { ...back, color: [0.34, 0.35, 0.36] }, o)
      const span = posts > 1 ? width * 0.7 : 0
      for (let i = 0; i < posts; i++) kit.add(tube([[0, -0.6, 0], [0, height + h * 0.8, 0]], 0.038, 7), STEEL, M.mul(m, M.t(posts > 1 ? -span / 2 + (span * i) / (posts - 1) : 0, 0, -0.06)))
    },
    /** Low trackside board with a sponsor print. */
    board(m, name, width = 6, height = 1.05, { lift = 0.12, back = DARK, glow = 0 } = {}) {
      const o = M.mul(m, M.t(0, lift + height / 2, 0))
      kit.add(face(width, height, signs.uv(name), 0.05), { color: [1, 1, 1], surf: SURF.sign, glow }, o)
      kit.add(block(width, height, 0.09), back, o)
      for (const x of [-width * 0.36, width * 0.36]) kit.add(tube([[x, height * 0.4, -0.05], [x, -height / 2 - lift - 0.3, -0.75]], 0.03, 5), STEEL, o)
    },
    chevrons({ radius = 88, spacing = 14, width = 0.95 } = {}) {
      let count = 0
      let next = 0
      for (let s = 20; s < path.length - 20; s += 7) {
        const k = path.bend(s, 26)
        if (Math.abs(k) < 1 / radius || s < next || land.covered?.(s, 0.01) > 0.3) continue
        const side = k > 0 ? 1 : -1 // positive bend turns left: boards stand on the right
        const step = land.options?.walls ? land.stepAt(s, side) : 0
        const lat = side * (half + (step > 0.3 ? 2.15 : 1.95))
        const lift = step > 0.3 ? step + 0.15 : 0
        path.at(s, p)
        api.sign(api.frame(s, lat, side * 0.35, p.y + lift - (step < -0.3 ? 0.2 : 0)), side > 0 ? 'bendLeft' : 'bendRight', width, { height: step > 0.3 ? 0.25 : 0.95 })
        next = s + spacing
        count++
      }
      return count
    },
    /** Truss gantry over the start line with title boards and starting lights. */
    gantry(s, { title = 'apex', sub = 'start', clear = 6.4, lights = true, color = [0.5, 0.02, 0.025] } = {}) {
      path.at(s, p)
      const o = M.mul(M.t(p.x, p.y + p.ramp, p.z), M.ry(p.yaw))
      const w = half + 1.75
      const red = { color, rough: 0.35, metal: 0.2, surf: SURF.metal }
      const pole = (a, b, r = 0.055) => tube([a, b], r, 6)
      for (const sg of [-1, 1]) {
        kit.add(block(1.9, 0.7, 1.9), { color: [0.4, 0.4, 0.39], rough: 0.9, surf: SURF.concrete }, M.mul(o, M.t(sg * w, 0.15, 0)))
        // four chord tower with lattice
        for (const x of [-0.45, 0.45]) for (const z of [-0.45, 0.45]) kit.add(pole([x, 0.4, z], [x, clear + 1.6, z]), STEEL, M.mul(o, M.t(sg * w, 0, 0)))
        for (let y = 0.5; y < clear + 0.9; y += 0.95) {
          for (const z of [-0.45, 0.45]) {
            kit.add(pole([-0.45, y, z], [0.45, y + 0.95, z], 0.028), STEEL, M.mul(o, M.t(sg * w, 0, 0)))
            kit.add(pole([z, y, -0.45], [z, y + 0.95, 0.45], 0.028), STEEL, M.mul(o, M.t(sg * w, 0, 0)))
          }
        }
        kit.add(block(1.25, 3.2, 0.14), red, M.mul(o, M.t(sg * w, 2.6, 0.55)))
      }
      const L = w * 2
      for (const y of [clear, clear + 1.6]) for (const z of [-0.45, 0.45]) kit.add(pole([-w, y, z], [w, y, z]), STEEL, o)
      const n = Math.round(L / 1.6)
      for (let i = 0; i < n; i++) {
        const a = -w + (L * i) / n
        const b = -w + (L * (i + 1)) / n
        for (const z of [-0.45, 0.45]) kit.add(pole([a, i % 2 ? clear : clear + 1.6, z], [b, i % 2 ? clear + 1.6 : clear, z], 0.028), STEEL, o)
        kit.add(pole([a, clear, -0.45], [b, clear, 0.45], 0.028), STEEL, o)
      }
      for (const [z, turn] of [[0.6, 0], [-0.6, Math.PI]]) {
        const m = M.mul(o, M.t(0, clear + 0.8, z), M.ry(turn))
        kit.add(block(L * 0.94, 2.1, 0.12), DARK, m)
        kit.add(face(7.2, 1.8, signs.uv(title), 0.075), { color: [1, 1, 1], surf: SURF.sign, glow: GLOW.always, alpha: 0.32 }, m)
        const uv = signs.uv(sub)
        for (const sg of [-1, 1]) kit.add(face(L * 0.2, L * 0.0375, uv, 0.075), { color: [1, 1, 1], surf: SURF.sign, glow: GLOW.always, alpha: 0.32 }, M.mul(m, M.t(sg * (3.6 + L * 0.115), 0, 0)))
      }
      if (lights) {
        const housing = extrude(roundedRect(0.62, 1.15, 0.1, 3), 0.28, 0.02)
        const lens = lathe([[-0.02, 0.17], [0.05, 0.16], [0.09, 0.1], [0.1, 0]], 14)
        for (let i = 0; i < 5; i++) {
          const m = M.mul(o, M.t((i - 2) * 0.92, clear - 0.62, 0.62))
          kit.add(housing, DARK, m)
          for (const y of [0.27, -0.27]) {
            const g = lens.clone()
            g.uv.fill(0)
            for (let k = 0; k < g.nv; k++) g.uv[k * 2] = i
            kit.add(g, { color: [0.3, 0.02, 0.02], rough: 0.3, glow: GLOW.start }, M.mul(m, M.t(0, y, 0.15), M.ry(-Math.PI / 2)))
          }
        }
      }
      return o
    },
    /** Street light with an arm towards the road. */
    mast(m, { height = 9, arm = 2.4, color = [0.3, 0.31, 0.32], head = [1, 0.8, 0.55], power = 1, thick = 0.09 } = {}) {
      const steel = { ...STEEL, color }
      kit.add(tube([[0, -0.4, 0], [0, height * 0.55, 0], [0, height - 0.5, 0], [-arm * 0.25, height - 0.05, 0], [-arm, height + 0.1, 0]], thick, 7), steel, m)
      kit.add(box(0.85, 0.12, 0.3, 0.04), steel, M.mul(m, M.t(-arm - 0.2, height + 0.08, 0)))
      kit.add(box(0.62, 0.04, 0.22), { color: head, surf: SURF.lamp, glow: GLOW.lamps, alpha: power }, M.mul(m, M.t(-arm - 0.22, height + 0.005, 0)))
    }
  }
  return api
}
export { STEEL, DARK }
