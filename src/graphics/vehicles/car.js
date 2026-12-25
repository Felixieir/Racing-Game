// One vehicle instance: geometry per level of detail, wheel and body motion, lamps, dirt.
import { clamp, damp, finite, hashString, linearColor, sat, smooth, wrapAngle } from '../core/math.js'
import { toGeometry } from '../core/bucket.js'
import { assemble, assembled, BONE } from './build.js'
import { resolveDesign } from './designs.js'
import { carUniforms, CH, glassMaterial, paintMaterial, trimMaterial } from './materials.js'

/** Geometry shared by all cars of a view. */
export function createGarage(ctx) {
  const { THREE } = ctx
  const cache = new Map()
  const name = (design, variant, lod) => `${design.id}:${variant.rims}:${variant.spoiler}:${lod}`
  return {
    /** false while a level is still being built in the background. */
    ready: (design, variant, lod) => cache.has(name(design, variant, lod)) || assembled(design, variant, lod),
    get(design, variant, lod) {
      const key = name(design, variant, lod)
      let hit = cache.get(key)
      if (!hit) {
        const a = assemble(design, variant, lod)
        const make = d => {
          if (!d) return null
          const g = ctx.own(toGeometry(THREE, d))
          g.boundingSphere.radius += 0.4
          return g
        }
        hit = { trim: make(a.trim), paint: make(a.paint), glass: make(a.glass), anchors: a.anchors, triangles: (a.trim?.triangles || 0) + (a.paint?.triangles || 0) + (a.glass?.triangles || 0) }
        cache.set(key, hit)
      }
      return hit
    },
    /** Releases geometry that no live car references any more. */
    trim(used) {
      for (const [key, hit] of cache) {
        if (used.has(hit)) continue
        for (const k of ['trim', 'paint', 'glass']) if (hit[k]) ctx.free(hit[k])
        cache.delete(key)
      }
    }
  }
}

const LODS = [0, 1, 2, 3]
const LOD_DISTANCE = [16, 42, 95]

export function createCar(ctx, garage, id) {
  const { THREE } = ctx
  const u = carUniforms(THREE)
  const materials = { paint: paintMaterial(ctx, u), trim: trimMaterial(ctx, u), lite: trimMaterial(ctx, u, { lite: true }), glass: glassMaterial(ctx, u) }
  const root = new THREE.Group()
  root.name = 'car:' + id
  root.rotation.order = 'YXZ'
  const chassis = new THREE.Group()
  chassis.rotation.order = 'YXZ'
  root.add(chassis)
  ctx.root.add(root)
  const mesh = (material, order = 0) => {
    const m = new THREE.Mesh(new THREE.BufferGeometry(), material)
    m.renderOrder = order
    m.visible = false
    chassis.add(m)
    return m
  }
  const meshes = { trim: mesh(materials.trim), paint: mesh(materials.paint), glass: mesh(materials.glass, 20) }
  for (const m of Object.values(meshes)) m.geometry.dispose()
  const inv = new THREE.Matrix4()
  const tmp = new THREE.Matrix4()
  const rot = new THREE.Matrix4()
  const quat = new THREE.Quaternion()
  const euler = new THREE.Euler()
  const axisX = new THREE.Vector3(1, 0, 0)
  const car = {
    id,
    root,
    chassis,
    uniforms: u,
    materials,
    design: null,
    model: null,
    lod: -1,
    preparing: false, // further levels are still being built
    anchors: null,
    spin: [0, 0, 0, 0],
    dirt: 0,
    plate: hashString(String(id)) % 1000,
    motion: { speed: 0, yaw: 0, pitch: 0, roll: 0, heave: 0, vPitch: 0, vRoll: 0, vHeave: 0, lat: 0, long: 0, air: false, fresh: true },
    used: new Set()
  }
  let current = null
  let colorKey = ''

  car.setModel = (vehicleId, rims, spoiler) => {
    const design = resolveDesign(vehicleId)
    const variant = { rims: clamp(rims | 0, 0, 2), spoiler: clamp(spoiler | 0, 0, 2) }
    const key = `${design.id}:${variant.rims}:${variant.spoiler}`
    if (key === current) return false
    current = key
    car.design = design
    car.variant = variant
    car.lod = -1
    car.anchors = garage.get(design, variant, 2).anchors
    u.uPaint.value.x = design.flake ?? 0.9
    u.uPaint.value.y = design.pearl ?? 0.35
    materials.paint.metalness = design.metallic ?? 0.55
    return true
  }
  car.setColor = value => {
    if (value === colorKey) return
    colorKey = value
    const [r, g, b] = linearColor(value)
    materials.paint.color.setRGB(r, g, b, THREE.LinearSRGBColorSpace)
    u.uBody.value.setRGB(r, g, b, THREE.LinearSRGBColorSpace)
  }
  car.setLod = lod => {
    if (lod === car.lod) return
    car.lod = lod
    const g = garage.get(car.design, car.variant, lod)
    car.model = g
    if (lod < 2) car.anchors = g.anchors
    meshes.trim.geometry = g.trim
    meshes.trim.material = lod > 1 ? materials.lite : materials.trim
    meshes.trim.visible = true
    for (const k of ['paint', 'glass']) {
      meshes[k].visible = !!g[k]
      if (g[k]) meshes[k].geometry = g[k]
    }
  }
  /** Picks a level by distance with hysteresis. */
  car.pickLod = (distance, hero) => {
    const k = ctx.quality.tier.lod * ctx.quality.detail
    const first = hero ? 0 : 1
    let lod = LODS.length - 1
    for (let i = 0; i < LOD_DISTANCE.length; i++) {
      const limit = LOD_DISTANCE[i] * k * (hero ? 1.6 : 1) * (car.lod >= 0 && car.lod <= i ? 1.12 : 1)
      if (distance < limit) {
        lod = i
        break
      }
    }
    return Math.max(lod, ctx.quality.tier.heroLod > 0 ? Math.max(first, ctx.quality.tier.heroLod) : first)
  }

  car.update = (state, s, dt, env) => {
    const m = car.motion
    const { front, rear } = car.design.wheels
    const [zf, zr] = car.anchors.axles
    root.position.set(finite(s.position.x), finite(s.position.y), finite(s.position.z))
    root.rotation.set(finite(s.pitch), finite(s.yaw), finite(s.roll))
    const speed = finite(s.speed)
    // --- suspension: body leans on springs, driven by measured acceleration
    if (m.fresh || dt <= 0) {
      if (m.fresh) {
        m.speed = speed
        m.yaw = finite(s.yaw)
        m.air = !!s.airborne
      }
      m.fresh = false
    } else {
      const long = clamp((speed - m.speed) / dt, -22, 22)
      const lat = clamp((wrapAngle(finite(s.yaw) - m.yaw) / dt) * speed, -20, 20)
      m.speed = speed
      m.yaw = finite(s.yaw)
      m.long = damp(m.long, long, 9, dt)
      m.lat = damp(m.lat, lat, 9, dt)
      if (m.air && !s.airborne) m.vHeave -= 0.75
      m.air = !!s.airborne
      const rough = Math.min(Math.abs(speed) / 60, 1) * (env.roughness ?? 0.25)
      const t = env.time
      const targetPitch = clamp(m.long * 0.0013, -0.024, 0.02)
      const targetRoll = clamp(-m.lat * 0.0019, -0.034, 0.034)
      const targetHeave = (s.airborne ? 0.05 : 0) - Math.min(Math.abs(speed) / 90, 1) * 0.008 + rough * 0.004 * Math.sin(t * 31 + root.position.x)
      const steps = Math.ceil(dt / 0.012)
      const h = dt / steps
      for (let i = 0; i < steps; i++) {
        m.vPitch += ((targetPitch - m.pitch) * 150 - m.vPitch * 13) * h
        m.vRoll += ((targetRoll - m.roll) * 140 - m.vRoll * 13) * h
        m.vHeave += ((targetHeave - m.heave) * 210 - m.vHeave * 13) * h
        m.pitch += m.vPitch * h
        m.roll += m.vRoll * h
        m.heave = clamp(m.heave + m.vHeave * h, -0.055, 0.075)
      }
    }
    const idle = Math.abs(speed) < 2 ? Math.sin(env.time * 47) * 0.00035 * (0.4 + sat(finite(s.rpm, 900) / 7000)) : 0
    chassis.position.y = m.heave + idle
    chassis.rotation.set(m.pitch, 0, m.roll)
    chassis.updateMatrix()
    inv.copy(chassis.matrix).invert()
    // --- wheels
    const steer = -clamp(finite(s.steer), -1, 1) * 0.52 * (1 - 0.45 * smooth(15, 70, Math.abs(speed)))
    const slip = (s.boosting ? 0.12 : 0) + finite(s.drift) * 0.45
    const locked = finite(s.brake) > 0.95 && Math.abs(speed) > 6 && finite(s.drift) > 0.3
    const bones = u.uBones.value
    for (let i = 0; i < 4; i++) {
      const isRear = i > 1
      const w = isRear ? rear : front
      const right = i % 2 === 1
      if (dt > 0) car.spin[i] = (car.spin[i] - (speed / w.r) * dt * (isRear ? (locked ? 0.15 : 1 + slip) : 1)) % (Math.PI * 2000)
      const x = (w.x - w.w / 2) * (right ? 1 : -1)
      const camber = (isRear ? 0.026 : 0.018) * (right ? 1 : -1)
      euler.set(0, isRear ? 0 : steer, camber, 'YXZ')
      tmp.makeRotationFromEuler(euler).setPosition(x, w.r, isRear ? zr : zf)
      tmp.premultiply(inv)
      bones[BONE.hub + i].copy(tmp)
      bones[BONE.wheel + i].copy(tmp).multiply(rot.makeRotationAxis(axisX, car.spin[i]))
    }
    const st = car.anchors.steering
    if (st) {
      euler.set(-st.tilt, 0, 0, 'YXZ')
      quat.setFromEuler(euler)
      bones[BONE.steer].makeRotationFromQuaternion(quat).multiply(rot.makeRotationZ(-clamp(finite(s.steer), -1, 1) * 2.1)).setPosition(st.position[0], st.position[1], st.position[2])
    }
    const showDriver = env.showDriver !== false && !(env.cockpit && env.player)
    if (showDriver) bones[BONE.driver].identity()
    else bones[BONE.driver].makeScale(0, 0, 0)
    // --- live light channels
    const c = u.uChan.value
    const lamps = env.headlights
    const brake = finite(s.brake) > 0.04 ? 1 : 0
    const power = env.lightScale
    c[CH.drl] = 1.7 * power
    c[CH.head] = damp(c[CH.head], (lamps > 0.05 ? 7 : 0.32) * power, 14, dt || 1)
    // deep red stays below the point where the film curve would turn it orange
    c[CH.tail] = (0.5 + lamps * 0.5) * power
    c[CH.brake] = damp(c[CH.brake], (0.1 + lamps * 0.12 + brake * 1.65) * power, 28, dt || 1)
    c[CH.rear] = damp(c[CH.rear], (0.16 + lamps * 0.6 + brake * 3.2) * power, 28, dt || 1)
    c[CH.front] = damp(c[CH.front], (lamps > 0.05 ? 28 : 0.7) * power, 14, dt || 1)
    c[CH.reverse] = (speed < -0.4 ? 3 : 0.03) * power
    c[CH.left] = c[CH.right] = 0.05
    c[CH.dash] = 0.9 * power
    c[CH.flame] = (s.boosting ? 5 : 0) * power
    c[CH.glow] = power
    car.brake = brake
    // --- surface state
    u.uCarA.value.set(car.dirt, sat(finite(s.damage)), smooth(8, 34, Math.abs(speed)), sat((finite(s.rpm, 900) - 700) / 7800))
    u.uCarB.value.set(Math.abs(speed), env.time, car.plate, 0)
    u.uPaint.value.w = env.cockpit ? 1 : 0
    car.setColor(s.color)
  }
  car.dispose = () => {
    ctx.root.remove(root)
    for (const m of Object.values(materials)) ctx.free(m)
  }
  return car
}
