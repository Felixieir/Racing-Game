// Project short-range lamps directly onto the road in wet or dark races.
// Geometry carries the real road elevation, including bends and banking.
// This avoids per-car spotlights, shadow maps and floating light decals.
export function lightRoad(T, root, road, map, wet) {
  const pos = new T.Vector3(),
    right = new T.Vector2()
  const signals = new T.Vector2()
  const mesh = road.draw(
    root,
    {
      fog: true,
      uniforms: {
        ...T.UniformsUtils.clone(T.UniformsLib.fog),
        albedo: { value: map },
        wet: { value: wet ? 1 : 0 },
        car: { value: pos },
        right: { value: right },
        signals: { value: signals },
      },
      vertexShader: `
      #include <fog_pars_vertex>
      varying vec2 coord;
      varying vec3 wpos;
      void main(){
        coord=uv;
        wpos=position;
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }
    `,
      fragmentShader: `
      #include <fog_pars_fragment>
      uniform sampler2D albedo;
      uniform float wet;
      uniform vec3 car;
      uniform vec2 right,signals;
      varying vec2 coord;
      varying vec3 wpos;
      void main(){
        vec3 base=texture2D(albedo,coord).rgb;
        vec3 d=wpos-car;
        float side=abs(dot(d.xz,right));
        float longitudinal=dot(d.xz,vec2(right.y,-right.x));
        float beam=1.-smoothstep(.42,1.,abs(side-.65)/(1.+.39*max(longitudinal,0.)));
        beam*=smoothstep(2.,6.,longitudinal)*(1.-smoothstep(11.,38.,longitudinal));
        float taillight=max(0.,1.-abs(side-.67))*(1.-smoothstep(0.,3.2,abs(longitudinal+2.35)));
        float lamp=pow(.5+.5*cos((coord.y/9.-.333)*6.283),7.);
        float edge=smoothstep(.22,.55,abs(coord.x-.5));
        float intensity=clamp(1.-abs(d.y)*.15,0.,1.);
        vec3 pulse=signals.y>.5 ? vec3(.02,.49,1.) : vec3(.39,.012,.02)*(.5+signals.x);
        vec3 illumination=vec3(.95,.95,.84)*beam+pulse*taillight;
        vec3 road=base+lamp*(.28+edge)*vec3(.094,.066,.059);
        road+=wet*vec3(.08,.108,.13)*pow(1.-abs(normalize(wpos-cameraPosition).y),5.);
        road+=intensity*illumination*(base*3.+vec3(.081));
        gl_FragColor=vec4(road,1.);
        #include <fog_fragment>
        #include <colorspace_fragment>
      }
    `,
    },
    T.ShaderMaterial,
  )
  mesh.material.addEventListener('dispose', () => map.dispose())
  return (car) => {
    pos.copy(car.position)
    right.set(Math.cos(car.yaw), -Math.sin(car.yaw))
    signals.set(car.brake, car.boosting ? 1 : 0)
  }
}
