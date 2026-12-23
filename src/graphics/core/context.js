// Per view state shared by all graphics systems: supplied THREE instance, root group,
// shared uniforms, resource ownership and a time sliced job queue.
import { createQuality } from './quality.js'
import { ATLAS, glyphAtlas } from './font.js'
import { noiseTexture } from './texgen.js'

const now = () => (globalThis.performance ? performance.now() : Date.now())

export function createContext(THREE, scene, options = {}) {
  const owned = new Set()
  const root = new THREE.Group()
  root.name = 'apex-graphics'
  scene.add(root)
  const quality = options.quality?.tier ? options.quality : createQuality(options.quality)
  const jobs = []
  const v4 = (...a) => ({ value: new THREE.Vector4(...a) })
  const v3 = (...a) => ({ value: new THREE.Vector3(...a) })

  const makeTexture = (data, width, height, o = {}) => {
    const t = o.depth
      ? new THREE.DataArrayTexture(data, width, height, o.depth)
      : new THREE.DataTexture(data, width, height, o.format ?? THREE.RGBAFormat, o.type ?? THREE.UnsignedByteType)
    if (o.depth) {
      t.format = o.format ?? THREE.RGBAFormat
      t.type = o.type ?? THREE.UnsignedByteType
    }
    const wrap = o.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping
    t.wrapS = o.wrapS ?? wrap
    t.wrapT = o.wrapT ?? wrap
    t.magFilter = o.nearest ? THREE.NearestFilter : THREE.LinearFilter
    t.generateMipmaps = o.mipmaps ?? !o.nearest
    t.minFilter = o.nearest ? THREE.NearestFilter : t.generateMipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter
    t.anisotropy = o.aniso ?? 1
    if (o.srgb) t.colorSpace = THREE.SRGBColorSpace
    if (o.mapping) t.mapping = o.mapping
    t.needsUpdate = true
    return t
  }
  /** Frees buffers of instanced meshes, which belong to the object and not to its geometry. */
  const freeInstances = group => group.traverse(o => o.isInstancedMesh && o.dispose())

  const ctx = {
    THREE,
    scene,
    root,
    quality,
    disposed: false,
    shadowTaps: quality.tier.shadowTaps,
    shadowNear: quality.tier.shadowNear,
    headlights: 0,
    /** polished car parts mirror the road below them. */
    roadMirror: quality.tier.water > 0,
    /** true once lamps of the world are baked into the light strip texture. */
    strip: false,
    /** true for worlds with baked tree shadows. */
    canopy: false,
    /** description of the periodic lamps, set by createLamps. */
    rows: null,
    /** (s, lateral) => irradiance of lamps on the road, set by createLamps. */
    lampAt: null,
    /** Registers anything with dispose() for release with the view. */
    own(resource) {
      owned.add(resource)
      return resource
    },
    free(resource) {
      if (!resource) return
      owned.delete(resource)
      resource.dispose?.()
    },
    texture(data, width, height, o) {
      return ctx.own(makeTexture(data, width, height, o))
    },
    /**
     * Scope for things that live for one session only (cars, effects) while the world may be
     * used again: same interface, own root group, own resources, own jobs.
     */
    fork(name) {
      const group = new THREE.Group()
      group.name = name
      root.add(group)
      const mine = new Set()
      const started = []
      const sub = Object.create(ctx)
      sub.root = group
      sub.own = r => (mine.add(r), r)
      sub.free = r => {
        if (!r) return
        mine.delete(r)
        r.dispose?.()
      }
      sub.texture = (...a) => sub.own(makeTexture(...a))
      sub.job = (generator, priority) => {
        const entry = ctx.job(generator, priority)
        started.push(entry)
        return entry
      }
      sub.dispose = () => {
        for (const e of started) e.cancelled = true
        freeInstances(group)
        for (const r of mine) r.dispose?.()
        mine.clear()
        root.remove(group)
        group.clear()
      }
      return sub
    },
    /** Queues a generator; it is advanced within the per frame budget. */
    job(generator, priority = 0) {
      const entry = { it: generator, priority }
      jobs.push(entry)
      jobs.sort((a, b) => b.priority - a.priority)
      return entry
    },
    runJobs(budget) {
      const end = now() + budget
      while (jobs.length) {
        const entry = jobs[0]
        if (entry.cancelled || entry.it.next().done) jobs.splice(jobs.indexOf(entry), 1)
        if (now() >= end) break
      }
      return jobs.length
    },
    get pending() {
      return jobs.length
    },
    /** Brings a released context into another scene. */
    attach(next) {
      ctx.scene = next
      ctx.disposed = false
      next.add(root)
    },
    /** Frees all GPU memory but keeps the objects; three uploads them again when needed. */
    release() {
      ctx.disposed = true
      freeInstances(root)
      for (const r of owned) r.dispose?.()
      ctx.scene.remove(root)
    },
    dispose() {
      ctx.disposed = true
      jobs.length = 0
      freeInstances(root)
      for (const r of owned) r.dispose?.()
      owned.clear()
      ctx.scene.remove(root)
      root.clear()
    }
  }
  const noise = noiseTexture()
  ctx.noise = noise
  const noiseTex = ctx.texture(noise.data, noise.size, noise.size, { aniso: 2 })
  const white = ctx.texture(new Uint8Array([255]), 1, 1, { format: THREE.RedFormat, clamp: true, mipmaps: false })
  ctx.u = {
    uAxSky: { value: null },
    uAxEnv: { value: null },
    uAxEnvGain: { value: 1 },
    uAxNoise: { value: noiseTex },
    uAxGlyph: { value: ctx.texture(glyphAtlas(), ATLAS.size, ATLAS.size, { format: THREE.RedFormat, clamp: true, mipmaps: false }) },
    uAxFog: v4(0, 0.004, 0, 0),
    uAxGrade: v4(1, 1, 1, 1.5 / 255),
    uAxTint: v3(1, 1, 1),
    uAxSun: v3(0, 1, 0),
    uAxSunCol: v3(3, 3, 3),
    uAxUp: v3(0.2, 0.25, 0.35),
    uAxHorizon: v3(0.4, 0.45, 0.5),
    uAxGround: v3(0.1, 0.1, 0.08),
    uAxCloud: v4(0.0006, 0, 0, 0),
    uAxTime: { value: 0 },
    uAxWet: v4(0, 0, 0, 0),
    uAxShMap: { value: null },
    uAxShMat: { value: new THREE.Matrix4() },
    uAxShNear: { value: new THREE.Matrix4() },
    uAxShP: v4(1 / 1024, 0.03, 0, 1.4),
    uAxShA: v4(1, 0, 0, 1 / 1024),
    uAxCanopy: { value: white },
    uAxCanopyP: v4(0, 0, 0, 1),
    uAxStrip: { value: null },
    uAxStripP: v4(0, 1, 0, 0),
    uAxRowA: v4(12, 7, 1, 0.2),
    uAxRowB: v4(4, 2, 0.06, 0),
    uAxRowC: v3(0, 0, 0),
    uAxRoadA: v4(9, 8.65, 0.08, 0),
    uAxRoadC: v3(0.02, 0.02, 0.02),
    uAxRoadS: v3(0.05, 0.05, 0.05),
    uAxHeadP: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },
    uAxHeadD: { value: [new THREE.Vector4(0, 0, -1, 0.7), new THREE.Vector4(0, 0, -1, 0.7), new THREE.Vector4(0, 0, -1, 0.7)] }
  }
  return ctx
}
