#pragma once
#include "base.h"

namespace fx::props {

/** The placard: how far up its stick the lower and the upper fist have it, from the lower one. */
inline constexpr struct { double other = 0.3, mid = 0.92; } PLACARD;
/** The controllers: how far apart the two hands have them. */
inline constexpr struct { double apart = 0.114; } CONTROLLER;
/** The flag that is planted: how far under the upper fist its point is, and where the other fist is. */
inline constexpr struct { double point = 1.2, other = -0.26; } PLANTFLAG;
/** The panel, in the space of whoever stands at it (metres; left, up, ahead): its sloping face from the near edge to the far one, the slider's row and its two ends (shares of the slope), the keys, the button, and the first switch on the upright with how far the next is. */
inline constexpr struct { V2 near{0.93, 0.36}, far{1.06, 0.66}; V3 slider{-0.21, 0.24, 0.68}; V2 keys{0.14, 0.3}, button{0.3, 0.72}; V4 switches{-0.25, 1.17, 0.655, 0.085}; } PANEL;

}  // namespace fx::props
