#include "../../core/builder.h"
#include "../../core/prims.h"
#include "../cetaceans.h"

namespace fx::animals {

namespace {

using namespace cetaceans;
using namespace swimmers;
using namespace swimmer_clips;
using swimmers::Place;

constexpr double OPEN = 6;
/** How the big ones swim: slowly, with stiff heads and arms that hardly row. */
CetStyle slow(double much = 0.085, double head = 0.12, double from = 0.36) { return {.much = much, .head = head, .from = from, .arms = 0.5, .armRate = 0.4, .soft = 0.5, .bank = 18}; }
const Named<CetBuild>& BUILDS() {
  static const Doubles TAIL{-0.2, -0.29, -0.365};
  static const Named<CetBuild> all{
    // a stout one with arms a third as long as itself
    {"wing", {
      .st = {S(0.452, 0.042, 0.027, 0.026, 0.004), S(0.42, 0.064, 0.035, 0.046, 0.002), S(0.33, 0.09, 0.05, 0.094), S(0.21, 0.113, 0.09, 0.136), S(0.07, 0.124, 0.12, 0.142), S(-0.07, 0.11, 0.118, 0.12), S(-0.19, 0.075, 0.09, 0.082), S(-0.29, 0.042, 0.06, 0.052), S(-0.37, 0.023, 0.037, 0.033), S(-0.405, 0.019, 0.025, 0.024)},
      .head = 0.2, .chest = {0.1}, .back = {-0.09}, .tail = TAIL, .eye = {.z = 0.232, .round = -16, .r = 0.0155, .lid = 16, .slant = -8}, .mouth = {.corner = {-0.05, 0.236}, .tip = {-0.006, 0.462}, .sag = -0.018},
      .blow = 0.262, .arm = {0.142, -34}, .fin = -0.1, .pleats = CetBuild::Pleats{.to = -0.04, .high = -14, .gap = 17}, .style = slow(),
    }},
    // the longest there ever was: a blade with a flat broad head
    {"long", {
      .st = {S(0.47, 0.046, 0.024, 0.022, 0.002), S(0.435, 0.062, 0.029, 0.036), S(0.34, 0.076, 0.038, 0.066), S(0.22, 0.084, 0.062, 0.088), S(0.08, 0.087, 0.074, 0.09), S(-0.07, 0.078, 0.074, 0.076), S(-0.2, 0.056, 0.061, 0.056), S(-0.3, 0.033, 0.045, 0.039), S(-0.38, 0.019, 0.03, 0.026), S(-0.42, 0.015, 0.02, 0.019)},
      .head = 0.19, .chest = {0.09}, .back = {-0.1}, .tail = {-0.21, -0.3, -0.38}, .eye = {.z = 0.232, .round = -10, .r = 0.0125, .lid = 18, .slant = -4}, .mouth = {.corner = {-0.034, 0.238}, .tip = {-0.008, 0.485}, .sag = -0.013},
      .blow = 0.262, .arm = {0.13, -36}, .fin = -0.215, .pleats = CetBuild::Pleats{.to = -0.05, .high = -16, .gap = 17}, .style = slow(0.075),
    }},
    // a third of it is forehead
    {"box", {
      .st = {S(0.45, 0.086, 0.1, 0.07, 0.022), S(0.42, 0.093, 0.107, 0.077, 0.02), S(0.3, 0.103, 0.114, 0.088, 0.014), S(0.18, 0.112, 0.114, 0.108, 0.008), S(0.07, 0.122, 0.116, 0.128), S(-0.07, 0.112, 0.11, 0.116), S(-0.19, 0.076, 0.086, 0.08), S(-0.29, 0.043, 0.06, 0.052), S(-0.37, 0.024, 0.038, 0.034), S(-0.41, 0.019, 0.026, 0.025)},
      .head = 0.15, .chest = {0.07}, .back = {-0.1}, .tail = TAIL, .eye = {.z = 0.138, .round = -26, .r = 0.0155, .lid = 22, .slant = 8, .out = 0.014}, .mouth = {.corner = {-0.064, 0.158}, .tip = {-0.063, 0.4}, .sag = 0},
      .jaw = {{0.12, -0.094, 0.05, 0.026}, {0.2, -0.093, 0.026, 0.0165}, {0.3, -0.09, 0.0175, 0.0135}, {0.392, -0.088, 0.0165, 0.0125}},
      .blow = 0.43, .arm = {0.082, -40}, .fin = -0.13, .box = 0.12, .style = slow(0.085, 0.08, 0.42),
    }},
    // round as a tub, a mouth like a bridge
    {"arch", {
      .st = {S(0.4, 0.03, 0.022, 0.03, 0.036), S(0.37, 0.054, 0.038, 0.078, 0.034), S(0.29, 0.092, 0.075, 0.128, 0.018), S(0.18, 0.124, 0.108, 0.15), S(0.05, 0.146, 0.128, 0.158), S(-0.08, 0.13, 0.126, 0.138), S(-0.2, 0.086, 0.096, 0.09), S(-0.3, 0.046, 0.062, 0.054), S(-0.37, 0.025, 0.038, 0.034), S(-0.405, 0.02, 0.026, 0.025)},
      .head = 0.19, .chest = {0.09}, .back = {-0.09}, .tail = TAIL, .eye = {.z = 0.196, .round = -32, .r = 0.0145, .lid = 14, .slant = -10}, .mouth = {.corner = {-0.086, 0.212}, .tip = {0.02, 0.41}, .sag = -0.05},
      .blow = 0.232, .arm = {0.12, -40}, .fin = -0.1, .style = slow(0.08),
    }},
    // small, quick and pointed
    {"dart", {
      .st = {S(0.462, 0.018, 0.018, 0.016, 0.002), S(0.42, 0.042, 0.029, 0.036), S(0.32, 0.076, 0.048, 0.076), S(0.19, 0.1, 0.085, 0.112), S(0.05, 0.108, 0.106, 0.12), S(-0.08, 0.096, 0.104, 0.104), S(-0.2, 0.064, 0.08, 0.073), S(-0.3, 0.036, 0.055, 0.048), S(-0.38, 0.02, 0.034, 0.03), S(-0.415, 0.017, 0.023, 0.022)},
      .head = 0.19, .chest = {0.09}, .back = {-0.1}, .tail = TAIL, .eye = {.z = 0.236, .round = -12, .r = 0.0165, .lid = 14, .slant = 2}, .mouth = {.corner = {-0.04, 0.244}, .tip = {-0.004, 0.472}, .sag = -0.012},
      .blow = 0.268, .arm = {0.142, -36}, .fin = -0.15, .pleats = CetBuild::Pleats{.to = 0.0, .high = -18, .gap = 17}, .style = slow(0.09),
    }},
    // an old boulder that swims
    {"knuckle", {
      .st = {S(0.42, 0.034, 0.022, 0.03, 0.01), S(0.385, 0.06, 0.042, 0.062, 0.008), S(0.3, 0.086, 0.072, 0.1, 0.004), S(0.19, 0.108, 0.1, 0.126), S(0.05, 0.12, 0.118, 0.136), S(-0.08, 0.11, 0.115, 0.12), S(-0.2, 0.076, 0.09, 0.084), S(-0.3, 0.043, 0.061, 0.054), S(-0.37, 0.024, 0.038, 0.034), S(-0.405, 0.02, 0.026, 0.025)},
      .head = 0.19, .chest = {0.09}, .back = {-0.09}, .tail = TAIL, .eye = {.z = 0.216, .round = -20, .r = 0.0145, .lid = 22, .slant = -8}, .mouth = {.corner = {-0.058, 0.228}, .tip = {-0.002, 0.432}, .sag = -0.026},
      .blow = 0.246, .arm = {0.13, -38}, .fin = -0.13, .style = slow(),
    }},
  };
  return all;
}
const CetShape& shape(const Traits& t) { return cetShape(t, BUILDS(), OPEN); }

// ---- how it moves ------------------------------------------------------------------------------------------------------------------------------
/** The throat full of water, `k` 0 to 1 (a little under 0 presses it flat). */
void pouch(APose& p, double k) { if (p.skel.has("Throat")) p.scales.set("Throat", {1 + 0.42 * k, 1 + 0.95 * k, 1 + 0.1 * k}); }
/** Slow work of the long arms, `at` in rounds: never both at once. */
void row(APose& p, double at, double k) {
  const auto arm = [&](char side, double o) { moveFins(p, "arm", {.flap = 13 * k * wave(at + o), .twist = 9 * k * wave(at + o + 0.25), .curl = 12 * k * wave(at + o - 0.18)}, side); };
  arm('L', 0);
  arm('R', 0.12);
}
OwnClips clips() {
  return cetClips().take({
    {"SwimBack", std::nullopt},
    {"Dart", std::nullopt},
    {"Leap", std::nullopt},
    {"Breach", clip("Breach", "tricks", 5.2, false, [](APose& p, double t, double, const ClipContext& a) {
      // two thirds of forty tons out of the water, over on its back with one arm thrown wide, and down flat: nothing in it is quick
      const double from = 1.6;
      const Leap l = leap(a, t, from, 0.6, 2.2);
      const double mid = (from + l.back) / 2, air = hold(t, from - 0.1, from + 0.3, l.back - 0.05, l.back + 0.35), after = hold(t, l.back, l.back + 0.3, l.back + 0.5, 5.1);
      p.y += plunge(l, t, from, 0.46, 5.2);
      p.up += keys(t, {{0, 0}, {0.55, -26}, {1.15, 34}, {from, 70}, {mid, 60}, {l.back, 14}, {l.back + 0.5, -5}, {5.2, 0}});
      p.roll += keys(t, {{0.9, 0}, {from, 24}, {mid, 82}, {l.back, 158}, {l.back + 0.5, 186}, {4.9, 360}});
      arc(p, -12 * hold(t, 0.2, 0.6, 0.8, 1.2) + 24 * air);
      undulate(p, t * 1.5, {.stride = a.gaits["swimfast"].stride, .much = 1.25 * hold(t, 0.3, 0.8, from - 0.1, from + 0.3) + 0.45 * hold(t, 3.9, 4.3, 4.7, 5.2)});
      moveFins(p, "arm", {.flap = 48 * air, .sweep = 26 * hold(t, 0.3, 0.8, 1.3, from) - 14 * air, .curl = 20 * air - 26 * after}, 'L');
      moveFins(p, "arm", {.flap = 20 * air, .sweep = 26 * hold(t, 0.3, 0.8, 1.3, from) + 12 * air, .curl = 8 * air - 18 * after}, 'R');
      pouch(p, 0.16 * air);
      p.blink(0.9 * hold(t, l.back - 0.1, l.back, l.back + 0.3, l.back + 0.7));
    }, {.marks = {{"out", 1.6}}})},
    {"TailSlap", clip("Slap the water with its tail", "tricks", 5.2, true, [](APose& p, double t, double u, const ClipContext&) {
      // head down in the deep, the stem of the tail stands out of the water: up slowly, and down with all it has
      const auto up = [&](double at) { return keys(t, {{at, 0}, {at + 1.25, 1}, {at + 1.5, 1.04}, {at + 1.78, -0.36}, {at + 2.1, -0.1}, {at + 2.6, 0}}); };
      const double k = t < 2.6 ? up(0) : up(2.6), hit = hold(t, 1.7, 1.8, 1.84, 2.3) + hold(t, 4.3, 4.4, 4.44, 4.9);
      p.up -= 52 + 3 * wave(u * 2 + 0.2) - 5 * hit;
      p.y += 0.02 + 0.03 * k - 0.02 * hit;
      p.roll += 5 * wave(u);
      p.spine({.arch = 13 - 11 * k}).tail({.up = 17 * k - 4, .curl = 46 * k - 4});
      // (the flukes are late both ways)
      const double late = t < 2.6 ? up(-0.14) : up(2.46);
      moveFins(p, "tail", {.flap = -20 * (late - k) + 9 * hit, .curl = -30 * (late - k) + 12 * hit});
      row(p, u * 2, 1);
      moveFins(p, "arm", {.flap = 14});
      p.head({.up = 9}).blink(blinks(t, 2.3, 4.9));
    }, {.marks = {{"slap", 1.76}, {"slap2", 4.36}}})},
    {"FlipperWave", clip("Wave a flipper", "tricks", 6, true, [](APose& p, double t, double u, const ClipContext& a) {
      // on its side at the surface, one arm in the air: a wave, a wave, and a slap that is heard for miles
      const auto arm = [](double q) { return keys(q, {{0, 0}, {0.8, 26}, {1.7, -22}, {2.6, 26}, {3.5, -8}, {4, 34}, {4.35, -58}, {4.8, -40}, {6, 0}}); };
      const double w = arm(t), slap = hold(t, 4.22, 4.36, 4.45, 5);
      float_(p, u, 1.3);
      p.roll += 74 + 7 * wave(u + 0.1) - 9 * slap;
      p.up += 3;
      arc(p, 8 + 4 * wave(u));
      moveFins(p, "arm", {.flap = 46 + w, .sweep = -6, .twist = 0.3 * w, .curl = 0.55 * arm(t - 0.22)}, 'L');
      moveFins(p, "arm", {.flap = 10 + 7 * wave(u * 2), .curl = 6 * wave(u * 2 - 0.2)}, 'R');
      undulate(p, u * 2, {.stride = a.gaits["swim"].stride, .much = 0.3});
      p.look(0, 10).blink(blinks(t, 1.9, 4.4));
    }, {.marks = {{"slap", 4.32}}})},
    {"LungeFeed", clip("Lunge through a shoal", "eat", 6, false, [](APose& p, double t, double, const ClipContext& a) {
      // up from below with the mouth wide open: the throat unfolds like an accordion, shuts, and the water is pressed out through the plates
      const double open = keys(t, {{1, 0}, {1.6, 0.9}, {1.9, 1}, {2.3, 0.9}, {2.9, 0}}), full = keys(t, {{1.4, 0}, {2.1, 0.85}, {2.6, 1.1}, {3, 1}, {3.4, 0.93}, {4.2, 0.55}, {5.3, 0.02}, {5.6, 0}}), drag = hold(t, 1.7, 2.2, 2.6, 3.4), press = hold(t, 3, 3.3, 5, 5.5);
      p.up += keys(t, {{0, 0}, {0.7, -17}, {1.5, 27}, {2.3, 30}, {3.2, 6}, {4.2, -3}, {6, 0}});
      p.y += keys(t, {{0, 0}, {0.8, -0.13}, {2.2, 0.12}, {3.2, 0.15}, {4.6, 0.02}, {6, 0}});
      p.z += keys(t, {{0, 0}, {0.8, -0.04}, {1.7, 0.16}, {2.3, 0.2}, {3.3, 0.08}, {6, 0}});
      p.roll += 38 * hold(t, 1, 2, 2.5, 3.9);
      arc(p, 15 * open - 9 * drag);
      p.head({.up = 13 * open - 4 * press}).jaw(p.skel.has("Throat") ? 74 * open : 56 * open);
      pouch(p, full);
      undulate(p, t * 1.25, {.stride = a.gaits["swim"].stride, .much = 1.25 * hold(t, 0.3, 0.8, 1.6, 2.1) + 0.32 * hold(t, 2.6, 3.4, 5.2, 6)});
      fold(p, 0.7 * hold(t, 0.3, 0.7, 1.3, 1.7));
      moveFins(p, "arm", {.flap = 26 * drag, .sweep = -12 * drag, .twist = 22 * drag});
      p.blink(0.7 * hold(t, 1.6, 1.9, 2.4, 2.8)).look(0, 5 * open);
    }, {.speed = 0.6, .marks = {{"open", 1.6}, {"shut", 2.9}}})},
    {"Blow", clip("Come up to blow", "move", 5, false, [](APose& p, double t, double u, const ClipContext& a) {
      // the hole comes up first; out with it in one bang, a long breath in, and the whole back rolls after
      const double k = pow(sin(PI * u), 2);
      p.y += 0.12 * keys(t, {{0, 0}, {0.5, -0.3}, {1.6, 1}, {2.6, 0.8}, {4, -0.35}, {5, 0}});
      p.up += keys(t, {{0, 0}, {0.9, 14}, {1.8, 5}, {2.9, -14}, {4, -8}, {5, 0}});
      arc(p, -24 * hold(t, 1.8, 2.8, 3.2, 4.4));
      undulate(p, t * 0.6, {.stride = a.gaits["swim"].stride, .much = 0.6 * k});
      fold(p, 0.4 * k);
      spout(p, t, 1.35, 1.9);
      p.head({.up = 5 * hold(t, 1.2, 1.4, 1.9, 2.5)}).blink(0.7 * hold(t, 1.25, 1.4, 1.7, 2.1));
      pouch(p, 0.1 * hold(t, 1.7, 2.1, 2.4, 3));
    }, {.speed = 0.42, .marks = {{"blow", 1.35}}})},
    {"Call", clip("Moan", "voice", 3.8, false, [](APose& p, double t, double u, const ClipContext& a) {
      // one long note that slides down, and a short one after it: the mouth stays shut, the throat and the whole body carry it
      const double n = hold(t, 0.4, 0.9, 1.8, 2.3), m = hold(t, 2.5, 2.7, 2.9, 3.3), k = pow(sin(PI * u), 0.8), hum = n * wave(t * 5) + m * wave(t * 7);
      float_(p, u, 0.5 * k);
      p.up += 11 * hold(t, 0.1, 0.8, 1.2, 2.3) - 6 * hold(t, 1.4, 2.2, 2.4, 3.6);
      p.head({.up = 9 * n - 7 * hold(t, 1.5, 2.2, 2.4, 3) + 8 * m, .tilt = 5 * n}).spine({.arch = -7 * n});
      pouch(p, 0.2 * n + 0.17 * m + 0.03 * hum);
      p.scales.set("Head", {1 + 0.004 * hum, 1 + 0.004 * hum, 1});
      moveFins(p, "arm", {.flap = 15 * n + 10 * m, .curl = 8 * n});
      undulate(p, t * 0.5, {.stride = a.gaits["swim"].stride, .much = 0.4 * k});
      p.blink(0.55 * n + 0.3 * m);
    }, {.marks = {{"call", 0.5}, {"answer", 2.55}}})},
    {"Sing", clip("Sing", "voice", 12, true, [](APose& p, double t, double u, const ClipContext& a) {
      // the singer hangs head down in the blue with its arms spread, and rocks on its own bass
      const auto phrase = [&](double at, double long_) { return hold(t, at, at + 0.35, at + long_ - 0.4, at + long_); };
      const double low = phrase(0.6, 2.4) + phrase(6.6, 2.2), high = phrase(3.6, 0.9) + phrase(4.8, 0.9) + phrase(9.4, 1.7), v = low + high;
      float_(p, u * 2, 1.4);
      p.up -= 58 + 4 * wave(u) - 6 * high + 4 * low;
      p.roll += 11 * wave(u + 0.2);
      p.left += 6 * wave(u + 0.45);
      arc(p, -10 - 9 * low + 9 * high);
      p.head({.up = 13 * high - 8 * low, .left = 6 * wave(u * 2 + 0.1)});
      pouch(p, 0.2 * low + 0.12 * high + 0.03 * v * wave(t * 5));
      moveFins(p, "arm", {.flap = 24 + 8 * v, .sweep = -10, .curl = 7 * v});
      row(p, u * 2, 1.1);
      undulate(p, u * 4, {.stride = a.gaits["swim"].stride, .much = 0.22});
      p.blink(0.4 + 0.45 * low);
    }, {.marks = {{"low", 0.8}, {"high", 3.7}}})},
    {"FlukeDive", clip("Show its flukes and dive", "tricks", 7.4, false, [](APose& p, double t, double, const ClipContext& a) {
      // a last breath, the back goes over like a wheel, and the tail follows it up into the air, streams, and slides under
      const double over = hold(t, 1.4, 2.3, 2.7, 3.5);
      p.up += keys(t, {{0, 0}, {0.8, 10}, {1.4, 4}, {2.4, -40}, {3.4, -80}, {4.6, -86}, {5.6, -40}, {6.4, 8}, {7.4, 0}});
      p.y += keys(t, {{0, 0}, {1, 0.1}, {1.7, 0.13}, {2.6, 0.06}, {3.4, -0.02}, {4.9, -0.7}, {5.5, -0.62}, {7.4, 0}});
      p.z += 0.1 * hold(t, 1.4, 2.8, 3.4, 6.8);
      arc(p, -76 * over + 22 * hold(t, 5, 5.5, 5.9, 6.9));
      // the flukes trail behind, bent down by their own weight as they rise, and stand up straight at the last
      p.tail({.curl = 24 * hold(t, 2.9, 3.5, 3.9, 4.7)});
      moveFins(p, "tail", {.flap = -24 * hold(t, 2.4, 3, 3.3, 4), .curl = -30 * hold(t, 2.4, 3.1, 3.5, 4.3)});
      undulate(p, t * 0.65, {.stride = a.gaits["swim"].stride, .much = 0.4 * hold(t, 0, 0.5, 1.4, 2.2) + 0.75 * hold(t, 4.9, 5.4, 6.6, 7.4)});
      fold(p, 0.7 * hold(t, 2.6, 3.4, 5, 6.2));
      spout(p, t, 0.75, 1.5);
      pouch(p, 0.12 * hold(t, 1.1, 1.5, 1.8, 2.4));
      p.blink(0.8 * hold(t, 0.7, 0.85, 1, 1.3));
    }, {.speed = 0.35, .marks = {{"blow", 0.75}, {"flukes", 3.3}}})},
    {"Rest", clip("Lie at the surface", "rest", 10, true, [](APose& p, double t, double u, const ClipContext& a) {
      // a log with a breath in it
      const double b = hold(t, 2.6, 3.3, 3.8, 5.2);
      float_(p, u, 1.4);
      p.y += 0.012 * b;
      p.up += 2 * b - 1;
      arc(p, -10 - 3 * wave(u) + 4 * b);
      row(p, u * 2, 0.45);
      moveFins(p, "arm", {.flap = -8});
      undulate(p, u * 2, {.stride = a.gaits["swim"].stride, .much = 0.1});
      spout(p, t, 3, 1.9, 0.7);
      pouch(p, 0.07 * hold(t, 3.4, 4, 4.6, 6));
      p.blink(0.55 + 0.45 * hold(t, 5.4, 5.8, 9.2, 9.7) - 0.4 * b);
    }, {.marks = {{"blow", 3}}})},
    {"Sleep", clip("Sleep standing in the water", "rest", 12, true, [](APose& p, double, double u, const ClipContext&) {
      // whole families of them hang like this, noses up, as a wood stands
      p.y += 0.05 * wave(u) + 0.012 * wave(u * 3 + 0.2);
      p.x += 0.012 * wave(u + 0.3);
      p.up += 87 + 2.4 * wave(u + 0.15);
      p.roll += 17 * wave(u);
      p.left += 1.6 * wave(u + 0.4);
      arc(p, -7 + 3 * wave(u * 2));
      p.head({.up = -7 + 2 * wave(u + 0.3)});
      moveFins(p, "arm", {.flap = -16 + 4 * wave(u * 2), .sweep = 24, .curl = -9 + 4 * wave(u * 2 - 0.2)});
      moveFins(p, "tail", {.flap = 11 + 4 * wave(u * 2 + 0.3), .curl = 12 + 6 * wave(u * 2 + 0.1)});
      p.blink(1);
    })},
    {"Attack", clip("Ram", "fight", 2.8, false, [](APose& p, double t, double, const ClipContext& a) {
      // it takes a run, puts its head down and does not stop at what it hits
      const double w = hold(t, 0, 0.7, 0.85, 1.2), s = keys(t, {{0.8, 0}, {1.25, 1}, {1.45, 0.92}, {2.8, 0}}), hit = hold(t, 1.18, 1.27, 1.33, 1.9);
      p.z += -0.12 * w + 0.4 * s;
      p.up += -10 * w + 9 * hit;
      arc(p, 26 * w - 15 * hit);
      p.head({.up = 9 * w - 11 * hit});
      undulate(p, t * 1.7, {.stride = a.gaits["swimfast"].stride, .much = 1.35 * hold(t, 0.65, 0.95, 1.2, 1.5) + 0.4 * hold(t, 1.5, 1.8, 2.3, 2.8)});
      fold(p, keys(t, {{0, 0}, {0.7, -0.9}, {1.2, 1}, {1.5, -0.8}, {2.8, 0}}));
      p.blink(0.9 * hit);
    }, {.marks = {{"hit", 1.24}}})},
  });
}

// ---- what it wears -----------------------------------------------------------------------------------------------------------------------------
/** A crust of small volcanoes on something worn, or on the whale itself. */
void barnacle(Sink& sink, const Mat4& m, double r, double seed, const Skin& skin) {
  const double h = r * (0.9 + 0.5 * hash(seed));
  lathe(sink, {{r * 1.15, 0}, {r * 0.9, h * 0.5}, {r * 0.56, h}, {r * 0.4, h * 0.94}, {r * 0.3, h * 0.45}, {0, h * 0.4}}, m, skin, {.cols = 8, .warp = [=](Vec3& p, double a, int) { p.multiplyScalar(1 + 0.07 * sin(a * 4 + seed)); }});
}

void crown(Kit& k) {
  const Anchor& a = k.need("hat");
  const double r = a.r * 1.06;
  const Skin s = k.on(a.bone);
  const Mat4 m = shift(k.stand("hat", {.up = -r * 0.3}), 0, 0, 0, -5, 0, 7);
  const int N = 7;
  const auto peak = [&](double q) { return 0.78 + 0.62 * pow(abs(cos((q * N) / 2)), 1.7); };
  const auto out = [](double y) { return 1 + 0.13 * max(0.0, y - 0.5); };
  // the band and its points, cut out of one sheet and thick
  lathe(k.sink("gold"), times(r, {{0.94, 0.1}, {1.0, 0.06}, {1.02, 0.5}, {1.02, 1}, {0.955, 1}, {0.95, 0.5}, {0.94, 0.1}}), m, s, {.cols = N * 8, .warp = [&](Vec3& p, double q, int i) {
    if (i != 3 && i != 4) return;
    const double y = peak(q);
    p.y = y * r;
    p.x *= out(y);
    p.z *= out(y);
  }});
  for (double y : {0.12, 0.52}) hoop(k, "gold", m, r * 1.03, r * y, r * 0.05, s);
  for (int i = 0; i < N; i++) {
    const double q = (double(i) / N) * TAU, w = q + TAU / N / 2, y = peak(q);
    k.bead("pearl", at3(m, cos(q) * r * out(y) * 0.99, r * (y + 0.06), sin(q) * r * out(y) * 0.99), r * 0.105, s, {.rows = 6, .cols = 9});
    k.bead(i % 2 ? "pearl" : "gem", at3(m, cos(w) * r * 1.05, r * 0.32, sin(w) * r * 1.05), i % 2 ? r * 0.075 : r * 0.12, s, {.rows = 6, .cols = 8});
  }
  for (const V3& c : List<V3>{{0.4, 0.22, 0.13}, {0.62, 0.12, 0.1}, {0.5, 0.42, 0.085}, {3.5, 0.2, 0.14}, {3.75, 0.36, 0.1}, {3.3, 0.4, 0.08}, {3.9, 0.12, 0.09}, {1.9, 0.6, 0.08}, {2.1, 0.68, 0.07}, {5.2, 0.25, 0.11}, {5.4, 0.12, 0.08}}) {
    const double q = c[0];
    barnacle(k.sink("crust"), stud(at3(m, cos(q) * r * 1.02, r * c[1], sin(q) * r * 1.02), Vec3(cos(q), 0.15, sin(q)).transformDirection(m)), r * c[2], q * 9, s);
  }
  // kelp caught on two of the points, down over its side
  for (const V2& w : {V2{0.05, 1.5}, V2{0.35, 1.05}, V2{3.0, 1.25}}) {
    const double q = w[0], l = w[1];
    const auto c = mapped(List<double>{0.85, 0.5, 0.1, -0.2, -0.45}, [&](double y, int i) {
      const double g = q + 0.12 * sin(i * 1.9);
      const Vec3 p = at3(m, cos(g) * r * (1.12 + 0.1 * i), r * (0.3 + y * l * 0.75), sin(g) * r * (1.12 + 0.1 * i));
      const Onto on = k.flesh.onto(p, true);
      return p.clone().sub(on.p).dot(on.n) < r * 0.05 ? Vec3(on.p.clone().addScaledVector(on.n, r * 0.05)) : p;
    });
    strand(k, "weed", c, [&](double f) { return Girth(r * 0.022, r * (0.1 - 0.05 * f) * (0.75 + 0.25 * sin(f * 26))); }, s, {.cols = 6, .up = Vec3(cos(q), 0, sin(q))});
  }
}

void monocle(Kit& k) {
  const Kit::Rim e = k.rims[0];
  const double r = max(e.r * 1.75, 0.022);
  const Skin s = k.on("Head");
  const Vec3 c(e.at), n = Vec3(1, 0.06, 0.3).normalize(), on = orElse(k.flesh.hit(c.clone().addScaledVector(n, 0.2), n.clone().negate(), 0.3, true), c);
  const Mat4 m = stud(c.clone().addScaledVector(n, max(e.r * 1.02, on.distanceTo(c) * 0.6)), n, {0, 1, 0});
  lathe(k.sink("gold"), times(r, {{0.92, -0.1}, {1.04, -0.22}, {1.16, -0.1}, {1.16, 0.1}, {1.04, 0.2}, {0.92, 0.1}, {0.92, -0.1}}), m, s, {.cols = k.n(26)});
  lathe(k.sink("glass"), times(r, {{0.94, 0}, {0.7, 0.07}, {0.4, 0.11}, {0, 0.13}}), m, s, {.cols = k.n(22)});
  for (int i = 0; i < 6; i++) k.bead("gold", at3(m, cos((i / 6.0) * TAU) * r * 1.04, r * 0.2, sin((i / 6.0) * TAU) * r * 1.04), r * 0.07, s, {.rows = 4, .cols = 6});
  // the chain hangs from the ring at the lower edge to a pin behind the eye
  const Vec3 from = at3(m, 0, 0, -r * 1.3);
  const Place pin = flank(k, c.z - r * 4.2, 14, r * 0.1);
  List<RingPoint> pts = filled(9, [&](int i) {
    const double f = i / 8.0;
    const Vec3 p = from.clone().lerp(pin.p, f).add(Vec3(0, -r * 1.7 * 4 * f * (1 - f) * 0.5, 0));
    const Onto q = k.flesh.onto(p, true);
    return RingPoint{q.p.clone().addScaledVector(q.n, r * 0.14), q.n};
  });
  pts[0].p = from;
  chain(k, "gold", pts, r * 0.12, s);
  k.bead("gold", pin.p, r * 0.24, s, {.rows = 6, .cols = 9});
}

void scarf(Kit& k) {
  const Anchor& a = k.need("neck");
  const double w = a.r * 0.46, t = a.r * 0.1;
  const auto turn = [&](double d, double o, std::string_view ch, double wide, double off) {
    return k.strap(ch, a.at.clone().addScaledVector(a.ahead, d), a.ahead.clone().add(Vec3(0, o, 0)).normalize(), {.wide = wide, .thick = t, .off = off, .round = true, .skin = k.trunkAt});
  };
  const auto one = turn(0, 0.08, "wool", w, 0.002);
  turn(-w * 0.34, -0.1, "wool", w * 0.86, t * 0.75);
  for (double d : {-0.28, 0.28}) turn(d * w, 0.08, "stripe", w * 0.13, t * 0.32);
  turn(-w * 0.34, -0.1, "stripe", w * 0.12, t * 1.05);
  // the knot on its left cheek, and two ends that lie back along the flank
  const RingPoint& at = one[size_t(round(double(one.size()) * 0.2))];
  const double z0 = at.p.z, deg = (atan2(at.p.y - a.at.y, at.p.x) * 180) / PI;
  struct End { int g; double l; };
  for (const End& end : {End{1, a.r * 2.3}, End{-1, a.r * 1.8}}) {
    const int g = end.g, n = 16;
    const double W = w * 0.36;
    const auto put = [&](double f) { return flank(k, z0 - w * 0.3 - end.l * f, deg + g * 11 * sin(min(1, f * 1.4) * 1.57) + 5 * sin(f * 7 + g), t * (0.9 + 0.5 * pow(sin(f * 9 + g), 2) + (g > 0 ? 0.5 : 0))); };
    const auto middle = [](const Place& e) { return e.p; };
    const List<Place> q = filled(n + 1, [&](int i) { return put(double(i) / n); });
    sweep(k.sink("wool"), mapped(q, middle), [&](double f) { return Girth(t * 0.36, W * (0.62 + 0.38 * min(1, f * 3))); }, [&](const Vec3&, double f) { return q[size_t(round(f * n))].skin; }, {.cols = 8, .caps = true, .up = q[8].n});
    for (double f : {0.35, 0.47, 0.76, 0.88}) {
      const List<Place> b = filled(5, [&](int i) { return put(f + (i - 2) * 0.011); });
      sweep(k.sink("stripe"), mapped(b, middle), Girth(t * 0.46, W * 1.05), b[2].skin, {.cols = 8, .caps = true, .up = b[2].n});
    }
    // fringes
    const Place& e = q[n];
    const Vec3 d = e.p.clone().sub(q[n - 1].p).normalize(), x = Vec3().crossVectors(e.n, d).normalize();
    for (int i = -3; i <= 3; i++) {
      const Vec3 p = e.p.clone().addScaledVector(x, (i / 3.0) * W * 0.86);
      strand(k, i % 2 ? "stripe" : "wool", {p, p.clone().addScaledVector(d, w * 0.2), p.clone().addScaledVector(d, w * 0.42).addScaledVector(e.n, -t * 0.2)}, [&](double f) { return Girth(t * (0.3 - 0.12 * f)); }, e.skin, {.cols = 5});
    }
  }
  const Place kn = lay(k, at.p, t * 0.9);
  k.bead("wool", kn.p, {w * 0.34, w * 0.4, w * 0.34}, kn.skin, {.rows = 8, .cols = 12});
}

void ropes(Kit& k) {
  const Anchor& g = k.need("girth");
  const double R = g.r, r = R * 0.06;
  const auto ring = [&](double d, double tilt, double off = 0.75) { return k.ring(g.at.clone().add(Vec3(0, 0, d)), Vec3(tilt * 0.4, tilt, 1).normalize(), 40, r * off); };
  const auto A = ring(R * 0.18, 0.12), B = ring(-R * 0.12, -0.16, 1.05);
  rope(k, "rope", A, r, k.trunkAt, true);
  rope(k, "rope", B, r, k.trunkAt, true);
  // the keg, lashed on high on its left: staves, two hoops at each end, a bung
  const Place c = flank(k, g.at.z + R * 0.02, 52, R * 0.3);
  const Mat4 m = shift(stud(c), 0, 0, 0, 90);
  const double h = R * 0.62;
  const auto w = [&](double y) { return R * (0.36 - 0.075 * pow(y / h, 2) * 4 * 0.25 * 4); };
  lathe(k.sink("wood"), listOf<V2>(
    List<V2>{{0, -h * 0.86}, {w(-h) * 0.86, -h * 0.86}, {w(-h) * 0.88, -h}, {w(-h), -h}},
    mapped(List<double>{-0.6, -0.3, 0, 0.3, 0.6}, [&](double v) { return V2{w(v * h), v * h}; }),
    List<V2>{{w(h), h}, {w(h) * 0.88, h}, {w(h) * 0.86, h * 0.86}, {0, h * 0.86}}
  ), m, c.skin, {.cols = 30, .warp = [](Vec3& p, double a, int) {
    const double q = 1 - 0.035 * pow(abs(cos(a * 7.5)), 12);
    p.x *= q;
    p.z *= q;
  }});
  for (double v : {-0.88, -0.5, 0.5, 0.88}) lathe(k.sink("iron"), {{w(v * h) * 1.0, -R * 0.045}, {w(v * h) * 1.05, -R * 0.04}, {w(v * h) * 1.05, R * 0.04}, {w(v * h) * 1.0, R * 0.045}}, shift(m, 0, v * h, 0), c.skin, {.cols = 24});
  k.bead("wood", at3(m, 0, 0, -w(0) * 1.0), {R * 0.07, R * 0.05, R * 0.07}, c.skin, {.rows = 5, .cols = 8});
  for (double v : {-0.22, 0.22}) rope(k, "rope", filled(16, [&](int i) {
    const double q = (i / 16.0) * TAU;
    const Vec3 p = at3(m, cos(q) * (w(0) + r * 0.6), v * h, sin(q) * (w(0) + r * 0.6));
    return RingPoint{p, p.clone().sub(at3(m, 0, v * h, 0)).normalize()};
  }), r * 0.75, c.skin, true);
  // the iron: grown in long ago, its shaft snapped off short, a rope's end still on it
  const Place q = flank(k, g.at.z - R * 0.5, 148, -R * 0.05);
  const Vec3 d = q.n.clone().add(Vec3(0, 0.1, -0.75)).normalize(), x = Vec3(0, 1, 0).cross(d).normalize(), y = Vec3().crossVectors(d, x);
  const auto e = [&](double l) { return Vec3(q.p.clone().addScaledVector(d, R * l)); };
  k.cord("iron", {e(-0.1), e(0.2), e(0.45)}, R * 0.04, q.skin, {.cols = 7});
  k.cord("iron", {e(0.4), e(0.55)}, R * 0.075, q.skin, {.cols = 8});
  k.cord("wood", {e(0.5), e(0.8), e(1.05)}, R * 0.062, q.skin, {.cols = 8});
  for (int i = 0; i < 5; i++) {
    const double a = i * 1.26;
    const Vec3 p = e(1.02).addScaledVector(x, cos(a) * R * 0.035).addScaledVector(y, sin(a) * R * 0.035);
    k.spike("wood", {p, p.clone().addScaledVector(d, R * (0.1 + 0.12 * hash(i))), p.clone().addScaledVector(d, R * (0.16 + 0.2 * hash(i)))}, R * 0.028, q.skin, {.cols = 5, .steps = 2});
  }
  RingPoint near = A[0];
  for (const RingPoint& p : A) if (p.p.distanceTo(e(0.3)) < near.p.distanceTo(e(0.3))) near = p;
  rope(k, "rope", mapped(List<double>{0, 0.25, 0.5, 0.75, 1}, [&](double f) {
    const Vec3 p = near.p.clone().lerp(e(0.34), f);
    const Onto o = k.flesh.onto(p, true);
    return RingPoint{f > 0.7 ? p : Vec3(o.p.clone().addScaledVector(o.n, r * 0.8)), o.n};
  }), r * 0.7, q.skin);
  for (double f : {0.28, 0.36}) rope(k, "rope", filled(10, [&](int i) {
    const double a = (i / 10.0) * TAU;
    const Vec3 o = x.clone().multiplyScalar(cos(a)).addScaledVector(y, sin(a));
    return RingPoint{e(f).addScaledVector(o, R * 0.06), o};
  }), r * 0.5, q.skin, true);
}

void turret(Kit& k) {
  rig(k, "strap", "brass", {.wide = 0.2, .round = 48});
  const Anchor& a = k.need("saddle");
  const Skin s = k.on(a.bone);
  const double R = min(a.r * 0.56, 0.072);
  const Mat4 m = shift(k.stand("saddle", {.up = -R * 0.12}), 0, 0, 0);
  lathe(k.sink("iron"), times(R, {{1.42, -0.35}, {1.42, 0.12}, {1.36, 0.2}, {0.9, 0.22}}), m, s, {.cols = k.n(30)});
  for (int i = 0; i < 14; i++) { const double q = (i / 14.0) * TAU; k.bead("brass", at3(m, cos(q) * R * 1.24, R * 0.21, sin(q) * R * 1.24), R * 0.065, s, {.rows = 4, .cols = 7}); }
  lathe(k.sink("paint"), times(R, {{1.02, 0.18}, {1.02, 0.5}, {1.08, 0.54}, {1.08, 0.62}, {0.9, 0.62}}), m, s, {.cols = k.n(28)});
  // the house: a square with round corners, its face laid back
  const auto square = [&](Vec3& p, double q, int i) {
    const double g = 1 / pow(pow(abs(cos(q)), 5) + pow(abs(sin(q)), 5), 0.2);
    p.x *= g * 0.95;
    p.z = p.z * g * 1.05 - (p.z > 0 ? 0.3 * max(0.0, p.y - 0.75 * R) * (i > 2 ? 1 : 0) : 0);
  };
  lathe(k.sink("paint"), times(R, {{0.9, 0.62}, {0.96, 0.66}, {0.98, 0.95}, {0.9, 1.3}, {0.78, 1.42}, {0, 1.44}}), m, s, {.cols = 40, .warp = square});
  // rivets
  for (int i = 0; i < 20; i++) {
    const double q = (i / 20.0) * TAU;
    Vec3 p(cos(q) * 0.985 * R, 0.76 * R, sin(q) * 0.985 * R);
    square(p, q, 3);
    k.bead("iron", p.applyMatrix4(m), R * 0.04, s, {.rows = 3, .cols = 6});
  }
  // the barrels: a canvas bag at the root, a sleeve, the tube, a swelling at the mouth
  for (double x : {-0.4, 0.4}) {
    const Mat4 b = shift(m, x * R, R * 1.0, R * 0.78, 82);
    k.bead("canvas", at3(b, 0, R * 0.06, 0), {R * 0.3, R * 0.28, R * 0.24}, s, {.rows = 8, .cols = 12, .warp = [](Vec3& p) { p.multiplyScalar(1 + 0.05 * sin(p.z * 14)); }});
    lathe(k.sink("iron"), times(R, {{0.21, 0.1}, {0.21, 0.72}, {0.165, 0.78}, {0.145, 1.7}, {0.2, 1.8}, {0.2, 1.98}, {0.115, 2.0}, {0.11, 1.7}, {0, 1.7}}), b, s, {.cols = 14});
    hoop(k, "brass", b, R * 0.215, R * 0.6, R * 0.03, s);
  }
  // the hatch with its hinge, half open, and a sight; the aerial with a swallowtail
  const Mat4 H = shift(m, R * 0.3, R * 1.42, -R * 0.35);
  lathe(k.sink("iron"), times(R, {{0.36, -0.02}, {0.36, 0.1}, {0.28, 0.1}, {0.27, 0.0}, {0, 0.0}}), H, s, {.cols = 18});
  lathe(k.sink("paint"), times(R, {{0.36, -0.04}, {0.36, 0.03}, {0.24, 0.09}, {0, 0.1}}), shift(H, 0, R * 0.3, -R * 0.32, -62), s, {.cols = 18});
  box(k.sink("iron"), shift(m, -R * 0.45, R * 1.5, R * 0.1), {R * 0.24, R * 0.2, R * 0.34}, s);
  const Mat4 F = shift(m, -R * 0.62, R * 1.35, -R * 0.72);
  strand(k, "iron", {at3(F, 0, 0, 0), at3(F, 0, R * 0.9, 0), at3(F, 0, R * 1.7, 0)}, [&](double f) { return Girth(R * 0.05 * (1 - 0.5 * f)); }, s, {.cols = 6});
  k.bead("brass", at3(F, 0, R * 1.74, 0), R * 0.07, s, {.rows = 5, .cols = 7});
  for (int g : {1, -1}) sheet(k.sink("flag"), 6, 10, [&](double u, double v, Vec3& p) {
    const double e = 1 - 0.32 * (1 - abs(2 * v - 1)) * (u > 0.7 ? (u - 0.7) / 0.3 : 0);
    p.set(R * 0.16 * sin(u * 5) * u + g * R * 0.008, R * (1.62 - 0.62 * v - 0.1 * u), -R * 1.15 * u * e).applyMatrix4(F);
  }, [&](const Vec3&) { return s; }, Vec3(g, 0, 0));
}

void lighthouse(Kit& k) {
  const Anchor& a = k.need("saddle");
  const Skin s = k.on(a.bone);
  const double R = min(a.r * 0.52, 0.066);
  const Mat4 m = k.stand("saddle", {.up = -R * 0.35});
  const auto rough = [](double q, double y) { return 1 + 0.11 * sin(q * 3 + 1 + y) + 0.07 * sin(q * 7 + 2.3 * y) + 0.05 * sin(q * 13); };
  // the rock it stands on, with turf on top, lashed down
  lathe(k.sink("rock"), times(R, {{2.15, -0.5}, {2.05, 0.05}, {1.75, 0.3}, {1.6, 0.62}}), m, s, {.cols = 26, .warp = [&](Vec3& p, double q, int i) {
    const double g = rough(q, i * 1.7);
    p.x *= g;
    p.z *= g * 1.25;
  }});
  lathe(k.sink("grass"), times(R, {{1.66, 0.52}, {1.6, 0.68}, {1.2, 0.82}, {0, 0.9}}), m, s, {.cols = 26, .warp = [&](Vec3& p, double q, int i) {
    const double g = rough(q, 5);
    p.x *= g;
    p.z *= g * 1.25;
    p.y += R * 0.05 * sin(q * 9 + i);
  }});
  for (double d : {-1.55, 1.5}) {
    const double z = a.at.z + d * R;
    const Vec3 top = flank(k, z, 90).p, under = flank(k, z, -90).p;
    rope(k, "rope", k.ring(top.clone().add(under).multiplyScalar(0.5), {0, 0, 1}, 40, R * 0.09), R * 0.1, k.trunkAt, true);
  }
  // the tower, narrower as it goes up, in five bands
  const auto w = [](double y) { return 0.92 - 0.12 * (y - 0.8) + 0.012 * pow(y - 0.8, 2); };
  constexpr double Y[] = {0.72, 1.32, 1.92, 2.52, 3.12, 3.7};
  for (int i = 0; i < 5; i++) { const double y = (Y[i] + Y[i + 1]) / 2; lathe(k.sink(i % 2 ? "red" : "white"), times(R, {{w(Y[i]), Y[i]}, {w(y), y}, {w(Y[i + 1]), Y[i + 1]}}), m, s, {.cols = k.n(24)}); }
  hoop(k, "rock", m, R * w(0.8) * 1.02, R * 0.84, R * 0.09, s);
  // gallery, railing, lantern, roof
  lathe(k.sink("dark"), times(R, {{0.55, 3.62}, {0.88, 3.72}, {0.92, 3.82}, {0, 3.84}}), m, s, {.cols = 22});
  hoop(k, "iron", m, R * 0.86, R * 4.2, R * 0.035, s);
  hoop(k, "iron", m, R * 0.86, R * 4.02, R * 0.022, s);
  const auto bars = [&](std::string_view ch, int n, double out, double top, double thick) {
    for (int i = 0; i < n; i++) {
      const double q = (double(i) / n) * TAU, x = cos(q) * R * out, z = sin(q) * R * out;
      k.cord(ch, {at3(m, x, R * 3.8, z), at3(m, x, R * top, z)}, R * thick, s, {.cols = 5});
    }
  };
  bars("iron", 10, 0.86, 4.2, 0.028);
  cyl(k.sink("light"), shift(m, 0, R * 4.2, 0), R * 0.44, R * 0.44, R * 0.76, s, 16);
  bars("dark", 6, 0.46, 4.6, 0.036);
  lathe(k.sink("red"), times(R, {{0.4, 4.54}, {0.64, 4.52}, {0.62, 4.62}, {0.36, 4.96}, {0.1, 5.12}, {0, 5.14}}), m, s, {.cols = 22});
  k.bead("dark", at3(m, 0, R * 5.22, 0), R * 0.11, s, {.rows = 6, .cols = 8});
  // a door at the back, two windows up the front
  const auto pane = [&](double q, double y, const V2& r, std::string_view ch) {
    const double c = cos(q), z = sin(q), rr = w(y);
    k.bead(ch, at3(m, c * R * rr * 0.98, R * y, z * R * rr * 0.98), {abs(c) * 0.05 * R + abs(z) * r[0] * R, r[1] * R, abs(z) * 0.05 * R + abs(c) * r[0] * R}, s, {.rows = 6, .cols = 10});
  };
  pane(-1.57, 1.12, {0.24, 0.36}, "wood");
  pane(1.57, 1.62, {0.13, 0.19}, "dark");
  pane(1.57, 2.82, {0.12, 0.17}, "dark");
  pane(0, 2.22, {0.12, 0.17}, "dark");
  pane(PI, 2.22, {0.12, 0.17}, "dark");
}

void anchor(Kit& k) {
  const Anchor& a = k.need("tail");
  const double r = max(0.0085, a.r * 0.24);
  const auto pts = k.ring(a.at, a.ahead, 28, r * 0.75);
  chain(k, "iron", pts, r, k.trunkAt, true);
  const RingPoint& low = pts[size_t(round(double(pts.size()) * 0.5))];
  const Skin s = k.trunkAt(low.p);
  const Vec3 top = low.p.clone().add(Vec3(0, -r * 0.6, 0));
  const auto drop = mapped(List<double>{0, 0.5, 1}, [&](double f) { return RingPoint{top.clone().add(Vec3(0, -r * 7 * f, -r * 0.8 * f)), Vec3(0, 0, 1)}; });
  chain(k, "iron", drop, r * 0.9, s);
  // ring, stock with its balls, shank, arms with their palms
  const double H = r * 11;
  const Vec3 c = drop[2].p.clone().add(Vec3(0, -r * 1.2, 0));
  const auto at = [&](double x, double y, double z) { return Vec3(c.clone().add(Vec3(x * H, y * H, z * H))); };
  k.cord("iron", filled(13, [&](int i) { return at(0, cos((i / 12.0) * TAU) * 0.13, sin((i / 12.0) * TAU) * 0.13); }), r * 0.42, s, {.cols = 6});
  strand(k, "rust", {at(0, -0.1, 0), at(0, -0.55, 0), at(0, -1.02, 0)}, [&](double f) { return Girth(r * (0.62 + 0.35 * f)); }, s, {.cols = 8});
  k.cord("iron", {at(-0.36, -0.24, 0), at(0, -0.24, 0), at(0.36, -0.24, 0)}, r * 0.46, s, {.cols = 7});
  for (int g : {-1, 1}) {
    k.bead("iron", at(0.38 * g, -0.24, 0), r * 0.75, s, {.rows = 6, .cols = 8});
    strand(k, "rust", {at(0, -1.02, 0), at(0, -0.99, 0.26 * g), at(0, -0.84, 0.44 * g), at(0, -0.64, 0.52 * g)}, [&](double f) { return Girth(r * (0.95 - 0.5 * f)); }, s, {.cols = 7});
    k.spike("iron", {at(0, -0.9, 0.36 * g), at(0, -0.72, 0.44 * g), at(0, -0.52, 0.52 * g)}, r * 1.5, s, {.tip = 0.1, .cols = 8, .flat = 0.3, .up = {0, 0.2, double(g)}});
  }
}

List<WearDef> wardrobe() {
  const ChannelLook IRON{"metal", "#6f787c"}, ROPE{"cloth", "#c0a271"};
  return {
    {.id = "whale-crown", .label = "Sunken crown", .about = "Went down with a king on it. The barnacles moved in; the whale took it over.", .slot = "head",
     .channels = {{"gold", {"metal", "#d9a93a"}}, {"gem", {"plastic", "#b3263a"}}, {"pearl", {"plastic", "#efe8d8"}}, {"crust", {"plastic", "#cfc7ae"}}, {"weed", {"cloth", "#5b7a3a"}}}, .build = crown},
    {.id = "whale-monocle", .label = "Monocle", .about = "A porthole on a gold chain, for reading ships' names.", .slot = "face",
     .channels = {{"gold", {"metal", "#d6ab45"}}, {"glass", {"glass", "#cfe8ee", 0.14}}}, .build = monocle},
    {.id = "whale-scarf", .label = "Endless scarf", .about = "Four harbours knitted at it for a winter. Its ends stream out behind.", .slot = "neck",
     .channels = {{"wool", {"knit", "#c8433a"}}, {"stripe", {"knit", "#f1e6cf"}}}, .build = scarf},
    {.id = "whale-ropes", .label = "Old whaler's rope", .about = "What is left of an argument: two turns of rope, a broken iron and the keg that was meant to tire it out.", .slot = "body",
     .channels = {{"rope", ROPE}, {"wood", {"leather", "#8a6238"}}, {"iron", {"metal", "#7c6a5a"}}}, .build = ropes},
    {.id = "whale-turret", .label = "Deck gun", .about = "Two barrels, a hatch and a signal flag, riveted to a plate and strapped on. The admiral was sure it would work.", .slot = "back",
     .channels = {{"paint", {"metal", "#7f8f86"}}, {"iron", {"metal", "#3c4346"}}, {"strap", {"leather", "#5a3d2a"}}, {"brass", {"metal", "#c9a24c"}}, {"canvas", {"cloth", "#cdbd93"}}, {"flag", {"cloth", "#c9372c"}}}, .build = turret},
    {.id = "whale-lighthouse", .label = "Lighthouse", .about = "Somebody took it for an island. The light is still lit every night.", .slot = "back",
     .channels = {{"white", {"plastic", "#f3eee0"}}, {"red", {"plastic", "#c23a2c"}}, {"rock", {"felt", "#7d7a6e"}}, {"grass", {"fur", "#6f8f45"}}, {"iron", IRON}, {"dark", {"metal", "#2d3538"}}, {"light", {"glow", "#fff0a8"}}, {"wood", {"leather", "#6d4a2c"}}, {"rope", ROPE}}, .build = lighthouse},
    {.id = "whale-anchor", .label = "Anchor and chain", .about = "It once held a schooner. Now it keeps the tail company.", .slot = "tail",
     .channels = {{"iron", {"metal", "#565c5e"}}, {"rust", {"metal", "#8a5a3c"}}}, .build = anchor},
  };
}

// ---- its skin -----------------------------------------------------------------------------------------------------------------------------------
/** The pleats of the throat: how deep in one a place is, 0 to 1, or -1 where there are none. They run from the chin back to the navel, narrower towards their ends. */
double pleat(const CetShape& s, double L, double x, double y, double z) {
  if (!s.b.pleats) return -1;
  const auto& q = *s.b.pleats;
  const Outline e = s.h.at(z);
  const double a = (atan2((y - e.y) / e.down, abs(x) / e.w) * 180) / PI, from = s.h.nose() + 0.01, to = q.to * L;
  if (z > from || z < to - 0.02) return -1;
  // (under the lips, and further round towards the navel)
  const Mouth& m = s.mouth;
  const double high = min(q.high - 40 * smoothstep(to + 0.14 * L, to, z), z > m.corner[2] - 0.05 ? (atan2((lerp(m.corner[1], m.tip[1], clamp((z - m.corner[2]) / (m.tip[2] - m.corner[2]), 0, 1)) - e.y - 0.022) / e.down, 0.72) * 180) / PI : 90), v = (a + 90) / q.gap;
  if (a > high) return -1;
  const double f = abs(v - floor(v) - 0.5) * 2;
  // (they give way to the arm)
  const auto& root = s.fins[0].lines[0];
  const double arm = hypot((z - (root[0][2] + root[1][2]) / 2) / 0.085, (y - root[0][1]) / 0.055);
  return smoothstep(0.9, 1.25, arm) * smoothstep(0.3, 0.95, f) * smoothstep(to - 0.02, to + 0.05, z) * smoothstep(from, from - 0.04, z) * smoothstep(high, high - 7, a);
}
/** The knobs on a humpback's snout and on the front of its arms, and along the back of a grey whale and a sperm whale: middle, how wide, how high. */
struct Knob { V3 at; double r, h; };
struct Knobs { List<Knob> all; };
const List<Knob>& knobs(const CetShape& s, const Traits& t) {
  return t.kept.get<Knobs>([&] {
    Knobs k;
    const auto on = [&](double z, double round, double r, double h) {
      const V3 p = s.h.on(s.Z(z), round);
      k.all.push_back({p, r, h});
      if (abs(round - 90) > 1) k.all.push_back({{-p[0], p[1], p[2]}, r, h});
    };
    const Str& build = t.options["build"];
    if (build == "wing") {
      for (double z : {0.445, 0.405, 0.365, 0.325}) on(z, 90, 0.0105, 0.0105);
      for (const V2& q : {V2{0.43, 48}, V2{0.39, 42}, V2{0.35, 38}, V2{0.31, 38}, V2{0.27, 40}}) on(q[0], q[1], 0.0105, 0.0105);
      for (const V2& q : {V2{0.425, -34}, V2{0.38, -34}, V2{0.335, -36}}) on(q[0], q[1], 0.0105, 0.009);
      const auto& f = s.fins[0].lines;
      const int last = int(f.size());
      for (int i = 0; i < 9; i++) {
        const double v = 0.18 + i * 0.094, q = v * (last - 1), r = 0.0135 * (1 - 0.35 * v);
        const int j = min(last - 2, toInt(floor(q)));
        const double u = q - j;
        const V3 &a = f[j][0], &b = f[j + 1][0], p{lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)};
        k.all.push_back({p, r, r * 0.75});
        k.all.push_back({{-p[0], p[1], p[2]}, r, r * 0.75});
      }
    } else if (build == "knuckle") for (int i = 0; i < 8; i++) k.all.push_back({s.h.top(s.Z(-0.165 - 0.024 * i)), 0.0125, 0.011 * (1 - 0.06 * i)});
    else if (build == "box") for (int i = 0; i < 6; i++) k.all.push_back({s.h.top(s.Z(-0.2 - 0.028 * i)), 0.0125, 0.009 * (1 - 0.08 * i)});
    return k;
  }).all;
}
/** The rough white crusts of a right whale: on its bonnet, over its eyes, on its chin. 0 to 1. */
double crust(const CetShape& s, double x, double y, double z) {
  static constexpr V4 CRUSTS[] = {{0.405, 90, 0.036, 0.024}, {0.345, 90, 0.018, 0.02}, {0.292, 90, 0.02, 0.018}, {0.235, 28, 0.02, 0.015}, {0.225, -8, 0.018, 0.011}, {0.345, -48, 0.03, 0.017}, {0.29, -56, 0.022, 0.014}};
  double m = 0;
  for (const V4& c : CRUSTS) {
    const V3 p = s.h.on(s.Z(c[0]), c[1]);
    const double dz = (z - p[2]) / (c[2] * s.size), d = hypot(abs(x) - p[0], y - p[1]) / (c[3] * s.size);
    if (abs(dz) < 1.6 && d < 1.6) m = max(m, 1 - edge(hypot(dz, d) + (noise(x, y, z, 0.012, 5) - 0.5) * 0.7, 0.95, 0.12));
  }
  return m;
}

Skel skeleton(const Traits& t) { return cetSkeleton(shape(t)); }

/** The throat goes with its own bone, most of it where it hangs lowest. */
void throat(Kit& k, const CetShape& s, double L) {
  Flesh& f = k.flesh;
  const int T = k.skel.index["Throat"];
  const double to = s.Z(s.b.pleats->to);
  f.weighBy = [&f, T, to, L, m = s.mouth, h = s.h](double x, double y, double z, const Forms& list, bool trunkOnly) {
    Weighed r = f.ownWeigh(x, y, z, list, trunkOnly);
    if (z > to && z < m.tip[2] && y < m.corner[1] + 0.05 && (!r.form || r.form->part == "trunk")) {
      const Outline e = h.at(z);
      const double deep = smoothstep(-0.1, 0.75, (e.y - y) / e.down), w = 0.92 * deep * smoothstep(to, to + 0.14 * L, z) * (1 - smoothstep(lerp(m.corner[2], m.tip[2], 0.25), m.tip[2] - 0.02, z));
      if (w > 0) {
        for (float& v : r.skin) v = float(v * (1 - w));
        r.skin[T] = float(r.skin[T] + w);
      }
    }
    return r;
  };
}
void flesh(Kit& k) {
  const CetShape& s = shape(k.traits);
  Flesh& f = k.flesh;
  const double L = k.b("long");
  const Str o = k.opt("build");
  const Mouth& m = s.mouth;
  const Hull& h = s.h;
  const auto& ks = knobs(s, k.traits);
  cetFlesh(k, s);
  if (!ks.empty()) f.relief([ks](double x, double y, double z) {
    double v = 0;
    for (const Knob& q : ks) {
      const double dx = x - q.at[0], dz = z - q.at[2], r = q.r;
      if (dx > 3 * r || dx < -3 * r || dz > 3 * r || dz < -3 * r) continue;
      const double d2 = (dx * dx + pow(y - q.at[1], 2) + dz * dz) / (r * r);
      if (d2 < 7) v = max(v, q.h * exp(-d2));
    }
    return v;
  }, 0.014);
  if (s.b.pleats) {
    f.relief([s, L](double x, double y, double z) { const double v = pleat(s, L, x, y, z); return v > 0 ? -0.0075 * v : 0.0; }, 0.0075);
    throat(k, s, L);
  }
  f.both([&] {
    const V3 a = lip(s, m.corner[2] + 0.004, 0);
    f.crease({{a[0], a[1], a[2] + 0.02}, {a[0] + 0.002, a[1] - 0.001, a[2] - 0.006}, {a[0] + 0.004, a[1] - 0.012, a[2] - 0.022}}, 0.0065, 0.007);
    if (o != "box") {
      // the lower lip stands out like the rim of a boat; the ridge along the snout, the sides of the splash guard
      f.crease(mapped(List<double>{0.12, 0.35, 0.6, 0.85}, [&](double u) { const V3 q = lip(s, lerp(m.corner[2], min(h.nose(), m.tip[2]), u), -1); return V3{q[0] * 1.01, q[1] - 0.012, q[2]}; }), 0.011, -0.0055);
      f.crease({{0.013, s.blow[1] - 0.001, s.blow[2] - 0.014}, {0.0155, s.blow[1] + 0.002, s.blow[2] + 0.012}, {0.004, h.top(s.blow[2] + 0.045)[1], s.blow[2] + 0.045}}, 0.008, -0.0085);
    } else {
      // the seam of the box over the jaw, a groove along the head
      f.crease(mapped(List<double>{0.4, 0.3, 0.2}, [&](double z) { return h.on(s.Z(z), 34); }), 0.018, 0.0035);
      f.crease({h.on(s.Z(0.16), 34), h.on(s.Z(0.15), 6), h.on(s.Z(0.13), -10)}, 0.012, 0.004);
    }
  });
  if (o != "box") f.crease({h.top(s.blow[2] + 0.05), h.top(lerp(s.blow[2], h.nose(), 0.6)), h.top(h.nose())}, 0.008, -0.0055);
  if (o == "arch") f.relief([s](double x, double y, double z) { const double c = z > s.Z(0.16) ? crust(s, x, y, z) : 0; return c > 0 ? c * (0.0035 + 0.006 * noise(x, y, z, 0.011, 3)) : 0.0; }, 0.0095);
}

/** What the paint of every pattern goes by: the place, its colours, and which part of the body it is on. */
struct Coat {
  Spot& p;
  const Traits& t;
  const CetShape& s;
  const RGB &dark, &light, &mark;
  double hi, z, wild;
  bool trunk;
  std::string_view fin;
  /** Blots; round the root of an arm; the underside of a fin. */
  double n, sh, under;
};
void cloak(const Coat& c) {
  const auto& [p, t, s, dark, light, mark, hi, z, wild, trunk, fin, n, sh, under] = c;
  if (trunk) p.mix(dark, 0.8 * edge(hi, 0.3 + wild * 1.6, 0.08)).mix(mark, 0.35 * edge(n, 0.6, 0.03) * (1 - edge(hi, 0.35, 0.2))).mix(light, 0.9 * (1 - edge(hi, -0.62 + wild * 1.4, 0.05)) * edge(cloud(p.x, p.y, p.z, 0.05, t.seed + 4), 0.36, 0.04) * (1 - sh));
  // white under its arms and on the back of its tail, blotted: no two are alike
  const double blot = edge(cloud(p.x, p.y, p.z, 0.06, t.seed + 8), 0.42, 0.03);
  if (fin == "Flipper") p.mix(light, max(under, 0.95 * edge(p.s + wild * 0.5, 0.42, 0.06) * edge(noise(p.x, p.y, p.z, 0.03, t.seed + 1), 0.24, 0.06)) * edge(p.s, 0.2 + wild * 0.3, 0.05));
  if (fin == "Fluke") p.mix(dark, 0.7).mix(light, under * blot * (1 - edge(p.s, 0.86, 0.06)));
  if (fin == "Dorsal") p.mix(dark, 0.8);
}
void marbled(const Coat& c) {
  const auto& [p, t, s, dark, light, mark, hi, z, wild, trunk, fin, n, sh, under] = c;
  if (trunk || !fin.empty()) p.mix(mark, 0.62 * edge(n, 0.53, 0.025)).mix(dark, 0.45 * (1 - edge(cloud(p.x, p.y, p.z, 0.06, t.seed + 6), 0.4, 0.025))).mix(light, 0.5 * spots(p, 0.05, 0.2, t.seed) * edge(noise(p.x, p.y, p.z, 0.16, t.seed + 2), 0.45, 0.1));
  if (trunk) p.mix(dark, 0.6 * edge(p.z, s.eye[2] + 0.02, 0.05) * edge(hi, -0.1, 0.1)).mix(light, 0.35 * (1 - edge(hi, -0.55 + wild, 0.06)));
  p.mix(light, 0.6 * under);
}
void wrinkled(const Coat& c) {
  const auto& [p, t, s, dark, light, mark, hi, z, wild, trunk, fin, n, sh, under] = c;
  if (trunk || p.part == "jaw") {
    p.mix(mark, 0.5 * (1 - edge(hi, 0.05 + wild * 2, 0.08))).mix(dark, 0.5 * edge(hi, 0.62 + wild, 0.1));
    // skin like a dried plum from behind the head to the tail: long folds that waver, broken, and close together
    if (z < 0.13 && z > -0.36) {
      const double v = hi * 8 + 3 * noise(p.x, p.y, p.z, 0.075, 3) + 1.2 * noise(p.x, p.y, p.z, 0.03, 8) + 0.35 * sin(z * 46 + hi * 9), i = floor(v), g = noise(i * 7.1, hi * 0.2, p.z, 0.06, 5), w = 0.11 * smoothstep(0.42, 0.66, g);
      p.tone(1 - 0.42 * (1 - edge(abs(v - i - 0.5), w, 0.07)) * (w > 0.01 ? 1 : 0)).mix(light, 0.28 * (1 - edge(abs(v - i - 0.78), w * 0.8, 0.07)) * (w > 0.02 ? 1 : 0));
    }
    // white lips
    const V3 near = lip(s, clamp(p.z, s.mouth.corner[2], s.mouth.tip[2]), 0);
    if (p.z > s.mouth.corner[2] - 0.01) p.mix(light, 0.9 * (1 - edge(abs(p.y - near[1]) + 0.02 * wild, 0.017, 0.006)) * (p.z < s.mouth.tip[2] + 0.02 ? 1 : 0));
    p.mix(light, 0.5 * edge(n, 0.68, 0.03) * (hi < 0.1 ? 1 : 0));
    // the rings that squids have left on its brow
    const double scars = t.body["scars"];
    if (scars > 0 && z > 0.17) {
      const Cell e = cells(p.x, p.y, p.z, 0.075, t.seed + 1, 0.9);
      if (e.id < 0.75 * scars) p.mix(hi > 0 ? light : dark, 0.6 * (1 - edge(abs(e.d - 0.16 - 0.1 * e.id), 0.028, 0.03)));
    }
  }
  if (!fin.empty()) p.mix(dark, 0.4 * edge(p.s, 0.6 + wild, 0.1));
}
void bearded(const Coat& c) {
  const auto& [p, t, s, dark, light, mark, hi, z, wild, trunk, fin, n, sh, under] = c;
  if (trunk) p.mix(mark, 0.4 * edge(n, 0.62, 0.03)).mix(dark, 0.5 * edge(hi, 0.4 + wild, 0.1)).mix(light, 0.95 * (1 - edge(hypot((z - 0.0) / 0.12, (hi + 1) / 0.4) + wild * 2, 1, 0.08)));
  const double k = z > 0.16 ? crust(s, p.x, p.y, p.z) : 0;
  p.mix(light, k).tone(1 - 0.4 * k * edge(noise(p.x, p.y, p.z, 0.0095, 3), 0.52, 0.06));
}
void banded(const Coat& c) {
  const auto& [p, t, s, dark, light, mark, hi, z, wild, trunk, fin, n, sh, under] = c;
  if (trunk) p.mix(dark, 0.85 * edge(hi, 0.28 + wild + 0.35 * sin(z * 16 + 0.6), 0.05)).mix(mark, 0.75 * (1 - edge(hypot((z - 0.0 - 0.09 * hi) / 0.12, (hi - 0.08) / 0.26) + wild * 1.6, 1, 0.08))).mix(light, (1 - edge(hi, -0.28 + wild * 0.8 - 0.12 * sin(z * 14), 0.05)) * (1 - sh));
  if (fin == "Flipper") p.mix(dark, 0.7).mix(light, edge(p.s, 0.3 + wild * 0.3, 0.04) * (1 - edge(p.s, 0.66 + wild * 0.3, 0.04)));
  else if (!fin.empty()) p.mix(dark, 0.8).mix(light, 0.9 * under * (1 - edge(p.s, 0.8, 0.06)));
}
void stony(const Coat& c) {
  const auto& [p, t, s, dark, light, mark, hi, z, wild, trunk, fin, n, sh, under] = c;
  p.mix(dark, 0.6 * edge(n, 0.52, 0.03)).mix(mark, 0.8 * (1 - edge(cloud(p.x, p.y, p.z, 0.05, t.seed + 5), 0.42, 0.03))).mix(light, 0.8 * spots(p, 0.042, 0.27, t.seed) * edge(noise(p.x, p.y, p.z, 0.12, t.seed), 0.4, 0.1)).mix(light, 0.7 * spots(p, 0.017, 0.24, t.seed + 3) * edge(noise(p.x, p.y, p.z, 0.09, t.seed + 7), 0.5, 0.1));
  if (trunk) p.mix(dark, 0.35 * edge(hi, 0.7 + wild, 0.1));
}
/** Long pale lines of old fights, and round dents. */
void scar(Spot& p, const RGB& light, const Traits& t, double hi) {
  const Cell e = cells(p.x, p.y, p.z, 0.15, t.seed + 12, 0.8);
  if (e.id > 0.7 * t.body["scars"]) return;
  const double a = e.id * 40, u = cos(a) * e.z + sin(a) * e.y, v = -sin(a) * e.z + cos(a) * e.y, d = 1 - edge(abs(v + 0.12 * sin(u * 5 + a)), 0.022 * (1 - u * u * 6), 0.014);
  p.mix(light, 0.75 * d * (1 - edge(abs(u), 0.36, 0.04)) * edge(hi, -0.6, 0.1)).tone(1 - 0.3 * (1 - edge(abs(v + 0.12 * sin(u * 5 + a) - 0.05), 0.016, 0.014)) * (1 - edge(abs(u), 0.34, 0.04)));
}

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const CetShape& s = shape(t);
  const CetSpot q = cetSpot(p, s, t);
  const Str& pat = t.pattern;
  const RGB &dark = c["dark"], &light = c["light"], &mark = c["mark"];
  const bool trunk = q.trunk, fin = !q.fin.empty();
  const double under = q.fin == "Flipper" || q.fin == "Fluke" ? 1 - edge(p.ny, -0.3, 0.2) : 0, n = cloud(p.x, p.y, p.z, 0.09, t.seed), sh = trunk ? shoulder(p, s, 0.056) : 0;
  p.set(c["coat"]);
  const double pl = trunk ? pleat(s, t.body["long"], p.x, p.y, p.z) : -1;
  const Coat w{p, t, s, dark, light, mark, q.hi, q.z, q.wild, trunk, q.fin, n, sh, under};
  if (pat == "cloak") cloak(w);
  else if (pat == "marbled") marbled(w);
  else if (pat == "wrinkled") wrinkled(w);
  else if (pat == "bearded") bearded(w);
  else if (pat == "banded") banded(w);
  else stony(w);
  if (pl > 0) p.mix(dark, 0.72 * edge(pl, 0.55, 0.3));
  // the knobs are paler, each with a hair in the middle
  if (t.options["build"] == "wing") for (const Knob& k : knobs(s, t)) {
    const double d = hypot(p.x - k.at[0], p.y - k.at[1], p.z - k.at[2]);
    if (d < k.r * 1.6) p.mix(mark, 0.55 * (1 - edge(d, k.r * 1.05, k.r * 0.4))).tone(1 - 0.6 * (1 - edge(d, k.r * 0.32, k.r * 0.2)));
  }
  if (fin) p.tone(1 - 0.22 * edge(p.s, 0.84, 0.1));
  if (t.body["scars"] > 0 && trunk) scar(p, light, t, q.hi);
  p.tone(1 - 0.18 * lines(p, q, 0.22, t.seed) * (trunk ? 1 : 0)).tone(1 - 0.14 * strokes(p, 0.09, 0.02, 0.2, 3) * (fin ? 1 : 0));
  wet(p, q, s, light, 0.34);
  cetFace(p, s, c, pat == "wrinkled" ? 0.35 : 0.5, 0.024);
}

/** A curtain of plates that hangs from the upper jaw, each frayed on its inside. */
void baleen(Kit& k, const CetShape& s) {
  const V3 &c = s.mouth.corner, &p = s.mouth.tip;
  const double z1 = lerp(c[2], min(p[2], s.h.nose()), 0.84), deep = k.opt("build") == "arch" ? 0.06 : 0.019;
  const int n = 22;
  const Skin skin = k.on("Head");
  k.sides([&](int sd) {
    for (int i = 0; i < n; i++) {
      const double f = (i + 0.5) / n, z = lerp(z1, c[2] + 0.02, f), l = deep * (0.35 + 0.65 * pow(sin(PI * min(1, f * 1.05 + 0.08)), 0.7));
      const V3 q = lip(s, z, 1, 0.2);
      k.spike("baleen", {{q[0] * sd, q[1] + 0.002, z}, {q[0] * 1.0 * sd, q[1] - l * 0.5, z - 0.001}, {q[0] * 0.92 * sd, q[1] - l, z - 0.003}}, ((z1 - c[2]) / n) * 0.52, skin, {.tip = 0.55, .cols = 6, .flat = 0.5, .up = {1, 0, 0}, .steps = 3});
    }
  });
}
/** Small volcanoes in clusters: on its chin and brow, on the tips of its flippers and its tail, along its back. */
void barnacles(Kit& k, const CetShape& s, double much) {
  Sink& sink = k.sink("barnacle");
  const auto put = [&](const Place& at, double r, double seed) { barnacle(sink, stud(at, {0.2, 0.1, 1}, {.up = -r * 0.25}), r, seed, at.skin); };
  // where along it, how far round, how many
  const List<V3> on = k.opt("build") == "knuckle" ? List<V3>{{0.37, 60, 7}, {0.3, 100, 8}, {0.26, 40, 6}, {0.33, 150, 6}, {0.2, 118, 5}, {0.12, 70, 6}, {0.02, 105, 6}, {-0.1, 60, 5}, {-0.2, 110, 5}, {0.34, -20, 5}, {0.05, 160, 4}} : List<V3>{{0.4, -60, 7}, {0.36, -125, 6}, {0.3, 122, 6}};
  for (int g = 0; g < int(on.size()); g++) for (int i = 0; i < round(on[g][2] * min(1, much * 1.4)); i++) {
    const double w = i * 2.4 + g, d = 0.0105 * sqrt(i);
    put(flank(k, s.Z(on[g][0]) + cos(w) * d, on[g][1] + (sin(w) * d * 57) / 0.1, 0), 0.0052 * (1.15 - 0.6 * hash(i * 3.1 + g)) * (0.8 + 0.4 * much), i + g * 9);
  }
  // on the fins they sit along the edge
  for (const Fin& f : s.fins) if (f.pair) for (int sd : {1, -1}) for (int i = 0; i < 5 * much + 2; i++) {
    const auto &e = f.lines[f.lines.size() - 1], &r = f.lines[f.lines.size() - 2];
    const double u = 0.25 + 0.7 * hash(i * 2.7 + sd), v = 0.12 + 0.5 * hash(i * 5.3 + sd);
    const Vec3 q = Vec3(e[0]).lerp(Vec3(e[1]), v).lerp(Vec3(r[0]).lerp(Vec3(r[1]), v), u);
    const Onto at = k.flesh.onto({q.x * sd, q.y + 0.03, q.z});
    put({at.p, at.n, k.skinAt(at.p)}, 0.0042 * (0.7 + 0.5 * hash(i)), i);
  }
}

void parts(Kit& k) {
  const CetShape& s = shape(k.traits);
  const CetBuild& b = s.b;
  const bool boxed = k.opt("build") == "box";
  cetParts(k, s, {.iris = 0.84, .pupil = 0.55, .collar = b.arm[0] + (boxed ? 0.018 : 0.05), .girth = b.arm[0] - 0.13, .saddle = b.arm[0] - 0.05, .hat = boxed ? 0.36 : b.blow - 0.03, .plume = boxed ? 0.34 : 0.36, .tilt = boxed ? 0.5 : 0, .twin = !boxed});
  if (boxed) pegs(k, s, 11, 0.013, {.upper = false, .from = 0.95, .to = 0.3, .thick = 0.4, .lean = 0});
  else baleen(k, s);
  if (k.b("barnacles") > 0) barnacles(k, s, k.b("barnacles"));
}

SpeciesDef whale() {
  return {
    .id = "whale",
    .label = "Whale",
    .about = "The giants: slow, old, and heard across half an ocean.",
    .group = "water",
    .plan = "swimmer",
    .scale = 14,
    .sliders = {
      {"long", {"Length", 0.85, 1.2}},
      {"bulk", {"Bulk", 0.78, 1.3}},
      {"head", {"Head", 0.85, 1.25}},
      {"eyes", {"Eyes", 0.7, 2}},
      {"flippers", {"Flippers", 0.6, 1.35}},
      {"fin", {"Back fin", 0.5, 1.6}},
      {"flukes", {"Flukes", 0.7, 1.35}},
      {"barnacles", {"Barnacles", 0, 1, 0.4}},
      {"scars", {"Scars", 0, 1, 0}},
    },
    .options = {
      {"build", {"Build", mapped(BUILDS(), [](const auto& e) { return e.first; })}},
      {"fin", {"Back fin", {"hump", "hook", "sickle", "none"}}},
      {"flippers", {"Flippers", {"wing", "blade", "fan", "stub"}}},
      {"flukes", {"Flukes", {"wide", "wedge", "sickle"}}},
    },
    .patterns = {"cloak", "marbled", "wrinkled", "bearded", "banded", "stony"},
    .colors = {{"coat", "#3f4a55"}, {"dark", "#232b34"}, {"light", "#e9e8df"}, {"mark", "#7c8b97"}, {"eyes", "#3a2a1c"}, {"mouth", "#a7585f"}, {"gum", "#d59a97"}, {"baleen", "#c9b27a"}, {"barnacle", "#d8d2bd"}},
    .breeds = {
      {"humpback", {.label = "Humpback", .about = "Arms like wings, a chin full of pleats, and a song that takes half an hour."}},
      {"blue", {.label = "Blue whale", .about = "The biggest thing that has ever lived, and it eats what you can hardly see.", .size = 1.85, .body = {{"barnacles", 0}, {"scars", 0}, {"fin", 0.6}, {"flukes", 0.86}}, .options = {{"build", "long"}, {"fin", "hook"}, {"flippers", "blade"}}, .pattern = "marbled", .colors = {{"coat", "#6d93ad"}, {"dark", "#3f6480"}, {"light", "#c4d6da"}, {"mark", "#9dbccb"}, {"baleen", "#2f343c"}}, .manner = {.tempo = 0.72}}},
      {"sperm", {.label = "Sperm whale", .about = "A forehead with a whale behind it: dives a mile down and comes back with squid.", .size = 1.15, .body = {{"barnacles", 0}, {"scars", 0.7}}, .options = {{"build", "box"}, {"flippers", "stub"}, {"flukes", "wedge"}}, .pattern = "wrinkled", .colors = {{"coat", "#6a645f"}, {"dark", "#3e3a39"}, {"light", "#d9d3c6"}, {"mark", "#928a80"}, {"eyes", "#2b2018"}, {"mouth", "#e2d3c2"}}}},
      {"right", {.label = "Right whale", .about = "A tub with a bridge for a mouth, and white crusts it wears like a bonnet.", .size = 1.1, .body = {{"barnacles", 0}, {"scars", 0}}, .options = {{"build", "arch"}, {"fin", "none"}, {"flippers", "fan"}}, .pattern = "bearded", .colors = {{"coat", "#33373d"}, {"dark", "#1b1e23"}, {"light", "#e4dfd2"}, {"mark", "#5a6169"}, {"baleen", "#3b3a33"}}, .manner = {.tempo = 0.8}}},
      {"minke", {.label = "Minke", .about = "The little one with a sharp nose and white cuffs.", .size = 0.58, .body = {{"barnacles", 0}, {"scars", 0}, {"fin", 0.62}, {"flukes", 1.1}}, .options = {{"build", "dart"}, {"fin", "sickle"}, {"flippers", "blade"}, {"flukes", "sickle"}}, .pattern = "banded", .colors = {{"coat", "#4b5560"}, {"dark", "#2b323b"}, {"light", "#f0eee6"}, {"mark", "#8a97a2"}}, .manner = {.tempo = 1.05}}},
      {"grey", {.label = "Grey whale", .about = "Mottled as a harbour wall, and as much lives on it.", .size = 0.95, .body = {{"barnacles", 1}, {"scars", 0.4}, {"flippers", 0.85}}, .options = {{"build", "knuckle"}, {"fin", "none"}, {"flippers", "fan"}}, .pattern = "stony", .colors = {{"coat", "#7d8488"}, {"dark", "#4c5358"}, {"light", "#d6d5cb"}, {"mark", "#b3b6b2"}, {"baleen", "#e0cf9c"}}}},
      {"calf", {.label = "Humpback calf", .about = "Four metres of curiosity, and it never leaves its mother's side.", .size = 0.4, .body = {{"long", 0.86}, {"bulk", 1.06}, {"head", 1.14}, {"eyes", 1.75}, {"flippers", 0.86}, {"flukes", 0.86}, {"barnacles", 0}, {"scars", 0}, {"fin", 0.8}}, .colors = {{"coat", "#5f6d79"}, {"dark", "#3f4b56"}, {"light", "#efede5"}, {"mark", "#93a1ab"}}, .manner = {.tempo = 1.25}}},
      {"white", {.label = "White bull", .about = "Every scar on it is somebody's story, and it remembers all of them.", .size = 1.35, .body = {{"barnacles", 0.35}, {"scars", 1}, {"bulk", 1.06}, {"head", 1.05}}, .options = {{"build", "box"}, {"flippers", "stub"}, {"flukes", "wedge"}}, .pattern = "wrinkled", .colors = {{"coat", "#e4dfd2"}, {"dark", "#aaa395"}, {"light", "#faf6ea"}, {"mark", "#c4bcab"}, {"eyes", "#8c2a1c"}, {"mouth", "#c98f86"}}, .manner = {.tempo = 0.85}}},
    },
    .skeleton = skeleton,
    .jawOpen = OPEN,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = {{"spray", {"glow", "#eef8fb"}}, {"baleen", {"leather", "baleen"}}, {"barnacle", {"plastic", "barnacle"}}},
    .fine = [](double, double, double z, Kit& k) { return z > k.skel.where("Head").z ? 1.6 : 1.0; },
    .manner = {.tempo = 0.82},
    .clips = clips(),
    .wear = listOf<WearDef>(wardrobe(), swimwear("whale", {"fish-lamp", "fish-bow"})),
    .bare = {"feet"},
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_whale() {
  bring_animals_clips_swimmer();
  animals::registerSpecies(animals::whale());
}
}  // namespace fx
