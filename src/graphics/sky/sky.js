// Sky dome, reflection environment and the directional light for one lighting preset.
import { clamp, lerp, sat, smooth } from '../core/math.js'
import { sampleField } from '../core/texgen.js'
import { shaderMaterial } from '../core/shaderlib.js'
import { buildSky, SKY_H, SKY_W, sampleSky } from './atmosphere.js'

const CLOUDS = /* glsl */ `
uniform vec4 uCloud;   // cover threshold, softness, wind offset xy
uniform vec4 uCloud2;  // cirrus amount, brightness, sun disc, stars
uniform float uUnfill;
float axCloudField(vec2 p) {
  return texture2D(uAxNoise, p).r * 0.5 + texture2D(uAxNoise, p * 2.7 + 0.31).g * 0.27
       + texture2D(uAxNoise, p * 7.3 - uAxTime * 0.0006).r * 0.15 + texture2D(uAxNoise, p * 19.0).g * 0.08;
}
`

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vec4 p = vec4(position.xy, 1.0, 1.0);
  vec4 v = inverse(projectionMatrix) * p;
  vDir = transpose(mat3(viewMatrix)) * (v.xyz / v.w);
  vAxW = cameraPosition + vDir;
  gl_Position = vec4(position.xy, 1.0, 1.0);
}`

const FRAG = /* glsl */ `
varying vec3 vDir;
${CLOUDS}
float hash31(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
void main() {
  vec3 d = normalize(vDir);
  vec3 c = axSkyColor(d);
  float sd = dot(d, uAxSun);
  float above = smoothstep(-0.01, 0.02, d.y);
  if (uCloud2.w > 0.0 && d.y > 0.0) {
    vec3 q = d * 230.0;
    vec3 id = floor(q);
    float h = hash31(id);
    if (h > 0.9945) {
      vec3 f = fract(q) - 0.5;
      float tw = 0.75 + 0.25 * sin(uAxTime * (2.0 + h * 40.0) + h * 900.0);
      c += vec3(0.75 + 0.25 * fract(h * 77.0), 0.85, 1.0) * exp(-dot(f, f) * 38.0) * (h - 0.9945) * 60.0 * tw * uCloud2.w * smoothstep(0.02, 0.3, d.y);
    }
  }
  // sun or moon disc
  float disc = smoothstep(0.99988, 0.99994, sd) * above;
  if (uCloud2.w > 0.0) {
    disc = smoothstep(0.99972, 0.99978, sd) * above;
    float crater = texture2D(uAxNoise, d.xz * 14.0).r;
    c += uAxSunCol * disc * 5.0 * (0.55 + crater * 0.7) + uAxSunCol * pow(max(sd, 0.0), 900.0) * 0.5;
  } else c += uAxSunCol * disc * uCloud2.z * 14.0;
  if (d.y > 0.004) {
    float k = 1.0 / (d.y + 0.14);
    vec2 p = d.xz * k * 0.115 + uCloud.zw;
    float n = axCloudField(p);
    float a = smoothstep(uCloud.x, uCloud.x + uCloud.y, n);
    // light transport towards the sun, sampled twice across the field
    vec2 s = normalize(uAxSun.xz + 1e-4) * (0.016 + 0.02 * (1.0 - uAxSun.y));
    float n1 = axCloudField(p + s);
    float n2 = axCloudField(p + s * 2.4);
    float dens = max(n1 - uCloud.x, 0.0) * 5.5 + max(n2 - uCloud.x, 0.0) * 3.5;
    float lit = exp(-dens * 1.5) * (0.62 + 0.38 * exp(-max(n - uCloud.x, 0.0) * 9.0));
    float hg = 0.55 + 0.9 * pow(max(sd, 0.0), 5.0) + 2.2 * pow(max(sd, 0.0), 36.0) * (1.0 - a);
    vec3 up = uAxUp * uUnfill;
    vec3 cc = uAxSunCol * lit * hg * 0.155 * uCloud2.y + up * 1.15 + uAxHorizon * uUnfill * 0.22;
    float fade = smoothstep(0.004, 0.16, d.y);
    c = mix(c, mix(axSkyColor(d), cc, 0.35 + 0.65 * fade), a * smoothstep(0.004, 0.07, d.y) * 0.96);
    // thin high cirrus
    if (uCloud2.x > 0.0) {
      vec2 q = d.xz / (d.y + 0.25) * vec2(0.05, 0.16) + uCloud.zw * 0.4;
      float w = texture2D(uAxNoise, q + texture2D(uAxNoise, q * 0.7).rg * 0.12).r * 0.6 + texture2D(uAxNoise, q * vec2(4.0, 2.0)).g * 0.4;
      float ci = smoothstep(0.5, 0.78, w) * uCloud2.x * fade * (1.0 - a);
      c = mix(c, uAxSunCol * 0.2 * (0.7 + 1.4 * pow(max(sd, 0.0), 8.0)) + up, ci * 0.5);
    }
  }
  gl_FragColor = vec4(axTone(c), 1.0);
  #include <colorspace_fragment>
}`

export function createSky(ctx, p, theme = {}) {
  const { THREE, u } = ctx
  const sky = buildSky(p)
  const half = THREE.DataUtils.toHalfFloat
  const data = new Uint16Array(SKY_W * SKY_H * 4)
  for (let i = 0; i < SKY_W * SKY_H; i++) {
    for (let c = 0; c < 3; c++) data[i * 4 + c] = half(Math.min(sky.map[i * 3 + c], 60))
    data[i * 4 + 3] = 15360
  }
  u.uAxSky.value = ctx.texture(data, SKY_W, SKY_H, { type: THREE.HalfFloatType, mipmaps: false, wrapT: THREE.ClampToEdgeWrapping })
  u.uAxSun.value.set(...p.sunDir)
  u.uAxSunCol.value.set(...sky.sun)
  const fill = p.fill ?? 1
  // multiple scattering between ground and haze takes some of the blue out of the shadows
  const soften = (c, k) => {
    const l = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722
    return c.map((v, i) => lerp(v, l, k) * fill * (p.fillTint ? p.fillTint[i] : 1))
  }
  u.uAxUp.value.set(...soften(sky.up, 0.32))
  u.uAxHorizon.value.set(...soften(sky.horizon, 0.4))
  u.uAxGround.value.set(...soften(sky.ground, 0.25))
  u.uAxGrade.value.set(p.exposure, p.contrast, p.saturation, 1.6 / 255)
  u.uAxTint.value.set(...p.tint)
  u.uAxFog.value.set(p.fogDensity, p.fogFalloff, theme.fogBase || 0, 0)
  u.uAxCloud.value.set(0.00055, 0, 0, p.cloudShadow)
  u.uAxWet.value.set(p.wet, p.rain, smooth(0.3, 1, p.wet), p.lamps)

  const light = new THREE.DirectionalLight(0xffffff, 1)
  light.color.setRGB(sky.sun[0], sky.sun[1], sky.sun[2], THREE.LinearSRGBColorSpace)
  light.position.set(p.sunDir[0] * 100, p.sunDir[1] * 100, p.sunDir[2] * 100)
  light.castShadow = false
  ctx.root.add(light, light.target)

  const cover = lerp(0.66, 0.34, sat(p.cloudCover))
  const cloud = { value: new THREE.Vector4(cover, lerp(0.09, 0.22, p.overcast), 0, 0) }
  const cloud2 = { value: new THREE.Vector4(p.cirrus, lerp(1, 0.4, p.overcast), 1 - p.overcast, p.stars) }
  const geometry = ctx.own(new THREE.BufferGeometry())
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
  const material = ctx.own(
    shaderMaterial(ctx, {
      vertex: VERT,
      fragment: FRAG,
      uniforms: { uCloud: cloud, uCloud2: cloud2, uUnfill: { value: 1 / fill } },
      depthWrite: false,
      depthFunc: THREE.LessEqualDepth
    })
  )
  const dome = new THREE.Mesh(geometry, material)
  dome.name = 'sky'
  dome.frustumCulled = false
  dome.matrixAutoUpdate = false
  dome.renderOrder = 900
  ctx.root.add(dome)

  let env = null
  let scene = null
  let previousEnv = null
  const show = texture => {
    env = texture
    u.uAxEnv.value = env
    u.uAxEnvGain.value = 1 / (p.envGain ?? 1)
    if (scene) scene.environment = env
  }

  const self = {
    ...sky,
    preset: p,
    light,
    dome,
    /** Builds the reflection map once the silhouette of the world is known. */
    environment(relief) {
      const options = { envHorizon: relief, envPaint: theme.envPaint }
      const full = ctx.quality.tier.env
      // a small map serves the first frames, the sharp one is painted in slices
      let first = paintEnvironment(ctx, p, sky, options, cover, Math.min(full, 256))
      let r = first.next()
      while (!r.done) r = first.next()
      show(r.value)
      if (full > 256) {
        ctx.job(
          (function* () {
            const sharp = yield* paintEnvironment(ctx, p, sky, options, cover, full)
            const old = env
            show(sharp)
            ctx.free(old)
          })(),
          2
        )
      }
    },
    attach(next) {
      scene = next
      previousEnv = scene.environment
      if (env) scene.environment = env
    },
    detach() {
      if (scene && scene.environment === env) scene.environment = previousEnv
      scene = previousEnv = null
    },
    update(time) {
      cloud.value.z = time * 0.00035
      cloud.value.w = time * 0.00018
      u.uAxCloud.value.y = time * 0.0009
      u.uAxCloud.value.z = time * 0.0005
    },
    dispose() {
      self.detach()
    }
  }
  self.attach(ctx.scene)
  return self
}

/**
 * Equirectangular radiance for image based lighting: sky, clouds, horizon relief, ground.
 * Generator that yields every few rows and finally returns the texture.
 */
function* paintEnvironment(ctx, p, sky, theme, cover, W) {
  const { THREE } = ctx
  const H = W >> 1
  const half = THREE.DataUtils.toHalfFloat
  const data = new Uint16Array(W * H * 4)
  const { r, g } = ctx.noise.fields
  const N = ctx.noise.size
  const s = p.sunDir
  const len = Math.hypot(s[0], s[2]) || 1
  const sx = (s[0] / len) * 0.03
  const sz = (s[2] / len) * 0.03
  const relief = theme.envHorizon
  const gain = p.envGain ?? 1
  const paint = theme.envPaint
  const road = p.roadAlbedo
  const slice = Math.max(4, Math.round(4096 / W))
  const field = (x, y) => sampleField(r, N, x, y) * 0.62 + sampleField(g, N, x * 2.7 + 0.31, y * 2.7 + 0.31) * 0.38
  const cosA = new Float64Array(W)
  const sinA = new Float64Array(W)
  for (let i = 0; i < W; i++) {
    const az = ((i + 0.5) / W - 0.5) * Math.PI * 2
    cosA[i] = Math.cos(az)
    sinA[i] = Math.sin(az)
  }
  const d = [0, 0, 0]
  const L = [0, 0, 0]
  const base = [0, 0, 0]
  for (let j = 0; j < H; j++) {
    // three samples equirect maps with v = asin(y) / pi + 0.5
    const el = ((j + 0.5) / H - 0.5) * Math.PI
    const y = Math.sin(el)
    const c = Math.cos(el)
    if (y < 0) {
      // verge and meadows close to the horizon, the road further down
      const fade = smooth(0, 0.35, -y)
      const near = smooth(0.05, 0.24, -y)
      for (let q = 0; q < 3; q++) base[q] = lerp(lerp(lerp(sky.ground[q], sky.horizon[q], 0.35), sky.ground[q], fade), (sky.ground[q] / p.groundAlbedo[q]) * road[q], near)
    }
    const k = 0.115 / (y + 0.14)
    const veil = smooth(0.004, 0.09, y) * 0.95
    for (let i = 0; i < W; i++) {
      d[0] = cosA[i] * c
      d[1] = y
      d[2] = sinA[i] * c
      if (y >= 0) {
        sampleSky(sky, d, L)
        const px = d[0] * k
        const pz = d[2] * k
        const a = smooth(cover, cover + 0.12, field(px, pz)) * veil
        if (a > 0) {
          const dens = Math.max(field(px + sx, pz + sz) - cover, 0) * 8
          const sd = Math.max(0, d[0] * s[0] + y * s[1] + d[2] * s[2])
          const lit = Math.exp(-dens * 1.4) * (0.55 + 0.9 * sd ** 5) * 0.155 * lerp(1, 0.4, p.overcast)
          for (let q = 0; q < 3; q++) L[q] = lerp(L[q], sky.sun[q] * lit + sky.up[q] * 1.15 + sky.horizon[q] * 0.22, a)
        }
      } else {
        L[0] = base[0]
        L[1] = base[1]
        L[2] = base[2]
      }
      if (relief) {
        const h = relief(((i + 0.5) / W - 0.5) * Math.PI * 2, y)
        if (h) for (let q = 0; q < 3; q++) L[q] = lerp(L[q], h[q], h[3])
      }
      if (paint) paint(d, L)
      const o = (j * W + i) * 4
      data[o] = half(clamp(L[0] * gain, 0, 80))
      data[o + 1] = half(clamp(L[1] * gain, 0, 80))
      data[o + 2] = half(clamp(L[2] * gain, 0, 80))
      data[o + 3] = 15360
    }
    if (j % slice === slice - 1) yield
  }
  return ctx.texture(data, W, H, {
    type: THREE.HalfFloatType,
    mipmaps: false,
    wrapT: THREE.ClampToEdgeWrapping,
    mapping: THREE.EquirectangularReflectionMapping
  })
}
