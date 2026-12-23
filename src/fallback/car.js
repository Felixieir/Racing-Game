import { Batch, texture } from './batch.js'

const carbon = 0x171820,
  glass = 0x181e2a,
  rubber = 0x0d0e12,
  chrome = 0xdae4ed
const ring = (x, y, z, rx, ry, angle) => [x + rx * Math.cos(angle), y + ry * Math.sin(angle), z]

// Shared environment for the clear coat. Two white softboxes and a warm
// horizon keep the silhouette readable at night and in the garage.
export function lightbox(T, studio) {
  const faces = []
  for (let i = 0; i < 6; i++) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 64
    const c = canvas.getContext('2d')
    const gradient = c.createLinearGradient(0, 0, 0, 64)
    gradient.addColorStop(0, studio ? '#262841' : '#495e96')
    gradient.addColorStop(0.28, studio ? '#3e4660' : '#b2c3dd')
    gradient.addColorStop(0.45, studio ? '#5e6572' : '#ebc6b3')
    gradient.addColorStop(0.49, '#15141c')
    gradient.addColorStop(1, '#060608')
    c.fillStyle = i === 2 ? '#22253b' : i === 3 ? '#060608' : gradient
    c.fillRect(0, 0, 64, 64)
    if (i === 2) {
      c.fillStyle = 'white'
      c.fillRect(6, 5, 9, 54)
      c.fillRect(49, 5, 9, 54)
    } else if (i !== 3) {
      c.fillStyle = '#ffefee'
      c.fillRect(5, 14, 54, 4)
      c.fillRect(5, 23, 54, 1)
    }
    faces.push(canvas)
  }
  const map = new T.CubeTexture(faces)
  map.colorSpace = T.SRGBColorSpace
  map.needsUpdate = true
  return map
}

function wheel(b, x, z, side, rim) {
  const face = x + side * 0.16,
    y = 0.344
  const p = (a, r, depth = 0) => [face + side * depth, y + Math.sin(a) * r, z + Math.cos(a) * r]
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12,
      n = a + Math.PI / 12
    b.quad(p(a, 0.34), p(n, 0.34), p(n, 0.34, -0.32), p(a, 0.34, -0.32), rubber)
    b.quad(p(a, 0.34), p(n, 0.34), p(n, 0.266), p(a, 0.266), 0x1d1d23)
    b.quad(p(a, 0.266), p(n, 0.266), p(n, 0.253), p(a, 0.253), rim === 2 ? chrome : 0x727379)
    b.tri(p(a, 0.253), p(n, 0.253), p(0, 0), carbon)
  }
  const count = [5, 8, 7][rim] || 5
  for (let i = 0; i < count; i++) {
    const a = (i * 2 * Math.PI) / count
    b.quad(
      p(a, 0.253, 0.005),
      p(a + 0.2, 0.253, 0.005),
      p(a + 0.9, 0.058, 0.014),
      p(a - 0.12, 0.058, 0.014),
      [0x9297a1, 0xc89055, chrome][rim],
    )
    b.tri(p(a, 0.061, 0.015), p(a + (2 * Math.PI) / count, 0.061, 0.015), p(0, 0, 0.017), chrome)
  }
}

function fender(b, s, z, paint) {
  const p = (a, r, x) => [s * x, 0.344 + Math.sin(a) * r, z + Math.cos(a) * r]
  for (let i = -1; i < 13; i++) {
    const a = (i * Math.PI) / 12,
      n = a + Math.PI / 12
    b.quad(p(a, 0.356, 1), p(n, 0.356, 1), p(n, 0.396, 1), p(a, 0.396, 1), carbon)
    b.quad(p(a, 0.396, 1), p(n, 0.396, 1), p(n, 0.426, 0.924), p(a, 0.426, 0.924), paint)
    b.quad(p(a, 0.356, 1), p(n, 0.356, 1), p(n, 0.356, 0.82), p(a, 0.356, 0.82), rubber)
  }
}

function shell(b, paint, model) {
  const hatch = [2, 4, 6, 8, 10].includes(model)
  const muscle = [5, 9, 15, 18].includes(model)
  const hyper = model >= 19 || model === 14
  const roof = (hatch ? 1.43 : hyper ? 1.15 : 1.28) + (model % 3) * 0.035
  const upper = muscle ? 0.875 : 0.812
  const hood = muscle ? 0.703 : 0.569
  const aft = hatch ? 1.92 : hyper ? 1.74 : 1.62
  const rear = hatch ? 1.47 : hyper ? 0.515 : 0.663 + (model % 3) * 0.052
  const nose = hatch ? -0.525 : hyper ? -0.405 : -0.21
  const shield = hyper ? -1.31 : -1.008
  const sections = [
    [-2.26, 0.84, hood],
    [-2.08, 0.94, hood + 0.063],
    [-1.42, 0.97, upper - 0.06],
    [-0.92, 0.93, upper - 0.02],
    [0.7, 0.935, 0.84],
    [1.41, 0.99, 0.9],
    [1.99, 0.968, 0.86],
    [2.21, 0.915, 0.82],
  ]
  const hull = sections.map(([z, w, y]) => [
    [-w * 0.9, 0.18, z],
    [-w, 0.58, z],
    [-w * 0.94, y - 0.055, z],
    [-w * 0.71, y, z],
    [0, y + 0.024, z],
    [w * 0.71, y, z],
    [w * 0.94, y - 0.055, z],
    [w, 0.58, z],
    [w * 0.9, 0.18, z],
  ])
  for (let i = 1; i < hull.length; i++) {
    const a = hull[i - 1],
      c = hull[i]
    b.quad(a[0], a[8], c[8], c[0], carbon)
    for (let n = 0; n < 8; n++)
      b.quad(a[n], a[n + 1], c[n + 1], c[n], paint, [0.68, 0.92, 1, 1, 1, 1, 0.92, 0.68][n])
  }
  for (const a of [hull[0], hull.at(-1)]) {
    for (let i = 1; i < 8; i++) b.tri(a[0], a[i], a[i + 1], paint)
  }
  // Narrow frames parallel to the glass avoid overlapping coplanar faces.
  const canopy = [
    [shield, upper - 0.035, 0.79],
    [nose, roof - 0.045, 0.61],
    [0.22, roof, 0.624],
    [rear, roof - 0.048, 0.61],
    [aft, 0.88, 0.79],
  ]
  for (let i = 1; i < canopy.length; i++) {
    const [z, y, w] = canopy[i - 1],
      [nz, ny, nw] = canopy[i]
    const frame = i === 4 ? 0.143 : i === 1 ? 0.051 : 0
    const material = frame ? glass : paint
    b.quad([-w + frame, y, z], [w - frame, y, z], [nw - frame, ny, nz], [-nw + frame, ny, nz], material)
    for (const s of [-1, 1]) {
      const a = [s * w, y, z],
        c = [s * nw, ny, nz],
        d = [s * 0.858, 0.755, nz],
        e = [s * 0.858, 0.755, z]
      const f = [s * (w - frame), y, z],
        g = [s * (nw - frame), ny, nz]
      if (frame) b.quad(a, c, g, f, paint)
      b.quad(a, c, d, e, i === 4 ? paint : glass)
      if (i === 2)
        b.quad(
          [a[0] + s * 0.005, a[1], z],
          [a[0] + s * 0.005, a[1], z + 0.04],
          [e[0] + s * 0.005, e[1], z + 0.04],
          [e[0] + s * 0.005, e[1], z],
          paint,
        )
    }
  }
  for (const s of [-1, 1]) {
    for (const z of [-1.4, 1.4]) fender(b, s, z, paint)
    b.box(s * 0.926, 0.18, 0, 0.12, 0.11, 2.08, carbon)
    b.box(s * 0.937, 0.656, 0.366, 0.022, 0.035, 0.205, carbon)
    b.box(s * 0.902, 0.838, -0.67, 0.212, 0.04, 0.05, carbon)
    b.box(s * 0.989, 0.875, -0.67, 0.221, 0.088, 0.145, paint)
    b.box(s * 1.004, 0.874, -0.586, 0.174, 0.064, 0.015, glass)
    const p = (x, y, z = -2.275) => [x * s, y, z]
    b.quad(p(0.33, hood - 0.03), p(0.829, hood - 0.03), p(0.8, hood - 0.148), p(0.418, hood - 0.148), carbon)
    b.quad(
      p(0.395, hood - 0.052, -2.28),
      p(0.803, hood - 0.052, -2.28),
      p(0.781, hood - 0.105, -2.28),
      p(0.438, hood - 0.105, -2.28),
      0xf3ffff,
    )
    b.box(s * 0.611, 0.276, -2.279, 0.316, 0.145, 0.045, rubber)
    for (let i = 0; i < 3; i++) b.box(s * 0.611, 0.239 + i * 0.045, -2.303, 0.276, 0.014, 0.017, 0x353942)
    b.quad(p(0.22, 0.205), p(0.326, 0.205), p(0.4, 0.396), p(0.327, 0.396), paint)
    if (muscle || hyper) {
      // Follow the slope of the hood instead of placing boxes in the glass.
      const vent = (x, t) => [s * x, hood + 0.087 + t * (upper - 0.06 - hood - 0.063), -2.08 + 0.66 * t]
      for (let i = 0; i < 3; i++) {
        const t = 0.28 + i * 0.19
        b.quad(vent(0.229, t), vent(0.49, t), vent(0.49, t + 0.082), vent(0.229, t + 0.082), carbon)
      }
    }
    if (hyper) {
      b.quad(
        [s * 0.964, 0.613, 0.062],
        [s * 0.981, 0.626, 0.915],
        [s * 0.989, 0.235, 0.855],
        [s * 0.952, 0.344, 0.593],
        carbon,
      )
    }
  }
  b.box(0, 0.302, -2.263, 0.746, 0.224, 0.022, rubber)
  b.box(0, 0.158, -2.2, 1.91, 0.068, 0.23, carbon)
  b.box(0, hood - 0.062, -2.28, 0.098, 0.043, 0.01, chrome)
  b.box(0, 0.268, 2.18, 1.67, 0.23, 0.17, carbon)
  b.box(0, 0.642, 2.21, 1.74, 0.19, 0.04, rubber)
  b.box(0, 0.453, 2.237, 0.438, 0.137, 0.025, carbon)
  b.box(0, 0.871, 2.135, 1.82, 0.047, 0.16, paint)
}

function rear(b, lights, car, model) {
  for (const side of [-1, 1]) {
    b.box(side * 0.606, 0.252, 2.27, 0.28, 0.134, 0.04, chrome)
    b.box(side * 0.606, 0.252, 2.291, 0.244, 0.092, 0.03, rubber)
    for (const x of [0.1, 0.24, 0.35, 0.81]) b.box(side * x, 0.203, 2.21, 0.027, 0.175, 0.246, carbon)
    if (model % 3 === 0) {
      for (const x of [0.378, 0.549, 0.72]) lights.box(side * x, 0.639, 2.239, 0.091, 0.143, 0.026, 0xff293a)
    } else if (model % 3 === 2) {
      lights.box(side * 0.392, 0.646, 2.239, 0.78, 0.044, 0.026, 0xff263a)
      lights.box(side * 0.787, 0.63, 2.24, 0.052, 0.129, 0.026, 0xff313c)
    } else {
      lights.box(side * 0.576, 0.68, 2.239, 0.55, 0.046, 0.026, 0xff293a)
      lights.box(side * 0.696, 0.607, 2.24, 0.31, 0.035, 0.022, 0xff2430)
      lights.box(side * 0.84, 0.642, 2.24, 0.029, 0.092, 0.022, 0xff182b)
    }
    if (car.spoiler) {
      const h = car.spoiler === 1 ? 0.147 : 0.3
      b.box(side * 0.56, 0.86 + h * 0.5, 2, 0.044, h, 0.15, carbon)
      b.box(side * 0.96, 0.86 + h, 2, 0.035, 0.147, 0.396, carbon)
    }
  }
  if (car.spoiler) b.box(0, car.spoiler === 1 ? 1.007 : 1.16, 2, 1.94, 0.054, 0.306, carbon)
}

function shadowPlane(T) {
  const map = texture(T, 64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 8, 32, 32, 32)
    g.addColorStop(0, '#000f')
    g.addColorStop(0.59, '#000d')
    g.addColorStop(1, '#0000')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 64, 64)
  })
  const shadow = new T.Mesh(
    new T.PlaneGeometry(3.55, 7.56),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.045
  return shadow
}

export function vehicle(T, parent, car, envMap) {
  const body = new T.Group()
  parent.add(body)
  const b = new Batch(T),
    lights = new Batch(T)
  const model = Number(car.vehicleId.slice(-2)) || 1
  const wheels = []
  shell(b, car.color, model)
  rear(b, lights, car, model)
  for (const side of [-1, 1])
    for (const z of [-1.4, 1.4]) {
      const x = side * 0.848
      if (car.id !== 'player') wheel(b, x, z, side, car.rims)
      else {
        const rim = new Batch(T)
        wheel(rim, 0, 0, side, car.rims)
        const obj = rim.draw(body, { shininess: 30, specular: 0x262938 }, T.MeshPhongMaterial)
        obj.geometry.translate(0, -0.344, 0)
        obj.position.set(x, 0.344, z)
        obj.rotation.order = 'YXZ'
        wheels.push(obj)
      }
    }
  const hull = b.draw(
    body,
    { shininess: 72, specular: 0x464650, envMap, combine: T.AddOperation, reflectivity: 0.155 },
    T.MeshPhongMaterial,
  )
  const tails = lights.draw(body)
  const flames = new Batch(T)
  for (const x of [-0.61, 0.61]) {
    for (let i = 0; i < 8; i++) {
      const p = (a) => ring(x, 0.256, 2.31, 0.119, 0.06, (a * Math.PI) / 4)
      flames.tri(p(i), p(i + 1), [x, 0.256, 3.126], i % 2 ? 0x25baff : 0xb1ffff)
    }
  }
  const boost = flames.draw(body, { transparent: true, blending: T.AdditiveBlending, depthWrite: false })
  const plate = new Batch(T)
  plate.panel([-0.208, 0.397, 2.251], [0.208, 0.397, 2.251], [0.208, 0.514, 2.251], [-0.208, 0.514, 2.251])
  const map = texture(T, 128, 32, (c) => {
    c.fillStyle = '#e3ded9'
    c.fillRect(0, 0, 128, 32)
    c.fillStyle = '#212030'
    c.font = 'italic 1000 29px sans-serif'
    c.textAlign = 'center'
    c.fillText('APEX', 64, 27)
  })
  plate.draw(body, { map })
  const shadow = shadowPlane(T)
  body.add(shadow)
  body.scale.z = [2, 4, 6, 8, 10].includes(model) ? 0.895 : model >= 19 ? 1.045 : 1
  return {
    body,
    update(car, time, dt) {
      body.position.copy(car.position)
      body.rotation.set(car.pitch, car.yaw, car.roll, 'YXZ')
      for (const wheel of wheels) {
        wheel.rotation.x = (wheel.rotation.x - (dt * car.speed) / 0.344) % (2 * Math.PI)
        wheel.rotation.y = wheel.position.z < 0 ? -0.38 * car.steer : 0
      }
      shadow.visible = !car.airborne
      shadow.rotation.set(-Math.PI / 2, 0, -car.roll, 'ZXY')
      boost.visible = car.boosting
      boost.material.opacity = 0.8 + 0.2 * Math.sin(52 * time)
      tails.material.color.setScalar(car.brake > 0.05 ? 4 : 1)
      hull.material.color.setScalar(1 - 0.38 * car.damage)
    },
  }
}
