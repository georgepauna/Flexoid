#pragma once
#include "base.h"

namespace fx::props {

/** The chisel of `Chisel`: how far its struck end is over the middle of the fist, and its edge under it. */
inline constexpr struct { double head = 0.078, edge = 0.135; } CHISEL;
/** The chainsaw: where its front handle is from the middle of the rear fist (up the grip, and out along the knuckles). */
inline constexpr struct { double up = 0.15, ahead = 0.31; } CHAINSAW;
/** The power drill: how far over the middle of the fist its bit lies, and how far out along the knuckles its point is. */
inline constexpr struct { double up = 0.065, tip = 0.26; } DRILL;
/** The breaker: how far along the bar the other fist is, and how far under the bar the point of its steel. */
inline constexpr struct { double apart = 0.28, down = 0.95; } JACKHAMMER;

}  // namespace fx::props
