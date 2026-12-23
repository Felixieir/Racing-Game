import { Batch, texture } from './batch.js'

const carbon=0x191a22, glass=0x253448, rubber=0x0d1016, chrome=0xdae4ed
const ring = (x,y,z,rx,ry,angle) => [x+rx*Math.cos(angle),y+ry*Math.sin(angle),z]

function wheel(b,x,z,side,rim) {
  const face=x+side*.16, y=.344
  const p=(a,r,depth=0)=>[face+side*depth,y+Math.sin(a)*r,z+Math.cos(a)*r]
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8, n=a+Math.PI/8
    b.quad(p(a,.34),p(n,.34),p(n,.34,-.32),p(a,.34,-.32),rubber)
    b.quad(p(a,.34),p(n,.34),p(n,.266),p(a,.266),0x1d1d23)
    b.quad(p(a,.266),p(n,.266),p(n,.253),p(a,.253),rim===2?chrome:0x727379)
    b.tri(p(a,.253),p(n,.253),p(0,0),carbon)
  }
  const count=[5,8,7][rim]||5
  for(let i=0;i<count;i++) {
    const a=i*2*Math.PI/count
    b.quad(p(a,.253,.005),p(a+.2,.253,.005),p(a+.9,.058,.014),p(a-.12,.058,.014),[0x707580,0xc89055,chrome][rim])
    b.tri(p(a,.061,.015),p(a+2*Math.PI/count,.061,.015),p(0,0,.017),chrome)
  }
}

export function vehicle(T,parent,car) {
  const body = new T.Group()
  parent.add(body)
  const b = new Batch(T), lights = new Batch(T)
  const paint=car.color
  // Each cross section runs across a six-sided beltline, from front to rear.
  const model=Number(car.vehicleId.slice(-2))||1
  const roof=1.27+(model%5)*.045, shift=(model%4)*.11
  const sections=[
    [-2.26,.84,.59],[-2.08,.94,.67],[-1.42,.97,.79],[-.92,.93,.8],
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
  // Wraparound glass and a continuous roofline.
  const canopy = [[-1.04,.79,.78],[-.26,roof-.045,.61],[.22,roof,.624],[.64+shift,roof-.048,.61],[1.65,.88,.79]]
  for(let i=1;i<canopy.length;i++){
    const [z,y,w]=canopy[i-1], [nz,ny,nw]=canopy[i]
    b.quad([-w,y,z],[w,y,z],[nw,ny,nz],[-nw,ny,nz],i===1||i===4?glass:paint)
    for(const s of [-1,1]){
      const pillar=i===4?.17:.04
      const a=[s*w,y,z], c=[s*nw,ny,nz], d=[s*.858,.755,nz], e=[s*.858,.755,z]
      const f=[s*(w-pillar),y,z],g=[s*(nw-pillar),ny,nz]
      b.quad(a,c,g,f,paint)
      b.quad(a,c,d,e,i===4?paint:glass)
      b.quad(a,[a[0],a[1],z+.04],[e[0],e[1],z+.04],e,i===2?carbon:paint)
    }
  }
  b.box(0,.27,2.18,1.67,.23,.17,carbon)
  b.box(0,.65,2.21,1.74,.19,.04,rubber)
  b.box(0,.47,2.24,.42,.122,.025,chrome)
  b.box(0,.33,-2.262,1.57,.196,.035,rubber)
  b.box(0,.159,-2.2,1.91,.068,.23,carbon)
  b.box(0,.871,2.135,1.82,.047,.16,paint)
  for(const side of [-1,1]){
    for (const z of [-1.4,1.4]) wheel(b,side*.843,z,side,car.rims)
    b.box(side*.926,.18,0,.12,.11,2.08,carbon)
    b.box(side*.937,.656,.366,.022,.035,.205,carbon)
    b.box(side*.928,.865,-.67,.263,.093,.145,paint)
    b.box(side*.95,.864,-.586,.192,.066,.015,glass)
    b.box(side*.622,.548,-2.248,.427,.094,.069,0xedffff)
    b.box(side*.606,.252,2.27,.28,.134,.04,chrome)
    b.box(side*.606,.252,2.291,.244,.092,.03,rubber)
    for(const x of [.1,.24,.35,.81]) b.box(side*x,.203,2.21,.027,.175,.246,carbon)
    lights.box(side*.576,.68,2.239,.55,.046,.026,0xff293a)
    lights.box(side*.696,.607,2.24,.31,.035,.022,0xff2430)
    lights.box(side*.84,.642,2.24,.029,.092,.022,0xff182b)
    if(car.spoiler) {
      const h=car.spoiler===1?.147:.3
      b.box(side*.56,.86+h*.5,2,.044,h,.15,carbon)
      b.box(side*.96,.86+h,2,.035,.147,.396,carbon)
    }
  }
  if(car.spoiler)b.box(0,car.spoiler===1?1.007:1.16,2,1.94,.054,.306,carbon)
  b.draw(body,{shininess:48,specular:0x505054},T.MeshPhongMaterial)
  const tails=lights.draw(body)
  const flames=new Batch(T)
  for(const x of [-.61,.61]){
    for(let i=0;i<8;i++){
      const p=a=>ring(x,.256,2.31,.119,.06,a*Math.PI/4)
      flames.tri(p(i),p(i+1),[x,.256,3.126],i%2?0x25baff:0xb1ffff)
    }
  }
  const boost=flames.draw(body,{transparent:true,blending:T.AdditiveBlending,depthWrite:false})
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
  body.add(shadow)
  return {body,update(car,time) {
    body.position.copy(car.position)
    body.rotation.set(car.pitch,car.yaw,car.roll,'YXZ')
    shadow.visible=!car.airborne
    shadow.rotation.set(-Math.PI/2-car.pitch,0,-car.roll,'ZXY')
    boost.visible=car.boosting
    boost.material.opacity=.8+.2*Math.sin(52*time)
    tails.material.color.setScalar(car.brake>.05?4:1)
  }}
}
