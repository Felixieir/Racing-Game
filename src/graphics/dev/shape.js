// Contact sheet of a raw body shape from several directions. Development only.
import * as THREE from 'three'
import { createContext } from '../core/context.js'
import { resolveLighting } from '../sky/presets.js'
import { createSky } from '../sky/sky.js'
import { geoToGeometry } from '../core/bucket.js'
import { cabinCage, lowerCage, prepare, smoothCage } from '../vehicles/cage.js'
import { DESIGNS } from '../vehicles/designs.js'

const q = new URLSearchParams(location.search)
const W = +(q.get('w') || 1500)
const H = +(q.get('h') || 1000)
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.setSize(W, H)
document.body.append(renderer.domElement)
const scene = new THREE.Scene()
const ctx = createContext(THREE, scene, { quality: 'high' })
const lighting = resolveLighting({ preset: q.get('weather') || 'clear', rain: 0, fog: 0 })
createSky(ctx, lighting)
const s = prepare(DESIGNS[q.get('car') || 'apex-01'])
const lower = smoothCage(lowerCage(s), 3)
const cabin = smoothCage(cabinCage(s), 3)
const paint = new THREE.MeshPhysicalMaterial({ color: 0x9a1420, metalness: 0.4, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.03, side: THREE.DoubleSide })
const dark = new THREE.MeshPhysicalMaterial({ color: 0x0c0d10, roughness: 0.1, side: THREE.DoubleSide })
scene.add(new THREE.Mesh(geoToGeometry(THREE, lower), paint), new THREE.Mesh(geoToGeometry(THREE, cabin), dark))
for (const [z, w] of [[s.F, s.d.wheels.front], [s.R, s.d.wheels.rear]]) {
  for (const x of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(w.r, w.r, w.w, 40), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.8 }))
    m.rotation.z = Math.PI / 2
    m.position.set(x * (w.x - w.w / 2), w.r, z)
    scene.add(m)
  }
}
const views = [
  ['side', -90, 0, true],
  ['front', 180, 0, true],
  ['top', 0, 90, true],
  ['34 front', -145, 12, false],
  ['34 rear', -35, 14, false],
  ['rear', 0, 0, true]
]
renderer.autoClear = false
renderer.setScissorTest(true)
views.forEach(([, yaw, pitch, ortho], n) => {
  const cw = W / 3
  const ch = H / 2
  const x = (n % 3) * cw
  const y = H - (Math.floor(n / 3) + 1) * ch
  renderer.setViewport(x, y, cw, ch)
  renderer.setScissor(x, y, cw, ch)
  const a = (yaw * Math.PI) / 180
  const p = (pitch * Math.PI) / 180
  const aspect = cw / ch
  const cam = ortho ? new THREE.OrthographicCamera(-2.45, 2.45, 2.45 / aspect, -2.45 / aspect, 0.1, 50) : new THREE.PerspectiveCamera(28, aspect, 0.1, 100)
  const dist = ortho ? 10 : 9
  cam.position.set(Math.sin(a) * Math.cos(p) * dist * -1, 0.62 + Math.sin(p) * dist, Math.cos(a) * Math.cos(p) * dist)
  if (pitch === 90) cam.up.set(0, 0, -1)
  cam.lookAt(0, 0.62, 0)
  renderer.render(scene, cam)
})
window.__ready = true
