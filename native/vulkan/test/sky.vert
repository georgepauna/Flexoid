#version 450
#extension GL_GOOGLE_include_directive : require
#include "../flex/flex_frame.glsl"
// A picture-wide triangle, as far off as there is.
layout(location = 0) out vec3 outWay;
void main() {
  vec2 p = vec2(gl_VertexIndex << 1 & 2, gl_VertexIndex & 2) * 2.0 - 1.0;
  outWay = transpose(mat3(flex.view)) * vec3(p.x * flex.lens.z, -p.y * flex.lens.w, -1.0);
  gl_Position = vec4(p, 0.0, 1.0);
}
