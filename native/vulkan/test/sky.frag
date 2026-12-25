#version 450
#extension GL_GOOGLE_include_directive : require
#define FLEX_FRAGMENT
#include "../flex/flex_frame.glsl"
layout(push_constant) uniform Sky { vec4 top, low, ground; } sky;
layout(location = 0) in vec3 inWay;
layout(location = 0) out vec4 outColor;
#ifdef INK
layout(location = 1) out vec4 outInk;
#endif
void main() {
  float up = normalize(inWay).y;
  vec3 c = up >= 0.0 ? mix(sky.low.rgb, sky.top.rgb, pow(up, 0.55)) : mix(sky.low.rgb, sky.ground.rgb, min(1.0, -up * 6.0));
  // (the colours are the screen's: with a finish to come they are undone, so that they come out as they are)
  outColor = vec4(FLEX_STRAIGHT ? c : c / max(1.0 - c * 0.7, 0.2) / flex.tone.x, 1.0);
#ifdef INK
  outInk = vec4(0.5, 0.5, 0.0, 1.0);
#endif
}
