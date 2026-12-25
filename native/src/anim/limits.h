#pragma once
#include "../base.h"
#include "../core/bones.h"
#include "../three/math.h"

namespace fx::anim {

/**
 * How far a human body bends, joint by joint, in degrees: what a supple, trained body reaches, and a margin of a
 * tenth or so on top (the figures are athletes and the style is drawn large). Every bone rests unturned in the
 * T-pose, so a bone's own rotation is the joint's angle and can be read straight off: each joint is taken apart into
 * the turns anatomy names (`measure`), and each has its range here.
 *
 * | joint | what | from | to | a body does about |
 * |---|---|---|---|---|
 * | neck (neck + head) | `nod`: chin down + / back - | -85 | 75 | 60 down, 75 back |
 * | | `tilt`: ear to shoulder | -50 | 50 | 45 |
 * | | `turn` | -95 | 95 | 80 |
 * | spine (both bones) | `bend`: forward + / back - | -40 | 95 | 85 forward, 30 back |
 * | | `side` | -42 | 42 | 35 |
 * | | `twist` | -52 | 52 | 45 |
 * | collar (shoulder bone) | `shrug`: any way | 0 | 40 | 30 up, 10 down, 20 forward or back |
 * | shoulder (upper arm on the chest) | `behind`: the arm back of the body's own plane | | 65 | 60 hanging, 45 at shoulder height |
 * | | `across`: past the middle of the chest | | 55 | 45 |
 * | | `roll`: the upper arm about itself | -115 | 115 | 90 either way |
 * | elbow | `flex` | -8 | 162 | 0 to 150 |
 * | | `side`: it is a hinge | -6 | 6 | 0 |
 * | forearm (elbow + wrist) | `turn`: palm up or down | -100 | 100 | 85 either way |
 * | wrist | `bend`: palm side or back | -95 | 95 | 85, 75 |
 * | | `side` | -48 | 48 | 20 to the thumb, 40 to the little finger |
 * | hip (thigh on the pelvis) | `flex`: forward + / back - | -45 | 140, 118 with the knee straight | 125 knee bent, 90 straight, 25 back |
 * | | `out`: away from the other leg + / across - | -40 | 68 | 50 out, 30 across |
 * | | `roll`: the thigh about itself, knee out + | -60 | 65, 88 with the thigh up and the knee bent (`rollMost`: sat cross-legged, where a bent knee lets the shin turn as well) | 45, 50 |
 * | knee | `flex` | -3 | 160 | 0 to 150, 160 sat on the heels |
 * | | `side`: it is a hinge | -3 | 3 | 0 |
 * | ankle | `point`: toes down + / up - | -42 | 68 | 55 down, 30 up (38 in a deep squat) |
 * | | `roll`: sole in or out | -40 | 40 | 35, 25 |
 * | | `turn`: the foot about the shin (what a bent knee lets the shin turn is counted here); of its own will it turns `ANKLE_TURN`, and the thigh turns in its socket for the rest | -48 | 48 | 40 |
 * | toes | `curl`: down + / up - | -95 | 45 | 90 up as the heel lifts |
 *
 * A finger only ever curls towards the palm (`Pose.fingers`), and a thumb comes round no further than `OPPOSE` in
 * `pose.ts` takes it (`Pose.hand`), so neither has an entry.
 */
struct Range {
  /** Which joint, without its side: `neck`, `spine`, `collar`, `shoulder`, `elbow`, `forearm`, `wrist`, `hip`, `knee`, `ankle`, `toes`. */
  std::string_view joint, what;
  double min = 0, max = 0;
};

inline constexpr Range JOINT_LIMITS[] = {
  {"neck", "nod", -85, 75}, {"neck", "tilt", -50, 50}, {"neck", "turn", -95, 95},
  {"spine", "bend", -40, 95}, {"spine", "side", -42, 42}, {"spine", "twist", -52, 52},
  {"collar", "shrug", 0, 40},
  {"shoulder", "behind", -90, 65}, {"shoulder", "across", -90, 55}, {"shoulder", "roll", -115, 115},
  {"elbow", "flex", -8, 162}, {"elbow", "side", -6, 6},
  {"forearm", "turn", -100, 100},
  {"wrist", "bend", -95, 95}, {"wrist", "side", -48, 48},
  {"hip", "flex", -45, 140}, {"hip", "out", -40, 68}, {"hip", "roll", -60, 65},
  {"knee", "flex", -3, 160}, {"knee", "side", -3, 3},
  {"ankle", "point", -42, 68}, {"ankle", "roll", -40, 40}, {"ankle", "turn", -48, 48},
  {"toes", "curl", -95, 45},
};
/** With the knee straighter than `STRAIGHT` degrees the back of the thigh stops the hip here. */
inline constexpr double STRAIGHT = 35, HIP_STRAIGHT = 118;
/** How far out a thigh turns about itself, degrees, by how far it is up (`flex`) and the knee bent: the ligaments that stop it are slack in a hip that is bent, and a bent knee lets the shin go further yet. */
double rollMost(double flex, double knee);
/** The range of one turn of one joint. */
const Range& rangeOf(std::string_view joint, std::string_view what);

/** One turn of one joint, as it is. */
struct Turn {
  /** `neck`, `spine`, `left shoulder`, `right knee` … */
  Str joint, what;
  double value = 0;
  Range range;
};
/** A turn that is out of its range, and by how many degrees. */
struct Strain : Turn {
  double over = 0;
};

/** A bone's rotation against its parent, as a clip's frame or a live skeleton has it. */
using BoneTurns = Fn<Quat(Bone)>;
/**
 * Every joint's turns, read from the bones' own rotations. The hip's range is the narrower one where the knee is straight.
 */
List<Turn> measure(const BoneTurns& get);
/** The turns that are out of their range by more than `slack` degrees, worst first. */
List<Strain> strains(const BoneTurns& get, double slack = 0.5);
/** The same of anything that has bones (a `Flexoid`, an exported skeleton by name; `getBone` gives a node with a `quaternion`): what a run-time layer made of the pose. */
template <class F> List<Strain> withinLimits(F& f, double slack = 0.5) {
  return strains([&f](Bone bone) { return f.getBone(bone)->quaternion; }, slack);
}

/** How near its end a range begins to give, degrees. */
inline constexpr double SOFT = 9;
/**
 * A value brought into a range without a corner: untouched until `SOFT` degrees from an end, eased over those so that
 * it comes to the end and never past it, however far out it was asked.
 */
double eased(double v, double min, double max, double soft = SOFT);

/** The spine's two bones brought into what a back does. */
bool clampSpine(Quat& spine, Quat& chest);
/** The neck and the head brought into what a neck does. */
bool clampNeck(Quat& neck, Quat& head);

/**
 * An arm that is posed by its angles brought into what a shoulder, an elbow and a wrist do: the upper arm no further
 * behind the body or across it than it goes, not wrung about itself, the elbow a hinge that opens to straight and
 * folds to 162, the wrist within its bend. `collar` is left as it is but for its size. The hand moves with it: an arm
 * that is sent to a point (`reach`) is not for this.
 */
bool clampArm(bool right, Quat& collar, Quat& upper, Quat& lower, Quat& hand);
/**
 * The first half of `clampArm`: the collar bone and the upper arm. `soft: 0` holds only what is past the range and
 * leaves alone what is inside it, however near its end (an arm solved to a point is not to be moved off it for that).
 */
bool clampShoulder(bool right, Quat& collar, Quat& upper, double soft = SOFT);
/**
 * The second half, which moves no wrist far and is for every arm, sent to a point or not: the elbow made the hinge it
 * is (two answers blended are not one), no further folded than it folds, the forearm's turn and the wrist's bend
 * within what they do. `wrist: false` leaves the forearm's turn and the wrist alone (a hand solved onto a handle
 * has had its own limits, and turning it afterwards would take its grip off the thing); `soft: 0` holds only what
 * is past the range and leaves alone what has been eased into it already.
 */
bool clampForearm(bool right, Quat& lower, Quat& hand, bool wrist = true, double soft = SOFT);

/**
 * The least a knee's angle may leave between hip and ankle, as a share of the two bones' lengths: a leg (or an arm)
 * solved to a point no nearer than this folds no further than `most` degrees.
 */
double leastReach(double upper, double lower, double most);

/**
 * How far an upper arm (its rotation against the chest, collar bone and all) is past what a shoulder does, degrees:
 * behind the body, across it, or turned about itself. 0 inside its ranges. What an arm solved to a point asks of its
 * elbow's side: the side that leaves this 0 is one the shoulder has.
 */
double shoulderOver(const Quat& arm, bool right);
/** How far an upper arm (its rotation against the chest, collar bone and all) is turned about itself beyond what it turns there, degrees: 0 within its range, and signed for the left arm (the right's is seen as the left). */
double shoulderWrung(const Quat& arm, bool right);
/**
 * How far past their ranges a forearm's turn and a wrist's bend are, degrees, added up: 0 where the hand is held as a
 * hand can be. The same hand in the world is another wrist for another turn of the forearm under it: what is a bend
 * the wrist has with the forearm turned one way is a bend sideways it does not have with it turned another.
 */
double wristStrain(bool right, const Quat& lower, const Quat& hand);
/**
 * The turn of a hand about the forearm's length given to the forearm's own bone: a hand is turned over by the forearm,
 * and the wrist only bends. Both stay where they are in the scene.
 */
void forearmTakes(Quat& lower, Quat& hand);
/** A wrist's easy range, degrees: what it bends to with a thing in the hand before the hand's own turn gives instead. */
inline constexpr struct { double bend = 50, side = 22; } WRIST_EASY;
/** A hand brought into the wrist's easy range (`WRIST_EASY`), by its bend and its bend sideways alone. Gives true if it moved it. */
bool easeWrist(bool right, Quat& hand);
/** How far a forearm's own bone is turned about itself, degrees (the wrist's bone has the rest of the forearm's turn). */
double forearmTurn(const Quat& lower);
/** How far a thigh is turned about itself against the pelvis, degrees, knee out +: the left leg's, or the right's seen as the left. */
double hipRoll(const Quat& thigh, bool right);
/** How far a thigh is up against the pelvis, degrees: forward +. */
double hipFlex(const Quat& thigh);
/** How far a foot is pointed against its shin, degrees: toes down +, up -. */
double anklePoint(const Quat& foot);
/**
 * How far a foot turns on its shin before the thigh turns in its socket after it, degrees. A leg turns at the hip: the
 * range of the ankle's `turn` is what a foot can be wrung to (a body lying limp, a kick), not what a standing leg uses.
 */
inline constexpr double ANKLE_TURN = 15;
/** How far a foot is turned about its shin, degrees. */
double ankleTurn(const Quat& foot);
/**
 * A foot against its shin brought into what an ankle does (pointed, rolled, turned), and the toes into what toes do.
 * `firm`: a foot that stands: its turn is stopped at `ANKLE_TURN` and left alone short of it (held frame after frame,
 * easing would let it creep).
 */
bool clampFoot(Quat& foot, Quat& toes, bool firm = false);

/** Off for a look at what the clips themselves ask (`scripts/dev/limits.ts --asked`): the solver then lets every joint go where it is sent. */
struct Limiting { bool on = true; };
extern thread_local Limiting limiting;

}  // namespace fx::anim
