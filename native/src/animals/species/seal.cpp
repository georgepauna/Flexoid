#include "../../core/builder.h"
#include "../../core/math.h"
#include "../../core/prims.h"
#include "../canids.h"
#include "../clips/quadruped.h"
#include "../felids.h"
#include "../flippers.h"
#include "../gait.h"
#include "../kit.h"
#include "../paint.h"
#include "../pose.h"
#include "../ursids.h"
#include "duck.h"

namespace fx::animals {

namespace {

using namespace flippers;
using namespace waterside;
using canids::boxed, canids::drape, canids::feather, canids::Laid, canids::laid;
using felids::ringAt;
using ursids::hang, ursids::ribbon, ursids::stud;

// ---- how it is put together ------------------------------------------------------------------------------------------------------------------------
/** The trunk at a place along it: how high its belly is over the ground, half its width, how far it goes up and down from its middle. */
struct Node {
  double z = 0, lift = 0, w = 0, up = 0, dn = 0;
  double y() const { return lift + dn; }
  V3 mid() const { return {0, y(), z}; }
  V3 r() const { return {w, up, dn}; }
};
/** The middle of the neck at a place, half its width, how far it goes up and down from there. */
struct Nape {
  double y = 0, z = 0, w = 0, up = 0, dn = 0;
  V3 mid() const { return {0, y, z}; }
  V3 r() const { return {w, up, dn}; }
};
struct Build {
  /** From the tail to the root of the neck: the end, the hips, the rump, the loin, the root bone, the breast, the neck. */
  List<Node> trunk;
  List<Nape> neck;
  /** Where the head sits. */
  YZ head{};
  LimbJoints fore, hind;
  /** Its hind flippers come forward under it and carry it. */
  bool walks = false;
};
/** A true seal lies on its belly with its feet tied behind it; a sea lion stands on its arms; a walrus does as well, with a ton to carry. */
const Named<Build>& BUILDS() {
  static const Named<Build> all{
    {"seal", {
      .trunk = {{-0.46, 0.056, 0.046, 0.038, 0.04}, {-0.36, 0.022, 0.092, 0.08, 0.08}, {-0.24, 0.003, 0.15, 0.13, 0.126}, {-0.11, 0, 0.192, 0.165, 0.158}, {0.02, 0, 0.206, 0.176, 0.166}, {0.14, 0.003, 0.192, 0.166, 0.158}, {0.235, 0.048, 0.156, 0.142, 0.138}},
      .neck = {{0.255, 0.3, 0.131, 0.118, 0.122}, {0.312, 0.346, 0.112, 0.102, 0.108}}, .head = {0.358, 0.382},
      .fore = {.root = {0.095, 0.2, 0.165}, .elbow = {0.168, 0.1, 0.072}, .wrist = {0.186, 0.024, 0.148}, .palm = {0.196, 0.022, 0.16}, .tips = {0.238, 0.017, 0.2}, .end = {0.292, 0.014, 0.248}},
      .hind = {.root = {0.024, 0.096, -0.445}, .elbow = {0.03, 0.098, -0.465}, .wrist = {0.034, 0.1, -0.48}, .palm = {0.038, 0.102, -0.49}, .tips = {0.074, 0.122, -0.58}, .end = {0.116, 0.146, -0.68}, .top = {-0.6, 1, 0.25}},
    }},
    {"sealion", {
      .trunk = {{-0.4, 0.03, 0.042, 0.036, 0.038}, {-0.32, 0.008, 0.076, 0.068, 0.068}, {-0.215, 0.003, 0.112, 0.102, 0.1}, {-0.1, 0.018, 0.142, 0.128, 0.124}, {0, 0.075, 0.158, 0.148, 0.142}, {0.098, 0.14, 0.158, 0.156, 0.15}, {0.168, 0.258, 0.124, 0.116, 0.122}},
      .neck = {{0.47, 0.21, 0.094, 0.086, 0.092}, {0.556, 0.236, 0.077, 0.072, 0.076}}, .head = {0.628, 0.256},
      .fore = {.root = {0.098, 0.285, 0.14}, .elbow = {0.156, 0.165, 0.078}, .wrist = {0.162, 0.028, 0.142}, .palm = {0.174, 0.025, 0.14}, .tips = {0.262, 0.018, 0.098}, .end = {0.35, 0.014, 0.014}},
      .hind = {.root = {0.05, 0.128, -0.31}, .elbow = {0.092, 0.08, -0.372}, .wrist = {0.1, 0.024, -0.338}, .palm = {0.106, 0.022, -0.322}, .tips = {0.14, 0.017, -0.246}, .end = {0.172, 0.013, -0.168}},
      .walks = true,
    }},
    {"walrus", {
      .trunk = {{-0.38, 0.035, 0.066, 0.056, 0.058}, {-0.305, 0.004, 0.126, 0.108, 0.108}, {-0.2, 0, 0.18, 0.158, 0.156}, {-0.085, 0, 0.212, 0.19, 0.186}, {0.035, 0.028, 0.224, 0.205, 0.2}, {0.15, 0.085, 0.212, 0.198, 0.196}, {0.245, 0.19, 0.17, 0.154, 0.164}},
      .neck = {{0.42, 0.3, 0.14, 0.126, 0.138}, {0.478, 0.342, 0.115, 0.106, 0.114}}, .head = {0.525, 0.372},
      .fore = {.root = {0.135, 0.255, 0.19}, .elbow = {0.2, 0.14, 0.14}, .wrist = {0.21, 0.026, 0.19}, .palm = {0.224, 0.024, 0.188}, .tips = {0.284, 0.019, 0.168}, .end = {0.338, 0.015, 0.128}},
      .hind = {.root = {0.075, 0.13, -0.3}, .elbow = {0.128, 0.078, -0.35}, .wrist = {0.138, 0.025, -0.312}, .palm = {0.145, 0.023, -0.296}, .tips = {0.178, 0.018, -0.23}, .end = {0.208, 0.014, -0.166}},
      .walks = true,
    }},
  };
  return all;
}
/** How big its head is drawn: more than life. */
double headOf(const Traits& t) { return 1.2 * t.body["head"] * (1 + 0.2 * t.toon); }
/** Places in the head's own size, from its joint. */
struct HeadAt {
  YZ j{};
  double hs = 1;
  V3 operator()(double x, double y, double z) const { return {x * hs, j[0] + y * hs, j[1] + z * hs}; }
  V3 operator()(const V3& p) const { return (*this)(p[0], p[1], p[2]); }
};
struct Form : Build {
  double hs = 1;
  HeadAt h;
};
/** The build with its sliders: everything asks here where things are, the paint too. */
const Form& formOf(const Traits& t) {
  return t.kept.get<Form>([&] {
    const auto& b = t.body;
    const Build* own = BUILDS().find(t.options["build"]);
    const Build& B = own ? *own : BUILDS().at("seal");
    const double long_ = b["trunk"], bw = b["bulk"], bv = 0.35 + 0.65 * b["bulk"], z0 = B.trunk[4].z;
    Form f;
    f.trunk = mapped(B.trunk, [&](const Node& n) { return Node{z0 + (n.z - z0) * long_, n.lift, n.w * bw, n.up * bv, n.dn * bv}; });
    const Node &was = B.trunk[6], &now = f.trunk[6];
    const double nk = b["neck"], thin = 1 / sqrt(max(1.0, nk)), full = 0.5 + 0.5 * bw;
    const auto N = [&](const YZ& p) { return YZ{now.y() + (p[0] - was.y()) * nk, now.z + (p[1] - was.z) * nk}; };
    f.neck = mapped(B.neck, [&](const Nape& e) { const YZ at = N({e.y, e.z}); return Nape{at[0], at[1], e.w * full * thin, e.up * full * thin, e.dn * full * thin}; });
    f.head = N(B.head);
    // (the arms go with the breast, the feet with the hips; what stands stays on the ground)
    const double FL = b["flippers"];
    const auto move = [&](const LimbJoints& l, int n) {
      const double d = (B.trunk[n].w * (bw - 1)) * 0.8, z = f.trunk[n].z - B.trunk[n].z, up = f.trunk[n].y() - B.trunk[n].y();
      const bool stands = B.walks || n;
      const auto J = [&](const V3& p, double raise) { return V3{p[0] + d, p[1] + up * raise, p[2] + z}; };
      const V3& P = l.palm;
      const auto out = [&](const V3& p) { return J({P[0] + (p[0] - P[0]) * FL, P[1] + (p[1] - P[1]) * FL, P[2] + (p[2] - P[2]) * FL}, stands ? 0 : 1); };
      return LimbJoints{.root = J(l.root, 1), .elbow = J(l.elbow, stands ? 0.5 : 1), .wrist = J(l.wrist, stands ? 0 : 1), .palm = J(P, stands ? 0 : 1), .tips = out(l.tips), .end = out(l.end), .top = l.top};
    };
    f.fore = move(B.fore, 5), f.hind = move(B.hind, B.walks ? 1 : 0), f.walks = B.walks;
    f.hs = headOf(t);
    f.h = {f.head, f.hs};
    return f;
  });
}
/** How far the muzzle reaches before the head's joint, in head sizes. */
double snout(const Traits& t) { return 0.092 + 0.045 * t.body["muzzle"]; }
V3 EYE(const Traits& t) {
  if (t.options["build"] == "walrus") return {0.056, 0.05, 0.062};
  const double mz = t.body["muzzle"];
  return {0.0505 * (1 + 0.12 * (mz - 1)), 0.034, 0.081 - 0.012 * (mz - 1)};
}
double eyeSize(const Traits& t) { return t.body["eyes"] * (t.options["build"] == "walrus" ? 0.72 : 1); }
V3 nostril(const Traits& t) {
  const HeadAt& h = formOf(t).h;
  const double m = snout(t), n = t.body["nose"];
  return n > 0.05 ? h(0.013, -0.052 * n, m + 0.062 * n) : h(0.0115, 0.0155, m + 0.0165);
}

Skel skeleton(const Traits& t) {
  const Form& f = formOf(t);
  const HeadAt& h = f.h;
  const List<Node>& T = f.trunk;
  const double m = snout(t), hs = f.hs;
  const bool lion = t.options["build"] == "sealion";
  Skel s;
  s.bone("Body", nullptr, T[4].mid()).bone("Loin", "Body", T[3].mid()).bone("Rump", "Loin", T[2].mid()).bone("Hips", "Rump", T[1].mid()).bone("Chest", "Body", T[5].mid());
  s.bone("Neck1", "Chest", T[6].mid()).bone("Neck2", "Neck1", f.neck[0].mid()).bone("Neck3", "Neck2", f.neck[1].mid());
  s.bone("Head", "Neck3", h(0, 0, 0)).bone("Jaw", "Head", h(0, -0.01, 0.03)).bone("Tongue", "Jaw", h(0, -0.028, 0.06));
  s.pair("Eye", "Head", h(EYE(t))).pair("Lid", "Head", h(EYE(t)));
  if (lion) s.pair("Ear", "Head", h(0.078, 0.035, 0.005));
  const double n = t.body["nose"];
  if (n > 0.05) s.bone("Snout1", "Head", h(0, 0.026, m - 0.03)).bone("Snout2", "Snout1", h(0, 0.012, m + 0.025 * n)).bone("Snout3", "Snout2", h(0, -0.03 * n, m + 0.045 * n));
  s.pair("Nostril", n > 0.05 ? "Snout3" : "Head", nostril(t));
  const V3 end = T[0].mid();
  s.bone("Tail1", "Hips", {0, end[1] + 0.015, end[2] + 0.02}).bone("Tail2", "Tail1", {0, end[1] + 0.02, end[2] - 0.03});
  limb(s, "F", "Chest", f.fore);
  limb(s, "H", "Hips", f.hind, f.walks);
  // (what it lies on: a ring at each of the trunk's places and one between every two)
  const char* const bone[] = {"Hips", "Hips", "Rump", "Loin", "Body", "Chest", "Neck1"};
  const auto half = [](const V3& a, const V3& b) { return V3{(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2}; };
  List<Ring> rings;
  for (int i = 0; i < int(T.size()); i++) rings.push_back({.bone = bone[i], .and_ = i > 1 ? bone[i - 1] : "", .at = T[i].mid(), .r = T[i].r()});
  for (int i = 0; i + 1 < int(T.size()); i++) rings.push_back({.bone = bone[i], .at = half(T[i].mid(), T[i + 1].mid()), .r = half(T[i].r(), T[i + 1].r())});
  for (int i = 0; i < int(f.neck.size()); i++) rings.push_back({.bone = "Neck" + text(i + 2), .and_ = "Neck" + text(i + 1), .at = f.neck[i].mid(), .r = f.neck[i].r()});
  rings.push_back({.bone = "Head", .at = h(0, 0.02, 0.0), .r = {0.078 * hs, 0.07 * hs, 0.066 * hs}});
  rings.push_back({.bone = "Head", .at = h(0, -0.012, m - 0.03), .r = {0.03 * hs, 0.03 * hs, 0.036 * hs}});
  hull(s, std::move(rings));
  s.roles = {.front = {"Chest"}, .back = {"Loin", "Rump", "Hips"}, .neck = {"Neck1", "Neck2", "Neck3"}, .head = "Head", .jaw = "Jaw", .tail = {"Tail1", "Tail2"}, .ears = lion ? List<Str>{"Ear"} : List<Str>(), .eye = "Eye", .lid = "Lid"};
  return s;
}

// ---- flesh ----------------------------------------------------------------------------------------------------------------------------------------
V3 mix3(const V3& a, const V3& b, double v) { return {lerp(a[0], b[0], v), lerp(a[1], b[1], v), lerp(a[2], b[2], v)}; }
/** The fingers of a true seal's hand: how far each is turned out of the middle, and how long it is. The first is the longest. */
constexpr V2 FINGERS[] = {{31, 1.06}, {15, 1.05}, {-2, 0.98}, {-20, 0.88}, {-40, 0.74}};
/** Furrows round the body, one about every `gap` along `q`, that wander and run into each other: 0 in one, 1 between two. */
double furrow(double x, double y, double q, double gap, double seed) {
  const double v = q / gap + 2.6 * noise(x, y, q * 0.5, gap * 3.4, seed) + 0.9 * noise(x, y, q, gap * 1.1, seed + 1);
  return abs(v - floor(v) - 0.5) * 2;
}
MouthForm mouthOf(const Traits& t) {
  const Form& F = formOf(t);
  const bool w = t.options["build"] == "walrus";
  return {.corner = F.h(0, w ? -0.03 : -0.0165, 0.052 - 0.012 * (t.body["muzzle"] - 1)), .tip = F.h(0, w ? -0.036 : -0.0265, snout(t)), .open = 8, .gap = 0.0055 * F.hs, .sag = (w ? -0.002 : 0.0045) * F.hs};
}
void head(Flesh& f, const Traits& t) {
  const Form& F = formOf(t);
  const HeadAt& h = F.h;
  const double hs = F.hs, m = snout(t);
  const bool walrus = t.options["build"] == "walrus", lion = t.options["build"] == "sealion";
  // a round skull that goes over into the neck, two cushions of whiskers, a short jaw under them
  const double wide = 1 + 0.1 * (t.body["muzzle"] - 1), flat = lion ? 0.9 : 1;
  f.tube({.part = "head", .bones = {"Head"}, .keys = {
    {h(0, 0.02, 0.068), {0.062 * hs * wide, 0.046 * hs * flat, 0.044 * hs}},
    {h(0, 0.028, 0.03), {0.083 * hs * wide, 0.064 * hs * flat, 0.06 * hs}},
    {h(0, 0.02, -0.02), {0.078 * hs, 0.066 * hs}},
  }, .k = 0.03 * hs});
  const double pad = walrus ? 2.05 : lion ? 0.94 : 1, low = walrus ? -0.012 : -0.004;
  f.tube({.part = "muzzle", .bones = {"Head"}, .keys = {
    {h(0, 0.008, 0.06), {0.048 * hs * wide, 0.032 * hs, 0.034 * hs}},
    {h(0, 0.004, m - 0.022), {0.034 * hs * (0.6 + 0.4 * pad), 0.025 * hs, 0.022 * hs}},
    {h(0, 0.004, m - 0.004), {0.02 * hs * (0.6 + 0.4 * pad), 0.017 * hs}},
  }, .k = 0.024 * hs});
  f.tube({.part = "muzzle", .bones = {"Jaw"}, .keys = {
    {h(0, -0.026, 0.03), {0.048 * hs * wide, 0.024 * hs}},
    {h(0, -0.036, m - 0.045), {0.031 * hs * wide, 0.017 * hs}},
    {h(0, -0.034, m - 0.02), {0.018 * hs * (walrus ? 1.4 : 1), 0.013 * hs}},
  }, .k = 0.018 * hs});
  f.both([&] {
    f.tube({.part = "muzzle", .bones = {"Head"}, .keys = {
      {h(0.021 * (0.4 + 0.6 * pad), low, m - 0.034), {0.024 * hs * pad, 0.021 * hs * (0.5 + 0.5 * pad)}},
      {h(0.0185 * (0.4 + 0.6 * pad), low - 0.001, m - 0.012 + (walrus ? 0.008 : 0)), {0.0225 * hs * pad, 0.0205 * hs * (0.4 + 0.6 * pad)}},
    }, .k = 0.012 * hs});
    // a cheek under the eye, the brow over it, the hollow it lies in
    f.ball({.part = "head", .bone = "Head", .at = h(0.045 * wide, -0.008, 0.045), .r = {0.038 * hs, 0.038 * hs, 0.042 * hs}, .k = 0.03 * hs});
    const V3 e = EYE(t);
    f.ball({.part = "head", .bone = "Head", .at = h(e[0] * 0.84, e[1] + 0.0225, e[2] - 0.004), .r = {0.026 * hs, 0.013 * hs, 0.022 * hs}, .k = 0.018 * hs, .turn = {0, 0, -18}});
    f.dig({.cut = "socket", .at = h(e[0] + 0.003, e[1], e[2] + 0.004), .r = 0.0195 * hs * eyeSize(t), .k = 0.01 * hs});
  });
  // a groove between the cushions down from the nose, and the smile
  f.crease({h(0, 0.004, m + 0.014), h(0, -0.012, m + 0.012), h(0, -0.024, m - 0.002)}, 0.006 * hs, 0.006 * hs);
  f.mouth(mouthOf(t));
  const double n = t.body["nose"];
  if (!(n > 0.05)) return;
  // the trunk of a bull: it stands out over the mouth and hangs down before it, in rolls
  f.tube({.part = "snout", .bones = {"Head", "Snout1", "Snout2", "Snout3"}, .keys = {
    {h(0, 0.036, 0.06), {0.036 * hs, 0.03 * hs}},
    {h(0, 0.038 + 0.004 * n, m - 0.022), {(0.032 + 0.012 * n) * hs, (0.026 + 0.012 * n) * hs}},
    {h(0, 0.022 + 0.006 * n, m + 0.022 * n), {(0.03 + 0.015 * n) * hs, (0.026 + 0.014 * n) * hs}},
    {h(0, -0.014 * n, m + 0.044 * n), {(0.028 + 0.013 * n) * hs, (0.022 + 0.01 * n) * hs}},
    {h(0, -0.044 * n, m + 0.05 * n), {(0.024 + 0.008 * n) * hs, (0.018 + 0.006 * n) * hs}},
  }, .k = 0.022 * hs});
  struct Roll { double y, z, d; };
  for (const Roll& e : {Roll{0.03, -0.03, 0.3}, Roll{0.03, 0.01, 0.55}, Roll{0.006, 0.05, 0.9}})
    f.crease(mapped(List<double>{-1, -0.6, 0, 0.6, 1}, [&](double x) { return h(x * 0.05 * n, e.y * n + 0.03 - 0.02 * x * x * n, m + e.z * n + 0.03 * e.d * n * (1 - x * x)); }), 0.007 * hs, 0.006 * hs, "snout");
}
/** The arm comes out of the side low down; from the wrist it is all paddle. */
void arm(Flesh& f, const Form& F, double FL, bool walrus) {
  const V3 &r = F.fore.root, &e = F.fore.elbow, &w = F.fore.wrist, &p = F.fore.palm, &q = F.fore.tips, &z = F.fore.end;
  const List<TubeKey> stands{
    {{r[0], r[1] - 0.01, r[2]}, {0.082, 0.05}},
    {{e[0] * 0.97, e[1] + 0.03, e[2] + 0.012}, {walrus ? 0.076 : 0.062, 0.038}},
    {{lerp(e[0], w[0], 0.6), lerp(e[1], w[1], 0.6), lerp(e[2], w[2], 0.55)}, {walrus ? 0.056 : 0.046, 0.027}},
    {{w[0], w[1] + 0.004, w[2]}, {0.042 * FL, 0.021}},
  }, lies{
    {{r[0] * 1.05, r[1] - 0.05, r[2] - 0.02}, {0.066, 0.05}},
    {{e[0] * 0.98, e[1] - 0.006, e[2] + 0.03}, {0.056, 0.036}},
    {{w[0], w[1] + 0.008, w[2] - 0.004}, {0.045 * FL, 0.022}},
  };
  f.tube({.part = "arm", .bones = {"LeftFin", "LeftForearm", "LeftHand"}, .keys = F.walks ? stands : lies, .k = 0.02, .side = {0, 0, 1}});
  if (F.walks) {
    const auto at = [&](double v) { return v < 0.45 ? mix3(p, q, v / 0.45) : mix3(q, z, (v - 0.45) / 0.55); };
    const double W = walrus ? 1.12 : 1;
    oar(f, {.part = "flipper", .bones = {"LeftHand", "LeftPalm", "LeftTips"}, .at = {{{w[0], w[1] - 0.002, w[2]}, 0.044 * FL}, {at(0.22), 0.066 * FL * W}, {at(0.6), 0.058 * FL * W}, {at(0.96), 0.032 * FL * W}}, .lead = {0.35, 0, 1}, .thick = 0.0125, .edge = 0.017});
    // the fingers under the skin
    for (double s : {-0.55, -0.05, 0.4}) f.crease(mapped(List<double>{0.18, 0.5, 0.9}, [&](double v) { const V3 c = at(v); const double d = (0.05 - 0.024 * v) * FL * s; return V3{c[0] + 0.33 * d, 0.03, c[2] + 0.94 * d}; }), 0.007, 0.0045, "flipper");
  } else {
    const Vec3 dir = v3(z) - v3(p);
    const double L = dir.length(), a = atan2(dir.z, dir.x);
    web(f, {.part = "flipper", .bones = {"LeftHand", "LeftPalm", "LeftTips"}, .root = {w[0] - 0.03, w[1], w[2] - 0.03}, .ends = mapped(FINGERS, [&](const V2& e) { const double c = a + (e[0] * PI) / 180; return V3{p[0] + cos(c) * L * e[1], z[1], p[2] + sin(c) * L * e[1]}; }), .r = 0.0155 * (0.6 + 0.4 * FL), .thick = 0.0125, .notch = 0.06});
  }
}
void foot(Flesh& f, const Form& F) {
  const V3 &a = F.hind.wrist, &s = F.hind.palm, &root = F.hind.root;
  Vec3 u = v3(F.hind.end) - v3(s);
  const double L = u.length();
  u.normalize();
  const Vec3 top = v3(F.hind.top ? F.hind.top : Pt(0, 1, 0)), n = (top + u * -top.dot(u)).normalize(), x = Vec3().crossVectors(n, u);
  const auto end = [&](double deg, double l) { const double c = (deg * PI) / 180; const Vec3 v = v3(s) + u * (cos(c) * L * l) + x * (sin(c) * L * l); return V3{v.x, v.y, v.z}; };
  if (F.walks) {
    f.tube({.part = "leg", .bones = {"LeftStern", "LeftShin", "LeftFoot"}, .keys = {{root, 0.05}, {F.hind.elbow, {0.038, 0.042}}, {{a[0], a[1] + 0.008, a[2]}, {0.034, 0.024}}}, .k = 0.02});
    web(f, {.part = "flipper", .bones = {"LeftFoot", "LeftSole", "LeftToes"}, .root = {a[0], a[1], a[2] - 0.01}, .ends = {end(-26, 1), end(-13, 0.94), end(0, 0.92), end(13, 0.94), end(26, 1)}, .r = 0.013, .thick = 0.0115, .notch = 0.12});
  } else {
    f.tube({.part = "leg", .bones = {"LeftStern"}, .keys = {{{root[0] * 0.8, root[1], root[2] + 0.03}, 0.032}, {s, {0.026, 0.02}}}, .k = 0.02});
    // the outer toes are the longest: spread, the foot is a crescent
    web(f, {.part = "flipper", .bones = {"LeftStern", "LeftSole", "LeftToes"}, .root = root, .ends = {end(-34, 1.06), end(-17, 0.93), end(0, 0.86), end(17, 0.93), end(34, 1.08)}, .r = [](int i) { return i == 0 || i == 4 ? 0.015 : 0.0125; }, .thick = 0.0115, .notch = 0.16});
  }
}
void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const Traits& t = k.traits;
  const Form& F = formOf(t);
  const List<Node>& trunk = F.trunk;
  const auto& b = t.body;
  const double hs = F.hs;
  f.cell = 0.0138;
  f.tube({.part = "trunk", .bones = {"Hips", "Rump", "Loin", "Body", "Chest"}, .keys = mapped(trunk, [](const Node& n) { return TubeKey{n.mid(), n.r()}; }), .k = 0.05});
  const Node& last = trunk[6];
  List<TubeKey> neck{{{0, last.y() - 0.012, last.z - 0.01}, {last.w * 0.94, last.up * 0.94, last.dn * 0.94}}};
  for (const Nape& n : F.neck) neck.push_back({n.mid(), n.r()});
  neck.push_back({F.h(0, 0.014, 0.012), {0.078 * hs, 0.07 * hs}});
  f.tube({.part = "neck", .bones = {"Chest", "Neck1", "Neck2", "Neck3", "Head"}, .keys = neck, .k = 0.05});
  head(f, t);
  f.both([&] {
    f.limb("fore", 0.04, [&] { arm(f, F, b["flippers"], t.options["build"] == "walrus"); });
    f.limb("hind", 0.03, [&] { foot(f, F); });
  });
  f.tube({.part = "tail", .bones = {"Tail1", "Tail2"}, .keys = {{k.j("Tail1"), {0.024, 0.018}}, {k.j("Tail2"), {0.016, 0.011}}}, .k = 0.02});
  // rolls of fat behind the neck, and the hide of an old bull
  const auto roll = [&](double y, double z, double w, double up, double depth) {
    f.crease(mapped(List<double>{-1.05, -0.8, -0.4, 0, 0.4, 0.8, 1.05}, [&](double q) { const double c = q * 1.75, x = sin(c), v = cos(c); return V3{x * w, y + v * up * 0.86, z - v * up * 0.52}; }), 0.017, depth);
  };
  const double folds = b["folds"], fat = 0.003 + 0.004 * folds;
  if (folds > 0.05 || b["bulk"] > 0.95) {
    for (int i : {0, 1}) { const Nape& n = F.neck[i]; roll(n.y, n.z, n.w, n.up, i ? fat * 0.8 : fat); }
    if (folds > 0.4) for (int i : {6, 5}) { const Node& n = trunk[i]; roll(n.y(), n.z, n.w, n.up, i == 5 ? fat * 0.7 : fat); }
  }
  if (folds > 0.5) f.relief([folds, from = trunk[1].z, to = trunk[3].z, headAt = F.head](double x, double y, double z) {
    const double q = z - 0.4 * y;
    return 0.0075 * folds * (pow(furrow(x, y, q, 0.046, 3), 0.5) - 0.7) * smoothstep(from, to, z) * (z > headAt[1] + 0.02 && y > headAt[0] - 0.12 ? 0.25 : 1);
  }, 0.0075 * folds);
}
/** How much of a place is lip, 0 to 1. */
double lips(const Spot& p, const Traits& t) {
  const double hs = formOf(t).hs;
  const MouthForm m = mouthOf(t);
  const double dy = m.tip[1] - m.corner[1], dz = m.tip[2] - m.corner[2], l = hypot(dy, dz), y = p.y - m.corner[1], z = p.z - m.corner[2], f = (y * dy + z * dz) / l, u = clamp(f / (l * 1.6), 0, 1), n = abs((y * dz - z * dy) / l - m.sag * 4 * u * (1 - u));
  const double d = f < 0 ? hypot(f * 0.6, n) - *m.gap / 2 : n - *m.gap / 2 - f * tan((m.open * PI) / 360);
  return 1 - smoothstep(0.002 * hs, 0.0045 * hs, d);
}
/** How far round the neck a place is, as `Spot.round` has it on a trunk: 90 the nape, -90 the throat, however steeply the neck stands. */
double roundNeck(const Spot& p, const Form& F) {
  const YZ l[] = {{F.trunk[6].y(), F.trunk[6].z}, {F.neck[0].y, F.neck[0].z}, {F.neck[1].y, F.neck[1].z}, F.head};
  double best = 9, q = 0;
  for (int i = 0; i < 3; i++) {
    const double y = l[i][0], z = l[i][1], dy = l[i + 1][0] - y, dz = l[i + 1][1] - z, L = hypot(dy, dz), v = clamp(((p.y - y) * dy + (p.z - z) * dz) / (L * L), 0, 1), ey = p.y - y - dy * v, ez = p.z - z - dz * v, d = hypot(ey, ez, p.x);
    if (d < best) best = d, q = atan2((ey * dz - ez * dy) / L, abs(p.x));
  }
  return (q * 180) / PI;
}

// ---- its coat --------------------------------------------------------------------------------------------------------------------------------------
/** A black face, and on the back a harp: one bow over the shoulders, that comes down both flanks and runs out at the hips. */
void harp(Spot& p, const RGB& mark, const Form& F, double n, bool head) {
  const List<Node>& trunk = F.trunk;
  const auto Z = [&](int i, double u) { return lerp(trunk[i].z, trunk[i + 1].z, u); };
  const double R = 0.16, a = max(-20.0, p.round);
  const V2 line[] = {{Z(5, 0.45), 92}, {Z(5, 0.1), 62}, {Z(4, 0.2), 28}, {Z(3, 0.1), 10}, {Z(2, 0.2), 14}, {Z(1, 0.35), 40}};
  constexpr double wide[] = {0.03, 0.036, 0.05, 0.052, 0.04, 0.012};
  double d = 9;
  for (int i = 0; i < 5; i++) {
    const double z0 = line[i][0], a0 = line[i][1], K = (R * PI) / 180, dz = line[i + 1][0] - z0, da = (line[i + 1][1] - a0) * K, u = clamp(((p.z - z0) * dz + (a - a0) * K * da) / (dz * dz + da * da), 0, 1);
    d = min(d, hypot(p.z - z0 - dz * u, (a - a0) * K - da * u) - lerp(wide[i], wide[i + 1], u));
  }
  if (p.part == "trunk" || p.part == "neck") p.mix(mark, 1 - edge(d + 0.05 * n, 0, 0.008));
  if (head || p.part == "neck") p.mix(mark, edge(p.z - F.head[1] + 0.62 * min(0.0, p.y - F.head[0]) - 0.2 * max(0.0, p.y - F.head[0]) + 0.05 * n, 0.016 * F.hs, 0.01));
}
void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Form& F = formOf(t);
  const HeadAt& h = F.h;
  const List<Node>& trunk = F.trunk;
  const Str& pat = t.pattern;
  const double hs = F.hs, n = cloud(p.x, p.y, p.z, 0.08, t.seed) - 0.5, m = snout(t);
  const bool head = p.part == "head" || p.part == "muzzle" || p.part == "snout", body = p.part == "trunk" || p.part == "neck" || p.part == "arm" || p.part == "leg", fin = p.part == "flipper" || p.part == "tail";
  const double up = p.part == "neck" ? roundNeck(p, F) : p.round;
  p.set(c["coat"]);
  // darker on the back, pale under it, with an edge a brush has left
  const bool counter = pat == "counter";
  const double under = p.part == "leg" ? 0 : body || head ? (1 - edge(up + 70 * n, counter ? 2 : -24, counter ? 10 : 16)) * edge(p.z + 0.1 * n, trunk[1].z - 0.02, 0.03) : 0;
  if (pat != "white") p.mix(c["back"], 0.75 * edge(up + 80 * n, 38, 18) * (body || p.part == "head" ? 1 : 0));
  p.mix(c["belly"], under);
  if (fin) p.set(c["flipper"]);
  if (p.part == "arm") p.mix(c["flipper"], edge(p.s + 0.3 * n, 0.72, 0.1));
  if (pat == "spots" && !fin) {
    // dark spots with a pale ring round them, closer together on the back; small ones on the head
    const double s = head ? 0.03 : 0.052, w = s * 0.3;
    const Cell q = cells(p.x + (noise(p.x, p.y, p.z, w, 3) - 0.5) * w, p.y + (noise(p.x, p.y, p.z, w, 5) - 0.5) * w, p.z, s, t.seed, 0.8);
    const double r = (0.24 + 0.17 * q.id) * (under > 0.5 ? 0.6 : 1) * (p.round > 30 ? 1.12 : 1);
    if (!head || p.y > h(0, 0.012, 0)[1]) p.mix(c["ring"], 0.8 * (1 - edge(q.d, r * 1.62, 0.07))).mix(c["spot"], 1 - edge(q.d, r, 0.06));
  }
  if (pat == "blotches" && !fin) {
    // a cow's are dark on pale and a bull's pale on dark, but no two of them alike
    const double v = cloud(p.x, p.y, p.z, 0.055, t.seed + 2), u = cloud(p.x, p.y, p.z, 0.03, t.seed + 9);
    p.mix(c["spot"], edge(v, 0.6, 0.03) * (head ? 0.7 : 1)).mix(c["ring"], edge(u, 0.69, 0.02) * 0.8);
  }
  if (pat == "harp") harp(p, c["mark"], F, n, head);
  if (counter && !fin) {
    const Cell q = cells(p.x, p.y, p.z, 0.034, t.seed, 0.9);
    p.mix(under > 0.5 ? c["spot"] : c["ring"], (1 - edge(q.d, 0.16 + 0.12 * q.id, 0.06)) * edge(abs(p.round + 5), 4, 6) * (p.round < 24 ? 0.85 : 0));
  }
  if (pat == "hide") {
    // furrows, rubbed pale where it folds, and the knobs on the neck of a bull
    const double q = p.z - 0.4 * p.y, a = furrow(p.x, p.y, q, 0.046, 3), w = furrow(p.x, p.y, q, 0.021, 8);
    if (!fin) p.mix(c["dark"], 0.6 * (1 - edge(a, 0.1, 0.06)) + 0.25 * (1 - edge(w, 0.1, 0.06)) * edge(noise(p.x, p.y, p.z, 0.05, 2), 0.42, 0.1)).mix(c["belly"], 0.4 * edge(cloud(p.x, p.y, p.z, 0.07, t.seed + 4), 0.6, 0.05));
  }
  if (pat == "scars" && (p.part == "neck" || p.part == "trunk")) {
    // what the other bulls have written on his neck
    const double front = edge(p.z + 0.3 * n, trunk[5].z, 0.05);
    p.mix(c["mark"], front * 0.75 * edge(noise(p.x, p.y, p.z, 0.045, 5), 0.52, 0.12) * (p.round < 50 ? 1 : 0.4));
    const double l = noise(p.x * 2.2 + p.y * 1.4, p.y * 0.35, p.z * 0.35 + p.y * 0.8, 0.02, t.seed + 8);
    p.mix(c["ring"], front * (1 - edge(abs(l - 0.5), 0.035, 0.02)) * edge(noise(p.x, p.y, p.z, 0.06, 6), 0.5, 0.1) * 0.8);
  }
  if (pat == "mane" && (p.part == "neck" || p.part == "trunk" || p.part == "head")) p.mix(c["dark"], 0.7 * edge(p.z + 0.2 * p.y + 0.14 * n, trunk[5].z + 0.02, 0.05) * edge(up, -58, 20)).mix(c["ring"], 0.5 * edge(noise(p.x, p.y, p.z, 0.012, 4), 0.72, 0.05));
  if (head) {
    // the cushions the whiskers grow on, the lips, a tear under the eye
    const V3 q = h(0, -0.004, m - 0.008);
    const double d = hypot(p.x * 0.8, (p.y - q[1]) * 1.05, (p.z - q[2]) * 0.8) / hs;
    if (pat != "harp") p.mix(c["pad"], (1 - edge(d + 0.05 * n, 0.036, 0.008)) * (p.part == "snout" ? 0 : 0.9));
    constexpr double roots[] = {0.004, -0.004, -0.012, 0.0, -0.009};
    if (p.part != "snout" || p.y < q[1]) for (int i = 0; i < 5; i++) {
      const V3 e = h(0.021 + 0.0075 * (i % 3) + 0.003 * (i > 2 ? 1 : 0), roots[i], m - 0.002 - 0.0085 * i);
      p.mix(c["nose"], 0.55 * (1 - edge(hypot(abs(p.x) - e[0], p.y - e[1], (p.z - e[2]) * 0.8) / hs, 0.0026, 0.0014)));
    }
    if (p.part == "muzzle") p.mix(c["mouth"], p.on.empty() ? 0.85 * lips(p, t) : 0);
    if (p.part == "snout") p.mix(c["dark"], 0.45 * (1 - edge(abs(noise(p.x * 0.3, p.y, p.z, 0.02, 2) - 0.5), 0.06, 0.05)));
  }
  // lines between the toes, and the skin paler towards the end of the web
  if (fin) p.mix(c["dark"], 0.35 * edge(noise(p.x, p.y, p.z, 0.025, t.seed), 0.6, 0.06));
  if (p.on == "lid") p.set(pat == "harp" ? c["mark"] : c["coat"]).mix(c["dark"], pat == "white" ? 0.16 : 0.45);
  if (p.on == "earIn") p.set(c["mouth"]);
  if (p.on == "lock") p.tone(0.93 + 0.14 * noise(p.x, p.y, p.z, 0.012, 5));
}

// ---- eyes, whiskers, claws, tusks, fluff -----------------------------------------------------------------------------------------------------------
/** A place inside the trunk by its joints, 0 the hips, 4 the breast, 5 the root of the neck, 8 the head, and the way the body goes there. */
struct Along { Vec3 c, z; };
Along along(const Kit& k, double f) {
  constexpr const char* joints[] = {"Hips", "Rump", "Loin", "Body", "Chest", "Neck1", "Neck2", "Neck3", "Head"};
  const auto P = [&](double q) { const int i = int(clamp(floor(q), 0, 7)); return Vec3(v3(k.j(joints[i])).lerp(v3(k.j(joints[i + 1])), q - i)); };
  return {P(f), (P(min(8.0, f + 0.45)) - P(max(0.0, f - 0.45))).normalize()};
}
/** Rows of whiskers, stiff and bent down, thick as quills on a walrus; and two over each eye. */
void whiskers(Kit& k, bool walrus) {
  const Traits& t = k.traits;
  const HeadAt& h = formOf(t).h;
  const double hs = h.hs, m = snout(t), wl = t.body["whiskers"];
  const Skin head = k.on("Head");
  const int rows = walrus ? 4 : 3, each = walrus ? 8 : 5;
  k.sides([&](int g) {
    for (int r = 0; r < rows; r++) for (int i = 0; i < each; i++) {
      const double u = double(i) / (each - 1);
      const Onto from = k.flesh.onto(walrus ? h(g * (0.012 + 0.042 * u), 0.008 - 0.013 * r, m + 0.012 - 0.03 * u * u) : h(g * (0.02 + 0.017 * u), 0.004 - 0.0085 * r, m + 0.004 - 0.034 * u));
      const Vec3 d = Vec3(g * (walrus ? 0.35 + 0.7 * u : 0.9), walrus ? -0.75 - 0.1 * r : 0.08 - 0.2 * r, walrus ? 0.7 - 0.6 * u : 0.42 - 0.75 * u).normalize();
      const double l = (walrus ? 0.036 + 0.02 * u : 0.05 + 0.022 * sin((u + 0.2) * 2.4)) * hs * wl;
      const Vec3 a = from.p + from.n * -0.002, e = a + d * l + Vec3(0, -l * (walrus ? 0.18 : 0.22), 0);
      k.spike("whisker", {a, a + d * (l * 0.55), e}, (walrus ? 0.0024 : 0.0013) * hs, head, {.tip = 0.25, .cols = 4, .steps = 4});
    }
    if (!walrus) for (const V2& at : {V2{0.034, 0.064}, V2{0.042, 0.066}, V2{0.05, 0.063}}) {
      const Onto q = k.flesh.onto(h(g * at[0], at[1], 0.072));
      const Vec3 d = Vec3(g * 0.35, 0.9, 0.55).normalize();
      k.spike("whisker", {q.p, q.p + d * (0.02 * hs * wl), q.p + d * (0.034 * hs * wl) + Vec3(0, 0, -0.006 * hs)}, 0.0011 * hs, head, {.tip = 0.25, .cols = 4, .steps = 4});
    }
  });
}
/** A pup's first coat, a fur seal's cape. */
void fluff(Kit& k, double much) {
  const Form& F = formOf(k.traits);
  const double hs = F.hs, z0 = F.trunk[4].z;
  if (k.traits.pattern == "mane") return k.shag([&](const ShagAt& q) { return q.part == "neck" || (q.part == "trunk" && q.z > z0 + 0.05) ? (q.n.y < -0.5 ? 0 : 0.85) : 0; }, {.len = 0.05 * much, .wide = 0.012, .thick = 0.35, .droop = 0.1, .points = 4, .belly = 0.4, .gap = 0.021, .rise = 0.12});
  k.shag([&](const ShagAt& q) { return q.part == "trunk" || q.part == "neck" ? (q.n.y < -0.72 ? 0 : 0.9) : 0; }, {.len = 0.04 * much, .wide = 0.0125, .thick = 0.4, .droop = 0.12, .points = 4, .belly = 0.4, .gap = 0.026, .rise = 0.22});
  k.shag([&](const ShagAt& q) { return q.part == "head" && q.z < F.head[1] + 0.045 * hs ? 0.9 : 0; }, {.len = 0.026 * hs * much, .wide = 0.0085 * hs, .thick = 0.4, .points = 4, .belly = 0.4, .gap = 0.019 * hs, .rise = 0.2, .seed = 3});
}
void parts(Kit& k) {
  const Traits& t = k.traits;
  const Form& F = formOf(t);
  const HeadAt& h = F.h;
  const LimbJoints& fore = F.fore;
  const auto& b = t.body;
  const Str& build = t.options["build"];
  const bool walrus = build == "walrus";
  const double hs = F.hs, m = snout(t);
  const Skin head = k.on("Head");
  k.eye({.at = h(EYE(t)), .r = 0.0205 * hs * eyeSize(t), .dir = walrus ? V3{0.8, 0.12, 0.8} : V3{0.62, 0.16, 1}, .iris = 0.98, .pupil = 0.72, .lid = walrus ? 24.0 : 6.0, .slant = 12, .rim = 0.2, .glint = 0.3});
  // the nose: a dark heart between the cushions; its slits shut by themselves under water
  const V3 n = nostril(t);
  const bool big = b["nose"] > 0.05;
  const Str nb = big ? "Snout3" : "Head";
  if (!big) k.bead("nose", h(0, 0.012, m + 0.0065), {0.0165 * hs, 0.0125 * hs, 0.0125 * hs}, k.on(nb), {.rows = 8, .cols = 14, .warp = [](Vec3& p) { if (p.y < 0) p.x *= 1 - 0.55 * p.y * p.y; p.z *= 1 - 0.2 * p.y; }});
  k.sides([&](int g, const Str& side) { k.bead("nostril", {n[0] * g, n[1], n[2]}, {0.0032 * hs, 0.0072 * hs, 0.0034 * hs}, k.on(side + "Nostril"), {.rows = 5, .cols = 8, .turn = big ? Pt(70, 0, 20 * g) : Pt(-20, 0, -34 * g)}); });
  whiskers(k, walrus);
  if (b["tusks"] > 0.02) k.sides([&](int g) {
    const double l = 0.17 * b["tusks"];
    const V3 a = h(g * 0.0265, -0.02, m - 0.012);
    k.spike("tusk", {a, {a[0] + g * 0.004 * hs, a[1] - 0.45 * l * hs, a[2] + 0.004 * hs}, {a[0] - g * 0.004 * hs, a[1] - l * hs, a[2] - 0.022 * hs}}, 0.0165 * hs * (0.7 + 0.3 * b["tusks"]), head, {.tip = 0.2, .cols = 10, .flat = 1, .steps = 9});
  });
  // teeth, for a leopard seal's grin and a sea lion's bark
  if (!walrus) {
    const double size = b["muzzle"] > 1.6 ? 1.45 : 1, w = 0.024 * (1 + 0.1 * (b["muzzle"] - 1));
    k.teeth({h(w * 0.55, -0.0175, m - 0.012), h(w * 0.95, -0.0165, m - 0.035), h(w * 1.25, -0.0155, m - 0.06)}, 6, [&](double f) { return hs * size * (f > 0.1 && f < 0.3 ? 0.0125 : 0.0055); }, {0, -1, 0}, "Head");
    k.teeth({h(w * 0.45, -0.034, m - 0.018), h(w * 0.85, -0.033, m - 0.04), h(w * 1.1, -0.031, m - 0.062)}, 6, [&](double f) { return hs * size * (f > 0.1 && f < 0.3 ? 0.0115 : 0.005); }, {0, 1, 0}, "Jaw");
  }
  k.cord("tongue", {h(0, -0.029, 0.055), h(0, -0.029, m - 0.05), h(0, -0.032, m - 0.022)}, Girth(0.006 * hs, 0.018 * hs), k.chain({"Jaw", "Tongue"}));
  if (build == "sealion") k.ear({.line = {h(0.074, 0.03, 0.01), h(0.092, 0.024, -0.008), h(0.098, 0.008, -0.026)}, .face = {0.4, -0.5, 0.75}, .wide = 0.0095 * hs, .cup = 0.75, .thick = 0.004});
  // claws: a true seal has five good ones on each hand; a sea lion three little nails on its feet
  if (!F.walks) {
    const Vec3 dir = v3(fore.end) - v3(fore.palm);
    const double L = dir.length(), a = atan2(dir.z, dir.x);
    k.sides([&](int g, const Str& side) {
      for (const V2& e : FINGERS) {
        const double c = a + (e[0] * PI) / 180;
        const Vec3 d(cos(c) * g, 0, sin(c)), p = Vec3(fore.palm[0] * g, fore.end[1] + 0.008, fore.palm[2]) + d * (L * e[1] - 0.004);
        k.spike("claw", {p, p + d * 0.014 + Vec3(0, 0.002, 0), p + d * 0.027 + Vec3(0, -0.01, 0)}, 0.0055, k.on(side + "Tips"), {.cols = 6, .steps = 4});
      }
    });
  }
  if (b["fluff"] > 0.05) fluff(k, b["fluff"]);
  if (const auto top = k.flesh.hit(h(0, 0.02, 0.02), {0, 1, 0})) k.anchor("hat", {.bone = "Head", .at = *top, .up = {0, 1, -0.05}, .r = 0.074 * hs});
  k.anchor("mouth", {.bone = "Head", .at = h(0, -0.022, m - 0.016), .r = 0.024 * hs});
  const Along g = along(k, 3.3);
  k.anchor("girth", {.bone = "Body", .at = g.c, .up = {0, g.z.z, -g.z.y}, .ahead = g.z, .r = k.flesh.hit(g.c, {1, 0, 0}, 2, true).value_or(g.c).x});
  k.anchor("nose", {.bone = nb, .at = {0, n[1], n[2] + 0.003}, .up = {0, 0.35, 1}, .ahead = {0, 0, 1}, .r = 0.02 * hs});
  const Vec3 a = v3(F.neck[0].mid()), z = v3(F.neck[1].mid()), na = (z - a).normalize().lerp(Vec3(0, 0.35, 1).normalize(), 0.35).normalize();
  const List<RingPoint> ring = k.ring(a.clone().lerp(z, 0.55), na, 16);
  Vec3 nc;
  for (const RingPoint& q : ring) nc.add(q.p);
  nc.multiplyScalar(1 / 16.0).setX(0);
  double r = 0;
  for (const RingPoint& q : ring) r += q.p.distanceTo(nc);
  k.anchor("neck", {.bone = "Neck3", .at = nc, .up = {0, na.z, -na.y}, .ahead = na, .r = r / 16});
}

// ---- how it moves -----------------------------------------------------------------------------------------------------------------------------------
using A = ClipContext;
bool walks(const A& a) { return a.options["build"] != "seal"; }
bool tusked(const A& a) { return a.options["build"] == "walrus"; }
bool flies(const A& a) { return a.options["build"] == "sealion"; }
/** How big a move is for its weight: a walrus and a fat bull do everything a little less. */
double light(const A& a) { return tusked(a) ? 0.62 : clamp(1.25 - 0.45 * max(0.0, a.body["bulk"] - 0.7), 0.75, 1); }
struct Side { const char* c; const char* bone; int g; };
constexpr Side SIDES[] = {{"L", "Left", 1}, {"R", "Right", -1}};
/** The nostrils open, 0 to 1. */
void nose(APose& p, double open) { for (const Side& s : SIDES) p.scales.set(Str(s.bone) + "Nostril", {lerp(0.3, 1.15, open), 1, 1}); }
/** On land it lies with whatever is lowest. The nostrils open and shut with the breath. */
void ashore(APose& p, const A& a, double at = 0, double much = 1) {
  p.lie = 1;
  p.sink = 0.012 * unit(a);
  breath(p, at, much);
  nose(p, 0.35 + 0.65 * smoothstep(-0.2, 0.9, sin(at * TAU + 0.6)));
}
/** The trunk of an old bull blown up, `k` of the way, and swung. */
void trumpet(APose& p, double k, double up = 0) {
  if (!p.skel.has("Snout1")) return;
  const double s = 1 + 0.2 * k;
  p.scales.set("Snout1", {s, s, s});
  p.turn("Snout1", -14 * k - up).turn("Snout2", -10 * k - up).turn("Snout3", 8 * k - up);
}
/** The breast lifted off the ground and the neck straight up, `k` of the way. */
void rise(APose& p, const A& a, double k) {
  if (tusked(a)) line(p, {.body = 30, .chest = 36, .neck = {58, 64, 66}}, k);
  else if (walks(a)) line(p, {.body = 42, .chest = 54, .neck = {80, 86, 82}}, k);
  else {
    line(p, {.body = 13, .chest = 40, .neck = {60, 72, 72}, .loin = 0, .rump = -1, .hips = 6}, k);
    put(p, a, "F", {.out = -0.01, .ahead = -0.012}, k);
  }
}
Slope lerp3(const V3& x, const V3& y, double k) { return {lerp(x[0], y[0], k), lerp(x[1], y[1], k), lerp(x[2], y[2], k)}; }
/** Flat on its belly, `k` of the way, the chin on the ground. */
void flat(APose& p, const A& a, double k, double chin = 1) {
  if (walks(a)) {
    line(p, {.body = 5, .chest = 6, .neck = lerp3({26, 40, 34}, {-8, -26, -26}, chin), .loin = -4, .rump = -2, .hips = -2}, k);
    put(p, a, "F", {.out = 0.14, .ahead = -0.02, .toe = 34}, k);
  } else {
    line(p, {.body = 0, .chest = 1, .neck = lerp3({26, 40, 40}, {-10, -36, -34}, chin), .loin = 1, .rump = 0, .hips = -4}, k);
    put(p, a, "F", {.out = 0.02, .ahead = 0.005, .toe = 8}, k);
  }
}
/** Both ends in the air, `k` of the way: how a seal keeps its feet dry. */
void banana(APose& p, const A& a, double k, double more = 0) {
  line(p, {.body = 3, .chest = 20 + 4 * more, .neck = {40 + 6 * more, 54 + 6 * more, 58 + 6 * more}, .loin = 5, .rump = 20 + 4 * more, .hips = 38 + 8 * more}, k);
  put(p, a, "F", {.out = walks(a) ? 0.13 : 0.02, .toe = walks(a) ? 30.0 : 10.0}, k);
}
/** The hind feet: `up` degrees over the way the body goes, spread and turned; both, or one. In the water they are held sole to sole, a fan that stands. */
struct Fan { double up = 0, left = 0, open = 12, soles = 1; };
void fan(APose& p, double k, const Fan& o, std::string_view side = "") {
  if (side.empty()) return fan(p, k, o, "L"), fan(p, k, o, "R");
  const int g = side == "L" ? 1 : -1;
  const double u = (o.up * PI) / 180, y = (o.open * PI) / 180 + (g * o.left * PI) / 180, s = o.soles;
  const V3 d{sin(y) * cos(u), sin(u), -cos(y) * cos(u)};
  aim(p, "H", side, {.arm = {d[0] * 0.5 + 0.15, d[1], d[2]}, .blade = d, .face = {s, 1.02 - s, 0.25 * (1 - s)}, .flat = true}, k);
}
/** In the water, which is y = 0: all of it straight, its middle `y` (its own units) over the surface, `up` degrees nose up; the hands laid on its sides. */
void afloat(APose& p, const A& a, double y, double up, const Slope& neck) {
  p.through = true;
  Slope to = neck;
  for (double& v : to.at) v += up;
  line(p, {.body = up, .chest = up + 1, .neck = to, .loin = -up, .rump = -up, .hips = -up});
  p.y += (y - p.skel.at[0].y) / a.L;
  nose(p, 0);
}
/** The hands laid on its sides. */
const Aim& TUCKED() { static const Aim laid{.arm = {0.5, -0.62, -0.6}, .blade = {0.22, -0.3, -1}, .face = {1, 0.45, 0}, .flat = true}; return laid; }
void tucked(APose& p, double k = 1) { aim(p, "F", "", TUCKED(), k); }
/** A hand on its way from its side to somewhere: what it is rolled over is not to be stabbed into the ground. */
Aim drawn(Aim o, double k) {
  const Aim& from = TUCKED();
  o.arm = mix3(from.arm.v(), o.arm.v(), k), o.blade = mix3(from.blade.v(), o.blade.v(), k), o.face = mix3(from.face.v(), o.face.v(), k);
  return o;
}
/** A stroke that runs down the hind part from side to side and ends in the fan: how a true seal swims. */
void scull(APose& p, double at, double much = 1) {
  const auto s = [&](double d) { return much * wave(at - d); };
  p.turn("Chest", 0, 3 * s(0.45)).turn("Loin", 0, -5 * s(0.1)).turn("Rump", 0, -10 * s(0.2)).turn("Hips", 0, -15 * s(0.3));
  p.neck({.left = 5 * s(0.5)});
  // (the foot that pushes is spread, the other shut and laid behind it)
  for (const Side& e : SIDES) {
    fan(p, 1, {.left = 30 * s(0.42), .open = 7 + 7 * max(0.0, e.g * s(0.36))}, e.c);
    p.turn(Str(e.bone) + "Toes", 0, -24 * s(0.52));
  }
}
/** One beat of the long arms at `v`: up and ahead edge on, down and back with the palm: how a sea lion flies. */
void row(APose& p, double v, double much = 1) {
  const double down = 0.5 - 0.5 * cos(TAU * v), lag = wave(v), y = lerp(0.42, -0.95, lerp(0.5, down, much)), z = lerp(0.25, -0.75, lerp(0.5, down, much)) - 0.12 * lag;
  aim(p, "F", "", {.arm = {1, y, z}, .blade = {1, y + 0.32 * lag * much, z - 0.4}, .face = {0.55 * down, 1, -0.5 + 0.9 * lag * much}, .curl = -16 * lag * much, .flat = true}, 1);
}
/** Swimming as its build does, `at` rounds of its stroke. */
void stroke(APose& p, const A& a, double at, double much = 1) {
  if (flies(a)) {
    row(p, at, much);
    fan(p, 1, {.up = 6 * wave(at - 0.4), .open = 9, .soles = 0.25});
    ripple(p, [&](double x) { return 4 * much * wave(at + 0.1 + 0.35 * x); });
  } else {
    tucked(p);
    scull(p, at, much);
  }
}
/** Haul after haul on its belly: a wave that begins at the tail, lifts all of it along its length and throws the breast ahead, where the hands catch it. */
void haul(APose& p, const A& a, double u, double much) {
  const double k = much * light(a);
  line(p, {.chest = 12, .neck = {38, 50, 50}, .hips = 4}, 0.8);
  ripple(p, [&](double x) { return 11 * k * wave(u + 0.34 - 0.62 * x) * (0.75 + 0.45 * x); });
  p.z += 0.035 * k * wave(u - 0.3) * unit(a);
  p.neck({.up = 9 * k * wave(u - 0.42)});
  curl(p, "H", "L", 14 * k * wave(u + 0.2));
  curl(p, "H", "R", 14 * k * wave(u + 0.2 + 0.06));
  aim(p, "H", "", {.blade = {0.42, 0.62, -0.8}, .face = {-0.5, 1, 0.5}}, 0.5 + 0.35 * wave(u + 0.25));
}
/** The walk of a sea lion: hand after hand, the head swinging out over the one that carries, the hips following in short hops. */
void swagger(APose& p, const A& a, double u, double much) {
  const double k = much * light(a), s = wave(u - 0.02), c = cos(TAU * u);
  p.lie = 0;
  p.y += (0.012 + 0.008 * wave(u * 2 + 0.1)) * unit(a);
  p.x += 0.022 * k * s * unit(a);
  p.roll -= 5 * k * s;
  p.turn("Body", 0, 6 * k * c).turn("Chest", 0, -5 * k * c);
  p.turn("Loin", 0, 5 * k * c).turn("Rump", 0, 7 * k * wave(u + 0.16)).turn("Hips", 0, 8 * k * wave(u + 0.08));
  line(p, {.neck = {66, 72, 72}}, 0.7);
  p.neck({.up = 4 * wave(u * 2), .left = 17 * k * wave(u + 0.02)});
}
const Named<double>& STEPS() { static const Named<double> all{{"FL", 0.02}, {"FR", 0.52}, {"HL", 0.36}, {"HR", 0.86}}; return all; }
const Named<double>& HANDS() { static const Named<double> all{{"FL", 0}, {"FR", 0.05}, {"HL", 0.5}, {"HR", 0.55}}; return all; }
/** (Its gaits say that nothing of it bobs or nods, and in a hurry that it neither rears nor rounds its back.) */
Gait gait(const A& a, const Str& name) {
  Gait g = a.gaits[name];
  g.bob = {}, g.nod = {};
  if (name == "gallop") g.pitch = {}, g.arch = {};
  g.beats = walks(a) && name != "gallop" ? STEPS() : HANDS();
  g.lift = walks(a) ? Two(0.3, 0.12) : Two(0.24, 0.2);
  return g;
}
Gait stepping(const A& a, const Str& name) { Gait g = gait(a, name); g.beats = STEPS(); return g; }

/** How high its brow is over the root, by the pose alone: to bring it out of the water whatever its size. */
double reachUp(const APose& p) { return placed(p, "Neck3").y; }
/** What `aim` and `fan` have turned, given back to the ground, `k` of the way. */
void unwind(APose& p, double k) {
  for (const Side& s : SIDES) for (const char* b : {"Fin", "Palm", "Tips", "Stern", "Sole", "Toes"}) if (Quat* q = p.turns.get(Str(s.bone) + b)) q->slerp(Quat(), k);
}
/** Round on the spot: a seal on its belly, a sea lion hand over hand. */
void pivot(APose& p, const A& a, double u, int way) {
  ashore(p, a, u, 0);
  if (walks(a)) p.lie = 0, p.y += 0.02 * unit(a);
  else ripple(p, [&](double x) { return 4 * wave(u * 2 - 0.4 * x); });
  stride(p, stepping(a, "walk"), u, {.much = 0.6, .turn = double(way)});
  p.spine({.left = 22.0 * way});
  p.neck({.left = 24 * way + 4 * wave(u)});
  gaze(p, {.up = 3 * wave(u * 2), .left = 44.0 * way, .tilt = -5.0 * way}, 0.9);
}
/** The muzzle down to what lies before it, `k` of the way. */
void stoop(APose& p, const A& a, double k) {
  if (!walks(a)) return line(p, {.body = 2, .chest = 4, .neck = {12, -20, -30}}, k);
  if (tusked(a)) line(p, {.body = 14, .chest = 6, .neck = {2, -22, -34}, .hips = 0}, k);
  else line(p, {.body = 17, .chest = 6, .neck = {-14, -48, -56}}, k);
  put(p, a, "F", {.out = 0.07, .ahead = 0.03, .toe = 10}, k);
}
/** The breast held up with no hands, `k` of the way: on its belly and the strength of its back; a sea lion sits on its hips. */
void propped(APose& p, const A& a, double k) {
  if (tusked(a)) line(p, {.body = 40, .chest = 48, .neck = {62, 62, 62}, .loin = -22, .rump = 6, .hips = 14}, k);
  else if (walks(a)) line(p, {.body = 52, .chest = 62, .neck = {80, 80, 78}, .loin = -30, .rump = 4, .hips = 16}, k);
  else line(p, {.body = 17, .chest = 44, .neck = {62, 70, 70}, .loin = 4, .rump = 12, .hips = 26}, k);
}
/** The hands before the breast, together at 0 and apart at 1. */
Aim clapping(const A& a, double open) {
  if (walks(a)) return {.arm = {lerp(0.16, 0.85, open), -0.42, 0.9}, .blade = {lerp(-0.72, 0.4, open), -0.12, 0.8}, .face = {lerp(0.95, 0.75, open), 0.5, 0.5}};
  return {.arm = {lerp(0.75, 1, open), -0.45, 0.35}, .blade = {lerp(-0.8, 0.45, open), -0.55, 0.75}, .face = {lerp(0.7, 0.8, open), 0.6, 0.6}};
}
/** What it rolls over is thick: the shoulder, and the hand that is laid on it. */
void onShoulder(APose& p, const A& a, double k) {
  const double FL = a.body["flippers"];
  p.sink -= (walks(a) ? 0.11 : 0.055 * FL - 0.012 + 0.16 * max(0.0, FL - 1.1)) * pow(max(0.0, sin(PI * k)), 0.55) * unit(a);
}
/** Rolled on to its right side and gone limp, `k` of the way. */
void gone(APose& p, const A& a, double k) {
  const double c = clamp(k, 0, 1);
  line(p, {.body = 0, .chest = 1, .neck = {4, 2, 0}, .loin = 0, .rump = 0, .hips = -2}, c);
  over(p, 96 * k);
  p.spine({.left = -7 * c});
  p.neck({.left = -11 * c});
  p.head({.tilt = 4 * c});
  aim(p, "F", "L", {.arm = {0.55, -0.8, -0.25}, .blade = {-0.25, -0.85, -0.5}, .face = {0.9, -0.3, 0}, .flat = true}, clamp(4 * c, 0, 1));
  aim(p, "F", "R", drawn({.arm = {0.08, -0.8, 0.5}, .blade = {0.12, -0.75, 0.7}, .face = {0.9, 0.2, 0}, .flat = true}, smoothstep(0.4, 1, c)), clamp(9 * c, 0, 1));
  fan(p, clamp(6 * c, 0, 1), {.up = 0, .open = 7, .soles = 0.8});
  onShoulder(p, a, c);
  if (walks(a)) p.sink -= 0.028 * c * unit(a);
  trumpet(p, -0.4 * c);
}

/** The bark of a sea lion, the drum of a bull, the moan of the rest: how far the mouth is open at `t`, and how it is thrown. */
void calls(APose& p, double t, double, const A& a) {
  ashore(p, a, t * 0.5, 0.5);
  const double k = hold(t, 0, 0.3, 1.9, 2.35);
  if (flies(a)) {
    // five barks, each thrown from the breast up
    double b = 0;
    for (double x : {0.22, 0.62, 1.0, 1.36, 1.72}) b += hold(t, x - 0.1, x, x + 0.06, x + 0.22);
    rise(p, a, 0.9 * k);
    p.neck({.up = 8 * b});
    p.spine({.arch = -4 * b});
    put(p, a, "FL", {.up = 0.02, .toe = 6}, b * k);
    gaze(p, {.up = 14 * k + 17 * b, .left = 5 * wave(t * 0.6) * k}, k);
    p.jaw(30 * b);
    p.blink(0.6 * b);
  } else if (a.body["nose"] > 0.05) {
    // the nose blown up and laid in the mouth, the head back, and a drum that is heard a mile away
    const double b = 0.5 + 0.5 * wave(t * 5), roar = hold(t, 0.6, 0.8, 1.7, 2);
    rise(p, a, 1.25 * k);
    trumpet(p, 1.5 * k + 0.35 * roar * b, -8 * roar);
    gaze(p, {.up = 34 * roar + 10 * k + 3 * roar * b, .tilt = 4 * roar * wave(t * 1.2)}, k);
    p.jaw(34 * roar - 7 * roar * b);
    p.blink(0.5 * roar);
  } else {
    const double roar = hold(t, 0.45, 0.8, 1.45, 1.9);
    const bool w = tusked(a);
    rise(p, a, 0.7 * k);
    p.neck({.up = 8 * roar});
    gaze(p, {.up = 10 * k + (w ? 16 : 30) * roar + 2 * roar * wave(t * 7), .left = 7 * roar * wave(t * 0.7)}, k);
    p.jaw((w ? 20 : 27) * roar + 3 * roar * wave(t * 7));
    p.blink(0.75 * roar);
  }
}
/** On its back, like a drummer: left, right, left-right. */
void slaps(APose& p, double t, double u, const A& a) {
  ashore(p, a, u * 2, 0.8);
  flat(p, a, 1, 0.3);
  over(p, 180);
  p.spine({.arch = -9});
  double L = 0, R = 0, jig = 0;
  for (double x : {0.3, 1.1, 1.9}) L += hold(t, x - 0.22, x - 0.04, x - 0.03, x + 0.03);
  for (double x : {0.7, 1.5, 2.1}) R += hold(t, x - 0.2, x - 0.04, x - 0.03, x + 0.03);
  for (double x : {0.33, 0.73, 1.13, 1.53, 1.93, 2.13}) jig += ring(t - x, 5, 0.35);
  for (const Side& s : SIDES) {
    const double v = s.g > 0 ? L : R;
    aim(p, "F", s.c, {.arm = {0.75, lerp(-0.75, -0.3, v), -0.45}, .blade = {lerp(-0.55, 0.65, v), lerp(-0.42, -1, v), -0.7}, .face = {lerp(0.6, 0.9, v), lerp(-0.8, -0.3, v), 0}, .curl = -14 * v, .flat = true});
  }
  ripple(p, [&](double x) { return 1.6 * jig * (x > 0.5 ? 1 : -1); });
  p.neck({.up = 7, .left = 6 * wave(u)});
  p.head({.up = 16, .tilt = 5 * wave(u * 2)});
  fan(p, 1, {.up = -14 + 6 * wave(u * 2), .open = 18 + 8 * wave(u * 2 + 0.2), .soles = 0.4});
  p.jaw(8);
  p.blink(max(0.3, blinks(t, 0.72, 1.92)));
}
/** Up against each other; the head goes back, and all the weight comes down with it, once from this side and once from that. */
void duels(APose& p, double t, double u, const A& a) {
  ashore(p, a, u * 3, 0.4);
  const auto hit = [&](double x) { return hold(t, x - 0.55, x - 0.12, x - 0.1, x + 0.02); };
  const auto blow = [&](double x) { return hold(t, x - 0.1, x + 0.03, x + 0.12, x + 0.55); };
  const double w = hit(1.1) + hit(2.6), b = blow(1.1) + blow(2.6), s = hold(t, 0.4, 0.9, 1.2, 1.6) - hold(t, 1.9, 2.4, 2.7, 3.1);
  const bool tusk = tusked(a);
  rise(p, a, 0.95 + 0.2 * w - 0.35 * b);
  p.up += 4 * w - 5 * b;
  p.z += (0.05 * b - 0.02 * w) * unit(a);
  p.spine({.left = 9 * s});
  p.neck({.up = 10 * w - 34 * b, .left = 20 * s});
  ripple(p, [&](double x) { return 4 * (ring(t - 1.14, 3, 0.7) * (t > 1.12 ? 1 : 0) + ring(t - 2.64, 3, 0.6) * (t > 2.62 ? 1 : 0)) * (x - 0.5); });
  trumpet(p, 1.1);
  gaze(p, {.up = (tusk ? 44 : 30) * w - (tusk ? 26 : 14) * b + 8, .left = 24 * s - 12 * b * sign(s), .tilt = 12 * s});
  p.jaw((tusk ? 8 : 22) * w + 12 * b);
  fan(p, 0.7, {.up = 14, .open = 24, .soles = 0.4});
  p.ears({.back = 30});
  p.blink(0.25 + 0.6 * b);
}
/** Over on to its back, a good scratch, and back the way it came. */
void rollsOver(APose& p, double t, double, const A& a) {
  ashore(p, a, t * 0.6, 0.6);
  const double q = keys(t, {{0, 0}, {0.25, -0.05}, {1.15, 1.04}, {1.45, 1}, {3.6, 1}, {4.4, -0.03}, {4.8, 0}}), k = clamp(q, 0, 1), i = hold(t, 1.4, 1.7, 3.2, 3.6), s = i * wave(t * 1.6);
  flat(p, a, clamp(k * 3, 0, 1), 0.3);
  over(p, 180 * q);
  p.x += 0.05 * sin(PI * k) * unit(a);
  p.spine({.arch = -10 * k, .left = 20 * s});
  p.turn("Hips", 0, -16 * i * wave(t * 1.6 - 0.15));
  p.neck({.up = -4 * k, .left = 16 * i * wave(t * 1.6 + 0.12)});
  for (const Side& e : SIDES) aim(p, "F", e.c, drawn({.arm = {1, -0.35 + 0.25 * e.g * s, -0.35}, .blade = {0.8, -0.9 + 0.4 * e.g * s, -0.2}, .face = {0.4, 0.8, 0}, .flat = true}, smoothstep(0.35, 0.9, k)), clamp(k * 5, 0, 1));
  fan(p, clamp(k * 6, 0, 1), {.up = -16 + 10 * s, .open = 20 * smoothstep(0.5, 0.95, k) + 4 + 8 * s, .soles = 0.8 - 0.4 * smoothstep(0.5, 0.95, k)});
  onShoulder(p, a, k);
  p.head({.up = 10 * k, .tilt = 7 * s});
  p.jaw(12 * i);
  p.blink(max(0.85 * i, blinks(t, 0.5, 4.4)));
}

/** Upright like a bottle, the head out and nothing else. */
void bottles(APose& p, double t, double u, const A& a) {
  const double l = keys(t, {{0, 0}, {0.9, 34}, {2.3, 30}, {3.3, -28}, {4.7, -34}, {5.7, 0}, {6, 0}}), up = 74 + 3 * wave(u);
  p.through = true;
  line(p, {.body = up, .chest = up + 2, .neck = {up - 2, up - 14, up - 34}, .loin = -up, .rump = 8 - up, .hips = 16 - up});
  p.y += (0.055 + 0.014 * wave(u * 2) - reachUp(p)) * unit(a) - p.skel.at[0].y * unit(a);
  p.left += l * 0.3;
  p.neck({.left = l * 0.35});
  tucked(p);
  for (const Side& s : SIDES) aim(p, "F", s.c, {.arm = {1, -0.5, 0.2 * wave(u * 3)}, .blade = {1, -0.4 + 0.2 * wave(u * 3 + 0.2), -0.3 + 0.3 * s.g * wave(u * 3)}, .face = {0.3, 1, 0}, .flat = true}, 0.6);
  fan(p, 1, {.left = 12 * wave(u * 3), .open = 10 + 6 * wave(u * 3 + 0.3)});
  nose(p, 0.1 + 0.9 * hold(t, 1, 1.2, 1.9, 2.3) + 0.9 * hold(t, 4, 4.2, 4.9, 5.3));
  gaze(p, {.up = 6 + 4 * wave(u * 2 + 0.1), .left = l, .tilt = 4 * wave(u)});
  p.blink(blinks(t, 0.8, 2.6, 4.2, 5.4));
}
/** A breath, the nostrils shut, the nose goes down and all of it follows the nose, the feet last. */
void dives(APose& p, double t, double, const A& a) {
  const double k = ramp(t, 0.35, 1.25), up = lerp(74, -62, k), rest = restLine(p.skel).body;
  const auto b = [&](double d) { return lerp(74, -62, ramp(t, 0.35 + d, 1.25 + d)); };
  p.through = true;
  p.up += up - rest;
  line(p, {.body = rest, .chest = b(-0.08) + 2 - up + rest, .neck = {b(-0.12) - up + rest, b(-0.2) - 10 * (1 - k) - up + rest, b(-0.28) - 26 * (1 - k) - up + rest}, .loin = -b(0.12) + up - rest, .rump = -b(0.22) + up - rest, .hips = -b(0.32) + up - rest});
  p.y += keys(t, {{0, 0.055 - 0.4}, {0.35, 0.09 - 0.4}, {0.9, -0.24}, {2.2, -1.2}}) * unit(a) - p.skel.at[0].y * unit(a);
  p.z += 0.14 * k * unit(a);
  stroke(p, a, t * 1.1, 0.3 + 0.9 * k);
  nose(p, 1 - ramp(t, 0.2, 0.35));
  p.neck({.up = 5 * hold(t, 0.05, 0.25, 0.3, 0.5)});
  p.blink(hold(t, 0.55, 0.7, 0.9, 1.1));
}
/** Up out of the deep, too far, a snort, and it settles. */
void surfaces(APose& p, double t, double, const A& a) {
  const double y = keys(t, {{0, -1.15}, {1.1, -0.4}, {1.42, -0.22}, {1.9, -0.44}, {2.35, -0.36}, {2.9, -0.35}}), snort = hold(t, 1.32, 1.42, 1.7, 1.95), k = ramp(t, 0.8, 1.45), up = 80 - 6 * k;
  p.through = true;
  line(p, {.body = up, .chest = up + 2, .neck = {lerp(80, up - 2, k), lerp(80, up - 14, k), lerp(80, up - 34, k)}, .loin = -up, .rump = 8 * k - up, .hips = 16 * k - up});
  p.y += y * unit(a) - p.skel.at[0].y * unit(a);
  stroke(p, a, t * 1.1, 0.9 * (1 - k) + 0.25);
  nose(p, 1.3 * hold(t, 1.2, 1.3, 2.9, 3));
  gaze(p, {.up = lerp(74, 8, k) + 12 * snort, .tilt = 9 * hold(t, 1.9, 1.98, 2.2, 2.35) * wave(t * 5)}, 1);
  p.jaw(13 * snort);
  p.blink(max(hold(t, 1.28, 1.36, 1.7, 1.9), blinks(t, 2.5)));
}
void porpoises(APose& p, double, double u, const A& a) {
  const double s = wave(u), c = cos(TAU * u), below = smoothstep(0.2, -0.4, s);
  p.through = true;
  const auto at = [&](double d) { return 38 * cos(TAU * (u + d)); };
  line(p, {.body = at(0), .chest = at(0.03), .neck = {at(0.05), at(0.07), at(0.08)}, .loin = -at(-0.03), .rump = -at(-0.06), .hips = -at(-0.1)});
  p.y += (0.2 * s + 0.02) * unit(a) - p.skel.at[0].y * unit(a);
  nose(p, s > 0.3 ? 1 : 0);
  if (below > 0.02) stroke(p, a, u * 3, 0.9 * below);
  else {
    tucked(p);
    fan(p, 1, {.up = -8 * c, .open = 8});
  }
  p.head({.up = 4 * c});
  p.jaw(5 * hold(u, 0.08, 0.16, 0.3, 0.42));
}
/** y = 0 is the edge: a look over it, down once for the run, out it shoots on its belly, slides and stops. */
void haulsOut(APose& p, double s, double, const A& a) {
  const double t = s * 0.9;
  const double y = keys(t, {{0, -0.41}, {0.35, -0.38}, {0.72, -0.45}, {1.68, 0.0}, {1.86, 0.04}, {2.05, 0}}), z = keys(t, {{0, -0.46}, {0.7, -0.5}, {2.1, -0.14}, {2.9, 0}}), up = keys(t, {{0, 66}, {0.85, 60}, {1.5, 38}, {1.95, -5}, {2.2, 2}, {2.4, 0}}), on = ramp(t, 1.8, 2.1), k = 1 - ramp(t, 2.5, 3.4);
  p.through = t < 1.9;
  p.lie = on;
  p.sink = 0.012 * unit(a);
  line(p, {.body = 0, .chest = 2, .neck = {12 + 40 * (1 - ramp(t, 0.4, 1.1)) * -0.4, 16, 16}, .loin = 0, .rump = -2, .hips = -2}, k);
  p.up += up;
  p.y += y * unit(a) - p.skel.at[0].y * (1 - on) * unit(a) + 0.14 * unit(a) * ramp(t, 1.0, 1.7) * (1 - on);
  p.z += z * unit(a);
  ripple(p, [&](double x) { return 7 * ring(t - 2.0 - 0.12 * (1 - x), 2.4, 0.9) * (t > 2.0 + 0.12 * (1 - x) ? 1 : 0) * light(a); });
  stroke(p, a, t * 2, 0.8 * (1 - on));
  if (on > 0) {
    for (auto& [id, g] : p.legs) g.free *= 1 - ramp(t, 2.5, 3.1);
    unwind(p, ramp(t, 2.5, 3.1));
  }
  gaze(p, {.up = 8 + 14 * hold(t, 1, 1.4, 1.7, 2.1)}, 0.9 * k);
  nose(p, 1 - hold(t, 0.5, 0.6, 1.3, 1.5));
  p.jaw(8 * hold(t, 1.98, 2.05, 2.2, 2.5));
  p.blink(max(hold(t, 1.96, 2.04, 2.2, 2.4), blinks(t, 0.3, 3)));
}
/** y = 0 is the edge it goes over: one haul to get going, the nose down, and the feet wave goodbye. */
void slidesIn(APose& p, double t, double, const A& a) {
  const double k = ramp(t, 0.55, 1.2), run = hold(t, 0, 0.3, 0.35, 0.65);
  const auto up = [&](double d) { return -58 * ramp(t, 0.6 + d, 1.5 + d); };
  ashore(p, a, 0, 0);
  p.through = t > 0.7;
  p.lie = 1 - ramp(t, 0.6, 0.85);
  haul(p, a, 0.55 + t * 0.9, 0.9 * (1 - k));
  line(p, {.body = up(0), .chest = up(-0.1), .neck = {up(-0.14), up(-0.18), up(-0.22)}, .loin = -up(0.1), .rump = -up(0.18), .hips = -up(0.26)}, k);
  p.y += keys(t, {{0.6, 0}, {0.95, -0.05}, {2, -0.85}, {3, -1.35}}) * unit(a);
  p.z += (0.05 * run + keys(t, {{0.4, 0}, {1.2, 0.34}, {2.1, 0.7}, {3, 0.85}})) * unit(a);
  tucked(p, ramp(t, 0.5, 0.8));
  fan(p, ramp(t, 0.6, 1), {.up = 20 * hold(t, 0.9, 1.2, 1.4, 1.8), .left = 16 * wave(t * 2.2), .open = 14 + 16 * hold(t, 1, 1.2, 1.4, 1.7)});
  nose(p, 1 - ramp(t, 0.6, 0.75));
  p.blink(hold(t, 0.75, 0.9, 1.1, 1.3));
}

OwnClips clips() {
  // (it has its own `Attack`: what fights on legs does not go on a belly)
  OwnClips all = none({"Trot", "Canter", "Jump", "EatStart", "EatEnd", "Drink", "BiteReady", "BiteHold", "BiteStrike", "LungeReady", "LungeHold", "LungeStrike", "Guard", "SpringBack", "Dazed", "Stagger", "KnockedDown", "Held", "DieRunning"});
  all.take({
    {"Idle", clip("Lie about", "stand", 6, true, [](APose& p, double t, double u, const A& a) {
      ashore(p, a, u * 2);
      const double l = keys(t, {{0, 0}, {1.1, 14}, {2.4, 11}, {3.3, -16}, {4.7, -12}, {6, 0}});
      p.neck({.up = 2.5 * wave(u + 0.2), .left = l * 0.6});
      p.spine({.left = l * 0.18});
      // (never quite still: a hind foot spreads its toes, the skin of the neck settles)
      fan(p, 0.7 * hold(t, 3.5, 3.9, 4.5, 5), {.up = 26, .open = 30, .soles = 0.4}, "L");
      curl(p, "H", "R", 10 * hold(t, 1.6, 1.9, 2.3, 2.7));
      p.ears({.back = 14 * hold(t, 2.4, 2.5, 2.7, 2.9)}, 'L');
      trumpet(p, 0.15 * wave(u * 2));
      gaze(p, {.up = 3 + 2 * wave(u * 2 + 0.1), .left = l * 1.5, .tilt = l * 0.25});
      p.blink(blinks(t, 0.8, 3.2, 3.45, 5.3));
    })},
    {"LookAround", clip("Look about", "stand", 7, true, [](APose& p, double t, double u, const A& a) {
      ashore(p, a, u * 3);
      const double l = keys(t, {{0, 0}, {0.6, 0}, {1.3, 52}, {2.7, 48}, {3.6, -36}, {5, -55}, {6, 0}, {7, 0}}), k = hold(t, 0.3, 1, 5.6, 6.6);
      rise(p, a, 0.6 * k);
      p.neck({.left = l * 0.75});
      p.spine({.left = l * 0.3});
      gaze(p, {.up = 5 * k + 3 * wave(u * 3), .left = l * 1.35, .tilt = -l * 0.12});
      p.look(l * 0.16 * hold(t, 0.5, 0.8, 1.2, 1.7));
      p.blink(blinks(t, 0.7, 3.1, 5.5));
    })},
    {"Alert", clip("Put its head up", "stand", 4, true, [](APose& p, double t, double u, const A& a) {
      ashore(p, a, u * 4, 0.6);
      rise(p, a, 1 + hold(t, 0, 0.3, 3.6, 4) * 0.12);
      nose(p, 0.6 + 0.4 * wave(u * 4));
      const double d = keys(t, {{0, 0}, {1.2, 0}, {1.4, 22}, {2.3, 22}, {2.5, -8}, {3.5, -8}, {4, 0}});
      p.neck({.left = d * 0.5});
      gaze(p, {.up = 4 + 3 * hold(t, 2.4, 2.6, 3.3, 3.7), .left = d});
      p.ears({.back = -20});
      fan(p, 0.55, {.up = 14, .open = 8, .soles = 0.8});
      p.blink(blinks(t, 2.42));
    })},

    {"Walk", clip("Haul itself along", "move", "walk", true, [](APose& p, double, double u, const A& a) {
      ashore(p, a, u, 0);
      if (walks(a)) swagger(p, a, u, 1);
      else haul(p, a, u, 1);
      stride(p, gait(a, "walk"), u);
      gaze(p, walks(a) ? Turn{.up = 5 * wave(u * 2 + 0.3), .left = 9 * wave(u - 0.06), .tilt = -7 * wave(u)} : Turn{.up = 4 + 7 * wave(u - 0.5), .tilt = 2 * wave(u)}, 0.9);
      p.blink(0.3 * hold(u, 0.45, 0.55, 0.6, 0.75));
    })},
    {"Run", clip("Hurry", "move", "gallop", true, [](APose& p, double, double u, const A& a) {
      ashore(p, a, u, 0);
      if (walks(a)) {
        // both hands, then both feet, and the back bent and stretched between them
        const double k = light(a);
        p.lie = 0;
        line(p, {.body = 30, .chest = 34, .neck = {50, 58, 56}}, 0.6);
        ripple(p, [&](double x) { return 13 * k * wave(u + 0.02 - 0.42 * x); });
        p.y += (0.012 + 0.032 * k * wave(u - 0.3)) * unit(a);
        p.neck({.up = 10 * k * wave(u - 0.36)});
      } else {
        haul(p, a, u, 1.2);
        p.y -= 0.004 * unit(a);
      }
      stride(p, gait(a, "gallop"), u);
      gaze(p, {.up = 3 + 8 * wave(u - 0.46), .left = 4 * wave(u)}, 0.85);
      p.jaw(9 + 5 * wave(u - 0.3));
      p.ears({.back = 20});
    })},
    {"WalkBack", clip("Shuffle backward", "move", "walk", true, [](APose& p, double, double u, const A& a) {
      ashore(p, a, u, 0);
      if (walks(a)) swagger(p, a, 1 - u, 0.55);
      else haul(p, a, 1 - u, 0.6);
      stride(p, gait(a, "walk"), 1 - u, {.much = 0.55});
      gaze(p, {.up = 8, .left = 6 * wave(u)}, 0.9);
    }, {.speed = -0.55})},
    {"TurnLeft", clip("Turn on the spot, left", "move", "walk", true, [](APose& p, double, double u, const A& a) { pivot(p, a, u, 1); })},
    {"TurnRight", clip("Turn on the spot, right", "move", "walk", true, [](APose& p, double, double u, const A& a) { pivot(p, a, u, -1); })},
    {"Sneak", clip("Creep up on something", "move", "stalk", true, [](APose& p, double, double u, const A& a) {
      ashore(p, a, u, 0.4);
      flat(p, a, 0.8, 0.6);
      ripple(p, [&](double x) { return 3.5 * wave(u - 0.6 * x); });
      p.spine({.left = 5 * wave(u)});
      stride(p, stepping(a, "stalk"), u);
      fan(p, 0.8, {.up = 3, .soles = 0.7});
      gaze(p, {.up = 5, .left = 4 * wave(u + 0.2)});
    })},

    {"SitDown", clip("Sit up", "rest", 1.1, false, [](APose& p, double t, double, const A& a) {
      ashore(p, a, t);
      rise(p, a, keys(t, {{0, 0}, {0.16, -0.12}, {0.75, 1.08}, {1.1, 1}}));
      gaze(p, {.up = 6 * hold(t, 0.1, 0.5, 0.6, 1)}, ramp(t, 0, 0.4));
    }, {.into = "Sit"})},
    {"Sit", clip("Sit with its breast up", "rest", 5, true, [](APose& p, double t, double u, const A& a) {
      ashore(p, a, u * 2);
      rise(p, a, 1);
      const double l = 14 * wave(u);
      p.neck({.left = l});
      gaze(p, {.left = l * 1.4, .tilt = 9 * wave(u + 0.3) * hold(t, 0, 1.2, 4, 5)});
      fan(p, 0.5 * hold(t, 2, 2.3, 3, 3.5), {.up = 20, .open = 28, .soles = 0.4}, "R");
      p.ears({.back = 12 * hold(t, 2, 2.1, 2.4, 2.6)}, 'R');
      p.blink(blinks(t, 0.8, 2.6, 4.1));
    })},
    {"StandUp", clip("Let its breast down", "rest", 0.9, false, [](APose& p, double t, double, const A& a) {
      ashore(p, a, t);
      rise(p, a, keys(t, {{0, 1}, {0.55, -0.07}, {0.9, 0}}));
      gaze(p, {}, 1 - ramp(t, 0.4, 0.9));
    }, {.into = "Idle"})},
    {"LieDown", clip("Lie down", "rest", 1.7, false, [](APose& p, double t, double, const A& a) {
      ashore(p, a, t * 0.6);
      const double k = keys(t, {{0, 0}, {0.85, 1.03}, {1.05, 0.98}, {1.7, 1}});
      flat(p, a, k, 0.15 * k);
      // (all that fat goes on for a moment when the rest has stopped)
      ripple(p, [&](double x) { return 4 * ring(t - 0.8 - 0.12 * (1 - x), 2.6, 0.8) * light(a); });
      gaze(p, {.up = -4 * hold(t, 0.3, 0.8, 0.9, 1.4)}, 0.8 * ramp(t, 0, 0.5));
      p.blink(hold(t, 0.6, 0.85, 1, 1.3));
    }, {.into = "Lie"})},
    {"Lie", clip("Lie", "rest", 6, true, [](APose& p, double t, double u, const A& a) {
      ashore(p, a, u * 2, 1.2);
      flat(p, a, 1, 0.15);
      const double l = 13 * wave(u);
      p.neck({.left = l});
      ripple(p, [](double) { return 0.0; });
      gaze(p, {.up = 2 * wave(u * 2), .left = l * 1.5, .tilt = 5 * wave(u + 0.2)}, 0.8);
      fan(p, 0.6 * hold(t, 1, 1.4, 2.6, 3.2), {.up = 18, .open = 26, .soles = 0.6});
      p.ears({.back = 14 * hold(t, 4, 4.1, 4.3, 4.6)}, 'R');
      p.blink(max(0.2, blinks(t, 0.7, 2.9, 4.8)));
    })},
    {"FallAsleep", clip("Fall asleep", "rest", 2.8, false, [](APose& p, double t, double, const A& a) {
      ashore(p, a, t / 2.8, 1.4);
      // the head sinks, comes up once more, and goes down for good
      const double k = keys(t, {{0, 0.15}, {0.9, 0.62}, {1.3, 0.4}, {2.4, 1.04}, {2.8, 1}});
      flat(p, a, 1, k);
      gaze(p, {.up = -3 * k, .left = 8 * k, .tilt = 6 * k}, 0.8);
      p.blink(keys(t, {{0, 0.2}, {0.8, 0.8}, {1.2, 0.35}, {2, 1}}));
    }, {.into = "Sleep"})},
    {"Sleep", clip("Sleep", "rest", 6, true, [](APose& p, double t, double u, const A& a) {
      ashore(p, a, u, 2.4);
      flat(p, a, 1, 1);
      // one breath, and then for a long while none
      nose(p, 0.05 + 1.1 * hold(t, 1, 1.3, 2, 2.5));
      p.neck({.up = 4 * hold(t, 1, 1.5, 1.8, 2.6)});
      trumpet(p, 0.8 * hold(t, 1.2, 1.7, 1.9, 2.6));
      gaze(p, {.up = -3 + 3 * hold(t, 1, 1.5, 1.8, 2.6), .left = 8, .tilt = 6}, 0.8);
      put(p, a, "FL", {.up = 0.014, .toe = 14}, hold(t, 4, 4.15, 4.3, 4.5));
      curl(p, "H", "L", 12 * hold(t, 4.3, 4.45, 4.6, 4.9));
      p.blink(1);
    })},
    {"GetUp", clip("Get up", "rest", 1.5, false, [](APose& p, double t, double, const A& a) {
      ashore(p, a, t * 0.7);
      flat(p, a, keys(t, {{0, 1}, {0.3, 1.02}, {1, -0.06}, {1.5, 0}}), 0.15);
      ripple(p, [&](double x) { return 5 * hold(t, 0.1, 0.45, 0.5, 1.1) * (x - 0.4); });
      gaze(p, {.up = 6 * hold(t, 0.2, 0.6, 0.7, 1.2)}, 0.8 * (1 - ramp(t, 0.9, 1.5)));
      p.blink(1 - ramp(t, 0, 0.3) + blinks(t, 0.9));
    }, {.into = "Idle"})},

    {"Eat", clip("Swallow a fish", "eat", 3.8, true, [](APose& p, double t, double u, const A& a) {
      ashore(p, a, u * 2, 0.6);
      // down for it, two bites to turn it round, the head thrown up, and it goes down in one piece
      const double d = hold(t, 0.1, 0.6, 0.95, 1.4), g = hold(t, 1.5, 1.95, 2.7, 3.4);
      stoop(p, a, d);
      rise(p, a, 0.55 * g);
      p.neck({.up = 6 * g * wave(t * 2.6) * hold(t, 1.9, 2.1, 2.5, 2.8)});
      gaze(p, {.up = -30 * d + 52 * g, .left = 12 * hold(t, 0.9, 1.1, 1.2, 1.5) * wave(t * 3)}, max(d, g, 0.3));
      p.jaw(26 * hold(t, 0.35, 0.55, 0.62, 0.76) + 13 * hold(t, 1.0, 1.1, 1.14, 1.26) + 13 * hold(t, 1.36, 1.46, 1.5, 1.62) + 17 * hold(t, 1.8, 1.95, 2.1, 2.35));
      p.blink(max(0.9 * hold(t, 2.05, 2.2, 2.6, 2.9), blinks(t, 0.5, 3.4)));
    }, {.marks = {{"bite", 0.65}}})},
    {"Sniff", clip("Nose about", "eat", 3, true, [](APose& p, double t, double u, const A& a) {
      ashore(p, a, u * 3, 0.5);
      stoop(p, a, 0.9);
      p.neck({.left = 17 * wave(u)});
      p.spine({.left = 6 * wave(u)});
      nose(p, 0.55 + 0.5 * wave(t * 4));
      gaze(p, {.up = -20 + 3 * wave(t * 4), .left = 24 * wave(u + 0.05)});
      p.jaw(1.5 + 1.5 * wave(t * 2));
      p.blink(blinks(t, 1.8));
    })},

    {"Call", clip("Call", "voice", 2.4, false, calls, {.marks = {{"call", 0.6}}})},
    {"Yawn", clip("Yawn", "voice", 2.8, false, [](APose& p, double t, double, const A& a) {
      ashore(p, a, t / 2.8, 2);
      const double k = hold(t, 0.2, 1.1, 1.7, 2.4);
      rise(p, a, 0.35 * k);
      gaze(p, {.up = 24 * k, .left = -7 * k, .tilt = 9 * k}, ramp(t, 0, 0.4) * (1 - ramp(t, 2.3, 2.8)));
      p.jaw(40 * hold(t, 0.35, 1.15, 1.7, 2.05));
      p.turn("Tongue", -14 * k);
      fan(p, 0.7 * k, {.up = 22, .open = 32, .soles = 0.3});
      p.ears({.back = 24 * k});
      p.blink(hold(t, 0.55, 1, 1.8, 2.4));
    })},

    {"Happy", clip("Happy", "feel", 1.8, true, [](APose& p, double t, double u, const A& a) {
      ashore(p, a, u, 0);
      // it bounces on its own fat and slaps the ground with its hands, one after the other
      const double b = abs(wave(u)), k = light(a);
      rise(p, a, 0.45 + 0.3 * b);
      ripple(p, [&](double x) { return 7 * k * wave(u * 2 - 0.4 * x); });
      put(p, a, "FL", {.out = 0.02, .up = 0.07 * k, .tip = -20}, pow(max(0.0, wave(u)), 0.8));
      put(p, a, "FR", {.out = 0.02, .up = 0.07 * k, .tip = -20}, pow(max(0.0, wave(u + 0.5)), 0.8));
      p.neck({.left = 9 * wave(u)});
      p.turn("Hips", 0, 11 * wave(u * 2)).turn("Rump", 0, 6 * wave(u * 2 + 0.1));
      fan(p, 0.8, {.up = 24, .open = 26 + 14 * wave(u * 2), .soles = 0.35});
      gaze(p, {.up = 12 + 6 * wave(u * 2), .left = 12 * wave(u + 0.05), .tilt = 13 * wave(u + 0.1)});
      p.jaw(13 + 4 * wave(u * 4));
      p.blink(0.35 + 0.5 * hold(t, 0.8, 0.95, 1.2, 1.4));
    })},
    {"Scared", clip("Make itself small", "feel", 2.4, true, [](APose& p, double t, double u, const A& a) {
      ashore(p, a, u * 5, 0.8);
      // the neck drawn into its fat, the eyes huge
      flat(p, a, 0.75, 0.2);
      p.turn("Neck1", 18).turn("Neck2", -40).turn("Neck3", -4);
      p.x += 0.0025 * wave(t * 12.5) * unit(a);
      p.z -= 0.03 * unit(a);
      fan(p, 0.9, {.up = 4, .open = 2});
      put(p, a, "F", {.out = -0.02, .toe = -10});
      gaze(p, {.up = -4 + 1.2 * wave(t * 12.5), .left = keys(t, {{0, -12}, {0.7, -12}, {0.85, 16}, {1.7, 16}, {1.9, -12}, {2.4, -12}})});
      p.look(keys(t, {{0, -10}, {0.6, -10}, {0.7, 12}, {1.6, 12}, {1.75, -10}, {2.4, -10}}));
      p.ears({.back = 40});
      p.blink(0.7 * blinks(t, 0.75, 1.85));
    })},
    {"ShakeOff", clip("Shake the water off", "feel", 1.7, false, [](APose& p, double t, double, const A& a) {
      ashore(p, a, 0, 0);
      const double k = hold(t, 0, 0.25, 1.3, 1.65);
      const auto f = [&](double d) { return hold(t, 0.12 + d, 0.3 + d, 0.85 + d, 1.15 + d) * wave(t * 5.5 - d * 2.4) * light(a); };
      rise(p, a, 0.45 * k);
      p.turn("Chest", 0, 6 * f(0.14), 8 * f(0.14)).turn("Loin", 0, 0, 7 * f(0.24)).turn("Rump", 0, -8 * f(0.3), 6 * f(0.3)).turn("Hips", 0, -14 * f(0.36));
      p.neck({.up = -8 * k, .left = 14 * f(0.04), .tilt = 22 * f(0.05)});
      gaze(p, {.up = -6 * k, .left = 13 * f(0), .tilt = 42 * f(0)}, k);
      fan(p, 0.7 * k, {.up = 16, .open = 20 + 16 * f(0.4), .soles = 0.5});
      p.jaw(7 * k);
      p.blink(hold(t, 0.1, 0.2, 1, 1.2));
    })},
    {"Stretch", clip("Stretch", "feel", 3.2, false, [](APose& p, double t, double, const A& a) {
      ashore(p, a, t / 3.2, 1);
      // both ends up as far as they go, the toes spread, the mouth wide
      const double k = keys(t, {{0, 0}, {0.25, -0.05}, {1.2, 1}, {2.1, 1.05}, {2.8, 0}});
      banana(p, a, k, 1.6);
      gaze(p, {.up = 32 * k, .tilt = 7 * k}, clamp(k, 0, 1));
      fan(p, clamp(k, 0, 1), {.up = 40, .open = 34 + 10 * hold(t, 1.3, 1.6, 2, 2.3), .soles = 0.35});
      p.jaw(24 * hold(t, 1, 1.4, 1.9, 2.3));
      p.blink(hold(t, 0.8, 1.2, 2, 2.5));
    })},

    {"Threaten", clip("Threaten", "fight", 2.4, true, [](APose& p, double t, double u, const A& a) {
      ashore(p, a, u * 3, 0.6);
      // the neck held back like a spring, the mouth wide, the head from side to side
      const double s = wave(u);
      line(p, walks(a) ? Line{.neck = {96, 84, 40}} : Line{.body = 9, .chest = 34, .neck = {84, 78, 20}}, 0.85);
      p.neck({.left = 13 * s});
      p.spine({.left = 7 * s});
      trumpet(p, 0.9 + 0.2 * wave(t * 7.5));
      gaze(p, {.up = 6 + 1.2 * wave(t * 10), .left = 16 * s, .tilt = -7 * s});
      p.jaw(26 + 3 * wave(t * 10));
      fan(p, 0.6, {.up = 16, .open = 26, .soles = 0.4});
      p.ears({.back = 34});
      p.blink(0.22);
    })},
    {"Attack", clip("Strike and bite", "fight", 1, false, [](APose& p, double t, double, const A& a) {
      ashore(p, a, 0, 0);
      const double w = hold(t, 0, 0.26, 0.3, 0.42), s = hold(t, 0.31, 0.43, 0.52, 0.95), k = light(a);
      line(p, walks(a) ? Line{.body = 34, .chest = 44, .neck = {100, 96, 50}} : Line{.body = 9, .chest = 36, .neck = {92, 88, 30}}, w);
      line(p, walks(a) ? Line{.body = 30, .chest = 26, .neck = {24, 12, 2}} : Line{.body = 5, .chest = 10, .neck = {14, 6, 0}}, s);
      p.z += (-0.03 * w + 0.075 * s * k) * unit(a);
      gaze(p, {.up = 8 * w - 3 * s, .tilt = 16 * s}, max(w, s));
      p.jaw(38 * hold(t, 0.2, 0.36, 0.42, 0.48) + 5 * hold(t, 0.46, 0.52, 0.7, 0.9));
      put(p, a, "FL", {.up = 0.03 * hold(t, 0.3, 0.38, 0.38, 0.48), .ahead = 0.05}, s);
      p.ears({.back = 34 * max(w, s)});
      p.blink(0.4 * hold(t, 0.38, 0.45, 0.55, 0.7));
    }, {.marks = {{"bite", 0.45}}})},
    {"Hurt", clip("Hit", "fight", 0.8, false, [](APose& p, double t, double, const A& a) {
      ashore(p, a, 0, 0);
      const double k = keys(t, {{0, 0}, {0.09, 1}, {0.26, 0.7}, {0.62, -0.07}, {0.8, 0}}), on = max(0.0, k);
      p.x -= 0.02 * k * unit(a);
      p.roll += 11 * k;
      p.spine({.arch = 8 * k, .left = 17 * k});
      p.neck({.up = 8 * k, .left = 16 * k});
      ripple(p, [&](double x) { return 5 * ring(t - 0.1 - 0.1 * (1 - x), 3.5, 0.6) * hold(t, 0.08, 0.1, 0.5, 0.8); });
      p.head({.up = 8 * k, .tilt = 14 * k});
      put(p, a, "FL", {.out = 0.02, .up = 0.05}, on);
      fan(p, 0.7 * on, {.up = 26, .open = 30, .soles = 0.3});
      p.jaw(22 * hold(t, 0, 0.08, 0.22, 0.42));
      p.ears({.back = 34 * on});
      p.blink(hold(t, 0, 0.06, 0.28, 0.45));
    })},
    {"Die", clip("Fall and lie dead", "fight", 2.2, false, [](APose& p, double t, double, const A& a) {
      ashore(p, a, 0, 0);
      // it rears once, sinks, and rolls on to its side
      const double up = hold(t, 0, 0.32, 0.45, 0.95), k = keys(t, {{0.5, 0}, {1.25, 1.06}, {1.5, 0.97}, {1.75, 1}});
      rise(p, a, 0.8 * up);
      gaze(p, {.up = 22 * up, .tilt = 12 * up}, up);
      gone(p, a, max(0.0, k));
      p.jaw(16 * hold(t, 0.05, 0.25, 0.5, 0.8) + 9 * ramp(t, 0.8, 1.3));
      p.blink(ramp(t, 1.2, 1.7));
    }, {.into = "Dead", .marks = {{"fall", 1.2}}})},
    {"Dead", clip("Lie dead", "fight", 1, true, [](APose& p, double, double, const A& a) {
      ashore(p, a, 0, 0);
      gone(p, a, 1);
      p.jaw(9);
      p.blink(1);
    })},

    // ---- what it is loved for
    {"Bask", clip("Bask like a banana", "tricks", 7, true, [](APose& p, double t, double u, const A& a) {
      ashore(p, a, u * 2, 1.3);
      banana(p, a, 1, 0.5 * wave(u * 2) * 0.4 + 0.3);
      const double itch = hold(t, 3.2, 3.6, 5, 5.5);
      p.neck({.left = 9 * wave(u) - 8 * itch});
      p.spine({.left = 5 * wave(u + 0.1) - 6 * itch});
      gaze(p, {.up = 16 + 4 * wave(u * 2), .left = 13 * wave(u) - 14 * itch, .tilt = 9 * wave(u + 0.25)});
      // (the feet are kept off the cold, sole to sole, and spread now and then for the sun)
      fan(p, 1, {.up = 34 + 4 * wave(u * 2 + 0.2), .open = 6 + 30 * hold(t, 1, 1.6, 2.4, 3), .soles = 0.75 - 0.4 * hold(t, 1, 1.6, 2.4, 3)});
      aim(p, "F", "L", {.arm = {0.75, -0.35, -0.55}, .blade = {0.35 - 0.1 * wave(t * 3), 0.22 + 0.25 * wave(t * 3), -1}, .face = {0.9, 0.6, 0}}, itch);
      p.jaw(4);
      p.blink(max(0.55, hold(t, 0.4, 0.9, 2.8, 3.2)));
    })},
    {"Clap", clip("Clap", "tricks", 1.5, true, [](APose& p, double t, double u, const A& a) {
      ashore(p, a, u, 0);
      // up on its belly, the hands before the breast, three claps and a pause that asks for a fish
      const double c = 0.5 - 0.5 * cos(TAU * t * 2.67), open = c * hold(t, 0, 0.1, 1.4, 1.5);
      propped(p, a, 1);
      for (const Side& s : SIDES) aim(p, "F", s.c, clapping(a, open), 1);
      ripple(p, [&](double x) { return 2.5 * wave(t * 2.67 - 0.4 * x); });
      p.neck({.left = 6 * wave(u)});
      gaze(p, {.up = 13 + 5 * wave(t * 2.67 + 0.2), .left = 9 * wave(u), .tilt = 8 * wave(u + 0.15)});
      fan(p, 0.8, {.up = 22, .open = 24 + 8 * wave(u * 2), .soles = 0.4});
      p.jaw(13 + 5 * wave(t * 2.67));
      p.blink(blinks(t, 0.7));
    }, {.marks = {{"clap", 0.37}}})},
    {"BalanceBall", clip("Balance a ball", "tricks", 4.8, true, [](APose& p, double t, double u, const A& a) {
      ashore(p, a, u * 2, 0.5);
      // the ball stands still; it is all the rest that goes to and fro under it
      const double x = 0.6 * wave(u) + 0.4 * wave(u * 3 + 0.2), z = 0.6 * wave(u * 2 + 0.1) + 0.3 * wave(u * 5);
      rise(p, a, 0.95);
      p.x += 0.035 * x * unit(a);
      p.z += 0.025 * z * unit(a);
      p.roll -= 5 * x;
      p.spine({.left = 7 * x});
      p.neck({.up = 7 * z, .left = -6 * x, .tilt = 9 * x});
      put(p, a, "FL", {.out = 0.03, .up = 0.035}, hold(mod(u * 2 + 0.1, 1), 0.1, 0.22, 0.26, 0.4));
      put(p, a, "FR", {.out = 0.03, .up = 0.035}, hold(mod(u * 2 + 0.6, 1), 0.1, 0.22, 0.26, 0.4));
      gaze(p, {.up = 62 + 3 * z, .tilt = -6 * x});
      p.look(0, 16);
      fan(p, 0.8, {.up = 20 + 6 * z, .open = 22 + 8 * x, .soles = 0.4});
      p.blink(0.6 * blinks(t, 2.2));
    })},
    {"Wave", clip("Wave", "tricks", 2.4, false, [](APose& p, double t, double, const A& a) {
      ashore(p, a, t * 0.4, 0.5);
      const double k = hold(t, 0.1, 0.55, 1.75, 2.3), w = wave(t * 2.4);
      rise(p, a, 0.8 * k);
      p.x -= 0.03 * k * unit(a);
      p.roll += 7 * k;
      p.neck({.left = -9 * k, .tilt = 6 * k});
      aim(p, "F", "L", {.arm = {1, 0.1 + 0.1 * w, 0.25}, .blade = {0.62 + 0.45 * w, 1, 0.2}, .face = {0.1, -0.15, -1}, .curl = -13 * w}, k);
      gaze(p, {.up = 7 * k, .left = 10 * k, .tilt = 12 * k}, k);
      p.jaw(11 * k);
      p.blink(max(0.4 * k, blinks(t, 0.4)));
    }, {.marks = {{"wave", 0.7}}})},
    {"RollOver", clip("Roll over and wriggle", "tricks", 5, false, rollsOver, {.into = "Idle"})},
    {"SlapBelly", clip("Slap its belly", "tricks", 2.4, true, slaps, {.marks = {{"slap", 0.3}}})},
    {"Duel", clip("Fight breast to breast", "fight", 3.4, true, duels, {.marks = {{"hit", 1.1}}})},

    // ---- in the water, which is y = 0 (what swims under it has it far above)
    {"Swim", clip("Swim", "water", 1.5, true, [](APose& p, double, double u, const A& a) {
      afloat(p, a, -0.055 + 0.008 * wave(u * 2), 3 + 1.5 * wave(u * 2 + 0.2), {18, 34, 36});
      p.roll += 3 * wave(u);
      stroke(p, a, u, 0.8);
      nose(p, 0.8);
      gaze(p, {.up = 3 + 2 * wave(u * 2), .left = 4 * wave(u + 0.2)});
      p.blink(blinks(u * 1.5, 1.1));
    }, {.speed = 6})},
    {"SwimUnder", clip("Swim under water", "water", 1.4, true, [](APose& p, double, double u, const A& a) {
      p.draft = submerged(p.skel, a.L);
      afloat(p, a, p.skel.at[0].y + 0.03 + 0.012 * wave(u + 0.3), 0, 1);
      p.roll += 7 * wave(u + 0.1);
      p.z += 0.02 * wave(u * 2 - 0.1) * unit(a);
      stroke(p, a, u, 1.15);
      gaze(p, {.left = 5 * wave(u + 0.25), .tilt = 3 * wave(u)}, 0.8);
    }, {.speed = 12})},
    {"Float", clip("Stand in the water", "water", 6, true, bottles)},
    {"Dive", clip("Dive", "water", 2.2, false, dives, {.marks = {{"under", 1}}})},
    {"Surface", clip("Come up for air", "water", 2.9, false, surfaces, {.into = "Float", .marks = {{"up", 1.2}}})},
    {"Porpoise", clip("Leap along", "water", 1.7, true, porpoises, {.tempo = false, .speed = 14})},
    {"HaulOut", clip("Come out on the ice", "water", 4, false, haulsOut, {.into = "Idle", .marks = {{"land", 2.2}}})},
    {"SplashDive", clip("Slide into the water", "water", 3, false, slidesIn, {.marks = {{"under", 1.15}}})},
  });
  for (auto& [name, c] : all) if (c) c->fn = [fn = c->fn](APose& p, double t, double u, const A& a) {
    fn(p, t, u, a);
    settle(p, a, 0.012, (walks(a) ? 0.045 : 0.065) * a.body["flippers"]);
  };
  return all;
}

// ---- what it wears ---------------------------------------------------------------------------------------------------------------------------------
/** A closed ring through `n` places, by the angle round it. */
template <class F> List<Vec3> loop(int n, F at) { return filled(n, [&](int i) { return Vec3(at((double(i) / n) * TAU)); }); }

void ball(Kit& k) {
  const Anchor a = k.need("nose");
  const double r = 0.088 * formOf(k.traits).hs;
  const Skin s = k.on(a.bone);
  const Vec3 c = a.at + Vec3(0, 0.5, 0.87) * (r * 0.99), y = Vec3(0.42, 0.75, -0.5).normalize();
  gores(k, {"red", "white", "blue", "white", "yellow", "white"}, c, r, y, s);
  for (int g : {1, -1}) k.bead("cap", c + y * (g * r * 0.985), {r * 0.24, r * 0.05, r * 0.24}, s, {.rows = 6, .cols = 14, .turn = {atan2(y.z, y.y) / DEG, 0, -asin(y.x) / DEG}});
  const Vec3 v = c + y * (r * 1.02);
  k.cord("white", {v, v + y * (r * 0.07)}, r * 0.045, s);
}

void herring(Kit& k) {
  const Anchor a = k.need("mouth");
  const double hs = formOf(k.traits).hs * (k.opt("build") == "walrus" ? 1.2 : 1);
  const Skin s = k.on("Head");
  const Vec3 U(0, 1, 0);
  const auto P = [&](double x, double y, double z = 0) { return a.at + Vec3(x * hs, (y - 0.55 * x * x * 9) * hs, (z + 0.006 - 0.4 * x * x * 6) * hs); };
  const auto deep = [](double f) { return 0.036 * keys(f, {{0, 0.24}, {0.16, 0.42}, {0.45, 0.95}, {0.62, 1}, {0.78, 0.84}, {0.9, 0.55}, {1, 0.14}}); };
  const auto line = [&](double up) { return filled(21, [&](int i) { return P(lerp(-0.135, 0.108, i / 20.0), up * deep(i / 20.0)); }); };
  sweep(k.sink("silver"), line(0), [&](double f) { const double d = deep(f) * hs; return Girth(d, d * 0.56); }, s, {.cols = 12, .caps = true, .up = U});
  sweep(k.sink("back"), line(0.42), [&](double f) { const double d = deep(f) * hs; return Girth(d * 0.66, d * 0.53); }, s, {.cols = 12, .caps = true, .up = U});
  // the tail, the fins on its back and its belly, the eye, the edge of the gill
  for (int g : {1, -1}) k.lock(P(-0.125, 0), Vec3(-0.8, 0.62 * g - 0.25, -0.1), {.len = 0.062 * hs, .wide = 0.017 * hs, .thick = 0.18, .flat = {0.6, 0.8 * g, 0}, .skin = s, .sink = "fin", .belly = 0.65});
  k.lock(P(-0.062, 0.027), Vec3(-0.9, 0.55, 0), {.len = 0.036 * hs, .wide = 0.012 * hs, .thick = 0.2, .flat = {0.7, 0.7, 0}, .skin = s, .sink = "fin", .belly = 0.4});
  k.lock(P(-0.03, -0.028), Vec3(-0.85, -0.6, 0), {.len = 0.03 * hs, .wide = 0.01 * hs, .thick = 0.2, .flat = {0.7, -0.7, 0}, .skin = s, .sink = "fin", .belly = 0.4});
  for (int g : {1, -1}) {
    k.bead("silver", P(0.083, 0.006, 0.0125 * g), {0.0085 * hs, 0.0085 * hs, 0.004 * hs}, s, {.rows = 6, .cols = 10});
    k.bead("eye", P(0.084, 0.006, 0.0155 * g), {0.005 * hs, 0.005 * hs, 0.003 * hs}, s, {.rows = 6, .cols = 10});
    k.cord("gill", {P(0.066, 0.02, 0.0125 * g), P(0.059, 0.002, 0.0185 * g), P(0.066, -0.016, 0.013 * g)}, 0.0016 * hs, s, {.cols = 5});
  }
}

void monocle(Kit& k) {
  const Traits& t = k.traits;
  const Form& F = formOf(t);
  const double hs = F.hs, r = 0.0205 * hs * eyeSize(t) * 1.42;
  const Vec3 d = (k.opt("build") == "walrus" ? Vec3(0.8, 0.12, 0.8) : Vec3(0.62, 0.16, 1)).normalize(), c = v3(F.h(EYE(t))) + d * (0.0215 * hs * eyeSize(t) * 1.12), x = Vec3(0, 1, 0).cross(d).normalize(), y = Vec3().crossVectors(d, x);
  const Skin s = k.on("Head");
  const auto at = [&](double q, double R) { return c + x * (cos(q) * R) + y * (sin(q) * R); };
  sweep(k.sink("rim"), loop(28, [&](double q) { return at(q, r); }), Girth(0.0052 * hs, 0.0038 * hs), s, {.closed = true, .cols = 8, .up = d});
  sheet(k.sink("lens"), 4, 24, [&](double u, double v, Vec3& out) { out = at(u * TAU, r * max(0.01, v)) + d * (0.005 * hs * (1 - v * v)); }, [&] { return s; }, d, true);
  // milled edge, the little ring, and the cord that goes down to where a waistcoat would be
  for (int i = 0; i < 24; i++) k.bead("rim", at((i / 24.0) * TAU, r + 0.0045 * hs), 0.0017 * hs, s, {.rows = 4, .cols = 5});
  const Vec3 low = at(-1.1, r + 0.009 * hs);
  const Anchor n = k.need("neck");
  const RingPoint end = ringAt(k.ring(n.at + n.ahead * (-n.r * 0.2), n.ahead, 32, 0.004, true), 0.36);
  sweep(k.sink("rim"), loop(12, [&](double q) { return low + x * (cos(q) * 0.006 * hs) + y * (sin(q) * 0.006 * hs); }), 0.0016 * hs, s, {.closed = true, .cols = 5});
  Pts way{low};
  for (double f : {0.3, 0.6, 0.85}) {
    const Vec3 p = low.clone().lerp(end.p, f);
    const Onto q = k.flesh.onto(p);
    way.push_back(q.p + q.n * max(0.006, (p - q.p).dot(q.n) + 0.012 * sin(PI * f)));
  }
  way.push_back(end.p);
  k.cord("cord", way, 0.0024 * hs, [&](const Vec3& p) { return p.distanceTo(low) < 0.02 * hs ? s : k.skinAt(p); }, {.cols = 6});
  k.bead("rim", end.p, 0.009 * hs, k.skinAt(end.p), {.rows = 6, .cols = 10});
}

void sailorCap(Kit& k) {
  const Hat P = hatOn(k, 0.98, {.ahead = -0.05, .up = -0.44, .tilt = -4, .roll = 9});
  const double r = P.r;
  const Skin s = P.s;
  const Anchor a = k.need("hat");
  lathe(k.sink("band"), {{0.98, 0}, {1.05, 0.01}, {1.07, 0.06}, {1.06, 0.4}, {1.02, 0.44}}, P.m, s, {.cols = k.n(36)});
  lathe(k.sink("cloth"), {{1.0, 0.36}, {1.12, 0.44}, {1.34, 0.56}, {1.44, 0.68}, {1.4, 0.8}, {1.18, 0.9}, {0.7, 0.96}, {0.3, 0.97}, {0.001, 0.97}}, P.m, s, {.cols = k.n(40), .warp = [](Vec3& p, double q, int i) { if (i > 1) p.y += 0.035 * sin(q * 3 + 1) + 0.09 * (p.x / 1.4), p.z -= 0.05; }});
  sweep(k.sink("cloth"), mapped(hoop(P, 1.445, 0.68), [&](const Vec3& p, int i) { const double q = (i / 36.0) * TAU; return p + a.up * (r * (0.035 * sin((PI / 2 - q) * 3 + 1) + 0.09 * sin(q))) + a.ahead * (-0.05 * r); }), r * 0.035, s, {.closed = true, .cols = 6});
  for (double y : {0.05, 0.38}) sweep(k.sink("trim"), hoop(P, 1.075, y), r * 0.022, s, {.closed = true, .cols = 5});
  // the ribbons, from a flat knot behind
  const Vec3 back = P(0, 0.2, -1.08), out(0, 0.2, -1);
  k.bead("band", back, {r * 0.17, r * 0.13, r * 0.06}, s, {.rows = 6, .cols = 10});
  for (int g : {1, -1}) {
    const Vec3 end = P(0.36 * g, -1.12, -1.5 + 0.08 * g);
    k.cord("band", {back, P(0.16 * g, -0.12, -1.34), P(0.34 * g, -0.62, -1.42), end}, Girth(r * 0.022, r * 0.115), s, {.cols = 6, .up = out});
    k.cord("trim", {end + Vec3(0, r * 0.07, 0), end}, Girth(r * 0.03, r * 0.12), s, {.cols = 6, .up = out});
  }
  const Vec3 top = P(0.04, 1.08, -0.05);
  k.bead("pompon", top, r * 0.2, s, {.rows = 7, .cols = 12});
  for (int i = 0; i < 26; i++) {
    const double q = i * 2.4, u = 1 - (i / 26.0) * 1.6, w = sqrt(max(0.0, 1 - u * u));
    k.lock(top, Vec3(cos(q) * w, u, sin(q) * w), {.len = r * 0.26, .wide = r * 0.06, .thick = 0.7, .skin = s, .points = 3, .sink = "pompon"});
  }
}

void bowler(Kit& k) {
  const Hat P = hatOn(k, 1.0, {.up = -0.42, .tilt = -4, .roll = -7});
  const double r = P.r;
  const Skin s = P.s;
  // (the brim is curled up at the sides and let down before and behind)
  lathe(k.sink("felt"), {{0.98, 0.02}, {1.2, 0.0}, {1.42, 0.03}, {1.5, 0.1}, {1.47, 0.15}, {1.36, 0.12}, {1.14, 0.08}, {1.04, 0.12}, {1.03, 0.45}, {0.98, 0.76}, {0.82, 1.02}, {0.52, 1.18}, {0.22, 1.23}, {0.001, 1.24}}, P.m, s, {.cols = k.n(40), .warp = [](Vec3& p) { const double e = hypot(p.x, p.z); if (e > 1.08) p.y += (e - 1.08) * (0.85 * pow(p.x / e, 2) - 0.12); }});
  lathe(k.sink("band"), {{1.03, 0.1}, {1.075, 0.12}, {1.07, 0.36}, {1.03, 0.38}}, P.m, s, {.cols = k.n(36)});
  // the bow on the left, the feather stuck in it
  const Vec3 at = P(1.07, 0.24, 0.12), out(1, 0, 0);
  for (int g : {1, -1}) k.lock(at, Vec3(0.1, 0.1, g), {.len = r * 0.34, .wide = r * 0.12, .thick = 0.3, .flat = {0, 1, 0}, .skin = s, .sink = "band", .belly = 0.75});
  k.bead("band", at + out * (r * 0.02), {r * 0.05, r * 0.11, r * 0.06}, s, {.rows = 6, .cols = 8});
  feather(k, "feather", "quill", at + out * (r * 0.03), Vec3(0.14, 1, -0.42), r * 1.0, r * 0.13, out, s);
}

void earmuffs(Kit& k) {
  const Form& F = formOf(k.traits);
  const double hs = F.hs;
  const Skin s = k.on("Head");
  const auto at = [&](double a) {
    const Vec3 d(sin(a), cos(a), 0), c = v3(F.h(0, 0.015, 0.012));
    return k.flesh.hit(c, d).value_or(c + d * (0.08 * hs)) + d * (0.007 * hs);
  };
  sweep(k.sink("band"), filled(21, [&](int i) { return at(lerp(-1.5, 1.5, i / 20.0)); }), Girth(0.011 * hs, 0.0042 * hs), s, {.cols = 8, .caps = true, .up = {0, 0, 1}});
  k.sides([&](int g) {
    const Vec3 c = at(1.58 * g), n = Vec3(g, -0.02, 0).normalize();
    k.bead("cup", c + n * (0.012 * hs), {0.011 * hs, 0.03 * hs, 0.03 * hs}, s, {.rows = 8, .cols = 16});
    k.bead("fluff", c + n * (0.002 * hs), {0.013 * hs, 0.034 * hs, 0.034 * hs}, s, {.rows = 8, .cols = 16});
    for (int i = 0; i < 44; i++) {
      const double q = i * 2.4, e = sqrt((i + 0.5) / 44);
      const bool inside = e < 0.62;
      const Vec3 out(0, cos(q), sin(q));
      k.lock(c + out * (0.026 * hs * min(1.0, e * 1.15)) + n * (0.004 * hs + 0.013 * hs * (inside ? 1 : 0.2)), out * (inside ? 0.35 : 1) + n * (inside ? 0.9 : 0.35), {.len = 0.02 * hs, .wide = 0.0062 * hs, .thick = 0.6, .droop = 0.15, .skin = s, .points = 3, .sink = "fluff"});
    }
  });
}

void ruff(Kit& k) {
  const Anchor a = k.need("neck");
  constexpr int n = 72, pleats = 18, rows = 6;
  struct Row { const char *channel, *hem; double d, w, lean; };
  for (const Row& o : {Row{"under", "cloth", -0.3, 0.92, -0.1}, Row{"cloth", "edge", -0.12, 0.74, 0.16}}) {
    const List<RingPoint> base = k.ring(a.at + a.ahead * (o.d * a.r), a.ahead, n, 0.002, true);
    const List<Skin> skins = mapped(base, [&](const RingPoint& q) { return k.skinAt(q.p); });
    const auto at = [&](int i, int j) {
      const double f = double(i) / rows;
      return base[j].p + base[j].n * (o.w * a.r * f) + a.ahead * (a.r * (o.lean * f + 0.17 * pow(f, 0.7) * cos((double(j) / n) * TAU * pleats)));
    };
    Floats P((rows + 1) * n * 3), H(P.size());
    for (int i = 0; i <= rows; i++) for (int j = 0; j < n; j++) at(i, j).toArray(P, (i * n + j) * 3);
    for (int g : {1, -1}) {
      for (size_t i = 0; i < H.size(); i += 3) H[i] = a.ahead.x * g, H[i + 1] = a.ahead.y * g, H[i + 2] = a.ahead.z * g;
      addGrid(k.sink(o.channel), rows + 1, n, P, [&](int, int j) -> const Skin& { return skins[j]; }, {.closed = true, .hint = &H});
    }
    sweep(k.sink(o.hem), filled(n, [&](int j) { return at(rows, j); }), a.r * 0.035, [&](const Vec3&, double f) { return skins[int(min(n - 1, round(f * n))) % n]; }, {.closed = true, .cols = 5});
  }
  const List<RingPoint> s = k.strap("band", a.at + a.ahead * (a.r * 0.02), a.ahead, {.wide = a.r * 0.3, .thick = a.r * 0.08, .round = true, .skin = k.skinAt});
  const RingPoint low = s[int(round(s.size() / 2.0))];
  const Skin sk = k.skinAt(low.p);
  const Vec3 c = low.p + low.n * (a.r * 0.05);
  for (int g : {1, -1}) {
    k.lock(c, Vec3(g, 0.32, 0.2), {.len = a.r * 0.62, .wide = a.r * 0.19, .thick = 0.4, .flat = {0, 1, 0}, .skin = sk, .sink = "band", .belly = 0.72});
    k.cord("band", {c, c + Vec3(0.16 * g, -0.26, 0.1) * a.r, c + Vec3(0.24 * g, -0.6, 0.06) * a.r}, Girth(a.r * 0.02, a.r * 0.085), sk, {.cols = 6, .up = low.n});
  }
  k.bead("band", c + low.n * (a.r * 0.04), a.r * 0.12, sk);
}

void scarf(Kit& k) {
  const Anchor a = k.need("neck");
  const double r = a.r, t = r * 0.13;
  const Vec3 z = a.ahead;
  k.strap("wool", a.at + z * (-r * 0.12), (z + Vec3(0.1, 0, 0)).normalize(), {.wide = r * 0.52, .thick = t, .round = true, .skin = k.skinAt});
  const RingPoint q = ringAt(k.strap("wool", a.at + z * (r * 0.14), (z + Vec3(-0.12, 0, 0)).normalize(), {.wide = r * 0.46, .thick = t * 1.1, .off = t * 0.7, .round = true, .skin = k.skinAt}), 0.4);
  k.bead("wool", q.p + q.n * (t * 0.2), {r * 0.24, r * 0.27, r * 0.2}, k.skinAt(q.p), {.rows = 8, .cols = 12});
  for (const V2& o : {V2{0.35, 1.5}, V2{-0.75, 1.1}}) {
    const List<Vec3> w = hang(k, q.p + q.n * (t * 0.3), Vec3(o[0] * 0.6, -1, -0.35), r * o[1], t * 0.9, 6, true);
    const Vec3 end = w.back(), d = (end - w[w.size() - 2]).normalize(), n = k.flesh.onto(end).n, x = Vec3().crossVectors(d, n).normalize();
    ribbon(k, "wool", w, [&](double f) { return r * lerp(0.15, 0.25, min(1.0, f * 2)); }, t * 0.4, n);
    for (int i = 0; i < 7; i++) {
      const double e = (i / 6.0) * 2 - 1;
      const Vec3 p = end + x * (e * r * 0.21) + d * (-r * 0.02);
      k.lock(p, d + x * (e * 0.15) + n * 0.12, {.len = r * 0.24, .wide = r * 0.036, .thick = 0.8, .droop = 0.05, .skin = k.skinAt(p), .points = 3, .sink = "fringe"});
    }
  }
}

void napkin(Kit& k) {
  const Anchor a = k.need("neck");
  const double r = a.r, t = r * 0.05;
  const List<RingPoint> s = k.strap("linen", a.at + a.ahead * (-r * 0.05), a.ahead, {.wide = r * 0.2, .thick = t, .round = true, .skin = k.skinAt});
  const RingPoint low = s[int(round(s.size() / 2.0))];
  const Vec3 up = (low.p - k.flesh.onto(low.p + Vec3(0, -r, -r * 0.3)).p).normalize();
  // (square at the top, where it is tied, and a corner below)
  const auto outline = [square = boxed(4)](double q) { return sin(q) > 0 ? square(q) * 0.92 : 1 / (0.9 * abs(sin(q)) + abs(cos(q))); };
  const Laid at = laid(k, "linen", low.p + up * (-r * 0.72), {.r = {r * 0.82, r * 0.86}, .thick = t * 0.7, .shape = outline, .up = up, .off = 0.004, .hem = "hem", .edge = t * 0.55, .rows = 8, .cols = 36});
  // a fish in back stitch
  const auto P = [&](double u, double v) { return at(u, v, t * 0.25).p; };
  constexpr V2 fish[] = {{0.42, 0.02}, {0.28, 0.16}, {0.02, 0.2}, {-0.22, 0.09}, {-0.42, 0.22}, {-0.38, 0.02}, {-0.42, -0.18}, {-0.22, -0.05}, {0.02, -0.16}, {0.28, -0.12}};
  List<Vec3> thread;
  for (int i = 0; i < 10; i++) {
    const V2 &p = fish[i], &q = fish[(i + 1) % 10];
    thread.push_back(P(p[0], p[1]));
    thread.push_back(P((p[0] + q[0]) / 2, (p[1] + q[1]) / 2));
  }
  sweep(k.sink("thread"), thread, r * 0.022, [&](const Vec3& p, double) { return k.skinAt(p); }, {.closed = true, .cols = 5});
  const Vec3 eye = P(0.27, 0.05);
  k.bead("thread", eye, r * 0.035, k.skinAt(eye), {.rows = 5, .cols = 7});
  k.cord("thread", {P(0.13, 0.13), P(0.08, 0.02), P(0.13, -0.09)}, r * 0.018, k.skinAt, {.cols = 5});
  // the knot at the nape, two ears of linen
  const RingPoint& top = s[0];
  const Skin sk = k.skinAt(top.p);
  k.bead("linen", top.p + top.n * (t * 0.6), r * 0.13, sk);
  for (int g : {1, -1}) k.lock(top.p + top.n * t, Vec3(g * 0.9, 0.55, -0.25), {.len = r * 0.6, .wide = r * 0.16, .thick = 0.25, .droop = 0.35, .skin = sk, .sink = "linen", .belly = 0.7});
}

void rubberRing(Kit& k) {
  const Along at = along(k, k.opt("build") == "seal" ? 5.35 : 5.0);
  const Vec3 &c = at.c, &z = at.z;
  constexpr int n = 64;
  const List<RingPoint> q = k.ring(c, z, n, 0, false);
  double sum = 0, most = -INF;
  for (const RingPoint& e : q) { const double d = e.p.distanceTo(c); sum += d, most = max(most, d); }
  const double R = 0.23 * sum / n + 0.008;
  const Skin skin = k.trunkAt(ringAt(q, 0).p.lerp(c, 0.3));
  // (a ring is a ring: as round as what is in it allows)
  List<Vec3> mid;
  for (const RingPoint& e : q) { const Vec3 d = e.p - c; const double l = d.length(); mid.push_back(c + d * ((lerp(l, most, 0.45) + R * 0.86) / l)); }
  tyre(k, {"red", "white"}, 8, mid, z, R, skin);
  // the rope, held by four bands
  const auto way = [&](int i) { return Vec3((mid[i % n] - c).normalize()); };
  for (int g : {4, 20, 36, 52}) {
    for (int e : {-1, 1}) {
      const Vec3 &u = mid[(g + e * 2 + n) % n], o = way(g + e * 2 + n);
      List<Vec3> band;
      for (int i = 0; i < 16; i++) { const double b = (i / 16.0) * TAU; band.push_back(u + o * (cos(b) * R * 1.04) + z * (sin(b) * R * 1.04)); }
      sweep(k.sink("rope"), band, R * 0.09, skin, {.closed = true, .cols = 6});
    }
    k.bead("rope", mid[g] + way(g) * (R * 1.06), R * 0.2, skin);
    List<Vec3> rope;
    for (int i = 0; i < 5; i++) rope.push_back(mid[(g + i * 4) % n] + way(g + i * 4) * (R + R * (0.1 + 0.42 * sin((i / 4.0) * PI))));
    k.cord("rope", rope, R * 0.09, skin, {.cols = 6});
  }
  const Vec3 v = mid[56] + z * (R * 0.98);
  k.cord("valve", {v, v + z * (R * 0.22)}, R * 0.16, skin);
}

void captain(Kit& k) {
  const bool lies = k.opt("build") == "seal";
  /** Where along the body, how far round it, how far off. */
  const List<V3> places = lies
    ? List<V3>{{1.7, 82, 0.012}, {2.6, 86, 0.012}, {3.5, 80, 0.013}, {4.1, 72, 0.016}, {4.75, 128, 0.014}, {5.1, 180, 0.012}, {6.0, 180, 0.01}}
    : List<V3>{{1.9, 82, 0.012}, {2.8, 86, 0.012}, {3.5, 80, 0.014}, {4.0, 74, 0.018}, {4.6, 128, 0.014}, {4.95, 180, 0.012}, {5.9, 180, 0.01}};
  const double t = 0.007, r = k.need("neck").r;
  const canids::Draped coat = drape(k, "cloth", mapped(places, [&](const V3& e) { const Along at = along(k, e[0]); return canids::Section{.c = at.c, .z = at.z, .off = e[2] * 0.7, .arc = V2{-e[1], e[1]}}; }), {.thick = t, .rows = 26, .cols = 48, .hem = "braid", .limbs = false, .skin = k.trunkAt});
  const int nc = int(coat.grid[0].size()) - 1, last = int(coat.grid.size()) - 1;
  // where it closes: the lapels, two rows of buttons
  const auto front = [&](int row, double deg) {
    const double j = ((deg + 180) / 360) * nc;
    const int a = int(floor(clamp(j, 0, nc - 1)));
    const List<Vec3> &g = coat.grid[row], &o = coat.nor[row];
    return RingPoint{g[a].clone().lerp(g[a + 1], j - a), o[a].clone().lerp(o[a + 1], j - a).normalize()};
  };
  for (int row : {last - 5, last - 3, last - 1}) for (int g : {1, -1}) stud(k, "button", front(row, g * 158), r * 0.1);
  k.cord("braid", mapped(List<int>{last, last - 2, last - 4, last - 6}, [&](int row) { const RingPoint q = front(row, 179.5); return q.p + q.n * 0.002; }), Girth(0.0035, 0.007), k.trunkAt, {.up = front(last - 3, 180).n});
  // a standing collar with its braid, a piece of shirt in it
  const Along neck = along(k, 6.05);
  k.strap("collar", neck.c, neck.z, {.wide = r * 0.42, .thick = r * 0.11, .off = 0.006, .skin = k.skinAt});
  k.strap("braid", neck.c + neck.z * (r * 0.2), neck.z, {.wide = r * 0.09, .thick = r * 0.17, .off = 0.004, .round = true, .skin = k.skinAt});
  k.strap("shirt", neck.c + neck.z * (r * 0.29), neck.z, {.wide = r * 0.14, .thick = r * 0.09, .off = 0.003, .round = true, .skin = k.skinAt});
  // the shoulders: a board, a brush of gold thread
  const Along breast = along(k, lies ? 4.5 : 4.45);
  k.sides([&](int g) {
    const RingPoint q = ringAt(k.ring(breast.c, breast.z, 48, 0.012 + t), g * 0.155);
    const Laid at = laid(k, "braid", q.p, {.r = {r * 0.4, r * 0.34}, .thick = 0.008, .shape = boxed(3), .up = breast.z, .off = 0.014 + t, .skin = k.trunkAt, .rows = 4, .cols = 20, .trunk = true});
    const Skin sk = k.trunkAt(q.p);
    for (int i = 0; i < 13; i++) {
      const double a = lerp(-1.15, 1.15, i / 12.0);
      const RingPoint e = at(-cos(a) * 0.98, sin(a) * 0.98);
      k.lock(e.p + e.n * -0.003, q.n * -0.25 + Vec3(g * 0.75, -0.75, 0), {.len = r * 0.42, .wide = r * 0.055, .thick = 0.9, .droop = 0.25, .skin = sk, .points = 3, .sink = "braid", .belly = 0.5});
    }
    stud(k, "button", at(0.45, 0, 0.004), r * 0.07, sk);
  });
  // half a belt behind, with a button at each end
  const int row = int(round(last * 0.3));
  const List<RingPoint> half = filled(13, [&](int i) { return front(row, lerp(-46, 46, i / 12.0)); });
  ribbon(k, "cloth", mapped(half, [](const RingPoint& q) { return q.p + q.n * 0.004; }), r * 0.1, 0.0045, half[6].n, k.trunkAt);
  for (int i : {0, 12}) stud(k, "button", {half[i].p + half[i].n * 0.008, half[i].n}, r * 0.075);
}

List<WearDef> wardrobe() {
  const auto plastic = [](const char* color) { return ChannelLook{"plastic", color}; };
  return {
    {.id = "seal-ball", .label = "Ball on the nose", .about = "Six gores of rubber, blown up hard. It has never been dropped.", .slot = "face",
     .channels = {{"red", rubber("#d5402f")}, {"white", rubber("#f4eee0")}, {"blue", rubber("#2f7fb0")}, {"yellow", rubber("#efbf3a")}, {"cap", rubber("#d5402f")}}, .build = ball},
    {.id = "seal-fish", .label = "Herring", .about = "Paid for work done. It is held, not eaten: the next trick is still to come.", .slot = "face",
     .channels = {{"silver", plastic("#c3ccd0")}, {"back", plastic("#3d6078")}, {"fin", plastic("#8fa3ab")}, {"eye", plastic("#20262b")}, {"gill", plastic("#b5706a")}}, .build = herring},
    {.id = "seal-monocle", .label = "Monocle", .about = "A gold rim, a black cord and an opinion of everybody else on this beach.", .slot = "face",
     .channels = {{"rim", metal("#c9a24c")}, {"lens", {"glass", "#dfeef2", 0.28}}, {"cord", leather("#241f1e")}}, .build = monocle},
    {.id = "seal-sailor", .label = "Sailor's cap", .about = "White as the foam, with two ribbons that have been in every wind there is.", .slot = "head",
     .channels = {{"cloth", cloth_("#f3f0e6")}, {"band", cloth_("#27406b")}, {"trim", cloth_("#d8b65a")}, {"pompon", knit("#c93a34")}}, .build = sailorCap},
    {.id = "seal-bowler", .label = "Bowler hat", .about = "Stiff felt, a curled brim and a herring feather, which is to say a gull one.", .slot = "head",
     .channels = {{"felt", felt("#37302e")}, {"band", cloth_("#7b2f36")}, {"feather", plastic("#e8e2d2")}, {"quill", plastic("#b48f4a")}}, .build = bowler},
    {.id = "seal-earmuffs", .label = "Earmuffs", .about = "For one whose ears are two small holes: it is the thought that keeps warm.", .slot = "head",
     .channels = {{"fluff", {"fur", "#e58fa4"}}, {"band", plastic("#f1ead8")}, {"cup", plastic("#c9607c")}}, .build = earmuffs},
    {.id = "seal-ruff", .label = "Circus ruff", .about = "Two rows of starched pleats, a satin band and a bow. The show begins at eight.", .slot = "neck",
     .channels = {{"cloth", cloth_("#f6f0e2")}, {"under", cloth_("#d6473d")}, {"edge", cloth_("#e8b440")}, {"band", cloth_("#d6473d")}}, .build = ruff},
    {.id = "seal-scarf", .label = "Scarf", .about = "Knitted by somebody who had no idea how long a neck is, and went on to be safe.", .slot = "neck",
     .channels = {{"wool", {"stripe", "#2f7a72"}}, {"fringe", knit("#e9c65a")}}, .build = scarf},
    {.id = "seal-napkin", .label = "Napkin", .about = "Tied on before the fish is so much as ordered. The embroidery is a hint.", .slot = "neck",
     .channels = {{"linen", cloth_("#f5efdf")}, {"hem", cloth_("#c9473d")}, {"thread", cloth_("#3a6f94")}}, .build = napkin},
    {.id = "seal-ring", .label = "Rubber ring", .about = "It swims like a torpedo and wears this all the same. Rules of the pool.", .slot = "body",
     .channels = {{"red", rubber("#d8492f")}, {"white", rubber("#f3ede0")}, {"rope", straw("#d9b877")}, {"valve", rubber("#33383c")}}, .build = rubberRing},
    {.id = "seal-captain", .label = "Captain's coat", .about = "Navy cloth, two rows of brass and gold on the shoulders. He went down with nothing: he swam.", .slot = "body",
     .channels = {{"cloth", cloth_("#27365c")}, {"braid", cloth_("#d9b04e")}, {"button", metal("#d8b152")}, {"collar", cloth_("#a83236")}, {"shirt", cloth_("#f2ecdd")}}, .build = captain},
  };
}

// ---- the animal -------------------------------------------------------------------------------------------------------------------------------------
/** (Nothing of it bobs or nods: see `gait`.) */
Named<Gait> gaits() {
  return {
    {"walk", {.time = 1.75, .stride = 1.35, .down = 0.56, .lift = {0.24, 0.12}, .ahead = {0.06, 0}, .flex = {0, 0}, .curl = 0, .tip = 12, .sway = 0, .roll = 0, .bend = 0}},
    {"gallop", {.time = 0.98, .stride = 2.05, .down = 0.42, .lift = {0.3, 0.2}, .ahead = {-0.05, 0}, .flex = {0, 0}, .curl = 0, .tip = 16, .carry = 0, .sway = 0, .roll = 0, .bend = 0}},
    {"stalk", {.time = 2.6, .stride = 1.1, .down = 0.66, .lift = {0.16, 0.08}, .flex = {0, 0}, .curl = 0, .tip = 8, .carry = 0, .sway = 0, .roll = 0, .bend = 0}},
  };
}
SpeciesDef seal() {
  const Named<Gait> onHands{{"walk", {.time = 1.35, .stride = 1.1}}, {"gallop", {.time = 0.85, .stride = 1.75}}};
  return {
    .id = "seal",
    .label = "Seal",
    .about = "A sausage on land and a bird under water, with the biggest eyes on the beach.",
    .group = "cold",
    .plan = "quadruped",
    .scale = 1.5,
    .sliders = {
      {"trunk", {"Length", 0.75, 1.35}},
      {"bulk", {"Fat", 0.65, 1.35}},
      {"neck", {"Neck", 0.7, 1.5}},
      {"head", {"Head", 0.7, 1.5}},
      {"muzzle", {"Muzzle", 0.6, 2.2}},
      {"eyes", {"Eyes", 0.6, 1.35}},
      {"whiskers", {"Whiskers", 0.4, 1.8}},
      {"flippers", {"Flippers", 0.7, 1.4}},
      {"nose", {"Trunk of a nose", 0, 1.5, 0}},
      {"tusks", {"Tusks", 0, 1.6, 0}},
      {"folds", {"Folds of hide", 0, 1.5, 0.2}},
      {"fluff", {"Fluff", 0, 1.5, 0}},
    },
    .options = {{"build", {"Build", {"seal", "sealion", "walrus"}}}},
    .patterns = {"spots", "blotches", "plain", "white", "harp", "counter", "scars", "mane", "hide"},
    .shapedBy = {"pattern"},
    .colors = {{"coat", "#9aa3a8"}, {"back", "#737d85"}, {"belly", "#d9d6c8"}, {"spot", "#434a52"}, {"ring", "#cfd2cb"}, {"mark", "#2c2b30"}, {"dark", "#3b4046"}, {"flipper", "#6b747b"}, {"pad", "#c9c7ba"}, {"eyes", "#2a1b14"}, {"nose", "#26262b"}, {"mouth", "#6b3a40"}, {"tongue", "#d97f86"}, {"tusk", "#f1e6c9"}},
    .breeds = {
      {"harbour", {.label = "Harbour seal", .about = "Round, spotted and curious: the head that watches from between the moored boats."}},
      {"grey", {.label = "Grey seal", .about = "Bigger, with a long straight nose and a coat like wet rock.", .size = 1.3, .body = {{"muzzle", 1.45}, {"head", 0.95}, {"eyes", 0.88}, {"trunk", 1.06}, {"folds", 0.5}}, .pattern = "blotches",
        .colors = {{"coat", "#7d8076"}, {"back", "#54584f"}, {"belly", "#aaa796"}, {"spot", "#33352f"}, {"ring", "#c4c1ae"}, {"flipper", "#4c4f49"}, {"pad", "#97968a"}, {"dark", "#2b2c29"}}}},
      {"harp", {.label = "Harp seal", .about = "Silver, with a black face and a black harp on its back.", .size = 1.08, .body = {{"bulk", 1.04}, {"muzzle", 0.95}}, .pattern = "harp",
        .colors = {{"coat", "#cdd2cf"}, {"back", "#c2c9c8"}, {"belly", "#ecebe0"}, {"mark", "#2a2a30"}, {"flipper", "#8f979a"}, {"dark", "#4b5054"}}}},
      {"pup", {.label = "White pup", .about = "Three weeks old, all eyes and wool, and waiting to be fed.", .size = 0.56, .body = {{"head", 1.34}, {"muzzle", 0.7}, {"eyes", 1.12}, {"trunk", 0.82}, {"bulk", 0.98}, {"neck", 0.78}, {"flippers", 0.92}, {"whiskers", 0.7}, {"fluff", 1}, {"folds", 0}}, .pattern = "white",
        .colors = {{"coat", "#f4efdf"}, {"back", "#f7f3e6"}, {"belly", "#e6dcc2"}, {"flipper", "#d9cfb8"}, {"pad", "#efe7d3"}, {"dark", "#a89a80"}, {"nose", "#1f1f24"}}}},
      {"leopard", {.label = "Leopard seal", .about = "Long, lean and wide in the jaw: the only one the penguins are afraid of.", .size = 1.85, .body = {{"trunk", 1.24}, {"bulk", 0.82}, {"neck", 1.3}, {"head", 1.22}, {"muzzle", 2.05}, {"eyes", 0.72}, {"whiskers", 0.5}, {"flippers", 1.25}, {"folds", 0}}, .pattern = "counter",
        .colors = {{"coat", "#7e8891"}, {"back", "#4c555e"}, {"belly", "#dcdcd2"}, {"spot", "#525b64"}, {"ring", "#2f363d"}, {"flipper", "#4c555e"}, {"pad", "#cfd0c8"}, {"dark", "#262c32"}}}},
      {"elephant", {.label = "Elephant seal", .about = "Three tons of bull with a trumpet for a nose, written all over by the others.", .size = 2.9, .body = {{"bulk", 1.22}, {"head", 0.95}, {"muzzle", 1.1}, {"eyes", 0.72}, {"nose", 1.1}, {"folds", 1}, {"whiskers", 0.6}, {"flippers", 0.9}, {"neck", 1.05}}, .pattern = "scars",
        .colors = {{"coat", "#8d7560"}, {"back", "#6e5a4a"}, {"belly", "#b49a7c"}, {"mark", "#c58d78"}, {"ring", "#dcbfa2"}, {"flipper", "#5d4c40"}, {"pad", "#a48a70"}, {"dark", "#40332b"}, {"nose", "#33292a"}}}},
      {"sealion", {.label = "Sea lion", .about = "Walks on its hands, barks like a dog and would do anything for a herring.", .size = 1.35, .body = {{"muzzle", 1.3}, {"eyes", 0.95}}, .options = {{"build", "sealion"}}, .pattern = "plain",
        .colors = {{"coat", "#7a5238"}, {"back", "#5f3d2a"}, {"belly", "#99704d"}, {"flipper", "#3a2a24"}, {"pad", "#8c6446"}, {"dark", "#2f201a"}, {"nose", "#241c1b"}}, .gaits = onHands}},
      {"furseal", {.label = "Fur seal", .about = "A pointed face, long ears and a grizzled cape over the shoulders.", .size = 1.05, .body = {{"muzzle", 1.05}, {"head", 0.98}, {"whiskers", 1.5}, {"fluff", 0.95}, {"bulk", 0.98}, {"flippers", 1.15}, {"trunk", 0.94}}, .options = {{"build", "sealion"}}, .pattern = "mane",
        .colors = {{"coat", "#6d5f56"}, {"back", "#4c423d"}, {"belly", "#b9a183"}, {"ring", "#cbbfae"}, {"flipper", "#2f2927"}, {"pad", "#a08a72"}, {"dark", "#372e2b"}}, .gaits = onHands}},
      {"walrus", {.label = "Walrus", .about = "A heap of folded leather with two teeth and a moustache, and nothing on earth to do.", .size = 1.9, .body = {{"tusks", 1}, {"folds", 1.1}, {"muzzle", 0.8}, {"whiskers", 1}}, .options = {{"build", "walrus"}}, .pattern = "hide",
        .colors = {{"coat", "#a9745a"}, {"back", "#8d5e4a"}, {"belly", "#c79680"}, {"dark", "#5f3b30"}, {"flipper", "#6f4839"}, {"pad", "#d3aa8c"}, {"nose", "#4a2f2b"}, {"eyes", "#3a2218"}}, .gaits = {{"walk", {.time = 1.7, .stride = 1.05}}, {"gallop", {.time = 1.05, .stride = 1.6}}}}},
    },
    .skeleton = skeleton,
    .jawOpen = 8,
    .lidShut = 84,
    .flesh = flesh,
    .paint = paint,
    .fur = FurLook{.len = 0.032, .gap = 0.0095, .much = 0.2, .dark = 0.22, .light = 0.16},
    .parts = parts,
    .channels = {{"eyeWhite", {"eye", "#5a4438"}}, {"whisker", {.kind = "plastic", .color = "#efe8d6", .ink = false}}, {"tusk", {"plastic", "tusk"}}, {"nose", {"rubber", "nose"}}, {"nostril", {"eye", "#120f12"}}, {"tongue", {"skin", "tongue"}}, {"claw", {"leather", "#2c2a2b"}}},
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Neck3")[2] && y > k.j("Head")[1] - 0.12 ? 2.2 : 1; },
    .manner = {.neck = 0, .head = 0},
    .gaits = gaits(),
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_seal() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::seal());
}
}  // namespace fx
