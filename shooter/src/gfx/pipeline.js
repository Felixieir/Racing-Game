import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { NOISE, U } from './materials.js'

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }'
const DEPTH = /* glsl */`
uniform sampler2D tDepth; uniform vec2 uNF; uniform mat4 uPInv;
float linZ(float d){ return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); }
vec3 viewPos(vec2 uv){ float d=texture2D(tDepth,uv).r; vec4 p=uPInv*vec4(uv*2.-1.,d*2.-1.,1.); return p.xyz/p.w; }
`
const mk = (fs, uniforms, defines = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 vUv;\n' + fs, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: false })
const u = v => ({ value: v })

export class Pipeline {
  constructor(renderer, scene, camera, q) {
    this.r = renderer; this.scene = scene; this.cam = camera; this.fq = new FullScreenQuad(); this.scale = 1; this.exposure = 1; this.frame = 0
    this.fx = { hurt: 0, flash: 0, dead: 0, ads: 0, fade: 1 }
    this.common = { tDepth: u(null), uNF: u(new THREE.Vector2()), uPInv: u(new THREE.Matrix4()), uVInv: u(new THREE.Matrix4()), uPx: u(new THREE.Vector2()) }
    this.setQuality(q)
  }
  setQuality(q) {
    this.q = q; const C = this.common
    this.mAO?.dispose(); this.mVol?.dispose()
    // Umgebungsverdeckung aus der Tiefe (spiralförmige Abtastung, Normalen aus Tiefengradienten)
    this.mAO = mk(DEPTH + NOISE + /* glsl */`
      uniform vec2 uPx; uniform mat4 projectionMatrix_;
      void main(){
        float d0=texture2D(tDepth,vUv).r; if(d0>.99999||d0<.6){ gl_FragColor=vec4(1.); return; }
        vec3 p=viewPos(vUv); vec3 r=viewPos(vUv+vec2(uPx.x,0.)),l=viewPos(vUv-vec2(uPx.x,0.)),t=viewPos(vUv+vec2(0.,uPx.y)),b=viewPos(vUv-vec2(0.,uPx.y));
        vec3 dx=abs(r.z-p.z)<abs(p.z-l.z)?r-p:p-l, dy=abs(t.z-p.z)<abs(p.z-b.z)?t-p:p-b; vec3 n=normalize(cross(dx,dy));
        float R=.75, sr=min(.16,R*.9/-p.z), phi=ign(gl_FragCoord.xy)*6.2831, o=0.; float asp=uPx.x/uPx.y;
        for(int i=0;i<AO_N;i++){ float k=(float(i)+.5)/float(AO_N), a=float(i)*2.4+phi; vec2 uv=vUv+vec2(cos(a)*asp,sin(a))*k*sr; vec3 v=viewPos(uv)-p; float vv=dot(v,v); float f=max(0.,1.-vv/(R*R)); o+=f*max(0.,dot(v,n)-.012*-p.z*.15-.02)/(sqrt(vv)+.02); }
        o=clamp(1.-o*2.1/float(AO_N),0.,1.); gl_FragColor=vec4(o*o*.5+o*.5,0.,0.,1.);
      }`, { ...C }, { AO_N: q.ao || 1 })
    // Volumetrisches Licht: Strahlmarsch durch die statische Sonnenschattenkarte
    this.mVol = mk(DEPTH + NOISE + /* glsl */`
      #include <packing>
      uniform mat4 uVInv, uSM; uniform sampler2D tShadow; uniform vec3 uSun, uSunCol, uFogCol, uSkyFog; uniform float uTime, uDens, uFlash; uniform vec3 uFlashPos;
      float dens(vec3 p){ float h=exp(-max(0.,p.y-uBase)*.16); float n=vnoise(p.xz*.055+vec2(uTime*.05,uTime*.02)+p.y*.11)*.7+vnoise(p.xz*.19-vec2(uTime*.07,0.)+p.y*.23)*.3; return uDens*h*mix(.35,1.75,smoothstep(.25,.8,n)); }
      void main(){
        float z=texture2D(tDepth,vUv).r; bool sky=z>.99999; vec3 v=viewPos(vUv); vec3 o=uVInv[3].xyz; vec3 wp=(uVInv*vec4(v,1.)).xyz; vec3 rd=wp-o; float L=length(rd); rd/=L; if(sky)L=260.;
        float M=min(L,85.), c=dot(rd,uSun), g=.72; float hg=(1.-g*g)/pow(1.+g*g-2.*g*c,1.5)*.0796; float ph=hg*1.5+.035;
        float j=ign(gl_FragCoord.xy), T=1.; vec3 S=vec3(0.); float prev=0.;
        for(int i=0;i<VOL_N;i++){ float k=(float(i)+j)/float(VOL_N); float t=M*k*k*.85+M*k*.15; float dt=t-prev; prev=t; vec3 p=o+rd*t; float s=dens(p);
          vec4 q=uSM*vec4(p,1.); vec3 sc=q.xyz/q.w; float vis=1.; if(sc.x>0.&&sc.x<1.&&sc.y>0.&&sc.y<1.) vis=step(sc.z-.0008,unpackRGBAToDepth(texture2D(tShadow,sc.xy)));
          float ext=exp(-s*dt); vec3 Li=uSunCol*vis*ph+uFogCol*(.55+.45*vis); vec3 fd=p-uFlashPos; Li+=vec3(1.,.62,.3)*uFlash/(1.+dot(fd,fd)*1.4); S+=T*(1.-ext)*Li; T*=ext; }
        if(L>85.){ float s=uDens*.8*exp(-max(0.,o.y+rd.y*110.-uBase)*.05); float ext=exp(-s*(L-85.)); if(sky) ext=mix(ext,1.,smoothstep(-.02,.3,rd.y)); S+=T*(1.-ext)*(uSunCol*ph*.55+uSkyFog); T*=ext; }
        gl_FragColor=vec4(S,T);
      }`.replace(/uBase/g, 'uBaseY').replace('uniform float uTime,', 'uniform float uBaseY, uTime,'), { ...C, uSM: u(new THREE.Matrix4()), tShadow: u(null), uSun: u(new THREE.Vector3()), uSunCol: u(new THREE.Vector3()), uFogCol: u(new THREE.Vector3()), uSkyFog: u(new THREE.Vector3()), uTime: U.uTime, uDens: u(.02), uBaseY: u(2), uFlash: u(0), uFlashPos: u(new THREE.Vector3()) }, { VOL_N: q.vol })
    if (this.mBlur) { this.resize(); return }
    // Tiefenbewusste Unschärfe für AO und Volumen
    this.mBlur = mk(DEPTH + /* glsl */`uniform sampler2D tSrc; uniform vec2 uDir; void main(){ float z0=linZ(texture2D(tDepth,vUv).r); vec4 s=texture2D(tSrc,vUv); float w=1.; for(int i=-3;i<=3;i++){ if(i==0)continue; vec2 uv=vUv+uDir*float(i); float z=linZ(texture2D(tDepth,uv).r); float k=exp(-float(i*i)*.16)*max(0.,1.-abs(z-z0)/(z0*.06+.05)); s+=texture2D(tSrc,uv)*k; w+=k; } gl_FragColor=s/w; }`, { ...C, tSrc: u(null), uDir: u(new THREE.Vector2()) })
    // HDR-Zusammenführung
    this.mComb = mk(DEPTH + /* glsl */`uniform sampler2D tCol,tAO,tVol; uniform vec2 uHalf; uniform float uAO;
      vec4 up(sampler2D t, float z0){ vec4 s=vec4(0.); float w=0.; for(int y=0;y<2;y++)for(int x=0;x<2;x++){ vec2 uv=(floor(vUv/uHalf-.5)+vec2(x,y)+.5)*uHalf; vec2 f=1.-abs(vUv/uHalf-.5-floor(vUv/uHalf-.5)-vec2(x,y)); float z=linZ(texture2D(tDepth,uv).r); float k=f.x*f.y/(abs(z-z0)/z0*20.+.02)+1e-4; s+=texture2D(t,uv)*k; w+=k; } return s/w; }
      void main(){ float d=texture2D(tDepth,vUv).r, z=linZ(d); vec3 c=min(texture2D(tCol,vUv).rgb,vec3(60.)); if(any(isnan(c)))c=vec3(0.);
        float l=dot(c,vec3(.3,.6,.1)); float ao=mix(1.,up(tAO,z).r,uAO*(1.-smoothstep(1.2,5.,l)*.7)*(1.-smoothstep(40.,75.,z))); vec4 v=up(tVol,z);
        gl_FragColor=vec4(c*ao*v.a+v.rgb,1.); }`, { ...C, tCol: u(null), tAO: u(null), tVol: u(null), uHalf: u(new THREE.Vector2()), uAO: u(1) })
    this.mDown = mk(/* glsl */`uniform sampler2D tSrc; uniform vec2 uPx; uniform float uFirst; vec3 s(float x,float y){ vec3 c=texture2D(tSrc,vUv+vec2(x,y)*uPx).rgb; if(uFirst>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.0,2.4,l)/(1.+l*.12); } return c; }
      void main(){ vec3 c=s(0.,0.)*.125+(s(-2.,-2.)+s(2.,-2.)+s(-2.,2.)+s(2.,2.))*.03125+(s(0.,-2.)+s(-2.,0.)+s(2.,0.)+s(0.,2.))*.0625+(s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.))*.125; gl_FragColor=vec4(c,1.); }`, { tSrc: u(null), uPx: u(new THREE.Vector2()), uFirst: u(0) })
    this.mUp = mk(/* glsl */`uniform sampler2D tSrc,tAdd; uniform vec2 uPx; uniform float uK; vec3 s(float x,float y){ return texture2D(tSrc,vUv+vec2(x,y)*uPx).rgb; } void main(){ vec3 c=s(0.,0.)*.25+(s(-1.,0.)+s(1.,0.)+s(0.,-1.)+s(0.,1.))*.125+(s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.))*.0625; gl_FragColor=vec4(c*uK+texture2D(tAdd,vUv).rgb,1.); }`, { tSrc: u(null), tAdd: u(null), uPx: u(new THREE.Vector2()), uK: u(.85) })
    // Automatische Belichtung (1x1, träge Adaption)
    this.mExp = mk(/* glsl */`uniform sampler2D tSrc,tPrev; uniform float uK; void main(){ float s=0.,w=0.; for(int y=0;y<5;y++)for(int x=0;x<7;x++){ vec2 p=(vec2(x,y)+.5)/vec2(7.,5.); float k=1.-.6*length(p-.5); s+=log(max(.004,dot(texture2D(tSrc,p).rgb,vec3(.3,.6,.1))))*k; w+=k; } float e=clamp(.27/exp(s/w),.42,2.6); e=mix(1.,e,.62); float p=texture2D(tPrev,vec2(.5)).r; gl_FragColor=vec4(p<=0.?e:mix(p,e,uK),0.,0.,1.); }`, { tSrc: u(null), tPrev: u(null), uK: u(1) })
    // Tonemapping (AgX), Farbkorrektur, Vignette, Schadenseffekte
    this.mOut = mk(NOISE + /* glsl */`uniform sampler2D tHDR,tBloom,tExp; uniform float uTime,uHurt,uFlash,uDead,uAds,uFade,uEv; uniform vec2 uPx;
      vec3 agxC(vec3 x){ vec3 x2=x*x,x4=x2*x2; return 15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+.4298*x2+.1191*x-.00232; }
      vec3 agx(vec3 v){ const mat3 A=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104); v=A*v; v=clamp(log2(max(v,1e-10)),-12.47393,4.026069); v=(v+12.47393)/16.5; v=agxC(v);
        float l=dot(v,vec3(.2126,.7152,.0722)); v=pow(max(v,0.),vec3(1.42,1.4,1.37))*1.12; l=dot(v,vec3(.2126,.7152,.0722)); v=l+(v-l)*1.24;
        const mat3 B=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116); return clamp(B*v,0.,1.); }
      void main(){ vec2 c=vUv-.5; float r2=dot(c,c); vec2 ca=c*r2*(.006+.02*uHurt); vec3 h; h.r=texture2D(tHDR,vUv+ca).r; h.g=texture2D(tHDR,vUv).g; h.b=texture2D(tHDR,vUv-ca).b;
        vec3 b=texture2D(tBloom,vUv).rgb; h=mix(h,b*.2,.16); float e=texture2D(tExp,vec2(.5)).r*uEv; vec3 o=agx(h*e*(1.+uFlash*.12));
        float l=dot(o,vec3(.3,.59,.11)); o=mix(o,o*vec3(1.045,1.0,.93)+vec3(-.004,.0,.012),.8); // warme Lichter, kühle Schatten
        float v=1.-smoothstep(.18,.95,r2*2.)*(.42+.18*uAds); o*=v;
        o=mix(o,vec3(l)*vec3(1.,.93,.9),uDead*.85+uHurt*.25); o=mix(o,vec3(.32,.02,.01)*(.4+l),smoothstep(.12,.62,r2*1.6+vnoise(vUv*9.)*.08)*uHurt*.85);
        gl_FragColor=vec4(o*uFade,1.); }`, { tHDR: u(null), tBloom: u(null), tExp: u(null), uTime: U.uTime, uHurt: u(0), uFlash: u(0), uDead: u(0), uAds: u(0), uFade: u(1), uEv: u(1), uPx: u(new THREE.Vector2()) })
    // Kantenglättung (FXAA light), Schärfung, Filmkorn
    this.mFin = mk(NOISE + /* glsl */`uniform sampler2D tSrc; uniform vec2 uPx; uniform float uTime,uGrain; float L(vec3 c){return dot(c,vec3(.299,.587,.114));} vec3 S(vec2 o){return texture2D(tSrc,vUv+o*uPx).rgb;}
      void main(){ vec3 m=S(vec2(0.)),nw=S(vec2(-1,-1)),ne=S(vec2(1,-1)),sw=S(vec2(-1,1)),se=S(vec2(1,1)); float a=L(nw),b=L(ne),c=L(sw),d=L(se),e=L(m); float mn=min(e,min(min(a,b),min(c,d))),mx=max(e,max(max(a,b),max(c,d))); vec3 o=m;
        if(mx-mn>max(.045,mx*.13)){ vec2 dir=vec2(-((a+b)-(c+d)),((a+c)-(b+d))); float rd=max((a+b+c+d)*.03125,.0078); dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+rd),-8.,8.); vec3 A=.5*(S(dir*(1./3.-.5))+S(dir*(2./3.-.5))); vec3 B=A*.5+.25*(S(dir*-.5)+S(dir*.5)); float lb=L(B); o=lb<mn||lb>mx?A:B; }
        else { vec3 n=S(vec2(0,-1)),s=S(vec2(0,1)),w=S(vec2(-1,0)),q=S(vec2(1,0)); o=clamp(m+(m*4.-n-s-w-q)*.16,min(m,min(min(n,s),min(w,q)))*.92,max(m,max(max(n,s),max(w,q)))*1.08); }
        float g=hash12(gl_FragCoord.xy+fract(uTime)*631.)+hash12(gl_FragCoord.yx+fract(uTime*1.7)*317.)-1.; float l=L(o); o+=g*uGrain*(1.-l*.65); 
        gl_FragColor=vec4(o+(hash12(gl_FragCoord.xy+7.)-.5)/255.,1.); }`, { tSrc: u(null), uPx: u(new THREE.Vector2()), uTime: U.uTime, uGrain: u(.026) })
    this.mCopy = mk('uniform sampler2D tSrc; void main(){ gl_FragColor=texture2D(tSrc,vUv); }', { tSrc: u(null) })
    const o = { depthBuffer: false, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }
    this.exp = [new THREE.WebGLRenderTarget(1, 1, o), new THREE.WebGLRenderTarget(1, 1, o)]
    this.resize()
  }
  resize() {
    const W = innerWidth, H = innerHeight, dpr = Math.min(devicePixelRatio, this.q.dpr); this.r.setPixelRatio(dpr); this.r.setSize(W, H)
    const w = this.w = Math.max(2, W * dpr * this.scale | 0), h = this.h = Math.max(2, H * dpr * this.scale | 0), hw = Math.ceil(w / 2), hh = Math.ceil(h / 2)
    this.rts?.forEach(t => { t.depthTexture?.dispose(); t.dispose() })
    const f = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...o })
    this.rtS = f(w, h, { depthBuffer: true, samples: this.q.msaa }); this.rtS.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); this.rtS.depthTexture.minFilter = this.rtS.depthTexture.magFilter = THREE.NearestFilter
    this.rtC = f(w, h); const ao = { type: THREE.UnsignedByteType }; this.rtA = [f(hw, hh, ao), f(hw, hh, ao)]; this.rtV = [f(hw, hh), f(hw, hh)]
    this.bl = []; let bw = hw, bh = hh; for (let i = 0; i < 6 && bw > 8 && bh > 8; i++) { this.bl.push([f(bw, bh), f(bw, bh)]); bw = Math.ceil(bw / 2); bh = Math.ceil(bh / 2) }
    this.rtL = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false })
    this.rts = [this.rtS, this.rtC, ...this.rtA, ...this.rtV, ...this.bl.flat(), this.rtL]; this.hw = hw; this.hh = hh
    this.cam.aspect = W / H; this.cam.updateProjectionMatrix()
  }
  pass(m, rt) { this.fq.material = m; this.r.setRenderTarget(rt); this.fq.render(this.r) }
  render(dt, sunLight) {
    const r = this.r, C = this.common, q = this.q; this.frame++
    r.setRenderTarget(this.rtS); r.render(this.scene, this.cam)
    C.tDepth.value = this.rtS.depthTexture; C.uNF.value.set(this.cam.near, this.cam.far); C.uPInv.value.copy(this.cam.projectionMatrixInverse); C.uVInv.value.copy(this.cam.matrixWorld); C.uPx.value.set(1 / this.w, 1 / this.h)
    const [a0, a1] = this.rtA, [v0, v1] = this.rtV, B = this.mBlur.uniforms
    if (q.ao) { this.pass(this.mAO, a0); B.tSrc.value = a0.texture; B.uDir.value.set(1.4 / this.hw, 0); this.pass(this.mBlur, a1); B.tSrc.value = a1.texture; B.uDir.value.set(0, 1.4 / this.hh); this.pass(this.mBlur, a0) }
    const V = this.mVol.uniforms; if (sunLight.shadow.map) { V.tShadow.value = sunLight.shadow.map.texture; V.uSM.value.copy(sunLight.shadow.matrix) }
    this.pass(this.mVol, v0); B.tSrc.value = v0.texture; B.uDir.value.set(1.5 / this.hw, 0); this.pass(this.mBlur, v1); B.tSrc.value = v1.texture; B.uDir.value.set(0, 1.5 / this.hh); this.pass(this.mBlur, v0)
    const M = this.mComb.uniforms; M.tCol.value = this.rtS.texture; M.tAO.value = a0.texture; M.tVol.value = v0.texture; M.uHalf.value.set(1 / this.hw, 1 / this.hh); M.uAO.value = q.ao ? 1 : 0; this.pass(this.mComb, this.rtC)
    const D = this.mDown.uniforms, P = this.mUp.uniforms, bl = this.bl; let src = this.rtC
    for (let i = 0; i < bl.length; i++) { D.tSrc.value = src.texture; D.uPx.value.set(1 / src.width, 1 / src.height); D.uFirst.value = i ? 0 : 1; this.pass(this.mDown, bl[i][0]); src = bl[i][0] }
    let up = bl.at(-1)[0]; for (let i = bl.length - 2; i >= 0; i--) { P.tSrc.value = up.texture; P.tAdd.value = bl[i][0].texture; P.uPx.value.set(1 / up.width, 1 / up.height); this.pass(this.mUp, bl[i][1]); up = bl[i][1] }
    const [e0, e1] = this.exp, E = this.mExp.uniforms; E.tSrc.value = this.rtC.texture; E.tPrev.value = e0.texture; E.uK.value = this.frame < 3 ? 1 : 1 - Math.exp(-dt * 1.6); this.pass(this.mExp, e1); this.exp = [e1, e0]
    const O = this.mOut.uniforms, X = this.fx; O.tHDR.value = this.rtC.texture; O.tBloom.value = up.texture; O.tExp.value = e1.texture; O.uHurt.value = X.hurt; O.uFlash.value = X.flash; O.uDead.value = X.dead; O.uAds.value = X.ads; O.uFade.value = X.fade; O.uEv.value = this.exposure; this.pass(this.mOut, this.rtL)
    const F = this.mFin.uniforms; F.tSrc.value = this.rtL.texture; F.uPx.value.set(1 / this.w, 1 / this.h); this.pass(this.mFin, null)
  }
}
