import { ARENA } from '../world/terrain.js'
// Wegfindung auf 1-m-Raster (A*), geglättet per Sichtlinie; dazu Deckungspunkte an Hindernissen
export const HALF = ARENA + 6, SIZE = HALF * 2
export class Nav {
  constructor(blockedFn, heightFn) {
    const n = SIZE; this.n = n; this.cost = new Float32Array(n * n)
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i - HALF + .5, z = j - HALF + .5, s = Math.max(Math.abs(heightFn(x + .6, z) - heightFn(x - .6, z)), Math.abs(heightFn(x, z + .6) - heightFn(x, z - .6))) / 1.2; this.cost[j * n + i] = Math.hypot(x, z) > ARENA + 4 || blockedFn(x, z) || s > 1.15 ? 0 : 1 + s * s * 2.5 }
    // Randzellen neben Hindernissen etwas teurer, damit Figuren Abstand halten
    const c2 = this.cost.slice(); for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i; if (!this.cost[k]) continue; if (!this.cost[k - 1] || !this.cost[k + 1] || !this.cost[k - n] || !this.cost[k + n]) c2[k] += .7 } this.cost = c2
    this.g = new Float32Array(n * n); this.from = new Int32Array(n * n); this.mark = new Uint32Array(n * n); this.done = new Uint32Array(n * n); this.run = 0; this.heap = []
  }
  idx(x, z) { const i = Math.floor(x + HALF), j = Math.floor(z + HALF); return i < 0 || j < 0 || i >= this.n || j >= this.n ? -1 : j * this.n + i }
  free(x, z) { const k = this.idx(x, z); return k >= 0 && this.cost[k] > 0 }
  nearest(x, z, R = 5) { if (this.free(x, z)) return this.idx(x, z); let b = -1, bd = 1e9; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const k = this.idx(x + i, z + j), d = i * i + j * j; if (k >= 0 && this.cost[k] > 0 && d < bd) { bd = d; b = k } } return b }
  line(ax, az, bx, bz) { const d = Math.hypot(bx - ax, bz - az), s = Math.ceil(d / .4); for (let i = 0; i <= s; i++) { const t = i / s; if (!this.free(ax + (bx - ax) * t, az + (bz - az) * t)) return false } return true }
  path(ax, az, bx, bz) {
    const n = this.n, s = this.nearest(ax, az), e = this.nearest(bx, bz); if (s < 0 || e < 0) return null; if (s === e) return [[bx, bz]]
    const run = ++this.run, H = this.heap, g = this.g, f = this.F ||= new Float32Array(n * n); H.length = 0; const ex = e % n, ey = e / n | 0, h = k => { const dx = Math.abs(k % n - ex), dy = Math.abs((k / n | 0) - ey); return Math.max(dx, dy) + .414 * Math.min(dx, dy) }
    const up = i => { const v = H[i]; while (i) { const p = (i - 1) >> 1; if (f[H[p]] <= f[v]) break; H[i] = H[p]; i = p } H[i] = v }, pop = () => { const r = H[0], v = H.pop(); if (H.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= H.length) break; if (c + 1 < H.length && f[H[c + 1]] < f[H[c]]) c++; if (f[H[c]] >= f[v]) break; H[i] = H[c]; i = c } H[i] = v } return r }
    g[s] = 0; f[s] = h(s); this.mark[s] = run; this.from[s] = -1; H.push(s); let it = 0
    while (H.length && it++ < 14000) {
      const k = pop(); if (this.done[k] === run) continue; this.done[k] = run; if (k === e) break
      const x = k % n, y = k / n | 0
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= n || Y >= n) continue; const q = Y * n + X, c = this.cost[q]; if (!c || this.done[q] === run || (dx && dy && (!this.cost[y * n + X] || !this.cost[Y * n + x]))) continue; const G = g[k] + c * (dx && dy ? 1.414 : 1); if (this.mark[q] !== run || G < g[q]) { g[q] = G; f[q] = G + h(q); this.mark[q] = run; this.from[q] = k; H.push(q); up(H.length - 1) } }
    }
    if (this.done[e] !== run) return null
    const P = []; for (let k = e; k >= 0; k = this.from[k]) P.push([k % n - HALF + .5, (k / n | 0) - HALF + .5]); P.reverse(); if (this.free(bx, bz)) P[P.length - 1] = [bx, bz]
    const o = []; let i = 0; while (i < P.length - 1) { let j = Math.min(P.length - 1, i + 14); while (j > i + 1 && !this.line(P[i][0], P[i][1], P[j][0], P[j][1])) j--; o.push(P[j]); i = j } return o
  }
  // Freie Zellen direkt neben Hindernissen
  coverCells() { const o = [], n = this.n; for (let j = 2; j < n - 2; j++) for (let i = 2; i < n - 2; i++) { const k = j * n + i; if (this.cost[k] && (!this.cost[k - 1] || !this.cost[k + 1] || !this.cost[k - n] || !this.cost[k + n])) o.push([i - HALF + .5, j - HALF + .5]) } return o }
}
