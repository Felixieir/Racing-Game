import * as THREE from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { SUN_TAPS, tex } from '../gfx/materials.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion()
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _f = V(), _q = Q(), _q2 = Q(), _p = V(), _s = V(), _m = new THREE.Matrix4()
let maps, weave
export function soldierMaterial(tint = 0xffffff, dark = 1, { hands = false } = {}) {
  maps ||= { map: tex('soldier_c.webp', { srgb: true }), normalMap: tex('soldier_nor.jpg'), orm: tex('soldier_orm.jpg') }
  const m = new THREE.MeshStandardMaterial({ map: maps.map, normalMap: maps.normalMap, roughnessMap: maps.orm, metalnessMap: maps.orm, roughness: 1, metalness: .85, normalScale: new THREE.Vector2(1, 1) })
  m.defines = { ...m.defines, SUN_TAPS: SUN_TAPS.value }; const t = { value: new THREE.Color(tint) }, k = { value: dark }; m.userData.tint = t
  m.onBeforeCompile = s => { s.uniforms.uTint = t; s.uniforms.uDark = k; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uTint; uniform float uDark;').replace('#include <map_fragment>', '#include <map_fragment>\n{ float paint = texture2D( roughnessMap, vMapUv ).r; float l = dot( diffuseColor.rgb, vec3( .3, .59, .11 ) ); diffuseColor.rgb = mix( diffuseColor.rgb * uDark * 1.35, l * uTint * 1.25, paint * .92 ); }')
    if (hands) { // Nahansicht: Gewebestruktur und dunkle Handschuhe
      s.uniforms.uWeave = { value: weave ||= tex('linen_n.jpg') }
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlove; attribute vec3 aRest; varying float vGlove; varying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlove = aGlove; vRest = aRest;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlove; varying vec3 vRest; uniform sampler2D uWeave; float gG; vec3 gW;')
        .replace('float paint =', `gG = smoothstep( .3, .7, vGlove ); gW = texture2D( uWeave, vRest.xz * 9.0 + vRest.y * vec2( 2.1, 8.3 ) ).rgb; float paint =`)
        .replace('paint * .92 ); }', `paint * .92 ); diffuseColor.rgb *= mix( .62 + .6 * gW.b, .5 + .4 * gW.b, gG ); }`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( texture2D( roughnessMap, vRoughnessMapUv ).g * mix( 1.0, .85, gG ) - ( gW.b - .5 ) * .2, .3, 1.0 );').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.0;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize( normal + vec3( gW.xy - .5, 0.0 ) * mix( .5, .3, gG ) );')
    }
  }
  m.customProgramCacheKey = () => 'soldier' + hands + SUN_TAPS.value
  return m
}
// Basis aus Richtung + Nebenachse (rechtwinklig gemacht) als Quaternion
const basis = (dir, axis, out) => { _d.copy(dir).normalize(); _e.copy(axis).addScaledVector(_d, -axis.dot(_d)).normalize(); _f.crossVectors(_d, _e); return out.setFromRotationMatrix(_m.makeBasis(_d, _e, _f)) }

export class Body {
  constructor(gltf, material) {
    this.root = clone(gltf.scene); this.bones = {}; this.meshes = []
    this.root.traverse(o => { if (/^mixamorig/.test(o.name)) this.bones[o.name.replace(/^mixamorig:?/, '')] = o; if (o.isMesh) { o.material = material; o.frustumCulled = false; o.castShadow = o.receiveShadow = true; this.meshes.push(o) } })
    this.mixer = new THREE.AnimationMixer(this.root); this.clips = {}
    for (const c of gltf.animations) this.clips[c.name] = this.mixer.clipAction(c)
    // Ruhehaltung (T-Pose) vermessen: Weltrotationen und -positionen aller Knochen
    this.clips.TPose.play(); this.mixer.update(0); this.root.position.set(0, 0, 0); this.root.quaternion.identity(); this.root.updateMatrixWorld(true)
    this.rest = {}; this.rp = {}; this.local = {}
    for (const k in this.bones) { const b = this.bones[k]; b.matrixWorld.decompose(_p, _q, _s); this.rest[k] = _q.clone(); this.rp[k] = _p.clone(); this.local[k] = b.quaternion.clone() }
    this.clips.TPose.stop()
    this.arm = {}
    for (const s of ['Left', 'Right']) { const S = this.rp[s + 'Arm'], E = this.rp[s + 'ForeArm'], H = this.rp[s + 'Hand']; this.arm[s] = { a: S.distanceTo(E), b: E.distanceTo(H), d0: V().subVectors(E, S).normalize(), d1: V().subVectors(H, E).normalize(), h0: V(0, s === 'Right' ? 1 : -1, 0) } }
    this.leg = {}
    for (const s of ['Left', 'Right']) { const S = this.rp[s + 'UpLeg'], E = this.rp[s + 'Leg'], H = this.rp[s + 'Foot']; this.leg[s] = { a: S.distanceTo(E), b: E.distanceTo(H), d0: V().subVectors(E, S).normalize(), d1: V().subVectors(H, E).normalize(), h0: V(-1, 0, 0) } }
  }
  world(k, out) { return out.setFromMatrixPosition(this.bones[k].matrixWorld) }
  refresh(b) { b.updateMatrix(); b.matrixWorld.multiplyMatrices(b.parent.matrixWorld, b.matrix) }
  // Setzt die Weltrotation eines Knochens (Elternkette muss aktuell sein)
  setQ(k, q) { const b = this.bones[k]; b.parent.matrixWorld.decompose(_p, _q, _s); b.quaternion.copy(_q.invert().multiply(q)); this.refresh(b) }
  // Knochen so drehen, dass seine Ruherichtung d0/h0 auf d/h fällt
  orient(k, d0, h0, d, h) { basis(d, h, _q2); const r = _q2.clone().multiply(basis(d0, h0, _q).invert()); this.setQ(k, r.multiply(this.rest[k])) }
  limb(L, kA, kB, S, T, pole) {
    const dir = _a.subVectors(T, S); let l = dir.length(); const max = (L.a + L.b) * .998; if (l > max) l = max; dir.normalize()
    const x = (L.a * L.a - L.b * L.b + l * l) / (2 * l), y = Math.sqrt(Math.max(0, L.a * L.a - x * x))
    const p = _b.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize(), el = V().copy(S).addScaledVector(dir, x).addScaledVector(p, y), end = V().copy(S).addScaledVector(dir, l)
    const u = V().subVectors(el, S).normalize(), f = V().subVectors(end, el).normalize(), h = V().crossVectors(u, f); if (h.lengthSq() < 1e-6) h.crossVectors(dir, p).negate(); h.normalize()
    this.orient(kA, L.d0, L.h0, u, h); this.orient(kB, L.d1, L.h0, f, h); return end
  }
  // Arm-IK: Ziel = Handgelenk (Welt), hand = Welt-Fingerrichtung + Handflächennormale
  armIK(side, target, fingers, palm, pole) {
    this.world(side + 'Arm', _c); this.limb(this.arm[side], side + 'Arm', side + 'ForeArm', V().copy(_c), target, pole)
    this.orient(side + 'Hand', V(side === 'Right' ? 1 : -1, 0, 0), V(0, -1, 0), fingers, palm)
  }
  // Finger krümmen: curl = [Zeige, Mittel, Ring, Klein] je [Grund, Mitte, Spitze]; thumb = [Drehung um Hochachse, Beugung]
  fingers(side, curl, thumb) {
    const sg = side === 'Right' ? -1 : 1
    ;['Index', 'Middle', 'Ring', 'Pinky'].forEach((n, i) => { for (let j = 0; j < 3; j++) { const k = `${side}Hand${n}${j + 1}`, ax = _a.set(0, 0, sg).applyQuaternion(_q.copy(this.rest[k]).invert()); this.bones[k].quaternion.copy(this.local[k]).multiply(_q2.setFromAxisAngle(ax, curl[i][j])); if (j === 0 && curl[i][3]) this.bones[k].quaternion.multiply(_q2.setFromAxisAngle(_a.set(0, sg, 0).applyQuaternion(_q.copy(this.rest[k]).invert()), curl[i][3])) } })
    for (let j = 0; j < 3; j++) { const k = `${side}HandThumb${j + 1}`, iq = _q.copy(this.rest[k]).invert(); this.bones[k].quaternion.copy(this.local[k]); const t = thumb[j]; this.bones[k].quaternion.multiply(_q2.setFromAxisAngle(_a.set(0, 0, sg).applyQuaternion(iq), t[0])).multiply(_q2.setFromAxisAngle(_b.set(0, sg, 0).applyQuaternion(iq), t[1])).multiply(_q2.setFromAxisAngle(_c.set(1, 0, 0).applyQuaternion(iq), t[2] || 0)) }
  }
}

// Nur die Dreiecke behalten, die überwiegend an den genannten Knochen hängen (Arme für die Ich-Ansicht)
export function cutMesh(mesh, test, minX = 0) {
  const rest = new Float32Array(mesh.geometry.attributes.position.count * 3), v = new THREE.Vector3(); mesh.updateWorldMatrix(true, true); mesh.skeleton.update(); for (let i = 0; i < rest.length / 3; i++) { mesh.getVertexPosition(i, v); v.applyMatrix4(mesh.matrixWorld).toArray(rest, i * 3) }
  const g = mesh.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, names = mesh.skeleton.bones.map(b => b.name), ok = new Uint8Array(si.count)
  for (let i = 0; i < si.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (test(names[si.getComponent(i, k)])) w += sw.getComponent(i, k); ok[i] = w > .5 && Math.abs(rest[i * 3]) > minX ? 1 : 0 }
  const I = g.index, o = []; for (let i = 0; i < I.count; i += 3) if (ok[I.getX(i)] && ok[I.getX(i + 1)] && ok[I.getX(i + 2)]) o.push(I.getX(i), I.getX(i + 1), I.getX(i + 2))
  mesh.geometry = g.clone(); mesh.geometry.setIndex(o)
  const gl = new Float32Array(si.count); for (let i = 0; i < si.count; i++) for (let k = 0; k < 4; k++) if (/Hand/.test(names[si.getComponent(i, k)])) gl[i] += sw.getComponent(i, k)
  mesh.geometry.setAttribute('aGlove', new THREE.BufferAttribute(gl, 1)); mesh.geometry.setAttribute('aRest', new THREE.BufferAttribute(rest, 3)); return mesh
}
export const GRIP = [[1.15, 1.25, .7], [1.2, 1.3, .8], [1.25, 1.3, .8], [1.3, 1.3, .8]]
