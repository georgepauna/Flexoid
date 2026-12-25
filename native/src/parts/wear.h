// Wear and tear over any clothes (src/parts/wear.ts), as other files use it.
#pragma once
#include "types.h"
#include "util.h"

namespace fx::parts {

namespace wear {
using Gap = Fn<double(double theta, double t)>;
}

/** Thread: a row of short stitches. */
void ticks(Ctx& c, const Str& thread, const Tube& tube, const wear::Gap& gap, const List<Stroke>& list);

/** A patch sewn on with big stitches all round. `w` is its width in radians, `h` its height in metres. */
void sewnPatch(Ctx& c, const Str& cloth, const Str& thread, const Tube& tube, double t, double theta, double w, double h, double r, const wear::Gap& gap);

/** A rip stitched shut: the line of the tear, and cross stitches pulling it closed. It runs from (t0, a0) to (t1, a1). */
void mend(Ctx& c, const Str& tear, const Str& thread, const Tube& tube, double t0, double a0, double t1, double a1, double r, const wear::Gap& gap);

/** Tape wound round a limb: a few turns, none quite on top of the last. */
void taped(Ctx& c, const Str& channel, const Tube& tube, double t, double gap, int turns = 2, double width = 0.024);

struct Unworn { bool armsFree, kneesFree, thighsFree; };
/** Which joints nothing is strapped over. */
Unworn free(Ctx& c);

/** Where a mend can go: gaps over the worn clothes or the bare skin, or none (an empty one) where plate or strapped gear has the place. */
struct Cloth { wear::Gap torso, thigh, shin, upper, fore; };
Cloth cloth(Ctx& c);

inline const ChannelDef PATCH_A{.label = "Patches", .color = "#8a6b47", .kind = "cloth"};
inline const ChannelDef PATCH_B{.label = "Odd patch", .color = "#58707c", .kind = "denim"};
inline const ChannelDef THREAD{.label = "Thread", .color = "#b4502c", .kind = "cloth"};
inline const ChannelDef TEAR{.label = "Tears", .color = "#1b1613", .kind = "felt"};
inline const ChannelDef TAPE{.label = "Tape", .color = "#a9adb0", .kind = "plastic"};

void patches(Ctx& c, bool few = false);
void mends(Ctx& c, bool few = false);
void tapes(Ctx& c, bool few = false);

}  // namespace fx::parts
