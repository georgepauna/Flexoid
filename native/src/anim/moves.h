#pragma once
#include "gait.h"

namespace fx::anim {

/** Where the trunk is, for placing a leg from it: hips offset (leg lengths) and pitch. */
struct Trunk { double y = 0, z = 0, pitch = 0; };
/** A foot from the hips: how far down and forward along the trunk, how far out, and the foot's own pitch and yaw. */
struct FromHips { double down = 0, fwd = 0, out = 0, pitch = 0, yaw = 0; };

/**
 * A foot placed from the hips instead of from the floor, for a body that is
 * lying down or turning over in the air: `down` and `fwd` are along the
 * trunk's own down and forward (leg lengths; 1 down is a straight leg), and
 * `pitch` is the foot's own (+ = pointed).
 */
FootPose legFrom(Hand side, const Trunk& hips, const FromHips& leg);

FootPose footMix(const FootPose& a, const FootPose& b, double k);

/**
 * Where the hips are on a body that turns head over heels. It turns about the middle of its weight, not about its
 * hips: that middle is above the hip joints, further up and forward in a ball (`tuck` 0..1), so the hips go round it.
 * `c` is how high the weight is from where it is standing (leg lengths), `pitch` the turn.
 */
Trunk turned(double c, double pitch, double tuck);

const Named<ClipDef>& MOVES();

}  // namespace fx::anim
