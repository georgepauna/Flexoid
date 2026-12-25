#pragma once
#include "three/geometry.h"

namespace fx {
struct DataTexture;

/**
 * How what is alive takes the light, where the style is a real one: skin, eyes and hair. A standard material has light
 * bounce off it where it falls; skin lets it in, and it comes out again a few millimetres on, red going furthest: so a
 * shadow on a face has a warm edge, small dents are softer in red than in blue, and nothing turns grey.
 *
 * Here is what a renderer needs of the figure for that. The lines that `src/flesh.ts` puts into three.js's own shaders
 * (`skinned`, `eyed`, `haired`) are patches of that library's GLSL and mean nothing without it; a renderer in C++ has its own.
 */

/** 19 mm of skin that goes on over its edges: the two slopes of it and how deep it is there. Small plates with fine lines between them, and pores. */
std::shared_ptr<DataTexture> poreTile();
/** Which way the hair of a mesh runs at each vertex, along the second of its texture's ways: three numbers a vertex. */
Floats flowing(const Geometry& geometry);

}  // namespace fx
