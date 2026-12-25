#pragma once
#include "gait.h"

namespace fx::anim {

/** When what is done in each, seconds. */
inline constexpr struct {
  struct { double launch = 0.85; } ShoulderFire;
  struct { double cast = 1.62, read = 2.5, point = 3.3, next = 4.15; } Lots;
  struct { double beat = 1.6; } Censer;
} RITES;

/** The keys of a part that moves all through a clip of `T` seconds: `f` of how far through (0..1) at n + 1 moments. (Whatever clips have such a part take it from here.) */
List<V2> beats(int n, double T, const Fn<double(double u)>& f);

const Named<ClipDef>& RITE_CLIPS();
const Named<List<GunWork>>& RITE_PARTS();
const Named<List<ClipPlace>>& RITE_PLACES();
const Named<List<ClipMark>>& RITE_MARKS();

}  // namespace fx::anim
