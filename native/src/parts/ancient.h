// Clothes of the ancient world (src/parts/ancient.ts), as other files use it.
#pragma once
#include "tops.h"
#include "util.h"

namespace fx { struct FlexoidConfig; }

namespace fx::parts {

const Named<FlexoidConfig>& ANCIENT_PRESETS();

/** Cloth pulled up through a belt and let fall over it: the gap of a bodice that blouses out above the waist. */
Ease bloused(Ctx& c, double O, double waist, double full = 0.008);
/** A round brooch on each shoulder, where a pinned garment is held together. */
void shoulderPins(Ctx& c, const Str& channel, const StrapLine& line, double off, double r = 0.014);
/** A cord tied round the waist, knotted a little off the middle with two ends hanging. */
void girdle(Ctx& c, const Str& channel, double at, double off, double r = 0.0042, double tails = 0.1);

}  // namespace fx::parts
