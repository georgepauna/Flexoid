#pragma once
#include <unordered_map>

#include "core/bones.h"
#include "core/builder.h"
#include "core/rig.h"

namespace fx::parts { struct Cover; }

namespace fx {

/**
 * A limb that is not there. One leg can end below the knee (`shin`) or above it (`thigh`), one hand at the `wrist`
 * or half way up the `forearm`. The skeleton is the same as ever and every clip plays: the body and what is worn
 * are cut there and closed, and the slots `falseleg`, `falsehand` and `aid` give what is worn or carried instead.
 */
struct Missing {
  Opt<Hand> leg;
  /** Where the leg ends, of `LEG_CUTS`. Default 'shin'. */
  Str legAt;
  Opt<Hand> hand;
  /** Where the arm ends, of `HAND_CUTS`. Default 'wrist'. */
  Str handAt;
};
inline constexpr std::string_view LEG_CUTS[] = {"shin", "thigh"};
inline constexpr std::string_view HAND_CUTS[] = {"wrist", "forearm"};

/** The slots that are for a missing limb, and for walking with one: nothing of them is cut, and nobody gets them by chance. */
inline constexpr std::string_view LIMB_SLOTS[] = {"falseleg", "falsehand", "aid"};

/** A missing limb as given, tidied: only what is known, the defaults filled in, nothing if nothing is missing. */
Opt<Missing> cleanMissing(const Opt<Missing>& m);

/** Where a limb ends, in the rest pose and reference metres. */
struct Stump {
  /** "leg" or "hand", and which of its cuts. */
  Str limb, at;
  Side side = Side::L;
  /** +1 on the character's left, -1 on the right. */
  double sgn = 1;
  /** The tube that is cut (a leg, an arm), where along it, and the tube past it that is gone whole (the foot, the hand): of the rig the stump was made for. */
  const Tube* tube = nullptr;
  double t = 0;
  const Tube* end = nullptr;
  /** The middle of the cut, the way the limb ran on from it, and its mean radius there. */
  Vec3 centre, dir;
  double r = 0;
  /** The bone the stump is on. */
  Bone bone = NO_BONE;
  /** Per bone: true for the bones past the cut, which carry nothing any more. */
  std::array<bool, BONE_COUNT> gone{};
  /** Per bone: true for every bone of the limb, the one the stump is on included. */
  std::array<bool, BONE_COUNT> whole{};
  /** False for a hand gone at the wrist: sleeves are left as they are, and only what was on the hand goes. */
  bool plane = true;
};

/** The stumps of a rig with these limbs missing. The rig must stay where it is while they are used. */
List<Stump> stumpsOf(const Rig& rig, const Opt<Missing>& missing);

/** What the body leaves out for the missing limbs: the same list a part's `covers` gives. */
List<parts::Cover> stumpCovers(const List<Stump>& stumps);

/**
 * The closed end of whatever is lofted on a cut limb: the ring of the loft at the cut, drawn in over the end of the
 * stump as a low dome. Layers stay one inside the other, since each is its own ring shrunk the same way. Returns
 * false, and draws nothing, where the loft does not reach all the way round to the cut.
 */
bool stumpCap(Sink& sink, const Stump& st, const LoftOpts& o, int cols, int steps = 5);

/** How far past the end of a stump its closed end reaches, for a ring of radius `r`: what a socket over it has to clear. */
inline double stumpReach(double r) { return r * 0.55; }

struct Trimmed { LoftOpts o; const Stump* cap = nullptr; };
/**
 * What a part's loft on a tube becomes with these limbs missing: nothing if nothing of it is left, the same options if
 * it is untouched, or cut at the stump (as a tear is: the rows past it are gathered at the cut). `cap` is the stump it
 * was cut at, where the cut end is to be closed.
 */
Opt<Trimmed> trimLoft(const List<Stump>& stumps, std::string_view slot, const Tube& tube, const LoftOpts& o);

/** Vertex ranges (from, to) of a sink. */
using Spared = std::unordered_map<const Sink*, List<int>>;
/**
 * Take out of a part what was on a limb that is gone: every triangle with a corner on the bones past the cut, or on
 * the limb and past the cut itself. `spared` are the ranges that stay: the closed ends.
 * Cloth that hangs free (a skirt, a coat's tails) is left alone. Boots and gloves lose the whole side.
 */
void amputate(const List<Stump>& stumps, std::string_view slot, MeshBuilder& b, const Spared& spared);

/**
 * The hand a walking aid is in. A crutch (tag `crutch`) is on the side of the missing leg, a cane or a stick on the
 * other, the right where no leg is missing; never in a hand that is missing, and `mirrored` has it in the other hand.
 */
Hand aidHand(const Opt<Missing>& missing, const List<Str>& tags, bool mirrored = false);

/**
 * Where the fist that holds a staff is, from the shoulder joint: out to its side, down and forward, for an arm of
 * 0.604 to the grip. The staff is as long under the fist as that is over the floor.
 */
inline constexpr struct { double out = 0.07, down = 0.24, fwd = 0.25; } STAFF_HOLD;

/** The frame a walking aid is drawn in, on the T-pose: stiff in its hand, upright with its foot on the floor as that hand holds it. */
struct AidFrame {
  Side side = Side::L;
  double sgn = 1;
  Vec3 wrist;
  /** The grip point of the hand, and the scale of the hand. */
  Vec3 grip;
  double hd = 1;
  /** The way to the floor, the way to the body and the way forward, as the hand holds it. */
  Vec3 down, inward, fwd;
  /** Where the figure's own front is, as the hand holds it. */
  Vec3 front;
  /** How far under the grip point the floor is. */
  double reach = 0;
  /** The shoulder joint, carried along with the hand. */
  Vec3 shoulder;
};

/**
 * An aid with a handle (a cane, a crutch) is in a hand that hangs as in `Idle`. A `staff` is held on its shaft, which
 * runs through the fist: that is upright in a hand held up before the shoulder (`STAFF_HOLD`), the forearm forward.
 */
AidFrame aidFrame(const Rig& rig, Side side, bool staff = false);

/**
 * A walking aid as whoever poses the arm needs it (`bakeClip`): the hand it is in, how that holds it, the foot it is
 * set down with (a crutch with the leg of its own side, anything else with the other), and where its own foot is from
 * the wrist, on the hand bone (reference metres; x is out along the arm on either side).
 */
struct Aid {
  enum How : uint8_t { hang, staff };
  Hand hand = Hand::R;
  How how = hang;
  Hand foot = Hand::L;
  V3 tip{};
  /** Its front, on the hand bone as `tip` is: what faces where the figure does. */
  V3 fwd{};
};
Aid aidOf(const Rig& rig, const Opt<Missing>& missing, const List<Str>& tags, bool mirrored = false);

}  // namespace fx
