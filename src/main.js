import {createRace} from './game/sim.js'
import {load,spec,quickEvent,save,reward} from './game/profile.js'
import {createView} from './view.js'
import {controls} from './input.js'

const app=document.querySelector('#app')
const canvas=document.createElement('canvas')
canvas.style='position:fixed;inset:0;width:100%;height:100%;z-index:-1'
document.body.prepend(canvas)
const view=createView(canvas)
const profile=load()
const input=controls(action,()=>race && !race.state.result)
let race,event,acc=0,last=0
function start() {
  input.clear()
  event=quickEvent('circuit','coast')
  race=createRace(event,spec(profile),profile.settings)
  view.show(race.state,profile.settings)
  app.innerHTML='<button data-action="pause">Pause</button> <strong id="hud"></strong>'
  acc=0
  last=performance.now()
}
function action(cmd) {
  if(cmd==='start') start()
  if(cmd==='pause' && race) {
    const s=race.state
    s.phase=s.phase==='paused'?(s.countdown?'countdown':'racing'):'paused'
    input.clear()
  }
  if(cmd==='reset') race?.resetCar()
  if(cmd==='camera') view.toggle()
}
app.onclick=e=>action(e.target.closest('button')?.dataset.action)
function frame(now) {
  requestAnimationFrame(frame)
  if(!race) return
  const dt=Math.max(0,Math.min(0.1,(now-last)/1000))
  last=now
  const s=race.state
  const keys=input.read(profile.settings)
  if(s.phase==='paused') return
  acc+=dt
  const hits=[]
  while(acc>=1/120 && !s.result) {
    race.step(keys,1/120)
    hits.push(...s.collisions)
    acc-=1/120
  }
  s.collisions=hits
  view.draw(s,dt)
  document.querySelector('#hud').textContent=Math.ceil(s.countdown)+' | '+Math.round(s.cars[0].speed*3.6)+' km/h | P'+s.rank
  if(s.result) {
    reward(profile,event,s.result)
    save(profile)
    app.innerHTML='Platz '+s.rank+' <button data-action="start">Neustart</button>'
    race=null
  }
}
app.innerHTML='<button data-action="start">Rennen starten</button>'
requestAnimationFrame(frame)
