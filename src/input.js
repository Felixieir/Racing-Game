export function controls(action, active) {
  const down = new Set(),
    touch = new Map()
  let previous = [],
    allowGamepad = true
  const clear = () => {
    down.clear()
    touch.clear()
    document.querySelectorAll('.pressed').forEach((el) => el.classList.remove('pressed'))
  }
  addEventListener('keydown', (e) => {
    if (!active() || e.ctrlKey || e.metaKey || e.altKey) return
    e.preventDefault()
    if (!e.repeat) {
      const command = { Escape: 'pause', KeyP: 'pause', KeyR: 'reset', KeyC: 'camera' }[e.code]
      if (command) action(command)
    }
    down.add(e.code)
  })
  addEventListener('keyup', (e) => down.delete(e.code))
  addEventListener('blur', clear)
  addEventListener(
    'pointerdown',
    (e) => {
      const button = e.target.closest('[data-key]')
      if (!button || !active()) return
      e.preventDefault()
      button.setPointerCapture(e.pointerId)
      touch.set(e.pointerId, button)
      button.classList.add('pressed')
    },
    { passive: false },
  )
  // Keep the original pointer capture. A thumb can slide between steering
  // buttons while the other hand holds a pedal or nitro.
  addEventListener('pointermove', (e) => {
    const prev = touch.get(e.pointerId)
    if (!prev || !prev.closest('.arrows')) return
    const next = document.elementFromPoint(e.clientX, e.clientY)?.closest('.arrows [data-key]')
    if (!next || next === prev) return
    touch.set(e.pointerId, next)
    if (![...touch.values()].includes(prev)) prev.classList.remove('pressed')
    next.classList.add('pressed')
  })
  function release(e) {
    const button = touch.get(e.pointerId)
    touch.delete(e.pointerId)
    if (button && ![...touch.values()].includes(button)) button.classList.remove('pressed')
  }
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) addEventListener(name, release)
  function read(settings) {
    let pad
    // Cross-origin embeds can deny the Gamepad API independently of keyboard and touch.
    if (allowGamepad) {
      try {
        pad = Array.from(navigator.getGamepads?.() ?? []).find((p) => p?.connected)
      } catch {
        allowGamepad = false
      }
    }
    const b = (i) => pad?.buttons[i]?.value || 0
    if (b(9) && !previous[9]) action('pause')
    if (b(3) && !previous[3]) action('reset')
    if (b(2) && !previous[2]) action('camera')
    previous = [...Array(10).keys()].map(b)
    const keys = new Set(down)
    for (const button of touch.values()) keys.add(button.dataset.key)
    const key = (...codes) => Number(codes.some((code) => keys.has(code)))
    const axis = pad?.axes[0] || 0
    const direction = key('ArrowRight', 'KeyD') - key('ArrowLeft', 'KeyA') + (Math.abs(axis) > 0.1 ? axis : 0)
    const brake = Math.max(key('KeyS', 'ArrowDown'), b(6))
    const touchBoost = [...touch.values()].some((el) => el.dataset.key === 'KeyN')
    const gas = Math.max(key('KeyW', 'ArrowUp'), b(7), Number((settings.autoGas || touchBoost) && !brake))
    return {
      response: Math.max(1, settings.sensitivity),
      steer: Math.max(-1, Math.min(1, direction * settings.sensitivity)),
      gas,
      brake,
      handbrake: Math.max(key('Space'), b(1)),
      nitro: Math.max(key('ShiftLeft', 'ShiftRight', 'KeyN'), b(0)),
      air: Math.max(-1, Math.min(1, key('ArrowDown', 'KeyS') - key('ArrowUp', 'KeyW') + (pad?.axes[1] || 0))),
    }
  }
  return { read, clear }
}
