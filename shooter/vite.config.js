import fs from 'node:fs'
import path from 'node:path'

// .glb, .hdr und .bin im Build durch Base64-JSON ersetzen; Gegenstück: src/gfx/bin.js
const base64 = () => { let out; return {
  name: 'binaer-als-json', apply: 'build', configResolved(c) { out = path.resolve(c.root, c.build.outDir, 'assets') },
  closeBundle() { for (const f of fs.readdirSync(out)) if (/\.(glb|hdr|bin)$/.test(f)) { const p = path.join(out, f); fs.writeFileSync(p + '.json', JSON.stringify(fs.readFileSync(p).toString('base64'))); fs.unlinkSync(p) } }
} }
export default { base: './', plugins: [base64()], build: { target: 'safari16', assetsInlineLimit: 0, chunkSizeWarningLimit: 1500 } }
