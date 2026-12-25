#include "../../core/prims.h"
#include "../oddities.h"
#include "../wear.h"

namespace fx::animals {

namespace {

using namespace oddities;
using quadruped_clips::QUADRUPED;

/** The builds there are. */
enum Form { SLOTH, KOALA, WOMBAT, LORIS };
Form formOf(const Rec<Str>& options) {
  static const Named<Form> all{{"sloth", SLOTH}, {"koala", KOALA}, {"wombat", WOMBAT}, {"loris", LORIS}};
  const Str* said = options.find("form");
  const Form* f = said ? all.find(*said) : nullptr;
  return f ? *f : SLOTH;
}
/** The joints of a build, how big its head is, the eye on it and the ear from its root to its tip. */
struct Shape { QuadJoints q; double hs; V3 eye, ear[2]; };
const Shape& shapeOf(Form form) {
  static const Shape all[] = {
    // As it crawls, which it hates: long arms bent under it, a back that slopes down to nothing much. One unit is 0.72 m.
    {{
      .body = {0.3, 0}, .loin = {0.29, -0.1}, .hips = {0.27, -0.185}, .chest = {0.325, 0.105},
      .neck = {{0.345, 0.185}, {0.37, 0.235}}, .head = {0.4, 0.282}, .jaw = {0.368, 0.306},
      .tail = {{0.262, -0.262}, {0.24, -0.298}},
      .fore = {.x = 0.088, .blade = {0.4, 0.12}, .shoulder = {0.34, 0.165}, .elbow = {0.215, 0.055}, .wrist = {0.068, 0.172}, .ball = {0.022, 0.232}},
      .hind = {.x = 0.08, .hip = {0.25, -0.185}, .knee = {0.165, -0.09}, .hock = {0.06, -0.215}, .ball = {0.022, -0.155}},
    }, 1.3, {0.0325, 0.0085, 0.0735}, {{0.06, 0.012, -0.004}, {0.07, 0.022, -0.014}}},
    // A cushion with a head as broad as itself.
    {{
      .body = {0.29, 0}, .loin = {0.287, -0.1}, .hips = {0.27, -0.185}, .chest = {0.31, 0.1},
      .neck = {{0.335, 0.165}, {0.36, 0.2}}, .head = {0.395, 0.242}, .jaw = {0.35, 0.285},
      .tail = {{0.26, -0.27}, {0.24, -0.295}},
      .fore = {.x = 0.09, .blade = {0.37, 0.1}, .shoulder = {0.31, 0.15}, .elbow = {0.2, 0.075}, .wrist = {0.07, 0.165}, .ball = {0.022, 0.215}},
      .hind = {.x = 0.09, .hip = {0.24, -0.18}, .knee = {0.16, -0.095}, .hock = {0.062, -0.215}, .ball = {0.022, -0.158}},
    }, 1.34, {0.048, 0.02, 0.085}, {{0.058, 0.04, -0.004}, {0.128, 0.084, -0.012}}},
    // A loaf that digs.
    {{
      .body = {0.24, 0}, .loin = {0.247, -0.12}, .hips = {0.235, -0.22}, .chest = {0.237, 0.12},
      .neck = {{0.25, 0.2}, {0.262, 0.245}}, .head = {0.272, 0.29}, .jaw = {0.228, 0.338},
      .tail = {{0.24, -0.325}, {0.222, -0.345}},
      .fore = {.x = 0.095, .blade = {0.3, 0.15}, .shoulder = {0.205, 0.175}, .elbow = {0.138, 0.13}, .wrist = {0.06, 0.158}, .ball = {0.02, 0.195}},
      .hind = {.x = 0.095, .hip = {0.2, -0.21}, .knee = {0.135, -0.135}, .hock = {0.055, -0.235}, .ball = {0.02, -0.182}},
    }, 1.12, {0.0535, 0.02, 0.098}, {{0.046, 0.052, 0.006}, {0.074, 0.104, -0.006}}},
    // Two eyes, and just enough animal to move them about.
    {{
      .body = {0.262, 0}, .loin = {0.268, -0.09}, .hips = {0.25, -0.17}, .chest = {0.268, 0.09},
      .neck = {{0.286, 0.15}, {0.308, 0.186}}, .head = {0.338, 0.226}, .jaw = {0.308, 0.262},
      .tail = {{0.238, -0.23}, {0.22, -0.25}},
      .fore = {.x = 0.07, .blade = {0.32, 0.09}, .shoulder = {0.25, 0.135}, .elbow = {0.16, 0.05}, .wrist = {0.05, 0.15}, .ball = {0.02, 0.185}},
      .hind = {.x = 0.07, .hip = {0.23, -0.165}, .knee = {0.16, -0.055}, .hock = {0.052, -0.19}, .ball = {0.02, -0.14}},
    }, 1.34, {0.0315, 0.009, 0.056}, {{0.054, 0.024, -0.008}, {0.077, 0.046, -0.016}}},
  };
  return all[form];
}
/** What the flesh, the coat and the parts have to know of one animal; `h` gives places on its head. */
struct Look { Form form; QuadJoints q; double hs; Kit::Local h; V3 eye; };
const Look& lookOf(const Traits& t) {
  return t.kept.get<Look>([&] {
    const Form form = formOf(t.options);
    const Shape& F = shapeOf(form);
    const auto& b = t.body;
    Look m{.form = form, .hs = F.hs * b["head"] * (1 + 0.14 * t.toon)};
    QuadJoints from = limbs(F.q, b["arms"], b["legs"]);
    if (b["tail"] > 3) from.tail = {{0.205, -0.33}, {0.075, -0.62}};
    const auto h0 = placed({0, from.head[0], from.head[1]}, 1);
    from.eye = h0(F.eye[0], F.eye[1], F.eye[2]);
    from.ear = mapped(F.ear, [&](const V3& e) { return h0(e[0], e[1], e[2]); });
    m.q = shaped(from, {.trunk = b["long"], .neck = b["neck"], .tail = b["tail"] > 3 ? b["tail"] / 5 : b["tail"], .head = m.hs, .wide = 0.6 + 0.4 * b["bulk"]});
    m.h = placed({0, m.q.head[0], m.q.head[1]}, m.hs);
    m.eye = m.q.eye.v();
    return m;
  });
}
double eyeR(Form form) { constexpr double r[] = {0.0132, 0.0122, 0.0105, 0.0255}; return r[form]; }
/** How far under its body the branch is that it hangs from, in units, and how thick that is; what is only there in some clips is kept inside it, this many times as small. */
constexpr double GRIP = 0.285, BOUGH = 0.034, TINY = 40;

/** The numbers of a body: its trunk, its neck at its two joints and where the head begins, its legs. `w` is how heavy it is, `u` how thick its legs are. */
struct Build {
  double cell;
  V2 blade;
  V3 neck[2], head;
  Fn<List<Band>(double w)> bands;
  Fn<List<Ring>(double w, double u)> fore, hind;
};
const Build& buildOf(Form form) {
  static const Build all[] = {
    {
      .cell = 0.0118, .blade = {0.034, 0.052}, .neck = {{0.07, 0.066, 0.075}, {0.055, 0.05, 0.057}}, .head = {0.05, 0.048, 0.05},
      .bands = [](double w) { return List<Band>{{"Hips", -0.085, 0.02, 0.06, 0.06 * w}, {"Hips", -0.04, 0.085, 0.1, 0.108 * w}, {"Loin", 0, 0.103, 0.128 * w, 0.135 * w}, {"Body", 0, 0.106, 0.138 * w, 0.14 * w}, {"Chest", 0, 0.098, 0.132 * w, 0.125 * w}, {"Chest", 0.07, 0.07, 0.092 * w, 0.086 * w}}; },
      .fore = [](double, double u) { return List<Ring>{{"UpperArm", "Forearm", 0, {0.046 * u, 0.054}}, {"UpperArm", "Forearm", 0.6, {0.037 * u, 0.042}}, {"Forearm", "Hand", 0, {0.037 * u, 0.039}}, {"Forearm", "Hand", 0.5, {0.039 * u, 0.041}}, {"Forearm", "Hand", 1, {0.029 * u, 0.03}}, {"Hand", "Paw", 0.6, {0.025, 0.022}}, {"Hand", "Paw", 1, {0.0235, 0.017}, 0, 0.001, 0.006}}; },
      .hind = [](double w, double u) { return List<Ring>{{"Thigh", "Shin", 0, {0.05 * w, 0.066}, -0.01, 0.01}, {"Thigh", "Shin", 0.6, {0.046 * w, 0.053}}, {"Shin", "Foot", 0, {0.037 * u, 0.042}}, {"Shin", "Foot", 0.6, {0.032 * u, 0.034}}, {"Foot", "Toe", 0, {0.028 * u, 0.028}}, {"Foot", "Toe", 1, {0.0235, 0.017}, 0, 0.001, 0.006}}; },
    },
    {
      .cell = 0.0122, .blade = {0.036, 0.055}, .neck = {{0.092, 0.08, 0.085}, {0.078, 0.066, 0.07}}, .head = {0.07, 0.06, 0.06},
      .bands = [](double w) { return List<Band>{{"Hips", -0.08, 0.03, 0.08, 0.078 * w}, {"Hips", -0.035, 0.1, 0.125, 0.128 * w}, {"Loin", 0, 0.115, 0.14 * w, 0.146 * w}, {"Body", 0, 0.112, 0.14 * w, 0.142 * w}, {"Chest", 0, 0.1, 0.125 * w, 0.128 * w}, {"Chest", 0.06, 0.075, 0.092 * w, 0.092 * w}}; },
      .fore = [](double, double u) { return List<Ring>{{"UpperArm", "Forearm", 0, {0.05 * u, 0.058}}, {"UpperArm", "Forearm", 0.6, {0.041 * u, 0.045}}, {"Forearm", "Hand", 0, {0.039 * u, 0.042}}, {"Forearm", "Hand", 0.6, {0.034 * u, 0.036}}, {"Hand", "Paw", 0.4, {0.03, 0.026}}, {"Hand", "Paw", 1, {0.029, 0.019}, 0, 0.003, 0.004}}; },
      .hind = [](double w, double u) { return List<Ring>{{"Thigh", "Shin", 0, {0.056 * w, 0.078}, -0.012, 0.01}, {"Thigh", "Shin", 0.6, {0.052 * w, 0.06}}, {"Shin", "Foot", 0, {0.041 * u, 0.046}}, {"Shin", "Foot", 0.6, {0.034 * u, 0.036}}, {"Foot", "Toe", 0, {0.031 * u, 0.031}}, {"Foot", "Toe", 1, {0.029, 0.019}, 0, 0.003, 0.004}}; },
    },
    {
      .cell = 0.0128, .blade = {0.038, 0.06}, .neck = {{0.112, 0.09, 0.1}, {0.095, 0.075, 0.082}}, .head = {0.078, 0.064, 0.066},
      .bands = [](double w) { return List<Band>{{"Hips", -0.1, 0.03, 0.07, 0.082 * w}, {"Hips", -0.05, 0.096, 0.112, 0.133 * w}, {"Loin", 0, 0.112, 0.134 * w, 0.153 * w}, {"Body", 0, 0.117, 0.138 * w, 0.158 * w}, {"Chest", 0, 0.112, 0.128 * w, 0.147 * w}, {"Chest", 0.08, 0.09, 0.09 * w, 0.112 * w}}; },
      .fore = [](double w, double u) { return List<Ring>{{"UpperArm", "Forearm", 0, {0.052 * w, 0.06}, 0, 0, -0.01}, {"Forearm", "Hand", 0, {0.043 * u, 0.047}}, {"Forearm", "Hand", 0.7, {0.036 * u, 0.038}}, {"Hand", "Paw", 0.5, {0.033, 0.028}}, {"Hand", "Paw", 1, {0.034, 0.019}, 0, 0.003, 0.008}}; },
      .hind = [](double w, double u) { return List<Ring>{{"Thigh", "Shin", 0, {0.055 * w, 0.082}, -0.012, 0.016}, {"Thigh", "Shin", 0.6, {0.054 * w, 0.064}}, {"Shin", "Foot", 0, {0.043 * u, 0.048}}, {"Shin", "Foot", 0.65, {0.036 * u, 0.038}}, {"Foot", "Toe", 0, {0.033 * u, 0.033}}, {"Foot", "Toe", 1, {0.032, 0.018}, 0, 0.002, 0.008}}; },
    },
    {
      .cell = 0.0112, .blade = {0.028, 0.042}, .neck = {{0.07, 0.064, 0.068}, {0.058, 0.052, 0.055}}, .head = {0.05, 0.048, 0.049},
      .bands = [](double w) { return List<Band>{{"Hips", -0.07, 0.03, 0.055, 0.06 * w}, {"Hips", -0.03, 0.082, 0.092, 0.095 * w}, {"Loin", 0, 0.09, 0.104 * w, 0.104 * w}, {"Body", 0, 0.088, 0.106 * w, 0.104 * w}, {"Chest", 0, 0.084, 0.1 * w, 0.096 * w}, {"Chest", 0.055, 0.062, 0.076 * w, 0.072 * w}}; },
      .fore = [](double, double u) { return List<Ring>{{"UpperArm", "Forearm", 0, {0.036 * u, 0.042}}, {"UpperArm", "Forearm", 0.6, {0.03 * u, 0.033}}, {"Forearm", "Hand", 0, {0.0285 * u, 0.03}}, {"Forearm", "Hand", 0.6, {0.024 * u, 0.025}}, {"Hand", "Paw", 0.3, {0.0185, 0.0165}}, {"Hand", "Paw", 1, {0.0205, 0.0135}, 0, -0.002, 0.004}}; },
      .hind = [](double w, double u) { return List<Ring>{{"Thigh", "Shin", 0, {0.042 * w, 0.056}, -0.006, 0.008}, {"Thigh", "Shin", 0.6, {0.037 * u, 0.042}}, {"Shin", "Foot", 0, {0.0295 * u, 0.033}}, {"Shin", "Foot", 0.6, {0.0245 * u, 0.026}}, {"Foot", "Toe", 0, {0.0195, 0.0195}}, {"Foot", "Toe", 1, {0.0205, 0.0135}, 0, -0.002, 0.004}}; },
    },
  };
  return all[form];
}

// ---- four heads ------------------------------------------------------------------------------------------------------------------------------------
/** The slit of the mouth, and how it goes on over the cheek (the lip, then the line): a smile nobody has asked it to stop. */
struct Smile { Mouth slit; List<V3> lip, line; };
Smile smileOf(const Look& m, double snout) {
  const auto& h = m.h;
  const double hs = m.hs;
  switch (m.form) {
    case KOALA: return {
      .slit = {.corner = h(0, -0.047, 0.072), .tip = h(0, -0.054, 0.13), .open = 9, .gap = 0.004 * hs, .sag = 0.003 * hs},
      .lip = {h(0, -0.053, 0.128), h(0.018, -0.053, 0.118)},
      .line = {h(0.03, -0.052, 0.092), h(0.037, -0.047, 0.084), h(0.043, -0.04, 0.08)},
    };
    case WOMBAT: return {
      .slit = {.corner = h(0, -0.042, 0.092), .tip = h(0, -0.047, 0.17), .open = 9, .gap = 0.005 * hs, .sag = 0.002 * hs},
      .lip = {h(0, -0.047, 0.158), h(0.022, -0.047, 0.15)},
      .line = {h(0.036, -0.047, 0.128), h(0.045, -0.043, 0.115), h(0.051, -0.036, 0.103)},
    };
    case LORIS: return {
      .slit = {.corner = h(0, -0.029, 0.06), .tip = h(0, -0.0335, 0.1), .open = 9, .gap = 0.0036 * hs, .sag = 0.003 * hs},
      .lip = {h(0, -0.033, 0.095), h(0.009, -0.0325, 0.086)},
      .line = {h(0.016, -0.031, 0.074), h(0.021, -0.028, 0.068), h(0.025, -0.0235, 0.063)},
    };
    default: return {
      .slit = {.corner = h(0, -0.018, 0.04), .tip = h(0, -0.03, 0.052 + 0.047 * snout), .open = 9, .gap = 0.004 * hs, .sag = 0.007 * hs},
      .lip = {h(0, -0.0295, 0.055 + 0.043 * snout), h(0.018, -0.0285, 0.048 + 0.042 * snout), h(0.031, -0.0255, 0.043 + 0.025 * snout)},
      .line = {h(0.041, -0.0205, 0.054), h(0.05, -0.0105, 0.045), h(0.056, 0.0015, 0.036)},
    };
  }
}
void head(Kit& k, const Look& m) {
  Flesh& f = k.flesh;
  const auto& h = m.h;
  const double hs = m.hs, sn = k.b("snout"), ck = k.b("cheeks");
  const Sized S{hs};
  /** A place on the middle line, half as wide and half as high as this. */
  struct Key { double y, z, x, up; };
  const auto tube = [&](const Str& part, const List<Key>& all, double join, const Str& bone = "Head") {
    f.tube({.part = part, .bones = {bone}, .keys = mapped(all, [&](const Key& q) { return TubeKey{h(0, q.y, q.z), S(q.x, q.up)}; }), .k = join * hs, .cap = 0.85});
  };
  const auto jaw = [&](double k0, const List<Key>& all, double join) { f.limb("jaw", k0 * hs, [&] { tube("jaw", all, join, "Jaw"); }); };
  const auto ball = [&](const Str& part, const V3& at, const Radius& r, double join) { f.ball({.part = part, .bone = "Head", .at = at, .r = r, .k = join * hs}); };
  if (m.form == SLOTH) {
    tube("head", {{0.01, -0.012, 0.06, 0.056}, {0.01, 0.022, 0.064, 0.058}, {0.003, 0.048, 0.054, 0.05}}, 0.022);
    tube("snout", {{-0.012, 0.052, 0.038, 0.031}, {-0.0155, 0.06 + 0.02 * sn, 0.03, 0.0245}, {-0.0165, 0.062 + 0.031 * sn, 0.024, 0.019}}, 0.018);
    f.both([&] {
      ball("cheek", h(0.04 * ck, -0.014, 0.036), S(0.022 * ck, 0.025, 0.027), 0.016);
      ball("head", h(0.031, 0.03, 0.058), S(0.022, 0.012, 0.014), 0.012);
    });
    jaw(0.016, {{-0.034, 0.014, 0.04, 0.024}, {-0.037, 0.05, 0.032, 0.019}, {-0.037, 0.058 + 0.02 * sn, 0.0225, 0.014}}, 0.016);
  } else if (m.form == KOALA) {
    tube("head", {{0.006, -0.014, 0.08, 0.074}, {0.004, 0.034, 0.084, 0.072}, {-0.006, 0.072, 0.064, 0.054}}, 0.03);
    tube("snout", {{-0.022, 0.082, 0.042, 0.036}, {-0.027, 0.102, 0.034, 0.028}}, 0.02);
    f.both([&] {
      ball("cheek", h(0.054 * ck, -0.024, 0.04), S(0.034 * ck, 0.036, 0.036), 0.024);
      ball("head", h(0.044, 0.037, 0.074), S(0.024, 0.013, 0.016), 0.012);
    });
    jaw(0.018, {{-0.056, 0.026, 0.045, 0.022}, {-0.061, 0.08, 0.034, 0.018}, {-0.061, 0.1, 0.024, 0.014}}, 0.016);
  } else if (m.form == WOMBAT) {
    tube("head", {{0.008, -0.012, 0.079, 0.066}, {0.004, 0.05, 0.078, 0.06}, {-0.006, 0.102, 0.062, 0.05}, {-0.01, 0.108 + 0.026 * sn, 0.05, 0.04}}, 0.03);
    f.both([&] {
      ball("cheek", h(0.054 * ck, -0.022, 0.05), S(0.032 * ck, 0.038, 0.046), 0.026);
      ball("head", h(0.047, 0.034, 0.088), S(0.02, 0.012, 0.022), 0.013);
      ball("snout", h(0.022, -0.022, 0.136 + 0.02 * sn), S(0.024, 0.021, 0.018), 0.012);
    });
    jaw(0.02, {{-0.05, 0.03, 0.054, 0.028}, {-0.055, 0.1, 0.042, 0.02}, {-0.054, 0.134, 0.03, 0.016}}, 0.018);
  } else {
    tube("head", {{0.006, -0.012, 0.059, 0.057}, {0.006, 0.026, 0.061, 0.054}, {-0.004, 0.052, 0.046, 0.043}}, 0.024);
    tube("snout", {{-0.016, 0.06, 0.023, 0.021}, {-0.019, 0.066 + 0.018 * sn, 0.0155, 0.0135}, {-0.0195, 0.066 + 0.026 * sn, 0.011, 0.01}}, 0.015);
    f.both([&] { ball("cheek", h(0.031 * ck, -0.02, 0.036), S(0.02 * ck, 0.02, 0.024), 0.016); });
    jaw(0.013, {{-0.034, 0.016, 0.031, 0.018}, {-0.038, 0.055, 0.021, 0.013}, {-0.036, 0.074, 0.0125, 0.009}}, 0.013);
  }
  const double r = eyeR(m.form) * hs * k.b("eyes");
  f.both([&] { f.dig({.cut = "socket", .at = m.eye, .r = r * 0.96, .k = 0.005 * hs}); });
  const Smile g = smileOf(m, sn);
  f.mouth(g.slit);
  f.both([&] { f.crease(g.line, 0.005 * hs, 0.0032 * hs); });
}
/** Paw and toes, for those with no hooks. */
void paw(Kit& k, const Str& bone, Form form, bool fore) {
  Flesh& f = k.flesh;
  const V3 j = k.j(bone);
  const double x = j[0], z = j[2];
  if (form == LORIS) {
    // a hand: four fingers ahead and a thumb set against them
    const auto finger = [&](const V3& from, double r0, const V3& to, double r1) { f.tube({.part = "foot", .bones = {bone}, .keys = {{from, r0}, {to, r1}}, .k = 0.004, .cap = 0.9}); };
    for (const auto& [a, len] : {V2{-34, 0.021}, V2{-11, 0.026}, V2{12, 0.025}, V2{36, 0.02}}) {
      const double g = a * DEG, l = len * (fore ? 1 : 0.9);
      finger({x + sin(g) * 0.01, 0.014, z + 0.006 + cos(g) * 0.008}, 0.0066, {x + sin(g) * (0.012 + l), 0.0095, z + 0.006 + cos(g) * (0.01 + l)}, 0.0072);
    }
    finger({x - 0.012, 0.014, z - 0.002}, 0.007, {x - 0.034, 0.0095, z + 0.006}, 0.0076);
    return;
  }
  const double w = form == KOALA ? 0.021 : form == WOMBAT ? 0.025 : 0.0145;
  for (const double i : {-1.0, -0.36, 0.36, 1.0}) f.ball({.part = "foot", .bone = bone, .at = {x + i * w, 0.0155, z + 0.024 - 0.007 * i * i}, .r = {0.0105, 0.0125, 0.0165}, .k = 0.006, .turn = {0, i * 10, 0}});
  f.ball({.part = "foot", .bone = bone, .at = {x, 0.0185, z + 0.002}, .r = {w + 0.009, 0.0175, 0.026}, .k = 0.01});
}
void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const Look& m = lookOf(k.traits);
  const Form form = m.form;
  const Build& B = buildOf(form);
  const bool ground = k.b("tail") > 3;
  const double w = k.b("bulk"), u = (0.7 + 0.3 * w) * (ground ? 1.32 : 1), hs = m.hs;
  f.cell = B.cell;
  // (one that sits on its tail is broad behind)
  trunk(k, mapped(B.bands(w), [&](const Band& b) { const double g = ground && (b.joint == "Hips" || b.joint == "Loin") ? 1.24 : 1; return Band{b.joint, b.ahead, b.over * g, b.under * g, b.wide * g}; }), {.join = 0.04, .low = 0.05});
  const V3 n1 = k.j("Neck1"), n2 = k.j("Neck2");
  f.tube({.part = "neck", .bones = {"Chest", "Neck1", "Neck2", "Head"}, .keys = {
    {{0, n1[1] - 0.008, n1[2] - 0.02}, {B.neck[0][0] * w, B.neck[0][1], B.neck[0][2]}},
    {{0, n2[1] - 0.004, n2[2]}, {B.neck[1][0] * (0.5 + 0.5 * w), B.neck[1][1], B.neck[1][2]}},
    {m.h(0, 0.002, 0.0), Sized{hs}(B.head[0], B.head[1], B.head[2])},
  }, .k = 0.036});
  head(k, m);
  f.both([&] {
    const V3 bl = k.j("LeftBlade"), ua = k.j("LeftUpperArm");
    f.ball({.part = "trunk", .bone = "LeftBlade", .at = {lerp(bl[0], ua[0], 0.5), lerp(bl[1], ua[1], 0.55), lerp(bl[2], ua[2], 0.45)}, .r = {B.blade[0] * w * 1.1, B.blade[1] * 1.15, B.blade[1] * 1.05}, .k = 0.045});
    leg(k, "fore", "foreleg", FORE(), B.fore(w, u), {.join = 0.036, .k = 0.012, .more = [&] { paw(k, "LeftPaw", form, true); }});
    leg(k, "hind", "hindleg", HIND(), B.hind(w * (ground ? 1.25 : 1), u * (ground ? 1.12 : 1)), {.join = 0.04, .k = 0.012, .more = [&] { paw(k, "LeftToe", form, false); }});
  });
  const auto& T = k.skel.roles.tail;
  const V3 te = k.j(T.back()), t0 = k.j(T[0]);
  const double big = max(0.0, k.b("tail") - 1), fat = (form == WOMBAT || form == KOALA ? 0.02 : 0.019) * (1 + 0.8 * big);
  f.limb("tail", 0.025, [&] {
    f.tube({.part = "tail", .bones = listOf<Str>("Hips", T), .keys = {{{0, t0[1] + 0.012, t0[2] + 0.06}, fat * 1.35}, {t0, fat * 1.1}, {te, fat * 0.72}, {{0, te[1] - 0.012 * (1 + big), te[2] - 0.016 * (1 + 1.4 * big)}, fat * 0.36}}, .k = 0.02});
  });
  f.finer('y', 0, 0.045, 1.3);
  const double lip = smileOf(m, k.b("snout")).slit.corner[1];
  f.finer('y', lip - 0.022 * hs, lip + 0.012 * hs, 1.35);
  f.finer('z', m.h(0, 0, 0.0)[2], m.h(0, 0, 0.2)[2], form == WOMBAT ? 1.5 : 1.85);
}
Skel skeleton(const Traits& t) {
  const Look& m = lookOf(t);
  Skel s = quadruped(m.q);
  const double g = GRIP * (0.4 + 0.6 * min(1.1, t.body["arms"], t.body["legs"] * 1.06));
  const Vec3 root = s.at[0];
  const V3 paw = s.j("LeftPaw");
  s.bone("Tongue", "Jaw", m.h(0, -0.034, 0.055));
  // (where the branch is that it hangs from, and the sprig in its hand: `props`)
  s.bone("Stem", s.names[0], {0, root.y, root.z}).bone("Branch", "Stem", {0, root.y - g / TINY, root.z}).bone("Sprig", "LeftPaw", {paw[0], paw[1], paw[2] + 0.004});
  return s;
}

// ---- four coats ------------------------------------------------------------------------------------------------------------------------------------
/** How far a point is from a line drawn on the face, both seen from the front. */
template <size_t N> double along2(double x, double y, const V2 (&l)[N]) {
  double m = 9;
  for (size_t i = 0; i + 1 < N; i++) {
    const double ax = l[i][0], ay = l[i][1], dx = l[i + 1][0] - ax, dy = l[i + 1][1] - ay, f = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1);
    m = min(m, hypot(x - ax - f * dx, y - ay - f * dy));
  }
  return m;
}
/** What the coats ask about a place of the skin: which part of it, where on the head (in the head's own measure), how far from the eye. */
struct Where {
  bool leg, face, lock, bare;
  double hx, hy, hz, thin, under, eye, sn;
  /** 1 in the middle of an oval on the face, 0 at its edge. */
  double oval(const V3& at, const V3& r) const { return 1 - hyp((hx - at[0]) / r[0], (hy - at[1]) / r[1], (hz - at[2]) / r[2]); }
};
using Colors = Rec<RGB>;
void shaggy(Spot& p, const Colors& c, const Where& o, const QuadJoints& q, const Str& pat, double seed) {
  const RGB &dark = c["dark"], &light = c["light"];
  const bool blond = pat == "blond", arm = p.part == "foreleg";
  // hair as long as a hand in every shade of a dead leaf
  p.mix(dark, 0.5 * edge(cloud(p.x, p.y, p.z, 0.12, seed + 2), 0.53, 0.12)).mix(light, 0.45 * edge(cloud(p.x, p.y, p.z, 0.1, seed + 9), 0.57, 0.1));
  if (pat == "maned" && (p.part == "neck" || (p.part == "trunk" && p.z > q.chest[1] - 0.06) || arm)) p.mix(c["mane"], edge(p.z - (arm ? 0.02 : q.chest[1]) + 0.05 * fringe(p, 14, 3) + (arm ? p.y - q.fore.elbow[0] - 0.06 : 0), 0.0, 0.03));
  if (pat == "patched" && p.part == "trunk") {
    const double d = hyp(p.x / 0.062, (p.z - 0.035) / 0.088) + 0.35 * (cloud(p.x, p.y, p.z, 0.03, 5) - 0.5);
    if (p.round > 0) p.mix(c["patch"], 1 - edge(d, 0.95, 0.12)).mix(dark, 0.95 * (1 - edge(abs(p.x) + 0.006 * (o.thin - 0.5), 0.0085, 0.006)) * (1 - edge(d, 0.9, 0.2))).mix(dark, 0.6 * (1 - edge(abs(d - 1.02), 0.05, 0.05)));
  }
  // what grows in it when nobody combs it and it rains every day
  if (!blond) {
    const double green = (pat == "mossy" ? 0.62 : 0.26) * edge(cloud(p.x, p.y, p.z, 0.11, seed + 31) + 0.16 * p.ny + (o.lock ? 0.05 : 0), 0.52, 0.16) * (o.face ? 0.35 : 1);
    p.mix(c["algae"], green * 0.72).mix(c["moss"], green * 0.4 * edge(noise(p.x, p.y, p.z, 0.02, 7), 0.6, 0.1));
  }
  if (!(o.face || p.part == "neck") || !p.on.empty()) return;
  p.mix(c["mask"], blond ? 0.55 * edge(o.oval({0, -0.002, 0.06}, {0.06, 0.05, 0.06}), 0.1, 0.2) : edge(o.oval({0, 0.002, 0.058}, {0.068, 0.05, 0.056}) + 0.22 * (noise(p.x, p.y, p.z, 0.012, 3) - 0.5), 0.06, 0.1));
  if (!blond) {
    // the bandit's stripe, running down from the eye as if it had been crying since the ice age
    const double d = along2(o.hx, o.hy, {{0.024, 0.012}, {0.038, 0.006}, {0.056, -0.012}, {0.062, -0.03}});
    p.mix(dark, 0.95 * (1 - edge(d + 0.006 * (noise(p.x, p.y, p.z, 0.01, 4) - 0.5), lerp(0.0165, 0.0075, smoothstep(0.034, 0.062, o.hx)), 0.004)) * edge(o.hz, 0.004, 0.01));
    p.mix(dark, 0.6 * edge(o.hy - 0.03 + 0.012 * noise(p.x, p.y, p.z, 0.01, 6), 0.004, 0.012) * edge(o.hz, 0.02, 0.03));
  }
  p.mix(c["nose"], 0.6 * edge(o.oval({0, -0.013, 0.066 + 0.033 * o.sn}, {0.0235, 0.02, 0.02}), 0.05, 0.3));
}
void stuffed(Spot& p, const Colors& c, const Where& o, const QuadJoints& q, double seed) {
  const RGB &dark = c["dark"], &light = c["light"];
  p.mix(dark, 0.35 * edge(cloud(p.x, p.y, p.z, 0.14, seed + 2), 0.55, 0.1) + (p.part == "trunk" ? 0.3 * edge(p.round, 40, 40) : 0));
  p.mix(light, 0.95 * (o.face ? edge(-o.hy - 0.036 + 0.02 * o.thin + 0.3 * max(0.0, 0.03 - o.hz), 0.004, 0.018) : p.part == "neck" || p.part == "trunk" ? edge(-p.round + 36 * (o.thin - 0.5) + 60 * clamp((p.z - 0.05) * 5, -0.6, 0.6), 34, 18) : 0));
  if (o.leg) p.mix(light, 0.6 * edge(-p.nx * p.side, 0.3, 0.3)).mix(dark, 0.3 * (1 - edge(p.y, 0.05, 0.04)));
  if (p.part == "trunk" && p.z < q.hips[1] - 0.02) p.mix(light, 0.85 * spots(p, 0.05, 0.3, 5, 0.1) * edge(-p.z + q.hips[1], 0.05, 0.05));
  if (o.bare) p.mix(light, 0.35 * (1 - edge(o.eye, 0.024, 0.008))).mix(c["pink"], 0.6 * edge(o.oval({0, -0.043, 0.128}, {0.02, 0.013, 0.02}), 0.1, 0.3));
}
void earthy(Spot& p, const Colors& c, const Where& o, double seed) {
  const RGB &dark = c["dark"], &light = c["light"];
  p.mix(dark, 0.45 * edge(cloud(p.x, p.y, p.z, 0.15, seed + 2), 0.52, 0.12)).mix(light, 0.3 * edge(cloud(p.x, p.y, p.z, 0.1, seed + 9), 0.6, 0.1)).mix(light, 0.5 * o.under * (o.leg ? 0 : 1));
  if (o.leg) p.mix(dark, 0.65 * (1 - edge(p.y + 0.02 * o.thin, 0.08, 0.05)));
  if (o.bare) p.mix(dark, 0.45 * edge(o.oval({0, 0.004, 0.17}, {0.05, 0.045, 0.06}), 0.05, 0.4)).mix(light, 0.45 * (1 - edge(abs(o.eye - 0.021), 0.004, 0.006)));
}
void forked(Spot& p, const Colors& c, const Where& o, const Look& m, double seed) {
  const RGB &dark = c["dark"], &light = c["light"];
  p.mix(light, 0.85 * o.under * (o.leg ? 0 : 1)).mix(light, o.leg ? 0.5 * edge(-p.nx * p.side, 0.2, 0.3) : 0).mix(dark, 0.25 * edge(cloud(p.x, p.y, p.z, 0.09, seed + 2), 0.56, 0.1));
  // a stripe down the back that forks over the head and runs into the eyes
  if (p.part == "trunk" || p.part == "neck") p.mix(dark, 0.9 * (1 - edge(abs(p.x) + 0.008 * (o.thin - 0.5), 0.0145, 0.008)) * (p.round > 0 ? 1 : 0));
  if (!o.bare) return;
  p.mix(light, 0.8 * edge(o.hz, 0.03, 0.03)).mix(light, (1 - edge(o.hx, 0.0085, 0.004)) * edge(o.hz, 0.02, 0.02));
  p.mix(dark, 0.92 * (1 - edge(o.eye * (o.hy > 0.012 && o.hx > 0.02 ? 0.86 : 1), 0.0355 + 0.004 * o.thin, 0.005)) * edge(o.hx, 0.0075, 0.003));
  const double up = p.from({m.h(0.028, 0.034, 0.045), m.h(0.022, 0.054, 0.022), m.h(0.008, 0.063, -0.012), m.h(0, 0.062, -0.04)}, true) / m.hs;
  p.mix(dark, 0.9 * (1 - edge(up, 0.0105, 0.005)));
  p.mix(c["pink"], 0.6 * edge(o.oval({0, -0.018, 0.09}, {0.012, 0.012, 0.016}), 0.1, 0.4));
}
void paint(Spot& p, const Colors& c, const Traits& t) {
  const Look& m = lookOf(t);
  const double sn = t.body["snout"];
  p.set(c["coat"]);
  if (p.cut == "mouth") lips(p, smileOf(m, sn).slit);
  if (p.cut == "mouth") return;
  const Form form = m.form;
  const double hs = m.hs, thin = noise(p.x, p.y, p.z, 0.045, 21);
  const V3 H = m.h(0, 0, 0);
  const bool face = p.part == "head" || p.part == "jaw" || p.part == "cheek" || p.part == "snout", lock = p.on == "lock";
  Where o{.leg = p.part == "foreleg" || p.part == "hindleg" || p.part == "foot", .face = face, .lock = lock, .bare = face && p.on.empty(), .hx = abs(p.x) / hs, .hy = (p.y - H[1]) / hs, .hz = (p.z - H[2]) / hs, .thin = thin, .under = p.under(-40 + 20 * thin, 26), .sn = sn};
  o.eye = hyp(o.hx - m.eye[0] / hs, o.hy - (m.eye[1] - H[1]) / hs, o.hz - (m.eye[2] - H[2]) / hs);
  const RGB &dark = c["dark"], &light = c["light"];
  if (form == SLOTH) shaggy(p, c, o, m.q, t.pattern, t.seed);
  else if (form == KOALA) stuffed(p, c, o, m.q, t.seed);
  else if (form == WOMBAT) earthy(p, c, o, t.seed);
  else forked(p, c, o, m, t.seed);
  if (p.on == "ear") p.mix(form == KOALA ? light : dark, form == KOALA ? 0.25 : 0.35);
  if (p.on == "earIn") p.set(c["earIn"]).mix(dark, form == SLOTH ? 0.55 : 0).mix(light, form == KOALA ? 0.5 * edge(cloud(p.x, p.y, p.z, 0.03, 4), 0.5, 0.2) : 0);
  // the pen: long strands on the one, short fur on the others
  const double L = form == SLOTH ? 0.1 * (0.6 + 0.4 * t.body["fur"]) : form == LORIS ? 0.026 : 0.04, G = form == SLOTH ? 0.013 : form == LORIS ? 0.009 : 0.0115, few = o.bare ? 0.45 : 1, len = o.bare ? L * 0.35 : L;
  if (p.on.empty() || lock) p.mix(dark, 0.5 * strokes(p, len, G, 0.42, 1) * few).mix(light, 0.36 * strokes(p, len * 0.9, G * 1.05, 0.3, 6) * few);
  if (form == SLOTH && t.pattern != "blond" && !face) p.mix(c["algae"], 0.45 * strokes(p, L, G * 1.2, t.pattern == "mossy" ? 0.3 : 0.12, 12));
  // the smile, drawn on over the cheek
  if (o.bare) { const Smile g = smileOf(m, sn); p.mix(dark, 0.95 * (1 - edge(p.from(listOf<V3>(g.lip, g.line), true) / hs, 0.0026, 0.0016))); }
}

// ---- what is not skin ------------------------------------------------------------------------------------------------------------------------------
/** The branch it hangs from and a sprig to eat: both of them always there, inside it and as small as a seed, until a clip wants them (`under`, `sprig`). */
void props(Kit& k) {
  constexpr double T = 1 / TINY;
  const auto leafy = [&](const Vec3& at, const Vec3& dir, double len, const Skin& skin) { k.lock(at, dir, {.len = len, .wide = len * 0.24, .thick = 0.13, .droop = 0.22, .skin = skin, .points = 5, .sink = "leaf", .belly = 0.42}); };
  const Vec3 o = v3(k.j("Branch")), j = v3(k.j("Sprig"));
  const Skin s = k.on("Branch"), q = k.on("Sprig");
  const auto P = [&](double x, double y, double z) { return o.clone().add(Vec3(x, y, z).multiplyScalar(T)); };
  const Curve way = curve({P(0.01, -0.02, -0.86), P(0, 0.006, -0.55), P(0, 0, -0.25), P(0, 0, 0), P(0, 0, 0.25), P(0.004, 0.005, 0.55), P(-0.012, -0.012, 0.92)});
  sweep(k.sink("bark"), filled(41, [&](int i) { return way(i / 40.0); }), [](double f) { return BOUGH * T * (1.1 - 0.35 * f) * (1 + 0.05 * sin(f * 47) + 0.07 * pow(max(0.0, sin(f * 21 + 1)), 6)); }, s, {.cols = k.n(12), .caps = true});
  struct Twig { double z, x, y, l; };
  for (const auto& [z, x, y, l] : {Twig{0.66, 0.16, -0.1, 1}, Twig{0.8, -0.13, 0.12, 0.8}, Twig{-0.62, -0.17, 0.09, 1}, Twig{-0.76, 0.1, -0.13, 0.7}}) {
    const Vec3 a = P(0, 0, z), b = P(x * 0.55, y * 0.45, z + 0.09), e = P(x, y, z + 0.17);
    k.spike("bark", {a, b, e}, 0.013 * T, s, {.tip = 0.4, .cols = 7, .steps = 6});
    for (int i = 0; i < 6; i++) leafy(b.clone().lerp(e, 0.2 + 0.16 * i), Vec3(x * 2 + (i % 2 ? 0.8 : -0.8), 0.4 - 0.25 * i, 0.5 + 0.2 * i).normalize(), 0.12 * l * T, s);
  }
  const auto Q = [&](double x, double y, double z) { return j.clone().add(Vec3(x, y, z).multiplyScalar(T)); };
  k.spike("bark", {Q(0, 0.0, -0.05), Q(0, 0.02, 0.05), Q(0.01, 0.05, 0.14)}, 0.006 * T, q, {.tip = 0.4, .cols = 6, .steps = 4});
  for (int i = 0; i < 6; i++) { const double f = i / 5.0; leafy(Q(0.01 * f, 0.012 + 0.036 * f, 0.03 + 0.11 * f), Vec3(i == 5 ? 0 : i % 2 ? 0.9 : -0.9, 0.35, 0.8).normalize(), 0.085 * T, q); }
}
/** Noses: a button, a spoon, a square of rubber, a drop; and the holes in them. */
void nose(Kit& k, const Look& m, double sn) {
  const auto& h = m.h;
  const double hs = m.hs;
  const Skin skull = k.on("Head");
  if (m.form == SLOTH) k.bead("nose", h(0, -0.0065, 0.067 + 0.035 * sn), {0.0205 * hs, 0.0125 * hs, 0.0085 * hs}, skull, {.warp = [](Vec3& p) { p.y -= 0.25 * p.x * p.x; }, .turn = {-12, 0, 0}});
  else if (m.form == KOALA) k.bead("nose", h(0, -0.0085, 0.11), {0.0265 * hs, 0.0375 * hs, 0.018 * hs}, skull, {.rows = 12, .cols = 18, .warp = [](Vec3& p) { p.x *= 1 - 0.18 * p.y; }, .turn = {-14, 0, 0}});
  else if (m.form == WOMBAT) k.bead("nose", h(0, 0.008, 0.144 + 0.026 * sn), {0.0315 * hs, 0.0205 * hs, 0.013 * hs}, skull, {.rows = 10, .cols = 16, .warp = [](Vec3& p) { p.y -= 0.22 * p.x * p.x; }, .turn = {-22, 0, 0}});
  else k.bead("nose", h(0, -0.0145, 0.076 + 0.024 * sn), {0.0085 * hs, 0.0062 * hs, 0.0055 * hs}, skull);
  const V3 holes[] = {h(0.0078, -0.0105, 0.0752 + 0.035 * sn), h(0.0125, -0.034, 0.122), h(0.0135, 0.002, 0.155 + 0.026 * sn), h(0.0036, -0.0165, 0.081 + 0.024 * sn)};
  constexpr double wide[] = {0.0032, 0.0046, 0.0052, 0.0016};
  const V3& at = holes[m.form];
  const double r = wide[m.form] * hs;
  k.sides([&](int s) { k.bead("pupil", {at[0] * s, at[1], at[2]}, {r * 1.2, r, r * 0.8}, skull, {.rows = 5, .cols = 8}); });
}
void ears(Kit& k, const Look& m) {
  const Form form = m.form;
  const double hs = m.hs, big = k.b("ears");
  const Vec3 r = v3(m.q.ear[0]), d = v3(m.q.ear[1]).sub(r);
  const auto E = [&](double f) { return r.clone().addScaledVector(d, f * big).toArray(); };
  constexpr double widest[] = {0.013, 0.05, 0.026, 0.019};
  const double wide = widest[form];
  k.ear({
    .line = {E(-0.2), E(0.45), E(1)}, .face = form == KOALA ? V3{0.25, -0.05, 1} : V3{0.5, 0.05, 1},
    .wide = [=](double v) { return wide * hs * big * pow(sin(PI * (form == WOMBAT ? 0.26 + 0.7 * v : 0.2 + 0.72 * v)), 0.5); }, .cup = form == KOALA ? 0.4 : 0.6, .thick = (form == KOALA ? 0.015 : 0.007) * hs,
  });
  // (saucers with the stuffing coming out)
  if (form != KOALA) return;
  const V3 c = E(0.52);
  const double R = 0.044 * hs * big;
  k.sides([&](int s, const Str& side) {
    const Skin skin = k.on(side + "Ear");
    for (int i = 0; i < 46; i++) {
      const double g = -150 + 230 * hash(i * 3.3 + s), f = i % 3 ? 0.92 : 0.25 + 0.6 * hash(i * 7.7), q = g * DEG;
      const Vec3 a((c[0] + cos(q) * R * f) * s, c[1] + sin(q) * R * f, c[2] + 0.012 * hs * f + 0.004);
      k.lock(a, Vec3(s * cos(q), sin(q) - 0.45, 0.35 + 0.5 * (1 - f)), {.len = 0.03 * hs * big * (0.7 + 0.6 * hash(i)), .wide = 0.008 * hs, .droop = 0.25, .skin = skin, .sink = "tuft"});
    }
  });
}
void teeth(Kit& k, const Look& m, double sn) {
  const auto& h = m.h;
  const double hs = m.hs;
  const Form form = m.form;
  const Skin skull = k.on("Head"), jaw = k.on("Jaw");
  constexpr V2 tongue[] = {{-0.031, 0.058}, {-0.057, 0.082}, {-0.052, 0.112}, {-0.0335, 0.06}};
  k.bead("tongue", h(0, tongue[form][0], tongue[form][1]), {0.013 * hs, 0.004 * hs, 0.022 * hs}, jaw, {.rows = 6, .cols = 10});
  if (form == SLOTH) {
    const double z = 0.044 + 0.022 * sn;
    k.sides([&](int s) {
      k.spike("tooth", {h(0.016 * s, -0.02, z), h(0.0165 * s, -0.0285, z + 0.002)}, 0.0032 * hs, skull, {.cols = 6, .steps = 2});
      k.spike("tooth", {h(0.0135 * s, -0.036, z + 0.003), h(0.014 * s, -0.0275, z + 0.004)}, 0.003 * hs, jaw, {.cols = 6, .steps = 2});
    });
  } else if (form != LORIS) {
    const double z = form == WOMBAT ? 0.148 : 0.088, y = form == WOMBAT ? -0.034 : -0.042;
    k.sides([&](int s) {
      k.spike("tooth", {h(0.0055 * s, y, z), h(0.0055 * s, y - 0.015, z + 0.003)}, 0.0052 * hs, skull, {.tip = 0.7, .cols = 7, .steps = 2});
      k.spike("tooth", {h(0.005 * s, y - 0.026, z), h(0.005 * s, y - 0.012, z + 0.001)}, 0.0048 * hs, jaw, {.tip = 0.7, .cols = 7, .steps = 2});
    });
  }
}
/** What they hold on with. */
void hooks(Kit& k, Form form) {
  const double cw = k.b("claws");
  for (const bool fore : {true, false}) {
    const Str foot = fore ? "Paw" : "Toe";
    const V3 j = k.j("Left" + foot);
    const double x = j[0], z = j[2];
    if (form == SLOTH) {
      const int n = fore && k.opt("claws") == "two" ? 2 : 3;
      const double gap = n == 2 ? 0.017 : 0.0145;
      k.sides([&](int s, const Str& side) {
        const Skin skin = k.on(side + foot);
        for (int i = 0; i < n; i++) {
          const double o = (i - (n - 1) / 2.0) * gap;
          k.spike("claw", {{x * s + o, 0.022, z + 0.006}, {x * s + o * 1.15, 0.036, z + 0.006 + 0.036 * cw}, {x * s + o * 1.2, 0.034, z + 0.006 + 0.072 * cw}, {x * s + o * 1.2, 0.008, z + 0.006 + 0.1 * cw}}, 0.0088, skin, {.tip = 0.16, .cols = 8, .steps = 8});
        }
      });
    } else if (form != LORIS) {
      const double w = form == KOALA ? 0.022 : 0.026, l = form == KOALA ? 0.03 : 0.036;
      k.claws(foot, mapped(Doubles{-1, -0.36, 0.36, 1}, [&](double i) { return V3{x + i * w, form == KOALA ? 0.017 : 0.0165, z + 0.034 - 0.008 * i * i}; }), l * cw * (fore ? 1 : 0.75), 0.0062, {.drop = 0.42});
    }
  }
}
/** The coat: hair that hangs in strings. */
void hair(Kit& k, const Look& m) {
  const double fur = k.b("fur"), ground = k.b("tail") > 3 ? 1.35 : 1, chest = k.j("Chest")[2] + 0.02, brow = m.h(0, 0, 0.044)[2];
  const ShagOptions o{.len = 0.082 * (0.45 + 0.55 * fur), .wide = 0.0155 * ground, .thick = 0.3, .droop = 0.2, .gap = 0.0315 * ground, .rise = 0.2, .seed = 3, .vary = 0.7};
  k.shag([](const ShagAt& p) { return p.part == "foreleg" ? (p.s > 0.12 && p.s < 0.74 ? 0.8 : 0) : p.part == "hindleg" ? (p.s < 0.62 ? 0.7 : 0) : 0; }, o);
  // (on its back it lies nearly level, so that it looks right on whichever side is up)
  ShagOptions back = o;
  back.rise = 0.27;
  back.way = [=](const Vec3& p, const Vec3& n) { return n.z > 0.25 || p.z > chest ? Vec3(p.x * 5, -1, -0.12) : n.y > -0.2 ? Vec3(p.x * 3, -0.35, -1) : Vec3(p.x * 2, -1, -0.5); };
  k.shag([](const ShagAt& p) { return p.part == "trunk" ? (p.y > 0.09 ? 1 : 0.5) : p.part == "neck" ? 1 : 0; }, back);
  // a bowl cut, from the brow back
  ShagOptions bowl = o;
  bowl.gap *= 0.72, bowl.len *= 0.62, bowl.wide *= 0.85, bowl.rise = 0.12, bowl.seed = 8;
  bowl.way = [](const Vec3& p, const Vec3& n) { return Vec3(p.x * 5, n.y > 0.5 ? -0.05 : -0.7, -1); };
  k.shag([=](const ShagAt& p) { return p.part == "head" && p.z < brow ? 1 : 0; }, bowl);
}
void parts(Kit& k) {
  const Look& m = lookOf(k.traits);
  const Form form = m.form;
  const auto& h = m.h;
  const double hs = m.hs, sn = k.b("snout"), fur = k.b("fur"), r = eyeR(form) * hs * k.b("eyes");
  if (form == SLOTH) k.eye({.at = m.eye, .r = r, .dir = {0.45, 0.02, 1}, .iris = 0.92, .pupil = 0.5, .lid = 26, .slant = 12});
  else if (form == KOALA) k.eye({.at = m.eye, .r = r, .dir = {0.55, 0, 1}, .iris = 0.78, .pupil = 0.45, .shape = "slit", .lid = 22, .slant = 4});
  else if (form == WOMBAT) k.eye({.at = m.eye, .r = r, .dir = {0.75, 0.05, 1}, .iris = 0.95, .pupil = 0.5, .lid = 20, .slant = 6});
  else k.eye({.at = m.eye, .r = r, .dir = {0.34, 0.05, 1}, .iris = 0.86, .pupil = 0.56, .lid = 8, .slant = 4, .rim = 0.12, .glint = 0.3});
  nose(k, m, sn);
  ears(k, m);
  teeth(k, m, sn);
  hooks(k, form);
  if (fur > 0.05 && form == SLOTH) hair(k, m);
  if (form == KOALA) k.shag([](const ShagAt& p) { return (p.part == "neck" && p.round < -20) || (p.part == "trunk" && p.z > 0.05 && p.round < -30) ? 0.9 : 0; }, {.len = 0.036 * (0.5 + 0.5 * fur), .wide = 0.0115, .gap = 0.021, .rise = 0.3, .seed = 4});
  if (form == WOMBAT || form == KOALA) {
    const Skin skull = k.on("Head");
    const V3 at = form == WOMBAT ? V3{0.044, -0.012, 0.132} : V3{0.034, -0.032, 0.1};
    k.sides([&](int s) {
      for (int i = 0; i < 7; i++) { const Vec3 a = v3(h(at[0] * s, at[1] - 0.005 * (i % 3), at[2] - 0.006 * (i / 3))); k.spike("whisker", {a, a.clone().add(Vec3(s * 0.05, -0.008 + 0.008 * (i % 3), 0.012 - 0.01 * i).multiplyScalar(hs))}, 0.0007 * hs, skull, {.cols = 3, .steps = 3}); }
    });
  }
  props(k);
  const V3 muzzle[] = {h(0, -0.022, 0.072 + 0.036 * sn), h(0, -0.04, 0.125), h(0, -0.018, 0.16 + 0.026 * sn), h(0, -0.024, 0.08 + 0.024 * sn)};
  remember(k, muzzle[form]);
}

// ---- how they go -----------------------------------------------------------------------------------------------------------------------------------
Named<Gait> crawling() {
  return {
    {"walk", {.time = 2.7, .stride = 1.2, .down = 0.76, .beats = {{"HL", 0}, {"FL", 0.24}, {"HR", 0.5}, {"FR", 0.74}}, .lift = {0.2, 0.12}, .ahead = {0.22, 0}, .flex = {30, 10}, .curl = 30, .tip = 14, .out = 0.16, .carry = -0.33, .bob = {.much = 0.02, .times = 2, .at = 0.1}, .sway = 0.06, .roll = 5, .bend = 12, .nod = {.much = 3, .times = 2, .at = 0.05}}},
    {"trot", {.time = 1.9, .stride = 1.3, .down = 0.7, .beats = {{"HL", 0}, {"FR", 0.06}, {"HR", 0.5}, {"FL", 0.56}}, .lift = {0.22, 0.14}, .ahead = {0.22, 0}, .flex = {34, 12}, .curl = 30, .tip = 16, .out = 0.16, .carry = -0.3, .bob = {.much = 0.03, .times = 2, .at = 0.4}, .sway = 0.06, .roll = 5, .bend = 11}},
    {"gallop", {.time = 1.35, .stride = 1.5, .down = 0.62, .beats = {{"HL", 0}, {"FR", 0.08}, {"HR", 0.5}, {"FL", 0.58}}, .lift = {0.26, 0.16}, .ahead = {0.24, 0}, .flex = {38, 14}, .curl = 34, .tip = 20, .out = 0.16, .carry = -0.28, .bob = {.much = 0.04, .times = 2, .at = 0.4}, .pitch = {.much = 0, .at = 0}, .arch = {.much = 0, .at = 0}, .sway = 0.06, .roll = 6, .bend = 13, .nod = {.much = 5, .times = 2, .at = 0.1}}},
    {"stalk", {.time = 3.6, .stride = 0.95, .down = 0.8, .lift = {0.2, 0.12}, .ahead = {0.22, 0}, .out = 0.16, .carry = -0.36, .sway = 0.05, .roll = 4, .bend = 10}},
    {"climb", {.time = 2.9, .stride = 0.95, .down = 0.76, .beats = {{"HL", 0}, {"FL", 0.25}, {"HR", 0.5}, {"FR", 0.75}}, .lift = 0.1}},
  };
}
/** On four feet like other people; and what one of them does otherwise at a walk and a gallop. */
Named<Gait> trotting(const Gait& walk = {}, const Gait& gallop = {}) {
  Named<Gait> all{
    {"walk", {.time = 1.25, .stride = 1.3, .down = 0.66, .beats = {{"HL", 0}, {"FL", 0.24}, {"HR", 0.5}, {"FR", 0.74}}, .lift = {0.15, 0.13}, .ahead = {0, 0}, .flex = {46, 18}, .curl = 34, .tip = 24, .out = 0, .carry = 0, .bob = {.much = 0.02, .times = 2, .at = 0.1}, .sway = 0.06, .roll = 4, .bend = 6}},
    {"trot", {.time = 0.8, .stride = 1.8, .down = 0.46, .lift = {0.22, 0.18}, .ahead = {0, 0}, .flex = {60, 24}, .out = 0, .carry = -0.02, .bob = {.much = 0.05, .times = 2, .at = 0.46}, .sway = 0.03, .roll = 3, .bend = 3}},
    {"gallop", {.time = 0.5, .stride = 3, .down = 0.28, .beats = {{"HL", 0}, {"HR", 0.08}, {"FR", 0.46}, {"FL", 0.54}}, .lift = {0.34, 0.3}, .ahead = {0.04, 0.1}, .flex = {66, 36}, .curl = 60, .tip = 40, .out = 0, .carry = -0.04, .bob = {.much = 0.09, .times = 1, .at = 0.88}, .pitch = {.much = 9, .at = 0.14}, .arch = {.much = 20, .at = 0.93}, .sway = 0, .roll = 1, .bend = 0}},
    {"stalk", {.time = 2, .stride = 1, .down = 0.74, .ahead = {0, 0}, .out = 0, .carry = -0.16}},
  };
  all["walk"].take(walk);
  all["gallop"].take(gallop);
  return all;
}

using A = ClipContext;
Form formOf(const A& a) { return formOf(a.options); }
/** The branch is this many leg lengths over the ground. */
constexpr double HIGH = 3.4;
constexpr Vec3 IX{1, 0, 0};
Quat turnOf(const APose& p) {
  Quat q, t;
  return q.premultiply(t.setFromAxisAngle(AHEAD, p.roll * DEG)).premultiply(t.setFromAxisAngle(IX, -p.up * DEG)).premultiply(t.setFromAxisAngle(UP, p.left * DEG));
}
struct Bough { V3 at; bool upright = false; double near = 1, thick = 1; };
/** The body hung from (or held against) a branch whose middle is at `at` leg lengths: however it is turned, the branch stays where it is. `near` 1 is as far off as it hangs. Gives the branch's place in units. */
Vec3 under(APose& p, const A& a, const Bough& o) {
  const Skel& s = p.skel;
  const Vec3 &root = s.at[0], at = Vec3(o.at).multiplyScalar(a.L);
  Quat R = turnOf(p);
  const Vec3 pos = at.clone().sub(s.where("Branch").clone().sub(root).multiplyScalar(TINY * o.near).applyQuaternion(R));
  p.x = pos.x / a.L;
  p.y = (pos.y - root.y) / a.L;
  p.z = (pos.z - root.z) / a.L;
  p.through = true;
  const Str* branch = a.options.find("branch");
  if (!branch || *branch != "none") {
    const double n = TINY * o.near, t = o.thick / o.near;
    p.scales.set("Stem", {n, n, n});
    p.scales.set("Branch", {t, t, 1 / o.near});
  }
  p.turns.set("Branch", R.invert().multiply(Quat().setFromAxisAngle(IX, o.upright ? -PI / 2 : 0)));
  return at;
}
int sideOf(std::string_view id) { return id[1] == 'L' ? 1 : -1; }
/** A foot hooked over the branch, `z` units along it, and `o` off that: out, up, ahead. */
void hook(APose& p, const A& a, std::string_view id, const Vec3& at, double z, const V3& o = {}) {
  const bool thumb = formOf(a) == LORIS;
  const int g = sideOf(id);
  reach(p, a, id, Vec3(at.x + g * ((thumb ? 0.02 : 0.03) + o[0]), at.y + BOUGH + 0.016 + o[1], at.z + z + o[2]), 1, {.flat = 1, .tip = 10, .splay = 12, .toe = thumb ? -62 : -84});
}
/** Where along the branch each foot holds on. */
constexpr std::pair<std::string_view, double> HOLD[] = {{"FL", 0.2}, {"FR", 0.135}, {"HL", -0.115}, {"HR", -0.175}};
struct Hanging { double sway = 3, look = 0; std::string_view free; double left = 0, nod = 0; };
/** Hung by all four, its back to the ground. The head may be turned right way up, `look` 0 to 1. */
Vec3 hanging(APose& p, const A& a, double u, const Hanging& o = {}) {
  carried(p, a);
  const double l = o.look;
  p.roll = 180 + o.sway * wave(u);
  p.spine({.arch = 17 + 1.6 * wave(u * 2)}).hips(16).tail({.up = 20});
  p.neck({.up = lerp(16, 34, l) + o.nod, .left = o.left * 0.5, .tilt = 104 * l}).head({.up = lerp(14, 6, l), .left = o.left * 0.5, .tilt = 66 * l});
  const Vec3 at = under(p, a, {.at = {0, HIGH, 0}});
  for (const auto& [id, z] : HOLD) if (id != o.free) hook(p, a, id, at, z);
  return at;
}
/** One foot laid round a trunk, `y` units up it and `off` from it. */
void clasp(APose& p, const A& a, std::string_view id, const Vec3& at, double y, double off = 0) {
  const bool fore = id[0] == 'F';
  reach(p, a, id, Vec3(at.x + sideOf(id) * (0.066 + off), at.y + y, at.z + (fore ? 0.02 : -0.02) - off), 1, {.flat = 0, .curl = fore ? 26 : 10, .splay = fore ? 26 : 34});
}
/** Upright with its belly against a trunk and its arms round it, `y` leg lengths up. */
Vec3 hugging(APose& p, const A& a, double y, double u) {
  carried(p, a);
  p.up += 80;
  p.spine({.arch = 12 + 1.4 * wave(u)}).hips(18).tail({.up = 50});
  p.neck({.up = -34}).head({.up = -34});
  const Vec3 at = under(p, a, {.at = {0, y, 0.2 / a.L}, .upright = true, .near = 0.8, .thick = 2});
  for (const auto& [id, z] : HOLD) clasp(p, a, id, at, z > 0 ? 0.17 : -0.2);
  return at;
}
/** Where its mouth is, in units. */
Vec3 mouthAt(const APose& p, const A& a) { return Now(p, a).at("Head", p.skel.where("Head").clone().add(Vec3(0, -0.03, 0.13))); }
/** `squat`; one with a tail like a third leg sits in front of it, not on it. */
void rump(APose& p, const A& a, double k, const Squat& o) {
  squat(p, a, k, o);
  if (a.body["tail"] <= 3) return;
  p.tail({.up = 12 * k});
  p.y += (0.05 * k + 0.18 * max(0.0, k * (1 - k))) / a.L;
}
/** On its rump like a person on a sofa, its hands on its knees or where `own` has them. */
void seated(APose& p, const A& a, double k, const Fn<V3(int g)>& own = {}) {
  rump(p, a, k, {.up = 62, .arch = 24, .out = 0.2, .splay = 36, .feet = 0.36});
  hands(p, a, k, {.ahead = 0.62, .up = -0.74, .apart = 0.34, .curl = 30, .splay = 16}, own);
}
void sprig(APose& p, double k) { const double n = max(0.6, TINY * k); p.scales.set("Sprig", {n, n, n}); }
/** One of those that hang all day. */
bool lazy(const A& a) { return formOf(a) == SLOTH && a.body["tail"] < 3; }
/** Propped on its arms with its rump on the ground, which is how it gets through a day down here. */
void propped(APose& p, double k, double up = 15, double down = 0.36) {
  p.y -= down * k;
  p.up += up * k;
  p.spine({.arch = 8 * k}).hips(12 * k);
  p.shift("F", {.out = 0.14 * k, .ahead = 0.22 * k});
  p.shift("H", {.out = 0.12 * k, .ahead = 0.12 * k, .splay = 20 * k});
  p.leg("H", {.lay = 0.8 * k});
}
OwnClips clips() {
  return tidied({
    {"Idle", clip("Prop itself up and smile", "stand", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const Form f = formOf(a);
      const bool still = lazy(a);
      if (still) propped(p, 1);
      else if (f == KOALA) { propped(p, 1, 34, 0.5); p.neck({.up = -16}).head({.up = -22}); }
      else if (f == LORIS) p.y -= 0.12;
      const double s = wave(u);
      p.breathe(u * 2, 1.2);
      // (its head goes round slowly, and further than one expects)
      p.neck({.up = (still ? -4 : 0) + 3 * wave(u + 0.2), .left = (still ? 34 : 8) * s, .tilt = 7 * wave(u + 0.25)}).head({.left = (still ? 26 : 8) * wave(u - 0.03), .tilt = (still ? 13 : 4) * wave(u + 0.22)});
      p.x += 0.02 * s;
      p.blink(keys(t, {{0, 0.12}, {1.1, 0.12}, {1.5, 1}, {2, 0.15}, {3.6, 0.1}, {4, 1}, {4.7, 0.3}, {6, 0.12}}) * (still ? 1 : 0.4)).ears({.turn = 14 * hold(t, 2.4, 2.6, 3.2, 3.5)}, 'L');
    })},
    {"Canter", std::nullopt},
    {"Jump", std::nullopt},
    {"Call", clip("Call", "voice", 2, false, [](APose& p, double t, double, const A& a) {
      const Form f = formOf(a);
      carried(p, a);
      if (f == KOALA) {
        // from a pillow of an animal the roar of a bull: in through the nose, out through the floor
        const double k = hold(t, 0.1, 0.5, 1.6, 1.95), b = hold(t, 0.6, 0.7, 1.6, 1.75), r = wave(t * 5);
        p.up += 8 * k;
        p.y -= 0.04 * k;
        p.neck({.up = 24 * k}).head({.up = 22 * k + 3 * b * r});
        p.jaw(21 * b + 5 * b * r).spine({.arch = -7 * hold(t, 0.1, 0.5, 0.55, 0.8) + 7 * b + 3 * b * r}).ears({.back = 16 * k}).blink(0.6 * b);
      } else if (f == WOMBAT) {
        double h = 0;
        for (const double s : {0.35, 0.8, 1.25}) h += hold(t, s, s + 0.07, s + 0.12, s + 0.34);
        const double k = hold(t, 0, 0.3, 1.5, 1.9);
        p.neck({.up = 6 * k}).head({.up = 9 * k + 7 * h});
        p.z += 0.05 * h;
        p.jaw(20 * h).spine({.arch = 7 * h}).ears({.back = 24 * h}).blink(0.4 * h);
      } else if (f == LORIS) {
        double h = 0;
        for (const double s : {0.3, 0.52, 0.74, 1.05, 1.27}) h += hold(t, s, s + 0.05, s + 0.08, s + 0.18);
        const double k = hold(t, 0, 0.25, 1.5, 1.9);
        p.neck({.up = 12 * k}).head({.up = 8 * k + 3 * h, .tilt = 8 * k * wave(t * 0.6)}).jaw(19 * h).ears({.back = 14 * h}).spine({.arch = 5 * k});
      } else {
        // one long thin whistle, up and then down again: ah-eee
        const double k = hold(t, 0.15, 0.6, 1.4, 1.85), w = hold(t, 0.5, 0.65, 1.35, 1.55);
        propped(p, 1);
        p.neck({.up = 26 * k}).head({.up = 24 * k, .tilt = 7 * k}).jaw(15 * w).blink(0.75 * k + 0.12 * (1 - k)).spine({.arch = -5 * k});
      }
    }, {.marks = {{"call", 0.6}}})},
    {"SitDown", clip("Sit down", "rest", 1.5, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      seated(p, a, keys(t, {{0, 0}, {1.2, 1.03}, {1.5, 1}}));
    }, {.into = "Sit"})},
    {"Sit", clip("Sit like a person", "rest", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.x += 0.02 * wave(u);
      seated(p, a, 1);
      p.neck({.up = 2 * wave(u * 2), .left = 16 * wave(u)}).head({.left = 15 * wave(u - 0.03), .tilt = 9 * wave(u + 0.2)});
      p.ears({.turn = 14 * hold(t, 2, 2.2, 2.9, 3.2)}, 'L').blink(keys(t, {{0, 0.1}, {2, 0.1}, {2.4, 1}, {3, 0.2}, {5, 0.1}, {5.3, 1}, {5.7, 0.1}, {6, 0.1}}));
    })},
    {"StandUp", clip("Get up from sitting", "rest", 1.5, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      seated(p, a, keys(t, {{0, 1}, {1.2, -0.02}, {1.5, 0}}));
    }, {.into = "Idle"})},
    {"Yawn", clip("Yawn", "voice", 3, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      if (lazy(a)) propped(p, 1);
      const double k = hold(t, 0.3, 1.2, 1.9, 2.7), o = hold(t, 0.5, 1.2, 1.9, 2.3);
      p.neck({.up = 18 * k, .left = 16 * k}).head({.up = 18 * k, .tilt = 12 * k}).jaw(34 * o).turn("Tongue", -14 * o);
      p.blink(hold(t, 0.6, 1.1, 2, 2.6)).ears({.back = 20 * k}).breathe(0.25 * k, 2.4);
    })},

    // (joy and anger look much alike, and take as long: both arms up)
    {"Happy", clip("Happy", "feel", 3, true, [](APose& p, double t, double u, const A& a) {
      if (!lazy(a)) return QUADRUPED()["Happy"].fn(p, u * 1.6, u, a);
      carried(p, a);
      const double s = 0.5 - 0.5 * cos(TAU * u);
      seated(p, a, 1, [&](int g) { return V3{0.08 * s, 0.62 * s + 0.1 * wave(u * 2 + (g > 0 ? 0 : 0.5)) * s, 0.3 * s}; });
      p.neck({.up = 8 * s, .tilt = 8 * wave(u)}).head({.up = 8 * s, .tilt = 10 * wave(u - 0.04)}).jaw(9 * s).blink(0.15 + 0.7 * hold(t, 1, 1.4, 1.8, 2.3));
    })},
    {"Threaten", clip("Threaten", "fight", 2.4, true, [](APose& p, double, double u, const A& a) {
      if (!lazy(a) && formOf(a) != LORIS) return QUADRUPED()["Threaten"].fn(p, u * 2, u, a);
      carried(p, a);
      seated(p, a, 1, [&](int g) { return V3{0.02, 0.86 + 0.05 * wave(u * 2 + 0.1 * g), 0.3 + 0.05 * wave(u * 2)}; });
      p.neck({.up = -5, .left = 7 * wave(u)}).head({.up = 2, .left = 7 * wave(u - 0.04)}).jaw(17 + 4 * wave(u * 3)).ears({.back = 26}).blink(0.2);
    })},

    {"Hang", clip("Hang from a branch (3.4 leg lengths up)", "tricks", 6, true, [](APose& p, double t, double u, const A& a) {
      const double k = keys(t, {{0, 1}, {1.6, 1}, {2.9, 0.1}, {3.6, 0.1}, {5, 1}, {6, 1}});
      hanging(p, a, u, {.look = k, .left = 26 * wave(u + 0.1), .nod = 3 * wave(u * 2)});
      p.blink(keys(t, {{0, 0.1}, {1.2, 0.1}, {1.5, 1}, {2, 0.2}, {4.8, 0.2}, {5.1, 1}, {5.5, 0.1}, {6, 0.1}}));
    })},
    {"ClimbAlong", clip("Climb along under the branch", "tricks", "climb", true, [](APose& p, double, double u, const A& a) {
      const Gait& g = a.gaits["climb"];
      const double half = (g.stride * g.down * a.L) / 2;
      hanging(p, a, 0, {.look = 0.12, .left = 12 * wave(u)});
      p.roll += 3.5 * wave(u);
      p.spine({.left = 9 * cos(TAU * u)});
      const Vec3 at = under(p, a, {.at = {0, HIGH, 0}});
      for (const auto& [id, z] : HOLD) {
        const double* beat = g.beats.find(id);
        const double v = u - (beat ? *beat : 0), f = v - floor(v), mid = z > 0 ? 0.19 : -0.15;
        if (f < g.down) { hook(p, a, id, at, mid + half * (1 - (2 * f) / g.down)); continue; }
        // let go, down and out past the other, and laid over the branch again
        const double e = (f - g.down) / (1 - g.down), up = sin(PI * e);
        hook(p, a, id, at, mid + half * (2 * smoothstep(0, 1, e) - 1), {0.035 * up, -0.06 * up, 0});
        p.leg(id, {.tip = 10 + 34 * up});
      }
      tidy(p, a, false);
    })},
    {"HangSleep", clip("Sleep hanging", "rest", 6, true, [](APose& p, double, double u, const A& a) {
      hanging(p, a, u, {.sway = 2});
      // (the chin on the chest, and the whole of it a lichen)
      p.neck({.up = -74, .tilt = 6 * wave(u)}).head({.up = -40}).spine({.arch = 8}).breathe(u, 2.4).blink(1);
    })},
    {"ReachLeaf", clip("Reach for a leaf and eat it, hanging", "eat", 6, false, [](APose& p, double t, double, const A& a) {
      const double go = ramp(t, 0.4, 1.7), take = ramp(t, 2.1, 3.3), home = ramp(t, 4.9, 5.8), out = hold(t, 0.4, 1.7, 2.2, 3.2), eat = hold(t, 3.1, 3.4, 4.7, 5);
      const Vec3 at = hanging(p, a, 0, {.look = 0.12, .free = "FL", .left = 10 * out, .nod = 10 * ramp(t, 2.2, 3.3) * (1 - home)});
      p.neck({.up = -12 * out});
      p.jaw(10 * eat * (0.5 + 0.5 * wave(t * 2.4)) + 14 * hold(t, 2.9, 3.1, 3.2, 3.4));
      const Vec3 from(at.x + 0.03, at.y + BOUGH + 0.016, at.z + HOLD[0].second), leaf(at.x + 0.09, at.y - 0.05, at.z + 0.53), mouth = mouthAt(p, a).add(Vec3(0.035, 0.085 + 0.012 * eat * wave(t * 2.4), 0.02));
      const Vec3 to = from.clone().lerp(leaf, go).lerp(mouth, take).lerp(from, home).add(Vec3(0.05, -0.05, 0).multiplyScalar(hold(t, 0.4, 1, 1.1, 1.8) + hold(t, 4.9, 5.3, 5.4, 5.9)));
      const double held = max(1 - ramp(t, 0.4, 0.8), ramp(t, 5.4, 5.8));
      reach(p, a, "FL", to, 1, {.flat = held, .tip = 10 * held, .curl = 24 * (1 - held), .splay = 14, .toe = -84 * held});
      sprig(p, ramp(t, 2, 2.12) * (1 - ramp(t, 4.3, 4.8)));
      tidy(p, a, false);
      p.blink(0.15 + 0.6 * eat);
    }, {.into = "Hang", .marks = {{"pick", 2.05}, {"bite", 3.2}}})},
    {"WaveSlowly", clip("Wave, hanging", "tricks", 4, true, [](APose& p, double t, double u, const A& a) {
      hanging(p, a, u, {.look = 1, .free = "FL", .left = 20});
      const Vec3 sh = Now(p, a).at("LeftUpperArm");
      const double w = (16 + 24 * wave(u * 2)) * DEG, r = 0.33;
      reach(p, a, "FL", Vec3(sh.x + cos(w) * r * 0.86, sh.y + sin(w) * r, sh.z + 0.1), 1, {.flat = 0, .curl = -20 - 26 * wave(u * 2 - 0.12), .splay = 10});
      tidy(p, a, false);
      p.blink(keys(t, {{0, 0.1}, {2, 0.1}, {2.4, 1}, {2.9, 0.1}, {4, 0.1}})).jaw(3);
    })},
    {"HugTree", clip("Hug a tree", "tricks", 6, true, [](APose& p, double t, double u, const A& a) {
      hugging(p, a, 1.75, u * 2);
      p.neck({.left = 24 * wave(u)}).head({.left = 26 * wave(u - 0.03), .tilt = 8 * wave(u + 0.2)});
      p.blink(blinks(t, 1.1, 3.2, 3.5, 5.1)).ears({.turn = 16 * hold(t, 1.8, 2, 2.6, 2.9)}, 'R');
    })},
    {"TreeSleep", clip("Sleep against a tree", "rest", 5, true, [](APose& p, double, double u, const A& a) {
      hugging(p, a, 1.75, u);
      p.neck({.up = 8, .left = 26}).head({.up = 6, .left = 34, .tilt = 20}).breathe(u, 2.4).blink(1);
    })},
    {"ClimbUp", clip("Climb up a tree", "tricks", 2.2, true, [](APose& p, double, double u, const A& a) {
      const Vec3 at = hugging(p, a, 1.75 + 0.05 * wave(u * 2), 0);
      constexpr double half = 0.075;
      p.neck({.up = 20, .left = 7 * wave(u)}).spine({.left = 9 * wave(u)});
      for (const auto& [id, b] : {std::pair("FL", 0.0), std::pair("HR", 0.12), std::pair("FR", 0.5), std::pair("HL", 0.62)}) {
        const double v = u - b, f = v - floor(v), mid = id[0] == 'F' ? 0.17 : -0.2, e = (f - 0.7) / 0.3;
        if (f < 0.7) clasp(p, a, id, at, mid + half * (1 - (2 * f) / 0.7));
        else clasp(p, a, id, at, mid + half * (2 * smoothstep(0, 1, e) - 1), 0.05 * sin(PI * e));
      }
    })},
    {"MunchLeaf", clip("Sit and munch a sprig", "eat", 4, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      rump(p, a, 1, {.up = 62, .arch = 26, .out = 0.2, .splay = 36, .feet = 0.36});
      p.neck({.up = -6, .left = 5 * wave(u)}).head({.up = -4, .left = 6 * wave(u), .tilt = 7 * wave(u + 0.2)});
      const double bite = 0.5 + 0.5 * wave(u * 2);
      const Vec3 m = mouthAt(p, a);
      p.jaw(5 + 6 * (0.5 + 0.5 * wave(u * 10)) + 6 * bite).turn("Jaw", 0, 3 * wave(u * 5)).blink(0.35 + 0.3 * wave(u * 2));
      reach(p, a, "FL", Vec3(m.x + 0.03, m.y - 0.035 - 0.05 * (1 - bite), m.z + 0.03 + 0.03 * (1 - bite)), 1, {.flat = 0, .curl = 16, .splay = 16});
      reach(p, a, "FR", Vec3(m.x - 0.045, m.y - 0.07 - 0.05 * (1 - bite), m.z + 0.02 + 0.03 * (1 - bite)), 1, {.flat = 0, .curl = 40, .splay = 16});
      sprig(p, 1);
      p.ears({.back = 5 * wave(u * 5)});
    })},
    {"Scratch", clip("Scratch slowly", "feel", 3, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      rump(p, a, 1, {.up = 60, .arch = 26, .out = 0.22, .splay = 38, .feet = 0.36});
      const double s = u * 5;
      p.neck({.up = 8, .left = -10}).head({.up = 9 + 2 * wave(s), .tilt = -9});
      hands(p, a, 1, {.ahead = 0.5, .up = -0.75, .apart = 0.36, .curl = 30, .splay = 16});
      reach(p, a, "FL", Now(p, a).at("Body").add(Vec3(0.05, 0.02 + 0.05 * wave(s), 0.155 - 0.02 * abs(wave(s / 2)))), 1, {.flat = 0, .curl = 34 + 14 * wave(s), .splay = 24});
      p.blink(0.8 + 0.15 * wave(u)).jaw(1).leg("HL", {.up = 0.06 + 0.05 * wave(s), .tip = 10});
    })},
  });
}
/** For those who have never hung from anything; and for those who do not climb at all. */
OwnClips grounded(bool climbs = false) {
  OwnClips all;
  for (const char* n : {"Hang", "ClimbAlong", "HangSleep", "ReachLeaf", "WaveSlowly"}) all.emplace_back(n, std::nullopt);
  if (!climbs) for (const char* n : {"HugTree", "TreeSleep", "ClimbUp"}) all.emplace_back(n, std::nullopt);
  return all;
}
OwnClips koala() {
  OwnClips all = grounded(true);
  for (const char* n : {"Canter", "Jump"}) all.emplace_back(n, neat(n, QUADRUPED()[n]));
  return all;
}
/** (long in the hand: lying down it stretches its arms out, or its elbows are in the ground) */
OwnClips loris() {
  OwnClips all{{"Canter", std::nullopt}, {"Jump", std::nullopt}};
  for (const char* n : {"LieDown", "Lie", "FallAsleep", "Sleep", "GetUp"}) all.emplace_back(n, neat(n, also(n, [](APose& p) { p.shift("F", {.out = 0.1 * p.lie, .ahead = 0.3 * p.lie}); p.sink -= 0.075 * p.lie; })));
  return all;
}
/** What was once as big as an elephant did on its hind legs, with its tail for a third. */
OwnClips giant() {
  OwnClips all = grounded();
  all.take({
    {"Canter", neat("Canter", QUADRUPED()["Canter"])},
    {"RearUp", neat("RearUp", clip("Rise onto its hind legs", "tricks", 2.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = keys(t, {{0.1, 0}, {1.7, 1.06}, {2, 0.97}, {2.4, 1}}), c = hold(t, 0, 0.3, 0.4, 0.9);
      p.y -= 0.1 * c;
      upright(p, a, max(0.0, k), {.up = 66, .crouch = 0.45, .arch = 14, .tail = 0.5, .wide = 0.12});
      hands(p, a, max(0.0, k), {.ahead = 0.72, .up = -0.34, .apart = 0.3, .curl = 50, .splay = 20});
    }, {.into = "Upright"}))},
    {"Upright", neat("Upright", clip("Stand upright", "tricks", 5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.x += 0.03 * wave(u);
      upright(p, a, 1, {.up = 66 + 1.2 * wave(u * 2), .crouch = 0.45, .arch = 14, .tail = 0.5, .wide = 0.12});
      hands(p, a, 1, {.ahead = 0.72, .up = -0.34, .apart = 0.3, .curl = 50, .splay = 20}, [&](int g) { return V3{0, 0.05 * wave(u * 2 + 0.2 * g), 0.04 * wave(u + 0.2 * g)}; });
      p.neck({.left = 20 * wave(u)}).head({.left = 16 * wave(u - 0.03), .tilt = 5 * wave(u + 0.2)}).blink(blinks(t, 1.1, 3.4));
    }))},
    {"PullDown", neat("PullDown", clip("Pull down the treetops", "eat", 4, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      const double l = wave(u), jawing = 0.5 + 0.5 * wave(u * 6);
      upright(p, a, 1, {.up = 74, .crouch = 0.2, .arch = 6, .tail = 0.44, .wide = 0.12});
      p.neck({.up = 12, .left = 12 * l}).head({.up = 9, .left = 8 * l, .tilt = 5 * l}).jaw(4 + 8 * jawing);
      // hand over hand: the one up in the leaves, the other bringing them in
      hands(p, a, 1, {.ahead = 0.66, .up = 0.42, .apart = 0.24, .curl = 64, .splay = 26}, [&](int g) { return V3{0.1 * max(0.0, g * l), 0.46 * g * l, 0.16 * g * l}; });
      p.blink(0.3);
    }))},
    {"Swipe", neat("Swipe", clip("Rear up and swipe", "fight", 2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.05, 0.55, 1.45, 1.95), s = keys(t, {{0.5, 0}, {0.78, -1}, {0.98, 1.05}, {1.15, 1}, {1.5, 0}});
      p.left += 16 * s * k;
      upright(p, a, k, {.up = 58, .crouch = 0.4, .arch = 10, .tail = 0.5, .wide = 0.12});
      hands(p, a, k, {.ahead = 0.75, .up = 0.05, .apart = 0.34, .curl = 24, .splay = 24}, [&](int g) { return g < 0 ? V3{0.3 - 0.52 * s, 0.34 - 0.3 * s, 0.1 + 0.2 * max(0.0, s)} : V3{0, -0.2, 0}; });
      p.jaw(26 * hold(t, 0.6, 0.8, 1.2, 1.5)).head({.up = 6 * k}).ears({.back = 30 * k});
    }, {.marks = {{"hit", 0.92}}}))},
  });
  return all;
}
OwnClips wombat() {
  OwnClips all = grounded();
  for (const char* n : {"Canter", "Jump"}) all.emplace_back(n, neat(n, QUADRUPED()[n]));
  all.take({
    {"Dig", neat("Dig", clip("Dig", "tricks", 1.6, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      p.up -= 11;
      p.y -= 0.14;
      p.neck({.up = -16}).head({.up = -8 + 4 * wave(u * 4), .left = 6 * wave(u * 2)});
      p.spine({.left = 5 * wave(u * 2)});
      scoop(p, "FL", u * 2);
      scoop(p, "FR", u * 2 + 0.5);
      p.shift("H", {.out = 0.08}).hips(0, 6 * wave(u * 2)).ears({.back = 18}).blink(0.5);
    }))},
    {"Barge", neat("Barge", clip("Go through it, whatever it is", "fight", "gallop", true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      stride(p, a.gaits["gallop"], u);
      p.level(0.8).neck({.up = -16}).head({.up = -14});
      p.ears({.back = 44}).blink(0.45);
    }))},
  });
  return all;
}

// ---- what they wear --------------------------------------------------------------------------------------------------------------------------------
/** The two eyes' line over the face, for what is worn before them: points on it by angle, 0 ahead, a quarter turn the animal's left side. */
RingPoint aroundHead(Kit& k, double a, double y, double off) {
  const Look& m = lookOf(k.traits);
  constexpr double skull[] = {0.09, 0.108, 0.104, 0.087};
  const double back = max(0.0, -cos(a)), far = skull[m.form] * m.hs;
  const Vec3 o(0, m.eye[1] + y + 0.024 * m.hs * back, m.h(0, 0, 0.02)[2]), d(sin(a), 0, cos(a));
  const auto hit = k.flesh.hit(o, d, 0.6);
  Vec3 q = hit ? *hit : o;
  // (behind the head there is a neck: round the skull then, not down the back)
  const bool over = back > 0 && q.distanceTo(o) > far;
  const Vec3 n = over ? d : k.flesh.normal(q);
  if (over) q.copy(o).addScaledVector(d, far);
  return {q.addScaledVector(n, off), n};
}
void pillow(Kit& k) {
  const Anchor a = k.need("neck");
  const double r = a.r * 0.34;
  const auto ring = k.ring(a.at, a.ahead, 36, r * 0.75, true);
  // (open where its two ends come together under the chin)
  const int n = static_cast<int>(ring.size()), gap = 2;
  const auto pts = filled(n - gap * 2 + 1, [&](int i) { return ring[(n / 2 + gap + i) % n]; });
  const List<Vec3> line = mapped(pts, [](const RingPoint& q) { return q.p; });
  const List<Skin> skins = mapped(line, [&](const Vec3& p) { return k.skinAt(p); });
  const auto near = [&](const Vec3& p) {
    size_t b = 0;
    for (size_t i = 0; i < line.size(); i++) if (line[i].distanceToSquared(p) < line[b].distanceToSquared(p)) b = i;
    return skins[b];
  };
  sweep(k.sink("plush"), line, [&](double f) { return r * (0.8 + 0.28 * pow(sin(PI * f), 0.5)); }, near, {.cols = 14, .caps = true});
  sweep(k.sink("seam"), mapped(pts, [&](const RingPoint& q) { return q.p.clone().addScaledVector(q.n, r * 1.02); }), r * 0.07, near, {.cols = 5, .caps = true});
  const Vec3 &p0 = line.front(), &p1 = line.back(), low = pts.front().n.clone().add(pts.back().n).normalize();
  for (const Vec3& p : {p0, p1}) k.bead("plush", p, r * 0.84, near(p), {.rows = 10, .cols = 14});
  ribbon(k, "seam", {p0.clone().addScaledVector(low, r * 0.86), p0.clone().lerp(p1, 0.5).addScaledVector(low, r * 0.72), p1.clone().addScaledVector(low, r * 0.86)}, r * 0.26, r * 0.07, low, k.skinAt(p0));
  stud(k, "button", {p1.clone().addScaledVector(low, r * 0.96), low}, r * 0.22);
  k.press(line, r * 1.5);
}
void sleepmask(Kit& k) {
  const Look& m = lookOf(k.traits);
  const Skin skin = k.on("Head");
  const double er = eyeR(m.form) * m.hs * k.b("eyes"), ax = m.h(0, 0, 0.02)[2], ex = m.eye[0], ey = m.eye[1], ez = m.eye[2];
  const double W = atan2(ex, ez - ax) + (er * 1.5) / hypot(ex, ez - ax), H = er * (m.form == LORIS ? 1.25 : 1.65);
  // it stands off the face as far as the eyes ask for, all the way up: one bent sheet, not a second face
  constexpr int N = 40;
  const Doubles face = filled(N + 1, [&](int i) {
    const double g = (double(i) / N) * W * 1.1;
    double r = 0;
    for (const double f : {-0.9, -0.5, 0.0, 0.5, 0.9}) {
      if (f < 0 && g < 0.3 * W) continue;
      const auto q = k.flesh.hit({0, ey + f * H, ax}, {sin(g), 0, cos(g)}, 0.6);
      if (q) r = max(r, hypot(q->x, q->z - ax));
    }
    for (const double f : {-0.8, -0.4, 0.0, 0.4, 0.8}) {
      const double x = ex + f * er * 1.05, z = ez + sqrt(1 - f * f) * er * 1.12, a = atan2(x, z - ax);
      if (abs(a - g) < 0.09) r = max(r, hypot(x, z - ax));
    }
    return r;
  });
  // (the widest of its neighbours, and then between them)
  const auto round = [&](const Doubles& all, int by, auto&& join) { return filled(N + 1, [&](int i) { return join(all.begin() + max(0, i - by), all.begin() + min(N + 1, i + by + 1)); }); };
  const Doubles wide = round(face, 3, [](auto from, auto to) { return *std::max_element(from, to); });
  const Doubles soft = round(wide, 4, [](auto from, auto to) { double all = 0; for (auto v = from; v != to; ++v) all += *v; return all / double(to - from); });
  const auto at = [&](double u, double v, double lift = 0) {
    const double g = u * W, nose = max(0.0, 1 - abs(u) / 0.3), y = v * H * (1 - 0.2 * pow(abs(u), 6)) * (v < 0 ? 1 - 0.55 * nose : 1), i = min(N - 0.001, (abs(g) / (W * 1.1)) * N);
    const int j = static_cast<int>(floor(i));
    const double r = lerp(soft[j], soft[j + 1], mod(i, 1)) + er * 0.14 + 0.003 + lift - er * 0.3 * v * v * min(1.0, 0.5 + abs(u));
    return Vec3(sin(g) * r, ey + y, ax + cos(g) * r);
  };
  const auto outline = [](double t) { const double g = t * TAU, c = cos(g), s = sin(g), l = pow(pow(abs(c), 3.4) + pow(abs(s), 3.4), -1 / 3.4); return V2{c * l, s * l}; };
  const double middle = m.h(0, 0, 0)[2];
  sheet(k.sink("satin"), 7, 40, [&](double u, double v, Vec3& o) { const V2 e = outline(u); o = at(e[0] * max(0.01, v), e[1] * max(0.01, v)); }, [&] { return skin; }, [&](const Vec3& p) { return Vec3(p.x, 0, p.z - middle); }, true);
  sweep(k.sink("hem"), filled(48, [&](int i) { const V2 e = outline(i / 48.0); return at(e[0], e[1]); }), er * 0.12, skin, {.closed = true, .cols = 6});
  // two lids and their lashes
  const double c0 = atan2(ex, ez - ax) / W;
  for (const int s : {1, -1}) {
    const auto arc = [&](double f, double l = 0) { return at(s * c0 + (f - 0.5) * 0.52, -0.1 - 0.34 * sin(PI * f) - l, er * 0.08); };
    k.cord("hem", {arc(0), arc(0.25), arc(0.5), arc(0.75), arc(1)}, er * 0.075, skin, {.cols = 5});
    for (const double f : {0.2, 0.5, 0.8}) k.cord("hem", {arc(f), arc(f + (f - 0.5) * 0.12, 0.14), arc(f + (f - 0.5) * 0.3, 0.27)}, er * 0.055, skin, {.cols = 5});
  }
  List<Vec3> strap{at(0.985, 0.12)};
  for (int i = 0; i < 15; i++) strap.push_back(aroundHead(k, lerp(W * 1.04, TAU - W * 1.04, i / 14.0), er * 0.2, 0.005).p);
  strap.push_back(at(-0.985, 0.12));
  ribbon(k, "strap", strap, er * 0.5, er * 0.1, Vec3(1, 0, 0), k.skinAt);
  k.press(strap, er * 1.1);
}
void nightcap(Kit& k) {
  const Crown c = crown(k, -10);
  const double r = c.r;
  const Skin& s = c.skin;
  const Curve way = curve({c.at(0, -0.12, -0.12), c.at(0.02, 0.5, -0.2), c.at(0.2, 1.05, -0.36), c.at(0.72, 1.3, -0.5), c.at(1.22, 0.88, -0.5), c.at(1.4, 0.28, -0.44)});
  sweep(k.sink("cloth"), filled(19, [&](int i) { return way(i / 18.0); }), [&](double f) { return r * (0.9 * pow(1 - f, 0.8) + 0.09) * (1 + 0.03 * sin(f * 40)); }, s, {.cols = k.n(18), .caps = true});
  const List<Vec3> rim = filled(24, [&](int i) {
    const double g = (i / 24.0) * TAU;
    const Vec3 q = c.at(cos(g) * 0.92, -0.14, -0.12 + sin(g) * 0.9);
    const Onto on = k.flesh.onto(q);
    return q.clone().lerp(on.p.clone().addScaledVector(on.n, r * 0.1), 0.5);
  });
  sweep(k.sink("cuff"), rim, Girth(r * 0.13, r * 0.2), s, {.closed = true, .cols = 8, .up = UP.clone().transformDirection(c.m)});
  const Vec3 tip = way(1).add(Vec3(0, -r * 0.12, 0));
  k.bead("pompon", tip, r * 0.19, s);
  for (int i = 0; i < 16; i++) { const double y = 1 - (2 * (i + 0.5)) / 16, g = i * 2.4, w = sqrt(1 - y * y); k.lock(tip, Vec3(cos(g) * w, y, sin(g) * w), {.len = r * 0.33, .wide = r * 0.09, .skin = s, .sink = "pompon"}); }
  k.press(rim, r * 0.35);
}
void mug(Kit& k) {
  const Anchor a = k.need("neck");
  const Vec3 n = a.ahead.clone().lerp(Vec3(0, -1, 0), 0.12).normalize();
  const auto ring = k.strap("cord", a.at.clone().addScaledVector(a.ahead, -a.r * 0.12), n, {.wide = a.r * 0.1, .thick = a.r * 0.05, .round = true, .skin = k.skinAt});
  const Vec3 low = ring[static_cast<size_t>(fx::round(ring.size() / 2.0))].p;
  const double r = a.r * 0.34;
  const Skin s = k.skinAt(low);
  Vec3 c = low.clone().add(Vec3(0, -r * 1.75, r * 0.35));
  const Onto on = k.flesh.onto(c);
  if (c.clone().sub(on.p).dot(on.n) < r * 1.1) c.copy(on.p).addScaledVector(on.n, r * 1.1);
  const Mat4 m = Mat4().setPosition(c);
  const auto P = [&](double x, double y, double z) { return c.clone().add(Vec3(x, y, z)); };
  turned(k, "enamel", m, {{0.001, -r * 0.95}, {r * 0.8, -r * 0.95}, {r * 0.88, -r * 0.8}, {r * 0.9, r * 0.9}, {r * 0.8, r * 0.9}, {r * 0.78, r * 0.5}}, s, 22);
  turned(k, "tea", m, {{r * 0.8, r * 0.52}, {r * 0.4, r * 0.54}, {0.001, r * 0.55}}, s, 16);
  for (const auto& [y, w] : {V2{0.92, 0.07}, V2{-0.9, 0.05}}) hoop(k, "rim", m.clone().multiply(Mat4().makeTranslation(0, r * y, 0)), r * 0.86, r * w, s, 1, 22);
  // three dots on it, and an ear
  for (const auto& [x, y] : {V2{0, 0.1}, V2{-0.42, 0.32}, V2{0.42, -0.14}}) { const double g = x * 1.1; k.bead("rim", P(sin(g) * r * 0.9, y * r, cos(g) * r * 0.9), {r * 0.13, r * 0.13, r * 0.03}, s, {.rows = 4, .cols = 9, .turn = {0, g / DEG, 0}}); }
  k.cord("rim", {P(r * 0.86, r * 0.55, 0), P(r * 1.42, r * 0.5, 0), P(r * 1.42, -r * 0.4, 0), P(r * 0.86, -r * 0.5, 0)}, r * 0.12, s, {.cols = 8});
  for (const int x : {1, -1}) k.cord("cord", {low.clone().add(Vec3(x * r * 0.2, 0, 0)), P(x * r * 0.62, r * 1.3, 0), P(x * r * 0.86, r * 0.8, 0)}, r * 0.075, s, {.cols = 6});
}
void satchel(Kit& k) {
  const double R = k.need("girth").r, w = R * 0.26;
  const V3 b = k.j("Body");
  const auto ring = k.strap("strap", {0, b[1], b[2] + R * 0.3}, Vec3(0.62, 0.05, 1).normalize(), {.wide = w, .thick = R * 0.045, .off = 0.004});
  const RingPoint& front = ring[static_cast<size_t>(fx::round(ring.size() * 0.88))];
  buckle(k, "metal", {front.p.clone().addScaledVector(front.n, R * 0.03), front.n}, w * 1.15, Vec3(1, 0, 0), k.trunkAt(front.p));
  // the bag hangs where the strap is furthest out on its left
  Vec3 side = ring[0].p;
  for (const RingPoint& q : ring) if (q.p.x > side.x) side = q.p;
  const Skin skin = k.trunkAt(side);
  const Onto on = k.flesh.onto(side.clone().add(Vec3(0, -R * 0.28, -R * 0.08)), true);
  const Vec3 n = on.n.clone().setY(on.n.y * 0.25).normalize();
  const Mat4 m = frameAt(on.p.clone().addScaledVector(n, R * 0.2), UP, n);
  const Inside P = inside(m, R);
  pad(k, "canvas", m, {R * 0.58, R * 0.44, R * 0.19}, skin, 0.72);
  const auto flap = [&](double x, double f) {
    const double y = f < 0.32 ? 0.44 : 0.44 - (f - 0.32) * 0.84, z = f < 0.32 ? -0.16 + (f / 0.32) * 0.38 : 0.235 + 0.02 * sin(f * 2.2);
    return P(x * 0.6 * (1 - 0.06 * f), y + 0.02, z);
  };
  const double top = P(0, 0.42, 0).y;
  for (const double lift : {0.0, R * 0.03}) sheet(k.sink("flap"), 9, 12, [&](double u, double v, Vec3& o) { o = flap(u * 2 - 1, v).addScaledVector(n, lift); }, [&] { return skin; }, [&](const Vec3& p) { return lift ? n.clone().add(Vec3(0, p.y > top ? 1 : 0, 0)) : n.clone().negate(); });
  List<Vec3> seam;
  for (int i = 0; i < 8; i++) seam.push_back(flap(-1, i / 7.0));
  for (int i = 0; i < 7; i++) seam.push_back(flap(-1 + ((i + 1) / 8.0) * 2, 1));
  for (int i = 0; i < 8; i++) seam.push_back(flap(1, 1 - i / 7.0));
  for (Vec3& p : seam) p.addScaledVector(n, R * 0.015);
  sweep(k.sink("strap"), seam, R * 0.026, skin, {.cols = 6, .caps = true});
  // the letter, and the snail
  const Mat4 M = frameAt(P(-0.22, 0.52, 0.02), n, UP).multiply(rot(0, 14));
  const Inside Q = inside(M, R);
  pad(k, "paper", M, {R * 0.2, R * 0.012, R * 0.2}, skin, 0.85);
  for (const int s : {1, -1}) k.cord("strap", {Q(0.17 * s, 0.016, 0.17), Q(0.08 * s, 0.018, 0.08), Q(0, 0.018, 0.02)}, R * 0.008, skin, {.cols = 4});
  const auto S = [&](double x, double y) { return P(x, y + 0.02, 0.275); };
  k.cord("badge", filled(22, [&](int i) { const double f = i / 21.0, q = f * TAU * 2.1; return S(-0.03 + cos(q) * 0.105 * (1 - 0.86 * f), 0.075 + sin(q) * 0.105 * (1 - 0.86 * f)); }), R * 0.026, skin, {.cols = 6});
  k.cord("badge", {S(-0.19, -0.045), S(0, -0.05), S(0.13, -0.03), S(0.19, 0.05)}, R * 0.032, skin, {.cols = 6});
  for (const double x : {0.16, 0.22}) k.cord("badge", {S(0.19, 0.05), S(x + 0.03, 0.11), S(x + 0.045, 0.14)}, R * 0.011, skin, {.cols = 5});
  stud(k, "metal", {P(0, -0.1, 0.29), n}, R * 0.05, skin);
  List<Vec3> under;
  for (const double x : {-0.5, 0.0, 0.5}) for (const double y : {-0.4, 0.0, 0.4}) under.push_back(P(x, y, -0.15));
  k.press(under, R * 0.45);
}
void leafhat(Kit& k) {
  const Crown c = crown(k, 6);
  const double r = c.r;
  const Skin& s = c.skin;
  // a place on the leaf: `a` round it, a point ahead and a notch behind, `f` of the way out
  const auto at = [&](double a, double f, double lift = 0) {
    const double front = max(0.0, sin(a)), far = 1.45 + 0.7 * pow(front, 3) - 0.28 * pow(max(0.0, -sin(a)), 6), q = f * far * (1 + 0.03 * sin(a * 9) * f);
    return c.at(cos(a) * q * 0.92, 0.34 - 0.36 * f * f + 0.1 * f * abs(cos(a)) - 0.12 * pow(front * f, 3) + lift + 0.03 * cos(a * 7) * f, sin(a) * q - 0.1);
  };
  for (const auto& [l, g] : {V2{0.03, 1}, V2{0, -1}}) { const double lift = l; sheet(k.sink("leaf"), 7, 44, [&](double u, double v, Vec3& o) { o = at(u * TAU, max(0.01, v), lift); }, [&] { return s; }, Vec3(0, g, 0).transformDirection(c.m), true); }
  sweep(k.sink("vein"), filled(44, [&](int i) { return at((i / 44.0) * TAU, 1, 0.015); }), r * 0.022, s, {.closed = true, .cols = 5});
  k.cord("vein", mapped(Doubles{0, 0.25, 0.5, 0.75, 0.97}, [&](double f) { return at(PI / 2, f, 0.045); }), r * 0.03, s, {.cols = 5});
  k.cord("vein", mapped(Doubles{0, 0.35, 0.7, 0.95}, [&](double f) { return at(-PI / 2, f, 0.045); }), r * 0.03, s, {.cols = 5});
  for (const int x : {1, -1}) for (const auto& [f, z] : {V2{0.2, 0.75}, V2{0.3, 0.2}, V2{0.3, -0.35}}) k.cord("vein", {at(z > 0 ? PI / 2 : -PI / 2, f * (z > 0 ? 1.3 : 0.5), 0.042), at(atan2(z + 0.1, x * 0.5), 0.5, 0.042), at(atan2(z + 0.25, x), 0.9, 0.04)}, r * 0.018, s, {.cols = 4});
  k.cord("vein", {c.at(0, 0.34, -0.1), c.at(0.02, 0.62, -0.16), c.at(0.14, 0.86, -0.12), c.at(0.3, 0.92, 0)}, r * 0.045, s, {.cols = 7});
  const Inside B = inside(frameAt(at(0.7, 0.62, 0.05), UP.clone().transformDirection(c.m), {0.4, 0, 1}), r);
  k.bead("shell", B(0, 0.03, 0), {r * 0.12, r * 0.09, r * 0.14}, s, {.rows = 8, .cols = 12});
  k.bead("dark", B(0, 0.03, 0.13), r * 0.06, s, {.rows = 6, .cols = 8});
  for (const auto& [x, z] : {V2{0.065, 0.04}, V2{-0.065, 0.04}, V2{0.06, -0.05}, V2{-0.06, -0.05}}) k.bead("dark", B(x, 0.1, z), r * 0.024, s, {.rows = 4, .cols = 7});
}
void scarf(Kit& k) {
  const Anchor a = k.need("neck");
  const double w = a.r * 0.4, t = a.r * 0.16;
  const auto one = k.strap("wool", a.at.clone().addScaledVector(a.ahead, -w * 0.3), a.ahead, {.wide = w, .thick = t, .round = true, .skin = k.skinAt});
  k.strap("wool", a.at.clone().addScaledVector(a.ahead, w * 0.34), a.ahead.clone().add(Vec3(0.12, 0.14, 0)).normalize(), {.wide = w * 0.94, .thick = t * 1.05, .round = true, .skin = k.skinAt});
  const RingPoint& q = one[static_cast<size_t>(fx::round(one.size() * 0.42))];
  const Vec3 down = Vec3(0, -1, 0).lerp(a.ahead.clone().negate(), 0.12);
  pad(k, "wool", frameAt(q.p.clone().addScaledVector(q.n, t * 0.3), q.n, down), {w * 0.42, t * 1.1, w * 0.46}, k.skinAt(q.p), 0.3);
  for (const auto& [dx, len] : {V2{0.14, 1.75}, V2{-0.3, 1.3}}) {
    const double off = t * (dx > 0 ? 1.05 : 0.7);
    const Vec3 way = down.clone().add(Vec3(dx * 0.4, 0, 0)).normalize();
    List<Vec3> pts{q.p.clone().add(Vec3(dx * a.r, 0, 0))};
    for (int i = 1; i <= 7; i++) {
      Vec3 p = pts.back().clone().addScaledVector(way, (len * a.r) / 7);
      const Onto on = k.flesh.onto(p, true);
      if (p.clone().sub(on.p).dot(on.n) < off) p.copy(on.p).addScaledVector(on.n, off);
      pts.push_back(p);
    }
    const Vec3 n = q.n.clone().setY(0).normalize();
    const Curve c = curve(pts);
    ribbon(k, "wool", pts, w * 0.52, t * 0.36, n);
    for (const double f : {0.6, 0.78}) ribbon(k, "band", {c(f - 0.035), c(f), c(f + 0.035)}, w * 0.535, t * 0.42, n);
    const Skin skin = k.skinAt(pts[7]);
    for (int i = -3; i <= 3; i++) k.lock(pts[7].clone().add(Vec3((i / 3.0) * w * 0.44, 0, 0)), down, {.len = a.r * 0.3, .wide = w * 0.08, .skin = skin, .sink = i % 2 ? "band" : "wool", .belly = 0.7});
  }
}
void socks(Kit& k) {
  k.sides([&](int, const Str& side) {
    for (const auto& [foot, up, from] : {std::array<Str, 3>{"Paw", "Hand", "Forearm"}, std::array<Str, 3>{"Toe", "Foot", "Shin"}}) {
      const Vec3 f = v3(k.j(side + foot)), a = v3(k.j(side + up)), top = a.clone().lerp(v3(k.j(side + from)), 0.42);
      const Curve way = curve({f.clone().add(Vec3(0, 0, 0.012)), f, a, top});
      const auto skin = k.chain({side + from, side + up, side + foot});
      constexpr int n = 13, cols = 14;
      Sheet rings;
      for (int i = 0; i <= n; i++) {
        const double g = double(i) / n;
        const Vec3 c = way(g), d = way(min(1.0, g + 0.04)).sub(way(max(0.0, g - 0.04))).normalize(), x = Vec3(1, 0, 0).addScaledVector(d, -d.x).normalize(), y = Vec3().crossVectors(d, x);
        rings.push_back(filled(cols, [&](int j) {
          const double q = (double(j) / cols) * TAU;
          const Vec3 e = x.clone().multiplyScalar(cos(q)).addScaledVector(y, sin(q));
          const auto hit = k.flesh.hit(c, e, 0.075);
          Vec3 p = c.clone().addScaledVector(e, min(0.062, hit ? hit->distanceTo(c) : 0.03) + 0.0055 + 0.0012 * cos(q * 7));
          p.y = max(p.y, 0.0015);
          return p;
        }));
      }
      const Vec3 middle[] = {way(0), way(0.33), way(0.66), way(1)};
      sheet(k.sink("wool"), n, cols, [&](double u, double v, Vec3& o) { o = rings[static_cast<int>(fx::round(v * n))][static_cast<int>(fx::round(u * cols)) % cols]; }, skin, [&](const Vec3& p) {
        const Vec3* m = &middle[0];
        for (const Vec3& q : middle) if (q.distanceToSquared(p) < m->distanceToSquared(p)) m = &q;
        return p.clone().sub(*m);
      }, true);
      sweep(k.sink("cuff"), rings[n], 0.0095, skin, {.closed = true, .cols = 7});
      sweep(k.sink("cuff"), rings[0], 0.0045, skin, {.closed = true, .cols = 6});
      List<Vec3> all, nor;
      for (int i = 0; i <= n; i++) for (const Vec3& p : rings[i]) all.push_back(p), nor.push_back(p.clone().sub(way(double(i) / n)).normalize());
      k.press(all, 0.022, {.nor = &nor});
    }
  });
}
List<WearDef> wardrobe() {
  return {
    {
      .id = "sloth-pillow", .label = "Travel pillow", .about = "A horseshoe of plush that closes with a button. The journey is from this tree to that one.", .slot = "neck",
      .channels = {{"plush", {"felt", "#8b7fc0"}}, {"seam", {"cloth", "#5d5290"}}, {"button", {"plastic", "#f1d36b"}}}, .build = pillow,
    },
    {
      .id = "sloth-sleepmask", .label = "Sleep mask", .about = "Satin, with two eyes stitched shut on it, in case somebody asks.", .slot = "face",
      .channels = {{"satin", {"cloth", "#3c4f86"}}, {"hem", {"cloth", "#d8b45c"}}, {"strap", {"cloth", "#2a3562"}}}, .build = sleepmask,
    },
    {
      .id = "sloth-nightcap", .label = "Nightcap", .about = "Long enough to hang down on whichever side is down.", .slot = "head",
      .channels = {{"cloth", {"stripe", "#c8505a"}}, {"cuff", {"knit", "#f3ead6"}}, {"pompon", {"knit", "#f3ead6"}}}, .build = nightcap,
    },
    {
      .id = "sloth-mug", .label = "Mug on a string", .about = "Tea, from this morning. There is no hurry.", .slot = "neck",
      .channels = {{"cord", {"braid", "#8a5a34"}}, {"enamel", {"plastic", "#f4efe2"}}, {"rim", {"plastic", "#3d6ea5"}}, {"tea", {"plastic", "#9a5a26"}}}, .build = mug,
    },
    {
      .id = "sloth-satchel", .label = "Slow courier's bag", .about = "With a letter in it that was urgent when it was posted, and a snail for a badge.", .slot = "body",
      .channels = {{"canvas", {"cloth", "#b5793f"}}, {"flap", {"cloth", "#d8a24e"}}, {"strap", {"leather", "#6a4126"}}, {"metal", {"metal", "#d3c08c"}}, {"paper", {"cloth", "#fbf6e8"}}, {"badge", {"felt", "#4f8a6a"}}}, .build = satchel,
    },
    {
      .id = "sloth-leafhat", .label = "Leaf hat", .about = "One leaf, one stalk, and a beetle that lives there.", .slot = "head",
      .channels = {{"leaf", {"cloth", "#7cab4a"}}, {"vein", {"cloth", "#4f7c33"}}, {"shell", {"plastic", "#d8432f"}}, {"dark", {"plastic", "#231c1a"}}}, .build = leafhat,
    },
    {
      .id = "sloth-scarf", .label = "Knitted scarf", .about = "Two rounds of wool with fringed ends. It was meant for a giraffe and shrank.", .slot = "neck",
      .channels = {{"wool", {"knit", "#d9583b"}}, {"band", {"knit", "#f2dfb4"}}}, .build = scarf,
    },
    {
      .id = "sloth-socks", .label = "Bed socks", .about = "Four, knitted, with the toes let out for the hooks.", .slot = "feet",
      .channels = {{"wool", {"stripe", "#6aa3a8"}}, {"cuff", {"knit", "#f2dfb4"}}}, .build = socks,
    },
  };
}

SpeciesDef sloth() {
  return {
    .id = "sloth",
    .label = "Sloth",
    .about = "It has found out how little one needs to do, and does it upside down. In here too: the koala, the wombat and the slow loris, who came to much the same conclusion, and a sloth as big as an elephant, who did not.",
    .group = "jungle",
    .plan = "quadruped",
    .scale = 0.72,
    .sliders = {
      {"arms", {"Arms", 0.7, 1.4}},
      {"legs", {"Legs", 0.75, 1.4}},
      {"long", {"Length", 0.8, 1.25}},
      {"bulk", {"Bulk", 0.7, 1.35}},
      {"neck", {"Neck", 0.7, 1.8}},
      {"head", {"Head", 0.6, 1.5}},
      {"snout", {"Snout", 0.6, 2.2}},
      {"cheeks", {"Cheeks", 0.8, 1.4}},
      {"eyes", {"Eyes", 0.7, 1.6}},
      {"ears", {"Ears", 0.6, 1.6}},
      {"claws", {"Claws", 0.4, 1.6}},
      {"fur", {"Fur", 0, 1.8}},
      {"tail", {"Tail", 0.4, 6}},
    },
    .options = {
      {"form", {"Build", {"sloth", "koala", "wombat", "loris"}}},
      {"claws", {"Hooks on its hands", {"three", "two"}}},
      {"branch", {"Its own branch", {"shown", "none"}}},
    },
    .patterns = {"shaggy", "mossy", "maned", "patched", "blond"},
    .colors = {{"coat", "#8f7f66"}, {"dark", "#443629"}, {"light", "#c9b68f"}, {"mask", "#e6d6b2"}, {"algae", "#7f9a4c"}, {"moss", "#a9bd5a"}, {"mane", "#241c18"}, {"patch", "#e59a3a"}, {"nose", "#3a2b24"}, {"eyes", "#3a2214"}, {"earIn", "#c9a58a"}, {"claw", "#d9c79c"}, {"pink", "#d99a90"}, {"bark", "#6e543b"}, {"leaf", "#6f9a45"}},
    .breeds = {
      {"threetoed", {.label = "Three-toed sloth", .about = "Smiles at everything. It is only the way its face is made, but nobody has told it.", .pattern = "mossy"}},
      {"twotoed", {.label = "Two-toed sloth", .about = "Blonder, bigger-eyed and with two hooks less. Awake at night, if that is the word.", .size = 1.1, .body = {{"arms", 0.94}, {"legs", 1.12}, {"head", 1.04}, {"snout", 1.7}, {"eyes", 1.35}, {"ears", 1.25}, {"neck", 0.85}, {"fur", 1.15}, {"claws", 1.1}}, .options = {{"claws", "two"}}, .pattern = "blond", .colors = {{"coat", "#b0895c"}, {"dark", "#6d4a2c"}, {"light", "#e5cb9b"}, {"mask", "#eedcb8"}, {"nose", "#c08674"}, {"eyes", "#5a3418"}, {"claw", "#b9a27c"}}}},
      {"baby", {.label = "Baby sloth", .about = "Lives on its mother's belly, where the view is mostly mother.", .size = 0.42, .body = {{"arms", 0.9}, {"long", 0.84}, {"bulk", 0.92}, {"head", 1.36}, {"snout", 0.7}, {"eyes", 1.45}, {"claws", 0.6}, {"fur", 0.75}, {"neck", 0.8}}, .pattern = "shaggy", .colors = {{"coat", "#a8967c"}, {"dark", "#5a4637"}, {"light", "#dccbab"}, {"mask", "#f3e8cf"}}, .manner = {.tempo = 0.6}}},
      {"maned", {.label = "Maned sloth", .about = "Wears a black cape of its own hair, and takes it off once a year.", .body = {{"fur", 1.45}, {"bulk", 1.04}}, .pattern = "maned", .colors = {{"coat", "#9c8460"}, {"dark", "#4a3626"}, {"light", "#cdb384"}, {"mask", "#cfa97a"}, {"nose", "#2b1f1a"}}}},
      {"golden", {.label = "Golden sloth", .about = "With the bright patch on its back that says something, very slowly, to other sloths.", .body = {{"fur", 0.9}, {"arms", 1.08}}, .pattern = "patched", .colors = {{"coat", "#d3a352"}, {"dark", "#6e4524"}, {"light", "#f3d794"}, {"mask", "#fbeecb"}, {"algae", "#b4b95a"}, {"patch", "#f07f2a"}, {"eyes", "#4a2a14"}}}},
      {"megathere", {.label = "Giant ground sloth", .about = "Of the ice age, and as heavy as an elephant. It did not hang from trees: it pulled them down.", .size = 7.4, .body = {{"arms", 0.98}, {"legs", 1.12}, {"long", 1.06}, {"bulk", 1.22}, {"neck", 1.1}, {"head", 0.84}, {"snout", 2}, {"eyes", 0.72}, {"ears", 0.9}, {"cheeks", 1.1}, {"claws", 0.95}, {"fur", 1.1}, {"tail", 5}}, .pattern = "shaggy", .colors = {{"coat", "#8a5636"}, {"dark", "#45271a"}, {"light", "#bd8a5b"}, {"mask", "#a87a54"}, {"algae", "#8a7a4a"}, {"moss", "#a08a50"}, {"nose", "#2f211b"}, {"claw", "#5a4a3c"}}, .manner = {.neck = 6, .tail = 0, .tailRun = 6, .wag = 5, .graze = 50, .bend = 90, .tempo = 0.6}, .clips = giant(), .gaits = trotting({.time = 1.5}, {.time = 0.6, .stride = 2.3, .down = 0.36})}},
      {"koala", {.label = "Koala", .about = "Sleeps for twenty hours, because it eats nothing but poison. In the other four it eats.", .size = 1.05, .options = {{"form", "koala"}}, .pattern = "shaggy", .colors = {{"coat", "#9a9ba3"}, {"dark", "#5f6069"}, {"light", "#f1ede6"}, {"earIn", "#e6cfca"}, {"eyes", "#8a5a24"}, {"nose", "#26232a"}, {"claw", "#3a3336"}, {"pink", "#d99a90"}}, .manner = {.neck = 0, .head = 0, .graze = 40, .bend = 60, .low = false, .tempo = 0.8}, .clips = koala(), .gaits = trotting()}},
      {"wombat", {.label = "Wombat", .about = "A furnished bulldozer. It leaves square droppings, so that they do not roll off the stone.", .size = 1.35, .body = {{"arms", 0.82}, {"legs", 0.82}, {"bulk", 1.12}, {"head", 1.14}, {"ears", 0.8}, {"snout", 1.1}}, .options = {{"form", "wombat"}}, .pattern = "shaggy", .colors = {{"coat", "#85684f"}, {"dark", "#463325"}, {"light", "#bfa07c"}, {"earIn", "#c99b86"}, {"eyes", "#2a1a10"}, {"nose", "#33262a"}, {"claw", "#4a3d33"}}, .manner = {.neck = 0, .head = 0, .graze = 40, .bend = 60, .low = true, .tempo = 1}, .clips = wombat(), .gaits = trotting()}},
      {"loris", {.label = "Slow loris", .about = "All eyes, and never in a hurry. The one with the sweet face is the one with the poisonous bite.", .size = 0.44, .options = {{"form", "loris"}, {"claws", "three"}}, .pattern = "blond", .colors = {{"coat", "#b98f63"}, {"dark", "#5c3a24"}, {"light", "#f3e4c8"}, {"earIn", "#d9a488"}, {"eyes", "#c8701e"}, {"nose", "#6b4236"}, {"pink", "#d99a86"}}, .manner = {.neck = 4, .head = 0, .graze = 45, .bend = 70, .low = false, .tempo = 0.7}, .clips = loris(), .gaits = trotting({.time = 1.8}, {.time = 0.66, .stride = 2.4, .down = 0.36, .flex = {44, 24}, .curl = 36, .tip = 24})}},
    },
    .skeleton = skeleton,
    .jawOpen = 9,
    .lidShut = 92,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = {{"claw", {"plastic", "claw"}}, {"nose", {"rubber", "nose"}}, {"tooth", {"plastic", "#efe2c0"}}, {"tongue", {"skin", "pink"}}, {"tuft", {.kind = "hair", .color = "light", .ink = false}}, {"whisker", {.kind = "plastic", .color = "dark", .ink = false}}, {"bark", {"leather", "bark"}}, {"leaf", {"cloth", "leaf"}}},
    .fine = [](double, double, double z, Kit& k) { return z > k.j("Head")[2] ? 1.9 : 1.0; },
    .manner = {.neck = 8, .head = -4, .tail = 0, .tailRun = 0, .curl = 0, .wag = 0, .wagRate = 0.3, .graze = 45, .bend = 90, .low = false, .tempo = 0.4},
    .gaits = crawling(),
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_sloth() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::sloth());
}
}  // namespace fx
