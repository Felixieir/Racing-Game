// Gemeinsame Helfer der Asset-Pipeline (nur Build-Zeit, nicht Teil des Spiels).
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import sharp from 'sharp'

const require = createRequire(import.meta.url)
let basis
async function getBasis() {
  if (basis) return basis
  const dir = path.dirname(require.resolve('three')) + '/../examples/jsm/libs/basis/'
  // Emscripten-Glue ist CommonJS-artig, liegt aber in einem ESM-Paket: isoliert auswerten.
  const src = fs.readFileSync(dir + 'basis_transcoder.js', 'utf8')
  const mod = { exports: {} }
  new Function('module', 'exports', 'require', '__dirname', '__filename', src)(mod, mod.exports, require, dir, dir + 'basis_transcoder.js')
  basis = await mod.exports({ wasmBinary: fs.readFileSync(dir + 'basis_transcoder.wasm') })
  basis.initializeBasis()
  return basis
}
export async function decodeKTX2(bytes) {
  const B = await getBasis()
  const f = new B.KTX2File(new Uint8Array(bytes))
  if (!f.isValid()) throw new Error('KTX2 ungültig')
  const width = f.getWidth(), height = f.getHeight()
  f.startTranscoding()
  const RGBA32 = 13
  const out = new Uint8Array(f.getImageTranscodedSizeInBytes(0, 0, 0, RGBA32))
  if (!f.transcodeImage(out, 0, 0, 0, RGBA32, 0, -1, -1)) throw new Error('Transcoding fehlgeschlagen')
  f.close(); f.delete()
  return { data: Buffer.from(out), width, height }
}
export async function io() {
  await MeshoptDecoder.ready
  return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
}
export function raw({ data, width, height }) { return sharp(data, { raw: { width, height, channels: 4 } }) }
export { sharp }
