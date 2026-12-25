#pragma once
#include "gait.h"

namespace fx::anim {

/** When what is done in each, seconds. */
inline constexpr struct {
  struct { double launch = 0.85; } ShoulderFire;
  struct { double cast = 1.62, read = 2.5, point = 3.3, next = 4.15; } Lots;
  struct { double beat = 1.6; } Censer;
} RITES;

const Named<ClipDef>& RITE_CLIPS();
const Named<List<GunWork>>& RITE_PARTS();
const Named<List<ClipPlace>>& RITE_PLACES();
const Named<List<ClipMark>>& RITE_MARKS();

}  // namespace fx::anim
