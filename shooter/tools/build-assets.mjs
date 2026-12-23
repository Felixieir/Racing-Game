// Baut alle Spiel-Assets aus den CC0-Quellen. Aufruf siehe ../README.md
//   node build-assets.mjs <PineForest.glb> <Soldier.glb> <sky.hdr> <enviropacks/asset> <ExplodingBarrel.glb> <fitout/models>
import fs from 'node:fs'
import path from 'node:path'
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'
import { prune, dedup, quantize, reorder } from '@gltf-transform/functions'
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer'
import { io, decodeKTX2, raw, sharp } from './lib.mjs'

const [, , FOREST, SOLDIER, SKY, ENVIRO, BARREL, FITOUT] = process.argv
const OUT = path.resolve(import.meta.dirname, '../public/assets'), TEX = OUT + '/tex'
fs.mkdirSync(TEX, { recursive: true })
await MeshoptSimplifier.ready; await MeshoptEncoder.ready
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
const V = { add: (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s], len: a => Math.hypot(...a), norm: a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }, cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], mix: (a, b, t) => a.map((v, i) => v + (b[i] - v) * t) }
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

// ---------------------------------------------------------------- Texturen
const src = await (await io()).read(FOREST), nodes = Object.fromEntries(src.getRoot().listNodes().map(n => [n.getName(), n]))
const texByName = {}
for (const t of src.getRoot().listTextures()) texByName[(t.getName() || '').replace(/-[0-9a-f]{8}$/, '')] = t
const rawTex = async n => { if (!texByName[n]) throw new Error('fehlt: ' + n); return decodeKTX2(texByName[n].getImage()) }
const load = async f => { const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data, width: info.width, height: info.height } }
const resize = async (im, s) => im.width === s && im.height === s ? im : (async () => { const { data } = await raw(im).resize(s, s, { kernel: 'lanczos3' }).raw().toBuffer({ resolveWithObject: true }); return { data, width: s, height: s } })()
const log = f => console.log((fs.statSync(f).size / 1024 | 0) + ' KB', path.relative(OUT, f))
async function color(name, im, size, q = 84) { im = await resize(im, size); const f = `${TEX}/${name}_c.webp`; await raw(im).removeAlpha().webp({ quality: q, effort: 5 }).toFile(f); log(f) }
// RG = Normale xy, B = Rauheit (oder Alpha bei Laub)
async function packed(name, normal, third, ch, size, q = 88) {
  normal = await resize(normal, size); third = await resize(third, size)
  const o = Buffer.alloc(size * size * 3)
  for (let i = 0; i < size * size; i++) { o[i * 3] = normal.data[i * 4]; o[i * 3 + 1] = normal.data[i * 4 + 1]; o[i * 3 + 2] = third.data[i * 4 + ch] }
  const f = `${TEX}/${name}_n.jpg`; await sharp(o, { raw: { width: size, height: size, channels: 3 } }).jpeg({ quality: q, chromaSubsampling: '4:4:4', mozjpeg: true }).toFile(f); log(f)
}
// Farbe unter transparenten Pixeln auffüllen (Push-Pull), damit Mipmaps keine dunklen Säume bekommen
function dilate(im) {
  const lv = [{ w: im.width, h: im.height, d: Float32Array.from({ length: im.width * im.height * 4 }, (_, i) => { const a = im.data[(i & ~3) + 3] / 255; return (i & 3) === 3 ? a : im.data[i] * a }) }]
  while (lv.at(-1).w > 1) { const p = lv.at(-1), w = p.w >> 1, h = p.h >> 1, d = new Float32Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++) d[(y * w + x) * 4 + c] = p.d[(y * 2 * p.w + x * 2) * 4 + c] + p.d[(y * 2 * p.w + x * 2 + 1) * 4 + c] + p.d[((y * 2 + 1) * p.w + x * 2) * 4 + c] + p.d[((y * 2 + 1) * p.w + x * 2 + 1) * 4 + c]; lv.push({ w, h, d }) }
  const out = Buffer.from(im.data)
  for (let y = 0; y < im.height; y++) for (let x = 0; x < im.width; x++) { const i = (y * im.width + x) * 4; if (im.data[i + 3] > 200) continue; for (let l = 0; l < lv.length; l++) { const p = lv[l], j = ((y >> l) * p.w + (x >> l)) * 4, a = p.d[j + 3]; if (a > .4) { for (let c = 0; c < 3; c++) out[i + c] = p.d[j + c] / a; break } } }
  return { ...im, data: out }
}
const only = process.env.ONLY
if (!only || only === 'tex') {
  for (const [n, k, s] of [['ruin1', 'montaigle_ruins_01', 1024], ['ruin2', 'montaigle_ruins_02', 1024], ['ruin3', 'montaigle_ruins_03', 1024], ['trunkA', 'fir_trunk_01', 512], ['trunkB', 'fir_trunk_03', 512], ['trunkC', 'pine_trunk_01', 512], ['bark', 'pine_bark', 512], ['log', 'dead_tree', 512], ['roots', 'tree_roots_01', 512], ['sticks', 'dry_branches_medium_01', 512]]) {
    const d = texByName[k + '_nor_gl'] ? k : k + '_tiled'
    const c = await rawTex(k + '_diff'); await color(n, c, Math.min(s, c.width)); await packed(n, await rawTex(d + '_nor_gl'), await rawTex(d + '_rough'), 1, Math.min(s, c.width))
  }
  for (const [n, k, nk] of [['fern', 'fern_02', 'fern_02_nor_gl'], ['grass', 'grass_medium_01', 'grass_medium_01_nor_gl'], ['cover', 'pine_cover_01', 'pine_cover_01_diffuse_normal']]) {
    const c = await rawTex(k + '-rgba'); await color(n, dilate(c), c.width); await packed(n, await rawTex(nk), c, 3, c.width)
  }
  for (const i of [0, 1, 2]) { await color('ground' + i, await rawTex(`pine-forest-terrain-layer-${i}-color`), 1024); const n = await rawTex(`pine-forest-terrain-layer-${i}-normal-rough`); await packed('ground' + i, n, n, 3, 1024) }
  const fc = await load('cache/foliage-color.png'); await color('needles', dilate(fc), 2048, 82); await packed('needles', await load('cache/foliage-normal.png'), fc, 3, 2048, 82)
  const E = ENVIRO; await color('rock', await load(E + '/mossy_rock_2k_jpg/mossy_rock_diff_2k.jpg'), 1024); await packed('rock', await load(E + '/mossy_rock_2k_jpg/mossy_rock_nor_2k.jpg'), await load(E + '/mossy_rock_2k_jpg/mossy_rock_rough_2k.jpg'), 0, 1024)
  await color('planks', await load(E + '/brown_planks_04_2k_jpg/brown_planks_04_diff_2k.jpg'), 1024); await packed('planks', await load(E + '/brown_planks_04_2k_jpg/brown_planks_04_nor_2k.jpg'), await load(E + '/brown_planks_04_2k_jpg/brown_planks_04_rough_2k.jpg'), 0, 1024)
  // Leinen (Sandsäcke) aus dem Fitout-Paket
  { const s = fs.readFileSync(FITOUT + '/fabric.linen.js', 'utf8').match(/"([^"]+)"/)[1], b = Buffer.from(s, 'base64'), l = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + l)), bin = 20 + l + 8; const g = i => { const v = j.bufferViews[j.images[i].bufferView]; return load(b.subarray(bin + (v.byteOffset || 0), bin + (v.byteOffset || 0) + v.byteLength)) }; await color('linen', await g(0), 512); await packed('linen', await g(1), await g(2), 1, 512) }
  // Fass
  { const d = await (await io()).read(BARREL), m = d.getRoot().listMaterials()[0]; await color('barrel', await load(Buffer.from(m.getBaseColorTexture().getImage())), 1024); const mr = await load(Buffer.from(m.getMetallicRoughnessTexture().getImage())); await packed('barrel', await load(Buffer.from(m.getNormalTexture().getImage())), mr, 1, 1024) }
  // Soldat: Creme-Panzerung neutralisieren, Maske für die Lackfarbe erzeugen
  {
    const d = await (await io()).read(SOLDIER), m = d.getRoot().listMaterials().find(m => m.getName() === 'VanguardBodyMat')
    const c = await load(Buffer.from(m.getBaseColorTexture().getImage())), n = await load(Buffer.from(m.getNormalTexture().getImage())), N = c.width * c.height, o = Buffer.from(c.data), orm = Buffer.alloc(N * 3)
    for (let i = 0; i < N; i++) {
      const [r, g, b] = [c.data[i * 4], c.data[i * 4 + 1], c.data[i * 4 + 2]], l = .3 * r + .59 * g + .11 * b
      const red = smooth(60, 110, r) * smooth(2.2, 3.2, r / (g + 8)), cream = smooth(95, 150, l) * smooth(1.05, 1.25, r / (b + 1)) * (1 - red), blue = smooth(1.05, 1.3, b / (r + 1)) * smooth(40, 80, b), mask = Math.min(1, cream + red)
      const grey = cream * Math.min(255, l * 1.02) + red * 118
      for (let k = 0; k < 3; k++) o[i * 4 + k] = c.data[i * 4 + k] * (1 - mask) * (blue > .3 ? .55 : .9) + grey * mask
      orm[i * 3] = mask * 255; orm[i * 3 + 1] = 255 * (mask * (.52 + .14 * (1 - l / 255)) + (1 - mask) * (blue > .3 ? .42 : .82)); orm[i * 3 + 2] = 255 * Math.min(1, blue * .8 + (1 - mask) * smooth(150, 70, l) * smooth(20, 45, l) * smooth(1.35, 1.1, r / (b + 1)) * .0)
    }
    await color('soldier', { ...c, data: o }, 1024, 88)
    const s = c.width; let f = TEX + '/soldier_orm.jpg'; await sharp(orm, { raw: { width: s, height: s, channels: 3 } }).jpeg({ quality: 88, chromaSubsampling: '4:4:4' }).toFile(f); log(f)
    f = TEX + '/soldier_nor.jpg'; await raw(await resize(n, 1024)).removeAlpha().jpeg({ quality: 90, chromaSubsampling: '4:4:4', mozjpeg: true }).toFile(f); log(f)
  }
  fs.copyFileSync(SKY, OUT + '/sky.hdr')
}

// ---------------------------------------------------------------- Geometrie-Helfer
const OFF = [50, 0, -29] // Ruinenzentrum der Quellszene -> Ursprung
function quatRot(q, v) { const [x, y, z, w] = q, u = [x, y, z], c1 = V.cross(u, v), c2 = V.cross(u, c1); return [v[0] + 2 * (w * c1[0] + c2[0]), v[1] + 2 * (w * c1[1] + c2[1]), v[2] + 2 * (w * c1[2] + c2[2])] }
function inst(n) { const x = n.getExtension('EXT_mesh_gpu_instancing'); if (!x) return [{ t: n.getTranslation(), r: n.getRotation(), s: n.getScale() }]; const c = x.getAttribute('TRANSLATION').getCount(), o = []; for (let i = 0; i < c; i++) { const g = (k, d) => { const a = x.getAttribute(k); return a ? a.getElement(i, []) : d }; o.push({ t: g('TRANSLATION'), r: V4n(g('ROTATION', [0, 0, 0, 1])), s: g('SCALE', [1, 1, 1]) }) } return o }
const V4n = q => { const l = Math.hypot(...q); return q.map(v => v / l) }
function prim(p, xf) { // -> {pos,nor,uv,idx}
  const P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), U = p.getAttribute('TEXCOORD_0'), n = P.getCount(), g = { pos: [], nor: [], uv: [], idx: Array.from(p.getIndices().getArray()) }, e = []
  for (let i = 0; i < n; i++) { g.pos.push(...xf(P.getElement(i, e))); g.nor.push(...V.norm(N.getElement(i, e))); g.uv.push(...U.getElement(i, e).slice(0, 2)) }
  return g
}
const primOf = (id, mat) => nodes['prototype_' + id].getMesh().listPrimitives().find(p => !mat || p.getMaterial().getName().startsWith(mat))
function compact(g) { const m = new Map(), o = { pos: [], nor: [], uv: [], idx: [] }; if (g.col) o.col = []; for (const i of g.idx) { let k = m.get(i); if (k == null) { k = m.size; m.set(i, k); o.pos.push(...g.pos.slice(i * 3, i * 3 + 3)); o.nor.push(...g.nor.slice(i * 3, i * 3 + 3)); o.uv.push(...g.uv.slice(i * 2, i * 2 + 2)); if (g.col) o.col.push(...g.col.slice(i * 3, i * 3 + 3)) } o.idx.push(k) } return o }
function simplify(g, tris, err = .2, sloppy = false) { const P = new Float32Array(g.pos), I = new Uint32Array(g.idx), t = Math.min(I.length, tris * 3); const [r] = sloppy ? MeshoptSimplifier.simplifySloppy(I, P, 3, null, t, 1) : MeshoptSimplifier.simplifyWithAttributes(I, P, 3, new Float32Array(g.uv), 2, [.6, .6], null, t, err, []); return compact({ ...g, idx: Array.from(r) }) }
const merge = gs => { const o = { pos: [], nor: [], uv: [], idx: [] }; if (gs[0].col) o.col = []; for (const g of gs) { const b = o.pos.length / 3; for (const v of g.pos) o.pos.push(v); for (const v of g.nor) o.nor.push(v); for (const v of g.uv) o.uv.push(v); if (o.col) for (const v of g.col) o.col.push(v); for (const i of g.idx) o.idx.push(i + b) } return o }

// ---------------------------------------------------------------- Höhenkarte
const S = 257, HALF = 128
const noise2 = (() => { const r = rng(42), p = Array.from({ length: 512 }, () => r() * 2 - 1); const h = (x, y) => p[((x * 73856093) ^ (y * 19349663)) & 511]; return (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), u = smooth(0, 1, x - xi), v = smooth(0, 1, y - yi); return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v } })()
const fbm = (x, y, o = 4) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += noise2(x, y) * a; x = x * 2.03 + 17; y = y * 2.03 + 9; a *= .5 } return s }
const PATHS = [[[0, 70], [-6, 48], [4, 34], [16, 25], [24, 10], [22, -8], [12, -22], [-4, -27], [-20, -20], [-27, -4], [-22, 14], [-10, 24], [4, 34]], [[12, -22], [22, -38], [18, -60], [24, -80]], [[-27, -4], [-46, -8], [-66, 4], [-84, 2]], [[24, 10], [44, 16], [62, 8], [84, 14]]]
const pathDist = (x, z) => { let d = 1e9; for (const p of PATHS) for (let i = 0; i < p.length - 1; i++) { const [a, b] = [p[i], p[i + 1]], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); d = Math.min(d, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t)) } return d }
{
  const h = new Float32Array(S * S).fill(NaN), n = nodes.prototype_0000, i0 = inst(n)[0], g = prim(primOf('0000'), v => V.add(V.add(quatRot(i0.r, v.map((a, k) => a * i0.s[k])), i0.t), OFF))
  for (let t = 0; t < g.idx.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map(k => g.pos.slice(g.idx[t + k] * 3, g.idx[t + k] * 3 + 3)), d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (Math.abs(d) < 1e-9) continue
    for (let z = Math.ceil(Math.min(a[2], b[2], c[2])); z <= Math.max(a[2], b[2], c[2]); z++) for (let x = Math.ceil(Math.min(a[0], b[0], c[0])); x <= Math.max(a[0], b[0], c[0]); x++) {
      const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d; if (u < -.001 || v < -.001 || u + v > 1.001) continue
      if (Math.abs(x) <= HALF && Math.abs(z) <= HALF) h[(z + HALF) * S + x + HALF] = u * a[1] + v * b[1] + (1 - u - v) * c[1]
    }
  }
  const known = h.map(v => isNaN(v) ? 0 : 1); let mean = 0, k = 0; h.forEach(v => { if (!isNaN(v)) { mean += v; k++ } }); mean /= k; for (let i = 0; i < h.length; i++) if (!known[i]) h[i] = mean
  for (let it = 0; it < 1500; it++) for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) { const i = z * S + x; if (known[i]) continue; h[i] = (h[z * S + Math.max(0, x - 1)] + h[z * S + Math.min(S - 1, x + 1)] + h[Math.max(0, z - 1) * S + x] + h[Math.min(S - 1, z + 1) * S + x]) / 4 }
  let out = new Float32Array(S * S)
  for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
    const wx = x - HALF, wz = z - HALF, r = Math.hypot(wx, wz), i = z * S + x, away = smooth(20, 42, r)
    let y = h[i] + away * (fbm(wx * .035, wz * .035) * 4.2 + fbm(wx * .11 + 5, wz * .11) * 1.1)
    y += smooth(62, 112, r + fbm(wx * .03 + 40, wz * .03) * 14) * 15 // Randhügel
    y -= smooth(2.6, .4, pathDist(wx, wz)) * .22
    out[i] = y
  }
  const base = out[HALF * S + HALF]; let lo = 1e9, hi = -1e9; out.forEach(v => { lo = Math.min(lo, v); hi = Math.max(hi, v) })
  const q = new Uint16Array(S * S); out.forEach((v, i) => q[i] = (v - lo) / (hi - lo) * 65535)
  fs.writeFileSync(OUT + '/height.bin', Buffer.from(q.buffer)); fs.writeFileSync(OUT + '/height.json', JSON.stringify({ size: S, half: HALF, min: lo, max: hi, paths: PATHS }))
  console.log('Höhe', lo.toFixed(2), hi.toFixed(2), 'Mitte', base.toFixed(2))
  await sharp(Buffer.from(Uint8Array.from(q, v => v >> 8)), { raw: { width: S, height: S, channels: 1 } }).png().toFile('cache/height.png')
}

// ---------------------------------------------------------------- Bäume
const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene('world'), mats = {}
const mat = n => mats[n] ||= doc.createMaterial(n)
function addMesh(name, parts) {
  const m = doc.createMesh(name); let t = 0
  for (const [mn, g] of parts) {
    if (!g || !g.idx.length) continue
    const n = g.pos.length / 3, p = doc.createPrimitive().setMaterial(mat(mn)); t += g.idx.length / 3
    const a = (ty, arr) => doc.createAccessor().setType(ty).setArray(arr).setBuffer(buf)
    p.setAttribute('POSITION', a('VEC3', new Float32Array(g.pos))).setAttribute('NORMAL', a('VEC3', new Float32Array(g.nor))).setAttribute('TEXCOORD_0', a('VEC2', new Float32Array(g.uv)))
    if (g.col) { const c = a('VEC3', new Uint8Array(g.col.map(v => Math.round(Math.min(1, Math.max(0, v)) * 255)))); c.setNormalized(true); p.setAttribute('COLOR_0', c) }
    p.setIndices(a('SCALAR', n > 65535 ? new Uint32Array(g.idx) : new Uint16Array(g.idx))); m.addPrimitive(p)
  }
  scene.addChild(doc.createNode(name).setMesh(m)); console.log(name.padEnd(14), (t | 0) + ' Dreiecke')
}
// Astkarte: origin -> Richtung d, Breite w; seg Längssegmente, V-Faltung, Durchhang; col = [ao, windflex, zufall]
function card(g, cell, o, d, up, L, W, seg, r, { fold = .22, droop = .12, ao = [.55, 1], axis, flex = 1 }) {
  const side = V.norm(V.cross(d, up)), n0 = V.norm(V.cross(side, d)), b = g.pos.length / 3, cx = cell % 2, cy = cell >> 1, flip = r() < .5 ? -1 : 1, rnd = r()
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, c = V.add(V.add(o, d, L * t), [0, -1, 0], L * droop * t * t)
    for (const s of [-1, 0, 1]) {
      const p = V.add(V.add(c, side, s * W / 2), n0, -Math.abs(s) * W * fold)
      const out = V.norm([p[0] - axis[0], .35 * V.len([p[0] - axis[0], 0, p[2] - axis[1]]), p[2] - axis[1]])
      g.pos.push(...p); g.nor.push(...V.norm(V.add(V.mul(V.add(n0, side, s * .35), .55), out, .75)))
      g.uv.push((cx + .004 + t * .985) / 2, (cy + .5 + s * flip * .492) / 4); g.col.push(ao[0] + (ao[1] - ao[0]) * t, flex * (.15 + .85 * t), rnd)
    }
  }
  for (let i = 0; i < seg; i++) for (const s of [0, 1]) { const a = b + i * 3 + s; g.idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4) }
}
const empty = () => ({ pos: [], nor: [], uv: [], col: [], idx: [] })
function trunkOf(id, m, scaleY = 1) {
  const i0 = inst(nodes['prototype_' + id])[0], g = prim(primOf(id, m), v => v.map(a => a * i0.s[0])); let lo = 1e9, hi = -1e9
  for (let i = 1; i < g.pos.length; i += 3) { lo = Math.min(lo, g.pos[i]); hi = Math.max(hi, g.pos[i]) }
  const ax = Array.from({ length: 24 }, () => [0, 0, 0, 0]); for (let i = 0; i < g.pos.length; i += 3) { const k = Math.min(23, (g.pos[i + 1] - lo) / (hi - lo) * 24 | 0); ax[k][0] += g.pos[i]; ax[k][1] += g.pos[i + 2]; ax[k][2]++ }
  for (let k = 0; k < 24; k++) if (ax[k][2]) { ax[k][0] /= ax[k][2]; ax[k][1] /= ax[k][2] } else { ax[k] = [...(ax[k - 1] || [0, 0, 0, 0])] }
  const [bx, bz] = ax[3]; for (let i = 0; i < g.pos.length; i += 3) { g.pos[i] -= bx; g.pos[i + 1] -= lo; g.pos[i + 2] -= bz } ax.forEach(a => { a[0] -= bx; a[1] -= bz })
  const H = hi - lo; let rad = 0, c = 0; for (let i = 0; i < g.pos.length; i += 3) if (g.pos[i + 1] > 1.2 && g.pos[i + 1] < 2.4) { rad += Math.hypot(g.pos[i] - ax[2][0], g.pos[i + 2] - ax[2][1]); c++ }
  return { g, H, lo, off: [bx, lo, bz], rad: c ? rad / c : .15, axis: y => { const f = Math.min(22.99, Math.max(0, y / H * 24 - .5)), k = f | 0, t = f - k; return [ax[k][0] + (ax[k + 1][0] - ax[k][0]) * t, ax[k][1] + (ax[k + 1][1] - ax[k][1]) * t] } }
}
const meta = { trees: {} }
function fir(name, tr, matName, { seed, start, Lmax, scale = 1, dens = 7, deadN = 12 }) {
  const r0 = rng(seed), top = tr.H * 1.02, br = [], sc = v => v.map(a => a * scale); let az = 0
  const n = (top - start) * dens | 0
  for (let i = 0; i < n; i++) { const t = (i + r0() * .8) / n; az += 2.399 + (r0() - .5) * .5; br.push({ y: start + (top - start) * t, t, az, L: (Lmax * Math.pow(1 - t, .72) * (.72 + r0() * .5) + .35) * (t < .08 ? .7 : 1), k: r0(), cell: r0() * 4 | 0, dead: t < .16 && r0() < .3 }) }
  for (let i = 0; i < deadN; i++) br.push({ y: 1.9 + r0() * (start - 1.6), t: 0, az: r0() * 6.28, L: .7 + r0() * 1.3, k: r0(), cell: r0() < .93 ? 6 : 7, dead: true })
  for (const [lod, seg, keep, grow] of [[0, 3, 1, 1], [1, 1, .62, 1.22], [2, 1, .3, 1.75]]) {
    const g = empty(), r = rng(seed + 9)
    for (const b of br) {
      if (b.k > keep || (b.dead && lod === 2)) { r(); continue }
      const [ax, azz] = tr.axis(b.y), pitch = b.cell > 5 ? -.12 : -.34 + b.t * 1.05 + (b.k - .5) * .25, d = V.norm([Math.cos(b.az) * Math.cos(pitch), Math.sin(pitch), Math.sin(b.az) * Math.cos(pitch)])
      const L = b.L * (b.dead ? 1 : grow), W = L * (b.cell > 5 ? .5 : .56) * (lod ? 1.08 : 1)
      card(g, b.cell, [ax, b.y, azz], d, V.norm([(b.k - .5) * .5, 1, (r() - .5) * .5]), L, W, seg, r, { axis: [ax, azz], droop: b.cell > 5 ? .05 : .16 - b.t * .2, ao: [.35, .82 + b.t * .18], flex: L / 3 })
    }
    for (const a of [0, 1.57]) { const [ax, azz] = tr.axis(tr.H); card(g, 0, [ax, tr.H - 1.1, azz], [0, 1, 0], [Math.cos(a), 0, Math.sin(a)], 1.7 * (lod ? 1.2 : 1), .8 * (lod ? 1.3 : 1), 1, r, { axis: [ax, azz], droop: 0, fold: 0, ao: [.8, 1] }) }
    for (const q of [g, null]) if (q) q.pos = q.pos.map(v => v * scale)
    const tg = lod === 0 ? tr.g : simplify(tr.g, lod === 1 ? 320 : 70, .5), T = { ...tg, pos: tg.pos.map(v => v * scale) }
    addMesh(`${name}_L${lod}`, [[matName, T], ['needles', g]])
  }
  meta.trees[name] = { h: tr.H * scale, r: tr.rad * scale, crown: Lmax * scale }
}
function pine(name, id, matName, { seed, cellSize, L, trunk, scale = 1, barkTris }) {
  const tr = trunkOf(id, trunk), i0 = inst(nodes['prototype_' + id])[0], xf = v => V.sub(v.map(a => a * i0.s[0]), tr.off), tw = prim(primOf(id, 'pine_twig'), xf), bk = prim(primOf(id, 'pine_bark'), xf), grid = new Map(), r0 = rng(seed)
  for (let i = 0; i < tw.idx.length; i += 3) { const c = [0, 1, 2].map(k => (tw.pos[tw.idx[i] * 3 + k] + tw.pos[tw.idx[i + 1] * 3 + k] + tw.pos[tw.idx[i + 2] * 3 + k]) / 3), key = c.map(v => Math.floor(v / cellSize)).join(); const e = grid.get(key) || [0, 0, 0, 0]; e[0] += c[0]; e[1] += c[1]; e[2] += c[2]; e[3]++; grid.set(key, e) }
  const cl = [...grid.values()].filter(e => e[3] > 14).map(e => ({ p: [e[0] / e[3], e[1] / e[3], e[2] / e[3]], n: e[3], k: r0() }))
  const top = Math.max(...cl.map(c => c.p[1])), rmax = Math.max(...cl.map(c => Math.hypot(c.p[0], c.p[2])))
  for (const [lod, seg, keep, grow, bt] of [[0, 2, .95, 1, barkTris], [1, 1, .5, 1.35, barkTris * .22 | 0], [2, 1, .2, 2.05, 0]]) {
    const g = empty(), r = rng(seed + 3)
    for (const c of cl) {
      if (c.k > keep) { r(); continue }
      const [ax, az] = tr.axis(c.p[1] - .6), out = [c.p[0] - ax, 0, c.p[2] - az], rr = V.len(out), a = r() * 6.28
      const d = V.norm(V.add(V.add(V.norm(out), [Math.cos(a), 0, Math.sin(a)], rr < .7 ? 1.4 : .55), [0, 1, 0], .12 + r() * .45 + (c.p[1] > top - 1.5 ? 1 : 0))), l = L * (.8 + r() * .45) * grow
      card(g, 4 + (r() < .5 ? 1 : 0), V.add(c.p, d, -l * .62), d, V.norm([r() - .5, .9, r() - .5]), l, l * .56, seg, r, { axis: [ax, az], droop: .06, ao: [.42 + rr / rmax * .3, .62 + .38 * Math.min(1, rr / rmax + (c.p[1] / top) * .4)], flex: rr / rmax })
    }
    g.pos = g.pos.map(v => v * scale)
    const T = lod === 0 ? tr.g : simplify(tr.g, lod === 1 ? 320 : 70, .5), parts = [[matName, { ...T, pos: T.pos.map(v => v * scale) }]]
    if (bt) { const B = simplify(bk, bt, .9); parts.push(['bark', { ...B, pos: B.pos.map(v => v * scale) }]) }
    parts.push(['needles', g]); addMesh(`${name}_L${lod}`, parts)
  }
  meta.trees[name] = { h: top * scale, r: tr.rad * scale, crown: rmax * scale }
}
fir('firA', trunkOf('0023', 'fir_trunk'), 'trunkB', { seed: 11, start: 4.6, Lmax: 2.9 })
fir('firB', trunkOf('0058', 'fir_trunk'), 'trunkA', { seed: 23, start: 3.4, Lmax: 2.7 })
fir('firC', trunkOf('0092', 'pine_trunk'), 'trunkC', { seed: 37, start: 6.2, Lmax: 3.1 })
fir('firS', trunkOf('0058', 'fir_trunk'), 'trunkA', { seed: 51, start: 1.5, Lmax: 3.8, scale: .36, dens: 5.5, deadN: 0 })
pine('pineA', '0184', 'trunkC', { seed: 5, cellSize: .82, L: 1.7, trunk: 'pine_trunk', barkTris: 3200 })
pine('pineB', '0181', 'trunkC', { seed: 6, cellSize: .82, L: 1.7, trunk: 'pine_trunk', barkTris: 3200 })
// Jungpflanzen: reine Kartenbäumchen
{ const r = rng(77); for (const k of [0, 1]) { const g = empty(), H = 1.5 + k * .7, tr = { axis: () => [0, 0] }; for (let i = 0; i < 26; i++) { const t = (i + r()) / 26, az = i * 2.399, p = -.05 + t * .8, l = (1 - t) * .72 * (1 + k * .3) + .16; card(g, r() * 4 | 0, [0, .12 + t * (H - .3), 0], V.norm([Math.cos(az) * Math.cos(p), Math.sin(p), Math.sin(az) * Math.cos(p)]), [0, 1, 0], l, l * .6, 1, r, { axis: [0, 0], ao: [.4, 1], flex: .5 }) } for (const a of [0, 1.57]) card(g, 2, [0, H - .5, 0], [0, 1, 0], [Math.cos(a), 0, Math.sin(a)], .7, .3, 1, r, { axis: [0, 0], droop: 0, fold: 0 }); addMesh('sapling' + k, [['needles', g]]) } }

// ---------------------------------------------------------------- Bodendetails, Ruinen, Requisiten
const proto = (name, id, m, k = 1) => { const s = inst(nodes['prototype_' + id])[0].s[0] * k, g = prim(primOf(id), v => v.map(a => a * s)); let lo = 1e9; for (let i = 1; i < g.pos.length; i += 3) lo = Math.min(lo, g.pos[i]); for (let i = 1; i < g.pos.length; i += 3) g.pos[i] -= lo; addMesh(name, [[m, g]]) }
proto('fern0', '0109', 'fern', 1.55); proto('fern1', '0110', 'fern', 1.55); proto('fern2', '0111', 'fern', 1.55)
proto('sticks0', '0196', 'sticks', 1.6); proto('sticks1', '0197', 'sticks', 1.6); proto('log', '0199', 'log', 1); proto('roots', '0188', 'roots', 1)
for (const [i, id] of ['0133', '0135', '0142', '0151'].entries()) proto('grass' + i, id, 'grass', 1.9)
{ const g = { pos: [-.5, 0, -.5, .5, 0, -.5, .5, 0, .5, -.5, 0, .5], nor: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], uv: [0, 0, 1, 0, 1, 1, 0, 1], idx: [0, 2, 1, 0, 3, 2] }; addMesh('cover', [['cover', g]]) }
for (const [name, id, m] of [['ruin1', '0236', 'ruin1'], ['ruin2', '0235', 'ruin2'], ['ruin3', '0234', 'ruin3']]) {
  const I = inst(nodes['prototype_' + id]); const g = prim(primOf(id), v => v)
  // Lokale Geometrie in Metern (ohne Rotation/Translation), Platzierung in meta
  g.pos = g.pos.map((v, i) => v * I[0].s[i % 3]); addMesh(name, [[m, g]])
  meta[name] = I.map(t => ({ t: V.add(t.t, OFF), r: t.r, s: t.s[0] / I[0].s[0] }))
}
{ const d = await (await io()).read(BARREL), gs = []; for (const n of d.getRoot().listNodes()) if (n.getMesh()) for (const p of n.getMesh().listPrimitives()) { const M = n.getWorldMatrix(); gs.push(prim(p, v => [M[0] * v[0] + M[4] * v[1] + M[8] * v[2] + M[12], M[1] * v[0] + M[5] * v[1] + M[9] * v[2] + M[13], M[2] * v[0] + M[6] * v[1] + M[10] * v[2] + M[14]])) } const g = merge(gs), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; g.pos.forEach((v, i) => { lo[i % 3] = Math.min(lo[i % 3], v); hi[i % 3] = Math.max(hi[i % 3], v) }); const k = .9 / (hi[1] - lo[1]); g.pos = g.pos.map((v, i) => (v - (i % 3 === 1 ? lo[1] : (lo[i % 3] + hi[i % 3]) / 2)) * k); addMesh('barrel', [['barrel', simplify(g, 2600, .05)]]) }
fs.writeFileSync(OUT + '/world.json', JSON.stringify(meta))
await doc.transform(dedup({ propertyTypes: ['Accessor'] }), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 13, quantizeColor: 8 }), reorder({ encoder: MeshoptEncoder }))
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER })
const W = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
await W.write(OUT + '/world.glb', doc); log(OUT + '/world.glb')

// ---------------------------------------------------------------- Soldat (ohne eingebettete Texturen)
{
  const d = await (await io()).read(SOLDIER)
  for (const m of d.getRoot().listMaterials()) m.setBaseColorTexture(null).setNormalTexture(null)
  for (const a of d.getRoot().listAnimations()) if (a.getName() === 'TPose') continue
  await d.transform(prune({ keepLeaves: true, keepAttributes: true }), dedup()); d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
  await W.write(OUT + '/soldier.glb', d); log(OUT + '/soldier.glb')
}
