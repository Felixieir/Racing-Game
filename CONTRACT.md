# APEX · Graphics contract v1

- Claude owns only src/graphics/ (including assets). Export the named factory from src/graphics/index.js. Import assets via relative module URLs for GitHub Pages. Use a separate branch from main.
- Codex owns src/main.js (loop, renderer, perspective camera, input, audio), src/game/ (simulation, tracks, catalog, progression), src/ui/ (DOM), src/fallback/ (temporary art), tests/ and project configuration.
- npm ci && npm run dev. ES modules, three **0.180.0** (single supplied instance), Vite, WebGL2. Target Safari including iPad. No Node or external CDN at runtime.

```js
export function createGraphics(THREE, scene) {
  // synchronous. Add your own root group, lights, environment and meshes.
  return {
    update(state, dt) {}, // called before each render, including first frame (dt=0)
    dispose() {} // remove owned objects, release GPU resources and listeners
  }
}
```

Codex creates one scene per session (including menu preview), calls factory once and disposes on replacement. Factory must work with procedural placeholders immediately. Stream optional assets internally with THREE loaders, handle failures, ignore/release late loads after disposal. No render loop, renderer, DOM, controls, gameplay mutations or camera writes in graphics. Codex calls update then renderer.render(scene, camera). Use instancing, merged geometry and modest textures. No required shadow maps. Default sRGB output and NoToneMapping. Until index.js exists Codex uses src/fallback/.

## Read-only frame schema

Plain JS data except camera. All fields below required. Ignore extra fields. Seconds (dt capped at 0.1, 0 when paused), metres, m/s, radians, right-handed Y up. Vectors are {x,y,z}. Vehicle local front −Z, right +X, origin ground centre between axles. Euler YXZ: yaw positive turns left, pitch positive nose up, roll positive raises right. Yaw forward = (−sin(yaw),0,−cos(yaw)). Position already includes jump height. Scale cars around 4.5 × 1.9 × 1.4 m (length × width × height).

```js
state = {
  phase: 'menu', // menu | countdown | racing | paused | results
  time: 0, // simulation seconds
  mode: 'circuit', // circuit | sprint | time | drift | drag | free | elimination | jump
  playerId: 'player',
  camera, // THREE.PerspectiveCamera, already positioned, read only
  weather: { preset: 'sunset', rain: 0, fog: 0.2 }, // sunset | clear | night | rain, intensities 0..1
  track: {
    id: 'coast', closed: true, length: 1200, width: 16, // full drivable width
    points: [{x:0,y:0,z:0,s:0,yaw:0}], // ordered centre samples, s cumulative distance in XZ
    ramps: [{start:100,end:160,height:15}], // s interval, linear rise, abrupt launch edge
    obstacles: [{x:10,y:0,z:0,radius:1}] // solid vertical cylinders, may be empty
  },
  cars: [{
    id:'player', // unique instance id, opponents ai1, ai2, ...
    vehicleId:'apex-01', // stable catalog ids apex-01 through apex-25, support generic fallback
    position:{x:0,y:0,z:0}, yaw:0,pitch:0,roll:0,
    speed:0, // signed longitudinal
    steer:0, // normalised −1 left .. +1 right
    rpm:900, gear:1, brake:0, drift:0, damage:0, nitro:1, // brake/drift/damage/nitro 0..1
    boosting:false, airborne:false,
    color:'#e52535', rims:0, spoiler:0 // variants 0,1,2
  }],
  collisions: [{id:'player', other:'ai1', position:{x:0,y:0,z:0}, intensity:0.6}]
}
```

Collision list is transient per frame, other is a car id, 'wall', 'ground' or 'obstacle'. Gameplay owns all collision queries. Road edges = centre ± width/2 × (cos yaw,0,−sin yaw). Closed loops connect last to first without repeating first. Open tracks end at last point. Start/finish line at s=0 for circuits. Ramp height adds to road Y only within its interval. Track immutable within a scene. Weather fixed per event. Cars may leave the array on elimination. Menu uses the same car and track representation, allow live paint/model changes. No hardcoded track or camera assumptions.
