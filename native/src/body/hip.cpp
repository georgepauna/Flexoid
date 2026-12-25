#include "hip.h"

#include "../core/math.h"

namespace fx::body {

HipSkin::HipSkin(const Dims& d, const Tube& torso) : hipY(d.hipY), half(torso.ring(torso.m("hips")).r[0]), tube(&torso) {}

double HipSkin::share(const Vec3& p) const {
  const double y = p.y - hipY;
  if (y > 0.11) return 0;
  const double out = smoothstep(0, half, abs(p.x));
  const double f = smoothstep(-0.04, 0.04, p.z);
  const double dn = lerp(lerp(HIP.back.line[0], HIP.back.line[1], out), lerp(HIP.front.line[0], HIP.front.line[1], out), f) - y;
  const double e = smoothstep(0.6, 0.95, abs(p.x) / half);
  return smoothstep(-lerp(lerp(HIP.back.band[0], HIP.front.band[0], f), HIP.side[0], e), lerp(lerp(HIP.back.band[1], HIP.front.band[1], f), HIP.side[1], e), dn);
}

/** How much of the thighs' share at a point is its own side's: half in the middle of the body, where neither leg may pull it from the other. */
double HipSkin::own(const Vec3& p) const { return 1 - 0.5 * (1 - smoothstep(0, HIP.mid, abs(p.x))) * smoothstep(HIP.under[0], HIP.under[1], p.y - hipY); }

void HipSkin::torso(Skin& s, const Vec3& p) const {
  const double a = share(p);
  if (a <= 0) return;
  const double o = own(p);
  const bool left = p.x >= 0;
  for (float& w : s) w = float(w * (1 - a));
  float &near = s[left ? LeftUpperLeg : RightUpperLeg], &far = s[left ? RightUpperLeg : LeftUpperLeg];
  near = float(near + a * o);
  far = float(far + a * (1 - o));
}

void HipSkin::leg(Skin& s, const Vec3& p) const {
  const double a = share(p), o = a > 0 ? own(p) : 1;
  if (a >= 1 && o >= 1) return;
  Skin tw;
  tube->skin(tube->tOf(p.y), tw);
  for (int i = 0; i < BONE_COUNT; i++) s[i] = float(s[i] * a * o + tw[i] * (1 - a));
  float& far = s[p.x >= 0 ? RightUpperLeg : LeftUpperLeg];
  far = float(far + a * (1 - o));
}

}  // namespace fx::body
