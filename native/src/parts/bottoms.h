// Trousers, shorts and skirts (src/parts/bottoms.ts), and what trousers of other files are finished with.
//
// `bottoms::buckle` and `bottoms::Off` share their names with those of other files and are in `bottoms`; the rest is in `parts`
// itself, and can be said either way.
#pragma once
#include "types.h"
#include "util.h"

namespace fx::parts {

/** Leg-tube angle of the outer side of a leg (sgn +1 = left leg). */
inline double outer(double sgn) { return sgn > 0 ? 0 : 180 * DEG; }

struct LegLines { bool knee = true, stack = false, seam = true; };
/**
 * The drawn lines of a trouser leg: the outer seam, whiskers at the hip crease,
 * folds behind and around the knee and, for long legs, the stack at the ankle.
 */
void legLines(Ctx& c, const Str& ink, const Tube& tube, double sgn, const Ease& off, double end, const LegLines& o = {});

struct Tailoring {
  bool loops = false, back = true, front = true;
  /** The channel its lines are drawn in; none, and the openings are piped in the cloth's own. */
  Str ink = {};
};
/** What makes trousers read as trousers: a fly, belt loops, hip and seat pockets. */
void tailoring(Ctx& c, const Str& channel, double top, const Off& base, const Tailoring& o = {});

namespace bottoms {

/** The gap of a garment by how far along the piece (k), the angle and the place on the tube: always a function. */
using Off = Fn<double(double k, double theta, double t)>;

/** A plate buckle with its bar on the front of a belt whose middle is at `t`. */
void buckle(Ctx& c, const Str& channel, double t, double offset, double size = 1);

using parts::outer, parts::LegLines, parts::legLines, parts::Tailoring, parts::tailoring;

}  // namespace bottoms

}  // namespace fx::parts
