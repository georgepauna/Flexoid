// Clothes of the old Americas (src/parts/americas.ts), as other files use it.
//
// `americas::fringe` shares its name with that of the neck and is in `americas`; the rest is in `parts` itself, and can be said either way.
#pragma once
#include "util.h"

namespace fx { struct FlexoidConfig; }

namespace fx::parts {

/** People of the old Americas. */
const Named<FlexoidConfig>& AMERICAS_PRESETS();

namespace americas {
struct FringeOpts { V2 theta{0, TAU}; int n = 44; /** The length of the tube, where it is not the trunk. */ Opt<double> L = {}; };
/** A fringe of cut thongs hanging from a line round a tube: `n` of them to the sweep, every other one short. */
void fringe(Ctx& c, const Str& channel, const AnyTube& tube, const Of<double(double theta)>& at, double len, double dir, const Ease& off, const FringeOpts& o = {});
}  // namespace americas

/** Where on a skirt `more` metres longer than `o` its fringe begins: a finger above the edge of the hide it hangs from, and no higher, or it comes through the hide in a stride. */
inline double fringeFrom(const SkirtOpts& o, double more) { return (o.top - o.hem - 0.006) / (o.top - o.hem + more); }

struct FeatherIn { Str blade, tip = {}, quill = {}; };
/** One feather: a flat blade on a quill, its tip in another colour, from `p` along `up` (they fan out by the way each one leans). */
void feather(Ctx& c, const FeatherIn& o, const Vec3& p, const Vec3& up, const Vec3& side, double len, double w, const Vec3& bend, const SkinAlong& skin, double from = 0.12);

namespace americas {
using parts::fringeFrom, parts::FeatherIn, parts::feather;
}

}  // namespace fx::parts
