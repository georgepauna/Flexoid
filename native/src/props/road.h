#pragma once
#include "base.h"

namespace fx::props {

/** A handle over the top of a load: a grip in the fist at the origin, a post down to the top at each end of it. `top` is the load's top in its standing frame, `drop` the fist's height there. */
void grip(Sink& handle, Sink& post, const Skin& sk, const Mat4& at, double top, double drop, double hand, double half = 0.055);

/** The extinguisher, standing: how far the fist on its lever is over its foot, and where the other hand has the horn (to the left of the one who carries it, up from the foot, ahead). */
inline constexpr struct { double drop = 0.5; V3 horn{0.085, 0.33, 0.14}; } EXTINGUISHER;

}  // namespace fx::props
