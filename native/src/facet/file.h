#pragma once
#include "../game/data.h"
#include "../materials.h"
#include "../three/geometry.h"

namespace fx::facet {

struct ForFile {
  std::shared_ptr<Geometry> geometry;
  std::shared_ptr<Material> material;
  /** The colours, `size` numbers a corner: finer than the geometry has room for. */
  List<uint16_t> color;
  int size = 3;
};
/**
 * A faceted mesh as a file can hold it, for a reader that knows nothing of the look: three corners of its own for every
 * triangle, each with the triangle's one normal and its colour as it is drawn. (What glows of itself is not in it: a
 * file has no way to say that of a corner.) Nothing for a mesh of any other look. `told`: the arrays of a mesh of a
 * game build, which have its colours.
 */
Opt<ForFile> facetForFile(const Geometry& geometry, const Material& material, const game::GameArrays* told);

}  // namespace fx::facet
