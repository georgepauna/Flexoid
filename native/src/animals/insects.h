#pragma once
#include "clips/crawler.h"
#include "kit.h"

/**
 * What `bee`, `butterfly`, `ant` and `dragonfly` have in common, over the plan of crawlers.h:
 *
 * - `WingForm`: a wing with an outline of its own (front edge, back edge, outer edge) and a design on it. A design is a list of
 *   `WingLayer`s, each a colour and a function that is under 0 where that colour is: the mesh is cut along the line where it
 *   is 0, so borders, cells and eyespots have edges as sharp as a pen's on few triangles. The coat is asked for them as
 *   `on` "w:<colour>" (or "w:<colour>@0.8", darker): `wingTint` in `paint` answers. A layer with a `sink` is of that
 *   channel (glass). `venation` lays the veins from the middle cell to the edge and knows the cells between them.
 * - `tuft`, `grooves`, `spiral`: fur in chunky locks, the rings of a hind body, a tongue rolled up.
 * - `over`: the plan's clips with something said first (how this one holds its wings); `roam`: about the place on its own feet.
 * - `hoop`, `basis`, `frame`, `clasp`, `ribbon`, `tie`, `daisy`, `hood`: for what is worn.
 *
 * (`WingSpot` is a word of crawlers.h as well, and `Way` one of clips/crawler.h: a species says `insects::WingSpot`, `insects::Way`.)
 */
namespace fx::animals::insects {

/** (beside the `either` of places on a wing below) */
using fx::either;

// ---- wings -------------------------------------------------------------------------------------------------------------------------------------
struct WingPlan {
  /** Where the left one hangs, the way along it and the way ahead across it. */
  V3 root{};
  V3 along{};
  V3 ahead{};
  /** Its edges, [along, ahead] in units: the front one and the back one from the root out, the outer one from the back corner to the front one. */
  List<YZ> front;
  List<YZ> back;
  List<YZ> end;
  /** The outer edge scalloped: how many bays, and how deep. */
  Opt<V2> bays;
  /** How far it is bowed up, and how many folds run along it and how deep. */
  double camber = 0;
  Opt<V2> folds;
};
/** A place on a wing: `s` 0 the back edge to 1 the front, `v` 0 the root to 1 the outer edge; `x` along, `y` ahead in units; how far it is from the outer edge, and from the front and the back one. */
struct WingSpot { double s = 0, v = 0, x = 0, y = 0, rim = 0, fore = 0, aft = 0; };
/** Something drawn on a wing: under 0 where it is, over 0 where it is not, about as far as that is in units. */
using WingMark = Fn<double(const WingSpot& q)>;
struct WingLayer {
  /** The colour, by the species' name for it; "" cuts it away. */
  Str on;
  WingMark f;
  /** Darker (under 1) or lighter; 0: as it is. */
  double tone = 0;
  /** 1 the upper side alone, -1 the under side alone, 0 both. */
  int face = 0;
  /** A channel of its own in place of the coat's paint: glass. */
  Str sink;
};
struct WingDraw {
  Str bone;
  Str tip;
  double fold = 0.5;
  Str ground;
  Str glass;
  List<WingLayer> layers;
  double size = 0.0145;
  List<List<YZ>> veins;
  Str vein;
  V2 r{0.0032, 0.0032};
  Opt<double> edge;
  List<List<YZ>> net;
  double netWide = 0.0025;
};
class WingForm {
 public:
  WingPlan plan;
  explicit WingForm(WingPlan plan);
  /** Its upward normal, the left one's. */
  const Vec3& up() const { return n; }
  V2 flat(double s, double v) const;
  /** That place in space, on the left one, `lift` over it. */
  Vec3 at(double s, double v, double lift = 0) const;
  WingSpot spot(double s, double v) const;
  /** How near a place is to a line on the wing, given by [s, v]. */
  WingMark from(const List<YZ>& line) const;
  /** Bones along it: all of it on `bone`, or from `fold` on on `tip`. */
  struct Skins { std::array<Skin, 25> of; const Skin& operator()(double v) const { return of[static_cast<int>(round(clamp(v, 0, 1) * 24))]; } };
  Skins skin(const Kit& k, const Str& side, const Str& bone, const Str& tip = "", double fold = 0.5) const;
  /**
   * Both of the pair, with their design. `ground` is the colour under all layers (or `glass`: a channel); `size` the side of
   * a mesh cell. `veins` are lines of [s, v] raised on it as cords `r` [thick, half wide].
   */
  void draw(Kit& k, const WingDraw& o) const;

 private:
  List<Vec3> f, b, e;
  Vec3 a, c, n, o;
  static Vec3 look(const List<Vec3>& l, double t);
  void fill(Kit& k, const Str& sink, const Str& name, const List<List<V2>>& polys, int face, int g, const Skins& skin) const;
  /** A flat line on it, two triangles a piece: the net of a dragonfly's wing. */
  void strip(Sink& s, const List<YZ>& line, double w, int g, const Skins& skin) const;
};

struct Venation {
  List<List<YZ>> lines;
  /** The `k`th cell at the outer edge (0 the hindmost): where its middle is at `v`, and how wide it is there against the whole wing. */
  struct Mid { double s = 0, w = 0; };
  Fn<Mid(int k, double v)> mid;
  int cells = 0;
};
struct WingCell { double lo = 0, hi = 0, to = 0; };
/** Veins as an insect's run: a long cell in the middle from the root to `to`, between `lo` and `hi` (in `s`), and from it one to each of `ends` on the outer edge. */
Venation venation(const Doubles& ends, const WingCell& cell);
struct WingTint { std::string_view name; double tone = 1; };
/** The colour of a wing's layer (`on` "w:…"), or nothing where it is something else. (The name is a piece of `on`.) */
Opt<WingTint> wingTint(std::string_view on);
/** Round (or oval: [along, ahead], turned by degrees) about a place of the wing. */
WingMark disc(const WingForm& w, double s, double v, const Two& r, double turn = 0);
WingMark allOf(List<WingMark> f);
WingMark anyOf(List<WingMark> f);
template <class... F> WingMark both(F&&... f) { return allOf({WingMark(std::forward<F>(f))...}); }
template <class... F> requires(!std::is_arithmetic_v<std::decay_t<F>> && ...) WingMark either(F&&... f) { return anyOf({WingMark(std::forward<F>(f))...}); }
inline WingMark not_(WingMark f) { return [f = std::move(f)](const WingSpot& q) { return -f(q); }; }

// ---- the body ----------------------------------------------------------------------------------------------------------------------------------
struct TuftOptions { double len = 0, wide = 0, gap = 0, rise = 0.42, droop = 0.08, seed = 0; Fn<Vec3(const Vec3& p, const Vec3& n)> way; };
/** Fur in chunky locks where `where` says, lying the way the body goes and standing `rise` out of it. */
void tuft(Kit& k, const Fn<double(const ShagAt& p)>& where, const TuftOptions& o);
struct Groove { double y = 0, z = 0, w = 0, up = 0, down = 0, lean = 0; };
/** The rings of a hind body: a groove round it at each place [y, z] with its half widths [side, up, down]. */
void grooves(Kit& k, std::string_view part, const List<Groove>& at, double wide, double deep);
struct Spiral { List<V3> pts, joints; };
/** A tongue rolled up under the head: points of a spiral of `turns` that begins at `from` and goes down and in; and the joints of `n` bones along it. */
Spiral spiral(const V3& from, double r, double turns, int n);
/** Along a line of points, by how far along it: the weights of `bones`, evenly spread over it. */
Fn<Skin(double f)> along(const Kit& k, const List<Str>& bones);

// ---- clips -------------------------------------------------------------------------------------------------------------------------------------
inline AnimalClip clip(const Str& label, const ClipKind& kind, const ClipLength& length, bool loop, ClipFn fn, const ClipMore& more = {}) { return clipOf(label, kind, length, loop, std::move(fn), more); }
/** What is said before a clip: `say(p, t, u, a, name)`. */
using Saying = Fn<void(APose& p, double t, double u, const ClipContext& a, const Str& name)>;
/** The plan's clips (or others) with something said before each. */
OwnClips over(const Saying& say, const OwnClips& from);
OwnClips over(const Saying& say);
/** `show` for what stands on the ground (a flower, a leaf) on a bone of `Tow`: said after the body has been let down or raised, so that its foot is where the ground is. */
void plant(APose& p, const ClipContext& a, std::string_view bone, double big);
struct Way { double x = 0, z = 0, left = 0; };
struct RoamOptions {
  double time = 1;
  double down = 0.6;
  double lift = 0.4;
  Named<double> beats{{"L1", 0}, {"R2", 0.03}, {"L3", 0.05}, {"R1", 0.5}, {"L2", 0.53}, {"R3", 0.55}};
};
/**
 * On its way along `path` (from where it stands: `x`, `z` in leg lengths, `left` in degrees) in the clip itself, at `t` seconds:
 * a dance, a march round a thing. Each foot stays where it was put while the body goes on, `time` seconds a stride. The path has to answer for
 * times a little before 0 and after the end, and to come back to itself in a loop whose length is a number of strides.
 */
void roam(APose& p, const ClipContext& a, double t, const Fn<Way(double t)>& path, const RoamOptions& o);

// ---- for what is worn --------------------------------------------------------------------------------------------------------------------------
inline Mat4 basis(const Vec3& x, const Vec3& y, const Vec3& z, const Vec3& at) { return Mat4().makeBasis(x, y, z).setPosition(at); }
template <class F> List<Vec3> hoop(int n, F f) { return filled(n, [&](int i) { return Vec3(f((double(i) / n) * TAU)); }); }
/** Axes that stand on a place: `P(x, y, z)` a point `r` big from it, `d` a direction, `m` the matrix, `s` its bone. */
struct Frame {
  struct Point { Mat4 m; double r = 1; Vec3 operator()(double x, double y, double z) const { return Vec3(x * r, y * r, z * r).applyMatrix4(m); } } P;
  struct Direction { Mat4 m; Vec3 operator()(double x, double y, double z) const { return Vec3(x, y, z).transformDirection(m); } } d;
  Mat4 m;
  Skin s{};
  double r = 1;
};
struct FrameOptions { double up = 0, ahead = 0, tilt = 0; };
Frame frame(const Kit& k, std::string_view name, double r, const FrameOptions& o = {});
/** A buckle on a strap, where one of its points is: a frame, and its tongue. `way` the strap goes. */
void clasp(Kit& k, std::string_view channel, const RingPoint& at, double w, const Vec3& way, const Skin& skin);
struct RibbonOptions { Opt<double> thick; Str other; int n = 7; double fringe = 0; };
/** A ribbon through points, `w` half as wide as it is (or along it), its face towards `up`; with `other`, in `n` pieces of two channels in turn. */
void ribbon(Kit& k, std::string_view channel, const Pts& pts, const Of<double(double f)>& w, const Vec3& up, const SkinAt& skin, const RibbonOptions& o = {});
struct TieOptions { Vec3 x; Vec3 out; double w = 0; Skin skin{}; double high = 0.42; double tails = 0; double droop = 0.12; };
/** A bow: two loops and a knot, `w` half as wide as all of it, across `x` and facing `out`; with `tails` that long hanging down. */
void tie(Kit& k, std::string_view channel, std::string_view knot, const Vec3& at, const TieOptions& o);
/** The skin of a head from a point in it, by the way there: `az` degrees round (0 ahead, 90 its left), `polar` down from `up`, `off` out from it. */
class Skull {
  const Kit* k;
  Vec3 c, x, y, z;
  double far;
 public:
  Skull(const Kit& k, const Pt& from, const Pt& up, double far);
  RingPoint operator()(double az, double polar, double off = 0) const;
};
inline Skull skull(const Kit& k, const Pt& from, const Pt& up = {0, 1, 0}, double far = 9) { return Skull(k, from, up, far); }
struct LensChannels { Str rim, seal, glass; };
/** One glass of a pair of goggles: a thick rim, a rubber seal behind it, a bowed glass. */
void lens(Kit& k, const LensChannels& ch, const Vec3& at, const Vec3& out, double r, const Skin& skin);
/** A small flower to put on things: `up` the way it faces. */
void daisy(Kit& k, std::string_view petal, std::string_view heart, const Vec3& at, const Vec3& up, double r, const Skin& skin, int n = 7);
struct HoodOptions {
  Str bone;
  V3 from{};
  V3 up{0, 1, 0};
  Fn<double(double a)> reach;
  double off = 0;
  double thick = 0;
  double far = 9;
  Str rim;
  Opt<double> rimR;
  Fn<double(double f)> rise;
  int rows = 14;
  int cols = 30;
};
/** What is pulled over a head: leather, cloth, a shell, from the crown (along `up`, from `from` inside the head) down to `reach` degrees (all round: 0 ahead, 90 its left), `off` over the skin and `thick`; `rise` lifts the crown of it. Gives back its rim. */
List<RingPoint> hood(Kit& k, std::string_view channel, const HoodOptions& o);

// ---- more parts --------------------------------------------------------------------------------------------------------------------------------
struct PlumeOptions { double n = 13; double wide = 0.8; };
/** Feelers like feathers: a shaft on the Feeler bones and a comb of fine teeth on both sides of it, longest in the middle. */
void plume(Kit& k, std::string_view channel, const List<V3>& pts, double r, double len, const PlumeOptions& o = {});
/** A flower on a stem, modelled `big` times too small on the bone `bone` (`show(p, bone, big)` makes it): the middle of its head at `at`. Channels `petal`, `heart`, `stem`. */
void bloom(Kit& k, std::string_view bone, double big, const V3& at, double r, int petals = 11, double tilt = 22);

}  // namespace fx::animals::insects
