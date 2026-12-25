#pragma once
#include "gait.h"

namespace fx::anim {

/*
 * The body behind the arms. A clip says what the hands do; a body that does it is never still from the waist down: the
 * hips go back as an arm goes out, a little before it does, the weight goes over the other leg, the shoulder of the hand
 * that reaches comes forward and the trunk after the hips, the knees give as a quick move starts and stops, and a pose
 * that is held is breathed in. This is laid under every clip as it is baked (`bodily`), as much of it as the clip leaves
 * out: one whose own hips and chest already move gets none, a clip that travels, lies or hangs neither.
 *
 * What the hands are at stays where the clip has it (`Pose.written`): the trunk moves under the arms, not with them.
 */

/**
 * The layer for one clip as it is baked: `write` poses its frame `i` of `n`, `dt` seconds apart. Empty for a clip that
 * needs none; otherwise what to lay under the pose of a frame once it is written.
 */
Fn<void(Pose& p, int i)> bodily(const ClipDef& def, int n, double dt, const Fn<Pose&(int i)>& write);

}  // namespace fx::anim
