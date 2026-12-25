#pragma once
#include "base.h"

namespace fx::props {

/** The stamp: how far its face is under the fist that has the handle. */
inline constexpr double STAMP = 0.085;
/** The megaphone's mouthpiece, where the lips are: as far out past the thumb as the head of a microphone. */
inline constexpr struct { V3 mouth{0, 0.088, 0}, along{0, -0.62, 0.785}; } MEGAPHONE;
/** The palette: where its paints are to be had, in its own frame: the middle of the ring of them. */
inline constexpr struct { V3 wells{0.02, 0.12, 0.0}; } PALETTE;
/** The easel's canvas: where its middle is above the floor and how far it leans back, how big it is. */
inline constexpr struct { double mid = 1.24, lean = 8, wide = 0.62, high = 0.5; } EASEL;

}  // namespace fx::props
