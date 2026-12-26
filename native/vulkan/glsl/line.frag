#version 450
#extension GL_GOOGLE_include_directive : require
#define FLEX_FRAGMENT
#include "../flex/flex_frame.glsl"
#include "surface.glsl"
// A line round a whole figure, seen from afar: the figure a little larger, of which only what looks away is drawn.
layout(location = 0) in vec3 inAt;
layout(location = 6) in vec4 inMade;
layout(location = 7) flat in uvec2 inWorn;
layout(location = 0) out vec4 outColor;
#ifdef INK
layout(location = 1) out vec4 outInk;
#endif
void main() {
  surfaceBegin(inWorn.y, inAt, inMade.xyz, inMade.w);
  // (of what is mirrored the front is its back)
  if (gl_FrontFacing == (inWorn.x == 0u) || surfaceCut()) discard;
  outColor = flexOut(surfaceLine(inWorn.y), 1.0);
#ifdef INK
  outInk = flexInk(vec3(0.0, 1.0, 0.0), 1u);
#endif
}
