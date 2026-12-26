#include "parts.h"

#include "../core/math.h"
#include "chores.h"
#include "combat.h"
#include "handle.h"
#include "living.h"
#include "story.h"

namespace fx::anim {
namespace {

constexpr double HELD = 2;

/** What goes on in a body that holds a blow back: a breath through the mouth, the weight let onto one leg and the other, a shake that comes and goes. Nothing of it at the ends of the loop. */
void tense(Pose& p, double t, double much = 1) {
  static const Curve leans = curve({{0, 0}, {0.5, 1}, {1.05, -0.7}, {1.5, -0.5}, {HELD, 0}});
  const double u = t / HELD, b = 0.5 + 0.5 * breath(u, 1), s = leans(t), shake = sin(TAU * 6 * t) * pulse(t, 0.3, 0.8, 1.2, 1.8);
  p.hipsOffset.x += 0.012 * much * s;
  p.hipsOffset.y -= 0.012 * much * b;
  p.q[Hips].premultiply(rz(0.8 * much * s));
  p.q[Spine].multiply(rx(-1.6 * much * b)).multiply(ry(1.4 * much * s));
  p.q[Chest].multiply(rx(-1.6 * much * b)).multiply(rz(-0.9 * much * s + 0.35 * shake)).multiply(ry(0.3 * shake));
  p.q[Head].multiply(rx(2.4 * much * b)).multiply(ry(-1.2 * much * s));
}

struct Cut {
  Str label;
  /** The whole blow. */
  const ClipDef& of;
  /** Seconds of the winding up, and where in the whole that is meanwhile. */
  double ready = 0;
  Fn<double(double)> at;
  /** Where in the whole the strike goes on, for how long, and how long the held pose takes to go over into it. */
  double from = 0;
  double blend = 0;
  BlowInfo blow;
  /** The pose that is held. Its feet are where the whole has them at `from`. */
  Fn<void(Pose&)> wound;
};
/** From one pose to the one that is held, `k`, and the thing in the fists with it: turned the short way from where the one has it to where the other does. (`mixPose` alone lets it hang between the two.) */
void goesOver(Pose& p, const Fn<void(Pose&)>& to, double k) {
  const PerHand<Opt<GripAim>> had = p.grips;
  const Pose o = mixPose(p, to, k);
  for (const Hand side : {L, R}) {
    const auto &a = had[side], &b = o.grips[side];
    if (!a || !b) continue;
    const double from = (1 - k) * a->mix, on = from + k * b->mix, w = on > 0 ? 1 - from / on : 1;
    const auto way = [&](const Toward& x, const Toward& y) { return x.isAt() && y.isAt() ? Toward(unit(mix3(x.v, y.v, w))) : y; };
    GripAim g = *b;
    g.up = way(a->up, b->up), g.fwd = way(a->fwd, b->fwd), g.mix = on;
    p.grip(side, g);
  }
}
Named<ClipDef> inThree(const Str& name, const Cut& c) {
  const ClipGroup group = c.of.group;
  return {
    {name + "Ready", {.label = c.label + ": wound up", .group = group, .duration = c.ready, .loop = false, .holds = true, .fn = [whole = c.of.fn, c = c](Pose& p, double t) {
      whole(p, c.at(t), 0);
      // (there a little before the end: an elbow that has to swing round comes after)
      goesOver(p, c.wound, smoothstep(0.15 * c.ready, 0.85 * c.ready, t));
    }, .body = 0}},
    {name + "Hold", {.label = c.label + ": held back", .group = group, .duration = HELD, .loop = true, .fn = [wound = c.wound](Pose& p, double t) {
      wound(p);
      tense(p, t);
    }, .body = 0}},
    {name + "Strike", {.label = c.label + ": let go", .group = group, .duration = c.of.duration - c.from, .loop = false, .blow = c.blow, .fn = [whole = c.of.fn, c = c](Pose& p, double t) {
      whole(p, c.from + t, 0);
      if (t < c.blend) goesOver(p, c.wound, 1 - smoothstep(0, c.blend, t));
    }, .body = 0}},
  };
}
const ClipDef& whole(std::string_view name) { const ClipDef* d = COMBAT().find(name); return d ? *d : STORY().at(name); }
void show(Pose& p, std::string_view name, double t) { whole(name).fn(p, t, 0); }
/** From 0 to `to` in `over` seconds, slowing down at the end. */
Fn<double(double)> until(double to, double over) { return [=](double t) { return to * (1 - pow(1 - clamp(t / over, 0, 1), 1.6)); }; }

Named<ClipDef> blows() {
  Named<ClipDef> all;
  // the maul behind the head in both fists, the elbows high, the legs loaded
  all.take(inThree("Smash", {.label = "Smash", .of = whole("Smash"), .ready = 0.5, .at = until(0.3, 0.5), .from = 0.3, .blend = 0.24, .blow = {.free = 1.22, .reach = 1.3, .arc = 20, .by = "weight"},
    .wound = [](Pose& p) {
      show(p, "Smash", 0.46);
      p.hips(0, -0.1, 0.01, -10, 0, 0);
      p.spine(-20, 0, 0);
      p.head(16, 0, 0);
      p.foot(L, {.x = 0.1, .z = 0.08, .yaw = 14}).foot(R, {.x = -0.1, .z = -0.06, .yaw = 22});
    }}));
  // turned away with the blade out behind the right shoulder, sunk over the right leg
  all.take(inThree("GreatSlash", {.label = "Great slash", .of = whole("GreatSlash"), .ready = 0.5, .at = until(0.46, 0.5), .from = 0.46, .blend = 0.27, .blow = {.free = 1.04, .reach = 1.75, .arc = 120, .by = "edge"},
    .wound = [](Pose& p) {
      show(p, "GreatSlash", 0.52);
      // (the blade laid out level behind, as far as the arms have it: a bar across the back)
      p.hipsOffset.y -= 0.09;
      p.q[Hips].multiply(ry(-10)), p.q[Spine].multiply(ry(-12)).multiply(rx(10)), p.q[Chest].multiply(ry(-8)), p.q[Head].multiply(ry(26)).multiply(rx(-6));
      p.grip(R, {.up = {-0.92, 0.12, -0.38}, .fwd = {0.1, 1, 0}});
    }}));
  // low and side-on, the fist drawn back by the ear with the point at the target, the other hand out before it
  all.take(inThree("Lunge", {.label = "Lunge", .of = whole("Lunge"), .ready = 0.5, .at = until(0.05, 0.5), .from = 0.18, .blend = 0.22, .blow = {.free = 1.1, .reach = 1.8, .arc = 10, .by = "point"},
    .wound = [](Pose& p) {
      stand(p);
      p.hips(0, -0.15, -0.05, 6, -34, 0);
      p.spine(8, -22, 0);
      p.head(-4, 50, 0);
      p.arm(R, rest({.shrug = 10})).arm(L, rest({.shrug = 4}));
      p.reach(R, {.at = {0.34, 0.24, -0.06}, .space = "body", .elbow = {1, 0.7, -0.8}, .roll = -20});
      p.grip(R, {.up = {0.04, 0.02, 1}, .fwd = {0, -1, 0}});
      p.reach(L, {.at = {0.12, 0.2, 0.56}, .space = "body", .elbow = {0.8, -1, 0}, .roll = -60});
      p.fingers(R, 1).fingers(L, 0.1);
      p.foot(R, {.x = -0.06, .z = -0.02, .yaw = 4}).foot(L, {.x = 0.07, .z = 0.02, .yaw = 18});
    }}));
  // the shaft drawn back along its own line, the body wound up behind it
  all.take(inThree("SpearThrust", {.label = "Thrust a spear", .of = whole("SpearThrust"), .ready = 0.4, .at = until(0.14, 0.4), .from = 0.14, .blend = 0.16, .blow = {.free = 0.88, .reach = 1.8, .arc = 10, .by = "point"},
    .wound = [](Pose& p) {
      show(p, "SpearThrust", 0.24);
      p.hipsOffset.z -= 0.01, p.hipsOffset.y -= 0.06;
      p.q[Spine].multiply(ry(-6)).multiply(rx(6)), p.q[Chest].multiply(ry(-6)), p.q[Head].multiply(ry(10)).multiply(rx(-5));
    }}));
  // small behind the board, all of the body drawn up under it
  all.take(inThree("ShieldBash", {.label = "Bash with a shield", .of = whole("ShieldBash"), .ready = 0.35, .at = until(0.11, 0.35), .from = 0.11, .blend = 0.29, .blow = {.free = 0.78, .reach = 1.1, .arc = 40, .by = "weight"},
    .wound = [](Pose& p) {
      show(p, "ShieldBash", 0.21);
      p.hipsOffset.y -= 0.1, p.hipsOffset.z -= 0.01;
      p.q[Spine].multiply(rx(9)).multiply(ry(8)), p.q[Chest].multiply(rx(5)), p.q[Head].multiply(rx(-12));
    }}));
  // down over the back foot with the arms thrown wide, about to run somebody over
  all.take(inThree("Tackle", {.label = "Tackle", .of = whole("Tackle"), .ready = 0.4, .at = until(0.17, 0.4), .from = 0.17, .blend = 0.26, .blow = {.free = 1.35, .reach = 0.9, .arc = 40, .by = "body"},
    .wound = [](Pose& p) {
      show(p, "Tackle", 0.22);
      p.hipsOffset.y -= 0.1;
      p.q[Spine].multiply(rx(8)), p.q[Head].multiply(rx(-12));
      for (const Hand side : {L, R}) p.reach(side, {.at = {side == L ? 0.56 : 0.53, -0.1, 0.2}, .space = "body", .elbow = {0.6, 0.2, -1}, .roll = -30});
      p.fingers(both, 0.15);
    }}));
  // the arm cocked behind the ear, the other one pointing where it goes
  all.take(inThree("Throw", {.label = "Throw", .of = whole("Throw"), .ready = 0.4, .at = until(0.26, 0.4), .from = 0.26, .blend = 0.16, .blow = {.free = 0.94, .reach = 0, .arc = 0, .by = "thrown"},
    .wound = [](Pose& p) {
      show(p, "Throw", 0.37);
      p.hipsOffset.y -= 0.03, p.hipsOffset.z += 0.02;
    }}));
  // side-on with the bow at full draw. (The string comes back quicker than when there is time.)
  all.take(inThree("Shoot", {.label = "Shoot", .of = whole("Shoot"), .ready = 1.1, .at = [](double t) { return t < 0.5 ? t : 0.5 + 1.1 * smoothstep(0.42, 1.1, t); }, .from = 1.58, .blend = 0.05, .blow = {.free = 0.74, .reach = 0, .arc = 0, .by = "thrown"},
    .wound = [](Pose& p) { show(p, "Shoot", 1.6); }}));
  return all;
}

// ---- spells --------------------------------------------------------------------------------------------------------------------

/** The left foot out ahead for a spell and home again: how far it is, and how high. */
void stance(Pose& p, double k, double y, double far_ = 0.2) {
  p.foot(L, {.x = 0.07, .y = y, .z = 0.02 + far_ * k, .yaw = 14}).foot(R, {.x = -0.08, .z = -0.04, .yaw = 30});
}
/** Both hands up to the sky, `g`; brought down before the breast with the palms to the target, `th`. */
void high(Pose& p, double g, double th) {
  const double up = clamp(g, 0, 1), out = clamp(th, 0, 1);
  stand(p);
  p.hips(0, -0.03 - 0.03 * up - 0.07 * out, 0.02 * up + 0.07 * th, -5 * up + 9 * th, 0, 0);
  p.spine(-13 * g + 13 * th, 0, 0);
  p.head(-10 * g - 8 * th, 0, 0);
  for (const Hand side : {L, R}) {
    // (the left a little behind and not as high: two arms are never one)
    const bool left = side == L;
    p.arm(side, rest({.shrug = 10 * up, .wrist = V3{-50 * out, 0, 0}}));
    p.reach(side, {.at = {left ? 0.46 : 0.43, left ? 0.52 : 0.56, 0.02}, .space = "body", .elbow = {1, -0.6, -0.3}, .roll = -60, .mix = up});
    p.reachOver(side, {.at = {left ? 0.17 : 0.14, left ? 0.13 : 0.17, 0.52}, .space = "body", .elbow = {1, -0.6, 0}, .roll = -84, .mix = out});
  }
  p.fingers(both, lerp(lerp(0.45, 0.12, up), 0, out));
}
/** How high the fist has a planted staff: its foot is so far under it. */
constexpr double STAFF = 0.935;
/** The staff in the ground at the right with the other hand raised to it, `g`; its head tipped at the target, `th`; `lift` metres off the ground. */
void staffed(Pose& p, double g, double th, double lift) {
  const double up = clamp(g, 0, 1), out = clamp(th, 0, 1), on = max(up, out);
  stand(p);
  p.hips(0, -0.03 - 0.03 * up - 0.06 * out, 0.02 * up + 0.07 * th, -3 * up + 8 * th, -10 * up + 14 * out, 0);
  p.spine(-7 * g + 11 * th, -10 * up + 16 * out, 0);
  p.head(-3 * up - 5 * th, 18 * up - 26 * out, 0);
  p.arm(R, rest({.shrug = 5 * up})).arm(L, rest({.shrug = 6 * up, .wrist = V3{-35 * up, 0, 0}}));
  p.reach(R, {.at = {lerp(0.36, 0.24, out), (STAFF + lift + 0.24 * out) / p.size, lerp(0.3, 0.56, out)}, .space = "world", .point = "grip", .elbow = {0.8, -1, -0.4}, .mix = on});
  p.grip(R, {.up = {0, lerp(1, 0.72, out), 0.69 * out}, .fwd = {0, -0.69 * out, lerp(1, 0.72, out)}, .mix = on});
  p.reach(L, {.at = {0.36, 0.34, 0.24}, .space = "body", .elbow = {1, -0.8, 0}, .roll = -70, .mix = up * (1 - out)});
  p.fingers(R, lerp(0.45, 1, on)).fingers(L, lerp(0.45, 0.05, up));
}

Named<ClipDef> spells() {
  const Named<ClipDef> cast = inThree("Cast", {.label = "Cast", .of = whole("Cast"), .ready = 0.45, .at = until(0.58, 0.45), .from = 0.57, .blend = 0.17, .blow = {.free = 1.14, .reach = 0, .arc = 0, .by = "thrown"},
    .wound = [](Pose& p) {
      show(p, "Cast", 0.58);
      // (coiled over it, both elbows out: a knot, where the others are lines)
      p.hipsOffset.y -= 0.07;
      p.q[Spine].multiply(ry(-10)).multiply(rx(8)), p.q[Chest].multiply(ry(-6)).multiply(rx(6)), p.q[Head].multiply(ry(16)).multiply(rx(-10));
      p.reach(R, {.at = {0.17, -0.06, 0.2}, .space = "body", .elbow = {1, 0.25, -0.7}, .roll = -10});
      p.reach(L, {.at = {-0.05, -0.2, 0.26}, .space = "body", .elbow = {1, 0.1, 0.2}, .roll = 30});
    }});
  // out of the held pose and into the thrust, over at once; held; and back
  const Curve g = curve({{0, 1}, {0.05, 1.03}, {0.24, 0}, {1.2, 0}}), th = curve({{0, 0}, {0.04, -0.03}, {0.26, 1.05}, {0.38, 1}, {0.66, 0.96}, {1.2, 0}});
  const Curve rises = curve({{0, 0}, {0.46, 1.04}, {0.55, 1}}), lifts = curve({{0, 0}, {0.24, 0.09}, {0.34, 0.09}, {0.44, 0}, {0.55, 0}});
  const auto home = [](Pose& p, double t) {
    const auto [k, y] = stepped(t, 0.74, 0.98, 0.04);
    stance(p, 1 - k, y);
    p.hipsOffset.x -= 0.16 * pulse(t, 0.48, 0.72, 0.88, 1.1), p.hipsOffset.z -= 0.09 * pulse(t, 0.46, 0.72, 0.84, 1.05);
  };
  // (the weight over the right foot before the left one leaves the ground)
  const auto over = [](Pose& p, double t) { p.hipsOffset.x -= 0.12 * pulse(t, 0, 0.12, 0.26, 0.44); };
  const auto away = [](Pose& p, double t) { const auto [k, y] = stepped(t, 0.12, 0.34, 0.05); stance(p, k, y); };
  const BlowInfo thrown{.free = 0.98, .reach = 0, .arc = 0, .by = "thrown"};
  const PoseFn coiled = cast.at("CastHold").fn, thrownBack = STORY().at("Stagger").fn;
  return {
    {"CastReady", cast.at("CastReady")},
    {"CastHold", cast.at("CastHold")},
    {"CastRelease", cast.at("CastStrike")},
    {"CastHighReady", {.label = "Cast from on high: gathered", .group = "Ranged", .duration = 0.55, .loop = false, .holds = true, .fn = [=](Pose& p, double t) { high(p, rises(t), 0), over(p, t), away(p, t); }, .body = 0}},
    {"CastHighHold", {.label = "Cast from on high: held", .group = "Ranged", .duration = HELD, .loop = true, .fn = [](Pose& p, double t) { high(p, 1, 0), stance(p, 1, 0), tense(p, t); }, .body = 0}},
    {"CastHighRelease", {.label = "Cast from on high: let go", .group = "Ranged", .duration = 1.2, .loop = false, .blow = thrown, .fn = [=](Pose& p, double t) { high(p, g(t), th(t)), home(p, t); }, .body = 0}},
    {"CastStaffReady", {.label = "Cast with a staff: planted", .group = "Ranged", .duration = 0.55, .loop = false, .holds = true, .sized = true, .fn = [=](Pose& p, double t) { staffed(p, rises(t), 0, lifts(t)), over(p, t), away(p, t); }, .body = 0}},
    {"CastStaffHold", {.label = "Cast with a staff: held", .group = "Ranged", .duration = HELD, .loop = true, .sized = true, .fn = [](Pose& p, double t) { staffed(p, 1, 0, 0), stance(p, 1, 0), tense(p, t, 0.7); }, .body = 0}},
    {"CastStaffRelease", {.label = "Cast with a staff: let go", .group = "Ranged", .duration = 1.2, .loop = false, .blow = thrown, .sized = true, .fn = [=](Pose& p, double t) { staffed(p, g(t), th(t), 0), home(p, t); }, .body = 0}},
    // what was gathered goes off in the hands: thrown back over two steps, and a look at what is left of them
    {"CastBroken", {.label = "A spell that is stopped", .group = "Ranged", .duration = 1.7, .loop = false, .fn = [=](Pose& p, double t) {
      thrownBack(p, min(t, 1.4), 0);
      const double look = pulse(t, 0.62, 0.95, 1.3, 1.66), shake = sin(TAU * 7 * t) * look;
      if (t < 0.24) mixPose(p, [&](Pose& q) { coiled(q, 0, 0); }, 1 - smoothstep(0, 0.24, t));
      p.q[Neck].multiply(rx(10 * look)), p.q[Head].multiply(rx(13 * look));
      for (const Hand side : {L, R}) p.reachOver(side, {.at = {side == L ? 0.15 : 0.12, (side == L ? -0.1 : -0.07) + 0.006 * shake, 0.31}, .space = "body", .elbow = {0.6, -1, -0.2}, .roll = 80, .mix = look});
      p.fingers(both, lerp(0.12, 0.35 + 0.1 * shake, smoothstep(0.5, 0.95, t)) + 0.1 * smoothstep(1.3, 1.7, t));
    }, .body = 0}},
  };
}

}  // namespace

const Named<ClipDef>& PARTS() {
  static const Named<ClipDef> defs = [] { Named<ClipDef> all = blows(); all.take(spells()); return all; }();
  return defs;
}
const Named<double>& CUT_AT() {
  static const Named<double> at{{"Smash", 0.3}, {"GreatSlash", 0.46}, {"Lunge", 0.18}, {"SpearThrust", 0.14}, {"ShieldBash", 0.11}, {"Tackle", 0.17}, {"Throw", 0.26}, {"Shoot", 1.58}, {"Cast", 0.57}};
  return at;
}
const Named<List<ClipMark>>& PARTS_MARKS() {
  const auto l = [](double t) { return ClipMark{t, "step", LeftFoot}; };
  const auto r = [](double t) { return ClipMark{t, "step", RightFoot}; };
  const auto hit = [](double t) { return ClipMark{t, "strike", RightHand}; };
  const auto off = [](double t) { return ClipMark{t, "launch", RightHand}; };
  static const Named<List<ClipMark>> all{
    {"SmashStrike", {l(0.4), r(0.4), hit(0.62)}},
    {"GreatSlashStrike", {l(0.22), hit(0.27), l(1.04)}},
    {"LungeStrike", {hit(0.26), r(0.32), r(1.08)}},
    {"SpearThrustStrike", {l(0.3), hit(0.33), l(0.86)}},
    {"ShieldBashStrike", {{0.27, "strike", LeftHand}, l(0.27), l(0.75)}},
    {"TackleStrike", {{0.29, "strike", RightShoulder}, l(0.33), l(1.33)}},
    {"ThrowStrike", {l(0.31), off(0.32), l(0.94)}},
    {"ShootReady", {l(0.3), r(0.3), {0.5, "reach", RightHand}}},
    {"ShootStrike", {off(0.07), l(0.7), r(0.7)}},
    {"CastRelease", {off(0.23), l(0.25), l(1.13)}},
    {"CastHighReady", {l(0.34)}},
    {"CastHighRelease", {off(0.24), l(0.98)}},
    {"CastStaffReady", {l(0.34)}},
    {"CastStaffRelease", {off(0.24), l(0.98)}},
    {"CastBroken", {{0, "struck", Chest}, r(0.2), l(0.44), l(0.96), r(1.28)}},
  };
  return all;
}

}  // namespace fx::anim
