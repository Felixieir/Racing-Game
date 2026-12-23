// Interactive test drive. Uses only the public interface of index.js together with a small
// arcade simulation, so the graphics can be judged without the game. Every setting is also a
// query parameter: index.html?track=ridge&weather=night&car=apex-16&auto=1&cars=5
import * as THREE from 'three'
import { CAMERA_MODES, createCameraRig, createGraphics, setGraphicsQuality } from '../index.js'
import { createPath } from '../track/path.js'
import { TEST_TRACKS } from './fixtures/tracks.js'

const NAMES = ['AERA R1', 'VICO 16', 'TORN 4', 'LYNX S', 'VOLTAR 8', 'ORSA HF', 'KAIRO S2', 'VICO R', 'ONDA RT', 'LYNX CS', 'MORO 6', 'AXIOM GT', 'TORN RS', 'HALO K', 'BASALT V8', 'KAIRO GT', 'VANTA 4S', 'VOLTAR V10', 'AERA R7', 'SENDA X', 'TESSERA', 'SIROCCO 9', 'HALO ZERO', 'TENEBRA', 'AERA RX']
const COLORS = ['#e52535', '#eed138', '#3958c6', '#f4812f', '#7255c6', '#38b693', '#e8e4de', '#beea3c', '#2da2ef', '#ce3039', '#c2b9ae', '#5d6381', '#f39e25', '#ee5d8a', '#276759', '#fbb439', '#a73662', '#618acc', '#fc5237', '#dedfdf', '#9d4eca', '#34c9d4', '#e8eb84', '#393947', '#b70625']
const id = i => 'apex-' + String(i + 1).padStart(2, '0')

const query = new URLSearchParams(location.search)
const touch = navigator.maxTouchPoints > 1
const opt = {
  track: 'ridge', weather: 'clear', rain: 0, fog: 0.2, quality: 'auto', phase: 'racing', car: 'apex-01', color: '', rims: 0, spoiler: 0,
  damage: 0, cars: 3, camera: 'chase', auto: touch ? 1 : 0
}
for (const k of Object.keys(opt)) if (query.has(k)) opt[k] = typeof opt[k] === 'number' ? +query.get(k) : query.get(k)
if (opt.weather === 'rain' && !query.has('rain')) opt.rain = 1

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
document.body.prepend(renderer.domElement)
const camera = new THREE.PerspectiveCamera(57, 1, 0.12, 1800)
let scene
let graphics
let rig
let path
let state
let hero
let rivals = []
let orbit = null
let firstMs = 0

function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(2400000 / (innerWidth * innerHeight))))
  renderer.setSize(innerWidth, innerHeight)
  camera.aspect = innerWidth / innerHeight
}
addEventListener('resize', resize)
resize()

const entry = (key, vehicleId, color) => ({
  id: key, vehicleId, position: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, roll: 0, speed: 0, steer: 0, rpm: 900, gear: 1, brake: 0, drift: 0, damage: 0, nitro: 1,
  boosting: false, airborne: false, color, rims: 0, spoiler: 0
})

function restart() {
  graphics?.dispose()
  setGraphicsQuality(opt.quality)
  const track = TEST_TRACKS[opt.track]()
  path = createPath(track)
  scene = new THREE.Scene()
  graphics = createGraphics(THREE, scene)
  rig = createCameraRig()
  state = {
    phase: opt.phase, time: 0, mode: track.ramps.length ? 'jump' : track.closed ? 'circuit' : opt.track.includes('drag') ? 'drag' : 'sprint', playerId: 'player', camera,
    weather: { preset: opt.weather, rain: +opt.rain, fog: +opt.fog }, track, cars: [], collisions: []
  }
  const start = path.closed ? path.length - 8 : 6
  hero = { car: entry('player', opt.car, ''), v: 0, slip: 0, vy: 0, y: 0, steer: 0, s: start, stuck: 0 }
  const p = path.at(start)
  hero.car.position = { x: p.x + p.rx * 3, y: p.y, z: p.z + p.rz * 3 }
  hero.car.yaw = p.yaw
  rivals = Array.from({ length: +opt.cars }, (_, i) => ({ car: entry('ai' + (i + 1), id((i * 7 + 3) % 25), COLORS[(i * 7 + 3) % 25]), s: start - 9 * (i + 1) * (path.closed ? 1 : -1), lat: i % 2 ? 3 : -3, v: 0, top: 0.8 + (i % 5) * 0.05 }))
  sync()
  const t = performance.now()
  step(0)
  firstMs = performance.now() - t
}

/** Live settings that need no new scene. */
function sync() {
  const c = hero.car
  c.vehicleId = opt.car
  c.color = opt.color || COLORS[+opt.car.slice(5) - 1] || '#e52535'
  c.rims = +opt.rims
  c.spoiler = +opt.spoiler
  c.damage = +opt.damage
  if (fields.color) fields.color.value = c.color
}

// --- input ------------------------------------------------------------------------------------
const keys = new Set()
const pads = { steer: 0, gas: 0, brake: 0 }
addEventListener('keydown', e => {
  if (e.target.closest?.('#panel') && e.target.tagName !== 'BUTTON') return
  keys.add(e.code)
  if (e.code === 'KeyC') set('camera', CAMERA_MODES[(CAMERA_MODES.indexOf(opt.camera) + 1) % CAMERA_MODES.length])
  if (e.code === 'KeyR') restart()
  if (e.code === 'KeyH') document.body.classList.toggle('shot')
  if (/Arrow|Space/.test(e.code)) e.preventDefault()
})
addEventListener('keyup', e => keys.delete(e.code))
const canvas = renderer.domElement
canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId)
  if (e.pointerType === 'mouse') orbit = { x: e.clientX, y: e.clientY, a: orbit?.a ?? 0.6, e: orbit?.e ?? 0.2, held: true }
  else if (e.clientX < innerWidth / 2) pads.from = { id: e.pointerId, x: e.clientX }
  else pads.pedal = { id: e.pointerId }
  if (pads.pedal?.id === e.pointerId) pads[e.clientY > innerHeight * 0.45 ? 'gas' : 'brake'] = 1
})
canvas.addEventListener('pointermove', e => {
  if (orbit?.held) {
    orbit.a -= (e.clientX - orbit.x) * 0.008
    orbit.e = Math.min(1.4, Math.max(-0.05, orbit.e + (e.clientY - orbit.y) * 0.006))
    orbit.x = e.clientX
    orbit.y = e.clientY
  }
  if (pads.from?.id === e.pointerId) pads.steer = Math.max(-1, Math.min(1, (e.clientX - pads.from.x) / 70))
})
const release = e => {
  if (e.pointerType === 'mouse' && orbit) orbit = null
  if (pads.from?.id === e.pointerId) Object.assign(pads, { from: null, steer: 0 })
  if (pads.pedal?.id === e.pointerId) Object.assign(pads, { pedal: null, gas: 0, brake: 0 })
}
canvas.addEventListener('pointerup', release)
canvas.addEventListener('pointercancel', release)

// --- simulation -------------------------------------------------------------------------------
const at = {}
const rel = {}
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
/** Speed that the bends ahead allow. */
const pace = (s, v, grip = 11) => {
  let top = 95
  for (let d = 5; d < 20 + v * 1.7; d += 9) {
    const k = Math.abs(path.bend(s + d, 18))
    top = Math.min(top, Math.sqrt(grip / Math.max(k, 1e-4) + 2 * 11 * Math.max(0, d - 12)))
  }
  return top
}

function drive(dt) {
  const c = hero.car
  const go = state.phase === 'racing'
  let gas = keys.has('ArrowUp') || keys.has('KeyW') ? 1 : pads.gas
  let brake = keys.has('ArrowDown') || keys.has('KeyS') ? 1 : pads.brake
  let steer = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0) || pads.steer
  const hand = keys.has('Space')
  path.project(c.position.x, c.position.z, rel)
  hero.s = rel.s
  if (+opt.auto) {
    const q = path.at(rel.s + 9 + hero.v * 0.42, at)
    const aim = Math.atan2(-(q.x - c.position.x), -(q.z - c.position.z))
    steer = Math.max(-1, Math.min(1, -wrap(aim - c.yaw) * 2.6))
    const top = path.closed || rel.s < path.length - 160 ? pace(rel.s, hero.v) : 0
    gas = hero.v < top ? 1 : 0
    brake = hero.v > top + 2 ? Math.min(1, (hero.v - top) / 9) : 0
  }
  const boost = go && (keys.has('ShiftLeft') || keys.has('ShiftRight') || (+opt.auto && hero.v > 40 && Math.floor(state.time / 9) % 3 === 1)) && c.nitro > 0.02 && gas > 0
  if (!go) gas = brake = 0
  hero.steer += (steer - hero.steer) * Math.min(1, dt * 9)
  const air = c.airborne
  const v = hero.v
  if (!air) {
    hero.v += (gas * Math.max(0, 11.5 - v * 0.105) + (boost ? 11 : 0) - brake * 17 - Math.sign(v) * (0.35 + v * v * 0.0009) - (hand ? 7 : 0)) * dt
    if (brake && hero.v < 0.3 && v < 0.5) hero.v = Math.max(hero.v, -6)
    if (!gas && !brake && Math.abs(hero.v) < 0.2) hero.v = 0
    const rate = (hero.steer * Math.min(1, Math.abs(v) / 7) * 1.75) / (1 + Math.abs(v) * 0.022)
    c.yaw -= rate * dt * Math.sign(v || 1)
    const want = hand ? 2.4 : 9 - Math.min(5, Math.abs(hero.slip) * 6)
    hero.slip += rate * dt * (hand ? 1 : 0.55)
    hero.slip *= Math.exp(-dt * want * 0.55)
  }
  const course = c.yaw + hero.slip
  c.position.x -= Math.sin(course) * hero.v * dt
  c.position.z -= Math.cos(course) * hero.v * dt
  path.project(c.position.x, c.position.z, rel)
  const limit = path.half - 1.05
  if (Math.abs(rel.lateral) > limit) {
    const over = Math.sign(rel.lateral) * (Math.abs(rel.lateral) - limit)
    const p = path.at(rel.s, at)
    c.position.x -= p.rx * over
    c.position.z -= p.rz * over
    const angle = wrap(course - p.yaw)
    const force = Math.abs(Math.sin(angle)) * Math.abs(hero.v)
    if (force > 1.5) {
      state.collisions.push({ id: 'player', other: 'wall', position: { x: c.position.x + p.rx * Math.sign(over), y: c.position.y + 0.5, z: c.position.z + p.rz * Math.sign(over) }, intensity: Math.min(1, force / 18) })
      hero.v *= 1 - Math.min(0.5, force * 0.015)
    }
    c.yaw = p.yaw + wrap(c.yaw - p.yaw) * (1 - Math.min(1, dt * 7))
  }
  if (!path.closed && rel.s > path.length - 4) hero.v = 0
  // vertical motion: the car leaves the ground when the road drops away faster than gravity
  const p = path.at(rel.s, at)
  const ground = p.y + p.ramp
  if (air) {
    hero.vy -= 9.81 * dt
    hero.y += hero.vy * dt
    c.pitch += (Math.atan2(hero.vy, Math.max(10, hero.v)) * 0.6 - c.pitch) * Math.min(1, dt * 2)
    if (hero.y <= ground) {
      if (hero.vy < -3) state.collisions.push({ id: 'player', other: 'ground', position: { x: c.position.x, y: ground, z: c.position.z }, intensity: Math.min(1, -hero.vy / 16) })
      hero.y = ground
      c.airborne = false
      hero.vy = 0
    }
  } else {
    const rise = (ground - hero.y) / dt
    if (hero.y - ground > 0.12 + Math.abs(hero.v) * dt * 0.12) {
      c.airborne = true
      hero.y += hero.vy * dt
    } else {
      hero.vy = rise
      hero.y = ground
      const q = path.at(rel.s + 1.5, {})
      const slope = Math.atan((q.y + q.ramp - ground) / 1.5) * Math.cos(wrap(c.yaw - p.yaw))
      c.pitch += ((q.ramp < p.ramp ? Math.atan(p.slope) + c.pitch : slope) - c.pitch) * Math.min(1, dt * 12)
    }
  }
  c.position.y = hero.y
  c.roll = 0
  c.speed = hero.v
  c.steer = hero.steer
  c.brake = brake || (hand ? 0.5 : 0)
  c.drift = Math.min(1, Math.abs(hero.slip) * 2.6) * (Math.abs(v) > 6 ? 1 : 0)
  c.boosting = !!boost
  c.nitro = Math.max(0, Math.min(1, c.nitro + (boost ? -0.28 : 0.06) * dt))
  const gears = [0, 14, 25, 38, 53, 70, 200]
  c.gear = Math.max(1, gears.findIndex(g => Math.abs(v) < g))
  const low = gears[c.gear - 1]
  c.rpm = 1000 + (gas ? 900 : 0) + ((Math.abs(v) - low * 0.55) / (gears[Math.min(c.gear, 5)] - low * 0.55)) * 5800
}

function follow(r, dt) {
  const top = pace(r.s, r.v, 10) * r.top
  const go = state.phase === 'racing'
  r.v += (go ? Math.max(-14, Math.min(9, (top - r.v) * 1.5)) : -r.v) * dt
  r.s += r.v * dt
  if (!path.closed) r.s = Math.min(r.s, path.length - 3)
  const p = path.at(r.s, at)
  const c = r.car
  const look = path.bend(r.s + 6, 16)
  c.position = { x: p.x + p.rx * r.lat, y: p.y + p.ramp, z: p.z + p.rz * r.lat }
  c.yaw = p.yaw
  c.pitch = Math.atan(p.slope)
  c.speed = r.v
  c.steer = Math.max(-1, Math.min(1, -look * 14))
  c.brake = r.v > top + 1 ? 0.6 : 0
  c.rpm = 2500 + ((r.v * 210) % 4800)
  c.gear = 1 + Math.floor(r.v / 14)
}

function step(dt) {
  state.collisions = []
  if (dt > 0 && state.phase !== 'paused') {
    state.time += dt
    drive(dt)
    for (const r of rivals) follow(r, dt)
  } else for (const r of rivals) follow(r, 0)
  if (dt === 0) hero.y = hero.car.position.y
  state.cars = [hero.car, ...rivals.map(r => r.car)]
  if (state.phase === 'menu') {
    state.cars = [hero.car]
    Object.assign(hero.car, { position: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, speed: 0, rpm: 900 })
  }
  const pose = rig.update(state, dt, { mode: keys.has('KeyB') ? 'rear' : opt.camera, aspect: camera.aspect })
  camera.position.copy(pose.position)
  camera.up.copy(pose.up)
  camera.fov = pose.fov
  camera.near = pose.near
  const p = hero.car.position
  if (orbit) {
    const r = 7
    camera.position.set(p.x + Math.sin(orbit.a) * Math.cos(orbit.e) * r, p.y + 0.7 + Math.sin(orbit.e) * r, p.z + Math.cos(orbit.a) * Math.cos(orbit.e) * r)
    camera.up.set(0, 1, 0)
    camera.lookAt(p.x, p.y + 0.7, p.z)
  } else camera.lookAt(pose.target.x, pose.target.y, pose.target.z)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  const t = performance.now()
  graphics.update(state, dt)
  const u = performance.now() - t
  renderer.render(scene, camera)
  return u
}

// --- panel ------------------------------------------------------------------------------------
const panel = document.getElementById('panel')
const fields = {}
const rebuild = new Set(['track', 'weather', 'rain', 'fog', 'quality', 'cars', 'phase'])
function set(key, value) {
  opt[key] = value
  if (fields[key]) fields[key].value = value
  if (key === 'weather' && fields.rain) {
    opt.rain = value === 'rain' ? 1 : 0
    fields.rain.value = opt.rain
  }
  if (rebuild.has(key)) restart()
  else sync()
}
const field = (key, text, input) => {
  const label = document.createElement('label')
  label.append(text, input)
  input.value = opt[key]
  input.addEventListener('change', () => set(key, input.value))
  fields[key] = input
  panel.append(label)
}
const choice = list => {
  const s = document.createElement('select')
  for (const o of list) s.append(new Option(...(Array.isArray(o) ? o : [o, o])))
  return s
}
const range = (min, max, step) => Object.assign(document.createElement('input'), { type: 'range', min, max, step })
panel.innerHTML = '<h1>APEX GRAFIKLABOR</h1>'
field('track', 'Strecke', choice(Object.keys(TEST_TRACKS)))
field('weather', 'Wetter', choice([['Klar', 'clear'], ['Sonnenuntergang', 'sunset'], ['Nacht', 'night'], ['Regen', 'rain']]))
field('rain', 'Regen', range(0, 1, 0.05))
field('fog', 'Nebel', range(0, 1, 0.05))
field('quality', 'Qualität', choice(['auto', 'low', 'medium', 'high', 'ultra']))
field('phase', 'Phase', choice(['racing', 'countdown', 'menu', 'paused', 'results']))
field('car', 'Fahrzeug', choice(NAMES.map((n, i) => [`${id(i).slice(5)} ${n}`, id(i)])))
field('color', 'Lack', Object.assign(document.createElement('input'), { type: 'color' }))
fields.color.value = opt.color || COLORS[0]
field('rims', 'Felgen', choice([0, 1, 2]))
field('spoiler', 'Spoiler', choice([0, 1, 2]))
field('damage', 'Schaden', range(0, 1, 0.05))
field('cars', 'Gegner', range(0, 9, 1))
field('camera', 'Kamera', choice([...CAMERA_MODES, 'rear', 'garage']))
field('auto', 'Fahren', choice([['selbst', 0], ['Autopilot', 1]]))
const stats = document.createElement('div')
stats.id = 'stats'
panel.append(stats)

let last = 0
let frames = 0
let since = 0
let cpu = 0
function loop(now) {
  if (!lab.running) return
  requestAnimationFrame(loop)
  const dt = last ? Math.min((now - last) / 1000, 0.1) : 0
  last = now
  cpu += step(dt)
  frames++
  if (now - since > 500) {
    const i = renderer.info
    stats.textContent = `${((frames * 1000) / (now - since)).toFixed(0)} Bilder/s · update ${(cpu / frames).toFixed(1)} ms
${i.render.calls} Zeichenaufrufe · ${(i.render.triangles / 1000).toFixed(0)}k Dreiecke
${i.memory.geometries} Geometrien · ${i.memory.textures} Texturen
Start ${firstMs.toFixed(0)} ms · ${(hero.v * 3.6).toFixed(0)} km/h`
    frames = 0
    cpu = 0
    since = now
  }
}
/** Handle for automated tests: stop the loop, then call step(dt) at will. */
export const lab = { opt, set, restart, step, renderer, running: !query.has('hold'), get state() { return state }, get scene() { return scene }, get graphics() { return graphics }, get firstMs() { return firstMs } }
window.lab = lab
restart()
requestAnimationFrame(loop)
window.__ready = true
