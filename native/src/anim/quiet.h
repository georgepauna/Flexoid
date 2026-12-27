#pragma once
#include "../base.h"
#include "gait.h"

namespace fx::anim {

/** When the last breath is drawn, when it is out, and when the hand has slid off and nothing moves any more. */
inline constexpr struct { double drawn, full, out, still; } LAST{5.4, 6.5, 9.4, 12};
/** The stone that is laid on a mound (`PileStone`), and bread that is taken (`TakeSlow`): seconds. */
inline constexpr struct { double on, down, round; } LAID{1.45, 3.1, 6};
inline constexpr struct { double half, on, all; } TAKEN{1.3, 3.1, 5.6};

const Named<ClipDef>& QUIET_CLIPS();

}  // namespace fx::anim
