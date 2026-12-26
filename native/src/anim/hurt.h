#pragma once
#include "gait.h"

namespace fx::anim {

/**
 * What is done to somebody in a fight besides the blow from in front (`Hit`): struck from behind and from the side, held by the
 * feet, out of their wits, thrown back and pulled in, and how somebody stands who has had too much of it.
 */

/** Thrown and pulled: how fast over the ground (m/s) and for how long, off it and on it again, one foot and then the other. (On frames of the clip.) */
inline constexpr struct { double speed = 8, travels = 0.5, ends = 84. / 60, leaps = 3. / 60, lands = 28. / 60, joins = 33. / 60; } THROWN;

const Named<ClipDef>& HURT();
const Named<List<ClipMark>>& HURT_MARKS();

}  // namespace fx::anim
