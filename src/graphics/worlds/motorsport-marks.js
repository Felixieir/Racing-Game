// Paint and rubber that only a race track has: the full grid, skid marks, and for a drag strip
// two polished lanes with burnout box, staging lines, distance and finish marks.
export function roadMarks(ctx, P) {
  const strip = P.kind === 'strip'
  const closed = P.stage.closed
  return {
    uniforms: { uMarks: { value: new ctx.THREE.Vector4(P.stage.line, P.end, P.stage.length, P.stage.half) } },
    glsl: /* glsl */ `
uniform vec4 uMarks; // start line, finish, length, half width
float msChecker(float s, float x, float fs, float fx) {
  vec2 q = vec2(s, x) / 0.65;
  return mix(mod(floor(q.x) + floor(q.y), 2.0), 0.5, smoothstep(0.4, 1.3, max(fs, fx) / 0.65));
}
void roadMarks(float s, float x, float fs, float fx, vec4 mid, inout vec3 albedo, inout float rough, inout vec3 ink, inout float paint) {
  float inside = step(abs(x), uMarks.w - 0.4);
  ${
    strip
      ? /* glsl */ `
  float d = s - uMarks.x;
  float run = uMarks.y - uMarks.x;
  // rubber laid down by thousands of starts, thinner with the distance
  float lane = abs(abs(x) - 2.0);
  float groove = 1.0 - smoothstep(0.62, 1.15, lane + (mid.r - 0.5) * 0.35);
  float lay = smoothstep(-30.0, -18.0, d) * mix(1.0, 0.32, smoothstep(20.0, run, d)) * mix(1.0, 0.45, smoothstep(run, run + 120.0, d));
  albedo = mix(albedo, vec3(0.017, 0.017, 0.019) * (0.8 + mid.g * 0.5), groove * lay * 0.88);
  rough = mix(rough, 0.56, groove * lay);
  // single tyre tracks swing out of the burnout box
  float sw = sin(d * 0.13) * 0.05 * smoothstep(0.0, 30.0, d) * (1.0 - smoothstep(60.0, 140.0, d));
  float track = 1.0 - smoothstep(0.13, 0.13 + max(fx, 0.03), abs(lane - 0.74 + sw * sign(x)));
  float burn = smoothstep(-24.0, -20.0, d) * (1.0 - smoothstep(26.0, 90.0, d));
  albedo = mix(albedo, vec3(0.009), track * burn * 0.8);
  rough = mix(rough, 0.45, track * burn);
  // water box
  float box_ = band(d + 26.0, 7.0, fs) * step(0.4, abs(x)) * inside;
  albedo *= 1.0 - box_ * 0.35;
  rough = mix(rough, 0.3, box_ * 0.6);
  float on = step(-34.0, d) * step(d, run + 90.0);
  float c = band(x, 0.16, fx) * on;
  vec3 col = vec3(0.72);
  // start: solid line, staging boxes in yellow
  float line = band(d, 0.22, fs) * inside;
  float stage_ = max(band(d + 1.5, 0.1, fs), band(d + 4.6, 0.1, fs)) * inside * step(lane, 1.7);
  float side_ = band(abs(lane - 1.7), 0.1, fx) * step(-4.6, d) * step(d, 0.0) * inside;
  col = mix(col, vec3(0.62, 0.36, 0.015), step(0.01, max(stage_, side_)) * (1.0 - line));
  c = max(c, max(line, max(stage_, side_)));
  // eighth and quarter mile
  c = max(c, max(band(d - 18.3, 0.2, fs), max(band(d - 201.2, 0.3, fs), band(d - 402.3, 0.3, fs))) * inside * dashes(x, 0.5, 1.0, fx) * step(d, run - 4.0));
  // braking zone: arrows of blue bars
  float bz = step(run + 24.0, d) * step(d, run + 84.0) * band(fract((d - abs(x) * 0.9) / 10.0) * 10.0 - 1.0, 1.2, fs) * inside;
  col = mix(col, vec3(0.03, 0.12, 0.42), step(0.01, bz));
  c = max(c, bz * 0.85);
  float fin = band(s - uMarks.y, 2.6, fs) * inside;
  if (fin > 0.0) { col = mix(vec3(0.02), vec3(0.72), msChecker(s - uMarks.y + 1.3, x, fs, fx)); c = fin; }
  ink = mix(ink, col, step(0.001, c));
  paint = max(paint, c);`
      : /* glsl */ `
  // pairs of black lines where somebody locked the wheels
  vec2 cell = vec2(floor(s / 34.0), 0.0);
  vec4 h = texture2D(uAxNoise, (cell * vec2(5.0, 1.0) + 3.5) / 256.0);
  float from = h.r * 10.0;
  float q = s - cell.x * 34.0 - from;
  float len = 9.0 + h.g * 14.0;
  float x0 = (h.b - 0.5) * uMarks.w * 1.1 + q * (h.r - 0.5) * 0.09;
  float skid = 1.0 - smoothstep(0.09, 0.12 + fx, abs(abs(x - x0) - 0.76));
  skid *= smoothstep(0.0, 1.5, q) * smoothstep(len, len * 0.55, q) * step(0.42, h.a) * (0.45 + 0.55 * mid.g);
  albedo = mix(albedo, vec3(0.016), skid * 0.62);
  rough = mix(rough, 0.72, skid);
  ${
    closed
      ? /* glsl */ `
  // rows four to ten of the grid
  float ds = s - uMarks.z;
  if (ds < -23.4 && ds > -74.0) {
    float g = mod(-ds - 2.65, 7.0);
    float sd = abs(abs(x) - 2.0);
    float c = max(band(g - 0.1, 0.2, fs) * step(sd, 1.15), band(sd - 1.1, 0.11, fx) * step(g, 1.7));
    ink = mix(ink, vec3(0.72), step(0.01, c));
    paint = max(paint, c);
  }`
      : /* glsl */ `
  float fin = band(s - uMarks.y, 2.6, fs) * inside;
  if (fin > 0.0) {
    ink = mix(vec3(0.02), vec3(0.72), msChecker(s - uMarks.y + 1.3, x, fs, fx));
    paint = max(paint, fin);
  }`
  }`
  }
}
`
  }
}
