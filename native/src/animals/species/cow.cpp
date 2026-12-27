#include "../../core/prims.h"
#include "../clips/fight.h"
#include "../clips/quadruped.h"
#include "../gait.h"
#include "../kit.h"
#include "../paint.h"
#include "../wear.h"

namespace fx::animals {

namespace {

using namespace quadruped_clips;

double rad(double d) { return (d * PI) / 180; }
double deg(double r) { return (r * 180) / PI; }

/** The head is drawn along its own line: `up` off the brow, `along` to the muzzle, which points this much down as it stands. */
const double PITCH = rad(40), CP = cos(PITCH), SP = sin(PITCH);
constexpr V3 TILT{40, 0, 0};
/** Places of the head: to the side, off the brow, along to the muzzle. */
struct OnHead {
  V3 j;
  double s;
  V3 operator()(double x, double up, double along) const { return {j[0] + x * s, j[1] + (up * CP - along * SP) * s, j[2] + (up * SP + along * CP) * s}; }
  V3 operator()(const V3& p) const { return (*this)(p[0], p[1], p[2]); }
};

/** The left eye and the end of the muzzle in the head's measures; `muzzle` stretches what lies ahead of the eyes. */
constexpr V3 EYE{0.079, 0.045, 0.112};
constexpr double TIP = 0.318;
double alongAt(double v, double muzzle) { return v < 0.12 ? v : 0.12 + (v - 0.12) * muzzle; }

/** The ear in the head's own measures: out to the side under the horns, or hanging. */
List<V3> earLine(const Traits& t) {
  const double e = t.body["ears"];
  if (t.options["ears"] == "hanging") return {{0.082, 0.052, 0.028}, {0.082 + 0.045 * e, 0.045, 0.045}, {0.082 + 0.075 * e, 0.045 - 0.06 * e, 0.075 + 0.04 * e}, {0.082 + 0.07 * e, 0.045 - 0.12 * e, 0.09 + 0.09 * e}};
  return {{0.08, 0.058, 0.02}, {0.08 + 0.07 * e, 0.064, 0.012}, {0.08 + 0.17 * e, 0.05, 0.022}};
}
/** A dairy cow's bones as she stands, in units of 1.55 m: 0.92 at the withers. The kin are these with other proportions. */
QuadJoints joints(const Traits& t) {
  constexpr YZ HEAD{0.9, 0.645};
  const double ridge = t.options["hump"] == "ridge" ? t.body["hump"] : 0, low = 0.18 * ridge;
  const OnHead h{{0, HEAD[0], HEAD[1]}, 1};
  // (a head that hangs from a high hump is carried lower)
  const auto at = [&](double y, double z, double k) -> YZ { return {y - low * k, z + 0.02 * ridge * k}; };
  const auto H = [&](const V3& p) -> V3 { return {p[0], p[1] - low, p[2] + 0.02 * ridge}; };
  const V3 jaw = H(h(0, -0.012, 0.075));
  return {
    .body = {0.76, 0}, .loin = {0.785, -0.16}, .hips = {0.79, -0.33}, .chest = {0.745, 0.16},
    .neck = {at(0.765, 0.32, 0.1), at(0.804, 0.435, 0.4), at(0.857, 0.54, 0.75)}, .head = at(HEAD[0], HEAD[1], 1), .jaw = {jaw[1], jaw[2]},
    .tail = {{0.875, -0.475}, {0.8, -0.545}, {0.68, -0.562}, {0.55, -0.565}, {0.42, -0.562}, {0.3, -0.556}, {0.19, -0.55}},
    .fore = {.x = 0.128, .foot = 0.12, .blade = {0.84, 0.23}, .shoulder = {0.6, 0.36}, .elbow = {0.475, 0.25}, .wrist = {0.275, 0.272}, .ball = {0.085, 0.262}},
    .hind = {.x = 0.135, .foot = 0.135, .hip = {0.7, -0.36}, .knee = {0.505, -0.25}, .hock = {0.305, -0.465}, .ball = {0.085, -0.43}},
    .eye = H(h(EYE)), .ear = mapped(earLine(t), [&](const V3& p) { return H(h(p)); }),
  };
}
/** How big its head is drawn: more than life. */
double headOf(const Traits& t) { return 1.17 * t.body["head"] * (1 + 0.18 * t.toon); }
OnHead headAt(const Kit& k) { return {k.j("Head"), headOf(k.traits)}; }

// ---- the body ---------------------------------------------------------------------------------------------------------------------------------
Skel skeleton(const Traits& t) {
  const auto& b = t.body;
  Skel s = quadruped(shaped(joints(t), {.legs = b["legs"], .trunk = b["trunk"], .neck = b["neck"], .tail = b["tail"], .head = headOf(t), .wide = 0.7 + 0.3 * b["bulk"]}));
  const V3 n1 = s.j("Neck1"), el = s.j("LeftForearm"), hp = s.j("Hips");
  s.bone("Dewlap", "Neck1", {0, (n1[1] + el[1]) / 2 + 0.05, n1[2] + 0.06});
  s.bone("Udder", "Hips", {0, hp[1] - 0.33, hp[2] + 0.07});
  const OnHead h{s.j("Head"), headOf(t)};
  s.bone("Tongue", "Jaw", h(0, -0.036, alongAt(0.18, b["muzzle"]))).bone("Tongue2", "Tongue", h(0, -0.037, alongAt(0.25, b["muzzle"])));
  return s;
}

/** What the forms are measured by: how broad it is, how much of its bones shows (a heavy beast has them under meat), the hump it has. */
struct Build {
  double bulk, lean, fat, wide, deep, ridge, lump;
  explicit Build(const Kit& k) : bulk(k.b("bulk")), lean(clamp(1.85 - bulk, 0, 1)), fat(max(0.0, bulk - 1)), wide(0.52 + 0.48 * bulk), deep(0.7 + 0.3 * bulk), ridge(k.opt("hump") == "ridge" ? k.b("hump") : 0), lump(k.opt("hump") == "lump" ? k.b("hump") : 0) {}
};
void trunk(Kit& k, const Build& w) {
  Flesh& f = k.flesh;
  const double wide = w.wide, deep = w.deep, ridge = w.ridge, lump = w.lump, stern = wide * (1 - 0.13 * ridge);
  const V3 body = k.j("Body"), loin = k.j("Loin"), hips = k.j("Hips"), chest = k.j("Chest"), arm = k.j("LeftUpperArm"), n1 = k.j("Neck2");
  const double by = body[1], bz = body[2], ly = loin[1], lz = loin[2], hy = hips[1], hz = hips[2], cy = chest[1], cz = chest[2];
  // a box: one straight line from the withers to the tail, a barrel under it, a square stern
  f.tube({.part = "trunk", .bones = {"Hips", "Loin", "Body", "Chest"}, .keys = {
    {{0, hy - 0.06, hz - 0.18}, {0.085 * stern, 0.12, 0.1}},
    {{0, hy - 0.08, hz - 0.08}, {0.155 * stern, 0.183, 0.16}},
    {{0, ly - 0.08, lz - 0.08}, {0.19 * stern, 0.196, 0.22 * deep}},
    {{0, by - 0.07, bz - 0.07}, {0.23 * wide, 0.2, 0.285 * deep}},
    {{0, by - 0.07, bz + 0.07}, {0.222 * wide, 0.205, 0.29 * deep}},
    {{0, cy - 0.05, cz + 0.05}, {0.18 * wide, 0.205, 0.275 * deep}},
    {{0, cy - 0.055, cz + 0.17}, {0.12 * wide, 0.165, 0.22 * deep}},
  }, .k = 0.05, .e = 2.7, .cap = 0.55});
  // the brisket between the forelegs
  f.ball({.part = "trunk", .bone = "Chest", .at = {0, arm[1] - 0.06, arm[2] + 0.01}, .r = {0.095 * wide, 0.1 * deep, 0.09}, .k = 0.07});
  // the shoulders of a bull and a bison: a mountain over the forelegs that runs out along the back
  if (ridge) f.tube({.part = "hump", .bones = {"Loin", "Body", "Chest", "Neck1", "Neck2"}, .keys = {
    {{0, ly + 0.02, lz - 0.02}, {0.07 * wide, 0.085, 0.1}},
    {{0, by + 0.05, bz + 0.0}, {0.1 * wide, 0.095 + 0.055 * ridge, 0.12}},
    {{0, cy + 0.05, cz - 0.02}, {0.125 * wide, 0.12 + 0.125 * ridge, 0.18}},
    {{0, cy + 0.035, cz + 0.12}, {0.115 * wide, 0.12 + 0.105 * ridge, 0.18}},
    {{0, n1[1] + 0.01, n1[2] - 0.05}, {0.085 * wide, 0.08 + 0.045 * ridge, 0.13}},
  }, .k = 0.07});
  // (a zebu's lump stands on the shoulders and leans back)
  if (lump) f.tube({.part = "hump", .bones = {"Chest"}, .keys = {
    {{0, cy + 0.12, cz + 0.09}, {0.07 + 0.015 * lump, 0.1, 0.1}},
    {{0, cy + 0.16 + 0.05 * lump, cz + 0.055}, {0.05 + 0.018 * lump, 0.06 + 0.025 * lump, 0.065 + 0.03 * lump}},
    {{0, cy + 0.17 + 0.1 * lump, cz + 0.02 - 0.015 * lump}, {0.03 + 0.014 * lump, 0.034 + 0.015 * lump, 0.04 + 0.02 * lump}},
  }, .k = 0.05, .side = V3{1, 0, 0}});
}
/** The neck, deep and flat, hung low between the shoulders, and under it the dewlap: a fold of skin from the throat to the brisket. */
void throat(Kit& k, const Build& w) {
  Flesh& f = k.flesh;
  const OnHead h = headAt(k);
  const double wide = w.wide, hs = h.s, thick = 1 + 0.75 * w.fat + 0.35 * w.ridge, dl = k.b("dewlap");
  const V3 n0 = k.j("Neck1"), n1 = k.j("Neck2"), n2 = k.j("Neck3"), arm = k.j("LeftUpperArm");
  f.tube({.part = "neck", .bones = {"Chest", "Neck1", "Neck2", "Neck3", "Head"}, .keys = {
    {{0, n0[1] - 0.045, n0[2] - 0.08}, {0.108 * wide, 0.15 * thick, 0.21}},
    {{0, n1[1] - 0.045, n1[2] - 0.03}, {0.082 * wide * thick, 0.12 * thick, 0.152}},
    {{0, n2[1] - 0.035, n2[2] - 0.005}, {0.07 * wide * thick, 0.096 * thick, 0.112}},
    {h(0, 0.0, 0.015), {0.06 * hs, 0.072 * hs, 0.066 * hs}},
  }, .k = 0.055});
  if (dl > 0.05) f.tube({.part = "dewlap", .bones = {"Dewlap"}, .keys = {
    {h(0, -0.085, 0.04), {0.022, 0.024}},
    {{0, n2[1] - 0.125 - 0.022 * dl, n2[2] + 0.0 + 0.01 * dl}, {0.024, 0.035 + 0.012 * dl}},
    {{0, n1[1] - 0.185 - 0.034 * dl, n1[2] + 0.01 + 0.018 * dl}, {0.026, 0.05 + 0.018 * dl}},
    {{0, arm[1] - 0.03 - 0.055 * dl, arm[2] + 0.07 + 0.022 * dl}, {0.028, 0.052 + 0.018 * dl}},
    {{0, arm[1] - 0.14 - 0.03 * dl, arm[2] + 0.005}, {0.03, 0.04 + 0.01 * dl}},
    {{0, arm[1] - 0.16, arm[2] - 0.06}, {0.03, 0.03}},
  }, .k = 0.03});
}
/** The head: a long wedge, flat and broad at the brow, square at the muzzle. */
void skull(Kit& k) {
  Flesh& f = k.flesh;
  const OnHead h = headAt(k);
  const double hs = h.s, mz = k.b("muzzle"), tip = alongAt(TIP, mz), mw = 1.1 - 0.1 * mz;
  const auto m = [&](double v) { return alongAt(v, mz); };
  f.tube({.part = "head", .bones = {"Head"}, .keys = {
    {h(0, 0.02, 0.0), {0.076 * hs, 0.062 * hs, 0.066 * hs}},
    {h(0, 0.014, 0.085), {0.082 * hs, 0.06 * hs, 0.083 * hs}},
    {h(0, 0.008, m(0.18)), {0.064 * hs, 0.052 * hs, 0.076 * hs}},
    {h(0, 0.0, m(0.25)), {0.058 * hs * mw, 0.048 * hs, 0.057 * hs}},
  }, .k = 0.03 * hs, .e = 2.8, .cap = 0.6});
  f.ball({.part = "muzzle", .bone = "Head", .at = h(0, 0.0, tip - 0.04), .r = {0.077 * hs * mw, 0.056 * hs, 0.05 * hs}, .k = 0.03 * hs, .turn = TILT});
  f.ball({.part = "muzzle", .bone = "Head", .at = h(0, -0.052, tip - 0.058), .r = {0.056 * hs * mw, 0.027 * hs, 0.044 * hs}, .k = 0.018 * hs, .turn = TILT});
  // (the poll, a bolster between the horns)
  f.ball({.part = "head", .bone = "Head", .at = h(0, 0.077, 0.0), .r = {0.06 * hs, 0.028 * hs, 0.036 * hs}, .k = 0.03 * hs, .turn = TILT});
  f.both([&] {
    f.ball({.part = "head", .bone = "Head", .at = h(0.045, -0.03, 0.08), .r = {0.037 * hs, 0.068 * hs, 0.07 * hs}, .k = 0.03 * hs, .turn = TILT});
    f.ball({.part = "head", .bone = "Head", .at = h(0.068, 0.064, 0.105), .r = {0.03 * hs, 0.019 * hs, 0.036 * hs}, .k = 0.022 * hs, .turn = TILT});
    f.dig({.cut = "socket", .at = h(EYE[0] + 0.004, EYE[1], EYE[2] + 0.002), .r = 0.021 * hs, .k = 0.012 * hs});
    f.ball({.part = "muzzle", .bone = "Head", .at = h(0.046 * mw, 0.036, tip - 0.026), .r = {0.022 * hs, 0.014 * hs, 0.022 * hs}, .k = 0.016 * hs, .turn = TILT});
    // the bone under the eye and the edge of the cheek
    f.crease({h(0.088, 0.012, 0.13), h(0.068, 0.008, m(0.19)), h(0.06, 0.006, m(0.23))}, 0.011 * hs, -0.0045 * hs);
    f.crease({h(0.085, -0.03, 0.035), h(0.082, -0.066, 0.09), h(0.07, -0.05, 0.145), h(0.066, -0.012, 0.16)}, 0.011 * hs, 0.005 * hs);
    f.crease({h(0.07, 0.066, 0.075), h(0.05, 0.052, 0.06), h(0.075, 0.03, 0.055)}, 0.012 * hs, 0.005 * hs);
  });
  f.mouth({.corner = h(0, -0.028, m(0.2)), .tip = h(0, -0.032, tip + 0.01), .open = 8, .gap = 0.0058 * hs, .sag = 0.006 * hs});
}
/** The left legs, and what shows of the bones on that side of the trunk; `Flesh.both` makes the right ones of it. */
void legs(Kit& k, const Build& b) {
  Flesh& f = k.flesh;
  const double w = b.bulk, wide = b.wide, lean = b.lean, fat = b.fat, dry = 0.8 + 0.2 * w;
  const V3 sh = k.j("LeftUpperArm"), el = k.j("LeftForearm"), wr = k.j("LeftHand"), ba = k.j("LeftPaw"), hp = k.j("LeftThigh"), kn = k.j("LeftShin"), ho = k.j("LeftFoot"), bt = k.j("LeftToe");
  const V3 body = k.j("Body"), loin = k.j("Loin"), hips = k.j("Hips"), side{1, 0, 0};
  const double by = body[1], bz = body[2], ly = loin[1], lz = loin[2], hy = hips[1], hz = hips[2];
  f.limb("fore", 0.05, [&] {
    f.tube({.part = "foreleg", .bones = {"LeftBlade", "LeftUpperArm", "LeftForearm", "LeftHand", "LeftPaw"}, .keys = {
      {{sh[0] * 0.92, sh[1] + 0.17, sh[2] - 0.1}, {0.045 * w, 0.085}},
      {{sh[0] * 1.02, sh[1] + 0.01, sh[2] - 0.045}, {0.062 * w, 0.1}},
      {{el[0], el[1] + 0.01, el[2] + 0.02}, {0.052 * dry, 0.075}},
      {{el[0], (el[1] + wr[1]) / 2, (el[2] + wr[2]) / 2 + 0.01}, {0.04 * dry, 0.047}},
      {{wr[0], wr[1], wr[2] + 0.003}, {0.0405 * dry, 0.042}},
      {{ba[0], (wr[1] + ba[1]) / 2 - 0.005, (wr[2] + ba[2]) / 2 - 0.004}, {0.0205 * dry, 0.0255}},
      {ba, {0.032 * dry, 0.034}},
      {{ba[0], 0.05, ba[2] + 0.018}, {0.03 * dry, 0.031}},
      {{ba[0], 0.026, ba[2] + 0.028}, {0.027 * dry, 0.026}},
    }, .k = 0.02, .side = side});
    f.ball({.part = "foreleg", .bone = "LeftForearm", .at = {el[0], el[1] + 0.02, el[2] - 0.055}, .r = {0.03 * dry, 0.04, 0.03}, .k = 0.03});
    if (fat > 0.1) f.ball({.part = "foreleg", .bone = "LeftUpperArm", .at = {sh[0] * (1.05 + 0.35 * fat), sh[1] + 0.07, sh[2] - 0.05}, .r = {0.05 + 0.06 * fat, 0.13, 0.095}, .k = 0.05});
  });
  f.limb("hind", 0.055, [&] {
    f.tube({.part = "hindleg", .bones = {"LeftThigh", "LeftShin", "LeftFoot", "LeftToe"}, .keys = {
      {{hp[0] * 0.72, hp[1] + 0.05, hp[2] + 0.0}, {0.07 * w, 0.12}},
      {{hp[0] * 0.95, hp[1] - 0.08, hp[2] - 0.012}, {0.066 * w, 0.125}},
      {{kn[0], kn[1] - 0.005, kn[2] - 0.075}, {0.054 * dry, 0.088}},
      {{ho[0], (kn[1] + ho[1]) / 2 - 0.02, (kn[2] + ho[2]) / 2 - 0.02}, {0.036 * dry, 0.052}},
      {{ho[0], ho[1], ho[2] + 0.006}, {0.032 * dry, 0.04}},
      {{bt[0], (ho[1] + bt[1]) / 2 - 0.01, (ho[2] + bt[2]) / 2}, {0.025 * dry, 0.031}},
      {bt, {0.032 * dry, 0.034}},
      {{bt[0], 0.05, bt[2] + 0.018}, {0.03 * dry, 0.031}},
      {{bt[0], 0.026, bt[2] + 0.028}, {0.027 * dry, 0.026}},
    }, .k = 0.02, .side = side});
    // the heel stands out behind the hock
    f.ball({.part = "hindleg", .bone = "LeftFoot", .at = {ho[0], ho[1] + 0.022, ho[2] - 0.032}, .r = {0.017, 0.034, 0.019}, .k = 0.018});
  });
  // what shows of the bones: the hooks of the hips, the pins beside the tail, the hollow of the flank, the ribs
  f.ball({.part = "trunk", .at = {0.142 * wide, hy + 0.07, hz + 0.045}, .r = {0.036, 0.03, 0.05}, .k = 0.04});
  f.ball({.part = "trunk", .at = {0.058 * wide, hy + 0.03, hz - 0.17}, .r = {0.032, 0.04, 0.04}, .k = 0.05});
  if (lean > 0) {
    f.crease({{0.17 * wide, ly + 0.06, lz - 0.03}, {0.2 * wide, ly - 0.01, lz - 0.01}, {0.2 * wide, ly - 0.07, lz + 0.01}}, 0.05, 0.022 * lean);
    for (int i = 0; i < 5; i++) {
      const double z = bz + 0.12 - i * 0.058;
      f.crease({{0.19 * wide, by + 0.05, z + 0.015}, {0.225 * wide, by - 0.07, z - 0.005}, {0.225 * wide, by - 0.19, z - 0.03}}, 0.015, -0.005 * lean);
    }
  }
  f.crease({{sh[0] + 0.02, sh[1] + 0.25, sh[2] - 0.16}, {sh[0] + 0.05, sh[1] + 0.08, sh[2] - 0.165}, {el[0] + 0.05, el[1] + 0.03, el[2] - 0.075}}, 0.018, 0.01);
  f.crease({{hp[0] + 0.02, hp[1] + 0.1, hp[2] + 0.13}, {hp[0] + 0.05, hp[1] - 0.05, hp[2] + 0.14}, {kn[0] + 0.04, kn[1] + 0.02, kn[2] + 0.04}}, 0.018, 0.009);
  f.crease({{sh[0] + 0.02, sh[1] + 0.2, sh[2] - 0.03}, {sh[0] + 0.05, sh[1] + 0.07, sh[2] + 0.02}, {sh[0] + 0.04, sh[1], sh[2] + 0.06}}, 0.016, -0.007);
}
void udder(Kit& k) {
  Flesh& f = k.flesh;
  const double ud = k.b("udder");
  const V3 u = k.j("Udder");
  f.limb("udder", 0.035, [&] {
    f.ball({.part = "udder", .bone = "Udder", .at = {0, u[1] + 0.0, u[2] + 0.03}, .r = {0.088 * ud, 0.09 * ud, 0.13 * ud}, .k = 0.03});
    f.both([&] {
      for (const auto& [x, z] : {V2{0.046, 0.1}, {0.042, -0.03}}) {
        f.ball({.part = "udder", .bone = "Udder", .at = {x * ud, u[1] - 0.03 * ud, u[2] + z * ud}, .r = {0.052 * ud, 0.066 * ud, 0.06 * ud}, .k = 0.018});
        f.tube({.part = "teat", .bones = {"Udder"}, .keys = {{{x * 1.15 * ud, u[1] - 0.08 * ud, u[2] + z * ud}, 0.0155}, {{x * 1.28 * ud, u[1] - 0.135 * ud, u[2] + (z + 0.006) * ud}, 0.0125}}, .k = 0.012});
      }
    });
  });
}
void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const Build w(k);
  const double fur = k.b("fur");
  // (what lies under long hair can be coarser)
  f.cell = 0.0148 + (k.opt("coat") == "mop" ? 0 : 0.0022 * min(1, fur));
  trunk(k, w);
  throat(k, w);
  skull(k);
  f.both([&] { legs(k, w); });
  // the wool of a bison's forehand: curls, not hairs
  if (k.opt("coat") == "front" && fur > 0.3) f.relief([fur, z0 = k.j("Body")[2] + 0.05, y0 = k.j("LeftHand")[1] + 0.05, z1 = k.j("Head")[2] + 0.02](double x, double y, double z) {
    const double v = edge(z, z0, 0.08) * edge(y, y0, 0.06) * (1 - edge(z, z1, 0.06));
    return v > 0 ? 0.034 * fur * v * (noise(x + 0.02 * sin(y * 30), y * 0.75, z, 0.052, 5) - 0.42) : 0;
  }, 0.02);
  // the folds in a buffalo's throat
  if (k.opt("horns") == "swept") f.both([&] {
    const V3 n = k.j("Neck3");
    for (int i = 0; i < 3; i++) f.crease({{0.04, n[1] + 0.05 - 0.02 * i, n[2] - 0.02 - 0.05 * i}, {0.09, n[1] - 0.03 - 0.02 * i, n[2] - 0.0 - 0.05 * i}, {0.06, n[1] - 0.11 - 0.02 * i, n[2] + 0.03 - 0.045 * i}}, 0.011, 0.007);
  });
  if (k.b("udder") > 0.05) udder(k);
  const V3 hips = k.j("Hips");
  const List<Str>& tail = k.skel.roles.tail;
  const V3 end = k.j(tail.back());
  List<TubeKey> dock{{{0, hips[1] + 0.075, hips[2] - 0.1}, 0.03}};
  for (size_t i = 0; i < tail.size(); i++) dock.push_back({k.j(tail[i]), 0.027 - 0.0026 * double(i)});
  dock.push_back({{0, end[1] - 0.09 * k.b("tail"), end[2] + 0.004}, 0.0125});
  f.limb("tail", 0.022, [&] { f.tube({.part = "tail", .bones = listOf<Str>("Hips", tail), .keys = dock, .k = 0.02}); });
  const OnHead h = headAt(k);
  f.finer('z', h(0, 0, 0.03)[2], h(0, 0, 0.45)[2], 1.75);
  f.finer('y', 0, 0.05, 1.25);
}

/** Where the head is, for the paint, which is asked about places and not told of joints. */
struct HeadPlace { V3 at{0, 0.9, 0.6}; };
void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Str& pat = t.pattern;
  const double seed = t.seed;
  const bool leg = p.part == "foreleg" || p.part == "hindleg", head = p.part == "head" || p.part == "muzzle", tail = p.part == "tail", body = !leg && !head && !tail, neck = p.part == "neck";
  const V3 H = t.told.get<HeadPlace>([] { return HeadPlace(); }).at;
  const double ax = abs(p.x), hs = headOf(t), qy = p.y - H[1], qz = p.z - H[2], along = (qz * CP - qy * SP) / hs, up = (qy * CP + qz * SP) / hs, tip = alongAt(TIP, t.body["muzzle"]), wild = noise(p.x, p.y, p.z, 0.09, seed + 40) - 0.5;
  // (a white face or a belt on a coat that is white itself: then the dark is the coat)
  const RGB &coat = c["coat"], &light = c["light"], &dark = c["dark"];
  const RGB& base = (pat == "whiteface" || pat == "belted") && hypot(coat[0] - light[0], coat[1] - light[1], coat[2] - light[2]) < 0.35 ? dark : coat;
  p.set(base);
  const double belly = leg || head ? 0 : p.under(-42, 24), low = leg ? 1 - edge(p.y, H[1] * 0.4 + 0.06 * wild, 0.05) : 0;
  if (pat == "patches") {
    // big islands on the trunk, white legs, a dark head with a blaze
    const double isle = patches(p, 0.42, 0.56, seed + 2, 0.012);
    if (body) p.mix(dark, isle * (1 - belly * edge(p.under(-50, 30), 0.5, 0.2)));
    if (leg) p.mix(dark, isle * edge(p.y, 0.56 * H[1] + 0.05 * wild, 0.015));
    if (tail) p.mix(dark, isle * (1 - edge(p.s, 0.25, 0.03)));
    if (head) p.mix(dark, edge(ax / hs + 0.03 * wild, 0.02 + 0.03 * edge(along, 0.2, 0.16) - 0.012 * edge(up, 0.05, 0.05), 0.006) * (1 - edge(along + 0.05 * wild, tip - 0.1, 0.01)));
  } else if (pat == "mealy") {
    p.mix(dark, 0.5 * edge(neck || p.part == "dewlap" || p.part == "hump" ? 1 : 0, 0.5, 0.1) * edge(p.round + 60 * wild, -20, 30)).mix(light, 0.6 * belly);
    if (leg) p.mix(dark, 0.6 * low).mix(light, 0.45 * edge(-p.side * p.nx, 0.35, 0.3));
    if (p.part == "trunk") p.mix(light, 0.4 * edge(p.round + 20 * wild, 80, 8));
    if (head) p.mix(dark, 0.45 * edge(along, 0.03, 0.06) * edge(up, 0.0, 0.1)).mix(light, edge(along + 0.03 * wild, tip - 0.085, 0.008)).mix(light, 0.7 * (1 - edge(hypot(ax / hs - EYE[0], up - EYE[1], along - EYE[2]), 0.034, 0.02)));
    if (tail) p.mix(dark, edge(p.s, 0.7, 0.2));
  } else if (pat == "shaded") {
    // the forehand darker, the back and the belly lighter
    const double fore = edge(p.z + 0.12 * wild, 0.12, 0.16);
    if (body || leg) p.mix(dark, 0.78 * fore * (0.6 + 0.4 * edge(p.z + 0.1 * wild, 0.3, 0.2)));
    if (p.part == "trunk") p.mix(light, 0.35 * edge(p.round + 20 * wild, 66, 24) * (1 - fore)).mix(dark, 0.35 * belly);
    if (leg) p.mix(dark, 0.8 * low);
    if (head) p.mix(dark, 0.8).mix(light, 0.6 * edge(along + 0.03 * wild, tip - 0.07, 0.012));
    if (tail) p.mix(dark, edge(p.s, 0.5, 0.3));
  } else if (pat == "whiteface") {
    p.mix(dark, 0.35 * edge(p.round, 60, 40) * (body ? 1 : 0)).mix(light, edge(p.under(-46, 20) + 0.3 * wild, 0.5, 0.06) * (body && !neck ? 1 : 0));
    if (p.part == "dewlap") p.mix(light, 1 - edge(ax + 0.03 * wild, 0.062, 0.006));
    if (neck) p.mix(light, max(edge(p.round + 40 * wild, 74, 3), edge(-p.round, 10, 5) * (1 - edge(ax + 0.03 * wild, 0.062, 0.006))));
    if (leg) p.mix(light, 1 - edge(p.y + 0.06 * wild, 0.24 * H[1], 0.012));
    if (head) p.mix(light, 1).mix(base, 1 - edge(hypot((ax / hs - EYE[0]) * 0.8, up - EYE[1] - 0.004, along - EYE[2]) + 0.02 * wild, 0.036, 0.006));
    if (tail) p.mix(light, edge(p.s, 0.6, 0.05));
  } else if (pat == "belted") {
    const double z0 = H[2] * 0.42;
    if (p.part == "trunk" || p.part == "hump") p.mix(light, edge(p.z + 0.1 * wild, -0.3 * z0 - 0.11, 0.012) * (1 - edge(p.z + 0.1 * wild, z0 - 0.11, 0.012)));
  } else if (pat == "speckled") {
    // red sides that break up into flecks, a pale back and belly
    const double side = 1 - edge(abs(p.round - 5) + 70 * wild, 52, 4), fleck = spots(p, 0.05, 0.3, seed + 3);
    if (body) p.mix(dark, max(side * edge(cloud(p.x, p.y, p.z, 0.2, seed), 0.4, 0.02), 0.95 * fleck));
    if (leg) p.mix(dark, max(fleck, patches(p, 0.2, 0.5, seed + 1, 0.02) * edge(p.y, 0.55 * H[1], 0.02)));
    if (head) p.mix(dark, edge(ax / hs + 0.05 * wild, 0.034, 0.006) * (1 - edge(along + 0.04 * wild, tip - 0.075, 0.01)));
    if (tail) p.mix(dark, 1 - edge(p.s + 0.2 * wild, 0.35, 0.02));
  } else {
    p.mix(dark, 0.35 * edge(p.round + 30 * wild, 60, 40) * (body ? 1 : 0)).mix(light, 0.45 * belly);
    if (leg) p.mix(dark, 0.4 * low);
    if (head) p.mix(light, 0.5 * edge(along + 0.03 * wild, tip - 0.075, 0.02));
    if (tail) p.mix(dark, 0.4 * edge(p.s, 0.5, 0.4));
  }
  // bare skin: the udder, the pads of the nose, the lips
  if (p.part == "udder") p.mix(c["udder"], 0.75 + 0.25 * p.under(30, 60));
  if (p.part == "teat") p.set(c["udder"]).tone(0.93);
  if (head && p.on.empty()) p.mix(c["nose"], 0.85 * edge(along, tip - 0.034, 0.008) * edge(-up, 0.018, 0.01));
  if (leg && p.y < 0.05) p.mix(c["hoof"], 1 - edge(p.y, 0.042, 0.006));
  if (p.on == "ear") p.set(pat == "patches" || pat == "speckled" || pat == "shaded" ? dark : coat).mix(dark, 0.2);
  if (p.on == "earIn") p.set(c["earIn"]).mix(dark, 0.1);
  // (long hair is of many strands, no two the same)
  if (p.on == "lock" && pat != "patches") {
    const double v = hash(floor(p.x * 997) + 31 * floor(p.y * 997) + 57 * floor(p.z * 997)), far = pat == "shaded" ? 0.45 : 1;
    p.mix(dark, 0.35 * far * edge(v, 0.6, 0.3)).mix(light, 0.3 * far * edge(1 - v, 0.65, 0.3));
  }
  if (p.on == "tuft" && (pat == "patches" || pat == "whiteface" || pat == "speckled")) p.set(light);
}

// ---- its horns and its hair -------------------------------------------------------------------------------------------------------------------
/** The horn in the measures of this head: a smooth way along it, and how thick it is there. */
struct Horn {
  Curve at;
  /** How flat it is, 1 for a round one. */
  double flat = 1;
  double thick = 0, rings = 0, taper = 0;
  double r(double f) const { return thick * (f < 0.12 ? 1.12 - f : 1) * max(0.09, 1 - 0.86 * pow(f, taper)) * (1 + 0.07 * cos(f * rings * 2 * PI / 0.6) * max(0.0, 1 - f / 0.6)); }
};
Opt<Horn> hornLine(const Kit& k) {
  /** The line of the left horn from the poll, along the world's axes and in the head's own size. */
  struct Shape { List<V3> at; double r; int rings; Opt<double> flat; };
  static const Named<Shape> HORNS{
    {"short", {{{0.03, 0, 0}, {0.075, 0.018, 0.004}, {0.118, 0.045, 0.028}, {0.128, 0.09, 0.055}}, 0.024, 3, {}}},
    {"long", {{{0.03, 0, 0}, {0.12, -0.004, 0.012}, {0.215, 0.01, 0.05}, {0.285, 0.085, 0.075}, {0.305, 0.19, 0.05}}, 0.0255, 5, {}}},
    {"wide", {{{0.03, 0, 0}, {0.16, 0.012, -0.012}, {0.32, -0.018, 0.02}, {0.46, 0.02, 0.055}, {0.575, 0.12, 0.03}}, 0.0275, 6, {}}},
    {"swept", {{{0.03, -0.004, 0}, {0.11, 0.0, -0.045}, {0.185, 0.012, -0.15}, {0.2, 0.05, -0.265}, {0.14, 0.105, -0.35}}, 0.041, 11, 0.6}},
    {"lyre", {{{0.028, 0, -0.004}, {0.08, 0.055, -0.025}, {0.122, 0.13, -0.055}, {0.122, 0.205, -0.055}, {0.09, 0.27, -0.03}}, 0.0235, 5, {}}},
  };
  const Shape* H = HORNS.find(k.opt("horns"));
  if (!H) return {};
  const OnHead h = headAt(k);
  const double hs = h.s, g = k.b("horns");
  const V3 root = h(0, 0.08, 0.004);
  return Horn{
    .at = curve(mapped(H->at, [&](const V3& p) { return Vec3((0.03 + (p[0] - 0.03) * g) * hs, root[1] + p[1] * g * hs, root[2] + p[2] * g * hs); })),
    .flat = orElse(H->flat, 1), .thick = H->r * hs * (0.55 + 0.45 * g), .rings = double(H->rings), .taper = H->flat ? 1.9 : 1.35,
  };
}
void horns(Kit& k) {
  const auto l = hornLine(k);
  if (!l) return;
  const Skin head = k.on("Head");
  k.sides([&](int s) {
    const auto piece = [&](std::string_view channel, double a, double b, int n) {
      const List<Vec3> pts = filled(n + 1, [&](int i) { Vec3 p = l->at(a + ((b - a) * i) / n); p.x *= s; return p; });
      sweep(k.sink(channel), pts, [&](double f) { const double r = l->r(a + (b - a) * f); return Girth(r * l->flat, r); }, head, {.cols = k.n(10), .caps = true, .up = {0, 1, 0}});
    };
    piece("horn", 0, 0.74, 26);
    piece("hornTip", 0.735, 1, 8);
  });
}
/** The long coats: `fur` long, from the head `h` to the hocks. */
class LongHair {
  Kit& k;
  const OnHead h;
  const double fur;
  const V3 sh, el, wr;
  using Way = Fn<Vec3(const Vec3& p, const Vec3& n)>;
  using Where = Fn<double(const ShagAt& q)>;

  static bool trunk(const ShagAt& q) { return q.part == "trunk" || q.part == "hump"; }
  static bool throat(const ShagAt& q) { return q.part == "neck" || q.part == "dewlap"; }
  /** Hair that all hangs one way. */
  static Way hangs(double z) { return [z](const Vec3&, const Vec3&) { return Vec3(0, -1, z); }; }

 public:
  LongHair(Kit& k, double fur) : k(k), h(headAt(k)), fur(fur), sh(k.j("LeftUpperArm")), el(k.j("LeftForearm")), wr(k.j("LeftHand")) {}

  /** Curtains of it: down the flanks, longer under the belly, on the neck, the thighs and the forearms. */
  void allOver() {
    const auto strew = [&](const Where& where, double len, double gap, double wide, const Way& way) { k.shag(where, {.len = len * fur, .wide = wide, .thick = 0.42, .droop = 0.25, .points = 4, .belly = 0.4, .gap = gap, .rise = 0.12, .way = way}); };
    strew([](const ShagAt& q) { return trunk(q) ? (q.round > 72 ? 0.35 : q.round > -30 ? 0.95 : 0.5) : throat(q) ? 0.95 : 0; }, 0.115, 0.056, 0.0235, [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.35, -1, -0.28); });
    k.shag([](const ShagAt& q) { return trunk(q) && q.round < -14 && q.round > -62 ? 1 : 0; }, {.len = 0.15 * fur, .wide = 0.0235, .thick = 0.42, .droop = 0.4, .points = 4, .belly = 0.4, .gap = 0.043, .rise = 0.05, .seed = 3, .way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.1, -1, -0.15); }});
    strew([y0 = wr[1] + 0.02](const ShagAt& q) { return (q.part == "foreleg" && q.y > y0) || (q.part == "hindleg" && q.s < 0.62) ? 0.9 : 0; }, 0.085, 0.046, 0.019, hangs(-0.12));
    strew([z1 = h(0, 0, 0.12)[2], y1 = h(0, 0.03, 0.05)[1]](const ShagAt& q) { return q.part == "head" && q.z < z1 && q.y < y1 ? 0.9 : 0; }, 0.05, 0.03, 0.013, hangs(-0.5));
  }
  /** A fringe from the shoulder to the thigh that all but sweeps the ground, over a smooth back. */
  void skirt() {
    const ShagOptions o{.wide = 0.024, .thick = 0.5, .droop = 0.3, .points = 5, .belly = 0.5, .gap = 0.042, .rise = 0.06};
    const double low = k.j("Body")[1] - 0.2, hem = max(0.06, low - 0.1);
    for (const auto& [from, to, seed] : {V3{-62, -32, 1}, {-32, -8, 2}, {-8, 14, 3}}) {
      ShagOptions s = o;
      s.seed = seed, s.len = (0.62 + 0.12 * seed) * hem * min(1.15, 0.45 + 0.5 * fur), s.way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.12, -1, -0.1); };
      k.shag([a = from, b = to](const ShagAt& q) { return trunk(q) && q.round > a && q.round <= b ? 0.95 : 0; }, s);
    }
    ShagOptions s = o;
    s.len = 0.2 * fur, s.way = hangs(-0.1);
    k.shag([y0 = el[1] - 0.03, y1 = sh[1] + 0.06](const ShagAt& q) { return q.part == "foreleg" && q.y > y0 && q.y < y1 ? 0.95 : q.part == "hindleg" && q.s < 0.45 && q.s > 0.1 ? 0.9 : 0; }, s);
    for (const bool under : {false, true}) {
      s.len = 0.17 * fur, s.rise = under ? 0.92 : 0.06;
      k.shag([under](const ShagAt& q) { return (q.part == "dewlap" || (q.part == "neck" && q.round < 0)) && (q.n.y < -0.7) == under ? 0.95 : 0; }, s);
    }
    s.len = 0.075 * fur, s.wide = 0.018, s.rise = 0.2, s.way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.6, -0.5, -0.7); };
    k.shag([](const ShagAt& q) { return (q.part == "hump" && q.round > 35) || (q.part == "neck" && q.round > 25) ? 0.8 : 0; }, s);
  }
  /** A woolly cape over the shoulders (its curls are in the flesh), its rim, a beard, breeches on the forelegs; the hindquarters bare. */
  void cape() {
    const ShagOptions o{.wide = 0.019, .thick = 0.6, .droop = 0.2, .points = 4, .belly = 0.4, .gap = 0.041, .rise = 0.2};
    const double rim = k.j("Body")[2] + 0.03;
    const auto caped = [rim](const ShagAt& q) { return (trunk(q) && q.z > rim) || throat(q); };
    ShagOptions s = o;
    s.len = 0.09 * fur, s.way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.3, -0.8, -1); };
    k.shag([rim](const ShagAt& q) { return trunk(q) && q.z > rim - 0.02 && q.z < rim + 0.05 + 0.02 * sin(q.y * 40) && q.round > -60 ? 0.95 : 0; }, s);
    s = o, s.len = 0.12 * fur, s.seed = 2, s.way = hangs(-0.15);
    k.shag([caped](const ShagAt& q) { return caped(q) && q.round < -12 && q.n.y > -0.75 ? 0.95 : 0; }, s);
    s = o, s.len = 0.12 * fur, s.seed = 2, s.rise = 0.9;
    k.shag([caped](const ShagAt& q) { return caped(q) && q.n.y <= -0.75 ? 0.95 : 0; }, s);
    s = o, s.gap = 0.038, s.len = 0.115 * fur, s.rise = 0.16, s.way = hangs(-0.15);
    k.shag([y0 = wr[1] + 0.03](const ShagAt& q) { return q.part == "foreleg" && q.y > y0 ? 0.95 : 0; }, s);
    s = o, s.gap = 0.03, s.len = 0.075 * fur, s.wide = 0.018, s.way = hangs(-0.2);
    k.shag([y1 = h(0, 0.02, 0.05)[1], z1 = h(0, 0, 0.15)[2]](const ShagAt& q) { return q.part == "head" && q.y < y1 && q.z < z1 ? 0.95 : 0; }, s);
    const V3 chin = h(0, -0.08, 0.1);
    const double hs = h.s;
    const Skin jaw = k.on("Jaw");
    for (int i = 0; i < 26; i++) {
      const double a = i * 2.4, r = 0.034 * sqrt(double(i) / 26) * hs;
      k.lock(V3{cos(a) * r, chin[1] + 0.02, chin[2] + 0.03 + sin(a) * r * 1.5}, V3{cos(a) * 0.15, -1, -0.1 + 0.1 * sin(a)}, {.len = 0.2 * fur * hs * (0.7 + 0.5 * hash(i)), .wide = 0.018 * hs, .thick = 0.7, .curl = 0.15 * (hash(i * 3) - 0.5), .skin = jaw, .points = 5, .belly = 0.4});
    }
  }
};
/** The tuft of the tail, the forelock, and the long coats. */
void hair(Kit& k) {
  const OnHead h = headAt(k);
  const double hs = h.s, fur = k.b("fur"), long_ = k.b("tail");
  const Str kind = k.opt("coat");
  const List<Str>& tail = k.skel.roles.tail;
  const V3 last = k.j(tail.back()), before = k.j(tail[tail.size() - 2]);
  const auto tuft = [&](const V3& at, const Str& bone, int n, double len, double wide, double out) {
    const Skin skin = k.on(bone);
    for (int i = 0; i < n; i++) {
      const double a = i * 2.4, r = 0.35 + 0.65 * hash(i * 7.3 + n);
      k.lock(V3{at[0] + cos(a) * 0.006, at[1] - 0.05 * long_ * hash(i * 3.1), at[2] + sin(a) * 0.006}, V3{cos(a) * out * r, -1, sin(a) * out * r}, {.len = len * (0.75 + 0.5 * hash(i * 1.7)), .wide = wide, .thick = 0.6, .skin = skin, .points = 4, .on = "tuft", .belly = 0.45});
    }
  };
  tuft(last, tail.back(), 13, 0.13 * (0.6 + 0.4 * long_), 0.019, 0.24);
  if (kind == "skirt" && fur) for (size_t i = 1; i < tail.size(); i++) tuft(k.j(tail[i]), tail[i], 9, (0.2 + 0.02 * double(i - 1)) * long_, 0.026, 0.3);
  else tuft({before[0], (before[1] + last[1]) / 2, before[2]}, tail.back(), 7, 0.12 * (0.6 + 0.4 * long_), 0.013, 0.16);
  // a forelock on the poll
  const double mop = kind == "all over" ? fur : kind == "front" ? 0.75 * fur : kind == "mop" ? 0.7 * fur : 0.3 * fur;
  const int n = toInt(round(10 + 16 * mop));
  const Skin head = k.on("Head");
  for (int i = 0; i < n; i++) {
    const int row = i / 7;
    const double x = (double(i % 7) / 6 - 0.5) * (0.09 + 0.03 * mop) + 0.012 * (hash(i) - 0.5);
    k.lock(h(x, 0.098 - 0.012 * row * (1 - 0.3 * mop), -0.004 + 0.026 * row), V3{x * (3.2 - 1.2 * mop), -SP + 0.75 - 0.42 * mop, CP}, {.len = (0.055 + 0.105 * mop) * hs * (0.75 + 0.5 * hash(i * 2.9)), .wide = (0.013 + 0.007 * mop) * hs, .droop = 0.42 - 0.06 * mop, .curl = 0.3 * (hash(i * 5.1) - 0.5), .skin = head, .points = 5});
  }
  if (fur < 0.3 || kind == "mop") return;
  LongHair coat(k, fur);
  if (kind == "all over") coat.allOver();
  else if (kind == "skirt") coat.skirt();
  else coat.cape();
}

/** The eyes with their lashes, the ears, the wet pad of the nose, and the tongue. */
void face(Kit& k) {
  const OnHead h = headAt(k);
  const double hs = h.s, e = k.b("ears"), mz = k.b("muzzle"), tip = alongAt(TIP, mz), mw = 1.1 - 0.1 * mz;
  const Skin head = k.on("Head");
  const V3 c = h(EYE);
  k.eye({.at = c, .r = 0.0245 * hs, .dir = {0.9, 0.12, 0.62}, .iris = 0.92, .pupil = 0.62, .shape = "bar", .lid = 24, .slant = -7, .rim = 0.3});
  // lashes, long and turned up
  k.sides([&](int s, const Str& side) {
    const Vec3 z = Vec3(0.9 * s, 0.12, 0.62).normalize(), x = Vec3(0, 1, 0).cross(z).normalize(), y = Vec3().crossVectors(z, x);
    const double R = 0.0245 * hs * (1 + 0.12 * k.traits.toon) * 1.08, lift = rad(40);
    const Skin lid = k.on(side + "Lid");
    for (int i = 0; i < 6; i++) {
      const double w = ((i - 2.5) * 21 * PI) / 180;
      const Vec3 d = x.clone().multiplyScalar(sin(w)).addScaledVector(z, cos(w) * cos(lift)).addScaledVector(y, cos(w) * sin(lift));
      k.lock(v3(c).setX(c[0] * s).addScaledVector(d, R * 0.97), d.clone().addScaledVector(y, 0.25), {.len = 0.017 * hs, .wide = 0.0034 * hs, .droop = -0.35, .skin = lid, .points = 3, .sink = "lash"});
    }
  });
  k.ear({.line = mapped(earLine(k.traits), [&](const V3& q) { return h(q); }), .face = k.opt("ears") == "hanging" ? V3{0.1, -0.1, 1} : V3{0.05, -0.35, 1}, .wide = [&](double v) { return 0.046 * (0.4 + 0.6 * e) * hs * pow(sin(PI * min(1, 0.14 + 0.84 * v)), 0.7); }, .cup = 0.55});
  // the wet pad of the nose with its two nostrils
  k.bead("nose", h(0, 0.006, tip - 0.026), {0.061 * hs * mw, 0.039 * hs, 0.044 * hs}, head, {.rows = 12, .cols = 20, .warp = [](Vec3& p) {
    p.x *= 1 + 0.16 * p.y;
    p.y -= 0.12 * p.x * p.x;
    if (p.z > 0.3) p.z -= 0.1 * exp(-pow(p.x / 0.13, 2));
  }, .turn = TILT});
  k.sides([&](int s) {
    const V3 a = h(0.034 * mw, 0.02, tip + 0.0065);
    k.bead("nostril", {a[0] * s, a[1], a[2]}, {0.0155 * hs, 0.0095 * hs, 0.0065 * hs}, head, {.warp = [s](Vec3& p) { p.y += 0.35 * p.x * p.x * (p.x * s > 0 ? 1.4 : 0.4); }, .turn = V3{32, 30.0 * s, 26.0 * s}});
  });
  // a long tongue that reaches into its nostrils
  k.cord("tongue", {h(0, -0.036, alongAt(0.175, mz)), h(0, -0.036, alongAt(0.21, mz)), h(0, -0.037, alongAt(0.25, mz)), h(0, -0.04, tip - 0.036)}, Girth(0.0065 * hs, 0.024 * hs), SkinAt(k.chain({"Tongue", "Tongue2"})));
  k.bead("tongue", h(0, -0.04, tip - 0.036), {0.024 * hs, 0.0066 * hs, 0.022 * hs}, k.on("Tongue2"), {.turn = TILT});
}
void parts(Kit& k) {
  const OnHead h = headAt(k);
  const double hs = h.s, tip = alongAt(TIP, k.b("muzzle")), hoofed = 0.85 + 0.15 * k.b("bulk"), ud = k.b("udder");
  k.traits.told.set(HeadPlace{h.j});
  face(k);
  k.anchor("nose", {.bone = "Head", .at = h(0, 0.0, tip + 0.018), .up = V3{0, -SP, CP}, .ahead = V3{0, CP, SP}, .r = 0.05 * hs});
  k.anchor("mouth", {.bone = "Jaw", .at = h(0, -0.036, tip - 0.01), .up = V3{0, CP, SP}, .ahead = V3{0, -SP, CP}, .r = 0.05 * hs});
  const V3 u = k.j("Udder"), bd = k.j("Body");
  k.anchor("udder", {.bone = ud > 0.05 ? "Udder" : "Hips", .at = V3{0, u[1] - 0.1 * ud, u[2] + 0.04}, .up = V3{0, -1, 0}, .ahead = V3{0, 0, 1}, .r = 0.09});
  // a girth goes behind the hump, not over it
  const double hump = k.b("hump") * (k.opt("hump") == "lump" ? 1 : 0.4);
  const V3 at{0, bd[1] - 0.04, k.j("LeftForearm")[2] - 0.07 - 0.075 * min(1, hump)};
  const auto wide = k.flesh.hit(at, {1, 0, 0}, 2, true);
  if (hump > 0.2 && wide) k.anchor("girth", {.bone = "Body", .at = at, .r = wide->x});
  if (const auto horn = hornLine(k)) k.sides([&](int s) {
    const Vec3 p = horn->at(1), q = horn->at(0.9);
    k.anchor(s > 0 ? "hornL" : "hornR", {.bone = "Head", .at = {p.x * s, p.y, p.z}, .up = {(p.x - q.x) * s, p.y - q.y, p.z - q.z}, .ahead = {0, 0.1, 1}, .r = horn->r(0.9)});
  });
  for (const Str bone : {"Paw", "Toe"}) {
    const V3 j = k.j("Left" + bone);
    k.hoof(bone, {j[0], 0, j[2] + 0.036}, {0.041 * hoofed, 0.05 * hoofed}, 0.052, true);
    // the dew claws behind the fetlock
    k.sides([&](int s, const Str& side) {
      for (const double d : {-0.016, 0.016}) k.bead("hoof", {(j[0] + d) * s, j[1] - 0.008, j[2] - 0.034}, {0.0085, 0.013, 0.0085}, k.on(side + bone), {.rows = 5, .cols = 7, .turn = V3{20, 0, 0}});
    });
  }
  horns(k);
  hair(k);
}

// ---- how cattle move ---------------------------------------------------------------------------------------------------------------------------
using A = ClipContext;

/** The soft things under it swing after the body: the dewlap and the udder, `u` in rounds. */
void swing(APose& p, double u, double much) {
  p.turn("Dewlap", 3 * much * wave(u * 2 + 0.1), 0, 7 * much * wave(u - 0.12)).turn("Udder", 5 * much * wave(u * 2 + 0.35), 0, 9 * much * wave(u + 0.4));
}
/** Chewing as they do it: the jaw goes down, over to one side and grinds back across. `at` in rounds. */
void chew(APose& p, double at, double much = 1) {
  p.jaw(much * (3.5 + 3.5 * wave(at)));
  p.turn("Jaw", 0, 9 * much * wave(at + 0.22), 3 * much * wave(at + 0.22));
  p.head({.tilt = 1.2 * much * wave(at + 0.2)});
}
/** Eight seconds of the cud: nine chews, a swallow that runs down the throat, a pause, and the next one comes up. */
void cud(APose& p, double t, double much = 1) {
  const double k = hold(t, 0.35, 0.7, 6.3, 6.6), gulp = hold(t, 6.5, 6.75, 6.85, 7.1), up = hold(t, 7.3, 7.6, 7.7, 8);
  chew(p, t * 1.5, k * much);
  p.neck({.up = (-3 * gulp + 4 * up) * much}).head({.up = (5 * gulp - 3 * up) * much});
  p.turn("Dewlap", 5 * gulp * much, 0, 0);
  p.blink(max(0.32 * much, blinks(t, 1.6, 4, 6.8)));
}
/** The tail thrown over the back to a side, -1 to 1. */
void lash(APose& p, double side) {
  const double k = abs(side);
  p.tail({.up = 30 * k, .left = 34 * side, .curl = 34 * k, .sweep = 86 * side});
}
/** A raised tail hangs over at its end, like the handle of a pump. */
void pump(APose& p, double k) { p.tail({.curl = -62 * k}); }
/** How big the head is, by where its eye is. */
double headSize(const Skel& s) { return s.where("LeftEye").x / EYE[0]; }
/**
 * Down on its knees and down altogether: `kl` and `kr` the left and the right foreknee on the ground, `h` the
 * hindquarters down with everything on the ground. Worked out from the bones, so that the knees meet the ground on every breed.
 */
void couch(APose& p, const A& a, double kl, double kr, double h) {
  const Skel& s = p.skel;
  const Vec3 &root = s.where("Body"), &hip = s.where("LeftThigh"), &sh = s.where("LeftUpperArm"), &el = s.where("LeftForearm"), &wr = s.where("LeftHand"), &ba = s.where("LeftPaw");
  const auto len = [](const Vec3& x, const Vec3& y) { return hypot(x.y - y.y, x.z - y.z); };
  const double deep = 0.7 + 0.3 * a.body["bulk"], rest = 0.05 + 0.285 * deep, all = root.y - rest, k = (kl + kr) / 2, up = len(sh, el), fo = len(el, wr), wrist = 0.042;
  // (on both knees the forearms stand upright, or lie ahead if it is too low for that)
  const double kneel = max(0, min(all, el.y - fo * 0.96 - wrist)), front = kneel * k + (all - kneel) * h, back = all * h, pitch = deg(atan2(back - front, sh.z - hip.z));
  const double sunk = back + ((front - back) * (root.z - hip.z)) / (sh.z - hip.z);
  p.up += pitch;
  p.y -= sunk / a.L;
  p.roll += 5 * h;
  // what hangs gives way to the ground, and a head that is carried low (a bison's) comes up out of it
  if (h > 0) {
    p.scales.set("Dewlap", {1 + 0.12 * h, 1 - 0.42 * h, 1}).set("Udder", {1 + 0.1 * h, 1 - 0.3 * h, 1});
    p.turn("Dewlap", 26 * h, 0, 0);
  }
  const Vec3 &hd = s.where("Head"), &n1 = s.where("Neck1");
  const double nose = hd.y + OnHead{{0, 0, 0}, headSize(s)}(0, -0.03, alongAt(TIP, a.body["muzzle"]))[1] - front, lift = deg(atan2(max(0.0, 0.34 - nose), hd.z - n1.z)) + 5 * h * a.body["dewlap"];
  p.neck({.up = lift}).head({.up = -0.4 * lift});
  // where the shoulder is now, and how the bones of the leg stand (degrees ahead of straight down)
  const double c = cos(rad(pitch)), n = sin(rad(pitch)), y0 = root.y - sunk, Sy = y0 + (sh.y - root.y) * c + (sh.z - root.z) * n, Sz = root.z + (sh.z - root.z) * c - (sh.y - root.y) * n;
  const auto way = [](double y, double z) { return deg(atan2(z, -y)); };
  const double r0 = way(el.y - sh.y, el.z - sh.z), r1 = way(wr.y - el.y, wr.z - el.z), r2 = way(ba.y - wr.y, ba.z - wr.z);
  for (int i = 0; i < 2; i++) {
    const double ki = i ? kr : kl;
    if (ki <= 0) continue;
    // two bones from the shoulder to the knee on the ground, the elbow behind
    const double dy = wrist - Sy, dz = el.z + 0.05 + 0.02 * i + (sh.z - el.z + 0.075 + 0.03 * i) * h - Sz, d = min(up + fo - 0.002, max(abs(up - fo) + 0.002, hypot(dy, dz)));
    const double t = way(dy, dz), b = deg(acos(clamp((up * up + d * d - fo * fo) / (2 * up * d), -1, 1))), g = deg(acos(clamp((fo * fo + d * d - up * up) / (2 * fo * d), -1, 1)));
    const double wu = t - b, wf = t + g, wc = -99, j0 = wu - r0 - pitch, j1 = wf - r1 - j0 - pitch, j2 = wc - r2 - j0 - j1 - pitch;
    p.leg(i ? "FR" : "FL", {.flat = 1 - ki, .free = ki, .joints = {j0, j1, j2, -12}});
  }
  if (h > 0) {
    // the hind legs folded out to its left, the near one ahead of the other
    p.leg("HL", {.out = 0.24 * h, .up = -0.05 * h, .ahead = 0.42 * h, .lay = h, .splay = 26 * h, .toe = 16 * h});
    p.leg("HR", {.out = -0.02 * h, .up = -0.05 * h, .ahead = 0.5 * h, .lay = h, .splay = 8 * h, .toe = -6 * h});
  }
}
/** Lying as cattle do, its feet under it. */
void lying(APose& p, const A& a) {
  couch(p, a, 1, 1, 1);
  p.tail({.up = -6, .sweep = 40});
}
/** Asleep: the neck laid round and the muzzle on its own flank. */
void curled(APose& p, double k, const A& a) {
  p.neck({.up = (-44 - orElse(a.manner.neck, 0)) * k, .left = 124 * k, .tilt = -14 * k}).head({.up = 14 * k, .left = 38 * k, .tilt = 6 * k});
  p.ears({.back = 8 * k, .out = 10 * k}, 'L').ears({.back = 14 * k, .out = -30 * k}, 'R');
}
/**
 * The muzzle on the ground, `over` leg lengths above it. (`APose.muzzle` bends a neck in all its joints alike and tries
 * its utmost first, where a long one has curled in under the chest and come up again: here the bend is found from
 * straight on, most of it at the root of the neck, and what a short neck lacks the forehand comes down.)
 */
void browse(APose& p, const A& a, double k, double over = 0.035) {
  p.up -= 5 * k;
  p.y -= 0.03 * k;
  p.z += 0.02 * k;
  const char* chain[] = {"Body", "Chest", "Neck1", "Neck2", "Neck3", "Head"};
  constexpr double share[] = {0.56, 0.25, 0.19}, chest = 7;
  const double graze = orElse(a.manner.graze, 38), up0 = -orElse(a.manner.neck, 0) / 3;
  const V3 tip = OnHead{{0, 0, 0}, headSize(p.skel)}(0, -0.012, alongAt(TIP, a.body["muzzle"]) + 0.012);
  // how high the muzzle is with the neck bent so far
  const auto high = [&](double bend) {
    double y = p.skel.where(chain[0]).y + p.y * a.L, turn = -p.up;
    for (int i = 1; i < 6; i++) {
      const Vec3 &to = p.skel.where(chain[i]), &from = p.skel.where(chain[i - 1]);
      const double dy = to.y - from.y, dz = to.z - from.z;
      y += dy * cos(rad(turn)) - dz * sin(rad(turn));
      turn += i == 1 ? chest : i < 5 ? up0 + bend * share[i - 2] : 0;
    }
    return y + tip[1] * cos(rad(graze)) - tip[2] * sin(rad(graze));
  };
  const double goal = over * a.L + 0.008;
  double x = 0, y = 104;
  for (int i = 0; i < 14; i++) {
    const double c = (x + y) / 2;
    if (high(c) > goal) x = c;
    else y = c;
  }
  const double bend = (x + y) / 2, more = max(0.0, high(bend) - goal);
  p.y -= (more * 0.9 * k) / a.L;
  p.turn("Chest", chest * k);
  for (int i = 0; i < 3; i++) p.turn(chain[i + 2], bend * share[i] * k);
  p.turn("Head", (graze + p.up - chest - 3 * up0 - bend + orElse(a.manner.head, 0)) * k);
  p.shift("FL", {.out = (0.03 + 0.3 * more) * k, .ahead = 0.17 * k}).shift("FR", {.out = (0.03 + 0.3 * more) * k, .ahead = -0.1 * k});
}
/** The horns held out ahead, `k` of the way: the neck low and the brow upright. */
void lower(APose& p, const A& a, double k) {
  p.neck({.up = (-34 - orElse(a.manner.neck, 0)) * k}).head({.up = (-26 - orElse(a.manner.head, 0)) * k});
}

constexpr auto clip = clipOf;
/** A clip of the plan with more laid over it. */
AnimalClip also(std::string_view name, const Fn<void(APose& p, double u)>& more) {
  const AnimalClip& q = QUADRUPED()[name];
  return q.with({.fn = [fn = q.fn, more](APose& p, double t, double u, const A& a) { fn(p, t, u, a), more(p, u); }});
}

/** Going, leaping, lying down and sleeping. */
OwnClips goingAndResting() {
  return {
    // cattle do not sit and do not creep
    {"Sit", std::nullopt}, {"SitDown", std::nullopt}, {"StandUp", std::nullopt}, {"Sneak", std::nullopt},
    {"Walk", also("Walk", [](APose& p, double u) { swing(p, u, 0.8); })},
    {"WalkBack", also("WalkBack", [](APose& p, double u) { swing(p, u, 0.5); })},
    {"Trot", also("Trot", [](APose& p, double u) { swing(p, u, 1.2), pump(p, 0.6); })},
    {"Canter", also("Canter", [](APose& p, double u) { swing(p, u, 1.4), pump(p, 0.8); })},
    {"Run", also("Run", [](APose& p, double u) { swing(p, u, 1.7), pump(p, 1); })},
    {"Jump", clip("Jump", "move", 1.3, false, [](APose& p, double t, double, const A& a) {
      carried(p, a, ramp(t, 0.2, 0.45));
      // heavy: it rocks back, heaves the forehand up and throws the rest after it
      const double g = hold(t, 0, 0.3, 0.34, 0.5), v = clamp((t - 0.46) / 0.42, 0, 1), rise = 4 * v * (1 - v), land = hold(t, 0.84, 0.98, 1.04, 1.3);
      p.y += -0.17 * g + 0.4 * rise - 0.15 * land;
      p.z -= 0.05 * g;
      p.up += keys(t, {{0, 0}, {0.24, 4}, {0.36, 6}, {0.52, 19}, {0.7, 0}, {0.88, -14}, {1.04, -3}, {1.3, 0}});
      p.spine({.arch = 9 * g - 6 * rise + 9 * land});
      const double fore = hold(t, 0.3, 0.42, 0.76, 0.9), hind = hold(t, 0.46, 0.58, 0.82, 0.94);
      p.leg("F", {.up = 0.4 * rise + 0.34 * hold(t, 0.27, 0.5, 0.62, 0.88), .ahead = keys(t, {{0.3, 0}, {0.52, 0.12}, {0.8, 0.24}, {0.94, 0.05}, {1.3, 0}}), .flat = 1 - fore, .curl = 50 * fore, .flex = 88 * hold(t, 0.34, 0.52, 0.62, 0.84)});
      p.leg("H", {.up = 0.4 * rise + 0.12 * hold(t, 0.6, 0.76, 0.8, 0.94), .ahead = keys(t, {{0, 0}, {0.3, 0.1}, {0.54, -0.3}, {0.76, -0.06}, {0.94, 0.14}, {1.3, 0}}), .flat = 1 - hind, .tip = 34 * hold(t, 0.34, 0.46, 0.47, 0.56), .curl = 44 * hind});
      p.level(0.7);
      p.tail({.up = 30 * hold(t, 0.4, 0.62, 0.72, 1.1), .curl = -40 * hold(t, 0.4, 0.62, 0.72, 1.1)});
      p.ears({.back = 24 * hold(t, 0.38, 0.54, 0.86, 1.2)});
      swing(p, t * 1.6, 1.8 * hold(t, 0.3, 0.5, 1, 1.3));
    }, {.marks = {{"leap", 0.46}, {"land", 0.88}}})},
    {"LieDown", clip("Lie down, knees first", "rest", 3.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // it looks at the place, goes down on one knee and the other, and then lets the hindquarters fall
      const double kl = ramp(t, 0.55, 1.15), kr = ramp(t, 0.95, 1.6), h = keys(t, {{1.7, 0}, {2.7, 1.0}, {2.9, 0.975}, {3.2, 1}}), s = hold(t, 0, 0.7, 1.4, 2.4);
      couch(p, a, kl, kr, h);
      p.neck({.up = -26 * s + 5 * hold(t, 2.2, 2.6, 2.8, 3.5)}).head({.up = 12 * s});
      p.z += 0.05 * hold(t, 1.5, 1.9, 2.2, 2.9);
      p.roll += -2.5 * hold(t, 0.4, 0.8, 1, 1.4) + 5 * hold(t, 1.7, 2.3, 2.5, 3.1);
      p.shift("HL", {.ahead = 0.12 * hold(t, 1.2, 1.6, 1.8, 2.4)});
      p.tail({.up = 10 * hold(t, 1.7, 2.1, 2.3, 2.9) - 6 * h, .sweep = 40 * h});
      swing(p, t * 0.8, 0.6 * hold(t, 0.6, 1.2, 2.8, 3.4));
      p.ears({.back = 8 * s});
      p.blink(blinks(t, 1.2, 2.75));
    }, {.into = "Lie", .marks = {{"knees", 1.4}, {"down", 2.7}}})},
    {"Lie", clip("Lie, its feet under it", "rest", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      lying(p, a);
      p.breathe(u * 2, 1.2);
      p.neck({.up = 3 * wave(u + 0.3), .left = 12 * wave(u)}).head({.left = 8 * wave(u), .tilt = 3 * wave(u + 0.2)});
      p.tail({.wave = 4, .at = u});
      p.ears({.turn = 20 * hold(t, 1.4, 1.55, 1.7, 1.9) + 20 * hold(t, 1.9, 2.05, 2.2, 2.5)}, 'R').ears({.back = 16 * hold(t, 4, 4.1, 4.2, 4.4)}, 'L');
      p.blink(blinks(t, 0.7, 2.9, 4.8));
    }, {})},
    {"FallAsleep", clip("Lay its head on its flank", "rest", 3, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      lying(p, a);
      const double nod = hold(t, 0.1, 0.6, 0.8, 1.1);
      p.neck({.up = -12 * nod}).head({.up = -8 * nod});
      curled(p, ramp(t, 1, 2.8), a);
      p.blink(keys(t, {{0, 0}, {0.6, 0.8}, {0.95, 0.3}, {2, 0.5}, {2.8, 1}}));
    }, {.into = "Sleep"})},
    {"Sleep", clip("Sleep", "rest", 5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      lying(p, a);
      curled(p, 1, a);
      p.breathe(u, 2);
      p.blink(1);
      p.ears({.back = 14 * hold(t, 3, 3.05, 3.1, 3.25) + 14 * hold(t, 3.3, 3.35, 3.4, 3.6)}, 'R');
    }, {})},
    {"GetUp", clip("Get up, hindquarters first", "rest", 3, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // it throws its head ahead, the hindquarters go up while it still kneels, and then one foreleg after the other
      const double h = 1 - keys(t, {{0.35, 0}, {1.25, 1.02}, {1.5, 1}}), kr = 1 - ramp(t, 1.5, 2.1), kl = 1 - ramp(t, 1.95, 2.55), g = hold(t, 0.1, 0.45, 0.8, 1.5);
      couch(p, a, kl, kr, max(0.0, h));
      p.z += -0.07 * hold(t, 0, 0.3, 0.4, 0.7) + 0.1 * hold(t, 0.45, 0.9, 1.3, 2.2);
      p.neck({.up = 14 * hold(t, 0, 0.3, 0.4, 0.8) - 22 * g + 10 * hold(t, 1.6, 2.1, 2.3, 2.9)}).head({.up = 16 * g});
      p.leg("FL", {.up = 0.05 * hold(t, 2, 2.25, 2.3, 2.5)});
      p.tail({.up = 14 * hold(t, 0.5, 1, 1.4, 2) - 6 * max(0.0, h), .sweep = 40 * max(0.0, h)});
      swing(p, t * 0.9, hold(t, 0.5, 1, 2.3, 2.9));
      p.ears({.back = 14 * g});
    }, {.into = "Idle", .marks = {{"hind", 1.25}, {"up", 2.55}}})},
  };
}
/** Grazing and drinking, its voice, its moods. */
OwnClips eatingAndFeeling() {
  return {
    {"EatStart", clip("Head down to graze", "eat", 1.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      browse(p, a, keys(t, {{0, 0}, {1.05, 1.02}, {1.4, 1}}));
      swing(p, t, 0.8 * hold(t, 0.2, 0.6, 0.9, 1.4));
    }, {.into = "Eat"})},
    {"EatEnd", clip("Head up again", "eat", 1.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      browse(p, a, 1 - ramp(t, 0, 1.15));
      chew(p, t * 1.5, hold(t, 0, 0.2, 1, 1.35));
      swing(p, t, 0.8 * hold(t, 0.2, 0.6, 0.9, 1.4));
    }, {.into = "Idle"})},
    {"Drink", clip("Drink", "eat", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // the lips stay in the water and it draws it up; the throat goes
      browse(p, a, 1, 0.01);
      p.jaw(4 + 2 * wave(t * 1.5));
      p.neck({.up = 1.2 * wave(t * 1.5)});
      p.turn("Dewlap", 5 * max(0.0, wave(t * 1.5 + 0.2)), 0, 0);
      p.breathe(u * 2, 0.6);
      p.ears({.back = 7 * abs(wave(t * 0.75))}).ears({.turn = 18 * hold(t, 2.2, 2.35, 2.5, 2.8)}, 'R');
      lash(p, 0.4 * hold(t, 1, 1.4, 1.5, 2));
      p.blink(blinks(t, 1.4, 3.1));
    }, {})},
    {"Sniff", clip("Sniff the ground", "eat", 3, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      browse(p, a, 1, 0.09 + 0.03 * wave(t));
      p.neck({.left = 15 * wave(u)}).head({.up = 4 + 2 * wave(t * 3), .left = 8 * wave(u + 0.06)});
      p.breathe(t * 2, 0.45);
      p.ears({.back = -8});
      wag(p, t, 8, 1.0 / 3);
      p.blink(blinks(t, 1.8));
    }, {})},
    {"Eat", clip("Graze", "eat", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // the tongue takes a tuft in, the head jerks and tears it off; five of them in an arc, and then it chews
      const double bite = hold(t, 0, 0.3, 4.1, 4.5), at = (t * 5) / 4, tear = bite * pow(max(0.0, wave(at)), 3), lick = 1 + 0.5 * bite * max(0.0, wave(at + 0.65));
      browse(p, a, 1, 0.035 + 0.05 * tear + 0.09 * hold(t, 4.3, 4.7, 5.4, 5.95));
      p.neck({.left = 15 * wave(u)}).head({.up = 5 * tear, .left = 9 * wave(u + 0.04) + 5 * tear, .tilt = 4 * wave(u * 2)});
      p.jaw(bite * (6 + 5 * wave(at + 0.6)));
      chew(p, t * 1.5, 1 - bite);
      p.scales.set("Tongue", {1, lick, lick});
      p.breathe(u * 2, 0.5);
      p.ears({.turn = 16 * hold(t, 1, 1.15, 1.3, 1.6)}, 'L').ears({.back = 12 * hold(t, 3, 3.1, 3.2, 3.5)}, 'R');
      lash(p, 0.55 * hold(t, 2.2, 2.6, 2.7, 3.2) - 0.45 * hold(t, 3, 3.35, 3.4, 3.9));
      swing(p, t, 0.15);
      p.blink(blinks(t, 0.6, 2.5, 4.9));
    }, {})},
    {"Call", clip("Moo", "voice", 2.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // it fills itself, stretches its neck out, and the sound goes on till it has none left
      const double k = hold(t, 0.35, 0.75, 1.75, 2.4), b = hold(t, 0, 0.3, 0.4, 0.8);
      p.neck({.up = 7 * b - 10 * k}).head({.up = 34 * k - 5 * b});
      p.z += 0.035 * k;
      p.up -= 1.5 * k;
      p.spine({.arch = -4 * b + 7 * hold(t, 0.6, 1.6, 1.8, 2.5)});
      p.jaw(27 * hold(t, 0.55, 0.85, 1.55, 2.05) + 1.2 * k * wave(t * 8));
      p.turn("Tongue", -6 * k);
      p.ears({.back = 16 * k, .out = 8 * k});
      p.tail({.up = 12 * k});
      p.turn("Dewlap", 0, 0, 3 * k * wave(t * 4));
      p.blink(0.55 * k);
    }, {.marks = {{"call", 0.6}}})},
    {"Happy", clip("Frisk about", "feel", 1.7, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a, 0.7);
      // out on the grass in spring: down in front, the heels thrown up to one side, and back
      const double g = hold(t, 0.05, 0.3, 0.34, 0.5), v = clamp((t - 0.42) / 0.52, 0, 1), up = 4 * v * (1 - v), land = hold(t, 0.9, 1.04, 1.1, 1.4);
      p.y += -0.13 * g + 0.2 * up - 0.1 * land;
      p.up += 8 * g - 21 * hold(t, 0.36, 0.7, 0.74, 1.05) + 3 * land;
      p.hips(-7 * up, 0, 9 * up);
      p.spine({.arch = 7 * g - 5 * up, .left = 9 * up});
      p.leg("F", {.up = 0.14 * up, .flat = 1 - 0.7 * up, .flex = 26 * up});
      const double kick = hold(t, 0.5, 0.72, 0.76, 0.98), flat = 1 - min(1, 2 * up);
      p.leg("HL", {.out = 0.2 * kick, .up = 0.2 * up + 0.46 * kick, .ahead = -0.62 * kick, .flat = flat, .curl = 30 * kick}).leg("HR", {.out = -0.12 * kick, .up = 0.2 * up + 0.4 * kick, .ahead = -0.5 * kick, .flat = flat, .curl = 40 * kick});
      p.neck({.up = 8 * g - 10 * up + 5 * wave(u), .left = 8 * wave(u + 0.1)}).head({.up = 14 * up, .tilt = 10 * wave(u + 0.2)});
      p.jaw(9);
      p.tail({.up = 30 * up, .curl = 30 * up - 50, .wave = 12, .at = u * 2});
      p.ears({.back = 14 * up, .out = 14 * land});
      swing(p, u, 2);
    }, {.marks = {{"kick", 0.74}}})},
    {"Threaten", clip("Show its horns", "fight", 3, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // side on, as big as it can be, the brow down and shaken
      lower(p, a, 0.85);
      p.spine({.arch = 6, .left = 9});
      p.neck({.left = 6 + 3 * wave(u)}).head({.up = 2 * wave(u * 2), .left = 4 * wave(u + 0.1), .tilt = 12 * hold(t, 1, 1.2, 1.3, 1.5) - 12 * hold(t, 1.35, 1.55, 1.6, 1.9)});
      p.leg("FL", {.ahead = 0.12}).leg("HR", {.ahead = 0.12});
      p.breathe(u * 3, 1.4);
      p.ears({.back = 26});
      p.tail({.up = 12, .wave = 6, .at = u * 2});
      p.jaw(3 * hold(t, 2, 2.1, 2.4, 2.6));
      p.blink(blinks(t, 0.5));
    }, {})},
    {"Attack", clip("Butt", "fight", 1.2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double w = hold(t, 0, 0.34, 0.38, 0.52), s = keys(t, {{0.36, 0}, {0.54, 1}, {0.62, 0.9}, {0.8, 0.75}, {1.2, 0}}), toss = hold(t, 0.54, 0.7, 0.76, 1.15);
      p.z += -0.16 * w + 0.3 * s;
      p.y += -0.08 * w - 0.05 * s;
      p.up += 3 * w - 5 * s + 6 * toss;
      p.spine({.arch = 9 * w - 6 * s});
      lower(p, a, max(ramp(t, 0.05, 0.34) * (1 - ramp(t, 0.8, 1.2)), 0));
      p.neck({.up = -8 * s + 40 * toss}).head({.up = 24 * toss, .tilt = 14 * toss});
      p.leg("FL", {.up = 0.12 * hold(t, 0.36, 0.44, 0.45, 0.54), .ahead = 0.32 * s, .flex = 30 * hold(t, 0.36, 0.44, 0.44, 0.54)});
      p.leg("FR", {.up = 0.09 * hold(t, 0.4, 0.49, 0.49, 0.58), .ahead = 0.16 * s});
      p.leg("H", {.tip = 22 * s});
      p.ears({.back = 34 * max(w, s)});
      p.tail({.up = 26 * s + 10 * toss, .curl = -20 * s});
      swing(p, t * 2, 1.5 * s);
    }, {.marks = {{"hit", 0.54}}})},
  };
}
/** What only cattle do: the cud, the flies, the milking. */
OwnClips ofItsOwn() {
  return {
    {"ChewCud", clip("Chew the cud", "eat", 8, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      cud(p, t);
      p.x += 0.02;
      p.roll -= 1;
      p.leg("HR", {.ahead = 0.09, .tip = 5});
      p.breathe(u * 3, 0.9);
      p.neck({.left = 4 * wave(u)});
      wag(p, t, 7, 0.25);
      lash(p, 0.7 * hold(t, 4.2, 4.6, 4.7, 5.3));
      p.ears({.turn = 18 * hold(t, 2, 2.12, 2.2, 2.45)}, 'L').ears({.back = 14 * hold(t, 5, 5.1, 5.2, 5.5)}, 'R');
    }, {})},
    {"Ruminate", clip("Lie and chew the cud", "rest", 8, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      lying(p, a);
      cud(p, t);
      p.breathe(u * 3, 1.1);
      p.neck({.up = 3, .left = 6 * wave(u)});
      p.tail({.wave = 5, .at = u * 2});
      p.ears({.turn = 18 * hold(t, 3, 3.12, 3.2, 3.45)}, 'R').ears({.back = 14 * hold(t, 4.6, 4.7, 4.8, 5.1)}, 'L');
    }, {})},
    {"SwishFlies", clip("Swish at flies", "tricks", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // over one flank and the other, a shiver of the skin, a stamp, and the head thrown round at the one that bites
      lash(p, hold(t, 0.2, 0.5, 0.58, 1) - hold(t, 0.9, 1.25, 1.33, 1.8) + 0.9 * hold(t, 1.7, 2.05, 2.1, 2.6) - 0.8 * hold(t, 4.4, 4.75, 4.85, 5.4));
      const double fly = hold(t, 2.7, 3.1, 3.5, 4.1), shiver = hold(t, 2.3, 2.4, 2.6, 2.8);
      p.neck({.up = -8 * fly, .left = 58 * fly}).head({.up = 10 * fly, .left = 26 * fly, .tilt = 10 * fly});
      p.spine({.left = 9 * fly});
      p.turn("Loin", 0, 0, 1.6 * shiver * wave(t * 9)).turn("Chest", 0, 0, 1.4 * shiver * wave(t * 9 + 0.4));
      const double st = hold(t, 4.5, 4.75, 4.8, 4.92);
      p.leg("FR", {.up = 0.2 * st, .flat = 1 - 0.8 * st, .curl = 30 * st, .flex = 50 * st});
      p.x += 0.03 * hold(t, 4.3, 4.6, 5, 5.6);
      p.ears({.back = 30 * max(0.0, wave(t * 1.5)) * hold(t, 0.1, 0.4, 2, 2.5), .out = 16 * fly}).ears({.turn = 26 * hold(t, 5, 5.1, 5.2, 5.5)}, 'L');
      p.breathe(u * 3, 0.7);
      swing(p, t, 0.5 * (fly + st));
      p.blink(max(blinks(t, 0.7, 1.5, 4.8), 0.5 * fly));
    }, {.marks = {{"stamp", 4.92}}})},
    {"LickNose", clip("Lick its nose", "tricks", 2.8, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double l = hold(t, 0.4, 0.75, 1.0, 1.4) + hold(t, 1.5, 1.8, 2.0, 2.4), o = hold(t, 0.3, 0.6, 2.1, 2.5);
      p.neck({.up = 4 * o, .left = 4 * wave(u)}).head({.up = 10 * o, .tilt = 6 * hold(t, 0.4, 0.8, 1.1, 1.5) - 6 * hold(t, 1.5, 1.8, 2, 2.4)});
      p.jaw(9 * o + 4 * l);
      const double far = 1 + 1.5 * min(1, l);
      p.scales.set("Tongue", {1, far, far});
      p.turn("Tongue", -9 * l).turn("Tongue2", -112 * min(1, l), 26 * (hold(t, 0.4, 0.75, 1, 1.4) - hold(t, 1.5, 1.8, 2, 2.4)));
      p.breathe(u, 0.8);
      p.ears({.back = 8 * o});
      wag(p, t, 7, 1 / 2.8);
      p.blink(0.35 * o);
    }, {})},
    {"Milked", clip("Stand to be milked", "tricks", 8, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // it lets it happen: one hind leg back out of the way, chewing, a look over its shoulder at who that is
      const double back = hold(t, 4.4, 5.1, 6.1, 7);
      cud(p, t, 1 - back);
      p.leg("HR", {.out = 0.05, .ahead = -0.24, .tip = 4}).leg("HL", {.ahead = 0.05});
      p.x += 0.02 + 0.015 * wave(u);
      p.roll -= 1.4;
      p.neck({.up = -6 * back - 3, .left = -62 * back + 3 * wave(u)}).head({.up = 5 * back, .left = -30 * back, .tilt = -8 * back});
      p.spine({.left = -7 * back});
      // (the milk is drawn, two pulls a second, now one side and now the other)
      p.turn("Udder", 3 * wave(t * 2), 0, 5 * wave(t));
      p.breathe(u * 3, 0.8);
      p.tail({.left = -5 + 3 * wave(u * 2), .wave = 3, .at = u * 2});
      p.ears({.back = 14, .turn = -10 * back}, 'R').ears({.turn = 16 * hold(t, 2, 2.1, 2.2, 2.5)}, 'L');
      p.blink(blinks(t, 5.6));
    }, {})},
    {"Suckle", clip("Drink from its mother", "eat", 2.4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double bump = hold(t, 1.5, 1.62, 1.66, 1.95);
      p.y -= 0.05;
      p.up += -3 + 3 * bump;
      p.z += 0.05 + 0.08 * bump;
      p.leg("F", {.ahead = 0.1}).leg("H", {.ahead = -0.05});
      p.neck({.up = -16 + 14 * bump, .tilt = 8}).head({.up = 50 + 8 * bump, .tilt = 14});
      p.jaw(6 + 3 * wave(t * 2.5));
      p.scales.set("Tongue", {1, 1.15, 1.15});
      p.ears({.back = 18, .out = 10});
      p.tail({.up = 26, .left = 16 * wave(t * 2.5), .curl = -16, .wave = 22, .at = t * 2.5, .turns = 0.5});
      p.breathe(u * 2, 0.7);
      p.blink(0.45);
    }, {})},
  };
}
OwnClips fighting() {
  return {
    {"PawGround", clip("Paw the ground", "fight", 2.4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      lower(p, a, 0.9);
      // twice with the same foot: up, out ahead, down, and raked back through the turf
      const double at = mod((t * 2) / 2.4, 1), lift = hold(at, 0, 0.18, 0.3, 0.44), ahead = keys(at, {{0, 0}, {0.12, -0.05}, {0.4, 0.34}, {0.48, 0.3}, {0.82, -0.36}, {1, 0}}), rake = hold(at, 0.46, 0.56, 0.7, 0.86), leave = hold(at, 0.8, 0.88, 0.94, 1);
      p.leg("FL", {.up = 0.2 * lift + 0.06 * leave, .ahead = ahead, .flat = 1 - 0.8 * max(lift, leave), .tip = 30 * rake, .curl = 46 * lift, .flex = 64 * lift + 40 * leave});
      p.x -= 0.05;
      p.z -= 0.04 + 0.05 * rake;
      p.roll += 1.8;
      p.neck({.up = -5 * rake, .left = 5 * wave(u)}).head({.up = 5 * lift - 4 * rake, .tilt = 6 * wave(u + 0.1)});
      p.leg("FR", {.ahead = 0.05}).leg("HL", {.ahead = -0.08});
      p.ears({.back = 24});
      p.tail({.up = 20, .left = 14 * wave(u * 2), .curl = -10, .wave = 14, .at = u * 2});
      p.breathe(u * 4, 1.5);
      swing(p, at, 0.8);
      p.jaw(4 * rake);
    }, {.marks = {{"rake", 0.6}}})},
    {"Charge", clip("Charge", "fight", "gallop", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 1);
      lower(p, a, 1.05);
      stride(p, a.gaits["gallop"], u);
      p.level(0.45);
      p.up -= 2;
      p.ears({.back = 38});
      p.tail({.at = u, .turns = 0.45, .dip = 9});
      pump(p, 1);
      swing(p, u, 1.7);
    }, {})},
    {"Toss", clip("Toss its horns", "fight", 1.5, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double d = hold(t, 0.05, 0.4, 0.46, 0.62), h1 = keys(t, {{0.44, 0}, {0.62, 1}, {0.8, 0.4}, {1.0, -0.1}, {1.2, 0}}), h2 = keys(t, {{0.7, 0}, {0.9, 0.7}, {1.1, 0.1}, {1.4, 0}});
      lower(p, a, 0.95 * d);
      p.y -= 0.07 * d;
      p.up += -5 * d + 6 * h1;
      p.neck({.up = 24 * h1 - 6 * h2, .left = -9 * d + 24 * h1 - 26 * h2}).head({.up = 22 * h1, .left = 10 * h1, .tilt = -12 * d + 32 * h1 - 26 * h2});
      p.spine({.left = 5 * h1, .twist = 6 * h1});
      p.leg("FL", {.out = 0.05 * d, .ahead = 0.1 * ramp(t, 0.1, 0.35) * (1 - ramp(t, 1.1, 1.4))});
      p.leg("F", {.tip = 10 * h1});
      p.ears({.back = 24 * d + 20 * h1});
      p.tail({.up = 18 * h1, .left = -20 * h1});
      swing(p, t * 1.6, 1.4 * hold(t, 0.4, 0.6, 1.1, 1.5));
    }, {.marks = {{"toss", 0.6}}})},
    {"Spar", clip("Push head to head", "fight", 3, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      lower(p, a, 1.1);
      const double s = 0.5 + 0.5 * wave(u), jolt = hold(t, 1.1, 1.2, 1.25, 1.6);
      p.z += 0.12 + 0.09 * s + 0.05 * jolt;
      p.y -= 0.1 + 0.02 * s;
      p.up -= 2;
      p.leg("FL", {.out = 0.05, .ahead = 0.2}).leg("FR", {.out = 0.06, .ahead = -0.02}).leg("HL", {.ahead = -0.16, .tip = 14 + 10 * s}).leg("HR", {.ahead = -0.3, .tip = 22 + 8 * jolt});
      p.spine({.arch = 6 + 4 * s, .left = 5 * wave(u + 0.2)});
      p.neck({.up = 3 * jolt, .left = 9 * wave(u + 0.3)}).head({.up = 5 * jolt + 0.8 * wave(t * 9), .tilt = 15 * wave(u + 0.2)});
      p.ears({.back = 34});
      p.tail({.up = 22, .curl = -20, .wave = 10, .at = u * 2});
      p.breathe(u * 4, 1.4);
      p.blink(0.3);
    }, {})},
    {"Kick", clip("Kick out sideways", "fight", 1.2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // a cow's kick goes ahead and round to the side before it goes back
      const double w = hold(t, 0, 0.2, 0.24, 0.4), up = hold(t, 0.16, 0.34, 0.62, 0.86), ahead = keys(t, {{0.12, 0}, {0.32, 0.34}, {0.44, 0.1}, {0.56, -0.62}, {0.68, -0.4}, {0.9, 0}}), out = keys(t, {{0.16, 0}, {0.34, 0.24}, {0.48, 0.42}, {0.6, 0.24}, {0.88, 0}});
      p.x -= 0.09 * hold(t, 0, 0.24, 0.7, 1.1);
      p.roll += 6 * hold(t, 0.05, 0.3, 0.6, 1);
      p.y -= 0.03 * w;
      p.hips(-3 * up, 0, 7 * up);
      p.leg("HL", {.out = out, .up = 0.32 * up, .ahead = ahead, .flat = 1 - up, .curl = 20 * up, .flex = 20 * hold(t, 0.14, 0.3, 0.34, 0.5)});
      p.neck({.up = 6 * up, .left = 26 * hold(t, 0.1, 0.4, 0.7, 1.1)}).head({.up = 6 * up, .left = 12 * hold(t, 0.1, 0.4, 0.7, 1.1)});
      p.spine({.left = 7 * up});
      p.ears({.back = 34 * hold(t, 0, 0.2, 0.7, 1.1)});
      p.tail({.up = 16 * up, .left = -30 * up});
      swing(p, t * 1.8, 1.6 * up);
    }, {.marks = {{"kick", 0.54}}})},
  };
}
OwnClips clips() {
  OwnClips all = fights({"Jab", "Butt", "Charge"});
  for (const OwnClips& some : {goingAndResting(), eatingAndFeeling(), ofItsOwn(), fighting()}) all.insert(all.end(), some.begin(), some.end());
  return all;
}

// ---- what cattle wear --------------------------------------------------------------------------------------------------------------------------
using On = RingPoint;
/** Two ways across a direction. */
struct Across {
  Vec3 x, y;
  explicit Across(const Vec3& n) : x(Vec3(0, 1, 0).cross(n)) {
    if (x.lengthSq() < 0.01) x = {1, 0, 0};
    x.normalize();
    y = Vec3().crossVectors(n, x).normalize();
  }
};
/** `n` places round a ring of two half widths in the plane of `x` and `y`, the first of them on `x`. */
List<Vec3> loop(int n, const Fn<Vec3(double cos, double sin)>& at) {
  return filled(n, [&](int i) { const double a = (double(i) / n) * PI * 2; return at(cos(a), sin(a)); });
}
/** The place on a strap a share `f` of the way round it. */
const On& part(const List<On>& strap, double f) { return strap[toInt(round(double(strap.size()) * f))]; }
/** A buckle on it there, square to the ground. */
void buckled(Kit& k, const List<On>& strap, double f, double size) {
  const On& q = part(strap, f);
  buckle(k, "metal", q, size, {0, 1, 0}, SkinAt(k.trunkAt(q.p)));
}
/** An open flower on a place, looking out along `n`. */
void flower(Kit& k, const Str& petal, const Str& heart, const Vec3& p, const Vec3& n, double r, const Skin& skin, int petals = 7) {
  const Across to(n);
  for (int i = 0; i < petals; i++) {
    const double a = (double(i) / petals) * PI * 2 + r * 90;
    const Vec3 d = to.x.clone().multiplyScalar(cos(a)).addScaledVector(to.y, sin(a));
    k.lock(p.clone().addScaledVector(d, r * 0.12), d.clone().addScaledVector(n, 0.38), {.len = r * 0.95, .wide = r * 0.36, .thick = 0.3, .flat = Vec3().crossVectors(n, d), .skin = skin, .points = 4, .sink = petal, .belly = 0.62});
  }
  k.bead(heart, p.clone().addScaledVector(n, r * 0.18), r * 0.3, skin, {.rows = 5, .cols = 8});
}
/** A `lathe` profile times `r`, written from the top down. */
List<V2> sized(const List<V2>& p, double r) { return turned(mapped(p, [&](const V2& q) { return V2{q[0] * r, q[1] * r}; })); }
/** A tassel: a knot and a skirt of threads. */
void tassel(Kit& k, const Str& channel, const Str& knot, const Vec3& p, double len, const Skin& skin) {
  k.bead(knot, p, {len * 0.17, len * 0.15, len * 0.17}, skin, {.rows = 5, .cols = 8});
  lathe(k.sink(channel), sized({{0.001, 0}, {0.13, -0.05}, {0.17, -0.35}, {0.2, -0.86}, {0.16, -0.9}, {0.001, -0.86}}, len), Mat4().setPosition(p), skin, {.cols = 9, .warp = [](Vec3& q, double a, int i) { if (i < 4) q.x *= 1 + 0.12 * sin(a * 5), q.z *= 1 + 0.12 * sin(a * 5); }});
}
/** A bell hanging from a place: `r` half its width. Flat from front to back, as a herd's bell is beaten out of a sheet. */
void bell(Kit& k, const Str& metal, const Str& clapper, const Vec3& p, double r, const Skin& skin) {
  const Mat4 m = Mat4().makeScale(1, 1, 0.72).setPosition(p + Vec3(0, -r * 0.35, 0));
  k.cord(metal, {p + Vec3(-r * 0.3, -r * 0.4, 0), p + Vec3(-r * 0.2, r * 0.02, 0), p + Vec3(r * 0.2, r * 0.02, 0), p + Vec3(r * 0.3, -r * 0.4, 0)}, Girth(r * 0.09), skin, {.cols = 6});
  lathe(k.sink(metal), sized({{0.001, 0.02}, {0.45, 0}, {0.62, -0.1}, {0.7, -0.4}, {0.8, -1.05}, {0.98, -1.42}, {1.0, -1.55}, {0.9, -1.55}, {0.72, -1.1}, {0.6, -0.4}, {0.001, -0.2}}, r), m, skin, {.cols = 18});
  // (two raised rings, as they are turned in the mould)
  for (const auto& [y, out] : {V2{-0.62, 0.0}, {-1.16, 0.1}}) lathe(k.sink(metal), sized({{0.72 + out, y + 0.07}, {0.8 + out, y + 0.04}, {0.8 + out, y + -0.04}, {0.72 + out, y + -0.07}}, r), m, skin, {.cols = 18});
  k.cord(clapper, {p + Vec3(0, -r * 0.6, 0), p + Vec3(0, -r * 1.75, 0)}, Girth(r * 0.07), skin, {.cols = 6});
  k.bead(clapper, p + Vec3(0, -r * 1.86, 0), r * 0.2, skin, {.rows = 6, .cols = 8});
}
/** Places on the skin level round a point of the trunk: each `angles` degrees from ahead (0) to behind (180), on the side `s`. */
List<On> girdle(Kit& k, const Vec3& centre, const List<double>& angles, double off, int s = 1) {
  List<On> out;
  for (const double a : angles) {
    const auto p = k.flesh.hit(centre, Vec3(sin(rad(a)) * s, 0, cos(rad(a))), 1.6);
    if (!p) continue;
    const Vec3 n = k.flesh.normal(*p);
    out.push_back({p->clone().addScaledVector(n, off), n});
  }
  return out;
}
/** A flat strap of its own through places on the skin. */
void belt(Kit& k, std::string_view channel, const List<On>& pts, double wide, double thick) {
  if (pts.size() < 2) return;
  const Curve c = curve(mapped(pts, [](const On& q) { return q.p; }));
  const int n = int(pts.size()) * 4;
  sweep(k.sink(channel), filled(n + 1, [&](int i) { return c(double(i) / n); }), Girth(wide / 2, thick), k.skinAt, {.cols = 8, .caps = true});
}

void bigBell(Kit& k) {
  const Anchor a = k.need("neck");
  const double w = a.r * 0.66, t = a.r * 0.08;
  const List<On> out = k.strap("strap", a.at, a.ahead, {.wide = w, .thick = t, .cols = 34, .skin = k.skinAt});
  const int n = int(out.size());
  for (const int s : {-1, 1}) k.strap("trim", a.at.clone().addScaledVector(a.ahead, s * w * 0.46), a.ahead, {.wide = w * 0.18, .thick = t * 1.7, .cols = 34, .round = true, .skin = k.skinAt});
  // studs, one and two by turns
  for (int i = 0; i < n; i += 2) {
    const On& q = out[i];
    const auto studs = [&](double s, double r) { k.bead("stud", q.p.clone().addScaledVector(a.ahead, s * w), w * r, k.skinAt(q.p), {.rows = 4, .cols = 7}); };
    if (i % 4) studs(0, 0.095);
    else studs(-0.24, 0.06), studs(0.24, 0.06);
  }
  const On &side = part(out, 0.14), &low = out[toInt(round(double(n) / 2))];
  buckle(k, "metal", {side.p.clone().addScaledVector(side.n, t * 0.5), side.n}, w * 1.05, Vec3().crossVectors(a.ahead, side.n));
  bell(k, "metal", "clapper", low.p.clone().addScaledVector(low.n, a.r * 0.06), a.r * 0.7, k.skinAt(low.p));
}
void garland(Kit& k) {
  // (it hangs lower in front than a collar does)
  const Anchor a = k.need("neck");
  const Vec3 z = (a.ahead + Vec3(0, -0.12, -0.1)).normalize();
  const List<On> fine = k.ring(a.at.clone().addScaledVector(a.ahead, -a.r * 0.25), z, 64, a.r * 0.1, true);
  const double r = a.r * 0.35;
  List<Vec3> round = mapped(fine, [](const On& q) { return q.p; });
  round.push_back(round[0]);
  const Curve along = curve(round);
  // (evenly along it: by angle alone the narrow front of a dewlap gets none)
  const List<On> ring = filled(24, [&](int i) {
    const Vec3 p = along(double(i) / 24);
    const On* near = &fine[0];
    for (const On& q : fine) if (q.p.distanceToSquared(p) < near->p.distanceToSquared(p)) near = &q;
    return On{p, near->n};
  });
  List<Vec3> cord = mapped(ring, [](const On& q) { return q.p; });
  cord.push_back(cord[0]);
  k.cord("cord", cord, Girth(a.r * 0.085), SkinAt(k.skinAt), {.cols = 7});
  for (int i = 0; i < 24; i++) {
    constexpr const char* petals[] = {"petal", "petal2", "petal", "petal3"};
    const On& q = ring[i];
    const Skin s = k.skinAt(q.p);
    const Vec3 n = q.n.clone().addScaledVector(z, i % 2 ? 0.35 : -0.25).normalize(), p = q.p.clone().addScaledVector(q.n, a.r * 0.06).addScaledVector(z, (i % 2 ? 1 : -1) * a.r * 0.09);
    flower(k, petals[i % 4], "heart", p, n, r * (0.85 + 0.3 * hash(i)), s);
    for (const int d : {-1, 1}) k.lock(p, z.clone().multiplyScalar(d).addScaledVector(q.n, 0.35).addScaledVector(Vec3().crossVectors(z, q.n), 0.5 * (hash(i + d) - 0.5)), {.len = r * 1.35, .wide = r * 0.3, .thick = 0.25, .flat = Vec3().crossVectors(q.n, z), .skin = s, .points = 4, .sink = "leaf", .belly = 0.4});
  }
}
void yoke(Kit& k) {
  const Vec3 n1 = v3(k.j("Neck1")), n2 = v3(k.j("Neck2")), c = n1.clone().lerp(n2, 0.75), d = (n2 - n1).normalize(), up(0, d.z, -d.y);
  const Vec3 top = *k.flesh.hit(c, up, 1);
  const double r = max(k.flesh.hit(c, {1, 0, 0}, 1)->x, 0.07);
  const Skin skin = k.chain({"Neck1", "Neck2"})(c);
  const auto at = [&](double x, double y, double z = 0) { return (Vec3(x, 0, 0) + top).addScaledVector(up, y).addScaledVector(d, z); };
  const auto bump = [](double x, double at, double wide) { return exp(-pow((x - at) / wide, 2)); };
  // a pad on the neck, and the beam: thick over it, curved up to its ends, each with a knob
  k.strap("pad", c, d, {.wide = r * 0.72, .thick = r * 0.12, .arc = V2{-72, 72}, .skin = [&](const Vec3&) { return skin; }});
  sweep(k.sink("wood"), filled(25, [&](int i) { const double f = double(i) / 12 - 1; return at(f * r * 2.7, r * (0.34 + 0.42 * pow(abs(f), 2.2) - 0.12 * bump(f, 0, 0.3))); }), [&](double f) {
    const double v = abs(f * 2 - 1);
    return Girth(r * (0.38 - 0.13 * v + 0.09 * bump(v, 0.97, 0.05) + 0.06 * bump(v, 0.42, 0.12)), r * (0.33 - 0.1 * v));
  }, skin, {.cols = 12, .caps = true, .up = up});
  // the bow: bent wood, up through the beam on both sides and round under the throat and the dewlap, clear of both
  double deep = -INFINITY;
  for (const On& q : k.ring(c, d, 32, 0, true)) deep = max(deep, -(q.p - top).dot(up));
  deep += r * 0.2;
  const double wide = r * 1.24, half = deep * 0.5, high = r * 0.98;
  List<Vec3> bow{at(wide, high), at(wide, high * 0.4), at(wide, -half * 0.5)};
  for (int i = 0; i < 23; i++) { const double q = (double(i) / 22) * PI; bow.push_back(at(wide * sign(cos(q)) * pow(abs(cos(q)), 0.75), -half - (deep - half) * pow(sin(q), 0.9))); }
  for (const double y : {-half * 0.5, high * 0.4, high}) bow.push_back(at(-wide, y));
  k.cord("bow", bow, Girth(r * 0.09), skin, {.cols = 8});
  for (const double x : {-wide, wide}) k.cord("iron", {at(x, high * 0.88, -r * 0.24), at(x, high * 0.88, r * 0.24)}, Girth(r * 0.05), skin, {.cols = 6});
  // the staple in the middle, and the ring in it
  for (const double s : {-0.28, 0.28}) k.cord("iron", filled(9, [&](int i) { const double q = (double(i) / 8) * PI * 2; return at(s * r, r * 0.22).addScaledVector(up, cos(q) * r * 0.36).addScaledVector(d, sin(q) * r * 0.34); }), Girth(r * 0.055), skin, {.cols = 6});
  const Vec3 m = at(0, r * 0.54), x{1, 0, 0};
  sweep(k.sink("iron"), loop(18, [&](double c, double s) { return m.clone().addScaledVector(d, r * 0.42 + c * r * 0.3).addScaledVector(x, s * r * 0.3).addScaledVector(up, -r * 0.14 * (1 + c)); }), Girth(r * 0.06), skin, {.closed = true, .cols = 7});
}
void headdress(Kit& k) {
  const OnHead h = headAt(k);
  const double hs = h.s;
  const Skin s = k.on("Head");
  const Vec3 up(0, CP, SP), along(0, -SP, CP), brow = *k.flesh.hit(h(0, 0, 0.09), up, 0.6);
  const auto b = [&](double x, double a, double u) { return (brow + Vec3(x * hs, 0, 0)).addScaledVector(along, a * hs).addScaledVector(up, u * hs); };
  // the straps of it: round the brow behind the eyes and down to the cheeks
  k.strap("strap", h(0, 0, 0.055), along, {.wide = 0.019 * hs, .thick = 0.005 * hs, .limbs = true, .arc = V2{-118, 118}, .skin = [&](const Vec3&) { return s; }});
  // the board: a shield with a gilt edge, a round mirror and a painted flower
  const auto shield = [&](std::string_view channel, double g, double u, double t) {
    k.bead(channel, b(0, 0.0, u), {0.052 * hs * g, t * hs, 0.064 * hs * g}, s, {.rows = 10, .cols = 22, .warp = [](Vec3& p) {
      p.y = sign(p.y) * pow(abs(p.y), 0.35);
      p.x *= p.z < 0 ? 1.08 : 1 - 0.35 * p.z;
    }, .turn = TILT});
  };
  shield("edge", 1.12, 0.006, 0.0065);
  shield("board", 1, 0.0095, 0.0068);
  k.bead("edge", b(0, 0.012, 0.0155), {0.021 * hs, 0.004 * hs, 0.021 * hs}, s, {.rows = 6, .cols = 14, .turn = TILT});
  k.bead("mirror", b(0, 0.012, 0.0175), {0.016 * hs, 0.004 * hs, 0.016 * hs}, s, {.rows = 6, .cols = 14, .turn = TILT});
  for (int i = 0; i < 8; i++) {
    const double q = (double(i) / 8) * PI * 2;
    k.bead(i % 2 ? "petal2" : "petal", b(sin(q) * 0.031, 0.01 + cos(q) * 0.034, 0.016), {0.0068 * hs, 0.003 * hs, 0.0068 * hs}, s, {.rows = 4, .cols = 8, .turn = TILT});
  }
  // the fan over the poll
  const Vec3 c = v3(h(0, 0.088, 0.018));
  constexpr int n = 9;
  for (int row = 0; row < 2; row++) for (int i = 0; i < n - row; i++) {
    const double f = (i + row * 0.5) / (n - 1) - 0.5, q = f * 2.75, len = (row ? 0.082 : 0.132) * hs * (1 - 0.2 * f * f);
    const Vec3 d = Vec3(sin(q), cos(q), row ? 0.3 : 0.05).normalize(), p = c.clone().addScaledVector(d, len);
    k.cord("leaf", {c, c.clone().lerp(p, 0.5), p}, Girth(0.0042 * hs), s, {.cols = 5});
    for (const int m : {-1, 1}) k.lock(c.clone().lerp(p, 0.45), d + Vec3(m * 0.55 * cos(q), -m * 0.55 * sin(q), 0.1), {.len = 0.055 * hs, .wide = 0.0125 * hs, .thick = 0.25, .flat = Vec3().crossVectors({0, 0, 1}, d), .skin = s, .points = 4, .sink = "leaf", .belly = 0.4});
    flower(k, (i + row) % 2 ? "petal2" : "petal", "heart", p, Vec3(d.x * 0.3, 0.12, 1).normalize(), 0.0275 * hs, s);
  }
  // ribbons from both sides of it, over the cheeks
  k.sides([&](int g) {
    for (int i = 0; i < 3; i++) {
      const Vec3 a = v3(h(0, 0.052 - 0.014 * i, 0.055)).setX((0.083 + 0.004 * i) * hs * g);
      const double l = (0.115 + 0.03 * i) * hs;
      k.cord(i % 2 ? "ribbon2" : "ribbon", {a, a + Vec3(0.02 * hs * g, -l * 0.3, l * 0.1), a + Vec3(0.01 * hs * g, -l * 0.62, l * (0.18 + 0.1 * i)), a + Vec3(0.02 * hs * g, -l * 0.95, l * (0.34 + 0.12 * i))}, Girth(0.0018 * hs, 0.0105 * hs), s, {.cols = 6, .up = {1, 0, 0}});
    }
    flower(k, "petal", "heart", v3(h(0, 0.045, 0.055)).setX(0.092 * hs * g), Vec3(g, 0.1, 0.3).normalize(), 0.026 * hs, s);
  });
}
/** A ribbon rosette on the brow, for one without horns. */
void rosette(Kit& k) {
  const OnHead h = headAt(k);
  const double hs = h.s;
  const Skin s = k.on("Head");
  const Vec3 n(0, CP, SP), p = k.flesh.hit(h(0, 0.02, 0.07), n, 0.6)->clone().addScaledVector(n, 0.021 * hs);
  flower(k, "ribbon", "heart", p, n, 0.052 * hs, s, 9);
  flower(k, "ribbon", "heart", p.clone().addScaledVector(n, 0.004 * hs), n, 0.034 * hs, s);
  for (const int x : {-1, 1}) k.cord("ribbon", {p, p + Vec3(x * 0.04, -0.01, 0.045).multiplyScalar(hs), p + Vec3(x * 0.055, -0.055, 0.075).multiplyScalar(hs)}, Girth(0.0022 * hs, 0.0125 * hs), s, {.cols = 6, .up = n});
}
void horncaps(Kit& k) {
  const auto l = hornLine(k);
  if (!l) return rosette(k);
  const Skin s = k.on("Head");
  const double hs = headOf(k.traits);
  k.sides([&](int g) {
    const auto at = [&](double f) { Vec3 p = l->at(f); p.x *= g; return p; };
    const Vec3 tip = at(0.985), d = (at(1) - at(0.9)).normalize();
    sweep(k.sink("metal"), mapped(List<double>{0.76, 0.79, 0.86, 0.94, 0.99}, at), [&](double f) { const double r = l->r(0.76 + 0.23 * f) + 0.0028 * hs + (f < 0.06 ? 0.003 * hs : 0); return Girth(r * lerp(l->flat, 1, f), r); }, s, {.cols = 12, .caps = true});
    k.bead("metal", tip.clone().addScaledVector(d, 0.006 * hs), 0.0155 * hs, s, {.rows = 8, .cols = 12});
    tassel(k, "tassel", "metal", at(0.77) + Vec3(0, -l->r(0.77) * 1.25, 0), 0.058 * hs, s);
  });
}
void nosering(Kit& k) {
  const OnHead h = headAt(k);
  const double hs = h.s, R = 0.031 * hs;
  const Skin s = k.on("Head");
  const Vec3 c = v3(h(0, 0.004, alongAt(TIP, k.b("muzzle")) + 0.012));
  // (it hangs, whatever way the nose points)
  sweep(k.sink("metal"), loop(22, [&](double cos, double sin) { return c + Vec3(sin * R * 0.92, -R * 0.86 + cos * R, 0.005 * hs * (1 - cos)); }), Girth(0.0042 * hs), s, {.closed = true, .cols = 8});
  for (const int x : {-1, 1}) k.bead("metal", c + Vec3(x * R * 0.9, -R * 0.86, 0.005 * hs), 0.0062 * hs, s, {.rows = 5, .cols = 7});
}
void eartags(Kit& k) {
  const OnHead h = headAt(k);
  const double hs = h.s, w = 0.021 * hs;
  const bool hanging = k.opt("ears") == "hanging";
  const Curve line = curve(mapped(earLine(k.traits), [&](const V3& q) { return v3(h(q)); }));
  k.sides([&](int s, const Str& side) {
    Vec3 p = line(hanging ? 0.5 : 0.42), z = Vec3(hanging ? 0.55 : 0, 0, 1).normalize();
    p.x *= s, z.x *= s;
    const double turn = atan2(z.x, z.z);
    const Skin skin = k.on(side + "Ear");
    const Vec3 c = p.clone().addScaledVector(z, 0.016 * hs).add({0, -w * 1.1, 0});
    const Mat4 m = Mat4().makeRotationY(turn);
    k.bead("mark", p.clone().addScaledVector(z, 0.0165 * hs), {w * 0.24, w * 0.24, w * 0.3}, skin, {.rows = 5, .cols = 8});
    // the tag: a ball pressed flat and square, narrower at the top
    k.bead("tag", c, {w, w * 1.25, w * 0.13}, skin, {.rows = 10, .cols = 16, .warp = [](Vec3& q) {
      const double e = max(abs(q.x), abs(q.y), 1e-3), l = hypot(q.x, q.y), g = l > 0.01 ? lerp(1, l / e, 0.62) : 1;
      q.x *= g, q.y *= g;
      if (q.y > 0.2) q.x *= 1 - 0.45 * (q.y - 0.2);
      q.z = sign(q.z) * pow(abs(q.z), 0.3);
    }, .turn = V3{0, deg(turn), 0}});
    // (its number, as strokes)
    for (const auto& [x, y, a, b] : {V4{-0.42, -0.25, 0.09, 0.62}, {0, -0.25, 0.09, 0.62}, {0.36, -0.02, 0.4, 0.1}, {0.36, -0.48, 0.4, 0.1}, {0.5, -0.25, 0.09, 0.5}})
      box(k.sink("mark"), Mat4(m).setPosition((c + Vec3(x * w, y * w, 0).applyMatrix4(m)).addScaledVector(z, w * 0.135)), {a * w, b * w, w * 0.05}, skin);
  });
}
void panniers(Kit& k) {
  const Anchor g = k.need("girth"), sad = k.need("saddle");
  const double G = g.r, t = G * 0.045, z0 = sad.at.z - G * 0.1;
  const Skin body = k.on("Body");
  k.cover("pad", backLine(k, 0.36, 0.9), {.reach = G * 2.1, .off = t * 0.5, .thick = t, .rows = 12, .hem = "hem"});
  const List<On> strap = k.strap("strap", Vec3(0, sad.at.y - G, z0 + G * 0.35), {0, 0, 1}, {.wide = G * 0.2, .thick = t * 0.9, .off = t * 1.9});
  buckled(k, strap, 0.36, G * 0.24);
  const auto top = [&](double z) { const auto q = k.flesh.hit({0, sad.at.y - G * 0.8, z}, {0, 1, 0}, 2, true); return q ? *q : sad.at; };
  // two crosses of wood over the back, a rail on either side
  for (const double dz : {-0.52, 0.52}) for (const int s : {1, -1}) {
    const Vec3 q = top(z0 + dz * G), side = *k.flesh.hit({0, q.y - G * 0.55, q.z}, {double(s), 0, 0}, 2, true);
    const Vec3 lo = side + Vec3(s * t * 3.2, 0, 0), hi = q + Vec3(-s * G * 0.26, G * 0.36, 0);
    k.cord("wood", {lo, lo.clone().lerp(hi, 0.45).add({s * G * 0.1, G * 0.1, 0}), hi}, Girth(G * 0.05, G * 0.075), body, {.cols = 8});
  }
  for (const int s : {1, -1}) {
    const Vec3 q = top(z0), side = *k.flesh.hit({0, q.y - G * 0.7, z0}, {double(s), 0, 0}, 2, true);
    const double x = side.x + s * (G * 0.56), y = q.y - G * 0.2, R = G * 0.53;
    k.cord("wood", {Vec3(side.x + s * t * 4, q.y - G * 0.42, z0 - G * 0.72), Vec3(side.x + s * t * 4, q.y - G * 0.42, z0 + G * 0.72)}, Girth(G * 0.05), body, {.cols = 8});
    // the basket, woven in rows that stand out by turns
    List<V2> rows{{0.001, -1.95}, {0.66, -1.95}, {0.74, -1.85}};
    for (int i = 0; i <= 8; i++) rows.push_back({0.76 + 0.24 * (double(i) / 8) + (i % 2 ? 0.035 : -0.01), -1.75 + 1.75 * (double(i) / 8)});
    for (const V2& inside : {V2{0.92, 0.02}, {0.86, -0.35}, {0.001, -0.4}}) rows.push_back(inside);
    lathe(k.sink("basket"), mapped(rows, [&](const V2& p) { return V2{p[0] * R, p[1] * R}; }), Mat4().makeScale(1, 1, 1.42).setPosition({x, y, z0}), body, {.cols = 22, .warp = [](Vec3& p, double a, int i) {
      if (i <= 2 || i >= 12) return;
      const double w = 1 + 0.028 * cos(a * 11 + (i % 2) * PI);
      p.x *= w, p.z *= w;
    }});
    for (const double up : {0.02, -0.95}) {
      const double e = up > 0 ? 1.0 : 0.88;
      sweep(k.sink("rim"), loop(22, [&](double cos, double sin) { return Vec3(x + cos * R * e, y + up * R, z0 + sin * R * 1.42 * e); }), Girth(R * (up > 0 ? 0.085 : 0.045)), body, {.closed = true, .cols = 7});
    }
    k.bead("hay", {x, y - R * 0.05, z0}, {R * 0.86, R * 0.42, R * 1.24}, body, {.rows = 7, .cols = 14, .warp = [](Vec3& p) { p.y *= 1 + 0.25 * sin(p.x * 7 + p.z * 5); }});
    for (int i = 0; i < 26; i++) {
      const double a = i * 2.4, r = sqrt(hash(i)) * 0.85;
      k.lock(V3{x + cos(a) * r * R, y + R * 0.12, z0 + sin(a) * r * R * 1.35}, V3{cos(a) * 0.9, 0.75, sin(a) * 0.9}, {.len = R * (0.5 + 0.4 * hash(i * 3)), .wide = R * 0.055, .thick = 0.5, .droop = 0.45, .skin = body, .points = 3, .sink = "hay"});
    }
    for (const double dz : {-0.42, 0.42}) {
      const auto at = [&](double out, double up) { return Vec3(x + s * R * out, y + R * up, z0 + dz * R); };
      k.cord("strap", {at(-0.2, -1.93), at(0.82, -1.75), at(0.92, -0.9), at(1.03, 0.06), at(0, 0.4), Vec3(side.x + s * t * 4, q.y - G * 0.38, z0 + dz * R)}, Girth(R * 0.03, R * 0.09), body, {.cols = 6, .up = {double(s), 0.3, 0}});
    }
  }
}
void festcloth(Kit& k) {
  const Anchor g = k.need("girth");
  const double G = g.r, t = G * 0.045;
  const Sheet out = k.cover("cloth", backLine(k, 0.02, 0.92, 8), {.reach = G * 2.45, .off = t * 0.5, .thick = t, .rows = 20, .cols = 28, .hem = "hem"});
  const int rows = int(out.size()), cols = int(out[0].size());
  const auto nor = [&](int i, int j) {
    const Vec3 a = out[min(rows - 1, i + 1)][j] - out[max(0, i - 1)][j], b = out[i][min(cols - 1, j + 1)] - out[i][max(0, j - 1)];
    Vec3 n = a.clone().cross(b).normalize();
    return n.dot({out[i][j].x, 0.12, 0}) < 0 ? n.negate() : n;
  };
  // the border a hand's breadth in from the edge
  for (const int j : {3, cols - 4}) sweep(k.sink("band"), filled(rows - 4, [&](int i) { return out[i + 2][j].clone().addScaledVector(nor(i + 2, j), t * 0.4); }), Girth(t * 0.55, G * 0.05), k.trunkAt, {.cols = 6});
  // little mirrors, each in a ring
  for (const int j : {5, 9, cols - 10, cols - 6}) for (int i = 4; i < rows - 2; i += 4) {
    const Vec3 &p = out[i][j], n = nor(i, j), q = p.clone().addScaledVector(n, t * 0.25);
    const Across to(n);
    const Skin s = k.trunkAt(p);
    sweep(k.sink("band"), loop(10, [&](double cos, double sin) { return q.clone().addScaledVector(to.x, cos * G * 0.1).addScaledVector(to.y, sin * G * 0.1); }), Girth(G * 0.03), s, {.closed = true, .cols = 5});
    k.lock(q.clone().addScaledVector(n, -G * 0.01), n, {.len = G * 0.05, .wide = G * 0.1, .thick = 1, .skin = s, .points = 3, .sink = "mirror", .belly = 0.7});
  }
  for (const int j : {0, cols - 1}) for (int i = 0; i < rows; i += 2) tassel(k, "tassel", "metal", out[i][j] + Vec3(0, -G * 0.03, 0), G * 0.24, k.trunkAt(out[i][j]));
  const List<On> s = k.strap("band", Vec3(0, g.at.y, out[rows - 3][(cols - 1) / 2].z), {0, 0, 1}, {.wide = G * 0.17, .thick = t, .off = t * 1.9});
  buckled(k, s, 0.4, G * 0.2);
}
void harness(Kit& k) {
  const Anchor g = k.need("girth");
  const double t = g.r * 0.05, w = g.r * 0.16;
  const V3 arm = k.j("LeftUpperArm"), thigh = k.j("LeftThigh"), n1 = k.j("Neck1");
  const Vec3 c1(0, arm[1] - 0.005, g.at.z), c2(0, thigh[1] - 0.03, thigh[2] + 0.12), z{0, 0, 1};
  // the pad over the back and its girth, with a ring for the reins on either side
  k.strap("pad", g.at, z, {.wide = g.r * 0.36, .thick = t * 1.7, .off = t * 0.2, .arc = V2{-58, 58}});
  const List<On> s = k.strap("strap", g.at, z, {.wide = w, .thick = t * 0.8, .off = t * 1.5});
  buckled(k, s, 0.34, w * 1.35);
  for (const double f : {0.07, 0.93}) {
    const On& q = part(s, f);
    sweep(k.sink("metal"), loop(14, [&](double cos, double sin) { return q.p.clone().addScaledVector(q.n, w * 0.42 * (1 + cos)).addScaledVector(z, sin * w * 0.42); }), Girth(w * 0.09), k.trunkAt(q.p), {.closed = true, .cols = 6});
  }
  // round the breast from one side of the girth to the other: a pad with a strap over it
  const auto joined = [](std::initializer_list<List<On>> all) { List<On> o; for (const auto& l : all) o.insert(o.end(), l.begin(), l.end()); return o; };
  const auto over = [](const On& q, double off) { return On{q.p.clone().addScaledVector(q.n, off), q.n}; };
  const List<On> front = joined({girdle(k, c1, {88, 70, 54, 40, 26}, t * 1.1), girdle(k, c1, {0}, t * 1.1), girdle(k, c1, {26, 40, 54, 70, 88}, t * 1.1, -1)});
  belt(k, "pad", front, w * 1.7, t * 1.0);
  belt(k, "strap", mapped(front, [&](const On& q) { return over(q, t * 0.75); }), w * 0.8, t * 0.7);
  for (const size_t f : {size_t(2), front.size() - 3}) buckle(k, "metal", over(front[f], t * 1.5), w * 1.0, Vec3().crossVectors({0, 1, 0}, front[f].n));
  // over the neck in front of the withers, to hold it up
  const Vec3& e0 = front[2].p;
  k.strap("strap", Vec3(0, e0.y, e0.z), Vec3(0, -(n1[2] - 0.03 - e0.z), n1[1] + 0.12 - e0.y).normalize(), {.wide = w * 0.7, .thick = t * 0.8, .off = t * 0.4, .limbs = true, .arc = V2{-90, 90}});
  // the breeching, from the girth along the flank and round the stern, carried by a strap over the croup
  const List<double> stern{62, 84, 104, 122, 138, 152};
  const List<On> L = girdle(k, c2, stern, t * 1.1);
  List<On> R = girdle(k, c2, stern, t * 1.1, -1);
  const List<On> back = girdle(k, c2.clone().setZ(thigh[2]), {180}, t * 1.4);
  std::reverse(R.begin(), R.end());
  belt(k, "strap", joined({L, back, R}), w * 0.9, t * 0.75);
  for (const int side : {1, -1}) {
    const On &a = part(s, side > 0 ? 0.3 : 0.7), e = girdle(k, c2, {62}, t * 1.1, side)[0];
    List<On> trace{a};
    for (const double f : {0.33, 0.67}) {
      const Vec3 q = a.p.clone().lerp(e.p, f);
      trace.push_back({*k.flesh.hit({0, q.y, q.z}, {double(side), 0, 0}, 2, true) + Vec3(side * t, 0, 0), {double(side), 0, 0}});
    }
    trace.push_back(e);
    belt(k, "strap", trace, w * 0.6, t * 0.65);
    const Vec3 q = girdle(k, c2, {100}, t * 1.6, side)[0].p;
    k.bead("metal", q, {w * 0.3, w * 0.5, w * 0.5}, k.skinAt(q), {.rows = 6, .cols = 10});
    if (side > 0) k.strap("strap", Vec3(0, q.y, q.z), z, {.wide = w * 0.6, .thick = t * 0.7, .off = t * 0.4, .limbs = true, .arc = V2{-90, 90}});
  }
}
void anklets(Kit& k) {
  struct Foot { Str bone, above; };
  for (const Foot& f : {Foot{"Paw", "Hand"}, Foot{"Toe", "Foot"}}) k.sides([&](int, const Str& side) {
    const Vec3 a = v3(k.j(side + f.bone)), b = v3(k.j(side + f.above)), z = (b - a).normalize();
    const Skin skin = k.on(side + f.above);
    constexpr double r = 0.027;
    const List<On> out = k.strap("band", a.clone().lerp(b, 0.34), z, {.wide = r * 1.35, .thick = r * 0.2, .cols = 18, .limbs = true, .round = true, .skin = [&](const Vec3&) { return skin; }});
    for (size_t i = 0; i < out.size(); i += 2) k.bead("metal", out[i].p.clone().addScaledVector(z, -r * 0.62).addScaledVector(out[i].n, r * 0.12), r * 0.27, skin, {.rows = 5, .cols = 8});
  });
}
void tailbow(Kit& k) {
  const List<Str>& tail = k.skel.roles.tail;
  const int n = int(tail.size());
  const Str& bone = tail[max(0, n - 3)];
  const Vec3 p = v3(k.j(bone)).lerp(v3(k.j(tail[n - 2])), 0.5);
  const Skin skin = k.on(bone);
  constexpr double r = 0.024;
  const Vec3 back = p + Vec3(0, 0, -r * 0.95);
  k.cord("knot", filled(13, [&](int i) { const double a = (double(i) / 12) * PI * 2; return p + Vec3(sin(a) * r * 1.02, 0, cos(a) * r * 1.02); }), Girth(r * 0.42, r * 0.3), skin, {.cols = 6});
  k.bead("knot", back, {r * 0.6, r * 0.62, r * 0.45}, skin, {.rows = 7, .cols = 10});
  for (const int s : {1, -1}) {
    // a loop and an end on either side
    const auto at = [&](double x, double y, double z) { return back + Vec3(s * r * x, r * y, r * z); };
    k.cord("ribbon", {back, at(1.7, 1.35, -0.35), at(3.2, 0.85, -0.3), at(2.6, -0.45, -0.25), back}, Girth(r * 0.12, r * 0.72), skin, {.cols = 8});
    k.cord("ribbon", {back, at(0.8, -1.6, -0.35), at(1.6, -3.6, -0.2)}, Girth(r * 0.12, r * 0.62), skin, {.cols = 8, .up = {0, 0, 1}});
  }
}
List<WearDef> wardrobe() {
  return {
    {.id = "cow-bell", .label = "Big bell", .about = "A beaten bell on a broad strap with studs and a coloured edge.", .slot = "neck", .channels = {{"strap", {"leather", "#5a3524"}}, {"trim", {"cloth", "#b8342c"}}, {"metal", {"metal", "#c39a4a"}}, {"stud", {"metal", "#e0c883"}}, {"clapper", {"metal", "#5d564c"}}}, .build = bigBell},
    {.id = "cow-garland", .label = "Flower garland", .about = "Meadow flowers and leaves on a plaited cord.", .slot = "neck", .channels = {{"cord", {"braid", "#5f7a3a"}}, {"leaf", {"cloth", "#6b8f3f"}}, {"petal", {"cloth", "#f3efe2"}}, {"petal2", {"cloth", "#d8453a"}}, {"petal3", {"cloth", "#5a7fc4"}}, {"heart", {"knit", "#eab832"}}}, .build = garland},
    {.id = "cow-yoke", .label = "Yoke", .about = "A carved beam over the neck, held by two bows, with an iron ring for the pole.", .slot = "neck", .channels = {{"wood", {"straw", "#a9773f"}}, {"bow", {"straw", "#7d5429"}}, {"iron", {"metal", "#5f6168"}}, {"pad", {"leather", "#6b4127"}}}, .build = yoke},
    {.id = "cow-crown", .label = "Festival headdress", .about = "A painted board on the brow under a fan of flowers, with ribbons, for the day the herd comes home.", .slot = "head", .channels = {{"board", {"plastic", "#2f6f7a"}}, {"edge", {"metal", "#d6b04c"}}, {"strap", {"leather", "#6a3b26"}}, {"leaf", {"cloth", "#4f7a3c"}}, {"petal", {"cloth", "#d43f38"}}, {"petal2", {"cloth", "#f2e9d2"}}, {"heart", {"knit", "#edb92f"}}, {"ribbon", {"cloth", "#c4302b"}}, {"ribbon2", {"cloth", "#f0e6cf"}}, {"mirror", {"plastic", "#e8f1f2"}}}, .build = headdress},
    {.id = "cow-horncaps", .label = "Horn caps", .about = "Brass balls on the tips of the horns, with tassels; a ribbon rosette for one without horns.", .slot = "head", .channels = {{"metal", {"metal", "#d3a944"}}, {"tassel", {"knit", "#c2332d"}}, {"ribbon", {"cloth", "#c2332d"}}, {"heart", {"knit", "#edb92f"}}}, .build = horncaps},
    {.id = "cow-nosering", .label = "Nose ring", .about = "A steel ring through the nose, to lead a bull by.", .slot = "face", .channels = {{"metal", {"metal", "#cfd2d6"}}}, .build = nosering},
    {.id = "cow-eartags", .label = "Ear tags", .about = "A yellow tag in each ear, for the herd book.", .slot = "face", .channels = {{"tag", {"plastic", "#e9b92c"}}, {"mark", {"rubber", "#3a2f22"}}}, .build = eartags},
    {.id = "cow-panniers", .label = "Pack baskets", .about = "Two wicker baskets of hay on a wooden pack saddle, girthed over a pad.", .slot = "back", .channels = {{"pad", {"check", "#8a3b32"}}, {"hem", {"cloth", "#e3d3ae"}}, {"basket", {"straw", "#c19a58"}}, {"rim", {"braid", "#8f6a35"}}, {"wood", {"straw", "#7b5430"}}, {"strap", {"leather", "#5b3a26"}}, {"metal", {"metal", "#b9b3a4"}}, {"hay", {"straw", "#d9bf62"}}}, .build = panniers},
    {.id = "cow-festcloth", .label = "Festival cloth", .about = "A red cloth with a border, little mirrors and tassels all along its hem.", .slot = "body", .channels = {{"cloth", {"cloth", "#a8262c"}}, {"band", {"cloth", "#e2a93a"}}, {"hem", {"braid", "#e2a93a"}}, {"mirror", {"plastic", "#e8f1f2"}}, {"tassel", {"knit", "#2f6a78"}}, {"metal", {"metal", "#d3a944"}}}, .build = festcloth},
    {.id = "cow-harness", .label = "Cart harness", .about = "A padded breast band, a saddle pad, traces to a swingletree and a breeching round the stern.", .slot = "body", .channels = {{"strap", {"leather", "#4a2d20"}}, {"pad", {"leather", "#8b4a2c"}}, {"metal", {"metal", "#c9a552"}}, {"wood", {"straw", "#a9773f"}}, {"iron", {"metal", "#5f6168"}}}, .build = harness},
    {.id = "cow-anklets", .label = "Jingle anklets", .about = "A red band with little bells above each hoof.", .slot = "feet", .channels = {{"band", {"cloth", "#b3302c"}}, {"metal", {"metal", "#d9b04a"}}}, .build = anklets},
    {.id = "cow-tailbow", .label = "Tail bow", .about = "A ribbon tied round the tail above its tuft.", .slot = "tail", .channels = {{"ribbon", {"stripe", "#cf3b45"}}, {"knot", {"cloth", "#a92a35"}}}, .build = tailbow},
  };
}

// ---- the species ----------------------------------------------------------------------------------------------------------------------------------
SpeciesDef cow() {
  return {
    .id = "cow",
    .label = "Cow",
    .about = "Cattle and their kin, from a dairy cow to a bison.",
    .group = "farm",
    .plan = "quadruped",
    .scale = 1.55,
    .sliders = {
      {"legs", {"Legs", 0.6, 1.3}},
      {"trunk", {"Length", 0.75, 1.25}},
      {"bulk", {"Bulk", 0.7, 1.5}},
      {"neck", {"Neck", 0.7, 1.3}},
      {"head", {"Head", 0.75, 1.4}},
      {"muzzle", {"Muzzle", 0.6, 1.25}},
      {"horns", {"Horns", 0.4, 1.6}},
      {"ears", {"Ears", 0.6, 1.6}},
      {"hump", {"Hump", 0, 1.5, 0}},
      {"dewlap", {"Dewlap", 0, 2}},
      {"udder", {"Udder", 0, 1.4, 0}},
      {"tail", {"Tail", 0.5, 1.3}},
      {"fur", {"Fur", 0, 1.6, 0}},
    },
    .options = {
      {"horns", {"Horns", {"short", "none", "long", "swept", "wide", "lyre"}}},
      {"ears", {"Ears", {"level", "hanging"}}},
      {"hump", {"Hump", {"lump", "ridge"}}},
      {"coat", {"Long hair", {"all over", "skirt", "front", "mop"}}},
    },
    .patterns = {"patches", "plain", "mealy", "shaded", "whiteface", "belted", "speckled"},
    .colors = {{"coat", "#f3eee2"}, {"dark", "#2b2826"}, {"light", "#f3eee2"}, {"eyes", "#3b2415"}, {"nose", "#e0a59c"}, {"earIn", "#d9a99b"}, {"horn", "#dccfae"}, {"hornTip", "#5a4c40"}, {"hoof", "#4d4138"}, {"udder", "#e8b0a4"}, {"mouth", "#4c2327"}, {"tongue", "#cf7d7c"}},
    .breeds = {
      {"dairy", {.label = "Dairy cow", .about = "Black and white, all hips and ribs, with a big udder.", .body = {{"udder", 1}}}},
      {"alpine", {.label = "Alpine cow", .about = "Brown, with a pale ring round a dark muzzle: a mountain cow, sturdy and round.", .size = 0.94, .body = {{"legs", 0.92}, {"bulk", 1.12}, {"head", 1.05}, {"ears", 1.2}, {"udder", 0.75}, {"horns", 0.95}}, .pattern = "mealy", .colors = {{"coat", "#94694a"}, {"dark", "#4f382a"}, {"light", "#ecdcc0"}, {"nose", "#33292a"}, {"earIn", "#ead7ba"}, {"hornTip", "#2f2825"}}}},
      {"bull", {.label = "Bull", .about = "A neck like a wall, small eyes, and no patience.", .size = 1.1, .body = {{"bulk", 1.5}, {"hump", 0.7}, {"dewlap", 1.4}, {"neck", 0.92}, {"head", 1.08}, {"muzzle", 0.82}, {"ears", 0.8}, {"horns", 1.2}, {"legs", 0.9}, {"fur", 0.45}}, .options = {{"hump", "ridge"}, {"coat", "mop"}}, .pattern = "shaded", .colors = {{"coat", "#54321f"}, {"dark", "#241a18"}, {"light", "#84583f"}, {"nose", "#2f2624"}, {"horn", "#d8c9a2"}, {"hornTip", "#2d2623"}}, .manner = {.neck = -4, .head = 2}}},
      {"beef", {.label = "Beef cow", .about = "Low, square and red with a white face, and no horns.", .size = 0.96, .body = {{"bulk", 1.35}, {"legs", 0.82}, {"neck", 0.85}, {"trunk", 1.04}, {"dewlap", 1.15}, {"udder", 0.45}, {"fur", 0.4}, {"muzzle", 0.86}}, .options = {{"horns", "none"}, {"coat", "mop"}}, .pattern = "whiteface", .colors = {{"coat", "#833c26"}, {"dark", "#4f2216"}, {"light", "#f2e8d8"}, {"nose", "#dc9f92"}}}},
      {"highland", {.label = "Highland", .about = "A long red coat, a fringe over its eyes and horns as wide as a gate.", .size = 0.88, .body = {{"fur", 1.25}, {"legs", 0.86}, {"bulk", 1.15}, {"head", 1.05}, {"muzzle", 0.85}, {"ears", 1.05}, {"dewlap", 0.6}}, .options = {{"horns", "long"}}, .pattern = "plain", .colors = {{"coat", "#955733"}, {"dark", "#64351f"}, {"light", "#c08b59"}, {"nose", "#d29a88"}, {"horn", "#e4d8b8"}, {"hornTip", "#6a5442"}, {"earIn", "#c98a5a"}}}},
      {"longhorn", {.label = "Longhorn", .about = "Rangy and flecked, with horns that need a street of their own.", .size = 1.02, .body = {{"legs", 1.06}, {"bulk", 0.88}, {"trunk", 1.05}, {"dewlap", 1.1}}, .options = {{"horns", "wide"}}, .pattern = "speckled", .colors = {{"coat", "#efe6d4"}, {"dark", "#9c4c28"}, {"light", "#efe6d4"}, {"nose", "#c98d7c"}, {"horn", "#eae0c6"}, {"hornTip", "#4b3d33"}}}},
      {"zebu", {.label = "Zebu", .about = "Silver grey, a lump on its shoulders, a deep dewlap and hanging ears.", .size = 0.98, .body = {{"bulk", 0.92}, {"legs", 1.08}, {"hump", 1}, {"dewlap", 1.9}, {"ears", 1.25}, {"head", 0.98}, {"muzzle", 1.08}}, .options = {{"ears", "hanging"}, {"horns", "lyre"}}, .pattern = "shaded", .colors = {{"coat", "#dcd7cc"}, {"dark", "#7d766d"}, {"light", "#f3efe6"}, {"nose", "#35302f"}, {"earIn", "#d8b3a4"}, {"horn", "#8b8073"}, {"hornTip", "#332d2b"}, {"hoof", "#2f2a28"}}}},
      {"buffalo", {.label = "Water buffalo", .about = "Slate-skinned, broad and low, its horns swept back along its neck.", .size = 1.02, .body = {{"bulk", 1.25}, {"legs", 0.8}, {"hump", 0.25}, {"dewlap", 0.35}, {"neck", 1.05}, {"ears", 1.05}, {"head", 1.04}, {"muzzle", 1.08}, {"horns", 1.05}}, .options = {{"horns", "swept"}, {"hump", "ridge"}}, .pattern = "plain", .colors = {{"coat", "#605f64"}, {"dark", "#323136"}, {"light", "#98938f"}, {"nose", "#232226"}, {"earIn", "#8d8686"}, {"horn", "#5a5552"}, {"hornTip", "#2b2829"}, {"hoof", "#26242a"}, {"eyes", "#2c1c14"}}, .manner = {.neck = -10, .head = 10}}},
      {"bison", {.label = "Bison", .about = "A mountain of shoulders with a beard, on slim hindquarters.", .size = 1.18, .body = {{"bulk", 1.2}, {"hump", 1.25}, {"dewlap", 0.3}, {"legs", 0.86}, {"head", 1.18}, {"muzzle", 0.8}, {"ears", 0.7}, {"horns", 0.85}, {"neck", 0.8}, {"tail", 0.65}, {"fur", 1}}, .options = {{"hump", "ridge"}, {"coat", "front"}}, .pattern = "shaded", .colors = {{"coat", "#7a5338"}, {"dark", "#33241c"}, {"light", "#ab8056"}, {"nose", "#231d1c"}, {"earIn", "#5a4030"}, {"horn", "#3d3632"}, {"hornTip", "#1f1b1a"}, {"hoof", "#211d1c"}}, .manner = {.neck = -6}}},
      {"yak", {.label = "Yak", .about = "A skirt of hair to the ground, a horse's tail and mountain lungs.", .size = 0.98, .body = {{"bulk", 1.2}, {"hump", 0.75}, {"legs", 0.82}, {"dewlap", 0.3}, {"fur", 1.2}, {"head", 1.04}, {"muzzle", 0.82}, {"ears", 0.8}, {"neck", 0.9}}, .options = {{"hump", "ridge"}, {"horns", "long"}, {"coat", "skirt"}}, .pattern = "shaded", .colors = {{"coat", "#3a302c"}, {"dark", "#1e1917"}, {"light", "#b9ab98"}, {"nose", "#b9aaa0"}, {"earIn", "#54453d"}, {"horn", "#cfc6b0"}, {"hornTip", "#3a332f"}, {"hoof", "#1f1b1a"}}}},
      {"calf", {.label = "Calf", .about = "All legs, ears and eyes, a few weeks old.", .size = 0.56, .body = {{"legs", 1.18}, {"trunk", 0.8}, {"bulk", 0.82}, {"neck", 0.85}, {"head", 1.36}, {"muzzle", 0.7}, {"ears", 1.3}, {"dewlap", 0.15}, {"tail", 0.8}}, .options = {{"horns", "none"}}, .pattern = "mealy", .colors = {{"coat", "#bd8757"}, {"dark", "#7f5233"}, {"light", "#f1e0c2"}, {"nose", "#4a3632"}, {"earIn", "#ecc9ae"}}, .manner = {.tempo = 1.35}}},
    },
    .skeleton = skeleton,
    .jawOpen = 8,
    .flesh = flesh,
    .paint = paint,
    .fur = FurLook{.len = 0.05, .gap = 0.0085, .much = 0.13, .dark = 0.3, .light = 0.14},
    .parts = parts,
    .channels = {{"nostril", {"rubber", "#1d1514"}}, {"lash", {"leather", "#1c1512"}}, {"hornTip", {"leather", "hornTip"}}, {"horn", {"leather", "horn"}}, {"hoof", {"leather", "hoof"}}, {"nose", {"rubber", "nose"}}, {"tongue", {"skin", "tongue"}}},
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] && y > k.j("Head")[1] - 0.4 ? 1.8 : 1.0; },
    .manner = {.neck = -6, .head = 3, .tail = 0, .tailRun = 88, .wag = 8, .wagRate = 0.35, .graze = 38, .tempo = 0.9},
    .gaits = {{"walk", {.time = 1.28, .stride = 1.36, .lift = {0.13, 0.1}, .sway = 0.035, .roll = 3, .nod = {.much = 5, .times = 2, .at = 0.05}}}, {"trot", {.time = 0.74, .stride = 1.9, .down = 0.46, .lift = {0.19, 0.15}, .bob = {.much = 0.035, .times = 2, .at = 0.46}, .roll = 2.4}}, {"canter", {.time = 0.6, .stride = 2.5, .lift = {0.26, 0.2}, .pitch = {.much = 8, .at = 0.05}, .arch = {.much = 5, .at = 0}}}, {"gallop", {.time = 0.46, .stride = 3.5, .down = 0.24, .lift = {0.34, 0.27}, .pitch = {.much = 10, .at = 0.14}, .arch = {.much = 9, .at = 0.93}}}},
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_cow() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::cow());
}
}  // namespace fx
