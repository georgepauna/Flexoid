// Clothes of the desert towns and the road between them (src/parts/caravan.ts), as other files use it.
#pragma once
#include "boots.h"
#include "util.h"

namespace fx { struct FlexoidConfig; }

namespace fx::parts {

/** People of the desert towns and the road between them. (The caravaneer, the coffee seller and the porter are in historic, nations and everyday.) */
const Named<FlexoidConfig>& CARAVAN_PRESETS();

struct GirdleShawl { double knot = FRONT - 0.5, drop = 0.2, fat = 0.0085; };
/** A shawl folded and wound round the waist: a thick soft roll with the lines of its folds, and an end that hangs with a fringe. */
void girdleShawl(Ctx& c, const Str& channel, const Str& fringe, double lo, double hi, double off, const SkirtOpts& shape, const GirdleShawl& o = {});
/** The tip of a turned-up toe, where a bead, a bell or a tuft is sewn. */
Vec3 toeTip(const Shoe& sh);

}  // namespace fx::parts
