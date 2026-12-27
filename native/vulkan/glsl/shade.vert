#version 450
#extension GL_GOOGLE_include_directive : require
precision highp float;
#include "figures.glsl"
// What throws a shadow: where it is and nothing else. (What a face does is too small to be seen in one, and is not told here; what bends a prop is.)
layout(location = 0) in uvec4 inAt;
layout(location = 1) in uvec4 inBones;
layout(location = 2) in vec4 inHung;
layout(push_constant) uniform To { mat4 clip; } to;
#ifdef SURFACE
layout(location = 0) out vec3 outAt;
layout(location = 6) out vec4 outMade;
layout(location = 7) flat out uvec2 outWorn;
#endif
void main() {
  One o = ones.of[gl_InstanceIndex];
  vec4 x, y, z, q = vec4(o.box.xyz + vec3(inAt.xyz) * o.box.w, 1.0);
#ifdef SURFACE
  outMade = vec4(q.xyz, timeOf(o.more.w, inBones, inHung, q.xyz)), outWorn = o.more.yz;
#endif
  uint first = o.what.y & 0xffffffu, many = o.what.y >> 24, own = uint(gl_VertexIndex) - o.what.z;
#define MOVED(i) if (many > i) q.xyz += offset(moves.of[first + i].at + own) * (o.steps.x * moves.of[first + i].much);
  EACH_MOVE(MOVED)
  hung(o.what.x, inBones, inHung, x, y, z);
  gl_Position = to.clip * vec4(dot(x, q), dot(y, q), dot(z, q), 1.0);
#ifdef SURFACE
  outAt = vec3(dot(x, q), dot(y, q), dot(z, q));
#endif
}
