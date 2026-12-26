#pragma once
#include "gait.h"

namespace fx::anim {

/**
 * Blows and spells for somebody whose legs have something else to do: laid over a walk, a run or a step to the side as a gesture
 * ("upper"), they go straight ahead of where the figure faces. The hips hardly turn, for they are the gait's; what winds up and
 * follows through is the waist and the chest, and the feet stay where they are. The trunk stays square over hips that a gait has
 * turned (`ClipDef.squares`). Each begins and ends as its weapon is carried (`CarryBlade`, `CarryGreat`, `CarryStaff`), so that one
 * joins on to the next.
 */
const Named<ClipDef>& AHEAD();
const Named<List<ClipMark>>& AHEAD_MARKS();

}  // namespace fx::anim
