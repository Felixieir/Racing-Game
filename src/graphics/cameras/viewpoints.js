// Places inside and on top of a vehicle from which a camera can look, derived from the
// design data without building any geometry.
import { curve } from '../core/math.js'
import { resolveDesign } from '../vehicles/designs.js'

const cache = new Map()

/** { eye, hood, length, width, height } in vehicle coordinates (front -z, right +x). */
export function viewpoints(vehicleId) {
  const d = resolveDesign(vehicleId)
  let hit = cache.get(d)
  if (!hit) {
    const it = d.interior || {}
    const front = -d.wheelbase / 2
    const z = front + 0.55
    // TENEBRA uses a piecewise linear function instead of spline knots.
    const center = typeof d.center === 'function' ? d.center : curve(d.center)
    hit = {
      eye: [it.seatX ?? -0.36, (it.floor ?? 0.185) + 0.8, (it.seatZ ?? 0.32) + 0.05],
      hood: [0, center(z) + 0.2, z],
      length: d.length,
      width: d.width,
      height: d.height
    }
    cache.set(d, hit)
  }
  return hit
}
