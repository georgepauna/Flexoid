#pragma once
#include "clips/quadruped.h"
#include "kit.h"
#include "wear.h"

/** What the giraffe and the camel both wear. Each of them calls it before it registers itself; the second time it does nothing. */
namespace fx { void bring_animals_longnecks(); }

/**
 * What the giraffe and the camel have in common: a neck of six or seven bones and how it is laid along a line, legs all
 * knee, the way down onto the ground and up from it, and things to wear that suit a long neck.
 */
namespace fx::animals::longnecks {

/** Places of the head by its own line: to the side, off the brow, along to the lips; the face points `slope` degrees down as it stands. */
struct HeadFrame {
  V3 j{};
  double size = 1, s = 0, c = 1;
  V3 operator()(double x, double y, double z) const { return {j[0] + x * size, j[1] + (y * c - z * s) * size, j[2] + (y * s + z * c) * size}; }
  V3 operator()(const V3& p) const { return (*this)(p[0], p[1], p[2]); }
};
HeadFrame headFrame(const V3& j, double size, double slope);

struct Build {
  double legs = 1, trunk = 1, neck = 1, tail = 1, head = 1, wide = 1;
  /** How steeply the face points down, degrees. */
  double slope = 0;
  /** In the head's own measures. */
  V3 jaw{}, eye{};
  List<V3> ear;
  V3 lips{};
  List<V3> tongue;
};
struct Body {
  HeadFrame h;
  double hs = 1;
  double slope = 0;
  /** The end of the lips, as it stands; and the line of the left ear. */
  V3 lips{};
  List<V3> ear;
  /** How far ahead of the head's joint they are, along the face and in its own measures. */
  double face = 0;
  /** How steeply each bone of the neck goes up, degrees, and how long it is. */
  Doubles rest;
  Doubles long_;
  /** The lowest of the trunk at the breast and before the hind legs. */
  double breast = 0;
  double belly = 0;

  /** All of the neck. */
  double whole() const { double all = 0; for (double l : long_) all += l; return all; }
};
Body& bodyOf(const Skel& s);
/** The skeleton: the joints in other proportions, and what sits on the head put there by the line of the face. */
Skel longneck(const QuadJoints& J, const Build& o);
/** The trunk's underside measured, for lying on it. */
void measure(Kit& k);

/** What is kept for the paint by what the traits say, whichever they are; the last sixty. */
void keepBy(std::string_view id, const Traits& t, std::shared_ptr<const void> v);
std::shared_ptr<const void> keptBy(std::string_view id, const Traits& t);
/** What the paint has to know of the body it is on, kept by the traits it was built from: a coat is painted again without being built again. */
template <class T> const T& keep(std::string_view id, const Traits& t, T v) {
  auto one = std::make_shared<const T>(std::move(v));
  keepBy(id, t, one);
  t.kept.set<std::shared_ptr<const T>>(one);
  return *one;
}
/** Null if nothing was. */
template <class T> const T* recall(std::string_view id, const Traits& t) {
  return t.kept.get<std::shared_ptr<const T>>([&] { return std::static_pointer_cast<const T>(keptBy(id, t)); }).get();
}

// ---- cells over the skin -----------------------------------------------------------------------------------------------------------------------
struct Strewn { V3 p{}; double gap = 0; };
/** Places on the outside of the body's tubes, about `gap` apart, for patches and curls to grow round. (By the forms and not by the mesh: they stay where they are however fine it is built.) */
List<Strewn> strewn(Kit& k, const Fn<double(double x, double y, double z, std::string_view part)>& gap);
struct Cell { double d = 0, edge = 0, id = 0, x = 0, y = 0, z = 0, gap = 0; };
/** The skin parted into cells round chosen ones of the places given: the net on a giraffe, the curls of an alpaca. */
class Net {
  List<V3> at;
  Doubles gap;
  V3 lo{9, 9, 9};
  std::array<int, 3> n{1, 1, 1};
  double side = 0.05;
  List<List<int>> grid;

  void put(const V3& p, double gap);
  template <class F> void each(double x, double y, double z, F f) const;
  bool close(const V3& p, double gap) const;
  int nearest(double x, double y, double z) const;
 public:
  Net(const List<Strewn>& places, double seed, int even = 2);
  int size() const { return static_cast<int>(at.size()); }
  /** The cell a place is in: how far its middle is and the way there, and how far it is to the line between it and the next (units). */
  Opt<Cell> on(double x, double y, double z) const;
};

// ---- legs --------------------------------------------------------------------------------------------------------------------------------------
struct LegsOptions {
  double arm = 1, thigh = 1, thin = 1, knee = 1;
  double wool = 0;
  double to = 0.7;
  double foot = 1;
  double high = 0.13;
  Fn<void(const V3& b, const Str& bone)> pad;
};
/**
 * The four legs: `arm` and `thigh` how muscled they are at the top, `thin` how thick the dry part is, `knee` how far its
 * knobs stand out of it, `wool` how much fleece is on them (units), down to `to` (1: the knee and the hock); `high` how far up the shoulder they begin; `pad` draws the foot.
 */
void legs(Kit& k, const LegsOptions& o);
/** The tongue in the mouth along `pts`, tapered to its tip; `lap` puts it out. */
void tongue(Kit& k, const List<V3>& pts, const V2& r);

// ---- a long neck and where it goes ------------------------------------------------------------------------------------------------------------
/** Where a bone of the neck points: how steeply up and how far to its left, degrees; and turned about itself. */
struct Way { double up = 0, left = 0, tilt = 0; };
/**
 * The neck laid along a line, `k` of the way from how it is: for each of its bones where it points, by how far up the
 * neck it is (0 to 1), and last the head, as it is modelled turned up, left and tilted. In the world as the ground has
 * it, or (`own`) in the trunk's space, for one that lies on its side.
 */
void along(APose& p, double k, const Fn<Way(double f, int i)>& to, const Way& head, bool own = false);
/** The trunk turned up (or down) before by so many degrees about the hips, which stay where they are over the hind feet. */
void rear(APose& p, const ClipContext& a, double deg);
/** Where a joint of the trunk is once the pose is on it: [y, z], units (as seen from the side). */
YZ placed(const APose& p, const ClipContext& a, std::string_view name);
struct Reach {
  /** How high over the ground the lips are to be, leg lengths, and how far the head is turned up from how it is modelled, degrees. */
  double over = 0;
  double pitch = 0;
  /** The forehand let down by so many degrees at the least. */
  double bow = 0;
  /** How much steeper up the upper end of the neck goes than its root, degrees. */
  double curve = 0;
  /** The steepest down it hangs. */
  double steep = -88;
  double left = 0;
  double tilt = 0;
};
/**
 * The lips brought to a height over the ground, `k` of the way: the neck in one curve, and where it is too short the
 * forehand let down as far as it takes. Call it when the trunk is where it will be. Returns the degrees it went down.
 */
double reach(APose& p, const ClipContext& a, double k, const Reach& o);
/** The forelegs spread to where they are straight under shoulders that have come down: `l` and `r` of the way each, one ahead and the other back by `apart`. Between the two a foot is in the air. */
void straddle(APose& p, const ClipContext& a, double l, double r, double apart = 0.1, double much = 1);
/**
 * Down on its knees, and down altogether: `kl` and `kr` its left and right foreknee on the ground, `h` the hindquarters
 * down as well, with everything on the ground. Worked out from the bones, so the knees meet the ground on every breed.
 * `side` lays the hind legs over to its left; without it they are folded square under it.
 */
void couch(APose& p, const ClipContext& a, double kl, double kr, double h, double side = 0, double crouch = 0);
/** The jaw goes down, over to one side and grinds back across: `at` in rounds, `wide` how far over (degrees). */
void chew(APose& p, double at, double much = 1, double wide = 10);
struct Follow { double nod = 0, times = 2, at = 0, side = 0, lag = 0.12; };
/** A long neck swings after the body in every step: `nod` degrees up and down `times` a stride and `side` to the sides once, each bone a little later than the one below it. */
void follow(APose& p, double u, const Follow& o);
struct Carry { double up = 0, curve = 0, left = 0, head = 0, turn = 0, tilt = 0; };
/** The neck kept as it stands, or `up` from there and round to its `left` in a curve, whatever the trunk under it does. */
void carry(APose& p, const ClipContext& a, double k, const Carry& o = {});
/** The tongue put out, `k` of the way: `up` curls its end up (degrees), `side` to its left. */
void lap(APose& p, double k, double up = 0, double side = 0, double far = 1.5);

// ---- how they go about ------------------------------------------------------------------------------------------------------------------------
/** What is different between them in what they all do. */
struct Ways {
  /** The head at the ground: how far it is turned down (from how it is modelled), how far the forehand bows for it, how much steeper the neck is at its root than at its end, and one forefoot before the other. */
  struct Graze { double pitch = 0, bow = 0, curve = 0, apart = 0; } graze;
  /** How far the neck swings up and down, degrees: walking, pacing, cantering, galloping; and how far to the sides. */
  std::array<double, 4> nod{};
  double side = 0;
  /** Lying, its hind legs laid over to one side (1), or folded square under it (0). */
  double aside = 0;
  /** Whatever shakes as it goes: `at` in rounds of one stride, `much` 0 to 1. */
  Fn<void(APose& p, double at, double much)> shake;
};
struct Stoop { Opt<double> l, r; double left = 0; Opt<double> pitch; double tilt = 0; };
/** One foot after the other out to where the forelegs are straight again, as the forehand comes down; and back in. */
void stoop(APose& p, const ClipContext& a, const Ways& w, double k, double over, const Stoop& o = {});
OwnClips longClips(const Ways& w);
/** The neck of one that lies on its right side let down onto the ground, `k` of the way; `hop` degrees back up. */
void flop(APose& p, double k, double hop);

// ---- what they wear ---------------------------------------------------------------------------------------------------------------------------
/** A bunch of yarn under a knot, hanging along `dir`. */
void tassel(Kit& k, std::string_view yarn, std::string_view knot, const Vec3& p, double len, const Skin& skin, const Vec3& dir = {0, -1, 0});
/** A ball of cut wool. */
void pompon(Kit& k, const Str& yarn, const Vec3& p, double r, const Skin& skin);
/** A round bell with a slit in it, hung by its loop at `p`. */
void jingle(Kit& k, std::string_view metal, std::string_view dark, const Vec3& p, double r, const Skin& skin);
/** Threads hanging in a row along a line, two or three to a knot. */
void fringe(Kit& k, const Str& yarn, const List<Vec3>& line, double len, double gap, const SkinAt& skin, double out = 0);
/** A strap of its own through places on the skin. */
void band(Kit& k, std::string_view channel, const List<Vec3>& pts, double wide, double thick, const SkinAlong& skin, const Vec3& up = {0, 1, 0});
/** The middle of the neck from its root (0) to the head (1), and the way it goes there. */
class NeckLine {
  Curve c;
 public:
  explicit NeckLine(const Kit& k);
  struct At { Vec3 p, d; };
  At operator()(double f) const;
};
inline NeckLine neckLine(const Kit& k) { return NeckLine(k); }
/** The outline of the neck in many places, to lay things round it: a point `f` along it, `a` round it (0 the back of it, 0.5 the throat), `off` over the skin. */
class Sleeve {
  double from, to;
  int rows, cols;
  List<List<RingPoint>> R;
 public:
  Sleeve(Kit& k, double from, double to, int rows, int cols);
  RingPoint operator()(double f, double a, double off) const;
};
inline Sleeve sleeve(Kit& k, double from, double to, int rows = 18, int cols = 28) { return Sleeve(k, from, to, rows, cols); }
/** A flat thing of some thickness along a way that knows its own outside: `at(u, w)` where it lies at `u` along it and `w` (-1 to 1) across it. */
void ribbon(Kit& k, const Fn<Str(int i)>& channel, const Fn<RingPoint(double u, double w)>& at, int n, int piece, double thick, const SkinAt& skin);
/** A line that falls from `p`, lying on whatever is under it. */
List<RingPoint> fall(Kit& k, const Vec3& p, double len, int n, double off, const Vec3& way = {0, -1, 0});
struct PonchoOptions { double off = 0, thick = 0; Str cloth, hem; Fn<Skin(const Vec3& p)> skin; };
/** Cloth with a hole for the neck: laid from a ring round its root over whatever it meets, and straight down from there. `long_` is how far down it comes, by how far round it is (0 behind, 0.5 before). */
Sheet poncho(Kit& k, double f, const Fn<double(double a)>& long_, const PonchoOptions& o);
/** The long bone below the knee and the hock, on all four legs: where a thing goes round it, `f` from its upper end (0) to the fetlock (1). `only` "fore" or "hind". */
void shanks(Kit& k, const Fn<void(const Fn<List<RingPoint>(double f, int n, double off)>& at, const Skin& skin, int s, bool fore)>& fn, std::string_view only = "");
/** The top of the back at a place along it. */
Vec3 topAt(Kit& k, double z);
/** How far down a side a cloth over the back has to come to end at the height `y`, whatever hump it goes over first. (It asks the kit for as long as it is used.) */
Fn<double(double f, int side)> downTo(Kit& k, const Pts& line, const Of<double(double f)>& y);
/** No lock stands that has its root under cloth: its tip would come through, however flat the rest of it lies. */
void bed(Kit& k, const List<Vec3>& pts, double near);
/** `backLine` drawn straight from end to end: cloth is cut in planes across its line, and a line that climbs over a hump would fan them out. */
List<V3> evenLine(Kit& k, double from, double to, int n);
/** A place on a cloth (`cover`'s points) so far up from its hem. */
Vec3 above(const List<Vec3>& row, int s, double up);
/** Said once of an animal as it is built: hair makes way for cloth over its back, and a plain blanket hangs level over a hump instead of drawing its hem up with it. */
void bedded(Kit& k);
/** The outline of the back in the plane at `z`, from its top down one side to the height `y`, `off` over the skin; it hangs straight from its widest place. */
List<Vec3> side(Kit& k, double z, int s, double y, double off);
/** A girth with its buckle at the left. */
void girth(Kit& k, std::string_view strap, std::string_view metal, double z, double wide, double thick, double off);
/** A place along a giraffe's horn, from the skull (0) to its end (1). */
V3 hornAt(const Kit& k, double v);

namespace LOOKS {
inline ChannelLook cloth(const Str& color) { return {"cloth", color}; }
inline ChannelLook knit(const Str& color) { return {"knit", color}; }
inline ChannelLook braid(const Str& color) { return {"braid", color}; }
inline ChannelLook leather(const Str& color) { return {"leather", color}; }
inline ChannelLook metal(const Str& color) { return {"metal", color}; }
inline ChannelLook wood(const Str& color) { return {"straw", color}; }
}  // namespace LOOKS

}  // namespace fx::animals::longnecks
