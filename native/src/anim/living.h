#pragma once
#include "pose.h"

namespace fx::anim {

/**
 * What a body does that does nothing: for the clips somebody stands, sits or waits in. No part of it is a sine. A look goes
 * somewhere, stays there and comes back, the head first and the chest after it; the weight stays on one leg until that is
 * tired of it, and then goes over all at once, through the knees; a breath is drawn in quicker than it is let out.
 */

/** The breath at `u` of a loop that has `n` of them: -1 let out, 1 full. In quicker than out, and a rest before the next. */
double breath(double u, double n);

/** Where a look is by now (`looks`), degrees. */
struct Look { double yaw = 0, up = 0, chest = 0, hips = 0; };
/** Looks about: `{seconds, to the left, up}` in degrees, each held until the next: `const auto look = looks(6, {{0, 0, 0}, {1.4, 24, 2}});`. The head goes there (the more the slower), the chest a share of the way after it. */
Fn<Look(double u)> looks(double D, const List<V3>& keys);

/** Where the weight is by now (`shifts`): `k` is where it is, `dip` 0..1 how far it is on its way: the knees give as it goes over. */
struct Shift { double k = 0, dip = 0; };
/** The weight from one leg to the other: `{seconds, k}`, k as for `weigh`. */
Fn<Shift(double u)> shifts(double D, const List<V2>& keys);

/** A look laid over the pose: the head has `share` of it by itself and the trunk brings the rest. */
void lookWith(Pose& p, const Look& look, double trunk = 0.3, double hips = 0.08);
/** A shift of the weight laid over the pose. */
void shiftWith(Pose& p, const Shift& s, double down = 0.014);

/**
 * The weight over one foot, added to what the pose has: `k` + is onto the left foot, − onto the right, and 1 an easy
 * stand with all of it there. The hips go across and a little down, the pelvis drops on the side that is let go, and
 * the spine curves back over it: the shoulders tip the other way and the head stays upright.
 */
void weigh(Pose& p, double k);

/**
 * Light on the feet: laid over a stance (`guard`) that is held through a loop, as somebody stands who may be hit. The knees
 * give and take, never twice as deep; the weight goes from the front foot to the back one and the heels with it, the
 * shoulders roll against that and the head stays off the line of a blow. All of it is nothing at the start of the loop, where
 * a draw ends and a blow begins. Gives what the hands add to where they are held, `{to the left, up, ahead}` of each.
 */
PerHand<V3> lively(Pose& p, double u, double k = 1);

}  // namespace fx::anim
