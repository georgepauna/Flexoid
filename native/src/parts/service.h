// The uniformed services of now (src/parts/service.ts), as other files use it.
#pragma once
#include "tops.h"
#include "types.h"
#include "util.h"

namespace fx::parts {

/** The channels of a flapped pocket: its bag and flap, the drawn edge, and the button on it (empty: none). */
struct FlapPocket { Str bag, ink, button = {}; };
/** A flapped pocket on a breast or a skirt of a jacket: the bag, its flap with a drawn edge, and a button on it. `th` is its middle, `w` half its width in radians. */
void flapPocket(Ctx& c, const FlapPocket& ch, double t0, double t1, double th, double w, const tops::Fit& fit, double flap = 0.3);

/** A strap on each shoulder from the sleeve seam in to the collar, buttoned at the collar end. */
void epaulettes(Ctx& c, const Str& channel, const Str& buttons, const tops::Fit& fit);

}  // namespace fx::parts
