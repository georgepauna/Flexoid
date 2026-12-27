#include "stance.h"

namespace fx::animals::quadruped_clips {

using A = ClipContext;

Bearing M(const ClipContext& a) {
  const Manner& m = a.manner;
  return {orElse(m.neck, 0.0), orElse(m.head, 0.0), orElse(m.tail, 0.0), orElse(m.tailRun, 10.0), orElse(m.curl, 0.0), orElse(m.wag, 6.0), orElse(m.wagRate, 0.6), orElse(m.graze, 55.0), orElse(m.bow, 1.0)};
}

void carried(APose& p, const A& a, double run) {
  const Bearing m = M(a);
  p.neck({.up = m.neck}).head({.up = m.head}).tail({.up = lerp(m.tail, m.tailRun, run), .curl = m.curl});
}
Frame frame(const APose& p) {
  const Skel& k = p.skel;
  const Vec3 &s = k.where("LeftUpperArm"), &h = k.where("LeftThigh");
  const double back = s.z - h.z;
  double long_ = 0;
  for (const LegDef& l : k.legs) if (l.kind == "hind") {
    const Vec3* last = nullptr;
    const auto on = [&](const Str& b) { const Vec3& at = k.where(b); if (last) long_ += at.distanceTo(*last); last = &at; };
    for (const Str& b : l.bones) on(b);
    on(l.toe);
    break;
  }
  return {.fore = s.y, .hips = h.y, .back = back, .leggy = min(1.0, s.y / back / 0.88), .room = long_ ? clamp((h.y / long_ - 0.42) / 0.3, 0.3, 1) : 1};
}
void lie(APose& p, double k) {
  const double d = smoothstep(0, 1, k);
  p.lie = d;
  p.sink = 0.015 * d;
  p.leg("H", {.out = 0.2 * d, .ahead = 0.36 * d, .lay = d, .splay = 30 * d});
  p.leg("F", {.out = 0.03 * d, .ahead = 0.52 * d, .lay = d});
}
void down(APose& p, double k) {
  p.roll += 86 * k;
  p.lie = smoothstep(0.35, 1, k);
  p.sink = 0.02;
  const double f = smoothstep(0.1, 0.8, k);
  if (p.legs.has("FL")) p.leg("FL", {.free = f, .joints = {12, 10, -14, -20}});
  if (p.legs.has("FR")) p.leg("FR", {.free = f, .joints = {26, 6, -20, -20}});
  if (p.legs.has("HL")) p.leg("HL", {.free = f, .joints = {-10, -14, 16, -16}});
  if (p.legs.has("HR")) p.leg("HR", {.free = f, .joints = {6, -22, 24, -16}});
}

}  // namespace fx::animals::quadruped_clips
