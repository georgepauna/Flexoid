#pragma once
#include "base.h"

namespace fx::props {

/** The bagpipes from the fist that has the lower half of the chanter: the mouthpiece, the middle of the bag, and the other hand's place on the chanter (for a body of the usual size). */
inline constexpr struct { V3 mouth{0.035, 0.4, -0.145}, bag{0.2, 0.19, -0.13}; double other = 0.085; } BAGPIPES;

/** The accordion shut: how far the two hands are apart, and how much further when it is drawn out. */
inline constexpr struct { double apart = 0.3, drawn = 0.24; } ACCORDION;

/** The skipping rope: how far the two fists are apart, and how far the rope reaches from the line between them. */
inline constexpr struct { double apart = 0.84, reach = 1.03; } SKIPROPE;

}  // namespace fx::props
