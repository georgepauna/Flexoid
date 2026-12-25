#include "shoulder.h"

#include "../core/math.h"
#include "../parts/types.h"

namespace fx::body {

/**
 * Where the torso is blended into the arm the arc lands this far under the arm's skin, not exactly on it: the two
 * then cross at a definite angle in a clean line, which is where the arm's skin starts.
 */
static constexpr double SHOULDER_SINK = 0.0004;
/** How far in from the arm's joint the trunk's skin begins to go with the collar bone, reference metres. */
static constexpr double COLLAR = 0.09;

ShoulderBlend::ShoulderBlend(const Ctx& c) : shoulderY(c.d.shoulderY), shX(c.d.shX), arm(&c.t.armL) {}

double ShoulderBlend::operator()(const Vec3& p, Vec3& n, Past* info) const {
  if (info) info->past = 0;
  const double ax = abs(p.x);
  const double dy = p.y - shoulderY;
  if (ax < shX - 0.1 || abs(dy) > 0.13) return 0;
  const double q = hyp(dy, p.z);
  if (q < 1e-5) return 0;
  const double ay = dy / q;
  const double az = p.z / q;
  // The lift goes out along the arm and away from it, and not round it: a wall that leans (the side of the chest
  // under a narrow shoulder) would else carry its skin off to one side of the arm, and stand there as a spur.
  // (`n` is given back as the way of the lift; skin that faces round the arm more than out of it is left as it is)
  const double round = n.z * ay - n.y * az, on = smoothstep(0.35, 0.7, sqrt(max(0.0, 1 - round * round)));
  n.y += on * round * az;
  n.z -= on * round * ay;
  n.normalize();
  const double cos = clamp(n.y * ay + n.z * az, -0.3, 1);
  if (cos > 0.995) return 0;
  const double sin = sqrt(1 - cos * cos);
  // generous where the chest and the back tie into the shoulder (most of all straight in front and behind,
  // where pectoral and deltoid run into each other), tight in the armpit
  const double R = 0.045 + 0.06 * az * az - 0.02 * max(0.0, -ay);
  const double uMax = R * sin, out = abs(n.x);
  double lift = 0, past = 0;
  // the arm as a cylinder, carried on inwards from its blunt end: as thick as the arm is where the arc lands on
  // it, which is further out than the point itself (an arm that thins from the shoulder would else be missed)
  for (int k = 0; k < 4; k++) {
    const double x = max(ax + out * lift, shX - 0.045);
    const Ring ring = arm->ring(arm->tOf(x));
    const double rz = p.z >= 0 ? ring.r[0] : ring.r[1];
    const double ry = dy >= 0 ? ring.r[2] : ring.r[3];
    // (with the muscle on it: the arc lands on the deltoid, not on the bare ring inside it)
    const double bare = q / hyp(p.z / rz, dy / ry);
    Vec3 w(x, shoulderY + ay * bare, az * bare);
    if (arm->relief) arm->relief(w);
    const double dist = q - hyp(w.y - shoulderY, w.z) + SHOULDER_SINK;
    const double u = (R * (1 - cos) - dist) / sin;
    past = max(0.0, u - uMax);
    // past the point where the arc lands on the arm the torso is under the arm's skin
    const double to = u <= 0 ? 0 : u <= uMax ? R - sqrt(R * R - u * u) : R * (1 - cos) * (1 - smoothstep(uMax, uMax + 0.03, u));
    lift = k ? 0.5 * (lift + to) : to;
  }
  if (info) info->past = past;
  return lift;
}

// the collar bone has no skin of its own here: what the arm gives it is the shoulder's cap's
static Skin& capped(Skin& s) {
  for (const auto& [cap, collar] : {std::pair{LeftDeltoid, LeftShoulder}, std::pair{RightDeltoid, RightShoulder}}) {
    s[cap] = float(double(s[cap]) + s[collar]);
    s[collar] = 0;
  }
  return s;
}

ShoulderSkin::ShoulderSkin(const Ctx& c) : shoulderY(c.d.shoulderY), shX(c.d.shX), t(&c.t) {
  const V4 r = t->armL.ring(t->armL.m("shoulder")).r;
  capR = max(r[0], r[1], r[2], r[3]);
}

double ShoulderSkin::share(const Vec3& p, bool onArm) const {
  const double ax = abs(p.x);
  if (ax < shX - 0.035) return 0;
  const double a = smoothstep(shX - 0.035, shX + 0.04, ax);
  return onArm ? a : a * (1 - smoothstep(capR + 0.005, capR + 0.05, hyp(p.y - shoulderY, p.z)));
}

// The trunk beside the joint goes with the collar bone, which lifts the joint with a raised arm as a shoulder
// blade does: the top of the shoulder rises with the arm's root, and the arm does not come up through it.
Skin& ShoulderSkin::collared(Skin& s, const Vec3& p) const {
  const double ax = abs(p.x), k = smoothstep(shX - COLLAR, shX - 0.035, ax) * (1 - smoothstep(capR + 0.005, capR + 0.05, hyp(p.y - shoulderY, p.z)));
  if (k > 0) {
    for (float& w : s) w = float(w * (1 - k));
    float& collar = s[p.x >= 0 ? LeftShoulder : RightShoulder];
    collar = float(collar + k);
  }
  return s;
}

Skin& ShoulderSkin::trunk(const Vec3& p, Skin& out) const { return collared(t->torso.skin(t->torso.tOf(p.y), out), p); }

void ShoulderSkin::torso(Skin& s, const Vec3& p) const {
  collared(s, p);
  const double a = share(p);
  if (a <= 0) return;
  // the share is of the arm as it is that far out: of the shoulder's cap, which points with the arm and does not turn about its length with it
  const Tube& arm = p.x >= 0 ? t->armL : t->armR;
  Skin aw;
  capped(arm.skin(arm.tOf(abs(p.x)), aw));
  for (int i = 0; i < BONE_COUNT; i++) s[i] = float(s[i] * (1 - a) + aw[i] * a);
}

void ShoulderSkin::arm(Skin& s, const Vec3& p) const {
  // the arm takes the shoulder's weights: its own as far as the upper arm has a share, the torso's for the rest
  capped(s);
  const double a = share(p, true);
  if (a < 1) {
    Skin tw;
    trunk(p, tw);
    for (int i = 0; i < BONE_COUNT; i++) s[i] = float(s[i] * a + tw[i] * (1 - a));
  }
}

}  // namespace fx::body
