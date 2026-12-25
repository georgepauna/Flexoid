#pragma once
#include "base.h"

namespace fx::props {

/** The stretcher: how far apart its poles are, how long they are from fist to fist (TypeScript's `long`), and how far under the poles whoever lies on it is. */
inline constexpr struct { double apart = 0.58, length = 2.32, lies = 0.035; } STRETCHER;
/** The microscope on its table: where the eye is put, and where the wheel that brings it into focus is, over its foot. */
inline constexpr struct { V3 eye{0, 0.372, -0.142}, wheel{-0.052, 0.128, 0.042}; double tilt = 32; } MICROSCOPE;
/** The blackboard: the middle of it over its foot, how wide and high it is, and where the three words are that are written on it (left to right as they are read, from the one who writes). */
inline constexpr struct { double mid = 1.45, wide = 1.3, high = 0.86, line = 1.5; std::array<V2, 3> words{V2{-0.36, 0.25}, V2{-0.04, 0.25}, V2{0.25, 0.2}}; } BLACKBOARD;

}  // namespace fx::props
