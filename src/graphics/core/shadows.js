// Self contained sun shadows around the player: one wide map plus a sharp close up map in
// the same atlas. Light weight casters are rendered from the scene's onBeforeRender hook
// into an own target, so the renderer configuration stays as it is and no built in shadow
// maps are required.
export function createShadows(ctx) {
  const { THREE, u } = ctx
  const size = ctx.quality.tier.shadowSize
  const range = ctx.quality.tier.shadowRange
  const near = ctx.shadowNear ? size >> 1 : 0
  const nearRange = 7.5
  const width = size + near
  const casters = new THREE.Scene()
  casters.name = 'apex-shadow-casters'
  const depth = new THREE.DepthTexture(width, size, THREE.UnsignedIntType)
  depth.compareFunction = THREE.LessEqualCompare
  depth.minFilter = depth.magFilter = THREE.LinearFilter
  const target = new THREE.WebGLRenderTarget(width, size, {
    format: THREE.RedFormat,
    type: THREE.UnsignedByteType,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    generateMipmaps: false,
    depthTexture: depth
  })
  ctx.own(target)
  ctx.own(depth)
  const material = ctx.own(
    new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.6, polygonOffsetUnits: 3 })
  )
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
  const cascades = [{ cam: new THREE.OrthographicCamera(-range, range, range, -range, 1, 400), range, size, x: 0, matrix: u.uAxShMat.value }]
  if (near) cascades.push({ cam: new THREE.OrthographicCamera(-nearRange, nearRange, nearRange, -nearRange, 1, 400), range: nearRange, size: near, x: size, matrix: u.uAxShNear.value })
  // objects on layer 1 are too large for the close up and only rendered into the wide map
  cascades[0].cam.layers.enable(1)
  for (const c of cascades) casters.add(c.cam)
  const right = new THREE.Vector3()
  const up = new THREE.Vector3()
  const back = new THREE.Vector3()
  const focus = new THREE.Vector3()
  let pending = false
  let enabled = true
  let scene = null
  let previous = null
  const hook = function (renderer, s, camera, rt) {
    previous?.call(this, renderer, s, camera, rt)
    if (!pending || !enabled || ctx.disposed) return
    pending = false
    const oldTarget = renderer.getRenderTarget()
    const oldFace = renderer.getActiveCubeFace()
    const oldMip = renderer.getActiveMipmapLevel()
    const oldAuto = renderer.autoClear
    const oldXr = renderer.xr.enabled
    const oldShadow = renderer.shadowMap.autoUpdate
    renderer.xr.enabled = false
    renderer.shadowMap.autoUpdate = false
    renderer.autoClear = false
    target.scissorTest = true
    for (const c of cascades) {
      target.viewport.set(c.x, 0, c.size, c.size)
      target.scissor.set(c.x, 0, c.size, c.size)
      renderer.setRenderTarget(target)
      renderer.clear(true, true, false)
      renderer.render(casters, c.cam)
    }
    renderer.setRenderTarget(oldTarget, oldFace, oldMip)
    renderer.autoClear = oldAuto
    renderer.xr.enabled = oldXr
    renderer.shadowMap.autoUpdate = oldShadow
  }
  u.uAxShMap.value = depth
  u.uAxShP.value.set(1 / width, (range / size) * 2.4, 0, 1.25)
  u.uAxShA.value.set(size / width, near / width, near / size, 1 / size)

  const shadows = {
    casters,
    material,
    range,
    /** strength 0 switches the pass off entirely. */
    setStrength(v) {
      u.uAxShP.value.z = v
      enabled = v > 0
    },
    /**
     * Centres the maps around a world position, snapped to whole texels to avoid shimmer.
     * ax, az shift the wide map towards the viewing direction.
     */
    update(x, y, z, ax = 0, az = 0) {
      if (!enabled) return
      back.copy(u.uAxSun.value).normalize()
      right.set(0, 1, 0).cross(back)
      if (right.lengthSq() < 1e-6) right.set(1, 0, 0)
      right.normalize()
      up.crossVectors(back, right)
      for (const c of cascades) {
        const texel = (c.range * 2) / c.size
        if (c.x) focus.set(x, y, z)
        else focus.set(x + ax, y, z + az)
        const a = Math.round(focus.dot(right) / texel) * texel
        const b = Math.round(focus.dot(up) / texel) * texel
        const d = focus.dot(back)
        focus.set(0, 0, 0).addScaledVector(right, a).addScaledVector(up, b).addScaledVector(back, d)
        c.cam.position.copy(focus).addScaledVector(back, 200)
        c.cam.up.copy(up)
        c.cam.lookAt(focus)
        c.cam.updateMatrixWorld(true)
        c.matrix.multiplyMatrices(bias, c.cam.projectionMatrix).multiply(c.cam.matrixWorldInverse)
      }
      pending = true
    },
    attach(next) {
      scene = next
      previous = scene.onBeforeRender
      scene.onBeforeRender = hook
    },
    detach() {
      if (scene?.onBeforeRender === hook) scene.onBeforeRender = previous
      scene = previous = null
      pending = false
    },
    dispose() {
      shadows.detach()
      casters.clear()
    }
  }
  shadows.attach(ctx.scene)
  return shadows
}
