#pragma once
#include "gait.h"

namespace fx::anim {

/**
 * A hand into a pocket, a pouch or a bag, and out with what was in it; and the same back. The place is a carry
 * point as a scabbard's is (`.space = "carry"`), a hand's length inside the mouth: the hand comes to the mouth, goes
 * in along the way out the point gives, closes on the thing (`reach`), and brings it out (`take`) to where a thing
 * just taken is had, at the waist with the eyes on it. Putting it away is the same run backwards (`stow`, `release`).
 */

/** The fingers under a thing that fills the hand and lies along them: a phone, a flask, a purse. */
inline constexpr double ITEM_CURL = 0.3;

/** Where a thing just taken out is had, and one about to be put away: at the waist in front, the eyes on it. Every take ends here and every put starts here. */
void heldItem(Pose& p, double look = 1);

const Named<ClipDef>& POCKETS();

}  // namespace fx::anim
