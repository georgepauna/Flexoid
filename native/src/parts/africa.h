// Clothes of the kingdoms south of the desert (src/parts/africa.ts), as other files use it.
#pragma once
#include "util.h"

namespace fx { struct FlexoidConfig; }

namespace fx::parts {

/** Kingdoms south of the desert. (The Marketwoman, the Marketqueen and the Elder are in nations.) */
const Named<FlexoidConfig>& AFRICA_PRESETS();

/** A cowrie: a small pale shell with a dark slit down it. */
void cowrie(Ctx& c, const Vec3& p, const Vec3& n, const Vec3& up, const Skin& s, double k = 1);

}  // namespace fx::parts
