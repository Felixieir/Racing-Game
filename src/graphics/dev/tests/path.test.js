import assert from 'node:assert/strict'
import test from 'node:test'
import { createPath } from '../../track/path.js'
import { TEST_TRACKS } from '../fixtures/tracks.js'

test('path interpolates linearly and projects back onto itself', () => {
  for (const id in TEST_TRACKS) {
    const track = TEST_TRACKS[id]()
    const path = createPath(track)
    for (let k = 0; k < 60; k++) {
      const s = (k / 60) * path.length
      const p = path.at(s)
      const off = ((k % 7) - 3) * 1.1
      const q = path.project(p.x + p.rx * off, p.z + p.rz * off)
      const ds = Math.abs(q.s - p.s)
      assert.ok(Math.min(ds, path.length - ds) < 1.2, `${id} s ${p.s} -> ${q.s}`)
      assert.ok(Math.abs(q.lateral - off) < 0.12, `${id} lateral ${off} -> ${q.lateral}`)
    }
  }
})

test('inner side of closed loops', () => {
  const ring = dir => ({
    closed: true,
    width: 16,
    points: Array.from({ length: 64 }, (_, i) => {
      const a = (i / 64) * Math.PI * 2 * dir
      return { x: Math.cos(a) * 100, y: 0, z: Math.sin(a) * 100, yaw: Math.atan2(Math.sin(a) * dir, -Math.cos(a) * dir) }
    })
  })
  for (const dir of [1, -1]) {
    const path = createPath(ring(dir))
    const p = path.at(10)
    const inside = Math.hypot(p.x + p.rx * path.inner * 10, p.z + p.rz * path.inner * 10)
    assert.ok(inside < 95, `direction ${dir}: ${inside}`)
  }
})
