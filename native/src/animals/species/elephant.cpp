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

/** An African bull's bones, 0.72 units at the shoulder: legs as columns, a neck that is hardly there, the head hung on it like a bell. */
const QuadJoints& JOINTS() {
  static const QuadJoints q{
    .body = {0.58, 0}, .loin = {0.58, -0.12}, .hips = {0.56, -0.25}, .chest = {0.56, 0.12},
    .neck = {{0.575, 0.27}, {0.6, 0.345}}, .head = {0.61, 0.415}, .jaw = {0.535, 0.465},
    .tail = {{0.6, -0.385}, {0.53, -0.435}, {0.45, -0.452}, {0.37, -0.452}, {0.29, -0.447}, {0.2, -0.44}},
    .fore = {.x = 0.1, .blade = {0.6, 0.2}, .shoulder = {0.42, 0.25}, .elbow = {0.315, 0.195}, .wrist = {0.135, 0.205}, .ball = {0.032, 0.22}},
    .hind = {.x = 0.098, .hip = {0.47, -0.25}, .knee = {0.28, -0.205}, .hock = {0.115, -0.275}, .ball = {0.032, -0.25}},
    .eye = {0.099, 0.6, 0.549}, .ear = {{0.1, 0.615, 0.45}, {0.18, 0.615, 0.35}, {0.26, 0.615, 0.24}},
  };
  return q;
}
/** The trunk's joints. */
constexpr int N = 10;
const List<Str>& TRUNK() { static const List<Str> names = filled(N, [](int i) { return "Trunk" + std::to_string(i + 1); }); return names; }
constexpr double OPEN = 8;
constexpr V3 EYE{0.0965, -0.008, 0.1285};

double headOf(const Traits& t) { return 1.06 * t.body["head"] * (1 + 0.16 * t.toon); }
/** The line of the trunk from the forehead to its tip as it hangs: as long as it takes to all but reach the ground, and curled up at the end where it is longer. */
List<V3> trunkLine(const V3& from, double much) {
  constexpr double want = 0.05;
  constexpr int n = 40;
  const double length = (from[1] - want) * 1.03 * much;
  const auto walk = [&](double c) {
    List<V3> p{from};
    for (int i = 0; i < n; i++) {
      const double s = (i + 0.5) / n, a = (lerp(16, -9, smoothstep(0, 0.45, s)) + 8 * smoothstep(0.5, 0.8, s) + c * pow(s, 5)) * DEG;
      const V3 q = p.back();
      p.push_back({q[0], q[1] - (cos(a) * length) / n, q[2] + (sin(a) * length) / n});
    }
    return p;
  };
  const auto under = [&](double c) { double y = INFINITY; for (const V3& p : walk(c)) y = min(y, p[1]); return y < want - 0.004; };
  double a = 28, b = 300;
  if (under(a)) for (int i = 0; i < 14; i++) { const double c = (a + b) / 2; if (under(c)) a = c; else b = c; }
  else b = a;
  const List<V3> line = walk(b);
  return filled(N + 1, [&](int i) { return line[size_t(round((double(i) / N) * n))]; });
}
V3 trunkRoot(const Kit::Local& h) { return h(0, -0.012, 0.19); }
/** Which of its rings a place of the trunk is at, by how far down it is: closer together towards the tip. */
double ringAt(double s, double x) { return 15 * pow(s, 1.1) + 0.1 * sin(x * 60 + s * 40); }
/** How thick the trunk is along it. */
double trunkWide(double s) { return lerp(0.062, 0.0225, pow(s, 0.62)); }
/** Where the trunk ends: its last bone has no joint there. */
V3 tipOf(const Skel& s) {
  const V3 a = s.j(TRUNK()[N - 1]), b = s.j(TRUNK()[N - 2]), c = s.j(TRUNK()[N - 3]);
  const double d1 = atan2(a[2] - b[2], b[1] - a[1]), d0 = atan2(b[2] - c[2], c[1] - b[1]), l = hypot(a[1] - b[1], a[2] - b[2]), g = d1 + (d1 - d0) * 1.15;
  return {0, a[1] - cos(g) * l, a[2] + sin(g) * l};
}

QuadJoints jointsOf(const Traits& t) {
  const auto& b = t.body;
  const double low = t.options["back"] == "sloping" ? 0.86 : 1;
  QuadJoints j = JOINTS();
  const auto lift = [&](double up) { j.head[0] += up, j.jaw[0] += up, j.eye.y += up; for (V3& e : j.ear) e[1] += up; };
  if (low < 1) {
    // a mammoth's back falls away behind: shorter hind legs, and the hips down with them
    const auto d = [&](double y) { return y - (1 - low) * 0.47; };
    j.hips[0] = d(j.hips[0]);
    j.loin[0] -= (1 - low) * 0.22;
    for (YZ& p : j.tail) p = {d(p[0]) * (p[0] < 0.3 ? 1.1 : 1), p[1] + 0.02};
    for (YZ* p : {&j.hind.hip, &j.hind.knee, &j.hind.hock}) (*p)[0] = 0.032 + ((*p)[0] - 0.032) * low;
    for (YZ& p : j.neck) p[0] += 0.03;
    lift(0.045);
  }
  if (t.options["head"] == "domed") lift(0.02);
  return shaped(j, {.legs = b["legs"], .trunk = b["long"], .tail = b["tail"], .head = headOf(t), .wide = 0.7 + 0.3 * b["bulk"]});
}

/** The outline of an ear, [out from its hinge, up], from the top of the hinge round to its foot. */
const List<V2>& earRim(std::string_view kind) {
  static const List<V2>
    broad{{0, 0.1}, {0.04, 0.165}, {0.115, 0.195}, {0.2, 0.17}, {0.262, 0.09}, {0.275, -0.02}, {0.25, -0.12}, {0.2, -0.205}, {0.135, -0.275}, {0.085, -0.25}, {0.035, -0.165}, {0, -0.1}},
    small{{0, 0.075}, {0.025, 0.115}, {0.075, 0.12}, {0.125, 0.09}, {0.152, 0.03}, {0.15, -0.04}, {0.13, -0.105}, {0.098, -0.165}, {0.06, -0.185}, {0.035, -0.15}, {0.012, -0.105}, {0, -0.08}},
    tiny{{0, 0.05}, {0.02, 0.075}, {0.05, 0.075}, {0.078, 0.05}, {0.09, 0.01}, {0.085, -0.03}, {0.07, -0.065}, {0.048, -0.09}, {0.03, -0.095}, {0.016, -0.08}, {0.004, -0.06}, {0, -0.045}};
  return kind == "broad" ? broad : kind == "small" ? small : tiny;
}
Curve rimCurve(std::string_view kind) { return curve(mapped(earRim(kind), [](const V2& p) { return Vec3(p[0], p[1], 0); })); }
/** The plane an ear lies in: its hinge, the way out along it, up, and the way it faces. */
struct Sail { Vec3 o, A, B, F; };
Sail sailOf(std::string_view kind, const V3& root) {
  const double out = (kind == "broad" ? 40 : 34) * DEG;
  Sail s;
  s.o.set(root[0] * 0.93, root[1], root[2]);
  s.A.set(sin(out), -0.02, -cos(out)).normalize();
  s.F.set(cos(out), 0.1, sin(out)).normalize();
  s.B.crossVectors(s.A, s.F).normalize();
  if (s.B.y < 0) s.B.negate();
  return s;
}

/** The left tusk: its line from the sheath to the point, and how thick it is at the root and along it. */
struct Tusk {
  List<V3> line;
  double r = 0, tip = 0.16;
  Curve at;
  double wide(double f) const { return r * lerp(1, tip, pow(f, 1.25)); }
};
Tusk tuskOf(const Traits& t, const Kit::Local& h) {
  static const List<V3>
    straight{{0, 0, 0}, {0.1, -0.3, 0.28}, {0.17, -0.55, 0.6}, {0.2, -0.7, 0.95}},
    spiral{{0, 0, 0}, {0.16, -0.28, 0.16}, {0.36, -0.42, 0.42}, {0.46, -0.34, 0.74}, {0.36, -0.08, 0.98}, {0.1, 0.16, 1.02}},
    curved{{0, 0, 0}, {0.09, -0.28, 0.2}, {0.17, -0.42, 0.5}, {0.2, -0.38, 0.8}, {0.17, -0.2, 1.05}};
  const double hs = headOf(t), much = t.body["tusks"], L = 0.2 * much * hs;
  const V3 o = h(0.066, -0.09, 0.183);
  const Str& kind = t.options["tusks"];
  Tusk q;
  q.line = mapped(kind == "straight" ? straight : kind == "spiral" ? spiral : curved, [&](const V3& p) -> V3 { return {o[0] + p[0] * L, o[1] + p[1] * L, o[2] + p[2] * L}; });
  q.r = 0.0215 * hs * (0.6 + 0.4 * min(1.7, much));
  q.at = curve(q.line);
  return q;
}

// ---- its bones and its body --------------------------------------------------------------------------------------------------------------------
Skel skeleton(const Traits& t) {
  Skel s = quadruped(jointsOf(t));
  const double hs = headOf(t);
  // (the trunk is a hand with ten joints; the foot of an ear hangs and swings by itself)
  const List<V3> line = trunkLine(trunkRoot({s.j("Head"), hs}), t.body["nose"]);
  for (int i = 0; i < N; i++) s.bone(TRUNK()[i], i ? TRUNK()[i - 1] : Str("Head"), line[i]);
  const V3 e = s.j("LeftEar");
  const double big = t.body["ears"] * hs * (t.options["ears"] == "broad" ? 1 : 0.6);
  s.pair("EarLow", "Ear", {e[0] + 0.05 * big, e[1] - 0.1 * big, e[2] - 0.065 * big});
  return s;
}

/** A round foot with a cushion under it. */
void pad(Flesh& f, const V3& at, const Str& bone, double rx, double rz) {
  f.tube({.part = "pad", .bones = {bone}, .keys = {{{at[0], 0.03, at[2] + 0.003}, {rx * 0.96, rz * 0.96}}, {{at[0], 0.35 * min(rx, rz) + 0.001, at[2] + 0.004}, {rx, rz}}}, .k = 0.018, .side = {1, 0, 0}, .cap = 0.35, .straight = true});
}

void body(Kit& k) {
  Flesh& f = k.flesh;
  const double w = k.b("bulk"), fold = k.b("folds");
  const Str back = k.opt("back");
  const V3 bd = k.j("Body"), hip = k.j("Hips"), ch = k.j("Chest");
  const double by = bd[1], bz = bd[2], hy = hip[1], hz = hip[2], cy = ch[1], cz = ch[2];
  // the back's own line: hollow in the middle, round as a loaf, or falling from a hump over the shoulders
  const auto [b0, b1, b2, b3] = back == "arched" ? V4{0.0, 0.035, 0.03, 0.0} : back == "sloping" ? V4{0.0, 0.012, 0.05, 0.075} : V4{0.02, -0.022, -0.012, 0.02};
  f.tube({.part = "trunk", .bones = {"Hips", "Loin", "Body", "Chest"}, .keys = {
    {{0, hy - 0.05, hz - 0.135}, {0.075 * w, 0.095}},
    {{0, hy - 0.05, hz - 0.03}, {0.14 * w, 0.165 + b0, 0.18}},
    {{0, by - 0.085, bz - 0.1}, {0.172 * w, 0.17 + b1, 0.205 * w + 0.012}},
    {{0, by - 0.085, bz + 0.05}, {0.174 * w, 0.17 + b2, 0.19 * w + 0.02}},
    {{0, cy - 0.06, cz + 0.09}, {0.152 * w, 0.165 + b3, 0.185 * w}},
    {{0, cy - 0.07, cz + 0.2}, {0.1 * w, 0.13 + b3 * 0.6, 0.14 * w}},
  }, .k = 0.055});
  // under the skin: the ridge of the back, the blade of the shoulder, the hip bone and the hollow before it, ribs, the fold along the belly
  const auto topY = [&](double z, double u) { return (z > cz ? cy - 0.06 + 0.165 : lerp(hy - 0.05 + 0.165, by + 0.085, clamp((z - hz) / (bz - hz), 0, 1))) - u; };
  f.crease({{0, topY(hz - 0.09, 0.03), hz - 0.11}, {0, topY(hz, 0) + b0, hz}, {0, by + 0.085 + b1, bz - 0.1}, {0, by + 0.085 + b2, bz + 0.05}, {0, cy + 0.105 + b3, cz + 0.08}}, 0.02, -0.008 * (0.5 + 0.5 * fold));
  const double rise0 = b0, rise3 = b3;
  f.both([&] {
    const V3 s = k.j("LeftUpperArm"), e = k.j("LeftForearm"), th = k.j("LeftThigh"), sn = k.j("LeftShin");
    const double sx = s[0], sy = s[1], uz = s[2], ey = e[1], ez = e[2], hx = th[0], ky = sn[1], kz = sn[2];
    f.ball({.part = "trunk", .at = {sx * 1.12 * w, sy + 0.14, uz - 0.055}, .r = {0.045 * w, 0.115, 0.06}, .k = 0.05, .turn = {-14, 0, 0}});
    f.ball({.part = "trunk", .at = {hx * 0.98 * w, hy + 0.045 + rise0 * 0.5, hz - 0.01}, .r = {0.045 * w, 0.045, 0.07}, .k = 0.05, .turn = {24, 0, 0}});
    f.crease({{sx * 0.9 * w, sy + 0.24 + rise3, uz - 0.1}, {sx * 1.5 * w, sy + 0.12, uz - 0.125}, {sx * 1.6 * w, sy, uz - 0.12}, {sx * 1.45, ey + 0.03, ez - 0.075}}, 0.024, 0.0075);
    f.crease({{hx * 1.2 * w, hy + 0.05, hz + 0.075}, {hx * 1.6 * w, hy - 0.05, hz + 0.095}, {hx * 1.7 * w, ky + 0.13, kz + 0.105}, {hx * 1.45, ky + 0.02, kz + 0.07}}, 0.022, 0.012);
    f.crease({{sx * 1.55 * w, ey + 0.035, ez - 0.09}, {0.168 * w, by - 0.245 * w, bz + 0.04}, {0.165 * w, by - 0.255 * w, bz - 0.06}, {hx * 1.6 * w, ky + 0.07, kz + 0.085}}, 0.012, 0.0055 * fold);
    for (int i = 0; i < 4; i++) { const double z = bz + 0.085 - 0.052 * i; f.crease({{0.13 * w, by + 0.01, z + 0.012}, {0.172 * w, by - 0.075, z}, {0.165 * w, by - 0.17, z - 0.026}}, 0.011, 0.0035 * (0.6 + 0.4 * fold)); }
    // the breeches: skin that hangs in folds behind the thigh
    for (int i = 0; i < 3; i++) f.crease({{hx * (0.75 + 0.2 * i) * w, hy - 0.05 - 0.035 * i, hz - 0.13 + 0.012 * i}, {hx * (1.25 + 0.2 * i) * w, hy - 0.13 - 0.04 * i, hz - 0.1 + 0.03 * i}, {hx * (1.5 + 0.06 * i) * w, hy - 0.215 - 0.03 * i, hz - 0.045 + 0.04 * i}}, 0.0095, 0.0052 * fold);
  });
  const V3 n1 = k.j("Neck1"), n2 = k.j("Neck2");
  const double hs = headOf(k.traits);
  f.tube({.part = "neck", .bones = {"Chest", "Neck1", "Neck2", "Head"}, .keys = {
    {{0, n1[1] - 0.045, n1[2] - 0.05}, {0.115 * w, 0.13 + b3 * 0.5, 0.14}},
    {{0, n2[1] - 0.035, n2[2] - 0.01}, {0.098 * w, 0.115, 0.115}},
    {k.local("Head", hs)(0, 0, 0.03), {0.09 * hs, 0.1 * hs, 0.1 * hs}},
  }, .k = 0.05});
}

/** A high skull, hollow temples, heavy cheeks, and the sheaths of the tusks beside the root of the trunk. */
void head(Kit& k) {
  Flesh& f = k.flesh;
  const double hs = headOf(k.traits);
  const auto h = k.local("Head", hs);
  const Str dome = k.opt("head");
  f.ball({.part = "head", .bone = "Head", .at = h(0, 0.045, 0.075), .r = {0.098 * hs, 0.112 * hs, 0.105 * hs}, .k = 0.04 * hs});
  f.ball({.part = "head", .bone = "Head", .at = h(0, 0.02, 0.135), .r = {0.078 * hs, 0.1 * hs, 0.075 * hs}, .k = 0.04 * hs, .turn = {-12, 0, 0}});
  if (dome == "domed") f.both([&] { f.ball({.part = "head", .bone = "Head", .at = h(0.044, 0.128, 0.085), .r = {0.05 * hs, 0.052 * hs, 0.07 * hs}, .k = 0.028 * hs}); });
  if (dome == "peaked") f.ball({.part = "head", .bone = "Head", .at = h(0, 0.128, 0.075), .r = {0.058 * hs, 0.062 * hs, 0.075 * hs}, .k = 0.05 * hs, .turn = {-10, 0, 0}});
  f.both([&] {
    f.ball({.part = "head", .bone = "Head", .at = h(0.05, -0.058, 0.075), .r = {0.05 * hs, 0.066 * hs, 0.07 * hs}, .k = 0.035 * hs});
    f.ball({.part = "head", .bone = "Head", .at = h(0.066, 0.03, 0.128), .r = {0.028 * hs, 0.018 * hs, 0.036 * hs}, .k = 0.02 * hs, .turn = {18, 0, 0}});
    const double tw = 0.7 + 0.3 * min(1.4, k.b("tusks"));
    f.tube({.part = "head", .bones = {"Head"}, .keys = {{h(0.05, 0.0, 0.14), 0.03 * hs * tw}, {h(0.06, -0.055, 0.168), 0.033 * hs * tw}, {h(0.066, -0.1, 0.188), 0.028 * hs * tw}}, .k = 0.026 * hs});
    // the temple, and the hollow over the eye
    f.crease({h(0.095, 0.095, 0.075), h(0.092, 0.055, 0.1), h(0.09, 0.03, 0.095)}, 0.02 * hs, 0.009 * hs);
    f.dig({.cut = "socket", .at = h(0.098, -0.008, 0.1275), .r = 0.0165 * hs, .k = 0.01 * hs});
  });
  // the lower lip: a spout under the root of the trunk
  f.limb("jaw", 0.03 * hs, [&] {
    f.tube({.part = "jaw", .bones = {"Jaw"}, .keys = {
      {h(0, -0.108, 0.045), {0.062 * hs, 0.045 * hs}},
      {h(0, -0.14, 0.1), {0.048 * hs, 0.036 * hs}},
      {h(0, -0.168, 0.143), {0.024 * hs, 0.022 * hs}},
    }, .k = 0.03 * hs});
  });
  f.mouth({.corner = h(0, -0.092, 0.072), .tip = h(0, -0.113, 0.106), .open = OPEN, .gap = 0.008 * hs, .sag = -0.008 * hs});
}

void nose(Kit& k) {
  Flesh& f = k.flesh;
  const double hs = headOf(k.traits), thick = hs * (0.9 + 0.1 * k.b("nose"));
  const auto h = k.local("Head", hs);
  const V3 end = tipOf(k.skel);
  List<V3> all = mapped(TRUNK(), [&](const Str& b) { return k.j(b); });
  const V3 last = all.back();
  all.push_back(end);
  f.limb("nose", 0.05 * hs, [&] {
    List<TubeKey> keys{{h(0, 0.045, 0.165), {0.05 * hs, 0.05 * hs, 0.05 * hs}}};
    // (every other joint is enough for its line)
    for (int i = 0; i <= N; i += 2) { const double r = trunkWide(double(i) / N) * thick; keys.push_back({all[i], {r, r * 0.98, r * 0.86}}); }
    f.tube({.part = "nose", .bones = listOf<Str>("Head", TRUNK()), .keys = keys, .k = 0.02, .e = 2.3, .cap = 0.5});
    // its two fingers
    const Vec3 d = Vec3(end).sub(Vec3(last)).normalize(), ahead = Vec3(0, -d.z, d.y).multiplyScalar(d.y < 0 ? -1 : 1);
    const auto at = [&](double a, double b) -> V3 { const Vec3 v = Vec3(end).addScaledVector(ahead, a * thick).addScaledVector(d, b * thick); return {0, v.y, v.z}; };
    f.ball({.part = "nose", .bone = TRUNK().back(), .at = at(0.015, 0.014), .r = {0.011 * thick, 0.017 * thick, 0.009 * thick}, .k = 0.01});
    if (k.opt("ears") == "broad") f.ball({.part = "nose", .bone = TRUNK().back(), .at = at(-0.014, 0.01), .r = {0.011 * thick, 0.014 * thick, 0.008 * thick}, .k = 0.01});
    f.both([&] { const V3 q = at(0, 0.012); f.dig({.cut = "nostril", .at = {0.0085 * thick, q[1], q[2]}, .r = 0.0062 * thick, .k = 0.003}); });
  });
  // rings all the way down it, closer together towards the tip
  const Curve c = curve(all);
  const List<Vec3> line = filled(33, [&](int i) { return c(i / 32.0); });
  const V3 top = all[0];
  const double wide = 0.09 * hs, deep = 0.0042 * (0.5 + 0.5 * k.b("folds"));
  f.relief([=](double x, double y, double z) -> double {
    if (x > wide || x < -wide || z < top[2] - 0.1 * hs || y > top[1] + 0.05 * hs) return 0;
    double m = INFINITY, at = 0;
    for (int i = 0; i < 32; i++) {
      const Vec3 &a = line[i], &b = line[i + 1];
      const double dy = b.y - a.y, dz = b.z - a.z, t = clamp(((y - a.y) * dy + (z - a.z) * dz) / (dy * dy + dz * dz), 0, 1), e = hypot(y - a.y - dy * t, z - a.z - dz * t);
      if (e < m) m = e, at = (i + t) / 32;
    }
    if (m > 0.075 * hs) return 0;
    const double s = abs(sin(PI * ringAt(at, x)));
    return -deep * pow(1 - s, 1.7) * smoothstep(0.02, 0.2, at) * smoothstep(0.075, 0.062, m / hs) * (1.15 - 0.55 * at) * (z < top[2] - 0.055 * hs ? 0 : 1);
  }, 0.0045);
  f.finer('y', 0, 0.06, 1.35);
  f.finer('z', h(0, 0, 0.05)[2], max(end[2], h(0, 0, 0.26)[2]) + 0.03, 1.65);
}

/** Columns, baggy at the knee, on round pads. */
void legs(Kit& k) {
  Flesh& f = k.flesh;
  const double w = k.b("bulk"), fold = k.b("folds"), t = 0.68 + 0.42 * w;
  f.both([&] {
    const V3 sh = k.j("LeftUpperArm"), el = k.j("LeftForearm"), wr = k.j("LeftHand"), ba = k.j("LeftPaw"), hp = k.j("LeftThigh"), kn = k.j("LeftShin"), ho = k.j("LeftFoot"), bt = k.j("LeftToe");
    f.limb("fore", 0.045, [&] {
      f.tube({.part = "foreleg", .bones = {"LeftBlade", "LeftUpperArm", "LeftForearm", "LeftHand", "LeftPaw"}, .keys = {
        {{sh[0] * 0.78, sh[1] + 0.13, sh[2] - 0.055}, {0.055 * w, 0.085}},
        {{sh[0] * 0.96, sh[1] + 0.02, sh[2] - 0.03}, {0.068 * w, 0.085}},
        {{el[0], el[1] + 0.005, el[2] + 0.012}, {0.06 * t, 0.068}},
        {{el[0], lerp(el[1], wr[1], 0.55), lerp(el[2], wr[2], 0.55) + 0.006}, {0.05 * t, 0.052}},
        {{wr[0], wr[1], wr[2] + 0.004}, {0.05 * t, 0.053, 0.048}},
        {{ba[0], ba[1] + 0.04, ba[2] - 0.002}, 0.052 * t},
      }, .k = 0.02, .side = {1, 0, 0}});
      pad(f, ba, "LeftPaw", 0.062 * t, 0.066 * t);
    });
    f.limb("hind", 0.05, [&] {
      f.tube({.part = "hindleg", .bones = {"LeftThigh", "LeftShin", "LeftFoot", "LeftToe"}, .keys = {
        {{hp[0] * 0.78, hp[1] + 0.035, hp[2]}, {0.07 * w, 0.115}},
        {{hp[0] * 0.98, lerp(hp[1], kn[1], 0.5), lerp(hp[2], kn[2], 0.5) - 0.012}, {0.066 * w, 0.09}},
        {{kn[0], kn[1], kn[2] - 0.01}, {0.054 * t, 0.064}},
        {{ho[0], lerp(kn[1], ho[1], 0.55), lerp(kn[2], ho[2], 0.55)}, {0.046 * t, 0.05}},
        {{ho[0], ho[1], ho[2] + 0.008}, {0.044 * t, 0.048}},
        {{bt[0], bt[1] + 0.035, bt[2]}, 0.046 * t},
      }, .k = 0.02, .side = {1, 0, 0}});
      pad(f, bt, "LeftToe", 0.055 * t, 0.06 * t);
    });
    // stockings that have slipped: folds across the front of the knees and round the ankles
    const auto slip = [&](double x, double y, double z, double r, double from, double to, double dip, double d) {
      f.crease(filled(6, [&](int i) -> V3 { const double a = lerp(from, to, i / 5.0) * DEG; return {x + sin(a) * r, y - dip * cos(a), z + cos(a) * r}; }), 0.0085, d * fold);
    };
    int i = 0;
    for (const double d : {0.036, 0.013, -0.011, -0.034}) slip(wr[0], wr[1] + d, wr[2], 0.054 * t, -75 + 8 * i, 80 - 6 * i, 0.006, 0.0042), i++;
    i = 0;
    for (const double d : {0.045, 0.02, -0.006}) slip(kn[0], kn[1] + d, kn[2] - 0.006, 0.062 * t, -70, 84 - 9 * i, 0.012, 0.0046), i++;
    slip(el[0], el[1] + 0.015, el[2] + 0.01, 0.066 * t, -50, 85, 0.02, 0.004);
    slip(ba[0], 0.072, ba[2], 0.053 * t, -110, 110, 0.004, 0.0048);
    slip(bt[0], 0.068, bt[2], 0.048 * t, -110, 110, 0.004, 0.0048);
  });
}

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  f.cell = 0.0132;
  body(k);
  head(k);
  nose(k);
  legs(k);
  const List<Str>& tail = k.skel.roles.tail;
  const V3 root = k.j(tail[0]), end = k.j(tail.back());
  f.limb("tail", 0.025, [&] {
    List<TubeKey> keys{{{0, root[1], root[2] + 0.05}, 0.03}};
    for (int i = 0; i < int(tail.size()); i++) keys.push_back({k.j(tail[i]), 0.022 - 0.003 * i});
    keys.push_back({{0, end[1] - 0.07 * k.b("tail"), end[2] + 0.005}, 0.008});
    f.tube({.part = "tail", .bones = listOf<Str>("Hips", tail), .keys = keys, .k = 0.02});
  });
}

// ---- its skin ----------------------------------------------------------------------------------------------------------------------------------
/** Where things are, for the paint, which has only the traits to go by. */
struct Chart {
  double hs = 1, belly = 0, big = 1;
  V3 eye{}, head{};
  List<V3> line;
  Sail sail;
  /** How far out the edge of the ear is, by the way it lies from the hinge. */
  Floats edgeAt;

  static int way(double a, double b) { return static_cast<int>(clamp(round(atan2(b, max(0.0, a) + 1e-6) / DEG + 90), 0, 180)); }
  /** How far down the trunk a place is. */
  double along(double y, double z) const {
    double best = INFINITY, at = 0;
    for (int i = 0; i < N; i++) {
      const V3 &a = line[i], &b = line[i + 1];
      const double dy = b[1] - a[1], dz = b[2] - a[2], u = clamp(((y - a[1]) * dy + (z - a[2]) * dz) / (dy * dy + dz * dz), 0, 1), e = hypot(y - a[1] - dy * u, z - a[2] - dz * u);
      if (e < best) best = e, at = (i + u) / N;
    }
    return at;
  }
  /** Where on the ear a place is: out from its hinge, and up. */
  V2 ear(double x, double y, double z) const { const Vec3 q = Vec3(abs(x), y, z).sub(sail.o); return {q.dot(sail.A) / big, q.dot(sail.B) / big}; }
  /** How far out towards its edge that is, 1 at it. */
  double out(double a, double b) const { return hypot(a, b) / edgeAt[way(a, b)]; }
};
const Chart& chartOf(const Traits& t) {
  return t.kept.get<Chart>([&] {
    const QuadJoints j = jointsOf(t);
    const Str& kind = t.options["ears"];
    Chart m;
    m.hs = headOf(t);
    m.belly = j.body[0] - 0.09 - 0.195 * t.body["bulk"];
    m.big = t.body["ears"] * m.hs;
    m.head = {0, j.head[0], j.head[1]};
    const Kit::Local h{m.head, m.hs};
    m.eye = h(EYE[0], EYE[1], EYE[2]);
    m.line = trunkLine(trunkRoot(h), t.body["nose"]);
    m.sail = sailOf(kind, j.ear[0]);
    m.edgeAt.assign(181, 0.01f);
    const Curve c = rimCurve(kind);
    for (int i = 0; i <= 900; i++) { const Vec3 e = c(i / 900.0); float& w = m.edgeAt[Chart::way(e.x, e.y)]; w = float(max(double(w), hypot(e.x, e.y))); }
    return m;
  });
}
/** A cloud whose grain lies along none of the body's own lines. */
double blot(const Spot& p, double size, double seed) { return cloud(0.74 * p.x + 0.51 * p.y - 0.44 * p.z, 0.8 * p.y - 0.6 * p.x * 0.7 + 0.42 * p.z, 0.77 * p.z + 0.33 * p.x - 0.52 * p.y, size, seed); }
/** A place on an ear: out from its hinge, up, and how far out towards its edge. */
struct OnEar { double a = 0, b = 0, v = 0; };

/** Powder and brush for a procession: a flower on the forehead, a chain down the trunk, borders on the ears, rings on the legs. */
void festival(Spot& p, const Rec<RGB>& c, const Chart& m, bool ear, const OnEar& e) {
  const RGB &red = c["paint"], &gold = c["paint2"], &white = c["paint3"];
  if (ear) {
    if (p.on != "earIn") return;
    const double v = e.v, wavy = 0.04 * abs(sin(atan2(e.b, e.a) * 9));
    p.mix(red, edge(v, 0.7 + wavy, 0.03) * (1 - edge(v, 0.9, 0.03))).mix(gold, edge(v, 0.88, 0.03) * (1 - edge(v, 0.97, 0.03))).mix(gold, edge(v, 0.62 + wavy, 0.03) * (1 - edge(v, 0.7 + wavy, 0.03)));
    return;
  }
  const double y = (p.y - m.head[1]) / m.hs, x = abs(p.x) / m.hs, z = (p.z - m.head[2]) / m.hs;
  if ((p.part == "head" || p.part == "nose") && z > 0.09) {
    const double fy = y - 0.075, r = hypot(x, fy), q = atan2(fy, x), leaf = 0.044 + 0.011 * cos(q * 8);
    p.mix(red, 1 - edge(r, leaf, 0.003)).mix(gold, edge(r, leaf - 0.0035, 0.002) * (1 - edge(r, leaf + 0.0025, 0.002)));
    p.mix(white, 1 - edge(r, 0.0215, 0.003)).mix(red, 1 - edge(r, 0.014, 0.003)).mix(gold, 1 - edge(r, 0.007, 0.003));
    p.mix(white, 1 - edge(hypot(r - 0.066, (mod(mod(q / (PI / 10), 1) + 1, 1) - 0.5) * 0.0205), 0.0045, 0.002));
    // a brow band that runs back under the ear, with leaves on it
    const double band = y - (0.03 + 0.35 * max(0.0, x - 0.045));
    if (x > 0.04) p.mix(gold, 1 - edge(abs(band - 0.012), 0.0035, 0.0025)).mix(red, 1 - edge(hypot(band - 0.026, (mod(z / 0.022, 1) - 0.5) * 0.014), 0.0065, 0.002));
  }
  if (p.part == "nose" || (p.part == "head" && z > 0.12)) {
    const double s = m.along(p.y, p.z), u = s * 15, f = abs(u - floor(u) - 0.5) * 2, wide = 0.03 * (1 - 0.62 * s) * m.hs, d = abs(p.x) / wide + f;
    if (s > 0.05 && s < 0.86 && p.nz > 0.1) p.mix(gold, 1 - edge(d, 1.0, 0.08)).mix(red, 1 - edge(d, 0.78, 0.08)).mix(white, 1 - edge(d, 0.3, 0.08));
    if (s > 0.05 && s < 0.86) p.mix(gold, 1 - edge(abs(abs(p.x) - wide * 1.28), 0.0018, 0.0016));
  }
  if (p.part == "foreleg" || p.part == "hindleg" || p.part == "pad") {
    const auto line = [&](const RGB& v, double at, double half) { p.mix(v, 1 - edge(abs(p.y - at), half, 0.0025)); };
    line(gold, 0.078, 0.004);
    line(red, 0.092, 0.0065);
    line(gold, 0.106, 0.004);
    line(white, 0.128 + 0.004 * sin(atan2(p.nx, p.nz) * 8), 0.0028);
  }
}

/** The pen: folds round the trunk and the legs, and the net of cracks, thick and thin and broken off. */
void folds(Spot& p, const RGB& dark, const Chart& m, bool leg, double pen) {
  const double thin = noise(p.x, p.y, p.z, 0.05, 21);
  if (p.part == "nose") {
    const double r = ringAt(m.along(p.y, p.z), p.x), f = abs(r - round(r)), g = abs(r + 0.5 - round(r + 0.5));
    p.mix(dark, pen * edge(r, 0.35, 0.3) * max(1 - edge(f, 0.06 + 0.1 * thin, 0.05), 0.75 * (1 - edge(g, 0.1 * noise(p.x, p.y, p.z, 0.03, 4), 0.05))));
    return;
  }
  const Cell q = cells(p.x + (thin - 0.5) * 0.02, p.y * (leg ? 2.4 : 1), p.z, leg ? 0.034 : 0.0235, 3, 1);
  const double crack = 1 - edge(q.d2 - q.d, 0.01 + 0.13 * thin * thin, 0.06);
  p.mix(dark, pen * 0.62 * crack * edge(cloud(p.x, p.y, p.z, 0.16, 5), leg ? 0.4 : 0.47, 0.08));
  if (leg) p.mix(dark, pen * stripes(p, p.y, 0.021, 0.13 * edge(noise(p.x * 2, p.y, p.z * 2, 0.05, 8), 0.45, 0.2), 0.7, 5, 0.1));
  // rings round the eye
  const double d = hypot(abs(p.x) - m.eye[0], (p.y - m.eye[1]) * 1.15, p.z - m.eye[2]) / m.hs;
  if (d < 0.058) p.mix(dark, pen * (1 - edge(abs(mod((d + 0.006 * thin) / 0.0115, 1) - 0.5) * 2, 0.3 * thin, 0.12)) * edge(d, 0.024, 0.004) * edge(noise(p.x, p.y, p.z, 0.022, 6) + (p.y < m.eye[1] ? 0.2 : -0.05), 0.5, 0.1));
}

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Chart& m = chartOf(t);
  const Str& pat = t.pattern;
  const RGB &coat = c["coat"], &dark = c["dark"], &light = c["light"], &pink = c["pink"], &dust = c["dust"];
  const bool ear = p.on == "ear" || p.on == "earIn", leg = p.part == "foreleg" || p.part == "hindleg" || p.part == "pad", nose = p.part == "nose";
  const double hair = t.body["hair"], seed = t.seed;
  p.set(coat);
  if (!leg && !ear) p.mix(light, 0.45 * p.under(-28, 26));
  if (nose) p.mix(light, 0.35 * p.under(-20, 40));
  // big soft-edged areas a tone apart, as a wash that has dried
  if (!nose && p.part != "head") p.mix(dark, 0.14 * edge(blot(p, 0.2, seed + 2), 0.57, 0.06)).mix(light, 0.18 * edge(blot(p, 0.17, seed + 9), 0.6, 0.06));
  if (p.part == "pad" && p.y < 0.012) p.mix(dark, 0.8);
  OnEar e;
  if (ear) {
    const V2 ab = m.ear(p.x, p.y, p.z);
    e = {ab[0], ab[1], m.out(ab[0], ab[1])};
    if (p.on == "earIn") p.set(c["earIn"]).mix(coat, 0.25);
    p.mix(dark, 0.35 * edge(e.v, 0.93, 0.05));
  }
  if (pat == "freckled" || pat == "painted") {
    // where the grey has gone out of the skin: the edges of the ears, the trunk, the forehead, the throat
    const double bias = ear ? 0.5 * edge(e.v, 0.5, 0.9) - 0.05 : nose ? 0.2 - 0.16 * abs(p.s - 0.35) : p.part == "head" || p.part == "jaw" ? 0.13 : p.part == "neck" ? 0.05 * p.under(0, 60) : -0.1;
    const double f = blot(p, 0.05, seed + 3) + bias;
    p.mix(pink, 0.85 * edge(f, 0.62, 0.05));
    if (f > 0.45) p.mix(pink, 0.75 * spots(p, 0.017, 0.24, seed)).mix(dark, f > 0.62 ? 0.6 * spots(p, 0.019, 0.2, seed + 5) : 0);
  }
  if (pat == "dusty") {
    const double up = p.ny * 0.5 + (ear ? 0.35 * e.v - 0.1 : 0) + (p.y - 0.45) * 0.8 + (blot(p, 0.15, seed + 4) - 0.5) * 2.1;
    p.mix(dust, 0.62 * edge(up, 0.32, 0.12)).mix(dust, 0.35 * edge(up, 0.62, 0.05)).mix(dust, leg ? 0.6 * (1 - edge(p.y + (cloud(p.x, p.y, p.z, 0.06, seed) - 0.5) * 0.12, 0.06, 0.03)) : 0);
  }
  if (pat == "muddy") {
    const double y = p.y + (cloud(p.x, 0, p.z, 0.09, seed) - 0.5) * 0.3 + (noise(p.x, p.y * 0.25, p.z, 0.028, seed + 1) - 0.5) * 0.09, wet = 1 - edge(y, m.belly + 0.02, 0.012);
    p.mix(dust, 0.5 * (1 - edge(y, m.belly + 0.06, 0.03))).mix({dust[0] * 0.55, dust[1] * 0.55, dust[2] * 0.55}, 0.85 * wet).mix(dust, 0.7 * spots(p, 0.06, 0.13, seed + 2) * (1 - wet));
  }
  if (p.on.empty()) folds(p, dark, m, leg, 0.62 * (0.4 + 0.6 * t.body["folds"]) * (hair > 0.5 ? 0.3 : 1));
  if (p.on.empty() && (p.part == "head" || p.part == "jaw")) {
    // the lips, painted a little wider than the mouth is cut, so that their edge is drawn and not left to the mesh
    const double y = (p.y - m.head[1]) / m.hs, z = (p.z - m.head[2]) / m.hs, off = abs(y + 0.092 + 0.62 * (z - 0.072) + 0.004) / 1.18;
    p.mix(c["mouth"], 0.95 * edge(z, 0.055, 0.012) * (1 - edge(off, (0.0138 + 0.05 * max(0.0, z - 0.075)) * edge(z, 0.058, 0.03), 0.003)));
  }
  if (p.on == "ear") p.mix(dark, 0.5 * (1 - edge(abs(sin(atan2(e.b, e.a) * 5.5 + 3 * e.v * e.v * 0.4)), 0.1 * (1.3 - e.v), 0.08)) * edge(e.v, 0.12, 0.1));
  if (pat == "painted") festival(p, c, m, ear, e);
  if (hair > 0.4 && !ear) {
    const double s1 = strokes(p, 0.09, 0.013, 0.6, 1), s2 = strokes(p, 0.08, 0.017, 0.35, 7);
    p.mix(c["hairLight"], 0.5 * s2).mix(c["hair"], 0.6 * s1 + (p.part == "trunk" ? 0.35 * p.under(-10, 40) : 0));
  }
  if (p.on == "hairLock") p.set(coat).mix(c["hair"], edge(noise(p.x, p.y, p.z, 0.05, 3), 0.45, 0.1) * 0.6).mix(c["hairLight"], 0.55 * edge(noise(p.x, p.y, p.z, 0.04, 9), 0.62, 0.06));
}

// ---- what is not its skin ----------------------------------------------------------------------------------------------------------------------
void nails(Kit& k, const Str& bone, int n, double r) {
  k.sides([&](int s, const Str& side) {
    const V3 at = k.j(side + bone);
    const Skin skin = k.on(side + bone);
    for (int i = 0; i < n; i++) {
      const double f = double(i) / (n - 1), a = lerp(-68, 68, f) + 6 * s, big = 1.05 - 0.3 * abs(f - 0.5) * 2;
      k.bead("nail", {at[0] + sin(a * DEG) * r * 0.915, 0.0165, at[2] + 0.004 + cos(a * DEG) * r * 0.955}, {0.0155 * big, 0.0165 * big, 0.0068}, skin, {.rows = 7, .cols = 10, .turn = {-14, a, 0}});
    }
  });
}

/** Long hair on the breeds that have it: layers that hang from the sides, a cap on the head, stockings; a little fuzz on a calf. */
void fleece(Kit& k) {
  const double much = k.b("hair");
  if (much < 0.12) return;
  using Q = const ShagAt&;
  const double hs = headOf(k.traits), by = k.j("Body")[1];
  const auto h = k.local("Head", hs);
  const double top = h(0, 0.1, 0)[1], crown = h(0, 0.075, 0)[1];
  if (much < 0.45) {
    k.shag([&](Q q) { return q.part == "head" && q.y > crown ? 0.9 : q.part == "neck" && q.round > 55 ? 0.6 : q.part == "trunk" && q.round > 74 ? 0.4 : 0; }, {.len = 0.13 * much, .wide = 0.0021, .thick = 0.9, .droop = 0.35, .curl = 0.2, .points = 4, .sink = "hair", .gap = 0.027, .rise = 0.62});
    return;
  }
  // (a mammoth has two thousand locks: each is drawn plainly)
  const double full = k.detail, g = sqrt(0.42), brow = h(0, 0, 0.1)[2], cheek = h(0, -0.02, 0)[1], chin = h(0, -0.06, 0)[1];
  k.detail = 0.42 * full;
  const auto locks = [&](double len, double wide, double gap, double rise, Fn<Vec3(const Vec3& p, const Vec3& n)> way) {
    return ShagOptions{.len = len * much, .wide = wide, .thick = 0.34, .droop = 0.05, .points = 4, .on = "hairLock", .gap = gap * g, .rise = rise, .way = std::move(way), .vary = 0.6};
  };
  k.shag([](Q q) { return q.part == "trunk" && q.round > 18 ? 0.95 : q.part == "neck" && q.round > 0 ? 0.9 : 0; }, locks(0.1, 0.02, 0.043, 0.2, [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.6, -0.55, -0.6); }));
  k.shag([&](Q q) { return q.part == "trunk" && q.round <= 20 && q.y > by - 0.22 ? 1 : q.part == "neck" && q.round <= 0 ? 0.9 : 0; }, locks(0.165, 0.02, 0.043, 0.2, [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.25, -1, -0.28); }));
  // the skirt, almost to the ground
  k.shag([&](Q q) { return q.part == "trunk" && q.y <= by - 0.17 && q.round < 0 && abs(q.x) > 0.05 ? 1 : 0; }, locks(0.18, 0.021, 0.038, 0.12, [] { return Vec3(0, -1, -0.06); }));
  k.shag([](Q q) { return (q.part == "foreleg" || q.part == "hindleg") && q.y > 0.085 && q.s > 0.18 ? 0.9 : 0; }, locks(0.085, 0.0175, 0.04, 0.18, [] { return Vec3(0, -1, -0.1); }));
  ShagOptions cap = locks(0.095, 0.0135, 0.027, 0.34, [brow](const Vec3& p) { return Vec3(sign(p.x) * 0.5, -0.4, p.z > brow ? 0.9 : -0.6); });
  cap.droop = 0.2;
  k.shag([&](Q q) { return q.part != "head" ? 0 : q.y > top - 0.02 * hs ? 1 : q.z < brow && q.y > cheek ? 0.7 : 0; }, cap);
  k.shag([&](Q q) { return q.part == "jaw" || (q.part == "head" && q.y < chin) ? 0.9 : q.part == "nose" && q.s > 0.2 && q.s < 0.72 && q.n.z > -0.4 ? 0.5 : 0; }, locks(0.05, 0.0105, 0.028, 0.13, [] { return Vec3(0, -1, 0.05); }));
  k.detail = full;
}

/** The ears: a sheet of skin on a hinge, with ribs in it and an edge that is never quite flat. */
void sails(Kit& k) {
  const Str kind = k.opt("ears");
  const List<V2>& rim = earRim(kind);
  const double big = k.b("ears") * headOf(k.traits);
  const int rows = 17, cols = k.n(44);
  const Curve c = rimCurve(kind);
  double W = 0;
  for (const V2& r : rim) W = max(W, r[0]);
  const Sail at = sailOf(kind, k.j("LeftEar"));
  k.sides([&](int s, const Str& side) {
    for (const bool inner : {false, true}) k.coat(inner ? "earIn" : "ear", [&](Sink& sink) {
      Floats P(size_t(rows + 1) * (cols + 1) * 3), H(P.size()), uvs(size_t(rows + 1) * (cols + 1) * 2);
      List<Skin> skins;
      const double g = inner ? 1 : -1;
      for (int i = 0; i <= rows; i++) for (int j = 0; j <= cols; j++) {
        const double v = double(i) / rows, u = double(j) / cols;
        const Vec3 e = c(u);
        const double hinge = lerp(rim.front()[1], rim.back()[1], u) * 0.9, a = e.x * v - 0.016 * sin(PI * u) * (1 - v) * (1 - v), b = lerp(hinge, e.y, v), q = a / W, low = smoothstep(-0.05, -0.25, b);
        // it bellies out, falls in again at its edge, and waves along it; ribs run from the hinge to the edge
        const double ripple = sin(u * 17 + 0.6) * 0.011 * v * v * v + sin(u * 31) * 0.0035 * pow(v, 4), rib = 0.0028 * pow(max(0.0, cos(u * 6.5 * PI)), 6) * sin(PI * min(1.0, v * 1.05));
        const double roll = kind == "broad" ? -0.02 * pow(v, 6) * smoothstep(0.42, 0.16, u) : 0.03 * pow(v, 5) * smoothstep(0.5, 0.15, u);
        const double d = 0.03 * sin(PI * min(1.0, q * 0.9 + 0.05)) - 0.035 * q * q + ripple + 0.02 * low * v + roll + rib, th = 0.0055 * (1 - pow(v, 5)) * g;
        const Vec3 p = at.o.clone().addScaledVector(at.A, a * big).addScaledVector(at.B, (b - abs(roll) * 0.6) * big).addScaledVector(at.F, d * big + th);
        const int n = i * (cols + 1) + j;
        Vec3(p.x * s, p.y, p.z).toArray(P, n * 3);
        Vec3(at.F.x * g * s, at.F.y * g, at.F.z * g).toArray(H, n * 3);
        // (the pen's strokes of the hair's texture serve as the grain of the skin: fewer, and long)
        Vec2(u * 1.5, v * 0.55).toArray(uvs, n * 2);
        const double held = 0.75 * (1 - smoothstep(0, 0.16 * W, a)), far = smoothstep(0.3 * W, 0.8 * W, a), foot = smoothstep(-0.25 * rim[2][1], rim[8][1], b) * smoothstep(0, 0.3 * W, a);
        skins.push_back(k.skel.skin({{"Head", held}, {side + "Ear", (1 - held) * (1 - foot) * (1 - far)}, {side + "Ear2", (1 - held) * (1 - foot) * far}, {side + "EarLow", (1 - held) * foot}}));
      }
      addGrid(sink, rows + 1, cols + 1, P, [&](int i, int j) -> const Skin& { return skins[i * (cols + 1) + j]; }, {.hint = &H, .uvs = &uvs});
    });
  });
}

void parts(Kit& k) {
  const double hs = headOf(k.traits), t = 0.68 + 0.42 * k.b("bulk");
  const auto h = k.local("Head", hs);
  const Skin head = k.on("Head");
  k.eye({.at = h(EYE[0], EYE[1], EYE[2]), .r = 0.0175 * hs, .dir = {1, 0.02, 0.62}, .iris = 0.74, .pupil = 0.5, .lid = 22, .slant = -10});
  sails(k);
  k.cord("tongue", {h(0, -0.1, 0.06), h(0, -0.108, 0.09), h(0, -0.128, 0.126)}, Girth(0.007 * hs, 0.021 * hs), k.on("Jaw"));
  if (k.b("tusks") > 0.02) {
    const Tusk q = tuskOf(k.traits, h);
    k.sides([&](int s) { k.spike("tusk", mapped(q.line, [&](const V3& p) { return Vec3(p[0] * s, p[1], p[2]); }), q.r, head, {.tip = q.tip, .cols = k.n(10), .steps = 14}); });
  }
  nails(k, "Paw", 5, 0.066 * t);
  nails(k, "Toe", 4, 0.06 * t);
  // the end of the tail: two rows of wire
  const Str& last = k.skel.roles.tail.back();
  const V3 end = k.j(last);
  const double long_ = k.b("tail"), len = 0.075 * long_;
  for (int i = 0; i < 11; i++) {
    const double y = end[1] - (0.01 + 0.06 * (i / 10.0)) * long_;
    for (const int s : {1, -1}) k.lock({0.006 * s, y, end[2] + 0.004}, {0.32 * s, -1, i % 2 ? 0.25 : -0.3}, {.len = len * (0.8 + 0.3 * ((i * 7) % 3)), .wide = 0.0085, .thick = 0.6, .skin = k.on(last), .points = 3, .sink = "hair"});
  }
  fleece(k);
  // places: the end of the trunk and what it winds round, the rider behind the ears, a bird's perch
  const V3 t8 = k.j("Trunk8"), n1 = k.j("Neck1"), hip = k.j("Hips");
  const auto on = [&](double y, double z) { return k.flesh.hit({0, y, z}, {0, 1, 0}, 2, true).value_or(Vec3(0, y + 0.15, z)); };
  k.anchor("trunkTip", {.bone = "Trunk10", .at = tipOf(k.skel), .up = {0, 0, 1}, .ahead = {0, -1, 0}, .r = 0.025 * hs});
  k.anchor("trunkHold", {.bone = "Trunk8", .at = {0, t8[1] - 0.012, t8[2] - 0.062 * hs}, .up = {0, 0, 1}, .ahead = {0, -1, 0}, .r = 0.04 * hs});
  k.anchor("rider", {.bone = "Chest", .at = on(n1[1] - 0.03, n1[2] - 0.02), .r = 0.13 * k.b("bulk")});
  k.anchor("perch", {.bone = "Hips", .at = on(hip[1] - 0.05, hip[2]), .r = 0.12 * k.b("bulk")});
  k.anchor("nose", {.bone = "Head", .at = h(0, 0.02, 0.215), .up = {0, 0.3, 1}, .ahead = {0, 0, 1}, .r = 0.06 * hs});
  k.anchor("mouth", {.bone = "Jaw", .at = h(0, -0.13, 0.13), .r = 0.03 * hs});
  // lashes
  k.sides([&](int s, const Str& side) {
    for (int i = 0; i < 5; i++) {
      const double v = i / 4.0 - 0.5;
      const V3 e = h(0.0965 + 0.0145 - 0.01 * abs(v), 0.0062 - 0.006 * v * v, 0.1285 + 0.0115 + v * 0.026);
      k.lock({e[0] * s, e[1], e[2]}, {0.95 * s, 0.16 - 0.3 * abs(v), 0.55 + v * 0.9}, {.len = 0.0135 * hs, .wide = 0.0018 * hs, .thick = 0.8, .droop = 0.08, .skin = k.on(side + "Lid"), .points = 3, .sink = "hair"});
    }
  });
}

// ---- the trunk and the ears, in poses ----------------------------------------------------------------------------------------------------------
using A = ClipContext;
constexpr Vec3 X(1, 0, 0), Y(0, 1, 0), Z(0, 0, 1);
Quat about(const Vec3& axis, double degrees) { return Quat().setFromAxisAngle(axis, degrees * DEG); }
/** How a pose has turned a bone so far. */
Quat turnOf(const APose& p, std::string_view bone) { const Quat* q = p.turns.get(bone); return q ? *q : Quat(); }

struct Placed { Vec3 p; Quat q; };
/** Where a bone is in a pose before it is solved, reference units: enough of the solver's own reckoning for the trunk to be aimed by. */
Placed place(const APose& p, const A& a, std::string_view bone) {
  const Skel& s = p.skel;
  List<int> way;
  for (int i = s.index[bone]; i >= 0; i = s.parent[i]) way.insert(way.begin(), i);
  Vec3 at = s.at[0].clone().add(Vec3(p.x, p.y, p.z).multiplyScalar(a.L));
  Quat q = about(Y, p.left).multiply(about(X, -p.up)).multiply(about(Z, p.roll)).multiply(turnOf(p, s.names[0]));
  // (lying, its height is that of its belly, or of its flank)
  if (p.lie > 0) { const double w = a.body["bulk"]; at.y = lerp(at.y, hypot((0.1 + 0.205 * w) * cos(p.roll * DEG), 0.172 * w * sin(p.roll * DEG)) - p.sink * a.L, clamp(p.lie, 0, 1)); }
  for (size_t i = 1; i < way.size(); i++) {
    at.add(s.at[way[i]].clone().sub(s.at[way[i - 1]]).applyQuaternion(q));
    q.multiply(turnOf(p, s.names[way[i]]));
  }
  return {at, q};
}
/** The root of the trunk, and how the head is turned that it hangs on. */
Placed rootOf(const APose& p, const A& a) {
  Placed w = place(p, a, "Head");
  w.p.add(p.skel.where(TRUNK()[0]).clone().sub(p.skel.where("Head")).applyQuaternion(w.q));
  return w;
}
/** Its bones as they are modelled, from joint to joint and to the tip. */
List<Vec3> bonesOf(const Skel& s) {
  return mapped(TRUNK(), [&](const Str& b, int i) -> Vec3 { return (i < N - 1 ? s.where(TRUNK()[i + 1]) : Vec3(tipOf(s))).clone().sub(s.where(b)); });
}

/** A number along the trunk (0 its root, 1 its tip): one for all of it, or a few at even steps. */
struct Along {
  double v[6]{};
  int n = 0;
  constexpr Along() = default;
  constexpr Along(double all) : v{all}, n(1) {}
  constexpr Along(std::initializer_list<double> few) { for (const double e : few) v[n++] = e; }
  constexpr explicit operator bool() const { return n > 0; }
  double operator()(double s) const {
    if (n < 2) return v[0];
    const double f = s * (n - 1);
    const int i = static_cast<int>(min(double(n - 2), floor(f)));
    const double t = f - i;
    return lerp(v[i], v[i + 1], t * t * (3 - 2 * t));
  }
};
struct Coil {
  /** Added to the way it hangs, degrees: over 0 forward and up. */
  Along add;
  /** The way it points, whatever the head does: 0 straight down, 90 ahead, 180 up; under 0 back between the legs. `k` how much of it. */
  Along to;
  double k = 1;
  /** Swung to its left, and what points ahead turned to the left, degrees. */
  Along side, yaw;
};
/** The trunk set, bone by bone, as directions in the world, so that it hangs whatever the head does. What would go into the ground lies along it. */
APose& trunk(APose& p, const A& a, const Coil& o) {
  Placed w = rootOf(p, a);
  const double k = o.to ? o.k : 0;
  const List<Vec3> bones = bonesOf(p.skel);
  for (int i = 0; i < N; i++) {
    const Vec3& bone = bones[i];
    const double far = bone.length(), f = i / double(N - 1), up = lerp(atan2(bone.z, -bone.y) / DEG + o.add(f), o.to(f), k) * DEG;
    Vec3 d = Vec3(0, -cos(up), sin(up)).applyAxisAngle(Z, o.side(f) * DEG).applyAxisAngle(Y, (o.yaw(f) + p.left) * DEG);
    const double ground = trunkWide((i + 1.0) / N) * 0.9 + 0.004, most = clamp((w.p.y - ground) / (1.7 * far), -0.5, 1);
    if (-d.y > most) { const Vec3 g = Vec3(d.x, 0, d.z + 0.12).normalize().multiplyScalar(sqrt(1 - most * most)); d.set(g.x, -most, g.z); }
    const Quat turn = Quat().setFromUnitVectors(bone.clone().normalize(), d.clone().applyQuaternion(w.q.clone().invert()));
    p.turns.set(TRUNK()[i], turn);
    w.q.multiply(turn);
    w.p.addScaledVector(d, far);
  }
  return p;
}
/**
 * The tip of the trunk brought to a place (reference units, in the world), `k` of the way from how it is: the whole of
 * it bends as much as the distance asks, more towards the tip, and swings over at its root. `hook` curls the last joints
 * (degrees, over 0 back towards the mouth).
 */
void reach(APose& p, const A& a, const Vec3& to, double k = 1, double hook = 0) {
  static constexpr double WEIGHT[N] = {0.25, 0.4, 0.65, 0.9, 1.1, 1.25, 1.3, 1.2, 1.05, 0.9}, SHARE[] = {0.4, 0.28, 0.2, 0.12};
  const Placed w = rootOf(p, a);
  const List<Vec3> bones = bonesOf(p.skel);
  const Vec3 goal = to.clone().sub(w.p).applyQuaternion(w.q.clone().invert()), way = goal.clone().normalize();
  const double far = goal.length();
  Quat root[N], out[N];
  const auto tip = [&](double c) {
    Vec3 e;
    Quat r;
    for (int i = 0; i < N; i++) {
      out[i] = root[i].clone().multiply(about(X, c * WEIGHT[i] + (i < N - 4 ? 0 : hook / 4)));
      r.multiply(out[i]);
      e.add(bones[i].clone().applyQuaternion(r));
    }
    return e;
  };
  double bend = 0;
  for (int n = 0; n < 7; n++) {
    double lo = 0, hi = 46;
    for (int i = 0; i < 15; i++) { const double c = (lo + hi) / 2; if (tip(c).length() > far) lo = c; else hi = c; }
    bend = (lo + hi) / 2;
    const Quat t = Quat().setFromUnitVectors(tip(bend).normalize(), way);
    for (int i = 0; i < 4; i++) root[i].premultiply(Quat().slerp(t, SHARE[i]));
  }
  tip(bend);
  for (int i = 0; i < N; i++) p.turns.set(TRUNK()[i], turnOf(p, TRUNK()[i]).slerp(out[i], clamp(k, 0, 1)));
}
/** The mouth, and a place on the ground before it (leg lengths ahead of the forefeet, and to its left), in the world. */
Vec3 mouthAt(const APose& p, const A& a) {
  const Placed h = place(p, a, "Head");
  const double hs = p.skel.where("LeftEye").x / 0.099;
  return Vec3(0, -0.128, 0.128).multiplyScalar(hs).applyQuaternion(h.q).add(h.p);
}
Vec3 ground(const APose& p, const A& a, double ahead, double left = 0, double up = 0) { return {left * a.L, 0.018 + up * a.L, p.skel.where("LeftPaw").z + (ahead + 0.62) * a.L}; }
/** `out` degrees out from the neck (about 65 is spread as wide as they go), and a flap of `flap` degrees at `at` rounds that runs out along them. */
struct Fan { double out = 0, flap = 0, at = 0; };
APose& ears(APose& p, const Fan& o, char side = 0) {
  for (const auto& [S, n, g] : {std::tuple('L', "Left", 1), std::tuple('R', "Right", -1)}) {
    if (side && side != S) continue;
    const Str ear = Str(n) + "Ear";
    const double out = max(-16.0, o.out + o.flap * wave(o.at));
    p.turn(ear, 0, -out * 0.8 * g, 0).turn(ear + "2", 0, -(out * 0.2 + o.flap * 0.75 * wave(o.at - 0.15)) * g).turn(ear + "Low", 0, -o.flap * 0.6 * wave(o.at - 0.21) * g);
  }
  return p;
}
/** What the trunk does when it does nothing: it swings a little and feels about with its tip. `n` whole rounds in `u`. */
Coil idle(double u, double n = 1, double much = 1) {
  return {
    .add = {2 * much * wave(u * n), 3 * much * wave(u * n - 0.1), 8 * much * wave(u * n - 0.25), 26 * much * max(0.0, wave(u * n - 0.35)) + 8 * much * wave(u * n * 2)},
    .side = {4 * much * wave(u * n + 0.2), 5 * much * wave(u * n + 0.1), 6 * much * wave(u * n), 8 * much * wave(u * n - 0.12)},
  };
}
/** Curled as it holds something before the tusks, and swinging a little with it. */
constexpr Along HELD{28, 40, 20, -40, -130, -215};
Along held(double much, double at) { Along c = HELD; for (int i = 0; i < c.n; i++) c.v[i] += much * wave(at - 0.05 * i); return c; }

/** Down on its belly, `k` of the way: forelegs out ahead, hind legs folded under. */
void rest(APose& p, double k) {
  const double d = smoothstep(0, 1, k);
  p.lie = d;
  p.sink = 0.015 * d;
  p.leg("H", {.out = 0.16 * d, .ahead = 0.34 * d, .lay = d, .splay = 24 * d});
  p.leg("F", {.out = 0.04 * d, .ahead = 0.5 * d, .lay = d});
}
/** The head let down until the trunk has laid itself out over the ground. */
void doze(APose& p, const A& a, double k, double more = 0) {
  p.neck({.up = -13 * k, .left = 5 * k}).head({.up = -5 * k, .tilt = 5 * k});
  p.tail({.sweep = 40 * k});
  trunk(p, a, {.add = {0, 0, lerp(6, 4, k), 14 + more * 0.3}, .yaw = {0, 8 * k, lerp(22, 60, k), lerp(46, 150, k) + more}});
}
/** One round of eating (4 seconds), `k` of the way into it. */
void feed(APose& p, const A& a, double t, double k) {
  const double home = keys(t, {{1.15, 0}, {2.05, 1}, {2.5, 1}, {3.5, 0}}), tug = hold(t, 0.72, 0.95, 1.05, 1.25), left = keys(t, {{0, 0.16}, {0.6, 0.24}, {1.2, 0.24}, {2.4, 0}, {3.4, 0.05}, {4, 0.16}});
  p.neck({.up = (-6 * (1 - home) + 2 * home - 3 * tug) * k}).head({.up = (-3 * (1 - home) + 5 * home) * k});
  p.y -= 0.015 * k * (1 - home);
  p.jaw((12 * hold(t, 1.7, 2.05, 2.25, 2.5) + 5 * hold(t, 2.4, 2.6, 3.8, 4) * max(0.0, wave(t * 2.2)) + 5 * (1 - ramp(t, 0, 0.3)) * max(0.0, wave(t * 2.2))) * k);
  p.look(0, -12 * k * (1 - home));
  trunk(p, a, idle(0));
  reach(p, a, ground(p, a, 0.2 - 0.12 * tug, left, 0.05 * hold(t, 2.9, 3.4, 3.5, 4) + 0.03 * tug), k, 90 * hold(t, 0.35, 0.8, 2.1, 2.5));
  reach(p, a, mouthAt(p, a), k * home, 60);
}
/** The trumpet: the trunk out and up in an S, the ears wide, `k` of the pose and `s` of the sound. */
void blare(APose& p, const A& a, double k, double s, double t) {
  carried(p, a);
  p.neck({.up = 10 * k}).head({.up = 9 * k + 0.8 * s * wave(t * 11)});
  p.up += 3 * k;
  p.jaw(17 * s + 1.5 * s * wave(t * 11));
  p.spine({.arch = 5 * (k - s) - 4 * s});
  p.tail({.up = 20 * k});
  p.blink(0.5 * s);
  ears(p, {.out = 52 * k, .flap = 7 * s, .at = t * 3});
  trunk(p, a, {.to = {66, 112, 128 + 4 * s * wave(t * 11), 84 + 6 * s * wave(t * 11)}, .k = k});
}

// ---- its clips ---------------------------------------------------------------------------------------------------------------------------------
/** One of the plan's clips, but for the ears, which are this animal's own. */
void planned(const char* name, APose& p, double t, double u, const A& a) {
  QUADRUPED()[name].fn(p, t, u, a);
  p.turns.remove("LeftEar");
  p.turns.remove("RightEar");
}
/** The same with the ears and the trunk over it. */
AnimalClip with(const char* name, ClipFn more, ClipMore o = {}) {
  o.fn = [name, more = std::move(more)](APose& p, double t, double u, const A& a) { planned(name, p, t, u, a); more(p, t, u, a); };
  return QUADRUPED()[name].with(o);
}

OwnClips going() {
  constexpr auto act = clipOf;
  return {
    {"Trot", std::nullopt}, {"Canter", std::nullopt}, {"Jump", std::nullopt},
    {"Idle", with("Idle", [](APose& p, double t, double u, const A& a) {
      ears(p, {.out = 4, .flap = 15 * (0.55 + 0.45 * wave(u - 0.2)), .at = u * 4}).turn("LeftEar", 0, -3 * hold(t, 2, 2.4, 3, 3.6));
      trunk(p, a, idle(u));
    })},
    {"LookAround", with("LookAround", [](APose& p, double t, double u, const A& a) {
      const double l = keys(t - 0.25, {{0, 0}, {0.7, 0}, {1.3, 42}, {2.7, 38}, {3.5, -30}, {4.9, -44}, {5.8, 0}, {6.75, 0}}), sniff = hold(t, 1, 1.9, 2.3, 3.1) + hold(t, 3.5, 4.3, 4.8, 5.7);
      ears(p, {.out = 14 + 16 * sniff, .flap = 7, .at = u * 5});
      trunk(p, a, {.add = idle(u, 2, 0.5).add, .to = {30, 62, 82, 96 + 12 * wave(t * 2)}, .k = 0.75 * sniff, .side = {l * 0.1, l * 0.22}, .yaw = l * 0.7});
    })},
    {"Alert", with("Alert", [](APose& p, double t, double u, const A& a) {
      ears(p, {.out = 58, .flap = 3, .at = u * 2});
      p.neck({.up = -4});
      trunk(p, a, {.to = {44, 84, 118, 92 + 14 * wave(t * 1.5)}, .yaw = {0, 10 * wave(u), 26 * wave(u - 0.05), 40 * wave(u - 0.1)}});
    })},
    {"Walk", with("Walk", [](APose& p, double, double u, const A& a) {
      ears(p, {.out = 4, .flap = 9, .at = u * 2 + 0.1});
      trunk(p, a, {.add = {3 * wave(u * 2 + 0.3), 5 * wave(u * 2 + 0.2), 10 * wave(u * 2 + 0.05), 12 + 14 * wave(u * 2 - 0.1)}, .side = {4 * wave(u + 0.05), 6 * wave(u - 0.03), 9 * wave(u - 0.12), 12 * wave(u - 0.2)}});
    })},
    {"Run", act("Hurry", "move", "rush", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 1);
      p.neck({.up = 5}).head({.up = 2});
      stride(p, a.gaits["rush"], u);
      p.level(0.7);
      p.jaw(5);
      p.tail({.wave = 6, .at = u * 2, .turns = 0.4, .dip = 5});
      ears(p, {.out = 22, .flap = 15, .at = u * 2 + 0.2});
      trunk(p, a, {.to = {26 + 4 * wave(u * 2), 46 + 6 * wave(u * 2 - 0.1), 30 + 10 * wave(u * 2 - 0.2), 74 + 16 * wave(u * 2 - 0.3)}, .side = {5 * wave(u), 7 * wave(u - 0.08), 10 * wave(u - 0.16), 10 * wave(u - 0.24)}});
    }, {})},
    {"WalkBack", with("WalkBack", [](APose& p, double, double u, const A& a) {
      ears(p, {.out = 30, .flap = 6, .at = u * 2});
      trunk(p, a, {.add = {6, 10, 14, 40 + 12 * wave(u * 2)}, .side = {4 * wave(u), 8 * wave(u - 0.1)}});
    })},
    {"TurnLeft", with("TurnLeft", [](APose& p, double, double u, const A& a) {
      ears(p, {.out = 8, .flap = 9, .at = u * 2});
      trunk(p, a, {.add = {4, 6, 8, 20 + 10 * wave(u * 2)}, .side = {10, 14 + 3 * wave(u), 18 + 5 * wave(u)}});
    })},
    {"TurnRight", with("TurnRight", [](APose& p, double, double u, const A& a) {
      ears(p, {.out = 8, .flap = 9, .at = u * 2});
      trunk(p, a, {.add = {4, 6, 8, 20 + 10 * wave(u * 2)}, .side = {-10, -14 + 3 * wave(u), -18 + 5 * wave(u)}});
    })},
    // on its toes, which nobody would think it could, feeling out the ground ahead
    {"Sneak", act("Tiptoe", "move", "stalk", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 0.5);
      p.neck({.up = -9}).head({.up = 6});
      stride(p, a.gaits["stalk"], u);
      p.shift("*", {.tip = 9});
      p.y += 0.02;
      p.level(0.8);
      p.tail({.up = 18, .wave = 5, .at = u, .turns = 0.5});
      p.look(8 * wave(u));
      ears(p, {.out = 34, .flap = 4, .at = u * 2});
      trunk(p, a, {.to = {42, 62, 46 + 8 * wave(u * 2), 74 + 16 * wave(u * 2 - 0.15)}, .yaw = {6 * wave(u), 12 * wave(u - 0.1), 22 * wave(u - 0.18)}});
    }, {})},
    // the trunk is the pipe it breathes through
    {"Swim", with("Swim", [](APose& p, double, double u, const A& a) {
      ears(p, {.out = 10, .flap = 12, .at = u});
      p.neck({.up = 6});
      trunk(p, a, {.to = {96, 132 + 4 * wave(u), 150 + 5 * wave(u - 0.1), 122 + 8 * wave(u - 0.2)}, .side = 4 * wave(u + 0.2)});
    }, {.length = 1.3, .speed = 0.7})},

    {"LieDown", act("Lie down", "rest", 2.6, false, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // on its knees first, then the hips go down and the whole weight after them
      rest(p, keys(t, {{0.4, 0}, {2.1, 1.0}, {2.6, 1}}));
      const double f = hold(t, 0.1, 1, 1.1, 2.2);
      p.up -= 9 * f;
      p.neck({.up = 8 * f});
      p.level(0.6);
      ears(p, {.out = 10 * f, .flap = 9 * (1 - ramp(t, 2.2, 2.6)), .at = u * 2});
      trunk(p, a, {.add = {10 * f, 14 * f, 24 * f + 6 * ramp(t, 1.5, 2.6), 40 * f + 14 * ramp(t, 1.5, 2.6)}});
    }, {.into = "Lie"})},
    {"Lie", act("Lie", "rest", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      rest(p, 1);
      p.breathe(u * 2, 1.3);
      p.neck({.up = 2 * wave(u + 0.3), .left = 9 * wave(u)}).head({.left = 6 * wave(u), .tilt = 3 * wave(u + 0.2)});
      p.tail({.sweep = 24, .wave = 4, .at = u});
      p.blink(blinks(t, 0.7, 2.9, 4.8));
      ears(p, {.flap = 12 * (0.6 + 0.4 * wave(u)), .at = u * 3});
      trunk(p, a, {.add = {0, 0, 6, 14}, .yaw = {6 * wave(u), 10 * wave(u - 0.05), 22 + 12 * wave(u - 0.1), 46 + 20 * wave(u - 0.15)}});
    }, {})},
    {"FallAsleep", act("Fall asleep", "rest", 3, false, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      rest(p, 1);
      doze(p, a, keys(t, {{0, 0}, {0.8, 0.4}, {1.3, 0.22}, {2.6, 1}, {3, 1}}));
      p.blink(keys(t, {{0, 0}, {0.7, 0.7}, {1.2, 0.3}, {2.1, 1}}));
      ears(p, {.out = -4 * ramp(t, 1.4, 2.6), .flap = 8 * (1 - ramp(t, 1.4, 2.4)), .at = u * 2});
    }, {.into = "Sleep"})},
    {"Sleep", act("Sleep", "rest", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      rest(p, 1);
      p.breathe(u, 2.4);
      doze(p, a, 1, 7 * wave(u - 0.2));
      p.blink(1);
      ears(p, {.out = -4, .flap = 13 * hold(t, 3.4, 3.6, 4.1, 4.6), .at = t * 1.6});
    }, {})},
    {"GetUp", act("Get up", "rest", 2.2, false, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // it rocks back, throws its head up, and the forehand comes first
      const double back = hold(t, 0, 0.35, 0.45, 0.9), g = 1 - ramp(t, 0, 1);
      rest(p, 1 - ramp(t, 0.45, 1.8));
      p.up += 11 * hold(t, 0.4, 0.9, 1, 1.9);
      p.neck({.up = 9 * hold(t, 0.35, 0.8, 1, 1.8) - 5 * back});
      p.level(0.5);
      ears(p, {.out = 16 * hold(t, 0.4, 0.8, 1.3, 2.1), .flap = 6 * hold(t, 0.2, 0.6, 1.6, 2.2), .at = u * 3});
      trunk(p, a, {.add = {12 * back, 20 * back, lerp(6, 0, ramp(t, 0.3, 1.8)), lerp(14, 0, ramp(t, 0.3, 1.8))}, .to = {40, 66, 60, 80}, .k = 0.6 * hold(t, 0.4, 0.95, 1.1, 2), .yaw = {0, 10 * g, 22 * g, 46 * g}});
    }, {.into = "Idle"})},

    // the trunk eats: it feels for a tuft, winds round it, pulls, and carries it home under the tusks
    {"EatStart", act("Trunk down to eat", "eat", 1, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      feed(p, a, 0, ramp(t, 0, 1));
      ears(p, {.flap = 10 * wave(t * 0.5), .at = t});
      p.breathe(t * 0.5, 0.6);
    }, {.into = "Eat"})},
    {"Eat", act("Pull up grass and eat it", "eat", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.breathe(u * 2, 0.6);
      p.head({.left = 3 * wave(u), .tilt = 2 * wave(u * 2)});
      lean(p, 0.5 * wave(u));
      feed(p, a, t, 1);
      ears(p, {.out = 3, .flap = 12, .at = u * 4});
      p.tail({.left = 9 * wave(u * 2), .wave = 9, .at = u * 2});
      p.blink(blinks(t, 0.7, 2.7));
    }, {.marks = {{"pull", 1.05}, {"mouth", 2.1}}})},
    {"EatEnd", act("Trunk up again", "eat", 1, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      feed(p, a, 0, 1 - ramp(t, 0, 1));
      p.jaw(5 * max(0.0, wave(t * 2.5)) * (1 - ramp(t, 0.6, 1)));
      ears(p, {.flap = 8 * wave(t * 0.5), .at = t});
    }, {.into = "Idle"})},
    {"Drink", act("Drink with the trunk", "eat", 5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // it draws a trunkful, lifts its head, and blows it into its mouth
      const double up = hold(t, 1.9, 2.7, 3.7, 4.5), k = keys(t, {{1.7, 0}, {2.6, 1}, {3.75, 1}, {4.7, 0}});
      p.breathe(u, 1.4);
      p.neck({.up = 12 * up}).head({.up = 13 * up});
      p.jaw(16 * hold(t, 2.3, 2.7, 3.6, 3.95));
      reach(p, a, ground(p, a, 0.12, 0.02 * wave(u), 0.015 + 0.012 * wave(u * 5) * (1 - k)));
      reach(p, a, mouthAt(p, a), k, 20);
      ears(p, {.out = 4, .flap = 10, .at = u * 4});
      p.blink(max(blinks(t, 0.9), 0.7 * hold(t, 2.7, 2.9, 3.4, 3.7)));
    }, {.marks = {{"draw", 0.3}, {"pour", 2.8}}})},
    {"Sniff", act("Feel about with the trunk", "eat", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.breathe(u * 2, 0.7);
      p.neck({.left = 7 * wave(u - 0.03)}).head({.left = 5 * wave(u - 0.03)});
      p.look(6 * wave(u), -14);
      reach(p, a, ground(p, a, 0.32 + 0.12 * wave(u * 2 + 0.25), 0.42 * wave(u), 0.03 + 0.03 * max(0.0, wave(t * 1.5))), 1, -46);
      ears(p, {.out = 10, .flap = 8, .at = u * 3});
      p.tail({.wave = 7, .at = u * 2});
      p.blink(blinks(t, 1.7));
    }, {})},
  };
}

/** How it feels, and what it does about it. */
OwnClips feeling() {
  constexpr auto act = clipOf;
  return {
    {"Call", act("Trumpet", "voice", 2, false, [](APose& p, double t, double, const A& a) { blare(p, a, hold(t, 0.1, 0.55, 1.25, 1.9), hold(t, 0.4, 0.55, 1.2, 1.45), t); }, {.marks = {{"call", 0.45}}})},
    {"Yawn", with("Yawn", [](APose& p, double t, double, const A& a) {
      const double k = hold(t, 0.3, 1.1, 1.6, 2.3);
      p.gape *= 0.62;
      ears(p, {.out = 20 * k, .flap = 6 * k, .at = t});
      trunk(p, a, {.to = {70, 110, 90, 30}, .k = 0.8 * k});
    })},
    {"Happy", with("Happy", [](APose& p, double, double u, const A& a) {
      ears(p, {.out = 24, .flap = 24, .at = u * 2});
      p.gape *= 0.8;
      trunk(p, a, {.to = {52 + 8 * wave(u * 2), 96 + 14 * wave(u * 2 - 0.12), 126 + 18 * wave(u * 2 - 0.22), 92 + 26 * wave(u * 2 - 0.32)}, .side = {9 * wave(u), 14 * wave(u - 0.08), 20 * wave(u - 0.16)}});
    })},
    {"Scared", with("Scared", [](APose& p, double t, double u, const A& a) {
      p.y += 0.08;
      ears(p, {.out = -10, .flap = 2, .at = t * 5});
      trunk(p, a, {.to = {4, -16, -70 + 3 * wave(t * 10), -150}, .side = 3 * wave(u)});
    })},
    {"ShakeOff", with("ShakeOff", [](APose& p, double t, double, const A& a) {
      const auto f = [&](double d) { return hold(t, 0.12 + d, 0.3 + d, 0.8 + d, 1.05 + d) * wave(t * 6 - d * 2.2); };
      const double out = 22 * hold(t, 0.1, 0.3, 0.9, 1.3);
      // the ears slap against the neck, one and then the other
      ears(p, {.out = out + 26 * f(0.04)}, 'L').turn("RightEar", 0, out - 26 * f(0.04)).both("Ear2", 0, -14 * f(0.1));
      trunk(p, a, {.add = {0, 6, 14, 30 * hold(t, 0.1, 0.4, 1, 1.4)}, .side = {14 * f(0.02), 24 * f(0.06), 34 * f(0.12), 40 * f(0.18)}});
    })},
    {"Stretch", with("Stretch", [](APose& p, double t, double, const A& a) {
      const double f = hold(t, 0.1, 0.8, 1.3, 2);
      ears(p, {.out = 14 * f, .flap = 5 * f, .at = t});
      trunk(p, a, {.to = {50, 78, 88, 96}, .k = f});
    })},
    // broad and tall: the ears out, the tusks up, a forefoot that scrapes the dust
    {"Threaten", act("Threaten", "fight", 3, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double s = hold(t, 0.3, 0.6, 1.5, 1.9), kick = wave((t - 0.45) / 0.55);
      p.up += 4;
      p.z -= 0.03 * wave(u);
      p.neck({.up = 11}).head({.up = 5 - 5 * wave(u * 2), .left = 6 * wave(u), .tilt = 3 * wave(u + 0.1)});
      p.leg("FR", {.up = 0.07 * s * (1 + 0.4 * kick), .ahead = 0.16 * s * kick - 0.04 * s, .flat = 1 - 0.6 * s, .tip = 14 * s, .flex = 26 * s});
      lean(p, 0.8 * s);
      p.jaw(4);
      p.breathe(u * 3);
      p.tail({.up = 32, .wave = 5, .at = u * 2});
      ears(p, {.out = 66, .flap = 5, .at = u * 3});
      p.blink(0.12);
      trunk(p, a, {.to = {24, 22 + 10 * wave(u * 2), 8 + 18 * wave(u * 2 - 0.12), 34 + 40 * wave(u * 2 - 0.22)}, .side = {6 * wave(u), 12 * wave(u - 0.1), 18 * wave(u - 0.2)}});
    }, {})},
    {"Attack", act("Strike with the tusks", "fight", 1.3, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // the head goes down and back, and comes up under whatever is there with the whole forehand behind it
      const double w = hold(t, 0, 0.38, 0.42, 0.62), s = hold(t, 0.46, 0.66, 0.76, 1.3), step = hold(t, 0.42, 0.54, 0.54, 0.66);
      p.z += -0.1 * w + 0.2 * s;
      p.y += -0.07 * w - 0.01 * s;
      p.up += -5 * w + 6 * s;
      p.spine({.arch = 8 * w - 6 * s});
      p.neck({.up = -15 * w + 13 * s}).head({.up = -15 * w + 17 * s, .tilt = 7 * s});
      p.leg("FL", {.up = 0.09 * step, .ahead = 0.24 * s, .flex = 30 * step});
      p.leg("H", {.tip = 14 * s});
      p.jaw(8 * s);
      p.tail({.up = 26 * s});
      ears(p, {.out = 30 * w + 52 * s, .flap = 10 * s, .at = t * 2});
      trunk(p, a, {.to = {10, -30, -110, -190}, .k = max(w, hold(t, 0.3, 0.4, 0.66, 1.2))});
    }, {.marks = {{"bite", 0.64}}})},
    {"Hurt", with("Hurt", [](APose& p, double t, double, const A& a) {
      const double k = hold(t, 0, 0.09, 0.3, 0.75);
      ears(p, {.out = 40 * k, .flap = 14 * k, .at = t * 3});
      trunk(p, a, {.to = {46, 96, 120, 60}, .k = 0.8 * k});
    })},
    {"Die", with("Die", [](APose& p, double t, double, const A& a) {
      p.neck({.up = 8 * ramp(t, 0.8, 1.5)});
      ears(p, {.out = 30 * hold(t, 0, 0.3, 0.6, 1.1), .flap = 10 * hold(t, 0.8, 1, 1.05, 1.5), .at = t * 2});
      trunk(p, a, {.to = {48, 92, 100, 70}, .k = 0.8 * hold(t, 0.02, 0.35, 0.5, 1.05), .yaw = 16 * ramp(t, 0.8, 1.4)});
    }, {.length = 2.4})},
    {"Dead", act("Lie dead", "fight", 1, true, [](APose& p, double t, double u, const A& a) {
      planned("Dead", p, t, u, a);
      p.neck({.up = 8});
      trunk(p, a, {.yaw = 16});
    }, {})},
    {"Sit", with("Sit", [](APose& p, double, double u, const A& a) {
      ears(p, {.out = 6, .flap = 12, .at = u * 3});
      trunk(p, a, idle(u));
    })},
    {"SitDown", with("SitDown", [](APose& p, double t, double, const A& a) {
      const double k = hold(t, 0, 0.4, 0.7, 1.1);
      ears(p, {.out = 12 * k + 6 * ramp(t, 0.6, 1.1), .flap = 6 * k, .at = t});
      trunk(p, a, {.to = {40, 60, 50, 80}, .k = 0.6 * hold(t, 0.1, 0.5, 0.6, 1.1)});
    })},
    {"StandUp", with("StandUp", [](APose& p, double t, double, const A& a) {
      ears(p, {.out = 6 * (1 - ramp(t, 0.3, 0.9)), .flap = 8 * hold(t, 0, 0.3, 0.5, 0.9), .at = t});
      trunk(p, a, {.to = {40, 60, 50, 80}, .k = 0.7 * hold(t, 0.0, 0.4, 0.5, 0.9)});
    })},

    {"Rumble", act("Rumble, too low to hear", "voice", 3, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.breathe(u, 1.6);
      p.neck({.up = 5}).head({.up = 2 + 0.5 * wave(t * 8), .left = 4 * wave(u)});
      p.jaw(4 + 1.2 * wave(t * 8));
      p.turn("Neck1", 0.4 * wave(t * 8));
      p.blink(0.45);
      ears(p, {.out = 26, .flap = 9, .at = u * 2});
      p.tail({.wave = 7, .at = u});
      Coil c = idle(u, 1, 0.6);
      c.to = {16, 20, 6, -10}, c.k = 0.4;
      trunk(p, a, c);
    }, {})},
    {"Trumpet", act("Trumpet with a foot in the air", "voice", 3, false, [](APose& p, double t, double, const A& a) {
      const double k = hold(t, 0.35, 0.95, 2, 2.75), f = hold(t, 0.4, 1, 1.9, 2.5);
      blare(p, a, k, hold(t, 0.85, 1, 1.95, 2.25), t);
      p.up += 7 * k;
      p.y -= 0.03 * hold(t, 0, 0.35, 0.4, 0.8);
      p.leg("FL", {.up = 0.24 * f, .ahead = 0.14 * f, .flat = 1 - f, .curl = 34 * f, .flex = 46 * f});
      lean(p, -1 * f);
      p.z -= 0.05 * f;
      p.tail({.up = 26 * k});
      trunk(p, a, {.to = {78, 128, 152 + 3 * wave(t * 9) * k, 104}, .k = k});
    }, {.marks = {{"call", 0.95}}})},
  };
}

OwnClips tricks() {
  constexpr auto act = clipOf;
  return {
    {"FlapEars", act("Fan itself with its ears", "tricks", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      lean(p, 0.8 * wave(u));
      p.breathe(u * 2);
      p.head({.up = 1.5 * wave(u * 4), .tilt = 2 * wave(u * 2)});
      ears(p, {.out = 28, .flap = 34, .at = u * 4});
      p.tail({.wave = 9, .at = u * 2});
      p.blink(max(0.35, blinks(t, 1.2, 3.1)));
      trunk(p, a, idle(u, 1, 0.8));
    }, {})},
    {"TrunkUp", act("Salute with the trunk", "tricks", 2.8, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = keys(t, {{0.1, 0}, {0.4, -0.12}, {1.05, 1.06}, {1.3, 1}, {2, 1}, {2.75, 0}}), g = clamp(k, 0, 1);
      p.neck({.up = 11 * k}).head({.up = 13 * k});
      p.up += 3 * k;
      p.jaw(13 * hold(t, 0.8, 1.1, 1.9, 2.3));
      ears(p, {.out = 40 * g, .flap = 6 * g, .at = t});
      p.tail({.up = 14 * g});
      p.blink(blinks(t, 1.6));
      trunk(p, a, {.to = {104, 158, 184 + 4 * wave(t * 1.4), 224}, .k = k});
    }, {})},
    {"SprayWater", act("Spray water", "tricks", 4.2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // it draws, swings up with a full trunk, and lets go over its own back
      const double low = hold(t, 0, 0.6, 1.3, 1.9), up = keys(t, {{1.3, 0}, {2.1, 1.05}, {2.3, 1}, {3.3, 1}, {4.1, 0}}), blow = hold(t, 2.2, 2.32, 3.1, 3.35);
      p.neck({.up = -4 * low + 9 * up}).head({.up = 8 * up});
      p.up += 2.5 * up;
      p.breathe(0.25 * low, 2.5);
      p.jaw(7 * blow);
      ears(p, {.out = 8 * low + 34 * clamp(up, 0, 1), .flap = 7, .at = t * 0.9});
      p.blink(max(blinks(t, 0.8), 0.85 * hold(t, 2.15, 2.3, 3.2, 3.5)));
      p.tail({.wave = 8, .at = t * 0.7});
      trunk(p, a, {.to = {104, 170, 226 + 3 * wave(t * 7) * blow, 262 + 8 * wave(t * 7) * blow}, .k = clamp(up, 0, 1.05)});
      reach(p, a, ground(p, a, 0.16), low * (1 - ramp(t, 1.3, 1.75)));
    }, {.marks = {{"draw", 0.6}, {"spray", 2.3}, {"sprayEnd", 3.2}}})},
    {"DustBath", act("Throw dust over its back", "tricks", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double g = hold(t, 0.2, 0.7, 1.2, 1.6), up = keys(t, {{1.2, 0}, {1.5, 0.12}, {1.95, 1.04}, {2.3, 0.94}, {3.1, 0}}), kick = hold(t, 3, 3.2, 3.7, 4);
      lean(p, 0.7 * wave(u));
      p.breathe(u * 2, 0.7);
      p.neck({.up = 8 * up, .left = 5 * g}).head({.up = 6 * up, .left = 6 * g - 5 * up});
      // the foot loosens it first
      p.leg("FR", {.up = 0.035 * kick, .ahead = 0.1 * wave(t * 2) * kick, .flex = 14 * kick});
      ears(p, {.out = 18, .flap = 14, .at = u * 3});
      p.blink(max(blinks(t, 0.5), hold(t, 1.8, 1.95, 2.3, 2.6)));
      p.tail({.wave = 12, .at = u * 2});
      trunk(p, a, {.add = idle(u, 1, 0.5).add, .to = {96, 162, 224, 268}, .k = clamp(up, 0, 1.04), .side = 26 * up});
      reach(p, a, ground(p, a, 0.12 + 0.05 * wave(t * 1.5), 0.24), g, 40);
    }, {.marks = {{"dust", 1.95}}})},
    {"Charge", act("Charge", "fight", "rush", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 1);
      stride(p, a.gaits["rush"], u);
      p.neck({.up = 4}).head({.up = -9});
      p.level(0.6);
      p.up -= 1.5;
      p.jaw(7);
      p.tail({.up = 26, .at = u * 2, .dip = 4});
      ears(p, {.out = 62, .flap = 6, .at = u * 2});
      p.blink(0.15);
      trunk(p, a, {.to = {12, -26, -96 + 5 * wave(u * 2), -172}, .side = 4 * wave(u)});
    }, {})},
    // (`trunkHold` is the place a load hangs in, from PickUp's mark on)
    {"PickUp", act("Pick something up", "tricks", 2.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double d = hold(t, 0.15, 0.9, 1.15, 1.7), up = ramp(t, 1.15, 2.3);
      p.neck({.up = -7 * d}).head({.up = -5 * d}).look(0, -16 * d);
      p.y -= 0.04 * d;
      p.up -= 2 * d;
      ears(p, {.out = 10 * d, .flap = 7 * (1 - 0.5 * up), .at = t * 0.9});
      p.blink(blinks(t, 0.4, 1.9));
      trunk(p, a, {.to = HELD, .k = up});
      reach(p, a, ground(p, a, 0.34, 0, 0.05 * (1 - ramp(t, 0.55, 0.95)) + 0.02 + 0.045 * ramp(t, 0.6, 1.05) + 0.75 * ramp(t, 1.05, 1.7)), hold(t, 0, 0.62, 1.35, 1.9), 150 * ramp(t, 0.6, 1.05));
    }, {.into = "Carry", .marks = {{"grab", 1.05}}})},
    {"Carry", act("Hold it", "tricks", 5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      lean(p, 0.6 * wave(u));
      p.breathe(u * 2);
      p.head({.left = 3 * wave(u)});
      p.blink(blinks(t, 0.8, 3.2));
      p.tail({.wave = 7, .at = u * 2});
      ears(p, {.out = 4, .flap = 11 * (0.6 + 0.4 * wave(u)), .at = u * 3});
      trunk(p, a, {.to = held(2.5, u * 2), .side = 2 * wave(u)});
    }, {})},
    {"CarryWalk", act("Walk with it", "move", "walk", true, [](APose& p, double t, double u, const A& a) {
      planned("Walk", p, t, u, a);
      p.neck({.up = 4});
      ears(p, {.out = 4, .flap = 9, .at = u * 2 + 0.1});
      trunk(p, a, {.to = held(4, u * 2), .side = 4 * wave(u)});
    }, {})},
    {"PutDown", act("Set it down", "tricks", 2.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double d = hold(t, 0.2, 1.1, 1.4, 2.2);
      p.neck({.up = -7 * d}).head({.up = -5 * d}).look(0, -16 * d);
      p.y -= 0.04 * d;
      ears(p, {.out = 4 + 6 * d, .flap = 7 * hold(t, 0, 0.4, 1.8, 2.4), .at = t * 0.9});
      trunk(p, a, {.to = HELD, .k = 1 - ramp(t, 0.2, 1)});
      reach(p, a, ground(p, a, 0.34, 0, 0.065 - 0.045 * ramp(t, 1.15, 1.5)), hold(t, 0.3, 1.05, 1.5, 2.3), 150 * (1 - ramp(t, 1.15, 1.5)));
    }, {.into = "Idle", .marks = {{"drop", 1.25}}})},
    {"Bow", act("Bow", "tricks", 3.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // one knee goes down, the other foot slides ahead, and the trunk is rolled in under the forehead
      const double k = keys(t, {{0.1, 0}, {1.1, 1.03}, {1.35, 1}, {2.1, 1}, {3.2, 0}}), g = clamp(k, 0, 1);
      p.y -= 0.17 * k;
      p.z -= 0.13 * k;
      p.up -= 15 * k;
      p.leg("FL", {.ahead = 0.36 * k, .tip = -4 * k});
      p.leg("FR", {.up = 0.02 * k, .ahead = -0.36 * k, .tip = 70 * k, .flex = 30 * k, .lay = g});
      p.neck({.up = 4 * k}).head({.up = -12 * k});
      ears(p, {.out = 26 * g, .flap = 5 * g, .at = t * 0.8});
      p.tail({.up = 12 * g});
      p.blink(hold(t, 1, 1.3, 2, 2.3));
      trunk(p, a, {.to = {30, 34, -10, -100}, .k = k});
    }, {})},
    {"RearUp", act("Up on its hind legs for a branch", "tricks", 5, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double w = hold(t, 0.1, 0.7, 0.75, 1.3), k = keys(t, {{0.7, 0}, {1.75, 1.04}, {2.1, 1}, {3.4, 1}, {4.5, 0}}), g = clamp(k, 0, 1), land = hold(t, 4.3, 4.5, 4.55, 5);
      // the weight goes back over the hind feet before the forehand can come up at all
      p.y += -0.08 * w + 0.17 * k - 0.05 * land;
      p.z += -0.1 * w - 0.4 * k;
      p.up += -5 * w + 52 * k - 3 * land;
      p.hips(16 * k);
      p.spine({.arch = 6 * w - 4 * k});
      p.leg("H", {.out = 0.06 * k, .ahead = 0.03 * k});
      p.leg("FL", {.free = smoothstep(0.02, 0.3, g), .joints = {30 * g, 62 * g, -52 * g, -20 * g}}).leg("FR", {.free = smoothstep(0.02, 0.26, g), .joints = {18 * g, 74 * g, -60 * g, -24 * g}});
      p.neck({.up = 4 * k}).head({.up = 6 * k + 3 * wave(t * 1.2) * hold(t, 2, 2.3, 3, 3.4)});
      p.jaw(10 * hold(t, 2.2, 2.6, 3, 3.6));
      p.tail({.up = 10 * k});
      ears(p, {.out = 30 * g + 10 * w, .flap = 9, .at = t});
      p.look(0, 14 * g);
      trunk(p, a, {.to = {130, 168, 176 + 5 * wave(t * 1.2), lerp(150, 60, hold(t, 2.4, 2.8, 3.2, 3.8))}, .k = hold(t, 0.8, 1.9, 3.2, 4.4)});
    }, {.marks = {{"up", 2}, {"land", 4.4}}})},
  };
}

/** The plan's own for a fight, its tusks for horns: the trunk rolled up out of the way of what it does, or hanging where it is hurt, and never on the ground. */
OwnClips fight() {
  OwnClips all;
  for (const auto& [n, c] : FIGHTING()) all[n] = c;
  all.take(fights({"Jab", "Butt", "Charge", "Stamp"}, "tusk"));
  for (auto& [n, c] : all) if (c) {
    const auto has = [&n = n](const char* s) { return n.find(s) != Str::npos; };
    const bool hurt = has("Badly") || has("Hurt"), calm = hurt || has("Guard") || has("Step"), falls = n == "KnockedDown" || n == "DieRunning";
    c->fn = [fn = c->fn, calm, falls, own = hurt || has("Flee"), loop = c->loop](APose& p, double t, double u, const A& a) {
      fn(p, t, u, a);
      if (!own) p.turns.remove("LeftEar"), p.turns.remove("RightEar"), ears(p, {.out = calm ? 12.0 : 44.0, .flap = 6, .at = loop ? u * 2 : t});
      if (falls) trunk(p, a, {.yaw = 16}); else if (calm) trunk(p, a, idle(u)); else trunk(p, a, {.to = {10, -30, -110, -190}});
    };
  }
  return all;
}
OwnClips clips() {
  OwnClips all = fight();
  for (const OwnClips& more : {going(), feeling(), tricks()}) all.insert(all.end(), more.begin(), more.end());
  return all;
}

// ---- what it wears -----------------------------------------------------------------------------------------------------------------------------
/** Places on the skin with the way out there, row by row. */
using Rows = List<List<RingPoint>>;
Vec3 raised(const RingPoint& q, double d) { return q.p.clone().addScaledVector(q.n, d); }

/** A tassel: a head and a skirt of threads, hanging down. */
void tassel(Kit& k, const Vec3& at, double size, const Skin& skin) {
  const auto low = [&](double d) -> Vec3 { return at.clone().add(Vec3(0, -size * d, 0)); };
  k.bead("gold", low(0.12), {size * 0.17, size * 0.19, size * 0.17}, skin, {.rows = 5, .cols = 8});
  k.spike("tassel", {low(0.2), low(0.6), low(1)}, size * 0.13, skin, {.tip = 1.7, .cols = 7, .steps = 4});
}
/** A round boss lying on something: a disc, a ring of petals and a stone. */
void boss(Kit& k, const Vec3& at, const Vec3& n, double r, const Skin& skin, std::string_view disc = "gold", std::string_view stone = "stone") {
  Vec3 x = Vec3(0, 1, 0).cross(n);
  if (x.lengthSq() < 1e-4) x.set(1, 0, 0);
  x.normalize();
  const Vec3 y = Vec3().crossVectors(n, x);
  const auto lens = [&](const Vec3& c, double a, double d, std::string_view sink) { ball(k.sink(sink), Mat4().makeBasis(x, y, n).scale(Vec3(a, a, d)).setPosition(c), skin, {.rows = 5, .cols = 9}); };
  lens(at, r, r * 0.22, disc);
  for (int i = 0; i < 8; i++) { const double a = (i / 8.0) * PI * 2; lens(at.clone().addScaledVector(x, cos(a) * r * 0.86).addScaledVector(y, sin(a) * r * 0.86), r * 0.26, r * 0.2, disc); }
  lens(at.clone().addScaledVector(n, r * 0.16), r * 0.46, r * 0.3, stone);
}
/** A trim along a row or a column of a cloth's grid (`Kit.cover`). */
void trim(Kit& k, std::string_view sink, const List<Vec3>& pts, double w, const SkinAlong& skin) { sweep(k.sink(sink), pts, w, skin, {.cols = 5, .caps = true}); }
/** The middle line of the trunk for what lies over the back, from the rump (0) to the shoulders (1): longer than from hip joint to chest. */
List<V3> over(Kit& k, double from, double to) {
  constexpr int n = 7;
  const double z0 = k.j("Hips")[2] - 0.1, z1 = k.j("Chest")[2] + 0.1, by = k.j("Body")[1] - 0.09;
  return filled(n, [&](int i) -> V3 {
    const double z = lerp(z0, z1, lerp(from, to, double(i) / (n - 1)));
    const auto top = k.flesh.hit({0, by, z}, {0, 1, 0}, 2, true);
    const auto low = k.flesh.hit({0, by, z}, {0, -1, 0}, 2, true);
    return {0, top && low ? top->y * 0.55 + low->y * 0.45 : by, z};
  });
}
/** How far cloth lies out over long hair. */
double puff(const Kit& k) { const double hair = k.b("hair"); return hair > 0.45 ? 0.032 * hair : 0; }
/** The most of a column of a cloth, by its height or how far to the left it is. */
double most(const Sheet& s, int col, double Vec3::*of) { double m = -INFINITY; for (const List<Vec3>& r : s) m = max(m, r[col].*of); return m; }
/** A place on the front of the head: rays from inside it, `from` to `to` degrees over the crown (0 up, 90 ahead), `wide` of the forehead's width. The skin's place `off` out. */
template <class F> Rows drape(Kit& k, double from, double to, double off, F wide) {
  constexpr int rows = 18, cols = 14;
  const double hs = headOf(k.traits), W = 0.082 * hs;
  const V3 c = k.local("Head", hs)(0, 0.02, 0.095);
  return filled(rows + 1, [&](int i) {
    const double v = double(i) / rows, a = lerp(from, to, v) * DEG;
    return filled(cols + 1, [&](int j) -> RingPoint {
      const double u = (double(j) / cols) * 2 - 1, x = u * wide(v) * W;
      Vec3 n, p = k.flesh.hit({x * 0.8, c[1], c[2]}, {x * 0.2 / (0.1 * hs), cos(a), sin(a)}, 1, false).value_or(Vec3(x, c[1], c[2] + 0.1));
      k.flesh.normal(p.x, p.y, p.z, n, {}, false, 0.006);
      p.addScaledVector(n, off);
      return {p, n};
    });
  });
}
/** A sheet through a grid of places, each moved as `skin` says. */
void lay(Kit& k, std::string_view sink, const Rows& g, const SkinAt& skin) {
  const int R = static_cast<int>(g.size()), C = static_cast<int>(g[0].size());
  Floats P, H;
  List<Skin> skins;
  for (const auto& r : g) for (const RingPoint& q : r) {
    for (const double v : q.p.toArray()) P.push_back(float(v));
    for (const double v : q.n.toArray()) H.push_back(float(v));
    skins.push_back(skin(q.p));
  }
  addGrid(k.sink(sink), R, C, P, [&](int i, int j) -> const Skin& { return skins[i * C + j]; }, {.hint = &H});
}

void rug(Kit& k) {
  const Anchor g = k.need("girth");
  const double t = g.r * 0.035;
  constexpr int R = 18;
  const Sheet grid = k.cover("cloth", over(k, 0.13, 0.9), {.reach = g.r * 2.35, .off = t + puff(k), .thick = t, .rows = R, .cols = 30, .flare = 0.1, .hem = "border"});
  const int last = static_cast<int>(grid[0].size()) - 1;
  const auto way = [&](const Vec3& p) { return k.flesh.normal(p, {}, true); };
  const auto out = [&](int i, int j, double d) -> Vec3 { const Vec3& p = grid[i][j]; return p.clone().addScaledVector(way(p), d); };
  // the border, as wide as a hand, with a line of gold on either side of it
  for (const int a : {1, 3}) {
    List<Vec3> line;
    for (int i = 0; i < R + 1 - 2 * a; i++) line.push_back(out(i + a, a, t * 0.3));
    for (int j = 0; j < last - 2 * a; j++) line.push_back(out(R - a, j + a + 1, t * 0.3));
    for (int i = 0; i < R - 2 * a; i++) line.push_back(out(R - a - i - 1, last - a, t * 0.3));
    for (int j = 0; j < last - 2 * a - 1; j++) line.push_back(out(a, last - a - 1 - j, t * 0.3));
    line.push_back(out(a, a, t * 0.3));
    trim(k, "gold", line, g.r * 0.018, k.trunkAt);
  }
  const auto sun = [&](int i, int j, double off, double r) { const Vec3 p = out(i, j, off); boss(k, p, way(p), r, k.trunkAt(p)); };
  for (int i = 2; i <= R - 2; i += 2) for (const int j : {2, last - 2}) sun(i, j, t * 0.4, g.r * 0.05);
  for (const int j : {7, last - 7}) sun(9, j, t * 0.6, g.r * 0.24);
  for (double i = 0; i <= R; i += 1.5) for (const int j : {0, last}) { const Vec3& p = grid[size_t(round(i))][j]; tassel(k, p, g.r * 0.22, k.trunkAt(p)); }
  const auto s = k.strap("strap", g.at, {0, 0, 1}, {.wide = g.r * 0.12, .thick = t, .off = t * 2.4 + puff(k)});
  const RingPoint& b = s[size_t(round(s.size() * 0.44))];
  buckle(k, "gold", b, g.r * 0.15, {0, 1, 0}, k.trunkAt(b.p));
}

void howdah(Kit& k) {
  const Anchor a = k.need("saddle"), g = k.need("girth");
  const double r = a.r, t = r * 0.11;
  const List<V3> line = over(k, 0.33, 0.84);
  const double mid = line[line.size() / 2][2];
  const Skin skin = k.on(a.bone);
  const Sheet pad = k.cover("pad", line, {.reach = r * 1.15, .off = t * 0.4 + puff(k), .thick = t, .rows = 10, .cols = 16, .hang = false});
  const double top = most(pad, 8, &Vec3::y) + r * 0.03, W = r * 0.76, D = min(r * 1.05, abs(line.front()[2] - line.back()[2]) * 0.5);
  const auto at = [&](double x, double y, double z) { return Vec3(x * W, top + y * r, mid + z * D); };
  const auto plank = [&](std::string_view sink, const Vec3& c, const V3& s) { box(k.sink(sink), Mat4().setPosition(c), s, skin); };
  // the frame on its four blocks, the floor, and a carved edge
  for (const int x : {-1, 1}) for (const double z : {-0.8, 0.8}) plank("dark", at(x * 0.92, -0.04, z), {r * 0.16, r * 0.3, r * 0.22});
  plank("wood", at(0, 0.12, 0), {W * 2.16, r * 0.1, D * 2.14});
  plank("gold", at(0, 0.19, 0), {W * 2.22, r * 0.035, D * 2.2});
  k.bead("cushion", at(0, 0.29, 0), {W * 0.95, r * 0.13, D * 0.94}, skin, {.rows = 8, .cols = 20, .warp = [](Vec3& p) {
    const double m = either(max(abs(p.x), abs(p.z)), 1), l = either(hypot(p.x, p.z), 1);
    p.x *= lerp(1, l / m, 0.85);
    p.z *= lerp(1, l / m, 0.85);
  }});
  // corner posts, rails and turned spindles, open in front for the driver's legs
  for (const int x : {-1, 1}) for (const int z : {-1, 1}) {
    k.spike("wood", {at(x, 0.14, z), at(x, 0.14 + 1.62 / 2, z), at(x, 0.14 + 1.62, z)}, r * 0.055, skin, {.tip = 0.85, .cols = 8, .steps = 5});
    for (const double h : {0.34, 0.78, 1.24}) k.bead("gold", at(x, 0.14 + h, z), r * 0.075, skin, {.rows = 5, .cols = 8});
  }
  const auto rail = [&](const Vec3& p, const Vec3& q) { k.cord("wood", {p, p.clone().lerp(q, 0.5), q}, r * 0.045, skin, {.cols = 6}); };
  const auto spindle = [&](double x, double z) { k.spike("dark", {at(x, 0.18, z), at(x, 0.4, z), at(x, 0.64, z)}, r * 0.032, skin, {.tip = 0.9, .cols = 6, .steps = 3}); };
  for (const int x : {-1, 1}) { rail(at(x, 0.64, -1), at(x, 0.64, 1)); for (int i = 1; i < 6; i++) spindle(x, i / 3.0 - 1); }
  rail(at(-1, 0.64, -1), at(1, 0.64, -1));
  for (int i = 1; i < 5; i++) spindle(i / 2.5 - 1, -1);
  // the canopy: a tent on four corners that swings up to a point, with a scalloped fringe
  const auto roof = [&](double u, double v) {
    const double q = u * PI * 2 + PI / 4, c = cos(q), s = sin(q), sq = 1 / max(abs(c), abs(s)), cor = (sq - 1) / 0.414, w = v * 1.24;
    return at(c * sq * w, 1.76 + 0.62 * pow(1 - v, 1.6) + 0.1 * pow(v, 3) * cor * cor + 0.05 * sin(PI * v), s * sq * w);
  };
  const auto all = [&] { return skin; };
  sheet(k.sink("canopy"), 8, 32, [&](double u, double v, Vec3& out) { out = roof(u, v); }, all, [&](const Vec3& p) -> Vec3 { return p.clone().sub(at(0, 1.2, 0)); }, true);
  const List<Vec3> eave = filled(32, [&](int i) { return roof(i / 32.0, 1); });
  sweep(k.sink("gold"), eave, r * 0.035, skin, {.closed = true, .cols = 6});
  sheet(k.sink("fringe"), 2, 64, [&](double u, double v, Vec3& out) { out = roof(u, 1); out.y -= v * r * (0.15 + 0.07 * abs(sin(u * PI * 16))); }, all, [&](const Vec3& p) { return Vec3(p.x, 0, p.z - mid); }, true);
  for (const int i : {0, 8, 16, 24}) tassel(k, eave[i], r * 0.34, skin);
  k.bead("gold", at(0, 2.42, 0), r * 0.09, skin);
  k.spike("gold", {at(0, 2.42, 0), at(0, 2.56, 0), at(0, 2.76, 0)}, r * 0.05, skin, {.steps = 4});
  // ropes: two girths
  for (const V2& e : {V2{g.at.z - 0.005, 0}, V2{mid - D * 0.72, 0.01}}) {
    const auto s = k.strap("rope", {0, g.at.y + e[1], e[0]}, {0, 0, 1}, {.wide = r * 0.13, .thick = r * 0.055, .off = t * 0.2 + puff(k), .round = true});
    const int n = static_cast<int>(s.size()), side = static_cast<int>(round(n * 0.2));
    for (const int i : {side, n - side}) { const Vec3& p = s[i % n].p; k.bead("rope", p, r * 0.08, k.trunkAt(p), {.rows = 6, .cols = 8}); }
  }
  k.anchor("howdah", {.bone = a.bone, .at = at(0, 0.42, 0), .r = W});
}

void crates(Kit& k) {
  const Anchor a = k.need("saddle"), g = k.need("girth");
  const double r = a.r, t = r * 0.07;
  const List<V3> line = over(k, 0.26, 0.86);
  const Skin skin = k.on(a.bone);
  const double mid = line[line.size() / 2][2], D = abs(line.front()[2] - line.back()[2]) * 0.5;
  const Sheet pad = k.cover("pad", line, {.reach = r * 1.75, .off = t * 0.4 + puff(k), .thick = t, .rows = 12, .cols = 22});
  const double top = most(pad, 11, &Vec3::y), side = most(pad, 3, &Vec3::x), len = D * 1.55, high = r * 0.72;
  // a crate on each side: a box of boards with corner posts, hung a little askew
  k.sides([&](int s) {
    const Vec3 c(s * (side + r * 0.24), top - r * 0.62, mid + 0.01 * s);
    const Mat4 turn = Mat4().makeRotationZ(s * 0.13).multiply(Mat4().makeRotationX(0.03 * s));
    const auto board = [&](std::string_view sink, const V3& p, const V3& z) { box(k.sink(sink), Mat4().makeTranslation(c).multiply(turn).multiply(Mat4().makeTranslation(p[0], p[1], p[2])), z, skin); };
    const double w = r * 0.44;
    board("dark", {0, 0, 0}, {w * 0.92, high * 0.92, len * 0.96});
    for (int i = -1; i <= 1; i++) for (const int x : {-1, 1}) board("wood", {x * w * 0.48, i * high * 0.33, 0}, {r * 0.05, high * 0.29, len});
    for (int i = -1; i <= 1; i++) board("wood", {i * w * 0.33, high * 0.48, 0}, {w * 0.3, r * 0.05, len});
    for (const int z : {-1, 1}) {
      for (const int x : {-1, 1}) board("dark", {x * w * 0.5, 0, z * len * 0.42}, {r * 0.075, high * 1.03, r * 0.11});
      for (int i = -1; i <= 1; i++) board("wood", {0, i * high * 0.33, z * len * 0.49}, {w * 0.9, high * 0.29, r * 0.045});
    }
    for (const double z : {-0.27, 0.27}) {
      List<Vec3> loop;
      for (const V2& p : {V2{-0.56, 0.52}, V2{0.0, 0.565}, V2{0.56, 0.52}, V2{0.585, 0}, V2{0.56, -0.52}, V2{0, -0.555}, V2{-0.56, -0.52}, V2{-0.585, 0}}) loop.push_back(Vec3(p[0] * w, p[1] * high, z * len).applyMatrix4(turn).add(c));
      sweep(k.sink("rope"), loop, r * 0.035, skin, {.closed = true, .cols = 6});
      k.cord("rope", {loop[1], Vec3(s * r * 0.4, top + r * 0.1, mid + z * len), Vec3(0, top + r * 0.09, mid + z * len)}, r * 0.035, skin, {.cols = 6});
    }
  });
  // the roll across the top, a barrel behind it
  const double R = r * 0.23, y = top + R * 0.9, zr = mid + D * 0.4;
  for (const double f : {1.0, 0.62}) k.spike("roll", {Vec3(-r * 0.86, y, zr), Vec3(0, y + r * 0.03, zr), Vec3(r * 0.86, y, zr)}, R * f, skin, {.tip = 1, .cols = 14, .steps = 8});
  for (const double x : {-0.5, 0.5}) sweep(k.sink("rope"), filled(14, [&](int i) { const double q = (i / 14.0) * PI * 2; return Vec3(x * r, y + 0.015 * r + cos(q) * R * 1.07, zr + sin(q) * R * 1.07); }), r * 0.035, skin, {.closed = true, .cols = 6});
  const double br = r * 0.32;
  const Mat4 barrel = Mat4().makeTranslation(0, top + br * 0.95, mid - D * 0.38).multiply(Mat4().makeRotationZ(PI / 2 - 0.04)).scale(Vec3(br, r * 0.46, br));
  lathe(k.sink("dark"), {{0.01, -1}, {0.8, -1}, {0.84, -0.96}, {0.96, -0.5}, {1, 0}, {0.96, 0.5}, {0.84, 0.96}, {0.8, 1}, {0.76, 0.9}, {0.01, 0.9}}, barrel, skin, {.cols = 18});
  for (const double f : {-0.66, 0.66}) lathe(k.sink("metal"), {{0.91 * 1.045, f - 0.09}, {0.965 * 1.045, f - 0.08}, {0.97 * 1.045, f + 0.08}, {0.91 * 1.045, f + 0.09}}, barrel, skin, {.cols = 18});
  for (const double z : {g.at.z, mid - D * 0.62}) {
    const auto s = k.strap("rope", {0, g.at.y, z}, {0, 0, 1}, {.wide = r * 0.12, .thick = r * 0.05, .off = t * 1.3 + puff(k), .round = true});
    const RingPoint& p = s[size_t(round(s.size() * 0.4))];
    buckle(k, "gold", p, r * 0.16, {0, 1, 0}, k.trunkAt(p.p));
  }
}

void headcloth(Kit& k) {
  const Rows brow = drape(k, -34, 118, 0.007, [](double v) { return v < 0.45 ? lerp(0.7, 0.86, v / 0.45) : lerp(0.86, 0.16, pow((v - 0.45) / 0.55, 0.85)); });
  const double hs = headOf(k.traits);
  const int R = static_cast<int>(brow.size()) - 1, C = static_cast<int>(brow[0].size()) - 1;
  lay(k, "cloth", brow, k.skinAt);
  // gold along its sides and its foot, twice, and along the top
  const auto line = [&](int d, double w, double up) {
    List<Vec3> pts;
    for (int i = 0; i < R + 1 - d; i++) pts.push_back(raised(brow[i][d], up));
    for (int j = 0; j < C + 1 - 2 * d; j++) pts.push_back(raised(brow[R - d][d + j], up));
    for (int i = 0; i < R + 1 - d; i++) pts.push_back(raised(brow[R - d - i][C - d], up));
    trim(k, "gold", pts, w * hs, k.skinAt);
  };
  line(0, 0.0042, 0.001);
  line(2, 0.0022, 0.0015);
  trim(k, "gold", mapped(brow[0], [](const RingPoint& q) { return raised(q, 0.001); }), 0.0042 * hs, k.skinAt);
  const auto on = [&](double f, int j) -> const RingPoint& { return brow[size_t(round(R * f))][j]; };
  const auto stud = [&](const RingPoint& q, double up, double r) { boss(k, raised(q, up), q.n, r * hs, k.skinAt(q.p)); };
  stud(on(0.5, C / 2), 0.003, 0.024);
  for (const double f : {0.7, 0.84}) stud(on(f, C / 2), 0.002, 0.0115);
  for (const double f : {0.14, 0.3}) for (const int j : {C / 2 - 4, C / 2 + 4}) stud(on(f, j), 0.002, 0.0115);
  for (const V2& e : {V2{0.46, 1.5}, V2{0.6, 1}, V2{0.74, 0.9}, V2{0.88, 0.8}}) for (const int j : {0, C}) tassel(k, raised(on(e[0], j), 0.004), 0.042 * e[1] * hs, k.on("Head"));
  const RingPoint& e = brow[R][C / 2];
  tassel(k, raised(e, 0.004), 0.05 * hs, k.skinAt(e.p));
}

/** Lames down the front of the trunk, each on its own joint so that they slide over each other. */
void lames(Kit& k, double hs) {
  const List<Vec3> T = mapped(TRUNK(), [&](const Str& b) { return Vec3(k.j(b)); });
  for (int i = 2; i < 8; i++) {
    const Vec3 a = T[i - 1].clone().lerp(T[i], 0.62), d = T[i + 1].clone().sub(a), fwd = Vec3(0, -d.z, d.y).normalize().multiplyScalar(d.y < 0 ? -1 : 1);
    const Skin skin = k.on(TRUNK()[i - 1]);
    const double w = trunkWide(double(i) / N) * hs + 0.004;
    const auto cap = [&](double v, double u, double more) -> Vec3 {
      const double q = lerp(-82, 82, u) * DEG, r = w + more + 0.0045 * v;
      return a.clone().addScaledVector(d, v * (1 + 0.16 * cos(q))).addScaledVector(fwd, cos(q) * r).add(Vec3(sin(q) * r, 0, 0));
    };
    sheet(k.sink("plate"), 3, 10, [&](double u, double v, Vec3& out) { out = cap(v, u, 0); }, [&] { return skin; }, [&](const Vec3& p) -> Vec3 { return p.clone().sub(a); });
    trim(k, "brass", filled(11, [&](int j) { return cap(1, j / 10.0, 0.0008); }), 0.0032 * hs, skin);
  }
}
void warmask(Kit& k) {
  const double hs = headOf(k.traits);
  const Rows P = drape(k, -20, 106, 0.012, [](double v) { return v < 0.5 ? lerp(0.62, 0.92, v / 0.5) : lerp(0.92, 0.5, (v - 0.5) / 0.5); });
  const int R = static_cast<int>(P.size()) - 1, C = static_cast<int>(P[0].size()) - 1;
  const Skin head = k.on("Head");
  const auto h = k.local("Head", hs);
  lay(k, "plate", P, head);
  lay(k, "plate", mapped(P, [](const auto& r) { return mapped(r, [](const RingPoint& q) { return RingPoint{raised(q, -0.006), q.n}; }); }), head);
  const auto up = [&](int i, int j, double d = 0.001) { return raised(P[i][j], d); };
  List<Vec3> rim;
  for (int i = 0; i <= R; i++) rim.push_back(up(i, 0));
  for (int j = 1; j <= C; j++) rim.push_back(up(R, j));
  for (int i = R - 1; i >= 0; i--) rim.push_back(up(i, C));
  for (int j = C - 1; j > 0; j--) rim.push_back(up(0, j));
  sweep(k.sink("brass"), rim, 0.0055 * hs, head, {.closed = true, .cols = 6});
  // a ridge down the middle that ends in a horn over the crown, and rivets
  k.cord("brass", filled(R + 1, [&](int i) { return up(i, C / 2, 0.002); }), Girth(0.006 * hs, 0.004 * hs), head, {.cols = 6});
  const RingPoint& q = P[size_t(round(R * 0.36))][C / 2];
  k.spike("blade", {q.p, raised(q, 0.03 * hs).add(Vec3(0, 0.004 * hs, 0)), raised(q, 0.052 * hs).add(Vec3(0, 0.022 * hs, 0))}, 0.013 * hs, head, {.steps = 6});
  boss(k, raised(q, 0.002), q.n, 0.02 * hs, head, "brass", "brass");
  for (int i = 1; i < R; i += 2) for (const int j : {1, C - 1}) k.bead("brass", up(i, j, 0.001), 0.0045 * hs, head, {.rows = 4, .cols = 6});
  // straps round behind the ears and under the jaw
  k.sides([&](int s) {
    const int j = s > 0 ? C : 0;
    const auto on = [&](double x, double y, double z) { const Onto q = k.flesh.onto(h(x * s, y, z), true); return raised({q.p, q.n}, 0.003); };
    k.cord("strap", {P[size_t(round(R * 0.62))][j].p, on(0.1, -0.03, 0.085), on(0.085, -0.1, 0.04), on(0.03, -0.15, 0.03), on(-0.0, -0.155, 0.03)}, Girth(0.0028, 0.009 * hs), head, {.cols = 6});
    k.cord("strap", {P[2][j].p, on(0.075, 0.13, 0.03), on(0.05, 0.13, -0.01), on(0, 0.13, -0.02)}, Girth(0.0028, 0.009 * hs), head, {.cols = 6});
  });
  lames(k, hs);
  if (k.b("tusks") <= 0.25) return;
  const Tusk tusk = tuskOf(k.traits, h);
  k.sides([&](int s) {
    const auto M = [&](const Vec3& p) { return Vec3(p.x * s, p.y, p.z); };
    sweep(k.sink("brass"), filled(5, [&](int i) { return M(tusk.at(0.62 + i * 0.045)); }), [&](double f) { return tusk.wide(0.62 + f * 0.18) + 0.0035 * hs; }, head, {.cols = 10, .caps = true});
    // a blade that goes on where the tusk ends: flat, broad, and back to a point
    const Vec3 d = tusk.at(1).sub(tusk.at(0.86)).normalize();
    const double L = 0.13 * hs * min(1.5, 0.6 + 0.4 * k.b("tusks"));
    const List<Vec3> pts = filled(9, [&](int i) { const double f = i / 8.0; return M(f < 0.45 ? tusk.at(0.8 + (0.2 * f) / 0.45) : tusk.at(1).addScaledVector(d, ((f - 0.45) / 0.55) * L)); });
    sweep(k.sink("blade"), pts, [&](double f) { const double w = 0.021 * hs * (f < 0.3 ? 0.7 + f : f < 0.45 ? 1 : max(0.03, 1 - pow((f - 0.45) / 0.55, 1.5))); return Girth(w, w * 0.24); }, head, {.cols = 8, .caps = true});
    for (const double f : {0.66, 0.74}) k.bead("strap", M(tusk.at(f)).add(Vec3(0, tusk.wide(f) + 0.004 * hs, 0)), 0.004 * hs, head, {.rows = 4, .cols = 6});
  });
}

/** One scale of iron: held flat at its upper edge (p), standing off a little at its lower one (q), with a raised middle. */
void scale(Kit& k, const Vec3& p0, const Vec3& p1, const Vec3& q0, const Vec3& q1, const Vec3& n, double lo, double hi, const Skin& skin) {
  Floats P, H;
  for (int i = 0; i < 4; i++) for (int j = 0; j < 5; j++) {
    const double v = i / 3.0, u = j / 4.0, tuck = v > 0.9 ? 0.22 : 0, end = v * (1 - 0.16 * pow(abs(u * 2 - 1), 2.2)), side = lerp(0.02, 0.98, u);
    const Vec3 at = p0.clone().lerp(p1, side).lerp(q0.clone().lerp(q1, side), end).addScaledVector(n, lerp(lo, hi, v) - tuck * hi + hi * 0.5 * (1 - abs(u * 2 - 1)) * (0.4 + 0.6 * v));
    for (const double e : at.toArray()) P.push_back(float(e));
    for (const double e : n.toArray()) H.push_back(float(e));
  }
  addGrid(k.sink("scale"), 4, 5, P, [&](int, int) -> const Skin& { return skin; }, {.hint = &H});
}
void barding(Kit& k) {
  const Anchor g = k.need("girth");
  const double t = g.r * 0.04;
  constexpr int R = 19;
  const Sheet grid = k.cover("leather", over(k, 0.05, 0.94), {.reach = [&](double f) { return g.r * (2.15 - 0.25 * sin(PI * f)); }, .off = t + puff(k), .thick = t, .rows = R, .cols = 34, .flare = 0.14, .hem = "brass"});
  const int last = static_cast<int>(grid[0].size()) - 1, half = last / 2;
  const auto P = [&](double z, double c) -> Vec3 {
    const int i = static_cast<int>(min(R - 1.0, floor(z))), j = static_cast<int>(min(last - 1.0, floor(c)));
    const double u = z - i, v = c - j;
    return grid[i][j].clone().lerp(grid[i + 1][j], u).lerp(grid[i][j + 1].clone().lerp(grid[i + 1][j + 1], u), v);
  };
  for (const int s : {1, -1}) for (double j = 1; j < half; j += 1.5) for (int i = 0; i < R; i++) {
    // each scale hangs from the row above and lies over the one below it, every other row half a scale over
    const double a = half + s * j, b = min(double(last), max(0.0, half + s * (j + 1.75))), odd = static_cast<int>(round(j / 1.5)) % 2 ? 0.5 : 0, z0 = min(double(R), i + odd), z1 = min(double(R), i + odd + 0.94);
    if (z1 - z0 < 0.4 || j + 1.75 > half) continue;
    const Vec3 p0 = P(z0, a), p1 = P(z1, a), q0 = P(z0, b), q1 = P(z1, b);
    Vec3 n = q0.clone().sub(p0).cross(p1.clone().sub(p0)).normalize();
    if (n.dot(Vec3(p0.x, p0.y - g.at.y, 0)) < 0) n.negate();
    scale(k, p0, p1, q0, q1, n, t * 0.35, t * 1.35, k.trunkAt(p0.clone().lerp(q1, 0.5)));
  }
  trim(k, "brass", mapped(grid, [&](const List<Vec3>& r) -> Vec3 { return r[half].clone().add(Vec3(0, t * 0.6, 0)); }), g.r * 0.045, k.trunkAt);
  for (int i = 1; i < R; i += 3) k.bead("brass", grid[i][half].clone().add(Vec3(0, t * 1.4, 0)), g.r * 0.075, k.trunkAt(grid[i][half]), {.rows = 6, .cols = 9});
  const auto s = k.strap("strap", g.at, {0, 0, 1}, {.wide = g.r * 0.15, .thick = t, .off = t * 3.6 + puff(k)});
  const RingPoint& b = s[size_t(round(s.size() * 0.46))];
  buckle(k, "brass", b, g.r * 0.17, {0, 1, 0}, k.trunkAt(b.p));
}

void garland(Kit& k) {
  constexpr int M = 72;
  const V3 c = k.j("Neck1");
  struct Rope { int n; double tilt, size; };
  for (const Rope& e : {Rope{0, 0.95, 1}, Rope{1, 0.5, 0.86}}) {
    // a loop that hangs from the top of the shoulders and swings forward under the throat
    const Vec3 at(0, c[1] - 0.045, c[2] + 0.005 + 0.012 * e.n);
    const List<RingPoint> ring = k.ring(at, {0, e.tilt, 1}, M, 0.0165 * e.size + puff(k) * 0.8);
    List<Vec3> pts;
    double left = 0;
    for (int i = 0; i < M; i++) {
      const Vec3 &p = ring[i].p, &q = ring[(i + 1) % M].p;
      const double l = p.distanceTo(q), step = 0.03 * e.size;
      while (left < l) { pts.push_back(p.clone().lerp(q, left / l)); left += step; }
      left -= l;
    }
    for (int i = 0; i < int(pts.size()); i++) {
      Vec3& p = pts[i];
      const Skin skin = k.skinAt(p);
      const bool leaf = (i + e.n) % 5 == 0;
      if (p.y < at.y) p.y += min(0.0, -0.02 * (1 - abs(p.x) / 0.12));
      k.bead(leaf ? "leaf" : (i + e.n) % 2 ? "flower" : "flower2", p, 0.0178 * e.size * (leaf ? 0.8 : 1), skin, {.rows = 6, .cols = 10, .warp = [](Vec3& v) { const double w = 1 + 0.13 * cos(atan2(v.z, v.x) * 5); v.x *= w, v.z *= w, v.y *= 0.8; }, .turn = {double((i * 53) % 90), double((i * 97) % 360), 0}});
    }
  }
}

void bells(Kit& k) {
  k.sides([&](int, const Str& side) {
    for (const bool fore : {true, false}) {
      const Str bone = side + (fore ? "Hand" : "Foot");
      const V3 at = k.j(side + (fore ? "Paw" : "Toe"));
      const double r = 0.05 * (0.68 + 0.42 * k.b("bulk"));
      const Skin skin = k.on(bone);
      const auto s = k.strap("band", {at[0], 0.1, at[2] - (fore ? 0 : 0.006)}, {0, 1, 0}, {.wide = r * 0.36, .thick = r * 0.09, .off = r * 0.05, .limbs = true, .skin = [&] { return skin; }});
      const int n = static_cast<int>(s.size()), step = static_cast<int>(max(1.0, round(n / 14.0)));
      for (int i = 0; i < n; i += step) {
        const Vec3 p = raised(s[i], r * 0.1).add(Vec3(0, -r * 0.24, 0));
        k.bead("gold", p, r * 0.145, skin, {.rows = 6, .cols = 8});
        k.bead("dark", p.clone().addScaledVector(s[i].n, r * 0.09).add(Vec3(0, -r * 0.08, 0)), {r * 0.075, r * 0.03, r * 0.075}, skin, {.rows = 4, .cols = 6});
      }
      for (const int e : {-1, 1}) sweep(k.sink("gold"), mapped(s, [&](const RingPoint& q) -> Vec3 { return q.p.clone().add(Vec3(0, e * r * 0.17, 0)); }), r * 0.035, skin, {.closed = true, .cols = 5});
    }
  });
}

void tuskrings(Kit& k) {
  if (k.b("tusks") < 0.2) return;
  const double hs = headOf(k.traits);
  const Tusk q = tuskOf(k.traits, k.local("Head", hs));
  const Skin head = k.on("Head");
  k.sides([&](int s) {
    const auto M = [&](const Vec3& p) { return Vec3(p.x * s, p.y, p.z); };
    for (const V2& e : {V2{0.3, 0.38}, V2{0.42, 0.455}, V2{0.72, 0.78}})
      sweep(k.sink("gold"), filled(5, [&](int i) { return M(q.at(lerp(e[0], e[1], i / 4.0))); }), [&](double f) { return q.wide(lerp(e[0], e[1], f)) + (0.0022 + 0.0028 * (abs(f - 0.5) > 0.3 ? 1 : 0.2)) * hs; }, head, {.cols = 12, .caps = true});
    const Vec3 e = q.at(1), d = e.clone().sub(q.at(0.94)).normalize();
    const double r = q.wide(0.94);
    sweep(k.sink("gold"), {M(q.at(0.93)), M(q.at(0.97)), M(e)}, [&](double f) { return q.wide(0.93 + 0.07 * f) + 0.003 * hs; }, head, {.cols = 10, .caps = true});
    k.bead("gold", M(e.clone().addScaledVector(d, r * 0.9)), r * 1.55, head);
    // six stones round the first of them
    const Vec3 c = q.at(0.34), t = q.at(0.36).sub(q.at(0.32)).normalize(), x = Vec3(1, 0, 0).addScaledVector(t, -t.x).normalize(), y = Vec3().crossVectors(t, x);
    const double out = q.wide(0.34) + 0.0035 * hs;
    for (int i = 0; i < 6; i++) { const double a = (i / 6.0) * PI * 2; k.bead("stone", M(c.clone().addScaledVector(x, cos(a) * out).addScaledVector(y, sin(a) * out)), 0.0042 * hs, head, {.rows = 4, .cols = 6}); }
  });
}

List<WearDef> wardrobe() {
  const ChannelLook GOLD{"metal", "#d9a93c"};
  return {
    {.id = "elephant-rug", .label = "Procession rug", .about = "A great red cloth with a woven border, a sun on each side and tassels along the hem.", .slot = "body",
     .channels = {{"cloth", {"cloth", "#a5282e"}}, {"border", {"stripe", "#d8a23a"}}, {"gold", GOLD}, {"stone", {"plastic", "#2f8f83"}}, {"tassel", {"knit", "#e0a83c"}}, {"strap", {"leather", "#5b3524"}}},
     .build = rug},
    {.id = "elephant-howdah", .label = "Howdah", .about = "A carved box with cushions under a fringed canopy, roped over a thick pad.", .slot = "back",
     .channels = {{"pad", {"cloth", "#3f5a77"}}, {"wood", {"leather", "#8a4b2a"}}, {"dark", {"leather", "#4f2a1c"}}, {"cushion", {"cloth", "#c7433a"}}, {"canopy", {"stripe", "#d9a13b"}}, {"fringe", {"knit", "#a8302f"}}, {"tassel", {"knit", "#a8302f"}}, {"gold", GOLD}, {"rope", {"braid", "#cdb183"}}},
     .build = howdah},
    {.id = "elephant-crates", .label = "Pack load", .about = "Two crates on ropes, a barrel, and the tent rolled up on top.", .slot = "back",
     .channels = {{"pad", {"cloth", "#8d8456"}}, {"wood", {"leather", "#b98a52"}}, {"dark", {"leather", "#7a5532"}}, {"roll", {"stripe", "#6f8a7a"}}, {"metal", {"metal", "#8f8c86"}}, {"rope", {"braid", "#d3bb8c"}}, {"gold", GOLD}},
     .build = crates},
    {.id = "elephant-headcloth", .label = "Forehead cloth", .about = "An embroidered cloth over the forehead with a stone in the middle, a pointed end down the trunk and tassels at the temples.", .slot = "head",
     .channels = {{"cloth", {"cloth", "#a5282e"}}, {"gold", GOLD}, {"stone", {"plastic", "#2f8f83"}}, {"tassel", {"knit", "#e0a83c"}}},
     .build = headcloth},
    {.id = "elephant-warmask", .label = "War mask", .about = "Plates over the forehead and down the trunk, and blades on the tusks.", .slot = "face",
     .channels = {{"plate", {"metal", "#8d9298"}}, {"brass", {"metal", "#b98f45"}}, {"strap", {"leather", "#5a3322"}}, {"blade", {"metal", "#c9ced2"}}},
     .build = warmask},
    {.id = "elephant-barding", .label = "Scale armour", .about = "Rows of iron scales laced on leather, over the back and down both flanks.", .slot = "body",
     .channels = {{"leather", {"leather", "#6a3b28"}}, {"scale", {"metal", "#878d94"}}, {"brass", {"metal", "#b98f45"}}, {"strap", {"leather", "#40261b"}}},
     .build = barding},
    {.id = "elephant-garland", .label = "Marigold garland", .about = "Two ropes of orange and yellow flowers over the shoulders and low on the chest.", .slot = "neck",
     .channels = {{"flower", {"knit", "#ec8a1c"}}, {"flower2", {"knit", "#f2c531"}}, {"leaf", {"cloth", "#4f7f3a"}}},
     .build = garland},
    {.id = "elephant-bells", .label = "Ankle bells", .about = "Leather bands with a row of brass bells on every foot.", .slot = "feet",
     .channels = {{"band", {"leather", "#8e2f2b"}}, {"gold", GOLD}, {"dark", {"leather", "#3a2219"}}},
     .build = bells},
    {.id = "elephant-tuskrings", .label = "Tusk rings", .about = "Gold bands round the tusks with a knob on each point, joined by a chain.", .slot = "face",
     .channels = {{"gold", GOLD}, {"stone", {"plastic", "#b3322f"}}},
     .build = tuskrings},
  };
}

SpeciesDef elephant() {
  return {
    .id = "elephant",
    .label = "Elephant",
    .about = "The biggest on land: columns for legs, sails for ears, and a hand on its nose.",
    .group = "savanna",
    .plan = "quadruped",
    .scale = 4.4,
    .sliders = {
      {"legs", {"Legs", 0.7, 1.3}},
      {"long", {"Length", 0.8, 1.25}},
      {"bulk", {"Bulk", 0.75, 1.3}},
      {"head", {"Head", 0.8, 1.35}},
      {"nose", {"Trunk", 0.7, 1.35}},
      {"ears", {"Ears", 0.6, 1.4}},
      {"tusks", {"Tusks", 0, 2.2}},
      {"tail", {"Tail", 0.6, 1.4}},
      {"folds", {"Folds", 0, 1.8}},
      {"hair", {"Hair", 0, 1.5, 0}},
    },
    .options = {
      {"ears", {"Ears", {"broad", "small", "tiny"}}},
      {"head", {"Head", {"sloping", "domed", "peaked"}}},
      {"back", {"Back", {"saddle", "arched", "sloping"}}},
      {"tusks", {"Tusks", {"curved", "straight", "spiral"}}},
    },
    .patterns = {"plain", "dusty", "freckled", "muddy", "painted"},
    .colors = {{"coat", "#8d8780"}, {"dark", "#5f5a57"}, {"light", "#aaa39a"}, {"earIn", "#a08f86"}, {"pink", "#b99c94"}, {"dust", "#98755f"}, {"paint", "#c2352c"}, {"paint2", "#e9b13a"}, {"paint3", "#f4efe2"}, {"eyes", "#8a5a24"}, {"tusk", "#efe4c8"}, {"nail", "#c4b494"}, {"hair", "#3b312b"}, {"hairLight", "#a8714a"}, {"mouth", "#33201f"}},
    .breeds = {
      {"african", {.label = "African", .about = "Ears like sails, a hollow back, and tusks on bull and cow."}},
      {"asian", {.label = "Asian", .about = "Two domes on its forehead, a round back, small ears, and pink freckles where the grey has gone.", .size = 0.84, .body = {{"bulk", 1.08}, {"legs", 0.9}, {"tusks", 0.75}, {"long", 1.03}}, .options = {{"ears", "small"}, {"head", "domed"}, {"back", "arched"}}, .pattern = "freckled", .colors = {{"coat", "#7f7a78"}, {"dark", "#4f4a4b"}, {"light", "#a09894"}, {"earIn", "#968480"}, {"eyes", "#9a6a2c"}}}},
      {"calf", {.label = "Calf", .about = "Knee-high to its mother, fuzzy on top, and not yet sure what the trunk is for.", .size = 0.37, .body = {{"head", 1.28}, {"legs", 0.86}, {"long", 0.84}, {"bulk", 0.92}, {"tusks", 0}, {"nose", 0.86}, {"ears", 0.92}, {"folds", 1.5}, {"hair", 0.3}, {"tail", 0.9}}, .colors = {{"coat", "#94867c"}, {"dark", "#64564f"}, {"light", "#b8a798"}, {"earIn", "#b39788"}}, .manner = {.wag = 16, .wagRate = 0.8, .tempo = 1.35}}},
      {"desert", {.label = "Desert", .about = "Long in the leg and lean, red with the dust it bathes in.", .size = 0.97, .body = {{"legs", 1.18}, {"bulk", 0.8}, {"tusks", 0.55}, {"ears", 1.08}, {"folds", 1.4}, {"nose", 1.04}, {"long", 0.95}}, .pattern = "dusty", .colors = {{"coat", "#9b8c7e"}, {"dark", "#65564b"}, {"light", "#bdab97"}, {"dust", "#9c7159"}, {"earIn", "#ad917f"}}}},
      {"mammoth", {.label = "Mammoth", .about = "A hill of brown hair with tusks that go round in a curl.", .size = 0.98, .body = {{"hair", 1.15}, {"tusks", 2.05}, {"head", 1.12}, {"bulk", 1.12}, {"legs", 0.95}, {"ears", 0.9}, {"tail", 0.62}, {"folds", 0.5}}, .options = {{"ears", "tiny"}, {"head", "peaked"}, {"back", "sloping"}, {"tusks", "spiral"}}, .colors = {{"coat", "#6d452b"}, {"dark", "#33201a"}, {"light", "#8a5a38"}, {"earIn", "#7a5746"}, {"hair", "#38211a"}, {"hairLight", "#a86f42"}, {"tusk", "#e9dab4"}, {"eyes", "#7a4a1e"}, {"nail", "#8f8270"}}, .manner = {.neck = -4}}},
      {"festival", {.label = "White festival elephant", .about = "Pale as milk tea and painted from the forehead to the toes for the procession.", .size = 0.86, .body = {{"bulk", 1.1}, {"legs", 0.92}, {"tusks", 1.25}, {"long", 1.02}}, .options = {{"ears", "small"}, {"head", "domed"}, {"back", "arched"}}, .pattern = "painted", .colors = {{"coat", "#cdb8aa"}, {"dark", "#957c72"}, {"light", "#e6d6c8"}, {"earIn", "#dcb4a6"}, {"pink", "#dcb7aa"}, {"eyes", "#6f8aa0"}, {"nail", "#f0e2c4"}}}},
      {"straighttusk", {.label = "Straight-tusked", .about = "The giant of the old woods, a crest across its forehead and tusks like lances.", .size = 1.22, .body = {{"tusks", 2.0}, {"head", 1.2}, {"legs", 1.08}, {"bulk", 1.04}, {"ears", 1.25}, {"folds", 1.2}}, .options = {{"ears", "small"}, {"head", "domed"}, {"back", "arched"}, {"tusks", "straight"}}, .pattern = "muddy", .colors = {{"coat", "#6d6460"}, {"dark", "#443c3a"}, {"light", "#8f847c"}, {"dust", "#7d5c40"}, {"earIn", "#837069"}}}},
      {"dwarf", {.label = "Island dwarf", .about = "Shrunk by ten thousand years on an island, to the size of a pony.", .size = 0.34, .body = {{"head", 1.22}, {"legs", 0.76}, {"bulk", 1.2}, {"long", 0.92}, {"ears", 1.2}, {"tusks", 0.95}, {"nose", 0.95}, {"folds", 0.7}}, .options = {{"ears", "small"}, {"head", "peaked"}, {"back", "arched"}, {"tusks", "straight"}}, .colors = {{"coat", "#8b7f86"}, {"dark", "#574c55"}, {"light", "#aca0a3"}, {"earIn", "#b08f92"}}, .manner = {.wag = 14, .wagRate = 0.7, .tempo = 1.15}}},
    },
    .skeleton = skeleton,
    .jawOpen = OPEN,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .under = {.body = {{"hair", 0}}},
    .channels = {{"tusk", {"plastic", "tusk"}}, {"nail", {"leather", "nail"}}, {"hair", {"hair", "hair"}}},
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] + 0.02 && y > 0 ? 1.6 : 1; },
    .manner = {.neck = 0, .head = 0, .tail = 0, .tailRun = 30, .wag = 9, .wagRate = 0.35, .tempo = 0.85},
    .gaits = {
      {"walk", {.time = 1.5, .stride = 1.24, .down = 0.68, .beats = {{"HL", 0}, {"FL", 0.21}, {"HR", 0.5}, {"FR", 0.71}}, .lift = {0.085, 0.07}, .flex = {58, 20}, .curl = 42, .tip = 24, .carry = -0.022, .bob = {.much = 0.011, .times = 2, .at = 0.1}, .sway = 0.04, .roll = 2, .bend = 4, .nod = {.much = 3, .times = 2, .at = 0.05}}},
      // as fast as an elephant goes: a walk still, one foot always on the ground, the knees bent and the back all but level
      {"rush", {.time = 0.52, .stride = 1.62, .down = 0.53, .beats = {{"HL", 0}, {"FL", 0.16}, {"HR", 0.5}, {"FR", 0.66}}, .lift = {0.15, 0.13}, .flex = {66, 30}, .curl = 50, .tip = 32, .carry = -0.075, .bob = {.much = 0.016, .times = 2, .at = 0.36}, .sway = 0.028, .roll = 2.6, .bend = 4, .nod = {.much = 3, .times = 2, .at = 0.2}}},
      {"stalk", {.time = 2.3, .stride = 0.95, .down = 0.76, .beats = {{"HL", 0}, {"FL", 0.25}, {"HR", 0.5}, {"FR", 0.75}}, .lift = {0.17, 0.13}, .flex = {66, 24}, .curl = 50, .tip = 22, .carry = -0.07, .bob = {.much = 0.012, .times = 2, .at = 0.1}, .sway = 0.05, .roll = 3, .bend = 5, .nod = {.much = 1, .times = 2, .at = 0}}},
    },
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_elephant() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::elephant());
}
}  // namespace fx
