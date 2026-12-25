#pragma once
#include "clips/quadruped.h"
#include "kit.h"
#include "paint.h"
#include "pose.h"
#include "types.h"

/**
 * What the hippo, the sloth and the anteater have in common with their kin, which is little enough: bodies given by numbers, a pose that
 * knows where its bones are, and the tools their things are made with. (Their files call `bring_animals_clips_quadruped()` first.)
 *
 * What TypeScript works out once for an animal's traits (`once`) is `t.kept.get<Look>([&] { … })` in the species' own file.
 */
namespace fx::animals::oddities {

inline constexpr Vec3 UP{0, 1, 0}, AHEAD{0, 0, 1};
/** Places round a middle, their distances times `s`: `const auto h = placed({0, y, z}, hs); h(0, 0.05, 0.1)`. */
inline Kit::Local placed(const V3& at, double s) { return {at, s}; }
/** Half widths times `s`: `const Sized S{hs}; S(0.04, 0.05)`. */
struct Sized {
  double s = 1;
  Radius operator()(double x, double y) const { return {x * s, y * s}; }
  Radius operator()(double x, double y, double z) const { return {x * s, y * s, z * s}; }
};
/** Joints with forelegs and hind legs of their own length each, and arms that hang further out. */
QuadJoints limbs(const QuadJoints& q, double fore, double hind);

// ---- the body --------------------------------------------------------------------------------------------------------------------------------------
/** A place along the trunk: by a joint and so far ahead of it, how high the back is over that joint, how deep the belly under it, half the width. */
struct Band { Str joint; double ahead = 0, over = 0, under = 0, wide = 0; };
struct TrunkOptions { double fat = 0, join = 0.045, e = 2, low = 0.03; Str part = "trunk"; };
void trunk(Kit& k, const List<Band>& bands, const TrunkOptions& o = {});
/** A ring round a leg between two of its joints (named without the side): how far from the one to the other, its widths, and how far its middle is off that line. */
struct Ring { Str a, b; double v = 0; Radius r; double dx = 0, dy = 0, dz = 0; };
struct LegOptions { double join = 0.045, k = 0.018, cap = 0.4; Fn<void()> more; };
/** One pair of legs, drawn inside `Flesh::both`: a tube through its rings, and what `more` adds to the same limb. */
void leg(Kit& k, std::string_view name, const Str& part, const List<Str>& bones, const List<Ring>& rings, const LegOptions& o = {});
const List<Str>& FORE();
const List<Str>& HIND();
struct WrapOptions { double from = -100, to = 110, wide = 0.008, dip = 0.005; Str part; };
/** The half circle of folds round a limb: `n` of them `gap` apart below one another. */
void wraps(Kit& k, double x, double y, double z, double r, int n, double gap, double deep, const WrapOptions& o = {});

// ---- the coat --------------------------------------------------------------------------------------------------------------------------------------
/** A border as fur has it: teeth `gap` long along the form that point the way the hair lies, about -0.4 to 0.7, to be added to the place where one colour gives way to the next. */
double jag(const Spot& p, double gap, double seed = 0);
/** The same for a border across the form: teeth side by side round it. */
double fringe(const Spot& p, double n, double seed = 0);
/** The way the pen's strokes lie, set by hand: along and across, in units. */
inline void lies(Spot& p, double along, double across) { p.along = along, p.past = 0, p.girth = 1, p.round = across / DEG; }

// ---- how they move ----------------------------------------------------------------------------------------------------------------------------------
using quadruped_clips::carried;
inline AnimalClip clip(const Str& label, const ClipKind& kind, const ClipLength& length, bool loop, ClipFn fn, const ClipMore& more = {}) { return clipOf(label, kind, length, loop, std::move(fn), more); }
/** One of the plan's clips with something of this animal's own over it. */
AnimalClip also(std::string_view name, ClipFn more, const ClipMore& o = {});
/** How far the mouths here are open as they are modelled, degrees: `jawOpen` of each of them. */
inline constexpr double AJAR = 9;
/** To be called once by a species' `parts`, for `settle`, `tidy` and `chin`; `nose` is the place of the muzzle that touches the ground when it eats. */
void remember(Kit& k, const V3& nose);
struct Hide;
/** Where the bones are in a pose as it is so far, in the animal's own units (its legs apart, which the solver brings to where their feet are asked). */
class Now {
  const APose& p;
  double y(const Hide& h) const;
 public:
  List<Quat> q;
  List<Vec3> o;
  Now(const APose& p, const ClipContext& a);
  /** Where a place of the standing animal has come to that goes with a bone (its joint, if none is given). */
  Vec3 at(std::string_view bone, const Pt& place = {}) const;
  /** How low the skin comes: all but the legs and the tail, or only what the solver goes by when it lays a body down. */
  double lowest(bool trunk = false) const;
  /** The lowest point of the head, and how far ahead of the neck's root it is. */
  struct Chin { double y = 0, ahead = 0; };
  Chin chin() const;
};
/** A deep jaw kept out of the ground: lifted at the neck where the head hangs low, or held as much higher where the muzzle is brought down to eat. */
void chin(APose& p, const ClipContext& a, double clear = 0.008);
/** The trunk let down or lifted until its lowest place is on the ground, `k` of the way. */
void settle(APose& p, const ClipContext& a, double k = 1, double sink = 0.02);
/** A foot brought to a place, `k` of the way from where it stands; it hangs from its leg. */
void reach(APose& p, const ClipContext& a, std::string_view id, const Vec3& to, double k = 1, const LegSet& o = {});
/** No part of the trunk or the head in the ground, and no foot asked for further than its leg is long (it leaves the ground instead). `floor` false for one that hangs or swims. */
void tidy(APose& p, const ClipContext& a, bool floor = true);
struct Upright { double up = 76, crouch = 0.3, ahead = 0, arch = 8, tip = 0, tail = 0.78, wide = 0.06; };
/** Up on its hind legs, `k` of the way: `up` degrees nose up, the hips over the feet, `crouch` how far its knees are bent (0 to 1), `tip` degrees up on its toes; the head goes on looking ahead. */
void upright(APose& p, const ClipContext& a, double k, const Upright& o = {});
struct Squat { double up = 58, arch = 26, out = 0.2, splay = 34, feet = 0.42; };
/** On its rump with its back `up` degrees and its hind feet before it, `k` of the way; the head goes on looking ahead. */
void squat(APose& p, const ClipContext& a, double k, const Squat& o = {});
struct HandsAt { double ahead = 0, up = 0, apart = 0, curl = 40, splay = 12; };
/** Both forefeet somewhere before it: `ahead` and `up` from between the shoulders, `apart` from the middle, in leg lengths as the world has them (turned with `p.left` only). `own` moves one of them (1 the left): out, up, ahead. */
void hands(APose& p, const ClipContext& a, double k, const HandsAt& at, const Fn<V3(int side)>& own = {});

// ---- what they wear --------------------------------------------------------------------------------------------------------------------------------
/** A frame to make a thing in: at a place, +Y out of it (`n`), +Z the way `ahead` says. */
Mat4 frameAt(const Pt& p, const Pt& n, const Pt& ahead = AHEAD);
/** Points of a frame, their distances times `s`: `const auto P = inside(m, r); P(0, 0.1, 0)`. */
struct Inside { Mat4 m; double s = 1; Vec3 operator()(double x, double y, double z) const { return Vec3(x * s, y * s, z * s).applyMatrix4(m); } };
inline Inside inside(const Mat4& m, double s = 1) { return {m, s}; }
/** A ball with corners: a pouch, a cushion, a loaf. `square` 0 is a ball. */
void pad(Kit& k, std::string_view channel, const Mat4& m, const V3& r, const SkinAt& skin, double square = 0.6, const Fn<void(Vec3& p)>& warp = {});
/** A turned thing in a frame: `prof` its [half width, height] from below upward. */
void turned(Kit& k, std::string_view channel, const Mat4& m, const List<V2>& prof, const SkinAt& skin, double cols = 18, const Fn<void(Vec3& p, double a, int i)>& warp = {});
struct PlateOptions { double dome = 0; int cols = 24; Fn<double(Vec3& p, double a)> wave; };
/** A thin plate in a frame, its outline by the angle round it: a leaf, a petal, a patch. `dome` lifts its middle. */
void plate(Kit& k, std::string_view channel, const Mat4& m, const Fn<double(double a)>& outline, double thick, const Skin& skin, const PlateOptions& o = {});
/** A ring of wire, or a hem. */
void hoop(Kit& k, std::string_view channel, const Mat4& m, double r, double w, const SkinAt& skin, double squash = 1, int n = 20);
/** A round stud with its shine. */
void stud(Kit& k, std::string_view channel, const RingPoint& q, double r, const Opt<Skin>& skin = {});
/** A flat ribbon through points: `wide` across, lying against `n`. */
void ribbon(Kit& k, std::string_view channel, const Pts& pts, const Of<double(double f)>& wide, double thick, const Vec3& n, const SkinOpt& skin = {});
/** A way down over the body from a place: `len` in all, never nearer than `off` to the skin. */
List<Vec3> hang(Kit& k, const Vec3& from, const Vec3& dir, double len, double off, int n = 5);
struct LashOptions { double wide = 0, thick = 0, off = 0.002; bool trunk = false; Opt<Skin> skin; int n = 18; };
/** A strap laid along the skin through points near it, its face out; its fur is pressed flat. */
List<RingPoint> lash(Kit& k, std::string_view channel, const Pts& way, const LashOptions& o);
struct PatchOptions { V2 r{}; Vec3 up = UP; double square = 0, off = 0.004, thick = 0, bulge = 0; Str hem; Opt<double> edge; SkinOpt skin; bool trunk = false; double cols = 20; };
/** Places on a `patch`, -1 to 1 both ways. */
class Patch {
  Kit* k;
  Onto c;
  Vec3 x, y;
  V2 r;
  double off, bulge;
  bool trunk;
 public:
  Patch(Kit& k, const Pt& at, const PatchOptions& o);
  RingPoint operator()(double u, double v, double lift = 0) const;
  const Vec3& normal() const { return c.n; }
};
/** A piece laid on the body round a place: a pocket, a badge, a plate. `r` is half its width and height, `square` 0 round to 1 with corners, `bulge` how far its middle stands out. Gives points of its outside by place on it (-1 to 1). */
Patch patch(Kit& k, std::string_view channel, const Pt& at, const PatchOptions& o);
struct Crown { Inside at; Mat4 m; double r = 0; Skin skin{}; };
/** The head's own frame for hats: over the skull between the ears, `r` half as wide as the skull is there; places in it are in that measure. */
Crown crown(Kit& k, double tilt = 0);
/** The middle line of the trunk for what lies over the back, 0 over the hind legs and 1 over the shoulders. */
List<V3> over(Kit& k, double from, double to, int n = 7);
/** A bow: two loops, a knot and two tails, in a frame (+Y out of what it sits on, +X along it). */
void bow(Kit& k, std::string_view channel, const Mat4& m, double r, const SkinAt& skin, std::string_view knot = {});
Mat4 rot(double x, double y = 0, double z = 0);
/** All of a species' clips over the plan's, with no jaw in the ground and no leg asked for more than its length. */
OwnClips tidied(const OwnClips& own);
Opt<AnimalClip> neat(std::string_view name, const Opt<AnimalClip>& c);
/** Gathered cloth that stands out from a ring of points: tulle, a frill, a petal collar. `out` says which way and how far it goes at each of them, `folds` how many pleats go round and `deep` how deep they are at the edge. */
void frill(Kit& k, std::string_view channel, const List<RingPoint>& ring, const Fn<Vec3(const RingPoint& q, int i)>& out, const Vec3& along, int folds, double deep, double thick, const Fn<Skin(const Vec3& p)>& skin = {});
/** A forefoot that digs, at `s` of its round: down and out ahead, and the earth drawn back under the belly. */
void scoop(APose& p, std::string_view id, double s, double k = 1);

/** A mouth, as `Flesh::mouth` takes it. */
using Mouth = MouthForm;
/**
 * Its lips drawn to a pixel, for the top of the paint. What the mesh knows of a cut is one cell coarse and its edge drips: what is
 * mouth goes by which way a place faces, into the gap or out of the cheek. `from` is how squarely it has to.
 */
void lips(Spot& p, const Mouth& m, double from = 0.8);

}  // namespace fx::animals::oddities
