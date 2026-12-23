import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { waveList, WIN_WAVE } from '../src/game/waves.js'
import { Nav, HALF } from '../src/game/nav.js'
import { rayCapsule, TYPES } from '../src/game/enemies.js'
import { rng, angDiff, damp, smooth } from '../src/world/util.js'

test('Wellen wachsen und enthalten nur bekannte Gegnertypen', () => {
  let last = 0
  for (let n = 1; n <= WIN_WAVE + 6; n++) { const w = waveList(n, 1, rng(n)); assert.ok(w.length > last); last = w.length; for (const t of w) assert.ok(TYPES[t], t) }
  assert.deepEqual([...new Set(waveList(1, 1, rng(1)))], ['schuetze'])
  assert.ok(waveList(5, 1, rng(1)).includes('schwer')); assert.ok(waveList(3, 1, rng(1)).includes('praezision'))
})
test('Schwierigkeit verändert die Wellengröße', () => {
  assert.ok(waveList(4, .7).length < waveList(4, 1).length); assert.ok(waveList(4, 1.3).length > waveList(4, 1).length); assert.ok(waveList(1, .1).length >= 2)
})
test('Wegfindung umgeht eine Mauer durch die Lücke', () => {
  const wall = (x, z) => Math.abs(z) < 1 && x < 12, nav = new Nav(wall, () => 0), p = nav.path(0, -10, 0, 10)
  assert.ok(p); assert.ok(Math.max(...p.map(q => q[0])) >= 11.5); let a = [0, -10]
  for (const b of p) { for (let i = 0; i <= 40; i++) { const t = i / 40, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; assert.ok(!(Math.abs(z) < .5 && x < 11), `Weg führt durch die Mauer bei ${x}, ${z}`) } a = b }
  assert.deepEqual(p.at(-1), [0, 10])
})
test('Wegfindung meldet unerreichbare Ziele und findet nächste freie Zelle', () => {
  const nav = new Nav((x, z) => { const r = Math.hypot(x, z); return r > 6 && r < 9 }, () => 0); assert.equal(nav.path(0, 0, 20, 0), null); assert.ok(nav.free(0, 0)); assert.ok(!nav.free(7.5, 0)); assert.ok(nav.nearest(7.5, 0) >= 0); assert.ok(!nav.free(HALF * 2, 0)); assert.ok(nav.coverCells().length > 20)
})
test('Steile Hänge sind nicht begehbar', () => { const nav = new Nav(() => false, x => x > 5 && x < 8 ? (x - 5) * 3 : 0); assert.ok(nav.free(0, 0)); assert.ok(!nav.free(6.5, 0)) })
test('Strahl gegen Kapsel: Treffer, Streifer, dahinter', () => {
  const a = new Vector3(0, 0, -10), b = new Vector3(0, 2, -10), o = new Vector3(0, 1, 0), d = new Vector3(0, 0, -1)
  const t = rayCapsule(o, d, a, b, .3); assert.ok(Math.abs(t - 9.7) < 1e-6, String(t)); assert.equal(rayCapsule(new Vector3(.4, 1, 0), d, a, b, .3), -1); assert.equal(rayCapsule(o, new Vector3(0, 0, 1), a, b, .3), -1); assert.ok(rayCapsule(new Vector3(0, 2.2, 0), d, a, b, .3) > 0); assert.equal(rayCapsule(new Vector3(0, 2.4, 0), d, a, b, .3), -1)
})
test('Hilfsfunktionen', () => {
  assert.ok(Math.abs(angDiff(3, -3) - (Math.PI * 2 - 6)) < 1e-9); assert.equal(smooth(0, 1, 2), 1); assert.ok(Math.abs(damp(damp(0, 1, 5, .1), 1, 5, .1) - damp(0, 1, 5, .2)) < 1e-9); const r = rng(7), q = rng(7); for (let i = 0; i < 20; i++) assert.equal(r(), q())
})
