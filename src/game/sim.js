import { cars as catalog } from './catalog.js'
import { angle, clamp, makeTrack, sample } from './tracks.js'
import { contacts, drive, vehicle } from './physics.js'

const drivers = [
  { color: '#29bcdd', pace: 1.04, apex: 1.25, nerve: 0.03, reaction: 0.21 },
  { color: '#ffb018', pace: 0.99, apex: 0.8, nerve: 0.19, reaction: 0.13 },
  { color: '#f8f6f1', pace: 0.96, apex: 1, nerve: 0.07, reaction: 0.35 },
  { color: '#a862fc', pace: 0.93, apex: 0.5, nerve: 0.12, reaction: 0.25 },
]

function pilot(state, car, level, dt) {
  const { track, mode } = state
  const p = sample(track, car.distance)
  const v = Math.max(0, car.speed)
  const { pace, apex, nerve, reaction } = car.driver
  if (state.elapsed < reaction) return {}
  car.think -= dt
  if (car.think <= 0) {
    car.think = 0.12
    let speed = car.spec.topSpeed
    const grip = car.spec.grip * 9.81 * (1 - 0.19 * state.weather.rain)
    // Brake for the tightest reachable bend. Later apex for careful drivers.
    for (let d = 0; d < 240; d += 16) {
      const here = sample(track, car.distance + d)
      const ahead = sample(track, car.distance + d + 40)
      const curve = Math.abs(angle(ahead.yaw - here.yaw)) / 40
      speed = Math.min(speed, Math.sqrt(grip / Math.max(0.0001, curve) + d * 16))
    }
    const earlyLift = Math.max(0, Math.sin(state.elapsed * 0.49 + reaction * 29) - 0.93) * 14
    const risk = mode === 'drag' ? 1 : 1 + Math.max(0, level - 0.8) * 0.82
    car.target = speed * level * pace * risk * (1 - nerve * earlyLift)
    car.lane =
      mode === 'drag' ? -2 : clamp(200 * sample(track, car.distance + v * 0.9).curvature * apex, -2.8, 2.8)
    for (const other of state.cars) {
      if (other === car || other.finished) continue
      let gap = other.distance - car.distance
      if (track.closed) gap -= Math.round(gap / track.length) * track.length
      if (gap < -4 || gap > 22 + nerve * 50) continue
      if (Math.abs(other.offset - car.lane) < 2.6) {
        car.lane = other.offset + (other.offset > 0 ? -3.4 : 3.4)
      }
    }
  }
  const error = angle(p.yaw - car.motionYaw)
  const turn = 3.4 * error + ((car.offset - car.lane) * 4.8) / Math.max(12, v) + p.curvature * v * 0.35
  const delta = car.target - v
  const launch = mode === 'drag' ? 10 : 26
  return {
    steer: clamp((-turn * Math.max(10, v)) / 14, -1, 1),
    gas: car.impact > 0 ? 0.2 : clamp(0.5 + delta / 4, 0, Math.min(1, level + 0.07)),
    brake: clamp(-delta / 6, 0, 1),
    nitro: level > 0.85 && v > launch && delta > 12 && Math.abs(p.curvature) < 0.004 ? 1 : 0,
  }
}

function grid(event, spec, track) {
  const { mode, boss } = event
  const racing = ['circuit', 'elimination', 'sprint', 'drag'].includes(mode)
  const total = !racing ? 1 : boss || mode === 'drag' ? 2 : 5
  const line = mode === 'free' ? 0 : track.closed ? -5 : mode === 'sprint' ? 24 : 3
  const cars = [vehicle(track, spec, 'player', total > 2 ? line - 7 : line, total > 1 ? 2 : 0)]
  // Drag is a mirror match. Other opponents bring stock vehicles. Tuning
  // therefore improves the player's chances without powering up the AI.
  const rivals = catalog.filter((c) => c.class === (event.rivalClass || spec.class) && c.id !== spec.id)
  for (let i = 1; i < total; i++) {
    const driver = drivers[i - 1]
    const rival = mode === 'drag' ? spec : rivals[boss ? rivals.length - 1 : i - 1] || spec
    const opponent = { ...rival, color: driver.color }
    const row = i === 2 ? 0 : Math.floor(i / 2)
    const car = vehicle(track, opponent, 'ai' + i, line - row * 7, i % 2 ? -2 : 2)
    cars.push(Object.assign(car, { driver, think: 0 }))
  }
  return cars
}

export function createRace(event, spec, settings = {}) {
  const { mode, trackId, weather = 'sunset', target = 0 } = event
  const track = makeTrack(trackId, mode)
  const normal = trackId === 'coast' && mode !== 'drag' ? 0.86 : 0.88
  const level = ({ easy: 0.69, normal, hard: 0.97 }[settings.difficulty] || normal) + (event.boss ? 0.04 : 0)
  const cars = grid(event, spec, track)
  const player = cars[0]
  const start = Math.max(0, player.distance)
  const laps = track.closed && mode !== 'free' ? event.laps || 1 : 1
  const finish = track.length * laps
  const interval = Math.max(8, Math.min(24, finish / 155))
  const state = {
    steeringAssist: settings.assist === 'sport' ? 0.35 : 1,
    phase: 'countdown',
    time: 0,
    mode,
    playerId: 'player',
    track,
    cars,
    collisions: [],
    weather: { preset: weather, rain: weather === 'rain' ? 1 : 0, fog: weather === 'rain' ? 0.55 : 0.2 },
    rank: cars.length > 2 ? 3 : 1,
    total: cars.length,
    lap: 1,
    elapsed: 0,
    countdown: 3,
    score: 0,
    progress: 0,
    result: null,
    nextCut: mode === 'elimination' && cars.length > 2 ? interval : 0,
  }
  function resetCar() {
    if (state.phase !== 'racing' || player.airborne) return
    const lane = [0, -2.2, 2.2, -4.4, 4.4, -6.6, 6.6].find(
      (offset) =>
        Math.abs(offset) < track.width / 2 - 1.05 &&
        cars.every((c) => {
          if (c === player || c.finished || Math.abs(c.offset - offset) >= 2) return true
          const gap = c.distance - player.distance
          return Math.abs(track.closed ? gap - Math.round(gap / track.length) * track.length : gap) > 5
        }),
    )
    if (lane === undefined) return
    const fresh = vehicle(track, spec, 'player', player.distance, lane)
    Object.assign(player, fresh, { damage: player.damage, nitro: player.nitro })
  }
  function complete(won) {
    state.phase = 'results'
    state.result = { won, rank: state.rank, time: state.elapsed, score: state.score }
  }
  let furthest = player.distance
  function step(input, dt) {
    if (state.phase !== 'racing' && state.phase !== 'countdown') return
    state.time += dt
    state.collisions.length = 0
    if (state.phase === 'countdown') {
      state.countdown -= dt
      if (state.countdown < 1e-8) {
        state.countdown = 0
        state.phase = 'racing'
      }
      return
    }
    state.elapsed += dt
    const flying = player.airborne
    for (const car of cars) car.previous = car.distance
    drive(state, player, input, dt)
    for (let i = 1; i < cars.length; i++) {
      const ai = cars[i]
      if (!ai.finished) drive(state, ai, pilot(state, ai, level, dt), dt)
      else if (track.closed && ai.speed > 0) {
        // Allow a non-colliding cooldown run past the chequered line.
        drive(state, ai, { brake: 0.75 }, dt)
      }
    }
    contacts(state)
    // If two cars cross during one step, compare their fractional finish
    // times instead of assigning the place by iteration order or overshoot.
    for (const car of cars) {
      if (car.distance >= finish && car.finishedAt === undefined && mode !== 'free') {
        const fraction = (finish - car.previous) / (car.distance - car.previous)
        car.finishedAt = state.elapsed - (1 - fraction) * dt
        car.finished = true
      }
    }
    state.rank =
      1 +
      cars.filter((c) =>
        player.finished ? c.finishedAt < player.finishedAt : c.finished || c.distance > player.distance,
      ).length
    state.lap = clamp(Math.floor(player.distance / track.length) + 1, 1, laps)
    state.progress = clamp((player.distance - start) / (finish - start), 0, 1)

    if (mode === 'free') return
    if (mode === 'jump') {
      const { end } = track.ramps[0]
      state.score = Math.max(0, player.distance - end)
      state.progress = clamp(player.distance / (end + target), 0, 1)
      if (flying && !player.airborne) complete(state.score >= target)
      return
    }
    if (mode === 'drift') {
      // Only new ground counts. Reversing over the same corner gives no points.
      const metres = Math.max(0, player.distance - furthest)
      if (player.impact <= 0) state.score += 6 * metres * player.drift
      furthest = Math.max(furthest, player.distance)
    }
    if (mode === 'elimination' && cars.length > 2) {
      state.nextCut -= dt
      if (state.nextCut <= 0) {
        const last = cars.reduce((a, b) => (a.distance < b.distance ? a : b))
        if (last === player) return complete(false)
        cars.splice(cars.indexOf(last), 1)
        state.total = cars.length
        state.nextCut = cars.length > 2 ? interval : 0
      }
    }
    if (state.progress >= 1) {
      state.elapsed = player.finishedAt
      if (mode === 'time') complete(state.elapsed <= target)
      else if (mode === 'drift') complete(state.score >= target)
      else complete(state.rank === 1)
    }
  }
  return { state, step, resetCar }
}
