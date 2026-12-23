// Quality tiers and an adaptive governor. Resolution belongs to the renderer owner, so the
// governor only scales work done inside the graphics module (see PROGRESS.md for hints).
import { clamp } from './math.js'

export const TIERS = {
  low: { cells: 8, shadowSize: 1024, shadowTaps: 1, shadowNear: false, shadowRange: 34, headlights: 1, env: 256, trees: 0.45, grass: 0, particles: 420, lod: 0.55, heroLod: 1, aniso: 2, water: 0 },
  medium: { cells: 10, shadowSize: 1536, shadowTaps: 1, shadowNear: true, shadowRange: 46, headlights: 2, env: 512, trees: 0.7, grass: 0.45, particles: 800, lod: 0.8, heroLod: 0, aniso: 4, water: 1 },
  high: { cells: 12, shadowSize: 2048, shadowTaps: 2, shadowNear: true, shadowRange: 58, headlights: 3, env: 1024, trees: 1, grass: 1, particles: 1400, lod: 1, heroLod: 0, aniso: 8, water: 1 },
  ultra: { cells: 16, shadowSize: 3072, shadowTaps: 2, shadowNear: true, shadowRange: 74, headlights: 3, env: 1024, trees: 1.25, grass: 1.5, particles: 2000, lod: 1.5, heroLod: 0, aniso: 16, water: 1 }
}

let requested = 'auto'
/** Optional integration hook: 'auto' | 'low' | 'medium' | 'high' | 'ultra'. Applies to the next scene. */
export function setGraphicsQuality(level) {
  requested = TIERS[level] ? level : 'auto'
}
export const getGraphicsQuality = () => requested

export function detectTier() {
  const nav = globalThis.navigator
  if (!nav) return 'high'
  const touch = (nav.maxTouchPoints || 0) > 1
  const cores = nav.hardwareConcurrency || 4
  if (touch) return cores >= 6 ? 'medium' : 'low'
  return cores >= 4 ? 'high' : 'medium'
}

export function createQuality(level) {
  const name = TIERS[level] ? level : TIERS[requested] ? requested : detectTier()
  const tier = { ...TIERS[name] }
  let mean = 1 / 60
  let hold = 2
  const q = {
    name,
    tier,
    adaptive: level ? false : requested === 'auto',
    /** 0.4 .. 1, scales vegetation range, particle counts and vehicle LOD distances. */
    detail: 1,
    tick(dt) {
      if (dt <= 0 || !q.adaptive) return
      mean += (dt - mean) * 0.04
      hold -= dt
      if (hold > 0) return
      if (mean > 1 / 34) {
        q.detail = clamp(q.detail - 0.12, 0.4, 1)
        hold = 1.2
      } else if (mean < 1 / 55 && q.detail < 1) {
        q.detail = clamp(q.detail + 0.04, 0.4, 1)
        hold = 2.5
      }
    }
  }
  return q
}
