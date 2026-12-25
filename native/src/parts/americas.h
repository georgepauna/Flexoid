// Clothes of the old Americas (src/parts/americas.ts), as other files use it.
#pragma once
#include "util.h"

namespace fx { struct FlexoidConfig; }

namespace fx::parts {

/** People of the old Americas. */
const Named<FlexoidConfig>& AMERICAS_PRESETS();

struct FeatherIn { Str blade, tip = {}, quill = {}; };
/** One feather: a flat blade on a quill, its tip in another colour, from `p` along `up` (they fan out by the way each one leans). */
void feather(Ctx& c, const FeatherIn& o, const Vec3& p, const Vec3& up, const Vec3& side, double len, double w, const Vec3& bend, const SkinAlong& skin, double from = 0.12);

}  // namespace fx::parts
