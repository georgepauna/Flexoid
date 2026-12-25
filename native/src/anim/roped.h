#pragma once
#include "gait.h"

namespace fx::anim {

/** The beast of `Lead`: where the ring of its halter is. The mark of `Lasso`: the neck the noose comes over. The edge the hook of `ThrowHook` bites on. Where the hose of `Hose` lies behind the feet, and where the net of `CastNet` comes down. */
inline constexpr struct {
  V3 halter{-0.42, 1.28, -0.95}, neck{0, 1.42, 4.6}, edge{0, 4.4, 3.1}, hose{-0.42, 0.035, -2.1}, water{0.1, 0.32, 3.5};
  /** The bit of the mount of `Ride`, either side; and the ring of its harness before the dash of a cart, `DriveCart`. */
  V3 bit{0.075, 1.36, 1.16}, ring{0.17, 0.86, 1.12};
} ROPE_ENDS;
/** When the hand lets go in each of the throws, seconds. */
inline constexpr struct { double stone = 2.02, noose = 2.62, hook = 2.3, net = 1.34; } ROPE_THROWS;
/** What is whirled in them, and how (`ClipInfo.whirl`): the hand goes round a small ring a little ahead of the rope it swings. */
struct Whirls { ClipWhirl Sling, Lasso, ThrowHook; };
const Whirls& WHIRLS();

const Named<ClipDef>& ROPED();

}  // namespace fx::anim
