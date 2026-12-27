#include <algorithm>
#include <map>
#include <numeric>
#include "../../core/builder.h"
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
using A = ClipContext;
using Q = const ShagAt&;

/** A white bull's bones, 0.56 units at the shoulder: a barrel on short pillars, and a head as long as a leg that hangs from a hump. */
QuadJoints bull() {
  return {
    .body = {0.42, 0}, .loin = {0.42, -0.14}, .hips = {0.41, -0.27}, .chest = {0.4, 0.14},
    .neck = {{0.42, 0.26}, {0.425, 0.335}, {0.42, 0.405}}, .head = {0.415, 0.465}, .jaw = {0.345, 0.5},
    .tail = {{0.475, -0.4}, {0.43, -0.458}, {0.365, -0.478}, {0.295, -0.48}, {0.225, -0.476}},
    .fore = {.x = 0.098, .blade = {0.46, 0.2}, .shoulder = {0.32, 0.262}, .elbow = {0.24, 0.205}, .wrist = {0.115, 0.215}, .ball = {0.028, 0.232}},
    .hind = {.x = 0.098, .hip = {0.36, -0.27}, .knee = {0.225, -0.205}, .hock = {0.118, -0.292}, .ball = {0.028, -0.262}},
  };
}
/** How far the head hangs from level, as it is modelled: it is drawn in a frame of its own that looks straight ahead, {out, up, along}. */
const double HANG = 38 * DEG, COS = cos(HANG), SIN = sin(HANG);
const Vec3 UP(0, COS, SIN), ALONG(0, -SIN, COS);
V3 hang(const V3& p) { return {p[0], p[1] * COS - p[2] * SIN, p[1] * SIN + p[2] * COS}; }
/** The frame of the head: where it is, and how big. */
struct HeadFrame {
  V3 at{};
  double hs = 1;
  V3 operator()(double x, double y, double z) const { const V3 p = hang({x, y, z}); return {at[0] + p[0] * hs, at[1] + p[1] * hs, at[2] + p[2] * hs}; }
  V3 operator()(const V3& p) const { return (*this)(p[0], p[1], p[2]); }
};
double headOf(const Traits& t) { return 1.08 * t.body["head"] * (1 + 0.14 * t.toon); }
constexpr V3 EYE{0.0665, 0.016, 0.122}, EAR{0.05, 0.07, 0.012};

QuadJoints jointsOf(const Traits& t) {
  const auto& b = t.body;
  QuadJoints j = bull();
  const HeadFrame h{{0, j.head[0], j.head[1]}, 1};
  const V3 e = h(EAR);
  // (a big hump carries the withers up and the hips fall away behind them)
  const double more = max(0.0, b["hump"] - 1.2);
  j.hips[0] -= 0.012 * more;
  for (YZ& p : j.tail) p[0] -= 0.014 * more;
  j.eye = h(EYE);
  j.ear = {e, {e[0] + 0.024, e[1] + 0.05, e[2] - 0.012}, {e[0] + 0.036, e[1] + 0.1, e[2] - 0.014}};
  return shaped(j, {.legs = b["legs"], .trunk = b["long"], .tail = b["tail"], .head = headOf(t), .wide = 0.68 + 0.32 * b["bulk"]});
}
Skel skeleton(const Traits& t) { return quadruped(jointsOf(t)); }

struct Horn { V3 at{}; double len = 0, r = 0, flat = 1; List<V3> way; };
/** The horns of a rhino in the frame of its head (sizes over the head's own): where each stands, how long, how thick, and the way it bends. */
List<Horn> hornsOf(const Traits& t) {
  const Str& kind = t.options["horns"];
  const double a = t.body["horn"], c = t.body["second"];
  const bool blades = kind == "blades";
  const auto thick = [](double v) { return 0.55 + 0.45 * min(1.5, v); };
  List<Horn> out;
  if (kind == "brow") {
    if (a > 0.05) out.push_back({.at = {0, 0.088, 0.115}, .len = 0.3 * a, .r = 0.045 * thick(a), .flat = 1, .way = {{0, 0, 0}, {0, 0.3, 0.14}, {0, 0.64, 0.2}, {0, 1, 0.12}}});
    return out;
  }
  if (a > 0.05) out.push_back({.at = {0, 0.052, 0.247}, .len = 0.225 * a, .r = 0.036 * thick(a), .flat = blades ? 0.55 : 1, .way = blades ? List<V3>{{0, 0, 0}, {0, 0.3, 0.17}, {0, 0.66, 0.14}, {0, 0.98, -0.12}} : List<V3>{{0, 0, 0}, {0, 0.32, 0.08}, {0, 0.66, 0.05}, {0, 1, -0.14}}});
  if (kind != "one" && c > 0.05) out.push_back({.at = {0, 0.062, 0.158}, .len = 0.11 * c, .r = 0.031 * thick(c), .flat = blades ? 0.6 : 0.9, .way = {{0, 0, 0}, {0, 0.35, 0.04}, {0, 0.7, 0.03}, {0, 1, -0.05}}});
  return out;
}

/** A fold of the hide or the edge of one of its plates: how far a place is from it (over 0 on the plate), how high the plate stands there, how deep the groove, and where there is one. */
struct Seam {
  Fn<double(double x, double y, double z)> d;
  double h = 0, g = 0;
  Fn<double(double x, double y, double z)> on;
  double from = 0, to = 0;
};
/** Where things are, for the flesh and for the paint, which has only the traits to go by. */
struct Chart {
  struct Root { V3 at; double len, r; };
  double hs = 1;
  V3 head{};
  HeadFrame H;
  V3 eye{};
  double mid = 0, belly = 0;
  List<Seam> seams;
  List<Root> horns;
};
/** The seams of the hide, by its kind. */
List<Seam> seamsOf(const Traits& t, const QuadJoints& j, double headZ) {
  const double by = j.body[0], cz = j.chest[1], hz = j.hips[1], hy = j.hips[0], ny = j.neck[1][1], ez = j.fore.elbow[1], ey = j.fore.elbow[0], ky = j.hind.knee[0], f = t.body["folds"];
  const Str& hide = t.options["hide"];
  // a line down the side, by height over the root bone
  const auto line = [by](const List<V2>& k) {
    return [by, k](double y) -> double {
      const double v = y - by;
      if (v >= k[0][0]) return k[0][1];
      for (size_t i = 1; i < k.size(); i++) if (v >= k[i][0]) { const double u = (v - k[i][0]) / (k[i - 1][0] - k[i][0]); return lerp(k[i][1], k[i - 1][1], u * u * (3 - 2 * u)); }
      return k.back()[1];
    };
  };
  const auto back = line({{0.16, cz - 0.052}, {0.04, cz - 0.078}, {-0.09, cz - 0.066}, {-0.22, cz - 0.01}});
  const auto rump = line({{0.16, hz + 0.125}, {0.04, hz + 0.1}, {-0.08, hz + 0.108}, {-0.22, hz + 0.16}});
  const auto front = line({{0.17, cz + 0.085}, {0.04, cz + 0.112}, {-0.08, cz + 0.15}, {-0.22, cz + 0.15}});
  const auto nape = [&](double o) { return line({{0.14, ny - 0.055 + o}, {0, ny - 0.012 + o}, {-0.14, ny + 0.005 + o}}); };
  // {height, groove} of each
  const List<V2> K = hide == "plates" ? List<V2>{{0.019, 0.007}, {0.018, 0.007}, {0.014, 0.007}, {0.011, 0.006}, {0.012, 0.006}, {0.013, 0.005}, {0.014, 0.005}}
    : hide == "folded" ? List<V2>{{0.012, 0.006}, {0.007, 0.005}, {0.006, 0.005}, {0.006, 0.005}, {0.002, 0.002}, {0.005, 0.004}, {0.005, 0.003}}
    : List<V2>{{0.008, 0.004}, {0.004, 0.003}, {0.004, 0.003}, {0.002, 0.004}, {0, 0}, {0.003, 0.002}, {0.003, 0.002}};
  const double low = hide == "plain" ? 0.02 : -0.3;
  List<Seam> out;
  const auto seam = [&](int i, double from, double to, auto d, auto on) { if (K[i][0] * f + K[i][1] * f > 0) out.push_back({d, K[i][0] * f, K[i][1] * f, on, from, to}); };
  // behind the shoulder, before the hips, before the shoulder
  seam(0, cz - 0.115, cz + 0.12, [back](double, double y, double z) { return z - back(y); }, [] { return 1.0; });
  seam(1, hz - 0.1, hz + 0.2, [rump](double, double y, double z) { return rump(y) - z; }, [low, by](double, double y) { return smoothstep(low - 0.07, low, y - by); });
  seam(2, cz, cz + 0.185, [front](double, double y, double z) { return front(y) - z; }, [by](double, double y) { return smoothstep(-0.24, -0.16, y - by); });
  // two round the neck
  seam(3, cz + 0.14, ny + 0.04, [n = nape(0)](double, double y, double z) { return n(y) - z; }, [] { return 1.0; });
  seam(3, cz + 0.17, min(headZ, ny + 0.09), [n = nape(0.052)](double, double y, double z) { return n(y) - z; }, [] { return 0.9; });
  // under the tail, over the elbow, over the knee
  seam(4, -9, hz + 0.16, [hy, hz](double, double y, double z) { return y - (hy - 0.035 + 0.12 * (z - hz)); }, [rump](double, double y, double z) { return smoothstep(0.012, 0.03, rump(y) - z); });
  seam(5, cz - 0.08, ez + 0.13, [ey, ez](double, double y, double z) { return y - (ey + 0.012 - 0.35 * (z - ez) * sign(z - ez) * 0.4); },
    [ez, from = back(ey)](double x, double, double z) { return smoothstep(0.03, 0.05, abs(x)) * smoothstep(0.012, 0.03, z - from) * smoothstep(ez + 0.13, ez + 0.09, z); });
  seam(6, -9, hz + 0.16, [ky, hz](double, double y, double z) { return y - (ky + 0.004 + 0.18 * max(0.0, hz - z)); }, [rump](double x, double y, double z) { return smoothstep(0.03, 0.05, abs(x)) * smoothstep(0.012, 0.03, rump(y) - z); });
  return out;
}
const Chart& chartOf(const Traits& t) {
  return t.kept.get<Chart>([&] {
    const QuadJoints j = shaped(jointsOf(t), {});
    const double hs = headOf(t), by = j.body[0];
    const V3 head{0, j.head[0], j.head[1]};
    const HeadFrame H{head, hs};
    return Chart{.hs = hs, .head = head, .H = H, .eye = H(EYE), .mid = by, .belly = by - 0.063 - 0.2 * t.body["bulk"], .seams = seamsOf(t, j, head[2]), .horns = mapped(hornsOf(t), [&](const Horn& o) { return Chart::Root{H(o.at), o.len * hs, o.r}; })};
  });
}
/** What the folds and plates add to the skin at a place. */
double folds(const List<Seam>& seams, double x, double y, double z) {
  double v = 0;
  for (const Seam& s : seams) {
    if (z < s.from || z > s.to) continue;
    const double d = s.d(x, y, z), on = d < -0.03 || d > 0.2 ? 0 : s.on(x, y, z);
    if (on == 0) continue;
    // a plate is thickest at its edge, and rolls over it into the groove
    v += on * (s.h * smoothstep(-0.006, 0.0085, d) * exp(-max(0.0, d - 0.006) / 0.05) - s.g * exp(-pow((d + 0.007) / 0.0095, 2)));
  }
  return v;
}

// ---- its body ----------------------------------------------------------------------------------------------------------------------------------
/** The barrel, the hump over the root of the neck, and what shows through the hide. */
void trunk(Kit& k) {
  Flesh& f = k.flesh;
  const double w = k.b("bulk"), h1 = 0.028 * k.b("hump");
  const Str back = k.opt("back");
  const V3 body = k.j("Body"), hips = k.j("Hips"), chest = k.j("Chest"), n = k.j("Neck1");
  const double by = body[1], bz = body[2], hy = hips[1], hz = hips[2], cy = chest[1], cz = chest[2];
  const V4 r = back == "hollow" ? V4{0.012, -0.004, -0.024, 0.004} : back == "sloping" ? V4{-0.012, -0.004, 0.012, 0.024} : V4{0.006, 0.0, -0.01, 0.004};
  f.tube({.part = "trunk", .bones = {"Hips", "Loin", "Body", "Chest"}, .keys = {
    {{0, hy - 0.005, hz - 0.112}, {0.08 * w, 0.085 + r[0] * 0.6, 0.095}},
    {{0, hy - 0.03, hz - 0.035}, {0.137 * w, 0.158 + r[0], 0.15}},
    {{0, by - 0.06, bz - 0.13}, {0.166 * w, 0.17 + r[1], 0.184 * w + 0.004}},
    {{0, by - 0.063, bz + 0.02}, {0.174 * w, 0.163 + r[2], 0.196 * w + 0.004}},
    {{0, cy - 0.042, cz + 0.045}, {0.154 * w, 0.182 + r[3] + h1 * 0.35, 0.174 * w}},
    {{0, cy - 0.03, cz + 0.145}, {0.108 * w, 0.165 + r[3] + h1 * 0.7, 0.135 * w}},
  }, .k = 0.05});
  // the hump over the root of the neck, and under the skin the ridge of the back, blade, hip, ribs and flank
  f.ball({.part = "neck", .at = {0, n[1] + 0.075 + h1 * 0.55, n[2] - 0.005}, .r = {0.052 * w, 0.06 + h1 * 0.55, 0.085 + h1 * 0.5}, .k = 0.055, .turn = {14, 0, 0}});
  f.crease({{0, hy + 0.125 + r[0], hz - 0.06}, {0, by + 0.108 + r[1], bz - 0.13}, {0, by + 0.1 + r[2], bz + 0.02}, {0, cy + 0.14 + r[3] + h1 * 0.35, cz + 0.045}}, 0.02, -0.006);
  f.both([&] {
    const V3 s = k.j("LeftUpperArm"), knee = k.j("LeftShin");
    const double tx = k.j("LeftThigh")[0], ky = knee[1], kz = knee[2];
    f.ball({.part = "trunk", .at = {s[0] * 1.08 * w, s[1] + 0.095, s[2] - 0.06}, .r = {0.05 * w, 0.115, 0.07}, .k = 0.045, .turn = {-12, 0, 0}});
    f.ball({.part = "trunk", .at = {tx * 0.95 * w, hy + 0.06 + r[0], hz + 0.02}, .r = {0.045 * w, 0.045, 0.06}, .k = 0.045, .turn = {20, 0, 0}});
    f.ball({.part = "trunk", .at = {tx * 1.05 * w, hy - 0.06, hz - 0.03}, .r = {0.062 * w, 0.115, 0.095}, .k = 0.045, .turn = {-8, 0, 0}});
    for (int i = 0; i < 4; i++) { const double z = bz + 0.03 - 0.048 * i; f.crease({{0.13 * w, by + 0.03, z + 0.012}, {0.168 * w, by - 0.055, z}, {0.158 * w, by - 0.15, z - 0.022}}, 0.011, 0.0028); }
    // the loose skin of the flank, from the belly up over the stifle
    f.crease({{0.15 * w, by - 0.18 * w, bz - 0.06}, {0.155 * w, ky + 0.045, kz + 0.1}, {tx * 1.6 * w, ky + 0.1, kz + 0.085}}, 0.013, 0.006);
  });
  f.relief([seams = chartOf(k.traits).seams](double x, double y, double z) { return folds(seams, x, y, z); }, 0.02 * max(0.3, k.b("folds")));
}

/** The neck, and the head: a long wedge, a crest behind the ears, a saddle between the horns, jowls like a sack. */
void head(Kit& k) {
  Flesh& f = k.flesh;
  const Chart& m = chartOf(k.traits);
  const HeadFrame& H = m.H;
  const double w = k.b("bulk"), hs = m.hs, h1 = 0.028 * k.b("hump");
  const bool hooked = k.opt("lip") == "hooked";
  const V3 n1 = k.j("Neck1"), n2 = k.j("Neck2"), n3 = k.j("Neck3");
  f.tube({.part = "neck", .bones = {"Chest", "Neck1", "Neck2", "Neck3", "Head"}, .keys = {
    {{0, n1[1] - 0.03, n1[2] - 0.03}, {0.112 * w, 0.155 + h1 * 0.8, 0.135}},
    {{0, n2[1] - 0.018, n2[2]}, {0.093 * w, 0.118 + h1 * 0.55, 0.125}},
    {{0, n3[1] - 0.012, n3[2] - 0.004}, {lerp(0.083 * w, 0.08 * hs, 0.5), 0.092 + h1 * 0.2, 0.108}},
    {H(0, -0.004, 0.015), {0.074 * hs, 0.074 * hs, 0.088 * hs}},
  }, .k = 0.045});
  f.tube({.part = "head", .bones = {"Head"}, .keys = {
    {H(0, 0.004, 0.0), {0.075 * hs, 0.066 * hs, 0.084 * hs}},
    {H(0, 0.002, 0.07), {0.072 * hs, 0.058 * hs, 0.082 * hs}},
    {H(0, 0.0, 0.15), {0.054 * hs, 0.049 * hs, 0.056 * hs}},
    {H(0, 0.0, 0.225), {0.052 * hs, 0.047 * hs, 0.05 * hs}},
    {H(0, -0.004, 0.285), {(hooked ? 0.045 : 0.054) * hs, 0.043 * hs, 0.044 * hs}},
  }, .k = 0.03 * hs, .e = 2.4, .cap = 0.75});
  const auto lump = [&](const V3& at, const V3& r, double soft, double pitch = 34, double yaw = 0) { f.ball({.part = "head", .bone = "Head", .at = at, .r = {r[0] * hs, r[1] * hs, r[2] * hs}, .k = soft * hs, .turn = {pitch, yaw, 0}}); };
  lump(H(0, 0.05, 0.012), {0.064, 0.04, 0.05}, 0.035);
  if (k.opt("horns") == "brow") lump(H(0, 0.05, 0.115), {0.05, 0.05, 0.062}, 0.035);
  else {
    lump(H(0, 0.028, 0.248), {0.045, 0.032, 0.046}, 0.02);
    lump(H(0, 0.034, 0.158), {0.04, 0.034, 0.04}, 0.022);
  }
  f.both([&] {
    lump(H(0.045, -0.045, 0.06), {0.036, 0.06, 0.06}, 0.03, 24);
    // a brow like a visor, the bone under the eye, and the nostril with its wing
    lump(H(0.054, 0.036, 0.116), {0.021, 0.013, 0.034}, 0.014, 34, 14);
    lump(H(0.052, -0.012, 0.128), {0.018, 0.012, 0.036}, 0.016, 40, 8);
    lump(H(0.039, 0.006, 0.288), {0.021, 0.02, 0.022}, 0.012);
    f.dig({.cut = "nostril", .at = H(0.0585, 0.008, 0.293), .r = {0.0125 * hs, 0.0105 * hs, 0.0155 * hs}, .k = 0.0125 * hs, .turn = {58, 0, 0}});
    f.dig({.cut = "socket", .at = H(0.069, 0.016, 0.1215), .r = 0.0155 * hs, .k = 0.008 * hs});
    f.crease({H(0.075, 0.03, 0.05), H(0.075, 0.0, 0.085), H(0.062, -0.028, 0.115), H(0.05, -0.04, 0.16)}, 0.011 * hs, 0.0045 * hs);
    f.crease({H(0.052, 0.034, 0.2), H(0.05, 0.012, 0.215), H(0.05, -0.012, 0.24)}, 0.009 * hs, 0.0035 * hs);
  });
  // the lip: a wide straight edge to mow with, or a finger to pick with
  if (hooked) f.tube({.part = "lip", .bones = {"Head"}, .keys = {{H(0, -0.012, 0.268), {0.044 * hs, 0.036 * hs}}, {H(0, -0.022, 0.304), {0.034 * hs, 0.03 * hs}}, {H(0, -0.05, 0.33), {0.0195 * hs, 0.018 * hs}}, {H(0, -0.079, 0.333), {0.0105 * hs, 0.0115 * hs}}}, .k = 0.022 * hs});
  else f.tube({.part = "lip", .bones = {"Head"}, .keys = {{H(-0.056, -0.034, 0.268), {0.026 * hs, 0.021 * hs}}, {H(-0.041, -0.036, 0.304), {0.03 * hs, 0.024 * hs}}, {H(0, -0.034, 0.315), {0.031 * hs, 0.024 * hs}}, {H(0.041, -0.036, 0.304), {0.03 * hs, 0.024 * hs}}, {H(0.056, -0.034, 0.268), {0.026 * hs, 0.021 * hs}}}, .k = 0.016 * hs, .side = {0, 1, 0}});
  f.limb("jaw", 0.024 * hs, [&] {
    f.tube({.part = "jaw", .bones = {"Jaw"}, .keys = {
      {H(0, -0.076, 0.055), {0.062 * hs, 0.036 * hs}},
      {H(0, -0.081, 0.15), {0.045 * hs, 0.03 * hs}},
      {H(0, -0.081, 0.235), {0.042 * hs, 0.026 * hs}},
      {H(0, -0.077, 0.29), {(hooked ? 0.033 : 0.05) * hs, 0.0225 * hs}},
    }, .k = 0.025 * hs});
  });
  f.mouth({.corner = H(0, -0.062, 0.2), .tip = H(0, -0.064, 0.285), .open = 8, .gap = 0.0075 * hs, .sag = -0.004 * hs});
}

/** A foot: a round cushion, a little longer than it is wide. */
void foot(Flesh& f, const V3& at, const char* bone, double r) {
  f.tube({.part = "foot", .bones = {bone}, .keys = {{{at[0], 0.03, at[2] + 0.003}, {r * 0.95, r * 1.0}}, {{at[0], 0.35 * r + 0.001, at[2] + 0.005}, {r, r * 1.06}}}, .k = 0.016, .side = {1, 0, 0}, .cap = 0.35, .straight = true});
}
/** The legs: short pillars, thick to the knee, on three toes. */
void legs(Kit& k) {
  Flesh& f = k.flesh;
  const double w = k.b("bulk"), t = 0.7 + 0.35 * w;
  f.both([&] {
    const V3 sh = k.j("LeftUpperArm"), el = k.j("LeftForearm"), wr = k.j("LeftHand"), ba = k.j("LeftPaw"), hp = k.j("LeftThigh"), kn = k.j("LeftShin"), ho = k.j("LeftFoot"), bt = k.j("LeftToe");
    f.limb("fore", 0.04, [&] {
      f.tube({.part = "foreleg", .bones = {"LeftBlade", "LeftUpperArm", "LeftForearm", "LeftHand", "LeftPaw"}, .keys = {
        {{sh[0] * 0.78, sh[1] + 0.09, sh[2] - 0.05}, {0.052 * w, 0.085}},
        {{sh[0] * 0.98, sh[1] - 0.012, sh[2] - 0.03}, {0.062 * w, 0.078}},
        {{el[0], el[1], el[2] + 0.01}, {0.054 * t, 0.064}},
        {{el[0], lerp(el[1], wr[1], 0.55), lerp(el[2], wr[2], 0.55) + 0.004}, {0.044 * t, 0.047}},
        {{wr[0], wr[1], wr[2] + 0.003}, {0.043 * t, 0.046, 0.043}},
        {{ba[0], ba[1] + 0.03, ba[2] - 0.004}, 0.042 * t},
      }, .k = 0.02, .side = {1, 0, 0}});
      foot(f, ba, "LeftPaw", 0.051 * t);
    });
    f.limb("hind", 0.045, [&] {
      f.tube({.part = "hindleg", .bones = {"LeftThigh", "LeftShin", "LeftFoot", "LeftToe"}, .keys = {
        {{hp[0] * 0.78, hp[1] + 0.035, hp[2] - 0.005}, {0.066 * w, 0.108}},
        {{hp[0] * 0.98, lerp(hp[1], kn[1], 0.55), lerp(hp[2], kn[2], 0.55) - 0.018}, {0.062 * w, 0.086}},
        {{kn[0], kn[1] - 0.004, kn[2] - 0.022}, {0.051 * t, 0.06}},
        {{ho[0], lerp(kn[1], ho[1], 0.6), lerp(kn[2], ho[2], 0.6)}, {0.04 * t, 0.046}},
        {{ho[0], ho[1], ho[2] + 0.004}, {0.037 * t, 0.042, 0.044}},
        {{bt[0], bt[1] + 0.032, bt[2] - 0.004}, 0.038 * t},
      }, .k = 0.02, .side = {1, 0, 0}});
      foot(f, bt, "LeftToe", 0.047 * t);
    });
    // folds across the knees and round the ankles
    const auto wrap = [&](double x, double y, double z, double r, double from, double to, double dip, double d) {
      f.crease(filled(6, [&](int i) -> V3 { const double a = lerp(from, to, i / 5.0) * DEG; return {x + sin(a) * r, y - dip * cos(a), z + cos(a) * r}; }), 0.008, d * (0.5 + 0.5 * k.b("folds")));
    };
    int i = 0;
    for (const double d : {0.022, 0.002, -0.018}) wrap(wr[0], wr[1] + d, wr[2], 0.046 * t, -75 + 8 * i, 85 - 6 * i, 0.005, 0.0038), i++;
    i = 0;
    for (const double d : {0.03, 0.006}) wrap(ho[0], ho[1] + d, ho[2] + 0.004, 0.044 * t, -80 + 8 * i, 90 - 8 * i, 0.006, 0.0036), i++;
    wrap(ba[0], 0.064, ba[2], 0.043 * t, -110, 110, 0.004, 0.0042);
    wrap(bt[0], 0.062, bt[2], 0.04 * t, -110, 110, 0.004, 0.0042);
  });
}

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const HeadFrame& H = chartOf(k.traits).H;
  f.cell = 0.0122;
  trunk(k);
  head(k);
  legs(k);
  f.finer('y', 0, 0.055, 1.25);
  f.finer('z', H(0, 0, 0.09)[2], H(0, 0, 0.34)[2], 1.75);
  const List<Str>& tail = k.skel.roles.tail;
  const V3 root = k.j(tail[0]), end = k.j(tail.back());
  f.limb("tail", 0.025, [&] {
    List<TubeKey> keys{{{0, root[1], root[2] + 0.045}, 0.032}};
    for (int i = 0; i < int(tail.size()); i++) keys.push_back({k.j(tail[i]), 0.021 - 0.0035 * i});
    keys.push_back({{0, end[1] - 0.055 * k.b("tail"), end[2] + 0.004}, 0.0075});
    f.tube({.part = "tail", .bones = listOf<Str>("Hips", tail), .keys = keys, .k = 0.02});
  });
}

// ---- its skin ----------------------------------------------------------------------------------------------------------------------------------
/** A cloud whose grain lies along none of the body's own lines. */
double blot(const Spot& p, double size, double seed) { return cloud(0.74 * p.x + 0.51 * p.y - 0.44 * p.z, 0.8 * p.y - 0.42 * p.x + 0.42 * p.z, 0.77 * p.z + 0.33 * p.x - 0.52 * p.y, size, seed); }
/** Horn is hair grown together: pale and frayed at its root, dark and rubbed smooth at its point. */
void horn(Spot& p, const Rec<RGB>& c, const Chart& m) {
  double best = INFINITY, f = 0;
  for (const Chart::Root& h : m.horns) { const double d = hypot(p.x, p.y - h.at[1], p.z - h.at[2]), v = d / either(h.len, 1); if (v < best) best = v, f = v; }
  const double n = noise(p.x * 3, p.y * 0.6, p.z * 3, 0.02, 3);
  p.set(c["horn"]).mix(c["light"], 0.3 * (1 - edge(f, 0.2 + 0.1 * n, 0.1))).mix(c["hornTip"], 0.85 * edge(f + 0.25 * (n - 0.5), 0.62, 0.28)).mix(c["hornTip"], 0.4 * edge(n, 0.62, 0.08));
}
/** The joints of the armour: bare and pink inside. How much of a line of ink there is along their edges. */
double joints(Spot& p, const Rec<RGB>& c, const Chart& m) {
  double line = 0;
  for (const Seam& s : m.seams) {
    if (p.z < s.from || p.z > s.to) continue;
    const double on = s.on(p.x, p.y, p.z);
    if (on == 0) continue;
    const double d = s.d(p.x, p.y, p.z), deep = clamp((s.h + s.g) / 0.02, 0, 1);
    p.mix(c["fold"], on * 0.9 * deep * edge(d, -0.02 * deep - 0.004, 0.006) * (1 - edge(d, 0.0, 0.004)));
    p.mix(c["light"], on * 0.5 * deep * edge(d, 0.002, 0.003) * (1 - edge(d, 0.012 + 0.006 * noise(p.x, p.y, p.z, 0.03, 2), 0.004)));
    line = max(line, on * (1 - edge(abs(d + 0.002), 0.0016 + 0.0035 * deep * (0.4 + noise(p.x, p.y, p.z, 0.04, 7)), 0.002)) * (0.5 + 0.5 * deep));
  }
  return line;
}
/** What it has lain in, by the pattern; `line` is the ink along its folds, which a crust fills. */
void mud(Spot& p, const Rec<RGB>& c, const Traits& t, const Chart& m, bool leg, double& line) {
  const Str& pat = t.pattern;
  const double seed = t.seed;
  const RGB& wet = c["mud"];
  if (pat == "dusty") {
    const double up = p.ny * 0.5 + (p.y - m.mid) * 1.1 + (blot(p, 0.14, seed + 4) - 0.5) * 2.1;
    p.mix(wet, 0.5 * edge(up, 0.36, 0.12)).mix(wet, 0.3 * edge(up, 0.66, 0.05)).mix(wet, leg ? 0.6 * (1 - edge(p.y + (cloud(p.x, p.y, p.z, 0.05, seed) - 0.5) * 0.1, 0.055, 0.03)) : 0);
  }
  if (pat != "muddy" && pat != "caked") return;
  const RGB dark{wet[0] * 0.6, wet[1] * 0.6, wet[2] * 0.6};
  if (pat == "muddy") {
    const double wild = (cloud(p.x, 0, p.z, 0.08, seed) - 0.5) * 0.24 + (noise(p.x, p.y * 0.25, p.z, 0.025, seed + 1) - 0.5) * 0.07, on = 1 - edge(p.y + wild, m.belly + 0.05, 0.012);
    p.mix(wet, 0.5 * (1 - edge(p.y + wild, m.belly + 0.085, 0.03))).mix(dark, 0.85 * on).mix(wet, 0.75 * spots(p, 0.05, 0.14, seed + 2) * (1 - on));
    return;
  }
  // it has lain on one side in it and stood in the sun since: a crust that cracks
  const double on = edge(blot(p, 0.17, seed + 6) + 0.16 * clamp(p.x * 6, -1, 1) - 0.25 * (p.y - m.mid), 0.45, 0.02);
  const Cell q = cells(p.x, p.y, p.z, 0.031, seed + 5, 1);
  p.mix(wet, 0.55 * on).mix(c["light"], 0.45 * on).mix(dark, 0.8 * on * (1 - edge(q.d2 - q.d, 0.09, 0.05)));
  line *= 1 - 0.5 * on;
}
/** The pen: the net of cracks, thick and thin and broken off; rings round the eye, wrinkles over the muzzle and across the legs. */
void ink(Spot& p, const RGB& dark, double pen, const Chart& m, bool leg, bool face) {
  const double thin = noise(p.x, p.y, p.z, 0.045, 21), flat = leg ? 2.2 : 1;
  const Cell q = cells(p.x + (thin - 0.5) * 0.02, p.y * flat, p.z, leg ? 0.03 : 0.022, 3, 1);
  const double crack = 1 - edge(q.d2 - q.d, 0.01 + 0.13 * thin * thin, 0.06);
  p.mix(dark, pen * 0.62 * crack * edge(cloud(p.x, p.y, p.z, 0.15, 5), leg ? 0.42 : 0.47, 0.08));
  if (leg) p.mix(dark, pen * stripes(p, p.y, 0.019, 0.13 * edge(noise(p.x * 2, p.y, p.z * 2, 0.05, 8), 0.45, 0.2), 0.7, 5, 0.1));
  const double d = hypot(abs(p.x) - m.eye[0], (p.y - m.eye[1]) * 1.1, p.z - m.eye[2]) / m.hs;
  if (d < 0.052) p.mix(dark, pen * (1 - edge(abs(mod((d + 0.006 * thin) / 0.0098, 1) - 0.5) * 2, 0.34 * thin, 0.12)) * edge(d, 0.021, 0.004) * edge(noise(p.x, p.y, p.z, 0.02, 6) + (p.y < m.eye[1] ? 0.2 : 0), 0.48, 0.1));
  // wrinkles that run round the muzzle
  const double along = ((p.y - m.head[1]) * ALONG.y + (p.z - m.head[2]) * ALONG.z) / m.hs;
  if (face && along > 0.17) p.mix(dark, pen * 0.9 * stripes(p, along * m.hs, 0.0125 * m.hs, 0.16 * edge(noise(p.x, p.y, p.z, 0.03, 12), 0.42, 0.2), 0.5, 9, 0.12));
  for (const Chart::Root& h : m.horns) {
    const double r = hypot(p.x, p.y - h.at[1], p.z - h.at[2]) / m.hs;
    if (r < 0.1) p.mix(dark, 0.55 * (1 - edge(r, h.r * (1.45 + 0.35 * noise(p.x, p.y, p.z, 0.008, 4)), 0.012)));
  }
}

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Chart& m = chartOf(t);
  if (p.on == "horn") return horn(p, c, m);
  const double hair = t.body["hair"], seed = t.seed;
  const RGB &coat = c["coat"], &dark = c["dark"], &light = c["light"], &mouth = c["mouth"];
  const bool leg = p.part == "foreleg" || p.part == "hindleg" || p.part == "foot", face = p.part == "head" || p.part == "jaw" || p.part == "lip", ear = p.on == "ear" || p.on == "earIn", skin = p.on.empty();
  p.set(coat);
  if (!leg && !ear) p.mix(light, 0.42 * p.under(-28, 26));
  if (!face) p.mix(dark, 0.16 * edge(blot(p, 0.18, seed + 2), 0.57, 0.06)).mix(light, 0.2 * edge(blot(p, 0.15, seed + 9), 0.6, 0.06));
  if (p.part == "foot" && p.y < 0.01) p.mix(dark, 0.8);
  if (p.on == "earIn") p.set(c["earIn"]).mix(dark, 0.3 * edge(cloud(p.x, p.y, p.z, 0.03, 3), 0.55, 0.1));
  if (p.part == "lip") p.mix(light, 0.35);
  double line = skin ? joints(p, c, m) : 0;
  if (p.on == "stud") p.mix(light, 0.35);
  mud(p, c, t, m, leg, line);
  if (skin) ink(p, dark, 0.62 * (0.45 + 0.55 * t.body["folds"]) * (hair > 0.5 ? 0.35 : 1), m, leg, face);
  if (face && skin) {
    // the lips and the nostrils: painted a little wider than they are cut, so that their edges are drawn and not left to the mesh
    const double x = abs(p.x) / m.hs, dy = (p.y - m.head[1]) / m.hs, dz = (p.z - m.head[2]) / m.hs, y = dy * UP.y + dz * UP.z, z = dy * ALONG.y + dz * ALONG.z;
    const double n = hypot((x - 0.0585) * 0.9, (y - 0.008 + 0.35 * (z - 0.293)) * 1.15, z - 0.293);
    p.mix(mouth, 0.95 * (1 - edge(n, 0.0165, 0.003))).mix(dark, 0.5 * (1 - edge(abs(n - 0.0215), 0.0015, 0.002)));
    if (z > 0.14 && (t.options["lip"] != "hooked" || p.part != "lip")) p.mix(mouth, 0.95 * (1 - edge(abs(y + 0.063), (0.0098 + 0.05 * max(0.0, z - 0.2)) * edge(z, 0.168, 0.05), 0.003)));
  }
  if (p.on == "ear") p.mix(dark, 0.35 * strokes(p, 0.04, 0.01, 0.3, 3));
  p.mix(dark, 0.95 * line);
  if (hair > 0.4 && !ear) {
    const double s1 = strokes(p, 0.08, 0.012, 0.6, 1), s2 = strokes(p, 0.07, 0.016, 0.35, 7), all = (face && p.part != "jaw" ? 0.5 : 1) * (hair < 0.5 ? 0.4 : 1);
    p.mix(c["hairLight"], 0.5 * s2 * all).mix(c["hair"], 0.6 * s1 * all);
  }
  if (p.on == "hairLock") p.set(coat).mix(c["hair"], edge(noise(p.x, p.y, p.z, 0.05, 3), 0.45, 0.1) * 0.6).mix(c["hairLight"], 0.55 * edge(noise(p.x, p.y, p.z, 0.04, 9), 0.6, 0.06));
}

// ---- its horns, its ears, its toes and its hair --------------------------------------------------------------------------------------------------
/** Three toes to a foot, the middle one the biggest. */
void toes(Kit& k, const char* bone, double r) {
  k.sides([&](int, const Str& side) {
    const V3 at = k.j(side + bone);
    const Skin skin = k.on(side + bone);
    for (const double a : {-62, 0, 62}) {
      const double big = a ? 0.86 : 1.1;
      k.bead("nail", {at[0] + sin(a * DEG) * r * 0.9, 0.0175 * big, at[2] + 0.005 + cos(a * DEG) * r * 0.97}, {0.0205 * big, 0.0185 * big, 0.0105}, skin, {.rows = 8, .cols = 12, .turn = {-16, a, 0}});
    }
  });
}
/** The way of a horn from its root (0) to its point (1), and how thick it is on the way: fore and aft, and across as a share of that. */
struct HornShape {
  Curve c;
  double r = 0, thin = 1;
  double wide(double v) const { return r * (pow(max(0.0, 1 - v), 0.72) * (1 + 0.5 * pow(1 - v, 9)) + 0.018); }
  double flat(double v) const { return thin * (thin < 1 ? 1 - 0.3 * v : 1); }
  /** The way it goes on there. */
  Vec3 way(double v) const { return c(min(1.0, v + 0.02)).sub(c(max(0.0, v - 0.02))).normalize(); }
};
HornShape shapeOf(const Kit& k, const Horn& o) {
  const Chart& m = chartOf(k.traits);
  return {curve(mapped(o.way, [&](const V3& p) { return Vec3(m.H(o.at[0] + p[0] * o.len, o.at[1] + p[1] * o.len - 0.014, o.at[2] + p[2] * o.len)); })), o.r * m.hs, o.flat};
}
/** A horn: a grown-together mass of hair, broad and frayed where it stands, ridged along its length, bent back to its point. */
void drawHorn(Kit& k, const Horn& o) {
  const HornShape s = shapeOf(k, o);
  const int rows = static_cast<int>(max(7.0, round(lerp(8, 20, clamp(o.len / 0.3, 0, 1))))), cols = k.n(22);
  const Skin skin = k.on("Head");
  k.coat("horn", [&](Sink& sink) {
    Floats P(size_t(rows + 1) * cols * 3), H(P.size());
    for (int i = 0; i <= rows; i++) {
      const double v = pow(double(i) / rows, 1.15);
      const Vec3 at = s.c(v), t = s.way(v), up = Vec3().crossVectors(t, Vec3(1, 0, 0)).normalize();
      const double W = s.wide(v), F = s.flat(v), step = 1 + 0.035 * sin(v * 34) * (1 - v) * smoothstep(0.02, 0.1, v), fray = 0.1 * pow(1 - v, 14);
      for (int j = 0; j < cols; j++) {
        const double a = (double(j) / cols) * TAU, ridge = 1 + 0.05 * pow(1 - v, 0.6) * cos(a * 7 + sin(v * 9)) + fray * (hash(j * 3.7) - 0.3), R = W * step * ridge, dx = cos(a), dy = sin(a);
        const int n = (i * cols + j) * 3;
        Vec3 q(at.x + dx * R * F, at.y + up.y * dy * R * 1.16, at.z + up.z * dy * R * 1.16);
        // (it stands on the skin all round, whatever way it leans)
        if (i == 0) { const Onto g = k.flesh.onto(q, true); q = g.p.clone().addScaledVector(g.n, -0.004); }
        q.toArray(P, n);
        Vec3(dx, up.y * dy + t.y * 0.2, up.z * dy + t.z * 0.2).toArray(H, n);
      }
    }
    addGrid(sink, rows + 1, cols, P, [&](int, int) -> const Skin& { return skin; }, {.closed = true, .hint = &H});
  });
}
/** The ears: tubes that open out as they rise, with a point, and a fringe where there is hair. */
void tubes(Kit& k) {
  const double big = k.b("ears") * chartOf(k.traits).hs, fringe = k.b("hair") > 0.3 ? 1 : k.opt("hide") == "plates" ? 0.75 : 0.35;
  constexpr int rows = 12;
  const int cols = k.n(16);
  k.sides([&](int s, const Str& side) {
    const V3 o = k.j(side + "Ear");
    const auto M = [&](double x, double y, double z) { return Vec3(o[0] + x * big * s, o[1] + y * big, o[2] + z * big); };
    const Curve c = curve({M(-0.004, -0.022, 0.006), M(0.01, 0.012, 0), M(0.026, 0.052, -0.012), M(0.036, 0.098, -0.01)});
    const Vec3 face = Vec3(0.52 * s, 0.12, 0.85).normalize();
    const auto skin = k.chain({side + "Ear", side + "Ear2"});
    const auto wide = [&](double v) { return (v < 0.62 ? lerp(0.0165, 0.0305, smoothstep(0, 0.62, v)) : 0.0305 * pow(max(0.0, 1 - pow((v - 0.62) / 0.38, 2)), 0.62)) * big; };
    const auto open = [](double v) { return lerp(172, 92, smoothstep(0.08, 0.72, v)) * DEG; };
    const auto way = [&](double v) -> Vec3 { return c(min(1.0, v + 0.03)).sub(c(max(0.0, v - 0.03))).normalize(); };
    const auto at = [&](double v, double u, double in) -> Vec3 {
      const Vec3 t = way(v), x = Vec3().crossVectors(t, face).normalize(), f = Vec3().crossVectors(x, t).normalize();
      const double a = u * open(v), R = max(0.0002, wide(v) - in);
      return c(v).addScaledVector(x, sin(a) * R).addScaledVector(f, -cos(a) * R * 0.92);
    };
    const List<Skin> skins = filled(rows + 1, [&](int i) { return skin(c(double(i) / rows)); });
    for (const bool inner : {false, true}) k.coat(inner ? "earIn" : "ear", [&](Sink& sink) {
      Floats P(size_t(rows + 1) * (cols + 1) * 3), H(P.size());
      const double g = inner ? -1 : 1;
      for (int i = 0; i <= rows; i++) for (int j = 0; j <= cols; j++) {
        const double v = double(i) / rows, u = (double(j) / cols) * 2 - 1;
        const int n = (i * (cols + 1) + j) * 3;
        Vec3 p = at(v, u, inner ? 0.0042 * big * (1 - pow(abs(u), 6)) * (1 - 0.7 * v) : 0);
        p.toArray(P, n);
        p.sub(c(v)).multiplyScalar(g).toArray(H, n);
      }
      addGrid(sink, rows + 1, cols + 1, P, [&](int i, int) -> const Skin& { return skins[i]; }, {.hint = &H});
    });
    // the fringe along its edge
    const int n = static_cast<int>(round(15 * (0.5 + fringe)));
    for (const int e : {-1, 1}) for (int i = 0; i < n; i++) {
      const double v = lerp(0.42, 0.98, i / (n - 1.0));
      const Vec3 p = at(v, e, 0), d = p.clone().sub(c(v)).normalize().multiplyScalar(0.7).addScaledVector(way(v), 0.8);
      k.lock(p, d, {.len = 0.03 * big * fringe * (0.8 + 0.5 * hash(i + 3)), .wide = 0.0023 * big * (0.7 + 0.5 * fringe), .thick = 0.6, .droop = 0.15, .skin = skin(p), .points = 3, .sink = "hair"});
    }
  });
}
/** The rivets of the armour: warts of horn on the plates, closest together low on the shoulder and the rump. */
void studs(Kit& k, const Chart& m) {
  // (with its folds drawn out to nothing there are no plates either)
  if (m.seams.size() < 3) return;
  const FleshMesh& mesh = *k.skinMesh;
  const Seam &shoulder = m.seams[0], &rump = m.seams[1], &front = m.seams[2];
  const double hz = k.j("Hips")[2];
  constexpr double gap = 0.024;
  std::map<std::array<int, 3>, List<Vec3>> near;
  const auto key = [](double v) { return static_cast<int>(floor(v / gap)); };
  std::vector<int> order(mesh.pos.size() / 3);
  std::iota(order.begin(), order.end(), 0);
  std::stable_sort(order.begin(), order.end(), [](int a, int b) { return hash(a + 5) - hash(b + 5) < 0; });
  const auto taken = [&](const Vec3& p) {
    for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) for (int c = -1; c <= 1; c++)
      if (const auto cell = near.find({key(p.x) + a, key(p.y) + b, key(p.z) + c}); cell != near.end()) for (const Vec3& q : cell->second) if (q.distanceTo(p) < gap) return true;
    return false;
  };
  for (const int i : order) {
    const Vec3 p = Vec3().fromArray(mesh.pos, i * 3), n = Vec3().fromArray(mesh.nor, i * 3);
    const std::string_view part = k.flesh.place(mesh.form[i], p.x, p.y, p.z).part;
    if (part != "trunk" && part != "foreleg" && part != "hindleg") continue;
    const double sh = p.z > shoulder.from ? shoulder.d(p.x, p.y, p.z) : -1, ru = rump.d(p.x, p.y, p.z), fr = front.d(p.x, p.y, p.z), y = p.y - m.mid;
    if (!((sh > 0.014 && fr > 0.014) || ru > 0.014) || y < -0.2 || y > 0.1 || n.y > 0.75 || abs(p.x) < 0.05 || p.z < hz - 0.12) continue;
    if (std::ranges::any_of(m.seams, [&](const Seam& s) { return p.z > s.from && p.z < s.to && s.on(p.x, p.y, p.z) > 0.3 && abs(s.d(p.x, p.y, p.z)) < 0.012; })) continue;
    if (hash(i * 3.1) > smoothstep(0.1, -0.02, y) * (y < -0.17 ? 0.4 : 1) || taken(p)) continue;
    near[{key(p.x), key(p.y), key(p.z)}].push_back(p);
    const double r = 0.0075 * (0.7 + 0.55 * hash(i * 1.7));
    const Vec3 x = Vec3(0, 1, 0).cross(n).normalize(), z = Vec3().crossVectors(x, n);
    const Mat4 at = Mat4().makeBasis(x, n, z).scale(Vec3(r, r * 0.5, r)).setPosition(p.clone().addScaledVector(n, r * 0.08));
    const Skin skin = k.skinAt(p);
    k.coat("stud", [&](Sink& sink) { ball(sink, at, skin, {.rows = 4, .cols = 7}); }, p);
  }
}
/** Hair where there is any: a thin fuzz of bristles, or the whole winter coat. */
void fleece(Kit& k, const Chart& m) {
  const double much = k.b("hair"), hs = m.hs, by = m.mid, top = m.H(0, 0.03, 0)[1], full = k.detail, g = sqrt(0.42);
  if (much < 0.12) return;
  k.detail = 0.42 * full;
  if (much < 0.5) {
    k.shag([&](Q q) { return q.part == "trunk" ? (q.round > 40 ? 0.95 : q.round > -10 ? 0.75 : 0.4) : q.part == "neck" ? 0.9 : q.part == "head" && q.y > top ? 0.6 : (q.part == "foreleg" || q.part == "hindleg") && q.y > 0.1 ? 0.5 : 0; },
      {.len = 0.115 * much, .wide = 0.0058, .thick = 0.3, .droop = 0.12, .curl = 0.12, .points = 3, .on = "hairLock", .gap = 0.026 * g, .rise = 0.12, .way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.4, -0.7, -0.7); }, .vary = 0.7});
    k.detail = full;
    return;
  }
  const double shag = clamp((much - 0.5) / 0.6, 0, 1);
  struct Coat { double len, wide = 0.0165, gap = 0.038, rise = 0.2; };
  const auto locks = [&](const Coat& c, auto way) -> ShagOptions { return {.len = c.len, .wide = c.wide, .thick = 0.34, .droop = 0.05, .points = 4, .on = "hairLock", .gap = c.gap * g, .rise = c.rise, .way = way, .vary = 0.6}; };
  k.shag([](Q q) { return q.part == "trunk" && q.round > 15 ? 0.95 : q.part == "neck" && q.round > 0 ? 1 : 0; }, locks({.len = 0.08 * much}, [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.6, -0.5, -0.6); }));
  k.shag([&](Q q) { return q.part == "trunk" && q.round <= 17 && q.y > by - 0.17 ? 1 : q.part == "neck" && q.round <= 0 ? 0.95 : 0; }, locks({.len = 0.115 * much}, [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.25, -1, -0.3); }));
  k.shag([&](Q q) { return q.part == "trunk" && q.y <= by - 0.14 && q.round < 0 && abs(q.x) > 0.04 ? 1 : 0; }, locks({.len = lerp(0.07, 0.125, shag) * much, .rise = 0.14}, [] { return Vec3(0, -1, -0.08); }));
  k.shag([](Q q) { return (q.part == "foreleg" || q.part == "hindleg") && q.y > 0.09 && q.s > 0.15 ? 0.9 : 0; }, locks({.len = 0.06 * much, .wide = 0.0145, .rise = 0.18}, [] { return Vec3(0, -1, -0.12); }));
  k.shag([&](Q q) {
    const double along = (q.y - m.head[1]) / hs * ALONG.y + (q.z - m.head[2]) / hs * ALONG.z;
    return q.part == "head" && along < 0.075 ? 0.9 : q.part == "jaw" && along < 0.2 ? 0.8 : 0;
  }, locks({.len = 0.055 * much, .wide = 0.0115, .gap = 0.027, .rise = 0.22}, [](const Vec3& p) { return Vec3(sign(p.x) * 0.3, -0.6, -0.4); }));
  k.detail = full;
}

void parts(Kit& k) {
  const Chart& m = chartOf(k.traits);
  const HeadFrame& H = m.H;
  const double hs = m.hs, bulk = k.b("bulk"), t = 0.7 + 0.35 * bulk;
  k.eye({.at = m.eye, .r = 0.0165 * hs, .dir = {1, -0.02, 0.5}, .iris = 0.74, .pupil = 0.5, .lid = 24, .slant = 12});
  const List<Horn> horns = hornsOf(k.traits);
  for (const Horn& o : horns) drawHorn(k, o);
  tubes(k);
  k.cord("tongue", {H(0, -0.081, 0.14), H(0, -0.0835, 0.2), H(0, -0.083, 0.262)}, Girth(0.005 * hs, 0.018 * hs), k.on("Jaw"));
  toes(k, "Paw", 0.051 * t);
  toes(k, "Toe", 0.047 * t);
  if (k.opt("hide") == "plates") studs(k, m);
  // the end of the tail: a flat brush of wire
  const Str& l = k.skel.roles.tail.back();
  const V3 end = k.j(l);
  const double tail = k.b("tail"), len = 0.06 * tail;
  for (int i = 0; i < 10; i++) {
    const double v = i / 9.0, y = end[1] - (0.005 + 0.048 * v) * tail;
    for (const int s : {1, -1}) k.lock({0.005 * s, y, end[2] + 0.003}, {0.32 * s, -1, i % 2 ? 0.25 : -0.3}, {.len = len * (0.8 + 0.3 * ((i * 7) % 3)), .wide = 0.0075, .thick = 0.6, .skin = k.on(l), .points = 3, .sink = "hair"});
  }
  fleece(k, m);
  const auto on = [&](double y, double z) { return k.flesh.hit({0, y, z}, {0, 1, 0}, 2, true).value_or(Vec3(0, y + 0.15, z)); };
  const V3 body = k.j("Body"), hips = k.j("Hips");
  k.anchor("nose", {.bone = "Head", .at = H(0, -0.035, 0.338), .up = {0, 0.3, 1}, .ahead = {0, 0, 1}, .r = 0.045 * hs});
  k.anchor("mouth", {.bone = "Jaw", .at = H(0, -0.064, 0.3), .r = 0.04 * hs});
  k.anchor("perch", {.bone = "Hips", .at = on(hips[1], hips[2] + 0.01), .r = 0.12 * bulk});
  k.anchor("rider", {.bone = "Body", .at = on(body[1], body[2] + 0.05), .r = 0.15 * bulk});
  if (horns.empty()) return;
  const Horn& o = horns[0];
  const Vec3 e(H(o.at[0], o.at[1] + o.way[3][1] * o.len, o.at[2] + o.way[3][2] * o.len)), d = e.clone().sub(Vec3(H(o.at))).normalize();
  k.anchor("hornTip", {.bone = "Head", .at = e, .up = d, .ahead = {0, 0, 1}, .r = 0.02 * hs});
}

// ---- how it goes -------------------------------------------------------------------------------------------------------------------------------
/** Its ears are never both at the same thing: each turns by itself, `at` in rounds (whole ones over a loop). */
void radar(APose& p, double at, double much = 1) {
  p.ears({.back = 7 * much * wave(at * 2 + 0.1), .turn = much * (22 * wave(at) + 10 * wave(at * 2 + 0.2))}, 'L');
  p.ears({.back = 8 * much * wave(at + 0.7), .turn = much * (24 * wave(at + 0.37) - 9 * wave(at * 3))}, 'R');
}
/** The horn brought to bear: the head hung low before the forefeet, `k` of the way. */
void level(APose& p, const A& a, double k) { p.neck({.up = (-22 - a.manner.neck.value_or(0)) * k}).head({.up = (2 - a.manner.head.value_or(0)) * k}); }
/** A forefoot scrapes the ground back, `at` in rounds: up, out ahead, down and hard back. */
void scrape(APose& p, const char* id, double at, double k) {
  const double v = at - floor(at), up = hold(v, 0, 0.18, 0.28, 0.42), way = keys(v, {{0, -0.16}, {0.3, 0.3}, {0.42, 0.3}, {0.85, -0.2}, {1, -0.16}});
  p.shift(id, {.up = 0.17 * up * k, .ahead = way * k, .tip = 16 * k * hold(v, 0.6, 0.85, 0.95, 1), .flex = 46 * up * k});
}
/** On its side in the mud and rocking there, `k` of the way over, its feet in the air going at `at` rounds. */
void roll(APose& p, double k, double at, double much) {
  down(p, k);
  // (over its own legs, which hold it up as it goes)
  p.sink = 0.02 - 0.17 * sin(PI * clamp(k, 0, 1)) * smoothstep(0.15, 0.55, k);
  p.roll += 13 * much * wave(at) * k;
  const double f = smoothstep(0.02, 0.4, k);
  const auto kick = [&](const char* id, double late) { return wave(at * 2 + late) * much; };
  for (const auto& [id, late, a, b] : {std::tuple{"FL", 0.0, 22, 34}, {"FR", 0.3, 16, 20}}) { const double w = kick(id, late); p.leg(id, {.free = f, .joints = {a + 16 * w, b + 20 * w, -26 - 18 * w, -20}}); }
  for (const auto& [id, late, a, b] : {std::tuple{"HL", 0.55, -14, -38}, {"HR", 0.8, -4, -24}}) { const double w = kick(id, late); p.leg(id, {.free = f, .joints = {a + 14 * w, b - 16 * w, 30 + 14 * w, -14}}); }
}
/**
 * The chin kept off the ground: a head as long as a leg would plough it on a short-legged breed. How low the lip comes is
 * reckoned from the pose before it is solved, and the neck lifted by what is wanting.
 */
void clear(APose& p, const A& a) {
  if (p.lie > 0 || p.muzzle || p.through) return;
  const Skel& s = p.skel;
  const double hs = s.where("LeftEye").x / EYE[0];
  const auto turned = [&](int bone) { const Quat* q = p.turns.get(s.names[bone]); return q ? *q : Quat(); };
  const auto lip = [&](const V3& q) -> Vec3 { return Vec3(hang(q)).multiplyScalar(hs); };
  const Vec3 low[2]{lip({0, -0.085, 0.32}), lip({0, -0.108, 0.24})};
  List<int> way;
  for (int i = s.index["Head"]; i >= 0; i = s.parent[i]) way.insert(way.begin(), i);
  for (int n = 0; n < 4; n++) {
    Vec3 at = s.at[0].clone().add(Vec3(p.x, p.y, p.z).multiplyScalar(a.L)), root;
    Quat q = Quat().setFromAxisAngle(Vec3(0, 1, 0), p.left * DEG).multiply(Quat().setFromAxisAngle(Vec3(1, 0, 0), -p.up * DEG)).multiply(Quat().setFromAxisAngle(Vec3(0, 0, 1), p.roll * DEG)).multiply(turned(0));
    for (size_t i = 1; i < way.size(); i++) {
      at.add(s.at[way[i]].clone().sub(s.at[way[i - 1]]).applyQuaternion(q));
      q.multiply(turned(way[i]));
      if (s.names[way[i]] == "Neck1") root = at;
    }
    const auto height = [&](const Vec3& v) { return v.clone().applyQuaternion(q).add(at).y; };
    const double want = 0.035 * a.L - min(height(low[0]), height(low[1]));
    if (want < 0.001) return;
    p.neck({.up = want / max(0.1, at.z + 0.2 * hs - root.z) / DEG});
  }
}
/** Down on its haunches as it stops for a moment when it gets up: the hind legs out before it, `k` of the way. */
void haunches(APose& p, double k, const A& a) {
  // (forelegs that are short hold it up less)
  const double s = pow(clamp(a.body["legs"], 0.6, 1), 1.6);
  p.y -= 0.24 * k;
  p.z -= 0.1 * k;
  p.up += 25 * s * k;
  p.hips(16 * k);
  p.leg("H", {.out = 0.26 * k, .ahead = 0.42 * k, .lay = k, .splay = 26 * k});
  p.leg("F", {.ahead = -0.1 * k});
  p.neck({.up = -8 * k}).head({.up = -12 * k});
  p.tail({.sweep = 30 * k});
}
/** Its chin laid on the ground, `k` of the way. */
void chin(APose& p, const A& a, double k) {
  p.neck({.up = (-7 - a.manner.neck.value_or(0)) * k, .left = 7 * k}).head({.up = (31 - a.manner.head.value_or(0)) * k, .tilt = 4 * k});
  p.tail({.sweep = 50 * k}).ears({.back = 12 * k, .out = 6 * k});
}
/** What the head and the tail do while it lies in it: the head rubbed up and down, the tail slapped. */
void wallow(APose& p, const A& a, double k, double u) {
  p.neck({.up = (-a.manner.neck.value_or(0) - 6 + 13 * wave(u * 2)) * k, .left = 7 * wave(u) * k}).head({.up = (-6 + 9 * wave(u * 2 - 0.12)) * k, .tilt = 8 * wave(u) * k});
  p.jaw(5 * k);
  p.ears({.back = (14 + 12 * wave(u * 4)) * k});
  p.tail({.up = 12 * k, .wave = 10 * k, .at = u * 3});
}

/** One of the plan's clips with something of this animal's own over it. */
AnimalClip with(const char* name, ClipFn more, ClipMore o = {}) {
  o.fn = [name, more = std::move(more)](APose& p, double t, double u, const A& a) { QUADRUPED()[name].fn(p, t, u, a); more(p, t, u, a); };
  return QUADRUPED()[name].with(o);
}
OwnClips going() {
  constexpr auto act = clipOf;
  return {
    {"Idle", with("Idle", [](APose& p, double t, double u, const A&) { radar(p, u * 2); p.tail({.left = 16 * hold(t, 3.8, 4, 4.1, 4.4) - 14 * hold(t, 4.1, 4.4, 4.5, 4.9)}); })},
    {"LookAround", with("LookAround", [](APose& p, double, double u, const A&) { radar(p, u * 3, 0.7); })},
    {"Alert", act("Head up and listen", "stand", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // it sees next to nothing: it listens and smells
      p.neck({.up = 17, .left = 7 * wave(u)}).head({.up = 9 + 2.2 * wave(u * 8) * hold(t, 0.4, 0.9, 2.4, 3), .left = 6 * wave(u - 0.05)});
      p.up += 2.5;
      radar(p, u * 2, 1.2);
      p.ears({.back = -10});
      p.leg("FR", {.ahead = -0.06});
      p.tail({.up = 26, .curl = 26});
      p.breathe(u * 4, 0.8);
      p.blink(blinks(t, 2.9));
    }, {})},
    {"Walk", with("Walk", [](APose& p, double, double u, const A&) { radar(p, u, 0.5); })},
    {"Trot", with("Trot", [](APose& p, double, double, const A&) { p.neck({.up = 3}); p.tail({.up = 8, .curl = 22}); })},
    {"Canter", with("Canter", [](APose& p, double, double, const A&) { p.tail({.curl = 26}); })},
    {"Run", with("Run", [](APose& p, double, double, const A&) { p.neck({.up = 8}); p.jaw(-3); p.tail({.curl = 30}); })},
    {"Jump", act("Hop", "move", 1.1, false, [](APose& p, double t, double, const A& a) {
      carried(p, a, ramp(t, 0.1, 0.4));
      // as much as so heavy a thing gets off the ground: forefeet, hind feet, thud
      const double crouch = hold(t, 0, 0.26, 0.31, 0.44), v = clamp((t - 0.42) / 0.3, 0, 1), rise = 4 * v * (1 - v), land = hold(t, 0.68, 0.82, 0.86, 1.1), air = hold(t, 0.38, 0.46, 0.66, 0.74);
      p.y += -0.17 * crouch + 0.27 * rise - 0.15 * land;
      p.up += -5 * crouch + keys(t, {{0.28, 0}, {0.42, 13}, {0.58, 0}, {0.74, -11}, {0.9, -3}, {1.1, 0}});
      p.spine({.arch = 6 * crouch - 5 * air + 6 * land});
      p.leg("F", {.up = 0.27 * rise + 0.17 * hold(t, 0.33, 0.48, 0.56, 0.72), .ahead = keys(t, {{0.3, 0}, {0.5, 0.14}, {0.7, 0.2}, {0.84, 0.05}, {1.1, 0}}), .flat = 1 - air, .curl = 50 * air, .flex = 80 * hold(t, 0.34, 0.48, 0.56, 0.72)});
      p.leg("H", {.up = 0.27 * rise + 0.08 * hold(t, 0.5, 0.62, 0.66, 0.78), .ahead = keys(t, {{0, 0}, {0.26, 0.04}, {0.46, -0.22}, {0.64, -0.06}, {0.8, 0.12}, {1.1, 0}}), .flat = 1 - air, .tip = 34 * hold(t, 0.32, 0.42, 0.42, 0.5), .curl = 40 * air});
      p.level(0.6);
      p.neck({.up = 5 * land});
      p.tail({.up = 18 * air});
      p.ears({.back = 20 * hold(t, 0.36, 0.48, 0.74, 1)});
    }, {.marks = {{"leap", 0.42}, {"land", 0.72}}})},
    {"SitDown", act("Sit back on its haunches", "rest", 1.5, false, [](APose& p, double t, double, const A& a) { carried(p, a); haunches(p, keys(t, {{0, 0}, {1.1, 1.04}, {1.5, 1}}), a); }, {.into = "Sit"})},
    {"Sit", act("Sit on its haunches", "rest", 5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      haunches(p, 1, a);
      p.breathe(u * 2, 1.2);
      p.neck({.left = 9 * wave(u)}).head({.left = 7 * wave(u), .tilt = 4 * wave(u + 0.3)});
      radar(p, u * 2);
      p.blink(blinks(t, 0.8, 2.6, 4.1));
    }, {})},
    {"StandUp", act("Up off its haunches", "rest", 1.2, false, [](APose& p, double t, double, const A& a) { carried(p, a); haunches(p, keys(t, {{0, 1}, {0.95, -0.03}, {1.2, 0}}), a); }, {.into = "Idle"})},
    {"LieDown", with("LieDown", [](APose& p, double t, double, const A&) { const double f = hold(t, 0, 0.7, 0.7, 1.6); p.up += 6 * f; p.neck({.up = 12 * f}); }, {.length = 1.8})},
    {"FallAsleep", act("Fall asleep", "rest", 2.8, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      lie(p, 1);
      chin(p, a, keys(t, {{0, 0}, {0.8, 0.4}, {1.2, 0.22}, {2.3, 1.02}, {2.8, 1}}));
      p.blink(keys(t, {{0, 0}, {0.7, 0.7}, {1.1, 0.3}, {1.9, 1}}));
    }, {.into = "Sleep"})},
    {"Sleep", act("Sleep", "rest", 5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      lie(p, 1);
      chin(p, a, 1);
      p.breathe(u, 2.4);
      p.blink(1);
      // (an ear keeps watch)
      p.ears({.back = -8 * hold(t, 3, 3.05, 3.1, 3.25), .turn = 34 * hold(t, 1.2, 1.4, 1.9, 2.2)}, 'L').ears({.turn = 26 * hold(t, 3.4, 3.6, 4, 4.3)}, 'R');
    }, {})},
    {"Stretch", act("Stretch", "feel", 3, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // long and low forward, and each hind leg let trail after it
      const double f = hold(t, 0.1, 0.8, 2.1, 2.8), l = hold(t, 0.5, 0.95, 1.2, 1.6), r = hold(t, 1.45, 1.85, 2.1, 2.6);
      p.z += 0.12 * f;
      p.y -= 0.05 * f;
      p.up -= 4 * f;
      p.spine({.arch = -9 * f});
      lean(p, 1.1 * (r - l));
      p.shift("HL", {.up = 0.05 * l, .ahead = -0.26 * l, .tip = 26 * l}).shift("HR", {.up = 0.05 * r, .ahead = -0.26 * r, .tip = 26 * r});
      p.shift("FL", {.ahead = 0.12 * f}).shift("FR", {.ahead = 0.05 * f});
      p.neck({.up = 7 * f}).head({.up = 13 * f});
      p.jaw(9 * hold(t, 0.8, 1.2, 1.6, 2));
      p.tail({.up = 30 * f, .curl = 24 * f});
      p.ears({.back = 16 * f});
      p.blink(hold(t, 0.6, 1, 1.9, 2.4));
    }, {})},
    {"Threaten", act("Lower the horn and paw", "fight", 2.4, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      level(p, a, 1);
      p.y -= 0.05;
      p.up -= 3;
      lean(p, -1.1);
      scrape(p, "FL", u * 2, 1);
      // two hard breaths, and the horn swung a little at whoever it is
      p.neck({.left = 5 * wave(u)}).head({.up = 2.5 * wave(u * 2 + 0.3), .left = 5 * wave(u + 0.05), .tilt = 4 * wave(u)});
      p.ears({.back = 26 + 5 * wave(u * 4)});
      p.tail({.up = 42, .curl = 34, .wave = 6, .at = u * 2});
      p.breathe(u * 4, 1.4);
      p.blink(0.22);
    }, {})},
    {"Attack", act("Jab with the horn", "fight", 0.95, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double w = hold(t, 0, 0.24, 0.27, 0.42), s = hold(t, 0.28, 0.42, 0.5, 0.92);
      p.z += -0.12 * w + 0.26 * s;
      p.y += -0.08 * w - 0.02 * s;
      p.up += -5 * w + 6 * s;
      level(p, a, 0.75 * hold(t, 0, 0.22, 0.32, 0.55));
      p.neck({.up = 14 * s}).head({.up = 20 * s, .left = 5 * s, .tilt = -10 * s});
      p.leg("FL", {.up = 0.13 * hold(t, 0.28, 0.36, 0.36, 0.44), .ahead = 0.3 * s, .flex = 34 * hold(t, 0.28, 0.36, 0.36, 0.44)});
      p.leg("FR", {.up = 0.09 * hold(t, 0.32, 0.4, 0.4, 0.47), .ahead = 0.2 * s});
      p.leg("H", {.tip = 22 * s});
      p.ears({.back = 30 * max(w, s)});
      p.tail({.up = 40 * max(w, s), .curl = 20 * s});
      p.blink(0.3 * s);
    }, {.marks = {{"bite", 0.42}}})},
    // three hot breaths through the nose, and then the squeal nobody expects of it
    {"Call", act("Snort and squeal", "voice", 2.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const auto puff = [t](double at) { return hold(t, at, at + 0.07, at + 0.1, at + 0.24); };
      const double h = puff(0.2) + puff(0.5) + puff(0.8), k = hold(t, 1, 1.25, 1.75, 2.2), s = hold(t, 1.12, 1.25, 1.75, 1.95);
      p.neck({.up = -7 * h + 13 * k}).head({.up = -5 * h + 15 * k + 0.9 * s * wave(t * 13)});
      p.up += -1.5 * h + 2.5 * k;
      p.y -= 0.02 * h;
      p.spine({.arch = 5 * h - 5 * k});
      p.breathe(t, 0.6);
      p.jaw(7 * h + 21 * s + 2 * s * wave(t * 13));
      p.ears({.back = 12 * h + 20 * k});
      p.tail({.up = 14 * h + 34 * k, .curl = 20 * k});
      p.blink(0.35 * h + 0.45 * s);
    }, {.marks = {{"call", 1.15}, {"snort", 0.24}}})},
    {"Eat", with("Eat", [](APose& p, double t, double u, const A&) { radar(p, u * 2, 0.5); p.head({.left = 5 * wave(t * 0.5)}); })},
    {"Sniff", with("Sniff", [](APose& p, double, double u, const A&) { radar(p, u * 2, 0.8); })},
    {"Scared", with("Scared", [](APose& p, double t, double u, const A&) { p.y += 0.09; p.neck({.up = 17}).head({.up = 1.2 * (wave(u * 29) - wave(t * 12))}); p.tail({.up = 20}); })},
  };
}
/** What no other animal does as it does. */
OwnClips tricks() {
  constexpr auto act = clipOf;
  return {
    {"Charge", act("Charge", "fight", "charge", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 1);
      level(p, a, 0.8);
      stride(p, a.gaits["charge"], u);
      p.level(0.8);
      p.head({.up = 3});
      p.tail({.up = 12, .curl = 34, .at = u, .dip = 5});
      p.ears({.back = 34 + 8 * wave(u + 0.3)});
      p.jaw(4);
      p.blink(0.2);
    }, {})},
    {"Skid", act("Pull up out of a charge", "fight", 1.5, false, [](APose& p, double t, double, const A& a) {
      carried(p, a, 1 - ramp(t, 0.5, 1.3));
      // all four feet go in ahead of it, the hind end comes down, and it rocks back over them
      const double k = keys(t, {{0, 0.35}, {0.22, 1}, {0.6, 0.85}, {0.95, -0.12}, {1.25, 0.03}, {1.5, 0}}), b = max(0.0, k);
      p.y -= 0.17 * b;
      p.z -= 0.16 * k;
      p.up += 7 * k;
      p.hips(10 * b);
      p.leg("FL", {.ahead = 0.24 * b, .tip = -6 * b}).leg("FR", {.ahead = 0.14 * b, .tip = -6 * b}).leg("HL", {.out = 0.06 * b, .ahead = 0.3 * b}).leg("HR", {.out = 0.06 * b, .ahead = 0.2 * b});
      level(p, a, 0.8 * (1 - ramp(t, 0.1, 0.5)));
      p.neck({.up = 12 * hold(t, 0.12, 0.4, 0.6, 1.2)}).head({.up = -7 * hold(t, 0.12, 0.4, 0.6, 1.1), .left = 9 * hold(t, 0.8, 1.05, 1.1, 1.45)});
      p.ears({.back = 30 * (1 - ramp(t, 0.5, 1))});
      p.tail({.up = 20 * b});
      p.jaw(8 * hold(t, 0.1, 0.3, 0.6, 1));
    }, {.into = "Idle", .marks = {{"stop", 0.65}}})},
    {"HornToss", act("Toss with the horn", "fight", 1.5, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // down under it, a set of the feet, and up with the whole forehand behind the horn
      const double w = hold(t, 0.02, 0.42, 0.5, 0.66), s = keys(t, {{0.5, 0}, {0.74, 1.08}, {0.9, 1}, {1.4, 0}}), up = clamp(s, 0, 1);
      p.y += -0.1 * w + 0.01 * s;
      p.z += -0.05 * w + 0.12 * s;
      p.up += -3 * w + 8 * s;
      p.hips(6 * w);
      level(p, a, 0.75 * w);
      p.neck({.up = 24 * s, .left = -7 * w + 10 * s}).head({.up = -5 * w + 33 * s, .tilt = 7 * w - 9 * s});
      p.leg("FL", {.out = 0.05 * w, .up = 0.07 * hold(t, 0.62, 0.74, 0.8, 0.95), .ahead = 0.1 * up, .flex = 26 * hold(t, 0.62, 0.74, 0.8, 0.95)}).leg("FR", {.out = 0.05 * w, .up = 0.04 * hold(t, 0.65, 0.76, 0.8, 0.92), .ahead = 0.04 * up});
      p.leg("H", {.ahead = 0.05 * w, .tip = 18 * up});
      p.tail({.up = 44 * up, .curl = 26 * up});
      p.ears({.back = 32 * max(w, up)});
      p.jaw(9 * up);
      p.blink(0.6 * hold(t, 0.52, 0.62, 0.76, 0.95));
    }, {.marks = {{"under", 0.5}, {"toss", 0.7}}})},
    {"PawGround", act("Scrape the ground", "tricks", 2.8, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // two with the left forefoot, two with the right
      const double l = hold(t, 0, 0.12, 1.25, 1.4), r = hold(t, 1.4, 1.55, 2.65, 2.8);
      lean(p, -1.2 * l + 1.2 * r);
      scrape(p, "FL", t / 0.7, l);
      scrape(p, "FR", t / 0.7, r);
      p.neck({.up = -9, .left = 4 * (r - l)}).head({.up = 3 * wave(u * 4), .left = 4 * (r - l)});
      p.look(0, -14);
      radar(p, u, 0.6);
      p.tail({.up = 20 + 10 * wave(u * 2), .curl = 16});
      p.breathe(u * 3);
      p.blink(blinks(t, 0.6, 2));
    }, {.marks = {{"scrape", 0.35}}})},
    {"RubHorn", act("Hone the horn on the ground", "tricks", 3, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double legs = a.body["legs"], tuck = min(1.0, pow(legs / a.body["head"], 1.6));  // a big head on short legs has less room under it
      p.y -= 0.05 - 0.14 * (1 - tuck) + 0.16 * max(0.0, legs - 1.05);
      p.shift("FL", {.ahead = 0.12});
      p.shift("FR", {.ahead = -0.07});
      const double go = wave(u * 3), side = wave(u);
      // the horn lies along the ground: the nose is tucked right in, and the shoulders push
      p.muzzle = {.k = 1, .y = 0.2 + 0.02 * wave(u * 3 + 0.25), .pitch = -58 * tuck};
      p.z += 0.045 * go;
      p.up += 1.2 * wave(u * 3 + 0.2);
      p.neck({.up = 36 * (1 - tuck), .left = 6 * side}).head({.left = 5 * go, .tilt = 13 * side + 6 * go});
      p.ears({.back = 16 + 6 * wave(u * 6)});
      p.tail({.up = 14, .wave = 8, .at = u * 2});
      p.blink(max(0.35, blinks(t, 1.1, 2.4)));
      p.breathe(u * 2);
    }, {})},
    // the head thrown up and the upper lip rolled back, to taste what is on the air
    {"Flehmen", act("Taste the air", "tricks", 3.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double d = hold(t, 0, 0.5, 0.7, 1.1), k = hold(t, 0.9, 1.5, 2.6, 3.3);
      p.neck({.up = -8 * d + 22 * k, .left = 4 * k * wave(t * 0.5)}).head({.up = -4 * d + 27 * k + 1.6 * k * wave(t * 3)});
      p.up += 3 * k;
      p.jaw(12 * k);
      p.look(0, 10 * k);
      p.ears({.back = 18 * k, .out = 8 * k});
      p.tail({.up = 18 * k, .curl = 20 * k});
      p.breathe(t * 1.5, 0.7);
      p.blink(max(0.72 * k, blinks(t, 0.4)));
    }, {})},
    {"Browse", act("Pick leaves off a bush", "eat", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // it reaches, hooks a twig in with its lip, bites it through, pulls, chews
      const double r = hold(t, 0.1, 0.7, 1.15, 1.6), tug = hold(t, 1, 1.15, 1.2, 1.55), chew = hold(t, 1.7, 2, 3.7, 4);
      p.neck({.up = 11 + 13 * r - 5 * tug, .left = 9 * wave(u) + 7 * tug}).head({.up = 9 + 15 * r - 9 * tug, .left = 6 * wave(u), .tilt = 9 * tug});
      p.z += 0.05 * r;
      p.leg("FL", {.ahead = 0.06});
      p.leg("FR", {.ahead = -0.07});
      p.jaw(17 * hold(t, 0.55, 0.8, 0.85, 1) + (4.5 + 4.5 * wave(t * 2)) * chew);
      p.head({.left = 2.5 * wave(t * 2 + 0.25) * chew});
      radar(p, u * 2, 0.6);
      wag(p, t, 9, 0.5);
      p.breathe(u * 2, 0.6);
      p.blink(blinks(t, 1.1, 2.9));
    }, {.marks = {{"bite", 1}}})},
    {"WallowDown", act("Into the mud", "tricks", 2.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      lie(p, ramp(t, 0.2, 1.4));
      p.up -= 6 * hold(t, 0, 0.6, 0.65, 1.4);
      const double k = keys(t, {{1.35, 0}, {2.4, 1.02}, {2.6, 1}});
      if (k > 0) roll(p, k, 0, 0), p.lie = max(p.lie, ramp(t, 0.2, 1.4));
      wallow(p, a, clamp(k, 0, 1), 0);
    }, {.into = "Wallow"})},
    {"Wallow", act("Wallow", "tricks", 5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      roll(p, 1, u * 2, 1);
      wallow(p, a, 1, u);
      p.breathe(u * 3, 1.2);
      p.blink(max(0.5 + 0.2 * wave(u), blinks(t, 1.4, 3.6)));
    }, {})},
    {"WallowUp", act("Out of the mud", "tricks", 2.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = 1 - keys(t, {{0.1, 0}, {1.05, 1.03}, {1.25, 1}}), l = 1 - ramp(t, 0.95, 2.2);
      lie(p, l);
      if (k > 0.001) roll(p, k, 0, 0), p.lie = max(p.lie, l);
      wallow(p, a, clamp(k, 0, 1), 0);
      p.up += 9 * hold(t, 1, 1.5, 1.55, 2.2);
      p.level(0.4);
    }, {.into = "Idle"})},
  };
}
/** All of them, the plan's as well, with the chin kept off the ground. */
OwnClips clips() {
  OwnClips all;
  for (const auto& [name, clip] : QUADRUPED()) all.emplace_back(name, clip);
  for (const OwnClips& own : {fights({"Jab", "Butt", "Charge"}), going(), tricks()}) for (const auto& [name, clip] : own) {
    if (auto* there = all.find(name)) *there = clip;
    else all.emplace_back(name, clip);
  }
  for (auto& [name, clip] : all) if (clip && name != "Stand") clip = clip->with({.fn = [fn = clip->fn](APose& p, double t, double u, const A& a) { fn(p, t, u, a); clear(p, a); }});
  return all;
}

// ---- what it wears ------------------------------------------------------------------------------------------------------------------------------
/** How far cloth and leather lie out over a winter coat. */
double puff(const Kit& k) { const double hair = k.b("hair"); return hair > 0.45 ? 0.03 * hair : 0; }
Vec3 raised(const RingPoint& q, double d) { return q.p.clone().addScaledVector(q.n, d); }
/** The place on a strap (`Kit.strap`) a share of the way round: under 0 the other way. */
const RingPoint& pick(const List<RingPoint>& s, double f) { const int n = static_cast<int>(s.size()); return s[(static_cast<int>(round(f * n)) + n) % n]; }
/** The middle line of the trunk for what lies over the back, from the rump (0) to the shoulders (1). */
List<V3> over(Kit& k, double from, double to) {
  constexpr int n = 7;
  const double z0 = k.j("Hips")[2] - 0.08, z1 = k.j("Chest")[2] + 0.08, by = k.j("Body")[1] - 0.06;
  return filled(n, [&](int i) -> V3 {
    const double z = lerp(z0, z1, lerp(from, to, double(i) / (n - 1)));
    const auto top = k.flesh.hit({0, by, z}, {0, 1, 0}, 2, true);
    const auto low = k.flesh.hit({0, by, z}, {0, -1, 0}, 2, true);
    return {0, top && low ? top->y * 0.55 + low->y * 0.45 : by, z};
  });
}
/** The skin right over the middle line. */
RingPoint ridge(Kit& k, double z, double off) {
  const Vec3 p = k.flesh.hit({0, k.j("Body")[1] - 0.05, z}, {0, 1, 0}, 2, true).value_or(Vec3(0, 0.6, z));
  Vec3 n = k.flesh.normal(p, {}, true);
  n.x = 0;
  n.normalize();
  return {p.clone().addScaledVector(n, off), n};
}
/** A thing made along +Y, stood on a place the way its normal goes. */
Mat4 stood(const RingPoint& q) {
  Vec3 z = Vec3(0, 0, 1).addScaledVector(q.n, -q.n.z);
  if (z.lengthSq() < 0.05) z.set(0, 1, 0).addScaledVector(q.n, -q.n.y);
  z.normalize();
  return Mat4().makeBasis(Vec3().crossVectors(q.n, z), q.n, z).setPosition(q.p);
}
/** An iron spike on a round plate with a rolled edge. `back` leans it toward the tail. */
void thorn(Kit& k, const RingPoint& q, double len, double r, const Skin& skin, double back = 0.12) {
  lathe(k.sink("iron"), animals::turned({{0.001, r * 0.42}, {r * 0.55, r * 0.4}, {r * 1.05, r * 0.24}, {r * 1.42, r * 0.2}, {r * 1.5, r * 0.05}, {r * 1.42, -r * 0.12}}), stood(q), skin, {.cols = k.n(12)});
  const Vec3 d = q.n.clone().add(Vec3(0, 0.12, -back)).normalize();
  k.spike("spike", {raised(q, r * 0.25), raised(q, r * 0.25 + len * 0.5).addScaledVector(d, len * 0.02), raised(q, r * 0.25 + len * 0.45).addScaledVector(d, len * 0.55)}, r * 0.92, skin, {.tip = 0.05, .cols = k.n(8), .steps = 5});
}
/** An iron ring lying on the skin. */
void hoop(Kit& k, std::string_view sink, const RingPoint& q, double r, double w, const Skin& skin) {
  const Mat4 M = stood(q);
  const Vec3 x = Vec3().setFromMatrixColumn(M, 0), z = Vec3().setFromMatrixColumn(M, 2);
  sweep(k.sink(sink), filled(14, [&](int i) -> Vec3 { const double a = (i / 14.0) * TAU; return q.p.clone().addScaledVector(x, cos(a) * r).addScaledVector(z, sin(a) * r); }), w, skin, {.closed = true, .cols = 6});
}
/** A strap laid over the skin from one place to another. */
void lash(Kit& k, std::string_view sink, const Vec3& a, const Vec3& b, double wide, double thick, double off) {
  constexpr int n = 6;
  List<Vec3> pts;
  Vec3 up;
  for (int i = 0; i <= n; i++) { const Onto g = k.flesh.onto(a.clone().lerp(b, double(i) / n), true); pts.push_back(raised({g.p, g.n}, off + thick)); up.add(g.n); }
  k.cord(sink, pts, Girth(thick, wide / 2), k.trunkAt, {.cols = 8, .up = up.normalize()});
}
/** A daisy: petals round a yellow button, facing `n`. */
void daisy(Kit& k, const Vec3& at, const Vec3& n, double r, const Skin& skin, double turn = 0) {
  const Vec3 x = Vec3(0, 1, 0).cross(n).normalize(), y = Vec3().crossVectors(n, x);
  for (int i = 0; i < 9; i++) {
    const double a = (i / 9.0) * TAU + turn;
    const Vec3 d = x.clone().multiplyScalar(cos(a)).addScaledVector(y, sin(a));
    k.lock(at.clone().addScaledVector(d, r * 0.22), d.clone().addScaledVector(n, 0.22), {.len = r * 0.82, .wide = r * 0.2, .thick = 0.28, .flat = Vec3().crossVectors(n, d), .skin = skin, .points = 3, .sink = "petal", .belly = 0.62});
  }
  ball(k.sink("button"), Mat4().makeBasis(x, n, y).scale(Vec3(r * 0.32, r * 0.2, r * 0.32)).setPosition(at.clone().addScaledVector(n, r * 0.06)), skin, {.rows = 5, .cols = 9});
}
/** One of the small birds that live on it: `peck` has it bent to its work, else it looks about. */
void bird(Kit& k, const RingPoint& q, const Vec3& ahead, double size, const Skin& skin, bool peck) {
  const Vec3 up = Vec3(0, 1, 0).lerp(q.n, 0.3).normalize(), z = ahead.clone().addScaledVector(up, -ahead.dot(up)).normalize(), x = Vec3().crossVectors(up, z);
  const Mat4 M = Mat4().makeBasis(x, up, z).scale(Vec3(size, size, size)).setPosition(q.p);
  const auto P = [&](double a, double b, double c) -> Vec3 { return Vec3(a, b, c).applyMatrix4(M); };
  const auto rot = [](double a) { return Mat4().makeRotationX(a * DEG); };
  const auto egg = [&](std::string_view sink, const V3& c, const V3& r, double tilt) { ball(k.sink(sink), M.clone().multiply(Mat4().makeTranslation(c[0], c[1], c[2])).multiply(rot(tilt)).scale(Vec3(r)), skin, {.rows = 8, .cols = k.n(12)}); };
  const double tilt = peck ? 12 : -28;
  const V3 head = peck ? V3{0.02, 0.33, 0.43} : V3{0, 0.76, 0.23};
  for (const int s : {1, -1}) {
    k.cord("leg", {P(0.09 * s, 0.34, 0), P(0.1 * s, 0.16, -0.035), P(0.11 * s, 0.015, 0.03)}, size * 0.02, skin, {.cols = 5});
    for (const int a : {-28, 0, 28, 180}) k.cord("leg", {P(0.11 * s, 0.02, 0.03), P(0.11 * s + sin(a * DEG) * 0.06, 0.03, 0.03 + cos(a * DEG) * 0.06), P(0.11 * s + sin(a * DEG) * 0.12, 0, 0.03 + cos(a * DEG) * 0.12)}, size * 0.014, skin, {.cols = 5});
  }
  egg("feather", {0, 0.43, -0.02}, {0.185, 0.19, 0.34}, tilt);
  egg("belly", {0, 0.4, 0.045}, {0.172, 0.175, 0.28}, tilt);
  // the neck, the head, and the thick bill with a yellow root
  k.spike("feather", {P(0, 0.48, 0.12), P(0, lerp(0.5, head[1], 0.6), lerp(0.18, head[2], 0.55)), P(head[0], head[1], head[2])}, size * 0.155, skin, {.tip = 0.82, .cols = k.n(10), .steps = 5});
  egg("feather", head, {0.135, 0.13, 0.15}, peck ? 40 : 0);
  const V3 d = peck ? V3{0.0, -0.8, 0.6} : V3{0, -0.12, 1};
  const auto B = [&](double f, double h = 0) { return P(head[0] + d[0] * f, head[1] + d[1] * f + h * d[2], head[2] + d[2] * f - h * d[1]); };
  k.spike("yellow", {B(0.08), B(0.13), B(0.19)}, size * 0.075, skin, {.tip = 0.72, .cols = 7, .steps = 3});
  k.spike("bill", {B(0.165), B(0.25, 0.012), B(0.33, -0.012)}, size * 0.056, skin, {.tip = 0.28, .cols = 7, .steps = 4});
  for (const int s : {1, -1}) {
    const Vec3 e = P(head[0] + 0.108 * s, head[1] + 0.035 * (peck ? 0.9 : 1), head[2] + 0.06 * (peck ? 1.2 : 1));
    k.bead("yellow", e, size * 0.042, skin, {.rows = 6, .cols = 9});
    k.bead("eye", e.clone().addScaledVector(x, s * size * 0.02).addScaledVector(z, size * 0.01), size * 0.03, skin, {.rows = 5, .cols = 8});
  }
  // folded wings, long feathers crossed over the tail
  const auto back = [&](double rise, double out) -> Vec3 { return z.clone().multiplyScalar(-1).addScaledVector(up, rise).addScaledVector(x, out); };
  for (const int s : {1, -1}) {
    ball(k.sink("wing"), M.clone().multiply(Mat4().makeTranslation(0.155 * s, 0.46, -0.05)).multiply(rot(tilt + 6)).multiply(Mat4().makeRotationY(-8 * s * DEG)).scale(Vec3(0.055, 0.135, 0.27)), skin, {.rows = 7, .cols = k.n(10)});
    for (int i = 0; i < 4; i++) k.lock(P(0.165 * s, 0.4 + 0.035 * i - (peck ? 0 : 0.03), -0.12), back((peck ? 0.12 : -0.5) + 0.05 * i, -s * 0.24), {.len = size * (0.42 - 0.05 * i), .wide = size * 0.05, .thick = 0.4, .flat = up, .skin = skin, .points = 3, .sink = "wing"});
  }
  for (int i = -2; i <= 2; i++) k.lock(P(0.03 * i, peck ? 0.4 : 0.3, -0.24), back(peck ? 0.16 : -0.55, 0.09 * i), {.len = size * (0.46 - 0.03 * abs(i)), .wide = size * 0.042, .thick = 0.3, .flat = x, .skin = skin, .points = 3, .sink = i % 2 ? "wing" : "feather", .belly = 0.7});
}

void harness(Kit& k) {
  const Anchor g = k.need("girth");
  const double r = g.r, up = puff(k), t = r * 0.06, W = r * 0.27, z2 = k.j("Hips")[2] + 0.13, by = k.j("Body")[1];
  const V3 n1 = k.j("Neck1");
  const auto& skin = k.trunkAt;
  const auto band = [&](const V3& c, const V3& n, double w) {
    const List<RingPoint> s = k.strap("strap", c, n, {.wide = w, .thick = t, .off = t * 0.5 + up});
    const Vec3 z = Vec3(n).normalize();
    for (const int e : {-1, 1}) sweep(k.sink("edge"), mapped(s, [&](const RingPoint& q) -> Vec3 { return q.p.clone().addScaledVector(z, (e * w) / 2); }), t * 0.55, [&](const Vec3&, double f) { return skin(pick(s, f).p); }, {.closed = true, .cols = 5});
    // rivets along either side of it
    for (const double e : {w * 0.33, -w * 0.33}) {
      const Vec3 dz = z.clone().multiplyScalar(e);
      for (int i = 0; i < 26; i++) { const RingPoint& q = pick(s, i / 26.0); k.bead("iron", q.p.clone().add(dz), t * 0.42, skin(q.p), {.rows = 4, .cols = 6}); }
    }
    return s;
  };
  const List<RingPoint> A = band({0, g.at.y, g.at.z - 0.004}, {0, 0, 1}, W), B = band({0, by - 0.05, z2}, {0, 0, 1}, W * 0.9), C = band({0, n1[1] - 0.03, n1[2] - 0.035}, {0, 0.3, 1}, W * 0.9);
  // the strap along the spine, and the ones over the shoulder and along the flank
  const double from = B[0].p.z, to = C[0].p.z;
  k.cord("strap", filled(13, [&](int i) { return ridge(k, lerp(from, to, i / 12.0), t * 1.3 + up).p; }), Girth(t * 0.6, W * 0.42), skin, {.cols = 8, .up = Vec3(0, 1, 0)});
  const auto tie = [&](const RingPoint& p, const RingPoint& q) { lash(k, "strap", p.p, q.p, W * 0.62, t * 0.6, t * 1.1 + up); };
  struct Thorn { const List<RingPoint>& ring; double f, z; };
  const Thorn thorns[]{{A, 0.085, 1}, {A, 0.165, 0.85}, {B, 0.085, 0.95}, {B, 0.165, 0.8}, {C, 0.09, 0.95}, {C, 0.36, 0.8}, {C, 0.43, 0.8}};
  for (const int s : {1, -1}) {
    for (const V2& e : {V2{0.2, 0.17}, V2{0.3, 0.32}}) tie(pick(C, s * e[0]), pick(A, s * e[1]));
    const RingPoint &p = pick(A, s * 0.24), &q = pick(B, s * 0.23);
    tie(p, q);
    for (const RingPoint* e : {&p, &q, &pick(C, s * 0.2)}) {
      const RingPoint at{raised(*e, t * 1.1), e->n};
      hoop(k, "iron", at, W * 0.4, t * 0.42, skin(e->p));
      k.bead("iron", at.p, t * 0.7, skin(e->p), {.rows = 5, .cols = 8});
    }
    for (const RingPoint* e : {&pick(A, s * 0.36), &pick(B, s * 0.34)}) buckle(k, "buckle", {raised(*e, t * 0.4), e->n}, W * 1.25, Vec3(0, 0, 1), skin(e->p));
    for (const Thorn& e : thorns) { const RingPoint& at = pick(e.ring, s * e.f); thorn(k, at, r * 0.36 * e.z, r * 0.1 * e.z, skin(at.p)); }
  }
  for (const V2& e : {V2{0, 0.95}, V2{0.25, 0.8}, V2{0.5, 0.85}, V2{0.72, 1.25}, V2{0.88, 1.15}, V2{1, 1}}) { const RingPoint q = ridge(k, lerp(from, to, e[0]), t * 1.8 + up); thorn(k, q, r * 0.46 * e[1], r * 0.115 * e[1], skin(q.p), 0.3); }
}

void birds(Kit& k) {
  const double up = puff(k) * 0.7, size = 0.105 * (0.6 + 0.4 / max(0.6, k.b("bulk")));
  const RingPoint a = ridge(k, k.j("Neck1")[2] - 0.03, up), b = ridge(k, k.j("Hips")[2] + 0.015, up);
  bird(k, a, Vec3(0.35, 0, 1), size, k.trunkAt(a.p), false);
  bird(k, b, Vec3(0.9, 0, 0.35), size * 0.94, k.trunkAt(b.p), true);
}

void saddle(Kit& k) {
  const Anchor a = k.need("saddle"), g = k.need("girth");
  const double r = a.r, up = puff(k), t = r * 0.055, back = k.j("Hips")[2] + 0.075;
  const List<V3> line = over(k, 0.28, 0.8);
  const double mid = line[4][2] - 0.004;
  const Skin skin = k.on(a.bone);
  k.cover("pad", line, {.reach = r * 1.55, .off = t * 0.4 + up, .thick = t, .rows = 14, .cols = 26, .flare = 0.08, .hem = "trim"});
  k.cover("leather", over(k, 0.5, 0.78), {.reach = [&](double f) { return r * (1.2 + 0.25 * sin(PI * f)); }, .off = t * 1.5 + up, .thick = t * 0.7, .rows = 9, .cols = 24, .flare = 0.1, .hem = "dark"});
  // the seat: hollow in the middle, a horn before and a high cantle behind
  const double top = ridge(k, mid, t * 2 + up).p.y, L = r * 0.62;
  const auto S = [&](double x, double y, double z) { return Vec3(x * r, top + y * r, mid + z * L); };
  k.bead("leather", S(0, 0.08, 0), {r * 0.44, r * 0.13, L}, skin, {.rows = 10, .cols = 22, .warp = [](Vec3& p) {
    const double h = p.z < 0 ? 2.5 * pow(-p.z, 3) : 1.7 * pow(p.z, 4);
    p.x *= 1 - 0.22 * max(0.0, p.z);
    p.y = p.y * (p.y > 0 ? 1 : 0.5) + (p.y > -0.2 ? h : h * 0.4) - 0.9 * p.x * p.x * (p.y > 0 ? 1 : 1.4);
  }});
  k.cord("dark", {S(-0.34, 0.22, -0.86), S(-0.19, 0.4, -0.95), S(0, 0.46, -0.98), S(0.19, 0.4, -0.95), S(0.34, 0.22, -0.86)}, r * 0.05, skin);
  k.spike("dark", {S(0, 0.2, 0.84), S(0, 0.36, 0.92), S(0, 0.46, 0.98)}, r * 0.07, skin, {.tip = 0.8, .steps = 4});
  k.bead("dark", S(0, 0.5, 1.0), {r * 0.1, r * 0.055, r * 0.1}, skin);
  k.anchor("rider", {.bone = a.bone, .at = S(0, 0.22, 0), .r = r * 0.44});
  const List<RingPoint> s = k.strap("dark", {0, g.at.y, g.at.z - 0.002}, {0, 0, 1}, {.wide = r * 0.2, .thick = t * 0.9, .off = t * 2.4 + up});
  const double roll = back + 0.008, ry = ridge(k, roll, t * 1.2 + up).p.y + r * 0.17;
  for (const int q : {1, -1}) {
    /** How far out the flank is at a height and a length. */
    const auto flank = [&](double y, double z) { return abs(k.flesh.hit({0, y, z}, {double(q), 0, 0}, 2, true)->x); };
    const RingPoint& e = pick(s, q > 0 ? 0.36 : 0.64);
    buckle(k, "buckle", e, r * 0.24, Vec3(0, 1, 0), k.trunkAt(e.p));
    // stirrup: a leather over the flap, an iron at the end of it
    const double side = flank(a.at.y - r * 0.85, mid + 0.006) + t * 3.6 + up, y0 = a.at.y - r * 0.12, x0 = flank(y0 - r * 0.25, mid) + t * 3 + up, low = a.at.y - r * 1.12, I = r * 0.15;
    k.cord("dark", {Vec3(q * x0 * 0.82, y0 + r * 0.02, mid), Vec3(q * x0, y0 - r * 0.25, mid + 0.003), Vec3(q * side, low + I, mid + 0.006)}, Girth(t * 0.5, r * 0.06), skin, {.cols = 6, .up = Vec3(q, 0.2, 0)});
    k.bead("buckle", Vec3(q * (x0 + t), y0 - r * 0.3, mid + 0.003), {t * 0.6, r * 0.07, r * 0.08}, skin, {.rows = 5, .cols = 8});
    sweep(k.sink("iron"), mapped(List<V2>{{0, 1}, {0.6, 0.75}, {0.92, 0.1}, {0.95, -0.72}, {0, -0.82}, {-0.95, -0.72}, {-0.92, 0.1}, {-0.6, 0.75}}, [&](const V2& p) { return Vec3(q * (side + 0.002), low + p[1] * I, mid + 0.006 + p[0] * I); }), r * 0.024, skin, {.closed = true, .cols = 6});
    box(k.sink("iron"), Mat4().makeTranslation(q * (side + 0.002), low - 0.8 * I, mid + 0.006), {r * 0.12, r * 0.035, I * 1.75}, skin);
    // a bag behind it: a soft box, a flap, a strap with a buckle
    const double bz = back + 0.004, bx = flank(a.at.y - r * 0.6, bz) + r * 0.14 + up;
    const Vec3 bc(q * bx, a.at.y - r * 0.66, bz), out(q, 0, 0);
    const Skin hips = k.trunkAt(Vec3(q * bx * 0.8, bc.y, bz));
    const auto soft = [](Vec3& v) { const double m = either(max(abs(v.x), max(abs(v.y), abs(v.z))), 1); v.multiplyScalar(lerp(1, 1 / m, 0.6)); };
    const auto bag = [&](double x, double y) -> Vec3 { return bc.clone().add(Vec3(x, y, 0)); };
    k.bead("bag", bc, {r * 0.135, r * 0.29, r * 0.31}, hips, {.rows = 10, .cols = 16, .warp = soft});
    k.bead("dark", bag(q * r * 0.03, r * 0.15), {r * 0.135, r * 0.165, r * 0.325}, hips, {.rows = 8, .cols = 16, .warp = soft});
    const RingPoint bf{bag(q * r * 0.185, -r * 0.05), out};
    k.cord("leather", {bag(q * r * 0.17, r * 0.16), bf.p, bag(q * r * 0.15, -r * 0.18)}, Girth(t * 0.4, r * 0.04), hips, {.cols = 6, .up = out});
    buckle(k, "buckle", bf, r * 0.11, Vec3(0, 1, 0), hips);
    k.cord("dark", {bag(0, r * 0.26), Vec3(q * bx * 0.62, ry - r * 0.12, bz), Vec3(0, ry - r * 0.12, bz)}, Girth(t * 0.5, r * 0.055), hips, {.cols = 6, .up = Vec3(q * 0.5, 1, 0)});
  }
  const Skin rs = k.trunkAt(Vec3(0, ry - r * 0.2, roll));
  const double R = r * 0.155;
  k.spike("roll", {Vec3(-r * 0.66, ry - r * 0.05, roll), Vec3(0, ry + r * 0.02, roll), Vec3(r * 0.66, ry - r * 0.05, roll)}, R, rs, {.tip = 1, .cols = 14, .steps = 8});
  struct Disc { double q; const char* col; };
  for (const int e : {-1, 1}) for (const Disc& d : {Disc{0.98, "dark"}, Disc{0.66, "roll"}, Disc{0.34, "dark"}}) k.bead(d.col, Vec3(e * r * (0.665 + 0.006 * (1 - d.q)), ry - r * 0.05, roll), {r * 0.012 + r * 0.02 * (1 - d.q), R * d.q, R * d.q}, rs, {.rows = 5, .cols = 14});
  for (const double x : {-0.36, 0.36}) sweep(k.sink("dark"), filled(14, [&](int i) { const double q = (i / 14.0) * TAU; return Vec3(x * r, ry - r * 0.01 + cos(q) * R * 1.08, roll + sin(q) * R * 1.08); }), Girth(r * 0.016, r * 0.04), rs, {.closed = true, .cols = 6});
}

void horncaps(Kit& k) {
  const Skin skin = k.on("Head");
  const double hs = chartOf(k.traits).hs, e = 0.0024 * hs;
  const Vec3 X(1, 0, 0);
  List<Vec3> hooks;
  for (const Horn& o : hornsOf(k.traits)) {
    if (o.len <= 0.05) continue;
    const HornShape h = shapeOf(k, o);
    const double big = o.r / 0.036;
    /** The way out there, before the horn or behind it. */
    const auto fore = [&](double v) -> Vec3 { return Vec3().crossVectors(h.way(v), X).normalize(); };
    // along the horn: from, to, with so much over it, and how it tapers past its point
    const auto sleeve = [&](std::string_view sink, double a, double b, auto lift, int n) {
      Floats P(size_t(n + 1) * 18 * 3), H(P.size());
      for (int i = 0; i <= n; i++) {
        const double f = double(i) / n, v = lerp(a, b, f), R = h.wide(v) * 1.03 + lift(f);
        const Vec3 p = h.c(v), u = fore(v);
        for (int j = 0; j < 18; j++) {
          const double q = (j / 18.0) * TAU, dx = cos(q), dy = sin(q);
          const int m = (i * 18 + j) * 3;
          Vec3(p.x + dx * (R * h.flat(v) + (1 - h.flat(v)) * lift(f)), p.y + u.y * dy * (R * 1.16), p.z + u.z * dy * (R * 1.16)).toArray(P, m);
          Vec3(dx, u.y * dy, u.z * dy).toArray(H, m);
        }
      }
      addGrid(k.sink(sink), n + 1, 18, P, [&](int, int) -> const Skin& { return skin; }, {.closed = true, .hint = &H});
    };
    const auto rim = [&](double f) { return 1.6 * (e * (f < 0.12 || f > 0.88 ? 0.2 : 1)); };
    sleeve("iron", 0.2, 0.3, rim, 8);
    sleeve("iron", 0.47, 0.6, rim, 8);
    sleeve("spike", 0.58, 0.985, [&](double f) { return e * (0.8 + 0.5 * sin(PI * f)); }, 9);
    // two splints that join the bands to the cap, and rivets
    for (const int s : {1, -1}) k.cord("iron", mapped(Doubles{0.26, 0.4, 0.62}, [&](double v) -> Vec3 { return h.c(v).add(Vec3(s * (h.wide(v) * h.flat(v) * 1.04 + e * 0.6), 0, 0)); }), Girth(0.0022 * hs, 0.0068 * hs * big), skin, {.cols = 6, .up = Vec3(s, 0, 0)});
    const Vec3 end = h.c(1), d = h.way(0.97);
    const double t = o.len * hs * 0.16;
    k.spike("spike", {h.c(0.94), end.clone().addScaledVector(d, t * 0.35), end.clone().addScaledVector(d, t)}, h.wide(0.93) * 1.08 + e, skin, {.cols = 10, .steps = 4});
    for (const double v : {0.25, 0.535}) for (int i = 0; i < 6; i++) {
      const double q = (i / 6.0) * TAU, R = h.wide(v) * 1.03 + e * 1.7;
      k.bead("brass", h.c(v).add(Vec3(cos(q) * R * h.flat(v), 0, 0)).addScaledVector(fore(v), sin(q) * R * 1.16), 0.0032 * hs * big, skin, {.rows = 4, .cols = 6});
    }
    hooks.push_back(h.c(0.25).addScaledVector(fore(0.25), (hooks.empty() ? 1 : -1) * -(h.wide(0.25) * 1.16 + e * 2)));
  }
  // the chain hangs from the back of the first band to the front of the second
  if (hooks.size() < 2) return;
  const Vec3 &a = hooks[0], &b = hooks[1], d = b.clone().sub(a).normalize();
  constexpr int n = 7;
  for (int i = 0; i <= n; i++) {
    const double f = double(i) / n;
    const Vec3 p = a.clone().lerp(b, f).add(Vec3(0, -sin(PI * f) * 0.012 * hs, 0)), x = i % 2 ? X : Vec3().crossVectors(d, X).normalize();
    sweep(k.sink("brass"), filled(8, [&](int j) -> Vec3 { const double q = (j / 8.0) * TAU; return p.clone().addScaledVector(d, cos(q) * 0.0085 * hs).addScaledVector(x, sin(q) * 0.0052 * hs); }), 0.0017 * hs, skin, {.closed = true, .cols = 5});
  }
}

void daisies(Kit& k) {
  const Chart& m = chartOf(k.traits);
  const double hs = m.hs, lift = puff(k) * 0.55;
  const Skin skin = k.on("Head");
  const bool brow = k.opt("horns") == "brow";
  const Vec3 c(m.H(0, 0.0, brow ? 0.012 : 0.03));
  constexpr int n = 13;
  const auto at = [&](double f) -> RingPoint {
    const double a = f * TAU;
    const Vec3 d = Vec3(cos(a) * 0.07, 0, 0).addScaledVector(UP, 0.115 - 0.05 * abs(cos(a))).addScaledVector(ALONG, sin(a) * (brow ? 0.034 : 0.056)), p = k.flesh.hit(c, d, 1, false).value_or(c.clone().addScaledVector(d, hs)), out = k.flesh.normal(p.x, p.y, p.z);
    return {p.clone().addScaledVector(out, 0.005 * hs + lift), out};
  };
  const List<RingPoint> ring = filled(40, [&](int i) { return at(i / 40.0); });
  for (const int o : {0, 1}) sweep(k.sink("vine"), mapped(ring, [&](const RingPoint& q, int i) -> Vec3 { const double a = i * 1.26 + o * 3.1; return raised(q, sin(a) * 0.0028 * hs).addScaledVector(ALONG, cos(a) * 0.0028 * hs); }), 0.0026 * hs, skin, {.closed = true, .cols = 5});
  for (int i = 0; i < n; i++) {
    const RingPoint q = at((i + 0.15 * hash(i)) / n), g = at((i + 0.5) / n);
    daisy(k, raised(q, 0.004 * hs), q.n.clone().addScaledVector(UP, 0.25).normalize(), 0.0185 * hs * (0.85 + 0.35 * hash(i + 4)), skin, i);
    const Vec3 side = Vec3().crossVectors(g.n, ring[(i * 3 + 1) % 40].p.clone().sub(c).normalize());
    for (const int s : {1, -1}) k.lock(g.p, side.clone().multiplyScalar(s).addScaledVector(g.n, 0.5).addScaledVector(ALONG, 0.5 * s), {.len = 0.027 * hs, .wide = 0.0068 * hs, .thick = 0.2, .flat = ALONG, .skin = skin, .points = 3, .sink = "leaf", .belly = 0.45});
  }
  const List<Horn> horns = hornsOf(k.traits);
  if (horns.empty()) return;
  const HornShape h = shapeOf(k, horns[0]);
  constexpr double v = 0.16;
  const Vec3 p = h.c(v).add(Vec3(h.wide(v) * h.flat(v) * 0.92, 0, 0)).addScaledVector(ALONG, h.wide(v) * 0.35);
  daisy(k, p.clone().add(Vec3(0.003 * hs, 0, 0)), Vec3(0.92, 0.1, 0.42).normalize(), 0.021 * hs, skin);
  k.lock(p, {0.3, -0.8, 0.2}, {.len = 0.026 * hs, .wide = 0.0065 * hs, .thick = 0.2, .skin = skin, .points = 3, .sink = "leaf"});
}

void bell(Kit& k) {
  const Anchor a = k.need("neck");
  const double r = a.r, up = puff(k), t = r * 0.075, W = r * 0.34, R = r * 0.3;
  const Vec3& z = a.ahead;
  const List<RingPoint> s = k.strap("strap", a.at, z, {.wide = W, .thick = t, .off = t * 0.4 + up, .skin = k.skinAt});
  for (const int e : {-1, 1}) sweep(k.sink("braid"), mapped(s, [&](const RingPoint& q) -> Vec3 { return q.p.clone().addScaledVector(z, e * W * 0.42).addScaledVector(q.n, t * 0.1); }), r * 0.035, [&](const Vec3&, double f) { return k.skinAt(pick(s, f).p); }, {.closed = true, .cols = 6});
  for (int i = 0; i < 18; i++) { const RingPoint& q = pick(s, i / 18.0); ball(k.sink("iron"), stood(q).scale(Vec3(r * 0.055, r * 0.035, r * 0.055)), k.skinAt(q.p), {.rows = 5, .cols = 8}); }
  const RingPoint &b = pick(s, 0.3), &low = pick(s, 0.5);
  buckle(k, "iron", {raised(b, t * 0.3), b.n}, W * 1.05, Vec3().crossVectors(z, b.n), k.skinAt(b.p));
  const Skin skin = k.skinAt(low.p);
  const Vec3 top = raised(low, t).add(Vec3(0, -r * 0.13, 0));
  hoop(k, "iron", {low.p.clone().add(Vec3(0, -r * 0.05, 0)), Vec3(1, 0, 0)}, r * 0.1, r * 0.024, skin);
  const Mat4 M = Mat4().makeTranslation(top.x, top.y, top.z).multiply(Mat4().makeRotationX(-0.06));
  const auto sized = [&](const List<V2>& line) { return mapped(line, [&](const V2& p) -> V2 { return {p[0] * R, p[1] * R}; }); };
  const auto hung = [&](double y) -> Vec3 { return Vec3(0, y * R, 0).applyMatrix4(M); };
  lathe(k.sink("bronze"), animals::turned(sized({{0.001, 0}, {0.34, -0.02}, {0.56, -0.16}, {0.66, -0.4}, {0.74, -0.86}, {0.86, -1.22}, {1.04, -1.46}, {1.08, -1.56}, {1.0, -1.6}, {0.9, -1.52}})), M, skin, {.cols = k.n(18)});
  lathe(k.sink("dark"), sized({{0.92, -1.5}, {0.7, -1.2}, {0.001, -1.1}}), M, skin, {.cols = k.n(16), .flip = true});
  for (const double y : {-0.5, -1.18}) sweep(k.sink("dark"), filled(18, [&](int i) -> Vec3 { const double q = (i / 18.0) * TAU, wide = y < -1 ? 0.86 : 0.7; return Vec3(cos(q) * R * wide, y * R, sin(q) * R * wide).applyMatrix4(M); }), R * 0.035, skin, {.closed = true, .cols = 5});
  k.cord("dark", {hung(-1.0), hung(-1.4), hung(-1.68)}, R * 0.06, skin);
  k.bead("dark", hung(-1.72), R * 0.18, skin);
}

void guards(Kit& k) {
  const double R = 0.046 * (0.7 + 0.35 * k.b("bulk")), up = puff(k) * 0.4, H = R * 0.95;
  k.sides([&](int, const Str& side) {
    for (const bool fore : {true, false}) {
      const Str bone = side + (fore ? "Hand" : "Foot");
      const Vec3 p0(k.j(side + (fore ? "Paw" : "Toe"))), p1(k.j(bone));
      const double y = lerp(0.068, p1.y, 0.42), f = (y - p0.y) / (p1.y - p0.y);
      const Vec3 at(lerp(p0.x, p1.x, f), y, lerp(p0.z, p1.z, f) - 0.002), d = p1.clone().sub(p0).normalize().lerp(Vec3(0, 1, 0), 0.4).normalize();
      const Skin skin = k.on(bone);
      const List<RingPoint> s = k.strap("strap", at, d, {.wide = H, .thick = R * 0.11, .off = R * 0.05 + up, .limbs = true, .skin = [&] { return skin; }});
      const int n = static_cast<int>(s.size());
      for (const int q : {-1, 1}) sweep(k.sink("edge"), mapped(s, [&](const RingPoint& v) -> Vec3 { return v.p.clone().addScaledVector(d, (q * H) / 2); }), R * 0.075, skin, {.closed = true, .cols = 5});
      // the ring's middle row starts at the front or the back of a leg that stands upright: find the front
      int front = 0;
      for (int i = 0; i < n; i++) if (s[i].p.z - at.z > s[front].p.z - at.z) front = i;
      const int rear = (front + static_cast<int>(round(n / 2.0))) % n;
      for (const V2& e : {V2{0, 1}, V2{-0.13, 0.85}, V2{0.13, 0.85}}) thorn(k, s[(front + static_cast<int>(round(e[0] * n)) + n) % n], R * 0.42 * e[1], R * 0.18 * e[1], skin, 0);
      const RingPoint &l = s[(rear - 2 + n) % n], &r = s[(rear + 2) % n];
      const auto lace = [&](const RingPoint& q, const RingPoint& w, double h0, double h1) {
        k.cord("lace", {q.p.clone().addScaledVector(d, h0).addScaledVector(q.n, R * 0.04), q.p.clone().lerp(w.p, 0.5).addScaledVector(d, (h0 + h1) / 2).addScaledVector(q.n.clone().add(w.n).normalize(), R * 0.17), w.p.clone().addScaledVector(d, h1).addScaledVector(w.n, R * 0.04)}, R * 0.045, skin, {.cols = 5});
      };
      for (int i = 0; i < 4; i++) { const double h0 = lerp(-0.36, 0.16, i / 3.0) * H, h1 = h0 + 0.2 * H; lace(l, r, h0, h1); lace(r, l, h0, h1); }
    }
  });
}

void bow(Kit& k) {
  // (the first bone of the tail lies in the rump: it is tied where the tail comes free of it)
  const Vec3 p0(k.j("Tail2")), p1(k.j("Tail3")), c = p0.clone().lerp(p1, 0.35), d = p1.clone().sub(p0).normalize();
  const Skin skin = k.on("Tail2");
  Vec3 u = Vec3().crossVectors(Vec3(1, 0, 0), d).normalize();
  const double r = 0.019 + puff(k) * 0.4;
  if (u.z > 0) u.negate();
  sweep(k.sink("knot"), filled(16, [&](int i) -> Vec3 { const double a = (i / 16.0) * TAU; return c.clone().add(Vec3(cos(a) * r, 0, 0)).addScaledVector(u, sin(a) * r); }), Girth(0.0045, 0.0115), skin, {.closed = true, .cols = 6});
  const Vec3 o = c.clone().addScaledVector(u, r + 0.008);
  constexpr double S = 0.062;
  k.bead("knot", o, {0.0145, 0.0165, 0.0125}, skin, {.rows = 7, .cols = 10});
  const auto all = [&] { return skin; };
  for (const int s : {1, -1}) {
    // a loop, open to the side, and an end with a notch
    const auto at = [&](double x, double v, double h) -> Vec3 { return o.clone().add(Vec3(s * x * S, 0, 0)).addScaledVector(d, -v * S).addScaledVector(u, h * S); };
    sheet(k.sink("silk"), 5, 18, [&](double p, double q, Vec3& out) {
      const double g = p * TAU, x = 0.62 - 0.62 * cos(g), h = 0.2 * sin(g) * (0.6 + 0.4 * x), wide = lerp(0.1, 0.5, pow(x / 1.24, 0.8));
      out = at(x, (q - 0.5) * 2 * wide + 0.16 * x * x, h + 0.08 * x);
    }, all, [&](const Vec3& p) -> Vec3 { return p.clone().sub(at(0.62, 0.05, 0.04)); }, true);
    sheet(k.sink("silk"), 7, 4, [&](double p, double e, Vec3& out) {
      const double side = (p - 0.5) * 2;
      out = at(0.1 + 0.62 * e + side * 0.2 * (0.4 + 0.6 * e), -(0.12 + 1.35 * e + (e > 0.99 ? -0.16 * (1 - abs(side)) : 0)), 0.02 + 0.07 * sin(e * 5 + s) + 0.03 * cos(side * 2));
    }, all, [&](const Vec3&) { return u; });
  }
}

List<WearDef> wardrobe() {
  const ChannelLook IRON{"metal", "#7d8288"}, HIDE{"leather", "#5b3626"};
  return {
    {.id = "rhino-harness", .label = "Spiked harness", .about = "Three bands of thick leather joined along the spine, with iron plates and a spike wherever somebody might want to sit.", .slot = "body",
     .channels = {{"strap", HIDE}, {"edge", {"leather", "#3a2219"}}, {"iron", IRON}, {"spike", {"metal", "#b4b9bd"}}, {"buckle", {"metal", "#a8853f"}}},
     .build = harness},
    {.id = "rhino-birds", .label = "Birds on its back", .about = "Two small birds that ride along, pick ticks, and shout when somebody comes.", .slot = "back",
     .channels = {{"feather", {"leather", "#6b5442"}}, {"wing", {"leather", "#463529"}}, {"belly", {"leather", "#d3b386"}}, {"bill", {"plastic", "#c23a2c"}}, {"yellow", {"plastic", "#e8bd3e"}}, {"eye", {"eye", "#17120f"}}, {"leg", {"leather", "#4b3a32"}}},
     .build = birds},
    {.id = "rhino-saddle", .label = "Trek saddle", .about = "A high saddle on a felt pad, with stirrups, two bags and a blanket rolled up behind.", .slot = "back",
     .channels = {{"pad", {"felt", "#7d3a32"}}, {"trim", {"braid", "#c9a45c"}}, {"leather", {"leather", "#7a4a2c"}}, {"dark", {"leather", "#4a2b1c"}}, {"bag", {"leather", "#8d6236"}}, {"roll", {"stripe", "#5f7d78"}}, {"iron", IRON}, {"buckle", {"metal", "#b98f45"}}},
     .build = saddle},
    {.id = "rhino-horncaps", .label = "Horn irons", .about = "A steel point over each horn, held by riveted bands, with a chain from one to the other.", .slot = "face",
     .channels = {{"iron", IRON}, {"spike", {"metal", "#c3c8cb"}}, {"brass", {"metal", "#b98f45"}}},
     .build = horncaps},
    {.id = "rhino-daisies", .label = "Daisy crown", .about = "A wreath of meadow daisies round its ears and one at the root of the horn. It has not noticed.", .slot = "head",
     .channels = {{"petal", {"cloth", "#f4efe2"}}, {"button", {"knit", "#e8b730"}}, {"vine", {"braid", "#5c7a3c"}}, {"leaf", {"cloth", "#4f7f3a"}}},
     .build = daisies},
    {.id = "rhino-bell", .label = "Herd bell", .about = "A bronze bell as big as a bucket on a collar of plaited hide.", .slot = "neck",
     .channels = {{"strap", {"leather", "#7a3b2b"}}, {"braid", {"braid", "#c8a566"}}, {"iron", IRON}, {"bronze", {"metal", "#b07a3a"}}, {"dark", {"metal", "#4c3a26"}}},
     .build = bell},
    {.id = "rhino-guards", .label = "Shin guards", .about = "Boiled leather round every shank, laced at the back, with three iron studs before.", .slot = "feet",
     .channels = {{"strap", HIDE}, {"edge", {"leather", "#33201a"}}, {"iron", IRON}, {"spike", {"metal", "#b4b9bd"}}, {"lace", {"braid", "#c9ad78"}}},
     .build = guards},
    {.id = "rhino-bow", .label = "Tail bow", .about = "A big silk bow at the root of the tail. Nobody has owned up to it.", .slot = "tail",
     .channels = {{"silk", {"cloth", "#b9354a"}}, {"knot", {"cloth", "#8c2236"}}},
     .build = bow},
  };
}

SpeciesDef rhino() {
  return {
    .id = "rhino",
    .label = "Rhinoceros",
    .about = "A tank with ears: a hide like armour, a horn on the nose, and bad eyes behind it.",
    .group = "savanna",
    .plan = "quadruped",
    .scale = 3.2,
    .sliders = {
      {"legs", {"Legs", 0.7, 1.4}},
      {"long", {"Length", 0.8, 1.25}},
      {"bulk", {"Bulk", 0.75, 1.3}},
      {"hump", {"Hump", 0, 2.2}},
      {"head", {"Head", 0.8, 1.4}},
      {"horn", {"Front horn", 0, 2}},
      {"second", {"Second horn", 0, 2}},
      {"ears", {"Ears", 0.6, 1.6}},
      {"tail", {"Tail", 0.6, 1.4}},
      {"folds", {"Folds", 0, 1.6}},
      {"hair", {"Hair", 0, 1.5, 0}},
    },
    .options = {
      {"hide", {"Hide", {"plain", "folded", "plates"}}},
      {"lip", {"Lip", {"square", "hooked"}}},
      {"horns", {"Horns", {"two", "one", "blades", "brow"}}},
      {"back", {"Back", {"level", "hollow", "sloping"}}},
    },
    .patterns = {"plain", "muddy", "caked", "dusty"},
    .colors = {{"coat", "#8b867d"}, {"dark", "#4f4a46"}, {"light", "#aea79b"}, {"fold", "#9a7a6c"}, {"earIn", "#9d8278"}, {"mud", "#6b4d36"}, {"mouth", "#3d2526"}, {"horn", "#8c7f6a"}, {"hornTip", "#38302a"}, {"nail", "#5f564b"}, {"hair", "#3a2f28"}, {"hairLight", "#8a6a4a"}, {"eyes", "#5a3a1e"}},
    .breeds = {
      {"white", {.label = "White", .about = "The grazer: a wide square mouth for short grass, a hump to hang it from, and the longest horn."}},
      {"black", {.label = "Black", .about = "Smaller and shorter in the temper, with a hooked lip that picks leaves off thorns.", .size = 0.8, .body = {{"bulk", 0.88}, {"hump", 0.25}, {"head", 0.93}, {"horn", 0.92}, {"second", 1.7}, {"long", 0.94}, {"folds", 0.8}, {"ears", 0.9}}, .options = {{"lip", "hooked"}, {"back", "hollow"}}, .pattern = "dusty", .colors = {{"coat", "#6d6462"}, {"dark", "#3a3435"}, {"light", "#908581"}, {"fold", "#7d6259"}, {"earIn", "#836a64"}, {"mud", "#7b6350"}, {"horn", "#776b5c"}, {"hornTip", "#2c2624"}}, .manner = {.neck = 12, .head = 6, .graze = 25}}},
      {"indian", {.label = "Indian", .about = "Armoured: plates of hide with rivets in them, pink in the joints, and one horn.", .size = 1.02, .body = {{"hump", 0.6}, {"horn", 0.6}, {"second", 0}, {"head", 1.04}, {"bulk", 1.06}, {"folds", 1.1}, {"legs", 0.98}}, .options = {{"hide", "plates"}, {"lip", "hooked"}, {"horns", "one"}}, .colors = {{"coat", "#7d797b"}, {"dark", "#454145"}, {"light", "#a29c9a"}, {"fold", "#b07d72"}, {"earIn", "#a88880"}, {"horn", "#5d544c"}, {"hornTip", "#2c2725"}, {"nail", "#5a524c"}}, .manner = {.neck = 4, .graze = 26}}},
      {"sumatran", {.label = "Sumatran", .about = "The small hairy one of the hill forest, red-brown, with two stubs of horn.", .size = 0.62, .body = {{"bulk", 0.95}, {"hump", 0.3}, {"head", 1.02}, {"horn", 0.42}, {"second", 0.55}, {"hair", 0.42}, {"legs", 0.96}, {"ears", 1.12}, {"long", 0.92}, {"folds", 0.95}, {"tail", 0.95}}, .options = {{"hide", "folded"}, {"lip", "hooked"}, {"back", "level"}}, .colors = {{"coat", "#7d5b4b"}, {"dark", "#402c27"}, {"light", "#a27e69"}, {"fold", "#a87663"}, {"earIn", "#a87a69"}, {"hair", "#43271c"}, {"hairLight", "#9a5f3c"}, {"horn", "#5a4a40"}, {"hornTip", "#2a2220"}}, .manner = {.neck = 8, .graze = 30, .tempo = 1.1}}},
      {"woolly", {.label = "Woolly", .about = "Out of the ice: a thick coat, a hump of fat, and a horn like a scythe that swept the snow off the grass.", .size = 1.0, .body = {{"hair", 1.1}, {"hump", 1.75}, {"horn", 1.75}, {"second", 1.35}, {"ears", 0.8}, {"legs", 0.86}, {"bulk", 1.06}, {"folds", 0.3}, {"tail", 0.75}, {"head", 1.06}}, .options = {{"horns", "blades"}, {"back", "sloping"}}, .colors = {{"coat", "#75543a"}, {"dark", "#3a261c"}, {"light", "#96734f"}, {"earIn", "#8a6650"}, {"hair", "#4a2f20"}, {"hairLight", "#b58a56"}, {"horn", "#6d6052"}, {"hornTip", "#2e2824"}, {"nail", "#4c443b"}}, .manner = {.neck = -4}}},
      {"steppe", {.label = "Steppe giant", .about = "One horn as long as a man on its forehead, legs to run on, and a sandy winter coat.", .size = 1.28, .body = {{"hair", 0.62}, {"hump", 2.0}, {"horn", 1.35}, {"second", 0}, {"legs", 1.24}, {"head", 0.98}, {"ears", 1.0}, {"bulk", 1.0}, {"folds", 0.4}, {"tail", 1.1}}, .options = {{"horns", "brow"}, {"back", "sloping"}}, .colors = {{"coat", "#a08a68"}, {"dark", "#5a4a38"}, {"light", "#c4b08a"}, {"earIn", "#a98a72"}, {"hair", "#6e573c"}, {"hairLight", "#d2bd92"}, {"horn", "#7a6c58"}, {"hornTip", "#332b25"}}, .manner = {.neck = 2}}},
      {"calf", {.label = "Calf", .about = "A small tank with big ears and only a button where the horn will be.", .size = 0.42, .body = {{"head", 1.13}, {"legs", 1.04}, {"long", 0.82}, {"bulk", 0.9}, {"hump", 0.3}, {"horn", 0.3}, {"second", 0}, {"ears", 1.16}, {"folds", 1.25}, {"tail", 0.95}}, .colors = {{"coat", "#8f8580"}, {"dark", "#594f4c"}, {"light", "#b5a9a0"}, {"fold", "#ae877c"}, {"earIn", "#b08d84"}}, .manner = {.neck = 6, .wag = 14, .wagRate = 0.8, .tempo = 1.35}}},
    },
    .skeleton = skeleton,
    .jawOpen = 8,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .under = {.body = {{"hair", 0}}},
    .channels = {{"nail", {"leather", "nail"}}, {"hair", {"hair", "hair"}}},
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] && y > 0 ? 1.7 : 1; },
    .manner = {.neck = 0, .head = 0, .tail = 0, .tailRun = 62, .curl = 0, .wag = 8, .wagRate = 0.4, .graze = 26, .bow = 0.6, .tempo = 0.9},
    .gaits = {
      {"walk", {.time = 1.3, .stride = 1.36, .down = 0.66, .beats = {{"HL", 0}, {"FL", 0.22}, {"HR", 0.5}, {"FR", 0.72}}, .lift = {0.11, 0.09}, .flex = {52, 18}, .curl = 44, .tip = 24, .bob = {.much = 0.014, .times = 2, .at = 0.1}, .sway = 0.036, .roll = 2.4, .bend = 5, .nod = {.much = 4.5, .times = 2, .at = 0.05}}},
      {"trot", {.time = 0.72, .stride = 1.95, .down = 0.44, .lift = {0.22, 0.18}, .flex = {72, 28}, .curl = 60, .tip = 30, .carry = -0.02, .bob = {.much = 0.03, .times = 2, .at = 0.46}, .sway = 0.014, .roll = 1.8, .bend = 2.5, .nod = {.much = 2, .times = 2, .at = 0.4}}},
      {"canter", {.time = 0.6, .stride = 2.55, .down = 0.38, .lift = {0.25, 0.21}, .flex = {80, 32}, .curl = 60, .tip = 34, .carry = -0.03, .bob = {.much = 0.05, .times = 1, .at = 0.95}, .pitch = {.much = 5.5, .at = 0.05}, .arch = {.much = 4, .at = 0}, .nod = {.much = 6, .times = 1, .at = 0.6}}},
      // the back of a rhino hardly bends: it gallops by rocking
      {"gallop", {.time = 0.48, .stride = 3.3, .down = 0.27, .lift = {0.33, 0.27}, .ahead = {0.05, 0.08}, .flex = {78, 40}, .curl = 66, .tip = 38, .carry = -0.045, .bob = {.much = 0.055, .times = 1, .at = 0.88}, .pitch = {.much = 6.5, .at = 0.14}, .arch = {.much = 8, .at = 0.93}, .nod = {.much = 7, .times = 1, .at = 0.66}}},
      {"charge", {.time = 0.41, .stride = 3.5, .down = 0.25, .beats = {{"HL", 0}, {"HR", 0.11}, {"FR", 0.46}, {"FL", 0.57}}, .lift = {0.34, 0.28}, .ahead = {0.08, 0.1}, .flex = {80, 42}, .curl = 66, .tip = 40, .carry = -0.085, .bob = {.much = 0.05, .times = 1, .at = 0.88}, .pitch = {.much = 6, .at = 0.14}, .arch = {.much = 9, .at = 0.93}, .sway = 0.01, .roll = 1.4, .bend = 1.5, .nod = {.much = 6, .times = 1, .at = 0.66}}},
      {"stalk", {.time = 2, .stride = 0.95, .down = 0.75, .beats = {{"HL", 0}, {"FL", 0.25}, {"HR", 0.5}, {"FR", 0.75}}, .lift = {0.17, 0.13}, .flex = {62, 22}, .curl = 48, .tip = 18, .carry = -0.06, .bob = {.much = 0.01, .times = 2, .at = 0.1}, .sway = 0.045, .roll = 3, .bend = 5, .nod = {.much = 1, .times = 2, .at = 0}}},
    },
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_rhino() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::rhino());
}
}  // namespace fx
