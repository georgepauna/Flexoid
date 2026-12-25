// Capes and cloaks (src/parts/capes.ts), and what lies on the shoulders and hangs down the back of other files too.
#pragma once
#include "types.h"
#include "util.h"

namespace fx::parts {

/** How far the worn top stands off the torso, so cloaks and packs sit on it, not in it. */
double topGap(Ctx& c);

/**
 * The shoulder joint is a ball that cloth and straps have to stay off however
 * the arm turns: this pushes a point out of both. It moves the point it is given, and gives it back.
 */
struct ShoulderClear {
  double shX = 0, shoulderY = 0, ballR = 0;
  Vec3& operator()(Vec3& p, double extra = 0) const;
  Vec3 operator()(Vec3&& p, double extra = 0) const { return (*this)(p, extra); }
};
ShoulderClear shoulderClear(Ctx& c, double gap);

/**
 * The line a cloth hangs along behind the body: it touches the shoulder
 * blades and falls straight from there instead of following the waist in. If
 * the seat sticks out further it is drawn taut from the one to the other: a
 * step out over the seat was a sharper bend than the lining, with half the
 * rows of the cloth, could follow, and it came through as a belt.
 * Returns a depth (positive, behind).
 */
Fn<double(double y)> backLine(Ctx& c);

/** Blend down the cape chain by height, so the cloth bends as one curve. */
Fn<Skin(double y)> capeSkin(Ctx& c);

struct CloakSpec {
  /** Height of the hem above the floor. */
  double hemY = 0;
  /** Half-width at the hem (the top follows the shoulders). */
  double hemW = 0;
  double folds = 0;
  double foldDepth = 0;
  /** How much the cloth leans away from the body per metre of drop. */
  double lean = 0;
  /** Per-column length factor (1 = full length): ragged or scalloped hems. */
  Fn<double(double a)> hemFn = {};
  double cols = 26;
  /** Channel for the drawn fold lines (none: no lines). */
  Str ink = {};
  /** Skip the shoulder yoke (a cowl or collar takes its place). */
  bool noYoke = false;
  /** Extra stand-off, for a second layer over another cloak. */
  double over = 0;
  /** The part of the width that is cloth at all: something slung from one shoulder ends beside the spine. */
  V2 span{-1, 1};
};

struct Cloak {
  /** Point on the cloth: a = -1 (right edge) … +1 (left edge), v = 0 (yoke) … 1 (hem). */
  Fn<Vec3(double a, double v, double inset)> point;
  /** Point on the shoulder yoke, `extra` metres above it. */
  Fn<Vec3(double t, double theta, double extra)> yoke;
  /** Lower edge of the yoke around the body. */
  Fn<double(double theta)> edge;
  /** Keep a point off the shoulder joints. */
  ShoulderClear clear;
  double gap = 0;
};

/**
 * A cape: a yoke that sits on the shoulders around the neck, and a lined
 * sheet that hangs from its back edge down the cape bones.
 * (What it gives is good for as long as the part is being built.)
 */
Cloak cloak(Ctx& c, const Str& main, const Str& lining, const CloakSpec& s);

/** Brooch at the throat: a domed disc with a raised rim. */
void clasp(Ctx& c, const Str& channel, const Cloak& k, double r = 0.017, double theta = FRONT);

double calfHem(const Ctx& c);

/** A cloak whose hood is up or lies on the back: the cloak itself. */
Cloak hoodedCloak(Ctx& c);

namespace capes {
using parts::topGap, parts::ShoulderClear, parts::shoulderClear, parts::backLine, parts::capeSkin, parts::CloakSpec, parts::Cloak, parts::cloak, parts::clasp, parts::calfHem, parts::hoodedCloak;
}  // namespace capes

}  // namespace fx::parts
