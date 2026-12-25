// Clothes of the steppe (src/parts/steppe.ts), as other files use it.
#pragma once
#include "tops.h"
#include "util.h"

namespace fx { struct FlexoidConfig; }

namespace fx::parts {

/** Riders of the steppe. (The herder and the lancer are in nations.) */
const Named<FlexoidConfig>& STEPPE_PRESETS();

struct LapStrip { double W; Line neck; double waist, half; Fn<double(double x, double t)> lift = {}; double from = FRONT + 0.05; int cols = 4; };
/** The edge of a front lapped over the other: a strip from the point of the neck across the breast to the angle `W` at the waist. Returns where its middle lies at a height. */
Fn<double(double t)> lapStrip(Ctx& c, const Str& channel, const Ease& fit, const LapStrip& o);

}  // namespace fx::parts
