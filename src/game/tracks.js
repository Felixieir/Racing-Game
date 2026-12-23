import { CatmullRomCurve3, Vector3 } from 'three'

const courses = {
  coast: [
    [0, 0, 0],
    [0, 0, -140],
    [60, 1, -260],
    [190, 3, -300],
    [320, 3, -260],
    [390, 1, -130],
    [380, 0, 0],
    [300, 1, 150],
    [175, 2, 200],
    [60, 1, 165],
    [0, 0, 95],
  ],
  ridge: [
    [0, 0, 0],
    [0, 2, -135],
    [-65, 9, -285],
    [-245, 15, -290],
    [-380, 18, -400],
    [-525, 16, -355],
    [-570, 10, -215],
    [-520, 6, -75],
    [-360, 4, -35],
    [-285, 8, 105],
    [-120, 5, 205],
    [0, 0, 135],
  ],
  metro: [
    [0, 0, 0],
    [0, 0, -200],
    [75, 0, -275],
    [395, 0, -275],
    [470, 0, -205],
    [410, 2, -80],
    [280, 5, -18],
    [280, 2, 170],
    [195, 0, 265],
    [0, 0, 185],
  ],
  dunes: [
    [0, 0, 0],
    [0, 2, -200],
    [150, 5, -380],
    [375, 0, -405],
    [520, 3, -260],
    [420, 6, -95],
    [540, 1, 125],
    [445, 5, 270],
    [190, 3, 280],
    [0, 0, 175],
  ],
  forest: [
    [0, 0, 0],
    [0, 1, -120],
    [-95, 4, -240],
    [-270, 8, -190],
    [-435, 6, -215],
    [-530, 4, -95],
    [-460, 1, 35],
    [-325, 1, 105],
    [-215, 4, 235],
    [-80, 1, 240],
    [0, 0, 145],
  ],
}

export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
export const angle = (x) => Math.atan2(Math.sin(x), Math.cos(x))

const cache = new Map()
export function makeTrack(id, mode) {
  const closed = !['jump', 'drag', 'sprint'].includes(mode)
  const key = id + (closed ? 'loop' : mode)
  if (cache.has(key)) return cache.get(key)
  let controls = courses[id] || courses.coast
  const variant = Object.keys(courses).indexOf(id)
  const ramps = []
  if (mode === 'sprint') {
    controls = controls.slice(0, -1)
    const [x, y, z] = controls.at(-1)
    controls.push([x - Math.sign(x) * 190, y + 2, z + 20])
  }
  if (mode === 'jump') {
    const start = 300 + variant * 35
    ramps.push({ start, end: start + 100, height: 28 + variant * 3 })
    controls = [
      [0, 0, 0],
      [0, 0, -1800],
    ]
  }
  if (mode === 'drag')
    controls = [
      [0, 0, 0],
      [0, 0, -(405.34 + variant * 100)],
    ]
  const path = new CatmullRomCurve3(
    controls.map((p) => new Vector3(...p)),
    closed,
  )
  path.arcLengthDivisions = 2048
  const count = Math.ceil(path.getLength() / 4)
  const points = []
  let length = 0
  for (let i = 0; i <= count; i++) {
    const { x, y: height, z } = path.getPointAt(i / count)
    const y = Math.max(0, height)
    const tangent = path.getTangentAt(i / count)
    const yaw = Math.atan2(-tangent.x, -tangent.z)
    const prev = points[i - 1]
    if (prev) {
      const ds = Math.hypot(x - prev.x, z - prev.z)
      length += ds
      prev.curvature = angle(yaw - prev.yaw) / ds
      prev.slope = (y - prev.y) / ds
    }
    if (!closed || i < count) points.push({ x, y, z, s: length, yaw })
  }
  if (!closed) {
    points[count].curvature = 0
    points[count].slope = points[count - 1].slope
  }
  const track = { id, closed, length, width: mode === 'drag' ? 12 : 18, points, ramps, obstacles: [] }
  cache.set(key, track)
  return track
}

// Linear interpolation on the very same polyline used for rendering and maps.
export function sample(track, distance) {
  const { length, points, closed } = track
  const s = closed ? ((distance % length) + length) % length : clamp(distance, 0, length)
  const n = points.length
  let i = Math.floor(((closed ? n : n - 1) * s) / length)
  while (i > 0 && points[i].s > s) i--
  while (i < n - 1 && points[i + 1].s <= s) i++
  if (!closed && i === n - 1) return { ...points[i] }
  const a = points[i]
  const b = points[(i + 1) % n]
  const t = (s - a.s) / ((b.s || length) - a.s || 1)
  const ramp = track.ramps[0]
  const onRamp = ramp && s >= ramp.start && s < ramp.end
  const incline = onRamp ? ramp.height / (ramp.end - ramp.start) : 0
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t + (onRamp ? (s - ramp.start) * incline : 0),
    z: a.z + (b.z - a.z) * t,
    yaw: a.yaw + (s - a.s) * a.curvature,
    curvature: a.curvature,
    slope: a.slope + incline,
  }
}
