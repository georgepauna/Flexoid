#pragma once
#include "../base.h"
#include "gait.h"

namespace fx::anim {

/** How far ahead of whoever carries them, and facing them, the one who is carried has their own spot of floor (`CarryBody`, `CarriedBody`), metres. */
inline constexpr double SLUNG_OVER = 0.42;
/** How far apart two stand who waltz, metres. */
inline constexpr struct { double apart = 0.46, beat = 0.6; } WALTZ;

/** When what is done in `Fold`, `Auction` and `Dress`, seconds. */
inline constexpr struct {
  struct { double take = 0.5, over = 1.45, near = 2.1, up = 3.0, pat = 3.45; } Fold;
  struct { V2 calls{0.7, 2.3}; double up = 3.7, falls = 4.24; } Auction;
  struct { double up = 1.12, on = 1.6, tug = 2.0, set = 2.85; } Dress;
} COMPANY;

const Named<ClipDef>& COMPANY_CLIPS();

/** What of the linen `Fold` moves, and when. */
const Named<List<GunWork>>& COMPANY_PARTS();
const Named<List<ClipPlace>>& COMPANY_PLACES();
const Named<List<ClipMark>>& COMPANY_MARKS();

}  // namespace fx::anim
