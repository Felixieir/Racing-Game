import { vehicle } from './car.js'
import { world } from './world.js'
import { release } from './batch.js'

function studio(T,root) {
  const floor=new T.Mesh(new T.PlaneGeometry(250,250),new T.MeshPhongMaterial({color:0x15151a,specular:0x30303a,shininess:6}))
  floor.rotation.x=-Math.PI/2
  root.add(floor)
  return ['','','','','#fff3ed','#c5c6e8']
}

export function createGraphics(T,scene) {
  const root=new T.Group(), cars=new Map()
  scene.add(root)
  const previousFog=scene.fog
  let ready=false
  return {
    update(state) {
      if(!ready){
        const palette=state.phase==='menu'?studio(T,root):world(T,scene,root,state)
        const key=new T.DirectionalLight(palette[4],2.65)
        key.position.set(-5,9,-7)
        const rim=new T.DirectionalLight(0xffe6dc,1.22)
        rim.position.set(6,2,4)
        root.add(key,rim,new T.HemisphereLight(0xe4f0ff,palette[5],1.61))
        ready=true
      }
      for(const [id,model] of cars)if(!state.cars.some(car=>car.id===id)){
        release(model.body)
        cars.delete(id)
      }
      for(const car of state.cars) {
        const key=[car.vehicleId,car.color,car.rims,car.spoiler].join('/')
        const last=cars.get(car.id)
        if(last?.key!==key) {
          if(last) release(last.body)
          cars.set(car.id,{...vehicle(T,root,car),key})
        }
        cars.get(car.id).update(car,state.time)
      }
    },
    dispose() {
      release(root)
      cars.clear()
      scene.fog=previousFog
    }
  }
}
