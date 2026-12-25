#pragma once
#include "birds.h"
#include "clips/bird.h"
#include "kit.h"

/**
 * What the birds on long legs and with long tails share: flamingos, storks and cranes, ostriches and their kin, peacocks
 * and pheasants. A `Build` is the joints and the measures of one of them; a `Family` makes its traits' joints of a table of
 * them; `figure` draws the skin, `coat` the feathers and wings; `bill` any bill that has a line; `loose` a plume that does
 * not hold together. At the end what their clothes are made with.
 */
namespace fx::animals::tallbirds {

using birds::Barb, birds::BirdJoints, birds::BirdWays, birds::feather, birds::trunk;

inline const Vec3 X(1, 0, 0), UP(0, 1, 0);
using V5 = birds::Five;
using RGBs = Rec<RGB>;

struct Build {
  BirdJoints joints;
  BirdWays ways;
  /** The trunk in its own frame, from the breast to the stern: [along, up, half width, over the axis, under it]. */
  List<V5> trunk;
  V2 stern{};
  /** Half widths of the neck where it leaves the breast, at each of its joints and under the skull. */
  Doubles neck;
  /** The skull and the cheeks, from the head's joint: [up, ahead, half width, half height, half length, tipped by]. */
  std::array<double, 6> skull{};
  std::array<double, 6> cheek{};
  /** Bigger than life by so much. */
  double head = 1;
  double eye = 0;
  V2 thigh{};
  Opt<V2> drum;
  /** How far down the shin its feathers go (0.86 a hen's; a wader's 0.4). */
  double bare = 0.86;
  double shank = 0;
  double toe = 0;
  /** The ankle, halfway up what looks like its leg, thicker than the leg by so much. */
  double knob = 1.15;
  V5 wing{};
  /** Half the width of a feather of the wing. */
  double wide = 0.033;
  double tail = 0;
};

/** A place of the head in head sizes from its joint: to the side, up, ahead; the last two from the eye as well. */
struct OnHead { double x = 0, y = 0, z = 0, ey = 0, ez = 0; };
/** A table of builds, the option `build` says which: how big the head is, the joints with the sliders on them (and `last` once more over them), and where on the head a place is. */
class Family {
 public:
  using Last = Fn<BirdJoints(const BirdJoints& j, const Traits& t)>;
  explicit Family(Rec<Build> builds, Last last = {}) : builds(std::move(builds)), last(std::move(last)) {}
  const Build& buildOf(const Traits& t) const { return builds[t.options["build"]]; }
  double headOf(const Traits& t) const;
  const BirdJoints& jointsOf(const Traits& t) const;
  Skel skeleton(const Traits& t, int fans = 1) const { return birds::bird(jointsOf(t), buildOf(t).ways, fans); }
  OnHead onHead(const Spot& p, const Traits& t) const;
  /** The same place in the trunk's own frame: [up from its axis, along it]. */
  V2 inside(const Traits& t, double y, double z) const;

 private:
  Rec<Build> builds;
  Last last;
};

struct FigureOptions { double join = 0.045, brow = 1, finer = 1.8; };
/** In `flesh`: the whole bird by its build. `hs` is how big its head is. */
void figure(Kit& k, const Build& B, double hs, const FigureOptions& o = {});

struct StiltOptions { V2 thigh{}; V2 drum{}; double shank = 0, toe = 0, bare = 0.86, knob = 1.15; };
/** Both legs, as `legs` in birds.h draws them, with the shin bare from `bare` of its way down on (`shin`), and a knob for an ankle. */
void stilts(Kit& k, const StiltOptions& o);

struct CoatOptions {
  double gap = 0.048;
  /** How long a feather is, in gaps. */
  double long_ = 2.1;
  /** How many joints up the neck the small ones go, and how long they are there (hackles, where it is said). */
  double collar = 1;
  Opt<double> collarLong;
  double fluff = 1;
  /** The wings another way: what is not the same in their options. */
  Fn<void(birds::WingOptions& w)> wing;
  double under = 1.45;
  /** How big a feather is at a place of the trunk. */
  Fn<double(const Vec3& p)> back;
  int fine = 0;
};
/** In `parts`: the rows of the body, smaller and smaller into the neck, trousers and the folded wings. */
void coat(Kit& k, const Build& B, const CoatOptions& o = {});
/**
 * A folded wing is flat; a body is not. What `draw` puts on the coat is laid round the trunk: over the back at its upper edge,
 * in to the tail behind. (The joints stay where they are, so an open wing is a little hollow, as a wing is.)
 */
void wrap(Kit& k, const Build& B, double off, const Fn<void()>& draw);
/** The row of small feathers under the wing made longer (straight after `wing()`): what is seen of a wing from below is then the lining, and not the colour of its upper side. */
void underwing(Kit& k, double longer = 1.5);

// ---- bills -------------------------------------------------------------------------------------------------------------------------------------
struct BillLine {
  /** The line of the lips on the middle line, from inside the head to its end: straight, bent, whatever it is. */
  List<V3> line;
  /** Along it (0 to 1): half its width, how high the upper one stands over the line, how deep the lower one hangs under it. */
  Fn<double(double f)> wide, high, low;
  /** How far the lower one goes, and how wide it is against the upper. */
  double lower = 0.97;
  double slim = 0.9;
  /** A round back (1), a ridge (1.6) or a flat one (0.5); the lower one's too. */
  double ridge = 1;
  double keel = 1;
  /** Where a colour ends, 0 to 1 along it: there it has rows for a clean edge. */
  Doubles cuts;
  /** The nostril: how far along, how high up its side, how long. */
  Opt<V3> nostril;
  bool tongue = true;
  int rows = 22;
};
/** Where a bill's line is, the way along it and the way up from it, `f` of the way along. */
class Along {
  Curve c;
 public:
  explicit Along(const List<V3>& line) : c(Pts(line)) {}
  Vec3 at(double f) const { return c(f); }
  Vec3 t(double f) const { return c(min(1, f + 0.02)).sub(c(max(0, f - 0.02))).normalize(); }
  Vec3 up(double f) const { const Vec3 d = t(f); return {0, d.z, -d.y}; }
};
inline Along along(const List<V3>& line) { return Along(line); }
/**
 * A bill, painted by `paint` as feathers are: `barb(p)` has the kind `bill` (the upper half, on the head) or `billLow` (on
 * the jaw), `v` along it from the root to the tip and `u` -1 and 1 at its edges and 0 on its back.
 */
void bill(Kit& k, const BillLine& o);
/** The usual run of a bill's width or height: `a` at its root, `b` before its end, and a round end from `round` on (1: a point). */
Fn<double(double f)> taper(double a, double b, double round = 0.85, double bend = 1);

// ---- paint -------------------------------------------------------------------------------------------------------------------------------------
/** What a feather is, by its kind; `rim` how near its edge the place is. */
struct Sort { bool small = false, quill = false, tail = false, shaft = false; double rim = 0; };
Sort sort(const Barb& b);
/** Last on a feather: its edge darker and its shaft drawn, or a white one is a blot and a black one a hole. */
void drawn(Spot& p, const Barb& b, double much = 1);
/** Bars across a feather, `n` of them, `fill` of the way dark: 0 or 1. */
double bars(const Barb& b, double n, double fill = 0.45, double slant = 0.18);

/** `x.toFixed(digits)`, 2 or 3 of them: to the nearest, a half away from nought. What a feather's vertices are tagged with (`~kind~i~v~u`). */
Str fixed(double x, int digits);

// ---- plumes ------------------------------------------------------------------------------------------------------------------------------------
struct LooseOptions {
  Pts line;
  Pt out;
  double wide = 0;
  /** By how far along it a place is. */
  SkinBy<double> skin = Skin{};
  double i = 0;
  double seed = 0;
  int rows = 13;
  double flat = 0;
  /** The channel it goes to, where that is not the coat. */
  Str sink;
  double cup = 0.34;
};
/**
 * A plume whose barbs do not hold together: broad, its edges in locks, its end curled over (an ostrich's, a boa's). As
 * `feather`: painted with `barb` where it goes to the coat; into a `sink` of its own it is a thing worn.
 */
void loose(Kit& k, std::string_view kind, const LooseOptions& o);

struct PlumeRows {
  /** From the stern (behind) to the breast, in trunk lengths, and how many rows on that way. */
  double from = -0.24;
  double to = 0.2;
  int rows = 8;
  /** Half the number round the trunk, and how far down its sides they go (degrees from the top). */
  int n = 6;
  double round = 140;
  Of<double(double f, double q)> len;
  double wide = 0;
  /** Off the body in its middle, and its end curled up again, in its own lengths. */
  double lift = 0.16;
  double curl = 0.22;
  /** How far it hangs down its side instead of lying along the back (1). */
  double hang = 1;
};
/** The trunk in rows of loose plumes, the hindmost first. */
void plumes(Kit& k, std::string_view kind, const PlumeRows& o);
struct HairOptions { double len = 0, wide = 0, gap = 0, droop = 0.35, rise = 0.3, back = 0.75, vary = 0.7; };
/** Feathers like hair, that hang down both sides from a parting along the back. `where` as in `k.shag`. */
void hair(Kit& k, const Fn<double(const ShagAt& p)>& where, const HairOptions& o);
struct LashOptions { int n = 7; double len = 1.1; Str channel = "lash"; };
/** Lashes on both upper lids, `len` eye radii long: they go down with the lid. */
void lashes(Kit& k, double r, const V3& dir, const LashOptions& o = {});

// ---- words for their clips ---------------------------------------------------------------------------------------------------------------------
inline AnimalClip clip(const Str& label, const ClipKind& kind, const ClipLength& length, bool loop, ClipFn fn, const ClipMore& more = {}) { return clipOf(label, kind, length, loop, std::move(fn), more); }
/** A clip with something more to it; and one of the plan. */
AnimalClip more(const AnimalClip& c, const ClipFn& fn, ClipMore o = {});
AnimalClip upon(std::string_view name, const ClipFn& fn, ClipMore o = {});
struct Nest { double up = -22, high = 0.07, back = 0.13; };
/** The head laid on its own back between the wings, the bill along it or in the feathers (`up` degrees), `k` of the way: how whoever has a long neck or a long bill sleeps. `high` over the shoulder, `back` behind it. */
void nestle(APose& p, const ClipContext& a, double k, const Nest& o = {});
/** How it nestles, by its options. */
using Bed = Fn<Nest(const Rec<Str>& options)>;
/** The plan's clips on the ground and out of the air, for legs as long as these: the shins need more room under it (`sink`, leg lengths, and the knees turned out) and the feet more air before they touch. */
OwnClips folded(double sink, double splay = 12, double air = 0.12, const Bed& bed = {});
inline double level(const ClipContext& a) { return orElse(a.manner.head, 0); }
/** Where the head is when the trunk is moved and the neck goes along with it, in neck lengths over that. */
inline Vec3 headOn(const APose& p, const ClipContext& a, const birds::HeadMove& o = {}, double much = 1) { return birds::headAt(p, o).add(Vec3(p.x, p.y * much, p.z).multiplyScalar(a.L)); }
/** How the head is turned in a pose, before the ground has its say. */
Quat headTurn(const APose& p, double L);
/** What hangs from the head (`bones`, children of it) hangs straight down, `much` of the way, whatever the head does; it swings from there. After everything else. */
void plumb(APose& p, const ClipContext& a, const List<Str>& bones, double much = 1);
/** All the clips of a species, those of the plan too, with something done after each: what hangs hung. */
OwnClips hung(const OwnClips& clips, const List<Str>& bones, double much = 1);

// ---- what they wear is made with --------------------------------------------------------------------------------------------------------------
inline ChannelLook cloth_(const Str& color) { return {.kind = "cloth", .color = color}; }
inline ChannelLook metal(const Str& color) { return {.kind = "metal", .color = color}; }
inline ChannelLook leather(const Str& color) { return {.kind = "leather", .color = color}; }
inline ChannelLook knit(const Str& color) { return {.kind = "knit", .color = color}; }
inline ChannelLook rubber(const Str& color) { return {.kind = "rubber", .color = color}; }
inline ChannelLook felt(const Str& color) { return {.kind = "felt", .color = color}; }
inline ChannelLook straw(const Str& color) { return {.kind = "straw", .color = color}; }
inline ChannelLook plastic(const Str& color) { return {.kind = "plastic", .color = color}; }

/** A point in the trunk's own frame: [up from its axis, along it]. The other way round is `trunk(k)`. */
struct InTrunk {
  double by = 0, bz = 0, c = 1, s = 0;
  V2 operator()(const Vec3& p) const { return {(p.y - by) * c - (p.z - bz) * s, (p.z - bz) * c + (p.y - by) * s}; }
};
InTrunk inTrunk(const Kit& k);
/** `turn` of a bead whose Z is to look along `n`. */
inline V3 facing(const Vec3& n) { return {-asin(clamp(n.y, -1, 1)) / (PI / 180), atan2(n.x, n.z) / (PI / 180), 0}; }
Mat4 upright(const Vec3& at, const Vec3& y, double size = 1, const Vec3& ahead = {0, 0, 1});
/** A round line about `at`, square to `n`. */
List<Vec3> circle(const Vec3& at, const Vec3& n, double r, int steps = 18);
void loop(Kit& k, std::string_view channel, const List<Vec3>& pts, const Girth& r, const SkinAlong& skin, const Vec3& up = {0, 1, 0});
/** The feathers of the body laid flat along what lies on them. */
void flat(Kit& k, const List<Vec3>& at, double near);
/** A flat band along points, each with its own way out: a strap that turns as the body does. */
void ribbonOn(Kit& k, std::string_view channel, const List<Vec3>& pts, const List<Vec3>& out, const Of<double(double f)>& wide, double thick, const Fn<Skin(const Vec3& p)>& skin);
/** A box with soft corners, `r` its half sizes along `m`'s axes. */
void bale(Kit& k, std::string_view channel, const Mat4& m, const V3& r, const Skin& skin, double hard = 0.45, const Fn<void(Vec3& p)>& warp = {});
struct Shank { Vec3 p, up; double r = 0; };
/** The leg between the hock and the toes, `f` of the way down: the place, the way up along it, and how thick it is there. */
Shank shankOf(const Kit& k, const Str& side, double f);
struct NeckRing { Vec3 at, ahead; double r = 0; };
/** Round the neck `f` of the way up it: its middle, its way and how thick it is there. */
NeckRing neckRing(Kit& k, double f);
/** A thing on the head: how it is put, the bone's skin, how big its unit is; called, it gives points in it. */
struct HatPlace {
  double r = 0;
  Mat4 m;
  Skin s{};
  Vec3 operator()(double x, double y, double z) const { return Vec3(x, y, z).applyMatrix4(m); }
};
struct HatOptions { double ahead = 0, up = 0, tilt = 0, roll = 0; };
/** A thing turned round the axis of the hat's place, `c` of the head's half width to the unit. */
HatPlace hatOn(const Kit& k, double c, const HatOptions& o = {});
List<Vec3> hoop(const HatPlace& P, double r, const Of<double(double q)>& y, int n = 36, double wide = 1);
/** A band under the chin, from both sides of a hat (`from` the left one's end) over the cheeks to the throat, with a slider or a buckle. */
void chinStrap(Kit& k, std::string_view channel, const Vec3& from, double r, std::string_view slider = "");
/** A tied bow without ends: two wings of pleated cloth and a knot, standing out along `n`, `size` from the knot to an end. `level` is the way along it. (`tie` in TypeScript: here a call of that name, with a skin in it, is `std::tie`, and draws nothing.) */
void tiedBow(Kit& k, std::string_view channel, std::string_view knot, const Vec3& at, const Vec3& n, double size, const Skin& skin, const Vec3& level = X);
struct StrawHat { double c = 0.95, brim = 2.4, high = 1, soft = 0.2, up = -0.25, tilt = -6, roll = 5, ahead = 0; };
/** A straw hat with rows of plait in its brim: `brim` and `high` in the head's half widths, `soft` how much the brim hangs and waves. Its ribbon goes to `band`. Gives the hat's own place. */
HatPlace strawHat(Kit& k, const StrawHat& o);
/** The feathers of the crown that would come through a hat (in its own place `m`, a dome of radius 1) are laid down under it. */
void tuckAway(Kit& k, const Mat4& m);

}  // namespace fx::animals::tallbirds
