// Ties one session together. The scenery is chosen and built on the first update because
// the factory of the contract receives no state. Worlds of finished sessions are parked
// without any GPU memory, so restarting a race does not generate the scenery again.
import { finite } from './math.js'
import { createContext } from './context.js'
import { createQuality } from './quality.js'
import { createShadows } from './shadows.js'
import { createPath } from '../track/path.js'
import { resolveLighting } from '../sky/presets.js'
import { createSky } from '../sky/sky.js'
import { createHall } from '../sky/hall.js'
import { resolveTheme } from '../worlds/registry.js'
import { createFleet } from '../vehicles/fleet.js'
import { createEffects } from '../fx/effects.js'

/** One showroom and one course stay in memory (plain arrays, no GPU resources). */
const parked = { studio: null, course: null }
const discard = slot => {
  const old = parked[slot]
  parked[slot] = null
  if (!old) return
  old.world.dispose?.()
  old.ctx.dispose()
}
/** Drops parked worlds, for example when memory gets tight. */
export function releaseParked() {
  discard('studio')
  discard('course')
}

export function createView(THREE, scene, options = {}) {
  const frame = { time: 0, dt: 0, count: 0, camera: null, focus: new THREE.Vector3() }
  let ctx = null
  let live = null
  let ended = false

  function build(state, theme, quality, weather) {
    ctx = createContext(THREE, scene, { quality })
    const path = createPath(state.track)
    const lighting = resolveLighting(weather, theme, path.yaw[0])
    // decided before any material is compiled, the beam count is part of the shaders
    const dark = lighting.headlights > 0.05
    ctx.headlights = theme.studio ? 0 : dark ? ctx.quality.tier.headlights : theme.tunnels?.(path) ? 1 : 0
    const sky = theme.hall ? createHall(ctx, lighting, theme.hall) : createSky(ctx, lighting, theme)
    const shadows = lighting.shadow > 0.02 ? createShadows(ctx) : null
    shadows?.setStrength(lighting.shadow)
    // without a shadow map no material may declare its sampler
    if (!shadows) ctx.shadowTaps = 0
    live = { ctx, path, theme, lighting, sky, shadows }
    live.world = theme.build({ ctx, path, state, lighting, sky, shadows, theme })
    sky.environment?.(live.world.horizon?.(sky))
    if (theme.studio) ctx.roadMirror = false
    else {
      const { uAxRoadA, uAxRoadC, uAxRoadS, uAxUp, uAxSunCol } = ctx.u
      const albedo = lighting.roadAlbedo
      uAxRoadA.value.set(path.half, path.half - 0.35, 0.08, 1)
      uAxRoadC.value.copy(uAxUp.value).multiply({ x: albedo[0], y: albedo[1], z: albedo[2] })
      uAxRoadS.value.copy(uAxSunCol.value).multiply({ x: albedo[0], y: albedo[1], z: albedo[2] }).multiplyScalar(Math.max(lighting.sunDir[1], 0) / Math.PI)
    }
  }

  function start(state) {
    const quality = createQuality(options.quality)
    const theme = resolveTheme(state, options.theme)
    const weather = options.weather || state.weather
    const slot = theme.studio ? 'studio' : 'course'
    const key = [quality.name, theme.id, state.mode, JSON.stringify(weather), theme.studio ? '' : JSON.stringify(state.track)].join('|')
    const old = parked[slot]
    if (old && old.key === key && old.ctx.THREE === THREE && !options.fresh) {
      parked[slot] = null
      live = old
      ctx = live.ctx
      ctx.attach(scene)
      live.sky.attach(scene)
      live.shadows?.attach(scene)
    } else {
      // the parked world of another course would only cost memory while a new one is built
      if (old) discard(slot)
      build(state, theme, quality, weather)
      live.key = key
      live.slot = slot
    }
    // cars and effects belong to this session alone
    live.session = ctx.fork('session')
    live.fleet = createFleet(live.session, live)
    live.fx = createEffects(live.session, live)
  }

  return {
    frame,
    get ctx() {
      return ctx
    },
    get live() {
      return live
    },
    update(state, dt = 0) {
      if (ended || !state) return
      dt = Math.min(Math.max(finite(dt), 0), 0.1)
      if (!live) start(state)
      const { world, fleet, sky, shadows, fx } = live
      frame.dt = dt
      frame.count++
      // the studio keeps moving while the simulation clock stands still
      frame.time = finite(state.time)
      frame.camera = state.camera
      frame.state = state
      ctx.u.uAxTime.value = frame.time % 3600
      if (ctx.pending) ctx.runJobs(frame.count === 1 ? 0 : state.phase === 'racing' ? 5 : 12)
      ctx.quality.tick(dt)
      sky.update(frame.time)
      fleet.update(state, dt, frame)
      const hero = fleet.player?.root.position ?? state.camera.position
      frame.focus.copy(hero)
      world.update?.(frame, fleet)
      world.after?.(fleet)
      fx?.update(frame, fleet)
      if (shadows) {
        // shift the window ahead so that distant shadows cover what the camera sees
        const e = state.camera.matrixWorld.elements
        const k = shadows.range * 0.45
        const l = Math.hypot(e[8], e[10]) || 1
        shadows.update(hero.x, hero.y, hero.z, (-e[8] / l) * k, (-e[10] / l) * k)
      }
    },
    /** Completes all streaming work at once (tests and screenshots). */
    finish() {
      while (ctx?.pending) ctx.runJobs(1000)
    },
    dispose() {
      if (ended) return
      ended = true
      if (!live) return
      live.fx?.dispose?.()
      live.fleet.dispose()
      live.session.dispose()
      live.shadows?.detach()
      live.sky.detach()
      ctx.release()
      discard(live.slot)
      live.session = live.fleet = live.fx = null
      parked[live.slot] = live
      live = ctx = null
    }
  }
}
