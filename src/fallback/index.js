import { vehicle, lightbox } from './car.js'
import { world } from './world.js'
import { effects } from './effects.js'
import { release } from './batch.js'
import { studio, reflect } from './studio.js'

export function createGraphics(T, scene) {
  const root = new T.Group(),
    cars = new Map()
  scene.add(root)
  const previousFog = scene.fog
  let ready = false,
    envMap,
    animate,
    lights

  function remove(model) {
    model.reflection?.remove()
    release(model.body)
  }
  return {
    update(state, dt = 0) {
      if (!ready) {
        envMap = lightbox(T, state.phase === 'menu')
        const stage = state.phase === 'menu' ? studio(T, root) : world(T, scene, root, state)
        const { keyColor, fillColor } = stage
        lights = stage.lights
        if (state.phase !== 'menu') animate = effects(T, root, state.weather)
        const key = new T.DirectionalLight(keyColor, 2.65)
        key.position.set(-5, 9, -7)
        const rim = new T.DirectionalLight(0xffe6dc, 1.22)
        rim.position.set(6, 2, 4)
        root.add(key, rim, new T.HemisphereLight(0xe4f0ff, fillColor, 1.61))
        ready = true
      }
      animate?.(state, dt)
      for (const [id, model] of cars)
        if (!state.cars.some((car) => car.id === id)) {
          remove(model)
          cars.delete(id)
        }
      for (const car of state.cars) {
        const { id, vehicleId, color, rims, spoiler } = car
        let model = cars.get(id)
        if (
          !model ||
          model.vehicleId !== vehicleId ||
          model.color !== color ||
          model.rims !== rims ||
          model.spoiler !== spoiler
        ) {
          if (model) remove(model)
          model = { ...vehicle(T, root, car, envMap), vehicleId, color, rims, spoiler }
          if (state.phase === 'menu') model.reflection = reflect(T, root, model.body)
          cars.set(id, model)
        }
        if (car.id === state.playerId) lights?.(car)
        model.update(car, state.time, dt)
        model.reflection?.sync()
      }
    },
    dispose() {
      for (const model of cars.values()) model.reflection?.remove()
      release(root)
      envMap?.dispose()
      cars.clear()
      scene.fog = previousFog
    },
  }
}
