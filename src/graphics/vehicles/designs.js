// Registry of all vehicle designs. Every car lives in its own file; a missing design (null)
// falls back to the closest finished car of the same class.
import a01 from './designs/apex-01.js'
import a02 from './designs/apex-02.js'
import a03 from './designs/apex-03.js'
import a04 from './designs/apex-04.js'
import a05 from './designs/apex-05.js'
import a06 from './designs/apex-06.js'
import a07 from './designs/apex-07.js'
import a08 from './designs/apex-08.js'
import a09 from './designs/apex-09.js'
import a10 from './designs/apex-10.js'
import a11 from './designs/apex-11.js'
import a12 from './designs/apex-12.js'
import a13 from './designs/apex-13.js'
import a14 from './designs/apex-14.js'
import a15 from './designs/apex-15.js'
import a16 from './designs/apex-16.js'
import a17 from './designs/apex-17.js'
import a18 from './designs/apex-18.js'
import a19 from './designs/apex-19.js'
import a20 from './designs/apex-20.js'
import a21 from './designs/apex-21.js'
import a22 from './designs/apex-22.js'
import a23 from './designs/apex-23.js'
import a24 from './designs/apex-24.js'
import a25 from './designs/apex-25.js'

const FILES = [a01, a02, a03, a04, a05, a06, a07, a08, a09, a10, a11, a12, a13, a14, a15, a16, a17, a18, a19, a20, a21, a22, a23, a24, a25]
/** Body class of each catalog entry, also used to pick a stand-in. */
export const CLASSES = {
  'apex-01': 'sport', 'apex-02': 'compact', 'apex-03': 'offroad', 'apex-04': 'compact', 'apex-05': 'muscle',
  'apex-06': 'offroad', 'apex-07': 'sport', 'apex-08': 'compact', 'apex-09': 'sport', 'apex-10': 'race',
  'apex-11': 'sport', 'apex-12': 'electric', 'apex-13': 'offroad', 'apex-14': 'electric', 'apex-15': 'muscle',
  'apex-16': 'super', 'apex-17': 'electric', 'apex-18': 'super', 'apex-19': 'race', 'apex-20': 'offroad',
  'apex-21': 'super', 'apex-22': 'hyper', 'apex-23': 'electric', 'apex-24': 'hyper', 'apex-25': 'hyper'
}
export const DESIGNS = {}
FILES.forEach((d, i) => {
  const id = 'apex-' + String(i + 1).padStart(2, '0')
  if (d) DESIGNS[id] = Object.assign(d, { id, class: d.class || CLASSES[id] })
})
const LIST = Object.keys(DESIGNS)
const picks = new Map()
/** Maps any id to a design; unknown ids get a stable generic pick. */
export function resolveDesign(id) {
  if (DESIGNS[id]) return DESIGNS[id]
  if (!picks.has(id)) {
    const same = LIST.filter(k => DESIGNS[k].class === CLASSES[id])
    const from = same.length ? same : LIST
    let h = 0
    for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0
    picks.set(id, DESIGNS[from[h % from.length]])
  }
  return picks.get(id)
}
