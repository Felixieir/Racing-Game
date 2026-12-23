// Camera poses for the owner of the camera. The contract forbids graphics to write to the
// camera, so this module only computes: feed it the frame, copy the returned pose.
//
//   const rig = createCameraRig()
//   const pose = rig.update(state, dt, { mode: 'chase', aspect: camera.aspect })
//   camera.position.copy(pose.position)
//   camera.up.copy(pose.up)
//   camera.lookAt(pose.target.x, pose.target.y, pose.target.z)
//   camera.fov = pose.fov; camera.near = pose.near; camera.updateProjectionMatrix()
//
// Plain numbers only, no THREE. Works for any track and vehicle of the contract.
import { clamp, damp, finite, lerp, sat, smooth, wrapAngle } from '../core/math.js'
import { createPath } from '../track/path.js'
import { viewpoints } from './viewpoints.js'

/** Modes a player can choose, in a sensible order for a camera button. */
export const CAMERA_MODES = ['chase', 'near', 'hood', 'cockpit']
/** Further modes: 'rear' while a look back button is held, 'garage' for menus, 'results'. */
export const CAMERA_SHOTS = ['rear', 'start', 'jump', 'garage', 'results']

const CHASE = {
  chase: { back: 6.3, up: 2.35, ahead: 7.5, look: 0.98, fov: 57 },
  near: { back: 4.75, up: 1.72, ahead: 8.5, look: 0.95, fov: 60 }
}

export function createCameraRig({ shake = 1, cinematicStart = true, cinematicJumps = true, seed = 3 } = {}) {
  const pose = { position: { x: 0, y: 3, z: 8 }, target: { x: 0, y: 1, z: 0 }, up: { x: 0, y: 1, z: 0 }, fov: 57, near: 0.12, mode: 'chase', cut: true }
  const from = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, fov: 57, roll: 0 }
  const want = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, fov: 57, roll: 0 }
  const now = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, fov: 57, roll: 0 }
  const p = { x: 0, y: 0, z: 0 }
  const m = { known: false, id: null, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, heading: 0, bend: 0, tilt: 0, y0: 0, reach: 0, boost: 0, lat: 0, air: 0, side: 1, kick: 0, drop: 0, grit: 0, speed: 0 }
  const at = {}
  const rel = {}
  let path = null
  let track = null
  let shot = ''
  let clock = 0
  let since = 0
  let phase = ''
  let phaseTime = 0
  let mix = 1
  let mixTime = 0.5

  /** World position of a point given in vehicle coordinates. */
  const local = (car, x, y, z, out) => {
    const cr = Math.cos(finite(car.roll))
    const sr = Math.sin(finite(car.roll))
    const cp = Math.cos(finite(car.pitch))
    const sp = Math.sin(finite(car.pitch))
    const cy = Math.cos(finite(car.yaw))
    const sy = Math.sin(finite(car.yaw))
    const x1 = x * cr - y * sr
    const y1 = x * sr + y * cr
    const y2 = y1 * cp - z * sp
    const z2 = y1 * sp + z * cp
    out.x = finite(car.position?.x) + x1 * cy + z2 * sy
    out.y = finite(car.position?.y) + y2
    out.z = finite(car.position?.z) - x1 * sy + z2 * cy
    return out
  }
  /** Sum of sines without common period, about -1..1. */
  const wobble = (f, k) => Math.sin(clock * f + k * 1.7 + seed) * 0.6 + Math.sin(clock * f * 1.618 + k * 4.1) * 0.4

  function follow(car, dt) {
    const x = finite(car.position?.x)
    const y = finite(car.position?.y)
    const z = finite(car.position?.z)
    const yaw = finite(car.yaw)
    if (!m.known || m.id !== car.id || Math.hypot(x - m.x, z - m.z) > 25) {
      Object.assign(m, { known: true, id: car.id, x, y, z, vx: 0, vy: 0, vz: 0, yaw, heading: yaw, y0: y, tilt: finite(car.pitch), air: 0, kick: 0, drop: 0, lat: 0, reach: 0, bend: 0 })
      return true
    }
    if (dt > 0) {
      const k = 1 / dt
      m.vx = damp(m.vx, (x - m.x) * k, 18, dt)
      m.vy = damp(m.vy, (y - m.y) * k, 18, dt)
      m.vz = damp(m.vz, (z - m.z) * k, 18, dt)
      const speed = finite(car.speed)
      m.speed = damp(m.speed, speed, 8, dt)
      // direction of travel differs from the nose while the car slides
      const v = Math.hypot(m.vx, m.vz)
      const travel = v > 4 && speed > 0 ? wrapAngle(Math.atan2(-m.vx, -m.vz) - yaw) : 0
      const goal = yaw + clamp(travel, -0.7, 0.7) * 0.6
      m.heading += wrapAngle(goal - m.heading) * (1 - Math.exp(-dt * (5.5 + v * 0.05)))
      m.lat = damp(m.lat, clamp((wrapAngle(yaw - m.yaw) / dt) * speed, -20, 20), 5, dt)
      m.boost = damp(m.boost, car.boosting ? 1 : 0, car.boosting ? 7 : 3, dt)
      const landed = m.air > 0.25 && !car.airborne
      if (landed) m.drop = Math.min(1, m.drop + clamp(-m.vy / 14, 0, 1))
      m.air = car.airborne ? m.air + dt : 0
      m.drop *= Math.exp(-dt * 5)
      m.kick *= Math.exp(-dt * 6)
      m.reach = damp(m.reach, clamp((speed - m.speed) * 0.05, -0.5, 0.6), 4, dt)
      // the road ahead: bends turn the view early, crests lift it
      path.project(x, z, rel)
      m.bend = damp(m.bend, clamp(path.bend(rel.s + 14 + v * 0.45, 30) * 8, -0.17, 0.17) * smooth(4, 16, v), 3, dt)
      path.at(rel.s + 4 + v * 0.18, at)
      const slope = car.airborne ? clamp(m.vy / Math.max(v, 12), -0.4, 0.5) * 0.5 : clamp(at.slope, -0.3, 0.3)
      m.tilt = damp(m.tilt, slope, car.airborne ? 3 : 5, dt)
      // vertical motion is filtered so that bumps move the car and not the picture
      m.y0 = damp(m.y0, y, 13 + Math.abs(m.vy) * 1.2, dt)
    }
    m.x = x
    m.y = y
    m.z = z
    m.yaw = yaw
    return false
  }

  function chase(o, car, view) {
    const fast = smooth(8, 85, Math.abs(m.speed))
    const long = Math.max(0, view.length - 4.4) * 0.5
    const back = o.back + long + fast * 0.75 + m.boost * 0.65 + m.reach
    const h = m.heading
    const sx = Math.sin(h)
    const sz = Math.cos(h)
    const tilt = Math.atan(m.tilt)
    want.x = m.x + sx * back
    want.z = m.z + sz * back
    want.y = m.y0 + o.up + Math.max(0, view.height - 1.3) * 0.8 - fast * 0.25 - Math.sin(tilt) * back
    const look = h + m.bend
    want.tx = m.x - Math.sin(look) * o.ahead
    want.tz = m.z - Math.cos(look) * o.ahead
    want.ty = m.y0 + o.look + Math.sin(tilt) * o.ahead
    want.fov = o.fov + fast * 13 + m.boost * 7
    want.roll = clamp(m.lat * 0.0011, -0.022, 0.022)
    const floor = path.surface(want.x, want.z)
    if (floor !== null) want.y = Math.max(want.y, floor + 0.75)
  }

  function fixed(car, view, mode) {
    const fast = smooth(8, 85, Math.abs(m.speed))
    const steer = finite(car.steer)
    if (mode === 'hood') {
      local(car, view.hood[0], view.hood[1], view.hood[2], p)
      Object.assign(want, { x: p.x, y: p.y, z: p.z, fov: 64 + fast * 13 + m.boost * 6, roll: 0 })
      local(car, -m.bend * 6, view.hood[1] - 0.6, view.hood[2] - 12, p)
    } else if (mode === 'cockpit') {
      const [x, y, z] = view.eye
      // the head leans into the bend and moves against acceleration
      local(car, x + clamp(m.lat * 0.0016, -0.03, 0.03), y, z + clamp(m.reach * 0.05, -0.02, 0.03), p)
      Object.assign(want, { x: p.x, y: p.y, z: p.z, fov: 66 + fast * 9 + m.boost * 5, roll: 0 })
      local(car, x * 0.55 + steer * 1.3 - m.bend * 9, y - 0.95, z - 12, p)
    } else {
      // looking back over the tail
      local(car, 0, view.height + 0.55, view.length * 0.1, p)
      Object.assign(want, { x: p.x, y: p.y, z: p.z, fov: 62, roll: 0 })
      local(car, 0, view.height - 0.75, 12, p)
    }
    want.tx = p.x
    want.ty = p.y
    want.tz = p.z
    // the horizon follows the car body
    want.roll = finite(car.roll)
  }

  /** Three short shots before the lights change, the last one lands in the chase view. */
  function start(car, view, options) {
    const t = phaseTime
    const L = view.length / 2
    if (t < 1.15) {
      const k = t / 1.15
      local(car, -1.5 - k * 0.7, 0.42 + k * 0.12, -L - 2.1 + k * 0.7, p)
      Object.assign(want, { x: p.x, y: p.y, z: p.z, fov: 40, roll: 0.02 })
      local(car, 0.35, 0.56, -L + 0.9, p)
    } else if (t < 2.2) {
      const k = (t - 1.15) / 1.05
      local(car, 2.35 + k * 0.35, 0.5 + k * 0.1, L + 0.7 - k * 1.7, p)
      Object.assign(want, { x: p.x, y: p.y, z: p.z, fov: 38, roll: -0.02 })
      local(car, 0.4, 0.55, -0.2 - k * 0.9, p)
    } else {
      const k = smooth(2.2, 3.1, t)
      chase(CHASE[options.mode] || CHASE.chase, car, view)
      const e = 1 - k
      // rises from behind the tail lights
      want.x -= Math.sin(m.heading) * 2.2 * e
      want.z -= Math.cos(m.heading) * 2.2 * e
      want.y -= 1.55 * e
      want.fov -= 9 * e
      return
    }
    want.tx = p.x
    want.ty = p.y
    want.tz = p.z
  }

  /** Beside and below the flying car, falling back while it climbs. */
  function jump(car, view) {
    const t = Math.min(m.air, 6)
    const floor = path.surface(m.x, m.z)
    const height = floor === null ? 4 : Math.max(0, m.y - floor)
    const a = m.heading + m.side * (0.42 + t * 0.13)
    const back = 7.4 + view.length * 0.3 + Math.min(height * 0.1, 3.6) + t * 0.35
    want.x = m.x + Math.sin(a) * back
    want.z = m.z + Math.cos(a) * back
    want.y = m.y + 1.0 - clamp(height * 0.055, 0, 1.5) + clamp(-m.vy * 0.07, -0.6, 2.1)
    want.tx = m.x - Math.sin(m.yaw) * 1.6 + m.vx * 0.06
    want.tz = m.z - Math.cos(m.yaw) * 1.6 + m.vz * 0.06
    want.ty = m.y + 0.6 + clamp(m.vy * 0.03, -0.9, 0.5)
    want.fov = 60 + smooth(0.2, 1.6, t) * 6
    want.roll = m.side * 0.03
    const low = path.surface(want.x, want.z)
    if (low !== null) want.y = Math.max(want.y, low + 0.6)
  }

  function garage(car, view, options) {
    const L = view.length / 2
    const focus = { front: [-0.62, 0.62, 0.15, 5.1, 31], rear: [2.6, 0.72, -0.1, 5.1, 31], wheel: [-1.12, 0.36, -L * 0.62, 2.5, 34], side: [-1.57, 0.62, 0, 6.6, 31], interior: [0, 0, 0, 0, 58] }[options.focus]
    if (options.focus === 'interior') {
      const [x, y, z] = view.eye
      local(car, x * 0.1, y + 0.1, z + 0.55, p)
      Object.assign(want, { x: p.x, y: p.y, z: p.z, fov: 62, roll: 0 })
      local(car, x * 0.55, y - 0.5, z - 1.4, p)
    } else {
      const [angle, look, z, far, fov] = focus || [0.7 + clock * 0.17, 0.62, 0, 6.6 * Math.max(1, view.length / 4.5), 38]
      const a = angle + (focus ? Math.sin(clock * 0.23) * 0.12 : 0) + finite(car.yaw)
      const wide = options.aspect && options.aspect < 1.2 ? 1.2 / Math.max(options.aspect, 0.4) : 1
      local(car, 0, look, z, p)
      want.x = p.x + Math.sin(a) * far * wide * -1
      want.z = p.z - Math.cos(a) * far * wide
      want.y = p.y + (focus ? 0.55 : 1.12 + 0.35 * Math.sin(clock * 0.11))
      want.fov = fov
      want.roll = 0
    }
    want.tx = p.x
    want.ty = p.y
    want.tz = p.z
  }

  function results(car, view) {
    const a = finite(car.yaw) + 2.5 + clock * 0.13
    const r = 6.2 + view.length * 0.25
    want.x = m.x + Math.sin(a) * r
    want.z = m.z + Math.cos(a) * r
    want.y = m.y + 1.25 + 0.5 * Math.sin(clock * 0.17)
    want.tx = m.x
    want.ty = m.y + 0.6
    want.tz = m.z
    want.fov = 42
    want.roll = 0
  }

  function pick(state, car, options) {
    if (state.phase === 'menu') return 'garage'
    if (state.phase === 'results' && options.results !== false) return 'results'
    const mode = options.mode || 'chase'
    if (mode === 'rear' || !(mode in CHASE)) return mode
    if (state.phase === 'countdown' && cinematicStart) return 'start'
    // the jump shot needs a real flight, small crests keep the driving view
    if (cinematicJumps && options.jumps !== false && car.airborne && m.air > 0.22) {
      if (shot === 'jump') return 'jump'
      const floor = path.surface(m.x, m.z)
      const height = floor === null ? 0 : m.y - floor
      const flight = (m.vy + Math.sqrt(Math.max(m.vy * m.vy + 19.6 * Math.max(height, 0), 0))) / 9.8
      if (flight > 1.1) return 'jump'
    }
    return mode
  }

  const rig = {
    pose,
    /**
     * state: frame of the contract. options: mode (CAMERA_MODES or 'rear', 'garage'),
     * aspect of the viewport, focus for the garage ('front', 'rear', 'wheel', 'side',
     * 'interior'), jumps: false keeps the driving view in the air.
     */
    update(state, dt = 0, options = {}) {
      dt = clamp(finite(dt), 0, 0.1)
      if (state.track !== track || !path) {
        track = state.track
        path = createPath(track)
        m.known = false
      }
      clock += dt
      if (state.phase !== phase) {
        phase = state.phase
        phaseTime = 0
      } else phaseTime += dt
      const cars = state.cars || []
      const car = cars.find(c => c.id === state.playerId) || cars[0]
      if (!car) return pose
      const view = viewpoints(car.vehicleId)
      const fresh = follow(car, dt)
      if (dt > 0 && Array.isArray(state.collisions)) for (const hit of state.collisions) if (hit.id === car.id || hit.other === car.id) m.kick = Math.min(1, m.kick + sat(finite(hit.intensity)) * 0.6)

      const mode = pick(state, car, options)
      let cut = fresh
      const stage = mode === 'start' ? 'start' + (phaseTime < 1.15 ? 1 : phaseTime < 2.2 ? 2 : 3) : mode === 'garage' ? 'garage' + (options.focus || '') : mode
      if (stage !== shot) {
        const soft = !fresh && ((mode in CHASE && (shot in CHASE || shot === 'jump' || shot === 'start3')) || (mode === 'jump' && shot in CHASE) || (mode === 'garage' && shot.startsWith('garage')))
        if (soft) {
          Object.assign(from, now)
          from.x -= m.x
          from.y -= m.y
          from.z -= m.z
          from.tx -= m.x
          from.ty -= m.y
          from.tz -= m.z
          mix = 0
          mixTime = mode === 'jump' ? 0.75 : shot === 'jump' ? 0.6 : mode === 'garage' ? 1.1 : 0.45
        } else {
          mix = 1
          cut = true
        }
        if (mode === 'jump') m.side = m.lat > 0 || (m.lat === 0 && m.bend >= 0) ? 1 : -1
        shot = stage
        since = 0
      }
      since += dt
      if (mode in CHASE) chase(CHASE[mode], car, view)
      else if (mode === 'start') start(car, view, options)
      else if (mode === 'jump') jump(car, view)
      else if (mode === 'garage') garage(car, view, options)
      else if (mode === 'results') results(car, view)
      else fixed(car, view, mode)
      if (options.aspect && options.aspect < 1 && mode !== 'garage') want.fov += lerp(16, 0, sat((options.aspect - 0.45) / 0.55))

      Object.assign(now, want)
      if (mix < 1) {
        // blends relative to the car, otherwise the view would lag behind at speed
        mix = Math.min(1, mix + dt / mixTime)
        const k = smooth(0, 1, mix)
        now.x = lerp(from.x + m.x, want.x, k)
        now.y = lerp(from.y + m.y, want.y, k)
        now.z = lerp(from.z + m.z, want.z, k)
        now.tx = lerp(from.tx + m.x, want.tx, k)
        now.ty = lerp(from.ty + m.y, want.ty, k)
        now.tz = lerp(from.tz + m.z, want.tz, k)
        now.fov = lerp(from.fov, want.fov, k)
        now.roll = lerp(from.roll, want.roll, k)
      }

      // --- shake: felt more than seen, only impacts move the picture noticeably
      const driving = mode in CHASE || mode === 'hood' || mode === 'cockpit' || mode === 'jump'
      const v = Math.abs(finite(car.speed))
      const ride = driving && !car.airborne ? smooth(18, 95, v) * 0.011 + m.boost * 0.012 : 0
      const knock = m.kick * 0.09 + m.drop * 0.06
      const amount = shake * (mode === 'cockpit' || mode === 'hood' ? 0.45 : 1)
      const jx = (wobble(37, 1) * ride + wobble(29, 2) * knock) * amount
      const jy = (wobble(43, 3) * ride + wobble(31, 4) * knock - m.drop * 0.12 * Math.sin(Math.min(since, 9) * 0.01 + clock * 17)) * amount
      const rx = Math.cos(m.heading)
      const rz = -Math.sin(m.heading)
      pose.position.x = now.x + rx * jx
      pose.position.y = now.y + jy
      pose.position.z = now.z + rz * jx
      pose.target.x = now.tx + rx * jx * 0.4
      pose.target.y = now.ty + jy * 0.4
      pose.target.z = now.tz + rz * jx * 0.4
      pose.fov = dt > 0 && !cut && mix >= 1 && driving ? damp(pose.fov, now.fov, 7, dt) : now.fov
      // roll turns the up vector around the viewing direction
      const roll = now.roll + (wobble(23, 5) * ride * 0.1 + wobble(19, 6) * knock * 0.18) * amount
      let dx = pose.target.x - pose.position.x
      let dz = pose.target.z - pose.position.z
      const l = Math.hypot(dx, dz) || 1
      dx /= l
      dz /= l
      pose.up.x = dz * Math.sin(roll)
      pose.up.y = Math.cos(roll)
      pose.up.z = -dx * Math.sin(roll)
      pose.near = mode === 'cockpit' || options.focus === 'interior' ? 0.05 : mode === 'hood' ? 0.08 : 0.12
      pose.mode = mode
      pose.cut = cut
      return pose
    },
    /** Forgets all motion, for example after a restart. */
    reset() {
      m.known = false
      shot = ''
      phase = ''
    }
  }
  return rig
}
