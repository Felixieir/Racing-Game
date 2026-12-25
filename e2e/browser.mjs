import { chromium, webkit } from 'playwright'
import { preview } from 'vite'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const safariEngine = process.env.BROWSER === 'webkit'
const browser = await (safariEngine ? webkit : chromium).launch(
  safariEngine
    ? {}
    : {
        executablePath: process.env.CHROMIUM,
        args: ['--enable-unsafe-swiftshader'],
      },
)
const server = await preview({ base: '/Racing-Game/', preview: { host: '127.0.0.1', port: 4317 } })
const page = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true })
const errors = []
page.on('pageerror', (err) => errors.push(err.message))
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text())
})
page.on('response', (response) => {
  if (response.status() >= 400) errors.push(response.url())
})
const button = (id) => page.locator(`[data-action="${id}"]`).first()
const click = async (id) => {
  await button(id).click()
  await page.waitForSelector('#loading', { state: 'hidden', timeout: 120000 })
  if (['start', 'restart', 'advance'].includes(id) || id.startsWith('event:')) {
    await page.waitForSelector('#app.race:not([inert]) #speed', { timeout: 60000 })
  }
}
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('apex.profile.v1')))
const speed = () =>
  page.waitForFunction(() => Number(document.querySelector('#speed')?.textContent) > 10, null, {
    timeout: 90000,
  })
try {
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForSelector('h1')
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [1024, 768],
    [1440, 900],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height })
    const cut = await page.evaluate(() =>
      [...document.querySelectorAll('header button,.feature button,.rail button')].some((b) => {
        const r = b.getBoundingClientRect()
        return r.left < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.top < 0
      }),
    )
    assert.equal(cut, false, 'Clipped navigation ' + width)
  }
  for (let i = 0; i < 8; i++) await click('next')
  assert.equal(await page.locator('h1').textContent(), 'Rundstrecke')
  await click('setup')
  await page.selectOption('#trackId', 'metro')
  await page.selectOption('#weather', 'night')
  await page.selectOption('#laps', '3')
  await click('close')
  assert.match(await page.locator('.meta').innerText(), /Neonhafen.*3 Runden.*Nacht/is)
  await click('settings')
  await page.selectOption('#quality', process.env.APEX_QUALITY || 'lite')
  await page.selectOption('#difficulty', 'easy')
  const download = page.waitForEvent('download')
  await click('export')
  const buffer = await readFile(await (await download).path())
  assert.equal(JSON.parse(buffer).settings.difficulty, 'easy')
  await page.selectOption('#difficulty', 'hard')
  await page.setInputFiles('#file', { name: 'save.json', buffer, mimeType: 'application/json' })
  await click('confirm')
  assert.equal((await saved()).settings.difficulty, 'easy')
  await page.reload()
  await click('career')
  assert.equal(await page.locator('.event').count(), 10)
  assert.ok(await button('event:event-10').isDisabled())
  await click('cup:4')
  assert.equal(await page.locator('.event:disabled').count(), 10)
  console.log('Menus, responsive navigation and save round trip OK')
  await click('dealer')
  await page.selectOption('#model', 'apex-02')
  await click('buy')
  assert.equal((await saved()).carId, 'apex-02')
  await click('garage')
  await click('tab:style')
  await page.selectOption('#spoiler', '2')
  await page.reload()
  assert.equal((await saved()).owned['apex-02'].spoiler, 2)
  console.log('Purchase, cosmetics and reload OK')
  await click('start')
  await page.evaluate(() => {
    const samples = []
    window.framesSampled = samples
    function measure(t) {
      samples.push(t)
      if (samples.length < 90) requestAnimationFrame(measure)
    }
    requestAnimationFrame(measure)
  })
  if (!safariEngine) {
    const client = await page.context().newCDPSession(page)
    const points = await page.evaluate(() =>
      ['KeyW', 'KeyD'].map((key, id) => {
        const r = document.querySelector('[data-key="' + key + '"]').getBoundingClientRect()
        return { id, x: r.x + r.width / 2, y: r.y + r.height / 2 }
      }),
    )
    const touch = (type, touchPoints) => client.send('Input.dispatchTouchEvent', { type, touchPoints })
    await touch('touchStart', points)
    await page.waitForFunction(() => document.querySelectorAll('.pressed').length === 2)
    const left = await page.locator('[data-key="KeyA"]').boundingBox()
    await touch('touchMove', [points[0], {id: 1, x: left.x+left.width/2, y: left.y+left.height/2}])
    await page.waitForFunction(() => document.querySelector('[data-key="KeyA"].pressed') && document.querySelector('[data-key="KeyW"].pressed'))
    await touch('touchEnd', [])
    await page.waitForFunction(() => document.querySelectorAll('.pressed').length === 0)
    await touch('touchStart', [points[0]])
    await speed()
    await touch('touchEnd', [])
    console.log('Two simultaneous touch contacts and acceleration OK')
  } else {
    await page.keyboard.down('w')
    await speed()
    await page.keyboard.up('w')
  }
  console.log(
    'Race rAF sample, 844×390:',
    await page.evaluate(() => {
      const times = window.framesSampled
      return {
        frames: times.length,
        meanFPS: Math.round(((times.length - 1) * 1000) / (times.at(-1) - times[0])),
      }
    }),
  )
  await click('camera')
  await page.keyboard.press('Escape')
  await page.waitForSelector('dialog[open]')
  await click('leave')
  await click('mode:drag')
  await click('start')
  await page.keyboard.down('w')
  await page.keyboard.down('Shift')
  await page.waitForSelector('dialog[open] [data-action=restart]', { timeout: 150000 })
  await page.keyboard.up('Shift')
  await page.keyboard.up('w')
  assert.ok((await saved()).records['quick-drag-coast-sunset-1']?.time > 0)
  await click('restart')
  await click('pause')
  await click('leave')
  await click('career')
  await click('event:event-02')
  await page.keyboard.down('w')
  await page.keyboard.down('Shift')
  await page.waitForSelector('dialog[open] [data-action=advance]', { timeout: 150000 })
  await page.keyboard.up('Shift')
  await page.keyboard.up('w')
  assert.equal((await saved()).records['event-02'].won, true)
  assert.ok((await saved()).xp > 0)
  await click('advance')
  await page.waitForSelector('#rank:text-is("Zeitfahren")', { timeout: 60000 })
  assert.equal(await page.locator('#rank').textContent(), 'Zeitfahren')
  await click('pause')
  await click('leave')
  assert.ok((await page.locator('.event.won').count()) > 0)
  console.log('Career win, payout and next event OK')
  assert.deepEqual(errors, [])
  console.log('Pause, drag finish, PB, restart and console OK')
} finally {
  if (errors.length) console.error(errors)
  await browser.close()
  await server.close()
}
