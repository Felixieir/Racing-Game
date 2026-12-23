// Drives the public interface through many sessions and checks the contract at run time:
// no GL errors, no leaks after dispose, no writes to camera or state, late frames ignored.
//   node src/graphics/dev/tools/soak.mjs [--sets=ridge:clear,coast:night:countdown] [--quality=medium] [--steps=40]
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { createServer } from 'vite'
import { opt } from './args.mjs'

const { chromium } = createRequire(import.meta.url)('playwright')
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..')
const f = { sets: 'ridge:clear,ridge:rain,forest:sunset,preview:clear', quality: 'low', steps: 30, w: 480, h: 270, ...opt }
const server = await createServer({ root: repo, configFile: path.join(repo, 'vite.config.js'), logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } })
await server.listen()
const browser = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: +f.w, height: +f.h } })
const problems = []
page.on('pageerror', e => problems.push(e.stack || e.message))
page.on('console', m => m.type() === 'error' && !m.text().includes('favicon') && problems.push(m.text().slice(0, 600)))
await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/src/graphics/dev/index.html?hold&auto=1&track=preview&cars=0&quality=${f.quality}`)
await page.waitForFunction(() => window.__ready, null, { timeout: 60000 })
const report = await page.evaluate(
  async ({ sets, steps, quality }) => {
    const { lab } = window
    const { renderer } = lab
    const out = []
    const memory = () => ({ ...renderer.info.memory, programs: renderer.info.programs.length })
    const deep = o => JSON.stringify(o, (k, v) => (k === 'camera' ? undefined : v))
    for (const set of sets.split(',')) {
      const [track, weather, phase = 'racing'] = set.split(':')
      Object.assign(lab.opt, { track, weather, phase, rain: weather === 'rain' ? 1 : 0, cars: phase === 'menu' ? 0 : 4, quality })
      lab.restart()
      const first = lab.firstMs
      let slow = 0
      for (let i = 0; i < steps; i++) slow = Math.max(slow, lab.step(1 / 30))
      // the module must neither write to the frame nor to the camera
      const cam = lab.state.camera
      const before = deep(lab.state) + [...cam.position, ...cam.quaternion, cam.fov, cam.near, cam.far]
      lab.graphics.update(lab.state, 1 / 60)
      const same = before === deep(lab.state) + [...cam.position, ...cam.quaternion, cam.fov, cam.near, cam.far]
      // cars leave and return, models and colours change while running
      const cars = lab.state.cars
      lab.state.cars = cars.slice(0, 1)
      lab.graphics.update(lab.state, 1 / 60)
      lab.state.cars = cars.map((c, i) => ({ ...c, vehicleId: 'apex-' + String(1 + ((i * 5 + 11) % 25)).padStart(2, '0'), color: '#22aa88', rims: 2, spoiler: 1 }))
      lab.graphics.update(lab.state, 1 / 60)
      renderer.render(lab.scene, cam)
      const live = memory()
      const calls = renderer.info.render.calls
      const triangles = renderer.info.render.triangles
      const { graphics, scene, state } = lab
      graphics.dispose()
      graphics.dispose()
      graphics.update(state, 1 / 60) // late call after disposal
      const left = scene.children.length
      renderer.render(scene, cam)
      const error = renderer.getContext().getError()
      out.push({ set, firstMs: Math.round(first), slowUpdate: +slow.toFixed(1), calls, triangles, live, after: memory(), untouched: same, left, env: !!scene.environment, error })
      await new Promise(r => setTimeout(r, 0))
    }
    return out
  },
  { sets: f.sets, steps: +f.steps, quality: f.quality }
)
await browser.close()
await server.close()
let bad = problems.length
// the renderer keeps the planes, one target and two programs of its own environment filter
const FILTER = { geometries: 11, textures: 1, programs: 3 }
for (const r of report) {
  const leak = Object.keys(FILTER).some(k => r.after[k] > FILTER[k]) || r.left || r.env
  const ok = r.untouched && !r.error && !leak
  if (!ok) bad++
  console.log(ok ? 'ok  ' : 'FAIL', r.set, JSON.stringify(r))
}
for (const p of problems) console.log('[page]', p)
process.exit(bad ? 1 : 0)
