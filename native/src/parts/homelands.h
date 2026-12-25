// Clothes of many homelands (src/parts/homelands.ts), as other files use it.
#pragma once
#include "tops.h"
#include "util.h"

namespace fx { struct FlexoidConfig; }

namespace fx::parts {

const Named<FlexoidConfig>& HOMELAND_PRESETS();

/** A hood lying on the back: a pouch between the shoulders and a thick rim round the neck, with a ruff of fur on it if there is a channel for one (`ruff`). */
void restingHood(Ctx& c, const Str& channel, const Line& neck, double O, const Str& ruff = {}, double size = 1);

}  // namespace fx::parts
