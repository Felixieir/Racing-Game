// APEX graphics module. createGraphics implements CONTRACT.md exactly; the further exports
// are optional helpers described in PROGRESS.md.
import { createView } from './core/view.js'

export function createGraphics(THREE, scene) {
  const view = createView(THREE, scene)
  return {
    update(state, dt) {
      view.update(state, dt)
    },
    dispose() {
      view.dispose()
    }
  }
}

export { getGraphicsQuality, setGraphicsQuality } from './core/quality.js'
export { CAMERA_MODES, createCameraRig } from './cameras/rig.js'
export { TRACK_BLUEPRINTS } from './track/blueprints.js'
