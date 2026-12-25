#pragma once
#include "gait.h"

namespace fx::anim {

/** When what is done in each, seconds. */
inline constexpr struct {
  struct { double soles = 1.0, off = 1.5, ends = 3.1; } Push;
  struct { double land = 0.2; } Teleport;
  struct { V2 slide{0.5, 1.7}, flicks{2.72, 3.22}; double press = 4.5; V2 back{6.6, 7.5}; } Console;
} ALOFT;

const Named<ClipDef>& ALOFT_CLIPS();
const Named<List<GunWork>>& ALOFT_PARTS();
const Named<List<ClipPlace>>& ALOFT_PLACES();
const Named<List<ClipMark>>& ALOFT_MARKS();

}  // namespace fx::anim
