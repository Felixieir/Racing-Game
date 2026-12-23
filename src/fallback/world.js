import { Batch, texture } from './batch.js'

const skies={
  sunset:['#254178','#ee7583','#ffd598','#fff9d8','#ffca9b','#86708a'],
  clear:['#084998','#59c4ff','#dcfbff','#fffde3','#fff1dc','#b5ddff'],
  night:['#050822','#1b2850','#7e4776','#b9ceff','#88a9ff','#281f4a'],
  rain:['#26324d','#586981','#a7b5ca','#f6f7ea','#ccdcff','#7a8090']
}

function sky(T,root,palette) {
  const values=palette.map(c=>new T.Color(c))
  const mesh=new T.Mesh(new T.SphereGeometry(1,32,20),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{top:{value:values[0]},mid:{value:values[1]},low:{value:values[2]},sun:{value:values[3]}},
    vertexShader:`
      varying vec3 dir;
      void main(){
        dir=position;
        gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
      }
    `,
    fragmentShader:`
      varying vec3 dir;
      uniform vec3 top,mid,low,sun;
      void main() {
        vec3 n=normalize(dir);
        float y=max(n.y,0.);
        float d=distance(n,normalize(vec3(-.25,.148,-1.)));
        vec3 col=mix(low,mid,smoothstep(.0,.24,y));
        col=mix(col,top,smoothstep(.12,.72,y));
        float haze=exp(-d*6.);
        col=mix(col,sun,.58*haze+1.-smoothstep(.078,.081,d));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }
    `
  }))
  mesh.renderOrder=-5
  mesh.frustumCulled=false
  root.add(mesh)
}

function asphalt(T,night,wet) {
  return texture(T,1024,512,(c,w,h)=>{
    c.fillStyle=night?'#29293c':wet?'#484f61':'#585663'
    c.fillRect(0,0,w,h)
    for (let lane=0;lane<4;lane++){
      for (const x of [70,184]) {
        const offset=x+lane*256
        const stripe=c.createLinearGradient(offset-50,0,offset+50,0)
        stripe.addColorStop(0,'#0000')
        stripe.addColorStop(.5,'#0002')
        stripe.addColorStop(1,'#0000')
        c.fillStyle=stripe
        c.fillRect(offset-50,0,100,h)
      }
    }
    const pixels=c.getImageData(0,0,w,h)
    for(let i=0;i<pixels.data.length;i+=4) {
      const t=(Math.random()-.5)*36
      for(let j=0;j<3;j++)pixels.data[i+j]+=t
    }
    c.putImageData(pixels,0,0)
    c.fillStyle=night?'#bab7c7':'#dadad8'
    for(const x of [43,w-53])c.fillRect(x,0,10,h)
    for(const x of [252,508,764])c.fillRect(x,150,8,212)
    for(const x of [0,w-32]){
      c.fillRect(x,0,32,h)
      c.fillStyle='#dd2d3e'
      c.fillRect(x,0,32,h/2)
      c.fillStyle='#eee'
    }
  })
}

function arch(T,root,point,width) {
  const banner=new Batch(T)
  const map=texture(T,1024,128,(c,w,h)=>{
    c.fillStyle='#20202b'
    c.fillRect(0,0,w,h)
    c.fillStyle='#ef2739'
    for(let i=0;i<5;i++){
      for(const x of [40+i*52,w-288+i*52]){
        c.beginPath()
        c.moveTo(x,96)
        c.lineTo(x+32,32)
        c.lineTo(x+63,32)
        c.lineTo(x+32,96)
        c.fill()
      }
    }
    c.fillStyle='white'
    c.font='italic 1000 116px sans-serif'
    c.textAlign='center'
    c.fillText('APEX',w/2,104)
  })
  const g=new T.Group()
  g.position.copy(point)
  g.rotation.y=point.yaw
  root.add(g)
  const w=width/2+1.6
  banner.panel([-w,5,0],[w,5,0],[w,5+w/4,0],[-w,5+w/4,0])
  banner.draw(g,{map})
  const stand=new Batch(T)
  stand.box(0,4.96,-.3,w*2,.085,.6,0xff293a)
  stand.box(0,5+w/8,-.4,w*2,w/4,.72,0x151827)
  for(const s of [-1,1]){
    stand.box(s*(w-.61),2.6,-.38,.69,5.2,.72,0x191927)
    stand.box(s*(w-.61),2.6,0,.2,5,.02,0xff283a)
  }
  for(let i=0;i<32;i++){
    for(let j=0;j<3;j++) stand.box((i-15.5)*width/32,.012,(j-1)*width/32,width/32,.022,width/32,(i+j)%2?0xfefefa:0x15151b)
  }
  stand.draw(g)
}

function road(T,root,track,night,wet) {
  const {points,width,closed,length}=track
  const road=new Batch(T), edge=new Batch(T)
  const w=width/2
  const n=points.length
  const route=closed?[...points,{...points[0],s:length}]:[...points]
  const at=(p,offset,h=0)=>[p.x+Math.cos(p.yaw)*offset,p.y+h,p.z-Math.sin(p.yaw)*offset]
  for(let i=1;i<route.length;i++) {
    const a=route[i-1], b=route[i]
    road.panel(at(a,-w),at(a,w),at(b,w),at(b,-w),a.s/8,b.s/8)
    for(const s of [-w,w]){
      const outer=s*1.065
      edge.quad(at(a,s,-6),at(b,s,-6),at(b,s,.81),at(a,s,.81),i%4?0x585562:0x3c3b4d)
      edge.quad(at(a,s,.81),at(b,s,.81),at(b,outer,.81),at(a,outer,.81),0xafabb0)
      edge.quad(at(a,s*.999,.54),at(b,s*.999,.54),at(b,s*.999,.71),at(a,s*.999,.71),i%6<3?0xff2538:0xe6e1d6)
    }
  }
  road.draw(root,{map:asphalt(T,night,wet)})
  for(const ramp of track.ramps) {
    const point=s=>{
      const i=route.findIndex(p=>p.s>=s)
      const a=route[Math.max(i-1,0)], b=route[i]
      const f=(s-a.s)/(b.s-a.s||1)
      return {x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f+.01+(s-ramp.start)*ramp.height/(ramp.end-ramp.start),z:a.z+(b.z-a.z)*f,yaw:b.yaw}
    }
    const count=Math.ceil((ramp.end-ramp.start)/3)
    let a=point(ramp.start)
    for(let i=1;i<=count;i++) {
      const b=point(ramp.start+(ramp.end-ramp.start)*i/count)
      edge.quad(at(a,-w),at(a,w),at(b,w),at(b,-w),0x21232a)
      for(const s of [-w,w]){
        edge.quad(at(a,s,-ramp.height),at(b,s,-ramp.height),at(b,s,.08),at(a,s,.08),0xbb1724)
        edge.quad(at(a,s,.04),at(b,s,.04),at(b,.93*s,.04),at(a,.93*s,.04),0xff3546)
        if(i>1 && i%3===0)edge.quad(at(a,s*.85,.04),at(a,s*.85,.04).map((v,j)=>v+[-Math.sin(a.yaw),ramp.height/(ramp.end-ramp.start),-Math.cos(a.yaw)][j]),at(b,0,.04),at(b,0,.04).map((v,j)=>v+[Math.sin(a.yaw),-ramp.height/(ramp.end-ramp.start),Math.cos(a.yaw)][j]),0xffbd38)
      }
      a=b
    }
  }
  for(const o of track.obstacles)edge.box(o.x,o.y+1,o.z,o.radius*1.8,2,o.radius*1.8,0xff5523)
  edge.draw(root)
  arch(T,root,points[0],width)
  if(!closed)arch(T,root,points[n-1],width)
}

export function world(T,scene,root,state) {
  const {track,weather}=state
  const night=weather.preset==='night'
  const palette=skies[weather.preset]||skies.sunset
  scene.fog=new T.FogExp2(palette[2],.0018+.002*weather.fog)
  sky(T,root,palette)
  const water = new Batch(T)
  water.box(0,-6,0,9000,3,9000,night?0x1d2541:0x43839d)
  water.draw(root)
  road(T,root,track,night,weather.rain>0)
  return palette
}
