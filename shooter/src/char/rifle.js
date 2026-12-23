import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { NOISE, SUN_TAPS } from '../gfx/materials.js'

// Sturmgewehr, komplett aus Geometrie gebaut. Lauf zeigt nach -Z, Ursprung am Abzug, Einheiten in Metern.
const BORE = .034, RAIL = .066
const buckets = () => ({ metal: [], poly: [], steel: [], brass: [] })
const prep = (g, wear) => { g = g.index ? g.toNonIndexed() : g; for (const k in g.attributes) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); const a = new Float32Array(g.attributes.position.count).fill(wear); g.setAttribute('aWear', new THREE.BufferAttribute(a, 1)); return g }
// Seitenprofil [z,y][] mit Dicke w und gefasten Kanten
function plate(list, pts, w, x = 0, bevel = .0018, holes = [], seg = 1) {
  const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))); for (const h of holes) s.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p[0], p[1]))))
  const g = new THREE.ExtrudeGeometry(s, { depth: w - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: seg, curveSegments: 8 }); g.translate(0, 0, -(w / 2 - bevel)); g.rotateY(-Math.PI / 2); g.translate(x, 0, 0); list.push(prep(g, 1)); return g
}
// rotateY(-90°): Shape-x -> Welt-z, Shape-z -> Welt -x
const box = (l, w, h, d, x, y, z, b = .0012) => plate(l, [[z - d / 2, y - h / 2], [z + d / 2, y - h / 2], [z + d / 2, y + h / 2], [z - d / 2, y + h / 2]], w, x, Math.min(b, w * .4, h * .4, d * .4))
const cyl = (l, r0, r1, z0, z1, y = BORE, x = 0, n = 20, wear = 0) => { const g = new THREE.CylinderGeometry(r0, r1, Math.abs(z1 - z0), n, 1); g.rotateX(-Math.PI / 2); g.translate(x, y, (z0 + z1) / 2); l.push(prep(g, wear)) } // r0 = Radius bei kleinerem z
const pin = (l, r, w, y, z) => { const g = new THREE.CylinderGeometry(r, r, w, 14); g.rotateZ(Math.PI / 2); g.translate(0, y, z); l.push(prep(g, 0)) }
const rnd = (cx, cy, w, h, r) => { const o = []; for (const [x, y, a] of [[cx + w / 2 - r, cy + h / 2 - r, 0], [cx - w / 2 + r, cy + h / 2 - r, 1], [cx - w / 2 + r, cy - h / 2 + r, 2], [cx + w / 2 - r, cy - h / 2 + r, 3]]) for (let i = 0; i <= 3; i++) { const t = (a + i / 3) * Math.PI / 2; o.push([x + Math.cos(t) * r, y + Math.sin(t) * r]) } return o }

function magazine(B) {
  const f = t => [-.104 - t * t * .026, -.052 - t * .158], L = [], R = [], N = 10
  for (let i = 0; i <= N; i++) { const t = i / N, [z, y] = f(t); L.push([z - .0315, y]); R.unshift([z + .0315, y]) }
  plate(B.poly, [...L, ...R], .023, 0, .003, [], 2)
  for (let i = 2; i < 10; i++) { const [z, y] = f(i / N); for (const s of [-1, 1]) box(B.poly, .0016, .0035, .046, s * .0117, y, z, .0006) }
  const [z, y] = f(1); box(B.poly, .029, .013, .076, 0, y - .004, z - .002, .003)
  box(B.brass, .012, .008, .046, 0, -.047, -.104); 
}
function receiver(B, hi) {
  const M = B.metal
  // Unteres Gehäuse mit Magazinschacht
  plate(M, [[.062, .012], [.066, .002], [.058, -.014], [.02, -.024], [-.006, -.026], [-.064, -.026], [-.068, -.062], [-.142, -.066], [-.146, -.02], [-.156, .004], [-.156, .012]], .027, 0, .003)
  plate(M, [[-.07, -.03], [-.07, -.06], [-.14, -.064], [-.143, -.02], [-.075, -.02]], .031, 0, .003)
  // Oberes Gehäuse
  plate(M, [[.062, .012], [.066, .03], [.058, .052], [-.156, .052], [-.16, .03], [-.156, .012]], .029, 0, .005, [], 2)
  cyl(M, .0155, .0155, -.158, .058, BORE, 0, 24)
  // Picatinny-Schiene
  box(M, .016, .008, .214, 0, .056, -.049, .001); if (hi) for (let z = .05; z > -.15; z -= .01) box(M, .0212, .0052, .0052, 0, .0633, z, .0011); else box(M, .021, .005, .21, 0, .063, -.049)
  // Abzugsbügel, Abzug, Griffschraube
  plate(B.steel, [[.002, -.026], [.002, -.031], [-.006, -.0475], [-.05, -.05], [-.066, -.05], [-.066, -.045], [-.049, -.0452], [-.009, -.0435], [-.003, -.0305], [-.003, -.026]], .009, 0, .001)
  plate(B.steel, [[-.022, -.024], [-.028, -.034], [-.029, -.041], [-.0255, -.0415], [-.023, -.035], [-.016, -.024]], .006, 0, .001)
  // Bedienelemente
  for (const [y, z] of [[-.002, .046], [-.004, -.145]]) pin(B.steel, .0042, .0305, y, z); for (const z of [.004, -.028]) pin(B.steel, .0026, .0285, -.012, z)
  const sel = new THREE.CylinderGeometry(.0065, .0065, .032, 16); sel.rotateZ(Math.PI / 2); sel.translate(0, -.007, .018); B.steel.push(prep(sel, 0)); box(B.steel, .004, .0052, .022, -.0165, -.007, .011); box(B.steel, .004, .0052, .016, .0165, -.007, .014)
  box(B.steel, .006, .02, .008, -.0165, -.004, -.0575); box(B.steel, .005, .009, .017, -.0175, .004, -.0575) // Verschlussfanghebel
  cyl(B.steel, .0058, .0058, -.0605, -.049, -.024, .0155, 14); box(M, .005, .017, .02, .0145, -.019, -.062)
  // Auswurffenster, Deckel, Forward Assist
  box(B.steel, .0016, .0165, .052, .0149, .033, -.083, .0005); plate(M, [[-.114, .021], [-.052, .021], [-.052, .0245], [-.114, .0245]], .004, .0155, .001)
  { const t = []; const g = new THREE.CapsuleGeometry(.0044, .046, 4, 12); g.rotateX(Math.PI / 2); g.rotateX(.05); g.translate(.0165, .0135, -.083); t.push(prep(g, 0)); M.push(...t) } // heruntergeklappter Deckel
  { const g = new THREE.CylinderGeometry(.0062, .0075, .022, 14); g.rotateZ(-1.25); g.rotateY(.9); g.translate(.019, .032, -.033); B.steel.push(prep(g, 0)) }
  box(M, .006, .016, .016, .0148, .036, -.043, .003)
  // Ladehebel
  box(B.steel, .011, .007, .05, 0, .053, .062); plate(B.steel, [[.066, .0495], [.078, .0495], [.078, .0565], [.066, .0565]], .037, 0, .0015)
  // Handschutz: achteckig mit M-LOK-Schlitzen
  const H0 = -.158, H1 = -.452, R = .0262
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, w = 2 * R * Math.tan(Math.PI / 8) + .0006, holes = []; if (hi && i % 2 === 0 && i !== 2) for (let k = 0; k < 6; k++) holes.push(rnd(-.193 - k * .046, 0, .032, .0072, .0035))
    else if (hi && i % 2) for (let k = 0; k < 6; k++) holes.push(rnd(-.216 - k * .046, 0, .03, .006, .0029))
    const s = [[H0, -w / 2], [H0, w / 2], [H1, w / 2], [H1, -w / 2]].reverse(), t = []; plate(t, s, .0032, 0, .0007, holes); const g = t[0]; g.rotateZ(0); g.translate(R - .0016, 0, 0); g.rotateZ(a); g.translate(0, BORE, 0); if (i % 2) g.attributes.aWear.array.fill(0); M.push(g)
  }
  cyl(M, .0215, .0215, -.183, -.158, BORE, 0, 24); 
  box(M, .016, .007, .294, 0, .0605, -.305, .001); if (hi) for (let z = -.165; z > -.448; z -= .01) box(M, .0212, .0052, .0052, 0, .0656, z, .0011); else box(M, .021, .005, .29, 0, .0655, -.305)
  // Lauf, Gasblock, Mündungsfeuerdämpfer
  cyl(B.steel, .0092, .0098, -.572, -.15); cyl(B.steel, .0062, .0062, -.36, -.15, BORE + .0165, 0, 10); box(B.steel, .019, .03, .026, 0, BORE + .008, -.366, .003)
  cyl(B.steel, .0112, .0112, -.586, -.572); cyl(B.steel, .0108, .0108, -.6, -.586)
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + .2, t = []; box(t, .0062, .0042, .042, 0, .0092, -.6205, .001); t[0].rotateZ(a); t[0].translate(0, BORE, 0); B.steel.push(t[0]) }
  { const g = new THREE.TorusGeometry(.0095, .0021, 8, 20); g.translate(0, BORE, -.642); B.steel.push(prep(g, 0)) }
  // Pistolengriff
  plate(B.poly, [[.004, -.022], [.03, -.021], [.046, -.018], [.053, -.03], [.0505, -.05], [.063, -.09], [.075, -.12], [.072, -.126], [.034, -.128], [.03, -.122], [.0245, -.1], [.019, -.088], [.0195, -.08], [.0145, -.066], [.012, -.05], [.0065, -.036]], .0265, 0, .0068, [], 3)
  if (hi) for (let i = 0; i < 9; i++) for (const s of [-1, 1]) box(B.poly, .0014, .0022, .026, s * .0134, -.052 - i * .0068, .034 + i * .0021, .0005)
  // Pufferrohr und Schaft
  cyl(B.steel, .0145, .0145, .06, .235, BORE - .003, 0, 22); cyl(B.steel, .0185, .0185, .064, .071, BORE - .003, 0, 12)
  plate(B.poly, [[.135, .05], [.31, .052], [.319, .046], [.321, -.074], [.314, -.08], [.3, -.076], [.27, -.03], [.2, -.004], [.138, .004], [.13, .014], [.13, .044]], .031, 0, .006, [rnd(.279, .0, .02, .032, .006)], 2)
  plate(B.poly, [[.19, .045], [.302, .045], [.302, .015], [.19, .02]], .043, 0, .007, [], 2); plate(B.poly, [[.317, .052], [.329, .05], [.333, .0], [.331, -.078], [.316, -.08]], .034, 0, .004, [], 2)
  if (hi) for (let i = 0; i < 14; i++) box(B.poly, .03, .0024, .003, 0, .04 - i * .0085, .3325, .0008)
  // Vertikalgriff
  plate(B.poly, [[-.312, .006], [-.352, .006], [-.35, -.012], [-.3475, -.02], [-.346, -.078], [-.342, -.084], [-.322, -.084], [-.318, -.078], [-.3165, -.02], [-.314, -.012]], .027, 0, .0068, [], 3)
  if (hi) for (let i = 0; i < 7; i++) box(B.poly, .0276, .0022, .024, 0, -.026 - i * .0074, -.332, .0006)
  // Riemenbügel und Lichtmodul
  if (hi) { cyl(M, .0125, .0105, -.432, -.36, BORE + .004, -.0405, 18); cyl(B.steel, .0138, .0138, -.446, -.43, BORE + .004, -.0405, 18); box(M, .012, .014, .03, -.031, BORE + .003, -.39) }
  // Klappkorn und -kimme (umgelegt)
  box(M, .02, .012, .034, 0, .0722, -.432, .002);
}
function sight(B) { // Offenes Leuchtpunktvisier; Fenster bei z=-.06
  const y = RAIL + .004, c = SIGHT.y
  box(B.metal, .024, .014, .066, 0, y + .004, -.052, .002); box(B.steel, .033, .007, .02, .002, y - .001, -.05, .0015)
  const o = rnd(0, 0, .044, .041, .009), i = rnd(0, 0, .036, .033, .0065), s = new THREE.Shape(o.map(p => new THREE.Vector2(...p))); s.holes.push(new THREE.Path(i.map(p => new THREE.Vector2(...p))))
  const g = new THREE.ExtrudeGeometry(s, { depth: .034, bevelEnabled: true, bevelThickness: .0012, bevelSize: .0012, bevelOffset: -.0012, bevelSegments: 2 }); g.translate(0, c, -.078); B.metal.push(prep(g, 1))
  box(B.metal, .024, .024, .034, 0, c - .0275, -.056, .003); { const g = new THREE.CylinderGeometry(.0055, .0055, .006, 14); g.rotateZ(Math.PI / 2); g.translate(-.024, c - .012, -.06); B.steel.push(prep(g, 0)) } box(B.metal, .009, .011, .02, .0245, c - .012, -.055, .002)
}
export const SIGHT = new THREE.Vector3(0, .116, -.06), MUZZLE = new THREE.Vector3(0, BORE, -.65), EJECT = new THREE.Vector3(.02, .034, -.08)

export function gunMaterial(kind) {
  const P = { metal: [0x212325, .5, .72], poly: [0x1c1d1b, .74, 0], steel: [0x2a2b2d, .34, .95], brass: [0xb08a45, .3, 1] }[kind]
  const m = new THREE.MeshStandardMaterial({ color: P[0], roughness: P[1], metalness: P[2] }); m.defines = { ...m.defines, SUN_TAPS: SUN_TAPS.value }
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aWear; varying float vWear; varying vec3 vOP, vON;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position; vON = normal; vWear = aWear;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vWear; varying vec3 vOP, vON; ${NOISE}
      float tn(vec3 p, vec3 w){ return vnoise(p.zy)*w.x+vnoise(p.xz)*w.y+vnoise(p.xy)*w.z; }
      float gGrain, gScr, gEdge;`)
      .replace('#include <map_fragment>', `{ vec3 n = normalize( vON ), w = abs( n ); float mx = max( w.x, max( w.y, w.z ) ); w /= w.x + w.y + w.z;
        gGrain = tn( vOP * 1900.0, w ); float big = tn( vOP * 46.0, w ), mid = tn( vOP * 210.0, w );
        gEdge = vWear * smoothstep( .06, .24, 1.0 - mx ) * smoothstep( .36, .72, big * .65 + mid * .42 );
        gScr = smoothstep( .8, .93, vnoise( vec2( ( vOP.z + vOP.y * .6 ) * 34.0, ( vOP.y - vOP.z * .7 + vOP.x ) * 1300.0 ) ) ) * smoothstep( .5, .8, big );
        diffuseColor.rgb *= .8 + gGrain * .28 + ( big - .5 ) * .22;
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( ${kind === 'poly' ? '.055,.055,.05' : '.34,.335,.32'} ), gEdge * .62 + gScr * .16 );
        float dust = smoothstep( .2, .9, n.y ) * smoothstep( .45, .8, tn( vOP * 28.0, w ) ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .13, .108, .08 ), dust * .16 ); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( roughness + ( gGrain - .5 ) * .16 - gEdge * .16 + gScr * .08, .12, 1.0 );')
      .replace('#include <normal_fragment_maps>', `{ vec3 dp = dFdx( vOP ), dq = dFdy( vOP ); float px = max( length( dp ), length( dq ) ); float k = smoothstep( .0011, .0002, px ) * ${kind === 'poly' ? '.34' : '.13'}; normal = normalize( normal + ( vec3( vnoise( vOP.zy * 1500.0 + vOP.x * 900.0 ), vnoise( vOP.xz * 1500.0 + 9.0 ), vnoise( vOP.xy * 1500.0 + 4.0 ) ) - .5 ) * k ); }`)
  }
  m.customProgramCacheKey = () => 'gun' + kind + SUN_TAPS.value
  return m
}
let shared
const mats = () => shared ||= Object.fromEntries(['metal', 'poly', 'steel', 'brass'].map(k => [k, gunMaterial(k)]))
const assemble = (B, g = new THREE.Group()) => { for (const k in B) if (B[k].length) { const m = new THREE.Mesh(mergeGeometries(B[k]), mats()[k]); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m) } return g }

export function buildRifle() { // Detailmodell für die Ich-Ansicht
  const B = buckets(); receiver(B, true); sight(B)
  const g = assemble(B), mb = buckets(); magazine(mb); g.mag = assemble(mb); g.add(g.mag)
  const bb = buckets(); box(bb.steel, .0022, .0125, .048, .0153, .034, -.083, .0005); g.bolt = assemble(bb); g.add(g.bolt)
  // Beschriftung
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d'); x.fillStyle = 'rgba(205,205,195,.62)'; x.font = '600 38px "Arial Narrow",Arial'; x.fillText('NW-15  KAL. 5,56 mm', 10, 44); x.font = '28px "Arial Narrow",Arial'; x.fillText('SER. 0047216', 10, 88)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  const d = new THREE.Mesh(new THREE.PlaneGeometry(.058, .0145), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .6, metalness: .4, depthWrite: false })); d.rotation.y = -Math.PI / 2; d.position.set(-.01592, -.041, -.106); g.add(d)
  // Visierglas: Leuchtpunkt parallaxefrei auf unendlich
  const lens = g.lens = new THREE.Mesh(new THREE.PlaneGeometry(.036, .033), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uOn: { value: 1 }, uSky: { value: new THREE.Color(.5, .6, .75) } },
    vertexShader: 'varying vec2 vP; varying vec3 vD; void main(){ vP = position.xy; vec4 v = modelViewMatrix * vec4( position, 1.0 ); vD = transpose( mat3( modelViewMatrix ) ) * v.xyz; gl_Position = projectionMatrix * v; }',
    fragmentShader: `varying vec2 vP; varying vec3 vD; uniform float uOn; uniform vec3 uSky; void main(){ vec2 a = vD.xy / max( 1e-4, -vD.z ); float r = length( a ), px = fwidth( r );
      float dot_ = 1.0 - smoothstep( .0015 - px * .5, .0015 + px, r ), ring = 1.0 - smoothstep( .0008, .0008 + px * 1.4, abs( r - .0185 ) ); float gap = step( .32, abs( fract( atan( a.y, a.x ) * .6366198 ) - .5 ) * 2. );
      float halo = exp( -r * r * 60000. ) * .25; float I = uOn * ( dot_ * 14. + ring * ( 1.0 - gap ) * 7. + halo );
      vec2 e = abs( vP ) / vec2( .018, .0165 ); float edge = smoothstep( .72, 1., max( e.x, e.y ) ); vec3 base = mix( vec3( .02, .05, .07 ), vec3( .10, .05, .12 ), e.y ) * .5 + uSky * edge * .12;
      float al = .07 + edge * .3; gl_FragColor = vec4( base * al + vec3( 1., .07, .03 ) * I, 1. ); gl_FragColor.a = clamp( al + I, 0., 1. ); }`
  })); lens.material.blending = THREE.CustomBlending; lens.material.blendSrc = THREE.OneFactor; lens.material.blendDst = THREE.OneMinusSrcAlphaFactor; lens.position.copy(SIGHT); lens.renderOrder = 20; g.add(lens)
  g.traverse(o => { if (o.isMesh) o.castShadow = false }); return g
}
let low
export function buildRifleLow() { // Leichtes Modell für Gegner
  if (!low) { const B = buckets(); receiver(B, false); sight(B); magazine(B); low = Object.entries(B).filter(e => e[1].length && e[0] !== 'brass').map(([k, v]) => [mergeGeometries(v), mats()[k]]) }
  const g = new THREE.Group(); for (const [geo, m] of low) { const o = new THREE.Mesh(geo, m); o.castShadow = true; o.receiveShadow = true; g.add(o) } return g
}
