#pragma once
#include "gait.h"

namespace fx::anim {

/** When what is done in each, seconds. */
inline constexpr struct {
  struct { double beat = 1.15; } Churn;
  struct { double out = 0.55, over = 1.5, in = 2.0, back = 3.3; } Weave;
  struct { double grab = 1.05, flat = 2.15, off = 3.05; } Trap;
  struct { double launch = 0.7; } Atlatl;
  struct { double drop = 0.9, push = 1.15, off = 2.7; } Pole;
} TRADES;

const Named<ClipDef>& TRADE_CLIPS();
const Named<List<GunWork>>& TRADE_PARTS();
const Named<List<ClipPlace>>& TRADE_PLACES();
const Named<List<ClipMark>>& TRADE_MARKS();

}  // namespace fx::anim
