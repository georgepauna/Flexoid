#pragma once
#include "kit.h"

// (the bodies of the flesh, the parts, the paint and what is worn are in `crawlers_build.cpp`; those of the skeleton, the
// gaits and the movements in `crawlers.cpp`)

/**
 * What everything on six, eight or ten legs is made of. `species/spider.cpp`, `crab.cpp` and `beetle.cpp` are whole ones; this
 * is the way through:
 *
 * - `skeleton`: `crawler(joints, ways)`: joints of the left side, about 1 unit big; `onLegs` puts them on longer legs. Bones:
 *   Body (the root, which the legs hang on), Chest (a forebody of its own: a beetle's, a mantis'), Head, Abdomen, Abdomen2 …,
 *   Tail1 …; in pairs Stalk, Eye, Lid, Jaw and Fang, Palp1 …, Feeler1 …, Case, Wing and WingTip, Hind and HindTip; each leg
 *   Femur1, Tibia1, Foot1, Tip1, numbered from the front; pincers Arm, Forearm, Wrist, Claw, Finger. A leg is said as `{.hip,
 *   .way, .knee, .ankle, .foot}`: which way it goes from above, how far out and how high its joints are, knees high. The solver
 *   knows legs as L1, R1, L2 … and pincers as LA, RA; 'F' is the pincers or else the first legs, 'H' the last. `ways` is how
 *   this kind goes about things: what of a turn the head does, whether it walks sideways, how wings, cases and pincers open.
 * - `flesh`: the trunk in `f.tube`s and `f.ball`s of its own (plates by `f.crease` and `f.relief`), then `legs(k, [&](int i) { return look; })`
 *   with a look of `LEGS()` changed as it needs (`LEGS().insect.by(0.03)`), and `pincers`. `f.cell` near 0.011. **A tube
 *   has to be longer than it is wide and about as high below its line as above it**, or it comes out in steps, is slow, and
 *   legs beside it take its colour: lay a broad body across (`.side = {0, 0, 1}`), or use balls.
 * - `parts`: `k.eye` for the pair that looks at you, `orb` for the others; `bristles` (12 triangles each; `k.shag` for soft fur),
 *   `feelers`, `spines`, `tips`, `wingCases` (two shells that make a dome and open; `caseSpot` in `paint`), `wing` (glass with
 *   veins, or painted: `on` "wing", `wingAt` in `paint`). **Last of all `places(k)`**: it measures the trunk for the clips and
 *   puts the anchors. What is no flesh and may touch the ground (a snail's house) adds its points to `crawlerOf(skel).probes`.
 * - `paint`: `legOf(p)` says which leg and which piece of it a place is on, `gloss(p)` is the light on a hard shell, `pits` its
 *   grain, `joints` the dark of its joints. `fur` is `std::nullopt` in the species, or the pen draws hair on the shell.
 * - `gaits`: `crawl(6)` (or 8) is a must: the plan's clips go by `walk`, `run` and `stalk` of it.
 * - Clips: `plan` "crawler", and from `clips/crawler.h` the words that `APose` does not have: `point`, `lift`, `bring` (a leg
 *   or a pincer that goes with the body, off the ground), `jaws`, `claws`, `gaze`, `squat`, `onBack`, `go`. **Put its own clips
 *   through `alive({ … })`**: that is where legs held off the ground are worked out and the trunk and the claws are kept out of
 *   the ground. Flying ones have those of `FLYING()` in theirs. In a clip timed by a gait with `strides`, `t` goes 0 to 1 over
 *   all of it and `u` over each stride. A `blinks` within 0.15 s of the end leaves a loop open.
 * - A thing that is there in one clip only (a web, a ball, a drop): draw it tiny, inside the body, on a bone of its own and have
 *   the clip make it big: `show(p, "Web", 60)`. Bones named in `ways.plumb` stay upright however the body turns; what hangs on
 *   `Tow` stays with the ground.
 * - Accessories: `sleeve` for whatever goes on all the legs, `legWide` for how thick one is, `shave` for no bristles under cloth,
 *   `clawEdge` for what a claw holds. A beetle's go on its forebody (anchors `girth`, `saddle` on Chest): the rest opens.
 */
namespace fx::animals::crawlers {

// ---- the skeleton ------------------------------------------------------------------------------------------------------------------------------
struct CrawlLeg {
  /** Where the left one hangs. */
  V3 hip{};
  /** Which way it goes, seen from above, degrees: 0 straight out to the side, 90 ahead, -90 back. */
  double way = 0;
  /** The knee and the ankle: how far out from the hip along that way, and how high over the ground. */
  YZ knee{};
  YZ ankle{};
  /** How far out the foot stands, and (degrees) how far it is turned ahead of the leg's own way. */
  double foot = 0;
  double toe = 0;
  /** The bone it hangs on. */
  Str on = "Body";
};
struct CrawlerJoints {
  /** The root, in the middle of what the legs hang on; [y, z] as all of these. */
  YZ body{};
  /** Where a forebody that moves by itself hangs on the body: the head, and legs that say so, go with it. */
  Opt<YZ> chest;
  YZ head{};
  /** The hind body from where it hangs to its end: one bone less than points. */
  List<YZ> abdomen;
  /** After it, a tail that is thin: a scorpion's. The same. */
  List<YZ> tail;
  V3 eye{};
  /** Eyes on stalks: the root (and the joints) of the left one; the eye sits on its end. */
  List<V3> stalk;
  /** The left jaw: its hinge, the hinge of a fang on it if it has one, and its tip. */
  List<V3> jaws;
  /** The left palp and the left antenna: their joints, and their tips last. */
  List<V3> palps;
  List<V3> feelers;
  /** Pincers: the shoulder, the elbow, the wrist, the hinge of the finger that moves, the tip. `on`: the forebody, or the body. `size`: how big the left claw and the right one are. */
  struct Arms { std::array<V3, 5> at{}; Str on; V2 size{1, 1}; };
  Opt<Arms> arms;
  List<CrawlLeg> legs;
  /** The hinge of the left wing case. */
  Opt<V3> cases;
  /** Wings: the root, where it folds (if it does), the tip. One pair or two. */
  List<List<V3>> wings;
  /** Where it eats (default: between the jaws, or under the front of the head). */
  Opt<YZ> mouth;
};
/** How a kind goes about things, over what all of them do: read by the clips. */
struct CrawlerWays {
  /** How much of a turn is done by the head itself (0: a crab, which has to turn all of itself; 1: a mantis). */
  double head = 0.5;
  /** It walks sideways, its left side ahead. */
  bool sideways = false;
  /** How far its body comes down to the ground when it lies (1: all the way). */
  double low = 1;
  /** How restless its feelers and palps are. */
  double fidget = 1;
  /** How far the pincers are open as they are modelled, degrees, and which way the finger that moves lies from the other one. */
  double clawOpen = 16;
  V3 clawOver{0, 1, 0};
  /** Which way a jaw opens: degrees about X, Y, Z of the left one at its widest. */
  V3 jaw{0, 34, 0};
  /** What a wing case does to open, and each pair of wings to go from how it is modelled into flight: degrees about X, Y, Z of the left one; `tip` for the outer half of it. `beat`: how far up and down, degrees; `grow`: how much bigger they are open than folded (a beetle's lie small under its cases; 0: no bigger). */
  V3 caseOpen{24, -58, 26};
  struct Wing { V3 open{}; Opt<V3> tip; V2 beat{58, 40}; double grow = 0; };
  List<Wing> wings;
  /** Beats a second in flight, as they are seen. */
  double rate = 6;
  /** How it holds itself in the air: degrees of its nose up. */
  double air = 18;
  /** Bones that stay upright whatever the body does. */
  List<Str> plumb;
};
struct CrawlerInfo {
  CrawlerJoints joints;
  CrawlerWays ways;
  /** The legs it walks on, from the front, left and right; and its pincers. */
  List<Str> walk;
  List<Str> arms;
  V3 mouth{};
  /** Points of the trunk, each with its bone: how low it lies. */
  struct Probe { Vec3 at; int bone = 0; };
  List<Probe> probes;
  /** What hangs off the head: its bones and its tip, for the ground to turn up. */
  struct Thin { List<Str> bones; Vec3 tip; double r = 0; };
  List<Thin> thin;
  /** Its claws, left and right, once `pincers` has drawn them: from the wrist to the tip, and half as high as they are. */
  struct Claw { Vec3 tip; double r = 0; };
  std::array<Opt<Claw>, 2> claws;
};
/** What the clips and the parts want to know of a crawler's skeleton. It is kept by the skeleton: hand that on by moving it, a copy has none. */
CrawlerInfo& crawlerOf(const Skel& s);
/** The joints of a leg, the left one's: hip, knee, ankle, the point it stands on. */
std::array<V3, 4> legJoints(const CrawlLeg& l);
/** The skeleton of a crawler. */
Skel crawler(const CrawlerJoints& q, const CrawlerWays& ways = {});
/** The same joints on longer or shorter legs, standing wider or narrower: the body comes up with them, the feet stay on the ground. */
CrawlerJoints onLegs(const CrawlerJoints& q, double legs = 1, double wide = 1);

// ---- ways of going -----------------------------------------------------------------------------------------------------------------------------
struct CrawlTune { Gait walk, run, stalk; };
/** `walk`, `run` and `stalk` for six legs (three and three) or eight; `tune` goes over them: `crawl(6, {.walk = {.time = 2.4}})`. */
Named<Gait> crawl(int legs, const CrawlTune& tune = {});

// ---- the flesh ---------------------------------------------------------------------------------------------------------------------------------
/** How far along a piece (0 to 1) and how thick it is there, in shares of `r`. */
using Keys = List<V2>;
struct LegLook {
  /** Half the width of the thigh at its thickest; all the rest is a share of it. */
  double r = 0;
  Keys femur;
  Keys tibia;
  Keys foot;
  /** How wide against how high: under 1 a blade that stands on its edge, as a crab's legs are. */
  double flat = 1;
  /** How far the shin bows out, in its own lengths. */
  double bow = 0;
  /** The piece on the trunk that the leg hangs on, in shares of `r`; 0 for none. */
  double coxa = 1;
  /** The same so thick: `{ ...LEGS.crab, r }`. */
  LegLook by(double thick) const { LegLook l = *this; l.r = thick; return l; }
};
struct LegLooks { LegLook spider, insect, crab; };
/** The usual ones, without their `r`. */
const LegLooks& LEGS();
/** No thinner than the mesh can show at this detail. */
inline double thick(const Kit& k, double r) { return max(r, (0.72 * k.flesh.cell) / min(1.2, k.detail)); }
/** All the legs, each in a limb of its own: parts `coxa1`, `femur1`, `tibia1`, `foot1` … (`legOf` takes them apart). */
void legs(Kit& k, const Fn<LegLook(int i)>& look);

struct PincerLook {
  /** Half widths: the upper arm, the forearm; the palm to its side and up. */
  double arm = 0;
  double fore = 0;
  V2 palm{};
  /** How thick the fingers are at their root, in shares of the palm's height, and how far they bow apart. */
  double finger = 0.5;
  double bow = 0.2;
  /** Teeth along the fingers: how many, and how big against the palm. */
  double teeth = 0;
};
/** Both pincers, parts `arm`, `forearm`, `palm`, `finger`; each side ("Left", "Right") by itself, for claws that are not alike (the skeleton's `size` is laid over the look). */
void pincers(Kit& k, const Fn<PincerLook(std::string_view side)>& look);
struct LegWide { Vec3 at; double r = 0; Vec3 way; };
/** Half as thick as a leg is there: `piece` 0 the thigh, 1 the shin, 2 the foot; `v` along it. The left leg `i` (from 0) is measured. */
LegWide legWide(const Kit& k, int i, int piece, double v);
struct SleeveOptions { int piece = 2; double from = 0, to = 1, off = 0; Str rim, other; int n = 6; bool toe = false; Opt<List<int>> legs; };
/** A sleeve over a piece of every leg: a sock, a boot, a guard. `from` and `to` along the piece; `rim` the channel of its hem; `other` a second channel for stripes, `n` of them. */
void sleeve(Kit& k, std::string_view channel, const SleeveOptions& o);
/** The cutting edge of a claw's fixed finger, for teeth and for what is held in it: `v` 0 at the hinge, 1 at the tip. */
Vec3 clawEdge(const Kit& k, std::string_view side, double v);

// ---- parts -------------------------------------------------------------------------------------------------------------------------------------
/** A small eye without a lid, as a spider has six of: a black bead with a light on it, both sides, set into the skin where the way `dir` from a point inside the head comes out. */
void orb(Kit& k, const V3& from, double r, const V3& dir, std::string_view bone = "Head", std::string_view channel = "pupil");
struct BristleOptions {
  double len = 0;
  double wide = 0;
  double gap = 0;
  /** How steeply they stand (0 along the skin, 1 straight out), how unlike each other they are, how light their ends are. */
  double rise = 0.55;
  double vary = 0.7;
  double tip = 1;
  double droop = 0.12;
  double seed = 0;
  Str on = "bristle";
  /** A channel of its own in place of the coat's colours. */
  Str sink;
  Fn<Pt(const Vec3& p, const Vec3& n)> way;
};
/** Bristles strewn over the skin where `where` says (0 to 1), 12 triangles each: the hairs of a spider's legs, a crab's fringe. */
void bristles(Kit& k, const Fn<double(const ShagAt& p)>& where, const BristleOptions& o);
/** No bristle grows where `where` is true: there is cloth over it. For the `build` of what is worn. */
void shave(Kit& k, const Fn<bool(const Vec3& root)>& where);
struct Spine { V3 from{}; V3 way{}; double len = 0; Opt<double> r; V3 bend{}; };
struct SpineOptions { Str bone; bool mirrored = true; int cols = 6; double sink = 0.25; };
/** Thorns in a row on both sides: each where the skin is, out from `from` along `way`; `len` may differ along the row, `r` is 0.3 of it. */
void spines(Kit& k, std::string_view channel, const List<Spine>& row, const SpineOptions& o = {});
struct FeelerOptions { int pieces = 8; Str other; double knob = 0.25; Opt<V3> club; };
/** Both antennae along their bones, piece by piece: `r` half the width at the root and at the tip; `pieces` with a knob where two meet; `other` a second channel for every other piece; `club` a knob at the end. */
void feelers(Kit& k, std::string_view channel, const V2& r, const FeelerOptions& o = {});

struct WingShape {
  /** Its root, the way it goes to its tip, the way across it to its front edge (the left one's). */
  V3 root{};
  V3 along{};
  V3 ahead{};
  double long_ = 1;
  /** Half of it ahead of the line from root to tip and half behind, along it (0 to 1): in units. */
  Fn<double(double v)> front;
  Fn<double(double v)> back;
  /** How far it is bowed up in the middle. */
  double camber = 0;
};
struct WingSpot { double u = 0, v = 0; };
/** Where on a wing a place is: `v` 0 the root to 1 the tip, `u` -1 the back edge to 1 the front one. For the paint of one drawn as `on` "wing". */
WingSpot wingAt(const WingShape& w, double x, double y, double z);
template <class P> WingSpot wingAt(const WingShape& w, const P& p) { return wingAt(w, p.x, p.y, p.z); }
struct WingOptions {
  /** Its bone, and that of its outer half (from `fold` on), without their sides. */
  Str bone;
  Str tip;
  double fold = 0.5;
  Str channel;
  Str on = "wing";
  /** 0: 14 and 10 of a `channel`, else 40 and 30. */
  int rows = 0;
  int cols = 0;
  Str vein;
  /** [u at the root, v and u at the end] */
  List<V3> veins;
  double r = 0.004;
};
/**
 * One pair of wings, a sheet each. With `channel` it is that (glass for a fly's); without it has the coat's paint, both its
 * sides, asked for with `on`. `veins`: lines from root to rim, in the channel `vein`.
 */
void wing(Kit& k, const WingShape& w, const WingOptions& o);
struct CaseLook {
  /** The dome both halves make, from the front backward: [z, half its width, how high it is over its rim]. */
  List<V3> keys;
  /** How high the rim lies over the ground, at the front and at the back. */
  V2 rim{};
  /** How thick the shell is, the slit between its halves, how far its lower edge is turned out. */
  double thick = 0.014;
  double slit = 0.004;
  double edge = 0.006;
  /** Ridges and grooves: how far it stands out at a place, `v` from the front backward and `a` from the rim (0) to the seam (1). */
  Fn<double(double v, double a)> relief;
};
/**
 * Two wing cases that make one dome over the hind body, each a shell with an inside, on the Case bones. A part, not a form
 * of the flesh: a thin hollow half dome is what that does worst. The paint is asked for them with `p.on` "case" (and
 * "caseIn" for the inside); `caseSpot` says where on them it is.
 */
void wingCases(Kit& k, const CaseLook& o);
struct CaseSpot { double v = 0, a = 0; };
/** Where on a wing case a spot of the paint is, for the same `keys` and `rim`: `v` from the front backward, `a` from the rim (0) to the seam (1). */
CaseSpot caseSpot(const Spot& p, const CaseLook& o);
/** A pair of claws on each foot, small: `r` half as thick as they are. */
void tips(Kit& k, double len, double r, std::string_view channel = "claw");

struct PlacesOptions {
  struct Neck { YZ at{}; YZ way{}; };
  Opt<Neck> neck;
  Opt<YZ> saddle;
  Opt<YZ> girth;
  /** It has no place for a collar at all (`neck: null`). */
  bool noNeck = false;
};
/**
 * The places of things and the measures of the trunk, once everything is drawn: the last line of `parts`. It puts `hat`, `neck`
 * (round the back of the head, or where `neck` says: [y, z] and the way through it), `girth`, `saddle`, `mouth`, `nose`
 * and `rear` (the end of the hind body), unless they are there.
 */
void places(Kit& k, const PlacesOptions& o = {});

// ---- the paint ---------------------------------------------------------------------------------------------------------------------------------
/** `piece` is 'coxa', 'femur', 'tibia' or 'foot'. */
struct LegPart { int n = 0; Str piece; };
/** Which leg a place is on (1 the first) and which piece of it, or null. */
const LegPart* legOf(const Spot& p);
/** The light on a hard shell as the pen leaves it white, 0 to 1: a hard-edged patch where it faces up and to the left, with a gap in it. `wide` in degrees. */
double gloss(const Spot& p, double wide = 22, const V3& from = {0.42, 0.82, 0.38}, double rough = 0.7);
/** Dark at the ends of the pieces of a leg, 0 to 1, where two of them meet: `much` of its length at each end. */
inline double joints(const Spot& p, double much = 0.07) { return 1 - edge(min(p.s, 1 - p.s), much, 0.03); }
/** The grain of a shell: small dents, 0 to 1, `size` apart. */
inline double pits(const Spot& p, double size = 0.03, double fill = 0.22, double seed = 0) { return 1 - edge(cells(p.x, p.y, p.z, size, seed, 0.9).d, fill, 0.1); }
/** Rings round a limb or a body, 0 to 1: `n` of them along it, `fill` of each dark. */
inline double rings(const Spot& p, double n, double fill = 0.4, double at = 0) { const double v = p.s * n + at, f = v - std::floor(v); return edge(f, 0.02, 0.04) * (1 - edge(f, fill, 0.05)); }

// ---- words for a pose that `APose` cannot know -----------------------------------------------------------------------------------------------------------
/** Where the bones of the trunk are in a pose: their joints and turns, in the animal's space, each worked out when it is first asked for. `L` is the clip's `a.L`. */
class Frames {
 public:
  struct At { Vec3 p; Quat q; };
  Frames(const APose& p, double L);
  const At& operator()(int bone) const;
 private:
  const APose& pose;
  double L;
  mutable List<Opt<At>> memo;
};
inline Frames frames(const APose& p, double L) { return Frames(p, L); }
/** So much of a leg is brought to a place of the body; nothing in `at`: to where `go` and `p.leg` have it. */
struct Held { double k = 0; Opt<Vec3> at; };
/** By leg what `lift`, `point`, `bring` and `aboard` have said, until `settle` makes something of it. */
Named<List<Held>>& heldOf(const APose& p);
/** The legs meant by an id: one, "F", "M", "H" (as `APose.leg` has them), "W" all it walks on, "A" its pincers, "*" all. */
List<Str> legIds(const APose& p, std::string_view id);
/** A leg or a pincer by its id. */
const LegDef& legDef(const Skel& s, std::string_view id);
struct LegGo { double out = 0, up = 0, ahead = 0; };
/** A leg or a pincer (or several: `legIds`) that goes with the body, `k` of the way (0 to 1): its foot so far to its own outside, up and ahead of where it stands at rest, in leg lengths. "F" without numbers: taken off the ground as they are. */
APose& lift(APose& p, double L, std::string_view id, double k, const LegGo& o = {});
/** What `go` and `p.leg` say of these legs is said in the body's own space, `k` of the way: walking up a wall, round a web, in the air. */
APose& aboard(APose& p, std::string_view id, double k = 1);
/** How long a leg is, stretched out. */
double longOf(const Skel& s, std::string_view id);
struct Pointing { double way = 0, up = 0, far = 0.85; };
/** The same said by which way it points from where it hangs, whatever the breed: `way` degrees from straight out (90 ahead), `up` degrees over level, `far` how much of its length it is stretched. */
APose& point(APose& p, std::string_view id, double k, const Pointing& o);
/** The same to a place of the body as it is modelled: `bring(p, "L1", k, crawlerOf(p.skel).mouth)`; x is to the leg's own side. */
APose& bring(APose& p, std::string_view id, double k, const V3& at);
/** How low the lowest place of the trunk is in this pose, over the ground. */
double lowest(const APose& p, double L);
/** What is worked out when a clip has said all of its pose (`alive` in clips/crawler.h calls it): pincers and lifted legs, the trunk out of the ground, bones that hang upright. */
void settle(APose& p, double L);
/** A thing modelled tiny on a bone of its own, made `big` times as big: there in this clip only. */
APose& show(APose& p, std::string_view bone, double big);
/** The way a bone turns about any axis, degrees. */
APose& spin(APose& p, std::string_view bone, const V3& axis, double deg);

}  // namespace fx::animals::crawlers
