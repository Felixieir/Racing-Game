import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buy,
  cars,
  events,
  importSave,
  level,
  load,
  quickEvent,
  reward,
  save,
  spec,
  unlocked,
  upgrade,
  upgrades,
} from '../src/game/profile.js'

const win = { won: true, time: 64, score: 0, rank: 1 }
const loss = { won: false, time: 77, score: 0, rank: 2 }

test('race results award credits and XP, keep bests independently, reduce repeat payouts', () => {
  const p = load()
  const event = events[0]
  const before = p.cash
  const first = reward(p, event, win)
  assert.equal(first.cash, event.prize)
  assert.equal(first.record, true)
  const worse = reward(p, event, loss)
  assert.equal(worse.record, false)
  assert.deepEqual(p.records[event.id], win)
  const repeat = reward(p, event, { ...win, time: 60 })
  assert.equal(repeat.record, true)
  assert.ok(repeat.cash < first.cash)
  assert.equal(p.cash - before, first.cash + worse.cash + repeat.cash)
  assert.equal(p.xp, first.xp + worse.xp + repeat.xp)
})

test('practice can set records without contributing to career progress', () => {
  const p = load()
  const event = quickEvent('drift', 'coast')
  const before = { cash: p.cash, xp: p.xp }
  assert.deepEqual(reward(p, event, { ...win, score: 1000 }), { record: true, cash: 0, xp: 0 })
  assert.equal(reward(p, event, { ...win, time: 44, score: 980 }).record, false)
  assert.equal(reward(p, { ...event, weather: 'rain' }, { ...win, score: 800 }).record, true)
  assert.equal(reward(p, quickEvent('free', 'coast'), win).record, false)
  assert.equal(Object.keys(p.records).length, 2)
  assert.deepEqual({ cash: p.cash, xp: p.xp }, before)
  assert.deepEqual(importSave(JSON.stringify(p)), p)
})

test('every installed part improves performance; affordability and level cap apply', () => {
  const p = load()
  p.cash = 0
  assert.equal(upgrade(p, 'turbo'), false)
  p.cash = 100000
  const initial = spec(p)
  for (const { key, prices } of upgrades) {
    for (const price of prices) {
      const before = p.cash
      const rating = spec(p).rating
      assert.equal(upgrade(p, key), true)
      assert.equal(p.cash, before - price)
      assert.ok(spec(p).rating > rating)
    }
    const before = p.cash
    assert.equal(upgrade(p, key), false)
    assert.equal(p.cash, before)
  }
  for (const k of ['power', 'grip', 'topSpeed', 'braking', 'gearing']) {
    assert.ok(spec(p)[k] > initial[k])
  }
  assert.ok(spec(p).mass < initial.mass)
  assert.equal(initial.power, cars[0].power)
  assert.equal(upgrade(p, 'unknown'), false)
})

test('local save survives reload, bad JSON and blocked storage fall back safely', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const db = new Map()
  try {
    Object.defineProperty(globalThis, 'localStorage', {
      value: { getItem: (k) => db.get(k), setItem: (k, v) => db.set(k, v) },
      configurable: true,
    })
    const p = load()
    p.settings.autoGas = true
    p.settings.difficulty = 'hard'
    p.owned[p.carId].rims = 2
    p.owned[p.carId].spoiler = 1
    p.owned[p.carId].color = '#ba1122'
    reward(p, events[0], win)
    upgrade(p, 'engine')
    assert.equal(save(p), true)
    assert.deepEqual(load(), p)
    db.set([...db.keys()][0], '{')
    assert.equal(load().xp, 0)
    Object.defineProperty(globalThis, 'localStorage', {
      get: () => {
        throw Error('denied')
      },
    })
    assert.equal(save(p), false)
    assert.equal(load().xp, 0)
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  }
})

test('malformed uploads cannot inject fields or break a running profile', () => {
  const p = load()
  const invalid = [
    { version: 2 },
    { cash: -1 },
    { xp: 1.5 },
    { carId: '__proto__' },
    { owned: {} },
    { settings: { ...p.settings, sensitivity: '2' } },
    { records: { [events[0].id]: { ...win, rank: 0 } } },
  ]
  for (const changes of invalid) {
    assert.throws(() => importSave(JSON.stringify({ ...p, ...changes })))
  }
  for (const changes of [{ color: '" onload=alert(1)' }, { rims: 3 }, { upgrades: {} }]) {
    const owned = { [p.carId]: { ...p.owned[p.carId], ...changes } }
    assert.throws(() => importSave(JSON.stringify({ ...p, owned })))
  }
  assert.throws(() => importSave('{'))
  assert.throws(() => importSave('null'))
  const extra = JSON.stringify({ ...p, ['__proto__']: { unknown: true } })
  assert.deepEqual(importSave(extra), p)
})

test('being eliminated early cannot set a best time', () => {
  const p = load()
  const event = quickEvent('elimination', 'coast')
  assert.equal(reward(p, event, { ...loss, time: 8 }).record, false)
  assert.equal(reward(p, event, win).record, true)
  assert.equal(reward(p, event, { ...loss, time: 9 }).record, false)
  assert.equal(Object.values(p.records)[0].time, win.time)
})

test('25 unique cars, 50 unique event configurations, valid solo targets', () => {
  assert.equal(new Set(cars.map((c) => c.id)).size, 25)
  assert.equal(new Set(cars.map((c) => c.name)).size, cars.length)
  assert.equal(new Set(cars.map((c) => JSON.stringify([c.power, c.mass, c.grip]))).size, cars.length)
  assert.equal(new Set(events.map((e) => e.id)).size, 50)
  const configs = events.map((e) => [e.mode, e.weather, e.trackId, e.laps].join('/'))
  assert.equal(new Set(configs).size, events.length)
  assert.equal(new Set(events.map((e) => e.mode)).size, 7)
  assert.equal(new Set(events.map((e) => e.trackId)).size, 5)
  for (const e of events) {
    if (['jump', 'time', 'drift'].includes(e.mode)) assert.ok(e.target > 0)
  }
})

test('only five different wins qualify for a boss and only a boss win opens the next series', () => {
  const p = load()
  const boss = events[9]
  const next = events[10]
  assert.equal(unlocked(p, next), false)
  const frozen = JSON.stringify(p)
  assert.equal(reward(p, boss, win).cash, 0)
  assert.equal(JSON.stringify(p), frozen)
  for (let i = 0; i < 5; i++) reward(p, events[0], win)
  for (const event of events.slice(1, 4)) reward(p, event, win)
  assert.equal(unlocked(p, boss), false)
  reward(p, events[4], win)
  assert.equal(unlocked(p, boss), true)
  reward(p, boss, loss)
  assert.equal(unlocked(p, next), false)
  reward(p, boss, win)
  assert.equal(unlocked(p, next), true)
})

test('career can reach maximum level and afford the final vehicle; owned cars retain unique tuning', () => {
  const p = load()
  const top = cars.at(-1)
  assert.equal(buy(p, 'unknown'), false)
  assert.equal(buy(p, top.id), false)
  for (const e of events) {
    assert.equal(unlocked(p, e), true)
    reward(p, e, { ...win, score: 2000 })
  }
  assert.equal(level(p), 25)
  const balance = p.cash
  p.cash = top.price - 1
  assert.equal(buy(p, top.id), false)
  p.cash = balance
  assert.equal(buy(p, top.id), true)
  assert.equal(p.cash, balance - top.price)
  assert.equal(upgrade(p, 'engine'), true)
  p.owned[top.id].color = '#954fee'
  const tuned = spec(p)
  const cash = p.cash
  assert.equal(buy(p, cars[0].id), true)
  assert.equal(spec(p).rating, cars[0].rating)
  assert.equal(buy(p, top.id), true)
  assert.equal(p.cash, cash)
  assert.deepEqual(spec(importSave(JSON.stringify(p))), tuned)
})
