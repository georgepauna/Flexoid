#include "../../core/builder.h"
#include "../../core/math.h"
#include "../../core/prims.h"
#include "../clips/quadruped.h"
#include "../flippers.h"
#include "../gait.h"
#include "../kit.h"
#include "../paint.h"
#include "../pose.h"
#include "duck.h"

namespace fx::animals {

namespace {

using namespace flippers;
using namespace waterside;

// ---- how it is put together ------------------------------------------------------------------------------------------------------------------------
/** The upper shell: half as long and half as wide, how high over its rim and where highest; how square its outline is (2 an oval) and its long section; wider ahead (over 0) or behind; how far the rim is raised over the neck. */
struct Shell { double L = 0, W = 0, dome = 0, apex = 0, n = 0, m = 0, taper = 0, lift = 0; };
const Named<Shell>& SHELLS() {
  static const Named<Shell> all{
    {"dome", {.L = 0.315, .W = 0.24, .dome = 0.225, .apex = -0.03, .n = 2.5, .m = 2.6, .taper = -0.07, .lift = 0.058}},
    {"box", {.L = 0.3, .W = 0.235, .dome = 0.205, .apex = -0.02, .n = 2.5, .m = 2.6, .taper = -0.05, .lift = 0.052}},
    {"saddle", {.L = 0.325, .W = 0.235, .dome = 0.215, .apex = -0.05, .n = 2.5, .m = 2.3, .taper = -0.03, .lift = 0.075}},
    {"flat", {.L = 0.325, .W = 0.25, .dome = 0.135, .apex = -0.02, .n = 2.4, .m = 2.6, .taper = -0.1, .lift = 0.042}},
    {"keeled", {.L = 0.31, .W = 0.25, .dome = 0.12, .apex = -0.02, .n = 2.6, .m = 2.8, .taper = -0.12, .lift = 0.05}},
    {"heart", {.L = 0.345, .W = 0.27, .dome = 0.12, .apex = 0.07, .n = 2.15, .m = 2.2, .taper = 0.17, .lift = 0.016}},
    {"leather", {.L = 0.38, .W = 0.235, .dome = 0.13, .apex = 0.09, .n = 2, .m = 2, .taper = 0.24, .lift = 0.012}},
    {"soft", {.L = 0.33, .W = 0.285, .dome = 0.06, .apex = 0, .n = 2.15, .m = 3, .taper = 0.02, .lift = 0.032}},
  };
  return all;
}
/** What it goes on: how high its belly and the rim of its shell are, its neck from inside the shell to the head, its limbs, its tail. */
struct Feet { double belly = 0, rim = 0; List<YZ> neck; YZ head{}; LimbJoints fore, hind; YZ tail{}; };
const Named<Feet>& FEET() {
  static const Named<Feet> all{
    {"pillar", {
      .belly = 0.082, .rim = 0.166, .neck = {{0.122, 0.1}, {0.116, 0.205}, {0.119, 0.345}, {0.17, 0.416}}, .head = {0.25, 0.448},
      .fore = {.root = {0.115, 0.122, 0.2}, .elbow = {0.19, 0.1, 0.235}, .wrist = {0.21, 0.042, 0.262}, .palm = {0.21, 0.038, 0.27}, .tips = {0.211, 0.026, 0.294}, .end = {0.212, 0.02, 0.318}},
      .hind = {.root = {0.112, 0.12, -0.19}, .elbow = {0.18, 0.098, -0.17}, .wrist = {0.188, 0.042, -0.212}, .palm = {0.188, 0.038, -0.204}, .tips = {0.189, 0.026, -0.18}, .end = {0.19, 0.02, -0.156}},
      .tail = {0.12, -0.25},
    }},
    {"webbed", {
      .belly = 0.04, .rim = 0.108, .neck = {{0.078, 0.1}, {0.076, 0.21}, {0.084, 0.328}, {0.124, 0.394}}, .head = {0.186, 0.428},
      .fore = {.root = {0.12, 0.074, 0.205}, .elbow = {0.212, 0.066, 0.232}, .wrist = {0.243, 0.024, 0.288}, .palm = {0.247, 0.021, 0.298}, .tips = {0.266, 0.015, 0.33}, .end = {0.284, 0.011, 0.366}},
      .hind = {.root = {0.115, 0.072, -0.2}, .elbow = {0.204, 0.066, -0.19}, .wrist = {0.24, 0.024, -0.25}, .palm = {0.246, 0.021, -0.256}, .tips = {0.274, 0.014, -0.286}, .end = {0.304, 0.01, -0.326}},
      .tail = {0.08, -0.26},
    }},
    {"flipper", {
      .belly = 0.002, .rim = 0.072, .neck = {{0.045, 0.14}, {0.05, 0.24}, {0.068, 0.325}, {0.094, 0.382}}, .head = {0.118, 0.425},
      .fore = {.root = {0.15, 0.044, 0.235}, .elbow = {0.262, 0.042, 0.29}, .wrist = {0.34, 0.024, 0.262}, .palm = {0.354, 0.021, 0.252}, .tips = {0.46, 0.015, 0.15}, .end = {0.55, 0.011, 0.01}},
      .hind = {.root = {0.1, 0.04, -0.25}, .elbow = {0.148, 0.036, -0.29}, .wrist = {0.168, 0.022, -0.33}, .palm = {0.174, 0.02, -0.34}, .tips = {0.206, 0.013, -0.386}, .end = {0.236, 0.01, -0.43}},
      .tail = {0.05, -0.29},
    }},
  };
  return all;
}
/** One horny plate of the back, laid out flat: its middle, and the plates it borders on (which way, half as far as their middles are apart). */
struct Plate {
  struct Near { double x, y, d; };
  V2 c{};
  bool spine = false;
  List<Near> near;
  int id = 0;
};
/** Places in the head's own size, from its joint. */
struct HeadAt {
  YZ j{};
  double hs = 1;
  V3 operator()(double x, double y, double z) const { return {x * hs, j[0] + y * hs, j[1] + z * hs}; }
  V3 operator()(const V3& p) const { return (*this)(p[0], p[1], p[2]); }
};
struct Form : Feet {
  Shell S;
  /** How thick the neck is drawn. */
  double nw = 1;
  double hs = 1, m = 0, skull = 1;
  HeadAt h;
  List<YZ> tails;
  List<Plate> plates;
  double Wa = 0, La = 0;
};
List<Plate> laidOut(const Form& f);
double steep(const Shell& S);
/** The build with its sliders: everything asks here where things are, the paint too. */
const Form& formOf(const Traits& t) {
  return t.kept.get<Form>([&] {
    const auto& b = t.body;
    const Feet* own = FEET().find(t.options["feet"]);
    const Shell* shell = SHELLS().find(t.options["shell"]);
    const Feet& B = own ? *own : FEET().at("pillar");
    const Shell &dome = SHELLS().at("dome"), &S0 = shell ? *shell : dome;
    const bool swims = t.options["feet"] == "flipper";
    Shell S = S0;
    S.W = S0.W * b["shell"], S.dome = S0.dome * b["dome"];
    const double up = swims ? 0 : (b["legs"] - 1) * B.fore.root[1] * 0.9, dx = (S0.W * (b["shell"] - 1)) * 0.8 + (S0.W - dome.W) * 0.35, dz = S0.L - dome.L, FT = b["feet"];
    const auto move = [&](const LimbJoints& l, int g) {
      const auto J = [&](const V3& p, double r) { return V3{p[0] + dx, p[1] + up * r, p[2] + g * dz * 0.8}; };
      const V3& P = l.palm;
      const auto out = [&](const V3& p) { return J({P[0] + (p[0] - P[0]) * FT, P[1] + (p[1] - P[1]), P[2] + (p[2] - P[2]) * FT}, 0); };
      return LimbJoints{.root = J(l.root, 1), .elbow = J(l.elbow, 0.62), .wrist = J(l.wrist, 0), .palm = J(P, 0), .tips = out(l.tips), .end = out(l.end)};
    };
    // (the neck grows from where it leaves the shell)
    const double nk = b["neck"];
    const YZ from = B.neck[1];
    const auto N = [&](const YZ& p) { return YZ{from[0] + up + (p[0] - from[0]) * lerp(1, nk, p[1] > from[1] ? 1 : 0) + S.lift * 0.5 * smoothstep(0.24, 0.42, p[1]), from[1] + (p[1] - from[1]) * lerp(1, nk, p[1] > from[1] ? 0.72 : 0) + dz * 0.8}; };
    const double hs = 1.18 * b["head"] * (1 + 0.2 * t.toon), nw = (0.6 + (0.4 * hs) / 1.18) * (swims ? 1.12 : 1) * b["thick"];
    constexpr double over[] = {0.02, 0.05, 0.046, 0.044};
    const YZ T0{B.tail[0] + up, B.tail[1] - dz * 0.8};
    const double long_ = 0.115 * b["tail"], droop = min(0.75, (T0[0] - 0.02) / max(0.05, long_));
    Form f;
    f.belly = B.belly + up, f.rim = B.rim + up;
    f.neck = mapped(mapped(B.neck, N), [&](const YZ& p, int i) { return YZ{max(p[0], B.belly + up + over[i] * nw + 0.004), p[1]}; });
    f.head = N(B.head);
    f.fore = move(B.fore, 1), f.hind = move(B.hind, -1), f.tail = B.tail;
    f.S = S, f.nw = nw, f.hs = hs, f.m = 0.103 + 0.042 * b["snout"], f.skull = b["skull"], f.h = {f.head, hs};
    f.tails = mapped(List<double>{0, 0.38, 0.7, 1}, [&](double v) { return YZ{T0[0] - droop * long_ * (1 - pow(1 - v, 1.8)), T0[1] - long_ * v * (0.55 + 0.45 * v)}; });
    f.Wa = S.W * lerp(1, 1.42, steep(S)), f.La = S.L * lerp(1, 1.3, steep(S));
    f.plates = laidOut(f);
    return f;
  });
}

// ---- the shell --------------------------------------------------------------------------------------------------------------------------------------
/** How much of the shell is flank: 0 for a plate, 1 for half a ball. */
double steep(const Shell& S) { return smoothstep(0.05, 0.24, S.dome); }
/** Half as wide as the shell is at Z (-1 its end behind, 1 before), of its widest. */
double outline(const Shell& S, double Z) { return pow(max(0.0, 1 - pow(abs(Z), S.n)), 1 / S.n) * (1 + S.taper * Z); }
double rimAt(const Form& f, double z) { return f.rim + f.S.lift * pow(smoothstep(0.35, 0.98, z / f.S.L), 1.3); }
double domeAt(const Shell& S, double z) { return S.dome * sqrt(max(0.0, 1 - pow(abs(z > S.apex ? (z - S.apex) / (S.L - S.apex) : (S.apex - z) / (S.L + S.apex)), S.m))); }
/** Where the ring of the rim's plates begins (0 the top of the shell, 1 its edge). */
constexpr double MARGIN = 0.86, EDGE = 12;
List<Plate> laidOut(const Form& f) {
  struct At { double x, y; bool spine; };
  List<At> pts;
  for (double v : {0.68, 0.35, 0.0, -0.35, -0.68}) pts.push_back({0 * f.Wa, v * f.La, true});
  for (int g : {1, -1}) for (const V2& q : {V2{0.47, 0.52}, V2{0.585, 0.175}, V2{0.585, -0.19}, V2{0.46, -0.54}}) pts.push_back({g * q[0] * f.Wa, q[1] * f.La, false});
  return mapped(pts, [&](const At& p, int i) {
    Plate out{.c = {p.x, p.y}, .spine = p.spine, .id = i};
    for (int j = 0; j < int(pts.size()); j++) {
      const double a = pts[j].x, b = pts[j].y, d = hypot(a - p.x, b - p.y);
      if (!(j == i || d > 0.62 * f.La + 0.1)) out.near.push_back({(a - p.x) / d, (b - p.y) / d, d / 2});
    }
    return out;
  });
}
/** A place of the shell: which plate it is on (`kind` 1 of the back, 2 of the rim), 0 in its middle to 1 at its seam (`g`), how far that is (`e`), which way from the middle (`a`); and how far out it is, 1 at the edge. */
struct Horn { int kind = 0, id = 0; bool spine = false; double g = 0, e = 1, a = 0, out = 0, X = 0, Y = 0, dx = 0, dy = 0; };
Horn horn(const Form& f, double x, double y, double z) {
  const Shell& S = f.S;
  Horn o;
  const double Z = z / S.L, X = x / (S.W * (1 + S.taper * clamp(Z, -1, 1))), r = pow(pow(abs(X), S.n) + pow(abs(Z), S.n), 1 / S.n), hgt = max(0.0, (y - rimAt(f, z)) / S.dome), th = atan2(r, hgt), way = atan2(X, Z), k = steep(S), rho = min(1.0, lerp(min(1.0, r), th / (PI / 2), k));
  o.out = r;
  o.X = sin(way) * rho * f.Wa, o.Y = cos(way) * rho * f.La;
  if (rho > MARGIN) {
    // the rim: the same width of plate all the way round
    const double a = way / PI + 0.5 / EDGE, i = floor(a * EDGE), u = a * EDGE - i - 0.5, w = (PI / EDGE) * (abs(sin(way)) * S.L + abs(cos(way)) * S.W), deep = max(0.0, r - 1) * S.W * 1.1 + (rho - MARGIN) * 0.5 * (S.W + S.L) * lerp(1, 1.35, k), tall = (1 - MARGIN) * 0.5 * (S.W + S.L) * lerp(1, 1.35, k) + 0.025, q = clamp(deep / tall, 0, 1);
    o.kind = 2;
    o.id = 20 + (int(i) + int(EDGE) * 2) % (int(EDGE) * 2);
    // (they grow from their outer corner behind)
    const double gu = abs(u) * 2, gv = q < 0.62 ? (0.62 - q) / 0.62 : (q - 0.62) / 0.6;
    o.g = max(gu, gv);
    o.e = min((0.5 - abs(u)) * w, deep);
    o.a = atan2(u, q - 0.62);
    o.dx = u, o.dy = q;
    return o;
  }
  const double px = o.X, py = o.Y;
  double best = 1e9;
  const Plate* pl = &f.plates[0];
  for (const Plate& q : f.plates) { const double d = pow(px - q.c[0], 2) + pow(py - q.c[1], 2); if (d < best) best = d, pl = &q; }
  const double dx = px - pl->c[0], dy = py - pl->c[1];
  double g = 0, e = 1;
  for (const Plate::Near& q : pl->near) { const double v = dx * q.x + dy * q.y; if (v / q.d > g) g = v / q.d; if (q.d - v < e) e = q.d - v; }
  const double own = hypot(pl->c[0] / f.Wa, pl->c[1] / f.La), m = (rho - own) / (MARGIN - own), es = (MARGIN - rho) * 0.5 * (f.Wa + f.La);
  if (own > 0.1) g = max(g, m);
  o.kind = 1;
  o.id = pl->id;
  o.spine = pl->spine;
  o.g = min(1.0, g);
  o.e = min(e, es);
  o.a = atan2(dx, dy);
  o.dx = dx, o.dy = dy;
  return o;
}
bool scuted(const Traits& t) { const Str& s = t.options["shell"]; return s != "leather" && s != "soft"; }
/** Keels along the back: how near a place is to one, 0 to 1. Seven on a leatherback, that run together at its end; three on a snapper. */
double keels(const Form& f, const Traits& t, const Horn& H, double z) {
  const double u = H.X / f.Wa, Z = z / f.S.L;
  const auto one = [&](double at, double w) { return max(0.0, 1 - abs(abs(u) - at) / w); };
  if (t.options["shell"] == "leather") { const double q = u / (0.29 * (1 - 0.1 * Z)), i = round(q); return abs(i) > 3 ? 0 : max(0.0, 1 - abs(q - i) / 0.2); }
  return max(one(0, 0.085), t.options["shell"] == "keeled" ? one(0.44 * (1 - 0.35 * Z * Z), 0.09) : 0.0);
}
/** How far the shell stands out over its bare dome. */
double height(const Form& f, const Traits& t, double x, double y, double z) {
  const Shell& S = f.S;
  const auto& b = t.body;
  if (y < f.rim - 0.03) return 0;
  const double r = hypot(x / S.W, z / S.L);
  if (r > 1.32) return 0;
  // (what is over the rim before the shell is the neck, and not the shell)
  // (and nothing on its under side: the edge is clean)
  const Horn H = horn(f, x, y, z);
  const double rim = rimAt(f, z), in = (1 - smoothstep(1.12, 1.2, H.out)) * smoothstep(rim - 0.012, rim + 0.004, y);
  if (in <= 0) return 0;
  const Str& shell = t.options["shell"];
  double h = 0;
  if (shell == "leather") h = 0.013 * pow(keels(f, t, H, z), 1.3) * (0.8 + 0.2 * sin((z / 0.02) * TAU * 0.5)) * (H.kind == 1 ? 1 : 0.4);
  else if (shell == "soft") h = 0.0035 * smoothstep(0.62, 0.7, H.out) * (1 - smoothstep(0.95, 1.05, H.out)) * sin(atan2(x, z) * 40) * 0.5 + 0.004 * max(0.0, 1 - abs(x) / 0.03) * (H.kind == 1 ? 1 : 0);
  else {
    const double seam = exp(-pow(H.e / 0.007, 2));
    h = 0.004 * (1 - H.g * H.g) - (H.kind == 2 ? 0.0034 : 0.0062) * seam;
    if (H.kind == 1) {
      h += 0.034 * b["pyramid"] * pow(1 - H.g, 1.25);
      if (b["spikes"] > 0) { const double saw = clamp(1 - abs(H.dy / (0.17 * f.La) + 0.42) * 1.15, 0, 1); h += 0.03 * b["spikes"] * keels(f, t, H, z) * (0.25 + 0.75 * saw) * (1 - 0.6 * seam); }
    } else h += (0.006 * b["pyramid"] + 0.005 * b["flare"]) * (1 - H.g) + (b["spikes"] > 0 ? 0.034 * b["spikes"] * smoothstep(0.05, -0.75, z / S.L) * smoothstep(0.9, 1.04, H.out) * max(0.0, 1 - abs(H.dx + 0.12) * 2.2) : 0);
  }
  return h * in;
}

V3 EYE(const Traits& t) { return {0.0465 * (0.35 + 0.65 * t.body["skull"]), 0.0255, 0.068 + 0.006 * (t.body["snout"] - 1)}; }
Skel skeleton(const Traits& t) {
  const Form& f = formOf(t);
  const Shell& S = f.S;
  const HeadAt& h = f.h;
  const double mid = f.rim + 0.01;
  Skel s;
  // (the trunk does not bend: its bones are there to hang neck, limbs and tail on, and the shell goes with the root alone)
  s.bone("Body", nullptr, {0, mid, 0}).bone("Loin", "Body", {0, mid, -0.4 * S.L}).bone("Hips", "Loin", {0, mid - 0.005, -0.62 * S.L}).bone("Chest", "Body", {0, mid - 0.01, 0.25 * S.L});
  for (int i = 0; i < int(f.neck.size()); i++) s.bone("Neck" + text(i + 1), i ? "Neck" + text(i) : "Chest", {0, f.neck[i][0], f.neck[i][1]});
  s.bone("Head", "Neck4", h(0, 0, 0)).bone("Jaw", "Head", h(0, -0.012, 0.03)).bone("Tongue", "Jaw", h(0, -0.022, 0.055));
  s.pair("Eye", "Head", h(EYE(t))).pair("Lid", "Head", h(EYE(t)));
  if (t.options["shell"] == "box") s.bone("Door1", "Body", {0, f.belly + 0.016, 0.02}).bone("Door2", "Body", {0, f.belly + 0.016, 0.02});
  for (int i = 0; i < 3; i++) s.bone("Tail" + text(i + 1), i ? "Tail" + text(i) : "Hips", {0, f.tails[i][0], f.tails[i][1]});
  LimbJoints fore = f.fore, hind = f.hind;
  fore.crook = hind.crook = true;
  limb(s, "F", "Chest", fore);
  limb(s, "H", "Hips", hind);
  // (what the solver lays on the ground: the shell, and the neck and the head if they hang lower)
  List<Ring> rings;
  for (double Z : {-0.92, -0.7, -0.35, 0.0, 0.35, 0.7, 0.92}) rings.push_back({.bone = "Body", .at = {0, f.rim, Z * S.L}, .r = {S.W * outline(S, Z) * 1.04, domeAt(S, Z * S.L), abs(Z) > 0.8 ? 0.02 : f.rim - f.belly}});
  // (and what it rolls over: the corners of the belly plate and the edge)
  for (int g : {1, -1}) {
    for (double Z : {-0.5, -0.3, 0.2, 0.4}) rings.push_back({.bone = "Body", .at = {g * S.W * (abs(Z) > 0.35 ? 0.58 : 0.79), f.belly + 0.014, Z * S.L}, .r = {0.013, 0.013, 0.014}});
    for (double Z : {-0.7, -0.35, 0.0, 0.35, 0.7}) rings.push_back({.bone = "Body", .at = {g * S.W * outline(S, Z) * (1 + 0.085 * t.body["flare"]), rimAt(f, Z * S.L), Z * S.L * 1.03}, .r = {0.008, 0.012, 0.0125}});
  }
  for (int i : {1, 2, 3}) rings.push_back({.bone = "Neck" + text(i + 1), .and_ = "Neck" + text(i), .at = {0, f.neck[i][0], f.neck[i][1]}, .r = {0.05 * f.nw, 0.036 * f.nw, 0.046 * f.nw}});
  constexpr double wide[] = {0.05, 0.05, 0.025, 0.01}, high[] = {0.05, 0.062, 0.035, 0.02}, low[] = {0.042, 0.047, 0.036, 0.03};
  const double zs[] = {0.0, 0.05, f.m - 0.02, f.m + 0.005};
  for (int i = 0; i < 4; i++) rings.push_back({.bone = "Head", .at = h(0, 0, zs[i]), .r = {wide[i] * f.hs * f.skull, high[i] * f.hs, low[i] * f.hs}});
  hull(s, std::move(rings));
  s.kept.set<Form>(f);
  s.roles = {.front = {"Chest"}, .back = {"Loin", "Hips"}, .neck = {"Neck1", "Neck2", "Neck3", "Neck4"}, .head = "Head", .jaw = "Jaw", .tail = {"Tail1", "Tail2", "Tail3"}, .eye = "Eye", .lid = "Lid"};
  return s;
}

// ---- flesh ----------------------------------------------------------------------------------------------------------------------------------------
V3 mix3(const V3& a, const V3& b, double v) { return {lerp(a[0], b[0], v), lerp(a[1], b[1], v), lerp(a[2], b[2], v)}; }
/** The round foot of an elephant, a size smaller. */
void stump(Flesh& f, const Str& bone, const V3& p, double r) {
  f.tube({.part = "foot", .bones = {bone}, .keys = {{{p[0], 0.05, p[2] - 0.003}, {r * 0.92, r * 0.94}}, {{p[0], 0.008, p[2]}, {r, r * 1.04}}}, .k = 0.02, .side = {1, 0, 0}, .cap = 0.22});
}
/** Toes with skin between them: [how far each is turned out of the middle, how long it is]. */
List<V3> fanned(const V3& p, const V3& z, const List<V2>& toes) {
  const double dx = z[0] - p[0], dz = z[2] - p[2], L = hypot(dx, dz), a = atan2(dx, dz);
  return mapped(toes, [&](const V2& q) { const double c = a + q[0] * DEG; return V3{p[0] + sin(c) * L * q[1], z[1], p[2] + cos(c) * L * q[1]}; });
}
void paddle(Flesh& f, const Str& a, const Str& b, const Str& c, const V3& w, const V3& p, const V3& z, const List<V2>& toes, double size) {
  web(f, {.part = "foot", .bones = {a, b, c}, .root = w, .ends = fanned(p, z, toes), .r = 0.0125 * (0.6 + 0.4 * size), .thick = 0.0105, .notch = 0.2});
}
MouthForm mouthOf(const Traits& t) {
  const Form& f = formOf(t);
  return {.corner = f.h(0, -0.012, 0.043), .tip = f.h(0, -0.0145, f.m + 0.012), .open = 7, .gap = 0.0045 * f.hs, .sag = 0.0035 * f.hs};
}

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const Traits& t = k.traits;
  const Form& F = formOf(t);
  const Shell& S = F.S;
  const HeadAt& h = F.h;
  const double hs = F.hs, m = F.m, q = F.skull;
  const LimbJoints &fore = F.fore, &hind = F.hind;
  const auto& b = t.body;
  const Str &feet = t.options["feet"], &shell = t.options["shell"];
  f.cell = 0.0125;
  const List<double> Zs{-0.985, -0.94, -0.84, -0.66, -0.42, -0.15, 0.12, 0.4, 0.64, 0.82, 0.93, 0.985};
  const double thin = shell == "soft" ? 0.62 : 1, brim = 1.0 + 0.085 * b["flare"];
  // (three eggs in one: their slope is even everywhere, which a tube's is not where it shuts. All of it goes with the root alone, so nothing runs out widely into what moves)
  for (int g : {1, 0, -1}) {
    const double y = F.rim + (g + 1) * 0.25 * S.lift, low = 0.03;
    f.tube({.part = "shell", .bones = {"Body"}, .keys = mapped(List<double>{-1, 1}, [&](double e) { return TubeKey{{0, y + 0.01 * e * (S.lift / S.L), 0.2 * S.L * g + 0.01 * e}, {S.W * (1 + S.taper * 0.42 * g) * (g ? 0.985 : 1.005), S.dome * (1 + (0.55 * S.apex * g) / S.L) * (g ? 0.965 : 1), low}}; }), .k = 0.008, .cap = (S.L * 0.79) / low});
  }
  f.tube({.part = "rim", .bones = {"Body"}, .keys = mapped(Zs, [&](double Z) { return TubeKey{{0, rimAt(F, Z * S.L) + 0.016 * b["flare"] * smoothstep(-0.3, -0.95, Z), Z * S.L * brim}, {S.W * outline(S, Z) * brim + 0.004, 0.0165 * thin, 0.0145 * thin}}; }), .k = 0.01, .e = 4, .cap = 0.9});
  // what is between the shells: it fills their middle and stands back behind their edges, so there is a hole for whatever is drawn in
  const double mid = (F.belly + F.rim) / 2 + 0.006, tall = (F.rim - F.belly) / 2 + 0.012, back = -0.7, ahead = 0.64;
  f.tube({.part = "inside", .bones = {"Body"}, .keys = mapped(List<V2>{{back, 0.5}, {-0.5, 0.72}, {-0.3, 0.95}, {0, 0.965}, {0.24, 0.93}, {0.44, 0.7}, {ahead, 0.5}}, [&](const V2& e) { const auto [Z, w] = e; return TubeKey{{0, mid + (rimAt(F, Z * S.L) - F.rim) * 0.6, Z * S.L}, {S.W * outline(S, Z) * w, tall, tall}}; }), .k = 0.01, .e = 3, .cap = 0.5});
  const double low = F.belly + 0.015, sole = feet == "flipper" ? 0.95 : 1;
  const List<V2> plate = shell == "box" ? List<V2>{{-0.95, 0.42}, {-0.86, 0.66}, {-0.5, 0.8}, {-0.34, 0.86}, {0.22, 0.86}, {0.42, 0.8}, {0.76, 0.66}, {0.88, 0.42}} : List<V2>{{-0.86, 0.3}, {-0.78, 0.46}, {-0.52, 0.58}, {-0.34, 0.84}, {0.22, 0.84}, {0.42, 0.6}, {0.66, 0.5}, {0.76, 0.34}};
  f.tube({.part = "plastron", .bones = shell == "box" ? List<Str>{"Door2", "Body", "Door1"} : List<Str>{"Body"}, .keys = mapped(plate, [&](const V2& e) { const auto [Z, w] = e; return TubeKey{{0, low + 0.012 * smoothstep(0.5, 0.85, Z), Z * S.L}, {S.W * w * sole, 0.0145, 0.0145}}; }), .k = 0.008, .e = 5, .cap = 0.8});
  if (scuted(t) || shell == "leather") f.relief([F = &F, t = &t](double x, double y, double z) { return height(*F, *t, x, y, z); }, 0.05);
  // the neck comes out of the hole, wrinkled, and wider at its root where the skin is rolled back
  // (it is of the trunk and no limb: a collar is measured on that)
  {
    const double w = F.nw;
    const List<YZ>& N = F.neck;
    f.tube({.part = "neck", .bones = {"Neck1", "Neck2", "Neck3", "Neck4", "Head"}, .keys = {
      {{0, N[1][0], N[1][1] - 0.02}, {0.058 * w, 0.042 * w, 0.05 * w}},
      {{0, N[2][0], N[2][1]}, {0.049 * w, 0.034 * w, 0.046 * w}},
      {{0, N[3][0], N[3][1]}, {0.044 * w, 0.044 * w}},
      {h(0, 0.006, 0.0), {0.046 * hs * lerp(1, q, 0.6), 0.043 * hs}},
    }, .k = 0.006});
    f.tube({.part = "head", .bones = {"Head"}, .keys = {
      {h(0, 0.01, 0.0), {0.05 * hs * q, 0.044 * hs, 0.042 * hs}},
      {h(0, 0.017, 0.035), {0.058 * hs * q, 0.05 * hs, 0.044 * hs}},
      {h(0, 0.016, 0.07), {0.05 * hs * (0.25 + 0.75 * q), 0.044 * hs, 0.038 * hs}},
      {h(0, 0.01, m - 0.026), {0.033 * hs * (0.4 + 0.6 * q), 0.034 * hs, 0.026 * hs}},
      {h(0, 0.007, m - 0.007), {0.021 * hs, 0.023 * hs, 0.017 * hs}},
    }, .k = 0.026 * hs});
    f.tube({.part = "jaw", .bones = {"Jaw"}, .keys = {
      {h(0, -0.02, 0.022), {0.048 * hs * q, 0.023 * hs}},
      {h(0, -0.025, 0.06), {0.041 * hs * q, 0.019 * hs}},
      {h(0, -0.024, m - 0.03), {0.027 * hs * (0.4 + 0.6 * q), 0.014 * hs}},
      {h(0, -0.021, m - 0.015), {0.016 * hs, 0.011 * hs}},
    }, .k = 0.014 * hs});
    if (shell == "soft") f.tube({.part = "head", .bones = {"Head"}, .keys = {{h(0, 0.014, m - 0.02), 0.017 * hs}, {h(0, 0.02, m + 0.012), 0.0105 * hs}, {h(0, 0.026, m + 0.04), {0.0125 * hs, 0.0105 * hs}}}, .k = 0.012 * hs});
    f.both([&] {
      const auto [ex, ey, ez] = EYE(t);
      f.ball({.part = "head", .bone = "Head", .at = h(0.036 * q, 0.0, 0.02), .r = {0.026 * hs, 0.028 * hs, 0.034 * hs}, .k = 0.02 * hs});
      f.ball({.part = "head", .bone = "Head", .at = h(ex * 0.88, ey + 0.0205, ez + 0.001), .r = {0.017 * hs, 0.0095 * hs, 0.026 * hs}, .k = 0.012 * hs, .turn = {6, 14, -16}});
      f.dig({.cut = "socket", .at = h(ex + 0.004, ey, ez + 0.002), .r = 0.0185 * hs * b["eyes"], .k = 0.008 * hs});
    });
    f.mouth(mouthOf(t));
    // wrinkles round the neck, closer where it bends, and the fold of skin it is drawn into the shell with
    const List<YZ> line{N[1], N[2], N[3], F.head};
    const int n = int(round(5 + 3 * b["neck"]));
    for (int i = 0; i < n; i++) {
      const double v = lerp(0.35, 2.75, (i + 0.5) / n);
      const int j = min(int(line.size()) - 2, int(floor(v)));
      const double u = v - j, ly = line[j + 1][0] - line[j][0], lz = line[j + 1][1] - line[j][1], l = hypot(ly, lz), y = lerp(line[j][0], line[j + 1][0], u), z = lerp(line[j][1], line[j + 1][1], u), dy = ly / l, dz = lz / l;
      const double r = lerp(0.056, 0.046, v / 3) * w, side = i % 2 ? 1 : 0.86;
      f.crease(mapped(List<double>{-1, -0.72, -0.4, 0, 0.4, 0.72, 1}, [&](double e) { const double c = e * 2.5 * side, x = sin(c) * r, u = cos(c) * r, lean = 0.012 * cos(c * 2 + i); return V3{x, y + u * dz + lean * dy, z - u * dy + lean * dz}; }), 0.0065, 0.0042 * (0.1 + 0.9 * b["folds"]), "neck");
    }
  }
  f.finer('z', F.head[1] - 0.01, F.head[1] + (m + 0.06) * hs, 1.45);
  f.both([&] {
    const V3 &r = fore.root, &e = fore.elbow, &w = fore.wrist, &p = fore.palm, &q1 = fore.tips, &z = fore.end;
    const double FT = b["feet"];
    f.limb("fore", 0.008, [&] {
      if (feet == "flipper") {
        f.tube({.part = "arm", .bones = {"LeftFin", "LeftForearm", "LeftHand"}, .keys = {{r, {0.058, 0.03}}, {e, {0.052, 0.027}}, {{w[0], w[1] + 0.004, w[2]}, {0.044 * FT, 0.02}}}, .k = 0.006, .side = {0, 0, 1}});
        const auto at = [&](double v) { return v < 0.45 ? mix3(p, q1, v / 0.45) : mix3(q1, z, (v - 0.45) / 0.55); };
        oar(f, {.part = "flipper", .bones = {"LeftHand", "LeftPalm", "LeftTips"}, .at = {{{w[0], w[1] - 0.001, w[2]}, 0.043 * FT}, {at(0.2), 0.058 * FT}, {at(0.55), 0.05 * FT}, {at(0.85), 0.032 * FT}, {at(0.99), 0.016 * FT}}, .lead = {0.75, 0, 0.66}, .thick = 0.0115, .edge = 0.0155});
      } else if (feet == "webbed") {
        f.tube({.part = "arm", .bones = {"LeftFin", "LeftForearm", "LeftHand"}, .keys = {{r, {0.04, 0.032}}, {e, {0.036, 0.031}}, {{w[0], w[1] + 0.004, w[2]}, {0.026, 0.021}}}, .k = 0.006});
        paddle(f, "LeftHand", "LeftPalm", "LeftTips", w, p, z, {{-44, 0.72}, {-22, 0.92}, {0, 1}, {22, 0.96}, {44, 0.78}}, FT);
      } else {
        f.tube({.part = "arm", .bones = {"LeftFin", "LeftForearm"}, .keys = {{r, {0.05, 0.044}}, {{e[0], e[1] + 0.002, e[2]}, {0.047, 0.042}}, {{w[0], w[1] + 0.012, w[2]}, {0.042 * (0.5 + 0.5 * FT), 0.036 * (0.5 + 0.5 * FT)}}}, .k = 0.006, .side = {0, 0, 1}});
        stump(f, "LeftPalm", p, 0.042 * FT);
      }
    });
    const V3 &a = hind.root, &c = hind.elbow, &s = hind.wrist, &u = hind.palm, &g = hind.end;
    f.limb("hind", 0.008, [&] {
      if (feet == "pillar") {
        f.tube({.part = "leg", .bones = {"LeftStern", "LeftShin"}, .keys = {{a, {0.054, 0.05}}, {{c[0], c[1], c[2] - 0.006}, {0.052, 0.046}}, {{s[0], s[1] + 0.012, s[2] + 0.004}, {0.046 * (0.5 + 0.5 * FT), 0.041 * (0.5 + 0.5 * FT)}}}, .k = 0.006, .side = {0, 0, 1}});
        stump(f, "LeftSole", {u[0], u[1], u[2] - 0.004}, 0.047 * FT);
      } else {
        const bool fl = feet == "flipper";
        f.tube({.part = "leg", .bones = {"LeftStern", "LeftShin", "LeftFoot"}, .keys = {{a, fl ? Radius(0.029) : Radius(0.04, 0.032)}, {c, fl ? Radius(0.027) : Radius(0.039, 0.032)}, {{s[0], s[1] + 0.003, s[2]}, fl ? Radius(0.028, 0.02) : Radius(0.027, 0.021)}}, .k = 0.006});
        paddle(f, "LeftFoot", "LeftSole", "LeftToes", s, u, g, fl ? List<V2>{{-30, 0.86}, {-10, 1}, {12, 1}, {34, 0.8}} : List<V2>{{-46, 0.78}, {-23, 0.95}, {0, 1}, {23, 0.98}, {46, 0.82}}, FT);
      }
    });
  });
  const double T = 0.4 + 0.6 * min(1.7, b["tail"]);
  const auto on = [&](int i, double z = 0) { return V3{0, F.tails[i][0], F.tails[i][1] + z}; };
  f.limb("tail", 0.01, [&] { f.tube({.part = "tail", .bones = {"Tail1", "Tail2", "Tail3"}, .keys = {{on(0, 0.03), 0.028 * T}, {on(0), 0.024 * T}, {on(1), 0.0165 * T}, {on(2), 0.0115 * T}, {on(3), 0.0045 + 0.001 * T}}, .k = 0.006}); });
}

/** How much of a place is lip, 0 to 1: a dark line on both sides of the slit. */
double lips(const Spot& p, const Traits& t) {
  const double hs = formOf(t).hs;
  const MouthForm m = mouthOf(t);
  const double gap = *m.gap, dy = m.tip[1] - m.corner[1], dz = m.tip[2] - m.corner[2], l = hypot(dy, dz), y = p.y - m.corner[1], z = p.z - m.corner[2], f = (y * dy + z * dz) / l, u = clamp(f / (l * 1.6), 0, 1), n = abs((y * dz - z * dy) / l - m.sag * 4 * u * (1 - u)), d = f < 0 ? hypot(f * 0.6, n) - gap / 2 : n - gap / 2 - f * tan((m.open * DEG) / 2);
  return 1 - smoothstep(0.0025 * hs, 0.0045 * hs, d);
}

// ---- how it is painted ------------------------------------------------------------------------------------------------------------------------------
/** How far a number is from the middle between two whole ones. */
double off(double v) { return abs(v - floor(v) - 0.5); }
/** The back: horn that has grown a ring a year round the first small plate, and what is drawn on it. */
void shellPaint(Spot& p, const Rec<RGB>& c, const Traits& t, const Form& F, double n) {
  const Str& pat = t.pattern;
  const Horn H = horn(F, p.x, p.y, p.z);
  const bool under = p.y < rimAt(F, p.z) - 0.004 && p.ny < -0.1, rim = H.kind == 2;
  const double a = H.a + H.id * 1.7, id = noise(H.id * 3.1, 0.5, 0.5, 1, t.seed + 2);
  p.set(rim ? c["rim"] : c["shell"]);
  if (under) { p.set(c["belly"]).tone(0.8); if (scuted(t)) p.mix(c["seam"], 0.7 * (1 - edge(H.e, 0.003, 0.003))); return; }
  if (!scuted(t)) {
    if (pat == "leather") {
      const Cell q = cells(p.x, p.y, p.z, 0.026, t.seed + 5, 0.9);
      const double k = keels(F, t, H, p.z);
      p.mix(c["seam"], 0.35 * edge(noise(p.x, p.y, p.z, 0.05, 2), 0.5, 0.3)).mix(c["streak"], (1 - edge(q.d, 0.1 + 0.16 * q.id, 0.06)) * 0.9).mix(c["areola"], 0.5 * edge(k, 0.62, 0.2) * (rim ? 0 : 1));
    } else {
      const Cell q = cells(p.x + 0.3 * n * 0.05, p.y, p.z, 0.06, t.seed + 4, 0.85);
      const double r = 0.2 + 0.12 * q.id;
      p.mix(c["streak"], (1 - edge(abs(q.d - r), 0.05, 0.04)) * (H.out < 0.93 ? 0.9 : 0)).mix(c["streak"], 0.35 * (1 - edge(q.d, r, 0.04)) * (H.out < 0.93 ? 1 : 0));
      p.mix(c["rim"], edge(H.out, 0.95, 0.012)).mix(c["seam"], 0.8 * (1 - edge(abs(H.out - 0.95), 0.012, 0.008)));
      p.mix(c["seam"], 0.25 * edge(cloud(p.x, p.y, p.z, 0.05, 8), 0.58, 0.08));
    }
    return;
  }
  const double g = clamp(H.g + 0.09 * n, 0, 1), first = 0.27;
  if (pat == "rings") p.mix(c["seam"], 0.72 * edge(g + 0.06 * sin(a * 3), 0.74, 0.12)).mix(c["areola"], 0.85 * (1 - edge(g, first, 0.05)) * (rim ? 0.7 : 1));
  if (pat == "mud") p.mix(c["streak"], 0.85 * edge(cloud(p.x, p.y, p.z, 0.07, t.seed + 3) + 0.18 * (g - 0.5), 0.55, 0.05)).mix(c["seam"], 0.4 * edge(cloud(p.x, p.y, p.z, 0.04, t.seed + 8), 0.6, 0.05));
  if (pat == "plain") p.mix(c["areola"], 0.35 * (1 - edge(g, 0.4, 0.3)));
  // rays: from the first plate out to the seams, wider as they go; wild ones wander and fork
  const auto rays = [&](double k, double fill, double wild, double seed) { const double w = noise(cos(a) * 2, sin(a) * 2, H.id, 0.9, seed) - 0.5, v = ((a + wild * (w + 1.1 * n)) / TAU) * k, f = off(v) * 2; return 1 - edge(f, fill, 0.1); };
  if (pat == "star") p.mix(c["streak"], rays(rim ? 6 : 9, 0.3 + 0.1 * id, 0.35, 3) * edge(g, first - 0.05, 0.04)).mix(c["areola"], 1 - edge(g, first, 0.04));
  if (pat == "marbled") p.mix(c["streak"], 0.95 * rays(rim ? 4 : 7, 0.42 - 0.16 * g, 1.7, 5) * edge(g, 0.12, 0.08) * edge(noise(p.x, p.y, p.z, 0.022, t.seed + 5), 0.33, 0.08)).mix(c["areola"], 0.9 * (1 - edge(g, 0.17, 0.06)));
  if (pat == "sun") p.mix(c["streak"], 0.85 * rays(rim ? 5 : 11, 0.34 + 0.22 * g, 1.1, 7) * edge(g, 0.1, 0.1)).mix(c["areola"], 0.6 * (1 - edge(g, 0.3, 0.25)));
  if (pat == "map") {
    // fine lines like the shores on a map, and a red bar with a ring on every plate of the rim
    const double v = noise(p.x, p.y, p.z, 0.075, t.seed + 1) * 5 + g * 1.6, f = off(v) * 2;
    if (!rim) p.mix(c["streak"], 0.8 * (1 - edge(f, 0.13, 0.09)) * edge(H.e, 0.009, 0.006)).mix(c["areola"], 0.75 * (1 - edge(abs(H.e - 0.0065), 0.002, 0.003)));
    else { const double q = abs(H.dx) * 2; p.mix(c["flash"], 1 - edge(abs(q - 0.5), 0.13, 0.06)).mix(c["areola"], 0.9 * (1 - edge(q, 0.13, 0.06))); }
  }
  // the rings of growth
  if (g > first - 0.02) { const double k = 5, v = ((g - first) / (1 - first)) * k + 0.25 * n, f = v - floor(v); p.mix(c["seam"], (pat == "map" || pat == "mud" ? 0.16 : 0.32) * (1 - edge(min(f, 1 - f), 0.1, 0.12))); }
  p.mix(c["seam"], 0.92 * (1 - edge(H.e, 0.003, 0.0026)));
  if (rim && H.out > 1.03) p.tone(0.94);
  if (F.S.dome > 0.05) p.tone(1 + 0.05 * (p.ny - 0.5));
}
void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Form& F = formOf(t);
  const Shell& S = F.S;
  const HeadAt& h = F.h;
  const double hs = F.hs, m = F.m, n = cloud(p.x, p.y, p.z, 0.06, t.seed) - 0.5;
  const bool top = p.part == "shell" || p.part == "rim" || (p.part == "inside" && p.y > F.rim - 0.012);
  if (p.part == "inside") {
    // the bridge from the one shell to the other, and before and behind it the dark of the hole
    const double Z = abs(p.z / S.L);
    p.set(c["belly"]).mix(c["seam"], 0.7 * (1 - edge(min(abs(p.y - (F.rim + F.belly) / 2), abs(p.z)), 0.003, 0.003))).mix(c["skin"], edge(Z, 0.36, 0.05)).tone(lerp(1, 0.5, edge(Z, 0.42, 0.14)));
    return;
  }
  if (p.part == "plastron") {
    // six pairs of plates, a seam down the middle; a dark cloud on each
    constexpr double at[] = {-0.62, -0.36, -0.05, 0.27, 0.52};
    const double Z = p.z / S.L;
    int i = 0;
    for (double v : at) if (Z > v) i++;
    const double a = i ? at[i - 1] : -0.9, b = i < 5 ? at[i] : 0.86;
    double e = abs(p.x);
    for (double v : at) e = min(e, abs(Z - v - 0.1 * abs(p.x) / S.W) * S.L);
    p.set(c["belly"]).mix(c["mark"], 0.85 * (1 - edge(hypot((abs(p.x) / S.W - 0.36) / 0.24, ((Z - (a + b) / 2) / (b - a)) * 2.2) + 1.2 * n, 0.72, 0.18)));
    if (scuted(t)) { const double g = 1 - clamp(e / 0.05, 0, 1), v = g * 4 + 0.5 * n; p.mix(c["seam"], 0.22 * (1 - edge(off(v), 0.12, 0.1))); }
    p.mix(c["seam"], 0.8 * (1 - edge(e, 0.0028, 0.003)));
    if (p.y > F.belly + 0.02) p.tone(0.9);
    return;
  }
  if (top) return shellPaint(p, c, t, F, n);
  const bool head = p.part == "head" || p.part == "jaw", foot = p.part == "foot" || p.part == "flipper", limb = foot || p.part == "arm" || p.part == "leg";
  const Str& skin = t.options["skin"];
  const double low = p.part == "jaw" ? 1 : head ? edge(-(p.y - h(0, -0.012, 0)[1]), 0, 0.012) : p.part == "neck" || p.part == "tail" ? 1 - edge(p.ny + 0.6 * n, -0.25, 0.3) : limb ? 1 - edge(p.ny + 0.4 * n, -0.45, 0.3) : 0;
  p.set(c["skin"]).mix(c["throat"], 0.9 * low);
  // scales: big ones like roof tiles on the forearms, small ones everywhere else, plates on the head
  if (skin != "smooth") {
    const bool big = p.part == "arm" || p.part == "flipper" || p.part == "leg";
    const Cell q = cells(p.x * 0.9, p.y, p.z, head ? 0.03 * hs : big ? 0.03 : 0.0175, t.seed + 1, 0.62);
    const double line = 1 - edge(q.d2 - q.d, 0.1, 0.1), show = head ? (p.part == "jaw" || p.y < h(0, 0.012, 0)[1] ? 0.45 : 1) : 1;
    p.mix(c["scale"], show * (0.16 + 0.3 * (q.id > 0.55 ? 1 : 0)) * (1 - 0.6 * low));
    p.mix(c["seam"], show * 0.5 * line * (1 - 0.35 * low));
    if (skin == "mosaic") p.mix(c["scale"], 0.75 * (1 - low)).mix(c["stripe"], max(0.25, show) * (1 - edge(q.d2 - q.d, 0.17, 0.07)));
  } else p.mix(c["scale"], 0.5 * edge(cloud(p.x, p.y, p.z, 0.035, t.seed + 6), 0.56, 0.06) * (1 - low));
  if (skin == "striped" && (head || p.part == "neck" || limb || p.part == "tail")) {
    // yellow lines that run from the nose over the cheeks and all down the neck, and along the legs
    const double v = head ? (p.y - h(0, 0, 0)[1]) / (0.0165 * hs) + 0.25 * sin((p.z - F.head[1]) / (0.03 * hs)) : p.part == "neck" ? p.round / 27 : (p.round + 180) / 40, f = off(v) * 2;
    p.set(c["skin"]).mix(c["throat"], 0.5 * low).mix(c["stripe"], 1 - edge(f + 0.5 * n, 0.4, 0.14));
    if (p.part == "head") { const auto [ex, ey, ez] = h(EYE(t)); const double a = hypot((abs(p.x) - ex) * 0.4, (p.y - ey - 0.1 * (p.z - ez)) * 1.25, 0), back = clamp((ez - p.z) / (0.06 * hs), -1, 1); if (back > -0.1 && p.y > ey - 0.03 * hs) p.mix(c["flash"], (1 - edge(a, 0.013 * hs * (0.7 + 0.5 * back), 0.004)) * edge(abs(p.x), 0.03 * hs * F.skull, 0.01)); }
  }
  // the folds of the neck, each a dark line that is broken off here and there
  if (const double folds = t.body["folds"]; p.part == "neck" && folds > 0.3) { const double v = hypot(p.y - F.neck[1][0], p.z - F.neck[1][1]) / 0.0205 + 0.5 * sin((p.round * DEG) * 2) + 0.9 * n, f = off(v), w = 0.11 * min(1.6, folds) * smoothstep(0.35, 0.6, cloud(p.x, p.y, p.z, 0.04, t.seed + 9) + 0.12 * folds); p.mix(c["seam"], 0.6 * (1 - edge(f, w, 0.05)) * (w > 0.01 ? 1 : 0)); }
  if (skin == "spotted" && !head) { const Cell q = cells(p.x, p.y, p.z, 0.045, t.seed + 3, 0.8); p.mix(c["flash"], (1 - edge(q.d, 0.24 + 0.14 * q.id, 0.08)) * (1 - 0.7 * low)); }
  if (skin == "spotted" && head) { const Cell q = cells(p.x, p.y, p.z, 0.028 * hs, t.seed + 3, 0.8); p.mix(c["flash"], (1 - edge(q.d, 0.3, 0.08)) * (p.part == "jaw" ? 0.6 : 0.9)); }
  if (skin == "speckled") { const Cell q = cells(p.x, p.y, p.z, 0.02, t.seed + 5, 0.9); p.mix(c["stripe"], (1 - edge(q.d, 0.13 + 0.16 * q.id, 0.06)) * 0.9); }
  // the leading edge is a row of plates; the rest pale at its edges
  if (p.part == "flipper") p.mix(c["throat"], 0.35 * edge(noise(p.x, p.y, p.z, 0.05, 3), 0.55, 0.2));
  if (head) {
    // the horn of the jaws: a clean edge from the corner of the mouth up to the nose
    const double z = (p.z - F.head[1]) / hs, y = (p.y - F.head[0]) / hs, d = z - (m - 0.044 + 0.5 * max(0.0, y - 0.006) + (y < -0.012 ? 0.004 : 0));
    p.mix(c["beak"], edge(d + 0.02 * n, 0, 0.006) * (y < 0.03 ? 1 : 0)).mix(c["seam"], 0.5 * (1 - edge(abs(d + 0.02 * n), 0.0016, 0.002)) * (y < 0.03 ? 1 : 0));
    if (z > 0.03) p.mix(c["mouth"], 0.9 * lips(p, t));
  }
  if (p.cut == "socket") p.tone(0.5);
  if (p.on == "lid") p.set(c["skin"]).mix(c["scale"], 0.45);
}

// ---- eyes, claws ------------------------------------------------------------------------------------------------------------------------------------
void parts(Kit& k) {
  const Traits& t = k.traits;
  const Form& F = formOf(t);
  const Shell& S = F.S;
  const HeadAt& h = F.h;
  const LimbJoints &fore = F.fore, &hind = F.hind;
  const auto& b = t.body;
  const Str &feet = t.options["feet"], &shell = t.options["shell"];
  const double hs = F.hs, m = F.m, FT = b["feet"];
  const bool soft = shell == "soft";
  k.eye({.at = h(EYE(t)), .r = 0.0195 * hs * b["eyes"], .dir = {0.86, 0.16, 0.62}, .iris = 0.86, .pupil = 0.6, .lid = 16, .slant = shell == "keeled" ? -10.0 : 8.0, .rim = 0.2, .glint = 0.28});
  k.sides([&](int g, const Str& side) {
    const V3 n = soft ? h(g * 0.0052, 0.027, m + 0.051) : h(g * 0.0085, 0.0145, m + 0.0095);
    k.bead("nostril", n, {0.0034 * hs, 0.0036 * hs, 0.0026 * hs}, k.on("Head"), {.rows = 5, .cols = 8});
    const auto nail = [&](const char* bone, const Vec3& p, const Vec3& d, double l, double r, double drop = 0.35) { k.spike("claw", {p.clone().addScaledVector(d, -l * 0.4), p.clone().addScaledVector(d, l * 0.45).add(Vec3(0, l * 0.06, 0)), p.clone().addScaledVector(d, l).add(Vec3(0, -l * drop, 0))}, r, k.on(side + bone), {.tip = 0.18, .cols = 7, .steps = 4}); };
    if (feet == "pillar") {
      struct Foot { const char* bone; V3 q; double r; int n; };
      for (const Foot& e : {Foot{"Palm", fore.palm, 0.042 * FT, 5}, Foot{"Sole", hind.palm, 0.047 * FT, 4}}) for (int i = 0; i < e.n; i++) {
        const double a = (double(i) / (e.n - 1) - 0.5) * 2.1 + 0.12 * 1;
        const Vec3 d(sin(a) * g, 0, cos(a)), p = Vec3(e.q[0] * g, 0.0115, e.q[2]).addScaledVector(d, e.r * 0.96);
        nail(e.bone, p, d, 0.024 * FT, 0.0095 * FT, 0.2);
      }
    } else if (feet == "webbed") {
      struct Foot { const char* bone; V3 p, e; List<V2> toes; double long_; };
      for (const Foot& o : {Foot{"Tips", fore.palm, fore.end, {{-44, 0.72}, {-22, 0.92}, {0, 1}, {22, 0.96}, {44, 0.78}}, 0.03}, Foot{"Toes", hind.palm, hind.end, {{-46, 0.78}, {-23, 0.95}, {0, 1}, {23, 0.98}}, 0.024}}) for (const V3& q : fanned(o.p, o.e, o.toes)) {
        const Vec3 a(q[0] * g, q[1] + 0.002, q[2]);
        Vec3 d = Vec3(q[0] - o.p[0], 0, q[2] - o.p[2]).normalize();
        d.x *= g;
        nail(o.bone, a, d, o.long_ * (0.6 + 0.4 * FT), 0.0062, 0.3);
      }
    } else if (shell != "leather") {
      const V3 p = mix3(fore.palm, fore.tips, 0.5);
      const Vec3 d(0.75 * g, 0, 0.66);
      nail("Palm", Vec3(p[0] * g, p[1], p[2]).addScaledVector(d, 0.056 * FT), d, 0.022, 0.0075);
    }
  });
  // the horn of the upper jaw is hooked over the lower
  if (const double B = b["beak"]; B > 0.05) k.spike("beak", {h(0, 0.003, m - 0.001), h(0, -0.006 - 0.003 * B, m + 0.0075 + 0.002 * B), h(0, -0.0135 - 0.0145 * B, m + 0.0045 + 0.001 * B)}, (0.0105 + 0.0015 * B) * hs, k.on("Head"), {.tip = 0.2, .cols = 10, .steps = 7});
  k.cord("tongue", {h(0, -0.023, 0.045), h(0, -0.022, m - 0.06), h(0, -0.021, m - 0.036)}, Girth(0.0055 * hs, 0.017 * hs), k.chain({"Jaw", "Tongue"}));
  // a saw of plates down a snapper's tail
  if (b["spikes"] > 0.05) for (int i = 0; i < 9; i++) {
    const double v = (i + 0.5) / 9 * 2.8;
    const int j = min(2, int(floor(v)));
    const auto q = k.flesh.hit({0, lerp(F.tails[j][0], F.tails[j + 1][0], v - j), lerp(F.tails[j][1], F.tails[j + 1][1], v - j)}, {0, 1, 0});
    if (!q || q->z > -S.L * 0.98) continue;
    const double r = 0.016 * b["spikes"] * (1 - 0.6 * i / 9);
    k.spike("spine", {q->clone().add(Vec3(0, -0.004, 0.004)), q->clone().add(Vec3(0, r * 0.8, -0.004)), q->clone().add(Vec3(0, r * 1.5, -r * 1.1))}, r * 0.62, k.chain({"Tail1", "Tail2", "Tail3"}), {.cols = 7, .flat = 0.55, .steps = 4});
  }
  if (const auto top = k.flesh.hit(h(0, 0.02, 0.03), {0, 1, 0})) k.anchor("hat", {.bone = "Head", .at = *top, .up = {0, 1, 0}, .r = 0.058 * hs * lerp(1, F.skull, 0.7)});
  k.anchor("mouth", {.bone = "Head", .at = h(0, -0.014, m - 0.004), .r = 0.02 * hs});
  k.anchor("nose", {.bone = "Head", .at = h(0, 0.012, m + 0.014), .up = {0, 0.35, 1}, .ahead = {0, 0, 1}, .r = 0.02 * hs});
  // (a collar goes round the neck where that comes up out of the shell, not where it lies in the hole)
  const YZ n2 = F.neck[2], n3 = F.neck[3];
  const Vec3 d = Vec3(0, n3[0] - n2[0], n3[1] - n2[1]).normalize();
  const auto q = k.ring({0, lerp(n2[0], n3[0], 0.62), lerp(n2[1], n3[1], 0.62)}, d, 12);
  Vec3 c;
  for (const RingPoint& e : q) c.add(e.p);
  c.multiplyScalar(1 / 12.0);
  double r = 0;
  for (const RingPoint& e : q) r += e.p.distanceTo(c);
  k.anchor("neck", {.bone = "Neck3", .at = c, .up = {0, d.z, -d.y}, .ahead = d, .r = r / 12});
  const auto over = k.flesh.hit({0, F.rim, S.apex}, {0, 1, 0}, 2, true);
  k.anchor("saddle", {.bone = "Body", .at = over ? Pt(*over) : Pt(0, F.rim + S.dome, S.apex), .r = S.W});
}

// ---- how it moves -----------------------------------------------------------------------------------------------------------------------------------
using A = ClipContext;
const Form& formOn(const APose& p) { return *p.skel.kept.find<Form>(); }
bool swims(const A& a) { return a.options["feet"] == "flipper"; }
bool webs(const A& a) { return a.options["feet"] == "webbed"; }
/** What can be drawn in, and how far: a sea turtle and a leatherback only duck, and a snapper has more head than house. */
double deep(const A& a) { return swims(a) ? 0.3 : clamp(2.15 - 0.92 * a.body["head"] * a.body["skull"], 0.35, 1); }
struct Side { const char* c; int g; };
constexpr Side SIDES[] = {{"L", 1}, {"R", -1}};
/** The joint of the head brought to a place of its own (the animal's units, in the shell's space), each piece of the neck bent as little as does it. `bow` folds it up into the dome first, for what is drawn in. The head stays level. */
void crane(APose& p, const YZ& to, double bow = 0) {
  static constexpr const char* names[] = {"Neck1", "Neck2", "Neck3", "Neck4", "Head"};
  const Skel& s = p.skel;
  Vec3 J[5];
  for (int i = 0; i < 5; i++) J[i] = s.at[s.index[names[i]]];
  double dy[4], dz[4], a[] = {1.15 * bow, 0.55 * bow, -0.8 * bow, -0.35 * bow}, all = 0;
  constexpr double w[] = {0.3, 0.9, 1, 1};
  for (int i = 0; i < 4; i++) dy[i] = J[i + 1].y - J[i].y, dz[i] = J[i + 1].z - J[i].z, all += hypot(dy[i], dz[i]);
  double gy = to[0] - J[0].y, gz = to[1] - J[0].z;
  const double far = hypot(gy, gz) / (0.975 * all);
  if (far > 1) gy /= far, gz /= far;
  for (int it = 0; it < 26; it++) {
    double Y[4], Z[4], ey = gy, ez = gz, yy = 1e-5, yz = 0, zz = 1e-5;
    for (int i = 0; i < 4; i++) {
      const double c = cos(a[i]), n = sin(a[i]);
      Y[i] = dy[i] * c + dz[i] * n, Z[i] = dz[i] * c - dy[i] * n;
      ey -= Y[i], ez -= Z[i], yy += w[i] * Z[i] * Z[i], yz -= w[i] * Z[i] * Y[i], zz += w[i] * Y[i] * Y[i];
    }
    if (ey * ey + ez * ez < 1e-8) break;
    const double det = yy * zz - yz * yz + 1e-12, u = (ey * zz - ez * yz) / det, v = (ez * yy - ey * yz) / det;
    for (int i = 0; i < 4; i++) a[i] += clamp(w[i] * (Z[i] * u - Y[i] * v), -0.3, 0.3);
  }
  double was = 0;
  for (int i = 0; i < 4; i++) p.turn(names[i], -(a[i] - was) / DEG), was = a[i];
  p.turn("Head", was / DEG);
}
struct Beside { double up = 0, out = 0; };
/** The head on its way into the shell: 0 as it stands, 1 all the way in, under 0 out further than it stands. */
void drawn(APose& p, const A& a, double k, const Beside& o = {}) {
  const Form& f = formOn(p);
  const double y0 = f.head[0], z0 = f.head[1], y2 = (f.rim + f.belly) / 2 + 0.014, z2 = f.S.L * (a.options["shell"] == "box" ? 0.62 : 0.9) - f.m * f.hs, y1 = lerp(y2, y0, 0.25), z1 = f.S.L + 0.07, v = clamp(k * (k > 0 ? deep(a) : 1), -1, 1), out = max(0.0, -v), u = max(0.0, v), n = hypot(y0 - f.neck[1][0], z0 - f.neck[1][1]);
  const auto q = [&](double A0, double B, double C) { return (1 - u) * (1 - u) * A0 + 2 * u * (1 - u) * B + u * u * C; };
  crane(p, {q(y0, y1, y2) + (o.up * (1 - u) + out * 0.3) * n, q(z0, z1, z2) + (o.out * (1 - u) + out * 0.35) * n}, u * (1 + 0.5 * max(0.0, a.body["neck"] - 1)));
}
/** The limbs folded into the shell, `k` of the way: the forearms like two doors before the head, the soles of the hind feet shut the other end. */
void shut(APose& p, const A& a, double k) {
  if (k <= 0) return;
  const bool box = a.options["shell"] == "box";
  for (const auto& [c, g] : SIDES) {
    if (swims(a)) aim(p, "F", c, {.arm = {0.72, -0.12, -0.55}, .blade = {0.12, -0.12, -1}, .face = {0.65, 1, 0}}, k);
    else if (box) fold(p, "F", c, {.upper = {-0.55, 0.12, 0.35}, .lower = {0.5, -0.1, -0.85}, .blade = {0, -0.2, 1}, .face = {0, 1, 0.2}}, k);
    else if (webs(a)) fold(p, "F", c, {.upper = {0.15, 0, 1}, .lower = {-0.55, -0.12, -0.8}, .blade = {-0.75, -0.05, 0.6}, .face = {0, 1, 0.3}}, k);
    else fold(p, "F", c, {.upper = {0.18, -0.05, 0.98}, .lower = {-0.97, -0.22, 0.02}, .blade = {0.1, -0.25, 1}, .face = {1, 0.3, 0}}, k);
    if (swims(a)) aim(p, "H", c, {.arm = {0.35, -0.08, -1}, .blade = {-0.1, -0.05, -1}, .face = {0.2, 1, 0}}, k);
    else if (box) fold(p, "H", c, {.upper = {-0.5, 0.1, 0.6}, .lower = {0.3, -0.1, 0.8}, .blade = {0, -0.2, 1}, .face = {0, 1, 0.2}}, k);
    else if (webs(a)) fold(p, "H", c, {.upper = {0.12, 0.02, 1}, .lower = {0.1, -0.05, -1}, .blade = {-0.35, 0.05, -0.95}, .face = {0.1, 1, 0}}, k);
    else fold(p, "H", c, {.upper = {0.2, 0.02, 1}, .lower = {0.02, -0.03, -1}, .blade = {0, 1, -0.12}, .face = {0, 0.1, 1}}, k);
  }
  p.tail({.left = 55 * k, .sweep = 40 * k});
}
/** On its belly plate, `k` of the way. */
void down(APose& p, const A& a, double k) { p.lie = max(p.lie, swims(a) ? 1 : k); }
/** All of it drawn in: the plates drop on the ground, and on a box turtle the doors shut. */
void inside(APose& p, const A& a, double k, double legs) {
  down(p, a, legs);
  drawn(p, a, k);
  shut(p, a, legs);
  if (p.skel.has("Door1")) {
    // (what is behind a shut door may be smaller than it is)
    const double d = smoothstep(0.72, 1, min(k, legs)), s = 1 - 0.5 * d;
    p.turn("Door1", -19 * d).turn("Door2", 17 * d);
    for (const char* b : {"Chest", "Hips"}) p.scales.set(b, {s, s, s});
  }
}
/** Standing as it does: a sea turtle lies on its plate. Breath moves the head a little out and in. */
void stands(APose& p, const A& a, double at = 0, double much = 1) {
  if (swims(a)) p.lie = 1;
  p.neck({.up = 1.6 * much * wave(at)});
  p.both("Fin", 0, 1.2 * much * wave(at));
}
const Named<double>& STEPS() { static const Named<double> all{{"HL", 0}, {"FR", 0.07}, {"HR", 0.5}, {"FL", 0.57}}; return all; }
/** (Its gaits say that nothing of it bobs or nods, and in a hurry that it neither rears nor rounds its back.) */
Gait gait(const A& a, const Str& name) {
  Gait g = a.gaits[name];
  g.bob = {}, g.nod = {};
  if (name == "gallop") g.pitch = {}, g.arch = {};
  const double* fr = g.beats.find("FR");
  if (swims(a) && fr && *fr == 0.07) g.beats = {{"FL", 0}, {"FR", 0}, {"HL", 0.06}, {"HR", 0.06}}, g.lift = {2.2, 0.5};
  return g;
}
bool together(const Gait& g) {
  const double *l = g.beats.find("FL"), *r = g.beats.find("FR");
  return abs((l ? *l : 0) - (r ? *r : 0)) < 0.2;
}
/** The shell over the walking legs: it sways, turns a little with every step and drops on to each foot; the head stays where it was. */
void trudge(APose& p, const A& a, double u, double much) {
  const double U = unit(a), s = wave(u + 0.04), c = cos(TAU * u), l = a.body["legs"];
  p.roll -= 4.4 * much * s;
  p.x += 0.011 * much * s * U;
  p.y += (0.004 * much * wave(u * 2 + 0.1) - 0.004) * U * l;
  p.z += 0.007 * much * wave(u * 2 - 0.12) * U;
  p.turn("Body", 1.2 * much * wave(u * 2 + 0.2), 5 * much * c);
  p.neck({.left = -5 * much * wave(u + 0.3)});
  p.tail({.left = 12 * much * wave(u + 0.1)});
}
/** A sea turtle ashore: both arms reach out, dig in, and a hundredweight goes one step up the beach and flops down again. Little ones go hand after hand. */
void crawl(APose& p, const A& a, double u, double much, const Gait& g) {
  p.lie = 1;
  if (together(g)) {
    const double heave = hold(u, 0.06, 0.24, 0.34, 0.5) * much;
    p.up += 7 * heave;
    p.z += 0.02 * wave(u - 0.05) * much * unit(a);
    p.neck({.up = 9 * heave - 3 * hold(u, 0.45, 0.55, 0.7, 0.95)});
  } else {
    const double s = wave(u + 0.02);
    p.up += 2.5 * much;
    p.roll -= 6 * much * s;
    p.turn("Body", 0, 11 * much * cos(TAU * u));
    p.neck({.up = 8, .left = -9 * much * cos(TAU * u)});
  }
}
void goes(APose& p, const A& a, const Str& name, double u, double much = 1, const StrideWay& o = {}) {
  const Gait g = gait(a, name);
  if (swims(a)) crawl(p, a, u, much, g); else trudge(p, a, u, much);
  stride(p, g, u, o);
}
/** In the water, which is y = 0: the middle of the shell so far over the surface (its own units) and nose up. */
void afloat(APose& p, const A& a, double y, double up = 0) {
  p.through = true;
  p.up += up;
  p.y += (y - p.skel.at[0].y) * unit(a);
}
/** One beat of the wings at `v`: up edge on, down and back with the flat of it, and the end of the blade a little late. */
void wing(APose& p, double v, double much = 1) {
  const double k = 0.5 - 0.5 * cos(TAU * v), lag = wave(v), y = lerp(0.62, -0.72, lerp(0.5, k, much)), z = lerp(0.42, -0.42, lerp(0.5, k, much)) - 0.14 * lag;
  aim(p, "F", "", {.arm = {1, y, z}, .blade = {1, y + 0.42 * lag * much, z - 0.45}, .face = {0.45 * (k - 0.5), 1, -0.4 + 0.95 * lag * much}}, 1);
  curl(p, "F", "", -18 * lag * much);
}
/** Hind feet that steer behind it. */
void rudder(APose& p, double left = 0, double open = 0.35, double up = 0) {
  for (const auto& [c, g] : SIDES) aim(p, "H", c, {.arm = {open + 0.3 * left * g, up, -1}, .blade = {open * 0.8 + 0.5 * left * g, up - 0.06, -1}, .face = {0, 1, 0}}, 1);
}
/** A leg that paddles at `v`: back with the foot spread and square to the way, forward again folded and edge on. */
void dabble(APose& p, std::string_view id, double v, double much = 1) {
  const bool F = id[0] == 'F';
  const double c = cos(TAU * v), s = wave(v), back = smoothstep(-0.3, 0.6, s);
  aim(p, id.substr(0, 1), id.substr(1, 1), {
    .arm = F ? V3{1, -0.42 - 0.12 * back, 0.75 * c * much + 0.12} : V3{0.95, -0.4 - 0.1 * back, 0.85 * c * much - 0.55},
    .blade = {0.7, -0.35 - 0.55 * back, (F ? 0.75 : -0.35) * (1 - back) - 0.35 * back},
    .face = {0.1, lerp(1, 0.15, back), lerp(0.2, 1, back)},
    .elbow = (F ? -26 : 22) * (1 - back) * much,
  }, 1);
}
/** Swimming as its feet allow. */
void stroke(APose& p, const A& a, double u, double much = 1) {
  if (swims(a)) { wing(p, u, much); rudder(p, 0.16 * wave(u), 0.35, 0.08 * wave(u - 0.3)); p.y += 0.018 * much * wave(u - 0.2) * unit(a); p.up += 3 * much * wave(u + 0.1); return; }
  struct Foot { std::string_view id; double at; };
  for (const auto& [id, at] : {Foot{"FL", 0}, {"HR", 0.06}, {"FR", 0.5}, {"HL", 0.56}}) dabble(p, id, u + at, much * (id[0] == 'F' ? 0.75 : 1));
  p.roll += 3.5 * much * wave(u + 0.1);
  p.turn("Body", 0, 5 * much * wave(u + 0.3));
  p.tail({.left = 14 * wave(u + 0.2)});
}
/** On its back, `roll` degrees round. The dome is what it lies on. */
void tipped(APose& p, double roll) { p.lie = 1; p.roll += roll; }
/** What a turtle on its back does with its legs, `at` rounds, `much`. */
void flail(APose& p, const A& a, double at, double much, double k = 1) {
  struct Leg { const char *w, *c; double o; };
  for (const auto& [w, c, o] : {Leg{"F", "L", 0}, {"F", "R", 0.47}, {"H", "L", 0.58}, {"H", "R", 0.13}}) {
    const double s = wave(at + o), e = cos(TAU * (at + o));
    const bool F = w[0] == 'F';
    aim(p, w, c, {.arm = {1, 0.05 - 0.45 * e * much, (F ? 0.35 : -0.4) + 0.7 * s * much}, .blade = {1, -0.1 - 0.7 * wave(at + o - 0.12) * much, (F ? 0.5 : -0.5) + 0.5 * s * much}, .face = {0, 1, 0.2}, .elbow = swims(a) ? 0 : 16 * e * much}, k);
  }
  p.tail({.left = 26 * wave(at * 1.5) * much});
}
/** How far ahead the head is at a height `y` if the neck is `part` of the way stretched. */
double taut(const Form& f, double y, double part) {
  const double y0 = f.neck[0][0], z0 = f.neck[0][1];
  double all = 0;
  for (int i = 0; i < 4; i++) { const YZ& q = i < 3 ? f.neck[i + 1] : f.head; all += hypot(q[0] - f.neck[i][0], q[1] - f.neck[i][1]); }
  return z0 + sqrt(max(0.0, pow(part * all, 2) - pow(y - y0, 2)));
}
/** The beak down at what grows there, `k` of the way, `ahead` in its own units, over the ground by `over`. */
void nibble(APose& p, const A& a, double k, double ahead = 0, double over = 0.012, double pitch = 38) {
  const Form& f = formOn(p);
  const double low = swims(a) ? f.belly : 0, long_ = f.m * f.hs, y = low + over + sin(pitch * DEG) * long_ + (swims(a) ? 0.032 : 0.022) * f.hs;
  // (a long neck goes out further, or it would hang through the ground)
  const double z = max(max(f.head[1] - 0.05 * f.hs, f.S.L + 0.075 * f.hs), taut(f, y, 0.9)) + ahead;
  crane(p, {lerp(f.head[0], y, k), lerp(f.head[1], z, k)}, (swims(a) ? 0.1 : 0.55 + 0.35 * max(0.0, a.body["neck"] - 1)) * k);
  p.head({.up = -pitch * k});
}
/** How it looks, in the space of the world: say it last. */
void looks(APose& p, const Turn& o, double k = 1) { gaze(p, o, k); }
/** How far the head is from where the neck leaves the shell. */
double reachOf(const Form& f) { return hypot(f.head[0] - f.neck[1][0], f.head[1] - f.neck[1][1]); }
/** A place for the head: so far up and out from where it is carried, in lengths of the neck. */
YZ ahead(const APose& p, double up, double out) {
  const Form& f = formOn(p);
  const double n = reachOf(f);
  return {f.head[0] + up * n, f.head[1] + out * n};
}
void pivot(APose& p, const A& a, double u, int g) {
  goes(p, a, "walk", u, 0.8, {.much = 0.7, .turn = double(g)});
  p.neck({.left = 20.0 * g});
  looks(p, {.up = 2 * wave(u * 2), .left = 26.0 * g}, 0.9);
}
/** Down on its plate with the feet beside it, `k` of the way; `legs` of the way for those. */
void rests(APose& p, const A& a, double k, double legs, double more = 0) {
  down(p, a, k);
  const double long_ = max(0.0, a.body["neck"] - 1);
  crane(p, ahead(p, (swims(a) ? -0.2 : -0.3 + 0.12 * long_) * k + more, (0.05 + 0.4 * long_) * k), (0.22 + 0.3 * long_) * k);
  if (swims(a)) aim(p, "F", "", {.arm = {0.9, -0.12, -0.35}, .blade = {0.35, -0.1, -1}, .face = {0, 1, 0}}, 0.8 * legs);
  else {
    aim(p, "F", "", {.arm = {1, -0.3, 0.45}, .blade = {0.35, -0.2, 1}, .face = {0, 1, 0.2}}, 0.92 * legs);
    aim(p, "H", "", {.arm = {1, -0.28, -0.25}, .blade = {0.7, -0.1, webs(a) ? -0.8 : 0.5}, .face = {0, 1, 0}}, 0.92 * legs);
  }
}
/** The chin sinks on to the ground and the neck half into the shell. */
void dozes(APose& p, const A& a, double k, double more = 0) {
  const Form& f = formOn(p);
  const double n = reachOf(f), neck = a.body["neck"], long_ = max(0.0, neck - 1), y0 = f.head[0] - (swims(a) ? 0.2 : 0.3 - 0.12 * long_) * n;
  for (const char* b : {"Neck1", "Neck2", "Neck3", "Neck4", "Head"}) p.turns.remove(b);
  crane(p, {lerp(y0, f.belly + 0.052 * f.hs + more, k), lerp(f.head[1] + (0.05 + 0.4 * long_) * n, max(f.S.L + 0.03 + 0.25 * n * (swims(a) ? 1.4 : 0.6), neck > 1.2 ? taut(f, f.belly + 0.052 * f.hs, 0.95) : 0), k)}, swims(a) ? 0.22 : lerp(0.22 + 0.3 * long_, 0.72, k));
  p.neck({.left = 9 * k});
  p.head({.up = -5 * k, .left = 6 * k, .tilt = 5 * k});
}
/** Every leg where it fell, the head on its side. */
void gone(APose& p, const A& a, double k, double legs) {
  const Form& f = formOn(p);
  const double n = reachOf(f);
  if (!swims(a)) p.lie = k;
  crane(p, {lerp(f.head[0], f.belly + 0.05 * f.hs, legs), lerp(f.head[1], max(f.head[1] + 0.06 * n, a.body["neck"] > 1.2 ? taut(f, f.belly + 0.05 * f.hs, 0.93) : 0), legs)}, 0.7 * legs);
  p.neck({.left = 16 * legs});
  p.head({.up = -4 * legs, .left = 9 * legs, .tilt = 24 * legs});
  aim(p, "F", "L", {.arm = {1, -0.25, 0.35}, .blade = {1, -0.1, 0.3}, .face = {0, 1, 0}}, 0.96 * legs);
  aim(p, "F", "R", {.arm = {1, -0.25, swims(a) ? -0.3 : 0.75}, .blade = {0.5, -0.1, swims(a) ? -0.9 : 1}, .face = {0, 1, 0}}, 0.96 * legs);
  aim(p, "H", "L", {.arm = {0.8, -0.2, -0.8}, .blade = {0.4, -0.1, -1}, .face = {0, 1, 0}}, 0.96 * legs);
  aim(p, "H", "R", {.arm = {1, -0.25, -0.4}, .blade = {1, -0.1, -0.6}, .face = {0, 1, 0}}, 0.96 * legs);
}
/** On its back the head hangs out and back, and looks at the world the wrong way up; `k` 1 sets its crown on the ground to push. */
void onBack(APose& p, double k, double left) {
  const Form& f = formOn(p);
  const YZ at = ahead(p, 0.75 * k, 0.12 * k);
  crane(p, {min(at[0], lerp(f.head[0], f.rim + f.S.dome - 0.062 * f.hs, min(1.0, 2 * k))), at[1]});
  p.neck({.left = left});
  p.head({.up = 26 * k, .left = left * 0.6});
}
/** The neck is cocked back into the shell, and then the beak is where you were. */
void snaps(APose& p, double t, const A& a) {
  stands(p, a, 0, 0);
  const double k = keys(t, {{0, 0}, {0.34, 0.52}, {0.4, 0.5}, {0.5, -1}, {0.62, -0.96}, {1.25, 0}}), out = hold(t, 0.4, 0.5, 0.62, 1.1);
  drawn(p, a, k, {.up = -0.35 * out});
  p.z += (0.035 * out - 0.014 * hold(t, 0.05, 0.34, 0.4, 0.48)) * unit(a);
  if (!swims(a)) p.up += 3 * hold(t, 0.05, 0.34, 0.4, 0.5) - 3 * out;
  looks(p, {.up = 6 * hold(t, 0.05, 0.3, 0.4, 0.5) - 5 * out, .tilt = 9 * hold(t, 0.55, 0.62, 0.7, 1)}, 0.9);
  p.jaw(32 * hold(t, 0.12, 0.36, 0.46, 0.5) + 5 * hold(t, 0.62, 0.7, 0.75, 0.9));
  p.blink(hold(t, 0.47, 0.5, 0.56, 0.68));
}
/** How high it lies when it hangs in the water. */
double hangs(const APose& p, const A& a) { return -0.62 * formOn(p).S.dome - (swims(a) ? 0.03 : 0.1); }

OwnClips clips() {
  // (one with a house on its back does not spring at anybody, and nothing turns it over in half a second)
  OwnClips all = none({"Trot", "Canter", "Jump", "SitDown", "Sit", "StandUp", "LungeReady", "LungeHold", "LungeStrike", "SpringBack", "Dazed", "Stagger", "KnockedDown", "Held", "DieRunning"});
  all.take({
    {"Idle", clip("Stand about", "stand", 7, true, [](APose& p, double t, double u, const A& a) {
      stands(p, a, u * 2);
      const double l = keys(t, {{0, 0}, {1.4, 16}, {2.9, 13}, {4.1, -18}, {5.6, -14}, {7, 0}}), sink = 0.12 * hold(t, 2.9, 3.4, 3.8, 4.3);
      drawn(p, a, sink + 0.03 * wave(u * 2));
      p.neck({.left = l});
      p.x += 0.006 * wave(u) * unit(a);
      p.roll += 0.8 * wave(u);
      // (a foot is set anew, a tail tucked away: it takes its time over both)
      if (!swims(a)) put(p, a, "FR", {.up = 0.022 * hold(t, 4.6, 4.9, 5.1, 5.4), .ahead = 0.014 * hold(t, 4.7, 5.2, 6.1, 6.8)});
      else aim(p, "F", "R", {.arm = {1, 0.06, 0.1}}, 0.35 * hold(t, 4.4, 4.9, 5.2, 5.9));
      p.tail({.left = 9 * wave(u) + 14 * hold(t, 1.8, 2, 2.2, 2.6)});
      looks(p, {.up = 2 + 2 * wave(u * 2 + 0.1), .left = l * 1.6, .tilt = l * 0.2});
      p.blink(blinks(t, 0.9, 3.3, 3.75, 6.2));
    })},
    {"LookAround", clip("Look about", "stand", 8, true, [](APose& p, double t, double u, const A& a) {
      stands(p, a, u * 3);
      const double l = keys(t, {{0, 0}, {0.7, 0}, {1.7, 58}, {3.3, 52}, {4.6, -44}, {6, -62}, {7.3, 0}, {8, 0}}), k = hold(t, 0.4, 1.4, 6.4, 7.6);
      drawn(p, a, -0.65 * k);
      p.neck({.left = l * 0.95});
      looks(p, {.up = 6 * k + 3 * wave(u * 3), .left = l * 1.5, .tilt = -l * 0.14});
      p.look(l * 0.14 * hold(t, 0.6, 0.9, 1.6, 2));
      p.blink(blinks(t, 1.1, 3.9, 4.4, 6.9));
    })},
    {"Alert", clip("Stop and listen", "stand", 4, true, [](APose& p, double t, double u, const A& a) {
      stands(p, a, u * 2, 0.4);
      drawn(p, a, -0.85 + 0.03 * wave(u * 2));
      if (!swims(a)) p.up += 3, p.y += 0.008 * unit(a);
      looks(p, {.up = 9, .left = keys(t, {{0, 0}, {1, 0}, {1.25, 14}, {2.4, 14}, {2.65, -8}, {3.6, -8}, {4, 0}}), .tilt = 5 * hold(t, 1.1, 1.3, 2.4, 2.6)});
      p.blink(blinks(t, 2.5));
    })},

    {"Walk", clip("Walk", "move", "walk", true, [](APose& p, double, double u, const A& a) {
      const Gait g = gait(a, "walk");
      goes(p, a, "walk", u);
      crane(p, ahead(p, 0.02 + 0.03 * wave(u * 2 + 0.25), 0.1 + 0.05 * wave(u * 2 - 0.05)));
      looks(p, {.up = 2 * wave(u * 2 + 0.3), .left = swims(a) && together(g) ? 0 : 3 * wave(u)}, 0.92);
    })},
    {"Run", clip("Hurry", "move", "gallop", true, [](APose& p, double, double u, const A& a) {
      goes(p, a, "gallop", u, 1.35);
      if (!swims(a)) p.y += (0.012 + 0.008 * wave(u * 2 + 0.05)) * unit(a), p.up += 3 + 2 * wave(u * 2);
      crane(p, ahead(p, 0.1 + 0.04 * wave(u * 2 + 0.2), 0.3));
      looks(p, {.up = 6 + 4 * wave(u * 2 + 0.25), .left = 4 * wave(u)}, 0.9);
      p.jaw(5 + 3 * wave(u * 2));
      p.tail({.up = 14});
    })},
    {"WalkBack", clip("Back off", "move", "walk", true, [](APose& p, double, double u, const A& a) {
      goes(p, a, "walk", 1 - u, 0.8, {.much = 0.55});
      drawn(p, a, 0.28 + 0.04 * wave(u * 2));
      looks(p, {.up = 4, .left = 5 * wave(u)}, 0.9);
    }, {.speed = -0.55})},
    {"TurnLeft", clip("Turn on the spot, left", "move", "walk", true, [](APose& p, double, double u, const A& a) { pivot(p, a, u, 1); })},
    {"TurnRight", clip("Turn on the spot, right", "move", "walk", true, [](APose& p, double, double u, const A& a) { pivot(p, a, u, -1); })},
    {"Sneak", clip("Creep", "move", "stalk", true, [](APose& p, double, double u, const A& a) {
      goes(p, a, "stalk", u, 0.6);
      if (!swims(a)) p.y -= 0.02 * a.body["legs"] * unit(a);
      crane(p, ahead(p, (swims(a) ? -0.12 : -0.42) + 0.02 * wave(u * 2), 0.22 + 0.06 * wave(u * 2)), 0.6 * max(0.0, a.body["neck"] - 1));
      looks(p, {.up = 3, .left = 6 * wave(u + 0.2)});
    })},

    {"LieDown", clip("Settle down", "rest", 2, false, [](APose& p, double t, double, const A& a) { stands(p, a, 0, 0); rests(p, a, keys(t, {{0.1, 0}, {1, 1}, {1.15, 0.92}, {1.35, 1}}), ramp(t, 0.8, 1.9)); }, {.into = "Lie"})},
    {"Lie", clip("Lie", "rest", 7, true, [](APose& p, double t, double u, const A& a) {
      stands(p, a, u * 2);
      rests(p, a, 1, 1, 0.03 * wave(u * 2));
      const double l = keys(t, {{0, 0}, {1.6, 0}, {2.6, 24}, {4.4, 20}, {5.6, 0}, {7, 0}});
      p.neck({.left = l * 0.8});
      looks(p, {.up = 2, .left = l * 1.4});
      p.tail({.left = 10 * hold(t, 5, 5.3, 5.6, 6.2)});
      p.blink(max(0.25, blinks(t, 1.2, 3.4, 5.9)));
    })},
    {"FallAsleep", clip("Fall asleep", "rest", 3.4, false, [](APose& p, double t, double, const A& a) {
      stands(p, a, 0, 0);
      rests(p, a, 1, 1);
      const double nod = keys(t, {{0, 0}, {1, 0.55}, {1.25, 0.2}, {2.4, 1}, {2.6, 0.95}, {3, 1}});
      dozes(p, a, nod);
      p.blink(keys(t, {{0, 0.25}, {0.9, 0.9}, {1.2, 0.35}, {2.1, 1}}));
    }, {.into = "Sleep"})},
    {"Sleep", clip("Sleep", "rest", 5, true, [](APose& p, double, double u, const A& a) {
      stands(p, a, 0, 0);
      rests(p, a, 1, 1);
      dozes(p, a, 1, 0.012 * wave(u));
      p.both("Fin", 0, 1.6 * wave(u));
      p.blink(1);
    })},
    {"GetUp", clip("Get up", "rest", 2, false, [](APose& p, double t, double, const A& a) {
      stands(p, a, 0, 0);
      const double k = 1 - keys(t, {{0.4, 0}, {1.1, 0.55}, {1.7, 1.04}, {2, 1}});
      rests(p, a, k, 1 - ramp(t, 0, 0.7));
      // (the hind end first, then the front)
      if (!swims(a)) p.up += -7 * hold(t, 0.4, 0.9, 1, 1.6);
      p.neck({.up = 8 * hold(t, 0.2, 0.7, 1, 1.7)});
      p.blink(blinks(t, 0.5));
    }, {.into = "Idle"})},

    {"EatStart", clip("Head down to eat", "eat", 1.1, false, [](APose& p, double t, double, const A& a) { stands(p, a, 0, 0); nibble(p, a, ramp(t, 0, 1.05)); p.up -= 3 * ramp(t, 0.2, 1) * (swims(a) ? 0 : 1); p.jaw(10 * ramp(t, 0.8, 1.1)); }, {.into = "Eat"})},
    {"Eat", clip("Graze", "eat", 4.2, true, [](APose& p, double t, double u, const A& a) {
      stands(p, a, u * 2, 0.4);
      if (!swims(a)) p.up -= 3;
      // two bites with a tug at the end of each, then it chews with its head up and thinks
      const auto bite = [&](double at) { return hold(t, at, at + 0.12, at + 0.14, at + 0.45); };
      const double tug = hold(t, 0.3, 0.42, 0.5, 0.75) + hold(t, 1.4, 1.52, 1.6, 1.85), up = hold(t, 2, 2.5, 3.5, 4.1), chew = up * (0.5 + 0.5 * wave(t * 2.4));
      nibble(p, a, 1 - 0.55 * up, -0.035 * tug + 0.015 * bite(0.15) + 0.015 * bite(1.25), 0.012 + 0.012 * tug, 38 + 12 * tug);
      p.neck({.left = 9 * wave(u) + 5 * tug});
      p.head({.tilt = 8 * tug});
      p.jaw(12 * (1 - hold(t, 0.22, 0.32, 0.8, 1.2) - hold(t, 1.32, 1.42, 3.7, 4.15)) * (1 - up) + 9 * chew);
      if (!swims(a)) put(p, a, "FL", {.out = 0.004, .ahead = 0.02});
      p.blink(blinks(t, 2.4, 3.3));
    })},
    {"EatEnd", clip("Head up again", "eat", 1.1, false, [](APose& p, double t, double, const A& a) { stands(p, a, 0, 0); const double k = 1 - ramp(t, 0.1, 1.1); nibble(p, a, k); p.up -= 3 * k * (swims(a) ? 0 : 1); p.jaw(7 * max(0.0, wave(t * 2.4)) * (1 - ramp(t, 0.8, 1.05))); }, {.into = "Idle"})},
    {"Drink", clip("Drink", "eat", 3.6, true, [](APose& p, double t, double u, const A& a) {
      // (the whole beak under, and the throat pumps)
      const double s = wave(t * 1.6667);
      stands(p, a, 0, 0);
      if (!swims(a)) p.up -= 4;
      nibble(p, a, 1, 0.012, 0.018 + 0.003 * wave(u), 26);
      p.neck({.up = 2.2 * s});
      p.jaw(3 + 3 * s);
      p.blink(0.35 + 0.3 * wave(u));
    })},
    {"Sniff", clip("Nose about", "eat", 3.6, true, [](APose& p, double t, double u, const A& a) {
      stands(p, a, u * 2, 0.3);
      nibble(p, a, 1, 0.03 + 0.02 * wave(u * 2), 0.02 + 0.008 * wave(t * 3.3333), 24);
      p.neck({.left = 21 * wave(u)});
      p.head({.left = 10 * wave(u + 0.06), .tilt = 6 * wave(u + 0.1)});
      p.jaw(2 + 2 * wave(t * 1.6667));
      p.blink(blinks(t, 1.9));
    })},
    {"Call", clip("Call", "voice", 2.2, false, [](APose& p, double t, double, const A& a) {
      stands(p, a, 0, 0);
      if (a.body["spikes"] > 0.5) {
        // a snapper only hisses, all its breath in one
        const double k = hold(t, 0.15, 0.6, 1.6, 2.1);
        drawn(p, a, 0.35 * k - 0.05 * hold(t, 0.6, 0.7, 1.5, 1.7));
        if (!swims(a)) p.up += 6 * k, p.y += 0.012 * k * unit(a);
        p.neck({.left = 1.2 * wave(t * 9) * hold(t, 0.5, 0.7, 1.5, 1.7)});
        looks(p, {.up = 16 * k}, k);
        p.jaw(34 * hold(t, 0.3, 0.6, 1.5, 1.9));
        return;
      }
      // the others: the neck far out, and three hoarse calls that shake the shell
      const double k = hold(t, 0, 0.42, 1.75, 2.2), cry = hold(t, 0.4, 0.5, 0.62, 0.8) + hold(t, 0.86, 0.96, 1.06, 1.22) + 1.15 * hold(t, 1.28, 1.4, 1.6, 1.85);
      drawn(p, a, -0.75 * k - 0.16 * cry);
      p.z += 0.012 * cry * unit(a);
      p.neck({.up = 5 * cry});
      looks(p, {.up = 22 * k + 8 * cry}, k);
      p.jaw(25 * cry);
      p.blink(0.75 * hold(t, 0.4, 0.6, 1.6, 1.9));
      p.tail({.up = 10 * cry});
    }, {.marks = {{"call", 0.45}}})},
    {"Yawn", clip("Yawn", "voice", 3.2, false, [](APose& p, double t, double, const A& a) {
      stands(p, a, 0, 0);
      const double k = hold(t, 0.2, 1.2, 1.9, 2.8), w = hold(t, 0.5, 1.3, 1.8, 2.4);
      drawn(p, a, -0.45 * k + 0.12 * hold(t, 0, 0.3, 0.4, 0.9));
      looks(p, {.up = 24 * k, .tilt = 7 * hold(t, 1.2, 1.7, 2, 2.6)}, k);
      p.jaw(36 * w + 6 * hold(t, 2.5, 2.6, 2.65, 2.8));
      p.blink(max(w, blinks(t, 2.75)));
    })},
    {"Happy", clip("Dance with joy", "feel", 2, true, [](APose& p, double t, double u, const A& a) {
      const double s = wave(u), c = cos(TAU * u);
      stands(p, a, 0, 0);
      p.roll += 6 * s;
      if (swims(a)) for (const auto& [side, g] : SIDES) aim(p, "F", side, {.arm = {1, 0.35 + 0.35 * wave(u * 2 + (g > 0 ? 0 : 0.1)), 0.1}, .blade = {1, 0.8 + 0.5 * wave(u * 2 - 0.12), -0.2}, .face = {-0.4, 1, 0}}, 0.85);
      else {
        p.y += (0.006 + 0.01 * abs(s)) * unit(a);
        struct Foot { std::string_view id; int g; };
        for (const auto& [id, g] : {Foot{"FL", 1}, {"HL", 1}, {"FR", -1}, {"HR", -1}}) put(p, a, id, {.up = 0.034 * pow(max(0.0, g * wave(u + (id[0] == 'H' ? -0.03 : 0.03))), 1.5)});
        p.turn("Body", 0, 4 * c);
      }
      drawn(p, a, -0.4 - 0.12 * wave(u * 2));
      p.neck({.left = -13 * s});
      looks(p, {.up = 14 + 5 * wave(u * 2 + 0.1), .left = -10 * s, .tilt = -10 * s});
      p.tail({.up = 12, .left = 24 * wave(u * 2)});
      p.jaw(5 + 3 * wave(u * 2));
      p.blink(0.3 + 0.6 * hold(t, 0.6, 0.75, 1.2, 1.4));
    })},
    {"Scared", clip("Duck", "feel", 3, true, [](APose& p, double t, double, const A& a) {
      // in to the eyes, and a look out now and then to see whether it is over
      const double peep = hold(t, 1.2, 1.7, 2.1, 2.3), k = 0.82 - 0.24 * peep;
      stands(p, a, 0, 0);
      p.y += 0.0012 * wave(t * 12) * (1 - peep) * unit(a);
      inside(p, a, k, swims(a) ? 0.75 : 0.55);
      p.neck({.left = 9 * peep * wave(t * 1.2)});
      p.head({.up = -6 + 10 * peep, .left = 12 * hold(t, 1.6, 1.7, 1.85, 1.95) - 9 * hold(t, 1.9, 2, 2.1, 2.25)});
      p.look(0, 8 * peep);
      p.blink(max(blinks(t, 0.4, 2.35), 0.3 * (1 - peep)));
    })},
    {"ShakeOff", clip("Shake itself", "feel", 1.8, false, [](APose& p, double t, double, const A& a) {
      const double k = hold(t, 0.15, 0.45, 1.05, 1.6), s = wave(t * 4.2);
      stands(p, a, 0, 0);
      if (!swims(a)) p.y += 0.014 * k * unit(a);
      p.roll += 7 * k * s;
      p.turn("Body", 0, 3.5 * k * wave(t * 4.2 + 0.2));
      drawn(p, a, -0.2 * k);
      p.neck({.left = 7 * k * wave(t * 4.2 - 0.16), .tilt = 6 * k * wave(t * 4.2 - 0.2)});
      p.head({.tilt = 12 * k * wave(t * 4.2 - 0.28)});
      p.tail({.wave = 26 * k, .at = t * 4.2});
      p.blink(0.8 * k);
    })},
    {"Stretch", clip("Stretch", "feel", 4, false, [](APose& p, double t, double, const A& a) {
      stands(p, a, 0, 0);
      const double k = hold(t, 0.2, 1.2, 2.7, 3.7), one = hold(t, 0.8, 1.5, 1.9, 2.5), two = hold(t, 1.9, 2.5, 2.9, 3.5);
      drawn(p, a, -k);
      p.tail({.up = 16 * k});
      if (swims(a)) aim(p, "F", "", {.arm = {1, 0.12, 0.35}, .blade = {1, 0.1, -0.05}}, 0.8 * k), aim(p, "H", "", {.arm = {0.25, 0.1, -1}, .blade = {0.2, 0.05, -1}}, k);
      else {
        p.up += 3 * k;
        for (const auto& [side, g] : SIDES) { const double o = g > 0 ? one : two; aim(p, "H", side, {.arm = {0.45, 0.02, -1}, .blade = {0.3, -0.35, -1}, .face = {0, 1, -0.3}, .elbow = -12 * o}, o); }
        p.roll += 4 * two - 4 * one;
      }
      looks(p, {.up = 12 * k, .tilt = 8 * (one - two)}, k);
      p.blink(0.6 * k);
    })},
    {"Threaten", clip("Threaten", "fight", 3, true, [](APose& p, double t, double u, const A& a) {
      // up on its toes, the neck cocked, the mouth wide, and a feint in the middle
      const double f = hold(t, 1.5, 1.62, 1.68, 2.1), s = wave(u * 2);
      stands(p, a, 0, 0);
      if (!swims(a)) p.up += 7 - 3 * f, p.y += (0.016 + 0.002 * wave(t * 5)) * unit(a), p.z += 0.03 * f * unit(a);
      else p.up += 3 + 2 * f;
      drawn(p, a, 0.42 - 0.72 * f + 0.03 * s);
      p.neck({.left = 6 * wave(u)});
      looks(p, {.up = 13 - 8 * f, .left = 3 * wave(u)});
      p.jaw(27 + 3 * wave(t * 5) - 16 * hold(t, 1.62, 1.68, 1.72, 1.9));
      p.tail({.up = 8, .left = 15 * wave(u * 2)});
    })},
    {"Attack", clip("Snap", "fight", 1.3, false, [](APose& p, double t, double, const A& a) { snaps(p, t, a); }, {.marks = {{"bite", 0.5}}})},
    {"Hurt", clip("Hit", "fight", 1.1, false, [](APose& p, double t, double, const A& a) {
      const double k = hold(t, 0, 0.1, 0.4, 1.05), n = hold(t, 0, 0.07, 0.1, 0.4);
      stands(p, a, 0, 0);
      p.roll -= 9 * n;
      p.x -= 0.022 * n * unit(a);
      p.z -= 0.02 * k * unit(a);
      inside(p, a, 0.6 * k, 0.3 * k);
      p.head({.tilt = 14 * n});
      p.blink(hold(t, 0.02, 0.1, 0.45, 0.65));
      p.jaw(12 * n);
    })},
    {"Die", clip("Fall and lie dead", "fight", 2.8, false, [](APose& p, double t, double, const A& a) {
      stands(p, a, 0, 0);
      const double up = hold(t, 0, 0.45, 0.5, 1);
      drawn(p, a, -0.6 * up);
      p.neck({.left = 10 * up});
      p.head({.up = 18 * up});
      gone(p, a, keys(t, {{0.5, 0}, {1.2, 1}, {1.35, 0.9}, {1.6, 1}}), keys(t, {{0.8, 0}, {1.75, 1}, {1.95, 0.9}, {2.2, 1}}));
      p.jaw(14 * up + 8 * ramp(t, 1, 1.8));
      p.blink(ramp(t, 1.4, 2.2));
    }, {.into = "Dead", .marks = {{"fall", 1.2}}})},
    {"Dead", clip("Lie dead", "fight", 1, true, [](APose& p, double, double, const A& a) { stands(p, a, 0, 0); gone(p, a, 1, 1); p.jaw(8); p.blink(1); })},

    // ---- the house it carries
    {"Retreat", clip("Into its shell", "tricks", 1.3, false, [](APose& p, double t, double, const A& a) {
      stands(p, a, 0, 0);
      const double k = keys(t, {{0.06, 0}, {0.3, 0.9}, {0.8, 1}}), l = keys(t, {{0.14, 0}, {0.5, 0.92}, {0.95, 1}});
      inside(p, a, k, l);
      p.jaw(12 * hold(t, 0.08, 0.16, 0.3, 0.5));
      p.blink(hold(t, 0.05, 0.14, 0.7, 1));
      if (swims(a)) p.head({.up = -8 * k});
    }, {.into = "Hidden", .marks = {{"shut", 0.5}}})},
    {"Hidden", clip("In its shell", "tricks", 6, true, [](APose& p, double t, double u, const A& a) {
      stands(p, a, 0, 0);
      inside(p, a, 1 - 0.05 * hold(t, 2.2, 2.8, 4.2, 4.6) + 0.012 * wave(u * 3), 1);
      p.head({.up = swims(a) ? -8 : 2 * wave(u * 3), .left = 7 * hold(t, 2.8, 2.95, 3.4, 3.5) - 7 * hold(t, 3.45, 3.6, 4.1, 4.3)});
      p.look(12 * hold(t, 2.7, 2.8, 3.4, 3.45) - 12 * hold(t, 3.45, 3.55, 4.1, 4.2));
      p.blink(blinks(t, 0.9, 2.5, 4.7, 5));
    })},
    {"PeekOut", clip("Look whether they have gone", "tricks", 4, false, [](APose& p, double t, double, const A& a) {
      stands(p, a, 0, 0);
      const double k = keys(t, {{0.1, 1}, {0.9, 0.55}, {1.9, 0.5}, {2.05, 0.62}, {2.5, 0.3}, {3.6, 0}}), l = 1 - keys(t, {{2.2, 0}, {3.1, 0.7}, {3.9, 1}}), look = keys(t, {{0.8, 0}, {1.05, 26}, {1.45, 24}, {1.65, -28}, {2.05, -24}, {2.6, 0}});
      inside(p, a, k, l);
      p.neck({.left = look * 0.5});
      p.head({.left = look * 0.8, .tilt = 7 * hold(t, 1.6, 1.8, 2, 2.3)});
      p.blink(blinks(t, 0.7, 1.55, 2.2, 3.4));
    }, {.into = "Idle"})},
    {"Upset", clip("On its back", "tricks", 2.6, true, [](APose& p, double, double u, const A& a) {
      const double r = 10 * wave(u);
      tipped(p, 180 + r);
      p.x -= (r * DEG * 0.8 * formOn(p).S.dome + 0.004) * unit(a);
      p.left += 3 * wave(u + 0.1);
      flail(p, a, u * 2, 1);
      onBack(p, 0.55 + 0.2 * wave(u * 2), 20 * wave(u + 0.12));
      p.jaw(5 + 5 * max(0.0, wave(u * 2)));
      p.blink(hold(u, 0.4, 0.42, 0.43, 0.47));
    })},
    {"FlipOver", clip("Tip over", "tricks", 2.7, false, [](APose& p, double t, double, const A& a) {
      stands(p, a, 0, 0);
      const double r = keys(t, {{0, 0}, {0.55, 14}, {0.8, 8}, {1.3, 62}, {1.62, 150}, {1.9, 197}, {2.2, 171}, {2.45, 183}, {2.7, 180}}), k = ramp(t, 0.6, 1);
      p.lie = max(p.lie, ramp(t, 0.35, 0.8));
      p.roll += r;
      p.x -= 0.12 * sin(PI * clamp(r / 180, 0, 1)) * unit(a);
      flail(p, a, t * 0.77 + 0.92, 1, k);
      if (t > 1.1) onBack(p, 0.55 * ramp(t, 1.2, 1.8), 0); else drawn(p, a, -0.3 * hold(t, 0.4, 0.7, 1.1, 1.12));
      p.jaw(16 * hold(t, 0.8, 1, 1.5, 2) + 5 * ramp(t, 2, 2.6));
    }, {.into = "Upset", .marks = {{"fall", 1.6}}})},
    {"RightItself", clip("Right itself", "tricks", 4.6, false, [](APose& p, double t, double, const A& a) {
      // it rocks, higher each time, sets its head against the ground, and the third time it goes over
      const double r = keys(t, {{0, 180}, {0.45, 194}, {0.95, 163}, {1.45, 206}, {2.05, 142}, {2.3, 134}, {2.7, 82}, {2.95, 20}, {3.15, -7}, {3.35, 4}, {3.55, 0}}), push = hold(t, 1.6, 2, 2.35, 2.75), k = 1 - ramp(t, 2.8, 3.3);
      p.lie = swims(a) ? 1 : 1 - ramp(t, 3.6, 4.4);
      p.roll += r;
      p.x -= ((r - 180) * DEG * formOn(p).S.dome * 0.6 * (1 - ramp(t, 2.1, 2.5)) - 0.1 * sin(PI * clamp(r / 180, 0, 1)) * ramp(t, 2.1, 2.5)) * unit(a);
      flail(p, a, t * 0.77, 1 - 0.5 * push, k);
      onBack(p, (0.55 + 0.45 * push) * (1 - ramp(t, 2.4, 2.9)), -16 * push);
      p.jaw(9 * hold(t, 1.6, 1.9, 2.4, 3));
      p.head({.tilt = 9 * hold(t, 3.1, 3.2, 3.4, 3.7)});
      p.blink(max(0.7 * push, blinks(t, 3.2, 3.9)));
    }, {.into = "Idle"})},
    {"ShellSpin", clip("Spin on its shell", "tricks", 3.6, false, [](APose& p, double t, double, const A& a) {
      const double k = hold(t, 0.3, 0.8, 2.5, 3.3);
      tipped(p, 180 + 7 * wave(t / 3.6 * 2) * (1 - k));
      p.left += 1080 * smoothstep(0.35, 3.3, t);
      flail(p, a, (t / 3.6) * 3, 1 - 0.95 * k, 1);
      shut(p, a, 0.7 * k);
      if (k < 0.5) onBack(p, 0.55 * (1 - k * 2), 0); else drawn(p, a, 0.8 * (k - 0.5) * 2);
      p.blink(blinks(t, 0.4, 3.2));
    }, {.tempo = false, .into = "Upset"})},
    {"StretchNeck", clip("Look over the hedge", "tricks", 5, false, [](APose& p, double t, double, const A& a) {
      stands(p, a, t / 2.5, 0.4);
      const Form& f = formOn(p);
      const double k = keys(t, {{0.1, 0}, {1.2, 0.94}, {1.5, 1}, {3.6, 1}, {4.7, 0}}), l = keys(t, {{1.4, 0}, {2, 34}, {2.5, 30}, {3.1, -34}, {3.6, -26}, {4.4, 0}}), n = reachOf(f);
      if (!swims(a)) p.up += 9 * k, p.y += 0.012 * k * unit(a);
      crane(p, {f.head[0] + 0.62 * n * k, f.head[1] - 0.34 * n * k});
      p.neck({.left = l * 0.3});
      looks(p, {.up = 4 * k, .left = l, .tilt = -0.12 * l}, max(k, 0.2));
      p.blink(blinks(t, 1.3, 2.8, 4));
    })},
    {"Bask", clip("Lie in the sun", "rest", 7, true, [](APose& p, double t, double u, const A& a) {
      stands(p, a, 0, 0);
      p.lie = 1;
      // every leg out as far as it goes, soles up, the chin held to the sun
      crane(p, ahead(p, 0.12 + 0.02 * wave(u * 2), 0.3));
      const double s = 0.05 * wave(u * 2);
      for (const auto& [c, g] : SIDES) {
        const double spread = 0.12 * hold(t, g > 0 ? 2 : 4.4, g > 0 ? 2.4 : 4.8, g > 0 ? 3 : 5.2, g > 0 ? 3.5 : 5.8);
        if (swims(a)) aim(p, "F", c, {.arm = {1, 0.02 + spread, 0.25}, .blade = {1, 0.1 + spread, -0.1}, .face = {0, 1, 0}}, 0.9), aim(p, "H", c, {.arm = {0.5, 0.05, -1}, .blade = {0.6, 0.1 + spread, -1}}, 1);
        else aim(p, "F", c, {.arm = {1, -0.05 + s, 0.5}, .blade = {0.8, 0.1 + 3 * spread, 0.6}, .face = {-0.5, 1, 0}}, 1), aim(p, "H", c, {.arm = {0.42, 0.02 + s, -1}, .blade = {0.32, 0.12 + 2 * spread, -1}, .face = webs(a) ? V3{0, 1, 0} : V3{0, 0.2, 1}}, 1);
      }
      p.neck({.left = 9 * wave(u)});
      looks(p, {.up = 20 + 3 * wave(u * 2 + 0.1), .left = 12 * wave(u), .tilt = 5 * wave(u + 0.1)});
      p.tail({.left = 12 * wave(u + 0.3)});
      p.blink(max(0.55, hold(t, 0.5, 1.2, 3.8, 4.4)));
    })},
    {"Dig", clip("Dig a nest", "tricks", 3.6, true, [](APose& p, double t, double u, const A& a) {
      // hind foot after hind foot: down, a scoop, and the sand is flung out to the side
      stands(p, a, 0, 0);
      p.lie = 1;
      p.up += 5;
      const double s = wave(u);
      p.roll -= 4 * s;
      p.turn("Body", 0, 3 * s);
      if (!swims(a)) aim(p, "F", "", {.arm = {0.95, -0.25, 0.55}, .blade = {0.4, -0.2, 1}, .face = {0, 1, 0.2}}, 0.9);
      for (const auto& [c, g] : SIDES) {
        const double v = mod(mod(u + (g > 0 ? 0 : 0.5), 1) + 1, 1), out = keys(v, {{0, 0}, {0.12, 0.1}, {0.34, 1}, {0.46, 0.7}, {0.62, 0}, {1, 0}}), reach = hold(v, 0, 0.08, 0.14, 0.3), up = keys(v, {{0, -0.25}, {0.1, -0.5}, {0.3, 0.55}, {0.46, 0.2}, {0.66, -0.25}, {1, -0.25}});
        aim(p, "H", c, {.arm = {0.35 + 1 * out, -0.1 + 0.35 * out, -1 + 0.5 * out}, .blade = {0.2 + 1.2 * out, up, -1 + 0.6 * out}, .face = {-0.2 - 0.7 * out, 1, 0.5 * reach}}, 1);
      }
      drawn(p, a, -0.15 + 0.05 * wave(u * 2));
      p.neck({.left = 8 * s});
      p.head({.up = -6, .left = 7 * s});
      p.tail({.up = 25});
      p.blink(max(0.3, blinks(t, 1.4, 3)));
    })},
    {"Wave", clip("Wave", "tricks", 2.8, false, [](APose& p, double t, double, const A& a) {
      const double k = hold(t, 0.1, 0.65, 2, 2.6), s = wave(t * 1.9);
      stands(p, a, 0, 0);
      if (!swims(a)) p.x -= 0.03 * k * unit(a), p.up += 5 * k;
      p.roll += (swims(a) ? 5 : 6) * k;
      aim(p, "F", "L", {.arm = {1, 0.35 + 0.1 * s, 0.75}, .blade = {0.7 + 0.5 * s, 1.25, 0.6}, .face = {0.1, -0.5, 1}}, k);
      drawn(p, a, -0.35 * k);
      p.neck({.left = 13 * k});
      looks(p, {.up = 10 * k, .left = 20 * k, .tilt = 9 * k + 3 * s * k}, 0.9);
      p.jaw(8 * k);
      p.blink(blinks(t, 0.4, 1.9));
    })},
    {"SlowDance", clip("Dance slowly", "tricks", 8, true, [](APose& p, double t, double u, const A& a) {
      // a step to the left, a step to the right, one foot held up in between; the neck draws a slow eight
      const Form& f = formOn(p);
      const double s = wave(u), n = reachOf(f);
      const auto lift = [&](double at) { return pow(max(0.0, wave(u - at)), 1.4); };
      stands(p, a, 0, 0);
      p.left += 9 * s;
      p.roll -= 5 * s;
      if (swims(a)) for (const auto& [c, g] : SIDES) aim(p, "F", c, {.arm = {1, 0.1 + 0.6 * lift(g > 0 ? 0 : 0.5), 0.3 * g * s}, .blade = {1, 0.2 + 1.2 * lift(g > 0 ? 0.02 : 0.52), 0.2 * g * s}, .face = {-0.4, 1, 0}}, 0.9);
      else {
        p.x -= 0.028 * s * unit(a);
        p.y += (0.012 + 0.006 * wave(u * 2)) * unit(a);
        aim(p, "F", "L", {.arm = {1, 0.12, 0.7}, .blade = {0.8, 0.7, 0.9}, .face = {0, 0.6, -0.8}}, lift(0));
        aim(p, "F", "R", {.arm = {1, 0.12, 0.7}, .blade = {0.8, 0.7, 0.9}, .face = {0, 0.6, -0.8}}, lift(0.5));
        put(p, a, "HL", {.up = 0.02 * lift(0.62)});
        put(p, a, "HR", {.up = 0.02 * lift(0.12)});
      }
      crane(p, {f.head[0] + (0.28 + 0.16 * wave(u * 2)) * n, f.head[1] - 0.06 * n});
      p.neck({.left = 30 * wave(u + 0.08)});
      looks(p, {.up = 13 + 7 * wave(u * 2 + 0.1), .left = 26 * wave(u + 0.12), .tilt = -13 * wave(u + 0.05)});
      p.tail({.left = 25 * wave(u + 0.2)});
      p.blink(max(0.45 + 0.45 * wave(u * 2 - 0.1), blinks(t, 4)));
    })},
    {"Ram", clip("Ram with the shell", "fight", 2, false, [](APose& p, double t, double, const A& a) {
      const double back = hold(t, 0.05, 0.5, 0.55, 0.78), hit = hold(t, 0.62, 0.84, 0.88, 1.5), r = ring(t - 0.86, 5, 0.5) * (t > 0.86 ? 1 : 0);
      stands(p, a, 0, 0);
      p.z += (-0.045 * back + 0.075 * hit - 0.012 * r) * unit(a);
      if (!swims(a)) p.y += (0.006 * back - 0.012 * hit) * unit(a), p.up += 4 * back - 7 * hit;
      else p.up += 3 * back;
      drawn(p, a, (formOn(p).S.dome < 0.1 ? 0.27 : 0.62) * hold(t, 0.1, 0.45, 1.3, 1.9), {.up = 0.1 * hit});
      p.head({.up = -7 * hit});
      p.jaw(18 * hold(t, 1.25, 1.4, 1.55, 1.8));
      p.roll += 3 * r;
      p.blink(hold(t, 0.72, 0.82, 0.95, 1.1));
    }, {.marks = {{"hit", 0.86}}})},

    // ---- in the water, which is y = 0
    {"Swim", clip("Swim", "water", 2.2, true, [](APose& p, double, double u, const A& a) {
      afloat(p, a, -0.5 * formOn(p).S.dome + 0.006 * wave(u * 2), swims(a) ? 3 : 8);
      stroke(p, a, u, 0.85);
      crane(p, ahead(p, 0.28, 0.08));
      looks(p, {.up = 7 + 2 * wave(u * 2), .left = swims(a) ? 0 : 5 * wave(u + 0.2)}, 0.9);
      p.blink(hold(u, 0.7, 0.72, 0.74, 0.79));
    }, {.speed = 4})},
    {"SwimUnder", clip("Swim under water", "water", 2, true, [](APose& p, double, double u, const A& a) {
      p.draft = submerged(p.skel, a.L);
      afloat(p, a, p.skel.at[0].y + 0.05, 0);
      stroke(p, a, u, 1.15);
      crane(p, ahead(p, -0.3, 0.42));
      looks(p, {.up = 3 * wave(u + 0.2), .left = swims(a) ? 0 : 4 * wave(u + 0.3)}, 0.85);
    }, {.speed = 7})},
    {"Glide", clip("Bank and glide", "water", 6, true, [](APose& p, double, double u, const A& a) {
      // a long curve to one side and one to the other, the wings held out like a hawk's
      p.draft = submerged(p.skel, a.L);
      const double s = wave(u);
      afloat(p, a, p.skel.at[0].y + 0.05 + 0.05 * wave(u * 2 + 0.1), 6 * cos(TAU * u * 2));
      p.roll += 34 * s;
      p.left += -16 * cos(TAU * u);
      if (swims(a)) { for (const auto& [c, g] : SIDES) aim(p, "F", c, {.arm = {1, 0.1 - 0.12 * g * s + 0.05 * wave(u * 3), 0.05}, .blade = {1, 0.25 - 0.3 * g * s, -0.5}, .face = {-0.1, 1, 0.12}}, 1); rudder(p, 0.6 * s, 0.4, 0.08); }
      else for (const char* w : {"F", "H"}) { const double z = w[0] == 'F' ? 0.25 : -0.8; aim(p, w, "", {.arm = {1, -0.1 + 0.06 * wave(u * 3), z}, .blade = {1, 0, z - 0.2}, .face = {0, 1, 0}}, 1); }
      crane(p, ahead(p, -0.2, 0.36));
      p.neck({.left = 20 * s});
      looks(p, {.up = 4 * cos(TAU * u * 2), .left = 16 * wave(u - 0.05), .tilt = 12 * s}, 0.75);
      p.blink(hold(u, 0.3, 0.315, 0.325, 0.35));
    }, {.speed = 5})},
    {"Float", clip("Hang in the water", "water", 6, true, [](APose& p, double t, double u, const A& a) {
      const double bob = 0.008 * wave(u * 2), up = swims(a) ? 14 : 30;
      afloat(p, a, hangs(p, a) + bob, up + 2 * wave(u * 2 + 0.2));
      p.roll += 2.5 * wave(u);
      struct Foot { const char* id; double o; };
      if (swims(a)) { for (const auto& [c, g] : SIDES) aim(p, "F", c, {.arm = {1, -0.42 + 0.16 * wave(u * 2 + 0.05 * g), 0.2}, .blade = {1, -0.6 + 0.3 * wave(u * 2 - 0.12), -0.35}, .face = {0, 1, 0.3 * wave(u * 2)}}, 1); rudder(p, 0.3 * wave(u), 0.6, -0.5); }
      else for (const auto& [id, o] : {Foot{"FL", 0}, {"HR", 0.1}, {"FR", 0.5}, {"HL", 0.6}}) dabble(p, id, u * 2 + o, 0.5);
      const double l = keys(t, {{0, 0}, {1.2, 24}, {2.6, 20}, {3.8, -22}, {5, -18}, {6, 0}});
      crane(p, ahead(p, 0.24, 0.16));
      p.neck({.left = l * 0.6});
      looks(p, {.up = 9 + 3 * wave(u * 2 + 0.15), .left = l});
      p.blink(blinks(t, 0.7, 3.1, 4.6));
    })},
    {"Dive", clip("Dive", "water", 2.8, false, [](APose& p, double t, double, const A& a) {
      // a breath with the nose up, then the head goes down and the shell tips after it
      const double k = ramp(t, 0.5, 1.4), up0 = swims(a) ? 14 : 30, y0 = hangs(p, a);
      afloat(p, a, keys(t, {{0, y0}, {0.4, y0 + 0.03}, {1, y0 - 0.08}, {2.8, -1.25}}), keys(t, {{0, up0}, {0.4, up0 + 6}, {1.3, -44}, {2.1, -50}, {2.8, -38}}));
      p.z += 0.2 * k * unit(a);
      stroke(p, a, t * 0.9, 0.4 + 0.75 * k);
      crane(p, ahead(p, lerp(0.24, -0.3, ramp(t, 0.35, 0.9)), lerp(0.16, 0.4, k)));
      looks(p, {.up = lerp(14, -46, ramp(t, 0.4, 1.1))}, 0.8);
      p.jaw(12 * hold(t, 0.05, 0.2, 0.3, 0.45));
      p.blink(blinks(t, 0.9));
    }, {.into = "SwimUnder", .marks = {{"under", 1.1}}})},
    {"Surface", clip("Come up for air", "water", 3, false, [](APose& p, double t, double, const A& a) {
      const double up = swims(a) ? 14 : 30, y0 = hangs(p, a), k = ramp(t, 1.2, 1.8), puff = hold(t, 1.66, 1.76, 2, 2.3);
      afloat(p, a, keys(t, {{0, -1.2}, {1.4, y0 - 0.1}, {1.72, y0 + 0.045}, {2.15, y0 - 0.02}, {2.55, y0 + 0.006}, {3, y0}}), keys(t, {{0, 46}, {1.1, 44}, {1.8, up + 6}, {2.3, up - 2}, {3, up}}));
      stroke(p, a, t * 0.9, 1 - 0.6 * k);
      crane(p, ahead(p, lerp(-0.1, 0.24, k) + 0.1 * puff, lerp(0.3, 0.16, k)));
      looks(p, {.up = lerp(40, 9, k) + 12 * puff}, 0.9);
      p.jaw(22 * puff);
      p.blink(max(hold(t, 1.5, 1.6, 1.75, 1.95), blinks(t, 2.5)));
    }, {.into = "Float", .marks = {{"up", 1.6}}})},
    {"SplashDive", clip("Off the log", "water", 2.6, false, [](APose& p, double t, double, const A& a) {
      // y = 0 is the edge it sits on: a look over it, a shove with the hind legs, and it is gone before the plop
      const double go = ramp(t, 0.5, 0.68), fall = max(0.0, t - 0.72);
      stands(p, a, 0, 0);
      p.through = t > 0.7;
      if (!swims(a)) p.lie = hold(t, 0, 0.3, 0.55, 0.7); else p.lie = 1 - ramp(t, 0.55, 0.7);
      p.up += keys(t, {{0, 0}, {0.35, -4}, {0.72, -10}, {1.15, -52}, {1.9, -40}, {2.6, -12}});
      p.z += keys(t, {{0.4, 0}, {0.72, 0.16}, {1.1, 0.42}, {1.9, 0.78}, {2.6, 1}}) * unit(a);
      p.y += (t < 1.05 ? -min(0.42, 1.9 * fall * fall) : keys(t, {{1.05, -0.207}, {1.3, -0.52}, {1.9, -0.78}, {2.6, -0.85}})) * unit(a) * (swims(a) ? 0.6 : 1);
      const double reach = go * (1 - ramp(t, 1.35, 1.7));
      aim(p, "F", "", {.arm = {1, 0.12, 0.35}, .blade = {1, 0.3, 0.1}, .face = {0, 1, 0}}, reach);
      aim(p, "H", "", {.arm = {0.45, 0.05, -1}, .blade = {0.35, 0, -1}, .face = {0, 1, 0}}, reach);
      if (t > 1.35) stroke(p, a, (t - 1.35) * 0.8, 0.9 * ramp(t, 1.35, 1.8));
      crane(p, ahead(p, lerp(0, -0.3, go), lerp(0.2, 0.42, go) * ramp(t, 0, 0.4)));
      looks(p, {.up = keys(t, {{0, 0}, {0.35, -26}, {0.7, -10}, {1.1, -40}, {2.6, -8}})}, 0.8);
      p.blink(hold(t, 0.8, 0.92, 1.2, 1.4));
    }, {.into = "SwimUnder", .marks = {{"splash", 0.95}}})},
    {"HaulOut", clip("Climb out", "water", 4.4, false, [](APose& p, double t, double, const A& a) {
      // the arms over the edge first, and then the house
      const double y = keys(t, {{0, -0.3}, {0.7, -0.24}, {1.5, -0.14}, {1.7, -0.155}, {2.5, -0.02}, {2.8, 0}}), up = keys(t, {{0, 36}, {0.8, 34}, {1.6, 24}, {2.5, 5}, {2.9, 0}}), on = ramp(t, 2.5, 2.9), kick = 1 - ramp(t, 1.9, 2.5);
      p.through = t < 2.85;
      if (swims(a)) p.lie = on; else p.lie = hold(t, 2.5, 2.9, 3.3, 4.2);
      p.up += up;
      p.y += y * unit(a);
      p.z += keys(t, {{0, -0.4}, {0.8, -0.36}, {1.5, -0.2}, {2.6, 0}, {4, 0}}) * unit(a);
      p.roll += 5 * wave(t * 0.9) * kick;
      for (const auto& [c, o] : SIDES) {
        const double on2 = ramp(t, o > 0 ? 0.2 : 0.55, o > 0 ? 0.7 : 1.05);
        if (on2 < 1) aim(p, "F", c, {.arm = {1, -0.1, 0.4}, .blade = {1, 0, 0.3}, .face = {0, 1, 0}}, 1 - on2);
        if (!(kick > 0)) continue;
        if (swims(a)) aim(p, "H", c, {.arm = {0.5, 0.2 * wave(t * 1.4 + 0.25 * o), -1}, .blade = {0.5, 0.3 * wave(t * 1.4 + 0.25 * o - 0.1), -1}}, kick);
        else aim(p, "H", c, {.arm = {0.8, -0.4 + 0.2 * wave(t * 1.4 + 0.25 * o), -0.8}, .blade = {0.6, -0.5, -0.8 + 0.4 * wave(t * 1.4 + 0.25 * o)}, .face = {0, 1, 0.3}}, kick);
      }
      crane(p, ahead(p, lerp(0.3, 0, on), 0.16 * (1 - on)));
      looks(p, {.up = 10 * (1 - on), .left = 8 * wave(t * 0.45) * (1 - ramp(t, 3.6, 4.4))}, 0.9);
      p.jaw(8 * hold(t, 1.2, 1.5, 2.2, 2.6));
      p.blink(blinks(t, 0.4, 2.9, 3.6));
    }, {.into = "Idle"})},
  });
  for (auto& [name, c] : all) if (c) c->fn = [fn = c->fn](APose& p, double t, double u, const A& a) {
    fn(p, t, u, a);
    settle(p, a, swims(a) ? 0.011 : webs(a) ? 0.013 * a.body["feet"] : 0.02, swims(a) ? 0.045 * a.body["feet"] : webs(a) ? 0.02 : 0.005);
  };
  return all;
}
/** The same strokes, and further with each. */
OwnClips brisk(const OwnClips& made, double k) {
  OwnClips out;
  for (const char* n : {"Swim", "SwimUnder", "Glide"}) { const AnimalClip& c = *made.at(n); out.emplace_back(n, c.with({.speed = *c.speed * k})); }
  return out;
}

// ---- what it wears ----------------------------------------------------------------------------------------------------------------------------------
const Vec3 Z1(0, 0, 1), UP(0, 1, 0);
Vec3 mirrored(const Vec3& p) { return p.clone().multiply(Vec3(-1, 1, 1)); }
/** What stands on the shell: the way up to it at a place beside its top, how low it is under the corners of a thing, and the size things are made in (1 on a tortoise). */
struct Bed {
  Kit& k;
  const Form& F;
  Skin s;
  double z0, u, top;
  explicit Bed(Kit& k, double big = 1) : k(k), F(formOf(k.traits)), s(k.on("Body")), z0(k.need("saddle").at.z), u(big * sqrt((F.S.W / SHELLS().at("dome").W) * (F.S.L / SHELLS().at("dome").L))), top(k.need("saddle").at.y) {}
  Vec3 at(double x, double z, double up = 0) const {
    const double y = rimAt(F, z0 + z);
    Vec3 p = k.flesh.hit({x, y, z0 + z}, {0, 1, 0}, 2, true).value_or(Vec3(x, y, z0 + z));
    p.y += up;
    return p;
  }
  double low(double w, double d) const {
    double y = INF;
    for (const V2& q : {V2{1, 1}, V2{1, -1}, V2{1, 0}, V2{0, 1}, V2{0, -1}}) y = min(y, at(q[0] * w, q[1] * d).y);
    return y;
  }
  /** A place by how far it is over the ground and ahead of the shell's top. */
  Vec3 p(double x, double y, double z) const { return {x, y, z0 + z}; }
};
/** A flat board of any outline, `thick` behind its face. */
void board(Kit& k, std::string_view channel, const List<Vec3>& pts, double thick, const Skin& skin) {
  Sink& s = k.sink(channel);
  Vec3 n;
  const int m = int(pts.size());
  for (int i = 0; i < m; i++) n.add(Vec3().crossVectors(pts[i], pts[(i + 1) % m]));
  n.normalize();
  const Vec3 x = (pts[1] - pts[0]).normalize(), y = Vec3().crossVectors(n, x);
  const auto face = [&](const List<Vec3>& q, const Vec3& d) {
    const int b = s.count();
    for (const Vec3& p : q) s.vertex(p, d, p.dot(x) * 5, p.dot(y) * 5 + p.dot(n) * 5, skin);
    for (int i = 1; i + 1 < int(q.size()); i++) for (int j : {b, b + i, b + i + 1}) s.idx.push_back(j);
  };
  const List<Vec3> far = mapped(pts, [&](const Vec3& p) { return p.clone().addScaledVector(n, -thick); });
  face(pts, n);
  face(List<Vec3>(far.rbegin(), far.rend()), n.clone().negate());
  for (int i = 0; i < m; i++) { const int j = (i + 1) % m; face({pts[i], far[i], far[j], pts[j]}, Vec3().crossVectors(pts[j] - pts[i], n).normalize()); }
}
List<Vec3> smooth(const List<Vec3>& p, int n) { const Curve c = curve(p); return filled(n + 1, [&](int i) { return c(double(i) / n); }); }
template <class F> List<Vec3> loop(int n, F f) { return filled(n, [&](int i) -> Vec3 { return f((double(i) / n) * TAU); }); }
List<Vec3> backwards(const List<Vec3>& p) { return {p.rbegin(), p.rend()}; }
/** A strap down the shell from `from` on a thing that stands on it to the edge at `z`, and a hook under that. */
void lash(Kit& k, std::string_view strap, std::string_view hook, const Vec3& from, double z, double wide, double thick) {
  const Form& F = formOf(k.traits);
  const Skin s = k.on("Body");
  const int g = from.x < 0 ? -1 : 1, n = 9;
  const double a0 = atan2(abs(from.x), from.y - F.rim);
  List<Vec3> pts{from};
  for (int i = 1; i <= n; i++) {
    const double f = double(i) / n, a = lerp(a0, PI / 2, f), zz = lerp(from.z, z, f);
    if (auto p = k.flesh.hit({0, rimAt(F, zz), zz}, {sin(a) * g, cos(a), 0}, 2, true)) { const Vec3 out = k.flesh.normal(*p, {}, true); pts.push_back(p->addScaledVector(out, thick * 1.1)); }
  }
  sweep(k.sink(strap), smooth(pts, 26), Girth(wide / 2, thick), s, {.cols = 8, .caps = true, .up = Z1});
  // (the hook: a ring the strap is sewn round, and a claw that holds the rim from below)
  const Vec3 e = pts.back(), o(g, 0, 0);
  const double w = wide * 0.62;
  k.cord(hook, mapped(List<V2>{{-1, 0.5}, {1, 0.5}, {1, -0.4}, {-1, -0.4}, {-1, 0.5}}, [&](const V2& q) { return Vec3((e + Vec3(0, q[1] * w, q[0] * w)).addScaledVector(o, thick * 0.6)); }), thick * 0.7, s, {.cols = 6});
  for (double x : {-0.6, 0.6}) k.cord(hook, mapped(List<V2>{{0.6, -0.35}, {0.7, -1.1}, {0.1, -2.0}, {-1.6, -2.1}, {-2.3, -1.6}}, [&](const V2& q) { return Vec3((e + Vec3(0, q[1] * w * 0.8, x * w)).addScaledVector(o, q[0] * w * 0.6)); }), thick * 0.8, s, {.cols = 6});
}
/** A flower on its stalk: five petals and an eye. */
void flower(Kit& k, const Str& petal, const Vec3& root, const Vec3& way, double len, double r, const Skin& s, double seed) {
  const Vec3 d = way.clone().normalize(), c = root + d * len, x(cos(seed), 0, sin(seed)), a = x.clone().addScaledVector(d, -x.dot(d)).normalize(), b = Vec3().crossVectors(d, a);
  k.cord("leaf", {root, root.clone().lerp(c, 0.5).addScaledVector(a, len * 0.08), c}, r * 0.13, s, {.cols = 5});
  k.lock(root + d * (len * 0.15), a + d, {.len = len * 0.62, .wide = r * 0.32, .thick = 0.3, .droop = 0.25, .skin = s, .points = 4, .sink = "leaf", .belly = 0.55});
  for (int i = 0; i < 5; i++) {
    const double q = (i / 5.0) * TAU;
    const Vec3 e = (a * cos(q)).addScaledVector(b, sin(q));
    k.lock(c, e + d * 0.35, {.len = r, .wide = r * 0.42, .thick = 0.35, .flat = d.clone().cross(e), .skin = s, .points = 4, .sink = petal, .belly = 0.66});
  }
  k.bead("eye", c + d * (r * 0.12), r * 0.26, s, {.rows = 5, .cols = 8});
}
/** Something round, warped a little like a stone or a cushion of moss. */
void lump(Kit& k, std::string_view channel, const Vec3& at, const V3& r, const Skin& s, double seed, double fine = 1) {
  k.bead(channel, at, r, s, {.rows = int(round(6 * fine)), .cols = int(round(10 * fine)), .warp = [=](Vec3& p) { p.multiplyScalar(1 + 0.12 * sin(p.x * 3 + seed * 5) * cos(p.z * 3.4 + seed)); }, .turn = {0, seed * 77, 0}});
}

void strawHat(Kit& k) {
  const Hat P = hatOn(k, 1.06, {.ahead = -0.1, .up = -0.27, .tilt = -15, .roll = 4});
  const double r = P.r;
  const Skin& s = P.s;
  const auto brim = [](Vec3& p, double q) {
    const double e = hypot(p.x, p.z);
    if (e < 1.06) return;
    const double f = (e - 1.06) / 0.8;
    double bite = 0;
    for (double d : {-0.17, 0.0, 0.17}) bite = max(bite, 1 - pow((q - 2.35 - d) / 0.12, 2));
    const double l = 1 - 0.13 * sqrt(bite) * smoothstep(0.55, 1, f);
    p.x *= l, p.z *= l;
    p.y += -0.12 * f * f + 0.075 * f * sin(q * 3 + 0.8) + 0.05 * f * sin(q * 5);
  };
  lathe(k.sink("straw"), {{1.84, -0.03}, {1.86, 0.0}, {1.82, 0.03}, {1.5, 0.05}, {1.2, 0.07}, {1.04, 0.1}, {1.01, 0.32}, {0.96, 0.6}, {0.8, 0.8}, {0.45, 0.9}, {0.001, 0.92}}, P.m, s, {.cols = k.n(56), .warp = brim});
  lathe(k.sink("plait"), {{1.84, -0.03}, {1.5, -0.005}, {1.2, 0.0}, {1.02, 0.0}, {0.95, 0.3}}, P.m, s, {.cols = k.n(56), .warp = brim, .flip = true});
  // the plait goes round and round, from the crown to the edge
  for (const V2& g : {V2{1.82, 0.0}, V2{1.66, 0.045}, V2{1.5, 0.058}, V2{1.34, 0.068}, V2{1.18, 0.08}, V2{0.985, 0.52}, V2{0.91, 0.68}, V2{0.72, 0.84}, V2{0.45, 0.905}}) {
    const double e = g[0], y = g[1];
    sweep(k.sink("plait"), loop(k.n(60), [&](double q) { Vec3 p(cos(q) * e, y, sin(q) * e); brim(p, q); return P(p.x, p.y, p.z); }), [&](double f) -> Girth { return r * (e > 1.8 ? 0.045 : 0.02 + 0.007 * sin(f * TAU * 30)); }, s, {.closed = true, .cols = 5});
  }
  lathe(k.sink("ribbon"), {{1.03, 0.09}, {1.07, 0.12}, {1.045, 0.38}, {1.0, 0.41}}, P.m, s, {.cols = k.n(36)});
  const Vec3 K = P(0.98, 0.25, 0.42), o = (K - P(0, 0.25, 0)).normalize();
  for (const V2& q : {V2{-0.5, 0.75}, V2{0.35, 0.6}}) k.lock(K, {0.35, -0.12 + q[0] * 0.3, q[0] - 0.4}, {.len = r * q[1], .wide = r * 0.13, .thick = 0.25, .droop = 0.2, .skin = s, .sink = "ribbon", .belly = 0.75});
  flower(k, "petal", K, o + Vec3(0, 0.55, 0.15), r * 0.24, r * 0.36, s, 1);
  for (double d : {-0.3, 0.05}) {
    const Vec3 w = (o * 0.35).add(Vec3(0, 1, d - 0.45)).normalize(), e = K + w * (r * 0.55);
    k.cord("plait", {K, e}, r * 0.022, s, {.cols = 5});
    for (int i = 0; i < 7; i++) k.lock(e + w * (r * 0.055 * (i - 1)), w + Vec3(sin(i * 2.4), 0, cos(i * 2.4)) * 0.5, {.len = r * 0.17, .wide = r * 0.05, .thick = 0.7, .skin = s, .points = 3, .sink = "straw"});
  }
}

void goggles(Kit& k) {
  const Traits& t = k.traits;
  const Form& F = formOf(t);
  const HeadAt& h = F.h;
  const double M = F.m, r = 0.0195 * F.hs * max(1.02, t.body["eyes"]) * 1.34;
  const Skin s = k.on("Head");
  const Vec3 z = Vec3(0.86, 0.16, 0.62).normalize(), x = Vec3().crossVectors(UP, z).normalize(), y = Vec3().crossVectors(z, x), e = v3(k.j("LeftEye"));
  const auto on = [&](int g, double a, double R, double d) { Vec3 p = e.clone().addScaledVector(x, cos(a) * R * r * 1.08).addScaledVector(y, sin(a) * R * r).addScaledVector(z, d * r); p.x *= g; return p; };
  k.sides([&](int g) {
    // a leather cup that is sewn to the head's shape, a ring screwed on it, and the pane in that
    constexpr V2 rows[] = {{1.32, -0.35}, {1.36, 0.1}, {1.24, 0.5}, {1.06, 0.62}};
    const int cols = k.n(26);
    sheet(k.sink("cup"), 3, cols, [&](double u, double v, Vec3& out) { const V2& q = rows[int(round(v * 3))]; out = on(g, u * TAU, q[0], q[1]); }, [&] { return s; }, [&](const Vec3& p) { return p - on(g, 0, 0, 0); }, true);
    sweep(k.sink("frame"), loop(cols, [&](double a) { return on(g, a, 1.12, 0.62); }), r * 0.13, s, {.closed = true, .cols = 7});
    for (int i = 0; i < 6; i++) k.bead("frame", on(g, (i / 6.0) * TAU + 0.3, 1.2, 0.68), r * 0.09, s, {.rows = 4, .cols = 6});
    sheet(k.sink("lens"), 4, cols, [&](double u, double v, Vec3& out) { out = on(g, u * TAU, 1.08 * max(0.01, v), 0.66 + 0.22 * (1 - v * v)); }, [&] { return s; }, z.clone().setX(z.x * g), true);
  });
  // over the nose from the one to the other, and round the back of the head
  const Vec3 top = k.flesh.hit(h(0, 0.01, M * 0.68), {0, 1, 0.1}).value_or(v3(h(0, 0.05, M * 0.68))), a = on(1, 0.35, 1.3, 0.2), mid = top + Vec3(0, r * 0.16, 0), arch = a.clone().lerp(mid, 0.6).add(Vec3(0, r * 0.12, 0));
  k.cord("cup", {a, arch, mid, mirrored(arch), mirrored(a)}, Girth(r * 0.13, r * 0.26), s, {.cols = 7, .up = UP});
  const Vec3 c = v3(h(0, 0.018, 0.018)), L = on(1, PI, 1.26, 0.15);
  List<Vec3> pts{mirrored(L)};
  for (int i = 0; i < 17; i++) {
    const double w = (i / 16.0 - 0.5) * 2;
    const Vec3 d = Vec3(sin(w * 1.62), 0.62 * cos(w * 1.62), -0.78 * cos(w * 1.62)).normalize(), p = k.flesh.hit(c, d, 1).value_or(c) + d * (r * 0.1);
    if (p.z < L.z - r * 0.3) pts.push_back(p);
  }
  pts.push_back(L);
  const auto nor = [&](const Vec3& p) { return Vec3((p - c).normalize()); };
  const List<Vec3> line = smooth(pts, 44), side = mapped(line, [&](const Vec3& p, int i) { return Vec3(Vec3().crossVectors(line[min(44, i + 1)] - line[max(0, i - 1)], nor(p)).normalize()); });
  struct Band { const char* channel; double w, up; };
  for (const Band& b : {Band{"strap", 0.4, 0}, Band{"stripe", 0.13, 0.05}}) sheet(k.sink(b.channel), 44, 8, [&](double u, double v, Vec3& out) {
    const int i = int(round(v * 44));
    const double q = u * TAU;
    out = line[i].clone().addScaledVector(side[i], cos(q) * r * b.w).addScaledVector(nor(line[i]), sin(q) * r * 0.1 + r * b.up);
  }, [&] { return s; }, [&](const Vec3& p) {
    int near = 0;
    double best = 1e9;
    for (int i = 0; i < int(line.size()); i++) { const double d = line[i].distanceToSquared(p); if (d < best) best = d, near = i; }
    return Vec3((p - line[near]).addScaledVector(nor(line[near]), r * 0.001));
  }, true);
  k.sides([&](int g) { const Vec3 b = on(g, PI, 1.5, 0.12); k.cord("frame", mapped(List<V2>{{-1, -1}, {1, -1}, {1, 1}, {-1, 1}, {-1, -1}}, [&](const V2& q) { return b + Vec3(0, q[1] * r * 0.5, q[0] * r * 0.2); }), r * 0.07, s, {.cols = 5}); });
}

void spectacles(Kit& k) {
  const Form& F = formOf(k.traits);
  const HeadAt& h = F.h;
  const double hs = F.hs, m = F.m, q = F.skull, r = 0.0215 * hs, zz = max(0.092, m - 0.034);
  const Skin s = k.on("Head");
  const Vec3 top = k.flesh.hit(h(0, 0.0, zz), {0, 1, 0}).value_or(v3(h(0, 0.04, zz))), Z = Vec3(0.24, 0.2, 1).normalize(), x = Vec3().crossVectors(UP, Z).normalize(), y = Vec3().crossVectors(Z, x), c(r * 1.2, top.y - r * 0.12, top.z + r * 0.75);
  const auto on = [&](int g, double a, double R, double d = 0) { Vec3 p = c.clone().addScaledVector(x, cos(a) * R * r).addScaledVector(y, sin(a) * R * r * 0.92).addScaledVector(Z, d * r); p.x *= g; return p; };
  k.sides([&](int g) {
    sweep(k.sink("gold"), loop(k.n(26), [&](double a) { return on(g, a, 1); }), r * 0.095, s, {.closed = true, .cols = 7});
    sheet(k.sink("glass"), 3, k.n(26), [&](double u, double v, Vec3& out) { out = on(g, u * TAU, 0.97 * max(0.01, v), 0.12 * (1 - v * v)); }, [&] { return s; }, Z.clone().setX(Z.x * g), true);
    // the side goes back over the eye and hooks behind the brow
    const Vec3 a = on(g, 0.5, 1.02), brow = k.flesh.hit(h(0, 0.047, 0.06), {double(g), 0.12, 0}).value_or(v3(h(0.05 * g, 0.05, 0.06))), end = k.flesh.hit(h(0, 0.034, -0.004), {double(g), 0, 0}).value_or(v3(h(0.05 * g * q, 0.034, 0))), o(g * r * 0.2, 0, 0);
    k.bead("gold", a, r * 0.14, s, {.rows = 5, .cols = 7});
    k.cord("gold", {a, a.clone().lerp(brow, 0.5).add(Vec3(g * r * 0.35, r * 0.1, 0)), brow + o, end + o, end + Vec3(g * r * 0.12, -r * 0.7, -r * 0.35)}, r * 0.075, s, {.cols = 6});
    k.bead("bead", end + Vec3(g * r * 0.14, -r * 0.75, -r * 0.35), r * 0.16, s, {.rows = 5, .cols = 7});
  });
  const Vec3 a = on(1, PI * 0.86, 1), b(0, top.y + r * 0.2, top.z + r * 0.62), arch = a.clone().lerp(b, 0.5).add(Vec3(0, r * 0.14, 0));
  k.cord("gold", {a, arch, b, mirrored(arch), mirrored(a)}, r * 0.1, s, {.cols = 6});
}

void bowtie(Kit& k) {
  const Anchor a = k.collar();
  const double r = a.r, t = r * 0.07;
  const List<RingPoint> ring = k.strap("collar", a.at, a.ahead, {.wide = r * 0.5, .thick = t, .skin = k.neckAt, .lie = true});
  const RingPoint low = ring[int(round(ring.size() / 2.0))];
  const Skin s = k.neckAt(low.p);
  const Vec3 z = (low.n + a.ahead * 0.45).normalize(), x(1, 0, 0), y = Vec3().crossVectors(z, x).normalize(), c = low.p + z * (r * 0.22);
  k.strap("silk", a.at + a.ahead * (-r * 0.04), a.ahead, {.wide = r * 0.2, .thick = t * 0.8, .off = t * 1.5, .skin = k.neckAt});
  const double B = 1.3;
  const auto P = [&](double u, double v, double w = 0) { return Vec3(c.clone().addScaledVector(x, u * r * B).addScaledVector(y, v * r * B).addScaledVector(z, w * r * B)); };
  k.sides([&](int g) {
    // the points of the collar, and the bow: pinched in the middle and full towards its ends
    board(k, "collar", mapped(g > 0 ? List<V2>{{0.12, 0.2}, {0.18, -0.34}, {0.72, 0.16}} : List<V2>{{-0.12, 0.2}, {-0.72, 0.16}, {-0.18, -0.34}}, [&](const V2& q) { return P(q[0], q[1], -0.02); }), t * 0.8, s);
    for (int f : {1, -1}) sheet(k.sink("silk"), 10, 10, [&](double u, double v, Vec3& out) {
      const double e = u * 2 - 1, w = lerp(0.12, 0.42, smoothstep(0, 0.85, v)) * (1 - 0.08 * v);
      out = P(g * v * (1.02 - 0.12 * (1 - e * e)), e * w, 0.12 + f * 0.14 * pow(sin(PI * min(1.0, v * 1.02)), 0.7) * (1 - pow(e, 4)) + 0.035 * cos(e * 7) * (1 - v) * f);
    }, [&] { return s; }, z * f);
    for (const V2& q : {V2{0.36, 0.1}, V2{0.42, -0.14}, V2{0.62, 0.2}, V2{0.66, -0.06}, V2{0.64, -0.29}, V2{0.86, 0.08}, V2{0.86, -0.2}}) k.bead("dot", P(g * q[0], q[1], 0.125 + 0.14 * pow(sin(PI * min(1.0, q[0] * 1.02)), 0.7) * (1 - pow(q[1] / 0.42, 4))), {r * 0.075, r * 0.075, r * 0.026}, s, {.rows = 4, .cols = 8, .turn = {35, 0, 0}});
  });
  k.bead("silk", P(0, 0, 0.16), {r * 0.2, r * 0.25, r * 0.17}, s, {.rows = 7, .cols = 10});
}

void racer(Kit& k) {
  const Bed bed(k);
  const Form& F = bed.F;
  const Shell& S = F.S;
  const Skin& s = bed.s;
  const double u = bed.u, d = 0.5 * S.L, mid = bed.z0 * 0.5;
  const auto on = [](std::string_view part) { return part == "shell" || part == "rim"; };
  const auto side = [&](const Vec3& p) { return p.y - rimAt(F, p.z) - 0.2 * S.dome; };
  const auto lines = k.shell("cloth", 0.005 * u, [&](const Vec3& p, std::string_view part) { return on(part) ? min(d - abs(p.z - mid), side(p)) : -1.0; }, {.even = 2});
  for (const auto& l : lines) k.hem("check", l, {0.0042 * u, 0.011 * u});
  for (int g : {1, -1}) k.shell("stripe", 0.0075 * u, [&](const Vec3& p, std::string_view part) { return on(part) ? min(d - 0.004 - abs(p.z - mid), 0.012 * u - abs(g * p.x - 0.03 * u)) : -1.0; }, {.even = 2});
  for (int g : {1, -1}) {
    const double a = 57 * DEG, R = min(0.076 * u, d * 0.72);
    const Vec3 p = k.flesh.hit({0, F.rim, mid}, {sin(a) * g, cos(a) * (S.dome / 0.2), 0}, 2, true).value_or(Vec3(g * S.W * 0.8, F.rim, mid));
    // (a plate of tin: it stays round over whatever the cloth lies on)
    const Vec3 n = Vec3(sin(a) * g, cos(a) * 1.15, 0).normalize(), x = UP.clone().cross(n).normalize(), y = Vec3().crossVectors(n, x);
    double high = 0, low = INF;
    for (const Vec3& q : loop(16, [&](double q) { return p.clone().addScaledVector(x, cos(q) * R).addScaledVector(y, sin(q) * R); })) { const double v = (k.flesh.onto(q, true).p - p).dot(n); high = max(high, v), low = min(low, v); }
    const double off = high + 0.0105 * u, thick = off - low - 0.004 * u;
    const auto P = [&](double i, double j, double h = 0) { return Vec3(p.clone().addScaledVector(x, i * R).addScaledVector(y, j * R).addScaledVector(n, off + h)); };
    board(k, "plate", loop(k.n(36), [&](double q) { return P(cos(q), sin(q)); }), thick, s);
    sweep(k.sink("ink"), loop(k.n(36), [&](double q) { return P(cos(q), sin(q)); }), 0.0045 * u, s, {.closed = true, .cols = 7});
    const auto line = [&](const List<V2>& q, const Vec3& up) { k.cord("ink", mapped(q, [&](const V2& e) { return P(e[0], e[1], 0.0004 * u); }), Girth(0.12 * R, 0.0022 * u), s, {.cols = 6, .up = up}); };
    line({{-0.44, 0.5}, {0, 0.5}, {0.44, 0.5}}, y);
    line({{0.4, 0.52}, {0.14, 0.12}, {-0.03, -0.25}, {-0.1, -0.6}}, x);
    line({{-0.24, -0.04}, {0.05, -0.04}, {0.32, -0.04}}, y);
    for (double e : {0.62, -0.62}) {
      const double zz = mid + e * d, high = rimAt(F, zz) + 0.24 * S.dome;
      if (const auto q = k.flesh.hit({0, high, zz}, {double(g), 0, 0}, 2, true)) lash(k, "strap", "hook", *q + Vec3(g * 0.006, 0, 0), zz, 0.016 * u, 0.003 * u);
    }
  }
}

void cosy(Kit& k) {
  const Bed bed(k);
  const Form& F = bed.F;
  const Shell& S = F.S;
  const Skin& s = bed.s;
  const double u = bed.u, size = (F.Wa + F.La) / 2;
  const auto far = [&](const Vec3& p) { const Horn H = horn(F, p.x, max(p.y, rimAt(F, p.z)), p.z); return hypot(H.X / F.Wa, H.Y / F.La); };
  const auto rib = [&](const Vec3& p) { return 0.0075 * u + 0.0014 * sin(atan2(p.x / S.W, p.z / S.L) * 40); };
  struct Round { const char* channel; double a, b; };
  constexpr Round rings[] = {{"middle", -1, 0.2}, {"rose", 0.2, 0.38}, {"cream", 0.38, 0.54}, {"sea", 0.54, 0.7}, {"rose", 0.7, 0.86}, {"cream", 0.86, 1.2}};
  List<List<Seam>> border;
  for (int i = 0; i < 6; i++) {
    const Round& e = rings[i];
    const bool last = i == 5;
    const auto lines = k.shell(e.channel, rib, [&](const Vec3& p, std::string_view part) { if (part != "shell" && part != "rim") return -1.0; const double q = far(p); return min((q - e.a) * size, last ? p.y - rimAt(F, p.z) + 0.002 : (e.b - q) * size); }, {.even = 1});
    // (each round is held to the last with a row of stitches)
    for (const auto& l : lines) {
      if (last) { double m = 0; for (const Seam& q : l) m = m + q.p.y - rimAt(F, q.p.z); if (m / l.size() < 0.02) border.push_back(l); }
      else if (l.size() > 8 && far(l[0].p) > (e.a + e.b) / 2) k.hem(rings[i + 1].channel, l, 0.0042 * u);
    }
  }
  // a border of shells along the edge
  for (const auto& l : border) {
    k.hem("sea", l, 0.0065 * u);
    double run = 0;
    int turn = 0;
    for (size_t i = 1; i < l.size(); i++) {
      run += l[i].p.distanceTo(l[i - 1].p);
      if (!(run > 0.034 * u)) continue;
      run = 0;
      const Vec3 o = l[i].p.clone().setY(0).normalize();
      k.bead(turn++ % 2 ? "sea" : "middle", l[i].p + o * (0.005 * u) + Vec3(0, -0.006 * u, 0), {0.0165 * u, 0.015 * u, 0.0165 * u}, l[i].skin, {.rows = 5, .cols = 8});
    }
  }
  const Vec3 c = bed.p(0, bed.top + 0.03 * u, 0);
  const double R = 0.042 * u;
  k.bead("middle", c, R * 0.92, s, {.rows = 8, .cols = 12});
  for (int i = 0; i < 44; i++) {
    const double y = 1 - (i + 0.5) / 25, q = i * 2.39996, e = sqrt(max(0.0, 1 - y * y));
    if (y < -0.75) break;
    const Vec3 d(cos(q) * e, y, sin(q) * e);
    k.lock(c + d * (R * 0.6), d, {.len = R * 0.62, .wide = R * 0.24, .thick = 0.9, .skin = s, .points = 4, .sink = "pompon", .belly = 0.55});
  }
}

void garden(Kit& k) {
  const Bed bed(k, 1.36);
  const Skin& s = bed.s;
  const double u = bed.u, W = 0.125 * u, D = 0.165 * u;
  const auto rise = [&](double x, double z) { const double e = hypot(x / W, z / D); return 0.022 * u * sqrt(max(0.0, 1 - pow(e, 4))) + 0.0025 * u * sin(x * 60 / u + 1) * sin(z * 47 / u) * (e < 0.9 ? 1 : 0); };
  const auto P = [&](double x, double z, double up = 0) { return bed.at(x * u, z * u, rise(x * u, z * u) + up * u); };
  sheet(k.sink("grass"), 9, k.n(40), [&](double a, double v, Vec3& out) { const double e = max(0.012, sin((v * PI) / 2)), x = cos(a * TAU) * e * W, z = sin(a * TAU) * e * D; out = bed.at(x, z, v > 0.99 ? -0.006 * u : rise(x, z)); }, [&] { return s; }, UP, true);
  // a dry wall round it
  for (int i = 0; i < 26; i++) {
    const double a = (i / 26.0) * TAU, j = 0.5 + 0.5 * sin(i * 7.3);
    lump(k, "stone", bed.at(cos(a) * W * 1.03, sin(a) * D * 1.03, (0.004 + 0.004 * j) * u), {(0.0165 + 0.004 * j) * u, (0.0125 + 0.005 * j) * u, 0.0145 * u}, s, i, 1);
  }
  // the tree: a crooked trunk, a crown of leaves in lumps, apples
  const Vec3 root = P(-0.035, -0.055, -0.004);
  const auto T = [&](double x, double y, double z) { return root + Vec3(x * u, y * u, z * u); };
  const auto branch = [&](const Pts& pts, double from, double less, int cols) { k.cord("wood", pts, [&](double f) -> Girth { return (from - less * f) * u; }, s, {.cols = cols}); };
  branch({T(0, 0, 0), T(0.006, 0.035, 0.002), T(-0.003, 0.07, 0.004), T(0.004, 0.115, 0)}, 0.0125, 0.0065, 9);
  branch({T(-0.002, 0.06, 0.003), T(0.02, 0.085, 0.01), T(0.036, 0.1, 0.014)}, 0.006, 0.0025, 7);
  for (const V2& q : {V2{0.018, 0.008}, V2{-0.017, 0.006}, V2{0.002, -0.019}}) branch({T(q[0] * 0.3, 0.014, q[1] * 0.3), T(q[0], 0.002, q[1]), T(q[0] * 1.5, -0.006, q[1] * 1.5)}, 0.0055, 0.003, 6);
  constexpr V4 crown[] = {{0, 0.142, 0, 0.046}, {0.036, 0.118, 0.014, 0.034}, {-0.036, 0.122, 0.006, 0.034}, {0.004, 0.122, 0.036, 0.032}, {0.002, 0.12, -0.035, 0.034}, {0.012, 0.175, 0.006, 0.03}};
  for (int i = 0; i < 6; i++) {
    const Vec3 c = T(crown[i][0], crown[i][1], crown[i][2]);
    const double r = crown[i][3];
    lump(k, "crown", c, {r * u, r * 0.86 * u, r * u}, s, i, 1.3);
    for (int j = 0; j < 13; j++) {
      const double v = 0.95 - (j / 13.0) * 1.35, q = j * 2.4 + i, e = sqrt(max(0.0, 1 - v * v));
      const Vec3 d(cos(q) * e, v, sin(q) * e);
      k.lock(c + d * (r * 0.9 * u), Vec3(-d.z, -0.55, d.x) + d * 0.42, {.len = r * 0.62 * u, .wide = r * 0.27 * u, .thick = 0.3, .droop = 0.15, .skin = s, .points = 4, .sink = "leaf", .belly = 0.55});
    }
  }
  for (const V3& q : {V3{0.056, 0.105, 0.035}, V3{-0.05, 0.108, 0.034}, V3{0.02, 0.112, 0.066}, V3{-0.066, 0.122, -0.012}, V3{0.046, 0.14, 0.03}, V3{-0.016, 0.15, 0.043}, V3{0.03, 0.11, -0.058}}) {
    const Vec3 p = T(q[0], q[1], q[2]);
    k.bead("fruit", p, 0.0085 * u, s, {.rows = 6, .cols = 9});
    k.cord("wood", {p + Vec3(0, 0.007 * u, 0), p + Vec3(-q[0] * 0.1 * u, 0.016 * u, 0)}, 0.0013 * u, s, {.cols = 4});
  }
  // the pond, with a lily on it
  Vec3 c = P(0.052, 0.045, 0.003);
  const List<Vec3> pond = loop(k.n(20), [&](double a) { return P(0.052 + cos(a) * 0.034 * (1 + 0.1 * sin(2 * a)), 0.045 + sin(a) * 0.044, 0); });
  double high = -INF, low = INF;
  for (const Vec3& p : pond) high = max(high, p.y), low = min(low, p.y);
  const double level = high + 0.001 * u, foot = low - 0.004 * u;
  board(k, "water", backwards(mapped(pond, [&](const Vec3& p) { return Vec3(p.clone().setY(level)); })), level - foot, s);
  // (it is level and the hill is not: the stones are higher on the side where it falls away)
  for (int i = 0; i < int(pond.size()); i++) {
    const double m = max(1.0, round((level - pond[i].y) / (0.0105 * u)) + 1);
    for (int j = 0; j < m; j++) if ((i + j) % 2 == 0) lump(k, "stone", pond[i].clone().setY(level + (0.002 - 0.0105 * j) * u), {0.0125 * u, 0.0068 * u, 0.0085 * u}, s, i + j * 3, 0.8);
  }
  c.y = level + 0.0008 * u;
  k.bead("leaf", c + Vec3(-0.008 * u, 0, 0.008 * u), {0.0115 * u, 0.0014 * u, 0.0115 * u}, s, {.rows = 4, .cols = 12});
  flower(k, "petal", c + Vec3(0.008 * u, -0.001 * u, -0.006 * u), UP, 0.004 * u, 0.011 * u, s, 2);
  // the bed: three ridges with cabbages, and flowers behind them
  for (double z : {0.045, 0.078, 0.108}) { const double x0 = z > 0.1 ? 0.045 : 0.064; k.cord("soil", {P(-x0, z, 0), P(-x0 * 0.6, z, 0.003), P(-0.012, z, 0)}, Girth(0.006 * u, 0.0125 * u), s, {.cols = 8, .up = UP}); }
  for (const V3& e : {V3{-0.052, 0.045, 0.014}, V3{-0.026, 0.046, 0.0125}, V3{-0.044, 0.078, 0.0145}, V3{-0.018, 0.078, 0.012}, V3{-0.03, 0.108, 0.0125}}) {
    const double r = e[2];
    const Vec3 p = P(e[0], e[1], 0.008 + r * 0.45);
    k.bead("cabbage", p, r * 0.72 * u, s, {.rows = 6, .cols = 9});
    for (int i = 0; i < 8; i++) {
      const double q = i * 2.4;
      const Vec3 d(cos(q), 0.5 + 0.06 * i, sin(q));
      k.lock(p + d * (r * 0.3 * u) + Vec3(0, -r * 0.35 * u, 0), d, {.len = r * 1.25 * u, .wide = r * 0.6 * u, .thick = 0.22, .droop = -0.25, .skin = s, .points = 4, .sink = i % 3 ? "cabbage" : "leaf", .belly = 0.7});
    }
  }
  constexpr V2 flowers[] = {{0.062, -0.03}, {0.08, -0.05}, {0.05, -0.068}, {0.072, -0.085}, {0.044, -0.1}, {0.09, -0.012}, {0.012, 0.128}, {0.04, 0.12}};
  for (int i = 0; i < 8; i++) flower(k, i % 2 ? "petal" : "bloom", P(flowers[i][0], flowers[i][1], -0.002), {0.25 * sin(i * 2), 1, 0.25 * cos(i * 3)}, (0.026 + 0.006 * (i % 3)) * u, 0.0185 * u, s, i);
  for (int i = 0; i < 26; i++) {
    const double a = i * 2.4, e = 0.35 + 0.55 * mod(i * 0.618, 1), x = cos(a) * e * 0.12, z = sin(a) * e * 0.155;
    if ((x > 0.01 && hypot((x - 0.052) / 0.045, (z - 0.045) / 0.055) < 1) || (x < 0 && z > 0.02)) continue;
    const Vec3 p = P(x, z, -0.002);
    for (double g : {-0.4, 0.1, 0.5}) k.lock(p, {sin(a) * g, 1, cos(a) * g}, {.len = (0.017 + 0.006 * (i % 3)) * u, .wide = 0.0032 * u, .thick = 0.6, .droop = 0.2, .skin = s, .points = 3, .sink = "leaf"});
  }
}

void cottage(Kit& k) {
  const Bed bed(k, 1.36);
  const Form& F = bed.F;
  const Skin& s = bed.s;
  const double z0 = bed.z0, u = bed.u, w = 0.064 * u, d = 0.08 * u, H = 0.074 * u, y0 = bed.top + 0.006 * u, dn = bed.low(w * 1.12, d * 1.1) - 0.012 * u;
  const auto B = [&](std::string_view channel, double x, double y, double z, double sx, double sy, double sz) { box(k.sink(channel), xf({x, y, z0 + z}), {sx, sy, sz}, s); };
  const auto p3 = [&](double x, double y, double z) { return bed.p(x, y, z); };
  // a footing of field stones down to the shell, whatever its slope
  B("stone", 0, (y0 + dn) / 2, 0, w * 2.16, y0 - dn, d * 2.12);
  for (int i = 0; i < 24; i++) {
    const double e = (i / 24.0) * 4;
    const int c = int(floor(e));
    const double v = (e - c) * 2 - 1, xs[] = {v, 1, -v, -1}, zs[] = {1, -v, -1, v};
    Vec3 g = bed.at(xs[c] * w * 1.14, zs[c] * d * 1.12);
    g.y = max(g.y, y0 - 0.034 * u) + 0.002 * u;
    lump(k, "stone", g, {0.0145 * u, 0.0115 * u, 0.0145 * u}, s, i, 0.9);
  }
  B("plaster", 0, y0 + H / 2, 0, w * 2, H, d * 2);
  // the gables, then the timber: posts, rails and braces that stand out a little
  const double R = 0.066 * u, over = 0.02 * u;
  for (int g : {1, -1}) board(k, "plaster", {p3(-w * g, y0 + H, d * g), p3(w * g, y0 + H, d * g), p3(0, y0 + H + R, d * g)}, 0.004 * u, s);
  const double T = 0.0095 * u, o = 0.0024 * u;
  for (int x : {1, -1}) for (int z : {1, -1}) B("timber", x * (w - T / 2 + o), y0 + H / 2, z * (d - T / 2 + o), T, H, T);
  for (double y : {T * 0.4, H - T * 0.4}) { for (int x : {1, -1}) B("timber", x * (w - T / 2 + o), y0 + y, 0, T, T * 0.9, d * 2); for (int z : {1, -1}) B("timber", 0, y0 + y, z * (d - T / 2 + o), w * 2, T * 0.9, T); }
  for (int z : {1, -1}) { B("timber", 0, y0 + H + R * 0.42, z * (d - T / 2 + o), T * 0.8, R * 0.8, T); for (int x : {1, -1}) k.cord("timber", {p3(x * w * 0.92, y0 + H, z * (d + o * 0.4)), p3(0, y0 + H + R * 0.94, z * (d + o * 0.4))}, Girth(T * 0.4, T * 0.45), s, {.cols = 5}); }
  for (int x : {1, -1}) for (int z : {1, -1}) k.cord("timber", {p3(x * (w + o * 0.3), y0 + T * 0.6, z * d * 0.88), p3(x * (w + o * 0.3), y0 + H * 0.62, z * d * 0.5)}, Girth(T * 0.34, T * 0.4), s, {.cols = 5});
  // the roof: courses of shingles, each lying on the one below
  constexpr int rows = 5, nz = 7;
  const double slope = atan2(R, w), L = (w + over) / cos(slope), ridge = y0 + H + R + 0.004 * u;
  k.sides([&](int g) {
    const Vec3 dir(g * cos(slope), -sin(slope), 0), n(g * sin(slope), cos(slope), 0);
    const auto Q = [&](double v, double z, double up) { return Vec3(p3(0, ridge, z).addScaledVector(dir, v * L).addScaledVector(n, up)); };
    for (int i = 0; i < rows; i++) for (int j = 0; j < nz + (i % 2); j++) {
      const double zw = (2 * (d + over)) / nz, a = max(-(d + over), -(d + over) + (j - (i % 2) * 0.5) * zw), b = min(d + over, -(d + over) + (j + 1 - (i % 2) * 0.5) * zw), gap = zw * 0.045, v1 = (i + 1.0) / rows + 0.02 * sin(j * 5 + i * 3), v0 = max(0.0, double(i) / rows - 0.06), t = 0.0062 * u, c = zw * 0.2;
      const List<Vec3> pts{Q(v0, a + gap, t * 0.35), Q(v1 - c / L, a + gap, t * 1.45), Q(v1, a + gap + c, t * 1.6), Q(v1, b - gap - c, t * 1.6), Q(v1 - c / L, b - gap, t * 1.45), Q(v0, b - gap, t * 0.35)};
      board(k, (i * 3 + j) % 7 == 2 ? "ridge" : "shingle", g > 0 ? pts : backwards(pts), t, s);
    }
    for (int z : {1, -1}) k.cord("timber", {Q(0.02, z * (d + over * 0.96), -0.004 * u), Q(1, z * (d + over * 0.96), -0.004 * u)}, Girth(T * 0.3, T * 0.6), s, {.cols = 5, .up = n});
  });
  for (int i = 0; i < 7; i++) {
    const double z = lerp(-1, 1, (i + 0.5) / 7) * (d + over);
    const Mat4 m = (Mat4().makeTranslation(0, ridge + 0.001 * u, z0 + z) * Mat4().makeRotationX(PI / 2)).scale(Vec3(0.0125 * u, (2.12 * (d + over)) / 7, 0.0115 * u));
    lathe(k.sink("ridge"), {{0.0001, -0.5}, {0.86, -0.5}, {1, -0.4}, {1.08, 0.46}, {0.9, 0.5}, {0.0001, 0.5}}, m, s, {.cols = 10});
  }
  // the chimney, with a pot
  const double cx = -w * 0.5, cz = -d * 0.45, cy = ridge + 0.022 * u;
  B("brick", cx, cy - 0.034 * u, cz, 0.026 * u, 0.068 * u, 0.026 * u), B("stone", cx, cy + 0.001 * u, cz, 0.033 * u, 0.007 * u, 0.033 * u);
  for (int i = 0; i < 3; i++) B("stone", cx, cy - (0.01 + i * 0.011) * u, cz, 0.0268 * u, 0.0014 * u, 0.0268 * u);
  lathe(k.sink("brick"), {{0.55, 0}, {0.72, 0.1}, {0.62, 0.9}, {0.8, 1}, {0.62, 1.04}, {0.5, 0.8}}, Mat4().makeTranslation(cx, cy + 0.004 * u, z0 + cz).scale(Vec3(0.0135 * u, 0.018 * u, 0.0135 * u)), s, {.cols = 12});
  // the door in front, round above, with a step; a window beside it, one in the gable and two on each side
  const double front = d + o, dr = 0.0175 * u, dh = 0.054 * u, dx = -w * 0.32;
  const auto arch = [&](double x, double y, double r, double h, double z) {
    List<Vec3> pts{p3(x - r, y, z), p3(x + r, y, z)};
    for (int i = 0; i <= 10; i++) pts.push_back(p3(x + cos((i / 10.0) * PI) * r, y + h - r + sin((i / 10.0) * PI) * r, z));
    return pts;
  };
  board(k, "door", arch(dx, y0 + 0.003 * u, dr, dh, front + 0.002 * u), 0.004 * u, s);
  List<Vec3> jamb = arch(dx, y0 + 0.003 * u, dr * 1.12, dh * 1.03, front + 0.0026 * u);
  jamb.erase(jamb.begin());
  jamb.push_back(p3(dx - dr * 1.12, y0 + 0.003 * u, front + 0.0026 * u));
  k.cord("timber", jamb, 0.0032 * u, s, {.cols = 6});
  for (double x : {-0.36, 0.0, 0.36}) k.cord("timber", {p3(dx + x * dr, y0 + 0.005 * u, front + 0.0022 * u), p3(dx + x * dr, y0 + dh * (0.93 - 0.3 * x * x), front + 0.0022 * u)}, 0.0007 * u, s, {.cols = 4});
  k.bead("brass", p3(dx + dr * 0.62, y0 + dh * 0.46, front + 0.0045 * u), 0.003 * u, s, {.rows = 5, .cols = 8});
  B("stone", dx, y0 + 0.0005 * u, d * 1.1, dr * 2.7, 0.006 * u, 0.016 * u);
  const auto pane = [&](const Mat4& M, double r, double h) {
    const auto q = [&](double x, double y, double z) { return Vec3(Vec3(x * u, y * u, z * u).applyMatrix4(M)); };
    board(k, "window", {q(-r, -h, 0.0012), q(r, -h, 0.0012), q(r, h, 0.0012), q(-r, h, 0.0012)}, 0.002 * u, s);
    k.cord("timber", {q(-r, -h, 0.002), q(r, -h, 0.002), q(r, h, 0.002), q(-r, h, 0.002), q(-r, -h, 0.002)}, 0.0021 * u, s, {.cols = 5});
    k.cord("timber", {q(0, -h, 0.0022), q(0, h, 0.0022)}, 0.0012 * u, s, {.cols = 4});
    k.cord("timber", {q(-r, 0, 0.0022), q(r, 0, 0.0022)}, 0.0012 * u, s, {.cols = 4});
  };
  pane(xf({w * 0.45, y0 + H * 0.56, z0 + front}), 0.012, 0.0135);
  pane(xf({0, y0 + H + R * 0.36, z0 + front + 0.001 * u}), 0.0085, 0.0085);
  k.sides([&](int g) { for (double z : {0.5, -0.5}) pane(xf({g * (w + o * 0.6), y0 + H * 0.56, z0 + z * d}, {0, 90.0 * g, 0}), 0.012, 0.0135); });
  // a box of flowers under the front window
  B("timber", w * 0.45, y0 + H * 0.33, d + 0.007 * u, 0.034 * u, 0.0085 * u, 0.011 * u);
  for (int i = 0; i < 5; i++) {
    const Vec3 p = p3(w * 0.45 + (i - 2) * 0.0068 * u, y0 + H * 0.33 + (0.0085 + 0.003 * (i % 2)) * u, d + (0.007 + 0.003 * (i % 2)) * u);
    k.bead("leaf", p + Vec3(0, -0.003 * u, 0), 0.0052 * u, s, {.rows = 4, .cols = 6});
    k.bead("bloom", p + Vec3(0, 0.002 * u, 0.002 * u), 0.0038 * u, s, {.rows = 4, .cols = 6});
  }
  // the ladder: two ropes over the front of the shell with rungs between them
  const double from = d * 1.16, to = F.S.L * 0.985 - z0;
  const auto rail = [&](double x) { return smooth(filled(13, [&](int i) { const double z = lerp(from, to, i / 12.0); return i ? bed.at(x, z, 0.006 * u) : p3(x, y0 + 0.004 * u, z); }), 48); };
  const List<Vec3> a = rail(dx - dr * 0.95), b = rail(dx + dr * 0.95);
  for (const auto* r : {&a, &b}) sweep(k.sink("rope"), *r, 0.0028 * u, s, {.cols = 6, .caps = true});
  double run = 0;
  for (int i = 1; i <= 48; i++) {
    run += a[i].distanceTo(a[i - 1]);
    if (!(run > 0.021 * u)) continue;
    run = 0;
    const Vec3 x = (b[i] - a[i]) * 0.14;
    k.cord("timber", {a[i] - x, a[i].clone().lerp(b[i], 0.5), b[i] + x}, 0.0036 * u, s, {.cols = 6});
  }
  for (int g : {1, -1}) for (double z : {0.72, -0.72}) lash(k, "strap", "brass", p3(g * w * 1.1, y0 - 0.004 * u, z * d), z0 + z * d * 1.5, 0.016 * u, 0.003 * u);
}

void lantern(Kit& k) {
  const Bed bed(k, 1.3);
  const Skin& s = bed.s;
  const double z0 = bed.z0, u = bed.u, r = 0.062 * u, dn = bed.low(r * 1.3, r * 1.3) - 0.01 * u, y0 = bed.top + 0.004 * u;
  constexpr double SIXTH = TAU / 6;
  const auto M = [&](double y) { return Mat4(Mat4().makeTranslation(0, y, z0).scale(Vec3(u, u, u))); };
  // (six corners, and those of the roof turned up)
  const auto turn = [&](std::string_view channel, const List<V2>& profile, double up = 0) {
    lathe(k.sink(channel), profile, M(y0), s, {.cols = 36, .warp = [=](Vec3& p, double q) {
      const double e = hypot(p.x, p.z), a = mod(mod(q, SIXTH) + SIXTH, SIXTH), f = lerp(1, cos(PI / 6) / cos(a - PI / 6), 1);
      p.x *= f, p.z *= f;
      if (up) { const double c = abs(mod(mod(q / SIXTH, 1) + 1, 1) - 0.5) * 2; p.y += up * pow(c, 6) * smoothstep(0.045, 0.085, e); }
    }});
  };
  // two steps down to the shell, the post with a ring round it, the table, the box for the light, the roof
  turn("stone", {{0.088, (dn - y0) / u}, {0.088, 0.0}, {0.082, 0.006}, {0.001, 0.006}});
  turn("stone", {{0.066, 0.0}, {0.066, 0.016}, {0.058, 0.023}, {0.036, 0.026}, {0.001, 0.026}});
  lathe(k.sink("stone"), {{0.034, 0.024}, {0.029, 0.034}, {0.024, 0.046}, {0.025, 0.052}, {0.03, 0.055}, {0.03, 0.062}, {0.025, 0.065}, {0.024, 0.078}, {0.03, 0.088}}, M(y0), s, {.cols = 20});
  turn("stone", {{0.001, 0.086}, {0.03, 0.086}, {0.05, 0.096}, {0.058, 0.098}, {0.058, 0.108}, {0.052, 0.112}, {0.001, 0.112}});
  const double b0 = 0.112, bh = 0.042;
  turn("light", {{0.0335, b0}, {0.0335, b0 + bh}});
  const auto C = [&](double q, double R, double y) { return Vec3(cos(q) * R * u, y0 + y * u, z0 + sin(q) * R * u); };
  for (int i = 0; i < 6; i++) {
    const double a = (i / 6.0) * TAU, b = a + TAU / 6;
    k.cord("stone", {C(a, 0.04, b0 - 0.002), C(a, 0.04, b0 + bh + 0.002)}, 0.0062 * u, s, {.cols = 6});
    // (three lights are open, the others are filled with a stone that has a moon cut in it)
    for (double y : {0.004, bh - 0.004}) k.cord("stone", {C(a, 0.0385, b0 + y), C(b, 0.0385, b0 + y)}, 0.0042 * u, s, {.cols = 5});
    if (!(i % 2)) continue;
    const Vec3 p = C(a, 0.0365, b0), q = C(b, 0.0365, b0), n(cos((a + b) / 2), 0, sin((a + b) / 2)), tall(0, bh * u, 0);
    board(k, "dark", {q, p, p + tall, q + tall}, 0.002 * u, s);
    const Vec3 c = p.clone().lerp(q, 0.5).add(Vec3(0, bh * 0.5 * u, 0)), x = (q - p).normalize();
    const double R = 0.0105 * u;
    board(k, "light", loop(18, [&](double w) { return c + x * (-cos(w) * R) + Vec3(0, sin(w) * R, 0) + n * (0.0012 * u); }), 0.001 * u, s);
  }
  turn("stone", {{0.03, 0.153}, {0.07, 0.15}, {0.092, 0.152}, {0.096, 0.158}, {0.09, 0.164}, {0.062, 0.176}, {0.036, 0.194}, {0.02, 0.206}, {0.001, 0.208}}, 0.014);
  lathe(k.sink("stone"), {{0.016, 0.2}, {0.019, 0.208}, {0.012, 0.213}, {0.017, 0.222}, {0.019, 0.231}, {0.013, 0.242}, {0.004, 0.25}, {0.001, 0.252}}, M(y0), s, {.cols = 16});
  // moss where the rain stays, hanging over the edge of the roof on the side away from the sun
  for (int i = 0; i < 15; i++) {
    const double q = 0.6 + i * 0.27, e = 0.5 + 0.5 * sin(i * 5.1), R = 0.078 - 0.03 * e, y = 0.163 + 0.018 * e;
    lump(k, "moss", C(q, R, y + 0.001), {(0.0135 + 0.004 * e) * u, 0.0058 * u, 0.0135 * u}, s, i, 0.8);
    if (i % 2) for (int j = 0; j < 3; j++) k.lock(C(q + j * 0.06, 0.083, 0.161), {cos(q) * 0.5, -1, sin(q) * 0.5}, {.len = (0.017 + 0.009 * mod(i * 0.37 + j * 0.3, 1)) * u, .wide = 0.0034 * u, .thick = 0.7, .skin = s, .points = 3, .sink = "moss"});
  }
  for (int i = 0; i < 22; i++) {
    const double q = i * 2.4, e = mod(i * 0.618, 1), R = lerp(0.07, 0.112, e) * u;
    lump(k, "moss", bed.at(cos(q) * R, sin(q) * R, 0.001 * u), {(0.015 + 0.006 * e) * u, 0.0085 * u, 0.016 * u}, s, i, 0.9);
  }
  for (int i = 0; i < 7; i++) {
    const double q = 0.9 + i * 0.9;
    const Vec3 p = bed.at(cos(q) * 0.094 * u, sin(q) * 0.094 * u, 0.004 * u);
    for (int j = 0; j < 5; j++) { const double w = q + (j - 2) * 0.55; k.lock(p, {cos(w) * 0.8, 1, sin(w) * 0.8}, {.len = (0.036 - 0.004 * abs(j - 2)) * u, .wide = 0.0055 * u, .thick = 0.25, .droop = 0.45, .skin = s, .points = 5, .sink = "fern", .belly = 0.45}); }
  }
  for (const V3& e : {V3{0.35, 0.1, 0.022}, V3{0.62, 0.108, 0.015}, V3{3.6, 0.1, 0.018}}) {
    const auto [q, R, h] = e;
    const Vec3 p = bed.at(cos(q) * R * u, sin(q) * R * u), c = p + Vec3(0, h * u, 0);
    k.cord("stalk", {p, c}, 0.0036 * u, s, {.cols = 7});
    lathe(k.sink("cap"), {{0.001, 0.1}, {0.5, 0.02}, {1, -0.12}, {1.02, 0.02}, {0.8, 0.45}, {0.4, 0.7}, {0.001, 0.76}}, Mat4().makeTranslation(c.x, c.y, c.z).scale(Vec3(h * 0.62 * u, h * 0.62 * u, h * 0.62 * u)), s, {.cols = 14});
    for (int j = 0; j < 5; j++) k.bead("stalk", c + Vec3(cos(j * 1.3) * h * 0.4 * u, h * 0.37 * u, sin(j * 1.3) * h * 0.4 * u), h * 0.075 * u, s, {.rows = 4, .cols = 6});
  }
}

void parcels(Kit& k) {
  const Bed bed(k, 1.25);
  const Skin& s = bed.s;
  const double z0 = bed.z0, u = bed.u, w = 0.082 * u, d = 0.098 * u, h = 0.092 * u, y0 = bed.top + 0.012 * u, dn = bed.low(w * 0.95, d * 0.95) - 0.008 * u;
  const auto p3 = [&](double x, double y, double z) { return bed.p(x, y, z); };
  const auto squared = [](Vec3& p, double q) { const double f = pow(pow(abs(cos(q)), 6) + pow(abs(sin(q)), 6), -1.0 / 6); p.x *= f, p.z *= f; };
  lathe(k.sink("cushion"), {{0.94, dn - y0}, {0.98, (dn - y0) * 0.5}, {1.03, -0.008 * u}, {1.0, 0.002 * u}, {0.9, 0.004 * u}}, Mat4().makeTranslation(0, y0, z0).scale(Vec3(w, 1, d)), s, {.cols = 40, .warp = squared});
  sweep(k.sink("twine"), loop(40, [&](double q) { Vec3 p(cos(q), 0, sin(q)); squared(p, q); return p3(p.x * w * 1.03, y0 - 0.006 * u, p.z * d * 1.03); }), 0.0028 * u, s, {.closed = true, .cols = 5});
  /** A box that stands on the origin of `m`, and places on it: half its width, all its height and half its length are 1. */
  struct Pack {
    Mat4 m;
    double W, H, D;
    Vec3 operator()(double x, double y, double z) const { return Vec3(x * W, y * H, z * D).applyMatrix4(m); }
    Vec3 operator()(const V3& p) const { return (*this)(p[0], p[1], p[2]); }
  };
  const auto pack = [&](std::string_view channel, const Mat4& m, double W, double H, double D) { box(k.sink(channel), m * Mat4().makeTranslation(0, H / 2, 0), {W * 2, H, D * 2}, s); return Pack{m, W, H, D}; };
  const Pack A = pack("box", xf({0, y0, z0}), w, h, d);
  const double t = 0.0016 * u;
  // the flaps meet under a strip of tape, that hangs down a little at both ends
  const auto tape = [&](const List<V3>& at, const Vec3& off) { board(k, "tape", mapped(at, [&](const V3& p) { return A(p) + off; }), t, s); };
  const double W = 0.2;
  tape({{-W, 1, 1}, {W, 1, 1}, {W, 1, -1}, {-W, 1, -1}}, {0, t, 0});
  tape({{-W, 0.72, 1}, {W, 0.72, 1}, {W, 1.012, 1}, {-W, 1.012, 1}}, {0, 0, t});
  tape({{W, 0.72, -1}, {-W, 0.72, -1}, {-W, 1.012, -1}, {W, 1.012, -1}}, {0, 0, -t});
  for (int g : {1, -1}) k.cord("ink", {A(0.2 * g, 1.004, 1), A(0.2 * g, 1.004, -1)}, 0.0006 * u, s, {.cols = 4});
  // on its side an address, and which way is up
  k.sides([&](int g) {
    const auto S = [&](double z, double y, double o = 1) { return A(g, y, -g * z) + Vec3(g * t * o, 0, 0); };
    board(k, "label", {S(-0.86, 0.34), S(-0.3, 0.34), S(-0.3, 0.82), S(-0.86, 0.82)}, t, s);
    for (const V3& e : {V3{0.7, -0.8, -0.4}, V3{0.6, -0.8, -0.46}, V3{0.5, -0.8, -0.38}}) { const auto [y, a, b] = e; k.cord("ink", {S(a, y, 1.2), S((a + b) / 2, y + 0.012, 1.2), S(b, y, 1.2)}, 0.0014 * u, s, {.cols = 4}); }
    for (double z : {0.5, 0.74}) { k.cord("ink", {S(z, 0.3, 0.4), S(z, 0.62, 0.4)}, 0.0021 * u, s, {.cols = 5}); board(k, "ink", {S(z - 0.095, 0.6, 1), S(z + 0.095, 0.6, 1), S(z, 0.78, 1)}, t, s); }
    k.cord("ink", {S(0.38, 0.24, 0.4), S(0.86, 0.24, 0.4)}, 0.0018 * u, s, {.cols = 5});
  });
  // a smaller one on top, not quite straight, tied with string
  const Pack C = pack("small", xf({0.006 * u, y0 + h + 0.0045 * u, z0 - 0.012 * u}, {0, 17, 0}), 0.05 * u, 0.052 * u, 0.058 * u);
  const double e = 0.0024 * u;
  const auto string = [&](const List<V3>& pts) { for (size_t i = 0; i < pts.size(); i++) k.cord("twine", {C(pts[i]), C(pts[(i + 1) % pts.size()])}, e, s, {.cols = 6}); };
  string({{0, 0.01, 1.03}, {0, 1.02, 1.03}, {0, 1.02, -1.03}, {0, 0.01, -1.03}});
  string({{1.03, 0.01, 0}, {1.03, 1.02, 0}, {-1.03, 1.02, 0}, {-1.03, 0.01, 0}});
  const Vec3 knot = C(0, 1.05, 0);
  k.bead("twine", knot, 0.0062 * u, s, {.rows = 5, .cols = 8});
  for (int g : {1, -1}) {
    k.cord("twine", mapped(List<V3>{{0, 0, 0}, {0.018, 0.013, 0.006}, {0.031, 0.009, 0.0}, {0.02, 0.002, -0.007}, {0, 0, 0}}, [&](const V3& p) { return knot + Vec3(g * p[0] * u, p[1] * u, p[2] * u * g + 0.003 * u * g); }), e, s, {.cols = 5});
    k.cord("twine", {knot, knot + Vec3(g * 0.008 * u, 0.001 * u, 0.017 * u), knot + Vec3(g * 0.014 * u, -0.003 * u, 0.029 * u)}, e, s, {.cols = 5});
  }
  // two straps over the lower box, each with its ratchet, and hooks under the rim
  for (double z : {0.62, -0.62}) {
    const double W = w + 0.0025 * u, T = 0.0026 * u, zz = z * d, sw = 0.017 * u;
    for (int g : {1, -1}) {
      board(k, "strap", backwards(mapped(g > 0 ? List<V2>{{-1, 0}, {-1, 1}, {1, 1}, {1, 0}} : List<V2>{{-1, 1}, {-1, 0}, {1, 0}, {1, 1}}, [&](const V2& q) { return p3(g * (W + T * 0.5), y0 + (q[1] ? h + T : -0.004 * u), zz + (q[0] * sw) / 2); })), T, s);
      lash(k, "strap", "hook", p3(g * W, y0 - 0.003 * u, zz), z0 + zz * 1.45, sw, T * 0.75);
    }
    board(k, "strap", mapped(List<V2>{{-1, 1}, {1, 1}, {1, -1}, {-1, -1}}, [&](const V2& q) { return p3(q[0] * (W + T * 0.5), y0 + h + T, zz + (q[1] * sw) / 2); }), T, s);
    box(k.sink("hook"), xf({W + T, y0 + h * 0.86, z0 + zz}), {0.007 * u, 0.02 * u, sw * 1.35}, s);
    k.cord("hook", {p3(W + T + 0.005 * u, y0 + h * 0.94, zz + -1 * sw * 0.75), p3(W + T + 0.005 * u, y0 + h * 0.94, zz + 1 * sw * 0.75)}, 0.0036 * u, s, {.cols = 7});
  }
}

void warmers(Kit& k) {
  const Traits& t = k.traits;
  const Form& F = formOf(t);
  const bool pillar = t.options["feet"] == "pillar";
  for (int g : {1, -1}) for (bool fore : {true, false}) {
    const LimbJoints& l = fore ? F.fore : F.hind;
    Vec3 a = v3(l.elbow), b = v3(l.wrist), d = b - a;
    const double len = d.length();
    if (pillar) a.set(b.x, l.elbow[1] + 0.004, b.z), b.y = 0.032, d = b - a;
    a.x *= g, b.x *= g, d.x *= g;
    const double L = pillar ? d.length() : len, from = pillar ? 0.12 : 0.28, to = pillar ? 1 : fore ? 1.02 : 0.94, c = lerp(from, to, 0.4), e = lerp(from, to, 0.68);
    const auto u = [&](const Vec3& p) { return (p - a).dot(d) / d.lengthSq(); };
    const auto mine = [&](const Vec3& p, std::string_view part) { return (part == (fore ? "arm" : "leg") || part == "foot" || part == "flipper") && p.x * g > 0 && (p.z > 0) == fore && p.distanceTo(a.clone().lerp(b, clamp(u(p), 0, 1))) < 0.085 * (pillar ? t.body["feet"] * 0.5 + 0.5 : 1); };
    List<List<Seam>> ends;
    const auto band = [&](std::string_view channel, double x, double y) {
      for (auto& q : k.shell(channel, 0.0062, [&](const Vec3& p, std::string_view part) { return mine(p, part) ? min(u(p) - x, y - u(p)) * L : -1.0; }, {.even = 1})) ends.push_back(std::move(q));
    };
    band("wool", from, c), band("stripe", c, e), band("wool", e, to);
    for (const auto& q : ends) {
      double at = 0;
      for (const Seam& i : q) at += u(i.p);
      at /= q.size();
      if (abs(at - from) < 0.12 || abs(at - to) < 0.12) k.hem("hem", q, {0.0065, 0.0085}); else k.hem("wool", q, 0.0022);
    }
  }
}

void slowVehicle(Kit& k) {
  const Bed bed(k);
  const Form& F = bed.F;
  const Shell& S = F.S;
  const Skin& s = bed.s;
  const double u = bed.u, R = 0.085 * u;
  const Vec3 hang = k.flesh.hit({0, F.rim + 0.5 * S.dome, -0.3 * S.L}, {0, 0.12, -1}, 2, true).value_or(Vec3(0, F.rim + 0.5 * S.dome, -0.8 * S.L)), rim = k.flesh.hit({0, F.rim, -0.3 * S.L}, {0, 0, -1}, 2, true).value_or(Vec3(0, F.rim, -S.L));
  // (it stands on the rim behind and leans on the shell)
  const Vec3 y = Vec3(0, 1, clamp((hang.z - rim.z) / max(0.01, hang.y - rim.y + 0.06 * u), 0, 0.7)).normalize(), z(0, y.z, -y.y), x = Vec3().crossVectors(y, z), o = rim + z * (0.013 * u) + y * (0.012 * u);
  const auto P = [&](double a, double b, double c = 0) { return o + x * (a * R) + y * (b * R) + z * (c * u); };
  const auto tri = [&](double r, double c, double cut) {
    const List<V2> V = mapped(List<V2>{{-1, 0}, {1, 0}, {0, 1.732}}, [&](const V2& q) { return V2{q[0] * r, 0.577 + (q[1] - 0.577) * r}; });
    List<Vec3> out;
    for (int i = 0; i < 3; i++) for (int j : {2, 1}) { const V2 &a = V[i], &q = V[(i + j) % 3]; out.push_back(P(lerp(a[0], q[0], cut), lerp(a[1], q[1], cut), c)); }
    return out;
  };
  board(k, "edge", tri(1, 0.003, 0.13), 0.006 * u, s);
  board(k, "field", tri(0.6, 0.0045, 0.03), 0.004 * u, s);
  sweep(k.sink("steel"), tri(1.02, 0, 0.13), 0.0032 * u, s, {.closed = true, .cols = 6});
  for (const V2& q : {V2{-0.78, 0.13}, V2{0.78, 0.13}, V2{0, 1.5}}) k.bead("steel", P(q[0], q[1], 0.0035), {0.0045 * u, 0.0045 * u, 0.003 * u}, s, {.rows = 4, .cols = 8});
  // two chains from its corners up to hooks behind a plate
  k.sides([&](int g) {
    const Vec3 a = P(g * 0.16, 1.62, 0);
    const auto hook = k.flesh.hit({0, F.rim, 0}, {g * 0.34, (S.dome / S.L) * 1.25, -0.72}, 2, true);
    if (!hook) return;
    const Vec3 e = *hook, n = k.flesh.normal(e, {}, true);
    const Curve c = curve({a, a.clone().lerp(e, 0.5).addScaledVector(n, 0.012 * u), e + n * (0.005 * u)});
    const double len = a.distanceTo(e);
    const int m = int(max(3.0, round(len / (0.011 * u))));
    for (int i = 0; i < m; i++) {
      const double f = (i + 0.5) / m, l = (len / m) * 0.72;
      const Vec3 p = c(f), d = (c(min(1.0, f + 0.05)) - c(max(0.0, f - 0.05))).normalize(), h = Vec3(i % 2, 0.3, 1 - (i % 2)).cross(d).normalize();
      sweep(k.sink("steel"), loop(8, [&](double q) { return p + d * (cos(q) * l) + h * (sin(q) * l * 0.55); }), 0.0016 * u, s, {.closed = true, .cols = 4});
    }
    k.bead("steel", e + n * (0.003 * u), 0.007 * u, s, {.rows = 5, .cols = 8});
  });
  // the lamp under it, in a cage
  const Vec3 L = P(0, -0.02, 0.012);
  k.bead("dark", L + z * (-0.004 * u), {0.0165 * u, 0.0165 * u, 0.008 * u}, s, {.rows = 6, .cols = 12});
  k.bead("lamp", L, {0.0125 * u, 0.0125 * u, 0.012 * u}, s, {.rows = 7, .cols = 12});
  for (double q : {0.0, PI / 2}) { const Vec3 way = x * cos(q) + y * sin(q); k.cord("dark", mapped(List<double>{-1, -0.6, 0, 0.6, 1}, [&](double f) { return L + way * (sin(f * 1.5) * 0.0155 * u) + z * (cos(f * 1.5) * 0.0145 * u); }), 0.0017 * u, s, {.cols = 5}); }
}

/** A look that is not drawn round: for what is small and many. */
ChannelLook unlined(ChannelLook look) { look.ink = false; return look; }
List<WearDef> wardrobe() {
  return {
    {.id = "turtle-straw", .label = "Straw hat", .about = "Plaited rye straw with a poppy in the ribbon. The bite in the brim was taken by its owner.", .slot = "head",
     .channels = {{"straw", straw("#dcb662")}, {"plait", straw("#bd9345")}, {"ribbon", cloth_("#a5322c")}, {"petal", cloth_("#d8452f")}, {"eye", felt("#2a211c")}, {"leaf", felt("#5f8a42")}}, .build = strawHat},
    {.id = "turtle-goggles", .label = "Racing goggles", .about = "For the wind. There has been no wind yet, but one must be ready.", .slot = "face",
     .channels = {{"frame", metal("#c9ccd2")}, {"cup", leather("#5b3522")}, {"lens", {"glass", "#f2b13c", 0.4}}, {"strap", rubber("#2b2a2f")}, {"stripe", rubber("#d8452e")}}, .build = goggles},
    {.id = "turtle-spectacles", .label = "Reading spectacles", .about = "Half an inch of glass in gold wire, far down on the nose. The newspaper is from last year, but so is the news.", .slot = "face",
     .channels = {{"gold", metal("#d3a43c")}, {"glass", {"glass", "#cfe6ea", 0.22}}, {"bead", {"plastic", "#8a3b45"}}}, .build = spectacles},
    {.id = "turtle-bowtie", .label = "Bow tie", .about = "A starched collar and a spotted bow. When he draws in his head he looks like a parcel for somebody.", .slot = "neck",
     .channels = {{"collar", cloth_("#f6f1e6")}, {"silk", cloth_("#2f5d8c")}, {"dot", cloth_("#f0d9a0")}}, .build = bowtie},
    {.id = "turtle-racer", .label = "Racing number", .about = "Number seven, a chequered hem and two stripes that are good for at least a tenth of a mile an hour.", .slot = "body",
     .channels = {{"cloth", cloth_("#d23b2c")}, {"stripe", cloth_("#f5f0e2")}, {"plate", cloth_("#f5f0e2")}, {"ink", cloth_("#22222a")}, {"check", {"check", "#26262c"}}, {"strap", leather("#3a3a42")}, {"hook", metal("#c9ccd2")}}, .build = racer},
    {.id = "turtle-cosy", .label = "Knitted cosy", .about = "Crocheted round and round from what was left in the basket. It goes over teapots as well.", .slot = "body",
     .channels = {{"middle", knit("#e7b33f")}, {"rose", knit("#c94f4a")}, {"cream", knit("#f1e6cc")}, {"sea", knit("#3f7f8a")}, {"pompon", unlined(knit("#e7b33f"))}}, .build = cosy},
    {.id = "turtle-garden", .label = "Garden", .about = "An apple tree, a pond, three cabbages and a bed of flowers. Watered whenever it rains, moved into the sun by itself.", .slot = "back",
     .channels = {{"grass", felt("#6f9c4b")}, {"stone", {"plastic", "#a9a398"}}, {"soil", felt("#5a3d2a")}, {"wood", leather("#7a5534")}, {"leaf", unlined(felt("#4b7f3d"))}, {"crown", felt("#5d9446")}, {"fruit", {"plastic", "#d23f33"}}, {"petal", unlined(cloth_("#f2e9f0"))}, {"bloom", unlined(cloth_("#e2744f"))}, {"eye", unlined(felt("#e9b63a"))}, {"water", {"glass", "#4f9fb4", 0.85}}, {"cabbage", unlined(felt("#a9c777"))}}, .build = garden},
    {.id = "turtle-house", .label = "Cottage", .about = "Timber and plaster, a round door and a ladder down the front. He has a house already; this one is let.", .slot = "back",
     .channels = {{"plaster", cloth_("#f0e3c6")}, {"timber", leather("#5e3d28")}, {"shingle", felt("#b4523a")}, {"ridge", felt("#8a3b2b")}, {"stone", {"plastic", "#a39c90"}}, {"brick", {"plastic", "#a85a44"}}, {"door", leather("#3f7a6b")}, {"window", {"glow", "#ffd978"}}, {"brass", metal("#d3a43c")}, {"rope", straw("#cdb077")}, {"bloom", cloth_("#e2744f")}, {"leaf", felt("#5f8a42")}, {"strap", leather("#6d4a30")}}, .build = cottage},
    {.id = "turtle-lantern", .label = "Mossy stone lantern", .about = "It stood in the garden, and so did he, for so long that nobody can say any more who was put on whom. Lit at dusk.", .slot = "back",
     .channels = {{"stone", {"plastic", "#9c9a90"}}, {"dark", {"plastic", "#77766e"}}, {"light", {"glow", "#ffc861"}}, {"moss", felt("#6d8f43")}, {"fern", felt("#54803f")}, {"cap", {"plastic", "#c9583f"}}, {"stalk", {"plastic", "#efe3c8"}}}, .build = lantern},
    {.id = "turtle-parcels", .label = "Delivery", .about = "Two boxes on a cushion, strapped down over the edge of the shell. It will be there on the day it is there.", .slot = "back",
     .channels = {{"box", felt("#c59660")}, {"tape", cloth_("#e6cf9b")}, {"label", cloth_("#f8f4ea")}, {"ink", cloth_("#33302e")}, {"small", felt("#a9c1c9")}, {"twine", straw("#d8bd85")}, {"cushion", cloth_("#4a6a5c")}, {"strap", cloth_("#d9662f")}, {"hook", metal("#c9ccd2")}}, .build = parcels},
    {.id = "turtle-warmers", .label = "Leg warmers", .about = "Four of them, striped, knitted to one pattern on four different evenings.", .slot = "feet",
     .channels = {{"wool", knit("#d9663f")}, {"stripe", knit("#f3e7cd")}, {"hem", knit("#a8432b")}}, .build = warmers},
    {.id = "turtle-slow", .label = "Slow vehicle", .about = "A reflecting triangle on two chains and a red lamp. The other traffic has asked for it.", .slot = "tail",
     .channels = {{"edge", {"plastic", "#d3352b"}}, {"field", {"plastic", "#f28a2e"}}, {"steel", metal("#c9ccd2")}, {"lamp", {"glow", "#ff4a35"}}, {"dark", rubber("#2b2a2f")}}, .build = slowVehicle},
  };
}

// ---- the animal -------------------------------------------------------------------------------------------------------------------------------------
/** (All in the length of the leg, which is short: a sea turtle's is as good as none, and its step is many of them. Nothing bobs or nods: see `gait`.) */
Named<Gait> gaits() {
  return {
    {"walk", {.time = 8.5, .stride = 1.9, .down = 0.7, .beats = STEPS(), .lift = {0.24, 0.18}, .ahead = {-0.42, 0.02}, .flex = {0, 0}, .curl = 0, .tip = 14, .sway = 0, .roll = 0, .bend = 0}},
    {"gallop", {.time = 3.7, .stride = 2.4, .down = 0.55, .beats = STEPS(), .lift = {0.34, 0.28}, .ahead = {-0.42, 0.02}, .flex = {0, 0}, .curl = 0, .tip = 22, .carry = 0, .sway = 0, .roll = 0, .bend = 0}},
    {"stalk", {.time = 13, .stride = 1.4, .down = 0.78, .beats = STEPS(), .lift = {0.17, 0.13}, .ahead = {-0.3, 0}, .flex = {0, 0}, .curl = 0, .tip = 8, .carry = 0, .sway = 0, .roll = 0, .bend = 0}},
  };
}
/** On webbed feet, which are held out wide and close to the ground. */
Named<Gait> paddled() { return {{"walk", {.stride = 2.7, .ahead = {-0.55, 0.1}}}, {"gallop", {.stride = 3.4, .ahead = {-0.55, 0.1}}}, {"stalk", {.stride = 2, .ahead = {-0.4, 0}}}}; }
/** Up the beach on both arms at once; and the little ones, hand after hand. */
Named<Gait> ashore() { return {{"walk", {.time = 13, .stride = 9, .down = 0.5, .out = -0.6}}, {"gallop", {.time = 7.5, .stride = 11, .down = 0.44, .out = -0.6}}, {"stalk", {.time = 19, .stride = 6, .down = 0.56, .out = -0.6}}}; }
Named<Gait> scurry() {
  const Named<double> one{{"FL", 0}, {"HR", 0.04}, {"FR", 0.5}, {"HL", 0.54}};
  return {{"walk", {.time = 9, .stride = 8, .down = 0.55, .beats = one, .lift = {2, 0.6}, .out = -0.6}}, {"gallop", {.time = 5, .stride = 11, .down = 0.48, .beats = one, .lift = {2.6, 0.8}, .out = -0.6}}, {"stalk", {.time = 16, .stride = 5, .beats = one, .lift = {1.6, 0.5}, .out = -0.6}}};
}

SpeciesDef turtle() {
  const OwnClips made = clips();
  return {
    .id = "turtle",
    .label = "Turtle",
    .about = "Carries its house, is in no hurry, and has seen all of this before.",
    .group = "water",
    .plan = "quadruped",
    .scale = 0.32,
    .sliders = {
      {"dome", {"Height of the shell", 0.6, 1.5}},
      {"shell", {"Breadth of the shell", 0.82, 1.25}},
      {"pyramid", {"Knobbed plates", 0, 1.4, 0.15}},
      {"flare", {"Flared rim", 0, 1.6, 0.5}},
      {"spikes", {"Keels and spikes", 0, 1.4, 0}},
      {"neck", {"Neck", 0.7, 2}},
      {"thick", {"Thickness of the neck", 0.6, 1.5}},
      {"folds", {"Wrinkles", 0, 2}},
      {"head", {"Head", 0.75, 1.6}},
      {"skull", {"Breadth of the head", 0.78, 1.5}},
      {"snout", {"Snout", 0.4, 2}},
      {"beak", {"Beak", 0, 1.8, 0.6}},
      {"eyes", {"Eyes", 0.7, 1.5}},
      {"legs", {"Legs", 0.8, 1.5}},
      {"feet", {"Feet and flippers", 0.75, 1.45}},
      {"tail", {"Tail", 0.4, 3}},
    },
    .options = {
      {"shell", {"Shell", {"dome", "box", "saddle", "flat", "keeled", "heart", "leather", "soft"}}},
      {"feet", {"Limbs", {"pillar", "webbed", "flipper"}}},
      {"skin", {"Skin", {"scaly", "mosaic", "striped", "spotted", "speckled", "smooth"}}},
    },
    .patterns = {"rings", "star", "marbled", "map", "sun", "mud", "plain", "leather", "dots"},
    .colors = {{"shell", "#b98a45"}, {"areola", "#e2bd6c"}, {"streak", "#e8c65c"}, {"flash", "#d2543a"}, {"seam", "#3b2a1c"}, {"rim", "#a87a3e"}, {"belly", "#e3cd92"}, {"mark", "#6b5232"}, {"skin", "#9a8455"}, {"scale", "#6e5c3a"}, {"throat", "#cdb988"}, {"stripe", "#e6d056"}, {"beak", "#4d3d2a"}, {"claw", "#5f5039"}, {"mouth", "#6b3431"}, {"eyes", "#4a2c18"}},
    .breeds = {
      {"tortoise", {.label = "Garden tortoise", .about = "Eighty years old, fond of dandelions and faster than you think.", .body = {{"snout", 0.7}, {"beak", 0.7}, {"skull", 1.05}}, .pattern = "rings"}},
      {"giant", {.label = "Giant tortoise", .about = "A saddle-backed old lady with a neck like a periscope. She has met everybody.", .size = 4.2, .body = {{"neck", 1.75}, {"legs", 1.32}, {"head", 0.84}, {"dome", 1.02}, {"pyramid", 0.42}, {"folds", 1.7}, {"snout", 0.75}, {"eyes", 0.9}, {"thick", 0.95}, {"flare", 0.9}}, .options = {{"shell", "saddle"}}, .pattern = "plain", .colors = {{"shell", "#5b5148"}, {"areola", "#80725f"}, {"rim", "#51483f"}, {"seam", "#2a2420"}, {"belly", "#8d7f66"}, {"mark", "#5d5344"}, {"skin", "#7d7160"}, {"scale", "#5d5448"}, {"throat", "#9d8f78"}, {"beak", "#3f372e"}, {"claw", "#3e362d"}, {"eyes", "#2a1d14"}}}},
      {"star", {.label = "Star tortoise", .about = "Every plate a pyramid with a sun on it.", .size = 0.85, .body = {{"pyramid", 1.1}, {"dome", 1.08}, {"shell", 0.95}, {"flare", 0.3}, {"head", 0.98}, {"snout", 0.75}}, .options = {{"shell", "dome"}}, .pattern = "star", .colors = {{"shell", "#2c211b"}, {"areola", "#e9bf4e"}, {"streak", "#e9bf4e"}, {"rim", "#2c211b"}, {"seam", "#160f0c"}, {"belly", "#e0b95a"}, {"mark", "#33261d"}, {"skin", "#c9a457"}, {"scale", "#7b6035"}, {"throat", "#e0c886"}, {"beak", "#a58a55"}, {"claw", "#6e5c40"}, {"eyes", "#201510"}}}},
      {"box", {.label = "Box turtle", .about = "Shuts both its doors behind it and waits until you have gone.", .size = 0.62, .body = {{"dome", 1.05}, {"flare", 0.75}, {"pyramid", 0.05}, {"beak", 1}, {"snout", 0.7}, {"eyes", 1.08}, {"legs", 0.92}}, .options = {{"shell", "box"}, {"skin", "spotted"}}, .pattern = "marbled", .colors = {{"shell", "#4a2f1f"}, {"areola", "#e59a35"}, {"streak", "#ee9d2f"}, {"flash", "#ec7a2a"}, {"rim", "#4a2f1f"}, {"seam", "#1f130d"}, {"belly", "#a97b45"}, {"mark", "#3c281b"}, {"skin", "#5b402c"}, {"scale", "#3d2a1e"}, {"throat", "#cf8a3f"}, {"beak", "#c79a5a"}, {"claw", "#3b2a1d"}, {"eyes", "#c03a22"}}}},
      {"terrapin", {.label = "Painted terrapin", .about = "Yellow stripes, red trimmings, and always first into the pond.", .size = 0.72, .body = {{"snout", 1.1}, {"beak", 0.25}, {"flare", 0.7}, {"neck", 1.1}, {"pyramid", 0}, {"head", 0.98}, {"skull", 0.92}}, .options = {{"shell", "flat"}, {"feet", "webbed"}, {"skin", "striped"}}, .pattern = "map", .colors = {{"shell", "#3a4a34"}, {"areola", "#7f8a4e"}, {"streak", "#8d9a55"}, {"flash", "#d8482f"}, {"rim", "#2f3d2c"}, {"seam", "#1b2219"}, {"belly", "#ecc659"}, {"mark", "#4a5a35"}, {"skin", "#2f3d2f"}, {"scale", "#26302a"}, {"throat", "#a9a855"}, {"stripe", "#ecd25a"}, {"beak", "#c8b271"}, {"claw", "#2b2b24"}, {"eyes", "#b7c65a"}}, .clips = brisk(made, 2.2), .gaits = paddled()}},
      {"snapper", {.label = "Snapping turtle", .about = "All neck and hook. The log you were about to step on.", .size = 1.5, .body = {{"head", 1.42}, {"skull", 1.28}, {"snout", 1.35}, {"beak", 1.5}, {"spikes", 1}, {"neck", 1.35}, {"thick", 1.28}, {"tail", 2.8}, {"feet", 1.25}, {"legs", 1.15}, {"eyes", 0.8}, {"folds", 1.8}, {"flare", 0.4}, {"pyramid", 0.2}}, .options = {{"shell", "keeled"}, {"feet", "webbed"}}, .pattern = "mud", .colors = {{"shell", "#5a4a35"}, {"areola", "#7a6645"}, {"streak", "#5f6b38"}, {"rim", "#4d402e"}, {"seam", "#241d15"}, {"belly", "#b9a375"}, {"mark", "#8c7a54"}, {"skin", "#766648"}, {"scale", "#51462f"}, {"throat", "#a8976e"}, {"beak", "#3c3224"}, {"claw", "#2b251c"}, {"eyes", "#c79a3a"}}, .clips = brisk(made, 2.2), .gaits = paddled()}},
      {"softshell", {.label = "Softshell", .about = "A pancake with a snorkel. Lies under the sand and breathes from a long way off.", .size = 1.15, .body = {{"neck", 1.5}, {"head", 0.92}, {"skull", 0.84}, {"snout", 1.3}, {"beak", 0}, {"feet", 1.4}, {"thick", 0.95}, {"tail", 0.6}, {"flare", 0}, {"folds", 0.7}, {"legs", 0.9}}, .options = {{"shell", "soft"}, {"feet", "webbed"}, {"skin", "smooth"}}, .pattern = "dots", .colors = {{"shell", "#8b8a5b"}, {"streak", "#3f4229"}, {"rim", "#d5c272"}, {"seam", "#2f301f"}, {"belly", "#efe6cc"}, {"mark", "#d8ceb0"}, {"skin", "#7f8056"}, {"scale", "#565a3c"}, {"throat", "#d9d2a8"}, {"beak", "#b9ae80"}, {"claw", "#cfc49b"}, {"eyes", "#d3b53c"}}, .clips = brisk(made, 2.2), .gaits = paddled()}},
      {"sea", {.label = "Sea turtle", .about = "Flies under water, weeps on land, and finds the same beach after thirty years.", .size = 3.4, .body = {{"beak", 0.9}, {"snout", 0.8}, {"flare", 0.35}, {"pyramid", 0}, {"neck", 0.95}, {"head", 1.04}, {"folds", 0.8}, {"tail", 0.8}, {"thick", 1.1}}, .options = {{"shell", "heart"}, {"feet", "flipper"}, {"skin", "mosaic"}}, .pattern = "sun", .colors = {{"shell", "#5b4a30"}, {"areola", "#7d6538"}, {"streak", "#a5803f"}, {"rim", "#54462f"}, {"seam", "#2f271c"}, {"belly", "#efe0b0"}, {"mark", "#e4d199"}, {"skin", "#6f6a4a"}, {"scale", "#4c4a35"}, {"throat", "#e9deb4"}, {"stripe", "#dccf9f"}, {"beak", "#4a4334"}, {"claw", "#4a4334"}, {"eyes", "#1e1712"}}, .clips = brisk(made, 6), .gaits = ashore()}},
      {"leatherback", {.label = "Leatherback", .about = "The biggest of them all, in a coat with seven seams. Lives on jellyfish and does not mind.", .size = 5.6, .body = {{"feet", 1.3}, {"head", 1.05}, {"skull", 1.12}, {"beak", 1.1}, {"neck", 0.85}, {"thick", 1.3}, {"flare", 0}, {"folds", 0.4}, {"eyes", 0.95}, {"tail", 0.7}}, .options = {{"shell", "leather"}, {"feet", "flipper"}, {"skin", "speckled"}}, .pattern = "leather", .colors = {{"shell", "#2e3640"}, {"areola", "#5a6570"}, {"streak", "#c9d0cf"}, {"rim", "#2e3640"}, {"seam", "#171b21"}, {"belly", "#c9bfc0"}, {"mark", "#6b6f78"}, {"skin", "#333b45"}, {"scale", "#252b33"}, {"throat", "#8b8f97"}, {"stripe", "#c9d0cf"}, {"beak", "#22262c"}, {"claw", "#22262c"}, {"mouth", "#5d3239"}, {"eyes", "#17120f"}}, .clips = brisk(made, 6), .gaits = ashore()}},
      {"hatchling", {.label = "Hatchling", .about = "Ten minutes old, forty steps from the sea, and rowing with all four.", .size = 0.42, .body = {{"head", 1.55}, {"eyes", 1.3}, {"snout", 0.6}, {"beak", 0.3}, {"neck", 0.8}, {"feet", 1.05}, {"dome", 1.25}, {"pyramid", 0.35}, {"flare", 0.5}, {"folds", 0.3}, {"spikes", 0.12}}, .options = {{"shell", "heart"}, {"feet", "flipper"}, {"skin", "mosaic"}}, .pattern = "plain", .colors = {{"shell", "#4c5a66"}, {"areola", "#71828e"}, {"rim", "#8fa0a8"}, {"seam", "#232b33"}, {"belly", "#e9e4d2"}, {"mark", "#c9c6b8"}, {"skin", "#46525d"}, {"scale", "#2f3942"}, {"throat", "#d9d6c6"}, {"stripe", "#97a5ac"}, {"beak", "#2b3239"}, {"claw", "#2b3239"}, {"eyes", "#14110f"}}, .manner = {.tempo = 0.85}, .clips = brisk(made, 10), .gaits = scurry()}},
    },
    .skeleton = skeleton,
    .jawOpen = 7,
    .lidShut = 80,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = {{"eyeWhite", {"eye", "#d8c79a"}}, {"nostril", {"eye", "#15100d"}}, {"claw", {"leather", "claw"}}, {"beak", {"leather", "beak"}}, {"tongue", {"skin", "#c4716d"}}, {"spine", {"leather", "scale"}}},
    .fine = [](double, double, double z, Kit& k) { return z > k.j("Head")[2] - 0.02 ? 1.9 : 1.0; },
    // (nothing it does is quick but its bite and its fright)
    .manner = {.bow = 0.4, .tempo = 0.62},
    .gaits = gaits(),
    .clips = made,
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_turtle() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::turtle());
}
}  // namespace fx
