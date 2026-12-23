// Showroom for menu and garage: soft box lighting, polished floor with a true mirror image
// of the car, light ring and a softly defocused hall. No sky, no road.
import { smooth } from '../core/math.js'
import { GLYPH_GLSL, glyphIndex } from '../core/font.js'
import { shaderMaterial } from '../core/shaderlib.js'

const box = (x, c, h, s) => smooth(h + s, h - s, Math.abs(x - c))

/** Radiance of the hall for direction d, shared by reflections and the blurred backdrop. */
function hall(d, L) {
  const [x, y, z] = d
  const az = Math.atan2(x, -z)
  const el = Math.asin(Math.max(-1, Math.min(1, y)))
  // walls fall off towards ceiling and floor
  const wall = Math.exp(-((el / 0.42) ** 2))
  L[0] = 0.012 + wall * 0.05
  L[1] = 0.013 + wall * 0.055
  L[2] = 0.017 + wall * 0.072
  const add = (k, r, g, b) => {
    L[0] += k * r
    L[1] += k * g
    L[2] += k * b
  }
  if (y > 0.05) {
    // overhead soft box built from six panels
    const u = x / y
    const v = z / y
    let k = box(u, 0, 0.62, 0.05) * box(v, 0, 1.55, 0.08)
    k *= 1 - 0.75 * box(((v + 9) % 1.05) - 0.525, 0, 0.018, 0.02) * 1
    add(k, 5.6, 5.75, 6.0)
    // long side strips
    for (const s of [-1, 1]) add(box(u * s, 1.95, 0.16, 0.05) * box(v, 0, 3.0, 0.3), 5.0, 5.1, 5.4)
  }
  // vertical light blades around the hall, every fourth in signal red
  const n = 20
  const q = ((az / (Math.PI * 2)) * n + n) % 1
  const id = Math.floor(((az / (Math.PI * 2)) * n + n) % n)
  const blade = box(q, 0.5, 0.045, 0.02) * box(el, 0.13, 0.16, 0.02)
  if (id % 4 === 1) add(blade, 2.6, 0.06, 0.05)
  else add(blade * (id % 2 ? 0.55 : 0.9), 1.5, 1.6, 1.8)
  // halo on the wall behind the blades and a thin horizon line
  add(box(q, 0.5, 0.25, 0.25) * box(el, 0.12, 0.2, 0.18), id % 4 === 1 ? 0.12 : 0.05, id % 4 === 1 ? 0.004 : 0.055, id % 4 === 1 ? 0.004 : 0.07)
  if (y < 0) {
    const f = smooth(0, 0.35, -y)
    L[0] = L[0] * (1 - f) + 0.03 * f
    L[1] = L[1] * (1 - f) + 0.032 * f
    L[2] = L[2] * (1 - f) + 0.038 * f
  }
}

export const studio = {
  id: 'studio',
  studio: true,
  lighting: {
    base: { exposure: 1, contrast: 1.05, saturation: 1.05, fogDensity: 0, cloudShadow: 0, headlights: 0.35, lamps: 1, shadow: 0.75 },
    clear: {},
    any: { exposure: 1, contrast: 1.05, saturation: 1.05, tint: [1, 1, 1], sunElevation: 62, sunAzimuth: 28, sunScale: 1, fogDensity: 0, cloudShadow: 0, cloudCover: 0, overcast: 0, night: 0, stars: 0, headlights: 0.35, shadow: 0.75 }
  },
  hall,
  build({ ctx, sky }) {
    const { THREE } = ctx
    const group = new THREE.Group()
    group.name = 'studio'
    ctx.root.add(group)
    const glyphs = [...'APEX'].map(glyphIndex)
    const floor = new THREE.Mesh(
      ctx.own(new THREE.CircleGeometry(34, 72).rotateX(-Math.PI / 2)),
      ctx.own(
        shaderMaterial(ctx, {
          shadow: true,
          vertex: 'void main() { vec4 w = modelMatrix * vec4(position, 1.0); vAxW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
          fragment: /* glsl */ `
${GLYPH_GLSL}
void main() {
  vec2 p = vAxW.xz;
  float r = length(p);
  vec4 a = texture2D(uAxNoise, p * 0.071);
  vec4 b = texture2D(uAxNoise, p * 0.53);
  float grain = 0.75 + a.r * 0.35 + (b.a - 0.5) * 0.10;
  vec3 albedo = vec3(0.05, 0.052, 0.058) * grain;
  // pool of light below the soft box
  float pool = 1.0 / pow(1.0 + dot(p * vec2(0.17, 0.12), p * vec2(0.17, 0.12)), 2.0);
  float s = axShadow(vAxW, vec3(0.0, 1.0, 0.0));
  vec3 c = albedo * (pool * vec3(3.1, 3.2, 3.4) * mix(0.55, 1.0, s) + 0.07);
  // lettering painted onto the floor ahead of and behind the car
  vec2 q = p.y < 0.0 ? vec2(-p.x, -p.y) : p;
  q = (q - vec2(-2.62, 4.75)) / vec2(1.32, 1.0);
  int gi = int(floor(q.x));
  if (gi >= 0 && gi < 4 && abs(p.y) > 3.0) {
    int gl = gi == 0 ? ${glyphs[0]} : gi == 1 ? ${glyphs[1]} : gi == 2 ? ${glyphs[2]} : ${glyphs[3]};
    c += axGlyph(gl, vec2((fract(q.x) - 0.5) * 1.32 + 0.333, 1.0 - q.y), 0.42) * vec3(0.05) * (0.5 + a.g) * pool * 2.4;
  }
  // inlaid light ring with ticks
  float w = max(fwidth(r), 0.001);
  float ring = clamp((0.018 - abs(r - 3.45)) / w + 0.5, 0.0, 1.0);
  float an = atan(p.y, p.x) / 6.2831853;
  float tick = clamp((0.05 - abs(r - 3.62)) / w + 0.5, 0.0, 1.0) * step(0.9, abs(fract(an * 72.0) - 0.5) * 2.0);
  vec3 hot = vec3(1.0, 0.07, 0.05);
  c += hot * (ring * 2.2 + exp(-abs(r - 3.45) * 9.0) * 0.11) + vec3(0.35) * tick * 0.5;
  // Fresnel weighted transparency reveals the mirrored car below the floor
  vec3 v = normalize(cameraPosition - vAxW);
  float f = 0.055 + 0.8 * pow(1.0 - clamp(v.y, 0.0, 1.0), 4.0);
  f *= 0.72 + a.b * 0.4;
  float fade = smoothstep(30.0, 15.0, r);
  gl_FragColor = vec4(axTone(c) , 1.0);
  #include <colorspace_fragment>
  gl_FragColor.a = mix(1.0, 1.0 - f, fade);
}`,
          transparent: true
        })
      )
    )
    floor.renderOrder = -5
    group.add(floor)
    // blurred hall, sampled from the reflection map itself
    const dome = new THREE.Mesh(
      ctx.own(new THREE.SphereGeometry(60, 32, 16)),
      ctx.own(
        shaderMaterial(ctx, {
          uniforms: { uHall: { value: sky.env } },
          vertex: 'varying vec3 vD; void main() { vD = position; vec4 w = modelMatrix * vec4(position, 1.0); vAxW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; axFar(); }',
          fragment: /* glsl */ `
varying vec3 vD;
uniform sampler2D uHall;
void main() {
  // parallax corrected lookup: the wall stands 26 m away from the centre
  vec3 d = normalize(vAxW - cameraPosition);
  vec3 o = vec3(cameraPosition.x, 0.0, cameraPosition.z);
  float b = dot(o.xz, d.xz), k = dot(d.xz, d.xz);
  float t = (-b + sqrt(max(b * b - k * (dot(o.xz, o.xz) - 676.0), 0.0))) / max(k, 1e-4);
  vec3 h = cameraPosition + d * t;
  vec3 q = normalize(vec3(h.x, max(h.y, 0.0) * 1.05, h.z));
  if (h.y > 24.0) q = d;
  vec2 uv = vec2(atan(q.z, q.x) * 0.15915494 + 0.5, asin(clamp(q.y, -1.0, 1.0)) * 0.31830989 + 0.5);
  vec3 c = textureLod(uHall, uv, 0.0).rgb * 0.34;
  c *= 0.9 + 0.2 * texture2D(uAxNoise, uv * vec2(3.0, 1.0)).r;
  gl_FragColor = vec4(axTone(c), 1.0);
  #include <colorspace_fragment>
}`,
          side: THREE.BackSide,
          depthWrite: false
        })
      )
    )
    dome.renderOrder = -10
    group.add(dome)

    // mirror images of all cars, sharing geometry and materials
    const mirror = new THREE.Group()
    mirror.scale.y = -1
    group.add(mirror)
    const twins = new Map()
    return {
      surface: { dirt: 0, roughness: 0 },
      visibility: () => [1, 1],
      ground: () => 0,
      after(fleet) {
        for (const [car, twin] of twins) {
          if (!fleet.order.includes(car)) {
            mirror.remove(twin)
            twins.delete(car)
          }
        }
        for (const car of fleet.order) {
          let twin = twins.get(car)
          if (!twin) {
            twin = new THREE.Group()
            twin.matrixAutoUpdate = false
            for (const m of car.chassis.children) {
              const t = new THREE.Mesh(m.geometry, m.material)
              t.renderOrder = m.renderOrder ? -6 : -7
              t.userData.source = m
              twin.add(t)
            }
            twins.set(car, twin)
            mirror.add(twin)
          }
          twin.matrix.copy(car.chassis.matrixWorld)
          twin.matrixWorldNeedsUpdate = true
          twin.visible = car.root.position.y < 0.5
          for (const t of twin.children) {
            const m = t.userData.source
            t.geometry = m.geometry
            t.material = m.material
            t.visible = m.visible
          }
        }
      }
    }
  }
}
