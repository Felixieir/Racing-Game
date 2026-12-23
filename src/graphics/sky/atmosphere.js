// Single scattering sky model evaluated on the CPU. One smooth radiance map drives the
// dome, the aerial perspective and the reflections, so horizon and fog always agree.
import { clamp, lerp, sat, smooth } from '../core/math.js'

const R = 6360e3
const HR = 8000
const HM = 1200
const BR = [5.802e-6, 13.558e-6, 33.1e-6]
const BO = [0.65e-6, 1.881e-6, 0.085e-6]
const OZONE = 15000

/** Chapman function approximation by Christian Schueler. */
function chapman(X, h, c) {
  const k = Math.sqrt(X + h)
  if (c >= 0) return (k / (k * c + 1)) * Math.exp(-h)
  const x0 = Math.sqrt(1 - c * c) * (X + h)
  return 2 * Math.sqrt(x0) * Math.exp(X - x0) - (k / (1 - k * c)) * Math.exp(-h)
}
const ozoneMass = mu => 1 / Math.sqrt(Math.max(1 - (1 - mu * mu) * (R / (R + 25000)) ** 2, 1e-4))

/** Colour of light arriving from direction cosine mu at the given altitude. */
export function transmittance(altitude, mu, mie) {
  const dr = HR * chapman(R / HR, altitude / HR, mu)
  const dm = HM * chapman(R / HM, altitude / HM, mu)
  const dz = OZONE * ozoneMass(mu)
  const m = mie * 4.44e-6 * dm
  return [0, 1, 2].map(i => Math.exp(-(BR[i] * dr + m + BO[i] * dz)))
}

/** Radiance of the clear sky in direction d for sun direction s (unit sun irradiance). */
export function scatter(d, s, altitude, mie, steps = 20) {
  const mu = Math.max(d[1], 0.002)
  const cosSun = d[0] * s[0] + d[1] * s[1] + d[2] * s[2]
  const r0 = R + altitude
  const top = R + 60000
  const b = r0 * mu
  const tMax = -b + Math.sqrt(b * b + top * top - r0 * r0)
  const pr = (3 / (16 * Math.PI)) * (1 + cosSun * cosSun)
  const g = 0.78
  const pm = ((3 / (8 * Math.PI)) * (1 - g * g) * (1 + cosSun * cosSun)) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * cosSun, 1.5))
  const out = [0, 0, 0]
  let od0 = 0
  let od1 = 0
  let od2 = 0
  let prev = 0
  for (let i = 0; i < steps; i++) {
    const t1 = tMax * Math.pow((i + 1) / steps, 2.4)
    const dt = t1 - prev
    const t = prev + dt * 0.5
    prev = t1
    const r = Math.sqrt(r0 * r0 + t * t + 2 * r0 * mu * t)
    const h = r - R
    const rr = Math.exp(-h / HR)
    const rm = Math.exp(-h / HM)
    const ro = Math.max(0, 1 - Math.abs(h - 25000) / 15000)
    const muS = (r0 * s[1] + t * cosSun) / r
    od0 += rr * dt * 0.5
    od1 += rm * dt * 0.5
    od2 += ro * dt * 0.5
    const lr = HR * chapman(R / HR, h / HR, muS)
    const lm = HM * chapman(R / HM, h / HM, muS)
    const lo = h < 25000 ? OZONE * ozoneMass(muS) : 0
    for (let c = 0; c < 3; c++) {
      const ext = mie * 4.44e-6
      const tau = BR[c] * (od0 + lr) + ext * (od1 + lm) + BO[c] * (od2 + lo)
      const view = Math.exp(-(BR[c] * od0 + ext * od1 + BO[c] * od2))
      const sr = BR[c] * rr
      const sm = mie * 3.996e-6 * rm
      // isotropic term stands in for higher scattering orders
      const multi = (sr + sm) * view * (0.055 + 0.05 * sat(s[1] * 3)) * Math.exp(-(BR[c] * lr * 0.35 + ext * lm * 0.3))
      out[c] += ((sr * pr + sm * pm) * Math.exp(-tau) + multi) * dt
    }
    od0 += rr * dt * 0.5
    od1 += rm * dt * 0.5
    od2 += ro * dt * 0.5
  }
  return out
}

export const SKY_W = 192
export const SKY_H = 96
/** Row centre to direction elevation; rows concentrate around the horizon. */
export const skyRowY = v => {
  const t = v * 2 - 1
  return Math.sign(t) * t * t
}
const uvOf = d => {
  const y = clamp(d[1], -1, 1)
  return [Math.atan2(d[2], d[0]) / (Math.PI * 2) + 0.5, 0.5 + 0.5 * Math.sign(y) * Math.sqrt(Math.abs(y))]
}
/** Bilinear lookup in a map produced by buildSky. */
export function sampleSky(sky, d) {
  const [u, v] = uvOf(d)
  const x = u * SKY_W - 0.5
  const y = clamp(v * SKY_H - 0.5, 0, SKY_H - 1.001)
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const tx = x - x0
  const ty = y - y0
  const a = ((x0 + SKY_W) % SKY_W) * 3
  const b = ((x0 + 1 + SKY_W) % SKY_W) * 3
  const r0 = y0 * SKY_W * 3
  const r1 = Math.min(SKY_H - 1, y0 + 1) * SKY_W * 3
  const m = sky.map
  return [0, 1, 2].map(c => lerp(lerp(m[r0 + a + c], m[r0 + b + c], tx), lerp(m[r1 + a + c], m[r1 + b + c], tx), ty))
}

/**
 * p: resolved lighting preset (see presets.js). Returns the radiance map and the derived
 * light colours, all already multiplied by p.energy.
 */
export function buildSky(p) {
  const s = p.sunDir
  const map = new Float32Array(SKY_W * SKY_H * 3)
  const night = p.night || 0
  const over = p.overcast || 0
  const e = p.energy
  const sunT = transmittance(p.altitude, Math.max(s[1], 0.01), p.mie)
  const half = SKY_H >> 1
  for (let j = SKY_H - 1; j >= half; j--) {
    const y = skyRowY((j + 0.5) / SKY_H)
    const c = Math.sqrt(1 - y * y)
    for (let i = 0; i < SKY_W; i++) {
      const a = ((i + 0.5) / SKY_W - 0.5) * Math.PI * 2
      const d = [Math.cos(a) * c, y, Math.sin(a) * c]
      let L = scatter(d, s, p.altitude, p.mie)
      L = L.map(v => v * e)
      if (over) {
        const cie = ((1 + 2 * y) / 3) * p.overcastLevel
        const glow = Math.pow(sat(d[0] * s[0] + d[1] * s[1] + d[2] * s[2]), 6) * 0.35
        L = L.map((v, k) => lerp(v, (cie + glow * p.overcastLevel) * p.overcastTint[k], over))
      }
      if (night) {
        const h = Math.exp(-y * 5)
        L = L.map((v, k) => v * p.nightScale[k] + p.nightBase[k] * (0.55 + 0.45 * h) + p.cityGlow[k] * Math.exp(-y * 9))
      }
      const o = (j * SKY_W + i) * 3
      for (let k = 0; k < 3; k++) map[o + k] = L[k] * p.skyTint[k]
    }
  }
  // below the horizon: continue with the horizon haze, slightly darker towards the nadir
  for (let j = half - 1; j >= 0; j--) {
    const y = -skyRowY((j + 0.5) / SKY_H)
    for (let i = 0; i < SKY_W; i++) {
      const o = (j * SKY_W + i) * 3
      const q = (half * SKY_W + i) * 3
      const k = lerp(1, 0.72, smooth(0, 0.6, y))
      for (let c = 0; c < 3; c++) map[o + c] = map[q + c] * k
    }
  }
  const sun = sunT.map((v, k) => v * e * p.sunScale * p.sunTint[k])
  // cosine weighted irradiance of the upper hemisphere
  const up = [0, 0, 0]
  const horizon = [0, 0, 0]
  let w = 0
  for (let j = half; j < SKY_H; j++) {
    const y0 = skyRowY(j / SKY_H)
    const y1 = skyRowY((j + 1) / SKY_H)
    const y = (y0 + y1) / 2
    for (let i = 0; i < SKY_W; i++) {
      const o = (j * SKY_W + i) * 3
      const k = ((y1 - y0) * (Math.PI * 2)) / SKY_W
      for (let c = 0; c < 3; c++) {
        up[c] += map[o + c] * y * k
        if (j === half + 6) horizon[c] += map[o + c] / SKY_W
      }
      w += k
    }
  }
  const sunCos = Math.max(0, s[1])
  const ground = [0, 1, 2].map(c => (p.groundAlbedo[c] * (up[c] + sun[c] * sunCos)) / Math.PI)
  return { map, sun, up: up.map(v => v / Math.PI), horizon, ground, sunDir: s }
}
