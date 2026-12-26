#version 450
#extension GL_GOOGLE_include_directive : require
#define FLEX_FRAGMENT
#include "../flex/flex_frame.glsl"
// Everything of a figure: GLASS for what is seen through, INK where the picture has a second one.
/** What a surface is known by beside its colour: 0 nothing, 1 what shines and what glows (level 0), 2 its relief and its roughness (a real surface). */
layout(constant_id = 10) const int KNOWN = 0;
/** How paint takes the light (src/cel.ts): 0 as anything does, 1 in two soft steps, 2 with one hard edge. */
layout(constant_id = 11) const int PAINT = 0;
/** Whether what is matte mirrors a little of the sky all the same. */
layout(constant_id = 12) const bool SHEEN = true;
/** How many samples the pixels of the picture have. */
layout(constant_id = 13) const int SAMPLES = 4;
layout(set = 2, binding = 0) uniform mediump sampler2D atlas;
layout(set = 2, binding = 1) uniform mediump sampler2D madeOf;
layout(set = 2, binding = 2) uniform mediump sampler2D glowOf;
layout(set = 2, binding = 3) uniform mediump sampler2D reliefOf;
layout(location = 0) in vec3 inAt;
// (these two are brought to the middle of what the triangle covers by `covered`: `centroid` does that too, and costs a card that draws in tiles more than a millisecond a picture)
layout(location = 1) in vec3 inNormal;
layout(location = 2) in vec4 inTint;
vec4 tint; // (`inTint`, so brought)
layout(location = 3) in vec2 inLaid;
layout(location = 4) flat in uvec2 inWhat;
layout(location = 5) in vec2 inOpen;
layout(location = 0) out vec4 outColor;
#ifdef INK
layout(location = 1) out vec4 outInk;
#endif

#ifdef SURFACE
#include "surface.glsl"
layout(location = 6) in vec4 inMade;
layout(location = 7) flat in uvec2 inWorn;
#define SEEN(much) (much) * opaque
#else
#define SEEN(much) much
#endif

/** The light a face gives back off its surface: of the sun, and of the sky as it lies about the way it mirrors; and how much of either is then left for what is under the surface. (Flexitect's, so that both shine alike.) */
vec3 gloss(vec3 n, vec3 eye, vec3 f0, float rough, vec3 sun, float open, out vec2 left) {
  float a = rough * rough, a2 = a * a, nv = clamp(dot(n, eye), 1e-3, 1.0), nl = max(dot(n, flex.sunTo.xyz), 0.0);
  vec3 h = normalize(flex.sunTo.xyz + eye);
  float nh = max(dot(n, h), 0.0), vh = max(dot(eye, h), 0.0), d = nh * nh * (a2 - 1.0) + 1.0;
  float spread = a2 / (3.14159265 * d * d), hidden = 0.5 / max(nl * sqrt(a2 + (1.0 - a2) * nv * nv) + nv * sqrt(a2 + (1.0 - a2) * nl * nl), 1e-4), edge = exp2((-5.55473 * vh - 6.98316) * vh);
  // (how much a surface that mirrors all gives back at the first throw, and how much of that it owes to being seen from its edge: a formula laid through the table that three.js reads)
  float all = clamp(1.0 - rough * (0.074 - 0.07 * rough + nv * (rough * (1.042 + 0.222 * rough) - 0.298)) / (0.009 + nv + 0.383 * rough), 0.05, 1.0);
  float rim = min(exp2(0.523 + rough * (1.287 * rough - 6.656) + nv * (rough * (18.283 - 17.771 * rough) - 6.66 - 8.822 * nv)), all);
  // (what is thrown from one grain of a surface to another comes out of it too, with more of the surface's colour)
  vec3 once = f0 * (all - rim) + rim, mean = f0 + (1.0 - f0) * 0.047619, more = once * mean * (1.0 - all) / (1.0 - (1.0 - all) * mean);
  left = vec2(0.96 - 0.96 * edge, 1.0 - (0.04 * (all - rim) + rim) * (1.0 + 0.0857 * (1.0 - all)));
  vec3 spec = sun * nl * spread * hidden * (f0 + (1.0 - f0) * edge) * (1.0 + f0 * (1.0 / all - 1.0));
  if (PAINT == 1) spec = min(spec, vec3(0.12) + 0.25 * tint.rgb);
  if (PAINT == 2) spec = 0.5 * smoothstep(0.25, 0.32, spec);
  return spec + open * (flexSky(reflect(-eye, n)) * once + flexSky(n) * more);
}
/** How much of a lamp's light is painted on a face that lies so to it (`x`, a cosine). */
vec3 taken(float x) {
  if (PAINT == 0) return vec3(max(x, 0.0));
  if (PAINT == 2) { float w = max(0.012, 0.7 * fwidth(x)); return vec3(0.92 * smoothstep(0.24 - w, 0.24 + w, x)); }
  float a = smoothstep(-0.12, 0.3, x), b = smoothstep(0.42, 0.82, x), lit = 0.62 * a + 0.4 * b, turn = a * (1.0 - a) * 4.0;
  return vec3(lit + 0.1 * turn, lit + 0.02 * turn, lit - 0.03 * turn);
}
/** The lamps of the frame that reach the figure. (How one falls off and wavers is as in Flexitect, so that a face is as light as the wall beside it.) */
vec3 lampsNear(vec3 at, vec3 n, uint which) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    uint k = which >> i * 8 & 255u;
    if (k == 255u) break;
    FlexLamp l = flexLamps.lamp[k];
    vec3 to = l.at.xyz - at;
    float d = length(to), reach = abs(l.at.w), q = min(d / reach, 1.0), ph = dot(l.at.xyz, vec3(3.1, 5.7, 4.3)), t = flex.eye.w;
    float waver = 1.0 - l.light.w * (0.5 + 0.28 * sin(t * 7.3 + ph) + 0.2 * sin(t * 13.1 + ph * 2.3) + 0.14 * sin(t * 3.7 + ph * 0.7));
    q = 1.0 - q * q;
    sum += l.light.rgb * waver * max(dot(n, to / max(d, 0.001)) * 0.86 + 0.14, 0.0) / (0.32 + d * d * 0.55) * q * q;
  }
  return sum;
}

/**
 * From the middle of the pixel to the middle of those of its samples that the triangle covers, in pixels: nothing within a triangle. At its
 * edge the pixel's own middle can lie outside, and what the corners say goes on past them there: a hollow painted dark at one
 * corner and light at the next has bright specks along it.
 */
vec2 covered() {
  uvec4 a = uvec4(gl_SampleMaskIn[0]);
  vec4 s = vec4(a >> uvec4(0, 1, 2, 3) & 1u);
  if (SAMPLES == 4) return vec2(dot(s, vec4(-0.125, 0.375, -0.375, 0.125)), dot(s, vec4(-0.375, -0.125, 0.125, 0.375))) / max(dot(s, vec4(1.0)), 1.0);
  if (SAMPLES == 2) return vec2(0.25 * (s.x - s.y) / max(s.x + s.y, 1.0));
  if (SAMPLES != 8) return vec2(0.0);
  vec4 t = vec4(a >> uvec4(4, 5, 6, 7) & 1u);
  return vec2(dot(s, vec4(0.0625, -0.0625, 0.3125, -0.1875)) + dot(t, vec4(-0.3125, -0.4375, 0.1875, 0.4375)), dot(s, vec4(-0.1875, 0.1875, 0.0625, -0.3125)) + dot(t, vec4(0.3125, -0.0625, 0.4375, -0.4375))) / max(dot(s + t, vec4(1.0)), 1.0);
}

void main() {
#ifdef SURFACE
  surfaceBegin(inWorn.y, inAt, inMade.xyz, inMade.w);
#ifdef SURFACE_HOLES
  bool hole = surfaceCut();
#endif
#endif
  vec2 in_ = covered();
  tint = clamp(inTint + dFdx(inTint) * in_.x + dFdy(inTint) * in_.y, 0.0, 1.0);
  float side = gl_FrontFacing ? 1.0 : -1.0;
  vec3 n = normalize(inNormal + dFdx(inNormal) * in_.x + dFdy(inNormal) * in_.y) * side, flat_ = n, eye = normalize(flex.eye.xyz - inAt), color = tint.rgb, own = vec3(0.0);
  float rough = 0.9, metal = 0.0;
#ifdef GLASS
  rough = 0.12, metal = 0.1;
#else
  color *= texture(atlas, inLaid).rgb;
  if (KNOWN > 0) { vec4 m = texture(madeOf, inLaid); rough = max(m.g, 0.0525), metal = m.b; }
  if (KNOWN == 1) own = texture(glowOf, inLaid).rgb * 1.4;
  if (KNOWN == 2) {
    vec3 m = texture(reliefOf, inLaid).xyz * 2.0 - 1.0, q0 = dFdx(inAt), q1 = dFdy(inAt), a = cross(q1, n), b = cross(n, q0);
    vec2 s0 = dFdx(inLaid), s1 = dFdy(inLaid);
    vec3 t = a * s0.x + b * s1.x, u = a * s0.y + b * s1.y;
    float most = max(dot(t, t), dot(u, u));
    if (most > 0.0) { float k = inversesqrt(most) * (dot(cross(q0, q1), n) < 0.0 ? -1.0 : 1.0); n = normalize(t * k * m.x - u * k * m.y + n * m.z); }
  }
#endif
#ifdef SURFACE
  Surface made = Surface(color, rough, metal, vec3(0.0), n);
  surfaceMade(made, flat_);
  color = made.color, rough = max(made.rough, 0.0525), metal = made.metal, own += made.light;
#endif
  float to = dot(n, flex.sunTo.xyz), open = dot(flat_, flex.sunTo.xyz) > (PAINT > 0 ? -0.12 : 0.0) ? inOpen.x * flexSunlit(inAt, flat_) : 0.0;
  vec3 sun = flex.sun.rgb * open;
  // (paint is told by the light over the figure, more than by where each face looks)
  vec3 round_ = PAINT > 0 ? mix(flexSky(n), flexSky(vec3(0.0, 0.7071, 0.7071)), PAINT == 2 ? 0.9 : 0.45) : flexSky(n);
  vec3 off = vec3(0.0);
  vec2 left = vec2(1.0);
#ifndef SURFACE
  if (SHEEN || KNOWN > 0)
#endif
  off = gloss(n, eye, mix(vec3(0.04), color, metal), rough, sun, inOpen.y, left);
  vec3 lit = color * (1.0 - metal) * (sun * taken(to) / 3.14159265 * left.x + (round_ * inOpen.y + flexSecond(n)) * left.y + lampsNear(inAt, n, inWhat.y)) + own + off;
#ifdef SURFACE
  float opaque = 1.0;
  // (only now: what goes by the points beside it needs them)
#ifdef SURFACE_HOLES
  if (hole) discard;
#endif
  lit = surfaceOver(lit, n, opaque);
#endif
#ifdef GLASS
  outColor = flexOut(flexAir(lit, inAt), SEEN(tint.a));
#ifdef INK
  outInk = vec4(0.0);
#endif
#else
  outColor = flexOut(flexAir(lit, inAt), SEEN(1.0));
#ifdef INK
  outInk = flexInk(flat_, inWhat.x);
#ifdef SURFACE
  if (opaque < 1.0) outInk = vec4(0.0);
#endif
#endif
#endif
}
