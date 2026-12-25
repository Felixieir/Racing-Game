import assert from 'node:assert/strict'
import test from 'node:test'
import { TRACK_BLUEPRINTS } from '../../index.js'
import { TEST_TRACKS } from '../fixtures/tracks.js'
import { inspect } from '../tools/clear.mjs'

test('road and scenery respect the drivable corridor of the contract', () => {
  for (const id of ['metro', 'forest-sprint', 'coast-drag']) {
    const { road, samples, found } = inspect(TEST_TRACKS[id]())
    assert.ok(samples > 5e4, `${id}: ${samples} samples`)
    assert.ok(road < 0.05, `${id}: road leaves the contract by ${road} m`)
    assert.deepEqual([...found.keys()], [], `${id}: geometry in the way`)
  }
})

test('proposed courses are closed, evenly sampled and keep clear of themselves', () => {
  assert.equal(TRACK_BLUEPRINTS.length, 3)
  for (const { id, controls } of TRACK_BLUEPRINTS) {
    const { points: p, length, width, closed } = TEST_TRACKS[id]()
    assert.ok(closed && controls.length > 12 && length > 2000, id)
    for (let i = 0; i < p.length; i++) {
      const q = p[(i + 1) % p.length]
      const d = Math.hypot(q.x - p[i].x, q.z - p[i].z)
      assert.ok(d > 2 && d < 6, `${id}: spacing ${d} at ${p[i].s}`)
      assert.ok(Math.abs(q.y - p[i].y) / d < 0.16, `${id}: slope at ${p[i].s}`)
      for (let j = i + 12; j < p.length; j += 3) {
        const along = Math.min(p[j].s - p[i].s, length - p[j].s + p[i].s)
        if (along > 90) assert.ok(Math.hypot(p[j].x - p[i].x, p[j].z - p[i].z) > width + 3, `${id}: ${p[i].s} meets ${p[j].s}`)
      }
    }
  }
})
