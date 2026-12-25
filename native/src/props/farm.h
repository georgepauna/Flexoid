#pragma once
#include "base.h"

namespace fx::props {

/** The winnowing basket: from the rim in the right fist to its middle, half as wide the other way, how deep. */
inline constexpr struct { double r = 0.27, deep = 0.09; } WINNOW;
/** The butter churn: how high its lid is, where the hand is on the dash with it down, and how far that comes up. */
inline constexpr struct { double lid = 0.62, hold = 0.86, way = 0.24, r = 0.14; } CHURN;
/** The plough: how high its two handles are, how far apart, how far ahead of them the share goes into the earth. (`length`: TypeScript's `long`) */
inline constexpr struct { double tall = 0.92, apart = 0.54, share = 0.78, length = 2.05; } PLOUGH;
/** The jaw trap: how wide each jaw is and how far from the hinge its edge. */
inline constexpr struct { double half = 0.13, reach = 0.135, y = 0.03; } JAWTRAP;

}  // namespace fx::props
