#pragma once
#include "gait.h"

namespace fx::anim {

/** How the two of a revival stand: the one who gives this far to the left and ahead of the spot of the one who is down (metres at 1.75 m), turned this many degrees to its left (-90: facing its left side). */
inline constexpr struct { double left = 0.68, ahead = -0.14, yaw = -90; } REVIVE;

const Named<ClipDef>& DOWNED();
const Named<List<ClipMark>>& DOWNED_MARKS();

}  // namespace fx::anim
