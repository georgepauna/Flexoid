#pragma once
#include "../core/rig.h"
#include "../three/scene.h"
#include "pose.h"

namespace fx::anim {

/** What `reachTo` needs of a character: a `Flexoid` is one, and so is anything else with a `getBone`, `grips` and perhaps a `rig`. */
struct Reacher {
  Fn<Object3D*(Bone)> getBone;
  PerHand<Object3D*> grips;
  /** The body the arm is on, where it is known: how wide and how deep its ribs are and how big its head, for the arm to keep out of. */
  const Rig* rig = nullptr;

  Reacher() = default;
  template <class F> requires requires(F& f) { f.getBone(Head)->quaternion; f.grips[Hand::L]->quaternion; }
  Reacher(F& f) : getBone([body = &f](Bone bone) { return body->getBone(bone); }), grips{f.grips[Hand::L], f.grips[Hand::R]} {
    if constexpr (requires { f.rig.dims; }) rig = &f.rig;
  }
};

/**
 * How far round the elbow has had to go, at most, from the side it would have been on, for the sake of what the arm
 * keeps to (the shoulder's range, out of the trunk, no wing): radians, of every solve of this thread since `most` was last
 * set to 0. An arm that is asked a long way round is on its way to a place no arm goes to easily (behind its own back,
 * into its own armpit): whoever sends a hand can ask first and not send it.
 */
struct Forced { double most = 0; };
extern thread_local Forced forced;

/** Where a solve of an arm had its elbow: the side of the line from shoulder to wrist, and that line, in the scene. */
struct Elbowed { Vec3 side, line; };
/** Where the last `reachTo` of an arm put its elbow: the side of the line from shoulder to wrist it is on, and that line, both in the scene. What a later solve is given as `pin` to keep it there. */
Opt<Elbowed> elbowOf(const Reacher& f, Hand hand);

/** Gives an arm back to its clip, where the clip has not taken it back by itself: after the last `reachTo`. */
void reachEnd(const Reacher& f, Hand hand);
/** The arm as its clip has it, for a look at where the clip alone puts the hand between one `reachTo` and the next (which goes on from there as ever). */
void reachClear(const Reacher& f, Hand hand);

/** How a hand is to be where `reachTo` sends it. */
struct ReachHow {
  /** The turn the hand is to have in the scene. */
  Opt<Quat> turn;
  /** The side the elbow is to be on: a direction in the scene, off the line from shoulder to wrist. */
  Opt<Vec3> pole;
  /** It is the wrist that goes to the point, not the grip. */
  bool wrist = false;
  /** The `turn` is had as given, whatever the weight. */
  bool whole = false;
  /** The elbow on the side this arm's last solve put it. */
  bool again = false;
  /** The side the elbow is on, whatever else: a direction in the scene, off the line from shoulder to wrist. */
  Opt<Vec3> pin;
};
/**
 * Takes a hand to a point in the scene, over whatever the clip has made of the arm: call it after `update`, every
 * frame it should hold, and `reachEnd` after the last (and before measuring where the clip alone has the hand). It is
 * the grip point (the middle of the fist) that goes there, the elbow stays on the side the clip has it, and the hand
 * keeps the turn the clip gave it, so a palm held out stays held out. `weight` is how far of the way it goes (0: the
 * arm is left alone), which is how a reach is eased in and out. Past the arm's length the arm is straight toward the
 * point. Gives back how far the grip point still is from where it was sent.
 *
 * The arm is one a body has (`limits.h`, unless `limiting` is off): the elbow folds no further than it folds, and
 * the upper arm goes no further behind the body or across it than a shoulder takes it, the elbow going round to a
 * side that spares it; and the elbow is carried under the higher of its shoulder and its hand, not winged out over
 * both (unless `pole` says where it is to be), nor inside the trunk. A point that asks more of the shoulder is one
 * the hand does not get to, and what is given back says by how much.
 *
 * `how` is for a hand laid on something: `turn` is the turn the hand is to have in the scene (reached by `weight` as
 * the place is; with `whole`, had as given whatever the weight), `pole` the side the elbow is to be on (a direction in the scene, off the line from shoulder to
 * wrist), and with `wrist` it is the wrist that goes to the point, not the grip.
 *
 * A hand that is to have a `turn` takes the whole arm with it: the elbow goes round the line from shoulder to wrist
 * (out, or in to the body: `SWIVEL`) until the forearm lies along the hand as nearly as it can, so that the
 * wrist is left as little to bend as the place allows. With no `pole` given, that is. `again`: the elbow on the side
 * this arm's last solve put it, for a second solve of the same reach with the turn the hand turned out to have (one
 * that chose its side again from that turn would not agree with the first, and the elbow would wander). `pin`: the
 * side the elbow is on, whatever else (a direction in the scene, off the line from shoulder to wrist): for whoever
 * solves an arm frame after frame and lets the elbow swing to a new side over some frames where the place asks it far
 * round at a stroke (`handTo` with `near` and `most`). The shoulder is still held to its range, and the hand left short.
 */
double reachTo(const Reacher& f, Hand hand, const Vec3& target, double weight = 1, const ReachHow& how = {});

}  // namespace fx::anim
