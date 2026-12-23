import * as THREE from 'three'
import { createGraphics as fallback } from './fallback/index.js'

const modules = import.meta.glob('./graphics/index.js', { eager: true })
const createGraphics = modules['./graphics/index.js']?.createGraphics ?? fallback

export function createView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  const camera = new THREE.PerspectiveCamera(56, 1, 0.12, 1800)
  let scene,
    graphics,
    quality,
    factor = 1,
    elapsed = 0,
    frames = 0,
    yaw,
    style = 0
  function resize() {
    const cap = quality === 'high' ? 2 : quality === 'low' ? 0.85 : 1.5
    renderer.setPixelRatio(
      Math.min(devicePixelRatio, cap, Math.sqrt(2400000 / (innerWidth * innerHeight))) * factor,
    )
    renderer.setSize(innerWidth, innerHeight, false)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
  }
  window.addEventListener('resize', resize)
  function dispose() {
    graphics?.dispose()
    graphics = null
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
    graphics = createGraphics(THREE, scene)
    state.camera = camera
    yaw = state.cars[0].motionYaw
    draw(state, 0)
  }
  function draw(state, dt) {
    const car = state.cars[0]
    const { x, y, z } = car.position
    if (state.phase === 'menu') {
      const narrow = camera.aspect <= 1
      const a = state.time * 0.17 + 0.7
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
    graphics.update(state, dt)
    renderer.render(scene, camera)
  }
  return {
    show,
    draw,
    dispose,
    toggle: () => {
      style = 1 - style
    },
  }
}
