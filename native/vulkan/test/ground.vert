#version 450
#extension GL_GOOGLE_include_directive : require
#include "../flex/flex_frame.glsl"
// `land`: how steeply it goes up along +Z (a tangent), or the rise and the depth of the steps of a flight up that way and half its width, metres
layout(push_constant) uniform Ground { vec4 color; vec4 land; } ground;
layout(location = 0) out vec3 outAt;
layout(location = 1) out vec3 outNormal;
void main() {
  vec2 p = vec2(gl_VertexIndex & 1, gl_VertexIndex >> 1) * 2.0 - 1.0;
  outAt = vec3(p.x * 1500.0, -0.01 + p.y * 1500.0 * ground.land.x, p.y * 1500.0);
  outNormal = normalize(vec3(0.0, 1.0, -ground.land.x));
  if (ground.land.z > 0.0) {
    // a tread, the riser at its far edge and its two sides in turn, 64 of each before the middle and 64 after
    int k = (gl_InstanceIndex >> 2) - 64, part = gl_InstanceIndex & 3;
    float far = float(k + 1) * ground.land.z, high = float(k) * ground.land.y;
    if (part == 0) outAt = vec3(p.x * ground.land.w, high, p.y > 0.0 ? far : far - ground.land.z);
    else if (part == 1) outAt = vec3(p.x * ground.land.w, high + (p.y > 0.0 ? ground.land.y : 0.0), far), outNormal = vec3(0.0, 0.0, -sign(ground.land.y));
    else outNormal = vec3(part == 2 ? 1.0 : -1.0, 0.0, 0.0), outAt = vec3(outNormal.x * ground.land.w, p.y > 0.0 ? high : high - 0.6, p.x > 0.0 ? far : far - ground.land.z);
    outAt.y -= 0.01;
  }
  gl_Position = flex.clip * vec4(outAt, 1.0);
}
