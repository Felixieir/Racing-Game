// Scene construction cost without a GPU: node src/graphics/dev/tools/bench.mjs [--track=ridge] [--weather=clear] [--profile]
import * as THREE from 'three'
import { createView } from '../../core/view.js'
import { TEST_TRACKS } from '../fixtures/tracks.js'
import { opt } from './args.mjs'

const tracks = opt.track ? opt.track.split(',') : ['ridge']
for (const id of tracks) {
  for (let pass = 0; pass < +(opt.passes || 2); pass++) {
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(60, 1.5, 0.1, 1800)
    const track = TEST_TRACKS[id]()
    const p = track.points[0]
    const state = {
      phase: opt.phase || 'racing', time: 0, mode: 'circuit', playerId: 'player', camera, weather: { preset: opt.weather || 'clear', rain: 0, fog: 0.2 }, track, collisions: [],
      cars: [{ id: 'player', vehicleId: 'apex-01', position: { x: p.x, y: p.y, z: p.z }, yaw: p.yaw, pitch: 0, roll: 0, speed: 0, steer: 0, rpm: 900, gear: 1, brake: 0, drift: 0, damage: 0, nitro: 1, boosting: false, airborne: false, color: '#e52535', rims: 0, spoiler: 0 }]
    }
    const view = createView(THREE, scene, { quality: opt.quality || 'high', theme: opt.theme })
    const t0 = performance.now()
    view.update(state, 0)
    const t1 = performance.now()
    view.finish()
    const t2 = performance.now()
    let meshes = 0
    let triangles = 0
    let bytes = 0
    const seen = new Set()
    scene.traverse(o => {
      if (!o.isMesh || seen.has(o.geometry)) return
      seen.add(o.geometry)
      meshes++
      const n = o.isInstancedMesh ? o.count : (o.geometry.instanceCount ?? Infinity) < 1e9 ? o.geometry.instanceCount : 1
      triangles += ((o.geometry.index?.count ?? o.geometry.attributes.position?.count ?? 0) / 3) * n
      for (const a of Object.values(o.geometry.attributes)) bytes += (a.array ?? a.data?.array)?.byteLength ?? 0
      bytes += o.geometry.index?.array.byteLength ?? 0
    })
    console.log(id, 'pass', pass, `first ${(t1 - t0).toFixed(0)} ms, all ${(t2 - t0).toFixed(0)} ms, ${meshes} meshes, ${Math.round(triangles / 1000)}k triangles, ${(bytes / 1e6).toFixed(1)} MB geometry`)
    if (view.live.world.timing) console.log('  ', view.live.world.timing)
    view.dispose()
  }
}
