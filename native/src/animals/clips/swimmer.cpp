#include "swimmer.h"

namespace fx::animals::swimmer_clips {

using namespace swimmers;

namespace {

using A = ClipContext;

/** Its paired fins: the left one, and the right one so much of a round later. */
struct Turned { char side; double later; };

/** Seconds as they pass, to one of the clip's own: a big animal's clips are played slower (`Animal.info`). */
double slow(const A& a) { return clamp(pow(a.leg / 0.5, 0.25), 0.55, 1.5) / orElse(a.manner.tempo, 1.0); }
/** Beats once round a circle. */
constexpr int BEATS = 7;
double strideOf(const A& a) { return a.gaits["swim"].stride; }
double fastStride(const A& a) { return a.gaits["swimfast"].stride; }
bool sideways(const APose& p) { return styleOf(p).axis == "side"; }

}  // namespace

void adrift(APose& p, const A& a) {
  p.through = true;
  p.head({.up = orElse(a.manner.head, 0.0)}).jaw(styleOf(p).gape);
}
void scull(APose& p, double at, double much) {
  const SwimStyle& w = styleOf(p);
  const double m = w.arms * much, s = w.soft * much;
  for (const auto& [side, o] : {Turned{'L', 0}, Turned{'R', 0.42}}) moveFins(p, "arm", {.flap = m * (9 + 15 * wave(at + o)), .sweep = m * 5 * wave(at + o + 0.1), .twist = m * 17 * wave(at + o + 0.25), .curl = s * 12 * wave(at + o - 0.2)}, side);
  moveFins(p, "back", {.wave = 6.5 * s, .at = at + 0.2, .turns = 0.9});
  moveFins(p, "belly", {.wave = 5 * s, .at = at + 0.5, .turns = 0.8});
  moveFins(p, "tail", {.wave = 5 * s, .at = at, .turns = 0.35});
}
void fold(APose& p, double k) {
  const double g = 0.35 + 0.65 * min(1.0, styleOf(p).soft);
  moveFins(p, "arm", {.flap = k > 0 ? -3 * k * g : -16 * k * g, .sweep = 30 * k * g});
  moveFins(p, "back", {.sweep = (k > 0 ? 26 : 9) * k * g});
  moveFins(p, "belly", {.sweep = (k > 0 ? 24 : 9) * k * g});
}
void bow(APose& p, double deg, double up) {
  p.spine({.arch = -up * 0.4, .left = deg * 0.4}).head({.up = up * 0.2, .left = deg * 0.2});
  p.tail({.curl = up * 0.4, .sweep = deg * 0.4});
}
AnimalClip clip(const Str& label, const ClipKind& kind, const ClipLength& length, bool loop, ClipFn fn, const ClipMore& more) {
  return clipOf(label, kind, length, loop, [=](APose& p, double t, double u, const A& a) { adrift(p, a), fn(p, t, u, a); }, more);
}
void float_(APose& p, double u, double much) {
  p.y += 0.014 * much * wave(u);
  p.up += 1.6 * much * wave(u + 0.22);
  p.roll += 1.6 * much * wave(u + 0.4);
  p.x += 0.006 * much * wave(u + 0.6);
}

Leap leap(const A& a, double t, double from, double high, double most) {
  const double r = slow(a), g = min((9.81 / a.leg) * r * r, 15 / high), h = min(high, (g * most * most) / 8), T = sqrt((8 * h) / g), v = clamp((t - from) / T, 0, 1);
  return {.y = 4 * h * v * (1 - v), .up = atan2(4 * h * (1 - 2 * v), 1.1 + 0.3 * h) * (180 / PI), .air = hold(v, 0, 0.06, 0.94, 1), .back = from + T, .v0 = (4 * h) / T};
}
double plunge(const Leap& l, double t, double from, double dip, double end) {
  const double run = min(0.34 * from, (2 * dip) / l.v0);
  if (t < from - run) return -dip * smoothstep(0, from - run, t);
  if (t < from) return -dip * (1 - pow((t - from + run) / run, 2));
  if (t < l.back) return l.y;
  return -1.1 * dip * sin(PI * clamp((t - l.back) / (end - l.back), 0, 1)) * exp(-0.6 * (t - l.back));
}

namespace {

void turn(APose& p, double u, const A& a, int way) {
  const SwimStyle& w = styleOf(p);
  undulate(p, u, {.stride = strideOf(a), .much = 0.75});
  p.roll -= way * w.bank;
  bow(p, 46 * way);
  moveFins(p, "arm", {.flap = 26 * min(1.0, w.arms + 0.2), .twist = 18, .curl = 8}, way > 0 ? 'L' : 'R');
  moveFins(p, "arm", {.flap = 6 + 12 * wave(u) * w.arms, .sweep = 10}, way > 0 ? 'R' : 'L');
  scull(p, u, 0.2);
  p.look(12 * way);
  breathe(p, u);
}
/** Belly up, `k` of the way over, with nothing held any more (`limp`). */
void dead(APose& p, double k, double limp) {
  p.roll += 172 * k;
  p.up -= 5 * k;
  bow(p, 13 * limp, -10 * limp);
  moveFins(p, "arm", {.flap = 24 * limp, .sweep = -10 * limp});
  moveFins(p, "back", {.sweep = 16 * limp});
  p.jaw(13 * limp);
  p.blink(limp);
}

}  // namespace

const Clips& SWIMMER() {
  static const Clips all{
    {"Stand", clip("As modelled", "stand", 1, true, [](APose&, double, double, const A&) {})},
    {"Idle", clip("Hang in the water", "stand", 6, true, [](APose& p, double, double u, const A& a) {
      float_(p, u);
      undulate(p, u * 3, {.stride = strideOf(a), .much = 0.26});
      scull(p, u * rounds(a, 0.75 * styleOf(p).armRate));
      breathe(p, u * 5);
      p.head({.up = 1.5 * wave(u * 2), .left = 3 * wave(u + 0.1)}).look(7 * wave(u + 0.3) * hold(u, 0.1, 0.2, 0.7, 0.8), 0);
      p.blink(blinks(u * 6, 2.2, 4.9));
    })},
    {"LookAround", clip("Look about", "stand", 7, true, [](APose& p, double t, double u, const A& a) {
      float_(p, u);
      const double l = keys(t, {{0, 0}, {0.7, 0}, {1.5, 40}, {2.7, 36}, {3.7, -32}, {5, -40}, {6.1, 0}, {7, 0}}), v = keys(t, {{0, 0}, {1.4, 9}, {3.2, -4}, {4.8, 12}, {7, 0}});
      p.left += l * 0.7;
      p.up += v * 0.6;
      bow(p, l * 0.5);
      p.head({.up = v * 0.4, .left = l * 0.1}).look(l * 0.3 * hold(t, 0.9, 1.2, 1.7, 2.3) + l * 0.3 * hold(t, 3.2, 3.5, 4.2, 4.9), v * 0.4);
      undulate(p, u * 4, {.stride = strideOf(a), .much = 0.3});
      scull(p, u * rounds(a, 0.8 * styleOf(p).armRate));
      p.roll -= l * 0.12;
      breathe(p, u * 6);
      p.blink(blinks(t, 1.3, 3.5, 5.6));
    })},
    {"Alert", clip("Take notice", "stand", 4, true, [](APose& p, double t, double u, const A& a) {
      float_(p, u, 0.5);
      p.up += 5;
      fold(p, -0.8);
      undulate(p, u * 2, {.stride = strideOf(a), .much = 0.14});
      scull(p, u * rounds(a, 1.3 * styleOf(p).armRate), 0.5);
      p.head({.up = 3, .left = 9 * hold(t, 1.4, 1.55, 2.6, 2.9)}).look(10 * hold(t, 1.2, 1.3, 2.5, 2.7));
      breathe(p, u * 6, 0.7);
      p.blink(blinks(t, 3.3));
    })},

    {"Swim", clip("Swim", "move", "swim", true, [](APose& p, double, double u, const A& a) {
      undulate(p, u, {.stride = strideOf(a)});
      fold(p, 0.35);
      scull(p, u, 0.35);
      p.roll += 1.5 * wave(u + 0.1);
      p.y += 0.006 * wave(u * 2);
      breathe(p, u);
    })},
    {"SwimFast", clip("Swim fast", "move", "swimfast", true, [](APose& p, double, double u, const A& a) {
      undulate(p, u, {.stride = fastStride(a), .much = 1.3});
      fold(p, 1);
      scull(p, u, 0.12);
      p.roll += 2.5 * wave(u + 0.1);
      p.up -= 1.5;
      p.jaw(5);
    })},
    {"Glide", clip("Glide", "move", 5, true, [](APose& p, double, double u, const A& a) {
      float_(p, u, 1.6);
      undulate(p, u, {.stride = strideOf(a), .much = 0.12});
      fold(p, -0.45);
      moveFins(p, "arm", {.flap = 4 * wave(u + 0.1), .twist = 5 * wave(u + 0.35)});
      moveFins(p, "tail", {.wave = 4 * styleOf(p).soft, .at = u * 2, .turns = 0.3});
      p.roll += 2.5 * wave(u);
      breathe(p, u * 2, 0.6);
      p.blink(blinks(u * 5, 3.1));
    }, {.speed = 0.42})},
    {"SwimBack", clip("Swim backward", "move", "swim", true, [](APose& p, double, double u, const A& a) {
      // (with the paired fins: the tail only steers)
      undulate(p, -u, {.stride = strideOf(a), .much = 0.35});
      fold(p, -0.3);
      p.up += 6;
      const double m = max(0.5, styleOf(p).arms);
      for (const auto& [side, o] : {Turned{'L', 0}, Turned{'R', 0.5}}) moveFins(p, "arm", {.flap = m * (22 + 26 * wave(u + o)), .sweep = -14 * m, .twist = -m * 30 * wave(u + o + 0.25)}, side);
      breathe(p, u);
    }, {.speed = -0.3})},
    {"TurnLeft", clip("Turn to its left", "move", "swim", true, [](APose& p, double, double u, const A& a) { turn(p, u, a, 1); }, {.speed = 0.5})},
    {"TurnRight", clip("Turn to its right", "move", "swim", true, [](APose& p, double, double u, const A& a) { turn(p, u, a, -1); }, {.speed = 0.5})},
    {"Circle", clip("Swim in a circle", "move", "swim", true, [](APose& p, double t, double u, const A& a) {
      // round a place to its left, as wide as so many beats take it; it comes back to where it began (the root moves, not the animal: `speed` 0). With `strides`, `t` is 0 to 1 over all of the clip and `u` over one beat
      const double R = (BEATS * strideOf(a)) / TAU, q = TAU * t;
      p.x += R * (1 - cos(q));
      p.z += R * sin(q);
      p.left += 360 * t;
      p.y += 0.03 * wave(t * 2);
      bow(p, min(62.0, 46 / R));
      undulate(p, u, {.stride = strideOf(a), .much = 0.85});
      p.roll -= styleOf(p).bank * 0.8 + 2 * wave(u);
      fold(p, 0.2);
      scull(p, u, 0.3);
      moveFins(p, "arm", {.flap = 14 * min(1.0, styleOf(p).arms + 0.2)}, 'L');
      p.look(10);
      breathe(p, u);
    }, {.strides = BEATS, .speed = 0})},
    {"Dive", clip("Swim down", "move", "swim", true, [](APose& p, double, double u, const A& a) {
      p.up -= 42;
      bow(p, 0, -9);
      undulate(p, u, {.stride = strideOf(a), .much = 1.05});
      fold(p, 0.7);
      scull(p, u, 0.2);
      p.roll += 3 * wave(u);
      breathe(p, u);
    })},
    {"Rise", clip("Swim up", "move", "swim", true, [](APose& p, double, double u, const A& a) {
      p.up += 42;
      bow(p, 0, 9);
      undulate(p, u, {.stride = strideOf(a), .much = 1.15});
      fold(p, 0.4);
      scull(p, u, 0.3);
      p.roll += 3 * wave(u);
      breathe(p, u);
      p.look(0, 8);
    })},
    {"Dart", clip("Dart off", "move", 1.3, false, [](APose& p, double t, double, const A& a) {
      // it snaps into a curve, and out of it with the whole tail
      const double c = keys(t, {{0, 0}, {0.16, 1}, {0.32, -0.62}, {0.5, 0.2}, {0.68, 0}}), go = hold(t, 0.16, 0.34, 0.5, 1.3);
      if (sideways(p)) bow(p, 88 * c);
      else bow(p, 0, -52 * c);
      p.z += -0.05 * hold(t, 0, 0.14, 0.16, 0.24) + 0.34 * go;
      p.left += -10 * c * (sideways(p) ? 1 : 0);
      undulate(p, t * 3.2, {.stride = fastStride(a), .much = 1.2 * hold(t, 0.35, 0.5, 0.65, 1.1)});
      fold(p, keys(t, {{0, 0}, {0.12, -0.8}, {0.32, 1}, {0.8, 1}, {1.3, 0}}));
      p.jaw(7 * hold(t, 0.05, 0.2, 0.4, 0.7));
    }, {.marks = {{"go", 0.18}}})},
    {"Leap", clip("Leap out of the water", "move", 2.8, false, [](APose& p, double t, double, const A& a) {
      // down first, up through the surface (which lies where its middle was), over in an arc, and in again nose first
      const double from = 0.95;
      const Leap l = leap(a, t, from, 0.75);
      p.y += plunge(l, t, from, 0.3, 2.8);
      p.up += keys(t, {{0, 0}, {0.35, -24}, {from - 0.3, 6}, {from, 58}, {(from + l.back) / 2, 2}, {l.back, -58}, {l.back + 0.16, -44}, {(l.back + 2.8) / 2, -6}, {2.8, 0}});
      const double air = hold(t, from, from + 0.05, l.back - 0.05, l.back + 0.05);
      bow(p, 26 * air * wave((t - from) * 2.2) * (sideways(p) ? 1 : 0.3), -20 * air);
      undulate(p, t * 2.6, {.stride = fastStride(a), .much = 1.35 * hold(t, 0.2, 0.5, from, from + 0.15) + 0.5 * ramp(t, l.back, l.back + 0.3) * (1 - ramp(t, 2.3, 2.8))});
      p.roll += 22 * air * smoothstep(from, l.back, t) * (1 - ramp(t, l.back, l.back + 0.5));
      fold(p, keys(t, {{0, 0}, {0.4, 0.9}, {from, 1}, {from + 0.15, -1}, {l.back - 0.1, -0.6}, {l.back + 0.1, 1}, {2.8, 0}}));
      p.jaw(12 * air);
    }, {.marks = {{"out", 0.95}}})},

    {"Eat", clip("Eat", "eat", 4, true, [](APose& p, double t, double u, const A& a) {
      float_(p, u);
      const auto peck = [&](double at) { return hold(t, at, at + 0.2, at + 0.24, at + 0.5); };
      const double k = peck(0.5) + peck(1.35) + 0.9 * peck(2.7);
      double gape = 0;
      for (const double at : {0.5, 1.35, 2.7}) gape = max(gape, hold(t, at + 0.02, at + 0.16, at + 0.2, at + 0.27));
      p.up -= 26 + 7 * k - 14 * hold(t, 1.9, 2.1, 2.4, 2.65);
      p.z += 0.055 * k;
      p.y -= 0.03 * k;
      p.jaw(26 * gape + 6 * max(0.0, wave(t * 3)) * hold(t, 1.7, 1.9, 2.4, 2.6) + 5 * max(0.0, wave(t * 3)) * hold(t, 3.1, 3.3, 3.7, 3.95));
      p.head({.up = 6 * gape});
      undulate(p, u * 4, {.stride = strideOf(a), .much = 0.3 + 0.25 * k});
      scull(p, u * rounds(a, 1.2 * styleOf(p).armRate), 0.9);
      p.blink(blinks(t, 2.05));
    }, {.marks = {{"bite", 0.7}}})},
    {"Attack", clip("Lunge and bite", "fight", 1.15, false, [](APose& p, double t, double, const A& a) {
      const double w = hold(t, 0, 0.26, 0.29, 0.42), s = hold(t, 0.29, 0.45, 0.56, 1.1), side = sideways(p) ? 1 : 0;
      p.z += -0.1 * w + 0.32 * s;
      p.up += -5 * w + 7 * s;
      // drawn back in an S, and let go
      bow(p, side * (34 * w - 14 * s), (1 - side) * 24 * w);
      p.tail({.sweep = -46 * w * side});
      p.head({.up = 18 * s * hold(t, 0.3, 0.4, 0.44, 0.52), .left = 16 * wave((t - 0.55) * 4.5) * hold(t, 0.55, 0.62, 0.75, 1) * side, .tilt = 8 * wave((t - 0.55) * 4.5 + 0.2) * hold(t, 0.55, 0.62, 0.75, 1)});
      p.jaw(46 * hold(t, 0.24, 0.4, 0.44, 0.5) + 5 * hold(t, 0.5, 0.6, 0.8, 1.05));
      undulate(p, t * 3, {.stride = fastStride(a), .much = 1.2 * hold(t, 0.3, 0.42, 0.6, 1)});
      fold(p, keys(t, {{0, 0}, {0.24, -1}, {0.42, 0.9}, {0.7, -0.4}, {1.15, 0}}));
      p.blink(0.45 * hold(t, 0.36, 0.44, 0.6, 0.8));
    }, {.marks = {{"bite", 0.49}}})},
    {"Threaten", clip("Threaten", "fight", 2.4, true, [](APose& p, double t, double u, const A& a) {
      float_(p, u, 0.6);
      p.up -= 5;
      fold(p, -1.3);
      p.jaw(17 + 3 * wave(t * 5));
      undulate(p, u * 3, {.stride = strideOf(a), .much = 0.5, .head = 0.35});
      p.head({.up = 5, .left = 5 * wave(u)}).look(0, -4);
      moveFins(p, "arm", {.flap = 7 * wave(t * 5), .curl = 6 * wave(t * 5 - 0.2)});
      moveFins(p, "back", {.wave = 5, .at = u * 5, .turns = 1});
      p.blink(0.28);
    })},
    {"Hurt", clip("Hit", "fight", 0.9, false, [](APose& p, double t, double, const A& a) {
      const double k = keys(t, {{0, 0}, {0.09, 1}, {0.24, 0.65}, {0.62, -0.08}, {0.9, 0}}), side = sideways(p) ? 1 : 0.4;
      p.x -= 0.07 * k;
      p.z -= 0.05 * k;
      p.roll += 16 * k;
      bow(p, 52 * side * k, -16 * k);
      undulate(p, t * 3, {.stride = strideOf(a), .much = 0.7 * hold(t, 0.1, 0.25, 0.4, 0.85)});
      p.jaw(22 * hold(t, 0, 0.07, 0.2, 0.45));
      fold(p, -1.1 * k);
      p.blink(hold(t, 0, 0.09, 0.28, 0.45));
    })},
    {"Die", clip("Roll over and die", "fight", 3.4, false, [](APose& p, double t, double, const A& a) {
      const double k = keys(t, {{0.5, 0}, {1.5, 1.06}, {2, 0.97}, {2.5, 1.01}, {3, 1}}), limp = ramp(t, 0.9, 2.2);
      bow(p, 46 * keys(t, {{0, 0}, {0.12, 1}, {0.34, -0.7}, {0.6, 0.4}, {0.9, 0}}) * (sideways(p) ? 1 : 0.3) * (1 - limp));
      undulate(p, t * 2.4, {.stride = strideOf(a), .much = 0.6 * hold(t, 0.2, 0.4, 0.8, 1.5)});
      dead(p, k, limp);
      p.y += -0.06 * hold(t, 0.4, 0.9, 1.1, 2) + 0.05 * ramp(t, 1.6, 3.2);
      p.jaw(16 * hold(t, 0, 0.1, 0.4, 0.8));
    }, {.into = "Dead", .marks = {{"over", 1.4}}})},
    {"Dead", clip("Float dead", "fight", 5, true, [](APose& p, double, double u, const A&) {
      dead(p, 1, 1);
      p.y += 0.05 + 0.014 * wave(u);
      p.roll += 4 * wave(u + 0.3);
      p.up += 1.5 * wave(u + 0.55);
      moveFins(p, "arm", {.flap = 4 * wave(u)});
      moveFins(p, "tail", {.wave = 3, .at = u});
    })},

    {"Sleep", clip("Sleep", "rest", 7, true, [](APose& p, double, double u, const A& a) {
      float_(p, u, 1.3);
      p.up -= 5;
      p.roll += 7;
      fold(p, 0.25);
      scull(p, u * rounds(a, 0.3 * styleOf(p).armRate), 0.4);
      undulate(p, u, {.stride = strideOf(a), .much = 0.1});
      p.tail({.sweep = 9 + 3 * wave(u)});
      breathe(p, u * 3, 0.6);
      p.blink(1);
    })},
    {"Call", clip("Blow bubbles", "voice", 1.8, false, [](APose& p, double t, double u, const A& a) {
      const auto puff = [&](double at) { return hold(t, at, at + 0.1, at + 0.16, at + 0.3); };
      const double k = puff(0.35) + puff(0.72) + puff(1.12), up = hold(t, 0.05, 0.35, 1.2, 1.7);
      float_(p, u, 0.4 * sin(PI * u));
      p.up += 15 * up;
      p.head({.up = 6 * up + 3 * k});
      p.jaw(19 * k);
      undulate(p, t * 1.1, {.stride = strideOf(a), .much = 0.35 * up});
      scull(p, u * 2, 0.7 * sin(PI * u));
      p.blink(0.35 * k);
    }, {.marks = {{"call", 0.4}}})},
    {"Happy", clip("Happy", "feel", 2.4, true, [](APose& p, double, double u, const A& a) {
      // round in a small ring, all of it wagging
      p.y += 0.055 * wave(u * 2);
      p.x += 0.05 * wave(u);
      p.up += 14 * wave(u * 2 + 0.25);
      p.roll += 17 * wave(u + 0.1);
      undulate(p, u * 5, {.stride = strideOf(a), .much = 0.85, .from = 0.15, .head = 0.5});
      fold(p, -0.6);
      moveFins(p, "arm", {.flap = 20 * wave(u * 5), .curl = 12 * wave(u * 5 - 0.2)});
      moveFins(p, "back", {.wave = 7, .at = u * 3, .turns = 1});
      p.jaw(9 + 3 * wave(u * 4));
      p.blink(0.3);
    })},
    {"Scared", clip("Shrink back", "feel", 2.4, true, [](APose& p, double t, double u, const A& a) {
      const double j = wave(t * 10);
      p.z -= 0.07 + 0.008 * wave(u);
      p.up += 9;
      p.x += 0.003 * j;
      fold(p, 0.8);
      p.tail({.curl = -10, .sweep = 22}).head({.up = -6 + 0.6 * j, .left = 13 * wave(u)}).look(-14 * wave(u));
      undulate(p, u * 6, {.stride = strideOf(a), .much = 0.2});
      moveFins(p, "arm", {.flap = 8 * wave(t * 5)});
      p.jaw(4 + 2 * wave(t * 5));
      p.blink(0.7 * hold(t, 1.1, 1.18, 1.26, 1.4));
    })},
    {"Beached", clip("Flop on the shore", "feel", 2.4, true, [](APose& p, double t, double u, const A& a) {
      // (the one clip with a ground: it lies on y = 0) what is small lies on its side and throws itself about; what is big lies on its belly and can only heave
      struct Flop { double h, v; };
      const double big = smoothstep(1.2, 2.6, a.leg);
      const auto flop = [&](double at) {
        const double g = min((9.81 / a.leg) * pow(slow(a), 2), 45.0), h = min(0.2, (g * pow(0.42, 2)) / 8), T = sqrt((8 * h) / g), v = clamp((t - at) / T, 0, 1);
        return Flop{4 * h * v * (1 - v), hold(t, at - 0.14, at, at + T * 0.4, at + T + 0.1)};
      };
      const Flop f = flop(0.3), g = flop(1.1);
      const double k = f.v + 0.8 * g.v;
      p.lie = 1;
      p.sink = 0.01 - (1 - big) * (f.h + 0.8 * g.h);
      p.roll += 84 * (1 - big) + 7 * big * wave(u);
      p.left += 8 * (f.v - g.v) * (1 - big);
      if (sideways(p) && big < 0.5) bow(p, 14 - 64 * k + 40 * hold(t, 0.55, 0.7, 0.8, 1) + 34 * hold(t, 1.35, 1.5, 1.6, 1.85));
      else bow(p, 14 * wave(u * 2) * (sideways(p) ? 1 : 0.2), 10 * k + 5 * wave(u));
      moveFins(p, "arm", {.flap = 14 * wave(t * 2.5) + 12 * k});
      moveFins(p, "tail", {.wave = 8, .at = u * 2});
      p.jaw(7 + 7 * wave(u * 3));
      p.blink(blinks(t, 2));
    })},
  };
  return all;
}

}  // namespace fx::animals::swimmer_clips

namespace fx {
void bring_animals_clips_swimmer() {
  // (every species of the plan asks for it)
  if (animals::CLIP_PLANS().has("swimmer")) return;
  // (put here because a gait that only swimmers have is of no use to anybody else)
  animals::registerGaits({{"swim", {.time = 1.35, .stride = 0.72, .down = 1, .lift = 0}}, {"swimfast", {.time = 0.62, .stride = 0.84, .down = 1, .lift = 0}}});
  animals::registerPlan("swimmer", animals::swimmer_clips::SWIMMER());
}
}  // namespace fx
