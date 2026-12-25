import test from 'node:test'
import assert from 'node:assert/strict'
import { cars, tracks, quickEvent } from '../src/game/catalog.js'
import { createRace } from '../src/game/sim.js'
import { CAMERA_MODES, createCameraRig } from '../src/graphics/index.js'
import { DESIGNS, resolveDesign } from '../src/graphics/vehicles/designs.js'
import { resolveTheme } from '../src/graphics/worlds/registry.js'

const modes = ['circuit', 'sprint', 'time', 'drift', 'drag', 'free', 'elimination', 'jump']
const skies = ['clear', 'rain', 'sunset', 'night']
const dt = 1 / 120

test('release grid launches all 25 vehicles on every track in every mode', (t) => {
  const ids = Array.from({ length: 25 }, (_, i) => 'apex-' + String(i + 1).padStart(2, '0'))
  assert.deepEqual(cars.map((c) => c.id), ids)
  assert.deepEqual(tracks.map((track) => track.id), ['coast', 'ridge', 'metro', 'dunes', 'forest'])
  const designs = new Set(Object.values(DESIGNS))
  assert.equal(designs.size, cars.length)
  const scenery = { coast: 'coast', ridge: 'alpine', metro: 'neon', dunes: 'canyon', forest: 'forest' }
  const venues = { drag: 'motorsport', jump: 'skylaunch' }
  const input = { gas: 1 }
  for (const [i, car] of cars.entries()) {
    for (const [j, track] of tracks.entries()) {
      for (const [k, mode] of modes.entries()) {
        const label = [car.id, track.id, mode].join(' / ')
        const event = quickEvent(mode, track.id, skies[(i + j + k) % skies.length])
        const { state, step } = createRace(event, car)
        const player = state.cars[0]
        const start = player.distance
        for (let frame = 0; frame < 5 * 120; frame++) step(input, dt)
        assert.equal(state.phase, 'racing', label)
        assert.equal(player.vehicleId, car.id, label)
        assert.ok(player.distance > start && player.speed > 0, label)
        assert.equal(resolveDesign(player.vehicleId).id, car.id, label)
        assert.equal(resolveTheme(state).id, venues[mode] ?? scenery[track.id], label)
      }
    }
  }
  assert.equal(resolveTheme({ phase: 'menu' }).id, 'studio')
  t.diagnostic('Registered body designs: ' + designs.size + '. Checked all race themes and studio.')
})

test('all track and mode pairs reach results or complete a free lap with valid camera poses', () => {
  for (const [j, track] of tracks.entries()) {
    for (const [k, mode] of modes.entries()) {
      const car = cars[(j * modes.length + k) % cars.length]
      const label = [car.id, track.id, mode].join(' / ')
      const event = quickEvent(mode, track.id, skies[(j + k) % skies.length])
      const { state, step } = createRace(event, car)
      const player = state.cars[0]
      const rig = createCameraRig()
      const input = { gas: 1, nitro: 1, handbrake: Number(mode === 'drift'), steer: 0 }
      let flew = false
      for (let frame = 0; frame < 150 * 120 && !state.result; frame++) {
        if (mode === 'drift') input.steer = Math.sin(state.elapsed * 5)
        step(input, dt)
        flew ||= player.airborne
        if (frame % 12 === 0) {
          const index = Math.floor(frame / 240) % CAMERA_MODES.length
          const pose = rig.update(state, 12 * dt, { mode: CAMERA_MODES[index], aspect: 16 / 9 })
          for (const p of [pose.position, pose.target, pose.up, player.position]) {
            assert.ok([p.x, p.y, p.z].every(Number.isFinite), label)
          }
          assert.ok(pose.fov > 0 && pose.fov < 180, label)
        }
        if (mode === 'free' && player.distance > state.track.length) break
      }
      if (mode === 'free') {
        assert.equal(state.phase, 'racing', label)
        assert.ok(player.distance > state.track.length, label)
      } else {
        assert.equal(state.phase, 'results', label)
        assert.ok(state.result.time > 0 && Number.isFinite(state.result.time), label)
        if (mode === 'jump') assert.ok(flew && !player.airborne, label)
        if (mode === 'drift' || mode === 'jump') assert.ok(state.result.score > 0, label)
      }
    }
  }
})
