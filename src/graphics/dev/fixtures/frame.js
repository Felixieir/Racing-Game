// One frame of the contract with every required field, for tests and tools.
export const carEntry = (id, vehicleId, p, yaw = 0, more = {}) => ({
  id, vehicleId, position: { x: p.x, y: p.y, z: p.z }, yaw, pitch: 0, roll: 0, speed: 0, steer: 0, rpm: 900, gear: 1, brake: 0, drift: 0, damage: 0, nitro: 1,
  boosting: false, airborne: false, color: '#e52535', rims: 0, spoiler: 0, ...more
})

export function frame(track, camera, more = {}) {
  const p = track.points[0]
  return {
    phase: 'racing', time: 0, mode: track.ramps.length ? 'jump' : track.closed ? 'circuit' : 'sprint', playerId: 'player', camera,
    weather: { preset: 'clear', rain: 0, fog: 0.2 }, track, cars: [carEntry('player', 'apex-01', p, p.yaw)], collisions: [], ...more
  }
}

/** Everything but the camera becomes read only, so any write throws in module code. */
export function freeze(o, skip) {
  if (o === skip || typeof o !== 'object' || o === null || Object.isFrozen(o)) return o
  Object.freeze(o)
  for (const k in o) freeze(o[k], skip)
  return o
}
