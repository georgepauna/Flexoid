#pragma once
#include "gait.h"

namespace fx::anim {

/** An animal that lies there is skinned, on both knees: down beside it, round and round for as long as a game wants, and up again. */

/** Where the hide comes away from an animal that lies there: metres to the left, up and ahead of whoever kneels. */
inline constexpr V3 HIDE{0, 0.24, 0.52};

const Named<ClipDef>& GATHERING();
const Named<List<ClipMark>>& GATHERING_MARKS();
const Named<List<ClipPlace>>& GATHERING_PLACES();

}  // namespace fx::anim
