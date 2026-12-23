import { angle, clamp, makeTrack, sample } from './tracks.js'
import { contacts, drive, place, vehicle } from './physics.js'

const palette = ['#29bcdd','#ffb018','#f8f6f1','#a862fc','#56d898']

function pilot(state,car,level,dt) {
  const {track} = state
  const p = sample(track,car.distance)
  const v = Math.max(0,car.speed)
  car.think -= dt
  if (car.think<=0) {
    car.think = 0.12
    let speed = car.spec.topSpeed
    const grip = car.spec.grip*9.81*(1-0.19*state.weather.rain)
    for (let d=0; d<240; d+=16) {
      const curve = Math.abs(sample(track,car.distance+d).curvature)
      speed = Math.min(speed,Math.sqrt(grip/Math.max(0.0001,curve)+Math.max(0,d-8)*14))
    }
    car.target = speed*level*car.skill
    car.lane = clamp(200*sample(track,car.distance+v*0.9).curvature,-2,2)
    for (const other of state.cars) {
      const gap = other.distance-car.distance
      if (other===car || gap < -4 || gap>22) continue
      if (Math.abs(other.offset-car.lane)<2.6) {
        car.lane = other.offset+(other.offset>0 ? -3.4 : 3.4)
      }
    }
  }
  const error = angle(p.yaw-car.motionYaw)
  const turn = 3.4*error+(car.offset-car.lane)*4.8/Math.max(12,v)+p.curvature*v*0.35
  const delta = car.target-v
  return {
    steer:clamp(-turn*Math.max(10,v)/14,-1,1),
    gas:clamp(0.5+delta/4,0,level),
    brake:clamp(-delta/6,0,1)
  }
}

export function createRace(event,spec,settings={}) {
  const {mode,trackId,weather='sunset'} = event
  const track = makeTrack(trackId,mode)
  const level = ({easy:0.72,normal:0.85,hard:0.96}[settings.difficulty]||0.85)
  const total = mode==='circuit' ? 5 : 1
  const cars = [vehicle(track,spec,'player',-5,total>1 ? 2 : 0)]
  for (let i=1;i<total;i++) {
    const opponent = {...spec,id:'apex-0'+(i+1),color:palette[i-1]}
    const car = vehicle(track,opponent,'ai'+i,-5-Math.floor(i/2)*7,i%2 ? -2 : 2)
    cars.push(Object.assign(car,{skill:1.04-i*0.035,think:0}))
  }
  const player = cars[0]
  const finish = track.length*(event.laps||1)
  const state = {
    phase:'countdown', time:0, mode, playerId:'player', track, cars, collisions:[],
    weather:{preset:weather,rain:weather==='rain' ? 1 : 0,fog:weather==='rain' ? 0.55 : 0.2},
    rank:1,total,lap:1,elapsed:0,countdown:3,score:0,progress:0,result:null
  }
  function resetCar() {
    if (state.phase!=='racing') return
    const fresh = vehicle(track,spec,'player',player.distance,0)
    Object.assign(player,fresh,{damage:player.damage,nitro:player.nitro})
  }
  function step(input,dt) {
    if (state.phase!=='racing' && state.phase!=='countdown') return
    state.time += dt
    state.collisions.length = 0
    if (state.phase==='countdown') {
      state.countdown = Math.max(0,state.countdown-dt)
      if (!state.countdown) state.phase='racing'
      return
    }
    state.elapsed += dt
    drive(state,player,input,dt)
    for (let i=1;i<cars.length;i++) drive(state,cars[i],pilot(state,cars[i],level,dt),dt)
    contacts(state)
    state.rank = 1+cars.filter(c=>c.distance>player.distance).length
    state.lap = clamp(Math.floor(player.distance/track.length)+1,1,event.laps||1)
    state.progress = clamp(player.distance/finish,0,1)
    if (state.progress>=1 && mode!=='free') {
      state.phase='results'
      state.result={won:state.rank===1,rank:state.rank,time:state.elapsed,score:state.score}
    }
  }
  return {state,step,resetCar}
}
