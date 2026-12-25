#include "../clips/bird.h"
#include "../kit.h"
#include "../tallbirds.h"

namespace fx { void bring_animals_species_flamingo(); }

namespace fx::animals {

using namespace birds;
using namespace bird_clips;
using namespace tallbirds;

namespace {

using A = ClipContext;
using tallbirds::Build;

// (a wing that ends in a point, one that ends in fingers, and one between the two)
const BirdWays::Open POINTED{.arm = -16, .fore = 24, .hand = -12, .quills = {-98, -94, -82, -52, -18}};
const BirdWays::Open FINGERS{.arm = -16, .fore = 22, .hand = -4, .quills = {-98, -94, -80, -36, 10}};
const BirdWays::Open SAIL{.arm = -16, .fore = 22, .hand = -8, .quills = {-98, -94, -82, -44, 0}};
BirdWays wade(double bob = 0.55, double waddle = 0.7, double neck = 1, const BirdWays::Open& open = POINTED, const BirdWays::Beat& beat = {.up = 54, .down = 40, .fold = 0.6, .rate = 2.6}, double fan = 20) {
  return {.bob = bob, .waddle = waddle, .legs = "behind", .neck = neck, .open = open, .beat = beat, .fan = fan};
}
Rec<Build> builds() {
  return {
    // a small body between two things that are far too long for it
    {"flamingo", {
      .joints = {
        .body = {0.755, -0.03}, .hips = {0.745, -0.13}, .chest = {0.775, 0.07},
        .neck = {{0.805, 0.138}, {0.832, 0.228}, {0.895, 0.292}, {0.975, 0.292}, {1.045, 0.238}, {1.112, 0.18}, {1.19, 0.163}, {1.26, 0.196}}, .head = {1.297, 0.25},
        .jaw = {1.285, 0.287}, .beak = {1.135, 0.402}, .eye = {0.0265, 1.313, 0.284},
        .tail = {{0.72, -0.25}, {0.68, -0.36}},
        .leg = {.x = 0.05, .foot = 0.055, .hip = {0.68, -0.03}, .knee = {0.59, 0.045}, .hock = {0.345, -0.032}, .ball = {0.02, 0.0}},
        .toes = {{"In", {0.104, -22}}, {"Mid", {0.124, 2}}, {"Out", {0.11, 38}}, {"Back", {0.022, 172}}},
        .wing = {.x = {0.081, 0.081, 0.081, 0.081}, .shoulder = {0.815, 0.085}, .elbow = {0.79, -0.125}, .wrist = {0.725, 0.07}, .tip = {0.725, -0.115}, .lie = V5{-88, -84, -82, -85, -90}},
      },
      .ways = wade(),
      .trunk = {{0.215, 0.02, 0.05, 0.048, 0.052}, {0.14, 0.008, 0.088, 0.082, 0.092}, {0.01, 0, 0.112, 0.088, 0.112}, {-0.12, 0.008, 0.098, 0.074, 0.096}, {-0.215, 0.02, 0.058, 0.045, 0.056}}, .stern = {0.036, 0.028},
      .neck = {0.064, 0.039, 0.03, 0.0265, 0.0245, 0.0235, 0.023, 0.0235, 0.024, 0.0215}, .skull = {0.01, 0.026, 0.03, 0.034, 0.046, 8}, .cheek = {-0.004, 0.052, 0.0235, 0.026, 0.03, 24},
      .head = 1.36, .eye = 0.0112, .thigh = {0.043, 0.052}, .drum = V2{0.016, 0.019}, .bare = 0.4, .shank = 0.0112, .toe = 0.0088, .knob = 1.75, .wing = {0.17, 0.195, 0.2, 0.235, 0.22}, .wide = 0.028, .tail = 0.13,
    }},
    // the neck folded with a kink in it, that lets go like a spring
    {"heron", {
      .joints = {
        .body = {0.68, -0.03}, .hips = {0.655, -0.13}, .chest = {0.715, 0.065},
        .neck = {{0.755, 0.125}, {0.79, 0.2}, {0.85, 0.242}, {0.92, 0.222}, {0.975, 0.17}, {1.035, 0.135}, {1.1, 0.14}}, .head = {1.145, 0.175}, .jaw = {1.14, 0.222},
        .beak = {1.118, 0.432}, .eye = {0.0235, 1.158, 0.222},
        .tail = {{0.615, -0.25}, {0.57, -0.36}},
        .leg = {.x = 0.052, .foot = 0.058, .hip = {0.6, -0.03}, .knee = {0.52, 0.045}, .hock = {0.305, -0.028}, .ball = {0.02, 0.0}},
        .toes = {{"In", {0.094, -24}}, {"Mid", {0.12, 2}}, {"Out", {0.1, 38}}, {"Back", {0.078, 174}}},
        .wing = {.x = {0.083, 0.083, 0.083, 0.083}, .shoulder = {0.76, 0.08}, .elbow = {0.7, -0.125}, .wrist = {0.675, 0.075}, .tip = {0.635, -0.11}, .lie = V5{-78, -75, -72, -74, -78}},
      },
      .ways = wade(0.4, 0.7, 0),
      .trunk = {{0.215, 0.02, 0.045, 0.05, 0.056}, {0.14, 0.005, 0.082, 0.08, 0.094}, {0.01, -0.002, 0.1, 0.082, 0.108}, {-0.12, 0.004, 0.09, 0.07, 0.094}, {-0.215, 0.015, 0.055, 0.045, 0.058}}, .stern = {0.036, 0.028},
      .neck = {0.064, 0.045, 0.037, 0.031, 0.0275, 0.0255, 0.0245, 0.025, 0.023}, .skull = {0.004, 0.028, 0.0265, 0.0265, 0.052, 6}, .cheek = {-0.004, 0.06, 0.021, 0.021, 0.03, 4},
      .head = 1.32, .eye = 0.0112, .thigh = {0.043, 0.054}, .drum = V2{0.017, 0.02}, .bare = 0.5, .shank = 0.0118, .toe = 0.0088, .knob = 1.35, .wing = {0.21, 0.245, 0.25, 0.29, 0.26}, .wide = 0.032, .tail = 0.14,
    }},
    // upright and broad-breasted, all its bill ahead of it
    {"stork", {
      .joints = {
        .body = {0.68, -0.03}, .hips = {0.65, -0.13}, .chest = {0.72, 0.065},
        .neck = {{0.78, 0.125}, {0.845, 0.17}, {0.915, 0.182}, {0.985, 0.168}, {1.045, 0.155}}, .head = {1.095, 0.172}, .jaw = {1.088, 0.222}, .beak = {1.035, 0.47},
        .eye = {0.026, 1.108, 0.222},
        .tail = {{0.605, -0.25}, {0.55, -0.36}},
        .leg = {.x = 0.056, .foot = 0.062, .hip = {0.59, -0.03}, .knee = {0.505, 0.05}, .hock = {0.3, -0.028}, .ball = {0.022, 0.0}},
        .toes = {{"In", {0.075, -32}}, {"Mid", {0.095, 0}}, {"Out", {0.078, 32}}, {"Back", {0.04, 174}}},
        .wing = {.x = {0.092, 0.092, 0.092, 0.092}, .shoulder = {0.775, 0.08}, .elbow = {0.71, -0.13}, .wrist = {0.68, 0.08}, .tip = {0.63, -0.115}, .lie = V5{-76, -72, -69, -72, -76}},
      },
      .ways = wade(0.3, 0.9, 1, FINGERS),
      .trunk = {{0.225, 0.02, 0.056, 0.056, 0.066}, {0.145, 0.004, 0.096, 0.09, 0.11}, {0.01, -0.004, 0.114, 0.09, 0.124}, {-0.12, 0.004, 0.1, 0.076, 0.104}, {-0.215, 0.015, 0.06, 0.048, 0.062}}, .stern = {0.038, 0.03},
      .neck = {0.078, 0.055, 0.042, 0.036, 0.034, 0.034, 0.029}, .skull = {0.008, 0.026, 0.033, 0.033, 0.05, 4}, .cheek = {-0.002, 0.06, 0.026, 0.026, 0.032, 6},
      .head = 1.32, .eye = 0.0096, .thigh = {0.052, 0.064}, .drum = V2{0.02, 0.023}, .bare = 0.5, .shank = 0.0128, .toe = 0.0098, .knob = 1.4, .wing = {0.23, 0.265, 0.27, 0.32, 0.3}, .wide = 0.034, .tail = 0.15,
    }},
    // the tallest and the straightest, with a bustle behind
    {"crane", {
      .joints = {
        .body = {0.755, -0.03}, .hips = {0.73, -0.13}, .chest = {0.79, 0.065},
        .neck = {{0.85, 0.125}, {0.915, 0.165}, {0.985, 0.182}, {1.06, 0.178}, {1.135, 0.165}, {1.205, 0.162}}, .head = {1.255, 0.185}, .jaw = {1.25, 0.232},
        .beak = {1.225, 0.385}, .eye = {0.0245, 1.27, 0.23},
        .tail = {{0.69, -0.245}, {0.64, -0.345}},
        .leg = {.x = 0.052, .foot = 0.058, .hip = {0.67, -0.03}, .knee = {0.58, 0.05}, .hock = {0.345, -0.03}, .ball = {0.022, 0.0}},
        .toes = {{"In", {0.078, -32}}, {"Mid", {0.1, 0}}, {"Out", {0.082, 32}}, {"Back", {0.026, 174}}},
        .wing = {.x = {0.085, 0.085, 0.085, 0.085}, .shoulder = {0.845, 0.08}, .elbow = {0.785, -0.13}, .wrist = {0.755, 0.08}, .tip = {0.715, -0.115}, .lie = V5{-76, -72, -70, -72, -76}},
      },
      .ways = wade(0.4, 0.7, 1, FINGERS),
      .trunk = {{0.22, 0.02, 0.05, 0.052, 0.058}, {0.14, 0.005, 0.088, 0.084, 0.098}, {0.01, 0, 0.106, 0.086, 0.114}, {-0.12, 0.006, 0.096, 0.074, 0.098}, {-0.215, 0.015, 0.058, 0.046, 0.06}}, .stern = {0.036, 0.028},
      .neck = {0.07, 0.048, 0.036, 0.03, 0.0275, 0.0265, 0.0265, 0.025}, .skull = {0.008, 0.026, 0.0295, 0.0305, 0.046, 4}, .cheek = {-0.002, 0.056, 0.0235, 0.0235, 0.028, 4},
      .head = 1.3, .eye = 0.009, .thigh = {0.047, 0.058}, .drum = V2{0.018, 0.021}, .bare = 0.5, .shank = 0.0118, .toe = 0.0092, .knob = 1.45, .wing = {0.21, 0.24, 0.25, 0.3, 0.28}, .wide = 0.033, .tail = 0.13,
    }},
    // a bow of a bill on a middling bird
    {"ibis", {
      .joints = {
        .body = {0.53, -0.03}, .hips = {0.505, -0.135}, .chest = {0.56, 0.07},
        .neck = {{0.605, 0.135}, {0.655, 0.188}, {0.715, 0.205}, {0.775, 0.188}, {0.83, 0.172}}, .head = {0.875, 0.188}, .jaw = {0.868, 0.24}, .beak = {0.688, 0.452},
        .eye = {0.0265, 0.888, 0.236},
        .tail = {{0.475, -0.255}, {0.435, -0.36}},
        .leg = {.x = 0.056, .foot = 0.062, .hip = {0.455, -0.03}, .knee = {0.385, 0.045}, .hock = {0.218, -0.026}, .ball = {0.021, 0.0}},
        .toes = {{"In", {0.085, -28}}, {"Mid", {0.105, 0}}, {"Out", {0.088, 34}}, {"Back", {0.05, 174}}},
        .wing = {.x = {0.087, 0.087, 0.087, 0.087}, .shoulder = {0.605, 0.085}, .elbow = {0.56, -0.125}, .wrist = {0.52, 0.08}, .tip = {0.49, -0.11}, .lie = V5{-80, -77, -74, -76, -80}},
      },
      .ways = wade(0.7, 1),
      .trunk = {{0.225, 0.02, 0.052, 0.052, 0.058}, {0.145, 0.005, 0.092, 0.084, 0.1}, {0.01, 0, 0.112, 0.088, 0.116}, {-0.12, 0.006, 0.1, 0.074, 0.1}, {-0.215, 0.018, 0.06, 0.048, 0.06}}, .stern = {0.038, 0.03},
      .neck = {0.068, 0.046, 0.0355, 0.031, 0.03, 0.03, 0.027}, .skull = {0.008, 0.028, 0.0315, 0.032, 0.05, 4}, .cheek = {-0.004, 0.06, 0.025, 0.025, 0.03, 14},
      .head = 1.26, .eye = 0.0098, .thigh = {0.052, 0.062}, .drum = V2{0.02, 0.023}, .bare = 0.6, .shank = 0.013, .toe = 0.0098, .knob = 1.3, .wing = {0.19, 0.22, 0.225, 0.26, 0.24}, .wide = 0.031, .tail = 0.14,
    }},
    // a boat with a bucket
    {"pelican", {
      .joints = {
        .body = {0.395, -0.05}, .hips = {0.375, -0.17}, .chest = {0.425, 0.075},
        .neck = {{0.495, 0.16}, {0.565, 0.215}, {0.64, 0.222}, {0.715, 0.186}, {0.785, 0.15}, {0.85, 0.148}}, .head = {0.9, 0.178}, .jaw = {0.888, 0.232}, .beak = {0.665, 0.598},
        .eye = {0.0315, 0.913, 0.23},
        .tail = {{0.35, -0.32}, {0.33, -0.44}},
        .leg = {.x = 0.08, .foot = 0.09, .hip = {0.31, -0.06}, .knee = {0.245, 0.02}, .hock = {0.135, -0.055}, .ball = {0.024, 0.0}},
        .toes = {{"In", {0.12, -34}}, {"Mid", {0.142, 0}}, {"Out", {0.128, 33}}, {"Back", {0.05, 160}}},
        .wing = {.x = {0.112, 0.112, 0.112, 0.112}, .shoulder = {0.51, 0.1}, .elbow = {0.475, -0.155}, .wrist = {0.41, 0.085}, .tip = {0.405, -0.135}, .lie = V5{-88, -85, -82, -85, -90}},
      },
      .ways = wade(0.1, 3, 0, SAIL, {.up = 50, .down = 38, .fold = 0.6, .rate = 1.9}, 24),
      .trunk = {{0.255, 0.03, 0.074, 0.07, 0.076}, {0.17, 0.008, 0.13, 0.11, 0.126}, {0.02, -0.005, 0.158, 0.114, 0.142}, {-0.14, 0.004, 0.142, 0.096, 0.122}, {-0.255, 0.02, 0.09, 0.064, 0.082}}, .stern = {0.05, 0.038},
      .neck = {0.092, 0.064, 0.052, 0.045, 0.041, 0.04, 0.041, 0.034}, .skull = {0.006, 0.03, 0.036, 0.036, 0.058, 8}, .cheek = {-0.006, 0.068, 0.031, 0.029, 0.036, 26},
      .head = 1.18, .eye = 0.0098, .thigh = {0.06, 0.07}, .shank = 0.0205, .toe = 0.0138, .wing = {0.24, 0.275, 0.28, 0.33, 0.31}, .wide = 0.036, .tail = 0.14,
    }},
    // a statue with a wooden shoe for a face
    {"shoebill", {
      .joints = {
        .body = {0.63, -0.03}, .hips = {0.585, -0.125}, .chest = {0.685, 0.06},
        .neck = {{0.755, 0.105}, {0.81, 0.14}, {0.86, 0.152}}, .head = {0.905, 0.155}, .jaw = {0.888, 0.225}, .beak = {0.775, 0.43}, .eye = {0.044, 0.932, 0.212},
        .tail = {{0.53, -0.24}, {0.46, -0.34}},
        .leg = {.x = 0.066, .foot = 0.074, .hip = {0.54, -0.03}, .knee = {0.46, 0.055}, .hock = {0.265, -0.028}, .ball = {0.024, 0.0}},
        .toes = {{"In", {0.115, -32}}, {"Mid", {0.145, 0}}, {"Out", {0.12, 32}}, {"Back", {0.095, 174}}},
        .wing = {.x = {0.096, 0.096, 0.096, 0.096}, .shoulder = {0.735, 0.08}, .elbow = {0.645, -0.13}, .wrist = {0.64, 0.09}, .tip = {0.555, -0.1}, .lie = V5{-68, -64, -61, -64, -68}},
      },
      .ways = wade(0.2, 1, 0, FINGERS, {.up = 50, .down = 40, .fold = 0.6, .rate = 1.9}),
      .trunk = {{0.22, 0.02, 0.068, 0.066, 0.074}, {0.14, 0.002, 0.108, 0.1, 0.118}, {0, -0.006, 0.124, 0.096, 0.13}, {-0.13, 0.004, 0.106, 0.078, 0.108}, {-0.215, 0.015, 0.064, 0.05, 0.064}}, .stern = {0.04, 0.032},
      .neck = {0.092, 0.07, 0.06, 0.056, 0.044}, .skull = {0.022, 0.032, 0.054, 0.05, 0.068, 4}, .cheek = {-0.004, 0.066, 0.05, 0.04, 0.046, 16},
      .head = 1.2, .eye = 0.0142, .thigh = {0.058, 0.07}, .drum = V2{0.026, 0.029}, .bare = 0.7, .shank = 0.0165, .toe = 0.0118, .knob = 1.3, .wing = {0.24, 0.28, 0.285, 0.33, 0.31}, .wide = 0.036, .tail = 0.15,
    }},
    // a ball of grey wool that has been promised to be pink
    {"chick", {
      .joints = {
        .body = {0.45, -0.02}, .hips = {0.44, -0.11}, .chest = {0.47, 0.065},
        .neck = {{0.545, 0.1}, {0.595, 0.14}, {0.65, 0.142}, {0.7, 0.122}}, .head = {0.745, 0.125}, .jaw = {0.728, 0.21}, .beak = {0.638, 0.318}, .eye = {0.0605, 0.79, 0.205},
        .tail = {{0.45, -0.22}, {0.47, -0.3}},
        .leg = {.x = 0.07, .foot = 0.08, .hip = {0.37, -0.03}, .knee = {0.31, 0.04}, .hock = {0.18, -0.03}, .ball = {0.024, 0.0}},
        .toes = {{"In", {0.105, -31}}, {"Mid", {0.122, 0}}, {"Out", {0.11, 31}}, {"Back", {0.026, 172}}},
        .wing = {.x = {0.118, 0.118, 0.118, 0.118}, .shoulder = {0.53, 0.06}, .elbow = {0.5, -0.07}, .wrist = {0.45, 0.045}, .tip = {0.435, -0.04}, .lie = V5{-86, -82, -78, -76, -74}},
      },
      .ways = wade(0.4, 1.8),
      .trunk = {{0.2, 0.02, 0.08, 0.075, 0.085}, {0.11, 0, 0.14, 0.125, 0.14}, {-0.02, 0, 0.158, 0.13, 0.15}, {-0.14, 0.012, 0.118, 0.1, 0.115}, {-0.2, 0.03, 0.07, 0.06, 0.07}}, .stern = {0.05, 0.042},
      .neck = {0.098, 0.07, 0.058, 0.054, 0.056, 0.05}, .skull = {0.05, 0.05, 0.082, 0.08, 0.09, 0}, .cheek = {0.015, 0.082, 0.06, 0.046, 0.055, 12},
      .head = 1.02, .eye = 0.021, .thigh = {0.056, 0.062}, .drum = V2{0.026, 0.028}, .bare = 0.8, .shank = 0.0205, .toe = 0.0145, .knob = 1.5, .wing = {0.07, 0.085, 0.09, 0.09, 0.065}, .wide = 0.02, .tail = 0.06,
    }},
  };
}
const Family& kin() { static const Family all(builds()); return all; }
bool young(const Rec<Str>& o) { return o["build"] == "chick"; }

// ---- the bill ----------------------------------------------------------------------------------------------------------------------------------
struct Bill : BillLine {
  /** Where the colour of its end begins. */
  double tip = 1;
};
/** A round end: 1 up to `from`, 0 `over` further on. */
double end(double f, double from, double over, double e) { return sqrt(max(0, 1 - pow(clamp((f - from) / over, 0, 1), e))); }
Bill makeBill(const Traits& t) {
  const BirdJoints& j = kin().jointsOf(t);
  const double hs = kin().headOf(t);
  const Build& B = kin().buildOf(t);
  const Str& kind = t.options["bill"];
  const auto [ty, tz] = j.beak;
  const V3 c{0, j.head[0] + (B.cheek[0] - 0.006) * hs, j.head[1] + (B.cheek[1] - 0.012) * hs};
  const double dy = ty - c[1], dz = tz - c[2];
  // (`side` over 0: over the straight line from its root to its tip)
  const auto to = [&](double f, double side = 0) { return V3{0, c[1] + dy * f + dz * side, c[2] + dz * f - dy * side}; };
  Bill b;
  if (kind == "bent") {
    b.line = {c, to(0.25, 0.14), to(0.46, 0.262), to(0.6, 0.268), to(0.8, 0.15), to(1)};
    b.wide = [=](double f) { return hs * lerp(0.0225, 0.016, f) * end(f, 0.78, 0.22, 2.4); };
    b.high = [=](double f) { return hs * (lerp(0.022, 0.0145, smoothstep(0, 0.5, f)) - 0.004 * smoothstep(0.7, 1, f)) * end(f, 0.86, 0.14, 2.4); };
    b.low = [=](double f) { return hs * (0.012 + 0.021 * pow(sin(PI * clamp((f - 0.06) / 0.82, 0, 1)), 0.8)) * end(f, 0.8, 0.2, 2); };
    b.slim = 1, b.ridge = 0.8, b.keel = 0.75, b.nostril = V3{0.27, 0.7, 0.02 * hs}, b.tip = 0.6, b.cuts = {0.6};
  } else if (kind == "curved") {
    b.line = {c, to(0.2, 0.065), to(0.42, 0.112), to(0.62, 0.108), to(0.82, 0.062), to(1)};
    b.wide = taper(0.0205 * hs, 0.0058 * hs, 0.94, 0.75), b.high = taper(0.0195 * hs, 0.0055 * hs, 0.94, 0.75), b.low = taper(0.0125 * hs, 0.0045 * hs, 0.94, 0.7);
    b.nostril = V3{0.2, 0.7, 0.02 * hs};
  } else if (kind == "spoon") {
    b.line = {c, to(0.35, 0.015), to(0.7, 0.012), to(1, 0)};
    b.wide = [=](double f) { return hs * (lerp(0.021, 0.0135, smoothstep(0, 0.45, f)) + 0.024 * smoothstep(0.6, 0.86, f)) * end(f, 0.84, 0.16, 2.2); };
    b.high = [=](double f) { return hs * lerp(0.017, 0.004, smoothstep(0, 0.6, f)) * (1 - smoothstep(0.96, 1, f) * 0.7); };
    b.low = [=](double f) { return hs * lerp(0.011, 0.0035, smoothstep(0, 0.6, f)) * (1 - smoothstep(0.96, 1, f) * 0.7); };
    b.slim = 0.96, b.ridge = 0.8, b.nostril = V3{0.14, 0.75, 0.018 * hs}, b.tip = 0.86, b.cuts = {0.86};
  } else if (kind == "pouch") {
    b.line = {c, to(0.3, 0.008), to(0.65, 0.008), to(0.92, 0), to(1, -0.03)};
    b.wide = [=](double f) { return hs * lerp(0.031, 0.0205, smoothstep(0, 0.35, f)) * end(f, 0.9, 0.1, 2.2); };
    b.high = [=](double f) { return hs * lerp(0.03, 0.011, smoothstep(0, 0.3, f)) * end(f, 0.93, 0.07, 2.2); };
    b.low = [=](double f) { return hs * (0.018 + 0.062 * pow(sin(PI * pow(clamp(f * 1.02, 0, 1), 0.62)), 1.2)) * end(f, 0.88, 0.12, 2); };
    b.slim = 0.96, b.ridge = 0.7, b.keel = 0.62, b.nostril = V3{0.2, 0.7, 0.02 * hs}, b.tip = 0.95, b.cuts = {0.95}, b.rows = 26;
  } else if (kind == "shoe") {
    b.line = {c, to(0.2, 0.045), to(0.42, 0.058), to(0.66, 0.05), to(0.86, 0.025), to(0.97, -0.03), to(1.02, -0.11)};
    b.wide = [=](double f) { return hs * (0.046 + 0.014 * sin(PI * clamp(f * 1.15, 0, 1))) * end(f, 0.72, 0.28, 2.1); };
    b.high = [=](double f) { return hs * (0.052 - 0.014 * smoothstep(0, 0.45, f) + 0.008 * smoothstep(0.6, 0.85, f)) * end(f, 0.84, 0.16, 2.2); };
    b.low = [=](double f) { return hs * (0.027 + 0.012 * sin(PI * f)) * end(f, 0.74, 0.26, 2.2); };
    b.lower = 0.88, b.slim = 0.96, b.ridge = 0.8, b.keel = 0.7, b.nostril = V3{0.24, 0.78, 0.03 * hs}, b.tip = 0.84, b.cuts = {0.84}, b.rows = 26;
  } else {
    const Str& build = t.options["build"];
    const double g = build == "crane" ? 0.86 : build == "chick" ? 1.75 : 1;
    b.line = {c, to(0.35, 0.004), to(0.7, 0.002), to(1)};
    b.wide = taper(0.0195 * hs * g, 0.0035 * hs, 0.96, 0.85), b.high = taper(0.0205 * hs * g, 0.0032 * hs, 0.96, 0.85), b.low = taper(0.0145 * hs * g, 0.003 * hs, 0.96, 0.7);
    b.nostril = V3{0.21, 0.45, 0.017 * hs}, b.tip = 0.72, b.cuts = {0.72};
  }
  return b;
}
const Bill& billOf(const Traits& t) { return t.kept.get<Bill>([&] { return makeBill(t); }); }
/** Where something hangs on it. */
double middleOf(const Str& bill) { return bill == "bent" ? 0.42 : bill == "pouch" ? 0.5 : 0.6; }

// ---- what it does its own way -------------------------------------------------------------------------------------------------------------------
/** One leg folded away under it, `k` of the way, all its weight on the other: how anybody stands here who stands for long. */
void oneLeg(APose& p, const A& a, double k, char side = 'R') {
  over(p, a, (side == 'R' ? 1 : -1) * smoothstep(0, 0.45, k));
  dangling(p, Str(1, side), smoothstep(0.35, 1, k), {66, -44, 98, 62}, -4);
  toes(p, {.grip = 26 * k, .shut = 0.75 * smoothstep(0.3, 0.8, k)}, side);
}
/** The bill of a stork: opened and shut so fast that it is a drum. */
void drum(APose& p, double t, double k, double hz = 7) { p.jaw((7 + 7 * wave(t * hz)) * k); }
/** The leap of a crane at `t` = 0, `T` seconds in the air, wings open and legs hanging: as high as the time allows. */
double leap(APose& p, const A& a, double t, double T, double side) {
  const double v = clamp(t / T, 0, 1), air = 4 * v * (1 - v), h = min(0.62, (9.81 * T * T) / 8 / max(0.2, a.leg)), crouch = hold(t, -0.42, -0.14, -0.08, 0.02) + 0.9 * hold(t, T - 0.02, T + 0.12, T + 0.18, T + 0.5);
  p.y += h * air - 0.24 * crouch;
  p.up += 12 * hold(t, -0.05, 0.1, T * 0.7, T) - 10 * crouch;
  const double k = hold(t, 0.03, 0.14, T - 0.16, T - 0.02);
  p.leg("*", {.up = h * air});
  dangling(p, side > 0 ? "L" : "R", k, {46, -18, 34, 30}, 5);
  dangling(p, side > 0 ? "R" : "L", k, {18, -46, -22, -10}, 5);
  toes(p, {.grip = 16 * k, .shut = 0.4 * k});
  return hold(t, -0.2, 0.06, T, T + 0.35);
}
/** How the bill lies when it sleeps: the bent one goes into the feathers, a long one lies on them. */
Nest nest(const Rec<Str>& o) {
  const Str& bill = o["bill"];
  if (bill == "bent") return {.up = -30, .high = 0.075, .back = 0.12};
  if (bill == "shoe") return {.up = -14, .high = 0.13, .back = 0.06};
  if (bill == "pouch") return {.up = -3, .high = 0.135, .back = 0.02};
  if (bill == "curved") return {.up = -8, .high = 0.09, .back = 0.03};
  return {.up = -13, .high = 0.085, .back = 0.06};
}
OwnClips own() {
  return {
    {"StandOnOneLeg", clip("Stand on one leg", "tricks", 8, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // (up on one leg already as it begins, so that it goes on for as long as anybody likes)
      oneLeg(p, a, 1);
      p.roll += 0.7 * wave(u * 2);
      p.x += 0.006 * wave(u * 2 + 0.1);
      p.breathe(u * 3);
      toes(p, {.grip = 12 * hold(t, 5.1, 5.25, 5.3, 5.6)}, 'R');
      const double left = darts(t, {{0, 0}, {2.2, 22}, {3.5, 10}, {5.2, -18}, {6.9, 0}}, 0.24), doze = hold(t, 0.4, 1.6, 2, 2.2) + hold(t, 3.8, 4.9, 5, 5.2);
      neckTo(p, a.L, headOn(p, a, {.up = -0.13 - 0.05 * doze, .ahead = -0.05, .left = left * 0.002}, 0.8), {.up = level(a) - 6 * doze, .left = left, .tilt = 5 * wave(u)});
      p.tail({.left = 9 * ring(t - 5.5, 5, 0.5)});
      wings(p, a, {.raise = 5 * hold(t, 5.4, 5.55, 5.6, 5.9)});
      p.blink(max(doze * 0.9, blinks(t, 2.22, 5.22, 6.92)));
    })},
    {"Doze", clip("Sleep on one leg", "rest", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      oneLeg(p, a, 1);
      // (it sways, and never so far that it wakes)
      p.roll += 1.4 * wave(u);
      p.x += 0.012 * wave(u + 0.1);
      p.breathe(u * 2, 1.4);
      nestle(p, a, 1, nest(a.options));
      toes(p, {.grip = 14 * hold(t, 3.1, 3.2, 3.25, 3.6)}, 'R');
      wings(p, a, {.raise = 3 + 1.5 * wave(u * 2) + 3 * hold(t, 3.2, 3.35, 3.4, 3.7)});
      p.tail({.up = 1.5 * wave(u * 2)});
      p.blink(1 - 0.7 * hold(t, 4.6, 4.75, 5.2, 5.6));
    })},
    {"FilterFeed", clip("Filter the water", "eat", 4.8, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // treading on the spot to stir up the mud, the head upside down in it and swinging from side to side
      const double l = max(0, wave(u * 6 + 0)), r = max(0, wave(u * 6 + 0.5));
      p.x += 0.022 * wave(u * 6 - 0.22);
      beakTo(p, a.L, 1, 0.05 + 0.02 * wave(u * 6), 112, {.ahead = 0.9, .left = 0.13 * wave(u * 2), .look = 16 * wave(u * 2 + 0.2)});
      p.leg("L", {.up = 0.09 * l, .tip = 10 * l}).leg("R", {.up = 0.09 * r, .tip = 10 * r});
      p.jaw(5 + 4.5 * wave(t * 5));
      p.tail({.up = 8, .left = 9 * wave(u * 6 + 0.1)});
      p.blink(blinks(t, 1.1, 3.4));
    })},
    {"HeadFlag", clip("Flag with its head", "tricks", 2.4, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      p.up += 6;
      p.y += 0.02 * wave(u * 2);
      // (from one side to the other in jerks, as all of them do it together)
      const double q = u * 4, way = mod(floor(q), 2) ? -1 : 1, e = smoothstep(0, 0.42, q - floor(q)), left = 62 * way * (2 * e - 1) * (1 - 0.06 * wave(q));
      neckTo(p, a.L, headOn(p, a, {.up = 0.24 + 0.02 * sin(PI * e), .ahead = -0.05}), {.up = level(a) + 14, .left = left, .tilt = -left * 0.08});
      p.jaw(7 * hold(e, 0.2, 0.5, 0.7, 0.95));
      p.tail({.up = 10, .left = -left * 0.12});
      wings(p, a, {.raise = 5});
      over(p, a, 0.35 * wave(u));
      p.blink(blinks(e, 0.2));
    })},
    {"March", clip("March in step", "tricks", "march", true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      p.up += 8;
      Gait g = a.gaits["march"];
      g.nod = {};
      stride(p, g, u);
      tread(p);
      const double e = smoothstep(0, 0.3, mod(u * 2, 1)), way = mod(u, 1) < 0.5 ? 1 : -1, left = 38 * way * (2 * e - 1);
      neckTo(p, a.L, headOn(p, a, {.up = 0.22 + 0.015 * wave(u * 2), .ahead = -0.03 + 0.02 * wave(u * 2 + 0.2)}, 0.5), {.up = level(a) + 10, .left = left});
      p.tail({.up = 12 + 3 * wave(u * 2), .left = 7 * wave(u)});
      wings(p, a, {.raise = 4});
    })},
    {"WingSalute", clip("Salute with its wings", "tricks", 2.8, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.05, 0.5, 2.0, 2.6), w = hold(t, 0.42, 0.7, 1.72, 2.0);
      p.up += 9 * k;
      p.y += 0.03 * k;
      neckTo(p, a.L, headOn(p, a, {.up = 0.24 * k, .ahead = 0.05 * k}), {.up = level(a) + 13 * k});
      // open with a snap, held so that everybody has seen what is under them, and shut again
      wings(p, a, {.spread = w, .raise = 86 * w + 5 * ring(t - 0.7, 3.2, 0.5) * (t < 1.7 ? 1 : 0), .sweep = 4 * w, .bend = 7 * w + 5 * ring(t - 0.74, 3.2, 0.5), .pitch = -64 * w});
      p.tail({.up = 26 * k});
      fan(p, 22 * w);
      p.jaw(9 * hold(t, 0.6, 0.7, 0.9, 1.05) + 9 * hold(t, 1.2, 1.3, 1.5, 1.65));
      p.blink(blinks(t, 0.3, 2.1));
      if (t > 2.1) {
        const Wings s = settle(p, t - 2.1);
        wings(p, a, {.raise = s.raise});
      }
    }, {.into = "Idle"})},
    {"Dance", clip("Dance", "tricks", 5.2, true, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // a bow, a leap, a bow the other way, a leap
      const double half = mod(t, 2.6), side = t < 2.6 ? 1 : -1, bowed = hold(half, 0.02, 0.42, 0.66, 1.1), w = leap(p, a, half - 1.42, 0.52, side), up = hold(half, 1.0, 1.36, 2.0, 2.5);
      Wings b = beat(clamp((half - 1.3) * 2.6, 0, 1.999), {.up = 46, .down = 34, .fold = 0.5}, 0.9, 82);
      p.up -= 15 * bowed;
      over(p, a, -0.5 * side * bowed);
      p.left += 9 * side * bowed;
      neckTo(p, a.L, headOn(p, a, {.up = -0.62 * bowed + 0.2 * up, .ahead = 0.34 * bowed + 0.04 * up, .left = 0.2 * side * bowed}, 0.8), {.up = level(a) - 50 * bowed + 32 * up, .left = 14 * side * (bowed - 0.5 * up)});
      const double open = max(w, 0.72 * hold(half, 0.12, 0.5, 0.8, 1.2));
      b.spread = open;
      b.raise = lerp(62 + 14 * bowed, b.raise, smoothstep(1.15, 1.35, half) * (1 - smoothstep(2.0, 2.3, half))) * open;
      b.fold = b.fold * w;
      wings(p, a, b);
      fan(p, 26 * open);
      p.tail({.up = 12 * bowed + 6 * w});
      p.jaw(16 * hold(half, 1.5, 1.6, 1.75, 1.9));
      p.blink(blinks(t, 0.3, 2.9));
    })},
    {"Bow", clip("Bow", "tricks", 2.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.1, 0.8, 1.3, 2.1), w = hold(t, 0.2, 0.75, 1.35, 1.95);
      p.up -= 16 * k;
      p.y -= 0.07 * k;
      p.leg("R", {.ahead = -0.14 * k, .tip = 14 * k});
      neckTo(p, a.L, headOn(p, a, {.up = -0.72 * k + 0.1 * hold(t, 0, 0.15, 0.25, 0.6), .ahead = 0.42 * k}), {.up = level(a) - 58 * k});
      wings(p, a, {.spread = 0.55 * w, .raise = 58 * w, .pitch = 8 * w});
      fan(p, 20 * w);
      p.tail({.up = 14 * k});
      p.blink(max(0.8 * hold(t, 0.7, 0.9, 1.3, 1.5), blinks(t, 2.1)));
      if (t > 1.95) wings(p, a, {.raise = 6 * abs(ring(t - 1.95, 5, 0.6))});
    }, {.into = "Idle"})},
    {"StalkFish", clip("Stalk a fish", "eat", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.up -= 12;
      p.y -= 0.08;
      p.leg("L", {.ahead = 0.16}).leg("R", {.ahead = -0.12});
      // the body creeps on and draws back, the head stays where it is; one foot is lifted out of the water and thinks about it
      const double lift = hold(t, 1.6, 2.7, 3.8, 5.2);
      p.z += 0.05 * wave(u);
      p.leg("R", {.up = 0.24 * lift, .ahead = 0.05 * lift, .flat = 1 - lift, .curl = 34 * lift});
      toes(p, {.grip = 24 * lift, .shut = 0.8 * lift}, 'R');
      over(p, a, 0.9 * smoothstep(0.8, 1.6, t) * (1 - smoothstep(5.2, 5.9, t)));
      const double left = darts(t, {{0, 0}, {1.2, 8}, {3.1, -7}, {4.9, 0}}, 0.3), tilt = darts(t, {{0, 0}, {1.2, 14}, {3.1, -12}, {4.9, 0}}, 0.3), N = neckLength(p.skel);
      const Vec3& h = p.skel.where("Head");
      neckTo(p, a.L, {0.1 * N * (left / 8), h.y - 0.5 * N, h.z + 0.44 * N}, {.up = level(a) - 36, .left = left, .tilt = tilt});
      p.tail({.up = -6});
      p.breathe(u * 2, 0.4);
      p.blink(blinks(t, 1.22, 4.92));
    })},
    {"Spear", clip("Spear it", "eat", 2.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double cock = hold(t, 0.05, 0.5, 0.62, 0.72), hit = hold(t, 0.66, 0.84, 0.98, 1.4), gulp = hold(t, 1.25, 1.6, 2.1, 2.5), N = neckLength(p.skel);
      const Vec3& h = p.skel.where("Head");
      p.up -= 10 * cock;
      p.leg("L", {.ahead = 0.14 * hold(t, 0.1, 0.5, 1.2, 1.8)});
      if (cock > 0) neckTo(p, a.L, {0, h.y - 0.3 * N, h.z - 0.02 * N}, {.up = level(a) - 34}, cock);
      beakTo(p, a.L, hit, 0.0, 66, {.ahead = 0.85});
      // up with it, turned about, and down it goes head first
      if (gulp > 0) neckTo(p, a.L, headOn(p, a, {.up = 0.12, .ahead = -0.05}), {.up = 48}, gulp);
      p.jaw(20 * hold(t, 0.7, 0.78, 0.82, 0.9) + 7 * hold(t, 0.95, 1, 1.5, 1.6) + 15 * (hold(t, 1.56, 1.64, 1.68, 1.78) + hold(t, 1.82, 1.9, 1.94, 2.04)));
      p.neck({.up = -3 * ring(t - 2, 4, 0.5)});
      wings(p, a, {.spread = 0.2 * hold(t, 0.68, 0.84, 0.92, 1.3), .raise = 22 * hold(t, 0.68, 0.84, 0.92, 1.3)});
      p.tail({.up = 12 * hit});
      p.blink(max(hold(t, 0.72, 0.8, 0.95, 1.1), 0.7 * hold(t, 1.7, 1.8, 2.0, 2.2)));
    }, {.into = "Idle", .marks = {{"strike", 0.84}}})},
    // three honks, each of them a push of the neck
    {"Call", clip("Honk", "voice", 2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.05, 0.35, 1.5, 1.9), n = hold(t, 0.32, 0.42, 0.5, 0.62) + hold(t, 0.72, 0.82, 0.9, 1.0) + 1.15 * hold(t, 1.1, 1.2, 1.36, 1.5);
      p.up -= 5 * k;
      neckTo(p, a.L, headOn(p, a, {.up = -0.12 * k + 0.05 * n, .ahead = 0.24 * k + 0.12 * n}), {.up = level(a) + 16 * k + 7 * n});
      p.jaw(17 * n);
      p.tail({.up = 8 * k - 6 * n});
      wings(p, a, {.raise = 9 * n});
      p.blink(0.3 * n);
    }, {.into = "Idle", .marks = {{"call", 0.36}}})},
  };
}
/** The voices of the others, and what only they do. */
OwnClips calls() {
  return {
    {"Peep", clip("Peep", "voice", 1.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.05, 0.3, 1.2, 1.5);
      double n = 0;
      for (const double b : {0.3, 0.6, 0.9, 1.1}) n = n + hold(t, b, b + 0.06, b + 0.1, b + 0.18);
      neckTo(p, a.L, headOn(p, a, {.up = 0.24 * k + 0.05 * n, .ahead = 0.05 * k}), {.up = 24 * k + 6 * n});
      p.jaw(20 * n);
      wings(p, a, {.spread = 0.3 * k, .raise = (22 + 14 * wave(t * 5)) * k});
      p.y += 0.03 * n;
    }, {.into = "Idle", .marks = {{"call", 0.32}}})},
    {"Clatter", clip("Clatter with its bill", "voice", 3.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // the head thrown right over onto its back, drumming, and brought down in front still drumming
      const double back = hold(t, 0.35, 1.0, 1.7, 2.4), down = hold(t, 1.95, 2.45, 2.7, 3.35), on = hold(t, 0.4, 0.5, 2.75, 2.95), N = neckLength(p.skel);
      const Vec3& h = p.skel.where("Head");
      p.up += 8 * back - 5 * down;
      if (back > 0) neckTo(p, a.L, {0, h.y - 0.16 * N + 0.24 * N * sin(PI * back), h.z - 0.74 * N}, {.up = 146, .arch = -0.8}, back);
      if (down > 0) neckTo(p, a.L, headOn(p, a, {.up = -0.2, .ahead = 0.24}), {.up = level(a) - 34}, down * (1 - back));
      drum(p, t, on);
      wings(p, a, {.spread = 0.08 * back, .raise = 12 * back + 2 * on * wave(t * 7)});
      p.tail({.up = 12 * back - 4 * down});
      p.blink(0.55 * back);
    }, {.into = "Idle", .marks = {{"call", 0.45}}})},
    {"Trumpet", clip("Trumpet", "voice", 2.8, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.05, 0.55, 2.1, 2.7), n = hold(t, 0.55, 0.65, 0.9, 1.05) + hold(t, 1.15, 1.25, 1.38, 1.5) + hold(t, 1.6, 1.7, 1.95, 2.1);
      p.up += 12 * k;
      neckTo(p, a.L, headOn(p, a, {.up = 0.22 * k + 0.02 * n, .ahead = 0.02 * k}), {.up = 58 * k + 6 * n});
      p.jaw(24 * n);
      wings(p, a, {.spread = 0.1 * k, .raise = 15 * k + 6 * n});
      p.tail({.up = -5 * n});
      p.spine({.arch = -4 * n});
      p.blink(0.5 * n);
    }, {.into = "Idle", .marks = {{"call", 0.58}}})},
    {"Croak", clip("Croak", "voice", 1.7, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.05, 0.4, 1.0, 1.55), n = hold(t, 0.38, 0.46, 0.78, 1.0);
      p.up -= 9 * k;
      neckTo(p, a.L, headOn(p, a, {.up = -0.16 * k, .ahead = 0.42 * k + 0.08 * n}), {.up = level(a) + 6 * k});
      p.jaw(30 * n + 2.5 * n * wave(t * 13));
      p.turn("Crest", 30 * k, 0, 0);
      wings(p, a, {.raise = 7 * k});
      p.blink(0.35 * n);
    }, {.into = "Idle", .marks = {{"call", 0.42}}})},
    {"Scoop", clip("Scoop up its dinner", "eat", 4.2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // in with a bucket, out with a heavy one; the water let run, and what is left goes down
      const double dip = hold(t, 0.15, 0.7, 1.1, 1.7), press = hold(t, 1.7, 2.1, 2.5, 2.8), gulp = hold(t, 2.6, 3.05, 3.5, 4.05), N = neckLength(p.skel);
      const Vec3& h = p.skel.where("Head");
      beakTo(p, a.L, dip, -0.02, 34, {.ahead = 0.95});
      if (press > 0) neckTo(p, a.L, {0, h.y - 0.1 * N, h.z + 0.04 * N}, {.up = level(a) - 44}, press);
      if (gulp > 0) neckTo(p, a.L, headOn(p, a, {.up = 0.16, .ahead = 0}), {.up = 74}, gulp);
      p.jaw(30 * hold(t, 0.35, 0.65, 0.95, 1.25) + 5 * press * (1 + wave(t * 3)) + 9 * (hold(t, 3.05, 3.15, 3.2, 3.32) + hold(t, 3.36, 3.44, 3.48, 3.6)));
      p.tail({.up = 14 * dip, .left = 12 * ring(t - 3.6, 5, 0.6)});
      wings(p, a, {.raise = 16 * dip});
      p.blink(max(hold(t, 0.5, 0.62, 1.1, 1.3), 0.6 * gulp));
    }, {.into = "Idle", .marks = {{"dip", 0.6}}})},
  };
}
// (a bundle on a bill hangs straight down)
OwnClips clips() {
  OwnClips all = folded(0.075, 12, 0.3, nest);
  all.take(alive(own()));
  all["Perch"] = std::nullopt;
  return hung(all, {"Load"});
}
const AnimalClip& voice(std::string_view name) {
  static const OwnClips all = [] {
    OwnClips v = alive(calls());
    v["Perch"] = BIRD()["Perch"];
    for (auto& [n, c] : v) c = c->with({.fn = [fn = c->fn](APose& p, double t, double u, const A& a) { fn(p, t, u, a); plumb(p, a, {"Load"}); }});
    return v;
  }();
  return *all.at(name);
}

// ---- its colours -------------------------------------------------------------------------------------------------------------------------------
/** The head and the neck, in short velvet, and what is under the feathers. */
void paintSkin(Spot& p, const RGBs& c, const Traits& t) {
  const Str &pat = t.pattern, &build = t.options["build"];
  const bool neck = p.part == "neck", head = p.part == "head" || p.on == "lid";
  const auto [x, y, z, ey, ez] = kin().onHead(p, t);
  p.set(p.part == "trunk" ? (p.s < 0.3 ? c["breast"] : c["coat"]) : p.part == "thigh" ? c["coat"] : neck ? c["neck"] : c["head"]);
  if (!neck && !head) return void(p.tone(0.92));
  if (pat == "flushed") p.mix(c["cover"], 0.38 * edge(noise(p.x * 1.4, p.y * 0.6, p.z * 1.4, 0.075, 2), 0.6, 0.12));
  if (pat == "striped") {
    // two rows of dashes down a white throat, a black brow that runs out into the plumes
    if (neck) {
      const double f = p.along / 0.03, d = abs(f - floor(f) - 0.5);
      p.mix(c["light"], edge(p.nz, 0.35, 0.12));
      if (p.nz > 0.3) p.mix(c["dark"], 0.9 * (1 - edge(abs(abs(p.x) - 0.009), 0.0045, 0.003)) * (1 - edge(d, 0.33, 0.06)) * (p.s < 0.92 ? 1 : 0));
    }
    if (head) p.set(c["light"]).mix(c["dark"], edge(ey, 0.004 + max(0, ez) * 0.3, 0.004) * edge(x, 0.009, 0.003) * edge(-ez, -0.022, 0.006));
  } else if (pat == "hooded") {
    if (neck) p.mix(c["breast"], 1 - edge(p.s, 0.24 + 0.014 * sin(p.round * 0.09), 0.012));
  } else if (pat == "stockinged") {
    // black from the face down the neck, white behind the eye and down the nape, red on the crown
    if (neck) p.mix(c["breast"], 1 - edge(p.s, 0.3 + 0.02 * sin(p.round * 0.07), 0.012)).mix(c["light"], edge(-p.nz, 0.45, 0.14) * edge(p.s, 0.5, 0.03));
    if (head) p.mix(c["light"], edge(-ez + ey * 0.6, 0.012, 0.004)).mix(c["crown"], edge(ey, 0.0105 + max(0, -ez - 0.01) * 0.4, 0.003) * edge(ez, -0.034, 0.006)).mix(c["crown"], 0.25 * edge(noise(p.x, p.y, p.z, 0.008, 2), 0.6, 0.1) * edge(ey, 0.012, 0.003));
  } else if (pat == "downy") p.mix(c["light"], 0.7 * p.under(-10, 40));
  if (t.options["face"] == "bare" && head) {
    // naked skin from the bill to behind the eye
    const double f = hypot((ez + 0.002) / 0.026, (ey + 0.002) / 0.017), lores = z > kin().buildOf(t).cheek[1] - 0.012 && ey < 0.012 ? 0 : 1;
    p.mix(c["skin"], 1 - edge(min(f, lores), 1, 0.08));
  }
  if (build == "flamingo" && head) p.mix(c["skin"], 0.9 * (1 - edge(min(hypot((ez - 0.012) / 0.024, (ey + 0.003) / 0.0125), z > 0.05 ? 0 : 2), 1, 0.1)));
  if (p.on == "lid") p.tone(0.88);
}
void paintBill(Spot& p, const Barb& b, const RGBs& c, const Traits& t) {
  const Str& kind = t.options["bill"];
  const bool low = b.kind == "billLow";
  const double tip = billOf(t).tip, back = 1 - abs(b.u);
  p.set(c["beak"]);
  if (kind == "bent") p.mix(c["beakTip"], edge(b.v + 0.05 * (low ? -1 : 0.6) * back, tip, 0.02)).mix(c["skin"], 0.8 * (1 - edge(b.v, 0.2, 0.06)));
  else if (kind == "pouch") {
    if (low) p.mix(c["pouch"], 1 - edge(abs(b.u), 0.95, 0.03)).tone(1 - 0.1 * edge(sin(b.v * 60 + b.u * 6), 0.4, 0.4));
    p.mix(c["beakTip"], edge(b.v, tip, 0.01));
    if (!low) p.mix(c["beakTip"], 0.55 * edge(abs(b.u), 0.9, 0.05));
  } else if (kind == "spoon") p.mix(c["beakTip"], edge(b.v, tip, 0.02)).mix(c["beakTip"], 0.55 * (b.v < 0.8 ? edge(sin(b.v * 58), 0.6, 0.3) : 0));
  else if (kind == "shoe") p.mix(c["beakTip"], 0.6 * edge(noise(p.x * 1.3, p.y, p.z * 0.6, 0.03, 4), 0.62, 0.05)).mix(c["beakTip"], edge(b.v, tip + 0.02, 0.02) * (low ? 0 : 1));
  else if (tip < 1) p.mix(c["beakTip"], edge(b.v, tip, 0.05) * 0.9);
  p.tone(low ? 0.9 : 1 + 0.08 * back).tone(1 - 0.22 * edge(abs(b.u), 0.93, 0.05));
}
const RGB& featherColor(const Str& kind, const Sort& s, double up, double on, const RGBs& c) {
  if (kind == "body") return up < -0.02 || on > 0.13 ? c["breast"] : c["coat"];
  if (kind == "fluff") return c["breast"];
  if (kind == "collar") return c["neck"];
  if (kind == "crest") return c["crest"];
  if (s.tail || kind == "uppertail" || kind == "undertail") return c["tail"];
  if (s.quill) return c["wing"];
  if (kind == "under") return c["lining"];
  return kind == "aigrette" || kind == "bustle" ? c["crest"] : c["cover"];
}
void paintPlume(Spot& p, const Barb& b, const RGBs& c, const Traits& t) {
  const Str &pat = t.pattern, &kind = b.kind;
  const auto [up, on] = kin().inside(t, p.y, p.z);
  p.set(featherColor(kind, sort(b), up, on, c));
  if (kind == "collar" && (pat == "hooded" || pat == "stockinged")) p.set(c["breast"]);
  if (kind == "collar" && pat == "striped") p.set(c["light"]).mix(c["dark"], 0.85 * edge(b.u, 0.3, 0.1) * edge(p.nz, 0.2, 0.1));
  if (kind == "primary") p.set(c["primary"]);
  if (kind == "secondary") p.mix(c["primary"], 0.95 * edge(b.v, 0.5, 0.03));
  if (pat == "flushed" && (kind == "body" || kind == "fluff")) p.mix(c["light"], 0.45 * edge(b.v, 0.72, 0.08));
  if ((kind == "covert" || kind == "lesser") && pat == "flushed") p.mix(c["light"], 0.35 * edge(b.v, 0.83, 0.04));
  if (pat == "striped" && kind == "body" && up < -0.03 && on > -0.02) p.mix(c["dark"], 0.8 * edge(abs(p.nx), 0.72, 0.1) * edge(b.v, 0.2, 0.1));
  drawn(p, b);
}
void paint(Spot& p, const RGBs& c, const Traits& t) {
  if ((p.part == "shank" || p.part == "toe") && p.on.empty()) {
    const double knob = 1 - edge(abs(p.y - kin().jointsOf(t).leg.hock[0]), 0.034, 0.012);
    scales(p, c["legs"], c["scale"], 0.017);
    p.mix(c["joint"], 0.75 * knob).mix(c["joint"], p.part == "toe" ? 0.35 : 0);
    p.on = "skin";
    return;
  }
  const Barb* b = barb(p);
  if (b && (b->kind == "bill" || b->kind == "billLow")) return paintBill(p, *b, c, t);
  if (b) return paintPlume(p, *b, c, t);
  paintSkin(p, c, t);
}

// ---- its feathers ------------------------------------------------------------------------------------------------------------------------------
/** The down of the young, and what will be wings. */
void down(Kit& k, const Build& B, double hs, const Bill& S) {
  const V3 eye = k.j("LeftEye");
  const double front = S.line[0][2] + 0.012, low = k.j("Head")[1] + 0.03 * hs;
  ShagOptions o{.len = 0.05 * k.b("fluff"), .wide = 0.0155, .thick = 0.6, .droop = 0.12, .gap = 0.0275, .rise = 0.4, .way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.2, -0.45, -0.9); }, .vary = 0.8};
  k.shag([](const ShagAt& q) { return q.part == "trunk" || (q.part == "neck" && q.s < 0.9) ? 1 : q.part == "thigh" ? 0.8 : 0; }, o);
  o.len = 0.036, o.wide = 0.0125, o.gap = 0.025, o.rise = 0.3;
  o.way = [low](const Vec3& p, const Vec3& n) { return Vec3(n.x * 0.2, p.y < low ? -0.6 : 0, -0.9); };
  k.shag([&](const ShagAt& q) { return q.part == "head" && hypot(abs(q.x) - eye[0], q.y - eye[1], q.z - eye[2]) > B.eye * hs * 1.6 && q.z < front ? 1 : 0; }, o);
  const double wl = k.b("wings");
  V5 long_ = B.wing;
  for (double& l : long_) l = l * wl;
  wing(k, {.primaries = 6, .secondaries = 6, .tertials = 2, .long_ = long_, .wide = 0.02, .coverts = 2, .thick = 0.022, .off = 0.016});
  tailFan(k, {.n = 7, .len = B.tail * k.b("tail"), .wide = 0.016, .open = 26, .tent = 10, .coverts = 1});
  claws(k, 0.016, 0.0055);
  webs(k, 0.9, 0.005);
  places(k, {0.032, 0.03});
}
/** A crane's: the last feathers of the folded wings, long and loose, falling over the tail. */
void bustle(Kit& k, double tl) {
  const auto T = trunk(k);
  const double z = -0.17;
  for (int r = 0; r < 3; r++) for (int i = 0; i < 9 - r; i++) {
    const double n = 9 - r, u = (i / (n - 1)) * 2 - 1, l = lerp(0.26, 0.2, double(r) / 2) * (1 - 0.18 * u * u) * (0.6 + 0.4 * k.b("tail")) + 0.2 * tl;
    const Vec3 a = v3(T(u * 0.055, 0.075 - 0.012 * r - 0.02 * u * u, z + 0.05 * r));
    const List<Vec3> line = mapped(Doubles{0, 0.3, 0.6, 0.85, 1}, [&](double v) { return a.clone().add({u * 0.06 * v, l * (0.3 * v - 0.95 * v * v), -l * (0.88 * v - 0.18 * v * v)}).clone(); });
    feather(k, "bustle", {.line = line, .out = {u * 0.5, 1, 0.1}, .wide = 0.026, .tip = 0.55, .cup = 0.35, .fine = 1, .skin = [&](double v) { return k.skel.skin({{"Hips", 1 - 0.7 * v}, {"Tail1", 0.7 * v}}); }, .i = abs(u)});
  }
}
/** An egret's: thread-thin plumes over the back that rise when it wants to be looked at. */
void aigrettes(Kit& k) {
  const auto T = trunk(k);
  for (int i = 0; i < 30; i++) {
    const double u = mod(i * 0.618, 1) * 2 - 1, f = double(i) / 29, l = lerp(0.34, 0.24, abs(u)) * (0.9 + 0.2 * mod(i * 0.37, 1));
    const Vec3 a = v3(T(u * 0.05, 0.085 - 0.02 * u * u, lerp(0.08, -0.12, f))), d = Vec3(u * 0.28, 0.1, -1).normalize();
    const List<Vec3> line = mapped(Doubles{0, 0.35, 0.7, 1}, [&](double v) { return a.clone().addScaledVector(d, l * v).add({0, l * (0.12 * v - 0.42 * v * v), 0}).clone(); });
    feather(k, "aigrette", {.line = line, .out = {u * 0.4, 1, 0.1}, .wide = 0.0082, .tip = 0.8, .cup = 0.3, .fine = 4, .skin = [&](double v) { return k.skel.skin({{"Body", 1 - 0.6 * v}, {"Hips", 0.6 * v}}); }, .i = f});
  }
}
/** What stands on its head. */
void topknot(Kit& k, double hs) {
  const Str kind = k.opt("crest");
  const auto h = k.local("Head", hs);
  const Skin skin = k.on(k.skel.has("Crest") ? "Crest" : "Head");
  if (kind == "plumes") k.sides([&](int s) {
    for (int i = 0; i < 3; i++) {
      const Vec3 a = v3(h(s * (0.01 + 0.006 * i), 0.026 - 0.008 * i, -0.012 - 0.004 * i));
      const double l = (0.2 - 0.045 * i) * hs;
      const List<Vec3> line = mapped(Doubles{0, 0.3, 0.65, 1}, [&](double v) { return a.clone().add({s * 0.02 * v, l * (0.06 * v - 0.45 * v * v), -l * (0.95 * v - 0.12 * v * v)}).clone(); });
      feather(k, "crest", {.line = line, .out = {s * 0.6, 1, 0.1}, .wide = 0.0085 * hs, .tip = 0.8, .cup = 0.3, .fine = 4, .skin = skin, .i = double(i) / 2});
    }
  });
  if (kind == "tuft") crest(k, {.from = h(0, 0.066, -0.012), .to = h(0, 0.045, -0.036), .len = 0.055 * hs, .wide = 0.0095 * hs, .n = 7, .lean = {120, 170}, .spread = 16, .droop = -0.2});
  if (kind == "fringe") for (int i = 0; i < 15; i++) {
    const double u = mod(i * 0.618, 1) * 2 - 1, f = double(i) / 14, l = lerp(0.12, 0.085, f) * hs;
    const Vec3 a = v3(h(u * 0.022, lerp(0.03, -0.012, f), lerp(-0.012, -0.026, f)));
    const List<Vec3> line = mapped(Doubles{0, 0.4, 0.75, 1}, [&](double v) { return a.clone().add({u * 0.03 * v, l * (0.12 * v - 0.62 * v * v), -l * (0.85 * v - 0.2 * v * v)}).clone(); });
    feather(k, "crest", {.line = line, .out = {u, 1, -0.2}, .wide = 0.0085 * hs, .tip = 0.75, .cup = 0.3, .fine = 4, .skin = skin, .i = f});
  }
}

// ---- itself ------------------------------------------------------------------------------------------------------------------------------------
Skel skeleton(const Traits& t) {
  Skel s = kin().skeleton(t);
  const V3 h = s.j("Head");
  const double hs = kin().headOf(t);
  // (what is hung over the bill hangs by a bone of its own)
  s.bone("Load", "Head", along(billOf(t).line).at(middleOf(t.options["bill"])).toArray());
  dangle(s, {{"Load", 0.8}});
  if (t.options["crest"] == "none") return s;
  s.bone("Crest", "Head", {0, h[1] + 0.02 * hs, h[2] - 0.02 * hs});
  return dangle(std::move(s), {{"Crest", 0.6}});
}
void flesh(Kit& k) {
  const Traits& t = k.traits;
  k.flesh.cell = young(t.options) ? 0.0135 : 0.0125;
  figure(k, kin().buildOf(t), kin().headOf(t), {.brow = t.options["build"] == "shoebill" ? 1.5 : 1});
}
void parts(Kit& k) {
  const Traits& t = k.traits;
  const Build& B = kin().buildOf(t);
  const Str &build = t.options["build"], &back = t.options["back"];
  const bool chick = young(t.options), shoebill = build == "shoebill";
  const double hs = kin().headOf(t), r = B.eye * hs, tl = B.tail * k.b("tail");
  const Bill& S = billOf(t);
  k.eye({.at = k.j("LeftEye"), .r = r, .dir = {1, 0.04, shoebill ? 0.75 : 0.42}, .iris = chick ? 0.96 : 0.92, .pupil = chick ? 0.8 : 0.44, .lid = chick ? 10.0 : shoebill ? 26 : 16, .slant = shoebill ? -18.0 : build == "heron" ? -8 : 4, .rim = 0.3, .glint = 0.28});
  bill(k, S);
  if (chick) return down(k, B, hs, S);
  coat(k, B, {.gap = 0.045, .collar = shoebill ? 2 : 1.2});
  tailFan(k, {.n = 11, .len = [&](double m) { return tl * (1.08 - 0.25 * m * m); }, .wide = 0.026, .open = 18, .tent = 16, .tip = 0.2, .droop = 0.02, .coverts = 2});
  if (back == "bustle") bustle(k, tl);
  if (back == "plumes") aigrettes(k);
  topknot(k, hs);
  claws(k, 0.02, 0.0052);
  if (t.options["feet"] == "webbed") webs(k, 0.9, 0.004);
  places(k, {0.017, 0.01});
}

// ---- its wardrobe ------------------------------------------------------------------------------------------------------------------------------
void sunhat(Kit& k) {
  const HatPlace P = strawHat(k, {.brim = 2.55, .high = 0.95, .soft = 0.26, .roll = 6});
  const double r = P.r;
  const Vec3 at = P(0.96, 0.5, 0.45), n = at.clone().sub(P(0, 0.34, 0)).normalize(), x = UP.clone().cross(n).normalize(), y = Vec3().crossVectors(n, x);
  for (int i = 0; i < 8; i++) {
    const double q = (double(i) / 8) * TAU;
    const Vec3 d = x.clone().multiplyScalar(cos(q)).addScaledVector(y, sin(q)).addScaledVector(n, 0.3);
    k.lock(at.clone().addScaledVector(n, r * 0.1), d, {.len = r * 0.52, .wide = r * 0.17, .thick = 0.28, .droop = -0.05, .flat = n.clone().cross(d), .skin = P.s, .sink = "petal", .belly = 0.7});
  }
  k.bead("middle", at.clone().addScaledVector(n, r * 0.15), {r * 0.17, r * 0.17, r * 0.12}, P.s, {.rows = 6, .cols = 10});
  for (const double a : {200, 250}) {
    const double q = (a * PI) / 180;
    const Vec3 d = x.clone().multiplyScalar(cos(q)).addScaledVector(y, sin(q)).addScaledVector(n, 0.1);
    k.lock(at.clone().addScaledVector(n, r * 0.05), d, {.len = r * 0.72, .wide = r * 0.15, .thick = 0.25, .flat = n.clone().cross(d), .skin = P.s, .sink = "leaf", .belly = 0.45});
  }
  chinStrap(k, "band", P(1.0, 0.03, 0.05), r * 0.055, "middle");
}
void shades(Kit& k) {
  const Vec3 e = v3(k.j("LeftEye"));
  const double hw = k.need("hat").r;
  const Skin H = k.on("Head");
  const Opt<Vec3> cheek = k.flesh.hit({0, e.y - hw * 0.6, e.z}, X, 1);
  const double er = e.x - (cheek ? cheek->x : e.x) + hw * 0.22, R = max(hw * 0.5, er * 1.6);
  const Vec3 n = Vec3(1, 0.04, 0.38).normalize(), c = e.clone().addScaledVector(n, R * 0.5);
  const List<Vec3> rims = circle(c, n, R, 26);
  const auto behind = [](const Vec3& a, const Vec3& b) { return a.z < b.z; };
  const Vec3 front = *std::max_element(rims.begin(), rims.end(), behind), rear = *std::min_element(rims.begin(), rims.end(), behind);
  const Mat4 m = upright(c, n, R);
  k.sides([&](int s) {
    const auto f = [&](const Vec3& p) { return p.clone().setX(p.x * s).clone(); };
    const Mat4 M = Mat4().makeScale(s, 1, 1).multiply(m);
    loop(k, "frame", mapped(rims, f), {R * 0.13, R * 0.1}, H, n.clone().setX(n.x * s));
    lathe(k.sink("lens"), {{1.0, -0.05}, {0.9, 0.05}, {0.62, 0.14}, {0.3, 0.18}, {0.001, 0.19}}, M, H, {.cols = 22, .flip = s < 0});
    k.bead("pin", f(rear.clone().addScaledVector(n, R * 0.1)), R * 0.09, H, {.rows = 5, .cols = 7});
  });
  // over the root of the bill, and an elastic round the back of the head, where another would have ears
  const Vec3 top = k.flesh.hit({0, e.y, front.z - R * 0.15}, UP, 1).value_or(e.clone().setX(0).add({0, R, 0})), over = top.clone().add({0, R * 0.14, 0});
  k.cord("frame", {front.clone().addScaledVector(n, -R * 0.02), front.clone().lerp(over, 0.6).add({0, R * 0.22, 0}), over, over.clone().lerp(front.clone().setX(-front.x), 0.4).add({0, R * 0.22, 0}), front.clone().setX(-front.x)}, Girth(R * 0.13, R * 0.1), H);
  List<Vec3> back;
  for (const RingPoint& q : k.ring(e.clone().setX(0), {0, 1, 0.12}, 40, R * 0.09)) if (q.p.z < rear.z - R * 0.05) back.push_back(q.p);
  std::stable_sort(back.begin(), back.end(), [&](const Vec3& a, const Vec3& b) { return atan2(a.x, e.z - a.z) < atan2(b.x, e.z - b.z); });
  if (back.size() > 2) k.cord("strap", listOf<Vec3>(rear.clone().setX(-rear.x), back, rear), Girth(R * 0.05, R * 0.17), H, {.cols = 6, .up = UP});
}
void swimmingRing(Kit& k) {
  const auto T = trunk(k);
  const InTrunk at = inTrunk(k);
  const Vec3 o = v3(T(0, 0, 0)), up = v3(T(0, 1, 0)).sub(o).normalize();
  double W = -INFINITY, z0 = INFINITY, z1 = -INFINITY;
  for (const RingPoint& q : k.ring(T(0, -0.03, 0), v3(T(0, 1, 0)).sub(v3(T(0, 0, 0))), 32)) {
    const double z = at(q.p)[1];
    W = max(W, q.p.x), z0 = min(z0, z), z1 = max(z1, z);
  }
  const double R = W * 0.44, cz = (z0 + z1) / 2, rx = W + 0.022 + R * 0.86, rz = (z1 - z0) / 2 + R * 0.8, y = -0.035;
  const Skin B = k.on("Body");
  const auto line = [&](double f) { return v3(T(sin(f * TAU) * rx, y, cz + cos(f * TAU) * rz)); };
  // blown up in twelve pieces, each a little fuller than its seam
  constexpr int n = 12, rows = 9, cols = 16;
  for (int i = 0; i < n; i++) {
    Floats P, N;
    for (int a = 0; a <= rows; a++) {
      const double g = double(a) / rows, f = (i - 0.5 + g) / n, full = R * (1 - 0.085 * pow(abs(g * 2 - 1), 3));
      const Vec3 c = line(f), t = line(f + 0.004).sub(line(f - 0.004)).normalize(), x = Vec3().crossVectors(up, t).normalize();
      for (int b = 0; b < cols; b++) {
        const double q = (double(b) / cols) * TAU;
        const Vec3 d = x.clone().multiplyScalar(cos(q)).addScaledVector(up, sin(q)), p = c.clone().addScaledVector(d, full);
        for (const double v : {p.x, p.y, p.z}) P.push_back(static_cast<float>(v));
        for (const double v : {d.x, d.y, d.z}) N.push_back(static_cast<float>(v));
      }
    }
    addGrid(k.sink(i % 2 ? "stripe" : "ring"), rows + 1, cols, P, [&](int, int) -> const Skin& { return B; }, {.closed = true, .hint = &N});
  }
  loop(k, "ring", filled(40, [&](int i) {
    const double f = double(i) / 40;
    return line(f).addScaledVector(Vec3(sin(f * TAU) / rx, 0, cos(f * TAU) / rz).normalize(), R * 0.99).clone();
  }), {R * 0.05, R * 0.09}, B, up);
  // the duck, who looks where they are going
  const Vec3 f0 = line(0).addScaledVector(up, R * 0.8), ahead = Vec3(0, -up.z, up.y).normalize(), h = f0.clone().addScaledVector(up, R * 1.15).addScaledVector(ahead, R * 0.62);
  const auto g = [&](double x, double u, double a) { return h.clone().addScaledVector(X, x * R).addScaledVector(up, u * R).addScaledVector(ahead, a * R).clone(); };
  k.cord("ring", {line(0).addScaledVector(up, R * 0.4), f0.clone().addScaledVector(ahead, R * 0.42), h.clone().addScaledVector(up, -R * 0.1)}, R * 0.46, B, {.cols = 12});
  k.bead("ring", h, {R * 0.72, R * 0.7, R * 0.78}, B, {.rows = 10, .cols = 16});
  k.bead("beak", g(0, -0.12, 0.86), {R * 0.36, R * 0.13, R * 0.42}, B, {.rows = 7, .cols = 12, .turn = {-8, 0, 0}});
  k.sides([&](int s) {
    k.bead("stripe", g(s * 0.42, 0.24, 0.5), {R * 0.2, R * 0.24, R * 0.16}, B, {.rows = 6, .cols = 10, .turn = {0, double(s * 36), 0}});
    k.bead("eye", g(s * 0.47, 0.24, 0.62), {R * 0.1, R * 0.13, R * 0.08}, B, {.rows = 5, .cols = 8, .turn = {0, double(s * 36), 0}});
  });
  const Vec3 v = line(0.3), d = v.clone().sub(o).addScaledVector(up, -v.clone().sub(o).dot(up)).normalize().addScaledVector(up, 0.5).normalize();
  cyl(k.sink("valve"), upright(v.clone().addScaledVector(d, R * 1.06), d), R * 0.12, R * 0.16, R * 0.3, B, 10);
  cyl(k.sink("valve"), upright(v.clone().addScaledVector(d, R * 1.26), d), R * 0.17, R * 0.17, R * 0.1, B, 10);
  List<Vec3> pts;
  for (int i = 0; i < 40; i++) {
    const Vec3 p = line(double(i) / 40);
    pts.push_back(p), pts.push_back(p.clone().addScaledVector(p.clone().sub(o).normalize(), -R * 0.9));
  }
  press(k, [&](const Vec3& p) { return std::any_of(pts.begin(), pts.end(), [&](const Vec3& q) { return q.distanceToSquared(p) < R * R * 0.9; }) ? 1 : -1; }, {"body", "collar", "fluff"});
}
void bundle(Kit& k) {
  const Bill& S = billOf(k.traits);
  const Along way = along(S.line);
  const double f = middleOf(k.traits.options["bill"]), r = min(0.095, 0.048 * kin().headOf(k.traits) * 1.15) * (young(k.traits.options) ? 0.8 : 1), w = S.wide(f);
  const Skin H = k.on("Head"), B = k.on("Load");
  const Vec3 c = way.at(f), up = way.up(f), top = c.clone().addScaledVector(up, S.high(f)), low = c.clone().addScaledVector(up, -S.low(f));
  // round the bill, a knot on top of it with two ears, and the bag under it
  const List<Vec3> round = filled(22, [&](int i) {
    const double q = (double(i) / 22) * TAU, v = cos(q), y = v > 0 ? S.high(f) : S.low(f);
    return c.clone().addScaledVector(X, sin(q) * (w + r * 0.08)).addScaledVector(up, v * (y + r * 0.08)).clone();
  });
  loop(k, "cloth", round, {r * 0.12, r * 0.26}, H, way.t(f));
  const Vec3 kn = top.clone().addScaledVector(up, r * 0.2);
  k.bead("cloth", kn, {r * 0.27, r * 0.2, r * 0.24}, H, {.rows = 7, .cols = 10, .warp = [](Vec3& p) { p.multiplyScalar(1 + 0.1 * sin(p.x * 9 + p.y * 7)); }});
  for (const int s : {1, -1}) k.lock(kn.clone().addScaledVector(X, s * r * 0.12), {double(s), 0.75, 0.15 * s}, {.len = r * 1.05, .wide = r * 0.3, .thick = 0.3, .droop = 0.3, .skin = H, .sink = "cloth", .belly = 0.72});
  const double y = low.y - r * 1.3;
  const Mat4 m = Mat4().makeTranslation(0, y, low.z).scale({r, r * 1.02, r});
  const auto folds = [](Vec3& p, double q) {
    const double e = smoothstep(0.1, 1.15, p.y);
    p.x *= 1 + 0.1 * e * sin(q * 9);
    p.z *= 1 + 0.1 * e * sin(q * 9);
  };
  List<V2> prof = filled(17, [](int i) {
    const double v = double(i) / 16, a = -PI / 2 + v * 2.55;
    return V2{max(0.001, pow(max(0, cos(a)), 0.8) * (1 - 0.1 * v)), sin(a) * (a > 0 ? 1.08 : 1)};
  });
  for (const V2& p : {V2{0.32, 1.12}, V2{0.17, 1.3}, V2{0.15, 1.5}}) prof.push_back(p);
  lathe(k.sink("cloth"), prof, m, B, {.cols = 40, .warp = folds});
  // spots sewn on, and a label on a string
  for (int i = 0; i < 26; i++) {
    const double a = i * 2.4, u = -0.8 + 1.35 * mod(i * 0.618, 1), e = sqrt(1 - u * u), g = pow(e, 0.8) * (1 - (0.1 * (asin(u) + PI / 2)) / 2.55);
    k.bead("dots", {sin(a) * g * r, y + u * r * (u > 0 ? 1.1 : 1.02), low.z + cos(a) * g * r}, {r * 0.12, r * 0.12, r * 0.035}, B, {.rows = 4, .cols = 9, .turn = facing({sin(a) * e, u, cos(a) * e})});
  }
  loop(k, "string", circle({0, y + r * 1.2, low.z}, UP, r * 0.27, 16), r * 0.045, B);
  const Vec3 hang(r * 0.52, y + r * 0.62, low.z + r * 0.78);
  k.cord("string", {{r * 0.2, y + r * 1.2, low.z + r * 0.18}, {r * 0.42, y + r * 1.0, low.z + r * 0.66}, hang.clone().add({0, r * 0.18, 0})}, r * 0.03, B, {.cols = 5});
  box(k.sink("label"), upright(hang.clone().add({0, -r * 0.05, r * 0.07}), {0.1, 1, 0.25}, 1, {0.4, 0, 1}), {r * 0.34, r * 0.5, r * 0.03}, B);
}
void legwarmers(Kit& k) {
  k.sides([&](int, const Str& side) {
    const Shank a = shankOf(k, side, 0.14), b = shankOf(k, side, 0.72);
    const double len = a.p.distanceTo(b.p), r = max(a.r, b.r);
    const Skin skin = k.on(side + "Foot");
    const Mat4 m = upright(b.p, a.up);
    const auto R = [&](double v) { return r * (1.36 + 0.42 * (1 - v)); };
    // (pushed down into folds, more of them at the bottom)
    constexpr int n = 6;
    for (int i = 0; i < n; i++) {
      const double v0 = double(i) / n, v1 = double(i + 1) / n;
      const List<V2> prof = mapped(Doubles{0, 0.18, 0.5, 0.82, 1}, [&](double e) { return V2{R(lerp(v0, v1, e)) + r * 0.3 * sin(PI * e) * (1 - 0.4 * v0), len * (0.08 + 0.84 * lerp(v0, v1, e))}; });
      lathe(k.sink(i % 2 ? "stripe" : "knit"), prof, m, skin, {.cols = 20, .warp = [&](Vec3& p, double q) { p.y += r * 0.18 * sin(q * 2 + i * 1.7); }});
    }
    for (const double v : {0.02, 0.93}) {
      const double w = R(v), h = len * 0.1;
      lathe(k.sink("rib"), {{w * 0.8, len * v - h * 0.1}, {w * 1.12, len * v}, {w * 1.16, len * v + h * 0.5}, {w * 1.08, len * v + h}, {w * 0.8, len * v + h * 1.05}}, m, skin, {.cols = 28, .warp = [](Vec3& p, double q) {
        const double e = 1 + 0.05 * cos(q * 14);
        p.x *= e, p.z *= e;
      }});
    }
  });
}
void bowtie(Kit& k) {
  const NeckRing a = neckRing(k, k.skel.roles.neck.size() < 3 ? 0.45 : 0.66);
  const List<RingPoint> out = k.strap("band", a.at, a.ahead, {.wide = a.r * 0.5, .thick = a.r * 0.13, .skin = k.skinAt});
  const Vec3 z = Vec3(0, 0, 1).addScaledVector(a.ahead, -a.ahead.z).normalize();
  const Vec3 f = std::max_element(out.begin(), out.end(), [&](const RingPoint& m, const RingPoint& q) { return m.n.dot(z) < q.n.dot(z); })->p;
  const Skin s = k.skinAt(f);
  const double size = max(a.r * 1.7, k.need("hat").r * 0.85);
  tiedBow(k, "bow", "knot", f, z, size, s);
  k.bead("stud", f.clone().addScaledVector(z, size * 0.28), size * 0.05, s, {.rows = 5, .cols = 8});
  flat(k, {f, f.clone().add({size * 0.5, 0, 0}), f.clone().add({-size * 0.5, 0, 0})}, size * 0.4);
}
List<WearDef> wardrobe() {
  const List<Str> tall{"flamingo", "ostrich", "peacock"};
  return {
    {.id = "flamingo-sunhat", .label = "Sun hat", .about = "A brim like a veranda, a ribbon and one large flower. For those who stand about in the sun all day.", .slot = "head",
     .channels = {{"straw", straw("#e2c47a")}, {"band", cloth_("#2f8a8c")}, {"petal", cloth_("#f7f1e2")}, {"middle", cloth_("#e8a531")}, {"leaf", cloth_("#5e8a45")}}, .for_ = tall, .build = sunhat},
    {.id = "flamingo-shades", .label = "Sunglasses", .about = "Two round glasses for two eyes that look to the sides, over a bill nobody makes glasses for.", .slot = "face",
     .channels = {{"frame", plastic("#f2efe6")}, {"lens", {.kind = "glass", .color = "#1f2a3a", .opacity = 0.82}}, {"strap", rubber("#e0533f")}, {"pin", metal("#d9b34a")}}, .for_ = tall, .build = shades},
    {.id = "flamingo-ring", .label = "Swimming ring", .about = "For whoever has never been in deeper than their ankles. The duck in front goes first.", .slot = "body",
     .channels = {{"ring", rubber("#f0c532")}, {"stripe", rubber("#f7f2e4")}, {"beak", rubber("#e8742c")}, {"eye", plastic("#231f22")}, {"valve", plastic("#d9d4c6")}}, .for_ = {"flamingo"}, .build = swimmingRing},
    {.id = "flamingo-bundle", .label = "A bundle to deliver", .about = "A cloth knotted over the bill, and in it something warm that somebody has ordered.", .slot = "face",
     .channels = {{"cloth", cloth_("#f3e9d2")}, {"dots", cloth_("#6fa3bf")}, {"inside", cloth_("#d98f8a")}, {"label", cloth_("#c9a46a")}, {"string", cloth_("#8a5a38")}}, .for_ = {"flamingo"}, .build = bundle},
    {.id = "flamingo-legwarmers", .label = "Leg warmers", .about = "Knitted by the yard, for legs that go on by the yard.", .slot = "feet",
     .channels = {{"knit", knit("#4b3f8f")}, {"stripe", knit("#f0b63c")}, {"rib", knit("#e2607a")}}, .for_ = {"flamingo", "ostrich"}, .build = legwarmers},
    {.id = "flamingo-bowtie", .label = "Bow tie", .about = "Worn where the throat is, and that is a long way up.", .slot = "neck",
     .channels = {{"band", cloth_("#f4efe2")}, {"bow", cloth_("#1f2f55")}, {"knot", cloth_("#16223f")}, {"stud", metal("#d9b34a")}}, .for_ = tall, .build = bowtie},
  };
}

SpeciesDef flamingo() {
  return {
    .id = "flamingo",
    .label = "Flamingo, stork and heron",
    .about = "Whoever stands in the water on stilts: flamingo, heron, stork, crane and ibis; and the pelican, who could not find any.",
    .group = "water",
    .plan = "bird",
    .scale = 1.05,
    .sliders = {
      {"legs", {"Legs", 0.55, 1.35}},
      {"bulk", {"Bulk", 0.7, 1.4}},
      {"length", {"Length", 0.8, 1.25}},
      {"neck", {"Neck", 0.6, 1.4}},
      {"neckwide", {"Neck thickness", 0.8, 1.6}},
      {"head", {"Head", 0.75, 1.5}},
      {"bill", {"Bill", 0.55, 1.35}},
      {"stance", {"Stance", -10, 30, 0}},
      {"wings", {"Wings", 0.7, 1.3}},
      {"tail", {"Tail", 0.6, 1.6}},
      {"feet", {"Feet", 0.7, 1.5}},
      {"fluff", {"Fluff", 0.4, 1.6}},
    },
    .options = {
      {"build", {"Build", {"flamingo", "heron", "stork", "crane", "ibis", "pelican", "shoebill", "chick"}}},
      {"bill", {"Bill", {"bent", "spear", "curved", "spoon", "pouch", "shoe"}}},
      {"crest", {"Crest", {"none", "plumes", "tuft", "fringe"}}},
      {"back", {"On the back", {"none", "plumes", "bustle"}}},
      {"face", {"Face", {"feathered", "bare"}}},
      {"feet", {"Feet", {"webbed", "free"}}},
    },
    .patterns = {"plain", "flushed", "striped", "hooded", "stockinged", "downy"},
    .colors = {
      {"coat", "#f4a3a4"}, {"breast", "#f6b3b1"}, {"neck", "#f3a09f"}, {"head", "#f4a5a3"}, {"cover", "#ee7c80"}, {"wing", "#ef8a8c"}, {"primary", "#26222a"}, {"lining", "#e85f63"}, {"tail", "#f3a3a3"}, {"dark", "#2a2529"},
      {"light", "#fbe3de"}, {"crest", "#f4a5a3"}, {"crown", "#c8322f"}, {"skin", "#f3d6cb"}, {"eyes", "#f0c94a"}, {"beak", "#f2c3b4"}, {"beakTip", "#241f22"}, {"pouch", "#e9a23a"}, {"mouth", "#c96f6b"}, {"tongue", "#d98a80"},
      {"legs", "#ee7f86"}, {"joint", "#e0525f"}, {"scale", "#c4525c"}, {"claws", "#3a2b2c"},
    },
    .breeds = {
      {"flamingo", {
        .label = "Flamingo", .about = "Pink from what it eats, and it eats with its head upside down.", .pattern = "flushed",
      }},
      {"scarlet", {
        .label = "Scarlet flamingo", .about = "The reddest of them, and the one that marches in step.", .body = {{"neck", 1.06}, {"legs", 0.96}}, .pattern = "plain",
        .colors = {
          {"coat", "#ee5b48"}, {"breast", "#f06a55"}, {"neck", "#ea4a3b"}, {"head", "#ee5a4a"}, {"cover", "#d93a32"}, {"wing", "#e04a3e"}, {"primary", "#1e1a20"}, {"lining", "#c92a2c"}, {"tail", "#ea5a48"}, {"light", "#f7a08c"},
          {"skin", "#f5dfc8"}, {"beak", "#f3d8b8"}, {"beakTip", "#1c181b"}, {"eyes", "#f3dc6a"}, {"legs", "#e58a80"}, {"joint", "#d8463f"}, {"scale", "#b45850"},
        },
      }},
      {"pale", {
        .label = "Greater flamingo", .about = "White with a breath of pink, and coral under the wings.", .body = {{"neck", 1.12}, {"legs", 1.1}, {"bulk", 0.94}}, .pattern = "plain",
        .colors = {
          {"coat", "#f8e6e0"}, {"breast", "#fbeee9"}, {"neck", "#f8e2dc"}, {"head", "#f9e6e0"}, {"cover", "#ee7a78"}, {"wing", "#f3a39c"}, {"lining", "#e25a5e"}, {"tail", "#f8e2dc"}, {"light", "#ffffff"}, {"skin", "#f0c4c0"},
          {"beak", "#f2a9ae"}, {"legs", "#f09aa4"}, {"joint", "#e56a7c"}, {"scale", "#cf7684"},
        },
      }},
      {"chick", {
        .label = "Flamingo chick", .about = "A ball of grey wool with a straight little bill and a promise.", .size = 0.62, .options = {{"build", "chick"}, {"bill", "spear"}}, .pattern = "downy",
        .colors = {
          {"coat", "#a9a6a8"}, {"breast", "#c0bdbd"}, {"neck", "#a29fa2"}, {"head", "#aba8aa"}, {"cover", "#8f8c90"}, {"wing", "#96939a"}, {"primary", "#77747c"}, {"lining", "#b2afb2"}, {"tail", "#8f8c90"}, {"light", "#d9d6d4"},
          {"crest", "#aba8aa"}, {"skin", "#8a8488"}, {"eyes", "#2a2226"}, {"beak", "#d98a80"}, {"beakTip", "#3a3438"}, {"legs", "#7a6a70"}, {"joint", "#a0626c"}, {"scale", "#5c4e56"}, {"claws", "#2c2628"},
        },
        .manner = {.graze = 52}, .clips = {{"Call", voice("Peep")}, {"FilterFeed", std::nullopt}, {"StalkFish", std::nullopt}, {"Spear", std::nullopt}, {"Fly", std::nullopt}, {"Glide", std::nullopt}, {"Soar", std::nullopt}, {"TakeOff", std::nullopt}, {"Land", std::nullopt}},
      }},
      {"heron", {
        .label = "Grey heron", .about = "Stands so still that the fish forget it. Then it does not.", .options = {{"build", "heron"}, {"bill", "spear"}, {"crest", "plumes"}, {"feet", "free"}}, .pattern = "striped",
        .colors = {
          {"coat", "#8d9aa8"}, {"breast", "#dfe3e6"}, {"neck", "#c3c6c8"}, {"head", "#eceef0"}, {"cover", "#7f8d9d"}, {"wing", "#6b7888"}, {"primary", "#2b303a"}, {"lining", "#a5b0bb"}, {"tail", "#76838f"}, {"dark", "#23262e"},
          {"light", "#f1f2f2"}, {"crest", "#23262e"}, {"skin", "#d8c25a"}, {"eyes", "#f2d23c"}, {"beak", "#e0a93a"}, {"beakTip", "#b9762a"}, {"mouth", "#c98a78"}, {"tongue", "#d89a88"}, {"legs", "#94835c"}, {"joint", "#8a7448"},
          {"scale", "#6a5c3e"}, {"claws", "#2c2824"},
        },
        .clips = {{"Perch", voice("Perch")}, {"Call", voice("Croak")}},
      }},
      {"egret", {
        .label = "White egret", .about = "Snow on black stilts, in yellow slippers.", .size = 0.94, .body = {{"neck", 1.12}, {"bulk", 0.82}, {"legs", 1.06}}, .options = {{"build", "heron"}, {"bill", "spear"}, {"crest", "plumes"}, {"back", "plumes"}, {"feet", "free"}}, .pattern = "plain",
        .colors = {
          {"coat", "#f5f5f1"}, {"breast", "#fbfbf8"}, {"neck", "#f7f7f4"}, {"head", "#fafaf7"}, {"cover", "#f3f3ef"}, {"wing", "#eeeeea"}, {"primary", "#eaeae6"}, {"lining", "#f3f3ef"}, {"tail", "#f1f1ed"}, {"dark", "#c9ccd2"},
          {"light", "#ffffff"}, {"crest", "#ffffff"}, {"skin", "#c9d65a"}, {"eyes", "#f3df5a"}, {"beak", "#26242a"}, {"beakTip", "#17151a"}, {"mouth", "#a8685c"}, {"legs", "#28262a"}, {"joint", "#33302f"}, {"scale", "#17161a"},
          {"claws", "#1c1a1c"},
        },
        .clips = {{"Perch", voice("Perch")}, {"Call", voice("Croak")}},
      }},
      {"stork", {
        .label = "Stork", .about = "Red bill, red stockings, black tips to its wings. It clatters, for it has no voice.", .size = 1.12, .options = {{"build", "stork"}, {"bill", "spear"}, {"feet", "free"}}, .pattern = "plain",
        .colors = {
          {"coat", "#f4f2ec"}, {"breast", "#faf8f3"}, {"neck", "#f7f5ef"}, {"head", "#faf8f3"}, {"cover", "#f1efe8"}, {"wing", "#26242c"}, {"primary", "#1c1a22"}, {"lining", "#ece9e2"}, {"tail", "#f3f1ea"}, {"dark", "#26242c"},
          {"light", "#ffffff"}, {"crest", "#faf8f3"}, {"skin", "#27232a"}, {"eyes", "#54352a"}, {"beak", "#d8392b"}, {"beakTip", "#c22a22"}, {"mouth", "#a83a34"}, {"tongue", "#c25a50"}, {"legs", "#d8412f"}, {"joint", "#c4301f"},
          {"scale", "#a32a22"}, {"claws", "#3a1c1a"},
        },
        .clips = {{"Perch", voice("Perch")}, {"Call", voice("Clatter")}},
      }},
      {"crane", {
        .label = "Red-crowned crane", .about = "A dancer in black stockings with a red crown.", .size = 1.2, .options = {{"build", "crane"}, {"bill", "spear"}, {"back", "bustle"}, {"feet", "free"}}, .pattern = "stockinged",
        .colors = {
          {"coat", "#f3f3f1"}, {"breast", "#fafaf8"}, {"neck", "#26262d"}, {"head", "#26262d"}, {"cover", "#f3f3f0"}, {"wing", "#efefec"}, {"primary", "#ecece8"}, {"lining", "#f0f0ed"}, {"tail", "#f3f3f0"}, {"dark", "#22222a"},
          {"light", "#f7f7f4"}, {"crest", "#22222a"}, {"crown", "#cf2a2a"}, {"skin", "#26262d"}, {"eyes", "#5a3a2a"}, {"beak", "#8f9a78"}, {"beakTip", "#6e7860"}, {"mouth", "#a06a60"}, {"legs", "#34363c"}, {"joint", "#44464c"},
          {"scale", "#1f2026"}, {"claws", "#17171b"},
        },
        .clips = {{"Call", voice("Trumpet")}},
      }},
      {"ibis", {
        .label = "Sacred ibis", .about = "A bald black head, a sickle of a bill, and an air of knowing things.", .size = 0.86, .options = {{"build", "ibis"}, {"bill", "curved"}, {"back", "bustle"}, {"feet", "free"}}, .pattern = "hooded",
        .colors = {
          {"coat", "#f3f0e8"}, {"breast", "#f8f5ee"}, {"neck", "#2a282d"}, {"head", "#2a282d"}, {"cover", "#f2efe7"}, {"wing", "#edeae2"}, {"primary", "#24222a"}, {"lining", "#efece4"}, {"tail", "#efece4"}, {"dark", "#24222a"},
          {"light", "#ffffff"}, {"crest", "#2b2a3a"}, {"skin", "#232126"}, {"eyes", "#6a3226"}, {"beak", "#2e2b2e"}, {"beakTip", "#1e1c20"}, {"mouth", "#8a4a44"}, {"legs", "#322e30"}, {"joint", "#4a3634"}, {"scale", "#1d1b1e"},
          {"claws", "#151417"},
        },
        .manner = {.graze = 48}, .clips = {{"Perch", voice("Perch")}},
      }},
      {"spoonbill", {
        .label = "Roseate spoonbill", .about = "Stirs its soup with its face.", .size = 0.88, .body = {{"neck", 0.92}, {"bill", 1.04}}, .options = {{"build", "ibis"}, {"bill", "spoon"}, {"crest", "fringe"}, {"face", "bare"}, {"feet", "free"}}, .pattern = "flushed",
        .colors = {
          {"coat", "#f4b2bd"}, {"breast", "#fbe7e6"}, {"neck", "#fbefec"}, {"head", "#fbefec"}, {"cover", "#ee6f8a"}, {"wing", "#f29cb0"}, {"primary", "#f0889f"}, {"lining", "#ea6b88"}, {"tail", "#f0a662"}, {"dark", "#3a3036"},
          {"light", "#fff4f2"}, {"crest", "#fbf0ec"}, {"skin", "#c9c79a"}, {"eyes", "#c8352c"}, {"beak", "#b9bba6"}, {"beakTip", "#dcd9b4"}, {"mouth", "#c97a78"}, {"legs", "#b8404e"}, {"joint", "#8c2c3a"}, {"scale", "#7e2a36"},
          {"claws", "#2a1c20"},
        },
        .manner = {.graze = 46}, .clips = {{"Perch", voice("Perch")}},
      }},
      {"pelican", {
        .label = "Pelican", .about = "Has more in its bill than anybody thinks.", .size = 1.3, .options = {{"build", "pelican"}, {"bill", "pouch"}, {"crest", "fringe"}, {"face", "bare"}}, .pattern = "plain",
        .colors = {
          {"coat", "#f5f0e8"}, {"breast", "#fbf6ec"}, {"neck", "#f8f3ea"}, {"head", "#faf5ec"}, {"cover", "#f3eee5"}, {"wing", "#efe9df"}, {"primary", "#29262c"}, {"lining", "#efe9df"}, {"tail", "#f1ebe1"}, {"dark", "#29262c"},
          {"light", "#ffffff"}, {"crest", "#f3e2b4"}, {"skin", "#f2c49a"}, {"eyes", "#5a3424"}, {"beak", "#d9b48c"}, {"beakTip", "#d5662c"}, {"pouch", "#efa63a"}, {"mouth", "#e0a05a"}, {"tongue", "#d98a5a"}, {"legs", "#e79a4c"},
          {"joint", "#d9823a"}, {"scale", "#b5662c"}, {"claws", "#4a3426"},
        },
        .manner = {.graze = 48}, .clips = {{"Call", voice("Croak")}, {"Scoop", voice("Scoop")}, {"FilterFeed", std::nullopt}, {"StalkFish", std::nullopt}, {"Spear", std::nullopt}},
      }},
      {"shoebill", {
        .label = "Shoebill", .about = "Wears a wooden shoe on its face and has never once laughed about it.", .size = 1.2, .options = {{"build", "shoebill"}, {"bill", "shoe"}, {"crest", "tuft"}, {"feet", "free"}}, .pattern = "plain",
        .colors = {
          {"coat", "#7f8d9c"}, {"breast", "#97a3af"}, {"neck", "#7c8a99"}, {"head", "#7a8898"}, {"cover", "#6d7b8b"}, {"wing", "#5c6978"}, {"primary", "#3a424f"}, {"lining", "#8b98a5"}, {"tail", "#66737f"}, {"dark", "#333a46"},
          {"light", "#b9c2ca"}, {"crest", "#66737f"}, {"skin", "#6d7a86"}, {"eyes", "#e8d678"}, {"beak", "#d3b58a"}, {"beakTip", "#8a7150"}, {"mouth", "#b98a74"}, {"legs", "#4a4c52"}, {"joint", "#565a60"}, {"scale", "#2f3138"},
          {"claws", "#26262a"},
        },
        .manner = {.graze = 56}, .clips = {{"Call", voice("Clatter")}},
      }},
    },
    .skeleton = skeleton,
    .flesh = flesh,
    .paint = paint,
    .fur = FurLook{.len = 0.034, .gap = 0.0078, .much = 0.3, .dark = 0.16, .light = 0.14},
    .parts = parts,
    .channels = BIRD_CHANNELS(),
    .fine = [](double, double y, double, Kit& k) { return y > k.j("Head")[1] - 0.05 ? 2.6 : y < 0.12 ? 1.3 : 1; },
    .manner = {.tail = 0, .graze = 78},
    .gaits = {
      {"walk", {.time = 1.25, .stride = 1.22, .down = 0.62, .lift = 0.26, .curl = 40, .tip = 24, .sway = 0.02}},
      {"trot", {.time = 0.78, .stride = 2.1, .lift = 0.3}},
      {"bound", {.time = 0.7, .stride = 1.8, .lift = 0.3}},
      {"march", {.time = 0.86, .stride = 1.15, .down = 0.56, .lift = 0.3, .curl = 52, .tip = 20, .bob = {.much = 0.02, .times = 2, .at = 0.25}, .sway = 0.02, .roll = 2}},
    },
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace
}  // namespace fx::animals

void fx::bring_animals_species_flamingo() {
  bring_animals_clips_bird();
  animals::registerSpecies(animals::flamingo());
}
