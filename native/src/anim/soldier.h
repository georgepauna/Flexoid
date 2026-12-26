#pragma once
#include "gait.h"
#include "view.h"

namespace fx::anim {

/** How high the top of the cover is that `BlindFire` fires over, for a figure of 1.75 m, metres; the gun is just over it. */
inline constexpr double BLIND_COVER = 1.12;

namespace soldier {
/** Standing to it: the left foot ahead, the weight on both, the hips square to the target. */
void ready(Pose& p, double k = 0);
/** Both hands on a gun held on a target, the chest turned side-on to it and the face to the stock. `sink` 0..1: the muzzle let down a little, for a look over it. */
void aim(Pose& p, double k, double b, const GunId& id, double sink = 0);
}  // namespace soldier

const Named<ClipDef>& SOLDIER();
const Named<List<ClipMark>>& SOLDIER_MARKS();

}  // namespace fx::anim
