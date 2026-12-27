#include "standard.h"

#include "../core/math.h"
#include "../props/quest.h"
#include "chores.h"
#include "living.h"
#include "pose.h"
#include "story.h"

namespace fx::anim {
namespace {

using props::BANNER;

/** Where it stands before whoever set it, and how high the fist is on it then (metres at 1.75 m). */
constexpr V3 HOLE{-0.15, 0, 0.53};
constexpr double PLANTED = BANNER.foot - BANNER.in, OTHER = 0.29;
constexpr auto S = STANDARD.set;
constexpr auto T = STANDARD.take;

/** The way the pole goes up, and the way the knuckles face. */
struct Pole { V3 up, fwd; };
/** The pole as it lies on the right shoulder: back over it. */
constexpr Pole LAID{{-0.1, 0.94, -0.33}, {0, 0.33, 0.94}};
/** The right fist with the pole at its shoulder, `k` how much; on the way to it or from it the hands are laid over that (`holds`). */
void shouldered(Pose& p, double k = 1) {
  p.arm(R, rest({.shrug = 4 * k}));
  p.reach(R, {.at = {0.19, -0.17, 0.225}, .space = "body", .point = "grip", .elbow = {0.9, -0.8, -0.6}, .mix = k});
}
/** Both hands on the pole where that is told in the world: `g` the right fist, `up` along it, `r` and `l` how much each has of it, `off` how far each has drawn back from it. */
void holds(Pose& p, const V3& g, const V3& up, double r, double l, double offR = 0, double offL = 0) {
  const double K = p.size;
  const V3 h{g[0] + up[0] * OTHER, g[1] + up[1] * OTHER, g[2] + up[2] * OTHER};
  p.reachOver(R, {.at = at(R, {g[0] - 0.07 * offR, g[1], g[2] - 0.12 * offR}, K), .space = "world", .point = "grip", .elbow = {0.9, -0.7, -0.4}, .mix = r});
  p.reachOver(L, {.at = at(L, {h[0] + 0.07 * offL, h[1], h[2] - 0.12 * offL}, K), .space = "world", .point = "grip", .elbow = {0.9, -0.8, -0.1}, .mix = l});
}
/** Borne at the shoulder, waiting: `b` the breath. */
void bears(Pose& p, double b = 0) {
  stand(p);
  p.spine(1 - 1.2 * b, 0, 2);
  p.head(-2 + 0.6 * b, 4, 0);
  shouldered(p);
  p.grip(R, {.up = LAID.up, .fwd = LAID.fwd}).fingers(R, 1);
}
Pole upright(double k, double lean = 0) { return {unit(mix3({0, 1, lean}, LAID.up, k)), unit(mix3({0, -lean, 1}, LAID.fwd, k))}; }
/** The left foot set out ahead and taken back; the weight goes onto the right one for both. */
void strides(Pose& p, double t, const V2& out, const V2& back, double heel) {
  const auto [o, ho] = stepped(t, out[0], out[1], 0.04);
  const auto [b, hb] = stepped(t, back[0], back[1], 0.04);
  const double over = pulse(t, out[0] - 0.12, out[0] + 0.06, out[1] - 0.1, out[1] + 0.1) + pulse(t, back[0] - 0.2, back[0], back[1] - 0.06, back[1] + 0.2);
  p.hipsOffset.x -= 0.1 * over;
  p.foot(L, {.x = 0.08, .y = ho + hb, .z = 0.05 + 0.27 * (o - b), .yaw = 12});
  p.foot(R, {.x = -0.08, .z = -0.06, .pitch = heel, .yaw = 20});
}

/** Down on the right knee, `t` of 0.8 s: the left foot a step ahead, the right one back, and the knee comes down beside it; the weapon's point goes down with it, and the head stays up. */
constexpr double DOWN = 0.8;
void kneels(Pose& p, double t, double b = 0) {
  static const Curve lows = curve({{0, -0.03}, {0.16, -0.05}, {0.4, -0.22}, {0.66, -0.5}, {0.72, -0.518}, {DOWN, -0.515}});
  const auto [l, hl] = stepped(t, 0.02, 0.24, 0.035);
  const auto [r, hr] = stepped(t, 0.24, 0.54, 0.05);
  const double k = smoothstep(0.16, 0.74, t), low = lows(t), arm = smoothstep(0.1, 0.7, t);
  p.hips(-0.03 * pulse(t, 0, 0.08, 0.18, 0.3) + 0.03 * pulse(t, 0.2, 0.3, 0.45, 0.6) - 0.01 * k, low - 0.003 * b, -0.2 * smoothstep(0.2, 0.7, t), 2 + 2 * k + 8 * pulse(t, 0.1, 0.35, 0.5, 0.8), 0, 0);
  p.spine(2 + 3 * k + 9 * pulse(t, 0.1, 0.4, 0.55, 0.8) - 1.6 * b, -4 * k, 0);
  p.head(-7 * k - 9 * pulse(t, 0.1, 0.4, 0.55, 0.8) + 0.7 * b, 4 * k, 0);
  p.arm(L, rest({.shrug = 1.5 * b, .wrist = V3{-35 * arm, 0, 0}}));
  p.reach(L, {.at = {0.1, 0.05, 0.33}, .space = "hips", .elbow = {0.9, -0.6, -0.2}, .mix = smoothstep(0.35, 0.76, t)});
  p.arm(R, rest({.shrug = 2 * arm + 1.5 * b}));
  p.reach(R, {.at = {0.19, -0.4, 0.05}, .space = "body", .point = "grip", .elbow = {0.6, -0.6, -1}, .mix = arm});
  p.grip(R, {.up = unit({-0.12, -0.44, 0.9}), .fwd = unit({0, -0.9, -0.44}), .mix = arm});
  p.fingers(L, lerp(0.45, 0.4, k)).fingers(R, 1);
  p.foot(L, {.x = lerp(0.075, 0.03, l), .y = hl, .z = 0.03 + 0.24 * l, .yaw = lerp(16, 6, l)});
  p.foot(R, {.x = lerp(-0.075, -0.03, r), .y = hr, .z = -0.02 - 0.83 * r, .pitch = 75 * smoothstep(0.24, 0.6, t), .yaw = lerp(18, 4, r)});
}

ClipDef shoulder() {
  const auto look = looks(6, {{1.2, 14, 0}, {3.2, -8, 2}, {5.0, 0, 0}});
  const auto weight = shifts(6, {{1.8, 0.4}, {4.4, -0.3}});
  return {.label = "Bear a banner on the shoulder", .group = "Act", .duration = 6, .loop = true,
    .fn = [=](Pose& p, double, double u) {
      bears(p, breath(u, 2) - breath(0, 2));
      shiftWith(p, weight(u));
      lookWith(p, look(u), 0.15, 0);
    }};
}
ClipDef sets() {
  // off the shoulder and up in both fists, down into the ground with the whole body over it, leant on until it stands; the hands
  // leave it one after the other, and the eyes go up to the cloth
  const Curve high = curve({{0, 1.0}, {0.45, 1.03}, {0.72, 1.12}, {0.8, 1.11}, {S.in, BANNER.foot - 0.06}, {1.12, BANNER.foot - 0.09}, {S.home, PLANTED}, {S.all, PLANTED}});
  const Curve sinks = curve({{0, -0.03}, {0.45, -0.03}, {0.74, -0.015}, {S.in, -0.2}, {S.home, -0.33}, {1.8, -0.31}, {2.45, -0.045}, {2.7, -0.03}, {S.all, -0.03}});
  const Curve leans = curve({{0, 0}, {0.45, 0.1}, {0.74, -0.3}, {S.in, 0.7}, {S.home, 1}, {1.8, 0.95}, {2.45, 0.08}, {S.all, 0}});
  return {.label = "Set a banner in the ground", .group = "Act", .duration = S.all, .loop = false, .sized = true,
    .fn = [=](Pose& p, double t) {
      const double lay = 1 - smoothstep(0.02, 0.5, t), r = smoothstep(0.02, 0.4, t), offR = smoothstep(S.right, S.right + 0.4, t), offL = smoothstep(S.left, S.left + 0.4, t), k = leans(t), low = max(0.0, k), eyes = pulse(t, 2.05, 2.55, 2.75, 3.0);
      const Pole pole = upright(lay);
      V3 g = mix3({HOLE[0], 0, HOLE[2]}, {-0.235, 0, 0.27}, lay);
      // (up before the breast and no higher than whoever does it reaches, and out ahead on the way down)
      const double raise = pulse(t, 0.2, 0.7, 0.8, S.in);
      g[1] = high(t) - 0.5 * raise * max(0.0, 1 - p.size), g[2] -= 0.13 * raise;
      bears(p);
      p.hips(0, sinks(t), 0.09 * low - 0.07 * pulse(t, 0.02, 0.2, 0.32, 0.5) + 0.1 * pulse(t, 0.4, 0.68, 0.8, 1), 2 + 26 * k, 0, 0);
      p.spine(lerp(1, 2, 1 - lay) + 25 * k, 0, 2 * lay + 7 * low);
      p.head(-2 * lay - 6 * low - 16 * eyes, 4 * lay + 10 * low, 5 * low);
      strides(p, t, {0.12, 0.42}, {2.08, 2.42}, 22 * low);
      p.grip(R, {.up = pole.up, .fwd = pole.fwd, .mix = 1 - smoothstep(S.right, S.right + 0.08, t)}).grip(L, {.up = pole.up, .fwd = V3{-0.45, 0, 0.9}, .mix = smoothstep(0.1, 0.4, t) * (1 - smoothstep(0, 0.2, offL))});
      // (once it has let go the arm is a hanging one again, not the one that bears)
      if (t > S.right) p.arm(R, REST), p.reach(R, {.at = {0.19, -0.2, 0.235}, .space = "body", .mix = 0});
      holds(p, g, pole.up, r * (1 - offR), smoothstep(0.12, 0.45, t) * (1 - offL), offR, offL);
      p.fingers(R, lerp(1, 0.45, smoothstep(S.right - 0.04, S.right + 0.14, t))).fingers(L, lerp(lerp(0.45, 1, smoothstep(0.34, 0.46, t)), 0.45, smoothstep(S.left - 0.04, S.left + 0.14, t)));
    }, .body = 0};
}
ClipDef takes() {
  // both hands to the pole, a pull that rocks it loose, out of the ground with the legs, and over to the shoulder
  const Curve high = curve({{0, PLANTED}, {0.74, PLANTED}, {0.92, PLANTED + 0.05}, {T.out, BANNER.foot + 0.02}, {1.4, 0.98}, {1.7, 1.05}, {T.laid, 1.0}, {T.all, 1.0}});
  const Curve sinks = curve({{0, -0.03}, {0.5, -0.29}, {0.74, -0.33}, {0.92, -0.28}, {T.out, -0.17}, {1.42, -0.03}, {T.laid, -0.04}, {2.2, -0.03}, {T.all, -0.03}});
  const Curve leans = curve({{0, 0}, {0.5, 0.95}, {0.74, 1}, {0.92, 0.78}, {T.out, 0.4}, {1.42, -0.12}, {T.laid, 0.05}, {2.2, 0}, {T.all, 0}});
  return {.label = "Take up a banner", .group = "Act", .duration = T.all, .loop = false, .sized = true,
    .fn = [=](Pose& p, double t) {
      const double lay = smoothstep(1.4, T.laid, t), k = leans(t), low = max(0.0, k), rock = 0.05 * sin((clamp((t - 0.62) / 0.5, 0, 1)) * 2 * PI), own = smoothstep(1.7, T.laid + 0.1, t);
      const Pole pole = upright(lay, rock);
      V3 g = mix3({HOLE[0], 0, HOLE[2]}, {-0.235, 0, 0.27}, smoothstep(T.out, T.laid, t));
      const double raise = pulse(t, T.out, 1.36, 1.5, T.laid);
      g[1] = high(t) - 0.5 * raise * max(0.0, 1 - p.size), g[2] -= 0.1 * raise;
      bears(p);
      p.hips(0, sinks(t), 0.09 * low + 0.04 * pulse(t, 1.0, 1.15, 1.2, 1.4), 2 + 26 * k, 0, 0);
      p.spine(lerp(2, 1, lay) + 25 * k, 0, 2 * lay + 7 * low);
      p.head(-2 * lay - 6 * low, 4 * lay + 10 * low, 5 * low);
      strides(p, t, {0.06, 0.36}, {1.42, 1.74}, 22 * low);
      const double onR = smoothstep(0.12, T.right, t), onL = smoothstep(0.04, T.left, t), offL = smoothstep(1.66, T.laid + 0.05, t);
      shouldered(p, own);
      p.grip(R, {.up = pole.up, .fwd = pole.fwd, .mix = smoothstep(0.3, T.right, t)}).grip(L, {.up = pole.up, .fwd = V3{-0.45, 0, 0.9}, .mix = smoothstep(0.16, T.left, t) * (1 - smoothstep(0, 0.2, offL))});
      holds(p, g, pole.up, onR * (1 - own), onL * (1 - offL), 1 - onR, max(1 - onL, offL));
      p.fingers(R, lerp(0.35, 1, smoothstep(T.right - 0.08, T.right + 0.04, t))).fingers(L, lerp(lerp(0.35, 1, smoothstep(T.left - 0.08, T.left + 0.04, t)), 0.45, smoothstep(1.64, 1.8, t)));
    }, .body = 0};
}

}  // namespace

const Named<ClipDef>& STANDARDS() {
  static const Named<ClipDef> defs{
    {"BannerShoulder", shoulder()},
    {"BannerSet", sets()},
    {"BannerTake", takes()},
    {"KneelArmedReady", {.label = "Kneel with a weapon in hand: down", .group = "Fight", .duration = DOWN, .loop = false, .holds = true, .fn = [](Pose& p, double t) { kneels(p, t); }, .body = 0}},
    {"KneelArmedHold", {.label = "Kneel with a weapon in hand", .group = "Fight", .duration = 6, .loop = true, .fn = [look = looks(6, {{1.6, 8, 2}, {3.6, -7, 0}, {5.2, 0, 0}})](Pose& p, double, double u) { kneels(p, DOWN, breath(u, 2) - breath(0, 2)), lookWith(p, look(u), 0.15, 0); }, .body = 0}},
    {"KneelArmedEnd", {.label = "Kneel with a weapon in hand: up", .group = "Fight", .duration = DOWN, .loop = false, .fn = [](Pose& p, double t) { kneels(p, DOWN - t); }, .body = 0}},
  };
  return defs;
}
const Named<List<ClipMark>>& STANDARD_MARKS() {
  static const Named<List<ClipMark>> all{
    {"BannerSet", {{0.42, "step", LeftFoot}, {0.45, "reach", LeftHand}, {S.in, "strike", RightHand}, {S.right, "release", RightHand}, {S.left, "release", LeftHand}, {2.42, "step", LeftFoot}}},
    {"BannerTake", {{0.36, "step", LeftFoot}, {T.left, "reach", LeftHand}, {T.right, "reach", RightHand}, {1.7, "release", LeftHand}, {1.74, "step", LeftFoot}}},
    {"KneelArmedReady", {{0.24, "step", LeftFoot}, {0.54, "step", RightFoot}}},
    {"KneelArmedEnd", {{0.56, "step", RightFoot}, {0.78, "step", LeftFoot}}},
  };
  return all;
}
const Named<List<ClipPlace>>& STANDARD_PLACES() {
  static const ClipPlace stood{.thing = "ground: the banner stands here, 20 cm of its pole in it, where the fist has it 0.5 m up, its cloth to whoever goes on past it", .at = {HOLE[0], PLANTED, HOLE[2]}, .prop = "banner", .up = V3{0, 1, 0}, .fwd = V3{0, 0, 1}};
  static const Named<List<ClipPlace>> all{{"BannerSet", {stood}}, {"BannerTake", {stood}}};
  return all;
}

}  // namespace fx::anim
