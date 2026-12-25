#pragma once
#include "base.h"

namespace fx::props {

/** A thing made standing up (a lathe's axis, a height) in the frame a hung thing has: what was up is -Z, and it stands `drop` under the fist. */
inline Mat4 hung(double drop) { return xf({0, 0, drop}, {-90 * DEG, 0, 0}); }

/** A bail: a hoop from an ear at the front of a rim to one at the back, `half` apart, up over the top to the fist, which is `rise` over the rim. */
List<Vec3> bail(double half, double rise, int n = 14);

/** The wooden pail the bucket is: how high, and its half width at the foot and at the rim. */
inline constexpr struct { double h = 0.26, r0 = 0.105, r1 = 0.135; } PAIL;

/** A pail of twelve staves and two hoops with water in it (`main`, `trim`, `water`), standing at `at` with y up from its foot; `k` its size against the bucket's. */
void pail(const ToSink& m, const Skin& sk, const Mat4& at, int worn, double k = 1);

/** The lines a sack is drawn on, as it lies on the one who carries it (x to the left, y up, z ahead, from the fist), and the turn into the grip. */
struct SackLines {
  Mat4 G;
  /** the shoulder joint from the fist, the top of the shoulder the neck lies on, and the back the sack lies against */
  V3 J{}, crest{};
  double back = 0;
  /** (as long from the fist to its foot for any body, so that it stands as high: what a bigger shoulder takes of it, its neck is longer by) */
  double LONG = 0;
  Vec3 D(double x, double y, double z) const { return Vec3(x, y, z).applyMatrix4(G); }
};
SackLines sackLines(double k);

/** The tied sack for a clip that is done at one: how far its cord is over its foot, and where a fist has a shoulder of it from the cord (the other one at -x). */
inline constexpr struct { double tie = 0.54; V2 shoulder{0.075, 0.47 - 0.54}; } GRAINSACK;

/** The datapad's size and where its middle is from the grip point: for the sleeve that keeps one (`scifi.cpp`). */
inline constexpr struct { double w = 0.104, h = 0.142, deep = 0.0084; V2 at{0.052, 0.015}; } DATAPAD;

/** The hand telescope along the fist: its eyepiece ends this far out past the thumb (+Y), its big glass this far the other way. */
inline constexpr struct { double eye = 0.16, far = 0.14; } TELESCOPE;

/** The hand gauge from the fist: where the middle of its dial's face is, how big the dial is, and where its probe ends. */
inline constexpr struct { V3 face{0, 0.108, 0.02}; double r = 0.043, top = 0.205; } GAUGE;

/** The bottle along the fist that has it by the neck: its mouth is this far out past the thumb (+Y), its foot this far the other way. */
inline constexpr struct { double mouth = 0.1, foot = 0.22; } BOTTLE;

/** The hand scanner from the fist: the middle of its screen is where the gauge has its dial (`GAUGE.face`), so what reads the one reads the other; how wide and high the screen is, and where its aerial ends. */
inline constexpr struct { V3 face = GAUGE.face; double w = 0.074, h = 0.05, top = 0.2; } SCANNER;

}  // namespace fx::props
