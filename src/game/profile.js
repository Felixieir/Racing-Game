import { cars, events, rating, upgrades } from './catalog.js'

export { cars, events, tracks, upgrades, quickEvent } from './catalog.js'

const saveKey = 'apex.profile.v1'

function stock(car) {
  return {
    color: car.color,
    rims: 0,
    spoiler: 0,
    upgrades: Object.fromEntries(upgrades.map(({ key }) => [key, 0])),
  }
}

function newProfile() {
  const starter = cars[0]
  return {
    version: 1,
    cash: 5000,
    xp: 0,
    carId: starter.id,
    owned: { [starter.id]: stock(starter) },
    records: {},
    settings: {
      autoGas: false,
      assist: 'normal',
      sensitivity: 1,
      difficulty: 'normal',
      volume: 0.6,
      music: 0.3,
      touch: 'auto',
      quality: 'auto',
    },
  }
}

export function load() {
  try {
    const data = localStorage.getItem(saveKey)
    if (data) return importSave(data)
  } catch {
    // Safari can deny access to storage. The current session can still be exported.
  }
  return newProfile()
}

export function save(profile) {
  try {
    localStorage.setItem(saveKey, JSON.stringify(profile))
    return true
  } catch {
    return false
  }
}

export function level(profile) {
  return Math.min(25, 1 + Math.floor(profile.xp / 400))
}

export function spec(profile, carId = profile.carId) {
  const base = cars.find((c) => c.id === carId)
  const { color, rims, spoiler, upgrades: u } = profile.owned[carId] ?? stock(base)
  const powerFactor = 1 + u.engine * 0.05 + u.turbo * 0.06
  const car = {
    ...base,
    color,
    rims,
    spoiler,
    power: Math.round(base.power * powerFactor),
    topSpeed: base.topSpeed * Math.cbrt(powerFactor),
    mass: Math.round(base.mass * (1 - 0.03 * u.weight)),
    grip: base.grip + 0.055 * u.tires,
    braking: base.braking + 0.065 * u.brakes,
    gearing: base.gearing + 0.045 * u.gearbox,
  }
  return { ...car, rating: rating(car) }
}

export function buy(profile, carId) {
  const car = cars.find((c) => c.id === carId)
  if (!car) return false
  if (!profile.owned[carId]) {
    if (level(profile) < car.level || profile.cash < car.price) return false
    profile.cash -= car.price
    profile.owned[carId] = stock(car)
  }
  profile.carId = carId
  return true
}

export function upgrade(profile, key) {
  const parts = profile.owned[profile.carId].upgrades
  const cost = upgrades.find((u) => u.key === key)?.prices[parts[key]]
  if (!cost || cost > profile.cash) return false
  profile.cash -= cost
  parts[key]++
  return true
}

export function requirement(profile, event) {
  if (event.id === 'quick') return ''
  const i = events.findIndex((e) => e.id === event.id)
  if (i < 0) return 'Unbekanntes Event'
  const earlier = events.slice(0, i)
  const priorBoss = earlier.filter((e) => e.boss).at(-1)
  if (priorBoss && !profile.records[priorBoss.id]?.won) return 'Gewinne „' + priorBoss.name + '“'
  if (event.boss) {
    const wins = earlier.filter(
      (e) => e.championship === event.championship && profile.records[e.id]?.won,
    ).length
    if (wins < 5) return wins + '/5 Siege in dieser Meisterschaft'
  }
  return ''
}

export function unlocked(profile, event) {
  return requirement(profile, event) === ''
}

export function reward(profile, event, result) {
  const none = { cash: 0, xp: 0, record: false }
  if (event.mode === 'free' || !unlocked(profile, event)) return none
  const quick = event.id === 'quick'
  const id = quick ? ['quick', event.mode, event.trackId, event.weather, event.laps].join('-') : event.id
  const previous = profile.records[id]
  const byScore = ['drift', 'jump'].includes(event.mode)
  // An early elimination has no finish time. A zero-point attempt cannot set a PB.
  const completed = event.mode !== 'elimination' || result.won
  const record =
    completed &&
    (byScore ? result.score > (previous?.score ?? 0) : result.time < (previous?.time ?? Infinity))
  if (completed) {
    profile.records[id] = {
      won: result.won || !!previous?.won,
      rank: Math.min(previous?.rank ?? Infinity, result.rank),
      time: Math.min(previous?.time ?? Infinity, result.time),
      score: Math.max(previous?.score ?? 0, result.score),
    }
  }
  if (quick) return { ...none, record }
  const payout = !result.won ? 0.15 : previous?.won ? 0.45 : 1
  const cash = Math.round(event.prize * payout)
  const xp = Math.round((event.boss ? 500 : 200) * payout)
  profile.cash += cash
  profile.xp += xp
  return { cash, xp, record }
}

// Rebuild from known fields. Never merge the uploaded object into a live profile.
export function importSave(jsonString) {
  const check = (valid) => {
    if (!valid) throw new Error('Ungültiger APEX-Spielstand')
  }
  const dict = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
  const bounded = (n, min, max) => Number.isFinite(n) && n >= min && n <= max
  const whole = (n, max = Number.MAX_SAFE_INTEGER) => Number.isInteger(n) && bounded(n, 0, max)
  check(typeof jsonString === 'string' && jsonString.length <= 1_000_000)
  let data
  try {
    data = JSON.parse(jsonString)
  } catch {
    throw new Error('Ungültige JSON-Datei')
  }
  check(dict(data) && data.version === 1 && whole(data.cash) && whole(data.xp))
  check(dict(data.settings) && dict(data.owned) && dict(data.records))
  const { autoGas, sensitivity, difficulty, volume, music, touch, quality } = data.settings
  const { assist = 'normal' } = data.settings
  check(['normal', 'sport'].includes(assist))
  check(typeof autoGas === 'boolean' && bounded(sensitivity, 0.1, 3))
  check(['easy', 'normal', 'hard'].includes(difficulty) && ['auto', 'on', 'off'].includes(touch))
  check(['auto', 'low', 'high', 'lite'].includes(quality) && bounded(volume, 0, 1) && bounded(music, 0, 1))

  const owned = {}
  for (const [id, car] of Object.entries(data.owned)) {
    check(cars.some((c) => c.id === id) && dict(car) && dict(car.upgrades))
    const { color, rims, spoiler } = car
    check(typeof color === 'string' && /^#[a-f0-9]{6}$/i.test(color))
    check(whole(rims, 2) && whole(spoiler, 2))
    const parts = {}
    for (const { key, prices } of upgrades) {
      check(whole(car.upgrades[key], prices.length))
      parts[key] = car.upgrades[key]
    }
    owned[id] = { color, rims, spoiler, upgrades: parts }
  }
  check(typeof data.carId === 'string' && Object.hasOwn(owned, data.carId) && owned[cars[0].id])

  const records = {}
  for (const [id, entry] of Object.entries(data.records)) {
    check(
      dict(entry) &&
        (events.some((e) => e.id === id) ||
          /^quick-(circuit|sprint|time|drift|drag|elimination|jump)-(coast|ridge|metro|dunes|forest)-(sunset|night|rain|clear)-[1-9]\d?$/.test(
            id,
          )),
    )
    const { won, time, score, rank } = entry
    check(typeof won === 'boolean' && whole(rank, 99) && rank >= 1)
    check(bounded(time, 0, 1e9) && bounded(score, 0, Number.MAX_SAFE_INTEGER))
    records[id] = { won, time, score, rank }
  }
  return {
    version: 1,
    cash: data.cash,
    xp: data.xp,
    carId: data.carId,
    owned,
    records,
    settings: { autoGas, assist, sensitivity, difficulty, volume, music, touch, quality },
  }
}
