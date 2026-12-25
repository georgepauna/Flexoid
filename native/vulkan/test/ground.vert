#version 450
#extension GL_GOOGLE_include_directive : require
#include "../flex/flex_frame.glsl"
layout(location = 0) out vec3 outAt;
void main() {
  vec2 p = vec2(gl_VertexIndex & 1, gl_VertexIndex >> 1) * 2.0 - 1.0;
  outAt = vec3(p.x * 1500.0, -0.01, p.y * 1500.0);
  gl_Position = flex.clip * vec4(outAt, 1.0);
}
