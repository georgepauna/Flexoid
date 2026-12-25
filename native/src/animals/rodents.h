#pragma once
#include "hoppers.h"

/** What the mouse and the squirrel share: a small body hunched over long hind feet, a big head on hardly any neck, hands, gnawing teeth, and how such a one goes about. */
namespace fx::animals::rodents {

using hoppers::bone, hoppers::clip, hoppers::D, hoppers::ear, hoppers::ears, hoppers::Edge, hoppers::Edges, hoppers::jag, hoppers::Leap, hoppers::legOf, hoppers::point, hoppers::put, hoppers::settle, hoppers::sole, hoppers::Step, hoppers::step, hoppers::tilt;

// ---- the body -----------------------------------------------------------------------------------------------------------------------------------
struct TailForm {
  /** From its root to its end as it stands, seen from the side: one bone less than points. */
  List<YZ> line;
  /** Half its width along it (0 the root, 1 the tip), to the side and up. */
  Fn<V2(double f)> r;
  /** What clothes it: rings of 'bare' skin, 'thin' fur, long 'fur', or scales on a blade ('paddle'). */
  Str kind;
  /** Its fur: how long at `f` (0.05), and how much of it stands out from the tail. */
  Fn<double(double f)> hair;
  Opt<double> rise;
};
struct RodentForm {
  Str id;
  /** All but the tail, which `tail` gives. */
  QuadJoints joints;
  /** How big the head is with its slider at 1. */
  double head = 1;
  Fn<TailForm(const Traits& t)> tail;
  /** More bones, once the usual ones are there. */
  Fn<void(Skel& s, const Traits& t)> more;
};
const Rec<SliderDef>& RODENT_SLIDERS();
double headOf(const Traits& t, const RodentForm& F);
/** Where the muzzle ends, in head sizes ahead of the head's joint. */
double tipOf(const Traits& t);
/** The left ear, in head sizes: where it stands on the skull. */
inline constexpr V3 EAR{0.034, 0.066, 0.004};
Skel rodentSkeleton(const Traits& t, const RodentForm& F);

/** Where things are on this one, for the paint and for what it wears. */
struct Notes {
  double hs = 1;
  /** A place on the head, in head sizes from its joint. */
  Kit::Local h{};
  const Flesh* flesh = nullptr;
  double tip = 0;
  V3 eye{};
  /** How high its back and its belly are, and where its breast is. */
  double back = 0, belly = 0, fore = 0;
  List<V3> tail;
  TailForm tf;
};
const Notes& notes(const Traits& t);
void rodentFlesh(Kit& k, const RodentForm& F);
/** Along a line of points: how far a place is along it (0 to 1). */
double alongLine(const List<V3>& line, double x, double y, double z);

// ---- what is not skin -----------------------------------------------------------------------------------------------------------------------------
const Rec<ChannelLook>& RODENT_CHANNELS();
struct RodentLook {
  /** The round ear: how much narrower than long (1 round), and how far its opening is turned out. */
  struct Ear { double wide = 1, long_ = 1, cup = 0.62; bool point = false; } ear;
  double claws = 0.006;
  /** Skin between the hind toes, as far down them (0 to 1). */
  double web = 0;
  double whiskers = 1;
  /** How far down the upper lid is, degrees, and how it is tipped. */
  double lid = 6;
  double slant = -4;
};
void rodentParts(Kit& k, const RodentLook& o = {});
struct BrushOptions { double gap = 0, wide = 0, rise = 0, seed = 0, thick = 0.4, flat = 0; };
/** Long fur on a tail: locks from every side of it that lie along it and stand out as they go. */
void brush(Kit& k, const BrushOptions& o);
/** The fur that stands out from a body: cheeks, breast, rump and belly, and with `fur` over 1 all over it. */
void rodentFur(Kit& k);

// ---- the paint ------------------------------------------------------------------------------------------------------------------------------------
using Colors = Rec<RGB>;
/** Where a place of the coat is, in the words the patterns of both use. */
struct Where { const Notes& N; double u, v, z; bool head, trunk, fore, hind, tail, ear; double wild, fine, low, back, tailAt, eyeD; };
Where whereOf(const Spot& p, const Traits& t);
/** Naked skin at the ends of the legs, how far up it goes (reference units over the ground), with the fur's own edge. */
void bareFeet(Spot& p, const Colors& c, const Where& W, double high, const RGB& tone);
inline void bareFeet(Spot& p, const Colors& c, const Where& W, double high = 0.03) { bareFeet(p, c, W, high, c["skin"]); }
/** The lips, the split under the nose and the mouth behind them; the lids; a bare tail in rings. Last of all. `dots`: where the whiskers stand. */
void rodentFace(Spot& p, const Colors& c, const Traits& t, const Where& W, bool dots = true);

// ---- how it holds itself --------------------------------------------------------------------------------------------------------------------------------
/** A value that goes from one to the next in quick jerks and rests between them, as a small head does: [when it goes, to where]. */
double snap(double t, std::initializer_list<V2> k, double quick = 0.12);
/** As it stands about, its long feet flat on the ground. */
void stood(APose& p, const ClipContext& a, double run = 0);
/** The trunk brought up if it would go into the ground: a fat one on short legs has nowhere to go. */
void clear(APose& p, const ClipContext& a);
/** How a tail lies against how it is modelled: `up` its angle against the ground at `f` along it (0 to 1, degrees; none: as it is), `side` its turn to the left there, `k` of the way. Called once the trunk is where it is going to be. */
void tailAs(APose& p, double k, const Fn<double(double f)>& up, const Fn<double(double f)>& side = {});
/** What sort of tail it has: one that drags, one that is carried over the back, or hardly any. */
enum class Tail { cord, plume, stub, flat };
Tail tailKind(const ClipContext& a);
/** The tail of one that stands or sits: a cord lies on the ground in a loose S, a plume stays over the back. */
void restTail(APose& p, const ClipContext& a, double u, double k = 1);
/** The tail of one that runs: straight out behind, going up and down after the body. */
void runTail(APose& p, const ClipContext& a, double u, double up = 8, double much = 12);
/** One jerk of a plume that runs from its root to its end: `k` how hard. */
void flick(APose& p, const ClipContext& a, double k, double side = 0);
/** How far a leg is from its hip to the ball of its foot when it is all but straight. */
double span(const Skel& s, std::string_view id);
/** A hand (or a foot) brought to a place, or as near it as the arm is long, `k` of the way. */
void reach(APose& p, std::string_view id, const Vec3& at, double k = 1);
struct HandsAt { double out = 0.2, up = -0.24, ahead = 0.55, curl = 40, grip = 0; bool own = false; };
/** The hands before the breast of one that sits up: `out`, `up` and `ahead` of the middle between its shoulders, in arm lengths, upright whatever the trunk does (`own`: by the trunk itself). `only` "FL" or "FR". */
void hands(APose& p, double k, const HandsAt& o = {}, std::string_view only = "");
/** A place on the head as it is modelled, in head sizes from its joint, where the pose has brought it. */
Vec3 onHead(const APose& p, double x, double y, double z);
/** Where the muzzle ends on this one, in head sizes. */
double muzzleOf(const ClipContext& a);
/** A hand ("FL", "FR") brought to a place on the head. */
void toFace(APose& p, std::string_view id, const V3& at, double k, double curl = 30, double grip = 0);
/** Sitting up on its haunches, `k` of the way, the trunk `deg` up about the hips that come over the feet; `high` leg lengths up off its rump when it stands on its toes. What the hands do is left to who calls. */
void haunches(APose& p, const ClipContext& a, double k, double deg = 48, double high = 0);
/** Lying with everything folded away under it. */
void loaf(APose& p, const ClipContext& a, double k);
/** Rolled up in a ball on its side, nose to tail, `k` of the way. */
void ball(APose& p, const ClipContext& a, double k);
/** Over on its side (its right) as if thrown there, `k` of the way. */
void fallen(APose& p, const ClipContext& a, double k);
/** Hair on end: every bone of a bushy tail a little bigger. */
void bristle(APose& p, double k);
/** Both cheeks filled, `k` of the way (0 to 1); `only` the "Left" one, or the "Right". */
void stuffed(APose& p, double k, std::string_view only = "");

// ---- how it goes ------------------------------------------------------------------------------------------------------------------------------------------
struct TripWay { double much = 1; int way = 1; V2 at{0.06, 0.04}; double out = 0; };
/** The steps of a gait on long flat hind feet and quick hands; `at` leg lengths the middle of a step lies ahead: [fore, hind]. */
void trip(APose& p, const ClipContext& a, double u, const Gait& g, const TripWay& o = {});
struct BoundWay { double fly = 0, tall = 0.16, trail = 1.7, arch = 0, pitch = 0, hind = 0, fore = 0, deep = 0; V2 lift{}; V2 at{0.02, -0.3}; };
/** At speed: thrown off both hind feet, stretched out in the air, down on the hands one after the other, and the back bent double until the hind feet are down ahead of them. */
void bound(APose& p, const ClipContext& a, double u, const Gait& g, const BoundWay& o);
/** The height of a leap of a small thing: as high as its time in the air allows, and no more than `most` leg lengths, or it would be a blur. */
double vault(double t, const ClipContext& a, const Leap& o, double most);
/** The feet of a leap: on the ground until it is off, drawn after it in the air and put out before it comes down. */
void fly(APose& p, double t, const Leap& o, double kick = 0.3);
/** What is never still: a nose that works in bursts, and the whiskers with it. Laid under every clip. */
AnimalClip alive(const AnimalClip& c);
/** Food held in both hands at the teeth, and those going at it; `turn` turns it in the hands. */
void nibble(APose& p, const ClipContext& a, double t, double k = 1, double turn = 0);
/** Up (or, head first, down: `way` -1) something as steep as a wall that stands before it: its feet take hold by turns, hands far over its head. */
void climbing(APose& p, double u, const ClipContext& a, int way, double much = 1);

const Clips& RODENT_CLIPS();
/** The clips of a kind: the plan's, `RODENT_CLIPS` over them, its own over those, every one with a nose that is never still. */
OwnClips rodentClips(const OwnClips& own);
/** What a gait of these is like: short legs that go round fast. */
const Named<Gait>& RODENT_GAITS();

// ---- for what they wear ---------------------------------------------------------------------------------------------------------------------------
/** The lines a tailor goes by on so small a customer: how far a place is from the arm, from the haunch, behind the neck (all over nought where there is room for cloth), and points on the skin. */
class Tailor {
  Kit& k;
  Vec3 hp, kn, top, c, r;
 public:
  /** The left shoulder, the elbow, the root of the neck, and the way from the breast to the head. */
  Vec3 sh, el, n1, dir;
  double fat = 0;
  explicit Tailor(Kit& k);
  double arm(const Vec3& p) const;
  double haunch(const Vec3& p) const;
  double neck(const Vec3& p) const { return -Vec3(p).sub(n1).dot(dir); }
  /** Down the breast and on under it, from the throat. */
  Edges front(double off, double from = 0, double to = 1) const;
  /** A place on the trunk at `z` along it, `deg` round from the top by the left. */
  Vec3 side(double z, double deg) const;
};
inline Tailor tailor(Kit& k) { return Tailor(k); }
/** Fur and flesh a piece of cloth may lie on. */
inline bool soft(std::string_view part) { return part == "trunk" || part == "neck" || part == "foreleg" || part == "haunch"; }
/** A place on the skull for a hat, before the ears and over the brow: a matrix, in head sizes. */
Mat4 crownAt(const Kit& k, double z, double y, double tip = 0, double roll = 0);
/** The fur of its brow, that has to go under a hat. */
void mop(Kit& k);
/** A round spot that lies on something: a hole in a cheese, a dent in a thimble. */
void dot(Kit& k, std::string_view channel, const Vec3& p, const Vec3& n, const Two& r, const Skin& skin, double lift = 0.0006);
struct SlabOptions {
  /** The channel of its rim ("": its own), and how much that is rounded (none: 0.18 of its height). */
  Str rim;
  Opt<double> round;
  /** How high its foot is over the plane, at a place of its outline. */
  Fn<double(double x, double z)> foot;
};
/** A flat thing with an outline (star shaped about its middle, going round against the clock as seen from over it) and a thickness, in the plane of x and z of a matrix, its rims a little rounded. */
void slab(Kit& k, std::string_view channel, const List<V2>& line, double high, const Mat4& m, const Skin& skin, const SlabOptions& o = {});

}  // namespace fx::animals::rodents
