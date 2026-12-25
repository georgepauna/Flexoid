// What is worn round the neck (src/parts/neck.ts), as other files use it.
//
// `neck::on`, `neck::strip` and `neck::fringe` share their names with those of other files and are in `neck`.
#pragma once
#include "lie.h"
#include "types.h"
#include "util.h"

namespace fx::parts {

inline constexpr Vec3 FWD(0, 0, 1);

namespace neck {
/** A point `gap` off the torso surface; `n`: the way out of it there. */
Vec3 on(Ctx& c, double t, double theta, double gap, Vec3* n = nullptr);

/** A flat strip of cloth lying down the chest from one torso height to another. */
void strip(Ctx& c, const Str& channel, const Of<double(double f)>& theta, double t0, double t1, double gap, const Fn<double(double f)>& width, double thick = 0.004);
}  // namespace neck

/** The line a flat strip of cloth hangs along down the chest, from one torso height to another, `gap` off the skin (its top layer among that). */
Fallen stripLine(Ctx& c, const Of<double(double f)>& theta, double t0, double t1, double gap);

/** A flat strip of cloth that hangs down the chest: over what stands out furthest and plumb from there. */
Fallen hangStrip(Ctx& c, const Str& channel, const Of<double(double f)>& theta, double t0, double t1, double gap, const Fn<double(double f)>& width, double thick = 0.004);

namespace neck {
/** The end of such a strip, `long_` metres of it: a hem `half` as wide to either side, and a row of `n` tassels hanging from that. */
void fringe(Ctx& c, const Str& channel, const Fallen& l, double long_, int n, double half, double len);
}  // namespace neck

/** A thin band round the neck, for collars and ties to hang from. */
void neckBand(Ctx& c, const Str& channel, double base, double height = 0.003, double width = 0.022);

namespace neck {
using parts::FWD, parts::stripLine, parts::hangStrip, parts::neckBand;
}

}  // namespace fx::parts
