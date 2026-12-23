import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { foliageMaterial, pbr, scanMaterial, tex, U } from '../gfx/materials.js'
import { compose } from './forest.js'
import { rng } from './util.js'

const clean = g => { const o = g.index ? g.toNonIndexed() : g; for (const k in o.attributes) if (!['position', 'normal', 'uv'].includes(k)) o.deleteAttribute(k); return o }
const scaleUV = (g, u, v = u, ou = 0) => { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * u + ou, a.getY(i) * v); return g }

function boulder(seed) {
  const r = rng(seed), g = mergeVertices(new THREE.IcosahedronGeometry(1, 14).deleteAttribute('uv').deleteAttribute('normal')), p = g.attributes.position, v = new THREE.Vector3()
  const planes = Array.from({ length: 13 }, () => ({ n: new THREE.Vector3(r() - .5, (r() - .5) * .9, r() - .5).normalize(), d: .62 + r() * .3 })), o = [r() * 9, r() * 9, r() * 9]
  const n3 = (x, y, z) => Math.sin(x * 1.7 + o[0] + Math.sin(y * 2.1)) * Math.sin(y * 1.9 + o[1] + Math.sin(z * 1.6)) * Math.sin(z * 2.2 + o[2] + Math.sin(x * 1.3))
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const d = v.clone(); let R = 1
    for (const q of planes) { const c = d.dot(q.n); if (c > .05) R = Math.min(R, q.d / c) } // gebrochene Flächen
    R += n3(d.x * 2.2, d.y * 2.2, d.z * 2.2) * .09 + n3(d.x * 6, d.y * 6, d.z * 6) * .03 + n3(d.x * 14, d.y * 14, d.z * 14) * .012
    p.setXYZ(i, d.x * R, d.y * R * .78, d.z * R)
  }
  g.computeVertexNormals(); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(p.count * 2), 2)); return g
}
function crateGeo(s = 1) {
  const parts = [], b = (w, h, d, x, y, z, rot = false) => { const g = new THREE.BoxGeometry(w, h, d); scaleUV(g, Math.max(w, d) * .9, Math.max(h, .12) * .9, (x + y) * 1.7 % 1); if (rot) { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getY(i), a.getX(i)) } g.translate(x, y, z); parts.push(clean(g)) }
  b(.92, .92, .92, 0, .5, 0); const t = .075
  for (const a of [-.46, .46]) for (const c of [-.46, .46]) { b(.1, 1, .1, a, .5, c, true); b(1, .1, t, 0, .05 + (a > 0 ? .9 : 0), c + Math.sign(c) * .015); b(t, .1, 1, a + Math.sign(a) * .015, .05 + (c > 0 ? .9 : 0), 0) }
  return mergeGeometries(parts).scale(s, s, s)
}
function sandbagGeo() {
  const g = new THREE.SphereGeometry(1, 18, 12), p = g.attributes.position
  for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const e = (v, k) => Math.sign(v) * Math.pow(Math.abs(v), k); x = e(x, .62); z = e(z, .62); y = e(y, .8); const w = 1 + Math.sin(x * 9) * .02 + Math.sin(z * 11 + x * 4) * .03; p.setXYZ(i, x * .27 * w, y * .085 * w * (1 - .25 * Math.pow(Math.abs(x), 6)), z * .15 * w) }
  g.computeVertexNormals(); scaleUV(g, 3, 1.4); return clean(g)
}

export class Props {
  constructor(scene, A, terrain, world) {
    this.scene = scene; this.T = terrain; this.W = world; this.A = A
    U.uRockDetail.value = tex('rock_c.webp', { srgb: true }); U.uRockDetailN.value = tex('rock_n.jpg')
    this.ruinMats = { ruin1: 0, ruin2: 0, ruin3: 0 }
    for (const k in this.ruinMats) this.ruinMats[k] = scanMaterial(pbr(k, { repeat: false }), { detail: 1, side: THREE.DoubleSide, tint: 0xdcd6cc })
    this.ruins(); this.rocks(); this.camp(); this.logs()
  }
  mesh(geo, mat, m, kind, col = geo) { const o = new THREE.Mesh(geo, mat); o.matrixAutoUpdate = false; o.matrix.copy(m); o.castShadow = o.receiveShadow = true; this.scene.add(o); (this.statics ||= []).push(o); if (kind) this.W.add(col, m, kind); return o }
  ruins() {
    const M = this.A.meta
    for (const k of ['ruin1', 'ruin2', 'ruin3']) for (const i of M[k]) {
      const m = new THREE.Matrix4().compose(new THREE.Vector3(...i.t), new THREE.Quaternion(...i.r), new THREE.Vector3().setScalar(i.s)); this.mesh(this.A.parts(k)[0].geometry, this.ruinMats[k], m, 'stone')
    }
    // Verstreute Außenruinen als Deckung im Gelände
    for (const [k, x, z, ry, s, dy] of [['ruin2', -40, -34, 2.2, .72, 2.9], ['ruin3', 44, -22, 1.1, .6, 3.3], ['ruin2', 38, 40, -.6, .62, 2.5]]) this.mesh(this.A.parts(k)[0].geometry, this.ruinMats[k], compose(x, this.T.height(x, z) + dy, z, ry, s), 'stone')
  }
  rocks() {
    const r = rng(31), mat = scanMaterial({ map: U.uRockDetail.value, normalMap: U.uRockDetailN.value }, { detail: 1 }), base = mat.onBeforeCompile
    mat.onBeforeCompile = (s, x) => { base(s, x); s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb *= vec3( .098, .102, .078 );').replace('smoothstep( 42.0, 6.0, length( vViewPosition ) )', '1.0').replace('* .62 );', ');').replace('mix( 1.0, clamp( l, .35, 1.9 ), k );', 'd / .098;') }
    mat.customProgramCacheKey = () => 'boulder'
    const geos = [3, 8, 15, 21].map(boulder), lists = geos.map(() => [])
    const put = (x, z, s, sq = 1) => { const i = r() * 4 | 0, m = compose(x, this.T.height(x, z) + s * .18, z, r() * 6.28, new THREE.Vector3(s * (.85 + r() * .4), s * sq * (.8 + r() * .35), s * (.85 + r() * .4)), (r() - .5) * .4, (r() - .5) * .4); lists[i].push(m); if (s > .3) this.W.add(this.lowRock(i, geos), m, 'stone') }
    for (const [x, z, n, s] of [[8, 44, 4, 1.5], [-14, 40, 3, 1.3], [30, 22, 4, 1.7], [-33, 14, 4, 1.6], [-38, -12, 3, 1.4], [30, -36, 4, 1.6], [4, -40, 4, 1.7], [-18, -38, 3, 1.4], [50, 12, 3, 1.8], [-52, 24, 4, 1.7], [-8, 58, 3, 1.3], [20, 56, 3, 1.5], [-28, 50, 3, 1.4], [52, -44, 3, 1.8], [-54, -26, 3, 1.6], [8, -58, 3, 1.5], [36, 2, 2, 1.2], [-26, -26, 2, 1.1]])
      for (let i = 0; i < n; i++) { const a = r() * 6.28, d = i ? 1 + r() * 2.2 : 0; put(x + Math.cos(a) * d, z + Math.sin(a) * d, s * (i ? .28 + r() * .55 : .9 + r() * .3), i ? 1 : 1.05) }
    for (let i = 0; i < 170; i++) { const a = r() * 6.28, d = 14 + Math.sqrt(r()) * 70, x = Math.cos(a) * d, z = Math.sin(a) * d; put(x, z, .1 + r() * r() * .5) }
    geos.forEach((g, i) => { const im = new THREE.InstancedMesh(g, mat, lists[i].length); lists[i].forEach((m, j) => im.setMatrixAt(j, m)); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; this.scene.add(im); this.statics.push(im) })
  }
  lowRock(i, geos) { return (this._lr ||= geos.map(g => { const p = g.attributes.position, l = new THREE.IcosahedronGeometry(1, 3), q = l.attributes.position, v = new THREE.Vector3(), w = new THREE.Vector3(); for (let k = 0; k < q.count; k++) { v.fromBufferAttribute(q, k); let bd = -2, bi = 0; for (let j = 0; j < p.count; j += 3) { w.fromBufferAttribute(p, j).normalize(); const d = w.dot(v); if (d > bd) { bd = d; bi = j } } q.setXYZ(k, p.getX(bi), p.getY(bi), p.getZ(bi)) } return l }))[i] }
  camp() {
    const T = this.T, wood = scanMaterial(pbr('planks'), { tint: 0x9d9a8c }), crate = crateGeo(), r = rng(5)
    this.crateBox = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0)
    for (const [x, z, ry, s, y = 0] of [[17, 31, .3, 1.1], [18.3, 31.4, .55, .9], [17.5, 31.1, .1, .75, 1.08], [-20, 24, 1.1, 1.1], [-21.2, 23.3, .7, 1], [26, -14, .2, 1.15], [26.6, -12.8, .5, .9], [-28, -18, .9, 1.1], [-14, -30, .4, 1], [-13, -30.8, 1.2, 1.1], [42, 18, .2, 1.1], [-46, 2, .6, 1.1], [-46.4, 3.3, .2, .9]])
      this.mesh(crate, wood, compose(x, T.height(x, z) + y - .04, z, ry, s), 'wood', this.crateBox)
    const linen = scanMaterial(pbr('linen'), { tint: 0xa3947a }), bag = sandbagGeo(), ms = []
    for (const [x, z, ry, len, rows, curve] of [[13.5, 30, .1, 7, 5, .13], [-17, 27, .5, 7, 5, .12], [24, -11, 1.9, 6, 5, .1], [-24.5, -15.5, -2.1, 7, 5, .14], [-11, -28, 3.3, 6, 5, .1], [4, 52, 0, 7, 4, .16], [-44, 5.5, -1.6, 6, 4, .12], [40, 14.5, 1.4, 6, 4, .12]]) {
      const col = []
      for (let j = 0; j < rows; j++) for (let i = 0; i < len - (j % 2); i++) {
        const u = (i - (len - 1 - (j % 2)) / 2) * .5, a = ry + u * curve, lx = x + Math.cos(ry) * u - Math.sin(ry) * u * u * curve, lz = z - Math.sin(ry) * u - Math.cos(ry) * u * u * curve
        const m = compose(lx + (r() - .5) * .04, T.height(lx, lz) + .07 + j * .142, lz + (r() - .5) * .04, a + (r() - .5) * .16, new THREE.Vector3(1 + r() * .08, .95 + r() * .18, 1 + r() * .1), (r() - .5) * .1, (r() - .5) * .1); ms.push(m)
        if (j === 0) col.push(compose(lx, T.height(lx, lz) - .1, lz, a, new THREE.Vector3(.56, rows * .143 + .12, .3)))
      }
      for (const m of col) this.W.add(this.crateBox, m, 'sand')
    }
    const im = new THREE.InstancedMesh(bag, linen, ms.length); ms.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; this.scene.add(im); this.statics.push(im)
    this.ammoCrates()
  }
  ammoCrates() {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'), r = rng(3)
    g.fillStyle = '#454a35'; g.fillRect(0, 0, 512, 256); for (let i = 0; i < 900; i++) { const v = r(); g.fillStyle = v < .5 ? `rgba(30,32,22,${r() * .25})` : `rgba(110,112,88,${r() * .16})`; g.fillRect(r() * 512, r() * 256, 1 + r() * 26, 1 + r() * 3) }
    g.fillStyle = '#c9b567'; g.font = '700 54px "Arial Narrow",Arial'; g.fillText('MUNITION', 34, 92); g.font = '700 30px "Arial Narrow",Arial'; g.fillText('5,56 × 45 mm · 840 STK', 36, 138); g.fillRect(34, 160, 440, 5); g.font = '24px "Arial Narrow",Arial'; g.fillText('LOS 2024-11  TROCKEN LAGERN', 36, 202)
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
    const mat = new THREE.MeshStandardMaterial({ map: t, roughness: .62, metalness: .25 }), met = new THREE.MeshStandardMaterial({ color: 0x3a3c36, roughness: .45, metalness: .8 }), body = [], hw = []
    const b = (L, w, h, d, x, y, z) => { const q = new THREE.BoxGeometry(w, h, d); q.translate(x, y, z); L.push(clean(q)) }
    b(body, .9, .34, .42, 0, .2, 0); b(body, .93, .08, .45, 0, .42, 0); for (const x of [-.28, .28]) { b(hw, .06, .13, .03, x, .36, .225); b(hw, .06, .13, .03, x, .36, -.225) } for (const x of [-.47, .47]) { b(hw, .03, .03, .2, x, .3, 0); b(hw, .03, .1, .03, x, .27, .1); b(hw, .03, .1, .03, x, .27, -.1) } for (const x of [-.3, .3]) b(hw, .05, .04, .46, x, .015, 0)
    const gb = mergeGeometries(body), gh = mergeGeometries(hw); this.ammo = []
    for (const [x, z, ry] of [[14.6, 32, .2], [-18.4, 25.6, .5], [25.4, -9.6, 1.9], [-25.8, -14, -2.1]]) { const m = compose(x, this.T.height(x, z), z, ry, 1); this.mesh(gb, mat, m, 'metal', this.crateBox.clone().scale(.93, .46, .45)); this.mesh(gh, met, m); this.ammo.push(new THREE.Vector3(x, this.T.height(x, z) + .4, z)) }
  }
  logs() {
    const g = this.A.parts('log')[0].geometry, m = scanMaterial(pbr('log'), {}), T = this.T, cyl = new THREE.CylinderGeometry(.13, .13, 3, 8).rotateZ(Math.PI / 2).translate(0, .14, 0), n = new THREE.Vector3()
    for (const [x, z, ry, s] of [[-6, 38, .4, 2.3], [22, 40, 1.4, 2.1], [-30, 30, 2.2, 2.4], [34, -10, .9, 2.2], [-36, -2, 1.9, 2], [14, -34, .2, 2.4], [-24, -44, 1.2, 2.2], [46, -6, 2.6, 2.3], [-46, 38, .3, 2.1], [30, 52, 2, 2.2], [-50, -10, .8, 2.2], [20, -50, 2.4, 2.1], [-4, -48, 1.1, 2], [12, 60, .2, 2]]) {
      const dx = Math.cos(ry) * 1.3 * s, dz = -Math.sin(ry) * 1.3 * s, a = T.height(x + dx, z + dz), b = T.height(x - dx, z - dz)
      this.mesh(g, m, compose(x, (a + b) / 2 - .05 * s, z, ry, s, 0, Math.atan2(a - b, 2.6 * s)), 'wood', cyl)
    }
  }
}
