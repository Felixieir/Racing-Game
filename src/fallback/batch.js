// Merge small static details into one vertex-coloured mesh per material.
export class Batch {
  constructor(T) {
    this.T = T
    this.pos = []
    this.rgb = []
    this.uv = []
    this.colors = new Map()
  }

  tri(a, b, c, color, gain = 1) {
    if (!this.colors.has(color)) this.colors.set(color, new this.T.Color(color))
    const { r, g, b: blue } = this.colors.get(color)
    for (const p of [a, b, c]) {
      this.pos.push(...p)
      this.rgb.push(r * gain, g * gain, blue * gain)
    }
  }

  quad(a, b, c, d, color, gain) {
    this.tri(a, b, c, color, gain)
    this.tri(c, d, a, color, gain)
  }

  panel(a, b, c, d, from = 0, to = 1, color = 0xffffff) {
    this.quad(a, b, c, d, color)
    this.uv.push(0, from, 1, from, 1, to, 1, to, 0, to, 0, from)
  }

  box(x, y, z, w, h, d, color, yaw = 0) {
    const s = Math.sin(yaw),
      c = Math.cos(yaw)
    const p = (i, j, k) => [x + (i * c * w + k * s * d) / 2, y + (j * h) / 2, z + (k * c * d - i * s * w) / 2]
    const ring = (j) => [p(-1, j, -1), p(1, j, -1), p(1, j, 1), p(-1, j, 1)]
    const a = ring(-1),
      b = ring(1)
    this.quad(...a, color, 0.45)
    this.quad(b[3], b[2], b[1], b[0], color)
    for (let i = 0; i < 4; i++) {
      const n = (i + 1) % 4
      this.quad(a[n], a[i], b[i], b[n], color, [0.69, 0.55, 0.92, 0.78][i])
    }
  }

  draw(parent, options = {}, Material = this.T.MeshBasicMaterial) {
    const T = this.T
    const geometry = new T.BufferGeometry()
    const attr = (name, data, size) => geometry.setAttribute(name, new T.Float32BufferAttribute(data, size))
    attr('position', this.pos, 3)
    attr('color', this.rgb, 3)
    if (this.uv.length) attr('uv', this.uv, 2)
    if (Material === T.MeshPhongMaterial) geometry.computeVertexNormals()
    const obj = new T.Mesh(geometry, new Material({ side: T.DoubleSide, vertexColors: true, ...options }))
    parent.add(obj)
    return obj
  }
}

export function texture(T, w, h, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  paint(canvas.getContext('2d'), w, h)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 4
  return map
}

export function release(root) {
  root.traverse((obj) => {
    obj.geometry?.dispose()
    obj.material?.map?.dispose()
    obj.material?.dispose()
  })
  root.removeFromParent()
}
