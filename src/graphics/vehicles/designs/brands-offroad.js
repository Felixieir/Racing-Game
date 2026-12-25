// Emblems (metres) and logotypes (strokes in units of the cap height) of ORSA, TORN and SENDA.
import { ribbon, word } from './brands-sport.js'

/** Curved claw stroke in a plane: from the root [x, y] to the tip, bend: sideways bulge. */
export const talon = ([x0, y0], [x1, y1], bend = 0.1, n = 6) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n
    const k = 4 * t * (1 - t) * bend
    return [x0 + (x1 - x0) * t - (y1 - y0) * k, y0 + (y1 - y0) * t + (x1 - x0) * k]
  })
/** Closed outline of a claw stroke, w: width at the root, n: segments. */
export const claw = (from, to, w, bend, n = 4) => ribbon(talon(from, to, bend, n), t => w * (1 - t) ** 0.6 + 0.005)

/** ORSA: heavy chamfered letters, the emblem is the scratch of a bear's paw. */
export const ORSA = {
  logo: word('ORSA', { cut: 0.3, gap: 0.36, bar: false }),
  hf: [...word('H', { cut: 0.3 }), [[1.72, 1], [1.12, 1], [1.12, 0]], [[1.12, 0.5], [1.62, 0.5]]],
  emblem: [claw([-0.012, 0.03], [-0.034, -0.02], 0.014, 0.1), claw([0.013, 0.038], [-0.011, -0.034], 0.017, 0.1), claw([0.036, 0.03], [0.016, -0.026], 0.014, 0.1)]
}

/** Tears strokes along the line y = at(x): both halves keep a gap and slide apart by shift. */
const tear = (lines, at, gap, shift) =>
  [1, -1].flatMap(s =>
    lines.flatMap(line => {
      const out = []
      let run = []
      const f = p => s * (p[1] - at(p[0])) - gap / 2
      line.forEach((p, i) => {
        const q = line[i - 1]
        if (q && f(q) < 0 !== f(p) < 0) {
          const t = f(q) / (f(q) - f(p))
          run.push([q[0] + (p[0] - q[0]) * t, q[1] + (p[1] - q[1]) * t])
          if (f(p) < 0) {
            out.push(run)
            run = []
          }
        }
        if (f(p) >= 0) run.push(p)
      })
      if (run.length > 1) out.push(run)
      return out.map(r => r.map(p => [p[0] + s * shift, p[1]]))
    })
  )

/** TORN: block letters and a badge that are torn in two and slightly displaced. */
export const TORN = {
  logo: tear(word('TORN', { cut: 0.16, gap: 0.34 }), x => 0.36 + x * 0.09, 0.13, 0.05),
  four: tear(word('4', { cut: 0 }), x => 0.62 + x * 0.09, 0.13, 0.05),
  rs: tear(word('RS', { cut: 0.16, gap: 0.3 }), x => 0.42 + x * 0.09, 0.13, 0.05),
  emblem: [
    [[-0.017, 0.002], [0.009, 0.013], [0.009, 0.018], [0.034, 0.018], [0.034, 0.038], [-0.042, 0.038], [-0.042, 0.018], [-0.017, 0.018]],
    [[-0.009, -0.038], [0.017, -0.038], [0.017, 0.004], [-0.009, -0.007]]
  ]
}

/** SENDA: the skyline of a mountain trail. RIDGE holds its steps [share of the length, height]. */
export const RIDGE = [[0, 0], [0.12, 0.34], [0.21, 0.12], [0.4, 1], [0.53, 0.4], [0.63, 0.62], [0.8, 0], [1, 0]]
export const SENDA = {
  emblem: [[[-0.048, -0.024], [-0.034, -0.024], [-0.019, -0.002], [-0.008, -0.014], [0.012, 0.013], [0.034, -0.024], [0.048, -0.024], [0.013, 0.034], [-0.006, 0.007], [-0.018, 0.02]]],
  logo: word('SENDA', { cut: 0.22, gap: 0.42, bar: false }),
  x: word('X')
}
