#include "../../core/prims.h"
#include "../oddities.h"
#include "../wear.h"

namespace fx::animals {

namespace {

using namespace oddities;
using quadruped_clips::graze;
using quadruped_clips::QUADRUPED;

/** The builds there are. */
enum Form { ANTEATER, ARMADILLO, GLYPTODONT, PANGOLIN, AARDVARK };
Form formOf(const Rec<Str>& options) {
  static const Named<Form> all{{"anteater", ANTEATER}, {"armadillo", ARMADILLO}, {"glyptodont", GLYPTODONT}, {"pangolin", PANGOLIN}, {"aardvark", AARDVARK}};
  const Str* said = options.find("form");
  const Form* f = said ? all.find(*said) : nullptr;
  return f ? *f : ANTEATER;
}
/** Those with a shell of bone over the back. */
bool plated(Form f) { return f == ARMADILLO || f == GLYPTODONT; }

/** The snout from the skull to its end: how far under the middle line and how thick at four places, how far ahead with none and with one of it. */
struct Snout { double y[4], z[2], r[4]; };
/** The joints of a build, and its head: how big, the eye, the ear from its root to its tip and how wide, the snout, half the width and the height of the skull. */
struct Shape { QuadJoints q; double hs; V3 eye, ear[2]; double wide; Snout snout; V2 skull; };
const Shape& shapeOf(Form form) {
  static const Shape all[] = {
    // A log on legs with a tube at the one end and a flag at the other; it walks on the backs of its hands. One unit is 1.15 m.
    {{
      .body = {0.4, 0}, .loin = {0.395, -0.13}, .hips = {0.37, -0.245}, .chest = {0.4, 0.125},
      .neck = {{0.42, 0.22}, {0.428, 0.295}}, .head = {0.425, 0.365}, .jaw = {0.4, 0.4},
      .tail = {{0.365, -0.35}, {0.345, -0.46}, {0.325, -0.57}, {0.305, -0.68}, {0.285, -0.79}},
      .fore = {.x = 0.085, .blade = {0.47, 0.14}, .shoulder = {0.35, 0.185}, .elbow = {0.225, 0.13}, .wrist = {0.085, 0.165}, .ball = {0.036, 0.185}},
      .hind = {.x = 0.08, .hip = {0.33, -0.24}, .knee = {0.205, -0.165}, .hock = {0.07, -0.265}, .ball = {0.028, -0.2}},
    }, 1.04, {0.0345, 0.008, 0.052}, {{0.034, 0.03, -0.004}, {0.052, 0.058, -0.014}}, 0.02, {{0.0, -0.013, -0.031, -0.052}, {0.05, 0.3}, {0.0385, 0.0285, 0.0215, 0.0158}}, {0.05, 0.047}},
    // A pointed thing under a roof.
    {{
      .body = {0.235, 0}, .loin = {0.24, -0.1}, .hips = {0.222, -0.185}, .chest = {0.22, 0.1},
      .neck = {{0.21, 0.175}, {0.208, 0.215}}, .head = {0.21, 0.25}, .jaw = {0.19, 0.3},
      .tail = {{0.175, -0.29}, {0.135, -0.37}, {0.1, -0.45}, {0.07, -0.53}, {0.05, -0.61}},
      .fore = {.x = 0.074, .blade = {0.27, 0.12}, .shoulder = {0.165, 0.145}, .elbow = {0.11, 0.095}, .wrist = {0.048, 0.125}, .ball = {0.02, 0.155}},
      .hind = {.x = 0.08, .hip = {0.17, -0.18}, .knee = {0.12, -0.105}, .hock = {0.045, -0.22}, .ball = {0.02, -0.165}},
    }, 1.12, {0.0345, 0.008, 0.046}, {{0.02, 0.036, -0.014}, {0.042, 0.122, -0.036}}, 0.023, {{-0.002, -0.012, -0.019, -0.021}, {0.042, 0.118}, {0.036, 0.026, 0.019, 0.0148}}, {0.046, 0.045}},
    // The same as big as a small car: a dome on four pillars, with a club behind.
    {{
      .body = {0.33, 0}, .loin = {0.33, -0.13}, .hips = {0.3, -0.24}, .chest = {0.3, 0.13},
      .neck = {{0.27, 0.225}, {0.265, 0.268}}, .head = {0.268, 0.305}, .jaw = {0.23, 0.35},
      .tail = {{0.215, -0.36}, {0.175, -0.45}, {0.15, -0.54}, {0.135, -0.63}, {0.13, -0.72}},
      .fore = {.x = 0.105, .blade = {0.36, 0.15}, .shoulder = {0.22, 0.175}, .elbow = {0.15, 0.14}, .wrist = {0.075, 0.158}, .ball = {0.028, 0.18}},
      .hind = {.x = 0.112, .hip = {0.22, -0.23}, .knee = {0.15, -0.165}, .hock = {0.078, -0.245}, .ball = {0.028, -0.205}},
    }, 1.15, {0.056, 0.012, 0.072}, {{0.05, 0.042, -0.012}, {0.072, 0.056, -0.026}}, 0.014, {{-0.006, -0.014, -0.02, -0.022}, {0.07, 0.07}, {0.064, 0.062, 0.058, 0.048}}, {0.068, 0.062}},
    // An artichoke with a long tail.
    {{
      .body = {0.285, 0}, .loin = {0.295, -0.11}, .hips = {0.275, -0.21}, .chest = {0.262, 0.105},
      .neck = {{0.247, 0.185}, {0.24, 0.23}}, .head = {0.238, 0.27}, .jaw = {0.22, 0.31},
      .tail = {{0.23, -0.32}, {0.18, -0.43}, {0.13, -0.54}, {0.088, -0.65}, {0.06, -0.76}},
      .fore = {.x = 0.074, .blade = {0.32, 0.125}, .shoulder = {0.2, 0.15}, .elbow = {0.135, 0.095}, .wrist = {0.056, 0.13}, .ball = {0.022, 0.16}},
      .hind = {.x = 0.084, .hip = {0.21, -0.205}, .knee = {0.14, -0.13}, .hock = {0.052, -0.24}, .ball = {0.022, -0.182}},
    }, 1.06, {0.0335, 0.006, 0.048}, {{0.037, 0.008, -0.006}, {0.046, 0.022, -0.014}}, 0.01, {{-0.002, -0.012, -0.019, -0.023}, {0.044, 0.108}, {0.036, 0.0265, 0.0192, 0.014}}, {0.045, 0.043}},
    // A bent back, the ears of a hare, the nose of a pig and a tail like a third hind leg.
    {{
      .body = {0.425, 0}, .loin = {0.44, -0.13}, .hips = {0.415, -0.24}, .chest = {0.395, 0.12},
      .neck = {{0.405, 0.205}, {0.428, 0.265}}, .head = {0.44, 0.325}, .jaw = {0.415, 0.37},
      .tail = {{0.35, -0.36}, {0.275, -0.45}, {0.2, -0.54}, {0.135, -0.625}, {0.08, -0.71}},
      .fore = {.x = 0.078, .blade = {0.46, 0.14}, .shoulder = {0.335, 0.18}, .elbow = {0.215, 0.12}, .wrist = {0.08, 0.15}, .ball = {0.028, 0.18}},
      .hind = {.x = 0.084, .hip = {0.365, -0.24}, .knee = {0.22, -0.145}, .hock = {0.095, -0.27}, .ball = {0.028, -0.215}},
    }, 1.06, {0.0385, 0.02, 0.052}, {{0.022, 0.044, -0.022}, {0.062, 0.218, -0.062}}, 0.036, {{-0.004, -0.02, -0.032, -0.036}, {0.052, 0.178}, {0.0425, 0.0335, 0.0275, 0.0245}}, {0.048, 0.05}},
  };
  return all[form];
}
/** A value so far along four of them, 0 at the first and 1 at the last. */
double four(const double (&v)[4], double f) {
  const double x = clamp(f, 0, 1) * 3;
  const int i = min(2, static_cast<int>(floor(x)));
  return lerp(v[i], v[i + 1], x - i);
}
/** What the flesh, the coat and the parts have to know of one animal; `h` gives places on its head. */
struct Look {
  Form form;
  QuadJoints q;
  double hs;
  Kit::Local h;
  V3 eye;
  double long_, bend;
  /** Along the snout, 0 at the skull and 1 at its end, `off` thicknesses above its middle: how high and how far ahead of the head's joint. */
  YZ local(double f, double off = 0) const { const Snout& S = shapeOf(form).snout; return {four(S.y, f) * bend + four(S.r, f) * off, S.z[0] + long_ * f}; }
  /** The place itself; and how thick the snout is there. */
  V3 at(double f, double off = 0, double x = 0) const { const YZ p = local(f, off); return h(x, p[0], p[1]); }
  double thick(double f) const { return four(shapeOf(form).snout.r, f) * hs; }
};
const Look& lookOf(const Traits& t) {
  return t.kept.get<Look>([&] {
    const Form form = formOf(t.options);
    const Shape& F = shapeOf(form);
    const auto& b = t.body;
    Look m{.form = form, .hs = F.hs * b["head"] * (1 + 0.14 * t.toon), .long_ = F.snout.z[1] * b["snout"], .bend = min(1.15, 0.35 + 0.65 * b["snout"])};
    const auto h0 = placed({0, F.q.head[0], F.q.head[1]}, 1);
    const YZ jaw = m.local(0.8, -0.3);
    const double grow = 1 + (b["ears"] - 1);
    const V3 &root = F.ear[0], &end = F.ear[1];
    QuadJoints from = F.q;
    const V3 j = h0(0, jaw[0], jaw[1]);
    from.jaw = {j[1], j[2]};
    from.eye = h0(F.eye[0], F.eye[1], F.eye[2]);
    from.ear = {h0(root[0], root[1], root[2]), h0(lerp(root[0], end[0], grow), lerp(root[1], end[1], grow), lerp(root[2], end[2], grow))};
    m.q = shaped(from, {.legs = b["legs"], .trunk = b["long"], .neck = b["neck"], .tail = b["tail"], .head = m.hs, .wide = 0.6 + 0.4 * b["bulk"]});
    m.h = placed({0, m.q.head[0], m.q.head[1]}, m.hs);
    m.eye = m.q.eye.v();
    return m;
  });
}
double eyeR(const Look& m) { constexpr double r[] = {0.0098, 0.0098, 0.0115, 0.0102, 0.0108}; return r[m.form] * m.hs; }
/** A mouth no longer than it needs to be for a tongue. */
Mouth gobOf(const Look& m) { return {.corner = m.at(m.form == GLYPTODONT ? 0.35 : 0.8, -0.32), .tip = m.at(1.04, m.form == AARDVARK ? -0.62 : -0.42), .open = 9, .gap = 0.003 * m.hs}; }
/** What is only there in some clips is kept inside it, this many times as small. */
constexpr double TINY = 40;

/** The numbers of a body: its trunk, its neck at its two joints, its legs, a paw and the tail at its joints. `w` is how heavy it is, `u` how thick its legs are. */
struct Build {
  double cell;
  V3 neck[2], paw;
  double tail[5];
  Fn<List<Band>(double w)> bands;
  Fn<List<Ring>(double w, double u)> fore, hind;
};
const Build& buildOf(Form form) {
  static const Build all[] = {
    {
      .cell = 0.0128, .neck = {{0.082, 0.082, 0.092}, {0.062, 0.06, 0.064}}, .paw = {0.031, 0.026, 0.034}, .tail = {0.052, 0.038, 0.031, 0.026, 0.02},
      .bands = [](double w) { return List<Band>{{"Hips", -0.085, 0.035, 0.06, 0.06 * w}, {"Hips", -0.02, 0.088, 0.125 * w, 0.112 * w}, {"Loin", 0, 0.094, 0.125 * w, 0.112 * w}, {"Body", 0, 0.098, 0.122 * w, 0.112 * w}, {"Chest", 0, 0.102, 0.125 * w, 0.114 * w}, {"Chest", 0.07, 0.085, 0.1 * w, 0.09 * w}}; },
      .fore = [](double w, double u) { return List<Ring>{{"UpperArm", "Forearm", 0, {0.053 * w, 0.075}}, {"UpperArm", "Forearm", 0.6, {0.047 * u, 0.056}}, {"Forearm", "Hand", 0, {0.045 * u, 0.053}}, {"Forearm", "Hand", 0.55, {0.042 * u, 0.045}}, {"Hand", "Paw", 0, {0.036 * u, 0.036}}, {"Hand", "Paw", 1, {0.03, 0.026}, 0, 0, 0.002}}; },
      .hind = [](double w, double u) { return List<Ring>{{"Thigh", "Shin", 0, {0.056 * w, 0.088}, -0.012, 0.01}, {"Thigh", "Shin", 0.6, {0.05 * w, 0.063}}, {"Shin", "Foot", 0, {0.04 * u, 0.045}}, {"Shin", "Foot", 0.6, {0.033 * u, 0.036}}, {"Foot", "Toe", 0, {0.031 * u, 0.031}}, {"Foot", "Toe", 1, {0.031, 0.02}, 0, 0, 0.004}}; },
    },
    {
      .cell = 0.0118, .neck = {{0.075, 0.062, 0.072}, {0.056, 0.047, 0.054}}, .paw = {0.025, 0.017, 0.027}, .tail = {0.046, 0.034, 0.026, 0.019, 0.013},
      .bands = [](double w) { return List<Band>{{"Hips", -0.1, 0.045, 0.06, 0.075 * w}, {"Hips", -0.065, 0.095, 0.1, 0.12 * w}, {"Hips", -0.01, 0.124, 0.118, 0.138 * w}, {"Loin", 0, 0.13, 0.125, 0.14 * w}, {"Body", 0, 0.13, 0.122, 0.138 * w}, {"Chest", 0, 0.127, 0.108, 0.127 * w}, {"Chest", 0.066, 0.098, 0.082, 0.1 * w}}; },
      .fore = [](double w, double u) { return List<Ring>{{"UpperArm", "Forearm", 0, {0.038 * w, 0.048}}, {"Forearm", "Hand", 0, {0.033 * u, 0.036}}, {"Forearm", "Hand", 0.7, {0.027 * u, 0.028}}, {"Hand", "Paw", 1, {0.025, 0.017}, 0, 0.002, 0.004}}; },
      .hind = [](double w, double u) { return List<Ring>{{"Thigh", "Shin", 0, {0.045 * w, 0.06}, -0.012, 0.004}, {"Thigh", "Shin", 0.7, {0.041 * w, 0.049}}, {"Shin", "Foot", 0, {0.035 * u, 0.039}}, {"Shin", "Foot", 0.65, {0.028 * u, 0.03}}, {"Foot", "Toe", 0, {0.026, 0.026}}, {"Foot", "Toe", 1, {0.026, 0.017}, 0, 0.002, 0.004}}; },
    },
    {
      .cell = 0.0136, .neck = {{0.105, 0.085, 0.09}, {0.085, 0.07, 0.076}}, .paw = {0.044, 0.026, 0.044}, .tail = {0.07, 0.056, 0.05, 0.05, 0.062},
      .bands = [](double w) { return List<Band>{{"Hips", -0.15, 0.0, 0.05, 0.08 * w}, {"Hips", -0.105, 0.1, 0.11, 0.15 * w}, {"Hips", -0.02, 0.205, 0.145, 0.198 * w}, {"Loin", 0.02, 0.215, 0.18, 0.212 * w}, {"Body", 0, 0.218, 0.18, 0.212 * w}, {"Chest", 0, 0.195, 0.145, 0.19 * w}, {"Chest", 0.08, 0.13, 0.1, 0.145 * w}, {"Chest", 0.11, 0.06, 0.06, 0.09 * w}}; },
      .fore = [](double w, double u) { return List<Ring>{{"UpperArm", "Forearm", 0, {0.062 * w, 0.07}}, {"Forearm", "Hand", 0, {0.056 * u, 0.06}}, {"Forearm", "Hand", 0.7, {0.05 * u, 0.052}}, {"Hand", "Paw", 1, {0.046, 0.027}, 0, 0.002, 0.002}}; },
      .hind = [](double w, double u) { return List<Ring>{{"Thigh", "Shin", 0, {0.07 * w, 0.082}, -0.012, 0}, {"Thigh", "Shin", 0.7, {0.066 * w, 0.074}}, {"Shin", "Foot", 0, {0.06 * u, 0.064}}, {"Shin", "Foot", 0.7, {0.054 * u, 0.056}}, {"Foot", "Toe", 1, {0.048, 0.027}, 0, 0.002, 0.002}}; },
    },
    {
      .cell = 0.0122, .neck = {{0.075, 0.072, 0.074}, {0.057, 0.055, 0.056}}, .paw = {0.026, 0.019, 0.029}, .tail = {0.082, 0.068, 0.054, 0.04, 0.022},
      .bands = [](double w) { return List<Band>{{"Hips", -0.1, 0.062, 0.07, 0.085 * w}, {"Hips", -0.03, 0.098, 0.105, 0.114 * w}, {"Loin", 0, 0.1, 0.118, 0.118 * w}, {"Body", 0, 0.1, 0.118, 0.117 * w}, {"Chest", 0, 0.094, 0.105, 0.106 * w}, {"Chest", 0.065, 0.074, 0.08, 0.083 * w}}; },
      .fore = [](double w, double u) { return List<Ring>{{"UpperArm", "Forearm", 0, {0.043 * w, 0.056}}, {"Forearm", "Hand", 0, {0.038 * u, 0.042}}, {"Forearm", "Hand", 0.65, {0.033 * u, 0.035}}, {"Hand", "Paw", 1, {0.027, 0.019}, 0, 0.002, 0.004}}; },
      .hind = [](double w, double u) { return List<Ring>{{"Thigh", "Shin", 0, {0.05 * w, 0.068}, -0.012, 0.004}, {"Thigh", "Shin", 0.7, {0.046 * w, 0.056}}, {"Shin", "Foot", 0, {0.04 * u, 0.044}}, {"Shin", "Foot", 0.65, {0.034 * u, 0.036}}, {"Foot", "Toe", 0, {0.031, 0.031}}, {"Foot", "Toe", 1, {0.03, 0.019}, 0, 0.002, 0.004}}; },
    },
    {
      .cell = 0.0126, .neck = {{0.082, 0.084, 0.09}, {0.063, 0.062, 0.066}}, .paw = {0.03, 0.021, 0.033}, .tail = {0.085, 0.064, 0.047, 0.032, 0.018},
      .bands = [](double w) { return List<Band>{{"Hips", -0.09, 0.05, 0.08, 0.085 * w}, {"Hips", -0.02, 0.09, 0.13 * w, 0.122 * w}, {"Loin", 0, 0.092, 0.148 * w, 0.13 * w}, {"Body", 0, 0.09, 0.145 * w, 0.128 * w}, {"Chest", 0, 0.092, 0.122 * w, 0.112 * w}, {"Chest", 0.068, 0.078, 0.095 * w, 0.088 * w}}; },
      .fore = [](double w, double u) { return List<Ring>{{"UpperArm", "Forearm", 0, {0.046 * w, 0.064}}, {"UpperArm", "Forearm", 0.65, {0.041 * u, 0.047}}, {"Forearm", "Hand", 0, {0.039 * u, 0.043}}, {"Forearm", "Hand", 0.6, {0.034 * u, 0.036}}, {"Hand", "Paw", 0.4, {0.03, 0.028}}, {"Hand", "Paw", 1, {0.031, 0.021}, 0, 0.002, 0.003}}; },
      .hind = [](double w, double u) { return List<Ring>{{"Thigh", "Shin", 0, {0.057 * w, 0.09}, -0.012, 0.006}, {"Thigh", "Shin", 0.6, {0.051 * w, 0.064}}, {"Shin", "Foot", 0, {0.041 * u, 0.047}}, {"Shin", "Foot", 0.55, {0.032 * u, 0.034}}, {"Foot", "Toe", 0, {0.029, 0.03}}, {"Foot", "Toe", 1, {0.031, 0.021}, 0, 0.002, 0.003}}; },
    },
  };
  return all[form];
}
/** The tail from its root to the tip: the joints, and the end of the last bone. */
List<Vec3> tailOf(const Kit& k) {
  List<Vec3> js = mapped(k.skel.roles.tail, [&](const Str& b) { return v3(k.j(b)); });
  const Vec3 a = js.back(), b = js[js.size() - 2];
  js.push_back(a.clone().add(a.clone().sub(b)));
  return js;
}

// ---- the roof ---------------------------------------------------------------------------------------------------------------------------------------
/** The shell of those that have one: from where to where along the body, and the borders between its bands. */
class Shell {
  bool dome;
  double base;
  /** The trunk's own widths, or a groove would miss the shell: how far along, how high its middle is, half its height and its width. */
  List<V4> rows;
 public:
  double from, to;
  Doubles cuts;
  Shell(const QuadJoints& q, Form form, double w, std::string_view kind) : dome(form == GLYPTODONT), base(q.body[0] + (dome ? -0.075 : -0.042)), from(q.chest[1] + (dome ? 0.112 : 0.062)), to(q.hips[1] - (dome ? 0.152 : 0.1)) {
    for (const Band& b : buildOf(form).bands(w)) {
      const YZ& j = b.joint == "Hips" ? q.hips : b.joint == "Loin" ? q.loin : b.joint == "Body" ? q.body : q.chest;
      const double up = j[0] + b.over, low = max(0.03, j[0] - b.under);
      rows.push_back({j[1] + b.ahead, (up + low) / 2, (up - low) / 2, b.wide});
    }
    const int n = dome ? 0 : kind == "six" ? 6 : kind == "three" ? 3 : 8;
    const double z0 = q.chest[1] - 0.005, z1 = q.hips[1] + 0.035;
    if (n) for (int i = 0; i <= n; i++) cuts.push_back(lerp(z0, z1, double(i) / n));
  }
  /** How high its rim is at the side. */
  double low(double z) const { return base + (dome ? 0.05 : 0.06) * (pow(clamp((z - from + 0.07) / 0.08, 0, 1), 2) + (dome ? 0.9 : 0.55) * pow(clamp((to + 0.07 - z) / 0.08, 0, 1), 2)); }
  /** A place on it, `a` round from the top and `off` over it. */
  V3 at(double z, double a, double off = 0) const {
    size_t i = 0;
    while (i < rows.size() - 2 && rows[i + 1][0] < z) i++;
    const V4 &p = rows[i], &q = rows[i + 1];
    const double f = clamp((z - p[0]) / (q[0] - p[0]), 0, 1), cy = lerp(p[1], q[1], f), ry = lerp(p[2], q[2], f), rx = lerp(p[3], q[3], f);
    return {sin(a) * (rx + off), cy + cos(a) * (ry + off), z};
  }
  /** The angle from the top at which its side is as low as its rim. */
  double rim(double z) const { double a = 0.6; while (a < 2.4 && at(z, a)[1] > low(z)) a += 0.03; return a; }
};
const Shell& shellFor(const Traits& t) {
  return t.kept.get<Shell>([&] {
    const Look& m = lookOf(t);
    const Str* bands = t.options.find("bands");
    return Shell(m.q, m.form, t.body["bulk"], bands ? *bands : "nine");
  });
}

void paw(Kit& k, const Str& bone, Form form, bool fore) {
  Flesh& f = k.flesh;
  const V3 j = k.j(bone);
  const double x = j[0], z = j[2];
  const auto [a, b, c] = buildOf(form).paw;
  // (the anteater walks on its fist, the rest on their soles)
  if (form == ANTEATER && fore) return f.ball({.part = "foot", .bone = bone, .at = {x, j[1] - 0.006, z + 0.004}, .r = {a, b, c}, .k = 0.012});
  f.ball({.part = "foot", .bone = bone, .at = {x, b, z + 0.004}, .r = {a, b, c}, .k = 0.012});
  for (const int i : {-1, 0, 1}) f.ball({.part = "foot", .bone = bone, .at = {x + i * a * 0.62, b * 0.86, z + c * 0.72 - 0.005 * i * i}, .r = {a * 0.4, b * 0.8, c * 0.42}, .k = 0.006});
}
void head(Kit& k, const Look& m) {
  Flesh& f = k.flesh;
  const auto& h = m.h;
  const Form form = m.form;
  const double hs = m.hs, sr = shapeOf(form).skull[0], sh = shapeOf(form).skull[1];
  const Sized S{hs};
  f.tube({.part = "head", .bones = {"Head"}, .keys = {{h(0, 0.002, -0.014), S(sr * 0.96, sh, sh)}, {h(0, 0.002, 0.022), S(sr, sh, sh * 0.96)}, {m.at(0.02), {m.thick(0) * 1.04, m.thick(0)}}}, .k = 0.03 * hs, .cap = 0.85});
  const double snub = form == AARDVARK ? 1.12 : 1;
  f.tube({.part = "snout", .bones = {"Head"}, .keys = mapped(Doubles{0, 0.2, 0.4, 0.6, 0.8, 1}, [&](double v) { return TubeKey{m.at(v), {m.thick(v) * 1.06 * (v == 1 ? snub : 1), m.thick(v) * (v == 1 ? snub : 1)}}; }), .k = 0.02 * hs, .cap = form == AARDVARK ? 0.45 : 0.85});
  f.both([&] {
    f.ball({.part = "cheek", .bone = "Head", .at = h(sr * 0.62, -sh * 0.36, 0.022), .r = S(sr * 0.46, sh * 0.5, 0.036), .k = 0.02 * hs});
    f.ball({.part = "head", .bone = "Head", .at = {m.eye[0] * 0.9, m.eye[1] + 0.011 * hs, m.eye[2] - 0.002}, .r = S(0.0135, 0.0085, 0.018), .k = 0.01 * hs});
  });
  if (form == ARMADILLO) f.ball({.part = "shield", .bone = "Head", .at = h(0, 0.034, 0.02), .r = S(0.036, 0.0145, 0.058), .k = 0.005, .turn = {14, 0, 0}});
  if (form == GLYPTODONT) {
    f.ball({.part = "shield", .bone = "Head", .at = h(0, 0.052, 0.024), .r = S(0.062, 0.022, 0.066), .k = 0.006, .turn = {8, 0, 0}});
    f.both([&] { f.ball({.part = "jaw", .bone = "Head", .at = h(0.044, -0.034, 0.05), .r = S(0.025, 0.044, 0.036), .k = 0.02 * hs}); });
  }
  f.both([&] { f.dig({.cut = "socket", .at = m.eye, .r = eyeR(m) * 0.96, .k = 0.004}); });
  f.mouth(gobOf(m));
}
void roof(Kit& k, Form form) {
  Flesh& f = k.flesh;
  const Shell& s = shellFor(k.traits);
  const double rim = form == GLYPTODONT ? 0.017 : 0.0105;
  // a roll along its edge on each side, and one across the shoulders and the rump
  f.both([&] {
    f.tube({.part = "shell", .bones = {"Hips", "Loin", "Body", "Chest"}, .keys = filled(9, [&](int i) { const double z = lerp(s.to, s.from, i / 8.0); return TubeKey{s.at(z, s.rim(z), rim * 0.55), rim}; }), .k = 0.008, .cap = 0.8});
  });
  const auto across = [&](const Str& bone, double z, double dz) {
    const double a = s.rim(z);
    f.tube({.part = "shell", .bones = {bone}, .keys = mapped(Doubles{-1, -0.72, -0.4, 0, 0.4, 0.72, 1}, [&](double v) { const V3 p = s.at(z, v * a, rim * 0.5); return TubeKey{{p[0], p[1], p[2] + dz * (1 - v * v)}, rim * 0.95}; }), .k = 0.008});
  };
  across("Chest", s.from, 0.012);
  across("Hips", s.to, -0.012);
  for (const double z : s.cuts) { const double a = s.rim(z) * 0.93; f.crease(filled(11, [&](int i) { return s.at(z, lerp(-a, a, i / 10.0), 0.001); }), 0.0085, 0.0085); }
}
/** The tail: a flagpole, a rat's, a third leg. */
void tail(Kit& k, Form form, double w) {
  Flesh& f = k.flesh;
  const bool dome = form == GLYPTODONT;
  const auto& T = k.skel.roles.tail;
  const List<Vec3> js = tailOf(k);
  const double big = k.b("tail"), flat = form == PANGOLIN ? 1.2 : 1;
  const Doubles fat = mapped(buildOf(form).tail, [&](double r) { return r * (0.55 + 0.45 * big) * (form == PANGOLIN || form == AARDVARK ? 0.6 + 0.4 * w : 1); });
  const Vec3 last = js.back(), d = last.clone().sub(js[js.size() - 2]);
  List<TubeKey> keys{{{0, js[0].y + 0.012, js[0].z + 0.07}, {fat[0] * 1.12 * flat, fat[0] * 1.08}}};
  for (size_t i = 0; i < js.size(); i++) keys.push_back({js[i].toArray(), {fat[i] * flat, fat[i]}});
  keys.push_back({last.clone().addScaledVector(d, dome ? 0.5 : 0.35).toArray(), dome ? 0.066 * (0.5 + 0.5 * big) : fat[4] * 0.55});
  f.tube({.part = "tail", .bones = listOf<Str>("Hips", T), .keys = keys, .k = plated(form) ? 0.02 : 0.05, .cap = 0.9});
  if (!plated(form)) return;
  const Curve way = curve(js);
  const int n = dome ? 5 : 11;
  const double thick[4] = {fat[0], fat[1], (fat[2] + fat[3]) / 2, fat[4]};
  for (int i = 0; i < n; i++) {
    const double v = (i + 0.6) / (n + (dome ? 1.4 : 0.6)), r = four(thick, v) * 1.01;
    const Vec3 p = way(v), t = way(min(1.0, v + 0.02)).sub(way(max(0.0, v - 0.02))).normalize(), y = UP.clone().addScaledVector(t, -t.y).normalize();
    f.crease(filled(13, [&](int j) { const double a = (j / 12.0) * TAU; return p.clone().addScaledVector(y, cos(a) * r).add(Vec3(sin(a) * r, 0, 0)); }), 0.007, 0.006, "tail");
  }
}
void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const Look& m = lookOf(k.traits);
  const Form form = m.form;
  const Build& B = buildOf(form);
  const double w = k.b("bulk"), u = 0.7 + 0.3 * w, sr = shapeOf(form).skull[0], sh = shapeOf(form).skull[1];
  const bool hard = plated(form);
  f.cell = B.cell;
  trunk(k, B.bands(w), {.join = 0.04, .low = 0.05});
  const V3 n1 = k.j("Neck1"), n2 = k.j("Neck2");
  f.tube({.part = "neck", .bones = {"Chest", "Neck1", "Neck2", "Head"}, .keys = {
    {{0, n1[1] - 0.006, n1[2] - 0.02}, {B.neck[0][0] * (0.4 + 0.6 * w), B.neck[0][1], B.neck[0][2]}},
    {n2, {B.neck[1][0] * u, B.neck[1][1], B.neck[1][2]}},
    {m.h(0, 0, -0.004), Sized{m.hs}(sr * 0.95, sh * 0.96, sh * 0.98)},
  }, .k = hard ? 0.018 : 0.045});
  head(k, m);
  if (hard) roof(k, form);
  f.both([&] {
    leg(k, "fore", "foreleg", FORE(), B.fore(w, u), {.join = hard ? 0.014 : 0.042, .k = 0.014, .more = [&] { paw(k, "LeftPaw", form, true); }});
    leg(k, "hind", "hindleg", HIND(), B.hind(w, u), {.join = hard ? 0.014 : 0.045, .k = 0.014, .more = [&] { paw(k, "LeftToe", form, false); }});
  });
  if (form == ANTEATER || form == AARDVARK) f.both([&] {
    const V3 p = k.j("LeftBlade"), q = k.j("LeftUpperArm");
    f.ball({.part = "trunk", .bone = "LeftBlade", .at = {lerp(p[0], q[0], 0.5) * 0.9, lerp(p[1], q[1], 0.5), lerp(p[2], q[2], 0.5)}, .r = {0.044 * w, 0.078, 0.06}, .k = 0.05});
  });
  tail(k, form, w);
  if (form == AARDVARK) for (const double v : {0.16, 0.3, 0.44}) f.crease(mapped(Doubles{-1, -0.5, 0, 0.5, 1}, [&](double x) { const V3 p = m.at(v); const double r = m.thick(v); return V3{sin(x * 1.5) * r, p[1] + cos(x * 1.5) * r, p[2] - 0.004 * abs(x)}; }), 0.005, 0.0035);
  f.finer('y', 0, 0.045, 1.25);
  f.finer('z', m.at(0.0)[2], m.at(1)[2] + 0.03, form == GLYPTODONT ? 1.5 : 2.1);
  f.finer('z', m.h(0, 0, -0.03)[2], m.at(0)[2], 1.5);
}
Skel skeleton(const Traits& t) {
  const Look& m = lookOf(t);
  Skel s = quadruped(m.q);
  const Vec3 root = s.at[0];
  const double tip = m.at(1)[2], z = max(tip - 0.075 * m.hs, m.at(0.05)[2]), y = m.at(0.86, -0.25)[1];
  const V3 back = s.j("Body");
  s.bone("Tongue", "Jaw", {0, y, z}).bone("Tongue2", "Tongue", {0, y, lerp(z, tip, 0.45)});
  for (const Str side : {"Left", "Right"}) { const V3 p = s.j(side + "Paw"); s.bone(side + "Claw", side + "Paw", {p[0], p[1] - 0.002, p[2] + 0.022}); }
  s.bone("Ball", "Body", back).bone("Stem", s.names[0], {0, root.y, root.z}).bone("Mound", "Stem", {0, root.y - 0.012, root.z + 0.012});
  // (`Saddle` is there to be stretched: it lifts the pup out of its mother)
  const Str* pup = t.options.find("pup");
  s.bone("Saddle", "Body", {0, back[1], back[2] - 0.03}).bone("Pup", "Saddle", {0, back[1] + (pup && *pup == "riding" && m.form == ANTEATER ? 0.094 : 0.01), back[2] - 0.03});
  return s;
}

// ---- five coats -------------------------------------------------------------------------------------------------------------------------------------
/** The black sash from the throat over the shoulder to the back, seen from the side: how far a place is from it, over how wide it is there. */
double sash(const Spot& p, const QuadJoints& q) {
  const V3 l[] = {{q.neck[0][1] + 0.05, q.neck[0][0] - 0.1, 0.085}, {q.chest[1] + 0.045, q.chest[0] - 0.03, 0.062}, {q.body[1] - 0.02, q.body[0] + 0.062, 0.024}, {q.loin[1] + 0.03, q.loin[0] + 0.1, 0.004}};
  double m = 9;
  for (int i = 0; i < 3; i++) {
    const V3 &a = l[i], &b = l[i + 1];
    const double dz = b[0] - a[0], dy = b[1] - a[1], f = clamp(((p.z - a[0]) * dz + (p.y - a[1]) * dy) / (dz * dz + dy * dy), 0, 1);
    m = min(m, hypot(p.z - a[0] - f * dz, p.y - a[1] - f * dy) - lerp(a[2], b[2], f));
  }
  return m;
}
/** What the coats ask about a place of the skin: which part of it, how far along the snout, how far from the eye. */
struct Where { bool limb, face, lock, front; double hy, hz, thin, snout, eye; };
using Colors = Rec<RGB>;
void pen(Spot& p, const Colors& c, const Where& o, double len, double gap, double dark, double light, double k = 1) {
  if (p.on.empty() || o.lock) p.mix(c["dark"], dark * strokes(p, len, gap, 0.42, 1) * k).mix(c["light"], light * strokes(p, len * 0.9, gap * 1.05, 0.34, 6) * k);
}
void furry(Spot& p, const Colors& c, const Where& o, const QuadJoints& q, const Str& pat, double seed) {
  const RGB &dark = c["dark"], &light = c["light"];
  const double thin = o.thin;
  p.mix(dark, 0.3 * edge(cloud(p.x, p.y, p.z, 0.13, seed + 2), 0.54, 0.12)).mix(light, 0.25 * edge(cloud(p.x, p.y, p.z, 0.1, seed + 9), 0.6, 0.12));
  if (pat == "striped") {
    const bool arm = p.part == "foreleg";
    if (p.part == "tail") p.mix(dark, 0.55);
    if (p.part == "hindleg" || (p.part == "foot" && !o.front)) p.mix(dark, 0.85 * edge(q.hips[0] - p.y + 0.03 * thin, 0.0, 0.1));
    if (p.part == "trunk") p.mix(dark, 0.85 * (1 - edge(p.round + 14 * thin + (p.z < q.body[1] ? 16 : 0), -32, 20)));
    if (arm || (p.part == "foot" && o.front)) p.mix(light, 0.9 * (1 - edge(p.y - 0.02 * thin, q.fore.shoulder[0] - 0.02, 0.06))).mix(dark, 0.95 * edge(1 - abs(p.y - q.fore.wrist[0] - 0.006 - 0.008 * thin) / 0.022, 0.1, 0.3)).mix(dark, 0.8 * (1 - edge(p.y, 0.03, 0.012)));
    if (p.part == "trunk" || p.part == "neck" || arm) {
      const double d = sash(p, q) + 0.016 * (thin - 0.5);
      p.mix(light, 0.95 * (1 - edge(d, 0.021, 0.008)) * (arm ? edge(p.y, q.fore.shoulder[0] - 0.07, 0.03) : 1)).mix(dark, 0.97 * (1 - edge(d, 0.002, 0.008)) * (arm ? edge(p.y, q.fore.shoulder[0] - 0.05, 0.03) : 1));
    }
    if (o.face) p.mix(light, 0.3 * edge(o.hy, 0.012, 0.03) * (1 - o.snout)).mix(dark, 0.5 * edge(o.snout, 0.55, 0.6) + 0.3 * (1 - edge(o.eye, 0.018, 0.012)));
  } else if (pat == "vest") {
    // a black waistcoat, buttoned at the back
    const double back = q.fore.shoulder[1] + 0.012 + 0.06 * clamp((p.y - q.body[0]) * 6, -0.6, 1) - 0.02 * thin;
    const double vest = p.part == "trunk" || (p.part == "hindleg" && p.y > q.hind.knee[0]) ? (1 - edge(p.z, back, 0.02)) * edge(p.z, q.hips[1] - 0.05 + 0.05 * thin + 0.1 * clamp((q.hips[0] - p.y) * 5, 0, 1), 0.03) : 0;
    const double straps = p.part == "trunk" || p.part == "neck" ? 1 - edge(abs(p.z - q.chest[1] - 0.05 - 0.25 * (p.y - q.chest[0])) + 0.01 * (thin - 0.5), 0.021, 0.008) : 0;
    p.mix(dark, 0.95 * max(vest, straps));
    if (p.part == "tail") p.mix(c["nose"], 0.7 * spots(p, 0.04, 0.3, 3, 0.1) * edge(p.s, 0.35, 0.3));
    if (o.face) p.mix(dark, 0.8 * (1 - edge(o.eye, 0.0165, 0.01))).mix(c["nose"], 0.5 * edge(o.snout, 0.75, 0.4));
  } else {
    p.mix(light, 0.6 * p.under(-10, 50) * (o.limb ? 0 : 1)).mix(dark, 0.6 * (p.part == "trunk" || p.part == "neck" ? 1 - edge(abs(p.x) + 0.01 * (thin - 0.5), 0.012, 0.01) : 0) * (p.round > 0 ? 1 : 0));
    if (o.face) p.mix(c["nose"], 0.55 * edge(o.snout, 0.6, 0.5));
    if (o.limb) p.mix(dark, 0.35 * (1 - edge(p.y, 0.08, 0.05)));
  }
  if (o.lock && p.part == "tail") p.mix(dark, 0.35 * hash(fx::round(p.z * 300))).mix(light, 0.25 * hash(fx::round(p.z * 171 + p.y * 90)));
  pen(p, c, o, o.face ? 0.018 : 0.06, o.face ? 0.0065 : 0.0125, 0.5, 0.42);
}
void armoured(Spot& p, const Colors& c, const Where& o, const QuadJoints& q, const Shell& s, bool dome, const Str& pat, double seed) {
  const RGB &light = c["light"], &seam = c["seam"];
  const bool roof = p.part == "shell" || (p.part == "trunk" && p.y > s.low(p.z) - 0.002 && p.z < s.from + (dome ? 0.03 : 0.004));
  if (roof || p.part == "shield" || p.part == "tail") {
    p.set(c["shell"]).mix(seam, 0.3 * edge(cloud(p.x, p.y, p.z, 0.12, seed + 3), 0.52, 0.16)).mix(light, 0.3 * edge(cloud(p.x, p.y, p.z, 0.09, seed + 8), 0.58, 0.12));
    if (roof && !s.cuts.empty() && p.part == "trunk" && p.z < s.cuts.front() && p.z > s.cuts.back()) {
      // rows of wedges, each with its point under the band before
      const double n = double(s.cuts.size()) - 1, first = s.cuts.front(), last = s.cuts.back(), g = ((first - p.z) / (first - last)) * n, row = floor(g), f = g - row;
      const double arc = (atan2(abs(p.x), p.y - q.body[0] + 0.02) * 0.135) / 0.0205 + mod(row, 2) * 0.5, v = abs(arc - floor(arc) - 0.5) * 2;
      if (pat == "banded") p.mix(light, mod(row, 2) ? 0.75 : 0);
      p.mix(seam, 0.75 * (1 - edge(abs(v - (0.12 + 0.8 * f)), 0.13, 0.08))).mix(seam, 0.85 * (1 - edge(min(f, 1 - f), 0.09, 0.06))).mix(light, 0.45 * edge(f, 0.72, 0.1) * (1 - edge(f, 0.88, 0.04)));
    } else if (p.part != "shell") {
      // tiles, each a little lighter or darker than the next
      const bool rosette = dome && roof;
      const Cell e = cells(p.x, p.y, p.z, rosette ? 0.062 : p.part == "tail" ? 0.026 : p.part == "shield" ? 0.02 : 0.027, seed + 5, 0.42);
      p.mix(e.id > 0.5 ? light : seam, 0.22 * abs(e.id - 0.5) * 2);
      if (rosette) p.mix(seam, 0.4 * (1 - edge(abs(e.d - 0.27), 0.03, 0.03))).mix(light, 0.35 * (1 - edge(e.d, 0.18, 0.1)));
      p.mix(seam, 0.85 * (1 - edge(e.d2 - e.d, rosette ? 0.09 : 0.13, 0.08)));
    } else p.mix(seam, 0.7 * edge(sin((p.z + abs(p.x) * 0.7) * (dome ? 150 : 260)), 0.72, 0.3)).mix(light, 0.3);
    if (p.part == "tail" && dome) p.mix(light, 0.3 * edge(p.s, 0.8, 0.1));
    return;
  }
  p.set(c["skin"]).mix(seam, 0.4 * edge(cloud(p.x, p.y, p.z, 0.07, seed + 4), 0.55, 0.1)).mix(light, 0.35 * p.under(-30, 30));
  if (o.limb || o.face) {
    const Cell e = cells(p.x, p.y, p.z, 0.0165, 9, 0.8);
    p.mix(seam, (o.face ? 0.3 : 0.42) * (1 - edge(e.d2 - e.d, 0.16, 0.12)) * (o.face ? 1 - o.snout : 1));
  }
  if (o.face) p.mix(dome ? seam : c["pink"], 0.35 * edge(o.snout, 0.55, 0.5)).mix(seam, 0.5 * (1 - edge(o.eye, 0.0165, 0.01)));
  // (bristles between the scales)
  pen(p, c, o, 0.026, 0.012, 0.35, 0.3, o.limb || p.part == "trunk" ? 0.9 : 0.3);
}
void scaly(Spot& p, const Colors& c, const Where& o, const Str& pat, double seed) {
  const RGB &light = c["light"], &seam = c["seam"];
  if (o.lock) {
    p.set(c["shell"]).mix(seam, 0.42 * hash(fx::round(p.x * 700) + fx::round(p.z * 500) * 3.1 + fx::round(p.y * 600) * 7.7)).mix(light, 0.3 * edge(cloud(p.x, p.y, p.z, 0.14, seed + 3), 0.55, 0.15)).mix(light, pat == "banded" ? 0.7 * edge(sin(p.z * 62), 0.2, 0.3) : 0);
    return;
  }
  p.set(c["skin"]).mix(seam, 0.75 * (p.part == "trunk" || p.part == "neck" || p.part == "tail" ? edge(p.round, p.part == "tail" ? 0 : -18, 16) : 0)).mix(seam, o.limb ? 0.35 : 0);
  if (o.face) p.mix(seam, 0.65 * edge(o.hy - 0.4 * max(0.0, 0.04 - o.hz), 0.02, 0.012) * (1 - edge(o.snout, 0.5, 0.3))).mix(c["pink"], 0.3 * edge(o.snout, 0.7, 0.4)).mix(seam, 0.5 * (1 - edge(o.eye, 0.016, 0.01)));
  pen(p, c, o, 0.02, 0.01, 0.3, 0.3, 0.8);
}
void bare(Spot& p, const Colors& c, const Where& o, const QuadJoints& q, double seed) {
  const RGB& dark = c["dark"];
  p.mix(c["skin"], 0.75 * (o.face ? edge(o.snout, 0.02, 0.5) : p.under(-15, 40) * (o.limb ? 0 : 1))).mix(dark, o.limb ? 0.7 * (1 - edge(p.y + 0.03 * o.thin, q.hind.knee[0] - 0.01, 0.12)) : 0);
  p.mix(dark, 0.3 * edge(cloud(p.x, p.y, p.z, 0.14, seed + 2), 0.55, 0.14)).mix(c["light"], p.part == "tail" ? 0.35 * edge(p.s, 0.3, 0.5) : 0);
  if (o.face) p.mix(c["pink"], 0.6 * edge(o.snout, 0.86, 0.16)).mix(dark, 0.35 * (1 - edge(o.eye, 0.018, 0.012)));
  pen(p, c, o, o.face ? 0.02 : 0.045, o.face ? 0.009 : 0.015, 0.45, 0.35, o.face ? 0.6 : 0.85);
}
void paint(Spot& p, const Colors& c, const Traits& t) {
  const Look& m = lookOf(t);
  const QuadJoints& q = m.q;
  const double hs = m.hs, z0 = m.at(0)[2], z1 = m.at(1)[2];
  const Where o{
    .limb = p.part == "foreleg" || p.part == "hindleg" || p.part == "foot",
    .face = p.part == "head" || p.part == "cheek" || p.part == "snout" || p.part == "jaw" || p.part == "shield",
    .lock = p.on == "lock",
    .front = p.z > q.body[1],
    .hy = (p.y - q.head[0]) / hs,
    .hz = (p.z - q.head[1]) / hs,
    .thin = noise(p.x, p.y, p.z, 0.04, 21),
    .snout = clamp((p.z - z0) / (z1 - z0), 0, 1),
    .eye = hyp(abs(p.x) - m.eye[0], p.y - m.eye[1], p.z - m.eye[2]) / hs,
  };
  p.set(c["coat"]);
  lips(p, gobOf(m), 0.88);
  if (p.cut == "mouth") {
    // (a dark rim to the lips: shut, it is one line)
    if (!p.on.empty() || abs(p.x) < 0.8 * m.thick(o.snout) || o.snout > 0.97) return;
    p.cut = {};
    p.set(c["seam"]).tone(0.7);
    return;
  }
  if (m.form == ANTEATER) furry(p, c, o, q, t.pattern, t.seed);
  else if (plated(m.form)) armoured(p, c, o, q, shellFor(t), m.form == GLYPTODONT, t.pattern, t.seed);
  else if (m.form == PANGOLIN) scaly(p, c, o, t.pattern, t.seed);
  else bare(p, c, o, q, t.seed);
  if (p.on == "ear") p.mix(m.form == AARDVARK ? c["skin"] : c["dark"], m.form == AARDVARK ? 0.5 : 0.35);
  if (p.on == "earIn") p.set(c["earIn"]).mix(c["dark"], 0.25 * edge(cloud(p.x, p.y, p.z, 0.03, 4), 0.5, 0.2));
}

// ---- what is not skin -------------------------------------------------------------------------------------------------------------------------------
/** A line through the whole animal, from the brow to the end of its tail. */
Curve spineOf(const Kit& k, const Look& m, double brow) {
  List<Vec3> line{Vec3(m.h(0, 0.004, brow))};
  for (const char* b : {"Neck2", "Neck1", "Chest", "Body", "Loin", "Hips"}) line.push_back(v3(k.j(b)));
  for (const Vec3& p : tailOf(k)) line.push_back(p);
  return curve(line);
}
/** Scales in rows, each over the gap between two of the row behind it. */
void scales(Kit& k, const Look& m) {
  const double g = 0.0335 / sqrt(clamp(k.detail, 0.45, 1.15)), nape = m.h(0, 0, -0.03)[2], t0 = k.j(k.skel.roles.tail[0])[2];
  const Curve way = spineOf(k, m, 0.02);
  constexpr int N = 120;
  const auto line = filled(N + 1, [&](int i) { return way(double(i) / N); });
  const double end = line[N].z;
  double from = 0;
  int row = 0;
  for (int i = 0; i < N; i++) {
    from += line[i + 1].distanceTo(line[i]);
    if (from < g * 0.62 && i) continue;
    from = 0;
    row++;
    const Vec3& c = line[i];
    const Vec3 z = c.clone().sub(line[i + 1]).normalize(), y = UP.clone().addScaledVector(z, -z.y).normalize(), x = Vec3().crossVectors(y, z), back = z.clone().negate();
    // all round the tail, down the sides of the trunk, over the top of the head
    const bool tail = c.z < t0 + 0.02;
    const double all = tail ? 180 : c.z > nape ? 82 : 104;
    const auto top = k.flesh.hit(c, y, 0.4, true);
    const double r0 = top ? top->distanceTo(c) : 0.05, many = max(5.0, fx::round((((all * 2) / 360) * TAU * r0 * 1.08) / (g * 1.02))), s = clamp(r0 / 0.085, 0.42, 1.05), n0 = max(tail ? 6.0 : 3.0, fx::round(many / s));
    for (int j = 0; j < n0; j++) {
      const double a = (((j + (row % 2) * 0.5 + 0.02) / n0) * 2 - 1) * all * DEG;
      const Vec3 d = y.clone().multiplyScalar(cos(a)).addScaledVector(x, sin(a));
      const auto q = k.flesh.hit(c, d, 0.4, !tail && c.z < nape);
      if (!q || (tail && cos(a) < -0.86 && c.z > end + 0.05)) continue;
      if (hyp(abs(q->x) - m.eye[0], q->y - m.eye[1], q->z - m.eye[2]) < 0.024 * m.hs) continue;
      const Vec3 n = k.flesh.normal(*q);
      k.lock(q->clone().addScaledVector(n, -0.004), back.clone().addScaledVector(n, -back.dot(n)).normalize().multiplyScalar(0.93).addScaledVector(n, 0.3).normalize(), {.len = g * 1.75 * s, .wide = g * 0.66 * s, .thick = 0.17, .droop = 0.1, .flat = Vec3().crossVectors(n, back), .skin = k.skinAt(*q), .points = 4, .belly = 0.52});
    }
  }
  k.shag([](const ShagAt& p) { return (p.part == "foreleg" && p.s > 0.05 && p.s < 0.7) || (p.part == "hindleg" && p.s < 0.66) ? (p.n.x * sign(p.x) > 0.1 ? 1 : 0) : 0; }, {
    .len = g * 1.35, .wide = g * 0.5, .thick = 0.18, .droop = 0.05, .points = 4, .belly = 0.52, .gap = g * 0.68, .rise = 0.2, .seed = 3, .way = [](const Vec3& p) { return Vec3(sign(p.x) * 0.2, -1, -0.35); }, .vary = 0.2,
  });
}
/** The flag: hair as long as an arm, over it, under it and behind it. */
void flag(Kit& k) {
  const double much = k.b("brush");
  if (much < 0.06) return;
  const List<Vec3> js = tailOf(k);
  const Vec3 d = js.back().clone().sub(js[js.size() - 2]);
  List<Vec3> line = js;
  line[0].add(Vec3(0, 0, 0.03));
  line.push_back(js.back().clone().addScaledVector(d, 0.3));
  const Curve way = curve(line);
  const auto skin = k.chain(listOf<Str>("Hips", k.skel.roles.tail));
  const int n = static_cast<int>(fx::round(200 * clamp(k.detail, 0.45, 1.2)));
  for (int i = 0; i < n; i++) {
    const double v = pow((i + 0.5) / n, 0.92), h = hash(i * 3.7), side = (hash(i * 9.1) - 0.5) * 2, r = 0.03 * (1.25 - 0.6 * v);
    const Vec3 p = way(v), t = way(min(1.0, v + 0.03)).sub(way(max(0.0, v - 0.03))).normalize(), up = UP.clone().addScaledVector(t, -t.y).normalize();
    // (three under it for two over it)
    const bool under = i % 5 < 3;
    const double a = under ? PI + side * 0.95 : side * 0.7;
    const Vec3 out = up.clone().multiplyScalar(cos(a)).add(Vec3(sin(a), 0, 0));
    const double len = (under ? 0.255 : 0.135) * (0.55 + 0.45 * much) * pow(much, 0.3) * (0.42 + 0.7 * sin(PI * min(1.0, 0.16 + v * 0.8))) * (0.8 + 0.4 * h);
    const Vec3 dir = out.clone().multiplyScalar(under ? 1 : 0.62).addScaledVector(t, 0.75 + 0.6 * v).add(Vec3(0, -0.12, 0)).normalize();
    k.lock(p.clone().addScaledVector(out, r * 0.6), dir, {.len = len, .wide = 0.0175 * (0.8 + 0.5 * h), .thick = 0.28, .droop = under ? 0.1 : 0.34, .flat = Vec3().crossVectors(Vec3(1, 0, 0), dir), .skin = skin(p), .points = 5, .belly = 0.4});
  }
}
/** What it digs up: a termites' tower, on the ground before it whenever a clip says so (`tower`). */
void mound(Kit& k) {
  const Skin s = k.on("Mound");
  constexpr double T = 1 / TINY;
  const Mat4 m = Mat4().setPosition(v3(k.j("Mound"))).multiply(Mat4().makeScale(T, T, T));
  turned(k, "earth", m, {{0.001, 0.4}, {0.03, 0.385}, {0.055, 0.33}, {0.07, 0.26}, {0.105, 0.2}, {0.125, 0.13}, {0.165, 0.07}, {0.215, 0.02}, {0.235, 0}, {0.001, 0}}, s, 22, [](Vec3& p, double a) {
    const double h = p.y;
    p.x *= 1 + 0.14 * sin(a * 3 + h * 14) + 0.06 * sin(a * 7 + 2);
    p.z *= 1 + 0.14 * cos(a * 2 + h * 11 + 1) + 0.05 * sin(a * 9);
  });
  const Inside P = inside(m);
  for (const auto& [a, h, r] : {V3{-2.4, 0.22, 0.017}, V3{-1.3, 0.12, 0.022}, V3{0.6, 0.25, 0.013}, V3{2.2, 0.15, 0.018}, V3{-1.75, 0.3, 0.012}}) { const double w = lerp(0.205, 0.045, h / 0.38); k.bead("nose", P(cos(a) * w, h, sin(a) * w), r * T, s, {.rows = 5, .cols = 9}); }
  // (and the householders)
  for (int i = 0; i < 16; i++) {
    const double a = i * 2.4, h = 0.03 + 0.3 * hash(i * 3.3), w = lerp(0.235, 0.055, pow(h / 0.38, 0.7)) + 0.004;
    k.bead("nose", P(cos(a) * w, h, sin(a) * w), {0.004 * T, 0.004 * T, 0.0085 * T}, s, {.rows = 4, .cols = 6, .turn = {40 * hash(i), a / DEG, 0}});
  }
}
/** A small one flat on its back, holding on; a fortieth of itself, and inside its mother, unless it is asked for. */
void pup(Kit& k) {
  const double T = k.opt("pup") == "riding" ? 1 : 1 / TINY;
  const Vec3 o = v3(k.j("Pup"));
  const Skin s = k.on("Pup");
  const auto P = [&](double x, double y, double z) { return o.clone().add(Vec3(x, y, z).multiplyScalar(T)); };
  const auto limb = [&](std::string_view channel, const List<V3>& pts, const double (&r)[4], int n) {
    const Curve w = curve(mapped(pts, [&](const V3& p) { return P(p[0], p[1], p[2]); }));
    sweep(k.sink(channel), filled(n + 1, [&](int i) { return w(double(i) / n); }), [&](double f) { return four(r, f) * T; }, s, {.cols = k.n(12), .caps = true});
  };
  limb("pup", {{0, 0.028, -0.17}, {0, 0.042, -0.1}, {0, 0.046, 0.0}, {0, 0.05, 0.07}}, {0.022, 0.052, 0.054, 0.034}, 16);
  limb("pup", {{0, 0.048, 0.05}, {0, 0.066, 0.12}, {0.004, 0.058, 0.19}, {0.012, 0.04, 0.27}}, {0.04, 0.033, 0.018, 0.0095}, 16);
  limb("pupDark", {{0.012, 0.04, 0.268}, {0.0125, 0.039, 0.275}, {0.0128, 0.0385, 0.28}, {0.013, 0.038, 0.284}}, {0.0098, 0.009, 0.007, 0.003}, 4);
  for (const int x : {1, -1}) {
    // the same sash as its mother's, so that from afar it is part of hers
    const auto S = [&](double y, double z, double off = 0.0545) { const double a = y * 1.9; return P(x * sin(a) * off, 0.045 + cos(a) * off, z); };
    ribbon(k, "pupLight", {S(0.95, 0.075, 0.049), S(0.7, 0.035), S(0.35, -0.02), S(0.12, -0.06)}, [&](double f) { return 0.044 * T * (1 - 0.7 * f); }, 0.004 * T, Vec3(x, 0.8, 0), s);
    ribbon(k, "pupDark", {S(0.95, 0.075, 0.051), S(0.7, 0.035, 0.0565), S(0.35, -0.02, 0.0565), S(0.12, -0.06, 0.0565)}, [&](double f) { return 0.03 * T * (1 - 0.75 * f); }, 0.005 * T, Vec3(x, 0.8, 0), s);
    limb("pupLight", {{0.034 * x, 0.04, 0.05}, {0.066 * x, 0.024, 0.07}, {0.088 * x, -0.008, 0.088}, {0.096 * x, -0.032, 0.1}}, {0.019, 0.016, 0.0135, 0.012}, 8);
    limb("pupDark", {{0.034 * x, 0.034, -0.12}, {0.068 * x, 0.022, -0.1}, {0.09 * x, -0.01, -0.1}, {0.1 * x, -0.038, -0.09}}, {0.024, 0.019, 0.014, 0.012}, 8);
    for (const int i : {-1, 0, 1}) k.spike("claw", {P(x * 0.095, -0.03, 0.103 + i * 0.007), P(x * 0.103, -0.042, 0.112 + i * 0.008), P(x * 0.102, -0.054, 0.112 + i * 0.008)}, 0.004 * T, s, {.cols = 5, .steps = 3});
    k.bead("pupDark", P(0.0255 * x + 0.002, 0.066, 0.142), 0.0062 * T, s, {.rows = 6, .cols = 8});
    k.bead("pupLight", P(0.029 * x + 0.002, 0.069, 0.1455), 0.0018 * T, s, {.rows = 4, .cols = 6});
    k.bead("pup", P(0.027 * x, 0.093, 0.1), {0.012 * T, 0.014 * T, 0.006 * T}, s, {.rows = 7, .cols = 10, .turn = {0, 25.0 * x, -20.0 * x}});
  }
  for (int i = 0; i < 26; i++) {
    const double f = i / 25.0, h = hash(i * 5.3);
    k.lock(P((h - 0.5) * 0.02, 0.026 + 0.012 * (i % 2), -0.15 - 0.1 * f), Vec3((h - 0.5) * 0.7, i % 2 ? 0.25 : -0.35, -1).normalize(), {.len = (0.075 + 0.03 * h) * T, .wide = 0.0125 * T, .thick = 0.35, .droop = 0.12, .skin = s, .points = 4, .sink = "pupDark"});
  }
}
/** How big the ball is that it rolls up into. */
double ballOf(const Rec<Str>& options, const Rec<double>& body) { return (formOf(options) == PANGOLIN ? 0.182 : 0.178) * (0.5 + 0.5 * body["bulk"]); }
/** The ball itself: it is there all the time, inside it and tiny (`roll`). */
void curled(Kit& k, Form form) {
  const double R = ballOf(k.traits.options, k.traits.body);
  const Vec3 c = v3(k.j("Ball"));
  const Skin s = k.on("Ball");
  constexpr double T = 1 / TINY;
  k.bead("seam", c, R * 0.955 * T, s, {.rows = 18, .cols = 26});
  if (form == PANGOLIN) {
    // the tail goes round it last, over everything
    constexpr double g = 0.04;
    const int rows = static_cast<int>(fx::round((PI * R) / (g * 0.62)));
    for (int i = 1; i < rows; i++) {
      const double a = (double(i) / rows) * PI;
      const int n = static_cast<int>(max(4.0, fx::round((TAU * sin(a) * R) / (g * 0.98))));
      for (int j = 0; j < n; j++) {
        const double b = ((j + (i % 2) * 0.5) / n) * TAU;
        const Vec3 u(sin(a) * sin(b), sin(a) * cos(b), cos(a)), d(cos(a) * sin(b), cos(a) * cos(b), -sin(a)), out = d.clone().multiplyScalar(0.94).addScaledVector(u, 0.3).normalize();
        // (across it is measured by the way the scale has by then)
        k.lock(c.clone().addScaledVector(u, R * 0.955 * T), out, {.len = g * 1.8 * T, .wide = g * 0.68 * T, .thick = 0.17, .droop = 0.12, .flat = Vec3().crossVectors(u, out), .skin = s, .points = 4, .sink = hash(i * 7.3 + j) > 0.55 ? "plate2" : "plate", .belly = 0.52});
      }
    }
    return;
  }
  // slices of an orange from one hip to the other, tiled; between the two shields the lid of its head and the wedge of its tail
  const auto tile = [&](double a0, double a1, double b0, double b1, double lift, std::string_view channel, double gap = 0.012) {
    const double am = (a0 + a1) / 2, bm = (b0 + b1) / 2, ah = (a1 - a0) / 2 - gap, bh = (b1 - b0) / 2 - gap;
    sheet(k.sink(channel), 4, 4, [&](double u, double v, Vec3& o) {
      const double x = u * 2 - 1, y = v * 2 - 1, e = max(abs(x), abs(y)), q = 1 - 0.13 * x * x * y * y, b = bm + y * bh * q, a = am + x * ah * q, r = R * (1 + lift - (e > 0.99 ? 0.07 : 0)) * T;
      o.set(sin(b) * r, cos(b) * cos(a) * r, cos(b) * sin(a) * r).add(c);
    }, [&] { return s; }, [&](const Vec3& p) { return p.clone().sub(c); });
  };
  const auto field = [&](double a0, double a1, int rows) {
    constexpr int n = 10;
    const double da = (a1 - a0) / rows;
    for (int i = 0; i < rows; i++) for (int j = 0; j < n + i % 2; j++) {
      const double off = (i % 2) * 0.5, b0 = max(-1.4, -1.4 + ((j - off) / n) * 2.8), b1 = min(1.4, -1.4 + ((j + 1 - off) / n) * 2.8);
      if (b1 - b0 > 0.1) tile(a0 + i * da, a0 + (i + 1) * da, b0, b1, 0.004, hash(i * 5.1 + j * 3.7 + a0) > 0.6 ? "plate2" : "plate");
    }
  };
  field(0.95, 2.62, 6);
  field(-2.52, -0.85, 6);
  for (int i = 0; i < 5; i++) for (int j = 0; j < 17; j++) tile(0.95 - ((i + 1) * 1.8) / 5, 0.95 - (i * 1.8) / 5 + 0.01, -1.42 + (j / 17.0) * 2.84, -1.42 + ((j + 1) / 17.0) * 2.84, 0.035, i % 2 ? "plate2" : "plate", 0.008);
  tile(2.6, 3.24, -0.42, 0.42, 0.03, "plate2");
  for (const int x : {-1, 1}) for (int i = 0; i < 3; i++) tile(2.62, 3.2, x > 0 ? 0.44 + i * 0.32 : -0.76 - i * 0.32, x > 0 ? 0.76 + i * 0.32 : -0.44 - i * 0.32, 0.004, "plate");
  for (int i = 0; i < 4; i++) tile(-3.12 + i * 0.16, -2.96 + i * 0.16, -0.12 - 0.07 * i, 0.12 + 0.07 * i, 0.034, i % 2 ? "plate" : "plate2", 0.01);
  k.sides([&](int x) { k.bead("plate2", c.clone().add(Vec3(x * R * 0.955 * T, 0, 0)), {R * 0.05 * T, R * 0.2 * T, R * 0.2 * T}, s, {.rows = 6, .cols = 14}); });
}
/** What it digs with. */
void claws(Kit& k, Form form) {
  const double cw = k.b("claws");
  const V3 paw = k.j("LeftPaw"), toe = k.j("LeftToe");
  const auto [a, b, c] = buildOf(form).paw;
  const double px = paw[0], py = paw[1], pz = paw[2], wide = a, high = b, ahead = c;
  const auto row = [&](const V3& at, const Doubles& across, double w, double h, double z, double back) { return mapped(across, [&](double i) { return V3{at[0] + i * wide * w, high * h, at[2] + z - back * i * i}; }); };
  if (form == ANTEATER) {
    // folded under the fist it walks on: how far across, how long and how thick each is
    const List<V3> three{{-0.018, 0.55, 0.0075}, {-0.002, 1.15, 0.0125}, {0.017, 0.78, 0.0095}}, two{{-0.004, 1.05, 0.0125}, {0.017, 0.7, 0.0085}};
    const List<V3>& all = k.opt("claws") == "two" ? two : three;
    k.sides([&](int s, const Str& side) {
      const Skin skin = k.on(side + "Claw");
      for (const auto& [o, l, r] : all) k.spike("claw", {{(px + o) * s, py, pz + 0.026}, {(px + o * 1.05 - 0.003) * s, py - 0.014, pz + 0.026 + 0.017 * l * cw}, {(px + o * 1.1 - 0.012 * l) * s, py - 0.027, pz + 0.008}, {(px + o * 1.1 - 0.02 * l) * s, py - 0.0265, pz - 0.026 * l * cw}}, r, skin, {.tip = 0.14, .cols = 8, .steps = 9});
    });
    k.claws("Toe", mapped(Doubles{-1, -0.5, 0, 0.5, 1}, [&](double i) { return V3{toe[0] + i * wide * 0.86, high * 0.72, toe[2] + ahead + 0.002 - 0.007 * i * i}; }), 0.017 * cw, 0.0052, {.drop = 0.5});
    return;
  }
  const double L = form == ARMADILLO ? 0.032 : form == GLYPTODONT ? 0.026 : form == PANGOLIN ? 0.042 : 0.034, r = form == GLYPTODONT ? 0.0125 : form == AARDVARK ? 0.0085 : 0.0078;
  k.claws("Paw", row(paw, {-0.8, 0, 0.8}, 0.78, 0.95, ahead * 0.95, 0.005), L * cw, r, {.drop = form == PANGOLIN ? 0.55 : 0.36});
  k.claws("Toe", row(toe, {-1, -0.36, 0.36, 1}, 0.78, 0.8, ahead * 0.98, 0.006), L * 0.5 * (0.6 + 0.4 * cw), r * 0.8, {.drop = 0.45});
}
/** The end of the tube, and the tongue in it. */
void muzzle(Kit& k, const Look& m) {
  const Form form = m.form;
  const double hs = m.hs, nr = m.thick(1), mz = form == GLYPTODONT ? 0.8 : 0.92;
  const Skin skull = k.on("Head");
  k.anchor("nose", {.bone = "Head", .at = m.at(1.04, 0.1), .up = {0, 0.3, 1}, .ahead = {0, 0, 1}, .r = nr * (form == ANTEATER ? 1.25 : form == GLYPTODONT ? 0.6 : 0.95)});
  k.anchor("mouth", {.bone = "Jaw", .at = m.at(mz, -0.42), .r = m.thick(mz)});
  if (form == AARDVARK) {
    k.bead("nose", m.at(1.03, 0.12), {nr * 0.86, nr * 0.74, nr * 0.36}, skull, {.rows = 10, .cols = 16, .turn = {-8, 0, 0}});
    k.sides([&](int s) {
      k.bead("hole", m.at(1.075, 0.12, s * 0.0095), {nr * 0.24, nr * 0.32, nr * 0.2}, skull, {.rows = 6, .cols = 9, .turn = {0, 0, -14.0 * s}});
      for (int i = 0; i < 7; i++) k.spike("whisker", {m.at(0.97, 0.1 - 0.12 * i, s * 0.018), v3(m.at(1.06, -0.1 - 0.16 * i, s * (0.026 + 0.004 * (i % 3)))).add(Vec3(s * 0.008, 0, 0.004 * i))}, 0.0009 * hs, skull, {.cols = 3, .steps = 3});
    });
  } else {
    k.bead("nose", m.at(1.02, 0.22), {nr * 0.78, nr * 0.58, nr * 0.5}, skull, {.rows = 9, .cols = 14, .turn = {-16, 0, 0}});
    k.sides([&](int s) { k.bead("hole", m.at(1.045, 0.24, (s * nr * 0.42) / hs), {nr * 0.2, nr * 0.16, nr * 0.16}, skull, {.rows = 5, .cols = 7}); });
  }
  // the tongue lies in the snout, a hand long, and is drawn out of it as long as a clip likes
  const Vec3 t0 = v3(k.j("Tongue")), t1 = v3(k.j("Tongue2"));
  const double long_ = (m.at(1)[2] - t0.z) * 0.9, mid = (t1.z - t0.z) / long_, r = min(0.0068 * hs, nr * 0.46);
  const Skin root = k.on("Tongue"), tip = k.on("Tongue2");
  sweep(k.sink("tongue"), filled(13, [&](int i) { return t0.clone().add(Vec3(0, 0, (long_ * i) / 12)); }), [&](double f) { return r * (form == GLYPTODONT ? 1.8 : 1) * (1.1 - 0.5 * f); }, [&](const Vec3&, double f) { return f > mid ? tip : root; }, {.cols = 8, .caps = true});
}
void parts(Kit& k) {
  const Look& m = lookOf(k.traits);
  const Form form = m.form;
  const double hs = m.hs, fur = k.b("fur"), big = k.b("ears"), wide = shapeOf(form).wide;
  k.eye({.at = m.eye, .r = eyeR(m) * k.b("eyes"), .dir = {1, 0.12, 0.62}, .iris = 0.95, .pupil = 0.45, .lid = form == AARDVARK ? 20.0 : 14.0, .slant = 6, .rim = 0.12});
  const Vec3 e0 = v3(m.q.ear[0]), e1 = v3(m.q.ear[1]);
  const auto E = [&](double f) { return e0.clone().lerp(e1, f); };
  const bool hare = form == AARDVARK;
  k.ear({
    .line = hare || form == ARMADILLO ? List<V3>{E(-0.1).toArray(), E(0.4).toArray(), E(0.72).add(Vec3(0.004, 0, 0.004)).toArray(), E(1).toArray()} : List<V3>{E(-0.2).toArray(), E(0.45).toArray(), E(1).toArray()},
    .face = hare ? V3{0.55, 0.1, 1} : V3{0.7, 0.05, 1},
    .wide = [=](double v) { return wide * hs * (0.15 + 0.85 * big) * pow(sin(PI * (hare ? 0.22 + 0.74 * v : 0.24 + 0.68 * v)), hare ? 0.8 : 0.5); }, .cup = 0.65, .thick = 0.006 * hs,
  });
  muzzle(k, m);
  claws(k, form);
  // hair, scales, studs
  if (form == ANTEATER) {
    flag(k);
    if (fur > 0.05) {
      const double mid = k.j("Body")[2] + 0.02;
      k.shag([=](const ShagAt& p) { return p.part == "trunk" ? (p.round < 25 && p.y > 0.12 && p.z < mid ? 0.9 : 0) : p.part == "hindleg" && p.s < 0.5 ? 0.8 : 0; }, {
        .len = 0.075 * (0.4 + 0.6 * fur), .wide = 0.0145, .thick = 0.3, .droop = 0.18, .gap = 0.029, .rise = 0.16, .seed = 3, .way = [](const Vec3& p, const Vec3& n) { return Vec3(p.x * 2, n.y > -0.1 ? -0.75 : -0.6, -1); }, .vary = 0.7,
      });
      // a mane down the middle of its back, up when it is cross and up when it is not
      const Curve way = spineOf(k, m, -0.03);
      const int n = static_cast<int>(fx::round(44 * clamp(k.detail, 0.6, 1.1)));
      for (int i = 0; i < n; i++) {
        const double x = (i % 3 - 1) * 0.16, f = double(i) / n;
        const auto q = k.flesh.hit(way(0.05 + 0.52 * f), {x, 1, 0}, 0.4, i > n * 0.2);
        if (q) k.lock(*q, Vec3(x, 0.62, -1).normalize(), {.len = 0.062 * (0.35 + 0.65 * fur) * (0.55 + 0.75 * sin(PI * min(1.0, f * 1.25))) * (0.8 + 0.4 * hash(i)), .wide = 0.0125, .thick = 0.3, .droop = 0.22, .flat = {0.25, 1, 0}, .skin = k.skinAt(*q)});
      }
    }
  } else if (form == PANGOLIN) scales(k, m);
  else if (form == GLYPTODONT) {
    const Shell& s = shellFor(k.traits);
    k.sides([&](int x) {
      for (int i = 0; i < 15; i++) {
        const double z = lerp(s.to + 0.03, s.from - 0.03, i / 14.0), g = s.rim(z);
        const V3 q = s.at(z, g, 0.02);
        const Vec3 o = v3(s.at(z, g, 0.055)).sub(v3(q)).normalize(), p(q[0] * x, q[1], q[2]);
        k.spike("stud", {p, p.clone().addScaledVector(Vec3(o.x * x, o.y - 0.25, 0), 0.026)}, 0.0135, k.trunkAt(p), {.tip = 0.4, .cols = 8, .steps = 3});
      }
    });
    // the club: a ring of horn and one ahead of it
    const List<Vec3> js = tailOf(k);
    const Vec3 e = js.back(), d = e.clone().sub(js[js.size() - 2]).normalize(), y = UP.clone().addScaledVector(d, -d.y).normalize();
    const double size = 0.5 + 0.5 * k.b("tail");
    const Skin skin = k.on(k.skel.roles.tail.back());
    struct Ringed { double at; int n; double len; };
    for (const Ringed& r : {Ringed{0.02, 7, 0.042}, Ringed{0.062, 6, 0.036}}) for (int i = 0; i < r.n; i++) {
      const double g = ((i + r.at * 20) / r.n) * TAU;
      const Vec3 u = y.clone().multiplyScalar(cos(g)).add(Vec3(sin(g), 0, 0)), p = e.clone().addScaledVector(d, r.at * size).addScaledVector(u, 0.054 * size);
      k.spike("stud", {p, p.clone().addScaledVector(u, r.len * 0.6 * size), p.clone().addScaledVector(u, r.len * size).addScaledVector(d, 0.012)}, 0.0165 * size, skin, {.tip = 0.12, .cols = 8, .steps = 4});
    }
  }
  if (form == ARMADILLO && fur > 1.05) {
    const Shell& s = shellFor(k.traits);
    k.shag([&](const ShagAt& p) { return (p.part == "trunk" && p.round < -8 && p.y < s.low(p.z) + 0.01) || p.part == "shell" ? 1 : 0; }, {.len = 0.05 * (fur - 0.6), .wide = 0.0105, .thick = 0.3, .droop = 0.3, .gap = 0.019, .rise = 0.2, .seed = 5, .way = [](const Vec3& p) { return Vec3(sign(p.x) * 0.5, -1, -0.3); }});
  }
  if (form == ARMADILLO || form == PANGOLIN) curled(k, form);
  mound(k);
  if (form == ANTEATER) pup(k);
  remember(k, m.at(1.02, -0.2));
}

// ---- its ways ---------------------------------------------------------------------------------------------------------------------------------------
const Named<Gait>& AMBLE() {
  static const Named<Gait> all{
    {"walk", {.time = 1.25, .stride = 1.35, .down = 0.66, .lift = {0.17, 0.12}, .flex = {44, 18}, .curl = 42, .tip = 18, .sway = 0.05, .roll = 3.5, .bend = 5, .nod = {.much = 3, .times = 2, .at = 0.1}}},
    {"trot", {.time = 0.78, .stride = 1.9, .down = 0.46, .lift = {0.24, 0.17}, .flex = {60, 26}, .curl = 48, .bob = {.much = 0.05, .times = 2, .at = 0.46}, .sway = 0.03, .roll = 2.5, .bend = 3}},
    {"gallop", {.time = 0.54, .stride = 3, .down = 0.3, .lift = {0.36, 0.28}, .flex = {66, 40}, .bob = {.much = 0.1, .times = 1, .at = 0.88}, .pitch = {.much = 7, .at = 0.14}, .arch = {.much = 18, .at = 0.93}}},
    {"stalk", {.time = 1.9, .stride = 1.05, .down = 0.74, .carry = -0.1}},
  };
  return all;
}
const Named<Gait>& SCUTTLE() {
  static const Named<Gait> all{
    {"walk", {.time = 0.9, .stride = 1.3, .down = 0.62, .lift = 0.14, .sway = 0.03, .roll = 2.5, .bend = 4}},
    {"trot", {.time = 0.52, .stride = 1.9, .down = 0.44, .lift = 0.2, .bob = {.much = 0.05, .times = 2, .at = 0.46}, .bend = 2}},
    {"gallop", {.time = 0.42, .stride = 3, .down = 0.32, .lift = 0.28, .flex = {44, 26}, .curl = 34, .tip = 24, .bob = {.much = 0.09, .times = 1, .at = 0.88}, .pitch = {.much = 6, .at = 0.14}, .arch = {.much = 12, .at = 0.93}}},
    {"stalk", {.time = 1.4, .stride = 1, .down = 0.74, .carry = -0.08}},
  };
  return all;
}
/** For the little ones: so many steps a second leave a paw no time to fold as far. */
Named<Gait> patter(const Named<Gait>& from, double q, double slow) {
  Named<Gait> out;
  for (const char* n : {"walk", "trot", "canter", "gallop", "stalk"}) {
    const Gait* said = from.find(n);
    Gait g = said ? *said : Gait{.time = 0.56, .stride = 2.4, .down = 0.36};
    const auto by = [&](const Two& v, double usual) { const Two w = v ? v : Two(usual); return Two(w[0] * q, w[1] * q); };
    g.time *= slow;
    g.flex = by(g.flex, 36);
    g.curl = orElse(g.curl, 34) * q;
    g.tip = orElse(g.tip, 22) * q;
    g.lift = by(g.lift, 0.2);
    out.emplace_back(n, g);
  }
  return out;
}

using A = ClipContext;
Form formOf(const A& a) { return formOf(a.options); }
bool riding(const A& a) { const Str* pup = a.options.find("pup"); return pup && *pup == "riding"; }
/** The tongue drawn out `n` of its own lengths, and bent at half way. */
void tongue(APose& p, double n, double bend = 0, double left = 0) {
  p.scales.set("Tongue", {1, 1, 1 + max(0.0, n)});
  p.turn("Tongue2", bend, left);
}
/** One lick after another: `s` counts them. Out quicker than it comes in, with what sticks to it. */
void lick(APose& p, double s, double n) {
  const double v = s - floor(s), out = v < 0.36 ? smoothstep(0, 0.36, v) : 1 - smoothstep(0.42, 0.92, v);
  tongue(p, n * out, -10 * out + 9 * sin(v * TAU * 2) * out, 7 * wave(s / 3) * out);
  p.jaw(3 + 4 * out);
}
/** The great claws let out of the fist, of one `side` ('L', 'R') or both. */
void unfold(APose& p, double k, char side = 0) {
  if (side != 'R') p.turn("LeftClaw", -118 * k);
  if (side != 'L') p.turn("RightClaw", -118 * k);
}
/** The termites' tower on the ground at `z` leg lengths ahead, however the body is held. */
void tower(APose& p, const A& a, double z) {
  const Skel& s = p.skel;
  const Vec3 &r = s.at[0], o = s.where("Mound").clone().sub(s.where("Stem"));
  Quat R, t;
  R.premultiply(t.setFromAxisAngle(AHEAD, p.roll * DEG)).premultiply(t.setFromAxisAngle(Vec3(1, 0, 0), -p.up * DEG)).premultiply(t.setFromAxisAngle(UP, p.left * DEG));
  const double sy = -(r.y + p.y * a.L) / o.y, sz = (z * a.L - r.z - p.z * a.L) / o.z;
  p.turns.set("Stem", R.invert());
  p.scales.set("Stem", {1, sy, sz});
  p.scales.set("Mound", {TINY, TINY / sy, TINY / sz});
}
/** Its nose to the ground, `over` leg lengths above it. */
void nosing(APose& p, const A& a, double over) { graze(p, a, 1, over); }
/** On its hind legs and its tail, arms wide: it looks like a greeting. */
void standing(APose& p, const A& a, double k, double wide = 1, const Fn<V3(int side)>& own = {}) {
  const Form f = formOf(a);
  upright(p, a, k, {.up = f == PANGOLIN ? 48.0 : f == GLYPTODONT ? 44.0 : 64.0, .crouch = 0.42, .arch = 8, .tail = f == ANTEATER ? 0.72 : 0.6, .wide = 0.14});
  hands(p, a, k, {.ahead = 0.3, .up = 0.0, .apart = 0.42 + 0.62 * wide, .curl = 2, .splay = 46 * wide}, own);
  unfold(p, k);
}
/** Rolled up into a ball, `k` of the way: the nose to the belly, the legs in, and the lid shut over them. */
void roll(APose& p, const A& a, double k) {
  const double duck = smoothstep(0, 0.45, k), shut = smoothstep(0.3, 0.8, k), full = smoothstep(0.4, 0.84, k), hop = hold(k, 0.1, 0.34, 0.42, 0.72), R = ballOf(a.options, a.body), body = p.skel.j("Body")[1];
  p.up += 14 * hop;
  p.y += 0.5 * hop;
  p.leg("*", {.up = 0.24 * hop});
  p.spine({.arch = 40 * duck + 34 * shut}).hips(40 * shut);
  p.neck({.up = -36 * duck - 42 * shut}).head({.up = -30 * duck - 52 * shut});
  p.leg("*", {.splay = 0, .free = shut});
  p.leg("F", {.joints = {-30, 80, -60, -40}}).leg("H", {.joints = {60, -90, 60, 40}});
  p.tail({.up = -46 * duck - 30 * shut, .curl = -110 * duck - 60 * shut});
  p.y += lerp(-0.1 * duck, (R - body) / a.L, shut);
  const double s = 1 - 0.6 * shut, c = 1 - 0.56 * shut, d = 1 - 0.52 * shut, b = max(0.001, full) * TINY;
  p.scales.set("Chest", {c, c, c}).set("Loin", {d, d, d}).set("Neck1", {s, s, s}).set("Tail1", {s, s, s});
  for (const Str side : {"Left", "Right"}) p.scales.set(side + "UpperArm", {s, s, s}).set(side + "Thigh", {s, s, s});
  p.scales.set("Ball", {b, b, b});
  // (half way it is an armful on the ground, not in the air)
  const double low = Now(p, a).lowest();
  if (low > 0.004 && full < 1) p.y -= ((low - 0.004) / a.L) * (1 - smoothstep(0.58, 0.84, k)) * min(1.0, k * 8);
  // (drawn in as they are by now, the limbs reach less far down than that thinks)
  p.y -= 0.43 * hold(k, 0.36, 0.52, 0.62, 0.8);
  // (its thighs come round under it, where that does not look)
  if (formOf(a) == PANGOLIN) p.y += 0.24 * hold(k, 0.12, 0.28, 0.38, 0.6);
  // (and the ball that grows in it stands on the ground)
  const double mid = Now(p, a).at("Body").y;
  if (mid < R * full) p.y += (R * full - mid) / a.L;
}
OwnClips clips() {
  OwnClips all{
    {"Idle", clip("Stand and smell the wind", "stand", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double s = wave(u), n = hold(t, 1.1, 1.5, 2.4, 2.8);
      p.x += 0.03 * s;
      p.roll -= 1.4 * s;
      p.breathe(u * 2);
      // (a nose like that is never still)
      p.neck({.up = 5 * n + 1.5 * wave(u * 2), .left = 8 * s}).head({.up = 9 * n + 1.5 * wave(t * 2.5) * n, .left = 9 * wave(u - 0.05)});
      p.tail({.left = 5 * wave(u + 0.2), .wave = 3, .at = u, .turns = 0.4});
      tongue(p, 1.9 * hold(t, 3.6, 3.75, 3.8, 4.1) + 1.4 * hold(t, 4.2, 4.33, 4.38, 4.7), -14);
      p.jaw(4 * hold(t, 3.5, 3.7, 4.4, 4.7));
      p.ears({.back = 10 * hold(t, 4.8, 4.95, 5.1, 5.4), .turn = 16 * hold(t, 2.6, 2.8, 3.4, 3.7)}, 'L').ears({.turn = -12 * hold(t, 0.6, 0.8, 1.6, 1.9)}, 'R').blink(blinks(t, 0.4, 3, 5.2));
    })},
    {"Eat", clip("Eat ants", "eat", 3, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      nosing(p, a, 0.13);
      p.neck({.left = 7 * wave(u)}).head({.left = 7 * wave(u - 0.06)});
      lick(p, u * 8, 2.4);
      p.ears({.back = 6 + 6 * wave(u * 2)}).blink(0.45 + 0.2 * wave(u)).tail({.left = 5 * wave(u)});
    })},
    {"Drink", clip("Drink", "eat", 3, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      nosing(p, a, 0.1);
      lick(p, u * 6, 1.8);
      p.ears({.back = 8}).blink(0.3);
    })},
    {"Sniff", clip("Sniff at the ground", "eat", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      nosing(p, a, 0.05 + 0.03 * wave(t * 3));
      p.neck({.left = 16 * wave(u)}).head({.left = 12 * wave(u - 0.05)});
      p.tail({.left = -5 * wave(u)}).ears({.turn = 8 * wave(u * 2)}).blink(blinks(t, 1.2, 3.1));
    })},
    {"Call", clip("Call", "voice", 2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.05, 0.35, 1.5, 1.9);
      const Form f = formOf(a);
      if (f == ARMADILLO || f == PANGOLIN) {
        // three grunts, each of which moves the whole of it
        double h = 0;
        for (const double s : {0.35, 0.72, 1.1}) h += hold(t, s, s + 0.06, s + 0.12, s + 0.28);
        p.neck({.up = 12 * k}).head({.up = 6 * k + 8 * h}).jaw(9 * h).spine({.arch = 6 * h}).ears({.back = 18 * h});
        p.y += 0.03 * h;
      } else if (f == GLYPTODONT) {
        const double w = hold(t, 0.5, 0.7, 1.3, 1.6);
        p.neck({.up = 14 * k}).head({.up = 14 * k + 2 * w * wave(t * 6)}).jaw(24 * w + 4 * w * wave(t * 6)).blink(0.5 * w);
        p.breathe(0.25 * k, 2);
      } else {
        // a roar would be too much said: a long hoarse breath through a long tube
        const double w = hold(t, 0.45, 0.6, 1.25, 1.5);
        p.neck({.up = 16 * k, .tilt = 4 * k}).head({.up = 13 * k + 1.5 * w * wave(t * 9)}).jaw(13 * w);
        tongue(p, 1.5 * w, 10 * w + 5 * w * wave(t * 5));
        p.spine({.arch = 7 * w - 4 * hold(t, 0.1, 0.3, 0.35, 0.5)}).ears({.back = 26 * w}).tail({.up = 8 * k}).blink(0.5 * w);
      }
    }, {.marks = {{"call", 0.5}}})},
    {"Yawn", clip("Yawn", "voice", 2.8, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // (the mouth is no wider than a pencil, so it is the tongue that yawns)
      const double k = hold(t, 0.2, 0.9, 1.7, 2.5), o = hold(t, 0.5, 1.1, 1.6, 2.2);
      p.neck({.up = 16 * k, .left = 8 * k}).head({.up = 14 * k, .tilt = 9 * k}).jaw((formOf(a) == GLYPTODONT ? 32 : 14) * o);
      tongue(p, 4.2 * o, 30 * hold(t, 0.9, 1.3, 1.5, 2) - 8 * o);
      p.blink(hold(t, 0.5, 0.9, 1.9, 2.4)).ears({.back = 24 * k}).breathe(0.25 * k, 2.2);
    })},
    {"Threaten", also("Threaten", [](APose& p, double, double u, const A& a) {
      if (formOf(a) != ANTEATER) return;
      p.up += 6;
      p.leg("FL", {.up = 0.34 + 0.05 * wave(u * 2), .ahead = 0.3, .flat = 0.1, .curl = -16});
      unfold(p, 1, 'L');
      tongue(p, 0);
      p.tail({.up = 16});
    })},
    {"Attack", clip("Rear up and slash", "fight", 1.5, false, [](APose& p, double t, double, const A& a) {
      if (formOf(a) != ANTEATER) { const AnimalClip& plan = QUADRUPED()["Attack"]; return plan.fn(p, (t / 1.5) * plan.length.seconds, t / 1.5, a); }
      carried(p, a);
      // one hand after the other, across
      const double k = keys(t, {{0, 0}, {0.42, 1}, {1, 1}, {1.45, 0}}), s = keys(t, {{0.35, 0}, {0.5, -0.8}, {0.62, 1.1}, {0.76, 1}, {1.05, 0}}), r = keys(t, {{0.55, 0}, {0.72, -0.8}, {0.84, 1.1}, {0.98, 1}, {1.2, 0}});
      p.left += 12 * (r - s) * k;
      upright(p, a, k, {.up = 50, .crouch = 0.5, .arch = 6, .tail = 0.66, .wide = 0.14});
      hands(p, a, k, {.ahead = 0.56, .up = 0.05, .apart = 0.5, .curl = 6, .splay = 22}, [&](int g) { const double v = g > 0 ? s : r; return V3{0.1 - 0.36 * v, 0.2 - 0.42 * v, 0.02 + 0.2 * max(0.0, v)}; });
      unfold(p, k);
      p.head({.up = 8 * k}).jaw(9 * hold(t, 0.4, 0.55, 0.9, 1.2)).ears({.back = 34 * k}).tail({.up = 8 * k});
    }, {.marks = {{"hit", 0.62}}})},
    // (a nose this long is its own snorkel: up with it, and the eyes over the water)
    {"Swim", also("Swim", [](APose& p, double, double, const A& a) {
      const Form f = formOf(a);
      const double up = f == ANTEATER ? 15 : f == GLYPTODONT ? 8 : 13;
      p.neck({.up = up}).head({.up = up * 0.9});
      p.draft = min(p.draft, Now(p, a).at("Head").y / a.L);
    })},
  };
  // (a tail as thick as a leg is sat before, not on)
  for (const Str n : {"SitDown", "Sit", "StandUp"}) all.emplace_back(n, also(n, [](APose& p, double, double, const A& a) {
    if (formOf(a) != AARDVARK) return;
    const double k = clamp(p.legs["HL"].lay, 0, 1);
    p.tail({.up = 44 * k, .curl = -26 * k});
    p.y += 0.05 * k;
  }));
  for (const Str n : {"LieDown", "Lie", "FallAsleep", "Sleep", "GetUp"}) all.emplace_back(n, also(n, [n](APose& p, double, double u, const A& a) {
    // (long in the arm: lying down it stretches them out, or its elbows are in the ground)
    p.shift("F", {.out = 0.1 * p.lie, .ahead = 0.26 * p.lie});
    p.sink -= (formOf(a) == AARDVARK ? 0.17 : 0.14) * p.lie + (n == "LieDown" ? 0.06 * hold(u, 0.4, 0.62, 0.74, 0.95) : 0);
    const double k = formOf(a) != ANTEATER ? 0 : n == "Sleep" ? 1 : n == "FallAsleep" ? smoothstep(0.35, 1, u) : 0;
    if (!k) return;
    // its own blanket: the tail comes round and over
    p.spine({.left = 16 * k}).tail({.up = (12 + (n == "Sleep" ? 1.2 * wave(u) : 0)) * k, .left = 118 * k});
    p.neck({.left = 26 * k}).head({.left = 22 * k});
  }));
  all.take({
    {"TongueFlick", clip("Flick its tongue", "tricks", 2.4, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      const double s = u * 5, v = s - floor(s), o = v < 0.4 ? smoothstep(0, 0.4, v) : 1 - smoothstep(0.5, 0.96, v);
      p.neck({.up = 5, .left = 5 * wave(u)}).head({.up = 7, .left = 5 * wave(u - 0.05), .tilt = 3 * wave(u)});
      tongue(p, 5.2 * o, 24 * sin(v * TAU) * o - 6 * o, 12 * wave(u) * o);
      p.jaw(4 + 4 * o).ears({.back = 5 * o}).tail({.left = 4 * wave(u)}).blink(0.15);
    })},
    {"DigMound", clip("Dig up a termites' tower", "eat", 3.2, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      const Form f = formOf(a);
      const double w = smoothstep(0, 0.06, u) * (1 - smoothstep(0.52, 0.6, u)), e = smoothstep(0.58, 0.68, u) * (1 - smoothstep(0.94, 1, u));
      p.up += 5 * w - 6 * e;
      p.y -= 0.05 + 0.05 * e;
      p.z += 0.04 * w * wave(u * 10) + 0.06 * e;
      // rip, rip, rip; and then what is in it
      for (const auto& [id, o] : {std::pair("FL", 0.0), std::pair("FR", 0.5)}) {
        const double s = u * 5 + o, v = s - floor(s), down = v < 0.4 ? smoothstep(0, 0.4, v) : 1 - smoothstep(0.45, 1, v);
        p.leg(id, {.out = 0.02, .up = (0.55 - 0.32 * down) * w, .ahead = (0.42 - 0.2 * down) * w, .flat = 1 - w, .curl = (4 + 30 * down) * w});
      }
      unfold(p, w);
      p.neck({.up = 12 * w - 13 * e, .left = 6 * wave(u * 5) * w}).head({.up = 9 * w - 12 * e});
      if (e > 0) lick(p, u * 15, 2.6 * e);
      else p.jaw(3);
      p.ears({.back = 22 * w}).blink(0.55 * w + 0.2).tail({.left = 6 * wave(u * 5) * w});
      p.shift("H", {.out = 0.06, .ahead = -0.08});
      tower(p, a, f == ANTEATER ? 2.1 : f == AARDVARK ? 1.95 : 2.4);
    })},
    {"SniffTrail", clip("Follow a trail", "move", "stalk", true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      stride(p, a.gaits["stalk"], u);
      nosing(p, a, 0.05 + 0.02 * wave(u * 6));
      p.neck({.left = 20 * wave(u)}).head({.left = 14 * wave(u - 0.06)});
      p.ears({.turn = 10 * wave(u * 2)}).blink(hold(u, 0.5, 0.62, 0.66, 0.8));
    })},
    {"RearUp", clip("Rise up with its arms wide", "tricks", 1.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = keys(t, {{0.1, 0}, {1, 1.07}, {1.25, 0.97}, {1.6, 1}}), c = hold(t, 0, 0.2, 0.3, 0.7);
      p.y -= 0.1 * c;
      standing(p, a, max(0.0, k), smoothstep(0.6, 1.3, t));
    }, {.into = "StandAndSpread"})},
    {"StandAndSpread", clip("Stand with its arms wide", "tricks", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.x += 0.03 * wave(u);
      standing(p, a, 1, 1, [&](int g) { return V3{0.04 * wave(u * 2), 0.06 * wave(u * 2 + 0.1 * g), 0.04 * wave(u + 0.2 * g)}; });
      p.neck({.left = 13 * wave(u)}).head({.up = 5, .left = 11 * wave(u - 0.04)}).ears({.back = 14}).blink(blinks(t, 0.9, 2.8));
      tongue(p, 2.2 * hold(t, 1.8, 1.95, 2, 2.3), -10);
    })},
    {"Scratch", clip("Sit and scratch", "feel", 2.4, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      squat(p, a, 1, {.up = 52, .arch = 22, .out = 0.16, .splay = 26, .feet = 0.36});
      const double s = u * 7;
      p.neck({.up = 7, .left = -9}).head({.up = 7 + 2 * wave(s), .tilt = -8});
      hands(p, a, 1, {.ahead = 0.5, .up = -0.6, .apart = 0.3, .curl = 24, .splay = 14});
      unfold(p, 1, 'L');
      const Now n(p, a);
      const Form f = formOf(a);
      const Vec3 belly = n.at("Body").lerp(n.at("LeftUpperArm"), f == PANGOLIN ? 0.4 : f == AARDVARK ? 0.24 : 0);
      reach(p, a, "FL", belly.clone().add(Vec3(0.07 * a.body["bulk"], 0.035 * wave(s), 0.15 - 0.015 * abs(wave(s / 2)))), 1, {.flat = 0, .curl = 22 + 14 * wave(s), .splay = 22});
      p.leg("HL", {.up = 0.05 + 0.04 * wave(s), .tip = 10}).blink(0.7).jaw(3).ears({.back = 8 + 4 * wave(s)});
    })},
    {"CarryPup", clip("Carry its pup", "move", "walk", true, [](APose& p, double, double u, const A& a) {
      QUADRUPED()["Walk"].fn(p, u * a.gaits["walk"].time, u, a);
      // (rocked to sleep by whoever it sits on; it looks about it all the same)
      const double n = riding(a) ? 1 : TINY, up = riding(a) ? 1 : 9.4;
      p.scales.set("Saddle", {1, up, 1}).set("Pup", {n, n / up, n});
      p.turn("Saddle", 2 * wave(u * 2 + 0.2), 2.5 * wave(u + 0.2), 3 * wave(u + 0.1));
      p.tail({.up = 6});
    })},
  });
  return tidied(all);
}
/** What one of the kin does not do: no pup to carry, no arms to spread. */
const OwnClips SHUT{{"CarryPup", std::nullopt}, {"RearUp", std::nullopt}, {"StandAndSpread", std::nullopt}};
/** For those who can shut the door behind them. */
OwnClips rolls() {
  return {
    {"RollUp", clip("Roll up into a ball", "tricks", 1.3, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      roll(p, a, ramp(t, 0.05, 1));
      p.blink(ramp(t, 0.15, 0.3));
      p.roll += 5 * ring(t - 0.95, 3, 0.3) * ramp(t, 0.95, 1) * (1 - ramp(t, 1.2, 1.3));
    }, {.into = "Rolled", .marks = {{"shut", 0.85}}})},
    {"Rolled", clip("Rolled up", "tricks", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      roll(p, a, 1);
      const double b = TINY * (1 + 0.012 * wave(u * 2)), s = hold(t, 2.4, 2.5, 2.7, 3);
      p.scales.set("Ball", {b, b, b});
      p.roll += 2 * wave(u) + 2.4 * s * wave(t * 6);
      p.blink(1);
    })},
    {"Unroll", clip("Unroll", "tricks", 1.9, false, [](APose& p, double t, double, const A& a) {
      // a crack at first, and a nose in it; then the rest
      const double k = 1 - keys(t, {{0, 0}, {0.4, 0.4}, {0.95, 0.44}, {1.65, 1}, {1.9, 1}});
      carried(p, a);
      roll(p, a, k);
      p.head({.up = 5 * hold(t, 0.6, 0.8, 1.1, 1.4) * wave(t * 4), .left = 9 * hold(t, 0.5, 0.7, 1, 1.3) * wave(t * 1.6)}).blink(1 - ramp(t, 0.8, 1));
    }, {.into = "Idle"})},
  };
}
OwnClips shutter() { OwnClips all = SHUT; all.take(rolls()); return all; }
/** And what only the one with the dome does. */
OwnClips domed() {
  OwnClips all = SHUT;
  for (const char* n : {"DigMound", "TongueFlick", "SniffTrail", "Scratch", "Jump"}) all.emplace_back(n, std::nullopt);
  for (const Str n : {"Eat", "Drink"}) all.emplace_back(n, neat(n, QUADRUPED()[n]));
  for (const Str n : {"Canter", "Run", "Hurt", "Scared", "SitDown", "LieDown"}) {
    const bool going = n == "Canter" || n == "Run";
    all.emplace_back(n, also(n, [going](APose& p, double, double u) { p.tail({.up = going ? 12 : 16 * hold(u, 0, 0.15, 0.8, 1)}); }));
  }
  all.take({
    {"SwingClub", neat("SwingClub", clip("Swing its club", "fight", 2.2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double s = keys(t, {{0, 0}, {0.6, -1}, {0.95, 1.05}, {1.15, 0.95}, {1.9, 0}, {2.2, 0}}), k = hold(t, 0, 0.5, 1.4, 2);
      p.left -= 16 * s * k;
      p.tail({.up = 16 * k + 8 * abs(s), .left = 62 * s});
      p.hips(0, 9 * s).spine({.left = -8 * s});
      p.y -= 0.06 * k;
      p.neck({.up = -5 * k, .left = 24 * s}).head({.left = 16 * s, .tilt = 5 * s}).ears({.back = 20 * k}).blink(0.5 * hold(t, 0.8, 0.9, 1, 1.2));
      p.leg("H", {.out = 0.06 * k});
    }, {.marks = {{"hit", 0.92}}}))},
    {"Hunker", neat("Hunker", clip("Pull its head in and wait", "feel", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.y -= 0.3;
      p.leg("*", {.out = 0.05});
      p.neck({.up = -9}).head({.up = 2});
      p.scales.set("Neck1", {0.9, 0.9, 0.72});
      p.tail({.up = -8, .left = 10 * wave(u)}).breathe(u * 2, 1.4).blink(keys(t, {{0, 1}, {1.2, 1}, {1.4, 0.4}, {2, 0.4}, {2.2, 1}, {4, 1}}));
    }))},
  });
  return all;
}
/** And what the pangolin does. */
OwnClips erect() {
  OwnClips all{
    {"CarryPup", std::nullopt},
    {"WalkUpright", neat("WalkUpright", clip("Walk on its hind legs", "move", "walk", true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      stride(p, a.gaits["walk"], u);
      // (its hands before its chest, as if it had something to say and did not know how)
      p.up += 27;
      p.y += 0.2;
      p.spine({.arch = 16}).neck({.up = -8}).head({.up = -14}).tail({.up = 22});
      p.shift("H", {.ahead = 0.36});
      const Vec3 c = Now(p, a).at("Chest");
      for (const auto& [id, g] : {std::pair("FL", 1), std::pair("FR", -1)}) reach(p, a, id, Vec3(g * 0.032, c.y - 0.085 + 0.012 * wave(u * 2), c.z + 0.155), 1, {.flat = 0, .tip = 0, .curl = 58, .flex = 0, .splay = -12, .toe = 0});
    }))},
  };
  all.take(rolls());
  return all;
}

// ---- what they wear --------------------------------------------------------------------------------------------------------------------------------
void tailbow(Kit& k) {
  const List<Vec3> js = tailOf(k);
  const Vec3 at = js[0].clone().lerp(js[1], 0.75), d = js[0].clone().sub(js[1]).normalize(), up = UP.clone().addScaledVector(d, -d.y).normalize();
  const auto skin = k.chain(listOf<Str>("Hips", k.skel.roles.tail));
  const auto high = k.flesh.hit(at, {0, 1, 0}, 0.3);
  const double r0 = (high ? high->distanceTo(at) : 0.05) + 0.012;
  const auto round = [&](double o, double r) {
    const Vec3 c = at.clone().addScaledVector(d, o);
    return filled(22, [&](int i) {
      const double a = (i / 22.0) * TAU;
      const Vec3 u = up.clone().multiplyScalar(cos(a)).add(Vec3(sin(a), 0, 0));
      const auto q = k.flesh.hit(c, u, 0.3);
      return Vec3(q ? *q : c.clone().addScaledVector(u, r0)).addScaledVector(u, r);
    });
  };
  sweep(k.sink("silk"), round(0, 0.007), Girth(0.018, 0.0055), skin, {.closed = true, .cols = 8, .up = d});
  for (const double o : {-0.017, 0.017}) sweep(k.sink("edge"), round(o, 0.01), 0.0036, skin, {.closed = true, .cols = 5});
  k.press(round(0, 0.008), 0.03);
  const Vec3 top = at.clone().addScaledVector(up, r0 + 0.018);
  const Skin s = skin(at);
  const Mat4 m = frameAt(top, up, d);
  const Inside P = inside(m, 0.075);
  bow(k, "silk", m, 0.075, s, "edge");
  // two long ends, each cut to a swallow's tail
  for (const int x : {1, -1}) {
    const Vec3 end = P(1.12 * x, -1.15, -1.75), q = Vec3(x * 0.25, -0.8, -0.6).normalize();
    ribbon(k, "silk", {P(0.1 * x, 0.05, 0), P(0.62 * x, -0.02, -0.55), P(1.0 * x, -0.5, -1.15), end}, [](double f) { return 0.02 + 0.01 * f; }, 0.004, Vec3(x * 0.6, 1, -0.2), s);
    for (const int y : {-1, 1}) k.lock(end.clone().add(Vec3(0, 0, y * 0.007)), q, {.len = 0.018, .wide = 0.008, .skin = s, .sink = "silk"});
  }
  const Vec3 b = P(0, 0.34, 0);
  k.bead("bell", b, 0.0165, s, {.rows = 10, .cols = 14});
  hoop(k, "bell", frameAt(b, up, d), 0.017, 0.0024, s);
  for (const int y : {-1, 1}) k.bead("silk", b.clone().addScaledVector(up, 0.012).addScaledVector(d, y * 0.0065), {0.0022, 0.0026, 0.005}, s, {.rows = 4, .cols = 6});
}
void lamp(Kit& k) {
  const Crown c = crown(k, 4);
  const double r = c.r;
  const Skin& s = c.skin;
  const Vec3 up = UP.clone().transformDirection(c.m), ahead = AHEAD.clone().transformDirection(c.m);
  turned(k, "cap", frameAt(c.at(0, 0, 0), up, ahead), {{0.00002, r * 0.74}, {r * 0.36, r * 0.71}, {r * 0.68, r * 0.54}, {r * 0.88, r * 0.24}, {r * 0.95, -r * 0.08}, {r * 0.9, -r * 0.1}}, s, 24, [](Vec3& p) { p.z *= 1.1; });
  // six seams and a button, a brim before
  constexpr V2 seam[] = {{0.1, 0.745}, {0.4, 0.715}, {0.7, 0.545}, {0.9, 0.245}, {0.965, -0.05}};
  for (int i = 0; i < 6; i++) { const double a = ((i + 0.5) / 6) * TAU; k.cord("trim", mapped(seam, [&](const V2& p) { return c.at(cos(a) * p[0], p[1], sin(a) * p[0] * 1.1); }), r * 0.024, s, {.cols = 5}); }
  k.bead("trim", c.at(0, 0.76, 0), {r * 0.12, r * 0.06, r * 0.12}, s, {.rows = 6, .cols = 10});
  sweep(k.sink("trim"), filled(28, [&](int i) { const double a = (i / 28.0) * TAU; return c.at(cos(a) * 0.96, -0.06, sin(a) * 1.05); }), Girth(r * 0.045, r * 0.085), s, {.closed = true, .cols = 7, .up = up});
  for (const int g : {1, -1}) sheet(k.sink("cap"), 12, 4, [&](double u, double v, Vec3& o) { const double a = lerp(0.12, 0.88, u) * PI, w = 0.94 + v * 0.42 * sin(a); o = c.at(cos(a) * w, -0.08 - 0.16 * v * v + g * 0.016, sin(a) * w * 1.1); }, [&] { return s; }, up.clone().multiplyScalar(g));
  k.cord("trim", filled(13, [&](int i) { const double a = lerp(0.12, 0.88, i / 12.0) * PI, w = 0.94 + 0.42 * sin(a); return c.at(cos(a) * w, -0.24, sin(a) * w * 1.1); }), r * 0.03, s, {.cols = 6});
  // the lamp: a pot below, a dish before it, a flame in the middle
  const Mat4 L = frameAt(c.at(0, 0.36, 1.06), ahead, up.clone().negate());
  plate(k, "trim", frameAt(c.at(0, 0.3, 0.92), ahead, up), [&] { return r * 0.3; }, r * 0.03, s);
  turned(k, "brass", L, {{0.00002, r * 0.02}, {r * 0.09, 0}, {r * 0.1, r * 0.12}, {r * 0.2, r * 0.2}, {r * 0.36, r * 0.3}, {r * 0.4, r * 0.33}, {r * 0.4, r * 0.36}, {r * 0.34, r * 0.33}, {r * 0.16, r * 0.24}, {0.00002, r * 0.2}}, s, 22);
  turned(k, "light", L, {{0.00002, r * 0.44}, {r * 0.12, r * 0.41}, {r * 0.17, r * 0.33}, {r * 0.12, r * 0.25}, {0.00002, r * 0.22}}, s, 14);
  const Mat4 pot = frameAt(inside(L, r)(0, 0.02, 0.2), up, ahead);
  turned(k, "brass", pot, {{0.00002, r * 0.05}, {r * 0.12, r * 0.05}, {r * 0.17, 0}, {r * 0.17, -r * 0.2}, {r * 0.14, -r * 0.25}, {0.00002, -r * 0.26}}, s, 18);
  for (const double y : {0.0, -0.18}) hoop(k, "trim", pot.clone().multiply(Mat4().makeTranslation(0, r * y, 0)), r * 0.172, r * 0.014, s);
  for (const int x : {1, -1}) stud(k, "brass", {c.at(x * 0.24, 0.3, 0.93), ahead}, r * 0.045, s);
}
void waistcoat(Kit& k) {
  const double R = k.need("girth").r, t = R * 0.045;
  const V3 chest = k.j("Chest"), loin = k.j("Loin"), b = k.j("Body");
  const auto high = k.flesh.hit(b, {0, 1, 0}, 1, true);
  const double up0 = high ? high->y : b[1] + R, low = up0 - R * 1.55;
  const Anchor n = k.need("neck");
  const Vec3 front = n.at.clone().lerp(v3(chest), 0.32);
  const double z0 = loin[2] + R * 0.12, z1 = front.z - R * 0.02, arm = chest[2] + R * 0.1;
  // (cut out over the shoulder for the arm, down again before it to the collar)
  const auto hem = [=](double f) {
    const double z = lerp(z0, z1, f), d = (z - arm) / (R * 0.52);
    return low + R * 0.1 * pow(1 - f, 4) + R * 1.02 * (z > arm ? max(0.62, exp(-d * d * 1.2)) : exp(-d * d * 1.6));
  };
  k.cover("cloth", {{0, loin[1], z0}, b, {0, chest[1], chest[2]}, {0, front.y, z1}}, {.reach = R * 2.1, .off = t * 0.6, .thick = t, .hem = "lining", .over = true, .to = hem});
  // a collar turned down round the neck
  k.strap("lining", front, n.ahead, {.wide = n.r * 0.42, .thick = t * 1.7, .off = t * 0.8, .round = true, .skin = k.skinAt});
  const auto belt = k.strap("belt", {0, b[1], b[2] + R * 0.1}, AHEAD, {.wide = R * 0.2, .thick = t, .off = [=](const Vec3& p) { return t * (p.y > low - R * 0.06 ? 2.1 : 0.4); }, .lie = true});
  const RingPoint& top = belt[0];
  buckle(k, "gold", {top.p.clone().addScaledVector(top.n, t), top.n}, R * 0.24, Vec3(1, 0, 0), k.trunkAt(top.p));
  // the pocket, the chain and the watch, on its left
  const auto on = [&](double y, double z, double off) {
    const Vec3 o(0, up0 - R * y, b[2] + R * z);
    const auto hit = k.flesh.hit(o, {1, 0, 0}, 1);
    const Vec3 q = hit ? *hit : o, nor = k.flesh.normal(q);
    return RingPoint{q.clone().addScaledVector(nor, t * 1.7 + off), nor};
  };
  const RingPoint p0 = on(1.02, -0.36, 0);
  const Mat4 pocket = frameAt(p0.p, p0.n, UP);
  const Inside P = inside(pocket, R);
  const Skin skin = k.trunkAt(p0.p);
  pad(k, "belt", pocket, {R * 0.23, R * 0.045, R * 0.16}, skin, 0.7);
  ribbon(k, "lining", {P(-0.25, 0.05, 0.13), P(0, 0.065, 0.13), P(0.25, 0.05, 0.13)}, R * 0.085, R * 0.035, p0.n, skin);
  const RingPoint from = on(0.72, 0.42, R * 0.02);
  const Vec3 end = P(0.1, 0.1, 0.05);
  constexpr int N = 15;
  for (int i = 0; i <= N; i++) {
    const double f = double(i) / N;
    const Vec3 q = from.p.clone().lerp(end, f).add(Vec3(R * 0.03 * sin(PI * f), -R * 0.26 * sin(PI * f), 0));
    k.bead("gold", q, {R * 0.03, R * 0.022, R * 0.022}, k.trunkAt(q), {.rows = 5, .cols = 7, .turn = {i % 2 ? 60.0 : 0.0, 90, 0}});
  }
  stud(k, "gold", from, R * 0.055);
  const Mat4 w = frameAt(P(-0.08, 0.13, 0.06), p0.n, UP);
  const Inside W = inside(w, R);
  turned(k, "gold", w, {{0.00002, -R * 0.03}, {R * 0.13, -R * 0.03}, {R * 0.155, 0}, {R * 0.14, R * 0.03}, {R * 0.12, R * 0.022}}, skin, 20);
  turned(k, "dial", w, {{R * 0.125, R * 0.02}, {0.00002, R * 0.026}}, skin, 18);
  k.cord("lining", {W(0, 0.034, 0), W(0, 0.034, 0.085)}, R * 0.011, skin, {.cols = 4});
  k.cord("lining", {W(0, 0.034, 0), W(0.055, 0.034, -0.02)}, R * 0.011, skin, {.cols = 4});
  // buttons down the front edge, on both sides, as it is buttoned under the chin
  for (const double y : {0.62, 0.92, 1.22}) k.sides([&](int g) { RingPoint q = on(y, 0.52, 0); q.p.x *= g; q.n.x *= g; stud(k, "gold", q, R * 0.052); });
}
void spectacles(Kit& k) {
  const Look& m = lookOf(k.traits);
  const Skin s = k.on("Head");
  const double f = m.form == GLYPTODONT ? 0.35 : m.long_ * m.hs > 0.2 ? 0.24 : 0.4, th = m.thick(f), r = max(th * 0.86, 0.022 * m.hs), wr = r * 0.085, x0 = max(r * 1.16, th * 0.62);
  const V3 top = m.at(f, 1);
  const Vec3 lean = Vec3(0, 0.32, 1).normalize();
  const auto glass = [&](int x) { return frameAt({x * x0, top[1] + r * 0.42, top[2]}, Vec3(x * 0.16, lean.y, lean.z).normalize(), UP); };
  // (a frame that looks ahead has its x to the right)
  const auto at = [&](int x, double a, double b, double c) { return inside(glass(x), r)(-a, b, c); };
  k.sides([&](int x) {
    const Mat4 w = glass(x);
    hoop(k, "wire", w, r, wr, s, 1, 26);
    turned(k, "glass", w, {{r * 0.97, -r * 0.02}, {r * 0.6, r * 0.05}, {0.00002, r * 0.08}, {0.00002, -r * 0.08}, {r * 0.6, -r * 0.05}, {r * 0.97, -r * 0.02}}, s, 20);
    // a pad on the nose, and the arm back to the ear
    const Vec3 e = v3(m.q.ear[0]).add(Vec3(0.006, 0.004, 0.012)), out = at(x, x * 1.05, 0, -0.06), far(e.x * 1.3 * x, e.y - 0.006, e.z - 0.008);
    const Vec3 side(max(m.eye[0] * 1.3, abs(out.x) * 0.98), m.eye[1] + (m.form == AARDVARK ? 0.026 : 0.017) * m.hs, m.eye[2]);
    k.cord("wire", {out, {side.x * x, lerp(out.y, side.y, 0.75), lerp(out.z, side.z, 0.55)}, {side.x * x, side.y, side.z}, {max(e.x * 1.22, side.x * 0.98) * x, lerp(side.y, e.y, 0.5), lerp(side.z, e.z, 0.6)}, far}, wr * 0.9, s, {.cols = 6});
    k.bead("wire", out, wr * 1.9, s, {.rows = 6, .cols = 8});
    k.bead("wire", at(x, -x * 0.86, -0.12, -0.62), {wr * 1.1, wr * 2.6, wr * 1.6}, s, {.rows = 6, .cols = 8});
    // the cord hangs in a loop to the back of the neck
    const Anchor& n = k.need("neck");
    const Vec3 nape = n.at.clone().addScaledVector(UP, n.r * 0.86);
    Vec3 mid = far.clone().lerp(nape, 0.5).add(Vec3(x * n.r * 0.62, -n.r * 0.42, 0));
    const Onto on = k.flesh.onto(mid);
    if (mid.clone().sub(on.p).dot(on.n) < 0.005) mid.copy(on.p).addScaledVector(on.n, 0.006);
    k.cord("cord", {far, mid, nape.clone().add(Vec3(x * n.r * 0.25, 0.004, 0))}, wr * 0.8, k.skinAt, {.cols = 6});
  });
  const Vec3 a = at(1, -0.92, 0, 0.38), b = at(-1, 0.92, 0, 0.38);
  k.cord("wire", {a, a.clone().lerp(b, 0.5).add(Vec3(0, r * 0.22, r * 0.05)), b}, wr * 1.2, s, {.cols = 7});
}
void saddlebags(Kit& k) {
  const double R = k.need("girth").r, t = R * 0.05;
  const V3 b = k.j("Body");
  const double z = b[2] - R * 0.35;
  const Vec3 o(0, b[1], z);
  const auto high = k.flesh.hit(o, {0, 1, 0}, 1, true);
  const double topY = high ? high->y : b[1] + R;
  k.strap("strap", o, AHEAD, {.wide = R * 0.16, .thick = t * 0.8, .lie = true});
  k.strap("leather", o, AHEAD, {.wide = R * 0.62, .thick = t, .off = 0.006, .arc = V2{-62, 62}});
  k.sides([&](int x) {
    const Vec3 q0(0, topY - R * 0.92, z);
    const auto found = k.flesh.hit(q0, {double(x), 0, 0}, 1);
    const Vec3 hit = found ? *found : q0, n = k.flesh.normal(hit).setY(0).normalize(), c = hit.clone().addScaledVector(n, R * 0.17);
    const Skin skin = k.trunkAt(hit);
    const Mat4 m = frameAt(c, n, UP);
    const Inside P = inside(m, R);
    pad(k, "leather", m, {R * 0.42, R * 0.18, R * 0.38}, skin, 0.72);
    // a flap over it with its strap, and the seam that holds the front on
    const auto F = [&](double u, double v, double l) {
      const double y = lerp(0.42, -0.12, v), d = v < 0.25 ? lerp(-0.1, 0.19, v / 0.25) : 0.205 + 0.012 * sin((v - 0.25) * 4);
      return P(u * 0.445 * (1 - 0.12 * pow(v, 4)), d + l, y + 0.05 * u * u * v);
    };
    for (const double l : {0.028, 0.0}) sheet(k.sink("flap"), 9, 10, [&](double u, double v, Vec3& p) { p = F(u * 2 - 1, v, l); }, [&] { return skin; }, [&](const Vec3& p) { return l ? n.clone().add(Vec3(0, p.y > c.y + R * 0.36 ? 1 : 0, 0)) : n.clone().negate(); });
    List<Vec3> seam;
    for (const double v : {0.0, 0.35, 0.7, 1.0}) seam.push_back(F(-1, v, 0.014));
    for (const double u : {-0.5, 0.0, 0.5}) seam.push_back(F(u, 1, 0.014));
    for (const double v : {1.0, 0.7, 0.35, 0.0}) seam.push_back(F(1, v, 0.014));
    sweep(k.sink("strap"), seam, R * 0.02, skin, {.cols = 6, .caps = true});
    for (const double u : {-0.42, 0.42}) {
      ribbon(k, "strap", {F(u, 0.3, 0.04), F(u, 0.7, 0.045), P(u * 0.44, 0.215, -0.16), P(u * 0.44, 0.19, -0.27)}, R * 0.085, t * 0.55, n, skin);
      buckle(k, "metal", {P(u * 0.44, 0.235, -0.15), n}, R * 0.105, Vec3(0, 0, 1), skin);
    }
    List<Vec3> under;
    for (const double u : {-0.4, 0.0, 0.4}) for (const double y : {-0.36, 0.0, 0.36}) under.push_back(P(u, -0.16, y));
    k.press(under, R * 0.4);
  });
  // rolled up behind the bags, with two straps round it
  const double rz = z - R * 0.52;
  const auto behind = k.flesh.hit({0, b[1], rz}, {0, 1, 0}, 1, true);
  const double ry = (behind ? behind->y : topY) + R * 0.17, rr = R * 0.17;
  const Skin s = k.trunkAt(Vec3(0, ry, rz));
  sweep(k.sink("roll"), filled(13, [&](int i) { return Vec3(lerp(-0.62, 0.62, i / 12.0) * R, ry - R * 0.05 * pow(abs(i / 6.0 - 1), 2), rz); }), [&](double f) { return rr * (1 - 0.12 * pow(abs(f - 0.5) * 2, 10)); }, s, {.cols = 16, .caps = true});
  for (const int x : {1, -1}) {
    k.cord("strap", filled(15, [&](int i) { const double f = i / 14.0, a = f * TAU * 2; return Vec3(x * R * 0.632, ry - R * 0.05 + cos(a) * rr * 0.82 * (1 - f * 0.8), rz + sin(a) * rr * 0.82 * (1 - f * 0.8)); }), R * 0.014, s, {.cols = 5});
    hoop(k, "strap", frameAt({x * R * 0.34, ry - R * 0.015, rz}, {1, 0, 0}, UP), rr * 1.06, R * 0.03, s);
    ribbon(k, "strap", {{x * R * 0.34, ry - rr * 0.4, rz + rr * 0.95}, {x * R * 0.36, ry - rr * 1.1, rz + R * 0.42}}, R * 0.07, t * 0.5, UP, s);
  }
  // the pan, by its ear, on the right
  const auto flank = k.flesh.hit({0, topY - R * 0.62, rz - R * 0.05}, {-1, 0, 0}, 1);
  const Vec3 out = flank ? k.flesh.normal(*flank).setY(0.1).normalize() : Vec3(-1, 0, 0), at = (flank ? *flank : Vec3(-R, topY - R * 0.62, rz)).clone().addScaledVector(out, R * 0.1);
  const Mat4 pan = frameAt(at, out, UP);
  const Skin skin = k.trunkAt(at);
  const Inside P = inside(pan, R);
  turned(k, "metal", pan, {{0.00002, R * 0.05}, {R * 0.17, R * 0.05}, {R * 0.22, R * 0.0}, {R * 0.235, -R * 0.05}, {R * 0.2, -R * 0.01}, {R * 0.16, R * 0.02}, {0.00002, R * 0.02}}, skin, 20);
  k.cord("metal", {P(0, 0, 0.21), P(0, 0.02, 0.34), P(0, 0.02, 0.5)}, R * 0.026, skin, {.cols = 6});
}
void crest(Kit& k) {
  const Crown c = crown(k, 2);
  const double r = c.r;
  const Skin& s = c.skin;
  const Vec3 up = UP.clone().transformDirection(c.m), ahead = AHEAD.clone().transformDirection(c.m);
  turned(k, "steel", frameAt(c.at(0, 0, 0), up, ahead), {{0.00002, r * 0.84}, {r * 0.3, r * 0.79}, {r * 0.62, r * 0.6}, {r * 0.86, r * 0.3}, {r * 0.96, -r * 0.06}, {r * 1.12, -r * 0.16}, {r * 1.12, -r * 0.2}, {r * 0.93, -r * 0.1}}, s, 26, [](Vec3& p) { p.z *= 1.14; });
  sweep(k.sink("brass"), filled(30, [&](int i) { const double a = (i / 30.0) * TAU; return c.at(cos(a) * 1.12, -0.18, sin(a) * 1.12 * 1.14); }), r * 0.035, s, {.closed = true, .cols = 6});
  for (int i = 0; i < 12; i++) {
    const double a = ((i + 0.5) / 12) * TAU;
    const Vec3 p = c.at(cos(a) * 0.945, 0.0, sin(a) * 0.945 * 1.14);
    stud(k, "brass", {p, p.clone().sub(c.at(0, 0, 0)).normalize()}, r * 0.045, s);
  }
  // the comb from the brow to the neck, a guard for the nose, and a cheek piece on each side
  const auto comb = [&](double f, double h) { const double a = lerp(-0.18, 1.0, f) * PI; return c.at(0, 0.02 + sin(a) * (0.82 + h), cos(a) * (0.96 + h) * 1.1); };
  sweep(k.sink("brass"), filled(17, [&](int i) { return comb(0.14 + (0.84 * i) / 16, 0.045); }), Girth(r * 0.035, r * 0.1), s, {.cols = 6, .caps = true, .up = {1, 0, 0}});
  const auto over = [&](double z, double y) {
    const Vec3 q = c.at(0, y, z);
    auto h = k.flesh.hit(q.clone().addScaledVector(up, r), up.clone().negate(), r * 3);
    return h ? h->addScaledVector(up, r * 0.09) : q;
  };
  const Vec3 low = over(1.4, -0.12), end = over(1.66, -0.2);
  ribbon(k, "steel", {c.at(0, 0.24, 1.05), c.at(0, 0.0, 1.17), low, end}, [&](double f) { return r * (0.2 + 0.12 * f); }, r * 0.045, up.clone().multiplyScalar(0.7).addScaledVector(ahead, 0.7), s);
  k.sides([&](int x) {
    const Mat4 w = frameAt(c.at(x * 1.0, -0.42, -0.12), {double(x), 0.12, 0}, up);
    plate(k, "steel", w, [&](double a) { return r * (0.3 - 0.06 * cos(2 * a) - 0.05 * sin(a)); }, r * 0.04, s, {.dome = r * 0.06});
    stud(k, "brass", {inside(w, r)(0, 0.09, 0.16), Vec3(x, 0, 0)}, r * 0.05, s);
  });
  const int n = static_cast<int>(fx::round(30 * clamp(k.detail, 0.6, 1.2)));
  for (int i = 0; i < n; i++) {
    const double f = 0.3 + 0.6 * (double(i) / (n - 1)), h = hash(i * 4.7);
    const Vec3 p = comb(f, 0.08), out = p.clone().sub(c.at(0, 0.1, -0.1)).normalize();
    k.lock(p.clone().add(Vec3((h - 0.5) * r * 0.1, 0, 0)), out.clone().multiplyScalar(0.9).addScaledVector(ahead, -0.75 - 0.4 * f).add(Vec3((h - 0.5) * 0.3, 0, 0)).normalize(), {.len = r * (0.62 + 0.4 * sin(PI * f) + 0.2 * h), .wide = r * 0.13, .thick = 0.4, .droop = 0.42, .skin = s, .points = 6, .sink = "plume", .belly = 0.55});
  }
}
List<WearDef> wardrobe() {
  return {
    {
      .id = "anteater-tailbow", .label = "Bow on the tail", .about = "Silk, as broad as a hand, with a bell in the knot so that it knows where its other end is.", .slot = "tail",
      .channels = {{"silk", {"cloth", "#d2436c"}}, {"edge", {"cloth", "#f6d6c4"}}, {"bell", {"metal", "#e2b74c"}}}, .build = tailbow,
    },
    {
      .id = "anteater-lamp", .label = "Miner's lamp", .about = "A leather cap with a carbide lamp on it, for whoever works in other people's cellars.", .slot = "head",
      .channels = {{"cap", {"leather", "#7a5233"}}, {"trim", {"leather", "#4a2f1e"}}, {"brass", {"metal", "#d9a648"}}, {"light", {"glow", "#fff1b0"}}}, .build = lamp,
    },
    {
      .id = "anteater-waistcoat", .label = "Waistcoat", .about = "Checked, with a pocket for a watch that says when the ants get up, and a belt at the back to let out after them.", .slot = "body",
      .channels = {{"cloth", {"check", "#a8763f"}}, {"lining", {"cloth", "#5e2f38"}}, {"belt", {"cloth", "#7b5230"}}, {"gold", {"metal", "#e0b04c"}}, {"dial", {"plastic", "#fbf5e4"}}}, .build = waistcoat,
    },
    {
      .id = "anteater-spectacles", .label = "Reading spectacles", .about = "For a nose this long they had to be ground for the middle distance. On a cord, or they are gone in a week.", .slot = "face",
      .channels = {{"wire", {"metal", "#c79a3c"}}, {"glass", {"glass", "#d8ecf2"}}, {"cord", {"braid", "#7a2f45"}}}, .build = spectacles,
    },
    {
      .id = "anteater-saddlebags", .label = "Saddle bags", .about = "Two bags, a blanket roll and a pan, for a journey from one hill to the next.", .slot = "back",
      .channels = {{"leather", {"leather", "#8a5a34"}}, {"flap", {"leather", "#6b4226"}}, {"strap", {"leather", "#43291a"}}, {"metal", {"metal", "#cfc3a0"}}, {"roll", {"stripe", "#5f7f86"}}}, .build = saddlebags,
    },
    {
      .id = "anteater-crest", .label = "Knight's crest", .about = "A helmet with a plume. The rest of the armour some of them have already.", .slot = "head",
      .channels = {{"steel", {"metal", "#aab4bd"}}, {"brass", {"metal", "#d0a04a"}}, {"plume", {"hair", "#c93a3a"}}}, .build = crest,
    },
  };
}

SpeciesDef anteater() {
  return {
    .id = "anteater",
    .label = "Anteater",
    .about = "Ants, and how to get at them: a tube at the one end, a flag at the other. In here too: armadillos, the pangolin and the aardvark, who are no relations of it or of one another and all had the same idea, and an armadillo as big as a small car.",
    .group = "savanna",
    .plan = "quadruped",
    .scale = 1.15,
    .sliders = {
      {"legs", {"Legs", 0.75, 1.3}},
      {"long", {"Length", 0.8, 1.25}},
      {"bulk", {"Bulk", 0.7, 1.35}},
      {"neck", {"Neck", 0.7, 1.4}},
      {"head", {"Head", 0.7, 1.5}},
      {"snout", {"Snout", 0.3, 1.35}},
      {"eyes", {"Eyes", 0.7, 1.8}},
      {"ears", {"Ears", 0.5, 1.7}},
      {"claws", {"Claws", 0.4, 1.6}},
      {"tail", {"Tail", 0.6, 1.4}},
      {"brush", {"Flag", 0, 1.6}},
      {"fur", {"Fur", 0, 1.6}},
    },
    .options = {
      {"form", {"Build", {"anteater", "armadillo", "pangolin", "aardvark", "glyptodont"}}},
      {"bands", {"Bands of the shell", {"nine", "six", "three"}}},
      {"claws", {"Claws of the hand", {"three", "two"}}},
      {"pup", {"Pup on its back", {"none", "riding"}}},
    },
    .patterns = {"striped", "vest", "plain", "banded"},
    .colors = {{"coat", "#8d8074"}, {"dark", "#2b2320"}, {"light", "#e6dcc8"}, {"skin", "#c79f8a"}, {"shell", "#b59a78"}, {"seam", "#5f4a39"}, {"nose", "#2c2122"}, {"eyes", "#2a1810"}, {"earIn", "#b58877"}, {"claw", "#cfc09c"}, {"pink", "#d8677c"}, {"earth", "#b0744a"}},
    .breeds = {
      {"giant", {.label = "Giant anteater", .about = "Two metres, of which one is tail and most of the rest is nose. Thirty thousand ants a day."}},
      {"tamandua", {.label = "Tamandua", .about = "The one in the waistcoat. It climbs, holds on with its tail, and is smelt before it is seen.", .size = 0.52, .body = {{"legs", 0.84}, {"long", 0.94}, {"head", 1.14}, {"snout", 0.56}, {"eyes", 1.3}, {"ears", 1.4}, {"brush", 0}, {"fur", 0}, {"tail", 1.05}, {"claws", 0.9}}, .pattern = "vest", .colors = {{"coat", "#dcb878"}, {"dark", "#2a211c"}, {"light", "#f3dfb0"}, {"nose", "#4a3830"}, {"earIn", "#caa07e"}}, .manner = {.tail = -6, .curl = 26}}},
      {"silky", {.label = "Silky anteater", .about = "As big as a squirrel, as soft as a slipper, with two claws like sickles. It lives in blossom.", .size = 0.25, .body = {{"legs", 0.86}, {"long", 0.84}, {"bulk", 1.2}, {"head", 1.3}, {"snout", 0.36}, {"eyes", 1.7}, {"ears", 0.7}, {"brush", 0.05}, {"fur", 0.5}, {"neck", 0.85}, {"tail", 1.05}, {"claws", 1.1}}, .options = {{"claws", "two"}}, .pattern = "plain", .colors = {{"coat", "#d6a656"}, {"dark", "#8a5a2c"}, {"light", "#f6e0a6"}, {"nose", "#d58f82"}, {"earIn", "#d8a284"}, {"claw", "#6b5340"}}, .manner = {.tail = -8, .curl = 34, .tempo = 1.1}, .gaits = patter(AMBLE(), 0.6, 1.1)}},
      {"pup", {.label = "Pup", .about = "Rides on its mother so that its stripe lies on hers. Two noses, one animal, nothing to see here.", .size = 0.4, .body = {{"legs", 0.88}, {"long", 0.86}, {"head", 1.32}, {"snout", 0.6}, {"eyes", 1.6}, {"ears", 1.35}, {"brush", 0.55}, {"fur", 0.6}, {"claws", 0.7}, {"tail", 0.85}, {"bulk", 0.94}}, .colors = {{"coat", "#a39689"}, {"light", "#f0e8d8"}}, .manner = {.tempo = 1.2}}},
      {"armadillo", {.label = "Nine-banded armadillo", .about = "Always has four children, all the same. When it is startled it jumps, which is no help at all on a road.", .size = 0.62, .body = {{"fur", 0}}, .options = {{"form", "armadillo"}}, .pattern = "plain", .manner = {.neck = -4, .head = -6, .tail = -4, .graze = 40, .bend = 50, .low = true, .tempo = 1.15}, .clips = shutter(), .gaits = SCUTTLE()}},
      {"ballroller", {.label = "Three-banded armadillo", .about = "The only one that shuts altogether. In three seconds it is a ball and has nothing more to say.", .size = 0.42, .body = {{"fur", 0}, {"bulk", 1.12}, {"long", 0.84}, {"tail", 0.66}, {"ears", 0.8}, {"head", 1.08}, {"snout", 0.8}}, .options = {{"form", "armadillo"}, {"bands", "three"}}, .pattern = "banded", .colors = {{"shell", "#8d7a52"}, {"seam", "#4a3a26"}, {"light", "#d9c48c"}, {"skin", "#b08a6a"}}, .manner = {.neck = -4, .head = -6, .tail = -2, .graze = 40, .bend = 50, .low = true, .tempo = 1.2}, .clips = shutter(), .gaits = patter(SCUTTLE(), 0.72, 1.1)}},
      {"fairy", {.label = "Fairy armadillo", .about = "No longer than a hand, pink on top and white silk below. It swims through sand and is hardly ever met.", .size = 0.2, .body = {{"fur", 1.6}, {"bulk", 1.05}, {"long", 0.94}, {"legs", 0.8}, {"ears", 0.5}, {"tail", 0.6}, {"snout", 0.62}, {"eyes", 0.8}, {"claws", 1.6}, {"head", 1.05}}, .options = {{"form", "armadillo"}, {"bands", "nine"}}, .pattern = "plain", .colors = {{"coat", "#fbf3e6"}, {"skin", "#f6dfd2"}, {"shell", "#f3a9a4"}, {"seam", "#c9706e"}, {"light", "#ffe1d6"}, {"dark", "#d8c5b2"}, {"claw", "#f7d9c6"}, {"nose", "#e58e90"}}, .manner = {.neck = -4, .head = -6, .tail = -4, .graze = 40, .bend = 50, .low = true, .tempo = 1.3}, .clips = shutter(), .gaits = patter(SCUTTLE(), 0.55, 1.35)}},
      {"pangolin", {.label = "Pangolin", .about = "An artichoke that walks on its hind legs. Lions have tried it, and gone away with a toothache.", .size = 0.72, .body = {{"fur", 0}}, .options = {{"form", "pangolin"}}, .pattern = "plain", .colors = {{"shell", "#9a6f45"}, {"seam", "#4c3322"}, {"light", "#d6ac74"}, {"skin", "#d5b09a"}, {"coat", "#a98a72"}, {"dark", "#4a352a"}, {"earIn", "#c99a88"}, {"claw", "#d9c39a"}}, .manner = {.neck = -2, .head = -10, .tail = 0, .graze = 38, .bend = 50, .low = true, .tempo = 1}, .clips = erect(), .gaits = SCUTTLE()}},
      {"aardvark", {.label = "Aardvark", .about = "The first animal in the dictionary, and it looks as if somebody had drawn it from the descriptions of four others.", .size = 1.05, .body = {{"fur", 0}}, .options = {{"form", "aardvark"}}, .pattern = "plain", .colors = {{"coat", "#a88f7c"}, {"dark", "#54423a"}, {"light", "#dcc6b0"}, {"skin", "#d9ab98"}, {"pink", "#e09a92"}, {"earIn", "#d9a08e"}, {"nose", "#c98880"}, {"claw", "#8f8070"}}, .manner = {.neck = 4, .head = -16, .tail = 0, .graze = 48, .bend = 60}, .clips = SHUT}},
      {"glyptodont", {.label = "Glyptodont", .about = "An armadillo of the ice age, two tons of it, with a roof of a thousand tiles and a club for whoever knocks.", .size = 2.9, .body = {{"fur", 0}}, .options = {{"form", "glyptodont"}}, .pattern = "plain", .colors = {{"shell", "#a8946f"}, {"seam", "#5a4a35"}, {"light", "#d8c69a"}, {"skin", "#8d735c"}, {"coat", "#8d735c"}, {"claw", "#6a5a48"}, {"nose", "#3a2c28"}}, .manner = {.neck = 0, .head = -8, .tail = 5, .tailRun = 9, .graze = 30, .bend = 40, .low = true, .tempo = 0.6}, .clips = domed(), .gaits = {
        {"walk", {.time = 1.7, .stride = 1.15, .down = 0.72, .lift = 0.1, .sway = 0.05, .roll = 3, .bend = 2}},
        {"trot", {.time = 1.05, .stride = 1.5, .down = 0.56, .lift = 0.14, .bob = {.much = 0.03, .times = 2, .at = 0.4}, .bend = 1}},
        {"gallop", {.time = 0.78, .stride = 2, .down = 0.44, .lift = 0.18, .flex = {36, 20}, .bob = {.much = 0.05, .times = 1, .at = 0.88}, .pitch = {.much = 4, .at = 0.14}, .arch = {.much = 5, .at = 0.93}}},
        {"stalk", {.time = 2.4, .stride = 0.9, .down = 0.78, .carry = -0.06}},
      }}},
    },
    .skeleton = skeleton,
    .jawOpen = 9,
    .lidShut = 92,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = {
      {"claw", {"plastic", "claw"}}, {"nose", {"rubber", "nose"}}, {"hole", {"rubber", "#120c0c"}}, {"tongue", {.kind = "skin", .color = "pink", .ink = false}}, {"whisker", {.kind = "plastic", .color = "light", .ink = false}}, {"stud", {"leather", "shell"}},
      {"seam", {"leather", "seam"}}, {"plate", {"leather", "shell"}}, {"plate2", {"leather", "shell"}}, {"earth", {"felt", "earth"}}, {"pup", {"fur", "coat"}}, {"pupDark", {"fur", "dark"}}, {"pupLight", {"fur", "light"}},
    },
    .fine = [](double, double, double z, Kit& k) { return z > k.j("Head")[2] ? 1.8 : 1.0; },
    .manner = {.neck = 0, .head = -8, .tail = 0, .tailRun = 4, .curl = 0, .wag = 4, .wagRate = 0.25, .graze = 48, .bend = 60, .low = false, .tempo = 0.85},
    .gaits = AMBLE(),
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_anteater() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::anteater());
}
}  // namespace fx
