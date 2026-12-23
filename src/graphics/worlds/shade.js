// Baked tree shadows: a top down map that continues the look of the dynamic shadow map into
// the distance and replaces it on small devices.
import { clamp, sat } from '../core/math.js'

/** shape(kind, t) optionally gives the radius of a plant at height t, both relative to its height. */
export function createShade(ctx, land, set, { size = 1024, strength = 0.62, width = 0.2, shape = null } = {}) {
  const { THREE, u } = ctx
  const { near } = land
  const span = Math.max((near.nx - 1) * near.step, (near.nz - 1) * near.step)
  const k = size / span
  const map = new Float32Array(size * size).fill(1)
  const sun = u.uAxSun.value
  const flat = Math.hypot(sun.x, sun.z) || 1e-3
  const dx = -sun.x / flat
  const dz = -sun.z / flat
  const stretch = Math.min(flat / Math.max(sun.y, 0.05), 5)
  for (let i = 0; i < set.count; i++) {
    const h = set.a[i * 4 + 3]
    const x0 = (set.a[i * 4] - near.x0) * k
    const z0 = (set.a[i * 4 + 2] - near.z0) * k
    const l = Math.min(h * stretch, 62) * k
    const w = h * width * k
    const n = Math.max(1, Math.ceil(l * 0.8))
    for (let q = 0; q <= n; q++) {
      const t = q / n
      const r = (shape ? h * k * shape(set.kind[i], t) : w * (1 - t * 0.8)) + 0.45
      const cx = x0 + dx * l * t
      const cz = z0 + dz * l * t
      const a = strength * (1 - t * 0.35) * Math.min(1, 1.6 / (n * 0.35 + 1))
      const ax = Math.max(0, Math.floor(cx - r))
      const bx = Math.min(size - 1, Math.ceil(cx + r))
      const az = Math.max(0, Math.floor(cz - r))
      const bz = Math.min(size - 1, Math.ceil(cz + r))
      for (let z = az; z <= bz; z++) {
        for (let x = ax; x <= bx; x++) {
          const d = Math.hypot(x + 0.5 - cx, z + 0.5 - cz)
          const c = sat(r + 0.5 - d)
          if (c > 0) map[z * size + x] *= 1 - a * c
        }
      }
    }
  }
  const data = new Uint8Array(size * size)
  for (let i = 0; i < data.length; i++) data[i] = clamp(map[i], 0.24, 1) * 255
  u.uAxCanopy.value = ctx.texture(data, size, size, { format: THREE.RedFormat, clamp: true })
  u.uAxCanopyP.value.set(near.x0, near.z0, 1 / span, 1)
  return (x, z) => {
    const i = Math.floor((x - near.x0) * k)
    const j = Math.floor((z - near.z0) * k)
    return i < 0 || j < 0 || i >= size || j >= size ? 1 : data[j * size + i] / 255
  }
}
