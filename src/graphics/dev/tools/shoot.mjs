// Screenshot helper: node src/graphics/dev/tools/shoot.mjs out.png "lab query" [width] [height]
// Starts Vite in process, opens a page of the lab and waits for window.__ready.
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
const server = await createServer({ root: repo, configFile: path.join(repo, 'vite.config.js'), logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } })
await server.listen()
const port = server.httpServer.address().port
const browser = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] })
let failed = false
for (const { out, url } of shots) {
  const page = await browser.newPage({ viewport: { width, height } })
  page.on('console', m => {
    if (m.type() === 'error' || m.type() === 'warning' || flag('log')) console.log(`[${m.type()}]`, m.text().slice(0, 1800))
  })
  page.on('pageerror', e => {
    failed = true
    console.log('[pageerror]', e.stack || e.message)
  })
  const t = Date.now()
  await page.goto(`http://127.0.0.1:${port}/src/graphics/dev/${url}`)
  try {
    await page.waitForFunction(() => window.__ready === true, null, { timeout: +flag('timeout', 240000) })
  } catch (e) {
    failed = true
    console.log('timeout waiting for', url)
  }
  const info = await page.evaluate(() => window.__info || null)
  await page.screenshot({ path: out })
  console.log(out, `${((Date.now() - t) / 1000).toFixed(1)}s`, info ? JSON.stringify(info) : '')
  await page.close()
}
await browser.close()
await server.close()
process.exit(failed ? 1 : 0)
