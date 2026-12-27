#pragma once
#include "core/bones.h"
#include "core/math.h"
#include "three/math.h"

namespace fx {

struct Object3D;
struct Rig;
struct Grip;

/**
 * Things in hands. Each hand carries a grip point, an empty node named
 * `LeftGrip` / `RightGrip` that rides on the hand bone and is written to the
 * exported file with it. A thing made the way the character is (+Y up, +Z
 * forward, +X to its left, in metres, its origin where the hand takes it)
 * and parented there sits in the fist:
 *
 *   +Y  along the handle, out of the fist past the thumb: a blade, an axe head, the mouth of a cup
 *   +Z  the way the knuckles face, along the forearm: a gun's barrel, the edge that cuts
 *   +X  the thing's own left: the same in either hand, so one model serves both
 *
 * With the forearm level and the thumb on top, that is the character's own up, forward and left. (`Hand` is in `core/bones.h`.)
 */

/** `GRIP_NAMES[hand]` */
inline Str gripName(Hand h) { return h == Hand::L ? "LeftGrip" : "RightGrip"; }
/** The finger curl that closes a hand round a handle about 3 cm thick (1 is an empty fist). */
inline constexpr double GRIP_CURL = 0.84;
/** The thumb's own curl in a hand closed on a handle, laid round it from the other side. */
inline constexpr double GRIP_THUMB = 0.55;

// the middle of the channel between the palm and the closed fingers, from the wrist, for a life-size left hand
inline constexpr V3 GRIP_AT{0.084, -0.034, 0.002};
// a handle crosses the palm on a slant: its top leans the way the knuckles face
inline constexpr double GRIP_LEAN = 18;

/** Finger rotations by bone, as [x, y, z, w]. */
struct FingerTurn { Bone bone; V4 q; };
using FingerTurns = List<FingerTurn>;

/** The finger bones of a hand, knuckle first. */
List<Bone> fingerBones(Hand hand);

/** How big a hand is against that of the usual body (1.75 m, `hands` 1): what a thing made for it is sized by (`makeProp`). */
double handSize(const Rig& rig);

struct GripFrame { Vec3 position; Quat quaternion; };
/** Where a hand's grip point sits on its hand bone, in the character's own units. */
GripFrame gripFrame(const Rig& rig, Hand hand);

/** The finger rotations of a hand closed that far (0 flat, 1 a fist), as [x, y, z, w] per finger bone. */
FingerTurns closedHand(const Rig& rig, Hand hand, double curl = GRIP_CURL, double thumb = GRIP_THUMB);

/** The fingers on a small thing, a coin, a key, a folded note: thumb and forefinger together, the rest curled out of the way. */
inline constexpr struct { double curl = 0.72, index = 0.5, thumb = 0.62; } PINCH;

struct PinchedHand { FingerTurns fingers; V3 at{}; };
/**
 * The hand that has a small thing between thumb and forefinger: its finger rotations, as `closedHand` gives them, and
 * where the thing is, from the grip point in the grip's own axes and the character's units (a thing parented to the
 * grip point is moved there).
 */
PinchedHand pinchedHand(const Rig& rig, Hand hand);

/**
 * What a fist closes on, where the hand has the thing and in the thing's own space: from where to where it is across
 * (its X) and from where to where deep (its Z), metres. A round handle 3 cm thick is `{-0.015, 0.015, -0.015, 0.015}`,
 * and so is `0.03`; `{across, deep}` is about its own origin. (TypeScript's `Girth`: that name is a sweep's here.)
 */
struct FistGirth {
  double x0 = 0, x1 = 0, z0 = 0, z1 = 0;
  FistGirth() = default;
  FistGirth(double round) : FistGirth(round, round) {}
  FistGirth(double across, double deep) : x0(-across / 2), x1(across / 2), z0(-deep / 2), z1(deep / 2) {}
  FistGirth(double x0, double x1, double z0, double z1) : x0(x0), x1(x1), z0(z0), z1(z1) {}
  FistGirth times(double k) const { return {x0 * k, x1 * k, z0 * k, z1 * k}; }
};
/** The girth of a thing that thick about its own origin: round, or across and deep. */
inline FistGirth girthOf(const FistGirth& thick) { return thick; }
/** The most a hand goes round: a thing wider than this (for a life-size hand) is not in a fist at all. */
inline constexpr double FIST_MOST = 0.095;

/**
 * The girth of a thing where a hand takes it, measured on its meshes: what of it is within 2 cm of its origin along
 * the handle (its Y) and within `reach` of that line (default 5.5 cm: what is further is not what the fist is on, the
 * pail under a bail). Nothing for a thing with nothing there. `hand`: the size of the hand it was made for (`handSize`).
 */
Opt<FistGirth> girthIn(Object3D* thing, double hand, double reach);
inline Opt<FistGirth> girthIn(Object3D* thing, double hand = 1) { return girthIn(thing, hand, 0.055 * hand); }

/** A hand closed on a thing of a girth: the finger rotations (as `closedHand` gives them), and where the thing is, from the grip point in its axes. */
struct Fist {
  FingerTurns fingers;
  V3 at{};
  /** How far the fingers closed, one with another (1 is an empty fist), and the thumb. */
  double curl = 0;
  double thumb = 0;
};

/**
 * The fist on a thing of that girth. A handle is in the hollow of the fist and a thing too thick for that against the
 * palm, and each finger closes until it is on it: all the way round a pen, half open round a cup. The thumb lies over
 * the fingers, or on the thing where that is too wide for it. Round a thing the hand does not go round (`FIST_MOST`)
 * the fingers are as far as they got.
 */
Fist fistOn(const Rig& rig, Hand hand, const FistGirth& girth);

/**
 * How the fingers have a thing: left to the clip (a thing on an open palm), closed round it whatever the clip does with
 * them, or thumb and forefinger on it, the thing moved from the palm to the fingertips (a coin, a key, a note).
 */
enum class Fingers : uint8_t { open, closed, pinch };

/**
 * Keeps the fingers of one hand closed round what it holds, whatever the clip does with them. It works on a
 * Flexoid and on a character loaded from an exported file alike: the grip point carries the closed hand.
 * Call `apply()` after the animation has been advanced, and `release()` when the hand lets go.
 */
class HandGrip {
 public:
  Object3D* grip = nullptr;
  const Hand hand;
  /** `pinch` has a small thing between thumb and forefinger instead (`pinchAt` is where, on the grip point). */
  const Fingers how;
  /**
   * Finger rotations of its own in place of the closed hand's, for a hand open as wide as what it has
   * (`handOpen` in `handling.h`); set it again and `refresh()` after a rebuild.
   */
  Opt<FingerTurns> fingers;

  HandGrip(Object3D* root, Hand hand, Fingers how = Fingers::closed, Opt<FingerTurns> fingers = {});
  /** Read the closed hand again: after the character was rebuilt with other proportions. */
  void refresh();
  /** Takes the hand over from a grip that had it shaped otherwise: the fingers close from how that one left them. */
  HandGrip& after(const HandGrip& was);
  /** The fingers have got as far as they will from how another grip left them: from here they go between this one's and the clip's. */
  void arrived();
  /** Where a pinched thing is, from the grip point. */
  Vec3 pinchAt() const;
  /** `shut`: how far of the way from the clip's fingers to the closed ones, for a hand that closes on a thing over a moment. */
  void apply(double shut = 1);
  void release();

 private:
  struct Held { Object3D* bone; Quat ours, theirs, last; Opt<Quat> from; };
  List<Held> bones;
};

struct HoldOptions {
  /** Close the fingers round it whatever the clip does with them (the default); `open` leaves the hand to the clip; `pinch` has it between thumb and forefinger. */
  Opt<Fingers> fingers;
  /**
   * How thick the thing is where the fist has it, metres: round, across and deep (its X, its Z), or all four. The
   * fingers close until they are on it and it lies against the palm (`fistOn`). Left out: as the thing says
   * (`UserData.girth`, which a prop of the library has), else measured on its meshes (`girthIn`).
   */
  Opt<FistGirth> thick;
  /**
   * The hand on the thing, for a thing that says how it is taken (`handling.h`): which grasp, and how it is turned.
   * Left out, a thing with grasps is held by the first of them this hand may use, and any other by its origin.
   */
  std::shared_ptr<const Grip> grip;
  /**
   * Seconds over which the thing goes from where it is to where the hand has it, the fingers closing on it meanwhile
   * (default 0: at once). For a thing taken where it lies, by a hand that did not quite get round to it.
   */
  double ease = 0;
  /**
   * False: the thing is not made a child of the hand. It stays in what it is in, and the hand only says where it has
   * it (`flexoid.carried`): for a game that owns its scene graph and moves its own things, as a `Cast` does.
   * A thing that is in nothing goes into the hand all the same.
   */
  bool place = true;
  /**
   * The thing hangs from the hand by a bail, a hoop or a loop: whichever way the arm and the trunk turn, its +Z stays
   * straight down (a pail in a run, a lantern in a hand that waves). It turns about its own origin, which is where it
   * hangs from: the grip point, or the pinch. Default: as a prop of the library says of itself (`hangs`: the bucket,
   * the basket, the lantern), else false. A thing held by a grasp of its own (`handled`) is not turned by this: a
   * `Performer` keeps such a one hanging (`keep: hanging`).
   */
  Opt<bool> hangs;
};

/**
 * A thing slung over the shoulder of the hand that has it (a sack by its neck): the fist is in front of the collarbone,
 * and the thing leaves it along the grip's +Y, which rises this far from level on its way back over the shoulder; the
 * grip's +Z is square to that, up and a little ahead. `CarryShoulder` aims the grip so, in the chest's frame.
 */
inline constexpr double SLUNG = 19 * DEG;

/** How far the grip of a bail cants in the fist that has it: past this the thing does not hang plumb, it is held out. */
inline constexpr double HANG_CANT = 32 * DEG;

/**
 * How a thing that hangs from `node` (a grip point) is turned in it so that its +Z is down: from how
 * the hand has it otherwise (`rest`). In a fist (`cant` given) it turns about its own handle (its Y), which is what a
 * bail does in a hand, and the handle cants in the fist by no more than `cant` for the rest: it stays in the hollow of
 * the hand and does not come to lie across the fingers. With none it turns the shortest way to plumb, as a hoop over a
 * forearm does. The bones must be posed.
 */
Quat plumb(Object3D* node, const Quat& rest, double cant = INF);

/** How far off level the bar of a bail may lie in a fist before the forearm is turned for it (`levelBar`). */
inline constexpr double HANG_LEVEL = 12 * DEG;
/** A forearm turned for the bail in its fist: what was written to its two bones, and what they were before. */
struct Levelled { Quat lower, hand, lowerWas, handWas; };
/**
 * The hand that has a thing by its bail holds the bar level, as a hand does: a lantern held up is held palm down.
 * The forearm is turned about itself (its bone and the hand's, half each, as far as a forearm turns) until the
 * fist's own line is within `HANG_LEVEL` of level; the thing then hangs plumb from it (`hangPlumb`). Call it every
 * frame after the bones are posed and before `hangPlumb`, with what it returned the last time: `Flexoid` does, for
 * what it holds with `hangs`. `k`: 0..1, how far (a thing on its way into the hand). `undoLevel` puts the bones back.
 */
Levelled levelBar(Object3D* lower, Object3D* hand, Object3D* grip, bool right, const Opt<Levelled>& last = {}, double k = 1);
/** The two bones of a forearm as they were before `levelBar` turned them, where nothing has posed them since. */
void undoLevel(Object3D* lower, Object3D* hand, const Opt<Levelled>& last);

/**
 * Let a thing hang straight down from the grip point it is on: call it every frame after the bones are posed. `Flexoid`
 * does this for what it holds with `hangs`; this is for a game that plays a loaded file through its own mixer and has
 * hung a pail on `RightGrip` itself. With `at` and `spot`, for a thing that hangs from a bone it is borne on
 * (`ClipProp.borne` with `hangs`: a basket by its hoop over a forearm): its own point `spot` is kept at `at` on the bone.
 */
void hangPlumb(Object3D* object, const Quat& rest = {}, const Opt<V3>& at = {}, const Opt<V3>& spot = {});

}  // namespace fx
