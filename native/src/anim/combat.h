#pragma once
#include "../base.h"
#include "gait.h"

namespace fx::anim {

/**
 * A path through `{time, value, speed}` keys: where `curve` eases into every key, this goes through each at the speed
 * given (per second), so the hips can leave the ground and meet it again at the speed a `flight` has there.
 */
Fn<double(double)> track(const List<V3>& keys);

/** Behind a shield: the guard's stance, the shield before the chest on a bent arm, its bar upright in the lead fist and the forearm along its back, and the weapon low beside it. `up` (0..1) throws the shield up and tips it back, against a blow from above; `go`: each fist moved so far from there. */
void shielded(Pose& p, double up = 0, const PerHand<V3>& go = {});

/** Two hands on a pistol at arm's length. `kick` 0..1 is the recoil. */
void pistol(Pose& p, double b, double kick);

const Named<ClipDef>& COMBAT();

}  // namespace fx::anim
