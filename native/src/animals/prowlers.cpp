#include "prowlers.h"
#include "../core/builder.h"
#include "../core/math.h"
#include "../core/prims.h"

namespace fx::animals::prowlers {

using namespace quadruped_clips;

// ---- the face --------------------------------------------------------------------------------------------------------------------------------------
const Build& build(const Traits& t, const Make& make) {
  return t.kept.get<Build>([&] {
    const auto& b = t.body;
    const auto said = [&](std::string_view name) { const double* v = b.find(name); return v ? *v : 1.0; };
    const Face F = make.face(t);
    const double hs = make.big * b["head"] * (1 + 0.2 * t.toon), big = b["ears"];
    QuadJoints from = make.joints(t);
    const double hy = from.head[0], hz = from.head[1];
    const Face::Ear& e = F.ear;
    const V3& root = e.at;
    const auto on = [&](double x, double y, double z) { return V3{x, y + hy, z + hz}; };
    from.eye = on(F.eye[0], F.eye[1], F.eye[2]);
    from.ear = {
      on(root[0], root[1], root[2]),
      on(root[0] + e.way[0] * e.len * 0.5 * big, root[1] + e.way[1] * e.len * 0.5 * big, root[2] + e.way[2] * e.len * 0.5 * big),
      on(root[0] + e.way[0] * e.len * big, root[1] + e.way[1] * e.len * big, root[2] + e.way[2] * e.len * big),
    };
    QuadJoints q = shaped(from, {.legs = b["legs"], .trunk = b["trunk"], .neck = b["neck"], .tail = said("tail"), .head = hs, .wide = 0.6 + 0.4 * b["bulk"]});
    // (on short legs a tail hangs only as far as there is room for it)
    const double top = q.tail[0][0];
    double end = INF;
    for (const YZ& p : q.tail) end = min(end, p[0]);
    const double room = min(1.0, (top - 0.06 * (0.5 + 0.5 * said("brush"))) / max(0.01, top - end));
    for (YZ& p : q.tail) if (p[0] < top) p[0] = top + (p[0] - top) * room;
    if (make.root) {
      const YZ a = q.tail[0], c = q.tail[1];
      const double l = hypot(c[0] - a[0], c[1] - a[1]), f = max(0.0, make.root / l - 1);
      for (size_t i = 1; i < q.tail.size(); i++) q.tail[i] = {q.tail[i][0] + (c[0] - a[0]) * f, q.tail[i][1] + (c[1] - a[1]) * f};
    }
    double far = 0;
    for (size_t i = 1; i < q.tail.size(); i++) far = far + hypot(q.tail[i][0] - q.tail[i - 1][0], q.tail[i][1] - q.tail[i - 1][1]);
    return Build{.q = q, .hs = hs, .F = F, .long_ = F.long_ * b["muzzle"], .far = far};
  });
}
Skel bones(const Build& m) {
  Skel s = quadruped(m.q);
  const auto [y, z] = m.q.fore.ball;
  const V3& L = m.F.lips;
  s.pair("Fingers", "Paw", {orElse(m.q.fore.foot, m.q.fore.x), y * 0.9, z + 0.022});
  s.bone("Tongue", "Jaw", m.h(0, lerp(L[1], L[2], 0.3) - 0.006, m.z(lerp(L[0], 1, 0.3))));
  return s;
}

namespace {

V3 S(const V3& r, double k) { return {r[0] * k, r[1] * k, r[2] * k}; }

}  // namespace

void head(Kit& k, const Build& m) {
  Flesh& f = k.flesh;
  const Face& F = m.F;
  const double hs = m.hs, ck = k.b("cheeks");
  const auto& J = F.jaw;
  const auto& M = F.muzzle;
  const V3& L = F.lips;
  f.ball({.part = "head", .bone = "Head", .at = m.h(0, F.at[0], F.at[1]), .r = S(F.skull, hs), .k = 0.03 * hs});
  f.tube({.part = "muzzle", .bones = {"Head"}, .keys = mapped(M, [&](const Face::Snout& s) { return TubeKey{m.h(0, s.up, m.z(s.along)), {s.wide * hs, s.over * hs, s.under * hs}}; }), .k = 0.022 * hs, .e = 2.3, .cap = 0.7});
  f.tube({.part = "jaw", .bones = {"Jaw"}, .keys = mapped(J, [&](const Face::Chin& c) { return TubeKey{m.h(0, c.up, m.z(c.along)), {c.wide * hs, c.high * hs}}; }), .k = 0.013 * hs, .e = 2.2, .cap = 0.8});
  f.both([&] {
    f.ball({.part = "cheek", .bone = "Head", .at = m.h(F.cheek.at[0] * (0.6 + 0.4 * ck), F.cheek.at[1], F.cheek.at[2]), .r = S({F.cheek.r[0] * ck, F.cheek.r[1] * (0.4 + 0.6 * ck), F.cheek.r[2]}, hs), .k = 0.028 * hs});
    const auto [ex, ey, ez] = F.eye;
    const double R = F.eyeR, br = F.brow;
    // the brow runs from the bridge of the nose over the eye and down behind it
    if (br > 0) f.tube({.part = "head", .bones = {"Head"}, .keys = {
      {.p = m.h(ex * 0.42, ey + R * 0.75, ez + R * 0.35), .r = 0.0075 * br * hs},
      {.p = m.h(ex * 0.95, ey + R * 1.35, ez - R * 0.15), .r = 0.0105 * br * hs},
      {.p = m.h(ex * 1.38, ey + R * 0.8, ez - R * 1.5), .r = 0.0095 * br * hs},
    }, .k = 0.018 * hs});
    f.dig({.cut = "socket", .at = k.j("LeftEye"), .r = R * 0.97 * hs * k.b("eyes"), .k = 0.008 * hs});
    // the lips stand out over the jaw
    f.crease({m.h(M[0].wide * 0.9, L[1] + 0.006, m.z(L[0] + 0.12)), m.h(lerp(M[0].wide, M.back().wide, 0.55), lerp(L[1], L[2], 0.6) + 0.006, m.z(0.5)), m.h(M.back().wide * 0.8, L[2] + 0.006, m.z(0.96))}, 0.006 * hs, -0.0022 * hs);
  });
  f.mouth({.corner = m.h(0, L[1], m.z(L[0])), .tip = m.h(0, L[2], m.z(1)), .open = 9, .gap = 0.0045 * hs});
}
double lipLine(const Spot& p, const Build& m) {
  const V3 &L = m.F.lips, o = m.h(0, 0, 0);
  const double y = (p.y - o[1]) / m.hs, z = (p.z - o[2]) / m.hs, z0 = m.z(L[0]), u = (z - z0) / (m.z(1) - z0);
  return u < -0.03 ? 9 : max(0.0, abs(y - lerp(L[1], L[2], u)) - 0.00225 - max(0.0, z - z0) * 0.0787);
}

const Rec<ChannelLook>& PROWL_CHANNELS() {
  static const Rec<ChannelLook> all{
    {"eyeWhite", {.kind = "eye", .color = "#35241b"}},
    {"nose", {.kind = "rubber", .color = "nose"}},
    {"whisker", {.kind = "plastic", .color = "whisker", .ink = false}},
    {"finger", {.kind = "leather", .color = "paws"}},
    {"claw", {.kind = "leather", .color = "claws"}},
  };
  return all;
}
void faceParts(Kit& k, const Build& m, const FacePartsLook& o) {
  const Face& F = m.F;
  const double hs = m.hs;
  const V3& L = F.lips;
  const auto& M = F.muzzle;
  const Face::Snout& tip = M.back();
  const Skin hd = k.on("Head");
  k.eye({.at = k.j("LeftEye"), .r = F.eyeR * hs * k.b("eyes"), .dir = F.dir, .iris = o.iris, .pupil = o.pupil, .lid = F.lid, .slant = F.slant, .rim = o.rim, .glint = o.glint});
  // round ears: a shell as wide as it is high, `tip` how pointed
  const Face::Ear& e = F.ear;
  const double big = k.b("ears"), W = e.wide * big * hs, sharp = e.tip;
  const auto at = [&](double f, double d = 0) { return m.h(e.at[0] + e.way[0] * e.len * big * f, e.at[1] + e.way[1] * e.len * big * f, e.at[2] + e.way[2] * e.len * big * f + d); };
  k.ear({.line = {at(-0.28), at(0.45, -0.004), at(1, -0.001)}, .face = e.face, .wide = [=](double v) { return W * lerp(pow(sin(PI * (0.2 + 0.77 * v)), 0.55), pow(1 - v, 0.8) * (0.8 + 1.0 * v) + 0.03, sharp); }, .cup = 0.62, .thick = 0.009 * hs, .rows = 10});
  const auto [ny, nr, out] = F.nose;
  k.bead("nose", m.h(0, ny, m.z(1) + out), S({nr, nr * 0.78, nr * 0.8}, hs), hd, {.rows = 10, .cols = 16, .warp = [](Vec3& p) {
    p.x *= 1 + 0.24 * p.y;
    if (p.z > 0) p.z -= 0.45 * exp(-pow((abs(p.x) - 0.54) / 0.2, 2) - pow((p.y + 0.08) / 0.28, 2)) + 0.15 * exp(-pow(p.x / 0.1, 2)) * (p.y < 0.1 ? 1 : 0);
  }});
  const auto y = [&](double f) { return lerp(L[1], L[2], (f - L[0]) / (1 - L[0])); };
  const auto gap = [&](double f) { return 0.0787 * m.long_ * max(0.0, f - L[0]); };
  const double fang = o.fang;
  k.teeth({m.h(tip.wide * 0.72, y(0.9) + 0.002 + gap(0.9) * 0.6, m.z(0.86)), m.h(lerp(M[0].wide, tip.wide, 0.6) * 0.82, y(0.35) + 0.002, m.z(0.3))}, 5, [=](double f) { return hs * (f < 0.1 ? 0.0085 * fang : 0.0038); }, {0, -1, 0}, "Head");
  k.teeth({m.h(tip.wide * 0.6, y(0.84) - 0.003 - gap(0.84) * 0.6, m.z(0.8)), m.h(lerp(M[0].wide, tip.wide, 0.6) * 0.72, y(0.35) - 0.002, m.z(0.3))}, 5, [=](double f) { return hs * (f < 0.1 ? 0.0075 * fang : 0.0036); }, {0, 1, 0}, "Jaw");
  k.cord("tongue", {m.h(0, y(L[0]) - 0.004, m.z(L[0] + 0.04)), m.h(0, y(0.45) - 0.005 - gap(0.45) * 0.4, m.z(0.45)), m.h(0, y(0.85) - 0.006 - gap(0.85) * 0.5, m.z(0.8))}, Girth(0.0035 * hs, tip.wide * 0.75 * hs), k.chain({"Jaw", "Tongue"}));
  const double w = o.whiskers;
  if (w > 0) k.sides([&](int s) {
    constexpr V3 hairs[] = {{0.78, 0.22, 0.95}, {0.72, 0.02, 1.1}, {0.66, -0.2, 1}};
    for (int i = 0; i < 3; i++) {
      const double u = hairs[i][0], up = hairs[i][1], l = hairs[i][2];
      const V3 a = m.h(s * lerp(M[0].wide, tip.wide, u) * 0.95, y(u) + 0.0105 - 0.003 * i, m.z(u));
      const auto q = [&](double f, double d) { return Vec3(a[0] + s * 0.085 * l * w * hs * f, a[1] + 0.085 * l * w * hs * (up * f - d), a[2] - 0.085 * l * w * hs * (0.3 * f * f)); };
      sweep(k.sink("whisker"), {q(0, 0), q(0.4, 0.02), q(0.75, 0.09), q(1, 0.2)}, [&](double f) { return Girth(0.0016 * hs * (1 - 0.8 * f)); }, hd, {.cols = 4, .caps = true});
    }
  });
}

// ---- the body --------------------------------------------------------------------------------------------------------------------------------------
void body(Kit& k, const Build& m, const BodyLook& o) {
  Flesh& f = k.flesh;
  const double w = k.b("bulk"), hs = m.hs, fat = o.fat;
  f.cell = o.cell;
  f.tube({.part = "trunk", .bones = {"Hips", "Loin", "Body", "Chest"}, .keys = mapped(o.bands, [&](const Band& e) {
    const V3 at = k.j(e.joint);
    const double a = at[1] + e.over + fat, b = max(0.045, at[1] - e.under * (0.6 + 0.4 * w) - fat * 0.7);
    return TubeKey{{0, (a + b) / 2, at[2] + e.ahead}, {e.wide * w + fat, (a - b) / 2}};
  }), .k = 0.04});
  const List<Str>& N = k.skel.roles.neck;
  const V3 n0 = k.j(N[0]), n1 = k.j(N.back()), chest = k.j("Chest");
  const auto wide = [&](const V3& r, double more = 1) { return Radius(r[0] * (0.5 + 0.5 * w) + fat * more, r[1] + fat * more * 0.7, r[2] * (0.6 + 0.4 * w) + fat * more); };
  f.tube({.part = "neck", .bones = listOf<Str>("Chest", N, "Head"), .keys = {
    {.p = {0, lerp(chest[1], n0[1], 0.6) - 0.02, lerp(chest[2], n0[2], 0.6)}, .r = wide(o.neck[0])},
    {.p = {0, lerp(n0[1], n1[1], 0.5) - 0.008, lerp(n0[2], n1[2], 0.5)}, .r = wide(o.neck[1], 1.2)},
    {.p = m.h(0, m.F.at[0] * 0.45, 0), .r = S(o.neck[2], hs)},
  }, .k = 0.04});
  head(k, m);
  legs(k, {.leg = o.leg, .muscle = o.muscle, .paw = o.paw, .fat = o.fat, .hands = o.hands, .web = o.web});
  f.finer('y', 0, 0.05, 1.5);
  f.finer('y', m.h(0, -0.05, 0)[1], m.h(0, 0.1, 0)[1], 1.5);
  f.finer('z', m.h(0, 0, m.F.base - 0.035)[2], m.h(0, 0, m.z(1) + 0.02)[2], 1.7);
  const List<Str>& tail = k.skel.roles.tail;
  const YZ first = m.q.tail[0], last = m.q.tail.back();
  const V3 hip = k.j("Hips");
  const double T = double(m.q.tail.size()) - 1;
  f.limb("tail", 0.022, [&] {
    List<TubeKey> keys{{.p = {0, lerp(hip[1], first[0], 0.7), lerp(hip[2], first[1], 0.72)}, .r = o.tail(0)}};
    for (size_t i = 0; i < tail.size(); i++) keys.push_back({k.j(tail[i]), o.tail(double(i) / T)});
    keys.push_back({{0, last[0], last[1]}, o.tail(1)});
    f.tube({.part = "tail", .bones = listOf<Str>("Hips", tail), .keys = keys, .k = 0.016});
  });
}

namespace {

/** Where the five toes stand before the ball of a foot: to its side, ahead. */
constexpr V2 TOES[] = {{-0.0285, 0.013}, {-0.0155, 0.026}, {0, 0.031}, {0.0155, 0.026}, {0.0285, 0.013}};
enum class Foot { Paw, Web, Hand };
/** A foot on the ground: a pad and five toes, or a broad paddle with skin between them; of a hand only the palm (its fingers are parts of their own). */
void foot(Flesh& f, const V3& at, const Str& bone, double u, Foot kind) {
  const auto [x, y, z] = at;
  const double top = max(0.0185 * sqrt(u), y * 0.9);
  if (kind == Foot::Hand) return f.ball({.part = "paw", .bone = bone, .at = {x, top * 0.92, z + 0.001}, .r = {0.027 * u, top * 0.9, 0.028 * u}, .k = 0.012});
  if (kind == Foot::Web) {
    f.ball({.part = "paw", .bone = bone, .at = {x, top * 0.72, z + 0.012 * u}, .r = {0.042 * u, top * 0.68, 0.04 * u}, .k = 0.012});
    for (const auto& [dx, dz] : TOES) f.tube({.part = "paw", .bones = {bone}, .keys = {
      {.p = {x + dx * 0.6 * u, top * 0.95, z + 0.004 * u}, .r = 0.0085 * u},
      {.p = {x + dx * 1.3 * u, top * 0.68, z + (dz + 0.03) * u}, .r = {0.0085 * u, min(0.0095 * u, top * 0.66)}},
    }, .k = 0.005});
    return;
  }
  f.ball({.part = "paw", .bone = bone, .at = {x, top * 0.92, z - 0.002}, .r = {0.031 * u, top * 0.9, 0.03 * u}, .k = 0.012});
  for (const auto& [dx, dz] : TOES) f.ball({.part = "paw", .bone = bone, .at = {x + dx * u, top * 0.66, z + dz * u}, .r = {0.0088 * u, min(top * 0.64, 0.0145 * u), 0.0175 * u}, .k = 0.0035});
}

}  // namespace

void legs(Kit& k, const LegLook& o) {
  Flesh& f = k.flesh;
  const double u = o.leg, w = o.muscle, fat = o.fat, pw = o.paw;
  const auto mid = [](const V3& a, const V3& b, double v) { return V3{lerp(a[0], b[0], v), lerp(a[1], b[1], v), lerp(a[2], b[2], v)}; };
  const auto plus = [](const V3& a, double x, double y, double z) { return V3{a[0] + x, a[1] + y, a[2] + z}; };
  f.both([&] {
    const V3 bl = k.j("LeftBlade"), sh = k.j("LeftUpperArm"), el = k.j("LeftForearm"), wr = k.j("LeftHand"), ba = k.j("LeftPaw"), hp = k.j("LeftThigh"), kn = k.j("LeftShin"), ho = k.j("LeftFoot"), bt = k.j("LeftToe");
    f.limb("fore", 0.035, [&] {
      f.tube({.part = "foreleg", .bones = {"LeftBlade", "LeftUpperArm", "LeftForearm", "LeftHand", "LeftPaw"}, .keys = {
        {.p = {bl[0] * 0.82, lerp(sh[1], bl[1], 0.6), lerp(sh[2], bl[2], 0.6)}, .r = {0.032 * w * u + fat, 0.062 * u}},
        {.p = {sh[0] * 0.96, sh[1] + 0.008, sh[2] - 0.022 * u}, .r = {0.043 * w * u + fat, 0.058 * u + fat * 0.5}},
        {.p = plus(el, 0, 0.012 * u, 0.008 * u), .r = {0.036 * u + fat * 0.7, 0.042 * u, 0.046 * u + fat * 0.6}},
        {.p = plus(mid(el, wr, 0.5), 0, 0, 0.004), .r = {0.0265 * u + fat * 0.4, 0.029 * u, 0.03 * u + fat * 0.4}},
        {.p = plus(wr, 0, 0.004, 0), .r = {0.022 * u * (0.7 + 0.3 * pw), 0.0225 * u}},
        {.p = {ba[0], max(ba[1] + 0.012 * u, 0.026 * u), ba[2] - 0.016 * u}, .r = {0.026 * u * pw, 0.0195 * u}},
      }, .k = 0.016, .side = {1, 0, 0}});
      foot(f, ba, "LeftPaw", u * pw, o.hands ? Foot::Hand : o.web ? Foot::Web : Foot::Paw);
    });
    f.limb("hind", 0.04, [&] {
      f.tube({.part = "hindleg", .bones = {"LeftThigh", "LeftShin", "LeftFoot"}, .keys = {
        {.p = {hp[0] * 0.8, hp[1] + 0.01, hp[2] + 0.002}, .r = {0.046 * w * u + fat, 0.078 * u, 0.08 * u}},
        {.p = plus(mid(hp, kn, 0.6), 0.002, 0, -0.022 * u), .r = {0.052 * w * u + fat, 0.066 * u, 0.074 * u + fat * 0.6}},
        {.p = plus(mid(kn, ho, 0.28), 0.003, 0, 0.004), .r = {0.038 * u + fat * 0.6, 0.043 * u, 0.047 * u + fat * 0.6}},
        {.p = mid(kn, ho, 0.72), .r = {0.025 * u + fat * 0.2, 0.029 * u, 0.03 * u}},
        {.p = plus(ho, 0, 0.004, 0.006), .r = {0.0215 * u, 0.0225 * u, 0.024 * u}},
      }, .k = 0.016, .side = {1, 0, 0}});
      // the sole, from the heel to the ball
      f.tube({.part = "paw", .bones = {"LeftFoot", "LeftToe"}, .keys = {
        {.p = {ho[0], min(ho[1], 0.024 * u), ho[2] + 0.002}, .r = {0.0195 * u * pw, 0.022 * u}},
        {.p = {lerp(ho[0], bt[0], 0.55), 0.022 * u, lerp(ho[2], bt[2], 0.55)}, .r = {0.022 * u * pw, 0.0215 * u}},
        {.p = {bt[0], 0.02 * u, bt[2] - 0.004}, .r = {0.028 * u * pw, 0.0195 * u}},
      }, .k = 0.012, .side = {1, 0, 0}});
      foot(f, bt, "LeftToe", u * pw * 0.96, o.web ? Foot::Web : Foot::Paw);
    });
    // the muscles are drawn in: the shoulder's edge, the haunch, the thigh
    f.crease({plus(bl, 0.02, -0.01, -0.05 * u), V3{sh[0] + 0.03, lerp(bl[1], sh[1], 0.55), sh[2] - 0.095 * u}, plus(el, 0.03, 0.03 * u, -0.045 * u)}, 0.013 * u, 0.0075 * u);
    f.crease({plus(hp, 0.01, 0.075 * u, 0.066 * u), plus(hp, 0.03, -0.03 * u, 0.1 * u), plus(kn, 0.03, 0.03 * u, 0.034 * u)}, 0.014 * u, 0.0085 * u);
  });
}
void claws(Kit& k, double u, double len, const ClawLook& o) {
  for (const bool fore : {true, false}) {
    if (fore && o.hands) continue;
    const Str bone = fore ? "Paw" : "Toe";
    const auto [x, y, z] = k.j("Left" + bone);
    const double s = fore ? u : 0.96 * u, l = len * (fore ? o.fore : o.hind), top = max(0.0185 * sqrt(u), y * 0.9);
    List<V3> at;
    for (const auto& [dx, dz] : TOES) at.push_back({x + dx * s * (o.web ? 1.3 : 1), top * 0.62, z + (dz + (o.web ? 0.036 : 0.0125)) * s});
    if (l > 0) k.claws(bone, at, l, o.thick * sqrt(s), {.drop = 0.5});
  }
}
void fingers(Kit& k, double u, double len) {
  const V3 paw = k.j("LeftPaw");
  const double x = paw[0], z = paw[2], top = 0.017;
  k.sides([&](int s, const Str& side) {
    const auto skin = k.chain({side + "Paw", side + "Fingers"});
    const Skin tip = k.on(side + "Fingers");
    constexpr double spread[] = {-52, -22, 2, 25, 56}, long_[] = {0.72, 0.95, 1.05, 0.98, 0.76};
    for (int i = 0; i < 5; i++) {
      const double a = spread[i], l = len * u * long_[i];
      const Vec3 d(s * sin((a * PI) / 180), 0, cos((a * PI) / 180)), root(s * (x + (i - 2) * 0.0088 * u), top, z + (0.014 - 0.0022 * pow(i - 2, 2)) * u);
      const auto at = [&](double f, double y) { return Vec3(root.clone().addScaledVector(d, l * f).setY(y)); };
      sweep(k.sink("finger"), {at(-0.15, top * 0.9), at(0.2, top * 1.05), at(0.52, top * 0.95), at(0.8, 0.0085 * u), at(1, 0.0068 * u)}, [&](double f) { return Girth(0.0072 * u * (1 - 0.32 * f + 0.14 * exp(-pow((f - 0.5) / 0.14, 2)))); }, skin, {.cols = 7, .caps = true});
      k.spike("claw", {at(0.9, 0.0085 * u), at(1.14, 0.0095 * u), at(1.32, 0.0025)}, 0.0034 * u, tip, {.cols = 5, .steps = 3});
    }
  });
}

// ---- the coat --------------------------------------------------------------------------------------------------------------------------------------
double jag(const Spot& p, double gap, double seed) {
  const double v = p.along / gap + 1.6 * noise(p.x, p.y, p.z, gap * 1.7, seed) + p.side * 0.37, i = floor(v), f = v - i, big = 0.45 + 0.75 * hash(i * 7.3 + p.side * 3.1 + seed);
  return (f < 0.74 ? f / 0.74 : (1 - f) / 0.26) * big - 0.4;
}
double fringe(const Spot& p, double n, double seed) {
  const double v = ((p.round * p.side + 180) / 360) * n + 0.8 * noise(p.x, p.y, p.z, 0.05, seed), i = floor(v), f = v - i;
  return (1 - abs(f * 2 - 1)) * (0.45 + 0.75 * hash(i * 5.7 + p.side + seed)) - 0.4;
}
void combed(Spot& p, const Build& m) {
  const V3 o = m.h(0, 0, 0);
  const double hy = o[1], hz = o[2];
  const auto to = [&](double along, double across) { p.along = along, p.past = 0, p.girth = 1, p.round = (across * 180) / PI; };
  if (p.part == "head" || p.part == "cheek") to(-(p.z - hz), atan2(p.y - hy - 0.03 * m.hs, abs(p.x)) * 0.07 * m.hs);
  else if (p.part == "muzzle" || p.part == "jaw") to(-(p.z - hz), atan2(p.y - hy, abs(p.x)) * 0.045 * m.hs);
  else if ((p.part == "trunk" || p.part == "neck") && abs(p.nz) > 0.62) to(-p.y, abs(p.x));
  else if (p.part == "paw") to(p.z + p.y, p.x);
}

namespace {

/** How long the locks of a brush `l` thick are. */
double LOCK(double l) { return 0.05 * sqrt(l); }
/** The brush of a tail, in rows round it. */
void brushed(Kit& k, const Build& m, double l, double rise) {
  List<Vec3> way = mapped(k.skel.roles.tail, [&](const Str& b) { return v3(k.j(b)); });
  way.push_back(Vec3(0, m.q.tail.back()[0], m.q.tail.back()[1]));
  const Curve c(way);
  const double len = LOCK(l);
  const int rows = int(max(5.0, round((m.far - len * 0.5) / (len * 0.5))));
  const auto skin = k.chain(k.skel.roles.tail);
  for (int i = 0; i <= rows; i++) {
    const double f = lerp(0.03, 0.985, double(i) / rows);
    const Vec3 p = c(f), t = c(min(1.0, f + 0.03)).sub(c(max(0.0, f - 0.03))).normalize(), u = Vec3(1, 0, 0).cross(t).negate().normalize();
    const double r = max(0.012, k.flesh.onto(p.clone().addScaledVector(u, 0.05)).p.distanceTo(p));
    const int n = int(max(6.0, round((TAU * r) / (0.021 * sqrt(l)))));
    for (int j = 0; j < n; j++) {
      const double q = ((j + (i % 2) * 0.5 + 0.25 * hash(i * 3.1 + j)) / n) * TAU, v = 0.88 + 0.26 * hash(i * 7 + j * 1.7), end = i >= rows - 1 ? 0.4 : 1;
      const Vec3 a = Vec3(sin(q), 0, 0).addScaledVector(u, cos(q));
      const Onto at = k.flesh.onto(p.clone().addScaledVector(a, r * 1.05));
      const Vec3 d = t.clone().addScaledVector(at.n, -t.dot(at.n) * end).normalize().multiplyScalar(1 - rise).addScaledVector(at.n, rise * end);
      k.lock(at.p.clone().addScaledVector(at.n, -0.004), d, {.len = len * v * (i == rows ? 1.15 : 1), .wide = ((TAU * r) / n) * 0.86, .thick = 0.36, .flat = Vec3().crossVectors(at.n, d), .skin = skin, .points = 4, .on = "brush", .belly = 0.45});
    }
  }
}

}  // namespace

void fur(Kit& k, const Build& m, const FurLook& o) {
  const double much = o.fur, hs = m.hs, g = 0.8 + 0.2 * much, back = o.back;
  const auto L = [&](double x) { return x * (0.35 + 0.65 * much); };
  if (o.tail) brushed(k, m, o.tail, o.tailRise);
  if (much < 0.15) return;
  using Q = const ShagAt&;
  const ShagOptions c{.wide = 0.02 * g, .thick = 0.32, .points = 4, .belly = 0.4, .vary = 0.5};
  ShagOptions coat = c, under = c, behind = c;
  coat.len = L(0.064), coat.gap = 0.041, coat.rise = 0.06, coat.droop = 0.05;
  coat.way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.2, -0.55 * abs(n.x) - 0.12, -0.75 - 0.6 * max(0.0, n.y)); };
  k.shag([&](Q q) { return q.n.y < -0.45 ? 0 : (q.part == "trunk" && q.s > 0.05) || (q.part == "neck" && q.s < 0.85) ? back : (q.part == "hindleg" && q.s < 0.5) || (q.part == "foreleg" && q.s < 0.42) ? back * 0.95 : 0; }, coat);
  under.len = L(0.052), under.wide = 0.017 * g, under.gap = 0.034, under.rise = 0.3, under.seed = 1;
  under.way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.25, -1, -0.55); };
  k.shag([](Q q) { return (q.part == "trunk" || q.part == "neck") && q.n.y < -0.3 && q.s > 0.12 ? 0.85 : 0; }, under);
  behind.len = L(0.038), behind.wide = 0.0145 * g, behind.gap = 0.027, behind.rise = 0.25, behind.seed = 2;
  behind.way = [] { return Vec3(0, -1, -0.4); };
  k.shag([](Q q) { return q.part == "foreleg" && q.s > 0.3 && q.s < 0.62 && q.n.z < -0.4 ? 0.9 : q.part == "hindleg" && q.s > 0.25 && q.s < 0.7 && q.n.z < -0.5 ? 0.9 : 0; }, behind);
  const double ck = o.cheeks;
  if (ck > 0) k.sides([&](int s) {
    const auto [cx, cy, cz] = m.F.cheek.at;
    const double rx = m.F.cheek.r[0], ry = m.F.cheek.r[1], b = k.b("cheeks");
    for (int i = 0; i < 10; i++) {
      const double f = i / 9.0;
      const Onto at = k.flesh.onto(m.h(s * (cx * (0.6 + 0.4 * b) + rx * b * lerp(0.9, 0.35, f)), cy + ry * lerp(0.75, -0.75, f), cz - 0.012 + 0.012 * sin(f * 9)));
      k.lock(at.p, {s * lerp(0.95, 0.4, f), lerp(0.1, -0.8, f), -0.6}, {.len = 0.042 * ck * hs * lerp(0.75, 1.1, sin(PI * f)) * (0.4 + 0.6 * much), .wide = 0.0125 * hs, .thick = 0.36, .droop = 0.12, .flat = {0, 1, -0.4}, .skin = k.on("Head"), .points = 4});
    }
  });
}
double showing(const Build& m, double l) { return (0.72 * LOCK(l)) / m.far; }
void tufts(Kit& k, const Build& m, const Str& on, double len) {
  const Face::Ear& e = m.F.ear;
  const double big = k.b("ears"), hs = m.hs;
  k.sides([&](int s, const Str& side) {
    for (const auto& [x, l] : {V2{-0.35, 0.85}, V2{0.05, 1.05}, V2{0.4, 0.8}})
      k.lock(m.h(s * (e.at[0] + (x * e.wide + e.way[0] * e.len * 0.1) * big), e.at[1] - 0.002, e.at[2] + e.wide * 0.35 * big), {s * (e.way[0] + x * 0.5), e.way[1], e.way[2] + 0.12},
        {.len = e.len * 0.68 * l * len * big * hs, .wide = e.wide * 0.24 * big * hs, .thick = 0.4, .flat = {1, 0, 0}, .skin = k.on(side + "Ear"), .points = 4, .on = on});
  });
}

// ---- how they stand up, sit and use their hands ----------------------------------------------------------------------------------------------------
namespace {

const Vec3 X(1, 0, 0), Y(0, 1, 0), Z(0, 0, 1);
/** Some points of the skin with the bones that move them, by skeleton: how low a body lies in a pose. */
struct Hide { Vec3 at; List<std::pair<int, double>> bones; };
struct Hides { List<Hide> all; };
const LegDef& legBy(const Skel& s, std::string_view id) {
  for (const LegDef& l : s.legs) if (l.id == id) return l;
  throw Refused("no leg by the name " + Str(id));
}

}  // namespace

void remember(Kit& k) {
  const FleshMesh& m = *k.skinMesh;
  const int n = int(m.pos.size() / 3);
  constexpr std::string_view LIMBS[] = {"Arm", "Forearm", "Hand", "Paw", "Fingers", "Thigh", "Shin", "Foot", "Toe", "Tail", "Jaw", "Tongue", "Ear"};
  const auto limb = mapped(k.skel.names, [&](const Str& b) { return std::any_of(std::begin(LIMBS), std::end(LIMBS), [&](std::string_view w) { return b.find(w) != Str::npos; }) ? 1 : 0; });
  Hides out;
  for (int v = 0; v < n; v += int(max(1.0, round(n / 1500.0)))) {
    List<std::pair<int, double>> bones;
    for (int j = 0; j < 4; j++) if (m.sw[v * 4 + j] > 0) bones.push_back({m.si[v * 4 + j], m.sw[v * 4 + j]});
    if (std::all_of(bones.begin(), bones.end(), [&](const auto& b) { return !limb[b.first]; })) out.all.push_back({Vec3(m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]), std::move(bones)});
  }
  k.skel.kept.set<Hides>(std::move(out));
}
Now::Now(const APose& p, const ClipContext& a) : p(p) {
  const Skel& s = p.skel;
  Quat t;
  for (size_t i = 0; i < s.names.size(); i++) {
    const Quat* said = p.turns.get(s.names[i]);
    Quat own = said ? *said : Quat();
    const int up = s.parent[i];
    if (up < 0) {
      own.premultiply(t.setFromAxisAngle(Z, p.roll * DEG)).premultiply(t.setFromAxisAngle(X, -p.up * DEG)).premultiply(t.setFromAxisAngle(Y, p.left * DEG));
      q.push_back(own);
      o.push_back(s.at[i].clone().add(Vec3(p.x, p.y, p.z).multiplyScalar(a.L)));
    } else {
      q.push_back(q[up].clone().multiply(own));
      o.push_back(s.at[i].clone().sub(s.at[up]).applyQuaternion(q[up]).add(o[up]));
    }
  }
}
Vec3 Now::at(std::string_view bone, const Pt& place) const {
  const int i = p.skel.index[bone];
  return place ? Vec3(Vec3(place).sub(p.skel.at[i]).applyQuaternion(q[i]).add(o[i])) : o[i];
}
double Now::lowest() const {
  double low = INF;
  if (const Hides* hides = p.skel.kept.find<Hides>()) for (const Hide& h : hides->all) {
    double y = 0;
    for (const auto& [i, w] : h.bones) y = y + w * h.at.clone().sub(p.skel.at[i]).applyQuaternion(q[i]).add(o[i]).y;
    low = min(low, y);
  }
  return std::isfinite(low) ? low : 0;
}
void settle(APose& p, const ClipContext& a, double k, double sink) { p.y += k * (-Now(p, a).lowest() / a.L - sink); }
void reach(APose& p, const ClipContext& a, std::string_view id, const Vec3& to, double k, const LegSet& o) {
  const LegDef& l = legBy(p.skel, id);
  const Vec3& r = p.skel.where(l.toe);
  const LegPose& g = p.legs.at(id);
  p.leg(id, {.out = lerp(g.out, ((to.x - r.x) * l.side) / a.L, k), .up = lerp(g.up, (to.y - r.y) / a.L, k), .ahead = lerp(g.ahead, (to.z - r.z) / a.L, k), .flat = lerp(g.flat, 0, k), .free = 0});
  p.leg(id, o);
}
void hands(APose& p, const ClipContext& a, double k, const HandsWay& at, const Fn<V3(int side)>& own) {
  const Now now(p, a);
  const Vec3 mid = now.at("LeftUpperArm").lerp(now.at("RightUpperArm"), 0.5);
  const Quat turn = Quat().setFromAxisAngle(Y, p.left * DEG);
  for (const int g : {1, -1}) {
    const V3 e = own ? own(g) : V3{0, 0, 0};
    reach(p, a, g > 0 ? "FL" : "FR", Vec3((at.apart + e[0]) * g, at.up + e[1], at.ahead + e[2]).multiplyScalar(a.L).applyQuaternion(turn).add(mid), k, {.curl = at.curl * k, .splay = at.splay * k});
  }
}
void tidy(APose& p, const ClipContext& a, double sink) {
  if (p.lie > 0 || p.muzzle) return;
  const double low = Now(p, a).lowest() + sink;
  if (low < 0) p.y -= low / a.L;
  const Now now(p, a);
  const Skel& s = p.skel;
  for (const LegDef& l : s.legs) {
    LegPose& g = p.legs[l.id];
    const List<Vec3> js = mapped(listOf<Str>(l.bones, l.toe), [&](const Str& b) { return s.where(b); });
    double all = 0;
    for (size_t i = 1; i < js.size(); i++) all = all + js[i].distanceTo(js[i - 1]);
    const double long_ = 0.985 * all;
    const Vec3 &ball = js.back(), hip = now.at(l.bones[0]);
    Vec3 to(ball.x + g.out * l.side * a.L, ball.y + g.up * a.L, ball.z + g.ahead * a.L);
    const Vec3 d = to.clone().sub(hip);
    const double far = d.length();
    if (far > long_) {
      to.copy(hip).addScaledVector(d, long_ / far);
      g.out = ((to.x - ball.x) * l.side) / a.L, g.up = (to.y - ball.y) / a.L, g.ahead = (to.z - ball.z) / a.L;
    }
  }
}
AnimalClip tidied(const AnimalClip& c) {
  return c.with({.fn = [first = c.fn](APose& p, double t, double u, const ClipContext& a) { first(p, t, u, a); tidy(p, a); }});
}
void upright(APose& p, const ClipContext& a, double k, const UprightWay& o) {
  const Skel& s = p.skel;
  const V3 hip = s.j("LeftThigh"), kn = s.j("LeftShin"), ho = s.j("LeftFoot"), bt = s.j("LeftToe");
  const double long_ = hypot(hip[1] - kn[1], hip[2] - kn[2]) + hypot(kn[1] - ho[1], kn[2] - ho[2]), up = 78 + o.lean, crouch = o.crouch, tip = o.tip * DEG, sole = hypot(ho[1] - bt[1], ho[2] - bt[2]);
  p.up += up * k;
  p.spine({.arch = 6 * k});
  p.hips(10 * k);
  // (its tail lies on the ground behind it and does not come through between its legs)
  p.tail({.up = 0.78 * up * k});
  p.neck({.up = -0.5 * up * k}).head({.up = -0.42 * up * k});
  const Vec3 now = Now(p, a).at("LeftThigh");
  const double y = lerp(hip[1], ho[1] * 0.6 + sole * sin(tip) + (0.96 - 0.34 * crouch) * long_, k), z = lerp(hip[2], lerp(ho[2], bt[2], 0.45 + 0.4 * sin(tip)) + o.ahead * a.L, k);
  p.y += (y - now.y) / a.L;
  p.z += (z - now.z) / a.L;
  p.shift("H", {.out = 0.06 * k, .tip = o.tip * k, .splay = 10 * k, .toe = 10 * k});
  p.leg("H", {.lay = k * (1 - min(1.0, o.tip / 30))});
}
void squat(APose& p, const ClipContext& a, double k, double up) {
  p.up += up * k;
  p.spine({.arch = 26 * k});
  p.hips(26 * k);
  // (well back: a tail that passes straight down is laid on the ground to the other side)
  p.tail({.up = (0.66 * up + 38) * k, .curl = -56 * k});
  p.neck({.up = -0.4 * up * k}).head({.up = -0.38 * up * k});
  settle(p, a, k);
  const Vec3 hip = Now(p, a).at("LeftThigh");
  const V3 bt = p.skel.j("LeftToe");
  // (the feet stay where they stood, and the rump comes to them)
  p.z += k * ((bt[2] - hip.z) / a.L - 0.42);
  p.shift("H", {.out = 0.2 * k, .splay = 34 * k, .toe = 16 * k});
  p.leg("H", {.lay = k});
}

namespace {

using A = ClipContext;
/** Arms that hang before the chest of one that stands up, wrists loose. */
void hung(APose& p, const A& a, double k, double more = 0) { hands(p, a, k, {.ahead = 0.34, .up = -0.3 + more, .apart = 0.24, .curl = 34}); }
/** How far up the tail is carried as it stands, degrees from level (0 for one that hangs). */
double high(const APose& p, const A& a) {
  const List<Str>& T = p.skel.roles.tail;
  const V3 r = p.skel.j(T[0]), e = p.skel.j(T.back());
  return max(0.0, atan2(e[1] - r[1], r[2] - e[2]) / DEG + orElse(a.manner.tail, 0.0));
}
/** On its rump with its hands in its lap, `k` of the way. */
void lap(APose& p, const A& a, double k, double m = 0) {
  squat(p, a, k, 44);
  hands(p, a, ramp(k, 0.3, 0.95), {.ahead = 0.4, .up = -0.62 + m, .apart = 0.2, .curl = 30});
}

}  // namespace

OwnClips standing(const Str& label, double tall) {
  return {
    {"RiseUp", clip(label + ": up", "tricks", 1.1, false, [=](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double d = hold(t, 0, 0.22, 0.26, 0.5), k = keys(t, {{0.18, 0}, {0.75, 1.05}, {0.92, 0.985}, {1.1, 1}});
      p.y -= 0.1 * d;
      p.neck({.up = tall * k});
      upright(p, a, k);
      hung(p, a, ramp(t, 0.16, 0.55));
      p.tail({.up = 12 * k});
    }, {.into = "Upright"})},
    {"Upright", clip(label, "tricks", 6, true, [=](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double l = keys(t, {{0, 0}, {0.5, 0}, {0.9, 38}, {2.1, 34}, {2.6, -30}, {3.9, -40}, {4.6, 0}, {6, 0}});
      p.neck({.up = tall + 2 * wave(u * 3), .left = l * 0.5}).head({.left = l * 0.55, .tilt = 6 * hold(t, 4.4, 4.8, 5.3, 5.8)});
      p.spine({.left = l * 0.1});
      p.x += 0.02 * wave(u);
      upright(p, a, 1, {.lean = 1.5 * wave(u * 2)});
      hung(p, a, 1, 0.02 * wave(u * 3));
      p.head({.up = 5 * wave(t * 3) * hold(t, 4.5, 4.7, 5.4, 5.8)});
      p.ears({.back = -12, .turn = 14 * hold(t, 1.2, 1.4, 1.9, 2.1)});
      p.tail({.up = 12, .wave = 4, .at = u});
      p.blink(blinks(t, 0.7, 2.35, 4.3, 5.6));
    })},
    {"DropDown", clip(label + ": down", "tricks", 0.85, false, [=](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = 1 - keys(t, {{0, 0}, {0.55, 1.02}, {0.85, 1}}), land = hold(t, 0.42, 0.55, 0.58, 0.85);
      p.neck({.up = tall * k});
      p.y -= 0.09 * land;
      upright(p, a, k);
      hung(p, a, 1 - ramp(t, 0.2, 0.52));
      p.tail({.up = 12 * k});
    }, {.into = "Idle"})},
  };
}
AnimalClip SCARED() {
  const AnimalClip& plan = QUADRUPED()["Scared"];
  return plan.with({.fn = [first = plan.fn](APose& p, double t, double u, const A& a) {
    first(p, t, u, a);
    const double f = max(0.0, 1 - high(p, a) / 44);
    p.tail({.up = 44 * f, .curl = 30 * f});
  }});
}
OwnClips CURLED() {
  OwnClips all;
  for (const Str n : {"FallAsleep", "Sleep"}) {
    const AnimalClip& plan = QUADRUPED()[n];
    all.emplace_back(n, plan.with({.fn = [first = plan.fn, asleep = n == "Sleep"](APose& p, double t, double u, const A& a) {
      first(p, t, u, a);
      const double k = asleep ? 1 : ramp(t, 0.5, 2.3);
      p.spine({.left = 46 * k});
      p.neck({.left = 34 * k}).head({.left = 26 * k});
      // (a tail carried high is laid down for it)
      p.tail({.up = -(high(p, a) + 8) * k});
      p.tail({.left = 30 * k, .sweep = 96 * k});
      p.shift("F", {.ahead = -0.2 * k});
    }}));
  }
  return all;
}
OwnClips SITTING() {
  return {
    {"SitDown", clip("Sit down", "rest", 1.2, false, [](APose& p, double t, double, const A& a) { carried(p, a); lap(p, a, keys(t, {{0, 0}, {0.9, 1.03}, {1.2, 1}})); }, {.into = "Sit"})},
    {"Sit", clip("Sit", "rest", 5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.neck({.up = 1.5 * wave(u * 2), .left = 10 * wave(u)}).head({.left = 9 * wave(u), .tilt = 7 * wave(u + 0.3)});
      p.spine({.arch = 1.4 * wave(u * 2)});
      lap(p, a, 1, 0.02 * wave(u * 2));
      p.tail({.wave = 5, .at = u});
      p.ears({.turn = 16 * hold(t, 2, 2.2, 2.8, 3.1)}, 'L');
      p.blink(blinks(t, 0.8, 2.6, 4.1));
    })},
    {"StandUp", clip("Stand up from sitting", "rest", 1, false, [](APose& p, double t, double, const A& a) { carried(p, a); lap(p, a, keys(t, {{0, 1}, {0.8, -0.02}, {1, 0}})); }, {.into = "Idle"})},
  };
}
AnimalClip JUMP() { return tidied(QUADRUPED()["Jump"]); }
AnimalClip DIG() {
  return clip("Dig", "tricks", 2.4, true, [](APose& p, double t, double, const A& a) {
    carried(p, a);
    const double b = hold(t, 1.55, 1.7, 2.1, 2.3), w = 1 - b;
    p.up -= 9 + 1.5 * wave(t * 2.5);
    p.y -= 0.16;
    p.z -= 0.03 * wave(t * 2.5);
    p.shift("F", {.out = 0.04});
    p.neck({.up = -16, .left = 5 * wave(t * 1.25)}).head({.up = 4 + 3 * wave(t * 2.5 + 0.2), .left = 5 * wave(t * 1.25 + 0.1)});
    p.hips(6 * wave(t * 2.5), 4 * wave(t * 1.25));
    for (const auto& [id, at] : {std::pair("FL", 0.0), std::pair("FR", 0.5)}) {
      // forward through the air, back along the ground
      const double s = t * 1.25 * 2 + at, air = max(0.0, wave(s));
      p.shift(id, {.up = 0.22 * air * w, .ahead = 0.1 + (0.05 - 0.26 * wave(s + 0.25)) * w, .flex = 46 * air * w});
      p.leg(id, {.flat = 1 - 0.7 * air * w, .curl = 30 * air * w});
    }
    for (const auto& [id, at] : {std::pair("HL", 0.0), std::pair("HR", 0.5)}) { const double s = max(0.0, wave(t * 2.5 + at)) * b; p.shift(id, {.up = 0.13 * s, .ahead = 0.1 * b - 0.34 * s, .tip = 30 * s}); }
    p.ears({.back = 12});
    p.tail({.up = 8, .wave = 5, .at = t * 1.25});
    p.blink(0.35 + 0.5 * b);
  }, {.tempo = true});
}

// ---- what they wear --------------------------------------------------------------------------------------------------------------------------------
Shell shell(Kit& k, const Pts& line, const ShellLook& o) {
  const Curve c = curve(line);
  const int rows = o.rows, n = k.n(o.cols);
  constexpr int N = 48;
  const bool closed = !o.arc;
  const double off = o.off + o.thick;
  Shell s{.closed = closed, .thick = o.thick};
  List<Vec3> all;
  for (int i = 0; i <= rows; i++) {
    const double f = double(i) / rows;
    const Vec3 p = c(f), z = c(min(1.0, f + 0.03)).sub(c(max(0.0, f - 0.03))).normalize(), up = UP.clone().addScaledVector(z, -z.y).normalize(), x = Vec3().crossVectors(up, z).normalize();
    const auto a = k.ring(p, z, N, 0, false), b = k.ring(p, z, N, 0, true);
    const Doubles far = mapped(a, [&](const RingPoint& q, int j) { const double d = q.p.distanceTo(p); return max(d, min(b[j].p.distanceTo(p), d + o.most)); });
    Doubles d = far;
    for (int e = 0; e < 2; e++) d = mapped(Doubles(d), [&](double v, int j) { return max(far[j], 0.25 * d[(j + 1) % N] + 0.5 * v + 0.25 * d[(j + N - 1) % N]); });
    const V2 arc = o.arc ? o.arc(f) : V2{0, 360};
    List<Vec3> row, nr;
    List<Skin> sk;
    for (int j = 0; j < (closed ? n : n + 1); j++) {
      const double deg = lerp(arc[0], arc[1], double(j) / n), g = (mod(mod(deg, 360) + 360, 360) / 360) * N, t = g - floor(g);
      const int m = int(floor(g)) % N;
      const Vec3 way = up.clone().multiplyScalar(cos(deg * DEG)).addScaledVector(x, sin(deg * DEG)), q = p.clone().addScaledVector(way, lerp(d[m], d[(m + 1) % N], t) + off + (o.flare ? o.flare(f, deg) : 0));
      Skin s1 = k.skinAt(q);
      const Skin s2 = k.trunkAt(q);
      const double w = way.y > -0.2 ? 0.55 : 0.2;
      for (int e = 0; e < BONE_COUNT; e++) s1[e] = float(lerp(s2[e], s1[e], w));
      row.push_back(q), nr.push_back(way), sk.push_back(s1), all.push_back(q);
    }
    s.grid.push_back(std::move(row)), s.nor.push_back(std::move(nr)), s.skin.push_back(std::move(sk));
  }
  k.press(all, 0.032);
  return s;
}
void band(Kit& k, const Str& channel, const Shell& s, const std::array<int, 2>& rows, const BandLook& o) {
  const int a = rows[0], R = rows[1] - a + 1, C = int(s.grid[0].size()), c0 = o.cols ? (*o.cols)[0] : 0, c1 = o.cols ? (*o.cols)[1] : s.closed ? C : C - 1;
  const bool whole = s.closed && !o.cols;
  const int nc = whole ? C : c1 - c0 + 1;
  const auto draw = [&](const Str& on, double lift, double sign) {
    Floats P(R * nc * 3), H(P.size());
    for (int i = 0; i < R; i++) for (int j = 0; j < nc; j++) {
      const int e = (c0 + j) % C, at = (i * nc + j) * 3;
      const Vec3 &n = s.nor[a + i][e], p = s.grid[a + i][e].clone().addScaledVector(n, lift);
      for (int x = 0; x < 3; x++) P[at + x] = float(p[x]), H[at + x] = float(n[x] * sign);
    }
    addGrid(k.sink(on), R, nc, P, [&](int i, int j) -> const Skin& { return s.skin[a + i][(c0 + j) % C]; }, {.closed = whole, .hint = &H});
  };
  draw(channel, o.lift, 1);
  if (!s.closed && !o.lift) draw(o.lining.empty() ? channel : o.lining, -s.thick, -1);
}
void hem(Kit& k, std::string_view channel, const Shell& s, double w, std::string_view which) {
  const int R = int(s.grid.size()) - 1, C = int(s.grid[0].size()) - 1;
  using At = std::array<int, 2>;
  const auto line = [&](const List<At>& e, bool closed) {
    const int n = int(e.size());
    sweep(k.sink(channel), mapped(e, [&](const At& q) { return Vec3(s.grid[q[0]][q[1]].clone().addScaledVector(s.nor[q[0]][q[1]], -s.thick * 0.4)); }), w, [&](const Vec3&, double f) {
      const At& q = e[min(n - 1, int(round(f * (closed ? n : n - 1))) % n)];
      return s.skin[q[0]][q[1]];
    }, {.closed = closed, .cols = 6, .caps = !closed});
  };
  if (which != "sides") for (int i : {0, R}) line(filled(C + 1, [&](int j) { return At{i, j}; }), s.closed);
  if (which != "rows" && !s.closed) for (int j : {0, C}) line(filled(R + 1, [&](int i) { return At{i, j}; }), false);
}
OnShell on(const Shell& s, double f, double g) {
  const int i = int(round(clamp(f, 0, 1) * (double(s.grid.size()) - 1))), C = int(s.grid[0].size()), j = s.closed ? int(round(g * C)) % C : int(round(clamp(g, 0, 1) * (C - 1)));
  return {s.grid[i][j], s.nor[i][j], s.skin[i][j]};
}
void seam(Kit& k, std::string_view channel, const Shell& s, const List<V2>& way, double w, double lift) {
  List<Vec3> all, pts;
  for (size_t i = 1; i < way.size(); i++) for (double f : {0.0, 0.02, 0.2, 0.4, 0.6, 0.8, 0.98}) {
    const V2 &a = way[i - 1], &b = way[i];
    const OnShell e = on(s, lerp(a[0], b[0], f), lerp(a[1], b[1], f));
    all.push_back(e.p.clone().addScaledVector(e.n, lift * s.thick));
  }
  for (size_t i = 0; i < all.size(); i++) if (!i || all[i].distanceTo(all[i - 1]) > 1e-4) pts.push_back(all[i]);
  k.cord(channel, pts, w, k.trunkAt, {.cols = 5});
}
void sleeves(Kit& k, const List<Str>& channels, double thick, double to, const Str& cuff) {
  k.sides([&](int s, const Str& side) {
    const Vec3 sh = v3(k.j(side + "UpperArm")), el = v3(k.j(side + "Forearm")), wr = v3(k.j(side + "Hand")), ahead(0, 0, 1);
    const Curve way = curve({sh.clone().lerp(el, 0.25), el, el.clone().lerp(wr, to)});
    const int M = int(channels.size()) * 3;
    const List<Vec3> pts = filled(M + 1, [&](int i) { return way(double(i) / M); });
    const auto far = [&](const Vec3& p, const V3& d, double most) { const auto q = k.flesh.hit(p, d, 0.3); return clamp((q ? *q : p).distanceTo(p), 0.012, most) + thick; };
    const List<Girth> w = mapped(pts, [&](const Vec3& p, int i) {
      const double f = double(i) / M, m = lerp(0.075, 0.05, f);
      const double fore = far(p, {0, 0, 1}, m), hind = far(p, {0, 0, -1}, m), out = far(p, {double(s), 0, 0}, m);
      return Girth(max(fore, hind), out);
    });
    for (int e = 0; e < int(channels.size()); e++) sweep(k.sink(channels[e]), List<Vec3>(pts.begin() + e * 3, pts.begin() + e * 3 + 4), [&](double f) { return w[e * 3 + int(round(f * 3))]; }, k.skinAt, {.cols = 14, .up = ahead});
    const Vec3 &end = pts[M], d = end.clone().sub(pts[M - 1]).normalize();
    sweep(k.sink(cuff.empty() ? channels[0] : cuff), {end.clone().addScaledVector(d, -0.008), end.clone().addScaledVector(d, 0.004)}, Girth(w[M].along * 1.1, w[M].across * 1.1), k.skinAt, {.cols = 14, .caps = true, .up = ahead});
    k.press(pts, 0.035);
  });
}
List<RingPoint> lash(Kit& k, std::string_view channel, const Pts& way, const LashLook& o) {
  const Curve c = curve(way);
  const int n = o.n;
  const auto got = filled(n + 1, [&](int i) { return k.flesh.onto(c(double(i) / n), o.trunk); });
  constexpr V2 prof[] = {{-1, -0.4}, {-1, 0.75}, {-0.8, 1}, {0.8, 1}, {1, 0.75}, {1, -0.4}};
  const int rows = int(std::size(prof));
  Floats P(rows * (n + 1) * 3), H(P.size());
  const auto skins = mapped(got, [&](const Onto& q) { return o.skin ? *o.skin : o.trunk ? k.trunkAt(q.p) : k.skinAt(q.p); });
  for (int j = 0; j <= n; j++) {
    const Onto& q = got[j];
    const Vec3 side = got[min(n, j + 1)].p.clone().sub(got[max(0, j - 1)].p).cross(q.n).normalize();
    for (int i = 0; i < rows; i++) {
      const auto [a, b] = prof[i];
      const Vec3 p = q.p.clone().addScaledVector(side, (a * o.wide) / 2).addScaledVector(q.n, o.off + b * o.thick);
      const int m = (i * (n + 1) + j) * 3;
      for (int e = 0; e < 3; e++) P[m + e] = float(p[e]), H[m + e] = float(q.n[e]);
    }
  }
  addGrid(k.sink(channel), rows, n + 1, P, [&](int, int j) -> const Skin& { return skins[j]; }, {.hint = &H});
  k.press(mapped(got, [](const Onto& q) { return q.p; }), max(0.02, o.wide * 0.7));
  return mapped(got, [&](const Onto& q) { return RingPoint{q.p.clone().addScaledVector(q.n, o.off + o.thick), q.n}; });
}
Mat4 frameAt(const Pt& p, const Pt& n, const Pt& ahead) {
  const Vec3 y = v3(n).normalize();
  Vec3 z = ahead;
  z.addScaledVector(y, -z.dot(y));
  if (z.lengthSq() < 1e-6) z.set(1, 0, 0).addScaledVector(y, -y.x);
  z.normalize();
  return Mat4().makeBasis(Vec3().crossVectors(y, z), y, z).setPosition(v3(p));
}
void pad(Kit& k, std::string_view channel, const Mat4& m, const V3& r, const SkinAt& skin, double square, const Fn<void(Vec3& p)>& warp) {
  const double e = 1 - square;
  Mat4 at = m;
  at.scale(Vec3(r));
  ball(k.sink(channel), at, skin, {.rows = 10, .cols = k.n(16), .warp = [&](Vec3& p) {
    for (int a = 0; a < 3; a++) p[a] = sign(p[a]) * pow(abs(p[a]), e);
    p.divideScalar(max(1.0, p.length() / 1.35));
    if (warp) warp(p);
  }});
}
void turned(Kit& k, std::string_view channel, const Mat4& m, const List<V2>& prof, const Skin& skin, double cols, const Fn<void(Vec3& p, double a, int i)>& warp) { lathe(k.sink(channel), prof, m, skin, {.cols = k.n(cols), .warp = warp}); }
void plate(Kit& k, std::string_view channel, const Mat4& m, const Fn<double(double a)>& outline, double thick, const Skin& skin, const PlateLook& o) {
  lathe(k.sink(channel), {{0.001, -thick}, {0.55, -thick}, {1, -thick * 0.4}, {1, thick * 0.4}, {0.55, thick}, {0.001, thick}}, m, skin, {.cols = o.cols, .warp = [&](Vec3& p, double a) {
    const double r = outline(a), f = hypot(p.x, p.z);
    p.x *= r;
    p.z *= r;
    p.y += o.dome * (1 - f * f) + (o.wave ? o.wave(p, a) : 0);
  }});
}
void hoop(Kit& k, std::string_view channel, const Mat4& m, double r, double w, const Skin& skin, double squash) {
  sweep(k.sink(channel), filled(18, [&](int i) { return Vec3(Vec3(cos((i / 18.0) * TAU) * r, 0, sin((i / 18.0) * TAU) * r * squash).applyMatrix4(m)); }), w, skin, {.closed = true, .cols = 6});
}
void chain(Kit& k, std::string_view channel, const Vec3& a, const Vec3& b, double sag, double link, const Fn<Skin(const Vec3& p)>& skin) {
  const Curve c = curve({a, a.clone().lerp(b, 0.25).add(Vec3(0, -sag * 0.75, 0)), a.clone().lerp(b, 0.5).add(Vec3(0, -sag, 0)), a.clone().lerp(b, 0.75).add(Vec3(0, -sag * 0.75, 0)), b});
  const int n = int(max(4.0, round((a.distanceTo(b) + sag) / (link * 1.35))));
  for (int i = 0; i <= n; i++) {
    const double f = double(i) / n;
    const Vec3 p = c(f), t = c(min(1.0, f + 0.02)).sub(c(max(0.0, f - 0.02))).normalize(), side = Vec3(0, 0, 1).cross(t).lengthSq() > 0.1 ? Vec3(1, 0, 0) : UP;
    k.bead(channel, p, 0.001, skin(p), {.rows = 2, .cols = 4});
    const Vec3 across = i % 2 ? side : Vec3().crossVectors(t, side).normalize();
    sweep(k.sink(channel), filled(8, [&](int j) { return Vec3(p.clone().addScaledVector(t, cos((j / 8.0) * TAU) * link).addScaledVector(across, sin((j / 8.0) * TAU) * link * 0.6)); }), link * 0.24, skin(p), {.closed = true, .cols = 4});
  }
}
Mat4 HatPlace::at(double x, double y, double z) const { return frameAt(place.clone().add(Vec3(x, y, z).multiplyScalar(r)), {0, 1, -0.12}, {0, 0, 1}); }
HatPlace crown(const Kit& k) {
  const Anchor& a = k.need("hat");
  return {a.at, a.r, k.on("Head")};
}

Rec<SliderDef> sliders(const Rec<SliderDef>& own) {
  Rec<SliderDef> all{
    {"legs", {"Legs", 0.6, 1.5}},
    {"trunk", {"Length", 0.75, 1.35}},
    {"bulk", {"Bulk", 0.6, 1.5}},
    {"neck", {"Neck", 0.6, 1.7}},
    {"head", {"Head", 0.7, 1.5}},
    {"muzzle", {"Muzzle", 0.6, 1.6}},
    {"cheeks", {"Cheeks", 0.7, 1.5}},
    {"ears", {"Ears", 0.6, 1.7}},
    {"eyes", {"Eyes", 0.75, 1.5}},
    {"paws", {"Paws", 0.75, 1.4}},
    {"claws", {"Claws", 0.3, 1.8}},
    {"tail", {"Tail", 0.4, 1.4}},
    {"brush", {"Brush", 0.4, 1.6}},
    {"fur", {"Fur", 0, 1.7}},
  };
  all.take(own);
  return all;
}

}  // namespace fx::animals::prowlers
