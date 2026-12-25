#pragma once
#include "story.h"

namespace fx::anim {

/**
 * Things taken from where the body keeps them and put back: a sword from its scabbard, a pistol from its holster,
 * a blade from across the back. Each goes from standing easy into the pose the thing is used from, and back. The hand
 * is sent to the carry point itself (`.space = "carry"`), so it finds the hilt on every body and whatever the outfit;
 * the thing changes from the body to the hand at the `take` mark, and back at `stow`.
 */

/**
 * Part of the way from the pose `p` has to another: every turn, the hips, the feet and the fingers. An arm the other
 * pose sends to a point is sent there as far as `k`. Gives back that other pose, for what is not mixed here.
 */
Pose mixPose(Pose& p, const Fn<void(Pose&)>& to, double k);

/**
 * How far the cloth the outfit lays over a place is held out of the hand's way (`Pose.aside`) at `x` seconds: swept
 * back between `comes` and `there`, as the hand arrives, and fallen back a third of a second after it `leaves`.
 */
inline double heldAside(double x, double comes, double there, double leaves) { return smoothstep(comes, there, x) * (1 - smoothstep(leaves, leaves + 0.34, x)); }

/** A foot taken from one spot to another in a step while k goes 0 → 1: lifted on the way, the toes last off the floor and first on it. */
void stepTo(FootPose& f, const FootPose& a, const FootPose& b, double k, double lift = 0.05);

/** How a thing off the belt is carried, and one about to be hung back: in the fist of an arm that hangs, its top to the front. */
void carried(Pose& p);

/**
 * A slate out of its sleeve: on the flat of the hand before the belly, tipped to the eyes, where `TakeNotes` has its
 * board on the other hand (a take is written for the right hand and played by the hand of the thing's own side).
 */
void heldSlate(Pose& p);

/**
 * A thing taken out: `x` is seconds into it, `care` 0..1 how much the eyes help (putting away takes more than taking out).
 * `back` says it is being run backwards to put the thing away.
 */
using Drawn = Fn<void(Pose& p, double x, double care, bool back)>;
/** A draw run backwards for putting away: {seconds, seconds into the draw} keys. The slow part is finding the mouth. */
PoseFn away(const Drawn& d, const List<V2>& keys, double care = 1);

const Named<ClipDef>& HANDLE();

}  // namespace fx::anim
