import * as THREE from 'three'
import { patchChunks, SUN_TAPS } from './gfx/materials.js'
import { Assets } from './gfx/assets.js'
import { Pipeline } from './gfx/pipeline.js'
import { TIERS } from './gfx/quality.js'
import { ViewModel } from './char/viewmodel.js'
import { soldierMaterial } from './char/body.js'
import { SoldierView } from './char/soldier.js'
import { rand } from './world/util.js'
import { buildLevel, SUN_COLOR } from './world/level.js'
patchChunks()
const q = { ...TIERS[new URLSearchParams(location.search).get('q') || 'mittel'] }; SUN_TAPS.value = q.taps
const r = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; document.body.append(r.domElement)
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, .06, 420)
const t0 = performance.now(), A = await new Assets().load(x => x), L = await buildLevel(r, scene, A, q, async s => console.log((performance.now() - t0 | 0) + 'ms', s))
L.probe(); const P = new Pipeline(r, scene, cam, q)
const V = P.mVol.uniforms; V.uSun.value.copy(L.sunDir); V.uSunCol.value.set(13, 9.9, 6.5).multiplyScalar(1.1); V.uFogCol.value.set(.2, .26, .33); V.uSkyFog.value.set(.5, .56, .6); V.uBaseY.value = 1; V.uDens.value = .012
r.info.autoReset = false
const vm = new ViewModel(A, scene), mats = [0x4a4f3c, 0x5b5140, 0x33363a].map(t => soldierMaterial(t)), men = []
for (let i = 0; i < 4; i++) { const v = new SoldierView(A, mats[i % 3], scene); v.world = L.world; men.push(v) }
const stv = { ads: 0, sprint: 0, blocked: 0, strafe: 0, dx: 0, dy: 0, grounded: 1, speed: 0, stride: 0, time: 0 }
window.G = { vm, men,
  squad(x, z, o = {}, cp, ct, fov = 40) { men.forEach((m, i) => { const px = x + i * 1.3 - 2, pos = new THREE.Vector3(px, L.terrain.height(px, z), z), k = o.k ?? i; m.act.run.time = m.act.walk.time = .2 + i * .1; for (let j = 0; j < 40; j++) m.update(.03, { pos, yaw: o.yaw ?? Math.PI, speed: [0, 0, 1.5, 4.3][k], aim: new THREE.Vector3(o.ax || 0, o.ay ?? .05, o.yaw === 0 ? -1 : 1).normalize(), aiming: k !== 3, crouch: k === 1 }) ; if (o.die) { m.die(new THREE.Vector3(0, 0, i), new THREE.Vector3(rand(-1, 1), .8, 4), m.head(new THREE.Vector3()), L.terrain); for (let j = 0; j < o.die; j++) m.update(.016) } }); vm.setVisible(false); return this.shot(cp, ct, fov) },
  fp(p, t, o = {}) { vm.setVisible(true); this.shot(p, t, o.ads ? 50 : 72); Object.assign(stv, { ads: 0, sprint: 0 }, o); vm.S.reload = -1; if (o.rl) vm.reload(true); for (let i = 0; i < 40; i++) vm.update(i < 39 && o.rl ? 0 : o.rl || .05, cam, stv, () => {}); if (o.fire) vm.fire(o.ads || 0); return this.shot(p, t, o.ads ? 50 : 72) },
   THREE, r, scene, cam, L, P, A, shot(p, t, fov = 72) { cam.fov = fov; cam.updateProjectionMatrix(); cam.position.set(p[0], p[1] < 0 ? L.terrain.height(p[0], p[2]) - p[1] : p[1], p[2]); cam.lookAt(t[0], t[1] < 0 ? L.terrain.height(t[0], t[2]) - t[1] : t[1], t[2]); cam.updateMatrixWorld(true); L.update(cam, .016); P.frame = 0; r.info.reset(); P.render(.016, L.sun); return [r.info.render.triangles, r.info.render.calls] } }
console.log((performance.now() - t0 | 0) + 'ms fertig', L.forest.trees.length, 'Bäume')
window.ready = 1
