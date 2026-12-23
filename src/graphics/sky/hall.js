// Indoor counterpart of createSky: light comes from a painted radiance function instead of
// the atmosphere. Provides the same uniforms and interface.
import { SKY_H, SKY_W, skyRowY } from './atmosphere.js'

export function createHall(ctx, p, paint) {
  const { THREE, u } = ctx
  const half = THREE.DataUtils.toHalfFloat
  const L = [0, 0, 0]
  const small = new Uint16Array(SKY_W * SKY_H * 4)
  const up = [0, 0, 0]
  const side = [0, 0, 0]
  const down = [0, 0, 0]
  let wu = 0
  let ws = 0
  let wd = 0
  for (let j = 0; j < SKY_H; j++) {
    const y = skyRowY((j + 0.5) / SKY_H)
    const c = Math.sqrt(Math.max(0, 1 - y * y))
    for (let i = 0; i < SKY_W; i++) {
      const az = ((i + 0.5) / SKY_W - 0.5) * Math.PI * 2
      paint([Math.cos(az) * c, y, Math.sin(az) * c], L)
      const o = (j * SKY_W + i) * 4
      for (let q = 0; q < 3; q++) small[o + q] = half(Math.min(L[q], 60))
      small[o + 3] = 15360
      // cosine weighted averages for the ambient terms
      const w = Math.abs(y) + 0.05
      const a = Math.max(y, 0) * w
      const b = Math.max(-y, 0) * w
      const s = c * w
      for (let q = 0; q < 3; q++) {
        up[q] += L[q] * a
        down[q] += L[q] * b
        side[q] += L[q] * s
      }
      wu += a
      wd += b
      ws += s
    }
  }
  u.uAxSky.value = ctx.texture(small, SKY_W, SKY_H, { type: THREE.HalfFloatType, mipmaps: false, wrapT: THREE.ClampToEdgeWrapping })
  u.uAxUp.value.set(...up.map(x => x / wu))
  u.uAxHorizon.value.set(...side.map(x => x / ws))
  u.uAxGround.value.set(...down.map(x => x / wd))
  u.uAxSun.value.set(...p.sunDir)
  const key = [1.5, 1.52, 1.58]
  u.uAxSunCol.value.set(...key)
  u.uAxGrade.value.set(p.exposure, p.contrast, p.saturation, 1.6 / 255)
  u.uAxTint.value.set(1, 1, 1)
  u.uAxFog.value.set(0, 0.01, 0, 0)
  u.uAxCloud.value.set(0.001, 0, 0, 0)
  u.uAxWet.value.set(0, 0, 0, 1)
  const light = new THREE.DirectionalLight(0xffffff, 1)
  light.color.setRGB(key[0], key[1], key[2], THREE.LinearSRGBColorSpace)
  light.position.set(...p.sunDir.map(v => v * 100))
  ctx.root.add(light, light.target)

  const W = Math.max(512, ctx.quality.tier.env)
  const H = W >> 1
  const data = new Uint16Array(W * H * 4)
  for (let j = 0; j < H; j++) {
    const el = ((j + 0.5) / H - 0.5) * Math.PI
    const c = Math.cos(el)
    const y = Math.sin(el)
    for (let i = 0; i < W; i++) {
      const az = ((i + 0.5) / W - 0.5) * Math.PI * 2
      paint([Math.cos(az) * c, y, Math.sin(az) * c], L)
      const o = (j * W + i) * 4
      for (let q = 0; q < 3; q++) data[o + q] = half(Math.min(L[q], 80))
      data[o + 3] = 15360
    }
  }
  const env = ctx.texture(data, W, H, { type: THREE.HalfFloatType, mipmaps: false, wrapT: THREE.ClampToEdgeWrapping, mapping: THREE.EquirectangularReflectionMapping })
  u.uAxEnv.value = env
  let scene = null
  let previous = null
  const self = {
    preset: p,
    light,
    env,
    update() {},
    attach(next) {
      scene = next
      previous = scene.environment
      scene.environment = env
    },
    detach() {
      if (scene?.environment === env) scene.environment = previous
      scene = previous = null
    },
    dispose() {
      self.detach()
    }
  }
  self.attach(ctx.scene)
  return self
}
