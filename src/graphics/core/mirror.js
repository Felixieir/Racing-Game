// What polished parts of a car see of the road: the lower half of a body reflects asphalt,
// edge lines and the shade of the car itself. Evaluated analytically, no extra pass.

export const ROAD = /* glsl */ `
uniform vec4 uCarRow; // course position of the car: s, lateral, ground height, share of lamp light
uniform vec4 uCarDir; // forward xz, position xz
uniform vec4 uAxRoadA; // half width, distance of the edge line from the centre, half width of a line, strength
uniform vec3 uAxRoadC; // radiance of the road under the open sky
uniform vec3 uAxRoadS; // additional radiance in sunlight
// course coordinates: x across, y above the road, z along
vec3 axRowLocal(vec3 w) {
  vec2 d = w.xz - uCarDir.zw;
  return vec3(uCarRow.y + dot(d, vec2(-uCarDir.y, uCarDir.x)), w.y - uCarRow.z, uCarRow.x + dot(d, uCarDir.xy));
}
// colour and coverage of the road seen from q along the world direction r, p: point on the road
vec4 axRoadMirror(vec3 q, vec3 r, float rough, float sun, out vec2 p) {
  p = vec2(0.0);
  float down = -r.y;
  if (down < 0.012 || uAxRoadA.w <= 0.0) return vec4(0.0);
  float t = max(q.y, 0.0) / down;
  p = vec2(q.x + dot(r.xz, vec2(-uCarDir.y, uCarDir.x)) * t, q.z + dot(r.xz, uCarDir.xy) * t);
  float soft = 0.015 + t * (0.012 + rough * 0.8);
  float on = smoothstep(uAxRoadA.x + soft + 0.2, uAxRoadA.x - soft, abs(p.x)) * smoothstep(0.012, 0.05, down);
  vec3 c = mix(uAxRoadC + uAxRoadS * sun, uAxHorizon, uAxWet.x * 0.3 * (1.0 - down));
  float l = smoothstep(uAxRoadA.z + soft, max(uAxRoadA.z - soft, 0.0), abs(abs(p.x) - uAxRoadA.y));
  c *= 1.0 + 4.5 * l * uAxRoadA.z / (uAxRoadA.z + soft * 0.5);
  // the car keeps light away from the ground next to it
  vec2 e = max(abs(p - uCarRow.yx) - vec2(0.75, 1.9), 0.0);
  c *= 1.0 - 0.8 * exp(-length(e) * 1.6);
  return vec4(c, on * uAxRoadA.w);
}
`
