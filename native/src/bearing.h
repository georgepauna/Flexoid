#pragma once
#include "expression.h"

namespace fx {
struct Joint;

/**
 * Body language: how a body carries what its face says. A *bearing* is a posture of the trunk, the shoulders and the
 * head laid over whatever clip plays (a slump, a head on one side, a chest drawn up), with the small motions a
 * feeling has (a tremble, the shake of a laugh, a sigh as it comes on). `BODY_LANGUAGE` says which goes with each
 * expression, so a game that asks for a face can have the body with it, or not: it is off until asked for
 * (`flexoid.express("ashamed", {.body = true})`, or `flexoid.bearing().follow = true` once).
 *
 * It is not a clip and takes nothing from one: the legs, the arms and the hands go on as the clip has them, and the
 * arms hang as they hung when the shoulders come up. Like the face, it is worn on one side: a head goes to the
 * face's own side (`Expression.side`).
 */

/** What a posture is made of, degrees, each over what the clip has. */
inline constexpr int POSTURE_COUNT = 8;
inline constexpr std::array<std::string_view, POSTURE_COUNT> POSTURE = {"nod", "turn", "tilt", "lean", "twist", "sway", "shrug", "hunch"};
/**
 * `nod` the head down (up if less than 0), `turn` it to its own side, `tilt` it ear to that shoulder; `lean` the
 * chest forward (back if less), `twist` it to that side, `sway` it over to that side; `shrug` the shoulders up
 * (dropped if less), `hunch` them forward (drawn back if less). The head is counted from the chest: a chest that
 * leans takes it along.
 */
struct Posture {
  double nod = 0, turn = 0, tilt = 0, lean = 0, twist = 0, sway = 0, shrug = 0, hunch = 0;
  std::array<double, POSTURE_COUNT> all() const { return {nod, turn, tilt, lean, twist, sway, shrug, hunch}; }
};
const Named<Posture>& BEARINGS();
/** The name of a bearing: a key of `BEARINGS`. */
using BearingName = Str;
const List<BearingName>& BEARING_NAMES();

/** A motion that goes on for as long as the feeling does. */
enum class Motion : uint8_t { none, tremble, shiver, chuckle, laugh, sob, pant, reel };
/** A motion made once, as the feeling comes on: a breath let out, a start, a small nod, a toss of the head. */
enum class Onset : uint8_t { none, sigh, start, nod, huff };
/** What the body does with an expression. */
struct BodyLanguage {
  BearingName as;
  /** How much of the bearing and of the motions, 0 to 1. */
  double much = 1;
  Motion move = Motion::none;
  Onset onset = Onset::none;
};
/** The body language of every expression (`EXPRESSIONS`): each has its row. */
const Named<BodyLanguage>& BODY_LANGUAGE();
/** How long a motion made once takes, seconds. */
double ONSET_LENGTH(Onset o);

/**
 * The body language of one character: a Flexoid (`flexoid.bearing`), or anything else with its skeleton.
 * Call `update(dt, expression)` once a frame, after the animation and
 * before anything that goes by where the hands are.
 */
class Bearing {
 public:
  /** A bearing of the person's own, held whatever the face does: one who is always a little bowed. Or none. */
  Opt<BearingName> as;
  /** How much of `as`, 0 to 1. */
  double amount = 1;
  /** Take up what goes with the expression the face is told to wear (`Expression.face`, by `BODY_LANGUAGE`), as much as there is of it. */
  bool follow = false;
  /** How much of what is followed, 0 to 1 and beyond: a small person's body says less, a loud one's more. */
  double much = 1;
  /** The small motions too (a tremble, a laugh, a sigh). Off, the posture alone. */
  bool moving = true;
  /** The side a head goes to: set from the expression where one is given to `update`. */
  Side side = Side::L;
  /** What its own going asks of the trunk, degrees: forward to speed up and back to slow down (`ahead`), into a turn (`aside`, to its left). `Locomotion` sets it. */
  struct { double ahead = 0, aside = 0; } pull;
  /**
   * How far the legs go another way than the clip has them, degrees to the left: half of it in the hips, half in the hip joints, and
   * the back turned that much less. `Locomotion` sets it, for a way it has no gait for.
   */
  double steer = 0;
  /**
   * How far the trunk is brought round to face where the figure does, over hips that a gait has turned, 0 to 1. A gesture that strikes or
   * aims ahead sets it (`ClipInfo.squares`).
   */
  double square = 0;
  /** Off, nothing is laid on the body and what was is taken off. */
  bool on = true;
  /** The posture as it is on the body now, degrees. */
  Posture shown;

  explicit Bearing(Object3D* root, double seed = 0);
  /** Find the bones again: after the character was rebuilt, or the loaded tree changed. */
  void refresh();
  /** Be at once where `update` would come to in time, with no motion on it: for a still picture. */
  void settle(const Expression* face = nullptr);
  void update(double dt, const Expression* face = nullptr, bool now = false);
  /**
   * A knock that whatever plays goes on under: the chest gives way, the head stays behind and is thrown after it, and in half a second
   * both are back. `from`: the side it came from, degrees to the left of where the body faces (0 from in front, 180 from behind);
   * `much`: 0.5 for a tap, 1 for a hard one. Several add up.
   */
  void jolt(double from = 0, double much = 1);

 private:
  using Eight = std::array<float, POSTURE_COUNT>;
  Object3D* root;
  /** Spine, Chest, Neck, Head, the two shoulders and the two upper arms (left, right), or none of them. */
  std::array<Joint*, 8> bones{};
  // what the clip had made of a bone and what was made of it here: as in `world/legs`, and apart from it, so that
  // what is laid on a bone there (a head turned to someone) sits on top of this and comes off by itself
  struct Kept { Quat clip, ours; };
  std::array<Opt<Kept>, 8> mine;
  /** Hips and the two upper legs (left, right), or none of them: what `steer` turns, and whether it did. */
  std::array<Joint*, 3> legs{};
  std::array<Opt<Kept>, 3> going;
  bool steered = false;
  Eight at{}, vel{}, goal{}, out{};
  double t = 0;
  Opt<FaceName> of;
  double since = 0;
  struct { Motion kind = Motion::none; double w = 0; } move;
  bool laid = false;
  struct Jolt { double t, from, much; };
  List<Jolt> jolts;
  void back(int i);
  void backLeg(int i);
  void unsteer();
  void lay(const Eight& p);
};

}  // namespace fx
