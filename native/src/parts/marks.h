// Lines and patches on the skin itself (src/parts/marks.ts), as other files use it.
#pragma once
#include "types.h"
#include "util.h"

/**
 * What is on the skin itself: seams, paint. It is drawn a hair over the bare body and nowhere else: the slot is built
 * last, so a part of it knows what the clothes cover (`Ctx::under`), and a line that runs in under a hem stops there.
 */
namespace fx::parts {

/** How far over the skin a mark lies. */
inline constexpr double ON_SKIN = 0.0006;

/** The stretches of `lo`..`hi` along a tube that are bare. */
List<V2> bare(Ctx& c, TubeName tube, double lo, double hi);

/**
 * Lines on the skin, each from (t0, theta0) to (t1, theta1) on a tube: drawn where the body is bare, on the skin as the
 * body has it (over its muscle), and a ring round a limb only if the limb is bare there.
 */
void skinLines(Ctx& c, const Str& channel, TubeName tube, const List<Stroke>& list, double width = 0.0021);

/**
 * A patch of paint on the skin: between two angles, `from`..`to` along the tube (either may lean with the angle, for a
 * slash), drawn only if the body is bare there.
 */
void skinPatch(Ctx& c, const Str& channel, TubeName tube, const Of<double(double theta)>& from, const Of<double(double theta)>& to, const V2& theta, double cols = 8);

/** The seams of a made body (`panels`): round every joint, down the breastbone and the back, across the belly, and from under each eye to the jaw. */
void seams(Ctx& c, const Str& channel);

}  // namespace fx::parts
