// Chooses the scenery for a session from track id, mode and phase. The published mapping
// lives in PROGRESS.md; unknown ids fall back to a neutral landscape. A world that is not
// finished exports null and is replaced by the closest finished one.
import { alpine, forest } from './alpine.js'
import { canyon } from './canyon.js'
import { coast } from './coast.js'
import { motorsport } from './motorsport.js'
import { neon } from './neon.js'
import { skylaunch } from './skylaunch.js'
import { studio } from './studio.js'

const RULES = [
  [/studio|garage|showroom|preview|menu/, 'studio'],
  [/launch|sky|ramp/, 'skylaunch'],
  [/ridge|alp|mount|sierra|pass$|summit|gipfel/, 'alpine'],
  [/forest|tann|wood|wald/, 'forest'],
  [/metro|neon|city|stadt|harbor|hafen|downtown|urban/, 'neon'],
  [/dune|canyon|desert|red|mesa|w(ü|ue)ste|sand/, 'canyon'],
  [/coast|pacific|beach|ocean|sea|costa|k(ü|ue)ste/, 'coast'],
  [/motorsport|speedway|circuit|ring|apex|arena|strip/, 'motorsport']
]
const ALL = { studio, alpine, forest, coast, neon, canyon, motorsport, skylaunch }
export const THEMES = Object.fromEntries(Object.entries(ALL).filter(([, t]) => t))

export function resolveThemeId(state) {
  if (state.phase === 'menu') return 'studio'
  const id = String(state.track?.id ?? '').toLowerCase()
  if (state.mode === 'jump' && THEMES.skylaunch) return 'skylaunch'
  if (state.mode === 'drag' && THEMES.motorsport) return 'motorsport'
  for (const [rule, name] of RULES) if (rule.test(id)) return name
  return THEMES.motorsport ? 'motorsport' : 'alpine'
}
export function resolveTheme(state, forced) {
  const name = forced && THEMES[forced] ? forced : resolveThemeId(state)
  return THEMES[name] || THEMES.alpine
}
