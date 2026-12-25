#include "../clips/bird.h"
#include "../kit.h"
#include "../tallbirds.h"

namespace fx { void bring_animals_species_peacock(); }

namespace fx::animals {

using namespace birds;
using namespace bird_clips;
using namespace tallbirds;

namespace {

using A = ClipContext;
using tallbirds::Build;

constexpr int FANS = 6;
/** A wing beat, so many a second. */
BirdWays::Beat beats(double rate, double up = 58, double down = 40) { return {.up = up, .down = down, .fold = 0.7, .rate = rate}; }
BirdWays walks(double bob = 0.8, double waddle = 1, double fan = 14, const BirdWays::Beat& beat = beats(4.2)) {
  return {.bob = bob, .waddle = waddle, .legs = "behind", .neck = 1, .open = {.arm = -22, .fore = 24, .hand = -12, .quills = {-98, -94, -82, -54, -26}}, .beat = beat, .fan = fan};
}
Rec<Build> builds() {
  return {
    // slender, all neck and legs, and a yard and a half of what he is really about behind him
    {"peacock", {
      .joints = {
        .body = {0.47, -0.02}, .hips = {0.468, -0.13}, .chest = {0.482, 0.09},
        .neck = {{0.565, 0.15}, {0.632, 0.192}, {0.705, 0.206}, {0.78, 0.198}}, .head = {0.845, 0.203}, .jaw = {0.838, 0.236}, .beak = {0.822, 0.314},
        .eye = {0.0265, 0.864, 0.236},
        .tail = {{0.535, -0.225}, {0.035, -1.2}, {0.1, -1.2}},
        .leg = {.x = 0.064, .foot = 0.068, .hip = {0.425, -0.03}, .knee = {0.325, 0.06}, .hock = {0.2, -0.055}, .ball = {0.022, 0.01}},
        .toes = {{"In", {0.082, -34}}, {"Mid", {0.112, -2}}, {"Out", {0.09, 34}}, {"Back", {0.05, 168}}},
        .wing = {.x = {0.084, 0.12, 0.118, 0.128}, .shoulder = {0.555, 0.1}, .elbow = {0.525, -0.1}, .wrist = {0.445, 0.09}, .tip = {0.405, -0.04}, .lie = V5{-90, -86, -79, -77, -75}},
      },
      .ways = walks(),
      .trunk = {{0.235, 0.012, 0.068, 0.074, 0.08}, {0.155, 0, 0.11, 0.108, 0.125}, {0.02, -0.008, 0.132, 0.1, 0.14}, {-0.11, 0, 0.124, 0.096, 0.132}, {-0.2, 0.026, 0.084, 0.075, 0.095}}, .stern = {0.05, 0.045},
      .neck = {0.1, 0.068, 0.05, 0.041, 0.036, 0.031}, .skull = {0.014, 0.028, 0.032, 0.033, 0.045, 0}, .cheek = {-0.004, 0.056, 0.024, 0.023, 0.03, 8},
      .head = 1.2, .eye = 0.0122, .thigh = {0.068, 0.088}, .drum = V2{0.028, 0.032}, .bare = 0.8, .shank = 0.0142, .toe = 0.0112, .knob = 1.15, .wing = {0.2, 0.25, 0.27, 0.26, 0.17}, .wide = 0.031, .tail = 1.1,
    }},
    // a barrel with a wheel on it
    {"turkey", {
      .joints = {
        .body = {0.5, -0.02}, .hips = {0.48, -0.15}, .chest = {0.55, 0.1},
        .neck = {{0.665, 0.165}, {0.735, 0.208}, {0.805, 0.208}}, .head = {0.868, 0.205}, .jaw = {0.86, 0.24}, .beak = {0.832, 0.326}, .eye = {0.0265, 0.886, 0.24},
        .tail = {{0.535, -0.27}, {0.4, -0.62}},
        .leg = {.x = 0.084, .foot = 0.092, .hip = {0.44, -0.03}, .knee = {0.335, 0.06}, .hock = {0.2, -0.06}, .ball = {0.026, 0.01}},
        .toes = {{"In", {0.095, -34}}, {"Mid", {0.128, -2}}, {"Out", {0.102, 34}}, {"Back", {0.055, 168}}},
        .wing = {.x = {0.118, 0.166, 0.164, 0.176}, .shoulder = {0.645, 0.11}, .elbow = {0.595, -0.11}, .wrist = {0.5, 0.11}, .tip = {0.44, -0.04}, .lie = V5{-80, -76, -69, -67, -65}},
      },
      .ways = walks(0.8, 1.5, 30),
      .trunk = {{0.255, 0.012, 0.09, 0.088, 0.1}, {0.17, 0, 0.15, 0.135, 0.168}, {0.02, -0.006, 0.184, 0.138, 0.186}, {-0.12, 0.008, 0.164, 0.122, 0.168}, {-0.225, 0.034, 0.1, 0.088, 0.115}}, .stern = {0.055, 0.05},
      .neck = {0.125, 0.072, 0.048, 0.041, 0.034}, .skull = {0.01, 0.026, 0.0315, 0.0325, 0.044, 0}, .cheek = {-0.008, 0.054, 0.025, 0.024, 0.03, 8},
      .head = 1.14, .eye = 0.0116, .thigh = {0.088, 0.108}, .drum = V2{0.036, 0.04}, .bare = 0.82, .shank = 0.0185, .toe = 0.0142, .knob = 1.18, .wing = {0.22, 0.27, 0.29, 0.28, 0.2}, .wide = 0.036, .tail = 0.5,
    }},
    // long and low, with a tail like the train of a coat it has not grown into
    {"pheasant", {
      .joints = {
        .body = {0.47, -0.02}, .hips = {0.452, -0.135}, .chest = {0.51, 0.09},
        .neck = {{0.605, 0.148}, {0.67, 0.182}, {0.735, 0.186}}, .head = {0.795, 0.19}, .jaw = {0.787, 0.226}, .beak = {0.766, 0.31}, .eye = {0.0285, 0.815, 0.228},
        .tail = {{0.505, -0.24}, {0.5, -0.66}, {0.42, -1.2}},
        .leg = {.x = 0.066, .foot = 0.072, .hip = {0.415, -0.03}, .knee = {0.31, 0.055}, .hock = {0.185, -0.05}, .ball = {0.022, 0.01}},
        .toes = {{"In", {0.08, -34}}, {"Mid", {0.11, -2}}, {"Out", {0.088, 34}}, {"Back", {0.05, 168}}},
        .wing = {.x = {0.082, 0.122, 0.12, 0.13}, .shoulder = {0.585, 0.1}, .elbow = {0.54, -0.1}, .wrist = {0.46, 0.09}, .tip = {0.405, -0.04}, .lie = V5{-82, -78, -71, -69, -67}},
      },
      .ways = walks(0.8, 1, 12, beats(5)),
      .trunk = {{0.235, 0.014, 0.068, 0.072, 0.08}, {0.155, 0, 0.112, 0.106, 0.125}, {0.02, -0.006, 0.134, 0.102, 0.142}, {-0.11, 0.004, 0.122, 0.092, 0.13}, {-0.205, 0.026, 0.078, 0.07, 0.09}}, .stern = {0.045, 0.04},
      .neck = {0.098, 0.066, 0.052, 0.046, 0.034}, .skull = {0.014, 0.028, 0.034, 0.0345, 0.046, 0}, .cheek = {-0.004, 0.056, 0.0265, 0.0255, 0.031, 8},
      .head = 1.2, .eye = 0.0122, .thigh = {0.066, 0.086}, .drum = V2{0.028, 0.032}, .bare = 0.82, .shank = 0.0138, .toe = 0.0108, .knob = 1.12, .wing = {0.17, 0.2, 0.205, 0.2, 0.14}, .wide = 0.029, .tail = 0.98,
    }},
    // a hump with a bald little head let into it
    {"guinea", {
      .joints = {
        .body = {0.45, -0.03}, .hips = {0.425, -0.14}, .chest = {0.475, 0.08},
        .neck = {{0.572, 0.14}, {0.63, 0.178}, {0.69, 0.186}}, .head = {0.742, 0.19}, .jaw = {0.735, 0.224}, .beak = {0.712, 0.302}, .eye = {0.026, 0.758, 0.224},
        .tail = {{0.4, -0.25}, {0.29, -0.36}},
        .leg = {.x = 0.07, .foot = 0.076, .hip = {0.385, -0.03}, .knee = {0.29, 0.05}, .hock = {0.175, -0.05}, .ball = {0.022, 0.01}},
        .toes = {{"In", {0.08, -34}}, {"Mid", {0.11, -2}}, {"Out", {0.088, 34}}, {"Back", {0.045, 168}}},
        .wing = {.x = {0.092, 0.142, 0.142, 0.146}, .shoulder = {0.555, 0.08}, .elbow = {0.515, -0.11}, .wrist = {0.43, 0.08}, .tip = {0.365, -0.05}, .lie = V5{-74, -70, -63, -61, -59}},
      },
      .ways = walks(0.5, 1.2, 24, beats(5.4, 54, 38)),
      .trunk = {{0.22, 0, 0.07, 0.068, 0.078}, {0.15, -0.002, 0.12, 0.112, 0.13}, {0.01, 0.012, 0.158, 0.138, 0.155}, {-0.12, 0.018, 0.15, 0.135, 0.145}, {-0.215, 0.008, 0.095, 0.095, 0.092}}, .stern = {0.05, 0.045},
      .neck = {0.1, 0.056, 0.036, 0.031, 0.027}, .skull = {0.008, 0.026, 0.0285, 0.029, 0.042, 0}, .cheek = {-0.006, 0.05, 0.0225, 0.0215, 0.028, 8},
      .head = 1.2, .eye = 0.0118, .thigh = {0.074, 0.092}, .drum = V2{0.028, 0.032}, .bare = 0.82, .shank = 0.0145, .toe = 0.0115, .knob = 1.12, .wing = {0.17, 0.2, 0.205, 0.2, 0.14}, .wide = 0.03, .tail = 0.16,
    }},
    // a pear that hurries
    {"quail", {
      .joints = {
        .body = {0.42, -0.03}, .hips = {0.392, -0.13}, .chest = {0.46, 0.065},
        .neck = {{0.575, 0.105}, {0.632, 0.12}}, .head = {0.695, 0.12}, .jaw = {0.688, 0.172}, .beak = {0.672, 0.245}, .eye = {0.0465, 0.73, 0.166},
        .tail = {{0.385, -0.225}, {0.31, -0.38}},
        .leg = {.x = 0.074, .foot = 0.08, .hip = {0.35, -0.03}, .knee = {0.26, 0.045}, .hock = {0.15, -0.045}, .ball = {0.022, 0.01}},
        .toes = {{"In", {0.088, -34}}, {"Mid", {0.12, -2}}, {"Out", {0.096, 34}}, {"Back", {0.045, 168}}},
        .wing = {.x = {0.1, 0.15, 0.148, 0.156}, .shoulder = {0.545, 0.07}, .elbow = {0.5, -0.1}, .wrist = {0.42, 0.075}, .tip = {0.355, -0.05}, .lie = V5{-72, -68, -61, -59, -57}},
      },
      .ways = walks(0.3, 1.3, 24, beats(7, 52, 38)),
      .trunk = {{0.2, 0.01, 0.08, 0.08, 0.085}, {0.13, 0, 0.135, 0.13, 0.145}, {0, 0, 0.165, 0.142, 0.168}, {-0.11, 0.004, 0.148, 0.122, 0.148}, {-0.195, 0.01, 0.088, 0.078, 0.09}}, .stern = {0.045, 0.04},
      .neck = {0.11, 0.084, 0.07, 0.054}, .skull = {0.026, 0.03, 0.0545, 0.05, 0.06, 0}, .cheek = {-0.004, 0.058, 0.036, 0.032, 0.036, 8},
      .head = 1.1, .eye = 0.0155, .thigh = {0.076, 0.088}, .drum = V2{0.026, 0.03}, .bare = 0.8, .shank = 0.0148, .toe = 0.0118, .knob = 1.1, .wing = {0.17, 0.2, 0.21, 0.2, 0.14}, .wide = 0.03, .tail = 0.2,
    }},
    // a wood cock in evening dress: bearded, booted, red over the eye
    {"grouse", {
      .joints = {
        .body = {0.47, -0.02}, .hips = {0.446, -0.145}, .chest = {0.53, 0.095},
        .neck = {{0.635, 0.155}, {0.702, 0.19}, {0.768, 0.192}}, .head = {0.828, 0.192}, .jaw = {0.818, 0.234}, .beak = {0.788, 0.325}, .eye = {0.0315, 0.85, 0.234},
        .tail = {{0.49, -0.26}, {0.37, -0.58}},
        .leg = {.x = 0.08, .foot = 0.088, .hip = {0.41, -0.03}, .knee = {0.31, 0.055}, .hock = {0.18, -0.055}, .ball = {0.025, 0.01}},
        .toes = {{"In", {0.092, -34}}, {"Mid", {0.122, -2}}, {"Out", {0.1, 34}}, {"Back", {0.05, 168}}},
        .wing = {.x = {0.108, 0.154, 0.152, 0.164}, .shoulder = {0.62, 0.105}, .elbow = {0.565, -0.11}, .wrist = {0.475, 0.1}, .tip = {0.41, -0.04}, .lie = V5{-78, -74, -67, -65, -63}},
      },
      .ways = walks(0.8, 1.3, 30, beats(5, 56)),
      .trunk = {{0.245, 0.014, 0.088, 0.086, 0.096}, {0.16, 0, 0.138, 0.126, 0.152}, {0.02, -0.004, 0.166, 0.126, 0.168}, {-0.12, 0.006, 0.15, 0.112, 0.152}, {-0.22, 0.03, 0.094, 0.082, 0.106}}, .stern = {0.052, 0.046},
      .neck = {0.128, 0.088, 0.071, 0.062, 0.044}, .skull = {0.014, 0.028, 0.0375, 0.0375, 0.05, 0}, .cheek = {-0.006, 0.058, 0.03, 0.029, 0.034, 8},
      .head = 1.18, .eye = 0.0122, .thigh = {0.082, 0.1}, .drum = V2{0.034, 0.038}, .bare = 0.95, .shank = 0.0165, .toe = 0.0125, .knob = 1.1, .wing = {0.2, 0.25, 0.265, 0.25, 0.18}, .wide = 0.034, .tail = 0.44,
    }},
    // a tuft of straw that already has an idea of itself
    {"chick", {
      .joints = {
        .body = {0.41, -0.02}, .hips = {0.4, -0.11}, .chest = {0.43, 0.065},
        .neck = {{0.53, 0.095}, {0.6, 0.115}}, .head = {0.665, 0.12}, .jaw = {0.655, 0.205}, .beak = {0.64, 0.315}, .eye = {0.0735, 0.717, 0.196},
        .tail = {{0.42, -0.23}, {0.42, -0.31}},
        .leg = {.x = 0.076, .foot = 0.084, .hip = {0.34, -0.03}, .knee = {0.26, 0.04}, .hock = {0.155, -0.045}, .ball = {0.024, 0.015}},
        .toes = {{"In", {0.095, -36}}, {"Mid", {0.125, -2}}, {"Out", {0.1, 34}}, {"Back", {0.05, 168}}},
        .wing = {.x = {0.12, 0.165, 0.165, 0.158}, .shoulder = {0.5, 0.06}, .elbow = {0.47, -0.07}, .wrist = {0.41, 0.05}, .tip = {0.38, -0.04}, .lie = V5{-86, -80, -72, -70, -68}},
      },
      .ways = walks(0.4, 1.4),
      .trunk = {{0.19, 0.01, 0.085, 0.085, 0.09}, {0.1, 0, 0.145, 0.135, 0.145}, {-0.03, 0, 0.165, 0.145, 0.155}, {-0.14, 0.01, 0.13, 0.115, 0.12}, {-0.21, 0.015, 0.075, 0.068, 0.072}}, .stern = {0.05, 0.045},
      .neck = {0.11, 0.085, 0.07, 0.065}, .skull = {0.045, 0.045, 0.09, 0.087, 0.095, 0}, .cheek = {0.012, 0.075, 0.062, 0.05, 0.056, 10},
      .head = 1.02, .eye = 0.0235, .thigh = {0.06, 0.068}, .drum = V2{0.026, 0.028}, .bare = 0.8, .shank = 0.0165, .toe = 0.0135, .knob = 1.1, .wing = {0.09, 0.11, 0.12, 0.12, 0.09}, .wide = 0.022, .tail = 0.08,
    }},
  };
}
BirdJoints trained(const BirdJoints& j, const Traits& t);
const Family& kin() { static const Family all(builds(), trained); return all; }
/** How long a tail is: what suits the build, whatever kind is put on it. */
double tailLength(const Traits& t) {
  const Str &tail = t.options["tail"], &build = t.options["build"];
  const double l = kin().buildOf(t).tail;
  const bool small = build == "quail" || build == "chick";
  if (tail == "train") return small ? 0.8 : 1.1;
  if (tail == "long") return l > 0.9 ? l : small ? 0.6 : 0.9;
  if (l > 0.6) return tail == "wheel" ? 0.48 : 0.34;
  return tail == "wheel" ? max(0.24, l) : l;
}
/** A train is as long as it is, whatever the legs are: its end lies just over the ground behind him. */
BirdJoints trained(const BirdJoints& j, const Traits& t) {
  const Str& tail = t.options["tail"];
  const YZ root = j.tail[0];
  const auto [y, z] = root;
  const double l = tailLength(t) * t.body["tail"];
  const auto at = [&, y = y, z = z](double h) { return YZ{h, z - sqrt(max(0.01, l * l - pow(y - h, 2)))}; };
  BirdJoints q = j;
  if (tail == "train") q.tail = {root, at(0.035), at(0.105)};
  else if (tail == "long") { if (j.tail.size() <= 2) q.tail = {root, {y - 0.01, z - 0.42 * l}, {y - 0.07, z - l}}; }
  else if (j.tail.size() > 2) q.tail = {root, {y - 0.16, z - 0.24}};
  return q;
}
bool is(const Rec<Str>& options, std::initializer_list<std::string_view> b) { return includes(b, std::string_view(options["build"])); }
bool showy(const Rec<Str>& o) { return o["tail"] == "train" || o["tail"] == "wheel"; }

// ---- a tail that opens -------------------------------------------------------------------------------------------------------------------------
struct Lying { Vec3 axis, up; };
/** Along the tail as it lies, and out of its back. */
Lying lying(const Skel& s) {
  const List<YZ>& t = birdOf(s).joints.tail;
  const YZ& b = t.back();
  const Vec3 axis = Vec3(0, b[0] - t[0][0], b[1] - t[0][1]).normalize();
  return {axis, {0, -axis.z, axis.y}};
}
/** How far its halves hang down like a roof while it is shut, and how far out its outermost feather lies, degrees. */
double tentOf(const Str& tail) { return tail == "train" ? 40 : tail == "wheel" ? 46 : tail == "fan" ? 40 : 30; }
double shutOf(const Str& tail) { return tail == "train" ? 9.5 : tail == "wheel" ? 11 : tail == "fan" ? 14 : 8; }
/** Both sides of it: the name, and 1 on the left. */
const std::pair<Str, int> SIDES[] = {{"Left", 1}, {"Right", -1}};
/** Opened by so many degrees to each side, and its roof laid flat. Every feather between two bones goes with both. */
void spread(APose& p, const A& a, double open, double flat = 1) {
  const int fans = birdOf(p.skel).fans;
  const Lying l = lying(p.skel);
  const double tent = tentOf(a.options["tail"]);
  for (const auto& [side, g] : SIDES) for (int i = 1; i <= fans; i++) {
    const Str b = side + "Fan" + std::to_string(i);
    const double f = double(i) / fans;
    const Quat* was = p.turns.get(b);
    Quat q = was ? *was : Quat();
    q.multiply(Quat().setFromAxisAngle(l.up, -open * g * f * DEG)).multiply(Quat().setFromAxisAngle(l.axis, -tent * f * flat * g * DEG));
    p.turns.set(b, q);
  }
}
/** The outer half of the train: bent ahead (`bend`, degrees) and shaken sideways, each part of it a little after the next. */
void lash(APose& p, double bend, double much = 0, double at = 0) {
  if (!p.skel.has("Lash0")) return;
  p.turn("Lash0", bend, much * wave(at), 0);
  for (const auto& [side, g] : SIDES) for (int i = 1; i <= FANS; i++) p.turn(side + "Lash" + std::to_string(i), bend * (1 - 0.3 * (double(i) / FANS)), much * wave(at + i * 0.31 + (g > 0 ? 0 : 0.17)), 0);
}
struct Show { double open = 0, lean = 0; };
/** Up and open, `k` of the way: raised first, then unfolded. */
void show(APose& p, const A& a, double k, const Show& o = {}) {
  const Str& tail = a.options["tail"];
  const auto [up, open] = tail == "train" ? V2{117, 95} : tail == "wheel" ? V2{112, 84} : V2{30, 24};
  const double w = smoothstep(0.22, 1, k);
  p.tail({.up = (up + o.lean) * smoothstep(0, 0.78, k) - orElse(a.manner.tail, 0) * k});
  spread(p, a, (open + o.open) * w, w);
}

// ---- the bill ----------------------------------------------------------------------------------------------------------------------------------
BillLine billOf(const Traits& t) {
  const BirdJoints& j = kin().jointsOf(t);
  const double hs = kin().headOf(t), stout = is(t.options, {"turkey", "grouse"}) ? 1.22 : is(t.options, {"quail", "chick"}) ? 1.1 : 1, w = stout * hs * (is(t.options, {"chick"}) ? 1.5 : 1);
  const Build& B = kin().buildOf(t);
  const auto [ty, tz] = j.beak;
  const V3 c{0, j.head[0] + (B.cheek[0] + 0.001) * hs, j.head[1] + (B.cheek[1] - 0.012) * hs};
  const double dy = ty - c[1], dz = tz - c[2];
  const auto to = [&](double f, double side = 0) { return V3{0, c[1] + dy * f + dz * side, c[2] + dz * f - dy * side}; };
  return {
    .line = {c, to(0.35, 0.07), to(0.7, 0.075), to(0.92, 0.0), to(1, -0.1)},
    .wide = taper(0.0175 * w, 0.0065 * w, 0.8, 0.85), .high = taper(0.0165 * w, 0.0085 * w, 0.78, 0.9), .low = taper(0.0105 * w, 0.0055 * w, 0.8),
    .lower = 0.9, .ridge = 1.1, .nostril = V3{0.3, 0.55, 0.014 * hs}, .rows = 16,
  };
}

// ---- what it does its own way -------------------------------------------------------------------------------------------------------------------
struct Bearing { double left = 0, tilt = 0, shake = 0; };
/** The bearing for it: breast out, neck drawn into its S, the wings hung out at his sides. A turkey swallows his own head, nearly. */
void bearing(APose& p, const A& a, double k, const Bearing& o = {}) {
  const bool big = is(a.options, {"turkey", "grouse"}), up = is(a.options, {"grouse"});
  p.up += (big ? 9 : 5) * k;
  neckTo(p, a.L, headOn(p, a, {.up = (up ? 0.1 : big ? -0.2 : -0.02) * k, .ahead = (big ? -0.3 : -0.1) * k, .left = o.left * 0.004}, 0.6), {.up = level(a) + (up ? 22 : big ? -8 : -3) * k, .left = o.left, .tilt = o.tilt});
  wings(p, a, {.spread = (big ? 0.42 : 0.2) * k, .raise = ((big ? 21 : 12) + 2 * o.shake) * k, .sweep = -6 * k, .pitch = (big ? -14 : -16) * k});
}
/** One foot after the other put down where the body has turned to: `Y` says how far that is at a time, a step takes a third of `T`. */
template <class F> void pivot(APose& p, const A& a, double t, F Y, double T) {
  p.turn(p.skel.names[0], 0, Y(t));
  for (const char id : {'L', 'R'}) {
    const bool left = id == 'L';
    const double off = left ? 0 : 0.5, v = t / T - off, n = floor(v), f = v - n, g = left ? 1 : -1;
    const auto at = [&](double m) { return Y((m + off + 0.5) * T); };
    const double y = lerp(at(n - 1), at(n), smoothstep(0, 0.36, f)), lift = hold(f, 0, 0.15, 0.2, 0.36);
    const auto [x, up, z] = p.skel.j(left ? "LeftToe" : "RightToe");
    const double bz = p.skel.j("Body")[2], c = cos(y * DEG), s = sin(y * DEG);
    p.leg(Str(1, id), {.out = ((x * c + (z - bz) * s - x) * g) / a.L, .up = 0.16 * lift, .ahead = (-x * s + (z - bz) * c - (z - bz)) / a.L, .flat = 1 - 0.6 * lift, .curl = 30 * lift, .toe = y * g});
    toes(p, {.grip = 22 * lift, .shut = 0.6 * lift}, id);
  }
}
/** A foot put forward and raked back through what lies there, from `t` = 0 to 0.6. */
void rake(APose& p, char id, double t) {
  if (t <= 0 || t >= 0.6) return;
  const double on = hold(t, 0, 0.12, 0.44, 0.6);
  p.leg(Str(1, id), {
    .up = keys(t, {{0, 0}, {0.09, 0.26}, {0.18, 0.1}, {0.33, 0.11}, {0.42, 0.3}, {0.6, 0}}), .ahead = keys(t, {{0, 0}, {0.17, 0.36}, {0.38, -0.44}, {0.6, 0}}),
    .flat = 1 - 0.9 * on, .curl = keys(t, {{0, 0}, {0.1, 24}, {0.2, -18}, {0.3, 6}, {0.42, 52}, {0.6, 0}}),
  });
  toes(p, {.grip = keys(t, {{0, 0}, {0.1, 20}, {0.2, -8}, {0.32, 14}, {0.42, 24}, {0.6, 0}})}, id);
}
/** So many pecks or notes, each at its own time: the sum of `one` over them. */
template <class F> double all(std::initializer_list<double> at, F one) { double s = 0; for (const double b : at) s = s + one(b); return s; }

OwnClips own() {
  return {
    // a shake of what is folded, up with it, and then from the middle out to both sides like a hand of cards
    {"FanTail", clip("Open its tail", "tricks", 2.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = keys(t, {{0.3, 0}, {1.9, 1}, {2.4, 1}}), rattle = hold(t, 0.05, 0.2, 0.35, 0.6) + 0.7 * hold(t, 1.5, 1.8, 2.0, 2.4), beyond = hold(t, 1.6, 1.9, 1.95, 2.4);
      show(p, a, k, {.open = 5 * beyond, .lean = 6 * beyond});
      lash(p, -10 * hold(t, 0.4, 0.9, 1.1, 1.8) + 7 * k, 3 * rattle, t * 8);
      p.tail({.left = 3 * rattle * wave(t * 6) * (1 - k)});
      bearing(p, a, ramp(t, 0.5, 1.9));
      p.leg("*", {.out = 0.03 * k});
      p.blink(blinks(t, 0.4, 1.9));
    }, {.into = "Fanned"})},
    {"Fanned", clip("Stand with its tail open", "tricks", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double left = darts(t, {{0, 0}, {0.8, 20}, {2.2, 8}, {3.1, -22}, {4.6, -8}, {5.5, 0}}, 0.16);
      show(p, a, 1, {.open = 2 * wave(u * 2), .lean = 2.5 * wave(u)});
      lash(p, 7 + 2 * wave(u * 2 + 0.2), 0.5, t * 1.5);
      p.breathe(u * 3, 0.9);
      p.leg("*", {.out = 0.03});
      p.turn(p.skel.names[0], 0, 4 * wave(u));
      bearing(p, a, 1, {.left = left, .shake = wave(u * 3)});
      p.blink(blinks(t, 0.82, 3.12, 5.52));
    })},
    // all of it rattles like rain on leaves, and he backs a little into it
    {"TrainShiver", clip("Shiver its tail", "tricks", 3, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.15, 0.6, 2.3, 2.85);
      show(p, a, 1, {.open = -4 * k, .lean = 9 * k});
      lash(p, 7 + 8 * k + 1.2 * k * wave(t * 9), 0.4 + 3 * k, t * 9);
      for (const char* b : {"Fan1", "Fan3", "Fan5"}) for (const auto& [side, g] : SIDES) if (p.skel.has(side + b)) p.turn(side + b, 0, 1.1 * k * wave(t * 9 + (g > 0 ? 0.2 : 0.6)));
      p.leg("*", {.out = 0.03});
      p.y -= 0.05 * k;
      p.breathe(u * 2, 0.6);
      bearing(p, a, 1, {.tilt = 5 * k * wave(u * 2), .shake = k * wave(t * 9)});
      p.up += 4 * k;
      p.roll += 0.7 * k * wave(t * 9);
      p.blink(0.35 * k);
    })},
    {"FoldTail", clip("Fold its tail", "tricks", 2.2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = 1 - ramp(t, 0.15, 1.45);
      const Wings r = settle(p, t - 1.5);
      show(p, a, k);
      lash(p, 7 * k + 12 * hold(t, 0.3, 0.9, 1.0, 1.6), 1.5 * hold(t, 1.4, 1.5, 1.7, 2.1), t * 7);
      bearing(p, a, 1 - ramp(t, 0.5, 1.5));
      if (r.raise && t > 1.55) p.breathe(t, 0.6);
      p.leg("*", {.out = 0.03 * k});
      p.blink(blinks(t, 0.3, 1.6));
    }, {.into = "Idle"})},
    // so that everybody has seen it from the front
    {"TurnShow", clip("Turn about and be seen", "tricks", 7.2, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      show(p, a, 1, {.lean = 3 * wave(u * 2)});
      lash(p, 7 - 3 * abs(wave(u + 0.25)), 1.2 + 0.8 * wave(u * 2), t * 5);
      p.breathe(u * 4, 0.7);
      bearing(p, a, 1, {.shake = wave(t * 5) * 0.5});
      pivot(p, a, t, [](double v) { return 40 * wave(v / 7.2); }, 0.9);
      p.y -= 0.04;
      p.x += 0.05 * wave(t / 0.9 + 0.1);
      p.neck({.left = 9 * wave(u + 0.12)}).head({.left = 8 * wave(u + 0.12)});
      p.blink(blinks(t, 1.2, 3.6, 5.9));
    })},
    {"Scratch", clip("Scratch for something", "eat", 4.8, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double l = hold(t, 0.1, 0.35, 1.45, 1.7), r = hold(t, 1.6, 1.85, 2.3, 2.55), look = hold(t, 2.5, 2.9, 4.1, 4.7), work = max(l, r), jab = all({3.2, 3.5, 3.85}, [&](double b) { return hold(t, b - 0.08, b, b + 0.02, b + 0.13); });
      over(p, a, -0.95 * l + 0.95 * r);
      rake(p, 'L', t - 0.35);
      rake(p, 'L', t - 0.95);
      rake(p, 'R', t - 1.8);
      p.up -= 7 * work;
      p.y -= 0.05 * work;
      p.tail({.up = 4 * work, .left = 5 * (l - r)});
      neckTo(p, a.L, headOn(p, a, {.up = -0.1 * work, .ahead = 0.16 * work}, 0.4), {.up = level(a) - 6 * work, .left = darts(t, {{0, 0}, {0.4, 12}, {1.1, -10}, {1.8, 14}, {2.5, 0}})}, 1 - look);
      if (look > 0) beakTo(p, a.L, look, 0.22 - 0.2 * clamp(jab, 0, 1), orElse(a.manner.graze, 62), {.look = darts(t, {{0, 0}, {2.6, 30}, {3.0, 0}})});
      p.jaw(12 * all({3.14, 3.44, 3.79}, [&](double b) { return hold(t, b - 0.07, b, b + 0.02, b + 0.05); }) + (4 + 4 * wave(t * 5)) * hold(t, 4.1, 4.2, 4.5, 4.7));
      wings(p, a, {.raise = 5 * work});
      p.breathe(u * 3, 0.6);
      p.blink(blinks(t, 0.42, 1.82, 2.62, 4.4));
    })},
    // two cries that carry over the whole park, thrown up and out of a neck as long as it will go
    {"Call", clip("Cry", "voice", 2.8, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.05, 0.4, 2.2, 2.7), n = hold(t, 0.42, 0.56, 0.95, 1.2) + hold(t, 1.3, 1.44, 1.9, 2.15), gulp = hold(t, 0.2, 0.34, 0.38, 0.5) + hold(t, 1.12, 1.24, 1.27, 1.4);
      p.up += 8 * k - 5 * n + 3 * gulp;
      neckTo(p, a.L, headOn(p, a, {.up = 0.13 * k - 0.05 * gulp + 0.02 * n, .ahead = 0.05 * k + 0.2 * n - 0.1 * gulp}), {.up = level(a) + 14 * k + 12 * n, .tilt = 2 * n * wave(t * 8)});
      p.jaw(33 * n + 2 * n * wave(t * 13));
      p.spine({.arch = 4 * gulp - 6 * n});
      p.tail({.up = 3 * k - 4 * n});
      wings(p, a, {.raise = 7 * n});
      p.blink(0.5 * n);
    }, {.into = "Idle", .marks = {{"call", 0.5}}})},
  };
}
OwnClips calls() {
  return {
    // the whole of it falls out of him at once
    {"Gobble", clip("Gobble", "voice", 2.2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double back = hold(t, 0.05, 0.3, 0.34, 0.48), n = hold(t, 0.36, 0.48, 1.3, 1.6), w = wave(t * 9);
      p.up += 5 * back - 7 * n;
      neckTo(p, a.L, headOn(p, a, {.up = 0.05 * back - 0.05 * n + 0.012 * n * w, .ahead = -0.2 * back + 0.42 * n + 0.02 * n * wave(t * 9 + 0.3)}), {.up = level(a) - 8 * back + 6 * n, .left = 5 * n * w, .tilt = 9 * n * wave(t * 4.5)});
      p.jaw(24 * n + 9 * n * w);
      show(p, a, 0.32 * n);
      wings(p, a, {.raise = 10 * n + 3 * n * w});
      p.blink(0.55 * n);
    }, {.into = "Idle", .marks = {{"call", 0.44}}})},
    // two hard notes, and a burst of the wings to underline them
    {"Crow", clip("Crow and drum", "voice", 2.8, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.05, 0.45, 2.1, 2.6), n = hold(t, 0.45, 0.52, 0.62, 0.74) + 1.15 * hold(t, 0.76, 0.84, 1.0, 1.15), d = hold(t, 1.1, 1.2, 1.85, 2.05);
      Wings f = beat(max(0, t - 1.1) * 7, {.up = 26, .down = 26, .fold = 0.5}, 1, 62);
      p.up += 15 * k;
      p.y += 0.06 * k + 0.02 * n;
      p.leg("*", {.tip = 9 * k});
      neckTo(p, a.L, headOn(p, a, {.up = 0.12 * k + 0.03 * n, .ahead = -0.04 * k + 0.1 * n}), {.up = level(a) + 12 * k + 10 * n});
      p.jaw(32 * n);
      f.raise = 5 * k + (f.raise - 5) * d;
      f.spread = 0.6 * d;
      f.bend = f.bend * d;
      wings(p, a, f);
      p.tail({.up = -9 * k + 2 * d * wave(t * 7)});
      p.blink(0.6 * n);
    }, {.into = "Idle", .marks = {{"call", 0.48}, {"drum", 1.2}}})},
    // a rusty hinge, and it does not stop until everybody is awake
    {"Rattle", clip("Raise the alarm", "voice", 3, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double n = pow(max(0, wave(t * 3)), 1.5), left = darts(t, {{0, 0}, {0.6, 24}, {1.4, -10}, {2.1, -28}, {2.8, 0}});
      p.up += 6;
      p.y += 0.03 * n;
      neckTo(p, a.L, headOn(p, a, {.up = 0.17 + 0.05 * n, .ahead = 0.02 + 0.09 * n}), {.up = level(a) + 6 + 8 * n, .left = left});
      p.jaw(25 * n);
      p.spine({.arch = -3 * n});
      p.tail({.up = -5 * n, .left = 3 * wave(u * 3)});
      wings(p, a, {.raise = 4 + 4 * n});
      p.blink(blinks(t, 0.62, 2.12));
    }, {.marks = {{"call", 0.08}}})},
    // three notes, the last one highest, and the plume nods after each
    {"Whistle", clip("Whistle thrice", "voice", 2.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.05, 0.35, 1.8, 2.3), n = hold(t, 0.4, 0.46, 0.52, 0.62) + 0.8 * hold(t, 0.72, 0.78, 0.82, 0.92) + 1.4 * hold(t, 1.02, 1.12, 1.35, 1.5);
      p.up += 16 * k + 5 * n;
      p.y += 0.05 * k;
      neckTo(p, a.L, headOn(p, a, {.up = 0.12 * k + 0.05 * n, .ahead = -0.05 * k}), {.up = 26 * k + 13 * n});
      p.jaw(17 * n);
      p.tail({.up = -7 * n});
      p.blink(0.55 * n);
    }, {.into = "Idle", .marks = {{"call", 0.44}}})},
    // like corks: faster and faster, and at the end the bottle
    {"Pop", clip("Pop and whet", "voice", 3.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.05, 0.6, 3.0, 3.5), n = all({0.6, 0.98, 1.3, 1.56, 1.77, 1.94, 2.08}, [&](double b) { return hold(t, b, b + 0.05, b + 0.07, b + 0.17); }) + 1.5 * hold(t, 2.3, 2.38, 2.44, 2.6), z = hold(t, 2.6, 2.7, 2.9, 3.0);
      show(p, a, 0.92 * k, {.lean = 4 * n});
      p.up += 10 * k;
      neckTo(p, a.L, headOn(p, a, {.up = 0.16 * k - 0.035 * n, .ahead = -0.06 * k + 0.03 * n}), {.up = level(a) + 34 * k + 7 * n, .tilt = 2 * z * wave(t * 12)});
      p.jaw(14 * n + (5 + 5 * wave(t * 10)) * z);
      wings(p, a, {.spread = 0.34 * k, .raise = 17 * k + 3 * n, .pitch = -12 * k});
      p.blink(0.4 * n);
    }, {.into = "Idle", .marks = {{"call", 0.64}}})},
    {"Cluck", clip("Cluck", "voice", 2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double n = hold(t, 0.35, 0.42, 0.46, 0.58) + 0.8 * hold(t, 0.68, 0.74, 0.78, 0.9) + 1.3 * hold(t, 1.05, 1.13, 1.28, 1.45), k = hold(t, 0.1, 0.3, 1.5, 1.85);
      neckTo(p, a.L, headOn(p, a, {.up = 0.05 * k + 0.05 * n, .ahead = 0.12 * n}), {.up = level(a) + 5 * n, .left = darts(t, {{0, 0}, {0.3, 13}, {0.95, -9}, {1.7, 0}})});
      p.jaw(17 * n);
      p.tail({.up = 4 * n});
      p.blink(blinks(t, 0.32, 0.98));
    }, {.into = "Idle", .marks = {{"call", 0.4}}})},
    {"Peep", clip("Peep", "voice", 1.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.05, 0.3, 1.2, 1.5), n = all({0.3, 0.6, 0.9, 1.1}, [&](double b) { return hold(t, b, b + 0.06, b + 0.1, b + 0.18); });
      neckTo(p, a.L, headOn(p, a, {.up = 0.16 * k + 0.05 * n, .ahead = 0.05 * k}), {.up = 18 * k + 6 * n});
      p.jaw(20 * n);
      p.y += 0.03 * n;
      wings(p, a, {.raise = 12 * n});
    }, {.into = "Idle", .marks = {{"call", 0.32}}})},
    // round and round in front of whoever will look, wingtips on the ground, puffing as he goes
    {"Strut", clip("Strut", "tricks", "stalk", true, [](APose& p, double t, double q, const A& a) {
      carried(p, a);
      const double u = t / a.length, puff = pow(max(0, wave(u * 2)), 3);
      show(p, a, 1, {.open = 3 * puff, .lean = 5 * wave(u * 2 + 0.2)});
      Gait g = a.gaits["stalk"].with({.lift = 0.26, .carry = -0.09, .roll = 3, .bend = 0});
      g.nod = {};
      stride(p, g, q);
      tread(p);
      bearing(p, a, 1, {.shake = 1.5 * puff});
      p.spine({.arch = -5 * puff});
      p.blink(0.25 + 0.4 * puff);
    }, {.strides = 2})},
    // up on a log, and his wings go until it is one long roll
    {"Drum", clip("Drum with its wings", "tricks", 3.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.05, 0.5, 2.8, 3.3), on = hold(t, 0.45, 0.7, 2.6, 2.85), n = keys(t, {{0.5, 0}, {1.3, 2.2}, {2.0, 6.5}, {2.7, 12.5}});
      Wings f = beat(n, {.up = 34, .down = 34, .fold = 0.6}, 1, 78);
      p.up += 24 * k;
      p.y += 0.05 * k + 0.012 * on * wave(n);
      p.leg("*", {.out = 0.03 * k, .tip = 14 * k});
      neckTo(p, a.L, headOn(p, a, {.up = 0.06 * k, .ahead = -0.06 * k}, 0.5), {.up = level(a) + 4 * k});
      f.raise = 4 * k + (f.raise - 4) * on;
      f.spread = 0.8 * on;
      f.bend = f.bend * on;
      f.sweep = 12 * on;
      wings(p, a, f);
      show(p, a, 0.25 * k);
      p.blink(0.3 * on);
    }, {.into = "Idle", .marks = {{"drum", 0.8}}})},
  };
}
const AnimalClip& voice(std::string_view name) { static const OwnClips all = alive(calls()); return *all.at(name); }
/** What only those with a tail to show do. */
constexpr std::string_view SHOWN[]{"FanTail", "Fanned", "TrainShiver", "FoldTail", "TurnShow"};
OwnClips unshown(const OwnClips& rest) {
  OwnClips all;
  for (const std::string_view n : SHOWN) all[n] = std::nullopt;
  all.take(rest);
  return all;
}
OwnClips clips() {
  OwnClips mine;
  // (dead on its side, it lies on a train that does not: that stays flat on the ground behind him)
  for (const Str name : {"Die", "Dead"}) if (const AnimalClip* c = BIRD().find(name)) mine[name] = more(*c, [](APose& p, double, double, const A& a) { if (a.options["tail"] == "train") p.turn("Tail1", 0, 0, -p.roll); });
  mine.take(own());
  OwnClips all;
  for (const auto& [name, c] : BIRD()) all[name] = c;
  all.take(folded(0.07, 6, 0.22));
  all.take(alive(mine));
  // a long tail stays where it lies when its owner bows: the trunk tips under it (not while it is up)
  for (auto& [name, c] : all) {
    if (!c || includes(SHOWN, std::string_view(name)) || name == "Stand") continue;
    c = more(*c, [landing = name == "Land"](APose& p, double t, double, const A& a) {
      const Str& tail = a.options["tail"];
      const double k = tail == "train" ? 0.9 : tail == "long" ? 0.6 : 0;
      if (k && p.up < 0) p.turn("Tail1", k * p.up);
      if (is(a.options, {"guinea"})) p.sink -= 0.06 * p.lie;
      if (landing && is(a.options, {"quail", "chick"})) p.y += 0.1 * hold(t, 0.02, 0.2, 0.42, 0.6);
    });
  }
  return all;
}

// ---- its colours -------------------------------------------------------------------------------------------------------------------------------
void paintSkin(Spot& p, const RGBs& c, const Traits& t) {
  const Rec<Str>& o = t.options;
  const Str &build = o["build"], &face = o["face"];
  const bool neck = p.part == "neck", head = p.part == "head" || p.on == "lid";
  const auto [x, y, z, ey, ez] = kin().onHead(p, t);
  const double up = kin().inside(t, p.y, p.z)[0];
  p.set(p.part == "trunk" ? (up < -0.03 ? c["breast"] : c["coat"]) : p.part == "thigh" ? c["belly"] : neck ? c["neck"] : c["head"]);
  if (build == "chick") {
    if (p.part == "trunk") p.mix(c["breast"], 1 - edge(up, -0.03, 0.03)).mix(c["dark"], 0.75 * max(1 - edge(abs(p.x), 0.014, 0.008), 1 - edge(abs(abs(p.x) - 0.075), 0.012, 0.008)) * edge(up, 0.02, 0.02));
    if (head || neck) p.mix(c["light"], 0.6 * (1 - edge(y, 0.02, 0.02)) * edge(z, 0, 0.03)).mix(c["dark"], 0.7 * (1 - edge(x, 0.02 - 0.1 * max(0, z), 0.006)) * edge(y, 0.05, 0.02));
    p.tone(0.95 + 0.1 * noise(p.x, p.y, p.z, 0.02, 4));
    return;
  }
  if (!neck && !head) return void(p.tone(0.92));
  // (the head ends on a line of its own, wherever the flesh's two parts meet)
  const double mine = edge(y + 0.6 * z, 0.002, 0.008), near = y > -0.05 ? 1 : 0;
  p.set(c["neck"]).mix(c["head"], mine);
  if (face == "banded") {
    // white over the eye and under it, and the line of the eye between them
    if (build == "quail") p.mix(c["light"], max(1 - edge(abs(ey - 0.024 - 0.25 * max(0, ez)), 0.0055, 0.002), 1 - edge(abs(hypot(ez - 0.012, ey + 0.012) - 0.036), 0.0055, 0.002)) * near * (ez < -0.03 && ey > -0.02 && ey < 0.014 ? 0 : 1) * (1 - edge(ey, 0.034, 0.002)));
    else p.mix(c["skin"], near * (1 - edge(min(hypot((ez + 0.004) / 0.027, (ey - 0.0165) / 0.0062), hypot((ez + 0.001) / 0.022, (ey + 0.018) / 0.0095)), 1, 0.08))).mix(c["dark"], 0.85 * near * (1 - edge(abs(ey + 0.002), 0.006, 0.002)) * (1 - edge(abs(ez), 0.046, 0.004)));
  } else if (face == "bare") {
    // a turkey goes from blue to red down his neck; a guineafowl is white in the face and blue below
    if (build == "turkey") p.set(c["skin"]).mix(c["wattle"], 0.95 * max(neck ? 1 - edge(p.s, 0.6 + 0.08 * noise(p.x, p.y, p.z, 0.03, 2), 0.05) : 0, edge(0.35 * z - y, 0.018, 0.006) * edge(z, 0.012, 0.01))).tone(0.86 + 0.24 * noise(p.x, p.y, p.z, 0.011, 5));
    else p.set(c["skin"]).mix(c["neck"], edge(-ez - 0.7 * max(0, -ey - 0.01), 0.02, 0.004)).mix(c["neck"], 1 - near).tone(0.94 + 0.1 * noise(p.x, p.y, p.z, 0.014, 5));
  } else if (face == "mask") {
    const double f = hypot((ez - 0.004) / 0.036, (ey + 0.003) / 0.026);
    p.mix(c["wattle"], near * (1 - edge(f, 1, 0.05)));
    if (f < 1 && near) p.tone(0.86 + 0.26 * noise(p.x, p.y, p.z, 0.0065, 3));
  }
  if (neck && o["cape"] != "ruff") p.tone(0.92 + 0.14 * noise(p.x, p.y, p.z, 0.02, 3));
  if (p.on == "lid") p.tone(0.88);
}
const RGB& featherColor(const Str& kind, double up, double on, bool back, const RGBs& c) {
  if (kind == "body") return back ? c["back"] : on > 0.06 || up > -0.03 ? c["breast"] : c["belly"];
  if (kind == "fluff") return c["belly"];
  if (kind == "collar" || kind == "cape") return c["neck"];
  if (kind == "crest" || kind == "mane") return c["crest"];
  if (kind == "scale") return c["back"];
  if (kind == "tail" || kind == "stiff" || kind == "uppertail" || kind == "undertail") return c["tail"];
  if (kind == "primary") return c["primary"];
  if (kind == "secondary") return c["wing"];
  return kind == "under" ? c["lining"] : c["cover"];
}
void paintPlume(Spot& p, const Barb& b, const RGBs& c, const Traits& t) {
  const Rec<Str>& o = t.options;
  const Str &pat = t.pattern, &kind = b.kind, &build = o["build"], &tail = o["tail"];
  const auto [small, quill, isTail, shaft, rim] = sort(b);
  const auto [up, on] = kin().inside(t, p.y, p.z);
  const bool plain = pat == "plain";
  const double e = abs(b.u);
  if (kind == "eye") {
    static const Str rings[] = {"core", "ring", "bronze", "halo"};
    return void(p.set(c[rings[static_cast<int>(fx::round(b.u))]]).tone(1 + 0.12 * (b.v - 0.5) * (plain ? 0.3 : 1)));
  }
  if (kind == "herl" || kind == "fork") {
    // a pale rib, and barbs of green that go to gold at their ends
    p.set(c["herl"]).mix(c["gold"], 0.7 * edge(e, 0.5, 0.4) * edge(b.v, 0.2, 0.3)).tone(0.84 + 0.22 * mod(b.i * 7.31, 1)).tone(lerp(0.72, 1, smoothstep(0, 0.5, b.v)));
    if (e < 0.2) p.mix(plain ? c["light"] : c["halo"], 0.55 * (1 - 0.6 * b.v));
    return;
  }
  const bool back = up > 0.03 && on < 0.1, covert = kind == "covert" || kind == "lesser", tailed = kind == "tail" || kind == "uppertail" || kind == "undertail";
  if (kind == "wing") return void(p.set(c["cover"]).tone(0.9));
  p.set(featherColor(kind, up, on, back, c));
  if (kind == "body" && !back && !plain) p.mix(c["coat"], on < 0.02 && up > -0.05 ? 0.8 : 0);
  if (kind == "cape") {
    p.mix(c["dark"], max(1 - edge(abs(b.v - 0.83), 0.052, 0.01), 1 - edge(abs(b.v - 0.6), 0.062, 0.01)));
    return drawn(p, b, 0.7);
  }
  if (kind == "crest" || kind == "mane") {
    if (plain && o["crest"] == "crown") drawn(p, b, 0.5);
    else p.tone(kind == "mane" ? 0.92 + 0.16 * b.v : b.v > 0.7 ? 1.1 : 0.7);
    return;
  }
  if (tailed) {
    if (tail == "wheel") {
      if (build == "grouse") p.mix(c["band"], 0.9 * edge(noise(p.x * 1.6, p.y * 1.6, b.i * 3 + b.v * 0.05, 0.02, 3), 0.62, 0.05) * (1 - edge(abs(b.v - 0.62), 0.12, 0.04)));
      else p.mix(c["band"], 0.55 * bars(b, 13, 0.4, 0.3) * (1 - edge(b.v, 0.76, 0.02))).mix(c["band"], 1 - edge(abs(b.v - 0.83), 0.055, 0.01));
      p.mix(c["tip"], edge(b.v, 0.93, 0.012));
    } else if (tail == "long") p.mix(c["band"], 0.92 * bars(b, kind == "tail" ? 15 * (1 - 0.4 * b.i) : 4, pat == "barred" ? 0.3 : 0.34, 0.5) * edge(b.v, 0.06, 0.02) * (plain && kind != "tail" ? 0.2 : 1)).mix(c["tip"], plain && kind != "tail" ? 0.8 : 0.4 * edge(e, 0.75, 0.1));
    else if (!plain && pat != "spotted") p.mix(c["dark"], 0.6 * bars(b, 7, 0.35, 0.2)).mix(c["light"], 0.5 * edge(b.v, 0.95, 0.01));
  }
  if (kind == "scale" || (kind == "body" && back && (pat == "royal" || pat == "scaled") && build == "peacock")) {
    p.mix(c["gold"], 0.45 * (1 - edge(e, 0.5, 0.2)) * edge(b.v, 0.5, 0.2));
    if (!plain) p.mix(c["dark"], 0.9 * rim);
    else drawn(p, b);
    return;
  }
  if (pat == "royal" && (covert || kind == "tertial")) {
    p.mix(c["dark"], 0.88 * edge(noise(p.x * 0.4, p.y * 1.1, p.z * 0.5, 0.017, 6), 0.53, 0.06));
    return drawn(p, b, 0.6);
  }
  if (pat == "scaled") {
    const bool quail = build == "quail", scaly = quail ? kind == "body" && !back && up < 0 : kind == "body" || kind == "collar";
    if (quail && kind == "body" && !back && up < -0.02 && on < 0.09) p.set(c["belly"]);
    if (scaly) return void(p.mix(c["dark"], 0.85 * rim).mix(quail ? c["light"] : c["back"], 0.4 * (1 - edge(e, 0.5, 0.2)) * edge(b.v, 0.45, 0.15) * (1 - rim)));
    if (quail && kind == "body" && up < 0.06 && !back) p.mix(c["light"], 0.7 * (1 - edge(e, 0.2, 0.1)));
  }
  if (pat == "laced") {
    if (quill) p.mix(c["light"], 0.85 * bars(b, kind == "primary" ? 9 : 7, 0.42, 0.25)).mix(c["dark"], 0.2);
    else if (small) return void(p.mix(c["gold"], 0.35 * edge(b.v, 0.6, 0.1) * (1 - rim)).mix(c["dark"], 0.92 * rim));
  }
  if (pat == "spotted") {
    if (small) p.mix(c["light"], (1 - edge(abs(b.v - 0.72), kind == "body" ? 0.065 : 0.09, 0.01)) * (1 - edge(e, kind == "body" ? 0.2 : 0.62, 0.04)) * (kind == "collar" ? 0.2 : 1));
    else p.mix(c["light"], 0.9 * bars(b, 8, 0.3, 0) * (e > 0.1 ? 1 : 0));
  }
  if (pat == "barred" && (small ? back || covert || kind == "collar" : quill)) p.mix(c["dark"], 0.75 * (small ? rim * (kind == "collar" ? 0.3 : 1) : bars(b, 9, 0.24, 0.6)));
  if (pat == "mottled") {
    if (small && kind != "collar") p.mix(c["dark"], 0.5 * edge(noise(p.x, p.y, p.z, 0.022, 7), 0.56, 0.08)).mix(c["light"], (kind == "fluff" ? 0.5 : 0.22) * edge(b.v, 0.84, 0.03));
    if (quill) p.mix(c["dark"], 0.5 * bars(b, 8, 0.36, 0.3));
    if (kind == "collar") p.mix(c["dark"], 0.5 * rim);
    if (build == "peacock" && kind == "collar") return;
  }
  if (pat == "collared") {
    if (kind == "collar") {
      p.mix(c["light"], up > 0.02 ? 1 - edge(abs(p.y - (kin().jointsOf(t).neck[0][0] + 0.052)), 0.02, 0.004) : 0);
      return drawn(p, b, 0.6);
    }
    if (kind == "body" && !back) p.mix(c["dark"], 0.95 * edge(b.v, 0.82, 0.02) * (1 - edge(e, 0.72, 0.06)));
    if (back || covert || kind == "tertial") p.mix(c["dark"], 0.8 * rim).mix(c["light"], 0.4 * (1 - edge(e, 0.55, 0.1)) * edge(b.v, 0.45, 0.1) * (1 - rim));
    if (quill) p.mix(c["dark"], 0.45 * bars(b, 8, 0.34, 0.3));
  }
  drawn(p, b);
}
void paint(Spot& p, const RGBs& c, const Traits& t) {
  if ((p.part == "shank" || p.part == "toe") && p.on.empty()) {
    scales(p, c["legs"], c["scale"], 0.016);
    p.on = "skin";
    return;
  }
  const Barb* b = barb(p);
  if (b && (b->kind == "bill" || b->kind == "billLow")) return void(p.set(c["beak"]).mix(c["beakTip"], 0.85 * edge(b->v, 0.72, 0.05)).tone(b->kind == "billLow" ? 0.9 : 1 + 0.08 * (1 - abs(b->u))).tone(1 - 0.22 * edge(abs(b->u), 0.93, 0.05)));
  if (b) return paintPlume(p, *b, c, t);
  paintSkin(p, c, t);
}

// ---- its feathers ------------------------------------------------------------------------------------------------------------------------------
/** Where a feather of the tail lies, `m` -1 to 1 from its right edge to its left one: a place along it, its outside, the bones it goes with. */
struct Ray {
  Vec3 p, d, out;
  Str side;
  /** Between the bones `i` and `i` + 1 of that side, `w` of the way (0 is the tail's own in the middle). */
  int i = 0;
  double w = 0;
  Vec3 at(double l) const { return p.clone().addScaledVector(d, l); }
  /** `x` of it goes with the train's outer half. */
  Skin skin(const Kit& k, double x) const {
    Named<double> all;
    all[i ? side + "Fan" + std::to_string(i) : Str("Tail1")] = (1 - w) * (1 - x);
    all[side + "Fan" + std::to_string(i + 1)] = w * (1 - x);
    if (x > 0) {
      all[i ? side + "Lash" + std::to_string(i) : Str("Lash0")] = (1 - w) * x;
      all[side + "Lash" + std::to_string(i + 1)] = w * x;
    }
    return k.skel.skin(all);
  }
};
Ray ray(const Skel& s, const Str& tail, double m, double root = 0.05) {
  const auto [axis, up] = lying(s);
  const int fans = birdOf(s).fans;
  const double g = m < 0 ? -1 : 1, e = abs(m), b = tentOf(tail) * e * DEG, q = shutOf(tail) * e * DEG, f = e * fans;
  const Vec3 lat = Vec3(g * cos(b), 0, 0).addScaledVector(up, -sin(b));
  Ray r;
  r.d = axis.clone().multiplyScalar(cos(q)).addScaledVector(lat, sin(q));
  r.out = up.clone().multiplyScalar(cos(b)).add({g * sin(b), 0, 0});
  r.p = v3(s.j("Tail1")).addScaledVector(axis, -0.02).addScaledVector(lat, e * root);
  r.side = g > 0 ? "Left" : "Right";
  r.i = static_cast<int>(min(fans - 1, floor(f)));
  r.w = f - r.i;
  return r;
}
struct Vane {
  List<Vec3> line;
  Vec3 out;
  double wide = 0;
  /** How big its eye is; 0 is a fork. */
  double eye = 0;
  double i = 0;
  Fn<Skin(double v)> skin;
};
void put(Floats& to, int at, const Vec3& p) { for (int e = 0; e < 3; e++) to[at * 3 + e] = static_cast<float>(p[e]); }
/** One feather of the train: a stem, barbs that get longer towards its end, and there an eye or a fork. */
void vane(Kit& k, const Vane& o) {
  const Curve c = curve(o.line);
  const bool far = k.detail < 0.65;
  const Doubles vs = far ? Doubles{0, 0.35, 0.7, 0.9, 1} : Doubles{0, 0.2, 0.4, 0.6, 0.76, 0.88, 0.96, 1}, us{-1, -0.12, 0.12, 1};
  const int rows = static_cast<int>(vs.size());
  const List<Skin> skins = mapped(vs, o.skin);
  const auto way = [&](double v) { return c(min(1, v + 0.04)).sub(c(max(0, v - 0.04))).normalize().clone(); };
  Floats P(rows * 4 * 3), H(P.size());
  for (int r = 0; r < rows; r++) {
    const double v = vs[r], w = o.wide * (o.eye ? lerp(0.24, 1, smoothstep(0.08, 0.7, v)) * (v > 0.95 ? (v > 0.99 ? 0.42 : 0.78) : 1) : lerp(0.2, 1.1, smoothstep(0.1, 0.95, v)));
    const Vec3 q = c(v), d = way(v), side = Vec3().crossVectors(o.out, d).normalize(), out = Vec3().crossVectors(d, side);
    for (int j = 0; j < 4; j++) {
      const double u = us[j], e = abs(u);
      put(P, r * 4 + j, q.clone().addScaledVector(side, u * w).addScaledVector(out, -0.12 * w * u * u).addScaledVector(d, o.eye ? -0.25 * w * e : o.wide * e * 0.8 * smoothstep(0.6, 1, v)));
      put(H, r * 4 + j, out);
    }
  }
  Sink& S = k.sink("coat");
  const auto tag = [&](int from, std::string_view kind, double v, double u) { k.tags.push_back({.sink = "coat", .from = from, .to = from + 1, .on = "~" + Str(kind) + "~" + fixed(o.i, 3) + "~" + fixed(v, 3) + "~" + text(u)}); };
  int base = S.count();
  addGrid(S, rows, 4, P, [&](int r, int) -> const Skin& { return skins[r]; }, {.hint = &H});
  for (int r = 0; r < rows; r++) for (int j = 0; j < 4; j++) tag(base + r * 4 + j, o.eye ? "herl" : "fork", vs[r], us[j]);
  if (!o.eye) return;
  // the eye, ring by ring, each with an edge of its own; the dark heart in it is dented towards the tip
  const double len = o.line.front().distanceTo(o.line.back()), v0 = 1 - (o.eye * 1.02) / len, R[] = {0, 0.4, 0.63, 0.86, 1.06};
  const Vec3 m = c(v0), d = way(v0), side = Vec3().crossVectors(o.out, d).normalize(), out = Vec3().crossVectors(d, side);
  const int n = far ? 8 : 12;
  const Skin sk = o.skin(v0);
  for (int b = 0; b < 4; b++) {
    Floats Q(2 * (n + 1) * 3), N(Q.size());
    for (int r = 0; r < 2; r++) for (int j = 0; j <= n; j++) {
      const int at = b + r;
      const double a = (double(j) / n) * TAU, e = R[at] * o.eye * (at == 1 ? 1 - 0.34 * exp(-pow(cos(a) - 1, 2) / 0.05) : 1), y = cos(a) * e, x = sin(a) * e * (at > 2 ? 0.84 : 0.88);
      put(Q, r * (n + 1) + j, m.clone().addScaledVector(d, y - (at < 3 ? 0.1 * o.eye : 0)).addScaledVector(side, x).addScaledVector(out, 0.0045 + 0.004 * (1 - R[at])));
      put(N, r * (n + 1) + j, out);
    }
    base = S.count();
    addGrid(S, 2, n + 1, Q, [&](int, int) -> const Skin& { return sk; }, {.hint = &N});
    for (int r = 0; r < 2; r++) for (int j = 0; j <= n; j++) tag(base + r * (n + 1) + j, "eye", R[b + r], b);
  }
}
void train(Kit& k, double tl, double far) {
  const Str tail = "train";
  const Skel& s = k.skel;
  // eight rows, the shortest on top; every other one stands in the gaps of the one before
  constexpr int rows = 7;
  const double big = pow(tl / 1.1, 0.75), spot = k.b("eyespots") * big;
  for (int r = 0; r <= rows; r++) {
    const bool last = r == rows, between = r % 2 && !last;
    const double f = double(r) / rows, high = 0.06 * (1 - f) + 0.004;
    const int n = static_cast<int>(fx::round((last ? 24 : lerp(8, 20, pow(f, 0.85))) * far));
    for (int i = 0; i < n + (between ? 0 : 1); i++) {
      const double m = clamp(((i + (between ? 0.5 : 0)) / n) * 2 - 1, -1, 1), l = tl * (last ? 1.02 : lerp(0.3, 0.98, double(r) / (rows - 1))) * (1 - 0.13 * m * m), lift = high - 0.042 * abs(m);
      const Ray a = ray(s, tail, m, 0.045);
      vane(k, {
        .line = mapped(Doubles{0, 0.25, 0.5, 0.75, 1}, [&](double v) { return a.at(l * v).addScaledVector(a.out, lift + 0.1 * l * (v * v - v)).clone(); }),
        .out = a.out, .wide = (last ? 0.07 : lerp(0.038, 0.066, f)) * big, .eye = last ? 0 : lerp(0.031, 0.06, f) * spot, .i = mod(r * 0.37 + i * 0.618, 1),
        .skin = [&](double v) { return a.skin(k, smoothstep(0.32, 0.82, (v * l) / tl)); },
      });
    }
  }
  // gold scales over where they grow, and behind them the short brown tail that holds it all up
  for (int r = 0; r < 4; r++) for (int i = 0; i < 9 - r; i++) {
    const int n = 9 - r;
    const double m = ((i + (r % 2) * 0.5) / (n - 0.5)) * 1.8 - 0.9, l = tl * (0.24 - 0.045 * r);
    const Ray a = ray(s, tail, m, 0.07);
    feather(k, "scale", {.line = {a.at(-0.03).addScaledVector(a.out, 0.04 + 0.006 * r), a.at(l).addScaledVector(a.out, 0.052 + 0.005 * r)}, .out = a.out, .wide = 0.03, .tip = 0.1, .fine = 0, .skin = a.skin(k, 0), .i = abs(m)});
  }
  for (int i = 0; i < 13; i++) {
    const double m = (double(i) / 12) * 2 - 1, l = 0.34 * sqrt(k.b("tail")) * (1 - 0.12 * m * m);
    const Ray a = ray(s, tail, m, 0.045);
    feather(k, "stiff", {.line = {a.at(0).addScaledVector(a.out, -0.014 - 0.002 * (i % 2) - 0.046 * abs(m)), a.at(l).addScaledVector(a.out, -0.03 - 0.002 * (i % 2) - 0.046 * abs(m))}, .out = a.out, .wide = 0.036, .tip = 0.1, .fine = 1, .skin = a.skin(k, 0), .i = abs(m)});
  }
}
void wheel(Kit& k, double tl, double far) {
  const double w = 0.054 * (0.4 + 0.6 * k.b("tail"));
  const auto row = [&](std::string_view kind, double many, double l, double lift, int fine) {
    const int n = static_cast<int>(fx::round(many * far));
    for (int i = 0; i < n; i++) {
      const double m = (double(i) / (n - 1)) * 2 - 1, len = l * (1 - 0.08 * m * m);
      const Ray a = ray(k.skel, "wheel", m, 0.055);
      feather(k, kind, {.line = {a.at(-0.01).addScaledVector(a.out, lift + (i % 2) * 0.002 - 0.008 * abs(m)), a.at(len).addScaledVector(a.out, lift * 0.8 + (i % 2) * 0.002 - 0.008 * abs(m))}, .out = a.out, .wide = w / far, .tip = 0.02, .droop = 0.02, .fine = fine, .skin = a.skin(k, 0), .i = abs(m)});
    }
  };
  row("tail", 18, tl, 0, 2);
  row("uppertail", 15, tl * 0.62, 0.012, 1);
  row("uppertail", 12, tl * 0.4, 0.022, 1);
  row("uppertail", 9, tl * 0.24, 0.031, 0);
  row("undertail", 11, tl * 0.36, -0.014, 0);
}
/** The middle ones all the way along both bones, the others shorter and shorter. */
void longTail(Kit& k, double tl) {
  const Fn<Skin(const Vec3&)> chain = k.chain(k.skel.roles.tail);
  constexpr int n = 13;
  for (int i = 0; i < n; i++) {
    const double m = (double(i) / (n - 1)) * 2 - 1, e = abs(m), l = tl * (e < 0.05 ? 1 : lerp(0.94, 0.3, pow(e, 0.62)));
    const Ray a = ray(k.skel, "long", m, 0.032);
    const List<Vec3> line = mapped(Doubles{0, 0.3, 0.6, 1}, [&](double v) { return a.at(l * v).addScaledVector(a.out, 0.016 * (1 - e) + (i % 2) * 0.002 + 0.05 * l * sin(PI * v)).clone(); });
    const Curve c = curve(line);
    FeatherOptions o{.line = line, .out = a.out, .wide = lerp(0.043, 0.03, e), .tip = 0.62, .cup = 0.4, .fine = e < 0.5 ? 3 : 2, .skin = a.skin(k, 0), .i = e};
    if (e < 0.4) o.skin = [&](double v) { return chain(c(v)); };
    feather(k, "tail", o);
  }
  for (int r = 0; r < 3; r++) for (int i = 0; i < 7 - r; i++) {
    const double m = ((i + (r % 2) * 0.5) / (6.5 - r)) * 1.8 - 0.9, l = 0.2 - 0.04 * r;
    const Ray a = ray(k.skel, "long", m, 0.05);
    feather(k, "uppertail", {.line = {a.at(-0.03).addScaledVector(a.out, 0.022 + 0.006 * r), a.at(l).addScaledVector(a.out, 0.03 + 0.004 * r)}, .out = a.out, .wide = 0.027, .tip = 0.35, .fine = 0, .skin = a.skin(k, 0), .i = abs(m)});
  }
}
void tailOf(Kit& k) {
  const Traits& t = k.traits;
  const Str& tail = t.options["tail"];
  const double tl = tailLength(t) * k.b("tail"), far = k.detail < 0.65 ? 0.72 : 1;
  if (tail == "train") return train(k, tl, far);
  if (tail == "wheel") return wheel(k, tl, far);
  if (tail == "long") return longTail(k, tl);
  const bool quail = is(t.options, {"quail"}), guinea = is(t.options, {"guinea"});
  tailFan(k, {.n = 11, .len = [&](double m) { return tl * (1 - 0.22 * m * m); }, .wide = quail ? 0.03 : 0.036, .open = 15, .tent = guinea ? 50.0 : 34, .tip = 0.12, .droop = guinea ? 0.1 : 0.03, .coverts = 2});
  // (`fan` in the plan's clips would turn its roof the wrong way as it opens)
  birdOf(k.skel).tent = 0;
}
/** The first down, and wings no longer than a thumb. */
void down(Kit& k, const Build& B, double hs, const BillLine& S) {
  const V3 eye = k.j("LeftEye");
  const double front = S.line[0][2] + 0.012, low = k.j("Head")[1] + 0.03 * hs, wl = k.b("wings");
  ShagOptions o{.len = 0.05 * k.b("fluff"), .wide = 0.015, .thick = 0.6, .droop = 0.12, .gap = 0.0262, .rise = 0.4, .way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.2, -0.45, -0.9); }, .vary = 0.8};
  k.shag([](const ShagAt& q) { return q.part == "trunk" || (q.part == "neck" && q.s < 0.9) ? 1 : q.part == "thigh" ? 0.8 : 0; }, o);
  o.len = 0.036, o.wide = 0.0125, o.gap = 0.0238, o.rise = 0.3;
  o.way = [low](const Vec3& p, const Vec3& n) { return Vec3(n.x * 0.2, p.y < low ? -0.6 : 0, -0.9); };
  k.shag([&](const ShagAt& q) { return q.part == "head" && hypot(abs(q.x) - eye[0], q.y - eye[1], q.z - eye[2]) > B.eye * hs * 1.6 && q.z < front ? 1 : 0; }, o);
  V5 long_ = B.wing;
  for (double& l : long_) l = l * wl;
  wing(k, {.primaries = 6, .secondaries = 6, .tertials = 2, .long_ = long_, .wide = 0.022, .coverts = 2, .thick = 0.022, .off = 0.018});
}
void crestOf(Kit& k, double hs, const Str& kind) {
  const auto h = k.local("Head", hs);
  const Skin H = k.on("Head");
  const double big = k.b("crest");
  // stalks with a little fan on each, like pins in a cushion
  if (kind == "crown") crest(k, {.from = h(0, 0.05, 0.036), .to = h(0, 0.04, -0.006), .len = [&](double q) { return 0.105 * hs * big * (0.86 + 0.14 * sin(PI * q)); }, .wide = 0.0135 * hs * (0.6 + 0.4 * big), .n = 11, .lean = {64, 138}, .spread = 9, .tip = 0, .droop = 0, .stalk = 0.12});
  if (kind == "plume") for (int i = 0; i < 3; i++) {
    const double l = 0.118 * hs * big * (1 - 0.13 * i), u = i - 1;
    const Vec3 a = v3(h(0.002 * (i - 1), 0.072, 0.05 - 0.007 * i));
    const List<Vec3> line = mapped(Doubles{0, 0.3, 0.6, 0.85, 1}, [&](double v) { return a.clone().add({u * 0.012 * v, l * (1.06 * v - 0.62 * v * v * v), l * (0.02 * v + 0.72 * v * v * v)}).clone(); });
    feather(k, "crest", {.line = line, .out = {u * 0.6 + 0.35, 0.3, -0.8}, .wide = 0.017 * hs * (0.6 + 0.4 * big), .tip = 0.05, .cup = 0.5, .stalk = 0.22, .fine = 1, .skin = k.on("Crest"), .i = double(i) / 2});
  }
  if (kind == "mane") for (int i = 0; i < 30; i++) {
    const double f = double(i) / 29, u = mod(i * 0.618, 1) * 2 - 1, l = lerp(0.12, 0.1, f) * hs * big;
    const Vec3 a = k.flesh.onto(v3(h(u * 0.024, 0.09, lerp(0.052, -0.03, f)))).p, d = Vec3(u * 0.26, 0.42 - 0.35 * f, -1).normalize();
    const List<Vec3> line = mapped(Doubles{0, 0.35, 0.7, 1}, [&](double v) { return a.clone().addScaledVector(d, l * v).add({0, -l * 0.42 * v * v, 0}).clone(); });
    feather(k, "mane", {.line = line, .out = {u * 0.6, 1, 0.2}, .wide = 0.0095 * hs, .tip = 0.75, .cup = 0.3, .fine = 4, .skin = k.skel.skin({{"Head", 0.5}, {"Crest", 0.5}}), .i = f});
  }
  if (kind == "ears") k.sides([&](int s) {
    for (int i = 0; i < 3; i++) {
      const Vec3 a = v3(h(s * (0.019 + 0.003 * i), 0.044 - 0.006 * i, 0.0)), d = Vec3(s * 0.36, 0.62 - 0.12 * i, -0.8).normalize();
      const double l = (0.05 - 0.006 * i) * hs * big;
      feather(k, "crest", {.line = {a, a.clone().addScaledVector(d, l * 0.5), a.clone().addScaledVector(d, l).add({0, l * 0.12, 0})}, .out = {double(s), 0.6, 0.2}, .wide = 0.0085 * hs, .tip = 0.7, .cup = 0.35, .fine = 1, .skin = H, .i = double(i) / 2});
    }
  });
  if (kind == "casque") k.spike("casque", {h(0, 0.02, 0.022), h(0, 0.05, 0.012), h(0, 0.062 + 0.026 * big, -0.012)}, 0.019 * hs, H, {.tip = 0.42, .cols = 12, .flat = 0.62, .up = X, .steps = 8});
}
void turkeyHead(Kit& k, double hs) {
  const auto h = k.local("Head", hs);
  // what hangs over his bill, what hangs under it, and the beads round the foot of his neck
  const Vec3 a = v3(h(0, 0.033, 0.066));
  k.spike("wattle", {
    a.clone().add({0, -0.006, -0.014}), a.clone().add({0, 0.003 * hs, 0.009 * hs}), a.clone().add({0.012 * hs, -0.008 * hs, 0.024 * hs}),
    a.clone().add({0.022 * hs, -0.04 * hs, 0.026 * hs}), a.clone().add({0.023 * hs, -0.08 * hs, 0.022 * hs}),
  }, 0.0085 * hs, k.on("Snood"), {.tip = 0.8, .cols = 9, .steps = 14});
  const List<V3> N = mapped(k.skel.roles.neck, [&](const Str& b) { return k.j(b); });
  const V3 foot = N[0], n1 = N[1];
  constexpr int m = 9, n = 14;
  Floats P(m * n * 3), Q(P.size());
  List<Skin> skins;
  const double brow = h(0, -0.01, 0)[1];
  const Vec3 top = v3(h(0, -0.02, 0.06)), low(0, lerp(n1[1], N[2][1], 0.3), n1[2] + 0.052);
  for (int i = 0; i < m; i++) for (int j = 0; j < n; j++) {
    const double f = double(i) / (m - 1), q = (double(j) / (n - 1)) * PI * 2, w = 0.0065 * hs * (0.7 + 0.5 * f) * (1 - 0.7 * pow(f, 6)), d = 0.028 * hs * (0.75 + 0.35 * sin(PI * f)) * (1 - 0.6 * pow(f, 6)), wob = 0.0035 * sin(f * 15);
    const Vec3 c = top.clone().lerp(low, f).add({0, 0, 0.016 * sin(PI * f)});
    put(P, i * n + j, {sin(q) * w + wob * max(0, cos(q)), c.y, c.z + cos(q) * d});
    put(Q, i * n + j, {sin(q), 0, cos(q) * 0.4});
    const double down = clamp((brow - c.y) / (0.06 * hs), 0, 1);
    skins.push_back(k.skel.skin({{"Wattle", 0.35 + 0.4 * down}, {"Head", 0.65 * (1 - down)}, {"Neck3", 0.25 * down + 0.0001}}));
  }
  addGrid(k.sink("wattle"), m, n, P, [&](int i, int j) -> const Skin& { return skins[i * n + j]; }, {.hint = &Q});
  for (int i = 0; i < 26; i++) {
    const double f = double(i) / 25, q = clamp(mod(i * 2.4, TAU) - PI, -2.3, 2.3), y = lerp(foot[1] + 0.03, foot[1] - 0.02, f);
    const Opt<Vec3> hit = k.flesh.hit({0, y, foot[2]}, {sin(q), 0, cos(q)}, 0.4);
    if (hit) k.bead("wattle", *hit, (0.0115 + 0.006 * mod(i * 0.37, 1)) * (cos(q) > 0 ? 1.15 : 0.8), k.skinAt(*hit), {.rows = 6, .cols = 8});
  }
  // a beard, on his breast, where no beard belongs
  const Opt<Vec3> breast = k.flesh.hit(v3(trunk(k)(0, -0.02, 0.1)), {0, -0.12, 1}, 1);
  if (breast) for (int i = 0; i < 9; i++) {
    const double u = (double(i) / 8) * 2 - 1, w = mod(i * 0.618, 1) - 0.5;
    const Vec3 r = breast->clone().add({u * 0.008, w * 0.012, -0.014});
    k.spike("beard", {r, r.clone().add({u * 0.005, -0.012, 0.03}), r.clone().add({u * 0.01, -0.07, 0.036 + 0.006 * w}), r.clone().add({u * 0.014, -0.14 - 0.03 * abs(w), 0.012})}, 0.0052, k.on("Chest"), {.tip = 0.3, .cols = 5, .steps = 8});
  }
}
/** What stands on the head, hangs from it, or lies round it. */
void headgear(Kit& k, const Build& B, double hs) {
  const Rec<Str>& o = k.traits.options;
  const auto h = k.local("Head", hs);
  const Skin H = k.on("Head");
  const V3 e = k.j("LeftEye");
  const double r = B.eye * hs;
  crestOf(k, hs, o["crest"]);
  if (o["cape"] == "ruff") {
    // (a quail's neck has two bones, a peacock's four)
    const List<V3> n = mapped(k.skel.roles.neck, [&](const Str& b) { return k.j(b); });
    List<V3> line{h(0, 0.006, -0.012)};
    for (size_t i = std::min<size_t>(n.size(), 3); i-- > 1;) line.push_back(n[i]);
    line.push_back({0, n[0][1] + 0.02, n[0][2]});
    plumage(k, {
      .line = line, .gap = 0.026, .len = 0.105, .wide = 0.032, .kind = "cape", .tip = 0.02, .rise = 0.12,
      .where = [](const PlumageAt& q) { return q.n.z > 0.55 ? 0 : 0.62 + 0.5 * q.s; }, .way = [](const Vec3&, const Vec3& q) { return Pt(q.x * 0.5, -1, -0.5); }, .fine = 1, .lift = 0.01,
    });
  }
  if (o["face"] == "brow") k.sides([&](int s) {
    k.bead("wattle", {s * (e[0] + r * 0.1), e[1] + r * 1.5, e[2] - r * 0.1}, {r * 0.42, r * 0.85, r * 1.9}, H, {.rows = 8, .cols = 12, .warp = [](Vec3& p) {
      p.y += 0.45 * (1 - p.z * p.z) - 0.2;
      p.x += 0.12 * sin(p.z * 11);
    }, .turn = {6, 0, double(-14 * s)}});
  });
  if (o["build"] == "grouse") for (int i = 0; i < 16; i++) {
    const double u = mod(i * 0.618, 1) * 2 - 1, f = double(i) / 15, l = 0.055 * hs * (0.8 + 0.4 * mod(i * 0.37, 1));
    const Vec3 a = k.flesh.onto(v3(h(u * 0.02, -0.03, lerp(0.07, 0.03, f)))).p;
    feather(k, "crest", {.line = {a, a.clone().add({u * 0.01, -l * 0.55, 0.004}), a.clone().add({u * 0.012, -l, -0.012})}, .out = {u * 0.5, 0.1, 1}, .wide = 0.0085 * hs, .tip = 0.7, .fine = 4, .skin = H, .i = f});
  }
  if (o["build"] == "turkey") turkeyHead(k, hs);
  if (o["build"] == "guinea") k.sides([&](int s, const Str& side) {
    k.bead("wattle", v3(k.j(side + "Wattle")).add({s * 0.004, -0.013 * hs, 0.002}), {0.0042 * hs, 0.0175 * hs, 0.0115 * hs}, k.on(side + "Wattle"), {.rows = 8, .cols = 10, .turn = {10, double(24 * s), double(16 * s)}});
  });
}

// ---- itself ------------------------------------------------------------------------------------------------------------------------------------
Skel skeleton(const Traits& t) {
  const Rec<Str>& o = t.options;
  const Str &tail = o["tail"], &kind = o["crest"];
  Skel s = kin().skeleton(t, showy(o) ? FANS : 2);
  const double hs = kin().headOf(t);
  const V3 h = s.j("Head");
  const auto at = [&](double x, double y, double z) { return V3{x * hs, h[1] + y * hs, h[2] + z * hs}; };
  Named<double> sway;
  if (tail == "train") {
    const double l = tailLength(t) * t.body["tail"] * 0.52;
    s.bone("Lash0", "Tail1", ray(s, tail, 0).at(l).toArray());
    for (int i = 1; i <= FANS; i++) s.pair("Lash" + std::to_string(i), "Fan" + std::to_string(i), ray(s, tail, double(i) / FANS).at(l).toArray());
  }
  if (kind == "crown" || kind == "plume" || kind == "mane") s.bone("Crest", "Head", at(0, 0.044, 0.024)), sway["Crest"] = kind == "plume" ? 1 : 0.5;
  if (o["build"] == "turkey") s.bone("Snood", "Head", at(0, 0.03, 0.066)).bone("Wattle", "Head", at(0, -0.022, 0.04)), sway["Snood"] = 1.2, sway["Wattle"] = 1;
  if (o["build"] == "guinea") s.pair("Wattle", "Head", at(0.02, -0.014, 0.062)), sway["Wattle"] = 1;
  return dangle(std::move(s), sway);
}
void flesh(Kit& k) {
  const Traits& t = k.traits;
  k.flesh.cell = is(t.options, {"chick", "quail"}) ? 0.0138 : 0.013;
  figure(k, kin().buildOf(t), kin().headOf(t), {.brow = is(t.options, {"chick"}) ? 0 : is(t.options, {"grouse"}) ? 1.3 : 1});
}
void parts(Kit& k) {
  const Traits& t = k.traits;
  const Build& B = kin().buildOf(t);
  const double hs = kin().headOf(t), r = B.eye * hs;
  const Str& b = t.options["build"];
  const bool chick = b == "chick", quail = b == "quail", turkey = b == "turkey", guinea = b == "guinea", grouse = b == "grouse", round = chick || quail;
  k.eye({.at = k.j("LeftEye"), .r = r, .dir = {1, 0.05, chick ? 0.55 : 0.42}, .iris = round ? 0.96 : 0.9, .pupil = round ? 0.8 : 0.5, .lid = chick ? 6.0 : grouse ? 24 : turkey ? 18 : 13, .slant = grouse ? -16.0 : turkey ? 8 : 0, .rim = 0.3, .glint = 0.28});
  const BillLine S = billOf(t);
  bill(k, S);
  claws(k, chick ? 0.018 : 0.025, 0.0056);
  if (chick) down(k, B, hs, S);
  else {
    const double breast = k.j("Chest")[2];
    coat(k, B, {
      .gap = quail ? 0.05 : 0.046, .collar = turkey ? 0 : guinea ? 0.7 : static_cast<double>(k.skel.roles.neck.size()) - 0.8, .collarLong = b == "pheasant" || grouse ? 1.2 : 1.05,
      .back = [&](const Vec3& p) { return p.z < breast && k.flesh.normal(p.x, p.y, p.z).y > 0.5 ? 0.86 : 1; }, .fine = t.pattern == "spotted" ? 1 : 0,
    });
  }
  tailOf(k);
  headgear(k, B, hs);
  places(k, chick ? V2{0.034, 0.03} : V2{turkey ? 0.036 : 0.018, turkey || guinea ? 0.006 : 0.014});
}

// ---- its wardrobe ------------------------------------------------------------------------------------------------------------------------------
void crown(Kit& k) {
  const Str kind = k.opt("crest");
  const bool own = k.skel.has("Crest") && (kind == "crown" || kind == "plume");
  const HatPlace P = hatOn(k, 0.82, {.up = -0.3, .tilt = -5});
  const double r = P.r;
  const Skin& s = P.s;
  const Vec3 o = P(0, 0, 0);
  constexpr int n = 8;
  const auto at = [&](double q, double a, double y) { return P(sin(q) * a, y, cos(q) * a); };
  lathe(k.sink("gold"), {{0.95, 0.02}, {1.0, -0.02}, {1.09, 0.02}, {1.1, 0.1}, {1.03, 0.14}, {1.03, 0.4}, {1.1, 0.44}, {1.1, 0.52}, {1.02, 0.56}, {0.95, 0.52}}, P.m, s, {.cols = k.n(40)});
  for (int i = 0; i < n; i++) {
    const double q = (double(i) / n) * TAU, h = (i + 0.5) / n * TAU, high = i % 2 ? 0.98 : 1.16;
    k.spike("gold", {at(q, 1.04, 0.4), at(q, 1.08, 0.72), at(q, 1.17, high)}, r * 0.17, s, {.tip = 0.12, .cols = 8, .flat = 0.4, .up = at(q, 1, 0).sub(o).normalize(), .steps = 6});
    k.bead(i % 2 ? "gold" : "pearl", at(q, 1.18, high + 0.06), r * (i % 2 ? 0.075 : 0.1), s, {.rows = 7, .cols = 10});
    k.bead(i % 2 ? "ruby" : "sapphire", at(q, 1.05, 0.27), {r * 0.115, r * 0.1, r * 0.115}, s, {.rows = 7, .cols = 10});
    k.bead("pearl", at(h, 1.045, 0.27), r * 0.05, s, {.rows = 5, .cols = 8});
  }
  if (own) {
    const double low = P(0, -0.15, 0).y;
    press(k, [&](const Vec3& p) { return hypot(p.x - o.x, p.z - o.z) < r * 1.15 && p.y > low ? 1 : -1; }, {"head", "body", "collar"});
    return;
  }
  lathe(k.sink("velvet"), {{0.95, 0.3}, {0.93, 0.62}, {0.7, 0.86}, {0.36, 0.95}, {0.001, 0.93}}, P.m, s, {.cols = k.n(26), .warp = [](Vec3& p, double q) { p.y += 0.05 * cos(q * 6) * (p.y - 0.3); }});
  k.bead("pearl", P(0, 0.98, 0), r * 0.1, s, {.rows = 6, .cols = 9});
  tuckAway(k, P.m);
}
void glasses(Kit& k) {
  const Vec3 e = v3(k.j("LeftEye")), n = Vec3(0.84, 0.02, 0.54).normalize();
  const double er = kin().buildOf(k.traits).eye * kin().headOf(k.traits), R = er * 1.45;
  const Vec3 c = e.clone().addScaledVector(n, er * 0.55);
  const Skin H = k.on("Head");
  const Mat4 m = upright(c, n, R);
  const auto mirrored = [](const Vec3& p) { return Vec3(-p.x, p.y, p.z); };
  k.sides([&](int s) {
    const Mat4 M = Mat4().makeScale(s, 1, 1).multiply(m);
    const LatheOpts o{.cols = 26, .flip = s < 0};
    lathe(k.sink("gold"), {{0.98, -0.05}, {1.12, 0}, {1.14, 0.16}, {1.0, 0.24}, {0.9, 0.3}, {0.94, 0.38}}, M, H, o);
    lathe(k.sink("shell"), {{0.9, 0.34}, {0.92, 0.6}, {1.06, 1.1}, {1.16, 1.32}}, M, H, o);
    for (const auto& [y, a] : {V2{0.72, 0.985}, V2{1.0, 1.05}}) lathe(k.sink("gold"), {{a - 0.05, y - 0.05}, {a + 0.05, y - 0.03}, {a + 0.05, y + 0.03}, {a - 0.05, y + 0.05}}, M, H, o);
    lathe(k.sink("gold"), {{1.1, 1.26}, {1.26, 1.3}, {1.29, 1.42}, {1.22, 1.5}, {1.1, 1.5}, {1.06, 1.38}}, M, H, o);
    lathe(k.sink("glass"), {{1.1, 1.4}, {0.7, 1.47}, {0.001, 1.5}}, M, H, o);
  });
  // a bridge of two bars over the brow, and the wheel between them that nobody ever turns the right way
  const Vec3 top = k.flesh.hit({0, e.y, c.z + R * 0.35}, UP, 1).value_or(e.clone().setX(0).add({0, R, 0})), hub = top.clone().add({0, R * 0.3, 0});
  for (const auto& [y, on] : {V2{0.5, 0.05}, V2{1.18, 0.5}}) {
    const Vec3 a = c.clone().addScaledVector(n, R * y).add({-R * 0.5, R * 0.78, 0}), h = hub.clone().add({0, 0, R * on}), arch(0, R * 0.12, 0);
    k.cord("gold", {a, a.clone().lerp(h, 0.6).add(arch), h, mirrored(a.clone().lerp(h, 0.6)).add(arch), mirrored(a)}, R * 0.1, H, {.cols = 7});
  }
  k.cord("gold", {hub.clone().add({0, 0, -R * 0.12}), hub.clone().add({0, 0, R * 0.68})}, R * 0.11, H, {.cols = 8});
  sweep(k.sink("gold"), {hub.clone().add({0, 0, R * 0.16}), hub.clone().add({0, 0, R * 0.42})}, R * 0.27, H, {.cols = 14, .caps = true});
  const Vec3 from = c.clone().addScaledVector(n, R * 0.1).add({R * 0.3, 0, -R * 1.02});
  List<Vec3> back;
  for (const RingPoint& q : k.ring(e.clone().setX(0), {0, 1, 0.12}, 40, R * 0.08)) if (q.p.z < from.z - R * 0.1) back.push_back(q.p);
  std::stable_sort(back.begin(), back.end(), [&](const Vec3& a, const Vec3& b) { return atan2(a.x, e.z - a.z) < atan2(b.x, e.z - b.z); });
  if (back.size() > 2) k.cord("ribbon", listOf<Vec3>(mirrored(from), back, from), Girth(R * 0.06, R * 0.22), H, {.cols = 6, .up = UP});
}
void cape(Kit& k) {
  const auto T = trunk(k);
  double wide = 0;
  for (const V5& r : kin().buildOf(k.traits).trunk) wide = max(wide, r[2]);
  const double L = k.b("length"), w = wide * k.b("bulk"), near = 0.07;
  const List<V3> line = mapped(Doubles{-0.235, -0.15, -0.05, 0.05, 0.13, 0.17}, [&](double z) { return T(0, 0.02, z * L); });
  Sheet G = k.cover("velvet", line, {.reach = [&](double f) { return w * lerp(1.95, 1.35, smoothstep(0, 1, f)) * (1 - 0.18 * smoothstep(0.86, 1, f)); }, .off = 0.036, .thick = 0.006, .rows = 20, .cols = 30, .flare = 0.1});
  const int rows = static_cast<int>(G.size()) - 1, cols = static_cast<int>(G[0].size());
  press(k, [&](const Vec3& p) {
    for (const auto& row : G) for (const Vec3& q : row) if (q.distanceToSquared(p) < near * near) return 1;
    return -1;
  }, {"body", "covert", "lesser", "tertial", "secondary", "collar", "cape", "fluff"});
  // a gold edge, a band of fur inside it with the black tips of the little tails it was made of
  const auto n = [&](const Vec3& p) { return k.flesh.normal(p.x, p.y, p.z); };
  List<Vec3> edge, inner;
  for (int r = rows; r >= 0; r--) edge.push_back(G[r][0]);
  for (int j = 1; j < cols - 1; j++) edge.push_back(G[0][j]);
  for (int r = 0; r <= rows; r++) edge.push_back(G[r][cols - 1]);
  k.cord("trim", edge, 0.0062, k.trunkAt, {.cols = 6});
  for (int r = rows - 1; r > 0; r--) inner.push_back(G[r][1].clone().lerp(G[r][2], 0.3));
  for (int j = 2; j < cols - 2; j++) inner.push_back(G[1][j]);
  for (int r = 1; r < rows; r++) inner.push_back(G[r][cols - 2].clone().lerp(G[r][cols - 3], 0.3));
  for (Vec3& p : inner) p.addScaledVector(n(p), 0.004);
  k.cord("fur", inner, Girth(0.0085, 0.019), k.trunkAt, {.cols = 8, .up = UP});
  const Curve c = curve(inner);
  constexpr int m = 22;
  for (int i = 0; i < m; i++) {
    Vec3 p = c((i + 0.5) / m);
    const Vec3 o = n(p), d = c(min(1, (i + 0.7) / m)).sub(p).normalize();
    p.addScaledVector(o, 0.009);
    k.bead("tail", p, {0.0036, 0.0036, 0.0105}, k.trunkAt(p), {.rows = 5, .cols = 6, .turn = facing(d.clone().cross(o).normalize())});
  }
  // small gold stars all over the velvet, in rows that miss each other
  for (int r = 4; r < rows - 2; r += 3) for (int j = 5 + (mod(double(r) / 3, 2) < 1 ? 0 : 2); j < cols - 4; j += 4) {
    const Vec3 p = G[r][j], o = n(p), x = Vec3().crossVectors(o, UP).normalize(), y = Vec3().crossVectors(x, o);
    for (const Vec3& d : {y, x}) k.cord("trim", mapped(Doubles{-1, 0, 1}, [&](double e) { return p.clone().addScaledVector(d, e * 0.0095).addScaledVector(o, 0.0015).clone(); }), 0.0022, k.trunkAt(p), {.cols = 5});
  }
  // the collar, thick and soft, and a clasp with a chain on his breast
  const NeckRing a = neckRing(k, k.skel.roles.neck.size() > 3 ? 0.06 : 0.1);
  const List<Vec3> R = mapped(k.ring(a.at, a.ahead, 30, 0.013), [](const RingPoint& q) { return q.p; });
  loop(k, "fur", R, {0.0145, 0.03}, k.skinAt, a.ahead);
  for (int i = 0; i < 15; i++) {
    const Vec3 p = R[i * 2], o = p.clone().sub(a.at).normalize();
    k.bead("tail", p.clone().addScaledVector(o, 0.013).addScaledVector(a.ahead, i % 2 ? 0.011 : -0.011), {0.0042, 0.011, 0.0042}, k.skinAt(p), {.rows = 5, .cols = 6});
  }
  const Vec3 f = *std::max_element(R.begin(), R.end(), [](const Vec3& b, const Vec3& p) { return b.z < p.z; }), o = Vec3(0, -0.15, 1).normalize();
  const Skin S = k.skinAt(f);
  const auto at = [&](double s) { return f.clone().add({s * 0.034, -0.012, -0.004}).addScaledVector(o, 0.02).clone(); };
  for (const int s : {1, -1}) {
    k.bead("clasp", at(s), {0.0155, 0.0155, 0.0075}, S, {.rows = 8, .cols = 14, .turn = facing(o)});
    k.bead("gem", at(s).addScaledVector(o, 0.006), {0.0082, 0.0082, 0.005}, S, {.rows = 6, .cols = 10, .turn = facing(o)});
  }
  for (const double dip : {0.022, 0.04}) {
    const Curve chain = curve(mapped(Doubles{-1, -0.5, 0, 0.5, 1}, [&](double s) { return Vec3(s * 0.034, f.y - 0.014 - dip * (1 - s * s), at(0).z + 0.002 * (1 - s * s) + 0.12 * dip); }));
    for (int i = 1; i < 14; i++) k.bead("clasp", chain(double(i) / 14), i % 2 ? Radius(0.0032, 0.0032, 0.0032) : Radius(0.0046, 0.0026, 0.0026), S, {.rows = 4, .cols = 6});
  }
}
void anklets(Kit& k) {
  k.sides([&](int, const Str& side) {
    const Shank leg = shankOf(k, side, 0.36);
    const Vec3 &p = leg.p, &up = leg.up;
    const double r = leg.r, R = r * 1.16 + 0.002, h = max(r * 1.5, 0.02), b = max(r * 0.42, 0.0062);
    const Skin sk = k.on(side + "Foot");
    const Mat4 m = upright(p, up, 1);
    const auto P = [&](double q, double a, double y) { return Vec3(sin(q) * a, y, cos(q) * a).applyMatrix4(m).clone(); };
    lathe(k.sink("band"), {{R * 0.8, -h / 2}, {R * 1.12, -h / 2}, {R * 1.2, -h * 0.4}, {R * 1.2, h * 0.4}, {R * 1.12, h / 2}, {R * 0.8, h / 2}}, m, sk, {.cols = 20});
    for (const double y : {-0.34, 0.34}) for (int i = 0; i < 12; i++) k.cord("stitch", {P((double(i) / 12) * TAU, R * 1.21, y * h), P(((i + 0.55) / 12) * TAU, R * 1.21, y * h)}, r * 0.06, sk, {.cols = 4});
    for (int i = 0; i < 7; i++) k.bead("bead", P((double(i) / 7) * TAU, R * 1.2, 0), r * 0.2, sk, {.rows = 5, .cols = 7});
    // round bells on short rings, with the slit every bell of that kind has
    for (int i = 0; i < 7; i++) {
      const double q = ((i + 0.5) / 7) * TAU;
      const Vec3 o = P(q, 1, 0).sub(p).normalize(), at = P(q, R * 1.24 + b * 0.55, -h * 0.5 - b * 0.7);
      k.cord("bell", {P(q, R * 1.18, -h * 0.4), at.clone().addScaledVector(up, b * 0.85)}, b * 0.2, sk, {.cols = 5});
      k.bead("bell", at, b, sk, {.rows = 9, .cols = 12});
      k.bead("slit", at.clone().addScaledVector(up, -b * 0.42).addScaledVector(o, b * 0.68), {b * 0.5, b * 0.13, b * 0.3}, sk, {.rows = 4, .cols = 8, .turn = facing(o)});
    }
  });
}
void wreath(Kit& k) {
  const NeckRing a = neckRing(k, k.skel.roles.neck.size() < 3 ? 0.24 : 0.15);
  const double size = max(0.05, a.r * 0.8);
  const List<RingPoint> ring = k.ring(a.at, a.ahead, 32, size * 0.16);
  const List<Vec3> pts = mapped(ring, [](const RingPoint& q) { return q.p; }), ways = mapped(ring, [](const RingPoint& q) { return q.n; });
  const Vec3& up = a.ahead;
  for (const int e : {0, 1, 2}) loop(k, "twig", mapped(ring, [&](const RingPoint& q, int i) {
    const double w = (double(i) / 32) * TAU * 5 + e * 2.1;
    return q.p.clone().addScaledVector(q.n, sin(w) * size * 0.07).addScaledVector(up, cos(w) * size * 0.07).clone();
  }), size * 0.055, k.skinAt);
  const Curve c = curve(listOf<Vec3>(pts, pts[0])), o = curve(listOf<Vec3>(ways, ways[0]));
  constexpr int n = 30;
  static const Str leaves[] = {"leaf", "leaf2", "leaf3"};
  for (int i = 0; i < n; i++) for (const int e : {1, 0, -1}) {
    const double f = (i + 0.33 * e + 0.5) / n, w = mod(i * 0.618 + e * 0.37 + 2, 1), l = size * (0.62 + 0.25 * w);
    const Vec3 p = c(f), out = o(f).normalize(), t = Vec3().crossVectors(up, out).normalize();
    const Vec3 d = out.clone().multiplyScalar(0.5 + 0.3 * (e == 0 ? 1 : 0)).addScaledVector(up, e * 0.85).addScaledVector(t, 0.55 * (w - 0.35) * 2).normalize();
    k.lock(p.clone().addScaledVector(out, size * 0.04), d, {.len = l, .wide = l * 0.27, .thick = 0.16, .droop = 0.12, .flat = t, .skin = k.skinAt(p), .points = 6, .sink = leaves[(i + e + 3) % 3], .belly = 0.45});
  }
  for (int i = 0; i < 9; i++) {
    const double f = (i + 0.2) / 9;
    const Vec3 p = c(f), out = o(f).normalize();
    for (const auto& [x, y] : {V2{0, 0}, V2{0.09, 0.05}, V2{0.03, -0.1}}) k.bead("berry", p.clone().addScaledVector(out, size * 0.24).addScaledVector(up, y * size).addScaledVector(Vec3().crossVectors(up, out), x * size), size * 0.062, k.skinAt(p), {.rows = 6, .cols = 8});
  }
  // two ears of wheat to each side, and the pumpkin in the middle of it
  const RingPoint front = *std::max_element(ring.begin(), ring.end(), [](const RingPoint& b, const RingPoint& q) { return b.p.z < q.p.z; });
  const Vec3 g = front.p.clone().addScaledVector(front.n, size * 0.32).addScaledVector(up, -size * 0.12), side = Vec3().crossVectors(up, front.n).normalize();
  const Skin S = k.skinAt(front.p);
  for (const int s : {1, -1}) for (const int e : {0, 1}) {
    const Vec3 d = side.clone().multiplyScalar(s).addScaledVector(up, e ? 0.42 : -0.3).addScaledVector(front.n, 0.12).normalize(), y = Vec3().crossVectors(d, front.n).normalize();
    const double l = size * 1.25;
    const auto at = [&](double v) { return g.clone().addScaledVector(d, l * v).addScaledVector(front.n, -size * 0.4 * v * v).clone(); };
    k.cord("wheat", {at(0), at(0.4), at(0.75)}, size * 0.026, S, {.cols = 5});
    for (int j = 0; j < 11; j++) {
      const double v = 0.52 + 0.045 * j, sg = j % 2 ? 1 : -1;
      k.lock(at(v), d.clone().addScaledVector(y, sg * 0.42).addScaledVector(front.n, 0.2), {.len = size * 0.23, .wide = size * 0.05, .thick = 0.7, .flat = y, .skin = S, .sink = "wheat", .belly = 0.4});
    }
  }
  const double pr = size * 0.4;
  const Mat4 M = upright(g.clone().addScaledVector(front.n, pr * 0.35), {0, 1, 0.15}, pr);
  ball(k.sink("pumpkin"), M, S, {.rows = 14, .cols = 40, .warp = [](Vec3& p) {
    const double q = atan2(p.x, p.z), e = 0.9 + 0.1 * abs(cos(q * 4));
    p.x *= e;
    p.z *= e;
    p.y *= 0.76;
    p.y -= 0.2 * exp(-(p.x * p.x + p.z * p.z) * 9) * sign(p.y);
  }});
  k.cord("stem", mapped(List<Vec3>{{0, 0.5, 0}, {0.02, 0.82, 0.03}, {0.16, 1.02, 0.08}}, [&](const Vec3& p) { return p.clone().applyMatrix4(M).clone(); }), pr * 0.13, S, {.cols = 6});
  flat(k, pts, size * 0.85);
}
void neckerchief(Kit& k) {
  const NeckRing a = neckRing(k, k.skel.roles.neck.size() < 3 ? 0.3 : 0.2);
  const double w = max(0.017, a.r * 0.3), long_ = max(0.1, a.r * 2.1), wide = a.r * 1.25;
  const List<RingPoint> R = k.ring(a.at, a.ahead, 28, w * 0.7);
  // rolled round the neck, twisted a little; what is left of the square lies on his back
  loop(k, "roll", mapped(R, [&](const RingPoint& q, int i) { return q.p.clone().addScaledVector(a.ahead, 0.18 * w * sin(i * 0.9)).clone(); }), {w * 0.62, w}, k.skinAt, a.ahead);
  flat(k, mapped(R, [](const RingPoint& q) { return q.p; }), w * 2.4);
  const auto behind = [](const RingPoint& b, const RingPoint& q) { return b.p.z < q.p.z; };
  const Vec3 rear = std::min_element(R.begin(), R.end(), behind)->p;
  const RingPoint f = *std::max_element(R.begin(), R.end(), behind);
  const auto lay = [&](double u, double v) {
    const double x = (u * 2 - 1) * wide * (1 - v);
    const Onto e = k.flesh.onto(rear.clone().add({x, -w * 0.4 - long_ * 0.42 * v - 1.6 * x * x / wide, -long_ * v * 0.85 + 0.9 * (x * x) / wide}));
    return e.p.clone().addScaledVector(e.n, 0.017 + 0.004 * sin(u * 9) * (1 - v)).clone();
  };
  sheet(k.sink("cloth"), 12, 16, [&](double u, double v, Vec3& o) { o = lay(u, v * 0.96); }, k.skinAt, [&](const Vec3& p) { return k.flesh.normal(p.x, p.y, p.z); });
  k.cord("hem", listOf<Vec3>(filled(9, [&](int i) { return lay(0, (double(i) / 8) * 0.96); }), filled(9, [&](int i) { return lay(1, (1 - double(i) / 8) * 0.96); })), 0.0036, k.skinAt, {.cols = 5});
  // a knot in front and its two ends, one of them longer
  const Vec3 z = f.n.clone().setY(f.n.y * 0.4).normalize(), g = f.p.clone().addScaledVector(z, w * 0.7);
  const Skin S = k.skinAt(f.p);
  bale(k, "knot", upright(g, UP, 1, z), {w * 0.72, w * 0.62, w * 0.5}, S, 0.72, [](Vec3& p) { p.x *= 1 - 0.18 * p.y; });
  struct End { int s; double l; };
  for (const End& e : {End{1, 1}, End{-1, 0.78}}) {
    const Vec3 d = Vec3(e.s * 0.62, -1, 0).normalize(), x = Vec3().crossVectors(d, z).normalize();
    const Curve c = curve(mapped(Doubles{0, 0.35, 0.7, 1}, [&](double v) {
      const Onto q = k.flesh.onto(g.clone().addScaledVector(d, long_ * 0.62 * e.l * v));
      return q.p.clone().addScaledVector(q.n, 0.014 + w * 0.5 * (1 - v)).clone();
    }));
    const auto W = [&](double v) { return w * (0.45 + 1.15 * v) * (v > 0.98 ? 0.9 : 1); };
    sheet(k.sink("cloth"), 8, 6, [&](double u, double v, Vec3& o) { o = c(v).addScaledVector(x, (u * 2 - 1) * W(v)).addScaledVector(z, 0.18 * w * sin(u * PI * 2 + e.s)); }, [&] { return S; }, [&](const Vec3&) { return z; });
    k.cord("hem", listOf<Vec3>(filled(6, [&](int i) { const double v = double(i) / 5; return c(v).addScaledVector(x, -W(v)).clone(); }), filled(6, [&](int i) { const double v = 1 - double(i) / 5; return c(v).addScaledVector(x, W(v)).clone(); })), 0.0032, S, {.cols = 5});
  }
}
List<WearDef> wardrobe() {
  const List<Str> tall{"flamingo", "ostrich", "peacock"};
  const ChannelLook check{.kind = "check", .color = "#c23a35"};
  return {
    {.id = "peacock-crown", .label = "Small crown", .about = "Open at the top, for those who have a crown of their own already.", .slot = "head",
     .channels = {{"gold", metal("#e2b13c")}, {"velvet", cloth_("#8c2438")}, {"ruby", plastic("#c5283c")}, {"sapphire", plastic("#2b62b8")}, {"pearl", plastic("#f4efe4")}}, .for_ = tall, .build = crown},
    {.id = "peacock-glasses", .label = "Opera glasses", .about = "For looking at the audience.", .slot = "face",
     .channels = {{"gold", metal("#d9ab46")}, {"shell", plastic("#efe4d6")}, {"glass", {.kind = "glass", .color = "#3a5a78", .opacity = 0.8}}, {"ribbon", cloth_("#7a2036")}}, .for_ = {"peacock"}, .build = glasses},
    {.id = "peacock-cape", .label = "Cape of state", .about = "Velvet and white fur. It ends where his own begins.", .slot = "back",
     .channels = {{"velvet", cloth_("#5a2350")}, {"trim", metal("#d9ab46")}, {"fur", {"fur", "#f3efe6"}}, {"tail", {"fur", "#26222a"}}, {"clasp", metal("#e0b448")}, {"gem", plastic("#2f9a8a")}}, .for_ = {"peacock"}, .build = cape},
    {.id = "peacock-anklets", .label = "Anklets with bells", .about = "So that whoever has not looked yet will hear.", .slot = "feet",
     .channels = {{"band", leather("#7a2f2a")}, {"stitch", cloth_("#f1ddb0")}, {"bell", metal("#e2b13c")}, {"slit", plastic("#2a2018")}, {"bead", plastic("#2f8f9c")}}, .for_ = tall, .build = anklets},
    {.id = "peacock-wreath", .label = "Harvest wreath", .about = "Leaves, ears of wheat, berries, and a small pumpkin so that nobody asks about a bigger one.", .slot = "neck",
     .channels = {{"twig", leather("#6a4a30")}, {"leaf", felt("#c9652a")}, {"leaf2", felt("#d9a13a")}, {"leaf3", felt("#7f8a3a")}, {"wheat", straw("#e3c26a")}, {"berry", plastic("#a8262c")}, {"pumpkin", rubber("#e07a24")}, {"stem", leather("#5f7038")}}, .for_ = tall, .build = wreath},
    {.id = "peacock-scarf", .label = "Cook's neckerchief", .about = "Tied by somebody on the right side of the kitchen door.", .slot = "neck",
     .channels = {{"cloth", check}, {"roll", check}, {"hem", cloth_("#f4efe2")}, {"knot", check}}, .for_ = {"peacock"}, .build = neckerchief},
  };
}

SpeciesDef peacock() {
  Rec<ChannelLook> looks = BIRD_CHANNELS();
  looks.take({{"wattle", {"skin", "wattle"}}, {"casque", {"leather", "crest"}}, {"beard", {"hair", "dark"}}});
  return {
    .id = "peacock",
    .label = "Peacock, turkey and pheasant",
    .about = "Whoever carries more tail than is of use: peacock, turkey, pheasant, grouse; and their plainer cousins, who run faster.",
    .group = "farm",
    .plan = "bird",
    .scale = 1.12,
    .sliders = {
      {"legs", {"Legs", 0.6, 1.4}},
      {"bulk", {"Bulk", 0.7, 1.4}},
      {"length", {"Length", 0.85, 1.2}},
      {"neck", {"Neck", 0.6, 1.45}},
      {"neckwide", {"Neck thickness", 0.8, 1.6}},
      {"head", {"Head", 0.8, 1.6}},
      {"bill", {"Beak", 0.6, 1.5}},
      {"stance", {"Stance", -8, 26, 0}},
      {"wings", {"Wings", 0.7, 1.35}},
      {"tail", {"Tail", 0.45, 1.4}},
      {"eyespots", {"Eyes in the train", 0.5, 1.5}},
      {"crest", {"Crest", 0.4, 1.8}},
      {"feet", {"Feet", 0.75, 1.4}},
      {"fluff", {"Fluff", 0.5, 1.6}},
    },
    .options = {
      {"build", {"Build", {"peacock", "turkey", "pheasant", "guinea", "quail", "grouse", "chick"}}},
      {"tail", {"Tail", {"train", "wheel", "long", "fan"}}},
      {"crest", {"Crest", {"crown", "plume", "mane", "ears", "casque", "none"}}},
      {"face", {"Face", {"banded", "bare", "mask", "brow", "plain"}}},
      {"cape", {"Cape", {"none", "ruff"}}},
    },
    .patterns = {"royal", "plain", "scaled", "laced", "spotted", "barred", "mottled", "collared", "striped"},
    .shapedBy = {"pattern"},
    .colors = {
      {"coat", "#1f6f8f"}, {"breast", "#1c56a8"}, {"belly", "#2a3038"}, {"neck", "#1f4fc0"}, {"head", "#2456c4"}, {"back", "#8fa63c"}, {"cover", "#cdbb94"}, {"wing", "#2c4a56"}, {"primary", "#b06a34"}, {"lining", "#8a6a48"},
      {"tail", "#6b5440"}, {"band", "#33291f"}, {"tip", "#c9b48c"}, {"dark", "#1d2a30"}, {"light", "#f2efe2"}, {"crest", "#2f7fd0"}, {"skin", "#f2efe4"}, {"wattle", "#c8322f"}, {"herl", "#2f7f4a"}, {"gold", "#a89a34"},
      {"core", "#1a2470"}, {"ring", "#1fa6b8"}, {"bronze", "#9a5526"}, {"halo", "#c2b23e"}, {"eyes", "#4a2a1c"}, {"beak", "#b9ab96"}, {"beakTip", "#7f7464"}, {"mouth", "#a8564e"}, {"tongue", "#c9766c"}, {"legs", "#9a8a78"},
      {"scale", "#6a5c4e"}, {"claws", "#3a3230"},
    },
    .breeds = {
      {"peacock", {
        .label = "Peacock", .about = "A hundred eyes behind him, and all of them on himself.",
      }},
      {"green", {
        .label = "Green peacock", .about = "Taller, scaled in green and gold from the ears to the knees.", .size = 1.08, .body = {{"neck", 1.18}, {"legs", 1.14}, {"bulk", 0.92}, {"crest", 1.4}}, .pattern = "scaled",
        .colors = {
          {"coat", "#2f7a4a"}, {"breast", "#3a8a52"}, {"belly", "#22453a"}, {"neck", "#4c9a4a"}, {"head", "#2f7f8a"}, {"back", "#a89a3a"}, {"cover", "#1f5a6a"}, {"wing", "#1f4a5a"}, {"primary", "#a8743c"}, {"dark", "#173a34"},
          {"light", "#e9d86a"}, {"crest", "#2f8a6a"}, {"skin", "#e8c84a"}, {"herl", "#3f8a3a"}, {"gold", "#bfa53a"}, {"ring", "#22b0a0"}, {"core", "#1c2c80"}, {"bronze", "#a8662a"}, {"legs", "#5a5450"}, {"scale", "#38332f"},
        },
      }},
      {"white", {
        .label = "White peacock", .about = "All the pride and none of the colour.", .pattern = "plain",
        .colors = {
          {"coat", "#f3f2ee"}, {"breast", "#f8f7f3"}, {"belly", "#efeee9"}, {"neck", "#f8f8f5"}, {"head", "#fafaf7"}, {"back", "#f1f0eb"}, {"cover", "#f3f2ed"}, {"wing", "#ecebe6"}, {"primary", "#e6e5df"}, {"lining", "#efeee9"},
          {"tail", "#e9e7e0"}, {"band", "#dcdad2"}, {"tip", "#f8f7f2"}, {"dark", "#cfd0d0"}, {"light", "#ffffff"}, {"crest", "#fdfdfb"}, {"skin", "#f6e4dc"}, {"herl", "#edece6"}, {"gold", "#fbfaf6"}, {"core", "#c3c7cf"},
          {"ring", "#ffffff"}, {"bronze", "#dcdcda"}, {"halo", "#fbfaf5"}, {"eyes", "#3f6fae"}, {"beak", "#ead9c8"}, {"beakTip", "#d6bfae"}, {"legs", "#e6c9b8"}, {"scale", "#cfa893"}, {"claws", "#c9b0a0"},
        },
      }},
      {"peahen", {
        .label = "Peahen", .about = "Has seen the tail before.", .size = 0.9, .body = {{"tail", 1}, {"crest", 0.9}, {"neck", 0.94}, {"legs", 0.94}}, .options = {{"tail", "fan"}}, .pattern = "mottled",
        .colors = {
          {"coat", "#8f7a60"}, {"breast", "#c9b694"}, {"belly", "#ede3cc"}, {"neck", "#3f8a68"}, {"head", "#8a6a4c"}, {"back", "#85705a"}, {"cover", "#8a755c"}, {"wing", "#6f5c48"}, {"primary", "#5a4838"}, {"tail", "#6b5845"},
          {"dark", "#4a3a2c"}, {"light", "#f0e6d2"}, {"crest", "#6a5a3c"}, {"legs", "#8f8070"}, {"scale", "#645648"},
        },
        .clips = unshown({{"Call", voice("Cluck")}}),
      }},
      {"turkey", {
        .label = "Turkey", .about = "Blows himself up to twice his size and then forgets what he wanted.", .size = 0.98, .options = {{"build", "turkey"}, {"tail", "wheel"}, {"crest", "none"}, {"face", "bare"}}, .pattern = "laced",
        .colors = {
          {"coat", "#5a3a26"}, {"breast", "#6b4228"}, {"belly", "#4a3226"}, {"neck", "#8fb0c9"}, {"head", "#a9c6dc"}, {"back", "#7a4c2a"}, {"cover", "#8a5a30"}, {"wing", "#5a4a3c"}, {"primary", "#3a322c"}, {"lining", "#6b5a4a"},
          {"tail", "#8a5630"}, {"band", "#241c18"}, {"tip", "#ecd9b4"}, {"dark", "#1f1916"}, {"light", "#e9dfca"}, {"skin", "#9fc0da"}, {"wattle", "#cf2f2c"}, {"eyes", "#3a2218"}, {"beak", "#d9b98c"}, {"beakTip", "#b08a5a"},
          {"legs", "#c98a7a"}, {"scale", "#96604f"}, {"claws", "#4a3a34"},
        },
        .clips = {{"Call", voice("Gobble")}, {"Strut", voice("Strut")}},
      }},
      {"pheasant", {
        .label = "Pheasant", .about = "Copper and ink, with a white collar, and gone with a bang.", .size = 0.76, .options = {{"build", "pheasant"}, {"tail", "long"}, {"crest", "ears"}, {"face", "mask"}}, .pattern = "collared",
        .colors = {
          {"coat", "#b8622a"}, {"breast", "#a84a24"}, {"belly", "#4a3024"}, {"neck", "#1f5a52"}, {"head", "#1f4f5c"}, {"back", "#c98a48"}, {"cover", "#b9a284"}, {"wing", "#a8825a"}, {"primary", "#8a6a4a"}, {"lining", "#b59a7a"},
          {"tail", "#c9a066"}, {"band", "#3a2418"}, {"tip", "#d9b880"}, {"dark", "#2a1a18"}, {"light", "#f4efe2"}, {"crest", "#1c4456"}, {"wattle", "#cf2a2a"}, {"skin", "#cf2a2a"}, {"eyes", "#e0a23a"}, {"beak", "#dccf9a"},
          {"beakTip", "#b3a26a"}, {"legs", "#a89a88"}, {"scale", "#75695a"},
        },
        .clips = unshown({{"Call", voice("Crow")}, {"Drum", voice("Drum")}}),
      }},
      {"golden", {
        .label = "Golden pheasant", .about = "Dressed by somebody who could not decide, and was right.", .size = 0.7, .body = {{"tail", 1.18}, {"bulk", 0.9}, {"crest", 1.2}}, .options = {{"build", "pheasant"}, {"tail", "long"}, {"crest", "mane"}, {"face", "plain"}, {"cape", "ruff"}}, .pattern = "plain",
        .colors = {
          {"coat", "#cf2f24"}, {"breast", "#d2352a"}, {"belly", "#c2301f"}, {"neck", "#e08a2c"}, {"head", "#e9b04a"}, {"back", "#e9b832"}, {"cover", "#7a3a24"}, {"wing", "#2f4a9a"}, {"primary", "#6a4a34"}, {"lining", "#a86a44"},
          {"tail", "#b98a54"}, {"band", "#3a241a"}, {"tip", "#cf4a2a"}, {"dark", "#1f2030"}, {"light", "#f2cf6a"}, {"crest", "#f4c23a"}, {"wattle", "#e0a23a"}, {"skin", "#e9b04a"}, {"eyes", "#f0dc8a"}, {"beak", "#dcb45a"},
          {"beakTip", "#b38a3a"}, {"legs", "#d9ae5a"}, {"scale", "#a87c34"},
        },
        .clips = unshown({{"Call", voice("Crow")}}),
      }},
      {"silver", {
        .label = "Silver pheasant", .about = "Black below, drawn upon in white above, red in the face about it.", .size = 0.8, .body = {{"tail", 0.86}, {"legs", 1.08}, {"crest", 1.1}}, .options = {{"build", "pheasant"}, {"tail", "long"}, {"crest", "mane"}, {"face", "mask"}}, .pattern = "barred",
        .colors = {
          {"coat", "#20222c"}, {"breast", "#1f212c"}, {"belly", "#1b1d26"}, {"neck", "#f4f3ef"}, {"head", "#f6f5f1"}, {"back", "#f2f1ec"}, {"cover", "#f3f2ee"}, {"wing", "#efeee9"}, {"primary", "#ecebe6"}, {"lining", "#dedcd6"},
          {"tail", "#f3f2ee"}, {"band", "#c9ccd4"}, {"tip", "#fbfaf7"}, {"dark", "#3a3d4a"}, {"light", "#ffffff"}, {"crest", "#1f2130"}, {"wattle", "#d02a2c"}, {"skin", "#d02a2c"}, {"eyes", "#e09a3a"}, {"beak", "#c9d0a8"},
          {"beakTip", "#a3ab80"}, {"legs", "#d0444a"}, {"scale", "#9a2c34"}, {"claws", "#5a2a2c"},
        },
        .clips = unshown({{"Call", voice("Crow")}, {"Drum", voice("Drum")}}),
      }},
      {"guineafowl", {
        .label = "Guineafowl", .about = "Wears pearls and a helmet, and screams.", .size = 0.68, .body = {{"crest", 1}}, .options = {{"build", "guinea"}, {"tail", "fan"}, {"crest", "casque"}, {"face", "bare"}}, .pattern = "spotted",
        .colors = {
          {"coat", "#4a4c5a"}, {"breast", "#565666"}, {"belly", "#4a4c5a"}, {"neck", "#3a3f6a"}, {"head", "#dfe8ee"}, {"back", "#474956"}, {"cover", "#484a58"}, {"wing", "#444653"}, {"primary", "#3c3e4a"}, {"lining", "#6a6c7a"},
          {"tail", "#454754"}, {"dark", "#25262f"}, {"light", "#f4f3f0"}, {"crest", "#c08a54"}, {"wattle", "#cf3030"}, {"skin", "#dfe8ee"}, {"eyes", "#4a2c22"}, {"beak", "#c9a06a"}, {"beakTip", "#b0564a"}, {"legs", "#4e4a4e"},
          {"scale", "#2f2c30"}, {"claws", "#1f1d20"},
        },
        .clips = unshown({{"Call", voice("Rattle")}}),
      }},
      {"quail", {
        .label = "Quail", .about = "A round thing with a comma on its forehead, always in a hurry, always in company.", .size = 0.36, .options = {{"build", "quail"}, {"tail", "fan"}, {"crest", "plume"}, {"face", "banded"}}, .pattern = "scaled",
        .colors = {
          {"coat", "#6f7480"}, {"breast", "#7f8b9c"}, {"belly", "#d9bd8c"}, {"neck", "#7a8494"}, {"head", "#2a2628"}, {"back", "#6e6458"}, {"cover", "#746a5e"}, {"wing", "#6a6056"}, {"primary", "#574e46"}, {"lining", "#9a8e80"},
          {"tail", "#5e625f"}, {"dark", "#33302f"}, {"light", "#f3eee0"}, {"crest", "#1f1c1f"}, {"skin", "#f3eee0"}, {"wattle", "#8a5a3a"}, {"eyes", "#2a1a16"}, {"beak", "#4a4648"}, {"beakTip", "#33302f"}, {"legs", "#7a7068"},
          {"scale", "#544c46"}, {"claws", "#2c2826"},
        },
        .clips = unshown({{"Call", voice("Whistle")}}), .gaits = {{"walk", {.time = 0.62, .stride = 1.1, .curl = 26, .tip = 12}}, {"trot", {.time = 0.42, .stride = 2.1, .lift = 0.26, .curl = 30, .tip = 14}}},
      }},
      {"grouse", {
        .label = "Wood grouse", .about = "Evening dress, a beard, red eyebrows. He fences with cars.", .size = 0.9, .options = {{"build", "grouse"}, {"tail", "wheel"}, {"crest", "none"}, {"face", "brow"}}, .pattern = "mottled",
        .colors = {
          {"coat", "#3c424c"}, {"breast", "#1f5a4e"}, {"belly", "#2c2f36"}, {"neck", "#3f4753"}, {"head", "#353c47"}, {"back", "#414650"}, {"cover", "#6b4a34"}, {"wing", "#5c4231"}, {"primary", "#46362c"}, {"lining", "#d9d4c8"},
          {"tail", "#2b2d34"}, {"band", "#e4e0d6"}, {"tip", "#33363e"}, {"dark", "#1d2027"}, {"light", "#ece8dc"}, {"crest", "#262b33"}, {"wattle", "#d8322c"}, {"skin", "#d8322c"}, {"eyes", "#4a2c1c"}, {"beak", "#e6d9b0"},
          {"beakTip", "#c9b680"}, {"legs", "#6a625a"}, {"scale", "#4a443e"}, {"claws", "#2a2624"},
        },
        .clips = {{"Call", voice("Pop")}, {"Strut", voice("Strut")}, {"Drum", voice("Drum")}},
      }},
      {"chick", {
        .label = "Peachick", .about = "Three days old, and already lifts its tail when nobody is looking. There is none.", .size = 0.34, .options = {{"build", "chick"}, {"tail", "fan"}, {"crest", "none"}, {"face", "plain"}}, .pattern = "striped",
        .colors = {
          {"coat", "#dcbf88"}, {"breast", "#efdcb0"}, {"belly", "#f3e6c4"}, {"neck", "#e0c48e"}, {"head", "#e2c690"}, {"back", "#c9a468"}, {"cover", "#b98f58"}, {"wing", "#a87c48"}, {"primary", "#8a6238"}, {"lining", "#e9d4a4"},
          {"tail", "#b58c56"}, {"dark", "#7a5232"}, {"light", "#f8efd6"}, {"crest", "#a87c48"}, {"eyes", "#251a16"}, {"beak", "#d9a884"}, {"beakTip", "#c08a68"}, {"legs", "#d9ae84"}, {"scale", "#b58a62"}, {"claws", "#8f6c50"},
        },
        .clips = unshown({{"Call", voice("Peep")}, {"Scratch", std::nullopt}}), .gaits = {{"walk", {.curl = 24, .tip = 12}}, {"trot", {.lift = 0.26, .curl = 28, .tip = 14}}},
      }},
    },
    .skeleton = skeleton,
    .flesh = flesh,
    .paint = paint,
    .fur = FurLook{.len = 0.032, .gap = 0.0078, .much = 0.26, .dark = 0.16, .light = 0.14},
    .parts = parts,
    .channels = looks,
    .fine = [](double, double y, double, Kit& k) { return y > k.j("Head")[1] - 0.05 ? 2.5 : y < 0.1 ? 1.3 : 1; },
    .manner = {.tail = 0, .graze = 62},
    .gaits = {
      {"walk", {.time = 1.1, .stride = 1.15, .down = 0.62, .lift = 0.24, .curl = 42, .tip = 22, .sway = 0.02}},
      {"trot", {.time = 0.68, .stride = 2.4, .lift = 0.32}},
      {"bound", {.time = 0.64, .stride = 1.9, .lift = 0.3}},
      {"stalk", {.time = 1.3, .stride = 0.7, .down = 0.64, .lift = 0.24, .curl = 40, .tip = 14}},
    },
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace
}  // namespace fx::animals

void fx::bring_animals_species_peacock() {
  bring_animals_clips_bird();
  animals::registerSpecies(animals::peacock());
}
