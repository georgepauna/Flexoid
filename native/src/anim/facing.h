#pragma once
#include "gait.h"

namespace fx::anim {

/**
 * Going one way and facing another: whoever has somebody before them and circles them, closes in at an angle or backs away.
 * The legs are those of `going.h` along the way that is gone; ahead and to the side they go as ever, and further back than
 * that as a stride played backwards, which is how a body does it. The hips turn as far to the way they go as the back
 * lets them, and the chest and the head stay on whoever is faced.
 */
const Named<ClipDef>& FACING();

/** What `Locomotion` has to know of each: the share of a stride a foot is down, and how far the hips are turned to the left. */
struct Faced { double down, hips; };
const Named<Faced>& FACED();
/** Their names by the way they go, slowest first. */
const List<List<Str>>& FACING_WAYS();

}  // namespace fx::anim
