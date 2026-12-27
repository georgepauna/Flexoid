#pragma once
#include "gait.h"

namespace fx::anim {

/** The other ways of going on foot: backwards and sideways, low, lame, dragging a leg, with a load, against one. */
const Named<ClipDef>& AFOOT();
/** How far ahead of whoever pulls (`Drag`) is the place of the one who is pulled along (`Dragged`), both facing one way: metres at 1.75 m. */
inline constexpr double DRAGGED = 0.66;

}  // namespace fx::anim
