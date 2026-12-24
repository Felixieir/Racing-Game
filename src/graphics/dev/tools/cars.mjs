// Checks finished car bodies without a browser: size, triangles of every detail level, build time.
//   node src/graphics/dev/tools/cars.mjs [apex-01 apex-02 ...]
import { DESIGNS } from '../../vehicles/designs.js'
import { assemble } from '../../vehicles/build.js'

/** Upper limits per detail level (body, wheels, interior and driver together); the car of the player's start is richer. */
export const limits = id => (id === 'apex-01' ? [145000, 52000, 14000, 9500] : [76000, 22000, 6600, 2900])

export function measure(d, variant = { rims: 0, spoiler: 0 }) {
  const levels = [0, 1, 2, 3].map(lod => {
    const t = performance.now()
    const a = assemble(d, variant, lod)
    const parts = [a.trim, a.paint, a.glass].filter(Boolean)
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
    let broken = 0
    for (const g of parts) {
      for (let i = 0; i < g.position.length; i++) {
        const v = g.position[i]
        if (!Number.isFinite(v)) broken++
        const k = i % 3
        if (v < box[k]) box[k] = v
        if (v > box[k + 3]) box[k + 3] = v
      }
    }
    return { triangles: parts.reduce((n, g) => n + g.index.length / 3, 0), ms: performance.now() - t, broken, box }
  })
  return { levels, size: [0, 1, 2].map(k => levels[0].box[k + 3] - levels[0].box[k]) }
}

if (process.argv[1]?.endsWith('cars.mjs')) {
  const ids = process.argv.slice(2)
  for (const id of ids.length ? ids : Object.keys(DESIGNS)) {
    const d = DESIGNS[id]
    if (!d) {
      console.log(id, 'missing')
      continue
    }
    const m = measure(d)
    const lods = m.levels.map((l, i) => `${(l.triangles / 1000).toFixed(1)}k${l.triangles > limits(id)[i] ? ' OVER' : ''}${l.broken ? ' NaN!' : ''}`).join(' / ')
    console.log(`${id} ${d.name.padEnd(13)} ${lods}   ${Math.round(m.levels.reduce((n, l) => n + l.ms, 0))} ms   ${m.size.map(v => v.toFixed(2)).join(' x ')} m`)
  }
}
