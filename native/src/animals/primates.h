#pragma once
#include "clips/quadruped.h"
#include "flesh.h"
#include "kit.h"

/** What monkeys and apes wear. A species of them calls it after `bring_animals_clips_quadruped()` and before it registers itself. */
namespace fx { void bring_animals_primates(); }

/** What a monkey and an ape have in common: hands for feet, a face with lips and brows that move, their clips and what they wear. */
namespace fx::animals::primates {

// ---- bones ------------------------------------------------------------------------------------------------------------------------------------------
/** What stands apart from the usual four legs: how long its hands' fingers and its feet's toes are, reference units. */
struct Grip { double finger = 0, toe = 0; };
struct Shape { double legs = 1, arms = 1, trunk = 1, neck = 1, tail = 1, head = 1, wide = 1, shoulders = 1; };
/** The joints with other proportions: as `shaped` in skel.h, but arms and legs each by themselves, so that long arms lift the shoulders over the hips. */
QuadJoints proportioned(const QuadJoints& q, const Shape& k);
/**
 * A primate's skeleton: an animal on four legs whose feet are hands. Over `quadruped`'s bones a forearm that rolls
 * (`Twist`, in the middle of it, so that the wrist stays where it is), fingers that close (`Paw`, then `Fingers` and
 * `Index`), a thumb, toes and a great toe that do the same, brows, and lips that draw back from the teeth.
 */
Skel primateSkeleton(const QuadJoints& q, const Grip& grip, double head, bool tail = true);

// ---- the head ---------------------------------------------------------------------------------------------------------------------------------------
/** What makes one face and not another; 1 is a macaque's, or as it says. Lengths are parts of a head whose skull is 0.072 half wide. */
struct Face {
  /** How big the head is, and its skull: how wide, how high. */
  double hs = 1, wide = 1, high = 1;
  /** The muzzle: how far it comes out, how wide it is, how deep. */
  double mz = 1, mw = 1, mh = 1;
  /** The ridge over the eyes, the cheeks, the crest from the crown back. */
  double brow = 1, cheek = 1, crest = 0;
  /** The nose: a 'small' one between two nostrils, a 'wide' one that turns them sideways, a 'broad' flat one with great nostrils, a 'snout's end. */
  Str nose = "small";
  /** Where the eye is, and how big. */
  std::array<double, 4> eye{};
  double chin = 1;
  /** How far the nose lies back from the end of the muzzle over a long upper lip, 0 to 1. */
  double back = 0;
};
/** Everything about the mouth is laid along one arc: the slit, both lips and the teeth. */
struct MouthOf {
  V3 corner{}, tip{};
  double open = 8, gap = 0.0055;
  double w = 0, z0 = 0, z1 = 0;
  /** A place of the arc, [x, z], `a` radians round it from the middle. */
  V2 arc(double a, double much = 1) const;
};
MouthOf mouthOf(const Face& o);
void primateHead(Kit& k, const Face& o);
/** Teeth in two rows behind the lips: broad ones before, `canine` times as long an eye-tooth, and the grinders. */
void primateTeeth(Kit& k, const Face& o, double canine = 1);
struct PrimateEarOptions { double lobe = 0.25, cup = 0.5, lean = 12, point = 0; };
/** A primate's ear: a round shell at the side of the head with a rolled rim and a fold inside. `r` half its width and height, `out` how far it is turned from straight ahead (90 lies along the head), `lobe` how narrow it is below. */
void primateEar(Kit& k, const V3& at, const V2& r, double out, const PrimateEarOptions& o = {});

// ---- hands and feet ---------------------------------------------------------------------------------------------------------------------------------
struct HandOptions { double w = 0, r = 0, len = 0, thumb = 0, wrist = 0; };
/** A palm with four fingers and a thumb, flat on the ground as it is modelled, and a foot that is all but the same. `r` how thick a finger is, `w` half the width of the palm. */
void hand(Kit& k, const HandOptions& o);
struct DigitsOptions {
  double w = 0, r = 0, len = 0, thumb = 0;
  /** The bone they grow from, that of their knuckles and that of their ends, and the forefinger's own ("" for none). */
  struct { Str root, base, end, index; } bones;
  /** The two of the thumb, or of the great toe, and how thick that is against the others. */
  std::array<Str, 2> big;
  double bigR = 1, nail = 1;
};
void digits(Kit& k, const DigitsOptions& o);
struct FootOptions { double w = 0, r = 0, len = 0, ankle = 0, heel = 0; };
/** The sole from the heel to the ball, with the root of the great toe on its inner side. */
void foot(Kit& k, const FootOptions& o);
/** An arm from the shoulder blade to the wrist: blade, shoulder, the middle of the upper arm, elbow, the thick of the forearm, wrist; each of `r` its half widths there [to the side, ahead, behind]. */
void arm(Kit& k, const List<V3>& r, const V2& blade = {0.05, -0.03});
/** A leg from the hip to the ankle: hip, the middle of the thigh, knee, calf, ankle. */
void leg(Kit& k, const List<V3>& r, const V2& hip = {0.02, 0});

/** Whether a part is one of these. */
inline bool isOne(std::string_view part, std::initializer_list<std::string_view> of) { return std::find(of.begin(), of.end(), part) != of.end(); }
/** Where things are on a body, for the paint, which is told its traits only: the head's own places by `h`, any joint by `j`. */
struct Places { double hs = 1; Face face; Kit::Local h; Skel skel; V3 j(std::string_view n) const { return skel.j(n); } };
const Places& places(const Traits& t, Skel (*make)(const Traits& t), Face (*face)(const Traits& t));

// ---- how they move ----------------------------------------------------------------------------------------------------------------------------------
struct BodyOptions { bool knuckles = false; double finger = 0; Face face; };
/** What its clips have to know of the body they are for: call it at the end of `parts`. */
void remember(Kit& k, const BodyOptions& o);

/** The left hand or foot, and the right one. */
inline constexpr int LEFT = 1, RIGHT = -1;
/** How a hand is held: the forearm rolled (0 palm down as it walks, 90 the palms to each other, 180 turned up), its fingers bent at the knuckles and at their middle joints, the forefinger by itself, the thumb across. Degrees; a straight hand is 0. */
struct Grasp { Opt<double> roll, base, curl, index, thumb; };
void grasp(APose& p, int s, const Grasp& o);
/** A hand on its way: `k` of it from where it stands on the ground, and the rest as `Grasp` has it. */
struct Reach { Opt<double> k, roll, base, curl, index, thumb, splay, flex; };
struct Step { double flat = 1, tip = 0, splay = 10, toe = 0, grip = 0; };
/** The bones of a pose as the solver will have them, all but the limbs, which it brings to where their hands and feet are asked. */
class Frame {
  APose& p;
  const ClipContext& a;
  List<Quat> q;
  List<Vec3> o;
  Vec3 at(int bone, const Vec3& place) const;

 public:
  Frame(APose& p, const ClipContext& a);
  /** Where a place of the standing animal is that moves with a bone (its joint, if no place is given). */
  Vec3 at(std::string_view bone, const Pt& place = {}) const;
  /** A way given in a bone's own space. */
  Vec3 way(std::string_view bone, const V3& d) const;
  const Quat& turned(std::string_view bone) const;
  double lowest() const;
  /** A place before the face (reference units of the head's own size: to its left, up, ahead of the "mouth", the "eyes", the "crown", the "chin"). */
  Vec3 face(std::string_view of, double x = 0, double y = 0, double z = 0) const;
  Vec3 breast(double x = 0, double y = 0, double z = 0) const;
  /** The knuckles of a hand brought to a place, `k` of the way from where it stands on the ground. */
  const Frame& hand(int s, const Vec3& to, const Reach& o = {}) const;
  /** The ball of a foot brought to a place in the air: its sole pitched by `tip` (under 0 its toes up), `grip` its toes closed on something. */
  const Frame& foot(int s, const Vec3& to, const Step& o = {}) const;
  /** An arm stretched out a way (to its own side, up, ahead), `far` of its length. */
  const Frame& raise(int s, const V3& d, double far = 0.92, Reach o = {}) const;
  /** Where a knee is, about: the leg folded between its hip and a foot that is where the pose has it. */
  Vec3 knee(int s) const;
};
/** The arms free of the ground and set by their joints, `k` of the way: [shoulder, elbow, wrist, knuckles], degrees; a hand in line with its arm is 0. */
void arms(APose& p, double k, const List<double>& l, const List<double>& r, double out, double outR, const Grasp& g, const Grasp& gr);
inline void arms(APose& p, double k, const List<double>& l, double out = 6, const Grasp& g = {}) { arms(p, k, l, l, out, out, g, g); }

struct Look { double brow = 0, frown = 0, up = 0, low = 0, pout = 0; };
/** Its face: brows up (under 0 down and together), the upper lip drawn up from the teeth and the lower one down (degrees), and both pushed out, 0 to 1. */
void face(APose& p, const Look& o);
struct Seat { double up = 74, wide = 24, near = 0.42; };
/** Down on its rump with its knees up before it and its feet where they stood, `k` of the way; `up` is how upright the back is, in the world. */
void seated(APose& p, const ClipContext& a, double k, const Seat& o = {});
struct Stance { double bend = 0, ahead = 0, lean = 0; bool arms = true; };
/** Up on its hind legs, `k` of the way: the hips over the feet, the back a little round, the knees never quite straight. `bend` lets it down in them (leg lengths). */
void upright(APose& p, const ClipContext& a, double k, const Stance& o = {});
/** A place on a way through places: each part of it by itself, eased from one to the next. */
Vec3 track(double t, const List<std::pair<double, Vec3>>& k);

const Named<Gait>& PRIMATE_GAITS();
/** What monkeys and apes do alike: the plan's clips on their own hands and feet, and what they are loved for. */
OwnClips primateClips();
/** The great apes' own. */
OwnClips apeClips();
/** The monkeys' own: a tail long enough holds all of them, and the others hang by their feet. */
OwnClips monkeyClips();

// ---- what they wear ---------------------------------------------------------------------------------------------------------------------------------
/** What clothes have to know of a head and a hand: places of the head in its own units, the root of the left ear, and the fingers' length and thickness and the palm's half width. */
struct Fit {
  Kit::Local h;
  Face face;
  V3 ear{};
  double F = 0, r = 0, w = 0;
  /** How far the hat's place stands over the crown, in halves of the head's width. */
  double lift = 0;
};
/** Places of its own for hats, collars and what goes round the trunk; and the fit for clothes. */
void dressed(Kit& k, Fit o, bool tailless = false);

}  // namespace fx::animals::primates
