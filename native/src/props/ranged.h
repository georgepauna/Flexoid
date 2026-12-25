#pragma once
#include "arms.h"
#include "base.h"

namespace fx::props {

/** The guard round a trigger, and the trigger in it: under a long gun's action, just ahead of the fist. */
void guard(Sink& sink, const Skin& sk);

/** A crossbow: how wide its bow is, where the string is on the nut and where between the ends of the bow when it is let go, and the far end of the stirrup it is stood on. */
inline constexpr struct { double wide = 0.62, nut = 0.21, slack = 0.56, foot = 0.785; } CROSSBOW;

/** A musket stood on its butt: where that ends, where the middle of its ramrod is and how long it is (TypeScript's `long`), where a fist has that, and the line and the mouth of its barrel. */
inline constexpr struct { double butt = -0.349; V3 rod{0, RIFLE.muzzle[1] - 0.03, 0.5}; double length = 0.66, hold = 0.775, bore = RIFLE.muzzle[1] + 0.004, mouth = 0.92; } MUSKET;

/** The bow of `Shoot`: half its length, how far its string is from the grip when braced, how far the arrow is over the middle of the fist, and how far the string comes back at full draw. */
inline constexpr struct { double half = 0.72, brace = 0.16, nock = 0.046, reach = 0.6; } BOW;

/** An arrow from its nock along `at`'s +Y: a shaft, three feathers, a head. */
void arrow(Sink& shaft, Sink& fletch, Sink& point, const Skin& sk, const Mat4& at, double len = 0.78, int worn = 0);

/** The blowpipe: how far its mouth end is out past the thumb, and how far the other hand holds it down the pipe from the fist. */
inline constexpr struct { double mouth = 0.09, fore = 0.3; } BLOWPIPE;

}  // namespace fx::props
