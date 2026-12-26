#version 450
#extension GL_GOOGLE_include_directive : require
#define FLEX_FRAGMENT
#include "../flex/flex_frame.glsl"
#include "surface.glsl"
// Nothing but the holes that a game's surface has: for a shadow, and for the depth of what is seen through.
layout(location = 0) in vec3 inAt;
layout(location = 6) in vec4 inMade;
layout(location = 7) flat in uvec2 inWorn;
void main() {
  surfaceBegin(inWorn.y, inAt, inMade.xyz, inMade.w);
  if (surfaceCut()) discard;
}
