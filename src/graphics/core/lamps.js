// Artificial light along a course: a strip texture stores the irradiance that arrives on
// the road, cars additionally mirror the periodic lamp rows analytically.
import { clamp } from './math.js'

/** GLSL for materials of cars: course coordinates come from per car uniforms. */
export const ROWS = /* glsl */ `
uniform vec4 uAxRowA; // period, height, half length, half width of a lamp
uniform vec4 uAxRowB; // lateral position of the outer rows, count of rows, softness, strength
uniform vec3 uAxRowC; // lamp radiance
uniform vec4 uCarRow; // course position of the car: s, lateral, ground height, share of lamp light
uniform vec4 uCarDir; // forward xz, position xz
uniform sampler2D uAxStrip;
uniform vec4 uAxStripP;
vec3 axRowLocal(vec3 w) {
  vec2 d = w.xz - uCarDir.zw;
  return vec3(uCarRow.y + dot(d, vec2(-uCarDir.y, uCarDir.x)), w.y - uCarRow.z, uCarRow.x + dot(d, uCarDir.xy));
}
vec3 axRowLight(vec3 q) {
  float k = abs(q.x) / uAxStripP.y;
  return textureLod(uAxStrip, vec2(q.z * uAxStripP.x, q.x / uAxStripP.y * 0.5 + 0.5), 0.0).rgb * uAxStripP.z * (1.0 - smoothstep(0.9, 1.6, k));
}
// mirrored lamps, soft: widening by roughness and distance
vec3 axRowMirror(vec3 q, vec3 r, float rough) {
  vec3 d = vec3(dot(r.xz, vec2(-uCarDir.y, uCarDir.x)), r.y, dot(r.xz, uCarDir.xy));
  if (d.y < 0.03 || uCarRow.w <= 0.0) return vec3(0.0);
  float t = (uAxRowA.y - q.y) / d.y;
  float s = q.z + d.z * t, x = q.x + d.x * t;
  float soft = uAxRowB.z + rough * t * 0.9;
  float a = abs(fract(s / uAxRowA.x) - 0.5) * uAxRowA.x;
  float la = smoothstep(uAxRowA.z + soft, uAxRowA.z - soft, a);
  float gap = uAxRowB.y > 1.5 ? 2.0 * uAxRowB.x / (uAxRowB.y - 1.0) : 1e3;
  float col = clamp(floor((x + uAxRowB.x) / gap + 0.5), 0.0, uAxRowB.y - 1.0);
  float b = abs(x + uAxRowB.x - col * gap);
  float lb = smoothstep(uAxRowA.w + soft, uAxRowA.w - soft, b);
  float spread = (uAxRowA.z * uAxRowA.w) / ((uAxRowA.z + soft * 0.5) * (uAxRowA.w + soft * 0.5));
  return uAxRowC * la * lb * spread * uCarRow.w * exp(-t * 0.012);
}
`

/**
 * lamps: [{ s, lat, h, power, color, k }] light the road (irradiance = power cos^k / d^2).
 * rows: { period, height, half: [length, width], lateral, count, radiance, share(s, lat) }.
 */
export function createLamps(ctx, path, { lamps, rows, span = path.half + 9, reach = 26, columns = 0 }) {
  const { THREE, u } = ctx
  const W = columns || clamp(2 ** Math.ceil(Math.log2(path.length / 1.1)), 256, 2048)
  const H = 24
  const map = new Float32Array(W * H * 3)
  const ds = path.length / W
  for (const l of lamps) {
    const n = Math.ceil((l.reach ?? reach) / ds)
    const c = Math.floor(l.s / ds)
    const col = l.color || [1, 0.82, 0.6]
    for (let i = c - n; i <= c + n; i++) {
      const q = path.closed ? ((i % W) + W) % W : i
      if (q < 0 || q >= W) continue
      const a = (i + 0.5) * ds - l.s
      for (let j = 0; j < H; j++) {
        const b = (((j + 0.5) / H) * 2 - 1) * span - l.lat
        const d2 = a * a + b * b + l.h * l.h
        const cos = l.h / Math.sqrt(d2)
        const e = (l.power * cos ** (l.k ?? 3)) / d2
        const o = (j * W + q) * 3
        for (let k = 0; k < 3; k++) map[o + k] += e * col[k]
      }
    }
  }
  let peak = 1e-6
  for (const v of map) peak = Math.max(peak, v)
  const half = THREE.DataUtils.toHalfFloat
  const data = new Uint16Array(W * H * 4)
  for (let i = 0; i < W * H; i++) {
    for (let k = 0; k < 3; k++) data[i * 4 + k] = half(Math.min(map[i * 3 + k], 60))
    data[i * 4 + 3] = 15360
  }
  u.uAxStrip.value = ctx.texture(data, W, H, {
    type: THREE.HalfFloatType,
    mipmaps: false,
    wrapS: path.closed ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping
  })
  u.uAxStripP.value.set(1 / path.length, span, 1, 0)
  const r = { period: 12, height: 7, half: [0.8, 0.15], lateral: 4, count: 2, radiance: [8, 7, 5], ...rows }
  u.uAxRowA.value.set(r.period, r.height, r.half[0], r.half[1])
  u.uAxRowB.value.set(r.lateral, r.count, 0.06, 1)
  u.uAxRowC.value.set(...r.radiance)
  ctx.rows = r
  const strip = {
    peak,
    /** Average irradiance on the road at a course position, for quick decisions on the CPU. */
    at(s, lat = 0) {
      const i = Math.min(W - 1, Math.max(0, Math.floor((path.closed ? ((s % path.length) + path.length) % path.length : s) / ds)))
      const j = clamp(Math.floor(((lat / span) * 0.5 + 0.5) * H), 0, H - 1)
      const o = (j * W + i) * 3
      return [map[o], map[o + 1], map[o + 2]]
    }
  }
  /** Effects light their particles with it. */
  ctx.lampAt = strip.at
  return strip
}
