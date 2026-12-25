import { createRaceCamera } from './camera.js'
import * as THREE from 'three'
import { createGraphics as fallback } from './fallback/index.js'

const modules = import.meta.glob('./graphics/index.js', { eager: true })
const art = modules['./graphics/index.js']
export const detailedGraphics = Boolean(art?.createGraphics)
export const qualityOptions = { auto: 'Adaptiv', low: 'Niedrig', high: 'Hoch', lite: 'Kompakt' }
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

export function createView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  const touch = navigator.maxTouchPoints > 0
  const camera = new THREE.PerspectiveCamera(56, 1, 0.12, 1800)
  let scene,
    graphics,
    rig,
    quality,
    factor = 1,
    elapsed = 0,
    frames = 0,
    yaw,
    style = 0
  function resize() {
    const cap = { high: 2, low: 0.85, auto: touch ? 1.15 : 1.5, lite: 0.72 }[quality]
    // Avoid allocating an intermediate full-resolution buffer on iPad rotation.
    const budget = touch && quality !== 'high' ? 1250000 : 2400000
    const scale = Math.min(devicePixelRatio, cap, Math.sqrt(budget / (innerWidth * innerHeight)))
    renderer.setDrawingBufferSize(innerWidth, innerHeight, scale * factor)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
  }
  let scheduled = false
  window.addEventListener('resize', () => {
    if (scheduled || !graphics) return
    scheduled = true
    requestAnimationFrame(() => {
      scheduled = false
      if (graphics) resize()
    })
  })
  function dispose() {
    graphics?.dispose()
    graphics = null
    rig = null
    scene = null
    renderer.renderLists.dispose()
    canvas.hidden = true
  }
  function show(state, settings) {
    dispose()
    quality = settings.quality
    factor = 1
    elapsed = frames = 0
    resize()
    canvas.hidden = false
    scene = new THREE.Scene()
    scene.background = new THREE.Color(0x101116)
    // The basic contract works on its own. Optional poses never own the camera.
    const active = quality === 'lite' ? null : art
    active?.setGraphicsQuality?.(quality)
    const motion = !reducedMotion.matches
    rig = active && createRaceCamera(state.cars[0].vehicleId, {
      shake: motion ? 0.65 : 0,
      cinematicStart: motion,
      cinematicJumps: motion,
    })
    camera.up.set(0, 1, 0)
    camera.near = 0.12
    style %= rig ? art.CAMERA_MODES.length : 2
    graphics = (active?.createGraphics ?? fallback)(THREE, scene)
    state.camera = camera
    yaw = state.cars[0].motionYaw
    draw(state, 0)
  }
  function draw(state, dt) {
    const car = state.cars[0]
    const { x, y, z } = car.position
    if (state.phase === 'menu') {
      const narrow = camera.aspect <= 1
      const a = reducedMotion.matches ? 0.7 : state.time * 0.17 + 0.7
      const d = narrow ? 8.8 / camera.aspect : Math.max(6.6, 13.8 / camera.aspect)
      camera.position.set(d * Math.sin(a), 1.75, -d * Math.cos(a))
      camera.lookAt(0, 0.74, 0)
      camera.fov = 38
      camera.setViewOffset(
        innerWidth,
        innerHeight,
        narrow ? 0 : -innerWidth * 0.21,
        narrow ? innerHeight * 0.22 : 0,
        innerWidth,
        innerHeight,
      )
    } else {
      if (camera.view?.enabled) camera.clearViewOffset()
      if (rig) {
        const pose = rig.update(state, dt, { mode: art.CAMERA_MODES[style], aspect: camera.aspect })
        camera.position.copy(pose.position)
        camera.up.copy(pose.up)
        camera.lookAt(pose.target.x, pose.target.y, pose.target.z)
        camera.fov = pose.fov
        camera.near = pose.near
      } else {
        const chase = style === 0
        const target = car.motionYaw
        yaw += Math.atan2(Math.sin(target - yaw), Math.cos(target - yaw)) * (dt ? 1 - Math.exp(-dt * 9) : 1)
        const dx = Math.sin(yaw),
          dz = Math.cos(yaw)
        const d = chase ? 6.6 : 9.5
        const tilt = car.airborne
          ? 0.4 * Math.atan2(car.vy, Math.max(10, car.speed))
          : THREE.MathUtils.clamp(car.pitch, -0.23, 0.33)
        camera.position.set(x + dx * d, y + (chase ? 2.8 : 4.7) - tilt * d, z + dz * d)
        camera.lookAt(x - dx * 9, y + 0.88 + tilt * 7, z - dz * 9)
        const fov = 55 + Math.abs(car.speed) * 0.12 + (car.boosting ? 7 : 0) + (camera.aspect < 1 ? 14 : 0)
        camera.fov += (fov - camera.fov) * (dt ? 1 - Math.exp(-dt * 6) : 1)
      }
      if (quality === 'auto' && dt > 0) {
        elapsed += dt
        frames++
        if (elapsed > 3) {
          if (frames / elapsed < 43 && factor > 0.62) {
            factor *= 0.84
            resize()
          }
          frames = elapsed = 0
        }
      }
    }
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    graphics.update(state, dt)
    renderer.render(scene, camera)
  }
  return {
    show,
    draw,
    dispose,
    toggle: () => {
      style = (style + 1) % (rig ? art.CAMERA_MODES.length : 2)
    },
  }
}
