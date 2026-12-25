#pragma once
#include "base.h"

namespace fx::props {

/** The rocket launcher on the shoulder: the tube's line over the fist, how far it goes ahead and behind, where the shoulder is under it, and the other hand's grip. */
inline constexpr struct { double up = 0.115, ahead = 0.42, behind = -0.62; V3 rest{0, 0.058, -0.24}, fore{0, 0, 0.17}; } LAUNCHER;

}  // namespace fx::props
