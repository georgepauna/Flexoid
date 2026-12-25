#pragma once
#include "kit.h"

// (the bodies of the feathers, the beak, the legs, the paint and what is worn are in `birds_build.cpp`; those of the
// skeleton and of the movements in `birds.cpp`)

/**
 * What all birds are made of. `species/chicken.cpp` is a whole one; this is the way through:
 *
 * - `skeleton`: `bird(joints, ways, fans)`, the joints seen from its left side as it stands, about 1 unit big, the wing
 *   folded. `shapedBird` gives them other proportions by sliders. `ways` is how this kind goes about things (`BirdWays`):
 *   does the head bob, does it waddle, legs up or out behind in the air, how the stretched wing and its beat look.
 *   Bones of its own on the head: `s.bone("Comb", "Head", at)`, and `dangle(s, {{"Comb", 0.8}})` has them swing in every clip.
 * - `flesh`: the trunk, neck and head as `f.tube`s and `f.ball`s in parts named `trunk`, `neck`, `head` (`trunk(k)` gives
 *   places in the trunk's own frame, whatever its stance), then `legs(k, …)`: parts `thigh`, `shank`, `toe`. A shank under
 *   0.7 of a cell is lost; `legs` makes it thicker from afar.
 * - `parts`, in this order: `k.eye` (at `k.j("LeftEye")`: the lid turns about that joint, and shuts beside an eye that is
 *   not on it); `beak`; `plumage` over the trunk, and again for the neck's hackles with a `kind` of their own; `tufts` for
 *   thighs, a head, feathered feet; `wing`; `tailFan` and long `feather`s along the Tail bones; `crest`; `claws`, `webs`;
 *   last of all `places(k)`, so that what is worn lies over the feathers.
 * - `paint`: `barb(p)` says which feather a place is on and where on it: `kind`, `i` along its row (the wing: 0 the
 *   shoulder, 0.5 the wrist, 1 the end; the tail: 0 the middle, 1 the outside), `v` from root to tip, `u` across. Bars, eyes,
 *   edges and a duck's mirror are ifs on these. Null is bare skin or a lock: `scales` for the legs, `scallops` for
 *   feathers that are only painted. The small ones have vertices for an edge at `u` 0.65 and `v` 0.83.
 * - `channels`: `BIRD_CHANNELS()` and its own, which want the colours beak, beakTip, mouth, legs, claws.
 * - Clips: `plan` "bird" and `bring_animals_clips_bird()` bring all of them; the words for its own are there and at the end
 *   of this file (`neckTo`, `beakTo`, `bow`), as `APose` cannot know them. Put its own through `alive({ … })`.
 * - Worn: `cloth` with a `hem`, `press` for the feathers under it, `ribbon` for a bow. The places are the usual ones with
 *   `girth` and `perch`.
 *
 * The feathers of the wing hang on five Quill bones, at the shoulder, the elbow, the wrist, half along the hand and at its
 * end, each feather between two of them: turning those opens the fan, there is nothing else to it. `long_` of `wing()`
 * is their length at those five: a hen's end is short and round, a gull's long and pointed, an eagle's notched
 * (`.notch = 0.5, .tip = 0.3`). `fan()` does the same for a tail with its Fan bones.
 *
 * Triangles: a feather is 40 to 180, so a big bird of 90k has some 900. `gap` is what counts them. From afar (`detail`)
 * they get fewer and bigger by themselves.
 */
namespace fx::animals::birds {

// ---- the skeleton ------------------------------------------------------------------------------------------------------------------------------
/** 'In', 'Mid', 'Out', 'Back' */
using ToeName = Str;
inline constexpr std::array<std::string_view, 4> TOES{"In", "Mid", "Out", "Back"};
/** A number at the shoulder, the elbow, the wrist, half along the hand and at its end. */
using Five = std::array<double, 5>;

/** A bird's joints as it stands, seen from its left side, [y, z] each; `x` is how far out from the middle something is. */
struct BirdJoints {
  /** The root in the middle of the trunk; the hips behind it, the chest ahead of it. The three on one line: that line is how steeply the trunk is carried. */
  YZ body{};
  YZ hips{};
  YZ chest{};
  /** From the root of the neck to just before the head: 3 for a sparrow, 6 or more for a swan. */
  List<YZ> neck;
  YZ head{};
  /** The hinge of the lower beak, and the tip of the beak. */
  YZ jaw{};
  YZ beak{};
  V3 eye{};
  /** From the root of the tail to its end: one bone less than points. Two points for a tail that is one stiff fan; more for a train or sickles that swing. */
  List<YZ> tail;
  /** The knee is up against the belly under the feathers, what looks like a knee bent backward is the hock. */
  struct Leg { double x = 0; Opt<double> foot; YZ hip{}, knee{}, hock{}, ball{}; } leg;
  /** Length and turn (degrees outward from ahead) of each toe. A parrot and an owl: Out at 140. An ostrich: only Mid and Out. Nothing in it: the usual four. */
  Named<V2> toes;
  /**
   * The wing folded against the side, as the animal is modelled: the elbow behind, the wrist ahead again (the bend of the
   * wing at the breast), `tip` the end of the hand. `x` of the four. `lie`: how the feathers lie folded, degrees
   * (0 down, -90 back, -180 up) at the shoulder, the elbow, the wrist, half along the hand and at its end.
   */
  struct Wing { V4 x{}; YZ shoulder{}, elbow{}, wrist{}, tip{}; Opt<Five> lie; } wing;
};

/** How a kind of bird goes about things, over what every one of them does: read by the clips. */
struct BirdWays {
  /** How much of a step its head stays where it was over the ground (1: a hen, a pigeon; 0: a duck, a goose). */
  double bob = 1;
  /** How much it rolls from side to side as it walks (1 a hen's; 4 a duck's, a penguin's). */
  double waddle = 1;
  /** In the air: legs drawn 'up' into the feathers or stretched out 'behind'; the neck out ahead (1) or laid back (0: a heron, an owl). */
  Str legs = "up";
  double neck = 1;
  /**
   * The wing stretched, seen from above, degrees (0 straight out, 90 ahead, -90 straight back): the three bones, and the
   * feathers at the shoulder, the elbow, the wrist, half along the hand and at its end. A falcon's hand points back
   * (-40) and its last feathers with it; an eagle's fingers open wide.
   */
  struct Open { double arm = -24, fore = 24, hand = -14; Five quills{-98, -94, -80, -52, -22}; } open;
  /** A wing beat: how far up and down (degrees), how much the wing folds on its way up (0 to 1), how many a second. */
  struct Beat { double up = 58, down = 38, fold = 0.7, rate = 4; } beat;
  /** The wings held a little away from the body as it stands, degrees. */
  double droop = 0;
  /** The tail's fan as it flies, degrees added to each side of it. */
  double fan = 30;
};
struct BirdInfo {
  BirdJoints joints;
  BirdWays ways;
  /** The tip of the beak as it stands, and how far the trunk is carried up from level, degrees. */
  V3 beak{};
  double slope = 0;
  /** How the bones and the feathers of the wing lie at rest, degrees as `lie`. */
  struct Rest { double arm = 0, fore = 0, hand = 0; Five quills{}; } rest;
  /** Fan bones on each side of the tail; how far its two halves are folded down like a roof, degrees (`tailFan` in `parts` sets it). */
  int fans = 1;
  double tent = 0;
  /** Things that shake when the head does, and how much (`dangle`). */
  Named<double> loose;
};
/** What the clips and the feathers want to know of a bird's skeleton. It is kept by the skeleton: hand that on by moving it, a copy has none. */
BirdInfo& birdOf(const Skel& s);
/** Bones of its own (a comb, wattles, a crest: added with `s.bone` or `s.pair`) that swing after the head by themselves in every clip; a pair without its side. (`return dangle(bird(…), {…});`, or `dangle(s, {…}); return s;`) */
void dangle(Skel& s, const Named<double>& bones);
inline Skel dangle(Skel&& s, const Named<double>& bones) { dangle(s, bones); return std::move(s); }
/** Quill1 to Quill5 */
const List<Str>& QUILLS();

/**
 * The skeleton of a bird: Body, Hips, Chest, Neck1…, Head, Jaw, eyes and lids, Tail1… with `fans` pairs of Fan bones to
 * spread it by; two legs L and R (Thigh, Shin, Foot, Toe) with a bone and a tip for every toe (ToeMid, TipMid …); and
 * wings of Arm, Forearm, Hand and five Quill bones that open the feathers. About 60 bones.
 */
Skel bird(const BirdJoints& q, const BirdWays& ways = {}, int fans = 1);

struct BirdShape { double legs = 1, trunk = 1, neck = 1, tail = 1, wing = 1, toes = 1, head = 1, wide = 1, stance = 0; };
/**
 * The same joints with other proportions, as `shaped()` for four legs: `legs`, `trunk`, `neck`, `tail`, `wing`, `toes` on
 * lengths, `head` on its size with all that sits on it, `wide` on how far out the legs and the wings are, `stance` tips
 * the trunk up (degrees; a game cock, a penguin) with its neck, tail and wings on it.
 */
BirdJoints shapedBird(const BirdJoints& q, const BirdShape& k);

/** Points of the trunk in its own frame, whatever its stance: `x` to the side, `y` up from its axis, `z` along it from the root bone (ahead over 0), all times `scale`. */
struct TrunkFrame {
  double by = 0, bz = 0, c = 1, s = 0, scale = 1;
  V3 operator()(double x, double y, double z) const { return {x * scale, by + (y * c + z * s) * scale, bz + (z * c - y * s) * scale}; }
};
TrunkFrame trunk(const Kit& k, double scale = 1);

// ---- feathers ----------------------------------------------------------------------------------------------------------------------------------
/** One feather's place on the paint's table: which kind it is, how far along its row it is (0 to 1), how far along itself (0 the root, 1 the tip) and across (-1 to 1). */
struct Barb { Str kind; double i = 0, v = 0, u = 0; };
/** In `paint`: the feather a place is on, or null on the bare skin, a lid, a lock. The kinds are those given to `feather`: primary, secondary, tertial, covert, wing (the arm itself), tail, body, hackle, and a species' own. */
const Barb* barb(const Spot& p);

struct FeatherOptions {
  /** From its root to its tip: two points for a straight one, more for a sickle or a train. */
  Pts line;
  /** The way its upper side looks. */
  Pt out;
  /** Half its width. */
  double wide = 0;
  /** 0 a round end, 1 a long point. */
  double tip = 0.2;
  /** How far its edges bend down from the shaft (share of its width), and how far it bends down along itself (share of its length). */
  double cup = 0.18;
  double droop = 0;
  /** From here on (0 to 1) it is only `slim` as wide: the fingers of an eagle's wing. */
  Opt<double> notch;
  double slim = 0.5;
  /** Bare up to its end, where it has its width: this share of it. */
  Opt<double> stalk;
  /** How fine: 0 a covert, 1 a quill, 2 a long one of the tail with room for bars and an eye, 3 one that is bent (a sickle), 4 a narrow one there are many of (a hackle). */
  int fine = 1;
  /** By how far along it a place is. */
  SkinBy<double> skin = Skin{};
  double i = 0;
  /** So much of the light comes from the skin under it (0.66 for what lies on the body: rows of them then read as one coat). */
  double flat = 0;
};
/** One feather: a thin blade with a shaft, in the coat's colours, that `paint` is told all about (`barb`). */
void feather(Kit& k, std::string_view kind, const FeatherOptions& o);

/** A place where a feather of `plumage` would grow: `s` is along the line. */
struct PlumageAt { const Vec3& p; const Vec3& n; double s = 0; std::string_view part; };
/** The way a feather lies, at a place of the skin with this way out. */
using LieWay = Fn<Pt(const Vec3& p, const Vec3& n)>;
/** Feathers laid in rows over the body, each over the next like tiles, tip to the tail. */
struct PlumageOptions {
  /** A line inside the body the rows go round, from the head's end to the tail's. */
  Pts line;
  /** From one row to the next, and from one feather to the next in a row. */
  double gap = 0;
  double len = 0;
  double wide = 0;
  /** "" is 'body'. */
  Str kind;
  double tip = 0.1;
  /** How far the tips stand off (share of the length). */
  double rise = 0.2;
  /** How big a feather is at a place (1), 0 for none: under the wing, on the head. */
  Fn<double(const PlumageAt& q)> where;
  /** The way they lie (default: back along the trunk, and down over the breast). */
  LieWay way;
  int fine = 0;
  double droop = 0;
  /** How far all of it is lifted off the skin: a cape that lies over the feathers of the breast. */
  double lift = 0;
  /** The forms where a place that no row has come to gets a feather too (`trunk`, unless they have a `kind` of their own). */
  Opt<List<Str>> fill;
};
void plumage(Kit& k, const PlumageOptions& o);

struct TuftOptions { double gap = 0, len = 0, wide = 0, tip = 0.2, rise = 0.2; LieWay way; int fine = 0; double seed = 0; };
/** Feathers strewn over any of the skin, limbs too, as `Kit.shag` strews fur: thighs in their trousers, a feathered foot, a head. `where` says how big one is at a place (0: none). */
void tufts(Kit& k, std::string_view kind, const Fn<double(const ShagAt& q)>& where, const TuftOptions& o);

struct WingOptions {
  /** How many feathers on the hand, the forearm and the arm. */
  int primaries = 10;
  int secondaries = 11;
  int tertials = 4;
  /** How long they are at the shoulder, the elbow, the wrist, half along the hand and at its end. The last one short is a round wing (a hen's), long a pointed one (a gull's). */
  Five long_{};
  /** Half the width of a secondary; the primaries get narrower outward. */
  double wide = 0;
  /** The ends of the hand's feathers: 0 round, 1 pointed; and from where on they are fingers (an eagle: 0.45). */
  double tip = 0.2;
  Opt<double> notch;
  /** Rows of small feathers over their roots, and half as thick as the arm is. */
  int coverts = 3;
  double thick = 0.02;
  /** How far the feathers bend down towards their tips; how far over the joints' own `x` the wing lies. */
  double camber = 0.08;
  double off = 0;
};
/**
 * Both wings, folded against the body as the skeleton has them: feathers in rows on the bones, that open like a fan when
 * the clips stretch the arm (`wings()` in clips/bird.h). Drawn as `primary`, `secondary`, `tertial`, `covert`,
 * `lesser`, `under` and `wing` (the arm itself).
 */
void wing(Kit& k, const WingOptions& o);

struct TailOptions {
  /** How many feathers. */
  double n = 12;
  /** How long: a number, or by how far out a feather is (0 the middle, 1 the outermost): a wedge, a fork, a square. */
  Of<double(double t)> len;
  double wide = 0;
  /** Degrees from the middle to the outermost as it is carried, and how far the two halves are folded down like a roof (0 flat, 80 a hen's). */
  double open = 14;
  double tent = 0;
  double tip = 0.1;
  /** How far it bends down (over 0) or up along itself. */
  double droop = 0;
  Str kind = "tail";
  /** Rows of coverts over its root. */
  int coverts = 2;
  int fine = 1;
  /** How far apart the roots are (1.2 of `wide`). */
  Opt<double> root;
};
/** The tail: a fan of feathers on Tail1 and its Fan bones, which `fan()` in clips/bird.h opens. A train is the same with long feathers; sickles are `feather`s of their own along the Tail bones. */
void tailFan(Kit& k, const TailOptions& o);

struct CrestOptions {
  /** Where it grows: from the front of the crown to the nape, places on or in the head. */
  Pt from;
  Pt to;
  Of<double(double t)> len;
  double wide = 0;
  int n = 9;
  /** Which way the first and the last feather point, degrees: 0 ahead, 90 up, 180 back. A cockatoo's fan 50 to 150, a cardinal's peak 120 to 150, a heron's plumes 175 to 185. */
  V2 lean{70, 150};
  /** How far they stand out to the sides, degrees. */
  double spread = 8;
  double tip = 0.3;
  /** Bends down (over 0) or up and ahead on its way: a cockatoo's -0.25, a quail's 0.4. */
  double droop = 0;
  /** Only so wide until its end, where it is all of it: a crane's, a peacock's little crown (0.2). */
  Opt<double> stalk;
  Str kind = "crest";
  /** The bone that moves it (`Crest`, if there is one, or the head): the front of the crest follows it more than the back, so that `p.turn("Crest", -40)` opens it. */
  Str bone;
};
/** A crest in a row over the crown: a peak, a fan, a few long plumes (each half turned to a side, so that it reads from there as well as from the front). `globe` below is the round kind. Painted as `crest`. */
void crest(Kit& k, const CrestOptions& o);
/** A round crest: feathers from the crown out over the head on all sides, that leaves the face free. `at` its middle, `r` its size. */
struct GlobeOptions { double n = 110; Str bone; double face = 0.3; };
void globe(Kit& k, const Pt& at, double r, double wide, const GlobeOptions& o = {});

// ---- beak, legs, feet --------------------------------------------------------------------------------------------------------------------------
/** The looks a bird's own channels have; take them into the species' `channels`. The colours are its `colors` beak, legs, mouth … by name. */
const Rec<ChannelLook>& BIRD_CHANNELS();
struct BeakOptions {
  /** The middle of the line between its corners, on the middle line of the head. */
  V3 at{};
  double len = 0;
  /** Half its width at the root; how high it is over the line of the lips there, and how deep under it. */
  double wide = 0;
  double high = 0;
  double low = 0;
  /** How the upper beak runs out: 1 a cone, 0.5 full to near its end and then round (a parrot, a duck). */
  double full = 0.8;
  /** How far its end comes down over the lower one, in its own lengths (a hen 0.08, an eagle 0.35), and how far the whole of it bends down (a flamingo, a curlew) or up. */
  double hook = 0.06;
  double bend = 0;
  /** Wider towards the end: 0 no, 0.5 a duck, 2 a spoonbill. */
  double spoon = 0;
  /** How long the lower one is, and from where on the ends have a colour of their own (`beakTip`). */
  double lower = 0.9;
  double tip = 1;
  double nostril = 0.26;
};
/** The beak, shut as it stands (leave `jawOpen` out: `p.jaw(20)` opens it by 20 degrees): the upper half on the head, the lower on the Jaw, with a tongue. Give the skeleton's `beak` joint the place of its end. */
void beak(Kit& k, const BeakOptions& o);

struct LegOptions {
  /** Half widths [side, fore and aft] of the thigh in its feathers where it leaves the body, and of its lower end. */
  V2 thigh{};
  Opt<V2> drum;
  /** Half widths of the scaly leg and of a toe (0.85 of it). */
  double shank = 0;
  Opt<double> toe;
  /** How far down feathers go: 0 to the hock, 1 to the toes (a silkie, a snowy owl). */
  double boots = 0;
};
/** In `flesh`: both legs, from the thighs in their feathers (`thigh`) down the scaly leg (`shank`) to the toes (`toe`). */
void legs(Kit& k, const LegOptions& o);
/** In `parts`: a claw on every toe, `len` long; `hook` 0.3 is a hen's, 1 an eagle's. */
void claws(Kit& k, double len, double r, double hook = 0.35);
/** In `parts`: the skin between the front toes of a swimmer, `deep` of the way to their ends, in the channel `web`. */
void webs(Kit& k, double deep = 0.85, double thick = 0.004);

// ---- the paint ---------------------------------------------------------------------------------------------------------------------------------
/** Rows of feathers painted on the skin, for what has none of its own (a penguin, the head, a chick) and under those that have: [the dark rim of each, a number of its own 0 to 1, how far along it 0 to 1]. `lanes` is how many lie side by side from the back to the belly. */
V3 scallops(const Spot& p, double size, double lanes = 8, double seed = 0);
/** A scaly leg: broad plates across the front, small scales behind, a dark line between them. */
void scales(Spot& p, const RGB& skin, const RGB& line, double size = 0.018);

// ---- what is worn ------------------------------------------------------------------------------------------------------------------------------
/**
 * Last of all in `parts`: what is worn from now on is laid over the feathers and not under them (`thick` how high they
 * lie on the trunk and on the neck), and the places `usual()` cannot find on two legs: `girth` (round the trunk behind
 * the breast, under the wings) and `perch` (between its feet).
 */
void places(Kit& k, const V2& thick = {0.014, 0.014});
/** A point of an edge of cloth, and the bones that move it. */
using animals::Seam;
/**
 * Cloth that is the skin itself, `off` out from what lies on it, wherever `where` is over 0 (in reference units, about how
 * far inside its edge a place is): it bends as the body does. Returns its edges, each a closed line, for `hem`. Holes for
 * the wings are a matter of `where`, as those for the legs.
 */
List<List<Seam>> cloth(Kit& k, std::string_view channel, double off, const Fn<double(const Vec3& p, std::string_view part)>& where);
/** The feathers of the body lie down flat wherever `where` is over 0, so that none comes through the cloth. */
void press(Kit& k, const Fn<double(const Vec3& p, std::string_view part)>& where, const List<Str>& kinds = {"body", "fluff", "hackle", "saddle"});
/** A hem along an edge of `cloth`, evened out, `r` thick. */
void hem(Kit& k, std::string_view channel, const List<Seam>& line, const Girth& r);
/** A bow of ribbon standing out along `n`: two loops, two ends and a knot, `size` from its middle to a loop's end. */
void ribbon(Kit& k, std::string_view channel, const Vec3& at, const Vec3& n, double size, const Skin& skin, double ends = 0.9);

// ---- what two legs need that four do not -------------------------------------------------------------------------------------------------------
/** Where the chest is in a pose, before the ground has its say: the place and the turn of the bone the neck hangs on. */
struct ChestAt { Vec3 at; Quat q; Vec3 root; Quat rootQ; };
ChestAt chestOf(const APose& p, double L);
/** How the head is turned: degrees. `arch` is said to `neckTo` alone. */
struct Gaze { double up = 0, left = 0, tilt = 0; Opt<double> arch; };
/**
 * The head brought to a place by the neck, however long it is and whatever the trunk does: `to` is where the Head joint is
 * to be (reference units, the animal's own space: what is still in it is still over the ground), `look` how the head is
 * turned there against how it stands (degrees), `k` how much of all this. It takes the place of `p.neck` and `p.head`
 * said before it; what is said after adds to it. A neck that has more length than it needs lies in an S; `arch` 1 bends
 * it all downward (a grazing goose), -1 all backward (over the back). Left out, it goes by where the head looks.
 */
void neckTo(APose& p, double L, const Vec3& to, const Gaze& look = {}, double k = 1);
/** Where the Head joint is when the trunk stands as modelled, moved: up, ahead and to the left, in neck lengths. */
struct HeadMove { double up = 0, ahead = 0, left = 0; };
Vec3 headAt(const APose& p, const HeadMove& o = {});
double neckLength(const Skel& s);
/** The trunk tipped down (degrees) about the hips and let down (leg lengths), its weight kept over the feet. */
void bow(APose& p, double L, double down, double sink = 0);
struct BeakTo { double ahead = 0.8, left = 0, look = 0; };
/**
 * The end of the beak brought down to `over` leg lengths above the ground, `k` of the way, the beak pointing `pitch`
 * degrees down: the neck does what it can, and where it is too short the trunk is tipped forward on its hips and then
 * let down between the legs. `ahead` is how far before its neck it eats (0 to 1), `left` to which side (leg lengths).
 */
void beakTo(APose& p, double L, double k, double over = 0, double pitch = 62, const BeakTo& o = {});

}  // namespace fx::animals::birds
