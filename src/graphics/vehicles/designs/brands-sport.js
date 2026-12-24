// Emblems (metres) and logotypes (strokes in units of the cap height) of KAIRO, ONDA, MORO,
// AXIOM, HALO and VANTA.

/** Closed outline of a band along an open line, w: width or function of the share 0..1. */
export const ribbon = (line, w) => {
  const n = line.length - 1
  const dir = i => {
    const [a, b] = [line[i], line[i + 1]]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
  }
  const side = line.map((p, i) => {
    const [d, e] = [dir(Math.max(0, i - 1)), dir(Math.min(n - 1, i))]
    const m = [-(d[1] + e[1]), d[0] + e[0]]
    const l = Math.hypot(m[0], m[1]) || 1
    const k = (typeof w === 'function' ? w(i / n) : w) / 2 / Math.max(0.5, (m[1] * e[0] - m[0] * e[1]) / l)
    return [(m[0] / l) * k, (m[1] / l) * k]
  })
  return [...line.map((p, i) => [p[0] - side[i][0], p[1] - side[i][1]]), ...line.map((p, i) => [p[0] + side[i][0], p[1] + side[i][1]]).reverse()]
}
/** Points of an elliptic arc in degrees. */
export const arc = (x, y, rx, ry, from, to, n = 12, turn = 0) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = ((from + ((to - from) * i) / n) * Math.PI) / 180
    const [a, b] = [Math.cos(t) * rx, Math.sin(t) * ry]
    return [x + a * Math.cos(turn) - b * Math.sin(turn), y + a * Math.sin(turn) + b * Math.cos(turn)]
  })

// letters on a grid of cap height 1: [width, ...lines]
const GLYPH = {
  A: [0.84, [[0, 0], [0.42, 1], [0.84, 0]], [[0.16, 0.3], [0.68, 0.3]]],
  D: [0.76, [[0, 0], [0, 1], [0.76, 1], [0.76, 0], [0, 0]]],
  E: [0.62, [[0.62, 1], [0, 1], [0, 0], [0.62, 0]], [[0, 0.5], [0.54, 0.5]]],
  G: [0.78, [[0.78, 0.76], [0.78, 1], [0, 1], [0, 0], [0.78, 0], [0.78, 0.48], [0.42, 0.48]]],
  H: [0.74, [[0, 0], [0, 1]], [[0.74, 0], [0.74, 1]], [[0, 0.5], [0.74, 0.5]]],
  I: [0, [[0, 0], [0, 1]]],
  K: [0.72, [[0, 0], [0, 1]], [[0.7, 1], [0.04, 0.44]], [[0.26, 0.62], [0.72, 0]]],
  L: [0.6, [[0, 1], [0, 0], [0.6, 0]]],
  M: [0.92, [[0, 0], [0, 1], [0.46, 0.3], [0.92, 1], [0.92, 0]]],
  N: [0.74, [[0, 0], [0, 1], [0.74, 0], [0.74, 1]]],
  O: [0.84, [[0.42, 0], [0, 0], [0, 1], [0.84, 1], [0.84, 0], [0.42, 0]]],
  R: [0.68, [[0, 0], [0, 1], [0.66, 1], [0.66, 0.44], [0, 0.44]], [[0.34, 0.44], [0.68, 0]]],
  S: [0.7, [[0.7, 1], [0, 1], [0, 0.5], [0.7, 0.5], [0.7, 0], [0, 0]]],
  T: [0.76, [[0, 1], [0.76, 1]], [[0.38, 1], [0.38, 0]]],
  V: [0.84, [[0, 1], [0.42, 0], [0.84, 1]]],
  X: [0.8, [[0, 0], [0.8, 1]], [[0, 1], [0.8, 0]]],
  Z: [0.74, [[0, 1], [0.74, 1], [0, 0], [0.74, 0]]],
  2: [0.7, [[0, 1], [0.7, 1], [0.7, 0.5], [0, 0.5], [0, 0], [0.7, 0]]],
  4: [0.78, [[0.58, 0], [0.58, 1], [0, 0.32], [0.78, 0.32]]],
  6: [0.7, [[0.7, 1], [0, 1], [0, 0], [0.7, 0], [0.7, 0.55], [0, 0.55]]]
}
/** Strokes of a word. cut: size of the corner, steps: 1 = chamfer, more = round, bar: crossbar of the A. */
export function word(text, { cut = 0.22, steps = 1, gap = 0.34, bar = true } = {}) {
  const out = []
  let x = 0
  for (const ch of text) {
    if (ch === ' ') {
      x += 0.5
      continue
    }
    const [w, ...lines] = GLYPH[ch]
    for (const line of ch === 'A' && !bar ? lines.slice(0, 1) : lines) {
      const soft = []
      line.forEach((p, i) => {
        const [a, b] = [line[i - 1], line[i + 1]]
        const square = a && b && Math.abs((a[0] - p[0]) * (b[0] - p[0]) + (a[1] - p[1]) * (b[1] - p[1])) < 1e-6
        if (!square || !cut) return soft.push([x + p[0], p[1]])
        const at = q => {
          const l = Math.hypot(q[0] - p[0], q[1] - p[1])
          const k = Math.min(cut, l * 0.5) / l
          return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]
        }
        const [u, v] = [at(a), at(b)]
        for (let k = 0; k <= steps; k++) {
          const t = k / steps
          const s = 1 - t
          soft.push(steps < 2 ? [x + (k ? v : u)[0], (k ? v : u)[1]] : [x + u[0] * s * s + p[0] * 2 * s * t + v[0] * t * t, u[1] * s * s + p[1] * 2 * s * t + v[1] * t * t])
        }
      })
      // two full corners meet in the middle of a side
      out.push(soft.filter((p, i) => !i || Math.hypot(p[0] - soft[i - 1][0], p[1] - soft[i - 1][1]) > 1e-4))
    }
    x += w + gap
  }
  return out
}

const sine = (y, a, half, k = 1) => Array.from({ length: 13 }, (_, i) => [((i / 12) * 2 - 1) * half, y + Math.sin((i / 12) * Math.PI * 2 * k) * a])

/** KAIRO: open hexagon entered by a circuit trace with a 45 degree step. */
export const KAIRO = {
  emblem: [
    ribbon([330, 270, 210, 150, 90, 30].map(t => [Math.cos((t * Math.PI) / 180) * 0.036, Math.sin((t * Math.PI) / 180) * 0.036]), 0.0085),
    ribbon([[0.05, 0.0075], [0.015, 0.0075], [-0.001, -0.0085], [-0.017, -0.0085]], 0.0085)
  ],
  logo: word('KAIRO', { bar: false }),
  model: word('S2')
}
/** ONDA: three waves that run out to the right. */
export const ONDA = {
  emblem: [
    ribbon(sine(0.0165, 0.0065, 0.046), t => 0.0015 + 0.0085 * Math.sin(Math.PI * Math.min(1, t * 0.85 + 0.12))),
    ribbon(sine(0, 0.0065, 0.037), t => 0.0015 + 0.0085 * Math.sin(Math.PI * Math.min(1, t * 0.85 + 0.12))),
    ribbon(sine(-0.0165, 0.0065, 0.026), t => 0.0015 + 0.0085 * Math.sin(Math.PI * Math.min(1, t * 0.85 + 0.12)))
  ],
  logo: word('ONDA', { cut: 0.42, steps: 4 }),
  model: word('RT', { cut: 0.42, steps: 4 })
}
/** MORO: upright oval that holds five grille bars. */
export const MORO = {
  emblem: [
    ribbon(arc(0, 0, 0.026, 0.037, 91, 449, 28), 0.005),
    ...[-0.0135, -0.0068, 0, 0.0068, 0.0135].map((x, i) => {
      const h = [0.017, 0.0235, 0.012, 0.0235, 0.017][i]
      return ribbon([[x, -h], [x, h]], 0.0034)
    })
  ],
  logo: word('MORO', { cut: 0.42, steps: 4, gap: 0.5 }),
  model: word('6', { cut: 0.42, steps: 4 })
}
/** AXIOM: the three dots of the logical "therefore". */
export const AXIOM = {
  emblem: [{ ring: [0.0135, 0.0005], at: [0, 0.021] }, { ring: [0.0135, 0.0005], at: [-0.027, -0.021] }, { ring: [0.0135, 0.0005], at: [0.027, -0.021] }],
  logo: word('AXIOM', { bar: false, gap: 0.62 }),
  model: word('GT')
}
/** HALO: tilted ring that swells on one side. */
export const HALO = {
  emblem: [ribbon(arc(0, 0, 0.041, 0.031, 78, 437, 32, 0.32), t => 0.004 + 0.0075 * Math.sin(Math.PI * t) ** 2)],
  logo: word('HALO', { cut: 0.42, steps: 4, bar: false, gap: 0.42 }),
  zero: word('ZERO', { cut: 0.42, steps: 4, gap: 0.42 }),
  k: word('K')
}
/** VANTA: a blade split in two, the gap carries the light. */
export const VANTA = {
  emblem: [
    [[-0.046, 0.03], [-0.03, 0.03], [-0.004, -0.021], [-0.004, -0.04]],
    [[0.046, 0.03], [0.03, 0.03], [0.004, -0.021], [0.004, -0.04]]
  ],
  logo: word('VANTA', { bar: false, gap: 0.3 }),
  model: word('4S')
}
