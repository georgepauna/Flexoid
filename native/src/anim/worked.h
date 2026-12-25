#pragma once
#include "gait.h"

namespace fx::anim {

/** When what is done in each, seconds. */
inline constexpr struct {
  struct { double on = 0.62, back = 1.42, bolt = 1.98, laid = 2.62; } Span;
  struct { double on = 0.45, out = 1.02, over = 1.2, down = 1.72, up = 2.72, home = 3.42; } Ramrod;
  struct { double on = 0.5, out = 0.7, home = 1.5; } SwapCell;
  struct { double down = 0.92, lit = 1.5; } SetBeacon;
} WORKED;

const Named<ClipDef>& WORKED_CLIPS();
const Named<List<GunWork>>& WORKED_PARTS();
const Named<List<ClipToss>>& TOSSED();
const Named<List<ClipPlace>>& WORKED_PLACES();
const Named<List<ClipMark>>& WORKED_MARKS();

}  // namespace fx::anim
