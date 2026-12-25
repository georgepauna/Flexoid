#pragma once
#include "gait.h"

namespace fx::anim {

/** A way in the character's space as the head has it, which is bent forward and turned to its left by so many degrees: a place given from the mouth turns with it. */
V3 headed(const V3& v, double bent, double turned);

/** When what is done in each, seconds. */
inline constexpr struct {
  struct { double toss = 0.94, hit = 1.62; } Serve;
  struct { double hit = 1.62; } Swing;
  struct { double in = 0.98, home = 1.6, lets = 2.25; } Flag;
  struct { std::array<V2, 3> words{V2{0.95, 1.95}, V2{2.2, 3.15}, V2{3.75, 4.5}}; double dot = 4.72; } Chalk;
  struct { V2 drops{0.95, 2.45}; } Drip;
} ARTS;

const Named<ClipDef>& ARTS_CLIPS();
const Named<List<GunWork>>& ARTS_PARTS();
const Named<List<ClipPlace>>& ARTS_PLACES();
const Named<List<ClipMark>>& ARTS_MARKS();

}  // namespace fx::anim
