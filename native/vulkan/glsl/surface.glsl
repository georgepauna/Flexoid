// What a game may do to the surface of a figure: burn it, wet it, eat holes into it. A text of the game's is taken in here when
// the shaders are made by `node native/vulkan/shaders.mjs --surface <file.glsl> --into <header.h>`, which gives them a header of their
// own (`ViewOptions::surface`); in those of flexoid_shaders.h there is nothing of it. native/vulkan/test/scorch.glsl is one.
//
// It finds, in SURFACE_SET: at 0 a storage buffer of its own blocks, one for each figure that wears something (`View::wear`), at 1 a
// picture, if it was given one (`View::picture`). It declares what it uses of the two, and has all of flex_frame.glsl. In fragment
// shaders (FLEX_FRAGMENT is defined) it says:
//
//   void surfaceBegin(uint which, vec3 place, vec3 rest, float when)
//       first of all, and once: which block; where this is in the world; where it was in the figure as that was made, in metres,
//       before a face moved it, so that a pattern goes with the body; and the time told of its bones for that place, blended as they move it
//   bool surfaceCut()                                                   whether there is a hole here; for the shadow too, where `Wear::holes`
//   void surfaceMade(inout Surface s, vec3 n)                           what it is made of, before it is lit; `light` is what comes from it by itself
//   vec3 surfaceOver(vec3 light, vec3 n, inout float opaque)            the light that comes from it at last; `opaque` counts where `Wear::through`
//   vec3 surfaceLine(uint which)                                        the light of a line round the figure, where `Wear::line`
//
// and in the vertex shader of that line, which is the same figure a little larger, seen from within:
//
//   vec4 surfaceHull(uint which, vec4 at, vec3 n)                       where a corner of it goes: from `at` on the screen, out along `n`
#define SURFACE_SET 3
#ifdef FLEX_FRAGMENT
struct Surface { vec3 color; float rough, metal; vec3 light; };
#endif
#include <surface>
