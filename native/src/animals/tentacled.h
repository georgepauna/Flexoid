#pragma once
#include <deque>
#include "kit.h"
#include "types.h"

// (the bodies of the flesh, the parts and what is worn are in `tentacled_build.cpp`; those of the skeleton, the arms and a
// moment of a clip in `tentacled.cpp`)

/**
 * What everything is made of whose body is a middle with arms round it: an octopus and its kin, a jellyfish, a starfish.
 *
 *   skeleton: [](const Traits& t) { TentStyle q = STANDING(); q.low = 0.12; …
 *                                   Skel s = tentacled::tentacled({.body = {0, 0.27, 0}, .style = q});
 *                                   s.bone("Head", "Body", …); arm(s, {.way = 45, .line = spoke(45, {{0.07, 0.2}, {0.2, 0.2}, {0.4, 0.05}, {0.95, 0.02}}), .n = 7, .girth = [](double f) { return 0.06 - 0.05 * f; }, .foot = 0.5}); return s; }
 *   flesh: [](Kit& k) { k.flesh.ball({.part = "mantle", .bone = "Mantle", …}); armFlesh(k); }
 *   parts: [](Kit& k) { suckers(k, …); web(k, …); k.eye(…); }
 *   paint: [](const Spot& p, …) { const int a = armOf(p); if (a >= 0) … p.s … p.round … }
 *   clips: {"Tap", clip("Tap", "tricks", 2, true, [](APose& p, double t, double u, const ClipContext& a, Moment& m) { m.ease(u); m.near(20).grip(V3{0.1, 0.02, 0.5}, {.k = hold(…)}); })}
 *
 * **Where it is.** The root `Body` is the middle, which the arms hang on; `high` is how high that is as it is modelled
 * and what `Solver.L` comes to. A clip says lengths in the units it is modelled in, on its `Moment` (`m.y`), not in leg
 * lengths. There are no legs for the solver: this file bends the arms itself.
 *
 * **What it knows of itself** (`TentSkel`: its arms, its style) is kept by its skeleton and found with `skelOf`; hand the
 * skeleton on by moving it, a copy has none. In a clip `m.skel` is that, and `p.skel` the bones.
 *
 * **An arm** is a chain of bones `Arm1_1`, `Arm1_2` … with a `way`: degrees round the middle, 0 ahead, 90 to its left, 180
 * behind. A place on it is `f`, 0 at its root to 1 at its tip, and an angle `round` it, 0 its back and 180 its sucker side.
 * `line` is how it is modelled, any curve; `spoke` draws one that goes out from the middle. `crown` tips the whole ring over: a
 * squid's arms go round the way it looks (`AHEAD`) and not round the upright. `kind` names a sort of arms ('arm', 'club',
 * 'lip', 'rim') that clips and paint can ask for. An arm may hang on another's bone (`on`), if that was made before it: a
 * jellyfish's threads on the eight short 'rim' arms its bell shuts with. 90 bones in all: 8 arms of 7, 5 of 5, 20 of 4.
 *
 * **What lies flat** (a starfish) has its root well over it and its arms on a bone of their own, `Disc`: a clip that stands it on
 * edge turns that about itself, and `high`, which all times and speeds go by, is not next to nothing.
 *
 * **What an arm does** in a moment (`Arm`) is one of three things, or anything between them:
 * - it is held by angles: `pitch` (90 straight up, 0 out from the middle, -90 down, on its way under the body), `side` and `roll`
 *   for every bone, each of them where that bone points and not how far it is bent against the last. `flat`, `lift`,
 *   `bend`, `curl`, `sweep`, `wave` add to them. `stiff` 1: they go with the body, 0: they are level with the ground whatever it does.
 * - it stands (`plant`): its `foot` place is on a point of the ground, the arm arches from the body down to it (its length is
 *   kept, so it stretches as the body leaves and buckles as it comes), what is beyond lies on by its angles.
 * - it reaches (`grip`): a place of it is at a point, of the world or of a bone, and what is beyond wraps round what is there.
 * Whatever is asked, no bone goes into the ground (unless `m.float_`), and bones keep their length.
 *
 * **No two arms alike.** `a.h` is a number of each arm's own, 0 to 1. Everything that moves an arm goes by it: `wave(at + a.h)`.
 *
 * **What a kind does its own way** is its `TentStyle`: how it holds itself at `ease`, how it goes along (`go`), swims
 * (`swim`), draws itself in (`hide`), threatens (`show`), and how it lies dead (`limp`). The clips in `clips/tentacled.cpp` are made of those, so they
 * fit whatever says them; a breed that is another animal (a squid) says others, and what of the clips it does in no such way it says in `own`.
 *
 * **Things in one clip only** (a jar, the balls it juggles, a cloud of ink) hang on `tossed` bones: drawn small inside the body with `prop`,
 * put in place and made big by `m.toss(name, at, size)`.
 */
namespace fx::animals::tentacled {

/** The crown of what looks along its arms: the ring's top is up and its middle points ahead. */
inline constexpr double AHEAD = -90;

class Moment;
/** "stand": up on its arms, "flat" on the ground, or "hang"ing in the water. */
using Hold = Str;
/** One moment of a kind's own bearing: `at` in rounds (whole ones close a loop), `much` how lively. */
using Bearing = Fn<void(Moment& m, double at, double much)>;
/** How long a stride is, how much of its time an arm is on the ground, how high it is lifted. */
struct Pace { double stride = 0, down = 0, lift = 0; };
struct Going { double fast = 0, turn = 0; };
/** Whoever writes a species takes one of the ways of `clips/tentacled.h` (`TentStyle q = STANDING();`) and says the rest of it. */
struct TentStyle {
  Hold hold;
  /** How high its middle comes when it sits down (units), and how high over that place where it is modelled it hangs in the water. */
  double low = 0;
  double hover = 0;
  /** How steeply a standing arm leaves the body and comes down, degrees. */
  double arch = 0;
  double land = 0;
  /** How far the tips are curled up at ease, and how far the arms wind from side to side, degrees. */
  double curl = 0;
  double wind = 0;
  /** In its ordinary bearing, alive. */
  Bearing ease;
  /** On its way over the ground, `u` of one stride of `g`. */
  Fn<void(Moment& m, double u, const Pace& g, const Going& o)> go;
  /** One stroke through the water, `u` 0 to 1; `fast` 0 easy to 1 for its life. */
  Fn<void(Moment& m, double u, double fast)> swim;
  /** Drawn in, `k` of the way: to hide, to sleep. */
  Fn<void(Moment& m, double k, double at)> hide;
  /** Spread to threaten, `k` of the way. */
  Fn<void(Moment& m, double k, double at)> show;
  /** Gone limp on the ground. */
  Fn<void(Moment& m, double k)> limp;
  /** It is at home upside down on the ground (a jellyfish that is a garden). */
  bool over = false;
  /** Its middle as spheres, for the ground: the bone, where, how big. */
  struct Lump { Str bone; V3 at{}; double r = 0; };
  List<Lump> lumps;
  /** Clips of the plan it does altogether its own way, by name: a squid has no foot to stand on while it stretches. */
  Named<Fn<void(APose& p, double t, double u, const ClipContext& a, Moment& m)>> own;
  /** Last in every frame: what it has more. */
  Fn<void(Moment& m)> last;
};

struct ArmBuild {
  double way = 0;
  /** From its root to its end as it is modelled. */
  Pts line;
  int n = 1;
  /** Half its width at `f`: a number, [to its sides, up and down], or [sides, back, sucker side]. */
  Fn<Radius(double f)> girth;
  /** The bone it hangs on, what sort it is, and the length of its last bone against its first. */
  Str on = "Body";
  Str kind = "arm";
  double taper = 0.7;
  /** The place that stands on the ground. */
  double foot = 0.5;
};
/** A place of an arm: where, which way it goes there, its back and its left. */
struct Place { Vec3 p, d, u, x; };
struct ArmInfo {
  int i = 0;
  Str name;
  Str kind;
  double way = 0;
  Str on;
  List<Str> bones;
  /** Its joints as modelled, the tip last; where along it each is, how long its bones are, how high it lies at each. */
  List<Vec3> joint;
  Doubles f;
  Doubles seg;
  Doubles rest;
  double long_ = 0;
  double h = 0;
  /** The joint that stands on the ground, and where. */
  int foot = 0;
  Vec3 stand;
  List<V3> girth;
  List<Place> fine;
  /** How each bone points as it is modelled, by the arm's own angles, and that as a turn, to be taken off. */
  Doubles pitch;
  Doubles side;
  List<Quat> turned;
  /** The numbers of its bones, and of the one it hangs on. */
  List<int> bone;
  int root = 0;
};

/** What such an animal knows of itself. */
struct TentSkel {
  /** (their places in store stay theirs while more are made: an `ArmInfo&` may be kept) */
  std::deque<ArmInfo> arms;
  /** How far its ring is tipped over (`AHEAD`), degrees about X. */
  double crown = 0;
  double high = 1;
  TentStyle style;
  List<Str> tossed;
  /** Where the middle is as it is modelled. */
  Vec3 body;

  /** The arm's own frame: its way out along +Z. */
  Quat frame(double way) const;
  Place place(const ArmInfo& a, double f) const;
  V3 wide(const ArmInfo& a, double f) const;
  /** A place on the skin of an arm: `round` degrees from its back down its left (180 the sucker side), `out` from the skin. */
  RingPoint on(const ArmInfo& a, double f, double round, double out = 0) const;
  /** The bones that move a place of an arm; the same added to a skin, `k` of it. */
  Skin skinOf(const ArmInfo& a, double f) const { Skin out{}; skinOf(a, f, out, 1); return out; }
  void skinOf(const ArmInfo& a, double f, Skin& out, double k = 1) const;
};
TentSkel& skelOf(const Skel& s);
inline TentSkel& skelOf(const Kit& k) { return skelOf(k.skel); }

struct TentBuild { V3 body{}; double crown = 0; TentStyle style; };
/** The skeleton: the root in the middle; heads, mantles, bells and arms are added to it. (Say `tentacled::tentacled(…)`: the word alone is the namespace as well.) */
Skel tentacled(const TentBuild& o);
/** An arm more. */
ArmInfo& arm(Skel& s, const ArmBuild& b);
/** Bones for things that are there in one clip only: `ToJar` … swing them about, `names` are what they carry (`m.toss`). */
void toss(Skel& s, const List<Str>& names);

struct SpokeOptions { Fn<double(double f)> bow; double crown = 0; Pt at; };
/**
 * A line that goes out from the middle `way` degrees round: points [how far out, how high]. `bow` is how far it winds to its left on
 * the way (units, by `f` 0 to 1). On a tipped crown "high" is back along its axis: `at` is the middle it goes round.
 */
List<Vec3> spoke(double way, const List<V2>& pts, const SpokeOptions& o = {});
/** `n` ways round the middle: even ones, none of them straight ahead unless `first` says so. */
List<double> ring(int n, double first);
inline List<double> ring(int n) { return ring(n, 180.0 / n); }

// ---- a moment of a clip ------------------------------------------------------------------------------------------------------------------------
struct ArmWave { double at = 0, up = 0, side = 0, turns = 0.8, from = 0; };
struct Plant { double spread = 1, x = 0, y = 0, z = 0; Opt<double> arch, land; };
struct Grip { double k = 1, f = 0.6; Str on; Pt leave, come; double wrap = 0, coil = 0; };

class Arm {
 public:
  const TentSkel& skel;
  const ArmInfo& info;
  double way;
  Doubles pitch;
  Doubles side;
  Doubles roll;
  double stiff = 1;
  /** Standing: how much of it, where on the ground (world), how steeply it leaves the body and lands. */
  struct Stand { double k = 0, x = 0, y = 0, z = 0, arch = 0, land = 0; } stand;
  /** Reaching: how much, where (of the bone `on`, or of the world), with which joint, how it leaves and how it comes there, how far the rest wraps round (degrees). */
  struct Hold { double k = 0; Vec3 at; Str on; int joint = 1; Opt<Vec3> leave, come; double wrap = 0, coil = 0; } hold;
  double h;

  Arm(const TentSkel& skel, const ArmInfo& info);
  /** How far ahead (1) or behind (-1) of the middle it is, and how far to its left. */
  double ahead() const;
  double left() const;
  /** Goes through its bones: `f` the middle of each, and its number if that is asked for. */
  template <class F> Arm& each(F fn) {
    const Doubles& f = info.f;
    for (int i = 0; i < static_cast<int>(pitch.size()); i++) {
      const double at = (f[i] + f[i + 1]) / 2;
      if constexpr (std::is_invocable_v<F&, double, int>) fn(at, i); else fn(at);
    }
    return *this;
  }
  /** Straight, at this pitch: nothing left of how it was modelled. */
  Arm& flat(double pitch, double stiff);
  Arm& flat(double pitch = 0) { return flat(pitch, stiff); }
  Arm& lift(const Of<double(double f)>& fn) { return each([&](double f, int i) { pitch[i] += fn(f); }); }
  Arm& bend(const Of<double(double f)>& fn) { return each([&](double f, int i) { side[i] += fn(f); }); }
  Arm& twist(const Of<double(double f)>& fn) { return each([&](double f, int i) { roll[i] += fn(f); }); }
  /** Hanging down by its weight, so many degrees at the tip, on a crown that points ahead (`AHEAD`). */
  Arm& droop(double deg, double from = 0.1);
  /** Curled up (over 0: its suckers outward) or in under itself, so many degrees at the tip, from the place `from` on. */
  Arm& curl(double deg, double from = 0.45, double power = 1.15) { return lift([=](double f) { return f > from ? deg * pow((f - from) / (1 - from), power) : 0; }); }
  /** The same to its left. */
  Arm& sweep(double deg, double from = 0.3, double power = 1.15) { return bend([=](double f) { return f > from ? deg * pow((f - from) / (1 - from), power) : 0; }); }
  /** A wave that runs down it as `at` grows (rounds), `up` and `side` degrees high, more of it to the tip; `turns` rounds of it lie on the arm. */
  Arm& wave(const ArmWave& o);
  /** On the ground, `k` of the way: at its own place, `spread` times as far out, or moved from there (`x`, `z`, `y` units). */
  Arm& plant(double k = 1, const Plant& o = {});
  /**
   * A place `f` of it brought to a point, `k` of the way; `on` a bone: the point is where that is as it is modelled and goes
   * with it. `leave` and `come`: which way it goes out of the body and in to the point; `wrap` how far what is left of it goes round, suckers inward.
   */
  Arm& grip(const Pt& at, const Grip& o = {});
  /** On the way to what another says, `k` of it. */
  Arm& to(double k, const Arm& b);
};

/** One moment of all of it: where its middle is (units from where it is modelled) and what every arm does. The rest is said on the pose (`p.up`, `p.left`, `p.turn("Mantle", …)`). */
class Moment {
 public:
  const TentSkel& skel;
  APose& p;
  const TentStyle& style;
  List<Arm> arms;
  double x = 0;
  double y = 0;
  double z = 0;
  /** No ground under it. */
  bool float_ = false;
  /** What its fins do, for a kind that has some (`TentStyle.last`): `at` in rounds, how hard, and how far they are laid back (0 to 1). */
  struct Fins { double at = 0, much = 0.4, back = 0; } fins;
  double t = 0;
  double u = 0;

  Moment(const TentSkel& skel, APose& p);
  /** All the arms, or those of one kind: `m.each([&](Arm& a) { … })`, with its number among them if that is asked for. */
  template <class F> Moment& each(F fn, std::string_view kind = "") {
    int n = 0;
    for (Arm& a : arms) if (kind.empty() || a.info.kind == kind) { if constexpr (std::is_invocable_v<F&, Arm&, int>) fn(a, n++); else fn(a); }
    return *this;
  }
  /** The arm that goes nearest to so many degrees round; `n` the next nearest … */
  Arm& near(double way, int n = 0, std::string_view kind = "arm");
  Moment& ease(double at = 0, double much = 1) { style.ease(*this, at, much); return *this; }
  Moment& hide(double k, double at = 0) { style.hide(*this, k, at); return *this; }
  Moment& show(double k, double at = 0) { style.show(*this, k, at); return *this; }
  /** Its middle let down towards the ground, `k` of the way to where it sits. */
  Moment& sit(double k) { y -= k * (skel.high - style.low); return *this; }
  /** Another moment drawn by itself, and this one brought `k` of the way to it: its middle and its arms. What the drawing says on the pose is laid on by `k` as well. */
  Moment& to(double k, const Fn<void(Moment& m)>& draw);
  /** A thing of this clip put at a place (world, or of a bone), `size` times as big as `prop` was told to draw it. */
  Moment& toss(std::string_view name, const Pt& at, double size = 1, const Pt& turn = {}, std::string_view on = "");
  /** Where the bones are, as the pose has them so far: their joints and their turns (units). */
  class Frames {
   public:
    struct At { Vec3 p; Quat q; };
    explicit Frames(const Moment& m);
    const At& operator()(std::string_view bone) const;
    const At& operator()(int bone) const;
   private:
    const Moment& m;
    double x, y, z;
    mutable List<Opt<At>> memo;
  };
  Frames frames() const { return Frames(*this); }
  /** A place of a bone, given as it is modelled, in this moment. */
  Vec3 spot(std::string_view bone, const Pt& at) const;
  /** Made into the turns of bones. */
  void set();

 private:
  /** Things that are there in this clip only: where, how big, and turned how. */
  struct Thing { Vec3 at; double size = 1; Opt<Quat> turn; };
  Named<Thing> things;
  Named<Str> carried;
  void bendArm(Arm& a, const Frames& at);
};

/**
 * The first `n` bones of a chain bent into a bow from `a`, which they leave along `da`, to `b`, where they come in along `db`: the bow
 * is as wide as their length asks for. Too far away, and they go nearly straight at it. Returns the joints.
 */
List<Vec3> reach(const Vec3& a, const Vec3& da, const Vec3& b, const Vec3& db, const Doubles& seg, int n);

// ---- its flesh ---------------------------------------------------------------------------------------------------------------------------------
struct ArmFleshOptions { double k = 0.03; int keys = 0; Fn<bool(const ArmInfo& a)> only; double from = 0; Opt<double> e; Str part = "arm"; };
/** One arm of flesh (part `arm1` …, `skelOf(k).arms` in order), or all of them: each in a limb of its own. `k` is how widely it runs into the body, `keys` (its bones and 2) how many it is drawn through. */
void armFlesh(Kit& k, const ArmFleshOptions& o = {});
/** Which arm a place is on (its number, from 0), or -1: for the paint, where `p.s` is how far along it that is and `p.round` 90 on its back and -90 on its sucker side. */
int armOf(std::string_view part);
inline int armOf(const Spot& p) { return armOf(p.part); }
/** The bones that move a place of an arm, for `k.cord` and the like. */
inline Skin armSkin(const Kit& k, const ArmInfo& a, double f) { return skelOf(k).skinOf(a, f); }

struct SuckerOptions {
  /** How many pairs along an arm, from where to where, and how big against the arm's width there. */
  int n = 0;
  double from = 0.1;
  double to = 0.97;
  Of<double(double f)> size = 0.42;
  Str channel = "sucker";
  /** One row or two. */
  int rows = 2;
  Fn<bool(const ArmInfo& a)> only;
};
/** Suckers down the underside of the arms: little cups, in two rows that take turns, smaller to the tip. */
void suckers(Kit& k, const SuckerOptions& o);

struct WebOptions { Of<double(const ArmInfo& a)> deep; double from = 0.02, scallop = 0.32, sag = 0, thick = 0.006; Str kind = "arm"; Fn<bool(const ArmInfo& a, const ArmInfo& b)> skip; };
/**
 * The web between the roots of neighbouring arms: a skin in the coat's colours (`on` "web") from one arm's middle to the next one's, `deep` of
 * their length far, cut back between them by `scallop`. It moves with both, so it opens as they are spread.
 */
void web(Kit& k, const WebOptions& o);

/** How much smaller a thing of one clip is drawn than it is shown (`m.toss`). */
inline constexpr double PROP = 60;
using PropSpace = Fn<Vec3(double x, double y, double z)>;
/** Draws a thing for one clip, on its `toss` bone: `draw` is given the way to its own space (units, its middle at the origin, upright), and it lies small inside the body until a clip says where it is. */
void prop(Kit& k, std::string_view name, const Fn<void(const PropSpace& at, const Mat4& m, const Skin& skin, double scale)>& draw);

// ---- what is worn on arms ------------------------------------------------------------------------------------------------------------------------------
struct SleeveOptions { bool end = false; int rows = 0, cols = 12; Str rim; Opt<double> rimR; };
/** A sleeve round an arm from `a` to `b` (0 to 1 along it), `off` over its skin: a glove, a boot, a sock; `end`: it closes over the tip. `rim` the channel of its hem. */
void sleeve(Kit& k, const ArmInfo& arm, std::string_view channel, double a, double b, const Of<double(double v)>& off, const SleeveOptions& o = {});
struct BandOptions { double off = 0; Two r; int cols = 14; };
/** A ring round an arm at `f`: a bangle, a hem, a cord; `r` half as thick as it is, or [how far it stands out, half as wide as it is] for a flat one. Returns its points. */
List<RingPoint> band(Kit& k, const ArmInfo& arm, std::string_view channel, double f, const BandOptions& o);
/** The frame of a thing held by an arm at `f`: +Y the way the arm goes there, +Z out of its back; `out` lifts it to one side of the arm (over 0 its back, under 0 its suckers). */
Mat4 held(const Kit& k, const ArmInfo& arm, double f, double out = 0, double tilt = 0);

}  // namespace fx::animals::tentacled
