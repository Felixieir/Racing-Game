import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { bin } from './bin.js'

// Entspricht HDRLoader.load, nur aus einem bereits geladenen Puffer
const hdr = b => { const d = new HDRLoader().setDataType(THREE.FloatType).parse(b), t = new THREE.DataTexture(d.data, d.width, d.height, THREE.RGBAFormat, d.type); t.colorSpace = THREE.LinearSRGBColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.flipY = true; t.needsUpdate = true; return t }
const flat = a => { const o = new Float32Array(a.count * a.itemSize), g = ['getX', 'getY', 'getZ', 'getW']; for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) o[i * a.itemSize + k] = a[g[k]](i); return new THREE.BufferAttribute(o, a.itemSize) }

export class Assets {
  async load(progress) {
    const gl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    const [world, soldier, sky, meta] = await Promise.all([
      bin('world.glb').then(b => gl.parseAsync(b, '')).then(progress), bin('soldier.glb').then(b => gl.parseAsync(b, '')).then(progress),
      bin('sky.hdr').then(hdr).then(progress), fetch('./assets/world.json').then(r => r.json())
    ])
    this.meta = meta; this.soldier = soldier; this.sky = sky; this.map = {}
    world.scene.updateMatrixWorld(true)
    world.scene.traverse(o => {
      if (!o.isMesh) return
      const g = new THREE.BufferGeometry(); for (const k in o.geometry.attributes) g.setAttribute(k === 'color' ? 'aFol' : k, flat(o.geometry.attributes[k])); g.setIndex(o.geometry.index); g.applyMatrix4(o.matrixWorld)
      if (g.attributes.aFol && g.attributes.aFol.itemSize === 4) { const s = g.attributes.aFol, a = new Float32Array(s.count * 3); for (let i = 0; i < s.count; i++) { a[i * 3] = s.getX(i); a[i * 3 + 1] = s.getY(i); a[i * 3 + 2] = s.getZ(i) } g.setAttribute('aFol', new THREE.BufferAttribute(a, 3)) }
      const mat = o.material.name
      if (!g.attributes.aFol && /fern|grass|cover/.test(mat)) { // Bodenlaub: Biegsamkeit nach Höhe
        g.computeBoundingBox(); const h = Math.max(.05, g.boundingBox.max.y), p = g.attributes.position, a = new Float32Array(p.count * 3)
        for (let i = 0; i < p.count; i++) { const t = Math.max(0, p.getY(i) / h); a[i * 3] = mat === 'cover' ? .9 : .42 + .58 * t; a[i * 3 + 1] = mat === 'cover' ? 0 : t * t * .35; a[i * 3 + 2] = (i * .13) % 1 }
        g.setAttribute('aFol', new THREE.BufferAttribute(a, 3))
        if (mat !== 'cover') { const n = g.attributes.normal; for (let i = 0; i < n.count; i++) { const v = new THREE.Vector3(n.getX(i), n.getY(i), n.getZ(i)); if (v.y < 0) v.negate(); v.y += 1.1; v.normalize(); n.setXYZ(i, v.x, v.y, v.z) } }
      }
      let par = o; while (par.parent && par.parent !== world.scene) par = par.parent
      ;(this.map[par.name] ||= []).push({ geometry: g, mat })
    })
    return this
  }
  parts(name) { const p = this.map[name]; if (!p) throw new Error('Modell fehlt: ' + name); return p }
}
