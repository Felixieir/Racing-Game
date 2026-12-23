import {
  createElement,
  Settings,
  ChevronRight,
  ChevronLeft,
  ChevronsRight,
  Sun,
  Sunset,
  CloudRain,
  Moon,
  SlidersHorizontal,
  MapPin,
  RotateCw,
  Flag,
  Timer,
  Gauge,
  Route,
  Zap,
  Mountain,
  Wind,
  X,
  LockKeyhole,
  Check,
  Pause,
  Camera,
  ArrowUp,
  ArrowDown,
  Download,
  Upload,
  Wrench,
  Crown,
} from 'lucide'
import { tracks } from '../game/profile.js'

const icons = {
  Settings,
  ChevronRight,
  ChevronLeft,
  ChevronsRight,
  clear: Sun,
  sunset: Sunset,
  rain: CloudRain,
  night: Moon,
  SlidersHorizontal,
  MapPin,
  RotateCw,
  circuit: Flag,
  sprint: Route,
  time: Timer,
  drift: Wind,
  drag: Zap,
  free: Gauge,
  elimination: Crown,
  jump: Mountain,
  X,
  LockKeyhole,
  Check,
  Pause,
  Camera,
  ArrowUp,
  ArrowDown,
  Download,
  Upload,
  Wrench,
}
export const icon = (name) => createElement(icons[name]).outerHTML
export const modes = {
  circuit: 'Rundstrecke',
  sprint: 'Sprint',
  time: 'Zeitfahren',
  drift: 'Drift',
  drag: 'Drag Racing',
  free: 'Freie Fahrt',
  elimination: 'Elimination',
  jump: 'Weitsprung',
}
export const skies = { sunset: 'Abend', clear: 'Sonne', night: 'Nacht', rain: 'Regen' }
export const ids = Object.keys(modes)
export const trackName = (id) => tracks.find((t) => t.id === id).name
export const money = (n) => n.toLocaleString('de-DE') + ' CR'
export const pad = (n) => String(n).padStart(2, '0')
export const clock = (t) =>
  pad(Math.floor(t / 60)) + ':' + pad(Math.floor(t) % 60) + '.' + pad(Math.floor(t * 100) % 100)
export const score = (m, v) => (m === 'jump' ? v.toFixed(1) + ' m' : Math.floor(v) + ' Pkt.')
export const best = (m, r) => (!r ? '–' : ['jump', 'drift'].includes(m) ? score(m, r.score) : clock(r.time))
export const loop = (m) => ['circuit', 'time', 'drift', 'elimination'].includes(m)
export function goal(e) {
  if (e.mode === 'time') return 'Zielzeit ' + clock(e.target)
  if (e.target) return 'Ziel ' + score(e.mode, e.target)
  if (e.mode === 'free') return 'Ohne Zeitlimit'
  if (e.mode === 'elimination') return 'Letzten Platz vermeiden'
  return 'Platz 1'
}
export function btn(action, label, cls = '', attrs = '') {
  return `<button data-action="${action}" class="${cls}" ${attrs}>${label}</button>`
}
export const tool = (cmd, name, title, cls = '') =>
  btn(cmd, icon(name), 'tool ' + cls, `aria-label="${title}" title="${title}"`)
export function field(title, id, options, value) {
  return `<label>${title}<select id="${id}">${Object.entries(options)
    .map(([v, name]) => `<option value="${v}" ${String(value) === v ? 'selected' : ''}>${name}</option>`)
    .join('')}</select></label>`
}
export const logo = `<svg role="img" aria-label="APEX" class="logo" viewBox="0 0 210 42" fill="currentColor">
<path fill="var(--red)" d="M0 42 32 0h12l14 42H23l8-10h11L36 13 14 42Z"/>
<path fill-rule="evenodd" d="M71 0h35q12 0 8 12l-2 7q-2 9-13 9H75l-4 14H58ZM81 10l-2.6 8H98l2.5-8Z"/>
<path d="M122 0h43l-3 10h-30l-2 6h28l-3 9h-28l-2 7h30l-3 10h-43Zm44 0h15l6 12 13-12h10l-20 21 11 21h-15l-6-12-13 12h-14l23-22Z"/></svg>`
