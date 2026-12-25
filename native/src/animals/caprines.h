#pragma once
#include "clips/quadruped.h"
#include "gait.h"
#include "keep.h"
#include "kit.h"
#include "paint.h"

/** What sheep and goats wear and share. A species of them calls it after `bring_animals_clips_quadruped()` and before it registers itself. */
namespace fx { void bring_animals_caprines(); }

/** What sheep and goats have in common: the bones of the leg, the wedge of the head, cloven hooves, horns, wool, and how they go about things. */
namespace fx::animals::caprines {

/** Places of the head by the line of the face: `y` out of its bridge, `z` along it from the poll to the nose, whatever way the head is carried. */
struct HeadFrame {
  V3 j{};
  double size = 1, s = 0, c = 1;
  V3 operator()(double x, double y, double z) const { return {j[0] + x * size, j[1] + (y * c - z * s) * size, j[2] + (y * s + z * c) * size}; }
  V3 operator()(const V3& p) const { return (*this)(p[0], p[1], p[2]); }
};
HeadFrame headFrame(const V3& j, double size, double slope);
/** The way back: where a place is on the head's frame. */
struct OnHead {
  V3 j{};
  double size = 1, s = 0, c = 1;
  V3 operator()(double x, double y, double z) const { const double dy = (y - j[1]) / size, dz = (z - j[2]) / size; return {(x - j[0]) / size, dy * c + dz * s, dz * c - dy * s}; }
};
OnHead onHead(const V3& j, double size, double slope);
/** A way told in the world's own directions (`up` is up), as the head's frame has it: for an ear that hangs however the face points. */
struct Level {
  double s = 0, c = 1;
  V3 operator()(const V3& p, double x, double up, double ahead) const { return {p[0] + x, p[1] + up * c + ahead * s, p[2] + ahead * c - up * s}; }
};
Level level(double slope);

struct Build {
  double legs = 1, trunk = 1, neck = 1, tail = 1, head = 1, wide = 1;
  /** How steeply the face points down, degrees. */
  double slope = 0;
  V3 jaw{}, eye{};
  List<V3> ear;
};
/** The skeleton: the joints in other proportions, and what sits on the head put there by the line of the face. (It keeps where its head's frame is: hand it on by moving it, a copy has none.) */
Skel caprine(const QuadJoints& J, const Build& o);

/** `w` how muscled at the top, `thin` how thick the dry part is, `wool` how much of a trouser is on them (units). */
struct LegsOptions { double w = 1, thin = 1, wool = 0; };
/** The four legs. */
void legs(Kit& k, const LegsOptions& o);
/** Cloven hooves on all fours, and the dewclaws behind them. */
void hooves(Kit& k, double thin);

/** How far along a muzzle a place is, once that is longer or shorter than it was drawn. */
struct Along { double L = 1; double operator()(double v) const { return v < 0.09 ? v : 0.09 + (v - 0.09) * L; } };
/** Any such way of its own. */
using Reach = Fn<double(double v)>;
/** `long_` the muzzle, `roman` how much its bridge bows out (under 0: dished), `wide` across, `jaw` how deep. */
struct SkullOptions { double long_ = 1, roman = 0, wide = 1, jaw = 1, slope = 0, open = 0, dome = 1; };
/** The wedge of the head, on the frame `h` at size `hs`. */
Along skull(Kit& k, const HeadFrame& h, double hs, const SkullOptions& o);
/** What is in the mouth: a tongue, and the front teeth, which these have only below. */
void mouthful(Kit& k, const HeadFrame& h, double hs, const Reach& z);
/** A beard: locks under the chin on the jaw. */
void beard(Kit& k, const HeadFrame& h, double hs, const Reach& z, double much);
/**
 * The mouth from inside: red, with the rim of the lips dark, so that shut it is one line of ink. Says whether it was
 * that. (Whether a place is lip or mouth goes by which way it faces: by the triangles of the mesh the edge is a saw.)
 */
bool gob(Spot& p, const Rec<RGB>& c, double x, double y, double z, double slope);
/** What shows of the body where no wool hides it: the edge of the shoulder and of the haunch, the ribs, the hollow of the flank, the hip bone. `much` how dry it is (1). */
void dry(Kit& k, double w, double much);

// ---- strewn things: curls of wool, ringlets ------------------------------------------------------------------------------------------------------
struct Clump {
  Vec3 c, n;
  /** Two ways along the skin there. */
  Vec3 a, b;
  double r = 0, h = 0;
  /** A number of its own, 0 to 1. */
  double id = 0;
};
/** Curls of wool on a body: each stands out as a round cushion, and the paint draws a spiral on it. The relief and the paint share one, by `std::shared_ptr`. */
class Wool {
 public:
  struct Size { double gap = 0, high = 0; };
  /** How big and how high a curl is at a place (none: no wool). */
  using SizeAt = Fn<Opt<Size>(const Vec3& p)>;
  /** What stands on the skin besides the curls: folds, a dewlap. */
  using Over = Fn<double(double x, double y, double z, bool pressed)>;

  List<Clump> clumps;
  double most = 0;
  /** Things are worn on top of the wool, not in it: while they are laid on, the coat is as high everywhere as its highest curls. */
  bool pressed = false;

  /** Curls about `gap` apart on the skin of `f` as it is so far, near the points `seeds` gives. */
  Wool(const Flesh& f, const List<V3>& seeds, const SizeAt& size, Over over);
  Wool(const Wool&) = delete;
  Wool& operator=(const Wool&) = delete;
  void press() { pressed = true, index(); }
  /** How high the wool stands over the skin at a place. */
  double height(double x, double y, double z) const;
  /** The curl a place is on: how far out from its middle (0 to 1), the angle round it, how deep between it and the next (0 on the line between them); false where there is no wool. */
  struct On { const Clump* q = nullptr; double r = 0, a = 0, gap = 0; explicit operator bool() const { return q; } };
  On on(double x, double y, double z) const;

 private:
  static constexpr double cell = 0.05;
  Over over;
  V3 lo{};
  std::array<int, 3> n{1, 1, 1};
  /** The clumps that reach into each cell of a box round them all. */
  List<List<const Clump*>> grid;
  void index();
  const List<const Clump*>* at(double x, double y, double z) const;
};
/** Long hair on the trunk and the neck, once it is drawn: what is worn from now on lies on it, `high` over the skin, and not in it. */
void overcoat(Kit& k, double high);
/** An oval across a line, `r` [half width, up, down]. */
struct Oval { V3 p{}, r{}; };
/** Points about `step` apart round a line of ovals: where wool may start from. */
List<V3> ovals(const List<Oval>& keys, double step, bool ends = true);
/** Points about `step` apart on an egg. */
List<V3> globe(const V3& c, const V3& r, double step);
struct RingletOptions { double len = 0, r = 0, wind = 0, turns = 0, droop = 0, phase = 0; Str on = "lock"; double tip = 1; };
/** A corkscrew of hair hanging from a point: `len` long, `r` as thick, wound `turns` times with a width of `wind`. */
void ringlet(Kit& k, const Vec3& root, const Vec3& dir, const RingletOptions& o);
/** Places on the skin about `gap` apart where `where` says so (0 to 1), as `Kit.shag` finds them, for whatever is to be put there. */
void strew(Kit& k, double gap, const Fn<double(const ShagAt& p)>& where, const Fn<void(const Vec3& p, const Vec3& n, double id)>& put);

// ---- horns -----------------------------------------------------------------------------------------------------------------------------------------
struct HornOptions {
  /** The left one, from its root (inside the head) to its tip. */
  List<V3> line;
  /** Half its width at the root, across and fore and aft. */
  V2 r{};
  double tip = 0.1;
  /** How it narrows: 1 evenly, over 1 late (a horn that stays thick). */
  double hold = 1;
  /** A keel along its front, how sharp (0 to 0.5). */
  double keel = 0;
  int rings = 0;
  double deep = 0.12;
  /** How often its section turns round on the way: the thread of a screw. */
  double screw = 0;
  /** Which way its front is, at the root. */
  V3 front{0, 0, 1};
  int cols = 12;
  /** 0: four to a ring, sixteen at least. */
  int steps = 0;
};
/** A pair of horns: a keeled section carried along a line, pressed into rings that stand over each other. Their ends and roots are places to tie things to (`hornTip`, `hornRoot`). */
void horns(Kit& k, const HornOptions& o, std::string_view name = "horn");
struct CurlOptions { double big = 0, end = 0, turns = 0, out = 0, lean = 0, tall = 1; };
/** A horn that winds round the ear: from `root` over the back of the head, down and forward again, `turns` of a round, going out to the side by `out`. `big` is the first radius, `end` what is left of it. */
List<V3> curl(const V3& root, const CurlOptions& o);
struct SweepBackOptions { double len = 0, up = 0, bend = 0, out = 0, hook = 0; };
/** A horn in one sweep back over the neck: `up` how steeply it leaves the head, `bend` how far it bends back over its whole `len` (degrees), `out` how far apart the tips are. */
List<V3> sweepBack(const V3& root, const SweepBackOptions& o);
struct CorkscrewOptions { double len = 0, wind = 0, turns = 0; };
/** Points along a screw that climbs from `root` the way `dir` for `len`, winding out by `wind`. */
List<V3> corkscrew(const V3& root, const V3& dir, const CorkscrewOptions& o);

// ---- how they move ----------------------------------------------------------------------------------------------------------------------------------
/** Their way of going: short in the leg's reach, the forefeet set down well before the shoulder, the trunk a little lower the faster it goes. */
const Named<Gait>& GOING();
/** Up on its hind legs by so many degrees (under 0: down before), turned about the hips, which stay where they are over the hind feet. */
void rear(APose& p, const ClipContext& a, double deg);
/**
 * The lips brought to a height over the ground (leg lengths), `k` of the way, the head turned `pitch` degrees from how
 * it is modelled (under 0: down). The neck goes down from the withers as far as it has to and no further, and only where
 * it is too short the forehand comes down after it. (Called after what else moves the trunk and the neck.)
 */
void lips(APose& p, const ClipContext& a, double k, double over, double pitch);
/** Down on its knees before, `k` of the way, the rump still up. */
void kneel(APose& p, const ClipContext& a, double k, double late = 0);
/** Lying as what has hooves lies: the forelegs folded under the breast, the hind ones to one side of the belly. */
void couch(APose& p, double k, double free = 1);
/** From standing (0) over the knees (0.4) to lying (1): down with the forehand first, up with it last. */
void settle(APose& p, const ClipContext& a, double s);
/** `long_` seconds of voice, `rate` how fast it trembles, `wide` how far the jaw drops, `up` how far the nose goes up. */
struct BleatOptions { double long_ = 1, rate = 1, wide = 0, up = 0; };
/** The bleat: the neck stretched ahead, the mouth open and all of it trembling. */
void bleat(APose& p, double t, const ClipContext& a, const BleatOptions& o);

/** What they do their own way: a species starts its `clips` with them. */
const OwnClips& CAPRINE();

}  // namespace fx::animals::caprines
