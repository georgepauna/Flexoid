#pragma once
#include "clips/quadruped.h"
#include "flesh.h"
#include "keep.h"
#include "kit.h"
#include "paint.h"

/** What pigs and boars wear. A species of them calls it after `bring_animals_clips_quadruped()` and before it registers itself. */
namespace fx { void bring_animals_swine(); }

/** What a pig and a boar have in common: the disc of the snout, trotters, a tail that is drawn by itself, their clips and what they wear. */
namespace fx::animals::swine {

// ---- the body ---------------------------------------------------------------------------------------------------------------------------------------
/** The tail's bones along points (the last one is its end, not a bone), and the snout's. */
Skel swineBones(Skel s, const List<V3>& tail, const V3& snout);
/** A corkscrew from `root`: `turns` of it, `r` wide, `long_` from end to end. It goes round an axis between back and left, so that it is a loop from behind and from the side as well. */
List<V3> coil(const V3& root, int n, double turns, double r, double long_);
struct OnRope { Vec3 p; Skin skin; };
/** The tail: a rope along its bones with the coat's colour, thick at its root, `thin` at its end. Returns the places along it. */
Fn<OnRope(double f)> rope(Kit& k, double r, double thin = 0.45);
/** The curl taken out of the tail, `much` of it (0 to 1), until it goes `way` and hangs down towards its end by `drop`. Call it before anything else moves the tail, or after. */
void uncurl(APose& p, double much, const V3& way = {0, -0.6, -1}, double drop = 0.6);

struct DiscOptions { double nostril = 1; Opt<double> long_; double hollow = 0.88; };
/** The end of the snout: a flat disc with a rim, two nostrils in it. `at` is the middle of its face, `r` its half width and height; it looks `tilt` degrees up. */
void disc(Flesh& f, const V3& at, const V2& r, double tilt = 8, const DiscOptions& o = {});

struct LegsOptions { double w = 1, thin = 1, fur = 1, shoulder = 1, ham = 1, dry = 1; };
/** The four legs: a flat shoulder and a ham that run into the trunk, short dry bones under them. `w` is how heavy the body is, `thin` how thick the bones; `shoulder`, `ham` and `dry` make more or less of each. */
void swineLegs(Kit& k, const LegsOptions& o);
void trotters(Kit& k, double w, double h = 0.042);

/** A fold for the pen: its line, how wide and how dark it is, and the box round it. */
struct PenLine { List<V3> line; double wide = 0, dark = 0; V3 lo{}, hi{}; };
struct Pen { List<PenLine>& to; double wide = 0; double dark = 0.5; };
/** A line pressed into the skin that need not be drawn on it: a point far out to the side is taken straight in to the skin, any other to its nearest place, and more points between them. With `pen` the paint draws it as well (`Notes.pen`), so wide at its middle. */
void pressed(Flesh& f, const List<V3>& line, double width, double depth, const Opt<Pen>& pen = {});
/** The folds drawn with a pen, the same on both sides; each runs out at its ends. */
void drawn(Spot& p, const List<PenLine>& pen);

/** Places strewn over the skin where `where` says (0 to 1), `gap` apart, as `Kit.shag` strews its locks, for what is no lock. */
void strewn(Kit& k, const Fn<double(const ShagAt& p)>& where, double gap, const Fn<void(const Vec3& p, const Vec3& n, int id)>& put);
/** A curl of wool lying on the skin: a rope wound into itself, its middle standing out. */
void curl(Kit& k, const Vec3& p, const Vec3& n, double r, double thick, int id);
/** Pale lashes on the edge of the upper lid. */
void lashes(Kit& k, const V3& at, double r, const V3& dir, double lid, std::string_view channel, double long_ = 0.55);

// ---- what the paint has to know of the body it is on ------------------------------------------------------------------------------------------------
/** The left one of a pair of tusks: the points it runs through, how thick it is at its root, and the jaw it is in. */
struct Tusk { List<V3> line; double r = 0; Str bone; };
struct Mouth { V3 corner{}, tip{}; double open = 0, gap = 0, sag = 0; };
struct Disc { V3 at{}; V2 r{}; double tilt = 0, wide = 1; };
struct Notes { V3 head{}; double hs = 1; V3 sh{}, hip{}; double knee = 0, hock = 0; V3 body{}, eye{}; List<PenLine> pen; Mouth mouth; Disc disc; List<Tusk> tusks; };
inline void notes(const Traits& t, Notes n) { keep("swine", t, std::move(n)); }
const Notes& recall(const Traits& t);
/** Its tusks, known only when they are drawn. */
void tusked(const Traits& t, List<Tusk> tusks);
/** The mouth and the nostrils drawn where they are to a pixel: what the mesh knows of them is one cell coarse, and its edge is the teeth of a saw. */
void openings(Spot& p, const Notes& n);

// ---- how they move ----------------------------------------------------------------------------------------------------------------------------------
/** What a kind of swine does its own way within the same clips. */
struct Ways {
  /** Half the height of the disc, reference units: how far over the ground its middle stays. */
  double (*rim)(const ClipContext& a);
  /** How far the trunk is pitched up to sit, degrees: with short legs less. */
  double (*sit)(const ClipContext& a);
  /** The tail when it is happy and when it is not: a curl comes out of it, a straight one is let down. */
  void (*droop)(APose& p, const ClipContext& a, double k);
  /** How far the belly hangs under the joint of its trunk, reference units. */
  double (*belly)(const ClipContext& a);
};
/**
 * All its clips, the plan's as well, so that a belly that nearly drags does not go into the ground, one that lies high
 * on its fat has its feet where they reach, and the shortest legs do not whip: they go round faster, and fold less for it.
 */
OwnClips able(const Ways& w, const OwnClips& own);
/** The snout brought down to the ground, or into it (`over` under 0), looking `pitch` degrees down; one forefoot before the other. */
void nosing(APose& p, const ClipContext& a, const Ways& w, double k, double over, double pitch);
OwnClips swineClips(const Ways& w);

// ---- what they wear ---------------------------------------------------------------------------------------------------------------------------------
/** What the body has of a slider, 0 where it has none of the kind. */
inline double some(const Kit& k, std::string_view name) { const double* v = k.traits.body.find(name); return v ? *v : 0; }
/** Hair, curls and bristles that grow within `near` of these places are under what is worn there. */
void tuck(Kit& k, const List<Vec3>& pts, double near);
/** `Kit.strap`, drawn tight: the hair under it lies flat and what grows beside it does not hang over it. */
List<RingPoint> belt(Kit& k, std::string_view channel, const Pt& centre, const Pt& normal, StrapOptions o);
/** A strap from the girth round the breast and back to it, low before the forelegs and over the points of the shoulders, that moves as the skin under it does. */
List<RingPoint> breastband(Kit& k, std::string_view channel, double wide, double thick);
/** A ring of round bar about an axis. */
void hoop(Kit& k, std::string_view channel, const Vec3& at, const Vec3& axis, double R, double r, const SkinAt& skin);
/** A tied bow: two puffed loops pinched at the knot, their folds, and two ends that hang by `tails` (in its own half widths). `x` is along it, `out` the way it faces. */
void bow(Kit& k, std::string_view channel, const Vec3& at, const Vec3& x, const Vec3& out, double size, const Skin& skin, double tails = 1, double off = 0);
/** A place on laid cloth (`Kit.cover`): `u` along it from behind, `v` across from its left hem to its right one. */
Vec3 onCloth(const Sheet& g, double u, double v, double lift = 0);

}  // namespace fx::animals::swine
