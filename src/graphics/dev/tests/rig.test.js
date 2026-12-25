import assert from 'node:assert/strict'
import test from 'node:test'
import { CAMERA_MODES, createCameraRig } from '../../index.js'
import { createPath } from '../../track/path.js'
import { resolveThemeId } from '../../worlds/registry.js'
import { carEntry, frame, freeze } from '../fixtures/frame.js'
import { TEST_TRACKS } from '../fixtures/tracks.js'

const solid = (pose, note) => {
  for (const v of [pose.position, pose.target, pose.up]) assert.ok([v.x, v.y, v.z].every(Number.isFinite), note)
  assert.ok(pose.fov > 20 && pose.fov < 120 && pose.near > 0, note)
}

test('every camera follows a lap smoothly and stays above the road', () => {
  const track = TEST_TRACKS.ridge()
  const path = createPath(track)
  for (const mode of [...CAMERA_MODES, 'rear']) {
    const rig = createCameraRig({ shake: 0, cinematicStart: false })
    let last = null
    for (let i = 0; i < 1200; i++) {
      const p = path.at((i * 0.75) % path.length, {})
      const car = carEntry('player', 'apex-01', p, p.yaw, { pitch: Math.atan(p.slope), speed: 45 })
      const pose = rig.update(freeze(frame(track, null, { time: i / 60, cars: [car] })), i ? 1 / 60 : 0, { mode, aspect: 1.6 })
      solid(pose, `${mode} ${i}`)
      const { x, y, z } = pose.position
      assert.ok(y > p.y + 0.4, `${mode}: camera below the road at ${p.s}`)
      if (last && i > 30) assert.ok(Math.hypot(x - last.x, y - last.y, z - last.z) < 1.6, `${mode}: jumps at ${p.s}`)
      last = { x, y, z }
    }
  }
})

test('start shots, jump camera, garage and missing cars give usable poses', () => {
  const track = TEST_TRACKS['dunes-jump']()
  const rig = createCameraRig()
  const step = (more, i, o) => solid(rig.update(frame(track, null, { time: i / 60, ...more }), 1 / 60, { aspect: 0.5, ...o }), JSON.stringify([i, o]))
  for (let i = 0; i < 260; i++) step({ phase: i < 200 ? 'countdown' : 'racing' }, i)
  for (let i = 0; i < 200; i++) step({ cars: [carEntry('player', 'apex-22', { x: 0, y: 28 + i * 0.1 - (i / 40) ** 2, z: -500 - i }, 0, { airborne: true, speed: 60, pitch: 0.2 })] }, i)
  step({ cars: [] }, 0)
  for (const focus of ['front', 'rear', 'wheel', 'side', 'interior']) step({ phase: 'menu' }, 1, { mode: 'garage', focus })
})

test('themes of the game courses', () => {
  const theme = (id, more = {}) => resolveThemeId({ phase: 'racing', mode: 'circuit', track: { id }, ...more })
  assert.deepEqual(['ridge', 'forest', 'metro', 'dunes', 'coast', 'alpenpass', 'red-canyon', 'apex-ring'].map(id => theme(id)), ['alpine', 'forest', 'neon', 'canyon', 'coast', 'alpine', 'canyon', 'motorsport'])
  assert.equal(theme('coast', { phase: 'menu' }), 'studio')
  assert.equal(theme('dunes', { mode: 'jump' }), 'skylaunch')
  assert.equal(theme('forest', { mode: 'drag' }), 'motorsport')
  assert.equal(theme('anything'), 'motorsport')
})
