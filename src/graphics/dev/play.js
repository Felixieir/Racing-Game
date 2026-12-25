// Renders single frames of the complete module exactly as the game does: contract state in,
// createGraphics().update, renderer.render. Every option is a query parameter.
import * as THREE from 'three'
import { createView } from '../core/view.js'
import { createPath } from '../track/path.js'
import { TEST_TRACKS } from './fixtures/tracks.js'
import { createCameraRig } from '../cameras/rig.js'

// views=s=30;orbit=20|s=500 renders several camera set-ups of one scene into a contact sheet.
const base = new URLSearchParams(location.search)
const views = base.has('views') ? base.get('views').split('|') : ['']
let q = base
const num = (k, d) => (q.has(k) ? +q.get(k) : d)
const use = view => {
  q = new URLSearchParams(base)
  for (const pair of view.split(';')) {
    const [k, v = ''] = pair.split('=')
    if (k) q.set(k, v)
  }
}
use(views[0])
const columns = views.length > 1 ? num('cols', 2) : 1
const W = Math.floor(innerWidth / columns)
const H = Math.floor(innerHeight / Math.ceil(views.length / columns))
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.setPixelRatio(devicePixelRatio)
renderer.setSize(W, H)
document.body.append(renderer.domElement)
const scene = new THREE.Scene()
const track = (TEST_TRACKS[q.get('track') || 'ridge'] || TEST_TRACKS.ridge)()
const path = createPath(track)
const camera = new THREE.PerspectiveCamera(num('fov', 60), W / H, 0.1, num('far', 2000))
const place = (s, lateral) => {
  const p = path.at(s)
  const slope = p.slope + (p.ramp > 0 ? track.ramps[0].height / (track.ramps[0].end - track.ramps[0].start) : 0)
  return { position: { x: p.x + p.rx * lateral, y: p.y + p.ramp, z: p.z + p.rz * lateral }, yaw: p.yaw, pitch: Math.atan(slope), roll: 0 }
}
const car = (id, vehicleId, s, lateral, color, extra = {}) => ({
  id, vehicleId, ...place(s, lateral), speed: num('speed', 45), steer: num('steer', 0), rpm: num('rpm', 5200), gear: 4, brake: num('brake', 0), drift: num('drift', 0), damage: num('damage', 0), nitro: 1,
  boosting: q.has('boost'), airborne: false, color, rims: num('rims', 0), spoiler: num('spoiler', 0), ...extra
})
const menu = q.get('phase') === 'menu'
const state = {
  phase: q.get('phase') || 'racing',
  time: num('time', 12),
  mode: q.get('mode') || 'circuit',
  playerId: 'player',
  camera,
  weather: { preset: q.get('weather') || 'clear', rain: num('rain', q.get('weather') === 'rain' ? 1 : 0), fog: num('fog', 0.2) },
  track,
  cars: [],
  collisions: []
}
const colors = ['#29bcdd', '#ffb018', '#f8f6f1', '#a862fc']
let hero
function pose() {
  const s0 = num('s', 30)
  state.cars = [car('player', q.get('car') || 'apex-01', s0, num('lateral', 1.5), '#' + (q.get('color') || 'e52535'))]
  for (let i = 0; i < num('cars', 0); i++) state.cars.push(car('ai' + (i + 1), 'apex-' + String(((i * 5 + 1) % 25) + 1).padStart(2, '0'), s0 + 12 + i * 9, i % 2 ? 3.2 : -2.6, colors[i % 4]))
  // field: the starting grid of the game, front row at -5 m on circuits and at 24 m on sprints
  if (q.has('field')) {
    const line = +q.get('field') || (track.closed ? -5 : 24)
    ;[[line - 7, 2], [line, -2], [line, 2], [line - 7, -2], [line - 14, 2]].forEach(([s, x], i) => {
      const id = i ? 'ai' + i : 'player'
      state.cars[i] = { ...car(id, i ? 'apex-' + String(i * 5 + 1).padStart(2, '0') : q.get('car') || 'apex-01', track.closed ? s + track.length : s, x, i ? colors[i - 1] : '#' + (q.get('color') || 'e52535')), speed: 0 }
    })
  }
  hero = state.cars[0]
  if (menu) Object.assign(hero, { position: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, speed: 0, rpm: 900 })
  camera.fov = num('fov', 60)
  camera.updateProjectionMatrix()
}
pose()

const view = createView(THREE, scene, { quality: q.get('quality') || 'high', theme: q.get('theme') })
// cam=chase|near|hood|cockpit|rear|garage uses the camera rig, start, jump and results follow the state
let rig = createCameraRig()
function aim(dt = 0) {
  if (q.has('cam')) {
    const pose = rig.update(state, dt, { mode: q.get('cam'), focus: q.get('focus'), aspect: W / H })
    camera.position.copy(pose.position)
    camera.up.copy(pose.up)
    camera.lookAt(pose.target.x, pose.target.y, pose.target.z)
    camera.fov = pose.fov
    camera.near = pose.near
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    return
  }
  camera.up.set(0, 1, 0)
  if (q.has('orbit') || menu) {
    const a = (num('orbit', 40) * Math.PI) / 180
    const e = (num('pitch', 12) * Math.PI) / 180
    const r = num('dist', 7.4)
    const h = hero.position
    camera.position.set(h.x + Math.sin(a + hero.yaw) * Math.cos(e) * r, h.y + num('ty', 0.75) + Math.sin(e) * r, h.z - -Math.cos(a + hero.yaw) * Math.cos(e) * r * -1)
    camera.lookAt(h.x, h.y + num('ty', 0.75), h.z)
  } else if (q.has('eye')) {
    const [x, y, z, tx, ty, tz] = q.get('eye').split(',').map(Number)
    camera.position.set(x, y, z)
    camera.lookAt(tx, ty, tz)
  } else {
    // the follow camera of the game
    const back = num('dist', 6.6)
    const p = hero.position
    camera.position.set(p.x + Math.sin(hero.yaw) * back, p.y + num('height', 2.8), p.z + Math.cos(hero.yaw) * back)
    camera.lookAt(p.x - Math.sin(hero.yaw) * 9, p.y + 0.88, p.z - Math.cos(hero.yaw) * 9)
  }
  camera.updateMatrixWorld()
}
aim()
const t0 = performance.now()
view.update(state, 0)
const first = performance.now() - t0
view.finish()
const total = performance.now() - t0
const sheet = document.createElement('canvas')
const paper = sheet.getContext('2d')
if (views.length > 1) {
  sheet.width = W * columns * devicePixelRatio
  sheet.height = H * Math.ceil(views.length / columns) * devicePixelRatio
  sheet.style.cssText = 'position:fixed;left:0;top:0;width:' + W * columns + 'px'
}
let frameMs = 0
views.forEach((v, n) => {
  use(v)
  if (q.has('phase')) state.phase = q.get('phase')
  rig = createCameraRig()
  pose()
  aim()
  const steps = num('steps', 2)
  for (let i = 0; i < steps; i++) {
    if (q.has('run')) {
      state.time += 1 / 60
      Object.assign(hero, place(num('s', 30) + (hero.speed * (i + 1)) / 60, num('lateral', 1.5)))
      if (q.has('slide')) hero.yaw += num('slide', 0.5)
      // hit=wall|ai1|obstacle|ground: a contact every fifth frame, land=n: touches down n frames before the end
      state.collisions = []
      if (q.has('hit') && i % 5 === 0) {
        const p = hero.position
        const sd = q.get('hit') === 'ground' ? 0 : num('side', 1)
        state.collisions.push({ id: 'player', other: q.get('hit'), position: { x: p.x + Math.cos(hero.yaw) * sd, y: p.y, z: p.z - Math.sin(hero.yaw) * sd }, intensity: num('force', 0.6) })
      }
      if (q.has('shift')) Object.assign(hero, i > steps - num('shift', 3) ? { rpm: 4300, gear: 5 } : { rpm: 7300, gear: 4 })
      // air=n: in the air n metres above the road, comes down for the last frames with down=n
      if (q.has('air')) {
        hero.airborne = i < steps - num('down', 0)
        if (hero.airborne) hero.position.y += num('air', 10)
        hero.pitch = hero.airborne ? num('nose', -0.06) : 0
      }
      if (q.has('land')) {
        const t = (steps - num('land', 12) - i) / 60
        hero.airborne = t > 0
        if (t > 0) hero.position.y += 9 * t * (1 - t * 0.2)
      }
      aim(1 / 60)
      view.update(state, 1 / 60)
    } else view.update(state, 0)
    if (i === steps - 1 || q.has('every')) {
      const t = performance.now()
      renderer.render(scene, camera)
      renderer.getContext().finish()
      frameMs = performance.now() - t
    }
  }
  if (views.length > 1) paper.drawImage(renderer.domElement, (n % columns) * W * devicePixelRatio, Math.floor(n / columns) * H * devicePixelRatio)
})
if (views.length > 1) document.body.replaceChildren(sheet)
window.__info = {
  frameMs: Math.round(frameMs),
  firstMs: Math.round(first), totalMs: Math.round(total), calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
  geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, programs: renderer.info.programs.length, error: renderer.getContext().getError(), theme: view.live.theme.id
}
window.__view = view
window.__ready = true
