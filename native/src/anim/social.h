#pragma once
#include "../base.h"
#include "gait.h"

namespace fx::anim {

/**
 * What the rest of a body does while a hand makes a gesture, added to what the pose has: the weight goes onto one foot
 * as it starts (`onto` + the left, - the right) and breath stays in the hold. `k` 0..1 is how far into the gesture the
 * body is; at 0 nothing is added, so a one-shot still ends standing easy. Call it after the pose's own hips, spine and head.
 */
void alive(Pose& p, double t, double k, double onto = 0.4);

const Named<ClipDef>& SOCIAL();

}  // namespace fx::anim
