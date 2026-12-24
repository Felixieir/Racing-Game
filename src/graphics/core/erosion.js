// Tileable mountain relief: tectonic uplift against river incision (implicit stream power
// law), refined over several grid levels. Gives real ridge lines, cirques and branching
// valleys for a fraction of the cost of particle erosion.
import { hash3 } from './math.js'
import { cached, normalize, sampleField, tileFbm } from './texgen.js'

const DX = [1, 0, -1, 0, 1, -1, -1, 1]
const DY = [0, 1, 0, -1, 1, 1, -1, -1]
const DL = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2]

function incise(h, uplift, base, n, dx, steps, dt, k, talus) {
  const N = n * n
  const rec = new Int32Array(N)
  const len = new Float32Array(N)
  const donors = new Int32Array(N + 1)
  const list = new Int32Array(N)
  const stack = new Int32Array(N)
  const area = new Float32Array(N)
  const next = new Int32Array(N * 8)
  const m = n - 1 // sizes are powers of two
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      for (let q = 0; q < 8; q++) next[(y * n + x) * 8 + q] = ((y + DY[q]) & m) * n + ((x + DX[q]) & m)
    }
  }
  // uneven rock hardness per edge keeps channels from snapping to the grid axes
  const hard = new Float32Array(N * 8)
  for (let i = 0; i < hard.length; i++) hard[i] = (0.55 + 0.9 * hash3(i, n, 7)) / DL[i & 7]
  for (let step = 0; step < steps; step++) {
    donors.fill(0)
    for (let i = 0; i < N; i++) {
      let best = 0
      let to = i
      let l = 1
      if (!base[i]) {
        for (let q = 0; q < 8; q++) {
          const j = next[i * 8 + q]
          const s = (h[i] - h[j]) * hard[i * 8 + q]
          if (s > best) {
            best = s
            to = j
            l = DL[q]
          }
        }
      }
      rec[i] = to
      len[i] = l * dx
      if (to !== i) donors[to + 1]++
    }
    for (let i = 0; i < N; i++) donors[i + 1] += donors[i]
    const fill = donors.slice(0, N)
    for (let i = 0; i < N; i++) if (rec[i] !== i) list[fill[rec[i]]++] = i
    // order from outlets upstream
    let top = 0
    let head = 0
    for (let i = 0; i < N; i++) if (rec[i] === i) stack[top++] = i
    while (head < top) {
      const i = stack[head++]
      for (let q = donors[i]; q < donors[i + 1]; q++) stack[top++] = list[q]
    }
    area.fill(dx * dx)
    for (let q = top - 1; q >= 0; q--) {
      const i = stack[q]
      if (rec[i] !== i) area[rec[i]] += area[i]
    }
    for (let q = 0; q < top; q++) {
      const i = stack[q]
      if (base[i]) continue
      const up = h[i] + uplift[i] * dt
      const r = rec[i]
      if (r === i) h[i] = up
      else {
        const f = (k * Math.pow(area[i], 0.46) * dt) / len[i]
        h[i] = (up + f * h[r]) / (1 + f)
      }
    }
    // rock fall limits the steepest faces
    const lim = talus * dx
    for (let i = 0; i < N; i++) {
      for (let q = 0; q < 4; q++) {
        const j = next[i * 8 + q]
        const over = h[i] - h[j] - lim
        if (over > 0) {
          h[i] -= over * 0.25
          h[j] += over * 0.25
        }
      }
    }
  }
  return h
}

function upsample(h, n) {
  const m = n * 2
  const out = new Float32Array(m * m)
  const w = [-0.0625, 0.5625, 0.5625, -0.0625]
  const tmp = new Float32Array(m * n)
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      tmp[y * m + x * 2] = h[y * n + x]
      let s = 0
      for (let q = 0; q < 4; q++) s += h[y * n + ((x + q - 1 + n) % n)] * w[q]
      tmp[y * m + x * 2 + 1] = s
    }
  }
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < m; x++) {
      out[y * 2 * m + x] = tmp[y * m + x]
      let s = 0
      for (let q = 0; q < 4; q++) s += tmp[((y + q - 1 + n) % n) * m + x] * w[q]
      out[(y * 2 + 1) * m + x] = s
    }
  }
  return out
}

/** Eroded relief as { size, data } with heights 0..1, wrapping on both axes. */
export const mountainTile = (seed = 5) =>
  cached('mountain:' + seed, () => {
    let n = 64
    const world = 64 // arbitrary length unit, slopes stay comparable between levels
    let h = tileFbm(n, 4, 4, 0.55, seed).map(v => v * 2)
    for (const [size, steps, dt] of [
      [64, 26, 1.1],
      [128, 10, 0.6],
      [256, 4, 0.3]
    ]) {
      if (size > n) {
        h = upsample(h, n)
        n = size
        const jitter = tileFbm(n, n >> 3, 3, 0.6, seed + n)
        const amp = 0.9 * (64 / n)
        for (let i = 0; i < h.length; i++) h[i] += (jitter[i] - 0.5) * amp * Math.min(1, h[i] * 0.4)
      }
      const broad = normalize(tileFbm(n, 2, 4, 0.5, seed + 31))
      const uplift = broad.map(v => 0.3 + 1.7 * v * v)
      // valley floors follow the zero lines of a smooth field, like glacial troughs
      const trough = tileFbm(n, 2, 3, 0.42, seed + 77)
      const base = Uint8Array.from(trough, v => (Math.abs(v - 0.5) < 0.016 ? 1 : 0))
      for (let i = 0; i < h.length; i++) if (base[i]) h[i] = 0
      h = incise(h, uplift, base, n, world / n, steps, dt, 0.5, 1.9)
    }
    // a gentle warp removes what is left of the grid directions
    const wx = tileFbm(n, 12, 3, 0.5, seed + 201)
    const wy = tileFbm(n, 12, 3, 0.5, seed + 202)
    const out = new Float32Array(n * n)
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const i = y * n + x
        out[i] = sampleField(h, n, (x + (wx[i] - 0.5) * 16) / n, (y + (wy[i] - 0.5) * 16) / n)
      }
    }
    normalize(out)
    return { size: n, data: out }
  })
