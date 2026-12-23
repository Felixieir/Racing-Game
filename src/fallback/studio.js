import { Batch, texture } from './batch.js'

export function studio(T, root) {
  const size = 28
  const map = texture(T, 1024, 1024, (ctx, w, h) => {
    const glow = ctx.createRadialGradient(w / 2, h / 2, 36, w / 2, h / 2, 506)
    glow.addColorStop(0, '#44444c')
    glow.addColorStop(0.24, '#2d303d')
    glow.addColorStop(0.6, '#161723')
    glow.addColorStop(1, '#0e0e14')
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#cddaff46'
    ctx.lineWidth = 1.25
    for (const r of [3.15, 3.31]) {
      ctx.beginPath()
      ctx.arc(w / 2, h / 2, (r * w) / size, 0, Math.PI * 2)
      ctx.stroke()
    }
    for (let i = 0; i < 48; i++) {
      const a = (i / 24) * Math.PI
      ctx.beginPath()
      ctx.arc(w / 2, h / 2, (3.23 * w) / size, a, a + 0.036)
      ctx.stroke()
    }
    ctx.lineWidth = 2.6
    ctx.strokeStyle = '#f82534'
    for (let i = 0; i < 3; i++) {
      const a = (i / 1.5) * Math.PI
      ctx.beginPath()
      ctx.arc(w / 2, h / 2, (3.31 * w) / size, a, a + 0.79)
      ctx.stroke()
    }
  })
  const floor = new T.Mesh(
    new T.PlaneGeometry(size, size),
    new T.MeshBasicMaterial({ map, transparent: true, opacity: 0.868 }),
  )
  floor.rotation.x = -Math.PI / 2
  floor.renderOrder = -2
  root.add(floor)
  const walls = new Batch(T)
  const p = (a, y, r = 12) => [Math.cos(a) * r, y, Math.sin(a) * r]
  for (let i = 0; i < 80; i++) {
    const a = (i * Math.PI) / 40,
      b = ((i + 1) * Math.PI) / 40
    walls.quad(p(a, 0), p(a, 9), p(b, 9), p(b, 0), i % 4 ? 0x0e0e15 : 0x10111a)
    walls.quad(
      p(a, 0.154, 11.98),
      p(a, 0.187, 11.98),
      p(b, 0.187, 11.98),
      p(b, 0.154, 11.98),
      i % 4 ? 0x474757 : 0xeb223c,
    )
  }
  walls.draw(root)
  return { keyColor: '#fff3ed', fillColor: '#c5c6e8' }
}

// Reuse the car's geometries and materials for a dim floor reflection.
// Its parent removes this copy before disposing the original resources.
export function reflect(T, parent, body) {
  const mirror = new T.Group()
  mirror.scale.y = -1
  const clone = body.clone()
  for (const item of clone.children) if (item.material?.transparent) item.visible = false
  mirror.add(clone)
  parent.add(mirror)
  return {
    sync() {
      clone.position.copy(body.position)
      clone.quaternion.copy(body.quaternion)
    },
    remove() {
      mirror.removeFromParent()
    },
  }
}
