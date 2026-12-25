#include "shots.h"

#include "../core/math.h"
#include "perform.h"

namespace fx::world {

namespace {

constexpr double DEG = PI / 180;
/** What a shot of each size holds, in body heights: how tall the picture is where the subject stands, and how far under the eyes its middle is. */
struct Holds { double height, under; };
Holds sizeOf(ShotSize size) {
  switch (size) {
    case ShotSize::face: return {0.21, 0.015};
    case ShotSize::bust: return {0.36, 0.05};
    case ShotSize::waist: return {0.6, 0.15};
    default: return {1.25, 0.42};
  }
}
double tall(const Performer& p) { return p.flexoid.rig.params.height; }
/** How far what a shot was set by may turn before the camera comes round after it, radians: a face, and the line between two. */
constexpr struct { double face = 50 * DEG, line = 18 * DEG; } SLACK;
/**
 * The room a shot leaves a head before it follows it: as far as a body sways where it stands (a hand's breadth, by its
 * height `H`), and more where the picture holds more (a share of how `high` it is there): a wide shot is not moved by
 * what moves a close one.
 */
double sway(double high, double H) { return max(0.07 * high, 0.03 * H); }
/** A point a framing is set by, as the framing has kept it: brought after where it is now only where that has gone further than `slack` from it. */
Vec3 steady(Framing& out, size_t i, const Vec3& now, double slack) {
  List<Vec3>& h = out.held;
  if (i >= h.size()) return h.emplace_back(now);
  const double d = h[i].distanceTo(now);
  return d > slack ? h[i].lerp(now, 1 - slack / d) : h[i];
}
/** The way a framing is set by: the one it has kept, brought after the way wanted now where that has gone further than `slack` from it. */
double kept(Framing& out, double want, double slack) {
  const double off = out.yaw ? atan2(sin(want - *out.yaw), cos(want - *out.yaw)) : 0;
  if (!out.yaw) out.yaw = want;
  else if (abs(off) > slack) out.yaw = want - sign(off) * slack;
  return *out.yaw;
}

}  // namespace

Framing& closeUp(Performer& who, const CloseUp& opts, Framing& out) {
  const Holds holds = sizeOf(opts.size);
  const double H = tall(who);
  const Vec3 eyes = steady(out, 0, who.head(), sway(holds.height * H, H));
  const double far = (holds.height * H) / (2 * tan((opts.fov * DEG) / 2)), up = opts.up * DEG;
  const double yaw = kept(out, who.facing(), SLACK.face) + opts.side * DEG;
  out.at = eyes.clone().setY(eyes.y - holds.under * H);
  out.from.set(out.at.x + sin(yaw) * cos(up) * far, out.at.y + sin(up) * far, out.at.z + cos(yaw) * cos(up) * far);
  out.fov = opts.fov;
  return out;
}

Framing& overShoulder(Performer& of, Performer& on, const OverShoulder& opts, Framing& out) {
  const double K = tall(of) / 1.75;
  const Holds holds = sizeOf(opts.size);
  const Vec3 face = steady(out, 0, on.head(), sway(1.5 * holds.height * tall(on), tall(on)));
  const auto shoulder = [&](Side side) { return of.flexoid.getBone(anim::sided(side, LeftUpperArm))->getWorldPosition(); };
  const Vec3 L = shoulder(Side::L), R = shoulder(Side::R), head = of.head();
  // the shoulder that has the head least between it and the face
  const auto off = [&](Side side) {
    const Vec3& s = side == Side::L ? L : R;
    return abs((s.x - face.x) * (head.z - face.z) - (s.z - face.z) * (head.x - face.x));
  };
  Side side;
  if (opts.side) side = *opts.side;
  // (the side it was on is left only for one that is clearly the better)
  else if (out.side) side = off(other(*out.side)) > 1.6 * off(*out.side) + 0.05 * K ? other(*out.side) : *out.side;
  else side = off(Side::L) > off(Side::R) ? Side::L : Side::R;
  const Vec3 &near = side == Side::L ? L : R, &away = side == Side::L ? R : L;
  const double back = opts.back * K;
  // over the shoulder: above it, and a little out from the neck
  const Vec3 top = steady(out, 1, near.clone().addScaledVector(near.clone().sub(away).setY(0).normalize(), 0.07 * K).setY(near.y + 0.13 * K), 0.03 * tall(of));
  Vec3 line = top.clone().sub(face);
  const double reach = line.length(), slope = line.y / either(hyp(line.x, line.z), 1);
  out.from = top.clone().addScaledVector(line.setY(0).normalize(), back);
  // (a little of the way the line itself goes up or down, and no more)
  out.from.y += max(-0.05 * K, min(0.14 * K, slope * back * 0.4));
  out.at = face.clone().setY(face.y - holds.under * tall(on));
  // the other's share of the picture, and half as much again for the shoulder in front
  out.fov = max(14, min(46, (2 * atan((1.5 * holds.height * tall(on)) / (2 * (reach + back)))) / DEG));
  out.side = side;
  return out;
}

Framing& twoShot(Performer& a, Performer& b, const TwoShot& opts, Framing& out) {
  const double room = opts.room * ((tall(a) + tall(b)) / 3.5), half = tan((opts.fov * DEG) / 2);
  // (how high the picture is that holds them: across, and up)
  const auto holds = [&](const Vec3& A, const Vec3& B) { return max((hyp(B.x - A.x, B.z - A.z) + 2 * room) / opts.aspect, abs(B.y - A.y) + 2 * room); };
  const Vec3 headA = a.head(), headB = b.head();
  const double high = holds(headA, headB);
  const Vec3 A = steady(out, 0, headA, sway(high, tall(a))), B = steady(out, 1, headB, sway(high, tall(b)));
  const double far = holds(A, B) / (2 * half);
  const double way = kept(out, atan2(B.x - A.x, B.z - A.z), SLACK.line);
  const Vec3 d(sin(way), 0, cos(way));
  out.at.addVectors(A, B).multiplyScalar(0.5);
  out.at.y -= 0.25 * room;
  // (with the first on the left of the picture, the camera is to the right of the way from the first to the second)
  out.from.set(out.at.x - d.z * opts.side * far, out.at.y, out.at.z + d.x * opts.side * far);
  out.fov = opts.fov;
  return out;
}

Framing& clearView(Cast& cast, Framing& shot, double room) {
  Vec3& p = shot.from;
  for (const auto& who : cast.all) {
    const Vec3& at = who->at();
    const double dx = p.x - at.x, dz = p.z - at.z, d = hyp(dx, dz), least = who->room.radius + room;
    if (d >= least || p.y > at.y + tall(*who) + room || p.y < at.y) continue;
    // (straight out, or where it stands right in the middle, back the way it looks)
    if (d > 1e-3) p.x += (dx / d) * (least - d), p.z += (dz / d) * (least - d);
    else p.addScaledVector(p.clone().sub(shot.at).setY(0).normalize(), least);
  }
  const double y = p.y;
  keepOut(p.setY(y - 0.01), cast.solids(), room, 0.02).setY(y);
  return shot;
}

}  // namespace fx::world
