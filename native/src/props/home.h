#pragma once
#include "base.h"

namespace fx::props {

/** The wash tub on its stool: how high its rim is, how far across; the board in it leans from the near side, its top this high and this far to the front (its -Z). */
inline constexpr struct { double rim = 0.74, across = 0.62, stool = 0.4, water = 0.68; struct { double top = 0.98, foot = 0.5, near = 0.24, far = 0.02; } board; } WASHTUB;
/** The clothes iron: how far its sole is under the fist that has its handle, and how long that is (TypeScript's `long`). */
inline constexpr struct { double sole = 0.105, length = 0.19; } IRON;
/** The drop spindle: how far its whorl and its foot are under the hand that has the wool. */
inline constexpr struct { double whorl = 0.5, foot = 0.68; } SPINDLE;
/** The needles of `Knit`: how far their points are out past the fist. */
inline constexpr double NEEDLE = 0.15;
/** The comb, and the brush: how far past the thumb the middle of the teeth is, and how far to the palm's side their points are. */
inline constexpr struct { double at = 0.105, teeth = 0.03; } COMB;
/** The razor: how far past the thumb the middle of its blade is, and how far to +Z its edge. */
inline constexpr struct { double at = 0.085, edge = 0.02; } RAZOR;
/** The hand bell: how far its mouth is out past the thumb. */
inline constexpr double HANDBELL = 0.175;
/** The swaddled child: how long it is (TypeScript's `long`), and how thick through the middle. */
inline constexpr struct { double length = 0.5, thick = 0.15; } BABY;

}  // namespace fx::props
