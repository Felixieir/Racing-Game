// Read only view of state.track: the same linear interpolation between samples that the
// contract describes, plus projection of world positions onto the course.
import { clamp, finite, mod, wrapAngle } from '../core/math.js'

export function createPath(track) {
  const src = track?.points?.length > 1 ? track.points : Array.from({ length: 11 }, (_, i) => ({ x: 0, y: 0, z: 40 - i * 10, s: i * 10, yaw: 0 }))
  const n = src.length
  const closed = !!track?.closed && n > 2
  const X = new Float64Array(n)
  const Y = new Float64Array(n)
  const Z = new Float64Array(n)
  const S = new Float64Array(n)
  const W = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    X[i] = finite(src[i].x)
    Y[i] = finite(src[i].y)
    Z[i] = finite(src[i].z)
    S[i] = finite(src[i].s, i ? S[i - 1] + Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]) : 0)
    // unwrapped yaw keeps interpolation continuous
    const raw = finite(src[i].yaw, i ? W[i - 1] : 0)
    W[i] = i ? W[i - 1] + wrapAngle(raw - W[i - 1]) : raw
  }
  const seam = closed ? Math.hypot(X[0] - X[n - 1], Z[0] - Z[n - 1]) : 0
  const length = Math.max(1, finite(track?.length, S[n - 1] + seam) || S[n - 1] + seam)
  const width = Math.max(4, finite(track?.width, 16))
  const segments = closed ? n : n - 1
  const segLength = i => (i === n - 1 ? length - S[i] : S[i + 1] - S[i]) || 1e-3
  const ramps = (track?.ramps || []).map(r => ({ start: finite(r.start), end: finite(r.end), height: finite(r.height) })).filter(r => r.end > r.start)
  const obstacles = (track?.obstacles || []).map(o => ({ x: finite(o.x), y: finite(o.y), z: finite(o.z), radius: Math.max(0.05, finite(o.radius, 1)) }))

  const wrapS = s => (closed ? mod(s, length) : clamp(s, 0, length))
  const locate = s => {
    let lo = 0
    let hi = n - 1
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if (S[mid] <= s) lo = mid
      else hi = mid - 1
    }
    return Math.min(lo, segments - 1)
  }
  const rampAt = s => {
    let h = 0
    for (const r of ramps) if (s >= r.start && s < r.end) h += ((s - r.start) / (r.end - r.start)) * r.height
    return h
  }

  // segments ready for projection
  const EX = new Float64Array(segments)
  const EZ = new Float64Array(segments)
  const IL = new Float64Array(segments)
  for (let i = 0; i < segments; i++) {
    const j = (i + 1) % n
    EX[i] = X[j] - X[i]
    EZ[i] = Z[j] - Z[i]
    IL[i] = 1 / (EX[i] * EX[i] + EZ[i] * EZ[i] || 1)
  }
  // circles around groups of segments discard most of them for far points
  const GROUP = 16
  const groups = Math.ceil(segments / GROUP)
  const circles = new Float64Array(groups * 3)
  for (let g = 0; g < groups; g++) {
    const [a, b] = [g * GROUP, Math.min(segments, (g + 1) * GROUP)]
    let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity]
    for (let i = a; i <= b; i++) {
      const q = i % n
      x0 = Math.min(x0, X[q])
      x1 = Math.max(x1, X[q])
      z0 = Math.min(z0, Z[q])
      z1 = Math.max(z1, Z[q])
    }
    circles.set([(x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2 + 1e-6], g * 3)
  }
  const far = new Float64Array(groups)
  const hit = { d: Infinity, i: 0, t: 0 }
  /** Closest point on the listed segments, on all of them without a list. */
  const search = (x, z, list, skip) => {
    let best = Infinity
    let bi = 0
    let bt = 0
    const count = list ? list.length : segments
    let bound = Infinity
    if (!list) {
      for (let g = 0; g < groups; g++) {
        const d = Math.sqrt((x - circles[g * 3]) ** 2 + (z - circles[g * 3 + 1]) ** 2)
        far[g] = Math.max(0, d - circles[g * 3 + 2])
        if (!skip) bound = Math.min(bound, d + circles[g * 3 + 2])
      }
    }
    for (let c = 0; c < count; c++) {
      if (!list && (c & (GROUP - 1)) === 0) {
        const g = c / GROUP
        if (far[g] > bound || far[g] * far[g] > best) {
          c += GROUP - 1
          continue
        }
      }
      const i = list ? list[c] : c
      if (skip && skip(S[i])) continue
      const px = x - X[i]
      const pz = z - Z[i]
      let t = (px * EX[i] + pz * EZ[i]) * IL[i]
      t = t > 0 ? (t < 1 ? t : 1) : 0
      const dx = px - EX[i] * t
      const dz = pz - EZ[i] * t
      const d = dx * dx + dz * dz
      if (d < best) {
        best = d
        bi = i
        bt = t
      }
    }
    hit.d = best
    hit.i = bi
    hit.t = bt
  }

  const path = {
    closed,
    length,
    from: 0, // ends of the drivable course, see extend()
    to: length,
    line: closed ? 0 : 6, // start line
    finish: closed ? null : length, // finish line of an open course
    rows: closed, // starting grid painted behind the line
    width,
    half: width / 2,
    count: n,
    segments,
    x: X,
    y: Y,
    z: Z,
    s: S,
    yaw: W,
    ramps,
    obstacles,
    wrapS,
    rampAt,
    /** Centre line sample. y excludes ramps, ramp holds their extra height. */
    at(s, out = {}) {
      const q = wrapS(s)
      const i = locate(q)
      const j = (i + 1) % n
      const ds = segLength(i)
      const t = clamp((q - S[i]) / ds, 0, 1)
      const dyaw = wrapAngle(W[j] - W[i])
      const yaw = W[i] + dyaw * t
      out.s = q
      out.x = X[i] + (X[j] - X[i]) * t
      out.y = Y[i] + (Y[j] - Y[i]) * t
      out.z = Z[i] + (Z[j] - Z[i]) * t
      out.yaw = yaw
      out.fx = -Math.sin(yaw)
      out.fz = -Math.cos(yaw)
      out.rx = Math.cos(yaw)
      out.rz = -Math.sin(yaw)
      out.curvature = dyaw / ds // positive bends left
      out.slope = (Y[j] - Y[i]) / ds
      out.ramp = ramps.length ? rampAt(q) : 0
      return out
    },
    /** Smoothed curvature over a window, useful for placing scenery. */
    bend(s, window = 24) {
      const a = path.at(s - window / 2, tmpA).yaw
      const b = path.at(s + window / 2, tmpB).yaw
      return wrapAngle(b - a) / window
    },
    /**
     * Closest course position: { s, lateral (positive right), distance, y, index }.
     * hint limits the search to the neighbourhood of a known s.
     */
    project(x, z, out = {}, skip = null) {
      const cells = grid.near(x, z)
      hit.d = Infinity
      if (cells) search(x, z, cells, skip)
      if (hit.d === Infinity || Math.sqrt(hit.d) > grid.reach) search(x, z, null, skip)
      const { d: best, i: bi, t: bt } = hit
      const j = (bi + 1) % n
      const yaw = W[bi] + wrapAngle(W[j] - W[bi]) * bt
      const cx = X[bi] + (X[j] - X[bi]) * bt
      const cz = Z[bi] + (Z[j] - Z[bi]) * bt
      out.index = bi
      out.s = S[bi] + segLength(bi) * bt
      out.distance = Math.sqrt(best)
      const side = (x - cx) * Math.cos(yaw) - (z - cz) * Math.sin(yaw)
      out.lateral = side < 0 ? -out.distance : out.distance
      out.y = Y[bi] + (Y[j] - Y[bi]) * bt
      out.x = cx
      out.z = cz
      out.yaw = yaw
      return out
    },
    /** Road surface height including ramps below a world position, or null off the road. */
    surface(x, z) {
      const p = path.project(x, z, tmpC)
      return Math.abs(p.lateral) <= width / 2 + 0.5 ? p.y + rampAt(p.s) : null
    },
    /** Stations for meshing: every sample, optional subdivisions, exact ramp edges. */
    stations(step = 2) {
      const list = []
      for (let i = 0; i < segments; i++) {
        const ds = segLength(i)
        const k = Math.max(1, Math.round(ds / step))
        for (let q = 0; q < k; q++) list.push(S[i] + (ds * q) / k)
      }
      list.push(length)
      for (const r of ramps) list.push(r.start, r.end - 1e-4, r.end)
      list.sort((a, b) => a - b)
      return list.filter((s, i) => i === 0 || s - list[i - 1] > 5e-5)
    }
  }
  const tmpA = {}
  const tmpB = {}
  const tmpC = {}

  // spatial hash over the segments
  const size = 32
  const map = new Map()
  const around = new Map()
  const key = (a, b) => a * 73856093 + b
  for (let i = 0; i < segments; i++) {
    const j = (i + 1) % n
    const x0 = Math.floor(Math.min(X[i], X[j]) / size)
    const x1 = Math.floor(Math.max(X[i], X[j]) / size)
    const z0 = Math.floor(Math.min(Z[i], Z[j]) / size)
    const z1 = Math.floor(Math.max(Z[i], Z[j]) / size)
    for (let a = x0; a <= x1; a++) {
      for (let b = z0; b <= z1; b++) {
        const k = key(a, b)
        if (!map.has(k)) map.set(k, [])
        map.get(k).push(i)
      }
    }
  }
  const grid = {
    reach: size,
    near(x, z) {
      const a = Math.floor(x / size)
      const b = Math.floor(z / size)
      const k = key(a, b)
      let out = around.get(k)
      if (out === undefined) {
        const set = new Set()
        for (let i = -1; i <= 1; i++) {
          for (let j = -1; j <= 1; j++) {
            const hit = map.get(key(a + i, b + j))
            if (hit) for (const q of hit) set.add(q)
          }
        }
        out = set.size ? Int32Array.from(set) : null
        around.set(k, out)
      }
      return out
    }
  }

  const box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, z0: Infinity, z1: -Infinity }
  let area = 0
  for (let i = 0; i < n; i++) {
    box.x0 = Math.min(box.x0, X[i])
    box.x1 = Math.max(box.x1, X[i])
    box.y0 = Math.min(box.y0, Y[i])
    box.y1 = Math.max(box.y1, Y[i])
    box.z0 = Math.min(box.z0, Z[i])
    box.z1 = Math.max(box.z1, Z[i])
    const j = (i + 1) % n
    area += X[i] * Z[j] - X[j] * Z[i]
  }
  path.box = box
  // +1 if the inside of a closed course lies to the right of the driving direction
  path.inner = closed ? (area > 0 ? 1 : -1) : 0
  path.center = { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2, z: (box.z0 + box.z1) / 2 }
  path.radius = Math.hypot(box.x1 - box.x0, box.z1 - box.z0) / 2
  return path
}

/**
 * Straight continuation of an open course beyond both ends. s counts from the new beginning,
 * from and to tell where the drivable part starts and ends. Slopes level out on the way.
 */
export function extend(path, lead, tail) {
  const a = path.at(0, {})
  const b = path.at(path.length, {})
  const STEP = 4
  const rise = (slope, d) => slope * 18 * (1 - Math.exp(-d / 18))
  const points = []
  const steps = (d, k) => (d * k) / Math.max(1, Math.round(d / STEP))
  for (let k = Math.max(1, Math.round(lead / STEP)); k > 0 && lead > 0; k--) {
    const d = steps(lead, k)
    points.push({ x: a.x - a.fx * d, y: a.y - rise(a.slope, d), z: a.z - a.fz * d, s: lead - d, yaw: a.yaw })
  }
  for (let i = 0; i < path.count; i++) points.push({ x: path.x[i], y: path.y[i], z: path.z[i], s: lead + path.s[i], yaw: path.yaw[i] })
  for (let k = 1; tail > 0 && k <= Math.max(1, Math.round(tail / STEP)); k++) {
    const d = steps(tail, k)
    points.push({ x: b.x + b.fx * d, y: b.y + rise(b.slope, d), z: b.z + b.fz * d, s: lead + path.length + d, yaw: b.yaw })
  }
  const shift = o => ({ ...o, start: o.start + lead, end: o.end + lead })
  const out = createPath({ closed: false, length: points[points.length - 1].s, width: path.width, points, ramps: path.ramps.map(shift), obstacles: path.obstacles })
  return Object.assign(out, { from: path.from + lead, to: path.to + lead, line: path.line + lead, finish: path.finish + lead, rows: path.rows })
}

/** Metres an open course can go on straight beyond its end (or before its start) without meeting itself again. */
export function runOut(path, most, start = false) {
  const b = path.at(start ? 0 : path.length, {})
  const k = start ? -1 : 1
  const pr = {}
  let d = 16
  for (; d < most; d += 8) {
    path.project(b.x + b.fx * d * k, b.z + b.fz * d * k, pr)
    if (pr.distance < Math.min(d - 1, path.half * 2 + 34)) return Math.max(24, d - 16)
  }
  return most
}
