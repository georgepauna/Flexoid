#pragma once
#include "gait.h"

namespace fx::anim {

/**
 * Down and not dead: falls onto the front and to the side beside the one onto the back (`Knockdown`), how somebody lies there who
 * is alive, getting up from each, being helped up by another, and the fall that is the last.
 */

/** Where somebody stands who helps another up, from the spot of the one on the ground: this far to its left and ahead (metres), turned this many degrees to its left; by how that one lies. Always with the head of the one on the ground to the helper's right. */
struct HelpPlace { double left, ahead, yaw; };
inline constexpr struct { HelpPlace back{0.68, -0.14, -90}, front{-0.68, 0.69, 90}, side{0.14, 0.68, 180}; } HELP_UP;

/** A leg along the hips' own axes: `down` (1 is a straight leg), `fwd`, `out`, and the foot's pitch from there. */
struct Leg { double down, fwd = 0, out = 0, pitch = 0; };
/** A foot placed from the hips of a body however that lies, along its own axes; its pitch and yaw are counted from there as well (`FootPose.along`). After `p.hips`. */
FootPose legOf(const Pose& p, Hand side, const Leg& leg);
/** A place in metres whoever plays it, for a reach of that side. */
V3 spot(const Pose& p, Hand side, const V3& v);
/** Flat on the back: `b` the breath, `up` how far the head and the shoulders are lifted, `look` where the head is turned (degrees to the left), `hurt` the right hand gone to the side that hurts. */
void onBack(Pose& p, double b = 0, double up = 0, double look = 28, double hurt = 0);

const Named<ClipDef>& FALLEN();
const Named<List<ClipMark>>& FALLEN_MARKS();

}  // namespace fx::anim
