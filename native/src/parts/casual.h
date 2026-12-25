// Everyday clothes of the present day (src/parts/casual.ts), as other files use it.
#pragma once
#include "tops.h"
#include "util.h"

namespace fx { struct FlexoidConfig; }

namespace fx::parts {

/** What a coat with sleeves hides of the body, to the wrists or to `sleeve` on the arm. */
List<Cover> coatCovers(Ctx& c);
List<Cover> coatCoversTo(Ctx& c, double sleeve);

struct LongCoatOpts { double length, flare; Line neck; double O; Opt<double> sleeve = {}; };
struct LongCoat { Ease fit; SkirtOpts shape; double waist; Ease sl; };
/** A coat that closes to the neck and has a skirt below the waist: the body, the skirt, the sleeves. Gives back what the rest is laid on. */
LongCoat longCoat(Ctx& c, const LongCoatOpts& o);

}  // namespace fx::parts
