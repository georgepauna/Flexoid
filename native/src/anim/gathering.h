#pragma once
#include "gait.h"

namespace fx::anim {

/**
 * Wood, ore, herbs and hides. The strokes of `Chop`, `Mine` and `Gather` go round and round: here is the way into each from
 * standing and the way out of it, short enough for a game that fills two or three seconds with work and breaks it off when it
 * likes. And an animal that lies there is skinned, on both knees.
 */

/** Where the hide comes away from an animal that lies there: metres to the left, up and ahead of whoever kneels. */
inline constexpr V3 HIDE{0, 0.24, 0.52};

const Named<ClipDef>& GATHERING();
const Named<List<ClipMark>>& GATHERING_MARKS();
const Named<List<ClipPlace>>& GATHERING_PLACES();

}  // namespace fx::anim
