#pragma once
#include "gait.h"

namespace fx::anim {

/** When what is done in each, seconds. */
inline constexpr struct {
  /** A letter's time, and the word that is spelt: where the right flag is and where the left, in eighths of the way round from straight down, by the signaller's own right hand first. */
  struct { double letter = 0.95; std::array<std::array<int, 2>, 6> word{{{2, 6}, {0, 5}, {2, 4}, {1, 5}, {3, 6}, {0, 8}}}; } Signal;
  struct { std::array<V2, 2> puffs{V2{0.7, 2.3}, V2{3.5, 5.0}}; } Blow;
  struct { double down = 1.92; } Plunge;
  struct { double turn = 0.5; } SkipRope;
  struct { double shut = 1.3, open = 2.85, end = 4.4; } PickLitter;
} PASTIMES;

namespace pastimes {
/** How far the bellows of the accordion are drawn, over its loop: out, in, two short ones and in. */
double drawn(double u);
}  // namespace pastimes

const Named<ClipDef>& PASTIME_CLIPS();
const Named<List<GunWork>>& PASTIME_PARTS();
const Named<List<ClipPlace>>& PASTIME_PLACES();
const Named<List<ClipMark>>& PASTIME_MARKS();

}  // namespace fx::anim
