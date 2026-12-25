#pragma once
#include "../three/geometry.h"

namespace fx {

/**
 * Painted contact shadows between the pieces of a character: under the chin,
 * inside a collar, beneath a hat brim or a coat's skirts, where a pack sits
 * on the back. The whole figure is dropped into a coarse grid of "is there
 * surface here"; a vertex is then darkened by how much surface it finds a
 * little way out along its normal. The result is multiplied into the vertex
 * colours that `paintShading` made, so it exports with the mesh. This one
 * darkens float colours in place, as the game build wants them.
 */
void shadeOcclusion(const List<Geometry*>& geometries, double K, double amount = 1);

/**
 * The same shadows over colours that are kept apart from the mesh: `base` holds the painted
 * shading of each geometry as it was made, and the geometry's own colours, bytes (a quarter of
 * the size, and no visible difference), are written afresh from it. So a character can be shaded
 * again when one piece of it changes, without the others being built again. Returns the
 * geometries whose colours changed (`color8` has to be there, as long as the base: one without it is left out). `less` is the part of the shadows a geometry takes, for one that has others of its own.
 */
List<Geometry*> shadeFrom(const List<Geometry*>& geometries, const Fn<const Floats*(const Geometry&)>& base, double K, double amount = 1, const Fn<double(const Geometry&)>& less = nullptr);

}  // namespace fx
