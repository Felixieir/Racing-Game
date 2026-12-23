import { Batch, texture } from './batch.js'

const carbon=0x171820, glass=0x181e2a, rubber=0x0d0e12, chrome=0xdae4ed
const ring = (x,y,z,rx,ry,angle) => [x+rx*Math.cos(angle),y+ry*Math.sin(angle),z]

// Shared environment for the clear coat. Two white softboxes and a warm
// horizon keep the silhouette readable at night and in the garage.
export function lightbox(T,studio) {
  const faces=[]
  for(let i=0;i<6;i++) {
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=64
    const c=canvas.getContext('2d')
    const gradient=c.createLinearGradient(0,0,0,64)
    gradient.addColorStop(0,studio?'#262841':'#495e96')
    gradient.addColorStop(.28,studio?'#3e4660':'#b2c3dd')
    gradient.addColorStop(.45,studio?'#5e6572':'#ebc6b3')
    gradient.addColorStop(.49,'#15141c')
    gradient.addColorStop(1,'#060608')
    c.fillStyle=i===2?'#22253b':i===3?'#060608':gradient
    c.fillRect(0,0,64,64)
    if(i===2){
      c.fillStyle='white'
      c.fillRect(6,5,9,54)
      c.fillRect(49,5,9,54)
    }else if(i!==3){
      c.fillStyle='#ffefee'
      c.fillRect(5,14,54,4)
      c.fillRect(5,23,54,1)
    }
    faces.push(canvas)
  }
  const map=new T.CubeTexture(faces)
  map.colorSpace=T.SRGBColorSpace
  map.needsUpdate=true
  return map
}

function wheel(b,x,z,side,rim) {
  const face=x+side*.16, y=.344
  const p=(a,r,depth=0)=>[face+side*depth,y+Math.sin(a)*r,z+Math.cos(a)*r]
  for(let i=0;i<24;i++){
    const a=i*Math.PI/12, n=a+Math.PI/12
    b.quad(p(a,.34),p(n,.34),p(n,.34,-.32),p(a,.34,-.32),rubber)
    b.quad(p(a,.34),p(n,.34),p(n,.266),p(a,.266),0x1d1d23)
    b.quad(p(a,.266),p(n,.266),p(n,.253),p(a,.253),rim===2?chrome:0x727379)
    b.tri(p(a,.253),p(n,.253),p(0,0),carbon)
  }
  const count=[5,8,7][rim]||5
  for(let i=0;i<count;i++) {
    const a=i*2*Math.PI/count
    b.quad(p(a,.253,.005),p(a+.2,.253,.005),p(a+.9,.058,.014),p(a-.12,.058,.014),[0x9297a1,0xc89055,chrome][rim])
    b.tri(p(a,.061,.015),p(a+2*Math.PI/count,.061,.015),p(0,0,.017),chrome)
  }
}

function fender(b,s,z,paint) {
  const p=(a,r,x)=>[s*x,.344+Math.sin(a)*r,z+Math.cos(a)*r]
  for(let i=-1;i<13;i++){
    const a=i*Math.PI/12,n=a+Math.PI/12
    b.quad(p(a,.356,1),p(n,.356,1),p(n,.396,1),p(a,.396,1),carbon)
    b.quad(p(a,.396,1),p(n,.396,1),p(n,.426,.924),p(a,.426,.924),paint)
    b.quad(p(a,.356,1),p(n,.356,1),p(n,.356,.82),p(a,.356,.82),rubber)
  }
}

function shell(b,paint,model) {
  const hatch=[2,4,6,8,10].includes(model)
  const muscle=[5,9,15,18].includes(model)
  const hyper=model>=19 || model===14
  const roof=(hatch?1.43:hyper?1.15:1.28)+(model%3)*.035
  const upper=muscle?.875:.812
  const hood=muscle?.703:.569
  const aft=hatch?1.92:hyper?1.74:1.62
  const rear=hatch?1.47:hyper?.515:.663+(model%3)*.052
  const nose=hatch?-.525:hyper?-.405:-.21
  const shield=hyper?-1.31:-1.008
  const sections=[
    [-2.26,.84,hood],[-2.08,.94,hood+.063],[-1.42,.97,upper-.06],[-.92,.93,upper-.02],
    [.7,.935,.84],[1.41,.99,.9],[1.99,.968,.86],[2.21,.915,.82]
  ]
  const hull=sections.map(([z,w,y])=>[
    [-w*.9,.18,z],[-w,.58,z],[-w*.94,y-.055,z],[-w*.71,y,z],
    [0,y+.024,z],[w*.71,y,z],[w*.94,y-.055,z],[w,.58,z],[w*.9,.18,z]
  ])
  for(let i=1;i<hull.length;i++){
    const a=hull[i-1], c=hull[i]
    for(let n=0;n<8;n++) b.quad(a[n],a[n+1],c[n+1],c[n],paint,[.68,.92,1,1,1,1,.92,.68][n])
  }
  for(const a of [hull[0],hull.at(-1)]) {
    for(let i=1;i<8;i++) b.tri(a[0],a[i],a[i+1],paint)
  }
  // Narrow frames parallel to the glass avoid overlapping coplanar faces.
  const canopy = [[shield,upper-.035,.79],[nose,roof-.045,.61],[.22,roof,.624],[rear,roof-.048,.61],[aft,.88,.79]]
  for(let i=1;i<canopy.length;i++){
    const [z,y,w]=canopy[i-1], [nz,ny,nw]=canopy[i]
    const frame=i===4?.143:i===1?.051:0
    const material=frame?glass:paint
    b.quad([-w+frame,y,z],[w-frame,y,z],[nw-frame,ny,nz],[-nw+frame,ny,nz],material)
    for(const s of [-1,1]){
      const a=[s*w,y,z], c=[s*nw,ny,nz], d=[s*.858,.755,nz], e=[s*.858,.755,z]
      const f=[s*(w-frame),y,z],g=[s*(nw-frame),ny,nz]
      if(frame)b.quad(a,c,g,f,paint)
      b.quad(a,c,d,e,i===4?paint:glass)
      if(i===2) b.quad([a[0]+s*.005,a[1],z],[a[0]+s*.005,a[1],z+.04],[e[0]+s*.005,e[1],z+.04],[e[0]+s*.005,e[1],z],paint)
    }
  }
  for(const s of [-1,1]){
    for (const z of [-1.4,1.4]) fender(b,s,z,paint)
    b.box(s*.926,.18,0,.12,.11,2.08,carbon)
    b.box(s*.937,.656,.366,.022,.035,.205,carbon)
    b.box(s*.902,.838,-.67,.212,.04,.05,carbon)
    b.box(s*.989,.875,-.67,.221,.088,.145,paint)
    b.box(s*1.004,.874,-.586,.174,.064,.015,glass)
    const p=(x,y,z=-2.275)=>[x*s,y,z]
    b.quad(p(.33,hood-.03),p(.829,hood-.03),p(.8,hood-.148),p(.418,hood-.148),carbon)
    b.quad(p(.395,hood-.052,-2.28),p(.803,hood-.052,-2.28),p(.781,hood-.105,-2.28),p(.438,hood-.105,-2.28),0xf3ffff)
    b.box(s*.611,.276,-2.279,.316,.145,.045,rubber)
    for(let i=0;i<3;i++)b.box(s*.611,.239+i*.045,-2.303,.276,.014,.017,0x353942)
    b.quad(p(.22,.205),p(.326,.205),p(.4,.396),p(.327,.396),paint)
    if(muscle||hyper) {
      for(let i=0;i<4;i++)b.box(s*.41,.778+i*.017,-1.44+i*.125,.305,.024,.059,carbon)
    }
    if(hyper) {
      b.quad([s*.964,.613,.062],[s*.981,.626,.915],[s*.989,.235,.855],[s*.952,.344,.593],carbon)
    }
  }
  b.box(0,.302,-2.263,.746,.224,.022,rubber)
  b.box(0,.158,-2.2,1.91,.068,.23,carbon)
  b.box(0,hood-.062,-2.28,.098,.043,.01,chrome)
  b.box(0,.268,2.18,1.67,.23,.17,carbon)
  b.box(0,.642,2.21,1.74,.19,.04,rubber)
  b.box(0,.453,2.237,.438,.137,.025,carbon)
  b.box(0,.871,2.135,1.82,.047,.16,paint)
}

function rear(b,lights,car,model) {
  for(const side of [-1,1]){
    b.box(side*.606,.252,2.27,.28,.134,.04,chrome)
    b.box(side*.606,.252,2.291,.244,.092,.03,rubber)
    for(const x of [.1,.24,.35,.81]) b.box(side*x,.203,2.21,.027,.175,.246,carbon)
    if(model%3===0) {
      for(const x of [.378,.549,.72]) lights.box(side*x,.639,2.239,.091,.143,.026,0xff293a)
    } else if(model%3===2){
      lights.box(side*.392,.646,2.239,.78,.044,.026,0xff263a)
      lights.box(side*.787,.63,2.24,.052,.129,.026,0xff313c)
    } else {
      lights.box(side*.576,.68,2.239,.55,.046,.026,0xff293a)
      lights.box(side*.696,.607,2.24,.31,.035,.022,0xff2430)
      lights.box(side*.84,.642,2.24,.029,.092,.022,0xff182b)
    }
    if(car.spoiler) {
      const h=car.spoiler===1?.147:.3
      b.box(side*.56,.86+h*.5,2,.044,h,.15,carbon)
      b.box(side*.96,.86+h,2,.035,.147,.396,carbon)
    }
  }
  if(car.spoiler)b.box(0,car.spoiler===1?1.007:1.16,2,1.94,.054,.306,carbon)
}

function shadowPlane(T) {
  const map=texture(T,64,64,ctx=>{
    const g=ctx.createRadialGradient(32,32,8,32,32,32)
    g.addColorStop(0,'#000f')
    g.addColorStop(.59,'#000d')
    g.addColorStop(1,'#0000')
    ctx.fillStyle=g
    ctx.fillRect(0,0,64,64)
  })
  const shadow=new T.Mesh(new T.PlaneGeometry(3.55,7.56),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}))
  shadow.rotation.x=-Math.PI/2
  shadow.position.y=.045
  return shadow
}

export function vehicle(T,parent,car,envMap) {
  const body = new T.Group()
  parent.add(body)
  const b = new Batch(T), lights = new Batch(T)
  const model=Number(car.vehicleId.slice(-2))||1
  const wheels=[]
  shell(b,car.color,model)
  rear(b,lights,car,model)
  for(const side of [-1,1]) for(const z of [-1.4,1.4]) {
    const x=side*.848
    if(car.id!=='player')wheel(b,x,z,side,car.rims)
    else {
      const rim=new Batch(T)
      wheel(rim,0,0,side,car.rims)
      const obj=rim.draw(body,{shininess:30,specular:0x262938},T.MeshPhongMaterial)
      obj.geometry.translate(0,-.344,0)
      obj.position.set(x,.344,z)
      wheels.push(obj)
    }
  }
  const hull=b.draw(body,{shininess:72,specular:0x464650,envMap,combine:T.AddOperation,reflectivity:.155},T.MeshPhongMaterial)
  const tails=lights.draw(body)
  const flames=new Batch(T)
  for(const x of [-.61,.61]){
    for(let i=0;i<8;i++){
      const p=a=>ring(x,.256,2.31,.119,.06,a*Math.PI/4)
      flames.tri(p(i),p(i+1),[x,.256,3.126],i%2?0x25baff:0xb1ffff)
    }
  }
  const boost=flames.draw(body,{transparent:true,blending:T.AdditiveBlending,depthWrite:false})
  const plate=new Batch(T)
  plate.panel([-.208,.397,2.251],[.208,.397,2.251],[.208,.514,2.251],[-.208,.514,2.251])
  const map=texture(T,128,32,c=>{
    c.fillStyle='#e3ded9'
    c.fillRect(0,0,128,32)
    c.fillStyle='#212030'
    c.font='italic 1000 29px sans-serif'
    c.textAlign='center'
    c.fillText('APEX',64,27)
  })
  plate.draw(body,{map})
  const shadow=shadowPlane(T)
  body.add(shadow)
  body.scale.z=[2,4,6,8,10].includes(model)?.895:model>=19?1.045:1
  return {body,update(car,time,dt) {
    body.position.copy(car.position)
    body.rotation.set(car.pitch,car.yaw,car.roll,'YXZ')
    for(const wheel of wheels){
      wheel.rotation.x-=dt*car.speed/.344
      wheel.rotation.order='YXZ'
      wheel.rotation.y=wheel.position.z<0?-.38*car.steer:0
    }
    shadow.visible=!car.airborne
    shadow.rotation.set(-Math.PI/2,0,-car.roll,'ZXY')
    boost.visible=car.boosting
    boost.material.opacity=.8+.2*Math.sin(52*time)
    tails.material.color.setScalar(car.brake>.05?4:1)
    hull.material.color.setScalar(1-.38*car.damage)
  }}
}
