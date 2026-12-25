#pragma once
#include "kit.h"

// (the bodies of what is drawn, painted and worn are in `swimmers_build.cpp`; those of the hull, the fins' lines, the
// skeleton and the movements in `swimmers.cpp`)

/**
 * What everything has in common that lives in the water and has no legs: fish, sharks, whales, rays, eels, squid.
 *
 *   const Hull hull({{.z = 0.45, .w = 0.03, .up = 0.03}, {.z = 0.1, .w = 0.1, .up = 0.17, .down = 0.15}, {.z = -0.36, .w = 0.015, .up = 0.03}});
 *   const List<Fin> fins{keel(hull, "Dorsal", "Body", 0.15, -0.2, {{0.05, 0.12}, {0.3, 0.06}}), tailFin(hull, {.edge = {{0.2, 0.17}, {0.12, 0}, {0.2, -0.16}}, .on = "Tail3"}), arm(…)};
 *   skeleton: swimmer({.hull = hull, .head = 0.2, .chest = {0.09}, .back = {-0.08}, .tail = {-0.17, -0.25, -0.32}, .jaw = YZ{-0.02, 0.36}, .eye = V3{0.05, 0.03, 0.33}, .fins = fins, .style = {.much = 0.1}})
 *   flesh: k.flesh.tube({.part = "trunk", .bones = along(k), .keys = hull.keys()}); …; fleshFin(k, "Dorsal");   // thick fins, of one skin with the body
 *   parts: drawFins(k); places(k, hull, {…}); k.eye(…);                                                          // thin ones with rays
 *   paint: if (const auto q = finOf(p)) return finPaint(p, *q, …); … scales(p, 0.04) …
 *
 * **Where it is.** Its root bone `Body` is at the origin, always (with no legs a pose's lengths are the units it is
 * modelled in: `Solver.L` is 1), and it is about 1 long. There is no ground. Bones from the nose: `Head` (`Jaw`, `Eye`,
 * `Lid`), `Chest` …, `Body`, `Loin`, `Hips` …, `Tail1` …; then its fins. The joints are given by where they are along the
 * body (z); how high they lie is read from the hull. Bones of your own (an arm, a lure, a wing) are added to what comes back.
 *
 * **The hull** is the outline of the body at stations along it, and everything that sits on the body asks it for its
 * place (`top`, `low`, `on(z, round)`), before there is any flesh. So a breed is another hull, and its fins come along.
 *
 * **Fins** are named: `Fin.lines` run from its root to its edge, each from the leading corner to the trailing one, and
 * its rays run across them. `chains` lie side by side over it, of `joints` bones each: `Dorsal`, `Dorsal2` outward, and
 * with more chains `TailFinA`, `TailFinA2`, `TailFinB` … (so no name ends in a number) `keel`, `tailFin` and `arm` make the
 * usual ones, `blade` one of flesh; a manta's wing, a squid's hem or a seahorse's back fin is a `Fin` with lines of its
 * own. What a clip does with them goes by their `role`: 'tail' is swung by the wave, 'arm' sculls and steers, 'back' and
 * 'belly' ripple, are spread and are folded.
 *
 * **The stroke.** `undulate(p, at)` lays a wave on the whole spine that travels from the head to the tail and grows on its way.
 * `SwimStyle` is how this one does it: `axis` 'side' (fish, sharks, eels) or 'up' (whales, dolphins, a ray's body), `much`
 * how far the tail swings, `from` where along the body it begins to (0.1 an eel, 0.3 a trout, 0.6 a tuna or a shark in armour of
 * its own), `head` how much the head swings with it. How many waves lie on the body comes from the gait: the water
 * slips past by a third, so a swim's `stride` of 0.7 (body units a beat) is the speed and the length of the wave in one,
 * and they cannot disagree. An eel has a short stride (0.4), a whale a long one (1).
 * For anything that ripples and is not the spine (a tentacle, a ray's wing, an octopus' arm) there is `ripple(p, bones, …)`.
 *
 * **Things worn** are hung on the `places` (there is no neck: `neck` lies behind the head, `girth` behind the arms); `flank`,
 * `patch`, `rig` and `ribbon` lay them on a flank, and never on a flesh fin; `swimwear` are the things made for all of them.
 *
 * **Clips** are in `clips/swimmer.h`: bring it in your species. Make your own with `clip(label, kind, length, loop, fn)` from
 * there: it puts `adrift` before them, which says that there is no ground (without it the solver holds the tail up over y = 0).
 */
namespace fx::animals::swimmers {

// ---- the outline -------------------------------------------------------------------------------------------------------------------------------
struct Station {
  double z = 0;
  /** The middle of the body there, its half width, and how far it goes up and down from the middle (`down` as far as `up` if nothing is said). */
  double y = 0;
  double w = 0;
  double up = 0;
  Opt<double> down;
};
/** A station with all of it said: what `Hull.at` gives. */
struct Outline { double z = 0, y = 0, w = 0, up = 0, down = 0; };
class Hull {
 public:
  /** From the nose backward. */
  List<Outline> st;

  Hull() = default;
  Hull(const List<Station>& st);
  Hull(std::initializer_list<Station> st) : Hull(List<Station>(st)) {}
  /** Where the nose and the end of the tail's stem are. */
  double nose() const { return st[0].z; }
  double end() const { return st.back().z; }
  /** How far the flesh goes on in front of the first station: a tube's end is round. */
  double snout() const { return nose() + min(st[0].w, st[0].up, st[0].down); }
  /** The outline at a place along it: no station is overshot. */
  Outline at(double z) const;
  /** A place on the skin: `round` degrees round the body (0 its left side, 90 the back, -90 the belly), `out` from it (under 0: in it). */
  V3 on(double z, double round, double out = 0) const;
  V3 top(double z, double out = 0) const { return on(z, 90, out); }
  V3 low(double z, double out = 0) const { return on(z, -90, out); }
  /** The keys of a tube of flesh with this outline, from the nose to the tail (or between two places). */
  List<TubeKey> keys(int n = 13) const { return keys(n, nose(), end()); }
  List<TubeKey> keys(int n, double from) const { return keys(n, from, end()); }
  List<TubeKey> keys(int n, double from, double to) const;
};

// ---- fins --------------------------------------------------------------------------------------------------------------------------------------
/** 'tail', 'back', 'belly', 'arm', 'other' */
using FinRole = Str;
/** `string | string[]` */
struct Bones : List<Str> {
  Bones() = default;
  Bones(const char* one) : List<Str>{Str(one)} {}
  Bones(Str one) : List<Str>{std::move(one)} {}
  Bones(std::initializer_list<Str> all) : List<Str>(all) {}
  Bones(List<Str> all) : List<Str>(std::move(all)) {}
};
struct Fin {
  Str name;
  FinRole role;
  /** The bone it is rooted in; with several chains, one for each if you like. */
  Bones on;
  /** Left and right: the lines are the left one's. */
  bool pair = false;
  /** From its root outward to its edge, two or more; each from the leading corner to the trailing one. One point alone: it runs out to a tip. */
  List<List<V3>> lines;
  /** How many rays, how many chains of bones side by side, and how many bones in each. */
  int rays = 10;
  int chains = 1;
  int joints = 2;
  /** How thick a ray is at its root: half of it. */
  double thick = 0.006;
  /** How far the skin is cut back between two rays, as a share of the fin; the first `spines` rays are hard and stand out much further. */
  double scallop = 0.05;
  int spines = 0;
  /** How ragged its edge is, 0 to 1. */
  double torn = 0;
  /** Folds in its edge, as a veil has: how deep (units), and how many. */
  double ruffle = 0;
  double folds = 2.5;
};
Str finBone(const Fin& f, int chain, int joint);
/** A place of a fin: `f` 0 to 1 from its leading ray to its last, `v` 0 to 1 from its root to its edge: `finSurface(fin)(f)(v)`. */
class FinSurface {
  List<Curve> L;
 public:
  explicit FinSurface(const Fin& fin);
  Curve operator()(double f) const;
};
inline FinSurface finSurface(const Fin& fin) { return FinSurface(fin); }

/** What may be said of a fin over what `keel`, `tailFin`, `arm` and `blade` say of it; and what is theirs alone, at the end. */
struct KeelOptions {
  FinRole role;
  Opt<bool> pair;
  Opt<int> rays, chains, joints;
  Opt<double> thick, scallop;
  Opt<int> spines;
  Opt<double> torn, ruffle, folds;
  /** Under the belly. */
  Opt<bool> low;
  /** A line between its root and its edge. */
  List<YZ> mid;
  /** How deep in the body its root lies (0.014). */
  Opt<double> sink;
  /** `{ ...this, ...o }` */
  KeelOptions with(const KeelOptions& o) const;
};
struct TailFinOptions {
  Bones on;
  Opt<bool> pair;
  Opt<int> rays, chains, joints;
  Opt<double> thick, scallop;
  Opt<int> spines;
  Opt<double> torn, ruffle, folds;
  List<YZ> edge;
  List<YZ> mid;
  double root = 1;
  /** 0: one fin. */
  double double_ = 0;
};
struct ArmOptions {
  FinRole role;
  Opt<bool> pair;
  Opt<int> rays, chains, joints;
  Opt<double> thick, scallop;
  Opt<int> spines;
  Opt<double> torn, ruffle, folds;
  List<V3> mid;
};
struct BladeOptions {
  Opt<bool> pair;
  Opt<int> rays, chains, joints;
  Opt<double> thick, scallop;
  Opt<int> spines;
  Opt<double> torn, ruffle, folds;
  /** Towards its leading edge. */
  V3 ahead{0, 0, 1};
};
/** A fin on the middle line, over the back (or, `low`, under the belly), its root from `z0` back to `z1` along the hull; `edge` are the points of its outer line, [how far behind z0, how far out]. */
Fin keel(const Hull& h, const Str& name, const Bones& on, double z0, double z1, const List<YZ>& edge, const KeelOptions& o = {});
/** The tail's fin: `edge` from its upper tip to its lower one, [how far behind the stem, how high]. `double_` lays it out as a fantail's two halves, spread so many degrees. */
Fin tailFin(const Hull& h, const TailFinOptions& o);
struct ArmRoot { double z0 = 0, r0 = 0, z1 = 0, r1 = 0, sink = 0.01; };
/** A paired fin on the flank: its root from `z0`, `r0` degrees round the body, back to `z1`, `r1`; `edge` in units from the middle of its root: [out, up, ahead]. */
Fin arm(const Hull& h, const Str& name, const Str& on, const ArmRoot& root, const List<V3>& edge, const ArmOptions& o = {});
/**
 * A fin by its middle, for one of flesh: the line it goes along from its root to its tip, how wide it is at each point of it
 * (from its leading edge to its trailing one), and which way that is (`ahead`, towards the leading edge). A shark's tail is two of them, a whale's a pair.
 */
Fin blade(const Str& name, const Str& on, const FinRole& role, const List<V3>& path, const Doubles& chord, const BladeOptions& o = {});

// ---- the skeleton ------------------------------------------------------------------------------------------------------------------------------
/** How it swims: see above. Lengths are shares of the body. */
struct SwimStyle {
  /** 'side' or 'up' */
  Str axis = "side";
  double much = 0.1;
  double head = 0.18;
  double from = 0.28;
  /** How far the water slips past: the body gets so much of the way its wave goes. */
  double slip = 0.7;
  /** How much its paired fins work (1 a goldfish, 0.15 a shark, which holds them stiff) and how often a second. */
  double arms = 1;
  double armRate = 1;
  /** How soft its fins are: 1; a veil 2, a tuna's blades 0.2. */
  double soft = 1;
  /** How far it leans into a turn, degrees; how far its mouth hangs open when it does nothing with it. */
  double bank = 6;
  double gape = 0;
};
/** What the clips have to know of a swimmer's skeleton, kept by it. */
struct SwimSkel {
  SwimStyle style;
  List<Fin> fins;
  /** The nose, and the end of the tail's stem. */
  Vec3 nose{0, 0, 0.5};
  Vec3 end{0, 0, -0.4};
  /** By fin (its left one): the line its root lies along, the way it stands out, and the way it is moved by a `flap` over 0. */
  struct Frame { Vec3 hinge, out, normal, lead; };
  Named<Frame> frames;
  /** The bones of a fin, chain by chain from the root out, without their sides. */
  List<List<Str>> bones(const Fin& f) const;
  const Fin* fin(std::string_view name) const { for (const Fin& f : fins) if (f.name == name) return &f; return nullptr; }
};
/** What a skeleton keeps of it (hand that on by moving it: a copy has none). One that is no swimmer's gets the usual style and no fins. */
SwimSkel& skelOf(const Skel& s);
inline SwimSkel& skelOf(const Kit& k) { return skelOf(k.skel); }
struct SwimJoints {
  Hull hull;
  /** Where along the body (z) each joint is: the one the head turns about, those between it and the root (nearest to the root first), those behind the root, and the tail's; the last of these bones ends where the hull does. */
  double head = 0;
  Doubles chest;
  Doubles back;
  Doubles tail;
  /** The jaw's hinge, [y, z]; the left eye. */
  Opt<YZ> jaw;
  Opt<V3> eye;
  List<Fin> fins;
  SwimStyle style;
};
Skel swimmer(const SwimJoints& q);
/** The bones of one more fin. (A skeleton made by hand is a swimmer's from its first fin on; `afloat` is for whoever makes it to say.) */
void addFin(Skel& s, const Fin& fin);
/** The bones the trunk lies along, for a tube of flesh from the nose to the tail. */
List<Str> along(const Kit& k);

// ---- fins as they are drawn -------------------------------------------------------------------------------------------------------------------
struct DrawFinOptions {
  Str channel;
  struct Web { Str channel; double from = 0; } web;
  double rows = 9;
};
/**
 * A thin fin with rays, drawn in the coat's own colours (the paint is asked about every point of it: `finOf`), or on a
 * `channel` of its own. `web` lets its skin run out into a second channel from so far out (0 to 1), its rays standing on
 * over it: for one that light comes through give that channel the kind `glass`, opacity 0.6.
 */
void drawFin(Kit& k, std::string_view name, const DrawFinOptions& o = {});
/** All of them that `fleshFin` has not drawn, or those with these names. */
void drawFins(Kit& k);
void drawFins(Kit& k, const List<Str>& names, const DrawFinOptions& o = {});
struct FleshFinOptions { V2 thick{0.02, 0.008}; double k = 0.03; int n = 6; };
/**
 * A fin of flesh, of one skin with the body (a shark's, a whale's): a blade as thick as `thick` (half of it, at its root and
 * at its tip), that runs out into the body over `k`. The paint knows it by its name (`p.part` is "Dorsal", `p.s` 0 at the root and 1 at its tip).
 */
void fleshFin(Kit& k, std::string_view name, const FleshFinOptions& o = {});

// ---- the paint ---------------------------------------------------------------------------------------------------------------------------------
struct FinSpot {
  std::string_view name;
  /** From the leading ray to the last, from the root to the edge, and from a ray (0) to the middle between two (1). */
  double f = 0;
  double v = 0;
  double between = 0;
};
/** Which place of a thin fin the paint is asked about, or nothing if it is none. */
Opt<FinSpot> finOf(const Spot& p);
/** A fin's own look: rays darker (or lighter) than the skin between them. */
Spot& rayed(Spot& p, const FinSpot& q, const RGB& ray, double much = 0.45);
struct ScaleSpot { double line = 0, shade = 0, lit = 0, id = 0; };
/**
 * Scales in rows, each lying over the one behind it: `line` is 1 on the dark edge of one, `shade` 1 where it comes out from under
 * the one before it, `lit` 1 on its middle, `id` a number of its own (0 to 1). `size` is from one to the next, reference units.
 */
ScaleSpot scales(const Spot& p, double size, double thick = 0.13);
/** The line along its side that a fish feels the water with: 1 on it. `at` says how high it lies at a place along the body. */
double lateral(const Spot& p, const Fn<double(double z)>& at, double wide = 0.005, double dots = 0.018);
/** The mouth as `Flesh.mouth` cuts it: one of them for both. */
using Mouth = MouthForm;
/**
 * Whether a place is inside the mouth that `Flesh.mouth` has cut with the same numbers, 0 to 1: call it at the end of the paint
 * (`if (p.cut == "mouth") …`) with `p.cut = {}`, or what is cut is coloured triangle by triangle and the lips are jagged.
 */
double inMouth(const Spot& p, const Mouth& m, double wide = 0.0022);
/** Light that falls through the water on a back: a net of bright lines, 0 to 1. */
double caustic(const Spot& p, double size = 0.12, double seed = 0);

// ---- where things are worn --------------------------------------------------------------------------------------------------------------------
struct PlacesAt { double hat = 0, collar = 0, girth = 0, saddle = 0, tail = 0; };
/** The places of a body without a neck: `collar` and `girth` are where along it (z) those two go round, `saddle` where one sits. Call it in `parts`. */
void places(Kit& k, const Hull& h, const PlacesAt& o);

// ---- what they wear ----------------------------------------------------------------------------------------------------------------------------
/** A place on the trunk's skin (its flesh fins are not asked), the way it faces and the bones that move it. */
struct Place { Vec3 p; Vec3 n; Skin skin{}; };
/** `round` degrees round the body at `z` (0 its left side, 90 its back, 180 its right side), `out` from the skin. */
Place flank(Kit& k, double z, double round, double out = 0);
/** The nearest place of the skin to a point. */
Place lay(Kit& k, const Vec3& q, double out = 0);
struct StudOptions { double up = 0, ahead = 0, left = 0; };
/** A matrix that stands a thing (+Y up, +Z ahead) on a place. */
Mat4 stud(const Vec3& p, const Vec3& n, const Pt& ahead = {0, 0, 1}, const StudOptions& o = {});
inline Mat4 stud(const Place& at, const Pt& ahead = {0, 0, 1}, const StudOptions& o = {}) { return stud(at.p, at.n, ahead, o); }
struct PatchOptions { double off = 0.002, thick = 0; Str hem; bool square = false; };
/** How a point of a `patch` lies, from [-1, -1] to [1, 1], `up` over it. */
struct PatchAt {
  Fn<Place(double x, double z, double up)> at;
  Place operator()(double x, double z, double up = 0) const { return at(x, z, up); }
};
/** A round (or, `square`, a rounded square) piece that follows the skin: a patch, a number's plate, a saddle's flap. `r` is [across, along] the body; `hem` draws its edge in a channel of its own. (What comes back asks the kit again: it lasts no longer than that.) */
PatchAt patch(Kit& k, std::string_view channel, const Place& at, const V2& r, const PatchOptions& o);
struct RigOptions { double wide = 0.24, round = 34; Opt<double> back; };
struct Rig { double wide = 0, thick = 0; Vec3 front, back; };
/**
 * What a harness, a pack or a saddle is held by: a strap behind the head (at the place `neck`), one round the body at `girth`, and one along each side at `round` degrees, over the arms, with buckles.
 * `wide` is a share of the neck's `r`. Returns the points of the straps on top, the front one's and the back one's.
 */
Rig rig(Kit& k, std::string_view strap, std::string_view metal, const RigOptions& o = {});
/** A ribbon tied into a bow at a place, its loops out along `across`: `r` from the knot to the end of a loop. Its two ends hang the way `hang` says. */
void ribbon(Kit& k, std::string_view channel, const Place& at, const Vec3& across, double r, const Vec3& hang = {0, -1, 0});
/** A point of a thing that stands on a matrix. */
inline Vec3 at3(const Mat4& m, double x, double y, double z) { return Vec3(x, y, z).applyMatrix4(m); }
/** A closed ring of cord on a matrix: a hem, a rivet's washer, the rim of a glass. */
void hoop(Kit& k, std::string_view ch, const Mat4& m, double r, double y, double thick, const Skin& skin, double squash = 1);
/** The things made for all of this kind, for the species `id`: `listOf<WearDef>(WEAR, swimwear("dolphin", {"fish-lamp", "fish-number"}))`; with no names given, all of them. They want the `places` and an eye. */
List<WearDef> swimwear(const Str& id, const List<Str>& names = {});

// ---- movement ---------------------------------------------------------------------------------------------------------------------------------
/** A bone turned about any axis, degrees, on top of what it does. */
void about(APose& p, std::string_view bone, const Vec3& axis, double deg);
inline const SwimStyle& styleOf(const APose& p) { return skelOf(p.skel).style; }
struct Stroke { double stride = 0.7, much = 1; Opt<double> from, head; };
/**
 * The stroke: a wave that runs from the head to the tail and grows on its way, `at` in rounds. `stride` is how far a beat
 * takes it (body units: `a.gaits["swim"].stride`), which says how long the wave is; `much` times as wide as its style has it.
 */
void undulate(APose& p, double at, const Stroke& o = {});
struct FinMove {
  /** The whole fin about its root, out from the body or up (over 0; one on the middle line: to its left); swept back along the body; its leading edge turned the way it flaps. Degrees. */
  double flap = 0;
  double sweep = 0;
  double twist = 0;
  /** Bent the same way further out: all its bones after the first together. */
  double curl = 0;
  /** A wave of so many degrees that runs back over it (`turns` of it lie on the fin) and outward; `at` in rounds. */
  double wave = 0;
  double at = 0;
  double turns = 0.7;
};
/** One fin moved, by its name; a fin that is not there is no error. `side` 'L' or 'R' for one of a pair. */
void moveFin(APose& p, std::string_view name, const FinMove& o, char side = 0);
/** All the fins of a role. */
void moveFins(APose& p, std::string_view role, const FinMove& o, char side = 0);
struct Ripple { double much = 0, at = 0, turns = 0.7, grow = 1.6, bend = 0; };
/**
 * A wave down any chain of bones, from its root outward: a tentacle, a ray's wing, an eel's ribbon. `much` degrees a bone, growing by
 * `grow` times to its end; `turns` of a round lie on it; `bend` is a steady curve on top (degrees over all of it).
 */
void ripple(APose& p, const List<Str>& bones, const Vec3& axis, const Ripple& o);

}  // namespace fx::animals::swimmers
