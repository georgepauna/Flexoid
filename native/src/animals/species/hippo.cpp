#include "../../core/prims.h"
#include "../clips/fight.h"
#include "../oddities.h"

namespace fx::animals {

namespace {

using namespace oddities;
using quadruped_clips::lie;

/** The builds there are. */
enum Form { HIPPO, TAPIR, SAIGA };
/** The joints of a build, how big its head is, and where on it the eye and the ear are (from the head's joint, before the head has its size). */
struct Shape { QuadJoints q; double hs; V3 eye; List<V3> ear; };
const Shape& shapeOf(Form form) {
  static const Shape all[] = {
    // A barrel on four short pillars, 0.43 units at the shoulder, its belly a hand's breadth over the ground. One unit is 3.4 m.
    {{
      .body = {0.28, 0}, .loin = {0.285, -0.13}, .hips = {0.27, -0.245}, .chest = {0.275, 0.13},
      .neck = {{0.295, 0.225}, {0.31, 0.285}}, .head = {0.32, 0.345}, .jaw = {0.268, 0.395},
      .tail = {{0.31, -0.375}, {0.27, -0.405}, {0.225, -0.41}, {0.185, -0.41}},
      .fore = {.x = 0.118, .blade = {0.36, 0.17}, .shoulder = {0.225, 0.2}, .elbow = {0.15, 0.15}, .wrist = {0.078, 0.165}, .ball = {0.03, 0.185}},
      .hind = {.x = 0.115, .hip = {0.245, -0.235}, .knee = {0.16, -0.165}, .hock = {0.09, -0.25}, .ball = {0.03, -0.215}},
    }, 1.26, {0.074, 0.088, 0.088}, {{0.058, 0.08, 0.0}, {0.088, 0.122, -0.018}}},
    // Higher behind than before, with a short trunk of a nose: it was here before the horse and has seen no reason to change.
    {{
      .body = {0.42, 0}, .loin = {0.43, -0.12}, .hips = {0.42, -0.225}, .chest = {0.4, 0.115},
      .neck = {{0.425, 0.205}, {0.46, 0.27}}, .head = {0.49, 0.325}, .jaw = {0.455, 0.365},
      .tail = {{0.44, -0.34}, {0.41, -0.372}, {0.38, -0.385}},
      .fore = {.x = 0.08, .blade = {0.47, 0.145}, .shoulder = {0.325, 0.19}, .elbow = {0.245, 0.13}, .wrist = {0.115, 0.145}, .ball = {0.028, 0.17}},
      .hind = {.x = 0.08, .hip = {0.365, -0.22}, .knee = {0.24, -0.16}, .hock = {0.138, -0.258}, .ball = {0.028, -0.232}},
    }, 1.12, {0.0445, 0.031, 0.073}, {{0.04, 0.066, -0.005}, {0.075, 0.142, -0.025}}},
    // On thin legs under a woolly body, and all of it built round a nose.
    {{
      .body = {0.5, 0}, .loin = {0.505, -0.11}, .hips = {0.5, -0.2}, .chest = {0.48, 0.11},
      .neck = {{0.5, 0.195}, {0.55, 0.265}}, .head = {0.6, 0.315}, .jaw = {0.565, 0.35},
      .tail = {{0.52, -0.3}, {0.475, -0.325}, {0.43, -0.33}},
      .fore = {.x = 0.062, .blade = {0.55, 0.135}, .shoulder = {0.41, 0.18}, .elbow = {0.33, 0.12}, .wrist = {0.17, 0.14}, .ball = {0.035, 0.152}},
      .hind = {.x = 0.062, .hip = {0.45, -0.2}, .knee = {0.325, -0.146}, .hock = {0.198, -0.252}, .ball = {0.035, -0.236}},
    }, 1.14, {0.0415, 0.034, 0.062}, {{0.042, 0.058, -0.012}, {0.12, 0.085, -0.04}}},
  };
  return all[form];
}
/** What the flesh, the coat and the parts have to know of one animal; `h` gives places on its head. */
struct Look { Form form; QuadJoints q; double hs; Kit::Local h; V3 eye; double tall; };
const Look& lookOf(const Traits& t) {
  return t.kept.get<Look>([&] {
    const Str* said = t.options.find("form");
    const Form form = !said ? HIPPO : *said == "tapir" ? TAPIR : *said == "saiga" ? SAIGA : HIPPO;
    const Shape& F = shapeOf(form);
    const auto& b = t.body;
    const double hs = F.hs * b["head"] * (1 + 0.14 * t.toon), tall = (b["stalks"] - 1) * 0.03;
    const auto h0 = placed({0, F.q.head[0], F.q.head[1]}, 1);
    QuadJoints from = F.q;
    from.eye = h0(F.eye[0], F.eye[1] + tall, F.eye[2]);
    from.ear = mapped(F.ear, [&](const V3& e) { return h0(e[0], e[1], e[2]); });
    const QuadJoints q = shaped(from, {.legs = b["legs"], .trunk = b["long"], .neck = b["neck"], .tail = b["tail"], .head = hs, .wide = 0.6 + 0.4 * b["bulk"]});
    return Look{form, q, hs, placed({0, q.head[0], q.head[1]}, hs), q.eye.v(), tall};
  });
}

// ---- three heads -----------------------------------------------------------------------------------------------------------------------------------
/** How far along a muzzle is that the slider makes longer. */
struct Reach { double mz; double operator()(double v) const { return v < 0.1 ? v : 0.1 + (v - 0.1) * (1 - 0.6 + 0.6 * mz); } };
Mouth gobOf(const Look& m, double mz = 1) {
  const auto& h = m.h;
  const double hs = m.hs;
  if (m.form == HIPPO) return {.corner = h(0, -0.04, 0.05), .tip = h(0, -0.058, Reach{mz}(0.33)), .open = 9, .gap = 0.007 * hs, .sag = 0.012 * hs};
  if (m.form == TAPIR) return {.corner = h(0, -0.036, 0.076), .tip = h(0, -0.071, 0.15), .open = 7.5, .gap = 0.005 * hs, .sag = -0.002 * hs};
  return {.corner = h(0, -0.036, 0.07), .tip = h(0, -0.067, 0.118), .open = 7.5, .gap = 0.005 * hs};
}
void hippoHead(Kit& k, const Look& m) {
  Flesh& f = k.flesh;
  const auto& h = m.h;
  const double hs = m.hs, tall = m.tall, mz = k.b("muzzle"), W = 0.55 + 0.45 * mz, ck = k.b("cheeks");
  const Sized S{hs};
  const Reach z{mz};
  // a flat skull, a waist before the eyes, and then a muzzle as broad as the neck
  f.tube({.part = "head", .bones = {"Head"}, .keys = {
    {h(0, 0.016, -0.005), S(0.084, 0.066, 0.09)},
    {h(0, 0.016, 0.06), S(0.083, 0.06, 0.075)},
    {h(0, 0.004, 0.125), S(0.074, 0.058, 0.066)},
    {h(0, 0.0, z(0.18)), S(0.083 * W, 0.058, 0.06)},
  }, .k = 0.03 * hs, .e = 2.5, .cap = 0.7});
  f.tube({.part = "muzzle", .bones = {"Head"}, .keys = {
    {h(0, 0.002, z(0.195)), S(0.096 * W, 0.058, 0.058)},
    {h(0, 0.006, z(0.245)), S(0.117 * W, 0.067, 0.066)},
    {h(0, 0.002, z(0.288)), S(0.111 * W, 0.063, 0.068)},
  }, .k = 0.04 * hs, .e = 2.8, .cap = 0.7});
  f.both([&] {
    // the lobes of the lip hang over the jaw; a hill for each nostril, one for each eye
    f.ball({.part = "muzzle", .bone = "Head", .at = h(0.064 * W, -0.026, z(0.296)), .r = S(0.058 * W, 0.054, 0.046), .k = 0.018 * hs});
    f.ball({.part = "muzzle", .bone = "Head", .at = h(0.088 * W, -0.03, z(0.232)), .r = S(0.038 * W, 0.044, 0.058), .k = 0.026 * hs});
    f.ball({.part = "muzzle", .bone = "Head", .at = h(0.071 * W, -0.04, z(0.16)), .r = S(0.026 * W, 0.034, 0.066), .k = 0.026 * hs});
    f.ball({.part = "muzzle", .bone = "Head", .at = h(0.045 * W, 0.058, z(0.272)), .r = S(0.029, 0.022, 0.034), .k = 0.02 * hs, .turn = {12, 18, 0}});
    f.dig({.cut = "nostril", .at = h(0.0485 * W, 0.079, z(0.28)), .r = S(0.0085, 0.013, 0.0215), .k = 0.007 * hs, .turn = {10, 26, 0}});
    if (tall > 0.004) f.tube({.part = "head", .bones = {"Head"}, .keys = {{h(0.056, 0.05, 0.078), 0.032 * hs}, {h(0.064, 0.078 + tall, 0.084), 0.026 * hs}}, .k = 0.02 * hs});
    f.ball({.part = "head", .bone = "Head", .at = h(0.062, 0.079 + tall, 0.08), .r = S(0.027, 0.024, 0.033), .k = 0.018 * hs, .turn = {0, 12, 0}});
    f.dig({.cut = "socket", .at = m.eye, .r = 0.0165 * hs * k.b("eyes"), .k = 0.006 * hs});
    // the muscle that shuts such a mouth
    f.ball({.part = "cheek", .bone = "Head", .at = h(0.058 * ck, -0.022, 0.03), .r = S(0.036 * ck, 0.062, 0.055), .k = 0.026 * hs});
    f.crease({h(0.078, 0.052, 0.05), h(0.084, 0.03, 0.09), h(0.07, 0.018, 0.13)}, 0.009 * hs, 0.004 * hs);
    f.crease({h(0.05 * W, 0.045, z(0.2)), h(0.075 * W, 0.02, z(0.196)), h(0.08 * W, -0.02, z(0.186))}, 0.011 * hs, 0.004 * hs);
  });
  f.crease({h(0, 0.055, z(0.3)), h(0, 0.02, z(0.335)), h(0, -0.05, z(0.335))}, 0.011 * hs, 0.006 * hs);
  f.limb("jaw", 0.024 * hs, [&] {
    f.tube({.part = "jaw", .bones = {"Jaw"}, .keys = {
      {h(0, -0.072, 0.02), S(0.074, 0.054)},
      {h(0, -0.086, 0.11), S(0.07, 0.048)},
      {h(0, -0.092, z(0.2)), S(0.078 * W, 0.046)},
      {h(0, -0.09, z(0.265)), S(0.086 * W, 0.043)},
    }, .k = 0.024 * hs, .e = 2.8, .cap = 0.7});
    f.both([&] { f.ball({.part = "jaw", .bone = "Jaw", .at = h(0.06 * W, -0.098, z(0.258)), .r = S(0.036, 0.044, 0.044), .k = 0.02 * hs}); });
  });
  // (inside: lips that stand up all round a hollow)
  f.dig({.cut = "gape", .k = 0.012 * hs, .keys = {{h(0, -0.054, 0.09), S(0.036, 0.022)}, {h(0, -0.057, z(0.2)), S(0.05 * W, 0.03)}, {h(0, -0.057, z(0.262)), S(0.052 * W, 0.03)}}});
  f.mouth(gobOf(m, mz));
}
void tapirHead(Kit& k, const Look& m) {
  Flesh& f = k.flesh;
  const auto& h = m.h;
  const double hs = m.hs, ck = k.b("cheeks");
  const Sized S{hs};
  const V3 s1 = k.j("Snout1"), s2 = k.j("Snout2");
  const Vec3 d = v3(s2).sub(v3(s1));
  f.tube({.part = "head", .bones = {"Head"}, .keys = {
    {h(0, 0.014, -0.012), S(0.047, 0.056, 0.062)},
    {h(0, 0.014, 0.045), S(0.048, 0.05, 0.054)},
    {h(0, -0.006, 0.1), S(0.037, 0.04, 0.042)},
    {h(0, -0.02, 0.145), S(0.029, 0.031, 0.03)},
  }, .k = 0.026 * hs, .cap = 0.8});
  const Vec3 e = v3(s2).addScaledVector(d, 0.72);
  f.tube({.part = "snout", .bones = {"Head", "Snout1", "Snout2"}, .keys = {
    {h(0, -0.002, 0.12), S(0.031, 0.034)}, {s1, S(0.0285, 0.0285)}, {s2, S(0.0245, 0.0225)}, {{0, e.y, e.z}, S(0.0225, 0.0185)},
  }, .k = 0.02 * hs, .cap = 0.55});
  f.both([&] {
    f.ball({.part = "cheek", .bone = "Head", .at = h(0.026 * ck, -0.018, 0.035), .r = S(0.026 * ck, 0.042, 0.045), .k = 0.02 * hs});
    f.ball({.part = "head", .bone = "Head", .at = h(0.036, 0.032, 0.07), .r = S(0.013, 0.012, 0.024), .k = 0.014 * hs});
    f.dig({.cut = "nostril", .at = {0.0085 * hs, e.y + d.y * 0.12 - 0.004 * hs, e.z + 0.012 * hs}, .r = S(0.005, 0.009, 0.009), .k = 0.004 * hs});
    f.dig({.cut = "socket", .at = m.eye, .r = 0.0098 * hs * k.b("eyes"), .k = 0.005 * hs});
  });
  // the rings of its nose
  for (int i = 0; i < 4; i++) {
    const Vec3 c = v3(s1).lerp(e, 0.05 + 0.24 * i);
    const double r = lerp(0.027, 0.019, i / 3.0) * hs;
    f.crease(filled(7, [&](int j) { const double q = lerp(-100, 100, j / 6.0) * DEG; return V3{sin(q) * r, c.y + cos(q) * r * 0.9, c.z + cos(q) * r * 0.55}; }), 0.004 * hs, 0.0022 * hs * k.b("folds"));
  }
  f.limb("jaw", 0.02 * hs, [&] {
    f.tube({.part = "jaw", .bones = {"Jaw"}, .keys = {{h(0, -0.042, 0.02), S(0.036, 0.034)}, {h(0, -0.058, 0.09), S(0.027, 0.024)}, {h(0, -0.075, 0.138), S(0.0195, 0.0165)}}, .k = 0.02 * hs, .cap = 0.8});
  });
  f.mouth(gobOf(m));
}
void saigaHead(Kit& k, const Look& m) {
  Flesh& f = k.flesh;
  const auto& h = m.h;
  const double hs = m.hs, mz = 0.4 + 0.6 * k.b("muzzle"), ck = k.b("cheeks");
  const Sized S{hs};
  f.tube({.part = "head", .bones = {"Head"}, .keys = {
    {h(0, 0.012, -0.012), S(0.039, 0.044, 0.05)}, {h(0, 0.012, 0.045), S(0.041, 0.041, 0.044)}, {h(0, 0.0, 0.092), S(0.035, 0.042, 0.04)},
  }, .k = 0.024 * hs, .cap = 0.8});
  // the nose: a bellows that warms and sifts the air of the steppe, as big as the rest of the face
  f.tube({.part = "snout", .bones = {"Head", "Snout1"}, .keys = {
    {h(0, 0.0, 0.085), S(0.033, 0.036)},
    {h(0, 0.004 * mz, 0.125), S(0.041 * mz, 0.047 * mz)},
    {h(0, -0.012, 0.16), S(0.044 * mz, 0.05 * mz)},
    {h(0, -0.05, 0.185), S(0.038 * mz, 0.034 * mz)},
    {h(0, -0.07 - 0.008 * mz, 0.188), S(0.034 * mz, 0.024 * mz)},
  }, .k = 0.03 * hs, .cap = 0.6});
  f.both([&] {
    f.ball({.part = "snout", .bone = "Snout1", .at = h(0.017 * mz, -0.076 - 0.008 * mz, 0.197), .r = S(0.02 * mz, 0.0195 * mz, 0.02 * mz), .k = 0.012 * hs});
    f.dig({.cut = "nostril", .at = h(0.0175 * mz, -0.07 - 0.0125 * mz, 0.198 + 0.0165 * mz), .r = S(0.0105 * mz, 0.0135 * mz, 0.012 * mz), .k = 0.005 * hs, .turn = {-20, 0, 0}});
    f.ball({.part = "cheek", .bone = "Head", .at = h(0.022 * ck, -0.018, 0.035), .r = S(0.021 * ck, 0.034, 0.038), .k = 0.018 * hs});
    f.ball({.part = "head", .bone = "Head", .at = h(0.031, 0.031, 0.058), .r = S(0.013, 0.012, 0.022), .k = 0.012 * hs});
    f.dig({.cut = "socket", .at = m.eye, .r = 0.0118 * hs * k.b("eyes"), .k = 0.005 * hs});
    f.crease({h(0.012, 0.04 * mz, 0.118), h(0.04 * mz, 0.012, 0.122), h(0.036 * mz, -0.032, 0.135)}, 0.006 * hs, 0.0026 * hs * k.b("folds"));
    f.crease({h(0.014, 0.036 * mz, 0.15), h(0.044 * mz, 0.004, 0.15), h(0.036 * mz, -0.045, 0.158)}, 0.006 * hs, 0.0024 * hs * k.b("folds"));
  });
  f.crease({h(0, -0.01, 0.212 * (0.7 + 0.3 * mz)), h(0, -0.05, 0.22 * (0.7 + 0.3 * mz)), h(0, -0.1, 0.205)}, 0.006 * hs, 0.004 * hs);
  f.limb("jaw", 0.018 * hs, [&] {
    f.tube({.part = "jaw", .bones = {"Jaw"}, .keys = {{h(0, -0.036, 0.018), S(0.029, 0.028)}, {h(0, -0.055, 0.082), S(0.022, 0.02)}, {h(0, -0.075, 0.12), S(0.017, 0.0145)}}, .k = 0.018 * hs, .cap = 0.8});
  });
  f.mouth(gobOf(m));
}

// ---- three bodies ----------------------------------------------------------------------------------------------------------------------------------
/** What the numbers of a body are: its trunk, its neck (half width, up, down at its two joints and in the head), and its legs. `w` is how heavy it is, `u` how thick its legs are. */
struct Build {
  double cell, join, low;
  V2 feet;
  int toes[2];
  double tail;
  V3 neck[2], head;
  Fn<List<Band>(double w)> bands;
  Fn<List<Ring>(double w, double u)> fore, hind;
};
const Build& buildOf(Form form) {
  static const Build all[] = {
    {
      .cell = 0.0145, .join = 0.05, .low = 0.05, .feet = {0.05, 0.047}, .toes = {4, 4}, .tail = 1, .neck = {{0.148, 0.138, 0.15}, {0.118, 0.108, 0.12}}, .head = {0.08, 0.066, 0.085},
      .bands = [](double w) { return List<Band>{{"Hips", -0.125, 0.06, 0.085, 0.085 * w}, {"Hips", -0.06, 0.125, 0.135, 0.155 * w}, {"Loin", 0, 0.14, 0.175 * w, 0.188 * w}, {"Body", 0, 0.143, 0.19 * w, 0.206 * w}, {"Chest", 0, 0.155, 0.185 * w, 0.19 * w}, {"Chest", 0.095, 0.14, 0.15 * w, 0.15 * w}}; },
      .fore = [](double w, double u) { return List<Ring>{{"Blade", "UpperArm", 0.4, {0.05 * w, 0.085}, -0.012}, {"UpperArm", "Forearm", 0, {0.066 * w, 0.08}, 0, 0, -0.02}, {"Forearm", "Hand", 0, {0.057 * u, 0.062}}, {"Forearm", "Hand", 0.6, {0.049 * u, 0.051}}, {"Hand", "Paw", 0, {0.047 * u, 0.05}}, {"Hand", "Paw", 0.75, {0.05 * u, 0.055}, 0, 0, 0.002}}; },
      .hind = [](double w, double u) { return List<Ring>{{"Thigh", "Shin", 0, {0.06 * w, 0.105}, -0.02, 0.03}, {"Thigh", "Shin", 0.6, {0.07 * w, 0.088}, 0, 0, -0.02}, {"Shin", "Foot", 0, {0.056 * u, 0.064}, 0, 0, -0.018}, {"Shin", "Foot", 0.65, {0.046 * u, 0.05}}, {"Foot", "Toe", 0, {0.044 * u, 0.047}}, {"Foot", "Toe", 0.7, {0.046 * u, 0.05}}}; },
    },
    {
      .cell = 0.0122, .join = 0.04, .low = 0.08, .feet = {0.0335, 0.032}, .toes = {4, 3}, .tail = 0.72, .neck = {{0.088, 0.094, 0.105}, {0.066, 0.078, 0.088}}, .head = {0.046, 0.054, 0.058},
      .bands = [](double w) { return List<Band>{{"Hips", -0.108, 0.005, 0.06, 0.05 * w}, {"Hips", -0.055, 0.084, 0.11, 0.108 * w}, {"Loin", 0, 0.1, 0.133 * w, 0.133 * w}, {"Body", 0, 0.098, 0.145 * w, 0.142 * w}, {"Chest", 0, 0.105, 0.138 * w, 0.126 * w}, {"Chest", 0.082, 0.085, 0.11 * w, 0.092 * w}}; },
      .fore = [](double w, double u) { return List<Ring>{{"Blade", "UpperArm", 0.4, {0.034 * w, 0.062}, -0.01}, {"UpperArm", "Forearm", 0, {0.045 * w, 0.06}, 0, 0, -0.01}, {"Forearm", "Hand", 0, {0.036 * u, 0.043}}, {"Forearm", "Hand", 0.6, {0.0275 * u, 0.031}}, {"Hand", "Paw", 0, {0.027 * u, 0.0295}}, {"Hand", "Paw", 0.75, {0.0275 * u, 0.031}, 0, 0, 0.002}}; },
      .hind = [](double w, double u) { return List<Ring>{{"Thigh", "Shin", 0, {0.046 * w, 0.088}, -0.014, 0.02}, {"Thigh", "Shin", 0.6, {0.048 * w, 0.066}, 0, 0, -0.012}, {"Shin", "Foot", 0, {0.036 * u, 0.045}, 0, 0, -0.01}, {"Shin", "Foot", 0.65, {0.0265 * u, 0.03}}, {"Foot", "Toe", 0, {0.025 * u, 0.0295}}, {"Foot", "Toe", 0.7, {0.0265 * u, 0.03}}}; },
    },
    {
      .cell = 0.0105, .join = 0.034, .low = 0.1, .feet = {0, 0}, .toes = {0, 0}, .tail = 0.55, .neck = {{0.066, 0.07, 0.085}, {0.05, 0.055, 0.066}}, .head = {0.038, 0.042, 0.046},
      .bands = [](double w) { return List<Band>{{"Hips", -0.094, 0.01, 0.055, 0.042 * w}, {"Hips", -0.045, 0.062, 0.098, 0.084 * w}, {"Loin", 0, 0.072, 0.115 * w, 0.103 * w}, {"Body", 0, 0.072, 0.135 * w, 0.113 * w}, {"Chest", 0, 0.078, 0.135 * w, 0.1 * w}, {"Chest", 0.075, 0.062, 0.105 * w, 0.07 * w}}; },
      .fore = [](double w, double u) { return List<Ring>{{"Blade", "UpperArm", 0.4, {0.03 * w, 0.052}, -0.006}, {"UpperArm", "Forearm", 0, {0.036 * w, 0.048}, 0, 0, -0.006}, {"Forearm", "Hand", 0, {0.0245 * u, 0.03}}, {"Forearm", "Hand", 0.6, {0.017 * u, 0.0195}}, {"Hand", "Paw", 0, {0.018 * u, 0.0205}}, {"Hand", "Paw", 0.32, {0.0135 * u, 0.0152}}, {"Hand", "Paw", 0.84, {0.0165 * u, 0.0185}}, {"Hand", "Paw", 1, {0.0125 * u, 0.0145}, 0, -0.027, 0.006}}; },
      .hind = [](double w, double u) { return List<Ring>{{"Thigh", "Shin", 0, {0.038 * w, 0.072}, -0.01, 0.014}, {"Thigh", "Shin", 0.6, {0.036 * w, 0.05}, 0, 0, -0.008}, {"Shin", "Foot", 0, {0.0245 * u, 0.033}, 0, 0, -0.006}, {"Shin", "Foot", 0.65, {0.0165 * u, 0.021}}, {"Foot", "Toe", 0, {0.0162 * u, 0.0215}}, {"Foot", "Toe", 0.35, {0.0135 * u, 0.0156}}, {"Foot", "Toe", 0.85, {0.0165 * u, 0.0185}}, {"Foot", "Toe", 1, {0.0125 * u, 0.0145}, 0, -0.027, 0.006}}; },
    },
  };
  return all[form];
}
/** A round foot with toes in a bow before it. */
void foot(Kit& k, const V3& at, const Str& bone, double r, int toes = 4) {
  Flesh& f = k.flesh;
  const double x = at[0], z = at[2];
  f.tube({.part = "foot", .bones = {bone}, .keys = {{{x, 0.034, z}, {r * 0.95, r}}, {{x, 0.019, z + 0.004}, {r, r * 1.05}}}, .k = 0.016, .side = {1, 0, 0}, .cap = 0.4, .straight = true});
  for (int i = 0; i < toes; i++) {
    const double a = lerp(-58, 58, double(i) / (toes - 1)) * DEG;
    f.ball({.part = "foot", .bone = bone, .at = {x + sin(a) * r * 0.86, 0.0185, z + cos(a) * r * 0.9 + 0.004}, .r = {r * 0.33, 0.0185, r * 0.42}, .k = 0.006, .turn = {0, a / DEG, 0}});
  }
}
/** The nail on each toe. */
void nails(Kit& k, const Str& bone, double r, int toes) {
  k.sides([&](int s, const Str& side) {
    const V3 at = k.j(side + bone);
    const Skin skin = k.on(side + bone);
    for (int i = 0; i < toes; i++) {
      const double a = lerp(-58, 58, double(i) / (toes - 1));
      k.bead("nail", {at[0] + s * sin(a * DEG) * r * 1.2, 0.0145, at[2] + cos(a * DEG) * r * 1.27 + 0.004}, {r * 0.22, 0.0125, r * 0.14}, skin, {.rows = 6, .cols = 10, .turn = {-14, a * s, 0}});
    }
  });
}
Skel skeleton(const Traits& t) {
  const Look& m = lookOf(t);
  const auto& h = m.h;
  Skel s = quadruped(m.q);
  if (m.form == HIPPO) { s.bone("Tongue", "Jaw", h(0, -0.075, 0.17)); return s; }
  s.bone("Tongue", "Jaw", h(0, -0.052, 0.105));
  if (m.form == SAIGA) { s.bone("Snout1", "Head", h(0, 0.004, 0.13)); return s; }
  const V3 a = h(0, -0.014, 0.166);
  const double long_ = 0.3 + 0.7 * t.body["muzzle"];
  s.bone("Snout1", "Head", a).bone("Snout2", "Snout1", {0, a[1] + -0.03 * m.hs * long_, a[2] + 0.032 * m.hs * long_});
  return s;
}
void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const Look& m = lookOf(k.traits);
  const Build& B = buildOf(m.form);
  const auto& h = m.h;
  const double w = k.b("bulk"), hs = m.hs;
  const V3 n1 = k.j("Neck1"), n2 = k.j("Neck2"), body = k.j("Body");
  const bool hide = m.form == HIPPO;
  f.cell = B.cell;
  trunk(k, B.bands(w), {.join = B.join, .low = B.low});
  f.tube({.part = "neck", .bones = {"Chest", "Neck1", "Neck2", "Head"}, .keys = {
    {{0, n1[1] - (hide ? 0.02 : 0.012), n1[2] - (hide ? 0.03 : 0.024)}, {B.neck[0][0] * w, B.neck[0][1], B.neck[0][2]}},
    {{0, n2[1] - (hide ? 0.022 : 0.01), n2[2]}, {B.neck[1][0] * (0.5 + 0.5 * w), B.neck[1][1], B.neck[1][2]}},
    {h(0, 0.008, 0.02), {B.head[0] * hs, B.head[1] * hs, B.head[2] * hs}},
  }, .k = B.join});
  (m.form == HIPPO ? hippoHead : m.form == TAPIR ? tapirHead : saigaHead)(k, m);
  f.both([&] {
    const V3 sh = k.j("LeftUpperArm"), el = k.j("LeftForearm"), wr = k.j("LeftHand"), ba = k.j("LeftPaw"), hp = k.j("LeftThigh"), kn = k.j("LeftShin"), ho = k.j("LeftFoot"), bt = k.j("LeftToe");
    const double u = 0.7 + 0.3 * w, fd = k.b("folds"), g = hide ? 1 : m.form == TAPIR ? 0.72 : 0.6;
    leg(k, "fore", "foreleg", FORE(), B.fore(w, u), {.join = B.join, .k = hide ? 0.018 : 0.011, .more = [&] { if (B.toes[0]) foot(k, ba, "LeftPaw", B.feet[0] * u, B.toes[0]); }});
    leg(k, "hind", "hindleg", HIND(), B.hind(w, u), {.join = B.join * 1.1, .k = hide ? 0.018 : 0.011, .more = [&] { if (B.toes[1]) foot(k, bt, "LeftToe", B.feet[1] * u, B.toes[1]); }});
    // the shoulder and the haunch are drawn in, and the sag of the flank
    f.crease({{sh[0] + 0.03 * g, sh[1] + 0.14 * g, sh[2] - 0.115 * g}, {sh[0] + 0.07 * g, sh[1] + 0.03 * g, sh[2] - 0.12 * g}, {el[0] + 0.05 * g, el[1] + 0.02, el[2] - 0.06 * g}}, 0.017 * g, 0.009 * fd * g);
    f.crease({{hp[0] + 0.03 * g, hp[1] + 0.13 * g, hp[2] + 0.1 * g}, {hp[0] + 0.08 * g, hp[1] + 0.02, hp[2] + 0.13 * g}, {kn[0] + 0.06 * g, kn[1] - 0.005, kn[2] + 0.045 * g}}, 0.018 * g, 0.01 * fd * g);
    if (!hide) return;
    const double by = body[1], bz = body[2];
    f.crease({{0.14 * w, by - 0.12, bz + 0.05}, {0.15 * w, by - 0.135, bz - 0.06}, {0.14 * w, by - 0.125, bz - 0.14}}, 0.02, 0.006 * fd);
    wraps(k, wr[0], wr[1] + 0.02, wr[2], 0.05 * u, 2, 0.02, 0.0042 * fd);
    wraps(k, ho[0], ho[1] + 0.026, ho[2], 0.047 * u, 2, 0.02, 0.0042 * fd);
    // rolls of the neck: over the nape, and under the chin where they are thickest
    int i = 0;
    for (double a : {0.32, 0.6, 0.85}) {
      const Vec3 c = v3(n1).lerp(v3(h(0, 0, 0)), a);
      const double r = lerp(0.15, 0.1, a);
      f.crease(filled(7, [&](int j) { const double q = lerp(12, 176, j / 6.0) * DEG; return V3{sin(q) * r * 1.02 * (0.5 + 0.5 * w), c.y + cos(q) * r * 0.98 - 0.015, c.z - 0.03 + 0.045 * (j / 6.0)}; }), 0.013, (0.007 + 0.002 * i++) * fd);
    }
  });
  const auto& T = k.skel.roles.tail;
  const V3 t0 = k.j(T[0]), t1 = k.j(T[1]), te = k.j(T.back());
  const double s = B.tail;
  List<TubeKey> keys{{{0, t0[1], t0[2] + 0.04 * s}, 0.03 * s}, {t0, {0.024 * s, 0.02 * s}}, {t1, {0.019 * s, 0.0145 * s}}};
  if (T.size() > 2) keys.push_back({k.j(T[2]), {0.017 * s, 0.011 * s}});
  keys.push_back({{0, te[1] - 0.035 * s, te[2]}, {0.014 * s, 0.008 * s}});
  f.limb("tail", 0.02 * s, [&] { f.tube({.part = "tail", .bones = listOf<Str>("Hips", T), .keys = keys, .k = 0.016 * s}); });
  f.finer('y', 0, hide ? 0.06 : 0.045, 1.35);
  f.finer('z', h(0, 0, 0.02)[2], h(0, 0, hide ? 0.36 : 0.25)[2], hide ? 1.55 : 1.9);
}

// ---- three coats -----------------------------------------------------------------------------------------------------------------------------------
void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Look& m = lookOf(t);
  const Form form = m.form;
  const QuadJoints& q = m.q;
  const Str& pat = t.pattern;
  const double hs = m.hs, seed = t.seed, mz = t.body["muzzle"], hx = abs(p.x) / hs, hy = (p.y - q.head[0]) / hs, hz = (p.z - q.head[1]) / hs;
  const bool leg = p.part == "foreleg" || p.part == "hindleg" || p.part == "foot", face = p.part == "head" || p.part == "jaw" || p.part == "cheek" || p.part == "muzzle" || p.part == "snout";
  const bool ear = p.on == "ear" || p.on == "earIn", hide = form == HIPPO, skin = p.on.empty();
  const double eye = hyp(abs(p.x) - m.eye[0], p.y - m.eye[1], p.z - m.eye[2]) / hs, thin = noise(p.x, p.y, p.z, 0.045, 21), back = q.body[0];
  p.set(c["coat"]);
  lips(p, gobOf(m, mz));
  if (p.cut == "gape") { p.set(c["mouth"]).mix(c["gum"], 0.75 * (1 - edge(abs(hy + 0.06), 0.02, 0.012))).tone(0.94 + 0.1 * edge(noise(p.x, p.y, p.z, 0.02, 3), 0.5, 0.3)); return; }
  if (p.cut == "nostril") { p.set(c["dark"]).tone(0.6); return; }
  const double under = p.under(-44 + 26 * (thin - 0.5), 22);
  if (pat == "saddled") {
    // black before and below, and a white blanket over the rest: at night half of it is not there
    const double z = q.fore.shoulder[1] - 0.075 - p.z + 0.03 * (cloud(p.x, p.y, p.z, 0.07, seed) - 0.5) + 0.12 * (p.y - back);
    const double y = p.y - lerp(q.hind.hip[0] - 0.055, back - 0.062, smoothstep(-0.16, 0.06, p.z)) + 0.03 * (cloud(p.x, p.y, p.z, 0.05, seed + 3) - 0.5);
    const double w = edge(z, 0, 0.012) * edge(y, 0, 0.012) * (ear || p.part == "tail" ? 0 : 1);
    p.set(c["dark"]).mix(c["coat"], 0.3 * edge(cloud(p.x, p.y, p.z, 0.09, 4), 0.5, 0.2)).mix(c["light"], w).mix(c["coat"], 0.3 * w * edge(cloud(p.x, p.y, p.z, 0.08, 8), 0.55, 0.14));
  } else if (pat == "melon") {
    p.mix(c["light"], 0.75 * p.under(-52, 30));
    // rows of dashes and rows of dots by turns
    const double v = (p.y - back) / 0.034 + 0.7 * (noise(p.x, p.y, p.z, 0.11, seed) - 0.5), i = floor(v), f = abs(v - i - 0.5);
    const bool dashes = mod(mod(i, 2) + 2, 2) == 0;
    const double u = p.z / (dashes ? 0.105 : 0.036) + hash(i * 3.7 + p.side) * 5, dash = abs(u - floor(u) - 0.5);
    if (p.part == "trunk" || p.part == "neck") p.mix(c["light"], 0.95 * (1 - edge(f / 0.3 + pow(dash / (dashes ? 0.44 : 0.32), 4), 0.85, 0.2)) * (1 - p.under(-46, 12)));
    if (leg || face) p.mix(c["light"], 0.9 * spots(p, face ? 0.03 : 0.034, face ? 0.17 : 0.24, seed + 2, 0.05));
  } else if (pat == "steppe") {
    p.mix(c["light"], 0.9 * under).mix(c["light"], leg ? 0.45 : 0);
    if (p.part == "neck" || p.part == "trunk") p.mix(c["dark"], 0.35 * edge(p.round, 62 + 20 * thin, 14) * (p.round > 0 ? 1 : 0));
  } else {
    if (!face) p.mix(c["dark"], 0.3 * edge(cloud(p.x, p.y, p.z, 0.17, seed + 2), 0.56, 0.09)).mix(c["light"], 0.22 * edge(cloud(p.x, p.y, p.z, 0.13, seed + 9), 0.6, 0.08));
    if (!leg && !ear) p.mix(c["dark"], 0.3 * edge(p.round + 40 * (thin - 0.5), 48, 34));
    // bare and rosy where it folds: under the belly, inside the legs, round the ankles
    p.mix(c["pink"], 0.85 * under * (leg ? 0 : 1));
    if (leg) p.mix(c["pink"], 0.7 * edge(-p.nx * p.side + 0.5 * (thin - 0.5), 0.35, 0.3)).mix(c["pink"], 0.5 * (1 - edge(abs(p.y - (p.part == "hindleg" ? q.hind.hock[0] : q.fore.wrist[0]) - 0.004 + 0.02 * (thin - 0.5)), 0.022, 0.016)));
  }
  if (pat == "mottled") p.mix(c["pink"], 0.72 * patches(p, 0.13, 0.5, seed + 5, 0.03)).mix(c["dark"], 0.5 * spots(p, 0.055, 0.24, seed + 7, 0.06) * (1 - under));
  if (hide && skin) {
    // the face: a ring of pink round the eye, pink lips and chin, pits with a bristle in each
    const double lip = hz < -0.05 ? 0 : edge(-hy + 0.03 * (cloud(p.x, p.y, p.z, 0.05, 6) - 0.5), lerp(0.004, 0.052, smoothstep(0.05, 0.2, hz)), 0.03) * smoothstep(-0.05, 0.03, hz);
    p.mix(c["pink"], 0.88 * lip).mix(c["pink"], face ? 0.8 * (1 - edge(eye, 0.035 + 0.012 * thin, 0.012)) : 0);
    if (face) p.mix(c["dark"], 0.32 * lip * spots(p, 0.026 * hs, 0.16, 4, 0.1));
    if (p.part == "muzzle" || (p.part == "jaw" && hz > 0.16)) p.mix(c["dark"], 0.75 * spots(p, 0.019 * hs, 0.105, 11, 0.07) * edge(hz, 0.2, 0.05));
    const double n = hypot((hx - 0.0485 * (0.55 + 0.45 * mz)) * 1.35, hz - Reach{mz}(0.278)) * (hy > 0.03 ? 1 : 9);
    if (face) p.mix(c["dark"], 0.6 * (1 - edge(abs(n - 0.0235), 0.0018, 0.0025)) + 0.35 * (1 - edge(n, 0.021, 0.008)));
  }
  if (!hide && face) {
    if (form == TAPIR) p.mix(c["light"], pat == "saddled" ? 0 : 0.6 * (1 - edge(hyp(hx - 0.03, hy + 0.028, hz - 0.055), 0.036, 0.03))).mix(c["dark"], p.part == "snout" ? 0.35 : 0);
    else p.mix(c["light"], 0.75 * edge(-hy + 0.02 * thin, 0.028, 0.02)).mix(c["dark"], 0.5 * edge(p.part == "snout" ? 1 : 0, 0.5) * edge(hy + 0.35 * (hz - 0.12), 0.018, 0.02)).mix(c["pink"], 0.55 * (1 - edge(hyp(hx - 0.0185, hy + 0.1, hz - 0.205), 0.03, 0.012)));
    if (skin) p.mix(c["light"], 0.7 * (1 - edge(abs(eye - 0.0185), 0.004, 0.005)) * (pat == "saddled" ? 0 : 1));
  }
  if (p.on == "ear") {
    const V3 &e = q.ear[0], &tip = q.ear[1];
    const double f = hyp(abs(p.x) - e[0], p.y - e[1], p.z - e[2]) / (hyp(tip[0] - e[0], tip[1] - e[1], tip[2] - e[2]) * t.body["ears"]);
    p.mix(hide ? c["pink"] : c["light"], (hide ? 0.5 : form == TAPIR ? 1 : 0.4) * edge(f + 0.1 * thin, 0.78, 0.06));
  }
  if (p.on == "earIn") p.set(c["earIn"]).mix(c["dark"], 0.3 * edge(cloud(p.x, p.y, p.z, 0.03, 3), 0.55, 0.1));
  if (pat == "muddy") {
    const RGB &mud = c["mud"], dark{mud[0] * 0.62, mud[1] * 0.62, mud[2] * 0.62};
    const double wild = (cloud(p.x, 0, p.z, 0.08, seed) - 0.5) * 0.2 + (noise(p.x, p.y * 0.25, p.z, 0.025, seed + 1) - 0.5) * 0.06, low = q.fore.elbow[0], wet = 1 - edge(p.y + wild, low + 0.045, 0.012);
    p.mix(mud, 0.55 * (1 - edge(p.y + wild, low + 0.085, 0.03))).mix(dark, 0.85 * wet).mix(mud, 0.75 * spots(p, 0.05, 0.14, seed + 2) * (1 - wet));
  }
  if (p.part == "foot" && p.y < 0.01) p.mix(c["dark"], 0.7);
  // the pen: a hide has a net of cracks and wrinkles, a coat has strokes
  if (hide && skin) {
    const double pen = 0.75 * (0.4 + 0.6 * t.body["folds"]);
    const Cell g = cells(p.x + (thin - 0.5) * 0.02, p.y * (leg ? 2.2 : 1), p.z, leg ? 0.032 : 0.027, 3, 1);
    const double crack = 1 - edge(g.d2 - g.d, 0.01 + 0.13 * thin * thin, 0.06);
    p.mix(c["dark"], pen * 0.6 * crack * edge(cloud(p.x, p.y, p.z, 0.15, 5), face ? 0.56 : 0.48, 0.08));
    if (leg) p.mix(c["dark"], pen * stripes(p, p.y, 0.021, 0.13 * edge(noise(p.x * 2, p.y, p.z * 2, 0.05, 8), 0.45, 0.2), 0.7, 5, 0.1));
    if (p.part == "trunk" || p.part == "neck") p.mix(c["dark"], pen * 0.8 * stripes(p, p.z + 0.12 * p.y, 0.034, 0.1 * edge(noise(p.x, p.y, p.z, 0.08, 14), 0.5, 0.2), 0.8, 6, 0.08) * (1 - under));
    if (face && eye < 0.062) p.mix(c["dark"], pen * (1 - edge(abs(mod((eye + 0.006 * thin) / 0.0105, 1) - 0.5) * 2, 0.32 * thin, 0.12)) * edge(eye, 0.026, 0.004) * edge(noise(p.x, p.y, p.z, 0.02, 6), 0.46, 0.1));
  } else if (!hide) {
    const double long_ = form == SAIGA ? 1.3 : 1;
    const bool pale = pat == "saddled" && p.c[0] > 0.6;
    p.mix(c["dark"], (pale ? 0.25 : 0.42) * strokes(p, 0.052 * long_, 0.0125, 0.42, 1) * (face ? 0.7 : 1)).mix(c["light"], (pat == "saddled" && !pale ? 0.1 : 0.32) * strokes(p, 0.045 * long_, 0.013, 0.32, 6));
    if (p.part == "snout") p.mix(c["dark"], 0.5 * stripes(p, p.along, 0.0125, 0.16 * edge(noise(p.x, p.y, p.z, 0.03, 12), 0.35, 0.2), 0.4, 9, 0.12));
  }
}

// ---- what is not skin ------------------------------------------------------------------------------------------------------------------------------
/** What is in a hippo's mouth, and the few bristles round it. */
void hippoMouth(Kit& k, const Look& m) {
  const auto& h = m.h;
  const double hs = m.hs, mz = k.b("muzzle"), W = 0.55 + 0.45 * mz, tk = k.b("tusks"), grown = max(0.0, tk - 1), up = min(1.15, tk);
  const Reach z{mz};
  const Skin jaw = k.on("Jaw"), head = k.on("Head");
  // (what it holds in its mouth sticks out of a muzzle this broad on both sides)
  k.anchor("trunkHold", {.bone = "Jaw", .at = h(0, -0.057, z(0.3)), .r = 0.092 * W * hs});
  // inside: two curved tusks below and two shorter ones above, and between them pegs that point ahead
  k.sides([&](int s) {
    const auto tooth = [&](const Skin& skin, const List<V3>& pts, double r) { k.spike("tooth", mapped(pts, [&](const V3& p) { return h(p[0] * s, p[1], p[2]); }), r * hs, skin, {.tip = 0.34, .cols = 10, .steps = 6}); };
    // (longer than the muzzle is deep, they come out past the lip)
    tooth(jaw, {{(0.062 + 0.02 * grown) * W, -0.08, z(0.243)}, {(0.069 + 0.075 * grown) * W, -0.075 + 0.035 * tk, z(0.254)}, {(0.065 + 0.105 * grown) * W, -0.075 + 0.066 * tk, z(0.248)}, {(0.055 + 0.112 * grown) * W, -0.075 + 0.085 * tk, z(0.232)}}, 0.0135 * (0.6 + 0.4 * tk));
    tooth(head, {{0.055 * W, -0.03, z(0.262)}, {0.06 * W, -0.03 - 0.026 * up, z(0.268)}, {0.058 * W, -0.03 - 0.045 * up, z(0.262)}}, 0.0115 * (0.6 + 0.4 * tk));
    tooth(jaw, {{0.017 * W, -0.088, z(0.255)}, {0.018 * W, -0.066, z(0.28)}, {0.019 * W, -0.052, z(0.294)}}, 0.009 * (0.5 + 0.5 * tk));
    tooth(jaw, {{0.037 * W, -0.086, z(0.257)}, {0.04 * W, -0.067, z(0.274)}, {0.042 * W, -0.056, z(0.282)}}, 0.007 * (0.5 + 0.5 * tk));
    tooth(head, {{0.02 * W, -0.032, z(0.28)}, {0.021 * W, -0.057, z(0.287)}}, 0.008 * (0.5 + 0.5 * tk));
    for (int i = 0; i < 4; i++) {
      const double q = z(0.19 - 0.022 * i);
      const Radius r(0.0095 * hs, 0.012 * hs, 0.0105 * hs);
      k.bead("tooth", h(s * 0.046 * W, -0.086, q), r, jaw, {.rows = 5, .cols = 8});
      k.bead("tooth", h(s * 0.046 * W, -0.034, q + 0.01), r, head, {.rows = 5, .cols = 8});
    }
    // a few bristles on the lip, and none elsewhere
    for (int i = 0; i < 9; i++) {
      const auto a = k.flesh.hit(h(0, -0.02, z(0.26)), {s * (0.25 + hash(i * 3.1) * 0.9), -0.35 + 0.75 * hash(i * 1.7), 0.35 + 0.8 * hash(i * 5.3)}, 1);
      if (a) k.spike("bristle", {*a, a->clone().add(Vec3(s * 0.012, 0.004 - 0.012 * hash(i), 0.016).multiplyScalar(hs))}, 0.0011 * hs, head, {.cols = 4, .steps = 2});
    }
  });
  k.bead("tongue", h(0, -0.092, z(0.17)), {0.036 * W * hs, 0.013 * hs, 0.078 * hs}, k.chain({"Jaw", "Tongue"}), {.rows = 8, .cols = 16});
}
void parts(Kit& k) {
  const Look& m = lookOf(k.traits);
  const Form form = m.form;
  const auto& h = m.h;
  const bool hide = form == HIPPO;
  const double hs = m.hs, tk = k.b("tusks");
  const Skin head = k.on("Head");
  if (hide) k.eye({.at = m.eye, .r = 0.0172 * hs * k.b("eyes"), .dir = {1, 0.12, 0.62}, .iris = 0.8, .pupil = 0.5, .lid = 26, .slant = 6});
  else if (form == TAPIR) k.eye({.at = m.eye, .r = 0.0105 * hs * k.b("eyes"), .dir = {1, 0.05, 0.6}, .iris = 0.95, .pupil = 0.55, .lid = 22, .slant = 4});
  else k.eye({.at = m.eye, .r = 0.0128 * hs * k.b("eyes"), .dir = {1, 0.04, 0.45}, .iris = 0.95, .pupil = 0.5, .shape = "bar", .lid = 18});
  const double big = k.b("ears"), wide = hide ? 0.031 : form == TAPIR ? 0.024 : 0.022;
  const Vec3 root = v3(m.q.ear[0]), way = v3(m.q.ear[1]).sub(root);
  const auto along = [&](double f) { return root.clone().addScaledVector(way, f * big).toArray(); };
  k.ear({
    .line = {along(-0.25), along(0.45), along(1)}, .face = {form == SAIGA ? 0.7 : 0.55, 0.1, 1},
    .wide = [=](double v) { return wide * hs * big * pow(sin(PI * (form == SAIGA ? 0.16 + 0.8 * v : 0.2 + 0.77 * v)), 0.5); }, .cup = 0.75, .thick = 0.008 * hs, .rows = 9,
  });
  if (hide) hippoMouth(k, m);
  else {
    k.bead("tongue", h(0, -0.058, 0.1), {0.0105 * hs, 0.0045 * hs, 0.03 * hs}, k.chain({"Jaw", "Tongue"}), {.rows = 6, .cols = 10, .turn = {28, 0, 0}});
    k.teeth(form == SAIGA ? Pts{h(0.004, -0.066, 0.122), h(0.011, -0.063, 0.112)} : Pts{h(0.004, -0.065, 0.142), h(0.012, -0.061, 0.13)}, 3, 0.006 * hs, {0, 1, 0.3}, "Jaw");
  }
  if (form == SAIGA) {
    if (tk > 0.05) k.sides([&](int s) {
      const double t = 0.35 + 0.65 * tk;
      constexpr V3 horn[] = {{0.017, 0.044, 0.018}, {0.024, 0.085, 0.008}, {0.042, 0.14, -0.016}, {0.049, 0.195, -0.036}, {0.041, 0.245, -0.036}, {0.032, 0.272, -0.026}};
      k.spike("horn", mapped(horn, [&](const V3& p) { return h(s * p[0], 0.044 + (p[1] - 0.044) * t, p[2] * t); }), 0.0118 * hs * (0.7 + 0.3 * tk), head, {.tip = 0.24, .rings = 13, .deep = 0.24, .cols = 10, .steps = 52});
    });
    const V3 paw = k.j("LeftPaw"), toe = k.j("LeftToe");
    k.hoof("Paw", {paw[0], 0, paw[2] + 0.007}, {0.0185, 0.0225}, 0.034, true);
    k.hoof("Toe", {toe[0], 0, toe[2] + 0.007}, {0.0175, 0.022}, 0.033, true);
    k.shag([](const ShagAt& p) { return p.part == "neck" && p.round < -20 && p.n.y < 0.2 ? 0.8 : 0; }, {.len = 0.045, .wide = 0.012, .gap = 0.02, .rise = 0.22, .seed = 4});
  } else {
    const Build& B = buildOf(form);
    const double w = 0.7 + 0.3 * k.b("bulk");
    nails(k, "Paw", B.feet[0] * w, B.toes[0]);
    nails(k, "Toe", B.feet[1] * w, B.toes[1]);
  }
  // the brush of the tail, flat as an oar on a hippo; a short stiff mane on a tapir
  const Str& end = k.skel.roles.tail.back();
  const V3 te = k.j(end);
  const double ty = te[1] - (hide ? 0.03 : 0.02);
  if (hide) for (int i = 0; i < 7; i++) k.spike("bristle", {{0, ty + 0.012 * i, te[2] - 0.006}, {0, ty + 0.012 * i - 0.016, te[2] - 0.022}}, 0.0016, k.on(end), {.cols = 4, .steps = 2});
  else if (form == SAIGA) for (int i = 0; i < 5; i++) k.lock({0, ty + 0.018, te[2]}, {0.3 * (hash(i) - 0.5), -1, -0.25 + 0.3 * hash(i * 3)}, {.len = 0.045, .wide = 0.01, .skin = k.on(end)});
  if (form == TAPIR) {
    List<V3> line{h(0, 0.06, 0.05), h(0, 0.075, 0.0)};
    for (const char* neck : {"Neck2", "Neck1"}) { const auto t = k.flesh.hit(k.j(neck), {0, 1, 0}); line.push_back({0, t->y, t->z}); }
    const auto withers = k.flesh.hit(k.j("Chest"), {0, 1, 0}, 2, true);
    line.push_back({0, withers->y, withers->z});
    const Curve c = curve(line);
    constexpr int n = 26;
    for (int i = 0; i <= n; i++) for (const double x : {-0.004, 0.004}) {
      const double f = double(i) / n;
      const Onto a = k.flesh.onto(c(f));
      const double up = 0.034 * pow(sin(PI * (0.1 + 0.85 * f)), 0.6) * (0.85 + 0.3 * hash(i + x * 900));
      k.lock(a.p.clone().add(Vec3(x, -0.006, 0)), a.n.clone().add(Vec3(x * 25, 0, -0.5)), {.len = up, .wide = 0.0085, .thick = 0.5, .skin = k.skinAt(a.p), .sink = "hair"});
    }
  }
  if (hide) remember(k, h(0, -0.045, Reach{k.b("muzzle")}(0.335)));
  else if (form == TAPIR) { const V3 s = k.j("Snout2"); remember(k, {0, s[1] - 0.012 * hs, s[2] + 0.03 * hs}); }
  else remember(k, h(0, -0.085, 0.2));
}

// ---- how they go -----------------------------------------------------------------------------------------------------------------------------------
const Manner WALKER{.neck = -4, .head = 0, .tail = 0, .tailRun = 14, .wag = 6, .wagRate = 0.8, .graze = 46, .bend = 90, .low = false, .tempo = 1.05};
using A = ClipContext;
/** The tapir and the saiga, which have a nose where the hippo has a mouth. */
bool nosed(const A& a) { const Str& form = a.options["form"]; return form == "tapir" || form == "saiga"; }
/** The nose on its own: up, and to its left. */
APose& nose(APose& p, double up, double left = 0) { return p.turn("Snout1", -up * 0.45, left * 0.5).turn("Snout2", -up * 0.65, left * 0.65); }
/** In the water, which is at y = 0, with no more than eyes, ears and nostrils over it (`out` leg lengths higher), its feet rowing `n` times a round: said last, when it is known where the head is. */
void afloat(APose& p, const A& a, double u, double out = 0, double n = 2, double much = 1) {
  p.through = true;
  const Now now(p, a);
  const Vec3 e = now.at("LeftEye"), h = now.at("Head");
  p.y += out - (e.y - 0.34 * e.distanceTo(h)) / a.L;
  for (const LegDef& l : p.skel.legs) {
    const double s = u * n + (l.id == "FL" || l.id == "HR" ? 0 : 0.5);
    const bool fore = l.kind == "fore";
    p.leg(l.id, {.up = p.y + (fore ? 0.18 : 0.2) + 0.1 * much * wave(s + 0.25) + (fore ? 1 : -1) * sin(p.up * DEG) * 1.1, .ahead = p.z + (fore ? 0.06 : -0.08) + 0.24 * much * wave(s), .flat = 0, .curl = 36 + 16 * wave(s), .flex = 36 + 24 * much * wave(s + 0.1)});
  }
}
void lying(APose& p, double u) {
  p.up += 4 + 0.8 * wave(u * 2);
  p.roll += 1.6 * wave(u);
  p.neck({.up = 5}).level(0.95);
}
OwnClips clips() {
  // (its stump of a tail lies out behind when it sits, or it would not know which way to go round)
  const auto sits = [](APose& p) { p.tail({.up = 1.5 * p.up}); };
  return tidied(quadruped_clips::fights({"Bite", "Lunge", "Charge"}).take({
    {"Idle", also("Idle", [](APose& p, double t, double u, const A& a) {
      // (its ears go round like propellers and stop)
      if (!nosed(a)) p.ears({.back = 24 * hold(t, 1.7, 1.75, 2.35, 2.5) * wave(t * 7), .turn = 20 * hold(t, 1.7, 1.75, 2.35, 2.5) * wave(t * 7 + 0.25)});
      nose(p, 9 * wave(u * 2) + 26 * hold(t, 3.3, 3.6, 4, 4.4), 16 * wave(u * 3 + 0.1));
    })},
    {"Eat", also("Eat", [](APose& p, double t, double u) { p.jaw(9 * max(0.0, wave(t * 2 + 0.1))); nose(p, -12 + 20 * wave(t * 2 + 0.3), 14 * wave(u * 2)); })},
    {"SitDown", also("SitDown", sits)},
    {"Sit", also("Sit", sits)},
    {"StandUp", also("StandUp", sits)},
    {"Sniff", also("Sniff", [](APose& p, double t, double u) { nose(p, 8 + 18 * wave(t * 2), 22 * wave(u * 3)); })},
    {"Call", clip("Call", "voice", 2.9, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      if (nosed(a)) {
        // a whistle, thin as a kettle's, from an animal of its weight
        const double k = hold(t, 0.2, 0.6, 1.9, 2.5), w = hold(t, 0.6, 0.7, 1.75, 2);
        p.neck({.up = 18 * k}).head({.up = 16 * k});
        p.up += 3 * k;
        nose(p, 62 * k + 4 * w * wave(t * 9));
        p.jaw(13 * w).ears({.back = 18 * k}).tail({.up = 18 * k}).blink(0.65 * hold(t, 0.5, 0.7, 1.8, 2.1));
        p.spine({.arch = -6 * hold(t, 0.1, 0.5, 0.6, 0.9) + 6 * w});
        return;
      }
      // a bellow first, and then it laughs: ho, ho, ho, ho, each with the whole of its belly
      const double b = hold(t, 0.2, 0.45, 0.95, 1.2), k = hold(t, 0.05, 0.4, 2.3, 2.8);
      double h = 0;
      int i = 0;
      for (const double s : {1.32, 1.62, 1.92, 2.22}) h += hold(t, s, s + 0.08, s + 0.1, s + 0.27) * (1 - 0.14 * i++);
      p.neck({.up = 9 * k}).head({.up = 13 * k + 5 * h});
      p.up += 3 * k;
      p.jaw(30 * b + 2 * b * wave(t * 11) + 21 * h + 3 * hold(t, 1.2, 1.3, 2.3, 2.6));
      p.y += 0.035 * h;
      p.spine({.arch = -6 * hold(t, 0, 0.25, 0.3, 0.5) + 6 * b + 7 * h});
      p.ears({.back = 20 * b + 26 * h}).tail({.up = 14 * k, .left = 24 * h * wave(t * 3)});
      p.blink(0.5 * b + 0.55 * hold(t, 1.25, 1.4, 2.3, 2.6));
      p.turn("Tongue", -9 * b);
    }, {.marks = {{"call", 0.42}}})},
    {"Yawn", clip("Yawn", "voice", 3.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.3, 1.5, 2.1, 2.9), o = hold(t, 0.45, 1.5, 2.15, 2.6), much = nosed(a) ? 0.45 : 1;
      p.neck({.up = 12 * k}).head({.up = 24 * k, .tilt = 7 * k});
      p.up += 3 * k;
      p.jaw(66 * o * much).turn("Tongue", -16 * o);
      nose(p, 50 * o);
      p.ears({.back = 26 * k, .turn = 18 * hold(t, 2.5, 2.55, 2.9, 3) * wave(t * 8)});
      p.blink(hold(t, 0.8, 1.3, 2.2, 2.7)).breathe(0.25 * k, 2.4);
      p.tail({.up = 10 * k});
    })},
    {"GapeWide", clip("Gape as wide as it goes", "fight", 3.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // the head goes up as far as the jaw goes down: between the two a hundred and twenty degrees
      const double k = keys(t, {{0, 0}, {0.5, -0.12}, {1.15, 1.04}, {1.35, 1}, {2.4, 1}, {3, 0.05}, {3.3, 0}}), open = max(0.0, k), shake = hold(t, 1.2, 1.4, 2.2, 2.5);
      p.up += 7 * k;
      p.y -= 0.03 * k;
      p.shift("F", {.out = 0.05 * open, .ahead = 0.06 * k});
      p.neck({.up = 14 * k, .left = 6 * shake * wave(t * 1.25)}).head({.up = 32 * k, .left = 7 * shake * wave(t * 1.25 + 0.06), .tilt = 4 * shake * wave(t * 1.25)});
      p.jaw(80 * open + 1.5 * shake * wave(t * 9)).turn("Tongue", -14 * open);
      p.spine({.arch = -6 * k}).ears({.back = 34 * k}).blink(0.3 * open).tail({.up = 18 * k});
    }, {.marks = {{"bite", 2.95}}})},
    {"Threaten", also("Threaten", [](APose& p, double t, double u, const A& a) {
      if (!nosed(a)) p.jaw(26 + 10 * wave(u * 2)).head({.up = 12 + 5 * wave(u * 2)});
      else nose(p, 30 + 8 * wave(t * 5));
    })},
    {"Attack", also("Attack", [](APose& p, double t, double, const A& a) { if (!nosed(a)) p.jaw(34 * hold(t, 0.12, 0.34, 0.4, 0.46)).head({.up = 20 * hold(t, 0.1, 0.34, 0.4, 0.5)}); })},
    {"Chomp", clip("Chomp", "eat", 3, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // a bale of grass at a time: open, shut, and ground from side to side
      const double bite = hold(t, 0.1, 0.5, 0.55, 0.68), chew = hold(t, 0.75, 0.95, 2.6, 2.95), much = nosed(a) ? 0.5 : 1;
      p.neck({.up = 8 * bite + 2 * chew}).head({.up = 20 * bite - 5 * hold(t, 0.62, 0.7, 0.74, 1) + 3 * chew * wave(t * 2), .tilt = 5 * chew * wave(t * 1)});
      p.jaw((58 * bite + 9 * chew * (0.5 + 0.5 * wave(t * 2))) * much).turn("Jaw", 0, 5 * chew * wave(t * 1));
      nose(p, 40 * bite + 10 * chew * wave(t * 2));
      p.y += -0.03 * hold(t, 0.6, 0.7, 0.74, 1);
      p.ears({.back = 12 * chew * max(0.0, wave(t * 2))}).breathe(u, 0.7).blink(blinks(t, 0.7, 2.1) + 0.3 * chew);
      p.tail({.left = 9 * wave(u * 3)});
    }, {.marks = {{"bite", 0.66}}})},
    {"Charge", clip("Charge with its mouth open", "fight", "gallop", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 1);
      stride(p, a.gaits["gallop"], u);
      p.level(0.8).neck({.up = 4}).head({.up = 20 + 3 * wave(u)});
      p.jaw((46 + 5 * wave(u + 0.2)) * (nosed(a) ? 0.4 : 1)).turn("Tongue", -8);
      p.ears({.back = 36}).tail({.up = 16, .at = u, .dip = 9});
    })},
    {"Tiptoe", clip("Tiptoe", "tricks", 3.2, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      // nothing on earth is lighter on its feet, if you ask it: one diagonal carries it, the other is held out
      const double s = wave(u), L = pow(max(0.0, s), 0.7), R = pow(max(0.0, -s), 0.7);
      const auto out = [&](std::string_view id, double k, double g) { p.leg(id, {.out = 0.05 * k, .up = 0.3 * k, .ahead = g * 0.42 * k, .flat = 1 - k, .tip = 46 * (1 - k), .curl = -36 * k * g, .flex = 0}); };
      p.y += 0.07 + 0.025 * wave(u * 2 - 0.25);
      out("FL", L, 1), out("HR", L, -1), out("FR", R, 1), out("HL", R, -1);
      p.x += 0.03 * (R - L);
      p.up += 3;
      p.spine({.arch = -5, .left = 5 * s});
      p.neck({.up = 12, .left = 9 * s}).head({.up = 8, .left = 8 * s, .tilt = 7 * s});
      p.tail({.up = 48, .wave = 10, .at = u * 2}).ears({.back = -8 + 6 * wave(u * 2)}).blink(0.55).jaw(4);
      nose(p, 34);
    })},
    {"Wallow", clip("Wallow", "rest", 4.4, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      lie(p, 1);
      const double s = wave(u);
      p.roll += 24 * pow(clamp(0.2 / a.L, 0.3, 1), 1.6) * s;
      p.x -= 0.16 * s;
      p.left += 6 * wave(u + 0.2);
      for (const Str id : {"FL", "HL", "FR", "HR"}) {
        const double up = max(0.0, id[1] == 'L' ? s : -s);
        const List<double> joints = id[0] == 'F' ? List<double>{62, 24 + 16 * wave(u * 7), -18, -20} : List<double>{10, -30 + 14 * wave(u * 7), 30, -10};
        p.leg(id, {.splay = 20, .free = 0.85 * up, .joints = joints});
      }
      p.neck({.up = 7 * wave(u * 2), .left = 16 * wave(u + 0.12)}).head({.up = 6, .left = 10 * wave(u + 0.18), .tilt = -20 * s});
      p.jaw(13 + 9 * wave(u * 2 + 0.3)).ears({.back = 14, .out = 18 * abs(s)}).blink(0.5 + 0.4 * wave(u * 2)).tail({.left = 26 * wave(u * 9)});
      nose(p, 24 * wave(u * 2));
    })},
    {"Swim", clip("Swim", "water", 1.1, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      lying(p, 0);
      p.neck({.up = 2 + 2 * wave(u * 2)}).ears({.back = 14}).tail({.up = 8, .wave = 8, .at = u});
      nose(p, 46);
      afloat(p, a, u, 0.1 + 0.03 * wave(u * 2), 1, 1.3);
    }, {.speed = 0.9})},
    {"Float", clip("Float, eyes above the water", "water", 7, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      lying(p, u);
      p.neck({.left = 8 * wave(u)}).head({.left = 6 * wave(u + 0.03)});
      const double w = hold(t, 2.2, 2.25, 2.9, 3.05) + hold(t, 5.3, 5.35, 5.7, 5.85);
      p.ears({.back = 26 * w * wave(t * 7), .turn = 22 * w * wave(t * 7 + 0.25)}).look(14 * wave(u * 2)).blink(blinks(t, 1.1, 3.5, 6.1)).tail({.up = -20, .wave = 8, .at = u});
      nose(p, 52 + 6 * wave(u * 3));
      afloat(p, a, u, 0.02 * wave(u * 2), 3, 0.5);
    })},
    {"Submerge", clip("Submerge", "water", 2, false, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      lying(p, u * 0.5);
      const double d = ramp(t, 0.45, 1.9);
      p.ears({.back = 58 * hold(t, 0.1, 0.35, 3, 4), .turn = -20 * ramp(t, 0.1, 0.35)}).neck({.up = -8 * hold(t, 0.4, 0.8, 1.2, 1.9)}).head({.up = 5 * hold(t, 0, 0.3, 0.4, 0.8) - 6 * hold(t, 0.6, 1, 1.2, 1.9)});
      p.blink(hold(t, 0.4, 0.6, 0.8, 1.1)).tail({.up = -20});
      nose(p, 52 * (1 - d));
      afloat(p, a, u, 0.05 * hold(t, 0, 0.3, 0.4, 0.8) - 1.9 * d, 2, 0.5 + 0.5 * d);
    }, {.marks = {{"under", 0.9}}})},
    {"Surface", clip("Come up and blow", "water", 2.2, false, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      lying(p, u * 0.5);
      const double d = 1 - ramp(t, 0, 1.05), puff = hold(t, 0.98, 1.04, 1.16, 1.4), w = hold(t, 1.25, 1.3, 1.8, 2);
      p.neck({.up = 6 * puff}).head({.up = 12 * puff}).ears({.back = 58 * (1 - ramp(t, 1.1, 1.25)) + 26 * w * wave(t * 7), .turn = 26 * w * wave(t * 7 + 0.25)});
      p.jaw(9 * puff).blink(1 - ramp(t, 1, 1.2)).tail({.up = -20});
      nose(p, 52 + 20 * puff);
      afloat(p, a, u, 0.16 * hold(t, 0.9, 1.1, 1.15, 1.7) - 1.9 * d, 2, 1 - 0.5 * ramp(t, 1, 2));
    }, {.into = "Float", .marks = {{"blow", 1}}})},
    {"WalkUnderWater", clip("Walk on the bed of the river", "move", "wade", true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      stride(p, a.gaits["wade"], u);
      p.level(0.7).neck({.left = 4 * wave(u)}).ears({.back = 56}).tail({.up = 14, .wave = 9, .at = u}).blink(0.2);
      nose(p, -10);
    })},
    {"Splash", clip("Up, and down on its belly", "water", 2.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // out of the water to the shoulders, a moment of hope, and the river leaves its bed
      const double g = keys(t, {{0, 0}, {0.5, -0.62}, {0.74, 0.3}, {1.0, 0.86}, {1.12, 0.84}, {1.42, -0.1}, {1.56, -0.62}, {1.95, 0.16}, {2.25, -0.05}, {2.6, 0}});
      p.up += 4 + keys(t, {{0, 0}, {0.5, 4}, {0.95, 34}, {1.15, 22}, {1.45, -2}, {1.7, 0}});
      p.neck({.up = 5 + 8 * hold(t, 0.6, 0.9, 1, 1.4)}).level(0.8).head({.up = 10 * hold(t, 1.4, 1.55, 1.7, 2.1)});
      p.spine({.arch = -9 * hold(t, 0.6, 0.95, 1.1, 1.5)}).jaw(26 * hold(t, 0.8, 1, 1.35, 1.5)).ears({.back = 34 * hold(t, 0.3, 0.6, 1.6, 2), .turn = 24 * hold(t, 2, 2.05, 2.4, 2.55) * wave(t * 7)});
      p.blink(hold(t, 1.3, 1.45, 1.8, 2.05)).tail({.up = 30 * hold(t, 0.6, 0.9, 1.2, 1.6)});
      nose(p, 52);
      afloat(p, a, t / 2.6, g, 2, 0.6);
      p.shift("F", {.out = 0.2 * hold(t, 0.8, 1, 1.3, 1.6), .ahead = 0.16 * hold(t, 0.8, 1, 1.3, 1.6)});
    }, {.into = "Float", .marks = {{"leap", 0.72}, {"splash", 1.44}}})},
  }));
}
/** What those with a nose do in place of what those with a mouth do. */
OwnClips noses() {
  return {
    {"GapeWide", std::nullopt},
    {"Charge", std::nullopt},
    {"Wallow", std::nullopt},
    {"CurlNose", neat("CurlNose", clip("Curl its nose up", "feel", 3.2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.3, 0.9, 2.2, 2.9);
      p.neck({.up = 20 * k, .left = 9 * k * wave(t * 0.6)}).head({.up = 24 * k, .tilt = 5 * k * wave(t * 0.9)});
      p.up += 2 * k;
      nose(p, 128 * k + 7 * k * wave(t * 4));
      p.jaw(15 * hold(t, 0.6, 1, 2.1, 2.6)).blink(0.7 * k).ears({.back = 22 * k, .out = 10 * k}).breathe(t * 0.6, 1);
    }))},
    {"NoseAbout", clip("Look about with its nose", "tricks", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.neck({.up = 7 + 4 * wave(u * 2), .left = 13 * wave(u)}).head({.up = 6 * wave(u * 2 + 0.2), .left = 9 * wave(u + 0.08)});
      nose(p, 36 + 34 * wave(u * 3 + 0.1), 46 * wave(u * 2));
      p.jaw(3 + 3 * wave(t * 2)).ears({.turn = 20 * wave(u)}).breathe(t, 0.6).blink(blinks(t, 0.9, 2.8)).tail({.left = 9 * wave(u * 3)});
    })},
  };
}
/** And what is left of that where there is no river. */
OwnClips dry() {
  OwnClips all = noses();
  for (const char* wet : {"Float", "Submerge", "Surface", "WalkUnderWater", "Splash", "SitDown", "Sit", "StandUp"}) all.emplace_back(wet, std::nullopt);
  return all;
}

// ---- what they wear --------------------------------------------------------------------------------------------------------------------------------
/** The outline of `n` petals, round 1. */
auto petals(double n, double deep) { return [=](double a) { return 1 - deep + deep * pow(abs(cos((a * n) / 2)), 0.6); }; }
/** A blossom in a frame (+Y out of it): petals, and a heart. */
void blossom(Kit& k, std::string_view channel, std::string_view heart, const Mat4& m, double r, const Skin& skin, int n = 5) {
  const auto round = petals(n, 0.42);
  plate(k, channel, m, [&](double a) { return r * round(a); }, r * 0.08, skin, {.dome = r * -0.25, .cols = n * 6});
  k.bead(heart, Vec3(0, r * 0.1, 0).applyMatrix4(m), r * 0.3, skin, {.rows = 5, .cols = 9});
}
/** The same place so far along the frame's own axes. */
Mat4 moved(const Mat4& m, double x, double y, double z) { return m.clone().multiply(Mat4().makeTranslation(x, y, z)); }

void tutu(Kit& k) {
  const V3 b = k.j("Body"), l = k.j("Loin"), c{0, (b[1] + l[1]) / 2 - 0.02, lerp(b[2], l[2], 0.55)};
  const double R = k.need("girth").r;
  for (const int j : {0, 1, 2}) {
    const auto ring = k.ring({c[0], c[1], c[2] + (j - 1) * R * 0.07}, {0, 0, 1}, 40, 0.003);
    const double len = R * (0.66 - 0.13 * j);
    frill(k, j == 1 ? "under" : "tulle", ring, [&](const RingPoint& q) {
      const double e = q.n.y < 0 ? min(len, max(R * 0.08, (q.p.y - 0.022) / max(0.2, -q.n.y))) : len;
      return q.n.clone().multiplyScalar(e).add(Vec3(0, 0, (1 - j) * -0.16 * e));
    }, {0, 0, 1}, 24, R * 0.075, 0.003, k.trunkAt);
  }
  const auto band = k.strap("satin", c, {0, 0, 1}, {.wide = R * 0.24, .thick = R * 0.05});
  const RingPoint& top = band[0];
  bow(k, "satin", frameAt(top.p, top.n, {1, 0, 0}).multiply(rot(0, 90)), R * 0.36, k.trunkAt(top.p));
}
void slippers(Kit& k) {
  const Form form = lookOf(k.traits).form;
  const double r = (form == HIPPO ? 0.064 : form == TAPIR ? 0.043 : 0.026) * (0.7 + 0.3 * k.b("bulk")), h = max(0.042, form == SAIGA ? 0.036 : 0);
  k.sides([&](int s, const Str& side) {
    for (const auto& [foot, up] : {std::pair("Paw", "Hand"), std::pair("Toe", "Foot")}) {
      const Vec3 f = v3(k.j(side + foot)), a = v3(k.j(side + up));
      const Skin skin = k.on(side + foot);
      const Mat4 m = Mat4().makeTranslation(f.x, 0, f.z + r * 0.08);
      const auto last = [](Vec3& p) { p.z *= 1.06; if (p.z < 0) p.z *= 0.9; };
      turned(k, "satin", m, {{r * 1.02, 0.004}, {r * 1.1, h * 0.35}, {r * 1.02, h * 0.72}, {r * 0.84, h}, {r * 0.8, h * 0.98}}, skin, 20, last);
      turned(k, "sole", m, {{0.001, 0.0005}, {r * 1.05, 0.0005}, {r * 1.08, 0.006}, {r * 1.0, 0.009}}, skin, 20, last);
      // two rounds of ribbon that cross before and behind
      const Vec3 mid = f.clone().lerp(a, 0.72);
      const Skin soft = k.skinAt(mid);
      for (const int t : {1, -1}) {
        const auto pts = filled(18, [&](int i) {
          const double g = (i / 18.0) * TAU;
          const Vec3 d(cos(g), 0, sin(g));
          const auto e = k.flesh.hit(mid, d, r * 1.6);
          const double far = min(r * 1.12, e ? e->distanceTo(mid) : r);
          return mid.clone().addScaledVector(d, far + r * 0.03).add(Vec3(0, t * d.z * r * 0.34, 0));
        });
        sweep(k.sink("ribbon"), pts, Girth(r * 0.05, r * 0.13), soft, {.closed = true, .cols = 6});
      }
      const V3 out{s * 0.45, 0, 1};
      if (const auto q = k.flesh.hit(mid, out, 0.3)) bow(k, "ribbon", frameAt(*q, out, {0, -1, 0}), r * 0.42, soft);
    }
  });
}
void showercap(Kit& k) {
  const Crown c = crown(k, -14);
  const double big = max(0.0, k.b("ears") - 1), H = 1.2 + 0.4 * big, wide = 1.5 + 0.35 * big;
  const auto P = [&](double a, double v, double lift = 0) {
    const double f = sin(v * PI * 0.5), y = cos(v * PI * 0.5), pl = 1 + 0.035 * sin(a * 16) * pow(v, 2) - 0.12 * pow(v, 9), R = f * pl * (1 + lift);
    return c.at(cos(a) * R * wide, -0.3 + y * H * (1 + lift) + 0.03 * sin(a * 5 + 1), -0.62 + sin(a) * R * (sin(a) > 0 ? 0.78 : 1.0));
  };
  sheet(k.sink("cap"), 9, 64, [&](double u, double v, Vec3& o) { o = P(u * TAU, max(0.01, v)); }, [&] { return c.skin; }, [&](const Vec3& p) { return p.clone().sub(c.at(0, -0.4, -0.62)); }, true);
  const auto rim = filled(32, [&](int i) { const Vec3 p = P((i / 32.0) * TAU, 1); return RingPoint{p, p.clone().sub(c.at(0, -0.3, -0.62)).normalize()}; });
  const Vec3 up = UP.clone().transformDirection(c.m);
  frill(k, "cap", rim, [&](const RingPoint& q) { return q.n.clone().multiplyScalar(c.r * 0.2).addScaledVector(up, -c.r * 0.12); }, up, 20, c.r * 0.05, c.r * 0.02, [&] { return c.skin; });
  sweep(k.sink("band"), mapped(rim, [](const RingPoint& q) { return q.p; }), c.r * 0.055, c.skin, {.closed = true, .cols = 6});
  for (int i = 0; i < 26; i++) {
    const double v = acos(1 - ((i + 0.5) / 26) * 0.92) / (PI / 2), a = i * 2.39996;
    const Vec3 p = P(a, v, 0.008), q = P(a, v, 0.1).sub(p).normalize();
    k.bead("dot", p, {c.r * 0.075, c.r * 0.075, c.r * 0.014}, c.skin, {.rows = 4, .cols = 10, .turn = {-asin(clamp(q.y, -1, 1)) / DEG, atan2(q.x, q.z) / DEG, 0}});
  }
}
void duck(Kit& k) {
  const Crown c = crown(k);
  const double r = c.r * 0.62;
  const Mat4 m = moved(c.m, 0, 0.28, -0.1);
  const Inside P = inside(m, r / c.r);
  const auto M = [&](double x, double y, double z) { return moved(m, (x * r) / c.r, (y * r) / c.r, (z * r) / c.r).scale(Vec3(1 / c.r, 1 / c.r, 1 / c.r)); };
  pad(k, "rubber", M(0, 0, 0), {r * 0.72, r * 0.56, r * 0.98}, c.skin, 0.12, [](Vec3& p) { if (p.z < 0) p.y += 0.55 * p.z * p.z; p.y = max(p.y, -0.72); });
  k.bead("rubber", P(0, 0.86, 0.5), r * 0.5, c.skin, {.rows = 10, .cols = 16});
  for (const int s : {1, -1}) {
    plate(k, "rubber", M(s * 0.66, 0.12, -0.12).multiply(rot(0, 0, -78 * s)).multiply(rot(0, 20 * s)), [&](double a) { return r * (0.42 + 0.2 * max(0.0, -sin(a))); }, r * 0.09, c.skin, {.dome = r * 0.12});
    k.bead("eye", P(s * 0.27, 1.0, 0.9), r * 0.085, c.skin, {.rows = 5, .cols = 8});
  }
  pad(k, "bill", M(0, 0.78, 1.02), {r * 0.26, r * 0.07, r * 0.24}, c.skin, 0.2, [](Vec3& p) { p.y += 0.4 * p.z * p.z; });
  pad(k, "bill", M(0, 0.7, 0.98), {r * 0.2, r * 0.05, r * 0.18}, c.skin, 0.2);
}
void flowercrown(Kit& k) {
  const Crown c = crown(k, -8);
  constexpr int n = 9;
  const auto all = filled(n, [&](int i) {
    const double a = (double(i) / n) * TAU;
    Onto q = k.flesh.onto(c.at(cos(a) * 0.95, 0.12, -0.4 + sin(a) * 0.86));
    q.p.addScaledVector(q.n, c.r * 0.07);
    q.n.lerp(UP, 0.3).normalize();
    return q;
  });
  for (const double d : {0.0, 0.5}) sweep(k.sink("reed"), filled(n * 4, [&](int i) {
    const double f = i / 4.0, t = f - floor(f), w = TAU * (f * 1 + d);
    const int j = i / 4;
    return all[j].p.clone().lerp(all[(j + 1) % n].p, t).add(Vec3(0, sin(w) * c.r * 0.04, cos(w) * c.r * 0.04));
  }), c.r * 0.045, c.skin, {.closed = true, .cols = 5});
  for (int i = 0; i < n; i++) {
    const Onto& q = all[i];
    const Mat4 m = frameAt(q.p.clone().addScaledVector(q.n, c.r * 0.06), q.n, {0.3, 0, 1});
    const double s = 0.85 + 0.3 * hash(i * 7);
    if (i % 3 == 0) {
      const auto lily = petals(8, 0.4);
      for (const auto& [wide, up] : {V2{0.52, 0}, V2{0.4, 0.09}, V2{0.26, 0.17}}) {
        const double w = wide;
        plate(k, "lily", moved(m, 0, up * c.r, 0).multiply(rot(0, w * 200)), [&](double a) { return c.r * w * s * lily(a); }, c.r * 0.02, c.skin, {.dome = c.r * -0.14, .cols = 48});
      }
      k.bead("heart", q.p.clone().addScaledVector(q.n, c.r * 0.22), c.r * 0.08, c.skin);
    } else if (i % 3 == 1) blossom(k, "marigold", "heart", m, c.r * 0.34 * s, c.skin);
    for (const int t : {1, -1}) {
      const Vec3 d = Vec3(1, 0, 0).transformDirection(m).multiplyScalar(t).add(Vec3(0, -0.2, 0)).normalize();
      k.lock(q.p, d, {.len = c.r * 0.4, .wide = c.r * 0.11, .thick = 0.16, .flat = Vec3().crossVectors(q.n, d), .skin = c.skin, .sink = "leaf", .belly = 0.45});
    }
  }
}
void strawhat(Kit& k) {
  const Crown c = crown(k, -6);
  const double up = 0.2 * max(0.0, k.b("stalks") - 0.6) * (lookOf(k.traits).form == HIPPO ? 1 : 0.4);
  const Mat4 m = moved(c.m, 0, 0.1 + up, -0.12);
  const Inside P = inside(m);
  const auto bite = [](double a) { return 1 - 0.16 * max(0.0, 1 - pow((a - 0.7) / 0.16, 2)) - 0.12 * max(0.0, 1 - pow((a - 0.98) / 0.13, 2)); };
  turned(k, "straw", m, {{0.78, 0.02}, {0.8, -0.03}, {1.2, -0.05}, {1.6, -0.1}, {1.63, -0.07}, {1.6, -0.04}, {1.2, 0.0}, {0.8, 0.04}, {0.76, 0.3}, {0.7, 0.56}, {0.55, 0.7}, {0.3, 0.74}, {0.001, 0.75}}, c.skin, 40, [&](Vec3& p, double a) {
    const double f = hypot(p.x, p.z);
    if (f <= 0.8) return;
    const double b = 1 + ((f - 0.8) / 0.75) * (bite(mod(mod(a, TAU) + TAU, TAU)) - 1);
    p.x *= b;
    p.z *= b;
    p.y += 0.06 * sin(a * 3 + 0.5) * (f - 0.8) + (p.x * p.x - p.z * p.z) * 0.05;
  });
  turned(k, "band", m, {{0.79, 0.05}, {0.83, 0.06}, {0.8, 0.24}, {0.76, 0.25}}, c.skin, 28);
  hoop(k, "straw", m, 0.79, 0.02 * c.r, c.skin);
  blossom(k, "poppy", "heart", frameAt(P(0.62, 0.24, 0.56), Vec3(0.7, 0.35, 0.6).transformDirection(m)), c.r * 0.26, c.skin, 4);
  for (const int s : {-1, 0, 1}) k.cord("straw", {P(0.6, 0.18, 0.56), P(0.75 + 0.1 * s, 0.42, 0.5 + 0.1 * s), P(0.9 + 0.12 * s, 0.7 - 0.06 * s * s, 0.42 + 0.2 * s)}, c.r * 0.018, c.skin);
}
void lifebelt(Kit& k) {
  const V3 b = k.j("Body"), l = k.j("Loin");
  const double R = k.need("girth").r, w = min(R * 0.2, 0.04);
  const auto ring = k.ring({0, (b[1] + l[1]) / 2 - 0.02, lerp(b[2], l[2], 0.35)}, {0, 0.12, 1}, 64, w * 0.82);
  const int n = static_cast<int>(ring.size());
  const auto skins = mapped(ring, [&](const RingPoint& q) { return k.trunkAt(q.p); });
  // (each place of it goes with the point of the ring that is nearest)
  const auto near = [&](const Vec3& p) {
    int m = 0;
    double d = INF;
    for (int i = 0; i < n; i++) { const double e = ring[i].p.distanceToSquared(p); if (e < d) d = e, m = i; }
    return skins[m];
  };
  for (int s = 0; s < 8; s++) sweep(k.sink(s % 2 ? "white" : "red"), filled(n / 8 + 1, [&](int i) { return ring[(s * (n / 8) + i + 4) % n].p; }), w, near, {.cols = 12, .caps = true});
  const auto out = mapped(ring, [&](const RingPoint& q, int i) { return q.p.clone().addScaledVector(q.n, w * (1.06 + 0.5 * pow(sin(((i + 4) / 16.0) * PI), 2))); });
  sweep(k.sink("rope"), out, w * 0.14, near, {.closed = true, .cols = 6});
  for (int i = 0; i < 4; i++) {
    const RingPoint& q = ring[(i * 16 + 12) % n];
    sweep(k.sink("rope"), filled(12, [&](int j) { const double a = (j / 12.0) * TAU; return q.p.clone().addScaledVector(q.n, cos(a) * w * 1.08).addScaledVector(AHEAD, sin(a) * w * 1.08); }), w * 0.16, near, {.closed = true, .cols = 6});
  }
}
void snorkel(Kit& k) {
  const Look& m = lookOf(k.traits);
  const Form form = m.form;
  const V3& eye = m.eye;
  const double hs = m.hs, er = (form == HIPPO ? 0.0172 : form == TAPIR ? 0.0105 : 0.0128) * hs * k.b("eyes") * (1 + 0.12 * k.traits.toon), r = er * 1.55;
  const Skin skin = k.on("Head");
  const Vec3 dir = Vec3(1, 0.16, 0.5).normalize();
  Vec3 left, right;
  k.sides([&](int s) {
    const Vec3 e(eye[0] * s, eye[1], eye[2]), n(dir.x * s, dir.y, dir.z);
    const Mat4 f = frameAt(e.clone().addScaledVector(n, er * 0.1), n, UP);
    turned(k, "rubber", f, {{r * 1.12, -er * 0.5}, {r * 1.16, er * 0.3}, {r * 1.02, er * 1.02}, {r * 0.9, er * 1.02}, {r * 0.9, er * 0.4}, {r * 0.95, -er * 0.4}}, skin, 22);
    hoop(k, "frame", moved(f, 0, er * 1.08, 0), r * 0.98, r * 0.13, skin, 1, 24);
    turned(k, "glass", f, {{r * 0.92, er * 1.04}, {r * 0.5, er * 1.14}, {0.001, er * 1.18}}, skin, 20);
    (s > 0 ? left : right) = e.clone().addScaledVector(n, er * 0.45);
  });
  // the strap: over the brow from cup to cup, and round behind the ears
  const Vec3 nape = *k.flesh.hit(m.h(0, 0, form == HIPPO ? -0.055 : -0.035), {0, 1, 0});
  List<Vec3> over;
  for (const double x : {0.75, 0.4, 0.0, -0.4, -0.75}) if (auto q = k.flesh.hit({x * eye[0], eye[1] - 0.04 * hs, eye[2] + 0.012 * hs}, {0, 1, 0.25})) over.push_back(q->addScaledVector(UP, er * 0.15));
  k.cord("rubber", over, Girth(er * 0.34, er * 0.16), skin);
  const auto behind = [&](int s) { Onto q = k.flesh.onto({eye[0] * 1.02 * s, eye[1] + -0.02 * hs, eye[2] + -0.06 * hs}); return q.p.addScaledVector(q.n, er * 0.16); };
  const Vec3 b0 = behind(1), b1 = behind(-1);
  k.cord("rubber", {left, b0, {nape.x + 0.035 * hs, nape.y - 0.006, nape.z}, nape.clone().add(Vec3(0, er * 0.2, 0)), {nape.x - 0.035 * hs, nape.y - 0.006, nape.z}, b1, right}, Girth(er * 0.12, er * 0.34), k.skinAt);
  // the pipe: out of the corner of the mouth and up past the eye
  const Onto a = k.flesh.onto(form == HIPPO ? m.h(0.082, -0.05, 0.12) : m.h(0.03, -0.045, 0.1));
  const auto q = [&](double y, double z, double x) { return Vec3(left.x + r * x + er * 0.9, eye[1] + y, eye[2] + z); };
  const Vec3 rim = q(r * 3.8, -r * 1.7, 0), top = q(r * 4.4, -r * 2.2, -0.2);
  k.cord("pipe", {a.p.clone().addScaledVector(a.n, -er * 0.3), a.p.clone().addScaledVector(a.n, er * 0.9), q(-r * 1.7, -r * 0.7, 0.35), q(-r * 0.2, -r * 1.35, 0.25), q(r * 2, -r * 1.5, 0.1), rim}, er * 0.34, skin, {.cols = 10});
  k.cord("frame", {rim, rim.clone().lerp(top, 0.6).add(Vec3(0, er * 0.4, 0)), top}, er * 0.4, skin, {.cols = 10});
}
void egret(Kit& k) {
  const Anchor& a = k.need("saddle");
  const double r = min(a.r * 0.36, 0.075);
  const Vec3 foot = *k.flesh.hit({0.012, a.at.y - 0.05, a.at.z + 0.02}, {0, 1, 0}, 2, true);
  const Skin s = k.on(a.bone);
  const auto P = [&](double x, double y, double z) { return Vec3(foot.x + x * r, foot.y + y * r, foot.z + z * r); };
  const auto M = [&](double x, double y, double z) { return Mat4().setPosition(P(x, y, z)); };
  for (const auto& [x, z] : {V2{0.24, 0.05}, V2{-0.24, -0.12}}) {
    k.cord("leg", {P(x * 0.8, 1.3, z - 0.15), P(x, 0.72, z - 0.22), P(x, 0.05, z)}, r * 0.05, s);
    for (const double t : {-0.5, 0.0, 0.5, 3.1}) k.cord("leg", {P(x, 0.05, z), P(x + sin(t) * 0.17, 0.05, z + cos(t) * 0.17), P(x + sin(t) * 0.32, 0.02, z + cos(t) * 0.32)}, r * 0.035, s, {.cols = 5});
  }
  pad(k, "plume", M(0, 1.5, -0.1).multiply(rot(-24)), {r * 0.42, r * 0.44, r * 0.86}, s, 0.1);
  k.spike("plume", {P(0, 1.35, -0.55), P(0, 1.12, -1.05), P(0, 0.98, -1.4)}, r * 0.26, s, {.tip = 0.3, .cols = 10});
  for (const int t : {1, -1}) plate(k, "plume", M(t * 0.38, 1.55, -0.2).multiply(rot(-26, 0, -80 * t)), [&](double g) { return r * (0.36 + 0.5 * pow(max(0.0, -sin(g)), 3)); }, r * 0.05, s, {.dome = r * 0.1});
  k.cord("plume", {P(0, 1.65, 0.45), P(0, 1.95, 0.78), P(0, 2.32, 0.62), P(0, 2.66, 0.5), P(0, 2.92, 0.62)}, r * 0.17, s, {.cols = 10});
  k.bead("plume", P(0, 2.96, 0.7), {r * 0.21, r * 0.2, r * 0.27}, s, {.rows = 8, .cols = 12});
  k.spike("bill", {P(0, 2.95, 0.88), P(0, 2.92, 1.2), P(0, 2.84, 1.5)}, r * 0.09, s, {.tip = 0.1});
  for (const int t : {1, -1}) k.bead("eye", P(t * 0.17, 3.0, 0.84), r * 0.045, s, {.rows = 5, .cols = 7});
  for (const int t : {-1, 0, 1}) k.lock(P(t * 0.05, 3.08, 0.55), {t * 0.15, 0.25, -1}, {.len = r * 0.55, .wide = r * 0.05, .droop = 0.3, .skin = s, .sink = "plume"});
}
List<WearDef> wardrobe() {
  return {
    {
      .id = "hippo-tutu", .label = "Tutu", .about = "Three rounds of tulle on a satin waistband, with a bow behind. It has been let out twice.", .slot = "body",
      .channels = {{"tulle", {"cloth", "#f2a9bd"}}, {"under", {"cloth", "#fbe3e6"}}, {"satin", {"cloth", "#d8567a"}}}, .build = tutu,
    },
    {
      .id = "hippo-slippers", .label = "Ballet slippers", .about = "Satin slippers with ribbons crossed round the ankle, two pairs to a dancer.", .slot = "feet",
      .channels = {{"satin", {"cloth", "#f0a0b4"}}, {"ribbon", {"cloth", "#d8567a"}}, {"sole", {"leather", "#c9a585"}}}, .build = slippers,
    },
    {
      .id = "hippo-showercap", .label = "Shower cap", .about = "Gathered plastic with dots on it. The ears stay dry, and nothing else does.", .slot = "head",
      .channels = {{"cap", {"plastic", "#8fd0dc"}}, {"dot", {"plastic", "#fbf6ea"}}, {"band", {"cloth", "#e8617f"}}}, .build = showercap,
    },
    {
      .id = "hippo-duck", .label = "Rubber duck", .about = "It rides on the head. When the hippo goes under, the duck stays: that is how you know where it is.", .slot = "head",
      .channels = {{"rubber", {"rubber", "#f5c52c"}}, {"bill", {"rubber", "#e8722a"}}, {"eye", {"plastic", "#201814"}}}, .build = duck,
    },
    {
      .id = "hippo-flowercrown", .label = "Flower crown", .about = "Water lilies and marsh marigolds on a twist of reed.", .slot = "head",
      .channels = {{"reed", {"straw", "#7f8f45"}}, {"leaf", {"cloth", "#5f8a4a"}}, {"lily", {"cloth", "#fbeef0"}}, {"marigold", {"cloth", "#f3b52e"}}, {"heart", {"plastic", "#d98b22"}}}, .build = flowercrown,
    },
    {
      .id = "hippo-strawhat", .label = "Straw hat", .about = "Bitten once along the brim, by a friend.", .slot = "head",
      .channels = {{"straw", {"straw", "#dcb765"}}, {"band", {"cloth", "#3f7f8f"}}, {"poppy", {"cloth", "#d6402f"}}, {"heart", {"plastic", "#2a2220"}}}, .build = strawhat,
    },
    {
      .id = "hippo-lifebelt", .label = "Lifebelt", .about = "Red and white, with a rope round it. For an animal that cannot swim, and that lives in a river.", .slot = "body",
      .channels = {{"white", {"cloth", "#f4efe2"}}, {"red", {"cloth", "#d2402f"}}, {"rope", {"braid", "#c9a768"}}}, .build = lifebelt,
    },
    {
      .id = "hippo-snorkel", .label = "Goggles and snorkel", .about = "A cup for each eye, a strap that goes behind the ears, and a pipe for longer visits.", .slot = "face",
      .channels = {{"rubber", {"rubber", "#26303a"}}, {"frame", {"plastic", "#f0a030"}}, {"glass", {"glass", "#9fd8e0", 0.35}}, {"pipe", {"plastic", "#e8553a"}}}, .build = snorkel,
    },
    {
      .id = "hippo-bird", .label = "Egret", .about = "It gets a ride and a view, the hippo gets rid of its flies, and neither has ever said a word about it.", .slot = "back",
      .channels = {{"plume", {"fur", "#fbf7ee"}}, {"bill", {"plastic", "#f0a52c"}}, {"leg", {"plastic", "#4a4238"}}, {"eye", {"plastic", "#1d1714"}}}, .build = egret,
    },
  };
}

SpeciesDef hippo() {
  return {
    .id = "hippo",
    .label = "Hippo",
    .about = "A mouth with a barrel behind it. Eyes, ears and nose sit on one line on top, so that all the rest can stay under water. With the pygmy hippo, and two that also went their own way with a nose: the tapir and the saiga.",
    .group = "savanna",
    .plan = "quadruped",
    .scale = 3.4,
    .sliders = {
      {"legs", {"Legs", 0.7, 1.6}},
      {"long", {"Length", 0.75, 1.25}},
      {"bulk", {"Bulk", 0.65, 1.35}},
      {"neck", {"Neck", 0.7, 1.6}},
      {"head", {"Head", 0.7, 1.45}},
      {"muzzle", {"Muzzle or nose", 0.55, 1.5}},
      {"cheeks", {"Cheeks", 0.8, 1.4}},
      {"stalks", {"Eyes on hills", 0.6, 2.6}},
      {"eyes", {"Eyes", 0.75, 1.5}},
      {"ears", {"Ears", 0.6, 1.8}},
      {"tusks", {"Tusks or horns", 0, 1.7}},
      {"folds", {"Folds", 0.2, 1.8}},
      {"tail", {"Tail", 0.6, 1.5}},
    },
    .options = {{"form", {"Build", {"hippo", "tapir", "saiga"}}}},
    .patterns = {"hide", "mottled", "muddy", "saddled", "melon", "steppe"},
    .colors = {{"coat", "#86757e"}, {"dark", "#463a45"}, {"light", "#b9a3a3"}, {"pink", "#e0a095"}, {"mouth", "#c4606a"}, {"gum", "#e79a96"}, {"mud", "#7d6244"}, {"eyes", "#6b3a1e"}, {"earIn", "#d99a92"}, {"nail", "#5b4d4c"}, {"bristle", "#3a3034"}, {"horn", "#d8b070"}},
    .breeds = {
      {"hippo", {.label = "Hippo", .about = "Two tons in the shallows, and nobody in the river argues."}},
      {"pygmy", {.label = "Pygmy hippo", .about = "Goes alone through the wet forest at night, shining like a boot, and is a quarter of its cousin's length less than you think.", .size = 0.5, .body = {{"legs", 1.22}, {"long", 0.9}, {"bulk", 0.86}, {"neck", 1.1}, {"head", 0.92}, {"muzzle", 0.68}, {"stalks", 0.6}, {"eyes", 1.2}, {"tusks", 0.6}, {"folds", 0.6}, {"ears", 1.1}}, .colors = {{"coat", "#4c4a50"}, {"dark", "#25242b"}, {"light", "#76757c"}, {"pink", "#b98a7e"}, {"eyes", "#3b2417"}, {"nail", "#2f2b2f"}}, .manner = {.tempo = 1.05}}},
      {"calf", {.label = "Hippo calf", .about = "Born under water. Rides on its mother's back wherever the river is over its head, which is everywhere.", .size = 0.4, .body = {{"legs", 1.05}, {"long", 0.82}, {"bulk", 0.95}, {"neck", 0.8}, {"head", 1.24}, {"muzzle", 0.78}, {"cheeks", 1.15}, {"stalks", 0.9}, {"eyes", 1.42}, {"ears", 1.35}, {"tusks", 0.1}, {"folds", 0.5}, {"tail", 0.8}}, .pattern = "mottled", .colors = {{"coat", "#a18891"}, {"dark", "#6d5662"}, {"light", "#d3b6b2"}, {"pink", "#eab0a4"}, {"eyes", "#4c2a1a"}}, .manner = {.tempo = 1.4}}},
      {"rosy", {.label = "Pink hippo", .about = "One in some thousands comes out pink all over with freckles. It burns easily and keeps to the reeds.", .size = 0.92, .body = {{"muzzle", 1.08}, {"cheeks", 1.15}, {"eyes", 1.12}, {"folds", 0.8}}, .pattern = "mottled", .colors = {{"coat", "#e3a7a3"}, {"dark", "#a85f69"}, {"light", "#f6cfc6"}, {"pink", "#f4bcb0"}, {"mouth", "#cf5868"}, {"gum", "#f0a3a0"}, {"eyes", "#3f7f96"}, {"earIn", "#f0a9a4"}, {"nail", "#b98386"}, {"bristle", "#8a5a60"}, {"mud", "#9a7a5c"}}}},
      {"colossus", {.label = "River colossus", .about = "Of the ice age, with its eyes on stalks like a boat's portholes: it could lie a hand deeper than those of today and still count the crocodiles.", .size = 1.28, .body = {{"legs", 0.94}, {"long", 1.1}, {"bulk", 1.14}, {"neck", 0.92}, {"head", 1.12}, {"muzzle", 1.24}, {"cheeks", 1.2}, {"stalks", 2.5}, {"eyes", 1.1}, {"ears", 0.8}, {"tusks", 1.6}, {"folds", 1.3}, {"tail", 0.8}}, .pattern = "muddy", .colors = {{"coat", "#7c6a5c"}, {"dark", "#3c2f28"}, {"light", "#ab957f"}, {"pink", "#c98c74"}, {"eyes", "#c28a2c"}, {"mud", "#6d5236"}}, .manner = {.tempo = 0.7}}},
      {"tapir", {.label = "Tapir", .about = "Black before, white behind, and a nose it can wave at you. By moonlight it is a boulder, and by day it is asleep.", .size = 0.62, .body = {{"bulk", 1.06}}, .options = {{"form", "tapir"}}, .pattern = "saddled", .colors = {{"coat", "#4a464b"}, {"dark", "#28262b"}, {"light", "#e6e0d6"}, {"pink", "#b98f86"}, {"eyes", "#3a2418"}, {"earIn", "#8d7470"}, {"nail", "#1f1d20"}, {"bristle", "#1f1d20"}}, .manner = WALKER, .clips = noses()}},
      {"tapirling", {.label = "Tapir calf", .about = "A melon on legs: in the spots of light on the forest floor there is nothing there at all.", .size = 0.34, .body = {{"long", 0.84}, {"legs", 1.02}, {"head", 1.2}, {"muzzle", 0.8}, {"eyes", 1.45}, {"ears", 1.2}, {"bulk", 0.94}, {"neck", 0.86}, {"folds", 0.6}}, .options = {{"form", "tapir"}}, .pattern = "melon", .colors = {{"coat", "#6b4632"}, {"dark", "#3a2419"}, {"light", "#f0dfbf"}, {"pink", "#c98f80"}, {"eyes", "#2b1a12"}, {"earIn", "#b98a78"}, {"nail", "#33241c"}, {"bristle", "#3a2419"}}, .manner = WALKER.with({.tempo = 1.4}), .clips = noses()}},
      {"woolly", {.label = "Mountain tapir", .about = "Lives above the clouds in a brown wool coat, with white lips as if it had been at the milk.", .size = 0.52, .body = {{"legs", 1.12}, {"bulk", 1.04}, {"muzzle", 1.2}, {"neck", 1.08}, {"ears", 1.1}}, .options = {{"form", "tapir"}}, .pattern = "hide", .colors = {{"coat", "#6a4a3a"}, {"dark", "#33221b"}, {"light", "#d9c8b0"}, {"pink", "#a37a68"}, {"eyes", "#4b7f9a"}, {"earIn", "#c9b09a"}, {"nail", "#241a16"}, {"bristle", "#2b1c16"}}, .manner = WALKER, .clips = noses()}},
      {"saiga", {.label = "Saiga", .about = "An antelope of the cold steppe behind a nose like a bellows, which warms the winter and sifts the dust out of the summer.", .size = 0.36, .options = {{"form", "saiga"}}, .pattern = "steppe", .colors = {{"coat", "#d1a873"}, {"dark", "#7f5936"}, {"light", "#f5e8cf"}, {"pink", "#c98f80"}, {"eyes", "#4a2f18"}, {"earIn", "#e8c9b0"}, {"nail", "#3a2d24"}, {"horn", "#e0b566"}, {"bristle", "#5c4028"}}, .manner = WALKER.with({.neck = -6, .head = 0, .graze = 40, .tempo = 1.25}), .clips = dry(), .gaits = {
        {"walk", {.time = 1.05, .stride = 1.5, .down = 0.63, .lift = {0.16, 0.13}, .nod = {.much = 6, .times = 2, .at = 0.05}}},
        {"gallop", {.time = 0.44, .stride = 4.4, .down = 0.2, .flex = {56, 36}, .curl = 50, .carry = -0.06, .arch = {.much = 24, .at = 0.93}}},
      }}},
    },
    .skeleton = skeleton,
    .jawOpen = 9,
    .lidShut = 96,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = {{"tooth", {"plastic", "#efe0b8"}}, {"tongue", {"skin", "gum"}}, {"nail", {"leather", "nail"}}, {"hoof", {"leather", "nail"}}, {"bristle", {.kind = "plastic", .color = "bristle", .ink = false}}, {"hair", {"hair", "bristle"}}, {"horn", {"plastic", "horn"}}},
    .fine = [](double, double, double z, Kit& k) { return z > k.j("Head")[2] + 0.02 ? 1.7 : 1.0; },
    .manner = {.neck = 0, .head = -2, .tail = 0, .tailRun = 10, .curl = 0, .wag = 5, .wagRate = 0.7, .graze = 34, .bend = 66, .low = true, .tempo = 0.85},
    .gaits = {
      {"walk", {.time = 1.4, .stride = 1.4, .down = 0.67, .lift = {0.15, 0.13}, .flex = {50, 20}, .curl = 40, .tip = 26, .bob = {.much = 0.022, .times = 2, .at = 0.1}, .sway = 0.06, .roll = 3.4, .bend = 6, .nod = {.much = 3.5, .times = 2, .at = 0.05}}},
      {"trot", {.time = 0.74, .stride = 2, .down = 0.44, .lift = {0.22, 0.18}, .flex = {66, 28}, .curl = 56, .tip = 32, .carry = -0.03, .bob = {.much = 0.05, .times = 2, .at = 0.46}, .sway = 0.03, .roll = 3, .bend = 3}},
      {"gallop", {.time = 0.5, .stride = 3.1, .down = 0.28, .lift = {0.32, 0.27}, .flex = {72, 40}, .carry = -0.05, .bob = {.much = 0.08, .times = 1, .at = 0.88}, .pitch = {.much = 7, .at = 0.14}, .arch = {.much = 9, .at = 0.93}, .nod = {.much = 6, .times = 1, .at = 0.66}}},
      // on the bed of a river it weighs next to nothing, and goes in slow leaps
      {"wade", {.time = 2.5, .stride = 2.9, .down = 0.4, .beats = {{"HL", 0}, {"HR", 0.16}, {"FL", 0.42}, {"FR", 0.6}}, .lift = {0.42, 0.36}, .flex = {70, 34}, .curl = 60, .tip = 44, .carry = -0.05, .bob = {.much = 0.1, .times = 1, .at = 0.9}, .pitch = {.much = 6, .at = 0.12}, .arch = {.much = 8, .at = 0.93}, .sway = 0.02, .roll = 3, .bend = 3, .nod = {.much = 6, .times = 1, .at = 0.6}}},
    },
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_hippo() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::hippo());
}
}  // namespace fx
