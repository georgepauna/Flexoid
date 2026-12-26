#pragma once
#include "gait.h"

namespace fx::anim {

/**
 * Out of the way of a blow, from the guard and back into it, the face to whoever strikes: five metres in half a second, one
 * push and one landing. A body cannot do that. It is drawn as a long low leap whose feet are on the ground no longer than a
 * sprinter's are and go back with it; the ground goes by for the first half second (`ClipInfo.travels`), and then the figure is
 * where it is going to be and gets its weight back.
 */
inline constexpr struct {
  double speed = 10, travels = 0.5, ends = 64. / 60;
  /** Off the ground, first with the foot that leads; on it again with that foot, then with the other; and the first one's step back in under the body. (On frames of the clip: a foot is on the ground or off it.) */
  double lifts = 1. / 60, leaps = 3. / 60, lands = 28. / 60, joins = 32. / 60, home[2] = {47. / 60, 56. / 60};
} DODGED;

const Named<ClipDef>& DODGES();
const Named<List<ClipMark>>& DODGE_MARKS();

}  // namespace fx::anim
