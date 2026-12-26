#pragma once
#include "../three/geometry.h"

namespace fx::facet {

/** A mesh with corners enough, and of each new corner which one before it it was made after, for whatever is known by corner. */
struct Dense {
  std::shared_ptr<const Geometry> geometry;
  List<int> from;
};
/**
 * A mesh with corners enough to be cut from. `cut` leaves corners that were there and makes none, so cloth drawn in two
 * columns would stay two columns broad: here every edge longer than `most` is parted, not quite in its middle, until none is.
 */
Dense split(const std::shared_ptr<const Geometry>& g, double most);

}  // namespace fx::facet
