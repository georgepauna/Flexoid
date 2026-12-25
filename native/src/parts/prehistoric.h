// Clothes of the stone age (src/parts/prehistoric.ts), as other files use it.
#pragma once
#include "util.h"

namespace fx { struct FlexoidConfig; }

namespace fx::parts {

/** People of the stone age. */
const Named<FlexoidConfig>& PREHISTORIC_PRESETS();

/** Rough sinew stitches across a seam: short strokes at a slant, down a line of the torso. */
void sinew(Ctx& c, const Str& ink, const Ease& off, double t0, double t1, double theta, int n = 6);

}  // namespace fx::parts
