import test from 'node:test'
import assert from 'node:assert/strict'
import { cars, tracks } from '../src/game/catalog.js'
import { createRace } from '../src/game/sim.js'
import { makeTrack, sample, angle } from '../src/game/tracks.js'
import { contacts, vehicle } from '../src/game/physics.js'

const dt = 1/120
const gas = {gas:1}

function race(mode='circuit', event={}, spec=cars[0], difficulty='normal') {
  return createRace({mode,trackId:'coast',...event},spec,{difficulty})
}

function run(race, seconds=100, controls=gas) {
  const {step,state} = race
  for (let i=0; i<Math.round(seconds/dt) && !state.result; i++) {
    step(typeof controls==='function' ? controls(state) : controls,dt)
  }
  return state
}

test('closed lap seam, signed distance and open end samples agree with road geometry', () => {
  for (const {id} of tracks) {
    for (const mode of ['circuit','sprint','jump','drag']) {
      const t = makeTrack(id,mode)
      const end = sample(t,t.length)
      assert.ok(t.length>400)
      for (let i=0;i<t.points.length;i++) {
        const p=t.points[i]
        assert.ok(i===0 || p.s>t.points[i-1].s)
        assert.ok(Number.isFinite(p.curvature) && Math.abs(p.curvature)*t.width/2<1)
      }
      if (t.closed) {
        const seam = sample(t,-0.01)
        assert.ok(Math.hypot(end.x-seam.x,end.z-seam.z)<0.02)
        assert.ok(Math.abs(angle(end.yaw-seam.yaw))<0.01)
      } else {
        assert.deepEqual(end,t.points.at(-1))
        assert.deepEqual(sample(t,t.length+0.5),end)
      }
    }
  }
})

test('countdown, pause and reset preserve timing and consumed resources', () => {
  const r=race()
  const s=run(r,3)
  const p=s.cars[0]
  assert.equal(s.phase,'racing')
  assert.equal(p.speed,0)
  run(r,4,{gas:1, nitro:1})
  assert.ok(p.gear>1 && p.nitro<0.5)
  const {nitro,distance}=p
  const elapsed=s.elapsed
  s.phase='paused'
  run(r,1)
  assert.equal(s.elapsed,elapsed)
  s.phase='racing'
  r.resetCar()
  assert.equal(p.distance,distance)
  assert.equal(p.speed,0)
  assert.equal(p.offset,0)
  assert.equal(p.nitro,nitro)
})

test('wet grip, driven axle, braking and reverse affect the launch', () => {
  const launch = (drive,weather='clear') =>
    run(race('time',{weather},{...cars[0],drive}),5).cars[0].speed
  assert.ok(launch('AWD')>launch('RWD'))
  assert.ok(launch('RWD')>launch('FWD'))
  assert.ok(launch('RWD')>launch('RWD','rain'))
  const r=race('free')
  const p=run(r,7).cars[0]
  assert.ok(p.speed>20 && p.load>0)
  run(r,1,{brake:1})
  assert.ok(p.speed<20 && p.load<0)
  run(r,3,{brake:1})
  assert.ok(p.speed<0 && p.gear===-1)
  run(r,5)
  assert.ok(p.speed>0)
})

test('quarter-second taps move both ways and sustained steering triggers wall damage', () => {
  for (const steer of [-1,1]) {
    const r=race('jump')
    const p=run(r,7).cars[0]
    run(r,0.25,{...gas,steer})
    run(r,1)
    assert.ok(p.offset*steer>0.8 && p.offset*steer<2.2)
    run(r,2,{...gas,steer})
    assert.ok(p.damage>0 && Math.abs(p.offset)<r.state.track.width/2)
  }
})

test('rear impact transfers momentum, separates cars and reports contact', () => {
  const track=makeTrack('coast','circuit')
  const a=vehicle(track,cars[0],'player',10,0)
  const b=vehicle(track,cars[0],'ai1',14,0)
  const state={cars:[a,b],track,collisions:[]}
  a.speed=24
  contacts(state)
  assert.ok(a.speed<24 && b.speed>0)
  assert.ok(b.distance-a.distance>4.4)
  assert.equal(a.speed+b.speed,24)
  assert.ok(a.damage>0 && b.damage>0)
  assert.equal(state.collisions[0].other,'ai1')
})

test('AI difficulty changes pace, circuits count laps and sprints finish once', () => {
  const rival = d=>run(race('circuit',{},cars[0],d),12).cars[1]
  assert.ok(rival('easy').distance<rival('hard').distance)
  const s=run(race('circuit',{laps:2}),150)
  assert.equal(s.lap,2)
  assert.equal(s.phase,'results')
  assert.ok(s.cars[0].distance>=2*s.track.length)
  const sprint=run(race('sprint',{trackId:'ridge',laps:2}))
  assert.equal(sprint.lap,1)
  assert.equal(sprint.progress,1)
  assert.ok(sprint.result.time>30)
})

test('time, straight drag and drift reward distinct inputs', () => {
  assert.equal(run(race('time',{target:25})).result.won,false)
  assert.equal(run(race('time',{target:60})).result.won,true)
  const drag=run(race('drag'))
  const boost=run(race('drag'),30,{...gas,nitro:1})
  assert.equal(boost.result.rank,1)
  assert.ok(boost.elapsed<drag.elapsed)
  assert.equal(run(race('drift',{target:500})).score,0)
  const drift=run(race('drift',{target:500}),100,({elapsed})=>({
    gas:1, handbrake:1, steer:Math.sin(elapsed*5)
  }))
  assert.ok(drift.result.won && drift.score>=500)
})

test('free drive continues across the finish and elimination cuts the last car', () => {
  const free=run(race('free'),60)
  assert.ok(free.cars[0].distance>free.track.length)
  assert.equal(free.phase,'racing')
  const stopped=run(race('elimination'),25,{})
  assert.equal(stopped.cars[0].id,'player')
  assert.equal(stopped.result.won,false)
  const lead=run(race('elimination',{},cars[0],'easy'),90,{...gas,nitro:1})
  assert.equal(lead.total,2)
  assert.equal(lead.result.won,true)
})

test('jump launches above ramp, responds to pitch and lands on road', () => {
  const r=race('jump',{target:140})
  const p=r.state.cars[0]
  let highest=0
  const s=run(r,30,()=>{
    if (p.airborne) highest=Math.max(highest,p.position.y)
    return gas
  })
  assert.ok(highest>s.track.ramps[0].height)
  assert.ok(!p.airborne && p.position.y===p.ground)
  assert.equal(s.collisions[0].other,'ground')
  assert.equal(s.result.won,true)
  const noseDown=run(race('jump'),30,{...gas,air:-1})
  assert.ok(noseDown.score<s.score)
})
