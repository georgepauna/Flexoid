// A stand-in for what a game does to the surface of its figures (../glsl/surface.glsl says what is asked of it), with every function
// there is: a scorch that comes over somebody by the times of their bones, eats holes and glows at their rims; and one who is seen
// through, or has a line round them. The block is `Scorch` of view.cpp.
struct Scorch {
  vec4 how;   // seconds since it began; how fine its grain is; how much it eats, 0 to 1; how much is seen through, 0 to 1
  vec4 line;  // the colour of a line round it, and how wide that is, by half the height of the picture
};
layout(std140, set = SURFACE_SET, binding = 0) uniform Scorches { Scorch of[SURFACE_ROOM / 32]; } scorches;
#ifndef FLEX_FRAGMENT
vec4 surfaceHull(uint which, vec4 at, vec3 n) {
  vec2 way = (flex.projection * vec4(mat3(flex.view) * n, 0.0)).xy;
  at.xy += normalize(way + 1e-6) * scorches.of[which].line.w * at.w * vec2(abs(flex.projection[0][0] / flex.projection[1][1]), 1.0);
  return at;
}
#else
Scorch own;
float since, grain;
float hashed(vec3 p) { p = fract(p * 0.3183099 + 0.1) * 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec4 a = vec4(hashed(i), hashed(i + vec3(1, 0, 0)), hashed(i + vec3(0, 1, 0)), hashed(i + vec3(1, 1, 0))), b = vec4(hashed(i + vec3(0, 0, 1)), hashed(i + vec3(1, 0, 1)), hashed(i + vec3(0, 1, 1)), hashed(i + vec3(1, 1, 1)));
  vec4 c = mix(a, b, f.z);
  vec2 d = mix(c.xz, c.yw, f.x);
  return mix(d.x, d.y, f.y);
}
void surfaceBegin(uint which, vec3 place, vec3 rest, float when) {
  own = scorches.of[which];
  grain = 0.6 * noise(rest * own.how.y) + 0.4 * noise(rest * own.how.y * 2.7);
  since = own.how.x - when - (grain - 0.5) * 0.8;
}
float eaten() { return own.how.z * clamp(since * 0.5, 0.0, 1.0) - grain; }
bool surfaceCut() { return eaten() > 0.0; }
void surfaceMade(inout Surface s, vec3 n) {
  float black = smoothstep(0.0, 1.0, since);
  s.color = mix(s.color, vec3(0.012, 0.010, 0.009), black), s.rough = mix(s.rough, 0.95, black), s.metal *= 1.0 - black;
  s.light = vec3(2.4, 0.5, 0.08) * (smoothstep(0.0, 0.2, since) * (1.0 - smoothstep(0.3, 1.0, since)) + smoothstep(-0.08, 0.0, eaten()));
}
vec3 surfaceOver(vec3 light, vec3 n, inout float opaque) {
  float rim = 1.0 - abs(dot(mat3(flex.view) * n, vec3(0.0, 0.0, 1.0)));
  opaque = 1.0 - own.how.w * (1.0 - rim * 0.8);
  return light + vec3(0.3, 0.5, 0.7) * own.how.w * rim * rim;
}
vec3 surfaceLine(uint which) { return scorches.of[which].line.rgb; }
#endif
