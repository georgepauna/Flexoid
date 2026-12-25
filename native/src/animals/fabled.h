#pragma once
#include "clips/quadruped.h"
#include "kit.h"
#include "pose.h"

/**
 * What the beasts of old tales have in common: four legs and a pair of wings besides, of skin on long fingers or of
 * feathers, folded along the body on the ground; and the clips that go with that.
 *
 * - `beast(joints, more)` is `quadruped()` with a back of more bones, or with no forelegs. `wingBones(skel, plan)` hangs
 *   the wings on it: an arm of three bones and a fan of rays, each with the way it lies folded and the way it is opened.
 *   Where the wings are the forelegs too (`plan.walks`), the leg solver has the arm on the ground and `wings` in the air.
 * - `webbed` draws a wing of skin between the rays, `feathered` one of feathers on them.
 * - Clips: `wings(p, { spread, raise, … })` is the whole pose of them, `neckWay` and `limbs` set a neck and legs by
 *   where they point, `FLIGHT()` is the six clips in the air, `WINGED()` the plan's clips with what the wings do in them.
 */
namespace fx::animals::fabled {

// ---- the skeleton ------------------------------------------------------------------------------------------------------------------------------
struct BeastMore {
  /** Bones of the back between the root and the chest, and between the root and the loin, from the root outward. */
  List<YZ> front, back;
  /** Without forelegs: its wings are those. */
  bool noFore = false;
};
/** `quadruped()` for a longer back, or for two legs. The same names, with `Front1` … and `Back1` … between. */
Skel beast(const QuadJoints& q, const BeastMore& o = {});

/** One ray of a wing (a finger, the spur at the elbow, a row of feathers): the way each of its bones lies folded and points when the wing is stretched, and how long they are. */
struct Ray {
  /** Where it grows from: 0 the shoulder, 1 the elbow, 2 the wrist, 3 the end of the hand; 2.5 is half along that. */
  double from = 0;
  List<double> rest, open, len;
  /** How far out from the middle its joints and its end are (none: where it grows from). */
  List<double> x;
};
/** How a wing beats: degrees up and down from level, and how much it folds on its way up. */
struct WingBeat { double up = 46, down = 34, fold = 0.55; };
struct WingPlan {
  V3 shoulder{}, elbow{}, wrist{};
  /** The end of the hand, where there is one (a feathered wing; fingers grow from the wrist). */
  Opt<V3> tip;
  /** Stretched, seen from above, degrees: 0 straight out, 90 ahead, -90 back. */
  V3 open{};
  /** From the leading edge of the wing inward. */
  List<Ray> rays;
  /** The wing is a foreleg too, and stands on its wrist. */
  bool walks = false;
  WingBeat beat;
};
/** `kind`: 0 the arm, 1 the forearm and the hand, 2 a bone of a ray. */
struct WingBone { Str name; int up = -1; double rest = 0, open = 0; int kind = 0; };
struct WingRig {
  struct Line { List<Str> bones; List<Vec3> line; };
  WingPlan plan;
  List<WingBone> bones;
  List<Line> rays;
  WingBeat beat;
};
/** The wings of a skeleton, or null for a beast without. */
const WingRig* rigOf(const Skel& s);
/** Wings hung on the chest: WingArm, WingFore, WingHand, and for every ray `Ray1`, `Ray1b` … */
Skel wingBones(Skel s, const WingPlan& w, const Str& bone = "Chest");

// ---- the pose of a wing ------------------------------------------------------------------------------------------------------------------------
struct Wings {
  /** How far the arm and the rays are opened: 0 folded, 1 stretched. */
  double spread = 0;
  /** How far the wing is lifted off the side, degrees: 0 as it lies there, 90 straight out, 170 up over the back. */
  double raise = 0;
  /** The whole wing ahead (over 0) or back, degrees; its leading edge down. */
  double sweep = 0;
  double pitch = 0;
  /** The hand and the rays drawn in again on a wing that is spread (0 to 1), as on the way up. */
  double fold = 0;
  /** The end of the wing bent up (over 0) or down against its root, degrees. */
  double bend = 0;
};
/** Both wings, or one `side` ('L', 'R'): say it once a frame, it is the whole pose of them. A beast without wings does nothing. */
APose& wings(APose& p, const Wings& o, char side = 0);
/** One beat at `u` (0 to 1): down slowly and spread, up quickly with the hand drawn in, the ends always late. Lifted `mid` degrees in its middle (90 is level). */
Wings beat(const WingBeat& b, double u, double much = 1, double mid = 94);
/** One pose of the wings on the way into another. */
Wings between(const Wings& a, const Wings& b, double k);
inline constexpr Wings OPEN{.spread = 1, .raise = 96, .pitch = 3, .bend = 8};
/** Raised over its back and spread, to look as big as it can. */
inline constexpr Wings SHOWN{.spread = 1, .raise = 132, .sweep = -4, .pitch = -16, .bend = 10};

// ---- a neck and legs by where they point -------------------------------------------------------------------------------------------------------
struct NeckWay { double left = 0, look = 0, turn = 0, tilt = 0, bow = 0; bool neck = false; };
/** The neck from its root to the head, `k` of the way to where it is asked: each bone points so many degrees over level, from `low` at the shoulders to `high` at the head (however the trunk is tipped: say that first). `left` bends it round, `look` is where the head points then (up, left), `tilt` its left ear down. `neck`: the neck alone, for what turns the head by itself (`APose.muzzle`). */
APose& neckWay(APose& p, double k, double low, double high, const NeckWay& o = {});
/** Its muzzle to the ground, `k` of the way: the whole length of the neck let down ahead, so that `APose.muzzle` has little left to bend. */
void reach(APose& p, double k);
/** Legs off the ground set by where their bones point, `k` of the way, however the trunk is tipped: degrees for each bone down to the foot, 0 down, 90 ahead, -90 back. */
APose& limbs(APose& p, std::string_view id, double k, const List<double>& to, double splay = 0);
/** How high over the ground the clips in the air are flown, in leg lengths: high enough for a stroke of the wings. */
inline constexpr double HIGH = 1.1;
struct Aloft { double up = 0, bank = 0, hang = 0, swing = 0, high = HIGH; Opt<double> fore; };
/** In the air, `k` of the way there from standing: lifted, the trunk tipped `up`, leaning over by `bank` to its left, the legs drawn up under it (`hang` 1: hanging); the forelegs `fore` of the way. */
void aloft(APose& p, double k, const Aloft& o = {});
/** Is it one without wings, that swims through the air as an eel through water? */
inline bool wingless(const APose& p) { return !rigOf(p.skel); }
/** Its whole long body in waves from the head back to the end of the tail, `at` in rounds: up and down (`much` degrees), and from side to side. */
void swims(APose& p, double at, double much, double side = 0);

// ---- the clips in the air ----------------------------------------------------------------------------------------------------------------------
inline AnimalClip clip(const Str& label, const ClipKind& kind, const ClipLength& length, bool loop, ClipFn fn, const ClipMore& more = {}) { return clipOf(label, kind, length, loop, std::move(fn), more); }
/** How this kind holds its neck in the air: `neckWay`'s two angles and where the head looks. */
struct Airs { double low = 24, high = 14, look = -4; };
/** How long one beat of its wings is, seconds as `fn` counts them. */
inline constexpr double BEAT = 0.95;
/** The six clips in the air, for whatever hangs on `beast` with or without wings. */
const Clips& FLIGHT();

// ---- the plan's clips with wings in them -------------------------------------------------------------------------------------------------------
/** A clip with something laid over it. */
AnimalClip upon(const AnimalClip& c, ClipFn fn, const ClipMore& more = {});
/** Two-legged and up on them, `k` of the way, for whatever opens the wings it stands on. */
void stood(APose& p, double k);
/** What its legs do as it lies (`p.lie` of the way), after `lie`: one with short ones, whose shoulders are on the ground themselves, has them flat beside it, any other its elbows out. */
void folded(APose& p, double k);
inline void folded(APose& p) { folded(p, p.lie); }
/** Dead: down on its breast, over on one shoulder, a wing flung out, the neck along the ground. `k` of the way. */
void fallen(APose& p, const ClipContext& a, double k, double late);
inline void fallen(APose& p, const ClipContext& a, double k) { fallen(p, a, k, k); }
/** Asleep, rolled up: the neck round by its left and laid along its own flank, the tail brought round to meet it, a wing over it. */
void curled(APose& p, const ClipContext& a, double k, double breath = 0);
/** The plan's clips as a beast with wings does them. */
const Clips& WINGED();
/** 1 for one with a short neck and a big head, 0 for a grown one. */
double small(const ClipContext& a);
/** What any of them has to show, on the ground and to a rider. */
const Clips& SHOWS();

// ---- a wing of skin ----------------------------------------------------------------------------------------------------------------------------
/** What is drawn of a wing is told to the paint as a feather is (`barb` in birds.h): its kind, and three numbers of a vertex. */
void tagged(Kit& k, std::string_view kind, int from, const Fn<V3(int n)>& at);
struct WebOptions {
  /** Where it joins the body, from the shoulder back: places near the flank, on the left. */
  List<V3> flank;
  /** Half as thick as a finger is at its root, and at its end. */
  V2 bone{};
  /** How far the edge is cut in between two fingers (share of their length), how far the skin sinks in between them. */
  double scallop = 0.16;
  double sag = 0.02;
  /** Rents in the edge, 0 to 1, and which. */
  double torn = 0;
  double seed = 1;
  /** Claws: at the bend of the wing, and at the ends of the fingers. */
  double thumb = 1;
  double nails = 0;
  /** How far down the skin of the arm's panel a rib of its own shows. */
  double veins = 1;
};
/**
 * Both wings of skin, as they lie folded: panels from ray to ray with the fingers as ridges between them, veins that
 * branch off the fingers, and rents. Painted as `web` (`i` which panel, from the body out; `v` from the arm to the edge,
 * `u` from -1 to 1 across the panel), `webIn` the same on its under side, `vein`, and `finger`.
 */
void webbed(Kit& k, const WebOptions& o);

// ---- plates, leaves, spades --------------------------------------------------------------------------------------------------------------------
struct BladeOptions {
  double wide = 0, thick = 0;
  /** How wide it is (0 to 1) at each place along it, to one side and the other. */
  Fn<Two(double f)> shape;
  /** How far the whole goes aside there. */
  Fn<double(double f)> sway;
  Pt bend;
  int n = 7;
  SkinAt skin = Skin{};
};
/** A flat piece with an edge, solid as a lens is: from `root` along `d` (as long as it is), `across` the way it is wide. */
void blade(Sink& sink, const Vec3& root, const Vec3& d, const Vec3& across, const BladeOptions& o);

// ---- a wing of feathers ------------------------------------------------------------------------------------------------------------------------
struct PlumeOptions {
  /** How long the feathers are at the five rays, from the shoulder (the last ray) to the end of the hand (the first). */
  std::array<double, 5> long_{};
  double wide = 0;
  int primaries = 10, secondaries = 11, tertials = 4;
  /** The ends of the hand's feathers: 0 round, 1 pointed; and from where on they are fingers. */
  double tip = 0.25;
  Opt<double> notch;
  /** Half as thick as the arm is. */
  double thick = 0.024;
  double camber = 0.07;
};
/**
 * Both feathered wings, folded: the long feathers between the five rays, rows of shorter ones over their roots and under
 * them, and small ones over the arm. Painted by `barb`: `primary`, `secondary`, `tertial`, `covert` (rows: `i` along
 * the wing, 0 the shoulder, 1 the end), `under`, `lesser`, and `arm`.
 */
void feathered(Kit& k, const PlumeOptions& o);

// ---- what is worn ------------------------------------------------------------------------------------------------------------------------------
/** A closed cord: a rim, a hoop, a link. */
void hoop(Kit& k, std::string_view channel, const List<Vec3>& pts, const Girth& r, const SkinAlong& skin, int cols = 6, const Vec3& up = {0, 1, 0});
/** A round frame in the plane of a matrix from `facing`. (It hides the number's `round` from whoever is `using namespace fabled`: that is `fx::round`.) */
List<Vec3> round(const Mat4& m, double r, double tall = 1, int n = 14, double z = 0);
/** A point of a ring by how far round it is, 0 the top, 0.25 the animal's left side. */
RingPoint ringAt(const List<RingPoint>& r, double f);
struct GemOptions { Str set = "gold", stone = "gem"; double tall = 1; };
/** A stone in its setting, on a point of a strap or a plate. */
void gem(Kit& k, const RingPoint& at, double r, const Skin& skin, const GemOptions& o = {});
void stud(Kit& k, std::string_view channel, const RingPoint& at, double r, const Skin& skin);
struct TailPlace { Vec3 p, d; Skin skin; List<RingPoint> ring; double r = 0; };
/** Where something is on the tail, `f` of its length from the root: its middle, the way it goes, and its own outline there, not the thighs'. */
TailPlace tailAt(Kit& k, double f, int n = 20, double off = 0);
struct LameOptions {
  double wide = 0, thick = 0, arc = 0, off = 0.004, lift = 0;
  Str rim;
  double peak = 0;
  bool limbs = false;
  Fn<Skin(const Vec3& p)> skin;
};
/** A plate bent over the body: a piece of its outline, `arc` degrees to each side of the top, `wide` along it, its hind edge lifted over what comes next; a rim round it. Returns its middle row. */
List<RingPoint> lame(Kit& k, std::string_view channel, const Pt& centre, const Pt& normal, const LameOptions& o);
/** Where a ray starts, inside the body, and which way it goes. */
struct Sight { Vec3 from, dir; };
struct LaidOptions {
  Fn<Skin(const Vec3& p)> skin;
  Str hem;
  Opt<double> hemWide;
  bool trunk = false;
  double far = 0.8;
  Opt<double> floor;
};
/** What lies on the skin, a sheet with thick edges: at `a` and `b` (0 to 1) the ray from inside that finds the place (`ray`) and how high over the skin it is (`lift`). A `hem` round it, or nothing at an edge that is let in under something; its edges go down to `floor` over the skin, where it is as high as a seat. Returns its upper side. */
List<List<RingPoint>> laid(Kit& k, std::string_view channel, int na, int nb, const Fn<Sight(double a, double b)>& ray, const Fn<double(double a, double b)>& lift, double thick, const LaidOptions& o = {});
struct Seat { Vec3 c, ax, up; double r = 0; Vec3 top; };
/** Where a rider sits, before the wings: a point inside the shoulders, the way the back goes there, up from it, and how wide it is. `k.anchors["seat"]` of a species that has a better one. */
Seat seat(const Kit& k);
/** What holds a thing that lies on the breast: a strap from each of its upper corners (left, right) over the withers, a girth, and one on each side back to that. `c`: a point inside the breast. */
void slung(Kit& k, std::string_view strap, std::string_view metal, const Vec3& c, const std::array<RingPoint, 2>& top, const Fn<Skin(const Vec3& p)>& skin, double low = -40);

}  // namespace fx::animals::fabled
