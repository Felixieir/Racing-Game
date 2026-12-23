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
  model('apex-01', 'AERA R1', 'D', 'RWD', 0, 1, '#e52535', 64, 202, 1260, 1.10, 1.06, 1),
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
]

export function quickEvent(mode, trackId, weather = 'sunset', laps = 1) {
  const track = tracks.find(t => t.id === trackId)
  const target = ({time:65 * laps, drift:500 * laps, jump:120})[mode] ?? 0
  return {id:'quick', name:track.name, mode, trackId, weather, laps, target,
    boss:false, championship:'Schnelles Rennen', prize:0}
}

export const events = [
  {...quickEvent('circuit', 'coast'), id:'event-01', name:'Erster Start', championship:'Küsten-Cup', prize:3200},
]
