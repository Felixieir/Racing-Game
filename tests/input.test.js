import test from 'node:test'
import assert from 'node:assert/strict'
import { controls } from '../src/input.js'

function setup(t, getGamepads) {
  const handlers = {}
  t.mock.method(globalThis, 'addEventListener', (name, fn) => {
    handlers[name] = fn
  })
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: getGamepads })
  t.after(() => delete navigator.getGamepads)
  const commands = []
  const input = controls(
    (cmd) => commands.push(cmd),
    () => true,
  )
  return { commands, handlers, read: (s = {}) => input.read({ sensitivity: 1, ...s }) }
}

globalThis.addEventListener = () => {}

test('denied Gamepad API does not block driving or repeatedly query permissions', (t) => {
  let attempts = 0
  const { handlers, read } = setup(t, () => {
    attempts++
    throw new DOMException('Denied', 'SecurityError')
  })
  handlers.keydown({ code: 'KeyW', preventDefault() {} })
  assert.equal(read().gas, 1)
  handlers.keyup({ code: 'KeyW' })
  assert.equal(read().gas, 0)
  assert.equal(read({ autoGas: true }).gas, 1)
  assert.equal(attempts, 1)
})

test('analog triggers, steering deadzone, sensitivity and one-shot commands', (t) => {
  const pad = { connected: true, axes: [0.05, 0], buttons: Array.from({ length: 10 }, () => ({ value: 0 })) }
  const { read, commands } = setup(t, () => [null, pad])
  pad.buttons[7].value = 0.78
  pad.buttons[9].value = 1
  assert.equal(read().gas, 0.78)
  assert.equal(read().steer, 0)
  assert.deepEqual(commands, ['pause'])
  pad.axes[0] = -0.4
  pad.buttons[9].value = 0
  pad.buttons[6].value = 0.5
  pad.buttons[7].value = 0
  const v = read({ sensitivity: 2, autoGas: true })
  assert.equal(v.steer, -0.8)
  assert.equal(v.brake, 0.5)
  assert.equal(v.gas, 0)
  pad.buttons[9].value = 1
  pad.buttons[0].value = 1
  assert.equal(read().nitro, 1)
  assert.deepEqual(commands, ['pause', 'pause'])
})
