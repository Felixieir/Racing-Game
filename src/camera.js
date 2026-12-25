import { Euler, Vector3 } from 'three'
import { createCameraRig } from './graphics/index.js'
import { resolveDesign } from './graphics/vehicles/designs.js'

// Some angular bodies (TENEBRA) define the hood as a function instead of
// interpolation knots. The graphics rig currently assumes knots for all views.
export function createRaceCamera(vehicleId, options) {
  const design = resolveDesign(vehicleId)
  if (typeof design.center !== 'function') return createCameraRig(options)

  const z = -design.wheelbase / 2 + 0.55
  const hood = [0, design.center(z) + 0.2, z]
  const { seatX, floor, seatZ } = design.interior
  const eye = [seatX, floor + 0.8, seatZ + 0.05]
  const rotation = new Euler(0, 0, 0, 'YXZ')
  const position = new Vector3(), target = new Vector3(), up = new Vector3()
  return {
    update(state, dt, {mode, aspect}) {
      const car = state.cars[0]
      const mounted = mode === 'cockpit' || mode === 'hood'
      if (mounted) {
        rotation.set(car.pitch, car.yaw, car.roll, 'YXZ')
        position.set(...(mode === 'hood' ? hood : eye))
        target.copy(position).add({x:0, y:-0.65, z:-12})
      } else {
        rotation.set(Math.max(-0.2,Math.min(0.26,car.pitch)), car.motionYaw, 0, 'YXZ')
        if (mode === 'near') position.set(0,1.8,4.9)
        else position.set(0,2.7,6.6)
        target.set(0,1,-8)
      }
      position.applyEuler(rotation).add(car.position)
      target.applyEuler(rotation).add(car.position)
      up.set(0,1,0).applyEuler(rotation)
      const fov = (mounted ? 68 : 57) + Math.abs(car.speed)*0.1 + (aspect<1 ? 14 : 0)
      return { position, target, up, fov, near:mounted ? 0.05 : 0.12 }
    },
  }
}
