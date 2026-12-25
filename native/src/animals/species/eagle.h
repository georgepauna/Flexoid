#pragma once
#include "../birds.h"
#include "../clips/bird.h"
#include "../perchers.h"

/** What the owl and the crow take over from the eagle: its beak, its ways in the air, and the pieces its things are made of. */
namespace fx::animals::eagle {

using bird_clips::Wings;
// (the same words as the small birds have them)
using perchers::clip, perchers::upon, perchers::between, perchers::OPEN, perchers::spread, perchers::facing, perchers::upright, perchers::loop;

// ---- the beak --------------------------------------------------------------------------------------------------------------------------------------
struct HookOptions {
  /** The middle of the line between its corners, on the middle line. */
  V3 at{};
  double len = 0;
  /** Half its width at the root, how high it is there over the line of the lips, how deep the lower one is. */
  double wide = 0;
  double high = 0;
  double low = 0;
  /** How far its point comes down under that line, in its own lengths, and how much its back is arched. */
  double hook = 0.45;
  double arch = 1;
  /** How much of it the waxy skin at its root takes (0 for none), the horn's tip from where on. */
  double cere = 0.3;
  double tip = 0.66;
  /** How far the corner of the mouth runs back under the eye. */
  double gape = 0;
};
/** A beak that tears: high and narrow, its back in one bow down to a point that hangs over the lower one. Channels: `cere`, `beak`, `beakTip`, `mouth`, `nostril`. */
void hooked(Kit& k, const HookOptions& o);

// ---- its own ways ----------------------------------------------------------------------------------------------------------------------------------
inline double level(const ClipContext& a) { return orElse(a.manner.head, 0.0); }
/** The row of small feathers under the wing made longer (straight after `wing()`): what is seen of a wing from below is then the lining, and not the colour of its upper side. */
inline void underwing(Kit& k, double longer = 1.65) { perchers::underwing(k, longer); }
/** The legs in the air: drawn up along the belly, the feet under the tail, whichever way the body points (`up`). */
inline constexpr V4 TUCK{62, -60, -88, -78};
void tuckLegs(APose& p, double k, double up = 0);
using perchers::Airborne;
/** In the air as it glides, tipped `up`: the wings are said apart. */
void airborne(APose& p, const ClipContext& a, double up, const Airborne& o = {});

// ---- what it wears ---------------------------------------------------------------------------------------------------------------------------------
/** A point in the trunk's own frame: [up from its axis, along it]. The other way round is `trunk(k)`. */
struct InTrunk {
  double by, bz, c, s;
  V2 operator()(const Vec3& p) const { return {(p.y - by) * c - (p.z - bz) * s, (p.z - bz) * c + (p.y - by) * s}; }
};
InTrunk inTrunk(const Kit& k);
/** A round line about `at`, square to `n`. */
inline List<Vec3> circle(const Vec3& at, const Vec3& n, double r, int steps = 18) { return perchers::circle(at, n, r, steps); }

/** A ball there has to be room for: an eye. */
struct Room { Vec3 at; double r = 0; };
struct ShellOptions {
  V3 at{};
  double tilt = 0;
  Fn<double(double a)> low;
  double off = 0;
  double thick = 0;
  int stiff = 5;
  double far = 0;
  List<Room> room;
  int rows = 14;
  double cols = 46;
};
/** Leather or metal over a head, as `shell` has laid it. */
class Shell {
  ShellOptions o;
  Vec3 c, up, fw;
  /** How far the head goes from its middle, by the angle from its top and round it. */
  List<Doubles> R;
  Vec3 dir(double a, double t) const;
  double far(double a, double t) const;
  Vec3 at(double a, double t, double lift) const;
  friend Shell shell(Kit& k, std::string_view channel, const ShellOptions& o);
 public:
  /** A place on it, `a` degrees from ahead round by the left and `t` down from its top, `lift` out from it; and the way out there. */
  RingPoint on(double a, double t, double lift = 0) const;
  double low(double a) const { return o.low(a - 360 * fx::round(a / 360)); }
};
/**
 * Leather or metal drawn over a head: from the top of it down to `low(a)` degrees, `a` from ahead round by the left (-180 to
 * 180), `off` out from the skin and without its hollows, with room for the eyes and what else is said. The feathers under it lie down.
 */
Shell shell(Kit& k, std::string_view channel, const ShellOptions& o);
/** The edge of a shell bound or rolled. */
void rimmed(Kit& k, std::string_view channel, const Shell& s, double r, int n = 56);

/** The foremost place of a ring round a neck: where a ring begins goes by how steep the neck is. */
int foremost(const List<RingPoint>& ring);
/** A knitted scarf twice round the neck, one end over the breast and one over the shoulder: channels `yarn`, `stripe`. */
void scarf(Kit& k);
/** Straps from a thing on the back over both shoulders to a ring on the breast and back under the wings; `front` and `back` are its corners on the left. Returns the ring's place. */
RingPoint harness(Kit& k, std::string_view strap, std::string_view metal, const Vec3& front, const Vec3& back, double wide);
/** A flat band along points, each with its own way out: a strap that turns as the body does. */
void ribbonOn(Kit& k, std::string_view channel, const List<Vec3>& pts, const List<Vec3>& out, double wide, double thick, const SkinAt& skin);
/** A box with soft corners, `r` its half sizes along `m`'s axes. */
void bale(Kit& k, std::string_view channel, const Mat4& m, const V3& r, const Skin& skin, double hard = 0.45, const Fn<void(Vec3& p)>& warp = {});
struct Shank { Vec3 p, up; double r = 0; };
/** The leg between the hock and the toes, `f` of the way down: the place, the way up along it, and how thick it is there. */
Shank shankOf(Kit& k, const Str& side, double f);
/** The feathers of the body laid flat along a strap. */
void flat(Kit& k, const List<Vec3>& at, double near);
inline void flat(Kit& k, const List<RingPoint>& at, double near) { flat(k, mapped(at, [](const RingPoint& q) { return q.p; }), near); }

}  // namespace fx::animals::eagle
