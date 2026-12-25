#pragma once
#include "birds.h"
#include "clips/bird.h"
#include "gait.h"

/**
 * What a parrot, a songbird and a pigeon have in common: they are small, round and quick, sit on their toes, keep a big
 * head on hardly any neck, and swell with a song or against the cold (the bones Throat, Breast and Belly). A `Build` is
 * their measures; `sitter` makes the skeleton, `figure` the flesh, `coat` the feathers, `Loc` says to the paint where on
 * such a bird a place is, `arched` draws any beak that is more than a cone. After that the words and the clips they
 * share, and last the pieces their things are made of.
 */
namespace fx::animals::perchers {

using birds::Barb, birds::BirdJoints, birds::BirdWays, birds::Five;
using birds::cloth, birds::hem, birds::press, birds::ribbon, birds::trunk;
using bird_clips::Wings;

struct Build {
  BirdJoints joints;
  BirdWays ways;
  /** The trunk in its own frame, from the breast to the vent: [along, up, half width, over the axis, under it]. */
  List<Five> trunk;
  V2 stern{};
  /** Where the breast is fullest and how full, and the belly: [along, down, half width, half height, half length]. */
  Five breast{};
  Five belly{};
  /** Half widths of the neck at its joints and under the skull. */
  List<double> neck;
  /** The skull and a cheek from the head's joint: [up, ahead, half width, half height, half length], the cheek with how far out it is before them. */
  Five skull{};
  std::array<double, 6> cheek{};
  V2 thigh{};
  double shank = 0;
  double toe = 0;
  Five wing{};
};

/** The joints of a build by the sliders all of them have; `hs` how big its head is. */
BirdJoints jointsOf(const Build& B, const Traits& t, double hs);
Skel sitter(const BirdJoints& j, const BirdWays& ways, const Build& B, double hs, int fans = 2);
struct FigureOptions { double cell = 0.0132; };
/** The body: the trunk with its breast and belly, a neck that is hardly one, the skull with its cheeks, and the legs. */
void figure(Kit& k, const Build& B, double hs, const FigureOptions& o = {});

// ---- where a place is, for the paint ---------------------------------------------------------------------------------------------------------------
/** A bird as the paint sees it: its joints and how big its head is, made once for a set of traits. */
class Loc {
 public:
  /** From the head's joint, in heads: to its side, up, ahead; and from the eye: up over it, ahead of it. */
  double x = 0, y = 0, z = 0, ey = 0, ez = 0;
  /** In the trunk's frame: up over its axis, along it, and the angle round it (90 the back, 0 the side, -90 the belly). */
  double up = 0, along = 0, round = 0;
  /** 1 on the head, 0 on the trunk: how far up the neck a place is; and the angle round it there (90 the throat, 0 the side, -90 the nape). */
  double high = 0, fore = 0;
  BirdJoints j;
  double hs = 1;

  Loc(BirdJoints j, double hs) : j(std::move(j)), hs(hs) {}
  Loc& at(const Spot& p);
  /** How far inside a region that runs from the head over the neck onto the trunk a place is (over 0: in it), from how far it is in each. */
  double over(double head, double neck, double trunk) const { return lerp(lerp(trunk, neck, smoothstep(-0.25, 0.2, high)), head, smoothstep(0.55, 1, high)); }
};
/** `Loc`s by the traits they are for: `Loc& LOC(const Traits& t) { return locs(t, [&] { return Loc(jointsOf(…), …); }); }` */
template <class F> Loc& locs(const Traits& t, F make) { return t.kept.get<Loc>(make); }
using Cs = Rec<RGB>;
/** The dark rim of a feather, 0 to 1. */
double rimOf(const Barb& b);
/** Last over a feather's colour: its rim, darker on light ones and lighter on black ones, a sheen on what is dark, and its shaft. */
void finish(Spot& p, const Barb& b, const Opt<RGB>& sheen = {}, double much = 1);
/** The outer vane of a quill, which is all that is seen of it on a shut wing: 1 there. */
inline double outer(const Barb& b) { return edge(abs(b.u), 0.55, 0.2); }

/** A feather of the wing. */
bool big(const Barb* b);
/** On what is seen of a feather of the wing: `b.v` between two places along it. */
inline double span(double v, double a, double z) { return edge(v, a, 0.03) * (1 - edge(v, z, 0.03)); }
/** The end of a feather. */
inline double TIP(const Barb& b, double at = 0.78) { return edge(b.v, at, 0.05); }
/** How far inside an oval on the side of the head a place is (over 0: in it): its middle, up and ahead, its half axes, and how far its long end is tipped up. */
double oval(const Loc& l, double y, double z, double ry, double rz, double tip = 0);
/** 0 to 1 over the edge of a distance like these. */
inline double inside(double d, double soft = 0.006) { return edge(d, 0, soft); }
/** A line through the eye, `thick` half as wide, from the bill to `back` behind it; `drop` how far it falls on its way back. */
double eyeline(const Loc& l, double thick, double front, double back, double drop = 0.1);
/** Dark down the middle of a feather: a streak. */
inline double streak(const Barb& b, double wide = 0.34) { return (1 - edge(abs(b.u), wide, 0.3)) * edge(b.v, 0.12, 0.1) * (1 - edge(b.v, 0.86, 0.06)); }
/** Bars across a feather: `n` along it, so much of each `fill`ed. */
inline double ladder(double v, double n, double fill = 0.5) { const double f = v * n; return 1 - edge(abs(f - floor(f) - 0.5) * 2, fill, 0.12); }

// ---- the feathers ----------------------------------------------------------------------------------------------------------------------------------
struct CoatOptions {
  Five wing{};
  double wide = 0.031;
  double tip = 0.3;
  Opt<double> notch;
  int primaries = 9;
  int secondaries = 8;
  birds::TailOptions tail;
  /** How long the small feathers are (1), and how far apart. */
  double soft = 1;
  double gap = 0.047;
  /** How far up the neck the feathers of the body come (0.2 to 0.9 of it); over that the head is painted. */
  double collar = 0.35;
  /** Feathers of its own on the head: how long, 0 for a painted one. */
  double head = 0;
  double thigh = 1;
  double off = 0.012;
};
/** All of its feathers but a crest: the trunk in rows, a ruff that goes over into the head, the thighs, the wings and the tail. */
void coat(Kit& k, const Build& B, double hs, const CoatOptions& o);
/** The row of small feathers under the wing made longer (straight after `wing()`): from below the lining of it is seen, and not the colour of its upper side. */
void underwing(Kit& k, double longer = 1.4);

// ---- beaks -----------------------------------------------------------------------------------------------------------------------------------------
using Bow = std::array<YZ, 4>;
/** A beak by its outline from the side: four points of a bow each, [up, ahead] from `at`. */
struct Arched {
  V3 at{};
  /** Its back, its cutting edge, and the underside of the lower one; the last points of the first two are its tip. */
  Bow back{};
  Bow edge{};
  Bow chin{};
  /** How far along the edge the lower one goes. */
  double lower = 0.8;
  /** Half its width along it, 0 its root and 1 its end; how square it is across (1 round, 0.6 a box). */
  Fn<double(double f)> wide;
  double square = 0.75;
  /** The bone of its upper half (none said: `Bill` if there is one). */
  Str bone;
  /** Only the upper half, and what `horn` calls it: a casque. */
  Str only;
  int rows = 18;
};
YZ bow(const Bow& b, double t);
/** Any beak but a cone: a parrot's, a toucan's. It has the coat's paint: `horn(p)` says where on it a place is. */
void arched(Kit& k, const Arched& o);
struct Horn {
  bool up = false;
  /** "up", "low", or the name of an `only`. */
  Str name;
  /** 0 its root, 1 its end; 0 its cutting edge, 1 its back (or its underside). */
  double f = 0;
  double v = 0;
};
/** In `paint`: where on an `arched` beak a place is, or null. */
const Horn* horn(const Spot& p);

// ---- the words of their clips ----------------------------------------------------------------------------------------------------------------------
inline AnimalClip clip(const Str& label, const ClipKind& kind, const ClipLength& length, bool loop, ClipFn fn, const ClipMore& more = {}) { return clipOf(label, kind, length, loop, std::move(fn), more); }
/** One of the plan's clips with something more over it. */
AnimalClip upon(std::string_view name, ClipFn fn, const ClipMore& more = {});
using Look = birds::Gaze;
struct Held { double up = 0, ahead = 0, left = 0, keep = 0; };
/** The head where the chest has it, moved (`o`, in neck lengths), and looking there against how it stands. `keep` (0 to 1) is how much of what the trunk does up and down and to and fro it leaves out. Said after the trunk. */
void gaze(APose& p, const ClipContext& a, const Look& look = {}, const Held& o = {}, double k = 1);
/** What swells: the throat with a voice or a crop, the breast and the belly with the feathers on them. 0 as it is, 1 as much as looks well. */
struct Swell { double throat = 0, breast = 0, belly = 0; };
void swell(APose& p, const Swell& o);
/** The legs in the air: drawn up into the feathers of the belly, the toes shut, whichever way the body points (`up`). */
void tuckLegs(APose& p, double k, double up = 0);
struct Airborne { double bank = 0; Opt<double> fan; double legs = 1; Opt<double> look; double left = 0; };
/** In the air, tipped `up`, before the wings are said. */
void airborne(APose& p, const ClipContext& a, double up, const Airborne& o = {});
Wings between(const Wings& x, const Wings& y, double k);
inline constexpr Wings OPEN{.spread = 1, .raise = 94, .bend = 6, .pitch = 3};
/** `{ spread: 1, ...w }` of a beat. */
inline Wings spread(Wings w) { w.spread = 1; return w; }

/** A place to stand on: to its left, ahead (leg lengths) and turned to its left (degrees), from where it stands at rest. */
using Place = V3;
/** One foot put down where it would be if the bird stood at `at`, `air` over the ground. */
void footAt(APose& p, const ClipContext& a, std::string_view id, const Place& at, double air = 0);
/** Both feet and the trunk over them brought to `at`; `air` is how high the feet are over it. */
void standAt(APose& p, const ClipContext& a, const Place& at, double air = 0);
/** On foot along a path, `s` of the way (0 to 1) in `n` steps of each foot: a foot stands where it was put until it is its turn. Stops where `s` stops. Said last: the pose is made as if it stood at rest, and is taken along. */
void stroll(APose& p, const ClipContext& a, const Fn<Place(double s)>& path, double s, double n, double lift = 0.2);
/** When it leaves, and where to. */
struct Hop { double t = 0; Place to{}; };
struct HopOptions { double time = 0.24, high = 0.36; Place from{}; };
struct HopAt { double knee = 0, air = 0; };
/** In hops from place to place. A hop is as high as its time in the air is long (`time`, as `t` counts). Returns how deep it is in its knees, and how high in the air (0 to 1). */
HopAt hops(APose& p, const ClipContext& a, double t, const List<Hop>& list, const HopOptions& o = {});
struct HopWay { double much = 1; bool back = false; double turn = 0; double high = 0.3; };
/** A stride that is a hop: both feet at once, up as a thing thrown up is, down into the knees. The head goes along more level than the body. Returns how high it is in the air (0 to 1). */
double hopping(APose& p, const ClipContext& a, double u, const Gait& g, const HopWay& o = {});
inline double hopping(APose& p, const ClipContext& a, double u) { return hopping(p, a, u, a.gaits["walk"]); }
const OwnClips& HOPS();
/** How fast and how far they hop. */
const Named<Gait>& HOPPING();

/** The flight of small birds: `n` quick beats that carry it up, and then with its wings shut a fall that costs it nothing. */
AnimalClip bounding(double n, double length, double rise = 0.5, double on = 0.62);
/** What the plan has, done as a small one does it: on a branch, off the ground, asleep and dead. */
const OwnClips& PERCHED();
/** Things all three do. */
const OwnClips& PASTIMES();
/** A note of a song: when, how long, how high (0 to 1), trilled so many times a second (0: not). */
struct Note { double at = 0, length = 0, high = 0, trill = 0; };
struct SongWay { double up = 18, wide = 27, wings = 0, tail = 9, sway = 6, jerk = 1, crest = 0; };
/** A song. The throat throbs, the beak keeps time, the tail beats it. */
AnimalClip sing(const Str& label, double length, const List<Note>& notes, const SongWay& o = {});
/** Upside down from what its feet hold, which is over it; it swings, lets go with one foot, and thinks nothing of it. */
const AnimalClip& HANG();
/** The plan's walk for legs that are hardly for walking: a shuffle, with the head carried as `gaze` does it. */
const OwnClips& SHUFFLE();
const Named<Gait>& SHUFFLING();

// ---- the pieces of what they wear ------------------------------------------------------------------------------------------------------------------
const List<Str>& KIN();
inline ChannelLook made(const Str& kind, const Str& color) { return {kind, color}; }
/** `turn` for a bead whose Z is to look along `n`. */
V3 facing(const Vec3& n);
/** Where a thing stands: its Y along `y`, its Z as far `ahead` as that allows, `size` to the unit. */
Mat4 upright(const Vec3& at, const Vec3& y, double size = 1, const Vec3& ahead = {0, 0, 1});
/** A round line about `at`, square to `n`. */
List<Vec3> circle(const Vec3& at, const Vec3& n, double r, int steps = 20);
void loop(Kit& k, std::string_view channel, const List<Vec3>& pts, const Girth& r, const SkinAt& skin, int cols = 7);
/** A place in the axes of a hat. */
struct HatSpace { Mat4 m; Vec3 operator()(double x, double y, double z) const { return Vec3(x, y, z).applyMatrix4(m); } };
struct OnHead { double r; Mat4 m; Skin s; HatSpace P; };
struct HeadWay { double ahead = 0, up = 0, tilt = 0, roll = 0; };
/** Its own axes for a hat: `c` of half the head's width to the unit; `P` a place in them. */
OnHead onHead(Kit& k, double c, const HeadWay& o = {});
/** A round line in such axes, 0 ahead and on round by its left. */
List<Vec3> hoop(const HatSpace& P, double r, double y, int n = 40);
/** A crest that has to go under a hat: laid flat on the crown. */
void crush(Kit& k);
/** A flat band along points, each with its own way out. */
void band(Kit& k, std::string_view channel, const List<Vec3>& pts, const List<Vec3>& out, const Of<double(double f)>& wide, double thick, const SkinAt& skin);
/** Points on the body (`off` out from it) between places near it, and the ways out there. */
List<RingPoint> along(Kit& k, const Pts& pts, int n, const Of<double(double f)>& off);
/** `n` places strung at equal distances on a closed line. */
List<Vec3> strung(const List<Vec3>& pts, int n);
struct NeckRing { Vec3 at, ahead; double r = 0; };
/** Round the neck `f` of the way up it, tipped `lean` with its front down. */
NeckRing neckRing(Kit& k, double f, double lean = 0);
/** The place of a ring that is in front, `x` to its left: where a ring begins depends on how steep the neck is. */
int foremost(const List<RingPoint>& ring, double x = 0);
struct EyeAt { Vec3 e, n; double r = 0; };
/** The eye on its left: its middle, the way it looks, and how big it is. */
EyeAt eyeOf(Kit& k);
struct InBill { Vec3 at, out, up; double r; Skin s; };
/** Where a thing is held in the beak: `f` of the way from its hinge to its tip, between the halves; `out` the way it points, `up` over it. */
InBill inBill(Kit& k, double f = 0.68);
struct ShankAt { Vec3 p, up; double r; Skin s; };
/** The leg between the hock and the toes, `f` of the way down: the place, the way up along it, how thick it is. */
ShankAt shankAt(Kit& k, const Str& side, double f);
/** Feathers on a foot out of the way of what is round it. */
void bared(Kit& k, const Vec3& at, double near);

struct CapOptions {
  Fn<double(double a)> low;
  double off = 0;
  double thick = 0;
  double tilt = 0;
  int stiff = 4;
  int rows = 14;
  Fn<void(Vec3& p, double a, double t)> warp;
};
/** Cloth drawn over a head, as `cap` has laid it. */
class Cap {
  CapOptions o;
  /** The middle of the head, and the ways up and ahead from there. */
  Vec3 c, u, fw;
  /** How far the head goes from there, by the angle from its top and round it. */
  List<Doubles> R;
  Vec3 dir(double a, double t) const;
  double size(double a, double t) const;
  Vec3 at(double a, double t, double lift) const;
  friend Cap cap(Kit& k, std::string_view channel, const CapOptions& o);
 public:
  Skin s{};
  /** A place on it `a` degrees round from ahead (its left is over 0) and `t` down from its top, `lift` out from it, and the way out there. */
  RingPoint on(double a, double t, double lift = 0) const;
  double low(double a) const { return o.low(a - 360 * fx::round(a / 360)); }
};
/**
 * Cloth, wool or leather over the head, from its top down to `low(a)` degrees, `a` from ahead round by its left (-180 to
 * 180): `off` out from the skin and drawn tight over what is hollow, `thick` from inside to outside. The crest goes under it.
 */
Cap cap(Kit& k, std::string_view channel, const CapOptions& o);
/** Its edge, rolled or bound: `up` degrees over it. */
void rimOfCap(Kit& k, std::string_view channel, const Cap& c, const Girth& r, double up = 0.5, int n = 56);
struct FlowerOptions { int petals = 5; Str petal; Str middle; double wide = 0.34; double rise = 0.3; int rows = 1; };
/** A flower: petals round `at`, facing `n`, `r` from its middle to their ends; its middle is a cushion. */
void flower(Kit& k, const Vec3& at, const Vec3& n, double r, const Skin& s, const FlowerOptions& o);

}  // namespace fx::animals::perchers
