#pragma once
#include "gait.h"

namespace fx::anim {

/** When what is done in each, seconds. */
inline constexpr struct {
  struct { double grips = 0.62, lets = 2.1; } Clasp;
  struct { double meet = 0.56; } Fists;
  struct { double touch = 0.5, off = 1.35; } Hat;
} GREETINGS;
/** How far off whoever is greeted stands, metres: forearm to forearm, and fist to fist. */
inline constexpr double CLASPED = 0.86, BUMPED = 1.2;

const Named<ClipDef>& GREETING_CLIPS();
/** Who they are said to. */
const Named<List<ClipPlace>>& GREETING_PLACES();
/** Their moments. */
const Named<List<ClipMark>>& GREETING_MARKS();

}  // namespace fx::anim
