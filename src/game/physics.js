import { angle, clamp, sample } from './tracks.js'

const g = 9.81
const smooth = (from, to, rate, dt) => from + (to - from) * (1 - Math.exp(-rate * dt))

export function vehicle(track, spec, id, distance, offset) {
  const { yaw, y } = sample(track, distance)
  const car = {
    id,
    spec,
    vehicleId: spec.id,
    color: spec.color,
    rims: spec.rims || 0,
    spoiler: spec.spoiler || 0,
    position: { x: 0, y, z: 0 },
    distance,
    offset,
    roadYaw: yaw,
    ground: y,
    yaw,
    pitch: 0,
    roll: 0,
    speed: 0,
    steer: 0,
    rpm: 900,
    gear: 1,
    brake: 0,
    drift: 0,
    damage: 0,
    nitro: 1,
    boosting: false,
    airborne: false,
    motionYaw: yaw,
    yawRate: 0,
    load: 0,
    shift: 0,
    suspension: 0,
    bounce: 0,
    vy: 0,
    slide: 0,
    reverse: 0,
    impact: 0,
  }
  place(car, track)
  return car
}

export function place(car, track) {
  const p = sample(track, car.distance)
  car.roadYaw += angle(p.yaw - car.roadYaw)
  car.position.x = p.x + Math.cos(p.yaw) * car.offset
  car.position.z = p.z - Math.sin(p.yaw) * car.offset
  car.ground = p.y
  if (!car.airborne) car.position.y = car.ground + car.suspension
}

function hit(state, car, other, severity) {
  const intensity = clamp(severity / 23, 0, 1)
  if (intensity < 0.045 || car.impact > 0) return
  car.impact = 0.22
  car.damage = Math.min(1, car.damage + 0.09 * intensity)
  car.bounce = 0.36 * intensity
  state.collisions.push({ id: car.id, other, intensity, position: { ...car.position } })
}

function gearbox(car, dt) {
  const v = Math.abs(car.speed)
  const top = car.spec.topSpeed
  const ratio = (gear) => (1 + (6 - gear) * 0.13) * 1.23 ** (6 - gear)
  car.shift = Math.max(0, car.shift - dt)
  const last = car.gear
  let gear = Math.max(1, last)
  if (!car.shift) {
    if (v * ratio(gear) > top && gear < 6) gear++
    else if (gear > 1 && v * ratio(gear - 1) < top * 0.88) gear--
  }
  car.gear = car.speed < -0.1 ? -1 : gear
  if (car.gear !== last) car.shift = 0.16 / car.spec.gearing
  car.rpm = clamp(900 + (v / top) * ratio(gear) * 6600, 900, 8100)
}

// Arcade tyre model. Steering curves the velocity vector subject to the tyre
// force budget. Body slip follows weight transfer, drive bias and handbrake.
export function drive(state, car, input, dt) {
  const { track, weather } = state
  if (car.airborne) return fly(state, car, input, dt)
  const before = car.distance
  const p = sample(track, car.distance)
  const { spec } = car
  const v = Math.abs(car.speed)
  const grip = spec.grip * g * (1 - weather.rain * 0.19) * (1 - car.damage * 0.08)
  const { gas = 0, brake = 0, steer = 0, handbrake = 0, nitro = 0 } = input
  car.impact = Math.max(0, car.impact - dt)
  // Sensitivity above 100% shortens the response to a digital tap as well.
  car.steer = smooth(car.steer, steer, 10 * (input.response || 1), dt)
  car.brake = Math.max(brake, handbrake)
  car.reverse = brake && car.speed < 0.5 && !gas ? car.reverse + dt : 0
  gearbox(car, dt)
  car.boosting = nitro > 0 && car.nitro > (car.boosting ? 0 : 0.08) && gas > 0 && car.speed > 3
  car.nitro = clamp(car.nitro + dt * (car.boosting ? -0.32 : 0.018 + 0.12 * car.drift), 0, 1)
  const load = spec.drive === 'AWD' ? 1 : spec.drive === 'RWD' ? 0.59 + car.load : 0.6 - car.load
  const power = (spec.power * 880) / spec.mass
  const pull = (power / Math.max(14, v)) * (1 - 0.18 * car.damage) * (car.shift ? 0.22 : 1)
  const thrust = Math.min(grip * load, pull) * gas + (car.boosting ? 6.2 : 0)
  const resistance = 0.18 + (power / spec.topSpeed - 0.18) * (v / spec.topSpeed) ** 2
  const braking = brake * Math.min(grip * 1.12, spec.braking * g) + handbrake * 2.7
  let accel = thrust - resistance - braking - p.slope * g
  if (car.speed < 0 || car.reverse > 0.35) {
    accel = 5 * gas - 3.5 * brake + v * 0.32 + (brake ? 0 : 0.62)
  }
  car.speed = clamp(
    car.speed + accel * dt,
    car.reverse > 0.35 || car.speed < 0 ? -10 : 0,
    spec.topSpeed * 1.2,
  )
  car.load = smooth(car.load, clamp(accel * 0.017, -0.16, 0.15), 6, dt)

  const lateral = grip * (1 - car.drift * 0.16) * Math.sqrt(1 - 0.6 * clamp(accel / grip, -1, 1) ** 2)
  const direction = car.speed < 0 ? -1 : 1
  const maxTurn = Math.min(v * 0.17, 1.3, lateral / Math.max(1, v))
  const error = angle(p.yaw - car.motionYaw)
  const bias = (p.curvature * car.speed) / (1 - car.offset * p.curvature)
  const assist = car.id === state.playerId ? state.steeringAssist : 1
  const guide = (0.68 * bias + 2.4 * error) * (assist ?? 1)
  const target = guide - car.steer * maxTurn * 1.38 * direction + car.slide * 0.28
  car.yawRate = smooth(car.yawRate, clamp(target, -maxTurn, maxTurn), 12, dt)
  car.motionYaw += car.yawRate * dt
  const oversteer = spec.drive === 'RWD' ? 1 : spec.drive === 'AWD' ? 0.85 : 0.73
  const slip = -car.steer * clamp((v - 4) / 13, 0, 1) * (0.06 + handbrake * 0.69) * oversteer
  car.slide = smooth(car.slide, slip, handbrake ? 5 : 2.9, dt)
  car.drift = clamp((Math.abs(car.slide) - 0.07) * 1.7, 0, 1)
  car.yaw = car.motionYaw + car.slide
  car.roll = smooth(car.roll, clamp(-car.yawRate * car.speed * 0.008, -0.14, 0.14), 7, dt)
  car.pitch = smooth(car.pitch, Math.atan(p.slope) + car.load * 0.28, 7, dt)
  car.bounce += (-car.suspension * 155 - 14 * car.bounce) * dt
  car.suspension += car.bounce * dt

  // Road-frame integration in metres. The inside of a bend has a smaller radius.
  const heading = angle(car.motionYaw - p.yaw)
  car.distance += (Math.cos(heading) * car.speed * dt) / (1 - car.offset * p.curvature)
  car.offset -= Math.sin(heading) * car.speed * dt
  if (!track.closed && car.distance < 2) {
    car.distance = 2
    car.speed = Math.max(0, car.speed)
  }
  wall(state, car)
  const ramp = track.ramps[0]
  if (ramp && before < ramp.end && car.distance >= ramp.end) {
    const slope = ramp.height / (ramp.end - ramp.start)
    car.speed /= Math.sqrt(1 + slope * slope)
    car.vy = car.speed * slope
    car.position.y = ramp.height
    car.airborne = true
  }
  place(car, track)
}

function wall(state, car) {
  const edge = state.track.width / 2 - 1.05
  if (Math.abs(car.offset) <= edge) return
  const side = Math.sign(car.offset)
  car.offset = side * (edge - 0.12)
  const lateral = Math.abs(Math.sin(car.motionYaw - car.roadYaw) * car.speed)
  hit(state, car, 'wall', lateral + Math.abs(car.speed) * 0.08)
  car.motionYaw = car.roadYaw + side * 0.13 * Math.sign(car.speed)
  car.yawRate = 0
  car.speed *= clamp(0.77 - lateral * 0.012, 0.42, 0.76)
}

export function contacts(state) {
  const { cars, track } = state
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i],
        b = cars[j]
      if (a.finished || b.finished) continue
      let ds = a.distance - b.distance
      if (track.closed) ds -= Math.round(ds / track.length) * track.length
      const dx = a.offset - b.offset
      const xOverlap = 1.94 - Math.abs(dx),
        zOverlap = 4.42 - Math.abs(ds)
      if (xOverlap <= 0 || zOverlap <= 0 || Math.abs(a.position.y - b.position.y) > 1.45) continue
      const side = Math.sign(dx) || 1
      let severity
      if (xOverlap < zOverlap) {
        a.offset += side * (xOverlap / 2 + 0.03)
        b.offset -= side * (xOverlap / 2 + 0.03)
        severity = Math.abs(
          a.speed * Math.sin(a.motionYaw - a.roadYaw) - b.speed * Math.sin(b.motionYaw - b.roadYaw),
        )
        a.motionYaw -= side * 0.045
        b.motionYaw += side * 0.045
      } else {
        const sign = Math.sign(ds) || 1
        a.distance += sign * (zOverlap / 2 + 0.01)
        b.distance -= sign * (zOverlap / 2 + 0.01)
        severity = Math.max(0, (b.speed - a.speed) * sign)
        const impulse = (severity * 1.23) / (a.spec.mass + b.spec.mass)
        a.speed += sign * impulse * b.spec.mass
        b.speed -= sign * impulse * a.spec.mass
      }
      hit(state, a, b.id, severity)
      hit(state, b, a.id, severity)
      wall(state, a)
      wall(state, b)
      place(a, track)
      place(b, track)
    }
  }
}

// Flight is ballistic. Pitch and roll alter cross-section and touchdown load.
function fly(state, car, input, dt) {
  const { track } = state
  const factor = Math.abs(car.pitch) + Math.abs(car.roll)
  car.boosting = false
  car.vy -= g * dt
  car.speed *= 1 - dt * (0.012 + 0.07 * factor)
  car.pitch = clamp(car.pitch + ((input.air || 0) * 0.82 - 0.09) * dt, -0.85, 0.85)
  car.roll = smooth(car.roll, -0.59 * (input.steer || 0), 3, dt)
  car.yaw = car.motionYaw
  car.position.y += dt * car.vy
  car.distance += dt * car.speed
  car.offset = clamp(car.offset - dt * car.roll * 2.7, -track.width / 2 + 1.1, track.width / 2 - 1.1)
  place(car, track)
  if (car.position.y <= car.ground) {
    car.airborne = false
    car.position.y = car.ground
    car.suspension = 0
    hit(state, car, 'ground', -car.vy * (0.28 + factor))
    car.bounce = -1.7
    car.vy = 0
  }
}
