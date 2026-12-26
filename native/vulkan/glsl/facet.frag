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

#ifdef SURFACE
#include "surface.glsl"
layout(location = 11) in vec4 inMade;
layout(location = 12) flat in uvec2 inWorn;
layout(location = 13) flat in vec4 inOwn;
layout(location = 14) flat in vec3 inLamps;
#define SEEN(much) (much) * opaque
#else
#define SEEN(much) much
#endif

void main() {
#ifdef SURFACE
  surfaceBegin(inWorn.y, inAt, inMade.xyz, inMade.w);
#ifdef SURFACE_HOLES
  bool hole = surfaceCut();
#endif
  // (nothing here has a gloss, so that of what it is made of only the colour and the light count: a triangle stays one patch)
  Surface made = Surface(inOwn.rgb, 0.9, 0.0, vec3(0.0), inNormal);
  surfaceMade(made, inNormal);
  vec3 sun = inSun.rgb;
  if (sun.r + sun.g + sun.b > 0.0) sun *= flexSunlit(inAt + inNormal * 0.025, inNormal);
  vec3 lit = (made.color * (sun + inRound + inOwn.a) + held(made.color * inLamps)) * paint() + made.light;
  float opaque = 1.0;
#ifdef SURFACE_HOLES
  if (hole) discard;
#endif
  lit = surfaceOver(lit, inNormal, opaque);
#else
  vec3 lit = inRound;
  // (what stands off less than a finger's breadth throws no shadow here: one of a hand's breadth by a low sun, torn by the shadow map: `CLEAR` in src/facet/light.ts)
  if (inSun.r + inSun.g + inSun.b > 0.0) lit += inSun.rgb * flexSunlit(inAt + inNormal * 0.025, inNormal);
  lit *= paint();
#endif
#ifdef GLASS
  outColor = flexOut(flexAir(lit, inAt), SEEN(inSun.a));
#ifdef INK
  outInk = vec4(0.0);
#endif
#else
  outColor = flexOut(flexAir(lit, inAt), SEEN(1.0));
#ifdef INK
  // (no line of its own, and none where something stands behind it)
  outInk = flexInk(inNormal, 1u);
#ifdef SURFACE
  if (opaque < 1.0) outInk = vec4(0.0);
#endif
#endif
#endif
}
