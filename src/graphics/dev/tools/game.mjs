// Integration check against a checkout of the game itself:
//   node src/graphics/dev/tools/game.mjs <checkout> <out prefix> [--mode=circuit] [--track=ridge]
//        [--weather=clear] [--seconds=4] [--car=apex-01] [--menu=1] [--w= --h= --dpr=]
// Copies this folder into the checkout, builds it for production, plays with real input and
// stores screenshots of menu and race. Reports console errors and frame times.
import { cpSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { opt, positional } from './args.mjs'

const [root, out] = positional
const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const target = path.join(root, 'src/graphics')
rmSync(target, { recursive: true, force: true })
cpSync(here, target, { recursive: true, filter: f => !f.startsWith(path.join(here, 'dev')) })
const load = createRequire(path.join(path.resolve(root), 'package.json'))
const { build, preview } = await import(pathToFileURL(load.resolve('vite')).href.replace('index.cjs', 'dist/node/index.js'))
if (opt.build !== '0') await build({ root, base: '/Racing-Game/', logLevel: 'error' })
const server = await preview({ root, base: '/Racing-Game/', logLevel: 'error', preview: { host: '127.0.0.1', port: +(opt.port || 4317), strictPort: false } })
const { chromium } = createRequire(import.meta.url)('playwright')
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: +(opt.w || 1180), height: +(opt.h || 820) }, deviceScaleFactor: +(opt.dpr || 1) })
const errors = []
page.on('pageerror', e => errors.push(e.message))
page.on('console', m => m.type() === 'error' && errors.push(m.text()))
const click = id => page.locator(`[data-action="${id}"]`).first().click()
let failed = false
try {
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForSelector('h1')
  await page.waitForTimeout(2500)
  if (opt.menu !== '0') {
    await page.screenshot({ path: `${out}-menu.png` })
    if (opt.car) {
      await click('dealer')
      await page.selectOption('#model', opt.car)
      await page.waitForTimeout(2500)
      await page.screenshot({ path: `${out}-dealer.png` })
      await click('home')
    }
  }
  if (opt.seconds !== '0') {
    await click('mode:' + (opt.mode || 'circuit')).catch(() => {})
    await click('setup')
    for (const [id, value] of [['trackId', opt.track], ['weather', opt.weather]]) if (value) await page.selectOption('#' + id, value).catch(e => console.log('option', id, e.message.split('\n')[0]))
    await click('close')
    await click('start')
    await page.waitForSelector('#speed')
    await page.keyboard.down('w')
    const t0 = Date.now()
    const limit = (+(opt.seconds || 4)) * 1000
    await page.waitForTimeout(limit)
    await page.screenshot({ path: `${out}-race.png` })
    console.log('speed after', Date.now() - t0, 'ms:', await page.locator('#speed').textContent())
    await page.keyboard.up('w')
  }
} catch (e) {
  failed = true
  console.log('failed:', e.message.split('\n')[0])
} finally {
  if (errors.length) console.log('console errors:', [...new Set(errors)].slice(0, 8))
  await browser.close()
  await server.close()
}
process.exit(failed || errors.length ? 1 : 0)
