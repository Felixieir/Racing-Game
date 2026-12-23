// Collects many small parts with constant surface properties into one compact mesh.
import { append, Geo } from './geo.js'

const b = v => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255))

export class Bucket {
  constructor() {
    this.geo = new Geo(1024, 4096)
    this.runs = []
  }
  /**
   * style: { color: [r,g,b] linear, alpha, rough, metal, channel, pattern }
   * channel selects a live light intensity, pattern a procedural surface in the shader.
   */
  add(g, style = {}, matrix = null) {
    if (!g || !g.ni) return this
    const start = this.geo.nv
    append(this.geo, g, matrix)
    this.runs.push([start, this.geo.nv, style])
    return this
  }
  get triangles() {
    return this.geo.triangles
  }
  get empty() {
    return this.geo.ni === 0
  }
  /** Raw arrays, cacheable without touching the GPU. */
  data() {
    const { geo } = this
    const n = geo.nv
    const color = new Uint8Array(n * 4)
    const mat = new Uint8Array(n * 4)
    for (const [from, to, s] of this.runs) {
      const c = s.color || [0.5, 0.5, 0.5]
      const px = [b(Math.sqrt(c[0])), b(Math.sqrt(c[1])), b(Math.sqrt(c[2])), b(s.alpha ?? 1)]
      const mx = [b(s.rough ?? 0.6), b(s.metal ?? 0), s.channel || 0, s.pattern || 0]
      for (let i = from; i < to; i++) {
        color.set(px, i * 4)
        mat.set(mx, i * 4)
      }
    }
    const nor = new Int16Array(n * 4)
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) nor[i * 4 + k] = Math.round(geo.nor[i * 3 + k] * 32767)
    }
    return {
      position: geo.pos.slice(0, n * 3),
      normal: nor,
      uv: geo.uv.slice(0, n * 2),
      color,
      mat,
      index: n < 65536 ? Uint16Array.from(geo.idx.subarray(0, geo.ni)) : geo.idx.slice(0, geo.ni),
      triangles: geo.ni / 3
    }
  }
}

/** Uploads bucket data as BufferGeometry. */
export function toGeometry(THREE, d) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(d.position, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(d.normal, 4, true))
  g.setAttribute('uv', new THREE.BufferAttribute(d.uv, 2))
  g.setAttribute('aColor', new THREE.BufferAttribute(d.color, 4, true))
  g.setAttribute('aMat', new THREE.BufferAttribute(d.mat, 4, false))
  if (d.bone) g.setAttribute('aBone', new THREE.BufferAttribute(d.bone, 4, false))
  g.setIndex(new THREE.BufferAttribute(d.index, 1))
  g.computeBoundingSphere()
  return g
}
/** Plain Geo to BufferGeometry (position, normal, uv). */
export function geoToGeometry(THREE, geo) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(geo.pos.slice(0, geo.nv * 3), 3))
  g.setAttribute('normal', new THREE.BufferAttribute(geo.nor.slice(0, geo.nv * 3), 3))
  g.setAttribute('uv', new THREE.BufferAttribute(geo.uv.slice(0, geo.nv * 2), 2))
  const idx = geo.idx.subarray(0, geo.ni)
  g.setIndex(new THREE.BufferAttribute(geo.nv < 65536 ? Uint16Array.from(idx) : idx.slice(), 1))
  g.computeBoundingSphere()
  return g
}
