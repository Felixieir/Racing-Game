// Chooses the scenery for a session from track id, mode and phase. The published mapping
// lives in PROGRESS.md; unknown ids get the race circuit.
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
const THEMES = { studio, alpine, forest, coast, neon, canyon, motorsport, skylaunch }

export function resolveThemeId(state) {
  if (state.phase === 'menu') return 'studio'
  const id = String(state.track?.id ?? '').toLowerCase()
  if (state.mode === 'jump') return 'skylaunch'
  if (state.mode === 'drag') return 'motorsport'
  for (const [rule, name] of RULES) if (rule.test(id)) return name
  return 'motorsport'
}
export function resolveTheme(state, forced) {
  return THEMES[forced] ?? THEMES[resolveThemeId(state)]
}
