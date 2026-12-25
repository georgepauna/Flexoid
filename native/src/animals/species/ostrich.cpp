#include "../clips/bird.h"
#include "../kit.h"
#include "../tallbirds.h"
#include "../wear.h"

namespace fx { void bring_animals_species_ostrich(); }

namespace fx::animals {

using namespace birds;
using namespace bird_clips;
using namespace tallbirds;

namespace {

using A = ClipContext;
using tallbirds::Build;

BirdWays runs(double bob = 0.5, double waddle = 0.6, double neck = 0.7) {
  return {.bob = bob, .waddle = waddle, .legs = "up", .neck = neck, .open = {.arm = -28, .fore = 8, .hand = -26, .quills = {-100, -98, -92, -80, -62}}, .beat = {.up = 46, .down = 34, .fold = 0.5, .rate = 2.6}, .droop = 0, .fan = 24};
}
Rec<Build> builds() {
  return {
    // a feather bed on two hams, and a small head to look out for them
    {"ostrich", {
      .joints = {
        .body = {0.8, -0.02}, .hips = {0.795, -0.16}, .chest = {0.805, 0.1},
        .neck = {{0.865, 0.2}, {0.93, 0.262}, {1.02, 0.286}, {1.115, 0.272}, {1.205, 0.25}, {1.295, 0.24}, {1.38, 0.25}}, .head = {1.43, 0.27}, .jaw = {1.422, 0.312},
        .beak = {1.392, 0.436}, .eye = {0.0315, 1.453, 0.308},
        .tail = {{0.815, -0.27}, {0.86, -0.38}},
        .leg = {.x = 0.088, .foot = 0.085, .hip = {0.72, -0.05}, .knee = {0.605, 0.075}, .hock = {0.335, -0.045}, .ball = {0.032, 0.0}},
        .toes = {{"Mid", {0.185, 3}}, {"Out", {0.105, 46}}},
        .wing = {.x = {0.17, 0.17, 0.17, 0.17}, .shoulder = {0.86, 0.11}, .elbow = {0.84, -0.08}, .wrist = {0.78, 0.055}, .tip = {0.76, -0.04}, .lie = V5{-80, -76, -70, -72, -76}},
      },
      .ways = runs(),
      .trunk = {{0.235, 0.012, 0.07, 0.072, 0.078}, {0.15, 0, 0.138, 0.118, 0.132}, {0, 0, 0.172, 0.138, 0.158}, {-0.15, 0.012, 0.155, 0.118, 0.136}, {-0.255, 0.035, 0.095, 0.078, 0.082}}, .stern = {0.055, 0.05},
      .neck = {0.088, 0.056, 0.042, 0.035, 0.0325, 0.0315, 0.0315, 0.032, 0.0265}, .skull = {0.012, 0.03, 0.034, 0.028, 0.05, 6}, .cheek = {-0.004, 0.058, 0.029, 0.021, 0.034, 6},
      .head = 1.32, .eye = 0.0165, .thigh = {0.094, 0.124}, .drum = V2{0.038, 0.046}, .bare = 0.42, .shank = 0.0195, .toe = 0.0175, .knob = 1.35, .wing = {0.2, 0.25, 0.3, 0.33, 0.3}, .wide = 0.044, .tail = 0.29,
    }},
    // the same in a haystack
    {"emu", {
      .joints = {
        .body = {0.71, -0.03}, .hips = {0.69, -0.17}, .chest = {0.725, 0.09},
        .neck = {{0.79, 0.185}, {0.855, 0.24}, {0.935, 0.258}, {1.015, 0.245}, {1.095, 0.23}}, .head = {1.145, 0.247}, .jaw = {1.136, 0.29}, .beak = {1.112, 0.4},
        .eye = {0.0305, 1.166, 0.286},
        .tail = {{0.67, -0.29}, {0.62, -0.38}},
        .leg = {.x = 0.08, .foot = 0.08, .hip = {0.63, -0.05}, .knee = {0.525, 0.065}, .hock = {0.29, -0.045}, .ball = {0.03, 0.0}},
        .toes = {{"In", {0.105, -28}}, {"Mid", {0.155, 2}}, {"Out", {0.115, 34}}},
        .wing = {.x = {0.16, 0.16, 0.16, 0.16}, .shoulder = {0.78, 0.1}, .elbow = {0.77, 0.0}, .wrist = {0.74, 0.06}, .tip = {0.73, 0.01}, .lie = V5{-80, -76, -70, -72, -76}},
      },
      .ways = runs(0.8),
      .trunk = {{0.235, 0.01, 0.068, 0.07, 0.075}, {0.15, 0.004, 0.128, 0.118, 0.122}, {0, 0.012, 0.158, 0.138, 0.142}, {-0.15, 0.015, 0.146, 0.12, 0.128}, {-0.27, 0.015, 0.09, 0.08, 0.082}}, .stern = {0.05, 0.045},
      .neck = {0.086, 0.06, 0.044, 0.037, 0.034, 0.0325, 0.0265}, .skull = {0.012, 0.028, 0.032, 0.0275, 0.05, 6}, .cheek = {-0.004, 0.056, 0.0265, 0.021, 0.034, 6},
      .head = 1.3, .eye = 0.0132, .thigh = {0.075, 0.095}, .drum = V2{0.03, 0.034}, .bare = 0.62, .shank = 0.0188, .toe = 0.0145, .knob = 1.3, .wing = {0.05, 0.06, 0.07, 0.07, 0.06}, .wide = 0.02, .tail = 0.1,
    }},
    // black, blue and in a temper, a blade on its brow and a dagger on each foot
    {"cassowary", {
      .joints = {
        .body = {0.68, -0.03}, .hips = {0.645, -0.17}, .chest = {0.71, 0.09},
        .neck = {{0.79, 0.175}, {0.855, 0.222}, {0.93, 0.238}, {1.005, 0.228}}, .head = {1.06, 0.245}, .jaw = {1.048, 0.292}, .beak = {1.005, 0.42}, .eye = {0.0335, 1.082, 0.288},
        .tail = {{0.6, -0.285}, {0.54, -0.36}},
        .leg = {.x = 0.086, .foot = 0.088, .hip = {0.59, -0.05}, .knee = {0.49, 0.065}, .hock = {0.275, -0.045}, .ball = {0.032, 0.0}},
        .toes = {{"In", {0.115, -28}}, {"Mid", {0.155, 2}}, {"Out", {0.12, 34}}},
        .wing = {.x = {0.165, 0.165, 0.165, 0.165}, .shoulder = {0.77, 0.1}, .elbow = {0.75, 0.0}, .wrist = {0.72, 0.06}, .tip = {0.7, 0.01}, .lie = V5{-70, -66, -60, -56, -52}},
      },
      .ways = runs(0.7),
      .trunk = {{0.23, 0.01, 0.072, 0.074, 0.08}, {0.15, 0.002, 0.136, 0.122, 0.13}, {0, 0.008, 0.166, 0.14, 0.15}, {-0.15, 0.012, 0.152, 0.122, 0.134}, {-0.265, 0.01, 0.092, 0.08, 0.085}}, .stern = {0.05, 0.045},
      .neck = {0.092, 0.066, 0.05, 0.043, 0.04, 0.031}, .skull = {0.012, 0.03, 0.034, 0.03, 0.052, 6}, .cheek = {-0.004, 0.06, 0.028, 0.023, 0.036, 8},
      .head = 1.34, .eye = 0.0132, .thigh = {0.08, 0.1}, .drum = V2{0.034, 0.038}, .bare = 0.66, .shank = 0.0235, .toe = 0.018, .knob = 1.25, .wing = {0.05, 0.06, 0.07, 0.07, 0.06}, .wide = 0.02, .tail = 0.1,
    }},
    {"rhea", {
      .joints = {
        .body = {0.72, -0.03}, .hips = {0.71, -0.165}, .chest = {0.73, 0.085},
        .neck = {{0.79, 0.18}, {0.85, 0.238}, {0.935, 0.26}, {1.02, 0.248}, {1.105, 0.23}, {1.18, 0.23}}, .head = {1.23, 0.248}, .jaw = {1.222, 0.288}, .beak = {1.195, 0.4},
        .eye = {0.0295, 1.25, 0.286},
        .tail = {{0.7, -0.275}, {0.67, -0.35}},
        .leg = {.x = 0.08, .foot = 0.08, .hip = {0.64, -0.05}, .knee = {0.535, 0.07}, .hock = {0.295, -0.045}, .ball = {0.03, 0.0}},
        .toes = {{"In", {0.1, -28}}, {"Mid", {0.15, 2}}, {"Out", {0.11, 34}}},
        .wing = {.x = {0.155, 0.155, 0.155, 0.155}, .shoulder = {0.79, 0.105}, .elbow = {0.775, -0.09}, .wrist = {0.72, 0.06}, .tip = {0.7, -0.05}, .lie = V5{-80, -76, -70, -72, -76}},
      },
      .ways = runs(),
      .trunk = {{0.225, 0.01, 0.064, 0.066, 0.072}, {0.145, 0, 0.122, 0.106, 0.12}, {0, 0, 0.152, 0.122, 0.142}, {-0.145, 0.01, 0.138, 0.106, 0.124}, {-0.25, 0.02, 0.085, 0.07, 0.075}}, .stern = {0.05, 0.045},
      .neck = {0.078, 0.05, 0.037, 0.031, 0.029, 0.0285, 0.0285, 0.0245}, .skull = {0.01, 0.028, 0.031, 0.0265, 0.048, 6}, .cheek = {-0.004, 0.054, 0.0265, 0.02, 0.032, 6},
      .head = 1.3, .eye = 0.014, .thigh = {0.072, 0.092}, .drum = V2{0.03, 0.034}, .bare = 0.4, .shank = 0.0178, .toe = 0.0145, .knob = 1.35, .wing = {0.24, 0.27, 0.3, 0.31, 0.27}, .wide = 0.042, .tail = 0.1,
    }},
    {"chick", {
      .joints = {
        .body = {0.405, -0.02}, .hips = {0.395, -0.115}, .chest = {0.415, 0.068},
        .neck = {{0.49, 0.108}, {0.545, 0.14}, {0.605, 0.142}, {0.665, 0.128}}, .head = {0.715, 0.132}, .jaw = {0.7, 0.215}, .beak = {0.678, 0.315}, .eye = {0.0585, 0.755, 0.205},
        .tail = {{0.4, -0.215}, {0.4, -0.29}},
        .leg = {.x = 0.068, .foot = 0.075, .hip = {0.34, -0.03}, .knee = {0.285, 0.045}, .hock = {0.16, -0.03}, .ball = {0.026, 0.0}},
        .toes = {{"In", {0.08, -30}}, {"Mid", {0.115, 2}}, {"Out", {0.09, 36}}},
        .wing = {.x = {0.118, 0.118, 0.118, 0.118}, .shoulder = {0.47, 0.06}, .elbow = {0.45, -0.03}, .wrist = {0.41, 0.04}, .tip = {0.4, -0.01}, .lie = V5{-80, -76, -70, -72, -76}},
      },
      .ways = runs(0.5, 1.4),
      .trunk = {{0.19, 0.01, 0.078, 0.075, 0.085}, {0.11, 0, 0.136, 0.125, 0.135}, {-0.02, 0, 0.155, 0.135, 0.148}, {-0.14, 0.01, 0.122, 0.106, 0.115}, {-0.205, 0.02, 0.075, 0.066, 0.07}}, .stern = {0.05, 0.045},
      .neck = {0.092, 0.064, 0.053, 0.049, 0.05, 0.048}, .skull = {0.045, 0.048, 0.078, 0.076, 0.086, 0}, .cheek = {0.012, 0.08, 0.057, 0.045, 0.054, 10},
      .head = 1.02, .eye = 0.0215, .thigh = {0.058, 0.066}, .drum = V2{0.026, 0.028}, .bare = 0.72, .shank = 0.0195, .toe = 0.016, .knob = 1.3, .wing = {0.05, 0.06, 0.07, 0.07, 0.06}, .wide = 0.02, .tail = 0.06,
    }},
    // a pear with a straw
    {"kiwi", {
      .joints = {
        .body = {0.315, -0.03}, .hips = {0.285, -0.13}, .chest = {0.348, 0.06},
        .neck = {{0.405, 0.125}, {0.435, 0.172}}, .head = {0.455, 0.212}, .jaw = {0.442, 0.268}, .beak = {0.19, 0.555}, .eye = {0.0395, 0.476, 0.268},
        .tail = {{0.255, -0.205}, {0.23, -0.25}},
        .leg = {.x = 0.078, .foot = 0.092, .hip = {0.24, -0.04}, .knee = {0.18, 0.045}, .hock = {0.1, -0.045}, .ball = {0.024, 0.0}},
        .toes = {{"In", {0.092, -26}}, {"Mid", {0.114, 4}}, {"Out", {0.096, 36}}, {"Back", {0.026, 165}}},
        .wing = {.x = {0.14, 0.14, 0.14, 0.14}, .shoulder = {0.38, 0.05}, .elbow = {0.37, 0.01}, .wrist = {0.36, 0.035}, .tip = {0.355, 0.01}, .lie = V5{-80, -76, -70, -72, -76}},
      },
      .ways = runs(0.2, 2.2, 0),
      .trunk = {{0.17, 0, 0.078, 0.076, 0.085}, {0.1, 0, 0.125, 0.116, 0.13}, {-0.02, 0, 0.165, 0.15, 0.155}, {-0.12, 0, 0.145, 0.13, 0.14}, {-0.2, 0.0, 0.085, 0.08, 0.085}}, .stern = {0.055, 0.05},
      .neck = {0.105, 0.082, 0.066, 0.052}, .skull = {0.012, 0.026, 0.045, 0.038, 0.058, 14}, .cheek = {-0.004, 0.056, 0.034, 0.027, 0.042, 26},
      .head = 1.16, .eye = 0.0105, .thigh = {0.064, 0.074}, .drum = V2{0.03, 0.032}, .shank = 0.0225, .toe = 0.0155, .wing = {0.03, 0.03, 0.03, 0.03, 0.03}, .wide = 0.012, .tail = 0.04,
    }},
    // nobody had ever chased it, and it showed
    {"dodo", {
      .joints = {
        .body = {0.425, -0.03}, .hips = {0.405, -0.145}, .chest = {0.46, 0.08},
        .neck = {{0.55, 0.155}, {0.625, 0.192}, {0.7, 0.188}}, .head = {0.765, 0.192}, .jaw = {0.735, 0.255}, .beak = {0.655, 0.462}, .eye = {0.052, 0.8, 0.262},
        .tail = {{0.46, -0.245}, {0.545, -0.3}},
        .leg = {.x = 0.095, .foot = 0.105, .hip = {0.33, -0.05}, .knee = {0.255, 0.045}, .hock = {0.135, -0.05}, .ball = {0.03, 0.0}},
        .toes = {{"In", {0.105, -30}}, {"Mid", {0.132, 2}}, {"Out", {0.112, 34}}, {"Back", {0.06, 166}}},
        .wing = {.x = {0.185, 0.185, 0.185, 0.185}, .shoulder = {0.5, 0.07}, .elbow = {0.485, -0.06}, .wrist = {0.435, 0.04}, .tip = {0.425, -0.03}, .lie = V5{-80, -76, -70, -72, -76}},
      },
      .ways = runs(0.4, 3.4, 0.3),
      .trunk = {{0.205, 0.015, 0.092, 0.086, 0.108}, {0.125, 0, 0.152, 0.136, 0.168}, {-0.02, -0.004, 0.188, 0.15, 0.185}, {-0.14, 0.01, 0.16, 0.126, 0.155}, {-0.23, 0.032, 0.095, 0.075, 0.09}}, .stern = {0.055, 0.05},
      .neck = {0.118, 0.082, 0.068, 0.062, 0.05}, .skull = {0.02, 0.026, 0.056, 0.05, 0.066, 0}, .cheek = {-0.006, 0.066, 0.046, 0.04, 0.05, 14},
      .head = 1.12, .eye = 0.0152, .thigh = {0.074, 0.084}, .drum = V2{0.038, 0.04}, .shank = 0.0295, .toe = 0.0205, .wing = {0.09, 0.11, 0.13, 0.13, 0.1}, .wide = 0.03, .tail = 0.15,
    }},
    // of ancient times: a horse's bulk with an axe on the end
    {"terror", {
      .joints = {
        .body = {0.77, -0.03}, .hips = {0.75, -0.165}, .chest = {0.8, 0.09},
        .neck = {{0.885, 0.19}, {0.955, 0.242}, {1.035, 0.248}, {1.11, 0.228}}, .head = {1.175, 0.24}, .jaw = {1.128, 0.322}, .beak = {1.055, 0.6}, .eye = {0.0585, 1.225, 0.33},
        .tail = {{0.74, -0.285}, {0.72, -0.4}},
        .leg = {.x = 0.092, .foot = 0.098, .hip = {0.68, -0.05}, .knee = {0.565, 0.075}, .hock = {0.31, -0.045}, .ball = {0.036, 0.0}},
        .toes = {{"In", {0.13, -30}}, {"Mid", {0.175, 2}}, {"Out", {0.135, 32}}, {"Back", {0.045, 165}}},
        .wing = {.x = {0.175, 0.175, 0.175, 0.175}, .shoulder = {0.855, 0.105}, .elbow = {0.835, -0.07}, .wrist = {0.775, 0.05}, .tip = {0.76, -0.04}, .lie = V5{-80, -76, -70, -72, -76}},
      },
      .ways = runs(),
      .trunk = {{0.235, 0.015, 0.08, 0.08, 0.088}, {0.15, 0, 0.146, 0.126, 0.146}, {0, 0, 0.176, 0.138, 0.164}, {-0.15, 0.01, 0.156, 0.116, 0.138}, {-0.26, 0.03, 0.094, 0.076, 0.082}}, .stern = {0.055, 0.05},
      .neck = {0.112, 0.086, 0.074, 0.068, 0.066, 0.056}, .skull = {0.03, 0.04, 0.056, 0.052, 0.088, 6}, .cheek = {-0.012, 0.078, 0.05, 0.046, 0.068, 8},
      .head = 1.14, .eye = 0.0158, .thigh = {0.09, 0.115}, .drum = V2{0.04, 0.046}, .bare = 0.55, .shank = 0.0275, .toe = 0.0215, .knob = 1.3, .wing = {0.14, 0.17, 0.2, 0.2, 0.16}, .wide = 0.036, .tail = 0.3,
    }},
    // the tallest there ever was, and nobody ever told it about wings
    {"moa", {
      .joints = {
        .body = {0.8, -0.04}, .hips = {0.765, -0.185}, .chest = {0.835, 0.085},
        .neck = {{0.895, 0.19}, {0.93, 0.275}, {0.995, 0.342}, {1.085, 0.368}, {1.18, 0.355}, {1.27, 0.328}}, .head = {1.33, 0.335}, .jaw = {1.32, 0.378}, .beak = {1.275, 0.478},
        .eye = {0.0285, 1.35, 0.374},
        .tail = {{0.715, -0.305}, {0.65, -0.38}},
        .leg = {.x = 0.1, .foot = 0.105, .hip = {0.7, -0.06}, .knee = {0.585, 0.065}, .hock = {0.32, -0.055}, .ball = {0.038, 0.0}},
        .toes = {{"In", {0.125, -30}}, {"Mid", {0.16, 2}}, {"Out", {0.13, 34}}, {"Back", {0.04, 165}}},
        .wing = {.x = {0.17, 0.17, 0.17, 0.17}, .shoulder = {0.87, 0.1}, .elbow = {0.86, 0.06}, .wrist = {0.85, 0.08}, .tip = {0.845, 0.06}, .lie = V5{-80, -76, -70, -72, -76}},
      },
      .ways = runs(),
      .trunk = {{0.24, 0.0, 0.08, 0.08, 0.088}, {0.15, 0, 0.142, 0.128, 0.146}, {0, 0.006, 0.18, 0.15, 0.172}, {-0.15, 0.012, 0.17, 0.138, 0.156}, {-0.27, 0.01, 0.11, 0.092, 0.1}}, .stern = {0.06, 0.055},
      .neck = {0.108, 0.078, 0.06, 0.05, 0.045, 0.042, 0.041, 0.031}, .skull = {0.01, 0.026, 0.0325, 0.028, 0.048, 6}, .cheek = {-0.004, 0.052, 0.0275, 0.0215, 0.034, 10},
      .head = 1.36, .eye = 0.0116, .thigh = {0.094, 0.115}, .drum = V2{0.046, 0.05}, .bare = 0.86, .shank = 0.0325, .toe = 0.0235, .knob = 1.12, .wing = {0.03, 0.03, 0.03, 0.03, 0.03}, .wide = 0.012, .tail = 0.08,
    }},
  };
}
const Family& kin() { static const Family all(builds()); return all; }
bool is(const Rec<Str>& options, std::initializer_list<std::string_view> b) { return includes(b, std::string_view(options["build"])); }

// ---- the bill ----------------------------------------------------------------------------------------------------------------------------------
struct Bill : BillLine {
  /** Where the colour of its end begins. */
  double tip = 0.8;
};
double end(double f, double from, double e = 2.2) { return sqrt(max(0, 1 - pow(clamp((f - from) / (1 - from), 0, 1), e))); }
Bill makeBill(const Traits& t) {
  const BirdJoints& j = kin().jointsOf(t);
  const double hs = kin().headOf(t);
  const Build& B = kin().buildOf(t);
  const Str& kind = t.options["bill"];
  const auto [ty, tz] = j.beak;
  const V3 c{0, j.head[0] + (B.cheek[0] - 0.004) * hs, j.head[1] + (B.cheek[1] - 0.014) * hs};
  const double dy = ty - c[1], dz = tz - c[2];
  const auto to = [&](double f, double side = 0) { return V3{0, c[1] + dy * f + dz * side, c[2] + dz * f - dy * side}; };
  Bill b;
  if (kind == "probe") {
    // straight as a knitting needle, with the nostrils at the end where the worms are
    b.line = {c, to(0.3, 0.03), to(0.65, 0.03), to(1)};
    b.wide = taper(0.021 * hs, 0.006 * hs, 0.95, 0.55), b.high = taper(0.018 * hs, 0.005 * hs, 0.95, 0.5), b.low = taper(0.013 * hs, 0.004 * hs, 0.95, 0.5);
    b.nostril = {0.93, 0.5, 0.012 * hs}, b.tip = 0.9, b.lower = 0.965;
  } else if (kind == "hook") {
    b.line = {c, to(0.3, 0.1), to(0.55, 0.115), to(0.78, 0.1), to(0.95, 0.02), to(1.0, -0.12)};
    b.wide = [=](double f) { return hs * (lerp(0.044, 0.026, smoothstep(0, 0.55, f)) + 0.012 * smoothstep(0.55, 0.8, f)) * end(f, 0.76); };
    b.high = [=](double f) { return hs * (lerp(0.042, 0.026, smoothstep(0, 0.45, f)) + 0.016 * smoothstep(0.5, 0.76, f)) * end(f, 0.82); };
    b.low = [=](double f) { return hs * (0.021 + 0.009 * sin(PI * f)) * end(f, 0.74); };
    b.lower = 0.86, b.ridge = 0.85, b.keel = 0.8, b.nostril = {0.42, 0.55, 0.022 * hs}, b.tip = 0.62, b.cuts = {0.62}, b.rows = 26;
  } else if (kind == "axe") {
    b.line = {c, to(0.25, 0.03), to(0.55, 0.045), to(0.8, 0.03), to(0.97, -0.05), to(1.03, -0.17)};
    b.wide = [=](double f) { return hs * lerp(0.044, 0.02, smoothstep(0, 0.8, f)) * end(f, 0.8); };
    b.high = [=](double f) { return hs * (0.066 + 0.012 * sin(PI * clamp(f * 1.3, 0, 1)) - 0.02 * smoothstep(0.6, 1, f)) * end(f, 0.76, 2); };
    b.low = [=](double f) { return hs * lerp(0.036, 0.022, f) * end(f, 0.74); };
    b.lower = 0.85, b.ridge = 1.05, b.keel = 0.8, b.nostril = {0.2, 0.68, 0.026 * hs}, b.tip = 0.7, b.cuts = {0.7}, b.rows = 26;
  } else if (kind == "wedge") {
    b.line = {c, to(0.4, 0.05), to(0.75, 0.045), to(1)};
    b.wide = taper(0.0245 * hs, 0.008 * hs, 0.88, 0.8), b.high = taper(0.024 * hs, 0.0075 * hs, 0.88, 0.8), b.low = taper(0.0145 * hs, 0.006 * hs, 0.88, 0.8);
    b.nostril = {0.5, 0.5, 0.02 * hs}, b.tip = 0.8;
  } else {
    // broad and flat, round at its end: a shoehorn
    const double g = is(t.options, {"chick"}) ? 1.35 : 1;
    b.line = {c, to(0.4, 0.035), to(0.75, 0.04), to(0.95, 0.0), to(1, -0.05)};
    b.wide = [=](double f) { return hs * g * lerp(0.0265, 0.0185, smoothstep(0, 0.6, f)) * end(f, 0.72); };
    b.high = [=](double f) { return hs * g * lerp(0.0185, 0.011, smoothstep(0, 0.5, f)) * end(f, 0.86); };
    b.low = [=](double f) { return hs * g * lerp(0.0125, 0.0085, f) * end(f, 0.8); };
    b.slim = 0.95, b.ridge = 0.75, b.nostril = {0.42, 0.45, 0.02 * hs}, b.tip = 0.82, b.cuts = {0.82};
  }
  return b;
}
const Bill& billOf(const Traits& t) { return t.kept.get<Bill>([&] { return makeBill(t); }); }

// ---- what it does its own way -------------------------------------------------------------------------------------------------------------------
/** How many degrees its beak points down as it stands: so much up again and it lies flat. */
double droops(const APose& p) {
  const BirdInfo& b = birdOf(p.skel);
  const YZ& head = b.joints.head;
  return (atan2(head[0] - b.beak[1], b.beak[2] - head[1]) * 180) / PI;
}
struct Laid { double left = 0, up = 0, lift = 0; };
/** Down on the ground with its neck laid out along it, `k` of the way: how it hides, and how it sleeps. */
void laid(APose& p, const A& a, double k, const Laid& o = {}) {
  brood(p, a, smoothstep(0, 0.7, k), 0);
  p.sink -= 0.05 * p.lie;
  p.up -= 4 * k;
  reach(p, a, -19 + o.lift, 0.94, smoothstep(0.1, 1, k), {.up = droops(p) * 0.9 + o.up, .left = o.left});
}
/** Its trot with the trunk carried still, lower by `down`. */
Gait trot(const A& a, double down) {
  Gait g = a.gaits["trot"];
  g.carry = orElse(g.carry, 0) - down;
  g.bend = 0;
  g.nod = {};
  return g;
}
/** So many blows of it, each from its own time on: the sum of `one` over them. */
template <class T, class F> double all(std::initializer_list<T> at, F one) { double s = 0; for (const T& b : at) s = s + one(b); return s; }

OwnClips own() {
  return {
    // great strides, the trunk still between them, the head carried like a glass that is full
    {"Run", clip("Sprint", "move", "trot", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 1);
      p.up -= 5;
      stride(p, trot(a, 0.13), u);
      tread(p);
      p.turn(p.skel.names[0], 0, 4 * wave(u + 0.25));
      neckTo(p, a.L, headOn(p, a, {.up = 0.0 + 0.02 * wave(u * 2), .ahead = 0.16 + 0.02 * wave(u * 2 + 0.25)}, 0.45), {.up = level(a) + 2 * wave(u * 2 + 0.1)});
      wings(p, a, {.spread = 0.2 + 0.06 * wave(u * 2), .raise = 16 + 9 * wave(u * 2 + 0.1)});
      p.tail({.up = 10 + 6 * wave(u * 2 + 0.3), .left = 6 * wave(u)});
    })},
    // a hard turn at full speed, and back again: one wing out as a rudder, the whole of it leaning in
    {"Swerve", clip("Swerve", "tricks", "trot", true, [](APose& p, double t, double q, const A& a) {
      carried(p, a, 1);
      // (`q` is one of its four strides, `u` all of them)
      const double u = t / a.length, s = wave(u), k = abs(s);
      p.up -= 6;
      stride(p, trot(a, 0.17), q);
      tread(p);
      p.roll -= 15 * s;
      p.left += 13 * s;
      p.x -= 0.1 * s;
      p.shift("L", {.out = -0.13 * s * 1}).shift("R", {.out = -0.13 * s * -1});
      neckTo(p, a.L, headOn(p, a, {.up = -0.03, .ahead = 0.12, .left = 0.13 * s}, 0.45), {.up = level(a), .left = 22 * s, .tilt = -11 * s});
      wings(p, a, {.spread = 0.2 + 0.75 * max(0, s), .raise = 16 + 50 * max(0, s) + 5 * wave(q * 2), .sweep = -8 * k}, 'L');
      wings(p, a, {.spread = 0.2 + 0.75 * max(0, -s), .raise = 16 + 50 * max(0, -s) + 5 * wave(q * 2), .sweep = -8 * k}, 'R');
      p.tail({.up = 12, .left = -16 * s});
    }, {.strides = 4})},
    // forward and down, as nobody expects who only knows horses
    {"Kick", clip("Kick forward", "fight", 1.5, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double on = hold(t, 0.02, 0.24, 0.98, 1.3), cock = hold(t, 0.12, 0.4, 0.42, 0.56), hit = hold(t, 0.44, 0.56, 0.62, 0.84);
      over(p, a, on);
      p.up += 11 * cock + 15 * hit;
      p.y -= 0.08 * cock;
      p.z -= 0.05 * cock - 0.1 * hit;
      dangling(p, "R", hold(t, 0.1, 0.32, 0.8, 1.12), {lerp(82, 88, hit), lerp(-34, 66, hit), lerp(72, 54, hit), lerp(74, 118, hit)}, 3);
      toes(p, {.grip = 24 * cock - 9 * hit}, 'R');
      p.leg("L", {.tip = 8 * hit});
      neckTo(p, a.L, headOn(p, a, {.up = -0.06 * cock + 0.02 * hit, .ahead = -0.14 * cock - 0.06 * hit}, 0.7), {.up = level(a) - 4 * hit});
      wings(p, a, {.spread = 0.62 * hold(t, 0.12, 0.46, 0.72, 1.15), .raise = 52 * hold(t, 0.12, 0.46, 0.72, 1.15), .bend = 8 * hit});
      p.jaw(20 * hold(t, 0.4, 0.5, 0.7, 0.9));
      p.tail({.up = 14 * on - 8 * hit});
      p.blink(blinks(t, 0.6));
    }, {.into = "Idle", .marks = {{"strike", 0.56}}})},
    {"HideHead", clip("Hide its head", "feel", 5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // flat on the ground, neck and all, a heap that nobody will look at twice; one eye goes up to see
      const double peek = hold(t, 2.5, 2.7, 3.4, 3.55);
      laid(p, a, 1, {.left = darts(t, {{0, 0}, {2.7, 24}, {3.05, -22}, {3.4, 0}}, 0.12), .up = 5 * peek, .lift = 9 * peek});
      p.breathe(u * 5, 0.7);
      wings(p, a, {.raise = 4 + 1.2 * wave(u * 10)});
      p.tail({.up = -4 + 2.5 * wave(u * 15)});
      p.blink(max(hold(t, 0, 0.1, 2.3, 2.6), hold(t, 3.4, 3.5, 4.9, 5)) * 0.85);
    })},
    // on its hocks, rocking, one wing thrown up and then the other, the head swung from shoulder to shoulder
    {"Strut", clip("Show off its feathers", "tricks", 3.4, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      const double s = wave(u), c = wave(u + 0.25);
      brood(p, a, 1, 0);
      p.sink -= 0.1;
      p.up += 6;
      p.roll += 9 * s;
      p.left += 7 * c;
      const double big = is(a.options, {"ostrich", "rhea", "dodo", "terror"}) ? 1 : 0.5;
      wings(p, a, {.spread = 0.9 * big, .raise = big * (74 + 30 * s), .sweep = 8 * c, .bend = 8 * c, .pitch = -52 * big}, 'L');
      wings(p, a, {.spread = 0.9 * big, .raise = big * (74 - 30 * s), .sweep = 8 * c, .bend = -8 * c, .pitch = -52 * big}, 'R');
      neckTo(p, a.L, headOn(p, a, {.up = -0.18 + 0.05 * abs(c), .ahead = -0.16, .left = -0.34 * s}), {.up = level(a) + 8, .left = -30 * s, .tilt = 26 * s});
      p.tail({.up = 22, .left = 12 * c});
      p.blink(0.35);
    })},
    {"FallAsleep", clip("Lay its neck down", "rest", 2.8, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double nod = hold(t, 0.1, 0.8, 0.86, 1), k = ramp(t, 1.1, 2.5);
      const Vec3 at = headOn(p, a, {.up = -0.2, .ahead = -0.1});
      brood(p, a, 1, 0);
      p.sink -= 0.05;
      neckTo(p, a.L, at, {}, 1 - smoothstep(0, 0.2, k));
      p.neck({.up = -14 * nod}).head({.up = -10 * nod});
      p.up -= 4 * k;
      // (in a bow ahead and down, not through its own breast)
      reach(p, a, lerp(50, -19, smoothstep(0, 1, k)), lerp(0.7, 0.94, k), smoothstep(0, 0.35, k), {.up = droops(p) * 0.9 * k});
      wings(p, a, {.raise = 4});
      p.blink(keys(t, {{0, 0}, {0.7, 0.9}, {1, 0.1}, {2.2, 1}}));
    }, {.into = "Sleep"})},
    {"Sleep", clip("Sleep with its neck along the ground", "rest", 5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      laid(p, a, 1);
      p.breathe(u, 1.6);
      wings(p, a, {.raise = 4 + 1.5 * wave(u) + 4 * hold(t, 3.4, 3.5, 3.55, 3.8)});
      p.tail({.up = 1.5 * wave(u)});
      p.blink(1);
    })},
    // three booms with its mouth shut, out of a neck like a bellows
    {"Call", clip("Boom", "voice", 3.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const std::initializer_list<V2> at{{0.55, 0.22}, {1.1, 0.22}, {1.65, 0.75}};
      const double k = hold(t, 0.05, 0.5, 2.9, 3.5), n = all(at, [&](const V2& b) { return hold(t, b[0], b[0] + 0.12, b[0] + b[1], b[0] + b[1] + 0.24); }), swell = all(at, [&](const V2& b) { return hold(t, b[0] - 0.24, b[0] - 0.02, b[0], b[0] + 0.1); });
      p.up -= 5 * k;
      p.y -= 0.03 * n;
      neckTo(p, a.L, headOn(p, a, {.up = -0.13 * k - 0.07 * n + 0.05 * swell, .ahead = 0.12 * k + 0.03 * n - 0.05 * swell}), {.up = level(a) - 24 * k - 6 * n});
      p.spine({.arch = 6 * n - 4 * swell});
      wings(p, a, {.spread = 0.12 * k + 0.12 * n, .raise = 13 * k + 12 * n});
      p.tail({.up = 12 * k + 6 * n});
      p.blink(0.6 * n);
    }, {.into = "Idle", .marks = {{"call", 0.6}}})},
  };
}
OwnClips calls() {
  return {
    {"Hiss", clip("Hiss", "voice", 2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.05, 0.4, 1.35, 1.9);
      p.up -= 6 * k;
      neckTo(p, a.L, headOn(p, a, {.up = -0.16 * k, .ahead = 0.32 * k + 0.02 * wave(t * 8) * k}), {.up = level(a) + 5 * k, .tilt = 5 * wave(t * 1.4) * k});
      p.jaw(26 * hold(t, 0.35, 0.48, 1.25, 1.45) + 1.5 * k * wave(t * 13));
      wings(p, a, {.spread = 0.3 * k, .raise = 26 * k});
      p.blink(0.25 * k);
    }, {.into = "Idle", .marks = {{"call", 0.45}}})},
    // a drum somewhere inside, and it stands up straight not to spill it
    {"Drum", clip("Drum", "voice", 3.2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.05, 0.5, 2.6, 3.1), n = all({0.5, 0.85, 1.2, 1.5, 1.78, 2.04, 2.28}, [&](double b) { return hold(t, b, b + 0.05, b + 0.09, b + 0.2); });
      p.up += 9 * k;
      neckTo(p, a.L, headOn(p, a, {.up = 0.13 * k - 0.045 * n, .ahead = -0.04 * k + 0.02 * n}), {.up = level(a) - 9 * k - 4 * n});
      p.spine({.arch = 3 * n});
      p.jaw(4 * n);
      p.tail({.up = -5 * n});
      p.blink(0.35 * n);
    }, {.into = "Idle", .marks = {{"call", 0.52}}})},
    // so low that it is felt and not heard: the head goes down between its feet and all its feathers tremble
    {"Rumble", clip("Rumble", "voice", 3.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.1, 0.9, 2.5, 3.2), n = hold(t, 0.95, 1.15, 2.2, 2.5);
      p.up -= 14 * k;
      p.y -= 0.06 * k;
      neckTo(p, a.L, headOn(p, a, {.up = -0.72 * k, .ahead = 0.2 * k}), {.up = level(a) - 62 * k});
      p.roll += 1.3 * n * wave(t * 11);
      p.spine({.arch = 9 * k + 1.2 * n * wave(t * 11 + 0.3)});
      p.tail({.left = 5 * n * wave(t * 11 + 0.2)});
      p.jaw(7 * n);
      p.blink(0.7 * n);
    }, {.into = "Idle", .marks = {{"call", 1.1}}})},
    // its own name, again and again, each time a little higher, the bill straight up
    {"Whistle", clip("Whistle its name", "voice", 3.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.05, 0.5, 2.9, 3.4);
      double n = 0;
      int i = 0;
      for (const double b : {0.55, 1.0, 1.45, 1.9, 2.35}) n = n + (0.7 + 0.1 * i++) * hold(t, b, b + 0.12, b + 0.24, b + 0.36);
      p.up += 16 * k + 5 * n;
      p.y += 0.06 * k + 0.03 * n;
      neckTo(p, a.L, headOn(p, a, {.up = 0.3 * k + 0.08 * n, .ahead = -0.1 * k}), {.up = 58 * k + 12 * n});
      p.jaw(15 * n);
      p.blink(0.5 * n);
    }, {.into = "Idle", .marks = {{"call", 0.6}}})},
    {"Coo", clip("Coo", "voice", 2.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.05, 0.4, 2.1, 2.5), n = hold(t, 0.45, 0.62, 0.8, 1.0) + 1.2 * hold(t, 1.15, 1.35, 1.75, 2.0);
      p.up += 7 * k - 5 * n;
      neckTo(p, a.L, headOn(p, a, {.up = 0.08 * k - 0.24 * n, .ahead = 0.06 * n}), {.up = level(a) + 12 * k - 34 * n, .left = 7 * wave(t * 0.6) * k});
      p.jaw(8 * n);
      p.spine({.arch = 7 * n});
      wings(p, a, {.raise = 12 * n});
      p.tail({.up = 10 * k, .left = 9 * wave(t * 3) * k});
      p.blink(0.7 * n);
    }, {.into = "Idle", .marks = {{"call", 0.55}}})},
    // drawn back, thrown forward, and wide enough to see what it had for breakfast
    {"Scream", clip("Scream", "voice", 2.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double back = hold(t, 0.05, 0.5, 0.56, 0.72), n = hold(t, 0.58, 0.74, 1.7, 2.1);
      p.up += 12 * back - 8 * n;
      p.leg("R", {.ahead = 0.0}).leg("L", {.up = 0.12 * hold(t, 0.4, 0.5, 0.5, 0.6) + 0.1 * hold(t, 1.95, 2.1, 2.1, 2.3), .ahead = 0.16 * hold(t, 0.4, 0.6, 1.9, 2.3)});
      neckTo(p, a.L, headOn(p, a, {.up = 0.12 * back - 0.05 * n, .ahead = -0.24 * back + 0.42 * n}), {.up = level(a) - 12 * back + 24 * n, .tilt = 3 * n * wave(t * 9)});
      p.jaw(38 * n + 2 * n * wave(t * 15));
      wings(p, a, {.spread = 0.75 * n, .raise = 20 * back + 54 * n + 4 * n * wave(t * 9)});
      p.tail({.up = 18 * n});
      p.blink(0.3 * n);
    }, {.into = "Idle", .marks = {{"call", 0.72}}})},
    {"Peep", clip("Peep", "voice", 1.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.05, 0.3, 1.2, 1.5), n = all({0.3, 0.6, 0.9, 1.1}, [&](double b) { return hold(t, b, b + 0.06, b + 0.1, b + 0.18); });
      neckTo(p, a.L, headOn(p, a, {.up = 0.24 * k + 0.05 * n, .ahead = 0.05 * k}), {.up = 24 * k + 6 * n});
      p.jaw(20 * n);
      p.y += 0.03 * n;
    }, {.into = "Idle", .marks = {{"call", 0.32}}})},
    // down to its nostrils, which are at the end of it
    {"Probe", clip("Probe for worms", "eat", 4.4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double deep = hold(t, 0.5, 0.75, 1.0, 1.25) + hold(t, 1.5, 1.8, 2.7, 3.0), left = darts(t, {{0, 0}, {1.25, 0.1}, {3.1, -0.08}, {4.1, 0}}, 0.25), wig = hold(t, 1.8, 1.95, 2.5, 2.7);
      beakTo(p, a.L, 1, 0.1 - 0.19 * deep, 24 + 9 * deep, {.ahead = 1, .left = left, .look = left * 60 + 6 * wig * wave(t * 4)});
      over(p, a, 0.3 * wave(u));
      p.up -= 3 * deep;
      p.jaw((4 + 4 * wave(t * 5)) * hold(t, 3.0, 3.1, 3.6, 3.8));
      p.tail({.left = 6 * wave(u * 3)});
      p.blink(blinks(t, 1.3, 3.2));
    })},
    // up on its toes, and all of its head comes down
    {"Hammer", clip("Hammer with its beak", "fight", 1.7, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double up = hold(t, 0.05, 0.5, 0.58, 0.74), hit = hold(t, 0.6, 0.78, 0.92, 1.35);
      p.up += 13 * up - 10 * hit;
      p.leg("*", {.tip = 14 * up}).leg("L", {.up = 0.1 * hold(t, 0.2, 0.35, 0.4, 0.55), .ahead = 0.16 * hold(t, 0.2, 0.55, 1.1, 1.5)});
      if (up > 0) neckTo(p, a.L, headOn(p, a, {.up = 0.16, .ahead = -0.26}), {.up = level(a) + 26}, up);
      beakTo(p, a.L, hit, 0.16, 74, {.ahead = 0.9});
      p.jaw(22 * hold(t, 0.35, 0.55, 0.7, 0.78));
      wings(p, a, {.spread = 0.6 * up + 0.3 * hit, .raise = 58 * up + 26 * hit});
      p.tail({.up = 20 * hit - 6 * up});
      p.blink(blinks(t, 0.78));
    }, {.into = "Idle", .marks = {{"strike", 0.78}}})},
  };
}
OwnClips clips() {
  OwnClips all = folded(0.05);
  all.take(alive(own()));
  for (const Str name : {"TakeOff", "Fly", "Glide", "Soar", "Land", "Perch"}) all[name] = std::nullopt;
  return all;
}
const AnimalClip& voice(std::string_view name) { static const OwnClips all = alive(calls()); return *all.at(name); }
/** A breed's clips; with no wings to flap it does not flap them. */
OwnClips bare(std::string_view call, const OwnClips& rest = {}) {
  OwnClips all{{"Call", voice(call)}, {"FlapStand", std::nullopt}};
  all.take(rest);
  return all;
}

// ---- its colours -------------------------------------------------------------------------------------------------------------------------------
/** The bare skin, and the hair where there are no plumes: a lock has the colour of the place it grows on. */
void paintSkin(Spot& p, const RGBs& c, const Traits& t, bool bare) {
  const Str &pat = t.pattern, &b = t.options["build"];
  const bool neck = p.part == "neck", head = p.part == "head" || p.on == "lid", lock = p.on == "lock", trunk = p.part == "trunk";
  const auto [x, y, z, ey, ez] = kin().onHead(p, t);
  const auto [up, on] = kin().inside(t, p.y, p.z);
  p.set(trunk ? c["coat"] : p.part == "thigh" ? c["thigh"] : neck ? c["neck"] : c["head"]);
  if (trunk) p.mix(c["breast"], 1 - edge(up, -0.05 + 0.02 * (noise(p.x, p.y, p.z, 0.03, 4) - 0.5), 0.035));
  if (pat == "striped") {
    // pyjamas: four dark lines along the back and down the neck, a bar over the brow
    const double a = atan2(abs(p.x), trunk ? up + 0.04 : 0.001 - p.nz);
    const auto line = [&](double q, double w) { return 1 - edge(abs(a - q), w, 0.05); };
    if (trunk) p.mix(c["dark"], 0.95 * max(line(0, 0.13), line(0.62, 0.12), line(1.2, 0.12)) * edge(up, -0.075, 0.02));
    if (neck) p.mix(c["dark"], 0.9 * max(line(0.05, 0.3), line(1.1, 0.24)) * (1 - edge(p.nz, 0.35, 0.1)));
    if (head) p.mix(c["dark"], 0.9 * max(1 - edge(x, 0.011, 0.004), 1 - edge(abs(x - 0.044), 0.0085, 0.003)) * edge(ey, 0.012, 0.006) * (1 - edge(z, 0.1, 0.01)));
    if (lock) p.tone(0.94 + 0.14 * noise(p.x, p.y, p.z, 0.02, 7));
    return;
  }
  if (neck && bare) {
    // wrinkled skin with a thin down on it; feathered again below, where a white collar may be
    p.tone(0.93 + 0.1 * noise(p.x * 0.7, p.y * 2.4, p.z, 0.02, 3));
    if (pat == "collared") p.mix(c["dark"], 0.95 * (1 - edge(p.s, 0.3 + 0.03 * sin(p.round * 0.07), 0.02))).mix(c["dark"], 0.8 * edge(-p.nz, 0.5, 0.1));
    else p.mix(c["light"], 0.9 * (1 - edge(abs(p.s - 0.235), 0.028, 0.01))).mix(c["coat"], 1 - edge(p.s, 0.2, 0.015));
  }
  if (neck && b == "emu") p.mix(c["dark"], 0.85 * edge(noise(p.x * 1.2, p.y * 0.35, p.z * 1.2, 0.012, 3), 0.5, 0.12)).mix(c["coat"], 1 - edge(p.s, 0.3 + 0.05 * noise(p.x, 0, p.z, 0.02, 1), 0.06));
  if (neck && b == "cassowary") {
    p.mix(c["light"], 0.6 * edge(p.s, 0.72, 0.12) * edge(p.nz, -0.2, 0.3)).mix(c["crown"], edge(-p.nz, 0.35, 0.08) * (1 - edge(p.s, 0.72, 0.03))).mix(c["skin"], edge(-p.nz, 0.6, 0.1) * (1 - edge(p.s, 0.55, 0.05)));
    p.tone(0.88 + 0.2 * noise(p.x, p.y * 1.6, p.z, 0.012, 3)).mix(c["coat"], 1 - edge(p.s, 0.25, 0.02));
  }
  if (neck && b == "dodo") p.mix(c["breast"], 0.7 * p.under(-10, 50));
  if (neck && b == "terror") p.mix(c["light"], edge(p.nz, 0.45, 0.12)).mix(c["dark"], 0.85 * (1 - edge(abs(p.nz - 0.4), 0.09, 0.05)) * edge(noise(p.x, p.y * 0.4, p.z, 0.02, 4), 0.35, 0.1));
  if (head) {
    if (b == "emu" || b == "ostrich" || b == "rhea") p.mix(c["crown"], 0.85 * edge(ey, 0.013 + 0.02 * smoothstep(0.02, 0.06, z), 0.004) * edge(noise(p.x * 1.3, p.y, p.z * 0.4, 0.01, 2), 0.32, 0.12));
    if (b == "dodo") p.mix(c["skin"], edge(z, 0.012 - 0.35 * max(0, y), 0.006));
    if (b == "terror") {
      const double r = hypot((ez - 0.006) / 0.042, (ey + 0.004) / 0.026);
      p.mix(c["skin"], 0.95 * (1 - edge(r, 1, 0.08))).mix(c["dark"], 0.9 * (1 - edge(abs(r - 1.05), 0.1, 0.05)));
    }
    if (b == "cassowary") p.mix(c["neck"], 0.85 * edge(-ey, 0.012, 0.008));
    if (b == "moa" || b == "kiwi") p.mix(c["light"], 0.45 * edge(ez, -0.005, 0.02));
    p.mix(c["dark"], 0.35 * (1 - edge(hypot(ez, ey), 0.021, 0.006)));
  }
  if (p.part == "thigh" && bare && !lock) {
    p.tone(0.92 + 0.12 * noise(p.x, p.y, p.z, 0.03, 3)).mix(c["skin"], 0.35 * edge(noise(p.x, p.y, p.z, 0.05, 6), 0.55, 0.15));
    p.mix(up < -0.05 ? c["breast"] : c["coat"], 1 - edge(p.s, 0.26 + 0.04 * noise(p.x, p.y, p.z, 0.02, 9), 0.02));
  }
  if (lock || (t.options["coat"] == "hair" && p.part != "head" && !(neck && (b == "emu" || b == "cassowary")))) {
    const double n = noise(p.x * 1.4, p.y * 1.4, p.z * 1.4, 0.014, 5);
    if (pat == "streaked") p.mix(c["dark"], 0.7 * edge(n, 0.62, 0.06)).mix(c["light"], 0.55 * (1 - edge(n, 0.33, 0.06)));
    p.tone(0.9 + 0.2 * noise(p.x, p.y, p.z, 0.03, 8));
    if (trunk) p.tone(1 - 0.18 * edge(-on, 0.2, 0.06));
  }
  if (p.on == "lid") p.tone(0.86);
}
void paintBill(Spot& p, const Barb& b, const RGBs& c, const Traits& t) {
  const bool low = b.kind == "billLow";
  const double tip = billOf(t).tip, back = 1 - abs(b.u);
  const Str& kind = t.options["bill"];
  p.set(c["beak"]);
  if (kind == "hook") p.mix(c["beakTip"], edge(b.v, tip, 0.03)).tone(1 - 0.16 * edge(sin(b.v * 44 + abs(b.u) * 3), 0.55, 0.3) * (b.v < 0.58 ? 1 : 0));
  else if (kind == "axe") p.mix(c["beakTip"], edge(b.v + 0.12 * back, tip + 0.08, 0.03)).mix(c["crown"], 0.8 * (1 - edge(b.v, 0.13, 0.03)) * (low ? 0 : edge(back, 0.4, 0.1)));
  else p.mix(c["beakTip"], 0.85 * edge(b.v, tip, 0.03));
  p.tone(low ? 0.9 : 1 + 0.08 * back).tone(1 - 0.24 * edge(abs(b.u), 0.93, 0.05));
}
void paintPlume(Spot& p, const Barb& b, const RGBs& c, const Traits& t) {
  const double up = kin().inside(t, p.y, p.z)[0], e = abs(b.u);
  const Str& kind = b.kind;
  p.set(kind == "white" ? c["plume"] : kind == "cover" ? c["cover"] : kind == "tailplume" || kind == "tail" ? c["tail"] : kind == "mane" ? c["crown"] : kind == "wing" ? c["cover"] : c["coat"]);
  if (kind == "plume") p.mix(c["breast"], 1 - edge(up, -0.05, 0.03));
  // the shaft, and barbs that have come apart: darker between the locks
  const double v = p.c[0] + p.c[1] + p.c[2];
  const bool pale = v > 1.75, dark = v < 0.6;
  if (t.pattern == "barred" && (kind == "tail" || kind == "white" || kind == "cover" || (kind == "plume" && up > -0.05))) p.mix(kind == "plume" ? c["dark"] : c["light"], 0.85 * edge(sin(b.v * (kind == "tail" ? 26 : 13) + 0.5), 0.35, 0.2) * edge(b.v, 0.2, 0.05));
  if (kind == "tail" || kind == "mane") return drawn(p, b);
  p.tone(1 + (dark ? 0.5 : 0.1) * edge(b.v, 0.72, 0.1) - (pale ? 0.12 : 0.18) * edge(e, 0.85, 0.05) - 0.16 * (1 - edge(b.v, 0.2, 0.1)));
  if (e < 0.05) {
    if (dark) p.mix({0.6, 0.62, 0.7}, 0.2);
    else p.tone(0.86);
  }
  if (t.options["build"] == "dodo") p.tone(0.97 + 0.08 * noise(p.x, p.y, p.z, 0.04, 3));
}
void paint(Spot& p, const RGBs& c, const Traits& t) {
  if ((p.part == "shank" || p.part == "toe") && p.on.empty()) {
    const double knob = 1 - edge(abs(p.y - kin().jointsOf(t).leg.hock[0]), 0.045, 0.015);
    scales(p, c["legs"], c["scale"], 0.024);
    p.mix(c["joint"], 0.7 * knob);
    p.on = "skin";
    return;
  }
  const Barb* b = barb(p);
  if (b && (b->kind == "bill" || b->kind == "billLow")) return paintBill(p, *b, c, t);
  if (b) return paintPlume(p, *b, c, t);
  paintSkin(p, c, t, is(t.options, {"ostrich", "rhea"}));
}

// ---- its feathers ------------------------------------------------------------------------------------------------------------------------------
void plumed(Kit& k, const Str& b, double fl) {
  const bool small = b == "dodo", terror = b == "terror";
  plumes(k, "plume", {
    .from = -0.25, .to = small ? 0.19 : 0.21, .rows = small ? 9 : 8, .n = small ? 7 : 6, .round = 145,
    .len = [&](double f, double q) { return (small ? 0.105 : terror ? 0.14 : lerp(0.2, 0.15, f)) * (0.55 + 0.45 * fl) * (1 - 0.6 * hold(f, 0.12, 0.3, 0.9, 1) * hold(q, 0.24, 0.36, 0.72, 0.86)); },
    .wide = small ? 0.034 : terror ? 0.036 : 0.05, .lift = small ? 0.1 : 0.17, .curl = small ? 0.1 : 0.24,
  });
  // the breast runs up into the neck, and over the hams where they are not bare
  const double up = terror ? 0.97 : small ? 0.72 : b == "rhea" ? 0.95 : 0.24, eye = k.j("LeftEye")[2], head = k.j("Head")[2];
  hair(k, [&](const ShagAt& q) {
    if (q.part == "neck" && q.s < up) return 1.0;
    if (terror && q.part == "head" && q.z < eye - 0.02) return 0.9;
    if (small && q.part == "head" && q.z < head + 0.012) return 0.9;
    return (small || terror) && q.part == "thigh" && q.s < 0.86 ? 1.0 : 0.0;
  }, {.len = (small ? 0.05 : b == "rhea" ? 0.042 : 0.062) * (0.6 + 0.4 * fl), .wide = small ? 0.012 : 0.0125, .gap = small ? 0.026 : 0.03, .droop = 0.1, .rise = 0.16, .back = 0.35});
}
void locks(Kit& k, const Build& B, const Str& b, double fl) {
  const bool kiwi = b == "kiwi", moa = b == "moa";
  const double len = (kiwi ? 0.085 : 0.15) * (0.5 + 0.5 * fl), top = b == "cassowary" ? 0.2 : b == "emu" ? 0.34 : 0.94, hs = kin().headOf(k.traits);
  const V3 eye = k.j("LeftEye"), jaw = k.j("Jaw");
  const double brow = k.j("Head")[1];
  hair(k, [](const ShagAt& q) { return q.part == "trunk" ? 1 : 0; }, {.len = len, .wide = kiwi ? 0.0105 : 0.0145, .gap = kiwi ? 0.0235 : 0.033, .droop = 0.4, .rise = 0.26, .back = kiwi ? 0.8 : 0.7});
  hair(k, [&](const ShagAt& q) { return q.part == "thigh" && q.s < (moa ? 1 : 0.92) ? 1 : 0; }, {.len = len * (moa ? 0.7 : 0.55), .wide = 0.0125, .gap = kiwi ? 0.026 : 0.034, .droop = 0.2, .rise = 0.2, .back = 0.35});
  hair(k, [&](const ShagAt& q) { return q.part == "neck" && q.s < top ? 1 : 0; }, {.len = len * (kiwi ? 0.6 : 0.42), .wide = 0.0105, .gap = kiwi ? 0.023 : 0.028, .droop = 0.1, .rise = 0.18, .back = 0.5});
  if (b == "emu") hair(k, [&](const ShagAt& q) { return q.part == "neck" && q.s >= top && q.s < 0.97 ? 0.75 : q.part == "head" && q.z < eye[2] - 0.022 && q.y > brow ? 1 : 0; }, {.len = 0.05, .wide = 0.0042, .gap = 0.019, .droop = 0.05, .rise = 0.34, .back = 0.8});
  if (kiwi || moa) hair(k, [&](const ShagAt& q) { return q.part == "head" && q.z < eye[2] + (kiwi ? 0.012 : -0.012) && hypot(abs(q.x) - eye[0], q.y - eye[1], q.z - eye[2]) > B.eye * hs * 2 ? 1 : 0; }, {.len = 0.038, .wide = 0.0085, .gap = 0.02, .droop = 0.05, .rise = 0.16, .back = 1.2});
  // whiskers to feel with where it cannot see
  if (kiwi) k.sides([&](int s) {
    for (int i = 0; i < 6; i++) {
      const Vec3 a(s * (0.02 + 0.0035 * (i % 3)), jaw[1] + 0.006 * (i - 2), jaw[2] + 0.022), d = Vec3(s * (0.55 + 0.1 * (i % 3)), 0.28 - 0.16 * i, 0.75).normalize();
      k.spike("whisker", {a, a.clone().addScaledVector(d, 0.05), a.clone().addScaledVector(d, 0.095).add({0, -0.012, 0})}, 0.0013, k.on("Head"), {.tip = 0.4, .cols = 4});
    }
  });
}
void down(Kit& k, const Build& B, double hs, const BillLine& S) {
  const V3 eye = k.j("LeftEye");
  const double front = S.line[0][2] + 0.01, low = k.j("Head")[1] + 0.03 * hs;
  ShagOptions o{.len = 0.044 * k.b("fluff"), .wide = 0.014, .thick = 0.6, .droop = 0.1, .gap = 0.0245, .rise = 0.38, .way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.2, -0.5, -0.9); }, .vary = 0.9};
  k.shag([](const ShagAt& q) { return q.part == "trunk" || (q.part == "neck" && q.s < 0.9) ? 1 : q.part == "thigh" ? 0.85 : 0; }, o);
  o.len = 0.034, o.wide = 0.012, o.gap = 0.0225, o.rise = 0.3;
  o.way = [low](const Vec3& p, const Vec3& n) { return Vec3(n.x * 0.2, p.y < low ? -0.6 : 0, -0.9); };
  k.shag([&](const ShagAt& q) { return q.part == "head" && hypot(abs(q.x) - eye[0], q.y - eye[1], q.z - eye[2]) > B.eye * hs * 1.7 && q.z < front ? 1 : 0; }, o);
}
int piece(double w) { return min(3, static_cast<int>(floor(w))); }
double five(const V5& a, double w) { const int i = piece(w); return lerp(a[i], a[i + 1], w - i); }
/** A wing that steers and shows off and does not fly: great loose plumes on the hand and the forearm, shorter dark ones over them. */
void plumedWing(Kit& k, const Build& B) {
  const V5 lie = birdOf(k.skel).rest.quills;
  const double wl = k.b("wings") * (0.6 + 0.4 * k.b("fluff")), W = B.wide, far = k.detail < 0.65 ? 0.6 : 1;
  V5 long_ = B.wing;
  for (double& l : long_) l = l * wl;
  const auto few = [&](int n) { return static_cast<int>(max(3, fx::round(n * far))); };
  wrap(k, B, 0, [&] { k.sides([&](int s, const Str& side) {
    const List<Vec3> J = mapped(List<Str>{"Arm", "Forearm", "Hand", "Quill4", "Quill5"}, [&](const Str& n) { return v3(k.j(side + n)); });
    const auto quill = [&](int i) { return side + "Quill" + std::to_string(i); };
    const auto put = [&](std::string_view kind, double w, double len, double wide, double layer, double sd) {
      const int i = piece(w);
      const double u = w - i, a = five(lie, w) * (PI / 180);
      const Vec3 d(0, -cos(a), sin(a)), r = J[i].clone().lerp(J[i + 1], u).add({s * layer, 0, 0}).addScaledVector(d, -0.012);
      const List<Vec3> line = mapped(Doubles{0, 0.35, 0.7, 1}, [&](double v) { return r.clone().addScaledVector(d, len * v * (1 - 0.12 * v)).add({s * len * (0.05 * sin(PI * v) + 0.16 * v * v * v), -len * 0.14 * v * v, 0}).clone(); });
      const Skin skin = u ? k.skel.skin({{quill(i + 1), 1 - u}, {quill(i + 2), u}}) : k.skel.skin({{quill(i + 1), 1 - u}});
      loose(k, kind, {.line = line, .out = {double(s), 0.2, 0}, .wide = wide, .skin = skin, .i = w / 4, .seed = sd, .rows = 11, .flat = 0.3});
    };
    const int n = few(10), m = few(9), q = few(7);
    for (int i = 0; i < n; i++) { const double w = lerp(3.95, 1.1, double(i) / (n - 1)); put("white", w, five(long_, w) * (i % 2 ? 1 : 0.86), W * 0.92, 0.03 + 0.001 * i, i * 5); }
    for (int i = 0; i < m; i++) put("cover", lerp(3.6, 0.4, double(i) / (m - 1)), long_[2] * 0.5, W * 0.85, 0.042 + 0.001 * i, i * 7 + 40);
    for (int i = 0; i < q; i++) put("cover", lerp(3.0, 0.1, double(i) / (q - 1)), long_[2] * 0.36, W * 0.8, 0.053, i * 3 + 80);
    struct Limb { int a, b; Str bone; };
    for (const Limb& l : {Limb{0, 1, "Arm"}, Limb{1, 2, "Forearm"}, Limb{2, 4, "Hand"}}) k.coat("~wing~0~0.3~0.4", [&](Sink& S) { sweep(S, {J[l.a], J[l.a].clone().lerp(J[l.b], 0.5), J[l.b]}, 0.018, k.on(side + l.bone), {.cols = 7, .caps = true}); });
  }); });
}
void tailOf(Kit& k, const Build& B, const Str& kind) {
  const double tl = B.tail * k.b("tail");
  const auto [at, y, z] = k.j("Tail1");
  const Skin skin = k.on("Tail1");
  if (kind == "fan") return tailFan(k, {.n = 11, .len = [&](double m) { return tl * (1.05 - 0.3 * m * m); }, .wide = 0.036, .open = 20, .tent = 24, .tip = 0.35, .droop = 0.06, .coverts = 2});
  const bool curls = kind == "curls";
  const int n = kind == "plumes" ? 15 : curls ? 7 : 0;
  for (int i = 0; i < n; i++) {
    const double u = mod(i * 0.618, 1) * 2 - 1, f = double(i) / n, l = tl * (0.85 + 0.3 * mod(i * 0.37, 1));
    const Vec3 a(u * 0.05, y + 0.045 * (1 - f), z + 0.01 - 0.02 * f), d = (curls ? Vec3(u * 0.55, 1.0 - 0.25 * f, -0.55) : Vec3(u * 0.85, 0.75 - 0.75 * f, -1)).normalize();
    const List<Vec3> line = mapped(Doubles{0, 0.35, 0.7, 1}, [&](double v) { return a.clone().addScaledVector(d, l * v).add(curls ? Vec3(0, -l * 0.42 * v * v * v, l * (0.05 * v + 0.75 * v * v)) : Vec3(0, l * (0.18 * v - 0.5 * v * v), -l * 0.06 * v)).clone(); });
    loose(k, "tailplume", {.line = line, .out = curls ? Pt(u * 0.4, 0.25, -1) : Pt(u * 0.5, 1, 0.25), .wide = curls ? 0.03 : 0.036, .skin = skin, .i = f, .seed = double(i * 11), .rows = 11, .flat = 0.3});
  }
}
/** What it has on its brow: a casque of horn, or a mane that stands up when it means it. */
void headgear(Kit& k, double hs, const Str& kind) {
  const auto h = k.local("Head", hs);
  if (kind == "casque") {
    // a blade, high over the brow and leaning back, thick at its foot
    constexpr int n = 11;
    const List<Vec3> line = filled(n + 1, [&](int i) { const double f = double(i) / n; return v3(h(0, 0.02 + 0.092 * f, 0.034 - 0.022 * f - f * f * 0.012)); });
    sweep(k.sink("casque"), line, [&](double f) { const double e = sqrt(max(0.0004, 1 - pow(f, 3.2))); return Girth((0.0165 * (1 - 0.55 * f)) * e * hs, 0.05 * (1 - 0.32 * f) * e * hs); }, k.on("Head"), {.cols = k.n(16), .caps = true, .up = X});
  }
  if (kind == "mane") for (int i = 0; i < 30; i++) {
    const double f = double(i) / 29, u = mod(i * 0.618, 1) * 2 - 1, l = lerp(0.13, 0.19, sin(PI * f)) * hs;
    const Vec3 r = f < 0.5 ? v3(h(u * 0.02, 0.078 - 0.03 * f, 0.02 - 0.1 * f)) : k.flesh.onto(v3(k.j("Head")).lerp(v3(k.j(k.skel.roles.neck[1])), (f - 0.5) * 1.5).add({u * 0.02, 0.01, -0.12})).p, d = Vec3(u * 0.45, 1 - 0.9 * f, -0.85).normalize();
    const List<Vec3> line = mapped(Doubles{0, 0.4, 0.75, 1}, [&](double v) { return r.clone().addScaledVector(d, l * v).add({0, -l * 0.3 * v * v, 0}).clone(); });
    feather(k, "mane", {.line = line, .out = {u, 1, 0.5}, .wide = 0.017 * hs, .tip = 0.7, .cup = 0.3, .fine = 1, .skin = k.skinAt(r), .i = f});
  }
}

// ---- itself ------------------------------------------------------------------------------------------------------------------------------------
Skel skeleton(const Traits& t) {
  Skel s = kin().skeleton(t);
  if (t.options["build"] != "cassowary") return s;
  // two drops of red from the front of the throat
  const List<Str>& n = s.roles.neck;
  const V3 at = s.j(n.back());
  const double* wide = t.body.find("neckwide");
  s.pair("Wattle", n[n.size() - 2], {0.0125, at[1] - 0.005, at[2] + 0.041 * (0.75 + 0.25 * (wide ? *wide : 1))});
  return dangle(std::move(s), {{"Wattle", 1}});
}
void flesh(Kit& k) {
  const Traits& t = k.traits;
  const Str& b = t.options["build"];
  k.flesh.cell = b == "chick" || b == "kiwi" ? 0.0135 : 0.0145;
  figure(k, kin().buildOf(t), kin().headOf(t), {.brow = b == "terror" ? 1.9 : b == "kiwi" ? 0 : 1.15});
}
void parts(Kit& k) {
  const Traits& t = k.traits;
  const Build& B = kin().buildOf(t);
  const Rec<Str>& o = t.options;
  const Str &b = o["build"], &coat = o["coat"];
  const bool chick = b == "chick", terror = b == "terror", round = chick || b == "kiwi";
  const double hs = kin().headOf(t), fl = k.b("fluff"), r = B.eye * hs, l = k.b("lashes");
  const V3 dir{1, 0.04, terror ? 0.7 : chick ? 0.5 : 0.42};
  const Bill& S = billOf(t);
  k.eye({.at = k.j("LeftEye"), .r = r, .dir = dir, .iris = round ? 0.96 : 0.94, .pupil = round ? 0.8 : terror ? 0.34 : b == "ostrich" ? 0.56 : 0.46, .lid = terror ? 30.0 : chick ? 6 : b == "ostrich" ? 12 : 18, .slant = terror ? -22.0 : b == "cassowary" ? -12 : 5, .rim = 0.28, .glint = 0.28});
  if (l > 0.05) lashes(k, r, dir, {.n = chick ? 5 : 7, .len = 0.95 * l});
  bill(k, S);
  claws(k, terror ? 0.045 : b == "ostrich" ? 0.022 : 0.032, B.toe * 0.62, terror ? 0.3 : 0.35);
  if (b == "cassowary") k.sides([&](int, const Str& side) {
    const Vec3 at = v3(k.j(side + "TipIn")), d = at.clone().sub(v3(k.j(side + "Toe"))).setY(0).normalize(), a = at.clone().addScaledVector(d, 0.03);
    k.spike("claw", {a, a.clone().addScaledVector(d, 0.05).add({0, 0.004, 0}), a.clone().addScaledVector(d, 0.1).add({0, -0.012, 0})}, 0.0125, k.on(side + "TipIn"), {.tip = 0.08});
  });
  if (coat == "plumes") plumed(k, b, fl);
  else if (coat == "down") down(k, B, hs, S);
  else locks(k, B, b, fl);
  if (o["wings"] == "plumes") plumedWing(k, B);
  if (o["wings"] == "quills") k.sides([&](int s, const Str& side) {
    for (int i = 0; i < 5; i++) {
      const Vec3 w = v3(k.j(side + "Hand")).lerp(v3(k.j(side + "Quill5")), double(i) / 4);
      const Onto out = k.flesh.onto(w);
      const Vec3 a = out.p.clone().addScaledVector(out.n, -0.01), d = Vec3(s * 0.42, -0.34 - 0.1 * i, -0.8).normalize();
      const double n = 0.17 - 0.012 * i;
      k.spike("spine", {a, a.clone().addScaledVector(d, n * 0.5).addScaledVector(out.n, 0.025), a.clone().addScaledVector(d, n).add({0, -0.03, 0})}, 0.0045, k.on(side + "Hand"), {.tip = 0.25});
    }
  });
  tailOf(k, B, o["tail"]);
  headgear(k, hs, o["horn"]);
  if (k.skel.has("LeftWattle")) k.sides([&](int, const Str& side) {
    const Vec3 a = v3(k.j(side + "Wattle"));
    k.spike("wattle", {a.clone().add({0, 0.012, -0.012}), a.clone().add({0, -0.035, 0.012}), a.clone().add({0, -0.095, 0.004})}, 0.0155, k.on(side + "Wattle"), {.tip = 0.75, .cols = 10, .flat = 0.6});
  });
  places(k, coat == "hair" ? V2{0.045, 0.012} : V2{0.04, 0.006});
}

// ---- its wardrobe ------------------------------------------------------------------------------------------------------------------------------
void cap(Kit& k) {
  const HatPlace P = hatOn(k, 1.02, {.up = -0.42, .tilt = -7});
  const double r = P.r;
  const Skin& s = P.s;
  const List<V2> prof = filled(11, [](int i) { const double q = (double(i) / 10) * PI * 0.5; return V2{max(0.001, 1.09 * pow(cos(q), 0.62)), 1.12 * pow(sin(q), 0.95)}; });
  for (int i = 0; i < 4; i++) lathe(k.sink(i % 2 ? "quarter" : "cap"), prof, P.m, s, {.cols = 9, .arc = V2{(i * PI) / 2, ((i + 1) * PI) / 2}});
  for (int i = 0; i < 4; i++) {
    const double q = (i * PI) / 2;
    k.cord("cap", filled(6, [&](int j) { const auto [a, y] = prof[j * 2]; return P(cos(q) * a * 1.01, y * 1.01, sin(q) * a * 1.01); }), r * 0.03, s, {.cols = 5});
  }
  loop(k, "peak", hoop(P, 1.09, 0.02), {r * 0.045, r * 0.1}, s, UP);
  k.bead("button", P(0, 1.13, 0), {r * 0.13, r * 0.07, r * 0.13}, s, {.rows = 5, .cols = 9});
  // the peak: stitched, bent down at its sides, with something under it as well
  const auto peak = [&](double g, int sign) {
    const Vec3 way = P(0, 1, 0).sub(P(0, 0, 0)).multiplyScalar(sign);
    sheet(k.sink("peak"), 6, 16, [&](double u, double v, Vec3& out) {
      const double q = lerp(-0.86, 0.86, u), l = 1.05 + 1.0 * v * pow(cos(q * 1.1), 0.55);
      out = P(sin(q) * l * (1 - 0.1 * v), 0.05 - 0.12 * v * v - 0.22 * v * q * q + g, cos(q) * l);
    }, [&] { return s; }, way);
  };
  peak(0.035, 1);
  peak(-0.035, -1);
  k.cord("peak", filled(15, [&](int i) { const double q = lerp(-0.86, 0.86, double(i) / 14), l = 1.05 + 1.0 * pow(cos(q * 1.1), 0.55); return P(sin(q) * l * 0.9, 0.05 - 0.12 - 0.22 * q * q, cos(q) * l); }), r * 0.05, s, {.cols = 6});
  chinStrap(k, "strap", P(1.05, 0.0, 0.1), r * 0.07, "pin");
  tuckAway(k, P.m);
}
void saddle(Kit& k) {
  const auto T = trunk(k);
  const double L = k.b("length"), w = k.need("saddle").r, top = min(0.24, w * 1.35), t = 0.006, near = 0.075;
  const List<V3> line = mapped(Doubles{-0.125, -0.07, -0.01, 0.05, 0.1}, [&](double z) { return T(0, 0.03 * w, z * L * (w / 0.17)); });
  const Sheet G = k.cover("cloth", line, {.reach = [&](double f) { return top * (1 - 0.12 * abs(f - 0.5)); }, .off = 0.03, .thick = t, .hang = false, .hem = "trim"});
  List<Vec3> pts;
  for (const auto& row : G) pts.insert(pts.end(), row.begin(), row.end());
  press(k, [&](const Vec3& p) { return std::any_of(pts.begin(), pts.end(), [&](const Vec3& q) { return q.distanceToSquared(p) < near * near; }) ? 1 : -1; }, {"plume", "cover", "white", "body", "covert", "lesser", "tertial", "secondary", "fluff"});
  // a number on each side, sewn on
  const int rows = static_cast<int>(G.size()) - 1, across = static_cast<int>(G[0].size()), mid = (across - 1) / 2;
  const auto on = [&](int side, double f, double d) {
    const double r = clamp(f, 0, 1) * rows, c = mid - side * d * mid;
    const int i = min(rows - 1, static_cast<int>(floor(r))), j = min(across - 2, static_cast<int>(floor(c)));
    const Vec3 p = G[i][j].clone().lerp(G[i + 1][j], r - i).lerp(G[i][j + 1].clone().lerp(G[i + 1][j + 1], r - i), c - j), n = k.flesh.normal(p.x, p.y, p.z);
    return RingPoint{p.clone().addScaledVector(n, t), n};
  };
  const auto off = [](const RingPoint& e, double by) { return e.p.clone().addScaledVector(e.n, by); };
  k.sides([&](int s) {
    const double c = 0.6, h = 0.27, q = 0.2, back = 0.3;
    sheet(k.sink("patch"), 6, 8, [&](double u, double v, Vec3& out) { out = off(on(s, back + (u * 2 - 1) * q, c + (v * 2 - 1) * h), 0.004); }, [&](const Vec3& p) { return k.trunkAt(p); }, [&](const Vec3& p) { return k.flesh.normal(p.x, p.y, p.z); });
    // (a seven, so that it reads the same from wherever it goes by too fast)
    const List<RingPoint> at = mapped(List<V2>{{-0.62, -0.6}, {-0.2, -0.62}, {0.58, -0.6}, {0.25, -0.05}, {-0.1, 0.68}}, [&](const V2& e) { return on(s, back - e[0] * s * q * 0.85, c + e[1] * h * 0.9); });
    for (const int a : {0, 2}) {
      List<Vec3> run, out;
      for (int i = 0; i < 7; i++) {
        const double e = lerp(a, a + 2, double(i) / 6);
        const int m = min(a + 1, static_cast<int>(floor(e)));
        run.push_back(at[m].p.clone().lerp(at[m + 1].p, e - m).addScaledVector(at[m].n, 0.005)), out.push_back(at[m].n);
      }
      ribbonOn(k, "number", run, out, w * 0.11, 0.003, k.trunkAt);
    }
  });
  // the saddle: a seat, two little flaps, a girth round everything, stirrups short
  const Vec3 seat = G[static_cast<int>(fx::round(rows * 0.62))][mid], z = G[rows][mid].clone().sub(G[0][mid]).normalize(), up = Vec3().crossVectors(z, X).normalize();
  const Skin B = k.on("Body");
  bale(k, "leather", upright(seat.clone().addScaledVector(up, w * 0.07), up, 1, z), {w * 0.36, w * 0.1, w * 0.48}, B, 0.75, [](Vec3& p) { p.y += 0.75 * p.z * p.z - 0.55 * p.x * p.x - 0.1; p.x *= 1 - 0.36 * max(0, p.z); });
  k.sides([&](int s) {
    const RingPoint f0 = on(s, 0.64, 0.12), f1 = on(s, 0.72, 0.34), f2 = on(s, 0.75, 0.52), g0 = on(s, 0.68, 0.23), g1 = on(s, 0.74, 0.44);
    ribbonOn(k, "pad", {off(f0, 0.006), off(g0, 0.006), off(f1, 0.006), off(g1, 0.006), off(f2, 0.006)}, {f0.n, f0.n, f1.n, f1.n, f2.n}, [&](double f) { return w * lerp(0.4, 0.3, f); }, 0.007, [&] { return B; });
    const RingPoint a = on(s, 0.72, 0.28), b = on(s, 0.77, 0.88);
    const Vec3 hang = off(b, 0.03).add({0, -w * 0.12, 0});
    ribbonOn(k, "strap", {off(a, 0.016), on(s, 0.75, 0.6).p.addScaledVector(b.n, 0.018), hang}, {a.n, b.n, b.n}, w * 0.075, 0.004, [&] { return B; });
    buckle(k, "metal", {on(s, 0.735, 0.42).p.addScaledVector(b.n, 0.021), b.n}, w * 0.12, UP, B);
    // the iron: a bow and a bar to stand on
    const auto iron = [&](double q) { return Vec3(hang.clone().add({0, -w * 0.13, 0}).addScaledVector(z, sin(q) * w * 0.13).add({0, cos(q) * w * 0.13, 0})); };
    k.cord("metal", mapped(Doubles{-2.3, -1.4, -0.5, 0, 0.5, 1.4, 2.3}, iron), w * 0.018, B, {.cols = 6});
    k.cord("metal", {iron(-2.3), iron(-2.3).lerp(iron(2.3), 0.5), iron(2.3)}, Girth(w * 0.018, w * 0.045), B, {.cols = 6, .up = UP});
  });
  const List<RingPoint> g = k.strap("strap", T(0, 0, 0.03 * L), v3(T(0, 0, 1)).sub(v3(T(0, 0, 0))), {.wide = w * 0.2, .thick = 0.005, .off = 0.026, .arc = V2{62, 298}});
  buckle(k, "metal", g[static_cast<int>(fx::round(double(g.size()) * 0.3))], w * 0.22, UP);
}
void boa(Kit& k) {
  const NeckRing c0 = neckRing(k, 0.12), c1 = neckRing(k, 0.34);
  const double far = k.detail < 0.65 ? 0.5 : 1, len = max(0.055, k.need("hat").r * 1.05), L = k.b("length");
  const auto T = trunk(k);
  // once and a half round the neck, one end down the breast and one over the shoulder
  const auto turn = [&](double q) {
    const double f = q / (TAU * 1.5), r = lerp(c0.r, c1.r, f) + 0.014;
    const Vec3 up = c0.ahead.clone().lerp(c1.ahead, f).normalize(), z = Vec3(0, 0, 1).addScaledVector(up, -up.z).normalize(), x = Vec3().crossVectors(up, z);
    return Vec3(c0.at.clone().lerp(c1.at, f).addScaledVector(z, cos(q) * r).addScaledVector(x, sin(q) * r));
  };
  const List<Vec3> breast = mapped(Doubles{0.4, 0.9, 1.35}, [&](double d) { const Onto e = k.flesh.onto(T(0.045 + 0.02 * d, 0.02 - 0.09 * d, 0.24 * L)); return e.p.clone().addScaledVector(e.n, 0.018); });
  const List<Vec3> side = mapped(Doubles{0.3, 0.7, 1.1}, [&](double d) { const Onto e = k.flesh.onto(T(-0.12 - 0.05 * d, 0.1 - 0.06 * d, 0.17 * L - 0.07 * d)); return e.p.clone().addScaledVector(e.n, 0.03); });
  const List<Vec3> all = listOf<Vec3>(breast[2], breast[1], breast[0], filled(13, [&](int i) { return turn((double(i) / 12) * TAU * 1.5); }), side);
  const Curve c = curve(all);
  const int n = static_cast<int>(fx::round(62 * far));
  k.cord("boa", all, 0.012, k.skinAt, {.cols = 6});
  for (int i = 0; i < n; i++) for (int j = 0; j < 4; j++) {
    const double f = (i + double(j) / 4) / n, q = i * 2.4 + j * 1.6, l = len * (0.8 + 0.4 * mod(i * 0.618 + j * 0.37, 1));
    const Vec3 p = c(f), t = c(min(1, f + 0.01)).sub(c(max(0, f - 0.01))).normalize(), y = Vec3(0, 1, 0).addScaledVector(t, -t.y).normalize(), x = Vec3().crossVectors(t, y);
    Vec3 d = x.clone().multiplyScalar(cos(q)).addScaledVector(y, sin(q));
    const Vec3 away = k.flesh.onto(p).n;
    // (what would go into the bird lies along it instead)
    if (d.dot(away) < -0.15) d.addScaledVector(away, -d.dot(away) * 1.25).normalize();
    k.lock(p, d.addScaledVector(t, 0.25), {.len = l, .wide = len * 0.2, .thick = 0.42, .droop = 0.28, .flat = t, .skin = k.skinAt(p), .sink = (i + j) % 4 ? "boa" : "tip", .belly = 0.62});
  }
}
void necklaces(Kit& k) {
  const bool long_ = k.skel.roles.neck.size() > 3;
  const int n = long_ ? 9 : 4;
  const double from = long_ ? 0.2 : 0.36, to = long_ ? 0.78 : 0.62;
  const Str kinds[] = {"gold", "beads", "red", "gold", "blue", "beads", "gold", "white", "red"}, strung[] = {"red", "white", "blue"};
  for (int i = 0; i < n; i++) {
    const NeckRing a = neckRing(k, lerp(from, to, double(i) / (n - 1)));
    const double thin = max(0.0055, a.r * (long_ ? 0.2 : 0.15));
    const Skin skin = k.skinAt(a.at.clone().add({0, 0, a.r}));
    const List<Vec3> ring = mapped(k.ring(a.at, a.ahead, 24, thin * 0.85), [](const RingPoint& q) { return q.p; });
    const Str& kind = kinds[i];
    flat(k, ring, a.r * 0.7);
    if (kind != "beads") {
      loop(k, kind, ring, {thin, thin * 1.15}, skin, a.ahead);
      if (kind == "gold") for (const int e : {-1, 1}) loop(k, "gold", mapped(ring, [&](const Vec3& p) { return p.clone().addScaledVector(a.ahead, e * thin * 1.35); }), thin * 0.45, skin);
      continue;
    }
    const Curve c = curve(listOf<Vec3>(ring, ring[0]));
    const int m = static_cast<int>(max(10, fx::round((a.r * TAU) / (thin * 2.1))));
    for (int j = 0; j < m; j++) k.bead(strung[j % 3], c(double(j) / m), thin * 1.12, skin, {.rows = 5, .cols = 8});
  }
  // the lowest one has something on it
  const NeckRing a = neckRing(k, from);
  const RingPoint f = k.ring(a.at, a.ahead, 24, 0.008)[12];
  const Skin s = k.skinAt(f.p);
  const double r = a.r * 0.36;
  k.bead("gold", f.p.clone().add({0, -r * 0.9, 0}).addScaledVector(f.n, r * 0.3), {r, r, r * 0.28}, s, {.rows = 8, .cols = 14, .turn = facing(f.n)});
  k.bead("blue", f.p.clone().add({0, -r * 0.9, 0}).addScaledVector(f.n, r * 0.55), {r * 0.5, r * 0.5, r * 0.2}, s, {.rows = 6, .cols = 10, .turn = facing(f.n)});
}
void shoes(Kit& k) {
  const Named<V2> all = birdOf(k.skel).joints.toes;
  const Build& B = kin().buildOf(k.traits);
  const auto [bx, by, bz] = k.j("LeftToe");
  const double R = B.shank, top = by + R * 3.4, T = max(B.toe, 0.012);
  for (const auto& l : cloth(k, "shoe", 0.0065, [&](const Vec3& p, std::string_view part) { return part == "shank" || part == "toe" ? top - p.y : -0.02; })) hem(k, "edge", l, 0.0062);
  for (const auto& l : cloth(k, "sock", 0.004, [&](const Vec3& p, std::string_view part) { return part == "shank" ? min(top + R * 2.2 - p.y, p.y - top + 0.012) : -0.02; })) if (l[0].p.y > top + R) hem(k, "sock", l, 0.0056);
  k.sides([&, x = bx, y0 = by, z = bz](int s, const Str& side) {
    for (const auto& toe : all) {
      const Str& n = toe.first;
      const double len = toe.second[0], a = (toe.second[1] * PI) / 180;
      const Vec3 ahead(sin(a) * s, 0, cos(a)), across(cos(a) * s, 0, -sin(a));
      const auto at = [&](double v, double y) { return Vec3(Vec3(x * s, y, z).addScaledVector(ahead, len * v)); };
      const Fn<Skin(const Vec3&)> chain = k.chain({side + "Toe", side + "Toe" + n, side + "Tip" + n});
      // a sole as long as the toe, thicker at its ball, and the line between it and the cloth
      const auto wide = [&](double v) { return T * 1.5 * sqrt(max(0.05, 1 - pow(abs(v * 2 - 1), 5))) * (n == "Mid" ? 1.12 : 1); };
      sweep(k.sink("sole"), filled(11, [&](int i) { return at(lerp(-0.12, 0.98, double(i) / 10), T * 0.3); }), [&](double f) { return Girth(T * 0.36, wide(f)); }, chain, {.cols = 10, .caps = true, .up = UP});
      sweep(k.sink("edge"), filled(11, [&](int i) { return at(lerp(-0.11, 0.97, double(i) / 10), T * 0.72); }), [&](double f) { return Girth(T * 0.12, wide(f) * 1.03); }, chain, {.cols = 10, .caps = true, .up = UP});
      // stripes over it, and laces up the front of the long one
      if (n == "Back") continue;
      for (const double v : n == "Mid" ? Doubles{0.56, 0.66, 0.76} : Doubles{0.52, 0.66}) {
        List<Vec3> arc = filled(9, [&](int i) { const double g = lerp(-1.25, 1.25, double(i) / 8); return k.flesh.hit(at(v, T * 0.9), across.clone().multiplyScalar(sin(g)).add({0, cos(g), 0}), 0.2).value_or(at(v, T)); });
        const Vec3 o = at(v, T * 0.9);
        const List<Vec3> out = mapped(arc, [&](const Vec3& p) { return p.clone().sub(o).normalize(); });
        for (size_t i = 0; i < arc.size(); i++) arc[i].addScaledVector(out[i], 0.0065);
        ribbonOn(k, "stripe", arc, out, len * 0.055, 0.0025, chain);
      }
    }
    const auto ankle = [&](double y) { return k.flesh.hit({x * s, y, z - 0.004}, {0, 0, 1}, 0.3).value_or(Vec3(x * s, y, z + R)); };
    const Skin sk = k.on(side + "Toe");
    for (int i = 0; i < 4; i++) {
      const Vec3 p = ankle(lerp(y0 + R * 0.9, top - R * 0.5, double(i) / 3)).add({0, 0, 0.008});
      k.cord("lace", {p.clone().add({-R * 0.75, 0, -R * 0.3}), p.clone().add({0, R * 0.12, 0}), p.clone().add({R * 0.75, 0, -R * 0.3})}, R * 0.13, sk, {.cols = 5});
    }
    const Vec3 p = ankle(top - R * 0.3).add({0, 0, 0.012});
    for (const int e : {1, -1}) k.cord("lace", {p, p.clone().add({e * R * 0.9, R * 0.5, R * 0.3}), p.clone().add({e * R * 1.25, -R * 0.3, R * 0.3}), p.clone().add({e * R * 0.2, -R * 0.1, R * 0.1})}, R * 0.11, sk, {.cols = 5});
  });
}
List<WearDef> wardrobe() {
  const List<Str> tall{"flamingo", "ostrich", "peacock"};
  return {
    {.id = "ostrich-cap", .label = "Racing cap", .about = "Four quarters of silk and a peak, for whoever rides itself.", .slot = "head",
     .channels = {{"cap", cloth_("#c73a34")}, {"quarter", cloth_("#f3ecd9")}, {"peak", cloth_("#23304f")}, {"strap", leather("#3a2a22")}, {"button", cloth_("#23304f")}, {"pin", metal("#d9b34a")}}, .for_ = tall, .build = cap},
    {.id = "ostrich-saddle", .label = "Racing saddle", .about = "A cloth with a number, a saddle the size of a slice of toast, and stirrups for the brave.", .slot = "back",
     .channels = {{"cloth", cloth_("#2c6f63")}, {"trim", cloth_("#e9c04a")}, {"patch", cloth_("#f4efe0")}, {"number", cloth_("#1f1d22")}, {"leather", leather("#6b3b22")}, {"pad", leather("#8a5230")}, {"strap", leather("#3a2a22")}, {"metal", metal("#c9c4b4")}}, .for_ = {"ostrich"}, .build = saddle},
    {.id = "ostrich-boa", .label = "Feather boa", .about = "Somebody else's feathers. It says so itself, and that they suit it better.", .slot = "neck",
     .channels = {{"boa", {"fur", "#e0559c"}}, {"tip", {"fur", "#f6a9cf"}}}, .for_ = tall, .build = boa},
    {.id = "ostrich-necklaces", .label = "Stack of necklaces", .about = "With a neck like that there is no need to choose.", .slot = "neck",
     .channels = {{"gold", metal("#e0b03c")}, {"red", plastic("#c8372f")}, {"blue", plastic("#2f7f9c")}, {"white", plastic("#f3ecd9")}}, .for_ = tall, .build = necklaces},
    {.id = "ostrich-shoes", .label = "Running shoes", .about = "Cut for as many toes as it has. The shoemaker had never seen the like.", .slot = "feet",
     .channels = {{"shoe", cloth_("#e8e4da")}, {"stripe", cloth_("#e2562f")}, {"sole", rubber("#2c2f38")}, {"edge", rubber("#f4f0e4")}, {"lace", cloth_("#2f7f9c")}, {"sock", knit("#e2562f")}}, .for_ = {"ostrich"}, .build = shoes},
  };
}

SpeciesDef ostrich() {
  Rec<ChannelLook> looks = BIRD_CHANNELS();
  looks.take({{"lash", {"leather", "lash"}}, {"casque", {"leather", "casque"}}, {"wattle", {"skin", "wattle"}}, {"spine", {"leather", "dark"}}, {"whisker", {.kind = "hair", .color = "dark", .ink = false}}});
  return {
    .id = "ostrich",
    .label = "Ostrich, emu and kiwi",
    .about = "Those who gave up flying and took up legs: ostrich, emu, rhea, cassowary and kiwi; and some who are only in books now.",
    .group = "savanna",
    .plan = "bird",
    .scale = 1.45,
    .sliders = {
      {"legs", {"Legs", 0.6, 1.35}},
      {"bulk", {"Bulk", 0.7, 1.35}},
      {"length", {"Length", 0.85, 1.2}},
      {"neck", {"Neck", 0.6, 1.35}},
      {"neckwide", {"Neck thickness", 0.8, 1.6}},
      {"head", {"Head", 0.75, 1.6}},
      {"bill", {"Beak", 0.6, 1.35}},
      {"stance", {"Stance", -10, 25, 0}},
      {"wings", {"Wings", 0.6, 1.5}},
      {"tail", {"Tail", 0.5, 1.6}},
      {"feet", {"Feet", 0.75, 1.4}},
      {"fluff", {"Feathers", 0.6, 1.5}},
      {"lashes", {"Lashes", 0, 2}},
    },
    .options = {
      {"build", {"Build", {"ostrich", "emu", "cassowary", "rhea", "chick", "kiwi", "dodo", "terror", "moa"}}},
      {"bill", {"Beak", {"flat", "wedge", "probe", "hook", "axe"}}},
      {"coat", {"Feathers", {"plumes", "hair", "down"}}},
      {"wings", {"Wings", {"plumes", "quills", "none"}}},
      {"tail", {"Tail", {"plumes", "curls", "fan", "none"}}},
      {"horn", {"On the head", {"none", "casque", "mane"}}},
    },
    .patterns = {"plain", "streaked", "striped", "collared", "barred"},
    .colors = {
      {"coat", "#26242a"}, {"breast", "#2b2830"}, {"plume", "#f4efe6"}, {"tail", "#efe6d8"}, {"cover", "#1f1d24"}, {"neck", "#d9a99a"}, {"head", "#d3a496"}, {"thigh", "#dba596"}, {"dark", "#1d1b20"}, {"light", "#efe6d8"},
      {"crown", "#3a332f"}, {"skin", "#c98f84"}, {"casque", "#8a7a5c"}, {"wattle", "#d0342c"}, {"eyes", "#4a2c1c"}, {"beak", "#d99a86"}, {"beakTip", "#b8685a"}, {"mouth", "#c96f6b"}, {"tongue", "#d98a80"}, {"legs", "#d99c8c"},
      {"joint", "#c9786c"}, {"scale", "#b0705e"}, {"claws", "#4a3a34"}, {"lash", "#1b181a"},
    },
    .breeds = {
      {"ostrich", {
        .label = "Ostrich cock", .about = "Black and white like a waiter, and faster than any of them.", .body = {{"lashes", 1.0}},
      }},
      {"hen", {
        .label = "Ostrich hen", .about = "The colour of the dust she lies in, with lashes to make up for it.", .size = 0.92, .body = {{"neck", 0.94}, {"bulk", 0.95}, {"lashes", 1.7}, {"wings", 0.9}},
        .colors = {
          {"coat", "#8f7a66"}, {"breast", "#a08b76"}, {"plume", "#cbb9a2"}, {"tail", "#c4b096"}, {"cover", "#7f6b58"}, {"neck", "#c7ab98"}, {"head", "#c2a592"}, {"thigh", "#cbb0a0"}, {"crown", "#6a5747"}, {"beak", "#b9a08e"},
          {"beakTip", "#8f7768"}, {"legs", "#b8a090"}, {"joint", "#a88a7a"}, {"scale", "#8a7060"},
        },
        .clips = {{"Call", voice("Hiss")}},
      }},
      {"emu", {
        .label = "Emu", .about = "Runs like a haystack that has remembered something.", .size = 0.92, .body = {{"lashes", 0.8}}, .options = {{"build", "emu"}, {"coat", "hair"}, {"wings", "none"}, {"tail", "none"}}, .pattern = "streaked",
        .colors = {
          {"coat", "#7d6650"}, {"breast", "#94795f"}, {"plume", "#8a725a"}, {"tail", "#6b5642"}, {"cover", "#6b5642"}, {"neck", "#6f93ab"}, {"head", "#5f7f94"}, {"thigh", "#7d6650"}, {"dark", "#2b2420"}, {"light", "#b59b7e"},
          {"crown", "#241f1f"}, {"skin", "#86b2c9"}, {"eyes", "#c8692e"}, {"beak", "#3a3436"}, {"beakTip", "#262224"}, {"legs", "#5a4a40"}, {"joint", "#6e5a4c"}, {"scale", "#3a2e28"}, {"claws", "#1f1a18"},
        },
        .clips = bare("Drum"),
      }},
      {"cassowary", {
        .label = "Cassowary", .about = "Blue neck, red wattles, a horn on its brow and no patience at all.", .size = 0.95, .body = {{"lashes", 0.6}}, .options = {{"build", "cassowary"}, {"bill", "wedge"}, {"coat", "hair"}, {"wings", "quills"}, {"tail", "none"}, {"horn", "casque"}}, .pattern = "collared",
        .colors = {
          {"coat", "#1f1d24"}, {"breast", "#28252e"}, {"plume", "#1b191f"}, {"tail", "#1b191f"}, {"cover", "#1b191f"}, {"neck", "#2f6fc0"}, {"head", "#5fb0d6"}, {"thigh", "#1f1d24"}, {"dark", "#141217"}, {"light", "#8fd0e6"},
          {"crown", "#d9482e"}, {"skin", "#e0632f"}, {"casque", "#9a8560"}, {"eyes", "#8a4a24"}, {"beak", "#2d2a2e"}, {"beakTip", "#1d1b1e"}, {"legs", "#8f8a70"}, {"joint", "#a39a78"}, {"scale", "#5a5642"}, {"claws", "#1b191a"},
        },
        .clips = bare("Rumble"),
      }},
      {"rhea", {
        .label = "Rhea", .about = "Grey and light on its feet, with a cloak of wings it wraps itself in.", .size = 0.82, .body = {{"lashes", 0.9}}, .options = {{"build", "rhea"}, {"wings", "plumes"}, {"tail", "none"}}, .pattern = "collared",
        .colors = {
          {"coat", "#9a948b"}, {"breast", "#d8d2c6"}, {"plume", "#8a857e"}, {"tail", "#c4beb2"}, {"cover", "#7d7871"}, {"neck", "#c9c2b6"}, {"head", "#bdb5a8"}, {"thigh", "#cfc6b8"}, {"dark", "#2a2729"}, {"light", "#efe9dd"},
          {"crown", "#2f2b2d"}, {"skin", "#b09a8c"}, {"eyes", "#7a4a2c"}, {"beak", "#b09a82"}, {"beakTip", "#7d6a58"}, {"legs", "#a89a86"}, {"joint", "#bba98f"}, {"scale", "#7a6c5a"}, {"claws", "#3a332e"},
        },
      }},
      {"chick", {
        .label = "Striped chick", .about = "Wears pyjamas for the first three months.", .size = 0.42, .body = {{"lashes", 0.6}}, .options = {{"build", "chick"}, {"coat", "down"}, {"wings", "none"}, {"tail", "none"}}, .pattern = "striped",
        .colors = {
          {"coat", "#e4cda0"}, {"breast", "#f0dfba"}, {"plume", "#e4cda0"}, {"tail", "#c9a870"}, {"cover", "#d4b982"}, {"neck", "#e6cc9a"}, {"head", "#e0c08a"}, {"thigh", "#ecd9b2"}, {"dark", "#54392a"}, {"light", "#f8edd2"},
          {"crown", "#8a5a38"}, {"skin", "#d8b48a"}, {"eyes", "#2a1c18"}, {"beak", "#b08a70"}, {"beakTip", "#8a6652"}, {"legs", "#b8a088"}, {"joint", "#a88c74"}, {"scale", "#8a7058"}, {"claws", "#5a4638"},
        },
        .clips = bare("Peep", {{"Strut", std::nullopt}, {"Kick", std::nullopt}}),
      }},
      {"kiwi", {
        .label = "Kiwi", .about = "Smells its supper through the end of its nose, and its nose is as long as it is.", .size = 0.3, .body = {{"lashes", 0}}, .options = {{"build", "kiwi"}, {"bill", "probe"}, {"coat", "hair"}, {"wings", "none"}, {"tail", "none"}}, .pattern = "streaked",
        .colors = {
          {"coat", "#7a5a3e"}, {"breast", "#94714f"}, {"plume", "#7a5a3e"}, {"tail", "#5e4430"}, {"cover", "#5e4430"}, {"neck", "#8a6a4c"}, {"head", "#9a7a5a"}, {"thigh", "#8a6a4c"}, {"dark", "#3a281c"}, {"light", "#b8936a"},
          {"crown", "#7a5a3e"}, {"skin", "#c9a488"}, {"eyes", "#1f1714"}, {"beak", "#ead2b4"}, {"beakTip", "#d9b496"}, {"legs", "#c9a08a"}, {"joint", "#b98c78"}, {"scale", "#99705e"}, {"claws", "#4a3630"},
        },
        .manner = {.graze = 24}, .clips = bare("Whistle", {{"Probe", voice("Probe")}, {"Strut", std::nullopt}}), .gaits = {{"walk", {.curl = 14, .tip = 9}}, {"stalk", {.curl = 10, .tip = 5}}, {"trot", {.time = 0.66, .stride = 2.3, .lift = 0.34, .curl = 22, .tip = 14}}},
      }},
      {"dodo", {
        .label = "Dodo", .about = "Trusted everybody. Here it has nothing to worry about.", .size = 0.5, .body = {{"lashes", 0.5}}, .options = {{"build", "dodo"}, {"bill", "hook"}, {"wings", "plumes"}, {"tail", "curls"}},
        .colors = {
          {"coat", "#8d96a2"}, {"breast", "#b3b8bd"}, {"plume", "#ede6d0"}, {"tail", "#f3eee0"}, {"cover", "#7b8592"}, {"neck", "#7f8996"}, {"head", "#a9a39a"}, {"thigh", "#a3a9b0"}, {"dark", "#4a505a"}, {"light", "#dfe0de"},
          {"crown", "#7f8996"}, {"skin", "#c9b69a"}, {"eyes", "#e8b53a"}, {"beak", "#cdb88a"}, {"beakTip", "#4f5a48"}, {"mouth", "#c98a70"}, {"legs", "#e0a844"}, {"joint", "#d1973a"}, {"scale", "#a87a2e"}, {"claws", "#3a3228"},
        },
        .clips = {{"Call", voice("Coo")}, {"Swerve", std::nullopt}}, .gaits = {{"walk", {.curl = 20, .tip = 14}}, {"trot", {.time = 0.7, .stride = 2.0, .lift = 0.3, .curl = 30, .tip = 18}}},
      }},
      {"terror", {
        .label = "Terror bird", .about = "From long ago, when birds ate horses and not the other way round.", .size = 1.12, .body = {{"lashes", 0}}, .options = {{"build", "terror"}, {"bill", "axe"}, {"wings", "plumes"}, {"tail", "fan"}, {"horn", "mane"}}, .pattern = "barred",
        .colors = {
          {"coat", "#a35a34"}, {"breast", "#e3c79a"}, {"plume", "#5e3426"}, {"tail", "#7a4228"}, {"cover", "#6e3a26"}, {"neck", "#c4743e"}, {"head", "#d58a4a"}, {"thigh", "#b9683c"}, {"dark", "#2e1d1a"}, {"light", "#efd9ac"},
          {"crown", "#d8472e"}, {"skin", "#5f8f9c"}, {"eyes", "#f0c038"}, {"beak", "#e6b04a"}, {"beakTip", "#5a3a26"}, {"mouth", "#a8443c"}, {"tongue", "#c9605a"}, {"legs", "#c99a4a"}, {"joint", "#b9863a"}, {"scale", "#8a6028"},
          {"claws", "#26201e"},
        },
        .clips = {{"Call", voice("Scream")}, {"Hammer", voice("Hammer")}},
      }},
      {"moa", {
        .label = "Moa", .about = "Shaggy down to its ankles, as tall as a house door and a half.", .size = 1.3, .body = {{"lashes", 0.6}}, .options = {{"build", "moa"}, {"bill", "wedge"}, {"coat", "hair"}, {"wings", "none"}, {"tail", "none"}}, .pattern = "streaked",
        .colors = {
          {"coat", "#6e4a34"}, {"breast", "#875e42"}, {"plume", "#6e4a34"}, {"tail", "#543626"}, {"cover", "#543626"}, {"neck", "#7a543c"}, {"head", "#8a6448"}, {"thigh", "#6e4a34"}, {"dark", "#33211a"}, {"light", "#b08a62"},
          {"crown", "#5a3c2c"}, {"skin", "#a08070"}, {"eyes", "#3a241a"}, {"beak", "#8f7f6a"}, {"beakTip", "#5c5042"}, {"legs", "#b09a7c"}, {"joint", "#a08a6c"}, {"scale", "#75634c"}, {"claws", "#2f2822"},
        },
        .clips = bare("Drum"), .gaits = {{"trot", {.time = 0.7, .stride = 2.6, .lift = 0.34}}},
      }},
    },
    .skeleton = skeleton,
    .flesh = flesh,
    .paint = paint,
    .fur = FurLook{.len = 0.03, .gap = 0.0085, .much = 0.22, .dark = 0.16, .light = 0.14},
    .parts = parts,
    .channels = looks,
    .fine = [](double, double y, double, Kit& k) { return y > k.j("Head")[1] - 0.06 ? 2.5 : y < 0.12 ? 1.2 : 1; },
    .manner = {.tail = 0, .graze = 70},
    .gaits = {{"walk", {.time = 1.25, .stride = 1.4, .down = 0.6, .lift = 0.24, .curl = 36, .tip = 26, .sway = 0.025}}, {"trot", {.time = 0.62, .stride = 3.1, .down = 0.32, .lift = 0.4, .curl = 66, .tip = 42}}, {"bound", {.time = 0.7, .stride = 2, .lift = 0.3}}},
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace
}  // namespace fx::animals

void fx::bring_animals_species_ostrich() {
  bring_animals_clips_bird();
  animals::registerSpecies(animals::ostrich());
}
