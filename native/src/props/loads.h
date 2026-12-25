#pragma once
#include "base.h"

namespace fx::props {

/** The crate of `Carry`, for a body of size 1: between the two palms, as high, and as deep from the belly out. */
inline constexpr struct { double w = 0.262, h = 0.24, d = 0.36; } CRATE;
/** The wheelbarrow: how far apart its handles are, and how high the fists have them when its wheel is on the ground and its legs are off it. */
inline constexpr struct { double apart = 0.56, grip = 0.62, slope = 19.7 * DEG; } BARROW;
/** The bicycle, in metres from the ground under the rider's hips: the middle of its bar, how far apart the fists are on it, the bracket the cranks go round and how long they are. */
inline constexpr struct { V3 bar{0, 1.02, 0.5}; double apart = 0.42; V3 bracket{0, 0.27, 0.1}; double crank = 0.17; } BIKE;

}  // namespace fx::props
