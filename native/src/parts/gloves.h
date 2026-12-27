// Gloves and bracers (src/parts/gloves.ts), and the fingers, hands and cuffs of other files' gloves.
//
// `gloves::BACK` and `gloves::sideBone` share their names with those of other files and are in `gloves`; the rest is in `parts`
// itself, and can be said either way.
#pragma once
#include "boots.h"
#include "types.h"
#include "util.h"

namespace fx::parts {

/** Hand scale relative to the reference hand. */
inline double handScale(const Ctx& c) { return c.d.handLen / 0.172; }

/** Glove leather over the palm, and how much it fattens each finger. */
inline constexpr double PALM = 0.0034;
inline constexpr double GROW = 0.0022;

namespace gloves {
/** Angles round the hand: thumb side, back of the hand, little-finger side, palm. */
inline constexpr double BACK = 90 * DEG;
}  // namespace gloves
inline constexpr double PALMSIDE = 270 * DEG;

/** How far the worn top's sleeve stands off the forearm (0 for bare forearms). */
double sleeveGap(Ctx& c);

// ---- fingers ----------------------------------------------------------------------

/** One finger of the rig, with the same shape and weights the body gives it. */
struct Digit {
  Finger name;
  V3 len;
  double total;
  double r0;
  /** Unit vectors: along the finger, out of the back of it, and to its side. */
  Vec3 dir;
  Vec3 nrm;
  Vec3 bin;
  /** Bare radius, `s` metres from the knuckle. */
  double radius(double s) const;
  Skin skin(double s) const;
  /** A point on the finger `grow` metres outside the skin; angle 0 is the back of the finger. */
  Vec3 on(double s, double angle, double grow) const;

  /** The knuckle, and the stations of the body's own finger (`body::finger`): distance from the knuckle and radius, up to where its rounded tip starts. */
  Vec3 base;
  std::array<V2, 10> st;
  double tc;
  /** The hand's bone, and the finger's three. */
  std::array<Bone, 4> bones;
};
Digit digit(const Ctx& c, Finger name, double sgn);

/** A tube round part of a finger: `st` lists distance from the knuckle and gap from the skin. */
void fingerTube(Ctx& c, const Str& channel, const Digit& dg, const List<V2>& st, int cols, Opt<double> rigidAt = {});
/** The first joint of a glove finger, cut off with a rolled hem: the rest of the finger stays bare. */
void fingerSleeve(Ctx& c, const Str& channel, const Digit& dg, double end, double grow);
/** One plate of finger armour, riding on a single bone. */
void fingerLame(Ctx& c, const Str& channel, const Digit& dg, double a, double b, double grow);
/** Finger armour over a glove, a plate to each bone. In the look of flat triangles the last is a cap over the tip: as short as it is it was lost in the cut, and the glove came out of it. */
void fingerPlates(Ctx& c, const Str& channel, const Digit& dg, double grow);
/** How far off the hand the glove lies that carries them: in that look under it, or its corners stood out between two plates. */
inline double underPlates(const Ctx& c) { return c.facet ? -0.0015 : 0.0016; }
/** A seam along a glove finger, `angle` round from its back. */
void fingerSeam(Ctx& c, const Str& channel, const Digit& dg, double angle, double grow, double from = 0.002);

// ---- hands and cuffs -----------------------------------------------------------------

/** A fitted glove hand: palm shell plus jointed fingers and thumb. */
void hand(Ctx& c, const Str& channel, Side side, double sgn, double off = PALM, double grow = GROW);
/** Fourchette seams down both sides of every finger, and one along the thumb. */
void fingerSeams(Ctx& c, const Str& channel, double sgn, double grow = GROW);
/** The three "points": lines of stitching fanning over the back of the hand. */
void points(Ctx& c, const Str& channel, Side side, double off);
/** The sleeve of a glove on the forearm: `len` metres up from the wrist, closing in to the hand. */
void cuff(Ctx& c, const Str& channel, Side side, double len, const Off& off, double lip = 0.004, double to = PALM + 0.0008);
/** A strap round the wrist that buckles on the back of it. */
void wristStrap(Ctx& c, const Str& strapCh, const Str& buckleCh, Side side, double at, double width, double base, double theta = gloves::BACK);
/** A pair of lace holes either side of an angle on the forearm. */
LaceRow armRow(const Tube& arm, double t, double theta, double half, double off);

List<Cover> gloveCovers(const Ctx& c, double len, bool hands = true);

/** How far up the arm the long gloves go. */
inline double longLen(const Ctx& c) { return c.d.wristX - c.d.elbowX + 0.07; }
inline constexpr double GAUNTLET_LEN = 0.15;
struct BracerSpan { double len, end; };
/** How long a bracer is, and how far from the wrist it ends. */
inline BracerSpan bracerSpan(const Ctx& c) { const double fore = c.d.wristX - c.d.elbowX; return {fore * 0.74, 0.014}; }

namespace gloves {

inline constexpr Vec3 X{1, 0, 0}, Y{0, 1, 0};
using boots::sideBone;

using parts::handScale, parts::PALM, parts::GROW, parts::PALMSIDE, parts::sleeveGap, parts::Digit, parts::digit, parts::fingerTube, parts::fingerSleeve, parts::fingerLame, parts::fingerPlates, parts::underPlates, parts::fingerSeam;
using parts::hand, parts::fingerSeams, parts::points, parts::cuff, parts::wristStrap, parts::armRow, parts::gloveCovers, parts::longLen, parts::GAUNTLET_LEN, parts::BracerSpan, parts::bracerSpan;

}  // namespace gloves

}  // namespace fx::parts
