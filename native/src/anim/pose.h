#pragma once
#include "../base.h"
#include "../carry.h"
#include "../core/bones.h"
#include "../core/math.h"
#include "../core/rig.h"
#include "../hold.h"
#include "../three/math.h"
#include "manner.h"

namespace fx::anim {

/** The hands by their letters, as a clip is written: `p.arm(L, {.raise = -70})`, `p.fingers(both, 0.4)`, `for (Hand side : {L, R})`. */
inline constexpr Hand L = Hand::L, R = Hand::R;
enum BothHands { both };
/** One hand, or both. */
struct Hands {
  bool l, r;
  constexpr Hands(Hand h) : l(h == Hand::L), r(h == Hand::R) {}
  constexpr Hands(BothHands) : l(true), r(true) {}
};
/** Something of each hand's own: `p.curl.L`, `p.curl[side]`. */
template <class T> struct PerHand {
  T L{}, R{};
  T& operator[](Hand h) { return h == Hand::L ? L : R; }
  const T& operator[](Hand h) const { return h == Hand::L ? L : R; }
};
/** `${side}UpperArm`: the bone of that side, by the name of the left one. */
inline constexpr Bone sided(Hand side, Bone left) {
  if (side == Hand::L) return left;
  if (left >= LeftShoulder && left <= LeftHand) return static_cast<Bone>(left + (RightShoulder - LeftShoulder));
  if (left >= LeftUpperLeg && left <= LeftToes) return static_cast<Bone>(left + (RightUpperLeg - LeftUpperLeg));
  if (left >= LeftThumbProximal && left <= LeftLittleDistal) return static_cast<Bone>(left + (RightThumbProximal - LeftThumbProximal));
  return static_cast<Bone>(left + 1);  // (every other pair stands side by side)
}

Quat rx(double deg);
Quat ry(double deg);
Quat rz(double deg);

/** Yaw, then pitch, then roll. Positive: lean forward / turn left / tip right. */
Quat ypr(double pitch = 0, double yaw = 0, double roll = 0);

struct ArmPose {
  /** 0 = T-pose, -80 = hanging at the side, +80 = straight up. */
  double raise = 0;
  /** Swing a hanging arm forward (+) or back (-). */
  double swing = 0;
  /** Bring a raised arm forward across the body. */
  double fwd = 0;
  /** Rotate along the arm: + turns the palm forward / up. */
  double twist = 0;
  double elbow = 0;
  /** Lift the shoulder (shrug). */
  double shrug = 0;
  /** Wrist: bend (palm side), side-to-side, and roll. */
  V3 wrist{};
};

/**
 * A way in space, or nothing said, or one of the words that stand for one: `{0, 1, 0}`, `"other"` (towards the other
 * hand's grip), `"eye"`, `"mouth"`, `"arm"`. Each field says which words it knows.
 */
struct Toward {
  enum Word : uint8_t { none, at, other, eye, mouth, arm } word = none;
  V3 v{};
  constexpr Toward() = default;
  constexpr Toward(double x, double y, double z) : word(at), v{x, y, z} {}
  constexpr Toward(const V3& to) : word(at), v(to) {}
  constexpr Toward(const char* w) : word(wordOf(w)) {}
  constexpr explicit operator bool() const { return word != none; }
  constexpr bool isAt() const { return word == at; }
  constexpr double operator[](int i) const { return v[i]; }
  constexpr double& operator[](int i) { return v[i]; }
 private:
  static constexpr Word wordOf(std::string_view w) {
    return w == "other" ? other : w == "eye" ? eye : w == "mouth" ? mouth : w == "arm" ? arm : throw Refused("no such way");
  }
};

/** The frame a reach is given in (`Reach.space`), written as a word: `.space = "hips"`. */
struct Space {
  enum Name : uint8_t { chest, world, hips, head, eye, mouth, view, body, carry } name = chest;
  constexpr Space() = default;
  constexpr Space(Name n) : name(n) {}
  constexpr Space(const char* w) : name(nameOf(w)) {}
  constexpr bool operator==(const Space&) const = default;
 private:
  static constexpr Name nameOf(std::string_view w) {
    return w == "chest" ? chest : w == "world" ? world : w == "hips" ? hips : w == "head" ? head : w == "eye" ? eye : w == "mouth" ? mouth : w == "view" ? view : w == "body" ? body : w == "carry" ? carry : throw Refused("no such space");
  }
};
/** Which point of the hand a reach sends (`Reach.point`): `.point = "grip"`. */
struct HandPoint {
  enum Name : uint8_t { wrist, grip, pinch } name = wrist;
  constexpr HandPoint() = default;
  constexpr HandPoint(Name n) : name(n) {}
  constexpr HandPoint(const char* w) : name(nameOf(w)) {}
  constexpr bool operator==(const HandPoint&) const = default;
 private:
  static constexpr Name nameOf(std::string_view w) { return w == "wrist" ? wrist : w == "grip" ? grip : w == "pinch" ? pinch : throw Refused("no such point of a hand"); }
};

/** Send a hand somewhere: the arm is solved to put the wrist there. */
struct Reach {
  /**
   * Where the wrist goes (reference metres, as for a figure 1.75 m tall), in
   * the frame of `space`. x is towards the arm's own side, so the same numbers
   * serve both arms; y is up, z forward.
   */
  V3 at{};
  /**
   * 'world': from the spot on the floor under the figure. 'hips', 'chest',
   * 'head': from that joint, turning with it. 'body': from the chest joint but
   * square to the world, for hands that hold a line while the trunk turns
   * behind them. Default 'chest'.
   *
   * 'eye': from the eye on the arm's own side, turning with the head, wherever this body's eyes are in it (a child's
   * are further from the neck than `K` says): [0, 0, 0.3] is 30 cm straight before that eye. For a glass held up to it.
   * 'mouth': the same from the middle of the lips (`mouthOf`), for what is drunk from.
   *
   * 'view': from the middle between the two eyes, wherever the head has them, but square to the world as 'body' is: for a
   * gun looked along, which points where it points however the head is laid over its stock.
   *
   * 'carry': from the place on the body where the thing the clip is about is kept (`ClipInfo.carry`), in that thing's
   * own axes and not mirrored. There it is the hand's grip point that goes to the spot, not the wrist, and the forearm
   * and the wrist turn the hand to lie along the handle: [0, 0, 0] is the hand closed on a hilt in its scabbard.
   */
  Space space{};
  /**
   * Which point of the hand goes to the spot: its wrist (the default), its grip point ('grip': where it has a handle,
   * `Flexoid.grips`) or the tips of thumb and forefinger where they pinch a small thing ('pinch'). For a hand on a thing
   * that stands in the world: a wrist sent there leaves the palm where the arm happens to turn it, which is another
   * place on every body. The hand is turned as the clip has it (`arm`, `roll`), and the arm is solved until the point is there.
   */
  HandPoint point{};
  /**
   * With `point`: which way the fist's own line points (out past the thumb, the way a handle in it runs), in the frame
   * of `space` (x towards the arm's own side). The hand is turned from how the clip has it (`arm`, `roll`) by the least
   * turn that lays it so, the forearm taking what is a turn about itself and the wrist the rest, as far as each goes,
   * and the arm is solved with the point still at the spot. For a thing brought to the face, which every body's arm
   * comes to from another side: the neck of a bottle towards the lips.
   */
  Toward along{};
  /** With `point`: a point of the thing held goes to the spot instead, this far from there in the grip's own axes, in metres whatever the body (the point of a pen, 3.5 cm down from the fingers). As the hand has the thing, not as `grip()` aims it. */
  Toward tip{};
  /** With 'carry': 0..1, how far the thing has come along its way out of what keeps it (`CarryInfo.pull`). No further than the arm can follow. */
  double out = 0;
  /**
   * In a clip that draws or puts away (`ClipInfo.carry`): 0..1, how far the hand is turned to lie along the handle of
   * the thing, as that lies on its way out (`threaded`). Default 1 with 'carry', 0 anywhere else: give it to a reach
   * the hand makes while the blade is still coming out of its scabbard. Below 0 the hand lies the other way round,
   * thumb to the mouth: the hand that steadies a scabbard.
   */
  Opt<double> hand{};
  /**
   * With a hand turned to a handle (`hand`): the side of the handle the wrist is on, in the chest's frame as `elbow`
   * is. The hand that goes to a hilt at the far hip comes to it from the front. Left out, whichever side is the least
   * turn; in a pocket or a bag (`CarryInfo.inside`), the side the place itself has it, palm the way it faces there.
   * 'arm': the side the forearm comes from, wherever the handle and the arm have got to. A fixed side fails where the
   * handle comes to point that way itself, as a hilt does on its way out of a scabbard that was laid level.
   */
  Toward from{};
  /** Which way the elbow points, in the chest's frame: default down, a little out and back. */
  Toward elbow{};
  /**
   * Turn of the forearm, degrees. At 0 the palm faces across the bend of the
   * elbow (thumb up on a forearm held out in front); + turns it up, - down.
   */
  double roll = 0;
  /** 0..1: how far the arm has gone over from its posed angles (see `arm`) to the reach. Default 1. */
  double mix = 1;
  struct Plant {
    V3 tip{}, at{};
    Toward fwd{};
    bool rel = false;
  };
  /**
   * A thing that is stiff in this hand and stands on the ground (a cane, a staff): `tip` is its foot from the wrist,
   * on the hand bone (x out along the arm on either side), and `at` where that foot goes, from the spot on the floor
   * under the figure (x towards the arm's own side). The wrist then goes as near to the reach's own place as it can be
   * with the foot there and the arm no longer than it is, and the hand is turned until the thing points at the spot:
   * the forearm takes what is a turn about itself and the wrist the rest, as far as each goes. `fwd` is the thing's
   * own front, on the hand bone as `tip` is: it is turned about itself to face where the chest does. `rel`: `at` is
   * from the reach's own place instead, for a thing carried with its foot off the ground. `mix` and reaches laid over
   * do not go with it.
   */
  Opt<Plant> plant{};
};

struct FootPose {
  /** Offset of the sole from its rest spot, in leg lengths. */
  double x = 0, y = 0, z = 0;
  /** + = toes down / heel up, - = toes up. */
  double pitch = 0;
  /** + = toes out. */
  double yaw = 0;
  /**
   * 0..1: how far the foot is off the ground for good (swimming, tumbling,
   * hanging). At 1 it turns about its own ankle instead of rolling over the
   * toes or the heel, and the toes stay straight.
   */
  double free = 0;
  /** Degrees the knee is swung out about the line from the hip to the ankle, from where the foot's yaw has it (sat cross-legged, the feet under the other knees): as far as the hip turns. */
  double knee = 0;
  /** 0..1: how far its pitch and yaw are counted from how the hips are turned instead of from the ground: the foot of somebody who lies on their side. Goes with `free`. */
  double along = 0;
};

/** Where a held thing points, in the character's space (x to its left, y up, z ahead); 'other' is towards the other hand's grip, 'eye' towards the eye on the hand's own side (`eyeOf`), 'mouth' towards the lips (`mouthOf`). */
struct GripAim {
  /** Where the thing's +Y goes: a blade, the head of an axe, the eyepiece of a glass. */
  Toward up{};
  /** Where its +Z faces: a barrel, the edge that cuts. */
  Toward fwd{};
  /** With 'eye' or 'mouth': the point of the thing that is turned to the eye, where that is not the grip itself: in the thing's own axes, in metres whatever the body (the middle of a dial that stands over the fist). */
  Toward face{};
  /** With 'other': where it points instead once the other hand has let go of it, and how far gone that hand is (0..1). With 'eye' or 'mouth': where it points while it is not held up to them, and how far it is from being so. */
  Toward free{};
  double freed = 0;
  /** Which of the two is met exactly when both are given (default 'up'); the other as nearly as can be: `.lead = "fwd"`. */
  std::string_view lead = "up";
  /** 0..1: fades it in from the way the hand holds a thing by itself. */
  double mix = 1;
  /**
   * 0..1: the thing lies on the flat of the hand and not in the fist: its +Z out of the palm and its +X along the
   * fingers of a left hand (a board, a book, a slate), whichever way the hand is turned. That is then what `mix`
   * fades the aim in from, and what a thing let go by what kept it (`stowed`) comes to lie as.
   */
  double flat = 0;
  /**
   * 0..1: how far the thing lies as it does where the body keeps it (`ClipInfo.carry`), whatever the rest says and
   * whichever way the hand is turned on it. At 1 a blade is in line with its scabbard, and once the hand leaves that
   * line it still runs through the mouth (`threaded`). A thing that has come clear is let go of it by itself.
   */
  double stowed = 0;
  /**
   * The fist keeps hold: the thing goes where the hand can bring it, and no further. The hand comes round as quick as in a
   * blow, and the thing leans out of the line of the fist by `FIRM.lean` at the most and turns about its handle by `FIRM.turn`
   * (else what the hand cannot do the thing does by itself, through the fingers). For what is swung and thrust.
   */
  bool firm = false;
  /** The thing is the other way up in the fist, its +Y out past the little finger: a dagger to stab down with. `up` and `fwd` are said of the fist, as if it were not. */
  bool turned = false;
};
/** How far a thing leans out of the line of a fist that keeps hold of it, along the palm, and turns in it about its own handle (radians): the fingers are still round it. */
struct Firm { double lean, turn; };
inline constexpr Firm FIRM{14 * DEG, 30 * DEG};
/** A thing in a fist that keeps hold of it (`GripAim.firm`): from how the clip would have it (`q`, written over) to as near that as the fingers are still round it. `held`: how the fist has it by itself. */
Quat& firmly(Quat& q, const Quat& held);

struct Workplace;

/**
 * One frame of animation, described with a few readable controls. Legs are
 * solved with IK from foot targets, so feet never slide through the floor.
 */
class Pose {
 public:
  std::array<Quat, BONE_COUNT> q{};
  /** Hips offset from rest in leg lengths. */
  Vec3 hipsOffset{};
  FootPose footL{}, footR{};
  /** Finger curl per hand, 0..1. */
  PerHand<double> curl{0.26, 0.26};
  /** 0..1: the fingers hook into a mouth the hand lies over (a place it leaves across its own length), where the clip is at such a place. */
  PerHand<double> hook{};
  /** Index finger on its own (pointing), where it is not to follow the hand's curl. */
  PerHand<Opt<double>> index{}, thumb{};
  /** 0..1: the thumb brought round under the palm, its pad turned to the fingers' (see `hand`). */
  PerHand<double> oppose{};
  /** 0..1: the fingers bent at the knuckles alone and straight beyond them (see `hand`). */
  PerHand<double> flat{};
  /** 0..1: the opposed thumb stood out from the palm, for a thing as thick as a hand spans (see `hand`). */
  PerHand<double> span{};
  Opt<Reach> reachL{}, reachR{};
  /** Reaches laid over the first, in order (see `reachOver`). */
  PerHand<List<Reach>> over{};
  /** Which way the thing in each hand points, where the clip says (see `grip`). */
  PerHand<Opt<GripAim>> grips{};
  struct CarryTurn { Bone bone; Quat q; };
  /**
   * In a clip that draws or puts away: the turn of the bone its place hangs on as the hands are to take it, where
   * that is not the turn the bone has. A scabbard let go of swings back by itself, and the hand that has just drawn
   * from it is not to follow.
   */
  Opt<CarryTurn> carryTurn{};
  /** In a clip that draws or puts away: 0..1, how far whatever the outfit lays over the place is held out of the hand's way (`underTails`). Nothing happens where nothing lies over it. */
  double aside = 0;
  /** 0..1: how far the head is lifted out of the body's own stoop, to face where the clip turns it: a glass at the eye looks level for a bent back too. Nothing where the body does not stoop. */
  double headLevel = 0;
  struct Written { Vec3 hips; Quat Hips, Spine, Chest; };
  /** The trunk as the clip wrote it, where something was laid under the arms since (`keep`): hands that are away from the body stay where that has them. */
  Opt<Written> written{};
  /** What of the body shows in how it goes (`mannerOf`): set once by whoever bakes, and left alone by `reset`. */
  Manner manner = NO_MANNER;
  /** How big the body is against the 1.75 m that lengths are given for (the rig's `K`), for a clip done at a thing that has its own size: set once by whoever bakes, and left alone by `reset`. */
  double size = 1;
  /** What the clip is done at, where the character was told (`Flexoid.workAt`): set once by whoever bakes, and left alone by `reset`. (Its fields are in gait.h.) */
  std::shared_ptr<const Workplace> workplace;
  const Workplace& work() const;
  /**
   * How far what the figure wears stands before its left and its right eye, in metres (`beforeEyes`): the lens of its
   * spectacles, a visor; 0 for a bare eye. Set once by whoever bakes, and left alone by `reset`. A clip asks with
   * `beforeEye`, and says that it does (`ClipDef.toEye`), for it is baked again when the outfit changes this.
   */
  V2 lens{};
  /** How far what is worn stands before the eye of that side (`lens`), for a clip that brings a thing or a hand there: it stops that far out. */
  double beforeEye(Hand side = R) {
    askedEye = true;
    return lens[side == L ? 0 : 1];
  }
  /** A clip asked what is before an eye (`beforeEye`) since this was last put to false. */
  bool askedEye = false;

  Pose& reset();

  FootPose& footOf(Hand side) { return side == L ? footL : footR; }
  Opt<Reach>& reachOf(Hand side) { return side == L ? reachL : reachR; }
  const Opt<Reach>& reachOf(Hand side) const { return side == L ? reachL : reachR; }

  /** Remembers the trunk as it is posed by now: it is about to be moved under the arms and the head, which stay (`settleOver`). */
  Pose& keep();
  /** After `keep` and a move of the trunk: the head looks where it looked and the arms hang or point as they did, whatever is under them now. */
  Pose& settleOver();

  /**
   * Finger curl: 0 = flat hand, 0.26 = relaxed (the default), 1 = fist. `index`
   * and `thumb` curl those two on their own: a fist with index 0 points, a
   * fist with thumb 0 is a thumbs-up. A `thumb` under 0 (to -1) lays it back
   * into the plane of the palm, as a hand flat under a book or a tray has it.
   */
  Pose& fingers(Hands side, double curl, Opt<double> index = {}, Opt<double> thumb = {});

  /**
   * How a hand closes on something, on top of `fingers`. `oppose` (0..1) swings the thumb from beside the palm round
   * under it, its pad turned to face the fingers': what a hand does to have a thing between thumb and fingers, and a
   * fist to lay its thumb over them. `flat` (0..1) takes the curl to the knuckles and leaves the fingers straight
   * beyond: fingers laid flat on a thing (a burger, a book, a plate's edge), a hand like a bird's bill; with it a
   * curl under 0 (to -0.25) bends them back at the knuckles, as fingers pressed on a thing from above are. `span` (0..1)
   * stands the opposed thumb out from the palm, square to it at 1: the hand open for something as thick as it spans.
   */
  Pose& hand(Hands side, double oppose, double flat = 0, double span = 0);

  /**
   * Which way the thing in a hand points, for a clip drawn for a tool or a weapon: the arms are placed by
   * their hands and the wrist does not know what it holds. The hand that has the thing in its fist is turned to
   * it by the solver, forearm and wrist as far as they go (`Solver.holds`), with the grip point where it was;
   * what is left over is the grip point's turn in the hand.
   */
  Pose& grip(Hand side, const GripAim& aim);

  Pose& hips(double x, double y, double z, double pitch = 0, double yaw = 0, double roll = 0);
  /** Spread over the two spine bones. */
  Pose& spine(double pitch = 0, double yaw = 0, double roll = 0);
  /** Spread over neck and head. */
  Pose& head(double pitch = 0, double yaw = 0, double roll = 0);
  Pose& arm(Hand side, const ArmPose& a);
  /**
   * Put a wrist at a point: on the chin, on a hip, on the floor, on the other
   * hand. Shrug and wrist still come from `arm`; with `mix` below 1 the arm is
   * part of the way there from the angles `arm` gave it.
   */
  Pose& reach(Hand side, const Reach& r);
  /**
   * Another reach laid over what the arm has so far: at `mix` 1 the arm is all its own, below that the wrist is part
   * of the way there from where `reach` (or the reach laid over before it) had it. For a hand that goes from one
   * place to another: it travels between them, and the elbow with it.
   */
  Pose& reachOver(Hand side, const Reach& r);
  Pose& foot(Hand side, const FootPose& f);

  /** The same pose the other way round, left for right: what a left-hander does with a clip drawn for the right hand. */
  Pose& mirror();
};

/** Where something is and how it is turned. */
struct Placed {
  Vec3 at;
  Quat q;
};

/** Solved pose: local rotations for every bone plus the hips position. */
struct Frame {
  std::array<Quat, BONE_COUNT> q;
  Vec3 hips;
  Quat chestQ;
  Vec3 chestP;
  /** Where the thing the clip is about is kept, and how it lies there, in the character's space: only for a clip that says (`ClipInfo.carry`). */
  Opt<Placed> carry;
  /** And what the other hand takes, of a clip that is for both (`ClipCarry.both`). */
  Opt<Placed> carryToo{};
};

/** A thumb opposed all the way: degrees its first bone swings under the palm, stands out from it at a span of 1 and turns about itself, and how much less of its own curl that bone then has. */
inline constexpr struct { double swing = 60, out = 48, turn = 55, less = 0.5; } OPPOSE;
/** How far the thumb of a fist is itself curled, lying over the fingers. */
inline constexpr double FIST_THUMB = 0.6;
/** Degrees a thumb is laid back from its rest, towards the back of the hand, at a curl of -1: into the plane of a flat hand. */
inline constexpr double THUMB_BACK = 30;
/** Fingers laid flat: degrees of bend at the knuckle for a curl of 1 (and the most), what is left for the two joints beyond, and the least curl: under 0 they bend back at the knuckles. */
inline constexpr struct { double knuckle = 150, most = 92, mid = 24, tip = 12, back = -0.25; } FLAT;

/**
 * How a thing lies on its way out of what keeps it, or back in, with its grip point at `g`: turned from the way it
 * sits there so that its way out still runs through the mouth, as a blade has to. `near` is 1 until it is clear and 0
 * once it is well away. `at` and `q` are where it is kept (`Frame.carry`), `pull` its way out, `K` the scale they are in.
 */
struct Threaded { Quat q; double near; };
Threaded threaded(const Vec3& at, const Quat& q, const V3& pull, const Vec3& g, double K = 1);

Quat basisQuat(const Vec3& x, const Vec3& y, const Vec3& z);

/** The grip's turn (in the character's space) that points a held thing the way the clip asks, from the way the hand holds it by itself. */
/** `other` is the way to the other hand; `eye` the way to the eye on the hand's side and how far it is, in metres. */
Quat aimGrip(const GripAim& aim, const Quat& held, const Vec3& other, Hand side, const Vec3* eye = nullptr);

/** The place on the body a clip takes its thing from, with the hands' grip frames (`gripFrame`): what `space: 'carry'` reaches for, and the cloth that lies over it. */
struct CarryPlace {
  Kept kept;
  PerHand<GripFrame> grips;
  Opt<Aside> under;
  /** The hand that has a place of its own, and that place. */
  struct Other { Hand hand; Kept kept; };
  Opt<Other> other{};
};

/** Turns Pose controls into bone rotations for one specific skeleton. */
class Solver {
 public:
  /**
   * The hands that have a thing in a fist in the clip being solved. Where the clip says which way that thing points
   * (`Pose.grip`), such a hand is turned to it: the forearm and the wrist lay the fist along the handle as far as
   * each goes, the grip point staying where it was, and only what a body cannot do is left for the thing to be
   * turned in the fist.
   */
  PerHand<bool> holds{};
  /** With `holds`: the time from one solved frame to the next, in seconds: a hand is turned to its thing no faster than a wrist turns. 0: each frame by itself. */
  double step = 0;

  /**
   * `posture: false` leaves out the body's stoop: the T-pose is the same for everyone. `carry` is the place on the
   * body a clip takes its thing from, with the hands' grip frames (`gripFrame`): what `space: 'carry'` reaches for.
   * (The rig is not copied: it has to outlive the solver.)
   */
  explicit Solver(const Rig& rig, bool posture = true, Opt<CarryPlace> carry = {});

  /** Solves the pose, which is used up: what it says is changed on the way. */
  Frame solve(Pose& p);

 private:
  struct Arm;
  struct Points { Vec3 grip; Quat turn; Opt<Vec3> pinch; };
  const Rig& rig;
  Opt<CarryPlace> carry;
  double K, legLen;
  std::array<Vec3, BONE_COUNT> off;
  /** The left eye from the head's joint (`eyeOf`), and the lips (`mouthOf`). */
  Vec3 eye, lips;
  double toesY, stoop;
  PerHand<Opt<Quat>> laid{};
  /** No frame solved yet: the first has its hands on their things outright. */
  bool fresh = true;
  PerHand<Opt<Points>> points{};
  Vec3 handPoint(Hand side, bool pinch, const Toward& tip = {});
  void apart(Pose& p, const Quat& chestQ, const Vec3& chestP);
};

/** Smooth interpolation through [time, value] keys: `const Curve up = curve({{0, 0}, {0.34, 1.12}, {2.8, 0}});`. It is light to copy into a lambda. */
class Curve {
  std::shared_ptr<const List<V2>> keys;
  bool periodic = false;
 public:
  Curve() = default;
  Curve(List<V2> k, bool goesRound) : keys(std::make_shared<const List<V2>>(std::move(k))), periodic(goesRound) {}
  double operator()(double t) const;
};
/** Smooth interpolation through [time, value] keys; periodic keys live in [0,1). */
Curve curve(List<V2> keys, bool periodic = false);

}  // namespace fx::anim
