#include "clips.h"
#include "../core/face.h"
#include "../core/math.h"
#include "../hold.h"
#include "afield.h"
#include "afoot.h"
#include "aid.h"
#include "aloft.h"
#include "arts.h"
#include "bodily.h"
#include "calm.h"
#include "carry.h"
#include "chores.h"
#include "combat.h"
#include "borne.h"
#include "quiet.h"
#include "company.h"
#include "downed.h"
#include "face.h"
#include "facing.h"
#include "fallen.h"
#include "starved.h"
#include "yielding.h"
#include "parts.h"
#include "spells.h"
#include "weak.h"
#include "standard.h"
#include "gathering.h"
#include "going.h"
#include "greetings.h"
#include "handle.h"
#include "hang.h"
#include "hearth.h"
#include "living.h"
#include "manner.h"
#include "moves.h"
#include "pastimes.h"
#include "pockets.h"
#include "pose.h"
#include "rites.h"
#include "roped.h"
#include "ahead.h"
#include "dodges.h"
#include "hurt.h"
#include "skirmish.h"
#include "social.h"
#include "soldier.h"
#include "story.h"
#include "strikes.h"
#include "trades.h"
#include "view.h"
#include "weapons.h"
#include "weight.h"
#include "worked.h"

namespace fx::anim {

namespace {

/** A jump on the spot, `air` seconds off the ground from 0.7 on: sink into the legs, thrown up off them, tucked at the top of an arc, down through the knees, up again. `more`, 0..1: deeper into it and out of it, and tucked up further. */
PoseFn jump(double air, double more) {
  const double OFF = 0.7, ON = OFF + air, END = ON + 0.69 + 0.11 * more;
  const auto on = [=](double k) { return OFF + k * air; };
  const double v = (0.5 * GRAVITY * air) / LEG;  // the speed that keeps a body up that long
  const double sunk = -0.38 - 0.08 * more, taken = -0.36 - 0.12 * more, tuck = 0.62 + 0.42 * more;
  const auto push = track({{0, -0.03, 0}, {0.43, sunk, 0}, {0.47, sunk, 0}, {OFF, 0.04, v}});
  const auto give = track({{ON, 0, -v - 0.09}, {ON + 0.27, taken, 0}, {END, -0.03, 0}});
  const auto hipY = [=](double t) { return t < OFF ? push(t) : t < ON ? flight(t, OFF, ON, 0.04, 0) : give(t); };
  const auto footY = curve({{0, 0}, {OFF, 0}, {on(0.22), 0.2 + 0.1 * more}, {on(0.5), tuck}, {on(0.78), 0.3 + 0.1 * more}, {ON, 0}, {END, 0}});
  const auto footP = curve({{0, 0}, {0.52, 0}, {OFF, 52}, {on(0.26), 62}, {on(0.78), 34}, {ON, 16}, {ON + 0.09, 0}, {END, 0}});
  const auto spread = curve({{0, 0.05}, {OFF, 0.05}, {on(0.5), 0.11}, {ON, 0.09}, {END, 0.05}});
  const auto lean = curve({{0, 1}, {0.42, 34 + 4 * more}, {0.72, -10}, {on(0.5), -4 + 12 * more}, {ON, 8}, {ON + 0.24, 32 + 6 * more}, {END, 1}});
  // the arms go back as the body sinks and are thrown up ahead of it: they are on their way before the feet leave
  const auto armSwing = curve({{0, -4}, {0.4, -78}, {0.68, 150}, {0.76, 160}, {on(0.5), 148 - 30 * more}, {ON, 84}, {ON + 0.22, -30}, {END, -4}});
  const auto armRaise = curve({{0, -68}, {0.42, -62}, {0.72, -74}, {on(0.5), -66 + 10 * more}, {ON, -52}, {ON + 0.24, -48}, {END, -68}});
  const auto elbow = curve({{0, 28}, {0.42, 40}, {0.72, 14}, {on(0.5), 30}, {ON, 30}, {ON + 0.24, 55}, {END, 28}});
  const auto fist = curve({{0, 0.4}, {0.42, 0.9}, {on(0.5), 0.9}, {ON + 0.24, 0.6}, {END, 0.4}});
  return [=](Pose& p, double t) {
    const double l = lean(t);
    const double down = clamp(l / 34, 0, 1);
    // it is the weight that flies the arc: as the legs are drawn up under it the hips come down a little
    p.hips(0, hipY(t) - 0.16 * footY(t), -0.07 * down, l * 0.55);
    p.spine(l * 0.75);
    p.head(-lean(t - 0.04) * 0.75);
    // the left a frame behind the right, and a little wider
    const auto arm = [&](double t, double more) { return ArmPose{.raise = armRaise(t) + more, .swing = armSwing(t), .twist = 0, .elbow = elbow(t) + more, .shrug = 8 * clamp(armSwing(t) / 150, 0, 1)}; };
    p.arm(R, arm(t, 0));
    p.arm(L, arm(t - 0.03, 4));
    p.fingers(both, fist(t));
    const double x = spread(t);
    p.foot(L, {.x = x, .y = footY(t), .pitch = footP(t), .yaw = 14});
    p.foot(R, {.x = -x, .y = footY(t), .pitch = footP(t), .yaw = 14});
  };
}

/** A leap out of a gait: which one, and `leapFrom`'s numbers. */
struct Leapable { std::string_view name, label, gait; Leapt leap; };
/** The leaps out of a walk, a run and a sprint, each as its gait would have it and once more for height. */
const List<Leapable>& LEAPS() {
  static const List<Leapable> made = [] {
    const auto from = [](std::string_view gait, double off, Leaping more) {
      const Going& g = GAIT().at(gait);
      more.gait = GAITS().at(gait).fn, more.stride = g.time, more.down = g.down, more.off = off;
      return leapFrom(more);
    };
    const double run = GAIT().at("Run").down, sprint = GAIT().at("Sprint").down, soaring = GAIT().at("Soaring").down;
    return List<Leapable>{
      {"Hop", "Hop", "Walk", from("Walk", 0.44, {.air = 0.3, .load = 0.16, .give = 0.08, .high = 0})},
      {"HopHigh", "Hop up", "Walk", from("Walk", 0.44, {.air = 0.62, .load = 0.26, .give = 0.16, .high = 0.02, .tall = 1})},
      {"Leap", "Leap", "Run", from("Run", run, {.air = 0.44, .thrown = 0.7})},
      {"LeapHigh", "Leap up", "Run", from("Run", run, {.air = 0.66, .load = 0.15, .give = 0.075, .high = 0.03, .tall = 1})},
      {"Bound", "Bound", "Sprint", from("Sprint", sprint, {.air = 0.44, .give = 0.04, .high = 0.05, .thrown = 1})},
      {"BoundHigh", "Bound up", "Sprint", from("Sprint", sprint, {.air = 0.58, .load = 0.12, .give = 0.045, .high = 0.03, .thrown = 0.25, .tall = 0.85})},
      {"Soar", "Soar", "Soaring", from("Soaring", soaring, {.air = 0.46, .load = 0.117, .give = 0.045, .high = 0.03, .thrown = 0.5})},
      {"SoarHigh", "Soar up", "Soaring", from("Soaring", soaring, {.air = 0.55, .load = 0.117, .give = 0.045, .high = 0.03, .thrown = 0.25, .tall = 0.8})},
    };
  }();
  return made;
}

ClipDef idle() {
  const auto look = looks(8, {{0.5, -3, 0}, {1.7, 20, 3}, {3.4, 2, -1}, {5.3, -18, 1}, {7.1, 8, 0}});
  const auto weight = shifts(8, {{3.1, 0.5}, {6.7, 0}});
  return {.label = "Idle", .group = "Basics", .duration = 8, .loop = true, .fn = [=](Pose& p, double, double u) {
    const double b = breath(u, 3);
    const Shift w = weight(u);
    // weight on the right leg, hip thrown out; the left leg stands off to the side. Now and then it goes half-way over, and back
    p.hips(-0.052, -0.022 - 0.003 * b, 0.005, 2, -9, -6);
    // chest out, shoulders back and tipped against the hips
    p.spine(-6 - 2.6 * b, 7, 10);
    p.head(1 + 1.2 * b, 6, -5);
    // gunslinger arms: off the body, elbows bent, hands hovering by the hips
    p.arm(L, {.raise = -69 - 1.5 * b - 2 * w.dip, .swing = -9 + 4 * w.k, .twist = -6, .elbow = 30 + 3 * b, .shrug = 2 + 2.4 * b, .wrist = {6, 0, 0}});
    p.arm(R, {.raise = -72 - 1.5 * b + 2 * w.dip, .swing = -5 - 4 * w.k, .twist = -10, .elbow = 34 + 3 * b, .shrug = -1 + 2.4 * b, .wrist = {6, 0, 0}});
    p.foot(L, {.x = 0.115, .z = 0.07, .yaw = 30});
    p.foot(R, {.x = -0.055, .z = -0.025, .yaw = 14});
    shiftWith(p, w);
    lookWith(p, look(u), 0.2, 0.05);
  }};
}

ClipDef wave() {
  // the arm shoots up past its mark, settles, waves, and drops
  const auto up = curve({{0, 0}, {0.34, 1.12}, {0.5, 1}, {2.2, 1}, {2.36, 1.06}, {2.8, 0}});
  return {.label = "Wave", .group = "Talk", .duration = 2.8, .loop = true, .fn = [=](Pose& p, double t, double u) {
    const double k = up(t);
    const double on = clamp(k, 0, 1);
    const double wave = sin((t - 0.4) * TAU * 2.5) * smoothstep(0.35, 0.6, t) * (1 - smoothstep(2.1, 2.35, t));
    const double b = sin(u * TAU);
    // the whole body leans into the greeting, up on the toes of the far foot
    p.hips(0.03 * on, -0.03 + 0.012 * on, 0, 1, 5 * on, -5 * on + 1.5 * wave);
    p.spine(-3 * on, -6 * on, -9 * on + 2.5 * wave);
    p.head(-5 * on, -8 * on, 9 * on + 5 * wave);
    // the other hand rests on the hip
    p.arm(L, {.raise = lerp(-66, -50, on), .swing = lerp(-6, -24, on), .twist = lerp(-6, -52, on), .elbow = lerp(30, 84, on) + 2 * b, .shrug = 2});
    p.arm(R, {.raise = lerp(-68, 32, k), .swing = -5 * (1 - on), .twist = lerp(-8, 96, on), .elbow = lerp(32, 42, on) + 28 * wave, .shrug = 9 * on, .wrist = {0, 24 * wave, 0}});
    p.fingers(L, lerp(0.4, 0.75, on)).fingers(R, lerp(0.4, 0, on));
    p.foot(L, {.x = 0.09, .z = 0.03, .yaw = 24});
    p.foot(R, {.x = -0.07, .z = -0.02, .pitch = 0, .yaw = 14});
  }};
}

ClipDef dance() {
  const auto step = curve({{0, 0}, {0.11, 0.13}, {0.24, 0}, {1, 0}}, true);
  return {.label = "Dance", .group = "Feel", .duration = 2, .loop = true, .fn = [=](Pose& p, double, double u) {
    const double a = u * TAU;
    const double beat = abs(sin(a * 2));
    const double side = sin(a);
    const double snap = sign(side) * pow(abs(side), 0.6);  // hips hang at the extremes
    const double pump = sin(a * 2);
    // the weight is over the one foot before the other is kicked out
    const double over = sin(a + 0.6);
    p.hips(0.13 * sign(over) * pow(abs(over), 0.6), -0.075 - 0.07 * beat, 0.01 * pump, 4, 14 * snap, -11 * snap);
    p.spine(3 - 5 * beat, -24 * snap, 15 * snap);
    p.head(-4 + 8 * beat, 12 * snap, -7 * snap);
    // one fist punches the sky while the other pumps at the chest, then they trade
    p.arm(L, {.raise = -15 + 55 * snap, .swing = 14, .fwd = 30, .twist = 70, .elbow = 84 + 34 * pump - 30 * max(0, snap), .shrug = 5 * snap});
    p.arm(R, {.raise = -15 - 55 * snap, .swing = 14, .fwd = 30, .twist = 70, .elbow = 84 - 34 * pump - 30 * max(0, -snap), .shrug = -5 * snap});
    const double l = step(u + 0.5);
    const double r = step(u);
    p.foot(L, {.x = 0.08 + 0.32 * l, .y = l, .pitch = 260 * l, .yaw = 20});
    p.foot(R, {.x = -0.08 - 0.32 * r, .y = r, .pitch = 260 * r, .yaw = 20});
  }};
}

ClipDef sit() {
  // (it begins with the head where `SitDown` leaves it and `StandUp` takes it up)
  const auto look = looks(8, {{1.0, -16, 0}, {3.1, 20, 4}, {4.9, -4, -6}, {6.4, 8.4, 0}});
  const auto lean = shifts(8, {{2.7, 1}, {6.1, 0}});
  return {.label = "Sit", .group = "Basics", .duration = 8, .loop = true, .fn = [=](Pose& p, double, double u) {
    const double b = breath(u, 3) + 1, w = lean(u).k;
    const double d = 0.512;  // thigh length in leg lengths
    // slouched back, knees wide, one boot kicked out on its heel; the back shifts from one side of the seat to the other, and the boot rocks
    p.hips(0, -d + 0.03, -0.07, -14, 0, 0);
    p.spine(24 - 1.4 * b, 0, -3 + 5 * w);
    p.head(-8 + 0.7 * b, 0, 5 - 6 * w);
    // a hand resting on each thigh
    p.arm(L, {.raise = -76, .swing = 15.5, .twist = -40, .elbow = 70, .shrug = 3 + b, .wrist = {-58, -15, 0}});
    p.arm(R, {.raise = -84, .swing = 27, .twist = -41, .elbow = 47, .shrug = 3 + b, .wrist = {-46, -8, 0}});
    p.foot(L, {.x = 0.14, .z = d - 0.1, .yaw = 32});
    p.foot(R, {.x = -0.12, .z = d + 0.2, .pitch = -24, .yaw = 22 + 9 * pulse(u, 0.42, 0.46, 0.5, 0.55) + 9 * pulse(u, 0.55, 0.59, 0.63, 0.68)});
    lookWith(p, look(u), 0.22, 0);
  }};
}

ClipDef attack() {
  // long wind-up → a lunging swing that carries the whole body → held follow-through → recover
  const auto arm = blow({
      {0.22, {-0.44, 0.2, 0}, {-0.12, 0.8, -0.6}, {0, 0.6, 0.8}, V3{-0.8, -0.7, -0.35}},
      {0.32, {-0.42, 0.31, -0.14}, {-0.12, 0.45, -0.88}, {0, 0.88, 0.45}},
      {0.44, {-0.37, 0.35, -0.2}, {-0.16, 0.3, -0.94}, {0, 0.94, 0.3}},
      {0.5, {-0.26, 0.4, 0.26}, {-0.05, 0.98, -0.1}, {0.1, 0.1, 1}, V3{-0.8, -0.6, -0.2}},
      {0.56, {0, 0.05, 0.74}, {0.28, 0.58, 0.77}, {0.26, -0.81, 0.52}, V3{-0.6, -0.9, -0.2}},
      {0.63, {0.2, -0.15, 0.65}, {0.66, 0.16, 0.73}, {0.3, -0.95, -0.05}},
      {0.78, {0.34, -0.27, 0.42}, {0.84, -0.08, 0.53}, {0.1, -0.95, -0.3}},
      {0.92, {0.22, -0.28, 0.47}, {0.8, 0, 0.6}, {0.05, -0.98, -0.1}},
  });
  const auto yaw = curve({{0, 0}, {0.3, -40}, {0.42, -46}, {0.57, 40}, {0.62, 50}, {0.86, 44}, {1.25, 0}});
  // the body is on its way before the arm is, and still going as the blow lands: it takes a third of a second to throw that much weight a foot forward
  const auto lunge = curve({{0, 0}, {0.28, -0.07}, {0.38, -0.085}, {0.7, 0.17}, {0.9, 0.16}, {1.25, 0}});
  const auto drop = curve({{0, -0.03}, {0.3, -0.07}, {0.4, -0.05}, {0.68, -0.13}, {0.9, -0.12}, {1.25, -0.03}});
  const auto step = curve({{0, 0.02}, {0.38, 0.02}, {0.58, 0.44}, {0.86, 0.44}, {1.25, 0.02}});
  // the back foot steps away for the wind-up and stays put while the body is thrown forward off it
  const auto brace = curve({{0, 0}, {0.05, 0}, {0.27, 1}, {0.92, 1}, {1.2, 0}, {1.25, 0}});
  const auto lift = curve({{0, 0}, {0.37, 0}, {0.48, 0.09}, {0.58, 0}, {0.9, 0}, {1.05, 0.05}, {1.2, 0}});
  const auto held = curve({{0, 0}, {0.22, 1}, {0.9, 1}, {1.25, 0}});
  return {.label = "Attack", .group = "Fight", .duration = 1.25, .loop = false, .fn = [=](Pose& p, double t) {
    const double yw = yaw(t);
    const double lg = lunge(t);
    const double k = clamp(lg / 0.17, 0, 1);
    const double back = clamp(-lg / 0.085, 0, 1);
    const double br = brace(t);
    p.hips(0, drop(t), lg, 5 + 0.18 * yw, yw * 0.45, -0.06 * yw);
    p.spine(8 + 0.24 * yw, yw * 0.75, -0.1 * yw);
    p.head(-5 - 0.12 * abs(yw), -yw * 0.95, 0);
    // the weapon: cocked back over the shoulder, brought over the top and down across to the left
    p.arm(R, {.raise = -68, .swing = -5, .twist = -8, .elbow = 32, .shrug = 8 * back});
    strikes(p, R, arm(t), held(t));
    // the off arm guards during the wind-up and is flung back by the swing
    p.arm(L, {.raise = lerp(-58, -34, k), .swing = lerp(34 * back - 6, -62, k), .twist = lerp(10, -20, k), .elbow = lerp(40 + 50 * back, 30, k)});
    p.foot(L, {.x = 0.06, .y = lift(t), .z = step(t), .pitch = -14 * sin(clamp((t - 0.4) / 0.18, 0, 1) * PI), .yaw = 6});
    p.foot(R, {.x = -0.07, .y = 0.2 * br * (1 - br), .z = -0.05 - 0.2 * br, .pitch = 34 * k, .yaw = 30});
  }};
}

ClipDef cheer() {
  // off the ground for two fifths of the loop, which is as high as that goes; down through the knees, and off them again
  const double T = 1.2, OFF = 0.24, ON = 0.64;
  const double v = (0.5 * GRAVITY * (ON - OFF) * T * T) / LEG;
  const auto down = track({{ON, 0, -v}, {0.9, -0.24, 0}, {1.04, -0.24, 0}, {1 + OFF, 0, v}});
  const auto hop = [=](double u) { return u >= OFF && u < ON ? flight(u * T, OFF * T, ON * T, 0, 0) : down(u < OFF ? u + 1 : u); };
  const auto footY = curve({{0, 0}, {OFF, 0}, {0.44, 0.24}, {ON, 0}, {1, 0}}, true);
  const auto spread = curve({{0, 0.07}, {OFF, 0.07}, {0.44, 0.16}, {ON, 0.08}}, true);
  // both fists drop with the crouch and are thrown up with the hop
  const auto pump = curve({{0, 0.1}, {0.2, 0.35}, {0.42, 1.08}, {0.6, 1}, {0.86, 0}}, true);
  return {.label = "Cheer", .group = "Feel", .duration = 1.2, .loop = true, .fn = [=](Pose& p, double, double u) {
    const double a = u * TAU;
    const double k = pump(u);
    const double crouch = clamp(-hop(u) / 0.24, 0, 1);
    p.hips(0, hop(u), -0.03 * crouch, 2 + 10 * crouch);
    p.spine(-9 * k + 12 * crouch, 0, 4 * sin(a));
    p.head(-18 * k + 4 * crouch, 0, 5 * sin(a));
    ArmPose arm{.raise = lerp(-40, 72, k), .fwd = lerp(56, 6, k), .twist = 84, .elbow = lerp(122, 12, k), .shrug = 12 * k};
    p.arm(L, arm);
    arm.raise = arm.raise - 6 * sin(a);
    p.arm(R, arm);
    const double y = footY(u);
    const double x = spread(u);
    p.foot(L, {.x = x, .y = y, .pitch = min(60, y * 320), .yaw = 16});
    p.foot(R, {.x = -x, .y = y, .pitch = min(60, y * 320), .yaw = 16});
  }};
}

ClipDef bow() {
  // a showman's bow: rise and open the arms, step back and sweep down low over a straight front leg, snap back up
  const auto k = curve({{0, 0}, {0.38, -0.16}, {1.05, 1.06}, {1.3, 1}, {1.95, 1}, {2.45, -0.1}, {3, 0}});
  const auto open = curve({{0, 0}, {0.38, 1}, {1.05, 0.4}, {1.95, 0.4}, {2.45, 0.6}, {3, 0}});
  return {.label = "Bow", .group = "Talk", .duration = 3, .loop = false, .fn = [=](Pose& p, double t) {
    const double b = k(t);
    const double d = clamp(b, 0, 1);
    const double o = open(t);
    p.hips(0.01 * d, -0.03 - 0.012 * d, -0.27 * d, 30 * b, 6 * d);
    p.spine(48 * b, 0, 0);
    p.head(lerp(0, -22, d) - 8 * min(0, b), 6 * d, 0);
    // one arm folds across the waist, the other sweeps out wide and back
    p.arm(R, {.raise = lerp(-68, -36, d), .swing = lerp(-5, 46, d), .fwd = 46 * d, .twist = lerp(-8, 44, d), .elbow = lerp(32, 112, d)});
    p.arm(L, {.raise = lerp(-66, -4, max(o, d)), .swing = lerp(-6, -12, d), .fwd = -10 * d, .twist = lerp(-6, 80, max(o, d)), .elbow = lerp(30, 12, max(o, d)), .wrist = {-20 * d, 0, 0}});
    p.fingers(L, lerp(0.4, 0.05, max(o, d)));
    // a step back onto one leg; the other stays out in front, straight, on its heel
    p.foot(L, {.x = 0.06, .z = 0.04, .pitch = -26 * d, .yaw = 16});
    // the foot goes back before the weight does, and comes home only once the weight is forward again
    const double back = smoothstep(0.4, 0.8, t) * (1 - smoothstep(2.38, 2.8, t));
    weigh(p, 1.5 * (pulse(t, 0.22, 0.44, 0.74, 0.95) + pulse(t, 2.2, 2.42, 2.74, 2.95)));
    p.foot(R, {.x = -0.06 - 0.03 * back, .y = 0.2 * back * (1 - back), .z = -0.4 * back, .yaw = 26 + 12 * back});
  }};
}

// what the rows of HELD are written with
HandUse handle(Str thing) { return {.thing = std::move(thing), .grip = "handle"}; }
HandUse item(Str thing, Opt<double> from = {}, Opt<double> to = {}) { return {.thing = std::move(thing), .grip = "item", .from = from, .to = to}; }
HandUse fixed(Str thing) { return {.thing = std::move(thing), .grip = "fixed"}; }
HandUse second(Str thing) { return {.thing = std::move(thing), .grip = "support"}; }
HandUses bothHave(const HandUse& use) { return {.L = use, .R = use}; }
/** Drawn with this prop of the library's (`props.h`), and these others do as well. */
HandUse of(Str prop, HandUse use, List<Str> also = {}) { return use.prop = std::move(prop), use.also = std::move(also), use; }
HandUse also(HandUse use, List<Str> props) { return use.also = std::move(props), use; }
/** From when the hand has it, and until when. */
HandUse since(double t, HandUse use) { return use.from = t, use; }
HandUse until(double t, HandUse use) { return use.to = t, use; }
HandUse drunk(HandUse use) { return use.mouth = true, use; }
HandUse hung(HandUse use) { return use.hangs = true, use; }

/** The long guns whose parts move (`props/guns.h`): held as the `rifle` is. All of them, and those beside the carbine. */
/** What one hand strikes with. */
const List<Str> ONE_HANDED = {"sword", "club", "hatchet", "mace", "truncheon", "dagger", "sabre", "machete", "bat", "prybar", "wrench", "hammer", "mallet", "sickle", "torch", "gladius", "stoneaxe", "flintknife", "skinningknife", "handaxe", "katana", "rapier", "warhammer", "cleaver", "cutlass", "scimitar", "throwknife", "arcblade", "shockbaton", "stoneclub", "fryingpan", "rollingpin", "poker", "trowel", "iceaxe", "boltcutters", "geohammer", "billhook", "falchion", "warflail", "morningstar", "chain", "brokenbottle", "boneclub", "obsidianclub", "khopesh", "tomahawk", "throwaxe", "chainblade", "vibroknife", "tennisracket", "golfclub", "hockeystick", "foil", "rugbeater", "kukri", "swordcane"};
const List<Str> LONG_GUNS = {"carbine", "compactsmg", "lmg", "pumpgun", "marksman"}, OTHER_GUNS(LONG_GUNS.begin() + 1, LONG_GUNS.end());
List<Str> guns(List<Str> a, const List<Str>& b, const List<Str>& c = {}) { return a.insert(a.end(), b.begin(), b.end()), a.insert(a.end(), c.begin(), c.end()), a; }

/** What the hands have hold of, clip by clip. Where a clip is not listed its hands are empty; the pocket clips say theirs, and their marks, where they are made (pockets.h). */
Named<HandUses> held() {
  // (what is handed over is the game's to name: `prefer`)
  const List<Str> HANDY = {"loaf", "apple", "ball", "coin", "sheet", "key", "phone", "purse", "stone", "letter", "football", "basketball", "flowers", "giftbox", "keycard", "datachip", "bandage", "herbs", "nails", "banknotes", "radio", "brick", "orb", "holoprojector", "handcuffs", "dice", "pocketwatch", "cards", "badge", "towel", "gem", "egg", "bone", "powercell", "tinderbox", "cheese", "rationpack", "matchbox", "doll", "toyhorse", "inkwell", "ticket", "bankcard", "snare", "sampletube", "dynamite", "hourglass", "passport", "firebottle", "offeringbowl", "runestones", "fatecards", "stateorb", "laurelwreath", "chesspiece", "trophy", "pillbottle", "thermometer", "poulticebowl", "beaker", "specimenjar", "tweezers", "samplebag", "callipers", "menu", "cashbox", "remote", "gamepad", "creditchit", "stim", "artefact", "probe", "shoebrush", "chalkline", "bambooslips", "soap", "discus", "stopwatch", "throwstar", "crowncushion", "corkscrew", "nutcracker", "tallystick", "quipu", "leechjar"};
  Named<HandUses> all;
  const auto each = [&](const auto& names, const HandUses& use) { for (const auto& n : names) all[n] = use; };
  // what one sees of one's own hands (view.h): the gun is the one the character was told (`Flexoid::armed`)
  const HandUse gun = of("carbine", handle("gun, by its grip"), guns(OTHER_GUNS, {"sidearm"}));
  List<Str> views;
  for (const auto& [name, def] : VIEW()) views.push_back(name);
  each(views, {.L = handle("gun, by its fore-end: and what the clip has that hand take, a magazine, a shell"), .R = gun});
  each(List<Str>{"AimGun", "FireGun", "LeanLeft", "LeanRight", "BlindFire", "KickDoor"}, {.L = handle("gun, by its fore-end"), .R = gun});
  each(List<Str>{"DownFall", "DownAim", "DownFire", "DownDrag", "DownRise", "ReviveTake"}, {.R = of("sidearm", handle("pistol, by its grip"), {"pistol"})});
  each(List<Str>{"BladeParry", "Riposte"}, {.R = also(handle("blade, or a club with something to it"), ONE_HANDED)});
  each(List<Str>{"CarryReversed", "ReverseStab"}, {.R = of("dagger", handle("dagger, the other way up: its blade out of the fist past the little finger"), {"flintknife", "skinningknife", "throwknife"})});
  each(List<Str>{"CutAcross", "CutBack", "CutDown"}, {.R = also(handle("one-handed weapon"), ONE_HANDED)});
  each(List<Str>{"KneelArmedReady", "KneelArmedHold", "KneelArmedEnd"}, {.R = of("sword", handle("one-handed weapon, its point let down to the ground"), List<Str>(ONE_HANDED.begin() + 1, ONE_HANDED.end()))});
  each(List<Str>{"CutQuick"}, {.R = also(handle("one-handed weapon"), ONE_HANDED)});
  each(List<Str>{"StabQuick"}, {.R = also(handle("dagger, or any one-handed weapon with a point"), ONE_HANDED)});
  each(List<Str>{"PunchQuick"}, {.R = also(handle("the fist: bare, or in iron"), {"knuckledusters"})});
  each(List<Str>{"HewAcross", "HewBack", "HewDown", "HewQuick"}, {.L = second("the same haft, a fist nearer its end"), .R = of("greatsword", handle("two-handed weapon, the leading fist under its head or cross"), {"greataxe", "maul", "sledgehammer", "splittingmaul", "broadaxe", "bat", "boneclub", "obsidianclub", "chainblade"})});
  each(List<Str>{"StaffSweep", "StaffButt", "StaffDown", "StaffQuick"}, {.L = second("the same shaft, the lead fist 46 cm nearer the top"), .R = of("staff", handle("staff or pole arm, the rear fist a third of the way up the shaft"), {"wizardstaff", "halberd", "spear", "glaive", "totemstaff", "measuringrod", "trident", "boathook"})});
  // a crossbow over open ground, and over the rim of a tall shield that stands by itself
  each(List<Str>{"AimCrossbow", "ShootCrossbow"}, {.L = second("its tiller, from below"), .R = of("crossbow", handle("crossbow, by its grip: its nose straight ahead"), {"harpoongun", "handcannon", "matchlock", "blunderbuss"})});
  each(List<Str>{"AimBehind", "ShootBehind"}, {.L = second("the tiller of the crossbow, from below"), .R = of("crossbow", handle("crossbow, by its grip: its tiller on the rim of the shield")), .leftFirst = true});
  all.take({
    // (a blow is struck with what the fighter has: the thing drawn from the outfit, or the one the game names with `prefer`; none is made unasked)
    {"Attack", {.R = also(handle("one-handed weapon: sword, club, hand axe, or what is to hand"), ONE_HANDED)}},
    {"BackStab", {.R = of("dagger", handle("dagger or short blade, driven in from below"), {"gladius", "flintknife", "skinningknife", "machete"})}},
    {"TwinCut", {.L = of("dagger", handle("another one"), {"gladius", "sword", "sabre", "hatchet", "machete", "cutlass", "sickle", "flintknife", "skinningknife"}), .R = of("dagger", handle("dagger or short blade"), {"gladius", "sword", "sabre", "hatchet", "machete", "cutlass", "sickle", "flintknife", "skinningknife"})}},
    {"Slash", {.R = also(handle("blade"), {"sword", "sabre", "machete", "dagger", "sickle", "gladius", "katana", "rapier", "cutlass", "scimitar", "arcblade", "billhook", "ridingcrop", "falchion", "khopesh", "obsidianclub", "chainblade", "vibroknife", "ritualknife", "kukri", "swordcane", "rugbeater"})}},
    {"Stab", {.R = also(handle("blade, or a short spear"), {"gladius", "sword", "dagger", "sabre", "stabspear", "spear", "javelin", "harpoon", "trident", "flintknife", "skinningknife", "rapier", "katana", "halberd", "cutlass", "throwknife", "arcblade", "brokenbottle", "vibroknife", "ritualknife", "glaive", "foil", "kukri", "swordcane", "handdart"})}},
    {"Crack", {.R = of("whip", handle("a whip: its handle in the fist, the thong out past the thumb"), {"chain"})}},
    {"SpearThrust", {.L = second("spear or staff, the lead fist 46 cm nearer the point"), .R = of("spear", handle("spear or staff, the rear fist a third of the way up the shaft"), {"staff", "trident", "javelin", "harpoon", "wizardstaff", "halberd", "goad", "pike", "glaive", "boathook"})}},
    {"ShieldGuard", {.L = of("shield", handle("shield, by the bar behind its boss: the board before the knuckles"), {"scutum", "kiteshield", "riotshield", "hideshield", "signshield", "buckler", "pavise"}), .R = also(handle("one-handed weapon, low beside the shield"), {"sword", "hatchet", "mace", "club", "sabre", "machete", "dagger", "truncheon", "shockbaton", "stabspear", "falchion", "khopesh", "warflail", "morningstar", "tomahawk"}), .leftFirst = true}},
    {"ShieldBlock", {.L = of("shield", handle("shield, by the bar behind its boss: thrown up and tipped back"), {"scutum", "kiteshield", "riotshield", "hideshield", "signshield", "buckler", "pavise"}), .R = also(handle("one-handed weapon, low beside the shield"), {"sword", "hatchet", "mace", "club", "sabre", "machete", "dagger", "truncheon", "shockbaton", "stabspear", "falchion", "khopesh", "warflail", "morningstar", "tomahawk"}), .leftFirst = true}},
    {"RaiseShield", {.L = of("shield", handle("shield, by the bar behind its boss: up before the breast, its rim under the eyes"), {"scutum", "kiteshield", "riotshield", "hideshield", "signshield", "buckler", "pavise"})}},
    {"BraceShield", {.L = of("shield", handle("shield, by the bar behind its boss: before the breast, a blow driven into it"), {"scutum", "kiteshield", "riotshield", "hideshield", "signshield", "buckler", "pavise"}), .R = also(handle("one-handed weapon, low beside the shield"), {"sword", "hatchet", "mace", "club", "sabre", "machete", "dagger", "truncheon", "shockbaton", "stabspear", "falchion", "khopesh", "warflail", "morningstar", "tomahawk"}), .leftFirst = true}},
    {"PlantShield", {.L = until(SKIRMISHED.Plant.stands, of("pavise", handle("a tall shield, by the grip behind it: rammed into the ground, and let go of once its stay is out"))), .R = of("crossbow", handle("crossbow, by its grip: held off to its side, then brought to the rim")), .leftFirst = true}},
    {"TakeUpShield", {.L = since(SKIRMISHED.TakeUp.on, of("pavise", handle("a tall shield, by the grip behind it: out of the ground and onto its arm"))), .R = of("crossbow", handle("crossbow, by its grip: held off to its side")), .leftFirst = true}},
    {"SlingQuick", {.R = of("sling", handle("a sling, the ends of its strings in the fist"), {"bola"})}},
    {"Lob", {.R = until(SKIRMISHED.Lob, of("potion", handle("bottle or flask, by its neck or round its body: the neck past the thumb"), {"firebottle", "labflask", "medbottle", "bottle"}))}},
    {"SetSnare", {.L = until(SKIRMISHED.Loop[1], since(SKIRMISHED.Loop[0], fixed("the loop of the snare, opened"))), .R = until(SKIRMISHED.Snare, of("snare", item("a snare on the flat of the hand: its peg pressed into the ground, its loop upright beside it")))}},
    {"ShieldBash", {.L = of("shield", handle("shield, by the bar behind its boss: driven out flat at who stands before it"), {"scutum", "kiteshield", "riotshield", "hideshield", "signshield", "buckler"}), .R = also(handle("one-handed weapon, low beside the shield"), {"sword", "hatchet", "mace", "club", "sabre", "machete", "dagger", "truncheon", "shockbaton", "stabspear", "falchion", "khopesh", "warflail", "morningstar", "tomahawk"}), .leftFirst = true}},
    {"Lunge", {.R = also(handle("thrusting blade, its point at the target"), {"rapier", "sword", "sabre", "gladius", "dagger", "katana", "cutlass", "arcblade", "foil", "swordcane"})}},
    {"HoldTorch", {.R = of("torch", handle("a light held up before the shoulder, its flame above the fist: torch, candlestick"), {"candle", "wizardstaff", "banner", "flare", "beacon", "sunsymbol", "sceptre", "flag", "ritetorch", "chamberstick", "plantflag", "probe", "stickmask", "stoppaddle", "balloon", "beesmoker"})}},
    {"RaiseLantern", {.R = hung(of("hurricane", handle("a lamp or a lantern by its bail, held up at the side level with the face: it hangs straight down from the fist"), {"lantern", "oillamp", "plumbline", "fishstring", "gamebird", "rabbit", "samplebag", "astrolabe"}))}},
    {"BearStandard", {.L = second("the same pole a forearm higher, across the body"), .R = of("banner", handle("a standard or a flag by its pole, upright before the right hip: the fist low on it"), {"flag", "halberd", "spear", "staff", "wizardstaff", "ritetorch", "pike", "glaive", "lance", "totemstaff", "measuringrod", "placard", "plantflag", "fruitpicker", "boathook"})}},
    {"TellBeads", {.R = hung(of("prayerbeads", handle("a string of beads over the fingers of the fist, before the breast: the loop hangs under it")))}},
    {"WaveFlag", {.R = of("flag", handle("a flag or a standard, swung overhead by its staff"), {"banner", "signalflag", "stoppaddle"})}},
    {"Toast", {.R = of("cup", handle("cup raised to somebody, upright"), {"tankard", "goblet", "drinkinghorn", "wineglass", "papercup", "chalice", "tincan", "trophy"})}},
    {"RollDice", {.R = of("dice", item("dice, shaken in the fist and cast", 0, 1.12))}},
    {"Knead", bothHave(fixed("the dough on the table top, under the heels of the hands"))},
    {"ScrubFloor", {.L = fixed("the floor, leaned on"), .R = of("scrubbrush", item("scrubbing brush, its bristles down under the palm"))}},
    {"CarryTray", {.R = of("tray", item("tray, flat on the open hand: the palm under its middle"), {"servingdish", "crowncushion"})}},
    {"Announce", {.R = of("microphone", drunk(handle("microphone, its head 9 cm out past the thumb")), {"megaphone"})}},
    {"Weigh", {.R = of("scales", handle("hand scales, by the stirrup at the top: the beam and the pans hang under the fist"))}},
    {"FanSelf", {.R = of("fan", handle("folding fan, by the ends of its sticks: the open leaf above the fist"), {"featherfan", "stickmask"})}},
    {"Deal", {.R = of("cards", item("deck of cards, squared up on the palm"), {"fatecards"})}},
    {"Grind", {.L = of("mortar", item("mortar, level on the palm"), {"poulticebowl"}), .R = of("pestle", handle("pestle, its heavy end 11 cm down past the little finger and in the mortar")), .leftFirst = true}},
    {"Drum", {.L = of("handdrum", handle("hand drum, by its handle: the hoop above the fist, its skin towards the palm"), {"spiritdrum"}), .R = second("the skin of the drum, beaten with the flat of the fingers")}},
    {"Photograph", {.L = second("camera, by its other end"), .R = of("camera", handle("camera, by the grip at its right end: the body to the left of the fist, the lens forward"))}},
    {"BlowWhistle", {.R = of("whistle", drunk(handle("whistle, its barrel in the fist: the mouthpiece 5 cm out past the thumb")), {"duckcall"})}},
    {"BlowDart", {.L = second("the pipe, a forearm further from the lips"), .R = of("blowpipe", drunk(handle("blowpipe, a hand from its mouth end: that is 9 cm out past the thumb, and the pipe runs on the other way")))}},
    {"BlowHorn", {.R = of("horn", drunk(handle("horn, below its mouthpiece: that is 9 cm out past the thumb")), {"heraldtrumpet", "conch", "ramshorn"})}},
    {"PlayPipe", {.L = second("pipe, above the right hand"), .R = of("pipe", drunk(handle("pipe, low on it: its mouthpiece 20 cm out past the thumb")), {"boneflute"})}},
    {"PickFruit", {.R = of("apple", item("the fruit that is picked", 1.3))}},
    {"Bless", {.R = of("sunsymbol", handle("a holy thing held out over who is blessed"), {"sceptre", "wand", "candle", "chamberstick", "incense", "ritualknife", "crookofoffice", "stickmask", "prayerwheel"})}},
    {"Strum", {.L = of("lyre", handle("lyre, by the nearer of its two arms: upright against the left of the chest, its strings towards the palm"), {"smallharp"}), .R = second("the strings, plucked with the fingertips")}},
    {"WandCast", {.R = of("wand", handle("wand, by its grip: its tip 27 cm out past the thumb, pointed where the spell goes"), {"pointer"})}},
    {"Umbrella", {.R = of("umbrella", handle("umbrella, by its handle before the chest: the canopy 80 cm up the shaft, over the head"), {"parasol"})}},
    {"BannerShoulder", {.R = of("banner", handle("a banner or a flag by its pole, 70 cm of that under the fist: over the right shoulder"), {"flag", "ritetorch"})}},
    {"BannerSet", {.L = since(0.45, until(STANDARD.set.left, second("the pole, 29 cm higher"))), .R = until(STANDARD.set.right, of("banner", handle("a banner by its pole, the lower of two fists: its foot 0.7 m under it")))}},
    {"BannerTake", {.L = since(STANDARD.take.left, until(1.7, second("the pole, 29 cm higher"))), .R = since(STANDARD.take.right, of("banner", handle("a banner that stands in the ground, by its pole, the lower of two fists")))}},
    {"CarryBlade", {.R = also(handle("one-handed weapon, drawn and low"), ONE_HANDED)}},
    {"CarryShield", {.L = of("shield", handle("shield, by the bar behind its boss: on its arm, the board out to that side"), {"scutum", "kiteshield", "riotshield", "hideshield", "signshield", "buckler", "pavise"})}},
    {"CarryStaff", {.R = of("staff", handle("staff or pole arm, upright at the side, its foot off the ground"), {"wizardstaff", "spear", "trident", "halberd", "glaive", "javelin", "harpoon", "stabspear", "totemstaff", "boathook"})}},
    {"CarryGreat", {.L = second("the same haft, a fist nearer its end"), .R = of("greatsword", handle("two-handed weapon, over the shoulder"), {"greataxe", "maul", "sledgehammer", "splittingmaul", "broadaxe", "bat", "boneclub", "obsidianclub", "chainblade"})}},
    {"CarryCrossbow", {.L = second("its tiller, from below"), .R = of("crossbow", handle("crossbow, by its grip: across the body, its nose down"), {"harpoongun", "handcannon", "matchlock", "blunderbuss"})}},
    {"SpearGuard", {.L = second("spear or staff, the lead fist 46 cm nearer the point"), .R = of("spear", handle("spear or staff, the rear fist a third of the way up the shaft: held level, its point at a chest"), {"staff", "trident", "javelin", "harpoon", "wizardstaff", "halberd", "pike", "glaive", "boathook"})}},
    {"StaffStrike", {.L = second("the same shaft, the lead fist 46 cm nearer the top"), .R = of("staff", handle("staff or pole arm, the rear fist a third of the way up the shaft: its top comes down from over the shoulder onto a head"), {"wizardstaff", "halberd", "spear", "glaive", "totemstaff", "measuringrod"})}},
    {"GreatSlash", {.L = second("the same grip, a fist nearer the pommel"), .R = of("greatsword", handle("two-handed sword or great axe, the fist under the cross: its edge goes round level, at the height of the chest"), {"greataxe", "halberd", "chainblade", "glaive"})}},
    {"Smash", {.L = second("two-handed weapon: maul, great axe"), .R = of("maul", handle("two-handed weapon: maul, great axe"), {"sledgehammer", "greataxe", "greatsword", "bat", "splittingmaul", "broadaxe", "boneclub", "obsidianclub"})}},
    {"AimPistol", {.L = second("pistol"), .R = of("pistol", handle("pistol"), {"revolver", "blaster", "flintlock", "raygun", "stungun", "sidearm", "flaregun", "foamgun", "needlegun", "nailgun", "pepperspray", "signallamp", "hairdryer"})}},
    {"FirePistol", {.L = second("pistol"), .R = of("pistol", handle("pistol"), {"revolver", "blaster", "flintlock", "raygun", "stungun", "sidearm", "flaregun", "needlegun", "nailgun"})}},
    {"AimKneel", {.L = second("long gun, under its fore-end"), .R = of("rifle", handle("long gun, by its grip: on one knee"), guns({"huntingrifle", "sniperrifle", "shotgun", "crossbow", "blastrifle", "musket", "smg", "plasmarifle", "mininglaser"}, LONG_GUNS, {"blunderbuss", "railgun", "matchlock", "handcannon", "tranqgun", "harpoongun", "netgun"}))}},
    {"AimRifle", {.L = second("long gun, under its fore-end"), .R = of("rifle", handle("long gun, by its grip"), guns({"huntingrifle", "sniperrifle", "shotgun", "crossbow", "blastrifle", "musket", "smg", "plasmarifle", "mininglaser"}, LONG_GUNS, {"blunderbuss", "railgun", "matchlock", "handcannon", "tranqgun", "harpoongun", "netgun"}))}},
    {"AimProne", {.L = second("long gun, under its fore-end"), .R = of("sniperrifle", handle("long gun, by its grip: lying on the front, up on both elbows"), guns({"huntingrifle", "rifle", "shotgun", "crossbow", "blastrifle", "musket", "smg", "plasmarifle"}, LONG_GUNS, {"railgun"}))}},
    {"DropProne", {.L = second("long gun, under its fore-end"), .R = of("sniperrifle", handle("long gun, by its grip: taken down from the standing aim onto the ground"), guns({"huntingrifle", "rifle", "shotgun", "crossbow", "blastrifle", "musket", "smg", "plasmarifle"}, LONG_GUNS))}},
    {"RiseProne", {.L = second("long gun, under its fore-end"), .R = of("sniperrifle", handle("long gun, by its grip: brought up off the ground into the standing aim"), guns({"huntingrifle", "rifle", "shotgun", "crossbow", "blastrifle", "musket", "smg", "plasmarifle"}, LONG_GUNS))}},
    {"FireProne", {.L = second("long gun, under its fore-end"), .R = of("sniperrifle", handle("long gun, by its grip: lying on the front, up on both elbows"), guns({"huntingrifle", "rifle", "shotgun", "crossbow", "blastrifle", "musket", "smg", "plasmarifle"}, LONG_GUNS, {"railgun"}))}},
    {"FireKneel", {.L = second("long gun, under its fore-end"), .R = of("rifle", handle("long gun, by its grip: on one knee"), guns({"huntingrifle", "sniperrifle", "shotgun", "crossbow", "blastrifle", "musket", "smg", "plasmarifle", "mininglaser"}, LONG_GUNS, {"blunderbuss", "railgun"}))}},
    {"FireRifle", {.L = second("long gun, under its fore-end"), .R = of("rifle", handle("long gun, by its grip"), guns({"huntingrifle", "sniperrifle", "shotgun", "crossbow", "blastrifle", "musket", "smg", "plasmarifle", "mininglaser"}, LONG_GUNS, {"blunderbuss", "railgun", "matchlock", "handcannon", "tranqgun", "harpoongun", "netgun"}))}},
    {"Rack", {.L = second("the slide under the barrel: hauled back 9 cm and shoved home"), .R = of("shotgun", handle("pump gun, by its grip, at the aim"), {"pumpgun"})}},
    // what one sees of one's own hands (view.ts): the gun is the one the character was told (`Flexoid.armed`)
    {"ReviveGive", {.R = until(2.3, since(0.8, of("injector", handle("injector, to the chest of the one who is down"))))}},
    {"ThrowGun", {.L = until(1.2, since(0.4, of("fraggrenade", handle("grenade, from the belt"), {"smokegrenade", "flashgrenade"}))), .R = of("carbine", handle("gun, by its grip: low, while the other hand throws"), guns(OTHER_GUNS, {"sidearm"}))}},
    {"RadioGun", {.L = fixed("the switch of a radio, at the left shoulder"), .R = of("carbine", handle("gun, by its grip: low, the muzzle to the ground"), guns(OTHER_GUNS, {"sidearm"}))}},
    {"PlantCharge", {.L = handle("the edge of the charge, and its switch"), .R = until(1.02, of("breachcharge", handle("breaching charge, by the handle on its back"), {"magclamp"}))}},
    {"ViewThrow", {.L = until(1.2, since(0.4, of("fraggrenade", handle("grenade"), {"smokegrenade", "flashgrenade"}))), .R = of("carbine", handle("gun, by its grip"), guns(OTHER_GUNS, {"sidearm"}))}},
    {"ViewInject", {.L = handle("nothing: the arm it goes into"), .R = of("injector", handle("injector"))}},
    {"ViewPlant", {.L = handle("the edge of the charge, and its switch"), .R = until(1.02, of("breachcharge", handle("breaching charge, by the handle on its back"), {"magclamp"}))}},
    {"ReloadPistol", {.L = second("the pistol, and the magazine or the cell that goes up into its grip"), .R = of("pistol", handle("pistol, drawn back before the chest with its muzzle up"), {"blaster", "raygun", "stungun", "sidearm"})}},
    {"Reload", {.L = second("long gun, and the magazine that goes into it"), .R = of("rifle", handle("long gun, by its grip"), {"blastrifle", "smg", "carbine", "compactsmg", "lmg", "marksman"})}},
    {"Shoot", {.L = of("bow", handle("bow, by its grip: upright, its string toward the other hand and drawn by it (`ClipProp.strung`), the arrow the bow's own"), {"longbow", "horsebow"}), .R = item("the string, hooked by the fingers under the arrow, from the nocking to the loose", 0.5, 1.65)}},
    {"ChopLog", {.L = second("felling axe, on the haft beside the other fist"), .R = of("axe", handle("felling axe, held near the end of the haft"), {"fireaxe", "splittingmaul", "adze", "broadaxe"})}},
    {"Chop", {.L = second("felling axe, on the haft beside the other fist"), .R = of("axe", handle("felling axe, held near the end of the haft"), {"fireaxe", "splittingmaul", "adze", "broadaxe"})}},
    {"Mine", {.L = second("pickaxe, on the haft beside the other fist"), .R = of("pickaxe", handle("pickaxe, held near the end of the haft"), {"iceaxe"})}},
    {"Dig", {.L = second("spade or shovel, lower on its shaft"), .R = of("spade", handle("spade or shovel, by the crossbar at its top: the bar in the fist, the shaft out along the knuckles (+Z), a metre to the point of the blade"), {"shovel", "pitchfork", "diggingstick"})}},
    {"Hammer", {.L = fixed("the work on the bench or anvil"), .R = of("hammer", handle("hammer, or a heavier one: its face out past the thumb, 20 to 26 cm from the fist"), {"mallet", "handaxe", "drillhammer", "geohammer"})}},
    {"Chisel", {.L = of("chisel", handle("chisel: its edge on the work, 13.5 cm under the fist, its head 8 cm over it"), {"stonechisel", "wedge", "drillsteel", "tentpeg"}), .R = of("mallet", handle("mallet: its face 26 cm up the haft and 7 cm off it, down on the head of the chisel"), {"hammer", "stonehammer", "drillhammer", "geohammer"})}},
    {"Repair", {.L = fixed("the machine being mended"), .R = of("wrench", handle("wrench, spanner or screwdriver"), {"screwdriver", "pliers", "multitool", "awl", "solderingiron"})}},
    {"Stir", {.L = of("pot", fixed("the pot, by its handle at the rim, palm down: held level there, it stands on the stove")), .R = of("spoon", handle("spoon or ladle, its bowl 23 cm from the fist and down in the pot"), {"ladle", "whisk"})}},
    {"Slice", {.L = fixed("what is cut, held down on the board"), .R = of("knife", handle("kitchen knife, edge down"), {"flintknife", "skinningknife", "cleaver", "scalpel", "leatherknife"})}},
    {"Sweep", {.L = second("broom, a forearm down the stick"), .R = of("broom", handle("broom or rake, held near the top of its stick, its head 1.17 m down from the fist"), {"rake", "mop", "vacuum"})}},
    {"Hoe", {.L = second("hoe, 38 cm down the stick"), .R = of("hoe", handle("hoe, held near the top of its stick, its blade 1.17 m down from the fist"))}},
    {"Mow", {.L = second("scythe, 46 cm down the snath"), .R = of("scythe", handle("scythe, by the top of its snath, the heel of the blade 1.3 m down from the fist"))}},
    {"Paddle", {.L = second("paddle, 52 cm down the shaft"), .R = of("paddle", handle("paddle, by the top of its shaft under the knob: the middle of the blade 1.3 m down from the fist, its faces fore and aft"))}},
    {"PlayLute", {.L = of("lute", handle("lute or guitar, by its neck: across the belly, the head up to the left past the thumb, the body down to the right hip, its strings out ahead"), {"guitar"}), .R = second("the strings, 42 cm down from the other fist: struck down and up with the fingertips")}},
    {"Fiddle", {.L = of("fiddle", handle("fiddle, by its neck: the scroll out past the thumb, the body back to the collar bone under the jaw, its belly and strings up")), .R = of("fiddlebow", handle("bow, by its frog: the stick out past the thumb across the strings, its hair to the palm side and on them")), .leftFirst = true}},
    {"Smoke", {.R = of("tobaccopipe", drunk(handle("pipe, by its stem over the bowl: the mouthpiece 12.5 cm out past the thumb")))}},
    {"Conduct", {.R = of("baton", handle("baton, by its grip: the tip 32 cm out past the thumb"), {"wand", "drumstick", "pointer"})}},
    {"PresentArms", {.L = second("long gun, on its fore-end"), .R = of("rifle", handle("long gun, by its grip: upright before the middle of the body, its muzzle up"), {"huntingrifle", "musket", "shotgun", "blastrifle", "plasmarifle"})}},
    {"Reap", {.L = fixed("the stalks, a bunch of them gathered in the fist at the height of the knee"), .R = of("sickle", handle("sickle, its blade out past the thumb and hooked round the stalks"))}},
    {"Paint", {.L = hung(of("paintcan", handle("paint can, by its bail: it hangs from the fist before the left hip"))), .R = of("wallbrush", handle("wall brush, its hairs out past the thumb: down into the can, then flat on a wall half a metre ahead"), {"paintroller", "squeegee"})}},
    {"Sow", {.L = hung(of("seedbag", handle("seed bag, by its strap: it hangs from the fist before the left hip"))), .R = fixed("the seed: a handful out of the bag, flung wide")}},
    {"LowerRope", {.L = fixed("the rope, half a round after the other hand"), .R = fixed("a rope that goes out ahead and down (from 93 cm up and 20 cm ahead, at the belly, to 72 cm up and 47 cm ahead), let out hand over hand 17 cm a second")}},
    {"PileStone", {.L = second("the stone, as it is laid down"), .R = of("stone", item("a stone as big as a fist or two, taken up from the ground at the right and laid on the mound", LAID.on, 3.8), {"brick"})}},
    {"TakeSlow", {.L = second("it too, from the breast on"), .R = of("loaf", item("what is held out, taken from under: 44 cm ahead of the breast", TAKEN.on), {"apple", "bowl", "waterskin"})}},
    {"EatHungry", {.L = second("the bread"), .R = of("loaf", drunk(item("bread, in both hands")), {"apple"})}},
    {"WalkLaden", bothHave(fixed("the straps of the load on the back, at the breast"))},
    {"Haul", {.L = fixed("the rope, half a round after the other hand"), .R = fixed("a rope that runs down from ahead and above (through 1.2 m up, 0.38 m ahead) to the belly: taken hand over hand")}},
    {"Plant", {.L = fixed("a seedling, by its stem: brought from a tray at the left and held upright in its hole, 0.4 m ahead"), .R = also(fixed("the earth, drawn in round the stem and pressed down; or a small tool that does it"), {"dibber", "handfork", "trowel"})}},
    {"Weld", {.L = fixed("the work on the bench, held flat"), .R = of("weldtorch", handle("welding torch, by its grip: the nozzle turned down to a seam on a bench, 0.9 m up and 0.44 m ahead"), {"plasmacutter", "solderingiron", "anglegrinder"})}},
    {"Forge", {.L = of("tongs", handle("tongs: their jaws 42 cm out past the thumb, the iron in them on the anvil")), .R = of("mallet", handle("heavy hammer, or a lighter one: its face 23 cm up the haft, down on the iron on an anvil 0.76 m up and 0.46 m ahead"), {"hammer"})}},
    {"Sew", {.L = item("the cloth that is sewn, held up before the belly"), .R = of("needle", item("needle, pinched, its point to the cloth: in, and drawn out to the right"), {"tweezers"})}},
    {"Row", {.L = of("oar", handle("the other oar, in the rowlock at the other side")), .R = of("oar", handle("oar, by its grip: in a rowlock 60 cm out past the thumb and 0.72 m to that side of the thwart, the blade beyond"))}},
    {"Wring", bothHave(handle("a wet cloth gathered to a rope: twisted between the two fists"))},
    {"Chainsaw", {.L = second("chainsaw, by the hoop of its front handle: 15 cm up the rear grip and 31 cm ahead of it"), .R = of("chainsaw", handle("chainsaw, by its rear handle: the bar out along the knuckles and a little down, through a log 0.7 m ahead"), {"hedgetrimmer"})}},
    {"Drill", {.L = fixed("the wall, leaned on beside the hole"), .R = of("drill", handle("power drill, by its pistol grip: the bit out along the knuckles, 6.5 cm over the fist, into a wall half a metre ahead"), {"sampledrill", "foamgun", "nailgun"})}},
    {"Jackhammer", {.L = second("jackhammer, by the other end of the bar, 28 cm along it"), .R = of("jackhammer", handle("jackhammer, by one end of the bar across its top, the back of the hand up: the steel straight down from the palms, its point 95 cm under the bar"))}},
    {"Thresh", {.L = second("flail, on the end of the staff under the other fist"), .R = of("flail", handle("flail, held 24 cm up from the end of its staff: the staff 1.05 m out past the thumb, the beater on from there"))}},
    {"Lay", {.L = of("brick", item("brick, held from above: the hand over it, its long way across the body"), {"stone"}), .R = of("masontrowel", handle("mason's trowel: its blade 11 to 31 cm past the thumb, flat on a wall top 0.9 m up and 0.46 m ahead, then on edge against its face"), {"trowel"})}},
    {"Snip", {.L = fixed("the cloth on the table, held flat beside the cut"), .R = of("scissors", handle("scissors, the back of the hand up: the blades out past the thumb and away from the cutter, the lower one on the table"), {"shears"})}},
    {"Pump", bothHave(fixed("the bar across the end of the handle of a pump or a bellows, 28 cm between the fists, the backs of the hands up"))},
    {"Barrow", {.L = second("the other handle, 56 cm to the left"), .R = of("wheelbarrow", handle("wheelbarrow, by its right handle with the thumb forward: the fists 0.62 m up beside the hips, its wheel on the ground 1.3 m ahead"))}},
    {"Milk", bothHave(fixed("what is milked: a teat in each fist, half a metre up and ahead of the stool, a pail under them"))},
    {"HangWash", {.L = fixed("the line: a peg pushed on beside the other hand, the piece smoothed along"), .R = of("cloth", item("a piece of washing from the basket: held up to the line by its edge till it is pegged", 0, 2.1), {"towel", "sheet"})}},
    {"Measure", {.L = of("rule", item("rule, flat on the table under the flat of the hand: its length across the palm, most of it out to the right, its marked edge away from the body"), {"tapemeasure"}), .R = of("pen", item("pencil, in the fingertips with its point down: it ticks the table at the far edge of the rule"), {"stylus"}), .leftFirst = true}},
    {"Pitch", {.L = second("hay fork, lower on its shaft"), .R = of("pitchfork", handle("hay fork, by the crossbar at its top: the bar in the fist, the shaft out along the knuckles (+Z), a metre to the points of the tines"))}},
    {"ThrowSpear", {.R = until(0.66, of("javelin", handle("javelin or light spear, lying in the upturned hand beside the ear: its point out past the thumb, at the mark"), {"spear", "harpoon", "handdart"}))}},
    {"Curl", bothHave(of("dumbbell", handle("dumbbell, by its bar: a weight at each end of the fist")))},
    {"Cycle", {.L = second("the other grip, 42 cm to the left"), .R = of("bicycle", handle("bicycle, by the right grip of its bar with the knuckles forward: the bar 1.02 m up and half a metre ahead of the hips, its wheels on the ground"))}},
    {"Fry", {.L = fixed("the edge of the stove, leaned on"), .R = of("fryingpan", handle("frying pan, by its long handle: the pan ahead of the fist on a stove 0.9 m up, open upward"))}},
    {"RollDough", {.L = second("rolling pin, by its other handle, 33 cm from the first"), .R = of("rollingpin", handle("rolling pin, by one handle: the roller out past the thumb across a table 0.9 m up"))}},
    {"ShowPapers", {.R = of("badge", item("badge, pass or paper, on the open hand: held up before the shoulder with its face to whoever asks"), {"letter", "keycard", "sheet", "banknotes", "ticket", "bankcard", "passport", "creditchit"})}},
    {"ReadMap", {.L = of("map", item("map, open on the hand as the book of `Read` is: its fold on the palm, its drawn face to the grip's +Z")), .R = second("map: under its other half, then off it to point the way")}},
    {"Saw", {.L = fixed("the board that is sawn, held down"), .R = of("saw", handle("hand saw: the blade out along the knuckles, its teeth down"), {"twomansaw", "bonesaw"})}},
    {"Wipe", {.L = fixed("the table top, leaned on"), .R = of("cloth", item("cloth, flat under the hand"), {"towel", "scrubbrush"})}},
    {"Write", {.L = fixed("the paper, held flat on the desk"), .R = of("pen", item("pen or pencil, in the fingertips with its point down"), {"quill", "brush"})}},
    {"TakeNotes", {.L = of("board", item("clipboard, pad or slate, lying on the open hand: its back on the palm (1.8 cm under the grip point), its face to the grip's +Z and 1 cm under the point, its top to +Y, the hand under its left half"), {"slate", "datapad", "waxtablet", "laptop", "claytablet"}), .R = of("pen", item("pen or pencil, in the fingertips with its point down"), {"stylus", "chalk"}), .leftFirst = true}},
    {"Lever", {.L = second("the bar, a forearm along it from the other fist"), .R = of("prybar", handle("pry bar or iron bar, by its end with the hand on top of it: the claw 72 cm out past the thumb and turned up, to the back of the hand"), {"boltcutters"})}},
    {"CarryHung", {.R = hung(of("bucket", handle("a pail, a basket, a lantern or a kettle by the bail or the handle over its top: it hangs straight down from the fist"), {"basket", "lantern", "kettle", "lasso", "grapplinghook", "climbingrope", "suitcase", "briefcase", "shoppingbag", "toolbox", "jerrycan", "extinguisher", "amphora", "firstaid", "handbag", "oxybottle", "ropecoil", "oillamp", "milkpail", "cablecoil", "castnet", "paintcan", "seedbag", "minelamp", "tote", "lunchbox", "clothesiron", "feedbucket", "eggbasket", "creel", "fishstring", "gamebird", "rabbit", "plumbline", "pulleyblock", "saddlebag", "fightnet", "censer", "chain", "samplebag", "astrolabe", "biocanister", "cashbox", "fuelrod", "tetherreel", "containmentjar", "chamberpot", "crabpot", "anchor", "shopsign", "hoop", "surfboard", "quipu", "puppet", "healercase"}))}},
    {"CarryCrook", {.R = of("basket", second("a basket by its hoop in the crook of this elbow: it is in no hand but hangs from the forearm (`ClipInfo.borne`, `ClipProp.borne`), the hand loosely shut before the ribs"), {"eggbasket"})}},
    {"CarryArms", {.L = second("the sack: this forearm under its foot"), .R = of("grainsack", second("a tied sack in both arms against the belly: it is in no hand but borne on the chest (`ClipInfo.borne`, `ClipProp.borne`), this arm round its side"), {"parcel", "blanket", "firewood", "kindling", "pillow", "newsbundle"})}},
    {"SetDownPail", {.R = until(PAIL.leave, hung(of("bucket", handle("the pail of `CarryHung`, by its bail: stood down beside the foot on that side (`ClipInfo.world`), and the hand off it"), {"milkpail", "chamberpot"})))}},
    {"TakeUpPail", {.R = since(PAIL.take, hung(of("bucket", handle("a pail that stands beside the foot on that side (`ClipInfo.world`), by its bail: taken up to hang from the fist, where `CarryHung` has it"), {"milkpail"})))}},
    {"ShoulderSack", {.R = since(SACK_TIMES.take, of("sack", handle("a sack that stands on the floor before the feet (`ClipInfo.world`), by its neck: swung up round the side of that arm onto the shoulder, where `CarryShoulder` has it")))}},
    {"SetDownSack", {.R = until(SACK_TIMES.leave, of("sack", handle("the sack off the shoulder: swung down round the side of that arm and stood on the floor before the feet (`ClipInfo.world`)")))}},
    {"TugSack", {.R = of("grainsack", fixed("a tied sack that stands on the floor before the feet (`ClipInfo.world`): a fistful of the cloth of its shoulder, hauled at; the sack stays where it is"))}},
    {"CarryShoulder", {.R = of("sack", handle("a sack slung over the shoulder, by its gathered neck: the neck goes back over the shoulder past the thumb, the sack lies on the back; or a length of timber or a stick with a bundle on the shoulder, the fist round it"), {"timber", "bindle", "carrypole", "ladder", "tentpole"})}},
    {"Prune", {.L = fixed("the shoot that is cut, taken by its tip, nearer than the cut; the cutting goes with the hand and is dropped"), .R = of("shears", handle("pruning shears, the blades out past the thumb and across what is cut, 8 cm from the fist"), {"scissors", "billhook"})}},
    {"ReadGauge", {.R = of("gauge", handle("hand gauge, meter or scanner, by its grip: the dial or the screen 11 cm out past the thumb, its face to the reader"), {"scanner"})}},
    {"Examine", {.R = of("magnifier", handle("magnifying glass, or a vial or a flask held up to the light: what is looked at 10 cm out past the thumb and turned to the eye"), {"testtube", "labflask", "potion", "medbottle", "fish", "skull", "handmirror", "spiritlevel", "sampletube", "pillbottle", "thermometer", "beaker", "specimenjar", "callipers", "leechjar", "armillary"})}},
    {"Cuff", {.L = fixed("the forearm of the one who is cuffed"), .R = of("handcuffs", item("handcuffs, on the open hand: clapped onto the wrists somebody holds out (`ClipInfo.world`)", 0, 1.74))}},
    {"Inject", {.R = of("syringe", handle("syringe: its needle 12 cm out past the thumb, into the other upper arm"), {"injector", "stim"})}},
    {"Binoculars", {.L = second("binoculars, round the left barrel"), .R = of("binoculars", handle("binoculars, round the right barrel: the eyepieces 7 cm out past the thumb, the other barrel 11 cm to the left"))}},
    {"ReadCompass", {.R = of("compass", item("compass, flat on the open palm before the belly: its face up"), {"holoprojector"})}},
    {"Text", {.R = of("phone", item("phone, lying along the fingers of the open hand before the chest, its screen up to the face"), {"remote"})}},
    {"Spyglass", {.R = of("telescope", handle("hand telescope, round its barrel: the eyepiece 16 cm out past the thumb, the big glass the other way"), {"sextant"})}},
    {"Pour", {.L = of("cup", handle("cup, held round and upright")), .R = of("kettle", handle("kettle or teapot, hung from the fist by the handle over its top: it hangs down the forearm, its spout out past the thumb"), {"teapot"})}},
    {"PourJug", {.L = of("cup", handle("cup, held round and upright"), {"goblet", "tankard"}), .R = of("jug", handle("jug or pitcher, by the handle at its back: upright in the fist, its lip 19 cm out along the knuckles and 8.5 cm over the fist"))}},
    {"PourOut", {.R = of("kettle", handle("kettle or teapot, hung from the fist by the handle over its top, as in `Pour`: tipped over a cup that stands on a table or is held out by somebody else (`ClipInfo.world`)"), {"teapot"})}},
    {"OfferCup", {.R = of("cup", handle("cup, held out upright to be filled (`ClipInfo.world`)"), {"goblet", "wineglass"})}},
    {"Fish", {.L = second("the reel"), .R = of("rod", handle("fishing rod"))}},
    {"StrikeLight", {.L = of("stone", item("a flint, held still for the steel to be struck down")), .R = of("firesteel", handle("fire steel, the fist through its loop and its striking edge before the knuckles"))}},
    {"Spray", {.L = second("the horn on its hose, ahead of the bottle and under the fist: swept from side to side"), .R = hung(of("extinguisher", handle("fire extinguisher, hung from the fist by the lever over its top, before the right hip")))}},
    {"Water", {.R = of("wateringcan", handle("watering can, by the handle at its back"), {"gardenhose"})}},
    {"Gather", {.R = item("what is picked", 0.6, 1.85)}},
    {"PickUp", {.R = item("what is picked up", 0.85)}},
    {"DrawSword", {.R = since(0.4, handle("sword from its scabbard, or mace from its ring"))}},
    {"SheatheSword", {.R = until(1.46, handle("sword to its scabbard, or mace to its ring"))}},
    {"DrawDagger", {.R = since(0.34, handle("dagger, from its sheath"))}},
    {"SheatheDagger", {.R = until(1.15, handle("dagger, to its sheath"))}},
    {"DrawPistol", {.L = since(0.75, second("pistol")), .R = since(0.27, handle("pistol, from its holster"))}},
    {"HolsterPistol", {.L = until(0.2, second("pistol")), .R = until(0.86, handle("pistol, to its holster"))}},
    {"DrawBack", {.R = since(0.46, handle("long blade, from across the back"))}},
    {"SheatheBack", {.R = until(1.56, handle("long blade, to its place across the back"))}},
    {"DrawDaggers", {.L = since(0.34, handle("dagger, from the sheath on that side")), .R = since(0.34, handle("dagger, from its sheath"))}},
    {"SheatheDaggers", {.L = until(1.15, handle("dagger, to the sheath on that side")), .R = until(1.15, handle("dagger, to its sheath"))}},
    {"DrawAxe", {.R = since(0.36, handle("axe, from the ring behind the hip"))}},
    {"StowAxe", {.R = until(1.2, handle("axe, to the ring behind the hip"))}},
    {"DrawShield", {.L = since(0.46, handle("shield, from the back, by the bar behind its boss"))}},
    {"StowShield", {.L = until(1.5, handle("shield, to the back"))}},
    {"DrawStaff", {.R = since(0.4, handle("staff, from across the back"))}},
    {"StowStaff", {.R = until(1.4, handle("staff, to its loops across the back"))}},
    {"DrawCrossbow", {.L = since(1.35, second("its tiller, from below")), .R = since(0.48, handle("crossbow, from the back, by its grip"))}},
    {"StowCrossbow", {.L = until(0.2, second("its tiller, from below")), .R = until(1.6, handle("crossbow, to the back"))}},
    {"BeltTake", {.R = since(0.38, handle("what hangs on the belt: canteen, flashlight, radio, keys, wrench, flask"))}},
    {"BeltPut", {.R = until(1.0, handle("what goes back on the belt"))}},
    {"SlateTake", {.R = since(0.5, item("datapad or slate out of its sleeve: on the open hand, its back on the palm, its face to the grip's +Z and its top to +Y, as `TakeNotes` has one"))}},
    {"SlatePut", {.R = until(1.4, item("datapad or slate, back into its sleeve"))}},
    // (what is handed over, thrown and caught is the game's to name: `prefer`)
    {"Give", {.R = also(item("what is handed over, on the open hand", 0, 1.1), HANDY)}},
    {"Take", {.R = also(item("what is handed over, taken from under", 0.5), HANDY)}},
    {"Throw", {.R = also(item("what is thrown", 0, 0.58), {"ball", "apple", "stone", "grenade", "football", "basketball", "throwknife", "brick", "dice", "egg", "bone", "dynamite", "boomerang", "tomahawk", "throwaxe", "firebottle", "throwstar", "discus", "handdart", "throwflask"})}},
    {"Catch", {.L = second("what is caught"), .R = also(item("what is caught", 0.5), {"ball", "apple"})}},
    {"Bat", {.L = second("bat, on the grip under the other fist"), .R = of("bat", handle("bat or club, by the grip above its knob: the top hand of the two"), {"club"})}},
    {"Drink", {.R = of("cup", drunk(handle("cup or mug, held round")), {"tankard", "goblet", "drinkinghorn", "wineglass", "papercup", "chalice", "tincan"})}},
    {"Swig", {.R = of("bottle", drunk(handle("bottle or flask, by its neck: the mouth 10 cm out past the thumb")), {"waterskin", "potion", "medbottle", "labflask", "hipflask", "gourd", "thermos"})}},
    {"Eat", {.L = of("bowl", item("bowl or plate"), {"plate", "messtin", "ricebowl"}), .R = of("spoon", drunk(handle("spoon, its bowl out past the thumb; or what is eaten from the fist")), {"ladle", "drumstick", "fork", "sandwich", "chopsticks", "skewer"}), .leftFirst = true}},
    {"Read", {.L = of("book", item("book, open on the hand: its spine on the palm (1.8 cm under the grip point), its pages to the grip's +Z, their tops to +Y"), {"datapad", "spellbook", "scroll", "map", "newspaper", "ledger", "abacus", "claytablet", "papyrus", "menu", "bambooslips"}), .R = second("book: under its other half, and turns the page")}},
    {"Phone", {.R = of("phone", item("phone or handset"), {"radio"})}},
    {"Interact", {.R = fixed("switch, door handle, lid")}},
    {"Knock", {.R = fixed("door, shutter or lid, rapped with the knuckles")}},
    {"OpenDoor", {.R = fixed("door handle at the height of the hip, 36 cm ahead: pressed down and pushed 16 cm away")}},
    {"Peek", {.R = fixed("the edge of the wall, the tree or the crate that is looked round, at the height of the shoulder")}},
    {"PressButton", {.R = fixed("button, bell push or key, at the height of the chest")}},
    {"Swipe", {.R = of("keycard", item("card, pinched by one end: drawn down through the slot of a reader at the height of the chest"), {"bankcard", "creditchit"})}},
    {"PullLever", {.R = fixed("lever or bell rope, from above the shoulder down to the hip")}},
    {"Type", bothHave(fixed("keyboard or console"))},
    {"Search", bothHave(fixed("chest or bag being gone through"))},
    {"Carry", {.L = second("load carried against the belly: the other end"), .R = also(second("load carried against the belly, a palm flat on each end: hang it on the Chest bone, or ask for the crate, which is borne there (`ClipInfo.borne`)"), {"crate"})}},
    {"Push", bothHave(fixed("what is pushed"))},
    {"Pull", bothHave(fixed("rope or handle"))},
    {"Drag", bothHave(fixed("what is dragged, where the hands close on it"))},
    {"Drive", bothHave(fixed("steering wheel"))},
    {"Ride", {.L = of("reins", handle("reins, both of them: one goes ahead to the bit from here")), .R = second("the other rein, part of the way along it")}},
    {"Lead", {.R = of("leadrope", handle("a rope or the reins of a beast that comes behind that shoulder"))}},
    {"Sling", {.R = of("sling", handle("a sling, the ends of its strings in the fist"), {"bola"})}},
    {"Lasso", {.L = of("lasso", handle("the coil of the lasso, hung from the fist")), .R = until(ROPE_THROWS.noose, since(0, second("the line, a metre from the coil: let go as it is thrown")))}},
    {"ThrowHook", {.L = of("grapplinghook", handle("the coil of the line, hung from the fist")), .R = until(ROPE_THROWS.hook, since(0, second("the line, a metre from the iron: let go as it is thrown")))}},
    {"Hose", {.L = second("the nozzle, 27 cm ahead of the other fist"), .R = of("firehose", handle("the branch of a fire hose, by its handle: the water out past the thumb"), {"flamethrower"})}},
    {"ClimbRope", bothHave(fixed("a rope that hangs before the breast: hand over hand, and trodden fast between the feet"))},
    {"Rappel", {.L = fixed("the rope, before the face"), .R = fixed("the same rope below the harness, by the hip: the hand that brakes")}},
    {"ZipLine", bothHave(fixed("the bar of a trolley on a wire, 2.1 m up, a hand either side of its middle"))},
    {"Parachute", bothHave(fixed("the toggles of a parachute, beside the head, each pulled down in its turn"))},
    {"Ski", bothHave(of("skipole", handle("a ski pole")))},
    {"DriveCart", {.L = of("reins", handle("reins, both of them: one goes ahead from here to its ring on the harness")), .R = second("the other rein, part of the way along it")}},
    {"RidePillion", bothHave(fixed("whoever rides ahead: round the waist, one hand over the other"))},
    {"Mount", {.L = fixed("the pommel of the saddle"), .R = fixed("its cantle, then the pommel too")}},
    {"Dismount", {.L = fixed("the pommel of the saddle"), .R = fixed("the same, then its cantle")}},
    {"Waltz", {.L = fixed("the right hand of whoever is led"), .R = fixed("their back, under the shoulder blade")}},
    {"WaltzFollow", {.L = fixed("their shoulder"), .R = fixed("the left hand of whoever leads")}},
    {"CarryBody", {.R = fixed("the thighs of whoever is over the shoulder, from the front")}},
    {"Dress", bothHave(item("the shirt or the jersey that is put on, gathered up by its hem", 0.42, 1.6))},
    {"RingDance", bothHave(fixed("the hand of whoever dances on that side"))},
    {"Auction", {.R = of("gavel", handle("a gavel: its face down on the block"), {"hammer", "mallet"})}},
    {"Fold", bothHave(fixed("the linen on the table, by its edges"))},
    {"Shear", {.L = fixed("the fleece, drawn off tight"), .R = of("sheepshears", handle("shears, their points up under the fleece"), {"shears"})}},
    {"Span", {.L = fixed("its string, then the butt of its tiller"), .R = of("crossbow", fixed("a crossbow stood on its nose, a hand on its string either side of the tiller; then the bolt, into its groove"))}},
    {"Ramrod", {.L = of("musket", fixed("a musket stood on its butt, round the stock under the muzzle")), .R = fixed("its ramrod, by the end: out of its pipes, down the barrel twice, and back")}},
    {"SwapCell", {.L = until(WORKED.SwapCell.home, of("powercell", item("the new cell, pushed home with the palm"))), .R = since(WORKED.SwapCell.on, of("powercell", item("the spent cell, out of its socket")))}},
    {"SetBeacon", {.L = fixed("its switch"), .R = until(WORKED.SetBeacon.down + 0.06, of("beacon", handle("a beacon, or whatever is stood on the ground by its grip"), {"probe"}))}},
    {"Scry", {.L = of("orb", item("a ball of crystal on the open palm"), {"artefact"})}},
    {"Dribble", {.R = of("basketball", item("a ball, under the open hand"), {"ball"})}},
    {"Juggle", bothHave(of("ball", item("three balls between the two hands"), {"apple"}))},
    {"Iron", {.L = fixed("the cloth, held flat and smoothed"), .R = of("clothesiron", handle("clothes iron, by the handle over it: its sole under the fist, its point ahead"))}},
    {"Spin", {.L = of("spindle", handle("a drop spindle by the wool it hangs from: the thread runs down out of the fist")), .R = second("the stick of the spindle, twirled; then the thread under the wool, drawn thin")}},
    {"Knit", {.L = of("knitting", handle("knitting needle with the piece on it, its point 15 cm out past the thumb")), .R = of("knitneedle", handle("the other needle")), .leftFirst = true}},
    {"Comb", {.R = of("comb", handle("comb or brush, by its end: its teeth 10 cm out past the thumb, to the head"), {"hairbrush"})}},
    {"Shave", {.L = of("handmirror", handle("a looking glass held up before the face")), .R = of("razor", handle("razor, its blade 5 to 12 cm out past the thumb"))}},
    {"RingBell", {.R = of("handbell", handle("hand bell by its handle, its mouth 17 cm out past the thumb"))}},
    {"Cradle", {.L = second("the child: its head in the crook of this elbow, the hand under it"), .R = of("baby", second("a swaddled child along both forearms: it is in no hand but borne on the chest (`ClipInfo.borne`, `ClipProp.borne`), this hand at its feet"))}},
    {"Stamp", {.L = fixed("the paper, held; and the next one slid under"), .R = of("stamp", handle("seal or stamp, its face 8.5 cm under the fist"))}},
    {"PaintPicture", {.L = of("palette", item("palette, the thumb through it: its face up")), .R = of("paintbrush", item("brush in the fingertips, its hairs 10 cm out past them"))}},
    {"SipTea", {.L = of("saucer", item("saucer, level on the open fingers")), .R = of("teacup", drunk(handle("teacup by its ear: the cup 5 cm ahead of the fist")))}},
    {"GrindQuern", bothHave(fixed("the rubbing stone of a quern, a palm on each end of it"))},
    {"Churn", bothHave(fixed("the dash of a churn, one fist over the other"))},
    {"Plough", bothHave(fixed("the handles of a plough, the ends of them in the fists"))},
    {"Winnow", {.L = second("the rim of the basket across from the other fist"), .R = of("winnowbasket", handle("a broad shallow basket by its rim, held level: the middle of it 27 cm to the left"))}},
    {"Bore", {.L = of("brace", handle("brace, by the pad at its top with the palm over it: the bit straight down, 42 cm")), .R = second("the crank of the brace, 9.5 cm out from its line")}},
    {"Plane", {.L = second("the knob at the front of the plane"), .R = of("handplane", handle("bench plane, by the handle at its back: its sole flat on the board, 7.4 cm under the fist"))}},
    {"File", {.L = second("the end of the file, in the fingertips"), .R = of("handfile", handle("file, by its handle: laid level across the work, its cut face down"))}},
    {"Weave", {.L = fixed("the rod of the loom, drawn out and let home"), .R = of("shuttle", handle("weaver's shuttle, round its middle: one point to the left, the way it goes"))}},
    {"ThrowPot", bothHave(fixed("the wall of the pot, between the fingers of the two hands"))},
    {"Pan", {.L = second("the rim of the pan across from the other fist"), .R = of("goldpan", handle("a gold pan by its rim, held level: the middle of it 19 cm to the left"))}},
    {"SetTrap", {.L = until(3.05, since(1.05, fixed("the far jaw of a trap, pressed down flat"))), .R = until(3.05, since(1.05, fixed("the near jaw")))}},
    {"Atlatl", {.R = of("atlatl", handle("spear thrower, by its near end with the dart lying on it: the point ahead past the thumb, the hook behind"))}},
    {"Falcon", {.L = of("falcon", handle("a hawk or a falcon on the gloved fist: its feet on the thumb and the forefinger"))}},
    {"Pole", {.L = second("the same pole a forearm higher, across the body"), .R = of("puntpole", handle("a boat pole, upright on the right: 2.2 m of it below the fist"), {"boathook"})}},
    {"Steer", {.R = fixed("the end of a tiller, behind the hip")}},
    {"Couch", {.L = of("reins", handle("reins, both of them: one goes ahead to the bit from here")), .R = of("lance", handle("a lance: its butt back under the arm, its point ahead over the neck of the mount"))}},
    {"ShoulderFire", {.L = second("its other grip, 17 cm ahead"), .R = of("rocketlauncher", handle("a launcher on the right shoulder, by the grip under it: its tube beside the cheek"))}},
    {"SwingCenser", {.R = of("censer", handle("a censer by the ring of its chains: it hangs from the fist and is swung ahead and back"))}},
    {"CastLots", {.R = until(RITES.Lots.cast, of("runestones", item("stones, sticks or bones to tell from: shaken in the closed hand, then cast on the cloth"), {"dice"}))}},
    {"Shake", {.R = of("rattle", handle("rattle, by its stick: shaken beside the shoulder"), {"tambourine", "prayerwheel", "puppet"})}},
    {"HoldRegalia", {.L = of("crookofoffice", handle("a crook of office, by its foot: laid back to the right shoulder")), .R = of("flailofoffice", handle("a flail of office, by its foot: laid back to the left shoulder")), .leftFirst = true}},
    {"Serve", {.L = until(ARTS.Serve.toss, of("ball", item("the ball: sent straight up off the open hand"))), .R = of("tennisracket", handle("racket, by its grip: its strings 43 cm out past the thumb, their face to the ball"))}},
    {"Swing", {.L = second("the club, on the grip over the other fist"), .R = of("golfclub", handle("club for a ball on the ground, by the lower end of its grip: its head 86 cm out past the thumb, its face to the left at the ball"), {"hockeystick"})}},
    {"PressBar", {.L = second("the bar"), .R = of("barbell", handle("barbell, from over it: the bar goes on past the thumb to the other fist, 56 cm on"))}},
    {"PlayTrumpet", {.L = second("its tubes, a hand ahead of the valves"), .R = of("trumpet", drunk(handle("trumpet, round its valves: the mouthpiece 23 cm behind the fist")))}},
    {"PlayPanpipes", {.L = second("their other end"), .R = of("panpipes", drunk(handle("pan pipes, by the end of the long reeds: between the thumb and the flat fingers, the rest of them out along the knuckles")))}},
    {"Game", {.L = second("its left horn"), .R = of("gamepad", handle("controller, by its right horn: its face up, its front edge ahead"), {"dronecontroller"})}},
    {"Drip", {.L = of("testtube", handle("what the drop falls into, by its middle: its mouth 8 cm over the fist"), {"beaker", "labflask"}), .R = of("pipette", handle("pipette, its tip 19 cm down past the little finger, the thumb over its plunger"))}},
    {"Peer", {.L = fixed("the table"), .R = fixed("the wheel at the side of a microscope")}},
    {"ChalkUp", {.R = of("chalk", item("chalk, in the fingertips with its point down"))}},
    {"BearStretcher", {.L = second("its other pole, 58 cm to the left"), .R = of("stretcher", handle("stretcher, by its right pole: the poles go on ahead to whoever bears the other end"))}},
    {"Protest", {.L = second("the stick, 30 cm higher"), .R = of("placard", handle("a board on a stick, the lower of two fists: the board 92 cm up"))}},
    {"PlantFlag", {.L = second("the pole, 26 cm lower"), .R = until(ARTS.Flag.lets, of("plantflag", handle("a flag on a pointed pole, the upper of two fists: its point 1.2 m under it")))}},
    {"Signal", {.L = of("signalflag", handle("the other flag")), .R = of("signalflag", handle("a flag on a short stick, held on in the way of the arm"))}},
    {"Blow", {.L = second("the pipe, 20 cm nearer the glass"), .R = of("glasspipe", drunk(handle("glassblower's pipe, near its mouthpiece: that is 20 cm out past the thumb, the glass 1.1 m the other way")))}},
    {"Plunge", bothHave(until(2.95, since(0.62, fixed("the bar of a detonator"))))},
    {"SkipRope", {.L = second("its other handle"), .R = of("skippingrope", handle("skipping rope, by its handle: the rope off its end past the thumb, the other handle 84 cm to the left"))}},
    {"FlyKite", {.L = second("the line, a forearm further up"), .R = of("kite", handle("the reel of a kite's line, upright: the kite over it and ahead"))}},
    {"PlayBagpipes", {.L = second("the chanter, over the right hand"), .R = of("bagpipes", drunk(handle("bagpipes, low on the chanter: the bag under the other arm, the mouthpiece 40 cm up")))}},
    {"PlayAccordion", {.L = second("its left end, drawn out and pushed home"), .R = of("accordion", handle("accordion, at the keys of its right end: before the belly, its front ahead"))}},
    {"ListenChest", {.L = fixed("their shoulder"), .R = fixed("the disc of a stethoscope, on the breast of whoever is before one")}},
    {"Dowse", {.L = second("its left arm"), .R = of("diviningrod", handle("a forked twig, by its right arm: the point ahead, the left arm 26 cm to the left"))}},
    {"PickLitter", {.R = of("litterpicker", handle("a tube with claws at its end, by its grip: they are 90 cm ahead of the fist, on the ground and then over a bin"))}},
    {"BlowLeaves", {.R = of("leafblower", handle("leaf blower, by its grip, before the right hip: its tube ahead and down, swept from side to side"))}},
    {"JetHover", bothHave(fixed("the grips at the ends of the two arms of a jetpack, ahead of the hips"))},
    {"JetDash", bothHave(fixed("the grips of a jetpack, drawn in to the hips"))},
    {"Console", {.L = fixed("its keys, its button and then its edge"), .R = fixed("the slider, the switches and then the edge of the panel")}},
    {"Hack", {.R = fixed("the screen on the back of the left forearm, from 4 to 13 cm over the wrist (`wristcomp` has it there)")}},
    {"ClaspArm", {.R = fixed("the forearm of whoever is greeted, under the elbow")}},
    {"TipHat", {.R = fixed("the front of the brim")}},
    {"FistBump", {.R = fixed("the fist of whoever is greeted")}},
    {"Punch", {.R = also(handle("the fist: bare, or in iron"), {"knuckledusters"})}},
    {"Uppercut", {.R = also(handle("the fist: bare, or in iron"), {"knuckledusters"})}},
    {"WashClothes", {.L = second("the wet cloth"), .R = of("cloth", item("the wet cloth, bunched under both hands"))}},
    {"Dust", {.R = of("featherduster", handle("feather duster, its feathers out past the thumb"))}},
    {"DrawCut", {.R = also(since(0.36, handle("a long blade with an edge, from its scabbard straight into the cut")), {"katana", "sword", "sabre", "scimitar", "cutlass"})}},
    {"CastNet", {.L = second("a fold of its rim, let go with it"), .R = of("castnet", handle("a casting net gathered up, hung from the fist by its middle; its line stays in the hand"), {"fightnet"})}},
  });
  // (a blow in three parts has in hand what the whole has: taken up before it is cut or after, let go of the same)
  for (const auto& [name, cut] : CUT_AT()) {
    const HandUses* whole = all.find(name);
    if (!whole) continue;
    HandUses ready = *whole, hold = *whole, strike = *whole;
    for (const Hand h : {Hand::L, Hand::R}) {
      if (!(*whole)[h]) continue;
      ready[h]->to = {}, hold[h]->from = {}, hold[h]->to = {}, strike[h]->from = {};
      if (ready[h]->from && *ready[h]->from == 0) ready[h]->from = {};
      if (strike[h]->to) strike[h]->to = round((*strike[h]->to - cut) * 1000) / 1000;
    }
    all[name + "Ready"] = ready, all[name + "Hold"] = hold, all[name + "Strike"] = strike;
  }
  for (const char* name : {"BandageArmReady", "BandageArmHold", "BandageArmEnd", "BandageSideReady", "BandageSideHold", "BandageSideEnd", "BandageThighReady", "BandageThighHold", "BandageThighEnd", "TendHold", "TendStandHold"})
    all[name] = {.L = fixed("its other end, or the arm it goes round"), .R = of("bandage", item("a roll of linen, wound off as the hand goes round"))};
  all["StitchHold"] = {.L = fixed("the edges of the wound, held together"), .R = of("needle", item("needle, pinched, its point to the wound: in, and drawn out to the right"), {"tweezers"})};
  for (const char* name : {"CastStaffFails", "CastStaffReady", "CastStaffHold", "CastStaffRelease"}) all[name] = {.R = of("wizardstaff", handle("staff as tall as a man, a little over half-way up: its foot on the ground"))};
  // (the way into a stroke and out of it: what its loop has, the other hand on the haft as long as it is there)
  for (const Str name : {"Chop", "Mine"}) {
    const HandUses whole = all.at(name);
    all[name + "Ready"] = {.L = since(0.42, *whole.L), .R = whole.R}, all[name + "End"] = {.L = until(0.12, *whole.L), .R = whole.R};
  }
  const HandUse knife = of("skinningknife", handle("a skinning knife, its edge down along the hide"), {"flintknife", "knife", "dagger"});
  all["SkinReady"] = {.R = knife}, all["Skin"] = {.L = fixed("the edge of the hide, drawn up off what the knife frees"), .R = knife}, all["SkinEnd"] = {.R = knife};
  return all;
}

// what the work of a house is done at: things with their own size, in metres from the figure's place (to its left, up, ahead)
// (those of `TAKES` can be told that theirs is higher or lower, `Flexoid::workAt`: where it then is, `placesOf`)
Named<List<ClipPlace>> workplaces() {
  const auto across = [](const V3& v) { return V3{-v[0], v[1], v[2]}; };
  Named<List<ClipPlace>> all = {
    {"Sweep", {{.thing = "floor: where a stroke of the broom begins", .at = {0.42, 0, 0.52}}, {.thing = "floor: where it ends", .at = {-0.05, 0, 0.36}}}},
    {"Hoe", {{.thing = "ground: where the hoe bites", .at = {0.06, 0, 0.8}}, {.thing = "ground: where it is drawn to", .at = {0.06, 0, 0.42}}}},
    {"Mow", {{.thing = "grass: where a stroke of the scythe begins", .at = {-0.81, 0, 0.73}}, {.thing = "grass: where it ends", .at = {0.68, 0, 0.92}}}},
    {"Chainsaw", {{.thing = "log on a trestle or a felled trunk: where the bar goes down through it, from 0.8 m up to 0.6 m", .at = {-0.08, 0.7, 0.7}}}},
    {"Thresh", {{.thing = "floor: the sheaves under the beater", .at = {-0.05, 0, 1.45}}}},
    {"Lay", {{.thing = "wall: the top of the course that is laid on", .at = {0, 0.9, 0.46}}}},
    {"Snip", {{.thing = "table: the cloth on it, where the cut begins; it goes 0.2 m on from there, away from the cutter", .at = {-0.06, 0.9, 0.28}}}},
  };
  for (const char* name : {"ChopLog", "Stir", "Slice", "Wipe"}) all[name] = WORKPLACES().at(name)({});
  for (const auto more : {SKIRMISH_PLACES, STANDARD_PLACES, GATHERING_PLACES, WORKED_PLACES, HEARTH_PLACES, TRADE_PLACES, RITE_PLACES, ARTS_PLACES, ALOFT_PLACES, PASTIME_PLACES, GREETING_PLACES, COMPANY_PLACES}) all.take(more());
  return all.take({
    {"DriveCart", {{.thing = "the harness: the ring the rein on the left goes through, on its way to the bit", .at = ROPE_ENDS.ring, .end = "near"}, {.thing = "the same, on the right", .at = across(ROPE_ENDS.ring), .end = "off"}}},
    {"HangWash", {{.thing = "washing line: where the piece is hung", .at = {0, 1.62, 0.38}}, {.thing = "basket, on something knee high: where the next piece is taken from", .at = {0.2, 0.8, 0.36}}}},
    {"Measure", {{.thing = "table: its top, under the middle of the rule", .at = {-0.02, 0.9, 0.34}}}},
    {"Pitch", {{.thing = "ground: the heap of hay the fork goes into", .at = {0.03, 0, 0.92}}, {.thing = "the top of the load it is pitched on to, to the left: the tines at their highest", .at = {0.34, 1.92, 0.52}}}},
    {"Lead", {{.thing = "the beast: the ring of its halter", .at = ROPE_ENDS.halter, .end = "rope"}}},
    {"Couch", {{.thing = "the mount: the ring of its bit, to the left", .at = ROPE_ENDS.bit, .end = "near"}, {.thing = "the same, to the right", .at = across(ROPE_ENDS.bit), .end = "off"}}},
    {"Ride", {{.thing = "the mount: the ring of its bit, to the left", .at = ROPE_ENDS.bit, .end = "near"}, {.thing = "the same, to the right", .at = across(ROPE_ENDS.bit), .end = "off"}}},
    {"Sling", {{.thing = "the mark: any way ahead, this is ten metres off", .at = {0, 1.4, 10}, .end = "strings", .from = ROPE_THROWS.stone, .lets = true}}},
    {"Lasso", {{.thing = "the beast: its neck, which the noose comes over", .at = ROPE_ENDS.neck, .end = "line", .from = ROPE_THROWS.noose, .time = 0.7, .holds = true, .again = V2{3.5, 4.75}}}},
    {"ThrowHook", {{.thing = "the top of a wall or a rail: where the iron bites", .at = ROPE_ENDS.edge, .end = "line", .from = ROPE_THROWS.hook, .time = 0.85, .holds = true, .again = V2{3.6, 4.6}}}},
    {"Hose", {{.thing = "floor: the hose lies here, on its way from the pump", .at = ROPE_ENDS.hose, .end = "hose"}}},
    {"CastNet", {{.thing = "water, a hand deep or more: where the middle of the net comes down", .at = ROPE_ENDS.water, .end = "net", .from = ROPE_THROWS.net, .time = 0.75}}},
    {"Cycle", {{.thing = "bicycle: the middle of its bar", .at = {0, 1.02, 0.5}}, {.thing = "the bracket its cranks go round, 17 cm cranks", .at = {0, 0.27, 0.1}}}},
    {"Jackhammer", {{.thing = "ground that is broken: where the steel goes in", .at = {0, 0, 0.3}}}},
    {"Drill", {{.thing = "wall, post or door: where the bit goes in", .at = {-0.12, 1.265, 0.5}}}},
    {"Saw", {{.thing = "board on a trestle, 0.72 m up: where the saw goes through it", .at = {-0.14, 0.72, 0.5}}}},
    {"Lever", {{.thing = "what is prised: where the claw of the bar goes in under its edge", .at = {0.36, 0.55, 0.42}}}},
    {"Prune", {{.thing = "a shoot that sticks out toward the figure, rising a little to its tip: where it is cut, 7.5 cm behind the hand that has the tip", .at = {0.06, 1.04, 0.43}}, {.thing = "a second shoot, higher: where it is cut", .at = {-0.03, 1.18, 0.43}}}},
  });
}

/** Marks of one kind on one bone, at each of these times: `strike(0.61, 0.87)`. */
struct Marked {
  const char* kind;
  Bone bone;
  template <class... T> List<ClipMark> operator()(T... at) const { return {ClipMark{static_cast<double>(at), kind, bone}...}; }
};
List<ClipMark> mark(const char* kind, Bone bone, std::initializer_list<double> at) {
  List<ClipMark> out;
  for (const double t : at) out.push_back({t, kind, bone});
  return out;
}

/**
 * The moments of each clip, in seconds, read off the motion (`scripts/dev/marks.ts` prints what the feet and hands do).
 * A gait plants the left foot at the start of the loop. Where a clip is not listed it has none: nothing in it lands, lets go or arrives.
 */
Named<List<List<ClipMark>>> marked() {
  constexpr Marked stepL{"step", LeftFoot}, stepR{"step", RightFoot}, leap{"leap", Hips}, land{"land", Hips}, strike{"strike", RightHand}, kick{"strike", RightFoot}, launch{"launch", RightHand}, struck{"struck", Chest},
    reach{"reach", RightHand}, reachL{"reach", LeftHand}, release{"release", RightHand}, releaseL{"release", LeftHand}, take{"take", RightHand}, takeL{"take", LeftHand}, stow{"stow", RightHand}, stowL{"stow", LeftHand};
  // (both feet together)
  const auto steps = [&](double t) { return List<ClipMark>{{t, "step", LeftFoot}, {t, "step", RightFoot}}; };
  Named<List<List<ClipMark>>> all;
  for (const Str& n : GAIT_NAMES()) all[n] = {stepL(0), stepR(GAIT().at(n).time / 2)};
  for (const auto& [name, def] : FACING()) all[name] = {stepL(0), stepR(def.duration / 2)};
  for (const Leapable& l : LEAPS()) all[l.name] = {stepL(0), leap(l.leap.leap), land(l.leap.land)};
  return all.take({
    {"Sneak", {stepL(0), stepR(0.75)}},
    {"March", {stepL(0), stepR(0.5)}},
    {"Stroll", {stepL(0), stepR(0.8), stepL(1.6), stepR(2.4)}},
    {"Wade", {stepL(0), stepR(0.9)}},
    {"Balance", {stepL(0), stepR(1.2)}},
    {"Wounded", {stepL(0), stepR(0.75)}},
    {"Skip", {stepL(0), stepL(0.44), stepR(0.55), stepR(0.99)}},
    {"Drunk", {stepL(0), stepR(0.6), stepL(1.2), stepR(1.8)}},
    {"TieBoot", {stepR(0.6, 4.15)}},
    {"KickBall", {kick(0.5), stepR(0.97)}},
    {"Push", {stepL(0), stepR(0.6)}},
    {"Plough", {stepL(0), stepR(0.62)}},
    {"Pull", {stepL(0), stepR(0.65)}},
    {"Drag", {stepL(0), stepR(0.75)}},
    {"Carry", {stepL(0), stepR(0.55)}},
    {"Barrow", {stepL(0), stepR(0.55)}},
    {"WalkBack", {stepL(0), stepR(0.55)}},
    {"StrafeLeft", {stepL(0), stepR(0.4)}},
    {"StrafeRight", {stepR(0), stepL(0.4)}},
    {"TurnLeft", {stepL(0.38), stepR(0.72)}},
    {"TurnRight", {stepR(0.38), stepL(0.72)}},
    {"WalkLaden", {stepL(0), stepR(0.65)}},
    {"Limp", {stepL(0), stepR(0.81)}},
    {"Shamble", {stepL(0)}},  // the other foot is dragged
    {"Jump", {leap(0.7), land(1.16)}},
    {"JumpHigh", {leap(0.7), land(1.4)}},
    {"Land", {land(0.1)}},
    {"Flip", {leap(0.5), land(1.06)}},
    {"Vault", {leap(0.14), reachL(0.26), land(0.85)}},
    {"Dodge", {stepR(0.24, 0.85)}},
    {"Roll", {steps(0.74)}},
    {"Slide", {stepL(1.16)}},
    {"Climb", {reachL(0.3), stepR(0.3), reach(0.9), stepL(0.9)}},  // a hand takes a rung as the opposite foot does
    {"Mantle", {stepR(0.95), stepL(1.3)}},
    {"ClimbUp", {reach(0.3), reachL(0.3), leap(0.42), land(0.84)}},
    {"Bow", {stepR(0.77, 2.77)}},
    {"Salute", {stepR(0.29, 1.94)}},
    {"Clap", {reach(0, 0.4)}},
    {"Handshake", {reach(0.5), release(1.8)}},
    {"HighFive", {reach(0.56)}},
    {"Dance", {stepR(0.45), stepL(1.45)}},
    {"Cheer", {leap(0.29), land(0.77)}},
    {"Angry", {stepR(0.27)}},
    {"Startled", {steps(0.35), stepR(1.2)}},
    {"PickUp", {reach(0.85)}},
    {"Lift", {reach(0.55), reachL(0.55)}},
    {"DrawCut", {stepL(0.27), reach(0.32), take(0.36), stepL(0.66), strike(0.66), stepL(1.52)}},  // drawn and cut in one, over a long step; back into the guard
    {"DrawSword", {stepL(0.3), reach(0.36), take(0.4), stepR(0.68)}},  // a step with each foot into the guard, and back out of it
    {"SheatheSword", {stepR(1.38), stow(1.46), release(1.6), stepL(1.88)}},
    {"DrawDagger", {stepL(0.26), reach(0.3), take(0.34), stepR(0.8)}},  // the lead foot forward as the hand goes for the hilt, the rear one back as the blade comes over
    {"SheatheDagger", {stepR(0.46), stow(1.15), release(1.28), stepL(1.5)}},
    {"DrawPistol", {reach(0.24), take(0.27), reachL(0.75)}},  // the other hand comes to the butt as the pistol comes level
    {"HolsterPistol", {releaseL(0.2), stow(0.86), release(0.98)}},
    {"DrawBack", {reach(0.42), take(0.46)}},
    {"SheatheBack", {stow(1.56), release(1.7)}},
    {"DrawDaggers", {stepL(0.26), reach(0.3), reachL(0.3), take(0.34), takeL(0.34), stepR(0.8)}},
    {"SheatheDaggers", {stepR(0.46), stow(1.15), stowL(1.15), release(1.28), releaseL(1.28), stepL(1.5)}},
    {"DrawAxe", {stepL(0.29), reach(0.32), take(0.36), stepR(0.79)}},
    {"StowAxe", {stepR(0.56), stow(1.2), release(1.34), stepL(1.6)}},
    {"DrawShield", {reachL(0.42), takeL(0.46)}},
    {"StowShield", {stowL(1.5), releaseL(1.66)}},
    {"DrawStaff", {reach(0.36), take(0.4)}},
    {"StowStaff", {stow(1.4), release(1.55)}},
    {"DrawCrossbow", {reach(0.44), take(0.48), reachL(1.35)}},  // the other hand comes to the tiller as the nose comes round
    {"StowCrossbow", {releaseL(0.2), stow(1.6), release(1.76)}},
    {"BeltTake", {reach(0.34), take(0.38)}},
    {"BeltPut", {stow(1.0), release(1.14)}},
    {"SlateTake", {reach(0.46), take(0.5)}},
    {"SlatePut", {stow(1.4), release(1.54)}},
    {"Interact", {reach(0.35), release(1.05)}},
    {"Knock", {strike(0.61, 0.87, 1.13)}},
    {"OpenDoor", {reach(0.5), release(1.75)}},  // the hand is on the handle; and lets the door go
    {"Peek", {reach(0.6), release(3.2)}},
    {"Curtsy", {stepR(0.62, 2.5)}},
    {"PressButton", {reach(0.5), release(0.78)}},
    {"Swipe", {reach(0.44), release(0.98)}},  // the card into the slot, and out of it
    {"PullLever", {reach(0.55), strike(1.02), release(2.0)}},
    {"Give", {release(1.1)}},
    {"ShowPapers", {reach(0.7)}},  // it is up where it can be read, until 2.3
    {"PickFruit", {reach(1.3)}},
    {"Take", {reach(0.5)}},
    {"TakeSlow", {reach(TAKEN.on)}},
    {"PileStone", {reach(LAID.on), release(3.8)}},
    {"Throw", {stepL(0.57), launch(0.58), stepL(1.2)}},
    {"Bat", {stepL(1.18), strike(1.36)}},  // the front foot down, and the bat through the ball
    {"RollDice", {launch(1.12)}},
    {"Catch", {reach(0.5), stepR(0.57, 1.14)}},
    {"Gather", {reach(0.6), release(1.85)}},
    {"Chop", {strike(0.84)}},
    {"ChopLog", {strike(0.83)}},  // the edge stops in the wood at 0.84
    {"Mine", {strike(0.77)}},
    {"Dig", {strike(0.4), launch(1.24)}},  // the spade bites, and the load is thrown off it
    {"Hammer", {strike(0.54)}},
    {"Forge", {strike(0.51, 1.25, 2.0)}},
    {"HangWash", {release(2.1)}},  // pegged: the hand lets the piece go
    {"Snip", {strike(0.3, 0.75, 1.2, 1.65)}},  // the blades shut
    {"Thresh", {strike(1.1)}},
    {"Pitch", {launch(1.63)}},  // the hay leaves the tines
    {"Chisel", {strike(0.54)}},
    {"Stir", {strike(2.84, 3.1)}},  // the spoon knocked on the rim of the pot
    {"Lever", {strike(0.76, 1.8)}},  // the bar is borne down on: the thing creaks, and then gives
    {"Prune", {strike(0.85, 2.5), releaseL(1.5, 3.15)}},  // the shears close on a shoot, and the cutting is let fall
    {"Pour", {launch(1.45)}},  // the water comes, and runs for a second and a half
    {"PourJug", {launch(1.45)}},
    {"PourOut", {launch(1.45)}},  // the same, into a cup that is not the pourer's
    {"OfferCup", {reach(0.75)}},  // the cup is out where it is filled, until 3.3
    {"ReadGauge", {reach(1.1, 3.05)}},  // the gauge is up where it measures; and before the eyes, where it is read
    {"Examine", {reach(0.95)}},  // the thing is before the eye, until 4.2
    {"Cuff", {reachL(0.6), reach(1.1), release(1.74)}},  // a ring on the first wrist at 1.1, on the second at 1.74
    {"Inject", {reach(1.45)}},  // the needle is in, until 2.75
    {"Weigh", {reachL(1.6)}},  // the goods are in the pan, and the beam rocks until about 3.4
    {"Pet", {reach(1.05)}},  // the hand is on the animal, and strokes it until 3.0
    {"Photograph", {reach(0.9)}},  // the camera is at the eye; the picture is taken at 1.95
    {"Grind", {strike(1.48), strike(2.98)}},  // the pestle comes down
    {"Drum", {strike(0.2), strike(1.4), strike(2.2)}},  // the three hard beats of the round
    {"Binoculars", {reach(0.95)}},  // the glasses are at the eyes: what they show begins here, and ends at 4.4
    {"ReadCompass", {reach(0.7)}},
    {"Swig", {reach(0.9)}},  // the mouth of the bottle is at the lips, until 2.3
    {"SetDownPail", {release(PAIL.leave)}},  // its foot is on the ground and the hand comes off the bail
    {"TakeUpPail", {reach(PAIL.take)}},  // the fist closes on the bail of the pail that stands there
    {"ShoulderSack", {reach(SACK_TIMES.take)}},  // the fist closes on the neck of the sack that stands there
    {"SetDownSack", {release(SACK_TIMES.leave)}},  // it stands on the floor and the hand comes off it
    {"Spyglass", {reach(1.0)}},  // the glass is at the eye: what it shows begins here, and ends when the head comes off it at 4.5
    {"Slice", {strike(0.3, 0.66, 1.02, 1.38, 1.74)}},  // the knife through to the board
    {"Hoe", {strike(0.97)}},  // the blade on its way into the ground, at its fastest
    {"Mow", {strike(0.66)}},
    {"Reap", {strike(1.2)}},  // the blade through the stalks // the blade through the grass at its fastest
    {"Saw", {strike(0.15, 0.9)}},  // each stroke at its fastest through the wood
    {"Sweep", {mark("strike", LeftHand, {0.4, 1.7})}},  // the broom at its fastest across the floor, where the dust flies
    {"Attack", {stepR(0.25), strike(0.54), stepL(0.57), steps(1.18)}},
    {"Slash", {strike(0.41), stepL(0.42, 0.86)}},
    {"CutAcross", {stepL(0.38), strike(0.39)}},
    {"CutBack", {stepR(0.3), strike(0.31)}},
    {"CutDown", {stepL(0.3), strike(0.32), stepL(0.83), stepR(1.01)}},
    {"HewAcross", {stepL(0.49), strike(0.53)}},
    {"HewBack", {stepR(0.39), strike(0.42)}},
    {"HewDown", {stepL(0.49), strike(0.52), stepL(1.17), stepR(1.35)}},
    {"StaffSweep", {stepL(0.4), strike(0.43)}},
    {"StaffButt", {stepR(0.32), strike(0.34)}},
    {"StaffDown", {stepL(0.35), strike(0.38), stepL(1.01), stepR(1.21)}},
    {"BladeParry", {stepR(0.15), mark("struck", RightHand, {0.18})}},  // their blade on the strong of this one
    {"Riposte", {stepL(0.26), strike(0.27), stepL(0.77), stepR(0.93)}},
    {"ReverseStab", {stepL(0.34), strike(0.38), stepL(0.85)}},
    {"BackStab", {stepL(0.29), reachL(0.28), strike(0.42), mark("release", LeftHand, {0.88}), stepL(1.19)}},
    {"TwinCut", {stepL(0.35), strike(0.37), stepR(0.62), mark("strike", LeftHand, {0.64}), stepL(1.01), stepR(1.19)}},  // the one blade, and the other after it
    {"Stab", {strike(0.39), stepR(0.36, 0.86)}},
    {"Lunge", {strike(0.44), stepR(0.5, 1.26)}},
    {"ShieldBash", {mark("strike", LeftHand, {0.38}), stepL(0.38, 0.86)}},
    {"SpearThrust", {strike(0.47), stepL(0.44, 1)}},
    {"ShieldBlock", {mark("struck", LeftLowerArm, {0.14})}},  // the shield is up to meet it
    {"Smash", {steps(0.7), strike(0.92)}},
    {"Crack", {stepL(0.95, 1.9), strike(1.26)}},  // the bend is at the end of the thong, out ahead
    {"StaffStrike", {strike(0.53), stepL(0.52, 1.1)}},
    {"GreatSlash", {stepL(0.68), strike(0.73), stepL(1.5)}},
    {"Punch", {strike(0.24)}},
    {"Uppercut", {strike(0.37)}},
    {"Kick", {kick(0.36), stepR(0.85)}},
    {"Roundhouse", {kick(0.5), stepR(1.09)}},
    {"Parry", {mark("struck", LeftLowerArm, {0.14})}},  // the forearm is there to meet it
    {"Hit", {struck(0), stepR(0.15, 0.67)}},
    {"HitHead", {mark("struck", Head, {0}), stepL(0.18, 0.7)}},
    {"HitGut", {mark("struck", Hips, {0})}},
    {"Stagger", {struck(0), stepR(0.2, 1.27), stepL(0.44, 0.95)}},
    {"Stumble", {struck(0), stepR(0.2, 1.27), stepL(0.44, 0.95)}},
    {"StaggerSide", {struck(0), stepL(0.2, 1.27), stepR(0.44, 0.95)}},
    {"Shove", {strike(0.3), mark("strike", LeftHand, {0.3})}},
    {"Tackle", {stepL(0.5, 1.5), mark("strike", RightShoulder, {0.48})}},
    {"Comfort", {reach(0.7), release(2.3)}},
    {"Hug", {reach(0.8), reachL(0.8), release(2.4), releaseL(2.4)}},
    {"Knockdown", {struck(0), land(0.72)}},
    {"Die", {struck(0), land(1.05)}},
    {"Cast", {launch(0.8), stepL(0.82, 1.7)}},
    {"ThrowSpear", {stepL(0.63), launch(0.66), stepL(1.4)}},
    {"Sling", {stepL(ROPE_THROWS.stone, 2.84), launch(ROPE_THROWS.stone)}},  // the stone leaves the pouch
    {"Lasso", {stepL(ROPE_THROWS.noose + 0.03, 3.5), launch(ROPE_THROWS.noose), strike(ROPE_THROWS.noose + 0.7)}},  // the noose is on its way; it is over the neck
    {"ThrowHook", {launch(ROPE_THROWS.hook), strike(ROPE_THROWS.hook + 0.85)}},  // the iron is on its way; it bites
    {"CastNet", {launch(ROPE_THROWS.net), releaseL(ROPE_THROWS.net), strike(ROPE_THROWS.net + 0.75)}},  // the net is on its way; it is on the water
    {"BlowDart", {launch(1.17)}},  // the puff
    {"WandCast", {launch(0.86), stepL(0.84, 1.6)}},
    {"Summon", {launch(1.7)}},
    {"Shoot", {steps(0.3), reach(0.5), launch(1.65), steps(2.28)}},
    {"FirePistol", {launch(0)}},
    {"FireRifle", {launch(0)}},
    {"FireKneel", {launch(0)}},
    {"FireProne", {launch(0)}},
    {"ReloadPistol", {reachL(0.45), releaseL(0.95)}},  // a hand to the belt for the magazine, and the magazine home
    {"Reload", {reachL(0.45), releaseL(0.85)}},  // a hand to the belt for the magazine, and the magazine home
  });
}

/** What the seated clips sit on. Where that is depends on the body: `bakeClip` works it out for each (`ClipData::contacts`). */
const Named<SeatInfo> SEATS = {
  {"Sit", {.on = "chair", .thing = "chair, bench, crate or low wall, with a back or without"}},
  {"Drive", {.on = "chair", .thing = "driving seat, with an upright wheel before the chest and a pedal under the right foot", .wheel = true}},
  {"SitCold", {.on = "ground", .thing = "the bare ground, the knees drawn up and the arms folded on them"}},
  {"SitBedside", {.on = "chair", .thing = "the edge of a bed, somebody in it with their head to the left: a hand on it behind the hips"}},
  {"SitGround", {.on = "ground", .thing = "the floor, both hands on it behind the hips"}},
  {"SitFloorCross", {.on = "ground", .thing = "the floor, the shins crossed before the seat"}},
  {"Write", {.on = "chair", .thing = "chair at a desk or a table whose top is just under the hands, the paper under the right one", .desk = V3{-0.03, 0.74, 0.36}}},
  {"Knit", {.on = "chair", .thing = "chair, bench or doorstep"}},
  {"ThrowPot", {.on = "chair", .thing = "the bench of a potter's wheel, a knee to each side of it"}},
  {"Milk", {.on = "chair", .thing = "milking stool, lower than a chair, beside the animal: the knees wide round a pail"}},
  {"Cycle", {.on = "saddle", .thing = "saddle of a bicycle: both hands on the bar ahead, the feet on pedals that go round"}},
  {"Row", {.on = "chair", .thing = "thwart of a boat, the back to the bow: a rowlock 0.72 m out at each side and 0.72 m up, feet braced ahead"}},
  {"RidePillion", {.on = "saddle", .thing = "the croup of a mount or the back seat of a machine sat astride, close behind whoever steers it: the arms round their waist"}},
  {"DriveCart", {.on = "chair", .thing = "the box of a cart: a plain board, the feet braced ahead a little higher than the ground under them"}},
  {"Ride", {.on = "saddle", .thing = "saddle of a mount at a gallop, or of a machine sat astride: feet in stirrups, reins low in both hands"}},
  {"Couch", {.on = "saddle", .thing = "saddle of a mount at a gallop: feet braced in the stirrups"}},
};

// the clips whose arms and head read over a gait as well as standing, and which of them to lay over it:
// one arm (the other goes on swinging), both, or the head alone. Looked at over Walk and Run, each of them.
// Left out: what the trunk or the legs act (Bow, Laugh, Tired, Sad), and what is aimed out of a turned stance
// (the rifle, Punch, Cast), which points 30 to 40 degrees aside over a body that faces ahead. The pistol keeps its aim.
const std::pair<const char*, List<const char*>> GESTURES[] = {
  {"L", {"CheckWatch", "CarryShield", "RaiseShield"}},
  {"both", {"CarryGreat", "CarryCrossbow", "OpenHand", "SweepBow", "Hack", "Falcon", "HoldRegalia", "PlayTrumpet", "PlayPanpipes", "Game", "Drip", "Protest", "Signal", "FlyKite", "PlayBagpipes", "PlayAccordion", "Dowse", "BlowLeaves"}},
  {"R", {"Shake"}},
  {"R", {"CarryBlade", "CarryStaff", "ClaspArm", "TipHat", "FistBump", "FlickSalute", "CarryBody", "Lead", "Wave", "Point", "Salute", "ThumbsUp", "Beckon", "Halt", "HighFive", "Facepalm", "LookAround", "Give", "Take", "Drink", "HoldItem", "RaiseLantern", "CarryHung", "CarryCrook", "CarryShoulder", "HoldTorch", "Umbrella", "RingBell"}},
  // the trunk goes with the arm that draws: the hand is on the hilt whatever the gait under it does with the body
  {"upper", {"DrawSword", "SheatheSword", "DrawDagger", "SheatheDagger", "DrawPistol", "HolsterPistol", "DrawBack", "SheatheBack", "DrawDaggers", "SheatheDaggers", "DrawAxe", "StowAxe", "DrawShield", "StowShield", "DrawStaff", "StowStaff", "DrawCrossbow", "StowCrossbow", "BeltTake", "BeltPut", "SlateTake", "SlatePut"}},
  // and with the arm that has a glass at the eye or a bottle at the lips: the back and the head go with it, and the thing stays where they have it
  {"upper", {"AimCrossbow", "ShootCrossbow", "SlingQuick", "Lob"}},
  {"upper", {"CutQuick", "HewQuick", "StaffQuick", "StabQuick", "PunchQuick", "CastQuick", "BurstQuick", "ChannelQuick"}},
  {"upper", {"ChargeLow", "ChargeMid", "ChargeFull", "ChargeRelease", "WardReady", "WardHold", "WardEnd"}},
  // cloth wound round one's own arm or side on the way, a hurt body held together, a cast that does not come
  {"upper", {"BandageArmReady", "BandageArmHold", "BandageArmEnd", "BandageSideReady", "BandageSideHold", "BandageSideEnd", "HoldStiff", "CastFails", "CastStaffFails"}},
  {"L", {"HoldSide"}},
  {"R", {"BannerShoulder", "BearPole"}},
  // (whoever carries somebody goes as the load has the trunk)
  {"upper", {"HoldChild", "BearInArms", "BearShoulders", "BearLegs", "LeanOn", "PropUp"}},
  // a light blow gives the chest and the head a jolt and the legs go on with what they do
  {"upper", {"Hit", "HitBehind", "HitSide", "HitHead"}},
  {"upper", {"AimGun", "FireGun", "ThrowGun", "RadioGun"}},
  {"upper", {"Spyglass", "ReadGauge", "Swig", "Examine", "Binoculars", "ReadCompass"}},
  // and with the arm that goes into a pocket or a bag; what was taken out is held up in one hand as the walk goes on
  {"upper", {"PocketTake", "PocketPut", "BackPocketTake", "BackPocketPut", "BreastPocketTake", "BreastPocketPut", "CoatPocketTake", "CoatPocketPut", "PouchTake", "PouchPut", "BagTake", "BagPut", "PackTake", "PackPut"}},
  {"both", {"EatHungry", "Cradle", "SipTea", "CarryArms", "Talk", "TalkLow", "TalkClasped", "Listen", "Argue", "Shrug", "Clap", "Phone", "Cheer", "Think", "Angry", "Yawn", "Taunt", "Flex", "Scared", "Cry", "Eat", "Read", "Throw", "Catch", "Guard", "Block", "AimPistol", "FirePistol", "TakeNotes", "GlovesOff"}},
  {"head", {"Nod", "ShakeHead"}},
};

/**
 * The poses that clips have in common (`ClipInfo.from`, `into`), where the clip does not say it of itself: which begin and end in one (a
 * blow out of the guard and back to it), which end in it and which begin in it. tests/timing.test.ts holds every one to a few degrees.
 */
struct Joins { List<const char*> both{}, into{}, from{}; };
const std::pair<const char*, Joins> JOINS[] = {
  {"Guard", {.both = {"Punch", "Parry", "Uppercut", "DodgeBack", "DodgeLeft", "DodgeRight", "DodgeBackLeft", "DodgeBackRight", "DodgeAheadLeft", "DodgeAheadRight", "DodgeRoll"}}},
  {"ShieldGuard", {.both = {"ShieldBlock", "ShieldBash", "BraceShield"}, .into = {"ShieldBashStrike"}, .from = {"ShieldBashReady"}}},
  {"AimCrossbow", {.both = {"ShootCrossbow"}}},
  {"AimBehind", {.both = {"ShootBehind"}, .into = {"PlantShield"}, .from = {"TakeUpShield"}}},
  {"CarryShield", {.into = {"TakeUpShield"}, .from = {"PlantShield"}}},
  {"CarryBlade", {.both = {"BackStab", "CutQuick", "StabQuick"}, .into = {"CutDown", "Riposte"}, .from = {"CutAcross", "BladeParry"}}},
  {"CarryReversed", {.both = {"ReverseStab"}}},
  {"BladeParry", {.from = {"Riposte"}}},
  {"CutAcross", {.from = {"CutBack"}}},
  {"CutBack", {.from = {"CutDown"}}},
  {"CarryGreat", {.both = {"HewQuick"}, .into = {"HewDown"}, .from = {"HewAcross"}}},
  {"HewAcross", {.from = {"HewBack"}}},
  {"HewBack", {.from = {"HewDown"}}},
  {"CarryStaff", {.both = {"StaffQuick"}, .into = {"StaffDown"}, .from = {"StaffSweep"}}},
  {"StaffSweep", {.from = {"StaffButt"}}},
  {"StaffButt", {.from = {"StaffDown"}}},
  {"SpearGuard", {.both = {"SpearThrust"}, .into = {"SpearThrustStrike"}, .from = {"SpearThrustReady"}}},
  {"AimPistol", {.both = {"FirePistol", "ReloadPistol"}}},
  {"AimRifle", {.both = {"Rack", "Reload"}}},
  {"AimGun", {.both = {"ThrowGun", "KickDoor"}}},
  {"AimProne", {.into = {"DropProne"}, .from = {"RiseProne"}}},
  {"DownAim", {.both = {"DownFire"}, .into = {"DownFall"}, .from = {"DownRise", "ReviveTake"}}},
  {"Fallen", {.into = {"Knockdown"}, .from = {"GetUp", "HelpUpTake"}}},
  {"FallenFront", {.into = {"KnockdownFront"}, .from = {"GetUpFront", "HelpUpTakeFront"}}},
  {"FallenSide", {.into = {"KnockdownSide"}, .from = {"GetUpSide", "HelpUpTakeSide"}}},
  {"YieldHold", {.into = {"Yield"}, .from = {"YieldBound", "YieldRise"}}},
  {"YieldKept", {.into = {"YieldBound"}}},
  {"StarvedIdle", {.both = {"StarvedGrab", "StarvedBite"}, .into = {"StarvedEatUp"}, .from = {"StarvedEatDown"}}},
  {"StarvedGrabHold", {.into = {"StarvedGrabReady"}, .from = {"StarvedGrabStrike"}}},
  {"StarvedBiteHold", {.into = {"StarvedBiteReady"}, .from = {"StarvedBiteStrike"}}},
  {"StarvedEat", {.into = {"StarvedEatDown"}, .from = {"StarvedEatUp", "StarvedReturn"}}},
  {"StarvedDazed", {.into = {"StarvedReturn"}, .from = {"KneesUp", "HandUpTake"}}},
  {"SmashHold", {.into = {"SmashReady"}, .from = {"SmashStrike"}}},
  {"GreatSlashHold", {.into = {"GreatSlashReady"}, .from = {"GreatSlashStrike"}}},
  {"LungeHold", {.into = {"LungeReady"}, .from = {"LungeStrike"}}},
  {"SpearThrustHold", {.into = {"SpearThrustReady"}, .from = {"SpearThrustStrike"}}},
  {"ShieldBashHold", {.into = {"ShieldBashReady"}, .from = {"ShieldBashStrike"}}},
  {"TackleHold", {.into = {"TackleReady"}, .from = {"TackleStrike"}}},
  {"ThrowHold", {.into = {"ThrowReady"}, .from = {"ThrowStrike"}}},
  {"ShootHold", {.into = {"ShootReady"}, .from = {"ShootStrike"}}},
  {"CastHold", {.into = {"CastReady"}, .from = {"CastRelease", "CastBroken"}}},
  {"CastHighHold", {.into = {"CastHighReady"}, .from = {"CastHighRelease"}}},
  {"CastStaffHold", {.into = {"CastStaffReady"}, .from = {"CastStaffRelease"}}},
  {"Skin", {.into = {"SkinReady"}, .from = {"SkinEnd"}}},
  {"CastGroundHold", {.into = {"CastGroundReady"}, .from = {"CastGroundRelease"}}},
  {"ChargeFull", {.from = {"ChargeRelease"}}},
  {"WardHold", {.into = {"WardReady"}, .from = {"WardEnd"}}},
  {"MendHold", {.both = {"TendHold", "StitchHold"}, .into = {"MendReady"}, .from = {"MendEnd"}}},
  {"MendStandHold", {.both = {"TendStandHold"}, .into = {"MendStandReady"}, .from = {"MendStandEnd"}}},
  {"BannerShoulder", {.into = {"BannerTake"}, .from = {"BannerSet"}}},
  {"KneelArmedHold", {.into = {"KneelArmedReady"}, .from = {"KneelArmedEnd"}}},
  {"Chop", {.into = {"ChopReady"}, .from = {"ChopEnd"}}},
  {"Mine", {.into = {"MineReady"}, .from = {"MineEnd"}}},
  {"Gather", {.into = {"GatherReady"}, .from = {"GatherEnd"}}},
  {"Fainted", {.into = {"Faint", "FaintWalk"}, .from = {"RiseWeak"}}},
  {"WeakStand", {.into = {"RiseWeak"}}},
  {"WeakWalk", {.from = {"FaintWalk"}}},
  {"BandageArmHold", {.into = {"BandageArmReady"}, .from = {"BandageArmEnd"}}},
  {"BandageSideHold", {.into = {"BandageSideReady"}, .from = {"BandageSideEnd"}}},
  {"BandageThighHold", {.into = {"BandageThighReady"}, .from = {"BandageThighEnd"}}},
  {"Sleep", {.from = {"Wake"}}},
  {"CarryShoulder", {.into = {"ShoulderSack"}, .from = {"SetDownSack"}}},
  {"CarryHung", {.into = {"TakeUpPail"}, .from = {"SetDownPail"}}},
  {"ViewIdle", {.both = {"ViewFire", "ViewRack", "ViewReload", "ViewReloadEmpty", "ViewMelee", "ViewThrow"}, .into = {"ViewRaise", "ViewUnaim", "ViewSprintOut", "ViewShellOut"}, .from = {"ViewLower", "ViewAim", "ViewSprintIn", "ViewShellIn"}}},
  {"ViewAim", {.both = {"ViewFireAim", "ViewRackAim"}, .from = {"ViewUnaim"}}},
  {"ViewLower", {.from = {"ViewRaise"}}},
  {"ViewShell", {.into = {"ViewShellIn"}, .from = {"ViewShellOut"}}},
  {"ViewSprint", {.into = {"ViewSprintIn"}, .from = {"ViewSprintOut"}}},
};

/** Every clip, with what the tables above say of it. */
Named<ClipDef> filed() {
  Named<ClipDef> all;
  /** Where a table names a clip that is not there it is wrong. */
  const auto of = [&](const Str& name) -> ClipDef& {
    if (ClipDef* def = all.find(name)) return *def;
    throw Refused("no clip is called " + name);
  };
  const auto each = [&](const auto& table, auto put) { for (const auto& [name, said] : table) put(of(name), said); };

  all = {{"TPose", {.label = "T-pose", .group = "Basics", .duration = 1, .loop = true, .fn = [](Pose&) {}}}, {"Idle", idle()}};
  all["Jump"] = {.label = "Jump", .group = "Traverse", .duration = 1.85, .loop = false, .fn = jump(0.46, 0)};
  all["JumpHigh"] = {.label = "Jump high", .group = "Traverse", .duration = 2.2, .loop = false, .fn = jump(0.7, 1)};
  // a jump taken without stopping: out of the walk, the run and the sprint, and back into them in step
  for (const Leapable& l : LEAPS()) all[l.name] = {.label = Str(l.label), .group = "Traverse", .duration = l.leap.duration, .loop = false, .speed = GAIT().at(l.gait).speed, .from = Str(l.gait), .into = Str(l.gait), .paced = true, .fine = true, .fn = l.leap.fn};
  all.take({{"Wave", wave()}, {"Dance", dance()}, {"Sit", sit()}, {"Attack", attack()}});
  all["Cheer"] = cheer();
  all["Bow"] = bow();
  for (const auto table : {GAITS, AFOOT, FACING, STORY, MOVES, SOCIAL, CHORES, COMBAT, WEAPONS, STRIKES, AHEAD, SKIRMISH, DODGES, HURT, FALLEN, YIELDING, STARVED, PARTS, SPELLS, WEAKNESS, STANDARDS, GATHERING, HANDLE, POCKETS, VIEW, SOLDIER, DOWNED, ROPED, WORKED_CLIPS, AFIELD, COMPANY_CLIPS, BORNE_CLIPS, QUIET_CLIPS, HEARTH_CLIPS, TRADE_CLIPS, RITE_CLIPS, ARTS_CLIPS, ALOFT_CLIPS, GREETING_CLIPS, PASTIME_CLIPS}) all.take(table());

  for (const auto& [name, cut] : CUT_AT()) {
    const ClipDef* part = PARTS().find(name + "Strike");
    BlowInfo blow = *(part ? *part : PARTS().at(name + "Release")).blow;
    blow.free = round((blow.free + cut) * 1000) / 1000;
    of(name).blow = blow;
  }
  each(held(), [](ClipDef& d, const HandUses& hands) { d.hands = hands; });
  each(workplaces(), [](ClipDef& d, const List<ClipPlace>& world) { d.world = world; });
  for (const auto table : {WORKED_PARTS, COMPANY_PARTS, HEARTH_PARTS, TRADE_PARTS, RITE_PARTS, ARTS_PARTS, ALOFT_PARTS, PASTIME_PARTS}) each(table(), [](ClipDef& d, const List<GunWork>& works) { d.works = works; });
  each(TOSSED(), [](ClipDef& d, const List<ClipToss>& tossed) { d.tossed = tossed; });
  each(TAKES(), [](ClipDef& d, const ClipTakes& takes) { d.takes = takes; });
  each(Named<List<ClipPlace>>{{"ShoulderSack", {SACK_STANDS()}}, {"SetDownSack", {SACK_STANDS()}}, {"TugSack", {SACK_TUGGED(), SACK_SHOULDER()}}, {"PourOut", WORKPLACES().at("PourOut")({})}, {"SetDownPail", WORKPLACES().at("SetDownPail")({})}, {"TakeUpPail", WORKPLACES().at("SetDownPail")({})}, {"OfferCup", WORKPLACES().at("OfferCup")({})}},
       [](ClipDef& d, const List<ClipPlace>& world) { d.world = world; });
  each(Named<ClipInfo::Borne>{{"CarryArms", SACK_BORNE()}, {"CarryCrook", BASKET_BORNE()}, {"Carry", CRATE_BORNE()}, {"Cradle", BABY_BORNE()}}, [](ClipDef& d, const ClipInfo::Borne& borne) { d.borne = borne; });
  // and these are posed to things of their own size that are in the hands, with no place in the world to name
  for (const char* name : {"Dig", "Pour", "PourJug", "CarryHung", "CarryCrook", "Spyglass", "Binoculars", "Photograph", "Swig", "CarryArms"}) of(name).sized = true;
  for (const char* name : {"Spyglass", "Binoculars", "Photograph", "Facepalm"}) of(name).toEye = true;

  for (const auto table : {SKIRMISH_MARKS, AHEAD_MARKS, DODGE_MARKS, HURT_MARKS, FALLEN_MARKS, YIELDING_MARKS, STARVED_MARKS, PARTS_MARKS, SPELLS_MARKS, WEAKNESS_MARKS, STANDARD_MARKS, GATHERING_MARKS, VIEW_MARKS, SOLDIER_MARKS, DOWNED_MARKS, WORKED_MARKS, AFIELD_MARKS, COMPANY_MARKS, HEARTH_MARKS, TRADE_MARKS, RITE_MARKS, ARTS_MARKS, ALOFT_MARKS, GREETING_MARKS, PASTIME_MARKS}) each(table(), [](ClipDef& d, const List<ClipMark>& marks) { d.marks = marks; });
  each(marked(), [](ClipDef& d, const List<List<ClipMark>>& marks) {
    d.marks.clear();
    for (const auto& m : marks) d.marks.insert(d.marks.end(), m.begin(), m.end());
    std::stable_sort(d.marks.begin(), d.marks.end(), [](const ClipMark& a, const ClipMark& b) { return a.t < b.t; });
  });
  each(SEATS, [](ClipDef& d, const SeatInfo& seat) { d.seat = seat; });
  for (const auto& [part, names] : GESTURES) for (const char* name : names) each(std::array{std::pair{name, part}}, [](ClipDef& d, const char* of) { d.gesture = of; });
  // what is shot, thrown or taken from in front, over hips that a gait has turned
  for (const char* name : {"AimCrossbow", "ShootCrossbow", "SlingQuick", "Lob", "Hit", "HitBehind", "HitSide", "HitHead", "AimGun", "FireGun", "ThrowGun", "RadioGun"}) of(name).squares = true;
  for (const auto& [pose, j] : JOINS) {
    for (const auto* names : {&j.both, &j.into}) for (const char* name : *names) of(name).into = pose;
    for (const auto* names : {&j.both, &j.from}) for (const char* name : *names) of(name).from = pose;
  }
  // and what each asks of the face (face.h), at the clip's own moments
  for (auto& [name, def] : all) def.face = clipFace(name, def);
  return all;
}

const Named<ClipDef>& DEFS() {
  static const Named<ClipDef> all = filed();
  return all;
}

constexpr double FPS = 30;

constexpr Vec3 DOWN(0, -1, 0), X_AXIS(1, 0, 0), Y_AXIS(0, 1, 0);

/** How far the cloth on a lap goes round its own leg towards the other, where the knees are a third of a thigh's length and more apart: radians. */
constexpr double LAP_SAG = 0.7;
/** How far the same cloth is held up off a thigh that is lifted alone, in a stride: drawn tight from that knee to the other leg it passes over the inside of the thigh, not through it. */
constexpr double LAP_TAUT = 0.55;
/** The bones of a leg and of the cloth on it. */
struct Lap { Bone upper, lower, hem, bend, fall, lap, bendLap, drape; };
constexpr PerHand<Lap> LAP{
  {LeftUpperLeg, LeftLowerLeg, LeftHem, LeftBend, LeftFall, LeftLap, LeftBendLap, LeftDrape},
  {RightUpperLeg, RightLowerLeg, RightHem, RightBend, RightFall, RightLap, RightBendLap, RightDrape},
};
/** How far below the knee the cloth that hangs plumb from it is taken to reach, for the ground under it: reference metres (a skirt to the ankle). */
constexpr double HEM_DROP = 0.4;
/** How much a thigh's front faces up: 1 where it is level, 0 where it hangs. */
double facesUp(const Quat& hips, const Quat& thigh) { return Vec3(0, 0, 1).applyQuaternion(hips.clone().multiply(thigh)).y; }

/**
 * What cloth that hangs from the hips does in each frame, on its own bones (`CLOTH_BONES`, `LAP_BONES`): nothing is
 * keyed by hand. While a figure stands or walks the hem goes four fifths of the way with its shin, as a cloth that
 * hangs from the hip does; where the thighs are lifted the hem is the shin's, hanging from the knee, the cloth over
 * the knee turns half as far as what hangs below it, and the lap bones turn the cloth in front of the leg down onto
 * it. In front, what hangs from a lifted knee does not go in under the lap with a shin that goes back (the haunches,
 * feet under a chair): cloth cannot lie on a shin whose front faces the floor, so it hangs plumb (`Fall`), or as near
 * to plumb as the ground under the knee leaves a hem room.
 */
void hangCloth(List<Frame>& frames, const Rig& rig) {
  const auto& J = rig.joints;
  const double drop = HEM_DROP * rig.K;
  for (Frame& fr : frames) {
    const Quat hips = fr.q[Hips];
    const V2 lifted = lapOf(hips, fr.q[LeftUpperLeg], fr.q[RightUpperLeg]);
    for (const Hand side : SIDES) {
      const Lap &on = LAP[side], &off = LAP[side == L ? R : L];
      const double g = lifted[side == L ? 0 : 1];
      const Quat upper = fr.q[on.upper], lower = fr.q[on.lower], other = fr.q[off.upper];
      fr.q[on.hem] = Quat().slerp(lower.clone().invert(), 0.2 * (1 - g));
      // how far the hem's front faces the floor, which is how far the shin is off plumb towards the back; and how far off plumb a hem must stay to end over the ground
      Quat shin = hips.clone().multiply(upper);
      const double below = J[on.lower].clone().sub(J[on.upper]).applyQuaternion(shin).y, joint = J[on.upper].clone().sub(J[Hips]).applyQuaternion(hips).y;
      const double knee = below + joint + fr.hips.y;
      shin.multiply(lower).multiply(fr.q[on.hem]);
      const double back = atan2(-Vec3(0, 0, 1).applyQuaternion(shin).y, Vec3(0, 1, 0).applyQuaternion(shin).y);
      const double plumb = g * max(0, back - acos(clamp((knee - 0.02 * rig.K) / drop, 0, 1)));
      fr.q[on.fall] = Quat().setFromAxisAngle(X_AXIS, -plumb);
      fr.q[on.bend] = Quat().slerp(lower.clone().multiply(fr.q[on.hem]).multiply(fr.q[on.fall]), 0.5);
      // and where the knees are apart the cloth between them hangs into the gap: each side's goes round its own leg, inwards
      const double out = (side == R ? -1 : 1) * Vec3(0, -1, 0).applyQuaternion(upper).x;
      // (a run and a kick; a walk leaves the cloth as it hangs, and so does kneeling on the other knee)
      const double stands = J[off.lower].clone().sub(J[off.upper]).applyQuaternion(other).add(J[off.upper]).sub(J[Hips]).applyQuaternion(hips).y + fr.hips.y;
      const double alone = smoothstep(0.66, 0.8, facesUp(hips, upper) - facesUp(hips, other)) * smoothstep(0.2 * rig.K, 0.32 * rig.K, stands);
      // (what hangs below the knee has no gap to hang into: between two knees it is a curtain from one to the other)
      const Quat turn = Quat().setFromAxisAngle(X_AXIS, LAP_TURN * g - LAP_TAUT * alone);
      fr.q[on.lap] = fr.q[on.bendLap] = Quat().setFromAxisAngle(Y_AXIS, (side == R ? 1 : -1) * LAP_SAG * g * clamp(out / 0.35, 0, 1)).multiply(turn);
      fr.q[on.drape] = turn;
    }
  }
}

/**
 * Cape bones are not keyed by hand: a small pendulum solver hangs a chain from
 * the shoulder blades, drags it with the motion and keeps it behind the back,
 * the seat and the swinging legs. The result is baked into the clip, so it
 * plays in any engine. Lengths are the reference skeleton's, scaled by K.
 */
List<std::array<Quat, 4>> solveCape(const List<Frame>& frames, const ClipInfo& info, double K, double dt) {
  const int n = static_cast<int>(frames.size());
  List<std::array<Quat, 4>> out(n);
  std::array<Vec3, 4> dirs;
  dirs.fill(DOWN);
  // the cape only knows the wind from ahead: going backwards or sideways it gets what there is of it
  const double under = max(0, info.speed.value_or(0) * cos((info.heading.value_or(0) * PI) / 180));
  const int passes = info.loop ? 4 : 1;
  const double SEG = 0.22 * K;   // spacing of the cape joints
  const double TAIL = 0.5 * K;   // cloth carried by the last joint
  const double REST = 0.12 * K;  // how far behind the spine the chain hangs at rest
  Vec3 prevP = frames[0].chestP;
  // legs in the hips' side view: [hipY, hipZ, kneeY, kneeZ, ankleY, ankleZ] per leg
  std::array<std::array<float, 6>, 2> legs{};
  // flutter repeats with the clip, so loops stay seamless
  const double duration = (n - 1) * dt;
  const double w1 = (TAU * max(1, round(duration * 1.3))) / duration;
  const double w2 = (TAU * max(1, round(duration * 1.9))) / duration;

  /** Push a point of the chain out of the body. */
  const auto collide = [&](const Frame& fr, const Quat& chestInv, const Quat& hipsInv, Vec3& pt) {
    // back: a plane behind the chest that gives way below the waist
    Vec3 local = pt.clone().sub(fr.chestP).applyQuaternion(chestInv);
    const double below = max(0, -0.26 * K - local.y);
    const double backZ = -REST + 0.004 * K + below * 0.9;
    if (local.z > backZ) {
      local.z = backZ;
      pt.copy(local).applyQuaternion(fr.chestQ).add(fr.chestP);
    }
    // seat and legs, seen from the side in the hips' frame
    local.copy(pt).sub(fr.hips).applyQuaternion(hipsInv);
    double maxZ = INF;
    if (local.y > -0.24 * K) maxZ = -REST + 0.004 * K + max(0, local.y - 0.12 * K) * 0.9;
    for (const auto& l : legs) {
      for (int s = 0; s < 2; s++) {
        const double ay = l[s * 2], az = l[s * 2 + 1], by = l[s * 2 + 2], bz = l[s * 2 + 3];
        const double r = (s ? 0.1 : 0.115) * K;
        const double dy = by - ay, dz = bz - az;
        const double u = clamp(((local.y - ay) * dy + (local.z - az) * dz) / (dy * dy + dz * dz), 0, 1);
        const double cy = ay + dy * u, cz = az + dz * u;
        const double off = local.y - cy;
        if (abs(off) < r) maxZ = min(maxZ, cz - sqrt(r * r - off * off));
      }
    }
    if (local.z > maxZ) {
      local.z = maxZ;
      pt.copy(local).applyQuaternion(fr.q[Hips]).add(fr.hips);
    }
    // floor
    if (pt.y < 0.03 * K) pt.y = 0.03 * K;
  };

  for (int pass = 0; pass < passes; pass++) {
    for (int f = 0; f < n; f++) {
      if (info.loop && f == n - 1 && pass < passes - 1) continue;  // last frame repeats the first
      const Frame& fr = frames[f];
      const double time = f * dt, speed = !info.travels || time < *info.travels ? under : 0;
      Vec3 vel = fr.chestP.clone().sub(prevP).divideScalar(dt * K);
      if (vel.length() > 6) vel.setLength(6);
      prevP = fr.chestP;
      const Quat chestInv = fr.chestQ.clone().invert(), hipsInv = fr.q[Hips].clone().invert();
      const Vec3 chestDown = DOWN.clone().applyQuaternion(fr.chestQ);
      for (int s = 0; s < 2; s++) {
        const Lap& leg = LAP[s ? R : L];
        const Vec3 thigh = DOWN.clone().applyQuaternion(fr.q[leg.upper]);
        const Vec3 shin = DOWN.clone().applyQuaternion(fr.q[leg.upper].clone().multiply(fr.q[leg.lower]));
        auto& l = legs[s];
        l[0] = 0;
        l[1] = 0;
        l[2] = static_cast<float>(l[0] + thigh.y * 0.43 * K);
        l[3] = static_cast<float>(l[1] + thigh.z * 0.43 * K);
        l[4] = static_cast<float>(l[2] + shin.y * 0.45 * K);
        l[5] = static_cast<float>(l[3] + shin.z * 0.45 * K);
      }
      // the chain starts between the shoulder blades
      Vec3 P = Vec3(0, 0.22 * K, -REST).applyQuaternion(fr.chestQ).add(fr.chestP);
      Quat parentW = fr.chestQ;
      for (int i = 0; i < 4; i++) {
        const double depth = (i + 1) / 4.0;
        // gravity, drag from travel and from the body's own motion, flutter
        Vec3 target(0, -1, 0);
        target.z -= speed * 0.13 * (0.15 + 1.3 * depth);
        target.x -= vel.x * 0.1 * (0.4 + depth);
        target.z -= vel.z * 0.1 * (0.4 + depth);
        // air catches the cloth on the way down and holds it back on the way up
        const double fall = max(0, -vel.y);
        target.y += fall * 0.2 * depth - max(0, vel.y) * 0.03;
        target.z -= fall * 0.16 * depth;
        const double fl = (0.012 + 0.03 * min(speed, 5)) * depth;
        target.x += fl * 0.7 * sin(time * w1 - i * 1.3);
        target.z += fl * cos(time * w2 - i * 1.1);
        target.normalize();
        const double rate = 15 / (1 + i * 0.7);
        dirs[i].lerp(target, 1 - exp(-dt * rate)).normalize();
        // the body is solid: bend the segment around it
        const bool last = i == 3;
        for (int it = 0; it < 2; it++) {
          Vec3 E = P.clone().addScaledVector(dirs[i], SEG);
          collide(fr, chestInv, hipsInv, E);
          dirs[i].copy(E).sub(P).normalize();
          if (last) {
            E.copy(P).addScaledVector(dirs[i], TAIL);
            collide(fr, chestInv, hipsInv, E);
            dirs[i].copy(E).sub(P).normalize();
          }
        }
        P.addScaledVector(dirs[i], SEG);
        const Quat world = Quat().setFromUnitVectors(chestDown, dirs[i]).multiply(fr.chestQ);
        out[f][i] = parentW.clone().invert().multiply(world);
        parentW = world;
      }
    }
  }
  if (info.loop) out[n - 1] = out[0];
  return out;
}

/** Finger curl per clip {left, right}: 0 flat, 0.26 relaxed, 1 fist. Clips may still override it per frame. */
const Named<V2> HANDS = {
  {"TPose", {0, 0}},
  {"Idle", {0.46, 0.52}},
  {"Jump", {0.5, 0.5}},
  {"JumpHigh", {0.5, 0.5}},
  {"Attack", {0.6, 1}},
  {"Cheer", {1, 1}},
  {"Dance", {0.95, 0.95}},
  {"Wave", {0.4, 0.05}},
  {"Sit", {0.36, 0.3}},
  {"SitDown", {0.32, 0.3}},
  {"StandUp", {0.32, 0.3}},
  {"Bow", {0.4, 0.4}},
};

/** The longest gap, in frames, that key reduction may leave between two keys. */
constexpr int MAX_GAP = 15;

/**
 * Drop the keys a player would put back by itself: a key goes when interpolating
 * between its neighbours that stay lands within `fits(a, c, i, k)` of it. The first and last
 * keys always stay, so loops still close.
 */
template <class F> KeyframeTrack thin(Str name, const Floats& times, const Floats& values, int size, F fits) {
  const int n = static_cast<int>(times.size());
  List<int> keep = {0};
  int a = 0;
  while (a < n - 1) {
    int b = a + 1;
    for (int c = a + 2; c < n && c - a <= MAX_GAP; c++) {
      bool ok = true;
      for (int i = a + 1; i < c && ok; i++) ok = fits(a, c, i, (double(times[i]) - double(times[a])) / (double(times[c]) - double(times[a])));
      if (!ok) break;
      b = c;
    }
    keep.push_back(b);
    a = b;
  }
  Floats t, v;
  t.reserve(keep.size()), v.reserve(keep.size() * size);
  for (const int k : keep) {
    t.push_back(times[k]);
    v.insert(v.end(), values.begin() + k * size, values.begin() + (k + 1) * size);
  }
  return {std::move(name), std::move(t), std::move(v)};
}

/** The track of a turn: the same turn from frame to frame by the nearer of its two signs, thinned to within `miss` (1 - cos of half the angle). */
KeyframeTrack turning(const Str& bone, const Floats& times, const Floats& values, double miss) {
  Str name = bone + ".quaternion";
  if (!(miss > 0)) return {std::move(name), times, values};
  return thin(std::move(name), times, values, 4, [&](int a, int c, int i, double k) {
    const Quat from = Quat().fromArray(values, a * 4), to = Quat().fromArray(values, c * 4), is = Quat().fromArray(values, i * 4);
    const Quat at = from.clone().slerp(to, k);
    return 1 - abs(at.dot(is)) / sqrt(at.lengthSq() * is.lengthSq()) <= miss;
  });
}

/** Down the skeleton from the hips to a bone, by the bones on the way: how it is turned and where its joint is, in the character's space. */
Placed along(const Frame& frame, const Rig& rig, std::initializer_list<Bone> way) {
  Bone parent = Hips;
  Placed out{frame.hips, frame.q[Hips]};
  for (const Bone bone : way) {
    out.at.add(rig.joints[bone].clone().sub(rig.joints[parent]).multiplyScalar(rig.K).applyQuaternion(out.q));
    out.q.multiply(frame.q[bone]);
    parent = bone;
  }
  return out;
}

/** A hand's turn and its grip point's place in the character's space, for one solved frame. */
Placed gripAt(const Frame& frame, const Rig& rig, Hand side, const Vec3& rest) {
  Placed out = side == L ? along(frame, rig, {Spine, Chest, LeftShoulder, LeftUpperArm, LeftLowerArm, LeftHand}) : along(frame, rig, {Spine, Chest, RightShoulder, RightUpperArm, RightLowerArm, RightHand});
  out.at.add(rest.clone().applyQuaternion(out.q));
  return out;
}

/** The eye on a hand's own side in the character's space, for one solved frame (`eyeOf`); or the lips, given `mouthOf`. */
Vec3 eyeAt(const Frame& frame, const Rig& rig, Hand side, const Vec3& eye) {
  const Placed head = along(frame, rig, {Spine, Chest, Neck, Head});
  return head.at.clone().add(eye.clone().sub(rig.joints[Head]).setX(side == L ? eye.x : -eye.x).multiplyScalar(rig.K).applyQuaternion(head.q));
}

constexpr Hand across(Hand h) { return h == L ? R : L; }

/** What a clip says of itself, for the clip baked the other way round. */
void mirrorInfo(ClipInfo& info) {
  // (nought less the number: what is in the middle stays 0 and does not come to be -0)
  const auto over = [](V3& at) { at[0] = 0 - at[0]; };
  info.mirrored = true;
  std::swap(info.hands.L, info.hands.R);
  for (ClipMark& m : info.marks) m.bone = mirrorBone(m.bone);
  if (info.gesture == "L" || info.gesture == "R") info.gesture = info.gesture == "L" ? "R" : "L";
  if (info.carry) info.carry = mirrorUse(*info.carry);
  if (info.face) info.face = mirrorFace(*info.face);
  for (ClipPlace& w : info.world) over(w.at);
  for (ClipToss& x : info.tossed) {
    x.hand = across(x.hand);
    for (auto& w : x.ways) w.into = across(w.into);
  }
  for (ClipOther& o : info.with) o.left = 0 - o.left, o.yaw = 0 - o.yaw;
  if (info.seat && info.seat->desk) over(*info.seat->desk);
}

constexpr Bone GEAR[] = {LeftHipGear, RightHipGear};

/**
 * What the outfit hangs at a hip swings a little with each step of a gait: the turn of its helper bone at `u` of
 * the cycle, for each thing kept on one. A thing that hangs where the bone is (a scabbard) swings to and fro with
 * the leg of its side. One that hangs further round the belt bounces off the hip after each footfall, about the
 * line from the bone to where it hangs, so that its hanger stays where the belt has it.
 */
Fn<void(Pose& p, double u)> hipSwing(const ClipDef& def, const Rig& rig, const List<Kept>& kept) {
  if (!def.loop || def.speed.value_or(0) == 0) return {};
  const double by = clamp(1.5 + 2.2 * *def.speed, 0, 9) * DEG;
  List<Fn<void(Pose& p, double u)>> turns;
  for (const Bone bone : GEAR) {
    const auto k = std::find_if(kept.begin(), kept.end(), [&](const Kept& q) { return q.bone == bone && !q.inside; });
    if (k == kept.end()) continue;
    const Vec3 r = k->at.clone().sub(rig.joints[bone]).setY(0);
    if (r.length() < 0.06) {
      // back as the leg of its side goes back under the body, a little late
      const double lag = bone == LeftHipGear ? 0.1 : 0.6;
      turns.push_back([=](Pose& p, double u) { p.q[bone].multiply(Quat().setFromAxisAngle(X_AXIS, by * sin(TAU * (u - lag)))); });
    } else {
      const Vec3 axis = r.clone().normalize();
      const Vec3 out = Vec3(k->at.x, 0, k->at.z).normalize();
      const double s = either(sign(Vec3().crossVectors(axis, DOWN).dot(out)), 1);
      turns.push_back([=](Pose& p, double u) { p.q[bone].multiply(Quat().setFromAxisAngle(axis, s * by * 1.5 * (0.5 - 0.5 * cos(TAU * (2 * u + 0.26))))); });
    }
  }
  if (turns.empty()) return {};
  return [=](Pose& p, double u) { for (const auto& f : turns) f(p, u); };
}

/** How far from where it hangs in `Idle` the wrist of a hand that acts goes (reference metres), and how many times as far as the other's. */
constexpr struct { double far = 0.28, over = 1.7; } ACTING;

}  // namespace

const Named<ClipInfo>& CLIP_INFO() { return DEFS(); }

const List<ClipName>& CLIP_NAMES() {
  static const List<ClipName> all = [] {
    List<ClipName> out;
    for (const auto& [name, def] : DEFS()) out.push_back(name);
    return out;
  }();
  return all;
}

const List<ClipName>& ARMED() {
  static const List<ClipName> all = [] {
    List<ClipName> out;
    for (const auto& [name, def] : DEFS()) if (def.armed) out.push_back(name);
    return out;
  }();
  return all;
}

const List<ClipGroup>& CLIP_GROUPS() {
  static const List<ClipGroup> all = {"Basics", "Move", "Traverse", "Talk", "Feel", "Act", "Work", "Fight", "Ranged", "View"};
  return all;
}

V2 lapOf(const Quat& hips, const Quat& left, const Quat& right) { return settled(facesUp(hips, left), facesUp(hips, right)); }
V2 settled(double l, double r) {
  const double both = 1 - smoothstep(0.3, 0.7, abs(l - r));
  return {both * smoothstep(0.55, 0.9, l), both * smoothstep(0.55, 0.9, r)};
}

bool isHanded(const ClipName& name) {
  const ClipDef* info = DEFS().find(name);
  return info && (info->hands || info->carry || info->group == "Fight" || info->group == "Ranged");
}

Opt<Hand> itemHand(const ClipName& name, bool handled) {
  const ClipDef* def = DEFS().find(name);
  if (!def || !def->hands || (def->hands.L && def->hands.R)) return {};
  const Hand hand = def->hands.L ? L : R;
  const HandUse& use = *def->hands[hand];
  if ((use.grip == "item" || (handled && use.grip == "handle")) && use.from.value_or(0) == 0) return hand;
  return {};
}

Opt<Hand> mouthHand(const ClipName& name) {
  const ClipDef* def = DEFS().find(name);
  if (def && def->hands.R && def->hands.R->mouth) return R;
  if (def && def->hands.L && def->hands.L->mouth) return L;
  return {};
}

List<ClipPlace> placesOf(const ClipName& name, const Workplace* work) {
  if (work) if (const auto* placed = WORKPLACES().find(name)) if (auto all = (*placed)(*work); !all.empty()) return all;
  const ClipDef* def = DEFS().find(name);
  return def ? def->world : List<ClipPlace>{};
}

List<ClipHand> clipsOf(std::string_view prop) {
  List<ClipHand> out;
  for (const auto& [clip, def] : DEFS())
    for (const Hand hand : SIDES) if (const auto& use = def.hands[hand]; use && (use->prop == prop || includes(use->also, prop))) out.push_back({clip, hand});
  return out;
}

bool swings(const ClipName& name) {
  const ClipDef* def = DEFS().find(name);
  return def && def->loop && def->speed.value_or(0) != 0;
}
bool hangs(const List<Kept>& kept) {
  return std::any_of(kept.begin(), kept.end(), [](const Kept& k) { return includes(GEAR, k.bone) && !k.inside; });
}

Opt<Hand> actingHand(const ClipName& name, const Rig& rig) {
  auto& known = ofBody<Named<Opt<Hand>>, struct Acts>(rig);
  if (const auto* acts = known.find(name)) return *acts;
  const ClipDef* def = DEFS().find(name);
  Opt<Hand> acts;
  if (def && name != "TPose" && !def->carry) {
    Pose pose;
    Solver solver(rig, true);
    pose.manner = mannerOf(rig.params);
    pose.size = rig.K;
    const auto wrists = [&](const ClipDef& of, double t) {
      pose.reset();
      of.fn(pose, t, t / of.duration);
      const Frame frame = solver.solve(pose);
      PerHand<Vec3> out;
      for (const Hand side : SIDES) out[side] = gripAt(frame, rig, side, Vec3()).at.sub(frame.chestP).multiplyScalar(1 / rig.K);
      return out;
    };
    const auto home = wrists(DEFS().at("Idle"), 0);
    PerHand<double> far;
    for (double t = 0; t < def->duration; t += 2 / FPS) {
      const auto at = wrists(*def, t);
      for (const Hand side : SIDES) far[side] = max(far[side], at[side].distanceTo(home[side]));
    }
    if (far.L > ACTING.far && far.L > ACTING.over * far.R) acts = L;
    else if (far.R > ACTING.far && far.R > ACTING.over * far.L) acts = R;
  }
  return known[name] = acts;
}

ClipPtr bakeClip(const ClipName& name, const Rig& rig, const BakeOptions& o) {
  const ClipDef* known = DEFS().find(name);
  if (!known) throw Refused("Unknown animation \"" + name + "\"");
  const ClipDef& def = *known;
  const bool mirror = o.mirror, still = name == "TPose";
  const double precision = o.precision, speed = def.speed.value_or(0);
  Opt<ClipCarry> carry = def.carry;
  if (carry && mirror) carry = mirrorUse(*carry);
  Pose pose;
  pose.manner = mannerOf(rig.params);
  pose.size = rig.K;
  if (o.work) pose.workplace = std::make_shared<const Workplace>(*o.work);
  pose.lens = mirror ? V2{o.beforeEye[1], o.beforeEye[0]} : o.beforeEye;
  const int n = static_cast<int>(max(2, round(def.duration * FPS * (def.fine ? 2 : 1)) + 1));
  const double dt = def.duration / (n - 1);
  List<Frame> frames;
  frames.reserve(n);
  // where the clip says which way a held thing points, the grip point of that hand gets a track of its own
  const PerHand<GripFrame> rest{gripFrame(rig, L), gripFrame(rig, R)};
  // a clip that draws or puts away is baked for the place this outfit keeps the thing, or where one is usually kept
  const Opt<Given> use = carry ? clipCarry(*carry, rig, o.kept) : Opt<Given>{};
  Opt<CarryPlace> place;
  Opt<Given> too;
  if (use && carry->both) too = clipCarry(mirrorUse(*carry), rig, o.kept);
  if (use) place = CarryPlace{use->kept, rest, o.swept ? underTails(use->kept.id) : Opt<Aside>{}};
  if (too) place->other = CarryPlace::Other{across(carry->hand), too->kept};
  Solver solver(rig, !still, place);
  for (const Hand h : SIDES) solver.holds[mirror ? across(h) : h] = def.hands[h] && def.hands[h]->grip == "handle";
  const auto swing = hipSwing(def, rig, o.kept);
  PerHand<List<Opt<Quat>>> grips;
  // the clip as it is written, frame by frame; whoever has a walking aid has its arm laid over that
  const auto writeOf = [&](int i, const ClipDef& of, const V2* hands, bool flip) {
    const double t = of.loop && i == n - 1 ? 0 : i * dt;
    pose.reset();
    if (hands) pose.fingers(L, (*hands)[0]).fingers(R, (*hands)[1]);
    of.fn(pose, t, t / of.duration);
    if (flip) pose.mirror();
    if (&of == &def && swing) swing(pose, t / of.duration);
  };
  const auto write = [&, hands = HANDS.find(name)](int i) -> Pose& { return writeOf(i, def, hands, mirror), pose; };
  // and the body put behind what the arms do
  Fn<void(Pose&, int)> under;
  if (!o.aid) under = bodily(def, n, dt, write);
  Fn<void(Pose&)> eased;
  if (o.calm > 0 && !still && !o.aid) eased = calming(def, o.calm, n, write);
  Fn<void(int)> aided;
  if (o.aid) {
    // (the clip as it is baked: mirrored, what is written for one hand is the other's)
    const auto as = [&](Hand h) { return mirror ? across(h) : h; };
    Opt<Hand> acts = actingHand(name, rig);
    if (acts) acts = as(*acts);
    const auto idle = [&, of = &DEFS().at("Idle"), hands = HANDS.find("Idle")] { writeOf(0, *of, hands, false); };
    const auto hand = [&](const Frame& frame, Hand side) { Placed at = gripAt(frame, rig, side, Vec3()); return at.at.multiplyScalar(1 / rig.K), at; };
    aided = aidLayer(def, rig, *o.aid, {.name = name, .frames = n, .pose = pose, .write = write, .idle = idle, .solve = [&] { return solver.solve(pose); }, .hand = hand, .acts = acts, .uses = bool(def.hands[as(o.aid->hand)])});
  }
  Opt<Vec3> eyes, lips;
  // (a hand comes round to its thing over a few frames, `Solver::step`: a loop is run in from its last frames, and ends as it begins)
  solver.step = dt;
  const bool holding = def.loop && (solver.holds.L || solver.holds.R);
  if (holding) for (int i = max(0, n - 10); i < n - 1; i++) {
    write(i);
    if (under) under(pose, i);
    if (eased) eased(pose);
    solver.solve(pose);
  }
  for (int i = 0; i < n; i++) {
    write(i);
    if (under) under(pose, def.loop && i == n - 1 ? 0 : i);
    if (eased) eased(pose);
    if (aided) aided(i);
    if (holding && i == n - 1 && i > 0 && !aided) frames.push_back(Frame(frames[0]));
    else frames.push_back(solver.solve(pose));
    const Frame& frame = frames.back();
    if (!pose.grips.L && !pose.grips.R) continue;
    const PerHand<Placed> hand{gripAt(frame, rig, L, rest.L.position), gripAt(frame, rig, R, rest.R.position)};
    for (const Hand side : SIDES) {
      if (!pose.grips[side]) continue;
      const GripAim& aim = *pose.grips[side];
      const auto asks = [&](Toward::Word word) { return aim.up.word == word || aim.fwd.word == word; };
      const Vec3 other = hand[across(side)].at.clone().sub(hand[side].at).normalize();
      Opt<Vec3> eye;
      if (asks(Toward::eye)) {
        if (!eyes) eyes = eyeOf(rig);
        eye = eyeAt(frame, rig, side, *eyes).sub(hand[side].at);
      } else if (asks(Toward::mouth)) {
        if (!lips) lips = mouthOf(rig);
        eye = eyeAt(frame, rig, side, *lips).sub(hand[side].at);
      }
      Quat q = aimGrip(aim, hand[side].q.clone().multiply(rest[side].quaternion), other, side, eye ? &*eye : nullptr);
      if (aim.firm) firmly(q, hand[side].q.clone().multiply(rest[side].quaternion));
      if (aim.turned) q.multiply(Quat(0, 0, 1, 0));  // half round about the edge: the other way up in the fist
      const double stowed = clamp(aim.stowed, 0, 1);
      if (stowed > 0 && use && frame.carry) {
        const bool others = too && side != carry->hand;
        const Placed& own = others ? *frame.carryToo : *frame.carry;
        const Threaded lie = threaded(own.at, own.q, (others ? *too : *use).kept.pull, hand[side].at, rig.K);
        q.slerp(lie.q, stowed * lie.near);
      }
      if (static_cast<int>(grips[side].size()) <= i) grips[side].resize(i + 1);
      grips[side][i] = hand[side].q.clone().invert().multiply(q);
    }
  }
  if (!still) {
    hangCloth(frames, rig);
    swingAll(frames, rig, dt, def.loop, speed, (mirror ? -1 : 1) * def.heading.value_or(0), def.travels);
  }
  // the shoulder's own bones last: whatever has turned an arm by now, they go with it
  for (Frame& fr : frames) turnArms(fr.q);
  List<std::array<Quat, 4>> cape;
  if (!still) cape = solveCape(frames, def, rig.K, dt);
  Floats times(n);
  for (int i = 0; i < n; i++) times[i] = static_cast<float>(i * dt);
  List<KeyframeTrack> tracks;
  Floats hips(n * 3);
  for (int i = 0; i < n; i++) frames[i].hips.toArray(hips, i * 3);
  const double slack = precision * 0.005 * rig.K;  // 0.1 degrees: half a millimetre on a 1.75 m figure
  if (precision > 0) {
    tracks.push_back(thin("Hips.position", times, hips, 3, [&](int a, int c, int i, double k) {
      const auto v = [&](int at, int s) { return static_cast<double>(hips[at * 3 + s]); };
      for (int s = 0; s < 3; s++) if (abs(v(a, s) + (v(c, s) - v(a, s)) * k - v(i, s)) > slack) return false;
      return true;
    }));
  } else tracks.push_back({"Hips.position", times, hips});
  const double half = (precision * DEG) / 2;
  const double miss = (half * half) / 2;  // 1 - cos(half the angle)
  /** The turns of a bone, one a frame, each by the sign that is nearer to the one before; `q(i)` is put right where it is. */
  const auto turns = [&](auto q) {
    Floats values(n * 4);
    Quat prev;
    for (int i = 0; i < n; i++) {
      Quat& at = q(i);
      if (i > 0 && prev.dot(at) < 0) at.set(-at.x, -at.y, -at.z, -at.w);
      prev = at;
      at.toArray(values, i * 4);
    }
    return values;
  };
  for (const Bone bone : BONES()) {
    if (bone == Root) continue;
    const int ci = !still && bone >= Cape1 && bone <= Cape4 ? bone - Cape1 : -1;
    const Floats values = turns([&](int i) -> Quat& { return ci >= 0 ? cape[i][ci] : frames[i].q[bone]; });
    // a bone that never moves in this clip only needs its first and last key
    bool rests = true;
    for (size_t i = 4; i < values.size() && rests; i++) if (abs(double(values[i]) - double(values[i % 4])) > 1e-5) rests = false;
    if (rests && n > 2) {
      Floats twice(values.begin(), values.begin() + 4);
      twice.insert(twice.end(), values.begin(), values.begin() + 4);
      tracks.push_back({boneName(bone) + ".quaternion", Floats{0, times[n - 1]}, std::move(twice)});
      continue;
    }
    // (what only swings needs no more of its swing than is seen: five times as much slack)
    tracks.push_back(turning(boneName(bone), times, values, includes(HANG_BONES, bone) ? 25 * miss : miss));
  }
  for (const Hand side : SIDES) {
    if (grips[side].empty()) continue;
    List<Quat> all(n, rest[side].quaternion);
    for (size_t i = 0; i < grips[side].size(); i++) if (auto& q = grips[side][i]) all[i] = *q;
    tracks.push_back(turning(gripName(side), times, turns([&](int i) -> Quat& { return all[i]; }), miss));
  }
  if (pose.askedEye && !def.toEye) throw Refused("\"" + name + "\" asks what is before the eye (Pose::beforeEye) and does not say so: give it toEye, or it is not baked again when the spectacles change");
  auto clip = std::make_shared<AnimationClip>(name, def.duration, std::move(tracks));
  // what CLIP_INFO says of it travels with the clip, and into an exported file as the animation's extras
  const auto data = std::make_shared<ClipData>(ClipInfo(def));
  data->fn = {}, data->body.reset();
  // (told what it is done at, it says so, and where that puts its things)
  if (o.work) {
    data->work = o.work;
    data->world = placesOf(name, &*o.work);
    if (data->seat && data->seat->desk) (*data->seat->desk)[1] = deskAt(*o.work, rig.K);
  }
  if (mirror) mirrorInfo(*data);
  // a gait whose stride follows the body goes at this body's speed
  if (def.paced && speed != 0) data->speed = speed * paceOf(pose.manner);
  if (def.toEye && (o.beforeEye[0] != 0 || o.beforeEye[1] != 0)) data->beforeEye = o.beforeEye;
  if (o.calm > 0) data->calm = o.calm;
  // and for a clip that sits, where this body's seat, feet and hands are
  if (data->seat) data->contacts = seatContacts(*data->seat, rig, frames);
  // and for one that lets go of a thing and has it again, where the hands are then
  if (!data->tossed.empty()) data->ways = tossWays(data->tossed, rig, frames, times, grips, def.duration);
  // and for one that draws or puts away, which place it was given
  if (carry && use) data->carried = ClipCarried{{carry->hand, use->kept.id, use->kept.holds, use->given}};
  if (too) data->carried->other = ClipTaken{across(carry->hand), too->kept.id, too->kept.holds, too->given};
  clip->userData = data;
  return clip;
}

}  // namespace fx::anim
