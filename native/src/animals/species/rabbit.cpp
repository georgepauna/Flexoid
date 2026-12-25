#include "../clips/quadruped.h"
#include "../hoppers.h"
#include "../wear.h"

namespace fx::animals {

namespace {

using namespace hoppers;
using quadruped_clips::carried, quadruped_clips::graze, quadruped_clips::QUADRUPED;

/** A wild rabbit's bones as it sits, which is how it stands about: 1 unit = 40 cm. The knee is up at its elbow and the whole hind foot lies on the ground. */
const QuadJoints& JOINTS() {
  static const QuadJoints q{
    .body = {0.292, -0.02}, .loin = {0.3, -0.115}, .hips = {0.228, -0.215}, .chest = {0.245, 0.085},
    .neck = {{0.287, 0.134}, {0.319, 0.154}}, .head = {0.352, 0.168}, .jaw = {0.356, 0.222},
    .tail = {{0.165, -0.316}, {0.186, -0.354}, {0.216, -0.378}},
    .fore = {.x = 0.056, .foot = 0.05, .blade = {0.298, 0.052}, .shoulder = {0.21, 0.142}, .elbow = {0.142, 0.076}, .wrist = {0.05, 0.112}, .ball = {0.022, 0.134}},
    .hind = {.x = 0.088, .foot = 0.092, .hip = {0.215, -0.2}, .knee = {0.168, -0.005}, .hock = {0.04, -0.215}, .ball = {0.022, -0.02}},
    .eye = {0.05, 0.404, 0.249},
  };
  return q;
}
double headOf(const Traits& t) { return 1.32 * t.body["head"] * (1 + 0.18 * t.toon); }
/** Whether the ear on a side (1 the left) hangs. */
bool lopped(const Traits& t, int s) { return t.options["ears"] == "lop" || (t.options["ears"] == "half" && s < 0); }
/** The left ear's line, from its root in the skull to its tip, by the way it is worn; in head sizes, its length by the slider. */
List<V3> earLine(const Traits& t, const Kit::Local& h, bool lop) {
  const double e = t.body["ears"];
  if (lop) return {h(0.026, 0.08, 0.01), h(0.062, 0.088, 0.013), h(0.089, 0.06 - 0.012 * e, 0.018), h(0.094, 0.046 - 0.075 * e, 0.028), h(0.086, 0.036 - 0.15 * e, 0.036)};
  return {h(0.022, 0.082, 0.014), h(0.0265 + 0.004 * e, 0.096 + 0.045 * e, 0.012 - 0.012 * e), h(0.03 + 0.009 * e, 0.1 + 0.095 * e, 0.008 - 0.03 * e), h(0.034 + 0.011 * e, 0.1 + 0.148 * e, 0.0 - 0.054 * e), h(0.034 + 0.013 * e, 0.1 + 0.2 * e, -0.008 - 0.074 * e)};
}

V3 eyeAt(const Traits& t, const Kit::Local& h) { return h(0.0485, 0.05, 0.082 + 0.004 * t.body["muzzle"]); }

Skel skeleton(const Traits& t) {
  const double hs = headOf(t);
  const QuadJoints q = shaped(JOINTS(), {.legs = t.body["legs"], .trunk = t.body["trunk"], .tail = t.body["tail"], .head = hs, .wide = 0.55 + 0.45 * t.body["bulk"]});
  const Skel s = quadruped(q);
  const Kit::Local h{{0, q.head[0], q.head[1]}, hs};
  const V3 eye = eyeAt(t, h);
  Skel out;
  // (a back that folds and stretches like a spring has a joint more in the ribs and in the waist)
  for (int i = 0; i < int(s.names.size()); i++) {
    const Str& n = s.names[i];
    Str up = s.parent[i] < 0 ? Str() : s.names[s.parent[i]];
    if (n == "Chest" || n == "Hips") {
      const Str more = n == "Chest" ? "Ribs" : "Waist";
      out.bone(more, up, s.at[s.parent[i]].clone().lerp(s.at[i], 0.5).toArray());
      up = more;
    }
    out.bone(n, up, n == "LeftEye" || n == "LeftLid" ? eye : n == "RightEye" || n == "RightLid" ? V3{-eye[0], eye[1], eye[2]} : s.at[i].toArray());
  }
  for (int g : {1, -1}) {
    const Str side = g > 0 ? "Left" : "Right";
    const List<V3> line = earLine(t, h, lopped(t, g));
    out.bone(side + "Ear", "Head", {line[0][0] * g, line[0][1], line[0][2]});
    out.bone(side + "Ear2", side + "Ear", {line[2][0] * g, line[2][1], line[2][2]});
    out.bone(side + "Ear3", side + "Ear2", {line[3][0] * g, line[3][1], line[3][2]});
  }
  out.bone("Nose", "Head", h(0, 0.024, 0.128));
  out.legs = s.legs;
  // (the hock gives as much as the knee, or the long foot never leaves the ground)
  for (LegDef& l : out.legs) if (l.kind == "hind") l.fold = {1, 0.95};
  out.roles = s.roles;
  out.roles.front = {"Ribs", "Chest"};
  out.roles.back = {"Loin", "Waist", "Hips"};
  out.roles.ears = {"Ear", "Ear2", "Ear3"};
  return out;
}

/** Where the head is and how big, for the paint. */
struct Notes { double hs; Kit::Local h; const Flesh* flesh; double tip; V3 eye; List<V3> ear; double back, waist, sole; };

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const double w = k.b("bulk"), fur = k.b("fur"), hs = headOf(k.traits);
  const auto h = k.local("Head", hs);
  const double mz = k.b("muzzle"), hq = k.b("haunch"), ft = k.b("feet"), fat = 0.012 * fur, big = max(0, w - 1), pz = 0.12 + 0.032 * mz;
  const V3 eye = k.j("LeftEye");
  note(k.traits, Notes{.hs = hs, .h = h, .flesh = &f, .tip = pz, .eye = eye, .ear = earLine(k.traits, h, lopped(k.traits, 1)), .back = k.j("Loin")[1] + 0.04, .waist = k.j("Body")[2] - 0.01, .sole = k.j("LeftToe")[2] - 0.05});
  f.cell = 0.0112;
  const double by = k.j("Body")[1], bz = k.j("Body")[2], hy = k.j("Hips")[1], hz = k.j("Hips")[2], cy = k.j("Chest")[1], cz = k.j("Chest")[2], ly = k.j("Loin")[1], lz = k.j("Loin")[2], sy = k.j("LeftUpperArm")[1], sz = k.j("LeftUpperArm")[2], ty = k.j("Tail1")[1], tz = k.j("Tail1")[2];
  // the trunk: an egg with its big end behind, highest over the loin; what a fat one has lies on its hips
  f.tube({.part = "trunk", .bones = {"Hips", "Waist", "Loin", "Body", "Ribs", "Chest"}, .keys = {
    {.p = {0, ty + 0.012, tz + 0.052}, .r = {0.078 * w + fat, 0.076}},
    {.p = {0, hy - 0.012, hz - 0.018}, .r = {0.112 * w + fat + 0.02 * big, 0.124 + fat, 0.112 * w + fat}},
    {.p = {0, ly - 0.032, lz - 0.01}, .r = {0.122 * w + fat + 0.03 * big, 0.136 + fat, 0.125 * w + fat + 0.03 * big}},
    {.p = {0, by - 0.04, bz}, .r = {0.115 * w + fat + 0.02 * big, 0.124 + fat, 0.122 * w + fat + 0.03 * big}},
    {.p = {0, cy - 0.012, cz}, .r = {0.098 * w + fat, 0.102 + fat, 0.108 * w + fat}},
    {.p = {0, sy + 0.012, sz + 0.006}, .r = {0.066 * w + fat, 0.072, 0.074 * w + fat}},
  }, .k = 0.05});
  // the neck is all but gone in the fur of the breast
  const V3 n1 = k.j("Neck1"), n2 = k.j("Neck2");
  f.tube({.part = "neck", .bones = {"Chest", "Neck1", "Neck2", "Head"}, .keys = {
    {.p = {0, n1[1] - 0.062, n1[2] - 0.045}, .r = {0.084 * w + fat, 0.088}},
    {.p = {0, n2[1] - 0.028, n2[2] - 0.012}, .r = {0.073 * w + 1.4 * fat, 0.074 + fat, 0.082 + 1.6 * fat}},
    {.p = h(0, 0.028, 0.018), .r = {0.052 * hs, 0.052 * hs}},
  }, .k = 0.045});
  // the breast comes forward under the chin
  f.ball({.part = "neck", .at = {0, sy + 0.022, sz + 0.018}, .r = {0.07 * w + fat, 0.078 + fat, 0.062 + fat}, .k = 0.04});
  // (the dewlap of a big doe)
  if (big > 0.05) f.ball({.part = "neck", .at = {0, n1[1] - 0.06, n1[2] + 0.075}, .r = {0.085 * w, 0.045 + 0.03 * big, 0.05 + 0.04 * big}, .k = 0.025});

  // the head: an egg seen from the side, a high forehead that runs down in one bow to a blunt nose
  f.tube({.part = "head", .bones = {"Head"}, .keys = {
    {.p = h(0, 0.027, pz - 0.012), .r = {0.034 * hs, 0.033 * hs}},
    {.p = h(0, 0.041, 0.088), .r = {0.043 * hs, 0.049 * hs, 0.044 * hs}},
    {.p = h(0, 0.044, 0.05), .r = {0.055 * hs, 0.06 * hs, 0.055 * hs}},
    {.p = h(0, 0.036, 0.008), .r = {0.053 * hs, 0.055 * hs, 0.05 * hs}},
  }, .k = 0.026 * hs});
  f.tube({.part = "chin", .bones = {"Jaw"}, .keys = {
    {.p = h(0, -0.006, 0.055), .r = {0.036 * hs, 0.03 * hs}},
    {.p = h(0, -0.018, 0.1), .r = {0.028 * hs, 0.023 * hs}},
    {.p = h(0, -0.0205, pz - 0.004), .r = {0.0185 * hs, 0.0155 * hs}},
  }, .k = 0.018 * hs});
  f.both([&] {
    f.ball({.part = "cheek", .bone = "Head", .at = h(0.03, 0.007, 0.064), .r = {0.034 * hs + 0.5 * fat, 0.042 * hs + 0.5 * fat, 0.046 * hs}, .k = 0.024 * hs, .turn = {18, 0, 0}});
    // (what fills the hollow between the lip and the cheek)
    f.ball({.part = "head", .bone = "Head", .at = h(0.0215, 0.012, 0.1), .r = {0.0235 * hs, 0.026 * hs, 0.034 * hs}, .k = 0.022 * hs});
    // the two halves of the lip, that go up and down with every breath
    f.ball({.part = "lip", .bone = "Nose", .at = h(0.0165, 0.007, pz + 0.002), .r = {0.0225 * hs, 0.0225 * hs, 0.021 * hs}, .k = 0.01 * hs});
    f.ball({.part = "head", .bone = "Head", .at = h(0.041, 0.075, 0.07), .r = {0.02 * hs, 0.012 * hs, 0.03 * hs}, .k = 0.02 * hs, .turn = {16, 0, -24}});
    f.dig({.cut = "socket", .at = {eye[0] + 0.008 * hs, eye[1], eye[2] + 0.004 * hs}, .r = {0.02 * hs, 0.0225 * hs * k.b("eyes"), 0.0235 * hs * k.b("eyes")}, .k = 0.01 * hs});
  });
  f.crease({h(0, 0.018, pz + 0.026), h(0, 0.006, pz + 0.028), h(0, -0.012, pz + 0.02)}, 0.004 * hs, 0.009 * hs);
  f.mouth({.corner = h(0, -0.0065, 0.104), .tip = h(0, -0.0125, pz + 0.03), .open = 8, .gap = 0.0036 * hs});
  cutAs(f, "lips");

  f.both([&] {
    const V3 sh = k.j("LeftUpperArm"), el = k.j("LeftForearm"), wr = k.j("LeftHand"), ba = k.j("LeftPaw"), hp = k.j("LeftThigh"), kn = k.j("LeftShin"), ho = k.j("LeftFoot"), bt = k.j("LeftToe");
    const double thin = 0.65 + 0.35 * w + 0.16 * fur;
    f.limb("fore", 0.036, [&] {
      f.tube({.part = "foreleg", .bones = {"LeftBlade", "LeftUpperArm", "LeftForearm", "LeftHand", "LeftPaw"}, .keys = {
        {.p = {sh[0] * 0.8, sh[1] + 0.05, sh[2] - 0.05}, .r = {0.036 * w, 0.058}},
        {.p = {sh[0], sh[1] - 0.012, sh[2] - 0.034}, .r = {0.036 * w, 0.05}},
        {.p = {el[0], el[1] + 0.0, el[2] + 0.018}, .r = {0.0295 * thin, 0.036}},
        {.p = {el[0], (el[1] + wr[1]) / 2 - 0.012, (el[2] + wr[2]) / 2 + 0.01}, .r = {0.0235 * thin, 0.026}},
        {.p = {wr[0], wr[1], wr[2] + 0.002}, .r = {0.021 * thin, 0.0225}},
        {.p = {ba[0], ba[1] + 0.012, ba[2] - 0.004}, .r = {0.0225 * thin, 0.019}},
      }, .k = 0.018, .side = {1, 0, 0}});
      f.ball({.part = "paw", .bone = "LeftPaw", .at = {ba[0], ba[1] - 0.001, ba[2] + 0.004}, .r = {0.026 * thin, 0.019, 0.03}, .k = 0.012});
      for (const auto& [dx, dz] : {V2{-0.017, 0.02}, V2{-0.0058, 0.029}, V2{0.0058, 0.029}, V2{0.017, 0.02}}) f.ball({.part = "paw", .bone = "LeftPaw", .at = {ba[0] + dx * thin, ba[1] - 0.006, ba[2] + dz}, .r = {0.008 * thin, 0.0125, 0.0145}, .k = 0.003});
    });
    f.limb("hind", 0.034, [&] {
      // the haunch: a wheel as big as the chest, on the thigh
      f.ball({.part = "haunch", .bone = "LeftThigh", .at = {hp[0] + 0.004, lerp(hp[1], kn[1], 0.5) - 0.022 * hq, lerp(hp[2], kn[2], 0.5) + 0.004}, .r = {0.066 * w * (0.7 + 0.3 * hq) + 0.6 * fat, 0.112 * hq + 0.5 * fat, 0.138 * hq}, .k = 0.03, .turn = {14, 0, 0}});
      f.tube({.part = "hindleg", .bones = {"LeftThigh", "LeftShin", "LeftFoot"}, .keys = {
        {.p = {hp[0] * 0.82, hp[1] - 0.004, hp[2] + 0.02}, .r = {0.05 * w, 0.072 * hq}},
        {.p = {kn[0], lerp(hp[1], kn[1], 0.6), lerp(hp[2], kn[2], 0.6)}, .r = {0.05 * w, 0.07 * hq}},
        {.p = {kn[0], kn[1] - 0.014, kn[2] - 0.028}, .r = {0.042 * w, 0.05}},
        {.p = {lerp(kn[0], ho[0], 0.55), lerp(kn[1], ho[1], 0.55), lerp(kn[2], ho[2], 0.55)}, .r = {0.032 * thin, 0.036}},
        {.p = {ho[0], ho[1] + 0.006, ho[2] + 0.004}, .r = {0.024 * thin, 0.026}},
      }, .k = 0.018, .side = {1, 0, 0}});
      // the long foot, on its sole from the heel to the toes
      f.tube({.part = "foot", .bones = {"LeftFoot", "LeftToe"}, .keys = {
        {.p = {ho[0], ho[1] - 0.007, ho[2] - 0.006}, .r = {0.023 * thin, 0.03, 0.029}},
        {.p = {lerp(ho[0], bt[0], 0.4), 0.03, lerp(ho[2], bt[2], 0.4)}, .r = {0.0245 * thin * ft, 0.027}},
        {.p = {bt[0], 0.029, bt[2]}, .r = {0.03 * thin * ft, 0.026}},
        {.p = {bt[0], 0.024, bt[2] + 0.032 * ft}, .r = {0.032 * thin * ft, 0.021}},
      }, .k = 0.014, .side = {1, 0, 0}});
      for (const auto& [dx, dz] : {V2{-0.024, 0.043}, V2{-0.0085, 0.058}, V2{0.0085, 0.056}, V2{0.0245, 0.038}}) f.ball({.part = "toes", .bone = "LeftToe", .at = {bt[0] + dx * thin * ft, 0.0175, bt[2] + dz * ft}, .r = {0.0098 * thin * ft, 0.0165, 0.021 * ft}, .k = 0.0035});
    });
    // where the haunch lies on the flank, the shoulder on the ribs
    f.crease({{hp[0] - 0.01, hp[1] + 0.105 * hq, hp[2] + 0.03}, {kn[0] + 0.02, kn[1] + 0.1 * hq, kn[2] - 0.02}, {kn[0] + 0.028, kn[1] + 0.015, kn[2] + 0.044 * hq}, {kn[0] + 0.01, kn[1] - 0.07 * hq, kn[2] + 0.03}}, 0.01, 0.0065);
    f.crease({{sh[0], sh[1] + 0.09, sh[2] - 0.09}, {sh[0] + 0.03, sh[1] + 0.02, sh[2] - 0.09}, {el[0] + 0.03, el[1] + 0.01, el[2] - 0.03}}, 0.011, 0.006);
  });
  // the tail: a stalk under its cotton
  const V3 t1 = k.j("Tail1"), t2 = k.j("Tail2");
  const double tl = k.b("tail");
  f.limb("tail", 0.014, [&] { return f.tube({.part = "tail", .bones = {"Hips", "Tail1", "Tail2"}, .keys = {
    {.p = {0, t1[1] + 0.004, t1[2] + 0.02}, .r = 0.026},
    {.p = t2, .r = {0.032 * tl, 0.03 * tl}},
    {.p = {0, t2[1] + 0.036 * tl, t2[2] - 0.022 * tl}, .r = {0.03 * tl, 0.026 * tl}},
  }, .k = 0.02}); });
  f.finer('y', 0, 0.045, 1.8);
  f.finer('y', h(0, -0.036, 0)[1], h(0, 0.085, 0)[1], 1.7);
  f.finer('z', h(0, 0, 0.09)[2], h(0, 0, pz + 0.03)[2], 1.9);
}

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Notes& N = noted<Notes>(t);
  const V3 o = N.h(0, 0, 0);
  const Str& pat = t.pattern;
  const double hs = N.hs, pz = N.tip, u = abs(p.x) / hs, v = (p.y - o[1]) / hs, z = (p.z - o[2]) / hs;
  const bool fore = p.part == "foreleg" || p.part == "paw", foot = p.part == "foot" || p.part == "toes", hind = foot || p.part == "hindleg" || p.part == "haunch", head = p.part == "head" || p.part == "cheek" || p.part == "lip" || p.part == "chin", trunk = p.part == "trunk" || p.part == "neck";
  const double wild = (noise(p.x, p.y, p.z, 0.026, t.seed) - 0.5) * 2, fine = (noise(p.x, p.y, p.z, 0.009, t.seed + 3) - 0.5) * 2;
  const V3& E = N.eye;
  const double eyeD = hypot(abs(p.x) - E[0], (p.y - E[1]) * 1.05, p.z - E[2]) / (hs * t.body["eyes"]);
  // (an ear by how far along it a place is, whichever way it is worn)
  const bool isEar = p.on == "ear" || p.on == "earIn";
  double at = 0;
  if (isEar) {
    double m = 9, run = 0, all = 0;
    const double ax = abs(p.x);
    for (size_t i = 1; i < N.ear.size(); i++) {
      const V3 &a = N.ear[i - 1], &b = N.ear[i];
      const double dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l2 = pow(dx, 2) + pow(dy, 2) + pow(dz, 2), l = sqrt(l2), w = clamp(((ax - a[0]) * dx + (p.y - a[1]) * dy + (p.z - a[2]) * dz) / l2, 0, 1), e = hypot(ax - a[0] - dx * w, p.y - a[1] - dy * w, p.z - a[2] - dz * w);
      if (e < m) m = e, at = all + w * l;
      all += l;
      run = all;
    }
    at /= run;
  }
  p.set(c["coat"]);
  const bool grey = pat == "wild" || pat == "hare";
  const double nape = p.part == "neck" ? 0.6 * p.ny - 0.8 * p.nz : 0, low = p.part == "neck" ? 1 - edge(nape + 0.2 * wild, -0.42, 0.1) : trunk ? p.under(-34 + 16 * wild + 14 * jag(p, 0.05, t.seed), 5) : 0;
  if (grey) {
    // ticked with black over the back, rust on the nape and down the legs, white under it
    if (trunk || p.part == "haunch") p.mix(c["dark"], 0.36 * edge(p.y + 0.02 * wild, N.back, 0.06)).mix(c["dark"], 0.4 * edge(fine + 0.3 * wild, 0.55, 0.25));
    if (p.part == "neck") p.mix(c["rust"], 0.8 * edge(nape + 0.2 * wild, 0.35, 0.2) * (1 - edge(p.s, 0.8, 0.1))).mix(c["rust"], 0.4 * (1 - edge(nape + 0.2 * wild, -0.1, 0.2)));
    if (pat == "hare" && (hind || trunk)) p.mix(c["rust"], 0.55 * (1 - edge(p.y, N.back - 0.06, 0.12)));
    if (fore) p.mix(c["rust"], 0.6 * edge(p.s + 0.1 * wild, 0.36, 0.1));
    if (hind && !foot) p.mix(c["rust"], 0.35 * edge(p.y + 0.02 * wild, 0.06, 0.05) * (1 - edge(p.y, 0.17, 0.08)));
    if (foot) p.mix(c["light"], 0.45 * edge(p.ny, 0.2, 0.3));
  }
  if (grey || pat == "plain") {
    const double k = pat == "plain" ? 0.4 : 0.92;
    p.mix(c["light"], k * low);
    if ((fore || (hind && !foot)) && p.nx * p.side < -0.4) p.mix(c["light"], 0.7 * k);
    if (head) p.mix(c["light"], k * max((1 - edge(v + 0.005 * wild, p.part == "cheek" ? -0.018 : -0.008, 0.007)), 0.85 * (1 - edge(eyeD + 0.0015 * wild, 0.0305, 0.004)), 0.5 * (1 - edge(hypot(u, (v - 0.008) * 1.2, z - pz - 0.005) + 0.003 * wild, 0.034, 0.008))));
    if (grey && head) p.mix(c["dark"], 0.35 * edge(v + 0.01 * wild, 0.07, 0.02) * (1 - edge(u, 0.03, 0.015)));
  }
  if (pat == "dutch") {
    // white before the last rib, and a wedge of it up the face; the hind feet dipped in it
    const double saddle = trunk ? 1 - edge(p.z + 0.012 * wild, N.waist, 0.006) : p.part == "haunch" || p.part == "hindleg" ? 1 : foot ? 1 - edge(p.z + 0.008 * wild, N.sole, 0.006) : p.part == "tail" ? 1 : 0;
    const double blaze = edge(u + 0.002 * wild, clamp(0.03 - 0.3 * (v - 0.02) - 0.1 * max(0, 0.1 - z), 0.0035, 0.034), 0.003), mask = head || (p.part == "neck" && p.s > 0.9) ? blaze * edge(z * 0.35 + v * 1.0 + 0.003 * wild, z > pz - 0.018 ? 9 : 0.018, 0.005) : 0;
    p.set(c["light"]).mix(c["coat"], max(saddle, mask, isEar ? 1 : 0));
  }
  if (pat == "spotted") {
    p.set(c["light"]);
    const double spine = p.part == "trunk" ? edge(p.round + 9 * wild, 77, 5) : edge(nape + 0.1 * wild, 0.86, 0.06), s = trunk || hind ? spots(p, 0.082, 0.36 * edge(N.waist + 0.1 - p.z, 0, 0.14), t.seed + 5, 0.05) * (foot || p.y < 0.07 ? 0 : 1) : 0;
    // a butterfly over the nose, rings round the eyes, a spot on each cheek
    const double fly = head ? max(1 - edge(hypot((u - 0.021) * 1.0, v - 0.014, (z - pz + 0.004) * 0.9) + 0.002 * wild, 0.0175, 0.003), 1 - edge(hypot(u * 1.6, (v - 0.036) * 0.8, z - pz + 0.012) + 0.002 * wild, 0.015, 0.003)) : 0, ring = head ? 1 - edge(eyeD + 0.002 * wild, 0.0315, 0.003) : 0, dot = head ? 1 - edge(hypot(v + 0.004, z - 0.05) + 0.002 * wild, u > 0.03 ? 0.0095 : 0, 0.002) : 0;
    p.mix(c["coat"], max(spine, s, fly, ring, dot, isEar ? 1 : 0, p.part == "tail" ? edge(p.nz, 0.1, 0.2) : 0));
  }
  if (pat == "points") {
    const double nose = head ? 1 - edge(hypot(u * 0.95, (v - 0.018) * 0.8, z - pz - 0.006) + 0.003 * wild, 0.04, 0.012) : 0, legs = fore ? edge(p.s + (p.part == "paw" ? 1 : 0) + 0.05 * wild, 0.68, 0.12) : foot ? edge(p.z + 0.015 * wild, N.sole - 0.1, 0.06) : 0;
    p.set(c["light"]).mix(c["coat"], max(nose, legs, isEar ? 1 : 0, p.part == "tail" ? 1 : 0));
  }
  if (pat == "snow") p.mix(c["dark"], 0.1 * edge(p.y + 0.03 * wild, N.back, 0.06)).mix(c["dark"], head ? 0.55 * (1 - edge(eyeD + 0.0015 * wild, 0.0285, 0.003)) : 0);
  if (p.part == "tail" && (grey || pat == "snow" || pat == "plain")) p.mix(c["dark"], grey ? 0.85 : 0).mix(c["light"], 1 - edge(p.nz * 0.8 + 0.4 * p.ny + 0.15 * wild, 0.16, 0.08));

  if (t.options["white"] != "none" && pat != "dutch" && !isEar) p.mix(c["light"], max(t.options["white"] == "blaze" && head ? 1 - edge(u + 0.002 * wild, z > pz - 0.03 ? 0.022 : 0.012, 0.003) : 0, fore ? 1 - edge(p.y + 0.012 * wild, 0.07, 0.006) : foot ? edge(p.z + 0.012 * wild, N.sole - 0.03, 0.006) : 0));
  if (isEar) {
    const double tipped = pat == "hare" || pat == "snow" ? edge(at + 0.02 * wild, 0.8, 0.03) : grey ? 0.45 * edge(at + 0.03 * wild, 0.86, 0.06) : 0;
    if (p.on == "ear") p.mix(c["dark"], grey ? 0.25 : 0).mix(c["dark"], tipped);
    else p.set(c["earIn"]).tone(0.9 + 0.12 * at).mix(c["light"], 0.3 * edge(at + 0.08 * fine, 0.72, 0.3)).mix(c["dark"], 0.9 * tipped);
  }
  if (head && p.on.empty()) {
    // the split of the lip, and the lips: dark along both edges, red behind them and ever darker down the throat
    const double f = z - 0.104, off = abs(v + 0.0065 + (0.006 * f) / (pz - 0.074)), d = f < 0 ? hypot(off, f) - 0.0018 : off - 0.0018 - 0.07 * f, deep = p.cut == "lips" || d < 0.0025 ? -N.flesh->at(p.x, p.y, p.z) / hs : 0;
    p.mix(c["lips"], 0.9 * max(1 - edge(d, 0.0032, 0.0008), edge(deep, 0.0022, 0.001), z > pz + 0.006 && v < 0.017 && v > -0.012 ? 1 - edge(u, 0.0022, 0.0014) : 0));
    if (deep > 0) p.mix(c["mouth"], edge(deep, 0.0075, 0.002)).tone(1 - 0.6 * edge(deep, 0.03, 0.02));
    if (p.part == "lip") for (const auto& [y, q] : {V2{0.012, 0.0}, V2{0.006, 0.0045}, V2{0.0, 0.0}}) p.mix(c["dark"], 0.7 * (1 - edge(hypot(u - 0.0245 - q, v - y), 0.0015, 0.001)));
  }
  if (p.on == "lid") p.mix(c["dark"], pat == "wild" || pat == "hare" ? 0.25 : 0.12);
  // (the pen leaves alone what has no way to go along)
  if (p.on.empty() && (p.part == "lip" || p.part == "paw" || p.part == "toes" || p.part == "cheek" || (p.part == "trunk" && (p.s > 0.97 || p.s < 0.03)))) p.on = "skin";
}

/** The same locks going another way, `more` times as long. */
ShagOptions going(ShagOptions o, const Fn<Vec3(const Vec3& p, const Vec3& n)>& way, double more = 1) { o.way = way, o.len *= more; return o; }
/** The wool of an angora: long locks from the brow to the tail, that part along the back and hang to the ground, and a mop over the eyes. */
void wool(Kit& k, double fur, double long_, const Kit::Local& h, double hs) {
  const double top = h(0, 0.085, 0)[1], brow = h(0, 0, 0.085)[2];
  k.shag([](const ShagAt& q) { return q.part == "trunk" || q.part == "neck" || q.part == "haunch" ? 0.9 : (q.part == "hindleg" || q.part == "foreleg") && q.y > 0.05 ? 0.7 : 0; },
    {.len = 0.062 * fur, .wide = 0.017, .thick = 0.42, .droop = 0.25, .points = 3, .gap = 0.027, .rise = 0.34, .way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.8, -0.75, -0.45 + 0.5 * n.z); }, .vary = 0.8});
  k.shag([](const ShagAt& q) { return q.part == "cheek" && q.n.z < 0.6 ? 0.9 : 0; },
    {.len = 0.045 * fur, .wide = 0.017, .thick = 0.42, .droop = 0.25, .points = 3, .gap = 0.027, .rise = 0.34, .seed = 3, .way = [](const Vec3& p) { return Vec3(sign(p.x) * 0.7, -0.7, -0.3); }, .vary = 0.8});
  k.shag([&](const ShagAt& q) { return q.part == "head" && q.y > top - 0.03 * hs && q.z < brow ? 0.9 * min(1.0, long_ * 2) : 0; },
    {.len = 0.034 * fur, .wide = 0.012, .thick = 0.42, .droop = 0.25, .points = 3, .gap = 0.018, .rise = 0.75, .seed = 5, .way = [](const Vec3& p) { return Vec3(p.x * 6, 0.6, 1); }, .vary = 0.8});
  k.shag([](const ShagAt& q) { return q.part == "foot" && q.n.y > -0.2 ? 0.7 : 0; },
    {.len = 0.03 * fur, .wide = 0.011, .thick = 0.42, .droop = 0.25, .points = 3, .gap = 0.018, .rise = 0.34, .seed = 6, .way = [](const Vec3&, const Vec3& n) { return Vec3(n.x, -0.4, 0.5); }, .vary = 0.8});
}
void parts(Kit& k) {
  const Notes& N = noted<Notes>(k.traits);
  const double hs = N.hs;
  const Kit::Local& h = N.h;
  const double  pz = N.tip, ey = k.b("eyes"), e = k.b("ears");
  const Skin head = k.on("Head");
  const double fur = k.b("fur"), tl = k.b("tail");
  eyes(k, {.at = k.j("LeftEye"), .r = 0.0215 * ey * hs, .dir = {1, 0.1, 0.5}, .iris = 0.98, .pupil = 0.56, .lid = 14, .slant = -4, .rim = 0.2, .glint = 0.3, .lash = 0.07});
  // (the ears one by one: a half-lopped pair has one of each)
  k.sides([&](int s, const Str& side) {
    const bool lop = lopped(k.traits, s);
    k.ear({.line = earLine(k.traits, h, lop), .face = lop ? V3{-1, -0.1, 0.35} : V3{0.55, 0.05, 1}, .wide = [&](double v) { return hs * (0.5 + 0.5 * min(1.25, e)) * (lop ? 1.25 : 1) * (0.0135 + 0.021 * pow(sin(PI * pow(clamp(v, 0, 1), 0.72)), 0.8)) * (v > 0.86 ? sqrt(max(0.004, 1 - pow((v - 0.86) / 0.14, 2))) : 1); }, .cup = lop ? 0.5 : 0.8, .thick = 0.007 * hs, .bones = List<Str>{"Ear", "Ear2", "Ear3"}, .rows = 16}, side);
  });
  k.bead("nose", h(0, 0.0225, pz + 0.0205), {0.0115 * hs, 0.0072 * hs, 0.0085 * hs}, k.on("Nose"), {.rows = 10, .cols = 16, .warp = [&](Vec3& p) { p.x *= 0.62 + 0.42 * p.y; if (p.z > 0) p.z -= 0.45 * exp(-pow((abs(p.x) - 0.5) / 0.2, 2) - pow((p.y + 0.1) / 0.35, 2)); }});
  // the front teeth, that show under the split of the lip
  for (int s : {1, -1}) k.bead("tooth", h(0.0045 * s, -0.0095, pz + 0.0135), {0.0043 * hs, 0.0105 * hs, 0.003 * hs}, head, {.rows = 6, .cols = 8, .warp = [&](Vec3& p) { p.y = p.y < 0 ? max(-0.82, p.y) : p.y; }});
  for (int s : {1, -1}) k.bead("tooth", h(0.0038 * s, -0.0195, pz + 0.01), {0.0036 * hs, 0.007 * hs, 0.0028 * hs}, k.on("Jaw"), {.rows = 5, .cols = 7});
  k.cord("tongue", {h(0, -0.0135, 0.1), h(0, -0.0135, pz - 0.01), h(0, -0.0145, pz + 0.004)}, Girth(0.0028 * hs, 0.009 * hs), k.on("Jaw"));
  whiskers(k, h, hs, {0.034, 0.006, pz + 0.004}, {{0.007, 0.36, 0.085}, {0.001, 0.08, 0.095}, {-0.005, -0.22, 0.08}});
  // the cotton of the tail
  k.shag([&](const ShagAt& q) { return q.part == "tail" && q.s > 0.3 ? 1 : 0; }, {.len = 0.034 * tl + 0.012 * fur, .wide = 0.0115, .thick = 0.55, .droop = 0.05, .points = 3, .gap = 0.0145, .rise = 0.72});
  if (fur > 1.4) k.sides([&](int s, const Str& side) {
    const Skin skin = k.on(side + "Ear3");
    for (int i = 0; i < 9; i++) {
      const V3& a = N.ear[i % 3 == 0 ? 3 : 4];
      const double q = (i / 9.0) * 6.28;
      k.lock({(a[0] + cos(q) * 0.006) * s, a[1] - 0.012 * (i % 3), a[2]}, {(cos(q) * 0.7 + 0.2) * s, 0.75, sin(q) * 0.6}, {.len = 0.026 * fur, .wide = 0.0085, .thick = 0.5, .droop = 0.35, .skin = skin, .points = 3});
    }
  });
  if (fur > 0.1) {
    const ShagOptions o{.len = 0.022 + 0.034 * fur, .wide = 0.0095 + 0.0042 * fur, .thick = 0.32, .droop = 0.12, .points = fur > 0.8 ? 3 : 4, .gap = 0.021 + 0.004 * fur, .rise = 0.14 + 0.1 * min(1.0, fur)};
    const double long_ = max(0.0, fur - 0.6), heel = k.j("LeftFoot")[2] + 0.03, jowl = h(0, 0.03, 0)[1];
    k.shag([&](const ShagAt& q) { return q.part == "cheek" && q.n.z < 0.35 && abs(q.n.x) > 0.3 && q.y < jowl ? 0.85 : 0; }, going(o, [](const Vec3& p) { return Vec3(sign(p.x) * 0.4, -0.8, -0.8); }));
    k.shag([](const ShagAt& q) { return q.part == "neck" && q.n.z * 0.8 - q.n.y * 0.6 > 0.25 && q.s < 0.8 ? 0.85 : q.part == "trunk" && q.s > 0.93 && q.n.y < 0.4 ? 0.7 : 0; }, going(o, [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.35, -1, 0.1); }, 1.25));
    k.shag([&](const ShagAt& q) { return q.part == "haunch" && q.n.z < -0.35 && q.y < 0.2 ? 0.8 : q.part == "foot" && q.z < heel && q.n.z < 0 ? 0.7 : q.part == "trunk" && q.s < 0.14 ? 0.55 : 0; }, going(o, [] { return Vec3(0, -1, -0.35); }));
    k.shag([](const ShagAt& q) { return q.part == "trunk" && q.round < -52 && q.s > 0.3 ? 0.7 : 0; }, going(o, [] { return Vec3(0, -0.5, -1); }));
    if (long_ > 0) wool(k, fur, long_, h, hs);
  }
}

// ---- how it goes about --------------------------------------------------------------------------------------------------------------------------------
using A = ClipContext;
/** A foot, and a number of its own. */
struct Foot { Str id; double d; };
/** Places on the head as it is modelled, in head sizes from its joint. */
Kit::Local onHead(const APose& p) { return {p.skel.j("Head"), p.skel.j("LeftEye")[0] / 0.0485}; }
/** A forepaw brought to a place on the head, `k` of the way from where it is; `off` leg lengths to its own outside of it. */
void toFace(APose& p, std::string_view id, const V3& at, double k, double curl = 30, double off = 0) {
  const int s = id == "FL" ? 1 : -1;
  Vec3 q = point(p, "Head", onHead(p)(at[0] * s, at[1], at[2]));
  q.x += off * s * legOf(p.skel);
  // (a head as big as its body is bent down to arms as short as that)
  put(p, id, q, k);
  within(p, id);
  p.leg(id, {.flat = min(p.legs[id].flat, 1 - ramp(k, 0, 0.4)), .curl = curl * k});
}
/** One fold of a hop: both its long hind feet, and the paws one after the other. `h` is how high it flies between the push and the paws. */
struct Hop {
  double stride = 0, fore = 0, hind = 0, land = 0, lag = 0;
  V2 mid{}, lift{};
  double out = 0, roll = 0.45, trail = 0, tuck = 0, near = 1;
};
void hop(APose& p, double u, const Hop& o, double way = 1) {
  for (const Str id : {"FL", "FR"}) {
    const Step s = step(u, id == "FL" ? 0 : o.lag, o.fore);
    LegPose& g = p.legs[id];
    g.ahead += way * s.way * o.stride * o.fore * 0.5 * o.near + o.mid[0];
    if (s.on >= 0) g.tip = 34 * smoothstep(0.6, 1, s.on);
    else {
      const double v = s.air;
      g.up += o.lift[0] * pow(sin(PI * pow(v, 0.8)), 1.2);
      g.flat = 1 - smoothstep(0, 0.25, v) * (1 - smoothstep(0.75, 1, v));
      g.tip = 34 * (1 - smoothstep(0, 0.3, v));
      g.flex = 40 * sin(PI * v);
      g.curl = 50 * sin(PI * pow(v, 0.6));
    }
  }
  for (const auto& [id, d] : {Foot{"HL", 0}, Foot{"HR", 0.015}}) { Step s = step(u, o.land + d, o.hind); s.way *= way; sole(p, id, s, {.half = o.stride * o.hind * 0.5, .mid = o.mid[1], .lift = o.lift[1], .out = o.out, .roll = o.roll, .tuck = o.tuck, .curl = 24, .trail = o.trail}); }
}
/** A bound: `fly` of the stride it is stretched out in the air. */
struct Bound { double fly = 0, arch = 0, pitch = 0, hind = 0, fore = 0, deep = 0, roll = 0, trail = 0; V2 lift{}; };
constexpr Bound run{.fly = 0.36, .arch = 38, .pitch = 13, .hind = 0.22, .fore = 0.1, .deep = -0.02, .roll = 0.08, .trail = 1, .lift = {0.35, 0.27}};
/** At speed: thrown off the hind feet, long in the air, down on the paws, and the back bent double until the hind feet are down ahead of them. */
void bound(APose& p, double u, const A& a, const Gait& g, Bound o) {
  // (one the size of a fist takes a stride in no time: it does less with every joint)
  const double m = clamp(a.leg / 0.062, 0.4, 1);
  o.arch *= m, o.pitch *= m, o.trail *= m, o.lift = {o.lift[0] * m, o.lift[1] * m};
  const double off = 1 - o.fly, land = off - o.hind, h = riseOf(g.time, o.fly), v = (4 * h) / o.fly, v1 = (u - off) / o.fly;
  hop(p, u, {.stride = g.stride, .fore = o.fore, .hind = o.hind, .land = land, .lag = 0.09, .mid = {-0.1, -0.55}, .lift = o.lift, .out = 0.16, .roll = o.roll, .trail = o.trail, .tuck = -12, .near = 0.45 + 0.55 * m});
  // (stretched out in the air: the paws are held out before it until they are wanted)
  const double out = pulse(u, off + 0.5 * o.fly, 0.3);
  p.shift("F", {.up = 0.9 * o.trail * out, .ahead = 0.75 * o.trail * out});
  p.y += 0.19 + 0.16 * pulse(u, land - 0.06, 0.34) - 0.06 * pulse(u, 0.03, 0.2) + (u > off ? 4 * h * v1 * (1 - v1) : path(u, {{0, 0, -v}, {land * 0.42, -0.5 * o.deep, 0}, {land * 0.9, -0.12, 0}, {land + o.hind * 0.42, -o.deep, 0}, {off, 0, v}}));
  // (it is thrown up before about its hips, which stay high over the feet that push)
  tilt(p, o.pitch * cos(TAU * (u - off - 0.02)) - 0.2 * o.pitch);
  const double bent = 0.2 * o.arch + o.arch * cos(TAU * (u - land - 0.02));
  p.spine({.arch = bent});
  p.hips(0.25 * bent);
  lean(p, 18);
  within(p, "H");
}
/** The slow hop: the paws go out ahead one after the other, then the hips are lifted after them. */
void lollop(APose& p, double u, const Gait& g, double much = 1, double way = 1) {
  const double st = g.stride * much;
  hop(p, u, {.stride = st, .fore = 0.62, .hind = 0.6, .land = 0.47, .lag = 0.07, .mid = {-0.17, 0.32 * much}, .lift = {0.26 * much, 0.24 * much}, .out = 0.1}, way);
  // (nought is the paws down: until 0.47 the hips are in the air, after 0.62 the paws)
  const double hips = hold(u, 0.0, 0.2, 0.25, 0.47), chest = hold(u, 0.62, 0.8, 0.85, 1);
  p.y += 0.16 * much * hips + 0.05 * much * chest + 0.12 * much * pulse(u, 0.02, 0.16) - 0.05;
  p.up += much * (-11 * hips + 13 * chest);
  p.z += 0.3 * much * way * wave(u - 0.9);
  p.spine({.arch = much * (30 * pulse(u, 0.44, 0.3) - 16 * pulse(u, 0.96, 0.22))});
  lean(p);
}
/** What is never still: a nose that goes up and down in bursts, and a whisker of an ear. Laid under every clip. */
AnimalClip alive(const AnimalClip& c) {
  const bool timed = !c.length.isGait();
  const double len = timed ? c.length.seconds : 1, n = max(1.0, round(len * 3.4)), bursts = max(1.0, round(len / 2.6));
  return c.with({.fn = [was = c.fn, timed, len, n, bursts](APose& p, double t, double u, const A& a) {
    was(p, t, u, a);
    const double k = timed ? 0.35 + 0.65 * smoothstep(-0.2, 0.5, wave((t / len) * bursts)) : 0.5;
    p.turn("Nose", -9 * k * max(0.0, wave((t / len) * n)) + 4 * k * max(0.0, -wave((t / len) * n)));
  }});
}
/** Sitting up on its heels, `k` of the way: the trunk `deg` up about the hips, which come forward over the feet; the forepaws are left to who calls. */
void heels(APose& p, double k, double deg = 52, double high = 0) {
  tilt(p, deg * k);
  p.z += 0.42 * k * (deg / 52);
  p.y += (high - 0.06) * k;
  p.hips(18 * k);
  p.spine({.arch = 10 * k});
  p.neck({.up = -0.34 * deg * k}).head({.up = -0.42 * deg * k});
  p.leg("H", {.out = 0.06 * k, .lay = 1 - ramp(high, 0.35, 1.4) * k});
}
/** The paws hanging before the breast of one that sits up. */
struct Hang { double up = 0, ahead = 0, out = -0.05; };
void dangle(APose& p, double k, const Hang& o = {}, double left = 0, double right = 0) {
  if (k > 0.02) for (const auto& [id, d] : {Foot{"FL", left}, Foot{"FR", right}}) {
    LegPose& g = p.legs[id];
    const LegPose was = g;
    arm(p, id, {.out = o.out, .up = 0.12 + o.up + d, .ahead = 0.32 + o.ahead, .curl = 62});
    g.up = lerp(was.up, g.up, k);
    g.ahead = lerp(was.ahead, g.ahead, k);
    g.out = lerp(was.out, g.out, k);
    g.flat = 1 - ramp(k, 0, 0.4);
    g.curl *= k;
  }
}
/** Lying like a loaf, everything folded away under it. */
void loaf(APose& p, double k) {
  const double d = ramp(k, 0, 1);
  p.lie = d;
  p.sink = 0.02 * d;
  p.up += 2 * d;
  p.leg("H", {.out = 0.06 * d, .ahead = 0.1 * d, .lay = 1});
  p.leg("F", {.out = -0.06 * d, .up = 0.02 * d, .ahead = 0.42 * d, .lay = d});
}
/** Thrown on its side, legs out, the pale belly to be seen: `k` of the way over (to its right). */
void side(APose& p, double k, double u = 0) {
  const double w = p.skel.j("LeftThigh")[0], wide = w + 0.075 * (w / 0.0396 - 1.22), by = p.skel.j("Hips")[1], bz = p.skel.j("Hips")[2], cx = p.skel.j("LeftUpperArm")[0], cz = p.skel.j("LeftUpperArm")[2], f = ramp(k, 0.15, 0.9), s = wave(u);
  p.roll += 78 * k;
  p.spine({.left = -12 * k, .twist = -14 * k});
  settle(p, ramp(k, 0, 0.75), {{"Hips", {-wide, by - 0.05, bz + 0.1}}, {"Loin", {-0.76 * wide, by + 0.02, bz + 0.1}}, {"Chest", {-cx - 0.04, by + 0.02, cz - 0.03}}}, -0.02);
  for (const auto& [id, at] : {Low{"HL", {w, by - 0.23 + 0.01 * s, bz + 0.3}}, Low{"HR", {-w, by - 0.26, bz + 0.17}}}) {
    put(p, id, point(p, "Hips", at), f);
    p.leg(id, {.up = max(0.3 * f * (1 - f) + 0.02, p.legs[id].up), .flat = 1 - f, .lay = 1 - f});
  }
  arm(p, "FL", {.up = -0.1 * f, .ahead = 0.5 * f + 0.04 * s});
  arm(p, "FR", {.up = 0.1 * f, .ahead = 0.3 * f});
  for (const Str id : {"FL", "FR"}) p.legs[id].up = max(p.legs[id].up, 1.1 * k * (1 - k) + 0.02), within(p, id);
}
/** Boxing and washing need the paws in the air; a hare with its ears laid back means it. */
void back(APose& p, double k, double u = 0) { ear(p, 'L', {.back = 62 * k + 3 * wave(u), .bend = 14 * k}), ear(p, 'R', {.back = 58 * k + 3 * wave(u + 0.3), .bend = 18 * k}); }
/** The feet of a leap: on the ground until it is off, drawn after it in the air, and put out before it comes down; `reach` leg lengths the hind feet are left behind. */
void fly(APose& p, double t, double y, const Leap& o, double reach, double kick = 0) {
  const double T = o.on - o.off, v = clamp((t - o.off) / T, 0, 1), air = hold(t, o.off - 0.02, o.off + 0.18 * T, o.on - 0.25 * T, o.on), h = max(0, y) * (t > o.off && t < o.on ? 1 : 0);
  // (the paws are off first and down first)
  const double early = hold(t, o.off - 0.16, o.off, o.on - 0.1, o.on - 0.02);
  p.leg("F", {.up = h * hold(v, 0, 0.1, 0.86, 1) + 0.34 * early * (1 - v), .ahead = 0.3 * early * (1 - v) + 0.3 * hold(v, 0.4, 0.8, 1, 1.4) * (1 - ramp(t, o.on + 0.02, o.on + 0.26)), .flat = 1 - air, .curl = 60 * early * (1 - ramp(v, 0.5, 0.9)), .flex = 40 * early * (1 - ramp(v, 0.4, 0.8))});
  for (const auto& [id, s] : {Foot{"HL", 1}, Foot{"HR", -1}}) p.leg(id, {.out = kick * s * 0.9, .up = h * hold(v, 0, 0.06, 0.94, 1) + 0.28 * hold(v, 0.2, 0.55, 0.7, 0.98), .ahead = -reach * hold(t, o.off - 0.1, o.off + 0.06, o.off + 0.2 * T, o.on - 0.15 * T) + 0.22 * hold(v, 0.6, 0.94, 1, 2) * (1 - ramp(t, o.on, o.on + 0.2)), .flat = 1 - air, .tip = 30 * hold(t, o.off - 0.08, o.off, o.off, o.off + 0.1), .curl = 30 * air, .lay = 1 - hold(t, o.off - 0.13, o.off - 0.02, o.on - 0.14 * T, o.on)});
}
/** Round on the spot in little hops, to its left (`way` 1): the paws walk round and the hips are thrown after them. */
void roundabout(APose& p, double u, const A& a, double way) {
  carried(p, a);
  constexpr double AROUND = 17;
  const Skel& s = p.skel;
  const Vec3& o = s.at[0];
  const double L = legOf(s);
  for (const LegDef& l : s.legs) {
    const bool fore = l.kind == "fore";
    const Step q = step(u, fore ? ((l.id == "FL") == (way > 0) ? 0 : 0.12) : 0.47 + ((l.id == "HL") == (way > 0) ? 0 : 0.03), 0.6);
    const Vec3& r = s.where(l.toe);
    const double x = r.x - o.x, z = r.z - o.z, g = q.way * AROUND * way, c = cos(g * D), n = sin(g * D), v = max(0.0, q.air);
    LegPose& leg = p.legs[l.id];
    leg.out += ((x * c + z * n - x) * l.side) / L;
    leg.ahead += (z * c - x * n - z) / L;
    leg.toe += g * l.side;
    leg.up += (fore ? 0.24 : 0.2) * sin(PI * v);
    leg.curl = 30 * sin(PI * v);
    if (!fore) leg.lay = 1;
  }
  const double hips = hold(u, 0.05, 0.22, 0.28, 0.47), chest = hold(u, 0.62, 0.8, 0.85, 1);
  p.y += 0.1 * hips + 0.03 * chest;
  p.up += -8 * hips + 7 * chest;
  p.spine({.left = way * (16 + 12 * wave(u - 0.6))});
  p.neck({.left = 16 * way}).head({.left = 14 * way});
  p.level(0.8);
  ears(p, {.back = 12 + 6 * wave(u)});
}
/** Sitting, `k` of the way: higher before than it stands about, the paws together under the breast. */
void sit(APose& p, double k) {
  p.y -= 0.24 * k;
  tilt(p, 17 * k);
  p.z += 0.1 * k;
  p.hips(9 * k);
  p.leg("F", {.out = -0.05 * k, .ahead = -0.12 * k});
  lean(p);
  p.neck({.up = 7 * k}).head({.up = -17 * k});
}
/** Down to something on the ground, `k` of the way, its muzzle `over` leg lengths up. */
void nibble(APose& p, const A& a, double k, double over = 0.12) {
  carried(p, a);
  p.up -= 5 * k;
  p.z += 0.05 * k;
  p.spine({.arch = 10 * k});
  graze(p, a, k, over + (0.12 * max(0, p.skel.j("LeftEye")[0] / 0.0755 - 1)) / legOf(p.skel));
}
/** The chin let down on the paws, asleep. */
void nod(APose& p, double k) {
  p.neck({.up = -16 * k}).head({.up = 4 * k});
  ears(p, {.back = 52 * k, .out = 6 * k});
}
/** The neck and the head of one that lies on its side: as if thrown there, or (`lounge`) a little up, to see who is looking. */
void limp(APose& p, double k) { p.neck({.up = 10 * k, .tilt = -14 * k}).head({.up = 4 * k, .tilt = -8 * k}); }
void lounge(APose& p, double k, double u) { p.neck({.up = 8 * k, .left = 4 * k, .tilt = (26 + 3 * wave(u)) * k}).head({.up = -6 * k, .left = 6 * wave(u) * k, .tilt = (30 + 4 * wave(u + 0.05)) * k}); }

OwnClips clips() {
  const OwnClips own{
    {"Idle", clip("Sit about", "stand", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.breathe(u * 6, 0.8);
      p.x += 0.03 * wave(u);
      p.roll -= 1.2 * wave(u);
      p.neck({.up = 3 * wave(u + 0.2), .left = 7 * wave(u + 0.05)}).head({.left = 10 * wave(u + 0.02), .tilt = 4 * wave(u * 2)});
      ear(p, 'L', {.back = 8 * wave(u), .turn = 46 * hold(t, 1.2, 1.35, 2.2, 2.5)});
      ear(p, 'R', {.back = 10 + 16 * hold(t, 3.3, 3.5, 4.2, 4.5), .turn = 30 * hold(t, 3.3, 3.45, 4.2, 4.4), .bend = 6 * wave(u + 0.3)});
      p.blink(blinks(t, 1.6, 5.1));
    })},
    {"LookAround", clip("Look about", "stand", 7, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double l = keys(t, {{0, 0}, {0.6, 0}, {1.0, 44}, {2.6, 40}, {3.1, -34}, {4.9, -46}, {5.6, 0}, {7, 0}}), k = hold(t, 0.3, 0.9, 5.2, 6.2);
      tilt(p, 11 * k);
      p.neck({.up = 8 * k, .left = l * 0.55}).head({.up = -8 * k, .left = l * 0.5, .tilt = l * 0.14});
      p.spine({.left = l * 0.2});
      lean(p);
      ear(p, 'L', {.back = -10 * k, .turn = 50 * hold(t, 2.9, 3.05, 4.4, 4.8) - 20 * hold(t, 0.8, 0.95, 2.6, 2.9)});
      ear(p, 'R', {.back = -8 * k, .turn = 54 * hold(t, 0.75, 0.9, 2.4, 2.8) - 16 * hold(t, 3, 3.15, 4.8, 5.2)});
      p.breathe(u * 7, 0.7);
      p.blink(blinks(t, 2.85, 5.4));
    })},
    {"Alert", clip("Prick up its ears", "stand", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.y -= 0.2;
      tilt(p, 18);
      p.leg("F", {.ahead = -0.06});
      lean(p);
      p.neck({.up = 16, .left = 3 * wave(u)}).head({.up = -22, .left = 5 * wave(u)});
      ear(p, 'L', {.back = -14, .turn = -14, .bend = -6});
      ear(p, 'R', {.back = -12, .turn = -14 + 60 * hold(t, 1.6, 1.72, 2.4, 2.55), .bend = -6});
      p.breathe(u * 6, 0.6);
      p.leg("FR", {.up = 0.24, .ahead = 0.06, .flat = 0, .curl = 46, .flex = 20});
      p.x += 0.05;
      p.tail({.up = 26});
      p.blink(blinks(t, 3));
    })},
    {"Walk", clip("Hop slowly", "move", "walk", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 0.2);
      lollop(p, u, a.gaits["walk"]);
      p.level(0.85);
      p.head({.up = 5 * wave(u + 0.05)});
      ears(p, {.back = 12 + 10 * wave(u - 0.1), .bend = 8 * wave(u - 0.2)});
      p.tail({.up = 8 * wave(u + 0.1)});
    })},
    {"WalkBack", clip("Shuffle backward", "move", "walk", true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      lollop(p, 1 - u, a.gaits["walk"], 0.45);
      p.level(0.9);
      ears(p, {.back = 24});
    }, {.speed = -0.45})},
    {"TurnLeft", clip("Turn on the spot, left", "move", "walk", true, [](APose& p, double, double u, const A& a) { roundabout(p, u, a, 1); })},
    {"TurnRight", clip("Turn on the spot, right", "move", "walk", true, [](APose& p, double, double u, const A& a) { roundabout(p, u, a, -1); })},
    {"Trot", std::nullopt},
    {"Canter", clip("Hop along", "move", "canter", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 0.5);
      bound(p, u, a, a.gaits["canter"], {.fly = 0.3, .arch = 27, .pitch = 12, .hind = 0.3, .fore = 0.17, .deep = -0.14, .roll = 0.12, .trail = 0.8, .lift = {0.3, 0.24}});
      p.level(0.8);
      ears(p, {.back = 20 + 12 * wave(u - 0.05), .bend = 14 * wave(u - 0.15)});
      p.tail({.up = 14});
    })},
    {"Run", clip("Run", "move", "gallop", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 1);
      bound(p, u, a, a.gaits["gallop"], run);
      p.neck({.up = -8}).level(0.82);
      ears(p, {.back = 50 + 14 * wave(u - 0.05), .out = 6, .bend = 22 * wave(u - 0.18)});
      p.blink(0.1);
    })},
    {"Sneak", clip("Creep", "move", "stalk", true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      const Gait& g = a.gaits["stalk"];
      const double half = (g.stride * g.down) / 2;
      p.y -= 0.14;
      p.up -= 3;
      p.spine({.arch = -10, .left = 5 * wave(u)});
      p.neck({.up = -16}).head({.up = 16 + 2 * wave(u * 2)});
      for (const LegDef& l : p.skel.legs) {
        const Step s = step(u, l.id == "HL" ? 0 : l.id == "FL" ? 0.27 : l.id == "HR" ? 0.5 : 0.77, g.down);
        if (l.kind == "hind") { sole(p, l.id, s, {.half = half, .mid = 0.05, .lift = 0.16, .curl = 16, .keep = 0.85}); continue; }
        const double v = max(0.0, s.air);
        LegPose& q = p.legs[l.id];
        q.ahead += s.way * half + 0.12;
        q.up += 0.16 * sin(PI * v);
        q.curl = 40 * sin(PI * v);
        q.tip = s.on > 0.7 ? 60 * (s.on - 0.7) : 0;
        q.flat = 1 - sin(PI * v);
      }
      p.x += 0.05 * wave(u + 0.1);
      ear(p, 'L', {.back = 30 + 14 * wave(u), .turn = 24});
      ear(p, 'R', {.back = 34 - 14 * wave(u), .turn = 24});
    })},
    {"Swim", QUADRUPED()["Swim"].with({.fn = [swim = QUADRUPED()["Swim"].fn](APose& p, double t, double u, const A& a) {
      swim(p, t, u, a);
      p.y += 0.12;
      p.leg("H", {.lay = 0.35});
      within(p, "H");
      within(p, "F");
      ears(p, {.back = 26 + 5 * wave(u)});
    }})},
    {"Jump", clip("Jump", "move", 1.05, false, [](APose& p, double t, double, const A& a) {
      carried(p, a, ramp(t, 0.15, 0.35));
      const double T = airOf(a, 0.38, 1.05);
      const Leap o{.low = 0.19, .off = 0.34, .on = 0.34 + T, .sunk = 0.45 + T, .rest = 0.71 + T, .crouch = 0.2, .sink = 0.2, .tall = 0.42, .land = 0.2};
      const LeapAt q = leap(t, a, o);
      const auto at = [&](double v) { return o.off + v * T; };
      p.y += q.y;
      p.up += keys(t, {{0, 0}, {0.19, -5}, {at(0.04), 25}, {at(0.5), 2}, {at(0.95), -22}, {at(1) + 0.14, -4}, {o.rest, 0}});
      p.spine({.arch = keys(t, {{0, 0}, {0.19, 18}, {at(0.06), -26}, {at(0.5), 14}, {at(0.95), 28}, {at(1) + 0.12, 16}, {o.rest, 0}})});
      fly(p, t, q.y, o, 0.35);
      lean(p);
      p.level(0.75);
      ears(p, {.back = 10 + 46 * hold(t, at(-0.15), at(0.25), at(0.6), at(1.5)), .bend = 30 * hold(t, at(-0.05), at(0.25), at(0.45), at(1)) - 20 * hold(t, at(0.95), at(1.2), at(1.25), at(1.6))});
      p.tail({.up = 24 * hold(t, at(0), at(0.4), at(0.6), at(1.2))});
    }, {.marks = {{"leap", 0.34}, {"land", 0.72}}})},

    {"SitDown", clip("Sit up straighter", "rest", 0.9, false, [](APose& p, double t, double, const A& a) { carried(p, a), sit(p, keys(t, {{0, 0}, {0.65, 1.05}, {0.9, 1}})); }, {.into = "Sit"})},
    {"Sit", clip("Sit", "rest", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      sit(p, 1);
      p.breathe(u * 6, 0.8);
      p.neck({.left = 9 * wave(u)}).head({.left = 10 * wave(u + 0.02), .tilt = 6 * wave(u + 0.3)});
      ear(p, 'L', {.back = 6, .turn = 50 * hold(t, 2, 2.15, 3, 3.2)});
      ear(p, 'R', {.back = 30 + 4 * wave(u), .out = 10, .turn = 30 * hold(t, 4.3, 4.4, 4.9, 5.1)});
      p.blink(blinks(t, 0.8, 3.9));
    })},
    {"StandUp", clip("Down on all fours", "rest", 0.8, false, [](APose& p, double t, double, const A& a) { carried(p, a), sit(p, keys(t, {{0, 1}, {0.6, -0.04}, {0.8, 0}})); }, {.into = "Idle"})},
    {"LieDown", clip("Settle down", "rest", 1.5, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      loaf(p, ramp(t, 0.15, 1.2));
      p.roll += 3 * wave(t * 1.6) * hold(t, 0.4, 0.7, 1, 1.4);
      ears(p, {.back = 40 * ramp(t, 0.6, 1.4)});
    }, {.into = "Lie"})},
    {"Lie", clip("Lie like a loaf", "rest", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      loaf(p, 1);
      p.breathe(u * 5, 1.1);
      p.neck({.up = 2 * wave(u + 0.3), .left = 8 * wave(u)}).head({.tilt = 4 * wave(u + 0.2)});
      ear(p, 'L', {.back = 40 - 30 * hold(t, 2.2, 2.35, 3.2, 3.5), .turn = 40 * hold(t, 2.2, 2.4, 3.2, 3.5)});
      ear(p, 'R', {.back = 40 + 5 * wave(u)});
      p.blink(max(0.3 + 0.7 * hold(t, 3.8, 4.4, 5, 5.6), blinks(t, 1.4)));
    })},
    {"FallAsleep", clip("Nod off", "rest", 2.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      loaf(p, 1);
      nod(p, keys(t, {{0, 0}, {0.7, 0.4}, {1.1, 0.15}, {2.2, 1}}));
      p.blink(keys(t, {{0, 0.3}, {0.6, 0.8}, {1, 0.3}, {1.8, 1}}));
    }, {.into = "Sleep"})},
    {"Sleep", clip("Sleep", "rest", 5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      loaf(p, 1);
      nod(p, 1);
      p.breathe(u * 2, 1.8);
      p.blink(1);
      ear(p, 'R', {.back = 12 * hold(t, 3, 3.05, 3.1, 3.3), .turn = 20 * hold(t, 3, 3.05, 3.1, 3.3)});
    })},
    {"GetUp", clip("Get up", "rest", 1.2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      loaf(p, 1 - ramp(t, 0.1, 0.9));
      p.up += 7 * hold(t, 0.1, 0.5, 0.6, 1.1);
      ears(p, {.back = 40 * (1 - ramp(t, 0, 0.5))});
    }, {.into = "Idle"})},

    {"EatStart", clip("Head down to eat", "eat", 0.7, false, [](APose& p, double t, double, const A& a) { nibble(p, a, ramp(t, 0, 0.7)); }, {.into = "Eat"})},
    {"Eat", clip("Nibble", "eat", 4, true, [](APose& p, double t, double u, const A& a) {
      const double up = hold(t, 2.3, 2.6, 3.4, 3.8);
      nibble(p, a, 1, 0.12 + 0.85 * up);
      // quick little bites, and it looks up with a stalk that gets shorter
      p.jaw(6 + 6 * wave(t * 4));
      p.head({.up = 2 * wave(t * 4 + 0.2) + 14 * up, .left = 7 * wave(u) * (1 - up), .tilt = 5 * wave(u * 2)});
      p.breathe(u * 4, 0.5);
      ear(p, 'L', {.back = 14 - 20 * up, .turn = 40 * hold(t, 1, 1.15, 1.8, 2)});
      ear(p, 'R', {.back = 20 - 24 * up, .turn = 36 * hold(t, 2.8, 2.95, 3.3, 3.5)});
      p.blink(blinks(t, 0.6, 2.4));
    })},
    {"EatEnd", clip("Head up again", "eat", 0.7, false, [](APose& p, double t, double, const A& a) { nibble(p, a, 1 - ramp(t, 0, 0.7)), p.jaw(6 * max(0, wave(t * 5)) * (1 - ramp(t, 0.4, 0.7))); }, {.into = "Idle"})},
    {"Drink", clip("Drink", "eat", 3, true, [](APose& p, double t, double u, const A& a) {
      nibble(p, a, 1, 0.1);
      p.jaw(6 + 4 * wave(t * 4));
      p.head({.up = 1.5 * wave(t * 4)});
      p.breathe(u * 3, 0.5);
      ear(p, 'L', {.back = 26});
      ear(p, 'R', {.back = 22, .turn = 44 * hold(t, 1.6, 1.75, 2.3, 2.5)});
      p.blink(blinks(t, 1.2));
    })},
    {"Sniff", clip("Sniff about", "eat", 3, true, [](APose& p, double t, double u, const A& a) {
      nibble(p, a, 0.85, 0.3 + 0.1 * wave(u * 2));
      p.z += 0.12;
      p.neck({.left = 16 * wave(u)}).head({.up = 6 + 2 * wave(t * 4), .left = 12 * wave(u + 0.06)});
      ears(p, {.back = 4});
      p.breathe(t * 3, 0.4);
      p.blink(blinks(t, 1.8));
    })},

    {"Call", clip("Grunt and squeal", "voice", 1.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // two grunts through the nose, then the squeal one hopes never to hear
      const double g = hold(t, 0.06, 0.12, 0.14, 0.22) + hold(t, 0.28, 0.34, 0.36, 0.44), k = hold(t, 0.46, 0.6, 1.0, 1.3);
      p.z += 0.1 * g + 0.12 * k;
      p.y += -0.03 * g - 0.05 * k;
      p.neck({.up = 4 * g + 12 * k}).head({.up = -5 * g + 12 * k + 1.4 * wave(t * 14) * k});
      p.jaw(7 * g + 26 * hold(t, 0.52, 0.62, 0.96, 1.1));
      back(p, 0.35 * g + 0.8 * k);
      p.spine({.arch = 8 * g - 6 * k});
      p.blink(0.3 * g + 0.55 * k);
    }, {.marks = {{"grunt", 0.12}, {"call", 0.56}}})},
    {"Yawn", clip("Yawn", "voice", 2.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.3, 1, 1.5, 2.1);
      tilt(p, 9 * k);
      p.leg("F", {.ahead = 0.22 * k});
      lean(p);
      p.neck({.up = 8 * k}).head({.up = 14 * k, .tilt = 6 * k});
      p.jaw(38 * hold(t, 0.4, 1, 1.5, 1.85));
      back(p, 0.6 * k);
      p.blink(hold(t, 0.5, 0.9, 1.6, 2.1));
      p.breathe(0.25 * k, 2);
    })},

    {"Happy", clip("Skip on the spot", "feel", 1.5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // two small springs from side to side, the ears always a moment behind
      const double half = 0.75, q = mod(t, half), s = t < half ? 1 : -1, T = airOf(a, 0.24, 1.5);
      const Leap o{.low = 0.12, .off = 0.24, .on = 0.24 + T, .sunk = 0.34 + T, .rest = half, .crouch = 0.12, .sink = 0.14, .tall = 0.2, .land = 0.1};
      const LeapAt j = leap(q, a, o);
      const double v = smoothstep(0.24, 0.24 + T, q);
      p.y += j.y;
      const double x = 0.32 * min(1, T / 0.22) * s * (v * 2 - 1);
      p.x += x;
      for (auto& [id, g] : p.legs) g.out += x * (endsWith(id, "L") ? 1 : -1);
      p.left += 14 * wave(u + 0.55);
      p.up += 10 * hold(q, 0.1, 0.24, 0.26, 0.4) - 9 * hold(q, 0.36, 0.5, 0.52, 0.66);
      fly(p, q, j.y, o, 0.08);
      p.neck({.up = 6}).head({.up = 6 * wave(u * 2), .left = 8 * wave(u), .tilt = 16 * wave(u + 0.55)});
      ear(p, 'L', {.back = 16 + 26 * wave(u * 2 - 0.15), .out = 8, .bend = 30 * wave(u * 2 - 0.3)});
      ear(p, 'R', {.back = 16 + 26 * wave(u * 2 - 0.2), .out = 8, .bend = 30 * wave(u * 2 - 0.35)});
      p.tail({.up = 14, .left = 22 * wave(u * 4)});
      p.blink(0.3);
    })},
    {"Scared", clip("Flatten itself", "feel", 2.4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.lie = 0.9;
      p.spine({.arch = -4});
      p.leg("F", {.ahead = 0.3, .lay = 0.8}).leg("H", {.lay = 1});
      p.neck({.up = -20}).head({.up = 16 + 1 * wave(u * 26), .left = 5 * wave(u)});
      p.x += 0.012 * wave(u * 26);
      back(p, 1.12, u);
      p.breathe(u * 9, 1.2);
      p.tail({.up = -20});
      p.blink(blinks(t, 1.3));
    })},
    {"ShakeOff", clip("Shake its ears", "feel", 1.3, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.05, 0.25, 0.75, 1.05);
      const auto f = [&](double d, double h = 6) { return k * wave((t - d) * h); };
      sit(p, 0.6 * hold(t, 0, 0.2, 0.95, 1.3));
      p.head({.tilt = 30 * f(0)}).neck({.up = -6 * k, .tilt = 14 * f(0.03)});
      p.spine({.twist = 9 * f(0.08)});
      p.hips(0, 0, 8 * f(0.16));
      // (what is whipped about most is what is longest)
      ear(p, 'L', {.back = 24 * k, .out = 30 * k + 40 * f(0.05), .bend = 40 * f(0.12), .droop = 40 * f(0.1)});
      ear(p, 'R', {.back = 24 * k, .out = 30 * k - 40 * f(0.05), .bend = 40 * f(0.14), .droop = -40 * f(0.1)});
      p.tail({.left = 26 * f(0.2)});
      p.blink(hold(t, 0.05, 0.15, 0.8, 0.95));
    })},
    {"Stretch", clip("Stretch", "feel", 2.8, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // long before with the rump in the air, then the hind legs drawn out behind
      const double f = hold(t, 0.1, 0.7, 1.2, 1.7), b = hold(t, 1.4, 1.9, 2.1, 2.7);
      p.up -= 15 * f - 4 * b;
      p.y += 0.12 * f + 0.1 * b;
      p.z += -0.2 * f + 0.62 * b;
      p.shift("F", {.ahead = 0.24 * f + 0.7 * b});
      p.spine({.arch = -22 * f - 14 * b});
      p.leg("H", {.lay = 1 - ramp(b, 0, 0.6)});
      p.hips(-14 * f);
      lean(p);
      p.neck({.up = 16 * f + 8 * b}).level(0.4);
      p.jaw(20 * hold(t, 0.5, 0.8, 1.1, 1.5));
      p.tail({.up = 34 * f});
      back(p, 0.7 * f - 0.1 * b);
      p.blink(hold(t, 0.4, 0.8, 1.2, 1.6));
    })},

    {"Threaten", clip("Warn off", "fight", 2.4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.y -= 0.12;
      tilt(p, 9 + 2 * wave(u * 2));
      p.z += 0.06 * wave(u * 2);
      lean(p);
      p.neck({.up = -8}).head({.up = 4 + 0.7 * wave(u * 24), .left = 5 * wave(u)});
      back(p, 0.95, u * 2);
      p.leg("FL", {.up = 0.34 + 0.06 * wave(u * 4), .ahead = 0.42, .flat = 0, .curl = 20});
      p.jaw(5 + 3 * wave(u * 6));
      p.tail({.up = 40});
      p.breathe(u * 6);
      p.blink(0.15);
    })},
    {"Attack", clip("Lunge with both paws", "fight", 0.9, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double w = hold(t, 0, 0.18, 0.2, 0.32), s = hold(t, 0.18, 0.36, 0.42, 0.85), hit = hold(t, 0.18, 0.36, 0.38, 0.62);
      tilt(p, 6 * w + 18 * s - 10 * hold(t, 0.3, 0.42, 0.44, 0.6));
      p.z += -0.22 * w + 0.62 * s;
      p.y += -0.08 * w + 0.22 * s;
      p.leg("H", {.lay = 1 - 0.8 * s});
      p.neck({.up = 4 * w - 8 * s}).head({.up = 8 * w - 6 * s, .tilt = 8 * s});
      for (const auto& [id, d] : {Foot{"FL", 0}, Foot{"FR", 0.05}}) { const double h = hold(t, 0.04 + d, 0.26 + d, 0.36 + d, 0.68 + d); p.leg(id, {.up = 0.85 * h * (1 - 0.3 * hit), .ahead = 0.1 * w + 0.6 * hit + 0.55 * s, .flat = 1 - ramp(h, 0, 0.5), .curl = 40 * h - 60 * hit}); }
      lean(p);
      p.jaw(24 * hold(t, 0.2, 0.33, 0.36, 0.42));
      back(p, max(w, s));
    }, {.marks = {{"hit", 0.34}}})},
    {"Hurt", clip("Hit", "fight", 0.7, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = keys(t, {{0, 0}, {0.08, 1}, {0.22, 0.7}, {0.55, -0.05}, {0.7, 0}});
      p.x -= 0.16 * k;
      p.z -= 0.1 * k;
      p.y -= 0.08 * k;
      p.roll += 9 * k;
      p.spine({.arch = 12 * k, .left = 16 * k});
      p.neck({.up = 8 * k, .left = 12 * k}).head({.up = 8 * k, .tilt = 14 * k});
      p.jaw(20 * hold(t, 0, 0.07, 0.2, 0.36));
      back(p, k);
      p.blink(hold(t, 0, 0.09, 0.22, 0.36));
    })},
    {"Die", clip("Fall and lie dead", "fight", 1.7, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      p.up += 10 * hold(t, 0, 0.2, 0.3, 0.7);
      side(p, max(0, keys(t, {{0.2, 0}, {0.8, 1.05}, {0.95, 0.98}, {1.1, 1}})));
      limp(p, ramp(t, 0.5, 1.2));
      p.head({.tilt = 5 * ring(t - 0.85, 2.4, 0.4)});
      p.jaw(8 * ramp(t, 0.6, 1));
      ears(p, {.back = 30 * ramp(t, 0.5, 1.1)});
      p.blink(ramp(t, 0.9, 1.3));
    }, {.into = "Dead", .marks = {{"fall", 0.8}}})},
    {"Dead", clip("Lie dead", "fight", 1, true, [](APose& p, double, double, const A& a) {
      carried(p, a);
      side(p, 1);
      limp(p, 1);
      p.jaw(8);
      ears(p, {.back = 30});
      p.blink(1);
    })},

    {"Thump", clip("Thump the ground", "tricks", 1.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // both hind feet up and down flat, twice, to warn the warren; and then it listens
      const auto hit = [&](double at) { return hold(t, at - 0.22, at - 0.07, at - 0.06, at); };
      const double k = max(hit(0.42), hit(0.8)), jar = ring(t - 0.42, 9, 0.14) * (t < 0.8 ? 1 : 0) + ring(t - 0.8, 9, 0.2), al = hold(t, 0, 0.2, 1.3, 1.6);
      tilt(p, 9 * al - 7 * k);
      p.y += 0.16 * k - 0.03 * jar;
      p.hips(-8 * k);
      p.leg("H", {.up = 0.56 * k, .ahead = 0.06 * k, .flat = 1, .curl = 0, .lay = 1});
      p.neck({.up = 12 * al}).head({.up = -10 * al + 2 * jar});
      lean(p);
      ears(p, {.back = -14 * al + 8 * jar, .bend = 10 * jar});
      p.tail({.up = 26 * al});
    }, {.marks = {{"thump", 0.42}, {"thump2", 0.8}}})},
    {"Binky", clip("Binky", "tricks", 1.15, false, [](APose& p, double t, double, const A& a) {
      carried(p, a, ramp(t, 0.15, 0.35));
      // straight up for joy, the head one way and the hind feet the other
      const double T = airOf(a, 0.42, 1.15);
      const Leap o{.low = 0.2, .off = 0.34, .on = 0.34 + T, .sunk = 0.46 + T, .rest = 0.78 + T, .crouch = 0.22, .sink = 0.2, .tall = 0.4, .land = 0.22};
      const LeapAt q = leap(t, a, o);
      const auto at = [&](double v) { return o.off + v * T; };
      const double tw = hold(t, at(-0.05), at(0.35), at(0.55), at(1)), sw = keys(t, {{at(-0.1), 0}, {at(0.32), 1}, {at(0.66), -0.6}, {at(0.98), 0}});
      p.y += q.y;
      p.left += 22 * sw;
      p.roll += -20 * sw;
      p.up += keys(t, {{0, 0}, {0.2, -5}, {at(0.05), 18}, {at(0.5), -4}, {at(0.94), -12}, {at(1) + 0.14, -3}, {o.rest, 0}});
      p.spine({.arch = keys(t, {{0, 0}, {0.2, 18}, {at(0.06), -14}, {at(0.5), 18}, {at(0.95), 22}, {o.rest, 0}}), .left = 56 * sw, .twist = 32 * sw});
      p.hips(0, 24 * sw, 22 * sw);
      fly(p, t, q.y, o, 0.3, 0.45 * tw);
      lean(p);
      p.neck({.left = 20 * sw}).head({.up = 10 * tw, .left = 12 * sw, .tilt = -26 * sw});
      const double flap = wave((t - at(0)) / T);
      ear(p, 'L', {.back = 14 + 40 * hold(t, at(-0.15), at(0.25), at(0.45), at(0.8)), .out = 20 * tw, .bend = 40 * flap * tw});
      ear(p, 'R', {.back = 14 + 34 * hold(t, at(-0.1), at(0.3), at(0.5), at(0.9)), .out = 30 * tw, .bend = 46 * wave((t - at(0.12)) / T) * tw});
      p.jaw(5 * tw);
    }, {.marks = {{"leap", 0.34}, {"land", 0.76}}})},
    {"Upright", clip("Stand on its hind legs", "tricks", 5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      heels(p, 1, 66, 0.5);
      p.y += 0.02 * wave(u * 2);
      const double l = keys(t, {{0, 0}, {0.8, 0}, {1.2, 40}, {2.2, 36}, {2.7, -36}, {3.9, -40}, {4.5, 0}, {5, 0}});
      p.neck({.left = 0.5 * l}).head({.left = 0.5 * l});
      p.spine({.left = 0.15 * l});
      dangle(p, 1, {}, 0.04 * wave(u * 2), 0.04 * wave(u * 2 + 0.3));
      ear(p, 'L', {.back = -8, .turn = 50 * hold(t, 2.6, 2.75, 4, 4.3)});
      ear(p, 'R', {.back = -8, .turn = 50 * hold(t, 1.1, 1.25, 2.3, 2.6)});
      p.breathe(u * 5, 0.6);
      p.blink(blinks(t, 2.45, 4.6));
    })},
    {"LookOut", clip("Up to look, and down", "tricks", 3.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = keys(t, {{0, 0}, {0.2, -0.05}, {0.85, 1.04}, {1.05, 1}, {2.6, 1}, {3.3, -0.04}, {3.6, 0}}), l = 38 * hold(t, 1.0, 1.25, 1.6, 1.8) - 40 * hold(t, 1.7, 1.95, 2.4, 2.65);
      heels(p, k, 66, 0.5);
      p.neck({.left = 0.5 * l}).head({.left = 0.5 * l});
      dangle(p, min(1, max(0, 2.6 * k)));
      ear(p, 'L', {.back = -8 * k, .turn = 46 * hold(t, 1.7, 1.8, 2.4, 2.6)});
      ear(p, 'R', {.back = -8 * k, .turn = 46 * hold(t, 0.9, 1.05, 1.6, 1.8)});
      p.blink(blinks(t, 1.7));
    })},
    {"WashFace", clip("Wash its face", "tricks", 3.2, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // the paws licked, and then both drawn down over the face from behind the eyes, three times
      const double lick = hold(t, -0.1, 0.05, 0.75, 0.95) + hold(t, 3.05, 3.2, 3.3, 3.4), w = hold(t, 0.8, 1.05, 2.85, 3.1), s = 0.5 + 0.5 * wave((t - 0.95) * 1.5 + 0.25);
      heels(p, 1, 50);
      p.neck({.up = -4}).head({.up = -6 - 14 * w * s + 4 * lick * wave(t * 5), .tilt = 5 * wave(u) * w});
      for (const auto& [id, d] : {Foot{"FL", 0}, Foot{"FR", 0.05}}) {
        const double q = 0.5 + 0.5 * wave((t - 0.95 - d) * 1.5 + 0.25);
        toFace(p, id, {lerp(0.012, lerp(0.036, 0.064, q), w), lerp(-0.03 + 0.008 * wave(t * 5 + d * 4), lerp(0.0, 0.082, q), w), lerp(0.18, lerp(0.165, 0.09, q), w)}, 1, 30);
      }
      p.jaw(7 * lick * (0.6 + 0.4 * wave(t * 5)));
      ears(p, {.back = 16 + 24 * w * s, .bend = 14 * w * s});
      p.blink(w * (0.4 + 0.6 * s));
    })},
    {"WashEar", clip("Wash an ear", "tricks", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // one long ear pulled down between both paws and licked from root to tip
      heels(p, 1, 48);
      const double s = 0.5 + 0.5 * wave(u * 3);
      p.neck({.up = -6}).head({.up = -10 + 5 * wave(u * 3), .left = 10, .tilt = 22});
      if (a.options["ears"] == "lop") p.ears({.back = 34, .out = 14}, 'L');
      else ear(p, 'L', {.back = -96, .out = 26, .turn = 20, .bend = -46});
      ear(p, 'R', {.back = 18, .out = 6});
      const V3 e = p.skel.j("LeftEar2"), f = p.skel.j("LeftEar3");
      const Vec3 at = point(p, "LeftEar2", {lerp(e[0], f[0], 0.4 + s), lerp(e[1], f[1], 0.4 + s), lerp(e[2], f[2], 0.4 + s)});
      const Vec3 chin = point(p, "Head", onHead(p)(0.012, -0.035, 0.12));
      for (const auto& [id, g] : {Foot{"FL", 0.24}, Foot{"FR", 0.7}}) { put(p, id, at.clone().lerp(chin, g).add(Vec3(0, -0.012, 0.004))); within(p, id); p.leg(id, {.flat = 0, .curl = 24}); }
      p.jaw(7 + 5 * wave(u * 12));
      p.blink(0.5 + 0.3 * wave(u * 3));
    })},
    {"NibbleCarrot", clip("Nibble a carrot", "tricks", 3, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // held in both paws, and fed in a bite at a time
      heels(p, 1, 46);
      const double f = ramp(mod(t, 1), 0, 0.78) * (1 - ramp(mod(t, 1), 0.8, 1));
      p.neck({.up = -2}).head({.up = -4 + 2.4 * wave(t * 5), .tilt = 5 * wave(u)});
      for (const auto& [id, g] : {Foot{"FL", 0}, Foot{"FR", 1}}) toFace(p, id, {0.0125, -0.05 + 0.01 * f, 0.215 - 0.016 * f + 0.004 * g}, 1, 10);
      p.jaw(8 + 7 * wave(t * 5));
      ear(p, 'L', {.back = 8 + 3 * wave(t * 5), .turn = 40 * hold(t, 1.2, 1.35, 2, 2.2)});
      ear(p, 'R', {.back = 14 + 3 * wave(t * 5 + 0.2)});
      p.blink(max(0.2, blinks(t, 0.8, 2.4)));
    })},
    {"Dig", clip("Dig", "tricks", 2.4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // the paws go like a mill; now and then both hind feet throw the earth out behind
      const double kick = hold(t, 1.75, 1.92, 1.96, 2.2), go = 1 - hold(t, 1.6, 1.75, 2.15, 2.35), w = u * 10;
      p.up -= 15;
      p.y += 0.02 * wave(w * 2) * go + 0.05 * kick;
      p.z += 0.1 - 0.05 * kick;
      p.spine({.arch = 16});
      p.neck({.up = -10}).head({.up = 4 + 2 * wave(w * 2) * go, .left = 6 * wave(u)});
      for (const auto& [id, d] : {Foot{"FL", 0}, Foot{"FR", 0.5}}) { const double s = wave(w + d), c = wave(w + d + 0.25); p.leg(id, {.out = -0.1, .up = go * (0.14 + 0.24 * max(0, c)), .ahead = lerp(0.1, 0.3 + 0.4 * s, go), .flat = 1 - 0.8 * go, .curl = go * (30 - 30 * s)}); }
      p.leg("H", {.out = 0.12, .up = 0.34 * sin(PI * 0.8 * kick) + 0.1 * kick, .ahead = 0.2 - 0.8 * kick, .flat = 1 - kick, .curl = 30 * kick, .lay = 1 - kick});
      back(p, 0.55 + 0.05 * wave(w * 2));
      p.tail({.up = 20 + 30 * kick});
      p.blink(0.35);
    })},
    {"Freeze", clip("Freeze", "tricks", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // caught in the middle of a step: nothing moves but one ear and the heart
      tilt(p, 8);
      p.leg("FL", {.up = 0.34, .ahead = 0.36, .flat = 0, .curl = 58, .flex = 24});
      p.x -= 0.04;
      p.neck({.up = 14}).head({.up = -10});
      p.breathe(u * 14, 0.35);
      ear(p, 'L', {.back = -12, .turn = -12});
      ear(p, 'R', {.back = -10, .turn = 58 * hold(t, 1.9, 1.98, 2.9, 3.0) - 12});
      p.look(0, 3 * hold(t, 2, 2.05, 2.6, 2.7));
    })},
    {"HareBox", clip("Box", "fight", 1.8, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // up on the hind legs, treading from foot to foot, the paws going like drumsticks
      const double w = u * 6, s = wave(u * 3);
      heels(p, 1, 62 + 4 * s, 0.75 + 0.06 * wave(w));
      p.x += 0.1 * s;
      p.roll -= 5 * s;
      p.spine({.left = 6 * s, .twist = 10 * wave(w)});
      p.leg("HL", {.up = 0.2 * max(0, -s), .ahead = 0.12}).leg("HR", {.up = 0.2 * max(0, s), .ahead = -0.1});
      p.neck({.up = 8}).head({.up = 8 + 4 * wave(w * 2), .tilt = 5 * s});
      for (const auto& [id, d] : {Foot{"FL", 0}, Foot{"FR", 0.5}}) { const double h = wave(w + d), c = wave(w + d + 0.25); arm(p, id, {.out = 0.02, .up = 0.75 + 0.45 * c, .ahead = 0.75 + 0.45 * h, .curl = 26 - 30 * h}); }
      back(p, 0.95, u * 3);
      p.jaw(6 + 4 * wave(u * 9));
      p.tail({.up = 30});
      p.blink(0.35 + 0.15 * wave(w));
    }, {.marks = {{"hit", 0.08}, {"hit2", 0.23}}})},
    {"Flop", clip("Flop over", "tricks", 1.7, false, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // it leans, thinks better of standing, and falls over as if shot, quite content
      const double k = keys(t, {{0, 0}, {0.4, 0.07}, {0.62, 0.22}, {0.98, 1.05}, {1.12, 0.97}, {1.3, 1}});
      p.up += 8 * hold(t, 0.1, 0.4, 0.5, 0.9);
      side(p, k, 0);
      lounge(p, ramp(t, 0.8, 1.7), 0);
      p.blink(max(blinks(t, 0.35), 0.55 * ramp(t, 1.1, 1.6)));
      ears(p, {.back = 20 * k});
      p.head({.tilt = 8 * ring(t - 1, 2.2, 0.5)});
    }, {.into = "Flopped", .marks = {{"fall", 0.98}}})},
    {"Flopped", clip("Lie on its side", "rest", 5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      side(p, 1, u * 2);
      lounge(p, 1, u);
      p.breathe(u * 3, 1.5);
      ear(p, 'L', {.back = 20 + 16 * hold(t, 2.4, 2.5, 2.9, 3.1)});
      ear(p, 'R', {.back = 20});
      p.blink(0.55 + 0.45 * hold(t, 1, 1.8, 3.4, 4.2));
    })},
    {"Zigzag", clip("Run in zigzags", "tricks", "gallop", true, [](APose& p, double t, double u, const A& a) {
      carried(p, a, 1);
      // four bounds: two to the left, two to the right, thrown round on the hind feet
      const double N = 4;
      Bound zig = run;
      zig.fly = 0.22;
      const double off = 1 - zig.fly, land = off - zig.hind;
      const auto X = [](double f) { return 0.3 * wave(f); };
      const auto way = [&](double f) { return 3.4 * atan2(0.3 * TAU * cos(TAU * f), N * a.gaits["gallop"].stride * 0.42) / D; };
      bound(p, u, a, a.gaits["gallop"], zig);
      p.x += X(t);
      p.roll += 17 * wave(t);
      veer(p, way(t));
      p.spine({.left = 26 * -wave(t)});
      for (const LegDef& l : p.skel.legs) {
        const bool fore = l.kind == "fore";
        const double beat = l.id == "FL" ? 0 : l.id == "FR" ? 0.09 : land + (l.id == "HR" ? 0.015 : 0), d = fore ? run.fore : run.hind, U = t * N - beat, n = floor(U + 1e-9), at = U - n;
        const auto spot = [&](double i) { return X((i + beat + d / 2) / N); };
        p.legs[l.id].out += (at < d ? spot(n) : lerp(spot(n), spot(n + 1), smoothstep(0, 1, (at - d) / (1 - d)))) * l.side;
      }
      lean(p, 14);
      within(p, "H");
      p.neck({.up = -8, .left = -14 * wave(t)}).level(0.8);
      p.head({.left = -12 * wave(t), .tilt = -9 * wave(t)});
      ears(p, {.back = 50 + 14 * wave(u - 0.05), .bend = 22 * wave(u - 0.18)});
    }, {.strides = 4})},
  };
  OwnClips all;
  for (const auto& [name, c] : QUADRUPED()) all.emplace_back(name, c);
  for (const auto& [name, c] : own) all[name] = c;
  for (auto& [name, c] : all) if (c && name != "Stand") c = alive(*c);
  return all;
}

// ---- what it wears --------------------------------------------------------------------------------------------------------------------------------
/** The lines a tailor of rabbits goes by: how far a place is from the arm, from the haunch, behind the neck (all over nought where there is room for cloth). */
struct Tailor {
  Kit& k;
  Vec3 sh = v3(k.j("LeftUpperArm")), el = v3(k.j("LeftForearm")), wr = v3(k.j("LeftHand")), hp = v3(k.j("LeftThigh")), kn = v3(k.j("LeftShin")), n1 = v3(k.j("Neck1"));
  double hq = k.b("haunch"), w = k.b("bulk"), fat = 0.012 * k.b("fur");
  Vec3 dir = v3(k.j("Head")).sub(v3(k.j("Chest"))).normalize(), top{sh.x * 0.8, sh.y + 0.045, sh.z - 0.04};
  /** The haunch: an egg round `c`. */
  Vec3 c{hp.x + 0.004, lerp(hp.y, kn.y, 0.5) - 0.022 * hq, lerp(hp.z, kn.z, 0.5) + 0.004}, r{0.066 * w * (0.7 + 0.3 * hq) + 0.6 * fat, 0.112 * hq + 0.5 * fat, 0.138 * hq};

  static double seg(const Vec3& p, const Vec3& a, const Vec3& b) {
    Vec3 q = Vec3(abs(p.x), p.y, p.z).sub(a);
    const Vec3 d = b.clone().sub(a);
    return q.addScaledVector(d, -clamp(q.dot(d) / d.lengthSq(), 0, 1)).length();
  }
  double arm(const Vec3& p) const { return min(seg(p, top, sh), seg(p, sh, el)); }
  double haunch(const Vec3& p) const { return (Vec3(abs(p.x), p.y, p.z).sub(c).divide(r).length() - 1.14) * 0.1; }
  double neck(const Vec3& p) const { return -p.clone().sub(n1).dot(dir); }
  /** Down the breast and on under it, from the neck. */
  Edges front(double off, double from = 0, double to = 1, double x = 0) const {
    const Vec3 heart(0, sh.y + 0.02, sh.z - 0.02);
    return along(k, filled(6, [&](int i) { const double a = (78 + 100 * lerp(from, to, i / 5.0)) * D; return k.flesh.hit(heart, {x, cos(a), sin(a)}, 1, true).value_or(heart); }), off, 24);
  }
};
/** Of the edges of a cloth the one that lies nearest where `f` is nought. */
const Edges& edgeAt(const List<Edges>& lines, const Fn<double(const Vec3& p)>& f) {
  double least = INF;
  const Edges* at = &lines[0];
  for (const Edges& l : lines) {
    double m = 0;
    for (const Edge& e : l) m = m + abs(f(e.p));
    m /= double(l.size());
    if (m < least) least = m, at = &l;
  }
  return *at;
}
bool soft(std::string_view part) { return part == "trunk" || part == "neck" || part == "foreleg" || part == "haunch"; }
/** A place on the skull for a hat between the ears and the brow: a matrix, in head sizes. */
Mat4 crownAt(Kit& k, double z, double y, double tilt, double roll) {
  const Notes& N = noted<Notes>(k.traits);
  return Mat4().makeTranslation(v3(N.h(0, y, z))).multiply(Mat4().makeRotationX(tilt * D)).multiply(Mat4().makeRotationZ(roll * D)).scale(Vec3(N.hs, N.hs, N.hs));
}
/** The wool on its brow, that has to go under a hat. */
Where mop(Kit& k) { const double y = noted<Notes>(k.traits).h(0, 0.06, 0)[1]; return [y](const Vec3& p, std::string_view part) { return part == "head" ? p.y - y : -1; }; }

void waistcoat(Kit& k) {
  const Tailor t{k};
  const double th = 0.0075, lz = k.j("Loin")[2] - 0.02, by = k.j("Loin")[1] - 0.012;
  const auto back = [&](const Vec3& p) { return p.y - by - 0.35 * (0.05 - p.z); };
  const auto f = [&](const Vec3& p, std::string_view part) { return soft(part) && part != "foreleg" ? min(p.z - lz, t.arm(p) - 0.063 - 0.5 * t.fat, t.haunch(p), t.neck(p) + 0.012) : -1; };
  const List<Edges> before = shell(k, "tweed", th, [&](const Vec3& p, std::string_view part) { return min(f(p, part), -back(p)); }), behind = shell(k, "silk", th, [&](const Vec3& p, std::string_view part) { return min(f(p, part), back(p)); });
  for (const auto* all : {&before, &behind}) for (const Edges& l : *all) hem(k, "piping", l, {0.0042, 0.0062});
  // the front: a placket with its buttons, down over the breast
  const Edges line = t.front(th + 0.001, 0.02, 0.86);
  tape(k, "tweed", line, 0.015, 0.003);
  for (int s : {1, -1}) stitches(k, "piping", mapped(line, [&](const Edge& e) { return Edge{e.p.clone().add(Vec3(0.011 * s, 0, 0)).addScaledVector(e.n, 0.0036), e.n, e.skin}; }), 0.0011, 2);
  for (int i : {3, 8, 13, 18}) button(k, "brass", {line[i].p.clone().addScaledVector(line[i].n, 0.0035), line[i].n, line[i].skin}, 0.0085, "hands");
  // the watch hangs half out of its pocket, on a chain from the second button hole
  const Vec3 at = k.flesh.hit({0, by, 0.0}, {1, 0.62, 0}, 1, true).value();
  const Patch p = patch(k, "tweed", at, {.r = {0.033, 0.02}, .off = th, .thick = 0.004, .shape = boxed(6), .up = {-0.4, 1, 0}, .hem = "piping", .edge = 0.0022});
  const Edge w = p(0.05, 0.95, 0.009);
  const Vec3 x = Vec3(0, 0, 1).addScaledVector(w.n, -w.n.z).normalize(), y = Vec3().crossVectors(w.n, x);
  const double R = 0.024;
  const auto on = [&](double a, double r, double l) { return w.p.clone().addScaledVector(x, cos(a) * r).addScaledVector(y, sin(a) * r).addScaledVector(w.n, l); };
  const Mat4 m = Mat4().makeBasis(x, w.n, y.clone().negate()).setPosition(w.p);
  turned(k, "brass", {{0.001, -0.004}, {R * 0.9, -0.004}, {R * 1.06, 0}, {R * 1.06, 0.004}, {R * 0.9, 0.0065}, {R * 0.84, 0.005}}, m, w.skin, 22);
  turned(k, "dial", {{R * 0.86, 0.0052}, {0.0005, 0.0056}}, m, w.skin, 20);
  for (int i = 0; i < 12; i++) k.cord("hands", {on(i * 30 * D, R * (i % 3 ? 0.7 : 0.6), 0.0058), on(i * 30 * D, R * 0.79, 0.0058)}, 0.0007, w.skin, {.cols = 4});
  for (const auto& [a, r] : {V2{70, 0.6}, V2{150, 0.42}}) k.cord("hands", {on(0, 0, 0.0062), on(a * D, R * r, 0.0062)}, 0.0011, w.skin, {.cols = 4});
  const auto ring = filled(9, [&](int i) { return on(90 * D, R * 1.28, 0.001).addScaledVector(x, cos(i * 0.7) * R * 0.24).addScaledVector(y, sin(i * 0.7) * R * 0.24); });
  k.cord("brass", ring, 0.0012, w.skin, {.cols = 5});
  const Vec3 low = k.flesh.hit({0, t.sh.y + 0.035, t.sh.z + 0.02}, {1, 0.25, 0.6}, 1, true).value_or(w.p);
  const Edges chain = along(k, {on(90 * D, R * 1.5, 0), w.p.clone().lerp(low, 0.4).add(Vec3(0.02, 0.022, 0)), w.p.clone().lerp(low, 0.75).add(Vec3(0.02, 0.012, 0)), low, line[8].p}, th + 0.002, 34);
  for (int i = 0, last = int(chain.size()) - 1; i <= last; i++) {
    const Edge& e = chain[i];
    const Vec3 d = chain[min(i + 1, last)].p.clone().sub(chain[max(i - 1, 0)].p).normalize(), s = i % 2 ? e.n : Vec3().crossVectors(d, e.n);
    k.cord("brass", filled(7, [&](int j) { return e.p.clone().addScaledVector(d, cos(j * 1.05) * 0.0062).addScaledVector(s, sin(j * 1.05) * 0.0026); }), 0.0011, e.skin, {.cols = 4});
  }
}
void jacket(Kit& k) {
  const Tailor t{k};
  const double lz = k.j("Loin")[2] - 0.055, cuff = lerp(t.el.y, t.wr.y, 0.5);
  const auto th = [&](const Vec3& p) { return 0.011 - 0.0035 * pow(abs(cos((p.z * 26 + p.y * 9) * PI)), 12); };
  const auto f = [&](const Vec3& p, std::string_view part) { return soft(part) ? min(p.z - lz, t.haunch(p) + (part == "foreleg" ? 1 : 0), t.neck(p) + 0.016, p.y - cuff) : -1; };
  const List<Edges> all = shell(k, "quilt", th, f);
  const Edges& neck = edgeAt(all, [&](const Vec3& p) { return t.neck(p) + 0.016; });
  // (quilted in bands from the neck to the tail)
  for (const Edges& l : all) if (&l != &neck) hem(k, "seam", l, {0.0055, 0.008}, -0.002);
  // the collar: a roll of fleece
  hem(k, "fleece", neck, {0.017, 0.021}, -0.003);
  for (size_t i = 0; i < neck.size(); i += 2) for (double s : {0.2, 0.9}) {
    const Edge& e = neck[i];
    k.lock(e.p.clone().addScaledVector(e.n, 0.009).addScaledVector(t.dir, (s - 0.5) * 0.03), e.n.clone().addScaledVector(t.dir, (s - 0.5) * 1.6), {.len = 0.017, .wide = 0.0095, .thick = 0.8, .droop = 0.3, .skin = e.skin, .points = 3, .sink = "fleece"});
  }
  // three toggles in loops of cord
  const Edges line = t.front(0.0125, 0.12, 0.8);
  tape(k, "seam", line, 0.005, 0.003);
  for (int i : {4, 11, 18}) {
    const Edge& e = line[i];
    const Vec3 x(1, 0, 0), y = Vec3().crossVectors(e.n, x);
    const auto at = [&](double a, double b, double c) { return e.p.clone().addScaledVector(x, a).addScaledVector(y, b).addScaledVector(e.n, c); };
    for (int s : {1, -1}) k.cord("cord", {at(0.03 * s, 0.004, 0), at(0.018 * s, 0.0045, 0.003), at(0.003 * s, 0.003, 0.0055), at(0.003 * s, -0.003, 0.0055), at(0.018 * s, -0.0045, 0.003), at(0.03 * s, -0.004, 0)}, 0.0017, e.skin, {.cols = 5});
    k.spike("wood", {at(-0.014, 0, 0.0075), at(0, 0, 0.009), at(0.014, 0, 0.0075)}, 0.0052, e.skin, {.tip = 0.72, .cols = 8, .steps = 4});
  }
  // a patch on each elbow, and a pocket behind it
  k.sides([&](int s, const Str& side) {
    const Patch e = patch(k, "patch", {(t.el.x + 0.04) * s, t.el.y - 0.006, t.el.z + 0.014}, {.r = {0.021, 0.025}, .off = 0.0115, .thick = 0.0025, .shape = boxed(3), .hem = "thread", .edge = 0.0014, .skin = k.skel.skin({{side + "UpperArm", 0.35}, {side + "Forearm", 0.65}})});
    stitches(k, "thread", filled(21, [&](int i) { return e(cos(i * 0.3) * 0.84, sin(i * 0.3) * 0.84, 0.001); }), 0.0011, 2);
  });
  const Vec3 at = k.flesh.hit({0, k.j("Loin")[1] - 0.012, -0.012}, {1, 0.62, 0}, 1, true).value();
  const Patch p = patch(k, "quilt", at, {.r = {0.034, 0.0225}, .off = 0.011, .thick = 0.004, .shape = boxed(6), .up = {-0.4, 1, 0}, .hem = "seam", .edge = 0.0026});
  stitches(k, "thread", filled(13, [&](int i) { return p(-0.86 + i * 0.143, 0.62, 0.001); }), 0.0011, 2);
  button(k, "wood", p(0, 0.3, 0.001), 0.0065, "cord");
}
void strawhat(Kit& k) {
  const Notes& N = noted<Notes>(k.traits);
  const double hs = N.hs;
  const Mat4 m = crownAt(k, 0.052, k.opt("ears") == "up" ? 0.093 : 0.112, 7, -4);
  const Skin s = k.on("Head");
  const auto wave = [](Vec3& p, double a) { const double r = hypot(p.x, p.z); if (r > 0.07) p.y += (0.006 * sin(a * 3 + 1) + 0.004 * sin(a * 7)) * ((r - 0.07) / 0.05); p.z *= 1.08; };
  tuck(k, mop(k));
  // crown and brim in one, over and under, plaited round and round
  const List<V2> prof = {{0.0005, 0.058}, {0.02, 0.0575}, {0.036, 0.0535}, {0.045, 0.044}, {0.0485, 0.028}, {0.05, 0.012}, {0.053, 0.005}, {0.07, 0.0025}, {0.088, 0.0015}, {0.106, 0.0005}, {0.122, 0.0005}, {0.1235, -0.002}, {0.121, -0.0045}, {0.09, -0.0032}, {0.054, -0.0015}, {0.046, 0.0}};
  turned(k, "straw", prof, m, s, 36, wave);
  for (const V2& c : {V2{0.0355, 0.0545}, V2{0.0455, 0.045}, V2{0.072, 0.0032}, V2{0.089, 0.0022}, V2{0.106, 0.0014}, V2{0.122, -0.0015}})
    sweep(k.sink("straw"), filled(36, [&](int i) { const double a = (i / 36.0) * TAU; Vec3 p(cos(a) * c[0], c[1], sin(a) * c[0]); wave(p, a); return p.applyMatrix4(m); }), (c[0] > 0.12 ? 0.0034 : 0.0015) * hs, s, {.closed = true, .cols = 6});
  turned(k, "ribbon", {{0.0505, 0.0055}, {0.0525, 0.0065}, {0.0512, 0.0195}, {0.049, 0.0205}}, m, s, 36, wave);
  const Mat4 inv = m.clone().invert();
  const auto at = [&](double x, double y, double z) { return Vec3(x, y, z).applyMatrix4(m); };
  const Vec3 n = Vec3(0, 1, 0).transformDirection(m);
  // where the ears come through: a hemmed hole each
  k.sides([&](int g) {
    if (lopped(k.traits, g)) return;
    const Curve c = curve(mapped(N.ear, [&](const V3& p) { return Vec3(p[0] * g, p[1], p[2]); }));
    const auto q = filled(7, [&](int i) { constexpr double along[] = {0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3}; return c(along[i]).applyMatrix4(inv); });
    int i = 1;
    while (i < 7 && !(q[i].y > 0.002)) i++;
    if (i == 7 || q[0].y > 0.002) i = 1;
    const Vec3 o = q[i - 1].clone().lerp(q[i], clamp((0.002 - q[i - 1].y) / either(q[i].y - q[i - 1].y, 1), 0, 1));
    const auto hoop = [&](double r, double w, std::string_view channel) { sweep(k.sink(channel), filled(20, [&](int j) { const double a = (j / 20.0) * TAU; return at(o.x + cos(a) * 0.021 * r, 0.004, o.z + sin(a) * 0.0165 * r); }), w * hs, s, {.closed = true, .cols = 6}); };
    hoop(1, 0.0032, "ribbon");
    hoop(1.22, 0.0016, "straw");
  });
  // two daisies and a leaf at the side
  for (const auto& [a, y, r] : {V3{28, 0.014, 0.0165}, V3{54, 0.012, 0.0125}}) {
    const Vec3 d = Vec3(cos(a * D), 0.35, sin(a * D)).normalize(), c = at(cos(a * D) * 0.054, y, sin(a * D) * 0.058), dir = d.clone().transformDirection(m), x = Vec3().crossVectors(n, dir).normalize(), up = Vec3().crossVectors(dir, x);
    for (int i = 0; i < 9; i++) { const double b = (i / 9.0) * TAU; k.lock(c, x.clone().multiplyScalar(cos(b)).addScaledVector(up, sin(b)).addScaledVector(dir, 0.28), {.len = r * hs, .wide = r * 0.32 * hs, .thick = 0.25, .flat = x.clone().multiplyScalar(-sin(b)).addScaledVector(up, cos(b)), .skin = s, .points = 3, .sink = "petal", .belly = 0.72}); }
    k.bead("heart", c.clone().addScaledVector(dir, 0.0032 * hs), 0.0052 * hs, s, {.rows = 6, .cols = 10});
  }
  for (int a : {8, 74}) k.lock(at(cos(a * D) * 0.053, 0.01, sin(a * D) * 0.056), Vec3(cos(a * D) + (a < 40 ? 0.1 : -0.4), 0.1, sin(a * D) + (a < 40 ? -0.7 : 0.3)).transformDirection(m), {.len = 0.03 * hs, .wide = 0.0085 * hs, .thick = 0.2, .droop = 0.2, .skin = s, .sink = "leaf", .belly = 0.5});
}
void tophat(Kit& k) {
  const Notes& N = noted<Notes>(k.traits);
  const double hs = N.hs;
  const Kit::Local& h = N.h;
  const Mat4 m = crownAt(k, 0.052, 0.0935, 10, -13);
  const Skin s = k.on("Head");
  const auto at = [&](double x, double y, double z) { return Vec3(x, y, z).applyMatrix4(m); };
  const auto curl = [](Vec3& p, double a) { const double r = hypot(p.x, p.z); if (r > 0.045) p.y += 0.3 * (r - 0.045) * pow(cos(a), 2); p.z *= 1.08; };
  tuck(k, mop(k));
  turned(k, "felt", {{0.0005, 0.092}, {0.034, 0.0925}, {0.0405, 0.09}, {0.0405, 0.084}, {0.036, 0.05}, {0.0345, 0.02}, {0.0365, 0.007}, {0.046, 0.003}, {0.062, 0.004}, {0.0665, 0.006}, {0.0675, 0.0035}, {0.062, 0}, {0.046, -0.002}, {0.034, 0}}, m, s, 32, curl);
  turned(k, "band", {{0.0365, 0.0075}, {0.0375, 0.009}, {0.0366, 0.0245}, {0.0352, 0.026}}, m, s, 32, curl);
  k.strap("elastic", h(0, 0.03, 0.046), {0, 0.12, 1}, {.wide = 0.0055 * hs, .thick = 0.0022 * hs, .off = 0.001, .limbs = true, .skin = [&] { return s; }});
  // a card and the wand in the band
  const Mat4 card = Mat4().copy(m).multiply(Mat4().makeTranslation(0.0165, 0.036, 0.0405)).multiply(Mat4().makeRotationY(24 * D)).multiply(Mat4().makeRotationZ(-14 * D));
  box(k.sink("card"), card, {0.024, 0.034, 0.0016}, s);
  for (double z : {0.0012, -0.0012}) sheet(k.sink("pip"), 2, 4, [&](double u, double v, Vec3& out) { const double a = u * TAU; out.set(cos(a) * 0.0062 * v, sin(a) * 0.0088 * v, z).applyMatrix4(card); }, [&] { return s; }, Vec3(0, 0, sign(z)).transformDirection(card), true);
  k.cord("wand", {at(-0.052, 0.012, 0.012), at(-0.0395, 0.048, 0.014), at(-0.027, 0.084, 0.016)}, 0.0028 * hs, s, {.cols = 7});
  k.cord("card", {at(-0.0545, 0.0045, 0.0117), at(-0.0515, 0.0135, 0.012)}, 0.0032 * hs, s, {.cols = 7});
  k.cord("card", {at(-0.0285, 0.08, 0.0158), at(-0.0255, 0.0885, 0.0162)}, 0.0032 * hs, s, {.cols = 7});
}
void carrot(Kit& k) {
  const Notes& N = noted<Notes>(k.traits);
  const double hs = N.hs;
  const Kit::Local& h = N.h;
  const double  pz = N.tip;
  const Skin s = k.on("Head");
  const Vec3 a = v3(h(0, -0.012, pz - 0.006)), b = v3(h(0, -0.052, 0.232));
  Vec3 d = b.clone().sub(a);
  const double len = d.length();
  const auto at = [&](double f) { return a.clone().addScaledVector(d, f).add(Vec3(0, -0.006 * hs * sin(PI * f), 0)); };
  const auto r = [&](double f) { return hs * (f < 0 ? 0.004 : 0.0055 + 0.0145 * pow(f, 0.7)) * (f > 0.93 ? sqrt(max(0.12, 1 - pow((f - 0.93) / 0.075, 2))) : 1); };
  d.normalize().multiplyScalar(len);
  sweep(k.sink("carrot"), filled(22, [&](int i) { return at(i / 21.0); }), [&](double f) { return r(f) * (1 + 0.045 * sin(f * 41) + 0.03 * sin(f * 17 + 1)); }, s, {.cols = k.n(12), .caps = true});
  const Vec3 x(1, 0, 0), y = Vec3().crossVectors(d, x).normalize();
  for (const V3& c : {V3{0.3, 20, 80}, V3{0.42, 170, 60}, V3{0.55, 250, 90}, V3{0.66, 60, 70}, V3{0.78, 150, 90}, V3{0.86, 300, 80}, V3{0.6, 340, 50}}) k.cord("ridge", filled(4, [&](int i) {
    constexpr double round[] = {0, 0.33, 0.67, 1};
    const double f = c[0], e = (c[1] + c[2] * round[i]) * D;
    return at(f).addScaledVector(x, cos(e) * r(f) * 1.03).addScaledVector(y, sin(e) * r(f) * 1.03);
  }), 0.0011 * hs, s, {.cols = 4});
  for (int i = 0; i < 7; i++) {
    const double e = i * 2.4;
    const Vec3 out = Vec3(cos(e) * 0.42, sin(e) * 0.34 + 0.25, 0).addScaledVector(d.clone().normalize(), 1).normalize();
    const double l = (0.05 + 0.016 * ((i * 7) % 3)) * hs;
    const Vec3 root = at(0.985);
    const auto stem = mapped(List<double>{0, 0.35, 0.7, 1}, [&](double q) { return root.clone().addScaledVector(out, l * q).add(Vec3(0, -0.35 * l * q * q, 0)); });
    k.cord("leaf", stem, 0.0024 * hs, s, {.cols = 4});
    for (int j = 1; j < 6; j++) for (int g : {1, -1}) k.lock(stem[0].clone().lerp(stem[3], j / 5.5).add(Vec3(0, 0.06 * l * sin((j / 5.5) * PI), 0)), out.clone().add(Vec3(-out.y, out.x, 0.2).multiplyScalar(g * 0.9)), {.len = 0.021 * hs, .wide = 0.0052 * hs, .thick = 0.35, .droop = 0.2, .skin = s, .points = 2, .sink = "leaf"});
  }
}
void basket(Kit& k) {
  const Anchor& g = k.need("girth");
  const V3 lo = k.j("Loin"), bo = k.j("Body");
  const double R = clamp(g.r * 0.95, 0.06, 0.15);
  const Vec3 c = k.flesh.hit({0, bo[1], lerp(lo[2], bo[2], 0.6)}, {0, 1, 0}, 1, true).value(), n = k.flesh.normal(c, {}, true).lerp(Vec3(0, 1, 0), 0.5).normalize();
  const Skin s = k.trunkAt(c);
  const Vec3 z = Vec3(0, 0, 1).addScaledVector(n, -n.z).normalize();
  const Mat4 m = Mat4().makeBasis(Vec3().crossVectors(n, z), n, z).setPosition(c.clone().addScaledVector(n, 0.004)).multiply(Mat4().makeScale(R, R, R));
  const double long_ = 1.22;
  const auto at = [&](double a, double r, double y) { return Vec3(cos(a) * r, y, sin(a) * r * long_).applyMatrix4(m); };
  // (its foot is hollowed to lie on the back)
  const auto wall = [&](double y) { return 0.74 + 0.26 * sin(min(1.0, y / 0.8) * 1.57); };
  const auto sag = [&](double a, double y) { return y - 0.3 * pow(cos(a), 2) * (1 - min(1.0, y / 0.5)); };
  turned(k, "wicker", {{0.05, 0.04}, {0.68, 0}, {0.76, 0.06}, {0.86, 0.25}, {0.95, 0.5}, {1, 0.8}, {0.93, 0.8}, {0.88, 0.55}}, m, s, 36, [&](Vec3& p, double a) { p.y = sag(a, p.y); p.z *= long_; });
  for (int r = 0; r < 6; r++) sweep(k.sink("wicker"), filled(48, [&](int i) { const double a = (i / 48.0) * TAU, y = 0.09 + r * 0.118; return at(a, wall(y) * (1.0 + 0.04 * cos(i * PI + r * PI)) + 0.02, sag(a, y)); }), R * 0.05, s, {.closed = true, .cols = 5});
  for (int i = 0; i < 24; i++) { const double a = (i / 24.0) * TAU; k.cord("rod", mapped(List<double>{0.04, 0.3, 0.56, 0.8}, [&](double y) { return at(a, wall(y) + 0.045, sag(a, y)); }), R * 0.026, s, {.cols = 5}); }
  // a plaited rim, and a handle across
  for (double f : {0.0, PI}) sweep(k.sink("rod"), filled(60, [&](int i) { const double a = (i / 60.0) * TAU, b = a * 15 + f; return at(a, 1.02 + 0.045 * cos(b), 0.82 + 0.045 * sin(b)); }), R * 0.045, s, {.closed = true, .cols = 5});
  for (double f : {0.0, PI}) k.cord("rod", filled(23, [&](int i) { const double a = (i / 22.0) * PI, b = i * 0.9 + f; return Vec3(cos(a) * 1.0, 0.8 + sin(a) * 0.95 + 0.03 * sin(b), 0.045 * cos(b)).applyMatrix4(m); }), R * 0.04, s, {.cols = 6});
  // straw, and five eggs in it
  turned(k, "straw", {{0.94, 0.68}, {0.6, 0.78}, {0.0005, 0.8}}, m, s, 20, [&](Vec3& p) { p.z *= long_; });
  for (int i = 0; i < 34; i++) { const double a = i * 2.4, r = 0.35 + 0.55 * ((i * 37) % 10) / 10; k.lock(at(a, r, 0.72), Vec3(cos(a * 1.7), 0.75, sin(a * 1.7)).transformDirection(m), {.len = R * 0.42, .wide = R * 0.045, .thick = 0.4, .droop = 0.4, .skin = s, .points = 3, .sink = "straw"}); }
  struct Egg { double x, z; Str channel; double tilt; };
  const List<Egg> eggs{{-0.36, 0.42, "eggA", 20}, {0.38, 0.34, "eggB", -24}, {0.02, -0.12, "eggC", 8}, {-0.4, -0.52, "eggB", 14}, {0.42, -0.5, "eggA", -18}};
  for (int i = 0; i < 5; i++) {
    const Egg& egg = eggs[i];
    const Mat4 e = m.clone().multiply(Mat4().makeTranslation(egg.x, 0.94 + (i == 2 ? 0.1 : 0), egg.z)).multiply(Mat4().makeRotationZ(egg.tilt * D)).multiply(Mat4().makeRotationX((i * 40 - 60) * 0.4 * D));
    const auto r = [](double y) { return 0.29 * sqrt(max(0.0, 1 - pow(y / 0.37, 2))) * (1 - 0.2 * (y / 0.37)); };
    turned(k, egg.channel, filled(11, [&](int j) { const double y = cos((j / 10.0) * PI) * 0.37; return V2{max(0.0005, r(y)), y}; }), e, s, 16);
    const auto zig = [&](double y0, double amp, double q) { sweep(k.sink("paint"), filled(28, [&](int j) { const double a = (j / 28.0) * TAU, y = y0 + amp * (j % 4 < 2 ? 1 : -1) * (j % 2 ? 1 : 0.4); return Vec3(cos(a) * r(y) * 1.02, y, sin(a) * r(y) * 1.02).applyMatrix4(e); }), R * q, s, {.closed = true, .cols = 5}); };
    if (i % 2) { zig(0.12, 0, 0.028), zig(0.0, 0, 0.028); continue; }
    zig(0.06, 0.05, 0.022);
    for (int j = 0; j < 7; j++) { const double a = (j / 7.0) * TAU; k.bead("paint", Vec3(cos(a) * r(0.2) * 1.0, 0.2, sin(a) * r(0.2) * 1.0).applyMatrix4(e), R * 0.034, s, {.rows = 4, .cols = 7}); }
  }
  // two girths, each with a buckle
  for (double z : {0.52, -0.42}) {
    const Vec3 p = c.clone().add(Vec3(0, 0, R * z * long_));
    const auto q = k.strap("strap", {0, lerp(bo[1], lo[1], z > 0 ? 0 : 1) - 0.03, p.z}, {0, 0.05, 1}, {.wide = 0.02, .thick = 0.0045, .off = 0.003});
    const RingPoint& b = q[int(round(q.size() * 0.2))];
    buckle(k, "metal", b, 0.021, Vec3(0, 0, 1).cross(b.n), k.trunkAt(b.p));
    stitches(k, "metal", filled(int(round(q.size() * 0.5)), [&](int i) { return Edge{q[i].p, q[i].n, k.trunkAt(q[i].p)}; }), 0.0009, 2);
  }
}
void tailbow(Kit& k) {
  const Vec3 t1 = v3(k.j("Tail1"));
  const double size = 0.082 * (0.6 + 0.4 * k.b("tail"));
  const Vec3 top = k.flesh.hit({0, t1.y, t1.z + 0.008}, {0, 1, -0.55}, 1).value_or(t1), n(0, 0.75, -0.66), at = top.clone().addScaledVector(n, 0.006 + 0.008 * k.b("fur"));
  const Skin skin = k.skinAt(top);
  bow(k, "satin", at, n, size, skin, {.ends = 1.1, .up = Vec3(0, 0.6, 0.75)});
  k.sides([&](int g) { sweep(k.sink("edge"), filled(9, [&](int i) { const double v = -1 + i / 4.0; const Vec3 x(1, 0, 0), y(0, 0.66, 0.75); return at.clone().addScaledVector(x, g * size * (1.045 - 0.08 * v * v)).addScaledVector(y, size * (v * 0.46 + 0.1)).addScaledVector(n, size * 0.13); }), size * 0.035, skin, {.cols = 6, .caps = true}); });
}

List<WearDef> wardrobe() {
  return {
    {.id = "rabbit-waistcoat", .label = "Waistcoat and watch", .about = "Tweed before and silk behind, and a watch that is always a little late.", .slot = "body",
     .channels = {{"tweed", {"check", "#8a5a34"}}, {"silk", {"stripe", "#4e6a63"}}, {"piping", {"cloth", "#e6cf98"}}, {"brass", {"metal", "#d9ab45"}}, {"dial", {"plastic", "#fbf4df"}}, {"hands", {"rubber", "#2b2622"}}}, .build = waistcoat},
    {.id = "rabbit-jacket", .label = "Quilted jacket", .about = "Blue, quilted, with a fleece collar and patched at the elbows: it has been through many hedges.", .slot = "body",
     .channels = {{"quilt", {"cloth", "#3f6f9e"}}, {"seam", {"cloth", "#28486c"}}, {"fleece", {"knit", "#f1e6cc"}}, {"patch", {"check", "#c4523c"}}, {"thread", {"cloth", "#f3dfa6"}}, {"wood", {"leather", "#b57a45"}}, {"cord", {"cloth", "#5a3b26"}}}, .build = jacket},
    {.id = "rabbit-strawhat", .label = "Straw hat", .about = "With two holes for the ears, hemmed by somebody who has tried it on.", .slot = "head",
     .channels = {{"straw", {"straw", "#e2bd6d"}}, {"ribbon", {"cloth", "#b8443c"}}, {"petal", {"cloth", "#fdf7ea"}}, {"heart", {"knit", "#eeb32e"}}, {"leaf", {"cloth", "#5f8f46"}}}, .build = strawhat},
    {.id = "rabbit-tophat", .label = "Conjurer's hat", .about = "It came out of one, and kept it.", .slot = "head",
     .channels = {{"felt", {"felt", "#2b2733"}}, {"band", {"cloth", "#a62b45"}}, {"card", {"plastic", "#f8f3e4"}}, {"pip", {"cloth", "#c22f3a"}}, {"wand", {"plastic", "#1f1c22"}}, {"elastic", {"cloth", "#2b2733"}}}, .build = tophat},
    {.id = "rabbit-carrot", .label = "Carrot", .about = "Carried by the tip, to be nibbled in peace. It suits the clip of that name.", .slot = "face",
     .channels = {{"carrot", {"rubber", "#e87a2a"}}, {"ridge", {"rubber", "#b9551b"}}, {"leaf", {"cloth", "#5fa044", {}, false}}}, .build = carrot},
    {.id = "rabbit-basket", .label = "Basket of eggs", .about = "A wicker pannier on two straps, the eggs bedded in straw. Not one of them laid by itself.", .slot = "back",
     .channels = {{"wicker", {"braid", "#b98548"}}, {"rod", {"leather", "#8c5e2f"}}, {"strap", {"leather", "#7a4630"}}, {"metal", {"metal", "#cfae62"}}, {"straw", {"straw", "#e8cd7e"}}, {"eggA", {"plastic", "#ec7a64"}}, {"eggB", {"plastic", "#62aeca"}}, {"eggC", {"plastic", "#f3cd55"}}, {"paint", {"plastic", "#fdf6e6", {}, false}}}, .build = basket},
    {.id = "rabbit-tailbow", .label = "Bow at the tail", .about = "Satin, tied by somebody with patience.", .slot = "tail",
     .channels = {{"satin", {"cloth", "#c9426b"}}, {"edge", {"cloth", "#f4c4d0"}}}, .build = tailbow},
  };
}

SpeciesDef rabbit() {
  return {
    .id = "rabbit",
    .label = "Rabbit",
    .about = "All ears, haunches and nerves.",
    .group = "pets",
    .plan = "quadruped",
    .scale = 0.4,
    .sliders = {
      {"legs", {"Legs", 0.7, 1.7}},
      {"trunk", {"Length", 0.75, 1.3}},
      {"bulk", {"Bulk", 0.75, 1.6}},
      {"haunch", {"Haunches", 0.75, 1.25}},
      {"head", {"Head", 0.75, 1.6}},
      {"muzzle", {"Muzzle", 0.3, 1.6}},
      {"eyes", {"Eyes", 0.75, 1.3}},
      {"ears", {"Ears", 0.3, 1.7}},
      {"feet", {"Hind feet", 0.75, 1.4}},
      {"tail", {"Tail", 0.5, 1.6}},
      {"fur", {"Fur", 0, 2, 0.3}},
    },
    .options = {{"ears", {"Ears", {"up", "lop", "half"}}}, {"white", {"White", {"none", "blaze", "socks"}}}},
    .patterns = {"wild", "plain", "dutch", "spotted", "points", "hare", "snow"},
    .colors = {{"coat", "#a08463"}, {"dark", "#4a3b2e"}, {"light", "#f0e6d4"}, {"rust", "#b9743e"}, {"eyes", "#3a2115"}, {"nose", "#c78a80"}, {"earIn", "#dfae9f"}, {"mouth", "#a14a50"}, {"lips", "#5a3432"}, {"rim", "#3a2a22"}},
    .breeds = {
      {"wild", {.label = "Wild rabbit", .about = "Grey-brown, round and never quite at ease."}},
      {"white", {.label = "White", .about = "Snow white with ruby eyes, the one that comes out of hats.", .size = 1.12, .body = {{"bulk", 1.08}, {"ears", 1.1}, {"legs", 1.05}}, .pattern = "plain", .colors = {{"coat", "#f4efe6"}, {"dark", "#cfc3b6"}, {"light", "#fffdf8"}, {"eyes", "#b8283a"}, {"nose", "#e2a39c"}, {"earIn", "#ecb4ab"}, {"lips", "#8a5552"}, {"rim", "#c98a86"}}}},
      {"lop", {.label = "Lop-eared", .about = "Broad and mild, with ears like a spaniel's.", .size = 1.15, .body = {{"bulk", 1.22}, {"head", 1.12}, {"ears", 1.12}, {"muzzle", 0.75}, {"legs", 0.9}, {"feet", 1.05}, {"fur", 0.55}}, .options = {{"ears", "lop"}}, .pattern = "plain", .colors = {{"coat", "#c98f55"}, {"dark", "#7a4f2c"}, {"light", "#f6e6cc"}, {"earIn", "#e2ad98"}, {"eyes", "#3a2115"}}, .manner = {.tempo = 0.88}}},
      {"dutch", {.label = "Dutch", .about = "In two halves, as if dipped: dark behind and white before.", .size = 0.92, .body = {{"bulk", 1.08}, {"ears", 0.85}, {"head", 1.04}, {"muzzle", 0.85}}, .pattern = "dutch", .colors = {{"coat", "#33302f"}, {"dark", "#1f1d1e"}, {"light", "#f5f0e6"}, {"earIn", "#b98a82"}, {"nose", "#d9968e"}}}},
      {"english", {.label = "Spotted", .about = "White, with a butterfly on its nose and a chain of spots.", .size = 1.1, .body = {{"bulk", 0.95}, {"legs", 1.15}, {"ears", 1.12}, {"trunk", 1.06}}, .pattern = "spotted", .colors = {{"coat", "#4a4a58"}, {"dark", "#2a2a34"}, {"light", "#f6f2ea"}, {"earIn", "#c99a92"}, {"nose", "#6a565a"}, {"eyes", "#2d1c16"}}}},
      {"himalayan", {.label = "Himalayan", .about = "White with its nose, ears, feet and tail in soot.", .size = 0.9, .body = {{"bulk", 0.86}, {"trunk", 1.12}, {"ears", 0.88}, {"head", 0.94}, {"fur", 0}}, .pattern = "points", .colors = {{"coat", "#3a302f"}, {"dark", "#241d1d"}, {"light", "#f5f0e8"}, {"eyes", "#c0323c"}, {"nose", "#2a2020"}, {"earIn", "#8d6862"}, {"rim", "#a05a58"}}}},
      {"angora", {.label = "Angora", .about = "A ball of wool with ears. The rabbit is somewhere inside.", .size = 1.05, .body = {{"fur", 1.85}, {"bulk", 1.05}, {"ears", 0.82}, {"head", 1.02}, {"muzzle", 0.6}, {"legs", 0.92}, {"tail", 1.2}}, .pattern = "plain", .colors = {{"coat", "#d9cdb9"}, {"dark", "#a89a86"}, {"light", "#f8f3e8"}, {"nose", "#d59a90"}, {"eyes", "#3d2a22"}}, .manner = {.tempo = 0.85}}},
      {"giant", {.label = "Giant", .about = "As heavy as a dog, with a dewlap and ears like oars.", .size = 1.85, .body = {{"bulk", 1.58}, {"head", 1}, {"ears", 1.42}, {"muzzle", 1.25}, {"legs", 1.02}, {"trunk", 1.16}, {"haunch", 1.1}, {"feet", 1.12}, {"fur", 0.45}, {"eyes", 0.88}}, .pattern = "plain", .colors = {{"coat", "#8a8f9a"}, {"dark", "#4d515c"}, {"light", "#c5c8cd"}, {"earIn", "#c9a49c"}, {"nose", "#6a5c60"}}, .manner = {.tempo = 0.8}}},
      {"dwarf", {.label = "Dwarf", .about = "A fist of fur with a round head and stubs for ears.", .size = 0.62, .body = {{"head", 1.36}, {"ears", 0.42}, {"muzzle", 0.35}, {"legs", 0.86}, {"trunk", 0.94}, {"haunch", 0.92}, {"bulk", 1.12}, {"eyes", 1.18}, {"feet", 0.88}, {"fur", 0.6}}, .options = {{"white", "blaze"}}, .pattern = "plain", .colors = {{"coat", "#7d5a40"}, {"dark", "#4a3324"}, {"light", "#f3e6d2"}, {"earIn", "#d3a090"}}, .manner = {.tempo = 1.15}}},
      {"hare", {.label = "Brown hare", .about = "Long legs, long ears with black tips, amber eyes: built to run.", .size = 1.45, .body = {{"legs", 1.55}, {"bulk", 0.8}, {"ears", 1.38}, {"head", 0.92}, {"muzzle", 1.25}, {"haunch", 1.08}, {"trunk", 1.14}, {"feet", 1.15}, {"fur", 0.2}}, .pattern = "hare", .colors = {{"coat", "#b08a58"}, {"dark", "#33281f"}, {"light", "#f3e8d2"}, {"rust", "#bf7a3c"}, {"eyes", "#c08a2c"}, {"earIn", "#cfa98f"}, {"nose", "#8a5f56"}}}},
      {"snowhare", {.label = "Snow hare", .about = "White for the winter but for the tips of its ears, on feet like snowshoes.", .size = 1.25, .body = {{"legs", 1.28}, {"bulk", 0.95}, {"ears", 1.05}, {"head", 0.96}, {"feet", 1.38}, {"haunch", 1.1}, {"fur", 0.85}}, .pattern = "snow", .colors = {{"coat", "#f2f1ee"}, {"dark", "#2f2c30"}, {"light", "#ffffff"}, {"eyes", "#5a3c22"}, {"earIn", "#cdb5ae"}, {"nose", "#8a6a66"}}}},
      {"kit", {.label = "Kit", .about = "Three weeks old: a head, two spoons for ears and a lot of nap.", .size = 0.46, .body = {{"head", 1.42}, {"ears", 0.5}, {"legs", 0.86}, {"trunk", 0.95}, {"feet", 0.8}, {"bulk", 0.92}, {"muzzle", 0.35}, {"eyes", 1.15}, {"haunch", 0.84}, {"fur", 0.45}}, .colors = {{"coat", "#a98c6a"}}, .manner = {.tempo = 1.15}}},
    },
    .skeleton = skeleton,
    .jawOpen = 8,
    .lidShut = 100,
    .flesh = flesh,
    .paint = paint,
    .parts = parts,
    .channels = {{"whisker", {"hair", "#efe8da", {}, false}}, {"eyeWhite", {"eye", "#241812"}}, {"lash", {"eye", "#2a1a14"}}},
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] - 0.02 && y > k.j("Head")[1] - 0.07 ? 2.2 : 1; },
    .manner = {.neck = -8, .head = 5, .tail = 0, .tailRun = 24, .wag = 0, .wagRate = 0.5, .graze = 40, .bend = 60},
    .gaits = {
      {"walk", {.time = 2.2, .stride = 3.1}},
      {"canter", {.time = 1.5, .stride = 7}},
      {"gallop", {.time = 1.32, .stride = 12.6}},
      {"stalk", {.time = 3.6, .stride = 1.7, .down = 0.72}},
    },
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_rabbit() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::rabbit());
}
}  // namespace fx
