import * as THREE from 'three'
import { Terrain, ARENA } from './terrain.js'
import { Forest } from './forest.js'
import { World } from './collision.js'
import { Props } from './props.js'
import { texturesLoading, U } from '../gfx/materials.js'

const SUN = new THREE.Vector3(-.8, 0, -.52).normalize().multiplyScalar(Math.cos(.43)).setY(Math.sin(.43)).normalize()
export const SUN_COLOR = new THREE.Color(1, .76, .5)

export async function buildLevel(renderer, scene, A, q, step) {
  const L = { sunDir: SUN, arena: ARENA }
  await step('Gelände wird vermessen', .3)
  const T = L.terrain = await Terrain.load(), W = L.world = new World(T)
  // Himmel: fotografiertes HDR, so gedreht, dass die Sonne zur Lichtrichtung passt
  A.sky.minFilter = A.sky.magFilter = THREE.LinearFilter; A.sky.generateMipmaps = false; A.sky.needsUpdate = true
  const src = new THREE.Vector3(.779, 0, .627).multiplyScalar(Math.cos(.1626)).setY(Math.sin(.1626)).normalize(), yaw = new THREE.Quaternion().setFromUnitVectors(src.clone().setY(0).normalize(), SUN.clone().setY(0).normalize())
  const mid = src.clone().applyQuaternion(yaw), rot = new THREE.Quaternion().setFromUnitVectors(mid, SUN).multiply(yaw)
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: true, uniforms: { t: { value: A.sky }, m: { value: new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(rot.clone().invert())) } },
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1.0 ); gl_Position = p.xyww; }',
    fragmentShader: 'varying vec3 d; uniform sampler2D t; uniform mat3 m; void main(){ vec3 r = normalize( m * d ); vec2 uv = vec2( atan( r.z, r.x ) * .15915494 + .5, asin( clamp( r.y, -1., 1. ) ) * .31830989 + .5 ); gl_FragColor = vec4( min( textureLod( t, uv, 0. ).rgb, vec3( 40. ) ), 1. ); }'
  })
  const sky = L.sky = new THREE.Mesh(new THREE.SphereGeometry(50, 48, 24), skyMat); sky.frustumCulled = false; sky.renderOrder = 10; scene.add(sky)
  const pm = new THREE.PMREMGenerator(renderer), ss = new THREE.Scene(); const s2 = new THREE.Mesh(sky.geometry, skyMat); s2.frustumCulled = false; ss.add(s2)
  scene.environment = pm.fromScene(ss, 0, .1, 100).texture; scene.environmentIntensity = .42

  // Sonne: Licht 0 mit statischer Schattenkarte, Licht 1 nur Schatten bewegter Objekte
  const sun = L.sun = new THREE.DirectionalLight(SUN_COLOR, 13); sun.position.copy(SUN).multiplyScalar(150); sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -76, right: 76, top: 76, bottom: -76, near: 1, far: 320 }); sun.shadow.mapSize.set(q.shadow, q.shadow); sun.shadow.bias = -.0006; sun.shadow.normalBias = .05; sun.shadow.autoUpdate = false
  const dyn = L.dyn = new THREE.DirectionalLight(0, 0); dyn.castShadow = true; Object.assign(dyn.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 120 }); dyn.shadow.mapSize.set(q.shadowDyn, q.shadowDyn); dyn.shadow.bias = -.0012; dyn.shadow.normalBias = .03
  scene.add(sun, sun.target, dyn, dyn.target)
  // Zwei wiederverwendete Punktlichter (Mündungsfeuer, Explosionen): konstante Lichtanzahl, keine Shader-Neukompilierung
  L.flash = new THREE.PointLight(0xffb066, 0, 16, 2); L.blast = new THREE.PointLight(0xff9040, 0, 40, 2); scene.add(L.flash, L.blast)

  await step('Burgruine wird freigelegt', .4)
  const P = L.props = new Props(scene, A, T, W); W.bake()
  await step('Wald wächst', .52)
  const F = L.forest = new Forest(scene, A, T, q); F.plant((x, z, r) => W.blocked(x, z, r)); W.setTrunks(F.trunks); F.buildTrees()
  await step('Unterholz wird gesät', .64)
  T.build(scene, (x, z) => F.canopy(x, z)); F.buildGround((x, z, r) => W.touches(x, T.height(x, z) + .15, z, r))
  await step('Texturen werden geladen', .72); await Promise.all(texturesLoading)
  await step('Sonnenlicht wird berechnet', .82)
  const casters = F.shadowCasters(); scene.add(casters); T.group.children.forEach(m => m.castShadow = true); sun.shadow.needsUpdate = true; dyn.shadow.autoUpdate = false
  L.probe = cam => { // Umgebungslicht aus der fertigen Szene aufnehmen
    const c = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: false }), cc = new THREE.CubeCamera(.3, 400, c), x = 20, z = 38; cc.position.set(x, T.height(x, z) + 2.4, z); scene.add(cc); cc.updateMatrixWorld(true)
    U.uCam.value.copy(cc.position); const pc = new THREE.PerspectiveCamera(90, 1, .3, 400); pc.position.copy(cc.position); pc.updateMatrixWorld(); F.updateTrees(pc, true); F._sig = ''
    casters.visible = true; cc.update(renderer, scene)
    casters.traverse(o => { o.castShadow = false; o.dispose?.() }); scene.remove(casters); T.group.children.forEach(m => m.castShadow = false); P.statics.forEach(m => m.castShadow = false); dyn.shadow.autoUpdate = true
    const old = scene.environment; scene.environment = pm.fromCubemap(c.texture).texture; scene.environmentIntensity = 1.45; old.dispose(); scene.remove(cc); c.dispose(); pm.dispose()
  }
  L.update = (cam, dt) => {
    U.uTime.value += dt; U.uCam.value.copy(cam.position); F.update(cam)
    const r = Math.round(cam.position.x), s = Math.round(cam.position.z); dyn.target.position.set(r, T.height(r, s), s); dyn.position.copy(dyn.target.position).addScaledVector(SUN, 60); dyn.target.updateMatrixWorld()
  }
  return L
}
