#include "../../core/prims.h"
#include "../clips/quadruped.h"
#include "../gait.h"
#include "../hoppers.h"
#include "../wear.h"

namespace fx::animals {

namespace {

using namespace hoppers;

/**
 * A frog, a toad and what comes before one. It is modelled half crouched, the hind legs folded no tighter than their
 * skin allows (thigh and shank must not touch, or they are one piece when the leg is stretched); every clip folds it
 * down from there (`squat`). 1 unit is 10 cm for the common one, whose body is 8 cm long.
 */

/** Places on the head in its own measure; from before the eyes on its snout is longer or shorter. */
struct HeadAt {
  V3 o{};
  double hs = 1, snout = 1;
  V3 operator()(double x, double y, double z) const { return {x * hs, o[1] + y * hs, o[2] + (z > 0.08 ? 0.08 + (z - 0.08) * snout : z) * hs}; }
};
struct Notes { HeadAt h; double hs, mw; V3 eye, ear; double er; V3 sh, hip, loin, hips, body, neck; };

/** Toes and fingers from the inside out: degrees from straight ahead, and how long. */
constexpr YZ HIND[] = {{-44, 0.095}, {-23, 0.145}, {-5, 0.195}, {13, 0.235}, {37, 0.165}}, FORE[] = {{-60, 0.068}, {-19, 0.08}, {15, 0.105}, {50, 0.078}};

/** How long the pole of a thing for one clip is, and how many times smaller than life it lies in the belly. */
constexpr double POLE = 0.02, SMALL = 24;
/** How far the mouth is open as it is modelled, degrees; it is drawn for 5, and everything on the jaw is let down by the rest. */
constexpr double JAW = 12, DROP = (JAW - 5) * D;
V3 dropped(const V3& j, const V3& p) {
  const double u = p[1] - j[1], v = p[2] - j[2];
  return {p[0], j[1] + u * cos(DROP) - v * sin(DROP), j[2] + v * cos(DROP) + u * sin(DROP)};
}

Skel skeleton(const Traits& t) {
  const Rec<double>& b = t.body;
  const double hs = b["head"] * (1 + 0.07 * t.toon), lg = b["legs"], wx = lerp(1, b["bulk"], 0.6), stance = b["stance"];
  Skel s;
  const double lift = (lg < 1 ? 0.2 : 0.07) * (lg - 1) + 0.16 * max(0, b["belly"] - 1), a = 15 * (stance - 1) * D;
  constexpr YZ H{0.225, -0.24};
  // (the back tips up about the hips; the head stays level on it)
  const auto R = [&](const YZ& p) { const double u = p[0] - H[0], v = p[1] - H[1]; return V3{0, H[0] + lift + u * cos(a) + v * sin(a), H[1] + v * cos(a) - u * sin(a)}; };
  s.bone("Body", nullptr, R({0.305, -0.02})).bone("Loin", "Body", R({0.3, -0.145})).bone("Hips", "Loin", R(H)).bone("Chest", "Body", R({0.325, 0.085})).bone("Neck1", "Chest", R({0.35, 0.155})).bone("Head", "Neck1", R({0.362, 0.2}));
  s.bone("Lungs", "Body", R({0.27, -0.05}));
  const HeadAt h{s.j("Head"), hs, b["snout"]};
  const double mw = b["mouth"];
  const V3 jw = h(0, -0.03, -0.03);
  const auto low = [&](double x, double y, double z) { return dropped(jw, h(x, y, z)); };
  s.bone("Jaw", "Head", jw).bone("Throat", "Jaw", low(0, -0.045, 0.045)).pair("Sac", "Jaw", h(0.13 * mw, -0.045, -0.02));
  const V3 eye = h(0.098 * lerp(1, mw, 0.6), 0.088, 0.075);
  // (an eye goes down into the head when it is shut, and with every mouthful)
  s.pair("Dome", "Head", {eye[0], eye[1] - 0.05 * hs, eye[2]}).pair("Eye", "Dome", eye).pair("Lid", "Dome", eye);
  s.bone("Tongue", "Jaw", low(0, -0.028, 0.19)).bone("TongueTip", "Tongue", low(0, -0.028, 0.07));
  // what turns up in one clip only (a fly, a leaf) is kept in the belly, tiny, until that clip fetches it out: see `prop`
  for (const Str n : {"Fly", "Leaf", "Stem"}) { const V3 c = R({0.27, -0.02}); s.bone(n + "Pole", "Body", c).bone(n, n + "Pole", {c[0], c[1], c[2] + POLE}); }
  const V3 sh = R({0.27, 0.12});
  const double fy = 0.02, top = sh[1] - fy, fz = 0.215 + 0.02 * (stance - 1);
  s.pair("Blade", "Chest", {0.1 * wx, sh[1] + 0.03, sh[2] - 0.02}).pair("UpperArm", "Blade", {0.13 * wx, sh[1], sh[2]}).pair("Forearm", "UpperArm", {0.205 * wx, fy + top * 0.57, lerp(sh[2], fz, 0.35) - 0.09}).pair("Hand", "Forearm", {0.182 * wx, fy + top * 0.14, fz - 0.045}).pair("Paw", "Hand", {0.168 * wx, fy, fz});
  const V3 hp = {0.07 * wx, 0.205 + lift, -0.24}, kn = {hp[0] + 0.165 * lg, hp[1] + 0.02, hp[2] + 0.235 * lg}, hk = {kn[0] - 0.03 * lg, 0.05, kn[2] - 0.33 * lg}, bl = {hk[0] + 0.03 * lg, fy, hk[2] + 0.2 * lg};
  s.pair("Thigh", "Hips", hp).pair("Shin", "Thigh", kn).pair("Foot", "Shin", hk).pair("Toe", "Foot", bl).pair("ToeTip", "Toe", {bl[0] + 0.01, 0.014, bl[2] + 0.1 * b["toes"]});
  for (int g : {1, -1}) {
    const Str side = g > 0 ? "Left" : "Right", c = g > 0 ? "L" : "R";
    s.legs.push_back({.id = "F" + c, .side = g, .kind = "fore", .bones = {side + "UpperArm", side + "Forearm", side + "Hand"}, .toe = side + "Paw", .blade = side + "Blade", .fold = {1, 0.12}, .axis = {-1, 0, 0}});
    s.legs.push_back({.id = "H" + c, .side = g, .kind = "hind", .bones = {side + "Thigh", side + "Shin", side + "Foot"}, .toe = side + "Toe", .fold = {1, 0.9}, .axis = {1, 0, 0}});
  }
  // what lies on the ground and stays there, whatever the frog does: only the first bone is moved about
  s.bone("Ground", nullptr, {0, 0, 0});
  List<Str> tail;
  if (t.options["tail"] == "tadpole") for (int i = 0; i < 6; i++) {
    const Str name = "Tail" + std::to_string(i + 1);
    s.bone(name, i ? tail.back() : Str("Hips"), {0, 0.19 + lift - 0.004 * i, -0.33 - 0.125 * b["tail"] * i});
    tail.push_back(name);
  }
  s.roles = {.front = {"Chest"}, .back = {"Loin", "Hips"}, .neck = {"Neck1"}, .head = "Head", .jaw = "Jaw", .tail = tail, .ears = {}, .eye = "Eye", .lid = "Lid", .wing = {}};
  note(t, Notes{.h = h, .hs = hs, .mw = mw, .eye = eye, .ear = h(0.158 * mw, 0.012, 0.0), .er = 0.036 * hs * b["ear"], .sh = sh, .hip = hp, .loin = s.j("Loin"), .hips = s.j("Hips"), .body = s.j("Body"), .neck = s.j("Neck1")});
  return s;
}

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const double w = k.b("bulk"), belly = k.b("belly");
  const Notes& N = noted<Notes>(k.traits);
  const HeadAt& h = N.h;
  const double hs = N.hs, mw = N.mw, er = N.er;
  const V3 &eye = N.eye, &ear = N.ear;
  const auto j = [&](std::string_view n) { return k.j(n); };
  const V3 hip = j("Hips"), loin = j("Loin"), body = j("Body"), chest = j("Chest"), neck = j("Neck1");
  f.cell = 0.0125;
  f.tube({.part = "trunk", .bones = {"Hips", "Loin", "Body", "Chest", "Neck1"}, .keys = {
    {.p = {0, hip[1] - 0.05, hip[2] - 0.095}, .r = {0.058 * w, 0.045}},
    {.p = {0, hip[1] - 0.002, hip[2] - 0.03}, .r = {0.112 * w, 0.088, 0.085 * belly}},
    {.p = {0, loin[1] - 0.045, loin[2] - 0.01}, .r = {0.152 * w, 0.1, 0.118 * belly}},
    {.p = {0, body[1] - 0.05, body[2]}, .r = {0.182 * w, 0.102, 0.14 * belly}},
    {.p = {0, chest[1] - 0.035, chest[2]}, .r = {0.178 * w, 0.1, 0.142 * belly}},
    {.p = {0, neck[1] - 0.012, neck[2] - 0.005}, .r = {lerp(0.165 * w, 0.165 * mw * hs, 0.5), 0.082, 0.112}},
    {.p = h(0, 0.004, 0.0), .r = {0.15 * mw * hs, 0.076 * hs, 0.075 * hs}},
  }, .k = 0.045});
  // the lungs, which it blows itself up with
  f.ball({.part = "trunk", .bone = "Lungs", .at = {0, body[1] - 0.075 - 0.02 * (belly - 1), body[2] - 0.035}, .r = {0.178 * w, 0.122 * belly, 0.165}, .k = 0.05});
  // the hump where the hips hang on the back, and the bone from there to the end of it
  f.tube({.part = "trunk", .bones = {"Hips", "Loin"}, .keys = {{.p = {0, hip[1] - 0.012, hip[2] - 0.085}, .r = 0.026}, {.p = {0, loin[1] + 0.034, loin[2] - 0.035}, .r = {0.05, 0.03}}, {.p = {0, body[1] + 0.03, body[2]}, .r = {0.05, 0.02}}}, .k = 0.03});

  f.tube({.part = "head", .bones = {"Head"}, .keys = {
    {.p = h(0, 0.004, -0.055), .r = {0.142 * mw * hs, 0.068 * hs, 0.05 * hs}},
    {.p = h(0, 0.016, 0.03), .r = {0.176 * mw * hs, 0.07 * hs, 0.05 * hs}},
    {.p = h(0, 0.013, 0.11), .r = {0.163 * mw * hs, 0.066 * hs, 0.044 * hs}},
    {.p = h(0, 0.002, 0.185), .r = {0.116 * mw * hs, 0.05 * hs, 0.034 * hs}},
    {.p = h(0, -0.008, 0.235), .r = {0.062 * mw * hs, 0.034 * hs, 0.026 * hs}},
  }, .k = 0.03 * hs});
  const auto low = [&](double x, double y, double z) { return dropped(j("Jaw"), h(x, y, z)); };
  f.tube({.part = "chin", .bones = {"Jaw"}, .keys = {
    {.p = low(0, -0.052, -0.05), .r = {0.136 * mw * hs, 0.034 * hs, 0.05 * hs}},
    {.p = low(0, -0.05, 0.03), .r = {0.173 * mw * hs, 0.032 * hs, 0.046 * hs}},
    {.p = low(0, -0.049, 0.11), .r = {0.16 * mw * hs, 0.028 * hs, 0.038 * hs}},
    {.p = low(0, -0.043, 0.185), .r = {0.111 * mw * hs, 0.022 * hs, 0.029 * hs}},
    {.p = low(0, -0.036, 0.23), .r = {0.058 * mw * hs, 0.016 * hs, 0.02 * hs}},
  }, .k = 0.022 * hs});
  f.ball({.part = "throat", .bone = "Throat", .at = low(0, -0.082, 0.05), .r = {0.098 * mw * hs, 0.03 * hs, 0.085 * hs}, .k = 0.03 * hs});
  f.both([&] {
    // the muscle that shuts such a mouth
    f.ball({.part = "head", .bone = "Head", .at = h(0.128 * mw, -0.004, -0.035), .r = {0.04 * hs, 0.05 * hs, 0.06 * hs}, .k = 0.03 * hs});
    f.ball({.part = "cheek", .bone = "LeftSac", .at = h(0.142 * mw, -0.046, -0.035), .r = {0.03 * hs, 0.03 * hs, 0.042 * hs}, .k = 0.02 * hs});
    const double r = 0.05 * hs * k.b("eyes");
    f.ball({.part = "dome", .bone = "LeftDome", .at = {eye[0] - 0.016 * hs, eye[1] - 0.006 * hs, eye[2] - 0.01 * hs}, .r = {r * 1.12, r * 1.1, r * 1.32}, .k = 0.022 * hs});
    f.dig({.cut = "socket", .at = {eye[0] + 0.006 * hs, eye[1] + 0.001 * hs, eye[2] + 0.004 * hs}, .r = r * 1.0, .k = 0.004});
    if (k.b("horns") > 0.05) { const double n = k.b("horns"); f.tube({.part = "dome", .bones = {"LeftDome"}, .keys = {{.p = {eye[0] - 0.012 * hs, eye[1] + 0.024 * hs, eye[2] - 0.004 * hs}, .r = {0.05 * hs, 0.056 * hs}}, {.p = {eye[0] + 0.02 * hs, eye[1] + (0.036 + 0.02 * n) * hs, eye[2] - 0.004 * hs}, .r = {0.026 * hs, 0.034 * hs}}, {.p = {eye[0] + (0.036 + 0.026 * n) * hs, eye[1] + (0.036 + 0.036 * n) * hs, eye[2] - 0.006 * hs}, .r = 0.008 * hs}}, .k = 0.02 * hs}); }
    f.dig({.cut = "nostril", .at = h(0.036 * mw, 0.026, 0.232), .r = {0.0075 * hs, 0.006 * hs, 0.009 * hs}, .k = 0.003});
    // the ear is a drum, flush with the skin
    if (k.b("ear") > 0.2) f.crease(filled(13, [&](int i) { const double q = (i / 12.0) * TAU; return Vec3(ear[0] + 0.006, ear[1] + cos(q) * er, ear[2] - 0.012 + sin(q) * er); }), 0.006, 0.006);
    // the fold from the eye to the hip
    const double ridge = k.b("ridge");
    if (ridge > 0.05) f.crease({{eye[0] + 0.015, eye[1] - 0.02 * hs, eye[2] - 0.06 * hs}, {0.125 * w, neck[1] + 0.028, neck[2] - 0.03}, {0.128 * w, body[1] + 0.012, body[2]}, {0.108 * w, loin[1] + 0.012, loin[2]}, {0.075 * w, hip[1] + 0.03, hip[2] - 0.02}}, 0.0085, -0.0085 * ridge);
    // the glands behind a toad's eyes
    if (k.b("glands") > 0.05) { const double g = k.b("glands"); f.ball({.part = "gland", .bone = "Neck1", .at = {0.108 * w, neck[1] + 0.035, neck[2] - 0.025}, .r = {0.026 + 0.018 * g, 0.018 + 0.014 * g, 0.045 + 0.02 * g}, .k = 0.012, .turn = {12, 24, -20}}); }
  });
  f.mouth({.corner = h(0, -0.026, -0.022), .tip = h(0, -0.022 - 0.29 * tan(DROP / 2), 0.27), .open = JAW, .gap = 0.006 * hs, .sag = -0.006 * hs});
  f.cutAs("lips", "mouth");

  f.both([&] {
    const V3 sh = j("LeftUpperArm"), el = j("LeftForearm"), wr = j("LeftHand"), ba = j("LeftPaw");
    const V3 hp = j("LeftThigh"), kn = j("LeftShin"), hk = j("LeftFoot"), bl = j("LeftToe");
    const double m = k.b("meat"), thin = lerp(1, m, 0.5), sole = max(1.0, thin);
    const auto mid = [](const V3& a, const V3& b, double t, const V3& d = {0, 0, 0}) { return V3{lerp(a[0], b[0], t) + d[0], lerp(a[1], b[1], t) + d[1], lerp(a[2], b[2], t) + d[2]}; };
    f.limb("fore", 0.03, [&] {
      f.tube({.part = "arm", .bones = {"LeftBlade", "LeftUpperArm", "LeftForearm", "LeftHand", "LeftPaw"}, .keys = {
        {.p = {sh[0] * 0.72, sh[1] + 0.012, sh[2] - 0.012}, .r = 0.052 * thin},
        {.p = mid(sh, el, 0.45), .r = {0.036 * thin, 0.04 * thin}},
        {.p = el, .r = 0.027 * thin},
        {.p = mid(el, wr, 0.4, {0.004, 0, 0}), .r = {0.034 * thin, 0.036 * thin}},
        {.p = wr, .r = {0.02 * thin, 0.021 * thin}},
        {.p = {ba[0], ba[1] + 0.002, ba[2] - 0.004}, .r = {0.027 * sole, 0.0165}},
      }, .k = 0.014});
    });
    f.limb("hind", 0.03, [&] {
      f.tube({.part = "thigh", .bones = {"LeftThigh", "LeftShin"}, .keys = {
        {.p = {hp[0] * 0.6, hp[1] - 0.004, hp[2] - 0.022}, .r = {0.06 * m, 0.066 * m}},
        {.p = mid(hp, kn, 0.3), .r = {0.055 * m, 0.064 * m}},
        {.p = mid(hp, kn, 0.68), .r = {0.036 * m, 0.044 * m}},
        {.p = kn, .r = {0.022 * thin, 0.0245 * thin}},
      }, .k = 0.012});
      f.tube({.part = "shank", .bones = {"LeftShin", "LeftFoot"}, .keys = {
        {.p = kn, .r = 0.022 * thin},
        {.p = mid(kn, hk, 0.36), .r = {0.031 * m, 0.033 * m}},
        {.p = mid(kn, hk, 0.7), .r = {0.021 * thin, 0.022 * thin}},
        {.p = hk, .r = 0.0185 * thin},
      }, .k = 0.006});
      f.tube({.part = "foot", .bones = {"LeftFoot", "LeftToe"}, .keys = {
        {.p = {hk[0], hk[1] - 0.004, hk[2] - 0.004}, .r = 0.0185 * thin},
        {.p = mid(hk, bl, 0.5, {0, -0.004, 0}), .r = {0.0185 * sole, 0.017}},
        {.p = {bl[0], bl[1], bl[2] - 0.01}, .r = {0.026 * sole, 0.0185}},
        {.p = {bl[0] + 0.004, bl[1] - 0.003, bl[2] + 0.022}, .r = {0.028 * sole, 0.013}},
      }, .k = 0.006});
    });
  });
  if (k.opt("tail") == "tadpole") {
    f.limb("tail", 0.03, [&] {
      List<TubeKey> keys{{.p = {0, hip[1] - 0.03, hip[2] - 0.05}, .r = {0.06, 0.07}}};
      for (int i = 0; i < 6; i++) keys.push_back({.p = j("Tail" + std::to_string(i + 1)), .r = {lerp(0.046, 0.013, i / 5.0), lerp(0.056, 0.016, i / 5.0)}});
      const V3 end = keys.back().p;
      keys.push_back({.p = {0, end[1] - 0.004, end[2] - 0.1 * k.b("tail")}, .r = 0.009});
      f.tube({.part = "tail", .bones = {"Hips", "Tail1", "Tail2", "Tail3", "Tail4", "Tail5", "Tail6"}, .keys = keys, .k = 0.02});
    });
  }
  const double warts = k.b("warts");
  if (warts > 0.05) f.relief([warts](double x, double y, double z) {
    if (y < 0.05) return 0.0;
    const Cell c = cells(x, y, z, 0.05, 3, 0.8);
    const double big = 0.45 + 0.55 * c.id, v = clamp(1 - pow(c.d / (0.24 + 0.2 * big), 2), 0, 1);
    return warts * 0.011 * smoothstep(0.12, 0.24, y) * big * v * v * (3 - 2 * v);
  }, 0.011 * warts);
  f.finer('y', 0, 0.05, 1.7);
  f.finer('y', h(0, -0.045, 0)[1], h(0, -0.008, 0)[1], 2.3);
  f.finer('z', h(0, 0, 0.17)[2], h(0, 0, 0.29)[2], 1.5);
}

/** Where the `i`th toe is, `v` of the way along it (0 to 1). */
Vec3 toeAt(const Kit& k, int s, bool hind, int i, double v) {
  const Vec3 b = v3(k.j(hind ? "LeftToe" : "LeftPaw"));
  const auto [a, l] = (hind ? HIND : FORE)[i];
  const double L = l * k.b("toes"), q = (a + (hind ? 8 : -10)) * D, r = 0.011;
  return Vec3((b.x + sin(q) * (0.012 + L * v)) * s, lerp(b.y, r, smoothstep(0, 0.5, v)) + 0.007 * sin(PI * min(1.0, v * 1.1)), b.z + (hind ? 0.014 : 0.004) + cos(q) * L * v);
}
void feet(Kit& k) {
  const double disc = k.b("discs"), fat = lerp(1, k.b("meat"), 0.4) * (k.opt("tail") == "tadpole" ? 0.7 : 1), web = k.b("web");
  k.sides([&](int s, const Str& side) {
    for (const bool hind : {true, false}) {
      const int count = hind ? int(std::size(HIND)) : int(std::size(FORE));
      const auto skin = [&](double v) { return hind ? k.skel.skin({{side + "Toe", 1 - smoothstep(0.3, 0.75, v)}, {side + "ToeTip", smoothstep(0.3, 0.75, v)}}) : k.on(side + "Paw"); };
      for (int i = 0; i < count; i++) {
        const auto line = filled(13, [&](int e) { return toeAt(k, s, hind, i, e / 12.0); });
        const double r0 = 0.0108 * fat;
        const auto thick = [&](double v) { return r0 * (1.12 - 0.36 * v) * (1 + 0.3 * exp(-pow((v - 0.36) / 0.07, 2)) + 0.3 * exp(-pow((v - 0.7) / 0.06, 2))); };
        k.coat("toe", [&](Sink& sink) { sweep(sink, line, thick, [&](const Vec3&, double v) { return skin(v); }, {.cols = k.n(7), .caps = true}); });
        const Vec3& tip = line.back();
        const double r1 = hind ? 0.0105 : 0.0118, R = lerp(r1 * fat, 0.027, disc);
        k.coat(disc > 0.3 ? "disc" : "toe", [&](Sink& sink) { ball(sink, Mat4().makeScale(R, lerp(R * 0.85, 0.0105, disc), R * 1.08).setPosition(tip.x, lerp(R * 0.8, 0.0115, disc), tip.z), skin(1), {.rows = 6, .cols = k.n(10)}); });
      }
      const double deep = hind ? web : web * 0.35 - 0.1;
      if (deep > 0.08) for (int i = 0; i + 1 < count; i++) for (int g : {1, -1}) k.coat("web", [&](Sink& sink) {
        sheet(sink, 8, 6, [&](double u, double v, Vec3& out) {
          const double c = 4 * u * (1 - u), w = v * deep * (1 - 0.3 * c);
          out.copy(toeAt(k, s, hind, i, w)).lerp(toeAt(k, s, hind, i + 1, w), u);
          out.y = lerp(out.y, 0.008, 0.75 * c) + g * 0.0014;
        }, [&](const Vec3&, double, double v) { return skin(v * deep); }, Vec3(0, g, 0));
      });
    }
  });
}

void parts(Kit& k) {
  const Notes& N = noted<Notes>(k.traits);
  const HeadAt& h = N.h;
  const V3& eye = N.eye;
  const double hs = N.hs, mw = N.mw, r = 0.05 * hs * k.b("eyes");
  const Str pupil = k.opt("pupil");
  eyes(k, {.at = eye, .r = r, .dir = {1, 0.12, 0.62}, .iris = 0.86, .pupil = pupil == "round" ? 0.56 : 0.62, .shape = pupil == "upright" ? "slit" : pupil == "round" ? "round" : "bar", .lid = 12, .rim = 0.1, .glint = 0.24, .low = 46});
  // the tongue is rooted at the front of the mouth and lies folded back: it flips out over the lip
  const V3 jaw = k.j("Jaw"), root = k.j("Tongue"), tip = k.j("TongueTip");
  const Skin way = k.on("Tongue"), end = k.on("TongueTip");
  const double wt = 0.05 * mw * hs;
  for (int g : {1, -1}) sheet(k.sink("tongue"), 10, 10, [&](double u, double v, Vec3& out) {
    const double a = u * 2 - 1, z = lerp(0.19, 0.03, v), w = wt * (v < 0.7 ? lerp(0.72, 0.8, v / 0.7) : sqrt(max(0.003, 1 - pow((v - 0.7) / 0.3, 2))) * lerp(0.8, 1, smoothstep(0.7, 0.8, v)));
    const V3 q = dropped(jaw, h(0, -0.028 + g * 0.008 * sqrt(1 - a * a * 0.96) * (0.7 + 0.6 * v) - 0.003 * cos(a * 3), z));
    out.set(a * w, q[1], q[2]);
  }, [&](const Vec3& p) { return p.z > lerp(root[2], tip[2], 0.86) ? way : end; }, Vec3(0, g, 0));
  if (k.opt("tail") == "tadpole") {
    const V3 a = k.j("Tail1");
    const double tl = k.b("tail"), z0 = a[2] + 0.07, z1 = k.j("Tail6")[2] - 0.2 * tl;
    const auto chain = k.chain({"Hips", "Tail1", "Tail2", "Tail3", "Tail4", "Tail5", "Tail6"});
    for (int s : {1, -1}) for (int up : {1, -1}) k.coat("fin", [&](Sink& sink) { sheet(sink, 5, 26, [&](double u, double v, Vec3& out) {
      const double q = sin(PI * pow(u, 0.72)) * (up > 0 ? 0.105 : 0.085) * (0.6 + 0.4 * tl) + 0.012 * (1 - u), z = lerp(z0, z1, u);
      out.set(s * 0.0045 * (1 - v), a[1] - 0.02 * u + up * (0.012 + q * v * (1 + 0.05 * sin(u * 40))), z);
    }, chain, Vec3(s, 0, 0)); });
  }
  // a fly, and a leaf to sit out the rain under: life size over SMALL
  {
    const Vec3 c = v3(k.j("Fly"));
    constexpr double q = 1 / SMALL;
    const auto at = [&](double x, double yy, double z) { return Vec3(c.x + x * q, c.y + yy * q, c.z + z * q); };
    const Skin skin = k.on("Fly");
    k.bead("bug", at(0, 0, 0), {0.02 * q, 0.019 * q, 0.026 * q}, skin, {.rows = 7, .cols = 10});
    k.bead("bug", at(0, 0.004, 0.034), {0.015 * q, 0.014 * q, 0.012 * q}, skin, {.rows = 6, .cols = 10});
    k.bead("bug", at(0, -0.006, -0.036), {0.017 * q, 0.016 * q, 0.03 * q}, skin, {.rows = 7, .cols = 10});
    k.sides([&](int s) {
      k.bead("bugEye", at(0.012 * s, 0.008, 0.038), 0.009 * q, skin, {.rows = 6, .cols = 8});
      for (int g : {1, -1}) sheet(k.sink("bugWing"), 5, 8, [&](double u, double v, Vec3& out) {
        const double a = u * TAU, x = 0.046 + 0.04 * cos(a) * v, z = -0.024 + 0.021 * sin(a) * v;
        out.copy(at(s * x, 0.02 + 0.014 * (x / 0.08) + g * 0.0008, z - 0.3 * x));
      }, [&] { return skin; }, Vec3(0, g, 0), true);
      for (double z : {-0.012, 0.004, 0.018}) k.cord("bug", {at(0.012 * s, -0.012, z), at(0.034 * s, -0.008, z * 1.8), at(0.042 * s, -0.034, z * 2.2)}, 0.0024 * q, skin, {.cols = 4});
    });
  }
  {
    const Vec3 l = v3(k.j("Leaf"));
    const Skin skin = k.on("Leaf");
    const double R = 0.56;
    const auto leaf = [&](double u, double v, double g) {
      // a water lily's: round, with a notch where the stalk is, the rim a little up and down
      const double a = lerp(0.09, TAU - 0.09, u), rr = R * v * (1 + 0.03 * sin(a * 7)), dip = 0.02 * cos(a * 9) * v * v - 0.17 * v * v;
      return Vec3(l.x + (sin(a) * rr) / SMALL, l.y + (dip + g * 0.006 - 0.004 * abs(sin(a * 4.5)) * v) / SMALL, l.z + (-cos(a) * rr) / SMALL);
    };
    for (int g : {1, -1}) sheet(k.sink(g > 0 ? "leaf" : "leafUnder"), 8, 40, [&](double u, double v, Vec3& out) { out.copy(leaf(u, max(0.01, v), g)); }, [&] { return skin; }, Vec3(0, g, 0));
    for (int i = 0; i < 9; i++) for (int g : {1, -1}) k.cord("leafVein", mapped(List<double>{0.04, 0.35, 0.65, 0.93}, [&](double v) { return leaf((i + 0.5) / 9, v, g * 1.5); }), 0.007 / SMALL, skin, {.cols = 4});
    // a reed to climb: it lies along the belly, and has no knots, for it would be seen to stand still
    const Vec3 r = v3(k.j("Stem"));
    const Skin on = k.on("Stem");
    constexpr double tall = 1.6;
    k.cord("reed", mapped(List<double>{-0.5, 0, 0.5}, [&](double v) { return Vec3(r.x, r.y, r.z + (v * tall) / SMALL); }), 0.038 / SMALL, on, {.cols = 10});
    for (int i = 0; i < 6; i++) { const double q = (i / 6.0) * TAU; k.cord("leafVein", mapped(List<double>{-0.49, 0, 0.49}, [&](double v) { return Vec3(r.x + (cos(q) * 0.036) / SMALL, r.y + (sin(q) * 0.036) / SMALL, r.z + (v * tall) / SMALL); }), 0.006 / SMALL, on, {.cols = 4}); }
    k.cord("leafVein", mapped(List<Vec3>{{0, 0.004, 0}, {0.01, -0.12, 0.01}, {-0.01, -0.3, 0.02}, {0.012, -0.46, 0}}, [&](const Vec3& p) { return l.clone().add(p.clone().multiplyScalar(1 / SMALL)); }), 0.017 / SMALL, skin, {.cols = 7});
  }
  feet(k);
  // a hat goes between the eyes; a collar under the chin and before the arms
  const Opt<Vec3> hat = k.flesh.hit({0, eye[1] - 0.05 * hs, eye[2] - 0.018 * hs}, {0, 1, 0});
  const V3 nk = {0, k.j("Neck1")[1] - 0.045, k.j("Neck1")[2] - 0.034}, front = {0, -0.16, 1}, g = {0, k.j("Body")[1] - 0.045, k.j("Body")[2] + 0.02};
  if (hat) k.anchor("hat", {.bone = "Head", .at = *hat, .r = 0.062 * hs});
  k.anchor("neck", {.bone = "Neck1", .at = nk, .up = {0, 1, 0.16}, .ahead = front, .r = 0.14 * k.b("bulk")});
  const Opt<Vec3> half = k.flesh.hit(g, {1, 0, 0}, 2, true);
  k.anchor("girth", {.bone = "Body", .at = g, .r = 0.8 * (half ? half->x : 0.18)});
}

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Notes& N = noted<Notes>(t);
  const V3 &eye = N.eye, &ear = N.ear, &sh = N.sh, o = N.h(0, 0, 0);
  const Str& pat = t.pattern;
  const double hs = N.hs, er = N.er, ax = abs(p.x), u = ax / hs, v = (p.y - o[1]) / hs, z = (p.z - o[2]) / hs, seed = t.seed;
  if (p.cut == "lips") {
    // dark along the edge of the jaws, red from there in, and darker down the throat
    const double W = N.mw * keys(z, {{-0.02, 0.165}, {0.03, 0.172}, {0.11, 0.158}, {0.185, 0.112}, {0.235, 0.058}, {0.26, 0}});
    p.set(c["mouth"]).mix(c["lipline"], 1 - edge(W - u, 0.02, 0.01)).tone(1 - 0.55 * (1 - edge(z, 0.03, 0.1)));
    return;
  }
  if (p.on == "fin") { p.set(c["fin"]).mix(c["dark"], 0.6 * spots(p, 0.05, 0.2, seed, 0.06)).mix(c["coat"], 0.6 * (1 - edge(abs(p.y - N.hips[1] + 0.035), 0.045, 0.02))); return; }
  const bool head = p.part == "head" || p.part == "dome" || p.part == "cheek", chin = p.part == "chin" || p.part == "throat", trunk = p.part == "trunk", leg = p.part == "thigh" || p.part == "shank" || p.part == "foot" || p.part == "arm";
  const double wild = (noise(p.x, p.y, p.z, 0.035, seed) - 0.5) * 2, fine = (noise(p.x, p.y, p.z, 0.012, seed + 3) - 0.5) * 2;
  if (p.on == "toe" || p.on == "web" || p.on == "disc") {
    p.set(p.on == "web" ? c["web"] : c["toes"]);
    if (p.on == "web") p.tone(0.92 + 0.1 * fine);
    else if (pat == "spotted" || pat == "mottled" || pat == "marble") p.mix(c["dark"], 0.5 * stripes(p, hypot(p.x, p.z), 0.05, 0.36, 0.3, seed));
    return;
  }
  // from the back down: the coat, then what lies on the ground; the lips are where the mouth is
  const double low = chin ? 1 : head ? 1 - edge(v + 0.012 * wild, u > 0.11 ? -0.012 : -0.02, 0.012) : leg ? 1 - edge(p.ny + 0.2 * wild, p.part == "arm" ? -0.55 : -0.78, 0.1) : 1 - edge(p.ny + 0.32 * wild + 0.12 * fine, -0.1, 0.12);
  const double back = head ? edge(v, 0.0, 0.03) : edge(p.ny + 0.2 * wild, 0.1, 0.2);
  p.set(c["coat"]);
  if (pat != "gold" && pat != "jewel" && pat != "bands") p.tone(0.95 + 0.09 * cloud(p.x, p.y, p.z, 0.09, seed + 9) + 0.05 * back);
  if (pat == "spotted" || pat == "mottled") {
    // blots with a pale rim, bars across the legs
    const double size = pat == "spotted" ? 0.105 : 0.085, fill = pat == "spotted" ? 0.27 : 0.33;
    if (leg) {
      const double bar = stripes(p, p.along + 0.03 * p.side, 0.082, 0.44, 0.22, seed), rim = stripes(p, p.along + 0.03 * p.side, 0.082, 0.62, 0.22, seed); p.mix(c["pale"], 0.5 * rim).mix(c["dark"], bar);
    } else {
      p.mix(c["pale"], 0.55 * spots(p, size, fill + 0.085, seed, 0.05)).mix(c["dark"], spots(p, size, fill, seed, 0.05));
      if (pat == "mottled") p.mix(c["pale"], 0.55 * (1 - edge(noise(p.x, p.y, p.z, 0.03, seed + 21), 0.27, 0.05)));
    }
  }
  if (pat == "marble") {
    // big patches with a dark line round them, the same on both sides, as on a carpet
    const double m = cloud(ax, p.y, p.z, 0.15, seed + 2), line = 1 - edge(abs(m - 0.5), 0.028, 0.012);
    p.mix(c["pale"], edge(m, 0.5, 0.01)).mix(c["dark"], line);
    if (leg) p.mix(c["dark"], 0.85 * stripes(p, p.along, 0.07, 0.3, 0.3, seed));
  }
  if (pat == "jewel") p.mix(c["dark"], head || p.ny > -0.3 ? spots(p, leg ? 0.052 : 0.07, leg ? 0.25 : 0.33, seed, 0.05) : 0);
  if (pat == "bands") {
    const double w = 0.05 * wild, along = leg ? stripes(p, p.along + 0.02, 0.12, 0.5, 0.25, seed) : 1 - edge(abs(mod((p.z + w + 0.31) / 0.215, 1) - 0.5), 0.27, 0.03);
    p.mix(c["dark"], along);
    if (!leg) p.mix(c["dark"], spots(p, 0.075, 0.2, seed, 0.05));
  }
  if (pat == "glass") { const double sp = spots(p, 0.05, 0.16, seed, 0.06); p.mix(c["pale"], sp * back); }
  if (low > 0) {
    p.mix(chin || head ? c["throat"] : c["belly"], low);
    if (pat == "spotted" || pat == "mottled") p.mix(c["dark"], 0.28 * low * (1 - edge(noise(p.x, p.y, p.z, 0.022, seed + 5), 0.3, 0.06)));
    if (pat == "marble") p.mix(c["dark"], 0.7 * low * spots(p, 0.07, 0.22, seed + 4, 0.05));
    if (pat == "jewel") p.mix(c["dark"], 0.9 * low * spots(p, 0.06, 0.2, seed + 4, 0.05));
    if (pat == "bands") p.mix(c["dark"], low * edge(noise(p.x, p.y, p.z, 0.06, seed + 5), 0.42, 0.04));
  }
  const double S = p.along;
  if (pat == "bars") {
    // the flanks are kept hidden until it jumps: blue with cream bars, and orange feet
    const double flank = trunk && p.z > N.hip[2] - 0.02 && p.z < sh[2] + 0.02 ? edge(-p.ny + 0.1 * wild, -0.28, 0.06) * edge(p.ny, -0.6, 0.1) : 0;
    p.mix(c["flank"], flank).mix(c["belly"], flank * (1 - edge(abs(mod(mod((p.z + 0.012 * wild) / 0.062, 1) + 1, 1) - 0.5), 0.17, 0.05)));
    if (leg && p.part != "thigh") p.mix(c["flank"], 0.9 * edge(-p.nx * p.side, 0.25, 0.1) * (1 - low));
    if (p.part == "thigh") p.mix(c["flank"], edge(-p.ny, 0.15, 0.1) * (1 - low));
    if (p.part == "foot") p.mix(c["toes"], edge(S, 0.12, 0.03));
  }
  if (pat == "glass" && trunk && low > 0) {
    // what is under a skin like that: the gut, the liver, the bright red heart
    const auto at = [&](double x, double zz, double rx, double rz) { return 1 - edge(hypot((p.x - x) / rx, (p.z - zz) / rz) + 0.12 * fine, 1, 0.1); };
    p.mix(c["gut"], 0.9 * low * at(0.01, -0.09, 0.105, 0.09)).mix(c["liver"], 0.85 * low * at(0.04, 0.025, 0.075, 0.045)).mix(c["heart"], low * at(-0.012, 0.085, 0.03, 0.028));
    p.mix(c["liver"], 0.5 * low * at(0.01, -0.09, 0.105, 0.09) * (1 - edge(abs(sin(p.x * 60 + sin(p.z * 50) * 2)), 0.25, 0.1)));
  }
  if (pat == "gold") p.mix(c["pale"], 0.8 * spots(p, 0.06, 0.18, seed, 0.06) * back).mix(c["dark"], 0.35 * strokes(p, 0.05, 0.022, 0.25, 4));
  // the mask from the eye over the drum to the arm, a pale lip under it
  if (pat == "spotted" || pat == "bars" || pat == "plain") {
    const List<V3> M = {{eye[0] + 0.02, eye[1] - 0.045 * hs, eye[2] - 0.02}, {ear[0], ear[1], ear[2] - 0.012}, {sh[0] + 0.03, sh[1] + 0.02, sh[2] - 0.015}};
    const double d = p.from(M, true), much = pat == "spotted" ? 1 : pat == "plain" ? 0.75 : 0;
    p.mix(c["mask"], much * (leg ? 0 : 1) * (1 - edge(d + 0.006 * wild, 0.036 * hs, 0.008)));
    if (head) p.mix(c["lip"], 0.9 * edge(v, -0.024, 0.006) * (1 - edge(v + 0.006 * wild, u > 0.08 ? -0.002 : -0.012, 0.007)) * edge(u + z * 0.3, 0.05, 0.02));
  }
  if (head) p.mix(c["dark"], 0.8 * (1 - edge(abs(v + 0.024), 0.0035, 0.004)) * edge(z, -0.05, 0.03));
  // the drum: a ring, and a dot where the bone is
  if (t.body["ear"] > 0.2 && ax > 0.1 * hs && (head || trunk)) {
    const double d = hypot(p.y - ear[1], p.z - ear[2] + 0.012) / er;
    if (d < 1.3) p.mix(c["drum"], 0.85 * (1 - edge(d, 0.86, 0.12))).mix(c["mask"], 0.75 * (1 - edge(abs(d - 1), 0.13, 0.08))).mix(c["mask"], 0.45 * (1 - edge(d, 0.3, 0.12)));
  }
  if (t.body["ridge"] > 0.05 && trunk) {
    const double w = lerp(1, t.body["bulk"], 1);
    const List<V3> R = {{eye[0] + 0.015, eye[1] - 0.02 * hs, eye[2] - 0.06 * hs}, {0.125 * w, N.neck[1] + 0.028, N.neck[2] - 0.03}, {0.128 * w, N.body[1] + 0.012, N.body[2]}, {0.108 * w, N.loin[1] + 0.012, N.loin[2]}, {0.075 * w, N.hips[1] + 0.03, N.hips[2] - 0.02}};
    const double d = p.from(R, true);
    p.mix(c["ridge"], 0.85 * (1 - edge(d, 0.0085, 0.005))).mix(c["dark"], 0.5 * (1 - edge(abs(d - 0.0125), 0.0025, 0.003)) * (p.ny < 0.8 ? 1 : 0.4));
  }
  if (t.body["glands"] > 0.05 && p.part == "gland") p.mix(c["pale"], 0.35).mix(c["dark"], 0.5 * spots(p, 0.022, 0.2, seed, 0.1));
  if (t.body["warts"] > 0.05 && !low) {
    const Cell q = cells(p.x, p.y, p.z, 0.05, 3, 0.8);
    const double r = 0.24 + 0.2 * (0.45 + 0.55 * q.id);
    p.mix(c["wart"], 0.6 * min(1.0, 1.4 * t.body["warts"]) * (1 - edge(q.d, r * 0.5, 0.1))).mix(c["dark"], 0.55 * min(1.0, t.body["warts"]) * (1 - edge(abs(q.d - r), 0.045, 0.05)));
  }
  if (p.part == "tail") p.mix(c["dark"], 0.5 * spots(p, 0.05, 0.22, seed + 2, 0.06));
  // wet: short lights that lie along the back; and the pen, in the hollows of the sides
  if (t.body["warts"] < 0.3 && p.ny > 0.25) p.mix({1, 1, 0.94}, 0.34 * strokes(p, 0.045, 0.026, 0.16, 5));
  if (p.ny < 0.35) p.tone(1 - 0.3 * strokes(p, 0.034, 0.013, 0.2, 2) * (low ? 0.5 : 1));
}

// ---- how it moves -------------------------------------------------------------------------------------------------------------------------------
using A = ClipContext;
constexpr const char *HANDS[] = {"FL", "FR"}, *FEET[] = {"HL", "HR"}, *SIDES[] = {"Left", "Right"};
/** A foot, or a hand, and a number of its own. */
struct Foot { Str id; double d; };

/** Points of its underside as modelled, to let it down on them. */
List<Low> under(const APose& p, const A& a) {
  const double b = a.body["belly"];
  const auto y = [&](const Str& n, double d, double z = 0) { const V3 j = p.skel.j(n); return Low{n, {0, j[1] - d, j[2] + z}}; };
  return {y("Hips", 0.002 + 0.085 * b, -0.03), y("Hips", 0.09, -0.09), y("Loin", 0.045 + 0.118 * b, -0.01), y("Body", 0.05 + 0.14 * b), y("Body", 0.075 + 0.124 * b, -0.06), y("Chest", 0.035 + 0.142 * b)};
}
/** A hind leg folded in three beside the rump, its knee ahead and out: where the ball of the foot is from where it is modelled. */
constexpr struct Fold { double ahead = -0.12, out = 0.3, splay = 4, toe = 10; } FOLD{};
struct Squat { double up = 13, over = 0.03; };
/** On its haunches: the hips let down until the rump lies on the ground, `up` degrees of its back over how it is modelled, the hind legs folded in three beside it. */
void squat(APose& p, const A& a, double k = 1, const Squat& o = {}) {
  tilt(p, o.up * k);
  settle(p, k, under(p, a), o.over);
  p.leg("H", {.out = FOLD.out * k, .ahead = FOLD.ahead * k, .lay = k, .splay = FOLD.splay * k, .toe = FOLD.toe * k});
  p.leg("F", {.out = 0.04 * k, .ahead = -0.16 * k, .splay = 24 * k, .toe = -10 * k});
}
/** Head in line with the back or level, whatever is wanted: `up` degrees over level. */
APose& face(APose& p, double up = 0, double much = 1) { return p.level(0.8 * much).head({.up = up}); }
const LegDef& legDef(const Skel& s, std::string_view id) {
  for (const LegDef& l : s.legs) if (l.id == id) return l;
  throw Refused("a frog has no leg of that name");
}
struct Spans { Named<double> of; };
/** How long a leg is, all of it straight. */
double span(const Skel& s, std::string_view id) {
  return s.kept.get<Spans>([&] {
    Spans m;
    for (const LegDef& l : s.legs) {
      double n = 0;
      for (int i = 0; i < int(l.bones.size()); i++) n += s.where(i + 1 < int(l.bones.size()) ? l.bones[i + 1] : l.toe).distanceTo(s.where(l.bones[i]));
      m.of[l.id] = n;
    }
    return m;
  }).of.at(id);
}
/** A leg straight out behind along the body, as in a leap and a kick: `k` of the way, `wide` how far apart. */
void trail(APose& p, std::string_view id, double k, double wide = 0.16, double down = 0.3) {
  const LegDef& l = legDef(p.skel, id);
  const Vec3 d = Vec3(wide * l.side, -down, -1).normalize().multiplyScalar(span(p.skel, id) * 0.98);
  put(p, id, point(p, "Hips", p.skel.where(l.bones[0]).clone().add(d)), k);
  const LegPose& g = p.legs[id];
  p.leg(id, {.flat = g.flat * (1 - k), .curl = 10 * k, .lay = g.lay * (1 - k), .splay = lerp(g.splay, 8, k), .toe = g.toe * (1 - k)});
}
/** A hind leg folded up against the flank in the air, `k` of the way. */
void tucked(APose& p, std::string_view id, double k, double up = 0.35, double ahead = 0) {
  const LegDef& l = legDef(p.skel, id);
  const double L = legOf(p.skel);
  const Vec3& r = p.skel.where(l.toe);
  put(p, id, point(p, "Hips", Vec3(r.x + 0.25 * L * l.side, r.y + up * L, r.z + ahead * L)), k);
  const LegPose& g = p.legs[id];
  p.leg(id, {.flat = g.flat * (1 - k), .curl = lerp(g.curl, 0, k), .lay = g.lay * (1 - k), .splay = lerp(g.splay, 6, k)});
}
/** The hands' and the feet's toes spread (over 1) or closed. */
void spread(APose& p, double k, std::string_view which = "FH") {
  for (const Str s : SIDES) {
    if (includes(which, 'H')) p.scales.set(s + "Toe", {k, 1, 1});
    if (includes(which, 'F')) p.scales.set(s + "Paw", {k, 1, 1});
  }
}
/** Blown up (over 0) or let out: the lungs, and the trunk over them. */
void blown(APose& p, double k) { p.scales.set("Lungs", {1 + 0.26 * k, 1 + 0.2 * k, 1 + 0.12 * k}); }
/** The sac it croaks with, 0 to 1: the skin of the throat, or one at each cheek. */
void sac(APose& p, const A& a, double k) {
  if (a.options["sac"] == "its cheeks") {
    for (const Str s : SIDES) p.scales.set(s + "Sac", {1 + 1.7 * k, 1 + 1.7 * k, 1 + 1.35 * k});
    p.scales.set("Throat", {1, 1 + 0.5 * k, 1});
  } else p.scales.set("Throat", {1 + 0.95 * k, 1 + 3.3 * k, 1 + 0.75 * k});
}
/** Something that is seen in one clip only (Fly, Leaf, Stem), fetched out of its belly to a place in the world: `size` 1 as big as it is, 0 not there. */
void prop(APose& p, const Str& name, const Vec3& at, double size, const Quat& q = {}) {
  const BoneAt pole = bone(p, name + "Pole");
  Vec3 d = at.clone().sub(pole.p);
  const double l = max(1e-4, d.length()), s = l / POLE, z = (SMALL * max(0.001, size)) / s;
  const Quat turn = Quat().setFromUnitVectors(Vec3(0, 0, 1), d.multiplyScalar(1 / l).applyQuaternion(pole.q.clone().invert()));
  p.turns.set(name + "Pole", turn);
  p.scales.set(name + "Pole", {s, s, s});
  p.turns.set(name, pole.q.clone().multiply(turn).invert().multiply(q));
  p.scales.set(name, {z, z, z});
}
/** The tongue thrown out at something, `k` of the way there; gives where its end is. Called when the head and the jaw are where they are going to be. */
Vec3 lick(APose& p, const Vec3& at, double k) {
  const Skel& s = p.skel;
  const Vec3& o = s.where("Tongue");
  const double len = o.distanceTo(s.where("TongueTip")) + 0.035;
  const BoneAt jaw = bone(p, "Jaw");
  const Quat q = jaw.q.clone().multiply(Quat().setFromAxisAngle(Vec3(1, 0, 0), (p.gape - JAW) * D));
  const Vec3 root = o.clone().sub(s.where("Jaw")).applyQuaternion(q).add(jaw.p), d = at.clone().sub(root).applyQuaternion(q.clone().invert());
  const double far = d.length(), over = smoothstep(0, 0.35, k), size = max(1.0, lerp(1, far / len, smoothstep(0.12, 1, k)));
  p.turn("Tongue", (over * mod(atan2(d.y, -hypot(d.x, d.z)) + TAU, TAU)) / D, (over * atan2(d.x, d.z)) / D);
  p.scales.set("Tongue", {lerp(1, 0.95, over), 1 + 1.7 * over, size});
  p.scales.set("TongueTip", {lerp(1, 1.5, over), 1, 1 / size});
  return root.clone().lerp(at, over * min(1.0, (size * len) / far));
}
/** A fly's way of flying: here and there about a place. */
Vec3 buzz(double t, const Vec3& at, double r = 0.1) { return at.clone().add(Vec3(sin(t * 9.1) * r + sin(t * 23) * r * 0.3, sin(t * 12.7 + 1) * r * 0.5, cos(t * 7.3) * r * 0.8)); }

/** Up until nothing of its underside is in the ground. */
void lifted(APose& p, const A& a) {
  double low = INFINITY;
  for (const auto& [b, at] : under(p, a)) low = min(low, point(p, b, at).y);
  if (low < 0.004) p.y += (0.004 - low) / legOf(p.skel);
}
/** Every foot and hand held within what its leg can reach, the way the solver has it; and no belly in the ground. */
void able(APose& p, const A& a) {
  const bool floor = !p.through && !p.lie;
  if (floor) lifted(p, a);
  const Skel& s = p.skel;
  const double L = legOf(s);
  for (const LegDef& l : s.legs) {
    LegPose& g = p.legs[l.id];
    if (g.free >= 1) continue;
    const bool hind = l.kind == "hind";
    Vec3 from = bone(p, l.bones[0]).p;
    if (!l.blade.empty()) {
      const BoneAt b = bone(p, l.blade);
      from = s.where(l.bones[0]).clone().sub(s.where(l.blade)).applyAxisAngle(Vec3(1, 0, 0), -clamp(g.ahead * 26 * (1 - g.free), -18, 18) * D).applyQuaternion(b.q).add(b.p);
    }
    const Vec3& r = s.where(l.toe);
    Vec3 at(r.x + g.out * l.side * L, r.y + g.up * L, r.z + g.ahead * L);
    const double n = span(s, l.id), far = 0.955 * n;
    // (toes that hang are longer than a sole is thick)
    if (floor) at.y = max(at.y, r.y + 0.1 * (1 - g.flat) * a.body["toes"] * (hind ? 1 : 0.4));
    const double d = at.distanceTo(from), near = (hind ? 0.3 : 0.2) * n * (1 - g.flat);
    if (d > far) at.lerp(from, 1 - far / d);
    else if (d < near) at.lerp(from, 1 - near / max(1e-4, d));
    g.lay *= 1 - smoothstep(0.34, 0.92, d / n);
    put(p, l.id, at);
  }
}
/** How flat on the ground the heel has to be for a hip that is so low. */
double heel(const APose& p, std::string_view id) { return 1 - smoothstep(0.17, 0.36, bone(p, id == "HL" ? "LeftThigh" : "RightThigh").p.y); }

/** The haunches as it sits between two clips: where every clip of its own begins and ends. */
void sat(APose& p, const A& a, double k = 1) {
  squat(p, a, k);
  face(p, 6 * k, k);
}
/** Low on its bent legs, belly clear of the ground, elbows and knees out: how it crawls. */
void crawl(APose& p, const A& a, double high = 0.3) {
  tilt(p, 3);
  settle(p, 1, under(p, a), high);
  p.leg("H", {.out = 0.42, .ahead = -0.1, .splay = 4, .toe = 12});
  p.leg("F", {.out = 0.22, .ahead = -0.05, .splay = 34, .toe = -14});
  face(p, 4);
}
/** The hind feet of a crawl: flat as they come down, the heel up as they leave. */
void heels(APose& p, double u, const Gait& g) {
  for (const Str id : FEET) {
    const double at = mod(mod(u - g.beats.at(id), 1) + 1, 1), on = at / g.down, v = (at - g.down) / (1 - g.down);
    p.leg(id, {.lay = 0.9 * (at < g.down ? 1 - smoothstep(0.45, 1, on) : smoothstep(0.55, 1, v))});
  }
}
struct Croak { double hum = 14, up = 9, keep = 0.18; };
/** Croaking, a few times: the lungs are pressed into the sac and it sounds; `beats` when each begins, `lasts` how long it goes on, `hum` how fast it trembles. */
void croak(APose& p, double t, const A& a, const List<double>& beats, double lasts, const Croak& o = {}) {
  sat(p, a);
  const double to = beats.back() + lasts + 0.3, k = hold(t, 0.05, 0.05 + 0.3, to - 0.25, to);
  double b = -INFINITY;
  for (double c : beats) b = max(b, hold(t, c, c + lasts * 0.3, c + lasts * 0.62, c + lasts));
  // (its mouth stays shut all the while)
  tilt(p, (o.up + 3 * b) * k);
  p.leg("F", {.splay = 24 + 8 * b});
  p.head({.up = 5 * k + 3 * b});
  sac(p, a, max(o.keep * k, b) * (1 + 0.05 * wave(t * o.hum) * b));
  blown(p, 0.7 * k - 1.25 * b);
  p.blink(0.35 * b);
}
void swimKick(APose& p, double u, double much = 1) {
  // the legs drawn up slowly, thrown back at once, and then a long glide with everything along the body
  const double out = keys(u, {{0, 0.72}, {0.08, 0.9}, {0.4, 0.02}, {0.44, 0}, {0.58, 1}, {0.8, 1}, {1, 0.72}}) * much + 1 - much;
  p.through = true;
  p.up += -14 + 7 * hold(u, 0.4, 0.55, 0.6, 0.9);
  p.y += 0.6 + 0.12 * wave(u + 0.1);
  p.z += 0.5 * keys(u, {{0, 0.3}, {0.44, -0.9}, {0.68, 0.9}, {1, 0.3}}) * much;
  for (const Str id : FEET) {
    const double wide = 1.5 * hold(u, 0.42, 0.5, 0.5, 0.62) + 0.12;
    tucked(p, id, 1, 0.55, -0.35);
    trail(p, id, smoothstep(0, 1, out), wide, 0.12);
  }
  // the hands: out and back once as the legs come up, then laid along the belly
  const double h = hold(u, 0.05, 0.25, 0.3, 0.52);
  for (const Str id : HANDS) arm(p, id, {.out = 0.1 + 0.5 * h, .up = 0.5 + 0.35 * h, .ahead = lerp(-0.95, 0.15, h), .curl = 50 - 60 * h, .splay = 30});
  spread(p, 1 + 0.35 * hold(u, 0.4, 0.5, 0.56, 0.7) - 0.45 * hold(u, 0.62, 0.8, 1.3, 1.4) - 0.45 * (1 - smoothstep(0, 0.12, u)), "H");
  p.neck({.up = 2}).head({.up = 6 - 5 * hold(u, 0.42, 0.55, 0.65, 0.85)});
}

/** Its own chain of leaps: how long the feet are down, and the way of the body over it. */
constexpr struct Hop { double time = 2.95, stride = 9, down = 0.47; } HOP{};
void hops(APose& p, double u, const A& a) {
  constexpr double d = HOP.down, air = 1 - d, y0 = 2.2, y1 = 0.4, ground = 2.7;
  const Gait& gallop = a.gaits["gallop"];
  const double L = legOf(p.skel), S = gallop.stride, h = riseOf(gallop.time, air), v0 = (4 * h + y1 - y0) / air, v1 = (-4 * h + y1 - y0) / air, w = (u - d) / air, V = (S - ground) / air;
  // over the ground: it lands on its hands, folds up behind them, and is gone again
  const double y = u < d ? path(u, {{0, y1, v1}, {0.17, 0.02, 0}, {0.25, 0, 0}, {d, y0, v0}}) : y0 + (y1 - y0) * w + 4 * h * w * (1 - w);
  const double z = u < d ? path(u, {{0, 0, V}, {0.14, 0.85, 1.6}, {0.26, 1.05, 1.2}, {d, ground, V}}) : ground + V * (u - d), mid = 0.5 * S - 0.5 * ground - 0.2, shift = mid - 0.9;
  const double pitch = keys(u, {{0, -24}, {0.13, 8}, {0.25, 14}, {0.4, 32}, {d + 0.02, 40}, {0.72, 6}, {0.9, -26}, {1, -24}});
  squat(p, a, 1, {.up = 0});
  tilt(p, 0);
  p.y += y;
  p.z += z - S * u + mid - 0.9;
  p.up += pitch;
  p.spine({.arch = 10 * hold(u, 0.02, 0.14, 0.24, 0.4) - 7 * hold(u, 0.42, 0.52, 0.6, 0.8)});
  if (u < d) lifted(p, a);
  for (const LegDef& l : p.skel.legs) {
    const Vec3& r = p.skel.where(l.toe);
    LegPose& g = p.legs[l.id];
    if (l.kind == "fore") {
      // the hands take the landing, turned in, and leave as it straightens
      constexpr double on = 0.24;
      const auto planted = [&](double q) { return Vec3(r.x + 0.06 * L * l.side, r.y, r.z + (0.3 + shift - S * q) * L); };
      if (u <= on) {
        put(p, l.id, planted(u));
        p.leg(l.id, {.flat = 1, .tip = 30 * smoothstep(0.16, on, u)});
      } else {
        const double v = (u - on) / (1 - on), b = smoothstep(0, 0.3, v), f = smoothstep(0.5, 0.86, v), e = smoothstep(0.84, 1, v);
        arm(p, l.id, {.out = 0.16 - 0.1 * f, .up = 0.3 + 0.25 * b * (1 - f), .ahead = -0.55 * b * (1 - f) + 0.55 * f, .curl = 46 * (1 - f), .splay = 24});
        const Vec3 was(r.x + g.out * l.side * L, r.y + g.up * L, r.z + g.ahead * L);
        put(p, l.id, planted(u).setY(r.y + 0.05).lerp(was, smoothstep(0, 0.22, v)).lerp(planted(u - 1), e));
        g.flat = max(1 - smoothstep(0, 0.2, v), e);
      }
      continue;
    }
    constexpr double from = 0.13, to = d + 0.01;
    const double uu = u < from ? u + 1 : u;
    const auto planted = [&](double q) { return Vec3(r.x + FOLD.out * L * l.side, r.y, r.z + (0.9 + shift - S * q) * L); };
    put(p, l.id, planted(uu));
    if (uu <= to) {
      p.leg(l.id, {.flat = 1, .tip = 80 * smoothstep(0.32, to, uu), .lay = max(heel(p, l.id) * (1 - smoothstep(0.3, 0.46, uu)), 1 - smoothstep(0.2, 0.4, uu)), .splay = lerp(FOLD.splay, 12, smoothstep(0.24, 0.44, uu)), .toe = FOLD.toe * (1 - smoothstep(0.24, 0.44, uu))});
    } else {
      const double v = (uu - to) / (1 + from - to), out = smoothstep(0, 0.24, v), fold = smoothstep(0.42, 0.8, v), e = smoothstep(0.78, 1, v);
      p.leg(l.id, {.flat = 1, .tip = 80 * (1 - out), .lay = 0, .splay = 12, .toe = 0});
      trail(p, l.id, out, 0.2, 0.28);
      tucked(p, l.id, fold, 0.2, 0);
      put(p, l.id, planted(uu - 1), e);
      g.flat = max(g.flat, e);
      g.lay = max(g.lay, e);
      g.toe = FOLD.toe * e;
    }
  }
  spread(p, 1 - 0.4 * hold(u, d, d + 0.08, 0.72, 0.86), "H");
  face(p, 8 * hold(u, 0.5, 0.7, 0.8, 1), 0.85);
  p.blink(0.55 * (1 - smoothstep(0, 0.16, u)) + 0.55 * smoothstep(0.94, 1, u));
}
/** A leap: when it is lowest before, when its feet leave, how long it is in the air; how much higher than at rest it is as they leave and as they come down, how steep, and when it is at rest again (none: soon after). */
struct Spring { double low = 0, off = 0, air = 0, tall = 2.3, steep = 48, land = 0.8; Opt<double> rest; };
/** How far through the air it is, and when it comes down. */
struct Sprung { double air, on; };
/** Up off the ground from where it sits and down again on the same place. */
Sprung spring(APose& p, double t, const A& a, const Spring& o) {
  const double on = o.off + o.air;
  const LeapAt q = leap(t, a, {.low = o.low, .off = o.off, .on = on, .sunk = on + 0.11, .rest = o.rest.value_or(on + 0.45), .crouch = 0.04, .sink = 0.05, .tall = o.tall, .land = o.land});
  const double up = o.steep, v = q.air, L = legOf(p.skel);
  squat(p, a);
  const double s = t < o.off ? smoothstep(o.low, o.off, t) : t < on ? 1 : 0;
  const List<Vec3> stood = mapped(p.skel.legs, [&](const LegDef& l) {
    const LegPose& g = p.legs[l.id];
    const Vec3& r = p.skel.where(l.toe);
    return Vec3(r.x + g.out * l.side * L, r.y, r.z + g.ahead * L);
  });
  p.y += q.y;
  p.up += keys(t, {{0, 0}, {o.low, -5}, {o.off, up}, {o.off + 0.45 * o.air, 0.25 * up}, {on - 0.03, -20 - 0.2 * up}, {on + 0.12, -4}, {on + 0.42, 0}});
  p.spine({.arch = 8 * hold(t, 0, o.low, o.low, o.off) + 10 * hold(t, on, on + 0.1, on + 0.12, on + 0.4)});
  lifted(p, a);
  for (int i = 0; i < int(stood.size()); i++) {
    const LegDef& l = p.skel.legs[i];
    const Vec3 &was = stood[i], &r = p.skel.where(l.toe);
    LegPose& g = p.legs[l.id];
    if (l.kind == "hind") {
      put(p, l.id, was);
      p.leg(l.id, {.tip = 50 * smoothstep(0.5, 1, s) * (t < on ? 1 : 0), .lay = max(1 - s, t < on ? heel(p, l.id) : 1), .splay = lerp(FOLD.splay, 12, s), .toe = FOLD.toe * (1 - s)});
      if (v <= 0 || v >= 1) continue;
      const double e = smoothstep(0.8, 1, v);
      trail(p, l.id, smoothstep(0, 0.12, v), 0.14, 0.28);
      tucked(p, l.id, smoothstep(0.42, 0.78, v), 0.25, 0);
      put(p, l.id, was, e);
      g.flat = max(g.flat, e);
      g.lay = max(g.lay, e);
      g.tip = 0;
    } else {
      const double lift = smoothstep(o.low + 0.35 * (o.off - o.low), o.off, t) * (t < on ? 1 : 0), f = smoothstep(0.45, 0.85, v), e = t < on ? smoothstep(0.86, 1, v) : 1, k = t < o.off ? lift : t < on ? 1 - e : 0;
      arm(p, l.id, {.out = 0.12, .up = 0.35 * (1 - f), .ahead = lerp(-0.5, 0.5, f), .curl = 40 * (1 - f), .splay = 24});
      put(p, l.id, was.clone().lerp(Vec3(r.x + g.out * l.side * L, r.y + g.up * L, r.z + g.ahead * L), k));
      g.flat = 1 - k;
      g.curl *= k;
    }
  }
  return {v, on};
}
struct HandWay { double curl = 0, splay = 60; };
/** A hand laid on its own face: over an eye, or drawn down over it, `k` of the way. */
void handTo(APose& p, std::string_view id, const V3& on, double k, const HandWay& o = {}) {
  put(p, id, point(p, "Head", on), k);
  const LegPose& g = p.legs[id];
  p.leg(id, {.flat = g.flat * (1 - k), .curl = o.curl * k, .splay = lerp(g.splay, o.splay, k)});
}
V3 eyeOf(const APose& p) { return p.skel.j("LeftEye"); }
/** On its back with its feet in the air, `k` of the way. */
void upturned(APose& p, double k) {
  p.roll += 176 * k;
  p.up += -13 * k;
  p.lie = smoothstep(0.5, 1, k);
  p.sink = 0.01;
  const double f = smoothstep(0.15, 0.85, k);
  const auto loose = [&](std::string_view id, double splay, const List<double>& joints) {
    const LegPose& g = p.legs[id];
    p.leg(id, {.lay = g.lay * (1 - f), .splay = lerp(g.splay, splay, f), .free = f, .joints = joints});
  };
  loose("FL", 26, {18, 26, 8, -24});
  loose("FR", 26, {30, 14, 10, -30});
  loose("HL", 34, {16, -34, 30, -18});
  loose("HR", 34, {2, -22, 22, -26});
}
/** Lying as a stone lies: everything drawn in under it, the chin on the ground. */
void flatOut(APose& p, const A& a, double k, double low = 1) {
  squat(p, a, 1, {.up = lerp(13, -9 * low, k), .over = 0.02});
  p.leg("F", {.out = lerp(0.04, 0.3, k), .up = 0.17 * k, .ahead = lerp(-0.16, -0.12, k), .lay = 0.6 * k, .splay = lerp(24, 56, k), .toe = lerp(-10, -70, k)});
  face(p, lerp(6, 1, k));
}
/** The eyes go down with every mouthful: how far shut they are, for swallows at these seconds. */
double gulp(double t, const List<double>& at) {
  double m = 0;
  for (double b : at) m = max(m, hold(t, b, b + 0.12, b + 0.2, b + 0.36));
  return m;
}
/** Round on the spot, to its left (1) or its right. */
void roundabout(APose& p, double u, const A& a, double way) {
  crawl(p, a, 0.2);
  stride(p, a.gaits["walk"], u, {.much = 0.5, .turn = way});
  heels(p, u, a.gaits["walk"]);
  p.spine({.left = 12 * way});
  p.neck({.left = 5 * way}).head({.left = 9 * way});
}
/** Lower than it sits, with its hands under its breast: it means to stay. */
void hunker(APose& p, const A& a, double k) {
  squat(p, a, 1, {.up = lerp(13, 1, k), .over = lerp(0.03, 0.02, k)});
  p.leg("F", {.out = lerp(0.04, 0.14, k), .ahead = lerp(-0.16, -0.3, k), .splay = lerp(24, 60, k), .toe = lerp(-10, -48, k)});
  face(p, lerp(6, 3, k));
}
/** Leaning down over its hands with its mouth at the ground, `k` of the way. */
void feed(APose& p, const A& a, double k) {
  squat(p, a, 1, {.up = 13 - 6 * k, .over = 0.03 + 0.55 * k});
  tilt(p, -24 * k);
  p.leg("H", {.lay = 1 - 0.3 * k});
  p.leg("F", {.out = lerp(0.04, 0.26, k), .ahead = lerp(-0.16, 0.12, k), .splay = lerp(24, 52, k)});
  p.head({.up = lerp(6, -2, k) - lerp(10, 0, k)});
}
/** As big as it can make itself: all four legs straight, the back up, the head down. */
void huge(APose& p, const A& a, double k) {
  squat(p, a, 1, {.up = lerp(13, -3, k), .over = lerp(0.03, 0.95, k)});
  p.leg("H", {.out = lerp(FOLD.out, 0.4, k), .ahead = lerp(FOLD.ahead, 0.05, k), .lay = 1 - 0.8 * k, .splay = lerp(FOLD.splay, 12, k)});
  p.leg("F", {.out = lerp(0.04, 0.2, k), .ahead = -0.12, .splay = 20});
  p.spine({.arch = 12 * k});
  face(p, lerp(6, -6, k));
}
/** Up something round and steep before its belly, a hand and a foot at a time. */
void climbing(APose& p, double u) {
  const Skel& s = p.skel;
  const double L = legOf(s), z = 0.2;
  p.up += 74;
  p.y += 1.9 + 0.12 * wave(u * 2 + 0.1);
  p.x += 0.12 * wave(u + 0.1);
  p.spine({.left = 9 * wave(u)});
  p.neck({.up = -4}).head({.up = -22, .left = 6 * wave(u + 0.1)});
  for (const LegDef& l : s.legs) {
    const bool fore = l.kind == "fore";
    const Step q = step(u, l.id == "FL" ? 0 : l.id == "HR" ? 0.1 : l.id == "FR" ? 0.5 : 0.6, 0.66);
    const double v = max(0.0, q.air), n = span(s, l.id);
    // (the stem stands before it, a hand's breadth thick)
    put(p, l.id, Vec3(l.side * (fore ? 0.06 : 0.1), 0.305 + 1.9 * L + (fore ? 0.21 + 0.42 * n : -0.3) + q.way * 0.1, z + (fore ? 0.02 : 0.0) - 0.09 * sin(PI * v)));
    p.leg(l.id, {.flat = 0, .curl = fore ? -40 : -30, .lay = 0, .splay = fore ? 50 : 10, .toe = 0});
  }
  prop(p, "Stem", Vec3(0, 0.72, z), 1, Quat().setFromAxisAngle(Vec3(1, 0, 0), -PI / 2));
  p.blink(pulse(u, 0.3, 0.08));
}
/** Under every clip: the floor of the mouth goes up and down (that is how it breathes), and a shut eye sinks into the head. */
AnimalClip alive(const AnimalClip& c) {
  const double n = max(1.0, round((c.length.isGait() ? 1 : c.length.seconds) * 2.6));
  return c.with({.fn = [was = c.fn, loop = c.loop, n](APose& p, double t, double u, const A& a) {
    was(p, t, u, a);
    able(p, a);
    if (!p.scales.has("Throat")) p.scales.set("Throat", {1, 1.14 + 0.2 * (loop ? wave(u * n) : wave(t * 2.6)), 1});
    if (p.shut > 0) for (const Str s : SIDES) p.scales.set(s + "Dome", {1, 1 - 0.34 * p.shut, 1});
  }});
}
/** A call of a breed's own. */
AnimalClip voice(const Str& label, double length, double call, const Fn<void(APose& p, double t, const A& a)>& fn) {
  return alive(clip(label, "voice", length, false, [fn](APose& p, double t, double, const A& a) { fn(p, t, a); }, {.marks = {{"call", call}}}));
}
AnimalClip kissMe() {
  return alive(clip("Wait for a kiss", "tricks", 4, true, [](APose& p, double t, double u, const A& a) {
    squat(p, a, 1, {.up = 22});
    face(p, 13);
    const double k = hold(t, 0.4, 0.9, 2.6, 3), peep = hold(t, 2.9, 3.05, 3.5, 3.7);
    p.z += 0.16 * k;
    p.head({.up = 5 * k, .left = 8 * peep, .tilt = 9 * k - 4 * peep});
    // lips pushed out, as far as a frog has any
    p.scales.set("Throat", {1, 1 + 0.5 * k, 1});
    p.breathe(u * 2, 0.7);
    const Vec3 c = point(p, "Chest", {0, p.skel.j("Chest")[1] - 0.05, p.skel.j("Head")[2] + 0.09});
    for (const auto& [id, s] : {Foot{"FL", 1}, Foot{"FR", -1}}) {
      put(p, id, Vec3(0.05 * s, c.y, c.z + 0.02), k);
      p.leg(id, {.flat = 1 - k, .curl = -40 * k, .splay = lerp(24, 60, k)});
    }
    p.blink(max(k * (1 - peep), blinks(t, 0.2)));
  }));
}

OwnClips clips() {
  OwnClips all;
  all.take({
    {"Idle", clip("Sit about", "stand", 6, true, [](APose& p, double t, double u, const A& a) {
      sat(p, a);
      p.breathe(u * 3, 0.6);
      blown(p, 0.16 * wave(u * 3));
      p.head({.up = 2 * wave(u), .left = 7 * hold(t, 2.2, 2.5, 3.8, 4.2) - 5 * hold(t, 4.6, 4.8, 5.4, 5.8), .tilt = 3 * hold(t, 2.3, 2.6, 3.7, 4.1)});
      // a hand is set down again a little further on
      p.shift("FR", {.up = 0.16 * hold(t, 4.5, 4.62, 4.66, 4.8), .ahead = 0.1 * hold(t, 4.5, 4.75, 5.6, 5.9)});
      p.blink(blinks(t, 1.2, 1.5, 3.9, 5.3));
    })},
    {"LookAround", clip("Look about", "stand", 7, true, [](APose& p, double t, double u, const A& a) {
      sat(p, a);
      const double l = keys(t, {{0, 0}, {0.7, 0}, {1.1, 26}, {2.7, 24}, {3.4, -18}, {4.9, -27}, {5.6, 0}, {7, 0}});
      tilt(p, 4 * hold(t, 0.9, 1.2, 5, 5.7));
      p.spine({.left = l * 0.6}).neck({.left = l * 0.4}).head({.up = 5 * hold(t, 4, 4.3, 4.8, 5.3), .left = l * 0.5, .tilt = l * 0.12});
      p.look(l * 0.5 * hold(t, 0.55, 0.65, 1.0, 1.3) + 14 * hold(t, 3, 3.1, 3.3, 3.6) * -1);
      p.breathe(u * 3, 0.6);
      p.blink(blinks(t, 1.05, 3.2, 5.4));
    })},
    {"Alert", clip("Sit up", "stand", 4, true, [](APose& p, double t, double u, const A& a) {
      squat(p, a, 1, {.up = 25});
      p.leg("F", {.out = -0.06, .ahead = -0.3, .splay = 12});
      face(p, 10);
      p.head({.left = 6 * wave(u) + 5 * hold(t, 1.6, 1.68, 2.3, 2.42), .tilt = 4 * hold(t, 1.6, 1.7, 2.3, 2.45)});
      p.breathe(u * 4, 0.5);
      p.blink(blinks(t, 2.9));
    })},
    {"Walk", clip("Crawl", "move", "walk", true, [](APose& p, double, double u, const A& a) {
      crawl(p, a);
      stride(p, a.gaits["walk"], u);
      heels(p, u, a.gaits["walk"]);
      p.head({.left = -5 * wave(u + 0.25)});
      p.blink(pulse(u, 0.62, 0.11));
    })},
    {"Run", clip("Leap along", "move", "gallop", true, [](APose& p, double, double u, const A& a) { hops(p, u, a); })},
    {"WalkBack", clip("Crawl backward", "move", "walk", true, [](APose& p, double, double u, const A& a) {
      crawl(p, a, 0.24);
      stride(p, a.gaits["walk"].with({.bob = {.much = 0.02, .times = 2, .at = 0}}), 1 - u, {.much = 0.55});
      p.head({.up = 5, .left = 3 * wave(u)});
    }, {.speed = -0.55})},
    {"TurnLeft", clip("Turn on the spot, left", "move", "walk", true, [](APose& p, double, double u, const A& a) { roundabout(p, u, a, 1); })},
    {"TurnRight", clip("Turn on the spot, right", "move", "walk", true, [](APose& p, double, double u, const A& a) { roundabout(p, u, a, -1); })},
    {"Sneak", clip("Creep up", "move", "stalk", true, [](APose& p, double, double u, const A& a) {
      crawl(p, a, 0.07);
      tilt(p, -5);
      stride(p, a.gaits["stalk"], u);
      heels(p, u, a.gaits["stalk"]);
      face(p, 5);
      p.look(0, -4);
    })},
    {"Jump", clip("Jump", "move", 1.3, false, [](APose& p, double t, double, const A& a) {
      const Sprung q = spring(p, t, a, {.low = 0.24, .off = 0.38, .air = 0.36});
      face(p, 6 + 8 * hold(q.air, 0.3, 0.6, 0.8, 1), 0.8);
      spread(p, 1 + 0.25 * hold(t, 0.1, 0.3, 0.3, 0.4) - 0.4 * hold(q.air, 0, 0.15, 0.5, 0.8), "H");
      p.blink(0.7 * hold(t, q.on - 0.04, q.on + 0.04, q.on + 0.12, q.on + 0.3));
    }, {.marks = {{"leap", 0.38}, {"land", 0.74}}})},
    {"Swim", clip("Swim", "water", 1.25, true, [](APose& p, double, double u, const A& a) { swimKick(p, u); p.draft = waterline(p.skel, a.L) + 0.55; }, {.speed = 7})},

    {"SitDown", clip("Hunker down", "rest", 1, false, [](APose& p, double t, double, const A& a) { hunker(p, a, keys(t, {{0, 0}, {0.7, 1.05}, {1, 1}})); }, {.into = "Sit"})},
    {"Sit", clip("Hunker", "rest", 5, true, [](APose& p, double t, double u, const A& a) {
      hunker(p, a, 1);
      p.breathe(u * 2, 0.8);
      blown(p, 0.2 * wave(u * 2));
      p.head({.left = 3 * wave(u)});
      p.blink(max(0.28, blinks(t, 0.8, 2.6, 4.1)));
    })},
    {"StandUp", clip("Up on its hands again", "rest", 0.8, false, [](APose& p, double t, double, const A& a) { hunker(p, a, keys(t, {{0, 1}, {0.6, -0.08}, {0.8, 0}})); }, {.into = "Idle"})},
    {"LieDown", clip("Lie down", "rest", 1.6, false, [](APose& p, double t, double, const A& a) {
      flatOut(p, a, keys(t, {{0, 0}, {1.2, 1.04}, {1.6, 1}}));
      p.shift("FL", {.up = 0.1 * hold(t, 0.3, 0.45, 0.5, 0.65)}).shift("FR", {.up = 0.1 * hold(t, 0.6, 0.75, 0.8, 0.95)});
      p.blink(0.35 * ramp(t, 0.8, 1.5));
    }, {.into = "Lie"})},
    {"Lie", clip("Lie", "rest", 6, true, [](APose& p, double t, double u, const A& a) {
      flatOut(p, a, 1);
      blown(p, 0.3 * wave(u * 2));
      p.head({.up = 1.5 * wave(u * 2 - 0.1), .left = 5 * wave(u)});
      p.blink(max(0.35, blinks(t, 0.7, 2.9, 4.8)));
    })},
    {"FallAsleep", clip("Fall asleep", "rest", 2.6, false, [](APose& p, double t, double, const A& a) {
      const double k = keys(t, {{0, 0}, {0.7, 0.35}, {1.1, 0.15}, {2.2, 1}});
      flatOut(p, a, 1);
      p.head({.up = -3 * k, .tilt = 5 * k});
      p.blink(keys(t, {{0, 0.35}, {0.6, 0.8}, {1, 0.4}, {1.8, 1}}));
    }, {.into = "Sleep"})},
    {"Sleep", clip("Sleep", "rest", 5, true, [](APose& p, double, double u, const A& a) {
      flatOut(p, a, 1);
      p.head({.up = -3 + 1.5 * wave(u * 2 - 0.12), .tilt = 5});
      blown(p, 0.5 * wave(u * 2));
      p.blink(1);
    })},
    {"GetUp", clip("Get up", "rest", 1.3, false, [](APose& p, double t, double, const A& a) {
      flatOut(p, a, keys(t, {{0, 1}, {0.95, -0.08}, {1.3, 0}}));
      p.shift("FL", {.up = 0.1 * hold(t, 0.2, 0.35, 0.4, 0.55)}).shift("FR", {.up = 0.1 * hold(t, 0.4, 0.55, 0.6, 0.75)});
      p.blink(0.35 * (1 - ramp(t, 0, 0.5)));
    }, {.into = "Idle"})},

    {"EatStart", clip("Down to the food", "eat", 0.8, false, [](APose& p, double t, double, const A& a) { feed(p, a, keys(t, {{0, 0}, {0.6, 1.04}, {0.8, 1}})); }, {.into = "Eat"})},
    {"Eat", clip("Eat off the ground", "eat", 4, true, [](APose& p, double t, double, const A& a) {
      // snap, up, and down with it: a frog swallows with its eyes, and helps with a hand
      const double up = hold(t, 0.45, 0.75, 3.1, 3.6), s = hold(t, 0.2, 0.32, 0.34, 0.44), g = gulp(t, {1.35, 2.05, 2.7});
      feed(p, a, 1 - 0.75 * up + 0.12 * s);
      p.jaw(24 * hold(t, 0.12, 0.28, 0.3, 0.4) + 7 * hold(t, 0.7, 0.85, 1.7, 1.9) * (0.6 + 0.4 * wave(t * 3)));
      p.head({.up = 7 * up - 5 * g, .left = 3 * wave(t / 4)});
      const V3 e = eyeOf(p);
      for (const auto& [id, b] : {Foot{"FL", 0.95}, Foot{"FR", 1.65}}) {
        const double k = hold(t, b, b + 0.22, b + 0.4, b + 0.62), x = lerp(0.17, 0.075, hold(t, b + 0.12, b + 0.4, b + 0.5, b + 0.7));
        handTo(p, id, {(id == "FL" ? 1 : -1) * x, e[1] - 0.1, e[2] + 0.13}, k, {.curl = 60, .splay = 70});
      }
      p.blink(max(g, 0.7 * s));
    })},
    {"EatEnd", clip("Head up again", "eat", 0.8, false, [](APose& p, double t, double, const A& a) {
      feed(p, a, keys(t, {{0, 1}, {0.6, -0.05}, {0.8, 0}}));
      p.blink(gulp(t, {0.4}));
    }, {.into = "Idle"})},
    {"Drink", clip("Drink through its belly", "eat", 3, true, [](APose& p, double t, double u, const A& a) {
      // no frog drinks with its mouth: it sits down in the wet, and the skin of its seat does it
      squat(p, a, 1, {.up = 5, .over = 0});
      p.leg("H", {.out = 0.6, .ahead = 0.05, .splay = -6});
      p.leg("F", {.out = 0.12, .ahead = -0.06, .splay = 40});
      p.x += 0.05 * wave(u * 2);
      p.hips(0, 7 * wave(u * 2));
      face(p, 8);
      blown(p, 0.4 * wave(u * 2 - 0.2));
      p.head({.tilt = 3 * wave(u * 2)});
      p.blink(max(0.5 + 0.12 * wave(u), blinks(t, 1.4)));
    })},
    {"Sniff", clip("Smell it over", "eat", 3, true, [](APose& p, double t, double u, const A& a) {
      feed(p, a, 0.74 + 0.05 * wave(t));
      p.spine({.left = 7 * wave(u)}).head({.up = 5, .left = 9 * wave(u + 0.05)});
      p.scales.set("Throat", {1, 1.3 + 0.45 * wave(t * 5), 1});
      p.blink(blinks(t, 1.8));
    })},
    {"Call", clip("Croak", "voice", 2.4, false, [](APose& p, double t, double, const A& a) { croak(p, t, a, {0.4, 0.95, 1.5}, 0.42); }, {.marks = {{"call", 0.4}}})},
    {"Yawn", clip("Yawn", "voice", 2.4, false, [](APose& p, double t, double, const A& a) {
      sat(p, a);
      const double k = hold(t, 0.3, 1, 1.5, 2);
      tilt(p, 5 * k);
      p.head({.up = 16 * k, .tilt = 5 * k});
      p.jaw(44 * hold(t, 0.4, 1.05, 1.45, 1.8));
      p.turn("Tongue", 26 * k);
      blown(p, 0.8 * k);
      p.blink(hold(t, 0.55, 0.95, 1.5, 2.1));
    })},

    {"Happy", clip("Hop for joy", "feel", 1.2, true, [](APose& p, double, double u, const A& a) {
      constexpr double on = 0.46;
      const double v = mod(u * 2, 1), w = clamp((v - on) / (1 - on), 0, 1), h = rise(a, 0.6 * (1 - on)), side = u < 0.5 ? 1 : -1, V = (4 * h) / (1 - on);
      const double dip = v < on ? path(v, {{0, 0, -V}, {0.13, -0.42, 0}, {0.24, -0.42, 0}, {on, 0, V}}) : 4 * h * w * (1 - w);
      squat(p, a, 1, {.over = 0.46});
      p.y += dip;
      p.up += 9 * wave(v - 0.3);
      p.leg("H", {.up = max(0.0, dip) * 0.96, .ahead = -0.05, .tip = 26 * hold(v, 0.32, on, 0.6, 0.9), .lay = 1 - hold(v, 0.3, on, 0.9, 1), .splay = 8});
      for (const Str id : FEET) if (dip < 0.02) p.leg(id, {.lay = max(p.legs[id].lay, heel(p, id))});
      p.leg("F", {.up = max(0.0, dip) * 0.96, .ahead = -0.1});
      // one hand up at the top, and then the other
      const double k = hold(v, 0.34, 0.6, 0.82, 0.99);
      const Str id = side > 0 ? "FL" : "FR";
      const V3 e = eyeOf(p);
      handTo(p, id, {side * 0.3, e[1] + 0.06, e[2] - 0.02}, k, {.curl = -30, .splay = 40});
      p.roll += -7 * side * k;
      face(p, 10);
      p.head({.tilt = 11 * wave(u - 0.04)});
      p.jaw(9 + 9 * k);
      p.blink(0.35);
    })},
    {"Scared", clip("Hide its eyes", "feel", 2.4, true, [](APose& p, double t, double u, const A& a) {
      flatOut(p, a, 0.55, 0.5);
      p.x += 0.012 * wave(t * 12.5);
      const double peep = hold(t, 1.2, 1.35, 1.8, 1.95);
      const V3 e = eyeOf(p);
      p.head({.up = -5 + 3 * peep, .left = 6 * peep});
      for (int s : {1, -1}) handTo(p, s > 0 ? "FL" : "FR", {s * (e[0] + 0.045), e[1] - (s > 0 ? 0.075 * peep : 0) - 0.012, e[2] + 0.04}, 1, {.curl = 62, .splay = 92});
      spread(p, 0.8, "F");
      p.breathe(u * 4, 0.8);
      p.blink(1 - 0.85 * peep);
    })},
    {"ShakeOff", clip("Shake itself", "feel", 1.5, false, [](APose& p, double t, double, const A& a) {
      sat(p, a);
      const double h = hold(t, 0, 0.2, 1.1, 1.4);
      const auto f = [&](double d) { return hold(t, 0.12 + d, 0.28 + d, 0.75 + d, 1 + d) * wave(t * 6 - d * 2.2); };
      p.y += 0.1 * h;
      p.leg("*", {.up = 0});
      p.head({.tilt = 15 * f(0)}).neck({.tilt = 10 * f(0.04)});
      p.turn("Chest", 0, 0, 7 * f(0.1)).turn("Loin", 0, 0, 7 * f(0.18)).hips(0, 5 * f(0.24), 8 * f(0.24));
      p.blink(hold(t, 0.1, 0.2, 0.9, 1.05));
      p.tail({.wave = 18 * h, .at = t * 5});
    })},
    {"Stretch", clip("Stretch its legs", "feel", 3, false, [](APose& p, double t, double, const A& a) {
      sat(p, a);
      const double l = hold(t, 0.15, 0.8, 1.05, 1.45), r = hold(t, 1.45, 2.1, 2.35, 2.8);
      p.z += 0.16 * max(l, r);
      tilt(p, -5 * max(l, r));
      p.spine({.arch = -7 * max(l, r), .left = 9 * (r - l)});
      for (const auto& [id, k] : {Foot{"HL", l}, Foot{"HR", r}}) {
        const bool left = id == "HL";
        const Vec3 hip = bone(p, left ? "LeftThigh" : "RightThigh").p;
        put(p, id, Vec3(hip.x * 1.7, p.skel.where(left ? "LeftToe" : "RightToe").y + 0.03, hip.z - span(p.skel, id) * 0.93), k);
        p.leg(id, {.up = p.legs[id].up + 0.5 * sin(PI * k) * 0.3, .flat = 1 - k, .tip = 40 * hold(k, 0, 0.3, 0.5, 0.9), .curl = 14 * k, .lay = 1 - k, .splay = lerp(FOLD.splay, 0, k), .toe = FOLD.toe * (1 - k)});
      }
      spread(p, 1 + 0.25 * max(l, r), "H");
      p.head({.up = 7 * max(l, r)});
      p.jaw(6 * hold(t, 0.6, 0.8, 1, 1.3));
      p.blink(max(0.8 * hold(t, 0.5, 0.8, 1, 1.3), 0.8 * hold(t, 1.8, 2.1, 2.3, 2.6)));
    })},

    {"Threaten", clip("Stand tall and full of air", "fight", 2.4, true, [](APose& p, double t, double u, const A& a) {
      huge(p, a, 1);
      p.x += 0.1 * wave(u);
      p.roll += -4 * wave(u);
      p.head({.up = 1.2 * wave(t * 10), .left = 5 * wave(u + 0.1)});
      blown(p, 1.25 + 0.1 * wave(u * 2));
      p.scales.set("Throat", {1.1, 1.8 + 0.12 * wave(t * 10), 1.1});
    })},
    {"PuffUp", clip("Blow itself up", "fight", 2, false, [](APose& p, double t, double, const A& a) {
      // gulp by gulp, and higher on its legs with every one
      const double k = keys(t, {{0, 0}, {0.3, 0.05}, {0.55, 0.36}, {0.8, 0.34}, {1.05, 0.7}, {1.3, 0.68}, {1.6, 1.06}, {2, 1}}), g = max(hold(t, 0.1, 0.3, 0.32, 0.5), hold(t, 0.62, 0.8, 0.82, 1), hold(t, 1.12, 1.3, 1.32, 1.5));
      huge(p, a, k);
      blown(p, 1.25 * k);
      p.scales.set("Throat", {1 + 0.1 * k + 0.35 * g, 1 + 0.8 * k + 1.5 * g, 1 + 0.1 * k + 0.2 * g});
      p.jaw(8 * g);
      p.blink(0.6 * g);
    }, {.into = "Threaten"})},
    {"Attack", clip("Lunge and snap", "fight", 1.1, false, [](APose& p, double t, double, const A& a) {
      const double w = hold(t, 0, 0.26, 0.29, 0.4), s = hold(t, 0.3, 0.42, 0.5, 0.95);
      sat(p, a);
      tilt(p, -5 * w - 9 * s);
      p.z += -0.16 * w + 1.15 * s;
      p.y += -0.03 * w + 0.45 * s;
      p.leg("H", {.tip = 30 * s, .lay = 1 - s, .splay = lerp(FOLD.splay, 10, s)});
      p.shift("F", {.up = 0.3 * hold(t, 0.28, 0.35, 0.36, 0.44), .ahead = 1.05 * s});
      p.head({.up = 9 * w + 15 * s});
      p.jaw(48 * hold(t, 0.22, 0.38, 0.43, 0.48) + 5 * hold(t, 0.5, 0.56, 0.66, 0.8));
      p.blink(max(0.9 * hold(t, 0.4, 0.46, 0.5, 0.6), gulp(t, {0.72})));
    }, {.marks = {{"bite", 0.45}}})},
    {"Hurt", clip("Hit", "fight", 0.75, false, [](APose& p, double t, double, const A& a) {
      const double k = keys(t, {{0, 0}, {0.09, 1}, {0.24, 0.7}, {0.6, -0.06}, {0.75, 0}});
      sat(p, a);
      p.x -= 0.24 * k;
      p.z -= 0.16 * k;
      p.roll += 8 * k;
      p.y += 0.05 * max(0.0, k);
      p.spine({.arch = 9 * k, .left = 13 * k});
      p.head({.up = 6 * k, .left = 6 * k, .tilt = 11 * k});
      p.jaw(20 * hold(t, 0, 0.08, 0.2, 0.4));
      p.shift("FL", {.out = 0.2 * k, .up = 0.3 * max(0.0, k)});
      blown(p, -0.7 * k);
      p.blink(hold(t, 0, 0.06, 0.25, 0.4));
    })},
    {"Die", clip("Keel over", "fight", 1.9, false, [](APose& p, double t, double, const A& a) {
      const double b = hold(t, 0, 0.3, 0.45, 0.8), k = keys(t, {{0.4, 0}, {1.05, 1.03}, {1.25, 0.985}, {1.4, 1}});
      sat(p, a);
      tilt(p, 8 * b);
      p.y += 0.7 * hold(t, 0.35, 0.65, 0.7, 1);
      upturned(p, max(0.0, k));
      p.head({.up = 12 * b + 4 * ring(t - 1.05, 2, 0.5) * (t > 1.05 ? 1 : 0), .tilt = 8 * ramp(t, 0.9, 1.4)});
      p.jaw(13 * ramp(t, 0.2, 0.5));
      p.turn("Tongue", 40 * ramp(t, 1, 1.5));
      blown(p, -0.5 * ramp(t, 0.9, 1.5));
      p.blink(ramp(t, 1.1, 1.5));
    }, {.into = "Dead", .marks = {{"fall", 1.05}}})},
    {"Dead", clip("Lie dead", "fight", 1, true, [](APose& p, double, double, const A& a) {
      sat(p, a);
      upturned(p, 1);
      p.head({.tilt = 8});
      p.jaw(13);
      p.turn("Tongue", 40);
      blown(p, -0.5);
      p.blink(1);
    })},

    {"TongueShot", clip("Shoot its tongue", "tricks", 1.7, false, [](APose& p, double t, double, const A& a) {
      sat(p, a);
      const double aimed = hold(t, 0.15, 0.4, 1.0, 1.4);
      const Vec3 at = v3(eyeOf(p)).setX(0).add(Vec3(0.05, 0.12, 0.78));
      const double k = keys(t, {{0.62, 0}, {0.74, 1}, {0.78, 1}, {0.98, 0}});
      tilt(p, 3 * aimed);
      p.z += -0.1 * hold(t, 0.4, 0.56, 0.58, 0.66) + 0.14 * hold(t, 0.62, 0.7, 0.8, 1.1);
      p.head({.up = 6 * aimed + 5 * hold(t, 0.6, 0.68, 0.85, 1), .left = 3 * aimed});
      p.jaw(36 * hold(t, 0.52, 0.64, 0.86, 1.02));
      const Vec3 end = lick(p, at, max(0.0, k));
      prop(p, "Fly", t < 0.75 ? buzz(t, at, 0.08 * (1 - smoothstep(0.55, 0.72, t))) : end, 1.4 * (t < 0.94 ? smoothstep(0, 0.12, t) : 1 - smoothstep(0.94, 1.0, t)));
      p.blink(max(0.5 * hold(t, 0.66, 0.72, 0.8, 0.95), gulp(t, {1.12})));
    }, {.marks = {{"shoot", 0.62}, {"hit", 0.74}}})},
    {"CatchFly", clip("Leap for a fly", "tricks", 2.2, false, [](APose& p, double t, double, const A& a) {
      constexpr double off = 0.72, air = 0.4;
      const Sprung q = spring(p, t, a, {.low = 0.5, .off = off, .air = air, .tall = 2.5, .steep = 54, .land = 0.9, .rest = 1.7});
      const double high = rise(a, air) * legOf(p.skel);
      const Vec3 at = v3(eyeOf(p)).setX(0).add(Vec3(0.03, high + 0.52, 0.34));
      const double k = keys(t, {{off + 0.06, 0}, {off + 0.15, 1}, {off + 0.18, 1}, {off + 0.3, 0}});
      // (it has been watching the thing for a while)
      p.head({.up = 14 * hold(t, 0.1, 0.4, off + 0.18, off + 0.32) + 5 * hold(q.air, 0.4, 0.7, 0.9, 1)});
      p.jaw(38 * hold(t, off, off + 0.09, off + 0.22, off + 0.34));
      const Vec3 end = lick(p, at, max(0.0, k));
      prop(p, "Fly", t < off + 0.16 ? buzz(t, at, 0.12 * (1 - smoothstep(off, off + 0.12, t))) : end, 1.4 * (t < off + 0.27 ? smoothstep(0, 0.12, t) : 1 - smoothstep(off + 0.27, off + 0.32, t)));
      p.blink(max(gulp(t, {1.45, 1.8}), 0.8 * hold(t, q.on - 0.03, q.on + 0.03, q.on + 0.08, q.on + 0.2)));
    }, {.marks = {{"leap", 0.72}, {"hit", 0.87}, {"land", 1.12}}})},
    {"Float", clip("Float, only its eyes out", "water", 6, true, [](APose& p, double t, double u, const A& a) {
      // the water is at y = 0
      p.through = true;
      p.up += 16;
      face(p, 2, 1.25);
      const Vec3 e = point(p, "Head", eyeOf(p));
      p.y += (0.012 * wave(u * 2) - (e.y - 0.028)) / legOf(p.skel);
      for (const Str id : FEET) {
        tucked(p, id, 1, -0.5, -0.7);
        trail(p, id, 0.5 + 0.12 * wave(u + (id == "HL" ? 0 : 0.5)), 0.75, 0.62);
      }
      for (const Str id : HANDS) arm(p, id, {.out = 0.62 + 0.06 * wave(u * 2), .up = 0.1 + 0.05 * wave(u * 2 + 0.2), .ahead = -0.4, .curl = 20, .splay = 50});
      p.z += 0.03 * wave(u);
      p.head({.left = 6 * wave(u), .tilt = 1.5 * wave(u * 2)});
      p.look(16 * hold(t, 1, 1.1, 2.2, 2.3) - 14 * hold(t, 3.4, 3.5, 4.4, 4.5));
      blown(p, 0.5 + 0.2 * wave(u * 2));
      p.blink(blinks(t, 0.8, 3.3, 5));
    })},
    {"Dive", clip("Dive", "water", 1.5, false, [](APose& p, double t, double, const A& a) {
      p.through = true;
      constexpr double off = 0.34;
      const LeapAt q = leap(t, a, {.low = 0.2, .off = off, .on = off + 0.3, .sunk = 9, .rest = 10, .crouch = 0.03, .sink = 0, .tall = 2, .land = 0});
      const double v = clamp((t - off) / 0.3, 0, 1), wet = max(0.0, t - off - 0.3), h = rise(a, 0.3);
      squat(p, a);
      // up, over, and in after its hands: the water takes its speed
      p.y += wet > 0 ? -((4 * h + 2) / 0.3) * 0.2 * (1 - exp(-wet / 0.2)) : q.y;
      p.z += 1.2 * smoothstep(0.2, off, t) + 4.4 * clamp((t - off) / 0.3, 0, 1) + (4.4 / 0.3) * 0.2 * (1 - exp(-wet / 0.2));
      p.up += keys(t, {{0, 0}, {0.2, -5}, {off, 44}, {off + 0.14, 4}, {off + 0.3, -46}, {off + 0.6, -36}, {1.5, -14}});
      const double s = smoothstep(0.2, off, t), L = legOf(p.skel);
      for (const Str id : FEET) {
        const LegDef& l = legDef(p.skel, id);
        const Vec3& r = p.skel.where(l.toe);
        put(p, id, Vec3(r.x + FOLD.out * L * l.side, r.y, r.z + FOLD.ahead * L));
        p.leg(id, {.tip = 40 * s, .lay = 1 - s, .splay = lerp(FOLD.splay, 12, s)});
        trail(p, id, smoothstep(off - 0.01, off + 0.06, t), 0.08, 0.22);
      }
      for (const Str id : HANDS) {
        LegPose& g = p.legs[id];
        const LegPose was = g;
        const double k = smoothstep(0.24, off + 0.06, t);
        arm(p, id, {.out = -0.32, .up = lerp(0.2, 0.62, v), .ahead = lerp(-0.2, 1.15, smoothstep(0.1, 0.6, v)), .curl = 10, .splay = 10});
        for (double LegPose::*const c : {&LegPose::ahead, &LegPose::up, &LegPose::out, &LegPose::flat, &LegPose::splay, &LegPose::toe}) g.*c = lerp(was.*c, g.*c, k);
      }
      spread(p, 1 - 0.45 * smoothstep(off, off + 0.1, t), "H");
      face(p, 4, 0.6 * (1 - v));
      p.blink(hold(t, off + 0.24, off + 0.3, off + 0.45, off + 0.7));
    }, {.marks = {{"leap", 0.34}, {"splash", 0.64}}})},
    {"Climb", clip("Climb up a stem", "tricks", 1.7, true, [](APose& p, double, double u) { climbing(p, u); })},
    {"WaveFoot", clip("Wave a foot", "tricks", 3, false, [](APose& p, double t, double, const A& a) {
      // some that live by loud water cannot make themselves heard, and wave
      sat(p, a);
      const double k = hold(t, 0.2, 0.75, 2.1, 2.7);
      p.roll += -9 * k;
      p.x -= 0.22 * k;
      tilt(p, 6 * k);
      const double w = sin((t - 0.75) * 7.5) * hold(t, 0.6, 0.85, 2, 2.2);
      const double n = span(p.skel, "HL");
      put(p, "HL", bone(p, "LeftThigh").p.add(Vec3(0.62 * n, 0.52 * n + 0.05 * w, 0.18 * n + 0.2 * w * n)), k);
      p.leg("HL", {.flat = 1 - k, .curl = k * (-34 + 26 * w), .lay = 1 - k, .splay = lerp(FOLD.splay, 0, k), .toe = FOLD.toe * (1 - k)});
      p.scales.set("LeftToe", {1 + 0.4 * k, 1, 1});
      p.head({.up = 4 * k, .left = 13 * k, .tilt = -5 * k});
      p.jaw(8 * k);
      p.blink(blinks(t, 0.5, 2.4));
    }, {.marks = {{"wave", 0.8}}})},
    {"HideUnderLeaf", clip("Sit out the rain under a leaf", "tricks", 6, true, [](APose& p, double t, double u, const A& a) {
      squat(p, a, 1, {.up = 27});
      face(p, 5);
      p.breathe(u * 3, 0.5);
      p.head({.up = 5 * hold(t, 2.4, 2.7, 3.6, 4), .left = 9 * hold(t, 2.4, 2.8, 3.5, 4) - 7 * hold(t, 4.4, 4.7, 5.2, 5.6), .tilt = 5 * hold(t, 2.5, 2.9, 3.5, 4)});
      // both hands on the stalk before its breast; drops make the leaf nod
      const Vec3 c = point(p, "Chest", {0, p.skel.j("Chest")[1] + 0.02, p.skel.j("Head")[2] + 0.17});
      double nod = 0;
      for (double b : {0.7, 1.9, 3.1, 3.5, 4.9}) nod += t > b ? exp(-(t - b) * 5) * sin((t - b) * 16) : 0;
      put(p, "FL", Vec3(0.034, c.y - 0.045, c.z - 0.02));
      put(p, "FR", Vec3(-0.034, c.y + 0.03, c.z - 0.02));
      for (const Str id : HANDS) p.leg(id, {.flat = 0, .curl = -30, .splay = 44, .toe = 0});
      prop(p, "Leaf", Vec3(0.0, c.y + 0.44, c.z - 0.02), 1, Quat().setFromAxisAngle(Vec3(1, 0, 0), (-9 + 3 * nod) * D).multiply(Quat().setFromAxisAngle(Vec3(0, 0, 1), (3 * wave(u) + 2 * nod) * D)));
      p.blink(blinks(t, 0.75, 1.95, 3.15, 4.95));
    })},
    {"Wipe", clip("Wipe its eyes", "tricks", 2.6, false, [](APose& p, double t, double, const A& a) {
      sat(p, a);
      const V3 e = eyeOf(p);
      double shut = 0;
      for (const auto& [s, b] : {V2{1, 0.2}, V2{-1, 0.9}, V2{1, 1.55}}) {
        const double k = hold(t, b, b + 0.24, b + 0.5, b + 0.8), d = smoothstep(b + 0.18, b + 0.55, t);
        handTo(p, s > 0 ? "FL" : "FR", {s * (e[0] + lerp(0.055, 0.03, d)), lerp(e[1] + 0.02, e[1] - 0.13, d), lerp(e[2] - 0.03, e[2] + 0.12, d)}, k, {.curl = 74, .splay = 86});
        p.head({.up = -8 * k, .left = -5 * s * k, .tilt = -9 * s * k});
        shut = max(shut, hold(t, b + 0.12, b + 0.24, b + 0.5, b + 0.7));
      }
      p.blink(shut);
    })},
  });
  for (auto& [name, c] : all) c = alive(*c);
  all.take({{"Trot", std::nullopt}, {"Canter", std::nullopt}, {"KnockedDown", std::nullopt}, {"DieRunning", std::nullopt}, {"RunBadly", std::nullopt}});
  return all;
}

// ---- what it wears ------------------------------------------------------------------------------------------------------------------------------
/** Where the clothes have their edges: how far a place is from the shoulder, from the hip, and behind the neck (over 0: cloth may be there). */
struct Cut {
  Kit& k;
  const Anchor& neckAt = k.need("neck");
  Vec3 shoulder = v3(k.j("LeftUpperArm")), hipAt = v3(k.j("LeftThigh"));
  static double to(const Vec3& p, const Vec3& q) { return hypot(abs(p.x) - q.x, p.y - q.y, p.z - q.z); }
  double arm(const Vec3& p) const { return to(p, shoulder); }
  double hip(const Vec3& p) const { return to(p, hipAt); }
  double neck(const Vec3& p) const { return -p.clone().sub(neckAt.at).dot(neckAt.ahead); }
  /** Along the middle of the belly, from the hips to the throat. */
  Edges line(double z0, double z1, double off) const {
    return filled(25, [&](int i) {
      const double f = i / 24.0;
      Vec3 p = k.flesh.hit({0, lerp(k.j("Loin")[1], k.j("Chest")[1], f) - 0.03, lerp(z0, z1, f)}, {0, -1, 0}, 1, true).value();
      const Vec3 n = k.flesh.normal(p).setX(0).normalize();
      p.addScaledVector(n, off);
      return Edge{p, n, k.trunkAt(p)};
    });
  }
};
/** The same place, so far out of the cloth. */
Edge over(const Edge& e, double off) { return {e.p.clone().addScaledVector(e.n, off), e.n, e.skin}; }
/** A water lily: rows of petals round a yellow heart, `size` across, standing along `up`. */
void lily(Kit& k, const Vec3& at, const Vec3& up, double size, const Skin& skin) {
  const Vec3 x = Vec3(1, 0, 0).addScaledVector(up, -up.x).normalize(), z = Vec3().crossVectors(x, up);
  struct Row { int n; double rise, len, off; };
  for (const auto& [n, rise, len, off] : {Row{9, 0.32, 1, 0}, Row{8, 0.8, 0.86, 0.35}, Row{6, 1.7, 0.66, 0.1}}) for (int i = 0; i < n; i++) {
    const double q = ((i + off) / n) * TAU;
    const Vec3 d = x.clone().multiplyScalar(cos(q)).addScaledVector(z, sin(q));
    k.lock(at.clone().addScaledVector(d, size * 0.08), d.clone().addScaledVector(up, rise).normalize(), {.len = size * 0.52 * len, .wide = size * 0.115, .thick = 0.3, .droop = -0.12, .flat = Vec3().crossVectors(up, d), .skin = skin, .sink = n == 9 ? "petalOut" : "petal", .belly = 0.5});
  }
  k.bead("heart", at.clone().addScaledVector(up, size * 0.13), {size * 0.11, size * 0.1, size * 0.11}, skin, {.rows = 7, .cols = 10});
  for (int i = 0; i < 9; i++) {
    const double q = (i / 9.0) * TAU;
    const Vec3 d = x.clone().multiplyScalar(cos(q)).addScaledVector(z, sin(q));
    k.cord("heart", {at.clone().addScaledVector(up, size * 0.12), at.clone().addScaledVector(up, size * 0.24).addScaledVector(d, size * 0.07), at.clone().addScaledVector(up, size * 0.29).addScaledVector(d, size * 0.13)}, size * 0.016, skin, {.cols = 4});
  }
}
/** A place of a lily's leaf by the angle and how far out it is, `l` over it. */
struct Pad {
  Mat4 m;
  double R;
  Fn<double(double a, double v)> rim;
  double turn;
  Vec3 operator()(double a, double v, double l = 0) const { return Vec3(sin(a + turn) * R * v * (1 + 0.025 * sin(a * 7)), rim(a, v) + l, cos(a + turn) * R * v * (1 + 0.025 * sin(a * 7))).applyMatrix4(m); }
};
/** A lily's leaf: a disc with a notch, `R` wide, its rim `rim` up (or down), veins on it. */
Pad pad(Kit& k, const Mat4& m, double R, const Fn<double(double a, double v)>& rim, const Skin& skin, double thick, double turn) {
  const Pad at{m, R, rim, turn};
  const Vec3 up = Vec3(0, 1, 0).transformDirection(m);
  const auto gap = [](double v) { return 0.1 + 0.05 * (1 - v); };
  for (int g : {1, -1}) sheet(k.sink(g > 0 ? "leaf" : "under"), 9, k.n(44), [&](double u, double v, Vec3& out) {
    const double w = max(0.015, v);
    out.copy(at(lerp(gap(w), TAU - gap(w), u), w, g > 0 ? thick : 0));
  }, [&] { return skin; }, up.clone().multiplyScalar(g));
  List<Vec3> edge;
  for (int i = 0; i < 8; i++) edge.push_back(at(gap(i / 7.0), max(0.02, i / 7.0), thick / 2));
  for (int i = 0; i < 47; i++) edge.push_back(at(lerp(gap(1), TAU - gap(1), (i + 1) / 48.0), 1, thick / 2));
  for (int i = 0; i < 8; i++) edge.push_back(at(TAU - gap(1 - i / 7.0), max(0.02, 1 - i / 7.0), thick / 2));
  sweep(k.sink("under"), edge, thick * 0.75, skin, {.closed = true, .cols = 6});
  for (int i = 0; i < 9; i++) {
    const double a = lerp(0.35, TAU - 0.35, i / 8.0);
    k.cord("vein", mapped(List<double>{0.05, 0.3, 0.6, 0.94}, [&](double v) { return at(a, v, thick); }), Girth(thick * 0.42, R * 0.012), skin, {.cols = 5});
  }
  return at;
}
const Named<ChannelLook>& LILY() {
  static const Named<ChannelLook> all{{"leaf", {"leather", "#5f9a3a"}}, {"under", {"leather", "#a08a4e"}}, {"vein", {"leather", "#93bf5c", {}, false}}, {"petal", {"cloth", "#fbe3ea"}}, {"petalOut", {"cloth", "#f0a6bd"}}, {"heart", {"cloth", "#f2bd32"}}};
  return all;
}
/** Before each eye a ring of wire or rubber: its middle, the way it looks, and a place on it by the angle. */
struct Rounds {
  V3 eye;
  double r;
  explicit Rounds(const Kit& k) {
    const Notes& N = noted<Notes>(k.traits);
    eye = N.eye;
    r = 0.05 * N.hs * k.b("eyes") * (1 + 0.12 * k.traits.toon);
  }
  Vec3 way(int s) const { return Vec3(0.82 * s, 0.1, 0.72).normalize(); }
  Vec3 at(int s, double a, double R = 1, double l = 0) const {
    const Vec3 z = way(s), x = Vec3(0, 1, 0).cross(z).normalize().multiplyScalar(s), y = Vec3(0, 1, 0).addScaledVector(z, -z.y).normalize();
    return Vec3(eye[0] * s, eye[1], eye[2]).addScaledVector(z, r * 1.16 + l).addScaledVector(x, cos(a) * r * R).addScaledVector(y, sin(a) * r * R);
  }
};
void crown(Kit& k) {
  const Anchor& a = k.need("hat");
  const Mat4 m = k.stand("hat", {.up = -0.002, .tilt = -7});
  const Skin s = k.on(a.bone);
  constexpr int n = 5;
  const double r = a.r;
  const auto tall = [&](double q) { return r * (0.62 + 0.72 * pow(0.5 + 0.5 * cos(q * n), 1.7)); };
  const auto at = [&](double q, double f, double R) { return Vec3(sin(q) * R * (1 + 0.16 * f), tall(q) * f, cos(q) * R * (1 + 0.16 * f)).applyMatrix4(m); };
  const Vec3 c = Vec3().applyMatrix4(m);
  for (int g : {1, -1}) sheet(k.sink("gold"), 7, k.n(50), [&](double u, double v, Vec3& out) { out.copy(at(u * TAU, v, r * (g > 0 ? 1 : 0.93))); }, [&] { return s; }, [&](const Vec3& p) { return p.clone().sub(c).setY(0).multiplyScalar(g); }, true);
  const auto line = filled(60, [&](int i) { return (i / 60.0) * TAU; });
  sweep(k.sink("gold"), mapped(line, [&](double q) { return at(q, 1, r * 0.965); }), r * 0.045, s, {.closed = true, .cols = 6});
  sweep(k.sink("gold"), mapped(line, [&](double q) { return Vec3(sin(q) * r * 1.02, r * 0.05, cos(q) * r * 1.02).applyMatrix4(m); }), r * 0.085, s, {.closed = true, .cols = 7});
  sweep(k.sink("gold"), mapped(line, [&](double q) { return Vec3(sin(q) * r * 1.05, r * 0.36, cos(q) * r * 1.05).applyMatrix4(m); }), r * 0.05, s, {.closed = true, .cols = 6});
  k.bead("velvet", Vec3(0, r * 0.34, 0).applyMatrix4(m), {r * 0.9, r * 0.5, r * 0.9}, s, {.rows = 8, .cols = 18});
  for (int i = 0; i < n; i++) {
    const double q = (i / double(n)) * TAU;
    k.bead("pearl", at(q, 1.06, r * 0.98), r * 0.125, s, {.rows = 6, .cols = 10});
    k.bead("gem", Vec3(sin(q) * r * 1.05, r * 0.2, cos(q) * r * 1.05).applyMatrix4(m), r * 0.12, s, {.rows = 6, .cols = 8});
  }
}
void lilyhat(Kit& k) {
  const Notes& N = noted<Notes>(k.traits);
  const V3& eye = N.eye;
  const double hs = N.hs;
  const Skin s = k.on("Head");
  const double top = eye[1] + (0.062 + 0.05 * k.b("horns")) * hs * max(1.0, 0.5 + 0.5 * k.b("eyes")), R = 0.235 * hs;
  const Mat4 m = Mat4().makeRotationFromQuaternion(Quat().setFromAxisAngle(Vec3(1, 0, 0), -9 * D).multiply(Quat().setFromAxisAngle(Vec3(0, 0, 1), 5 * D))).setPosition(0.004, top, eye[2] - 0.02 * hs);
  const Pad at = pad(k, m, R, [&](double a, double v) { return (-0.11 * v * v + 0.018 * sin(a * 5) * v * v + 0.014) * hs; }, s, 0.007, 2.5);
  const Vec3 up = Vec3(0, 1, 0).transformDirection(m);
  lily(k, at(4.7, 0.5, 0.022), up.clone().add(Vec3(0.25, 0, 0.15)).normalize(), 0.19 * hs, s);
  // what it was picked by
  k.cord("vein", {at(3.4, 0.05, 0.004), at(3.4, 0.05).addScaledVector(up, 0.03 * hs), at(3.3, 0.16).addScaledVector(up, 0.066 * hs), at(3.2, 0.34).addScaledVector(up, 0.07 * hs)}, 0.0075 * hs, s, {.cols = 7});
}
void flower(Kit& k) {
  const Notes& N = noted<Notes>(k.traits);
  const HeadAt& h = N.h;
  const double hs = N.hs, mw = N.mw;
  const Onto q = k.flesh.onto(h(0.118 * mw, 0.075, -0.035));
  const Vec3 up = q.n.clone().add(Vec3(0.5, 0.35, 0)).normalize();
  const Skin s = k.on("Head");
  lily(k, q.p.clone().addScaledVector(up, 0.006), up, 0.2 * hs, s);
  for (int g : {1, -1}) k.lock(q.p, up.clone().multiplyScalar(0.25).add(Vec3(0.2, g > 0 ? 0.35 : -0.5, -0.7)), {.len = 0.12 * hs, .wide = 0.032 * hs, .thick = 0.18, .skin = s, .sink = "leaf", .belly = 0.55});
}
void spectacles(Kit& k) {
  const Rounds e(k);
  const Notes& N = noted<Notes>(k.traits);
  const HeadAt& h = N.h;
  const double hs = N.hs;
  const Skin s = k.on("Head");
  const double w = 0.0062 * hs;
  k.sides([&](int g) {
    const auto line = filled(30, [&](int i) { return e.at(g, (i / 30.0) * TAU, 1.2); });
    const Vec3 z = e.way(g);
    sweep(k.sink("wire"), line, w, s, {.closed = true, .cols = 7});
    sheet(k.sink("lens"), 3, 24, [&](double u, double v, Vec3& out) { out.copy(e.at(g, u * TAU, 1.18 * max(0.01, v), 0.006 * (1 - v * v))); }, [&] { return s; }, z, true);
    // the arm goes back over the drum of the ear and round behind it
    const Vec3 a = e.at(g, 0.15, 1.2);
    const auto side = [&](double x, double y, double zz, double off) { const Onto q = k.flesh.onto(h(x * g, y, zz)); return q.p.clone().addScaledVector(q.n, off); };
    k.cord("wire", {a, side(0.165 * k.b("mouth"), 0.06, 0.02, 0.008), side(0.16 * k.b("mouth"), 0.05, -0.05, 0.005), side(0.155 * k.b("mouth"), 0.015, -0.085, 0.004)}, w * 0.85, s, {.cols = 6});
    k.bead("wire", a, w * 1.7, s, {.rows = 5, .cols = 8});
  });
  const Vec3 l = e.at(1, PI * 1.04, 1.2), r2 = e.at(-1, PI * 1.04, 1.2);
  const Vec3 q = k.flesh.hit({0, l.y - 0.02, l.z + 0.004}, {0, 1, 0}).value_or(Vec3(0, l.y, l.z)), up(0, max(l.y, q.y) + 0.012, l.z + 0.012);
  k.cord("wire", {l, l.clone().lerp(up, 0.5).add(Vec3(0, 0.004, 0)), up, r2.clone().lerp(up, 0.5).add(Vec3(0, 0.004, 0)), r2}, w, s, {.cols = 7});
}
void snorkel(Kit& k) {
  const Rounds e(k);
  const Notes& N = noted<Notes>(k.traits);
  const HeadAt& h = N.h;
  const double hs = N.hs, mw = N.mw;
  const Skin s = k.on("Head");
  k.sides([&](int g) {
    constexpr V2 PROF[] = {{1.28, -1.05}, {1.34, -0.4}, {1.3, 0.06}, {1.2, 0.14}, {1.08, 0.08}, {1.06, -0.2}};
    sheet(k.sink("rubber"), 5, 30, [&](double u, double v, Vec3& out) {
      const V2& q = PROF[toInt(round(v * 5))];
      out.copy(e.at(g, u * TAU, q[0], q[1] * e.r));
    }, [&] { return s; }, [&](const Vec3& p) { return p.clone().sub(e.at(g, 0, 0, -0.5 * e.r)); }, true);
    sheet(k.sink("lens"), 3, 24, [&](double u, double v, Vec3& out) { out.copy(e.at(g, u * TAU, 1.1 * max(0.01, v), 0.02 * e.r)); }, [&] { return s; }, e.way(g), true);
    // the strap, flat on the skin, to the back of the head where both ends meet
    List<Vec3> pts{e.at(g, 0.1, 1.3, -0.4 * e.r)};
    for (const V3& a : {V3{0.165, 0.06, 0}, V3{0.13, 0.075, -0.06}, V3{0.05, 0.085, -0.09}, V3{0, 0.086, -0.095}}) {
      const Onto q = k.flesh.onto(h(a[0] * mw * g, a[1], a[2]));
      pts.push_back(q.p.clone().addScaledVector(q.n, 0.005));
    }
    const Curve way = curve(pts);
    tape(k, "strap", filled(19, [&](int i) {
      const Vec3 p = way(i / 18.0);
      return Edge{p, k.flesh.onto(p).n, i > 13 ? k.skinAt(p) : s};
    }), 0.0115 * hs, 0.004);
  });
  const Vec3 l = e.at(1, PI, 1.28, -0.2 * e.r), r2 = e.at(-1, PI, 1.28, -0.2 * e.r);
  const Vec3 q = k.flesh.hit({0, l.y - 0.03, l.z}, {0, 1, 0}).value_or(l);
  tape(k, "rubber", filled(9, [&](int i) {
    Vec3 p = l.clone().lerp(r2, i / 8.0);
    p.y = max(lerp(l.y, q.y + 0.012, sin((PI * i) / 8.0)), q.y + 0.008);
    return Edge{p, Vec3(0, 0.8, 0.6), s};
  }), 0.014 * hs, 0.006);
  // the snorkel: from the corner of the mouth down, back and up past the eye
  const double x = -0.205 * mw;
  const List<Vec3> line{v3(h(-0.1 * mw, -0.024, 0.175)), v3(h(-0.15 * mw, -0.05, 0.165)), v3(h(x, -0.055, 0.12)), v3(h(x - 0.012, 0, 0.05)), v3(h(x - 0.012, 0.12, 0.02)), v3(h(x, 0.27, 0))};
  k.cord("tube", line, 0.0145 * hs, s, {.cols = 10});
  const Curve c = curve(line);
  const Vec3 end = c(1), way = end.clone().sub(c(0.94)).normalize();
  sweep(k.sink("tip"), {c(0.9), c(0.95), end, end.clone().addScaledVector(way, 0.012 * hs)}, 0.0185 * hs, s, {.cols = 10, .caps = true});
  k.bead("strap", h(-0.092 * mw, -0.024, 0.178), {0.024 * hs, 0.013 * hs, 0.02 * hs}, s, {.rows = 6, .cols = 10});
  for (double f : {0.3, 0.36, 0.42}) {
    const Vec3 t = c(f + 0.02).sub(c(f - 0.02)).normalize(), a = Vec3(1, 0, 0).cross(t).normalize(), b = Vec3().crossVectors(t, a);
    sweep(k.sink("strap"), filled(12, [&](int i) { const double w = (i / 12.0) * TAU; return c(f).addScaledVector(a, cos(w) * 0.0155 * hs).addScaledVector(b, sin(w) * 0.0155 * hs); }), 0.0028 * hs, s, {.closed = true, .cols = 5});
  }
}
void scarf(Kit& k) {
  const Anchor& a = k.need("neck");
  const double w = 0.052, th = 0.013;
  k.strap("wool", a.at.clone().addScaledVector(a.ahead, -0.014), a.ahead.clone().add(Vec3(0.1, 0, 0)), {.wide = w, .thick = th, .off = 0.003, .round = true, .skin = k.skinAt});
  k.strap("wool", a.at.clone().addScaledVector(a.ahead, 0.012), a.ahead.clone().add(Vec3(-0.12, 0.08, 0)), {.wide = w * 0.9, .thick = th * 1.1, .off = 0.007, .round = true, .skin = k.skinAt});
  const auto ring = k.ring(a.at, a.ahead, 40, 0.016);
  const RingPoint& knot = ring[15];
  const Skin s = k.skinAt(knot.p);
  k.bead("wool", knot.p.clone().addScaledVector(knot.n, 0.008), {w * 0.42, w * 0.44, w * 0.36}, s, {.rows = 8, .cols = 12});
  // two ends: one before the arm, one over the shoulder on the back
  const auto tail = [&](const Pts& pts, int n) {
    Edges l = along(k, pts, 0.006, 18, true);
    const int last = int(l.size()) - 1;
    for (int i = 0; i <= last; i++) l[i].p.addScaledVector(l[i].n, 0.007 * max(0.0, 1 - i / 5.0));
    tape(k, "wool", l, w * 0.44, 0.0075);
    for (int b = 0; b < 3; b++) { const int i = last - 2 - b * 4; tape(k, "stripe", {over(l[i - 1], 0.0022), over(l[i], 0.0022)}, w * 0.445, 0.0075); }
    const Edge& e = l[last];
    const Vec3 d = e.p.clone().sub(l[last - 1].p).normalize(), x = Vec3().crossVectors(d, e.n);
    for (int i = 0; i < n; i++) k.lock(e.p.clone().addScaledVector(x, ((i + 0.5) / n - 0.5) * w * 0.8).addScaledVector(e.n, 0.004), d, {.len = 0.028, .wide = 0.0045, .thick = 0.8, .skin = e.skin, .sink = i % 2 ? "stripe" : "wool"});
  };
  const double bulk = k.b("bulk"), y = k.j("Body")[1];
  tail({knot.p, knot.p.clone().add(Vec3(-0.012, -0.05, 0.012)), knot.p.clone().add(Vec3(-0.022, -0.115, 0.006))}, 6);
  tail({knot.p, ring[9].p, Vec3(0.115 * bulk, y + 0.05, 0.03), Vec3(0.11 * bulk, y + 0.03, -0.06)}, 9);
}
void bowtie(Kit& k) {
  const Anchor& a = k.need("neck");
  const auto out = k.strap("collar", a.at, a.ahead, {.wide = 0.03, .thick = 0.006, .off = 0.002, .skin = k.skinAt});
  const RingPoint& low = out[toInt(round(out.size() / 2.0))];
  const Skin s = k.skinAt(low.p);
  const double size = 0.082 * sqrt(k.b("mouth"));
  const Vec3 front = low.n.clone().add(Vec3(0, 0.2, 0.9)).normalize(), at = low.p.clone().addScaledVector(front, 0.006);
  bow(k, "bow", at, front, size, s, {.ends = 0, .up = Vec3(0, 0.9, 0.5)});
  // the corners of the collar, turned down beside it
  for (int g : {1, -1}) {
    const Edges e = along(k, mapped(List<double>{0.012, 0.045, 0.085}, [&](double x) { return low.p.clone().add(Vec3(x * g, x * 0.22, -0.02 + 0.03 * (x / 0.085))); }), 0.006, 4);
    tape(k, "collar", e, [](double f) { return 0.022 * (0.35 + 0.65 * f); }, 0.004);
  }
}
void waistcoat(Kit& k) {
  const Cut c{k};
  const double th = 0.0075, z0 = k.j("Loin")[2] + 0.02, mid = k.j("Body")[1];
  const auto f = [&](const Vec3& p, std::string_view part) { return part == "trunk" ? min(p.z - z0 - 0.03 * smoothstep(0.02, 0.1, abs(p.x)) * (p.y < mid ? 1 : 0), c.arm(p) - 0.07, c.neck(p) - 0.012, c.hip(p) - 0.085) : -1; };
  const auto back = [&](const Vec3& p) { return p.y - mid + 0.02 + 0.3 * (p.z - 0.02); };
  const List<Edges> fronts = shell(k, "tweed", th, [&](const Vec3& p, std::string_view part) { return min(f(p, part), -back(p)); });
  const List<Edges> behind = shell(k, "silk", th, [&](const Vec3& p, std::string_view part) { return min(f(p, part), back(p)); });
  for (const Edges& l : listOf<Edges>(fronts, behind)) hem(k, "piping", l, {0.004, 0.006});
  const Edges line = c.line(z0 + 0.008, k.need("neck").at.z - 0.035, th + 0.001);
  tape(k, "tweed", line, 0.016, 0.0035);
  for (int g : {1, -1}) stitches(k, "piping", mapped(line, [&](const Edge& e) { return Edge{e.p.clone().add(Vec3(0.0125 * g, 0, 0)).addScaledVector(e.n, 0.004), e.n, e.skin}; }), 0.0012, 2);
  for (int i : {3, 9, 15, 21}) button(k, "brass", over(line[i], 0.004), 0.0095, "hole");
  // a watch chain from the second button to the pocket
  const double w = k.b("bulk");
  const Vec3 pocket = k.flesh.hit({0, mid - 0.05, line[13].p.z}, {1, -0.75, 0}, 1, true).value();
  const Patch p = patch(k, "silk", pocket, {.r = {0.034 * w, 0.011}, .off = th, .thick = 0.004, .shape = boxed(6), .up = {0, 0, 1}});
  const Vec3 &from = line[15].p, to = p(0, 0.2, 0.003).p;
  const Edges chain = along(k, {from, from.clone().lerp(to, 0.5).add(Vec3(0, 0, -0.035)), to}, th + 0.005, 20, true);
  for (int i = 0; i < int(chain.size()); i++) k.bead("chain", chain[i].p, i % 2 ? 0.0036 : 0.0028, chain[i].skin, {.rows = 5, .cols = 6});
}
void raincoat(Kit& k) {
  const Cut c{k};
  const double th = 0.0105, z0 = k.j("Loin")[2] - 0.005;
  const Vec3 el = v3(k.j("LeftForearm")), dir = v3(k.j("LeftHand")).sub(el).normalize();
  const auto sleeve = [&](const Vec3& p) { return 0.045 - Vec3(abs(p.x), p.y, p.z).sub(el).dot(dir); };
  const List<Edges> all = shell(k, "oilskin", [&](const Vec3& p) { return th + 0.006 * smoothstep(0.08, 0, p.z - z0); }, [&](const Vec3& p, std::string_view part) { return part == "arm" ? sleeve(p) : part == "trunk" ? min(p.z - z0, c.neck(p) - 0.014, c.hip(p) - 0.118) : -1; });
  for (const Edges& l : all) hem(k, "seam", l, {0.0055, 0.007});
  // buttoned down the front with toggles
  const Edges line = c.line(z0 + 0.012, k.need("neck").at.z - 0.037, th + 0.002);
  tape(k, "oilskin", line, 0.021, 0.005);
  for (int g : {1, -1}) stitches(k, "seam", mapped(line, [&](const Edge& e) { return Edge{e.p.clone().add(Vec3(0.017 * g, 0, 0)).addScaledVector(e.n, 0.0058), e.n, e.skin}; }), 0.0013, 2);
  for (int i : {5, 11, 17, 23}) {
    const Edge& e = line[i];
    const auto q = [&](double x, double l, double z = 0) { return e.p.clone().add(Vec3(x, 0, z)).addScaledVector(e.n, l); };
    k.cord("toggle", {q(-0.004, 0.0105), q(0.008, 0.0125), q(0.02, 0.0105)}, 0.005, e.skin, {.cols = 7});
    k.cord("cord", {q(-0.034, 0.005, 0.005), q(-0.012, 0.0085, 0.004), q(0.006, 0.014), q(-0.012, 0.0085, -0.004), q(-0.034, 0.005, -0.005)}, 0.0022, e.skin, {.cols = 5});
  }
  // two pockets with flaps, and the hood, down on its back
  for (int g : {1, -1}) {
    const Vec3 at = k.flesh.hit({0, k.j("Body")[1] - 0.05, -0.05}, Vec3(g, -0.35, 0), 1, true).value();
    const Patch p = patch(k, "oilskin", at, {.r = {0.034, 0.026}, .off = th, .thick = 0.005, .shape = boxed(6), .up = {0, 1, 0}, .hem = "seam", .edge = 0.0026});
    tape(k, "oilskin", filled(7, [&](int i) { return p(lerp(-1.02, 1.02, i / 6.0), 0.72, 0.004); }), 0.0125, 0.004);
    button(k, "toggle", p(0, 0.55, 0.0085), 0.006);
  }
  const Anchor& a = k.need("neck");
  const auto ring = k.ring(a.at.clone().addScaledVector(a.ahead, -0.022), a.ahead, 48, 0.014);
  for (const bool lining : {false, true}) {
    const double l = lining ? 0.013 : 0, w = lining ? 0.72 : 1;
    sweep(k.sink(lining ? "lining" : "oilskin"), filled(23, [&](int i) {
      const RingPoint& e = ring[(i - 11 + 48) % 48];
      const double m = sin((PI * i) / 22.0);
      return e.p.clone().addScaledVector(a.ahead, -0.022 * m + (lining ? 0.012 : 0)).addScaledVector(e.n, l + 0.006 * m);
    }), [&](double f) { const double m = 0.35 + 0.65 * sin(PI * f); return Girth(0.017 * m * w, 0.034 * m * w); }, k.trunkAt, {.cols = 10, .caps = true, .up = ring[0].n});
  }
}
void rucksack(Kit& k) {
  const double w = k.b("bulk"), z = -0.06, G = 1.3;
  const Vec3 top = k.flesh.hit({0, k.j("Body")[1] - 0.05, z}, {0, 1, 0}, 1, true).value();
  const Skin s = k.trunkAt(top);
  const double slope = atan2(k.j("Chest")[1] - k.j("Loin")[1], k.j("Chest")[2] - k.j("Loin")[2]) / D;
  const Mat4 m = Mat4().makeRotationX(-slope * D).scale(Vec3(G, G, G)).setPosition(top);
  const auto at = [&](double x, double y, double zz) { return Vec3(x, y, zz).applyMatrix4(m); };
  const double R = 0.078 * sqrt(w);
  const auto soft = [&](std::string_view channel, const V3& r, double y, double z, double e) {
    const Vec3 c = at(0, y, z);
    const auto f = [e](double v) { return sign(v) * pow(abs(v), e); };
    k.bead(channel, {0, 0, 0}, 1, s, {.rows = 14, .cols = 24, .warp = [&](Vec3& p) { p.set(f(p.x) * r[0], f(p.y) * r[1], f(p.z) * r[2]).multiplyScalar(G).applyMatrix4(Mat4().extractRotation(m)).add(c); }});
  };
  soft("canvas", {R, 0.052, 0.072}, 0.036, 0, 0.42);
  soft("flap", {R * 1.05, 0.02, 0.066}, 0.079, 0.006, 0.55);
  soft("canvas", {R * 0.55, 0.024, 0.02}, 0.03, -0.077, 0.5);
  // two belts over it, each with its buckle behind
  const auto belt = [&](const RingPoint& e, double off) { return RingPoint{e.p.clone().addScaledVector(e.n, off), e.n}; };
  for (int g : {1, -1}) {
    const double x = R * 0.52 * g;
    const Edges line = mapped(List<V2>{{0.05, 0.079}, {0.082, 0.07}, {0.101, 0.03}, {0.102, -0.03}, {0.09, -0.066}, {0.055, -0.078}, {0.02, -0.079}}, [&](const V2& q) {
      const Vec3 p = at(x, q[0], q[1]);
      return Edge{p, p.clone().sub(at(x, 0.045, 0)).normalize(), s};
    });
    tape(k, "strap", line, 0.011, 0.005);
    buckle(k, "metal", belt({line[5].p, line[5].n}, 0.005), 0.028, Vec3(0, 1, 0), s);
  }
  // the blanket on top, rolled
  const auto roll = mapped(List<double>{-1.18, -0.4, 0.4, 1.18}, [&](double x) { return at(x * R, 0.128, 0.01); });
  k.cord("wool", roll, 0.03 * G, s, {.cols = 14});
  const auto round = [&](double x, double r, double q) { return at(x, 0.128 + cos(q) * r, 0.01 + sin(q) * r); };
  for (int g : {1, -1}) {
    sweep(k.sink("strap"), filled(18, [&](int i) { return round(R * 0.6 * g, 0.0315, (i / 18.0) * TAU); }), Girth(0.0045, 0.01), s, {.closed = true, .cols = 6, .up = Vec3(1, 0, 0)});
    for (double r : {0.022, 0.012}) sweep(k.sink("strap"), filled(14, [&](int i) { return round(R * 1.19 * g, r, (i / 14.0) * TAU); }), 0.0022, s, {.closed = true, .cols = 5});
  }
  // a tin cup on a hook
  const Mat4 cup = Mat4().makeRotationZ(0.35).scale(Vec3(G, G, G)).setPosition(at(-R * 1.16, 0.045, -0.02));
  turned(k, "tin", {{0.013, 0}, {0.0165, 0.002}, {0.019, 0.034}, {0.021, 0.036}, {0.0195, 0.037}, {0.016, 0.006}, {0.001, 0.005}}, cup, s, 16);
  k.cord("tin", mapped(List<Vec3>{{-0.018, 0.029, 0}, {-0.034, 0.028, 0}, {-0.033, 0.01, 0}, {-0.017, 0.008, 0}}, [&](const Vec3& p) { return p.clone().applyMatrix4(cup); }), 0.0034, s, {.cols = 6});
  // the straps: down round each shoulder and back under the arm
  const Vec3 sh = v3(k.j("LeftUpperArm"));
  for (int g : {1, -1}) {
    const double x = g * w;
    Edges l = along(k, {at(0.05 * x, 0.02, 0.078), Vec3(0.085 * x, sh.y + 0.1, sh.z - 0.02), Vec3(0.1 * x, sh.y + 0.03, sh.z + 0.06), Vec3(0.12 * x, sh.y - 0.09, sh.z + 0.03), Vec3(0.18 * x, sh.y - 0.09, sh.z - 0.11), at(R * g, 0.012, -0.03)}, 0.004, 30, true);
    l[0].p = at(0.05 * x, 0.03, 0.074);
    tape(k, "strap", l, 0.012, 0.0045);
    buckle(k, "metal", belt({l[12].p, l[12].n}, 0.0045), 0.026, l[13].p.clone().sub(l[11].p), l[12].skin);
  }
}
void lilypad(Kit& k) {
  const Skin s = k.on("Ground");
  const double R = 0.5 + 0.1 * (k.b("legs") - 1);
  const Mat4 m = Mat4().setPosition(0, 0.001, 0.0);
  const Pad at = pad(k, m, R, [&](double a, double v) { return 0.03 * smoothstep(0.72, 1, v) * (0.75 + 0.5 * sin(a * 3 + 1)); }, s, 0.005, 2.2);
  Vec3 q = at(4.75, 1.16);
  q.y = 0.03;
  lily(k, q, Vec3(0.12, 1, 0.1).normalize(), 0.21, s);
  k.lock(q.clone().setY(0.012), Vec3(0.8, 0.05, 0.6), {.len = 0.16, .wide = 0.05, .thick = 0.12, .flat = {0.6, 0, -0.8}, .skin = s, .sink = "leaf", .belly = 0.5});
}

List<WearDef> wardrobe() {
  return {
    {.id = "frog-crown", .label = "Small crown", .about = "It says it is a prince. It has said so to everybody at the well.", .slot = "head",
     .channels = {{"gold", {"metal", "#f0bf3a"}}, {"velvet", {"cloth", "#a32a44"}}, {"gem", {"plastic", "#3fa6c9"}}, {"pearl", {"plastic", "#f7f0e0"}}}, .build = crown},
    {.id = "frog-lilyhat", .label = "Lily pad hat", .about = "A sun hat, a parasol, a roof and, on a bad day, lunch for somebody else.", .slot = "head",
     .channels = LILY(), .build = lilyhat},
    {.id = "frog-flower", .label = "Water lily", .about = "Behind the ear, or where one would be.", .slot = "head",
     .channels = LILY(), .build = flower},
    {.id = "frog-spectacles", .label = "Round spectacles", .about = "For the small print on dragonflies.", .slot = "face",
     .channels = {{"wire", {"metal", "#c79a3e"}}, {"lens", {"glass", "#5a7f86", 0.1, false}}}, .build = spectacles},
    {.id = "frog-snorkel", .label = "Goggles and snorkel", .about = "It does not need them. It has seen the holiday people have them.", .slot = "face",
     .channels = {{"rubber", {"rubber", "#2d6f8f"}}, {"lens", {"glass", "#3f7f8c", 0.14, false}}, {"strap", {"rubber", "#1f2a33"}}, {"tube", {"plastic", "#f0a02c"}}, {"tip", {"plastic", "#e2482f"}}}, .build = snorkel},
    {.id = "frog-scarf", .label = "Knitted scarf", .about = "Somebody was told about the frog in its throat, and took it the wrong way round.", .slot = "neck",
     .channels = {{"wool", {"knit", "#c8433a"}}, {"stripe", {"knit", "#f2e2b4"}}}, .build = scarf},
    {.id = "frog-bowtie", .label = "Bow tie", .about = "Green would not have shown. For concerts: they begin at dusk.", .slot = "neck",
     .channels = {{"collar", {"cloth", "#f6f1e6"}}, {"bow", {"cloth", "#b8283c"}}, {"button", {"plastic", "#3a3532"}}}, .build = bowtie},
    {.id = "frog-waistcoat", .label = "Waistcoat", .about = "Moss green tweed, let out twice, and to be let out again after croaking.", .slot = "body",
     .channels = {{"tweed", {"check", "#6f7f3a"}}, {"silk", {"stripe", "#7d3a4a"}}, {"piping", {"cloth", "#e6d08e"}}, {"brass", {"metal", "#d9a93e"}}, {"hole", {"cloth", "#2f281c"}}, {"chain", {"metal", "#ecc65a"}}}, .build = waistcoat},
    {.id = "frog-raincoat", .label = "Raincoat", .about = "It loves the rain. It loves the coat more.", .slot = "body",
     .channels = {{"oilskin", {"rubber", "#f2c12e"}}, {"lining", {"cloth", "#3f6f8f"}}, {"seam", {"cloth", "#b98a18"}}, {"toggle", {"leather", "#6a4426"}}, {"cord", {"cloth", "#f4ead0"}}}, .build = raincoat},
    {.id = "frog-rucksack", .label = "Rucksack", .about = "A blanket, a cup and a jar of flies. The other pond is a day off, by leaps.", .slot = "back",
     .channels = {{"canvas", {"cloth", "#8a6d3c"}}, {"flap", {"cloth", "#6d5230"}}, {"strap", {"leather", "#4c3322"}}, {"metal", {"metal", "#cbb27a"}}, {"wool", {"stripe", "#4c7a86"}}, {"tin", {"metal", "#c6ccd0"}}}, .build = rucksack},
    {.id = "frog-lilypad", .label = "Lily pad to sit on", .about = "It takes it along: one never knows how the seats will be.", .slot = "feet",
     .channels = LILY(), .build = lilypad},
  };
}

SpeciesDef frog() {
  return {
    .id = "frog", .label = "Frog", .about = "All mouth in front and all spring behind.", .group = "small", .plan = "quadruped", .scale = 0.1,
    .sliders = {
      {"bulk", {"Bulk", 0.7, 1.6}}, {"belly", {"Belly", 0.7, 1.5}}, {"stance", {"How upright", 0, 2.2}}, {"legs", {"Legs", 0.5, 1.45}}, {"meat", {"Thighs", 0.55, 1.35}}, {"toes", {"Toes", 0.5, 1.5}}, {"web", {"Webs", 0, 1, 0.7}}, {"discs", {"Toe discs", 0, 1, 0}},
      {"head", {"Head", 0.75, 1.5}}, {"snout", {"Snout", 0.5, 1.3}}, {"mouth", {"Mouth", 0.75, 1.4}}, {"eyes", {"Eyes", 0.6, 1.6}}, {"ear", {"Eardrum", 0, 1.8}}, {"horns", {"Horns", 0, 1.4, 0}}, {"warts", {"Warts", 0, 1.3, 0}}, {"glands", {"Glands", 0, 1.4, 0}}, {"ridge", {"Back folds", 0, 1.4, 0}}, {"tail", {"Tail", 0.5, 1.5}},
    },
    .options = {{"tail", {"Tail", {"none", "tadpole"}}}, {"pupil", {"Pupils", {"level", "upright", "round"}}}, {"sac", {"It croaks with", {"its throat", "its cheeks"}}}},
    .patterns = {"spotted", "plain", "mottled", "bars", "jewel", "bands", "marble", "glass", "gold"},
    .colors = {{"coat", "#8c8f3e"}, {"dark", "#4a3820"}, {"pale", "#b9b465"}, {"belly", "#f0e6b4"}, {"throat", "#efe4b8"}, {"mask", "#4b2f1c"}, {"lip", "#efe2a8"}, {"ridge", "#c9a254"}, {"drum", "#8a6a3c"}, {"toes", "#a39a52"}, {"web", "#a48a58"}, {"flank", "#3c74b4"}, {"wart", "#c08a56"}, {"gut", "#f2f0dc"}, {"liver", "#8a4a3e"}, {"heart", "#d23a36"}, {"eyes", "#d9a03a"}, {"mouth", "#ff9c94"}, {"lipline", "#33251a"}, {"socket", "#2a2016"}, {"nostril", "#2a2016"}, {"rim", "#2c2416"}, {"fin", "#b3a978"}, {"leaf", "#4f8030"}},
    .breeds = {
      {"common", {.label = "Common frog", .about = "Brown and green, spotted, and asleep at the bottom of the pond by November.", .body = {{"ridge", 1}}}},
      {"treefrog", {.label = "Red-eyed tree frog", .about = "Leaf green with its eyes shut. With its eyes open, nothing of the kind.", .size = 0.75, .body = {{"bulk", 0.78}, {"belly", 0.84}, {"legs", 1.22}, {"meat", 0.72}, {"toes", 1.12}, {"discs", 1}, {"web", 0.45}, {"head", 1.02}, {"mouth", 0.92}, {"eyes", 1.26}, {"ear", 0.5}, {"stance", 1.3}}, .options = {{"pupil", "upright"}}, .pattern = "bars", .colors = {{"coat", "#6cc02e"}, {"dark", "#2f6a1c"}, {"pale", "#a5e05a"}, {"belly", "#fbf3d6"}, {"throat", "#fbf3d6"}, {"lip", "#c9ec86"}, {"toes", "#f08a2c"}, {"web", "#f0a24a"}, {"flank", "#3f63c8"}, {"eyes", "#d8231e"}, {"rim", "#1d3a12"}, {"mask", "#2f6a1c"}, {"drum", "#4f9a28"}}, .clips = {{"Call", voice("Chack, chack", 1.8, 0.35, [](APose& p, double t, const A& a) { croak(p, t, a, {0.35, 0.62, 1.1}, 0.2, {.hum = 20, .up = 12}); })}}}},
      {"dart", {.label = "Poison dart frog", .about = "As big as a thumb nail and as blue as a warning.", .size = 0.42, .body = {{"bulk", 0.76}, {"belly", 0.9}, {"legs", 0.98}, {"meat", 0.68}, {"toes", 0.86}, {"discs", 0.55}, {"web", 0}, {"head", 0.92}, {"mouth", 0.86}, {"snout", 0.92}, {"eyes", 0.94}, {"ear", 0.4}, {"stance", 1.9}}, .options = {{"pupil", "round"}}, .pattern = "jewel", .colors = {{"coat", "#2f7fe0"}, {"dark", "#101426"}, {"pale", "#79b8ff"}, {"belly", "#1d55c4"}, {"throat", "#2f7fe0"}, {"toes", "#1a3fa0"}, {"web", "#1a3fa0"}, {"eyes", "#4a3018"}, {"rim", "#0c1020"}, {"mask", "#101426"}, {"drum", "#1a3fa0"}}, .clips = {{"Call", voice("Buzz", 2.4, 0.4, [](APose& p, double t, const A& a) { croak(p, t, a, {0.35}, 1.5, {.hum = 26, .up = 8, .keep = 0.3}); })}}, .gaits = {{"gallop", {.time = 3.9}}}}},
      {"bumble", {.label = "Yellow-banded dart frog", .about = "Yellow and black, for those who do not read signs.", .size = 0.4, .body = {{"bulk", 0.82}, {"belly", 0.94}, {"legs", 0.94}, {"meat", 0.72}, {"toes", 0.86}, {"discs", 0.55}, {"web", 0}, {"head", 0.94}, {"mouth", 0.88}, {"snout", 0.9}, {"eyes", 0.94}, {"ear", 0.4}, {"stance", 1.6}}, .options = {{"pupil", "round"}}, .pattern = "bands", .colors = {{"coat", "#f7c81e"}, {"dark", "#17130f"}, {"pale", "#ffe672"}, {"belly", "#f7c81e"}, {"throat", "#17130f"}, {"toes", "#17130f"}, {"web", "#17130f"}, {"eyes", "#6b4420"}, {"rim", "#17130f"}, {"mask", "#17130f"}, {"drum", "#17130f"}}, .gaits = {{"gallop", {.time = 3.9}}}}},
      {"bullfrog", {.label = "Bullfrog", .about = "A bass voice with a frog round it. Eats what fits.", .size = 2, .body = {{"bulk", 1.3}, {"belly", 1.24}, {"legs", 1.02}, {"meat", 1.26}, {"toes", 1.1}, {"web", 1}, {"head", 1.2}, {"mouth", 1.12}, {"eyes", 0.8}, {"ear", 1.6}, {"stance", 0.9}}, .pattern = "mottled", .colors = {{"coat", "#6d8a35"}, {"dark", "#46582a"}, {"pale", "#93a94c"}, {"belly", "#ece3b0"}, {"throat", "#e6cf5c"}, {"lip", "#9cc04a"}, {"drum", "#8f7a3a"}, {"toes", "#7d8544"}, {"web", "#6f6a3c"}, {"eyes", "#c98f2e"}, {"mask", "#3f4a22"}}, .clips = {{"Call", voice("Croak, deep and slow", 3, 0.5, [](APose& p, double t, const A& a) { croak(p, t, a, {0.5, 1.45}, 0.8, {.hum = 7, .up = 13, .keep = 0.3}); })}}}},
      {"toad", {.label = "Toad", .about = "Dry, warty, unhurried, and very fond of slugs.", .size = 1.15, .body = {{"bulk", 1.24}, {"belly", 1.2}, {"legs", 0.76}, {"meat", 0.96}, {"toes", 0.8}, {"web", 0.25}, {"head", 1.06}, {"mouth", 1.02}, {"snout", 0.8}, {"eyes", 0.98}, {"ear", 0.5}, {"warts", 1}, {"glands", 1}, {"stance", 1.2}}, .pattern = "mottled", .colors = {{"coat", "#9a7a52"}, {"dark", "#5a4028"}, {"pale", "#bb9a6a"}, {"belly", "#d9c7a0"}, {"throat", "#d3bd92"}, {"toes", "#a5845c"}, {"web", "#8f6f4c"}, {"wart", "#a8553a"}, {"drum", "#7c5e3e"}, {"eyes", "#e07a24"}, {"rim", "#33230f"}}, .clips = {{"Call", voice("Trill", 3.4, 0.6, [](APose& p, double t, const A& a) { croak(p, t, a, {0.5}, 2.3, {.hum = 22, .up = 16, .keep = 0.4}); })}}}},
      {"horned", {.label = "Horned frog", .about = "A mouth with somewhere to sit. It has never missed a meal by moving.", .size = 1.3, .body = {{"bulk", 1.34}, {"belly", 1.3}, {"legs", 0.68}, {"meat", 1.02}, {"toes", 0.72}, {"web", 0.3}, {"head", 1.3}, {"mouth", 1.24}, {"snout", 0.62}, {"eyes", 0.72}, {"ear", 0}, {"horns", 1}, {"warts", 0.35}, {"stance", 0.8}}, .pattern = "marble", .colors = {{"coat", "#c08a4a"}, {"dark", "#4a2a1a"}, {"pale", "#76a53a"}, {"belly", "#efe0b4"}, {"throat", "#e8cf94"}, {"toes", "#b98a50"}, {"web", "#a87a46"}, {"wart", "#8a4a2a"}, {"eyes", "#c9b04a"}, {"mouth", "#e0a08c"}, {"rim", "#2f1c10"}}}},
      {"glass", {.label = "Glass frog", .about = "It has nothing to hide: look underneath and see its heart beat.", .size = 0.36, .body = {{"bulk", 0.9}, {"belly", 1.02}, {"legs", 1.04}, {"meat", 0.6}, {"toes", 1.04}, {"discs", 0.85}, {"web", 0.6}, {"head", 1.0}, {"mouth", 1.02}, {"snout", 0.7}, {"eyes", 1.14}, {"ear", 0}, {"stance", 1}}, .pattern = "glass", .colors = {{"coat", "#a9d860"}, {"dark", "#6ba03a"}, {"pale", "#e6f29a"}, {"belly", "#dbefc0"}, {"throat", "#d6eeb4"}, {"toes", "#d3e58e"}, {"web", "#dcecaa"}, {"eyes", "#e0bb3e"}, {"rim", "#6f9a3a"}, {"mouth", "#e8b4a8"}, {"lip", "#cdea98"}}, .clips = {{"Call", voice("Peep", 1.6, 0.4, [](APose& p, double t, const A& a) { croak(p, t, a, {0.4, 0.85}, 0.16, {.hum = 24, .up = 7, .keep = 0.45}); })}}, .gaits = {{"gallop", {.time = 4.3}}}}},
      {"froglet", {.label = "Froglet", .about = "Last week a tadpole, next week a frog. The legs are done, the tail has still to be told.", .size = 0.4, .body = {{"bulk", 0.86}, {"belly", 1.14}, {"legs", 0.62}, {"meat", 0.72}, {"toes", 0.72}, {"web", 0.9}, {"head", 1.22}, {"mouth", 0.84}, {"snout", 0.7}, {"eyes", 1.06}, {"ear", 0}, {"stance", 0.8}}, .options = {{"tail", "tadpole"}}, .pattern = "plain", .colors = {{"coat", "#6a6238"}, {"dark", "#3a3420"}, {"pale", "#a89a5c"}, {"belly", "#d9cf9c"}, {"throat", "#cfc592"}, {"toes", "#8a7f4c"}, {"web", "#a59a66"}, {"mask", "#4a4226"}, {"lip", "#a89a5c"}, {"eyes", "#c9a23a"}, {"fin", "#b3a978"}}, .gaits = {{"gallop", {.time = 4.3}}}}},
      {"golden", {.label = "Golden frog", .about = "Sat by a well for a hundred years, and is choosy now about whom it lets kiss it.", .size = 1.1, .body = {{"bulk", 1.02}, {"legs", 1.04}, {"head", 1.08}, {"mouth", 1.02}, {"eyes", 1.24}, {"ear", 0.8}, {"ridge", 0.8}, {"discs", 0.45}, {"web", 0.6}, {"stance", 1.6}}, .pattern = "gold", .colors = {{"coat", "#e8b32c"}, {"dark", "#a8701a"}, {"pale", "#ffe58a"}, {"belly", "#fff0b0"}, {"throat", "#fff0b0"}, {"ridge", "#fff0a8"}, {"drum", "#c98f22"}, {"toes", "#d99c24"}, {"web", "#f2cc62"}, {"eyes", "#2fa06a"}, {"mouth", "#d9706a"}, {"rim", "#5a3a10"}, {"lip", "#fff0b0"}}, .clips = {{"KissMe", kissMe()}}}},
    },
    .skeleton = skeleton,
    .jawOpen = JAW,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = {{"bug", {"eye", "#2b2a33", {}, false}}, {"bugEye", {"eye", "#a8342a", {}, false}}, {"bugWing", {"glass", "#8fb4c4", 0.45, false}}, {"leaf", {"eye", "leaf"}}, {"leafUnder", {"eye", "#8a9c4c"}}, {"reed", {"eye", "#8a9a4a"}}, {"leafVein", {"eye", "#c3cf86", {}, false}}, {"lash", {"eye", "rim"}}, {"tongue", {"skin", "#e8707c", {}, false}}},
    .manner = {.tempo = 0.72},
    .gaits = {
      {"walk", {.time = 4.9, .stride = 2.3, .down = 0.68, .lift = {0.34, 0.42}, .flex = {20, 0}, .curl = 30, .tip = 24, .bob = {.much = 0.05, .times = 2, .at = 0.12}, .sway = 0.1, .roll = 3, .bend = 9, .nod = {.much = 0, .times = 2, .at = 0}}},
      {"stalk", {.time = 9, .stride = 1.7, .down = 0.78, .lift = {0.24, 0.28}, .flex = {10, 0}, .curl = 20, .tip = 14, .carry = 0, .bob = {.much = 0.02, .times = 2, .at = 0.1}, .sway = 0.07, .roll = 2, .bend = 8, .nod = {.much = 0, .times = 2, .at = 0}}},
      {"gallop", {.time = HOP.time, .stride = HOP.stride, .down = HOP.down}},
    },
    .clips = clips(),
    .wear = wardrobe(),
    .bare = {"tail"},
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_frog() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::frog());
}
}  // namespace fx
