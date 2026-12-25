// Test courses in the exact format of CONTRACT.md. The first group mirrors the control
// points of the current gameplay branch, so scenery is judged on the courses players see.
import * as THREE from 'three'
import { TRACK_BLUEPRINTS } from '../../track/blueprints.js'

const COURSES = {
  coast: [[0, 0, 0], [0, 0, -140], [60, 1, -260], [190, 3, -300], [320, 3, -260], [390, 1, -130], [380, 0, 0], [300, 1, 150], [175, 2, 200], [60, 1, 165], [0, 0, 95]],
  ridge: [[0, 0, 0], [0, 2, -135], [-65, 9, -285], [-245, 15, -290], [-380, 18, -400], [-525, 16, -355], [-570, 10, -215], [-520, 6, -75], [-360, 4, -35], [-285, 8, 105], [-120, 5, 205], [0, 0, 135]],
  metro: [[0, 0, 0], [0, 0, -200], [75, 0, -275], [395, 0, -275], [470, 0, -205], [410, 2, -80], [280, 5, -18], [280, 2, 170], [195, 0, 265], [0, 0, 185]],
  dunes: [[0, 0, 0], [0, 2, -200], [150, 5, -380], [375, 0, -405], [520, 3, -260], [420, 6, -95], [540, 1, 125], [445, 5, 270], [190, 3, 280], [0, 0, 175]],
  forest: [[0, 0, 0], [0, 1, -120], [-95, 4, -240], [-270, 8, -190], [-435, 6, -215], [-530, 4, -95], [-460, 1, 35], [-325, 1, 105], [-215, 4, 235], [-80, 1, 240], [0, 0, 145]]
}

/** Samples control points into contract samples (about 4 m spacing). */
export function sampleCourse(id, controls, { closed = true, width = 18, ramps = [], obstacles = [], floor = true } = {}) {
  const path = new THREE.CatmullRomCurve3(controls.map(p => new THREE.Vector3(...p)), closed)
  path.arcLengthDivisions = 2048
  const count = Math.ceil(path.getLength() / 4)
  const points = []
  let length = 0
  let last = null
  for (let i = 0; i <= count; i++) {
    const p = path.getPointAt(i / count)
    const t = path.getTangentAt(i / count)
    if (last) length += Math.hypot(p.x - last.x, p.z - last.z)
    last = p
    if (!closed || i < count) points.push({ x: p.x, y: floor ? Math.max(0, p.y) : p.y, z: p.z, s: length, yaw: Math.atan2(-t.x, -t.z) })
  }
  return { id, closed, length, width, points, ramps, obstacles }
}

export function gameTrack(id, mode = 'circuit') {
  const closed = !['jump', 'drag', 'sprint'].includes(mode)
  const variant = Object.keys(COURSES).indexOf(id)
  let controls = COURSES[id] || COURSES.coast
  const ramps = []
  if (mode === 'sprint') {
    controls = controls.slice(0, -1)
    const [x, y, z] = controls.at(-1)
    controls.push([x - Math.sign(x) * 190, y + 2, z + 20])
  }
  if (mode === 'jump') {
    const start = 300 + variant * 35
    ramps.push({ start, end: start + 100, height: 28 + variant * 3 })
    controls = [[0, 0, 0], [0, 0, -1800]]
  }
  if (mode === 'drag') controls = [[0, 0, 0], [0, 0, -(405.34 + variant * 100)]]
  return sampleCourse(id, controls, { closed, ramps, width: mode === 'drag' ? 12 : 18 })
}

const preview = () => ({
  id: 'preview',
  closed: false,
  length: 400,
  width: 16,
  points: Array.from({ length: 101 }, (_, i) => ({ x: 0, y: 0, z: 40 - i * 4, s: i * 4, yaw: 0 })),
  ramps: [],
  obstacles: []
})

const blueprints = Object.fromEntries(TRACK_BLUEPRINTS.map(b => [b.id, () => sampleCourse(b.id, b.controls, b)]))

export const TEST_TRACKS = {
  coast: () => gameTrack('coast'),
  ridge: () => gameTrack('ridge'),
  metro: () => gameTrack('metro'),
  dunes: () => gameTrack('dunes'),
  forest: () => gameTrack('forest'),
  ...Object.fromEntries(['coast', 'ridge', 'metro', 'dunes', 'forest'].map(id => [id + '-sprint', () => gameTrack(id, 'sprint')])),
  'dunes-jump': () => gameTrack('dunes', 'jump'),
  'coast-drag': () => gameTrack('coast', 'drag'),
  ...blueprints,
  preview
}
