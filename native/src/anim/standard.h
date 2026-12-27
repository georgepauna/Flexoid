#pragma once
#include "gait.h"

namespace fx::anim {

/**
 * A banner that marks a place: borne on the shoulder, driven into the ground, left standing there and taken up again. The right
 * fist has it where it is made to be held, all the time that a hand has it; the left one helps from above. And one knee to the ground
 * with the weapon kept in the hand.
 */

/** The moments: the point goes in, it is home, the two hands leave it; and taking it up: both hands on it, out of the ground, on the shoulder. */
inline constexpr struct {
  struct { double in = 1.0, home = 1.4, right = 1.62, left = 1.86, all = 3.0; } set;
  struct { double left = 0.42, right = 0.56, out = 1.12, laid = 1.95, all = 2.6; } take;
} STANDARD;

const Named<ClipDef>& STANDARDS();
const Named<List<ClipMark>>& STANDARD_MARKS();
const Named<List<ClipPlace>>& STANDARD_PLACES();

}  // namespace fx::anim
