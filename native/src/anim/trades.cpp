#include "trades.h"

#include "../core/math.h"
#include "../props/farm.h"
#include "../props/trade.h"
#include "chores.h"
#include "going.h"
#include "living.h"
#include "manner.h"
#include "rites.h"
#include "story.h"

/**
 * The trades of the field, the workshop, the water and the hunt that have a movement of their own: butter churned, a
 * furrow ploughed, corn winnowed, wood bored and planed, iron filed, cloth woven, a pot thrown, gold panned, a trap set, a
 * dart thrown with a board, a falcon borne, a boat poled and steered. Each is posed to its thing (`props/farm.cpp`,
 * `props/trade.cpp`), and where one of those stands is said in `TRADE_PLACES`.
 */
namespace fx::anim {
namespace {

using props::BRACE;
using props::CHURN;
using props::FILE_END;
using props::GOLDPAN;
using props::JAWTRAP;
using props::LOOM;
using props::PLANE;
using props::PLOUGH;
using props::POTTERSWHEEL;
using props::TILLER;
using props::WINNOW;

/** A share of a body's size over or under the usual one: 0 at 1.75 m, 1 for a small child of 1.25 m; and what is over it. */
double small(double K) { return clamp((0.963 - K) / 0.27, 0, 1.2); }
double large(double K) { return clamp((K - 0.963) / 0.14, 0, 1.6); }

/** Where things stand: the churn; the work a bit goes into; the loom; the wheel; the trap; the rudder. */
constexpr V3 TUN = {0, 0, 0.36}, BEAM = {-0.02, 0.56, 0.4}, FRAME = {0, 0, 0.52}, WHEEL = {0, 0, 0.5}, TRAP = {0, 0, 0.4}, RUDDER = {-0.24, 0, -1.02};

/** The dash of the churn, 0 down and 1 up: driven down faster than it is drawn up. */
double dash(double u) { return 0.5 + 0.5 * cos(TAU * (u + 0.045 * sin(TAU * u))); }
/** Winnowing: the basket's height, and how far the grain is over it. */
double tossed(double u) { static const Curve c = curve({{0, 0}, {0.2, -0.35}, {0.36, 1}, {0.5, 0.55}, {0.72, 0}, {1, 0}}, true); return c(u); }
double flown(double u) { static const Curve c = curve({{0, 0}, {0.33, 0}, {0.42, 0.42}, {0.55, 1}, {0.68, 0.45}, {0.78, 0}, {1, 0}}, true); return c(u); }
/** The jaws of the trap, 0 shut and 1 flat. */
double jaws(double t) { static const Curve c = curve({{0, 0}, {TRADES.Trap.grab + 0.05, 0}, {TRADES.Trap.flat, 1}, {5.2, 1}}); return c(t); }
/** The rod of the loom: out for the way there, home for the way back. */
double shed(double t) { return pulse(t, 0.15, TRADES.Weave.out, TRADES.Weave.over, TRADES.Weave.in); }
/** The wall of a pot on the wheel: drawn up in two pulls, then pressed down again. */
double wall(double u) { static const Curve c = curve({{0, 0}, {0.08, 0}, {0.34, 0.6}, {0.42, 0.6}, {0.66, 1}, {0.74, 1}, {0.94, 0}, {1, 0}}, true); return c(u); }
/** The tiller, -1 to 1: small corrections about a course. */
double helm(double u) { static const Curve c = curve({{0, 0}, {0.14, 0.34}, {0.3, 0.1}, {0.46, -0.3}, {0.62, -0.42}, {0.8, 0.05}, {1, 0}}, true); return c(u); }
/** The spear thrower's board swung up over the hand by the wrist, degrees; and home. */
double swing(double t) { static const Curve c = curve({{0, 0}, {0.56, -4}, {TRADES.Atlatl.launch, 62}, {0.82, 92}, {1.05, 104}, {1.4, 40}, {1.7, 0}}); return c(t); }
/** The falcon's wings, 0 folded and 1 open. */
double wings(double t) { return pulse(t, 2.7, 2.95, 3.55, 3.95) * (0.82 + 0.18 * sin(t * 26)); }

/** The clips of the field and the workshop. */
void workshop(Named<ClipDef>& d) {
  d["Churn"] = {.label = "Churn butter", .group = "Work", .duration = TRADES.Churn.beat * 2, .loop = true,
    .fn = [] {
      // both fists on the dash, one over the other: driven down with the shoulders and drawn up again, the eyes now and
      // then off it, since it takes half an hour
      const auto eyes = looks(TRADES.Churn.beat * 2, {{0, 0, 0}, {1.2, 9, 10}});
      return [=](Pose& p, double, double u) {
        const double v = mod(u * 2, 1), k = dash(v), fall = max(0, sin(TAU * v)), K = p.size, b = 1 - k;
        p.hips(0.012 * sin(u * TAU), -0.04 - 0.024 * b, -0.03, 9 + 5 * b, 4 * sin(u * TAU), 0);
        p.spine(12 + 10 * b + 6 * large(K), 0, 0);
        p.head(12 - 6 * b, 0, 0);
        const double y = CHURN.hold + CHURN.way * k;
        for (Hand side : {R, L}) {
          const double g = side == L ? 1 : -1, over = side == L ? 0.095 : 0;
          p.arm(side, rest({.shrug = 3 + 5 * fall}));
          p.reach(side, {.at = at(side, {g * 0.012, y + over, TUN[2] - 0.004}, K), .space = "world", .point = "grip", .along = {0, 1, 0}, .elbow = {1, 0.15 - 0.3 * k, -0.35}});
          p.fingers(side, 0.95);
        }
        p.foot(L, {.x = 0.17, .z = 0.1, .yaw = 16});
        p.foot(R, {.x = -0.17, .z = -0.08, .yaw = 24});
        lookWith(p, eyes(u), 0.2, 0);
      };
    }()};

  d["Plough"] = {.label = "Plough", .group = "Move", .duration = 1.24, .loop = true, .speed = 0.72, .paced = true,
    .fn = [] {
      // behind the plough in the furrow, a handle in each fist: leaning back a little against the pull of the beasts and
      // down on the handles, the plough rocking under them with the stones it meets
      constexpr double Z = -0.06;
      const auto go = legs(fitted(but(goingAt(Way::walk, 0.72), [](Going& g) { g.time = 1.24, g.down = 0.63, g.sink = 0.03, g.lean = {14, 6}; }), Z), Z);
      return [=](Pose& p, double, double u) {
        const Moves moves = go(paceOf(p.manner));
        const HipsAt h = moves.hips(u);
        const double a = u * TAU, rock = 0.6 * sin(a + 0.6) + 0.4 * sin(2 * a + 2);
        p.hips(h.x, h.y, Z, 13 + 1.5 * cos(2 * a), h.yaw, h.roll);
        p.spine(11 + 2 * cos(2 * a - 0.5), -h.yaw + 2 * rock, -h.roll);
        p.head(-6, -2 * rock, 0);
        for (Hand side : {L, R}) {
          const double s = side == L ? 1 : -1;
          p.arm(side, rest({.shrug = 3 + 2 * s * rock}));
          // (the handles go with the plough, which goes with whoever has it: the hands stay where they are)
          p.reach(side, {.at = {(PLOUGH.apart / 2) / 0.963, (PLOUGH.tall + 0.004) / 0.963, 0.36 / 0.963}, .space = "world", .point = "grip", .along = {0.1 * s, 0.1, 1}, .elbow = {0.9, -0.5, -0.7}});
          p.fingers(side, 0.95);
        }
        for (Hand side : {L, R}) {
          const double s = side == L ? 1 : -1;
          const auto [y, z, pitch] = moves.foot(u + (side == L ? 0 : 0.5));
          p.foot(side, {.x = s * 0.07, .y = y, .z = z, .pitch = pitch, .yaw = s * 6});
        }
      };
    }()};

  d["Winnow"] = {.label = "Winnow grain", .group = "Work", .duration = 1.5, .loop = true,
    .fn = [](Pose& p, double, double u) {
      // the basket held level by its rim before the belly: a dip, and up with a flick that throws the grain; it falls back
      // while the wind has the chaff
      const double k = tossed(u), K = p.size, y = (1.0 + 0.075 * k) * (K / 0.963), dip = max(0, -k), tilt = 0.1 - 0.22 * k + 0.1 * dip;
      p.hips(0, -0.035 - 0.05 * dip + 0.012 * k, -0.045, 4 + 6 * dip, 0, 0);
      p.spine(5 + 6 * dip - 4 * max(0, k), 0, 0);
      p.head(15 - 7 * flown(u), 0, 0);
      for (Hand side : {L, R}) {
        const double s = side == L ? 1 : -1;
        p.arm(side, rest({.shrug = 3 + 4 * max(0, k)}));
        p.reach(side, {.at = at(side, {s * WINNOW.r, y, 0.4 * (K / 0.963) + 0.05 * small(K)}, K), .space = "world", .point = "grip", .along = {0, tilt, 1}, .elbow = {1, -0.9, -0.5}});
        p.fingers(side, 0.88);
      }
      p.grip(R, {.up = unit({0, -tilt, 1}), .fwd = unit({0, 1, tilt})});
      p.foot(L, {.x = 0.13, .z = 0.07, .yaw = 14});
      p.foot(R, {.x = -0.13, .z = -0.07, .yaw = 20});
    }};

  d["Bore"] = {.label = "Bore with a brace", .group = "Work", .duration = 2.4, .loop = true,
    .fn = [](Pose& p, double, double u) {
      // bent over the brace with the left hand on its pad and the weight of the chest behind that, the right hand taking the
      // crank round and round: two turns, slower where the arm is far from the body
      const double K = p.size, th = u * 2 * TAU, x = BRACE.out * sin(th), z = BRACE.out * cos(th), S = small(K), press = 0.5 + 0.5 * cos(th + 1), G = large(K);
      const V3 pad = {BEAM[0], BEAM[1] - BRACE.tip, BEAM[2]};
      p.hips(0.02 - 0.05 * x, -0.06 - 0.05 * G - 0.006 * press, -0.07 + 0.05 * S, 24 - 9 * S + 7 * G, -4 + 20 * x, 0);
      p.spine(27 - 14 * S + 6 * G + 1.5 * press, 26 * x, 0);
      p.head(2 + 6 * S, 0, 0);
      p.arm(L, rest({.shrug = 5 + 2 * press}));
      p.reach(L, {.at = at(L, {pad[0], pad[1] + 0.012, pad[2]}, K), .space = "world", .point = "grip", .elbow = {1, 0.3, -0.4}, .roll = -70});
      p.grip(L, {.up = {0, 1, 0}, .fwd = {0, 0, 1}});
      p.fingers(L, 0.5);
      p.arm(R, rest({.shrug = 2}));
      p.reach(R, {.at = at(R, {pad[0] + x, pad[1] + (BRACE.from + BRACE.to) / 2, pad[2] + z}, K), .space = "world", .point = "grip", .along = {0, 1, 0}, .elbow = {1, -0.1, -0.55}});
      p.fingers(R, 0.86);
      p.foot(L, {.x = 0.14, .z = 0.2, .yaw = 12});
      p.foot(R, {.x = -0.15, .z = -0.2, .pitch = 6, .yaw = 34});
    }};

  d["Plane"] = {.label = "Plane a board", .group = "Work", .duration = 1.8, .loop = true,
    .fn = [] {
      // a long stroke away from the body with the hips and the back leg behind it, the front hand pressing at the start of it
      // and the back one at its end; home again with the plane tipped off the wood
      const Curve go = curve({{0, 0}, {0.12, 0.06}, {0.5, 1}, {0.58, 1.02}, {0.92, -0.02}, {1, 0}}, true);
      return [=](Pose& p, double, double u) {
        const double k = go(u), f = pulse(u, 0.56, 0.68, 0.86, 0.96), K = p.size, dy = tableAt(p.work()), G = large(K), S = small(K);
        const double y = 0.93 + dy + PLANE.sole + 0.02 * f, z = lerp(0.17, 0.47, k) - 0.02 * S, x = -0.07, push = smoothstep(0, 0.2, u) * (1 - smoothstep(0.45, 0.6, u));
        p.hips(0.02, -0.05 - 0.02 * push - 0.03 * G, -0.13 + 0.16 * k, 12 + 7 * k + 4 * G - 5 * S, -14 + 6 * k, 0);
        p.spine(13 + 9 * k + 7 * G - 8 * S, -6 + 6 * k, 0);
        p.head(12 - 5 * k, 14 - 8 * k, 0);
        const V3 way = unit({0.06, -0.12 * f, 1});
        p.arm(R, rest({.shrug = 3 + 4 * push}));
        p.reach(R, {.at = at(R, {x, y, z}, K), .space = "world", .point = "grip", .elbow = {0.7, 0.05, -1}, .roll = 0});
        p.grip(R, {.up = {0, 1, 0.12 * f}, .fwd = way, .lead = "fwd"});
        p.fingers(R, 0.92);
        p.arm(L, rest({.shrug = 4}));
        p.reach(L, {.at = at(L, {x + PLANE.knob[2] * way[0] + 0.004, y + 0.012 - 0.02 * f, z + PLANE.knob[2]}, K), .space = "world", .point = "grip", .elbow = {1, 0, -0.4}, .roll = -70});
        p.fingers(L, 0.6);
        p.foot(L, {.x = 0.1, .z = 0.24, .yaw = 6});
        p.foot(R, {.x = -0.12, .z = -0.26, .pitch = 14 * k, .yaw = 38});
      };
    }()};

  d["File"] = {.label = "File metal", .group = "Work", .duration = 1.5, .loop = true,
    .fn = [] {
      // at the vice: the right hand drives the file across the work and the left leads its end, both pressing on the way out
      // and lifting on the way home
      const Curve go = curve({{0, 0}, {0.1, 0.04}, {0.5, 1}, {0.58, 1}, {0.94, 0}, {1, 0}}, true);
      return [=](Pose& p, double, double u) {
        const double k = go(u), f = pulse(u, 0.54, 0.66, 0.84, 0.97), K = p.size, dy = tableAt(p.work()), G = large(K), S = small(K), push = pulse(u, 0.02, 0.18, 0.44, 0.56), o = lerp(-0.265, -0.115, k);
        const V3 way = unit({0.28, 0, 1}), work = {-0.01, 0.99 + dy + 0.006 + 0.014 * f, 0.4 - 0.03 * S}, atR = {work[0] + way[0] * o, work[1], work[2] + way[2] * o};
        p.hips(0.02, -0.035 - 0.02 * G - 0.008 * push, -0.075 + 0.055 * k, 8 + 4 * k + 3 * G - 3 * S, -8 + 5 * k, 0);
        p.spine(11 + 6 * k + 7 * G - 5 * S, -5 + 6 * k, 0);
        p.head(15 - 3 * k, 9 - 4 * k, 0);
        p.arm(R, rest({.shrug = 2 + 4 * push}));
        p.reach(R, {.at = at(R, atR, K), .space = "world", .point = "grip", .elbow = {0.75, -0.2, -1}});
        p.grip(R, {.up = way, .fwd = {0, -1, 0}});
        p.fingers(R, 0.92);
        const V3 atL = {atR[0] + way[0] * (FILE_END - 0.012), atR[1] + 0.006, atR[2] + way[2] * (FILE_END - 0.012)};
        p.arm(L, rest({.shrug = 3 + 2 * push}));
        p.reach(L, {.at = at(L, atL, K), .space = "world", .point = "pinch", .elbow = {1, 0.05, -0.3}, .roll = -42});
        p.fingers(L, 0.4, 0.55, 0.5);
        p.foot(L, {.x = 0.1, .z = 0.14, .yaw = 8});
        p.foot(R, {.x = -0.12, .z = -0.17, .pitch = 4 * k, .yaw = 34});
      };
    }()};

  d["Weave"] = {.label = "Weave at a loom", .group = "Work", .duration = 4, .loop = true,
    .fn = [] {
      // the left hand draws the rod out and the threads part; the shuttle goes across between them, the rod goes home, the
      // shuttle comes back through the threads the other way, and its edge beats down what it has laid each time
      constexpr double out = TRADES.Weave.out, over = TRADES.Weave.over, home = TRADES.Weave.in, back = TRADES.Weave.back;
      const Curve x = curve({{0, 0}, {out - 0.1, 0}, {over, 1}, {home + 0.35, 1}, {back, 0}, {4, 0}});
      return [=](Pose& p, double t, double u) {
        const double k = x(t), s = shed(t), b = pulse(t, over + 0.02, over + 0.2, over + 0.24, over + 0.42) + pulse(t, back + 0.02, back + 0.2, back + 0.24, back + 0.42), K = p.size, G = large(K), br = breath(u, 1);
        p.hips(0.01 - 0.03 * k, -0.02 - 0.03 * G, -0.03, 3 + 4 * G, 2 + 5 * k, 0);
        p.spine(4 + 0.6 * br + 8 * G + 3 * b, -3 + 10 * k, 0);
        p.head(10 + 6 * G, 12 - 26 * (1 - k), 0);
        const double zz = FRAME[2] - 0.03;
        p.arm(L, rest({.shrug = 3 + 3 * s}));
        p.reach(L, {.at = at(L, {0.27, LOOM.rod, zz - LOOM.way * s}, K), .space = "world", .point = "grip", .along = {-1, 0, 0}, .elbow = {1, -0.6, -0.5}});
        p.fingers(L, 0.93);
        // the shuttle: from past the right edge of the web to left of the middle, close under the rod
        const V3 shuttle = {lerp(-0.42, 0.06, k), LOOM.fell + 0.055 + 0.03 * sin(PI * k) * (1 - s) - 0.045 * b, FRAME[2] - 0.034 - 0.02 * (1 - b)};
        p.arm(R, rest({.shrug = 2 + 3 * k}));
        p.reach(R, {.at = at(R, shuttle, K), .space = "world", .point = "grip", .elbow = {0.9, -0.8, -0.5}});
        p.grip(R, {.up = unit({1, 0.06, 0.1 * (1 - k)}), .fwd = unit({0, 0.5, -0.85})});
        p.fingers(R, 0.72);
        p.foot(L, {.x = 0.1, .z = 0.04, .yaw = 12});
        p.foot(R, {.x = -0.1, .z = -0.06, .yaw = 18});
      };
    }()};

  d["ThrowPot"] = {.label = "Throw a pot on a wheel", .group = "Work", .duration = 6, .loop = true,
    .fn = [] {
      // seated astride the wheel, the elbows held in: the wall of the pot is drawn up between the hands in two slow pulls and
      // pressed down again, while a foot keeps the wheel going
      const auto eyes = looks(6, {{0, 0, 0}, {4.7, 6, 6}});
      return [=](Pose& p, double t, double u) {
        const double seat = 0.512, k = wall(u), K = p.size, kick = pulse(mod(u * 3, 1), 0.1, 0.3, 0.36, 0.62), br = breath(u, 2);
        p.hips(0, -seat + 0.01, -0.05, 14 - 6 * small(K), 0, 0);
        p.spine(22 - 5 * k + 0.7 * br - 8 * small(K) + 6 * large(K), 0, 0);
        p.head(12 + 2 * k, 0, 3 * k);
        const double y = POTTERSWHEEL.top + POTTERSWHEEL.h * 0.72 + POTTERSWHEEL.rise * k, w = POTTERSWHEEL.r * (1.02 - 0.1 * k);
        for (Hand side : {L, R}) {
          const double s = side == L ? 1 : -1;
          p.arm(side, rest({.shrug = 2}));
          p.reach(side, {.at = at(side, {s * (w + 0.026), y + (side == L ? 0.006 : -0.006) + 0.002 * sin(t * 21 + s), WHEEL[2] - 0.012}, K), .space = "world", .point = "grip", .elbow = {0.75, -0.8, -0.3}, .roll = -14});
          p.fingers(side, 0.36, 0.26, 0.2);
        }
        p.foot(L, {.x = 0.31, .z = seat - 0.02, .yaw = 20});
        p.foot(R, {.x = -0.31 + 0.02 * kick, .y = 0.07 + 0.02 * kick, .z = seat - 0.04 + 0.05 * kick, .pitch = 4 - 10 * kick, .yaw = 6});
        lookWith(p, eyes(u), 0.06, 0);
      };
    }()};
}

/** The clips of the water and the hunt. */
void outdoors(Named<ClipDef>& d) {
  d["Pan"] = {.label = "Pan for gold", .group = "Work", .duration = 4.8, .loop = true,
    .fn = [] {
      // on the knees at the water's edge: the pan goes round and round just under the water, then is tipped away to let the
      // light stuff over its lip, and is looked into
      const auto eyes = looks(4.8, {{0, 0, 0}, {3.4, 0, 7}});
      return [=](Pose& p, double t, double u) {
        const double K = p.size, S = small(K), tip = pulse(u, 0.56, 0.66, 0.74, 0.84), rise = pulse(u, 0.6, 0.78, 0.9, 0.99), round = pulse(u, 0, 0.07, 0.5, 0.6), th = t * TAU * 1.25;
        const double cx = 0.032 * round * cos(th), cz = 0.03 * round * sin(th), y = 0.3 + 0.13 * rise + 0.01 * round * sin(th + 1), pitch = -0.32 * tip + 0.1 * rise + 0.05 * round * sin(th), roll = 0.06 * round * cos(th);
        p.hips(0.3 * cx, -0.5, -0.05 + 0.3 * cz + 0.05 * S, 26, 0, 0);
        p.spine(30 - 9 * rise - 8 * S + 5 * large(K), 40 * cx, 0);
        p.head(6 + 3 * rise, 0, 0);
        for (Hand side : {L, R}) {
          const double s = side == L ? 1 : -1;
          p.arm(side, rest({.shrug = 2}));
          p.reach(side, {.at = at(side, {cx + s * GOLDPAN.r, y + s * GOLDPAN.r * roll, 0.5 + cz - 0.03 * S}, K), .space = "world", .point = "grip", .along = {0, pitch, 1}, .elbow = {1, -0.3, -0.5}});
          p.fingers(side, 0.8);
          p.foot(side, {.x = s * 0.13, .z = -0.52 + 0.1 * S, .pitch = 75, .yaw = -s * 3});
        }
        p.grip(R, {.up = unit({0, pitch, 1}), .fwd = unit({-roll, 1, -pitch})});
        lookWith(p, eyes(u), 0.1, 0);
      };
    }()};

  d["SetTrap"] = {.label = "Set a trap", .group = "Work", .duration = 5.2, .loop = false,
    .fn = [] {
      // down on one knee before it: a hand to each jaw, both pressed flat against the springs with the shoulders over them,
      // held; then let go of with great care, the face well back, and up
      constexpr double grab = TRADES.Trap.grab, flat = TRADES.Trap.flat, off = TRADES.Trap.off;
      const Curve down = curve({{0, 0}, {0.75, 1}, {3.75, 1}, {4.75, 0}, {5.2, 0}});
      return [=](Pose& p, double t) {
        const double q = down(t), g = pulse(t, 0.55, grab, off - 0.15, off + 0.45), k = jaws(t), K = p.size, S = small(K), lean = pulse(t, grab, flat, flat + 0.35, off + 0.35), wary = pulse(t, off - 0.35, off + 0.1, 3.6, 4.2), th = 84 * DEG * k;
        p.hips(0.02 * q, -0.012 - 0.47 * q, -0.05 * q + 0.03 * lean, 3 + 35 * q + 7 * lean, 0, 0);
        p.spine(3 + 41 * q + 8 * lean - 14 * wary - 4 * S * q, 0, 0);
        p.head(6 - 16 * q - 6 * lean + 4 * wary, 4 * wary, 0);
        const double r = JAWTRAP.reach, yj = JAWTRAP.y + r * cos(th), zj = r * sin(th), away = smoothstep(off - 0.05, off + 0.4, t);
        for (Hand side : {L, R}) {
          // the left hand has the far jaw and the right the near one
          const double s = side == L ? 1 : -1;
          const V3 hand = {s * 0.055 + s * 0.1 * away, yj + 0.022 + 0.1 * away, TRAP[2] + s * zj + (s > 0 ? 0.006 : -0.006) - 0.05 * away * (s > 0 ? 1 : 0)};
          p.arm(side, rest({.shrug = 5 * lean, .wrist = V3{-24 * g, 0, 0}}));
          p.reach(side, {.at = at(side, hand, K), .space = "world", .point = "grip", .elbow = {1, 0.2, -0.3}, .roll = -66, .mix = g});
          p.fingers(side, lerp(0.3, 0.62 - 0.3 * k, g));
        }
        p.foot(L, {.x = 0.13, .z = 0.02 + 0.2 * q, .yaw = 14});
        p.foot(R, {.x = -0.11, .z = -0.02 - 0.34 * q, .pitch = 58 * q, .yaw = 16});
      };
    }()};

  d["Atlatl"] = {.label = "Throw a dart with a spear thrower", .group = "Ranged", .duration = 1.7, .loop = false,
    .fn = [] {
      // the board is an arm on the end of the arm: held level by the ear with the dart on it, drawn back over the rear foot,
      // and the throw ends with the wrist, which swings the board up over the hand and sends the dart off its hook
      constexpr double REL = TRADES.Atlatl.launch;
      const Curve hx = curve({{0, -0.25}, {0.34, -0.33}, {0.5, -0.35}, {REL, -0.2}, {0.84, 0.0}, {1.05, 0.05}, {1.4, -0.12}, {1.7, -0.25}});
      const Curve hy = curve({{0, 1.5}, {0.34, 1.53}, {0.5, 1.55}, {REL, 1.7}, {0.84, 1.28}, {1.05, 0.95}, {1.4, 1.12}, {1.7, 1.5}});
      const Curve hz = curve({{0, 0.1}, {0.34, -0.2}, {0.5, -0.24}, {REL, 0.5}, {0.84, 0.62}, {1.05, 0.46}, {1.4, 0.32}, {1.7, 0.1}});
      const Curve yaw = curve({{0, 0}, {0.34, -40}, {0.5, -48}, {0.64, 28}, {0.76, 42}, {1.05, 34}, {1.45, 4}, {1.7, 0}});
      const Curve lunge = curve({{0, 0}, {0.28, -0.07}, {0.42, -0.08}, {0.8, 0.17}, {1.05, 0.16}, {1.7, 0}});
      const Curve drop = curve({{0, -0.03}, {0.44, -0.07}, {0.76, -0.12}, {1.05, -0.1}, {1.7, -0.03}});
      const Curve step = curve({{0, 0.02}, {0.42, 0.02}, {0.64, 0.44}, {1.14, 0.44}, {1.42, 0.02}, {1.7, 0.02}});
      const Curve lift = curve({{0, 0}, {0.42, 0}, {0.54, 0.08}, {0.64, 0}, {1.14, 0}, {1.28, 0.05}, {1.42, 0}, {1.7, 0}});
      return [=](Pose& p, double t) {
        const double yw = yaw(t), hyw = yaw(t + 0.04), lg = lunge(t), k = clamp(lg / 0.2, 0, 1), back = clamp(-lg / 0.08, 0, 1), done = smoothstep(1.15, 1.6, t), a = swing(t) * DEG;
        p.hips(0, drop(t), lg, 4 + 0.22 * hyw, hyw * 0.45, -0.05 * hyw);
        p.spine(5 + 0.28 * yw, yw * 0.75, -0.1 * yw);
        p.head(-6 + 6 * k, -(hyw * 0.45 + yw * 0.75) * 0.8, 0);
        p.arm(R, rest({.shrug = 8 * back + 5 * pulse(t, 0.56, 0.66, 0.78, 1.0)}));
        p.reach(R, {.at = at(R, {hx(t), hy(t), hz(t)}, p.size), .space = "world", .point = "grip", .elbow = {lerp(1, 0.5, k), lerp(0.1, -0.4, k), -0.35}});
        // level at the mark; swung over by the wrist: the thumb goes down ahead, the hook comes up over the hand
        p.grip(R, {.up = unit({0.05 * (1 - done), -sin(a) + 0.06, cos(a)}), .fwd = unit({0, cos(a), sin(a)})});
        p.arm(L, {.raise = lerp(REST.raise, -8, back) - 40 * k * (1 - done), .swing = -36 * k * (1 - done), .fwd = 70 * back, .twist = -8 * k, .elbow = lerp(REST.elbow, 12, back) + 50 * k * (1 - done)});
        p.fingers(L, 0.4).fingers(R, 0.9);
        p.foot(L, {.x = 0.06, .y = lift(t), .z = step(t), .yaw = 8});
        p.foot(R, {.x = -0.07, .y = 0, .z = -0.04 - 0.14 * back, .pitch = 40 * k * (1 - done), .yaw = 30});
      };
    }()};

  d["Falcon"] = {.label = "Bear a falcon on the fist", .group = "Act", .duration = 7, .loop = true,
    .fn = [] {
      // the gloved fist held out from the body as a perch; the bird looks about, opens its wings and settles, and whoever has
      // it leans off from the wings and then strokes its breast with the back of a finger
      const auto weight = shifts(7, {{2.5, -1}, {6, 1}});
      const auto eyes = looks(7, {{0, 16, 5}, {1.4, -24, -3}, {2.4, 16, 6}, {5.9, 4, 0}});
      return [=](Pose& p, double t, double u) {
        const double w = wings(t), s = pulse(t, 4.35, 4.95, 5.7, 6.3), br = breath(u, 2), jolt = 0.012 * w * sin(t * 26);
        stand(p);
        shiftWith(p, weight(u));
        p.spine(1.5 + 0.8 * br, -3 - 4 * w + 6 * s, -4 * w);
        p.head(4, 0, -3 * w);
        p.arm(L, rest({.shrug = 4 + 3 * w}));
        p.reach(L, {.at = {0.17 + 0.03 * w, -0.06 + 0.006 * br - 0.012 * w + jolt, 0.36 + 0.03 * w}, .space = "body", .point = "grip", .elbow = {0.8, -1, -0.2}});
        p.grip(L, {.up = unit({0.04 * w, 1, 0.05}), .fwd = unit({-0.5, 0, 0.86})});
        p.fingers(L, 0.95);
        p.arm(R, rest({.shrug = 3 * s}));
        p.reach(R, {.at = mix3({0.1, -0.34, 0.1}, {-0.075, 0.12 + 0.035 * sin((t - 4.95) * 7) * s, 0.43}, s), .space = "body", .point = "pinch", .elbow = {0.9, -0.7, 0}, .roll = 20, .mix = s});
        p.fingers(R, 0.45 + 0.2 * s, lerp(0.4, 0.2, s), 0.5);
        lookWith(p, eyes(u), 0.4, 0);
      };
    }()};

  d["Pole"] = {.label = "Pole a boat", .group = "Work", .duration = 3.4, .loop = true,
    .fn = [] {
      // standing in the stern with the pole on the right: drawn up hand over the shoulder, let down plumb to the bed, leaned
      // on down and back until the boat has gone from it, and freed with a twist
      constexpr double drop = TRADES.Pole.drop, push = TRADES.Pole.push, off = TRADES.Pole.off;
      const Curve hy = curve({{0, 1.18}, {0.55, 1.5}, {drop, 1.52}, {push, 1.26}, {1.9, 1.02}, {off, 0.86}, {3.05, 0.94}, {3.4, 1.18}}), hz = curve({{0, 0.12}, {0.55, 0.3}, {drop, 0.33}, {push, 0.32}, {1.9, 0.16}, {off, 0.02}, {3.05, 0.02}, {3.4, 0.12}});
      const Curve tilt = curve({{0, 0.16}, {0.55, 0.02}, {drop, 0}, {push, 0.02}, {1.9, 0.24}, {off, 0.42}, {3.05, 0.34}, {3.4, 0.16}});
      return [=](Pose& p, double t) {
        const double f = pulse(t, push - 0.05, 1.7, 2.3, off + 0.1), q = 0.33, up = pulse(t, 0.1, 0.6, drop, push);
        const V3 pole = unit({0.03, 1, tilt(t)}), fist = {-0.31, hy(t), hz(t)};
        p.hips(-0.02 - 0.02 * f, -0.035 - 0.075 * f, 0.02 - 0.03 * f, 3 + 15 * f, -12 - 8 * f, 0);
        p.spine(3 + 17 * f - 4 * up, -9 - 6 * f, -2);
        p.head(-2 - 16 * f, 17 + 10 * f, 0);
        p.arm(R, rest({.shrug = 5 * up + 2}));
        constexpr double k = 1 / 0.963;
        p.reach(R, {.at = {-fist[0] * k, fist[1] * k, fist[2] * k}, .space = "world", .point = "grip", .elbow = {1, -0.6, -0.6}});
        p.grip(R, {.up = pole, .fwd = unit({0.35, 0, 1})});
        p.fingers(R, 0.95);
        // the other hand above it on the pole, across the body
        p.arm(L, rest({.shrug = 4 + 5 * up}));
        p.reach(L, {.at = {(fist[0] + pole[0] * q + 0.004) / 0.963, (fist[1] + pole[1] * q) / 0.963, (fist[2] + pole[2] * q) / 0.963}, .space = "world", .point = "grip", .along = pole, .elbow = {0.6, -0.6, 0.6}});
        p.fingers(L, 0.95);
        p.foot(L, {.x = 0.14, .z = 0.16, .yaw = 14});
        p.foot(R, {.x = -0.13, .z = -0.17, .pitch = 8 * f, .yaw = 30});
      };
    }()};

  d["Steer"] = {.label = "Steer by a tiller", .group = "Act", .duration = 8, .loop = true,
    .fn = [] {
      // stood before the rudder with the tiller in the right fist behind the hip: small corrections, the knees giving as the
      // boat does, the eyes ahead and up at the sail
      const auto eyes = looks(8, {{0, 0, 0}, {2.2, 9, -20}, {3.4, 0, 0}, {5.6, -30, 0}, {6.7, 0, 2}});
      return [=](Pose& p, double, double u) {
        const double k = helm(u), a = u * TAU, sway = sin(a), heave = sin(2 * a + 0.8), th = k * TILLER.over * DEG, br = breath(u, 2);
        p.hips(0.018 * sway, -0.03 - 0.008 * heave, 0.0, 1 + 1.5 * heave, -9 + 5 * k, 1.8 * sway);
        p.spine(2 + 0.8 * br - 1.5 * heave, -4 + 5 * k, -2.6 * sway);
        p.head(-2, 12 - 9 * k, 0.8 * sway);
        const double far = TILLER.length - 0.03;
        const V3 fist = {RUDDER[0] + far * sin(th), TILLER.tall, RUDDER[2] + far * cos(th)};
        p.arm(R, rest({.shrug = 2}));
        p.reach(R, {.at = {-fist[0] / 0.963, (fist[1] + 0.006) / 0.963, fist[2] / 0.963}, .space = "world", .point = "grip", .along = {sin(th), 0.05, cos(th)}, .elbow = {1, -0.1, -0.9}});
        p.fingers(R, 0.92);
        p.arm(L, rest({.raise = REST.raise - 2 + 2 * sway, .elbow = 16}));
        p.fingers(L, 0.35);
        p.foot(L, {.x = 0.17, .z = 0.05, .yaw = 16});
        p.foot(R, {.x = -0.15, .z = -0.03, .yaw = 22});
        lookWith(p, eyes(u), 0.6, 0);
      };
    }()};
}

}  // namespace

const Named<ClipDef>& TRADE_CLIPS() {
  static const Named<ClipDef> all = [] {
    Named<ClipDef> d;
    workshop(d);
    outdoors(d);
    return d;
  }();
  return all;
}

/** What is done to the parts of the things in them. */
const Named<List<GunWork>>& TRADE_PARTS() {
  static const Named<List<GunWork>> all = [] {
    const auto trap = beats(26, 5.2, [](double u) { return jaws(u * 5.2); }), wing = beats(84, 7, [](double u) { return wings(u * 7); });
    const Curve head = curve({{0, 0}, {0.8, 0}, {1.05, 0.9}, {1.9, 0.9}, {2.1, -0.5}, {2.6, -0.5}, {2.8, 0}, {4.4, 0}, {4.7, 0.35}, {6.2, 0.35}, {6.5, 0}, {7, 0}});
    return Named<List<GunWork>>{
      {"Churn", {{.prop = "churn", .part = "dash", .keys = beats(32, TRADES.Churn.beat * 2, [](double u) { return dash(mod(u * 2, 1)); })}}},
      {"Winnow", {{.prop = "winnowbasket", .part = "grain", .keys = beats(20, 1.5, flown)}}},
      {"Bore", {{.prop = "brace", .part = "crank", .keys = {{0, 0}, {2.4, 2}}}}},
      {"Weave", {{.prop = "loom", .part = "rod", .keys = beats(24, 4, [](double u) { return shed(u * 4); })}}},
      {"ThrowPot", {{.prop = "potterswheel", .part = "wheel", .keys = {{0, 0}, {6, 9}}}, {.prop = "potterswheel", .part = "wall", .keys = beats(30, 6, wall)}}},
      {"SetTrap", {{.prop = "jawtrap", .part = "near", .keys = trap}, {.prop = "jawtrap", .part = "far", .keys = trap}}},
      {"Atlatl", {{.prop = "atlatl", .part = "dart", .keys = beats(17, 1.7, [](double u) { return clamp(swing(u * 1.7) / 80, -0.05, 1); }), .gone = {{TRADES.Atlatl.launch, 1.62}}}}},
      {"Falcon", {{.prop = "falcon", .part = "head", .keys = beats(28, 7, [=](double u) { return head(u * 7); })}, {.prop = "falcon", .part = "left", .keys = wing}, {.prop = "falcon", .part = "right", .keys = wing}}},
      {"Steer", {{.prop = "tiller", .part = "bar", .keys = beats(24, 8, helm)}}},
    };
  }();
  return all;
}

/** What stands where it is done. */
const Named<List<ClipPlace>>& TRADE_PLACES() {
  static const Named<List<ClipPlace>> all{
    {"Churn", {{.thing = "floor: the churn, between the feet and a step ahead", .at = TUN, .prop = "churn"}}},
    {"Plough", {{.thing = "the plough: the ground under the ends of its handles; it goes along, and the beasts before it", .at = {0, 0, 0.36}, .prop = "plough", .made = ClipPlace::Made{.tall = PLOUGH.tall}, .body = true, .goes = true}}},
    {"Bore", {{.thing = "a beam on low trestles: where the bit goes in, 0.56 m up", .at = BEAM}}},
    {"Plane", {{.thing = "bench: the board that is planed, the middle of the stroke, its face 0.93 m up", .at = {-0.07, 0.93, 0.5}}}},
    {"File", {{.thing = "bench: the work in the vice, its top 0.99 m up", .at = {-0.01, 0.99, 0.4}}}},
    {"Weave", {{.thing = "floor: the loom, its threads across the front of whoever weaves", .at = FRAME, .prop = "loom"}}},
    {"ThrowPot", {{.thing = "floor: the potter's wheel, between the knees", .at = WHEEL, .prop = "potterswheel"}}},
    {"Pan", {{.thing = "the water of a stream, its face a hand over the ground the knees are on", .at = {0, 0.24, 0.5}}}},
    {"SetTrap", {{.thing = "ground: the trap that is set", .at = TRAP, .prop = "jawtrap"}}},
    {"Pole", {{.thing = "the boards of a boat, the feet on them; the water goes by on the right, its bed a metre and more below", .at = {0, 0, 0}}}},
    {"Steer", {{.thing = "the rudder: its post at the stern, the tiller ahead of it into the hand", .at = RUDDER, .prop = "tiller", .made = ClipPlace::Made{.tall = TILLER.tall}, .body = true}}},
    {"Spin", {{.thing = "the belt at the left hip: the distaff stuck in it, its wool beside the hand that takes from it", .at = {0.15, 0.93, 0.115}, .prop = "distaff", .up = V3{0.2, 0.96, 0.19}, .body = true, .goes = true}}},
    {"Milk", {{.thing = "ground: the stool, under the one who milks", .at = {0, 0, -0.08}, .prop = "milkingstool", .made = ClipPlace::Made{.tall = 0.33}, .body = true}}},
  };
  return all;
}

/** Their moments. */
const Named<List<ClipMark>>& TRADE_MARKS() {
  static const Named<List<ClipMark>> all{
    {"SetTrap", {{TRADES.Trap.grab, "reach", RightHand}, {TRADES.Trap.grab, "reach", LeftHand}, {TRADES.Trap.off, "release", RightHand}, {TRADES.Trap.off, "release", LeftHand}}},
    {"Atlatl", {{0.64, "step", LeftFoot}, {TRADES.Atlatl.launch, "launch", RightHand}, {1.42, "step", LeftFoot}}},
  };
  return all;
}

}  // namespace fx::anim
