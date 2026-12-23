import * as THREE from 'three'
const graphics = import.meta.glob('./graphics/index.js', { eager: true })
const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 2000)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setSize(innerWidth, innerHeight)
document.querySelector('#app').append(renderer.domElement)
const view = graphics['./graphics/index.js']?.createGraphics(THREE, scene)
const car = { id:'player', vehicleId:'apex-01', position:{x:0,y:0,z:0}, yaw:0,pitch:0,roll:0,speed:0,steer:0,rpm:900,gear:1,brake:0,drift:0,damage:0,nitro:1,boosting:false,airborne:false,color:'#e52535',rims:0,spoiler:0 }
const state = { phase:'menu', mode:'free', time:0, playerId:'player', camera,
  weather:{ preset:'sunset',rain:0,fog:0.2 }, cars:[car], collisions:[],
  track:{id:'preview',closed:false,length:400,width:16,ramps:[],obstacles:[],points:Array.from({length:101},(_,i)=>({x:0,y:0,z:40-i*4,s:i*4,yaw:0}))} }
camera.position.set(4,2,-6)
camera.lookAt(0,0.7,0)
const clock = new THREE.Clock()
renderer.setAnimationLoop(()=>{
  const dt = Math.min(clock.getDelta(),0.1)
  state.time += dt
  view?.update(state,dt)
  renderer.render(scene,camera)
})
window.addEventListener('pagehide',()=>view?.dispose(),{once:true})
