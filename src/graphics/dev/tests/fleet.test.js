import assert from 'node:assert/strict'
import test from 'node:test'
import { assemble, assembled, assembleSteps } from '../../vehicles/build.js'
import { DESIGNS, resolveDesign } from '../../vehicles/designs.js'
import { RIM_FINISHES, RIM_STYLES } from '../../vehicles/wheels.js'
import { limits, measure } from '../tools/cars.mjs'

test('25 different cars in eight classes, all close to the size of the contract', () => {
  const ids = Array.from({ length: 25 }, (_, i) => 'apex-' + String(i + 1).padStart(2, '0'))
  assert.deepEqual(Object.keys(DESIGNS).sort(), ids)
  const list = ids.map(id => DESIGNS[id])
  assert.equal(new Set(list.map(d => d.name)).size, 25)
  assert.equal(new Set(list.map(d => d.class)).size, 8)
  for (const d of list) {
    assert.ok(d.length > 3.5 && d.length < 5.1 && d.width > 1.6 && d.width < 2.2 && d.height > 1 && d.height < 2, d.name)
    assert.equal(d.rims.length, 3, d.name)
  }
  assert.ok(resolveDesign('unknown').name)
})

test('every rim design and finish of the fleet exists', () => {
  // an unknown name would silently turn into the standard wheel
  for (const d of Object.values(DESIGNS)) {
    for (const rim of d.rims) {
      assert.ok(RIM_STYLES.includes(rim.style), `${d.name}: ${rim.style}`)
      for (const name of [rim.finish, rim.accent]) assert.ok(!name || RIM_FINISHES.includes(name), `${d.name}: ${name}`)
    }
  }
})

test('car bodies are finite and stay within the budget of every detail level', () => {
  for (const id of ['apex-02', 'apex-24']) {
    const { levels } = measure(DESIGNS[id])
    levels.forEach((l, lod) => {
      assert.equal(l.broken, 0, id)
      assert.ok(l.triangles > 1000 && l.triangles <= limits(id)[lod], `${id} level ${lod}: ${l.triangles}`)
    })
  }
})

test('models are built in small steps and only those of the last cars stay in memory', () => {
  const list = Object.values(DESIGNS)
  const work = assembleSteps(list[0], {}, 3)
  let steps = 0
  while (!work.next().done) steps++
  assert.ok(steps > 10 && assembled(list[0], {}, 3))
  for (const d of list.slice(1)) assemble(d, {}, 3)
  assert.ok(!assembled(list[0], {}, 3))
  assert.ok(assembled(list.at(-1), {}, 3))
})
