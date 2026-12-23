// Vehicle look development: single view or contact sheet with the production materials.
import * as THREE from 'three'
import { createContext } from '../core/context.js'
import { createShadows } from '../core/shadows.js'
import { shaderMaterial } from '../core/shaderlib.js'
import { resolveLighting } from '../sky/presets.js'
import { createSky } from '../sky/sky.js'
import { createCar, createGarage } from '../vehicles/car.js'

const q = new URLSearchParams(location.search)
const num = (k, d) => (q.has(k) ? +q.get(k) : d)
const W = innerWidth
const H = innerHeight
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.setSize(W, H)
document.body.append(renderer.domElement)
const scene = new THREE.Scene()
const ctx = createContext(THREE, scene, { quality: q.get('quality') || 'high' })
ctx.headlights = 1
const p = resolveLighting({ preset: q.get('weather') || 'clear', rain: 0, fog: 0 }, { lighting: { base: {} } }, 0)
const sky = createSky(ctx, p)
sky.update(num('time', 30))
sky.environment()
const shadows = createShadows(ctx)
shadows.setStrength(1)
const garage = createGarage(ctx)
const ground = new THREE.Mesh(
  new THREE.CircleGeometry(60, 48).rotateX(-Math.PI / 2),
  shaderMaterial(ctx, {
    shadow: true,
    vertex: 'void main(){ vec4 w = modelMatrix * vec4(position,1.0); vAxW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragment: `void main(){
      float g = texture2D(uAxNoise, vAxW.xz * 0.35).r * 0.5 + texture2D(uAxNoise, vAxW.xz * 2.3).a * 0.5;
      vec3 a = vec3(0.13,0.13,0.135) * (0.7 + g * 0.6);
      float s = axShadow(vAxW, vec3(0.0,1.0,0.0));
      vec2 q = abs(vAxW.xz) - vec2(0.72, 2.0);
      float ao = 1.0 - 0.8 * exp(-max(length(max(q, 0.0)) + min(max(q.x, q.y), 0.0), 0.0) * 5.5);
      vec3 c = a / 3.14159 * uAxSunCol * uAxSun.y * s + a * uAxUp * ao;
      gl_FragColor = vec4(axTone(axFog(c, vAxW)), 1.0);
      #include <colorspace_fragment>
    }`
  })
)
scene.add(ground)
const cars = []
const add = (id, x, z, yaw, o = {}) => {
  const car = createCar(ctx, garage, id)
  const s = { id, vehicleId: id, position: { x, y: 0, z }, yaw, pitch: 0, roll: 0, speed: num('speed', 0), steer: num('steer', 0), rpm: 900, brake: num('brake', 0), drift: 0, damage: num('damage', 0), boosting: false, airborne: false, color: '#' + (q.get('color') || 'c8102e'), rims: num('rims', 0), spoiler: num('spoiler', 0), ...o }
  car.setModel(s.vehicleId, s.rims, s.spoiler)
  car.setLod(num('lod', 0))
  car.dirt = num('dirt', 0)
  car.update({}, s, 0, { time: 1, headlights: p.headlights, lightScale: 1 / p.exposure, showDriver: q.get('driver') !== '0', player: true, cockpit: q.has('cockpit') })
  const lite = garage.get(car.design, car.variant, 2)
  const caster = new THREE.Mesh(lite.trim, shadows.material)
  caster.position.copy(car.root.position)
  caster.rotation.copy(car.root.rotation)
  shadows.casters.add(caster)
  cars.push(car)
  return car
}
const id = q.get('car') || 'apex-01'
add(id, 0, 0, 0)
shadows.update(0, 0, 0)
const views = q.has('sheet')
  ? [
      { yaw: -140, pitch: 9, dist: 7.4, fov: 30 },
      { yaw: -40, pitch: 11, dist: 7.4, fov: 30 },
      { yaw: -90, pitch: 2, dist: 9, fov: 28 },
      { yaw: 180, pitch: 4, dist: 7.5, fov: 24 },
      { yaw: 0, pitch: 5, dist: 7.5, fov: 24 },
      { yaw: -165, pitch: 38, dist: 7.5, fov: 34 }
    ]
  : [{ yaw: num('yaw', -140), pitch: num('pitch', 9), dist: num('dist', 7), fov: num('fov', 30) }]
const cols = q.has('sheet') ? 3 : 1
const rows = views.length / cols
renderer.autoClear = false
renderer.setScissorTest(true)
const target = new THREE.Vector3(num('tx', 0), num('ty', 0.6), num('tz', 0))
function draw() {
  views.forEach((v, n) => {
    const cw = W / cols
    const ch = H / rows
    const x = (n % cols) * cw
    const y = H - (Math.floor(n / cols) + 1) * ch
    renderer.setViewport(x, y, cw, ch)
    renderer.setScissor(x, y, cw, ch)
    const cam = new THREE.PerspectiveCamera(v.fov, cw / ch, 0.1, 2000)
    if (q.has('cockpit')) {
      const e = cars[0].anchors.eye
      cam.fov = 62
      cam.near = 0.05
      cam.updateProjectionMatrix()
      cam.position.set(e[0], e[1], e[2])
      cam.lookAt(e[0] * 0.6, e[1] - 0.12, -10)
    } else {
      const a = (v.yaw * Math.PI) / 180
      const b = (v.pitch * Math.PI) / 180
      cam.position.set(-Math.sin(a) * Math.cos(b) * v.dist, Math.sin(b) * v.dist, Math.cos(a) * Math.cos(b) * v.dist).add(target)
      cam.lookAt(target)
    }
    renderer.render(scene, cam)
  })
}
draw()
window.__info = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, programs: renderer.info.programs.length, error: renderer.getContext().getError() }
window.__ready = true
