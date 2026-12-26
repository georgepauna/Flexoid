#include "soldier.h"

#include "../core/math.h"
#include "arts.h"
#include "story.h"
#include "view.h"

/**
 * The same guns in the hands of a whole figure, as everybody else sees it: held on a target, leant out of cover, fired
 * blind over it, kept in one hand while the other throws or talks into a radio, and a door kicked in or blown. Posed as
 * the view clips are (`view.cpp`): the gun as a thing in metres, the hands where they are on that gun (`armed`).
 *
 * `AimGun` faces ahead with the hips and turns only the trunk, so it lies over any gait ("upper") and an `Aimer`
 * (`world/aim.h`) can put its barrel on a line: that is what `AimRifle`, drawn out of a turned stance, cannot do.
 */
namespace fx::anim {
namespace {

using props::GUNS;
using view::fr;
using view::moved;
using view::on;

/** The ways of a frame's +Y and +Z. */
Vec3 upOf(const Quat& q) { return Vec3(0, 1, 0).applyQuaternion(q); }
Vec3 fwdOf(const Quat& q) { return Vec3(0, 0, 1).applyQuaternion(q); }

/** Up and down once between two moments: how high a foot is over a step. */
double bump(double t, double a, double b) { return t <= a || t >= b ? 0 : sin((PI * (t - a)) / (b - a)); }

/** Behind the gun: the chest turned side-on to it, the head over the stock, looking along it. `k` 0..1 the kick of a shot. */
void behind(Pose& p, bool isLong, double k = 0, double b = 0) {
  p.spine(7 - 3 * k + 0.5 * b, isLong ? -33 - 2 * k : -6, 0);
  p.head(1 + 2 * k, isLong ? 32 : 6, isLong ? -7 : 0);
  p.arm(L, rest({.shrug = 5})).arm(R, rest({.shrug = 9 + 4 * k}));
}
/** The gun on a line with the eyes, a hand under them so that the face is over the stock and not in it. */
Frame3 aimed(const GunId& id, double k = 0, double b = 0) {
  const props::Gun& g = GUNS().at(id);
  return g.isLong ? fr({-0.07, -g.eye[1] - 0.045 + 0.012 * k + 0.002 * b, 0.15 - 0.035 * k}, {0.0, 0.05 * k, 1}, {0.06, 1, 0}) : fr({-0.01, -g.eye[1] - 0.035 + 0.03 * k + 0.002 * b, 0.42 - 0.05 * k}, {0, 0.22 * k, 1});
}
/** How it is held: with the finger off the trigger; from where; and where the elbows go. */
struct Holding { bool off = false; Space space = "view"; V3 elbowL{0.5, -1, 0}, elbowR{0.9, -0.8, -0.3}; };
/** Both hands on it. */
void hold(Pose& p, const Frame3& g, const Frame3& l, const Holding& o = {}) {
  view::hand(p, R, g, o.elbowR, 0, o.space);
  view::hand(p, L, l, o.elbowL, 60, o.space);
  p.fingers(R, 0.9, o.off ? 0.2 : 0.46).fingers(L, 0.72);
}
}  // namespace

namespace soldier {
void aim(Pose& p, double k, double b, const GunId& id, double sink) {
  const Frame3 up = aimed(id, k, b), g = sink ? on(up, fr({0, -0.07 * sink, 0.015 * sink}, {0, -0.16 * sink, 1})) : up;
  behind(p, GUNS().at(id).isLong, k, b);
  hold(p, g, on(g, handOn(id, "fore")));
}
void ready(Pose& p, double k) {
  p.hips(0, -0.075, 0.01 - 0.03 * k, 4 - 2 * k, 0, 0);
  p.foot(L, {.x = 0.05, .z = 0.19, .yaw = 4});
  p.foot(R, {.x = -0.07, .z = -0.2, .pitch = 9, .yaw = 30});
}
}  // namespace soldier

namespace {

using soldier::ready;
void aim(Pose& p, double k = 0, double b = 0) { soldier::aim(p, k, b, gunOf(p)); }

/** Low across the body, its muzzle to the ground ahead and to the left: where a gun is while the other hand is busy, from the chest. */
const Frame3& lowered(bool isLong) {
  static const Frame3 gun = fr({-0.12, -0.13, 0.2}, {0.5, -0.5, 0.75}, {0.25, 1, 0.2}), pistol = fr({-0.13, -0.18, 0.24}, {0.2, -0.75, 0.65}, {0, 0.6, 0.8});
  return isLong ? gun : pistol;
}
/** Both hands on a gun that goes from a place before the eyes (0) to one from the chest (1). */
void blendGun(Pose& p, const GunId& id, const Frame3& eye, const Frame3& body, double k) {
  const double K = p.size;
  const Frame3 fore = handOn(id, "fore"), l0 = on(eye, fore), l1 = on(body, fore);
  hold(p, eye, l0, {.off = k > 0.1});
  for (Hand side : {R, L}) {
    const double s = side == L ? 1 : -1;
    const Frame3 &a = side == L ? l0 : eye, &b = side == L ? l1 : body;
    const Quat q = Quat(a.q).slerp(b.q, clamp(k, 0, 1));
    p.reachOver(side, {.at = {(s * b.p.x) / K, b.p.y / K, b.p.z / K}, .space = "body", .point = "grip", .elbow = side == R ? V3{0.9, -0.9, -0.3} : V3{0.6, -1, 0}, .roll = side == L ? 60.0 : 0.0, .mix = k});
    p.grip(side, {.up = upOf(q).toArray(), .fwd = fwdOf(q).toArray(), .lead = "fwd"});
  }
}

/** Round the edge of a wall on that side (1 the left): the foot of it a step out, the weight and the chest over it, the gun and the eye out past the edge and nothing else; the other leg stays behind the wall. */
PoseFn lean(double side) {
  return [=](Pose& p, double, double u) {
    const auto roll = [](double deg) { return Quat().setFromAxisAngle(Vec3(0, 0, 1), (deg * PI) / 180); };
    const bool left = side > 0;
    aim(p, 0, sin(u * TAU * 2));
    p.hips(0.2 * side, -0.13, 0.01, 4, 0, -7 * side);
    p.q[Spine].premultiply(roll(-9 * side));
    p.q[Chest].premultiply(roll(-9 * side));
    p.q[Neck].premultiply(roll(9 * side));
    p.foot(L, {.x = left ? 0.24 : 0.02, .z = 0.16, .yaw = left ? 14.0 : 4.0});
    p.foot(R, {.x = left ? -0.05 : -0.26, .z = -0.16, .pitch = left ? 16.0 : 4.0, .yaw = left ? 24.0 : 34.0});
  };
}

/** What a shot works on a gun. */
List<GunWork> shot() { return {{.part = "trigger", .keys = {{0, 1}, {0.1, 1}, {0.2, 0}}}, {.part = "bolt", .keys = {{0, 0}, {0.034, 1}, {0.05, 1}, {0.1, 0}}}}; }

/** The clips a gun is fired in. */
void firing(Named<ClipDef>& d) {
  d["AimGun"] = {.label = "Aim, the hips ahead", .group = "Ranged", .duration = 3, .loop = true, .sized = true, .armed = true,
    .fn = [](Pose& p, double, double u) { ready(p), aim(p, 0, sin(u * TAU * 2)); }, .body = 0};
  d["FireGun"] = {.label = "Fire, the hips ahead", .group = "Ranged", .duration = 0.3, .loop = true, .sized = true, .armed = true, .works = shot(),
    .fn = [kick = curve({{0, 0}, {0.15, 1}, {0.5, 0.3}, {0.8, 0}}, true)](Pose& p, double, double u) { ready(p, kick(u)), aim(p, kick(u)); }, .body = 0};
  d["LeanLeft"] = {.label = "Lean out to the left", .group = "Ranged", .duration = 3, .loop = true, .sized = true, .armed = true, .fn = lean(1), .body = 0};
  d["LeanRight"] = {.label = "Lean out to the right", .group = "Ranged", .duration = 3, .loop = true, .sized = true, .armed = true, .fn = lean(-1), .body = 0};

  d["BlindFire"] = {.label = "Fire blind over cover", .group = "Ranged", .duration = 0.4, .loop = true, .sized = true, .armed = true, .works = shot(),
    .fn = [kick = curve({{0, 0}, {0.12, 1}, {0.45, 0.3}, {0.8, 0}}, true)](Pose& p, double, double u) {
      // down behind it on the haunches, the head between the shoulders, the gun held up over the edge and nothing to look along
      const GunId id = gunOf(p);
      const double k = kick(u);
      p.hips(0, -0.5, -0.1, 14 - k, 0, 0);
      p.spine(16 - 2 * k, 0, 0);
      p.head(18 + 2 * k, 14, 0);
      p.arm(L, rest({.shrug = 18})).arm(R, rest({.shrug = 18}));
      const Frame3 g = GUNS().at(id).isLong ? fr({-0.13, 0.46 + 0.012 * k, 0.2 - 0.03 * k}, {0.12, -0.12 + 0.05 * k, 1}, {1.2, 1, 0}) : fr({-0.03, 0.46 + 0.02 * k, 0.3 - 0.03 * k}, {0, -0.1 + 0.15 * k, 1});
      hold(p, g, on(g, handOn(id, "fore")), {.space = "body", .elbowL = {1, 0.3, -0.3}, .elbowR = {1, 0.7, -0.6}});
      p.foot(L, {.x = 0.1, .z = 0.14, .yaw = 14});
      p.foot(R, {.x = -0.1, .z = -0.2, .pitch = 42, .yaw = 18});
    }, .body = 0};
}

/** The clips the other hand, or a foot, is busy in. */
void busy(Named<ClipDef>& d) {
  d["ThrowGun"] = {.label = "Throw, a gun in the other hand", .group = "Ranged", .duration = 1.75, .loop = false, .sized = true, .armed = true,
    .works = {{.part = "pin", .keys = {{0, 0}, {0.72, 0}, {0.84, 1}}, .gone = {{0.86, 9}}}, {.part = "lever", .keys = {{0, 0}, {1.2, 0}, {1.26, 1}}}},
    .fn = [] {
      // the times of `ViewThrow`: to the belt 0.4, the pin 0.72, thrown 1.2
      const Curve wind = curve({{0, 0}, {0.75, 0}, {1.04, 1}, {1.12, 1}, {1.3, -0.65}, {1.75, 0}}), hips = curve({{0, 0}, {0.72, 0}, {0.98, 1}, {1.05, 1}, {1.22, -0.8}, {1.75, 0}}), go = curve({{0, 0}, {1.02, 0}, {1.24, 1}, {1.4, 1}, {1.75, 0}});
      constexpr V3 belt = {0.2, -0.33, 0.06}, pin = {0.02, -0.02, 0.3}, back = {0.33, 0.28, -0.16}, off = {0.16, 0.42, 0.34}, after = {-0.08, -0.08, 0.42};
      const auto way = arts::path({{0.02, belt}, {0.36, belt}, {0.4, belt}, {0.66, pin}, {0.74, pin}, {1.04, back}, {1.1, back}, {1.2, off}, {1.36, after}, {1.42, after}});
      return [=](Pose& p, double t) {
        const GunId id = gunOf(p);
        const bool isLong = GUNS().at(id).isLong;
        const double w = wind(t), h = hips(t), f = go(t), low = smoothstep(0, 0.3, t) * (1 - smoothstep(1.4, 1.75, t));
        ready(p);
        p.hips(0.03 * h, -0.075 - 0.03 * abs(h), 0.01 - 0.07 * max(0, h) + 0.09 * f, 4 - 5 * max(0, h) + 7 * f, 12 * h, 0);
        p.spine(7 - 9 * max(0, w) + 10 * f, lerp(isLong ? -33 : -6, 4, low) + 24 * w, 0);
        p.head(1 + 4 * f, lerp(isLong ? 32 : 6, -4, low) - 30 * w, 0);
        p.arm(L, rest({.shrug = 5 + 8 * max(0, w)})).arm(R, rest({.shrug = 6}));
        const Frame3 &down = lowered(isLong), start = aimed(id), eye = view::path({{0, start}, {0.3, start}, {1.75, start}})(t);
        hold(p, eye, on(eye, handOn(id, "fore")), {.off = true});
        // (the gun's aim is before the eyes and what it does meanwhile from the chest: the one gives way to the other)
        const double K = p.size;
        p.reachOver(R, {.at = {-down.p.x / K, down.p.y / K, down.p.z / K}, .space = "body", .point = "grip", .elbow = {0.9, -1, -0.4}, .mix = low});
        p.grip(R, {.up = upOf(eye.q).lerp(upOf(down.q), low).toArray(), .fwd = fwdOf(eye.q).lerp(fwdOf(down.q), low).toArray(), .lead = "fwd"});
        p.reachOver(L, {.at = way(t), .space = "body", .elbow = {1, -0.5 + 0.5 * max(0, w), -0.3}, .roll = 20 * max(0, w), .mix = smoothstep(0, 0.3, t) * (1 - smoothstep(1.4, 1.72, t))});
        const double open = smoothstep(1.17, 1.22, t) * (1 - smoothstep(1.5, 1.7, t));
        p.fingers(L, 0.75 - 0.6 * open);
        p.grips[L].reset();
        // the step into it comes back as the gun goes up again
        p.foot(L, {.x = 0.05, .y = 0.05 * (bump(t, 1.0, 1.18) + bump(t, 1.45, 1.7)), .z = 0.19 + 0.1 * smoothstep(1.0, 1.18, t) * (1 - smoothstep(1.45, 1.7, t)), .yaw = 4});
        p.foot(R, {.x = -0.07, .z = -0.2, .pitch = 9 + 26 * f, .yaw = 30});
      };
    }(), .body = 0};

  d["RadioGun"] = {.label = "On the radio, a gun in the other hand", .group = "Ranged", .duration = 4, .loop = true, .sized = true, .armed = true,
    .fn = [](Pose& p, double, double u) {
      // the thumb on the switch at the shoulder and the mouth down to it, the gun low in its own hand; the eyes stay up
      const double a = u * TAU, word = sin(3 * a) * 0.5 + sin(5 * a + 1) * 0.5;
      p.hips(0.02 + 0.008 * sin(a), -0.045, 0, 3, 0, 1.5);
      p.spine(5 + 0.5 * sin(2 * a), -6, -1.5);
      p.head(7 + 1.2 * word, 24 + 2 * sin(a - 0.4), 7);
      p.arm(L, rest({.shrug = 9})).arm(R, rest({.shrug = 4}));
      view::hand(p, R, moved(lowered(GUNS().at(gunOf(p)).isLong), {0, 0.004 * sin(2 * a), 0}), {0.9, -1, -0.4}, 0, "body");
      p.reach(L, {.at = {0.13, 0.135, 0.17}, .space = "body", .elbow = {0.9, -1, 0.15}, .roll = 10});
      p.fingers(R, 0.9, 0.2).fingers(L, 0.62, 0.45);
      p.foot(L, {.x = 0.07, .z = 0.1, .yaw = 12});
      p.foot(R, {.x = -0.07, .z = -0.12, .yaw = 26});
    }, .body = 0};

  d["KickDoor"] = {.label = "Kick a door in", .group = "Fight", .duration = 1.35, .loop = false, .sized = true, .armed = true,
    .fn = [] {
      const Curve up = curve({{0, 0}, {0.12, 0}, {0.34, 1}, {0.62, 1}, {0.95, 0}, {1.35, 0}}), over = curve({{0, 0}, {0.24, 1}, {0.8, 1}, {1.05, 0}, {1.35, 0}}), out = curve({{0, 0}, {0.4, 0}, {0.52, 1.04}, {0.6, 1}, {0.76, 0.1}, {0.95, 0}, {1.35, 0}});
      return [=](Pose& p, double t) {
        // the gun drawn in across the chest, the whole weight put behind the sole beside the lock, and down into the stance again
        const GunId id = gunOf(p);
        const bool isLong = GUNS().at(id).isLong;
        const double k = up(t), w = over(t), e = out(t);
        p.hips(0.075 * w, -0.075 + 0.01 * w - 0.02 * e, 0.01 + 0.13 * w - 0.02 * e, 4 - 20 * e - 4 * k, 12 * e, -4 * w);
        const Frame3 port = isLong ? fr({-0.09, -0.02, 0.2}, {0.72, 0.5, 0.5}, {-0.3, 1, 0}) : fr({-0.08, 0.02, 0.26}, {0.15, 0.8, 0.6}, {0, 0.6, -0.8});
        p.spine(lerp(7, 9, w) - 2 * e, lerp(isLong ? -33 : -6, -8 - 8 * e, w), 3 * w);
        p.head(1 + 8 * e, lerp(isLong ? 32 : 6, 6 - 2 * e, w), lerp(isLong ? -7 : 0, 0, w));
        p.arm(L, rest({.shrug = 6})).arm(R, rest({.shrug = 8}));
        blendGun(p, id, aimed(id), port, w);
        p.foot(L, {.x = 0.05, .z = 0.19, .yaw = 4 + 10 * w});
        p.foot(R, {.x = lerp(-0.07, -0.02, w), .y = 0.46 * k + 0.2 * e, .z = -0.2 + 0.46 * k + 0.72 * e, .pitch = lerp(9, 30 * (1 - e) - 68 * e, k), .yaw = lerp(30, 6, k), .free = 0});
      };
    }(), .body = 0};

  d["PlantCharge"] = {.label = "Stick a charge to a door", .group = "Ranged", .duration = 2.3, .loop = false, .sized = true, .fine = true,
    .works = {{.part = "switch", .keys = {{0, 0}, {1.47, 0}, {1.54, 1}}}},
    .fn = [push = curve({{0, 0}, {0.55, 0}, {0.8, 1}, {1.0, 1}, {1.3, 0.3}, {2.3, 0}})](Pose& p, double t, double u) {
      // the hands are those of `ViewPlant`, moment for moment and at the same place before the eyes; the body goes in behind them
      VIEW().at("ViewPlant").fn(p, t, u);
      const double k = push(t), in = smoothstep(0, 0.5, t) * (1 - smoothstep(1.7, 2.3, t));
      // (over the foot that stays while the other steps)
      const double step = pulse(t, 0.04, 0.2, 0.42, 0.6) + pulse(t, 1.7, 1.85, 2.08, 2.28);
      p.hips(-0.075 * step, -0.04 - 0.05 * in - 0.02 * k, -0.1 * step + 0.02 * in + 0.03 * k, 3 * in, 0, 0);
      p.foot(L, {.x = 0.06, .y = 0.04 * (bump(t, 0.2, 0.5) + bump(t, 1.85, 2.15)), .z = 0.02 + 0.14 * smoothstep(0.2, 0.5, t) * (1 - smoothstep(1.85, 2.15, t)), .yaw = 14});
      p.foot(R, {.x = -0.07, .z = -0.03, .pitch = 6 * k, .yaw = 18});
    }, .body = 0};
}

}  // namespace

const Named<ClipDef>& SOLDIER() {
  static const Named<ClipDef> all = [] {
    Named<ClipDef> d;
    firing(d);
    busy(d);
    return d;
  }();
  return all;
}

const Named<List<ClipMark>>& SOLDIER_MARKS() {
  static const Named<List<ClipMark>> all{
    {"FireGun", {{0, "launch", RightHand}}},
    {"BlindFire", {{0, "launch", RightHand}}},
    {"ThrowGun", {{0.4, "take", LeftHand}, {0.72, "reach", LeftHand}, {1.18, "step", LeftFoot}, {1.2, "launch", LeftHand}, {1.7, "step", LeftFoot}}},
    {"KickDoor", {{0.52, "strike", RightFoot}, {0.95, "step", RightFoot}}},
    {"PlantCharge", {{0.5, "step", LeftFoot}, {0.8, "reach", RightHand}, {1.02, "release", RightHand}, {1.47, "reach", LeftHand}, {2.15, "step", LeftFoot}}},
  };
  return all;
}

}  // namespace fx::anim
