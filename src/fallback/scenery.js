import { Batch, texture } from './batch.js'

const tau = Math.PI * 2

function palm(mesh, x, y, z, h, random, night) {
  const lean = (random() - 0.5) * h * 0.26
  const crown = [x + lean, y + h, z]
  const bark = night ? 0x281e31 : 0x553836
  for (let i = 0; i < 5; i++) {
    const p = (j, top) => [
      x + lean * top + (0.247 - top * 0.09) * Math.cos((j * tau) / 5),
      y + h * top,
      z + (0.247 - top * 0.09) * Math.sin((j * tau) / 5),
    ]
    mesh.quad(p(i, 0), p(i + 1, 0), p(i + 1, 1), p(i, 1), bark, 0.6 + 0.35 * Math.sin((i * tau) / 5))
  }
  for (let i = 0; i < 12; i++) {
    const a = 2.4 * i
    const l = h * (0.19 + random() * 0.18)
    const rise = (i % 3) * 0.33
    const p = (f, b, k) => [
      crown[0] + l * (f * Math.sin(a) + b * Math.cos(a)),
      crown[1] + l * (rise * f + k),
      z + l * (f * Math.cos(a) - b * Math.sin(a)),
    ]
    const mid = p(0.49, 0, 0.2)
    const color = night ? 0x171933 : [0x244444, 0x365447, 0x395c47][i % 3]
    for (const s of [-1, 1]) {
      const flank = p(0.44, 0.137 * s, 0.097)
      mesh.tri(crown, flank, mid, color, s < 0 ? 0.65 : 1)
      mesh.tri(mid, flank, p(1, 0, -0.39), color, s < 0 ? 0.6 : 0.86)
      mesh.tri(mid, p(0.78, 0.087 * s, -0.106), flank, color, 0.84)
    }
  }
}

function hill(mesh, x, y, z, r, h, color, random, tree = false) {
  const top = [x + (tree ? 0 : r * (random() - 0.5)), y + h, z]
  const count = tree ? 6 : 9
  const base = [],
    ridge = []
  for (let i = 0; i < count; i++) {
    const a = (tau * i) / count,
      c = Math.cos(a),
      s = Math.sin(a)
    const f = tree ? 0 : random() * 0.4 + 0.34
    base.push([x + r * c, y, z + r * s])
    ridge.push([x + f * r * c, y + h * (0.47 + random() * 0.26), z + f * r * s])
  }
  for (let i = 0; i < count; i++) {
    const n = (i + 1) % count
    const g = 0.54 + 0.25 * Math.sin((tau * i) / count)
    if (tree) mesh.tri(base[i], base[n], top, color, g)
    else {
      mesh.quad(base[i], base[n], ridge[n], ridge[i], color, g)
      mesh.tri(ridge[i], ridge[n], top, color, g + 0.32 * random() + 0.25)
    }
  }
}

function tower(base, facade, x, z, w, h, color, random) {
  const half = w * 0.5,
    rise = h / 9
  const bottom = [
    [x - half, -5, z - half],
    [x + half, -5, z - half],
    [x + half, -5, z + half],
    [x - half, -5, z + half],
  ]
  const top = bottom.map(([x, _, z]) => [x, h, z])
  for (let i = 0; i < 4; i++) {
    const n = (i + 1) % 4
    facade.panel(bottom[i], bottom[n], top[n], top[i], 0, rise, color[i % 2])
  }
  base.quad(...top, color[0])
  if (random() < 0.63) {
    base.box(x, h + 1.5, z, w * 0.64, 3, w * 0.64, color[1])
    if (random() < 0.46) {
      base.box(x, h + 8, z, 0.36, 11, 0.36, color[1])
      base.box(x, h + 13.5, z, 0.74, 0.84, 0.74, 0xff2642)
    }
  }
}

function lamp(mesh, p, s, offset) {
  const v = (u, h, d = 0) => [
    p.x + s * u * Math.cos(p.yaw) + d * Math.sin(p.yaw),
    p.y + h,
    p.z - s * u * Math.sin(p.yaw) + d * Math.cos(p.yaw),
  ]
  const at = v(offset + 0.64, 3.8)
  mesh.box(...at, 0.164, 8.7, 0.164, 0x252335, p.yaw)
  mesh.box(...v(offset - 0.44, 8.1), 2.33, 0.16, 0.28, 0x252335, p.yaw)
  mesh.box(...v(offset - 0.49, 7.99), 2.17, 0.085, 0.234, 0xffedc4, p.yaw)
  mesh.box(...v(offset + 0.64, 1.29), 0.23, 0.86, 0.23, 0xff8468, p.yaw)
}

function arrow(mesh, p, s, offset) {
  const a = p.yaw + 0.37 * s
  const v = (u, h, d = 0) => [
    p.x + s * offset * Math.cos(p.yaw) + s * u * Math.cos(a) + d * Math.sin(a),
    p.y + h,
    p.z - s * offset * Math.sin(p.yaw) - s * u * Math.sin(a) + d * Math.cos(a),
  ]
  mesh.quad(v(-1.3, 1), v(1.3, 1), v(1.3, 3), v(-1.3, 3), 0x212233)
  mesh.box(...v(0, 0.5), 0.136, 1, 0.136, 0x313035)
  for (const d of [-0.045, 0.045])
    for (const x of [-0.13, 0.89])
      for (const h of [1.18, 2.82]) {
        mesh.quad(v(x, h, d), v(x - 0.53, h, d), v(x - 1.11, 2, d), v(x - 0.58, 2, d), 0xffbd3f)
      }
}

export function scenery(T, root, track, night) {
  let seed = 17737
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const { points, width, id } = track
  const metro = id === 'metro',
    dunes = id === 'dunes',
    coast = id === 'coast'
  const half = width / 2
  const ground = new Batch(T),
    props = new Batch(T),
    towers = new Batch(T)
  const mountainColor = night ? 0x282141 : dunes ? 0xe5916a : id === 'forest' ? 0x477370 : 0x725878
  const shoreColor = night ? 0x2d233a : coast ? 0xd39b75 : metro ? 0x4c5265 : dunes ? 0xe29260 : 0x426369
  const clear = (x, z, r) => points.every((p) => (p.x - x) ** 2 + (p.z - z) ** 2 > (half + r) ** 2)
  const offset = (p, u) => [p.x + u * Math.cos(p.yaw), p.z - u * Math.sin(p.yaw)]
  // Sample strips parallel to the course so long open stages receive the
  // same scenery density as compact circuits.
  for (let i = 0; i < points.length; i++) {
    const p = points[i]
    for (const side of [-1, 1]) {
      const q = points[(i + 1) % points.length]
      if (track.closed || i + 1 < points.length) {
        const edge = (sample, dist, h) => {
          const [x, z] = offset(sample, side * (half + dist))
          return [x, sample.y + h, z]
        }
        const outer = metro ? 30 : 16
        ground.quad(edge(p, 0, -0.24), edge(p, outer, -0.72), edge(q, outer, -0.72), edge(q, 0, -0.24), shoreColor)
        ground.quad(
          edge(p, outer, -0.72),
          edge(p, outer + 6, -30),
          edge(q, outer + 6, -30),
          edge(q, outer, -0.72),
          shoreColor,
          0.66,
        )
      }
      if (i % 18 === 6) lamp(props, p, side, half)
      const next = points[Math.min(points.length - 1, i + 5)]
      const bend = Math.sin(next.yaw - p.yaw)
      if (i % 3 === 0 && bend * side > 0.163) arrow(props, p, side, half + 1.62)
      if (i % 16 === 0 && !metro) {
        const r = 56 + random() * 54
        const [x, z] = offset(p, side * (r + half + 48 + random() * 126))
        const h = 20 + random() * (coast ? 45 : dunes ? 90 : 185)
        if (clear(x, z, r)) hill(ground, x, -7, z, r, h, mountainColor, random)
      }
      if (i % 3 === 0 && (metro || (coast && side === 1 && i % 165 < 84))) {
        const [x, z] = offset(p, side * (44 + random() * (metro ? 95 : 130)))
        const w = 10 + random() * 16
        const h = 11 + (metro ? 95 : 59) * random() ** 2
        if (clear(x, z, w * 0.77)) {
          const tint = night ? [0xffddb5, 0xa5ccff] : random() < 0.58 ? [0x483e5f, 0x956781] : [0x475777, 0x9b839e]
          ground.box(x, -2.62, z, w + 7, 4.6, w + 7, shoreColor)
          tower(ground, towers, x, z, w, h, tint, random)
        }
      }
      if (i % 2 !== 0) continue
      const [x, z] = offset(p, side * (half + 5 + random() * 9))
      if (!clear(x, z, 3)) continue
      if (coast || metro) {
        if (i % 6 === 0 && i % 96 < 70) {
          const y = p.y - 0.4
          hill(ground, x, y - 1.3, z, 3.8, 2.1, night ? 0x241933 : 0x426952, random)
          palm(props, x, y - 1.1, z, 9 + random() * 7, random, night)
        }
      } else {
        const r = Math.min(Math.hypot(x - p.x, z - p.z) - half, 6 + random() * 8)
        if (clear(x, z, r)) {
          hill(ground, x, -7, z, r, p.y + 8 + random() * 7, mountainColor, random)
          if (!dunes) {
            const h = 8 + random() * 16
            hill(props, x, p.y - 1, z, r * 0.55, h * 0.82, night ? 0x162442 : 0x235056, random, true)
            hill(props, x, p.y + h * 0.31, z, r * 0.47, h * 0.69, night ? 0x172b47 : 0x29615f, random, true)
          }
        }
      }
    }
  }
  ground.draw(root)
  props.draw(root)
  if (towers.pos.length) {
    const map = texture(T, 128, 64, (ctx, w, h) => {
      ctx.fillStyle = night ? '#34334b' : '#fff'
      ctx.fillRect(0, 0, w, h)
      for (let x = 0; x < w; x += 16)
        for (let y = 0; y < h; y += 20) {
          ctx.fillStyle = night
            ? random() > 0.125
              ? '#171731'
              : '#ffeed7'
            : random() > 0.36
              ? '#2123428a'
              : '#ffe6c4'
          ctx.fillRect(x + 2, y, 13, 13)
        }
    })
    towers.draw(root, { map })
  }
}
