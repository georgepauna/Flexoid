// What is inside a triangle of the faceted look, from its one number (native/src/facet/paint.h): a slow change of lightness
// from one side to the other, soft blots with fine short dabs in them, and along one side a thin line, as of a crease in paper.
// The numbers and the sums are those of src/facet/paint.ts.
#ifndef FLEX_FRAGMENT
layout(location = 4) out vec3 outOn;
layout(location = 5) flat out vec4 outAlong;
layout(location = 6) flat out vec4 outAcross;
layout(location = 7) flat out vec4 outBrush;
layout(location = 8) flat out vec3 outSlope;
/** `p` and `n`: where a corner is on the figure as it was modelled, and which way its triangle faces there. */
void painted(float told, vec3 p, vec3 n) {
  float w = floor(told * 65535.0 + 0.5), much = floor(w / 16384.0), size = floor(w / 512.0) - much * 32.0, a = mod(w, 512.0) * (6.2831853 / 512.0);
  vec3 t = normalize(abs(n.y) > 0.9 ? vec3(0.0, -n.z, n.y) : vec3(n.z, 0.0, -n.x)), r = fract(w * vec3(0.61803, 0.41421, 0.73205));
  t = cos(a) * t + sin(a) * cross(n, t);
  vec3 b = cross(n, t);
  size = 0.004 * pow(1.17, size + 0.5);
  outOn = p, outAlong = vec4(t, -dot(t, p)), outAcross = vec4(b, -dot(b, p));
  outBrush = vec4(cos(r.x * 6.2832), sin(r.x * 6.2832), size, much < 0.5 ? 0.0 : much < 1.5 ? 0.5 : much < 2.5 ? 0.75 : 1.0);
  outSlope = vec3(vec2(cos(r.y * 6.2832), sin(r.y * 6.2832)) * (0.6 + 0.8 * r.z), r.z < 0.4 ? 1.0 : r.z < 0.62 ? -1.0 : 0.0);
}
#else
layout(location = 4) in vec3 inOn;
layout(location = 5) flat in vec4 inAlong;
layout(location = 6) flat in vec4 inAcross;
layout(location = 7) flat in vec4 inBrush;
layout(location = 8) flat in vec3 inSlope;
float dry(vec2 p) {
  vec2 i = floor(p), q = p - i;
  q = q * q * (3.0 - 2.0 * q);
  vec4 h = fract((vec4(i.x, i.x + 1.0, i.x, i.x + 1.0) * 0.1031 + 7.13) * (vec4(i.y, i.y, i.y + 1.0, i.y + 1.0) * 0.1131 + 3.71));
  h = fract(h * (h + 33.33) * 17.17);
  return mix(mix(h.x, h.y, q.x), mix(h.z, h.w, q.x), q.y) - 0.5;
}
/** What the light a pixel gives back is multiplied by. The dabs go before they are finer than two pixels; a triangle twenty pixels broad has half of it, and one of less than sixteen none. */
float paint() {
  vec2 q = vec2(dot(inAlong, vec4(inOn, 1.0)), dot(inAcross, vec4(inOn, 1.0)));
  float pixel = max(length(dFdx(q)), length(dFdy(q))), size = inBrush.z, much = inBrush.w * (1.0 - smoothstep(0.036, 0.064, pixel / size));
  if (much <= 0.0) return 1.0;
  float broad = max(0.0017, size * 0.025);
  vec2 r = vec2(dot(q, inBrush.xy), dot(q, vec2(-inBrush.y, inBrush.x))) / broad;
  float blot = dry(r * vec2(0.21, 0.13) + 50.0), dab = dry(vec2(r.x + 1.5 * blot, r.y * 0.45) + 90.0) * (1.0 + 1.6 * blot) * (1.0 - smoothstep(0.6, 1.3, pixel / broad));
  float line = inSlope.z * (1.0 - smoothstep(0.0, max(0.0022, 1.6 * pixel), q.y));
  return 1.0 + much * (0.44 * dot(q / size - vec2(0.5, 0.29), inSlope.xy) + 0.35 * blot + 0.5 * dab + 0.7 * line);
}
#endif
