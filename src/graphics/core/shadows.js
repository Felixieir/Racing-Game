// Self contained sun shadow map around the player. It renders light weight casters into an
// own target from the scene's onBeforeRender hook, so the renderer configuration is not
// changed and no built in shadow maps are required.
export function createShadows(ctx) {
  const { THREE, scene, u } = ctx
  const size = ctx.quality.tier.shadowSize
  const range = ctx.quality.tier.shadowRange
  const casters = new THREE.Scene()
  casters.name = 'apex-shadow-casters'
  const cam = new THREE.OrthographicCamera(-range, range, range, -range, 1, 400)
  casters.add(cam)
  const depth = new THREE.DepthTexture(size, size, THREE.UnsignedIntType)
  depth.compareFunction = THREE.LessEqualCompare
  depth.minFilter = depth.magFilter = THREE.LinearFilter
  const target = new THREE.WebGLRenderTarget(size, size, {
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
  const right = new THREE.Vector3()
  const up = new THREE.Vector3()
  const back = new THREE.Vector3()
  const focus = new THREE.Vector3()
  const saved = new THREE.Vector4()
  let pending = false
  let enabled = true
  const previous = scene.onBeforeRender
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
    renderer.setRenderTarget(target)
    renderer.getScissor(saved)
    renderer.clear(true, true, false)
    renderer.render(casters, cam)
    renderer.setRenderTarget(oldTarget, oldFace, oldMip)
    renderer.autoClear = oldAuto
    renderer.xr.enabled = oldXr
    renderer.shadowMap.autoUpdate = oldShadow
  }
  scene.onBeforeRender = hook
  u.uAxShMap.value = depth
  u.uAxShP.value.set(1 / size, (range / size) * 2.4, 0, 1.25)

  return {
    casters,
    material,
    range,
    /** strength 0 switches the pass off entirely. */
    setStrength(v) {
      u.uAxShP.value.z = v
      enabled = v > 0
    },
    /** Centres the map around a world position, snapped to whole texels to avoid shimmer. */
    update(x, y, z) {
      if (!enabled) return
      const s = u.uAxSun.value
      back.copy(s).normalize()
      right.set(0, 1, 0).cross(back)
      if (right.lengthSq() < 1e-6) right.set(1, 0, 0)
      right.normalize()
      up.crossVectors(back, right)
      const texel = (range * 2) / size
      focus.set(x, y, z)
      const a = Math.round(focus.dot(right) / texel) * texel
      const b = Math.round(focus.dot(up) / texel) * texel
      const c = focus.dot(back)
      focus.set(0, 0, 0).addScaledVector(right, a).addScaledVector(up, b).addScaledVector(back, c)
      cam.position.copy(focus).addScaledVector(back, 200)
      cam.up.copy(up)
      cam.lookAt(focus)
      cam.updateMatrixWorld(true)
      cam.updateProjectionMatrix()
      u.uAxShMat.value.multiplyMatrices(bias, cam.projectionMatrix).multiply(cam.matrixWorldInverse)
      pending = true
    },
    dispose() {
      if (scene.onBeforeRender === hook) scene.onBeforeRender = previous
      casters.clear()
    }
  }
}
