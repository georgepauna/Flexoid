#include "hearth.h"

#include "../core/math.h"
#include "../props/desk.h"
#include "../props/home.h"
#include "../props/kitchen.h"
#include "chores.h"
#include "living.h"
#include "rites.h"
#include "story.h"

/**
 * What is done in a house and has not been posed elsewhere: cloth washed, ironed and dusted over, wool spun and knitted,
 * hair combed and a chin shaved, a child rocked, tea drunk from a saucer, a bell rung, a paper sealed, meal ground on the
 * floor, a picture painted. Each is posed to its thing of the library's (`props/home.cpp`, `props/kitchen.cpp`,
 * `props/desk.cpp`), and where one of those stands is said in `HEARTH_PLACES`.
 */
namespace fx::anim {
namespace {

using props::EASEL;
using props::IRON;
using props::QUERN;
using props::SPINDLE;
using props::STAMP;
using props::TEACUP;

/** The wash tub before whoever washes; the board in it, its top leant on the near side: where its feet are, and (below) the way up it and out of it. */
constexpr V3 TUB = {0, 0, 0.56}, BOARD = {0, 0.475, 0.635};
V3 boardUp() { return unit({0, 0.66, -0.75}); }
V3 boardOut() { return unit({0, 0.75, 0.66}); }
/** The quern before the knees, and the rubbing stone's two ends of its way: the middle of its top. */
constexpr V3 STONE = {0, 0, 0.56};
/** The easel's foot, and where the palette is held. */
constexpr V3 STANDS = {-0.06, 0, 0.7};
/** Where the ink pad and the paper of `Stamp` lie on the table, to the left and ahead. */
constexpr V3 PAD = {-0.27, 0.9, 0.36}, PAPER = {-0.03, 0.9, 0.42};
/** The shelf that is dusted: the middle of its edge. */
constexpr V3 SHELF = {0, 1.32, 0.5};

/** The clips of cloth, wool and hair. */
void linen(Named<ClipDef>& d) {
  d["Iron"] = {.label = "Iron", .group = "Work", .duration = 4, .loop = true,
    .fn = [] {
      // cloth on a table: the iron pushed away with some weight on it, drawn back lighter, pushed away again further to the
      // left; then lifted clear and brought round while the other hand smooths the cloth where it goes next
      const Curve out = curve({{0, 0}, {0.2, 1}, {0.36, 0.25}, {0.56, 1.12}, {0.68, 1.08}, {0.86, 0.1}, {1, 0}}, true);
      const Curve over = curve({{0, 0}, {0.2, 0.15}, {0.36, 0.45}, {0.56, 0.95}, {0.68, 1}, {0.9, 0.05}, {1, 0}}, true);
      const Curve smooth = curve({{0, 0}, {0.3, 0}, {0.6, -0.15}, {0.7, 0.2}, {0.84, 1}, {1, 0}}, true);
      return [=](Pose& p, double, double u) {
        const double k = out(u), x = over(u), up = pulse(u, 0.66, 0.74, 0.86, 0.95), s = smooth(u), dy = tableAt(p.work()), K = p.size;
        const double press = (1 - up) * smoothstep(-0.1, 0.5, k), big = clamp((K - 0.963) / 0.11 - dy / 0.085, -1, 2.6);
        p.hips(0.015 - 0.03 * x, -0.035 - 0.012 * press - 0.03 * max(0, big), -0.015 + 0.03 * k, 4 + 3 * k + 3 * big, 4 - 6 * x, 0);
        p.spine(9 + 6 * k * (1 - 0.6 * up) + 8 * big, 3 - 6 * x, 0);
        p.head(19 - 3 * k, -6 + 10 * x + 5 * up, 0);
        const V3 iron = {-0.2 + 0.2 * x, 0.918 + dy + IRON.sole + 0.055 * up, 0.33 + 0.17 * k};
        p.arm(R, rest({.shrug = 3 + 4 * press + 3 * up}));
        p.reach(R, {.at = at(R, iron, K), .space = "world", .point = "grip", .elbow = {0.9, -0.3, -0.4}, .roll = -20});
        p.grip(R, {.up = unit({0.5 - 0.25 * x, 0.05 * up, 0.85}), .fwd = {0, -1, 0.05 * up}});
        p.fingers(R, 0.92);
        // the other hand flat on the cloth, out of the way of it, and smoothing ahead of it
        p.arm(L, rest({.shrug = 4, .wrist = V3{-58, 0, 0}}));
        p.reach(L, {.at = at(L, {0.26 + 0.05 * x - 0.02 * s, 0.93 + dy + 0.012 * sin(PI * clamp(s, 0, 1)), 0.33 + 0.12 * s}, K), .space = "world", .point = "grip", .elbow = {0.9, -0.5, -0.3}, .roll = -85});
        p.fingers(L, 0.08);
        p.foot(L, {.x = 0.1, .z = 0.06, .yaw = 14});
        p.foot(R, {.x = -0.1, .z = -0.06, .yaw = 20});
      };
    }()};

  d["Spin"] = {.label = "Spin with a drop spindle", .group = "Work", .duration = 5, .loop = true,
    .fn = [] {
      // the wool held up in the left hand, the spindle hanging from it on its thread: the right hand twirls the top of the stick
      // and lets go, comes up to the wool and draws it out thinner, a pull and another, while the spindle sinks; and down to twirl again
      const Curve down = curve({{0, 1}, {0.1, 1}, {0.32, 0}, {0.8, 0.06}, {0.97, 1}, {1, 1}}, true);
      const Curve draw = curve({{0, 0}, {0.3, 0}, {0.42, 1}, {0.48, 0.1}, {0.6, 1}, {0.66, 0.1}, {0.78, 1}, {0.84, 0.2}, {1, 0}}, true);
      const auto eyes = looks(5, {{0, 4, -20}, {1.4, 2, 2}, {4.1, 4, -20}});
      const auto weight = shifts(5, {{0, -0.5}, {2.4, 0.4}, {4.4, -0.5}});
      return [=](Pose& p, double t, double u) {
        const double low = clamp(down(u), 0, 1), w = draw(u) * (1 - low), K = p.size, twirl = pulse(u, 0.0, 0.05, 0.07, 0.12);
        // (the fist with the wool: as high over the floor as the thread is long and a hand more, on anyone)
        const V3 wool = {0.12, 1.44 * max(0.86, K) + 0.012 * sin(u * TAU), 0.31};
        stand(p);
        p.spine(1 + 3 * low, 1 + 2 * low, 0);
        p.head(3 + 8 * low, 3, 0);
        p.arm(L, rest({.shrug = 8}));
        p.reach(L, {.at = at(L, wool, K), .space = "world", .point = "grip", .elbow = {0.9, -0.6, -0.1}, .roll = 10});
        p.grip(L, {.up = {-0.6, 0.45, 0.65}, .fwd = {0, -0.8, 0.55}});
        p.fingers(L, 0.62);
        // at the stick's own top, and at the thread under the wool, which it draws a finger's length down
        const V3 stick = {wool[0] - 0.012, wool[1] - (SPINDLE.foot - 0.245), wool[2] + 0.004}, thread = {wool[0] - 0.01, wool[1] - 0.075 - 0.075 * w, wool[2] + 0.004};
        p.arm(R, rest({.shrug = 6 * (1 - low), .wrist = V3{-6, -14 * twirl, 0}}));
        p.reach(R, {.at = at(R, mix3(thread, stick, low), K), .space = "world", .point = "pinch", .elbow = {0.9, -0.7 + 0.2 * low, -0.2}, .roll = lerp(-4, 14 + 40 * twirl, low)});
        p.fingers(R, 0.62, 0.55, 0.45);
        shiftWith(p, weight(t), 0.008);
        lookWith(p, eyes(u), 0.2, 0);
      };
    }()};

  d["Knit"] = {.label = "Knit, seated", .group = "Work", .duration = 6.4, .loop = true,
    .fn = [] {
      // eight stitches, seated: the right needle in under the left one, round with the yarn, through and off, small and even;
      // the hands go on by themselves while the eyes leave them for somebody across the room, and come back to count
      const auto eyes = looks(6.4, {{0, 0, 0}, {2.9, 16, 24}, {4.9, 1, 1}});
      return [=](Pose& p, double, double u) {
        const double seat = 0.512, n = u * 8 * TAU, a = sin(n), b = cos(n), off = max(0, sin(n - 0.6)), br = breath(u, 2);
        p.hips(0, -seat + 0.03, -0.09, -3, 0, 0);
        p.spine(7 + 0.7 * br, 0, 0);
        p.head(23, 0, 0);
        // the two points meet before the breastbone: a fist each side and lower (as far apart for anyone: the needles are as long)
        const double x = 0.112 / p.size;
        p.arm(L, rest({.shrug = 3}));
        p.reach(L, {.at = {x + 0.004 * a, -0.17 + 0.003 * br, 0.27}, .space = "body", .point = "grip", .elbow = {0.8, -0.9, -0.1}, .roll = 10});
        p.grip(L, {.up = unit({-0.72, 0.36, 0.5 + 0.03 * a}), .fwd = unit({0.1, -0.9, 0.42})});
        p.arm(R, rest({.shrug = 3}));
        p.reach(R, {.at = {x - 0.008 + 0.013 * off, -0.165 - 0.012 * b, 0.268 + 0.016 * a}, .space = "body", .point = "grip", .elbow = {0.8, -0.9, -0.1}, .roll = 10});
        p.grip(R, {.up = unit({0.7, 0.42 - 0.1 * b, 0.42 + 0.12 * a}), .fwd = unit({-0.1, -0.8, 0.5})});
        p.fingers(both, 0.9);
        p.foot(L, {.x = 0.1, .z = seat - 0.1, .yaw = 8});
        p.foot(R, {.x = -0.095, .z = seat - 0.02, .yaw = 8});
        lookWith(p, eyes(u), 0.12, 0);
      };
    }()};

  d["Comb"] = {.label = "Comb the hair", .group = "Act", .duration = 4.2, .loop = true,
    .fn = [] {
      // three strokes from the brow back over the crown to the nape, each a little further to the side, the head leant to meet
      // the comb; the other hand comes after the last and lays the hair flat
      constexpr V3 T = {0, 1.2, 2.4}, FROM = {0.03, 0.055, 0.088}, TO = {0.055, 0.088, 0.03};
      constexpr double S = 1.02;
      const Curve palm = curve({{0, 0}, {2.7, 0}, {3.25, 1}, {3.75, 1}, {4.2, 0}});
      return [=](Pose& p, double t, double u) {
        const int i = t < T[1] ? 0 : t < T[2] ? 1 : 2;
        const double v = clamp((t - T[i]) / S, 0, 1.18), k = smoothstep(0.16, 0.92, v), home = smoothstep(1.0, 1.18, v), next = i == 2 ? smoothstep(2.4 + S, 4.15, t) : home;
        const double side = lerp(FROM[i], TO[i], next), g = k * (1 - next), off = smoothstep(0, 0.14, v) * (1 - smoothstep(0.94, 1.06, v)), br = breath(u, 1), pal = palm(t);
        weigh(p, 0.35);
        p.spine(1 + 0.6 * br, 1, 0);
        p.head(2 + 9 * g - 3 * pal, -3 + 4 * pal, 4 + 5 * g * off - 8 * pal);
        // round the skull from over the brow to the nape, `a` about the head's own middle; off it by a hand's breadth between strokes
        const double a = lerp(38, 172, g) * DEG, r = 0.142 + 0.04 * (1 - off), c = cos(a), s = sin(a);
        const V3 n = unit({side * 1.6, s, c}), spot = {side + 0.05, 0.085 + r * s * 0.94, 0.018 + r * c};
        p.arm(R, rest({.shrug = 10 - 4 * g}));
        // the comb lies across the head: its end in the fist, out to the arm's side
        p.reach(R, {.at = {spot[0] + 0.07, spot[1], spot[2]}, .space = "head", .point = "grip", .elbow = {1, 0.1 - 0.1 * g, 0.1 + 0.25 * g}, .roll = 10});
        p.grip(R, {.up = unit({0.94, 0.18 - 0.1 * g, -0.1}), .fwd = {-0.12, -n[1], -n[2]}});
        p.fingers(R, 0.92);
        p.arm(L, rest({.shrug = 8 * pal, .wrist = V3{-14 * pal, 0, 0}}));
        p.reach(L, {.at = {0.115 + 0.02 * (1 - pal), 0.13 - 0.05 * smoothstep(3.2, 3.75, t), -0.03 * smoothstep(3.2, 3.75, t)}, .space = "head", .point = "grip", .elbow = {1, -0.3, 0}, .roll = 20, .mix = pal});
        p.fingers(L, lerp(0.3, 0.14, pal));
      };
    }()};

  d["Shave"] = {.label = "Shave with a razor", .group = "Act", .duration = 6, .loop = true,
    .fn = [] {
      // a glass held up in the left hand, the chin turned to it: two strokes down the cheek, one up under the jaw with the head
      // back, and the blade flicked clean at arm's length before it starts again
      const Curve y = curve({{0, 0.02}, {0.5, 0.03}, {1.35, -0.062}, {1.6, -0.03}, {1.95, 0.026}, {2.8, -0.066}, {3.05, -0.1}, {3.4, -0.125}, {4.25, -0.075}, {4.5, -0.1}, {6, 0.02}});
      const Curve x = curve({{0, 0.085}, {0.5, 0.078}, {1.35, 0.06}, {1.6, 0.1}, {1.95, 0.066}, {2.8, 0.042}, {3.05, 0.08}, {3.4, 0.036}, {4.25, 0.036}, {4.6, 0.1}, {6, 0.085}});
      const Curve tilt = curve({{0, 0}, {2.9, 0}, {3.35, 1}, {4.3, 1}, {4.8, 0}, {6, 0}});
      const Curve flick = curve({{0, 0}, {4.45, 0}, {4.95, 1}, {5.05, 1.1}, {5.15, 0.96}, {5.3, 1.05}, {5.45, 0.9}, {6, 0}});
      return [=](Pose& p, double t, double u) {
        const double k = clamp(pulse(t, 0.3, 0.5, 1.35, 1.55) + pulse(t, 1.75, 1.95, 2.8, 3.0) + pulse(t, 3.2, 3.4, 4.25, 4.45), 0, 1);
        const double h = tilt(t), f = clamp(flick(t), 0, 1.2), snap = pulse(t, 4.96, 5.04, 5.06, 5.2), br = breath(u, 2);
        weigh(p, -0.35);
        p.spine(1 + 0.5 * br, -2, 0);
        p.head(2 - 17 * h + 7 * f, 11 * (1 - h) * (1 - f) + 3, 2 - 4 * h);
        // the glass, before the face and a little below the eyes
        p.arm(L, rest({.shrug = 5}));
        p.reach(L, {.at = {0.13, 0.17, 0.4}, .space = "body", .point = "grip", .elbow = {0.8, -0.9, 0}, .roll = 10});
        p.grip(L, {.up = unit({-0.16, 0.96, 0.1}), .fwd = unit({-0.3, 0.12, -1})});
        p.fingers(L, 0.9);
        // the blade is past the thumb: the fist out beside the jaw and below, its edge to the skin
        const V3 cheek = {x(t) + 0.085 + 0.03 * (1 - k), y(t) - 0.028 - 0.03 * h, 0.09 - 0.03 * h + 0.03 * (1 - k)};
        p.arm(R, rest({.shrug = 8 * (1 - f)}));
        p.reach(R, {.at = mix3(cheek, {0.27, -0.33 + 0.03 * snap, 0.3}, clamp(f, 0, 1)), .space = "head", .point = "grip", .elbow = {1, -0.4 - 0.5 * f, 0}, .roll = 10});
        p.grip(R, {.up = unit(mix3({0.78, 0.5 + 0.3 * h, 0.3}, {0.2, 0.1 - 0.7 * snap, 0.95}, clamp(f, 0, 1))), .fwd = unit(mix3({-0.35, -0.75 + 1.5 * h, -0.4}, {0, -0.95, 0}, clamp(f, 0, 1)))});
        p.fingers(R, 0.86);
      };
    }()};
}

/** The clips of the parlour and the desk. */
void parlour(Named<ClipDef>& d) {
  d["RingBell"] = {.label = "Ring a hand bell", .group = "Act", .duration = 1, .loop = true,
    .fn = [](Pose& p, double, double u) {
      // before the shoulder, bell up and bell down with a turn of the wrist: the clapper lands as each turn stops
      const double a = u * TAU, k = cos(a), after = cos(a - 0.5);
      weigh(p, 0.3);
      p.spine(-1 + 1.2 * after, -4 + 1.5 * after, 0);
      p.head(-3, 5 - after, 0);
      p.arm(L, rest({.raise = -72 + 1.5 * after}));
      p.arm(R, rest({.shrug = 7 + 2 * k}));
      p.reach(R, {.at = {0.19, 0.06 + 0.055 * after, 0.37 - 0.02 * k}, .space = "body", .point = "grip", .elbow = {0.9, -0.7, 0}, .roll = 10});
      const double e = lerp(-24, 58, 0.5 + 0.5 * k) * DEG;
      p.grip(R, {.up = {-0.12, sin(e), cos(e)}, .fwd = {0, -cos(e), sin(e)}});
      p.fingers(R, 0.95).fingers(L, 0.3);
    }};

  d["Cradle"] = {.label = "Rock a baby", .group = "Act", .duration = 5.6, .loop = true,
    .fn = [] {
      // the child along both forearms, its head in the crook of the left elbow: rocked from foot to foot with a bend of the
      // knees at each end, the face bent over it; a look up, and down again
      const auto eyes = looks(5.6, {{0, 4, 0}, {3.1, -14, 24}, {4.3, 4, 0}});
      return [=](Pose& p, double, double u) {
        const double a = u * 2 * TAU, s = sin(a), after = sin(a - 0.6), dip = 0.5 - 0.5 * cos(2 * a), br = breath(u, 2);
        stand(p);
        p.hips(0.048 * s, -0.03 - 0.014 * (1 - dip), -0.012, -3, 3 * after, 1.8 * s);
        p.spine(-1 + 0.6 * br, 3 * after, -1.6 * s);
        p.head(21, 9, 5);
        p.arm(L, rest({.shrug = 5, .wrist = V3{16, 0, 0}}));
        p.arm(R, rest({.shrug = 4, .wrist = V3{22, 0, 0}}));
        // (one arm under the length of it, the hand at its hip; the other from the feet up, that hand on the band)
        p.reach(L, {.at = {0.035, -0.262, 0.255}, .elbow = {0.9, -0.5, -0.1}, .roll = 72});
        p.reach(R, {.at = {0.075, -0.19, 0.335}, .elbow = {0.9, -0.6, -0.1}, .roll = 40});
        p.fingers(L, 0.34).fingers(R, 0.36);
        lookWith(p, eyes(u), 0.15, 0);
      };
    }()};

  d["Stamp"] = {.label = "Stamp a paper", .group = "Act", .duration = 2.8, .loop = true,
    .fn = [] {
      // at a counter: the stamp on the ink pad and off it, over to the paper and down with the shoulder on it, a rock to and fro,
      // off; and the left hand puts the paper by and slides the next one under
      constexpr auto T = HEARTH.Stamp;
      const Curve over = curve({{0, 0}, {T.ink + 0.1, 0}, {1.2, 1}, {T.off + 0.12, 1}, {2.5, 0}, {2.8, 0}});
      const Curve low = curve({{0, 0.3}, {0.32, 0.75}, {T.ink, 1.02}, {T.ink + 0.14, 1}, {0.88, 0.1}, {1.08, -0.4}, {1.2, -0.48}, {T.down, 1.02}, {T.off, 1}, {1.98, 0.12}, {2.4, 0.1}, {2.8, 0.3}});
      const Curve slide = curve({{0, 0}, {1.8, 0}, {2.12, 1}, {T.next, 1}, {2.66, 0}, {2.8, 0}});
      return [=](Pose& p, double t) {
        const double o = clamp(over(t), 0, 1), down = low(t), s = slide(t), bear = pulse(t, T.down - 0.04, T.down + 0.05, T.off - 0.06, T.off + 0.06), dy = tableAt(p.work()), K = p.size;
        const double big = clamp((K - 0.963) / 0.11 - dy / 0.085, -1, 2.6), rock = bear * sin((t - T.down) * 21);
        p.hips(0.01 - 0.02 * (1 - o), -0.035 - 0.014 * bear - 0.03 * max(0, big), -0.01, 4 + 2 * bear + 3 * big, -5 + 5 * o, 0);
        p.spine(10 + 5 * bear + 8 * big, -4 + 5 * o, 0);
        p.head(18 + 2 * bear, -9 + 13 * o, 0);
        const V3 spot = mix3(PAD, PAPER, o);
        const double lift = 0.12 * (1 - down) + 0.03 * sin(PI * o);
        p.arm(R, rest({.shrug = 4 + 5 * (1 - down)}));
        p.reach(R, {.at = at(R, {spot[0], spot[1] + dy + STAMP + 0.012 + max(0, lift), spot[2]}, K), .space = "world", .point = "grip", .elbow = {0.9, -0.2, -0.4}, .roll = 10});
        p.grip(R, {.up = unit({0.04 * rock, 1, -0.05 + 0.05 * rock}), .fwd = {0.35, 0, 0.94}});
        p.fingers(R, 0.92);
        p.arm(L, rest({.shrug = 4, .wrist = V3{-56, 0, 0}}));
        p.reach(L, {.at = at(L, {0.13 + 0.12 * s, 0.93 + dy + 0.014 * sin(PI * clamp(s, 0, 1)), 0.38 - 0.03 * s}, K), .space = "world", .point = "grip", .elbow = {0.9, -0.5, -0.3}, .roll = -85});
        p.fingers(L, 0.1);
        p.foot(L, {.x = 0.1, .z = 0.04, .yaw = 16});
        p.foot(R, {.x = -0.1, .z = -0.04, .yaw = 18});
      };
    }()};

  d["PaintPicture"] = {.label = "Paint at an easel", .group = "Work", .duration = 9, .loop = true,
    .fn = [] {
      // the brush to the palette and round in the colour, up to the canvas for three strokes of it, a dab; then back a little
      // with the head on one side to see what it looks like, a breath, and to the palette again
      constexpr auto T = HEARTH.Paint;
      const Curve go = curve({{0, 0}, {T.dab + 0.5, 0}, {T.stroke + 0.2, 1}, {T.away, 1}, {T.away + 0.8, 0.35}, {7.7, 0.3}, {8.5, 0}, {9, 0}});
      const Curve px = curve({{0, 0}, {T.stroke, -0.1}, {2.5, 0.1}, {2.75, 0.06}, {3.5, -0.12}, {3.8, -0.1}, {4.35, 0.02}, {4.6, 0.0}, {T.away, 0.0}, {9, 0}});
      const Curve py = curve({{0, 0}, {T.stroke, 0.07}, {2.5, 0.09}, {2.75, 0.03}, {3.5, 0.02}, {3.8, -0.05}, {4.35, -0.04}, {4.6, 0.05}, {T.away, 0.05}, {9, 0}});
      const Curve back = curve({{0, 0}, {T.away - 0.1, 0}, {T.away + 0.9, 1}, {7.5, 1}, {8.3, 0}, {9, 0}});
      const double lean = EASEL.lean * DEG;
      const V3 n = {0, sin(lean), -cos(lean)}, upC = {0, cos(lean), sin(lean)};
      return [=](Pose& p, double t, double u) {
        const double g = clamp(go(t), 0, 1), k = clamp(pulse(t, 1.75, 1.88, 2.44, 2.56) + pulse(t, 2.78, 2.9, 3.44, 3.56) + pulse(t, 3.84, 3.94, 4.3, 4.42) + pulse(t, 4.6, 4.68, 4.74, 4.84), 0, 1);
        const double b = back(t), K = p.size, br = breath(u, 3), mixing = pulse(t, 0.15, 0.4, T.dab + 0.3, T.dab + 0.5);
        // (a small painter stands closer to it)
        const double near = 0.27 * clamp((0.98 - K) / 0.266, 0, 1.2);
        weigh(p, lerp(0.35, -0.5, b));
        p.hips(0.02 - 0.05 * b, -0.022, near + 0.012 * g - 0.045 * b, 0, -4 + 5 * g, 0);
        p.foot(L, {.x = 0.075, .z = near + 0.03, .yaw = 12});
        p.foot(R, {.x = -0.075, .z = near - 0.03, .yaw = 14});
        p.spine(2 + 3 * g - 4 * b + 0.5 * br, -4 + 6 * g, -2 * b);
        p.head(19 - 17 * g + 1 - 18 * b * (1 - g), 14 * (1 - g) * (1 - b), -9 * b);
        // the palette on the left hand before the ribs, its face up and a little to the eyes
        p.arm(L, rest({.shrug = 3, .wrist = V3{6, 0, 0}}));
        p.reach(L, {.at = {0.13, -0.17, 0.27}, .space = "body", .point = "grip", .elbow = {0.9, -0.8, -0.2}, .roll = 60});
        p.grip(L, {.up = unit({-0.35, 0.16, 0.92}), .fwd = unit({-0.2, 0.95, -0.24})});
        p.fingers(L, 0.42);
        // the brush's point: on the palette, going round; on the canvas, a stroke at a time
        const double swirl = mixing * 0.013, x = STANDS[0] + px(t), y = py(t), gap = 0.004 + 0.045 * (1 - k);
        const V3 well = {0.07 * K + swirl * cos(t * 11), 1.05 * K + 0.008 + 0.03 * (1 - mixing), (near * 0.87 + 0.355) * K + swirl * sin(t * 11)};
        const V3 face = {x, EASEL.mid + upC[1] * y + n[1] * gap, STANDS[2] + upC[2] * y - 0.012 + n[2] * gap}, idle = {-0.2, 1.12 * K, near * 0.87 * K + 0.42};
        const V3 point = mix3(mix3(well, face, smoothstep(0, 1, g)), idle, b * (1 - smoothstep(0.5, 1, g)) * smoothstep(0.02, 0.3, b));
        p.arm(R, rest({.shrug = 3 + 4 * g, .wrist = V3{lerp(-4, -22, g), 0, 0}}));
        p.reach(R, {.at = at(R, point, K), .space = "world", .point = "pinch", .along = unit(mix3({0.25, 0.9, -0.3}, {0.3, 0.5, -0.85}, g)), .tip = V3{0, -0.095, 0}, .elbow = {0.9, -1.2, -0.1}, .roll = lerp(-28, 2, g)});
        p.fingers(R, 0.75, 0.6, 0.5);
      };
    }()};

  d["SipTea"] = {.label = "Drink tea from a saucer", .group = "Act", .duration = 6, .loop = true,
    .fn = [] {
      // the saucer in the left hand before the ribs, the cup by its ear in the right: up off it, a sip, a moment with it held
      // before the chin, and down on the saucer again, which comes a little way to meet it
      constexpr auto T = HEARTH.Tea;
      const Curve up = curve({{0, 0}, {T.lift - 0.25, 0}, {T.sip, 1}, {2.45, 1}, {2.75, 0.72}, {3.0, 0.7}, {T.down + 0.4, 0}, {6, 0}});
      const auto eyes = looks(6, {{0, 0, -4}, {1.2, 0, 0}, {2.7, 15, 6}, {4.9, 0, -4}});
      return [=](Pose& p, double t, double u) {
        const double k = clamp(up(t), 0, 1), s = pulse(t, T.sip - 0.12, T.sip + 0.22, 2.2, 2.5), br = breath(u, 2);
        weigh(p, 0.3);
        p.spine(0.6 * br - 2 * s, 0, 0);
        p.head(3 - 8 * s, 0, 0);
        const V3 saucer = {0.02, -0.12 + 0.03 * k + 0.004 * br, 0.27};
        p.arm(L, rest({.shrug = 3, .wrist = V3{8, 0, 0}}));
        p.reach(L, {.at = saucer, .space = "body", .point = "grip", .elbow = {0.9, -0.9, -0.2}, .roll = 66});
        p.grip(L, {.up = {0, 1, 0}, .fwd = {0.45, 0, 0.9}});
        p.fingers(L, 0.24, {}, -0.7);  // (the thumb back along the rim, clear of the cup)
        // the cup's foot on the ring of the saucer; and its lip to the mouth. (The cup is ahead of the fist by as much as `TEACUP` says, turned in to the middle)
        const V3 way = unit(mix3({0.86, 0, 0.5}, {0.94, 0, -0.34}, k));
        const double z = TEACUP.ahead;
        const V3 onSaucer = {-saucer[0] + z * way[0], saucer[1] - 0.004 + TEACUP.foot, saucer[2] + 0.02 - z * way[2]};
        p.arm(R, rest({.shrug = 3 + 5 * k}));
        p.reach(R, {.at = onSaucer, .space = "body", .point = "grip", .elbow = {0.9, -0.8 + 0.2 * k, 0}, .roll = 10});
        if (k > 0.001) p.reach(R, {.at = mix3({onSaucer[0], onSaucer[1] - 0.29, onSaucer[2] - 0.08}, {z * way[0] + 0.014, -0.03 + 0.014 * s, 0.046 - z * way[2]}, smoothstep(0, 1, k)), .space = "mouth", .point = "grip", .elbow = {0.9, -0.8 + 0.3 * k, 0}, .roll = 10});
        p.grip(R, {.up = unit({0.0, 1, -0.75 * s}), .fwd = unit({way[0], 0.0, way[2]})});
        p.fingers(R, 0.86);
        lookWith(p, eyes(u), 0.15, 0);
      };
    }()};
}

/** The clips of the kitchen floor and the shelves. */
void scullery(Named<ClipDef>& d) {
  d["GrindQuern"] = {.label = "Grind on a quern, kneeling", .group = "Work", .duration = 1.7, .loop = true,
    .fn = [](Pose& p, double, double u) {
      // on the knees behind the slab, both hands on the rubbing stone: pushed away with the weight of the back over it and
      // drawn home lighter
      const double s = -cos(u * TAU), lead = -cos(u * TAU + 0.4), press = max(0, sin(u * TAU)), k = 0.5 + 0.5 * s;
      const double drop = atan2(QUERN.near - QUERN.far, QUERN.length), z = lerp(-QUERN.way / 2, QUERN.way / 2, k);
      const V3 top = {0, (QUERN.near + QUERN.far) / 2 + 0.044 - z * sin(drop), STONE[2] + z * cos(drop)};
      p.hips(0, -0.5 - 0.004 * press, -0.05 + 0.045 * lead + 0.1 * clamp((0.98 - p.size) / 0.266, 0, 1.2), 41 + 3 * lead, 0, 0);
      p.spine(35 + 4 * lead, 0, 0);
      p.head(-10 - 5 * lead, 0, 0);
      for (Hand side : {L, R}) {
        const double g = side == L ? 1 : -1;
        p.arm(side, rest({.shrug = 5 + 3 * press, .wrist = V3{-42 + 8 * s, 0, 0}}));
        p.reach(side, {.at = at(side, {g * 0.075, top[1] + 0.02, top[2]}, p.size), .space = "world", .point = "grip", .elbow = {1, -0.2, -0.3}, .roll = -68});
        p.fingers(side, 0.42);
        p.foot(side, {.x = g * 0.085, .z = -0.6 + 0.1 * clamp((0.98 - p.size) / 0.266, 0, 1.2), .pitch = 75, .yaw = -g * 3});
      }
    }};

  d["WashClothes"] = {.label = "Wash clothes at a tub", .group = "Work", .duration = 3.6, .loop = true,
    .fn = [] {
      // bent over the tub, both fists in the cloth: down the board and up it, four times with the back in it; then under the
      // water with it, a turn of it there, and on to the board again
      const Curve rub = curve({{0, 0}, {0.09, 1}, {0.18, 0.06}, {0.27, 1}, {0.36, 0.06}, {0.45, 1}, {0.54, 0.06}, {0.63, 1}, {0.76, 1.5}, {0.84, 1.42}, {1, 0}}, true);
      const V3 way = boardUp(), out = boardOut();
      return [=](Pose& p, double, double u) {
        const double k = rub(u), dunk = pulse(u, 0.64, 0.75, 0.84, 0.95), s = clamp(k, 0, 1), K = p.size, big = clamp((K - 0.963) / 0.11, -1, 1.5), low = max(0, big);
        p.hips(0.01 * sin(u * TAU), -0.06 - 0.02 * s - 0.05 * low, -0.09 + 0.02 * s, 15 + 4 * s + 5 * big, 0, 0);
        p.spine(24 + 7 * s + 3 * dunk + 7 * big, 3 * dunk * sin(u * 30), 0);
        p.head(2 - 3 * s, 0, 0);
        // up the board from its feet: 0.4 m at the top of the stroke, 0.21 at the foot of it, and off it into the water
        const double up = lerp(0.41, 0.2, s);
        for (Hand side : {L, R}) {
          const double g = side == L ? 1 : -1, off = 0.055 + 0.012 * dunk * cos(u * 40) * g;
          p.arm(side, rest({.shrug = 5 + 4 * s, .wrist = V3{-34, 0, 0}}));
          const V3 cloth = {g * (0.062 + 0.01 * dunk * sin(u * 40)), BOARD[1] + way[1] * up + out[1] * off - 0.05 * dunk, BOARD[2] + way[2] * up + out[2] * off + 0.03 * dunk};
          p.reach(side, {.at = at(side, cloth, K), .space = "world", .point = "grip", .elbow = {1, -0.1, -0.4}, .roll = -58});
          p.fingers(side, 0.66);
          p.foot(side, {.x = g * 0.13, .z = -0.16 - g * 0.02, .yaw = g * 12});
        }
      };
    }()};

  d["Dust"] = {.label = "Dust a shelf", .group = "Work", .duration = 3.2, .loop = true,
    .fn = [] {
      // along the edge of a shelf at the height of the eyes with quick turns of the wrist, from one side to the other; up on
      // the toes for what stands at the back, and down again
      const Curve x = curve({{0, 0}, {0.42, 1}, {0.7, 0.72}, {1, 0}}, true);
      return [=](Pose& p, double, double u) {
        const double k = x(u), high = pulse(u, 0.46, 0.58, 0.72, 0.86), n = u * TAU * 8, f = sin(n), K = p.size;
        weigh(p, lerp(-0.4, 0.4, k) * (1 - high));
        p.hips(lerp(-0.02, 0.025, k), -0.016 + 0.05 * high, 0.01 + 0.01 * high, 1, -6 + 9 * k, 0);
        p.spine(-1 - 2 * high, -7 + 9 * k, 0);
        p.head(-6 - 6 * high, 5 - 4 * k, 0);
        for (Hand side : {L, R}) {
          const double g = side == L ? 1 : -1;
          p.foot(side, {.x = g * 0.09, .y = 0.028 * high, .z = 0, .pitch = 26 * high, .yaw = g * 12});
        }
        const V3 spot = {SHELF[0] - 0.36 + 0.34 * k + 0.012 * f, SHELF[1] - 0.1 + 0.075 * high + 0.01 * cos(n), SHELF[2] - 0.2 + 0.05 * high};
        p.arm(R, rest({.shrug = 8 + 5 * high}));
        p.reach(R, {.at = at(R, spot, K), .space = "world", .point = "grip", .elbow = {0.9, -0.8, 0}, .roll = 10});
        p.grip(R, {.up = unit({0.35 + 0.4 * f, 0.5, 0.78}), .fwd = unit({0, 0.84, -0.54})});
        p.fingers(R, 0.9);
        // the other hand lifts what stands there out of the way
        p.arm(L, rest({.raise = -72 + 3 * k, .elbow = 36}));
        p.fingers(L, 0.3);
      };
    }()};
}

}  // namespace

const Named<ClipDef>& HEARTH_CLIPS() {
  static const Named<ClipDef> all = [] {
    Named<ClipDef> d;
    linen(d);
    parlour(d);
    scullery(d);
    return d;
  }();
  return all;
}

const Named<List<GunWork>>& HEARTH_PARTS() {
  static const Named<List<GunWork>> all{
    {"RingBell", {{.prop = "handbell", .part = "clapper", .keys = beats(12, 1, [](double u) { return 0.5 - 0.5 * clamp(1.6 * cos(u * TAU + 0.36), -1, 1); })}}},
    {"GrindQuern", {{.prop = "quern", .part = "rubber", .keys = beats(16, 1.7, [](double u) { return 0.5 - 0.5 * cos(u * TAU); })}}},
  };
  return all;
}

const Named<List<ClipPlace>>& HEARTH_PLACES() {
  static const Named<List<ClipPlace>> all = [] {
    const V3 out = boardOut();
    return Named<List<ClipPlace>>{
      {"Iron", {{.thing = "table: the cloth that is ironed lies on it, its middle here", .at = {-0.06, 0.902, 0.42}, .prop = "linen"}}},
      {"Stamp", {{.thing = "table: the ink pad, or the wax", .at = PAD}, {.thing = "table: the paper that is stamped", .at = PAPER}}},
      {"PaintPicture", {{.thing = "floor: the easel stands here, its picture to whoever paints; the middle of the canvas is 1.24 m over this", .at = STANDS, .prop = "easel"}}},
      {"GrindQuern", {{.thing = "ground: the middle of the quern, its high end to the knees", .at = STONE, .prop = "quern"}}},
      {"WashClothes", {
        {.thing = "floor: the tub on its stool", .at = TUB, .prop = "washtub"},
        {.thing = "the foot of the washboard in the tub, its top leant on the near side and its ribs up", .at = BOARD, .prop = "washboard", .up = boardUp(), .fwd = V3{-out[0], -out[1], -out[2]}},
      }},
      {"Dust", {{.thing = "shelf: the middle of its edge, 1.32 m up", .at = SHELF}}},
    };
  }();
  return all;
}

const ClipInfo::Borne& BABY_BORNE() {
  static const ClipInfo::Borne baby{.prop = "baby", .bone = Chest, .spot = "middle", .at = {0.045, -0.165, 0.27}, .up = unit({0.93, 0.32, -0.16}), .fwd = unit({-0.22, 0.86, -0.46})};
  return baby;
}

const Named<List<ClipMark>>& HEARTH_MARKS() {
  static const Named<List<ClipMark>> all{
    {"RingBell", {{0.35, "strike", RightHand}, {0.88, "strike", RightHand}}},
    {"Stamp", {{HEARTH.Stamp.down - 0.02, "strike", RightHand}}},
  };
  return all;
}

}  // namespace fx::anim
