#pragma once
#include "kit.h"
#include "paint.h"
#include "pose.h"
#include "types.h"

/** What bears and pandas have in common: the heavy trunk on flat soles, the broad face with small eyes, the claws, the fur. */
namespace fx::animals::ursids {

const Rec<SliderDef>& URSID_SLIDERS();

/** How big its head is drawn: more than life, and more so in a cartoon. */
double headOf(const Traits& t);
/** How much of a place is lip, 0 to 1. */
double lips(const Spot& p, const Kit::Local& h, double mz, double hs);
/** Where things are on a body, for the paint, which is told its traits only: the head's own places by `h`, any joint by `j`. */
struct Places {
  double hs;
  Kit::Local h;
  Skel skel;
  V3 j(std::string_view name) const { return skel.j(name); }
};
const Places& places(const QuadJoints& q, const Traits& t);

Skel ursidSkeleton(const QuadJoints& q, const Traits& t, double tail = 1);
/** The whole body. `tail` draws the tail (a stump if it is left out). */
void ursidFlesh(Kit& k, const Fn<void(Flesh& f)>& tail = {});
/** A round ear of the head's own skin, thick with fur and hollow in front. */
void roundEar(Kit& k, const V3& at, double r, double out = 24, double thick = 0.46);
void ursidParts(Kit& k);

// ---- what they wear -----------------------------------------------------------------------------------------------------------------------------
/** The fur that would stick out through what is worn is pressed flat under it: every lock's points `near` the ones given. */
void tuck(Kit& k, const List<Vec3>& pts, double near);
/** `Kit.strap` with the fur pressed down under it. */
List<RingPoint> belt(Kit& k, std::string_view channel, const Pt& at, const Pt& normal, const StrapOptions& o);
/** `Kit.cover` with the fur pressed down under it. */
Sheet cloth(Kit& k, std::string_view channel, const List<V3>& line, const CoverOptions& o);
/** The trunk's middle line between two places, 0 where the rump ends and 1 at the breast: longer than `backLine`, which goes from joint to joint. */
List<V3> spine(Kit& k, double from, double to, int n = 6);
struct PatchOptions {
  /** Half its width and height. */
  V2 r{};
  Vec3 up{0, 1, 0};
  /** 0 round to 1 with corners. */
  double square = 0;
  double off = 0.004;
  double thick = 0;
  /** How far its middle stands out. */
  double bulge = 0;
  Str hem;
  Opt<double> edge;
  SkinOpt skin;
  int rows = 5;
  int cols = 20;
  bool trunk = false;
};
/** A piece laid on the body round a place: a plate, a pocket, a badge. Gives points of its outside by place on it (-1 to 1). */
class Patch {
  const Flesh& flesh;
  Onto c;
  Vec3 x, y;
  V2 r;
  double off, bulge;
  bool trunk;
 public:
  Patch(Kit& k, std::string_view channel, const Pt& at, const PatchOptions& o);
  RingPoint operator()(double u, double v, double lift = 0) const;
};
inline Patch patch(Kit& k, std::string_view channel, const Pt& at, const PatchOptions& o) { return Patch(k, channel, at, o); }
/** A flat ribbon through points: `wide` across (one number, or what it is along it, 0 to 1), lying against `n`. */
void ribbon(Kit& k, std::string_view channel, const Pts& pts, const Of<double(double f)>& wide, double thick, const Vec3& n, const SkinOpt& skin = {});
/** A way down over the body's front or side from a place: points `len` apart in all, `off` out from the skin at least; `lay` keeps it on the skin. */
List<Vec3> hang(Kit& k, const Vec3& from, const Vec3& dir, double len, double off, int n = 5, bool lay = false);
struct Skull { Vec3 c; V3 r; double hs; };
/** The skull without its ears, as a cap has it: its middle, and how far it reaches from there. */
Skull skull(Kit& k);
struct CapOptions { double off = 0, tall = 1, tilt = 12, point = 0.9; int cols = 32; };
/** A cap that fits the skull: `off` out from it, `tall` its height over the skull's, `tilt` its rim up in front; the ears come through it. */
struct Cap {
  Mat4 m;
  List<Vec3> rim;
  Skin skin;
  double hs = 1;
  V3 size{};
  double point = 0.9;
  /** A point of it by the way round (0 in front) and how high, 0 at its rim to 1 at its top. */
  Vec3 at(double a, double v, double lift = 0) const;
};
Cap cap(Kit& k, std::string_view channel, const CapOptions& o);
/** An edge round each ear where it comes through a cap or a brim. */
void earholes(Kit& k, std::string_view channel, double wide, double down = 0.3);
/** What holds a hat: a thin band from under its brim down behind the cheeks and round the throat. */
List<RingPoint> chinstrap(Kit& k, std::string_view channel, double wide, double from = 48);
/** A round stud with its shine. */
void stud(Kit& k, std::string_view channel, const RingPoint& q, double r, const SkinOpt& skin = {});

// ---- how they move ------------------------------------------------------------------------------------------------------------------------------
struct UprightOptions { double bend = 0, ahead = 0, lean = 0; bool arms = true; };
/** Up on its hind legs, `k` of the way: the hips over the feet, the back a little round, the paws hanging before the breast. `bend` lets it down in its knees (leg lengths). */
void upright(APose& p, const ClipContext& a, double k, const UprightOptions& o = {});
/** Down on its rump with the hind legs out before it and their soles to be seen, `k` of the way; `up` is how upright the back is. */
void seated(APose& p, const ClipContext& a, double k, double up = 60);
/** The plan's clips on flat soles, and what every one of them does its own way. */
const OwnClips& URSID_CLIPS();
/** Sitting down, sitting and getting up again: `up` is how upright the back is; under 50 the forepaws stay on the ground, over it they lie in its lap. */
OwnClips sitting(double up);
/** Sitting on its rump like a person, its paws in its lap. */
void lounge(APose& p, double t, double u, const ClipContext& a, double much = 1, double up = 64);
const Named<Gait>& URSID_GAITS();
/** What only bears do that eat what swims. */
const OwnClips& FISHING();
/** What only pandas do. */
const OwnClips& BAMBOO();

}  // namespace fx::animals::ursids
