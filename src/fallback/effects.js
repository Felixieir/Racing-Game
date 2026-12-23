import { texture } from './batch.js'

// Wrap the drops in world space around the moving camera. One draw call
// irrespective of the number of cars and no per-frame CPU particle updates.
function showers(T, root) {
  const pos = []
  for (let i = 0; i < 1080; i++) {
    const x = Math.random() * 32,
      z = Math.random() * 32,
      y = Math.random() * 14
    pos.push(x, y, z, x, y, z)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { time: { value: 0 } },
    vertexShader: `
      uniform float time;
      varying float strength;
      void main(){
        vec3 span=vec3(32.,14.,32.);
        vec3 speed=vec3(2.,-19.,0.);
        vec3 d=mod(position+speed*time-cameraPosition,span)-span*.5;
        strength=.39*smoothstep(1.,4.,length(d));
        vec3 p=cameraPosition+d+float(gl_VertexID%2)*speed*.027;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader: `
      varying float strength;
      void main(){gl_FragColor=vec4(.8,.87,1.,strength);}
    `,
  })
  const mesh = new T.LineSegments(geo, material)
  mesh.frustumCulled = false
  root.add(mesh)
  return (time) => {
    material.uniforms.time.value = time
  }
}

function particles(T, root, tint, size, additive = false) {
  const count = 72
  const geo = new T.BufferGeometry()
  const pos = new T.BufferAttribute(new Float32Array(count * 3), 3)
  pos.setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position', pos)
  geo.setDrawRange(0, 0)
  const map = texture(T, 32, 32, (ctx) => {
    const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 16)
    g.addColorStop(0, '#ffff')
    g.addColorStop(1, '#fff0')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 32, 32)
  })
  const material = new T.PointsMaterial({
    color: tint,
    size,
    map,
    transparent: true,
    opacity: additive ? 1 : 0.34,
    depthWrite: false,
    blending: additive ? T.AdditiveBlending : T.NormalBlending,
  })
  const mesh = new T.Points(geo, material)
  mesh.frustumCulled = false
  root.add(mesh)
  const list = []
  return {
    add(x, y, z, dx, dy, dz, life) {
      if (list.length < count) list.push({ x, y, z, dx, dy, dz, life })
    },
    update(dt) {
      mesh.visible = list.length > 0
      if (!mesh.visible) return
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i]
        p.life -= dt
        if (p.life <= 0) {
          list.splice(i, 1)
          continue
        }
        p.x += dt * p.dx
        p.y += dt * p.dy
        p.z += dt * p.dz
        if (additive) p.dy -= 9.81 * dt
      }
      for (let i = 0; i < list.length; i++) {
        const { x, y, z } = list[i]
        pos.setXYZ(i, x, y, z)
      }
      geo.setDrawRange(0, list.length)
      pos.needsUpdate = true
    },
  }
}

export function effects(T, root, weather) {
  const rain = weather.rain ? showers(T, root) : null
  const smoke = particles(T, root, 0xd7d5da, 1.34)
  const sparks = particles(T, root, 0xffac37, 0.24, true)
  let timer = 0
  return (state, dt) => {
    rain?.(state.time)
    timer += dt
    if (timer >= 1 / 32) {
      timer %= 1 / 32
      for (const car of state.cars) {
        if (car.airborne || car.drift < 0.15 || Math.abs(car.speed) < 4) continue
        const { x, y, z } = car.position
        const s = Math.sin(car.yaw),
          c = Math.cos(car.yaw)
        for (const side of [-0.88, 0.88]) {
          smoke.add(
            x + side * c + 1.4 * s,
            y + 0.18,
            z - side * s + 1.4 * c,
            side + Math.random(),
            0.78 + Math.random(),
            Math.random(),
            0.42,
          )
        }
      }
    }
    if (dt)
      for (const hit of state.collisions) {
        const { x, y, z } = hit.position
        for (let i = 0; i < 12 + hit.intensity * 22; i++) {
          sparks.add(
            x,
            y + 0.28,
            z,
            17 * (Math.random() - 0.5),
            2 + Math.random() * 5,
            17 * (Math.random() - 0.5),
            0.24 + 0.32 * Math.random(),
          )
        }
      }
    sparks.update(dt)
    smoke.update(dt)
  }
}
