#pragma once
#include "gait.h"

namespace fx::anim {

/**
 * What a fight has besides blows: a shield that takes something heavy, a crossbow aimed and shot, over open ground and from
 * behind a tall shield that stands by itself, a sling and a flask for the middle of it, and a snare that is down in a moment.
 */

/** When what is done in each, seconds. */
inline constexpr struct {
  struct { double hit = 0.3; } Brace;
  double Shot = 0.1;
  /** The tall shield: rammed into the ground, and its stay out behind it so that it stands; and in taking it up the hand on its grip, and out of the ground. */
  struct { double in = 0.56, stands = 0.8; } Plant;
  struct { double on = 0.44, out = 0.62; } TakeUp;
  double Sling = 0.8, Lob = 0.44, Snare = 0.92;
  /** The snare's loop is in the other hand from when until when. */
  double Loop[2] = {0.66, 0.86};
} SKIRMISHED;

const Named<ClipDef>& SKIRMISH();
const Named<List<ClipMark>>& SKIRMISH_MARKS();
const Named<List<ClipPlace>>& SKIRMISH_PLACES();

}  // namespace fx::anim
