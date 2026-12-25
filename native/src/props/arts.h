#pragma once
#include "base.h"

namespace fx::props {

/** The trumpet: where its mouthpiece is, and where the other hand has it. */
inline constexpr struct { V3 mouth{0, 0.062, -0.235}, other{0.013, 0.02, 0.104}; } TRUMPET;
/** The pan pipes: where the lips are, over the middle of the raft. */
inline constexpr struct { V3 mouth{0.008, 0.052, 0.075}; double half = 0.075; } PANPIPES;
/** The tennis racket: how far out the middle of its strings is. */
inline constexpr struct { double mid = 0.43, a = 0.125, b = 0.165; } RACKET;
/** The golf club: how far the middle of its face is from the lower fist. */
inline constexpr double GOLFCLUB = 0.86;
/** The barbell: how far apart the two fists are on it, and how long it is (TypeScript's `long`). */
inline constexpr struct { double apart = 0.56, length = 1.66; } BARBELL;

}  // namespace fx::props
