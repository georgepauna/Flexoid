#pragma once
#include "gait.h"
#include "weapons.h"

namespace fx::anim {

/**
 * Blows that flow into one another. A blow is written as its moments, a list for each part of the body, so that the hips
 * go first, the chest after them and the hand last; and where one ends the next begins: `next` takes the last moment of
 * each list as the first of the next blow. What is the follow-through of the one is the wind-up of the other, and nobody
 * comes back to standing in between.
 */
struct Blow {
  /** The hips: to the left, up and ahead (leg lengths), their pitch and yaw. */
  List<std::array<double, 6>> hips{};
  /** The back and the chest: pitch, yaw and roll. */
  List<V4> trunk{};
  /** The weapon, in the fist that leads. */
  List<Station> arm{};
  /** The arm that has no part in it: raise, swing, elbow, twist, and how far its shoulder is up. */
  List<std::array<double, 6>> free{};
  /** A foot that is put down somewhere else: from when to when, how far to the left and ahead (leg lengths), and its yaw. */
  struct Step { Hand side; double from, to, x, z, yaw; };
  List<Step> steps{};
  /** How far the heels are up, left and right, in degrees. */
  List<V3> heels{};
};
/** A blow and where the feet are as it begins: how far to the left and ahead, and their yaw. */
struct Moved { Blow blow; PerHand<V3> feet; };

namespace blows {

/** Standing easy with the weapon as it is carried (`WEAPONS`): where the first blow of a chain comes from and the last goes back to. */
Moved from(const Struck& s, double elbow = 26);
/** A blow that begins as another ends. */
Moved next(const Moved& before, const Blow& b);
/** The body of a blow at its moments, with the weapon in the hands as `held` has it. */
PoseFn fights(const Moved& m, Fn<void(Pose&, const Struck&, double)> held);
/** What a blow has in the hands, and how. */
using Held = Fn<void(Pose&, const Struck&, double)>;
void oneHanded(Pose& p, const Struck& b, double t);
/** Both fists on a haft, the other one a fist's breadth nearer its end; its elbow is out to its side and down. */
void twoHands(Pose& p, const Struck& b, double t);
/** A staff in the rear fist and, as far as `lead` says, in the other one too: how far that has come to it. Where its elbow is goes with the shaft: out while it is up. */
Held staff(Fn<double(double)> lead);

}  // namespace blows

const Named<ClipDef>& STRIKES();

}  // namespace fx::anim
