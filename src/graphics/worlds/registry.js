// Chooses the scenery for a session from track id, mode and phase. The published mapping
// lives in PROGRESS.md; unknown ids fall back to a neutral landscape.
import { alpine } from './alpine.js'
import { studio } from './studio.js'

const RULES = [
  [/studio|garage|showroom|preview|menu/, 'studio'],
  [/launch|sky|ramp/, 'skylaunch'],
  [/ridge|alp|mount|sierra|pass|summit|gipfel/, 'alpine'],
  [/forest|tann|wood|wald/, 'forest'],
  [/metro|neon|city|stadt|harbor|hafen|downtown|urban/, 'neon'],
  [/dune|canyon|desert|red|mesa|w(ü|ue)ste|sand/, 'canyon'],
  [/coast|pacific|beach|ocean|sea|costa|k(ü|ue)ste/, 'coast'],
  [/motorsport|speedway|circuit|ring|apex|arena|strip/, 'motorsport']
]
export const THEMES = { studio, alpine }

export function resolveThemeId(state) {
  if (state.phase === 'menu') return 'studio'
  const id = String(state.track?.id ?? '').toLowerCase()
  if (state.mode === 'jump' && THEMES.skylaunch) return 'skylaunch'
  if (state.mode === 'drag' && THEMES.motorsport) return 'motorsport'
  for (const [rule, name] of RULES) if (rule.test(id)) return name
  return 'alpine'
}
export function resolveTheme(state, forced) {
  const name = forced && THEMES[forced] ? forced : resolveThemeId(state)
  return THEMES[name] || (name === 'forest' ? THEMES.alpine : null) || THEMES.alpine
}
