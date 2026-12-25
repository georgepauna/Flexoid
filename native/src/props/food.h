#pragma once
#include "base.h"

namespace fx::props {

/** The mortar: how far across, how high its rim and the floor of its hollow are above its foot; and how far the pestle's end is below the fist. */
inline constexpr struct { double across = 0.11, rim = 0.08, floor = 0.03; } MORTAR;
inline constexpr double PESTLE = 0.115;
/** The bowl: how far its rim is over the palm it stands on, and how wide it is there. */
inline constexpr struct { double rim = 0.062, across = 0.15; V3 foot{0, -0.012, 0.02}; } BOWL;
/** The jug of `PourJug`: its lip from the fist, out along the knuckles and up; and how far under the fist it stands. */
inline constexpr struct { double ahead = 0.19, above = 0.085, foot = 0.12; } JUG;

}  // namespace fx::props
