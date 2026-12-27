#include "cervids.h"

#include "clips/fight.h"

namespace fx::animals::cervids {

using namespace quadruped_clips;

namespace {

double reach(double a, double long_) { return a > 0.13 ? 0.13 + (a - 0.13) * long_ : a; }
double sag(double a, double droop) { return droop * 0.05 * pow(max(0.0, a - 0.15) / 0.14, 1.6); }
/** The proportions as a kit keeps them, and the boughs drawn on it. */
struct Dressed { Look l; };
struct Rack { List<Grown> all; };

V3 earAt(const V3& e, const Look& l) {
  const auto& [x, y, z] = e;
  const double q = (1 - l.perk) * -36 * DEG, c = cos(q), s = sin(q);
  return {(x * c - y * s) * l.ears, (x * s + y * c) * l.ears, z * l.ears};
}
V3 between(const V3& a, const V3& b, double u, double dz = 0, double dx = 0) { return {lerp(a[0], b[0], u) + dx, lerp(a[1], b[1], u), lerp(a[2], b[2], u) + dz}; }

}  // namespace

// ---- the frame ------------------------------------------------------------------------------------------------------------------------------------
OnHead headOf(const Skel& s, const Look& l) {
  const V3 j = s.j("Head");
  const double S = sin(l.hang * DEG), C = cos(l.hang * DEG);
  return [=](double x, double b, double a) -> V3 {
    const double v = reach(a, l.long_), w = b - sag(a, l.droop);
    return {j[0] + x * l.head, j[1] + (w * C - v * S) * l.head, j[2] + (w * S + v * C) * l.head};
  };
}
Fn<V2(double y, double z)> headBack(const Skel& s, const Look& l) {
  const V3 j = s.j("Head");
  const double S = sin(l.hang * DEG), C = cos(l.hang * DEG);
  return [=](double y, double z) -> V2 {
    const double dy = (y - j[1]) / l.head, dz = (z - j[2]) / l.head, v = dz * C - dy * S, a = v > 0.13 ? 0.13 + (v - 0.13) / l.long_ : v;
    return {dy * C + dz * S + sag(a, l.droop), a};
  };
}
HeadWays headWays(const Look& l) {
  const double S = sin(l.hang * DEG), C = cos(l.hang * DEG);
  return {.along = {0, -S, C}, .up = {0, C, S}};
}
Skel graceful(const Joints& J, const Look& l) {
  const double ny = J.neck[0][0], nz = J.neck[0][1], S = sin(l.lean * DEG), C = cos(l.lean * DEG);
  const auto R = [&](const YZ& q) -> YZ { const double a = q[0] - ny, b = q[1] - nz; return {ny + a * C + b * S, nz + b * C - a * S}; };
  const YZ head = R(J.head);
  const double hs = sin(l.hang * DEG), hc = cos(l.hang * DEG);
  const auto P = [&](double x, double b, double a) -> V3 { return {x, head[0] + b * hc - a * hs, head[1] + b * hs + a * hc}; };
  const V3 jaw = P(0, -0.024, 0.062), r = P(EAR.root[0], EAR.root[1], EAR.root[2]);
  Joints q = J;
  const double root = J.tail[0][1], long_ = pow(clamp(l.tail, 0.35, 1.7), 0.85);
  for (YZ& t : q.tail) t[1] = root + (t[1] - root) / long_;
  q.neck = mapped(J.neck, R);
  q.head = head;
  q.jaw = {jaw[1], jaw[2]};
  q.eye = P(EYE[0], EYE[1], EYE[2]);
  q.ear = {r};
  for (const V3& p : {EAR.mid, EAR.tip}) { const V3 e = earAt(p, l); q.ear.push_back({r[0] + e[0], r[1] + e[1], r[2] + e[2]}); }
  Skel s = quadruped(shaped(q, {.legs = l.legs, .trunk = l.trunk, .neck = l.neck, .tail = l.tail, .head = l.head, .wide = 0.55 + 0.45 * l.bulk}));
  const auto hoof = [&](const Str& name, const Str& up) { const V3 at = s.j("Left" + up); s.pair(name, up, {at[0], 0.036, at[2] + 0.026}); };
  hoof("Hoof", "Paw");
  hoof("HindHoof", "Toe");
  return s;
}

// ---- the body -------------------------------------------------------------------------------------------------------------------------------------
const Look& lookAt(const Kit& k) { return k.kept.find<Dressed>()->l; }

namespace {
void legs(Kit& k, const Look& l) {
  Flesh& f = k.flesh;
  const double w = l.bulk, t = l.bone, d = 0.4 + 0.6 * t, ho = l.hoof;
  const V3 sh = k.j("LeftUpperArm"), el = k.j("LeftForearm"), wr = k.j("LeftHand"), ba = k.j("LeftPaw"), hp = k.j("LeftThigh"), kn = k.j("LeftShin"), hk = k.j("LeftFoot"), bt = k.j("LeftToe");
  auto at = between;  // (not const: Microsoft's compiler takes a constant pointer for one that needs no capture, and then refuses it)
  // the pastern, given ahead of the fetlock, and what the hoof is put on
  const auto onFoot = [&](TubeForm leg, const V3& b) {
    leg.keys.push_back({{b[0], b[1] - 0.024, b[2] + 0.011}, {0.0135 * t, 0.0135 * d}});
    leg.keys.push_back({{b[0], 0.044, b[2] + 0.024}, {0.0185 * lerp(t, ho, 0.6), 0.019 * d}});
    leg.keys.push_back({{b[0], 0.022, b[2] + 0.031}, {0.0185 * lerp(t, ho, 0.7), 0.0205 * lerp(d, ho, 0.5)}});
    f.tube(leg);
  };
  f.limb("fore", 0.035, [&] {
    // the shoulder: a flat slab on the ribs, the elbow under it
    f.tube({.part = "shoulder", .bones = {"LeftBlade", "LeftUpperArm"}, .keys = {
      {{sh[0] * 0.75, sh[1] + 0.165, sh[2] - 0.105}, {0.024 * w, 0.04}},
      {{sh[0] * 0.95, sh[1] + 0.075, sh[2] - 0.052}, {0.033 * w, 0.064}},
      {{sh[0], sh[1] + 0.005, sh[2] - 0.02}, {0.034 * w, 0.05}},
    }, .k = 0.02, .cap = 0.55});
    f.ball({.part = "shoulder", .bone = "LeftUpperArm", .at = {el[0] + 0.003, el[1] + 0.045, el[2] + 0.006}, .r = {0.036 * w, 0.062, 0.056}, .k = 0.026, .turn = {-32, 0, 0}});
    onFoot({.part = "foreleg", .bones = {"LeftUpperArm", "LeftForearm", "LeftHand", "LeftPaw", "LeftHoof"}, .keys = {
      {{el[0] + 0.002, el[1] + 0.04, el[2] + 0.013}, {0.031 * w, 0.046}},
      {at(el, wr, 0.12, 0.009, 0), {0.0285 * t, 0.041 * d, 0.038 * d}},
      {at(el, wr, 0.38, 0.005, 0), {0.0235 * t, 0.03 * d, 0.028 * d}},
      {at(el, wr, 0.7, 0.002, 0), {0.0165 * t, 0.0195 * d}},
      {at(el, wr, 0.88, 0.001, 0), {0.0165 * t, 0.018 * d}},
      {at(el, wr, 1, 0.002, 0), {0.0205 * t, 0.0225 * d, 0.021 * d}},
      {at(wr, ba, 0.2, 0, 0), {0.0145 * t, 0.0155 * d, 0.0175 * d}},
      {at(wr, ba, 0.6, -0.001, 0), {0.012 * t, 0.0135 * d, 0.016 * d}},
      {ba, {0.0165 * t, 0.017 * d, 0.0205 * d}},
    }, .k = 0.022, .cap = 0.55}, ba);
  });
  f.limb("hind", 0.035, [&] {
    f.ball({.part = "haunch", .bone = "LeftThigh", .at = at(hp, kn, 0.12, -0.02, -0.006), .r = {0.052 * w, 0.1, 0.1}, .k = 0.04, .turn = {-14, 0, 0}});
    f.ball({.part = "haunch", .bone = "LeftThigh", .at = at(hp, kn, 0.62, -0.034, 0.003), .r = {0.048 * w, 0.098, 0.084}, .k = 0.04, .turn = {-20, 0, 0}});
    f.ball({.part = "haunch", .bone = "LeftThigh", .at = at(hp, kn, 1.0, -0.004, 0.008), .r = {0.031 * w, 0.047, 0.037}, .k = 0.026});
    onFoot({.part = "hindleg", .bones = {"LeftShin", "LeftFoot", "LeftToe", "LeftHindHoof"}, .keys = {
      {at(kn, hk, 0.02, -0.014, 0.004), {0.036 * t, 0.054 * d}},
      {at(kn, hk, 0.34, -0.008, 0.003), {0.028 * t, 0.042 * d}},
      {at(kn, hk, 0.74, -0.002, 0.001), {0.0165 * t, 0.0255 * d}},
      {at(kn, hk, 1, 0.002, 0), {0.0195 * t, 0.026 * d}},
      {at(hk, bt, 0.22, 0, 0), {0.0148 * t, 0.0185 * d, 0.019 * d}},
      {at(hk, bt, 0.62, -0.001, 0), {0.0122 * t, 0.0145 * d, 0.0165 * d}},
      {bt, {0.0165 * t, 0.0175 * d, 0.021 * d}},
    }, .k = 0.026, .cap = 0.55}, bt);
    // the point of the hock, and the string that goes up from it
    f.ball({.part = "hindleg", .bone = "LeftFoot", .at = {hk[0], hk[1] + 0.012, hk[2] - 0.021}, .r = {0.0105 * t, 0.021, 0.0135}, .k = 0.013});
  });
  // the muscles drawn in: the shoulder's edge and its ridge, the arm, the haunch, the hollow before the hock's string, the tendons of the shanks
  f.crease({V3{sh[0] * 0.8, sh[1] + 0.18, sh[2] - 0.175}, V3{sh[0] + 0.005, sh[1] + 0.085, sh[2] - 0.148}, V3{el[0] + 0.022, el[1] + 0.06, el[2] - 0.048}, V3{el[0] + 0.03, el[1] + 0.0, el[2] - 0.042}}, 0.015, 0.0065);
  f.crease({V3{sh[0], sh[1] + 0.135, sh[2] - 0.08}, V3{sh[0] + 0.022, sh[1] + 0.045, sh[2] - 0.036}, V3{sh[0] + 0.022, sh[1] - 0.02, sh[2] - 0.002}}, 0.01, 0.004);
  f.crease({V3{sh[0] - 0.02, sh[1] + 0.13, sh[2] + 0.016}, V3{sh[0] + 0.005, sh[1] + 0.05, sh[2] + 0.036}, V3{sh[0] - 0.01, sh[1] - 0.04, sh[2] + 0.03}}, 0.015, 0.0055);
  f.crease({V3{el[0] + 0.03, el[1] + 0.01, el[2] + 0.028}, V3{el[0] + 0.024, el[1] - 0.05, el[2] + 0.024}, V3{el[0] + 0.016, lerp(el[1], wr[1], 0.62), el[2] + 0.012}}, 0.007, 0.0032);
  f.crease({V3{hp[0], hp[1] + 0.08, hp[2] + 0.09}, V3{hp[0] + 0.03, hp[1] - 0.02, hp[2] + 0.088}, V3{kn[0] + 0.026, kn[1] + 0.035, kn[2] + 0.044}}, 0.014, 0.0062);
  f.crease({V3{hp[0] + 0.02, hp[1] + 0.05, hp[2] - 0.065}, V3{hp[0] + 0.045, hp[1] - 0.04, hp[2] - 0.055}, V3{hp[0] + 0.038, hp[1] - 0.115, hp[2] - 0.035}, V3{hk[0] + 0.014, lerp(kn[1], hk[1], 0.4), lerp(kn[2], hk[2], 0.45) - 0.012}}, 0.011, 0.005);
  f.crease({at(kn, hk, 0.55, -0.014, 0.014 * t), at(kn, hk, 0.92, -0.014, 0.014 * t)}, 0.007, 0.0045);
  f.crease({V3{wr[0] + 0.012 * t, wr[1] - 0.022, wr[2] - 0.009}, V3{ba[0] + 0.011 * t, ba[1] + 0.018, ba[2] - 0.008}}, 0.0045, 0.0028);
  f.crease({V3{hk[0] + 0.012 * t, hk[1] - 0.018, hk[2] - 0.009}, V3{bt[0] + 0.012 * t, bt[1] + 0.018, bt[2] - 0.008}}, 0.0045, 0.0028);
  // ribs
  const auto [bx, by, bz] = k.j("Body");
  for (int i = 0; i < 4; i++) f.crease({V3{0.06 * w, by + 0.03, bz + 0.06 - i * 0.032}, V3{0.104 * w, by - 0.05, bz + 0.068 - i * 0.034}, V3{0.08 * w, by - 0.12, bz + 0.082 - i * 0.03}}, 0.007, 0.0022);
}
}  // namespace

void frame(Kit& k, const Look& l) {
  k.kept.set<Dressed>({l});
  Flesh& f = k.flesh;
  const double w = l.bulk, bl = l.belly, dp = l.deep, th = l.throat, hs = l.head;
  const auto [bx, by, bz] = k.j("Body");
  const auto [lx, ly, lz] = k.j("Loin");
  const V3 hips = k.j("Hips"), sh = k.j("LeftUpperArm");
  const double hy = hips[1], hz = hips[2];
  const auto [cx, cy, cz] = k.j("Chest");
  const OnHead P = headOf(k.skel, l);
  // a narrow deep chest, a belly drawn up at the flank, a round rump that falls away to the tail
  f.tube({.part = "trunk", .bones = {"Hips", "Loin", "Body", "Chest"}, .keys = {
    {{0, hy - 0.022 + l.croup * 0.5, hz - 0.055}, {0.088 * w, 0.1 + l.croup * 0.5, 0.098}},
    {{0, ly - 0.022 + l.croup * 0.3, lz}, {0.092 * w, 0.098 + l.croup * 0.3, 0.108 * (0.4 + 0.6 * bl)}},
    {{0, by - 0.03, bz + 0.02}, {0.104 * w * (0.45 + 0.55 * bl), 0.11, 0.138 * (0.35 + 0.65 * bl) * (0.6 + 0.4 * dp)}},
    {{0, cy - 0.03, cz + 0.035}, {0.1 * w, 0.13, 0.156 * dp}},
    {{0, sh[1] + 0.052, cz + 0.13}, {0.076 * w, 0.105, 0.112 * dp}},
  }, .k = 0.045, .cap = 1.3});
  // the withers, or a hump that runs out along the back
  const double hu = l.hump;
  f.ball({.part = "trunk", .at = {0, cy + 0.083 + hu * 0.36, cz + 0.035 + hu * 0.25}, .r = {0.03 * w + hu * 0.34, 0.036 + hu * 0.58, 0.095 + hu * 0.3}, .k = 0.05});
  if (hu > 0.02) f.ball({.part = "trunk", .at = {0, cy + 0.06 + hu * 0.16, cz - 0.07}, .r = {0.03 * w + hu * 0.2, 0.03 + hu * 0.42, 0.1 + hu * 0.5}, .k = 0.05, .turn = {-14, 0, 0}});
  f.both([&] { f.ball({.part = "trunk", .at = {0.04 * w, hy + 0.03 + l.croup, hz - 0.04}, .r = {0.055 * w, 0.05, 0.095}, .k = 0.035}); });
  // the hip bone and the ribs show under a thin skin
  const std::array<V3, 4> n{k.j("Neck1"), k.j("Neck2"), k.j("Neck3"), k.j("Neck4")};
  const double dy = n[1][1] - n[0][1], dz = n[1][2] - n[0][2], tw = 0.55 + 0.45 * th;
  f.tube({.part = "neck", .bones = {"Chest", "Neck1", "Neck2", "Neck3", "Neck4", "Head"}, .keys = {
    {{0, n[0][1] - 1.0 * dy, n[0][2] - 1.0 * dz}, {0.056 * w, 0.075, 0.08}},
    {{0, n[0][1] - 0.35 * dy, n[0][2] - 0.35 * dz}, {0.064 * tw * w, 0.09, 0.105 * th}},
    {{0, n[0][1] + 0.3 * dy, n[0][2] + 0.3 * dz}, {0.056 * tw, 0.075 * tw, 0.092 * th}},
    {{0, n[1][1], n[1][2]}, {0.048 * tw, 0.062 * tw, 0.075 * th}},
    {{0, n[2][1], n[2][2]}, {0.041 * tw, 0.051 * tw, 0.06 * th}},
    {{0, n[3][1], n[3][2]}, {0.037 * lerp(1, tw, 0.7), 0.045 * lerp(1, tw, 0.7), 0.052 * lerp(1, th, 0.7)}},
    {P(0, -0.002, 0.004), {0.035 * hs, 0.038 * hs, 0.04 * hs}},
  }, .k = 0.05, .cap = 0.5});
  f.both([&] { legs(k, l); });
  // the breast in two halves
  f.crease({V3{0, sh[1] + 0.09, cz + 0.27}, V3{0, sh[1] - 0.01, cz + 0.25}, V3{0, sh[1] - 0.075, cz + 0.19}}, 0.012, 0.008);
}
void skull(Kit& k, const Look& l) {
  Flesh& f = k.flesh;
  const OnHead P = headOf(k.skel, l);
  const double hs = l.head, sn = l.snout, ro = l.roman, big = l.eyes;
  const V3 t{l.hang, 0, 0};
  const auto S = [&](double x, double y, double z) { return Radius(x * hs, y * hs, z * hs); };
  f.tube({.part = "head", .bones = {"Head"}, .keys = {
    {P(0, 0.0, 0.016), S(0.035, 0.035, 0.04)},
    {P(0, 0.004, 0.082), S(0.04, 0.043, 0.05)},
    {P(0, 0.0, 0.142), S(0.033 * lerp(1, sn, 0.4), 0.037 + 0.01 * ro, 0.045)},
    {P(0, -0.004, 0.2), S(0.0265 * lerp(1, sn, 0.8), 0.031 + 0.012 * ro, 0.0355)},
    {P(0, -0.005, 0.25), S(0.0265 * sn, 0.0295 + 0.006 * ro, 0.031)},
    {P(0, -0.007, 0.276), S(0.0235 * sn, 0.0235, 0.0245)},
  }, .k = 0.022 * hs, .e = 2.25, .cap = 0.95});
  f.both([&] {
    // the flat round cheek, the brow over the eye, the soft wing of the nostril
    f.ball({.part = "head", .at = P(0.0185, -0.032, 0.072), .r = S(0.0195, 0.044, 0.052), .k = 0.013 * hs, .turn = t});
    f.ball({.part = "head", .at = P(0.027, 0.0355, 0.09), .r = S(0.0165, 0.0155, 0.03), .k = 0.013 * hs, .turn = t});
    f.ball({.part = "muzzle", .at = P(0.0175 * sn, 0.004, 0.26), .r = S(0.015 * sn, 0.0195, 0.022), .k = 0.011 * hs, .turn = t});
    f.dig({.cut = "nostril", .at = P(0.0285 * sn, 0.0095, 0.277), .r = S(0.0085 * sn, 0.0062, 0.0105), .k = 0.004 * hs, .turn = {l.hang + 42, 0, 0}});
    f.dig({.cut = "socket", .at = P(EYE[0] + 0.005, EYE[1], EYE[2]), .r = 0.0172 * hs * big, .k = 0.008 * hs});
    f.crease({P(0.0395, 0.004, 0.122), P(0.0325, -0.002, 0.16), P(0.0245, -0.006, 0.2)}, 0.01 * hs, -0.003 * hs);
    f.crease({P(0.034, -0.01, 0.128), P(0.034, -0.042, 0.124), P(0.028, -0.066, 0.1)}, 0.006 * hs, 0.0032 * hs);
    // the pit before the eye, where a deer's scent is
    f.crease({P(0.0365, 0.013, 0.13), P(0.032, 0.009, 0.147)}, 0.0055 * hs, 0.0042 * hs);
  });
  f.ball({.part = "muzzle", .bone = "Jaw", .at = P(0, -0.0335 - 0.004 * l.droop, 0.248), .r = S(0.0195 * sn, 0.0125, 0.026), .k = 0.011 * hs, .turn = t});
  f.mouth({.corner = P(0, -0.018, 0.226), .tip = P(0, -0.0215, 0.292), .open = 6, .gap = 0.0042 * hs, .k = 0.006});
}
void finer(Kit& k, const Look& l) {
  Flesh& f = k.flesh;
  const OnHead P = headOf(k.skel, l);
  const double low = k.j("LeftUpperArm")[1];
  f.cell = 0.0122;
  f.finer('y', 0, min(low * 0.56, 0.3), 1.7);
  f.finer('y', 0, 0.11, 2.1);
  // (at a low detail the dry shanks would fall between the lines of the grid)
  if (k.detail < 0.75) for (const char* j : {"LeftPaw", "LeftToe"}) {
    const V3 q = k.j(j);
    f.finer('x', q[0] - 0.02, q[0] + 0.02, 1.9);
    f.finer('z', q[2] - 0.02, q[2] + 0.05, 1.7);
  }
  f.finer('y', P(0, -0.045, 0.28)[1] - 0.012, P(0, 0.055, 0.03)[1], 1.75);
  f.finer('z', P(0, 0, 0.03)[2], P(0, 0, 0.3)[2], 1.75);
}
void scut(Kit& k, const Look& l, double r, double tuft, double thin) {
  const List<Str>& tail = k.skel.roles.tail;
  const size_t n = tail.size();
  const V3 e = k.j(tail[n - 1]), b = k.j(tail[n > 1 ? n - 2 : 0]), hips = k.j("Hips");
  TubeForm t{.part = "tail", .bones = {"Hips"}, .keys = {{{0, hips[1] + 0.03 + l.croup * 0.6, hips[2] - 0.095}, 0.026}}, .k = 0.014, .cap = 0.7};
  for (size_t i = 0; i < n; i++) {
    const double w = 1 - thin * (double(i) / n);
    t.bones.push_back(tail[i]);
    t.keys.push_back({k.j(tail[i]), {r * w, r * 0.7 * w}});
  }
  t.keys.push_back({{0, e[1] + (e[1] - b[1]) * 0.8, e[2] + (e[2] - b[2]) * 0.8}, tuft});
  k.flesh.limb("tail", 0.02, [&] { k.flesh.tube(t); });
}

// ---- eyes, ears, nose and feet ----------------------------------------------------------------------------------------------------------------------
void face(Kit& k, const Look& l, const FaceOptions& o) {
  const OnHead P = headOf(k.skel, l);
  const double hs = l.head, er = 0.0208 * hs * l.eyes, grow = 1 + 0.12 * k.traits.toon;
  const V3 eye = P(EYE[0], EYE[1], EYE[2]);
  k.eye({.at = eye, .r = er, .dir = {1, 0.1, 0.52}, .iris = 0.86, .pupil = 0.62, .shape = "bar", .lid = o.lid, .slant = o.slant, .rim = 0.26, .glint = 0});
  k.sides([&](int s, const Str& side) {
    const auto shine = [&](double x, double y, double z, double r) {
      const Vec3 d = Vec3(x * s, y, z).normalize();
      ball(k.sink("glint"), facing(Vec3(eye[0] * s, eye[1], eye[2]).addScaledVector(d, er * grow), d, {er * r, er * r, er * 0.05}), k.on(side + "Eye"), {.rows = 6, .cols = 10});
    };
    shine(0.62, 0.52, 0.6, 0.27);
    shine(0.84, -0.3, 0.4, 0.12);
  });
  const Vec3 r = v3(P(EAR.root[0], EAR.root[1], EAR.root[2]));
  const auto E = [&](const V3& v) -> V3 { const auto [x, y, z] = earAt(v, l); return {r.x + x * hs, r.y + y * hs, r.z + z * hs}; };
  const double wide = 0.0305 * hs * l.ears * o.earWide, rd = o.round;
  k.ear({.line = {P(0.026, 0.012, 0.012), E({0.014, 0.012, -0.008}), E(EAR.mid), E(EAR.tip)}, .face = {0.36, -0.1, 1}, .wide = [&](double v) { return wide * pow(sin(PI * (0.13 + (0.86 - 0.1 * rd) * pow(v, 0.86 + 0.3 * rd))), 0.85); }, .cup = 0.95, .thick = 0.006, .rows = 10});
  // long pale hairs in the shell of the ear, from both its edges to the middle
  if (o.hairs) k.sides([&](int s, const Str& side) {
    const auto skin = k.chain({side + "Ear", side + "Ear2"});
    Vec3 way = v3(earAt(EAR.tip, l)).normalize();
    way.x *= s;
    const Vec3 over = Vec3(0.36 * s, -0.1, 1).normalize(), across = Vec3().crossVectors(way, over).normalize();
    const double S = hs * l.ears;
    for (int i = 0; i < 8; i++) {
      const double u = i % 2 ? 1 : -1, v = 0.1 + 0.035 * i;
      Vec3 a = v3(E({0.118 * v + 0.004, 0.106 * v + 0.004, -0.034 * v}));
      a.x *= s;
      a.addScaledVector(across, u * wide * (0.42 + 0.035 * i)).addScaledVector(over, 0.007 * S);
      k.lock(a, way.clone().addScaledVector(across, -u * 0.2).addScaledVector(over, 0.09), {.len = (0.06 - 0.002 * i) * S, .wide = 0.0064 * S, .thick = 0.35, .skin = skin, .on = "earHair", .belly = 0.3});
    }
  });
  // the bare wet pad between the nostrils, down to the lip
  const double pad = o.pad, sn = l.snout;
  if (pad > 0) k.bead("nose", P(0, 0.0035, 0.2795), {0.0218 * hs * sn * pad, 0.0165 * hs * pad, 0.0135 * hs}, k.on("Head"), {.rows = 9, .cols = 16, .warp = [](Vec3& p) {
    p.x *= p.y > 0 ? 1 : 1 + 0.42 * p.y;
    if (p.z > 0) p.z *= 1 - 0.26 * exp(-pow(p.x / 0.18, 2)) * smoothstep(0.25, -0.5, p.y);
  }, .turn = {l.hang - 14, 0, 0}});
  const HeadWays w = headWays(l);
  k.anchor("nose", {.bone = "Head", .at = P(0, 0.001, 0.294), .up = w.along, .ahead = w.up, .r = 0.021 * hs * sn});
  k.anchor("mouth", {.bone = "Jaw", .at = P(0, -0.022, 0.278), .r = 0.02 * hs});
  // (a hat sits before the horns, on the brow, not among them)
  if (!o.horned) return;
  if (const auto top = k.flesh.hit(P(0, 0.14, 0.066), w.up.clone().negate(), 0.3)) k.anchor("hat", {.bone = "Head", .at = *top, .up = w.up.clone().multiplyScalar(0.55).add({0, 0.8, 0.1}), .r = 0.047 * hs});
}
void hooves(Kit& k, const Look& l, const HoofOptions& o) {
  const double h = l.hoof * o.size, H = 0.042 * lerp(1, h, 0.4), W = 0.0142 * h, L = 0.0325 * lerp(1, h, 0.8);
  const int cols = k.n(12);
  constexpr int count = 7;
  constexpr double rows[count][3] = {{0.001, 0, 0}, {0.92, 0, 0}, {1, 0.03, 0}, {0.98, 0.3, -0.05}, {0.88, 0.72, -0.2}, {0.8, 1, -0.3}, {0.5, 1.08, -0.32}};
  const auto pairOf = [&](const Str& bone, const V3& foot, const Str& up) {
    k.sides([&](int s, const Str& side) {
      const Skin skin = k.on(side + bone);
      for (const int c : {-1, 1}) {
        Floats P(count * cols * 3), N(count * cols * 3);
        const double turn = o.splay * c * DEG;
        for (int i = 0; i < count; i++) {
          const auto& [f, y, back] = rows[i];
          for (int q = 0; q < cols; q++) {
            const double a = (double(q) / cols) * TAU, sn = sin(a), x = cos(a) * W * f * (sn > 0 ? 1 - 0.55 * sn * sn : 1) * (cos(a) * c < 0 ? 0.72 : 1), z = L * f * (sn > 0 ? 1.22 : 0.8) * sn + back * L;
            const int m = (i * cols + q) * 3;
            Vec3(foot[0] * s + c * W * 1.0 + x * cos(turn) + z * sin(turn), y * H, foot[2] + 0.034 + z * cos(turn) - x * sin(turn)).toArray(P, m);
            Vec3(x, i ? 0.0001 : -1, z).toArray(N, m);
          }
        }
        addGrid(k.sink(o.channel), count, cols, P, [&](int, int) -> const Skin& { return skin; }, {.closed = true, .hint = &N});
        // the dewclaw
        const Vec3 a(foot[0] * s + c * 0.0085 * l.bone, foot[1] - 0.008, foot[2] - 0.017);
        k.spike(o.channel, {a, a + Vec3(c * 0.002, -0.01, -0.008), a + Vec3(c * 0.003, -0.022 * lerp(1, h, 0.7), -0.006)}, 0.0066 * lerp(1, h, 0.6), k.on(side + up), {.tip = 0.35, .cols = 6, .steps = 4});
      }
    });
  };
  pairOf("Hoof", k.j("LeftPaw"), "Paw");
  pairOf("HindHoof", k.j("LeftToe"), "Toe");
}

// ---- what grows on the head -----------------------------------------------------------------------------------------------------------------------
List<Grown>& boughs(const Kit& k) { return k.kept.get<Rack>([] { return Rack(); }).all; }
void bough(Kit& k, const Bough& o, int only) {
  const int cols = k.n(o.cols), steps = toInt(max(4.0, round(o.steps * sqrt(clamp(k.detail, 0.35, 1.5))))), rows = steps + 3;
  const Skin skin = k.on("Head");
  k.sides([&](int s, const Str&) {
    if (only && only != s) return;
    const Curve c = curve(mapped(o.line, [&](const Vec3& p) { return Vec3(p.x * s, p.y, p.z); }));
    Sink& sink = k.sink("horns");
    const int base = sink.count();
    Floats P(rows * cols * 3), H(rows * cols * 3);
    Vec3 f = o.front, t, x, v;
    f.x *= s;
    const auto emit = [&](int row, double u, double size) {
      const Vec3 q = c(u);
      const Girth w = o.r(u);
      t.copy(c(min(1, u + 0.02))).sub(c(max(0, u - 0.02))).normalize();
      const double lies = -f.dot(t);
      f.addScaledVector(t, lies).normalize();
      x.crossVectors(t, f).multiplyScalar(s);
      // (a ring rises slowly and breaks off: each stands over the next)
      const double g = o.rings ? mod(u * o.rings, 1) : 0, ring = o.rings && u < 0.82 ? 1 - o.deep * (1 - 0.5 * u) * (1 - pow(sin(PI * pow(g, 0.7)), 0.5)) : 1, turn = o.screw * u * TAU;
      for (int j = 0; j < cols; j++) {
        const double a = (double(j) / cols) * TAU, key = 1 + o.keel * (pow(max(0.0, cos(a - turn)), 4) - 0.3), fur = 1 + o.furrow * sin(a * o.furrows + u * 5 + o.seed) + o.furrow * 0.8 * (hash(row * 13 + j * 7 + o.seed) - 0.5);
        v.copy(f).multiplyScalar(cos(a) * w.across).addScaledVector(x, sin(a) * w.along).multiplyScalar(max(1e-4, size * ring * key * fur));
        const int n = (row * cols + j) * 3;
        const double off = size < 0.1 ? 0.01 : 0;
        Vec3(q.x + v.x, q.y + v.y, q.z + v.z).toArray(P, n);
        Vec3(v.x + t.x * off, v.y + t.y * off, v.z + t.z * off).toArray(H, n);
      }
    };
    for (int i = 0; i <= steps; i++) emit(i, double(i) / steps, 1);
    emit(steps + 1, 1, 0.55);
    emit(steps + 2, 1, 0.001);
    addGrid(sink, rows, cols, P, [&](int, int) -> const Skin& { return skin; }, {.closed = true, .hint = &H});
    for (int i = 0; i < rows; i++) {
      const double u = double(i) / steps;
      const bool ringed = o.rings && mod(u * o.rings, 1) < 0.3 && i < steps * 0.8;
      k.tags.push_back({"horns", base + i * (cols + 1), base + (i + 1) * (cols + 1), o.on + ":" + text(round(9 * clamp(lerp(o.pale[0], o.pale[1], min(1, u)), 0, 1))) + (ringed ? "r" : ""), {}, 1});
    }
    boughs(k).push_back({c, [r = o.r](double u) { const Girth w = r(u); return max(w.along, w.across); }, s, skin});
  });
}
void pearl(Kit& k, const Vec3& at, const Size3& r, double pale, std::string_view on) {
  k.sides([&](int s, const Str&) {
    Sink& sink = k.sink("horns");
    const int from = sink.count();
    ball(sink, facing({at.x * s, at.y, at.z}, {0, 0, 1}, r), k.on("Head"), {.rows = 4, .cols = 6});
    k.tags.push_back({"horns", from, sink.count(), Str(on) + ":" + text(round(9 * pale)), {}, 1});
  });
}
void burr(Kit& k, const Vec3& at, const Vec3& way, double r, int n) {
  const Vec3 z = way.clone().normalize(), x = Vec3(0, 0, 1).cross(z).normalize(), y = Vec3().crossVectors(z, x);
  for (int i = 0; i < n; i++) {
    const double a = (double(i) / n) * TAU, q = 0.8 + 0.4 * hash(i * 3.1);
    pearl(k, at.clone().addScaledVector(x, cos(a) * r * 1.12).addScaledVector(y, sin(a) * r * 1.12).addScaledVector(z, r * 0.12 * (hash(i * 7) - 0.5)), r * 0.29 * q, 0.2 + 0.25 * hash(i * 5));
  }
}
Opt<double> paled(std::string_view on) {
  const size_t colon = on.find(':');
  if (colon == 0 || colon == on.npos) return {};
  for (const char c : on.substr(0, colon)) if (c < 'a' || c > 'z') return {};
  const std::string_view said = on.substr(colon + 1);
  if (said.empty() || said[0] < '0' || said[0] > '9' || said.size() > 2 || (said.size() == 2 && said[1] != 'r')) return {};
  return double(said[0] - '0') / 9 - (said.size() == 2 ? 0.35 : 0);
}

namespace {
/** The middle of the neck, from `from` its root on to a place in the head. */
Curve neckLine(const Kit& k, const Vec3& from, const V3& to) {
  Vec3 first = v3(k.j("Neck1"));
  first.add(from);
  return curve({first, k.j("Neck1"), k.j("Neck2"), k.j("Neck3"), k.j("Neck4"), to});
}
/** The way on along a line, by the places a little before and after. */
Vec3 onward(const Curve& c, double f, double by) { return c(min(1, f + by)).sub(c(max(0, f - by))).normalize(); }
SkinAlong along(const SkinAt& s) {
  if (!s.isFn()) return SkinAlong(s({}));
  return [s](const Vec3& p, double) { return s(p); };
}
}  // namespace

Fn<Ridge(double f)> crest(Kit& k, const Look& l) {
  return [&k, c = neckLine(k, {0, -0.02, -0.075}, headOf(k.skel, l)(0, 0.0, 0.01))](double f) {
    const Vec3 m = c(f), on = onward(c, f, 0.03), up(0, on.z, -on.y);
    const auto p = k.flesh.hit(m, up, 0.6, true);
    return Ridge{p ? *p : m.clone().addScaledVector(up, 0.06), up, on};
  };
}
void strand(Kit& k, Sink& sink, const Vec3& a, const Vec3& d, double len, double wide, const SkinAt& skin, double droop) {
  const Vec3 w = d.clone().normalize(), side = Vec3(0, 1, 0).cross(w).normalize();
  constexpr int n = 5;
  const auto r = [&](double f) { const double v = wide * max(0.04, f < 0.35 ? lerp(0.6, 1, f / 0.35) : pow(1 - (f - 0.35) / 0.65, 0.8)); return Girth(v * 0.45, v); };
  sweep(sink, filled(n + 1, [&](int i) { return a.clone().addScaledVector(w, (len * i) / n).add({0, -droop * len * pow(double(i) / n, 2), 0}); }), r, along(skin), {.cols = k.n(6), .caps = true, .up = Vec3().crossVectors(side, w)});
}
void brush(Kit& k, const BrushOptions& o) {
  const List<Str>& tail = k.skel.roles.tail;
  List<Vec3> at = mapped(tail, [&](const Str& n) { return v3(k.j(n)); });
  const Vec3 last = at.back(), before = at[at.size() - 2];
  at.push_back(last + (last - before));
  const Curve c = curve(at);
  const auto skin = k.chain(tail);
  for (int i = 0; i < o.n; i++) {
    const double v = o.from + (0.94 - o.from) * sqrt(hash(i * 3.7)), q = i * 2.4;
    const Vec3 p = c(v), way = c(min(1, v + 0.04)).sub(c(v - 0.04)).normalize(), out = Vec3(cos(q), 0, 0).addScaledVector({0, -way.z, way.y}, sin(q) * 0.8), a = p.clone().addScaledVector(out, 0.008);
    k.coat("flag", [&](Sink& sink) { strand(k, sink, a, way.clone().addScaledVector(out, o.spread * (1 - 0.5 * v)), o.len * (0.8 + 0.4 * hash(i)) * (1 - o.thin * v), o.wide, skin); }, p + Vec3(0, out.y > 0 ? 0.02 : -0.02, 0), 1.1);
  }
}
Fn<Opt<Throat>(double f)> gullet(Kit& k, const Look& l) {
  return [&k, throat = l.throat, c = neckLine(k, {0, -0.05, -0.02}, headOf(k.skel, l)(0, -0.01, 0.05))](double f) -> Opt<Throat> {
    const Vec3 m = c(f), on = onward(c, f, 0.03), out(0, -on.z, on.y);
    const auto p = k.flesh.hit(m, out, 0.4);
    if (!p || !(p->distanceTo(m) < 0.115 * throat)) return {};
    return Throat{*p, out};
  };
}
Fn<Skin(const Vec3& p)> neckSkin(const Kit& k) { return k.chain({"Neck1", "Neck2", "Neck3", "Neck4", "Head"}); }

// ---- how things are put on them ---------------------------------------------------------------------------------------------------------------------
List<On> tape(Kit& k, std::string_view channel, const Pts& pts, const TapeOptions& o) {
  const Curve c = curve(pts);
  const int n = o.n ? o.n : k.n(double(pts.size()) * 5);
  constexpr int count = 6;
  constexpr double flat[count][2] = {{-1, -0.25}, {-1, 0.75}, {-0.86, 1}, {0.86, 1}, {1, 0.75}, {1, -0.25}}, arched[count][2] = {{-1, 0}, {-0.88, 0.62}, {-0.45, 1}, {0.45, 1}, {0.88, 0.62}, {1, 0}};
  const auto& prof = o.round ? arched : flat;
  const List<On> on = filled(n + 1, [&](int i) {
    const Vec3 p = c(double(i) / n);
    if (o.free && o.out) return On{p, o.out};
    const Onto q = k.flesh.onto(p, o.trunk);
    return On{o.free ? p : q.p, q.n};
  });
  Floats P(count * (n + 1) * 3), H(count * (n + 1) * 3);
  List<Skin> skins;
  for (int i = 0; i <= n; i++) {
    const On& q = on[i];
    const Vec3 t = (on[min(n, i + 1)].p - on[max(0, i - 1)].p).normalize(), side = Vec3().crossVectors(q.n, t).normalize();
    const double wide = o.wide(double(i) / n);
    for (int j = 0; j < count; j++) {
      const double a = prof[j][0], h = prof[j][1];
      const int m = (j * (n + 1) + i) * 3;
      q.p.clone().addScaledVector(side, (a * wide) / 2).addScaledVector(q.n, o.off + h * o.thick).toArray(P, m);
      Vec3(q.n.x + side.x * a * 0.2, q.n.y + side.y * a * 0.2, q.n.z + side.z * a * 0.2).toArray(H, m);
    }
    skins.push_back(o.skin ? (*o.skin)(q.p) : k.skinAt(q.p));
  }
  addGrid(k.sink(channel), count, n + 1, P, [&](int, int i) -> const Skin& { return skins[i]; }, {.hint = &H});
  return mapped(on, [&](const On& q) { return On{q.p.clone().addScaledVector(q.n, o.off + o.thick), q.n}; });
}
void hoop(Kit& k, std::string_view channel, const Vec3& at, const Vec3& axis, double r, const Girth& wire, const Skin& skin, double flat) {
  const Vec3 z = axis.clone().normalize();
  Vec3 x = Vec3(0, 1, 0).cross(z);
  if (x.lengthSq() < 1e-4) x.set(1, 0, 0);
  x.normalize();
  const Vec3 y = Vec3().crossVectors(z, x);
  constexpr int n = 18;
  sweep(k.sink(channel), filled(n, [&](int i) { const double a = (double(i) / n) * TAU; return at.clone().addScaledVector(x, cos(a) * r).addScaledVector(y, sin(a) * r * flat); }), wire, skin, {.closed = true, .cols = 6, .up = z});
}
void stud(Kit& k, std::string_view channel, const On& q, double r, const Skin& skin, double high) { ball(k.sink(channel), facing(q.p, q.n, {r, r, r * high}), skin, {.rows = 5, .cols = 8}); }
void bell(Kit& k, std::string_view metal, std::string_view dark, const On& q, double r, const Skin& skin) {
  const Vec3 c = q.p.clone().addScaledVector(q.n, r * 0.82), ax = (q.n + Vec3(0, -0.5, 0)).normalize();
  k.bead(metal, c, r, skin, {.rows = 8, .cols = 12});
  hoop(k, metal, c, ax, r * 1.02, {r * 0.13, r * 0.13}, skin);
  k.bead(dark, c.clone().addScaledVector(ax, r * 0.95), {r * 0.5, r * 0.16, r * 0.16}, skin, {.rows = 5, .cols = 8});
}
void lantern(Kit& k, const Vec3& at, double r, const Skin& skin, const LanternLook& c) {
  const auto M = [&](double y) { return Mat4().setPosition(Vec3(at.x, at.y - y * r, at.z)); };
  hoop(k, c.metal, at + Vec3(0, -0.28 * r, 0), {0, 0, 1}, r * 0.27, r * 0.075, skin);
  lathe(k.sink(c.metal), {{0.001, -0.08 * r}, {1.0 * r, -0.08 * r}, {1.04 * r, 0}, {0.86 * r, 0.08 * r}, {0.2 * r, 0.46 * r}, {0.16 * r, 0.6 * r}, {0.001, 0.62 * r}}, M(1.12), skin, {.cols = 12});
  lathe(k.sink(c.light), {{0.001, -1.36 * r}, {0.62 * r, -1.36 * r}, {0.78 * r, -1.0 * r}, {0.78 * r, -0.4 * r}, {0.62 * r, 0}, {0.001, 0}}, M(1.18), skin, {.cols = 12});
  for (int i = 0; i < 6; i++) {
    const double a = (double(i) / 6) * TAU;
    const auto p = [&](double y, double q) { return Vec3(at.x + cos(a) * r * q, at.y - y * r, at.z + sin(a) * r * q); };
    k.cord(c.metal, {p(1.15, 0.72), p(1.6, 0.86), p(2.2, 0.86), p(2.6, 0.7)}, r * 0.065, skin, {.cols = 5});
  }
  lathe(k.sink(c.metal), {{0.001, -0.54 * r}, {0.12 * r, -0.52 * r}, {0.3 * r, -0.36 * r}, {0.84 * r, -0.24 * r}, {0.9 * r, -0.1 * r}, {0.84 * r, 0}, {0.001, 0}}, M(2.5), skin, {.cols = 12});
}
void tassel(Kit& k, std::string_view channel, std::string_view tie, const Vec3& at, double len, double r, const SkinAt& skin, const Vec3& way) {
  const Skin s = skin(at);
  const Vec3 w = way.clone().normalize();
  k.bead(channel, at.clone().addScaledVector(w, r * 0.7), r, s, {.rows = 6, .cols = 8});
  hoop(k, tie, at.clone().addScaledVector(w, r * 1.5), w, r * 0.72, r * 0.2, s);
  for (int i = 0; i < 9; i++) {
    const double a = i * 2.4, q = i ? 0.75 : 0;
    strand(k, k.sink(channel), at.clone().addScaledVector(w, r * 1.2).add({cos(a) * r * 0.42 * q, 0, sin(a) * r * 0.42 * q}), w + Vec3(cos(a) * 0.22 * q, 0, sin(a) * 0.22 * q), len * (0.85 + 0.2 * hash(i * 3.3)), r * 0.42, s);
  }
}
void leaf(Kit& k, std::string_view channel, const Vec3& a, const Vec3& d, double len, double wide, const SkinAt& skin, const Pt& face) {
  k.lock(a, d, {.len = len, .wide = wide, .thick = 0.16, .droop = 0.12, .flat = face ? Pt(Vec3().crossVectors(face, d)) : Pt(), .skin = skin(a), .points = 5, .sink = Str(channel), .belly = 0.42});
}
Skin mixSkin(const Skin& a, const Skin& b, double t) {
  Skin s{};
  for (size_t i = 0; i < s.size(); i++) s[i] = float(lerp(a[i], b[i], t));
  return s;
}
Fn<Skin(const Vec3& p)> loose(Kit& k) {
  return [&k](const Vec3& p) { return mixSkin(k.trunkAt(p), k.skinAt(p), 0.35); };
}
Fn<Skin(const Vec3& p)> drape(Kit& k) {
  const Vec3 at = k.need("saddle").at;
  return [&k, at](const Vec3& p) { return mixSkin(k.trunkAt(p), k.skinAt(p), lerp(0.3, p.z < at.z ? 0.85 : 0.6, smoothstep(at.y - 0.04, at.y - 0.16, p.y))); };
}
Back backMap(Kit& k, double from, double to, int n) {
  const List<V3> line = backLine(k, 0, 1, 12);
  constexpr int N = 44;
  const auto mid = [&](double z) {
    size_t i = 0;
    while (i + 2 < line.size() && z > line[i + 1][2]) i++;
    return lerp(line[i][1], line[i + 1][1], clamp((z - line[i][2]) / (line[i + 1][2] - line[i][2]), 0, 1));
  };
  return {.from = from, .to = to, .cuts = filled(n + 1, [&](int i) {
    const double z = lerp(from, to, double(i) / n);
    const List<RingPoint> ring = k.ring({0, mid(z), z}, {0, 0, 1}, N, 0, true);
    const auto side = [&](int s) {
      Back::Side b{.path = filled(N / 2 + 1, [&](int j) { return ring[(N + s * j) % N]; }), .len = {0}};
      for (int j = 1; j < static_cast<int>(b.path.size()); j++) {
        b.len.push_back(b.len[j - 1] + b.path[j].p.distanceTo(b.path[j - 1].p));
        if (b.path[j].p.x * s > b.path[b.wide].p.x * s + 1e-5) b.wide = j;
      }
      return b;
    };
    return std::array<Back::Side, 2>{side(1), side(-1)};
  })};
}
On Back::one(int i, double s, bool hang) const {
  const auto& [path, len, wide] = cuts[i][s < 0 ? 1 : 0];
  const double d = abs(s), g = s < 0 ? -1 : 1;
  if (hang && d > len[wide]) {
    const RingPoint& e = path[wide];
    const double y = d - len[wide];
    return {e.p + Vec3(0.06 * y * g, -y, 0), Vec3(g, 0, 0).lerp(e.n, max(0.0, 1 - y * 14)).normalize()};
  }
  size_t j = 0;
  while (j + 2 < len.size() && len[j + 1] < d) j++;
  const double t = clamp((d - len[j]) / either(len[j + 1] - len[j], 1), 0, 1);
  return {path[j].p.clone().lerp(path[j + 1].p, t), path[j].n.clone().lerp(path[j + 1].n, t).normalize()};
}
On Back::at(double z, double s, bool hang) const {
  const int n = static_cast<int>(cuts.size()) - 1;
  const double f = clamp((z - from) / (to - from), 0, 1) * n;
  const int i = min(n - 1, toInt(floor(f)));
  On a = one(i, s, hang);
  const On b = one(i + 1, s, hang);
  a.p.lerp(b.p, f - i);
  a.p.z = z;
  a.n.lerp(b.n, f - i).normalize();
  return a;
}
List<List<On>> panel(Kit& k, const Back& m, std::string_view channel, const Fn<V3(double a, double b)>& fn, int na, int nb, double thick, const PanelOptions& o) {
  const int R = na + 3, C = nb + 3;
  Floats P(R * C * 3), H(R * C * 3);
  List<Skin> skins;
  List<List<On>> out;
  const Fn<Skin(const Vec3&)> w = o.skin ? o.skin : loose(k);
  for (int i = 0; i < R; i++) {
    List<On> row;
    for (int j = 0; j < C; j++) {
      const bool rim = i == 0 || j == 0 || i == R - 1 || j == C - 1;
      const auto [z, s, up] = fn(clamp(double(i - 1) / na, 0, 1), clamp(double(j - 1) / nb, 0, 1));
      const On q = m.at(z, s, o.hang);
      const Vec3 p = q.p.clone().addScaledVector(q.n, rim ? up - thick : up);
      const int n = (i * C + j) * 3;
      p.toArray(P, n);
      q.n.toArray(H, n);
      skins.push_back(w(q.p));
      if (!rim) row.push_back({p, q.n});
    }
    if (!row.empty()) out.push_back(row);
  }
  addGrid(k.sink(channel), R, C, P, [&](int i, int j) -> const Skin& { return skins[i * C + j]; }, {.hint = &H});
  if (k.fur) {
    List<Vec3> all;
    for (const auto& row : out) for (const On& q : row) all.push_back(q.p);
    k.press(all, 0.03);
  }
  if (!o.hem.empty()) {
    // round it: along its first row, down its far side, back along the last row and up again
    List<Vec3> edge;
    const auto put = [&](const On& q) { edge.push_back(q.p.clone().addScaledVector(q.n, -thick * 0.4)); };
    for (const On& q : out[0]) put(q);
    for (size_t i = 1; i < out.size(); i++) put(out[i][nb]);
    for (int j = nb - 1; j >= 0; j--) put(out[na][j]);
    for (int i = na - 1; i >= 1; i--) put(out[i][0]);
    sweep(k.sink(o.hem), edge, Girth(orElse(o.hemWide, thick * 0.8)), [&](const Vec3& p, double) { return w(p); }, {.closed = true, .cols = 6});
  }
  return out;
}

// ---- how they move ----------------------------------------------------------------------------------------------------------------------------------
namespace {

using A = ClipContext;

/** By so many degrees round the side axis, in the side view. */
YZ tipped(const YZ& p, double deg) { const double s = sin(deg * DEG), c = cos(deg * DEG); return {p[0] * c - p[1] * s, p[0] * s + p[1] * c}; }
/**
 * What stands on the ground in a pose is the fetlock; the hoof is under it on a pastern that gives. Weight on a leg
 * (`tip` under 0) lets the fetlock down with the hoof flat; as a leg leaves (`tip` over 0) both roll over the toe,
 * which stays where it is. Done last in every clip, on whatever the clip has asked.
 */
void hoofs(APose& p, double L) {
  for (const LegDef& l : p.skel.legs) {
    LegPose& g = p.legs[l.id];
    const Str hoof = Str(l.side > 0 ? "Left" : "Right") + (l.kind == "fore" ? "Hoof" : "HindHoof");
    const V3 f = p.skel.j(l.toe), c = p.skel.j(hoof);
    const double own = clamp(g.flat, 0, 1) * (1 - clamp(g.free, 0, 1)), roll = g.tip > 0 ? g.tip * 0.72 : 0;
    const YZ v1{c[1] - f[1], c[2] - f[2]}, v2{-c[1], 0.042}, a = tipped(v1, g.tip), b = tipped(v2, roll);
    g.up += ((v1[0] + v2[0] - a[0] - b[0]) / L) * own;
    g.ahead += ((v1[1] + v2[1] - a[1] - b[1]) / L) * own;
    p.turn(hoof, (roll - g.tip) * own + 0.3 * g.curl * (1 - own));
  }
}
/** How far some bones are turned together about one of their axes, degrees. */
double angle(const APose& p, const List<Str>& names, double Quat::*axis) {
  double a = 0;
  for (const Str& n : names) if (const Quat* q = p.turns.get(n)) a += (2 * atan2(q->*axis, q->w)) / DEG;
  return a;
}
/** What hangs on it (a moose's bell, the tips of the ears, a long tail) comes after it: `q` is the pose a moment ago. */
void follow(APose& p, const APose& q) {
  const List<Str>&neck = p.skel.roles.neck, &tail = p.skel.roles.tail, rump{"Loin", "Hips"};
  List<Str> lead{"Chest"};
  lead.insert(lead.end(), neck.begin(), neck.end());
  lead.push_back("Head");
  const auto d = [&](const List<Str>& names, double Quat::*axis) { return clamp(angle(p, names, axis) - angle(q, names, axis), -30, 30); };
  const double up = clamp(p.up - q.up, -25, 25), x = d(lead, &Quat::x) - up, z = d(lead, &Quat::z) + clamp(p.roll - q.roll, -30, 30), dy = clamp(p.y - q.y, -0.2, 0.2);
  p.turn("Bell", angle(p, lead, &Quat::x) * -0.6 - 1.1 * x + 40 * dy, 0, -0.5 * angle(p, lead, &Quat::z) - 1.1 * z);
  for (const char* ear : {"LeftEar2", "RightEar2"}) p.turn(ear, clamp(-0.55 * x + 34 * dy, -24, 24), 0, clamp(-0.5 * z, -18, 18));
  if (tail.size() > 2) {
    const double hx = d(rump, &Quat::x) - up, hz = d(rump, &Quat::y) + p.left - q.left;
    for (size_t i = 1; i < tail.size(); i++) p.turn(tail[i], -0.14 * hx + dy * 24, -0.2 * hz, 0);
  }
}
/** Any clip on this body. */
AnimalClip own(const AnimalClip& c) {
  return c.with({.fn = [c](APose& p, double t, double u, const A& a) {
    c.fn(p, t, u, a);
    APose q(p.skel);
    const bool gait = c.length.isGait();
    const double long_ = gait ? gaitTime(a.gaits[c.length.gait], a.leg) * (c.strides ? c.strides : 1) : a.length, du = 0.09 / long_, v = c.loop ? mod(u - du + 1, 1) : max(0.0, u - du);
    c.fn(q, gait ? v : v * a.length, v, a);
    follow(p, q);
    hoofs(p, a.L);
  }});
}

}  // namespace

OwnClips clipsOf(const OwnClips& mine) {
  OwnClips all;
  for (const auto& [name, c] : QUADRUPED()) all[name] = c;
  for (const OwnClips* over : {&CERVID(), &mine}) for (const auto& [name, c] : *over) all[name] = c;
  for (auto& [name, c] : all) if (c) c = own(*c);
  return all;
}
Own M(const A& a) {
  const Manner& m = a.manner;
  return {orElse(m.neck, 0), orElse(m.head, 0), orElse(m.tail, 0), orElse(m.tailRun, 26), orElse(m.curl, 0), orElse(m.wag, 5), orElse(m.wagRate, 0.5)};
}
double armed(const A& a) {
  const Str *antlers = a.options.find("antlers"), *o = antlers ? antlers : a.options.find("horns");
  if (o && *o == "none") return 0;
  if (o && *o == "spikes") return 0.25;
  const double *rack = a.body.find("antlers"), *much = rack ? rack : a.body.find("horns");
  return clamp(much ? *much : 1, 0.3, 1.3);
}

const Named<Gait>& GOING() {
  static const Named<Gait> all{
    {"walk", {.time = 1.12, .stride = 1.75, .down = 0.63, .lift = {0.17, 0.12}, .ahead = {0.05, 0.02}, .flex = {58, 12}, .curl = 46, .tip = 34, .bob = {.much = 0.012, .times = 2, .at = 0.31}, .sway = 0.018, .roll = 1.8, .bend = 3, .nod = {.much = 4, .times = 2, .at = 0.31}}},
    {"trot", {.time = 0.74, .stride = 2.7, .down = 0.37, .beats = {{"HL", 0}, {"FR", 0}, {"HR", 0.5}, {"FL", 0.5}}, .lift = {0.28, 0.22}, .ahead = {0.08, 0.04}, .flex = {86, 26}, .curl = 62, .tip = 40, .carry = -0.025, .bob = {.much = 0.05, .times = 2, .at = 0.44}, .sway = 0.006, .roll = 1.2, .bend = 2, .nod = {.much = 1, .times = 2, .at = 0.4}}},
    {"canter", {.time = 0.62, .stride = 3.5, .down = 0.32, .beats = {{"HL", 0}, {"HR", 0.2}, {"FL", 0.24}, {"FR", 0.46}}, .lift = {0.32, 0.26}, .ahead = {0.08, 0.05}, .flex = {90, 30}, .curl = 64, .tip = 42, .carry = -0.05, .bob = {.much = 0.07, .times = 1, .at = 0.9}, .pitch = {.much = 6, .at = 0.05}, .arch = {.much = 9, .at = 0.95}, .roll = 1, .bend = 1, .nod = {.much = 5, .times = 1, .at = 0.08}}},
    {"gallop", {.time = 0.55, .stride = 4.7, .down = 0.18, .beats = {{"HL", 0}, {"HR", 0.11}, {"FR", 0.44}, {"FL", 0.55}}, .lift = {0.38, 0.34}, .ahead = {0.07, 0.08}, .flex = {60, 34}, .curl = 74, .tip = 46, .carry = -0.075, .bob = {.much = 0.1, .times = 1, .at = 0.3}, .pitch = {.much = 7, .at = 0.1}, .arch = {.much = 20, .at = 0.92}, .roll = 0.8, .bend = 0.8, .nod = {.much = 6, .times = 1, .at = 0.6}}},
    {"flee", {.time = 0.86, .stride = 4.5, .down = 0.16, .beats = {{"HL", 0}, {"HR", 0.05}, {"FR", 0.47}, {"FL", 0.56}}, .lift = {0.4, 0.34}, .ahead = {0.02, 0.06}, .flex = {96, 34}, .curl = 70, .tip = 46, .carry = -0.09, .bob = {.much = 0.16, .times = 1, .at = 0.31}, .pitch = {.much = 9, .at = 0.13}, .arch = {.much = 17, .at = 0.93}, .roll = 1, .bend = 1, .nod = {.much = 6, .times = 1, .at = 0.6}}},
    {"stalk", {.time = 2, .stride = 1.2, .down = 0.72, .lift = {0.24, 0.17}, .flex = {82, 16}, .curl = 50, .tip = 22, .carry = -0.05, .bob = {.much = 0.008, .times = 2, .at = 0.1}, .sway = 0.02, .roll = 2, .bend = 4, .nod = {.much = 1.5, .times = 2, .at = 0}}},
    {"prance", {.time = 1, .stride = 1.75, .down = 0.42, .beats = {{"HL", 0}, {"FR", 0}, {"HR", 0.5}, {"FL", 0.5}}, .lift = {0.42, 0.22}, .ahead = {0.14, 0.04}, .flex = {96, 26}, .curl = 58, .tip = 30, .bob = {.much = 0.05, .times = 2, .at = 0.44}, .sway = 0.008, .roll = 1.4, .bend = 2, .nod = {.much = 2.5, .times = 2, .at = 0.4}}},
  };
  return all;
}
void go(APose& p, const A& a, std::string_view name, double u, const GoWay& o) {
  Gait g = a.gaits[name];
  // (small ones go at so many strides a second that a knee has no time to fold as far, nor to snap straight)
  const double q = g.time < 0.8 ? clamp(pow(a.leg / 0.4, 0.75), 0.55, 1) : 1;
  if (q < 1) {
    g.lift = {g.lift[0] * q, g.lift[1] * q};
    g.flex = {g.flex[0] * q, g.flex[1] * q};
    g.curl = orElse(g.curl, 0) * q;
    g.tip = orElse(g.tip, 0) * q;
    g.carry = orElse(g.carry, 0) - 0.42 * (1 - q);
  }
  static const Named<double> gives{{"walk", 10}, {"trot", 22}, {"canter", 24}, {"gallop", 30}, {"prance", 18}};
  const double* usual = gives.find(name);
  const double drop = orElse(o.drop, usual ? *usual : 8) * o.much * q;
  stride(p, g, u, {.much = o.much, .back = o.back, .side = o.side, .turn = o.turn});
  for (const LegDef& l : p.skel.legs) {
    const double* beat = g.beats.find(l.id);
    const double at = mod(mod(u - (beat ? *beat : 0), 1) + 1, 1) / g.down;
    if (at < 1) p.legs[l.id].tip -= drop * sin(PI * min(1, at * 1.15)) * (1 - smoothstep(0.6, 0.85, at));
  }
}
void fly(APose& p, const A& a, std::string_view id, double k, const LegSet& o) {
  for (const LegDef& l : p.skel.legs) {
    if (l.id != id && !(id.size() == 1 && (id == "F") == (l.kind == "fore"))) continue;
    const V3 hip = p.skel.j(l.bones[0]);
    const Vec3& root = p.skel.at[0];
    const double dz = (hip[2] - root.z) / a.L, dy = (hip[1] - root.y) / a.L, s = sin(p.up * DEG), c = cos(p.up * DEG);
    LegPose& g = p.legs[l.id];
    const auto put = [](double& own, const Opt<double>& said) { if (said) own = *said; };
    put(g.out, o.out), put(g.tip, o.tip), put(g.curl, o.curl), put(g.flex, o.flex), put(g.lay, o.lay), put(g.splay, o.splay), put(g.toe, o.toe), put(g.free, o.free);
    if (!o.joints.empty()) g.joints = o.joints;
    g.flat = 1 - k;
    g.up = orElse(o.up, 0) + k * (p.y + dz * s + dy * (c - 1));
    g.ahead = orElse(o.ahead, 0) + k * (p.z + dz * (c - 1) - dy * s);
  }
}
void heave(APose& p, const A& a, double deg) {
  const Vec3 &r = p.skel.at[0], &h = p.skel.where("LeftThigh");
  const double y = h.y - r.y, z = h.z - r.z, c = cos(deg * DEG), s = sin(deg * DEG);
  p.up += deg;
  p.y += (y - y * c - z * s) / a.L;
  p.z += (z - z * c + y * s) / a.L;
}
APose& listen(APose& p, double t, char side, double turn, double a, double d, double back) {
  const double k = hold(t, a, a + 0.14, d - 0.2, d);
  return p.ears({.back = back * k, .turn = turn * k}, side);
}
APose& flick(APose& p, double t, double at, double much) {
  const List<Str>& b = p.skel.roles.tail;
  const double k = hold(t, at, at + 0.08, at + 0.42, at + 0.6) * much;
  if (p.skel.j(b[0])[1] - p.skel.j(b.back())[1] < 0.17) return p.tail({.up = 46 * k, .left = 34 * k * wave((t - at) * 4.2)});
  // (a long one swishes: once to each side, the tuft last)
  const double w = hold(t, at, at + 0.2, at + 0.75, at + 1.05) * much;
  return p.tail({.up = 9 * w, .left = 26 * w * wave((t - at) * 1.7), .wave = 26 * w, .at = (t - at) * 1.7, .turns = 0.5});
}
APose& chew(APose& p, double at, double much) { return p.jaw(much * (5 + 5 * cos(TAU * at))).turn("Jaw", 0, 7 * much * sin(TAU * at), 2 * much * sin(TAU * at)); }

namespace {
/** A hind leg let rest on the tip of its hoof, the hip over it sunk. */
void cocked(APose& p, std::string_view id, double k) {
  const int s = id == "HL" ? 1 : -1;
  p.shift(id, {.ahead = 0.1 * k, .tip = 40 * k});
  p.hips(0, 0, -4 * s * k);
  p.x -= 0.03 * s * k;
}
/** The forelegs tucked away under the breast. */
constexpr double TUCK[4] = {-34, 118, -160, -24};
/** Antlers too broad to be laid along a flank: how much of them there is. */
double broad(const A& a) {
  const Str* o = a.options.find("antlers");
  return o && (*o == "shovels" || *o == "reindeer") ? smoothstep(0.4, 0.8, armed(a)) : 0;
}
/** Whether it is of a kind that has antlers. */
bool antlered(const A& a) { const Str* o = a.options.find("antlers"); return o && !o->empty(); }
/** The head laid back along its flank, `k` of the way, as it sleeps; a broad crown is held up over it instead, the chin on the ground before it. */
void curled(APose& p, const A& a, double k) {
  if (broad(a) > 0.5) {
    p.muzzle = {.k = clamp(k, 0, 1), .y = 0.05, .pitch = 4, .bend = a.manner.bend};
    p.neck({.left = 20 * k}).head({.left = 6 * k});
    p.ears({.back = 20 * k, .out = 14 * k});
    p.tail({.sweep = 40 * k});
    return;
  }
  const double w = armed(a) * (antlered(a) ? 1 : 0.4);
  p.neck({.up = (-52 - 0.6 * M(a).neck) * k + 14 * w * k, .left = 128 * k - 26 * w * k}).head({.up = (4 - M(a).head) * k, .left = 34 * k, .tilt = (16 - 26 * w) * k});
  p.spine({.left = 10 * k});
  p.ears({.back = 20 * k, .out = 14 * k});
  p.tail({.sweep = 40 * k});
}
/** On its right side, `k` of the way; what it has on its head holds that up off the ground. */
void dead(APose& p, const A& a, double k) {
  const Str *antlers = a.options.find("antlers"), *horns = a.options.find("horns");
  const double f = smoothstep(0.1, 0.8, k), w = armed(a), wide = antlers && *antlers == "shovels" ? 1.5 : antlered(a) ? 1 : horns && *horns == "hooks" ? 0.7 : 0.35;
  p.roll += 86 * k;
  p.lie = smoothstep(0.35, 1, k);
  p.sink = 0.02;
  p.leg("FL", {.free = f, .joints = {10, 14, -20, -24}});
  p.leg("FR", {.free = f, .joints = {24, 8, -26, -22}});
  p.leg("HL", {.free = f, .joints = {-10, -14, 16, -18}});
  p.leg("HR", {.free = f, .joints = {6, -22, 24, -18}});
  p.neck({.up = (-M(a).neck - 24) * f, .left = 24 * w * wide * f}).head({.up = 6 * f, .left = 8 * w * f, .tilt = 40 * w * wide * f});
  p.tail({.up = -M(a).tail * f});
}
}  // namespace

void kneel(APose& p, const A& a, double k, double late) {
  const auto J = [&](const char* n) -> const Vec3& { return p.skel.where(Str("Left") + n); };
  const double drop = J("Hand").y - 0.028, long_ = J("UpperArm").z - J("Thigh").z, deg = asin(clamp(drop / long_, 0, 0.75)) / DEG;
  heave(p, a, -deg * k);
  // (the forelegs folded in the knee, the shanks back under them)
  p.leg("FL", {.free = smoothstep(0, 0.6 + 0, k), .joints = {18 + deg - 20, 6, -96, -10}});
  p.leg("FR", {.free = smoothstep(late, 0.6 + late, k), .joints = {18 + deg - 20, 6, -96, -10}});
}
void couch(APose& p, double k) {
  const double d = smoothstep(0, 1, k);
  p.lie = max(p.lie, d);
  p.sink = 0.03 * d;
  p.roll += 4 * d;
  p.leg("HL", {.out = 0.22 * d, .ahead = 0.42 * d, .lay = d, .splay = 32 * d}).leg("HR", {.out = 0.12 * d, .ahead = 0.44 * d, .lay = d, .splay = 38 * d});
  constexpr double other[4] = {8, -10, 4, 0};
  for (const int e : {0, 1}) {
    LegPose& l = p.legs[e ? "FR" : "FL"];
    List<double> to(4);
    for (size_t i = 0; i < 4; i++) to[i] = lerp(l.free ? i < l.joints.size() ? l.joints[i] : 0 : TUCK[i], TUCK[i] + e * other[i], d);
    l.joints = to;
    l.free = max(l.free, d);
  }
}
void settle(APose& p, const A& a, double s) {
  kneel(p, a, smoothstep(0, 0.42, s) * (1 - smoothstep(0.5, 0.95, s)));
  if (s > 0.42) p.legs["FL"].free = p.legs["FR"].free = 1;
  couch(p, smoothstep(0.46, 1, s));
}
void present(APose& p, const A& a, double k, double low) {
  p.neck({.up = (-46 * low - M(a).neck) * k}).head({.up = -30 * k});
  p.y -= 0.06 * k;
  p.up -= 5 * k;
}
void roar(APose& p, double t, const A& a) {
  const double k = hold(t, 0.15, 0.75, 2.55, 3.25), v = max(hold(t, 0.7, 0.85, 1.65, 1.85), 0.8 * hold(t, 1.95, 2.05, 2.3, 2.42), 0.7 * hold(t, 2.5, 2.56, 2.66, 2.8)), r = v * wave(t * 11);
  // the neck stretched out, the head laid back until the antlers lie along the withers
  p.neck({.up = (-20 - 0.5 * M(a).neck) * k + 0.8 * r}).head({.up = 62 * k + 1.3 * r, .left = 5 * k * wave(t / 3.4)});
  p.jaw(24 * v + 3 * r + 3 * k);
  p.turn("Tongue", 6 * v);
  // the belly heaves each of them out
  p.spine({.arch = -7 * hold(t, 0.2, 0.6, 0.65, 0.9) + 9 * v});
  p.z += 0.07 * k - 0.05 * hold(t, 0.1, 0.45, 0.5, 0.75);
  p.y -= 0.035 * v;
  p.shift("FL", {.ahead = 0.1 * k}).shift("FR", {.ahead = -0.05 * k}).shift("HL", {.ahead = -0.08 * k});
  p.ears({.back = 34 * k, .out = 8 * k});
  p.tail({.up = 26 * v});
  p.blink(0.55 * v + 0.2 * k);
}
void bark(APose& p, double t, const Doubles& at, double wide) {
  const double last = at.back(), h = hold(t, 0.05, 0.3, last + 0.4, last + 0.8);
  double v = 0, w = 0;
  for (const double s : at) v = max(v, hold(t, s, s + 0.05, s + 0.11, s + 0.26)), w = max(w, hold(t, s - 0.2, s - 0.06, s - 0.04, s + 0.05));
  p.neck({.up = 12 * h - 7 * w + 9 * v}).head({.up = 4 * h - 5 * w + 20 * v});
  p.jaw(wide * v);
  p.y += -0.03 * w + 0.035 * v;
  p.up += 2.5 * v;
  p.spine({.arch = 7 * w - 6 * v});
  p.ears({.back = -12 * h + 22 * v});
  p.tail({.up = 60 * h});
  p.leg("FR", {.ahead = 0.05 * h});
  p.blink(0.35 * v);
}
double flight(const A& a, double T, double cap) { return min(cap, (9.81 * pow(T * (clamp(pow(a.leg / 0.5, 0.25), 0.55, 1.5) / orElse(a.manner.tempo, 1)), 2)) / 8 / a.leg); }

const OwnClips& CERVID() {
  static const OwnClips all = quadruped_clips::fights({"Jab", "Butt"}).take({
    {"SitDown", std::nullopt},
    {"Sit", std::nullopt},
    {"StandUp", std::nullopt},
    {"Idle", clip("Stand", "stand", 8, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // never without an ear on something; it chews, stops to listen, and chews on
      const double l = hold(t, 0.8, 1.6, 3.6, 4.4), q = hold(t, 4.7, 5.1, 7.2, 7.8);
      cocked(p, "HL", l);
      p.breathe(u * 3, 0.9);
      p.neck({.up = 2 * wave(u + 0.2) - 2 * l + 5 * q, .left = 6 * wave(u + 0.1) + 10 * q}).head({.left = 6 * wave(u + 0.04) + 8 * q, .tilt = 2 * wave(u * 2)});
      chew(p, t * 1.5, 0.8 * hold(t, 0.4, 0.9, 4.0, 4.4));
      listen(p, t, 'L', 40, 1.2, 2.5, 14), listen(p, t, 'R', 46, 2.2, 3.9, 20), listen(p, t, 'L', -14, 4.7, 7.4, -12), listen(p, t, 'R', -10, 4.8, 6.1, -12), listen(p, t, 'R', 44, 6.2, 7.6, 16);
      p.tail({.wave = M(a).wag * 0.4, .at = u * 2, .turns = 0.35});
      flick(p, t, 2.7), flick(p, t, 6.5, 0.8);
      p.blink(blinks(t, 0.9, 3.4, 4.6, 7.3));
    }, {})},
    {"LookAround", clip("Look about", "stand", 7, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double l = keys(t, {{0, 0}, {0.6, 0}, {1.05, 46}, {2.7, 42}, {3.3, -34}, {4.9, -48}, {5.7, 0}, {7, 0}}), up = keys(t, {{0, 0}, {1.05, 12}, {3.1, 5}, {4.4, 13}, {7, 0}});
      p.neck({.up = up * 0.9, .left = l * 0.62}).head({.up = up * 0.1, .left = l * 0.5, .tilt = l * 0.08});
      p.spine({.left = l * 0.1});
      p.x -= l * 0.0005;
      // (the ears are there before the eyes)
      const double e = keys(t, {{0, 0}, {0.5, 0}, {0.75, 26}, {2.6, 20}, {2.95, -26}, {4.9, -22}, {5.5, 0}, {7, 0}});
      p.ears({.back = -10, .turn = -e}, 'R').ears({.back = -10, .turn = e}, 'L');
      p.look(l * 0.18 * hold(t, 0.7, 0.85, 1.2, 1.6));
      p.breathe(u * 3, 0.7);
      flick(p, t, 2.1, 0.7);
      p.leg("FR", {.ahead = 0.05});
      p.blink(blinks(t, 0.95, 3.1, 5.3));
    }, {})},
    {"Alert", clip("Prick up its ears", "stand", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.neck({.up = 15, .left = 3 * wave(u)}).head({.up = -5, .left = 4 * wave(u)});
      p.up += 3;
      p.y += 0.012;
      p.ears({.back = -16, .turn = -12});
      listen(p, t, 'R', 52, 1.5, 2.6, 24);
      p.breathe(u * 4, 0.6);
      p.leg("FR", {.ahead = -0.05}).leg("FL", {.ahead = 0.05});
      p.tail({.up = 34 + 6 * wave(u * 2)});
      p.blink(blinks(t, 2.9));
    }, {})},
    {"Freeze", clip("Freeze in mid-step", "stand", 5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // not a hair of it moves but the ears and the nostrils
      p.neck({.up = 17, .left = 14}).head({.up = -6, .left = 12});
      p.up += 2;
      p.z += 0.03;
      p.x -= 0.03;
      p.leg("FL", {.up = 0.3 + 0.012 * wave(u * 2), .ahead = 0.16, .flat = 0.1, .curl = 48, .flex = 74});
      p.leg("HL", {.ahead = -0.12, .tip = 12}).leg("HR", {.ahead = 0.05});
      p.ears({.back = -16, .turn = -12});
      listen(p, t, 'L', 60, 1.1, 2.2, 22), listen(p, t, 'R', 64, 2.6, 4.2, 26);
      p.breathe(u * 3, 0.35);
      p.tail({.up = 22 + 70 * hold(t, 3.4, 3.5, 4.1, 4.4)});
      p.blink(blinks(t, 2.4));
    }, {})},

    {"Walk", clip("Walk", "move", "walk", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 0.15);
      go(p, a, "walk", u);
      p.up += 0.8 * cos(TAU * 2 * (u - 0.06));
      p.level(0.62);
      p.tail({.wave = 6, .at = u, .turns = 0.4});
      p.ears({.back = 3 + 4 * wave(u * 2 + 0.1), .turn = 6 * wave(u)}, 'L').ears({.back = 3 + 4 * wave(u * 2 + 0.2), .turn = -8 * wave(u + 0.2)}, 'R');
    }, {})},
    {"Trot", clip("Trot", "move", "trot", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 0.6);
      p.neck({.up = 9}).head({.up = 2});
      go(p, a, "trot", u);
      p.level(0.75);
      p.tail({.up = 26, .wave = 5, .at = u, .turns = 0.4, .dip = 1.5});
      p.ears({.back = 2 + 6 * wave(u * 2 + 0.2)});
    }, {})},
    {"Canter", clip("Canter", "move", "canter", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 0.8);
      p.neck({.up = 4}).head({.up = 4});
      go(p, a, "canter", u);
      p.level(0.7);
      p.spine({.left = -3});
      p.tail({.up = 30, .at = u, .turns = 0.4, .dip = 3});
      p.ears({.back = 10 + 8 * wave(u + 0.3)});
    }, {})},
    {"Run", clip("Run, bound after bound", "move", "gallop", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 1);
      // the head stays up and steady, and what is on it is laid back
      p.neck({.up = -9 - M(a).neck * 0.4}).head({.up = 9 + 7 * armed(a)});
      go(p, a, "gallop", u);
      p.level(0.72);
      p.tail({.up = 62, .at = u, .turns = 0.45, .dip = 5});
      p.ears({.back = 38 + 10 * wave(u + 0.3)});
      p.jaw(6);
    }, {})},
    {"WalkBack", clip("Walk backward", "move", "walk", true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      p.neck({.up = 6}).head({.up = -5});
      stride(p, a.gaits["walk"].with({.beats = {{"HL", 0}, {"FR", 0.06}, {"HR", 0.5}, {"FL", 0.56}}, .tip = 12, .bob = {.much = 0.01, .times = 2, .at = 0}}), 1 - u, {.much = 0.5});
      p.level(0.7);
      p.ears({.back = 14 + 6 * wave(u)});
    }, {.speed = -0.5})},
    {"Sneak", clip("Go on tiptoe", "move", "stalk", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 0.2);
      // every foot is lifted high and put down as if the leaves would hear it
      p.neck({.up = -8, .left = 7 * wave(u + 0.1)}).head({.up = 2, .left = 8 * wave(u)});
      go(p, a, "stalk", u);
      p.level(0.85);
      p.ears({.back = -12, .turn = -8}).ears({.turn = 34 * max(0.0, wave(u))}, 'L').ears({.turn = 34 * max(0.0, -wave(u))}, 'R');
      p.tail({.up = -6});
    }, {})},
    {"Jump", clip("Jump", "move", 1.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a, ramp(t, 0.2, 0.5));
      const double rise = thrown(t, 0.42, 1.02), crouch = hold(t, 0, 0.27, 0.32, 0.46), air = hold(t, 0.37, 0.48, 0.94, 1.03), land = hold(t, 0.98, 1.1, 1.14, 1.4);
      p.y += -0.17 * crouch + flight(a, 0.6, 0.75) * rise - 0.13 * land;
      p.up += keys(t, {{0, 0}, {0.28, 9}, {0.46, 21}, {0.74, 0}, {1, -14}, {1.14, -4}, {1.4, 0}});
      p.spine({.arch = 14 * crouch - 6 * hold(t, 0.4, 0.5, 0.55, 0.7) + 9 * land});
      p.neck({.up = 7 * crouch - 12 * hold(t, 0.44, 0.62, 0.78, 1) + 6 * land});
      const double f = hold(t, 0.28, 0.54, 0.78, 0.98);
      fly(p, a, "F", air, {.up = 0.23 * f, .ahead = keys(t, {{0.28, 0}, {0.54, 0.08}, {0.94, 0.12}, {1.08, 0.05}, {1.4, 0}}), .curl = 60 * air, .flex = 116 * f});
      fly(p, a, "H", air, {.up = 0.12 * hold(t, 0.62, 0.8, 0.88, 1.05), .ahead = keys(t, {{0, 0}, {0.27, 0.12}, {0.5, -0.4}, {0.82, -0.18}, {1.04, 0.14}, {1.4, 0}}), .tip = 40 * hold(t, 0.34, 0.43, 0.43, 0.5), .curl = 50 * air});
      p.level(0.5);
      p.tail({.up = 70 * hold(t, 0.36, 0.6, 0.98, 1.35)});
      p.ears({.back = -8 + 34 * hold(t, 0.4, 0.55, 0.98, 1.3)});
    }, {.marks = {{"leap", 0.42}, {"land", 1.02}}})},
    {"LeapFence", clip("Leap a fence", "move", 1.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a, 0.7);
      // two strides of its own height up, the forelegs folded away, the back round over the rail, the hind legs drawn up after it
      const double rise = thrown(t, 0.4, 1.2), gather = hold(t, 0, 0.28, 0.33, 0.46), land = hold(t, 1.14, 1.28, 1.34, 1.6);
      p.y += -0.13 * gather + flight(a, 0.8, min(1.3, 0.85 + a.leg)) * rise - 0.15 * land;
      p.up += keys(t, {{0, 0}, {0.27, 16}, {0.46, 32}, {0.8, 3}, {1.14, -28}, {1.32, -7}, {1.6, 0}});
      p.spine({.arch = 12 * gather + 15 * hold(t, 0.5, 0.74, 0.86, 1.14) - 5 * hold(t, 0.36, 0.46, 0.5, 0.62)});
      p.neck({.up = keys(t, {{0, 0}, {0.27, 8}, {0.72, -20}, {1.02, -6}, {1.28, 12}, {1.6, 0}})}).head({.up = 10 * hold(t, 0.46, 0.68, 0.92, 1.2)});
      const double f = hold(t, 0.14, 0.44, 0.84, 1.08), h = hold(t, 0.56, 0.82, 1.0, 1.24);
      fly(p, a, "FL", hold(t, 0.12, 0.28, 1.1, 1.21), {.up = 0.27 * f, .ahead = keys(t, {{0, 0}, {0.42, 0.1}, {0.78, 0.13}, {1.14, 0.3}, {1.28, 0.12}, {1.6, 0}}), .curl = 66 * f, .flex = 126 * f});
      fly(p, a, "FR", hold(t, 0.15, 0.31, 1.18, 1.29), {.up = 0.24 * f + 0.16 * hold(t, 1.02, 1.17, 1.18, 1.29), .ahead = keys(t, {{0, 0}, {0.42, 0.14}, {0.78, 0.17}, {1.16, 0.4}, {1.3, 0.34}, {1.6, 0}}), .curl = 66 * f, .flex = 120 * f});
      fly(p, a, "H", hold(t, 0.4, 0.55, 1.2, 1.34), {.up = 0.27 * h, .ahead = keys(t, {{0, 0}, {0.24, 0.26}, {0.47, -0.42}, {0.74, -0.44}, {1.04, -0.24}, {1.34, 0.32}, {1.6, 0}}), .tip = 40 * hold(t, 0.32, 0.4, 0.4, 0.48), .curl = 60 * h});
      p.tail({.up = 88 * hold(t, 0.34, 0.6, 1.1, 1.5)});
      p.ears({.back = -10 + 38 * hold(t, 0.44, 0.7, 1.1, 1.5)});
    }, {.speed = 3.6, .marks = {{"leap", 0.4}, {"top", 0.8}, {"land", 1.2}}})},

    {"LieDown", clip("Lie down", "rest", 2.7, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double g = hold(t, 0, 0.5, 0.6, 1.2);
      p.shift("F", {.ahead = -0.08 * g}).shift("H", {.ahead = 0.12 * g});
      settle(p, a, keys(t, {{0.35, 0}, {1.15, 0.44}, {1.45, 0.5}, {2.45, 1}}));
      p.neck({.up = -12 * hold(t, 0.1, 0.8, 1.2, 2.2)}).level(0.7);
      p.ears({.back = 16 * hold(t, 0.4, 0.8, 1.8, 2.4)});
      p.tail({.up = 20 * hold(t, 1.2, 1.5, 1.8, 2.3)});
    }, {.into = "Lie"})},
    {"Lie", clip("Lie and chew the cud", "rest", 8, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      settle(p, a, 1);
      p.breathe(u * 3, 1.1);
      p.neck({.up = 3 * wave(u + 0.3), .left = 9 * wave(u)}).head({.left = 8 * wave(u), .tilt = 3 * wave(u + 0.2)});
      // it swallows, and a new mouthful comes up the neck
      const double s = hold(t, 4.5, 4.7, 4.9, 5.3);
      chew(p, t * 1.5, 1 - hold(t, 4.1, 4.4, 5.2, 5.6));
      p.neck({.up = 5 * s});
      listen(p, t, 'R', 42, 1.4, 2.9, 14), listen(p, t, 'L', 48, 3.6, 4.6, 18), listen(p, t, 'R', 30, 6, 6.9, 10);
      flick(p, t, 6.2, 0.6);
      p.blink(max(0.15, blinks(t, 0.7, 2.9, 4.8, 6.9)));
    }, {})},
    {"GetUp", clip("Get up", "rest", 2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // the rump first, a moment on the knees, and then before
      settle(p, a, keys(t, {{0.15, 1}, {0.95, 0.5}, {1.1, 0.44}, {1.75, 0}}));
      p.neck({.up = keys(t, {{0, 0}, {0.4, -14}, {1, 4}, {1.5, 9}, {2, 0}})}).level(0.6);
      p.ears({.back = 14 * hold(t, 0.1, 0.4, 1.2, 1.7)});
    }, {.into = "Idle"})},
    {"FallAsleep", clip("Curl up", "rest", 2.8, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      settle(p, a, 1);
      curled(p, a, keys(t, {{0, 0}, {0.7, 0.12}, {1, 0.08}, {2.4, 1.02}, {2.8, 1}}));
      p.blink(keys(t, {{0, 0}, {0.5, 0.75}, {0.9, 0.3}, {1.9, 1}}));
    }, {.into = "Sleep"})},
    {"Sleep", clip("Sleep curled up", "rest", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      settle(p, a, 1);
      curled(p, a, 1);
      p.breathe(u * 2, 1.7);
      listen(p, t, 'R', 36, 2.4, 3.3, 8), listen(p, t, 'L', 26, 4.6, 5.1);
      p.blink(1 - 0.3 * hold(t, 2.5, 2.7, 3.0, 3.3));
    }, {})},
    {"Hide", clip("Lie flat and hide", "rest", 5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      settle(p, a, 1);
      p.roll -= 5;
      // the neck along the ground, the ears flat, and not a sound
      p.muzzle = {.k = 1, .y = 0.09, .pitch = 24, .bend = a.manner.bend};
      p.ears({.back = 44, .out = 20});
      listen(p, t, 'L', 30, 2.2, 3, -20);
      p.breathe(u * 4, 0.5);
      p.tail({.up = -20});
      p.blink(blinks(t, 1.2, 3.6));
    }, {})},

    {"EatStart", clip("Head down to graze", "eat", 1.1, false, [](APose& p, double t, double, const A& a) { carried(p, a), graze(p, a, ramp(t, 0, 1.1)); }, {.into = "Eat"})},
    {"Eat", clip("Graze", "eat", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // nipped off with a jerk, here and there; once it looks up with its mouth full
      const double pull = max(hold(t, 0.7, 0.8, 0.82, 1.1), hold(t, 1.7, 1.8, 1.82, 2.1), hold(t, 5.2, 5.3, 5.32, 5.6)), look = hold(t, 2.6, 3.1, 4.2, 4.7);
      graze(p, a, 1 - 0.72 * look, 0.025 + 0.05 * pull);
      chew(p, t * 2, 0.8);
      p.head({.up = 5 * pull + 20 * look, .left = 6 * wave(u), .tilt = 3 * wave(u * 2)});
      p.neck({.left = 13 * wave(u)});
      p.breathe(u * 3, 0.5);
      listen(p, t, 'L', 34, 0.9, 1.9, 8), listen(p, t, 'R', 40, 2.7, 4.3, -10), listen(p, t, 'L', 30, 3, 4.4, -12);
      flick(p, t, 1.4), flick(p, t, 4.9);
      p.blink(blinks(t, 0.6, 2.8, 4.4));
    }, {})},
    {"EatEnd", clip("Head up again", "eat", 1, false, [](APose& p, double t, double, const A& a) { carried(p, a), graze(p, a, 1 - ramp(t, 0, 0.95)), chew(p, t * 2, 0.7 * (1 - ramp(t, 0.7, 1))); }, {.into = "Idle"})},
    {"Browse", clip("Eat leaves from above", "eat", 5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // stretched to the leaves, a twig drawn through the lips and torn off
      const double k = hold(t, 0.1, 0.8, 2.2, 3.1), pull = hold(t, 1.5, 1.95, 2.0, 2.2);
      p.up += 5 * k;
      p.z += 0.08 * k;
      p.y += 0.02 * k;
      p.leg("FL", {.ahead = 0.14}).leg("FR", {.ahead = -0.06}).leg("HL", {.ahead = -0.05});
      p.neck({.up = (20 - 0.7 * M(a).neck) * k - 5 * pull, .left = 8 * k * wave(t * 0.4)}).head({.up = 38 * k - 16 * pull, .left = 12 * k * wave(t * 0.5), .tilt = 12 * k * wave(t * 0.7)});
      p.jaw(13 * max(hold(t, 0.6, 0.75, 0.8, 0.95), hold(t, 1.05, 1.18, 1.22, 1.36)));
      chew(p, t * 2, 0.9 * hold(t, 2.4, 2.7, 4.6, 5));
      p.breathe(u * 2, 0.6);
      p.ears({.back = 6 * k});
      listen(p, t, 'R', 44, 3.2, 4.4, 10);
      flick(p, t, 3.4);
      p.blink(blinks(t, 0.7, 2.3, 4.1));
    }, {.marks = {{"bite", 1.05}}})},
    {"BrowseHigh", clip("Up on its hind legs for the leaves", "eat", 5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // it stands like a gerenuk, the forelegs let hang, and shifts a hind foot now and then to keep its balance
      const double pull = max(hold(t, 1.0, 1.4, 1.45, 1.65), hold(t, 3.2, 3.6, 3.65, 3.85)), s = wave(u);
      p.shift("H", {.ahead = 0.16});
      heave(p, a, 60 + 2 * wave(u * 2));
      p.hips(16);
      p.x += 0.03 * s;
      const double st = hold(t, 2.2, 2.35, 2.4, 2.6);
      p.shift("HL", {.out = 0.03, .up = 0.05 * st, .ahead = 0.05}).shift("HR", {.out = 0.02, .ahead = -0.06});
      p.leg("FL", {.free = 1, .joints = {30 + 5 * wave(u * 2), 34, -92 + 6 * s, -40}}).leg("FR", {.free = 1, .joints = {40 - 5 * wave(u * 2), 24, -84 - 6 * s, -36}});
      p.neck({.up = 10 - 0.5 * M(a).neck - 6 * pull, .left = 9 * s}).head({.up = 18 - 14 * pull, .left = 10 * wave(u + 0.1), .tilt = 9 * wave(u * 2)});
      p.jaw(13 * max(hold(t, 0.4, 0.55, 0.6, 0.75), hold(t, 0.8, 0.92, 0.96, 1.1), hold(t, 2.9, 3.05, 3.1, 3.25)));
      chew(p, t * 2, 0.8 * max(hold(t, 1.7, 1.9, 2.6, 2.8), hold(t, 3.9, 4.1, 4.8, 5)));
      p.breathe(u * 3, 0.6);
      p.ears({.back = 10});
      listen(p, t, 'L', 40, 1.9, 2.8, 8), listen(p, t, 'R', 40, 4, 4.8, 8);
      p.tail({.up = 44 + 8 * pull, .wave = 6, .at = u * 2});
      p.blink(blinks(t, 0.9, 2.7, 3.7));
    }, {.marks = {{"bite", 0.9}}})},
    {"PawSnow", clip("Dig for food", "eat", 5.2, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // the forefoot strikes through the snow three times, and then the muzzle goes into the hole
      const double dig = hold(t, 0, 0.3, 2.2, 2.6), s = mod(t / 0.75, 1), up = dig * hold(s, 0, 0.24, 0.36, 0.52), fw = keys(s, {{0, -0.14}, {0.36, 0.42}, {0.5, 0.4}, {0.86, -0.2}, {1, -0.14}}) * dig;
      graze(p, a, 0.45 * dig + 0.98 * hold(t, 2.4, 3, 4.5, 5.1), 0.035);
      p.x -= 0.05 * dig;
      p.z -= 0.04 * dig;
      p.leg("FL", {.up = 0.22 * up + 0.01 * dig, .ahead = fw + 0.1 * (1 - dig), .flat = 1 - 0.8 * up, .tip = 18 * dig * hold(s, 0.45, 0.6, 0.85, 1), .curl = 44 * up, .flex = 78 * up});
      chew(p, t * 2, 0.8 * hold(t, 3, 3.2, 4.6, 5));
      p.head({.up = 17 * dig, .left = 8 * wave(t * 0.8) * hold(t, 2.8, 3.2, 4.2, 4.6)});
      p.breathe(u * 3, 0.6);
      p.ears({.back = 5 + 7 * dig});
      listen(p, t, 'R', 44, 3.2, 4.2);
      flick(p, t, 3.9);
      p.blink(blinks(t, 1.3, 3.5));
    }, {})},
    {"ScratchEar", clip("Scratch its ear with a hind hoof", "feel", 3, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.15, 0.7, 2.3, 2.85), s = hold(t, 0.7, 0.85, 2.1, 2.3) * wave(t * 5);
      p.x -= 0.06 * k;
      p.y -= 0.09 * k;
      p.roll += 6 * k;
      p.spine({.arch = 12 * k, .left = 26 * k});
      p.neck({.up = (-44 - 0.7 * M(a).neck) * k, .left = 44 * k}).head({.up = -10 * k + 1.5 * s, .left = 24 * k, .tilt = 26 * k});
      p.leg("HL", {.out = 0.12 * k, .up = 1.0 * k + 0.035 * s, .ahead = 1.08 * k + 0.03 * s, .flat = 1 - k, .curl = 34 * k, .splay = 16 * k});
      p.shift("HR", {.out = -0.06 * k, .ahead = 0.1 * k});
      p.ears({.back = 10 * k, .out = 26 * k}, 'L');
      p.blink(0.8 * k);
      p.breathe(u * 2, 0.5);
      p.tail({.up = 20 * k});
    }, {})},
    {"Groom", clip("Lick its flank", "feel", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.1, 0.8, 3.1, 3.8), s = k * wave(t * 1.75), w = broad(a);
      p.spine({.left = 16 * k});
      p.neck({.up = (-24 + 14 * w - 0.6 * M(a).neck) * k + 5 * s, .left = (104 - 34 * w) * k}).head({.up = 4 * k + 11 * s, .left = (44 - 14 * w) * k, .tilt = (-8 + 40 * w) * k});
      p.jaw(7 * k + 5 * s);
      p.x += 0.03 * k;
      p.ears({.back = 18 * k});
      listen(p, t, 'R', 40, 1.6, 2.6);
      flick(p, t, 2.5);
      p.breathe(u * 2, 0.5);
      p.blink(max(0.35 * k, blinks(t, 0.5, 2.2)));
    }, {})},
    {"StampFoot", clip("Stamp and stare", "voice", 2.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // something is there: the foot is lifted slowly and brought down hard, twice, and it blows through its nose
      const double k = hold(t, 0, 0.3, 1.9, 2.4), up = max(hold(t, 0.25, 0.62, 0.7, 0.8), hold(t, 1.05, 1.35, 1.42, 1.52)), hit = max(hold(t, 0.78, 0.81, 0.83, 1.02), hold(t, 1.5, 1.53, 1.55, 1.75));
      p.neck({.up = 13 * k - 4 * hit}).head({.up = -4 * k - 5 * hit});
      p.y -= 0.018 * hit;
      p.x += 0.02 * k;
      p.leg("FR", {.up = 0.34 * up, .ahead = 0.12 * up, .flat = 1 - 0.9 * min(1, up * 3), .curl = 50 * up, .flex = 84 * up});
      p.ears({.back = -16 * k + 10 * hit});
      p.jaw(4 * hit);
      p.tail({.up = 74 * k});
      p.blink(0.5 * hit);
    }, {.marks = {{"stamp", 0.8}, {"call", 0.8}}})},
    {"Happy", clip("Gambol", "feel", 1.8, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a, 0.5);
      // two hops, to one side and to the other, and the heels up behind
      for (const auto& [t0, s] : {V2{0.1, 1}, V2{1.0, -1}}) {
        const double rise = 0.3 * thrown(t, t0 + 0.14, t0 + 0.56), w = hold(t, t0 - 0.12, t0 + 0.06, t0 + 0.1, t0 + 0.2), air = hold(t, t0 + 0.11, t0 + 0.18, t0 + 0.5, t0 + 0.56), land = hold(t, t0 + 0.52, t0 + 0.62, t0 + 0.64, t0 + 0.82);
        p.y += -0.08 * w + rise - 0.07 * land;
        p.up += 6 * w - 13 * hold(t, t0 + 0.16, t0 + 0.34, t0 + 0.38, t0 + 0.6);
        p.left += 7 * s * air;
        p.spine({.arch = 8 * w + 6 * air, .left = -8 * s * air});
        p.neck({.up = 5 * w - 8 * air, .left = 10 * s * air}).head({.up = 6 * air, .tilt = 12 * s * air});
        if (air > 0) {
          fly(p, a, "F", air, {.up = 0.12 * air, .ahead = 0.05 * air, .curl = 40 * air, .flex = 58 * air});
          fly(p, a, "H", air, {.up = 0.16 * air, .ahead = -0.2 * air, .curl = 50 * air, .flex = 20 * air});
        }
      }
      p.tail({.up = 84, .left = 26 * wave(u * 4)});
      p.ears({.back = 6 + 12 * wave(u * 2)});
      p.jaw(5);
    }, {})},
    {"Scared", clip("Tremble", "feel", 2.4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.y -= 0.13;
      p.z -= 0.07;
      p.up += 3;
      p.hips(13);
      p.spine({.arch = 12});
      p.leg("F", {.out = 0.04, .ahead = 0.1}).leg("H", {.ahead = 0.12});
      p.neck({.up = 4}).head({.up = 5 + 1.2 * wave(t * 12.5), .left = 9 * wave(u)});
      p.x += 0.004 * wave(t * 12.5);
      p.ears({.back = 38, .out = 10});
      p.tail({.up = -26});
      p.look(12 * wave(u));
      p.breathe(u * 5, 1.2);
      p.blink(blinks(t, 0.8, 1.6));
    }, {})},

    {"Call", clip("Bark", "voice", 1.9, false, [](APose& p, double t, double, const A& a) { carried(p, a), bark(p, t, {0.42, 0.95}); }, {.marks = {{"call", 0.42}}})},
    {"Threaten", clip("Show what it has on its head", "fight", 3, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      if (armed(a) > 0.2) {
        present(p, a, 0.62 + 0.1 * wave(u * 2), 0.8);
        p.neck({.left = 12 * wave(u)}).head({.left = 6 * wave(u + 0.05), .tilt = 13 * wave(u + 0.1)});
        const double s = hold(t, 0.4, 0.6, 1.7, 1.9), q = mod((t - 0.4) / 0.65, 1), up = s * hold(q, 0, 0.24, 0.36, 0.52);
        p.leg("FR", {.up = 0.18 * up, .ahead = s * keys(q, {{0, -0.1}, {0.36, 0.3}, {0.5, 0.28}, {0.86, -0.18}, {1, -0.1}}), .flat = 1 - 0.8 * up, .curl = 40 * up, .flex = 70 * up});
        p.x += 0.04 * s;
      } else {
        // what has nothing puts its ears down and its chin up, and lifts a hoof
        p.neck({.up = 14}).head({.up = 16, .left = 6 * wave(u)});
        const double up = hold(t, 0.7, 1.05, 1.5, 1.7);
        p.leg("FL", {.up = 0.4 * up, .ahead = 0.22 * up, .flat = 1 - up, .curl = 40 * up, .flex = 70 * up});
      }
      p.ears({.back = 48, .out = 6});
      p.tail({.up = 20});
      p.breathe(u * 3, 1.2);
      p.blink(0.2);
    }, {})},
    {"Attack", clip("Thrust with its head", "fight", 1.15, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double w = hold(t, 0, 0.3, 0.34, 0.48), s = hold(t, 0.34, 0.48, 0.56, 1.05), hook = hold(t, 0.46, 0.6, 0.64, 1.0);
      present(p, a, max(0.9 * w, s * (1 - 0.55 * hook)));
      p.z += -0.16 * w + 0.34 * s;
      p.y += -0.09 * w - 0.02 * s;
      p.spine({.arch = 13 * w - 9 * s});
      p.head({.up = 17 * hook, .tilt = 13 * hook});
      p.leg("FL", {.up = 0.12 * hold(t, 0.34, 0.41, 0.41, 0.49), .ahead = -0.04 * w + 0.4 * s, .flex = 40 * hold(t, 0.34, 0.41, 0.41, 0.49)});
      p.leg("FR", {.up = 0.1 * hold(t, 0.38, 0.45, 0.45, 0.52), .ahead = 0.26 * s});
      p.leg("H", {.tip = 26 * s});
      p.ears({.back = 48 * max(w, s)});
      p.tail({.up = 40 * s});
      p.blink(0.6 * s);
    }, {.marks = {{"hit", 0.52}}})},
    {"Box", clip("Up and strike with the forefeet", "fight", 2.2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double w = hold(t, 0, 0.28, 0.32, 0.52), k = keys(t, {{0.28, 0}, {0.75, 1.03}, {1, 0.98}, {1.3, 1}, {1.82, 0}, {2.2, 0}}), land = hold(t, 1.76, 1.88, 1.92, 2.2), s = hold(t, 0.66, 0.8, 1.35, 1.55), v = wave(t * 2.1);
      p.y -= 0.12 * w + 0.08 * land;
      p.hips(10 * w);
      p.shift("H", {.ahead = 0.14 * w + 0.1 * k});
      heave(p, a, 54 * k);
      p.hips(12 * k);
      const double d = smoothstep(0.02, 0.3, k);
      const auto J = [&](double q) { return List<double>{lerp(20, 52, k) + 16 * s * q, 26 - 22 * s * q, -72 + 54 * s * q, -40}; };
      p.leg("FL", {.free = d, .joints = J(v)}).leg("FR", {.free = d, .joints = J(-v)});
      p.neck({.up = -6 * w + 4 * k}).head({.up = 16 * k});
      p.jaw(6 * s);
      p.ears({.back = 52 * hold(t, 0.1, 0.4, 1.6, 2.1)});
      p.tail({.up = 60 * k});
      p.blink(0.3 * s);
    }, {.marks = {{"hit", 0.85}, {"land", 1.82}}})},
    {"Clash", clip("Lock heads and push", "fight", 3, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      // forehead to forehead, the hind legs driving, a heave and a wrench to one side and the other
      const double s = 0.5 + 0.5 * wave(u * 2), w = wave(u);
      present(p, a, 1);
      p.z += 0.1 + 0.09 * s;
      p.y -= 0.08 + 0.04 * s;
      p.hips(6 + 8 * s);
      p.spine({.arch = 9 * s, .left = 7 * w});
      p.neck({.left = 9 * w}).head({.up = 4 * s, .left = -5 * w, .tilt = 20 * w});
      p.x += 0.05 * w;
      p.leg("FL", {.out = 0.06, .ahead = 0.2}).leg("FR", {.out = 0.06, .ahead = -0.02});
      const auto st = [&](const char* id, double at, double base) {
        const double q = mod(mod(u * 2 - at, 1) + 1, 1), up = hold(q, 0, 0.12, 0.14, 0.28);
        p.leg(id, {.out = 0.05, .up = 0.09 * up, .ahead = base + 0.1 * keys(q, {{0, -1}, {0.28, 1}, {1, -1}}), .flat = 1 - 0.7 * up, .tip = 24 * hold(q, 0.6, 0.95, 0.97, 1) + 24 * (1 - smoothstep(0, 0.1, q))});
      };
      st("HL", 0.1, -0.04);
      st("HR", 0.6, -0.16);
      p.ears({.back = 50});
      p.tail({.up = 30, .wave = 8, .at = u * 2});
      p.jaw(4 * s);
      p.blink(0.5);
    }, {})},
    {"Hurt", clip("Hit", "fight", 0.8, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = keys(t, {{0, 0}, {0.09, 1}, {0.26, 0.7}, {0.62, -0.06}, {0.8, 0}});
      p.x -= 0.1 * k;
      p.z -= 0.06 * k;
      p.y -= 0.08 * k;
      p.roll += 6 * k;
      p.spine({.arch = 8 * k, .left = 14 * k});
      p.neck({.up = 12 * k, .left = 14 * k}).head({.up = 14 * k, .tilt = 11 * k});
      p.leg("FL", {.up = 0.14 * hold(t, 0.05, 0.16, 0.22, 0.4), .flex = 50 * hold(t, 0.05, 0.16, 0.22, 0.4)});
      p.jaw(17 * hold(t, 0, 0.08, 0.2, 0.42));
      p.ears({.back = 44 * k});
      p.tail({.up = 60 * k});
      p.blink(hold(t, 0, 0.06, 0.25, 0.42));
    }, {})},
    {"Die", clip("Fall and lie dead", "fight", 2.2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // the forelegs go, then it falls over to its side
      const double b = hold(t, 0, 0.45, 0.6, 1.05), k = keys(t, {{0.45, 0}, {1.2, 1.03}, {1.4, 0.99}, {1.55, 1}});
      p.y -= 0.34 * b;
      p.up -= 13 * b;
      p.neck({.up = 22 * hold(t, 0, 0.25, 0.4, 0.9)}).head({.up = 20 * hold(t, 0.05, 0.3, 0.4, 0.9)});
      dead(p, a, max(0.0, k));
      p.head({.tilt = 5 * ring(t - 1.25, 2, 0.5)});
      p.jaw(10 * ramp(t, 0.1, 0.4));
      p.ears({.back = 26 * ramp(t, 0, 0.3) * (1 - 0.5 * ramp(t, 1.2, 1.7))});
      p.blink(ramp(t, 1.3, 1.8));
    }, {.into = "Dead", .marks = {{"fall", 1.2}}})},
    {"Dead", clip("Lie dead", "fight", 1, true, [](APose& p, double, double, const A& a) {
      carried(p, a);
      dead(p, a, 1);
      p.jaw(10);
      p.ears({.back = 13});
      p.blink(1);
    }, {})},
  });
  return all;
}

}  // namespace fx::animals::cervids
