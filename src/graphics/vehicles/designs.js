// Registry of all vehicle designs. Every car lives in its own file.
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
export const DESIGNS = {}
FILES.forEach((design, i) => {
  const id = 'apex-' + String(i + 1).padStart(2, '0')
  DESIGNS[id] = Object.assign(design, { id })
})
const LIST = Object.values(DESIGNS)
/** Maps any id to a design; unknown ids get a stable generic pick. */
export function resolveDesign(id) {
  if (DESIGNS[id]) return DESIGNS[id]
  let h = 0
  for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return LIST[h % LIST.length]
}
