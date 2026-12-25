#pragma once
#include "gait.h"

namespace fx::anim {

/** When what is done in each, seconds. */
inline constexpr struct {
  struct { double ink = 0.5, down = 1.42, off = 1.72, next = 2.2; } Stamp;
  struct { double beat = 0.5; } Ring;
  struct { double dab = 0.75, stroke = 1.6, away = 5.1; } Paint;
  struct { double lift = 0.9, sip = 1.7, down = 3.4; } Tea;
} HEARTH;

const Named<ClipDef>& HEARTH_CLIPS();
/** What of the things themselves is moved. */
const Named<List<GunWork>>& HEARTH_PARTS();
/** What stands where it is done. */
const Named<List<ClipPlace>>& HEARTH_PLACES();
/** The child of `Cradle` on the chest: its middle, its crown to the left elbow and its face up to the one who has it. */
const ClipInfo::Borne& BABY_BORNE();
const Named<List<ClipMark>>& HEARTH_MARKS();

}  // namespace fx::anim
