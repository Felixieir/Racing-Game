import './ui/style.css'
import './ui/race.css'
import { createRace } from './game/sim.js'
import {
  level,
  load,
  spec,
  quickEvent,
  save,
  reward,
  events,
  cars,
  buy,
  upgrade,
  importSave,
  unlocked,
} from './game/profile.js'
import { createView, detailedGraphics, qualityOptions } from './view.js'
import { controls } from './input.js'
import { createAudio } from './audio.js'
import { menu, cups, setup, settings, popup } from './ui/menu.js'
import { ids, loop, btn, logo, trackName } from './ui/common.js'
import { hud, pauseMenu, results } from './ui/hud.js'

const app = document.querySelector('#app')
const dialog = document.querySelector('#dialog')
const canvas = document.querySelector('#scene')
const loading = document.createElement('div')
loading.id = 'loading'
loading.setAttribute('role', 'status')
loading.hidden = true
document.body.append(loading)
const audio = createAudio()
let profile = load()
const ui = {
  page: 'home',
  quick: quickEvent('circuit', 'coast'),
  cup: cups[0],
  model: profile.carId,
  tab: 'tuning',
}
let view,
  race,
  preview,
  event,
  drawHud,
  acc = 0,
  last = 0,
  toastTimer,
  staged,
  lastPreview = 0
const input = controls(action, () => race && !race.state.result && !dialog.open)
const unlock = () => audio.unlock(profile.settings)
addEventListener('pointerdown', unlock)
addEventListener('keydown', unlock)

function toast(text) {
  const box = document.querySelector('#message')
  box.textContent = text
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (box.textContent = ''), 3000)
}
function persist() {
  if (!save(profile)) toast('Speicher nicht verfügbar. Bitte Spielstand exportieren.')
}
function modal(markup) {
  dialog.innerHTML = markup
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
}
function graphics() {
  if (view) return true
  const antialias = profile.settings.quality === 'high' || (profile.settings.quality === 'auto' && !navigator.maxTouchPoints)
  if (!canvas.getContext('webgl2', { antialias, powerPreference: 'high-performance' })) {
    modal(
      popup(
        'WebGL 2 fehlt',
        'Bitte aktiviere die Grafikbeschleunigung oder verwende einen Browser mit WebGL 2.',
      ),
    )
    return false
  }
  view = createView(canvas)
  return true
}
function studio() {
  const car = spec(profile, ui.model)
  if (!preview) {
    preview = createRace(quickEvent('free', 'coast'), car, profile.settings).state
    preview.phase = 'menu'
    Object.assign(preview.cars[0], { position: { x: 0, y: 0, z: 0 }, yaw: 0 })
    view.show(preview, profile.settings)
  }
  Object.assign(preview.cars[0], {
    vehicleId: car.id,
    spec: car,
    color: car.color,
    rims: car.rims,
    spoiler: car.spoiler,
  })
}
function render(page = ui.page) {
  const showroom = page === 'garage' || page === 'dealer'
  if (showroom && !graphics()) return
  const scroll = page === ui.page ? app.querySelector('.page')?.scrollTop : 0
  const tileScroll = app.querySelector('.tiles')?.scrollLeft
  ui.page = page
  app.className = page
  app.innerHTML = menu(profile, ui)
  if (showroom) studio()
  else if (preview) {
    preview = null
    view.dispose()
  }
  const tiles = app.querySelector('.tiles')
  if (tiles) {
    tiles.scrollLeft = tileScroll || 0
    tiles.querySelector('.current').scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  if (page === 'career')
    app.querySelector('.selected').scrollIntoView({ block: 'nearest', inline: 'nearest' })
  if (scroll) app.querySelector('.page').scrollTop = scroll
}
function setMode(mode, key, value) {
  const q = key ? { ...ui.quick, [key]: value } : ui.quick
  ui.quick = quickEvent(mode, q.trackId, q.weather, loop(mode) ? q.laps : 1)
  render()
}
// Give the browser a paint before synchronous world generation and shader compilation.
function prepareScene(label, begin) {
  if (!detailedGraphics || profile.settings.quality === 'lite') return begin()
  loading.innerHTML = logo + '<strong>' + label + ' wird geladen …</strong><i></i>'
  loading.hidden = false
  app.inert = true
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      try {
        begin()
      } catch (error) {
        console.error(error)
        race = preview = drawHud = null
        view?.dispose()
        render('home')
        modal(
          popup('Grafikfehler', 'Wähle in den Einstellungen die Grafikstufe „Kompakt“ und starte erneut.'),
        )
      } finally {
        app.inert = false
        loading.hidden = true
      }
    }),
  )
}
function start(e) {
  if (!e || !unlocked(profile, e) || !graphics()) return
  dialog.close()
  input.clear()
  prepareScene(trackName(e.trackId), () => {
    preview = null
    event = e
    race = createRace(e, spec(profile), profile.settings)
    view.show(race.state, profile.settings)
    app.className = 'race'
    drawHud = hud(app, e, race.state, profile.settings)
    drawHud()
    acc = 0
    last = performance.now()
  })
}
function pause() {
  const s = race.state
  input.clear()
  if (s.phase === 'paused') {
    dialog.close()
    s.phase = s.countdown ? 'countdown' : 'racing'
    last = performance.now()
  } else if (!s.result) {
    s.phase = 'paused'
    modal(pauseMenu(event))
  }
}
function select(id) {
  ui.model = id
  if (ui.page === 'garage') {
    buy(profile, id)
    persist()
  }
  render()
}

function action(command) {
  if (!loading.hidden) return
  const [cmd, arg] = command.split(':')
  if (race) {
    if (cmd === 'pause') pause()
    if (cmd === 'reset') race.resetCar()
    if (cmd === 'camera') view.toggle()
    if (cmd === 'restart') start(event)
    if (cmd === 'advance' && race.state.result?.won) {
      const next = events[events.indexOf(event) + 1]
      if (next && unlocked(profile, next)) {
        ui.cup = next.championship
        start(next)
      }
    }
    if (cmd === 'leave') {
      dialog.close()
      race = null
      drawHud = null
      input.clear()
      view.dispose()
      render()
    }
    return
  }
  switch (cmd) {
    case 'home':
    case 'career':
    case 'garage':
    case 'dealer':
      ui.model = profile.carId
      if ((cmd === 'garage' || cmd === 'dealer') && !preview) {
        prepareScene(cmd === 'garage' ? 'Garage' : 'Fahrzeughändler', () => render(cmd))
      } else render(cmd)
      break
    case 'settings':
      modal(settings(profile, qualityOptions))
      break
    case 'setup':
      modal(setup(profile, ui.quick))
      break
    case 'close':
      dialog.close()
      break
    case 'start':
      start(ui.quick)
      break
    case 'event':
      start(events.find((e) => e.id === arg))
      break
    case 'mode':
      setMode(arg)
      break
    case 'prev':
    case 'next':
      setMode(ids[(ids.indexOf(ui.quick.mode) + (cmd === 'next' ? 1 : -1) + ids.length) % ids.length])
      break
    case 'cup':
      ui.cup = cups[Number(arg)]
      render()
      break
    case 'car': {
      const list = ui.page === 'dealer' ? cars : cars.filter((c) => profile.owned[c.id])
      select(list[(list.findIndex((c) => c.id === ui.model) + Number(arg) + list.length) % list.length].id)
      break
    }
    case 'buy':
      if (buy(profile, ui.model)) {
        persist()
        render()
        toast('Fahrzeug aktiviert')
      }
      break
    case 'upgrade':
      if (upgrade(profile, arg)) {
        persist()
        render()
        toast('Upgrade eingebaut')
      }
      break
    case 'tab':
      ui.tab = arg
      render()
      break
    case 'export': {
      const link = document.createElement('a')
      link.href = URL.createObjectURL(new Blob([JSON.stringify(profile)], { type: 'application/json' }))
      link.download = 'APEX-Spielstand.json'
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 30000)
      break
    }
    case 'import':
      dialog.querySelector('#file').click()
      break
    case 'confirm':
      if (staged) {
        profile = staged
        staged = null
        ui.model = profile.carId
        dialog.close()
        persist()
        render('home')
      }
      break
  }
}
document.addEventListener('click', (e) => {
  const button = e.target.closest('button[data-action]')
  if (button && !button.disabled) action(button.dataset.action)
})
document.addEventListener('input', (e) => {
  const { type, id, value } = e.target
  if (type === 'range') {
    profile.settings[id] = Number(value)
    persist()
  }
  if (type === 'color') {
    profile.owned[ui.model].color = value
    persist()
    studio()
  }
})
document.addEventListener('change', async (e) => {
  const { id, value, files } = e.target
  if (id === 'file' && files[0]) {
    try {
      if (files[0].size > 1000000) throw Error()
      staged = importSave(await files[0].text())
      modal(
        popup(
          'Spielstand ersetzen?',
          `<p>Der aktuelle Fortschritt wird durch den Import mit ${staged.xp} XP ersetzt.</p>${btn('confirm', 'Import bestätigen', 'primary')}`,
        ),
      )
    } catch {
      modal(
        popup(
          'Import fehlgeschlagen',
          'Kein gültiger APEX-Spielstand. Dein bisheriger Fortschritt bleibt erhalten.',
        ),
      )
    }
  } else if (['trackId', 'weather', 'laps', 'activeCar'].includes(id)) {
    if (id === 'activeCar') {
      buy(profile, value)
      persist()
      render()
    } else setMode(ui.quick.mode, id, id === 'laps' ? Number(value) : value)
    modal(setup(profile, ui.quick))
  } else if (id === 'model') select(value)
  else if (['rims', 'spoiler'].includes(id)) {
    profile.owned[ui.model][id] = Number(value)
    persist()
    studio()
  } else if (e.target.tagName === 'SELECT' && Object.hasOwn(profile.settings, id)) {
    profile.settings[id] = id === 'autoGas' ? value === 'true' : value
    persist()
  }
})
dialog.oncancel = (e) => {
  if (race) {
    e.preventDefault()
    action(race.state.result ? 'leave' : 'pause')
  }
}
function autoPause() {
  if (race && !race.state.result && race.state.phase !== 'paused') pause()
}
window.addEventListener('blur', autoPause)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    autoPause()
    audio.suspend()
  } else unlock()
})
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault()
  autoPause()
  toast('Grafikkontext verloren')
})

function frame(now) {
  requestAnimationFrame(frame)
  if (!loading.hidden) return
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000))
  last = now
  // A 30 Hz turntable leaves headroom for menu interaction on mobile.
  if (preview && !dialog.open && now - lastPreview >= 32) {
    const interval = Math.min(0.1, (now - lastPreview) / 1000)
    lastPreview = now
    preview.time += interval
    view.draw(preview, interval)
  }
  if (race && !race.state.result) {
    const s = race.state
    const keys = input.read(profile.settings)
    if (s.phase !== 'paused') {
      acc += dt
      const hits = []
      while (acc >= 1 / 120 && !s.result) {
        race.step(keys, 1 / 120)
        hits.push(...s.collisions)
        acc -= 1 / 120
      }
      s.collisions = hits
      view.draw(s, dt)
      drawHud()
      if (s.result) {
        const before = level(profile)
        const prize = reward(profile, event, s.result)
        if (level(profile) > before) {
          prize.newLevel = level(profile)
          prize.unlocks = cars.filter((c) => c.level > before && c.level <= prize.newLevel).map((c) => c.name)
        }
        persist()
        input.clear()
        const next = event.id === 'quick' ? null : events[events.indexOf(event) + 1]
        modal(results(event, s.result, prize, s.result.won && next && unlocked(profile, next) ? next : null))
      }
    }
  }
  audio.update(race?.state ?? null, profile.settings)
}
render()
requestAnimationFrame(frame)
