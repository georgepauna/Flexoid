#pragma once
#include "gait.h"

namespace fx::anim {

/** How high the top of the cover is that `BlindFire` fires over, for a figure of 1.75 m, metres; the gun is just over it. */
inline constexpr double BLIND_COVER = 1.12;

const Named<ClipDef>& SOLDIER();
const Named<List<ClipMark>>& SOLDIER_MARKS();

}  // namespace fx::anim
