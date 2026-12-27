#include "felids.h"

#include "clips/fight.h"

#include <mutex>

#include "../core/builder.h"
#include "../core/prims.h"
#include "clips/quadruped.h"
#include "gait.h"
#include "wear.h"

namespace fx::animals::felids {

namespace {

using namespace quadruped_clips;
using A = ClipContext;

const QuadJoints& JOINTS() {
  static const QuadJoints q{
    .body = {0.475, 0}, .loin = {0.485, -0.13}, .hips = {0.485, -0.27}, .chest = {0.465, 0.13},
    .neck = {{0.5, 0.265}, {0.525, 0.322}, {0.546, 0.37}}, .head = {0.562, 0.412}, .jaw = {0.562, 0.457},
    .tail = {{0.487, -0.385}, {0.44, -0.455}, {0.36, -0.505}, {0.265, -0.535}, {0.175, -0.565}, {0.11, -0.625}, {0.095, -0.7}, {0.125, -0.765}},
    .fore = {.x = 0.092, .foot = 0.08, .blade = {0.52, 0.17}, .shoulder = {0.4, 0.275}, .elbow = {0.285, 0.155}, .wrist = {0.092, 0.182}, .ball = {0.028, 0.215}},
    .hind = {.x = 0.086, .foot = 0.088, .hip = {0.45, -0.31}, .knee = {0.285, -0.195}, .hock = {0.142, -0.385}, .ball = {0.028, -0.335}},
  };
  return q;
}

}  // namespace

const Rec<SliderDef>& CAT_SLIDERS() {
  static const Rec<SliderDef> all{
    {"legs", {"Legs", 0.6, 1.4}},
    {"trunk", {"Length", 0.75, 1.25}},
    {"bulk", {"Bulk", 0.7, 1.4}},
    {"withers", {"Shoulders", 0.6, 1.6}},
    {"waist", {"Belly", 0.7, 1.3}},
    {"neck", {"Neck", 0.6, 1.3}},
    {"head", {"Head", 0.75, 1.45}},
    {"muzzle", {"Muzzle", 0.5, 1.3}},
    {"face", {"Width of its face", 0.8, 1.25}},
    {"paws", {"Paws", 0.75, 1.5}},
    {"tail", {"Tail", 0.25, 1.4}},
    {"ears", {"Ears", 0.6, 1.6}},
    {"eyes", {"Eyes", 0.8, 1.5}},
    {"fur", {"Fur", 0, 1.8, 0.3}},
  };
  return all;
}

CatForm formed(const Traits& t, const CatForm& f) {
  const auto& b = t.body;
  CatForm g = f;
  g.wide = g.wide * (0.4 + 0.6 * b["face"]);
  g.cheek = g.cheek * b["face"];
  g.belly = g.belly * b["waist"];
  g.fat = g.fat + 0.008 * b["fur"];
  return g;
}
double headOf(const Traits& t, const CatForm& f) { return f.head * t.body["head"] * (1 + 0.2 * t.toon); }
double snout(const Traits& t, const CatForm& f) { return 0.112 + 0.083 * t.body["muzzle"] * f.muzzle; }

Skel catSkeleton(const Traits& t, const CatForm& f) {
  const auto& b = t.body;
  const QuadJoints& Q = JOINTS();
  const double* withers = b.find("withers");
  const double hz = Q.head[1], big = headOf(t, f), more = ((withers ? *withers : 1) - 1) * 0.085, hy = Q.head[0] + more;
  // (higher at the shoulders than at the hips, or lower: the forelegs longer above the wrist, and all that hangs on them)
  const auto U = [&](const YZ& p) { return YZ{p[0] + more * clamp((p[1] - Q.hind.hip[1]) / (Q.fore.shoulder[1] - Q.hind.hip[1]), 0, 1), p[1]}; };
  const auto P = [&](const YZ& p) { return YZ{p[0] + more * smoothstep(0.06, 0.4, p[0]), p[1]}; };
  QuadJoints J = Q;
  for (YZ* p : {&J.body, &J.loin, &J.hips, &J.chest, &J.head, &J.jaw}) *p = U(*p);
  for (YZ& p : J.neck) p = U(p);
  for (YZ* p : {&J.fore.blade, &J.fore.shoulder, &J.fore.elbow, &J.fore.wrist}) *p = P(*p);
  J.eye = {f.eye[0], hy + f.eye[1], hz + f.eye[2]};
  J.ear = {{0.056, hy + 0.09, hz + 0.03}, {0.07, hy + 0.115, hz + 0.024}, {0.082, hy + 0.15, hz + 0.02}};
  J = shaped(J, {.legs = b["legs"], .trunk = b["trunk"], .neck = b["neck"], .tail = b["tail"], .head = big, .wide = 0.72 + 0.28 * b["bulk"] * f.chest});
  // (a tail that is longer than the legs are high lies out along the ground, and does not go into it)
  for (size_t i = 0; i < J.tail.size(); i++) {
    double& y = J.tail[i][0];
    const double low = 0.03 * f.tail[1] + 0.03 + 0.012 * double(i);
    if (y < low + 0.06) y = low + 0.06 * exp((y - low) / 0.06 - 1);
  }
  Skel s = quadruped(J);
  const V3 head = s.j("Head");
  s.bone("Tongue", "Jaw", {0, head[1] + -0.036 * big, head[2] + 0.075 * big});
  // the points of the shoulder blades, which rise over the back as the weight comes on a foreleg. They turn about a
  // place far behind them, so that turning lifts them (`blades`)
  const V3 c = s.j("LeftBlade");
  s.pair("Withers", "Chest", {c[0], c[1], c[2] - 0.17});
  return s;
}

namespace {

/** A paw: a broad pad, four toes, and the wrist pad behind it. */
void paw(Flesh& f, const V3& at, const Str& bone, double r) {
  const auto [x, y, z] = at;
  f.ball({.part = "paw", .bone = bone, .at = {x, y - 0.0285 + 0.0305 * r, z + 0.004}, .r = {0.042 * r, 0.031 * r, 0.047 * r}, .k = 0.016});
  for (const auto& [dx, dz, s] : {V3{-0.03, 0.021, 0.92}, V3{-0.0105, 0.036, 1}, V3{0.0115, 0.036, 1}, V3{0.031, 0.02, 0.92}})
    f.ball({.part = "paw", .bone = bone, .at = {x + dx * r, y - 0.028 + 0.0195 * r * s, z + 0.004 + dz * r}, .r = {0.0138 * r * s, 0.0195 * r * s, 0.0235 * r * s}, .k = 0.005});
}

/** The trunk: a deep chest, a long level back, a belly that is not drawn up much, a rump that falls away to the tail; and the neck, as thick as the head, from between the blades. */
void trunk(Kit& k, const CatForm& F, const Kit::Local& h) {
  Flesh& f = k.flesh;
  const double w = k.b("bulk"), hs = h.scale, fat = F.fat, g = w * F.chest, b = F.belly * w, hn = w * F.haunch;
  const V3 body = k.j("Body"), loin = k.j("Loin"), hips = k.j("Hips"), chest = k.j("Chest"), arm = k.j("LeftUpperArm");
  const double by = body[1], bz = body[2], ly = loin[1], lz = loin[2], hy = hips[1], hz = hips[2], cy = chest[1], cz = chest[2], sy = arm[1], sz = arm[2];
  f.tube({.part = "trunk", .bones = {"Hips", "Loin", "Body", "Chest"}, .keys = {
    {.p = {0, hy - 0.035, hz - 0.115}, .r = {0.052 * hn, 0.055 + fat, 0.06}},
    {.p = {0, hy - 0.03, hz - 0.02}, .r = {0.09 * hn + fat, 0.078 + fat, 0.09 * w}},
    {.p = {0, ly - 0.032, lz - 0.01}, .r = {0.096 * b + fat, 0.074 + fat, 0.112 * b + fat}},
    {.p = {0, by - 0.038, bz}, .r = {0.114 * (0.5 * b + 0.5 * g) + fat, 0.086 + fat, 0.126 * (0.55 * b + 0.45 * g) + fat}},
    {.p = {0, cy - 0.052, cz - 0.01}, .r = {0.12 * g + fat, 0.1 + fat, 0.137 * g + fat}},
    {.p = {0, sy + 0.032, sz - 0.03}, .r = {0.1 * g + fat, 0.1 + fat, 0.108 * g + fat}},
    {.p = {0, sy + 0.03, sz + 0.045}, .r = {0.062 * g + fat, 0.075, 0.075 * g + fat}},
  }, .k = 0.05});
  const V3 n1 = k.j("Neck1"), n2 = k.j("Neck2"), n3 = k.j("Neck3");
  const double nk = F.neck * (0.45 + 0.55 * w);
  f.tube({.part = "neck", .bones = {"Chest", "Neck1", "Neck2", "Neck3", "Head"}, .keys = {
    {.p = {0, n1[1] - 0.05, n1[2] - 0.05}, .r = {0.108 * nk + fat, 0.094 + fat, 0.118 * nk}},
    {.p = {0, n2[1] - 0.03, n2[2] - 0.01}, .r = {0.1 * nk + fat * 1.3, 0.088 + fat, 0.114 * nk + fat * 1.6}},
    {.p = {0, n3[1] - 0.012, n3[2]}, .r = {0.092 * nk + fat * 1.3, 0.08 + fat, 0.103 * nk + fat * 1.8}},
    {.p = h(0, 0.022, 0.02), .r = {0.066 * hs, 0.056 * hs, 0.068 * hs}},
  }, .k = 0.05});
  f.both([&] {
    // the points of the shoulder blades over the back
    const V3 q = k.j("LeftBlade");
    f.ball({.part = "blade", .bone = "LeftWithers", .at = {0.05 * (0.6 + 0.4 * g), q[1] - 0.012 + fat * 0.6, q[2] - 0.012}, .r = {0.03, 0.068, 0.056}, .k = 0.045, .turn = {-24, 0, 14}});
  });
}

/** The head: a long low vault, broad cheekbones, a heavy square muzzle. */
void face(Kit& k, const CatForm& F, const Kit::Local& h, double L) {
  Flesh& f = k.flesh;
  const double hs = h.scale, mz = k.b("muzzle") * F.muzzle;
  f.ball({.part = "head", .bone = "Head", .at = h(0, 0.044, 0.042), .r = {0.077 * hs, 0.062 * hs * F.dome, 0.088 * hs}, .k = 0.03 * hs});
  f.tube({.part = "head", .bones = {"Head"}, .keys = {
    {.p = h(0, 0.072 * F.dome, 0.06), .r = {0.05 * hs, 0.03 * hs}},
    {.p = h(0, 0.062 - 0.008 * F.dish, 0.118), .r = {0.031 * hs * F.bridge, 0.025 * hs}},
    {.p = h(0, 0.034, L - 0.016), .r = {0.024 * hs * F.bridge, 0.02 * hs}},
  }, .k = 0.022 * hs, .e = 2.5});
  f.tube({.part = "muzzle", .bones = {"Head"}, .keys = {
    {.p = h(0, 0.006, 0.075), .r = {0.057 * hs * F.wide, 0.036 * hs, 0.062 * hs * F.deep}},
    {.p = h(0, 0.002, 0.09 + 0.045 * mz), .r = {0.049 * hs * F.wide, 0.032 * hs, 0.06 * hs * F.deep}},
    {.p = h(0, 0.002, L - 0.022), .r = {0.037 * hs * F.wide, 0.03 * hs, 0.052 * hs * F.deep}},
  }, .k = 0.024 * hs, .e = 2.6, .cap = 0.7});
  f.ball({.part = "chin", .bone = "Jaw", .at = h(0, -0.052 * F.deep, L - 0.036), .r = {0.03 * hs * F.wide, 0.0215 * hs * F.chin, 0.033 * hs}, .k = 0.016 * hs});
  f.both([&] {
    f.ball({.part = "head", .bone = "Head", .at = h(0.05 * F.cheek, 0.018, 0.066), .r = {0.038 * hs, 0.046 * hs, 0.054 * hs}, .k = 0.028 * hs});
    f.ball({.part = "head", .bone = "Head", .at = h(F.eye[0] - 0.005, F.eye[1] + 0.0215, F.eye[2] - 0.008), .r = {0.027 * hs, 0.011 * hs, 0.026 * hs}, .k = 0.016 * hs, .turn = {0, 0, 14}});
    // the whisker pads
    f.ball({.part = "muzzle", .bone = "Head", .at = h(0.024 * F.wide, -0.01, L - 0.022), .r = {0.029 * hs * F.wide, 0.0295 * hs, 0.034 * hs}, .k = 0.008 * hs, .turn = {0, 0, 24}});
    f.dig({.cut = "socket", .at = h(F.eye[0] + 0.0015, F.eye[1], F.eye[2] + 0.004), .r = 0.88 * F.eyeR * k.b("eyes") * hs, .k = 0.008 * hs});
    // from the inner corner of the eye down beside the nose, and the fold of the cheek
    f.crease({h(F.eye[0] - 0.014, F.eye[1] - 0.012, F.eye[2] + 0.014), h(0.026 * F.wide, 0.028, 0.14), h(0.03 * F.wide, 0.018, L - 0.03)}, 0.007 * hs, 0.004 * hs);
    f.crease({h(0.056 * F.wide, 0.01, 0.112), h(0.058 * F.wide, -0.012, 0.102), h(0.048 * F.wide, -0.03, 0.088)}, 0.008 * hs, 0.0035 * hs);
    f.dig({.cut = "nostril", .at = h(0.0125 * F.bridge, 0.028, L + 0.001), .r = {0.0035 * hs, 0.0045 * hs, 0.007 * hs}, .k = 0.003 * hs});
  });
  f.crease({h(0, 0.024, L + 0.004), h(0, 0.006, L + 0.011), h(0, -0.03, L + 0.01)}, 0.0045 * hs, 0.005 * hs);
  f.crease({h(0, 0.112 * F.dome, 0.06), h(0, 0.092, 0.1), h(0, 0.078, 0.125)}, 0.008 * hs, 0.0035 * hs);
  // the mouth, lower than its corner in front, where the pads hang over it and part under the nose
  f.mouth({.corner = h(0, -0.021, 0.086), .tip = h(0, -0.036, L + 0.02), .open = 8, .gap = 0.0045 * hs, .sag = 0.002 * hs});
  // (called something else than the inside of the mouth, so that the paint has a say in it: dark lips, and red only behind them)
  f.cutAs("lips");
  f.dig({.cut = "mouth", .at = h(0, -0.03, (0.084 + L - 0.018) / 2), .r = {0.026 * hs * F.wide, 0.013 * hs, ((L - 0.102) / 2 + 0.004) * hs}, .k = 0.004});
  f.dig({.cut = "lip", .at = h(0, -0.036, L + 0.007), .r = {0.0085 * hs, 0.0095 * hs, 0.0085 * hs * min(1, mz)}, .k = 0.004 * hs});
}

void legs(Kit& k, const CatForm& F) {
  Flesh& f = k.flesh;
  const double w = k.b("bulk"), g = w * F.chest, hn = w * F.haunch, cy = k.j("Chest")[1], cz = k.j("Chest")[2];
  f.both([&] {
    const V3 sh = k.j("LeftUpperArm"), el = k.j("LeftForearm"), wr = k.j("LeftHand"), ba = k.j("LeftPaw"), hp = k.j("LeftThigh"), kn = k.j("LeftShin"), ho = k.j("LeftFoot"), bt = k.j("LeftToe");
    const double t = F.bone * (0.6 + 0.4 * w), pw = F.paw * k.b("paws") * (0.8 + 0.2 * w), ft = F.fat * 0.7;
    f.limb("fore", 0.045, [&] {
      f.tube({.part = "foreleg", .bones = {"LeftBlade", "LeftUpperArm", "LeftForearm", "LeftHand", "LeftPaw"}, .keys = {
        {.p = {sh[0] * 0.72, sh[1] + 0.095, sh[2] - 0.085}, .r = {0.04 * g + ft, 0.075}},
        {.p = {sh[0] * 0.98, sh[1] + 0.008, sh[2] - 0.035}, .r = {0.05 * g + ft, 0.074}},
        {.p = {el[0], (sh[1] + el[1]) / 2 - 0.012, (sh[2] + el[2]) / 2 - 0.004}, .r = {0.049 * t + ft, 0.07 * t}},
        {.p = {el[0], el[1] - 0.012, el[2] + 0.014}, .r = {0.043 * t + ft, 0.053 * t + ft, 0.054 * t + ft}},
        {.p = {el[0], lerp(el[1], wr[1], 0.55), lerp(el[2], wr[2], 0.55) + 0.006}, .r = {0.036 * t + ft, 0.041 * t + ft}},
        {.p = {wr[0], wr[1] + 0.012, wr[2] + 0.002}, .r = {0.032 * t + ft, 0.034 * t + ft}},
        {.p = {ba[0], ba[1] + 0.034, ba[2] - 0.016}, .r = {0.035 * t + ft * 0.6, 0.032 * t}},
      }, .k = 0.02, .side = {1, 0, 0}});
      paw(f, ba, "LeftPaw", pw);
    });
    f.limb("hind", 0.05, [&] {
      f.tube({.part = "hindleg", .bones = {"LeftThigh", "LeftShin", "LeftFoot", "LeftToe"}, .keys = {
        {.p = {hp[0] * 0.78, hp[1] + 0.004, hp[2] + 0.012}, .r = {0.056 * hn + ft, 0.092}},
        {.p = {kn[0] + 0.004, (hp[1] + kn[1]) / 2 + 0.006, (hp[2] + kn[2]) / 2 - 0.018}, .r = {0.055 * hn + ft, 0.083 * (0.5 + 0.5 * hn)}},
        {.p = {kn[0] + 0.004, kn[1] - 0.004, kn[2] - 0.028}, .r = {0.043 * t + ft, 0.056 * t + ft}},
        {.p = {ho[0], lerp(kn[1], ho[1], 0.55), lerp(kn[2], ho[2], 0.55) + 0.004}, .r = {0.031 * t + ft, 0.039 * t + ft}},
        {.p = {ho[0], ho[1] + 0.004, ho[2] + 0.006}, .r = {0.026 * t + ft * 0.8, 0.031 * t + ft * 0.6}},
        {.p = {bt[0], (ho[1] + bt[1]) / 2 + 0.004, (ho[2] + bt[2]) / 2}, .r = {0.028 * t + ft * 0.6, 0.027 * t}},
        {.p = {bt[0], bt[1] + 0.024, bt[2] - 0.006}, .r = {0.032 * t, 0.028 * t}},
      }, .k = 0.02, .side = {1, 0, 0}});
      paw(f, bt, "LeftToe", pw * 0.94);
    });
    // drawn in: the edge of the blade, the long muscle of the arm, the haunch, the tendon over the hock
    f.crease({{sh[0] * 0.75, sh[1] + 0.13, sh[2] - 0.16}, {sh[0] + 0.03, sh[1] + 0.04, sh[2] - 0.13}, {el[0] + 0.035, el[1] + 0.045, el[2] - 0.052}}, 0.014, 0.008);
    f.crease({{sh[0] * 0.9, sh[1] + 0.09, sh[2] - 0.02}, {sh[0] + 0.045, sh[1] + 0.005, sh[2] - 0.03}, {el[0] + 0.045, el[1] + 0.03, el[2] + 0.01}}, 0.011, 0.005);
    f.crease({{hp[0], hp[1] + 0.045, hp[2] + 0.095}, {hp[0] + 0.02, hp[1] - 0.04, hp[2] + 0.11}, {kn[0] + 0.035, kn[1] + 0.03, kn[2] + 0.028}}, 0.014, 0.008);
    f.crease({{hp[0] + 0.045, hp[1] - 0.02, hp[2] - 0.05}, {kn[0] + 0.05, kn[1] + 0.06, kn[2] - 0.075}, {kn[0] + 0.04, kn[1] - 0.02, kn[2] - 0.07}}, 0.012, 0.0045);
    f.crease({{ho[0] + 0.026 * t, ho[1] + 0.07, ho[2] + 0.028}, {ho[0] + 0.024 * t, ho[1] + 0.02, ho[2] + 0.02}}, 0.008, 0.004);
    // a few ribs, where it is lean
    if (F.fat < 0.012) for (int i = 0; i < 3; i++) f.crease({{0.1 * g, cy, cz - 0.075 - 0.036 * i}, {0.115 * g, cy - 0.06, cz - 0.09 - 0.036 * i}, {0.09 * g, cy - 0.125, cz - 0.075 - 0.036 * i}}, 0.009, 0.0028);
  });
}

void tail(Kit& k, const CatForm& F) {
  const List<Str>& bones = k.skel.roles.tail;
  const int m = static_cast<int>(bones.size());
  const auto r = [&](int i) { return lerp(0.0275 * F.tail[0], 0.0165 * F.tail[1], pow(double(i) / m, 0.8)) + F.fat * 0.5; };
  const V3 hips = k.j("Hips"), last = k.j(bones[m - 1]), was = k.j(bones[m - 2]);
  List<TubeKey> keys{{.p = {0, hips[1] - 0.012, hips[2] - 0.075}, .r = 0.034 * F.tail[0]}};
  for (int i = 0; i < m; i++) keys.push_back({.p = k.j(bones[i]), .r = r(i)});
  keys.push_back({.p = {0, last[1] + (last[1] - was[1]) * 0.55 + 0.018 * k.b("tail"), last[2] + (last[2] - was[2]) * 0.72}, .r = r(m)});
  k.flesh.limb("tail", 0.025, [&] { k.flesh.tube({.part = "tail", .bones = listOf<Str>("Hips", bones), .keys = keys, .k = 0.02}); });
}

}  // namespace

void catFlesh(Kit& k, const CatForm& F) {
  Flesh& f = k.flesh;
  const double L = snout(k.traits, F);
  const auto h = k.local("Head", headOf(k.traits, F));
  f.cell = 0.0125;
  trunk(k, F, h);
  face(k, F, h, L);
  legs(k, F);
  f.finer('y', 0, 0.066, 1.6);
  f.finer('y', h(0, -0.06, 0)[1], h(0, 0.1, 0)[1], 1.8);
  f.finer('z', h(0, 0, 0.075)[2], h(0, 0, L + 0.015)[2], 1.9);
  tail(k, F);
}

namespace {

/** The line of the lips: how high it is in the head's own units, so far ahead. */
double slitAt(double z, double L) { return lerp(-0.021, -0.036, clamp((z - 0.086) / (L - 0.066), 0, 1)); }

/** Small teeth between two fangs above and below, and the cheek teeth. */
void teeth(Kit& k, const CatForm& F, const Kit::Local& h, double L, double fang) {
  const double hs = h.scale, W = F.wide;
  const Skin head = k.on("Head"), jaw = k.on("Jaw");
  const auto up = [&](double x, double z) { return h(x * W, slitAt(z, L) + 0.006, z); };
  const auto low = [&](double x, double z) { return h(x * W, slitAt(z, L) - 0.008, z); };
  if (F.muzzle * k.b("muzzle") > 0.62) k.teeth({up(0.003, L - 0.013), up(0.0125, L - 0.016)}, 3, 0.0062 * hs, {0, -1, 0.1}, "Head");
  k.teeth({low(0.003, L - 0.02), low(0.01, L - 0.022)}, 3, 0.0058 * hs, {0, 1, 0.1}, "Jaw");
  k.teeth({up(0.036, 0.098), up(0.034, 0.128)}, 4, 0.0095 * hs, {0, -1, 0}, "Head");
  k.teeth({low(0.032, 0.096), low(0.03, 0.126)}, 4, 0.0095 * hs, {0, 1, 0}, "Jaw");
  k.sides([&](int s) {
    const V3 a = up(0.0215, L - 0.03);
    const double l = 0.024 * hs * fang, r = 0.0068 * hs * (0.5 + 0.5 * min(3.8, fang));
    const bool sabre = fang > 2;
    k.spike("tooth", {{a[0] * s, a[1] + 0.008 * hs, a[2]}, {a[0] * s * 1.02, a[1] - l * 0.5, a[2] + (sabre ? 0.006 : 0.003) * hs}, {a[0] * s, a[1] - l, a[2] - (sabre ? 0.024 : 0.004) * hs}}, r, head, {.cols = 8, .flat = sabre ? 0.62 : 1, .steps = 6});
    const V3 c = low(0.0175, L - 0.016);
    k.spike("tooth", {{c[0] * s, c[1] - 0.006 * hs, c[2]}, {c[0] * s * 1.05, c[1] + 0.009 * hs, c[2] + 0.002 * hs}, {c[0] * s, c[1] + 0.019 * hs, c[2] - 0.002 * hs}}, 0.0056 * hs, jaw, {.cols = 8, .steps = 5});
  });
}

}  // namespace

void catParts(Kit& k, const CatForm& F, const CatLook& o) {
  const double hs = headOf(k.traits, F), L = snout(k.traits, F), W = F.wide, big = k.b("eyes");
  const auto h = k.local("Head", hs);
  const Skin head = k.on("Head");
  const V3 eye = h(F.eye[0], F.eye[1], F.eye[2]);
  k.eye({.at = eye, .r = F.eyeR * big * hs, .dir = {0.36, 0.05, 1}, .iris = 0.84, .pupil = o.pupil == "slit" ? 0.62 : 0.4, .shape = o.pupil, .lid = o.lid - 90 * max(0, big - 1), .slant = o.slant * clamp(1 - 3 * (big - 1), 0.1, 1.4), .rim = 0.3, .glint = 0});
  // (the light in the eye lies flat on it, or it stands out through the shut lid)
  k.sides([&](int s, const Str& side) {
    const double r = F.eyeR * big * hs * (1 + 0.12 * k.traits.toon);
    const Vec3 z = Vec3(0.36 * s, 0.05, 1).normalize(), x = Vec3(0, 1, 0).cross(z).normalize(), y = Vec3().crossVectors(z, x);
    const Vec3 d = z.clone().multiplyScalar(0.8).addScaledVector(x, -0.3).addScaledVector(y, 0.48).normalize(), a = Vec3().crossVectors(y, d).normalize(), b = Vec3().crossVectors(d, a);
    Mat4 m = Mat4().makeBasis(a * (r * 0.24), b * (r * 0.27), d * (r * 0.05));
    m.setPosition(Vec3(eye[0] * s, eye[1], eye[2]).addScaledVector(d, r * 1.02));
    ball(k.sink("glint"), m, k.on(side + "Eye"), {.rows = 4, .cols = 8});
  });
  // the nose: a broad shield with its nostrils cut into its sides
  k.bead("nose", h(0, 0.0275, L - 0.002), {0.021 * hs * F.bridge, 0.0145 * hs, 0.0125 * hs}, head, {.rows = 10, .cols = 16, .warp = [](Vec3& p) {
    p.x *= 1 + 0.42 * p.y;
    p.z -= 0.25 * max(0, p.y);
    p.z -= 0.5 * exp(-pow((abs(p.x) - 0.62) / 0.2, 2) - pow((p.y + 0.25) / 0.3, 2));
  }});
  // the ears
  const double e = k.b("ears") * o.earBig;
  const auto E = [&](double x, double y, double z) { return h(0.056 + o.earAt[0] + x * e, 0.082 + o.earAt[1] + y * e, 0.03 + o.earAt[2] + z * e); };
  if (o.ear == "tufted") {
    k.ear({.line = {E(-0.004, -0.006, 0), E(0.012, 0.045, -0.004), E(0.022, 0.1, -0.004)}, .face = {0.35, 0.05, 1}, .wide = 0.036 * e * hs, .cup = 0.6, .thick = 0.008 * hs});
    const V3 tip = E(0.021, 0.092, -0.004);
    for (const int s : {1, -1}) for (const auto& [dx, l] : {V2{0, 1}, V2{0.004, 0.7}})
      k.lock({tip[0] * s, tip[1], tip[2]}, {s * (0.22 + dx * 20), 1, -0.15}, {.len = 0.044 * hs * l * e, .wide = 0.0065 * hs, .thick = 0.8, .skin = k.on(s > 0 ? "LeftEar2" : "RightEar2"), .on = "tuft"});
  } else {
    k.ear({.line = {E(-0.006, -0.012, 0.004), E(0.012, 0.026, 0), E(0.026, 0.06, 0.002)}, .face = {0.5, 0.05, 1}, .wide = [=](double v) { return 0.038 * e * hs * pow(max(0, sin(PI * (0.22 + 0.76 * pow(v, 1.5)))), 0.55); }, .cup = 0.62, .thick = 0.011 * hs, .rows = 11});
  }
  // fur in the ear, from its front edge over the hollow
  for (const int s : {1, -1}) for (int i = 0; i < 3; i++) {
    const V3 at = E(-0.008 + 0.012 * i, -0.002 + 0.006 * i, 0.012);
    k.lock({at[0] * s, at[1], at[2]}, {s * (0.55 - 0.25 * i), 1, 0.25}, {.len = 0.04 * e * hs, .wide = 0.0085 * hs, .thick = 0.4, .skin = k.on(s > 0 ? "LeftEar" : "RightEar"), .on = "earFur"});
  }
  teeth(k, F, h, L, o.fangs);
  const double z0 = h(0, 0, 0.075)[2], z1 = h(0, 0, 0.11)[2];
  k.cord("tongue", {h(0, -0.036, 0.07), h(0, -0.035, 0.1), h(0, -0.039, L - 0.045), h(0, -0.044, L - 0.026)}, Girth(0.005 * hs, 0.018 * hs * W), [&](const Vec3& p) {
    const double v = smoothstep(z0, z1, p.z);
    return k.skel.skin({{"Jaw", 1 - v}, {"Tongue", v}});
  });
  // whiskers, two rows on each pad (too thin for a line round them: `ink: false`)
  k.sides([&](int s) {
    for (int r = 0; r < 2; r++) for (int i = 0; i < 2; i++) {
      const Opt<Vec3> p = k.flesh.hit(h(0, 0.002 - 0.014 * r, L - 0.014 - 0.018 * i), {double(s), 0, 0.12}, 0.3);
      if (!p) continue;
      const double len = (0.085 + 0.025 * i + 0.012 * hash(r * 7 + i * 3 + (s > 0 ? 0 : 5))) * hs, bow = 0.022 * hs * (r ? 1.3 : 0.7);
      const Vec3 d = Vec3(s, 0.14 - 0.3 * r, -0.12 - 0.32 * i + 0.1 * hash(i + r * 5)).normalize();
      const auto line = filled(7, [&](int n) { const double f = n / 6.0; return p->clone().addScaledVector(d, len * f - 0.003).add(Vec3(0, -bow * f * f, -bow * 0.7 * f * f)); });
      sweep(k.sink("whisker"), line, [&](double f) { return 0.0019 * hs * (1 - 0.6 * f); }, head, {.cols = 4, .caps = true});
    }
  });
  const double pw = F.paw * k.b("paws") * (0.8 + 0.2 * k.b("bulk"));
  const auto claws = [&](const Str& bone, double r) {
    const V3 j = k.j("Left" + bone);
    k.claws(bone, mapped(std::array{V2{-0.03, 0.021}, V2{-0.0105, 0.036}, V2{0.0115, 0.036}, V2{0.031, 0.02}}, [&](const V2& d) { return V3{j[0] + d[0] * r, j[1] - 0.028 + 0.017 * r, j[2] + (d[1] + 0.021) * r}; }), 0.02 * r, 0.0048 * r, {.drop = 0.6});
  };
  claws("Paw", pw);
  claws("Toe", pw * 0.94);
}

void catFur(Kit& k, const CatForm& F, double much, const CatFur& o) {
  const double hs = headOf(k.traits, F), cy = k.j("Chest")[1];
  const auto h = k.local("Head", hs);
  const ShagOptions one{.wide = 0.0165, .droop = 0.12, .points = 4, .on = "fur", .gap = 0.027, .rise = 0.3};
  if (much > 0.35) {
    const double len = 0.05 * much;
    ShagOptions bib = one;
    bib.len = len;
    bib.way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.25, -1, -0.3); };
    k.shag([&](const ShagAt& q) { return (q.part == "neck" && q.round < -12) || (q.part == "trunk" && q.s > 0.84 && q.y < cy - 0.02) ? 0.9 : 0.0; }, bib);
    ShagOptions belly = one;
    belly.len = len * 0.9;
    belly.rise = 0.25;
    belly.way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.2, -0.7, -0.8); };
    k.shag([](const ShagAt& q) { return q.part == "trunk" && q.round < -42 && q.s < 0.86 && q.s > 0.12 ? 0.9 : 0.0; }, belly);
    ShagOptions breech = one;
    breech.gap = 0.021;
    breech.wide = 0.0135;
    breech.len = len * 0.8;
    breech.rise = 0.22;
    breech.way = [](const Vec3&, const Vec3&) { return Vec3(0, -1, -0.3); };
    breech.on = "breech";
    k.shag([](const ShagAt& q) { return (q.part == "hindleg" && q.s > 0.1 && q.s < 0.5 && q.n.z < -0.72) || (q.part == "foreleg" && q.s > 0.22 && q.s < 0.55 && q.n.z < -0.7) ? 0.95 : 0.0; }, breech);
  }
  if (o.tail > 0.1) {
    ShagOptions brush = one;
    brush.len = 0.038 * o.tail;
    brush.gap = 0.022;
    brush.rise = 0.2;
    brush.on = "lock";
    k.shag([](const ShagAt& q) { return q.part == "tail" && q.s > 0.1 ? 0.95 : 0.0; }, brush);
  }
  if (o.cheeks > 0.1) {
    const V3 to = h(0, 0.052, 0.07), from = h(0, -0.07, -0.012);
    k.shag([&](const ShagAt& q) { return (q.part == "head" || q.part == "neck" || q.part == "muzzle") && q.z > from[2] && q.z < to[2] && q.y > from[1] && q.y < to[1] && abs(q.n.x) > 0.3 ? 1.0 : 0.0; },
      {.len = 0.055 * o.cheeks * hs, .wide = 0.0125 * hs, .droop = 0.1, .points = 5, .on = "ruff", .gap = 0.0165 * hs, .rise = 0.36, .way = [](const Vec3& p, const Vec3&) { return Vec3(sign(p.x) * 0.4, -1, -0.5); }});
  }
}
const Rec<ChannelLook>& CAT_CHANNELS() {
  static const Rec<ChannelLook> all{{"whisker", {.kind = "hair", .color = "#f6efe2", .ink = false}}, {"claw", {"leather", "#5a4b3c"}}, {"nose", {"rubber", "nose"}}, {"tongue", {"skin", "tongue"}}};
  return all;
}

// ---- paint ---------------------------------------------------------------------------------------------------------------------------------------
double brush(const Spot& p, const List<V3>& line, double wide, const BrushOptions& o) {
  const double x = o.mirrored ? abs(p.x) : p.x, X = o.seen == 0 ? 0 : 1, Y = o.seen == 1 ? 0 : 1, Z = o.seen == 2 ? 0 : 1;
  double m = INF, run = 0, at = 0;
  for (size_t i = 0; i + 1 < line.size(); i++) {
    const V3 &a = line[i], &b = line[i + 1];
    const double dx = (b[0] - a[0]) * X, dy = (b[1] - a[1]) * Y, dz = (b[2] - a[2]) * Z, l2 = either(dx * dx + dy * dy + dz * dz, 1e-12);
    const double t = clamp(((x - a[0]) * dx + (p.y - a[1]) * dy + (p.z - a[2]) * dz) / l2, 0, 1), l = sqrt(l2);
    const double ex = (x - a[0]) * X - dx * t, ey = (p.y - a[1]) * Y - dy * t, ez = (p.z - a[2]) * Z - dz * t, d = ex * ex + ey * ey + ez * ez;
    if (d < m) m = d, at = run + t * l;
    run += l;
  }
  m = sqrt(m);
  if (m > wide * 1.3) return 0;
  const double u = at / either(run, 1), b = o.belly, w = wide * pow(u < b ? lerp(o.blunt, 1, u / b) : lerp(1, o.blunt, (u - b) / (1 - b)), 0.7), s = max(0.0012, wide * o.soft);
  return 1 - smoothstep(w - s / 2, w + s / 2, m + (noise(p.x, p.y, p.z, wide * 1.6, 3) - 0.5) * wide * 0.35);
}
const Lay& layOf(const Traits& t, const CatForm& F) {
  return t.kept.get<Lay>([&] {
    const Skel s = catSkeleton(t, F);
    const auto y = [&](std::string_view n) { return s.j(n)[1]; };
    const auto z = [&](std::string_view n) { return s.j(n)[2]; };
    return Lay{.top = y("Loin") + 0.045 + F.fat, .low = y("Loin") - 0.14 * F.belly, .hind = {y("LeftShin") + 0.045, z("LeftShin") + 0.035}, .fore = {y("LeftForearm") + 0.05, z("LeftForearm") - 0.03}, .neck = {y("Neck2"), z("Neck2")}, .elbow = y("LeftForearm"), .knee = y("LeftShin")};
  });
}
double tigerStripes(const Spot& p, const Lay& J, const StripeOptions& o) {
  const double gap = o.gap, fat = o.fat, seed = o.seed, reach = o.reach, hy = J.hind[0], hz = J.hind[1], R = 0.17;
  const bool leg = p.part == "hindleg" || p.part == "foreleg" || p.part == "paw", fore = p.part == "foreleg" || (p.part == "paw" && p.z > 0);
  // where it is along the animal (`at`), and how far from the belly to the back (`v`)
  double at = p.z, v = (p.y - J.low) / (J.top - J.low), thin = 1;
  if (p.part == "paw") return 0;
  if (leg && fore) {
    // the forelegs have few, and those thin, mostly behind and inside
    const double k = smoothstep(J.elbow + 0.06, J.elbow + 0.01, p.y);
    thin = 1 - smoothstep(J.elbow + 0.005, J.elbow + 0.055, p.y);
    if (p.y > J.elbow + 0.06) {
      thin = 0.55 * smoothstep(J.elbow + 0.08, J.elbow + 0.15, p.y);
    } else {
      at = p.y * 1.25 + 7;
      v = 0.75 - (p.round + 90) / 230;
      thin *= 0.72 * k;
    }
  } else if (p.z < hz) {
    const double a = atan2(hz - p.z, max(p.y - hy, 0));
    at = p.y > hy ? hz - a * R : hz - (PI / 2) * R - (hy - p.y);
    if (p.y > hy) v = min(1.1, sqrt(pow(hz - p.z, 2) + pow(p.y - hy, 2)) / 0.19);
    else if (leg) v = 0.82 - (p.round + 90) / 260;
  } else if (p.z > J.fore[1] + 0.06) {
    v = (p.y - J.neck[0] + 0.09) / 0.17;
  }
  if (leg && p.nx * p.side < -0.25) thin *= 0.75;
  // the lines wander, and lean back as they come down
  const double bend = (noise(p.x * 0.6, p.y, p.z, 0.075, seed) - 0.5) * gap * 1.5 + (leg ? 0 : (1 - v) * (1 - v) * gap * 0.9), u = (at + bend) / gap, i0 = floor(u);
  double out = 0;
  for (double i = i0 - 1; i <= i0 + 1; i++) {
    const double q = i * 3.1 + seed * 17 + (leg && fore ? 400 : 0) + (p.side > 0 ? 0 : 0.37), h1 = hash(q), h2 = hash(q + 0.41), h3 = hash(q + 0.73), c = i + 0.5 + (h1 - 0.5) * 0.42, d = (u - c) * gap;
    // from the back down, or up from the belly between two of them
    const bool up = h2 > 0.8 && !leg;
    const double from = up ? -0.12 : 1.25, to = up ? 0.42 + 0.3 * h3 : lerp(0.34, -0.22, h3) + (1 - reach) * 0.5, s = (v - from) / (to - from);
    if (s < 0 || s > 1) continue;
    const double w = gap * 0.27 * fat * thin * (0.7 + 0.55 * h1) * pow(min(1, s < 0.5 ? 0.42 + 1.16 * s : 2 * (1 - s)), 0.75), split = h3 > 0.52 && !up ? gap * 0.24 * pow(max(0, sin(PI * clamp((s - 0.16) / 0.72, 0, 1))), 0.8) : 0;
    const double e = abs(abs(d) - split) - (split ? w * 0.72 : w);
    // (as wide as it is drawn or not at all: what is thinner than the brush would be grey)
    if (w > 0.0011) out = max(out, 1 - smoothstep(-0.0011, 0.0011, e));
  }
  return out;
}
double tailRings(const Spot& p, double n, double fill, double tip, double seed) {
  const double s = p.s + (noise(p.x, p.y, p.z, 0.03, seed) - 0.5) * 0.035, u = s * n, f = abs(u - floor(u) - 0.5) * 2, w = fill * (0.7 + 0.5 * s) * (0.85 + 0.3 * hash(floor(u) + seed)) * (p.round < -40 && s < 0.7 ? 0.35 : 1);
  return max(edge(s, tip, 0.02), s > 0.06 ? 1 - edge(f, w, 0.1) : 0);
}

const HeadSpace& headSpace(const Traits& t, const CatForm& F) {
  return t.kept.get<HeadSpace>([&] {
    const V3 head = catSkeleton(t, F).j("Head");
    const double hs = headOf(t, F);
    return HeadSpace{.h = {{0, head[1], head[2]}, hs}, .hs = hs, .L = snout(t, F)};
  });
}
bool catTags(Spot& p, const Rec<RGB>& c) {
  if (p.on == "earFur") p.set(c["light"]);
  else if (p.on == "earIn") p.set(c["earIn"]);
  else return false;
  return true;
}
void catFace(Spot& p, const Rec<RGB>& c, const HeadSpace& at, const CatForm& F, const FaceMarks& o) {
  const auto& h = at.h;
  const RGB &light = c["light"], &dark = c["dark"];
  const auto [ex, ey, ez] = F.eye;
  const double hs = at.hs, L = at.L, x = abs(p.x) / hs, y = (p.y - h.j[1]) / hs, z = (p.z - h.j[2]) / hs, W = F.wide, wob = (noise(p.x, p.y, p.z, 0.02, 5) - 0.5) * 0.008, white = o.white, slit = slitAt(z, L);
  if (p.on == "lid") return void(p.mix(light, 0.3).tone(1.12));  // (it lies folded in the socket at rest and has the shadow of it baked in)
  if (p.cut == "lip") return void(p.set(dark));
  if (p.cut == "lips") return void(p.set(dark).mix(c["mouth"], (1 - edge(x, (0.044 - 0.006 * smoothstep(0.1, L, z)) * W, 0.004)) * (1 - edge(z, L - 0.016, 0.004))));
  // chin, lips and the side of the muzzle, up to a line that rises from the corner of the mouth to the nose
  if (p.part == "chin") p.mix(light, white);
  if (p.part == "muzzle" || p.part == "head") {
    p.mix(light, white * edge(z, 0.104, 0.012) * (1 - edge(y + wob, 0.004 + 0.016 * smoothstep(0.12, L, z), 0.007)));
    p.mix(light, 0.85 * white * (1 - edge(y + wob, -0.03, 0.012)) * edge(z, 0.045, 0.03));
    p.mix(light, o.brow * white * brush(p, {h(ex - 0.016, ey + 0.0175, ez + 0.014), h(ex + 0.002, ey + 0.027, ez + 0.006), h(ex + 0.022, ey + 0.032, ez - 0.012)}, 0.0085 * hs, {.mirrored = true, .blunt = 0.5}));
    p.mix(light, o.brow * white * brush(p, {h(ex - 0.012, ey - 0.021, ez + 0.012), h(ex + 0.008, ey - 0.026, ez + 0.002), h(ex + 0.026, ey - 0.018, ez - 0.012)}, 0.0085 * hs, {.mirrored = true, .blunt = 0.5}));
  }
  // the dark corner of the eye, running down beside the nose
  if (o.tearTo == "mouth") p.mix(dark, 0.95 * brush(p, {h(0, ey - 0.002, ez + 0.009), h(0, 0.036, ez + 0.012), h(0, 0.016, ez + 0.009), h(0, -0.004, ez - 0.001), h(0, -0.022, ez - 0.012)}, 0.0062 * hs, {.belly = 0.5, .blunt = 0.7, .seen = 0}) * edge(x, 0.02, 0.004) * (1 - edge(y, 0.056, 0.004)));
  else if (o.tear != 0) p.mix(dark, 0.92 * brush(p, {h(ex - 0.011, ey - 0.004, ez + 0.012), h(ex - 0.018, ey - 0.018, ez + 0.02), h(0.02 * F.bridge, 0.036, lerp(ez, L, 0.42))}, 0.0045 * hs * o.tear, {.mirrored = true, .belly = 0.15}));
  if (p.part == "muzzle" || p.part == "chin") {
    // the lips, dark at their edge, and the split under the nose
    p.mix(dark, o.lips * (1 - edge(abs(y - slit), 0.0052, 0.003)) * edge(z, 0.09, 0.008));
    p.mix(dark, 0.85 * brush(p, {h(0, 0.022, L + 0.006), h(0, -0.03, L + 0.008)}, 0.0028 * hs, {.blunt = 0.7}));
    if (o.dots != 0 && y > slit + 0.007) for (int r = 0; r < 3; r++) for (int i = 0; i < 4; i++) {
      const double dy = y - (0.006 - 0.0105 * r), dz = z - (L - 0.006 - 0.0125 * i - (r % 2) * 0.006), d = sqrt(dy * dy + dz * dz);
      if (d < 0.005 && x > 0.016 * W) p.mix(dark, 0.85 * o.dots * (1 - edge(d, 0.0025, 0.0014)));
    }
  }
}

// ---- spots: strewn over the skin itself, each with its own way of lying -----------------------------------------------------------------------------
namespace {

/** One rosette or spot: where it is, which way along and across the animal lie there, how big, a number of its own, and what kind. */
struct Mark { double x, y, z; V3 u, v; double r, id; int kind; };
/** The marks near each cell of space. */
struct Strewn { std::unordered_map<int, List<Mark>> near; };
/** What the skin of an animal is like, whatever its colours and its seed are. */
struct Shape {
  Rec<double> body;
  Rec<Str> options;
  double toon = 0;
  bool operator==(const Shape&) const = default;
};
/** The skin of a shape: where its vertices are, the ways out there, and what each lies on. */
struct Ground {
  struct At { Str part; double s, round; };
  Floats pos, nor;
  List<At> at;
};
/** The grounds of the last dozen shapes (more than are ever changed at a time), the newest last. Animals may be built on several threads. */
struct Grounds {
  std::mutex lock;
  List<std::pair<Shape, std::shared_ptr<const Ground>>> all;
};
Grounds& grounds() {
  static Grounds g;
  return g;
}
Shape shapeOf(const Traits& t) { return {t.body, t.options, t.toon}; }
std::shared_ptr<const Ground> groundOf(const Traits& t) {
  const Shape key = shapeOf(t);
  Grounds& g = grounds();
  const std::lock_guard held(g.lock);
  for (const auto& [shape, ground] : g.all) if (shape == key) return ground;
  return nullptr;
}

}  // namespace

void sowOn(Kit& k) {
  const FleshMesh& m = *k.skinMesh;
  auto ground = std::make_shared<Ground>();
  for (size_t i = 0; i < m.form.size(); i++) {
    if (m.dug[i]) continue;
    const float *pos = &m.pos[i * 3], *nor = &m.nor[i * 3];
    const Place q = k.flesh.place(m.form[i], pos[0], pos[1], pos[2]);
    ground->at.push_back({Str(q.part), q.s, q.round});
    ground->pos.insert(ground->pos.end(), pos, pos + 3);
    ground->nor.insert(ground->nor.end(), nor, nor + 3);
  }
  const Shape key = shapeOf(k.traits);
  Grounds& g = grounds();
  const std::lock_guard held(g.lock);
  std::erase_if(g.all, [&](const auto& e) { return e.first == key; });
  g.all.emplace_back(key, std::move(ground));
  if (g.all.size() > 12) g.all.erase(g.all.begin());
}

namespace {

constexpr double CELL = 0.03, BIG = 0.08;
int slot(int x, int y, int z) { return (x + 128) | ((y + 128) << 8) | ((z + 128) << 16); }
int cellOf(double v, double size) { return toInt(floor(v / size)); }

Strewn strew(const Traits& t, const Sow& sow) {
  Strewn out;
  const auto g = groundOf(t);
  if (!g) return out;
  struct Taken { double x, y, z, gap; };
  std::unordered_map<int, List<Taken>> taken;
  const auto big = [](double x, double y, double z) { return (cellOf(x, BIG) + 64) | ((cellOf(y, BIG) + 64) << 8) | ((cellOf(z, BIG) + 64) << 16); };
  // the places in an order of chance
  const int n = static_cast<int>(g->at.size());
  const Doubles chance = filled(n, [&](int i) { return hash(i * 1.7 + 31 * t.seed); });
  List<int> order(n);
  std::iota(order.begin(), order.end(), 0);
  std::stable_sort(order.begin(), order.end(), [&](int a, int b) { return chance[a] < chance[b]; });
  const auto put = [&](int i, double r, int kind) {
    const Vec3 at = Vec3().fromArray(g->pos, i * 3), N = Vec3().fromArray(g->nor, i * 3);
    // along the body on the trunk, down the leg on a leg
    const Str& part = g->at[i].part;
    Vec3 d = part.find("leg") != Str::npos || part.find("paw") != Str::npos ? Vec3(0, -1, 0) : Vec3(0, 0.25, 1);
    d.addScaledVector(N, -d.dot(N)).normalize();
    const Vec3 v = Vec3().crossVectors(N, d);
    const double id = hash(i * 0.77 + t.seed * 5);
    const Mark m{at.x, at.y, at.z, d.toArray(), v.toArray(), r * (0.84 + 0.34 * id), id, kind};
    const double R = m.r * 1.45;
    for (int e = cellOf(at.x - R, CELL); e <= cellOf(at.x + R, CELL); e++)
      for (int f = cellOf(at.y - R, CELL); f <= cellOf(at.y + R, CELL); f++)
        for (int c = cellOf(at.z - R, CELL); c <= cellOf(at.z + R, CELL); c++) out.near[slot(e, f, c)].push_back(m);
  };
  const auto free = [&](double x, double y, double z, double gap) {
    for (int e = -1; e <= 1; e++) for (int f = -1; f <= 1; f++) for (int c = -1; c <= 1; c++) {
      const auto near = taken.find(big(x + e * BIG, y + f * BIG, z + c * BIG));
      if (near == taken.end()) continue;
      for (const Taken& q : near->second) {
        const double m = (q.gap + gap) / 2;
        if (pow(q.x - x, 2) + pow(q.y - y, 2) + pow(q.z - z, 2) < m * m) return false;
      }
    }
    return true;
  };
  // the marks first, and then small dots where there is room between them (`fill`)
  for (const bool second : {false, true}) for (const int i : order) {
    const Ground::At& q = g->at[i];
    const double x = g->pos[i * 3], y = g->pos[i * 3 + 1], z = g->pos[i * 3 + 2];
    const Opt<Sown> s = sow({q.part, q.s, q.round, x, y, z, {g->nor[i * 3], g->nor[i * 3 + 1], g->nor[i * 3 + 2]}});
    if (!s || (second && !s->fill)) continue;
    const double gap = second ? s->fill * 3.6 : s->gap;
    if (!free(x, y, z, gap)) continue;
    taken[big(x, y, z)].push_back({x, y, z, gap});
    put(i, second ? s->fill : s->r, second ? 0 : s->kind);
  }
  return out;
}

}  // namespace

V2 marks(const Spot& p, const Traits& t, const Sow& sow) {
  const Strewn& s = t.kept.get<Strewn>([&] { return strew(t, sow); });
  V2 out{0, 0};
  const auto l = s.near.find(slot(cellOf(p.x, CELL), cellOf(p.y, CELL), cellOf(p.z, CELL)));
  if (l == s.near.end()) return out;
  const double wob = noise(p.x, p.y, p.z, 0.011, 3) - 0.5;
  for (const Mark& m : l->second) {
    const double dx = p.x - m.x, dy = p.y - m.y, dz = p.z - m.z;
    if (dx * dx + dy * dy + dz * dz > m.r * m.r * 2.1) continue;
    const double a = (dx * m.u[0] + dy * m.u[1] + dz * m.u[2]) / (m.r * 1.1), b = (dx * m.v[0] + dy * m.v[1] + dz * m.v[2]) / (m.r * 0.92), q = atan2(b, a), soft = 0.0022 / m.r;
    const double rr = sqrt(a * a + b * b) / (1 + 0.13 * sin(q * 3 + m.id * 20) + 0.07 * sin(q * 5 + m.id * 47)) + wob * 0.3;
    if (m.kind == 0) {
      out[0] = max(out[0], 1 - edge(rr, 0.82, soft * 1.4));
      continue;
    }
    const double n = m.kind == 2 ? 4 + floor(m.id * 2.9) : m.kind == 3 ? 2 : 3 + floor(m.id * 1.9), open = cos(n * q + m.id * 40), wide = m.kind == 3 ? 0.36 : m.kind == 2 ? 0.27 : 0.4;
    const double gap = edge(open, m.kind == 2 ? 0.86 : m.kind == 3 ? 0.9 : 0.72, 0.16), ring = (1 - edge(abs(rr - 1 + wide / 2), (wide / 2) * (1 - 0.35 * max(0, open)), soft)) * (1 - gap);
    out[0] = max(out[0], ring);
    out[1] = max(out[1], 1 - edge(rr, 0.9, soft));
    if (m.kind == 2) for (int i = 0; i < 1 + floor(m.id * 2.6); i++) {
      const double c = m.id * 31 + i * 2.6, e = hypot(a - 0.26 * cos(c), b - 0.26 * sin(c));
      out[0] = max(out[0], 1 - edge(e, 0.15 + 0.05 * hash(i + m.id * 9), soft));
    }
  }
  return out;
}

// ---- how a big cat moves ----------------------------------------------------------------------------------------------------------------------------
const Rec<Gait>& CAT_GAITS() {
  static const Rec<Gait> all{
    {"walk", {.time = 1.24, .stride = 1.56, .down = 0.64, .beats = {{"HL", 0}, {"FL", 0.21}, {"HR", 0.5}, {"FR", 0.71}}, .lift = {0.13, 0.1}, .flex = {62, 16}, .curl = 56, .tip = 30, .carry = -0.025, .bob = {.much = 0.016, .times = 2, .at = 0.12}, .sway = 0.04, .roll = 3.4, .bend = 6.5, .nod = {.much = 2, .times = 2, .at = 0.05}}},
    {"trot", {.stride = 2.1, .lift = {0.22, 0.17}, .carry = -0.04}},
    {"canter", {.stride = 3.1, .carry = -0.05, .arch = {.much = 15, .at = 0}}},
    {"gallop", {.stride = 4.6, .lift = {0.38, 0.29}, .flex = {51, 24}, .carry = -0.08, .arch = {.much = 34, .at = 0.93}}},
    {"slink", {.time = 0.7, .flex = {66, 18}, .curl = 54}},
    {"stalk", {.time = 2.4, .stride = 1.1, .down = 0.76, .lift = {0.15, 0.1}, .flex = {56, 12}, .curl = 46, .tip = 14, .carry = -0.36, .bob = {.much = 0.006, .times = 2, .at = 0.1}, .sway = 0.03, .roll = 3.4, .bend = 7, .nod = {.much = 0, .times = 2, .at = 0}}},
    {"sprint", {.time = 0.42, .stride = 6, .down = 0.14, .beats = {{"HL", 0}, {"HR", 0.07}, {"FR", 0.45}, {"FL", 0.54}}, .lift = {0.42, 0.32}, .ahead = {0.05, 0.05}, .flex = {42, 28}, .curl = 50, .tip = 40, .carry = -0.07, .bob = {.much = 0.07, .times = 1, .at = 0.88}, .pitch = {.much = 7, .at = 0.14}, .arch = {.much = 46, .at = 0.92}, .sway = 0, .roll = 0.6, .bend = 0, .nod = {.much = 6, .times = 1, .at = 0.66}}},
  };
  return all;
}
void blades(APose& p) {
  for (const auto& [id, bone] : {std::pair{"FL", "LeftWithers"}, std::pair{"FR", "RightWithers"}}) {
    const LegPose& g = p.legs[id];
    const double on = (1 - g.free) * (1 - smoothstep(0, 0.06, g.up - max(0, p.y))), mid = max(0, 1 - abs(g.ahead) * 1.6), low = clamp(-p.y, 0, 0.5) * (1 - p.lie * 0.6) * (1 - smoothstep(8, 34, p.up));
    p.turn(bone, -(on * (-3 + 9 * mid) - (1 - on) * 4 + 30 * low), 0, 0);
  }
}
void flick(APose& p, double a, double up) {
  const List<Str>& t = p.skel.roles.tail;
  const int n = static_cast<int>(t.size());
  for (int i = max(1, n - 4); i < n; i++) p.turn(t[i], up * 0.4, a * (0.3 + 0.24 * (i - n + 4)));
}
void rear(APose& p, const A& a, double deg, double sink) {
  const Vec3 &root = p.skel.at[0], &hip = p.skel.where("LeftThigh");
  const double dz = (root.z - hip.z) / a.L, dy = (root.y - hip.y) / a.L, r = (deg * PI) / 180;
  p.up += deg;
  p.y += dz * sin(r) - dy * (1 - cos(r)) - sink;
  p.z -= dz * (1 - cos(r)) + dy * sin(r);
}
void crouch(APose& p, const A& a, double k) {
  p.y -= 0.42 * k;
  p.up += 3 * k;
  p.leg("F", {.out = 0.03 * k, .ahead = 0.1 * k});
  p.leg("H", {.ahead = 0.2 * k, .tip = 16 * k, .splay = 8 * k});
  p.spine({.arch = 7 * k});
  p.neck({.up = -orElse(a.manner.neck, 0) * k - 14 * k}).level(0.9);
}
void sitCat(APose& p, const A& a, double k) {
  sit(p, k, a);
  p.up += 3 * k;
  p.y += 0.02 * k;
  p.tail({.up = 104 * k, .curl = -26 * k});
  // the tail laid round to its left along the ground, however the hips are tipped (degrees nose up, less what the tail itself is raised)
  const List<Str>& t = p.skel.roles.tail;
  const double deg = 205 * k, r = (-42 * k * PI) / 180, n = double(t.size());
  for (const Str& b : t) p.turn(b, 0, (-deg * cos(r)) / n, (-deg * sin(r)) / n);
}
void stoop(APose& p, double k, double over, double pitch) {
  p.y -= 0.12 * k;
  // (the neck comes down late, when the head is level, or the chin goes through the ground on the way)
  over += 0.3 * sin(PI * clamp(k, 0, 1));
  p.muzzle = {.k = k, .y = over, .pitch = -pitch};
  p.shift("FL", {.out = 0.05 * k, .ahead = 0.16 * k});
  p.shift("FR", {.out = 0.05 * k, .ahead = -0.02 * k});
}
void openStride(APose& p, double u, double much) {
  const double s = cos(2 * PI * (u - 0.36));
  for (const LegDef& l : p.skel.legs) {
    LegPose& g = p.legs[l.id];
    const double k = smoothstep(0.02, 0.2, g.up);
    g.ahead += (l.kind == "fore" ? 1 : -1) * much * s * k;
  }
}

namespace {

/** A slider of the animal a clip is for, 1 where nothing is said. */
double slider(const A& a, std::string_view name) {
  const double* v = a.body.find(name);
  return v ? *v : 1;
}
/** How high a nose is over the ground, in leg lengths, when the chin lies on it: by how big the head is for the legs, and a cub's is. */
double chinDown(const A& a) { return (0.1 * slider(a, "head")) / a.L; }
/** The head laid on the forelegs, `k` of the way. */
void napping(APose& p, const A& a, double k) {
  p.muzzle = {.k = k, .y = chinDown(a) + 0.08 + 0.75 * sin(PI * clamp(k, 0, 1)), .pitch = -4};
  p.neck({.left = 13 * k}).head({.tilt = 9 * k});
  p.tail({.up = -34, .curl = -34, .sweep = 88 + 50 * k});
  p.ears({.back = 14 * k, .out = 8 * k});
}
void dead(APose& p, const A& a, double k) {
  p.neck({.up = -(orElse(a.manner.neck, 0) + 12) * k}).head({.up = -10 * k});
  p.jaw(13 * k);
  p.turn("Tongue", 0, -16 * k, 0);
  p.tail({.up = -orElse(a.manner.tail, 0) * k});
  p.ears({.back = 16 * k});
}
/** On its side with its head up and its legs stretched out, `k` of the way over; `s` looks about. */
void lounge(APose& p, const A& a, double k, double s) {
  const double paws = max(0, slider(a, "paws") - 1), f = smoothstep(0.05, 0.8, k);
  p.roll += 64 * k;
  p.lie = smoothstep(0, 0.6, k);
  p.sink = (-0.02 - 0.3 * paws) * k - (0.42 + 0.5 * paws) * k * (1 - k);
  p.up += 7 * k;
  p.leg("FL", {.splay = 8, .free = f, .joints = {34, 14, -10, -14}});
  p.leg("FR", {.splay = -13, .free = f, .joints = {50, 8, -12, -20}});
  p.leg("HL", {.splay = 8, .free = f, .joints = {22, -20, 14, -14}});
  p.leg("HR", {.splay = -8, .free = f, .joints = {34, -34, 22, -16}});
  p.spine({.left = 6 * k, .twist = -13 * k});
  p.neck({.up = 6 * k, .left = (14 + 12 * s) * k, .tilt = 30 * k}).head({.left = 10 * s * k, .tilt = 20 * k});
  p.tail({.up = 6 * k, .sweep = 20 * k});
}

Clips ownClips() {
  return {
    {"Idle", clipOf("Stand", "stand", 7, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double s = wave(u);
      lean(p, 0.9 * s);
      p.breathe(u * 2, 1.1);
      p.neck({.up = 2 * wave(u + 0.2), .left = 6 * wave(u + 0.05)}).head({.left = 6 * wave(u + 0.02), .tilt = 2 * wave(u * 2)});
      p.tail({.sweep = 16 * wave(u + 0.1), .wave = 4, .at = u * 2, .turns = 0.4});
      flick(p, 34 * (hold(t, 1.0, 1.2, 1.25, 1.6) - hold(t, 1.5, 1.7, 1.75, 2.1)) + 26 * hold(t, 4.6, 4.8, 4.9, 5.4), -20);
      p.ears({.turn = 18 * hold(t, 1.6, 1.75, 2.4, 2.8)}, 'L').ears({.back = 14 * hold(t, 4.2, 4.35, 4.5, 4.8), .turn = 10 * hold(t, 4.2, 4.4, 5, 5.4)}, 'R');
      // a slow blink, as a cat does that is at its ease, and a quick one
      p.blink(max(blinks(t, 1.1), hold(t, 3.1, 3.4, 3.6, 4)));
      p.look(8 * hold(t, 4.8, 4.9, 5.8, 6));
    })},
    {"Walk", clipOf("Walk", "move", "walk", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 0.2);
      p.neck({.up = -7});
      stride(p, a.gaits["walk"], u);
      p.hips(0, 3.5 * wave(u + 0.02), 2.4 * wave(u + 0.02));
      p.level(0.85);
      p.tail({.curl = 8, .sweep = 12 * wave(u + 0.1), .wave = 6, .at = u, .turns = 0.5});
      p.ears({.back = 3 * wave(u * 2 + 0.1)});
    })},
    {"Run", clipOf("Run", "move", "gallop", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 1);
      p.neck({.up = -10}).head({.up = 4});
      stride(p, a.gaits["gallop"], u);
      openStride(p, u, 0.16);
      p.level(0.85);
      p.tail({.at = u, .turns = 0.45, .dip = 11});
      p.ears({.back = 26 + 8 * wave(u + 0.3)});
      p.jaw(9);
    })},
    {"Sneak", clipOf("Stalk", "move", "stalk", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 0.4);
      p.neck({.up = -orElse(a.manner.neck, 0) - 17});
      stride(p, a.gaits["stalk"], u);
      p.leg("H", {.splay = 8});
      p.level(1);
      p.ears({.back = -12});
      p.tail({.up = -8, .curl = 10, .sweep = 6 * wave(u)});
      flick(p, 24 * wave(u * 3), -10);
      p.blink(0.12);
    })},
    {"Sit", clipOf("Sit", "rest", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      sitCat(p, a, 1);
      p.breathe(u * 2, 1.1);
      p.neck({.left = 12 * wave(u)}).head({.left = 9 * wave(u), .tilt = 4 * wave(u + 0.3)});
      flick(p, 30 * (hold(t, 1.4, 1.6, 1.7, 2.1) + hold(t, 3.8, 4, 4.1, 4.6)), -14);
      p.ears({.turn = 18 * hold(t, 2, 2.2, 2.8, 3.1)}, 'L').ears({.turn = 14 * hold(t, 4.4, 4.6, 5, 5.3)}, 'R');
      p.blink(max(blinks(t, 0.8, 5.2), hold(t, 2.9, 3.2, 3.5, 3.9)));
    })},
    {"SitDown", clipOf("Sit down", "rest", 1.3, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      sitCat(p, a, keys(t, {{0, 0}, {0.95, 1.012}, {1.3, 1}}));
      p.shift("FR", {.up = 0.07 * hold(t, 0.1, 0.3, 0.3, 0.5), .ahead = 0.1 * hold(t, 0.1, 0.3, 0.3, 0.5)});
    }, {.into = "Sit"})},
    {"StandUp", clipOf("Stand up from sitting", "rest", 1.1, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      sitCat(p, a, keys(t, {{0, 1}, {0.85, -0.02}, {1.1, 0}}));
    }, {.into = "Idle"})},
    {"Lie", clipOf("Lie like a sphinx", "rest", 7, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      lie(p, 1);
      p.breathe(u * 2, 1.3);
      p.neck({.up = 5 + 3 * wave(u + 0.3), .left = 15 * wave(u)}).head({.left = 9 * wave(u), .tilt = 3 * wave(u + 0.2)});
      p.tail({.up = -34, .curl = -34, .sweep = 88, .wave = 3, .at = u});
      flick(p, 30 * (hold(t, 1.2, 1.5, 1.6, 2.1) - hold(t, 2, 2.3, 2.4, 2.8)) + 26 * hold(t, 5, 5.3, 5.4, 5.9), -18);
      p.ears({.turn = 16 * hold(t, 1.4, 1.6, 2.3, 2.6)}, 'R').ears({.back = 16 * hold(t, 4.4, 4.5, 4.6, 4.8)}, 'L');
      p.blink(max(blinks(t, 0.7, 5.6), hold(t, 2.8, 3.2, 3.8, 4.3)));
    })},
    {"LieDown", clipOf("Lie down", "rest", 2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double f = hold(t, 0, 0.75, 0.8, 1.7), k = ramp(t, 0.25, 1.7);
      lie(p, k);
      p.up -= 11 * f;
      p.neck({.up = 5 * k - 10 * f});
      p.tail({.up = -34 * k, .curl = -34 * k, .sweep = 88 * k});
      p.level(0.5 * (1 - k));
    }, {.into = "Lie"})},
    {"GetUp", clipOf("Get up", "rest", 1.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = 1 - ramp(t, 0.1, 1.35);
      lie(p, k);
      p.up += 9 * hold(t, 0.2, 0.6, 0.75, 1.4);
      p.neck({.up = 5 * k});
      p.tail({.up = -34 * k, .curl = -34 * k, .sweep = 88 * k});
      p.level(0.5 * (1 - k));
    }, {.into = "Idle"})},
    {"FallAsleep", clipOf("Fall asleep", "rest", 3, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      lie(p, 1);
      const double k = keys(t, {{0, 0}, {0.8, 0.35}, {1.25, 0.18}, {2.5, 1.02}, {3, 1}});
      napping(p, a, k);
      p.neck({.up = 5 * (1 - k)});
      p.blink(keys(t, {{0, 0}, {0.7, 0.75}, {1.15, 0.3}, {2, 1}}));
    }, {.into = "Sleep"})},
    {"Sleep", clipOf("Sleep", "rest", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      lie(p, 1);
      napping(p, a, 1);
      p.breathe(u, 2.4);
      p.blink(1);
      p.ears({.back = 14 * hold(t, 3, 3.05, 3.1, 3.3)}, 'L');
      flick(p, 24 * hold(t, 4.4, 4.7, 4.8, 5.3));
      // a paw that dreams
      p.turn("RightPaw", 16 * hold(t, 1.6, 1.7, 1.75, 1.9) + 12 * hold(t, 1.9, 2, 2.05, 2.2));
    })},

    {"EatStart", clipOf("Head down to eat", "eat", 1, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      stoop(p, ramp(t, 0, 1), chinDown(a));
    }, {.into = "Eat"})},
    {"Eat", clipOf("Eat", "eat", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double pull = hold(t, 1.9, 2.25, 2.6, 3);
      stoop(p, 1 - 0.18 * pull, chinDown(a) + 0.1 * pull);
      // it chews, sets its teeth in, tears with a jerk of the head
      p.jaw(9 + 9 * wave(t * 2) * (1 - pull));
      p.head({.up = 3 * wave(t * 2 + 0.2) * (1 - pull), .left = 7 * wave(u), .tilt = 12 * wave(u) + 14 * pull * wave(t * 2.5)});
      p.neck({.up = 8 * pull, .left = 8 * wave(u)});
      p.z -= 0.05 * pull;
      p.breathe(u * 2, 0.5);
      p.ears({.back = 12 + 5 * wave(u * 2)});
      p.tail({.sweep = 14 * wave(u), .wave = 5, .at = u});
      p.blink(max(blinks(t, 0.6), 0.5 * pull));
    })},
    {"EatEnd", clipOf("Head up again", "eat", 1.1, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      stoop(p, 1 - ramp(t, 0, 1), chinDown(a));
      // and licks its chops
      p.jaw(9 * hold(t, 0.45, 0.6, 0.85, 1.05));
      p.turn("Tongue", -26 * hold(t, 0.45, 0.65, 0.8, 1.02), 24 * wave(t) * hold(t, 0.45, 0.65, 0.8, 1.02));
    }, {.into = "Idle"})},
    {"Drink", clipOf("Drink", "eat", 3, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      stoop(p, 1, chinDown(a) + 0.01, 24);
      const double l = 0.5 + 0.5 * wave(t * 3);
      p.jaw(7 + 6 * l);
      p.turn("Tongue", 34 * l);
      p.head({.up = 1.5 * wave(t * 3)});
      p.breathe(u * 2, 0.6);
      p.ears({.back = 5 + 3 * wave(u), .turn = 12 * hold(t, 1.8, 1.95, 2.3, 2.6)});
      p.tail({.sweep = 10 * wave(u), .wave = 4, .at = u});
      p.blink(blinks(t, 1.4));
    })},
    {"Sniff", clipOf("Sniff the ground", "eat", 3, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      stoop(p, 1, chinDown(a) + 0.01 + 0.03 * wave(t), 30);
      p.neck({.left = 15 * wave(u)}).head({.up = 3 + 2 * wave(t * 4), .left = 8 * wave(u + 0.06)});
      p.breathe(t * 2, 0.45);
      p.ears({.back = -5});
      p.tail({.sweep = 10 * wave(u), .wave = 4, .at = u});
      p.blink(blinks(t, 1.8));
    })},

    {"Yawn", clipOf("Yawn with all its teeth", "voice", 3.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.35, 1.35, 1.9, 2.7), m = hold(t, 0.45, 1.4, 1.95, 2.35), lick = hold(t, 2.6, 2.75, 2.95, 3.15);
      p.neck({.up = 4 * k - 4 * hold(t, 0, 0.4, 0.4, 0.9)}).head({.up = 17 * k, .tilt = 7 * k});
      p.jaw(57 * m + 9 * lick);
      p.turn("Tongue", -22 * m - 24 * lick, 18 * lick);
      p.ears({.back = 34 * k, .out = 14 * k});
      p.blink(hold(t, 0.8, 1.2, 2, 2.6));
      p.spine({.arch = -4 * k});
      p.breathe(0.25 * k, 2);
      p.tail({.curl = 16 * k});
    }, {.marks = {{"widest", 1.6}}})},

    {"Happy", clipOf("Rub its head and purr", "feel", 3, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double s = wave(u);
      // the cheek goes along something to one side and back along the other, and the body leans after it
      p.x += 0.07 * s;
      p.roll -= 4 * s;
      p.spine({.left = 9 * wave(u + 0.08)});
      p.neck({.up = -6 + 7 * abs(wave(u + 0.25)), .left = 17 * s, .tilt = 14 * s}).head({.up = 8, .left = 8 * s, .tilt = 20 * wave(u + 0.04)});
      p.tail({.up = 124, .curl = -58, .sweep = 10 * wave(u + 0.2)});
      flick(p, 24 * wave(u * 2), 26);
      p.blink(0.72 + 0.28 * wave(u * 2));
      p.ears({.back = 8, .out = 5});
      p.breathe(t * 2, 0.35);
      p.leg("FL", {.up = 0.05 * max(0, wave(u * 2)), .flex = 24 * max(0, wave(u * 2))}).leg("FR", {.up = 0.05 * max(0, -wave(u * 2)), .flex = 24 * max(0, -wave(u * 2))});
    })},
    {"Scared", clipOf("Hump its back and hiss", "feel", 2.4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double hiss = hold(t, 0.4, 0.6, 1.5, 1.9);
      p.y += 0.3;
      // (the back is stiff between chest and loin: the hump comes of its two ends folded down under it)
      p.turn("Chest", 44).turn("Loin", -34).turn("Hips", -22);
      p.leg("F", {.ahead = -0.26, .tip = 16}).leg("H", {.ahead = 0.34, .tip = 16});
      p.neck({.up = -orElse(a.manner.neck, 0) + 2, .left = 5 * wave(u)}).head({.up = 36 + 1.5 * wave(t * 11), .tilt = 6});
      p.x += 0.004 * wave(t * 12.5);
      p.ears({.back = 58, .out = 26});
      p.jaw(24 * hiss + 2 * wave(t * 10) * hiss);
      p.tail({.up = 176, .curl = -90, .wave = 6, .at = u * 2});
      p.blink(0.18);
      p.breathe(u * 4);
    })},
    {"Threaten", clipOf("Snarl", "fight", 2.8, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.y -= 0.15;
      p.up -= 3;
      p.shift("F", {.out = 0.07});
      p.neck({.up = -orElse(a.manner.neck, 0) - 11, .left = 5 * wave(u)}).head({.up = 9 + 1 * wave(t * 10), .left = 3 * wave(u), .tilt = 6 * wave(u + 0.2)});
      const double s = hold(t, 0.5, 0.75, 1.5, 1.9);
      p.jaw(12 + 22 * s + 2 * wave(t * 10));
      p.z += 0.05 * s;
      p.spine({.arch = 9});
      p.ears({.back = 52, .out = 20});
      p.tail({.up = 4, .sweep = 44 * wave(u * 2), .wave = 9, .at = u * 2, .turns = 0.5});
      p.leg("FR", {.up = 0.13 * hold(t, 1.7, 1.85, 1.95, 2.1), .ahead = 0.08 * hold(t, 1.7, 1.85, 2.2, 2.6), .flex = 30 * hold(t, 1.7, 1.85, 1.95, 2.1)});
      p.blink(0.26);
      p.breathe(u * 3);
    })},
    {"Die", clipOf("Fall and lie dead", "fight", 2.1, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double b = hold(t, 0, 0.4, 0.55, 1), k = keys(t, {{0.35, 0}, {1.1, 1.03}, {1.35, 0.99}, {1.5, 1}});
      p.y -= 0.26 * b;
      p.up -= 7 * b;
      down(p, max(0, k));
      p.sink = -0.01 - (0.17 + 1.2 * max(0, slider(a, "paws") - 1)) * hold(t, 0.35, 0.64, 0.95, 1.3);
      dead(p, a, ramp(t, 0.8, 1.6));
      p.neck({.up = 14 * hold(t, 0, 0.2, 0.3, 0.7)}).head({.tilt = 5 * ring(t - 1.15, 2, 0.5)});
      p.blink(ramp(t, 1.2, 1.6));
    }, {.into = "Dead", .marks = {{"fall", 1.1}}})},
    {"Dead", clipOf("Lie dead", "fight", 1, true, [](APose& p, double, double, const A& a) {
      carried(p, a);
      down(p, 1);
      p.sink = -0.01;
      dead(p, a, 1);
      p.blink(1);
    })},

    {"Crouch", clipOf("Crouch, ready to spring", "fight", 3, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a, 0.3);
      crouch(p, a, 1);
      p.ears({.back = -12});
      // the hips tread from side to side before the leap, the end of the tail lashes, the eyes hold still
      const double w = hold(t, 1.1, 1.4, 2.1, 2.5) * wave(t * 2.5);
      p.hips(0, 7 * w, 5 * w);
      p.shift("HL", {.up = 0.05 * max(0, w), .tip = 10 * max(0, w)});
      p.shift("HR", {.up = 0.05 * max(0, -w), .tip = 10 * max(0, -w)});
      p.tail({.up = -6, .curl = 12, .sweep = 8 * wave(u)});
      flick(p, 40 * wave(t), -12);
      p.breathe(u * 3, 0.5);
      p.blink(0.14);
    })},
    {"Pounce", clipOf("Pounce", "fight", 1.9, false, [](APose& p, double t, double, const A& a) {
      carried(p, a, ramp(t, 0.4, 0.6));
      const double c = hold(t, 0, 0.38, 0.46, 0.62), air = hold(t, 0.52, 0.62, 0.98, 1.08), v = clamp((t - 0.55) / 0.5, 0, 1), rise = 4 * v * (1 - v), land = hold(t, 1.0, 1.14, 1.3, 1.85), bite = hold(t, 1.1, 1.24, 1.32, 1.7), head = slider(a, "head");
      crouch(p, a, c);
      p.z += keys(t, {{0, 0}, {0.44, -0.12}, {0.7, 0.1}, {1.06, 0.16}, {1.9, 0}});
      p.y += 0.54 * rise - (0.3 - 0.35 * max(0, head - 1)) * land;
      p.up += keys(t, {{0.4, 0}, {0.66, 21}, {0.84, 3}, {1.04, -24}, {1.25, -12}, {1.9, 0}});
      p.spine({.arch = -22 * hold(t, 0.5, 0.66, 0.74, 0.9) + 20 * hold(t, 0.84, 1.04, 1.2, 1.7)});
      // both paws out ahead, wide, and down on it together
      p.leg("F", {.out = 0.12 * hold(t, 0.5, 0.75, 0.9, 1.4), .up = max(0, 0.54 * rise + 0.42 * hold(t, 0.48, 0.64, 0.84, 1.05)), .ahead = keys(t, {{0.44, 0.1}, {0.72, 0.36}, {0.98, 0.34}, {1.12, 0.24}, {1.6, 0.2}, {1.9, 0}}), .flat = 1 - air, .curl = 20 * air, .flex = 40 * hold(t, 0.46, 0.6, 0.66, 0.8)});
      p.leg("H", {.up = 0.54 * rise + 0.14 * hold(t, 0.74, 0.9, 0.96, 1.08), .ahead = keys(t, {{0, 0}, {0.38, 0.18}, {0.64, -0.42}, {0.9, 0}, {1.1, 0.34}, {1.5, 0.2}, {1.9, 0}}), .flat = 1 - air, .tip = 42 * hold(t, 0.44, 0.54, 0.54, 0.64) + 12 * land, .curl = 45 * air});
      p.level(0.8 - 0.5 * bite);
      p.neck({.up = (-24 / pow(head, 2)) * bite});
      p.jaw(40 * hold(t, 0.9, 1.08, 1.14, 1.24) + 9 * hold(t, 1.24, 1.3, 1.6, 1.8));
      p.head({.tilt = 12 * bite});
      p.tail({.up = 26 * hold(t, 0.5, 0.7, 0.8, 1.2) - 14 * hold(t, 0.9, 1.1, 1.2, 1.6)});
      p.ears({.back = 30 * hold(t, 0.5, 0.65, 1.3, 1.8)});
    }, {.marks = {{"leap", 0.55}, {"hit", 1.05}, {"bite", 1.24}}})},
    {"Swipe", clipOf("Strike with a paw", "fight", 1.25, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double w = hold(t, 0, 0.32, 0.4, 0.56), s = hold(t, 0.4, 0.56, 0.62, 1.1), arm = hold(t, 0.08, 0.32, 0.62, 0.86);
      // back on its haunches, the paw drawn out to the side, then right across and the shoulders after it
      p.z += -0.13 * w + 0.12 * s;
      p.y += -0.09 * w - 0.05 * s;
      p.up += 13 * w + 9 * s;
      p.x += 0.07 * w - 0.02 * s;
      p.roll += -5 * w + 6 * s;
      p.spine({.left = -9 * w + 15 * s, .twist = -7 * w + 11 * s});
      const double out = keys(t, {{0.05, 0}, {0.34, 0.42}, {0.42, 0.36}, {0.56, -0.5}, {0.7, -0.56}, {0.95, -0.12}, {1.15, 0}});
      p.leg("FR", {.out = out, .up = 0.8 * arm - 0.2 * hold(t, 0.42, 0.52, 0.6, 0.86), .ahead = 0.24 * arm + 0.62 * hold(t, 0.34, 0.47, 0.6, 0.85), .flat = 1 - smoothstep(0, 0.3, arm), .curl = 34 * w - 30 * s, .flex = 26 * w, .splay = 16 * arm});
      p.leg("FL", {.out = 0.08 * max(w, s), .ahead = 0.1 * s});
      p.neck({.up = 7 * w - 3 * s, .left = -7 * w + 10 * s}).head({.up = 3 * w, .tilt = -8 * w + 12 * s});
      p.level(0.7);
      p.jaw(27 * hold(t, 0.2, 0.42, 0.62, 0.95));
      p.ears({.back = 46 * max(w, s), .out = 14 * max(w, s)});
      p.tail({.up = 10 * s, .sweep = 40 * w - 46 * s});
    }, {.marks = {{"hit", 0.52}}})},
    {"Groom", clipOf("Lick its paw and wash", "rest", 5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      sitCat(p, a, 1);
      p.breathe(u * 2);
      // three licks along the paw, then the paw goes over the ear and down the cheek, twice
      const double long_ = slider(a, "legs") - 1, lick = hold(t, 0.1, 0.5, 2, 2.4), wash = hold(t, 2.1, 2.5, 4.3, 4.8), l = wave(t * 2), s = wave((t - 2.4) * 1);
      p.x += 0.03;
      p.y += 0.02;
      p.leg("FL", {.splay = 9 * lick + 16 * wash, .free = 1, .joints = {20 - 26 * long_ + 14 * lick + 3 * l * lick + 40 * wash + 7 * s * wash, 52 - 80 * max(0, long_) + 6 * lick + 5 * l * lick + 26 * wash + 14 * s * wash, 8 + 22 * wash, -24}});
      p.neck({.up = -24 * lick - 27 * wash + 3 * l * lick, .left = 11 * lick + 5 * wash}).head({.up = -18 * lick + 7 * l * lick - 20 * wash - 8 * s * wash, .left = 6 * lick - 8 * wash, .tilt = 6 * lick + 26 * wash});
      p.jaw((13 + 5 * l) * lick);
      p.turn("Tongue", (22 - 20 * l) * lick);
      p.blink(max(0.55 * lick, wash));
      p.ears({.back = 26 * wash * (0.6 + 0.4 * s), .out = 14 * wash}, 'L');
      flick(p, 26 * hold(t, 1.2, 1.5, 1.6, 2.2));
    })},
    {"Roll", clipOf("Roll on its back", "tricks", 5.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double r = keys(t, {{0, 0}, {0.5, 8}, {1.35, 96}, {2, 172}, {2.5, 192}, {3, 160}, {3.5, 190}, {3.95, 165}, {4.7, 60}, {5.2, -3}, {5.4, 0}}), k = smoothstep(20, 90, r), w = hold(t, 1.7, 2.1, 3.7, 4.1);
      lie(p, 1);
      p.roll -= r;
      p.sink = 0.015 * (1 - k);
      // the paws in the air, folded, each going its own way; the back wriggles under it
      const double s = wave(t * 0.9), q = wave(t * 0.9 + 0.3), over = sin((r * PI) / 180);
      // (the pair on the side it rolls over is drawn in, or it goes through the ground)
      p.sink -= 0.31 * (1 + 2.4 * max(0, slider(a, "legs") - 1)) * hold(r, 6, 34, 66, 104);
      p.leg("FL", {.splay = 10 - 46 * over, .free = k, .joints = {34 + 16 * s, 64 - 16 * q, 30, 30}}).leg("FR", {.splay = 12 + 24 * over, .free = k, .joints = {22 - 14 * s, 82 + 14 * q, 36, 34}});
      p.leg("HL", {.splay = 26 * k + 6 * s - 58 * over, .free = k, .joints = {44 + 10 * q, -44 - 12 * s, 26, -16}}).leg("HR", {.splay = 28 * k - 6 * s, .free = k, .joints = {30 - 10 * q, -30 + 12 * s, 22, -20}});
      p.spine({.arch = 6 * k, .left = 15 * w * wave(t * 0.9 + 0.1)});
      p.neck({.up = 5 * (1 - k) - 8 * k, .left = -16 * w * wave(t * 0.9)}).head({.up = 16 * k, .tilt = 14 * w * q});
      p.tail({.up = 8 * k - 34 * (1 - k), .curl = -34 * (1 - k), .sweep = 88 * (1 - k) + 26 * k * s});
      p.jaw(14 * w);
      p.blink(0.6 * w);
      p.ears({.back = 18 * k});
    }, {.into = "Lie"})},
    {"Flop", clipOf("Drop on its side", "rest", 1.5, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      lounge(p, a, keys(t, {{0, 0}, {0.85, 1.04}, {1.1, 0.99}, {1.5, 1}}), 0);
    }, {.into = "LieSide"})},
    {"LieSide", clipOf("Lie on its side", "rest", 8, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      lounge(p, a, 1, wave(u));
      p.breathe(u * 2, 1.4);
      p.ears({.turn = 18 * hold(t, 2, 2.2, 3, 3.4)}, 'L');
      flick(p, 44 * (hold(t, 1.2, 1.5, 1.6, 2.1) - hold(t, 2, 2.3, 2.4, 2.9) + hold(t, 5.2, 5.5, 5.6, 6.2)), -24);
      p.blink(max(blinks(t, 1), hold(t, 3.6, 4.1, 5.2, 5.8), blinks(t, 7)));
    })},
    {"ScratchTree", clipOf("Scratch a tree", "tricks", 2.4, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      rear(p, a, 52 + 2 * wave(u * 2), 0.14);
      p.leg("H", {.ahead = 0.12, .tip = 14});
      // one paw down along the bark while the other reaches up again
      const auto claw = [&](std::string_view id, double o) {
        const double v = mod(mod(u + o, 1) + 1, 1), rake = v < 0.56 ? smoothstep(0, 0.56, v) : 1 - smoothstep(0.56, 1, v), off = sin(PI * smoothstep(0.56, 1, v));
        p.leg(id, {.splay = 9, .free = 1, .joints = {104 - 44 * rake - 8 * off, 12 + 24 * off, -8 - 12 * rake - 14 * off, 6 - 34 * rake}});
      };
      claw("FL", 0);
      p.spine({.left = 5 * wave(u + 0.1), .twist = 7 * wave(u + 0.1)});
      claw("FR", 0.5);
      p.neck({.up = -34, .left = 6 * wave(u)}).head({.up = -6, .tilt = 8 * wave(u + 0.1)});
      p.ears({.back = 26});
      p.jaw(8);
      p.blink(0.45);
      p.tail({.up = 32, .curl = 26, .wave = 5, .at = u});
    })},
    {"Drag", clipOf("Drag its prey", "eat", "walk", true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      // backward, with its teeth in something heavy: it leans away from it and pulls with every step
      const double pull = wave(u * 2 + 0.1);
      stoop(p, 1, chinDown(a) + 0.04 + 0.02 * pull, 34);
      stride(p, a.gaits["walk"].with({.carry = -0.08, .bob = {.much = 0.012, .times = 2, .at = 0}}), 1 - u, {.much = 0.5});
      p.z -= 0.05 * pull;
      p.up += 2 * pull;
      p.spine({.arch = 8 + 4 * pull});
      p.head({.up = 5 * pull, .tilt = 7 * wave(u)});
      p.jaw(15);
      p.ears({.back = 24});
      p.tail({.up = 12, .sweep = 14 * wave(u), .wave = 5, .at = u});
      p.blink(0.2);
    }, {.speed = -0.5})},
  };
}

}  // namespace

const OwnClips& CAT_CLIPS() {
  static const OwnClips all = [] {
    Clips every = QUADRUPED();
    every.take(ownClips());
    OwnClips out;
    for (const auto& [name, clip] : every) out.emplace_back(name, name == "Stand" ? clip : withBlades(clip));
    return out;
  }();
  return all;
}
OwnClips bigCat() {
  OwnClips all;
  for (const auto& [name, clip] : HUNTING()) all[name] = clip;
  all.take(quadruped_clips::fights({"Bite", "Lunge", "Leap"}));
  for (auto& [name, clip] : all) clip = withBlades(*clip);
  return all;
}
AnimalClip withBlades(const AnimalClip& c) {
  return c.with({.fn = [fn = c.fn](APose& p, double t, double u, const A& a) {
    fn(p, t, u, a);
    // (a big paw that goes up on its toes: the toes are thick, the foot comes up by as much)
    for (auto& [id, g] : p.legs) {
      const double dip = (0.05 * slider(a, "paws") * sin((clamp(g.tip * g.flat + g.curl, 0, 80) * PI) / 180)) / a.L;
      if (dip > g.up && g.free < 1) g.up = lerp(dip, g.up, clamp(g.up / dip, 0, 1) * 0.5);
    }
    blades(p);
  }});
}

// ---- what big cats wear -----------------------------------------------------------------------------------------------------------------------------
const List<Str>& CATS() {
  static const List<Str> all{"lion", "tiger", "leopard"};
  return all;
}

namespace {

/** The long hair of an animal, by where its vertices are in the meshes of the coat. */
struct Hair {
  struct Run { Str sink; int from, to; };
  List<Run> runs;
  explicit Hair(const Kit& k) {
    static const std::unordered_set<std::string_view> HAIR{"fur", "breech", "lock", "ruff", "mane1", "mane2", "mane3"};
    for (const Kit::Tag& t : k.tags) {
      if (!HAIR.contains(t.on)) continue;
      if (!runs.empty() && runs.back().sink == t.sink && runs.back().to == t.from) runs.back().to = t.to;
      else runs.push_back({t.sink, t.from, t.to});
    }
  }
  /** Every vertex of it: its mesh's places, and where in them its own begins. */
  template <class F> void each(Kit& k, F fn) const {
    for (const Run& r : runs) {
      Doubles& pos = k.own().sink(r.sink).pos;
      for (int i = r.from * 3; i < r.to * 3; i += 3) fn(pos, i);
    }
  }
  void press(Kit& k, const Vec3& c, const Vec3& z, double wide, const List<RingPoint>& ring, double reach) const;
};
/** Pressed down under a ring round `c`, square to `z`. */
void Hair::press(Kit& k, const Vec3& c, const Vec3& z, double wide, const List<RingPoint>& ring, double reach) const {
  constexpr double spill = 0.05;
  List<Vec3> rel = mapped(ring, [&](const RingPoint& q) { const Vec3 d = q.p - c; return d.clone().addScaledVector(z, -d.dot(z)); });
  const Doubles far = mapped(rel, [](const Vec3& d) { return d.length(); });
  for (size_t i = 0; i < rel.size(); i++) rel[i].multiplyScalar(1 / either(far[i], 1));
  each(k, [&](Doubles& pos, int i) {
    Vec3 v = Vec3().fromArray(pos, i).sub(c);
    const double h = v.dot(z), out = max(0, abs(h) - wide / 2 - 0.004);
    if (out > spill) return;
    v.addScaledVector(z, -h);
    const double r = v.length();
    size_t b = 0;
    double most = -2;
    for (size_t j = 0; j < rel.size(); j++) {
      const double d = rel[j].dot(v);
      if (d > most) most = d, b = j;
    }
    const double free = far[b] - 0.004 + 0.9 * out + 0.6 * smoothstep(0, spill, out) * max(0, r - far[b]);
    if (most < 0.93 * r || r <= free || r > far[b] + reach) return;
    v.multiplyScalar(free / r).addScaledVector(z, h).add(c).toArray(pos, i);
  });
}

/** The bones of the hind legs, by their places in the skeleton. */
List<int> thighs(const Kit& k) {
  List<int> out;
  for (const LegDef& l : k.skel.legs) if (l.kind == "hind") for (const Str& b : l.bones) out.push_back(k.skel.index[b]);
  return out;
}
/** How much of a point goes with these bones. */
double share(const Skin& s, const List<int>& bones) {
  double on = 0;
  for (const int b : bones) on += s[b];
  return on;
}
/** The joints of a chain of bones. */
List<Vec3> joints(const Kit& k, const List<Str>& bones) { return mapped(bones, [&](const Str& b) { return Vec3(k.j(b)); }); }

}  // namespace

void combed(Kit& k) {
  const auto hair = std::make_shared<const Hair>(k);
  if (hair->runs.empty()) return;
  k.kept.set<std::shared_ptr<const Hair>>(hair);
  k.strapBy = [&k, hair, was = k.strapBy](std::string_view channel, const Pt& centre, const Pt& normal, const StrapOptions& o) {
    const List<RingPoint> ring = was ? was(channel, centre, normal, o) : k.ownStrap(channel, centre, normal, o);
    hair->press(k, centre, v3(normal).normalize(), o.wide, ring, 0.14);
    return ring;
  };
  Flesh& flesh = k.flesh;
  flesh.ontoBy = [&k, &flesh, hair, was = flesh.ontoBy](const Pt& q, bool trunkOnly) {
    const Onto at = was ? was(q, trunkOnly) : flesh.ownOnto(q, trunkOnly);
    double up = 0;
    hair->each(k, [&](const Doubles& pos, int i) {
      const Vec3 d = Vec3().fromArray(pos, i).sub(at.p);
      const double h = d.dot(at.n);
      if (h > up && h < 0.09 && d.lengthSq() - h * h < 0.0003) up = h;
    });
    return Onto{at.p.clone().addScaledVector(at.n, up * 0.92), at.n};
  };
}
void pressed(Kit& k, const Vec3& c, const Vec3& z, double wide, const List<RingPoint>& ring, double reach) {
  if (const auto* hair = k.kept.find<std::shared_ptr<const Hair>>()) (*hair)->press(k, c, z.clone().normalize(), wide, ring, reach);
}

void hoop(Kit& k, std::string_view channel, const List<Vec3>& pts, const Girth& r, const SkinAlong& skin, int cols, const Vec3& up) {
  sweep(k.sink(channel), pts, r, skin, {.closed = true, .cols = cols, .up = up});
}
List<Vec3> round(const Mat4& m, double r, double tall, int n, double z) {
  return filled(n, [&](int i) { const double q = (double(i) / n) * PI * 2; return Vec3(cos(q) * r, sin(q) * r * tall, z).applyMatrix4(m); });
}
void gem(Kit& k, const RingPoint& at, double r, const Skin& skin, const GemOptions& o) {
  ball(k.sink(o.stone), facing(at.p.clone().addScaledVector(at.n, r * 0.12), at.n, {r, r * o.tall, r * 0.62}), skin, {.rows = 6, .cols = k.n(9)});
  hoop(k, o.set, round(facing(at.p, at.n), r * 1.06, o.tall), r * 0.26, skin, 6);
}
void studs(Kit& k, std::string_view channel, const List<RingPoint>& ring, const List<double>& at, double r, const Fn<Skin(const Vec3& p)>& skin) {
  for (const double f : at) {
    const RingPoint q = ringAt(ring, f);
    ball(k.sink(channel), facing(q.p, q.n, {r, r, r * 0.6}), skin(q.p), {.rows = 4, .cols = 7});
  }
}
RingPoint ringAt(const List<RingPoint>& ring, double f) {
  const int n = static_cast<int>(ring.size());
  const double a = mod(mod(f, 1) + 1, 1) * n, t = a - floor(a);
  const int i = toInt(floor(a)) % n, j = (i + 1) % n;
  return {ring[i].p.clone().lerp(ring[j].p, t), ring[i].n.clone().lerp(ring[j].n, t).normalize()};
}
List<RingPoint> rimmed(Kit& k, std::string_view channel, std::string_view rim, const Pt& centre, const Pt& normal, const StrapOptions& o, double roll) {
  const List<RingPoint> ring = k.strap(channel, centre, normal, o);
  if (o.arc) return ring;
  const Vec3 c = centre, z = v3(normal).normalize();
  const double r = roll == roll ? roll : o.thick * 0.55;
  StrapOptions edge = o;
  edge.wide = r * 2.4;
  edge.thick = r * 1.3;
  edge.off = o.off.orElse(0.002) + o.thick * 0.7;
  edge.round = true;
  for (const int s : {1, -1}) k.strap(rim, c.clone().addScaledVector(z, (s * (o.wide - r)) / 2), z, edge);
  return ring;
}
List<RingPoint> lame(Kit& k, std::string_view channel, const Pt& centre, const Pt& normal, const LameOptions& o) {
  // its section: how far along it, and how high over the skin
  static constexpr V2 rows[]{{-1, 0}, {-1, 0.9}, {-0.7, 1.15}, {0.1, 1.25}, {0.75, 1.1}, {1, 0.9}, {1, 0}};
  constexpr int R = std::size(rows);
  const Vec3 c = centre, z = v3(normal).normalize();
  const int n = k.n(26);
  List<std::pair<double, List<RingPoint>>> rings;
  for (const double v : {-1.0, -0.7, 0.1, 0.75, 1.0}) rings.emplace_back(v, k.ring(c.clone().addScaledVector(z, (v * o.wide) / 2), z, 36, 0, o.limbs));
  const auto skin = o.skin ? o.skin : o.limbs ? k.skinAt : k.trunkAt;
  const auto at = [&](double v, double h, int i) {
    const auto ring = std::find_if(rings.begin(), rings.end(), [&](const auto& e) { return e.first == v; });
    RingPoint q = ringAt(ring->second, lerp(o.arc[0], o.arc[1], double(i) / n) / 360);
    q.p.addScaledVector(q.n, o.off + h * o.thick + o.lift * 0.5 * (1 - v));
    return q;
  };
  Floats P(R * (n + 1) * 3), H(P.size());
  List<Skin> skins;
  for (int r = 0; r < R; r++) for (int i = 0; i <= n; i++) {
    const RingPoint q = at(rows[r][0], rows[r][1], i);
    const int m = (r * (n + 1) + i) * 3;
    q.p.toArray(P, m);
    q.n.toArray(H, m);
    if (!r) skins.push_back(skin(q.p));
  }
  addGrid(k.sink(channel), R, n + 1, P, [&](int, int i) -> const Skin& { return skins[i]; }, {.hint = &H});
  const auto edge = [&](double v) { return filled(n + 1, [&](int i) { return at(v, 1, i); }); };
  if (!o.rim.empty()) sweep(k.sink(o.rim), mapped(edge(-1), [](const RingPoint& q) { return q.p; }), o.thick * 0.75, [&](const Vec3& p) { return skin(p); }, {.cols = 6, .caps = true});
  return edge(0.75);
}
List<V3> topLine(Kit& k, double from, double to, int n) {
  const Curve c(joints(k, {k.skel.roles.tail[0], "Hips", "Loin", k.skel.names[0], "Chest", "Neck1"}));
  return filled(n, [&](int i) {
    const Vec3 p = c(lerp(from, to, double(i) / (n - 1)));
    const Opt<Vec3> a = k.flesh.hit(p, {0, 1, 0}, 2, true);
    const Opt<Vec3> b = k.flesh.hit(p, {0, -1, 0}, 2, true);
    return V3{0, a && b ? a->y * 0.55 + b->y * 0.45 : p.y, p.z};
  });
}
Fn<Skin(const Vec3& p)> draped(Kit& k) {
  const auto one = [&k, trunkAt = k.trunkAt, hind = thighs(k)](const Vec3& p) {
    Skin t = trunkAt(p);
    const Skin s = k.skinAt(p);
    const double on = share(s, hind);
    if (on > 0.01) for (size_t i = 0; i < t.size(); i++) t[i] = float(lerp(t[i], s[i], min(1, on * 1.4)));
    return t;
  };
  return [one](const Vec3& p) {
    Skin out = one(p);
    for (const double z : {-0.05, 0.05, 0.1}) {
      const Skin s = one({p.x, p.y, p.z - z});
      for (size_t i = 0; i < out.size(); i++) out[i] = float(double(out[i]) + s[i]);
    }
    for (float& v : out) v = float(double(v) / 4);
    return out;
  };
}
Over::Over(Kit& k, double loose) : k(k), ring(k.ringBy), trunkAt(k.trunkAt) {
  const auto soft = draped(k);
  k.ringBy = [&k, loose, soft, hind = thighs(k), was = ring](const Pt& c, const Pt& z, int n, double off) {
    const auto at = [&](const Vec3& p) { const double on = share(soft(p), hind); return min(1, 5 * on * (1.1 - on)); };
    List<RingPoint> out = was ? was(c, z, n, off, true, {}) : k.ownRing(c, z, n, off, true);
    for (RingPoint& e : out) {
      const double here = at(e.p);
      const double near = at({e.p.x, e.p.y, e.p.z - 0.07});
      const double far = 0.7 * at({e.p.x, e.p.y, e.p.z - 0.12});
      e.p.addScaledVector(e.n, loose * k.b("bulk") * max(here, near, far));
    }
    return out;
  };
  k.trunkAt = soft;
}
OnTail tailAt(Kit& k, double f) {
  const Curve c(joints(k, k.skel.roles.tail));
  const Vec3 p = c(f), d = c(min(1, f + 0.03)).sub(c(max(0, f - 0.03))).normalize();
  return {p, d, k.skinAt(p), {}};
}
List<RingPoint> tailRing(Kit& k, const OnTail& q, int n, double off) {
  const List<RingPoint> ring = k.ring(q.p, q.d, n, 0, true);
  double least = INF;
  for (const RingPoint& e : ring) least = min(least, e.p.distanceTo(q.p));
  const double most = min(0.055, 1.25 * least);
  return mapped(ring, [&](const RingPoint& e) {
    const Vec3 d = (e.p - q.p).normalize();
    return RingPoint{e.p.distanceTo(q.p) > most ? q.p.clone().addScaledVector(d, most + off) : e.p.clone().addScaledVector(d, off), d};
  });
}
OnTail tailBand(Kit& k, std::string_view channel, double f, double wide, double thick) {
  OnTail q = tailAt(k, f);
  q.ring = tailRing(k, q, 20, thick * 0.4);
  pressed(k, q.p, q.d, wide, q.ring, 0.035);
  hoop(k, channel, mapped(q.ring, [](const RingPoint& e) { return e.p; }), {thick, wide / 2}, q.skin, 8, q.d);
  for (RingPoint& e : q.ring) e.p.addScaledVector(e.n, thick * 0.8);
  return q;
}
List<Cuff> cuffs(Kit& k, std::string_view which, int bone, double f) {
  List<Cuff> out;
  for (const LegDef& l : k.skel.legs) {
    if (which != "all" && l.kind != which) continue;
    const List<Vec3> js = joints(k, listOf<Str>(l.bones, l.toe));
    const Vec3 d = js[bone + 1] - js[bone];
    out.push_back({js[bone].clone().addScaledVector(d, f), d.clone().negate().normalize(), l.side});
  }
  return out;
}
Mat4 seat(Kit& k, double r, const SeatOptions& o) {
  const Anchor& a = k.need("hat");
  const double z = a.at.z + o.ahead;
  double low = a.at.y;
  for (int i = 0; i < 12; i++) {
    const double q = (i / 12.0) * PI * 2;
    if (const Opt<Vec3> p = k.flesh.hit({sin(q) * r, a.at.y + 0.12, z + cos(q) * r}, {0, -1, 0}, 0.4)) low = min(low, p->y);
  }
  return Mat4().makeRotationX((o.tilt * PI) / 180).setPosition(0, lerp(low, a.at.y, 0.12) + o.up, z);
}
List<RingPoint> breastband(Kit& k, std::string_view channel, double y, double deg, const BandOptions& o) {
  return k.strap(channel, {0, y, k.j("Chest")[2] + 0.05}, {0, 1, o.dip}, {.wide = o.wide, .thick = o.thick, .off = o.off, .limbs = true, .arc = V2{180 - deg, 180 + deg}, .skin = k.trunkAt});
}

}  // namespace fx::animals::felids
