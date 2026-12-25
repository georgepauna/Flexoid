#include "../../core/builder.h"
#include "../../core/prims.h"
#include "../cetaceans.h"
#include "../wear.h"

namespace fx::animals {

namespace {

using namespace cetaceans;
using namespace swimmers;
using namespace swimmer_clips;
using swimmers::Place;

constexpr double OPEN = 7;
const Named<CetBuild>& BUILDS() {
  using Forehead = CetBuild::Forehead;
  static const Doubles TAIL{-0.2, -0.29, -0.365};
  static const Named<CetBuild> all{
    {"bottle", {
      .st = {S(0.352, 0.044, 0.044, 0.036, -0.002), S(0.318, 0.076, 0.074, 0.064), S(0.24, 0.103, 0.1, 0.096), S(0.12, 0.122, 0.122, 0.122), S(0.0, 0.126, 0.13, 0.13), S(-0.12, 0.104, 0.115, 0.108), S(-0.24, 0.062, 0.082, 0.072), S(-0.33, 0.033, 0.054, 0.047), S(-0.4, 0.02, 0.034, 0.03), S(-0.43, 0.018, 0.022, 0.02)},
      .head = 0.2, .chest = {0.1}, .back = {-0.1}, .tail = TAIL, .eye = {.z = 0.272, .round = -4, .r = 0.0235, .lid = 12, .slant = -8}, .mouth = {.corner = {-0.036, 0.288}, .tip = {-0.028, 0.46}, .sag = 0.004},
      .beak = {{0.32, -0.006, 0.058, 0.03}, {0.39, -0.011, 0.038, 0.0185}, {0.448, -0.006, 0.029, 0.014}}, .jaw = {{0.31, -0.054, 0.05, 0.024}, {0.39, -0.051, 0.035, 0.0155}, {0.454, -0.05, 0.028, 0.0125}},
      .melon = Forehead{0.036, 0.322, 0.058, 0.052, 0.054}, .blow = 0.225, .arm = {0.142, -38}, .fin = -0.02,
    }},
    {"slim", {
      .st = {S(0.33, 0.038, 0.036, 0.03, -0.002), S(0.296, 0.064, 0.063, 0.054), S(0.22, 0.086, 0.086, 0.082), S(0.11, 0.102, 0.106, 0.104), S(0.0, 0.105, 0.112, 0.11), S(-0.12, 0.086, 0.098, 0.09), S(-0.24, 0.05, 0.068, 0.06), S(-0.33, 0.027, 0.047, 0.04), S(-0.4, 0.017, 0.03, 0.027), S(-0.43, 0.016, 0.02, 0.018)},
      .head = 0.185, .chest = {0.09}, .back = {-0.1}, .tail = TAIL, .eye = {.z = 0.25, .round = -2, .r = 0.022, .lid = 14, .slant = 2}, .mouth = {.corner = {-0.03, 0.262}, .tip = {-0.022, 0.48}, .sag = 0.003},
      .beak = {{0.3, -0.004, 0.047, 0.024}, {0.375, -0.008, 0.027, 0.015}, {0.46, 0, 0.02, 0.0115}}, .jaw = {{0.29, -0.046, 0.042, 0.02}, {0.375, -0.043, 0.025, 0.0125}, {0.466, -0.045, 0.019, 0.0105}},
      .melon = Forehead{0.03, 0.3, 0.047, 0.043, 0.044}, .blow = 0.205, .arm = {0.13, -38}, .fin = -0.02, .style = {.much = 0.092},
    }},
    {"river", {
      .st = {S(0.29, 0.04, 0.04, 0.038, 0), S(0.255, 0.072, 0.07, 0.066), S(0.19, 0.086, 0.082, 0.084), S(0.125, 0.092, 0.086, 0.094), S(0.02, 0.12, 0.116, 0.126), S(-0.1, 0.11, 0.108, 0.114), S(-0.22, 0.068, 0.078, 0.074), S(-0.32, 0.035, 0.052, 0.048), S(-0.4, 0.02, 0.034, 0.032), S(-0.43, 0.018, 0.023, 0.022)},
      .head = 0.15, .chest = {0.06}, .back = {-0.1}, .tail = TAIL, .eye = {.z = 0.222, .round = 10, .r = 0.0165, .lid = 4, .slant = -12}, .mouth = {.corner = {-0.034, 0.232}, .tip = {-0.026, 0.52}, .sag = 0.01},
      .beak = {{0.262, -0.002, 0.046, 0.026}, {0.33, -0.003, 0.028, 0.0175}, {0.42, 0.003, 0.0225, 0.0155}, {0.5, 0.0095, 0.025, 0.0155}}, .jaw = {{0.25, -0.052, 0.042, 0.022}, {0.33, -0.055, 0.027, 0.0155}, {0.42, -0.056, 0.0215, 0.0145}, {0.506, -0.06, 0.023, 0.0145}},
      .melon = Forehead{0.05, 0.248, 0.062, 0.058, 0.056}, .blow = 0.165, .arm = {0.095, -30}, .fin = -0.06, .style = {.much = 0.095, .head = 0.14, .from = 0.34, .arms = 0.7},
    }},
    {"orca", {
      .st = {S(0.44, 0.05, 0.045, 0.042, 0.002), S(0.398, 0.084, 0.073, 0.072), S(0.3, 0.116, 0.104, 0.108), S(0.17, 0.14, 0.132, 0.138), S(0.02, 0.148, 0.144, 0.148), S(-0.12, 0.124, 0.128, 0.122), S(-0.24, 0.074, 0.088, 0.078), S(-0.33, 0.04, 0.056, 0.048), S(-0.4, 0.023, 0.035, 0.03), S(-0.43, 0.02, 0.023, 0.021)},
      .head = 0.19, .chest = {0.09}, .back = {-0.1}, .tail = TAIL, .eye = {.z = 0.292, .round = -6, .r = 0.0185, .lid = 18, .slant = 10}, .mouth = {.corner = {-0.05, 0.288}, .tip = {-0.024, 0.475}, .sag = 0.006},
      .melon = Forehead{0.034, 0.372, 0.066, 0.052, 0.07}, .blow = 0.245, .arm = {0.155, -36}, .fin = 0.02, .style = {.much = 0.08, .bank = 20},
    }},
    {"beluga", {
      .st = {S(0.36, 0.046, 0.04, 0.04, -0.008), S(0.325, 0.074, 0.066, 0.068), S(0.26, 0.088, 0.082, 0.086), S(0.19, 0.092, 0.086, 0.092), S(0.08, 0.128, 0.122, 0.132), S(-0.04, 0.132, 0.126, 0.138), S(-0.16, 0.102, 0.11, 0.108), S(-0.27, 0.056, 0.07, 0.066), S(-0.35, 0.03, 0.045, 0.042), S(-0.41, 0.02, 0.028, 0.026)},
      .head = 0.2, .chest = {0.1}, .back = {-0.1}, .tail = TAIL, .eye = {.z = 0.284, .round = 2, .r = 0.0175, .lid = 10, .slant = -12}, .mouth = {.corner = {-0.036, 0.3}, .tip = {-0.032, 0.425}, .sag = 0.003},
      .beak = {{0.345, -0.006, 0.056, 0.027}, {0.405, -0.012, 0.042, 0.018}}, .jaw = {{0.33, -0.056, 0.05, 0.026}, {0.405, -0.052, 0.039, 0.0155}},
      .melon = Forehead{0.05, 0.336, 0.074, 0.062, 0.066}, .blow = 0.225, .arm = {0.13, -30}, .fin = -0.05, .style = {.much = 0.09, .head = 0.14, .from = 0.34, .arms = 0.8},
    }},
    {"tusker", {
      .st = {S(0.375, 0.046, 0.044, 0.046, -0.002), S(0.34, 0.078, 0.075, 0.077), S(0.27, 0.098, 0.093, 0.097), S(0.18, 0.106, 0.1, 0.108), S(0.05, 0.128, 0.122, 0.13), S(-0.08, 0.122, 0.12, 0.124), S(-0.2, 0.082, 0.092, 0.086), S(-0.3, 0.043, 0.056, 0.052), S(-0.37, 0.025, 0.036, 0.034), S(-0.41, 0.02, 0.025, 0.024)},
      .head = 0.2, .chest = {0.1}, .back = {-0.1}, .tail = TAIL, .eye = {.z = 0.29, .round = -2, .r = 0.018, .lid = 12, .slant = -6}, .mouth = {.corner = {-0.036, 0.318}, .tip = {-0.03, 0.42}, .sag = 0.004},
      .melon = Forehead{0.03, 0.352, 0.066, 0.058, 0.056}, .blow = 0.235, .arm = {0.13, -34}, .fin = -0.05, .style = {.much = 0.085, .from = 0.36, .arms = 0.6},
    }},
    {"porpoise", {
      .st = {S(0.385, 0.04, 0.038, 0.036, -0.004), S(0.35, 0.07, 0.069, 0.066), S(0.27, 0.102, 0.102, 0.104), S(0.14, 0.124, 0.126, 0.13), S(0.0, 0.126, 0.13, 0.132), S(-0.12, 0.1, 0.11, 0.104), S(-0.24, 0.056, 0.076, 0.066), S(-0.33, 0.03, 0.05, 0.042), S(-0.4, 0.019, 0.03, 0.027), S(-0.425, 0.017, 0.022, 0.02)},
      .head = 0.18, .chest = {0.09}, .back = {-0.1}, .tail = TAIL, .eye = {.z = 0.282, .round = -4, .r = 0.0265, .lid = 6, .slant = -10}, .mouth = {.corner = {-0.024, 0.318}, .tip = {-0.026, 0.42}, .sag = 0.008},
      .melon = Forehead{0.018, 0.352, 0.062, 0.052, 0.05}, .blow = 0.225, .arm = {0.145, -40}, .fin = -0.03, .style = {.much = 0.09},
    }},
  };
  return all;
}
const CetShape& shape(const Traits& t) { return cetShape(t, BUILDS(), OPEN); }

/** A tooth that never stopped: out through the lip on its left side, wound to the left as every one of them is. */
void tusk(Kit& k, const CetShape& s, double long_) {
  const double l = 0.46 * long_, r = 0.0125 * sqrt(min(1, long_ + 0.2));
  const Skin skin = k.on("Head");
  const Vec3 a(0.016, s.P(0.012, 0.34)[1], s.h.nose() - 0.02), d = Vec3(0.035, 0.02, 1).normalize(), x = Vec3(0, 1, 0).cross(d).normalize(), y = Vec3().crossVectors(d, x);
  const Curve c = curve({a, a.clone().addScaledVector(d, l * 0.5).add(Vec3(0, 0.004, 0)), a.clone().addScaledVector(d, l)});
  const auto wide = [&](double f) { return r * (1 - 0.86 * pow(f, 1.3)); };
  const int n = 64;
  sweep(k.sink("tusk"), filled(24, [&](int i) { return c(i / 23.0); }), [&](double f) { return Girth(wide(f)); }, skin, {.cols = 12, .caps = true});
  // the winding: three ridges round it, with dark in between
  struct Ridge { const char* ch; double off, w; };
  for (int i = 0; i < 3; i++) for (const Ridge& g : {Ridge{"tusk", 0, 0.34}, Ridge{"groove", 0.5, 0.17}}) {
    sweep(k.sink(g.ch), filled(n + 1, [&](int j) {
      const double f = double(j) / n * 0.94, q = -f * TAU * 3.4 * long_ + ((i + g.off) / 3) * TAU;
      return Vec3(c(f).addScaledVector(x, cos(q) * wide(f) * 0.93).addScaledVector(y, sin(q) * wide(f) * 0.93));
    }), [&](double f) { return Girth(wide(f * 0.94) * g.w); }, skin, {.cols = 5, .caps = true});
  }
  // the lip it comes through
  k.coat("", [&](Sink& sink) { sweep(sink, filled(17, [&](int i) { const double q = (i / 16.0) * TAU; return Vec3(c(0.075).addScaledVector(x, cos(q) * r * 1.15).addScaledVector(y, sin(q) * r * 1.15)); }), r * 0.42, skin, {.cols = 7}); });
}

// ---- how it moves ------------------------------------------------------------------------------------------------------------------------------
/** Its flippers brought together before its chest, `k` 0 to 1; under 0 they are held out. */
void clapping(APose& p, double k) { moveFins(p, "arm", k > 0 ? FinMove{.flap = -46 * k, .sweep = -8 * k, .curl = -26 * k} : FinMove{.flap = -26 * k, .sweep = 12 * k}); }
OwnClips clips() {
  return cetClips().take({
    {"Leap", clip("Leap in an arc", "tricks", 3.2, false, [](APose& p, double t, double, const ClipContext& a) {
      // up at full speed, over with its back rounded to the arc it flies, and in again through the hole its beak makes
      const double from = 1;
      const Leap l = leap(a, t, from, 0.95, 1.5);
      const double mid = (from + l.back) / 2, air = hold(t, from - 0.08, from + 0.12, l.back - 0.06, l.back + 0.12);
      p.y += plunge(l, t, from, 0.34, 3.2);
      p.up += keys(t, {{0, 0}, {0.4, -30}, {from - 0.32, 14}, {from, 64}, {mid, 2}, {l.back, -62}, {l.back + 0.14, -56}, {l.back + 0.5, -14}, {l.back + 0.85, 8}, {3.2, 0}});
      arc(p, 26 * hold(t, 0.3, 0.62, 0.72, from) - 62 * hold(t, from - 0.02, mid - 0.1, mid + 0.12, l.back + 0.12) + 30 * hold(t, l.back + 0.05, l.back + 0.36, l.back + 0.5, 3.1));
      undulate(p, t * 2.7, {.stride = a.gaits["swimfast"].stride, .much = 1.3 * hold(t, 0.2, 0.5, from - 0.05, from + 0.12) + 0.6 * hold(t, l.back + 0.2, l.back + 0.5, 2.8, 3.2)});
      p.roll += 9 * air * wave((t - from) * 0.5);
      fold(p, keys(t, {{0, 0}, {0.4, 0.9}, {from, 1}, {mid, 0.35}, {l.back, 1.1}, {3.2, 0}}));
      p.jaw(9 * air).look(0, -6 * air);
    }, {.speed = 0.75, .marks = {{"out", 1}}})},
    {"SpinLeap", clip("Leap and spin", "tricks", 3.2, false, [](APose& p, double t, double, const ClipContext& a) {
      // straight up out of a tight turn, three times round itself, and flat on its side
      const double from = 1;
      const Leap l = leap(a, t, from, 1.05, 1.55);
      const double mid = (from + l.back) / 2, air = hold(t, from, from + 0.1, l.back - 0.02, l.back + 0.1);
      p.y += plunge(l, t, from, 0.34, 3.2);
      p.up += keys(t, {{0, 0}, {0.4, -30}, {from - 0.3, 22}, {from, 76}, {mid, 58}, {l.back, 12}, {l.back + 0.3, -14}, {3.2, 0}});
      p.roll += 1080 * keys(t, {{from - 0.3, 0}, {from, 0.07}, {l.back, 0.94}, {l.back + 0.5, 1}});
      arc(p, 20 * hold(t, 0.3, 0.6, 0.7, from) - 16 * air * wave((t - from) * 1.6));
      p.spine({.left = 15 * air}).tail({.sweep = 20 * air});
      undulate(p, t * 2.7, {.stride = a.gaits["swimfast"].stride, .much = 1.4 * hold(t, 0.2, 0.5, from, from + 0.1) + 0.5 * hold(t, l.back + 0.2, l.back + 0.5, 2.8, 3.2)});
      // (arms in to spin faster, out to stop)
      fold(p, keys(t, {{0, 0}, {0.4, 0.9}, {from, 1.2}, {l.back - 0.25, 1.1}, {l.back, -1}, {l.back + 0.5, -0.4}, {3.2, 0}}));
      p.jaw(10 * air).blink(hold(t, l.back - 0.05, l.back + 0.02, l.back + 0.12, l.back + 0.3));
    }, {.marks = {{"out", 1}}})},
    {"TailWalk", clip("Walk on its tail", "tricks", 2.4, true, [](APose& p, double t, double u, const ClipContext& a) {
      // it stands on a tail that never stops: the flukes do four strokes a second, the rest hardly sways
      p.up += 80 + 3 * wave(u * 2);
      p.y += 0.44 + 0.016 * wave(u * 6);
      p.roll += 9 * wave(u);
      undulate(p, u * 6, {.stride = a.gaits["swim"].stride, .much = 1.05, .from = 0.55, .head = 0.02});
      arc(p, 10);
      p.head({.up = -26 + 4 * wave(u * 2 + 0.2), .left = 5 * wave(u + 0.2)});
      moveFins(p, "arm", {.flap = 16 + 14 * wave(u * 3), .curl = 8 * wave(u * 3 - 0.2)}, 'L');
      moveFins(p, "arm", {.flap = 16 + 14 * wave(u * 3 + 0.45), .curl = 8 * wave(u * 3 + 0.25)}, 'R');
      p.jaw(11 + 5 * wave(u * 3)).blink(blinks(t, 1.7));
    }, {.speed = 0.3})},
    {"Call", clip("Click and whistle", "voice", 2.4, false, [](APose& p, double t, double u, const ClipContext& a) {
      // a creak of clicks out of the forehead, and then two whistles with the whole head
      const double k = hold(t, 0, 0.25, 1.95, 2.35), creak = hold(t, 0.2, 0.3, 0.95, 1.05), w = hold(t, 1.12, 1.24, 1.38, 1.5) + hold(t, 1.6, 1.72, 1.86, 2.02);
      float_(p, u, 0.4 * sin(PI * u));
      p.up += 8 * k + 7 * w;
      p.head({.up = 5 * k + 11 * w - 4 * creak + 1.6 * creak * wave(t * 11), .tilt = 11 * hold(t, 1.05, 1.25, 1.5, 1.62) - 11 * hold(t, 1.52, 1.72, 1.9, 2.2)});
      p.jaw(4 * creak + 1.5 * creak * wave(t * 11) + 17 * w);
      melon(p, creak * (0.8 + 0.5 * wave(t * 11)) + 0.7 * w);
      undulate(p, t * 1.25, {.stride = a.gaits["swim"].stride, .much = 0.45 * k});
      scull(p, t * 0.8, 0.8 * k);
      moveFins(p, "arm", {.flap = 16 * w});
      p.blink(0.35 * w);
    }, {.marks = {{"call", 0.2}, {"whistle", 1.15}}})},
    {"SpyHop", clip("Look about over the water", "tricks", 5.4, false, [](APose& p, double t, double, const ClipContext& a) {
      // up like a post until both eyes are out, once round to see who is there, and down the way it came
      const double k = keys(t, {{0, 0}, {1.1, 1.04}, {1.5, 1}, {3.9, 1}, {5.2, 0}}), dip = hold(t, 0, 0.3, 0.4, 0.85), turn = keys(t, {{1.2, 0}, {1.9, 48}, {2.6, 44}, {3.5, -46}, {4, -42}, {5, 0}});
      p.up += 86 * k - 14 * dip;
      p.y += 0.42 * k - 0.07 * dip + 0.012 * k * wave(t * 0.9);
      p.roll += turn;
      p.head({.up = -22 * k, .left = 0.12 * turn});
      arc(p, 9 * k);
      undulate(p, t * 1.5, {.stride = a.gaits["swim"].stride, .much = 0.75 * hold(t, 0.2, 0.5, 4.6, 5.3), .from = 0.5, .head = 0.03});
      moveFins(p, "arm", {.flap = 14 * k + 11 * k * wave(t * 1.1), .twist = 16 * k * wave(t * 1.1 + 0.25)}, 'L');
      moveFins(p, "arm", {.flap = 14 * k + 11 * k * wave(t * 1.1 + 0.4), .twist = 16 * k * wave(t * 1.1 + 0.65)}, 'R');
      p.look(0.14 * turn, -4 * k).blink(blinks(t, 1.45, 3.05, 4.1));
      p.jaw(7 * hold(t, 2.5, 2.7, 3, 3.2));
    })},
    {"Blow", clip("Come up to breathe", "move", 2.8, false, [](APose& p, double t, double u, const ClipContext& a) {
      // the forehead breaks the water first; out with the old air, in with the new, and over like a wheel
      const double k = pow(sin(PI * u), 2);
      p.y += 0.12 * keys(t, {{0, 0}, {0.3, -0.35}, {1, 1}, {1.5, 0.75}, {2.3, -0.4}, {2.8, 0}});
      p.up += keys(t, {{0, 0}, {0.55, 21}, {1.05, 5}, {1.6, -26}, {2.2, -13}, {2.8, 0}});
      arc(p, -34 * hold(t, 0.75, 1.35, 1.6, 2.3) + 12 * hold(t, 0.1, 0.5, 0.7, 1));
      undulate(p, t * 1.1, {.stride = a.gaits["swim"].stride, .much = 0.65 * k});
      fold(p, 0.5 * k);
      spout(p, t, 0.82, 0.95);
      p.head({.up = 5 * hold(t, 0.7, 0.85, 1, 1.25)}).blink(0.8 * hold(t, 0.76, 0.84, 1, 1.15));
    }, {.speed = 0.45, .marks = {{"blow", 0.82}}})},
    {"SurfAhead", clip("Ride the bow wave", "tricks", 3.4, true, [](APose& p, double t, double u, const ClipContext& a) {
      // it lies in the push of the ship and need not swim: it steers, looks up at who is watching, and hops
      const double hop = max(0.0, wave(u * 2 - 0.25)), way = wave(u);
      p.y += 0.12 * wave(u * 2 - 0.25);
      p.up += 17 * wave(u * 2) - 2;
      p.x += 0.11 * way;
      p.left += 9 * wave(u + 0.25);
      p.roll += 24 * wave(u - 0.02);
      arc(p, -24 * hop + 9 * (1 - hop));
      undulate(p, u * 6, {.stride = a.gaits["swimfast"].stride, .much = 0.4 + 0.35 * max(0.0, wave(u * 2 + 0.08))});
      fold(p, 0.75);
      moveFins(p, "arm", {.twist = 10 * way});
      p.look(11 * way, 9 * hold(u, 0.1, 0.2, 0.38, 0.48)).jaw(6 + 5 * hop).blink(blinks(t, 2.4));
    }, {.speed = 1.5})},
    {"Nod", clip("Nod and laugh", "tricks", 2.4, true, [](APose& p, double, double u, const ClipContext& a) {
      // half out of the water, its whole neck says yes
      const double n = wave(u * 4);
      p.up += 52 - 5 * wave(u * 4 - 0.12);
      p.y += 0.17 + 0.014 * wave(u * 4 + 0.2);
      arc(p, 12 + 5 * wave(u * 4 - 0.15));
      p.head({.up = -15 + 26 * n, .tilt = 6 * wave(u)}).spine({.arch = -9 * n});
      p.jaw(17 + 11 * wave(u * 4 + 0.12));
      undulate(p, u * 4, {.stride = a.gaits["swim"].stride, .much = 0.5, .from = 0.5, .head = 0.03});
      moveFins(p, "arm", {.flap = 9 + 13 * wave(u * 4 - 0.1), .curl = 7 * wave(u * 4 - 0.3)});
      melon(p, 0.4 + 0.4 * n);
      p.blink(0.25).look(5 * wave(u));
    })},
    {"Clap", clip("Clap its flippers", "tricks", 2.2, true, [](APose& p, double t, double u, const ClipContext& a) {
      const double c = 0.5 + 0.5 * wave(u * 5), hit = pow(c, 3);
      p.up += 74 + 2 * wave(u);
      p.y += 0.3 + 0.012 * wave(u * 5 + 0.1);
      p.roll += 5 * wave(u);
      arc(p, 15);
      p.head({.up = -24 - 5 * hit, .tilt = 8 * wave(u + 0.1)});
      clapping(p, 1.45 * c - 0.45);
      undulate(p, u * 4, {.stride = a.gaits["swim"].stride, .much = 0.7, .from = 0.55, .head = 0.02});
      p.jaw(13 + 5 * hit).blink(max(0.2, blinks(t, 1.3)));
    })},
    {"Rest", clip("Rest on the surface", "rest", 8, true, [](APose& p, double t, double u, const ClipContext& a) {
      // it lies there like a log, tail hanging, and lets the swell lift it; one breath on the way
      const double b = hold(t, 2.2, 2.7, 3, 3.9);
      float_(p, u, 1.4);
      p.y += 0.015 * b;
      p.up += 4 * b - 3;
      arc(p, -15 - 4 * wave(u) + 7 * b);
      moveFins(p, "arm", {.flap = -13 + 6 * wave(u * 2), .curl = -8 + 5 * wave(u * 2 - 0.2)});
      undulate(p, u * 2, {.stride = a.gaits["swim"].stride, .much = 0.12});
      spout(p, t, 2.55, 1.1, 0.75);
      p.blink(0.62 + 0.38 * hold(t, 4.4, 4.7, 7.3, 7.7) - 0.4 * b).head({.up = 2 * wave(u * 2 + 0.3)});
    }, {.marks = {{"blow", 2.55}}})},
    {"Sleep", clip("Sleep with one eye open", "rest", 8, true, [](APose& p, double, double u, const ClipContext& a) {
      // only half of its head may sleep at a time, or nobody would breathe
      float_(p, u, 1.5);
      p.up -= 7;
      p.roll += 12 + 4 * wave(u);
      fold(p, 0.3);
      scull(p, u * 2, 0.35);
      undulate(p, u * 2, {.stride = a.gaits["swim"].stride, .much = 0.16});
      arc(p, -11);
      p.gape = styleOf(p).gape;
      p.shut = 0;
      wink(p, "Right", 1);
      wink(p, "Left", 0.34 + 0.5 * hold(u, 0.62, 0.64, 0.655, 0.69));
      p.look(6 * wave(u), 0);
    })},
    {"Attack", clip("Ram with the snout", "fight", 1.5, false, [](APose& p, double t, double, const ClipContext& a) {
      // no biter by nature: it hits with all its weight behind the beak
      const double w = hold(t, 0, 0.36, 0.4, 0.58), s = keys(t, {{0.4, 0}, {0.62, 1}, {0.72, 0.86}, {1.5, 0}}), hit = hold(t, 0.58, 0.63, 0.66, 0.95);
      p.z += -0.13 * w + 0.36 * s;
      p.up += -15 * w + 13 * hit;
      arc(p, 34 * w - 20 * hit);
      p.head({.up = 8 * w - 14 * hit});
      undulate(p, t * 3, {.stride = a.gaits["swimfast"].stride, .much = 1.5 * hold(t, 0.34, 0.48, 0.6, 0.8) + 0.4 * hold(t, 0.8, 1, 1.2, 1.5)});
      fold(p, keys(t, {{0, 0}, {0.34, -1}, {0.6, 1.1}, {0.8, -0.8}, {1.5, 0}}));
      p.jaw(20 * hold(t, 0.72, 0.82, 0.95, 1.2)).blink(0.8 * hit);
    }, {.marks = {{"hit", 0.62}}})},
  });
}

// ---- what it wears -----------------------------------------------------------------------------------------------------------------------------
void cap(Kit& k) {
  const Anchor& a = k.need("hat");
  const double r = a.r * 1.02;
  const Skin s = k.on(a.bone);
  const Mat4 m = shift(k.stand("hat", {.up = -r * 0.12, .ahead = -r * 0.12}), 0, 0, 0, -5, 0, -6);
  lathe(k.sink("band"), times(r, {{1.0, -0.34}, {1.03, -0.3}, {1.05, 0.46}, {0.96, 0.5}}), m, s, {.cols = k.n(30)});
  // the top: stiff at its edge, higher in front, sunk in the middle
  lathe(k.sink("top"), times(r, {{1.03, 0.42}, {1.16, 0.6}, {1.38, 0.76}, {1.42, 0.83}, {1.36, 0.9}, {0.9, 0.93}, {0.4, 0.86}, {0, 0.85}}), m, s, {.cols = k.n(34), .warp = [](Vec3& p, double, int i) { if (i) p.y += (0.16 * p.z + 0.1 * max(0.0, p.z)) * min(1, i / 3.0); }});
  k.cord("band", filled(25, [&](int i) { const double q = (i / 24.0) * TAU, z = sin(q) * r * 1.42; return at3(m, cos(q) * r * 1.42, r * 0.83 + 0.16 * z + 0.1 * max(0.0, z), z); }), r * 0.035, s, {.cols = 6});
  hoop(k, "gold", m, r * 1.06, r * 0.43, r * 0.03, s);
  // the peak: a crescent over the brow, with a rim
  const double A0 = 0.16 * PI, A1 = 0.84 * PI;
  const auto out = [&](double q, double v) { return r * (1.02 + v * 0.62 * pow(max(0.0, sin(((q - A0) / (A1 - A0)) * PI)), 0.55)); };
  const auto drop = [&](double v) { return r * (0.06 - 0.17 * v * v); };
  const auto crescent = [&](double v, double up) { return filled(13, [&](int i) { const double q = lerp(A0, A1, i / 12.0); return at3(m, cos(q) * out(q, v), drop(v) + up, sin(q) * out(q, v)); }); };
  const auto still = [&](const Vec3&) { return s; };
  for (int g : {1, -1}) sheet(k.sink("peak"), 5, 24, [&](double u, double v, Vec3& p) { const double q = lerp(A0, A1, u); p.set(cos(q) * out(q, v), drop(v) + g * r * 0.022, sin(q) * out(q, v)).applyMatrix4(m); }, still, Vec3(0, g, 0).transformDirection(m));
  k.cord("peak", crescent(1, 0), r * 0.045, s, {.cols = 6});
  // the cord over it, twisted, on two buttons
  const auto c = crescent(0.06, r * 0.13);
  const Vec3 up = Vec3(0, 1, 0).transformDirection(m);
  rope(k, "gold", mapped(c, [&](const Vec3& p) { return RingPoint{p, up}; }), r * 0.06, s);
  for (const Vec3& p : {c[0], c[12]}) k.bead("gold", p, r * 0.1, s, {.rows = 6, .cols = 9});
  // on its front a small anchor in a ring of cord
  const Mat4 F = shift(m, 0, r * 0.66, r * 1.27, 22);
  const auto P = [&](double x, double y) { return at3(F, x * r, y * r, 0.04 * r); };
  k.cord("gold", {P(0, 0.2), P(0, 0), P(0, -0.2)}, r * 0.032, s, {.cols = 6});
  k.cord("gold", {P(-0.12, 0.1), P(0, 0.1), P(0.12, 0.1)}, r * 0.026, s, {.cols = 6});
  k.cord("gold", {P(-0.19, -0.04), P(-0.12, -0.16), P(0, -0.21), P(0.12, -0.16), P(0.19, -0.04)}, r * 0.032, s, {.cols = 6});
  k.bead("gold", P(0, 0.23), r * 0.05, s, {.rows = 5, .cols = 7});
  // it stays on in a leap: a strap under the chin
  const Vec3 w = flank(k, a.at.z, 0).p;
  const double from = (asin(min(0.97, (0.98 * r) / w.x)) * 180) / PI - 12;
  const auto o = k.strap("strap", {0, w.y, a.at.z}, {0, 0.12, 1}, {.wide = r * 0.15, .thick = r * 0.045, .arc = V2{from, 360 - from}, .skin = k.trunkAt});
  const RingPoint& b = o[size_t(round(double(o.size()) * 0.22))];
  buckle(k, "gold", b, r * 0.2, Vec3(0, 1, 0).addScaledVector(b.n, -b.n.y), k.trunkAt(b.p));
}

void goggles(Kit& k) {
  const Skin s = k.on("Head");
  const Kit::Rim e = k.rims[0];
  const double r = max(e.r * 1.42, 0.026);
  // the strap first: round the head behind the eyes, and one over the forehead from glass to glass
  const Vec3 plane(0, 0.16, 1);
  const auto o = k.strap("strap", {0, e.at[1] - r * 0.05, e.at[2] - r * 0.25}, plane, {.wide = r * 0.5, .thick = r * 0.13, .skin = k.trunkAt});
  const RingPoint& b = o[size_t(round(double(o.size()) * 0.12))];
  buckle(k, "metal", b, r * 0.62, Vec3().crossVectors(plane, b.n), k.trunkAt(b.p));
  for (const Kit::Rim& e2 : k.rims) {
    const Vec3 n = Vec3(sign(e2.at[0]), 0.05, 0.26).normalize();
    const Mat4 m = stud(Vec3(e2.at).addScaledVector(n, -e.r * 0.1), n, {0, 1, 0});
    // a skirt that follows the skin, a screwed ring, the glass
    lathe(k.sink("rubber"), times(r, {{1.5, 0.1}, {1.42, 0.34}, {1.18, 0.6}, {1.1, 0.72}}), m, s, {.cols = k.n(28), .warp = [&](Vec3& p, double, int i) {
      if (i > 1) return;
      Vec3 w = p.clone().applyMatrix4(m);
      const Onto on = k.flesh.onto(w, true);
      p.y -= w.sub(on.p).dot(n) - (i ? r * 0.3 : -r * 0.03);
    }});
    lathe(k.sink("frame"), times(r, {{1.0, 0.6}, {1.22, 0.6}, {1.26, 0.7}, {1.24, 0.94}, {1.12, 1.02}, {1.0, 0.94}, {0.98, 0.7}}), m, s, {.cols = 32, .warp = [](Vec3& p, double a, int i) {
      if (i <= 1 || i >= 4) return;
      const double f = 1 + 0.035 * sign(sin(a * 16));
      p.x *= f;
      p.z *= f;
    }});
    lathe(k.sink("glass"), times(r, {{1.0, 0.86}, {0.8, 0.98}, {0.45, 1.08}, {0, 1.12}}), m, s, {.cols = k.n(24)});
    for (int v : {1, -1}) k.bead("metal", at3(m, 0, r * 0.8, v * r * 1.27), r * 0.12, s, {.rows = 5, .cols = 7});
  }
}

void pearls(Kit& k) {
  const Anchor& a = k.need("neck");
  const double R = a.r;
  const auto put = [&](double d, double lean, double r, int odd) {
    // graded: the biggest hang lowest
    const auto ring = k.ring(a.at.clone().addScaledVector(a.ahead, d), a.ahead.clone().add(Vec3(0, lean, 0)).normalize(), 72);
    Doubles run{0};
    for (int i = 1; i <= 72; i++) run.push_back(run[i - 1] + ring[i % 72].p.distanceTo(ring[i - 1].p));
    const double L = run[72];
    const auto size = [&](double l) { return r * (0.68 + 0.52 * pow(0.5 - 0.5 * cos((l / L) * TAU), 1.3)); };
    double l = size(0);
    for (int n = 0; l < L - size(0) * 0.6; n++) {
      const double q = size(l);
      int i = 0;
      while (!(run[i + 1] > l)) i++;
      const Vec3 p = ring[i].p.clone().lerp(ring[(i + 1) % 72].p, (l - run[i]) / (run[i + 1] - run[i])).addScaledVector(ring[i].n, q * 0.72);
      k.bead(n % odd == 0 ? "rose" : "pearl", p, q, k.trunkAt(p), {.rows = 7, .cols = 10});
      l += q + size(l + q) * 1.0;
    }
    return ring;
  };
  put(0, 0.05, R * 0.105, 6);
  const RingPoint low = put(-R * 0.3, 0.22, R * 0.125, 5)[36];
  const Skin s = k.trunkAt(low.p);
  // a scallop with one big pearl in it, under the throat
  const Vec3 c = low.p.clone().addScaledVector(low.n, R * 0.24), y = low.n, z = a.ahead.clone().addScaledVector(y, -a.ahead.dot(y)).normalize();
  const Mat4 m = Mat4().makeBasis(Vec3().crossVectors(y, z), y, z).setPosition(c);
  const double W = R * 0.36;
  for (int g : {1, -1}) sheet(k.sink("shell"), 8, 33, [&](double u, double v, Vec3& p) {
    const double q = lerp(-1.15, 1.15, u), rib = cos(u * 32 * PI / 2.0), l = W * v * (1 + 0.05 * rib * v);
    p.set(sin(q) * l, W * (0.22 * v * v - 0.12) + rib * W * 0.03 * v + g * W * 0.02, -cos(q) * l + W * 0.45).applyMatrix4(m);
  }, [&](const Vec3&) { return s; }, y.clone().multiplyScalar(g));
  k.bead("shell", at3(m, 0, -W * 0.1, W * 0.45), {W * 0.3, W * 0.1, W * 0.14}, s, {.rows = 6, .cols = 9});
  k.bead("pearl", at3(m, 0, W * 0.16, -W * 0.05), W * 0.32, s, {.rows = 9, .cols = 14});
  k.bead("gold", at3(m, 0, -W * 0.02, W * 0.6), W * 0.12, s, {.rows = 6, .cols = 8});
}

void buoy(Kit& k) {
  const Anchor& a = k.need("neck");
  const int N = 64;
  const double r = a.r * 0.27;
  const auto ring = k.ring(a.at.clone().addScaledVector(a.ahead, r * 0.35), a.ahead, N, r * 0.72);
  // (stiff: a ring keeps its own round shape, so what it lies on is made even)
  Vec3 mid;
  for (const RingPoint& q : ring) mid.add(q.p);
  mid.multiplyScalar(1.0 / N);
  double big = -INF;
  for (const RingPoint& q : ring) big = max(big, q.p.distanceTo(mid));
  struct At { Vec3 p, d; };
  const auto at = [&](double f, double up = 0) {
    const double i = mod(mod(f * N, N) + N, N), j = floor(i);
    const Vec3 p = ring[size_t(j)].p.clone().lerp(ring[(size_t(j) + 1) % N].p, i - j);
    Vec3 d = p.clone().sub(mid);
    const double l = d.length();
    d.divideScalar(l);
    return At{mid.clone().addScaledVector(d, lerp(l, big, 0.55) + up), d};
  };
  const Skin s = k.trunkAt(mid);
  for (int i = 0; i < 8; i++) sweep(k.sink(i % 2 ? "red" : "white"), filled(9, [&](int j) { return at((i + j / 8.0) / 8 - 1 / 16.0).p; }), i % 2 ? r * 1.035 : r, s, {.cols = 14, .up = a.ahead});
  // the grab line: held at every red band, slack between them
  for (int i = 0; i < 4; i++) {
    const double f = (i * 2 + 1) / 8.0;
    rope(k, "rope", filled(11, [&](int j) {
      const double u = j / 10.0;
      const At e = at(f + u / 4, r * (1.12 + 0.5 * sin(PI * u)));
      return RingPoint{e.p.clone().addScaledVector(a.ahead, r * 0.15 * sin(PI * u)), e.d};
    }), r * 0.13, s);
    for (double g : {-0.018, 0.018}) {
      const At e = at(f + g);
      rope(k, "rope", filled(14, [&](int j) {
        const double t = (j / 14.0) * TAU;
        const Vec3 o = e.d.clone().multiplyScalar(cos(t)).addScaledVector(a.ahead, sin(t));
        return RingPoint{e.p.clone().addScaledVector(o, r * 1.1), o};
      }), r * 0.11, s, true);
    }
  }
}

void tag(Kit& k) {
  const Rig g = rig(k, "strap", "metal", {.wide = 0.26, .round = 30});
  const Anchor& a = k.need("neck");
  const double R = a.r;
  // the beacon rides on the strap behind the blowhole: a capsule in two halves, a seam, an aerial that whips back
  const Place f = lay(k, g.front, g.thick);
  const Mat4 m = shift(stud(f), 0, R * 0.17, -R * 0.05, 90), lamp = shift(m, 0, R * 0.02, -R * 0.19, -90);
  lathe(k.sink("case"), times(R, {{0, -0.37}, {0.15, -0.34}, {0.2, -0.24}, {0.2, 0.15}, {0.175, 0.3}, {0.1, 0.385}, {0, 0.4}}), m, f.skin, {.cols = 18});
  for (double y : {0.13, -0.18}) hoop(k, "dark", m, R * 0.2, R * y, R * 0.028, f.skin);
  lathe(k.sink("light"), times(R, {{0.085, 0}, {0.075, 0.07}, {0.04, 0.11}, {0, 0.12}}), lamp, f.skin, {.cols = 12});
  hoop(k, "metal", lamp, R * 0.09, 0, R * 0.02, f.skin);
  strand(k, "dark", {at3(m, 0, -R * 0.3, -R * 0.08), at3(m, 0, -R * 0.5, -R * 0.4), at3(m, 0, -R * 0.95, -R * 0.72)}, [&](double v) { return Girth(R * (0.034 - 0.02 * v)); }, f.skin, {.cols = 6});
  k.bead("light", at3(m, 0, -R * 0.96, -R * 0.73), R * 0.034, f.skin, {.rows = 5, .cols = 7});
  // the camera at its left side, looking ahead, on a plate with four screws
  const double z = lerp(a.at.z, k.need("girth").at.z, 0.18);
  const Place p = flank(k, z, 34, g.thick * 1.6), under = flank(k, z, 34);
  const Mat4 n = shift(stud(p), 0, 0, 0);
  const PatchAt on = patch(k, "dark", under, {R * 0.24, R * 0.3}, {.off = g.thick * 0.9, .thick = g.thick * 0.8, .square = true});
  for (const V2& c : {V2{0.75, 0.75}, V2{-0.75, 0.75}, V2{0.75, -0.75}, V2{-0.75, -0.75}}) { const Place q = on(c[0], c[1], R * 0.01); k.bead("metal", q.p, R * 0.026, q.skin, {.rows = 4, .cols = 6}); }
  box(k.sink("case"), shift(n, 0, R * 0.14, -R * 0.04), {R * 0.26, R * 0.2, R * 0.36}, p.skin);
  box(k.sink("dark"), shift(n, 0, R * 0.14, -R * 0.12), {R * 0.275, R * 0.215, R * 0.05}, p.skin);
  const Mat4 L = shift(n, 0, R * 0.14, R * 0.12, 90);
  lathe(k.sink("dark"), times(R, {{0.105, 0}, {0.105, 0.14}, {0.13, 0.15}, {0.13, 0.2}, {0.095, 0.2}, {0.09, 0.12}}), L, p.skin, {.cols = 16});
  lathe(k.sink("glass"), times(R, {{0.095, 0.15}, {0.06, 0.19}, {0, 0.205}}), L, p.skin, {.cols = 14});
  k.bead("light", at3(n, R * 0.08, R * 0.245, -R * 0.14), R * 0.026, p.skin, {.rows = 4, .cols = 6});
  // a plate with its number punched in at its right side
  const Place w = flank(k, z, 146);
  const PatchAt q = patch(k, "plate", w, {R * 0.22, R * 0.32}, {.off = g.thick * 1.1, .thick = g.thick * 0.6, .hem = "metal", .square = true});
  for (const V3& c : {V3{-0.35, 0.45, 0.36}, V3{-0.35, -0.12, 0.2}, V3{-0.35, -0.5, 0.12}, V3{0.25, 0.1, 0.62}})
    k.cord("dark", mapped(List<double>{-1, 0, 1}, [&](double v) { return q(c[0], c[1] + v * c[2] * 0.5, R * 0.006).p; }), Girth(R * 0.01, R * 0.028), w.skin, {.cols = 6, .up = w.n});
}

void ball(Kit& k) {
  const Anchor& a = k.need("nose");
  const Skin s = k.on("Head");
  const bool tusk = k.b("tusk") > 0.02;
  const double R = clamp(k.need("neck").r * 0.72, 0.06, 0.095);
  const Vec3 up = Vec3(0, 1, tusk ? 0.1 : 0.22).normalize();
  // (one that carries a sword has put it through)
  const Vec3 c = tusk ? a.at.clone().add(Vec3(0.022, 0.02, 0.02 + 0.2 * k.b("tusk"))) : a.at.clone().addScaledVector(up, R * 0.97 + a.r * 0.35).add(Vec3(0, 0, -R * 0.12));
  const Mat4 m = shift(Mat4().setPosition(c), 0, 0, 0, tusk ? 74 : 24, 0, 18);
  const int rows = 12;
  constexpr const char* gores[] = {"red", "white", "blue", "white", "yellow", "white"};
  for (int g = 0; g < 6; g++) lathe(k.sink(gores[g]), filled(rows + 1, [&](int i) { const double v = lerp(-1.25, 1.25, double(i) / rows); return V2{cos(v) * R, sin(v) * R}; }), m, s, {.cols = 6, .arc = V2{(g / 6.0) * TAU, ((g + 1) / 6.0) * TAU}});
  for (int y : {1, -1}) {
    lathe(k.sink("white"), mapped(List<double>{1.2, 1.35, 1.5, PI / 2}, [&](double v) { return V2{cos(v) * R * 1.015, sin(v) * R * 1.015 * y}; }), m, s, {.cols = 18, .flip = y < 0});
    hoop(k, "ring", m, cos(1.22) * R * 1.01, sin(1.22) * R * y, R * 0.022, s);
  }
  k.bead("ring", at3(m, 0, R * 1.01, 0), R * 0.06, s, {.rows = 4, .cols = 7});
}

void saddle(Kit& k) {
  const Rig g = rig(k, "strap", "metal", {.wide = 0.24, .round = 26});
  const Anchor& a = k.need("saddle");
  const double R = a.r;
  const Place at = flank(k, a.at.z + R * 0.28, 90);
  const PatchAt on = patch(k, "hide", at, {R * 0.72, R * 0.62}, {.off = g.thick * 0.6, .thick = g.thick * 1.1, .hem = "strap"});
  const Skin s = k.on(a.bone);
  const Mat4 m = stud(at, {0, 0, 1}, {.up = g.thick * 1.2});
  for (int i = 0; i < 44; i++) {
    const double q = (i / 44.0) * TAU;
    const Place p = on(cos(q) * 0.88, sin(q) * 0.88, g.thick * 0.1), e = on(cos(q + 0.07) * 0.88, sin(q + 0.07) * 0.88, g.thick * 0.1);
    k.cord("thread", {p.p, p.p.clone().lerp(e.p, 0.5).addScaledVector(p.n, g.thick * 0.12), e.p}, R * 0.009, p.skin, {.cols = 4});
  }
  // the seat: a dish of cork, high in front and behind
  const double X = 0.34, Z = 0.5;
  const auto dish = [&](double u, double v) { return R * (0.12 + 0.24 * v * v * (v < 0 ? 1.25 : 0.9) - 0.09 * u * u); };
  sheet(k.sink("cork"), 14, 28, [&](double u, double v, Vec3& p) {
    const double q = u * TAU, f = min(1, v * 1.25), x = cos(q) * f, z = sin(q) * f, low = v > 0.8 ? (v - 0.8) / 0.2 : 0;
    p.set(x * X * R * (1 + 0.1 * low), lerp(dish(x, z), -R * 0.1, low), z * Z * R * (1 + 0.06 * low)).applyMatrix4(m);
  }, [&](const Vec3&) { return s; }, [&](const Vec3& p) { return Vec3(p.clone().sub(at3(m, 0, -R * 0.3, 0))); }, true);
  k.cord("hide", filled(29, [&](int i) { const double q = (i / 28.0) * TAU; return at3(m, cos(q) * X * R, dish(cos(q), sin(q)) + R * 0.005, sin(q) * Z * R); }), R * 0.032, s, {.cols = 7});
  // two grips in front, wound with cord
  for (int x : {1, -1}) {
    const Vec3 p[] = {at3(m, x * R * 0.16, R * 0.3, R * 0.44), at3(m, x * R * 0.24, R * 0.5, R * 0.5), at3(m, x * R * 0.42, R * 0.55, R * 0.46)};
    k.cord("metal", {p[0], p[1], p[2]}, R * 0.035, s, {.cols = 8});
    k.cord("hide", {p[1].clone().lerp(p[2], 0.35), p[1].clone().lerp(p[2], 0.7).add(Vec3(0, R * 0.008, 0)), p[2].clone().add(Vec3(x * R * 0.03, 0, 0))}, R * 0.055, s, {.cols = 8});
  }
}

List<WearDef> wardrobe() {
  return {
    {.id = "dolphin-cap", .label = "Captain's cap", .about = "White top, black peak, gold cord. It has never lost a ship, only followed them.", .slot = "head",
     .channels = {{"top", {"cloth", "#f5f2e8"}}, {"band", {"cloth", "#1f2a44"}}, {"peak", {"plastic", "#15181f"}}, {"gold", {"metal", "#dcb24a"}}, {"strap", {"leather", "#24262c"}}}, .build = cap},
    {.id = "dolphin-goggles", .label = "Goggles", .about = "For looking at people without getting air in its eyes.", .slot = "face",
     .channels = {{"rubber", {"rubber", "#23484f"}}, {"frame", {"plastic", "#f0a92e"}}, {"glass", {"glass", "#9fdcec", 0.36}}, {"strap", {"rubber", "#2f3336"}}, {"metal", {"metal", "#b9bec2"}}}, .build = goggles},
    {.id = "dolphin-pearls", .label = "Pearl necklace", .about = "It knows exactly where the oysters are, and it is not telling.", .slot = "neck",
     .channels = {{"pearl", {"plastic", "#f2ebdd"}}, {"rose", {"plastic", "#e9c3bd"}}, {"shell", {"plastic", "#efb79c"}}, {"gold", {"metal", "#d9b45a"}}}, .build = pearls},
    {.id = "dolphin-buoy", .label = "Life ring", .about = "Not that it needs one. It is for whoever falls in next.", .slot = "neck",
     .channels = {{"white", {"cloth", "#f4efe2"}}, {"red", {"cloth", "#d2432f"}}, {"rope", {"cloth", "#d8bf8c"}}}, .build = buoy},
    {.id = "dolphin-tag", .label = "Research harness", .about = "A beacon, a camera and a plate that says it belongs to nobody.", .slot = "body",
     .channels = {{"strap", {"cloth", "#33464f"}}, {"metal", {"metal", "#b4bcc0"}}, {"case", {"plastic", "#ef7a2a"}}, {"dark", {"rubber", "#22282b"}}, {"glass", {"glass", "#8fd0e6", 0.5}}, {"light", {"glow", "#ff5a48"}}, {"plate", {"plastic", "#f2efe4"}}}, .build = tag},
    {.id = "dolphin-ball", .label = "Ball on the nose", .about = "Six colours, a lot of air, and a neck that never lets it fall.", .slot = "face",
     .channels = {{"red", {"plastic", "#d8412f"}}, {"blue", {"plastic", "#2f74b5"}}, {"yellow", {"plastic", "#f0be3a"}}, {"white", {"plastic", "#f7f3e8"}}, {"ring", {"rubber", "#2c2f36"}}}, .build = ball},
    {.id = "dolphin-saddle", .label = "Rider's saddle", .about = "A cork seat with two grips and room for one who can hold their breath.", .slot = "back",
     .channels = {{"cork", {"leather", "#c99c62"}}, {"hide", {"leather", "#7c3f2a"}}, {"strap", {"leather", "#4f3324"}}, {"metal", {"metal", "#d3b05c"}}, {"thread", {"cloth", "#f0dcae"}}}, .build = saddle},
  };
}

// ---- the animal -------------------------------------------------------------------------------------------------------------------------------
Skel skeleton(const Traits& t) { return cetSkeleton(shape(t)); }

void flesh(Kit& k) {
  const CetShape& s = shape(k.traits);
  Flesh& f = k.flesh;
  cetFlesh(k, s);
  f.both([&] {
    // the smile: the corner runs on up into the cheek
    const V3 a = lip(s, s.mouth.corner[2] + 0.004, 0);
    f.crease({{a[0], a[1], a[2] + 0.016}, {a[0] + 0.002, a[1] + 0.002, a[2] - 0.004}, {a[0] + 0.004, a[1] + 0.011, a[2] - 0.019}}, 0.006, 0.0062);
    f.ball({.part = "trunk", .bone = "Head", .at = {a[0] * 0.86, a[1] + 0.012, a[2] - 0.03}, .r = {0.018, 0.017, 0.022}, .k = 0.024});
    // where the beak comes out from under the forehead
    if (!s.beak.empty() && s.b.melon) {
      const TubeKey& b = s.beak[0];
      const double under = s.P(s.b.melon->y, s.b.melon->z)[1] - 0.022;
      f.crease(mapped(List<double>{0, 0.35, 0.7, 1}, [&](double v) { return V3{b.r.x * 1.02 * sin(v * 1.5), lerp(under, b.p[1] - 0.004, v * v), b.p[2] + 0.034 * s.size * cos(v * 1.45)}; }), 0.009, 0.007);
    }
    // the hollow behind the blowhole, and the shoulder over the flipper
    f.crease(mapped(List<V2>{{0.17, 16}, {0.1, 6}, {0.02, 2}, {-0.08, 6}}, [&](const V2& q) { return s.h.on(s.Z(q[0]), q[1]); }), 0.02, 0.0028, "trunk");
  });
}

/** What the paint of every pattern goes by: the place, its colours, and which part of the body it is on. */
struct Coat {
  Spot& p;
  const Traits& t;
  const CetShape& s;
  const RGB &coat, &dark, &light, &mark;
  double hi, z, wild, ez;
  bool body, beak, jaw, fin;
  /** Dark round both eyes. */
  double eyes(double r) const { const V3& e = s.eye; return p.near(e, s.er * r, 0.12) + p.near({-e[0], e[1], e[2]}, s.er * r, 0.12); }
  double seam(double v, double at, double w = 0.05) const { return 1 - edge(abs(v - at), w, 0.03); }
};
void cape(const Coat& c) {
  const auto& [p, t, s, coat, dark, light, mark, hi, z, wild, ez, body, beak, jaw, fin] = c;
  const double top = keys(z, {{-0.42, 1.3}, {-0.24, 0.62}, {-0.1, 0.12}, {0.0, 0.2}, {0.16, 0.42}, {0.28, 0.36}, {0.36, 0.1}}) + wild, belly = keys(z, {{-0.42, -0.5}, {-0.2, -0.32}, {0.02, -0.5}, {0.18, -0.42}, {0.26, -0.3}, {0.4, -0.35}}) + wild * 0.8, up = body ? edge(hi, top, 0.05) : 0;
  if (body) p.mix(mark, 0.7 * edge(hi, 0.0 + wild, 0.08) * edge(z, -0.19 + 0.12 * hi, 0.03) * (1 - edge(z, 0.06 + 0.1 * hi, 0.03)));
  p.mix(dark, 0.9 * up).mix(light, body ? 1 - edge(hi, belly, 0.05) : 0);
  if (body) p.mix(dark, 0.4 * c.seam(hi, belly + 0.05, 0.035));
  if (body && z < ez && z > 0.1) p.mix(dark, 0.75 * (1 - edge(abs(hi - lerp(-0.12, -0.55, smoothstep(ez, 0.14, z)) - wild * 0.3), 0.055, 0.03)));
  if (beak) p.mix(dark, 0.85 * edge(p.ny, 0.1 + wild, 0.1));
  if (jaw) p.mix(light, 1 - edge(p.ny, 0.15 + wild, 0.1));
  p.mix(dark, fin ? 0.75 : 0);
}
void hourglass(const Coat& c, bool frecks) {
  const auto& [p, t, s, coat, dark, light, mark, hi, z, wild, ez, body, beak, jaw, fin] = c;
  const double top = keys(z, {{-0.42, 1.3}, {-0.3, 0.78}, {-0.14, 0.3}, {-0.04, frecks ? 0.05 : -0.2}, {0.08, 0.2}, {0.22, 0.42}, {0.3, 0.34}, {0.38, 0.05}}) + wild * 0.7, belly = keys(z, {{-0.42, -0.4}, {-0.16, -0.36}, {-0.04, -0.28}, {0.12, -0.45}, {0.26, -0.38}, {0.4, -0.4}}) + wild * 0.5;
  if (body) {
    if (!frecks) p.mix(mark, edge(z, -0.045 + 0.05 * hi, 0.015));
    p.mix(dark, edge(hi, top, 0.04)).mix(light, 1 - edge(hi, belly, 0.04)).mix(dark, 0.55 * c.seam(hi, belly + 0.03, 0.03) * (frecks ? 0.6 : 1));
    // from the beak to the flipper, and round the eye
    if (z < 0.36 && z > 0.1) p.mix(dark, 0.85 * (1 - edge(abs(hi - lerp(-0.55, -0.62, smoothstep(0.3, 0.12, z)) - wild * 0.3), 0.06, 0.03)));
    p.mix(dark, 0.95 * c.eyes(2.1));
  }
  const bool tip = p.z > s.tip[2] - 0.022;
  if (frecks) {
    p.mix(dark, 0.8 * spots(p, 0.034, 0.26, t.seed) * (1 - edge(hi, 0.1 + wild, 0.2)) * (body || jaw ? 1 : 0)).mix(mark, 0.85 * spots(p, 0.036, 0.24, t.seed + 5) * (body ? edge(hi, 0.05 + wild, 0.2) : beak ? 0 : 0.5));
    if (tip) p.mix(light, 0.9);
  }
  if (beak) p.mix(dark, frecks ? 0.85 : 1);
  if (jaw) p.mix(light, 0.9).mix(dark, max(edge(p.z, s.tip[2] - 0.03 + 0.2 * (p.ny + 0.2) * 0.1, 0.01) * (frecks ? 0 : 1), edge(p.ny, 0.0, 0.15)));
  if (frecks && (beak || jaw) && tip) p.set(light);
  p.mix(dark, fin ? 1 : 0);
}
void striped(const Coat& c) {
  const auto& [p, t, s, coat, dark, light, mark, hi, z, wild, ez, body, beak, jaw, fin] = c;
  const double top = keys(z, {{-0.42, 0.9}, {-0.25, 0.6}, {-0.05, 0.42}, {0.18, 0.5}, {0.3, 0.3}, {0.37, 0.0}}) + wild * 0.6, belly = keys(z, {{-0.42, -0.2}, {-0.2, -0.2}, {0.05, -0.1}, {0.25, -0.12}, {0.4, -0.3}}) + wild * 0.3;
  if (body) {
    p.mix(dark, edge(hi, top, 0.04));
    // the blaze that sweeps up and back into the cape, under the fin
    const double f = smoothstep(0.24, -0.1, z), at = lerp(0.1, 0.82, f * f), fat = 0.17 * (1 - f) + 0.03;
    p.mix(coat, (1 - edge(abs(hi - at), fat, 0.04)) * (z < 0.24 && z > -0.1 ? 1 : 0)).mix(light, 0.45 * (1 - edge(abs(hi - at + 0.02), fat * 0.55, 0.04)) * (z < 0.22 && z > -0.08 ? 1 : 0));
    p.mix(light, 1 - edge(hi, belly, 0.04));
    // the ruled line, with a second one under it that gives up halfway
    if (z < ez + 0.02) p.mix(mark, 1 - edge(abs(hi - belly - 0.01), lerp(0.05, 0.1, smoothstep(0.2, -0.3, z)), 0.03));
    if (z < 0.24 && z > -0.02) p.mix(mark, 0.9 * (1 - edge(abs(hi - belly + 0.17 + 0.6 * (0.2 - z) * 0.5), 0.035 * smoothstep(-0.02, 0.06, z), 0.02)));
    if (z < ez && z > 0.1) p.mix(mark, 0.95 * (1 - edge(abs(hi - lerp(-0.1, -0.62, smoothstep(ez, 0.13, z))), 0.075, 0.03)));
    p.mix(mark, 0.95 * c.eyes(1.9));
  }
  if (beak) p.mix(mark, 0.95);
  if (jaw) p.mix(light, 1 - edge(p.ny, 0.1, 0.1)).mix(mark, edge(p.ny, 0.1, 0.1));
  p.mix(dark, fin ? 1 : 0);
}
void patched(const Coat& c, double low) {
  const auto& [p, t, s, coat, dark, light, mark, hi, z, wild, ez, body, beak, jaw, fin] = c;
  if (body || jaw) {
    // white from the chin to behind the navel, with a lobe up each flank; pinched in between the flippers
    const double belly = keys(z, {{-0.3, -1.4}, {-0.25, -0.62}, {-0.16, -0.5}, {0.02, -0.74}, {0.12, -0.86}, {0.2, -0.62}, {0.28, -0.5}, {0.36, -0.42}, {0.46, -0.1}}) + wild * 0.25, u = (z + 0.215) / 0.1, v = hi + 0.2 + 0.62 * (z + 0.14) / 0.1 * 0.7;
    const double lobe = 1 - edge(hypot(u, v / 0.17), 1, 0.12);
    p.mix(light, max(1 - edge(hi, belly, 0.03), lobe * (z < -0.1 ? 1 : 0)));
    // the patch behind the eye
    const double dz = p.z - s.eye[2] + 0.043 * s.size, dy = p.y - s.eye[1] - 0.034 * s.size, a = 0.3, e1 = dz * cos(a) - dy * sin(a), e2 = dz * sin(a) + dy * cos(a);
    p.mix(light, 1 - edge(hypot(e1 / (0.05 * s.size), e2 / (0.0195 * s.size * (1 - 0.25 * e1 / 0.05))), 1, 0.09));
    // the saddle behind the fin
    p.mix(mark, 0.85 * (1 - edge(hypot((z + 0.115 + 0.1 * (1 - hi)) / 0.08, (hi - 1) / 0.62) + wild * 0.6, 1, 0.06)) * edge(z + 0.05 + 0.25 * (1 - hi) * (1 - hi), -0.075, 0.03));
  }
  if (p.part == "Fluke") p.mix(light, low * (1 - edge(p.s, 0.84, 0.05)) * edge(p.s, 0.1, 0.08));
}
void mottled(const Coat& c) {
  const auto& [p, t, s, coat, dark, light, mark, hi, z, wild, ez, body, beak, jaw, fin] = c;
  // white below, and more and more ink the higher up: drops, then blots, then all of it
  const double k = body ? smoothstep(-0.75, 0.9, hi) : beak || jaw ? 0.35 : 0.4, n = cloud(p.x, p.y, p.z, 0.05, t.seed);
  p.mix(light, body ? 1 - edge(hi, -0.45 + wild, 0.1) : 0).mix(mark, 0.8 * edge(n, lerp(0.86, 0.36, k), 0.03)).mix(dark, 0.9 * max(spots(p, 0.022, 0.08 + 0.34 * k, t.seed + 2), spots(p, 0.044, 0.4 * k, t.seed), body && z < 0.27 ? edge(hi, 0.76 + wild, 0.1) * edge(noise(p.x, p.y, p.z, 0.02, 9), 0.24, 0.1) : 0));
  p.mix(dark, fin ? 0.85 * edge(p.s, 0.74, 0.1) : 0);
}
void plain(const Coat& c) {
  const auto& [p, t, s, coat, dark, light, mark, hi, z, wild, ez, body, beak, jaw, fin] = c;
  const double n = cloud(p.x, p.y, p.z, 0.1, t.seed);
  if (body || beak || jaw) p.mix(dark, 0.42 * edge(hi, 0.68 + wild, 0.1) * (body ? 1 : 0)).mix(light, 0.9 * (body ? 1 - edge(hi, -0.3 + wild, 0.06) : jaw ? 1 - edge(p.ny, 0, 0.2) : 0)).mix(mark, 0.45 * edge(n, 0.62, 0.03));
  p.mix(dark, fin ? 0.65 * edge(p.s, 0.7 + wild * 0.4, 0.08) : 0);
  // folds of the neck, and over the belly
  if (body && z > 0.06 && z < 0.2) p.tone(1 - 0.28 * (1 - edge(abs(mod((z * 1 + 0.02 * hi + 0.012 * wild) / 0.03, 1) - 0.5), 0.07, 0.06)) * edge(hi, -0.7, 0.2) * (1 - edge(hi, 0.5, 0.3)) * edge(noise(p.x, p.y, p.z, 0.05, 6), 0.42, 0.1));
}
RGB mixed(const RGB& a, const RGB& b, double k) { return {lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)}; }

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const CetShape& s = shape(t);
  const CetSpot q = cetSpot(p, s, t);
  const Str& pat = t.pattern;
  const RGB &coat = c["coat"], &dark = c["dark"], &light = c["light"];
  const double hi = q.hi, scars = t.body["scars"];
  const bool beak = p.part == "beak", jaw = p.part == "jaw", fin = !q.fin.empty(), body = q.trunk && !beak && !jaw;
  const Coat w{p, t, s, coat, dark, light, c["mark"], hi, q.z, q.wild, s.eye[2] / t.body["long"], body, beak, jaw, fin};
  p.set(coat);
  if (pat == "cape") cape(w);
  else if (pat == "hourglass" || pat == "freckled") hourglass(w, pat == "freckled");
  else if (pat == "striped") striped(w);
  else if (pat == "patches") patched(w, 1 - edge(p.ny, -0.45, 0.15));
  else if (pat == "mottled") mottled(w);
  else plain(w);
  if (body && pat != "mottled") {
    const double r = shoulder(p, s, pat == "plain" ? 0.068 : 0.051);
    if (r > 0) p.mix(pat == "cape" ? mixed(coat, dark, 0.75) : pat == "patches" || pat == "plain" ? coat : dark, r);
  }
  // the trailing edges, old quarrels, the pen, the light
  if (fin) p.tone(1 - 0.2 * edge(p.s, 0.8, 0.12));
  if (scars > 0 && body) {
    const Cell e = cells(p.x, p.y, p.z, 0.16, t.seed + 2, 0.7);
    if (e.id < 0.6 * scars) for (double o : {-0.045, 0.0, 0.045}) p.mix(light, 0.55 * (1 - edge(abs(e.x * 0.5 + e.z * 0.7 + o * 1.7), 0.011, 0.012)) * (1 - edge(abs(e.y + 0.4 * e.z), 0.2, 0.08)) * edge(hi, -0.25, 0.1));
  }
  if (body) p.tone(1 - 0.2 * lines(p, q, 0.24, t.seed));
  else if (fin) p.tone(1 - 0.14 * strokes(p, 0.09, 0.02, 0.2, 3));
  wet(p, q, s, light, pat == "patches" ? 0.35 : 0.5);
  cetFace(p, s, c, pat == "patches" ? 0.3 : 0.62);
  // (the corner of the mouth goes on up into the cheek)
  const V3 a = lip(s, s.mouth.corner[2] + 0.004, 0);
  const double d = p.from({{a[0], a[1] + 0.001, a[2] + 0.008}, {a[0] + 0.002, a[1] + 0.002, a[2] - 0.004}, {a[0] + 0.004, a[1] + 0.011, a[2] - 0.019}}, true);
  p.tone(1 - 0.7 * (1 - edge(d, 0.0032, 0.003)));
}

void parts(Kit& k) {
  const CetShape& s = shape(k.traits);
  const Str o = k.opt("build");
  cetParts(k, s, {.iris = 0.82, .pupil = 0.62, .collar = s.b.arm[0] + 0.035, .girth = s.b.arm[0] - 0.07, .saddle = s.b.arm[0] - 0.05, .hat = s.b.blow - 0.02, .plume = 0.3});
  if (o == "orca") pegs(k, s, 8, 0.021, {.from = 0.8, .thick = 0.42});
  else if (o != "tusker" && o != "beluga") pegs(k, s, 13, o == "river" ? 0.0075 : 0.0095, {.from = s.beak.size() > 1 ? 0.94 : 0.78, .thick = 0.34});
  if (k.b("tusk") > 0.02) tusk(k, s, k.b("tusk"));
}

SpeciesDef dolphin() {
  return {
    .id = "dolphin",
    .label = "Dolphin",
    .about = "The sea's own acrobats and all their toothed kin, from a porpoise to an orca.",
    .group = "water",
    .plan = "swimmer",
    .scale = 2.8,
    .sliders = {
      {"long", {"Length", 0.85, 1.2}},
      {"bulk", {"Bulk", 0.78, 1.3}},
      {"head", {"Head", 0.85, 1.3}},
      {"beak", {"Beak", 0.5, 1.7}},
      {"melon", {"Forehead", 0.7, 1.35}},
      {"eyes", {"Eyes", 0.7, 1.7}},
      {"flippers", {"Flippers", 0.65, 1.5}},
      {"fin", {"Back fin", 0.5, 1.5}},
      {"flukes", {"Flukes", 0.7, 1.4}},
      {"tusk", {"Tusk", 0, 1.4, 0}},
      {"scars", {"Scars", 0, 1, 0}},
    },
    .options = {
      {"build", {"Build", mapped(BUILDS(), [](const auto& e) { return e.first; })}},
      {"fin", {"Back fin", {"sickle", "tall", "triangle", "hook", "ridge", "none"}}},
      {"flippers", {"Flippers", {"sickle", "paddle", "curl", "broad"}}},
      {"flukes", {"Flukes", {"sickle", "heart", "wide"}}},
    },
    .patterns = {"cape", "hourglass", "striped", "patches", "mottled", "freckled", "plain"},
    .colors = {{"coat", "#7f93a6"}, {"dark", "#46566a"}, {"light", "#eceee8"}, {"mark", "#a9b8c4"}, {"eyes", "#2a1d16"}, {"mouth", "#8d4650"}, {"gum", "#d89a9a"}, {"tusk", "#efe4c8"}, {"groove", "#a08a66"}},
    .breeds = {
      {"bottlenose", {.label = "Bottlenose", .about = "The one that smiles, and always seems to know something you do not."}},
      {"common", {.label = "Common dolphin", .about = "An hourglass of ochre and grey, in schools of a thousand.", .size = 0.8, .options = {{"build", "slim"}}, .pattern = "hourglass", .colors = {{"coat", "#97a3ab"}, {"dark", "#333b4a"}, {"light", "#f2f0e6"}, {"mark", "#d3b06c"}}, .manner = {.tempo = 1.12}}},
      {"striped", {.label = "Striped dolphin", .about = "A blue-black line from the eye to the tail, as if drawn with a ruler at full speed.", .size = 0.82, .body = {{"beak", 0.8}, {"fin", 1.05}, {"bulk", 1.04}}, .options = {{"build", "slim"}}, .pattern = "striped", .colors = {{"coat", "#8fa9bd"}, {"dark", "#2c4668"}, {"light", "#f4f1ee"}, {"mark", "#1d2f4d"}}, .manner = {.tempo = 1.12}}},
      {"river", {.label = "Pink river dolphin", .about = "Out of the flooded forest: a long snout, a bald brow and the colour of a sunset.", .size = 0.85, .body = {{"flukes", 0.86}}, .options = {{"build", "river"}, {"fin", "ridge"}, {"flippers", "broad"}, {"flukes", "wide"}}, .pattern = "plain", .colors = {{"coat", "#eba7a4"}, {"dark", "#b8747f"}, {"light", "#f8d3c8"}, {"mark", "#8d8792"}, {"eyes", "#3a2020"}, {"mouth", "#a5485a"}}, .manner = {.tempo = 0.92}}},
      {"orca", {.label = "Orca", .about = "Black, white and entirely in charge.", .size = 2.5, .body = {{"flukes", 0.94}, {"flippers", 0.92}}, .options = {{"build", "orca"}, {"fin", "tall"}, {"flippers", "paddle"}, {"flukes", "wide"}}, .pattern = "patches", .colors = {{"coat", "#23272e"}, {"dark", "#12151a"}, {"light", "#f5f4ee"}, {"mark", "#8b939b"}, {"eyes", "#3a2a1c"}, {"mouth", "#a84d58"}, {"gum", "#e0a3a0"}}, .manner = {.tempo = 0.92}}},
      {"beluga", {.label = "Beluga", .about = "White as the ice it lives under, with a brow that changes shape when it sings.", .size = 1.6, .body = {{"flippers", 1.2}}, .options = {{"build", "beluga"}, {"fin", "ridge"}, {"flippers", "curl"}, {"flukes", "heart"}}, .pattern = "plain", .colors = {{"coat", "#f0efe8"}, {"dark", "#b9c2c6"}, {"light", "#ffffff"}, {"mark", "#cdd3d3"}, {"eyes", "#2a2420"}, {"mouth", "#b46a72"}}, .manner = {.tempo = 0.95}}},
      {"narwhal", {.label = "Narwhal", .about = "One tooth went on growing, and the unicorn was invented.", .size = 1.7, .body = {{"tusk", 1}, {"flippers", 1.15}, {"scars", 0.3}}, .options = {{"build", "tusker"}, {"fin", "ridge"}, {"flippers", "curl"}, {"flukes", "heart"}}, .pattern = "mottled", .colors = {{"coat", "#dfe0d8"}, {"dark", "#3f4a55"}, {"light", "#f3f1e8"}, {"mark", "#59646d"}, {"eyes", "#231d1a"}, {"mouth", "#8d5058"}}, .manner = {.tempo = 0.95}}},
      {"porpoise", {.label = "Porpoise", .about = "Small, round, shy, and gone again.", .size = 0.62, .body = {{"flippers", 0.75}, {"flukes", 0.86}, {"head", 1.06}}, .options = {{"build", "porpoise"}, {"fin", "triangle"}}, .pattern = "cape", .colors = {{"coat", "#8a8d92"}, {"dark", "#41454e"}, {"light", "#f0ece4"}, {"mark", "#a9a9aa"}}, .manner = {.tempo = 1.18}}},
      {"spotted", {.label = "Spotted dolphin", .about = "Born plain; every year adds its freckles.", .size = 0.84, .body = {{"bulk", 1.12}, {"beak", 0.88}}, .options = {{"build", "slim"}}, .pattern = "freckled", .colors = {{"coat", "#8b8f98"}, {"dark", "#3f4353"}, {"light", "#efe9dc"}, {"mark", "#f3ecd9"}}, .manner = {.tempo = 1.1}}},
    },
    .skeleton = skeleton,
    .jawOpen = OPEN,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = {{"spray", {"glow", "#eef8fb"}}, {"tusk", {"plastic", "tusk"}}, {"groove", {"plastic", "groove"}}},
    .fine = [](double, double, double z, Kit& k) { return z > k.j("Head")[2] ? 1.9 : 1.0; },
    .clips = clips(),
    .wear = listOf<WearDef>(wardrobe(), swimwear("dolphin", {"fish-lamp", "fish-number", "fish-bow"})),
    .bare = {"feet"},
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_dolphin() {
  bring_animals_clips_swimmer();
  animals::registerSpecies(animals::dolphin());
}
}  // namespace fx
