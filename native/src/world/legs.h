#pragma once
#include "../anim/reach.h"
#include "../core/bones.h"
#include "../three/scene.h"

namespace fx::world {

using anim::Reacher;

/** What the run-time posing here needs of a character: a `Flexoid` is one, and so is anything else with a `getBone`. */
struct Legged {
  Fn<Object3D*(Bone)> getBone;

  Legged() = default;
  template <class F> requires(!std::is_same_v<std::remove_cv_t<F>, Legged> && requires(F& f) { f.getBone(Head)->quaternion; })
  Legged(F& f) : getBone([body = &f](Bone bone) { return body->getBone(bone); }) {}
};

/** Gives a bone back to its clip where the clip has not taken it back by itself. Call before reading what the clip made of it. */
void clipsOwn(Object3D* bone);
/** Notes what was made of a bone here, and what the clip had: `was` is its turn (or its place) before the change. */
void madeOf(Object3D* bone, const Quat& was);
void madeOf(Object3D* bone, const Vec3& was);
/** Whether a bone is still as it was last made here (`madeOf`): neither its clip nor anything else has written it since. */
bool stillOurs(const Object3D* bone);
void forget(Object3D* bone);

/** What the last `stepTo` of this thread left undone: how far short of the turn it was sent the foot is, radians about the scene's up (the leg has no more to give). */
struct Stepped { double shortBy = 0; };
extern thread_local Stepped stepped;

/** Turns a bone in the scene's frame, whatever its parents are doing. (An upper arm turned so wants `Figure::turnShoulders` after it; `handTo` sees to that itself.) */
void turnBone(Object3D* bone, const Quat& by);

/** A leg's thigh, shin and foot. */
std::array<Object3D*, 3> leg(const Legged& f, Side side);

/** Gives a leg back to its clip: after the last `stepTo`. */
void stepEnd(const Legged& f, Side side);

/**
 * Takes an ankle to a point in the scene, over whatever the clip has made of the leg: after `update`, every frame it
 * should hold, and `stepEnd` after the last. The knee bends in the plane the clip has it in (it goes on pointing where
 * it pointed), and the foot keeps the turn the clip gave it, or is turned on from that by `turn` (a quaternion in the
 * scene's frame: the sole laid to a slope, a foot that stays as the body turns over it). A foot turned further from
 * its shin than an ankle turns has the thigh turned in its socket after it, knee and all, as far as the hip goes;
 * what neither gives is left in `stepped.shortBy`. Past the leg's length the leg is straight toward the point. Gives back how
 * far the ankle still is from where it was sent. The bones' world matrices must be up to date for the leg's parent.
 */
double stepTo(const Legged& f, Side side, const Vec3& ankle, const Opt<Quat>& turn = {});

/** Moves a bone by a step in the scene's frame (the hips let down so both feet reach), over what the clip has it at. */
void shiftBone(Object3D* bone, const Vec3& by);

/** Whatever says which way a body's left, up and ahead are in the scene: the character's own object, or a frame made for it (its `matrixWorld`, which has to be up to date). */
struct Framed {
  const Mat4& matrixWorld;
  Framed(const Mat4& m) : matrixWorld(m) {}
  Framed(const Object3D& o) : matrixWorld(o.matrixWorld) {}
  Framed(const Object3D* o) : matrixWorld(o->matrixWorld) {}
  template <class T> requires std::is_base_of_v<Object3D, T> Framed(const std::shared_ptr<T>& o) : matrixWorld(o->matrixWorld) {}
};
/**
 * Leans the trunk from the waist over what the clip has made of it: `back` degrees backwards (a load in the arms),
 * `aside` degrees to the body's left (away from a pail in the right hand), and turns it there `turn` degrees to its
 * left before it leans (a body that turns to someone where its feet cannot), about the up of `about` where that is
 * not the root's (one that lies turns about its own length). After `update`, every frame; all 0 gives the trunk back
 * to the clip. `root` is the character's own object: its axes are the body's.
 */
void leanTrunk(const Legged& f, const Framed& root, double back, double aside, double turn, const Framed& about);
inline void leanTrunk(const Legged& f, const Framed& root, double back, double aside = 0, double turn = 0) { leanTrunk(f, root, back, aside, turn, root); }

/**
 * Turns the chest over what the clip has made of it: `yaw` degrees to the body's left about the vertical (a shoulder
 * taken back out of someone's way), `aside` degrees leant to its left. The chest, not the waist, so that it sits on
 * top of `leanTrunk`. After `update`, every frame; 0, 0 gives the chest back to the clip. `over`: on top of what has been
 * laid on the chest in this frame already (an `Aimer`), which stays.
 */
void turnChest(const Legged& f, const Framed& root, double yaw, double aside = 0, bool over = false);
/** Turns the head over what the clip has made of it, to look at someone: `yaw` degrees to the body's left, `down` degrees. As `turnChest`. `share`: how much of that is the neck's, 0 to 1. */
void turnHead(const Legged& f, const Framed& root, double yaw, double down = 0, double share = 0);

/** How a hand is to be where `handTo` sends it: as for `reachTo` (`anim/reach.h`), and what only `handTo` minds. */
struct HandHow {
  /** The turn the hand is to have in the scene. */
  Opt<Quat> turn = {};
  /** The side the elbow is to be on: a direction in the scene, off the line from shoulder to wrist. */
  Opt<Vec3> pole = {};
  /** It is the wrist that goes to the point, not the grip. */
  bool wrist = false;
  /** The turn is one the hand has to have: the wrist bends as far as a wrist bends before the hand gives. Otherwise it gives at what a wrist bends to easily. */
  bool firm = true;
  /** The `turn` is had as given, whatever the weight. */
  bool whole = false;
  /** The elbow on the side this arm's last solve put it. */
  bool again = false;
  /** The side the elbow is on, whatever else: a direction in the scene, off the line from shoulder to wrist. */
  Opt<Vec3> pin = {};
  /** The side the elbow was on in the frame before, and how far round from it it may be in this one, radians: both or neither. */
  Opt<Vec3> near = {};
  Opt<double> most = {};
};
/**
 * `reachTo`, for a hand laid on a thing in the world (a rung, an edge, the side of a box): the hand goes there with a
 * forearm and a wrist a body has. Where the turn the hand was to have asks more of the wrist than it gives, it is the
 * hand's turn that changes and the grip that still goes to the place, not the hand that is left short of it. End with
 * `handEnd`, not `reachEnd`.
 *
 * The arm is solved as a whole for the hand: the elbow goes round to where the forearm lies along the hand
 * (`reachTo`), the forearm turns the hand over, and the wrist bends what is left. `firm` says the turn is one the
 * hand has to have (it lies on something that does not move for it, or what it holds has to stay the way up it is):
 * the wrist then bends as far as a wrist bends before the hand gives. Otherwise it gives at what a wrist bends to
 * easily, and what is in the hand goes with it.
 *
 * On its way (a `weight` short of 1) the hand comes round on its own forearm: the wrist is as far between how the
 * clip bends it and how it is bent there as the hand is between the two places, and the forearm has turned over that
 * much. Going from the one turn to the other in the scene, while the arm under the hand swings, would take the wrist
 * through bends that neither end has.
 *
 * `near` and `most`: the side the elbow was on in the frame before (what `elbowOf` said after that frame's `handTo`)
 * and how far round from it it may be in this one, radians: whoever solves an arm frame after frame says so, and the
 * elbow then swings to a new side over some frames where the place asks it far round at a stroke. It is what the
 * whole of the solve comes to that is held to that, not each pass of it: the arm is solved free, and where that has
 * the elbow further round than it may go, solved again with the elbow where it gets to (`pin`). So an arm that has
 * come to rest is the same arm however little time a frame has, and with `most` 0 (a game that is paused) it is the
 * arm of the frame before.
 */
double handTo(const Reacher& f, Hand hand, const Vec3& target, double weight = 1, const HandHow& how = {});
/** The arm as its clip has it, between one `handTo` and the next: to see where the clip alone has the hand. */
void handClear(const Reacher& f, Hand hand);
/** Gives an arm `handTo` had back to its clip. */
void handEnd(const Reacher& f, Hand hand);
/**
 * An arm as its clips have it made into what an arm does, where a clip faded into another leaves it otherwise (two
 * elbows each folded on its own axis, mixed, are an elbow bent sideways). Call after `update`, each frame it is to hold.
 */
void armWithin(const Legged& f, Hand hand);

/**
 * A thigh against its pelvis brought into what a hip does (`anim/limits.h` reads it the same way): how far forward or back,
 * how far out or across, and how far turned about itself. `knee`: how far the knee is bent, degrees; straight, the back
 * of the thigh stops the hip sooner. Gives true if it moved it.
 */
bool clampHip(bool right, Quat& thigh, double knee);
/**
 * A thigh as its clips have it made into what a hip does, where a clip faded into another leaves it otherwise. Call
 * after `update`, each frame it is to hold.
 */
void legWithin(const Legged& f, Side side);

}  // namespace fx::world
