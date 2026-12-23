export const clamp = (v, a, b) => v < a ? a : v > b ? b : v
export const lerp = (a, b, t) => a + (b - a) * t
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt))
export const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d }
export const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
export const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a)
export const pick = a => a[Math.random() * a.length | 0]
const P = (() => { const r = rng(9), a = new Float32Array(512); for (let i = 0; i < 512; i++) a[i] = r(); return a })()
const h = (x, y) => P[((x * 73856093) ^ (y * 19349663)) & 511]
export function noise(x, y) { const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j); return lerp(lerp(h(i, j), h(i + 1, j), u), lerp(h(i, j + 1), h(i + 1, j + 1), u), v) }
