#pragma once
#include "gait.h"

namespace fx::anim {

/** Words for places and ways that several files of clips have (`using arts::add;`). */
namespace arts {

/** How much taller the body is than the usual one, -1 (1.55 m) to 1 (1.95 m). */
double tall(const Pose& p);
/** `a + b * k`. */
V3 add(const V3& a, const V3& b, double k = 1);
/** The way square to both. */
V3 across(const V3& a, const V3& b);
/** A way through the world, a place at a time: `path({{0, {0, 1, 0.3}}, {0.4, {0, 1.2, 0.3}}})`. */
struct Stop { double t = 0; V3 at{}; };
Fn<V3(double t)> path(const List<Stop>& stops);

}  // namespace arts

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
