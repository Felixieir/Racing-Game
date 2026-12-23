// Display numbers use the same mechanical properties the simulation receives.
export function rating({power, mass, grip, braking, topSpeed, gearing}) {
  return Math.round(500 * power / mass + 5 * topSpeed + 220 * (grip - 0.9) +
    110 * (braking - 0.9) + 150 * (gearing - 1))
}

function model(id, name, category, drive, price, level, color, topSpeed, power, mass, grip, braking, gearing) {
  const car = { id, name, class:category, drive, price, level, color, topSpeed, power, mass, grip, braking, gearing }
  return {...car, rating:rating(car)}
}

export const cars = [
  // Stable ids are shared with save files and the graphics layer.
  // id, name, class, drivetrain, credits, level, paint, m/s, kW, kg, grip, braking, gearing
  model('apex-01', 'AERA R1',     'D', 'RWD',      0,  1, '#e52535', 64, 202, 1260, 1.10, 1.06, 1.00),
  model('apex-02', 'VICO 16',     'D', 'FWD',   4500,  1, '#eed138', 61, 174, 1010, 1.16, 1.10, 1.04),
  model('apex-03', 'TORN 4',      'D', 'AWD',   5600,  2, '#3958c6', 62, 220, 1475, 1.12, 1.04, 1.06),
  model('apex-04', 'LYNX S',      'D', 'FWD',   6700,  2, '#f4812f', 65, 200, 1135, 1.14, 1.09, 1.02),
  model('apex-05', 'VOLTAR 8',    'D', 'RWD',   7500,  3, '#7255c6', 69, 259, 1430, 1.06, 1.03, 1.04),

  model('apex-06', 'ORSA HF',     'C', 'AWD',  10000,  4, '#38b693', 66, 236, 1345, 1.18, 1.14, 1.08),
  model('apex-07', 'KAIRO S2',    'C', 'RWD',  11500,  4, '#e8e4de', 70, 242, 1220, 1.16, 1.12, 1.04),
  model('apex-08', 'VICO R',      'C', 'FWD',  12400,  5, '#beea3c', 67, 225, 1085, 1.23, 1.15, 1.12),
  model('apex-09', 'ONDA RT',     'C', 'RWD',  13800,  6, '#2da2ef', 73, 291, 1410, 1.11, 1.12, 1.05),
  model('apex-10', 'LYNX CS',     'C', 'FWD',  15000,  6, '#ce3039', 69, 252, 1170, 1.25, 1.19, 1.10),

  model('apex-11', 'MORO 6',      'B', 'RWD',  21000,  7, '#c2b9ae', 74, 280, 1190, 1.22, 1.18, 1.09),
  model('apex-12', 'AXIOM GT',    'B', 'AWD',  23000,  8, '#5d6381', 75, 345, 1560, 1.23, 1.17, 1.06),
  model('apex-13', 'TORN RS',     'B', 'AWD',  25500,  8, '#f39e25', 74, 307, 1320, 1.25, 1.20, 1.10),
  model('apex-14', 'HALO K',      'B', 'RWD',  28000,  9, '#ee5d8a', 76, 254,  960, 1.24, 1.22, 1.08),
  model('apex-15', 'BASALT V8',   'B', 'RWD',  32000, 10, '#276759', 81, 410, 1580, 1.19, 1.18, 1.07),

  model('apex-16', 'KAIRO GT',    'A', 'RWD',  41000, 11, '#fbb439', 80, 359, 1230, 1.28, 1.23, 1.11),
  model('apex-17', 'VANTA 4S',    'A', 'AWD',  46000, 12, '#a73662', 83, 418, 1505, 1.29, 1.25, 1.09),
  model('apex-18', 'VOLTAR V10',  'A', 'RWD',  51000, 13, '#618acc', 86, 492, 1615, 1.25, 1.23, 1.10),
  model('apex-19', 'AERA R7',     'A', 'RWD',  54000, 14, '#fc5237', 84, 370, 1165, 1.32, 1.29, 1.15),
  model('apex-20', 'SENDA X',     'A', 'AWD',  61000, 15, '#dedfdf', 85, 465, 1420, 1.34, 1.26, 1.13),

  model('apex-21', 'TESSERA',     'S', 'RWD',  76000, 16, '#9d4eca', 87, 455, 1340, 1.36, 1.31, 1.17),
  model('apex-22', 'SIROCCO 9',   'S', 'AWD',  86000, 17, '#34c9d4', 89, 522, 1480, 1.36, 1.32, 1.15),
  model('apex-23', 'HALO ZERO',   'S', 'RWD',  98000, 18, '#e8eb84', 88, 422, 1070, 1.41, 1.35, 1.18),
  model('apex-24', 'TENEBRA',     'S', 'RWD', 110000, 20, '#393947', 93, 545, 1370, 1.37, 1.32, 1.18),
  model('apex-25', 'AERA RX',     'S', 'AWD', 135000, 23, '#b70625', 92, 532, 1310, 1.42, 1.35, 1.20),
]

export const upgrades = [
  { key:'engine', name:'Motor', prices:[1500, 3500, 6500] },
  { key:'turbo', name:'Turbolader', prices:[2000, 4300, 7800] },
  { key:'tires', name:'Reifen', prices:[1000, 2400, 4400] },
  { key:'brakes', name:'Bremsen', prices:[950, 2100, 3900] },
  { key:'gearbox', name:'Getriebe', prices:[1150, 2600, 4700] },
  { key:'weight', name:'Leichtbau', prices:[1250, 2800, 5100] },
]

export const tracks = [
  {id:'coast', name:'Costa Aurea'},
  {id:'ridge', name:'Sierra Alta'},
  {id:'metro', name:'Neonhafen'},
  {id:'dunes', name:'Sol Dunes'},
  {id:'forest', name:'Tannenpass'}
]

// Baseline times include the standing start. Additional laps are flying laps.
const lapTime = {coast:52, ridge:68, metro:64, dunes:72, forest:59}

function targetFor(mode, trackId, weather, laps, tier) {
  switch (mode) {
    case 'time': {
      const total = lapTime[trackId] * laps - (laps - 1) * 4
      return Math.round(total * (1 - 0.04 * tier) * (weather === 'rain' ? 1.1 : 1))
    }
    case 'jump': return [135, 165, 190, 218, 245][tier]
    case 'drift': return [500, 800, 1050, 1250, 1500][tier] * laps
    default: return 0
  }
}

export function quickEvent(mode, trackId, weather = 'sunset', laps = 1) {
  const track = tracks.find(t => t.id === trackId)
  const target = targetFor(mode, trackId, weather, laps, 0)
  return {id:'quick', name:track.name, mode, trackId, weather, laps, target,
    boss:false, championship:'Schnelles Rennen', prize:0}
}

// Each series ends with a boss. Select five of the preceding nine to qualify.
const series = [
  ['Küsten-Cup', [
    ['Erster Start',    'circuit',     'coast',  'sunset'],
    ['Startsignal',     'drag',        'coast',  'clear'],
    ['Hafenuhr',        'time',        'coast',  'clear'],
    ['Passstraße',      'sprint',      'ridge',  'sunset'],
    ['Quer zur Küste',  'drift',       'coast',  'clear'],
    ['Abflug',          'jump',        'dunes',  'clear'],
    ['Waldlauf',        'circuit',     'forest', 'clear'],
    ['Bis zum Schluss', 'elimination', 'metro',  'sunset'],
    ['Uferstraße',      'sprint',      'coast',  'night'],
    ['Mira · Flut',     'circuit',     'coast',  'night', 2],
  ]],
  ['Neon-Liga', [
    ['Puls der Stadt',  'circuit',     'metro',  'sunset'],
    ['Rushhour',        'sprint',      'metro',  'clear'],
    ['Letzte Fähre',    'time',        'metro',  'night'],
    ['Nasser Asphalt',  'drift',       'metro',  'rain'],
    ['Flugdeck',        'jump',        'coast',  'sunset'],
    ['Nadelöhr',        'elimination', 'forest', 'clear'],
    ['Turbodruck',      'drag',        'metro',  'night'],
    ['Salz und Sand',   'circuit',     'dunes',  'clear', 2],
    ['Regenschauer',    'sprint',      'coast',  'rain'],
    ['Kai · Strom',     'sprint',      'metro',  'night'],
  ]],
  ['Gipfelpokal', [
    ['Höhenluft',       'circuit',     'ridge',  'clear', 2],
    ['Schräglage',      'drift',       'ridge',  'sunset'],
    ['Gipfelsturm',     'time',        'ridge',  'clear'],
    ['Talblick',        'jump',        'ridge',  'sunset'],
    ['Kaltstart',       'drag',        'forest', 'rain'],
    ['Talfahrt',        'sprint',      'forest', 'night'],
    ['Am Grat',         'elimination', 'ridge',  'clear'],
    ['Gischt',          'circuit',     'coast',  'rain', 2],
    ['Lichterkette',    'sprint',      'ridge',  'night'],
    ['Vera · Eis',      'circuit',     'ridge',  'rain', 2],
  ]],
  ['Wüstenserie', [
    ['Karawane',        'circuit',     'dunes',  'sunset', 2],
    ['Hitzeflimmern',   'sprint',      'dunes',  'clear'],
    ['Sonnenuhr',       'time',        'dunes',  'clear', 2],
    ['Dünenkamm',       'jump',        'dunes',  'night'],
    ['Staubwolke',      'drift',       'dunes',  'sunset'],
    ['Trockensee',      'drag',        'dunes',  'clear'],
    ['Dämmerung',       'elimination', 'coast',  'sunset'],
    ['Fernlicht',       'circuit',     'forest', 'night', 2],
    ['Nachtwache',      'time',        'metro',  'rain'],
    ['Sol · Glut',      'sprint',      'dunes',  'sunset'],
  ]],
  ['APEX-Finale', [
    ['Blitzstart',      'drag',        'ridge',  'night'],
    ['Blätterregen',    'drift',       'forest', 'rain'],
    ['Freier Fall',     'jump',        'metro',  'night'],
    ['Wolkenbruch',     'sprint',      'forest', 'rain'],
    ['Unter Strom',     'circuit',     'metro',  'clear', 3],
    ['Schattenjagd',    'time',        'forest', 'night', 2],
    ['Harter Kern',     'elimination', 'dunes',  'night'],
    ['Rote Zone',       'sprint',      'ridge',  'rain'],
    ['Heimkehr',        'circuit',     'coast',  'sunset', 3],
    ['Ash · Krone',     'circuit',     'forest', 'sunset', 3],
  ]]
]

export const events = series.flatMap(([championship, races], tier) =>
  races.map(([name, mode, trackId, weather, laps = 1], index) => {
    const id = 'event-' + String(tier * 10 + index + 1).padStart(2, '0')
    const boss = index === races.length - 1
    const base = [3200, 4700, 6400, 8600, 11000][tier]
    const prize = boss ? base * 3 : base + 800 * (laps - 1)
    const target = targetFor(mode, trackId, weather, laps, tier)
    return {id, name, mode, trackId, weather, laps, target, boss, championship, prize, rivalClass:'DCBAS'[tier]}
  })
)
