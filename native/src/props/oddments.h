#pragma once
#include "base.h"

namespace fx::props {

/** Where the keys of the typewriter are over the table it stands on (up, ahead of its front edge). */
inline constexpr struct { V2 keys{0.075, 0.09}; } TYPEWRITER;

/** How long the stick of a signal flag is past the fist, and its cloth. */
inline constexpr struct { double stick = 0.5, cloth = 0.4; } SIGNALFLAG;

/** The leaf blower's mouth from the fist, and the place on its tube for the other hand. */
inline constexpr struct { V3 mouth{0, -0.2, 0.98}; } LEAFBLOWER;

/** The ard, as the plough is measured: how high its one handle stands, how far ahead its point is. */
inline constexpr struct { double tall = 0.92, apart = 0.54, share = 0.72; } ARD;

/** The blowpipe of a glass maker: its mouthpiece out past the thumb, the middle of the bubble the other way, and the place of the other hand. */
inline constexpr struct { double mouth = 0.2, bubble = -1.12, other = -0.2; } GLASSPIPE;

/** The detonator box: how high the bar of its plunger stands drawn, how far down it goes, and how far apart the fists are on it. */
inline constexpr struct { double bar = 0.62, down = 0.27, apart = 0.24, ahead = 0.34; } DETONATOR;

/** The scooter: how high its bar is over the ground, how far apart the grips are, how high its board is. */
inline constexpr struct { double bar = 0.98, apart = 0.4, board = 0.085; } SCOOTER;

}  // namespace fx::props
