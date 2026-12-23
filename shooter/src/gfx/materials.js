import * as THREE from 'three'

// Globale Shader-Uniforms, die sich alle Materialien teilen
export const U = {
  uTime: { value: 0 },
  uWind: { value: new THREE.Vector3(0.8, 0, 0.35) },
  uRockDetail: { value: null },
  uRockDetailN: { value: null },
  uFadeFar: { value: 38 },
  uCam: { value: new THREE.Vector3() },
}

const NOISE = /* glsl */`
float hash12(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x),mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),f.x),f.y); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
`

// Licht 0 = Sonne mit einmalig gerenderter, hochaufgelöster statischer Schattenkarte,
// Licht 1 = nur Schatten der beweglichen Objekte. Beide zusammen ergeben die Sonnensichtbarkeit.
export function patchChunks() {
  const C = THREE.ShaderChunk
  C.shadowmap_pars_fragment += /* glsl */`
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
  #ifndef SUN_TAPS
    #define SUN_TAPS 8
  #endif
  #define uSoft 2.2
  float ignS(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
  float sunTap(sampler2D m, vec2 uv, float z){ return step(z, unpackRGBAToDepth(texture2D(m, uv))); }
  float sunVisibility(){
    vec3 s = vDirectionalShadowCoord[0].xyz / vDirectionalShadowCoord[0].w;
    vec2 tx = 1.0 / directionalLightShadows[0].shadowMapSize;
    float phi = ignS(gl_FragCoord.xy) * 6.2831853, v = 0.0;
    if (s.x > .001 && s.x < .999 && s.y > .001 && s.y < .999 && s.z < 1.0) {
      float z = s.z + directionalLightShadows[0].shadowBias;
      for (int i = 0; i < SUN_TAPS; i++) {
        float r = sqrt((float(i) + .5) / float(SUN_TAPS)) * uSoft, a = float(i) * 2.3999632 + phi;
        v += sunTap(directionalShadowMap[0], s.xy + vec2(cos(a), sin(a)) * r * tx, z);
      }
      v /= float(SUN_TAPS);
    } else v = 1.0;
    #ifndef NO_DYN
    vec3 d = vDirectionalShadowCoord[1].xyz / vDirectionalShadowCoord[1].w;
    if (v > .01 && d.x > .001 && d.x < .999 && d.y > .001 && d.y < .999 && d.z < 1.0) {
      vec2 t2 = 1.0 / directionalLightShadows[1].shadowMapSize; float w = 0.0;
      float z = d.z + directionalLightShadows[1].shadowBias;
      for (int i = 0; i < 6; i++) { float r = sqrt((float(i) + .5) / 6.0) * 1.7, a = float(i) * 2.3999632 + phi; w += sunTap(directionalShadowMap[1], d.xy + vec2(cos(a), sin(a)) * r * t2, z); }
      v *= w / 6.0;
    }
    #endif
    return v;
  }
#endif
`
  const src = C.lights_fragment_begin
  const a = src.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'), b = src.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )')
  if (a < 0 || b < 0) throw new Error('three-Shaderchunk hat sich geändert')
  C.lights_fragment_begin = src.slice(0, a) + /* glsl */`
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
  {
    DirectionalLight sun = directionalLights[ 0 ];
    getDirectionalLightInfo( sun, directLight );
    float sunVis = 1.0;
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
      if ( receiveShadow ) sunVis = sunVisibility();
    #endif
    directLight.color *= sunVis;
    #ifdef FOLIAGE
      // Durchscheinendes Laub: Licht von hinten, warm eingefärbt
      float back = saturate( dot( - geometryNormal, directLight.direction ) * .6 + .4 );
      float glow = pow( saturate( dot( - geometryViewDir, directLight.direction ) ), 5.0 );
      reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vec3( 1.25, 1.15, .45 ) * ( back * .22 + glow * .8 ) * FOLIAGE_TRANS * vFol.x;
      directLight.color *= mix( .45, 1.0, vFol.x );
    #endif
    RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  }
#endif
` + src.slice(b)
}

const loader = new THREE.TextureLoader()
export const texturesLoading = []
export function tex(name, { srgb = false, repeat = true, aniso = 8 } = {}) {
  let done; texturesLoading.push(new Promise(r => { done = r }))
  const t = loader.load(`./assets/tex/${name}`, done, undefined, () => { console.error('Textur fehlt', name); done() })
  t.flipY = false; t.anisotropy = aniso
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}
export const pbr = (n, o) => ({ map: tex(n + '_c.webp', { ...o, srgb: true }), normalMap: tex(n + '_n.jpg', o) })

export const SUN_TAPS = { value: 12 }
function common(sh) {
  sh.uniforms.uTime = U.uTime; sh.uniforms.uWind = U.uWind; sh.uniforms.uCam = U.uCam; sh.uniforms.uFadeFar = U.uFadeFar
}
const UNPACK_N = /* glsl */`
  vec3 mapN; mapN.xy = ( packedN.xy * 2.0 - 1.0 ); mapN.z = sqrt( max( 0.0, 1.0 - dot( mapN.xy, mapN.xy ) ) ); mapN.xy *= normalScale;
  normal = normalize( tbn * mapN );
`
// Undurchsichtiges Scan-Material: normalMap.rg = Normale, .b = Rauheit
export function scanMaterial(maps, { detail = 0, tint, rough = 1, side = THREE.FrontSide, wet = 0 } = {}) {
  const m = new THREE.MeshStandardMaterial({ ...maps, roughness: rough, metalness: 0, side, normalScale: new THREE.Vector2(1, -1) })
  if (tint) m.color.set(tint)
  m.defines = { ...m.defines, SUN_TAPS: SUN_TAPS.value }
  m.onBeforeCompile = sh => {
    common(sh)
    if (detail) { sh.uniforms.uRockDetail = U.uRockDetail; sh.uniforms.uRockDetailN = U.uRockDetailN }
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
      { vec4 q = vec4( transformed, 1.0 ); vec3 nn = objectNormal;
      #ifdef USE_INSTANCING
        q = instanceMatrix * q; nn = mat3( instanceMatrix ) * nn;
      #endif
      vWP = ( modelMatrix * q ).xyz; vWN = normalize( mat3( modelMatrix ) * nn ); }`)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
      varying vec3 vWP; varying vec3 vWN;
      uniform sampler2D uRockDetail; uniform sampler2D uRockDetailN; ${NOISE}
      vec3 gDetailN = vec3(0.0); float gDetailR = 1.0;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      vec4 packedN = texture2D( normalMap, vNormalMapUv );
      ${detail ? /* glsl */`{ // Triplanares Steindetail für die Nahansicht
        vec3 w = pow( abs( vWN ), vec3( 4.0 ) ); w /= w.x + w.y + w.z;
        float sc = .62;
        vec3 d = texture2D( uRockDetail, vWP.zy * sc ).rgb * w.x + texture2D( uRockDetail, vWP.xz * sc ).rgb * w.y + texture2D( uRockDetail, vWP.xy * sc ).rgb * w.z;
        vec3 nx = texture2D( uRockDetailN, vWP.zy * sc ).rgb, ny = texture2D( uRockDetailN, vWP.xz * sc ).rgb, nz = texture2D( uRockDetailN, vWP.xy * sc ).rgb;
        float k = ${detail.toFixed(2)} * smoothstep( 42.0, 6.0, length( vViewPosition ) );
        float l = dot( d, vec3( .33 ) ) / .098;
        diffuseColor.rgb *= mix( 1.0, clamp( l, .35, 1.9 ), k * .62 );
        gDetailN = ( vec3( 0.0, nx.y - .5, nx.x - .5 ) * w.x + vec3( ny.x - .5, 0.0, ny.y - .5 ) * w.y + vec3( nz.x - .5, nz.y - .5, 0.0 ) * w.z ) * 2.4 * k;
        diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( .62, .74, .38 ), smoothstep( .5, .95, vWN.y ) * smoothstep( .35, .7, vnoise( vWP.xz * 1.7 ) ) * .55 );
      }` : ''}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness * mix( .35, 1.0, packedN.b );`)
      .replace('#include <normal_fragment_maps>', UNPACK_N + (detail ? 'normal = normalize( normal + mat3( viewMatrix ) * gDetailN );' : ''))
  }
  m.customProgramCacheKey = () => 'scan' + detail + SUN_TAPS.value
  return m
}

// Laub: normalMap.b = Alpha; vFol = (Verschattung, Biegsamkeit, Zufall)
export function foliageMaterial(maps, { trans = 1, wind = 1, fade = false, tint, cutoff = .4, rough = .72 } = {}) {
  const m = new THREE.MeshStandardMaterial({ ...maps, roughness: rough, side: THREE.DoubleSide, normalScale: new THREE.Vector2(.9, -.9), alphaToCoverage: true, transparent: false })
  if (tint) m.color.set(tint)
  m.defines = { ...m.defines, FOLIAGE: 1, FOLIAGE_TRANS: trans.toFixed(3), SUN_TAPS: Math.max(6, SUN_TAPS.value >> 1) }
  m.onBeforeCompile = sh => {
    common(sh)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 aFol; varying vec3 vFol; varying vec3 vWPf; uniform float uTime; uniform vec3 uWind; uniform vec3 uCam; uniform float uFadeFar;`)
      .replace('#include <begin_vertex>', foliageVertex(wind, fade))
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vFol; varying vec3 vWPf; ${NOISE}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      vec4 packedN = texture2D( normalMap, vNormalMapUv );
      { // Alpha-Abdeckung über Mipmaps erhalten, danach für A2C schärfen
        vec2 sz = vec2( textureSize( normalMap, 0 ) ), dx = dFdx( vNormalMapUv * sz ), dy = dFdy( vNormalMapUv * sz );
        float mip = max( 0.0, .5 * log2( max( dot( dx, dx ), dot( dy, dy ) ) ) );
        float al = packedN.b * ( 1.0 + mip * .2 );
        // Karten, die man genau von der Kante sieht, ausblenden
        al *= smoothstep( .03, .17, abs( dot( normalize( cross( dFdx( vWPf ), dFdy( vWPf ) ) ), normalize( cameraPosition - vWPf ) ) ) );
        #ifdef HARD_ALPHA
          if ( al < ${cutoff.toFixed(2)} ) discard; diffuseColor.a = 1.0;
        #else
          diffuseColor.a = clamp( ( al - ${cutoff.toFixed(2)} ) / max( fwidth( al ), .0001 ) + .5, 0.0, 1.0 );
          if ( diffuseColor.a < .05 ) discard;
        #endif
      }
      diffuseColor.rgb *= mix( vec3( .82, .86, .8 ), vec3( 1.18, 1.08, .92 ), vFol.z );`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal *= faceDirection; tbn[2] = normal;')
      .replace('#include <normal_fragment_maps>', UNPACK_N)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vFol.x * vFol.x; reflectedLight.indirectSpecular *= vFol.x * vFol.x * .5;')
  }
  m.customProgramCacheKey = () => ['fol', trans, wind, fade, cutoff, SUN_TAPS.value].join()
  return m
}
const foliageVertex = (wind, fade) => /* glsl */`
  vec3 transformed = vec3( position ); vFol = aFol;
  { mat4 iM = modelMatrix;
    #ifdef USE_INSTANCING
      iM = modelMatrix * instanceMatrix;
    #endif
    vec3 org = iM[3].xyz; vec3 wp = ( iM * vec4( transformed, 1.0 ) ).xyz; vWPf = wp;
    vFol.z = fract( aFol.z + org.x * .37 + org.z * .71 );
    ${fade ? 'float df = distance( org.xz, uCam.xz ); transformed *= smoothstep( uFadeFar, uFadeFar * .72, df + fract( org.x * 7.3 + org.z * 3.1 ) * 5.0 );' : ''}
    float ph = dot( org.xz, vec2( .07, .05 ) );
    float gust = .55 + .45 * sin( uTime * .45 + ph * 2.0 ) * sin( uTime * .23 + ph );
    vec3 sway = uWind * ( sin( uTime * 1.1 + ph * 6.0 + wp.y * .12 ) * .55 + .35 ) * gust * ${wind.toFixed(2)} * aFol.y * .16;
    sway += vec3( sin( uTime * 3.7 + wp.x * 3.1 + wp.y ), sin( uTime * 4.3 + wp.z * 2.7 ) * .6, sin( uTime * 3.1 + wp.z * 3.3 ) ) * .022 * aFol.y * gust * ${wind.toFixed(2)};
    mat3 r3 = mat3( iM ); transformed += ( transpose( r3 ) * sway ) / max( dot( r3[0], r3[0] ), .0001 );
  }`

// Tiefenmaterial für Laubschatten (Alpha liegt im Blaukanal der Normalmap)
export function foliageDepth(normalMap, cutoff = .4) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide })
  m.onBeforeCompile = sh => {
    sh.uniforms.tA = { value: normalMap }
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vA;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvA = uv;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vA; uniform sampler2D tA;')
      .replace('#include <map_fragment>', `if ( texture2D( tA, vA ).b < ${cutoff.toFixed(2)} ) discard;`)
  }
  return m
}

export function terrainMaterial(layers) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 })
  m.defines = { ...m.defines, SUN_TAPS: SUN_TAPS.value }
  m.onBeforeCompile = sh => {
    common(sh)
    layers.forEach((l, i) => { sh.uniforms['tC' + i] = { value: l.map }; sh.uniforms['tN' + i] = { value: l.normalMap } })
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aSplat; varying vec3 vSplat; varying vec3 vWP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = aSplat; vWP = ( modelMatrix * vec4( position, 1.0 ) ).xyz;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vSplat; varying vec3 vWP; ${NOISE}
      uniform sampler2D tC0, tC1, tC2, tN0, tN1, tN2; vec3 gN = vec3( 0.0, 0.0, 1.0 ); float gR = 1.0;
      void lay( sampler2D c, sampler2D n, vec2 uv, out vec4 C, out vec3 N ){ C = vec4( texture2D( c, uv ).rgb, 0.0 ); N = texture2D( n, uv ).rgb; C.a = dot( C.rgb, vec3( .333 ) ); }`)
      .replace('#include <map_fragment>', /* glsl */`{
        vec2 p = vWP.xz; vec4 c0, c0b, c1, c2; vec3 n0, n0b, n1, n2;
        mat2 rot = mat2( .8, -.6, .6, .8 );
        lay( tC0, tN0, p * .42, c0, n0 ); lay( tC0, tN0, rot * p * .27 + .37, c0b, n0b );
        float m = smoothstep( .35, .65, vnoise( p * .35 ) + ( c0b.a - c0.a ) * 2.0 ); c0 = mix( c0, c0b, m ); n0 = mix( n0, n0b, m );
        lay( tC1, tN1, p * .38, c1, n1 ); lay( tC2, tN2, rot * p * .45, c2, n2 );
        // Herbstlaub entsättigen, Moos- und Feuchtflecken einmischen
        c0.rgb = mix( vec3( dot( c0.rgb, vec3( .3, .6, .1 ) ) ), c0.rgb, .62 ) * .8;
        float moss = smoothstep( .48, .78, vnoise( p * .16 + 7.0 ) * .7 + vnoise( p * 1.3 ) * .3 ) * ( 1.0 - vSplat.x );
        c0.rgb = mix( c0.rgb, vec3( dot( c0.rgb, vec3( .333 ) ) ) * vec3( .72, .95, .34 ) * 1.15, moss * .75 );
        c1.rgb *= .72; c2.rgb = mix( vec3( c2.a ), c2.rgb, .55 ) * .62;
        float w1 = clamp( vSplat.x * 1.5 + ( c1.a - c0.a ) * 1.6 - ( 1.0 - vSplat.x ) * .4, 0.0, 1.0 ), w2 = clamp( vSplat.y * 1.6 + ( c2.a - .25 ) * 1.5 - ( 1.0 - vSplat.y ) * .7, 0.0, 1.0 );
        vec3 c = mix( mix( c0.rgb, c1.rgb, w1 ), c2.rgb, w2 ); gN = mix( mix( n0, n1, w1 ), n2, w2 );
        float macro = vnoise( p * .045 ) * .6 + vnoise( p * .21 ) * .4;
        diffuseColor.rgb = c * mix( .62, 1.22, macro );
        float damp = smoothstep( .55, .8, vnoise( p * .09 + 31.0 ) ) * ( 1.0 - w2 );
        diffuseColor.rgb *= 1.0 - damp * .38; gR = mix( .55 + .45 * gN.b, .42, damp * .55 );
      }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gR;')
      .replace('#include <normal_fragment_maps>', /* glsl */`{
        vec3 mn; mn.xy = gN.xy * 2.0 - 1.0; mn.xy *= 1.25; mn.z = sqrt( max( .05, 1.0 - dot( mn.xy, mn.xy ) ) );
        vec3 T = normalize( mat3( viewMatrix ) * vec3( 1, 0, 0 ) ), B = normalize( cross( normal, T ) ); T = cross( B, normal );
        normal = normalize( T * mn.x + B * mn.y + normal * mn.z );
      }`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vSplat.z; reflectedLight.indirectSpecular *= vSplat.z;')
  }
  m.customProgramCacheKey = () => 'terrain' + SUN_TAPS.value
  return m
}
export { NOISE }
