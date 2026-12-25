// Clothes of the iron age (src/parts/ironage.ts), as other files use it.
#pragma once
#include "tops.h"
#include "util.h"

namespace fx { struct FlexoidConfig; }

namespace fx::parts {

/** People of the iron age: the hill fort on a feast day. (Those of its farms and roads are in everyday.) */
const Named<FlexoidConfig>& IRONAGE_PRESETS();

inline constexpr const char *BRONZE = "#b8873f", *GOLD = "#d0a53e";
/** A slit at the throat, bound along both edges and tied with a thong. */
void throatSlit(Ctx& c, const Str& trim, const Str& thong, const Line& neck, const Ease& fit, double deep = 0.075);
/** The folds a bloused wool body falls in: the pull lines of a tunic above its belt, front and back. */
void woolFolds(Ctx& c, const Ease& fit);

}  // namespace fx::parts
