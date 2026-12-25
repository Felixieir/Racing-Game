import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import * as api from '../../index.js'
import { carEntry, frame, freeze } from '../fixtures/frame.js'
import { TEST_TRACKS } from '../fixtures/tracks.js'

api.setGraphicsQuality('low')
const snapshot = c => JSON.stringify([c.position, c.quaternion.toArray(), c.up, c.fov, c.near, c.far, c.aspect, c.layers.mask, c.zoom, c.view, c.projectionMatrix.elements])

/** Runs frames through one session with a frozen state and checks that nothing is left behind. */
function play(track, frames, first = {}) {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(60, 1.5, 0.12, 1800)
  const p = track.points[0]
  camera.position.set(p.x, p.y + 3, p.z + 7)
  camera.updateMatrixWorld()
  const before = snapshot(camera)
  const graphics = api.createGraphics(THREE, scene)
  assert.deepEqual(Object.keys(graphics).sort(), ['dispose', 'update'])
  frames.forEach((more, i) => graphics.update(freeze(frame(track, camera, { time: i / 60, ...first, ...more }), camera), i ? 1 / 60 : 0))
  assert.ok(scene.children.length > 0)
  assert.equal(snapshot(camera), before, 'the camera belongs to the game')
  graphics.dispose()
  assert.equal(scene.children.length, 0)
  assert.equal(scene.background, null)
  assert.equal(scene.environment, null)
  assert.equal(scene.fog, null)
  return scene
}

test('a race follows the contract: read only state, untouched camera, empty scene afterwards', () => {
  const track = TEST_TRACKS.forest()
  const p = track.points[0]
  const me = carEntry('player', 'apex-01', p, p.yaw, { speed: 40, drift: 0.8, brake: 1, boosting: true, damage: 0.6 })
  const rival = carEntry('ai1', 'apex-17', { x: p.x + 3, y: p.y, z: p.z - 8 }, p.yaw, { color: '#ffffff', rims: 2, spoiler: 2 })
  play(track, [
    { phase: 'countdown', cars: [me, rival] },
    { cars: [me, rival], collisions: [{ id: 'player', other: 'ai1', position: { x: p.x, y: p.y + 0.5, z: p.z }, intensity: 0.8 }, { id: 'gone', other: 'wall', position: { x: 0, y: 0, z: 0 }, intensity: 1 }] },
    { cars: [me] }, // eliminated cars disappear
    { cars: [me], phase: 'paused' },
    { cars: [], phase: 'results' }
  ])
})

test('menu, jump, drag and unknown data', () => {
  const small = {
    id: 'somewhere-new', closed: true, length: 2 * Math.PI * 120, width: 12, ramps: [], obstacles: [{ x: 126, y: 0, z: 0, radius: 1 }],
    points: Array.from({ length: 96 }, (_, i) => {
      const a = (i / 96) * 2 * Math.PI
      return { x: Math.cos(a) * 120, y: Math.sin(a * 2) * 2, z: -Math.sin(a) * 120, s: a * 120, yaw: a }
    })
  }
  play(small, [{}, { cars: [carEntry('player', 'something-else', small.points[0], 0, { color: 'nonsense', rims: 9, spoiler: -1 })] }], { weather: { preset: 'hail', rain: 0.4, fog: 1 } })
  play(TEST_TRACKS['dunes-jump'](), [{}, { cars: [carEntry('player', 'apex-22', { x: 0, y: 14, z: -500 }, 0, { airborne: true, speed: 70 })] }])
  play(TEST_TRACKS['coast-drag'](), [{ phase: 'countdown' }, {}], { mode: 'drag' })
  // the garage shows every change of car and paint at once
  const track = TEST_TRACKS.coast()
  play(track, ['apex-04', 'apex-15', 'apex-25'].map((id, i) => ({ cars: [carEntry('player', id, track.points[0], 0, { color: ['#112233', '#ffffff', '#00ff88'][i] })] })), { phase: 'menu' })
})

test('restarts in any order reuse finished worlds without touching the running session', () => {
  const [a, b] = [TEST_TRACKS.forest(), TEST_TRACKS['coast-drag']()]
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera()
  const first = api.createGraphics(THREE, scene)
  first.update(frame(a, camera), 0)
  // the game may create the next session before the old one is gone
  const second = api.createGraphics(THREE, scene)
  const n = scene.children.length
  second.update(frame(b, camera, { mode: 'drag' }), 0)
  first.dispose()
  assert.ok(scene.children.length > 0 && scene.children.length <= n + 2)
  second.update(frame(b, camera, { mode: 'drag', time: 0.1 }), 0.1)
  second.dispose()
  assert.equal(scene.children.length, 0)
  const t = performance.now()
  const again = api.createGraphics(THREE, scene)
  again.update(frame(b, camera, { mode: 'drag' }), 0)
  assert.ok(performance.now() - t < 400, 'a parked world starts at once')
  again.dispose()
})

test('quality setting survives nonsense', () => {
  api.setGraphicsQuality('ultra-mega')
  assert.ok(['auto', 'low', 'medium', 'high', 'ultra'].includes(api.getGraphicsQuality()))
  api.setGraphicsQuality('low')
  assert.equal(api.getGraphicsQuality(), 'low')
})
