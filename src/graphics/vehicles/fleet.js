// All cars of the current frame: creation and removal, levels of detail, shadow casters,
// contact shadows, headlight beams and the anchor points that effects attach to.
import { clamp, finite, sat, smooth } from '../core/math.js'
import { shaderMaterial } from '../core/shaderlib.js'
import { assembleSteps, keepModels } from './build.js'
import { createCar, createGarage } from './car.js'

const MAX = 24

export function createFleet(ctx, { path, world, shadows, lighting }) {
  const { THREE } = ctx
  const garage = createGarage(ctx)
  const cars = new Map()
  const order = []
  const lightScale = 1 / lighting.exposure
  const matrix = new THREE.Matrix4()
  const m4 = new THREE.Matrix4()
  const turn = new THREE.Quaternion()
  const euler = new THREE.Euler()
  const one = new THREE.Vector3(1, 1, 1)
  const v = new THREE.Vector3()
  const d = new THREE.Vector3()
  const live = new Set()
  const rel = {}
  const spot = {}

  // --- contact shadows: one instanced draw call ------------------------------------------
  const quad = ctx.own(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2))
  const shade = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4)
  shade.setUsage(THREE.DynamicDrawUsage)
  quad.setAttribute('aShade', shade)
  const contactMaterial = ctx.own(
    shaderMaterial(ctx, {
      vertex: `attribute vec4 aShade; varying vec4 vShade; varying vec2 vQ;
void main() {
  vShade = aShade;
  vQ = vec2(position.x * 3.4, position.z * (aShade.y * 2.0 + 1.5));
  vec4 w = modelMatrix * instanceMatrix * vec4(vQ.x, 0.012, vQ.y, 1.0);
  vAxW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
  axFar();
}`,
      fragment: `varying vec4 vShade; varying vec2 vQ;
void main() {
  vec2 b = vec2(vShade.x - 0.16, vShade.y - 0.32);
  vec2 q = abs(vQ) - b;
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
  float body = 0.9 * exp(-max(d, 0.0) * mix(7.0, 2.6, vShade.w)) * smoothstep(0.75, 0.0, d);
  gl_FragColor = vec4(vec3(0.0), body * vShade.z * axFogT(vAxW));
}`,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4
    })
  )
  const contact = new THREE.InstancedMesh(quad, contactMaterial, MAX)
  contact.name = 'contact-shadows'
  contact.frustumCulled = false
  contact.renderOrder = 1
  contact.count = 0
  ctx.root.add(contact)

  function casterFor(car) {
    if (!shadows) return null
    const material = ctx.own(
      new THREE.ShaderMaterial({
        uniforms: { uBones: car.uniforms.uBones },
        vertexShader: 'attribute vec4 aBone; uniform mat4 uBones[11]; void main() { gl_Position = projectionMatrix * modelViewMatrix * (uBones[int(aBone.x + 0.5)] * vec4(position, 1.0)); }',
        fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }',
        side: THREE.DoubleSide,
        colorWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: 1.5,
        polygonOffsetUnits: 2
      })
    )
    const mesh = new THREE.Mesh(quad, material)
    mesh.matrixAutoUpdate = false
    mesh.frustumCulled = false
    shadows.casters.add(mesh)
    return mesh
  }

  function add(id) {
    const car = createCar(ctx, garage, id)
    car.caster = casterFor(car)
    car.sun = 1
    car.sky = 1
    car.world = { head: [], tail: [], exhaust: [] }
    cars.set(id, car)
    order.push(car)
    return car
  }
  function remove(car) {
    cars.delete(car.id)
    order.splice(order.indexOf(car), 1)
    if (car.caster) {
      shadows.casters.remove(car.caster)
      ctx.free(car.caster.material)
    }
    car.dispose()
  }
  /** Builds all levels from the finest one on ahead of time in small steps. */
  function* warm(car, finest) {
    const { design, variant } = car
    for (let lod = finest; lod < 4; lod++) yield* assembleSteps(design, variant, lod)
    car.preparing = false
  }

  /** true while the camera sits in the cabin of the car. */
  function inside(car, s, cam) {
    const b = car.design
    m4.compose(v.set(finite(s.position?.x), finite(s.position?.y), finite(s.position?.z)), turn.setFromEuler(euler.set(finite(s.pitch), finite(s.yaw), finite(s.roll), 'YXZ')), one).invert()
    v.copy(cam).applyMatrix4(m4)
    return Math.abs(v.x) < b.width * 0.42 && v.y > 0.25 && v.y < b.height && Math.abs(v.z) < b.length * 0.33
  }

  const fleet = {
    cars,
    order,
    player: null,
    garage,
    contact,
    update(state, dt, frame) {
      const list = Array.isArray(state.cars) ? state.cars : []
      live.clear()
      for (const s of list) if (s && s.id !== undefined) live.add(s.id)
      for (const car of [...order]) if (!live.has(car.id)) remove(car)
      const cam = state.camera.position
      let index = 0
      fleet.player = null
      for (const s of list) {
        if (!s || s.id === undefined) continue
        const known = cars.get(s.id)
        if (!known) keepModels(list.length + 2)
        const car = known || add(s.id)
        const player = s.id === state.playerId
        if (player) fleet.player = car
        const changed = car.setModel(s.vehicleId, s.rims, s.spoiler)
        if (changed) {
          car.preparing = true
          ctx.job(warm(car, car.pickLod(0, player)), 1)
          if (car.caster) car.caster.geometry = garage.get(car.design, car.variant, 2).trim
        }
        car.state = s
        car.player = player
        const px = finite(s.position?.x)
        const py = finite(s.position?.y)
        const pz = finite(s.position?.z)
        const distance = Math.hypot(px - cam.x, py - cam.y, pz - cam.z)
        car.distance = distance
        const lod = car.pickLod(distance, player)
        // the current level stays until the next one is complete
        if (car.lod < 0 || !car.preparing || garage.ready(car.design, car.variant, lod)) car.setLod(lod)
        // light reaching the car, smoothed so that tunnel portals fade
        const [sun, sky] = world.visibility ? world.visibility(px, py + 0.7, pz) : [1, 1]
        const k = dt > 0 && known ? 1 - Math.exp(-dt * 9) : 1
        car.sun += (sun - car.sun) * k
        car.sky += (sky - car.sky) * k
        car.uniforms.uAxVis.value.set(car.sun, car.sky)
        // dirt builds up with speed on dusty or wet ground
        const rate = (world.surface?.dirt ?? 0.004) * Math.min(Math.abs(finite(s.speed)) / 40, 1.4)
        car.dirt = clamp(car.dirt + rate * dt * (1 - car.dirt), 0, world.surface?.dirtMax ?? 0.6)
        if (path && (ctx.rows || ctx.roadMirror)) {
          const r = path.project(px, pz, rel)
          const here = path.at(r.s, spot)
          car.uniforms.uCarRow.value.set(r.s, r.lateral, r.y, ctx.rows ? (ctx.rows.share ? ctx.rows.share(r.s, r.lateral) : 1) : 0)
          car.uniforms.uCarDir.value.set(here.fx, here.fz, px, pz)
        }
        const lamps = clamp(Math.max(lighting.headlights, 1 - car.sky * 1.6), 0, 1)
        car.lamps = lamps
        car.update(state, s, dt, {
          time: frame.time,
          headlights: lamps,
          lightScale,
          player,
          cockpit: distance < 3 && inside(car, s, cam),
          roughness: world.surface?.roughness ?? 0.25
        })
        car.root.updateMatrixWorld(true)
        if (car.caster) {
          car.caster.matrix.copy(car.chassis.matrixWorld)
          car.caster.matrixWorldNeedsUpdate = true
          car.caster.visible = distance < shadows.range * 1.6
        }
        const a = car.anchors
        for (const key of ['head', 'tail']) {
          const out = car.world[key]
          out.length = 0
          for (const p of a[key]) for (const side of [1, -1]) out.push(v.set(p[0] * side, p[1], p[2]).applyMatrix4(car.chassis.matrixWorld).toArray())
        }
        car.world.exhaust = a.exhaust.map(p => v.set(p[0], p[1], p[2]).applyMatrix4(car.chassis.matrixWorld).toArray())
        // contact shadow follows the ground below the car
        if (index < MAX) {
          const ground = s.airborne ? (path?.surface(px, pz) ?? world.ground?.(px, pz) ?? py) : py
          const lift = Math.max(0, py - ground)
          matrix.copy(car.root.matrixWorld)
          if (s.airborne) {
            const cy = Math.cos(finite(s.yaw))
            const sy = Math.sin(finite(s.yaw))
            matrix.set(cy, 0, sy, px, 0, 1, 0, ground, -sy, 0, cy, pz, 0, 0, 0, 1)
          }
          contact.setMatrixAt(index, matrix)
          shade.setXYZW(index, car.design.width / 2, car.design.length / 2, 0.8 * Math.exp(-lift * 0.45) * smooth(0, 0.25, car.sky + 0.25), sat(lift * 0.6))
          index++
        }
      }
      contact.count = index
      contact.instanceMatrix.needsUpdate = true
      shade.needsUpdate = true
      fleet.beams(state)
      if (frame.count % 240 === 0) {
        const used = new Set()
        for (const car of order) {
          if (car.model) used.add(car.model)
          used.add(garage.get(car.design, car.variant, 2))
        }
        garage.trim(used)
      }
    },
    /** Fills the headlight uniforms: player first, then the closest cars with lights on. */
    beams() {
      const slots = ctx.headlights
      if (!slots) return
      const P = ctx.u.uAxHeadP.value
      const D = ctx.u.uAxHeadD.value
      const list = order.filter(c => c.lamps > 0.05).sort((a, b) => (b.player ? 1e6 : 0) - (a.player ? 1e6 : 0) + a.distance - b.distance)
      for (let i = 0; i < P.length; i++) {
        const car = i < slots ? list[i] : null
        if (!car || (!car.player && car.distance > 140)) {
          P[i].w = 0
          continue
        }
        const a = car.anchors.head[0] || [0.6, 0.65, -car.design.length / 2]
        v.set(0, a[1], a[2] - 0.05).applyMatrix4(car.chassis.matrixWorld)
        // low beam points slightly downwards
        d.set(0, -0.013, -1).transformDirection(car.chassis.matrixWorld)
        // lamps keep their strength, a bright surrounding outshines them unless a tunnel shades it
        const open = clamp((lighting.exposure / 5) ** 1.3, 0.1, 1)
        const power = lightScale * 2400 * car.lamps * (open + (0.5 - Math.min(open, 0.5)) * clamp(1 - car.sky * 1.6, 0, 1))
        P[i].set(v.x, v.y, v.z, power)
        D[i].set(d.x, d.y, d.z, Math.abs(a[0]))
      }
    },
    dispose() {
      for (const car of [...order]) remove(car)
      contact.dispose()
    }
  }
  return fleet
}
