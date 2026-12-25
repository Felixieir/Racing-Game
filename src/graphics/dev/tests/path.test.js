import assert from 'node:assert/strict'
import test from 'node:test'
import { createPath, extend, runOut } from '../../track/path.js'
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

test('an extended course keeps the drivable part in place and moves its line and finish', () => {
  const track = TEST_TRACKS['ridge-sprint']()
  const path = createPath(track)
  assert.equal(path.finish, path.length)
  const lead = 56
  const tail = runOut(path, 150)
  assert.ok(tail >= 24 && tail <= 150)
  const long = extend(path, lead, tail)
  assert.ok(Math.abs(long.length - (path.length + lead + tail)) < 0.01)
  assert.deepEqual([long.from, long.to, long.finish], [lead, lead + path.length, lead + path.length])
  for (let s = 0; s <= path.length; s += 97) {
    const [a, b] = [path.at(s, {}), long.at(s + lead, {})]
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 0.02, `s ${s}`)
  }
  // both ends go on straight and level out
  for (const [s, end] of [[0, 0], [long.length, path.length]]) {
    assert.ok(Math.abs(long.at(s, {}).yaw - path.at(end, {}).yaw) < 1e-6)
    assert.ok(Math.abs(long.at(s, {}).slope) < 0.01)
  }
})

test('circuits start at zero and have no finish', () => {
  const path = createPath(TEST_TRACKS.coast())
  assert.deepEqual([path.line, path.finish, path.from, path.to], [0, null, 0, path.length])
})
