#include "calm.h"

namespace fx::anim {
namespace {

double groupOf(const ClipGroup& group) { return group == "Fight" ? 0.3 : group == "Ranged" ? 0.3 : group == "Traverse" ? 0.4 : group == "Work" ? 0.7 : 1; }
/** The upper arm is let down to no closer than this beside the trunk (degrees). */
constexpr double HANG = 13;
bool said(const Opt<double>& v) { return v && *v != 0; }
bool handled(const Opt<HandUse>& h) { return h && h->grip == "handle"; }

}  // namespace

Fn<void(Pose&)> calming(const ClipDef& def, double by, int n, const Fn<Pose&(int)>& write) {
  const double much = by * groupOf(def.group);
  if (much <= 0 || def.seat) return nullptr;
  // on its feet from one end to the other: only then may the feet and the hips be moved without a thing being missed
  bool stands = !(said(def.speed) || said(def.turn) || def.ends || !def.world.empty() || def.carry);
  double upright = 1;
  for (int i = 0; i < n; i++) {
    const Pose& p = write(i);
    upright = min(upright, 1 - smoothstep(0.2, 0.4, abs(p.q[Hips].x)));
    if (max(p.footL.free, p.footR.free, p.footL.y, p.footR.y) > 0.02 || p.hipsOffset.y < -0.14 || p.hipsOffset.y > 0.03 || abs(p.q[Hips].x) > 0.2) stands = false;
  }
  if (upright <= 0) return nullptr;
  // (a bow is drawn and an axe swung out of the back: whoever wields a thing keeps the trunk the clip has, and only stands and lets hang as a person)
  const double k = much * upright, trunk = handled(def.hands.L) || handled(def.hands.R) ? 0 : 0.35 * k;
  return [=](Pose& p) {
    const Quat one;
    p.keep();
    if (stands) {
      const double near = 1 - 0.42 * k;
      p.footL.x *= near, p.footR.x *= near, p.hipsOffset.x *= near;
      p.footL.yaw *= 1 - 0.35 * k, p.footR.yaw *= 1 - 0.35 * k;
      p.hipsOffset.y *= 1 - 0.5 * k;
      p.q[Hips].slerp(one, trunk);
    }
    p.q[Spine].slerp(one, trunk);
    p.q[Chest].slerp(one, trunk);
    p.settleOver();
    // an arm that hangs, hangs: nearer the body, the elbow let out
    const Quat w = p.q[Hips].clone().multiply(p.q[Spine]).multiply(p.q[Chest]);
    for (const Hand side : {L, R}) {
      const double s = side == L ? 1 : -1;
      Quat &upper = p.q[sided(side, LeftUpperArm)], &lower = p.q[sided(side, LeftLowerArm)];
      double reach = 0;
      if (const Opt<Reach>& r = p.reachOf(side)) reach = max(reach, clamp(r->mix, 0, 1));
      for (const Reach& r : p.over[side]) reach = max(reach, clamp(r.mix, 0, 1));
      const Quat from = w.clone().multiply(p.q[sided(side, LeftShoulder)]);
      Vec3 d(s, 0, 0);
      d.applyQuaternion(upper).applyQuaternion(from);
      const double a = k * (1 - reach) * smoothstep(0.6, 0.85, -d.y);
      if (a <= 0) continue;
      const double out = asin(clamp(s * d.x, -1, 1)) / DEG;
      if (out > HANG) {
        const double x = s * sin(lerp(out, HANG, 0.65 * a) * DEG), rest = sqrt((1 - x * x) / max(1e-6, 1 - d.x * d.x));
        const Vec3 to(x, d.y * rest, d.z * rest);
        // (the turn is found in the world and written into the arm's own)
        const Quat turn = Quat().setFromUnitVectors(d, to);
        Quat back = from.clone().invert();
        upper.premultiply(back.multiply(turn).multiply(from));
      }
      const double bend = (2 * acos(clamp(abs(lower.w), 0, 1))) / DEG;
      lower.slerp(one, 0.4 * a * (1 - smoothstep(42, 65, bend)));
    }
  };
}

}  // namespace fx::anim
