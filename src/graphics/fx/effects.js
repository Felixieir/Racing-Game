// Turns the state of all cars into visible effects: tyre smoke and marks, spray, dust,
// sparks, exhaust flames, nitro, lamp glow, rain and lens effects. Reads the frame only.
import { damp, finite, makeRng, sat, smooth } from '../core/math.js'
import { createField } from './field.js'
import { createGlows } from './glows.js'
import { createJets, JET } from './jets.js'
import { createLens } from './lens.js'
import { createParticles, KIND } from './particles.js'
import { createSkids } from './skids.js'
import { createWetMirror } from './wet.js'

const REACH = 170 // metres around the camera in which particles are born
const DARK = [0, 0, 0]

export function createEffects(ctx, { path, world, lighting, theme }) {
  const { tier } = ctx.quality
  const rand = makeRng('effects')
  const studio = !!theme.studio
  const surface = world.surface || {}
  const dust = surface.dust || [0.44, 0.38, 0.3]
  const loose = surface.loose ?? 0
  const wetness = lighting.wet
  const pool = createParticles(ctx, tier.particles)
  const skids = createSkids(ctx, { capacity: Math.round(tier.particles * 0.7), color: surface.track })
  const jets = createJets(ctx)
  const glows = createGlows(ctx, 176)
  const field = studio ? null : createField(ctx, lighting)
  const mirror = studio || tier.water === 0 || wetness < 0.15 ? null : createWetMirror(ctx, lighting)
  const lens = studio || tier.water === 0 ? null : createLens(ctx, lighting)
  if (lighting.night || lighting.lamps) pool.uniforms.uLamp.value.set(1, 0.86, 0.68)
  const density = tier.particles / 1400
  const memory = new Map()
  const rel = {}
  const at = {}
  const plane = { x: 0, y: 0, z: 0, slopeX: 0, slopeZ: 0 }
  let clock = 0
  let open = 1

  const memo = () => ({
    wheels: Array.from({ length: 4 }, () => ({ smoke: 0, spray: 0, dust: 0, mark: skids.track() })),
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
    known: false, air: false, gear: 1, rpm: 900, boost: 0, pop: 0, lift: 0, land: 0, wreck: 0, idle: 0, ions: 0, sparks: 0, flash: 0, hx: 0, hy: 0, hz: 0, frame: 0
  })
  /** Whole number of particles for a rate, the remainder is kept in the wheel memory. */
  const due = (m, key, amount) => {
    m[key] = Math.min(m[key] + amount, 6)
    const n = Math.floor(m[key])
    m[key] -= n
    return n
  }

  function wheels(car, m, dt) {
    const s = car.state
    const { front, rear } = car.design.wheels
    const [zf, zr] = car.anchors.axles
    const e = car.root.matrixWorld.elements
    const speed = Math.abs(finite(s.speed))
    const long = car.motion.long
    const drift = sat(finite(s.drift))
    const pulls = car.design.class === 'compact' || car.design.pulls // front wheel drive
    const lock = finite(s.brake) > 0.6 && speed > 6 ? sat((-long - 9) / 9) : 0
    const spin = speed < 16 && finite(s.gear, 1) <= 1 ? sat((long - 5) / 5) * (1 - speed / 16) : 0
    const slipRear = Math.max(sat(drift * 1.25 - 0.12) * smooth(2, 7, speed), lock * 0.55, pulls ? 0 : spin, m.land)
    const slipFront = Math.max(sat(drift * 0.6 - 0.22) * smooth(4, 12, speed), lock, pulls ? spin : 0, m.land)
    const wet = wetness * smooth(0.2, 0.6, car.sky)
    const near = 1 - smooth(REACH * 0.55, REACH, car.distance)
    const scale = density * near * ctx.quality.detail * (car.player ? 1 : car.rank < 4 ? 0.75 : 0.35)
    path.project(m.x, m.z, rel)
    const lamp = ctx.lampAt ? ctx.lampAt(rel.s, rel.lateral)[1] : 0
    const side = path.half - 1.1
    for (let i = 0; i < 4; i++) {
      const w = m.wheels[i]
      const isRear = i > 1
      const spec = isRear ? rear : front
      const lx = (spec.x - spec.w / 2) * (i % 2 ? 1 : -1)
      const lz = isRear ? zr : zf
      const x = e[0] * lx + e[8] * lz + e[12]
      const z = e[2] * lx + e[10] * lz + e[14]
      const slip = isRear ? slipRear : slipFront
      if (s.airborne) {
        w.mark.on = false
        continue
      }
      // height of the road below the wheel from the course, not from the body
      const dx = x - m.x
      const dz = z - m.z
      const fx = -Math.sin(rel.yaw)
      const fz = -Math.cos(rel.yaw)
      const lat = rel.lateral + dx * Math.cos(rel.yaw) - dz * Math.sin(rel.yaw)
      path.at(rel.s + dx * fx + dz * fz, at)
      const y = Math.abs(lat) < path.half + 1 ? at.y + at.ramp : e[1] * lx + e[9] * lz + e[13]
      const mark = slip > 0.12 ? sat(slip * 1.15) * (1 - sat(wet * 1.3)) : 0
      skids.lay(w.mark, x, y, z, spec.w * (0.86 + drift * 0.25), near > 0 ? mark : 0, clock)
      if (scale <= 0) continue
      const ox = e[0] * (lx > 0 ? 1 : -1)
      const oz = e[2] * (lx > 0 ? 1 : -1)
      if (slip > 0.2 && loose < 0.6) {
        const n = due(w, 'smoke', (slip - 0.12) * (0.4 + Math.min(speed / 22, 1.3)) * 62 * scale * (1 - wet * 0.8) * dt)
        for (let k = 0; k < n; k++) {
          const back = rand() * dt
          const out = rand() * 1.5
          pool.emit(KIND.smoke, x - m.vx * back, y + 0.13, z - m.vz * back,
            m.vx * 0.2 + ox * out + (rand() - 0.5) * 1.4, 0.35 + rand() * 0.95, m.vz * 0.2 + oz * out + (rand() - 0.5) * 1.4,
            1.1 + rand() * 1.5, 0.8 + rand() * 0.35, 2.5 + rand() * 2.2, 0.8, 0.8, 0.82, sat(0.14 + slip * 0.36), y, car.sun, car.sky, lamp, rand())
        }
      }
      if (wet > 0.12 && speed > 7) {
        const n = due(w, 'spray', wet * sat((speed - 5) / 40) * (0.6 + speed / 60) * (isRear ? 64 : 24) * scale * dt)
        for (let k = 0; k < n; k++) {
          const back = rand() * dt
          pool.emit(KIND.spray, x - m.vx * back, y + 0.16, z - m.vz * back,
            m.vx * (0.3 + rand() * 0.25) + ox * rand() * 1.4 + (rand() - 0.5) * 1.5, 0.9 + rand() * 1.5, m.vz * (0.3 + rand() * 0.25) + oz * rand() * 1.4 + (rand() - 0.5) * 1.5,
            0.5 + rand() * 0.8, 0.9, 2.8 + rand() * 2.4, 0.82, 0.86, 0.9, 0.1 + 0.12 * wet, y, car.sun, car.sky, lamp, rand())
          if (rand() < 0.7) {
            pool.emit(KIND.drop, x - m.vx * back, y + 0.1, z - m.vz * back,
              m.vx * (0.35 + rand() * 0.4) + ox * (0.4 + rand() * 1.6), 1.3 + rand() * 2.4, m.vz * (0.35 + rand() * 0.4) + oz * (0.4 + rand() * 1.6),
              0.35 + rand() * 0.3, 0.028, 0.02, 0.9, 0.94, 1, 0.5, y, car.sun, car.sky, lamp, rand())
          }
        }
      }
      // loose ground, or sand and leaves that collect along the edge of the road
      const grit = Math.max(loose, smooth(side - 1.6, side, Math.abs(lat)) * 0.55) * (1 - sat(wet * 1.6))
      if (grit > 0.03 && speed > 5) {
        const n = due(w, 'dust', grit * (sat((speed - 4) / 26) + slip) * (isRear ? 26 : 12) * scale * dt)
        for (let k = 0; k < n; k++) {
          const back = rand() * dt
          const tone = 0.85 + rand() * 0.3
          pool.emit(KIND.dust, x - m.vx * back, y + 0.1, z - m.vz * back,
            m.vx * 0.26 + ox * rand() * 1.2 + (rand() - 0.5) * 1.6, 0.35 + rand() * 0.9, m.vz * 0.26 + oz * rand() * 1.2 + (rand() - 0.5) * 1.6,
            1.3 + rand() * 1.6, 0.4, 2.2 + rand() * 2.4, dust[0] * tone, dust[1] * tone, dust[2] * tone, 0.16 + grit * 0.26, y, car.sun, car.sky, lamp, rand())
        }
      }
    }
    if (m.idle >= 0 && speed < 3 && car.anchors.exhaust.length) {
      // thin vapour of a waiting engine
      const n = due(m, 'idle', (wetness > 0.1 || lighting.night ? 7 : 2.5) * scale * dt)
      const from = car.world.exhaust
      for (let k = 0; k < n; k++) {
        const q = from[Math.floor(rand() * from.length)]
        pool.emit(KIND.smoke, q[0], q[1], q[2], e[8] * 0.9 + (rand() - 0.5) * 0.3, 0.12, e[10] * 0.9 + (rand() - 0.5) * 0.3, 0.9 + rand() * 0.7, 0.1, 0.75, 0.8, 0.8, 0.82, 0.09, q[1] - 0.3, car.sun, car.sky, lamp, rand())
      }
    }
    const damage = finite(s.damage)
    if (damage > 0.5) {
      const n = due(m, 'wreck', (damage - 0.42) * 52 * scale * dt)
      const z0 = car.design.class === 'super' || car.design.class === 'hyper' ? car.design.length * 0.24 : -car.design.length * 0.27
      const h = car.design.height * 0.68
      for (let k = 0; k < n; k++) {
        const dark = 0.5 - 0.42 * sat((damage - 0.55) * 2.4) + rand() * 0.06
        pool.emit(KIND.smoke, e[4] * h + e[8] * z0 + e[12] + (rand() - 0.5) * 0.5, e[5] * h + e[9] * z0 + e[13], e[6] * h + e[10] * z0 + e[14] + (rand() - 0.5) * 0.5,
          m.vx * 0.88, 0.8 + rand() * 0.6, m.vz * 0.88, 1.2 + rand(), 0.4, 2 + rand() * 1.4, dark, dark, dark, 0.5, e[13] - 5, car.sun, car.sky, lamp, rand())
      }
    }
    return lamp
  }

  function landing(car, m) {
    const hit = sat((-m.vy - 1.2) / 11)
    m.land = 0.35 + hit * 0.6
    const n = Math.round((6 + hit * 22) * density)
    const ground = finite(car.state.position.y)
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.283 + rand()
      const wet = wetness > 0.2
      const c = wet ? [0.82, 0.86, 0.9] : [dust[0] * 1.05, dust[1] * 1.05, dust[2] * 1.08]
      pool.emit(wet ? KIND.spray : KIND.dust, m.x + Math.cos(a) * 0.9, ground + 0.15, m.z + Math.sin(a) * 1.7,
        m.vx * 0.32 + Math.cos(a) * (2 + hit * 5), 0.5 + rand() * (0.8 + hit * 1.6), m.vz * 0.32 + Math.sin(a) * (2 + hit * 5),
        1 + rand() * 1.4, 0.6, 2.4 + rand() * 2.6, c[0], c[1], c[2], 0.2 + hit * 0.25, ground, car.sun, car.sky, 0, rand())
    }
    if (hit > 0.3) scrape(car, m, hit * 0.8, ground)
  }

  /** Floor and sills touch the road: sparks leave behind the car on both sides. */
  function scrape(car, m, power, ground) {
    const yaw = finite(car.state.yaw)
    const [fx, fz] = [-Math.sin(yaw), -Math.cos(yaw)]
    const back = car.design.length * 0.43
    const out = car.design.width * 0.4
    for (const sd of [-1, 1]) {
      const [rx, rz] = [-fz * sd, fx * sd]
      sparks(m.x - fx * back + rx * out, ground + 0.06, m.z - fz * back + rz * out, m, rx * 0.5 - fx * 0.5, rz * 0.5 - fz * 0.5, power * 0.7, ground, 0.45)
    }
    // one weak flash below the tail instead of one per side
    Object.assign(m, { flash: power * 0.4, hx: m.x - fx * back, hy: ground + 0.1, hz: m.z - fz * back })
  }

  /** nx, nz: direction away from the obstacle. */
  function sparks(x, y, z, m, nx, nz, power, ground, lift = 1) {
    Object.assign(m, { flash: Math.max(m.flash, power), hx: x, hy: y + 0.1, hz: z })
    const n = Math.round((8 + power * 46) * Math.min(density, 1.2))
    for (let k = 0; k < n; k++) {
      const v = 0.5 + rand() * 0.48
      pool.emit(KIND.spark, x + (rand() - 0.5) * 0.3, y + (rand() - 0.3) * 0.35, z + (rand() - 0.5) * 0.3,
        m.vx * v + nx * rand() * 5 + (rand() - 0.5) * (3 + power * 7), (0.6 + rand() * (2.5 + power * 4.5)) * lift, m.vz * v + nz * rand() * 5 + (rand() - 0.5) * (3 + power * 7),
        0.3 + rand() * rand() * 1.1, 0.014 + rand() * 0.014, 0.007, 1.9, 1.9, 1.9, 1, ground, 1, 1, 0, rand())
    }
  }

  function collide(state, fleet) {
    let budget = 5
    for (const hit of state.collisions) {
      const power = sat(finite(hit?.intensity))
      const p = hit?.position
      const car = fleet.cars.get(hit?.id)
      const m = car && memory.get(car.id)
      if (!m || !p || power < 0.03 || budget-- <= 0) continue
      if (Math.hypot(p.x - state.camera.position.x, p.z - state.camera.position.z) > REACH) continue
      const ground = finite(car.state.position.y)
      let nx = m.x - p.x
      let nz = m.z - p.z
      const l = Math.hypot(nx, nz) || 1
      nx /= l
      nz /= l
      const moving = Math.hypot(m.vx, m.vz)
      // the contract reports the centre of the car for contacts with the ground
      const y = hit.other === 'ground' ? ground + 0.08 : Math.max(finite(p.y), ground) + (p.y - ground < 0.2 ? 0.45 : 0)
      m.sparks = Math.min(m.sparks + power, 1.6)
      const share = Math.min(m.sparks, 1)
      m.sparks -= share * 0.85
      if (share < 0.05) continue
      const strength = share * Math.min(1, 0.25 + moving / 30)
      if (hit.other === 'ground') scrape(car, m, strength, ground)
      else sparks(finite(p.x), y, finite(p.z), m, nx, nz, strength, ground)
      if (power > 0.3) {
        const c = car.uniforms.uBody.value
        for (let k = 0; k < 3 + power * 9; k++) {
          const own = rand() < 0.3
          pool.emit(KIND.chip, finite(p.x), y, finite(p.z), m.vx * 0.55 + nx * rand() * 3 + (rand() - 0.5) * 5, 1 + rand() * 4, m.vz * 0.55 + nz * rand() * 3 + (rand() - 0.5) * 5,
            0.8 + rand() * 1.2, 0.025 + rand() * 0.06, 0.025 + rand() * 0.05, own ? c.r : 0.03, own ? c.g : 0.03, own ? c.b : 0.032, 1, ground, car.sun, car.sky, 0, rand())
        }
        for (let k = 0; k < 2 + power * 5; k++) {
          pool.emit(KIND.dust, finite(p.x), y, finite(p.z), m.vx * 0.3 + nx + (rand() - 0.5) * 2, 0.4 + rand(), m.vz * 0.3 + nz + (rand() - 0.5) * 2,
            0.9 + rand(), 0.35, 1.8 + rand() * 1.2, 0.5, 0.48, 0.45, 0.22 + power * 0.14, ground, car.sun, car.sky, 0, rand())
        }
      }
    }
  }

  function flames(car, m, dt) {
    const s = car.state
    const rpm = finite(s.rpm, 900)
    const gear = finite(s.gear, 1)
    m.boost = dt > 0 ? damp(m.boost, s.boosting ? 1 : 0, s.boosting ? 16 : 9, dt) : s.boosting ? 1 : m.boost
    if (dt > 0) {
      m.pop *= Math.exp(-dt * 15)
      m.lift = Math.max(0, m.lift - dt)
      if (gear > m.gear && m.rpm > 5000 && rand() < 0.75) m.pop = 0.8 + rand() * 0.4
      if (m.rpm > 5600 && rpm < m.rpm - 60 && finite(s.brake) > 0.1 && m.lift <= 0) m.lift = 0.55
      if (m.lift > 0 && rand() < dt * 13) m.pop = 0.5 + rand() * 0.6
      m.gear = gear
      m.rpm = rpm
    }
    const list = car.world.exhaust
    const electric = !car.anchors.exhaust.length
    if (m.boost < 0.02 && (m.pop < 0.04 || electric)) return
    const e = car.chassis.matrixWorld.elements
    const night = 0.75 + 0.25 * lighting.headlights
    let gx = 0
    let gy = 0
    let gz = 0
    const spots = electric ? [car.world.tail[0], car.world.tail[1]].filter(Boolean) : list
    spots.forEach((q, i) => {
      const flick = 0.86 + 0.14 * Math.sin(clock * 71 + i * 2.1) + (rand() - 0.5) * 0.12
      const y = electric ? q[1] - 0.32 : q[1]
      if (m.boost > 0.02) jets.add(electric ? JET.plasma : JET.nitro, q[0], y, q[2], e[8], e[9] + 0.02, e[10], (0.45 + 1.05 * m.boost) * flick, electric ? 0.05 : 0.066, m.boost * 1.5 * night, i * 0.37 + car.plate * 0.013)
      if (m.pop > 0.04 && !electric) jets.add(JET.pop, q[0], y, q[2], e[8], e[9] + 0.05, e[10], (0.2 + 0.4 * m.pop) * flick, 0.075, m.pop * 1.6 * night, i * 0.61 + clock)
      gx += q[0] / spots.length
      gy += y / spots.length
      gz += q[2] / spots.length
    })
    const b = m.boost * 0.3
    const o = electric ? 0 : m.pop * 0.5
    if (electric) glows.add(gx, gy, gz, 1.1, b * 0.15, b * 0.9, b * 1.3)
    else glows.add(gx, gy, gz, 1.25, b * 0.7 + o * 1.3, b * 0.85 + o * 0.5, b * 1.5 + o * 0.08)
    if (dt > 0 && m.boost > 0.4 && car.distance < 80) {
      const n = due(m, 'ions', 46 * density * dt)
      for (let k = 0; k < n; k++) {
        const q = spots[Math.floor(rand() * spots.length)]
        pool.emit(KIND.ion, q[0], q[1], q[2], m.vx * 0.55 + e[8] * 7 + (rand() - 0.5) * 2.4, 0.3 + rand() * 1.6, m.vz * 0.55 + e[10] * 7 + (rand() - 0.5) * 2.4,
          0.18 + rand() * 0.25, 0.016, 0.008, 1.2, electric ? 6 : 3.2, 9, 0.9, finite(s.position.y), 1, 1, 0, rand())
      }
    }
  }

  function lamps(car, state, mist) {
    const cam = state.camera.position
    const e = car.chassis.matrixWorld.elements
    const dark = sat(Math.max(lighting.headlights, 1 - car.sky * 1.4))
    if (car.distance > 1100) return
    for (const p of car.world.head) {
      const dx = cam.x - p[0]
      const dy = cam.y - p[1]
      const dz = cam.z - p[2]
      const l = Math.hypot(dx, dy, dz) || 1
      const face = -(dx * e[8] + dy * e[9] + dz * e[10]) / l
      if (face > 0.05) {
        const k = face * face * (0.12 + car.lamps * 2.3 * (0.25 + 0.75 * dark))
        glows.add(p[0], p[1], p[2], 0.2 + car.lamps * (0.35 + 0.65 * face ** 8), k * 0.95, k * 0.98, k * 1.06, car.lamps * dark * 0.8)
      }
      if (mist > 0.02 && car.lamps > 0.2 && car.distance < 95) jets.add(JET.beam, p[0], p[1], p[2], -e[8], -e[9] - 0.025, -e[10], 13, 0.34, mist * car.lamps, 0)
    }
    const glow = car.lamps * 0.34 + car.brake * (1.5 - 0.45 * dark)
    if (glow < 0.03) return
    for (const p of car.world.tail) {
      const dx = cam.x - p[0]
      const dz = cam.z - p[2]
      const face = (dx * e[8] + dz * e[10]) / (Math.hypot(dx, dz) || 1)
      if (face <= 0.05) continue
      const k = glow * (0.4 + 0.6 * face) * (0.3 + 0.7 * dark)
      glows.add(p[0], p[1], p[2], 0.26 + car.brake * (0.1 + 0.2 * dark), k * 1.25, k * 0.05, k * 0.03, 0.35 * dark)
    }
  }

  function air(frame, fleet, dt) {
    const cam = frame.camera
    const p = cam.position
    const e = cam.matrixWorld.elements
    const vis = world.visibility ? world.visibility(p.x, p.y, p.z) : [1, 1]
    const hero = fleet.player
    const m = hero && memory.get(hero.id)
    open += (smooth(0.12, 0.5, vis[1]) - open) * (dt > 0 ? 1 - Math.exp(-dt * 9) : 1)
    if (field) {
      const l = Math.hypot(e[8], e[10]) || 1
      const x = p.x - (e[8] / l) * 11
      const z = p.z - (e[10] / l) * 11
      path.project(x, z, rel)
      path.at(rel.s, at)
      plane.x = x
      plane.z = z
      plane.y = at.y + at.ramp + 0.01
      plane.slopeX = at.slope * at.fx
      plane.slopeZ = at.slope * at.fz
      field.update(cam, dt, clock, { open, cabin: !!hero && hero.distance < 1.15, plane, lamp: ctx.lampAt ? ctx.lampAt(rel.s, rel.lateral) : DARK })
    }
    const v = m ? Math.hypot(m.vx, m.vz) : 0
    mirror?.update(cam, fleet)
    lens?.update(cam, dt, clock, { visible: vis[0], nitro: m ? m.boost * smooth(15, 45, v) : 0, speed: smooth(35, 90, v) })
  }

  let frames = 0
  return {
    pool,
    skids,
    get clock() {
      return clock
    },
    update(frame, fleet) {
      const { dt, state } = frame
      clock += dt
      frames++
      const mist = lighting.night * 0.022 + lighting.rain * 0.05 + (lighting.headlights > 0.3 ? finite(state.weather?.fog) * 0.05 : 0)
      jets.begin()
      glows.begin()
      let rank = 0
      for (const car of fleet.order) {
        // the list keeps the order of the state, the first cars around the player matter most
        car.rank = car.distance < 60 ? rank++ : 9
        let m = memory.get(car.id)
        if (!m) memory.set(car.id, (m = memo()))
        const p = car.root.position
        m.frame = frames
        if (dt > 0 && m.known) {
          const k = 1 / dt
          const vx = (p.x - m.x) * k
          const vy = (p.y - m.y) * k
          const vz = (p.z - m.z) * k
          if (vx * vx + vy * vy + vz * vz < 200 * 200) {
            m.vx = vx
            m.vy = m.air ? vy : damp(m.vy, vy, 12, dt)
            m.vz = vz
          } else {
            // moved to another place, for example reset to the course
            m.vx = m.vy = m.vz = 0
            for (const w of m.wheels) w.mark.on = false
          }
        }
        const landed = m.known && m.air && !car.state.airborne
        m.x = p.x
        m.y = p.y
        m.z = p.z
        m.known = true
        if (dt > 0 && !studio) {
          m.land = Math.max(0, m.land - dt * 3.2)
          m.sparks = Math.max(0, m.sparks - dt * 1.5)
          m.flash = Math.max(0, m.flash - dt * 6)
          if (landed) landing(car, m)
          if (car.distance < REACH) wheels(car, m, dt)
        }
        m.air = !!car.state.airborne
        if (!studio && car.distance < 140) flames(car, m, dt)
        lamps(car, state, mist)
        if (m.flash > 0.02) glows.add(m.hx, m.hy, m.hz, 0.45 + m.flash, m.flash * 1.9, m.flash * 0.8, m.flash * 0.2)
      }
      if (dt > 0 && Array.isArray(state.collisions) && state.collisions.length) collide(state, fleet)
      if (!studio) air(frame, fleet, dt)
      jets.end(clock)
      glows.end()
      pool.flush(clock)
      skids.flush(clock)
      if (memory.size > fleet.order.length) for (const [id, m] of memory) if (m.frame !== frames) memory.delete(id)
    },
    dispose() {
      memory.clear()
    }
  }
}
