#pragma once
#include "gait.h"

namespace fx::anim {

/**
 * Weapons: how a blow is written, and the stances that carry one. A blow is a way of the fist and a way of the blade, and
 * the arm is what the two leave it: written by its joints a fist comes to lie across the handle, and the handle goes
 * through the fingers.
 */

/** A moment of a blow: when, where the fist is (`Reach.space` "body": metres from the chest joint and square to the world, but here x is to the figure's left), which way the blade points and which way its edge faces, and where the elbow is, if not where it was. */
struct Station {
  double t;
  V3 fist, blade, edge;
  Opt<V3> elbow{};
};

/** Through keys at their times on one line without a corner, and without going past a key where the way turns back. */
Fn<double(double)> through(List<V2> keys);

/** What a blow asks of the arm that strikes it, at a moment. */
struct Struck {
  V3 fist, blade, edge, elbow;
};
/** A blow by its stations. Between two of them the blade goes round as it would by itself: put one wherever it is to go another way. */
Fn<Struck(double)> blow(const List<Station>& stations);
/** The arm of a blow, and the weapon in a fist that keeps hold of it. `mix`: how far the arm has gone over to it from how it is posed. */
void strikes(Pose& p, Hand side, const Struck& b, double mix = 1);

/** How far down the haft from the leading fist the other one is, metres: a fist's breadth. */
inline constexpr double SECOND = 0.095;
/** The stances that carry a weapon. */
const Named<ClipDef>& WEAPONS();

}  // namespace fx::anim
