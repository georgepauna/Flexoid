#pragma once
#include "pose.h"

namespace fx { struct TossWay; }  // works.h (which has gait.h, and that this)

namespace fx::anim {

struct ClipToss;  // gait.h

/** What a clip sits the body on, for a game that brings the chair, the vehicle or the mount. */
struct SeatInfo {
  /** 'chair': a seat with the feet on the floor in front of it. 'ground': the floor itself. 'saddle': astride, with the feet off the ground. */
  Str on{};
  /** What the clip was drawn for, in a few words. */
  Str thing{};
  /** The hands are on a wheel: its middle and radius are worked out for each body. */
  bool wheel = false;
  /** The hands work at a desk or a table: the middle of the paper on its top (left, up, ahead), in metres for a 1.75 m figure. `ClipContacts.desk` has it for each body. */
  Opt<V3> desk{};
};

/**
 * Where one character touches what it sits on in a clip, in its own space: metres from the spot on the floor
 * it stands on, x to its left, y up, z ahead (the flexoid's own object's space; in a loaded file, the scene's root).
 * Taken at the start of the loop, from the bare body: clothes add their thickness.
 */
struct ClipContacts {
  /** The top of the seat under the middle of the hips: a chair's seat, the saddle, the floor. */
  V3 seat{};
  /** A chair: how far forward of `seat` the thighs lie on it. A seat this deep ends at the back of the knees. */
  Opt<double> depth{};
  /** A saddle: how far the seat goes up and down from `seat` over the loop. */
  Opt<double> bounce{};
  /** A chair: the hindmost point of the back, where a backrest would meet it. */
  Opt<V3> back{};
  struct Sole { V3 heel{}, ball{}; };
  /** Under each foot, on its sole: below the ankle, and below the ball of the foot (where a pedal or a stirrup goes). */
  PerHand<Sole> feet{};
  /** Each hand's grip point: on the thighs, on the wheel's rim, on the reins. On the ground, the spot of the floor under the palm. */
  PerHand<V3> hands{};
  struct Wheel { V3 at{}; double radius = 0; };
  /** The wheel the hands are on: its middle and the radius of its rim. It stands upright, facing the driver. */
  Opt<Wheel> wheel{};
  /** The top of the desk worked at, under the middle of the paper. The hand that holds the paper lies on a top this high, and the pen's point comes down on it. */
  Opt<V3> desk{};
  /** A saddle: the room between the legs at the knees, inner side to inner side, which is how wide the mount's back may be there. */
  Opt<double> girth{};
};

/** The shoulder's own bones of a frame set from its upper arms (`TURN_BONES`): they are never posed, only derived. */
void turnArms(std::array<Quat, BONE_COUNT>& q);

/** Every bone's place and turn in the character's space (`boneFrames`), by `Bone`. */
struct BoneFrames {
  std::array<Vec3, BONE_COUNT> at;
  std::array<Quat, BONE_COUNT> q;
};
/** Every bone's place and turn in the character's space, for one solved frame. (Sets the frame's shoulder bones, `turnArms`.) */
BoneFrames boneFrames(Frame& frame, const Rig& rig);

/**
 * The two ends of each way of a clip's tossed things (`ClipInfo.tossed`) on one body: where the grip point of the hand
 * that lets go is as it does, and that of the hand that has it next, with their turns, in the character's space.
 * `grips`: each hand's grip point's own turn in each frame, where the clip gives it one (an empty list where it gives none).
 */
List<List<TossWay>> tossWays(const List<ClipToss>& tossed, const Rig& rig, List<Frame>& frames, const Floats& times, const PerHand<List<Opt<Quat>>>& grips, double duration);

/** The contacts of a seated clip for one body, from its solved frames (the first is the start of the loop). */
ClipContacts seatContacts(const SeatInfo& seat, const Rig& rig, List<Frame>& frames);

}  // namespace fx::anim
