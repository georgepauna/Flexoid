// Clothes of the north (src/parts/norse.ts), as other files use it.
#pragma once
#include "util.h"

namespace fx { struct FlexoidConfig; }

namespace fx::parts {

/** People of the north: the hall on a winter night, and what stands outside it. (Those of the farms and the harbour are in everyday.) */
const Named<FlexoidConfig>& NORSE_PRESETS();

/** A roll of fur round the brow of a cap, on the frame of its band. */
void furRoll(Ctx& c, const Str& channel, const Mat4& m, const List<V2>& prof, double wild = 1);

}  // namespace fx::parts
