// Clothes seen everywhere (src/parts/fixtures.ts), as other files use it.
#pragma once
#include "util.h"

namespace fx { struct FlexoidConfig; }

namespace fx::parts {

const Named<FlexoidConfig>& FIXTURE_PRESETS();

/** A hard shell round the whole head: how far out it lies from each point of the skull, `pad` metres (of head) thick at its poles. */
Ease eggShell(Ctx& c, double pad = 0.034);

}  // namespace fx::parts
