import * as THREE from 'three'
import { patchChunks } from './gfx/materials.js'
import { Assets } from './gfx/assets.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { buildRifle, buildRifleLow } from './char/rifle.js'
import { ViewModel } from './char/viewmodel.js'
patchChunks()
const r = new THREE.WebGLRenderer({ antialias: true }); r.setSize(innerWidth, innerHeight); r.toneMapping = THREE.AgXToneMapping; r.toneMappingExposure = 1.3; r.shadowMap.enabled = true; document.body.append(r.domElement)
const s = new THREE.Scene(); s.background = new THREE.Color(0x8a9196); s.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment()).texture; s.environmentIntensity = .6
const l = new THREE.DirectionalLight(0xffe2bb, 5); l.position.set(-1, 2, .6); s.add(l); const cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, .01, 20)
const g = buildRifle(); s.add(g); const lo = buildRifleLow()
const tri = o => { let n = 0; o.traverse(m => { if (m.isMesh) n += (m.geometry.index?.count || m.geometry.attributes.position.count) / 3 }); return n }
const A = await new Assets().load(x => x), vm = new ViewModel(A, s); s.remove(vm.group); const cv = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, .02, 20)
const st = { ads: 0, sprint: 0, blocked: 0, strafe: 0, dx: 0, dy: 0, grounded: 1, speed: 0, stride: 0, time: 0 }
window.G = { A, vm(o = {}, ext) { s.remove(g, lo); s.add(vm.group); Object.assign(st, { ads: 0, sprint: 0 }, o); vm.S.reload = -1; if (o.rl) vm.reload(true); for (let i = 0; i < 40; i++) vm.update(i < 39 && o.rl ? 0 : o.rl || .05, cv, st, () => {}); if (ext) { cam.fov = 40; cam.updateProjectionMatrix(); cam.position.set(...ext[0]); cam.lookAt(...ext[1]) } r.render(s, ext ? cam : cv); return 1 },
  shot(p, t, fov = 30, low) { s.remove(g, lo); s.add(low ? lo : g); cam.fov = fov; cam.updateProjectionMatrix(); cam.position.set(...p); cam.lookAt(...t); r.render(s, cam); return [tri(g), tri(lo)] } }
await new Promise(q => setTimeout(q, 900)); window.ready = 1
