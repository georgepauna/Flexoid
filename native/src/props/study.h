#pragma once
#include "base.h"

namespace fx::props {

/** The magnifying glass: the middle of its lens, which `Examine` turns to the eye, and how wide the lens is. */
inline constexpr struct { V3 face{0, 0.098, 0}; double r = 0.04; } MAGNIFIER;
/** The syringe: how far past the grip the point of its needle is. */
inline constexpr struct { double tip = 0.118; } SYRINGE;

}  // namespace fx::props
