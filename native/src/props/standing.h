#pragma once
#include "base.h"

namespace fx::props {

/**
 * The great bellows of a forge, from the floor under the pivot of its pole, the smith to +Z. The pole is the handle of
 * `Pump`: 60 cm from the pivot to the bar across its end, 25 degrees up at rest and 52 down from there; behind the pivot
 * it lifts the upper board by a strap, 30 cm back.
 */
inline constexpr struct { double pivot = 1.05, bar = 0.6, up = 25, way = 52, back = 0.3, hinge = -1.1, low = 0.53, shut = 6; } BELLOWS;
/** A cart that is pushed: how big its wheels are, so that they go round by themselves once in a step of `Push` and one part in eight less; `length` is TypeScript's `long`. */
inline constexpr struct { double tall = 1.08, wheel = 0.153, length = 1.16; V2 axles{0.26, 0.9}; } MINECART;
/** The piece that `Fold` folds: how wide and how deep it lies on the table, metres, and how thick. */
inline constexpr struct { double wide = 0.6, deep = 0.46, thick = 0.011; } LINEN;

}  // namespace fx::props
