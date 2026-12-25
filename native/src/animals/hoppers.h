#pragma once
#include "../core/prims.h"
#include "kit.h"
#include "paint.h"
#include "pose.h"
#include "types.h"

/** What the rabbit and the kangaroo share: how a leap goes up and comes down, long feet that roll off the ground, arms and tails put where they are wanted, and a few ways to draw cloth. */
namespace fx::animals::hoppers {

inline constexpr double D = PI / 180;
inline AnimalClip clip(const Str& label, const ClipKind& kind, const ClipLength& length, bool loop, ClipFn fn, const ClipMore& more = {}) { return clipOf(label, kind, length, loop, std::move(fn), more); }

// ---- where things are in a pose -----------------------------------------------------------------------------------------------------------------
/** The leg length the poses of a skeleton go by, as the solver has it. */
double legOf(const Skel& s);
struct BoneAt { Vec3 p; Quat q; };
/** Where a bone's joint is and how it lies, by what the pose has turned so far (what the solver does later, lying down and stooping, is not in it). */
BoneAt bone(const APose& p, std::string_view name);
/** Where a point that rides on a bone is; `at` is where it is as the animal is modelled. */
Vec3 point(const APose& p, std::string_view name, const Pt& at);
/** A bone turned to where the world wants it, `k` of the way, whatever the bones before it do: round to its left, up, and tilted (its left side up). */
void aim(APose& p, std::string_view name, double k, double left, double up, double tilt = 0);
/** The trunk turned nose up by so many degrees about a joint of its own, which stays where it is: the hips of one that sits up. */
void tilt(APose& p, double deg, std::string_view about = "Hips");
/** A foot (or a hand) brought to a place in the world, `k` of the way from where the pose has it. */
void put(APose& p, std::string_view id, const Vec3& at, double k = 1);
struct ArmWay { double out = 0, up = 0, ahead = 0, hang = 0, curl = 0, splay = 0, flex = 0; };
/**
 * An arm, which goes with the trunk and not with the ground: its hand held to the chest's own space, so many leg lengths
 * out, up and ahead of where it hangs as modelled. Called when the trunk is where it is going to be.
 */
void arm(APose& p, std::string_view id, const ArmWay& o = {}, std::string_view on = "Chest");
/** A point of the body as modelled, and the bone it rides on. */
struct Low { Str bone; V3 at; };
/** The body let down (or up) until the lowest of some points of it lies on the ground, `k` of the way: [bone, where it is as modelled]. */
void settle(APose& p, double k, const List<Low>& pts, double over = 0);
/** The forehand let down (`most` degrees) about the hips until the paws that stand (`up` nought) are within reach: a chest does not rise further than its arms are long. */
void lean(APose& p, double most = 40);
/** Feet in the air held no further from the hip than the leg is long, nor nearer than it folds: `F`, `H`, or one by its name. */
void within(APose& p, std::string_view which);
/** An arm that hangs from a trunk: its hand held no further from the shoulder than the arm is long, nor nearer than it folds, wherever the ground is. */
void reach(APose& p, std::string_view id, double near = 0.34);
/** A foot too near its hip for the leg to fold there: moved out along the ground, at its own height, as far as the leg needs. */
void roomFor(APose& p, std::string_view id, double near);
/** The forehand let down (or up) about the hips, `k` of the way, until the shoulders are `high` over the ground (in the animal's own units). */
void stoop(APose& p, double high, double k = 1);
/**
 * A tail that stands on the ground as a leg does: the joint `n` along it brought to a height and a place (its own units,
 * in the plane the animal goes in), in one even bend from the root, steepest there; what comes after it lies as it does
 * at rest. It never rises again towards its end: under a low rump it slips back until it lies. `k` of the way from where the pose has it.
 */
void tailTo(APose& p, double y, double z, int n, double k = 1, double left = 0);
/** A thick tail kept on the ground and not in it, however it is turned: each piece of it is lifted until its end is `r` over the ground (by its number, in the animal's own units). */
void overGround(APose& p, const Fn<double(int i)>& r);
/** A bump that comes round with a gait: 1 at `at`, nought `wide` to both sides of it. */
double pulse(double u, double at, double wide);

// ---- how a leap goes ----------------------------------------------------------------------------------------------------------------------------
/** How high something goes, in leg lengths, that is so many of a clip's seconds in the air: nothing falls faster or slower than that. */
double rise(const ClipContext& a, double seconds);
/**
 * How long a leap lasts, in seconds of its clip: `want`, or for one with short legs what takes it as high as such legs
 * throw it (its clips are slow for its size, and it would hang in the air like a flea).
 */
double airOf(const ClipContext& a, double want, double whole);
/** The same for a gait, whose stride takes `time` seconds on a leg a metre long: `air` of it (0 to 1) off the ground. */
double riseOf(double time, double air);
/** A height through moments, each with the speed it has there: [when, height, height a second]. For a path that joins on to a fall. */
double path(double t, const List<V3>& k);
struct Leap {
  /** When it is lowest before, off the ground, on it again, lowest after, and at rest. */
  double low = 0, off = 0, on = 0, sunk = 0, rest = 0;
  /** How far it is down before and after, and how much higher than at rest it is as its feet leave (its legs are long then) and as they come down. */
  double crouch = 0, sink = 0, tall = 0, land = 0;
};
struct LeapAt { double y = 0, air = 0, up = 0; };
/** The height of a body over a leap, in leg lengths, and how far through the air it is (0 before, 1 after): gathered, thrown, falling as a thing falls, and taken up in the joints. */
LeapAt leap(double t, const ClipContext& a, const Leap& o);
/** The height of a body that hops along, in leg lengths over the mean: `u` 0 to 1 from the moment its feet come down, `down` of it on the ground, in strides of `time` (as `Gait.time`). */
double hopping(double u, double down, double time);
struct Step {
  /** Where on its way the foot is, from 1 (as far ahead as it comes) to -1. */
  double way = 0;
  /** How far through its time on the ground, or through the air; -1 when it is not there. */
  double on = 0;
  double air = 0;
};
/** A foot of a gait: on the ground it goes back as fast as the ground does, and leaves and meets it at that speed (or, of a very quick one, near it: it would swing out beyond its reach). */
Step step(double u, double beat, double down);
struct SoleWay { double half = 0, mid = 0, lift = 0, over = 0, out = 0, roll = 0.45, tuck = 0, curl = 30, trail = 0, toes = 0.13, keep = 0; };
/** A long hind foot over its step: flat on its sole as it comes down, then the heel up and off over the toes; `half` leg lengths to each side of `mid`, lifted `lift` in the air (over `over`, the height of the body itself) and drawn out `trail` behind as it leaves. `keep` of it stays level all the while, for one that creeps. */
void sole(APose& p, std::string_view id, const Step& s, const SoleWay& o);
/** The whole animal turned to its left where it stands, its feet with it (what they do on the ground they go on doing the way they went). */
void veer(APose& p, double deg);
struct EarWay { double back = 0, out = 0, turn = 0, bend = 0, droop = 0; };
/** One ear ('L' or 'R') for itself: its bones from the root out, `back`, `out` and `turn` as `APose.ears` has them, `bend` over its length backward, `late` the tip after the root. */
void ear(APose& p, char side, const EarWay& o);
inline void ears(APose& p, const EarWay& o) { ear(p, 'L', o), ear(p, 'R', o); }

// ---- form and paint -----------------------------------------------------------------------------------------------------------------------------
/** What the paint has to know of a body beyond the place it is asked about: kept by the traits it was made from, which are its own for each animal. */
template <class T> T& note(const Traits& t, T v) { return t.kept.set<T>(std::move(v)); }
template <class T> const T& noted(const Traits& t) { if (const T* v = t.kept.find<T>()) return *v; throw Refused("nothing was noted of this animal"); }
/** The cut of a mouth under a name of its own, so that the paint has a say in it: how deep a place lies says what is lip and what is red. */
void cutAs(Flesh& f, const Str& name);
/** A border as fur has it: teeth `gap` long along the form that point the way the hair lies, about -0.5 to 0.5. */
double jag(const Spot& p, double gap, double seed = 0);

/** `EyeOptions & { lash, low }`, in this order. */
struct WetEyes {
  V3 at{};
  double r = 0;
  V3 dir{};
  double iris = 0.6;
  double pupil = 0.5;
  Str shape = "round";
  double lid = 12;
  double slant = 0;
  double rim = 0.22;
  double glint = 0.26;
  Str bone;
  Str lidBone;
  double lash = 0;
  double low = 48;
};
/**
 * The eyes of an animal that is hunted: big and dark, at the sides of the head, each between two lids, with a light in
 * it that lies flat so that the lid goes over it. `lash` is a dark edge on the upper lid.
 */
void eyes(Kit& k, const WetEyes& o);
/** Whiskers (a channel of the species' own, with `ink: false`): thin hairs from the lip, each [height, how far up it goes, how long], in head sizes. */
void whiskers(Kit& k, const Fn<V3(double x, double y, double z)>& h, double hs, const V3& root, const List<V3>& hairs, double back = 0.3, double thick = 0.0015);

// ---- cloth and such -----------------------------------------------------------------------------------------------------------------------------
/** A place on cloth or skin, the way out there, and the bones that move it. */
struct Edge { Vec3 p, n; Skin skin{}; };
using Edges = List<Edge>;
/** Where cloth is: over nought at a place of the form of a name. */
using Where = Fn<double(const Vec3& p, std::string_view part)>;
/**
 * Cloth that is the skin itself, `off` out from it wherever `where` is over 0, so that it bends as the body does and
 * nothing comes through; cut along the line where `where` is nought. The fur under it is laid flat. Gives those edges,
 * each a closed line. What it is asked about is a place and the name of its form.
 */
List<Edges> shell(Kit& k, std::string_view channel, const Of<double(const Vec3& p, const Vec3& n)>& off, const Where& where);
/** No lock stands where `where` is over nought: it lies under the cloth. */
void tuck(Kit& k, const Where& where);
/** A hem along an edge of a `shell`: evened out, `r` thick, or [thick, wide] lying on the cloth. */
void hem(Kit& k, std::string_view channel, const Edges& line, const Two& r, double lift = 0);
/** A flat band along a line of places that each know which way is out: `wide` to both sides of it, `thick` over it. */
void tape(Kit& k, std::string_view channel, const Edges& line, const Of<double(double f)>& wide, double thick, bool closed = false);
/** Points through which something lies on the body: on the skin and `off` out from it. (`n` pieces; five for each point where nothing is said.) */
Edges along(Kit& k, const Pts& pts, double off = 0, int n = 0, bool trunk = false);
struct PatchOptions {
  /** Its half width and height. */
  V2 r{};
  double off = 0;
  double thick = 0;
  /** Its outline by the angle (none: 1, an ellipse). */
  Fn<double(double a)> shape;
  Pt up{0, 1, 0};
  double bulge = 0;
  /** The channel of its edge ("": its own), and how wide that is (none: as thick as it is). */
  Str hem;
  Opt<double> edge;
  Opt<Skin> skin;
};
/** Places on a `patch`, -1 to 1 both ways. */
class Patch {
  Kit* k;
  /** The middle, and the ways out of it, across and up. */
  Vec3 at, out, x, y;
  PatchOptions o;
 public:
  Patch(Kit& k, const Pt& at, const PatchOptions& o);
  Edge operator()(double u, double v, double lift = 0) const;
  const Vec3& normal() const { return out; }
};
/** A piece sewn on: a pocket, a patch, a plate. `r` its half width and height, `shape` its outline by the angle (1: an ellipse). Gives places on it, -1 to 1 both ways. */
Patch patch(Kit& k, std::string_view channel, const Pt& at, const PatchOptions& o);
/** An outline with corners for `patch`: `e` 2 is round, 8 nearly a box. */
inline Fn<double(double a)> boxed(double e = 5) { return [e](double a) { return pow(pow(abs(cos(a)), e) + pow(abs(sin(a)), e), -1 / e); }; }
/** Stitches along a line: dashes of thread lying on the cloth. */
void stitches(Kit& k, std::string_view channel, const Edges& line, double r, int every = 2);
/** A button: a disc with a rim and two holes. */
void button(Kit& k, std::string_view channel, const Edge& e, double r, std::string_view dark = "");
struct BowOptions { double ends = 0.9; Vec3 up{0, 1, 0}; };
/** A bow of ribbon that stands out along `n`: two loops with a fold in them, two ends, a knot. `size` from its middle to the end of a loop. */
void bow(Kit& k, std::string_view channel, const Vec3& at, const Vec3& n, double size, const Skin& skin, const BowOptions& o = {});
/** Something turned on a lathe that stands along `up` at a place: [half width, height] from its foot. `flat` presses it, `cols` how round. */
void turned(Kit& k, std::string_view channel, List<V2> prof, const Mat4& m, const Skin& skin, int cols = 24, const Fn<void(Vec3& p, double a, int i)>& warp = {});

}  // namespace fx::animals::hoppers
