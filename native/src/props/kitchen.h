#pragma once
#include "base.h"

namespace fx::props {

/** The teacup: how far its foot is under the middle of the hand that has it by the ear, and how far its middle is ahead of it. */
inline constexpr struct { double foot = 0.026, rim = 0.03, ahead = 0.052, r = 0.043; } TEACUP;
/** The saddle quern, standing on the ground: how high the slab's face is at the kneeler's end and at the far one, how long (TypeScript's `long`) and wide it is; how long the rubbing stone is, and how far it goes. */
inline constexpr struct { double near = 0.17, far = 0.1, length = 0.46, wide = 0.24, stone = 0.19, way = 0.2; } QUERN;

}  // namespace fx::props
