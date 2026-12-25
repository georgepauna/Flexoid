#include "arts.h"

#include "../core/math.h"
#include "../props/arts.h"
#include "../props/gadget.h"
#include "../props/learn.h"
#include "chores.h"
#include "living.h"
#include "rites.h"
#include "story.h"

/**
 * Play, learning and service: a ball served, a club swung and a bar pressed overhead; the trumpet and the pan pipes at the
 * lips, a game controller in both hands; the microscope, the blackboard, a drop let fall into a glass; a stretcher borne by
 * two, a placard over a crowd, a flag driven into new ground. Each is posed to its thing (`props/arts.cpp`,
 * `props/learn.cpp`, `props/gadget.cpp`).
 */
namespace fx::anim {

double arts::tall(const Pose& p) { return clamp((p.size - 0.963) / 0.11, -2.4, 1.6); }
V3 arts::add(const V3& a, const V3& b, double k) { return {a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k}; }
V3 arts::across(const V3& a, const V3& b) { return {a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]}; }
Fn<V3(double t)> arts::path(const List<Stop>& stops) {
  std::array<List<V2>, 3> keys;
  for (const Stop& s : stops)
    for (int k = 0; k < 3; k++) keys[k].push_back({s.t, s.at[k]});
  const Curve x = curve(keys[0]), y = curve(keys[1]), z = curve(keys[2]);
  return [=](double t) -> V3 { return {x(t), y(t), z(t)}; };
}

V3 headed(const V3& v, double bent, double turned) {
  const double b = bent * DEG, y = turned * DEG, x = v[0] * cos(y) - v[2] * sin(y), z = v[0] * sin(y) + v[2] * cos(y);
  return {x, v[1] * cos(b) + z * sin(b), z * cos(b) - v[1] * sin(b)};
}

namespace {

using arts::across;
using arts::add;
using arts::path;
using arts::tall;
using props::BARBELL;
using props::BLACKBOARD;
using props::CONTROLLER;
using props::GOLFCLUB;
using props::MICROSCOPE;
using props::PANPIPES;
using props::PLACARD;
using props::PLANTFLAG;
using props::STRETCHER;
using props::TRUMPET;

/** Which foot has the weight while the other steps: `{from, to, 1 the left or -1 the right}`. */
double borne(double t, const List<V3>& steps) {
  double s = 0;
  for (const auto& [a, b, on] : steps) s += on * pulse(t, a - 0.16, a, b, b + 0.14);
  return s;
}

/** The ball on the ground before whoever swings at it, metres. */
constexpr V3 TEE = {0.03, 0.022, 0.8};
/** The table's microscope, the board on its legs, the flag's hole. */
constexpr V3 SCOPE = {-0.038, 0.9, 0.6}, BOARD = {-0.2, 0, 0.66}, HOLE = {-0.02, 0, 0.42};
/** How high the handles of a stretcher are borne, metres. */
constexpr double BORNE = 0.75;

/** What the right thumb does with its stick. */
double thumbed(double u) { return sin(u * TAU * 5) * (0.4 + 0.6 * max(0, sin(u * TAU + 0.6))); }
/** The thumb on the plunger of the pipette. */
double pressed(double t) {
  double k = 0;
  for (double d : ARTS.Drip.drops) k = max(k, pulse(t, d - 0.2, d, d + 0.16, d + 0.5));
  return k;
}

/** The clips of play and of music. */
void play(Named<ClipDef>& d) {
  d["Serve"] = {.label = "Serve a ball", .group = "Act", .duration = 3.2, .loop = false,
    .fn = [] {
      // side on to the court: the ball sent straight up off the left hand while the racket goes down, back and up behind the
      // head; the knees give, the back arches, and everything goes up at the ball, the arm last; then down across the body
      constexpr double toss = ARTS.Serve.toss, hit = ARTS.Serve.hit;
      const auto right = path({{0, {-0.12, 1.06, 0.3}}, {0.3, {-0.12, 1.03, 0.3}}, {0.62, {-0.38, 0.84, 0}}, {1.04, {-0.42, 1.42, -0.2}}, {1.34, {-0.32, 1.6, -0.18}}, {1.5, {-0.27, 1.72, -0.08}}, {hit, {-0.16, 2.06, 0.26}}, {1.83, {0, 1.7, 0.52}}, {2.05, {0.16, 1.24, 0.48}}, {2.3, {0.27, 0.95, 0.28}}, {2.55, {0.26, 0.94, 0.28}}, {3, {-0.12, 1.06, 0.3}}, {3.2, {-0.12, 1.06, 0.3}}});
      const auto left = path({{0, {0.05, 1.12, 0.38}}, {0.3, {0.05, 1.08, 0.38}}, {0.52, {0.08, 0.93, 0.4}}, {0.76, {0.12, 1.3, 0.48}}, {toss, {0.12, 1.74, 0.42}}, {1.12, {0.11, 1.94, 0.34}}, {1.34, {0.11, 1.92, 0.34}}, {1.6, {0.1, 1.32, 0.3}}, {1.85, {0.12, 1.1, 0.24}}, {2.4, {0.12, 1.08, 0.24}}, {3, {0.05, 1.12, 0.38}}, {3.2, {0.05, 1.12, 0.38}}});
      const auto racket = path({{0, {0.3, 0.45, 0.84}}, {0.3, {0.3, 0.4, 0.84}}, {0.62, {-0.35, -0.62, -0.7}}, {1.02, {0.02, 0.97, -0.22}}, {1.24, {0.2, 0.6, -0.78}}, {1.45, {0.12, -0.72, -0.68}}, {1.545, {-0.5, 0.1, -0.85}}, {hit, {0.02, 0.98, 0.2}}, {1.81, {0.2, 0.42, 0.88}}, {2.04, {0.42, -0.45, 0.78}}, {2.3, {0.6, -0.7, -0.38}}, {2.55, {0.6, -0.68, -0.4}}, {2.75, {0.5, -0.1, 0.85}}, {3.05, {0.3, 0.45, 0.84}}, {3.2, {0.3, 0.45, 0.84}}});
      const Curve turn = curve({{0, -34}, {0.3, -36}, {1.05, -66}, {1.36, -62}, {hit, -8}, {1.95, 16}, {2.45, 14}, {3.1, -34}, {3.2, -34}});
      const Curve wind = curve({{0, -6}, {0.4, -8}, {1.1, -24}, {1.42, -26}, {hit, 6}, {1.95, 24}, {2.45, 20}, {3.1, -6}, {3.2, -6}});
      const Curve up = curve({{0, -0.05}, {0.45, -0.06}, {1.12, -0.13}, {1.34, -0.12}, {hit, 0.012}, {1.8, -0.06}, {2.1, -0.09}, {2.5, -0.07}, {3.2, -0.05}});
      const Curve ahead = curve({{0, 0}, {1.05, -0.05}, {hit, 0.07}, {2, 0.1}, {2.45, 0.09}, {3.1, 0}});
      const Curve arch = curve({{0, 4}, {0.5, 6}, {1.14, -13}, {1.4, -14}, {hit, 5}, {1.95, 30}, {2.4, 26}, {3.1, 4}, {3.2, 4}});
      return [=](Pose& p, double t) {
        const double y = turn(t), w = wind(t), a = arch(t), follow = smoothstep(hit - 0.1, 1.95, t) * (1 - smoothstep(2.5, 3.1, t)), sky = pulse(t, 0.7, 1.05, hit - 0.05, 1.85);
        p.hips(-0.01, up(t), ahead(t), 0.35 * a, y, 0);
        p.spine(0.65 * a, w, -8 * pulse(t, 0.9, 1.2, 1.45, 1.8));
        p.head(4 - 26 * sky + 4 * follow, clamp(-(y + w) * 0.8, -62, 62), 0);
        p.arm(R, rest({.shrug = 3 + 9 * pulse(t, 1.3, hit, hit + 0.04, 1.9)})).arm(L, rest({.shrug = 2 + 8 * pulse(t, 0.75, 1.1, 1.3, 1.6)}));
        p.reach(R, {.at = at(R, right(t)), .space = "world", .point = "grip", .elbow = mix3({0.8, -0.9, -0.3}, {0.9, 0.5, -0.4}, pulse(t, 0.8, 1.15, 1.4, 1.75))});
        const V3 r = unit(racket(t));
        p.grip(R, {.up = r, .fwd = unit(across({1, 0, 0}, r))});
        p.reach(L, {.at = at(L, left(t)), .space = "world", .point = "grip", .elbow = {0.7, -1, -0.1}, .roll = 78});
        p.fingers(R, 0.95).fingers(L, lerp(0.5, 0.12, pulse(t, toss - 0.05, toss + 0.05, 1.7, 2.6)));
        const double heel = pulse(t, 1.2, hit, 2.3, 2.9);
        p.foot(L, {.x = 0.05, .z = 0.2, .pitch = 8 * pulse(t, 1.3, hit, hit + 0.1, 1.9), .yaw = lerp(-46, -22, heel)});
        p.foot(R, {.x = -0.05, .z = -0.2 + 0.03 * heel, .pitch = 42 * heel, .yaw = lerp(74, 26, heel)});
      };
    }()};

  d["Swing"] = {.label = "Swing a club at a ball", .group = "Act", .duration = 3.6, .loop = false,
    .fn = [] {
      // the hands go round the breastbone in one slanting ring, the club round them: away low, up over the right shoulder with
      // the back turned to the mark, a moment there, and down and through; the hips lead, the head stays over the ball until
      // it is gone, and then looks after it with the club behind the neck
      constexpr double hit = ARTS.Swing.hit;
      // how far round the hands are and how far the club is cocked past them, degrees back from the ball
      const Curve round = curve({{0, 0}, {0.4, 0}, {1.16, 104}, {1.36, 110}, {1.5, 62}, {hit, -3}, {1.78, -66}, {2.12, -122}, {2.75, -124}, {3.5, 0}, {3.6, 0}});
      const Curve cocked = curve({{0, 0}, {0.4, 0}, {0.75, 34}, {1.18, 90}, {1.38, 100}, {1.52, 72}, {hit, 0}, {1.74, -14}, {2.1, -92}, {2.75, -96}, {3.4, 0}, {3.6, 0}});
      const Curve hipTurn = curve({{0, 0}, {0.45, 0}, {1.2, -38}, {1.36, -34}, {hit, 28}, {2.1, 74}, {2.75, 72}, {3.5, 0}, {3.6, 0}});
      const Curve chest = curve({{0, 0}, {0.4, 0}, {1.2, -46}, {1.38, -48}, {hit, -14}, {2.12, 28}, {2.75, 26}, {3.5, 0}, {3.6, 0}});
      const Curve side = curve({{0, 0}, {1.1, -0.045}, {1.36, -0.02}, {hit, 0.045}, {2.1, 0.1}, {2.75, 0.1}, {3.5, 0}, {3.6, 0}});
      const Curve after = curve({{0, 0}, {hit + 0.06, 0}, {2.1, 1}, {2.85, 1}, {3.45, 0}, {3.6, 0}});
      return [=](Pose& p, double t) {
        const double K = p.size, h = round(t) * (TAU / 360), c = h + cocked(t) * (TAU / 360), f = clamp(after(t), 0, 1), big = tall(p), waggle = pulse(t, 0.05, 0.16, 0.22, 0.36);
        const double y = hipTurn(t), w = chest(t);
        p.hips(side(t), -0.055 - 0.02 * max(0, big), -0.07 + 0.05 * f, 21 + 3 * big - 13 * f, y, 0);
        p.spine(15 + 3 * big - 13 * f, w, 0);
        p.head(9 - 5 * f, lerp(clamp(-(y + w) * 0.86, -72, 72), -16, f), 0);
        p.arm(R, rest({.shrug = 3})).arm(L, rest({.shrug = 3}));
        // the ring: its middle at the breastbone, its lowest place as far from the ball as the club is long
        const V3 mid = {TEE[0], 1.385 * K, 0.15 * K}, down = add(TEE, mid, -1), dir = unit(down);
        const double far = hypot(down[0], down[1], down[2]) - GOLFCLUB, r = far * (1 - 0.24 * smoothstep(0, 1.6, abs(h)));
        const V3 hands = {mid[0] - r * sin(h), mid[1] + r * cos(h) * dir[1] + 0.02 * waggle, mid[2] + r * cos(h) * dir[2]};
        const V3 club = unit({-sin(c), cos(c) * dir[1], cos(c) * dir[2]}), face = {cos(c), sin(c) * dir[1], sin(c) * dir[2]};
        p.reach(R, {.at = at(R, hands, K), .space = "world", .point = "grip", .elbow = mix3({0.35, -1, 0}, {0.9, -0.8, -0.3}, smoothstep(0.4, 1.6, h))});
        p.reach(L, {.at = at(L, add(hands, club, -0.093), K), .space = "world", .point = "grip", .elbow = mix3({0.35, -1, 0}, {0.9, -0.8, -0.3}, smoothstep(0.4, 1.6, -h))});
        p.grip(R, {.up = club, .fwd = face}).grip(L, {.up = club, .fwd = face});
        p.fingers(both, 0.95);
        const double go = smoothstep(hit - 0.22, 2, t) * (1 - smoothstep(2.8, 3.4, t));
        p.foot(L, {.x = 0.13, .z = 0.02, .pitch = 14 * pulse(t, 0.7, 1.15, 1.3, 1.5), .yaw = 16});
        p.foot(R, {.x = -0.13 + 0.035 * go, .z = 0.02, .pitch = 58 * go, .yaw = lerp(10, -42, go)});
      };
    }()};

  d["PressBar"] = {.label = "Press a bar overhead", .group = "Act", .duration = 4, .loop = true,
    .fn = [] {
      // the bar on the shoulders: a breath held, a dip, and up past the face, which gets out of its way and comes forward again
      // under it; a moment with the arms locked, and down on a long breath to the shoulders, where the knees take it
      const Curve lift = curve({{0, 0}, {0.42, 0}, {0.62, -0.04}, {0.86, 0.3}, {1.35, 0.98}, {1.5, 1}, {2.25, 1}, {2.9, 0.42}, {3.35, 0.0}, {3.5, -0.03}, {4, 0}});
      const Curve dip = curve({{0, 0}, {0.38, 0}, {0.6, 1}, {0.8, -0.1}, {1, 0}, {3.2, 0}, {3.42, 0.8}, {3.75, 0}, {4, 0}});
      return [=](Pose& p, double t, double u) {
        const double k = lift(t), low = dip(t), K = p.size, past = max(0, 1 - abs(k - 0.36) / 0.36), shake = k > 0.6 ? 0.0035 * sin(t * 41) * pulse(t, 1.0, 1.2, 1.7, 2.1) : 0;
        p.hips(0, -0.035 - 0.05 * low, -0.01, -3 * (1 - k), 0, 0);
        p.spine(-5 + 5 * k - 4 * past + 1.5 * breath(u, 1) * (1 - k), 0, 0);
        p.head(-9 * past - 2 + 4 * k, 0, 0);
        for (Hand side : {L, R}) {
          const double s = side == L ? 1 : -1;
          p.arm(side, rest({.shrug = 4 + 11 * clamp(k, 0, 1)}));
          p.reach(side, {.at = at(side, {(s * BARBELL.apart) / 2, (lerp(1.4, 2.04, k) - 0.05 * low + shake) * K, (lerp(0.2, 0.03, clamp(k, 0, 1)) + 0.055 * past) * K}, K), .space = "world", .point = "grip", .elbow = mix3({0.35, -1, 0.35}, {0.9, -0.6, 0.1}, clamp(k, 0, 1))});
          p.grip(side, {.up = {-s, 0, 0}, .fwd = {0, 1, 0.1 - 0.2 * k}});
        }
        p.fingers(both, 1);
        p.foot(L, {.x = 0.1, .z = 0.01, .yaw = 20});
        p.foot(R, {.x = -0.1, .z = 0.01, .yaw = 20});
      };
    }()};

  d["PlayTrumpet"] = {.label = "Play a trumpet", .group = "Act", .duration = 4, .loop = true,
    .fn = [] {
      // the trumpet level before the lips, the left hand round its bow and the right at its valves: the chest fills, the long
      // note goes up with the back, and the short ones after it come out of the shoulders
      const Curve blow = curve({{0, 0}, {0.06, 0.2}, {0.13, 1}, {0.4, 0.9}, {0.46, 0.35}, {0.5, 0.8}, {0.55, 0.35}, {0.59, 0.85}, {0.64, 0.4}, {0.68, 1}, {0.84, 0.9}, {0.92, 0.1}, {1, 0}}, true);
      return [=](Pose& p, double, double u) {
        const double k = blow(u), after = blow(u - 0.03), s = sin(u * TAU), K = p.size;
        stand(p);
        weigh(p, 0.3 * s);
        p.hips(0.006 * s, -0.022 - 0.008 * (1 - k), 0.012 * after, -2 * after, 3 * s, 0);
        p.spine(-1 - 6 * after, 3 * s, 0);
        p.head(1 - 5 * after, 0, 0);
        // level, and a little up on the long notes: from the lips along the lead pipe to the valves
        const double tip = -0.1 + 0.2 * after, my = TRUMPET.mouth[1], mz = TRUMPET.mouth[2];
        const V3 ahead = unit({0.02, tip, 1}), up = unit({0, 1, -tip}), left = across(up, ahead);
        const V3 grip = add(add({0, 0, 0}, up, -my / K), ahead, (0.004 - mz) / K), other = add(add(add(grip, left, TRUMPET.other[0] / K), up, TRUMPET.other[1] / K), ahead, TRUMPET.other[2] / K);
        p.arm(R, rest({.shrug = 4 + 3 * after})).arm(L, rest({.shrug = 4 + 3 * after}));
        p.reach(R, {.at = at(R, headed(grip, -13 * after, 6 * s)), .space = "mouth", .point = "grip", .elbow = {1, -0.75, 0.1}});
        p.grip(R, {.up = up, .fwd = ahead, .lead = "fwd"});
        p.reach(L, {.at = at(L, headed(other, -13 * after, 6 * s)), .space = "mouth", .point = "grip", .elbow = {0.9, -0.85, 0.1}});
        p.grip(L, {.up = up, .fwd = ahead, .lead = "fwd"});
        const auto tap = [&](double n, double o) { return 0.07 * max(0, sin(u * TAU * n + o)); };
        p.fingers(L, 0.92).fingers(R, 0.8 + tap(8, 0), 0.7 + tap(6, 1.2));
      };
    }()};

  d["PlayPanpipes"] = {.label = "Play pan pipes", .group = "Act", .duration = 4, .loop = true,
    .fn = [] {
      // the raft of reeds is slid along the lips, to the short ones and back to the long; the head meets it a little, the body
      // sways after the tune
      // where along the pipes the lips are, in shares of their length from the longest reed
      const Curve tune = curve({{0, 0.42}, {0.1, 0.42}, {0.14, 0.62}, {0.24, 0.62}, {0.28, 0.8}, {0.4, 0.8}, {0.46, 0.55}, {0.55, 0.55}, {0.6, 0.28}, {0.7, 0.28}, {0.74, 0.16}, {0.86, 0.16}, {0.93, 0.42}, {1, 0.42}});
      return [=](Pose& p, double, double u) {
        const double s = sin(u * TAU), f = tune(u), after = tune(u - 0.02), K = p.size, along = clamp(f, 0.06, 0.94) * 2 * PANPIPES.half;
        stand(p);
        weigh(p, 0.28 * s);
        p.hips(0.008 * s, -0.02 - 0.004 * cos(u * TAU * 2), 0, 1, 2 * s, 1.2 * s);
        p.spine(3, 0, 1.6 * s);
        const double nod = 5 + 2 * sin(u * TAU * 2), look = 9 * (after - 0.45);
        p.head(nod, look, -2.8 * s);
        const V3 up = unit({0, 0.95, -0.3}), out = across(up, {1, 0, 0});
        const V3 grip = add(add(add({0, 0, 0}, up, -(PANPIPES.mouth[1] + 0.003) / K), out, -(PANPIPES.mouth[0] + 0.004) / K), {1, 0, 0}, -along / K);
        p.arm(R, rest({.shrug = 3})).arm(L, rest({.shrug = 3}));
        p.reach(R, {.at = at(R, headed(grip, 4 + nod, 2 * s + look)), .space = "mouth", .point = "grip", .elbow = {1, -0.95, 0}});
        p.grip(R, {.up = up, .fwd = {1, 0, 0}});
        p.reach(L, {.at = at(L, headed(add(grip, {1, 0, 0}, (2 * PANPIPES.half) / K), 4 + nod, 2 * s + look)), .space = "mouth", .point = "grip", .elbow = {1, -0.95, 0}});
        p.grip(L, {.up = up, .fwd = {-1, 0, 0}});
        p.fingers(both, 0.2, 0.16, 0.45);
      };
    }()};

  d["Game"] = {.label = "Play with a controller", .group = "Act", .duration = 6, .loop = true,
    .fn = [] {
      // the controller in both hands before the belly, the thumbs never still; the body goes with what is steered: a lean into
      // the bend, a start back, forward again; the eyes on the screen ahead, and once down to the hands
      const Curve lean = curve({{0, 0}, {0.12, 0.8}, {0.26, 0.9}, {0.36, -0.6}, {0.5, -0.9}, {0.6, 0}, {0.68, 0.1}, {0.8, 0.5}, {0.92, 0}, {1, 0}}, true);
      const Curve start = curve({{0, 0}, {0.6, 0}, {0.635, 1}, {0.72, 0.6}, {0.86, 0}, {1, 0}}, true);
      const auto eyes = looks(6, {{0, 0, 1}, {1.5, 6, 0}, {2.5, -5, 0}, {4.7, 0, -20}, {5.3, 0, 1}});
      return [=](Pose& p, double, double u) {
        const double l = lean(u), j = start(u), after = lean(u - 0.02), K = p.size, b = breath(u, 2);
        stand(p);
        weigh(p, 0.35 * l);
        p.hips(-0.012 * l, -0.03 - 0.012 * j, -0.01 * j, 2 - 2 * j, 0, 0);
        p.spine(6 - 7 * j + 0.5 * b, -3 * l, 5 * l);
        p.head(3, 2 * l, 3 * after);
        const V3 up = unit({0.16 * after, 0.86, -0.5}), left = unit(across(up, unit({0, 0.5, 0.86}))), ahead = across(left, up);
        const V3 mid = {-0.035 * after, 1.05 + 0.03 * j, 0.33 - 0.02 * j};
        for (Hand side : {L, R}) {
          const double s = side == L ? 1 : -1;
          p.arm(side, rest({.shrug = 2 + 5 * j}));
          p.reach(side, {.at = at(side, add(mid, left, (s * CONTROLLER.apart) / 2 / K)), .space = "world", .point = "grip", .elbow = {0.65, -1, -0.3}});
          // (the thumb inwards over the top, the fingers under the horn)
          p.grip(side, {.up = up, .fwd = unit(add(ahead, left, -s * 0.28)), .lead = "fwd"});
        }
        p.fingers(R, 0.72, 0.5, 0.42 + 0.16 * thumbed(u)).fingers(L, 0.72, 0.5, 0.42 + 0.16 * sin(u * TAU * 7 + 1));
        lookWith(p, eyes(u), 0.05, 0);
      };
    }()};
}

/** The clips of learning and of service. */
void service(Named<ClipDef>& d) {
  d["Drip"] = {.label = "Let a drop fall into a glass", .group = "Work", .duration = 3.2, .loop = true,
    .fn = [](Pose& p, double t, double u) {
      // the glass held up in the left hand, the pipette straight over it in the right: brought down to its mouth, the thumb on
      // the plunger, a drop, lifted off; the eyes at the level of the glass, the breath held for it
      constexpr double a = ARTS.Drip.drops[0], b = ARTS.Drip.drops[1];
      const double k = max(pulse(t, a - 0.6, a - 0.25, a + 0.2, a + 0.55), pulse(t, b - 0.6, b - 0.25, b + 0.2, b + 0.55)), K = p.size, br = breath(u, 1) * (1 - k), swirl = pulse(t, a + 0.45, a + 0.65, b - 0.75, b - 0.55) + pulse(t, b + 0.4, b + 0.55, 3.05, 3.2);
      stand(p);
      weigh(p, 0.25);
      p.hips(0.012, -0.022, 0, 2, 0, 0);
      p.spine(5 + 1.5 * k + 0.6 * br, 2, 0);
      p.head(10 + 2 * k, 3, 2.5 * k);
      const V3 glass = {0.035 * K + 0.006 * swirl * sin(t * 15), 1.2 * K + 0.002 * br, 0.34 * K + 0.006 * swirl * cos(t * 15)};
      p.arm(L, rest({.shrug = 2})).arm(R, rest({.shrug = 5}));
      p.reach(L, {.at = at(L, glass, K), .space = "world", .point = "grip", .elbow = {0.6, -1, -0.1}});
      p.grip(L, {.up = {0.04 * swirl * sin(t * 15), 1, 0}, .fwd = {-0.55, 0, 0.84}});
      p.reach(R, {.at = at(R, {glass[0] - 0.045 * (1 - k), 1.2 * K + 0.079 + 0.19 + 0.045 * (1 - k), glass[2]}, K), .space = "world", .point = "grip", .elbow = {1, -0.35, -0.1}});
      p.grip(R, {.up = {0.06, 1, -0.04}, .fwd = {0.5, 0, 0.87}});
      p.fingers(L, 0.9).fingers(R, 0.86, 0.8, 0.5 + 0.3 * pressed(t));
    }};

  d["Peer"] = {.label = "Look into a microscope", .group = "Work", .duration = 8, .loop = true,
    .fn = [] {
      // bent to the eyepiece, the right hand on the wheel, the left on the table: turned a little one way, too far, back; long
      // quiet; then up from it with the face still full of what was there, and down to see whether it is there still
      const Curve off = curve({{0, 0}, {4.9, 0}, {5.7, 1}, {7, 1}, {7.8, 0}, {8, 0}});
      const auto eyes = looks(8, {{0, 0, 0}, {5.4, 14, 4}, {6.5, 5, 0}, {7.1, 0, 0}});
      const Curve lean = curve({{-2, 0.42}, {-1, 0.42}, {-0.75, 0.57}, {0, 0.94}, {0.5, 1.14}, {1, 1.31}, {1.5, 1.47}}), nearer = curve({{-2, 0.24}, {-1.25, 0.197}, {-1, 0.184}, {-0.75, 0.132}, {0, 0.027}, {0.5, -0.015}, {1, -0.044}, {1.5, -0.063}});
      const Curve rise = curve({{-2, 0.11}, {-1.5, 0.105}, {-1.25, 0.057}, {-1, 0}, {1.5, 0}});
      const Curve focus = curve({{0, 0}, {0.9, 1}, {1.5, 1}, {2.2, 0.35}, {2.7, 0.5}, {8, 0}});
      return [=](Pose& p, double t, double u) {
        const double w = clamp(off(t), 0, 1), k = 1 - w, K = p.size, big = tall(p), dy = tableAt(p.work()), b = breath(u, 2), high = big - dy / 0.17;
        stand(p);
        // (how far each height has to bend to it, how near it stands, and how far up on its toes a small one goes: measured)
        const double l = lean(high), near = nearer(high), toes = rise(high) * k;
        p.hips(0, -0.025 - 0.02 * l * k + toes, near - 0.1 * l * k, 6 + 18 * l * k, 0, 0);
        p.spine(3 + 25 * l * k + 0.5 * b, 0, 0);
        p.head(4 + 2 * k, 0, 0);
        const V3 wheel = add(add(SCOPE, {0, dy, 0}), {MICROSCOPE.wheel[0] - 0.012, MICROSCOPE.wheel[1], MICROSCOPE.wheel[2]});
        const double turn = focus(t);
        p.arm(R, rest({.shrug = 3 * k})).arm(L, rest({.shrug = 4 * k}));
        p.reach(R, {.at = at(R, add(wheel, {0, 0.008 * sin(turn * 3), 0.01 * (turn - 0.5)}), K), .space = "world", .point = "pinch", .along = {-0.75, -0.18, 0.62}, .elbow = {0.9, -0.8, -0.3}, .roll = 8 + 26 * (turn - 0.5)});
        p.reach(L, {.at = at(L, {0.24 * min(1, K), SCOPE[1] + dy + 0.022, SCOPE[2] - 0.2}, K), .space = "world", .point = "grip", .along = {-0.12, -0.1, 1}, .elbow = {0.9, 0.1, -0.7}, .roll = -84});
        p.fingers(R, 0.6, 0.5, 0.5).fingers(L, 0.1, 0.06, 0.1);
        p.foot(L, {.x = 0.075, .z = near + 0.03, .pitch = 230 * toes, .yaw = 12});
        p.foot(R, {.x = -0.075, .z = near - 0.04, .pitch = 230 * toes, .yaw = 14});
        lookWith(p, eyes(u), 0.2, 0);
      };
    }()};

  d["ChalkUp"] = {.label = "Write on a blackboard", .group = "Work", .duration = 7.9, .loop = false,
    .fn = [] {
      // three words, joined hand, along a line at the height of the eyes: the hand lifted between them, a step to the right for
      // the last; a full stop, then half round to whoever is taught, the chalk still up
      constexpr double dot = ARTS.Chalk.dot;
      const auto X = [](int i, double f) { return BOARD[0] - (BLACKBOARD.words[i][0] - BLACKBOARD.words[i][1] / 2 + f * BLACKBOARD.words[i][1]); };
      List<V2> line{{0, X(0, 0)}, {ARTS.Chalk.words[0][0], X(0, 0)}};
      for (int i = 0; i < 3; i++) {
        const auto [a, b] = ARTS.Chalk.words[i];
        line.push_back({a + 0.02, X(i, 0)}), line.push_back({b, X(i, 1)});
      }
      line.push_back({dot, X(2, 1) - 0.016}), line.push_back({7.5, X(2, 1) - 0.016});
      const Curve along = curve(line);
      const auto on = [](double t) {
        double s = pulse(t, dot - 0.05, dot, dot + 0.03, dot + 0.1);
        for (const auto& [a, b] : ARTS.Chalk.words) s = max(s, pulse(t, a - 0.07, a, b, b + 0.08));
        return s;
      };
      const Curve up = curve({{0, 0}, {0.1, 0}, {0.8, 1}, {dot + 0.12, 1}, {5.5, 0.35}, {6.8, 0.3}, {7.4, 0}, {7.5, 0}}), step = curve({{0, 0}, {3.1, 0}, {3.65, 1}, {6.55, 1}, {7.1, 0}, {7.9, 0}});
      // where the hips are on the way: over the left foot while the right one steps, over that while the left comes after, and so back
      const Curve over = curve({{0, 0.05}, {2.6, 0.05}, {2.95, 0.09}, {3.2, 0.07}, {3.65, -0.225}, {3.95, -0.215}, {4.3, -0.16}, {5.8, -0.16}, {6.2, -0.225}, {6.52, -0.22}, {7.02, 0.09}, {7.35, 0.09}, {7.9, 0.05}});
      const Curve overBy = curve({{0, 1}, {3.2, 1}, {3.65, 0}, {6.5, 0}, {7.0, 1}, {7.9, 1}});
      const Curve turn = curve({{0, 0}, {dot + 0.15, 0}, {5.6, 1}, {6.7, 1}, {7.4, 0}, {7.5, 0}});
      return [=](Pose& p, double t) {
        const double k = clamp(on(t), 0, 1), g = clamp(up(t), 0, 1), s = step(t), r = clamp(turn(t), 0, 1), K = p.size, x = along(t), small = max(0, -tall(p)), near = 0.13 + 0.19 * small, aside = 0.04 + 0.08 * small, toes = 0.045 * small * g * (1 - r);  // (a small one stands closer, more before the first word, and on its toes)
        stand(p);
        const double reachX = x / K + 0.18 + 0.15 * s;  // how far to its left the arm works, from the shoulder
        p.hips(over(t) + aside * overBy(t) + 0.05 * clamp(reachX, -0.3, 0.5), -0.024 + toes, near + 0.02 * g - 0.03 * r, 1, 26 * r + 6 * clamp(reachX, -0.4, 0.5) * g, 0);
        p.spine(1 + 3 * g * small * (1 - r), 10 * r + 10 * clamp(reachX, -0.3, 0.5) * g, 0);
        p.head(-2 * g * (1 - r) - 5 * small * 0.5, 22 * r + 14 * clamp(reachX, -0.4, 0.6) * g * (1 - r), 2 * k);
        p.arm(R, rest({.shrug = (6 + 3 * small) * g})).arm(L, REST);
        // the chalk's point: joined letters are a wave that leans; off the board by three fingers between the words
        const double wave = k * 0.0145 * sin(t * 21);
        const V3 point = {x + k * 0.004 * cos(t * 21), BLACKBOARD.line + wave + 0.015 * (1 - k), BOARD[2] - 0.0138 - 0.045 * (1 - k)};
        p.reach(R, {.at = at(R, point, K), .space = "world", .point = "pinch", .along = unit({0.12, 0.62, -0.78}), .tip = V3{0, -0.033, 0}, .elbow = {0.9, -1, -0.2}, .roll = 4, .mix = g * (1 - 0.65 * r)});
        p.fingers(R, 0.62, 0.55, 0.5).fingers(L, 0.4);
        const auto lift = [&](double a, double b) { return 0.03 * sin(PI * clamp((t - a) / (b - a), 0, 1)); };
        const double left = smoothstep(3.66, 3.96, t) * (1 - smoothstep(6.24, 6.54, t)), right = smoothstep(2.94, 3.24, t) * (1 - smoothstep(7.04, 7.36, t));
        weigh(p, 0.5 * borne(t, {{2.94, 3.24, 1}, {3.66, 3.96, -1}, {6.24, 6.54, -1}, {7.04, 7.36, 1}}));
        p.foot(R, {.x = -0.045 + aside - (0.16 + aside) * right, .y = lift(2.94, 3.24) + lift(7.04, 7.36), .z = near - 0.02, .pitch = 230 * toes, .yaw = 14});
        p.foot(L, {.x = 0.05 + aside - (0.16 + aside) * left, .y = lift(3.66, 3.96) + lift(6.24, 6.54), .z = near + 0.02, .pitch = 230 * toes, .yaw = 16});
      };
    }()};

  d["BearStretcher"] = {.label = "Bear a stretcher", .group = "Move", .duration = 1.1, .loop = true, .speed = 0.85,
    .fn = [] {
      // the handles of the poles at arm's length beside the hips, as a barrow's are, but nothing rolls: the weight hangs from the
      // shoulders, the steps are short and soft, and what the body gives and takes the arms do not pass on
      constexpr double ST = 0.63;
      const auto z = stride(ST, 0.25, 0.42, {{0.8, 0.04}, {0.93, 0.28}});
      const Curve y = curve({{0, 0}, {ST, 0}, {0.73, 0.05}, {0.83, 0.042}, {0.93, 0.02}}, true);
      const Curve pitch = curve({{0, -8}, {0.09, 0}, {0.34, 0}, {0.5, 14}, {ST, 42}, {0.73, 26}, {0.86, -4}, {0.95, -10}}, true);
      return [=](Pose& p, double, double u) {
        const double a = u * TAU, big = max(-1.2, tall(p)), shorter = clamp(-tall(p), 0, 1.6), K = p.size;
        p.hips(0.02 * sin(a - 0.3), -0.045 - 0.008 * cos(2 * a - 0.35) - 0.012 * max(0, big), -0.015, 5, -3.5 * cos(a), 2.4 * sin(a));
        p.spine(3 + 2 * big, 2.6 * cos(a), -1.6 * sin(a));
        p.head(3, -1.5 * cos(a), 0);
        for (Hand side : {L, R}) {
          const double s = side == L ? 1 : -1;
          p.arm(side, rest({.shrug = -5}));
          p.reach(side, {.at = at(side, {(s * STRETCHER.apart) / 2, BORNE, 0.07}, K), .space = "world", .point = "grip", .elbow = {0.5 + 0.7 * shorter, -0.2, -0.9 + 0.35 * shorter}});
          p.grip(side, {.up = {0, 0, 1}, .fwd = {0, -1, 0}});
        }
        p.fingers(both, 1);
        const auto foot = [&](double v, double x) -> FootPose { return {.x = x, .y = y(v), .z = z(v), .pitch = pitch(v), .yaw = 9}; };
        p.foot(L, foot(u, 0.06));
        p.foot(R, foot(u + 0.5, -0.06));
      };
    }()};

  d["Protest"] = {.label = "Hold up a placard", .group = "Act", .duration = 2.4, .loop = true,
    .fn = [] {
      // the stick in both fists before the breast, one over the other, the board over the crowd: up on the shouted beats, twice
      // short and once long, with the heels off the ground; the face up and the mouth wide
      const Curve pump = curve({{0, 0}, {0.09, 1}, {0.2, 0.1}, {0.29, 1}, {0.4, 0.08}, {0.52, 1.35}, {0.7, 1.2}, {0.84, 0}, {1, 0}}, true);
      return [=](Pose& p, double, double u) {
        const double k = pump(u), lead = pump(u + 0.03), s = sin(u * TAU), K = p.size;
        stand(p);
        weigh(p, 0.22 * s);
        p.hips(0.01 * s, -0.045 + 0.03 * lead, 0.01 * lead, 2, 4 * s, 0);
        p.spine(3 - 5 * lead, 5 * s, 0);
        p.head(-5 - 4 * lead, -5 * s, 0);
        const V3 up = unit({0.05 * s, 1, 0.1 - 0.06 * k}), low = {(-0.03 + 0.02 * s) * K, (1.05 + 0.105 * k) * K, 0.3 * K};
        p.arm(R, rest({.shrug = 2 + 3 * k})).arm(L, rest({.shrug = 4 + 4 * k}));
        p.reach(R, {.at = at(R, low, K), .space = "world", .point = "grip", .elbow = {0.8, -1, -0.1}});
        p.reach(L, {.at = at(L, add(low, up, PLACARD.other), K), .space = "world", .point = "grip", .elbow = {0.8, -1, 0}});
        p.grip(R, {.up = up, .fwd = {0.12, 0, 1}}).grip(L, {.up = up, .fwd = {-0.5, 0, 0.87}});
        p.fingers(both, 1);
        p.foot(L, {.x = 0.075, .z = 0.03, .pitch = 9 * max(0, lead), .yaw = 16});
        p.foot(R, {.x = -0.075, .z = -0.03, .pitch = 9 * max(0, lead), .yaw = 18});
      };
    }()};

  d["PlantFlag"] = {.label = "Plant a flag", .group = "Act", .duration = 5, .loop = false,
    .fn = [] {
      // the pole up in both fists and down into the ground with the whole body over it; leant on until it stands; the hands off
      // it one after the other, a step back, and the eyes go up to the cloth
      constexpr double hit = ARTS.Flag.in, home = ARTS.Flag.home, lets = ARTS.Flag.lets, IN = PLANTFLAG.point - 0.96;
      const Curve deep = curve({{0, -0.03}, {0.24, -0.02}, {0.74, -0.27}, {0.9, -0.09}, {hit, 0.15}, {1.2, 0.15}, {1.32, 0.15}, {home, IN}, {5, IN}});
      const Curve bend = curve({{0, 0}, {0.3, 0.1}, {0.72, -0.3}, {hit, 0.75}, {1.2, 0.72}, {home, 1}, {1.95, 0.95}, {2.9, 0}, {5, 0}});
      const Curve back = curve({{0, 0}, {lets, 0}, {2.85, 1}, {5, 1}}), eyes = curve({{0, 0}, {2.6, 0}, {3.2, 1}, {4.6, 1}, {5, 0.8}});
      return [=](Pose& p, double t, double u) {
        const double d = deep(t), b = bend(t), g = clamp(back(t), 0, 1), e = eyes(t), K = p.size, big = tall(p), low = max(0, b), br = breath(u, 2) * g;
        stand(p);
        p.hips(-0.01, -0.03 - (0.12 + 0.045 * max(-0.8, big)) * low + 0.02 * max(0, -b), -0.04 * low - 0.1 * g, 4 + 13 * low, 0, 0);
        p.spine(3 + (17 + 4 * big) * low - 8 * max(0, -b) - 3 * g + 0.6 * br, 0, 0);
        p.head(4 + 2 * low - 24 * e, 0, 0);
        const V3 atR = {HOLE[0], PLANTFLAG.point - d, HOLE[2]}, atL = add(atR, {0, 1, 0}, PLANTFLAG.other);
        const double offL = smoothstep(lets - 0.3, lets + 0.2, t), offR = smoothstep(lets, lets + 0.6, t);
        p.arm(R, rest({.shrug = 4 * (1 - offR)})).arm(L, rest({.shrug = 3 * (1 - offL)}));
        p.reach(R, {.at = at(R, add(atR, {-0.05 * offR, 0, -0.1 * offR}), K), .space = "world", .point = "grip", .elbow = {0.9, -0.8, -0.2}, .mix = 1 - offR});
        p.grip(R, {.up = {0, 1, 0}, .fwd = {1, 0, 0.02}, .mix = 1 - smoothstep(0, 0.12, offR)});
        p.reach(L, {.at = at(L, add(atL, {0.05 * offL, 0, -0.1 * offL}), K), .space = "world", .point = "grip", .elbow = {0.9, -0.8, -0.2}, .mix = 1 - offL});
        p.grip(L, {.up = {0, 1, 0}, .fwd = {-0.5, 0, 0.86}, .mix = 1 - smoothstep(0, 0.12, offL)});
        p.fingers(R, lerp(1, 0.4, smoothstep(lets - 0.02, lets + 0.12, t))).fingers(L, lerp(1, 0.4, smoothstep(lets - 0.32, lets - 0.18, t)));
        const auto hop = [&](double a, double z) { return 0.032 * sin(PI * clamp((t - a) / (z - a), 0, 1)); };
        const double r = smoothstep(2.3, 2.6, t), l = smoothstep(2.75, 3.05, t);
        weigh(p, 1.7 * borne(t, {{2.3, 2.6, 1}, {2.75, 3.05, -1}}));
        p.foot(R, {.x = -0.075, .y = hop(2.3, 2.6), .z = -0.06 - 0.08 * r, .yaw = 16});
        p.foot(L, {.x = 0.075, .y = hop(2.75, 3.05), .z = 0.07 - 0.16 * l, .yaw = 14});
      };
    }()};
}

}  // namespace

const Named<ClipDef>& ARTS_CLIPS() {
  static const Named<ClipDef> all = [] {
    Named<ClipDef> d;
    play(d);
    service(d);
    return d;
  }();
  return all;
}

/** What moves on the things. */
const Named<List<GunWork>>& ARTS_PARTS() {
  static const Named<List<GunWork>> all = [] {
    Named<List<GunWork>> d{
      {"Game", {{.prop = "gamepad", .part = "stick", .keys = beats(48, 6, thumbed)}, {.prop = "dronecontroller", .part = "stick", .keys = beats(48, 6, thumbed)}}},
      {"Drip", {{.prop = "pipette", .part = "plunger", .keys = beats(32, 3.2, [](double u) { return pressed(u * 3.2); })}}},
      {"Peer", {{.prop = "microscope", .part = "wheel", .keys = {{0, 0}, {0.9, 1}, {1.5, 1}, {2.2, 0.35}, {2.7, 0.5}, {8, 0}}}}},
    };
    for (int i = 0; i < 3; i++) d["ChalkUp"].push_back({.prop = "blackboard", .part = "word" + text(i + 1), .keys = {{0, 0}}, .gone = {{0, ARTS.Chalk.words[i][1] - 0.12}}});
    return d;
  }();
  return all;
}

/** What stands where it is done. */
const Named<List<ClipPlace>>& ARTS_PLACES() {
  static const Named<List<ClipPlace>> all{
    {"Serve", {{.thing = "the ball where the racket meets it", .at = {-0.13, 2.38, 0.33}, .body = true}}},
    {"Swing", {{.thing = "ground: the ball, which goes off to the left", .at = {TEE[0], 0, TEE[2]}}}},
    {"Peer", {{.thing = "table: the microscope stands here, its eyepiece to whoever looks", .at = SCOPE, .prop = "microscope"}}},
    {"ChalkUp", {{.thing = "floor: the blackboard on its legs, its face to whoever writes; the line that is written 1.5 m up", .at = BOARD, .prop = "blackboard"}}},
    {"BearStretcher", {
      {.thing = "whoever bears the other end: ahead, the same way round, half a step out of time", .at = {0, 0, STRETCHER.length}},
      {.thing = "who lies on it: the middle of their back, their head to whoever bears this end", .at = {0, BORNE - STRETCHER.lies, STRETCHER.length / 2 + 0.07}},
    }},
    {"PlantFlag", {{.thing = "ground: the flag stands here, its point 24 cm in it, where the fist has it 0.96 m up, its cloth to the left", .at = {HOLE[0], 0.96, HOLE[2]}, .prop = "plantflag", .up = V3{0, 1, 0}, .fwd = V3{1, 0, 0.02}}}},
  };
  return all;
}

/** Their moments. */
const Named<List<ClipMark>>& ARTS_MARKS() {
  static const Named<List<ClipMark>> all{
    {"Serve", {{ARTS.Serve.toss, "release", LeftHand}, {ARTS.Serve.hit, "strike", RightHand}}},
    {"Swing", {{ARTS.Swing.hit, "strike", RightHand}}},
    {"BearStretcher", {{0, "step", LeftFoot}, {0.55, "step", RightFoot}}},
    {"PlantFlag", {{ARTS.Flag.in, "strike", RightHand}, {ARTS.Flag.lets, "release", RightHand}, {2.6, "step", RightFoot}, {3.05, "step", LeftFoot}}},
  };
  return all;
}

}  // namespace fx::anim
