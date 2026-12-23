// Shared pieces for effect shaders. Effects are lit and tone mapped per vertex, which keeps
// large overlapping sprites cheap on tile based mobile GPUs.
import { COMMON, HEADLIGHTS } from '../core/shaderlib.js'

const strip = (text, part) => {
  if (!text.includes(part)) throw new Error('effect shader anchor missing: ' + part)
  return text.replace(part, '')
}

/** The common light transport without its fragment stage features. */
export const VERTEX_LIGHT = strip(strip(COMMON, 'uniform float uAxTime;'), 'c += (axIGN(gl_FragCoord.xy) - 0.5) * uAxGrade.w * (0.4 + sqrt(max(l, 0.0)));')

/** Light of nearby headlights on a point in mid air. */
export const VERTEX_HEAD = /* glsl */ `
#ifdef AX_HEAD
${HEADLIGHTS}
vec3 fxHead(vec3 w) {
  float e = 0.0;
  for (int i = 0; i < AX_HEAD; i++) { vec3 l; e += axHead(i, w, l); }
  return vec3(1.0, 0.95, 0.86) * e;
}
#else
vec3 fxHead(vec3 w) { return vec3(0.0); }
#endif
`

/** Premultiplied output: alpha 0 adds light, alpha 1 covers. */
export const BLEND = { transparent: true, depthWrite: false, premultipliedAlpha: true }
