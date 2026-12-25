#pragma once
#include "../base.h"
#include "gait.h"

namespace fx::anim {

/**
 * A path through `{time, value, speed}` keys: where `curve` eases into every key, this goes through each at the speed
 * given (per second), so the hips can leave the ground and meet it again at the speed a `flight` has there.
 */
Fn<double(double)> track(const List<V3>& keys);

/** Two hands on a pistol at arm's length. `kick` 0..1 is the recoil. */
void pistol(Pose& p, double b, double kick);

const Named<ClipDef>& COMBAT();

}  // namespace fx::anim
