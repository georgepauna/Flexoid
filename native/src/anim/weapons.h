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
/** The arm of a blow, and the weapon in a fist that keeps hold of it. `mix`: how far the arm has gone over to it from how it is posed. `turned`: a dagger that points out of the fist past the little finger; `blade` is still where its point goes. */
void strikes(Pose& p, Hand side, const Struck& b, double mix = 1, bool turned = false);

/** A one-handed weapon drawn and low: the fist by the hip and off it, the thing out ahead and down, a little to its own side, clear of a knee that comes up. */
inline constexpr Struck LOW_BLADE{.fist = {-0.31, -0.37, 0.11}, .blade = {-0.2, -0.3, 0.93}, .edge = {0, -0.95, -0.3}, .elbow = {-0.45, -0.3, -1}};
/** A dagger the other way up in the fist: that before the hip, the blade down from it and back along the thigh. */
inline constexpr Struck LOW_REVERSED{.fist = {-0.33, -0.22, 0.2}, .blade = {-0.16, -0.94, -0.3}, .edge = {0.05, -0.3, 0.95}, .elbow = {-0.7, -0.8, -0.8}};
/** A shield on its arm: the forearm level and out from the ribs, the board to that side and a little ahead. */
inline constexpr Struck ON_ARM{.fist = {0.38, -0.19, 0.2}, .blade = {0.04, 1, 0.02}, .edge = {0.9, -0.04, 0.44}, .elbow = {0.3, -1, -0.5}};
/** A staff upright at the side, its foot off the ground by a hand or two and out ahead, clear of a leg that goes sideways. */
inline constexpr Struck UPRIGHT{.fist = {-0.38, -0.17, 0.34}, .blade = {0.13, 1, -0.1}, .edge = {-0.65, -0.05, 0.75}, .elbow = {-0.6, -1, -0.4}};
/** A two-handed weapon over the shoulder of the hand that leads, both fists on the haft before the breast. */
inline constexpr Struck SHOULDERED{.fist = {-0.11, 0.04, 0.33}, .blade = {-0.32, 0.72, -0.62}, .edge = {-0.1, 0.62, 0.78}, .elbow = {-0.8, -1, -0.2}};
/** How far down the haft from the leading fist the other one is, metres: a fist's breadth. */
inline constexpr double SECOND = 0.095;
/** The stances that carry a weapon. */
const Named<ClipDef>& WEAPONS();

}  // namespace fx::anim
