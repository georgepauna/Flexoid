#pragma once
#include "kit.h"

// (the bodies of the flesh, the scales and what is worn are in `serpents_build.cpp`; those of the skeleton and of the
// line it lies on in `serpents.cpp`)

/**
 * What everything has in common that lies on the ground its whole length: snakes, snails, worms, caterpillars, a
 * dragon's body.
 *
 *   skeleton: serpent({.long_ = 3.2, .girth = [](double f) { return Radius(0.08, 0.075); }, .jaw = V3{0, -0.02, 0.02}, .eye = V3{0.05, 0.03, 0.1}, .style = {.rear = 0.9}})
 *   flesh: trunk(k); k.flesh.ball({.part = "skull", .bone = "Head", …});
 *   paint: const Where w = where(p, S); … scaleAt(S, w, …) …     (`S` is `skelOf(skeleton)`)
 *   clips: {"Wriggle", clip("Wriggle", "tricks", 2, true, [](APose& p, double t, double u, const ClipContext& a, Line& l) { ease(l); l.wave({.swing = 20, .long_ = 0.8, .at = u}); })}
 *
 * **Where it is.** A place on it is `s`, units behind the joint of the head (0) to the end of the tail (`long_`), and an
 * angle `round` from the middle of its back, over 0 down its left side, 180 the middle of the belly. Its root `Body` is
 * the middle of its length, where the weight is; ahead of it `Fore1` … `Neck1` … `Head`, behind it `Aft1` … `Tail1` ….
 * The joint of the root lies on the ground under it, so that `Solver.L` is 1 and a pose's lengths are the units it is
 * modelled in. `ribs` puts a bone beside each bone of the spine that nothing hangs on: made bigger (`Line.swell`) it is
 * a breath, a mouthful on its way down, the ripple of a foot, and what lies ahead of it stays as it is.
 *
 * **How it is modelled** (`rest`: the way it goes and how steeply, at every `s`) is no pose of any clip. A long one
 * stands as a `statue` (`ringed` finds one that fits): lying in a ring with its neck straight up in the middle and the head
 * looking ahead. So it has a collar and a hat as any animal has, `Flesh.both` works for the head and the neck (they lie on
 * the middle line), and its skin falls into short pieces, of which the texture takes twice the size of one long strip. A
 * short one (a snail) is modelled `straight`.
 *
 * **Its flesh** is `trunk(k)`, one tube cut into pieces (a point of the skin asks only those near it), widened by
 * `girth`; `on(s, round, out)` is a place on it, `place(s)` the middle line with its way (`d`), its back (`u`) and
 * its left (`x`). `where(p, skel)` says for the paint and for a relief where a point is, `scaleAt` which scale that is
 * (its own middle, so that a pattern goes by whole scales, as a real one does), `band` and `sleeve` lay on what is worn.
 *
 * **How it lies** is a `Line`: for every bone of the spine which way it goes over the ground (`yaw`, degrees to the
 * left of straight ahead) and how steeply (`pitch`). Bend it with `wave`, `bend`, `rear`, `coil`, `to`; `centre` puts
 * its weight over the origin, `hold` nails one place of it down for what comes after (a strike goes out from there).
 * `set` (the `clip` helper calls it) makes bones of it: nothing goes through the ground, what crosses lies
 * on what it crosses (`over`: the head's end on top, or the tail's), and the back stays up unless `roll` says otherwise.
 * The bones keep their length whatever is asked, so a line may say nonsense and still be a body.
 *
 * **Getting along.** `glide(l, swing, stride, u)` lays the whole body on a track that lies still on the ground and
 * takes it on by one wave a round: every joint goes where the one before it went and nothing slides sideways. The clip is a
 * gait (`crawl`, `slither` in `clips/serpent.cpp`, tuned in the species' `gaits`), its `stride` the length of the wave, so
 * its speed is the wave's own. `along` lays it on any curve in space instead (`drawn` makes one): round a branch, over the
 * ground sideways.
 *
 * **What else a clip does** are numbers of the line that its `show` turns into bones: `tongue` and `lick`, `hood`, `fangs`,
 * `rattle`, and `more` by names of your own; `SerpentStyle.show` of a species makes something of them (a snail's shell to hide in).
 */
namespace fx::animals::serpents {

class Line;
struct SerpentStyle {
  /** Lying at ease: how far its bends swing to either side (degrees), how long one wave of them is (units along it), and where in it the head is. */
  struct Ease { double swing = 74, wave = 1.7, at = 0.1; } ease;
  /** How far it swings as it glides, and as it hurries. */
  double glide = 50;
  double dash = 40;
  /** The radius of a coil at the top and at the bottom, in half widths of the body there. */
  V2 coil{2, 4.2};
  /** How much of it rises when it rears up, units, and how far that leans back, degrees past upright. */
  double rear = 0.95;
  double lean = 9;
  /** How tightly it is coiled up behind a threat: 0 not at all, 1 as when it rests. */
  double guard = 0.55;
  /** How steeply it holds up the end of its tail as it threatens, degrees (a rattlesnake). */
  double flag = 0;
  /** How high it carries the head at ease, units over where it lies. */
  double carry = 0.05;
  /** How far it reaches when it strikes, of what is raised. */
  double reach = 0.9;
  /** How far behind the head it stays on its belly when the rest of it rolls over (units; more where a hood would come to lie on its edge). */
  double still = 0.12;
  /** Whatever this one has more: called last in every frame. */
  Fn<void(APose& p, Line& l)> show;
};

/** The way it goes at a place and how steeply: [yaw, pitch], degrees. */
using Course = Fn<V2(double s)>;
struct SerpentBuild {
  /** From the joint of the head to the end of the tail, units. */
  double long_ = 1;
  /** How many bones the spine has (90 is the most an animal may have in all). */
  int joints = 26;
  /** Half its width at `f` 0 (the head's root) to 1 (the end of the tail): a number, [to the side, up and down], or [side, up, down]. */
  Fn<Radius(double f)> girth;
  /** How it is modelled (`ringed` with 0.9 units of neck). */
  Course rest;
  /** How high the joint of the head is when the chin lies on the ground. */
  double chin = 0.06;
  /** How many of its bones are neck and tail. */
  int neck = 4;
  int tail = 8;
  /** Where its root is, `f` 0 to 1, if not in the middle of its weight: under a shell, a rider. */
  Opt<double> root;
  /** From where to where it has bones to swell by, `f` 0 to 1. */
  Opt<V2> ribs;
  /** From the joint of the head: the hinge of the jaw, the left eye. */
  Opt<V3> jaw;
  Opt<V3> eye;
  SerpentStyle style;
};
/** A place of the middle line: where, which way it goes there, its back and its left. */
struct Place { Vec3 p, d, u, x; };

struct Statue { double rise = 0, wide = 0, gap = 0; };
/**
 * Lying in a spiral, the neck straight up out of the middle of it: `rise` units of it stand up, from its foot the body
 * goes round in a ring `wide` in radius, which grows by `gap` a round (over the thickness of the body, or it touches itself).
 */
Course statue(const Statue& o);
/** A `statue` as narrow as this body allows without touching itself. */
Course ringed(double long_, double rise, const Fn<double(double f)>& girth);
/** Straight ahead along the ground. */
inline V2 straight(double) { return {0, 0}; }

/** What the clips, the flesh and the paint have to know of such a skeleton, kept by it. */
struct SerpentSkel {
  double long_ = 1;
  /** The bones of the spine from the end of the tail to the neck, the one in the middle (the root), and beside them those it swells by ("" where there is none). */
  List<Str> spine;
  int mid = 0;
  List<Str> ribs;
  /** Where the joints are, units behind the head's: `joint[i]` begins `spine[i]`, the last is the head's own. And how long the bones are. */
  Doubles joint;
  Doubles seg;
  double chin = 0.06;
  SerpentStyle style;
  /** The turn of each bone as it is modelled, to be taken off. */
  List<Quat> turned;
  /** The middle line, closely; and the same as bare numbers (p, d, u, x of each). */
  List<Place> fine;
  Doubles flat;
  /** How many scales lie before each place of it, by how they lie (`scaleAt`). */
  mutable std::map<double, Doubles> counts;
  List<V3> girth;

  /** The middle line at `s`. */
  Place place(double s) const;
  /** Half its width there: [to the side, up, down]. */
  V3 wide(double s) const;
  /** Half as thick as it is there, all round. */
  double thick(double s) const { const V3 w = wide(s); return (2 * w[0] + w[1] + w[2]) / 4; }
  /** A place on the skin and the way out there: `s` behind the head's joint, `round` degrees from the back down its left, `out` from the skin. */
  RingPoint on(double s, double round, double out = 0) const;
  /** Which bone of the spine `s` is on. */
  int boneAt(double s) const;
};
/** How many pieces `fine` has. */
inline constexpr int FINE = 256;
/** What a skeleton keeps of it: refused where `serpent` has not made it (or whoever builds on it, with `keep`). Hand the skeleton on by moving it: a copy has none. */
SerpentSkel& skelOf(const Skel& s);
inline SerpentSkel& skelOf(const Kit& k) { return skelOf(k.skel); }
struct SerpentRef { SerpentSkel* of = nullptr; };
/** Has a skeleton keep one, or one of a kind that is made from it (`struct ReptileSkel : SerpentSkel`): `skelOf` finds it, and `s.kept.find<T>()` as what it is. */
template <class T> T& keep(const Skel& s, T made) { T& t = s.kept.set(std::move(made)); s.kept.set(SerpentRef{&t}); return t; }

/** The skeleton of what lies on the ground its whole length. */
Skel serpent(const SerpentBuild& b);

// ---- how it lies -------------------------------------------------------------------------------------------------------------------------------
/** A way over the ground that repeats itself, by how far along it (units): made of the way it goes at each place of one round (`q` 0 to 1). */
class Track {
  Doubles x, z;
 public:
  /** How far one round takes it ahead, when it is one unit along. */
  double ahead = 0;
  double round = 1;
  Track(const Fn<double(double q)>& way, double round);
  V2 at(double s) const;
};

/** What is said of the way the head looks, degrees. */
struct Turned { Opt<double> left, up, tilt; };
struct LineWave { double swing = 0, long_ = 1, at = 0; Fn<double(double s)> much; };
struct Rear { Opt<double> long_; double way = 0; Opt<double> lean; double bow = 0, bows = 1, top = 0.72, high = 90; };
struct Coil { double neck = 0.4; Opt<double> in, out; int way = 1; double ahead = 0; Fn<double(double f)> r; };

/** One moment of how it lies: see at the top. `s` is always units behind the head's joint. */
class Line {
 public:
  const SerpentSkel& skel;
  const SerpentStyle& style;
  /** `skel.long_` */
  double long_;
  int n;
  /** For each bone of the spine, tail first: which way it goes (degrees, over 0 to the left of +Z), how steeply up, rolled about itself, and how much fatter it is. */
  Doubles yaw, pitch, roll, fat;
  /** 1 or -1 */
  int over = 1;
  /** All of it so far over the ground; `float_`: there is no ground, and nothing lies on anything. */
  double y = 0;
  bool float_ = false;
  /** Where the head looks, in the world (degrees); what is not said it has from the neck. And turned from there. */
  Turned face;
  struct Nod { double left = 0, up = 0, tilt = 0; } nod;
  /** The tongue out (0 to 1) and flicked up (degrees); the hood spread, the fangs out, the rattle: 0 to 1, for `show`. */
  double tongue = 0;
  double lick = 0;
  double hood = 0;
  double fangs = 0;
  double rattle = 0;
  /** Whatever else a clip has to say to its `show`, by names of its own (0 where nothing is said: `l.more["hide"]`). */
  Named<double> more;
  /** Seconds, and how far through the clip, for `show`. */
  double t = 0;
  double u = 0;

  explicit Line(const SerpentSkel& skel);
  /** Goes through its bones: `s` the middle of each, and its number if that is asked for. */
  template <class F> Line& each(F fn) {
    const Doubles& j = skel.joint;
    for (int i = 0; i < n; i++) {
      const double s = (j[i] + j[i + 1]) / 2;
      if constexpr (std::is_invocable_v<F&, double, int>) fn(s, i); else fn(s);
    }
    return *this;
  }
  /** Bent by so many degrees at every place. */
  template <class F> Line& bend(F fn) { return each([&](double s, int i) { yaw[i] += fn(s); }); }
  template <class F> Line& lift(F fn) { return each([&](double s, int i) { pitch[i] += fn(s); }); }
  template <class F> Line& twist(F fn) { return each([&](double s, int i) { roll[i] += fn(s); }); }
  /** A wave of bends along it: `swing` degrees to either side, one every `long_` units, `at` in rounds (it runs to the tail as that grows); less of it where `much` says. */
  Line& wave(const LineWave& o);
  /** Made fatter round `s0` over `wide` units: a breath, a mouthful. */
  Line& swell(double s0, double much, double wide);
  /** Drawn straight ahead at the head's end: none of what is there is left at the head, all of it `long_` units behind it. */
  Line& steady(double long_, double k = 1, double to = 0);
  /**
   * The fore part raised, `k` of the way: `long_` units of it stand up (`SerpentStyle.rear`), straight up and forward
   * again under the head, facing `way`. `bow` folds what is raised from side to side as a neck drawn back to strike is.
   */
  Line& rear(double k, const Rear& o = {});
  /**
   * The way of a coil: from the tail at the bottom round to its left, narrower to the top, where the last `neck` units come out of it straight ahead.
   * `r` says how wide it is at every place instead (half widths of the body, by `f` 0 the head's end to 1). It is what `yaw` becomes: use it with `to`.
   */
  Line& coil(const Coil& o = {});
  /** On the way to another shape: `draw` draws it on an empty line, and this one becomes it, `k` of the way (at each place of it, if that is a function). */
  Line& to(const Of<double(double s)>& k, const Fn<void(Line& l)>& draw);
  /** Its weight over a place of the ground, `k` of the way from where it is. */
  Line& centre(double x = 0, double z = 0, double k = 1);
  /** From here on the place `s` stays where it is now, whatever is bent before and behind it. */
  Line& hold(double s);
  /** All of it turned to its left about the origin; moved over the ground. */
  Line& turn(double deg);
  Line& move(double x, double z);
  /** The other way about: what goes to its left goes to its right. */
  Line& mirror();
  /** Where a joint is over the ground: the one nearest to `s`. */
  V2 spot(double s) const;
  /** Laid on a track, the middle of it `s` units along: each joint on it, as far from the last as its bone is long. */
  Line& follow(const Track& t, double s) { return follow([&](double q) { return t.at(q); }, s); }
  Line& follow(const Fn<V2(double s)>& at, double s);
  /**
   * Laid on a curve in space, and nothing said of the ground: `at(s)` a place of it, `up` which way its back is there. The
   * place `from` (its middle) lies right on it, the rest as its bones reach. Both are asked when the clip has said all it
   * has to say (`set`): what they need of it they hold by value, `[=]`.
   */
  Line& along(Fn<V3(double s)> at, Fn<V3(double s)> up = {}, Opt<double> from = {});
  /** The joints as they come to lie, tail first. */
  List<Vec3> joints() const;
  /** Made into the turns of the bones. What the pose has turned them already is added to it. */
  void set(APose& p);

 private:
  struct Pin { int j = 0; double x = 0, z = 0; } pin;
  struct { Fn<V3(double s)> at, up; double from = 0; } course;
  struct Plan { Doubles x, z; };
  /** The number of the joint nearest to `s`. */
  int jointAt(double s) const;
  Plan plan(const Doubles* flat = nullptr) const;
  Doubles heights(const Doubles& x, const Doubles& z) const;
};

/** A bone made bigger or smaller. */
void grow(APose& p, std::string_view bone, const V3& by);
/** A curve for `along`, drawn from the place `s0`, which is at `p0`, to both ends: `way` says which way it goes there, towards the head. */
Fn<V3(double s)> drawn(double long_, double s0, const V3& p0, const Fn<V3(double s)>& way);
/** The line of a pose at the start of a clip: straight ahead on the ground, the mouth shut. */
Line lying(APose& p, double t = 0, double u = 0);
/** Lying at ease in loose bends, its weight over the origin; `at` moves the bends along it (rounds), `much` is how far it is bent of what it usually is, `head` how far it carries its head of what it does. */
Line& ease(Line& l, double at = 0, double much = 1, double head = 1);
/** The head carried a little over the ground: as high as it usually does, if nothing is said. */
Line& carry(Line& l, double high, double long_ = 0.42);
inline Line& carry(Line& l) { return carry(l, l.style.carry); }
/** On its way, `u` of one wave of its track: `stride` is how far that takes it, `swing` how far it winds. Its head goes steadily ahead. */
Line& glide(Line& l, double swing, double stride, double u, double steady = 0.5);
/** All of it in a coil, `k` of the way: the head's end comes last, or first (`late` under 0). */
Line& coiled(Line& l, double k, const Coil& o = {}, double late = 0);
/** The tongue out and in again, flicked up and down twice, at these seconds. */
Line& flick(Line& l, double t, const List<double>& at);
template <class... A> requires(std::is_arithmetic_v<A> && ...) Line& flick(Line& l, double t, A... at) { return flick(l, t, List<double>{static_cast<double>(at)...}); }
/** Breath: the body behind the head a little wider and narrower, `at` in rounds. */
inline Line& breathe(Line& l, double at, double much = 1) { return l.swell(l.long_ * 0.3, 0.03 * much * (1 + wave(at)), l.long_ * 0.16); }
/** A mouthful on its way down: `k` 0 in the throat, 1 where it has gone (`to`: 0.45 of its length). */
Line& gulp(Line& l, double k, double much, double to);
inline Line& gulp(Line& l, double k, double much = 0.5) { return gulp(l, k, much, l.long_ * 0.45); }

// ---- its flesh, its scales and what it wears ---------------------------------------------------------------------------------------------------
struct TrunkOptions {
  Str part = "trunk";
  /** How many bones go into one piece. */
  int per = 4;
  double to = 0;
  /** (the end of the tail) */
  Opt<double> from;
  Fn<Radius(double s, const V3& w)> wide;
  Fn<double(double s, const V3& w)> drop;
  double k = 0.001;
};
/** The body from the end of the tail to the root of the head, on the bones it swells by where it has them. `to` ends it before the head (units behind its joint), `drop` lays it so far under the middle line (the edge of a foot). */
void trunk(Kit& k, const TrunkOptions& o = {});
struct Where {
  /** Units behind the head's joint, degrees from the middle of the back down its left, and how far from the middle line. */
  double s = 0;
  double round = 0;
  double far = 0;
  /** The same across it: how far to its left, and how far to its back. */
  double a = 0;
  double b = 0;
};
/** Where a point of the skin is along the body and round it. (Asked for every point of the skin and of its texture.) */
Where where(double x, double y, double z, const SerpentSkel& k);
template <class P> Where where(const P& p, const SerpentSkel& k) { return where(p.x, p.y, p.z, k); }

struct Scale {
  /** The middle of the scale this place is on, and a number of its own (0 to 1). */
  double s = 0;
  double round = 0;
  double id = 0;
  /** How near its edge this is, 0 at it and 1 in the middle; `tail`: whether that is the edge towards the tail, which lies on the next one. */
  double edge = 0;
  bool tail = false;
  /** Broad ones across the belly. */
  bool belly = false;
  /** The keel along its middle: 0 on it. */
  double keel = 0;
};
struct ScaleOptions { double rows = 0, long_ = 1.25, belly = 122, plate = 0.62; };
/**
 * Which scale a place of the body is on. They lie in rows that cross, `rows` of them from one edge of the belly over
 * the back to the other, `long_` times as long as wide; under `belly` degrees from the back lie broad plates.
 */
Scale scaleAt(const SerpentSkel& k, const Where& w, const ScaleOptions& o);
struct ScaleOf { Where w; Scale e; };
/** The scale a spot of paint is on, and where that is. */
inline ScaleOf scaleOf(const Spot& p, const SerpentSkel& k, const ScaleOptions& o) { const Where w = where(p, k); return {w, scaleAt(k, w, o)}; }

/** The skin round it at `s`: `n` points from the middle of the back round by its left, `off` out from it. */
List<RingPoint> hoop(Kit& k, double s, int n = 24, double off = 0);
/** A band round the body at `s`; `k.strap` with the way the body goes, and with `k.skinAt` unless it has a `skin` of its own. */
List<RingPoint> band(Kit& k, std::string_view channel, double s, const StrapOptions& o);
struct SleeveOptions { int rows = 0; double cols = 22; };
/**
 * Cloth round the body from `a` to `b` (units behind the head), its edges turned in to the skin. `off` is how far its outside
 * lies over the skin, by how far along it (`f` 0 to 1) and which way round (degrees). Returns the points of its outside: [along][round].
 */
List<List<RingPoint>> sleeve(Kit& k, std::string_view channel, double a, double b, const Of<double(double f, double round)>& off, const SleeveOptions& o = {});
/** A flat strip laid along the skin through places of it ([s, round]), `half` wide to either side and `thick` high, `off` over the skin: the end of a scarf, a stripe, a strap. */
void ribbon(Kit& k, std::string_view channel, const List<V2>& line, double half, double thick, const Of<double(double s)>& off = 0.002);
/** A knitted scarf wound twice from `a` on, each winding `wide`, its ends along the back, the longer `long_`. Channels `wool` and `stripe`. */
void scarf(Kit& k, double a, double wide, double long_);

}  // namespace fx::animals::serpents
