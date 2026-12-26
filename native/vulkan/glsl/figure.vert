#version 450
#extension GL_GOOGLE_include_directive : require
#include "../flex/flex_frame.glsl"
#include "figures.glsl"
// A corner of a figure: where it is and what it hangs on come from the first run, how it looks from the second (native/tight.ts).
layout(location = 0) in uvec4 inAt;
layout(location = 1) in uvec4 inBones;
layout(location = 2) in vec4 inHung;
layout(location = 3) in vec4 inFacing;
layout(location = 4) in vec4 inTint;
layout(location = 0) out vec3 outAt;
layout(location = 1) out vec3 outNormal;
layout(location = 2) out vec4 outTint;
layout(location = 3) out vec2 outLaid;
layout(location = 4) flat out uvec2 outWhat;
layout(location = 5) out vec2 outOpen;
#ifdef SURFACE
layout(location = 6) out vec4 outMade;
layout(location = 7) flat out uvec2 outWorn;
// (its depth is drawn first where it has holes, and has to be the same again)
invariant gl_Position;
#endif
#ifdef LINE
#include "surface.glsl"
#endif

vec3 unfolded(vec2 e) { e = e * 2.0 - 1.0; vec3 n = vec3(e, 1.0 - abs(e.x) - abs(e.y)); if (n.z < 0.0) n.xy = (1.0 - abs(n.yx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0); return normalize(n); }
void main() {
  One o = ones.of[gl_InstanceIndex];
  vec3 p = o.box.xyz + vec3(inAt.xyz) * o.box.w, n = unfolded(inFacing.xy), c = inTint.rgb;
#ifdef SURFACE
  outMade = vec4(p, timeOf(o.more.w, inBones, inHung, p)), outWorn = o.more.yz;
#endif
  uint first = o.what.y & 0xffffffu, many = o.what.y >> 24, own = uint(gl_VertexIndex) - o.what.z;
  for (uint i = first; i < first + many; i++) {
    Move m = moves.of[i];
    p += offset(m.at + own) * (o.steps.x * m.much);
    if (m.turn != ~0u) n += offset(m.turn + own) * (o.steps.y * m.much);
    if (m.tint != ~0u) c += offset(m.tint + own) * (o.steps.z * m.much);
  }
  vec4 x, y, z, q = vec4(p, 1.0);
  hung(o.what.x, inBones, inHung, x, y, z);
  outAt = vec3(dot(x, q), dot(y, q), dot(z, q));
  // (of one that is mirrored the front of a triangle is its back, and what looks at the back turns the normal round)
  outNormal = normalize(vec3(dot(x.xyz, n), dot(y.xyz, n), dot(z.xyz, n))) * (o.more.y != 0u ? -1.0 : 1.0);
  outTint = vec4(max(c, vec3(0.0)), inTint.a);
  outLaid = o.laid.xy + inFacing.zw * 65535.0 * o.laid.zw;
  // (its surfaces are numbered one after another from a start of its own, so that a coat over a shirt always has the higher; what is painted, a face, in the row that has no hollows)
  uint s = uint(inTint.a * 65535.0 + 0.5);
  outWhat = uvec2(s > 127u ? 64u + (o.what.w + s - 128u) % 64u : 128u + (o.what.w + s) % 128u, o.more.x);
  outOpen = vec2(flexClouds(outAt), o.steps.w);
#ifdef LINE
  // (a finger's breadth behind itself, or what is seen from within, a sleeve, would be as near as its own line)
  gl_Position = surfaceHull(o.more.z, flex.clip * vec4(outAt + normalize(outAt - flex.eye.xyz) * 0.02, 1.0), outNormal);
#else
  gl_Position = flex.clip * vec4(outAt, 1.0);
#endif
}
