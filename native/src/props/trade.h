#pragma once
#include "base.h"

namespace fx::props {

/** The brace: under the pad in the left fist, how far out its crank is and where, and the point of the bit. */
inline constexpr struct { double out = 0.095, from = -0.12, to = -0.21, tip = -0.42; } BRACE;

/** The bench plane: its sole under the fist, and its front knob. */
inline constexpr struct { double sole = 0.074; V3 knob{0, -0.006, 0.158}; } PLANE;

/** The file: how far its end is past the thumb, where the other hand has it. (TypeScript's `FILE`, which is a word of C's.) */
inline constexpr double FILE_END = 0.3;

/** The loom: where the web is woven, the rod the threads are lifted by and how far it comes out, half as wide as its web. */
inline constexpr struct { double fell = 1.03, rod = 1.2, way = 0.1, half = 0.42, z = 0; } LOOM;

/** The potter's wheel: how high the clay stands on it, how far the wall of the pot is drawn up, how wide the pot is. */
inline constexpr struct { double top = 0.63, rise = 0.07, r = 0.07, h = 0.105; } POTTERSWHEEL;

/** The gold pan: from the rim in the right fist to its middle, how deep. */
inline constexpr struct { double r = 0.19, deep = 0.07; } GOLDPAN;

/** The punt pole: how far it goes below the fist to its shoe, and above it. */
inline constexpr struct { double foot = -2.2, top = 2.1; } PUNTPOLE;

/** The tiller: how high its end is where the hand has it, how far ahead of the rudder (TypeScript's `long`), how far it goes over either way (degrees). */
inline constexpr struct { double tall = 0.86, length = 1.05, over = 24; } TILLER;

}  // namespace fx::props
