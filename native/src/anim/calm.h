#pragma once
#include "gait.h"

namespace fx::anim {

/**
 * The clips are drawn as a comic has them: feet wide, knees bent, the hips thrown out, arms held off the body. A person
 * stands closer and straighter and lets the arms hang. This takes a clip there as it is baked (the `motion` part of a
 * style, `calmOf` it is `by`), as far as that costs the clip nothing: its times, its steps and how far it reaches stay,
 * and so does what the hands are at (`Pose.written`). Empty for a clip that is left as it is.
 */
Fn<void(Pose&)> calming(const ClipDef& def, double by, int n, const Fn<Pose&(int i)>& write);

}  // namespace fx::anim
