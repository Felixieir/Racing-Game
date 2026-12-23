// Screenshot helper: node src/graphics/dev/tools/shoot.mjs out.png "page.html?query" [out2.png "..."] [--w=1280 --h=720]
// Starts Vite in process, renders all pages in parallel tabs, waits for window.__ready and
// fails fast on page errors.
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { createServer } from 'vite'

const { chromium } = createRequire(import.meta.url)('playwright')
const here = path.dirname(fileURLToPath(import.meta.url))
const repo = path.resolve(here, '../../../..')
const args = process.argv.slice(2)
const shots = []
for (let i = 0; i < args.length; i++) {
  if (args[i].startsWith('--')) continue
  shots.push({ out: args[i], url: args[++i] })
}
const flag = (name, fallback) => {
  const hit = args.find(a => a.startsWith(`--${name}=`))
  return hit ? hit.slice(name.length + 3) : fallback
}
const width = +flag('w', 1280)
const height = +flag('h', 720)
const timeout = +flag('timeout', 60000)
const parallel = +flag('parallel', 3)
const server = await createServer({ root: repo, configFile: path.join(repo, 'vite.config.js'), logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } })
await server.listen()
const port = server.httpServer.address().port
const browser = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] })
let failed = false
const seen = new Set()
async function shoot({ out, url }) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: +flag('dpr', 1) })
  let abort
  const broken = new Promise((_, reject) => (abort = reject))
  broken.catch(() => {})
  page.on('console', m => {
    const text = m.text()
    if (text.includes('GPU stall due to ReadPixels') || text.includes('[vite]')) return
    const id = text.slice(0, 400)
    if (seen.has(id)) return
    seen.add(id)
    if (m.type() === 'error' || m.type() === 'warning' || flag('log')) console.log(`[${m.type()}]`, text.slice(0, +flag('chars', 1800)))
  })
  page.on('pageerror', e => abort(new Error(e.stack || e.message)))
  page.on('response', r => r.status() >= 400 && !r.url().includes('favicon') && abort(new Error(`${r.status()} ${r.url()}`)))
  const t = Date.now()
  try {
    await page.goto(`http://127.0.0.1:${port}/src/graphics/dev/${url}`)
    await Promise.race([page.waitForFunction(() => window.__ready === true, null, { timeout }), broken])
  } catch (e) {
    failed = true
    console.log('[failed]', url, String(e.message).slice(0, 2500))
  }
  const info = await page.evaluate(() => window.__info || null).catch(() => null)
  await page.screenshot({ path: out }).catch(() => {})
  console.log(out, `${((Date.now() - t) / 1000).toFixed(1)}s`, info ? JSON.stringify(info) : '')
  await page.close()
}
const queue = [...shots]
await Promise.all(Array.from({ length: Math.min(parallel, shots.length) }, async () => {
  while (queue.length) await shoot(queue.shift())
}))
await browser.close()
await server.close()
process.exit(failed ? 1 : 0)
