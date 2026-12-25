// Hats and helmets (src/parts/hats.ts), and what those of other files are made of.
//
// `hats::gapOf` and `hats::rivets` share their names with those of other files and are in `hats`; the rest is in `parts` itself,
// and can be said either way.
#pragma once
#include "types.h"
#include "util.h"

namespace fx::parts {

/** Head t where a hat sits: the line the hair was tucked to, else the head's own hat line. */
double lineOf(Ctx& c);

/** Degrees it is turned about the ears (`tilt`, under 0 the front goes up) and to the side, and how far it is lifted (head units). */
struct BandFrameOpts { double tilt = 0, roll = 0, lift = 0; };
/**
 * Transform for lathe profiles in "band units": radius 1 is the head's own
 * outline at head t (plus a gap), and heights are in head units. So a profile
 * of [1, 0] → [1, 0.1] is a cylinder that fits any head exactly.
 */
Mat4 bandFrame(Ctx& c, double t, double gap, const BandFrameOpts& opts = {});

/** Bends a turned shape: a point of it, the angle round it and the place in its profile. */
using Warp = Fn<void(Vec3& p, double a, int i)>;

struct BrimOpts {
  Str channel = "main";
  double r1 = 0;
  Fn<double(double r)> y;
  double thick = 0.0035;
  int n = 6;
  Warp warp = {};
  /** The channel of a bound edge; empty: none. */
  Str edge = {};
  /** The channel of the sweatband; empty: none. */
  Str sweat = "band";
  int cols = 36;
};
/**
 * A brim in band units: under side out, then top side back in (keeps normals
 * outward), with an optional bound edge in another channel, and the
 * sweatband that closes the gap to the head underneath.
 */
void brim(Ctx& c, const Mat4& m, const BrimOpts& o);

/** A dome that follows the skull from head t `from` to the crown. */
void dome(Ctx& c, const Str& channel, const Of<double(double theta)>& from, const Off& gap, const Fn<void(Vec3& p, double k, double theta, double t)>& warp = {}, int cols = 32, double rows = 18);

/** A flat band round the head between two head t, with a gently rounded face. */
void hoop(Ctx& c, const Str& channel, double t0, double t1, const Over& off, double bulge = 0.003, int cols = 32, Opt<V2> theta = {});

/** Points up a meridian of the head, pushed out by `off` metres. */
List<Vec3> meridian(Ctx& c, double theta, double t0, double t1, const Of<double(double t)>& off, int n = 10);

/** Front-to-back line over the top of the head. */
List<Vec3> overTop(Ctx& c, double tFront, double tBack, double off, int n = 16);

namespace hats {

inline constexpr Vec3 X{1, 0, 0}, Y{0, 1, 0}, Z{0, 0, 1};

/**
 * Gap between scalp and hat: snug on a bare head, just clear of whatever hair
 * is tucked under it (looked up where the hat's edge sits, at head t `low`).
 */
double gapOf(Ctx& c, double low);

/** `n` rivets on the head, each at the head t and the angle `at` gives. */
void rivets(Ctx& c, const Str& channel, int n, const Fn<V2(int i)>& at, double off, double r);

using parts::FRONT, parts::BACK, parts::lineOf, parts::BandFrameOpts, parts::bandFrame, parts::Warp, parts::BrimOpts, parts::brim, parts::dome, parts::hoop, parts::meridian, parts::overTop;

}  // namespace hats

}  // namespace fx::parts
