import * as THREE from 'three'
import { MeshBVH } from 'three-mesh-bvh'

const _ray = new THREE.Ray(), _sph = new THREE.Sphere(), _box = new THREE.Box3(), _seg = new THREE.Line3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _n = new THREE.Vector3(), _d = new THREE.Vector3()

export class World {
  constructor(terrain) { this.T = terrain; this.src = []; this.grid = new Map(); this.trunks = []; this.dyn = [] }
  // Statisches Hindernis hinzufügen; kind steuert Einschlageffekt und Klang
  add(geometry, matrix, kind) { this.src.push({ geometry, matrix: matrix.clone(), kind }) }
  bake() {
    let nt = 0; for (const s of this.src) nt += (s.geometry.index ? s.geometry.index.count : s.geometry.attributes.position.count) / 3
    const pos = new Float32Array(nt * 9); this.kinds = new Uint8Array(nt); this.names = ['stone', 'wood', 'sand', 'metal']; let t = 0
    for (const s of this.src) { const p = s.geometry.attributes.position, I = s.geometry.index, n = I ? I.count : p.count, k = this.names.indexOf(s.kind); for (let i = 0; i < n; i++) { _a.fromBufferAttribute(p, I ? I.getX(i) : i).applyMatrix4(s.matrix).toArray(pos, t * 9 + (i % 3) * 3); if (i % 3 === 2) this.kinds[t++] = k } }
    const g = this.geo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); this.bvh = new MeshBVH(g, { indirect: true }); this.src.length = 0
  }
  setTrunks(list) { this.trunks = list; const C = 5; for (const t of list) for (let i = Math.floor((t.x - t.r - .5) / C); i <= (t.x + t.r + .5) / C; i++) for (let j = Math.floor((t.z - t.r - .5) / C); j <= (t.z + t.r + .5) / C; j++) { const k = i * 1000 + j; this.grid.has(k) ? this.grid.get(k).push(t) : this.grid.set(k, [t]) } }
  near(x, z) { return this.grid.get(Math.floor(x / 5) * 1000 + Math.floor(z / 5)) || [] }
  touches(x, y, z, r) { _sph.center.set(x, y, z); _sph.radius = r; return this.bvh.intersectsSphere(_sph) }
  blocked(x, z, r) { const y = this.T.height(x, z); return this.touches(x, y + Math.max(.3, r), z, r) || (r > .5 && this.touches(x, y + 1.4, z, r)) }

  raycast(o, d, max = 300, opts = {}) {
    let best = null, t = max
    if (opts.terrain !== false) { const h = this.T.raycast(o, d, t); if (h != null) { t = h; best = { t: h, kind: 'ground', normal: null } } }
    _ray.origin.copy(o); _ray.direction.copy(d)
    const h = this.bvh.raycastFirst(_ray, THREE.DoubleSide, 0, t)
    if (h && h.distance < t) { t = h.distance; const n = h.face.normal.clone(); if (n.dot(d) > 0) n.negate(); best = { t, kind: this.names[this.kinds[h.faceIndex]], normal: n } }
    // Stämme als leicht geneigte Zylinder, Zellen entlang des Strahls
    const len2 = d.x * d.x + d.z * d.z
    if (len2 > 1e-6) { const seen = new Set(), L = Math.sqrt(len2); for (let s = 0; s <= t; s += 2.2 / L) { const cell = this.near(o.x + d.x * s, o.z + d.z * s); for (const c of cell) { if (seen.has(c) || (opts.soft === false && c.soft)) continue; seen.add(c); const ox = o.x - c.x, oz = o.z - c.z, b = ox * d.x + oz * d.z, q = b * b - len2 * (ox * ox + oz * oz - c.r * c.r); if (q < 0) continue; const h2 = (-b - Math.sqrt(q)) / len2; if (h2 < 0 || h2 > t) continue; const y = o.y + d.y * h2; if (y < c.y0 || y > c.y1) continue; t = h2; best = { t, kind: 'wood', normal: new THREE.Vector3(ox + d.x * h2, 0, oz + d.z * h2).normalize() } } } }
    for (const b of this.dyn) { if (b.dead || b === opts.skip || (opts.los && !b.barrel)) continue; const r = b.ray(o, d, t); if (r) { t = r.t; best = r } }
    if (best) { best.point = new THREE.Vector3().copy(d).multiplyScalar(t).add(o); if (!best.normal) best.normal = this.T.normal(best.point.x, best.point.z) }
    return best
  }
  clear(a, b, soft = true) { _d.subVectors(b, a); const l = _d.length(); if (l < .01) return true; _d.multiplyScalar(1 / l); return !this.raycast(a, _d.clone(), l - .05, { soft, los: true }) }

  // Kapsel gegen Umgebung auflösen. feet = Fußpunkt; liefert Bodenkontakt
  resolve(feet, vel, r, h) {
    let ground = false, slope = 1
    for (let it = 0; it < 2; it++) {
      _seg.start.set(feet.x, feet.y + r, feet.z); _seg.end.set(feet.x, feet.y + h - r, feet.z)
      _box.makeEmpty(); _box.expandByPoint(_seg.start); _box.expandByPoint(_seg.end); _box.min.addScalar(-r); _box.max.addScalar(r)
      const x0 = _seg.start.x, y0 = _seg.start.y, z0 = _seg.start.z
      this.bvh.shapecast({
        intersectsBounds: b => b.intersectsBox(_box),
        intersectsTriangle: tri => { const dist = tri.closestPointToSegment(_seg, _a, _b); if (dist < r) { _n.subVectors(_b, _a); if (_n.lengthSq() < 1e-10) tri.getNormal(_n); _n.normalize(); const p = r - dist; if (_n.y > .62) { ground = true; _seg.start.y += p / _n.y; _seg.end.y += p / _n.y } else { if (_n.y > 0) { _n.y = 0; _n.normalize() } _seg.start.addScaledVector(_n, p); _seg.end.addScaledVector(_n, p); const vn = vel.dot(_n); if (vn < 0) vel.addScaledVector(_n, -vn) } } }
      })
      feet.x += _seg.start.x - x0; feet.y += _seg.start.y - y0; feet.z += _seg.start.z - z0
      for (const t of this.near(feet.x, feet.z)) { const dx = feet.x - t.x, dz = feet.z - t.z, d = Math.hypot(dx, dz), m = t.r + r * .92; if (d < m && d > 1e-4 && feet.y < t.y1) { const nx = dx / d, nz = dz / d; feet.x += nx * (m - d); feet.z += nz * (m - d); const vn = vel.x * nx + vel.z * nz; if (vn < 0) { vel.x -= nx * vn; vel.z -= nz * vn } } }
      for (const b of this.dyn) { if (b.dead || !b.solid) continue; const dx = feet.x - b.pos.x, dz = feet.z - b.pos.z, d = Math.hypot(dx, dz), m = b.r + r; if (d < m && d > 1e-4 && feet.y < b.pos.y + b.h - .15 && feet.y + h > b.pos.y) { feet.x += dx / d * (m - d); feet.z += dz / d * (m - d) } }
    }
    if (ground && vel.y < 0) vel.y = 0
    const gy = this.T.height(feet.x, feet.z)
    if (feet.y <= gy + .001) { feet.y = gy; ground = true; slope = this.T.normal(feet.x, feet.z, _n).y; if (vel.y < 0) vel.y = 0 }
    return ground ? slope : 0
  }
}
