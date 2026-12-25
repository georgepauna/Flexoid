#pragma once
#include "../kit.h"

// What the things in this folder are measured and drawn with. None of it knows a species: a place is found on the body as it stands.
//
// The folder has a namespace of its own, since its `Spot` is not the paint's (`animals::Spot`) and its `round` goes round a neck: a number is
// rounded by `fx::round` here. Whatever asks the flesh (`hit`, `onto`, `at`, a skin that is worked out, a strap) leaves a trace in it, so
// those are called one after the other in the order of the TypeScript.

namespace fx::animals::wardrobe {

/** The way square to `n` that lies nearest to `d`. */
Vec3 square(const Vec3& d, const Vec3& n);

struct SpotLathe { int cols = 26; Opt<V2> arc; Fn<void(Vec3& p, double a, int i)> warp; bool flip = false; };
struct SpotBall { int rows = 8; int cols = 12; Fn<void(Vec3& p)> warp; double x = 0, y = 0, z = 0; };
/** `n`: how many points a `hoop` has. */
struct SpotLine { bool closed = false; int cols = 7; Vec3 up{0, 1, 0}; int n = 32; };
struct SpotTurn { double x = 0, y = 0, z = 0; Opt<V3> to; double size = 1; };

/** A place to build on: `m` stands a thing on it that is made round the origin (+Y out of it, +Z ahead), measured in `r`. */
class Spot {
  mutable Doubles heights;
 public:
  Kit& k;
  Mat4 m;
  double r;
  SkinAt skin;
  double dome;

  Spot(Kit& k, const Mat4& m, double r, SkinAt skin, double dome = 0) : k(k), m(m), r(r), skin(std::move(skin)), dome(dome) {}
  Vec3 at(double x, double y, double z) const { return Vec3(x, y, z).applyMatrix4(m); }
  Vec3 at(const V3& p) const { return Vec3(p).applyMatrix4(m); }
  Vec3 way(double x, double y, double z) const { return Vec3(x, y, z).transformDirection(m); }
  /** For a brim: how high the head comes up at a place beside the hat, so that a brim that is warped by `max(y, over(x, z))` lies on it and is not cut by it. */
  double over(double x, double z) const;
  /** The same place turned, shifted or resized (degrees; x tips it forward, z over to its right). */
  Spot turn(const SpotTurn& o) const;
  /** Turned on a lathe: `profile` of [radius, height] from the top down its outside and up its inside. */
  void lathe(std::string_view channel, const List<V2>& profile, const SpotLathe& o = {}) const;
  void ball(std::string_view channel, const V3& at, const Radius& r, const SpotBall& o = {}) const;
  /** A cord through points of the place, `w` thick in its own measure. */
  void cord(std::string_view channel, const List<V3>& pts, const Of<Girth(double f)>& w, const SpotLine& o = {}) const;
  void line(std::string_view channel, const List<Vec3>& pts, const Of<Girth(double f)>& w, const SpotLine& o = {}) const;
  /** A closed cord round it: [radius, height] by the turn, 0 ahead, a quarter of a turn (`a` in radians) its left. */
  void hoop(std::string_view channel, const Fn<V2(double a)>& at, const Of<Girth(double f)>& w, const SpotLine& o = {}) const;
};

struct HatOptions { double size = 1, x = 0, z = 0; bool bare = false; };
/** The hat's place (`Kit::crown`): one unit is the inside of its brow band, 0 the height of the band; `dome` how high the skull comes up in it. The hair under it is pressed. */
Spot hat(Kit& k, const HatOptions& o = {});

struct Eye { Vec3 p; double r = 0; Vec3 n; Str bone; Skin skin{}; };
/** The left eye: its middle, how big, the way it looks, and the bone it sits in. The biggest, on an animal with more than two. */
Eye eye(Kit& k);
inline Vec3 mirror(const Vec3& p) { return {-p.x, p.y, p.z}; }

struct Neck {
  Vec3 p;
  double r = 0;
  Vec3 d;
  List<RingPoint> ring;
  Fn<Skin(const Vec3& p)> skin;
  /** Which of the ring is in front, and which way round is the left. */
  double front = 0;
  int way = 1;
  /** Round from the front by the left, 0 to 1. */
  RingPoint at(double turn) const;
};
/** Round the neck: the points of a band that has been laid there, and which of them is in front (under a neck that goes ahead, before one that stands up). */
Neck round(Kit& k, List<RingPoint> ring, const Anchor& a);
inline Neck round(Kit& k, List<RingPoint> ring) { return round(k, std::move(ring), k.collar()); }

struct Back { Vec3 p, n, along; double r = 0; Vec3 c; Skin skin{}; Str bone; };
/**
 * A place in the middle of the back, `f` of the way from the hips (0) to the shoulders (1), whichever way the trunk
 * stands: over it on four legs, behind it on a penguin. `n` out of it, `along` to the head, `r` half the trunk's width.
 */
Back back(Kit& k, double f = 0.6);
/** The middle of a level trunk by how far along it (`z`): for what is laid over the ribs at an angle. */
Fn<Vec3(double z)> core(Kit& k);
/** A place on the ribs: `a` radians round from the top by the left, `off` out from the skin. */
Vec3 onRibs(Kit& k, const Vec3& c, double a, double off);
/** A `Spot` on the back, `r` its unit: +Y out of it, +Z to the head. */
Spot onBack(Kit& k, const Back& b, double r, double off = 0);
/** A `Spot` at a place of the skin, by the way out of it and the way that is up in it. */
Spot facing(Kit& k, const Vec3& p, const Vec3& n, const Vec3& up, double r, const SkinOpt& skin = {});

// ---- small things ----------------------------------------------------------------------------------------------------------------------------

struct BowOptions { double ends = 0.8; Str knot; Str edge; double wide = 1; };
/** A bow at a place that faces `n`, `up` the way its knot stands: two loops with the folds that run out of the knot, `ends` as long as its loops (0 none). */
void bow(Kit& k, std::string_view channel, const Vec3& at, const Vec3& n, const Vec3& up, double size, const SkinAt& skin, const BowOptions& o = {});
struct DaisyOptions { int petals = 9; double wide = 0.2, cup = 14, turn = 0; };
/** An open flower that faces `n`: `petals` round a middle that stands out. */
void daisy(Kit& k, std::string_view petal, std::string_view middle, const Vec3& at, const Vec3& n, double size, const SkinAt& skin, const DaisyOptions& o = {});
/** A rose: cups of petals one in the other, each turned against the last. */
void rose(Kit& k, std::string_view petal, const Vec3& at, const Vec3& n, double size, const SkinAt& skin, double turn = 0);
/** A pointed leaf that lies out from a place. */
void leaf(Kit& k, std::string_view channel, const Vec3& at, const Vec3& dir, const Vec3& n, double len, const SkinAt& skin);
/** A round bell with its slit, hanging from a place. */
void jingle(Kit& k, std::string_view channel, const Vec3& at, double r, const SkinAt& skin, std::string_view dark, const Vec3& down = {0, -1, 0});
/** How much of a thing that hangs `need` down from a place has room there over the ground (0 to 1): a low animal wears it shorter. */
inline double room(const Kit& k, const Vec3& p, double need) { return k.skel.afloat ? 1 : clamp((p.y - 0.008) / need, 0, 1); }
/** A ball of wool ends. */
void pompon(const Spot& s, std::string_view channel, const V3& at, double r, int n = 46);
/** Fur along a rim: short thick locks out of a rolled edge. */
void furred(Kit& k, std::string_view channel, const List<Vec3>& pts, const List<Vec3>& ways, double w, const Fn<Skin(int i)>& skin);
/** A spring: a cord wound round a line. */
List<Vec3> coil(const Vec3& a, const Vec3& b, double r, int turns, const Vec3& up);

}  // namespace fx::animals::wardrobe
