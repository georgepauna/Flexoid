#include "worked.h"

#include <algorithm>

#include "../core/math.h"
#include "../props/ranged.h"
#include "../props/standing.h"
#include "arts.h"
#include "chores.h"
#include "living.h"
#include "rites.h"
#include "story.h"

/**
 * What is done at a thing that has parts of its own, and what is let go of and had again: a crossbow spanned, a musket
 * rammed, a cell changed in a machine, a beacon stood on the ground; a ball bounced, three of them juggled. The clip moves the
 * hands and says when a part is in them (`GunWork`) or a thing in the air (`ClipToss`); `Flexoid::propAt` does the rest.
 */
namespace fx::anim {
namespace {

using arts::add;
using arts::across;
using props::CROSSBOW;
using props::MINECART;
using props::MUSKET;

/** A thing that stands with its +Z along `fwd` and its +Y as near to `up` as that leaves: where it is, and where a point of it is. */
struct Stood {
  V3 at, side, up, fwd;
  V3 on(const V3& p) const { return from(p, at); }
  V3 from(const V3& p, const V3& o) const {
    V3 r;
    for (int i = 0; i < 3; i++) r[i] = o[i] + p[0] * side[i] + p[1] * up[i] + p[2] * fwd[i];
    return r;
  }
};
/** Stood so that its `point` is `there`. */
Stood stood(const V3& point, const V3& there, const V3& fwd, const V3& up) {
  const V3 f = unit(fwd), x = unit(across(up, f));
  Stood s{.at = {}, .side = x, .up = across(f, x), .fwd = f};
  s.at = add(there, s.from(point, {}), -1);
  return s;
}

/** The crossbow of `Span`, nose down with the toes of the right foot in its stirrup, its top away from whoever spans it. */
const Stood& BOWED() { static const Stood s = stood({0, 0.06, CROSSBOW.foot - 0.006}, {-0.075, 0.004, 0.31}, {0.05, -0.995, -0.03}, {0, -0.03, 1}); return s; }
/** The musket of `Ramrod`, its butt on the ground before the feet and its muzzle leant to the chest, the ramrod on the near side. */
const Stood& MUSKETED() { static const Stood s = stood({0, -0.01, MUSKET.butt}, {0.085, 0.002, 0.66}, {-0.09, 0.93, -0.32}, {0, 0.32, 0.93}); return s; }
/** The cell in its socket on a wall, `SwapCell`; and the beacon on the ground, by its grip, `SetBeacon`. */
constexpr V3 SOCKET = {-0.03, 1.2, 0.5}, STOOD = {-0.155, 0.088, 0.33};

/** Where the string of the crossbow is at `t`: at the middle of the bow, drawn back to the nut, along it. */
double drawnTo(double t) {
  constexpr auto T = WORKED.Span;
  static const Curve c = curve({{0, CROSSBOW.slack}, {T.on + 0.12, CROSSBOW.slack}, {T.back - 0.1, CROSSBOW.nut - 0.012}, {T.back, CROSSBOW.nut}, {9, CROSSBOW.nut}});
  return c(t);
}
/** How far along the musket the fist on the ramrod is, and how far over it has gone from the rod's pipes to the line of the barrel. */
double rammed(double t) {
  constexpr auto T = WORKED.Ramrod;
  constexpr double H = MUSKET.hold, high = H + 0.78, low = MUSKET.mouth + 0.075;
  static const Curve c = curve({{0, H}, {T.on, H}, {T.out, high}, {T.over, high}, {T.down, low}, {T.down + 0.22, low + 0.24}, {T.down + 0.4, low}, {T.down + 0.48, low + 0.005}, {T.up, high}, {T.up + 0.16, high}, {T.home, H}, {9, H}});
  return c(t);
}
double overTo(double t) { return smoothstep(WORKED.Ramrod.out - 0.02, WORKED.Ramrod.over, t) * (1 - smoothstep(WORKED.Ramrod.up, WORKED.Ramrod.up + 0.17, t)); }

/** When the ball of `Dribble` leaves the hand and when it is back in it, in each of its two bounces of 0.6 s. */
constexpr struct { double lets = 0.14, have = 0.44; } BOUNCE;
/** How often a hand of `Juggle` throws, and how long a ball is in the air: with three of them, half as long again as a hand's round less the time it holds one. */
constexpr struct { double every = 0.7, air = 0.69; } JUGGLED;

/** The clips at a thing that has parts. */
void machines(Named<ClipDef>& d) {
  d["Span"] = {.label = "Span a crossbow", .group = "Ranged", .duration = 3.3, .loop = false,
    .fn = [] {
      // the bow stands on its nose with a foot in the stirrup: down to the string with a hand either side of the tiller,
      // the legs and the back draw it up until it is over the nut; a hand to the belt for a bolt, and that into its groove
      constexpr double on = WORKED.Span.on, back = WORKED.Span.back, bolt = WORKED.Span.bolt, laid = WORKED.Span.laid;
      const Curve down = curve({{0, 0}, {on - 0.05, 1}, {on + 0.14, 1.02}, {back - 0.02, 0.55}, {back + 0.2, 0.42}, {bolt, 0.3}, {laid - 0.12, 0.62}, {laid + 0.1, 0.62}, {3.3, 0}});
      const Curve pull = curve({{0, 0}, {on, 0}, {on + 0.2, 1}, {back, 1}, {back + 0.2, 0}, {3.3, 0}});
      return [=](Pose& p, double t) {
        const Stood& bow = BOWED();
        const double k = clamp(down(t), 0, 1.05), h = clamp(pull(t), 0, 1), K = p.size, big = clamp((K - 0.963) / 0.11, -1, 1.5);
        stand(p);
        p.hips(-0.03 * k, -0.03 - (0.27 + 0.05 * max(0, big)) * k - (0.05 + 0.13 * max(-0.4, big)) * h, -0.29 * k - 0.02 * h, 4 + 58 * k - 6 * h, 0, 0);
        p.spine(3 + 46 * k - 10 * h, 5 * pulse(t, bolt - 0.35, bolt, bolt + 0.1, laid - 0.2) * -1, -3 * k);
        p.head(6 + 2 * k - 6 * h, 0, -7 * k);  // (the stock passes beside the right cheek)
        const double string = drawnTo(t), had = pulse(t, 0.1, on, back, back + 0.22);
        for (Hand side : {L, R}) {
          const double g = side == L ? 1 : -1;
          p.arm(side, rest({.shrug = 5 * h}));
          p.reach(side, {.at = at(side, bow.on({g * 0.085, 0.075 + 0.004, string}), K), .space = "world", .point = "grip", .elbow = {0.9, 0.1, -0.7}, .mix = had});
          p.grip(side, {.up = {-g, 0, 0}, .fwd = {0, -1, 0.12}, .mix = had});
          p.fingers(side, lerp(0.4, 0.95, had));
        }
        // the left hand stays with the bow, round the tiller; the right one goes to the belt and to the groove
        const double stay = smoothstep(back + 0.12, back + 0.42, t) * (1 - smoothstep(2.95, 3.25, t)) * smoothstep(0.8, 0.92, K);  // (it is too high for a child to lean on)
        p.reachOver(L, {.at = at(L, bow.on({0.012, 0.035, 0}), K), .space = "world", .point = "grip", .elbow = {0.9, -0.2, -0.5}, .mix = stay});
        if (stay > 0.5) p.grip(L, {.up = {0, 1, -0.1}, .fwd = {-0.2, 0.1, 1}, .mix = stay});
        if (stay > 0) p.fingers(L, lerp(0.4, 0.9, stay));
        const double belt = pulse(t, back + 0.08, bolt - 0.04, bolt + 0.04, bolt + 0.3), lay = pulse(t, bolt + 0.1, laid - 0.12, laid + 0.02, laid + 0.34), up = 0.12 * (1 - smoothstep(laid - 0.2, laid - 0.02, t)) + 0.1 * smoothstep(laid, laid + 0.25, t);
        p.reachOver(R, {.at = {0.2, 0.03, 0.02}, .space = "hips", .point = "grip", .elbow = {0.7, 0.1, -1}, .mix = belt});
        p.reachOver(R, {.at = at(R, bow.on({0, 0.082 + up, 0.34}), K), .space = "world", .point = "grip", .elbow = {1, 0.2, -0.3}, .mix = lay});
        if (t > back + 0.1) {
          const double turn = smoothstep(bolt, laid - 0.2, t);
          p.grip(R, {.up = mix3({0, -0.4, 0.9}, bow.fwd, turn), .fwd = mix3({0.3, -1, 0}, {0.55, -0.35, -0.75}, turn), .mix = max(belt, lay)});
          p.fingers(R, lerp(0.4, 0.8, max(belt, lay)));
        }
        // the right foot goes into the stirrup and stays there, the left beside it to stand on
        const double in = smoothstep(0.05, 0.34, t) * (1 - smoothstep(2.86, 3.16, t));
        p.foot(R, {.x = lerp(-0.07, -0.02, in), .y = hopOver((t - 0.05) / 0.29, 0.05) + hopOver((t - 2.86) / 0.3, 0.05), .z = lerp(-0.02, 0.125, in), .yaw = lerp(14, 20, in)});
        p.foot(L, {.x = 0.11, .z = -0.04, .yaw = 20});
        weigh(p, 0.5 * (pulse(t, 0, 0.1, 0.24, 0.42) + pulse(t, 2.7, 2.88, 3.06, 3.24)));
      };
    }()};

  d["Ramrod"] = {.label = "Ram a musket", .group = "Ranged", .duration = 3.9, .loop = false,
    .fn = [](Pose& p, double t) {
      // the musket stands on its butt in the left hand; the ramrod is drawn up out of its pipes over the head, put to the
      // muzzle and run down it, rammed once more, drawn out, and put back where it was
      constexpr auto T = WORKED.Ramrod;
      const Stood& gun = MUSKETED();
      const double K = p.size, e = pulse(t, 0.05, T.on - 0.06, T.home + 0.02, 3.8), s = rammed(t), a = overTo(t), high = clamp((s - 1) / 0.55, 0, 1), ram = pulse(t, T.down - 0.16, T.down, T.down + 0.46, T.down + 0.6);
      stand(p);
      const double go = pulse(t, 0, 0.16, 0.36, 0.56) + pulse(t, 3.1, 3.42, 3.6, 3.9);
      p.hips(0.02 * e * (1 - go) - 0.175 * go, -0.03 - 0.03 * e - 0.02 * ram, 0.02 * e, 3 + 5 * e * (1 - high) + 3 * ram, 6 * e, 0);
      p.spine(3 + 9 * e * (1 - high) - 6 * high + 5 * ram, 5 * e - 8 * high * e, 0);
      p.head(8 * e - 22 * high * e + 4 * ram, -4 * e, 0);
      // the left hand round the stock and the barrel, under the muzzle
      p.arm(L, rest({.shrug = 3 * e}));
      p.reach(L, {.at = at(L, gun.on({0, 0.052, 0.6}), K), .space = "world", .point = "grip", .elbow = {0.8, -0.7, -0.4}, .mix = e});
      p.grip(L, {.up = gun.fwd, .fwd = {-0.45, 0.2, 0.85}, .mix = e});
      const double line = lerp(MUSKET.rod[1], MUSKET.bore, a);
      p.arm(R, rest({.shrug = 16 * high * e}));
      p.reach(R, {.at = at(R, gun.on({0, line, s}), K), .space = "world", .point = "grip", .elbow = {lerp(0.9, 1, high), lerp(-0.7, 0.1, high), lerp(-0.3, 0.1, high)}, .mix = e});
      p.grip(R, {.up = gun.fwd, .fwd = mix3({0.5, 0.2, 0.8}, {0.65, 0.35, 0.6}, high), .mix = e});
      p.fingers(both, lerp(0.4, 0.92, e));
      const double out = smoothstep(0.14, 0.4, t) * (1 - smoothstep(3.46, 3.7, t));
      p.foot(L, {.x = 0.08 + 0.05 * out, .y = hopOver((t - 0.14) / 0.26, 0.045) + hopOver((t - 3.46) / 0.24, 0.045), .z = 0.02 + 0.08 * out, .yaw = 16});
      p.foot(R, {.x = -0.1, .z = -0.05, .yaw = 24});
    }};

  d["SwapCell"] = {.label = "Change a power cell", .group = "Act", .duration = 2.6, .loop = false,
    .fn = [](Pose& p, double t) {
      // a machine's socket at the height of the chest: the right hand has the spent cell by its ends and pulls it out of its
      // clips, the left brings the new one up under it and pushes it home with the palm, and the lamp comes on
      constexpr double on = WORKED.SwapCell.on, out = WORKED.SwapCell.out, home = WORKED.SwapCell.home;
      const double K = p.size, dy = clamp((K - 0.963) / 0.11, -1, 1.5), r = pulse(t, 0.02, on - 0.04, out + 0.12, out + 0.6), l = pulse(t, 0.55, home - 0.2, home + 0.2, home + 0.75), hit = pulse(t, home - 0.1, home, home + 0.12, home + 0.3);
      stand(p);
      const double e = max(r, l), go = pulse(t, 0, 0.16, 0.36, 0.56) + pulse(t, 2.0, 2.24, 2.48, 2.6);
      p.hips(-0.14 * go, -0.03 - 0.02 * e - 0.03 * max(0, dy) * e, 0.03 * r + 0.05 * hit, 3 + 3 * e + 3 * hit, 8 * r - 12 * l, 0);
      p.spine(4 * e + 4 * hit, 6 * r - 10 * l, 0);
      p.head(4 * e, -8 * r + 14 * l, 0);
      // out: a tug, then away to the side and down to the hip, the spent cell still in the hand
      const double tug = smoothstep(on, out, t), away = smoothstep(out, out + 0.5, t);
      const V3 spent = {SOCKET[0] - 0.12 * away, SOCKET[1] - 0.16 * away + 0.014 * sin(PI * tug), SOCKET[2] - 0.13 * tug - 0.06 * away};
      p.arm(R, mixArm(REST, rest({.raise = -62, .swing = 10, .twist = 34, .elbow = 74}), smoothstep(out + 0.2, out + 0.7, t) * (1 - smoothstep(2.1, 2.6, t))));
      p.reach(R, {.at = at(R, spent, K), .space = "world", .point = "grip", .elbow = {0.9, -0.7, -0.2}, .roll = -76, .mix = r});
      p.grip(R, {.up = {1, 0, 0}, .fwd = {0, 0, 1}, .mix = pulse(t, 0.1, on - 0.12, out + 0.12, out + 0.5)});
      // in: from beside the belt, up before the socket, and pushed home
      const double near = 1 - smoothstep(home - 0.22, home, t) + 0.6 * smoothstep(home + 0.16, home + 0.6, t);
      p.arm(L, mixArm(REST, rest({.raise = -60, .swing = 12, .twist = 40, .elbow = 82}), 1 - smoothstep(home + 0.3, 2.5, t)));
      p.reach(L, {.at = at(L, {SOCKET[0], SOCKET[1] - 0.05 * near, SOCKET[2] - 0.15 * near}, K), .space = "world", .point = "grip", .elbow = {0.9, -0.7, -0.2}, .roll = -76, .mix = l});
      p.grip(L, {.up = {-1, 0, 0}, .fwd = {0, 0, 1}, .mix = pulse(t, 0.7, home - 0.3, home + 0.16, home + 0.5)});
      p.fingers(R, lerp(0.42, 0.55, r)).fingers(L, lerp(0.5, 0.12, pulse(t, home - 0.02, home + 0.06, home + 0.2, 2.4)));
      const double step = smoothstep(0.14, 0.4, t) * (1 - smoothstep(2.24, 2.5, t));
      p.foot(L, {.x = 0.07, .y = hopOver((t - 0.14) / 0.26, 0.045) + hopOver((t - 2.24) / 0.26, 0.045), .z = 0.02 + 0.13 * step, .yaw = 12});
      p.foot(R, {.x = -0.08, .z = -0.03, .pitch = 8 * hit, .yaw = 18});
    }};

  d["SetBeacon"] = {.label = "Stand a beacon on the ground", .group = "Act", .duration = 3, .loop = false,
    .fn = [] {
      // down on one knee, the beacon pressed into the ground upright, turned on with the thumb of the other hand, a look
      // whether it stands, and up again
      constexpr double put = WORKED.SetBeacon.down, lit = WORKED.SetBeacon.lit;
      const Curve low = curve({{0, 0}, {0.12, 0}, {0.8, 1}, {1.95, 1}, {2.75, 0}, {3, 0}});
      const Curve step = curve({{0, 0}, {0.14, 0}, {0.5, 1}, {2.2, 1}, {2.66, 0}, {3, 0}});
      return [=](Pose& p, double t) {
        stand(p);
        const double K = p.size, k = clamp(low(t), 0, 1), s = clamp(step(t), 0, 1), r = pulse(t, 0.25, put - 0.06, put + 0.32, put + 0.8), l = pulse(t, put, lit - 0.08, lit + 0.12, lit + 0.55), press = pulse(t, put - 0.1, put + 0.02, put + 0.12, put + 0.3), e = max(r, l);
        const double onL = pulse(t, 0, 0.14, 0.42, 0.7) + pulse(t, 1.95, 2.2, 2.6, 2.9);
        p.hips(-0.01 * k + 0.07 * onL, -0.03 - 0.5 * k - 0.012 * press, -0.3 * k, 4 + 32 * e, 0, -3 * onL);
        p.spine(3 + 50 * e + 4 * press, 7 * l - 5 * r, 0);
        p.head(4 - 6 * e, 4 * r - 5 * l, 0);
        p.arm(R, mixArm(rest({.raise = -64, .twist = 10, .elbow = 52}), REST, smoothstep(put + 0.3, 2.4, t)));
        p.reach(R, {.at = at(R, {STOOD[0], STOOD[1] + 0.12 * (1 - smoothstep(put - 0.24, put, t)) + 0.16 * smoothstep(put + 0.1, put + 0.55, t), STOOD[2]}, K), .space = "world", .point = "grip", .elbow = {0.9, 0, -0.6}, .mix = r});
        p.grip(R, {.up = {0, 1, 0}, .fwd = {0.35, 0, 1}, .mix = max(r, 1 - smoothstep(0.1, 0.3, t))});
        p.reach(L, {.at = at(L, {STOOD[0] + 0.045, STOOD[1] + 0.105, STOOD[2] - 0.03}, K), .space = "world", .point = "pinch", .elbow = {0.9, 0, -0.5}, .roll = -30, .mix = l});
        p.fingers(R, lerp(1, 0.2, smoothstep(put + 0.06, put + 0.2, t))).fingers(L, lerp(0.4, 0.55, l));
        p.foot(L, {.x = 0.06 - 0.03 * k, .z = 0.02, .yaw = lerp(18, 8, k)});
        p.foot(R, {.x = -0.06 + 0.03 * k, .y = 0.07 * sin(PI * clamp(t < 1.5 ? (t - 0.14) / 0.36 : (t - 2.2) / 0.46, 0, 1)), .z = -0.02 - 0.93 * s, .pitch = 75 * smoothstep(0.1, 0.6, s), .yaw = lerp(14, 4, k)});
      };
    }()};
}

/** The clips with a ball. */
void balls(Named<ClipDef>& d) {
  d["Scry"] = {.label = "Gaze into a crystal ball", .group = "Ranged", .duration = 6, .loop = true,
    .fn = [] {
      const auto about = looks(6, {{0.6, 3, -2}, {2.7, -4, 1}, {4.6, 2, 0}});
      return [=](Pose& p, double, double u) {
        // the ball on the left palm before the breast, the right hand going round over it with its fingers spread, never on it;
        // the head bent to what is in it, and lifted a moment to say it
        stand(p);
        const double a = u * TAU * 2, b = breath(u, 2), up = pulse(u, 0.66, 0.74, 0.84, 0.93), draw = 0.5 - 0.5 * cos(a);
        p.hips(0, -0.035, 0, 2, 5 * sin(u * TAU), 0);
        p.spine(6 - 4 * up - 1.2 * b, -5 * sin(u * TAU), 0);
        p.head(17 - 15 * up, 3 * sin(u * TAU), 0);
        lookWith(p, about(u), 0.2, 0.05);
        const V3 ball = {0.02, -0.075 + 0.006 * b, 0.33};
        p.arm(L, rest({.shrug = 2, .wrist = V3{-6, 0, 0}}));
        p.reach(L, {.at = ball, .space = "body", .point = "grip", .elbow = {0.7, -1, -0.3}, .roll = 78});
        p.grip(L, {.up = {-1, 0, 0.35}, .fwd = {0, 1, 0}});
        p.arm(R, rest({.shrug = 5, .wrist = V3{-14, 0, 0}}));
        p.reach(R, {.at = {0.01 + 0.055 * sin(a), ball[1] + 0.17 + 0.03 * draw + 0.05 * up, ball[2] - 0.01 + 0.05 * cos(a)}, .space = "body", .point = "grip", .elbow = {1, -0.25, -0.1}, .roll = -84});
        p.fingers(L, 0.22).fingers(R, 0.16 + 0.1 * draw);
        p.foot(L, {.x = 0.08, .z = 0.05, .yaw = 14});
        p.foot(R, {.x = -0.09, .z = -0.05, .yaw = 20});
      };
    }()};

  d["Dribble"] = {.label = "Dribble a ball", .group = "Act", .duration = 1.2, .loop = true,
    .fn = [] {
      // twice to the floor in a loop, low and in front of the right foot: the hand goes down with the ball, lets it go, waits for it
      // and gives with it as it comes up; the knees bent, the other arm between the ball and whoever wants it, the eyes up
      const Curve hand = curve({{0, 0.915}, {0.05, 0.89}, {BOUNCE.lets, 0.77}, {0.2, 0.75}, {0.34, 0.8}, {BOUNCE.have, 0.83}, {0.54, 0.905}, {0.6, 0.915}}, true);
      return [=](Pose& p, double t, double u) {
        const double y = hand(mod(t, 0.6)), k = (y - 0.75) / 0.165, a = u * TAU;
        p.hips(-0.01 + 0.012 * sin(a), -0.17 + 0.018 * k, -0.02, 14 - 2 * k, -14, 0);
        p.spine(12 - 3 * k, 5 + 2 * sin(a), 0);
        p.head(-15 + 2 * k, 9 + 8 * sin(a), 0);
        p.arm(R, rest({.shrug = 3 + 4 * k, .wrist = V3{lerp(16, -20, k), 0, 0}}));
        p.reach(R, {.at = {0.27, y, 0.35}, .space = "world", .point = "grip", .elbow = {0.9, -0.2, -0.6}, .roll = -84});
        p.grip(R, {.up = {0.95, 0, -0.3}, .fwd = {0, -1, 0}});
        p.fingers(R, 0.22);
        p.arm(L, rest({.shrug = 4}));
        p.reach(L, {.at = {0.2 + 0.01 * sin(a), 0.015 * cos(a), 0.36}, .space = "body", .elbow = {1, -0.4, -0.1}, .roll = -20});
        p.fingers(L, 0.25);
        p.foot(L, {.x = 0.14, .z = 0.2, .yaw = 4});
        p.foot(R, {.x = -0.17, .z = -0.17, .pitch = 12 + 3 * k, .yaw = 28});
      };
    }()};

  d["Juggle"] = {.label = "Juggle three balls", .group = "Act", .duration = 2.1, .loop = true,
    .fn = [] {
      // three balls in a cascade: each hand throws from near the middle, goes out for the next that comes down, and brings
      // that in under it; the hands take turns, the eyes on the top of the throws
      constexpr double P = JUGGLED.every;
      const Curve x = curve({{0, 0.1}, {0.44, 0.235}, {0.6, 0.22}, {0.84, 0.12}}, true), y = curve({{0, 0.02}, {0.18, 0.03}, {0.46, 0.0}, {0.66, -0.075}, {0.84, -0.05}}, true);
      return [=](Pose& p, double t, double u) {
        stand(p);
        const double a = u * TAU * 3;
        p.hips(0.012 * sin(a), -0.045 - 0.006 * cos(2 * a), 0, 2, 2.5 * sin(a), 0);
        p.spine(1, -2 * sin(a), 0);
        p.head(-15 + 1.2 * cos(2 * a), 2.5 * sin(a - 0.6), 0);
        for (Hand side : {L, R}) {
          const double g = side == L ? 1 : -1, v = mod(side == L ? t + P / 2 : t, P) / P;
          p.arm(side, rest({.wrist = V3{-6, 0, 0}}));
          p.reach(side, {.at = {x(v), -0.2 + y(v), 0.33}, .space = "body", .point = "grip", .elbow = {0.5, -1, -0.35}, .roll = 80});
          p.grip(side, {.up = {g * 0.85, 0, 0.5}, .fwd = {0, 1, 0.05}});
          p.fingers(side, lerp(0.12, 0.4, 1 - pulse(v, 0.3, 0.42, 0.52, 0.62) - 0.35 * pulse(v, 0.05, 0.2, 0.3, 0.42)));
        }
        p.foot(L, {.x = 0.1, .z = 0.02, .yaw = 14});
        p.foot(R, {.x = -0.1, .z = -0.02, .yaw = 16});
      };
    }()};
}

}  // namespace

const Named<ClipDef>& WORKED_CLIPS() {
  static const Named<ClipDef> all = [] {
    Named<ClipDef> d;
    machines(d);
    balls(d);
    return d;
  }();
  return all;
}

/** What of a thing's own the clips work, and when (`ClipInfo::works`). */
const Named<List<GunWork>>& WORKED_PARTS() {
  static const Named<List<GunWork>> all = [] {
    constexpr auto T = WORKED.Span;
    List<V2> slack;
    for (int i = 0; i < 24; i++) {
      const double t = T.on + (i / 23.0) * (T.back - T.on);
      slack.push_back({t, clamp((drawnTo(t) - CROSSBOW.nut) / (CROSSBOW.slack - CROSSBOW.nut), 0, 1)});
    }
    const Curve down = curve({{0, 0}, {0.34, 1}, {0.44, 1.02}, {0.86, 0.04}, {1, 0}}, true);
    const auto pump = beats(30, 1.8, [=](double u) { return down(u); });
    return Named<List<GunWork>>{
      {"Span", {{.prop = "crossbow", .part = "slack", .keys = slack}, {.prop = "crossbow", .hand = R, .part = "bolt", .held = {{T.bolt, T.laid}}, .gone = {{0, T.bolt}}}}},
      {"Ramrod", {{.prop = "musket", .hand = R, .part = "ramrod", .held = {{WORKED.Ramrod.on, WORKED.Ramrod.home}}}}},
      {"SwapCell", {{.prop = "cellport", .part = "lamp", .gone = {{0, WORKED.SwapCell.home + 0.06}}}}},
      // (the board is a little behind the pole: the strap takes up its slack)
      {"Pump", {{.prop = "bellows", .part = "pole", .keys = pump}, {.prop = "bellows", .part = "breath", .keys = pump}}},
      {"Push", {{.prop = "minecart", .part = "back", .keys = {{0, 0}, {1.2, 1}}}, {.prop = "minecart", .part = "front", .keys = {{0, 0}, {1.2, 1}}}}},
    };
  }();
  return all;
}

/** The things they let go of and have again. */
const Named<List<ClipToss>>& TOSSED() {
  static const Named<List<ClipToss>> all = [] {
    // each ball of `Juggle`: thrown by the hand that has it every one and a half rounds of a hand, across to the other
    constexpr double P = JUGGLED.every;
    const auto way = [](double from, Hand into) -> ClipToss::Flight { return {.from = from, .to = from + JUGGLED.air, .into = into, .spin = 1}; };
    const auto ball = [](Hand hand, List<ClipToss::Flight> ways) -> ClipToss { return {.prop = "ball", .also = {"apple"}, .hand = hand, .ways = std::move(ways)}; };
    List<ClipToss::Flight> bounces;
    for (double t : {0.0, 0.6}) bounces.push_back({.from = t + BOUNCE.lets, .to = t + BOUNCE.have, .into = R, .bounce = true});
    return Named<List<ClipToss>>{
      {"Dribble", {{.prop = "basketball", .also = {"ball"}, .hand = R, .ways = bounces}}},
      {"Juggle", {ball(R, {way(0, L), way(1.5 * P, R)}), ball(L, {way(0.5 * P, R), way(2 * P, L)}), ball(R, {way(P, L), way(2.5 * P, R)})}},
    };
  }();
  return all;
}

/** What stands where they work. */
const Named<List<ClipPlace>>& WORKED_PLACES() {
  static const Named<List<ClipPlace>> all{
    {"Span", {{.thing = "ground: the crossbow stands on its nose here, the toes of the right foot in its stirrup", .at = BOWED().at, .prop = "crossbow", .up = BOWED().up, .fwd = BOWED().fwd}}},
    {"Ramrod", {{.thing = "ground: the musket stands on its butt before the feet, leant to the chest, its ramrod on the near side", .at = MUSKETED().at, .prop = "musket", .up = MUSKETED().up, .fwd = MUSKETED().fwd}}},
    {"SwapCell", {
      {.thing = "the socket of a machine, at a wall: the cell lies in it, the spent one before and the new one after", .at = SOCKET, .prop = "cellport"},
      {.thing = "the spent cell, in its clips", .at = SOCKET, .prop = "powercell", .up = V3{1, 0, 0}, .fwd = V3{0, 0, 1}, .hand = R},
      {.thing = "the new cell, in its clips", .at = SOCKET, .prop = "powercell", .up = V3{-1, 0, 0}, .fwd = V3{0, 0, 1}, .hand = L},
    }},
    {"SetBeacon", {{.thing = "ground: the beacon is stood here, upright, by its grip", .at = STOOD, .prop = "beacon", .up = V3{0, 1, 0}, .fwd = V3{0.35, 0, 1}}}},
    {"Pump", {
      {.thing = "pump handle: the middle of the bar across its end, up", .at = {0, 1.304, 0.456}},
      {.thing = "the same, down", .at = {0, 0.778, 0.465}},
      {.thing = "its pivot", .at = {0, 1.05, 1}},
      {.thing = "floor: a bellows stands here, under that pivot", .at = {0, 0, 1}, .prop = "bellows", .up = V3{0, 1, 0}, .fwd = V3{0, 0, -1}},
    }},
    {"Forge", {{.thing = "the anvil: the middle of its face, 0.76 m up", .at = {-0.03, 0.76, 0.47}, .prop = "anvil", .made = ClipPlace::Made{.tall = 0.76}}}},
    {"Push", {{.thing = "what is pushed: the middle of its near end on the ground, the palms flat on it a metre up; it goes along", .at = {0, 0, 0.745}, .prop = "minecart", .made = ClipPlace::Made{.tall = MINECART.tall}, .body = true, .goes = true}}},
  };
  return all;
}

const Named<List<ClipMark>>& WORKED_MARKS() {
  static const Named<List<ClipMark>> all = [] {
    constexpr auto T = WORKED;
    Named<List<ClipMark>> d{
      {"Span", {{0.34, "step", RightFoot}, {T.Span.on, "reach", LeftHand}, {T.Span.on, "reach", RightHand}, {T.Span.back, "release", LeftHand}, {T.Span.back, "release", RightHand}, {T.Span.bolt, "reach", RightHand}, {T.Span.laid, "release", RightHand}, {3.16, "step", RightFoot}}},
      {"Ramrod", {{0.4, "step", LeftFoot}, {T.Ramrod.on, "reach", RightHand}, {T.Ramrod.home, "release", RightHand}, {3.7, "step", LeftFoot}}},
      {"SwapCell", {{0.4, "step", LeftFoot}, {T.SwapCell.on, "reach", RightHand}, {T.SwapCell.home, "release", LeftHand}, {2.5, "step", LeftFoot}}},
      {"SetBeacon", {{0.5, "step", RightFoot}, {T.SetBeacon.down + 0.06, "release", RightHand}, {T.SetBeacon.lit, "reach", LeftHand}, {2.65, "step", RightFoot}}},
    };
    for (double t : {0.0, 0.6}) d["Dribble"].push_back({t + BOUNCE.lets, "release", RightHand}), d["Dribble"].push_back({t + BOUNCE.have, "reach", RightHand});
    constexpr double P = JUGGLED.every, air = JUGGLED.air;
    List<ClipMark>& juggle = d["Juggle"];
    for (int k = 0; k < 3; k++) {
      juggle.push_back({k * P, "release", RightHand});
      juggle.push_back({mod((k + 0.5) * P + air, 3 * P), "reach", RightHand});
      juggle.push_back({(k + 0.5) * P, "release", LeftHand});
      juggle.push_back({mod(k * P + air, 3 * P), "reach", LeftHand});
    }
    std::stable_sort(juggle.begin(), juggle.end(), [](const ClipMark& a, const ClipMark& b) { return a.t < b.t; });
    return d;
  }();
  return all;
}

}  // namespace fx::anim
