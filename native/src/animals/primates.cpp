#include "primates.h"

#include <unordered_map>

#include "../core/builder.h"
#include "../core/prims.h"
#include "wear.h"

namespace fx::animals::primates {

using namespace quadruped_clips;

namespace {

/** `n` points round a circle, each made from the cosine and the sine of its angle. */
template <class F> List<Vec3> circle(int n, F at) { return filled(n, [&](int i) { const double q = double(i) / n * PI * 2; return at(cos(q), sin(q)); }); }
const Str& nameOf(int s) { static const Str L = "Left", R = "Right"; return s > 0 ? L : R; }
Str of(int s, const char* bone) { return nameOf(s) + bone; }

}  // namespace

// ---- bones ------------------------------------------------------------------------------------------------------------------------------------------
QuadJoints proportioned(const QuadJoints& q, const Shape& k) {
  const double mz = q.body[1], hipH = q.hind.hip[0] - q.hind.ball[0], shH = q.fore.shoulder[0] - q.fore.ball[0];
  const auto at = [&](double z) { return min(1.0, max(0.0, (z - q.hind.hip[1]) / (q.fore.shoulder[1] - q.hind.hip[1]))); };
  const auto drop = [&](double z) { return lerp((k.legs - 1) * hipH, (k.arms - 1) * shH, at(z)); };
  const auto along = [&](double z) { return mz + (z - mz) * k.trunk; };
  const auto T = [&](const YZ& p) -> YZ { return {p[0] + drop(p[1]), along(p[1])}; };
  const auto limb = [&](const YZ& from, double foot, double f) {
    return [&along, from, foot, f](const YZ& p) -> YZ {
      if (p[0] >= from[0]) return {p[0] + (f - 1) * (from[0] - foot), p[1] + along(from[1]) - from[1]};
      return {foot + (p[0] - foot) * f, (p[1] - from[1]) * (0.5 + 0.5 * f) + along(from[1])};
    };
  };
  const YZ n0 = q.neck[0], n1 = T(n0);
  const auto N = [&](const YZ& p) -> YZ { return {n1[0] + (p[0] - n0[0]) * k.neck, n1[1] + (p[1] - n0[1]) * k.neck}; };
  const YZ h1 = N(q.head);
  const auto H = [&](const YZ& p) -> YZ { return {h1[0] + (p[0] - q.head[0]) * k.head, h1[1] + (p[1] - q.head[1]) * k.head}; };
  const YZ t0 = q.tail[0], t1 = T(t0);
  const auto F = limb(q.fore.shoulder, q.fore.ball[0], k.arms), B = limb(q.hind.hip, q.hind.ball[0], k.legs);
  const auto face = [&](const Pt& p) -> V3 { const YZ h = H({p.y, p.z}); return {p.x * k.head, h[0], h[1]}; };
  const auto &f = q.fore;
  const auto &h = q.hind;
  return {
    .body = T(q.body), .loin = T(q.loin), .hips = T(q.hips), .chest = T(q.chest),
    .neck = mapped(q.neck, N), .head = h1, .jaw = H(q.jaw),
    .tail = mapped(q.tail, [&](const YZ& p) -> YZ { return {t1[0] + (p[0] - t0[0]) * k.tail, t1[1] + (p[1] - t0[1]) * k.tail}; }),
    .fore = {.x = f.x * k.shoulders, .foot = orElse(f.foot, f.x) * (0.4 + 0.6 * k.shoulders), .blade = F(f.blade), .shoulder = F(f.shoulder), .elbow = F(f.elbow), .wrist = F(f.wrist), .ball = F(f.ball)},
    .hind = {.x = h.x * k.wide, .foot = orElse(h.foot, h.x) * k.wide, .hip = B(h.hip), .knee = B(h.knee), .hock = B(h.hock), .ball = B(h.ball)},
    .eye = face(q.eye), .ear = mapped(q.ear, [&](const V3& p) { return face(p); }),
  };
}

Skel primateSkeleton(const QuadJoints& q, const Grip& grip, double head, bool tail) {
  Skel s;
  const auto mid = [](const YZ& p) -> V3 { return {0, p[0], p[1]}; };
  const auto h = [&](double x, double y, double z) -> V3 { return {x * head, q.head[0] + y * head, q.head[1] + z * head}; };
  const List<Str> neck = mapped(q.neck, [](const YZ&, int i) { return "Neck" + std::to_string(i + 1); });
  s.bone("Body", nullptr, mid(q.body)).bone("Loin", "Body", mid(q.loin)).bone("Hips", "Loin", mid(q.hips)).bone("Chest", "Body", mid(q.chest));
  for (size_t i = 0; i < neck.size(); i++) s.bone(neck[i], i ? neck[i - 1] : "Chest", mid(q.neck[i]));
  s.bone("Head", neck.back(), mid(q.head)).bone("Jaw", "Head", mid(q.jaw));
  s.pair("Eye", "Head", q.eye.v()).pair("Lid", "Head", q.eye.v()).pair("Brow", "Head", h(0.02, 0.06, 0.01));
  s.bone("LipUp", "Head", h(0, 0.03, 0.045)).bone("LipLow", "Jaw", h(0, -0.022, 0.045)).bone("Tongue", "Jaw", h(0, -0.012, 0.055)).pair("Ear", "Head", q.ear[0]);
  const List<Str> tails = filled(tail ? static_cast<int>(q.tail.size()) - 1 : 0, [](int i) { return "Tail" + std::to_string(i + 1); });
  for (size_t i = 0; i < tails.size(); i++) s.bone(tails[i], i ? tails[i - 1] : "Hips", mid(q.tail[i]));
  const auto &f = q.fore;
  const auto &b = q.hind;
  const auto along = [](double a, double e, double y, double top, double low) { return lerp(a, e, min(1.0, max(0.0, (top - y) / (top - low)))); };
  const auto fx = [&](const YZ& p) -> V3 { return {along(f.x, *f.foot, p[0], f.shoulder[0], f.ball[0]), p[0], p[1]}; };
  const auto hx = [&](const YZ& p) -> V3 { return {along(b.x, *b.foot, p[0], b.hip[0], b.ball[0]), p[0], p[1]}; };
  const V3 e = fx(f.elbow), w = fx(f.wrist), p = fx(f.ball), a = hx(b.hock), t = hx(b.ball);
  s.pair("Blade", "Chest", {f.x * 0.75, f.blade[0], f.blade[1]}).pair("UpperArm", "Blade", fx(f.shoulder)).pair("Forearm", "UpperArm", e);
  s.pair("Twist", "Forearm", {(e[0] + w[0]) / 2, (e[1] + w[1]) / 2, (e[2] + w[2]) / 2}).pair("Hand", "Twist", w).pair("Paw", "Hand", p);
  const double F = grip.finger, G = grip.toe;
  s.pair("Fingers", "Paw", {p[0], p[1] - 0.004, p[2] + F * 0.48}).pair("Index", "Paw", {p[0] - F * 0.24, p[1] - 0.004, p[2] + F * 0.46});
  s.pair("Thumb", "Hand", {lerp(w[0], p[0], 0.35) - F * 0.2, lerp(w[1], p[1], 0.45), lerp(w[2], p[2], 0.35)});
  s.pair("Thumb2", "Thumb", {lerp(w[0], p[0], 0.35) - F * 0.44, lerp(w[1], p[1], 0.75), lerp(w[2], p[2], 0.35) + F * 0.3});
  s.pair("Thigh", "Hips", hx(b.hip)).pair("Shin", "Thigh", hx(b.knee)).pair("Foot", "Shin", a).pair("Toe", "Foot", t).pair("Toes", "Toe", {t[0], t[1] - 0.004, t[2] + G * 0.45});
  s.pair("BigToe", "Foot", {lerp(a[0], t[0], 0.5) - G * 0.22, t[1], lerp(a[2], t[2], 0.45)});
  s.pair("BigToe2", "BigToe", {lerp(a[0], t[0], 0.5) - G * 0.52, t[1] - 0.004, lerp(a[2], t[2], 0.45) + G * 0.36});
  for (const int sg : {LEFT, RIGHT}) {
    const Str& side = nameOf(sg);
    const Str c = sg > 0 ? "L" : "R";
    s.legs.push_back({.id = "F" + c, .side = sg, .kind = "fore", .bones = {side + "UpperArm", side + "Forearm", side + "Hand"}, .toe = side + "Paw", .blade = side + "Blade", .fold = {1, 0.1}, .axis = {-1, 0, 0}});
    s.legs.push_back({.id = "H" + c, .side = sg, .kind = "hind", .bones = {side + "Thigh", side + "Shin", side + "Foot"}, .toe = side + "Toe", .blade = "", .fold = {1, 0.7}, .axis = {1, 0, 0}});
  }
  s.roles = {.front = {"Chest"}, .back = {"Loin", "Hips"}, .neck = neck, .head = "Head", .jaw = "Jaw", .tail = tails, .ears = {"Ear"}, .eye = "Eye", .lid = "Lid", .wing = {}};
  return s;
}

// ---- the head ---------------------------------------------------------------------------------------------------------------------------------------
V2 MouthOf::arc(double a, double much) const {
  const double c = cos(a), s = sin(a), e = 0.8;
  return {w * much * sign(s) * pow(std::abs(s), e), z0 + 0.004 + (z1 - z0 - 0.012) * much * pow(max(0.0, c), e)};
}
MouthOf mouthOf(const Face& o) {
  const double z0 = 0.074 + 0.014 * (o.mz - 1) * (o.mz > 1 ? 1.4 : 1), z1 = 0.096 + 0.05 * o.mz, w = 0.038 * o.mw, y = -0.002 - 0.004 * o.mh;
  return {.corner = {0, y - 0.001, z0}, .tip = {0, y - 0.004, z1}, .open = 8, .gap = 0.0055, .w = w, .z0 = z0, .z1 = z1};
}

namespace {

/** What lies over the slit goes with the upper lip and what lies under it with the lower one, however near they are to each other: `weigh` knows it for the head and the jaw only. */
void lipped(Kit& k, const V3& corner, const V3& tip) {
  Flesh& f = k.flesh;
  const int U = k.skel.index["LipUp"], D = k.skel.index["LipLow"];
  const double dy = tip[1] - corner[1], dz = tip[2] - corner[2];
  f.weighBy = [&f, corner, U, D, dy, dz](double x, double y, double z, const Forms& list, bool trunkOnly) {
    Weighed r = f.ownWeigh(x, y, z, list, trunkOnly);
    Skin& s = r.skin;
    const double both = double(s[U]) + s[D];
    if (both > 0) s[U] = 0, s[D] = 0, s[(y - corner[1]) * dz - (z - corner[2]) * dy > 0 ? U : D] = float(both);
    return r;
  };
}

}  // namespace

void primateHead(Kit& k, const Face& o) {
  Flesh& f = k.flesh;
  const double hs = o.hs, ex = o.eye[0], ey = o.eye[1], ez = o.eye[2], er = o.eye[3], mt = 0.09 + 0.05 * o.mz, back = o.back;
  const auto h = k.local("Head", hs);
  const auto S = [&](double v) { return v * hs; };
  const MouthOf m = mouthOf(o);
  // the skull: a round vault over a flat face
  f.tube({.part = "head", .bones = {"Head"}, .keys = {
    {h(0, 0.058, 0.066), {S(0.054 * o.wide), S(0.046 * o.high)}},
    {h(0, 0.066, 0.028), {S(0.072 * o.wide), S(0.062 * o.high), S(0.058)}},
    {h(0, 0.056, -0.022), {S(0.063 * o.wide), S(0.056 * o.high), S(0.052)}},
  }, .k = S(0.03), .cap = 0.8});
  if (o.crest > 0.03) f.tube({.part = "crest", .bones = {"Head"}, .keys = {
    {h(0, 0.052 + 0.05 * o.high, 0.048), {S(0.034), S(0.014 + 0.006 * o.crest)}},
    {h(0, 0.052 + 0.052 * o.high + 0.012 * o.crest, 0.0), {S(0.043), S(0.026 + 0.014 * o.crest)}},
    {h(0, 0.044 + 0.034 * o.high, -0.054), {S(0.05), S(0.026 + 0.012 * o.crest)}},
  }, .k = S(0.045)});
  // the muzzle, from the front back as its hair lies, and the jaw under it
  const double yn = 0.018 + 0.004 * o.mh, tight = o.nose == "snout" ? 0.86 : 1;
  f.tube({.part = "muzzle", .bones = {"Head"}, .keys = {
    {h(0, yn - 0.001 - 0.003 * back, mt - 0.012 - 0.007 * back), {S(0.033 * o.mw * tight), S((0.021 - 0.005 * back) * o.mh), S(0.021 * o.mh)}},
    {h(0, yn + 0.002, lerp(0.075, mt, 0.5)), {S(0.037 * o.mw), S(0.026 * o.mh), S(0.024 * o.mh)}},
    {h(0, yn + 0.008, 0.066), {S(0.043 * o.mw), S(0.034 * o.mh), S(0.03 * o.mh)}},
  }, .k = S(0.022), .e = back ? 2 : 2.3, .cap = back ? 1 : 0.7});
  f.tube({.part = "jaw", .bones = {"Jaw"}, .keys = {
    {h(0, -0.021 * o.mh, mt - 0.02), {S(0.026 * o.mw), S(0.0135 * o.mh), S(0.013 * o.chin)}},
    {h(0, -0.019 * o.mh, lerp(0.07, mt, 0.4)), {S(0.032 * o.mw), S(0.017 * o.mh), S(0.016 * o.chin)}},
    {h(0, -0.006, 0.04), {S(0.043 * o.mw), S(0.026), S(0.022)}},
  }, .k = S(0.02), .e = 2.3, .cap = 0.8});
  // lips: two rolls along the arc of the mouth, each on a bone of its own
  struct Lip { const char* bone; double y, r, much; };
  for (const Lip& l : {Lip{"LipUp", 0.0108, 0.0096, 1}, Lip{"LipLow", -0.013, 0.0092, 0.95}})
    f.tube({.part = "lip", .bones = {l.bone}, .keys = mapped(List<double>{-1.35, -1, -0.62, -0.3, 0, 0.3, 0.62, 1, 1.35}, [&](double a) -> TubeKey {
      const V2 p = m.arc(a, l.much);
      return {h(p[0], m.corner[1] + l.y * (0.72 + 0.28 * o.mh) * (1 - 0.3 * std::abs(a) / 1.35), p[1]), S(l.r * (1 - 0.35 * pow(std::abs(a) / 1.35, 2)))};
    }), .k = S(0.007), .side = {0, 1, 0}});
  f.both([&] {
    f.ball({.part = "brow", .bone = "LeftBrow", .at = h(ex * 0.98, ey + er + 0.004 + 0.002 * o.brow, ez - 0.007 + 0.006 * o.brow), .r = {S(0.025 + 0.004 * o.brow), S(0.008 + 0.0035 * o.brow), S(0.013 + 0.004 * o.brow)}, .k = S(0.022), .turn = {0, 18, -10}});
    f.tube({.part = "cheek", .bones = {"Head"}, .keys = {
      {h(0.034 + 0.012 * o.cheek, 0.024, 0.066), {S(0.014 + 0.008 * o.cheek), S(0.024)}},
      {h(0.036 + 0.022 * o.cheek, 0.022, 0.028), {S(0.018 + 0.012 * o.cheek), S(0.036)}},
    }, .k = S(0.026), .side = {1, 0.2, 0.3}});
    // the hollow the eye lies in, the furrow from the nose to the corner of the mouth
    f.dig({.cut = "socket", .at = h(ex, ey, ez + er * 0.72), .r = S(er * 1.02), .k = S(0.008)});
    f.crease({h(0.018 * o.mw, 0.036, lerp(0.08, mt, 0.45)), h(0.036 * o.mw, 0.018, lerp(0.075, mt, 0.3)), h(0.044 * o.mw, -0.004, 0.074)}, S(0.006), S(0.0035));
  });
  // the nose: its bridge, its tip and the nostrils
  const double nz = lerp(mt + 0.005, 0.103 + 0.012 * o.mz, back), ny = yn + lerp(0.017, 0.0215, back) * o.mh;
  f.tube({.part = "nose", .bones = {"Head"}, .keys = {
    {h(0, ny, nz - 0.012), {S(0.009), S(0.008)}},
    {h(0, lerp(ny, ey, 0.55) + 0.003, lerp(nz, 0.1, 0.62)), {S(0.0085), S(0.008)}},
    {h(0, ey + 0.004, ez + 0.006), {S(0.0085), S(0.009)}},
  }, .k = S(0.013)});
  if (back) {
    // a small flat nose where the long upper lip begins, wherever the muzzle has come to
    // (the trunk only: `Flesh.at` keeps the limbs it found the first time it was asked for them, and there are none yet)
    const Opt<Vec3> hit = f.hit(h(0, ny, 0.06), {0, 0, 1}, 2, true);
    const double z = hit ? hit->z : h(0, 0, nz)[2];
    f.ball({.part = "nose", .bone = "Head", .at = {0, h(0, ny + 0.002, 0)[1], z - S(0.004)}, .r = {S(0.017), S(0.0085), S(0.009)}, .k = S(0.008)});
    f.both([&] { f.dig({.cut = "nostril", .at = {S(0.0068), h(0, ny - 0.001, 0)[1], z + S(0.005)}, .r = {S(0.0042), S(0.003), S(0.008)}, .k = S(0.002), .turn = {0, 0, 24}}); });
  } else if (o.nose == "broad") f.both([&] {
    f.ball({.part = "nose", .bone = "Head", .at = h(0.0145, ny - 0.002, nz - 0.006), .r = {S(0.0155), S(0.0125), S(0.0125)}, .k = S(0.007)});
    f.dig({.cut = "nostril", .at = h(0.0135, ny - 0.0045, nz + 0.0045), .r = {S(0.0088), S(0.0062), S(0.009)}, .k = S(0.004), .turn = {0, 14, 24}});
  });
  else {
    const bool wide = o.nose == "wide";
    const double w = wide ? 1.45 : o.nose == "snout" ? 1.05 : 0.95;
    f.ball({.part = "nose", .bone = "Head", .at = h(0, ny, nz - 0.005), .r = {S(0.0125 * w), S(0.0095), S(0.0105)}, .k = S(0.009)});
    f.both([&] { f.dig({.cut = "nostril", .at = h(0.0062 * w, ny - 0.0025, nz + 0.0035), .r = {S(0.0034 * w), S(0.0042), S(0.006)}, .k = S(0.002), .turn = {0, wide ? 34.0 : 8.0, wide ? -18.0 : 20.0}}); });
  }
  const V3 corner = h(m.corner[0], m.corner[1], m.corner[2]), tip = h(m.tip[0], m.tip[1], m.tip[2]);
  f.mouth({.corner = corner, .tip = tip, .open = m.open, .gap = S(m.gap)});
  lipped(k, corner, tip);
}

void primateTeeth(Kit& k, const Face& o, double canine) {
  const auto h = k.local("Head", o.hs);
  const MouthOf m = mouthOf(o);
  constexpr int n = 6;
  for (const int d : {-1, 1}) {
    const Skin skin = k.on(d < 0 ? "Head" : "Jaw");
    const double open = d > 0 ? tan(m.open * DEG) : 0;
    for (const int s : {1, -1}) for (int i = 0; i < n; i++) {
      const V2 p = m.arc((i + 0.5) / n * 1.2 * s, 0.84);
      const double x = p[0], z = p[1], w = o.hs * (i < 2 ? 0.0046 : 0.0042), y = m.corner[1] + (d < 0 ? 0.0065 : -0.0075 - 0.4 * open * (z - m.corner[2]));
      if (i == 2 && canine > 0.6) k.spike("tooth", {h(x, y - d * 0.003, z), h(x, y + d * 0.004 * canine, z + 0.001), h(x, y + d * 0.0095 * canine, z - 0.001)}, w * 1.15, skin, {.tip = 0.2, .cols = 7, .steps = 4});
      else k.bead("tooth", h(x, y, z), {w, o.hs * 0.0066, o.hs * 0.0034}, skin, {.rows = 6, .cols = 10, .warp = [](Vec3& p) {
        const double e = either(pow(pow(std::abs(p.x), 5) + pow(std::abs(p.y), 5) + pow(std::abs(p.z), 3), 0.2), 1);
        p.multiplyScalar(1 / max(0.8, e));
      }, .turn = {0, (i + 0.5) / n * 62 * s, 0}});
    }
    // the gums they stand in
    k.cord("gum", mapped(List<double>{-1.25, -0.8, -0.4, 0, 0.4, 0.8, 1.25}, [&](double a) { const V2 p = m.arc(a, 0.83); return h(p[0], m.corner[1] + (d < 0 ? 0.0125 : -0.014 - 0.4 * open * (p[1] - m.corner[2])), p[1]); }), o.hs * 0.0052, skin, {.cols = 7});
  }
  k.cord("tongue", {h(0, -0.013, 0.05), h(0, -0.0125, lerp(m.corner[2], m.tip[2], 0.3)), h(0, -0.0145, lerp(m.corner[2], m.tip[2], 0.72))}, Girth(o.hs * 0.0045, o.hs * 0.016 * o.mw), k.chain({"Jaw", "Tongue"}), {.cols = 10});
}

void primateEar(Kit& k, const V3& at, const V2& r, double out, const PrimateEarOptions& o) {
  const int R = k.n(8), C = k.n(26);
  const double lobe = o.lobe, cup = o.cup, point = o.point;
  k.sides([&](int s, const Str& side) {
    const Vec3 c(at[0] * s, at[1], at[2]), n = Vec3(sin(out * DEG) * s, 0.05, cos(out * DEG)).normalize();
    Vec3 y = Vec3(0, 1, 0).applyAxisAngle(n, o.lean * DEG * s).addScaledVector(n, 0).normalize(), x = Vec3().crossVectors(y, n).normalize().multiplyScalar(s);
    const Skin skin = k.on(side + "Ear");
    y.addScaledVector(n, -y.dot(n)).normalize();
    // (x runs out from the head, to the rim that stands off it)
    if (x.x * s < 0) x.negate();
    for (const bool inner : {true, false}) k.coat(inner ? "earIn" : "ear", [&](Sink& sink) {
      Floats P((R + 1) * C * 3), H(P.size());
      const Vec3 way = inner ? n : n.clone().negate();
      for (int i = 0; i <= R; i++) for (int j = 0; j < C; j++) {
        const double v = double(i) / R, a = double(j) / C * PI * 2, cx = cos(a), sy = sin(a), w = 1 - lobe * max(0.0, -sy) - 0.12 * point * max(0.0, sy), up = r[1] * (1 + 0.5 * point * pow(max(0.0, sy), 4)), roll = smoothstep(0.72, 1, v), hollow = cup * r[0] * (v * v - 1);
        // a hollow, a fold round it, and the rim that rolls over to the front
        const double fold = 0.13 * r[0] * exp(-pow((v - 0.58) / 0.13, 2)) * smoothstep(-0.9, 0.2, cx), rim = 0.16 * r[0] * sin(roll * PI) * smoothstep(-1.1, -0.2, cx + 0.3 * sy), wide = v * (1 - 0.07 * roll * roll);
        const int g = (i * C + j) * 3;
        c.clone().addScaledVector(x, cx * r[0] * w * wide).addScaledVector(y, sy * up * wide).addScaledVector(n, hollow + (inner ? fold + rim : -0.09 * r[0] * (1 - v * v) - 0.02 * r[0])).toArray(P, g);
        way.toArray(H, g);
      }
      addGrid(sink, R + 1, C, P, [&](int, int) -> const Skin& { return skin; }, {.closed = true, .hint = &H});
    });
  });
}

// ---- hands and feet ---------------------------------------------------------------------------------------------------------------------------------
void hand(Kit& k, const HandOptions& o) {
  Flesh& f = k.flesh;
  const V3 W = k.j("LeftHand"), P = k.j("LeftPaw");
  const double x = P[0], z = P[2], t = o.r * 1.35;
  f.tube({.part = "palm", .bones = {"LeftHand"}, .keys = {
    {{W[0], W[1] + 0.004, W[2]}, {o.wrist, o.wrist * 0.85}},
    {{lerp(W[0], x, 0.5), lerp(W[1], t, 0.5) + 0.001, lerp(W[2], z, 0.5)}, {lerp(o.wrist, o.w, 0.8), t * 1.25}},
    {{x, t + 0.001, z}, {o.w, t * 1.08}},
    {{x, t * 0.96, z + o.len * 0.1}, {o.w * 0.92, t * 0.9}},
  }, .k = 0.012, .side = {1, 0, 0}, .e = 2.5, .cap = 0.6});
  // the ball of the thumb
  const V3 a = k.j("LeftThumb"), b = k.j("LeftThumb2");
  f.tube({.part = "palm", .bones = {"LeftThumb"}, .keys = {
    {{a[0] + o.w * 0.25, a[1], a[2] - o.len * 0.05}, o.r * 1.35},
    {{lerp(a[0], b[0], 0.55), max(o.r * 1.1, lerp(a[1], b[1], 0.55)), lerp(a[2], b[2], 0.55)}, o.r * 1.12},
  }, .k = 0.01, .side = {1, 0, 0}});
}

void digits(Kit& k, const DigitsOptions& o) {
  const auto& [root, base, end, index] = o.bones;
  const V3 at = k.j("Left" + base), A = k.j("Left" + o.big[0]), B = k.j("Left" + o.big[1]);
  const double x0 = at[0], z0 = at[2];
  using Weights = std::initializer_list<std::pair<Str, double>>;
  k.sides([&, &root = root, &base = base, &end = end, &index = index](int s, const Str& side) {
    const auto w = [&](Weights n) { Named<double> on; for (const auto& [b, v] : n) if (v > 0) on.emplace_back(side + b, v); return k.skel.skin(on); };
    /** How thick it is by a list of places along it, a little higher than it is wide. */
    const auto thick = [](const List<double>& th, double R, double f) -> fx::Girth {
      const int n = static_cast<int>(th.size()) - 1;
      const double v = f * n;
      const int a = static_cast<int>(min(double(n - 1), floor(v)));
      const double q = lerp(th[a], th[a + 1], v - a) * R;
      return {q * 0.94, q};
    };
    for (int i = 0; i < 4; i++) {
      constexpr double lens[] = {0.94, 1.06, 1, 0.82}, wides[] = {1, 1.04, 1, 0.9};
      const double u = (i - 1.5) / 1.5, x = x0 + u * o.w * 0.78, l = o.len * lens[i], R = o.r * wides[i], z = z0 - 0.012 * std::abs(u) * (o.w / 0.02), way = u * 0.13;
      const Str& tip = i == 0 && !index.empty() ? index : end;
      const auto pt = [&](double f, double y) { return Vec3(s * (x + way * l * max(0.0, f)), y, z + l * f); };
      const List<Vec3> line{pt(-0.32, R * 1.5), pt(-0.08, R * 1.5), pt(0.16, R * 1.42), pt(0.34, R * 1.3), pt(0.48, R * 1.3), pt(0.62, R * 1.12), pt(0.78, R * 1.06), pt(0.92, R * 0.98), pt(1, R * 0.92)};
      // thick at its joints and thinner between them, and out to a round pad
      const List<double> th{0.95, 1.06, 0.92, 0.94, 1.08, 0.9, 0.96, 0.86, 0.5};
      const List<Skin> skins = mapped(List<double>{-0.32, -0.08, 0.16, 0.34, 0.48, 0.62, 0.78, 0.92, 1}, [&](double f) {
        const double a = smoothstep(-0.2, 0.12, f), b = smoothstep(0.36, 0.6, f);
        return w({{root, 1 - a}, {base, a * (1 - b)}, {tip, a * b}});
      });
      k.coat("finger", [&](Sink& sink) { sweep(sink, line, [&](double f) { return thick(th, R, f); }, [&](const Vec3&, double f) { return skins[toInt(round(f * 8))]; }, {.cols = k.n(9), .caps = true}); });
      k.bead("claw", pt(0.93, R * 1.62), {R * 0.62, R * 0.26, R * 0.85 * o.nail}, w({{tip, 1}}), {.rows = 5, .cols = 8, .turn = {16, 0, 0}});
    }
    // the thumb, or the great toe: set against the others
    const Vec3 a(A[0] * s, A[1], A[2]), b(B[0] * s, B[1], B[2]), d = b.clone().sub(a).normalize();
    const double R = o.r * o.bigR;
    const Vec3 e = b.clone().addScaledVector(d, o.thumb).setY(R * 0.95);
    List<Vec3> line{a.clone().addScaledVector(d, o.thumb * 0.25), a.clone().lerp(b, 0.62), b, b.clone().lerp(e, 0.4), b.clone().lerp(e, 0.78), e};
    const List<double> th{0.98, 0.95, 1.08, 0.94, 0.94, 0.5};
    for (Vec3& p : line) p.y = max(p.y, R);
    k.coat("finger", [&](Sink& sink) { sweep(sink, line, [&](double f) { return thick(th, R, f); }, [&](const Vec3&, double f) { const double v = smoothstep(0.2, 0.55, f); return w({{o.big[0], 1 - v}, {o.big[1], v}}); }, {.cols = k.n(9), .caps = true}); });
    k.bead("claw", line[4].clone().lerp(line[5], 0.5).add(Vec3(0, R * 0.66, 0)), {R * 0.62, R * 0.26, R * 0.8}, w({{o.big[1], 1}}), {.rows = 5, .cols = 8, .turn = {16, atan2(d.x, d.z) / DEG, 0}});
  });
}

void foot(Kit& k, const FootOptions& o) {
  Flesh& f = k.flesh;
  const V3 h = k.j("LeftFoot"), T = k.j("LeftToe"), a = k.j("LeftBigToe"), b = k.j("LeftBigToe2");
  const double hx = h[0], hy = h[1], hz = h[2], x = T[0], z = T[2], t = o.r * 1.45;
  f.tube({.part = "sole", .bones = {"LeftFoot"}, .keys = {
    {{hx, o.heel + 0.002, hz - o.heel * 0.35}, {o.heel * 0.92, o.heel}},
    {{lerp(hx, x, 0.45), lerp(o.heel * 1.15, t, 0.5) + 0.001, lerp(hz, z, 0.45)}, {lerp(o.heel * 0.9, o.w, 0.5), lerp(o.heel * 1.15, t, 0.5)}},
    {{x, t + 0.001, z}, {o.w, t * 1.02}},
    {{x, t * 0.94, z + o.len * 0.1}, {o.w * 0.92, t * 0.86}},
  }, .k = 0.014, .side = {1, 0, 0}, .e = 2.4, .cap = 0.8});
  f.tube({.part = "sole", .bones = {"LeftFoot"}, .keys = {
    {{hx, hy + o.ankle * 1.4, hz}, o.ankle},
    {{lerp(hx, x, 0.3), hy * 0.7 + o.ankle * 0.8, lerp(hz, z, 0.32)}, {o.ankle * 0.95, o.ankle * 0.8}},
  }, .k = 0.016, .side = {1, 0, 0}});
  f.tube({.part = "sole", .bones = {"LeftBigToe"}, .keys = {
    {{a[0] + o.w * 0.3, max(a[1], o.r * 1.3), a[2] - o.len * 0.05}, o.r * 1.4},
    {{lerp(a[0], b[0], 0.6), max(o.r * 1.2, b[1]), lerp(a[2], b[2], 0.6)}, o.r * 1.2},
  }, .k = 0.01, .side = {1, 0, 0}});
}

void arm(Kit& k, const List<V3>& r, const V2& blade) {
  const V3 sh = k.j("LeftUpperArm"), el = k.j("LeftForearm"), wr = k.j("LeftHand");
  const auto on = [](const V3& a, const V3& b, double t, double z = 0) -> V3 { return {lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t) + z}; };
  k.flesh.tube({.part = "arm", .bones = {"LeftBlade", "LeftUpperArm", "LeftForearm", "LeftTwist", "LeftHand"}, .keys = {
    {{sh[0] * 0.72, sh[1] + blade[0], sh[2] + blade[1]}, r[0]},
    {{sh[0], sh[1], sh[2] + blade[1] * 0.35}, r[1]},
    {on(sh, el, 0.5), r[2]},
    {on(sh, el, 1, 0.003), r[3]},
    {on(el, wr, 0.34, 0.002), r[4]},
    {on(el, wr, 0.94), r[5]},
  }, .k = 0.02, .side = {1, 0, 0}});
}
void leg(Kit& k, const List<V3>& r, const V2& hip) {
  const V3 hp = k.j("LeftThigh"), kn = k.j("LeftShin"), an = k.j("LeftFoot");
  k.flesh.tube({.part = "leg", .bones = {"LeftThigh", "LeftShin", "LeftFoot"}, .keys = {
    {{hp[0] * 0.82, hp[1] + hip[0], hp[2] + hip[1]}, r[0]},
    {{lerp(hp[0], kn[0], 0.5), lerp(hp[1], kn[1], 0.5), lerp(hp[2], kn[2], 0.5) - 0.008}, r[1]},
    {{kn[0], kn[1], kn[2] - 0.008}, r[2]},
    {{lerp(kn[0], an[0], 0.36), lerp(kn[1], an[1], 0.36), lerp(kn[2], an[2], 0.36) - 0.004}, r[3]},
    {{an[0], an[1] + r[4][0] * 1.7, an[2] + 0.002}, r[4]},
  }, .k = 0.02, .side = {1, 0, 0}});
}

const Places& places(const Traits& t, Skel (*make)(const Traits& t), Face (*face)(const Traits& t)) {
  return t.kept.get<Places>([&] {
    Skel s = make(t);
    const Face o = face(t);
    const V3 c = s.j("Head");
    return Places{.hs = o.hs, .face = o, .h = {c, o.hs}, .skel = std::move(s)};
  });
}

// ---- how they move ----------------------------------------------------------------------------------------------------------------------------------
namespace {

/** What a clip has to know of the body it is for: points of the trunk's skin, how its hands are made, and places of its face as it stands. */
struct Memo {
  struct Point { Vec3 at; List<std::pair<int, double>> bones; };
  List<Point> skin;
  bool knuckles = false;
  double finger = 0, ext = 0, bend = 0, slope = 0, arm = 0;
  Vec3 mouth, eyes, crown, chin, breast;
};
const Memo& memo(const APose& p) { return *p.skel.kept.find<Memo>(); }
const Vec3& joint(const APose& p, int s, const char* bone) { return p.skel.where(of(s, bone)); }

/** The hands that the clip being posed has posed itself, the left and the right one: what is left is held by `finish`. (A clip is posed from end to end before another one begins, and each starts with none.) */
thread_local bool held[2];

}  // namespace

void remember(Kit& k, const BodyOptions& o) {
  const FleshMesh& m = *k.skinMesh;
  const Skel& s = k.skel;
  const auto h = k.local("Head", o.face.hs);
  const MouthOf mo = mouthOf(o.face);
  const auto j = [&](const char* n) { return v3(s.j(n)); };
  std::unordered_set<int> trunk;
  for (const Str& n : listOf<Str>("Body", "Loin", "Hips", "Chest", s.roles.neck, "Head", "Jaw")) trunk.insert(s.index[n]);
  List<int> own;
  for (int i = 0; i < static_cast<int>(m.form.size()); i++) if (trunk.count(m.si[i * 4])) own.push_back(i);
  const int step = max(1, static_cast<int>(own.size()) / 260);
  const Vec3 fore = j("LeftHand").sub(j("LeftForearm")), palm = j("LeftPaw").sub(j("LeftHand"));
  const double a = atan2(-palm.y, palm.z) / DEG;
  const V3 C = s.j("Chest"), H = s.j("Hips");
  const Opt<Vec3> breast = k.flesh.hit({0, C[1] - 0.03, C[2] + 0.05}, {0, -1, 0.15}, 2, true);
  List<Memo::Point> skin;
  for (size_t i = 0; i < own.size(); i += step) {
    const int q = own[i];
    Memo::Point p{Vec3(m.pos[q * 3], m.pos[q * 3 + 1], m.pos[q * 3 + 2]), {}};
    for (int e = 0; e < 4; e++) if (m.sw[q * 4 + e] > 0) p.bones.emplace_back(m.si[q * 4 + e], m.sw[q * 4 + e]);
    skin.push_back(std::move(p));
  }
  s.kept.set(Memo{
    .skin = std::move(skin), .knuckles = o.knuckles, .finger = o.finger, .ext = a, .bend = atan2(-fore.y, fore.z) / DEG - a, .slope = atan2(C[1] - H[1], C[2] - H[2]) / DEG,
    .arm = j("LeftUpperArm").distanceTo(j("LeftForearm")) + fore.length() + palm.length(),
    .mouth = v3(h(0, mo.corner[1], mo.tip[2] + 0.004)), .eyes = v3(h(0, o.face.eye[1], o.face.eye[2] + 0.02)), .crown = v3(h(0, 0.125 * o.face.high, 0.03)), .chin = v3(h(0, -0.035 * o.face.mh, mo.tip[2] - 0.03)),
    .breast = breast ? *breast : Vec3(0, C[1] - 0.1, C[2]),
  });
}

void grasp(APose& p, int s, const Grasp& o) {
  const double c = orElse(o.curl, 30), t = orElse(o.thumb, 20), roll = orElse(o.roll, 0);
  held[s > 0 ? 0 : 1] = true;
  if (roll) p.turns.set(of(s, "Twist"), Quat().setFromAxisAngle(joint(p, s, "Hand").clone().sub(joint(p, s, "Forearm")).normalize(), -roll * DEG * s));
  p.turn(of(s, "Fingers"), c).turn(of(s, "Index"), orElse(o.index, c)).turn(of(s, "Thumb"), t * 0.5, -t * 0.9 * -s, 0).turn(of(s, "Thumb2"), t * 0.5, t * 0.8 * s, 0);
}

Frame::Frame(APose& p, const ClipContext& a) : p(p), a(a) {
  const Skel& s = p.skel;
  Quat t;
  for (int i = 0; i < static_cast<int>(s.names.size()); i++) {
    const Quat* turned = p.turns.get(s.names[i]);
    Quat own = turned ? *turned : Quat();
    const int up = s.parent[i];
    if (up < 0) {
      own.premultiply(t.setFromAxisAngle(Vec3(0, 0, 1), p.roll * DEG)).premultiply(t.setFromAxisAngle(Vec3(1, 0, 0), -p.up * DEG)).premultiply(t.setFromAxisAngle(Vec3(0, 1, 0), p.left * DEG));
      q.push_back(own);
      o.push_back(s.at[i].clone().add(Vec3(p.x, p.y, p.z).multiplyScalar(a.L)));
    } else {
      q.push_back(q[up].clone().multiply(own));
      o.push_back(s.at[i].clone().sub(s.at[up]).applyQuaternion(q[up]).add(o[up]));
    }
  }
}
Vec3 Frame::at(int bone, const Vec3& place) const { return place.clone().sub(p.skel.at[bone]).applyQuaternion(q[bone]).add(o[bone]); }
Vec3 Frame::at(std::string_view bone, const Pt& place) const { const int i = p.skel.index[bone]; return place ? at(i, v3(place)) : o[i]; }
Vec3 Frame::way(std::string_view bone, const V3& d) const { return Vec3(d).applyQuaternion(q[p.skel.index[bone]]); }
const Quat& Frame::turned(std::string_view bone) const { return q[p.skel.index[bone]]; }
double Frame::lowest() const {
  double low = INF;
  for (const Memo::Point& b : memo(p).skin) {
    double y = 0;
    for (const auto& [i, w] : b.bones) y += w * at(i, b.at).y;
    low = min(low, y);
  }
  return std::isfinite(low) ? low : 0;
}
Vec3 Frame::face(std::string_view of, double x, double y, double z) const {
  const Memo& M = memo(p);
  const Vec3& m = of == "mouth" ? M.mouth : of == "eyes" ? M.eyes : of == "crown" ? M.crown : M.chin;
  return at(of == "chin" ? "Jaw" : "Head", {m.x + x, m.y + y, m.z + z});
}
Vec3 Frame::breast(double x, double y, double z) const { const Vec3& m = memo(p).breast; return at("Chest", {m.x + x, m.y - z, m.z + y}); }
const Frame& Frame::hand(int s, const Vec3& to, const Reach& w) const {
  const Str id = s > 0 ? "FL" : "FR";
  const Memo& m = memo(p);
  const Vec3& r = joint(p, s, "Paw");
  const LegPose& P = p.legs[id];
  const double L = a.L, k = orElse(w.k, 1), f = smoothstep(0, 0.35, k), e = smoothstep(0, 1, k), roll = orElse(w.roll, 0), flat = m.knuckles ? 88 : 0;
  const double x = lerp(r.x + P.out * s * L, to.x, e), y = lerp(r.y + P.up * L, to.y, e) + 0.05 * L * sin(PI * e), z = lerp(r.z + P.ahead * L, to.z, e);
  p.leg(id, {
    .out = (x - r.x) * s / L, .up = (y - r.y) / L, .ahead = (z - r.z) / L, .flat = 1 - f, .curl = (m.ext + orElse(w.base, 15)) * f,
    .flex = orElse(w.flex, -m.bend * min(1.0, std::abs(roll) / 60)) * e, .splay = lerp(P.splay, orElse(w.splay, 14), e), .free = 0,
  });
  if (k > 0.02) grasp(p, s, {.roll = roll * e, .base = w.base, .curl = lerp(flat, orElse(w.curl, 30), f), .index = lerp(flat, orElse(w.index, orElse(w.curl, 30)), f), .thumb = orElse(w.thumb, 20) * f});
  return *this;
}
const Frame& Frame::foot(int s, const Vec3& to, const Step& w) const {
  const Vec3& r = joint(p, s, "Toe");
  const double L = a.L, g = w.grip;
  p.leg(s > 0 ? "HL" : "HR", {.out = (to.x - r.x) * s / L, .up = (to.y - r.y) / L, .ahead = (to.z - r.z) / L, .flat = w.flat, .tip = w.tip, .splay = w.splay, .toe = w.toe});
  p.turn(of(s, "Toes"), 44 * g).turn(of(s, "BigToe2"), 30 * g, 20 * g * s);
  return *this;
}
const Frame& Frame::raise(int s, const V3& d, double far, Reach w) const {
  w.roll = orElse(w.roll, 60), w.base = orElse(w.base, 6), w.curl = orElse(w.curl, 24);
  return hand(s, at(of(s, "UpperArm")).add(Vec3(d[0] * s, d[1], d[2]).normalize().multiplyScalar(memo(p).arm * far)), w);
}
Vec3 Frame::knee(int s) const {
  const LegPose& g = p.legs[s > 0 ? "HL" : "HR"];
  const auto J = [&](const char* b) -> const Vec3& { return joint(p, s, b); };
  Vec3 hip = at(of(s, "Thigh"));
  const Vec3& t = J("Toe");
  const double F = J("Foot").distanceTo(t);
  const Vec3 d = Vec3(t.x + g.out * s * a.L, t.y + g.up * a.L + 0.01, t.z + g.ahead * a.L - F).sub(hip);
  const double l1 = J("Thigh").distanceTo(J("Shin")), l2 = J("Shin").distanceTo(J("Foot")), l = min(d.length(), (l1 + l2) * 0.999);
  const Vec3 u = d.clone().normalize();
  const double x = (l1 * l1 - l2 * l2 + l * l) / (2 * l), h = sqrt(max(0.0, l1 * l1 - x * x));
  Vec3 v = Vec3(0, 1, 0.6).applyAxisAngle(u, -g.splay * s * DEG);
  v.addScaledVector(u, -v.dot(u)).normalize();
  return hip.addScaledVector(u, x).addScaledVector(v, h);
}

void arms(APose& p, double k, const List<double>& l, const List<double>& r, double out, double outR, const Grasp& g, const Grasp& gr) {
  const Memo& m = memo(p);
  const auto set = [&](int s, const List<double>& j, double o, Grasp h) {
    p.leg(s > 0 ? "FL" : "FR", {.splay = o, .free = k, .joints = {j[0], j[1], j.size() > 2 ? j[2] : 0, -(m.ext + (j.size() > 3 ? j[3] : 20))}});
    if (k <= 0.02) return;
    h.roll = orElse(h.roll, 0) * k, h.curl = lerp(m.knuckles ? 88 : 0, orElse(h.curl, 35), k);
    grasp(p, s, h);
  };
  set(LEFT, l, out, g);
  set(RIGHT, r, outR, gr);
}
void face(APose& p, const Look& o) {
  if (o.brow) p.both("Brow", -o.brow);
  if (o.frown) { const double f = o.frown * (memo(p).knuckles ? 0.45 : 1); p.both("Brow", f * 0.8, -f * 0.4, -f); }
  if (o.up) p.turn("LipUp", -o.up);
  if (o.low) p.turn("LipLow", o.low);
  if (o.pout) for (const char* b : {"LipUp", "LipLow"}) p.scales.set(b, {1 - 0.22 * o.pout, 1, 1 + 0.32 * o.pout});
}

namespace {

/** The trunk let down (or lifted) until its lowest place is on the ground, `k` of the way, and never further. */
void settle(APose& p, const ClipContext& a, double k = 1, double sink = 0.02) {
  const double y = -Frame(p, a).lowest() / a.L - sink;
  p.y += max(k * y, y);
}

/** What every clip of a primate ends with: soles on the ground, a hand on its knuckles or its palm, fingers that hang loose in the air, lips that meet, and no limb asked further than it is long. */
void finish(APose& p, const ClipContext& a, bool clamp = true) {
  const Memo& m = memo(p);
  const double L = a.L;
  for (const LegDef& l : p.skel.legs) {
    LegPose& g = p.legs[l.id];
    const int s = l.side;
    if (l.kind == "hind") {
      g.lay = max(g.lay, (1 - smoothstep(4, 30, g.tip)) * smoothstep(-50, -20, g.tip) * lerp(smoothstep(-0.1, 0.2, g.ahead), 1, g.flat));
      const double air = 1 - g.flat * (1 - g.free);
      if (air > 0.01) p.turn(of(s, "Toes"), 28 * air).turn(of(s, "BigToe2"), 16 * air, 10 * air * s);
      else if (g.tip > 1) p.turn(of(s, "Toes"), -g.tip * 0.75);
      continue;
    }
    const double on = g.flat * (1 - g.free) * (1 - g.lay);
    if (m.knuckles && on > 0.001) g.up += on * (m.finger * 0.46 - 0.004) / L, g.tip = g.tip * (1 - 0.75 * on) + 90 * on, g.flex -= m.bend * on;
    if (held[s > 0 ? 0 : 1]) continue;
    const double c = m.knuckles ? 88 * on + 56 * (1 - on) : 38 * (1 - on) - 0.5 * g.tip * on;
    // (near the ground it only begins to hang: a hand does not snap off it as a paw does)
    g.curl += (m.ext + (m.knuckles ? 34 : 6)) * (1 - on) * (g.free || m.knuckles ? 1 : lerp(0.4, 1, smoothstep(0.2, 0.7, g.up)));
    if (g.free) g.joints.resize(3, 0), g.joints.push_back(-(m.ext + 18));
    p.turn(of(s, "Fingers"), c).turn(of(s, "Index"), c).turn(of(s, "Thumb"), 0, 14 * s * (1 - on * (m.knuckles ? 0 : 1)));
  }
  p.turn("LipUp", 1.6).turn("LipLow", -1.6);
  if (!clamp || p.muzzle || p.lie > 0) return;
  const Frame f(p, a);
  const Skel& s = p.skel;
  for (const LegDef& l : s.legs) {
    LegPose& g = p.legs[l.id];
    if (g.free >= 1) continue;
    const List<Vec3> js = mapped(listOf<Str>(l.bones, l.toe), [&](const Str& n) { return s.where(n); });
    double all = 0;
    for (size_t i = 1; i < js.size(); i++) all += js[i].distanceTo(js[i - 1]);
    const double most = (l.kind == "hind" ? 0.95 : 0.97) * all;
    const Vec3 hang = f.at(l.bones[0]), &r = js.back();
    Vec3 to = Vec3(r.x + g.out * l.side * L, r.y + g.up * L, r.z + g.ahead * L).sub(hang);
    const double far = to.length();
    if (far <= most) continue;
    to.multiplyScalar(most / far).add(hang);
    g.out = (to.x - r.x) * l.side / L, g.up = (to.y - r.y) / L, g.ahead = (to.z - r.z) / L, g.flat *= 1 - smoothstep(1, 1.2, far / most);
  }
}
AnimalClip own(const Str& label, const ClipKind& kind, const ClipLength& length, bool loop, ClipFn fn, const ClipMore& more) {
  return clipOf(label, kind, length, loop, [does = std::move(fn)](APose& p, double t, double u, const ClipContext& a) {
    held[0] = held[1] = false;
    does(p, t, u, a);
    finish(p, a);
  }, more);
}

}  // namespace

void seated(APose& p, const ClipContext& a, double k, const Seat& o) {
  const Memo& m = memo(p);
  const auto J = [&](const char* n) -> const Vec3& { return p.skel.where(n); };
  const double up = o.up - m.slope, most = J("LeftThigh").distanceTo(J("LeftShin")) + J("LeftShin").distanceTo(J("LeftFoot")), foot = J("LeftFoot").distanceTo(J("LeftToe"));
  p.up += up * k;
  p.spine({.arch = 16 * k});
  p.hips(16 * k);
  p.neck({.up = -0.42 * up * k});
  p.leg("H", {.out = 0.1 * k, .lay = k, .splay = o.wide * k, .toe = 14 * k});
  const Vec3 hip = Frame(p, a).at("LeftThigh"), &toe = J("LeftToe");
  p.z += (toe.z - foot - o.near * most - hip.z) / a.L * k;
  settle(p, a, k);
}

namespace {

/** Its hands on its knees as it sits, `k` of the way from the ground, the right one `kr`. */
void kneed(APose& p, const ClipContext& a, double k = 1, double kr = 1) {
  const Frame f(p, a);
  const double F = memo(p).finger, arm = memo(p).arm;
  for (const int s : {LEFT, RIGHT}) {
    const double v = s > 0 ? k : kr;
    if (v <= 0) continue;
    // (an arm too long to lie on the knee without its elbow sticking out behind hangs down over it)
    const Vec3 n = f.knee(s), sh = f.at(of(s, "UpperArm"));
    const auto at = [&](double d) { return n.clone().add(Vec3(-s * 0.1 * F, F * (0.3 - 1.5 * d), F * (0.55 + 0.9 * d))); };
    double d = 0;
    while (d < 1.6 && at(d).distanceTo(sh) < 0.8 * arm) d += 0.1;
    Vec3 to = at(d);
    to.y = max(to.y, F * 0.5);
    f.hand(s, to, {.k = v, .base = 12 + 20 * min(1.0, d), .curl = 26, .splay = 10});
  }
}
/** Sitting and at peace: the back rounds and stretches with its breath and the head goes slowly from side to side. */
void lounge(APose& p, double u, const ClipContext& a) {
  carried(p, a);
  p.spine({.arch = 1.6 * wave(u * 2), .left = 3.5 * wave(u)}).roll += 1.6 * wave(u);
  p.neck({.left = 12 * wave(u + 0.05)});
  seated(p, a, 1);
  p.level(0.9).head({.left = 10 * wave(u), .tilt = 6 * wave(u + 0.3)});
}
/** The arms hanging as the trunk stands, whichever way it leans: `l` and `r` add to them. */
void hang(APose& p, const ClipContext& a, double k, const List<double>& l = {0, 0, 0, 0}, const List<double>& r = {0, 0, 0, 0}, double out = 8, double outR = 8, const Grasp& g = {}) {
  const Vec3 f = Frame(p, a).way("Chest", {0, -1, 0});
  const double down = -atan2(f.z, -f.y) / DEG;
  const auto add = [&](const List<double>& x) { return mapped(List<double>{down + 8, 26, 6, 22}, [&](double b, int i) { return b + (i < static_cast<int>(x.size()) ? x[i] : 0); }); };
  arms(p, k, add(l), add(r), out, outR, g, g);
}
/** Something said out loud: the lips pushed out for an "ooh", drawn back for an "aah"; `k` how loud. */
void hoot(APose& p, double ooh, double aah) {
  p.jaw(7 * ooh + 30 * aah);
  face(p, {.brow = 5 * ooh + 7 * aah, .up = 5 * aah, .low = 6 * aah, .pout = ooh});
}

}  // namespace

void upright(APose& p, const ClipContext& a, double k, const Stance& o) {
  const Memo& m = memo(p);
  const auto J = [&](const char* n) -> const Vec3& { return p.skel.where(n); };
  const Vec3 &hip = J("LeftThigh"), &an = J("LeftFoot"), &bt = J("LeftToe");
  const double most = hip.distanceTo(J("LeftShin")) + J("LeftShin").distanceTo(an), up = 80 - m.slope + o.lean;
  p.up += up * k;
  p.spine({.arch = 14 * k});
  p.hips(10 * k);
  p.neck({.up = -0.45 * up * k});
  p.tail({.up = 46 * k, .curl = 20 * k});
  const Vec3 now = Frame(p, a).at("LeftThigh");
  const double y = lerp(hip.y, an.y + 0.955 * most, k) - o.bend * a.L * k, z = lerp(hip.z, lerp(an.z, bt.z, 0.42), k) + o.ahead * a.L * k;
  p.y += (y - now.y) / a.L;
  p.z += (z - now.z) / a.L;
  p.shift("H", {.out = 0.06 * k, .toe = 12 * k});
  if (o.arms) hang(p, a, smoothstep(0.12, 0.55, k));
}

const Named<Gait>& PRIMATE_GAITS() {
  static const Named<Gait> all{
    {"walk", {.time = 1.2, .stride = 1.45, .down = 0.64, .lift = {0.15, 0.13}, .flex = {40, 8}, .curl = 30, .tip = 26, .bob = {.much = 0.018, .times = 2, .at = 0.12}, .sway = 0.045, .roll = 3, .bend = 7, .nod = {.much = 3, .times = 2, .at = 0.05}}},
    {"trot", {.time = 0.78, .stride = 2, .down = 0.44, .flex = {50, 14}, .curl = 40, .tip = 28}},
    {"canter", {.time = 0.56, .stride = 2.6, .flex = {55, 20}, .curl = 40, .tip = 30}},
    {"gallop", {.time = 0.52, .stride = 3.6, .down = 0.24, .beats = {{"HL", 0}, {"HR", 0.06}, {"FR", 0.46}, {"FL", 0.53}}, .flex = {50, 26}, .curl = 45, .tip = 30, .bob = {.much = 0.1, .times = 1, .at = 0.88}, .pitch = {.much = 10, .at = 0.14}, .arch = {.much = 24, .at = 0.93}}},
    {"upright", {.time = 1.05, .stride = 1, .down = 0.62, .beats = {{"HL", 0}, {"HR", 0.5}, {"FL", 0.5}, {"FR", 0}}, .lift = 0.15, .flex = {0, 6}, .curl = 20, .tip = 22, .bob = {.much = 0.025, .times = 2, .at = 0.3}, .sway = 0.07, .roll = 4.5, .bend = 3}},
  };
  return all;
}

Vec3 track(double t, const List<std::pair<double, Vec3>>& k) {
  const auto by = [&](double Vec3::*axis) { return keys(t, mapped(k, [&](const std::pair<double, Vec3>& e) -> V2 { return {e.first, e.second.*axis}; })); };
  return Vec3(by(&Vec3::x), by(&Vec3::y), by(&Vec3::z));
}

namespace {

/** A place on the ground beside its foot where a hand gets at what lies there. */
Vec3 ground(const APose& p, int s, const ClipContext& a) {
  const Vec3& r = joint(p, s, "Toe");
  return Vec3(r.x + s * 0.2 * a.L, memo(p).finger * 0.35, r.z + 0.16 * a.L);
}
/** On its belly, `k` of the way: the knees drawn up beside it, the hands before the breast. */
void prone(APose& p, const ClipContext& a, double k) {
  const double d = smoothstep(0, 1, k), x = p.skel.where("LeftPaw").x;
  p.up += max(0.0, 22 - memo(p).slope) * 0.6 * d;
  p.leg("H", {.out = 0.1 * d, .ahead = 0.46 * d, .lay = d, .splay = 84 * d, .toe = 30 * d});
  // (the elbows well out: the longer the arms, the deeper they would be in the ground)
  p.leg("F", {.out = -0.7 * x * d / a.L, .ahead = 0.46 * d, .lay = d, .splay = 74 * d});
  p.neck({.up = -8 * d});
  settle(p, a, d);
}
/** From its belly over on its right side with its knees drawn up, `k` of the way, an arm under its head. */
void curled(APose& p, const ClipContext& a, double k) {
  const double F = memo(p).finger;
  p.y = 0;
  p.roll += 82 * k;
  p.spine({.arch = 26 * k, .left = -8 * k});
  p.hips(14 * k);
  p.neck({.up = -20 * k, .left = -(memo(p).knuckles ? 20.0 : 8.0) * k}).head({.up = -10 * k, .tilt = -6 * k});
  // (it lies on its arm and on its thigh, which are thicker than the trunk there)
  settle(p, a, 1, 0.02 - 0.12 * k - 0.55 * k * (1 - k));
  const double f = smoothstep(0.05, 0.9, k);
  const Frame w(p, a);
  Vec3 c = w.face("mouth", -F * 0.5, -F * 0.2, -F * 0.3), b = w.breast(0, 0, F * 1.6);
  const Vec3 sh = w.at("LeftUpperArm");
  c.y = max(F * 0.3, c.y);
  b.setY(F * 0.45).sub(sh).clampLength(0, 0.74 * memo(p).arm).add(sh);
  w.hand(RIGHT, c, {.k = k, .roll = 130, .base = 6, .curl = 22, .splay = 0}).hand(LEFT, b, {.k = k, .roll = 0, .base = 10, .curl = 30, .splay = 30});
  p.leg("HR", {.splay = lerp(84, 4, f), .free = f, .joints = {74, -50, 20, 0}}).leg("HL", {.splay = lerp(84, -12, f), .free = f, .joints = {58, -44, 20, 0}});
  p.tail({.curl = -20 * k, .sweep = 50 * k});
}
/** Sitting at its food: a hand takes it from the ground while the other one is at the mouth, `t` of four seconds, `k` of the way from standing. */
void dine(APose& p, const ClipContext& a, double t, double k) {
  const auto m = [](double v) { return keys(mod(mod(v, 4) + 4, 4), {{0, 0}, {0.45, 0}, {1.15, 1}, {1.75, 1}, {2.5, 0}, {4, 0}}); };
  const double l = m(t), r = m(t + 2), low = 1 - max(l, r), side = r - l;
  carried(p, a);
  p.spine({.arch = 8 * low * k, .left = 5 * side * k});
  p.neck({.up = -8 * low * k, .left = -5 * side * k});
  seated(p, a, k, {.up = 74 - 10 * low});
  p.level(lerp(0.9, 0.7, low) * k).head({.up = (-20 * low + 2) * k, .left = -6 * side * low * k});
  const Frame f(p, a);
  const double F = memo(p).finger;
  for (const int s : {LEFT, RIGHT}) {
    const double v = s > 0 ? l : r;
    f.hand(s, track(v, {{0, ground(p, s, a)}, {0.5, f.face("chin", s * 0.09, -0.14, 0.14)}, {1, f.face("mouth", s * 0.012, -F * 0.28, F * 0.25)}}), {.k = k, .roll = 20 + 110 * v, .base = 26, .curl = 60 - 14 * v, .index = 44, .thumb = 46, .splay = 22});
  }
  p.jaw((3 + 5 * max(0.0, wave(t * 2.5))) * k + 10 * k * max(hold(t, 0.9, 1.1, 1.2, 1.35), hold(mod(t + 2, 4), 0.9, 1.1, 1.2, 1.35)));
  face(p, {.pout = 0.35 * k * (0.5 + 0.5 * wave(t * 1.25))});
  p.look(0, -8 * low * k);
}

using A = ClipContext;

/** How they rest and eat. */
OwnClips restClips() {
  return {
    {"SitDown", own("Sit down", "rest", 1.2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = keys(t, {{0, 0}, {0.85, 1.03}, {1.2, 1}});
      seated(p, a, max(0.0, k));
      p.level(0.9);
      kneed(p, a, ramp(t, 0.45, 1.05), ramp(t, 0.55, 1.15));
    }, {.into = "Sit"})},
    {"Sit", own("Sit, hands on its knees", "rest", 6, true, [](APose& p, double t, double u, const A& a) {
      lounge(p, u, a);
      kneed(p, a);
      p.ears({.turn = 10 * hold(t, 2, 2.2, 2.8, 3.1)}, 'L');
      p.look(8 * hold(t, 1.1, 1.25, 2.2, 2.4) - 9 * hold(t, 3.6, 3.75, 4.7, 4.9));
      face(p, {.brow = 5 * hold(t, 3.6, 3.75, 4.5, 4.9)});
      p.blink(blinks(t, 0.8, 2.5, 5.1));
    }, {})},
    {"StandUp", own("Get up from sitting", "rest", 1, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      seated(p, a, max(0.0, keys(t, {{0, 1}, {0.15, 1.02}, {0.8, -0.02}, {1, 0}})));
      p.level(0.9);
      kneed(p, a, 1 - ramp(t, 0.05, 0.6), 1 - ramp(t, 0, 0.5));
    }, {.into = "Idle"})},
    {"LieDown", own("Lie down", "rest", 1.8, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      prone(p, a, ramp(t, 0.15, 1.6));
      p.y -= 0.12 * hold(t, 0, 0.5, 0.6, 1.2);
      p.level(0.6);
    }, {.into = "Lie"})},
    {"Lie", own("Lie on its belly", "rest", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      prone(p, a, 1);
      p.breathe(u * 2, 1.1);
      p.neck({.up = 3 * wave(u + 0.3), .left = 12 * wave(u)}).level(0.7).head({.left = 9 * wave(u), .tilt = 5 * wave(u + 0.2)});
      p.tail({.sweep = 24, .wave = 4, .at = u});
      p.look(9 * hold(t, 0.9, 1.05, 2, 2.2) - 9 * hold(t, 3.8, 3.95, 4.8, 5));
      p.blink(blinks(t, 0.7, 2.9, 4.9));
    }, {})},
    {"FallAsleep", own("Roll over and fall asleep", "rest", 2.8, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      prone(p, a, 1);
      const double k = ramp(t, 0.5, 2.3);
      p.level(0.7 * (1 - k));
      curled(p, a, k);
      p.blink(keys(t, {{0, 0}, {0.6, 0.7}, {1, 0.3}, {1.9, 1}}));
    }, {.into = "Sleep"})},
    {"Sleep", own("Asleep on its side", "rest", 5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      prone(p, a, 1);
      curled(p, a, 1);
      p.spine({.arch = 2.4 * wave(u)}).neck({.up = 1.5 * wave(u)});
      p.scales.set("Chest", {1 + 0.012 * wave(u), 1 + 0.012 * wave(u), 1});
      p.blink(1);
      face(p, {.pout = 0.25 + 0.2 * wave(u + 0.25)});
      p.turn("LeftFingers", 14 * hold(t, 2.6, 2.7, 2.75, 3)).turn("LeftIndex", 10 * hold(t, 2.7, 2.8, 2.85, 3.1));
    }, {})},
    {"GetUp", own("Get up", "rest", 1.5, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      prone(p, a, 1 - ramp(t, 0.1, 1.3));
      p.up += 6 * hold(t, 0.2, 0.6, 0.7, 1.3);
      p.level(0.6);
    }, {.into = "Idle"})},

    {"EatStart", own("Sit down to eat", "eat", 1.1, false, [](APose& p, double t, double, const A& a) { dine(p, a, 0, ramp(t, 0, 1.1)); }, {.into = "Eat"})},
    {"Eat", own("Eat with its hands", "eat", 4, true, [](APose& p, double t, double u, const A& a) {
      dine(p, a, t, 1);
      p.head({.tilt = 3 * wave(u)});
      p.blink(blinks(t, 0.5, 2.6));
    }, {})},
    {"EatEnd", own("Up again from eating", "eat", 1.1, false, [](APose& p, double t, double, const A& a) { dine(p, a, 0, 1 - ramp(t, 0, 1.1)); }, {.into = "Idle"})},
    {"Drink", own("Drink out of its hand", "eat", 3, true, [](APose& p, double t, double, const A& a) {
      const double k = keys(t, {{0, 0}, {0.45, 0}, {1.1, 1}, {2, 1}, {2.7, 0}, {3, 0}});
      carried(p, a);
      p.spine({.arch = 10 - 12 * k});
      p.neck({.up = -10 + 16 * k});
      seated(p, a, 1, {.up = 56 + 12 * k});
      p.level(0.55).head({.up = -26 + 30 * k + 2 * wave(t * 4) * k});
      const Frame f(p, a);
      const double F = memo(p).finger;
      kneed(p, a, 0, 1);
      f.hand(LEFT, track(k, {{0, ground(p, LEFT, a)}, {0.55, f.face("chin", 0.05, -0.12, 0.16)}, {1, f.face("mouth", 0.012, -0.02 - F * 0.1, 0.012)}}), {.roll = 40 + 120 * k, .base = 12, .curl = 34 - 10 * k, .thumb = 26, .splay = 26});
      p.jaw(7 * k);
      face(p, {.pout = 0.7 * k});
      p.look(0, -8 * (1 - k));
      p.blink(0.5 * k);
    }, {})},
    {"Sniff", own("Sniff the ground", "eat", 3, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.up -= 14;
      p.y -= 0.2;
      p.shift("F", {.out = 0.05, .ahead = 0.12});
      p.shift("FL", {.ahead = 0.1});
      p.neck({.up = -34, .left = 14 * wave(u)}).head({.up = -8 + 2.5 * wave(t * 4), .left = 8 * wave(u + 0.06)});
      p.breathe(t * 2, 0.45);
      p.turn("LipUp", 2.5 * wave(t * 4));
      p.look(0, -6);
      p.blink(blinks(t, 1.8));
    }, {})},
  };
}

/** What they say, how they feel and how they fight. */
OwnClips moodClips() {
  return {
    {"Yawn", own("Yawn", "voice", 2.6, false, [](APose& p, double t, double u, const A& a) {
      QUADRUPED()["Yawn"].fn(p, t, u, a);
      const double k = hold(t, 0.4, 1.1, 1.6, 1.95);
      p.jaw(6 * k);
      face(p, {.brow = 8 * k, .up = 13 * k, .low = 9 * k});
    }, {})},
    {"Call", own("Whoop", "voice", 2.4, false, [](APose& p, double t, double, const A& a) {
      // "ooh, ooh, ooh, aah, aah": quicker and louder, and the body goes with each
      carried(p, a);
      constexpr double beats[] = {0.3, 0.7, 1.02, 1.3, 1.55};
      const double all = hold(t, 0.05, 0.3, 1.7, 2.3);
      double ooh = 0, aah = 0;
      for (int i = 0; i < 5; i++) {
        const double b = beats[i], s = hold(t, b - 0.09, b + 0.02, b + 0.1, b + (i > 2 ? 0.24 : 0.28));
        if (i < 3) ooh = max(ooh, s * (0.7 + 0.15 * i));
        else aah = max(aah, s);
      }
      const double s = max(ooh, aah);
      p.up += 5 * all + 3 * s;
      p.y += -0.05 * all + 0.05 * s;
      p.neck({.up = 9 * all + 5 * s}).level(0.5).head({.up = 9 * all + 7 * s});
      p.spine({.arch = 7 * all - 12 * s});
      p.tail({.up = 12 * all});
      hoot(p, ooh, aah);
      p.blink(0.45 * aah);
    }, {.marks = {{"call", 0.3}, {"scream", 1.3}}})},
    {"Happy", own("Dance about", "feel", 1.6, true, [](APose& p, double, double u, const A& a) {
      // from foot to foot with its arms in the air
      carried(p, a);
      const double s = wave(u), l = max(0.0, s), r = max(0.0, -s);
      p.x += 0.09 * -s;
      p.roll += 5 * s;
      p.spine({.left = 5 * s, .twist = 6 * wave(u + 0.1)});
      upright(p, a, 1, {.bend = 0.12 - 0.07 * std::abs(s), .lean = -4, .arms = false});
      p.leg("HL", {.up = 0.17 * l, .flat = 1 - 0.8 * smoothstep(0, 0.3, l)}).leg("HR", {.up = 0.17 * r, .flat = 1 - 0.8 * smoothstep(0, 0.3, r)});
      p.level(0.8).head({.up = 6, .tilt = 9 * wave(u + 0.08)});
      const Frame f(p, a);
      const double b = 0.84 + 0.08 * wave(u * 2);
      f.raise(LEFT, {0.55 + 0.25 * s, 1, 0.3}, b, {.roll = 0, .splay = 40}).raise(RIGHT, {0.55 - 0.25 * s, 1, 0.3}, b, {.roll = 0, .splay = 40});
      p.tail({.up = 10, .wave = 9, .at = u});
      p.jaw(15 + 5 * wave(u * 2));
      face(p, {.brow = 7, .low = 8});
      p.blink(0.2);
    }, {})},
    {"Scared", own("Cower and hold on to itself", "feel", 2.4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double shake = wave(t * 12.5);
      p.x += 0.005 * shake;
      p.spine({.arch = 26});
      p.neck({.up = -16});
      p.tail({.up = -20, .curl = -30});
      seated(p, a, 1, {.up = 68, .wide = 6, .near = 0.34});
      p.level(0.7).head({.up = -5 + shake, .left = 11 * wave(u), .tilt = 4});
      const Frame f(p, a);
      const double F = memo(p).finger;
      const Vec3 kl = f.knee(LEFT), kr = f.knee(RIGHT);
      // (its arms crossed over its shins, each hand at the other leg)
      f.hand(LEFT, kr.clone().add(Vec3(0, -F * 0.5, F * 1.1)), {.roll = 60, .base = 20, .curl = 40, .splay = 40});
      f.hand(RIGHT, kl.clone().add(Vec3(0, -F * 1.3, F * 1.3)), {.roll = 60, .base = 20, .curl = 40, .splay = 40});
      p.jaw(5 + 1.5 * shake);
      face(p, {.brow = 11, .up = 11, .low = 12});
      p.look(12 * wave(u + 0.1));
      p.ears({.back = 16});
      p.blink(0.5 * hold(t, 1.2, 1.3, 1.4, 1.6));
      p.breathe(u * 4, 0.8);
    }, {})},
    {"Threaten", own("Stare, bare its teeth and slap the ground", "fight", 2.4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double slap = hold(t, 0.9, 1.15, 1.2, 1.34), hit = hold(t, 1.28, 1.36, 1.38, 1.7);
      p.up -= 5 - 4 * slap + 3 * hit;
      p.y -= 0.09 + 0.04 * hit;
      p.z += 0.04 - 0.03 * slap;
      p.shift("F", {.out = 0.07});
      p.leg("FR", {.up = 0.62 * slap, .ahead = 0.2 * slap + 0.08 * hit, .flat = 1 - smoothstep(0, 0.3, slap), .flex = 10 * slap});
      p.spine({.arch = 6, .twist = 6 * slap});
      p.neck({.up = -12, .left = 3 * wave(u)}).level(0.85).head({.up = 2 + wave(t * 10), .left = 3 * wave(u) - 5 * slap});
      p.jaw(17 + 8 * hit + 2 * wave(t * 10));
      face(p, {.frown = 9, .up = 12, .low = 9});
      p.tail({.up = 14, .wave = 5, .at = u * 2});
      p.ears({.back = 24});
      p.breathe(u * 3);
    }, {.marks = {{"slap", 1.34}}})},
    {"Attack", own("Rear up and strike", "fight", 1.2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double r = keys(t, {{0, 0}, {0.34, 1}, {0.44, 1.02}, {0.62, 0.3}, {0.75, 0.24}, {1.2, 0}}), w = hold(t, 0.05, 0.36, 0.42, 0.56), s = hold(t, 0.44, 0.58, 0.68, 1.05);
      p.spine({.twist = 9 * w - 12 * s});
      upright(p, a, 0.72 * r, {.bend = 0.16, .arms = false});
      p.z += 0.2 * s;
      p.y -= 0.06 * s;
      p.level(0.9).head({.up = -6 * s});
      // both arms high, and down with all of its weight
      const double up = hold(t, 0.04, 0.26, 0.62, 0.98);
      const Frame f(p, a);
      const auto way = [&](double o) { return track(t, {{0.05, Vec3(0.3, -0.4, 1)}, {0.36, Vec3(0.45, 1, 0.1)}, {0.44, Vec3(0.45, 1, 0.1)}, {0.58, Vec3(0.12 + o, -0.5, 1)}, {0.98, Vec3(0.1, -1, 0.5)}}).toArray(); };
      f.raise(RIGHT, way(0), 0.86, {.k = up, .roll = 20, .base = 20, .curl = 56, .splay = 30}).raise(LEFT, way(0.1), 0.82, {.k = up, .roll = 20, .base = 20, .curl = 56, .splay = 30});
      p.jaw(26 * hold(t, 0.15, 0.36, 0.6, 0.95));
      const double b = hold(t, 0.1, 0.3, 0.75, 1.05);
      face(p, {.frown = 9 * b, .up = 14 * b, .low = 10 * b});
      p.ears({.back = 24 * b});
      p.tail({.up = 12 * s});
    }, {.marks = {{"hit", 0.57}}})},
  };
}

/** On its hind legs, up a trunk, along a branch, head over heels, and a throw. */
OwnClips trickClips() {
  return {
    {"StandOnHind", own("Get up on its hind legs", "tricks", 1.3, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      p.y -= 0.1 * hold(t, 0, 0.2, 0.26, 0.5);
      upright(p, a, max(0.0, keys(t, {{0.12, 0}, {0.9, 1.04}, {1.3, 1}})), {.bend = 0.06});
      p.level(0.9);
    }, {.into = "Upright"})},
    {"Upright", own("Stand on its hind legs", "tricks", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double s = wave(u);
      p.x += 0.05 * s;
      p.roll -= 2.4 * s;
      p.spine({.left = 5 * wave(u + 0.1)});
      p.neck({.left = 14 * wave(u + 0.04)});
      upright(p, a, 1, {.bend = 0.06 + 0.008 * wave(u * 2), .arms = false});
      hang(p, a, 1, {4 * wave(u + 0.2), 4 * wave(u + 0.25)}, {-4 * wave(u + 0.16), 6 + 4 * wave(u + 0.3)}, 9 + 2 * s, 9 - 2 * s, {.base = 16, .curl = 40});
      p.level(0.9).head({.left = 14 * wave(u), .tilt = 5 * wave(u + 0.3)});
      p.look(8 * hold(t, 0.8, 0.95, 1.9, 2.1) - 8 * hold(t, 3.5, 3.65, 4.6, 4.8));
      p.blink(blinks(t, 0.85, 3.55, 5.3));
    }, {})},
    {"WalkUpright", own("Walk on its hind legs", "tricks", "upright", true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      const double s = wave(u + 0.02), w = wave(u + 0.27);
      p.spine({.twist = 9 * w});
      upright(p, a, 1, {.bend = 0.1, .lean = -5, .arms = false});
      stride(p, a.gaits["upright"], u);
      hang(p, a, 1, {26 * w, 8 + 10 * w}, {-26 * w, 8 - 10 * w}, 16 + 5 * s, 16 - 5 * s, {.base = 14, .curl = 40});
      p.level(0.9).head({.tilt = 4 * s});
      p.tail({.wave = 6, .at = u});
    }, {})},
    {"DropDown", own("Down onto its hands", "tricks", 1, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      upright(p, a, keys(t, {{0, 1}, {0.1, 1.02}, {0.62, 0}, {1, 0}}), {.bend = 0.06});
      p.y -= 0.09 * hold(t, 0.5, 0.66, 0.7, 1);
      p.level(0.9);
    }, {.into = "Idle"})},

    {"Climb", own("Climb a trunk", "tricks", 1.5, true, [](APose& p, double, double u, const A& a) {
      // (in its place: the trunk goes down before it, and a game moves it up)
      const Memo& m = memo(p);
      const double s = wave(u), reach = m.arm * 0.36;
      p.up += 82 - m.slope;
      p.y += 0.75 + 0.05 * wave(u * 2 + 0.1);
      p.x += 0.03 * s;
      p.roll += 5 * s;
      p.spine({.arch = 6, .left = 6 * s});
      p.neck({.up = 8}).level(0.75).head({.up = 12, .left = 6 * s});
      const Frame f(p, a);
      const Vec3 sh = f.at("Chest"), hip = f.at("LeftThigh").add(f.at("RightThigh")).multiplyScalar(0.5);
      const double z = sh.z + m.arm * 0.5;
      // each limb holds on for six tenths of the round and is lifted over in the rest
      const auto go = [&](double at) -> V2 {
        const double v = mod(mod(u + at, 1) + 1, 1);
        return v < 0.6 ? V2{1 - 2 * v / 0.6, 0} : V2{-cos(PI * (v - 0.6) / 0.4), sin(PI * (v - 0.6) / 0.4)};
      };
      for (const int id : {LEFT, RIGHT}) {
        const double at = id > 0 ? 0 : 0.5;
        const V2 arm = go(at), leg = go(at + 0.45);
        const double h = arm[0], off = arm[1], k = leg[0], back = leg[1];
        f.hand(id, Vec3(id * 0.15 * a.L, sh.y + m.arm * 0.34 + reach * h, z - 0.16 * a.L * off), {.roll = 30 * (1 - off), .base = 14 - 20 * off, .curl = 44 - 26 * off, .thumb = 40, .splay = 40});
        f.foot(id, Vec3(id * 0.2 * a.L, hip.y - a.L * 0.36 + a.L * 0.24 * k, z - 0.02 * a.L - 0.2 * a.L * back), {.tip = -72 + 40 * back, .splay = 40, .toe = 16, .grip = 1 - back});
      }
      p.tail({.up = 26, .curl = 24, .wave = 6, .at = u});
    }, {})},
    {"Swing", own("Swing along a branch, hand over hand", "tricks", 1.7, true, [](APose& p, double, double u, const A& a) {
      // (in its place too: the branch goes by over it)
      const Memo& m = memo(p);
      const int half = u < 0.5 ? 0 : 1, on = half ? LEFT : RIGHT, off = -on;
      const double v = (u - half * 0.5) * 2, turn = 30 * on * cos(PI * v), under = p.skel.where("LeftUpperArm").distanceTo(p.skel.where("LeftThigh")) + 1.35 * a.L, far = 0.46 * m.arm, R = m.arm * 0.9;
      // the trunk hangs behind as it comes and is thrown on ahead of the hand
      const double lag = -14 * cos(2 * PI * v);
      p.up += 76 - m.slope - lag;
      p.left += turn;
      p.spine({.arch = 12, .twist = -turn * 0.3});
      p.neck({.up = 10}).level(0.8).head({.up = 10, .left = -turn * 0.9});
      const double zh = far * (1 - 2 * v), y0 = under + R, arc = sqrt(R * R - zh * zh);
      const Frame now(p, a);
      const Vec3 sh = now.at(of(off, "UpperArm")).lerp(now.at(of(on, "UpperArm")), 0.5 + 0.5 * sin(PI * v));
      p.y += (y0 - arc - sh.y) / a.L;
      p.x += -sh.x / a.L;
      p.z += -sh.z / a.L;
      const Frame f(p, a);
      const Vec3 free = f.at(of(off, "UpperArm"));
      const double b = smoothstep(0, 1, v), grip = smoothstep(0.75, 1, v) + 1 - smoothstep(0, 0.2, v);
      f.hand(on, Vec3(0, y0, zh), {.roll = 20, .base = 16, .curl = 74, .thumb = 50, .splay = 10});
      // the other one lets go behind, comes down past the hip and up to the next hold
      f.hand(off, track(b, {{0, Vec3(0, y0, -far)}, {0.45, Vec3(free.x + off * 0.1 * a.L, free.y - 0.62 * m.arm, free.z + 0.1 * m.arm)}, {1, Vec3(0, y0, far)}}), {.roll = 20, .base = 16 * grip, .curl = 26 + 48 * grip, .thumb = 30 + 20 * grip, .splay = 20 - 10 * grip});
      const double sw = -cos(2 * PI * v), d = on * cos(PI * v);
      const Vec3 down = f.way("Hips", {0, -1, 0});
      const double hip = -atan2(down.z, -down.y) / DEG;
      p.leg("H", {.splay = 6, .free = 1});
      p.leg("HL", {.joints = {hip * 0.55 + 28 + 18 * sw - 9 * d, -38 - 14 * sw + 9 * d, 20, 0}}).leg("HR", {.joints = {hip * 0.55 + 28 + 18 * sw + 9 * d, -38 - 14 * sw - 9 * d, 20, 0}});
      p.tail({.up = 30, .wave = 8, .at = u, .dip = 6});
      p.jaw(7);
    }, {})},
    {"Somersault", own("Somersault", "tricks", 2.2, false, [](APose& p, double t, double, const A& a) {
      // it goes as far as it rolls: `speed` carries it over the ground, and the pose makes good what a steady speed gets wrong
      const double D = 2.9, turn = keys(t, {{0.38, 0}, {0.95, 0.46}, {1.4, 0.96}, {1.6, 1.01}, {1.8, 1}}), go = D / a.length * t, slip = D * keys(t, {{0.38, 0}, {0.95, 0.42}, {1.2, 0.6}, {1.62, 1}}) - go, c = hold(t, 0.12, 0.5, 1.2, 1.7), w = hold(t, 0, 0.3, 0.36, 0.55);
      carried(p, a);
      p.z += slip;
      p.y -= 0.16 * w;
      p.up -= 10 * w + 360 * turn;
      p.spine({.arch = 48 * c}).hips(30 * c).neck({.up = -66 * c}).head({.up = -26 * c});
      // (the feet come down where they will stand, before the rump, and it goes on up over them)
      p.shift("*", {.ahead = (t < 0.85 ? 0 : D) - go});
      const double f = hold(t, 0.44, 0.62, 1.05, 1.3), h = hold(t, 0.6, 0.76, 1.25, 1.65);
      p.leg("FL", {.splay = 6, .free = h, .joints = {44, 74, 6, -30}}).leg("FR", {.splay = 6, .free = h, .joints = {36, 80, 6, -30}}).leg("H", {.splay = 8, .free = f, .joints = {46, -30, 10, 0}});
      settle(p, a, hold(t, 0.42, 0.62, 1.35, 1.75), 0.02 - 0.08 * hold(t, 0.8, 0.94, 1.06, 1.2) - 0.26 * hold(t, 1.08, 1.28, 1.36, 1.6));
      p.tail({.curl = -50 * c});
      p.blink(0.9 * c);
    }, {.tempo = false, .speed = 2.9 / 2.2, .marks = {{"roll", 0.5}}})},
    {"ThrowThing", own("Pick something up and throw it", "tricks", 2.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = max(0.0, keys(t, {{0.55, 0}, {1.15, 1}, {1.75, 1}, {2.4, 0}})), w = hold(t, 0.9, 1.25, 1.32, 1.46), s = hold(t, 1.34, 1.48, 1.6, 2.1), F = memo(p).finger, d = hold(t, 0, 0.3, 0.5, 0.8);
      const Vec3& r = p.skel.where("RightPaw");
      p.y -= 0.08 * d;
      p.up -= 7 * d;
      p.spine({.arch = -6 * w + 8 * s, .left = -6 * w + 8 * s, .twist = 20 * w - 22 * s});
      p.neck({.up = -12 * d});
      upright(p, a, k, {.bend = 0.1, .arms = false});
      p.z += -0.05 * w + 0.12 * s;
      p.level(0.9).head({.up = -10 * d + 5 * k});
      const Frame f(p, a);
      const Vec3 S = f.at("RightUpperArm"), pick(r.x, F * 0.35, r.z + 0.16 * a.L);
      const double arm = memo(p).arm;
      const auto at = [&](double x, double y, double z) { return S.clone().add(Vec3(x, y, z).multiplyScalar(arm)); };
      // the hand goes back behind the head and comes over it like a whip
      f.hand(RIGHT, track(t, {{0, pick}, {0.5, pick}, {0.95, at(-0.35, -0.2, 0.55)}, {1.28, at(-0.45, 0.42, -0.3)}, {1.42, at(-0.2, 0.86, 0.3)}, {1.52, at(0.05, 0.1, 0.93)}, {1.85, at(0.1, -0.7, 0.45)}, {2.5, r}}),
        {.k = hold(t, 0.05, 0.35, 2.05, 2.55), .roll = 30, .base = 30 - 40 * s, .curl = 66 - 56 * hold(t, 1.42, 1.5, 1.7, 2.1), .thumb = 50 * (1 - s), .splay = 26});
      f.hand(LEFT, at(0.9, -0.35 + 0.2 * w, 0.55 + 0.25 * w).add(f.at("LeftUpperArm")).sub(S).sub(Vec3(0.6 * arm, 0, 0)), {.k = smoothstep(0.1, 0.8, k), .roll = 20, .curl = 34, .splay = 30});
      p.jaw(12 * s);
      face(p, {.frown = 7 * w, .up = 9 * s, .low = 6 * s});
      p.tail({.up = 10 * k});
    }, {.marks = {{"pick", 0.45}, {"throw", 1.48}}})},
  };
}

/** What they sit down for. */
OwnClips handClips() {
  return {
    {"EatBanana", own("Peel a banana and eat it", "eat", 7, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      double pull = 0;
      for (const double b : {0.5, 1.2, 1.9}) pull += hold(t, b, b + 0.42, b + 0.45, b + 0.62);
      const double bite = max(hold(t, 2.8, 3.15, 3.35, 3.7), hold(t, 4.7, 5.05, 5.25, 5.6)), chew = hold(t, 3.3, 3.5, 4.4, 4.7) + hold(t, 5.2, 5.4, 6.3, 6.7);
      p.spine({.arch = 6 - 5 * bite, .left = 3 * wave(u)});
      seated(p, a, 1);
      p.level(0.9).head({.up = -14 * (1 - bite) * (1 - chew) - 2 * bite, .tilt = 5 * wave(u) * chew});
      const Frame f(p, a);
      const double F = memo(p).finger;
      const Vec3 fruit = track(bite, {{0, f.breast(0.02, -F * 0.3, 0).add(Vec3(0, 0, memo(p).arm * 0.42))}, {1, f.face("mouth", 0.004, -F * 1.1, F * 0.95)}}), tip = fruit.clone().add(Vec3(-F * 0.2, F * 1.15, -F * 0.5));
      f.hand(LEFT, fruit, {.roll = 84, .base = 20, .curl = 104, .thumb = 50, .splay = 26});
      // (three strips of the peel pulled down, one after the other)
      f.hand(RIGHT, track(pull, {{0, tip}, {0.5, tip.clone().add(Vec3(-F * 1.1, F * 0.1, F * 0.4))}, {1, tip.clone().add(Vec3(-F * 1.5, -F * 1.6, F * 0.2))}}), {.k = 1, .roll = 60, .base = 40, .curl = 50, .index = 26, .thumb = 60, .splay = 30});
      p.jaw(20 * hold(t, 2.8, 3.1, 3.18, 3.34) + 20 * hold(t, 4.7, 5, 5.08, 5.24) + chew * (5 + 4 * wave(t * 3)));
      face(p, {.brow = 6 * bite, .pout = 0.3 * chew});
      p.look(0, -10 * (1 - chew));
      p.blink(0.6 * chew * hold(mod(t, 1.9), 0.2, 0.5, 1, 1.4));
    }, {.marks = {{"bite", 3.2}, {"bite2", 5.1}}})},
    {"ScratchHead", own("Scratch its head", "tricks", 3.2, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double s = wave(t * 2.5) * hold(t, 0.15, 0.4, 2.7, 3.1);
      p.spine({.arch = 5, .left = 5 + 2 * wave(u)});
      seated(p, a, 1);
      p.level(0.9).head({.up = 3 + 3 * wave(u + 0.2), .left = 5 + 5 * wave(u), .tilt = 11 - 1.6 * s});
      kneed(p, a, 0, 1);
      const Frame f(p, a);
      const double F = memo(p).finger;
      f.hand(LEFT, f.face("crown", F * 0.7, F * 0.5 + F * 0.1 * s, F * (0.16 + 0.22 * s)), {.roll = 40, .base = 44, .curl = 34 + 24 * s, .splay = 50});
      face(p, {.brow = 7});
      p.look(10 * hold(t, 0.3, 0.5, 1.6, 1.8) - 9 * hold(t, 1.9, 2.05, 2.8, 3), 9);
      p.turn("LipUp", 0, -7).turn("LipLow", 0, -7);
      p.blink(blinks(t, 0.4, 1.85));
    }, {})},
    {"Groom", own("Groom another one", "tricks", 5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double eat = hold(t, 3, 3.45, 3.75, 4.3), pick = wave(t * 1.6) * (1 - eat);
      p.spine({.arch = 10, .left = 3 * wave(u)});
      seated(p, a, 1, {.up = 68});
      p.level(0.9).head({.up = -15 * (1 - 0.6 * eat), .left = 5 * wave(u), .tilt = 5 * wave(u + 0.2)});
      const Frame f(p, a);
      const double F = memo(p).finger;
      const Vec3 at = f.breast(0, 0, 0).add(Vec3(0, F * 0.6, memo(p).arm * 0.62));
      f.hand(LEFT, at.clone().add(Vec3(F * 0.75, F * 0.1 * wave(u * 2), 0)), {.roll = 24, .base = 36, .curl = 16, .thumb = 30, .splay = 34});
      f.hand(RIGHT, track(eat, {{0, at.clone().add(Vec3(-F * 0.55, F * (0.2 + 0.18 * pick), F * 0.08 * pick))}, {1, f.face("mouth", -0.006, -F * 0.3, F * 0.22)}}), {.roll = 24 + 80 * eat, .base = 40, .curl = 34, .index = 40 + 24 * pick, .thumb = 56 + 10 * pick, .splay = 34});
      // (its lips smack as it looks)
      p.jaw(4 + 4 * wave(t * 4));
      face(p, {.frown = 3, .pout = 0.45 + 0.35 * wave(t * 4)});
      p.look(0, -12);
      p.blink(blinks(t, 1.4, 3.9));
    }, {})},
    {"ShowTeeth", own("Show all its teeth", "voice", 2.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = max(0.0, keys(t, {{0.1, 0}, {0.5, 1.08}, {0.7, 1}, {1.9, 1}, {2.3, 0}}));
      p.up += 3 * k;
      p.neck({.up = 10 * k, .left = 7 * k}).level(0.7).head({.up = 6 * k, .tilt = 13 * k + 1.5 * wave(t * 5) * k});
      p.jaw(4 * k + 2 * k * max(0.0, wave(t * 5)));
      face(p, {.brow = 8 * k, .up = 16 * k, .low = 15 * k});
      p.scales.set("LipUp", {1 + 0.14 * k, 1, 1}).set("LipLow", {1 + 0.14 * k, 1, 1});
      p.ears({.back = 12 * k});
      p.blink(0.35 * k * hold(t, 0.9, 1, 1.6, 1.8));
    }, {})},
    {"Clap", own("Clap", "tricks", 1.6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // (four claps a round: together quickly, apart slowly)
      const double v = mod(t * 2.5, 1), o = v < 0.3 ? 1 - smoothstep(0, 0.3, v) : smoothstep(0.36, 1, v);
      p.spine({.arch = 4 - 4 * o, .left = 4 * wave(u)});
      seated(p, a, 1);
      p.level(0.9).head({.up = 4 + 3 * o, .tilt = 7 * wave(u)});
      const Frame f(p, a);
      const double F = memo(p).finger, arm = memo(p).arm;
      const Vec3 c = f.breast(0, F * 0.9, 0).add(Vec3(0, 0, arm * 0.5));
      for (const int s : {LEFT, RIGHT}) f.hand(s, c.clone().add(Vec3(s * (F * 0.24 + arm * 0.24 * o), F * 0.2 * o, 0)), {.roll = 88, .base = 4 + 8 * o, .curl = 6 + 14 * o, .thumb = 4, .splay = 34});
      p.jaw(12 + 5 * o);
      face(p, {.brow = 6, .up = 3, .low = 9});
      p.blink(0.15);
    }, {.marks = {{"clap", 0.13}}})},
    {"Think", own("Think, its chin on its fist", "tricks", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.spine({.arch = 14, .left = -3});
      p.neck({.up = -8, .left = 5});
      seated(p, a, 1, {.up = 64});
      const double hm = hold(t, 2.4, 2.8, 3.5, 4);
      p.level(0.8).head({.up = -5 + 5 * hm + 1.5 * wave(u * 2), .left = 4 + 6 * wave(u), .tilt = 5});
      kneed(p, a, 1, 0);
      const Frame f(p, a);
      const double F = memo(p).finger;
      f.hand(RIGHT, f.face("chin", -0.002, -F * 0.46, F * 0.16), {.roll = 96, .base = 58, .curl = 84, .index = 84 - 60 * hm * (0.6 + 0.4 * wave(t * 3)), .thumb = 20, .splay = 14});
      face(p, {.brow = 9 * hm, .frown = 5 * (1 - hm), .pout = 0.3 + 0.3 * wave(u * 2)});
      p.look(9 * hold(t, 0.5, 0.65, 2.2, 2.4) - 8 * hold(t, 4.2, 4.35, 5.4, 5.6), 4 + 6 * hm);
      p.blink(blinks(t, 0.55, 2.3, 4.25));
    }, {})},
    {"CrackNut", own("Crack a nut with a stone", "tricks", 4, true, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // two blows and a third that does it, and then the nut
      double up = 0, hit = 0;
      for (const double b : {0.7, 1.45, 2.2}) up = max(up, hold(t, b - 0.55, b - 0.16, b - 0.12, b) * (b == 2.2 ? 1 : 0.7)), hit = max(hit, hold(t, b - 0.02, b, b + 0.03, b + 0.16));
      const double eat = hold(t, 2.55, 3.05, 3.4, 3.85);
      p.spine({.arch = 14 - 10 * up + 3 * hit, .twist = 5 * up});
      p.neck({.up = -8 * (1 - eat)});
      seated(p, a, 1, {.up = 62 + 6 * up + 7 * eat});
      p.level(0.75).head({.up = -24 * (1 - eat) - 3 * hit});
      const Frame f(p, a);
      const double F = memo(p).finger;
      const Vec3 anvil(0, F * 0.95, p.skel.where("LeftToe").z + 0.1 * a.L);
      f.hand(RIGHT, track(up, {{0, anvil.clone().add(Vec3(-F * 0.35, F * 0.55, 0))}, {1, f.face("mouth", -F * 1.5, F * 0.7, F * 0.3)}}), {.roll = 24, .base = 18 - 20 * up, .curl = 62, .thumb = 46, .splay = 26});
      f.hand(LEFT, track(eat, {{0, anvil.clone().add(Vec3(F * 0.95, -F * 0.2, 0))}, {1, f.face("mouth", 0.006, -F * 0.35, F * 0.2)}}), {.roll = 40 + 60 * eat, .base = 34, .curl = 44, .thumb = 56, .splay = 24});
      p.jaw(5 * eat + 6 * hold(t, 3.3, 3.5, 3.7, 3.95) * (0.5 + 0.5 * wave(t * 4)));
      p.blink(0.8 * hit);
      face(p, {.frown = 6 * (1 - eat), .pout = 0.4 * eat});
      p.look(0, -12 * (1 - eat));
    }, {.marks = {{"blow", 0.7}, {"blow2", 1.45}, {"crack", 2.2}}})},
    {"HideEyes", own("Hide its eyes, and peep", "feel", 5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double peep = hold(t, 2.3, 2.7, 3.5, 3.75), shy = 1 - peep;
      p.spine({.arch = 13 + 5 * shy});
      p.neck({.up = -8 * shy});
      seated(p, a, 1, {.up = 70});
      p.level(0.85).head({.up = -13 * shy, .left = 5 * wave(u * 2) * shy - 9 * peep, .tilt = -9 * peep});
      const Frame f(p, a);
      const double F = memo(p).finger, w = p.skel.where("LeftEye").x;
      f.hand(LEFT, f.face("eyes", w * 0.8, -F * 0.3, F * 0.3), {.roll = 165, .base = 14, .curl = 18, .thumb = 6, .splay = 40});
      f.hand(RIGHT, f.face("eyes", -w * (0.8 + 1.6 * peep), -F * (0.3 + 0.6 * peep), F * (0.3 + 0.16 * peep)), {.roll = 165, .base = 14, .curl = 18, .thumb = 6, .splay = 40});
      p.blink(shy * 0.9);
      p.look(-8 * peep);
      face(p, {.brow = 9 * peep, .pout = 0.35 * peep});
    }, {})},
  };
}

}  // namespace

OwnClips primateClips() {
  OwnClips all;
  for (const auto& [id, c] : QUADRUPED()) {
    const bool clamp = id != "Swim" && id != "Die" && id != "Dead";
    all[id] = c.with({.fn = [does = c.fn, clamp](APose& p, double t, double u, const A& a) {
      held[0] = held[1] = false;
      does(p, t, u, a);
      if (p.lie) p.sink -= 0.1 * p.lie;
      finish(p, a, clamp);
    }});
  }
  return all.take(restClips()).take(moodClips()).take(trickClips()).take(handClips());
}

OwnClips apeClips() {
  return {
    {"BeatChest", own("Beat its chest", "fight", 4.2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = max(0.0, keys(t, {{0.45, 0}, {1.1, 1.03}, {1.35, 1}, {3, 1}, {3.55, 0}})), beat = hold(t, 1.2, 1.35, 2.75, 2.95), v = t * 4.5, l = max(0.0, wave(v)), r = max(0.0, -wave(v)), slap = hold(t, 3.3, 3.55, 3.6, 4.1);
      // it hoots first, quicker and quicker
      double ooh = 0;
      for (const double b : {0.12, 0.42, 0.66, 0.86, 1.03}) ooh = max(ooh, hold(t, b - 0.08, b, b + 0.05, b + 0.14));
      const double roar = hold(t, 1.9, 2.1, 2.7, 3);
      p.y -= 0.08 * hold(t, 0.2, 0.4, 0.45, 0.7) + 0.1 * slap;
      p.up += 3 * ooh;
      p.spine({.arch = -10 * beat - 6 * roar, .left = 5 * beat * wave(v)});
      upright(p, a, k, {.bend = 0.08, .arms = false});
      p.level(0.9).head({.up = 5 * beat + 10 * roar, .left = 8 * beat * wave(t * 0.7)});
      const Frame f(p, a);
      const double F = memo(p).finger, arm = memo(p).arm;
      for (const int s : {LEFT, RIGHT}) {
        const double w = s > 0 ? l : r;
        const Vec3 out = f.at(of(s, "UpperArm")).add(Vec3(s * 0.3, -0.38, 0.5).normalize().multiplyScalar(arm * 0.62));
        f.hand(s, f.breast(s * F * 0.62, F * 0.95, F * 0.3).lerp(out, lerp(1, 0.55 * w + 0.1, beat)), {.k = hold(t, 0.62, 1.05, 3.05, 3.5), .roll = 130, .base = 4, .curl = 26, .thumb = 10, .splay = 58});
      }
      hoot(p, ooh, roar);
      face(p, {.frown = 6 * beat, .up = 9 * roar});
    }, {.marks = {{"rise", 0.6}, {"beat", 1.35}, {"slap", 3.55}}})},
  };
}

OwnClips monkeyClips() {
  return {
    {"HangByTail", own("Hang upside down", "tricks", 4, true, [](APose& p, double t, double u, const A& a) {
      const List<Str>& tail = p.skel.roles.tail;
      const auto J = [&](const Str& n) -> const Vec3& { return p.skel.where(n); };
      const int n = static_cast<int>(tail.size());
      double most = 0;
      for (int i = 1; i < n; i++) most += J(tail[i]).distanceTo(J(tail[i - 1]));
      const double holds = smoothstep(0.7, 1, most / a.L), sw = wave(u), leg = 0.95 * (J("LeftThigh").distanceTo(J("LeftShin")) + J("LeftShin").distanceTo(J("LeftFoot")));
      p.through = true;
      // head down and facing ahead
      p.left = 180;
      p.up = -90 - memo(p).slope * 0.5 + 7 * sw;
      p.spine({.arch = -8 + 4 * wave(u + 0.1), .left = 5 * wave(u)});
      p.neck({.up = -34}).head({.up = -36, .left = 14 * wave(u + 0.15), .tilt = 8 * wave(u + 0.3)});
      const Frame low(p, a);
      const Vec3 hip = low.at("LeftThigh").add(low.at("RightThigh")).multiplyScalar(0.5);
      p.y += -low.lowest() / a.L + 0.75;
      p.z += (-hip.z - 0.16 * a.L * sw) / a.L;
      // the tail straight up from the rump, and its end round the branch
      for (int i = 0; i < n; i++) p.turn(tail[i], i == 0 ? 14 - 7 * sw : i < n - 4 ? -2 : -74 * holds);
      const Frame f(p, a);
      const double bar = f.at("LeftThigh").y + leg;
      if (holds < 0.5) for (const int s : {LEFT, RIGHT}) f.foot(s, Vec3(-s * 0.09 * a.L, bar, 0), {.flat = 0, .tip = 150, .splay = 0, .grip = 1});
      else p.leg("HL", {.splay = 12, .free = 1, .joints = {-26 + 10 * wave(u + 0.2), -40, 20, 0}}).leg("HR", {.splay = 14, .free = 1, .joints = {-6 - 10 * wave(u + 0.25), -64, 20, 0}});
      const double g = 0.5 + 0.5 * wave(t * 0.5 + 0.1);
      hang(p, a, 1, {20 + 26 * g, 10 - 8 * g, 0, 0}, {-6 - 8 * sw, 14, 0, 0}, 12, 10, {.base = 10, .curl = 40 - 24 * g});
      p.jaw(7);
      face(p, {.brow = 4, .low = 5});
      p.blink(blinks(t, 0.8, 2.7));
    }, {})},
  };
}

}  // namespace fx::animals::primates

namespace fx {
void bring_animals_primates() {}
}  // namespace fx
