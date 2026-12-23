import test from 'node:test'
import assert from 'node:assert/strict'
import * as G from '../../core/geo.js'

const point = (g, i) => [g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2]]
export const volume = g => {
  let v = 0
  for (let i = 0; i < g.ni; i += 3) {
    const [a, b, c] = [point(g, g.idx[i]), point(g, g.idx[i + 1]), point(g, g.idx[i + 2])]
    v += G.V.dot(a, G.V.cross(b, c)) / 6
  }
  return v
}
const flipped = g => {
  let bad = 0
  for (let i = 0; i < g.ni; i += 3) {
    const [a, b, c] = [point(g, g.idx[i]), point(g, g.idx[i + 1]), point(g, g.idx[i + 2])]
    const n = G.V.cross(G.V.sub(b, a), G.V.sub(c, a))
    const k = g.idx[i] * 3
    if (G.V.dot(n, [g.nor[k], g.nor[k + 1], g.nor[k + 2]]) < -1e-9) bad++
  }
  return bad
}

test('primitives are closed, outward facing and have matching normals', () => {
  const cases = {
    box: [G.box(1, 2, 3), 6],
    rounded: [G.box(1, 2, 3, 0.1, 4), 5.95],
    ellipsoid: [G.ellipsoid(1, 1, 1, 48, 32), 4.18],
    tube: [G.tube([[0, 0, 0], [0, 0, 1], [0, 0, 2]], 0.5, 48), 1.57],
    extrude: [G.extrude([[0, 0], [1, 0], [1, 1], [0, 1]], 1), 1],
    extrudeClockwise: [G.extrude([[0, 0], [0, 1], [1, 1], [1, 0]], 1), 1],
    lathe: [G.lathe([[0, 0], [0, 1], [1, 1], [1, 0]], 64), 3.14]
  }
  for (const [name, [g, expected]] of Object.entries(cases)) {
    assert.ok(Math.abs(volume(g) - expected) < expected * 0.02, `${name} volume ${volume(g)}`)
    assert.equal(flipped(g), 0, `${name} normals`)
  }
})

test('split divides a mesh without losing area and exposes ordered cut edges', () => {
  const plane = G.grid(20, 20, (u, v) => [u, v, 0])
  const area = g => {
    let s = 0
    for (let i = 0; i < g.ni; i += 3) {
      const [a, b, c] = [point(g, g.idx[i]), point(g, g.idx[i + 1]), point(g, g.idx[i + 2])]
      s += G.V.len(G.V.cross(G.V.sub(b, a), G.V.sub(c, a))) / 2
    }
    return s
  }
  const { inside, outside } = G.split(plane, (x, y) => Math.hypot(x - 0.5, y - 0.5) - 0.3)
  assert.ok(Math.abs(area(inside) - Math.PI * 0.09) < 0.002)
  assert.ok(Math.abs(area(inside) + area(outside) - 1) < 1e-4)
  assert.equal(inside.edges.length, outside.edges.length)
  // a recess wall seen from inside the opening points towards its centre
  const w = G.wall(outside, outside.edges, (p, n) => G.V.mad(p, n, -0.1))
  for (let i = 0; i < w.nv; i++) {
    const [x, y] = point(w, i)
    assert.ok((0.5 - x) * w.nor[i * 3] + (0.5 - y) * w.nor[i * 3 + 1] > 0)
  }
})

test('mirroring keeps outward orientation', () => {
  const g = G.transform(G.box(1, 1, 1), G.M.t(2, 0, 0))
  const m = G.withMirror(g)
  assert.ok(Math.abs(volume(m) - 2) < 1e-6)
  assert.equal(flipped(m), 0)
})

test('Catmull-Clark smooths a cube towards a sphere-like solid', () => {
  const v = []
  for (const z of [-1, 1]) for (const y of [-1, 1]) for (const x of [-1, 1]) v.push(x, y, z, 0, 0)
  const q = [0, 2, 3, 1, 4, 5, 7, 6, 0, 1, 5, 4, 2, 6, 7, 3, 0, 4, 6, 2, 1, 3, 7, 5]
  const g = G.quadsToGeo(G.catmullClark(v, q, 3))
  assert.equal(g.triangles, 6 * 64 * 2)
  assert.equal(flipped(g), 0)
  assert.ok(volume(g) > 2 && volume(g) < 4.2, String(volume(g)))
})
