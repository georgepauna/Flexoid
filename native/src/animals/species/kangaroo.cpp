#include "../../core/prims.h"
#include "../clips/quadruped.h"
#include "../hoppers.h"
#include "../wear.h"

namespace fx::animals {

namespace {

using namespace hoppers;
using quadruped_clips::carried, quadruped_clips::QUADRUPED;

/** A red kangaroo as it stands about, sitting back on its tail: 1 unit = 1.35 m. The arms hang before the chest and never reach the ground of themselves. */
const QuadJoints& JOINTS() {
  static const QuadJoints q{
    .body = {0.645, -0.032}, .loin = {0.552, -0.1}, .hips = {0.45, -0.155}, .chest = {0.735, 0.042},
    .neck = {{0.806, 0.08}, {0.85, 0.102}, {0.89, 0.116}}, .head = {0.928, 0.128}, .jaw = {0.913, 0.158},
    .fore = {.x = 0.09, .foot = 0.072, .blade = {0.8, 0.026}, .shoulder = {0.742, 0.104}, .elbow = {0.622, 0.082}, .wrist = {0.556, 0.172}, .ball = {0.53, 0.216}},
    .hind = {.x = 0.088, .foot = 0.078, .hip = {0.415, -0.12}, .knee = {0.318, 0.078}, .hock = {0.044, -0.168}, .ball = {0.034, 0.032}},
  };
  return q;
}
/** The tail from its root: how long each piece is and how steeply it goes down, until it lies on the ground. */
constexpr V2 TAIL[] = {{0.125, 43}, {0.135, 45}, {0.14, 40}, {0.14, 27}, {0.145, 14}, {0.145, 5}, {0.14, 2}};
double tailR(double f, double b) { return 0.082 * b * pow(1 - f, 1.6) + 0.024 + 0.022 * sin(PI * f); }
double headOf(const Traits& t) { return 1.24 * t.body["head"] * (1 + 0.18 * t.toon); }

/** The joints with the sliders in them: legs from the ground up, the trunk out from the hips along its own slope, arms from the shoulder, the tail out behind. */
QuadJoints joints(const Traits& t) {
  const QuadJoints& J = JOINTS();
  const auto& h = J.hind;
  const double legs = t.body["legs"], trunk = t.body["trunk"], tail = t.body["tail"], bulk = t.body["bulk"], up = (legs - 1) * (h.hip[0] - h.ball[0]), wide = 0.55 + 0.45 * bulk, len = 0.7 + 0.3 * t.body["arms"];
  const auto leg = [&](const YZ& p) { return YZ{h.ball[0] + (p[0] - h.ball[0]) * legs, p[1]}; };
  const auto fwd = [&](const YZ& p) { return YZ{h.hip[0] + up + (p[0] - h.hip[0]) * trunk, h.hip[1] + (p[1] - h.hip[1]) * trunk}; };
  const YZ sh = fwd(J.fore.shoulder), head = fwd(J.head);
  const auto arm = [&](const YZ& p) { return YZ{sh[0] + (p[0] - J.fore.shoulder[0]) * len, sh[1] + (p[1] - J.fore.shoulder[1]) * len}; };
  List<YZ> line{{J.hips[0] + up - 0.05, J.hips[1] - 0.075}};
  for (int i = 0; i < 7; i++) {
    const double y = line[i][0], z = line[i][1], L = TAIL[i][0] * tail, low = tailR((i + 1) / 7.0, bulk) * 0.92, ny = max(low, y - L * sin(TAIL[i][1] * D * (0.75 + 0.25 * legs)));
    line.push_back({ny, z - sqrt(max(0.0, L * L - pow(ny - y, 2)))});
  }
  return {
    .body = fwd(J.body), .loin = fwd(J.loin), .hips = fwd(J.hips), .chest = fwd(J.chest), .neck = mapped(J.neck, fwd), .head = head, .jaw = {head[0] - 0.015, head[1] + 0.03}, .tail = line,
    .fore = {.x = J.fore.x * wide, .foot = *J.fore.foot * wide, .blade = fwd(J.fore.blade), .shoulder = sh, .elbow = arm(J.fore.elbow), .wrist = arm(J.fore.wrist), .ball = arm(J.fore.ball)},
    .hind = {.x = h.x * wide, .foot = *h.foot * wide, .hip = leg(h.hip), .knee = leg(h.knee), .hock = {h.hock[0], h.ball[1] + (h.hock[1] - h.ball[1]) * t.body["feet"]}, .ball = h.ball},
  };
}
V3 eyeAt(const Kit::Local& h) { return h(0.041, 0.034, 0.064); }
/** The left ear from its root to its tip, in head sizes. */
List<V3> earLine(const Traits& t, const Kit::Local& h) {
  const double e = t.body["ears"];
  return {h(0.02, 0.056, 0.004), h(0.031, 0.075 + 0.026 * e, -0.001), h(0.042 + 0.006 * e, 0.08 + 0.085 * e, -0.008), h(0.045 + 0.014 * e, 0.08 + 0.14 * e, -0.012)};
}
/** Where the joey is: its own joint deep in the pouch, its head, and how big that is. */
struct Joey { V3 at, head; double s; };
Joey joeyOf(const QuadJoints& q, const Traits& t) {
  const double s = 0.86 * (0.4 + 0.6 * t.body["trunk"]), y = lerp(q.loin[0], q.hips[0], 0.2), z = lerp(q.loin[1], q.hips[1], 0.2) + 0.13 * t.body["bulk"];
  return {{0, y - 0.085, z - 0.035}, {0, y + 0.006, z + 0.078}, s};
}
constexpr V3 JEYE{0.043, 0.034, 0.05}, JEAR[] = {{0.028, 0.046, 0.008}, {0.052, 0.072, 0.014}, {0.08, 0.092, 0.02}, {0.108, 0.106, 0.024}};

/** How high the mouth of the pouch is. */
double rimAt(const QuadJoints& q) { return lerp(q.loin[0], q.hips[0], 0.42); }

Skel skeleton(const Traits& t) {
  const double hs = headOf(t);
  QuadJoints q = joints(t);
  const Kit::Local h{{0, q.head[0], q.head[1]}, hs};
  const List<V3> line = earLine(t, h);
  q.eye = eyeAt(h);
  q.ear = {line[0], line[2], line[3]};
  const Skel s = quadruped(q);
  Skel out;
  for (int i = 0; i < int(s.names.size()); i++) {
    const Str& n = s.names[i];
    Str up = s.parent[i] < 0 ? Str() : s.names[s.parent[i]];
    // (a joint more in the ribs and in the waist)
    if (n == "Chest" || n == "Hips") {
      const Str more = n == "Chest" ? "Ribs" : "Waist";
      out.bone(more, up, s.at[s.parent[i]].clone().lerp(s.at[i], 0.5).toArray());
      up = more;
    }
    // (the elbows stand clear of the ribs)
    const double e = endsWith(n, "Forearm") ? 0.036 : endsWith(n, "Hand") ? 0.014 : 0;
    const Vec3& p = s.at[i];
    out.bone(n, up, {p.x + sign(p.x) * e * (0.5 + 0.5 * t.body["bulk"]), p.y, p.z});
  }
  if (t.options["pouch"] == "joey") {
    const Joey joey = joeyOf(q, t);
    const Kit::Local l{joey.head, joey.s};
    const auto at = [&](const V3& p) { return l(p[0], p[1], p[2]); };
    out.bone("Joey", "Waist", joey.at).bone("JoeyHead", "Joey", joey.head).pair("JoeyEye", "JoeyHead", at(JEYE)).pair("JoeyLid", "JoeyHead", at(JEYE)).pair("JoeyEar", "JoeyHead", at(JEAR[0])).pair("JoeyEar2", "JoeyEar", at(JEAR[2]));
  }
  out.legs = s.legs;
  out.roles = s.roles;
  out.roles.front = {"Ribs", "Chest"};
  out.roles.back = {"Loin", "Waist", "Hips"};
  return out;
}

struct Notes { double hs; Kit::Local h; const Flesh* flesh; double tip; V3 eye; List<V3> ear; Opt<Joey> joey; double rim; V3 hips, chest, wrist, toe; };
double wr0(Kit& k) { return k.j("LeftHand")[2] - 0.02; }
/** A hand: a palm and five fingers, a claw's length apart, hanging from the wrist. */
constexpr V3 FINGERS[] = {{-0.0155, 0.008, 0.021}, {-0.0085, 0.015, 0.031}, {0.0, 0.018, 0.035}, {0.0085, 0.0155, 0.031}, {0.0155, 0.009, 0.022}};
void hand(Flesh& f, const V3& wr, const V3& ba, double g) {
  const Vec3 d = Vec3(0, ba[1] - wr[1], ba[2] - wr[2]).normalize();
  f.ball({.part = "hand", .bone = "LeftPaw", .at = {ba[0], ba[1], ba[2]}, .r = {0.0205 * g, 0.0125 * g, 0.021 * g}, .k = 0.008, .turn = {-atan2(d.y, d.z) / D, 0, 0}});
  for (const auto& [dx, a, b] : FINGERS) f.tube({.part = "finger", .bones = {"LeftPaw"}, .keys = {{.p = {ba[0] + dx * g * 0.8, ba[1] + d.y * a * g, ba[2] + d.z * a * g}, .r = 0.0065 * g}, {.p = {ba[0] + dx * g * 1.18, ba[1] + d.y * b * g - 0.003 * g, ba[2] + d.z * b * g}, .r = 0.0052 * g}}, .k = 0.003});
}
/** The hind foot: a ski of a sole, one toe that does all the work, one beside it, and two thin ones grown together to comb with. */
void foot(Flesh& f, const V3& ho, const V3& bt, double ft, double g) {
  f.tube({.part = "foot", .bones = {"LeftFoot", "LeftToe"}, .keys = {
    {.p = {ho[0], ho[1] - 0.006, ho[2] - 0.008}, .r = {0.0245 * g, 0.036, 0.034}},
    {.p = {lerp(ho[0], bt[0], 0.4), 0.033, lerp(ho[2], bt[2], 0.4)}, .r = {0.024 * g, 0.031}},
    {.p = {bt[0], 0.0295, bt[2] - 0.004}, .r = {0.0305 * g, 0.0275}},
    {.p = {bt[0] + 0.004, 0.0245, bt[2] + 0.034 * ft}, .r = {0.0265 * g, 0.0225}},
  }, .k = 0.012, .side = {1, 0, 0}});
  f.tube({.part = "toes", .bones = {"LeftToe"}, .keys = {{.p = {bt[0] + 0.0015, 0.0235, bt[2] + 0.02}, .r = {0.0185 * g, 0.02}}, {.p = {bt[0] + 0.002, 0.0205, bt[2] + 0.108 * ft}, .r = {0.0175 * g, 0.0185}}}, .k = 0.006, .side = {1, 0, 0}});
  f.tube({.part = "toes", .bones = {"LeftToe"}, .keys = {{.p = {bt[0] + 0.0245 * g, 0.019, bt[2] + 0.004}, .r = {0.013 * g, 0.0155}}, {.p = {bt[0] + 0.0325 * g, 0.0155, bt[2] + 0.06 * ft}, .r = {0.0122 * g, 0.0135}}}, .k = 0.005, .side = {1, 0, 0}});
  f.tube({.part = "toes", .bones = {"LeftToe"}, .keys = {{.p = {bt[0] - 0.0225 * g, 0.019, bt[2] + 0.0}, .r = {0.0095 * g, 0.0135}}, {.p = {bt[0] - 0.0265 * g, 0.0145, bt[2] + 0.044 * ft}, .r = {0.0095 * g, 0.0115}}}, .k = 0.005, .side = {1, 0, 0}});
}
/** The joey that looks out of the pouch: a head, a neck that goes down into it, and two paws on the edge. */
void child(Flesh& f, const Joey& joey) {
  const double s = joey.s;
  const Kit::Local h{joey.head, s};
  f.limb("joey", 0.012, [&] {
    f.tube({.part = "joey", .bones = {"Joey", "JoeyHead"}, .keys = {{.p = joey.at, .r = 0.042 * s}, {.p = h(0, -0.05, -0.028), .r = 0.042 * s}, {.p = h(0, 0.004, 0.002), .r = 0.037 * s}}, .k = 0.012});
    f.tube({.part = "joeyhead", .bones = {"JoeyHead"}, .keys = {
      {.p = h(0, -0.001, 0.108), .r = {0.0235 * s, 0.022 * s}},
      {.p = h(0, 0.014, 0.066), .r = {0.0375 * s, 0.0385 * s}},
      {.p = h(0, 0.026, 0.026), .r = {0.0465 * s, 0.0465 * s}},
      {.p = h(0, 0.02, 0.0), .r = {0.04 * s, 0.041 * s}},
    }, .k = 0.014});
    // (one by one: what is mirrored has a limb of its own on the other side)
    for (int g : {1, -1}) {
      f.ball({.part = "joeyhead", .bone = "JoeyHead", .at = h(0.012 * g, -0.012, 0.106), .r = {0.0165 * s, 0.0145 * s, 0.018 * s}, .k = 0.008});
      f.dig({.cut = "socket", .at = h((JEYE[0] + 0.007) * g, JEYE[1], JEYE[2] + 0.004), .r = {0.0165 * s, 0.021 * s, 0.022 * s}, .k = 0.006});
    }
  });
}
void flesh(Kit& k) {
  const Traits& t = k.traits;
  Flesh& f = k.flesh;
  const double hs = headOf(t);
  const Kit::Local h = k.local("Head", hs);
  const QuadJoints q = joints(t);
  const Str pouch = t.options["pouch"];
  const Opt<Joey> joey = pouch == "joey" ? Opt<Joey>(joeyOf(q, t)) : std::nullopt;
  const double w = k.b("bulk"), a = k.b("arms"), mz = k.b("muzzle"), ft = k.b("feet"), fat = 0.01 * k.b("fur"), pz = 0.108 + 0.057 * mz, male = pouch == "none" ? 1 : 0.88;
  const V3 eye = k.j("LeftEye");
  note(t, Notes{.hs = hs, .h = h, .flesh = &f, .tip = pz, .eye = eye, .ear = earLine(t, h), .joey = joey, .rim = rimAt(q), .hips = k.j("Hips"), .chest = k.j("Chest"), .wrist = k.j("LeftHand"), .toe = k.j("LeftToe")});
  f.cell = 0.0125;
  const double hy = k.j("Hips")[1], hz = k.j("Hips")[2], ly = k.j("Loin")[1], lz = k.j("Loin")[2], by = k.j("Body")[1], bz = k.j("Body")[2], cy = k.j("Chest")[1], cz = k.j("Chest")[2];
  const V3 n1 = k.j("Neck1"), n2 = k.j("Neck2"), n3 = k.j("Neck3");
  const double m = 0.7 * w + 0.3;
  // the trunk: a pear on a slope, all its weight in the hips
  f.tube({.part = "trunk", .bones = {"Hips", "Waist", "Loin", "Body", "Ribs", "Chest"}, .keys = {
    {.p = {0, hy - 0.056, hz - 0.052}, .r = {0.09 * m + fat, 0.088}},
    {.p = {0, hy + 0.0, hz + 0.012}, .r = {0.116 * m + fat, 0.118 + fat, 0.13 * m + fat}},
    {.p = {0, ly - 0.004, lz + 0.016}, .r = {0.122 * w + fat, 0.12 + fat, 0.136 * w + fat}},
    {.p = {0, by, bz + 0.01}, .r = {0.107 * w + fat, 0.106 + fat, 0.118 * w + fat}},
    {.p = {0, cy, cz + 0.004}, .r = {0.086 * w * (0.72 + 0.28 * a) + fat, 0.086 + fat, 0.088 * w * (0.75 + 0.25 * a) + fat}},
    {.p = {0, n1[1] - 0.02, n1[2] - 0.008}, .r = {0.06 * m + fat, 0.058, 0.06 * m}},
  }, .k = 0.05});
  f.tube({.part = "neck", .bones = {"Chest", "Neck1", "Neck2", "Neck3", "Head"}, .keys = {
    {.p = {0, cy + 0.028, cz + 0.022}, .r = {0.062 * m + fat, 0.066}},
    {.p = n1, .r = {0.051 * w * male + fat, 0.054 * m + fat}},
    {.p = n2, .r = {0.0435 * w * male + fat, 0.045 * m + fat}},
    {.p = {0, n3[1], n3[2]}, .r = {0.04 * hs * m + fat, 0.041 * hs * m + fat}},
    {.p = h(0, 0.012, 0.012), .r = {0.038 * hs, 0.038 * hs}},
  }, .k = 0.04});
  // the head of a small deer: a long face that hardly narrows, square at the nose
  f.tube({.part = "head", .bones = {"Head"}, .keys = {
    {.p = h(0, -0.0035, pz - 0.016), .r = {0.0235 * hs, 0.0245 * hs, 0.022 * hs}},
    {.p = h(0, 0.0045, lerp(0.078, pz, 0.4)), .r = {0.0275 * hs, 0.031 * hs, 0.027 * hs}},
    {.p = h(0, 0.0205, 0.072), .r = {0.0385 * hs, 0.04 * hs, 0.038 * hs}},
    {.p = h(0, 0.0265, 0.036), .r = {0.0445 * hs, 0.0455 * hs, 0.044 * hs}},
    {.p = h(0, 0.02, 0.0), .r = {0.039 * hs, 0.041 * hs, 0.04 * hs}},
  }, .k = 0.022 * hs});
  f.tube({.part = "chin", .bones = {"Jaw"}, .keys = {
    {.p = h(0, -0.018, 0.046), .r = {0.03 * hs, 0.026 * hs}},
    {.p = h(0, -0.0245, lerp(0.078, pz, 0.35)), .r = {0.0205 * hs, 0.0165 * hs}},
    {.p = h(0, -0.0265, pz - 0.022), .r = {0.0165 * hs, 0.0125 * hs}},
  }, .k = 0.014 * hs});
  f.both([&] {
    f.ball({.part = "cheek", .bone = "Head", .at = h(0.025, 0.0, 0.05), .r = {0.0235 * hs + 0.4 * fat, 0.035 * hs, 0.037 * hs}, .k = 0.022 * hs, .turn = {22, 0, 0}});
    f.ball({.part = "lip", .bone = "Head", .at = h(0.0125, -0.0085, pz - 0.012), .r = {0.0175 * hs, 0.0165 * hs, 0.021 * hs}, .k = 0.012 * hs});
    f.ball({.part = "head", .bone = "Head", .at = h(0.033, 0.0535, 0.056), .r = {0.0165 * hs, 0.0095 * hs, 0.026 * hs}, .k = 0.016 * hs, .turn = {14, 0, -28}});
    f.dig({.cut = "socket", .at = {eye[0] + 0.007 * hs, eye[1], eye[2] + 0.003 * hs}, .r = {0.016 * hs, 0.0175 * hs * k.b("eyes"), 0.019 * hs * k.b("eyes")}, .k = 0.008 * hs});
    // nostrils like two commas in the square of the nose
    f.dig({.cut = "nostril", .at = h(0.0128, 0.0035, pz + 0.0055), .r = {0.005 * hs, 0.0035 * hs, 0.007 * hs}, .k = 0.002 * hs});
  });
  f.mouth({.corner = h(0, -0.018, 0.082 + 0.012 * mz), .tip = h(0, -0.0215, pz + 0.02), .open = 6, .gap = 0.003 * hs, .sag = 0.002 * hs});
  cutAs(f, "lips");

  f.both([&] {
    const V3 sh = k.j("LeftUpperArm"), el = k.j("LeftForearm"), wr = k.j("LeftHand"), ba = k.j("LeftPaw");
    const V3 hp = k.j("LeftThigh"), kn = k.j("LeftShin"), ho = k.j("LeftFoot"), bt = k.j("LeftToe");
    const auto at = [&](const V3& p, const V3& q, double v) { return V3{lerp(p[0], q[0], v), lerp(p[1], q[1], v), lerp(p[2], q[2], v)}; };
    f.limb("fore", 0.03, [&] {
      f.tube({.part = "arm", .bones = {"LeftBlade", "LeftUpperArm", "LeftForearm", "LeftHand", "LeftPaw"}, .keys = {
        {.p = {sh[0] * 0.75, sh[1] + 0.045, sh[2] - 0.05}, .r = {0.034 * m, 0.046}},
        {.p = {sh[0] + 0.008 * (a - 1), sh[1] - 0.004, sh[2] - 0.008}, .r = {0.0345 * a + 0.4 * fat, 0.042 * a + 0.4 * fat}},
        {.p = at(sh, el, 0.6), .r = {0.0285 * a + 0.4 * fat, 0.034 * a + 0.4 * fat}},
        {.p = el, .r = {0.0225 * a + 0.4 * fat, 0.0255 * a + 0.4 * fat}},
        {.p = at(el, wr, 0.38), .r = {0.0235 * a + 0.4 * fat, 0.0255 * a + 0.4 * fat}},
        {.p = wr, .r = {0.0145 * (0.6 + 0.4 * a), 0.0135 * (0.6 + 0.4 * a)}},
        {.p = at(wr, ba, 0.7), .r = {0.0185 * (0.6 + 0.4 * a), 0.0115 * (0.6 + 0.4 * a)}},
      }, .k = 0.014, .side = {1, 0, 0}});
      hand(f, wr, ba, 0.6 + 0.4 * a);
    });
    f.limb("hind", 0.036, [&] {
      // the haunch, a wheel as wide as the hips, and the long shin that comes out from under it
      f.ball({.part = "haunch", .bone = "LeftThigh", .at = {hp[0] + 0.006, lerp(hp[1], kn[1], 0.42), lerp(hp[2], kn[2], 0.42) - 0.006}, .r = {0.07 * m + 0.6 * fat, 0.124 * (0.75 + 0.25 * w) + 0.4 * fat, 0.158 * (0.8 + 0.2 * w)}, .k = 0.034, .turn = {22, 0, 0}});
      f.tube({.part = "hindleg", .bones = {"LeftThigh", "LeftShin", "LeftFoot"}, .keys = {
        {.p = {hp[0] * 0.8, hp[1], hp[2]}, .r = {0.055 * m, 0.085}},
        {.p = at(hp, kn, 0.6), .r = {0.052 * m, 0.072}},
        {.p = {kn[0], kn[1] - 0.012, kn[2] - 0.018}, .r = {0.043 * m, 0.049 * m}},
        {.p = at(kn, ho, 0.36), .r = {0.04 * m, 0.049 * m}},
        {.p = at(kn, ho, 0.72), .r = {0.024 * (0.6 + 0.4 * m), 0.0275 * (0.6 + 0.4 * m)}},
        {.p = {ho[0], ho[1] + 0.006, ho[2] + 0.004}, .r = {0.0215 * (0.6 + 0.4 * m), 0.0235}},
      }, .k = 0.02, .side = {1, 0, 0}});
      foot(f, ho, bt, ft, 0.6 + 0.4 * m);
    });
    // where the shoulder lies on the ribs
    if (a > 1.15) f.crease({{sh[0] * 0.2, sh[1] - 0.052, sh[2] + 0.06}, {sh[0] * 0.8, sh[1] - 0.07, sh[2] + 0.02}, {sh[0] + 0.02, sh[1] - 0.05, sh[2] - 0.02}}, 0.012, 0.007 * min(1, (a - 1) * 2));
    if (a > 1.15) f.ball({.part = "trunk", .at = {0.036 * w, sh[1] - 0.022, sh[2] + 0.012}, .r = {0.042 * w, 0.046, 0.034 * a}, .k = 0.022});
  });
  // the tail: as thick at its root as the thigh, a leg as good as the others
  f.limb("tail", 0.045, [&] {
    List<TubeKey> keys{{.p = {0, hy - 0.012, hz - 0.03}, .r = {0.08 * m, 0.082}}};
    for (int i = 0; i < 7; i++) keys.push_back({.p = k.j("Tail" + std::to_string(i + 1)), .r = tailR(i / 7.0, 0.4 + 0.6 * w) + 0.25 * fat});
    keys.push_back({.p = {0, q.tail[7][0], q.tail[7][1]}, .r = 0.017});
    f.tube({.part = "tail", .bones = {"Hips", "Tail1", "Tail2", "Tail3", "Tail4", "Tail5", "Tail6", "Tail7"}, .keys = keys, .k = 0.05});
  });
  if (pouch != "none") {
    // the pouch: a fold of the belly that hangs a little, its mouth turned up
    const double full = joey ? 1 : 0.3, y = lerp(ly, hy, 0.4), z = lerp(lz, hz, 0.4);
    f.ball({.part = "pouch", .at = {0, y - 0.052, z + 0.1 * w + 0.016 * full}, .r = {0.084 * w + 0.004 * full, 0.076 + 0.008 * full, 0.052 + 0.024 * full}, .k = 0.03, .turn = {30, 0, 0}});
  }
  if (joey) child(f, *joey);
  // where the haunch lies on the flank (last: a flesh once asked where its skin is takes no more limbs into account)
  const V3 hp = k.j("LeftThigh"), kn = k.j("LeftShin");
  const double hcy = lerp(hp[1], kn[1], 0.42), hcz = lerp(hp[2], kn[2], 0.42) - 0.006;
  f.both([&] {
    f.crease(mapped(List<double>{118, 92, 66, 40, 14}, [&](double q) {
      const double c = cos((q - 22) * D) * 0.158 * (0.8 + 0.2 * w), e = sin((q - 22) * D) * 0.124 * (0.75 + 0.25 * w), s = sin(22 * D), g = cos(22 * D);
      return f.onto({hp[0] + 0.05, hcy + 1.04 * (e * g - c * s), hcz + 1.04 * (c * g + e * s)}).p.toArray();
    }), 0.011, 0.006);
  });
  f.finer('y', 0, 0.05, 1.7);
  f.finer('y', h(0, -0.045, 0)[1], h(0, 0.07, 0)[1], 1.8);
  f.finer('z', wr0(k), h(0, 0, pz + 0.03)[2], 1.35);
}
/** The mask of its kind, and the lips: dark along both edges, red behind them and ever darker down the throat. */
void face(Spot& p, const Rec<RGB>& c, const Traits& t, const Notes& N, double u, double v, double z, double wild) {
  const Str& pat = t.pattern;
  const V3& E = N.eye;
  const double hs = N.hs, pz = N.tip, eyeD = hypot(abs(p.x) - E[0], p.y - E[1], p.z - E[2]) / (hs * t.body["eyes"]), z0 = 0.082 + 0.012 * t.body["muzzle"];
  // how far a place is above the line from the corner of the lips to the root of the ear
  const auto line = [&](double za, double va, double zb, double vb) { const double dz = zb - za, dv = vb - va, f = clamp(((z - za) * dz + (v - va) * dv) / (dz * dz + dv * dv), 0, 1); return hypot(z - za - dz * f, v - va - dv * f) + 0.0016 * wild; };
  const double muz = edge(z, z0 - 0.005, 0.02);
  p.mix(c["light"], 0.9 * (1 - edge(v + 0.004 * wild + 0.09 * (z - 0.05), -0.016, 0.005)));
  if (pat == "red") {
    // white from the lip to under the eye, and a black smear before it
    p.mix(c["light"], 0.95 * (1 - edge(line(pz - 0.008, -0.0125, 0.045, 0.002), 0.0088 - 0.0025 * muz, 0.002)));
    p.mix(c["dark"], 0.85 * (1 - edge(line(pz - 0.018, 0.0, pz - 0.05, 0.0075), 0.0052, 0.002)) * edge(u, 0.013, 0.003));
    p.mix(c["dark"], 0.3 * edge(v, 0.012, 0.012) * muz);
  } else if (pat == "plain") p.mix(c["dark"], 0.5 * muz * edge(v, -0.004, 0.01)).mix(c["light"], 0.35 * (1 - edge(line(z0 - 0.02, -0.004, 0.03, 0.004), 0.011, 0.005)));
  else if (pat == "wallaby") {
    p.mix(c["dark"], 0.88 * edge(z + 0.35 * v + 0.004 * wild, z0 + 0.008, 0.012) * edge(v, -0.008, 0.004));
    p.mix(c["light"], 0.95 * (1 - edge(line(pz - 0.012, -0.0135, 0.038, -0.001), 0.006, 0.002))).mix(c["dark"], 0.45 * edge(v, 0.04, 0.012) * (1 - edge(u, 0.028, 0.01)));
  } else if (pat == "rock") p.mix(c["dark"], 0.8 * (1 - edge(u + 0.002 * wild, 0.008, 0.003)) * edge(v, 0.01, 0.01)).mix(c["dark"], 0.7 * (1 - edge(line(pz - 0.02, 0.004, 0.075, 0.022), 0.0055, 0.002))).mix(c["light"], 0.95 * (1 - edge(line(pz - 0.014, -0.0115, 0.022, 0.004), 0.0075, 0.002)));
  else if (pat == "tree") p.mix(c["light"], 0.85 * (1 - edge(v + 0.3 * (0.05 - z) + 0.004 * wild, 0.012, 0.008))).mix(c["dark"], 0.35 * edge(z, z0, 0.03) * edge(v, 0.002, 0.01));
  p.mix(c["light"], 0.55 * (1 - edge(eyeD + 0.0012 * wild, 0.0245, 0.003)));
  const double tip = pz + 0.02, on = clamp((z - z0) / (tip - z0), 0, 1), f = z - z0, off = abs(v + 0.018 + 0.0035 * on + 0.002 * sin(PI * on)), d = f < 0 ? hypot(off, f) - 0.0016 : off - 0.0016 - 0.052 * f, deep = p.cut == "lips" || d < 0.0025 ? -N.flesh->at(p.x, p.y, p.z) / hs : 0;
  p.mix(c["lips"], 0.9 * max(1 - edge(d, 0.0028, 0.0008), edge(deep, 0.0022, 0.001), p.cut == "nostril" ? 1 : 0));
  if (deep > 0) p.mix(c["mouth"], edge(deep, 0.0075, 0.002)).tone(1 - 0.6 * edge(deep, 0.03, 0.02));
  if (p.part == "lip") for (const auto& [y, q] : {V2{0.002, 0}, V2{-0.0035, 0.0045}, V2{-0.0085, 0}}) p.mix(c["dark"], 0.7 * (1 - edge(hypot(z - pz + 0.022 + q, v - y), 0.0013, 0.001)));
}
void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Notes& N = noted<Notes>(t);
  const Opt<Joey>& joey = N.joey;
  const Str& pat = t.pattern;
  const V3 o = N.h(0, 0, 0);
  const double hs = N.hs, u = abs(p.x) / hs, v = (p.y - o[1]) / hs, z = (p.z - o[2]) / hs, wild = (noise(p.x, p.y, p.z, 0.03, t.seed) - 0.5) * 2, fine = (noise(p.x, p.y, p.z, 0.01, t.seed + 3) - 0.5) * 2;
  const bool head = p.part == "head" || p.part == "cheek" || p.part == "lip" || p.part == "chin", arm = p.part == "arm" || p.part == "hand" || p.part == "finger", foot = p.part == "foot" || p.part == "toes",
    leg = p.part == "hindleg" || p.part == "haunch", trunk = p.part == "trunk" || p.part == "pouch" || p.part == "neck", young = joey && (p.part == "joey" || p.part == "joeyhead"), isEar = p.on == "ear" || p.on == "earIn", tail = p.part == "tail";
  p.set(c["coat"]);
  // how far down the breast and the belly a place is (0 to 1), whatever slope it is on
  const double low = p.part == "pouch" ? 1 : p.part == "neck" ? 1 - edge(0.5 * p.ny - 0.85 * p.nz + 0.2 * wild, -0.5, 0.1) : p.part == "trunk" ? p.under(-30 + 12 * wild + 14 * jag(p, 0.07, t.seed), 6) : 0, back = p.part == "trunk" || p.part == "neck" || tail ? edge(p.round + 14 * wild, 52, 26) : 0, inner = p.nx * p.side < -0.35 ? 1 : 0;
  const double hand = arm ? (p.part == "arm" ? edge(p.s + 0.03 * wild, 0.8, 0.06) : 1) : 0, toes = foot ? (p.part == "toes" ? 1 : edge(p.z + 0.02 * wild, N.toe[2] - 0.05, 0.05)) : 0;
  if (young || (isEar && joey && p.y < o[1] - 0.12)) {
    const double y = (p.y - joey->head[1]) / joey->s, q = (p.z - joey->head[2]) / joey->s;
    p.mix(c["light"], 0.18);
    if (p.on == "earIn") p.set(c["earIn"]);
    if (p.part == "joeyhead" && p.on.empty()) p.mix(c["light"], 0.85 * (1 - edge(y + 0.004 * wild - 0.05 * q, -0.007, 0.004))).mix(c["dark"], 0.35 * edge(q, 0.075, 0.025) * edge(y, 0.004, 0.01));
    return;
  }
  // every one of them: darker along the back, pale below and inside the legs
  const double pale = pat == "red" ? 0.9 : pat == "tree" ? 1 : 0.85;
  p.mix(c["dark"], (pat == "rock" || pat == "tree" ? 0.15 : 0.3) * back * (tail ? 0.7 : 1));
  if (trunk) p.mix(c["light"], pale * low * (p.part == "trunk" ? edge(p.s, 0.16, 0.1) : 1));
  if ((arm || leg || foot) && inner) p.mix(c["light"], 0.55 * (1 - hand));
  if (leg) p.mix(c["light"], 0.4 * (p.part == "hindleg" ? edge(p.s + 0.04 * wild, 0.62, 0.16) : 0));
  if (pat == "red") {
    if (arm) p.mix(c["light"], 0.45 * edge(p.s, 0.4, 0.2) * (1 - hand)).mix(c["dark"], 0.75 * hand);
    if (foot) p.mix(c["light"], 0.6 * (1 - toes)).mix(c["dark"], 0.6 * toes);
    if (tail) p.mix(c["light"], 0.5 * edge(p.s + 0.03 * wild, 0.42, 0.3));
  }
  if (pat == "plain") {
    if (arm) p.mix(c["dark"], 0.85 * hand);
    if (foot) p.mix(c["dark"], 0.75 * toes);
    if (tail) p.mix(c["dark"], 0.85 * edge(p.s + 0.05 * jag(p, 0.05, t.seed), 0.74, 0.03));
  }
  if (pat == "wallaby") {
    // rust over the nape and the shoulders, and everything it touches the world with is black
    const double cape = p.part == "neck" ? 1 - low : p.part == "trunk" ? edge(p.s + 0.05 * wild, 0.72, 0.1) * (1 - low) : arm ? 1 - edge(p.s, 0.3, 0.2) : 0;
    p.mix(c["rust"], 0.85 * cape);
    if (arm) p.mix(c["dark"], 0.92 * hand);
    if (foot) p.mix(c["dark"], 0.35 + 0.57 * toes);
    if (tail) p.mix(c["light"], 0.3 * edge(p.s, 0.2, 0.2)).mix(c["dark"], 0.9 * edge(p.s + 0.05 * jag(p, 0.05, t.seed), 0.8, 0.03));
  }
  if (pat == "rock") {
    // legs of orange, a white line along the flank with a dark one over it, a tail in rings
    if (arm || leg || foot) p.set(c["rust"]).mix(c["light"], 0.6 * inner * (1 - hand)).mix(c["dark"], 0.7 * hand + 0.35 * toes);
    if (p.part == "trunk") { const double r = p.round + 5 * wild; p.mix(c["dark"], 0.8 * edge(r, 74, 4) * edge(p.s, 0.3, 0.2)).mix(c["dark"], 0.75 * (1 - edge(abs(r + 3), 6, 2)) * edge(p.s, 0.38, 0.06) * (1 - edge(p.s, 0.86, 0.05))).mix(c["light"], 0.95 * (1 - edge(abs(r + 18), 8, 2)) * edge(p.s, 0.38, 0.06) * (1 - edge(p.s, 0.86, 0.05))); }
    if (p.part == "neck") p.mix(c["dark"], 0.7 * edge(p.round + 5 * wild, 76, 4));
    if (tail) { const double r = p.along * 13 + 0.25 * wild, f = r - floor(r); p.mix(c["rust"], 0.75 * edge(p.s, 0.16, 0.1)).mix(c["dark"], 0.88 * edge(p.s, 0.16, 0.05) * edge(f, 0.5, 0.05) * (1 - edge(f, 0.95, 0.04))).mix(c["dark"], 0.88 * edge(p.s, 0.93, 0.02)); }
  }
  if (pat == "tree") {
    // gold below, on the limbs and in two stripes down the back
    if (arm || leg || foot) p.mix(c["light"], leg ? 0.95 * edge(p.part == "hindleg" ? p.s + 0.06 * wild : 0, 0.42, 0.1) : arm ? 0.95 * edge(p.s + 0.05 * wild, 0.24, 0.08) : 1).mix(c["dark"], 0.35 * max(hand * (p.part == "arm" ? 0 : 1), p.part == "toes" ? 1 : 0));
    if (p.part == "trunk") p.mix(c["light"], 0.9 * (1 - edge(abs(p.round - 72 + 4 * wild), 5, 2)) * edge(p.s, 0.14, 0.1) * (1 - edge(p.s, 0.82, 0.08)));
    if (p.part == "neck") p.mix(c["light"], 0.6 * (1 - edge(p.round + 10 * wild, 20, 30)));
    if (tail) { const double spot = edge(noise(p.x, p.y, p.z, 0.05, t.seed + 7), 0.55, 0.05); p.mix(c["light"], 0.85 * edge(p.s, 0.1, 0.05) * (0.35 + 0.65 * spot)); }
  }
  if (isEar) {
    const double root = N.ear[0][1], top = N.ear[3][1], at = clamp((p.y - root) / (top - root), 0, 1);
    if (p.on == "ear") p.mix(c["dark"], 0.3 + (pat == "wallaby" || pat == "plain" ? 0.5 : 0.25) * edge(at + 0.03 * wild, 0.68, 0.1));
    else p.set(c["earIn"]).tone(0.88 + 0.14 * at).mix(c["light"], 0.45 * edge(at + 0.08 * fine, 0.55, 0.4)).mix(c["dark"], 0.5 * edge(at + 0.03 * wild, 0.93, 0.04));
  }
  if (head && p.on.empty()) face(p, c, t, N, u, v, z, wild);
  if (p.on == "lid") p.mix(c["dark"], 0.25);
  if (p.on == "pouch") p.mix(c["light"], pale * 0.8).tone(0.94);
  // (the shade inside the mouth of the pouch)
  if (t.options["pouch"] != "none" && p.on.empty() && trunk && p.nz > 0.1 && abs(p.x) < 0.062) p.mix(c["dark"], 0.7 * (1 - edge(abs(p.y - N.rim - 0.012 - 1.6 * p.x * p.x), 0.006, 0.006)));
  if (p.on.empty() && (p.part == "lip" || p.part == "hand" || p.part == "finger" || p.part == "toes" || p.part == "joeyhead" || (p.part == "trunk" && (p.s > 0.97 || p.s < 0.03)))) p.on = "skin";
}
/** The mouth of the pouch, a soft roll of skin; and the fur where it is long enough to stand out. */
void coat(Kit& k) {
  const Notes& N = noted<Notes>(k.traits);
  const double fur = k.b("fur");
  const Kit::Local& h = N.h;
  const double hs = N.hs;
  if (N.joey || k.opt("pouch") != "none") {
    const double z = lerp(k.j("Loin")[2], k.j("Hips")[2], 0.42), full = N.joey ? 1 : 0;
    const auto pts = filled(17, [&](int i) {
      const double a = (-1 + i / 8.0) * 46 * D;
      const Vec3 d(sin(a), 0, cos(a));
      return k.flesh.hit({0, N.rim + 0.05 * pow(sin(a), 2), z}, d, 1, true).value_or(Vec3(0, N.rim, z)).addScaledVector(d, 0.002 + full * 0.03 * pow(cos(a), 10));
    });
    k.coat("pouch", [&](Sink& sink) { sweep(sink, pts, [&](double f) { return 0.0035 + (0.008 + 0.002 * full) * sin(PI * f); }, k.trunkAt, {.cols = k.n(8), .caps = true}); });
  }
  if (fur < 0.1) return;
  const ShagOptions o{.len = 0.02 + 0.03 * fur, .wide = 0.0085 + 0.004 * fur, .thick = 0.32, .droop = 0.1, .points = 4, .gap = 0.021 + 0.003 * fur, .rise = 0.12 + 0.1 * fur};
  const auto going = [&](double len, const Fn<Vec3(const Vec3& p, const Vec3& n)>& way) { ShagOptions q = o; q.len = len, q.way = way; return q; };
  const double shaggy = clamp((fur - 0.45) * 2, 0, 1);
  if (shaggy) k.shag([&](const ShagAt& q) { return q.part == "cheek" && q.n.z < 0.2 && abs(q.n.x) > 0.3 && q.y < h(0, 0.02, 0)[1] ? 0.7 : 0; }, going(o.len * 0.8 * hs, [](const Vec3& p) { return Vec3(sign(p.x) * 0.3, -0.7, -0.9); }));
  k.shag([](const ShagAt& q) { return q.part == "neck" && q.round < -20 && q.s < 0.6 ? 0.7 : q.part == "trunk" && q.s > 0.86 && q.round < -30 ? 0.6 : 0; }, going(o.len * 1.15, [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.3, -1, 0.15); }));
  k.shag([](const ShagAt& q) { return q.part == "haunch" && q.n.z < -0.2 && q.n.y < 0.3 ? 0.55 : q.part == "arm" && q.s > 0.4 && q.s < 0.62 && q.n.y < 0 ? 0.7 : 0; }, going(o.len, [] { return Vec3(0, -1, -0.4); }));
  if (!shaggy) return;
  ShagOptions all = going(o.len * 1.1, [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.25, -1, -0.35); });
  all.seed = 4;
  k.shag([&](const ShagAt& q) { return q.part == "trunk" || q.part == "neck" ? 0.75 * shaggy : q.part == "haunch" ? 0.6 * shaggy : q.part == "tail" && q.s < 0.9 ? 0.5 * shaggy : q.part == "arm" && q.s < 0.6 ? 0.5 * shaggy : 0; }, all);
}
void parts(Kit& k) {
  const Notes& N = noted<Notes>(k.traits);
  const Kit::Local& h = N.h;
  const double hs = N.hs, pz = N.tip;
  const Skin head = k.on("Head");
  const double e = k.b("ears"), ft = k.b("feet"), g = 0.6 + 0.4 * (0.7 * k.b("bulk") + 0.3), ga = 0.6 + 0.4 * k.b("arms");
  eyes(k, {.at = k.j("LeftEye"), .r = 0.0172 * k.b("eyes") * hs, .dir = {1, 0.08, 0.55}, .iris = 0.96, .pupil = 0.55, .lid = 17, .slant = -6, .rim = 0.24, .glint = 0.3, .lash = 0.11});
  k.ear({.line = earLine(k.traits, h), .face = {0.5, 0, 1}, .wide = [&](double v) { return hs * (0.45 + 0.55 * min(1.3, e)) * (0.0125 + 0.0225 * pow(sin(PI * pow(clamp(v, 0, 1), 0.78)), 0.8)) * (v > 0.84 ? sqrt(max(0.004, 1 - pow((v - 0.84) / 0.16, 2))) : 1); }, .cup = 0.85, .thick = 0.007 * hs, .bones = List<Str>{"Ear", "Ear2"}, .rows = 15});
  // the nose: a square black cushion with a notch below
  k.bead("nose", h(0, 0.0042, pz + 0.0012), {0.0185 * hs, 0.0155 * hs, 0.0118 * hs}, head, {.rows = 12, .cols = 20, .warp = [&](Vec3& p) { p.x = sign(p.x) * pow(abs(p.x), 0.8) * (0.86 + 0.16 * p.y); p.y = sign(p.y) * pow(abs(p.y), 0.85); if (p.z > 0) p.z -= 0.75 * exp(-pow((abs(p.x) - 0.58) / 0.2, 2) - pow((p.y - 0.05) / 0.3, 2)); }});
  k.cord("tongue", {h(0, -0.022, 0.095), h(0, -0.022, pz - 0.03), h(0, -0.0235, pz - 0.012)}, Girth(0.0025 * hs, 0.0085 * hs), k.on("Jaw"));
  for (int s : {1, -1}) k.bead("tooth", h(0.0042 * s, -0.0215, pz - 0.01), {0.0038 * hs, 0.0055 * hs, 0.0028 * hs}, head, {.rows = 5, .cols = 8});
  whiskers(k, h, hs, {0.028, -0.004, pz - 0.012}, {{0.005, 0.2, 0.05}, {-0.001, -0.05, 0.055}, {-0.006, -0.3, 0.045}});
  coat(k);
  // (the girth of a trunk that stands on end goes round its middle, behind the elbows)
  const V3 loin = k.j("Loin"), body = k.j("Body"), mid{lerp(loin[0], body[0], 0.3), lerp(loin[1], body[1], 0.3), lerp(loin[2], body[2], 0.3)};
  const Opt<Vec3> half = k.flesh.hit(mid, {1, 0, 0}, 1, true);
  k.anchor("girth", {.bone = "Loin", .at = mid, .r = half ? half->x : 0.11});
  // claws: small ones to scratch with, and one like a spike on the great toe
  const V3 wr = k.j("LeftHand"), ba = k.j("LeftPaw");
  const Vec3 d = Vec3(0, ba[1] - wr[1], ba[2] - wr[2]).normalize();
  const V3 bt = k.j("LeftToe");
  k.claws("Paw", filled(5, [&](int i) { const double dx = FINGERS[i][0], b = FINGERS[i][2]; return V3{ba[0] + dx * ga * 1.18, ba[1] + d.y * b * ga - 0.002, ba[2] + d.z * b * ga}; }), 0.017 * ga, 0.0042 * ga, {.drop = 0.35, .ahead = {0, d.y, d.z}});
  k.claws("Toe", {{bt[0] + 0.002, 0.0235, bt[2] + 0.115 * ft}}, 0.046 * ft, 0.0125 * g, {.drop = 0.3});
  k.claws("Toe", {{bt[0] + 0.0335 * g, 0.0175, bt[2] + 0.066 * ft}}, 0.027 * ft, 0.008 * g, {.drop = 0.3});
  k.claws("Toe", {{bt[0] - 0.031 * g, 0.0145, bt[2] + 0.049 * ft}, {bt[0] - 0.023 * g, 0.0145, bt[2] + 0.051 * ft}}, 0.014, 0.0036, {.drop = 0.3});
  if (N.joey) {
    const double s = N.joey->s;
    const Kit::Local l{N.joey->head, s};
    const Skin js = k.on("JoeyHead");
    eyes(k, {.at = l(JEYE[0], JEYE[1], JEYE[2]), .r = 0.0205 * s, .dir = {1, 0.08, 0.6}, .iris = 0.97, .pupil = 0.58, .lid = 10, .slant = -4, .rim = 0.2, .glint = 0.32, .bone = "JoeyEye", .lidBone = "JoeyLid", .lash = 0.1});
    k.ear({.line = filled(4, [&](int i) { return l(JEAR[i][0], JEAR[i][1], JEAR[i][2]); }), .face = {0.55, 0, 1}, .wide = [&](double v) { return s * (0.012 + 0.021 * pow(sin(PI * pow(clamp(v, 0, 1), 0.78)), 0.8)) * (v > 0.84 ? sqrt(max(0.004, 1 - pow((v - 0.84) / 0.16, 2))) : 1); }, .cup = 0.8, .thick = 0.006 * s, .bones = List<Str>{"JoeyEar", "JoeyEar2"}, .rows = 11});
    k.bead("nose", l(0, 0.004, 0.1285), {0.0145 * s, 0.0105 * s, 0.007 * s}, js, {.rows = 8, .cols = 14});
  }
}

// ---- how it goes about --------------------------------------------------------------------------------------------------------------------------------
using A = ClipContext;
constexpr const char *ARMS[] = {"FL", "FR"}, *FEET[] = {"HL", "HR"};
/** A foot, or a side, and a number of its own. */
struct Foot { Str id; double d; };
/** As it stands about, on the whole of its feet. */
void stand(APose& p, const A& a) { carried(p, a); p.leg("H", {.lay = 1}); }
/** The arms, that hang from the chest and go with it, both or one; what is not said is as modelled. */
void hands(APose& p, const ArmWay& o = {}, std::string_view only = "") {
  for (const Str id : ARMS) if (only.empty() || only == id) arm(p, id, o), reach(p, id);
}
/** The tail stands where it stands at rest, whatever the hips do over it: a third leg. `z` leg lengths further ahead. */
void prop(APose& p, double k = 1, double z = 0) { const double y = p.skel.j("Tail5")[1], tz = p.skel.j("Tail5")[2]; tailTo(p, y, tz + z * legOf(p.skel), 4, k); }
/** A hand put on the ground, `k` of the way from where it is, `lift` over it: at a place ahead, in the animal's own units. */
void paw(APose& p, std::string_view id, double z, double k = 1, double lift = 0, double out = 0) {
  const Skel& s = p.skel;
  LegPose& g = p.legs[id];
  const double x = s.j("LeftPaw")[0], was = g.up, L = legOf(s);
  put(p, id, Vec3((x + out * L) * (id == "FL" ? 1 : -1), 0.017 + lift * L, z), k);
  g.up += 0.5 * k * (1 - k) * max(0, was - g.up);
  reach(p, id, 0.3);
  g.flat = max(g.flat, ramp(k, 0.5, 1)) * (1 - ramp(lift, 0.05, 0.2));
  g.tip = -28 * g.flat;
  g.curl = 50 * ramp(lift, 0.04, 0.2) + g.curl * (1 - k);
}
double armLong(const APose& p) {
  const Vec3 &a = p.skel.where("LeftUpperArm"), &b = p.skel.where("LeftForearm"), &c = p.skel.where("LeftHand"), &d = p.skel.where("LeftPaw");
  return a.distanceTo(b) + b.distanceTo(c) + c.distanceTo(d);
}
/** Down on all fours as it grazes, `k` of the way: the shoulders between the arms, the hips the highest of it, the tail behind. `high` is how long the arms are held, 0 to 1. */
void crouch(APose& p, double k, double high = 0.86) {
  p.y += 0.1 * k;
  p.z -= 0.1 * k;
  stoop(p, armLong(p) * high + 0.017, k);
  hands(p, {.up = 0.12 * k, .ahead = 0.1 * k});
  for (const auto& [id, d] : {Foot{"FL", 0.035}, Foot{"FR", -0.01}}) paw(p, id, bone(p, "LeftUpperArm").p.z + d, k);
  prop(p);
}
/** The joey in the pouch: `out` over 0 leans out over the edge and under 0 dives; its head turned; its eyes shut. */
struct Peek { double out = 0, left = 0, up = 0, tilt = 0, ear = 0, shut = 0; };
void young(APose& p, const Peek& o) {
  if (!p.skel.has("Joey")) return;
  const double dive = max(0.0, -o.out);
  p.turn("Joey", o.out > 0 ? 16 * o.out : -52 * dive);
  p.turn("JoeyHead", -o.up - 10 * max(0.0, o.out) + 62 * dive, o.left * (1 - dive), -o.tilt);
  // (it is small in there)
  if (dive) { const double s = 1 - 0.62 * min(1.0, dive); p.scales.set("JoeyHead", {s, s, s}); }
  for (int g : {1, -1}) {
    const Str side = g > 0 ? "Left" : "Right";
    p.turn(side + "JoeyEar", -34 * dive - o.ear * (g > 0 ? 1 : 0.3), 0, -20 * dive * g);
    if (o.shut) p.turns.set(side + "JoeyLid", Quat().setFromAxisAngle(Vec3(0.6, 0, -g).normalize(), 98 * D * o.shut));
  }
}
/** Whoever sits in the pouch looks at the world, whatever the mother does; when she makes haste it keeps its head down. */
double joeyIn(std::string_view clip) {
  constexpr std::pair<std::string_view, double> OUT[] = {{"Run", -0.35}, {"Canter", -0.1}, {"Jump", -0.5}, {"Attack", -0.8}, {"Threaten", -0.4}, {"Hurt", -1}, {"Die", -1}, {"Dead", -1}, {"Scared", -1}, {"Sleep", -1}, {"FallAsleep", -1}, {"Box", -0.7}, {"KickOnTail", -1}, {"Swim", 0.2}, {"Lounge", 0.2}, {"LoungeDown", 0.1}, {"Lie", -1}, {"LieDown", -1}, {"GetUp", -1}};
  for (const auto& [name, out] : OUT) if (name == clip) return out;
  return 0;
}
AnimalClip alive(const Str& name, const AnimalClip& c) {
  if (name == "JoeyPeek") return c;
  const bool timed = !c.length.isGait();
  const double len = timed ? c.length.seconds : 1, n = max(1.0, round(len / 2.6)), out = joeyIn(name), calm = timed && c.loop ? 1 : 0.2, shut = name == "Sleep" || name == "Dead" ? 1 : 0;
  return c.with({.fn = [was = c.fn, dry = name != "Swim", timed, len, n, out, calm, shut](APose& p, double t, double u, const A& a) {
    was(p, t, u, a);
    if (dry) { const double y = p.skel.j("Tail6")[1] / tailR(5 / 7.0, 1); overGround(p, [&](int i) { return 0.94 * y * tailR(i / 7.0, 1); }); }
    const double at = (t / len) * n;
    young(p, {.out = out, .left = 16 * calm * sin(TAU * at) + 9 * calm * sin(TAU * at * 2 + 1), .up = 5 * calm * sin(TAU * at + 2) + (timed ? 0 : 5 * sin(TAU * t)), .tilt = 7 * calm * sin(TAU * at + 0.6), .ear = 14 * calm * max(0.0, sin(TAU * at * 2)), .shut = shut});
  }});
}
/**
 * The hop: down on both feet at once at `u` nought, the legs give and throw it up again, and in the air the feet swing
 * ahead under it. The tail goes down as the legs push and up as they come forward, or the trunk would nod with every one.
 */
struct Hops { double down = 0, low = 0, high = 0, mid = 0, lift = 0, tuck = 0, trail = 0, nod = 0, tail = 0, swing = 0; };
void hopOn(APose& p, double u, const Gait& g, const Hops& o) {
  const double y = hopping(u, o.down, g.time), mid = o.down * 0.5;
  tilt(p, -o.low + o.nod * cos(TAU * (u - o.down - 0.05)));
  // (no higher than the legs are long at the two ends of the step)
  const Skel& s0 = p.skel;
  const double L = legOf(s0), hy = s0.j("LeftThigh")[1], far = s0.where("LeftShin").distanceTo(s0.where("LeftThigh")) + s0.where("LeftFoot").distanceTo(s0.where("LeftShin")) + s0.where("LeftToe").distanceTo(s0.where("LeftFoot"));
  p.y += min(o.high, (sqrt(max(0.01, pow(0.965 * far, 2) - pow((g.stride * o.down * L) / 2 + 0.03, 2))) + s0.j("LeftToe")[1] - hy) / L) + y;
  for (const Str id : FEET) sole(p, id, step(u, id == "HL" ? 0 : 0.012, o.down), {.half = (g.stride * o.down) / 2, .mid = o.mid, .lift = o.lift, .over = max(0, y), .roll = 0.34, .tuck = o.tuck, .curl = 34, .trail = o.trail, .toes = 0.16});
  within(p, "H");
  p.spine({.arch = 5 + 7 * cos(TAU * (u - mid))});
  // (highest as the feet are furthest ahead, lowest as they leave)
  p.tail({.up = o.tail + o.swing * cos(TAU * (u - 0.98)), .curl = -34 + 16 * cos(TAU * (u - 1.12))});
  p.level(0.86);
  // the arms are held to the breast and shaken by it a little
  const double s = cos(TAU * (u - mid - 0.08));
  hands(p, {.out = -0.03, .up = 0.24 - 0.09 * s, .ahead = 0.02 + 0.05 * s, .curl = 34});
}
/**
 * The slow walk, on five: down on the hands and the tail, which carries the hips as well as any leg while both hind feet
 * swing ahead of the hands together; and on the hind feet again while the hands and the tail are moved up.
 */
struct Gang { double high = 0.83; int way = 1; };
void five(APose& p, double u, const Gait& g, double much = 1, const Gang& o = {}) {
  const Skel& s = p.skel;
  const double L = legOf(s), st = g.stride * much, hind = 0.56, fore = 0.54, v = o.way > 0 ? u : 1 - u;
  const double up = pulse(v, 0.78, 0.34);
  p.y += 0.16 + 0.16 * up * min(1, much + 0.2);
  p.z += 0.1 * much * wave(v - 0.55);
  stoop(p, armLong(p) * o.high - 0.01 * up);
  p.spine({.arch = 7 - 9 * wave(v - 0.55)});
  for (const Str id : FEET) { const Step q = step(v, id == "HL" ? 0 : 0.02, hind); sole(p, id, q, {.half = (st * hind) / 2, .mid = 0.16, .lift = 0.2 * min(1, much + 0.2), .out = 0.1, .roll = 0.62, .curl = 20, .trail = 0.05, .toes = 0.1}); }
  const double sh = bone(p, "LeftUpperArm").p.z;
  for (const auto& [id, b] : {Foot{"FL", 0.5}, Foot{"FR", 0.535}}) {
    const Step q = step(v, b, fore);
    const double z = sh + 0.02 + (q.way * st * fore * L) / 2;
    p.legs[id].flat = 1;
    paw(p, id, z, 1, q.air >= 0 ? 0.26 * sin(PI * q.air) : 0, -0.09);
  }
  // the tail takes its step with the hands
  constexpr int n = 5;
  const Step q = step(v, 0.53, 0.5);
  const Vec3 &rest = s.where("Tail6"), t1 = bone(p, "Tail1").p;
  double whole = 0;
  for (int i = 0; i < n; i++) whole += s.where(s.roles.tail[i]).distanceTo(s.where(s.roles.tail[i + 1]));
  const double mid = t1.z - sqrt(max(0.01, pow(0.93 * whole, 2) - pow(t1.y, 2))) + (st * 0.5 * L) / 2;
  tailTo(p, rest.y + (q.air >= 0 ? 0.1 * L * sin(PI * q.air) : 0), mid + (q.way * st * 0.5 * L) / 2, n);
}
/** The trunk raised about the hips and the legs stretched under it, `k` of the way: how it looks over the grass. */
void tall(APose& p, double k, double deg = 20, double high = 0.42) {
  tilt(p, deg * k);
  p.y += high * k;
  p.z += 0.12 * k;
  p.neck({.up = -0.3 * deg * k}).head({.up = -0.5 * deg * k});
}
/** Sitting on its rump like somebody on a beach, `k` of the way: the legs out ahead, the belly between them. */
void sat(APose& p, double k) {
  const double y = p.skel.j("Tail1")[1], z = p.skel.j("Tail1")[2];
  tilt(p, 14 * k);
  p.hips(12 * k);
  p.spine({.arch = 16 * k});
  p.neck({.up = -8 * k}).head({.up = -9 * k});
  settle(p, ramp(k, 0, 1), {{"Hips", {0, y - 0.055, z + 0.035}}, {"Hips", {0, y - 0.07, z - 0.05}}}, 0.02);
  p.z -= 0.28 * k;
  p.leg("H", {.out = 0.26 * k, .ahead = 0.52 * k, .lay = 1, .splay = 16 * k, .toe = 14 * k});
  prop(p);
}
/** Lying on its belly like a hare in its form, `k` of the way: the hind legs folded beside it, the arms out ahead. */
void loaf(APose& p, double k) {
  const Skel& s = p.skel;
  const double L = legOf(s), thigh = s.where("LeftThigh").distanceTo(s.where("LeftShin")), shin = s.where("LeftShin").distanceTo(s.where("LeftFoot")), over = lerp(0.98, 1.16, clamp((s.j("LeftThigh")[0] / 0.088 - 0.9) * 3, 0, 1));
  tilt(p, -30 * k);
  // (the hips as high as the thighs under them are thick, the heels behind them: the shin is longer than the thigh)
  p.y += ((0.94 * thigh * over - bone(p, "LeftThigh").p.y) / L) * k;
  p.z -= 0.1 * k;
  stoop(p, armLong(p) * 0.66, k);
  p.leg("H", {.out = 0.2 * k, .ahead = ((bone(p, "LeftThigh").p.z - 1.16 * (shin - thigh) - s.j("LeftFoot")[2]) / L) * k, .lay = 1, .splay = 16 * k, .toe = 5 * k});
  hands(p, {.ahead = 0.12 * k});
  const double at = bone(p, "LeftUpperArm").p.z;
  for (const auto& [id, d] : {Foot{"FL", 0.68}, Foot{"FR", 0.58}}) paw(p, id, at + d * armLong(p), k, 0, -0.06);
  prop(p);
}
/** Over on its side (its right), `k` of the way: the whole of it lies as flat as its shadow, the legs loose; with its chest up or not. */
struct Lying { bool chest = false; double legs = 1, u = 0; };
void side(APose& p, double k, const Lying& o = {}) {
  const Skel& s = p.skel;
  const V3 hips = s.j("Hips"), thigh = s.j("LeftThigh"), arm = s.j("LeftUpperArm"), tail = s.j("Tail2");
  const double tx = thigh[0], ty = thigh[1], tz = thigh[2], f = ramp(k, 0.1, 0.85), w = tx + 0.08;
  p.roll += 84 * k;
  List<Low> low{{"Hips", {-w, ty - 0.03, tz + 0.05}}, {"Hips", {-0.1, hips[1], hips[2]}}};
  if (!o.chest) low.push_back({"Chest", {-arm[0] - 0.045, s.j("Chest")[1], arm[2] - 0.03}});
  low.push_back({"Tail2", {-0.07, tail[1], tail[2]}});
  settle(p, ramp(k, 0, 0.8), low, o.chest ? 0.02 : -0.02);
  const double b = 0.01 * wave(o.u);
  for (const auto& [id, at] : {Low{"HL", {tx, ty - 0.33 + 0.05 * o.legs, tz + 0.24 + b}}, Low{"HR", {-tx, ty - 0.36, tz + 0.12}}}) {
    put(p, id, point(p, "Hips", at), f);
    p.leg(id, {.up = max(p.legs[id].up, 0.05 * f + 0.8 * f * (1 - f)), .flat = 1 - f, .curl = 24 * f, .lay = 1 - ramp(f, 0.45, 1)});
    if (f > 0) roomFor(p, id, 0.4);
  }
}
/** Down to the grass on its hands, `k` of the way, the muzzle `over` leg lengths over the ground. */
void feed(APose& p, const A& a, double k, double over = 0.06) {
  stand(p, a);
  crouch(p, k);
  p.muzzle = {.k = k, .y = over + 0.03, .pitch = -orElse(a.manner.graze, 60)};
}
/** Round on the spot in small hops, to its left (`way` 1), the tail swung after it. */
void roundabout(APose& p, double u, const A& a, double way) {
  stand(p, a);
  constexpr double down = 0.55, AROUND = 26;
  const Skel& s = p.skel;
  const Vec3& o = s.at[0];
  const Step q = step(u, 0, down);
  const double L = legOf(s), y = max(0.0, 0.2 * sin((PI * (u - down)) / (1 - down))) * (u > down ? 1 : 0) - 0.05 * pulse(u, 0.12, 0.2), turn = (q.way * AROUND * way) / 2;
  p.y += y + 0.06;
  tilt(p, -8);
  for (const LegDef& l : s.legs) if (l.kind == "hind") {
    const Vec3& r = s.where(l.toe);
    const double x = r.x - o.x, z = r.z - o.z, c = cos(turn * D), n = sin(turn * D);
    LegPose& g = p.legs[l.id];
    g.out += ((x * c + z * n - x) * l.side) / L;
    g.ahead += (z * c - x * n - z) / L;
    g.toe += turn * l.side;
    g.up += y + 0.12 * sin(PI * max(0, q.air));
    g.lay = q.on >= 0 ? 1 - ramp(q.on, 0.75, 1) : ramp(q.air, 0.6, 1);
  }
  p.spine({.left = way * (9 + 7 * wave(u - 0.55))});
  p.neck({.left = 16 * way}).head({.left = 14 * way});
  hands(p, {.up = 0.12 + 0.4 * max(0, y), .curl = 20});
  prop(p, 1);
  p.tail({.sweep = -way * (18 + 10 * wave(u - 0.4))});
  ears(p, {.back = 10 + 8 * wave(u)});
}
/** Asleep with its head let down on its arms. */
void nod(APose& p, double k) {
  p.neck({.up = -30 * k, .left = 8 * k}).head({.up = 4 * k, .tilt = 9 * k});
  ears(p, {.back = 24 * k, .out = 10 * k});
}
void limp(APose& p, double k) {
  p.spine({.left = -5 * k});
  p.neck({.up = 6 * k, .tilt = -8 * k}).head({.up = 4 * k, .tilt = -6 * k});
  hands(p, {.up = 0.12 * k, .ahead = 0.2 * k}, "FL");
  hands(p, {.ahead = 0.05 * k}, "FR");
  p.tail({.left = -4 * k});
  ears(p, {.back = 16 * k});
}
/** On its side with the chest up on one elbow, `k` of the way, as nobody lies who has to be anywhere. */
void lounge(APose& p, double k, double u) {
  for (const Str b : {"Body", "Ribs", "Chest"}) p.turn(b, 0, b == "Body" ? 0 : 16 * k, b == "Body" ? 0 : -13 * k);
  side(p, k, {.chest = true, .legs = 0.6, .u = u});
  p.neck({.up = -6 * k, .tilt = 30 * k}).head({.up = -22 * k, .left = 8 * k * wave(u + 0.1), .tilt = 26 * k + 4 * k * wave(u)});
  hands(p, {.out = 0.06 * k, .up = 0.1 * k, .ahead = 0.05 * k, .curl = 20 * k}, "FL");
  hands(p, {.ahead = 0.1 * k}, "FR");
  const Vec3 s = bone(p, "RightUpperArm").p;
  put(p, "FR", Vec3(s.x - 0.06, 0.02, s.z + 0.16), ramp(k, 0.4, 1));
  reach(p, "FR");
  p.legs["FR"].flat = ramp(k, 0.6, 1);
  p.tail({.left = -6 * k, .sweep = 14 * k * wave(u)});
}

OwnClips clips() {
  OwnClips all;
  for (const auto& [name, c] : QUADRUPED()) all.emplace_back(name, c);
  all.take({
    {"Idle", clip("Stand about", "stand", 6, true, [](APose& p, double t, double u, const A& a) {
      stand(p, a);
      const double s = wave(u);
      p.x += 0.035 * s;
      p.roll -= 1.4 * s;
      p.up += 1.2 * wave(u * 2);
      p.breathe(u * 3, 1.1);
      p.neck({.up = 3 * wave(u + 0.2), .left = 8 * wave(u + 0.05)}).head({.left = 9 * wave(u + 0.02), .tilt = 4 * wave(u * 2)});
      ear(p, 'L', {.back = 5 * wave(u), .turn = 44 * hold(t, 1.2, 1.35, 2.2, 2.5)});
      ear(p, 'R', {.back = 6 + 14 * hold(t, 3.3, 3.5, 4.2, 4.5), .turn = 34 * hold(t, 3.3, 3.45, 4.2, 4.4)});
      hands(p, {.up = 0.015 * wave(u * 3 + 0.1), .ahead = 0.02 * wave(u * 3)});
      // (one hand goes over the other now and then)
      const double k = hold(t, 4, 4.4, 5, 5.5);
      if (k) hands(p, {.out = -0.16 * k, .up = 0.12 * k + 0.05 * k * wave(t * 3), .ahead = 0.06 * k, .curl = 30 * k}, "FR");
      prop(p);
      p.blink(blinks(t, 0.9, 3.1, 3.35, 5.2));
    })},
    {"LookAround", clip("Look about", "stand", 7, true, [](APose& p, double t, double u, const A& a) {
      stand(p, a);
      const double l = keys(t, {{0, 0}, {0.7, 0}, {1.2, 48}, {2.7, 44}, {3.4, -36}, {4.9, -50}, {5.8, 0}, {7, 0}}), k = hold(t, 0.4, 1.1, 5.2, 6.4);
      tall(p, 0.45 * k);
      p.spine({.left = l * 0.24});
      p.neck({.up = 4 * k, .left = l * 0.5}).head({.left = l * 0.42, .tilt = l * 0.12});
      p.breathe(u * 3);
      ear(p, 'L', {.back = -8 * k, .turn = 52 * hold(t, 3.1, 3.25, 4.5, 4.9)});
      ear(p, 'R', {.back = -6 * k, .turn = 52 * hold(t, 0.9, 1.05, 2.5, 2.9)});
      hands(p, {.up = 0.05 * k, .ahead = 0.02 * wave(u * 3)});
      prop(p);
      p.look(l * 0.2 * hold(t, 0.8, 1.0, 1.4, 1.9));
      p.blink(blinks(t, 1.05, 3.15, 5.5));
    })},
    {"Alert", clip("Stand tall and listen", "stand", 4, true, [](APose& p, double t, double u, const A& a) {
      stand(p, a);
      tall(p, 1, 22, 0.5 + 0.012 * wave(u * 2));
      p.neck({.up = 8, .left = 4 * wave(u)}).head({.up = -4, .left = 6 * wave(u + 0.03)});
      ear(p, 'L', {.back = -12, .turn = -10});
      ear(p, 'R', {.back = -10, .turn = -10 + 62 * hold(t, 1.6, 1.72, 2.5, 2.65)});
      p.breathe(u * 4, 0.8);
      hands(p, {.out = -0.05, .up = 0.12, .ahead = -0.02, .curl = 24});
      p.leg("H", {.lay = 0.55});
      prop(p, 1, 0.1);
      p.blink(blinks(t, 2.95));
    })},

    {"Walk", clip("Walk on five legs", "move", "walk", true, [](APose& p, double, double u, const A& a) {
      stand(p, a);
      five(p, u, a.gaits["walk"]);
      p.neck({.up = 18 + 4 * wave(u)}).level(0.72);
      ears(p, {.back = 6 + 7 * wave(u - 0.1)});
    })},
    {"WalkBack", clip("Back away", "move", "walk", true, [](APose& p, double, double u, const A& a) {
      stand(p, a);
      five(p, u, a.gaits["walk"], 0.45, {.way = -1});
      p.neck({.up = 22}).level(0.75);
      ears(p, {.back = 16});
    }, {.speed = -0.45})},
    {"TurnLeft", clip("Turn on the spot, left", "move", "walk", true, [](APose& p, double, double u, const A& a) { roundabout(p, u, a, 1); })},
    {"TurnRight", clip("Turn on the spot, right", "move", "walk", true, [](APose& p, double, double u, const A& a) { roundabout(p, u, a, -1); })},
    {"Trot", std::nullopt}, {"LungeReady", std::nullopt}, {"LungeHold", std::nullopt}, {"LungeStrike", std::nullopt}, {"SpringBack", std::nullopt}, {"KnockedDown", std::nullopt}, {"Held", std::nullopt}, {"DieRunning", std::nullopt}, {"RunBadly", std::nullopt},
    {"Canter", clip("Hop along", "move", "canter", true, [](APose& p, double, double u, const A& a) {
      stand(p, a);
      hopOn(p, u, a.gaits["canter"], {.down = 0.4, .low = 20, .high = 0.42, .mid = 0.0, .lift = 0.36, .tuck = 0, .trail = 0.24, .nod = 4, .tail = 20, .swing = 9});
      ears(p, {.back = 12 + 10 * wave(u - 0.1), .bend = 8 * wave(u - 0.2)});
    })},
    {"Run", clip("Hop at full speed", "move", "gallop", true, [](APose& p, double, double u, const A& a) {
      stand(p, a);
      hopOn(p, u, a.gaits["gallop"], {.down = 0.29, .low = 33, .high = 0.42, .mid = 0.0, .lift = 0.5, .tuck = 0, .trail = 0.5, .nod = 5, .tail = 14, .swing = 12});
      ears(p, {.back = 30 + 12 * wave(u - 0.1), .bend = 14 * wave(u - 0.2)});
      p.jaw(4);
    })},
    {"Sneak", clip("Creep", "move", "stalk", true, [](APose& p, double, double u, const A& a) {
      stand(p, a);
      p.y -= 0.16;
      five(p, u, a.gaits["stalk"], 1, {.high = 0.68});
      p.neck({.up = 4 + 3 * wave(u * 2)}).level(0.9);
      ear(p, 'L', {.back = 16 + 10 * wave(u), .turn = 26});
      ear(p, 'R', {.back = 20 - 10 * wave(u), .turn = 26});
    })},
    {"Swim", QUADRUPED()["Swim"].with({.fn = [](APose& p, double, double u, const A& a) {
      p.draft = waterline(p.skel, a.L, 0.7);
      stand(p, a);
      p.through = true;
      tilt(p, -30 + 2 * wave(u * 2));
      p.y += 0.24 + 0.02 * wave(u * 2);
      p.neck({.up = 16}).level(0.92);
      // (in the water its hind legs go one after the other, as they never do on land)
      for (const auto& [id, d] : {Foot{"HL", 0}, Foot{"HR", 0.5}}) p.leg(id, {.up = 0.42 + 0.18 * wave(u + d + 0.25), .ahead = 0.05 + 0.5 * wave(u + d), .flat = 0, .curl = 20 + 26 * wave(u + d + 0.1), .lay = 0});
      for (const auto& [id, d] : {Foot{"FL", 0.5}, Foot{"FR", 0}}) hands(p, {.up = 0.1 + 0.2 * wave(u + d + 0.25), .ahead = 0.24 + 0.24 * wave(u + d), .curl = 20}, id);
      p.tail({.up = 22, .curl = -20, .wave = 9, .at = u});
      ears(p, {.back = 26 + 4 * wave(u)});
    }})},
    {"Jump", clip("Leap", "move", 1.25, false, [](APose& p, double t, double, const A& a) {
      stand(p, a);
      const double T = airOf(a, 0.46, 1.25);
      const Leap o{.low = 0.24, .off = 0.4, .on = 0.4 + T, .sunk = 0.53 + T, .rest = 0.85 + T, .crouch = 0.28, .sink = 0.26, .tall = 0.36, .land = 0.26};
      const LeapAt q = leap(t, a, o);
      const auto at = [&](double v) { return o.off + v * T; };
      const double v = clamp((t - o.off) / T, 0, 1), h = q.up ? max(0.0, q.y - 0.3 * (1 - v)) : 0, tiptoe = hold(t, o.off - 0.1, o.off, o.off, o.off + 0.2 * T), g = hold(t, 0, 0.24, at(0.9), o.rest);
      p.y += q.y;
      tilt(p, keys(t, {{0, 0}, {0.24, -26}, {at(0.05), -6}, {at(0.45), -24}, {at(0.95), -20}, {at(1) + 0.16, -30}, {o.rest, 0}}));
      p.spine({.arch = keys(t, {{0, 0}, {0.24, 16}, {at(0.05), -12}, {at(0.5), 14}, {at(1) + 0.14, 18}, {o.rest, 0}})});
      const double air = hold(t, o.off - 0.02, o.off + 0.16 * T, o.on - 0.2 * T, o.on), back = hold(t, o.off - 0.12, o.off + 0.08 * T, o.off + 0.2 * T, o.on - 0.35 * T), out = hold(v, 0.45, 0.85, 1, 1.6) * (1 - ramp(t, o.on, o.on + 0.25));
      p.leg("H", {.up = 0.17 * tiptoe + h * hold(v, 0, 0.08, 0.92, 1) + 0.46 * hold(v, 0.12, 0.5, 0.62, 0.98), .ahead = -0.5 * back + 0.34 * out, .flat = 1 - air, .tip = 34 * tiptoe, .curl = 34 * air, .lay = 1 - hold(t, o.off - 0.13, o.off - 0.01, o.on - 0.14 * T, o.on)});
      p.level(0.8);
      p.tail({.up = keys(t, {{0, 0}, {0.24, 26}, {at(0.05), 4}, {at(0.7), 30}, {at(1.05), 20}, {o.rest, 0}}), .curl = -24 * g});
      hands(p, {.up = 0.2 * g, .ahead = 0.05 * g + 0.16 * back, .curl = 30 * g});
      ears(p, {.back = 40 * hold(t, at(-0.15), at(0.2), at(0.6), at(1.4))});
    }, {.marks = {{"leap", 0.4}, {"land", 0.86}}})},

    {"SitDown", clip("Sit down", "rest", 1.2, false, [](APose& p, double t, double, const A& a) { stand(p, a); const double k = keys(t, {{0, 0}, {0.8, 1.03}, {1.2, 1}}); sat(p, k); hands(p, {.up = 0.1 * hold(t, 0.1, 0.5, 0.6, 1.1), .ahead = 0.1 * k}); }, {.into = "Sit"})},
    {"Sit", clip("Sit on its rump", "rest", 6, true, [](APose& p, double t, double u, const A& a) {
      stand(p, a);
      sat(p, 1);
      p.breathe(u * 3, 1.4);
      p.neck({.left = 10 * wave(u)}).head({.left = 10 * wave(u + 0.02), .tilt = 7 * wave(u + 0.3)});
      ear(p, 'L', {.back = 6, .turn = 50 * hold(t, 2, 2.15, 3, 3.2)});
      ear(p, 'R', {.back = 22 + 4 * wave(u), .turn = 30 * hold(t, 4.3, 4.4, 4.9, 5.1)});
      hands(p, {.up = 0.02 * wave(u * 3), .ahead = 0.1});
      p.leg("HL", {.toe = 14 + 6 * wave(u * 2)});
      p.blink(blinks(t, 0.8, 3.9));
    })},
    {"StandUp", clip("Stand up from sitting", "rest", 1.1, false, [](APose& p, double t, double, const A& a) { stand(p, a); const double k = keys(t, {{0, 1}, {0.2, 1.02}, {0.85, -0.03}, {1.1, 0}}); tilt(p, -16 * hold(t, 0.05, 0.4, 0.5, 1)); sat(p, k); hands(p, {.ahead = 0.1 * k + 0.14 * hold(t, 0.1, 0.4, 0.5, 0.9)}); }, {.into = "Idle"})},
    {"LieDown", clip("Lie down", "rest", 1.7, false, [](APose& p, double t, double, const A& a) { stand(p, a); loaf(p, keys(t, {{0, 0}, {1.4, 1.02}, {1.7, 1}})); p.neck({.up = 16 * ramp(t, 0.3, 1.3)}).level(0.75); }, {.into = "Lie"})},
    {"Lie", clip("Lie on its belly", "rest", 6, true, [](APose& p, double t, double u, const A& a) {
      stand(p, a);
      loaf(p, 1);
      p.breathe(u * 3, 1.2);
      p.neck({.up = 16 + 3 * wave(u + 0.3), .left = 10 * wave(u)}).level(0.75);
      p.head({.left = 7 * wave(u), .tilt = 5 * wave(u + 0.2)});
      ear(p, 'L', {.back = 14, .turn = 46 * hold(t, 2.2, 2.35, 3.2, 3.5)});
      ear(p, 'R', {.back = 20 + 5 * wave(u)});
      p.blink(max(0.25, blinks(t, 1.4, 4.4)));
    })},
    {"FallAsleep", clip("Fall asleep", "rest", 2.6, false, [](APose& p, double t, double, const A& a) { stand(p, a); loaf(p, 1); p.neck({.up = 16}).level(0.75); nod(p, keys(t, {{0, 0}, {0.7, 0.4}, {1.1, 0.2}, {2.2, 1}})); p.blink(keys(t, {{0, 0.25}, {0.6, 0.8}, {1, 0.3}, {1.8, 1}})); }, {.into = "Sleep"})},
    {"Sleep", clip("Sleep", "rest", 5, true, [](APose& p, double t, double u, const A& a) { stand(p, a); loaf(p, 1); p.neck({.up = 16}).level(0.75); nod(p, 1); p.breathe(u * 2, 1.9); p.blink(1); ear(p, 'R', {.turn = 34 * hold(t, 3, 3.05, 3.1, 3.3)}); })},
    {"GetUp", clip("Get up", "rest", 1.4, false, [](APose& p, double t, double, const A& a) { stand(p, a); const double k = 1 - ramp(t, 0.1, 1.2); loaf(p, k); p.neck({.up = 16 * k}).level(0.75 * k); }, {.into = "Idle"})},

    {"EatStart", clip("Bend down to graze", "eat", 1, false, [](APose& p, double t, double, const A& a) { feed(p, a, ramp(t, 0, 1)); }, {.into = "Eat"})},
    {"Eat", clip("Graze", "eat", 4, true, [](APose& p, double t, double u, const A& a) {
      const double up = hold(t, 2.4, 2.75, 3.3, 3.8);
      feed(p, a, 1, 0.06 + 0.5 * up);
      p.jaw(6 + 6 * wave(t * 2.5));
      p.head({.up = 3 * wave(t * 2.5 + 0.2) + 16 * up, .left = 8 * wave(u), .tilt = 4 * wave(u * 2)});
      p.neck({.left = 8 * wave(u)});
      ear(p, 'L', {.back = 10, .turn = 40 * hold(t, 1, 1.15, 1.8, 2)});
      ear(p, 'R', {.back = 14 - 16 * up, .turn = 40 * hold(t, 2.8, 2.95, 3.3, 3.5)});
      p.blink(blinks(t, 0.6, 2.5));
    })},
    {"EatEnd", clip("Up again", "eat", 1, false, [](APose& p, double t, double, const A& a) { feed(p, a, 1 - ramp(t, 0, 1)); p.jaw(7 * max(0, wave(t * 3)) * (1 - ramp(t, 0.6, 1))); }, {.into = "Idle"})},
    {"Drink", clip("Drink", "eat", 3, true, [](APose& p, double t, double u, const A& a) {
      feed(p, a, 1, 0.045);
      p.jaw(7 + 5 * wave(t * 3));
      p.head({.up = 1.5 * wave(t * 3)});
      ear(p, 'L', {.back = 16 + 3 * wave(u)});
      ear(p, 'R', {.back = 12, .turn = 46 * hold(t, 1.6, 1.75, 2.3, 2.5)});
      p.blink(blinks(t, 1.3));
    })},
    {"Sniff", clip("Sniff the ground", "eat", 3, true, [](APose& p, double t, double u, const A& a) {
      feed(p, a, 1, 0.2 + 0.06 * wave(u * 2));
      p.neck({.left = 16 * wave(u)}).head({.up = 5 + 2.4 * wave(t * 4), .left = 9 * wave(u + 0.06)});
      p.breathe(t * 2, 0.4);
      ears(p, {.back = 0});
      p.blink(blinks(t, 1.8));
    })},

    {"Call", clip("Chuck and cough", "voice", 1.6, false, [](APose& p, double t, double, const A& a) {
      stand(p, a);
      // two chucks with the tongue, then a cough that comes up from the belly
      const double c = hold(t, 0.12, 0.18, 0.2, 0.3) + hold(t, 0.38, 0.44, 0.46, 0.56), k = hold(t, 0.62, 0.76, 0.8, 1.35), b = hold(t, 0.74, 0.8, 0.84, 1.0) + 0.6 * hold(t, 0.96, 1.02, 1.06, 1.24);
      tall(p, 0.25 * hold(t, 0, 0.3, 1.1, 1.5));
      p.spine({.arch = 6 * c + 15 * b - 6 * k});
      p.neck({.up = -5 * c + 8 * k - 14 * b}).head({.up = 5 * c + 9 * k + 6 * b});
      p.jaw(7 * c + 7 * k + 20 * b);
      ears(p, {.back = 10 * c + 26 * b});
      hands(p, {.up = 0.05 * c + 0.12 * b, .ahead = 0.03 * b});
      prop(p);
      p.blink(0.5 * b);
    }, {.marks = {{"chuck", 0.18}, {"call", 0.8}}})},
    {"Yawn", clip("Yawn", "voice", 2.6, false, [](APose& p, double t, double, const A& a) {
      stand(p, a);
      const double k = hold(t, 0.3, 1.1, 1.6, 2.2);
      tilt(p, 8 * k);
      p.spine({.arch = -8 * k});
      p.neck({.up = 8 * k}).head({.up = 20 * k, .tilt = 7 * k});
      p.jaw(38 * hold(t, 0.4, 1.1, 1.6, 1.95));
      ears(p, {.back = 30 * k});
      hands(p, {.out = 0.12 * k, .up = 0.1 * k, .ahead = -0.05 * k});
      prop(p);
      p.blink(hold(t, 0.6, 1, 1.7, 2.3));
      p.breathe(0.25 * k, 2);
    })},

    {"Happy", clip("Bounce", "feel", 1.3, true, [](APose& p, double t, double u, const A& a) {
      stand(p, a);
      // twice up on its springs, to one side and the other
      const double half = 0.65, q = mod(t, half), s = t < half ? 1 : -1, T = airOf(a, 0.26, 1.3);
      const Leap o{.low = 0.1, .off = 0.2, .on = 0.2 + T, .sunk = 0.3 + T, .rest = half, .crouch = 0.12, .sink = 0.14, .tall = 0.34, .land = 0.22};
      const LeapAt j = leap(q, a, o);
      const double v = clamp((q - o.off) / T, 0, 1), h = max(0, j.y - 0.24) * j.up;
      p.y += j.y;
      p.left += 10 * wave(u);
      p.up += 5 * wave(u * 2 + 0.1);
      p.leg("H", {.up = h + 0.12 * hold(v, 0.1, 0.4, 0.6, 0.95) + 0.12 * hold(q, 0.12, 0.2, 0.22, 0.32), .tip = 24 * hold(q, 0.12, 0.2, 0.22, 0.32), .curl = 24 * j.up * hold(v, 0, 0.3, 0.7, 1), .lay = 1 - hold(q, 0.08, 0.2, o.on - 0.02, o.on + 0.06)});
      p.neck({.up = 4}).head({.up = 5 * wave(u * 2), .left = 6 * wave(u), .tilt = 13 * wave(u + 0.1)});
      ear(p, 'L', {.back = 12 + 18 * wave(u * 2 - 0.15), .bend = 16 * wave(u * 2 - 0.3)});
      ear(p, 'R', {.back = 12 + 18 * wave(u * 2 - 0.2), .bend = 16 * wave(u * 2 - 0.35)});
      hands(p, {.out = 0.05, .up = 0.2 + 0.12 * wave(u * 2 + 0.3), .ahead = 0.12, .curl = 20});
      p.tail({.up = 12 + 14 * wave(u * 2 + 0.2), .left = 9 * s * hold(q, 0.1, 0.3, 0.4, 0.6)});
      p.jaw(7);
      p.blink(0.3);
    })},
    {"Scared", clip("Crouch and freeze", "feel", 2.4, true, [](APose& p, double t, double u, const A& a) {
      stand(p, a);
      p.y -= 0.34;
      tilt(p, -20);
      p.spine({.arch = 16});
      p.neck({.up = -8}).level(0.8);
      p.head({.up = 1 * wave(u * 26), .left = 9 * wave(u)});
      p.x += 0.008 * wave(u * 26);
      ears(p, {.back = 58, .out = 10});
      hands(p, {.out = -0.12, .up = 0.16, .ahead = -0.02, .curl = 40});
      p.breathe(u * 8);
      prop(p);
      p.blink(blinks(t, 1.3));
    })},
    {"ShakeOff", clip("Shake itself", "feel", 1.5, false, [](APose& p, double t, double, const A& a) {
      stand(p, a);
      const double k = hold(t, 0.05, 0.25, 0.9, 1.3);
      const auto f = [&](double d) { return hold(t, 0.1 + d, 0.28 + d, 0.8 + d, 1.05 + d) * wave(t * 6 - d * 2.2); };
      tilt(p, -14 * k);
      p.head({.tilt = 28 * f(0)}).neck({.up = -8 * k, .tilt = 16 * f(0.05)});
      p.spine({.twist = 12 * f(0.12)});
      p.hips(0, 0, 6 * f(0.22));
      ear(p, 'L', {.back = 16 * k, .out = 28 * k + 36 * f(0.04), .droop = 24 * f(0.1)});
      ear(p, 'R', {.back = 16 * k, .out = 28 * k - 36 * f(0.04), .droop = -24 * f(0.1)});
      hands(p, {.out = 0.12 * k + 0.05 * f(0.1), .up = 0.14 * k, .curl = 30 * k});
      prop(p, 1);
      p.blink(hold(t, 0.05, 0.15, 0.9, 1.05));
    })},
    {"Stretch", clip("Stretch", "feel", 3.1, false, [](APose& p, double t, double, const A& a) {
      stand(p, a);
      // forward on its hands with the hips high, then up with the chest out and the arms behind it
      const double f = hold(t, 0.1, 0.8, 1.1, 1.65), b = hold(t, 1.6, 2.15, 2.45, 3.05);
      p.y += 0.16 * f;
      p.spine({.arch = -18 * f - 22 * b});
      if (f) crouch(p, f, 0.9);
      p.neck({.up = 18 * f});
      p.level(0.5 * f);
      tall(p, b, 24, 0.4);
      if (!f) hands(p, {.out = 0.34 * b, .up = 0.22 * b, .ahead = -0.42 * b});
      p.head({.up = 14 * b});
      prop(p);
      p.jaw(18 * hold(t, 0.5, 0.8, 1, 1.3) + 14 * hold(t, 1.85, 2.15, 2.45, 2.75));
      ears(p, {.back = 24 * f + 20 * b});
      p.blink(max(hold(t, 0.4, 0.8, 1, 1.4), hold(t, 1.75, 2.15, 2.45, 2.85)));
    })},

    {"Threaten", clip("Show how big it is", "fight", 2.6, true, [](APose& p, double t, double u, const A& a) {
      stand(p, a);
      // up on its toes and its tail, the chest out, the arms away from it
      tall(p, 1, 24, 0.72 + 0.03 * wave(u * 2));
      p.spine({.arch = -12, .twist = 7 * wave(u)});
      p.x += 0.06 * wave(u);
      p.leg("H", {.out = 0.06, .tip = 0, .lay = 0});
      p.neck({.up = 2}).head({.up = 6 + 0.8 * wave(u * 26), .left = 8 * wave(u + 0.1)});
      p.jaw(11 + 2.5 * wave(u * 26));
      ears(p, {.back = 40, .out = 8});
      hands(p, {.out = 0.42, .up = 0.3 + 0.05 * wave(u * 2), .ahead = 0.02, .curl = 34 + 18 * wave(u * 4)});
      prop(p, 1, 0.24);
      p.blink(0.2);
      p.breathe(u * 4, 1.4);
    })},
    {"Attack", clip("Rake with both hands", "fight", 1, false, [](APose& p, double t, double, const A& a) {
      stand(p, a);
      const double w = hold(t, 0, 0.24, 0.27, 0.42), s = hold(t, 0.26, 0.4, 0.52, 0.95), hit = keys(t, {{0.24, 0}, {0.4, 1}, {0.54, 1.5}, {0.9, 0}});
      tall(p, w + s, 14, 0.42);
      tilt(p, 10 * w - 16 * s);
      p.z += -0.16 * w + 0.36 * s;
      p.leg("H", {.up = 0.1 * s, .tip = 20 * s, .lay = 1 - max(w, s)});
      p.neck({.up = 8 * w - 6 * s}).head({.up = 10 * w + 8 * s});
      p.jaw(24 * hold(t, 0.2, 0.36, 0.46, 0.6));
      // up over the head, and down across the other's face
      for (const auto& [id, d] : {Foot{"FL", 0}, Foot{"FR", 0.04}}) { const double h = keys(t - d, {{0.0, 0}, {0.24, 1}, {0.38, 0.72}, {0.52, 0.12}, {0.9, 0}}); hands(p, {.out = 0.1 * w - 0.05 * s, .up = 0.92 * h, .ahead = 0.1 * w + 0.62 * min(1, hit) * s, .curl = 30 * s - 30 * w}, id); }
      prop(p, 1, 0.3 * s);
      ears(p, {.back = 48 * max(w, s)});
    }, {.marks = {{"hit", 0.42}}})},
    {"Hurt", clip("Hit", "fight", 0.8, false, [](APose& p, double t, double, const A& a) {
      stand(p, a);
      const double k = keys(t, {{0, 0}, {0.09, 1}, {0.24, 0.7}, {0.62, -0.06}, {0.8, 0}});
      p.x -= 0.14 * k;
      p.z -= 0.14 * k;
      p.y -= 0.1 * k;
      tilt(p, 9 * k);
      p.roll += 6 * k;
      p.spine({.arch = 18 * k, .left = 16 * k});
      p.neck({.up = 6 * k, .left = 14 * k}).head({.up = 10 * k, .tilt = 14 * k});
      p.jaw(20 * hold(t, 0, 0.08, 0.2, 0.4));
      ears(p, {.back = 44 * k});
      hands(p, {.out = 0.2 * k, .up = 0.24 * k, .ahead = 0.12 * k});
      prop(p);
      p.blink(hold(t, 0, 0.08, 0.25, 0.4));
    })},
    {"Die", clip("Fall and lie dead", "fight", 2, false, [](APose& p, double t, double, const A& a) {
      stand(p, a);
      const double b = hold(t, 0, 0.35, 0.5, 0.95), k = max(0, keys(t, {{0.35, 0}, {1.05, 1.03}, {1.22, 0.985}, {1.38, 1}}));
      p.y -= 0.3 * b;
      tilt(p, 8 * b);
      prop(p, 1 - ramp(k, 0, 0.5));
      side(p, k);
      limp(p, ramp(t, 0.7, 1.5));
      p.head({.tilt = 5 * ring(t - 1.1, 2, 0.5)});
      p.jaw(10 * ramp(t, 0.6, 1.2));
      p.blink(ramp(t, 1.1, 1.5));
    }, {.into = "Dead", .marks = {{"fall", 1.05}}})},
    {"Dead", clip("Lie dead", "fight", 1, true, [](APose& p, double, double, const A& a) { stand(p, a); side(p, 1); limp(p, 1); p.jaw(10); p.blink(1); })},

    {"Box", clip("Box", "fight", 2.4, true, [](APose& p, double t, double u, const A& a) {
      stand(p, a);
      // light on its feet, left and right and left again, and then the head out of the way
      const double w = u * 4, away = hold(t, 1.55, 1.75, 1.95, 2.25);
      const auto jab = [&](double c) { return hold(t, c, c + 0.11, c + 0.13, c + 0.32); };
      const double l = max(jab(0.05), jab(0.75)), r = max(jab(0.4), jab(1.1)), s = wave(u * 2);
      tall(p, 1, 18 + 8 * away, 0.55 + 0.05 * wave(w));
      tilt(p, -7 * (l + r) + 6 * away);
      p.x += 0.07 * s;
      p.z += 0.12 * (l + r) - 0.18 * away;
      p.spine({.arch = 9, .twist = 13 * (r - l)});
      p.leg("HL", {.out = 0.06, .up = 0.05 * max(0, s), .ahead = 0.14, .lay = 0.35}).leg("HR", {.out = 0.06, .up = 0.05 * max(0, -s), .ahead = -0.1, .lay = 0.35});
      p.neck({.up = 2 - 12 * away}).head({.up = -4 - 6 * away, .left = 5 * (l - r), .tilt = 6 * s});
      for (const auto& [id, j] : {Foot{"FL", l}, Foot{"FR", r}}) hands(p, {.out = -0.04 - 0.1 * j, .up = 0.34 + 0.36 * j + 0.03 * wave(w + (id == "FL" ? 0 : 0.5)), .ahead = 0.12 + 0.62 * j, .curl = 62 - 40 * j}, id);
      prop(p, 1, 0.12);
      ears(p, {.back = 38 + 8 * wave(w)});
      p.jaw(4);
      p.blink(0.18);
    }, {.marks = {{"hit", 0.17}, {"hit2", 0.52}, {"hit3", 0.87}, {"hit4", 1.22}}})},
    {"KickOnTail", clip("Kick, standing on its tail", "fight", 1.8, false, [](APose& p, double t, double, const A& a) {
      stand(p, a);
      // back on to the tail, both feet up and out, and down again
      const double g = hold(t, 0, 0.26, 0.34, 0.5), k = hold(t, 0.26, 0.68, 1.02, 1.5), kick = keys(t, {{0.58, 0}, {0.68, 0.12}, {0.84, 1}, {0.96, 0.9}, {1.18, 0.1}, {1.4, 0}}), draw = hold(t, 0.46, 0.65, 0.72, 0.84);
      p.y += -0.2 * g + 0.62 * k;
      tilt(p, -12 * g + 26 * k);
      p.z += -0.12 * g - 0.5 * k;
      p.hips(18 * k);
      p.spine({.arch = 20 * k - 6 * kick});
      p.neck({.up = -14 * k}).head({.up = -12 * k});
      const double L = legOf(p.skel), x = p.skel.j("LeftThigh")[0];
      for (const Str id : FEET) {
        const double s = id == "HL" ? 1 : -1;
        const Vec3 at(x * s, bone(p, "LeftThigh").p.y - (0.52 - 0.5 * kick) * L, bone(p, "LeftThigh").p.z + (0.62 + 1.25 * kick - 0.1 * draw) * L);
        put(p, id, at, k);
        p.leg(id, {.up = max(0.0, p.legs[id].up), .flat = 1 - ramp(k, 0, 0.4), .curl = -46 * k * (1 - 0.3 * kick), .lay = 1 - ramp(k, 0, 0.25)});
      }
      // (all of it stands on the tail while the feet are up)
      const double ty = p.skel.j("Tail5")[1], tz = p.skel.j("Tail5")[2];
      tailTo(p, ty, tz + 0.02 * k, 4);
      hands(p, {.out = 0.08 * k, .up = 0.2 * g + 0.34 * k, .ahead = 0.1 + 0.3 * k, .curl = 20});
      ears(p, {.back = 40 * max(g, k)});
      p.jaw(16 * hold(t, 0.65, 0.8, 1.0, 1.2));
      p.blink(0.3 * k);
    }, {.marks = {{"hit", 0.84}}})},
    {"LeanBack", clip("Lean back on its tail", "tricks", 3.4, false, [](APose& p, double t, double, const A& a) {
      stand(p, a);
      // as others lean on a fence, one foot over the other
      const double k = keys(t, {{0, 0}, {0.7, 1.04}, {1, 1}, {2.6, 1}, {3.3, -0.02}, {3.4, 0}}), w = hold(t, 1.1, 1.4, 2.2, 2.6);
      tilt(p, 29 * k);
      p.z -= 0.6 * k;
      p.y -= 0.04 * k;
      p.hips(16 * k);
      p.spine({.arch = 10 * k});
      p.neck({.up = -10 * k}).head({.up = -14 * k + 10 * w, .tilt = 9 * w * wave(t * 0.8)});
      p.leg("H", {.lay = 1 - 0.0 * k});
      p.leg("HL", {.out = -0.18 * k, .up = 0.16 * k, .ahead = 0.24 * k, .flat = 1 - ramp(k, 0, 0.4), .curl = -30 * k, .lay = 1 - ramp(k, 0, 0.4)});
      p.shift("HR", {.ahead = 0.05 * k});
      hands(p, {.out = -0.2 * k, .up = 0.16 * k, .ahead = -0.02 * k, .curl = 30 * k});
      ears(p, {.back = 10 * k, .out = 8 * k});
      prop(p);
      p.blink(max(0.35 * k, blinks(t, 1.2, 2.3)));
    })},
    {"ScratchBelly", clip("Scratch its belly", "tricks", 3, true, [](APose& p, double t, double u, const A& a) {
      stand(p, a);
      // slow, thorough and with nobody else in mind
      const double s = wave(t * 3), k = 0.75 + 0.25 * hold(t, 0.3, 0.7, 2.3, 2.8);
      tilt(p, 13);
      p.z -= 0.14;
      p.spine({.arch = 15, .left = 5 * wave(u)});
      p.neck({.up = -12}).head({.up = -16 + 1.5 * s, .left = 8, .tilt = 9 * wave(u)});
      hands(p, {.out = -0.05, .up = 0.02 + 0.09 * s * k, .ahead = -0.17, .curl = 44 + 26 * wave(t * 3 + 0.2)}, "FL");
      hands(p, {.out = 0.06, .up = 0.2 + 0.02 * wave(u), .ahead = 0.02, .curl = 26}, "FR");
      ear(p, 'L', {.back = 16 + 5 * wave(u)});
      ear(p, 'R', {.back = 10, .turn = 40 * hold(t, 1.2, 1.35, 2, 2.2)});
      p.breathe(u * 2, 1.2);
      prop(p);
      p.blink(0.42 + 0.4 * hold(t, 0.9, 1.2, 2.1, 2.5));
    })},
    {"LickArms", clip("Lick its arms cool", "tricks", 3, true, [](APose& p, double t, double u, const A& a) {
      stand(p, a);
      // what it does in the heat: wet arms in the wind
      const double s = t < 1.5 ? 1 : -1, q = mod(t, 1.5) / 1.5, k = hold(q, 0.02, 0.22, 0.8, 0.98), l = wave(t * 4);
      p.spine({.arch = 12, .twist = 5 * s * k});
      p.neck({.up = -10, .left = 10 * s * k}).head({.up = -20 + 5 * l * k, .left = 6 * s * k});
      const Str id = s > 0 ? "FL" : "FR";
      const V3 o = p.skel.j("Head");
      const double hs = p.skel.j("LeftEye")[0] / 0.041;
      const Vec3 mouth = point(p, "Head", {0.012 * s * hs, o[1] - 0.05 * hs, o[2] + 0.17 * hs});
      hands(p, {.up = 0.06 * wave(u), .curl = 20});
      put(p, id, mouth, 0.92 * k);
      reach(p, id);
      p.legs[id].up += 0.05 * l * k;
      p.legs[id].curl = 20 + 46 * k;
      p.jaw(9 * k + 5 * k * l);
      ears(p, {.back = 18 + 6 * wave(u * 2)});
      p.breathe(u * 3);
      prop(p);
      p.blink(max(0.3 * k, blinks(t, 1.5)));
    })},
    {"LoungeDown", clip("Lie down on its side", "rest", 1.9, false, [](APose& p, double t, double, const A& a) { stand(p, a); const double k = keys(t, {{0, 0}, {1.5, 1.03}, {1.9, 1}}); lounge(p, k, 0); p.blink(blinks(t, 1.2)); }, {.into = "Lounge"})},
    {"Lounge", clip("Lounge on its side", "rest", 6, true, [](APose& p, double t, double u, const A& a) {
      stand(p, a);
      lounge(p, 1, u);
      p.breathe(u * 3, 1.3);
      ear(p, 'L', {.back = 6, .turn = 46 * hold(t, 2, 2.15, 3, 3.2)});
      ear(p, 'R', {.back = 18, .turn = 30 * hold(t, 4.3, 4.4, 4.9, 5.1)});
      p.blink(max(0.3, blinks(t, 1.1, 3.6)));
    })},
    {"JoeyPeek", clip("Somebody looks out of the pouch", "tricks", 5, true, [](APose& p, double t, double u, const A& a) {
      stand(p, a);
      // it dives, there is a stir, and it comes up again to a nose as big as its head
      const double out = keys(t, {{0, 0}, {0.4, 0}, {0.8, -1}, {1.7, -1}, {2.05, 1.15}, {2.4, 0.9}, {4.2, 0.9}, {5, 0}}), see = hold(t, 0.7, 1.4, 4, 4.8), near = hold(t, 2.3, 2.9, 3.5, 4);
      p.spine({.arch = 20 * see + 8 * near});
      p.z -= 0.1 * see;
      p.neck({.up = -30 * see - 16 * near}).head({.up = -34 * see - 6 * near, .left = 3 * wave(u), .tilt = 9 * hold(t, 1, 1.4, 1.9, 2.2)});
      hands(p, {.out = 0.12 * see, .up = 0.05 * see, .ahead = 0.04 * see, .curl = 20 * see});
      p.y += 0.012 * hold(t, 1, 1.1, 1.5, 1.6) * wave(t * 6);
      young(p, {.out = out, .left = 26 * hold(t, 2.3, 2.5, 2.8, 3) - 22 * hold(t, 4, 4.2, 4.4, 4.7), .up = 26 * near, .tilt = 10 * wave(u * 3) * hold(t, 2, 2.3, 4.4, 5), .ear = 24 * hold(t, 3.4, 3.5, 3.6, 3.8), .shut = blinks(t, 2.5, 3.3)});
      ears(p, {.back = 6 - 10 * see});
      p.breathe(u * 3);
      prop(p);
      p.jaw(3 * near * (1 + wave(t * 4)));
      p.blink(max(0.2 * see, blinks(t, 0.8, 3.7)));
    })},
    {"Thump", clip("Thump the ground", "tricks", 1.7, false, [](APose& p, double t, double, const A& a) {
      stand(p, a);
      // both great feet down flat, twice, for everybody to hear, and up to see who comes
      const double f = hold(t, 0.12, 0.24, 0.26, 0.33) + hold(t, 0.42, 0.52, 0.54, 0.61), hit = hold(t, 0.31, 0.34, 0.36, 0.5) + hold(t, 0.59, 0.62, 0.64, 0.82), k = hold(t, 0.7, 1, 1.3, 1.7);
      tilt(p, -8 * hold(t, 0, 0.12, 0.6, 0.8));
      tall(p, k, 18, 0.4);
      p.y += -0.03 * hit;
      p.leg("H", {.up = 0.34 * f, .flat = 1, .lay = 1});
      p.y += 0.2 * f;
      ears(p, {.back = 26 * f - 10 * k});
      p.head({.up = -4 * hit, .left = 14 * k * wave(t * 1.4)});
      hands(p, {.up = 0.12 * f + 0.06 * k, .curl = 20 * k});
      prop(p);
      p.blink(blinks(t, 0.34, 0.62));
    }, {.marks = {{"thump", 0.33}, {"thump2", 0.61}}})},
  });
  for (auto& [name, c] : all) if (c && name != "Stand") c = alive(name, *c);
  return all;
}

// ---- what it wears --------------------------------------------------------------------------------------------------------------------------------
/** The lines of its trunk a thing is cut by: the way up along it, the way out of the belly, and the waist. */
struct Lines {
  Kit& k;
  Vec3 loin = J("Loin"), up = J("Body").sub(J("Hips")).normalize(), out{0, -up.z, up.y};
  // (a waistband lies flatter than the trunk leans, or it would leave the thighs bare in front)
  Vec3 level = up.clone().lerp(Vec3(0, 1, 0), 0.62).normalize();

  Vec3 J(const char* bone) const { return v3(k.j(bone)); }
  double waist(const Vec3& p) const { return p.clone().sub(loin).dot(level); }
};
/** A frame at a place on the body: `y` up along it, `z` out of it. */
Mat4 frameAt(const Vec3& p, const Vec3& n, const Vec3& y) { const Vec3 u = y.clone().addScaledVector(n, -y.dot(n)).normalize(); return Mat4().makeBasis(Vec3().crossVectors(u, n), u, n.clone()).setPosition(p); }
/** A ball pressed into a box with round corners: `e` 1 is a ball, 0.3 nearly a box. */
Fn<void(Vec3& p)> boxy(double e) {
  return [e](Vec3& p) { const double m = either(max(abs(p.x), abs(p.y), abs(p.z)), 1), l = either(p.length(), 1); p.multiplyScalar(lerp(l / m, 1, e) / l); };
}
/** A star of `n` points about nought, its hollows `deep`. */
double star(int n, double deep, double a) { const double f = mod((a / TAU) * n, 1), t = abs(mod(f + 1, 1) * 2 - 1); return lerp(deep, 1, t); }
/** A line laid beside another: at each of its places `at` gives the new one, from the way it runs there. */
Edges beside(const Edges& line, const Fn<Vec3(const Edge& e, const Vec3& way)>& at) {
  const int last = int(line.size()) - 1;
  return filled(last + 1, [&](int i) {
    const Edge& e = line[i];
    return Edge{at(e, line[min(i + 1, last)].p.clone().sub(line[max(i - 1, 0)].p).normalize()), e.n, e.skin};
  });
}
void gloves(Kit& k) {
  const double g = (0.6 + 0.4 * k.b("arms")) * 1.12;
  k.sides([&](int s, const Str& side) {
    const Vec3 wr = v3(k.j(side + "Hand")), ba = v3(k.j(side + "Paw")), d = ba.clone().sub(wr).normalize(), up = Vec3(0, 1, 0).addScaledVector(d, -d.y).normalize(), x = Vec3().crossVectors(up, d);
    const Skin hand = k.on(side + "Paw"), wrist = k.skel.skin({{side + "Hand", 0.8}, {side + "Paw", 0.2}});
    const auto at = [&](double a, double b, double c) { return wr.clone().addScaledVector(x, a * g).addScaledVector(up, b * g).addScaledVector(d, c * g); };
    // the mitt: a fist in a pillow, flat before and fat on top; the thumb lies along its inner side
    ball(k.sink("leather"), Mat4().makeBasis(x, up, d).scale(Vec3(0.0405, 0.0385, 0.048).multiplyScalar(g)).setPosition(at(0, 0.004, 0.0665)), hand, {.rows = 14, .cols = k.n(20), .warp = [&](Vec3& p) { boxy(0.72)(p); if (p.z < 0) p.x *= 1 + 0.25 * p.z, p.y *= 1 + 0.22 * p.z; p.y += 0.12 * exp(-pow(p.z - 0.25, 2) / 0.18) * max(0, p.y); }});
    k.spike("leather", {at(-0.026 * s, 0.006, 0.03), at(-0.043 * s, 0.012, 0.05), at(-0.043 * s, 0.013, 0.076), at(-0.032 * s, 0.008, 0.092)}, 0.0165 * g, hand, {.tip = 0.72, .cols = 10, .steps = 9});
    // (the seam between the thumb and the fist, and one round the knuckles)
    k.cord("cuff", filled(15, [&](int i) { const double a = lerp(-1.25, 1.25, i / 14.0); return at(sin(a) * 0.0385, 0.0275 + 0.017 * cos(a), 0.094 - 0.004 * cos(a)); }), 0.0014 * g, hand, {.cols = 5});
    // the cuff, long and stiff, with a white roll at its end and the laces on the inside of the arm
    const Mat4 m = Mat4().makeBasis(x, d, up.clone().negate()).setPosition(wr);
    turned(k, "cuff", mapped(List<V2>{{0.0215, -0.036}, {0.028, -0.037}, {0.0295, -0.02}, {0.027, 0.004}, {0.027, 0.02}, {0.031, 0.032}}, [&](const V2& q) { return V2{q[0] * g, q[1] * g}; }), m, wrist, 22);
    for (const V3& q : {V3{-0.0365, 0.027, 0.0042}, V3{0.0215, 0.0282, 0.0036}}) sweep(k.sink("trim"), filled(24, [&](int i) { return at(cos((i / 24.0) * TAU) * q[1], sin((i / 24.0) * TAU) * q[1], q[0]); }), q[2] * g, wrist, {.closed = true, .cols = 7});
    const auto lace = [&](double a, double y) { return at(sin(a) * 0.0296, -cos(a) * 0.0296, y); };
    for (int i = 0; i < 5; i++) { const double y = -0.028 + i * 0.0092; k.cord("lace", {lace(-0.34, y), lace(0, y + 0.0045), lace(0.34, y + 0.0088)}, 0.0014 * g, wrist, {.cols = 5}); k.cord("lace", {lace(0.34, y), lace(0, y + 0.0045), lace(-0.34, y + 0.0088)}, 0.0014 * g, wrist, {.cols = 5}); }
    bow(k, "lace", lace(0, -0.032), up.clone().negate(), 0.019 * g, wrist, {.ends = 1.1, .up = d});
  });
}
void shorts(Kit& k) {
  const Lines at{k};
  const Vec3 &loin = at.loin, &up = at.level, out(0, -up.z, up.y), hp = at.J("LeftThigh"), kn = at.J("LeftShin"), t1 = at.J("Tail1"), td = at.J("Tail2").sub(t1).normalize();
  Vec3 leg = kn.clone().sub(hp);
  const double long_ = leg.length(), w = k.b("bulk");
  leg.normalize();
  const auto thigh = [&](const Vec3& p) { return Vec3(abs(p.x), p.y, p.z).sub(hp).dot(leg); };
  const auto brim = [&](const Vec3& p) { return 0.012 - at.waist(p); };
  const auto tail = [&](const Vec3& p) { return 0.052 - p.clone().sub(t1).dot(td); };
  const auto hemAt = [&](const Vec3& p) { return 0.86 * long_ - thigh(p); };
  const auto low = [&](const Vec3& p) { return p.y - (kn.y - 0.045 - 0.35 * (kn.z - p.z)); };
  const auto f = [&](const Vec3& p, std::string_view part) { if (part == "trunk" || part == "pouch") return min(brim(p), tail(p)); if (part == "haunch" || part == "hindleg") return min(brim(p), tail(p), hemAt(p), low(p)); return part == "tail" ? min(brim(p), tail(p)) : -1; };
  // (it stands off towards the hem, as wide shorts do, and falls in folds)
  const auto legs = [&](const Vec3& p) { return smoothstep(0.1, 0.0, min(hemAt(p), low(p))); };
  const auto off = [&](const Vec3& p) { return 0.009 + (abs(p.x) > 0.035 ? 0.016 * legs(p) + 0.0035 * legs(p) * sin(p.x * 150 + p.y * 60) : 0); };
  const List<Edges> all = shell(k, "satin", off, f);
  const auto mean = [](const Edges& l, const auto& g) { double m = 0; for (const Edge& e : l) m += abs(g(e.p)); return m / double(l.size()); };
  for (const Edges& l : all) {
    const bool top = mean(l, brim) < 0.02, behind = mean(l, tail) < 0.025;
    if (top) hem(k, "band", l, {0.007, 0.017}, 0.001);
    else if (behind) hem(k, "satin", l, {0.005, 0.007});
    else hem(k, "band", l, {0.0045, 0.0085});
  }
  // a stripe down each side
  k.sides([&](int s) {
    const auto pts = filled(7, [&](int i) {
      const Vec3 c = loin.clone().addScaledVector(out, 0.015).lerp(hp.clone().addScaledVector(leg, 0.84 * long_), i / 6.0).multiply(Vec3(s, 1, 1));
      return k.flesh.hit(c, Vec3(s, 0, 0), 1).value_or(c);
    });
    Edges line;
    for (const Edge& e : along(k, pts, 0, 26)) if (f(e.p, "haunch") > 0.004) line.push_back(e);
    tape(k, "stripe", mapped(line, [&](const Edge& e) { return Edge{e.p.clone().addScaledVector(e.n, off(e.p) + 0.0015), e.n, e.skin}; }), 0.0125, 0.0022);
    for (int g : {1, -1}) tape(k, "band", beside(line, [&](const Edge& e, const Vec3& t) { return e.p.clone().addScaledVector(e.n, off(e.p) + 0.0015).addScaledVector(Vec3().crossVectors(t, e.n), 0.0145 * g); }), 0.0025, 0.0028);
  });
  // the cord it is tied with (where there is a pouch the front stays open for whoever lives there)
  const Str pouch = k.traits.options["pouch"];
  if (!pouch.empty() && pouch != "none") return;
  const Vec3 c = k.flesh.hit(loin.clone().addScaledVector(up, -0.012), out, 1).value(), n = k.flesh.normal(c);
  bow(k, "cord", c.clone().addScaledVector(n, 0.017), n, 0.036 * (0.7 + 0.3 * w), k.trunkAt(loin), {.ends = 1.25});
}
void belt(Kit& k) {
  const Vec3 up = Lines{k}.level, out(0, -up.z, up.y), c = Lines{k}.loin.addScaledVector(up, 0.048);
  const auto pts = k.strap("strap", c, up, {.wide = 0.044, .thick = 0.0065, .off = 0.0125, .cols = 40});
  const double w = 0.85 + 0.15 * k.b("bulk");
  const Skin skin = k.trunkAt(c);
  for (double at : {0.017, -0.017}) stitches(k, "gold", filled(int(pts.size()) + 1, [&](int i) { const RingPoint& e = pts[i % pts.size()]; return Edge{e.p.clone().addScaledVector(up, at), e.n, k.trunkAt(e.p)}; }), 0.0011, 1);
  const auto plate = [&](const Vec3& dir, double r, bool big) {
    const Vec3 p = k.flesh.hit(c, dir, 1, true).value(), n = dir.clone().addScaledVector(up, -dir.dot(up)).normalize();
    const Mat4 m = frameAt(p.clone().addScaledVector(n, 0.0165), n, up);
    const auto at = [&](double x, double y, double z) { return Vec3(x * r, y * r, z * r).applyMatrix4(m); };
    const Skin s = big ? skin : k.trunkAt(p);
    const double e = big ? 2.6 : 2;
    const auto shape = [&](double a) { return pow(pow(abs(cos(a)) / 1.22, e) + pow(abs(sin(a)), e), -1 / e) * (big ? 1 + 0.045 * cos(a * 12) : 1); };
    const auto bend = [&](double x) { return -0.2 * x * x; };
    // a shield with a rolled rim, a field of colour in it, and a star on that
    const auto disc = [&](std::string_view ch, double f0, double f1, double z0, double z1, const Fn<double(double a)>& form) { sheet(k.sink(ch), 4, 48, [&](double u, double v, Vec3& o) { const double a = u * TAU, q = lerp(f0, f1, v) * form(a), x = cos(a) * q; o.copy(at(x, sin(a) * q, lerp(z0, z1, v) + bend(x))); }, [&] { return s; }, n, true); };
    disc("gold", 0.0, 1, 0.12, 0.08, shape);
    disc("gold", 1, 1.0, 0.08, -0.1, shape);
    disc("inlay", 0.0, 0.7, 0.155, 0.15, shape);
    for (const V2& q : {V2{1, 0.075}, V2{0.72, 0.05}}) sweep(k.sink("gold"), filled(48, [&](int i) { const double a = (i / 48.0) * TAU, x = cos(a) * q[0] * shape(a); return at(x, sin(a) * q[0] * shape(a), 0.11 + bend(x)); }), q[1] * r, s, {.closed = true, .cols = 7});
    disc("silver", 0.0, 0.52, 0.3, 0.17, [](double a) { return star(5, 0.42, a + TAU / 20); });
    if (big) for (int i = 0; i < 12; i++) { const double a = ((i + 0.5) / 12) * TAU, x = cos(a) * 0.86 * shape(a); k.bead("silver", at(x, sin(a) * 0.86 * shape(a), 0.13 + bend(x)), 0.05 * r, s, {.rows = 5, .cols = 8}); }
  };
  // (with somebody looking out of the pouch the plate is worn on the hip)
  const bool full = k.traits.options["pouch"] == "joey";
  plate(full ? out.clone().multiplyScalar(0.5).add(Vec3(1, 0, 0)).normalize() : out, (full ? 0.054 : 0.062) * w, true);
  for (int s : {1, -1}) if (!full || s < 0) plate(out.clone().multiplyScalar(0.42).add(Vec3(s, 0, 0)).normalize(), 0.028, false);
}
void bushhat(Kit& k) {
  const Notes& N = noted<Notes>(k.traits);
  const double hs = N.hs;
  const Mat4 m = Mat4().makeTranslation(v3(N.h(0, 0.0615, 0.041))).multiply(Mat4().makeRotationX(4 * D)).multiply(Mat4().makeRotationZ(-3 * D)).scale(Vec3(hs, hs, hs));
  const Skin s = k.on("Head");
  const auto at = [&](double x, double y, double z) { return Vec3(x, y, z).applyMatrix4(m); };
  // the brim dips before and behind, and is pinned up at its left
  const auto warp = [](Vec3& p, double a) {
    const double r = hypot(p.x, p.z), o = max(0.0, r - 0.05), up = pow(max(0.0, cos(a)), 3) * smoothstep(0, 0.05, o);
    p.y += -0.16 * o * pow(sin(a), 2) + 0.003 * sin(a * 5 + 1) * (o / 0.05) + up * 0.055;
    p.x -= up * o * 0.86;
    p.z *= 1.1;
    if (p.y > 0.043 && r < 0.03) p.y -= 0.012 * exp(-pow(p.x / 0.012, 2));
  };
  turned(k, "felt", {{0.0005, 0.059}, {0.014, 0.0595}, {0.027, 0.0565}, {0.0345, 0.049}, {0.0385, 0.035}, {0.0425, 0.014}, {0.0455, 0.004}, {0.06, 0.001}, {0.079, 0}, {0.0975, 0.0005}, {0.099, -0.0015}, {0.0965, -0.003}, {0.07, -0.003}, {0.045, -0.0015}}, m, s, 44, warp);
  sweep(k.sink("band"), filled(44, [&](int i) { const double a = (i / 44.0) * TAU; Vec3 p(cos(a) * 0.098, -0.001, sin(a) * 0.098); warp(p, a); return p.applyMatrix4(m); }), 0.0019 * hs, s, {.closed = true, .cols = 6});
  turned(k, "band", {{0.0445, 0.0055}, {0.047, 0.007}, {0.0452, 0.0165}, {0.0425, 0.018}}, m, s, 36, [](Vec3& p) { p.z *= 1.1; });
  // where the ears come through
  const Mat4 inv = m.clone().invert();
  k.sides([&](int g) {
    const Curve c = curve(mapped(N.ear, [&](const V3& p) { return Vec3(p[0] * g, p[1], p[2]); }));
    const auto q = filled(12, [&](int i) { return c(i * 0.03).applyMatrix4(inv); });
    int i = 0;
    while (i < 12 && !(q[i].y > 0.002)) i++;
    i = i == 12 ? 1 : max(1, i);
    const Vec3 o = q[i - 1].clone().lerp(q[i], clamp((0.002 - q[i - 1].y) / either(q[i].y - q[i - 1].y, 1), 0, 1));
    const double e = 0.45 + 0.55 * min(1.3, k.b("ears"));
    sweep(k.sink("band"), filled(20, [&](int j) { const double a = (j / 20.0) * TAU; return at(o.x + cos(a) * 0.024 * e, 0.0035 + (g > 0 ? 0.004 : 0), o.z + sin(a) * 0.017 * e); }), 0.0026 * hs, s, {.closed = true, .cols = 6});
  });
  // corks on strings, but for the side that is turned up
  for (int i = 0; i < 9; i++) {
    const double a = (52 + i * 32) * D;
    Vec3 p(cos(a) * 0.0965, -0.003, sin(a) * 0.0965);
    warp(p, a);
    const Vec3 top = p.clone().applyMatrix4(m);
    const double l = (0.026 + 0.007 * ((i * 5) % 3)) * hs;
    const Vec3 end = top.clone().add(Vec3(0.0015 * sin(i * 3), -l, 0.0015 * cos(i * 2)));
    k.cord("string", {top, top.clone().lerp(end, 0.5), end}, 0.0009 * hs, s, {.cols = 4});
    turned(k, "cork", mapped(List<V2>{{0.0005, -0.016}, {0.0046, -0.016}, {0.0054, -0.0148}, {0.0063, -0.001}, {0.0054, 0}, {0.0005, 0}}, [&](const V2& q) { return V2{q[0] * hs, q[1] * hs}; }), Mat4().makeRotationZ(0.16 * sin(i * 2.3)).multiply(Mat4().makeRotationX(0.16 * cos(i * 1.7))).setPosition(end), s, 10);
  }
  // a red feather under the pin
  const Vec3 f0 = at(0.049, 0.011, 0.008), way = Vec3(0.42, 1, -0.75).normalize();
  k.lock(f0, way, {.len = 0.105 * hs, .wide = 0.0135 * hs, .thick = 0.16, .droop = 0.24, .flat = Vec3(1, -0.4, 0).normalize(), .skin = s, .points = 7, .sink = "vane", .belly = 0.55});
  k.cord("quill", mapped(List<double>{0, 0.35, 0.7, 1}, [&](double v) { return f0.clone().addScaledVector(way, 0.1 * hs * v).add(Vec3(0.002 * hs, -0.24 * 0.105 * hs * v * v, 0)); }), 0.0011 * hs, s, {.cols = 5});
  k.bead("cork", at(0.0485, 0.012, 0.009), 0.0055 * hs, s, {.rows = 6, .cols = 10});
}
void satchel(Kit& k) {
  const Lines on{k};
  const Vec3 &up = on.up, &out = on.out, c = on.J("Body").lerp(on.J("Chest"), 0.1);
  const double tilt = 40 * D;
  const Vec3 nrm = up.clone().multiplyScalar(cos(tilt)).add(Vec3(sin(tilt), 0, 0)).normalize();
  const auto pts = k.strap("strap", c, nrm, {.wide = 0.021, .thick = 0.0048, .off = 0.004, .cols = 44});
  stitches(k, "thread", filled(int(pts.size()) + 1, [&](int i) { const RingPoint& e = pts[i % pts.size()]; return Edge{e.p.clone().addScaledVector(nrm, 0.0072), e.n, k.trunkAt(e.p)}; }), 0.0009, 1);
  const auto most = [&](const auto& far) -> const RingPoint& { const RingPoint* a = &pts[0]; for (const RingPoint& b : pts) if (far(b.p) > far(a->p)) a = &b; return *a; };
  buckle(k, "metal", most([&](const Vec3& p) { return p.dot(out) - 0.75 * p.x; }), 0.026, up);
  // the bag hangs where the strap is lowest at the left
  const RingPoint& low = most([&](const Vec3& p) { return p.x - 0.9 * p.dot(up); });
  const Vec3 n = Vec3(1, 0, 0).addScaledVector(low.n, 0.25).normalize(), y(0, 0.9, 0.3), p = low.p.clone().add(Vec3(0.019, -0.012, 0));
  const Mat4 m = frameAt(p, n, y);
  const Skin s = k.trunkAt(low.p);
  const auto at = [&](double a, double b, double z) { return Vec3(a, b, z).applyMatrix4(m); };
  ball(k.sink("leather"), m.clone().multiply(Mat4().makeTranslation(0, 0, 0)).scale(Vec3(0.062, 0.043, 0.0205)), s, {.rows = 12, .cols = k.n(24), .warp = boxy(0.24)});
  // the flap over it, with a seam round its edge and two straps through their buckles
  const auto flap = [&](double v, double x, double lift) {
    const double top = 0.0455;
    if (v < 0.34) return at(x * 0.0645, top + 0.002 * sin((v / 0.34) * PI) + lift, lerp(-0.012, 0.0235, v / 0.34));
    return at(x * 0.0645, lerp(top - 0.001, -0.017 + 0.012 * x * x, (v - 0.34) / 0.66), 0.0235 + 0.002 * sin((v - 0.34) * 4) + lift);
  };
  for (int g : {1, -1}) sheet(k.sink("leather"), 14, 16, [&](double u, double v, Vec3& o) { o.copy(flap(v, u * 2 - 1, g > 0 ? 0.0035 : 0.0005)); }, [&] { return s; }, n.clone().multiplyScalar(g).addScaledVector(up, 0.2 * g));
  List<Vec3> rim;
  for (int i = 0; i < 9; i++) rim.push_back(flap(0.34 + 0.66 * (i / 8.0), -1, 0.002));
  for (int i = 0; i < 13; i++) rim.push_back(flap(1, -1 + (i + 1) / 7.0, 0.002));
  for (int i = 0; i < 9; i++) rim.push_back(flap(1 - 0.66 * (i / 8.0), 1, 0.002));
  k.cord("strap", rim, 0.0026, s, {.cols = 6});
  stitches(k, "thread", filled(24, [&](int i) { return Edge{flap(0.93, -0.88 + (i / 23.0) * 1.76, 0.004), n, s}; }), 0.001, 1);
  for (double x : {-0.5, 0.5}) {
    tape(k, "strap", filled(9, [&](int i) { return Edge{i < 7 ? flap(0.36 + 0.106 * i, x, 0.0045) : at(x * 0.0645, -0.02 - 0.0075 * (i - 6), 0.026), n, s}; }), 0.0068, 0.0022);
    buckle(k, "metal", {at(x * 0.0645, -0.0165, 0.031), n}, 0.0165, Vec3().crossVectors(y, n), s);
  }
  // two letters that would not go in
  for (const auto& [x, lift, turn] : {V3{-0.012, 0.027, 9}, V3{0.018, 0.018, -7}}) {
    const Mat4 e = m.clone().multiply(Mat4().makeTranslation(x, 0.028 + lift, x > 0 ? -0.0035 : -0.0095)).multiply(Mat4().makeRotationZ(turn * D));
    box(k.sink("paper"), e, {0.058, 0.044, 0.003}, s);
    const auto q = [&](double a, double b) { return Vec3(a, b, 0.0022).applyMatrix4(e); };
    k.cord("strap", {q(-0.028, 0.021), q(-0.013, 0.008), q(0, -0.002), q(0.013, 0.008), q(0.028, 0.021)}, 0.0007, s, {.cols = 4});
    k.bead("seal", q(0, 0.001), {0.0058, 0.0058, 0.0022}, s, {.rows = 5, .cols = 12});
  }
}
void medal(Kit& k) {
  const Lines on{k};
  const Vec3 &up = on.up, &out = on.out;
  const double w = 0.0115;
  const Vec3 c = k.flesh.hit(on.J("Chest").addScaledVector(up, 0.004), out, 1, true).value(), nrm = k.flesh.normal(c, {}, true).lerp(Vec3(0, 0, 1), 0.35).normalize();
  const Skin skin = k.trunkAt(c);
  // round the back of the neck, and both ends down over the breast to the ring
  const Vec3 n1 = on.J("Neck1"), base = n1.clone().lerp(on.J("Neck2"), 0.35), dir = on.J("Neck2").sub(n1).normalize();
  const auto ring = k.ring(base, dir, 36, 0, false);
  k.sides([&](int s) {
    List<Vec3> half;
    for (const RingPoint& e : ring) if (e.p.x * s > -1e-4) half.push_back(e.p);
    std::stable_sort(half.begin(), half.end(), [&](const Vec3& p, const Vec3& q) { return q.clone().sub(base).dot(out) * -1 + p.clone().sub(base).dot(out) < 0; });
    const auto at = [&](double v) { return half[int(round(v * (int(half.size()) - 1)))]; };
    const Vec3 end = c.clone().addScaledVector(up, 0.012).add(Vec3(0.007 * s, 0, 0));
    const Edges line = along(k, {ring[0].p, at(0.25), at(0.5), at(0.75), at(0.75).lerp(end, 0.5), end}, 0.004, 34);
    k.press(mapped(line, [](const Edge& e) { return e.p; }), 0.024);
    tape(k, "ribbon", line, w * 0.72, 0.0026);
    for (int g : {1, -1}) tape(k, "edge", beside(line, [&](const Edge& e, const Vec3& t) { return e.p.clone().addScaledVector(Vec3().crossVectors(t, e.n), w * 0.82 * g); }), w * 0.2, 0.003);
  });
  const Vec3 y = up.clone().addScaledVector(nrm, -up.dot(nrm)).normalize();
  const double R = 0.033;
  const Vec3 o = c.clone().addScaledVector(nrm, 0.0095).addScaledVector(y, -R * 0.75);
  const Mat4 m = Mat4().makeBasis(y, nrm, Vec3().crossVectors(y, nrm)).setPosition(o);
  const Mat4 f = frameAt(o, nrm, y);
  const auto at = [&](double x, double v, double z) { return Vec3(x * R, v * R, z * R).applyMatrix4(f); };
  turned(k, "gold", mapped(List<V2>{{0.0005, -0.12}, {0.95, -0.12}, {1.05, -0.03}, {1.05, 0.06}, {0.95, 0.15}, {0.84, 0.13}, {0.8, 0.07}, {0.0005, 0.08}}, [&](const V2& q) { return V2{q[0] * R, q[1] * R}; }), m, skin, 32);
  sheet(k.sink("dark"), 3, 40, [&](double u, double v, Vec3& p) { const double b = u * TAU, q = star(5, 0.46, b + TAU / 20) * 0.6 * v; p.copy(at(cos(b) * q, sin(b) * q, 0.24 - 0.13 * v)); }, [&] { return skin; }, nrm, true);
  for (int i = 0; i < 20; i++) { const double b = (i / 20.0) * TAU; k.bead("dark", at(cos(b) * 0.72, sin(b) * 0.72, 0.09), R * 0.045, skin, {.rows = 4, .cols = 6}); }
  k.cord("gold", filled(11, [&](int i) { const double b = (i / 10.0) * TAU; return at(sin(b) * 0.2, 1.2 + cos(b) * 0.2, 0.08 + 0.05 * cos(b)); }), R * 0.06, skin, {.cols = 6});
}
void stalk(Kit& k) {
  const Notes& N = noted<Notes>(k.traits);
  const double hs = N.hs;
  const Kit::Local& h = N.h;
  const double pz = N.tip;
  const Skin s = k.on("Jaw");
  const Curve c = curve({v3(h(0.016, -0.0215, pz - 0.028)), v3(h(0.045, -0.018, pz + 0.004)), v3(h(0.092, -0.016, pz + 0.026)), v3(h(0.138, -0.03, pz + 0.04))});
  k.cord("stem", filled(9, [&](int i) { return c(i / 8.0); }), 0.0019 * hs, s, {.cols = 6});
  // the ear of it, heavy with seed
  for (int i = 0; i < 18; i++) {
    const double v = 0.66 + 0.34 * (i / 17.0), b = i * 2.4;
    const Vec3 d = c(min(1.0, v + 0.02)).sub(c(v - 0.02)).normalize();
    k.lock(c(v), d.clone().multiplyScalar(1.1).add(Vec3(cos(b) * 0.6, sin(b) * 0.6, sin(b * 1.7) * 0.4)), {.len = 0.0165 * hs, .wide = 0.0042 * hs, .thick = 0.8, .skin = s, .points = 3, .sink = "seed", .belly = 0.45});
  }
  for (const auto& [v, x, z] : {V3{0.2, 0.2, 1}, V3{0.34, 1, 0.1}}) k.lock(c(v), Vec3(x, 0.55, z), {.len = 0.052 * hs, .wide = 0.0048 * hs, .thick = 0.2, .droop = 0.55, .skin = s, .points = 5, .sink = "blade", .belly = 0.3});
}
void pennant(Kit& k) {
  const Vec3 t2 = v3(k.j("Tail2")), t3 = v3(k.j("Tail3")), d = t3.clone().sub(t2).normalize(), c = t2.clone().lerp(t3, 0.62), back = Vec3(0, -d.z, d.y).multiplyScalar(-d.z > 0 ? 1 : -1);
  const Skin s = k.skel.skin({{"Tail2", 1}});
  const auto by = k.chain({"Tail1", "Tail2", "Tail3", "Tail4"});
  Vec3 top;
  for (int g : {-1, 1}) {
    const Vec3 at = c.clone().addScaledVector(d, 0.024 * g);
    const int all = k.n(28);
    const auto q = filled(all + 1, [&](int i) {
      const double a = (i / double(all)) * TAU;
      const Vec3 w = back.clone().multiplyScalar(cos(a)).add(Vec3(sin(a), 0, 0)), p = k.flesh.hit(at, w, 0.2).value_or(at.clone().addScaledVector(w, 0.09)).addScaledVector(w, 0.0035);
      return Edge{p, w, by(p)};
    });
    const Edge& e = q[int(round(q.size() * 0.2))];
    const Vec3 b = e.p.clone().addScaledVector(e.n, 0.004);
    k.press(mapped(q, [](const Edge& e) { return e.p; }), 0.03);
    tape(k, "strap", q, 0.0155, 0.0042);
    buckle(k, "metal", {b, e.n}, 0.0185, Vec3().crossVectors(d, e.n), by(b));
    if (g < 0) top = q[0].p;
    else top.lerp(q[0].p, 0.5);
  }
  // a socket, and a whip of a pole that bends under its flag
  const Vec3 up = back.clone().lerp(Vec3(0, 1, 0), 0.72).normalize();
  const double len = 0.5;
  const auto bend = [&](double v) { return top.clone().addScaledVector(up, len * v).add(Vec3(0, -0.045 * v * v, -0.07 * v * v)); };
  ball(k.sink("strap"), frameAt(top.clone().addScaledVector(back, 0.004), back, d).scale(Vec3(0.014, 0.036, 0.008)), s, {.rows = 8, .cols = 14, .warp = boxy(0.4)});
  k.cord("metal", {bend(0), bend(0.05), bend(0.1)}, 0.0068, s, {.cols = 9});
  k.cord("pole", filled(13, [&](int i) { return bend(i / 12.0); }), 0.0032, s, {.cols = 7});
  k.bead("metal", bend(1.005), 0.0062, s, {.rows = 6, .cols = 10});
  const auto flag = [&](double u, double v, double lift) { return bend(0.985 - 0.235 * lerp(v, 0.5, u * 0.94)).add(Vec3(lift + 0.013 * sin(u * 6.5 + 0.6) * u, -0.012 * u * u, -0.2 * u)); };
  for (int g : {1, -1}) sheet(k.sink("flag"), 6, 16, [&](double u, double v, Vec3& o) { o.copy(flag(u, v, 0.0012 * g)); }, [&] { return s; }, Vec3(g, 0, 0));
  for (int g : {1, -1}) sheet(k.sink("mark"), 3, 12, [&](double u, double v, Vec3& o) { o.copy(flag(lerp(0.24, 0.42, u), v, 0.0026 * g)); }, [&] { return s; }, Vec3(g, 0, 0));
  k.cord("mark", filled(18, [&](int i) { return i < 9 ? flag(i / 8.0, 0, 0) : flag(1 - (i - 9) / 8.0, 1, 0); }), 0.0018, s, {.cols = 5});
}

List<WearDef> wardrobe() {
  return {
    {.id = "kangaroo-gloves", .label = "Boxing gloves", .about = "Red leather, laced, and tied with the teeth.", .slot = "feet",
     .channels = {{"leather", {"leather", "#c5302c"}}, {"cuff", {"leather", "#a32522"}}, {"trim", {"cloth", "#f6eedd"}}, {"lace", {"cloth", "#fffaf0"}}}, .build = gloves},
    {.id = "kangaroo-shorts", .label = "Boxing shorts", .about = "Satin, with room for a very large tail.", .slot = "body",
     .channels = {{"satin", {"cloth", "#2f6fb0"}}, {"band", {"cloth", "#f6eedd"}}, {"stripe", {"cloth", "#f2c14a"}}, {"cord", {"cloth", "#fffaf0"}}}, .build = shorts},
    {.id = "kangaroo-belt", .label = "Champion's belt", .about = "A plate of gold as big as a pan. It goes over the shorts, or over nothing at all.", .slot = "back",
     .channels = {{"strap", {"leather", "#2f2a33"}}, {"gold", {"metal", "#e3b23c"}}, {"inlay", {"metal", "#b5312f"}}, {"silver", {"metal", "#e8e6df"}}}, .build = belt},
    {.id = "kangaroo-bushhat", .label = "Bush hat with corks", .about = "Felt, turned up on one side, with a cork for every fly.", .slot = "head",
     .channels = {{"felt", {"felt", "#8a6a45"}}, {"band", {"braid", "#4a3020"}}, {"cork", {"leather", "#d2a26a"}}, {"string", {"cloth", "#efe4cc"}}, {"quill", {"cloth", "#e8e2d6"}}, {"vane", {"cloth", "#b8443c"}}}, .build = bushhat},
    {.id = "kangaroo-satchel", .label = "Post bag", .about = "For letters that have to be there yesterday.", .slot = "back",
     .channels = {{"leather", {"leather", "#9a5a30"}}, {"strap", {"leather", "#6e3d22"}}, {"metal", {"metal", "#d8b252"}}, {"paper", {"plastic", "#fbf5e6"}}, {"seal", {"plastic", "#b7322c"}}, {"thread", {"cloth", "#e9c98c"}}}, .build = satchel},
    {.id = "kangaroo-medal", .label = "Gold medal", .about = "For the long jump. Nobody else turned up twice.", .slot = "neck",
     .channels = {{"ribbon", {"stripe", "#2d5da8"}}, {"edge", {"cloth", "#d93a35"}}, {"gold", {"metal", "#e8b93f"}}, {"dark", {"metal", "#b98622"}}}, .build = medal},
    {.id = "kangaroo-stalk", .label = "Stalk of grass", .about = "Chewed slowly, while looking at the horizon.", .slot = "face",
     .channels = {{"stem", {"straw", "#b9b04f"}}, {"seed", {"straw", "#dcc46a"}}, {"blade", {"cloth", "#7f9c46"}}}, .build = stalk},
    {.id = "kangaroo-pennant", .label = "Pennant", .about = "So that it is seen over the grass by whoever drives there.", .slot = "tail",
     .channels = {{"strap", {"leather", "#4a3a33"}}, {"metal", {"metal", "#c9c3b4"}}, {"pole", {"plastic", "#f4efe2"}}, {"flag", {"cloth", "#ef7a22"}}, {"mark", {"cloth", "#fdf3df"}}}, .build = pennant},
  };
}

SpeciesDef kangaroo() {
  return {
    .id = "kangaroo",
    .label = "Kangaroo",
    .about = "Goes on springs, stands on its tail and carries the family in front.",
    .group = "savanna",
    .plan = "quadruped",
    .scale = 1.35,
    .sliders = {
      {"legs", {"Legs", 0.75, 1.2}},
      {"trunk", {"Trunk", 0.8, 1.15}},
      {"bulk", {"Bulk", 0.75, 1.4}},
      {"arms", {"Arms", 0.75, 1.6}},
      {"head", {"Head", 0.8, 1.6}},
      {"muzzle", {"Muzzle", 0.3, 1.3}},
      {"eyes", {"Eyes", 0.8, 1.4}},
      {"ears", {"Ears", 0.3, 1.4}},
      {"tail", {"Tail", 0.55, 1.2}},
      {"feet", {"Feet", 0.7, 1.2}},
      {"fur", {"Fur", 0, 1.6, 0.25}},
    },
    .options = {{"pouch", {"Pouch", {"none", "pouch", "joey"}}}},
    .patterns = {"red", "plain", "wallaby", "rock", "tree"},
    .colors = {{"coat", "#b8683d"}, {"dark", "#4a3128"}, {"light", "#f0e0c8"}, {"rust", "#c98050"}, {"eyes", "#3a2115"}, {"nose", "#2b2224"}, {"earIn", "#dfb19c"}, {"mouth", "#a14a50"}, {"lips", "#3a2626"}, {"rim", "#2e211d"}},
    .breeds = {
      {"red", {.label = "Red kangaroo", .about = "The big one of the red plains, that clears a truck in one bound."}},
      {"grey", {.label = "Grey kangaroo", .about = "A mother of the open woods, with somebody in her pouch.", .size = 0.92, .body = {{"bulk", 0.94}, {"arms", 0.88}, {"muzzle", 0.95}, {"ears", 0.96}, {"fur", 0.35}}, .options = {{"pouch", "joey"}}, .pattern = "plain", .colors = {{"coat", "#a08f7d"}, {"dark", "#4b413b"}, {"light", "#ece2d2"}, {"rust", "#b08a68"}, {"earIn", "#d9b3a2"}}}},
      {"wallaby", {.label = "Wallaby", .about = "Half the size, twice as shy: a red neck, a black nose and black gloves.", .size = 0.62, .body = {{"head", 1.12}, {"muzzle", 0.8}, {"ears", 0.82}, {"legs", 0.94}, {"arms", 0.88}, {"bulk", 1.0}, {"tail", 0.94}, {"eyes", 1.1}, {"feet", 0.94}, {"fur", 0.4}}, .pattern = "wallaby", .colors = {{"coat", "#9c8874"}, {"dark", "#3a302c"}, {"light", "#f0e7d8"}, {"rust", "#b9653a"}}}},
      {"rock", {.label = "Rock wallaby", .about = "Orange boots, a white line down each side and a tail in rings.", .size = 0.52, .body = {{"head", 1.14}, {"muzzle", 0.72}, {"ears", 0.92}, {"legs", 0.9}, {"arms", 0.92}, {"bulk", 0.9}, {"tail", 1.08}, {"eyes", 1.12}, {"feet", 0.84}, {"fur", 0.3}}, .pattern = "rock", .colors = {{"coat", "#b0a08e"}, {"dark", "#54382b"}, {"light", "#f8f0e0"}, {"rust", "#d98a3c"}}}},
      {"tree", {.label = "Tree kangaroo", .about = "Went back up into the trees: long arms, short feet, a coat of chestnut and gold.", .size = 0.56, .body = {{"head", 1.12}, {"muzzle", 0.55}, {"ears", 0.3}, {"legs", 0.8}, {"arms", 1.42}, {"bulk", 1.08}, {"tail", 1.12}, {"eyes", 1.05}, {"feet", 0.74}, {"fur", 0.62}, {"trunk", 1.02}}, .pattern = "tree", .colors = {{"coat", "#8f4a28"}, {"dark", "#3f2519"}, {"light", "#ecc277"}, {"rust", "#c07a3a"}, {"earIn", "#d9a47a"}, {"nose", "#8a5a50"}}}},
      {"wallaroo", {.label = "Wallaroo", .about = "Shaggy, dark and thickset, from the rocky hills.", .size = 0.95, .body = {{"bulk", 1.22}, {"arms", 1.25}, {"legs", 0.92}, {"trunk", 0.96}, {"head", 1.06}, {"muzzle", 0.95}, {"ears", 0.92}, {"tail", 0.9}, {"fur", 1.0}}, .pattern = "plain", .colors = {{"coat", "#6d5648"}, {"dark", "#2f2624"}, {"light", "#b39c86"}, {"earIn", "#c29a88"}}}},
      {"albino", {.label = "White kangaroo", .about = "White from ear to tail, with rosy eyes. One in ten thousand.", .size = 0.96, .body = {{"bulk", 0.95}, {"arms", 0.95}}, .options = {{"pouch", "pouch"}}, .pattern = "red", .colors = {{"coat", "#f3ece1"}, {"dark", "#d8c6b8"}, {"light", "#fffaf2"}, {"rust", "#ecd9c6"}, {"eyes", "#c2485a"}, {"nose", "#dc9c98"}, {"earIn", "#f0b9b0"}, {"lips", "#a86a68"}, {"rim", "#c89088"}, {"mouth", "#c0686a"}}}},
      {"boxer", {.label = "Boxer", .about = "Old, proud and as broad as a door.", .size = 1.18, .body = {{"bulk", 1.3}, {"arms", 1.58}, {"head", 0.94}, {"muzzle", 1.12}, {"ears", 0.88}, {"trunk", 1.06}, {"tail", 1.06}, {"fur", 0.2}}, .colors = {{"coat", "#a9542f"}, {"dark", "#3d2620"}}}},
      {"joey", {.label = "Joey", .about = "Out of the pouch for the first time, all ears and feet.", .size = 0.42, .body = {{"head", 1.5}, {"legs", 0.92}, {"bulk", 0.86}, {"arms", 0.88}, {"muzzle", 0.42}, {"eyes", 1.25}, {"ears", 1.08}, {"tail", 0.84}, {"feet", 1.1}, {"trunk", 0.88}, {"fur", 0.35}}, .colors = {{"coat", "#c08258"}}}},
    },
    .skeleton = skeleton,
    .jawOpen = 6,
    .lidShut = 98,
    .flesh = flesh,
    .paint = paint,
    .parts = parts,
    .channels = {{"whisker", {"hair", "#e9dfd0", {}, false}}, {"eyeWhite", {"eye", "#241812"}}, {"lash", {"eye", "#2a1a14"}}},
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] - 0.02 && y > k.j("Head")[1] - 0.07 ? 2.2 : 1; },
    .manner = {.neck = 0, .head = 0, .tail = 0, .tailRun = 0, .wag = 0, .wagRate = 0.5, .graze = 62, .bow = 0.6},
    .gaits = {
      {"walk", {.time = 2.05, .stride = 1.95}},
      {"canter", {.time = 0.84, .stride = 4.4}},
      {"gallop", {.time = 0.78, .stride = 8.4}},
      {"stalk", {.time = 3.4, .stride = 1.25}},
    },
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_kangaroo() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::kangaroo());
}
}  // namespace fx
