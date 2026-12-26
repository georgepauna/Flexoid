#version 450
#extension GL_GOOGLE_include_directive : require
#define FLEX_FRAGMENT
#include "../flex/flex_frame.glsl"
#include "paint.glsl"
// A flat triangle, lit where its first corner was: GLASS for what is seen through, INK where the picture has a second one.
layout(location = 0) in vec3 inAt;
layout(location = 1) flat in vec3 inNormal;
layout(location = 2) flat in vec4 inSun;
layout(location = 3) flat in vec3 inRound;
layout(location = 0) out vec4 outColor;
#ifdef INK
layout(location = 1) out vec4 outInk;
#endif

void main() {
  vec3 lit = inRound;
  // (what stands off less than a finger's breadth throws no shadow here: one of a hand's breadth by a low sun, torn by the shadow map: `CLEAR` in src/facet/light.ts)
  if (inSun.r + inSun.g + inSun.b > 0.0) lit += inSun.rgb * flexSunlit(inAt + inNormal * 0.025, inNormal);
  lit *= paint();
#ifdef GLASS
  outColor = flexOut(flexAir(lit, inAt), inSun.a);
#ifdef INK
  outInk = vec4(0.0);
#endif
#else
  outColor = flexOut(flexAir(lit, inAt), 1.0);
#ifdef INK
  // (no line of its own, and none where something stands behind it)
  outInk = flexInk(inNormal, 1u);
#endif
#endif
}
