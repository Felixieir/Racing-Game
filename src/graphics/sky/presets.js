// Translates state.weather plus the world theme into one resolved lighting description.
import { clamp, finite, lerp, sat } from '../core/math.js'

const rad = Math.PI / 180

const BASE = {
  altitude: 300,
  mie: 1,
  energy: 4.2,
  fill: 1.9, // brightens ambient light on the ground, the sky itself is unaffected
  fillTint: [1, 1, 1],
  envGain: 1.25, // reflections on cars
  sunElevation: 40,
  sunAzimuth: 140, // degrees, relative to the start heading, 0 = straight ahead, positive = right
  sunScale: 1,
  sunTint: [1, 1, 1],
  skyTint: [1, 1, 1],
  groundAlbedo: [0.16, 0.17, 0.12],
  roadAlbedo: [0.105, 0.106, 0.11],
  overcast: 0,
  overcastLevel: 0.6,
  overcastTint: [0.92, 0.97, 1.05],
  night: 0,
  nightScale: [0.02, 0.02, 0.02],
  nightBase: [0, 0, 0],
  cityGlow: [0, 0, 0],
  exposure: 1,
  contrast: 1.04,
  saturation: 1.08,
  tint: [1, 1, 1],
  fogDensity: 0.00012,
  fogFalloff: 0.004,
  cloudCover: 0.4,
  cloudShadow: 0.45,
  cirrus: 0.5,
  stars: 0,
  lamps: 0,
  headlights: 0,
  shadow: 1
}

const PRESETS = {
  clear: { exposure: 1.7, contrast: 1.06 },
  sunset: {
    sunElevation: 9,
    sunAzimuth: 42,
    mie: 2.1,
    energy: 4.6,
    fill: 3.1,
    fillTint: [1.16, 0.98, 0.86],
    envGain: 1.7,
    sunScale: 1.15,
    sunTint: [1.06, 0.93, 0.78],
    skyTint: [1.08, 0.95, 1.12],
    exposure: 1.5,
    contrast: 1.05,
    saturation: 1.12,
    fogDensity: 0.00026,
    cloudCover: 0.46,
    cloudShadow: 0.25,
    cirrus: 0.9,
    headlights: 0.45,
    lamps: 0.5
  },
  sunrise: {
    fill: 3.9,
    fillTint: [1.1, 0.98, 0.96],
    envGain: 1.8,
    sunElevation: 7,
    sunAzimuth: -55,
    mie: 1.9,
    energy: 4.8,
    sunScale: 1.3,
    sunTint: [1.05, 0.94, 0.86],
    skyTint: [1.14, 0.96, 1.1],
    exposure: 1.95,
    contrast: 1.02,
    saturation: 1.12,
    fogDensity: 0.0006,
    fogFalloff: 0.016,
    cloudCover: 0.34,
    cirrus: 0.8,
    headlights: 0.45,
    lamps: 0.4
  },
  night: {
    fill: 13,
    fillTint: [0.82, 0.98, 1.12],
    envGain: 7,
    sunElevation: 34,
    sunAzimuth: 60,
    night: 1,
    energy: 4.2,
    sunScale: 0.1,
    sunTint: [0.62, 0.8, 1.25],
    nightScale: [0.012, 0.018, 0.028],
    nightBase: [0.0018, 0.003, 0.0062],
    exposure: 5.2,
    contrast: 1.06,
    saturation: 1.06,
    cloudCover: 0.36,
    cloudShadow: 0.3,
    stars: 1,
    lamps: 1,
    headlights: 1,
    shadow: 0.85
  },
  rain: {
    fill: 1.5,
    envGain: 1.3,
    sunElevation: 48,
    overcast: 1,
    overcastLevel: 0.5,
    sunScale: 0.1,
    energy: 4.2,
    exposure: 1.7,
    contrast: 1.06,
    saturation: 1.04,
    fogDensity: 0.0009,
    fogFalloff: 0.0025,
    cloudCover: 0.8,
    cloudShadow: 0,
    cirrus: 0,
    lamps: 0.7,
    headlights: 0.8,
    shadow: 0.55
  }
}

/** weather: contract object; theme: { lighting: { base, sunset, ... } }; heading: start yaw. */
export function resolveLighting(weather, theme = {}, heading = 0) {
  const name = PRESETS[weather?.preset] ? weather.preset : 'clear'
  const rain = sat(finite(weather?.rain, name === 'rain' ? 1 : 0))
  const fog = sat(finite(weather?.fog, 0.2))
  const p = { ...BASE, ...(theme.lighting?.base || {}), ...PRESETS[name], ...(theme.lighting?.[name] || {}), ...(theme.lighting?.any || {}) }
  p.name = name
  p.rain = rain
  p.wet = Math.max(name === 'rain' ? 0.65 : 0, sat(rain * 1.4), p.wetness || 0)
  if (rain > 0 && name !== 'rain') {
    // rain on top of another preset: close the cloud deck and dim the sun
    p.overcast = Math.max(p.overcast, rain * 0.85)
    p.sunScale *= lerp(1, 0.2, rain)
    p.cloudCover = lerp(p.cloudCover, 0.8, rain)
    p.headlights = Math.max(p.headlights, 0.7)
    p.exposure *= lerp(1, 1.15, rain)
    if (p.night) p.overcastLevel *= 0.03
  }
  p.fogDensity *= 0.35 + fog * 5
  p.fogDensity *= 1 + rain * 1.4
  const el = clamp(p.sunElevation, 2, 85) * rad
  const az = heading - p.sunAzimuth * rad
  p.sunDir = [-Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)]
  return p
}
