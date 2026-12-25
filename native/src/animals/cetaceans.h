#pragma once
#include "../core/builder.h"
#include "clips/swimmer.h"
#include "kit.h"
#include "paint.h"
#include "swimmers.h"

/**
 * What dolphins and whales have in common: they breathe air through a hole on the top of the head, beat the tail up and
 * down, and swim with their mouth shut. A species gives its `CetBuild`s (an outline with a head on it) and gets back a
 * `CetShape`, which its skeleton, flesh, paint and parts all ask for their places.
 *
 * Bones of their own: `Melon` (the forehead, which swells as they click), `Spout` (their breath: a plume modelled so
 * small that it is hidden in the head, and blown up to size by `spout`), and `Throat` for those whose throat unfolds.
 *
 * (What the TypeScript hands on from here, `clip`, `leap`, `undulate`, `flank` …, is in `swimmer_clips` and `swimmers`.)
 */
namespace fx::animals::cetaceans {

/** `Partial<SwimStyle>` over how these swim: `.style = {.much = 0.092}`. */
struct CetStyle {
  Str axis = "up";
  double much = 0.085;
  double head = 0.1;
  double from = 0.42;
  double slip = 0.7;
  double arms = 0.4;
  double armRate = 0.45;
  double soft = 0.35;
  double bank = 24;
  double gape = -1.3;
  operator swimmers::SwimStyle() const { return {axis, much, head, from, slip, arms, armRate, soft, bank, gape}; }
};
struct CetBuild {
  List<swimmers::Station> st;
  double head = 0;
  Doubles chest;
  Doubles back;
  Doubles tail;
  /** `out`: how much further out than the hull (the box of a head is fuller than an oval). */
  struct Eye { double z = 0, round = 0, r = 0, lid = 0, slant = 0, out = 0; } eye;
  /** Its corner and its front, [y, z], and how far the line between them is bowed down (under 0: up, a bridge). */
  struct Lips { YZ corner{}, tip{}; double sag = 0; } mouth;
  /** What stands out ahead of the hull, over and under the lips: [z, y, half width, half height]. */
  List<V4> beak;
  List<V4> jaw;
  /** The forehead. */
  struct Forehead { double y = 0, z = 0, rx = 0, ry = 0, rz = 0; };
  Opt<Forehead> melon;
  /** Where along it (z) the blowhole is, the flippers' roots with how low they sit (degrees round), and the middle of the fin's root. */
  double blow = 0;
  V2 arm{};
  double fin = 0;
  /** A head like a box, as far back as this (z). */
  Opt<double> box;
  /** How far the throat's pleats go back, and how high up the sides (degrees). */
  struct Pleats { double to = 0, high = 0, gap = 0; };
  Opt<Pleats> pleats;
  CetStyle style;
};
/** A station: `down` as far as `up` if nothing is said. */
inline swimmers::Station S(double z, double w, double up) { return {z, 0, w, up, up}; }
inline swimmers::Station S(double z, double w, double up, double down, double y = 0) { return {z, y, w, up, down}; }

/** Fins by the line of their middle and how wide they are there: flippers [out, up, ahead], the one on the back [behind, up], flukes [out, up, behind]. */
struct FinLine { List<V3> path; Doubles chord; };
struct DorsalLine { List<YZ> path; Doubles chord; V2 thick{}; };
const Named<FinLine>& FLIPPERS();
const Named<DorsalLine>& DORSALS();
const Named<FinLine>& FLUKES();

struct CetShape {
  CetBuild b;
  swimmers::Hull h;
  /** The sliders its places go by: `beakLong` how long the beak is, from `z0` on. */
  double long_ = 1, bulk = 1, beakLong = 1, z0 = 9;
  double size = 1;
  /** How much bigger than the hull says it is there: the head grows about its joint. */
  double big(double z) const { return lerp(1, size, smoothstep(b.head - 0.1, b.head + 0.06, z)); }
  /** From the build's own numbers to where a place lies as the sliders have it. (The head grows about its joint; the beak grows on out of the head.) */
  double Z(double z) const { const double q = z > z0 ? z0 + (z - z0) * beakLong : z; return (q > b.head ? b.head + (q - b.head) * size : q) * long_; }
  V3 P(double y, double z, double x = 0) const { return {x * bulk * big(z), y * bulk * big(z), Z(z)}; }
  V3 eye{};
  double er = 0;
  swimmers::Mouth mouth;
  V3 blow{};
  V3 tip{};
  List<TubeKey> beak;
  List<TubeKey> jaw;
  List<swimmers::Fin> fins;
  swimmers::SwimJoints joints;
};
inline bool isCetFin(std::string_view part) { return part == "Flipper" || part == "Dorsal" || part == "Fluke"; }
/** The sliders it goes by: long, bulk, head, beak, flippers, fin, flukes, eyes. `open` is how wide the mouth is modelled. (Kept by the traits.) */
const CetShape& cetShape(const Traits& t, const Named<CetBuild>& builds, double open);
Skel cetSkeleton(const CetShape& s);

/** Where the lips are at a place along the mouth, on the skin of the hull: `g` 1 the upper one, -1 the lower; `inside` of the way in. */
V3 lip(const CetShape& s, double z, double g, double inside = 0);

struct FinFlesh { V2 thick{}; double k = 0; int n = 0; };
/** As `fleshFin`, with a fuller edge: an oval's runs out thinner than the mesh can follow, and a long fin gets steps in it. */
void finFlesh(Kit& k, const swimmers::Fin& fin, const FinFlesh& o);
/** The body: trunk, forehead, beak and jaw in one skin, the mouth cut, the eyes' sockets, the blowhole, the fins. */
void cetFlesh(Kit& k, const CetShape& s);

struct PegOptions { bool upper = true; double from = 0.94, to = 0.18, thick = 0.3, lean = 0.2; };
/** The peg teeth of one that hunts: `n` on each side of each jaw, `long_` high, from the front back to `to` of the way. */
void pegs(Kit& k, const CetShape& s, int n, double long_, const PegOptions& o = {});

struct CetParts { double iris = 0.8, pupil = 0.62, collar = 0, girth = 0, saddle = 0, hat = 0, plume = 1, tilt = 0; bool twin = false; };
/** Eyes, tongue, breath, and the places where things are worn. */
void cetParts(Kit& k, const CetShape& s, const CetParts& o);

// ---- paint ------------------------------------------------------------------------------------------------------------------------------------
struct CetSpot {
  /** On the trunk: how high it is there, -1 under the belly, 1 on the back; and how far along it (build units: nose about 0.45). */
  double hi = 0;
  double z = 0;
  bool trunk = false;
  /** A little unevenness for an edge. */
  double wild = 0;
  /** "" for none. */
  std::string_view fin;
};
/** Where a place of the skin is, in the build's own measures. */
CetSpot cetSpot(const Spot& p, const CetShape& s, const Traits& t);
/** Where a flipper comes out of the side: 1 round its root, so that its colour ends in a line of its own and not from triangle to triangle. */
double shoulder(const Spot& p, const CetShape& s, double wide = 0.051);
/** Wet skin: light that lies along its back in a few broken strokes, and in a dash and a drop on its forehead. */
void wet(Spot& p, const CetSpot& q, const CetShape& s, const RGB& light, double much = 0.5);
/** The pen: long thin strokes that run with the body, 0 to 1. */
double lines(const Spot& p, const CetSpot& q, double much = 0.2, double seed = 0, double gap = 0.1);
/** Lips, the mouth's inside, the blowhole and the sockets: last of all. */
void cetFace(Spot& p, const CetShape& s, const Rec<RGB>& c, double lipline = 0.6, double deep = 0.011);

// ---- for what they wear ----------------------------------------------------------------------------------------------------------------------------
/** A profile given in shares of `r`. */
List<V2> times(double r, List<V2> profile);
/** A matrix moved and turned in its own terms: degrees about X, then Y, then Z. */
Mat4 shift(const Mat4& m, double x, double y, double z, double rx = 0, double ry = 0, double rz = 0);
/** `SweepOpts` with its ends closed, as `strand` has them. */
struct StrandOptions { bool closed = false; int cols = 8; bool caps = true; Vec3 up{0, 1, 0}; bool flip = false; };
/** A cord that gets thinner or wider on its way (0 to 1), or flat: `r` is how thick there, or [thick, wide]. */
void strand(Kit& k, std::string_view ch, const Pts& pts, const Of<Girth(double f)>& r, const SkinAlong& skin, const StrandOptions& o = {});
/** A laid rope: three strands wound round each other along points that know which way is out. `r` is half of it. */
void rope(Kit& k, std::string_view ch, const List<RingPoint>& pts, double r, const SkinAlong& skin, bool closed = false);
/** A chain: links that stand crosswise to one another, along points that know which way is out. */
void chain(Kit& k, std::string_view ch, const List<RingPoint>& pts, double r, const SkinAt& skin, bool closed = false);

// ---- movement ---------------------------------------------------------------------------------------------------------------------------------
/** The breath blown out, from `at` on: up at once, wide as it hangs, and gone `last` seconds later. `size` times as high as it is modelled. */
void spout(APose& p, double t, double at, double last = 1.1, double size = 1);
/** The forehead swells, `k` of the way. */
void melon(APose& p, double k);
/** One eye shut and the other not: half of it sleeps. `side` is "Left" or "Right". */
void wink(APose& p, const Str& side, double k, double deg = 78);
/** All of it bent in the plane it swims in: over 0 it hangs as a hammock does, nose and flukes up; under 0 it is arched over. */
void arc(APose& p, double deg);
/** The plan's clips for what breathes air: the lips stay together, and what a fish does with its gills is not there. */
OwnClips cetClips();

}  // namespace fx::animals::cetaceans
