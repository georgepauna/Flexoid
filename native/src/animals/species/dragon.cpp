#include "../birds.h"
#include "../clips/fight.h"
#include "../fabled.h"
#include "../paint.h"
#include "../wear.h"

namespace fx { void bring_animals_species_dragon(); }

namespace fx::animals {

using namespace quadruped_clips;
using namespace fabled;
using birds::barb, birds::Barb;

namespace {

using A = ClipContext;
using RGBs = Rec<RGB>;

/** How far the mouth is open as it is modelled. */
constexpr double GAPE = 8;

// ---- its three builds --------------------------------------------------------------------------------------------------------------------------
/** With four legs and wings: a deep chest, a neck in an S, a tail as long as all the rest. */
const QuadJoints WINGS4{
  .body = {0.5, -0.02}, .loin = {0.5, -0.15}, .hips = {0.485, -0.27}, .chest = {0.505, 0.1},
  .neck = {{0.55, 0.205}, {0.62, 0.275}, {0.7, 0.315}, {0.78, 0.335}, {0.855, 0.362}, {0.915, 0.41}}, .head = {0.945, 0.475}, .jaw = {0.928, 0.492},
  .tail = {{0.468, -0.365}, {0.42, -0.465}, {0.355, -0.57}, {0.285, -0.68}, {0.222, -0.795}, {0.176, -0.915}, {0.148, -1.035}, {0.138, -1.155}, {0.146, -1.275}, {0.17, -1.385}},
  .fore = {.x = 0.112, .foot = 0.128, .blade = {0.555, 0.105}, .shoulder = {0.45, 0.175}, .elbow = {0.305, 0.105}, .wrist = {0.125, 0.15}, .ball = {0.035, 0.195}},
  .hind = {.x = 0.108, .foot = 0.13, .hip = {0.45, -0.275}, .knee = {0.29, -0.175}, .hock = {0.15, -0.325}, .ball = {0.035, -0.25}},
};
/** The long one of the east: a body like a snake's that rises in the middle, on short legs. */
const QuadJoints EASTERN{
  .body = {0.5, 0}, .loin = {0.39, -0.36}, .hips = {0.37, -0.46}, .chest = {0.385, 0.36},
  .neck = {{0.425, 0.455}, {0.505, 0.525}, {0.6, 0.555}, {0.69, 0.575}, {0.765, 0.62}}, .head = {0.812, 0.695}, .jaw = {0.794, 0.712},
  .tail = {{0.385, -0.55}, {0.43, -0.65}, {0.492, -0.745}, {0.552, -0.845}, {0.592, -0.955}, {0.602, -1.075}, {0.582, -1.195}, {0.553, -1.305}, {0.545, -1.41}, {0.565, -1.51}},
  .fore = {.x = 0.092, .foot = 0.12, .blade = {0.42, 0.34}, .shoulder = {0.335, 0.4}, .elbow = {0.222, 0.335}, .wrist = {0.104, 0.372}, .ball = {0.032, 0.42}},
  .hind = {.x = 0.09, .foot = 0.12, .hip = {0.33, -0.465}, .knee = {0.222, -0.385}, .hock = {0.118, -0.5}, .ball = {0.032, -0.435}},
};
/** On two legs and the wrists of its wings. */
const QuadJoints WYVERN = [] {
  QuadJoints q = WINGS4;
  q.body = {0.485, -0.02}, q.loin = {0.47, -0.15}, q.hips = {0.455, -0.265}, q.chest = {0.505, 0.1};
  q.hind = {.x = 0.1, .foot = 0.125, .hip = {0.43, -0.24}, .knee = {0.29, -0.125}, .hock = {0.155, -0.27}, .ball = {0.035, -0.185}};
  return q;
}();
enum Form { WINGED4, ON_TWO, LONG };
struct Station { V3 p{}, r{}; };
/** All that the bones, the flesh and the paint want to know of its shape, from its sliders alone. */
struct Shape {
  QuadJoints J;
  BeastMore more;
  Form form = WINGED4;
  double hs = 1;
  /** The middle line from the skull to the end of the tail with how thick it is, [to the side, over it, under it]; where the neck ends in it, and where the tail begins. */
  List<Station> line;
  int neckTo = 0, tailFrom = 0;
  /** For the paint: how far along that line the trunk and the tail begin, whether a neck's upper side is its front to `Flesh`, and how many scales there have been at every place. */
  double trunk = 0, tail = 0;
  bool flip = false;
  double length = 0;
  Doubles count;
  /** The middle line in N equal steps: y, z, and which way it goes there. */
  List<V4> way;
  /** How stout it is. */
  double g = 1;
};
constexpr int N = 240;
/** How far each of some keys is along the curve through them, as `Flesh` measures its tubes. */
Doubles along(const List<Station>& S, int from, int to) {
  const List<Vec3> keys = filled(to - from + 1, [&](int i) { return v3(S[from + i].p); });
  const Curve c = curve(keys);
  Doubles len{0}, out{0};
  for (size_t i = 1; i < keys.size(); i++) len.push_back(len[i - 1] + keys[i].distanceTo(keys[i - 1]));
  const double all = len.back();
  for (size_t i = 1; i < keys.size(); i++) {
    double l = 0;
    Vec3 was = c(len[i - 1] / all);
    for (int k = 1; k <= 5; k++) {
      const Vec3 p = c(lerp(len[i - 1], len[i], double(k) / 5) / all);
      l += p.distanceTo(was);
      was = p;
    }
    out.push_back(out[i - 1] + l);
  }
  return out;
}
/** Its middle line and how thick it is there. */
void stations(Shape& out, const Traits& t) {
  const QuadJoints& J = out.J;
  const double g = out.g, hs = out.hs, thin = lerp(1, hs, 0.6) / sqrt(g), lean = t.body["waist"];
  const bool east = out.form == LONG;
  List<Station>& S = out.line;
  const auto put = [&](const YZ& q, double dy, const V3& r, double dz = 0) { S.push_back({{0, q[0] + dy, q[1] + dz}, {r[0] * g, r[1] * g, r[2] * g}}); };
  S.push_back({{0, J.head[0] + 0.012 * hs, J.head[1] + 0.014 * hs}, {0.044 * hs, 0.042 * hs, 0.044 * hs}});
  const int n = static_cast<int>(J.neck.size());
  for (int i = 0; i < n; i++) {
    const double f = double(i) / (n - 1), e = pow(f, 1.9);
    put(J.neck[n - 1 - i], -0.012 * f, east ? V3{lerp(0.054 * thin, 0.088, f), lerp(0.054 * thin, 0.088, f), lerp(0.056 * thin, 0.09, f)} : V3{lerp(0.045 * thin, 0.094, e), lerp(0.048 * thin, 0.096, e), lerp(0.052 * thin, 0.112, e)});
  }
  out.neckTo = static_cast<int>(S.size());
  if (east) {
    put(J.chest, -0.012, {0.099, 0.097, 0.1});
    for (auto q = out.more.front.rbegin(); q != out.more.front.rend(); ++q) put(*q, 0, {0.101, 0.099, 0.099});
    put(J.body, 0, {0.1, 0.098, 0.098});
    for (const YZ& q : out.more.back) put(q, 0, {0.098, 0.096, 0.095});
    put(J.loin, -0.004, {0.095, 0.093, 0.092});
    put(J.hips, -0.006, {0.093, 0.09, 0.088});
  } else {
    put(J.chest, -0.048, {0.144, 0.114, 0.162}, 0.02);
    put(J.body, -0.036, {0.138 * lean, 0.106, 0.147 * lean});
    put(J.loin, -0.022, {0.116 * lean, 0.094, 0.114 * lean});
    put(J.hips, -0.024, {0.107, 0.092, 0.098});
  }
  out.tailFrom = static_cast<int>(S.size());
  const int T = static_cast<int>(J.tail.size()) - 1;
  for (int i = 0; i <= T; i++) {
    const double w = lerp(0.086, 0.0125, pow(double(i) / T, east ? 1.0 : 0.72));
    put(J.tail[i], 0, {w, w * 1.02, w * 0.98});
  }
}
/** What the paint goes by: how far along the line everything is, the scales counted, the line in steps. */
void measured(Shape& out) {
  const List<Station>& S = out.line;
  const int neckTo = out.neckTo, tailFrom = out.tailFrom, last = static_cast<int>(S.size()) - 1;
  const Doubles nA = along(S, 0, neckTo + 1), tA = along(S, neckTo - 1, tailFrom + 1), eA = along(S, tailFrom - 1, last);
  const double trunk = nA[neckTo] - tA[1], tail = trunk + tA[tailFrom - neckTo + 1] - eA[1], length = tail + eA.back();
  const Doubles sOf = filled(last + 1, [&](int i) { return i <= neckTo ? nA[i] : i <= tailFrom ? trunk + tA[i - neckTo + 1] : tail + eA[i - tailFrom + 1]; });
  const auto wide = [&](double s) {
    int i = 0;
    while (i < last - 1 && s > sOf[i + 1]) i++;
    const double f = clamp((s - sOf[i]) / either(sOf[i + 1] - sOf[i], 1), 0, 1);
    return lerp(S[i].r[0] + S[i].r[1], S[i + 1].r[0] + S[i + 1].r[1], f) / 2;
  };
  out.trunk = trunk, out.tail = tail, out.length = length;
  out.count.assign(N + 1, 0);
  for (int i = 0; i < N; i++) out.count[i + 1] = out.count[i] + length / N / (0.27 * wide(((i + 0.5) * length) / N));
  // (`Flesh.tube` takes for "up" on a steep neck its front)
  double uy = 0, uz = 0;
  for (int i = 0; i <= neckTo; i++) {
    const V3 &a = S[i].p, &c = S[i + 1].p;
    const double l = hypot(c[1] - a[1], c[2] - a[2]);
    uy += (c[2] - a[2]) / l;
    uz -= (c[1] - a[1]) / l;
  }
  const bool turned = abs(uy) > 0.7 * abs(uz) ? uy < 0 : uz < 0;
  out.flip = !turned && uz > 0 && abs(uy) <= 0.7 * abs(uz);
  // (a smooth line and not the tubes' own: past a bend those give the same place to a whole wedge of the skin)
  const Curve fine = curve(mapped(S, [](const Station& q) { return v3(q.p); }));
  List<V4>& way = out.way;
  for (int i = 0; i <= N; i++) {
    const Vec3 p = fine(double(i) / N), d = fine(min(1, double(i + 2) / N)).sub(fine(max(0, double(i - 2) / N))).normalize();
    way.push_back({p.y, p.z, d.y, d.z});
  }
  // (drawn out where it bends sharper than the body is thick)
  for (int pass = 0; pass < 3; pass++) {
    const List<V4> was = way;
    for (int i = 1; i < N; i++) {
      const int w = min(min(i, N - i), static_cast<int>(fx::round((0.8 * wide((i * length) / N)) / (length / N))));
      for (int c = 0; c < 4; c++) {
        double a = 0;
        for (int j = -w; j <= w; j++) a += was[i + j][c];
        way[i][c] = a / (2 * w + 1);
      }
    }
  }
  for (V4& q : way) {
    const double l = either(hypot(q[2], q[3]), 1);
    q[2] /= l;
    q[3] /= l;
  }
}
const Shape& shapeOf(const Traits& t) {
  return t.kept.get<Shape>([&] {
    const auto& b = t.body;
    const Str& kind = t.options["form"];
    Shape S;
    S.form = kind == "eastern" ? LONG : kind == "wyvern" ? ON_TWO : WINGED4;
    S.hs = b["head"] * (1 + 0.16 * t.toon);
    S.g = b["girth"];
    QuadJoints base = S.form == LONG ? EASTERN : S.form == ON_TWO ? WYVERN : WINGS4;
    const YZ h0 = base.head;
    base.eye = {0.05, h0[0] + 0.048, h0[1] + 0.088};
    base.ear = {{0.056, h0[0] + 0.022, h0[1] - 0.004}, {0.1, h0[0] + 0.03, h0[1] - 0.06}};
    S.J = shaped(base, {.legs = b["legs"], .trunk = b["trunk"], .neck = b["neck"], .tail = b["tail"], .head = S.hs, .wide = 0.45 + 0.55 * S.g});
    S.more.noFore = S.form == ON_TWO;
    if (S.form == LONG) {
      const auto on = [](const YZ& a, const YZ& c) { return mapped(Doubles{1.0 / 3, 2.0 / 3}, [&](double f) { return YZ{lerp(a[0], c[0], f) + 0.034 * sin(PI * f), lerp(a[1], c[1], f)}; }); };
      S.more.front = on(S.J.body, S.J.chest);
      S.more.back = on(S.J.body, S.J.loin);
    }
    // (a tail that would go into the ground lies along it)
    for (size_t i = 0; i < S.J.tail.size(); i++) {
      double& y = S.J.tail[i][0];
      const double low = 0.028 + 0.03 * S.g * (1 - double(i) / S.J.tail.size());
      if (y < low + 0.05) y = low + 0.05 * exp((y - low) / 0.05 - 1);
    }
    stations(S, t);
    measured(S);
    return S;
  });
}

/** The wings of each build. */
WingPlan wingPlan(const Traits& t, const Shape& S) {
  const double w = t.body["wings"], g = S.g, cy = S.J.chest[0], cz = S.J.chest[1];
  if (S.form == ON_TWO) {
    const V3 sh{0.1 * g, cy - 0.005, cz + 0.045};
    const double l = t.body["legs"];
    const V3 el{0.1 * g + 0.125, sh[1] - 0.075 * l, sh[2] - 0.175};
    const double x = el[0];
    return {
      .shoulder = sh, .elbow = el, .wrist = {x + 0.02, 0.03, el[2] + 0.235}, .open = {-12, 34, 34},
      .rays = {
        {.from = 2, .rest = {-139, -122}, .open = {10, -8}, .len = {0.37 * w, 0.44 * w}, .x = {x + 0.045, x + 0.07, x + 0.03}},
        {.from = 2, .rest = {-148, -131}, .open = {-17, -34}, .len = {0.37 * w, 0.42 * w}, .x = {x + 0.035, x + 0.055, x + 0.02}},
        {.from = 2, .rest = {-156, -141}, .open = {-42, -57}, .len = {0.34 * w, 0.36 * w}, .x = {x + 0.025, x + 0.042, x + 0.01}},
        {.from = 2, .rest = {-163, -151}, .open = {-66, -78}, .len = {0.31 * w, 0.29 * w}, .x = {x + 0.02, x + 0.03, x}},
        {.from = 1, .rest = {-112}, .open = {-92}, .len = {0.29 * w}, .x = {x, x - 0.03}},
      },
      .walks = true, .beat = {.up = 48, .down = 36, .fold = 0.5},
    };
  }
  const V3 sh{0.07 * g, cy + 0.06 * g, cz - 0.02}, from{0.07, 0.565, 0.08};
  const auto P = [&](const V3& p) {
    const V3 q{from[0] + (p[0] - from[0]) * (0.6 + 0.4 * w), from[1] + (p[1] - from[1]) * w, from[2] + (p[2] - from[2]) * w};
    return V3{q[0] + sh[0] - from[0], q[1] + sh[1] - from[1], q[2] + sh[2] - from[2]};
  };
  const V3 el = P({0.158, 0.63, -0.115}), wr = P({0.176, 0.765, 0.078});
  const double X = wr[0];
  return {
    .shoulder = sh, .elbow = el, .wrist = wr, .open = {-12, 38, 38},
    .rays = {
      {.from = 2, .rest = {-47, -60}, .open = {9, -8}, .len = {0.35 * w, 0.43 * w}, .x = {X, X + 0.045, X + 0.03}},
      {.from = 2, .rest = {-55, -67}, .open = {-17, -33}, .len = {0.36 * w, 0.4 * w}, .x = {X, X + 0.034, X + 0.018}},
      {.from = 2, .rest = {-63, -73}, .open = {-43, -57}, .len = {0.32 * w, 0.34 * w}, .x = {X, X + 0.022, X + 0.006}},
      {.from = 2, .rest = {-71, -79}, .open = {-68, -80}, .len = {0.28 * w, 0.27 * w}, .x = {X, X + 0.01, X - 0.006}},
      {.from = 1, .rest = {-83}, .open = {-92}, .len = {0.3 * w}, .x = {el[0], el[0] - 0.01}},
    },
  };
}

Skel skeleton(const Traits& t) {
  const Shape& S = shapeOf(t);
  Skel s = beast(S.J, S.more);
  const auto h = [&](double y, double z) { return V3{0, S.J.head[0] + y * S.hs, S.J.head[1] + z * S.hs}; };
  s.bone("Tongue", "Jaw", h(-0.026, 0.08));
  // (the flame is kept small in its throat, and grown by the clips that breathe it)
  s.bone("Flame", "Head", h(-0.012, 0.1)).bone("Flame2", "Flame", h(-0.012, 0.112)).bone("Flame3", "Flame2", h(-0.012, 0.124));
  if (S.form != LONG) return wingBones(std::move(s), wingPlan(t, S));
  const auto whisker = [&](double x, double y, double z) { return V3{x * S.hs, S.J.head[0] + y * S.hs, S.J.head[1] + z * S.hs}; };
  s.pair("Whisker", "Head", whisker(0.03, 0.004, 0.21)).pair("Whisker2", "Whisker", whisker(0.09, 0.006, 0.2)).pair("Whisker3", "Whisker2", whisker(0.135, -0.05, 0.13));
  return s;
}

// ---- the flesh ---------------------------------------------------------------------------------------------------------------------------------
/** How the skull is made: broad, deep, long against the usual; the nose's bump, the brow's ridge, the hollows of a gaunt one. */
struct Skull { double w, d, l, nose, brow, hollow, square, teeth; };
const Named<Skull> SKULLS{
  {"wedge", {.w = 1, .d = 1, .l = 1, .nose = 1, .brow = 1, .hollow = 0, .square = 2.5, .teeth = 1}},
  {"narrow", {.w = 0.82, .d = 0.86, .l = 1.1, .nose = 0.85, .brow = 0.85, .hollow = 0.4, .square = 2.2, .teeth = 0.85}},
  {"blunt", {.w = 1.45, .d = 1.16, .l = 0.78, .nose = 0.75, .brow = 0.8, .hollow = 0, .square = 2.9, .teeth = 0.9}},
  {"long", {.w = 1.02, .d = 1.12, .l = 1.05, .nose = 1.75, .brow = 1.25, .hollow = 0.2, .square = 2.6, .teeth = 1}},
  {"gaunt", {.w = 0.84, .d = 0.88, .l = 1.06, .nose = 0.8, .brow = 1.25, .hollow = 1, .square = 2.6, .teeth = 1.15}},
  {"round", {.w = 1.05, .d = 1.02, .l = 0.85, .nose = 0.9, .brow = 0.45, .hollow = 0, .square = 2.1, .teeth = 0.5}},
};
const Skull& skullOf(const Traits& t) {
  const Skull* found = SKULLS.find(t.options["skull"]);
  return found ? *found : SKULLS.at("wedge");
}
/** How far ahead of the skull's joint the end of the nose is. */
double snout(const Traits& t) { return 0.1 + 0.14 * t.body["muzzle"] * skullOf(t).l; }
/** A place along the muzzle as it is on the usual one, on this. */
struct Muzzle { double L; double operator()(double a) const { return 0.1 + (a - 0.1) * ((L - 0.1) / 0.14); } };

void headFlesh(Kit& k, const Shape& S) {
  Flesh& f = k.flesh;
  const double hs = S.hs, L = snout(k.traits);
  const Skull& K = skullOf(k.traits);
  const Muzzle m{L};
  const auto h = k.local("Head", hs);
  const auto r = [&](double x, double y, double z) { return V3{x * hs, y * hs, z * hs}; };
  f.ball({.part = "skull", .bone = "Head", .at = h(0, 0.034, 0.045), .r = r(0.062 * (0.7 + 0.3 * K.w), 0.05, 0.08), .k = 0.025 * hs});
  f.tube({.part = "muzzle", .bones = {"Head"}, .keys = {
    {h(0, 0.028, 0.06), r(0.056 * K.w, 0.036, 0.042 * K.d)},
    {h(0, 0.02, m(0.13)), r(0.043 * K.w * (1 - 0.1 * K.hollow), 0.031, 0.036 * K.d)},
    {h(0, 0.016, m(0.185)), r(0.0355 * K.w, 0.025, 0.031 * K.d)},
    {h(0, 0.015, L - 0.016), r(0.034 * K.w, 0.024, 0.029 * K.d)},
  }, .k = 0.02 * hs, .e = K.square, .cap = 0.55});
  f.tube({.part = "jaw", .bones = {"Jaw"}, .keys = {
    {h(0, -0.022, 0.024), r(0.052 * K.w, 0.024, 0.026)},
    {h(0, -0.034, 0.09), r(0.044 * K.w, 0.018, 0.02 * K.d)},
    {h(0, -0.036, m(0.17)), r(0.034 * K.w, 0.015, 0.017 * K.d)},
    {h(0, -0.034, L - 0.024), r(0.029 * K.w, 0.015, 0.018 * K.d)},
  }, .k = 0.014 * hs, .e = K.square, .cap = 0.6});
  // a ridge down the middle of the nose, and the horn at its end
  f.tube({.part = "muzzle", .bones = {"Head"}, .keys = {{h(0, 0.074, 0.06), r(0.016, 0.012, 0.012)}, {h(0, 0.052, m(0.13)), r(0.0125, 0.01, 0.01)}, {h(0, 0.042, m(0.19)), r(0.012, 0.009, 0.009)}}, .k = 0.014 * hs});
  f.both([&] {
    // the brow overhangs the eye and runs back into the root of the horn
    f.tube({.part = "brow", .bones = {"Head"}, .keys = {
      {h(0.03 * K.w, 0.055, 0.14), 0.006 * hs * K.brow},
      {h(0.048 * (0.5 + 0.5 * K.w), 0.071, 0.1), r(0.0145 * K.brow, 0.0095 * K.brow, 0.011)},
      {h(0.056 * (0.5 + 0.5 * K.w), 0.078, 0.055), r(0.015 * K.brow, 0.0125 * K.brow, 0.014)},
      {h(0.05, 0.072, 0.008), 0.02 * hs},
    }, .k = 0.011 * hs});
    f.ball({.part = "cheek", .bone = "Head", .at = h(0.05 * K.w, 0.002, 0.034), .r = r(0.028, 0.034, 0.046), .k = 0.022 * hs});
    f.ball({.part = "cheek", .bone = "Jaw", .at = h(0.043 * K.w, -0.024, 0.03), .r = r(0.026, 0.026, 0.04), .k = 0.018 * hs});
    // the nostril in its swelling, the lip over the fang
    f.ball({.part = "nose", .bone = "Head", .at = h(0.02 * K.w, 0.034 + 0.006 * K.nose, L - 0.026), .r = r(0.0165 * K.nose, 0.0145 * K.nose, 0.024), .k = 0.011 * hs, .turn = {-14, 0, 0}});
    f.dig({.cut = "nostril", .at = h(0.028 * K.w + 0.004 * (K.nose - 1), 0.041 + 0.006 * K.nose, L - 0.012), .r = r(0.0065, 0.006, 0.0105), .k = 0.004 * hs, .turn = {-24, 28, 0}});
    f.ball({.part = "muzzle", .bone = "Head", .at = h(0.028 * K.w, -0.001, L - 0.036), .r = r(0.012, 0.014, 0.018), .k = 0.012 * hs});
    f.dig({.cut = "socket", .at = h(0.054 + 0.012 * (K.w - 1), 0.048, 0.092), .r = 0.0155 * hs * k.b("eyes"), .k = 0.008 * hs});
    f.crease({h(0.046 * K.w, 0.03, 0.12), h(0.04 * K.w, 0.018, m(0.155)), h(0.036 * K.w, 0.02, m(0.2))}, 0.008 * hs, 0.004 * hs);
    f.crease({h(0.06 * K.w, 0.018, 0.09), h(0.072 * K.w, -0.002, 0.058), h(0.066 * K.w, -0.03, 0.03)}, 0.009 * hs, 0.004 * hs);
    if (K.hollow != 0) f.crease({h(0.05, 0.022, 0.115), h(0.05, 0.004, 0.09), h(0.056, 0.0, 0.066)}, 0.017 * hs, 0.012 * hs * K.hollow);
    if (k.opt("skull") == "blunt") {
      for (const auto& [x, y, z, q] : {V4{0.012, 0.062, 0.115, 1}, V4{0.03, 0.054, 0.14, 0.8}, V4{0.037, 0.03, 0.128, 0.7}, V4{0.008, 0.054, 0.16, 0.75}, V4{0.058, 0.0, 0.05, 0.9}, V4{0.05, 0.022, 0.03, 1}})
        f.ball({.part = "wart", .bone = "Head", .at = h(x * K.w, y, min(z, L - 0.03)), .r = 0.0085 * hs * q, .k = 0.005 * hs});
    }
  });
  f.mouth({.corner = h(0, -0.014, 0.052), .tip = h(0, -0.0165, L + 0.02), .open = GAPE, .gap = 0.0045 * hs, .sag = -0.0035 * hs, .k = 0.004});
  f.dig({.cut = "mouth", .at = h(0, -0.016, (0.05 + L - 0.02) / 2), .r = r(0.03 * K.w, 0.0135, (L - 0.075) / 2), .k = 0.004});
}

/** A foot with claws: three thick toes ahead and one behind. Where the claws grow. */
List<V3> foot(Flesh& f, const V3& at, const Str& bone, double r) {
  const double x = at[0], y = at[1], z = at[2];
  List<V3> ends;
  f.ball({.part = "foot", .bone = bone, .at = {x, y - 0.034 + 0.031 * r, z - 0.012 * r}, .r = {0.037 * r, 0.03 * r, 0.04 * r}, .k = 0.014});
  for (const auto& [deg, l, s] : {V3{-30, 0.052, 0.94}, V3{0, 0.064, 1}, V3{30, 0.054, 0.94}}) {
    const double a = deg * DEG, dx = sin(a), dz = cos(a), out = 0.012 * sign(deg), w = 0.0165 * r * s, floor = y - 0.034;
    const auto p = [&](double q, double up) { return V3{x + (dx * q + out) * r, floor + up, z + dz * q * r}; };
    f.tube({.part = "toe", .bones = {bone}, .keys = {{p(0.004, w * 1.5), w}, {p(l * 0.55, w * 1.75), w * 1.02}, {p(l, w * 0.98), w * 0.98}}, .k = 0.008});
    ends.push_back(p(l + 0.013, w * 1.05));
  }
  f.tube({.part = "toe", .bones = {bone}, .keys = {{{x - 0.012 * r, y - 0.016, z - 0.03 * r}, 0.013 * r}, {{x - 0.018 * r, y - 0.022, z - 0.062 * r}, 0.012 * r}}, .k = 0.008});
  return ends;
}
/** Where the left feet's claws grow: `parts` puts them there. */
struct Toes { List<V3> fore, hind; };
V3 mix(const V3& p, const V3& o, double v) { return {lerp(p[0], o[0], v), lerp(p[1], o[1], v), lerp(p[2], o[2], v)}; }

void foreleg(Kit& k, double g, double c, double b, double size, Toes& toes) {
  Flesh& f = k.flesh;
  const V3 sh = k.j("LeftUpperArm"), el = k.j("LeftForearm"), wr = k.j("LeftHand"), ba = k.j("LeftPaw");
  f.limb("fore", 0.04, [&] {
    f.tube({.part = "foreleg", .bones = {"LeftBlade", "LeftUpperArm", "LeftForearm", "LeftHand", "LeftPaw"}, .keys = {
      {{sh[0] * 0.72, sh[1] + 0.075 * b, sh[2] - 0.055 * b}, {0.044 * g * b, 0.07 * c * b}},
      {{sh[0], sh[1] + 0.005, sh[2] - 0.02}, {0.052 * c * b, 0.066 * c * b}},
      {{(sh[0] + el[0]) / 2, lerp(sh[1], el[1], 0.55), lerp(sh[2], el[2], 0.55)}, {0.045 * c * b, 0.056 * c * b}},
      {{el[0], el[1] - 0.006, el[2] + 0.008}, {0.038 * c * b, 0.043 * c * b}},
      {{el[0], lerp(el[1], wr[1], 0.3), lerp(el[2], wr[2], 0.3) + 0.006}, {0.039 * c * b, 0.043 * c * b}},
      {{wr[0], lerp(el[1], wr[1], 0.78), lerp(el[2], wr[2], 0.78)}, {0.029 * c * b, 0.03 * c * b}},
      {wr, {0.029 * c * b, 0.029 * c * b}},
      {{ba[0], ba[1] + 0.022, ba[2] - 0.014}, {0.03 * c * b, 0.026 * c * b}},
    }, .k = 0.018, .side = {1, 0, 0}});
    toes.fore = foot(f, ba, "LeftPaw", size);
  });
  f.crease({{sh[0] + 0.02, sh[1] + 0.07, sh[2] - 0.095}, {sh[0] + 0.045 * c, sh[1] + 0.0, sh[2] - 0.075}, {el[0] + 0.03, el[1] + 0.05, el[2] - 0.045}}, 0.013, 0.007 * clamp(1 - 9 * (g / sqrt(k.b("trunk")) - 1.06), 0, 1));
  f.crease({{sh[0] + 0.01, sh[1] + 0.055, sh[2] + 0.055}, {sh[0] + 0.045 * c, sh[1] - 0.03, sh[2] + 0.035}, {el[0] + 0.036, el[1] + 0.035, el[2] + 0.03}}, 0.012, 0.006);
}
void hindleg(Kit& k, double g, double c, double b, double size, Toes& toes) {
  Flesh& f = k.flesh;
  const V3 hp = k.j("LeftThigh"), kn = k.j("LeftShin"), ho = k.j("LeftFoot"), bt = k.j("LeftToe");
  f.limb("hind", 0.045, [&] {
    f.tube({.part = "hindleg", .bones = {"LeftThigh", "LeftShin", "LeftFoot", "LeftToe"}, .keys = {
      {{hp[0] * 0.72, hp[1] + 0.024 * b, hp[2] + 0.008}, {0.06 * c * b, 0.09 * c * b}},
      {{hp[0] + 0.004, lerp(hp[1], kn[1], 0.45), lerp(hp[2], kn[2], 0.45) - 0.012}, {0.057 * c * b, 0.079 * c * b}},
      {{kn[0] + 0.004, kn[1], kn[2] - 0.018}, {0.045 * c * b, 0.053 * c * b}},
      {{ho[0], lerp(kn[1], ho[1], 0.42), lerp(kn[2], ho[2], 0.42)}, {0.036 * c * b, 0.044 * c * b}},
      {{ho[0], ho[1] + 0.012, ho[2] + 0.006}, {0.026 * c * b, 0.03 * c * b}},
      {{bt[0], lerp(ho[1], bt[1], 0.55), lerp(ho[2], bt[2], 0.55)}, {0.027 * c * b, 0.025 * c * b}},
      {{bt[0], bt[1] + 0.02, bt[2] - 0.012}, {0.031 * c * b, 0.027 * c * b}},
    }, .k = 0.018, .side = {1, 0, 0}});
    toes.hind = foot(f, bt, "LeftToe", size);
  });
  // (on a short fat one this line lies on the belly and would be a slit in it)
  const double lean = clamp(1 - 9 * (g / sqrt(k.b("trunk")) - 1.06), 0, 1);
  f.crease({{hp[0] + 0.01, hp[1] + 0.05, hp[2] + 0.088}, {hp[0] + 0.04 * c, hp[1] - 0.045, hp[2] + 0.095}, {kn[0] + 0.034 * c, kn[1] + 0.03, kn[2] + 0.022}}, 0.013, 0.007 * lean);
  f.crease({{hp[0] + 0.05 * c, hp[1] - 0.03, hp[2] - 0.06}, {kn[0] + 0.05 * c, kn[1] + 0.05, kn[2] - 0.075}, {kn[0] + 0.036 * c, kn[1] - 0.03, kn[2] - 0.075}}, 0.012, 0.005);
}
/** The arm of the wing, as far as its wrist. */
void wingArm(Kit& k, bool walks) {
  Flesh& f = k.flesh;
  const V3 a = k.j("LeftWingArm"), e = k.j("LeftWingFore"), w = k.j("LeftWingHand");
  const double q = sqrt(k.b("wings")) * (walks ? 1.35 : 1);
  List<Str> bones{"Chest", "LeftWingArm", "LeftWingFore", "LeftWingHand"};
  if (walks) bones.insert(bones.begin() + 1, "LeftWingRoot");
  f.limb("wing", 0.035, [&] {
    f.tube({.part = "wing", .bones = bones, .keys = {
      {{a[0] * 0.62, a[1] - 0.02, a[2] + 0.035}, 0.042 * q},
      {a, 0.039 * q},
      {mix(a, e, 0.5), {0.031 * q, 0.036 * q}},
      {e, 0.0255 * q},
      {mix(e, w, 0.3), {0.026 * q, 0.029 * q}},
      {mix(e, w, 0.75), 0.02 * q},
      {walks ? V3{w[0], w[1] + 0.012, w[2]} : w, walks ? 0.027 * q : 0.0205 * q},
    }, .k = 0.014, .side = {1, 0, 0}});
    if (walks) f.ball({.part = "foot", .bone = "LeftWingHand", .at = {w[0], 0.026, w[2] + 0.012}, .r = {0.036, 0.026, 0.044}, .k = 0.016});
  });
}
void flesh(Kit& k) {
  const Shape& S = shapeOf(k.traits);
  Flesh& f = k.flesh;
  const double g = S.g, L = snout(k.traits), c = 0.35 + 0.65 * g, ft = k.b("claws") * (0.6 + 0.4 * c);
  const int neckTo = S.neckTo, tailFrom = S.tailFrom;
  const auto& roles = k.skel.roles;
  const List<Str>&tail = roles.tail, &front = roles.front, neck(roles.neck.rbegin(), roles.neck.rend());
  const bool east = S.form == LONG;
  const auto h = k.local("Head", S.hs);
  f.cell = 0.0125;
  const auto keys = [&](int a, int b, bool flip = false) {
    return filled(b - a + 1, [&](int i) {
      const auto& [p, r] = S.line[a + i];
      return TubeKey{p, flip ? V3{r[0], r[2], r[1]} : r};
    });
  };
  f.tube({.part = "trunk", .bones = listOf<Str>(neck.back(), List<Str>(front.rbegin(), front.rend()), "Body", roles.back, tail[0]), .keys = keys(neckTo - 1, tailFrom + 1), .k = 0.008});
  f.tube({.part = "neck", .bones = listOf<Str>("Head", neck, "Chest"), .keys = keys(0, neckTo + 1, S.flip), .k = 0.008});
  f.limb("tail", 0.012, [&] { f.tube({.part = "tail", .bones = listOf<Str>("Loin", "Hips", tail), .keys = keys(tailFrom - 1, static_cast<int>(S.line.size()) - 1), .k = 0.008}); });
  headFlesh(k, S);
  Toes toes;
  f.both([&] {
    // the breast in two halves, the muscle over the shoulder that the wings hang on
    if (!east) {
      const double cy = S.J.chest[0], cz = S.J.chest[1];
      f.ball({.part = "trunk", .at = {0.05 * g, cy - 0.085 * g, cz + 0.085}, .r = {0.066 * g, 0.082 * g, 0.075}, .k = 0.04});
      f.ball({.part = "trunk", .at = {0.062 * g, cy + 0.03 * g, cz - 0.005}, .r = {0.055 * g, 0.055 * g, 0.095}, .k = 0.04});
    }
    if (k.skel.has("LeftForearm")) foreleg(k, g, c, east ? 0.8 : 1, ft * 0.96 * (east ? 0.86 : 1), toes);
    hindleg(k, g, c, east ? 0.78 : 1, ft * (east ? 0.86 : 1), toes);
    if (k.skel.has("LeftWingArm")) wingArm(k, S.form == ON_TWO);
  });
  // plates across the breast and the throat stand out in steps; ribs on a gaunt one
  if (!east) for (int i = 0; i < 9; i++) {
    const double z = lerp(S.J.chest[1] + 0.13, S.J.loin[1] + 0.02, double(i) / 8);
    const Opt<Vec3> p = f.hit({0, S.J.body[0] - 0.05, z}, {0, -1, 0}, 0.5, true);
    if (p) f.crease({{-0.075 * g, p->y + 0.028 * g, z}, {0, p->y, z - 0.006}, {0.075 * g, p->y + 0.028 * g, z}}, 0.0085, 0.0045);
  }
  if (k.b("waist") < 0.85) f.both([&] {
    for (int i = 0; i < 5; i++) {
      const double z = lerp(S.J.chest[1] - 0.03, S.J.loin[1] + 0.045, double(i) / 4), y = S.J.body[0];
      f.crease({{0.09 * g, y + 0.02, z}, {0.12 * g, y - 0.05 * g, z - 0.018}, {0.075 * g, y - 0.13 * g, z + 0.004}}, 0.0105, 0.0075);
    }
  });
  k.kept.set<Toes>(toes);
  f.finer('y', -0.01, 0.055, 1.45);
  f.finer('y', h(0, -0.06, 0)[1], h(0, 0.1, 0)[1], 1.75);
  f.finer('z', h(0, 0, 0.0)[2], h(0, 0, L + 0.015)[2], 1.75);
}

// ---- the skin ----------------------------------------------------------------------------------------------------------------------------------
/** Scales laid like tiles, their free ends to the tail: at `u` rows along and `down` degrees from the ridge, how far it is to the edge of the scale one is on (in rows), a number of its own, and the angle its middle is at. */
constexpr int TILES = 11;
struct Tile { double d, id, ang; };
Tile tile(double u, double down) {
  const double v = (down / 180) * TILES;
  for (int r = static_cast<int>(floor(u)) - 1;; r++) {
    const double off = r & 1 ? 0.5 : 0, w = v + off, j = floor(w), x = (w - j - 0.5) * 2, d = 1 + 0.66 * (1 - pow(abs(x), 2.4)) - (u - r);
    // (the second of the two rows it can be on always has it)
    if (d > 0) return {d, hash(r * 7.31 + j * 3.17 + 0.5), ((j + 0.5 - off) / TILES) * 180};
  }
}
/** Where a place of the skin is by the middle line of the whole animal: how far along it (in steps of N), and how far down from the ridge, degrees. */
struct Middle { double i, down; };
Middle middle(const Shape& S, const Spot& p) {
  const double step = S.length / N, start = p.part == "neck" ? 0 : p.part == "trunk" ? S.trunk : S.tail;
  double f = clamp(((start + p.along) / S.length) * N, 0, N), h = 0;
  for (int k = 0; k < 5; k++) {
    const int i = min(N - 1, static_cast<int>(floor(f)));
    const double t = f - i;
    const V4 &a = S.way[i], &b = S.way[i + 1];
    const double dy = lerp(a[2], b[2], t), dz = lerp(a[3], b[3], t), y = p.y - lerp(a[0], b[0], t), z = p.z - lerp(a[1], b[1], t);
    h = -y * dz + z * dy;
    f = clamp(f + (0.9 * (y * dy + z * dz)) / step, 0, N);
  }
  return {f, 90 - (atan2(h, abs(p.x)) * 180) / PI};
}
/** What colour one scale of the body is, by where its middle is: how far down from the ridge, how many scales from the head, and its own number. */
void scaleColour(Spot& p, const RGBs& c, const Traits& t, double ang, double q, double id) {
  const Str& pat = t.pattern;
  const double dn = clamp(ang / 136, 0, 1);
  p.set(c["coat"]);
  if (ang < 46) p.set(c["back"]);
  else if (ang < 60) p.mix(c["back"], 0.45);
  else if (ang > 118) p.mix(c["belly"], 0.34);
  if (pat == "banded") {
    const double w = sin((q / 9) * TAU + 0.5 * sin(ang / 21));
    if (w > lerp(0.05, 1.15, dn)) p.set(c["mark"]).tone(0.97);
  } else if (pat == "dappled") {
    if (id > 0.8 && ang > 26 && ang < 122) p.set(c["mark"]);
  } else if (pat == "blotched") {
    if (noise(q * 0.021, ang * 0.0021, 3, 0.105, t.seed) > 0.56) p.mix(c["mark"], 0.92);
  } else if (pat == "flamed") {
    const double w = abs(mod(q / 5.2, 1) * 2 - 1);
    if (dn > 0.46 + 0.5 * w * w + 0.06 * (id - 0.5)) p.set(c["mark"]);
  } else if (pat == "eyed") {
    const double a = mod(q / 7, 1) - 0.5, r = hypot(a * 2.6, (ang - 78) / 34);
    if (r < 0.62) p.set(r < 0.3 ? c["line"] : c["mark"]);
  }
}
void paintWing(Spot& p, const Barb& b, const RGBs& c, const Traits& t) {
  const RGB& line = c["line"];
  const double v = b.v, u = b.u;
  if (b.kind == "vein") return void(p.set(c["web"]).mix(line, 0.42));
  if (b.kind == "finger") return void(p.set(c["back"]).mix(c["coat"], 0.45).tone(0.92 + 0.16 * noise(p.x, p.y, p.z, 0.03, 4)));
  if (b.kind == "frill") return void(p.set(c["frill"]).mix(line, 0.45 * edge(v, 0.86, 0.1)).mix(c["coat"], 0.6 * (1 - smoothstep(0.05, 0.4, v))).mix(line, 0.5 * (1 - edge(abs(u), 0.12, 0.1)) * (v < 0.95 ? 1 : 0)));
  // the skin of the wing: dark at the arm and along the fingers, a lighter heart to every panel, a dark hem
  const bool inner = b.kind == "webIn";
  const double m = 1 - abs(u), cl = noise(p.x * 0.3, p.y, p.z, 0.055, 7);
  p.set(c["web"]).tone(inner ? 1.06 : 1);
  p.mix(c["belly"], (inner ? 0.24 : 0.15) * edge(m * (0.35 + 0.65 * v), 0.34 + 0.2 * cl, 0.14));
  p.mix(c["back"], 0.55 * (1 - smoothstep(0.08, 0.36, v)) + 0.3 * (1 - edge(m, 0.16, 0.2)));
  if (t.pattern == "eyed" && !inner) {
    const double r = hypot((v - 0.6) * 2.6, u * 0.9);
    p.mix(c["mark"], 1 - edge(r, 0.52, 0.05)).mix(line, 1 - edge(r, 0.34, 0.05)).mix(c["belly"], 1 - edge(r, 0.16, 0.05));
  }
  if (t.pattern == "banded" && !inner) p.mix(c["mark"], 0.5 * edge(sin(v * 15 + 1.5 * cl), 0.45, 0.2));
  p.mix(line, 0.4 * edge(v, 0.9, 0.12));
}
/** The neck, the trunk and the tail: scales, and plates under them. */
void paintBody(Spot& p, const RGBs& c, const Traits& t, const Shape& S) {
  const RGB& line = c["line"];
  const auto [f, down] = middle(S, p);
  const int i = min(N - 1, static_cast<int>(floor(f)));
  const double q = lerp(S.count[i], S.count[i + 1], f - i), end = p.part == "tail" ? smoothstep(0.55, 0.85, p.s) : 0, low = 134 + 60 * end;
  // plates across the throat, the breast and the belly, each over the next
  const double pl = q / 2.1 + 0.12 * (1 - cos(((180 - down) / 46) * 1.5)), pf = pl - floor(pl), rim = low + 5 * sin(pf * PI), dq = 2.1 / (S.count[i + 1] - S.count[i]) * (S.length / N);
  if (down > rim) {
    p.set(c["belly"]).tone(0.95 + 0.1 * hash(floor(pl) * 3.3)).tone(lerp(0.86, 1.05, smoothstep(0, 0.5, pf)));
    p.mix(line, 0.85 * edge(pf, 1 - 0.0062 / dq, 0.004 / dq)).mix(line, 0.8 * (1 - edge(down - rim, 4, 4)));
    return;
  }
  const Tile e = tile(q, down);
  const double ang = e.ang + (e.id - 0.5) * 16;
  scaleColour(p, c, t, ang, q, e.id);
  p.tone(0.92 + 0.15 * e.id);
  // a light along the ridge of each scale, a shade where the one before it lies on it, the pen round its end
  p.tone(1 + 0.09 * (1 - smoothstep(0.1, 0.5, abs(e.d - 0.42)))).tone(1 - 0.13 * edge(e.d, 1.0, 0.4));
  p.mix(line, (ang < 46 ? 0.85 : 0.72) * (1 - edge(e.d, 0.13, 0.09)));
}
void paintHead(Spot& p, const RGBs& c, const Traits& t, const Shape& S) {
  const RGB& line = c["line"];
  const std::string_view part = p.part;
  const double hs = S.hs, side = abs(p.x), hy = (p.y - S.J.head[0]) / hs, hz = (p.z - S.J.head[1]) / hs, L = snout(t), top = smoothstep(0.02, 0.055, hy);
  const bool jaw = part == "jaw" || (part == "cheek" && hy < -0.02);
  p.set(c["coat"]).mix(c["back"], 0.75 * edge(top + 0.25 * noise(p.x, p.y, p.z, 0.02, 2), 0.72, 0.15));
  if (part == "brow") p.set(c["back"]);
  if (t.pattern == "masked") p.mix(c["mark"], edge(hz + 0.02 * noise(p.x, p.y, p.z, 0.03, 5), 0.05, 0.02) * edge(hy, 0.0, 0.02));
  if (jaw && p.ny < -0.35) {
    const double v = p.z / (0.02 * hs);
    p.set(c["belly"]).mix(line, 0.6 * (1 - edge(v - floor(v), 0.14, 0.1)));
    return;
  }
  // the plates along both lips, one to a tooth
  if (abs(hy + 0.0145) < 0.0155 && hz > 0.06 && side > 0.012 * hs) {
    const double v = hz / (L * 0.098), f = v - floor(v);
    p.set(c["coat"]).mix(c["belly"], 0.45).tone(0.95 + 0.1 * hash(floor(v) + (jaw ? 9 : 0)));
    p.mix(line, 0.7 * (1 - edge(min(f, 1 - f), 0.07, 0.06))).mix(line, 0.65 * edge(abs(hy + 0.0145), 0.0135, 0.002));
    return;
  }
  const Cell k = cells(p.x, p.y, p.z, 0.0185 * hs, 5, 0.62);
  p.tone(0.92 + 0.16 * k.id).mix(line, 0.62 * (1 - edge(k.d2 - k.d, 0.1, 0.07)));
  // round the eye and the nostril
  p.mix(line, 0.7 * (1 - smoothstep(0.0195, 0.027, hypot(side / hs - 0.056 - 0.012 * (skullOf(t).w - 1), hy - 0.048, hz - 0.092))));
}
/** The limbs: broad plates down their front, pebbles behind, darker to the outside and above. */
void paintLimb(Spot& p, const RGBs& c, const Traits& t) {
  const RGB& line = c["line"];
  const std::string_view part = p.part;
  const bool toe = part == "toe" || part == "foot";
  const double out = p.nx * sign(either(p.x, 1)), high = smoothstep(0.16, 0.34, p.y);
  p.set(c["coat"]).mix(c["back"], 0.6 * edge(out * 0.6 + p.ny * 0.5 + 0.5 * noise(p.x, p.y, p.z, 0.04, 3), 0.86, 0.1) * high);
  if (part != "wing") p.mix(c["belly"], 0.4 * edge(-out + 0.4 * noise(p.x, p.y, p.z, 0.05, 6), 0.72, 0.15) * high);
  if (t.pattern == "banded" && !toe) p.mix(c["mark"], 0.8 * edge(sin(p.along * 62 + 2 * noise(p.x, p.y, p.z, 0.05, 8)), 0.25, 0.2) * edge(out, 0.0, 0.3));
  if (toe ? p.ny > 0.25 : p.nz > 0.52 && p.s > 0.42) {
    const double v = p.along / (toe ? 0.0165 : 0.024), f = v - floor(v);
    p.mix(c["belly"], toe ? 0.1 : 0.22).tone(lerp(0.9, 1.05, f)).mix(line, 0.75 * edge(f, 0.84, 0.1));
    return;
  }
  const Cell k = cells(p.x, p.y, p.z, part == "wing" ? 0.021 : lerp(0.031, 0.018, smoothstep(0.3, 0.75, p.s)), 9, 0.62);
  p.tone(0.91 + 0.17 * k.id).mix(line, 0.62 * (1 - edge(k.d2 - k.d, 0.1, 0.08)));
}
void paint(Spot& p, const RGBs& c, const Traits& t) {
  const std::string_view on = p.on, part = p.part;
  if (const Barb* b = barb(p)) return paintWing(p, *b, c, t);
  if (on == "mane" || on == "mane2") return void(p.set(c["crest"]).tone(on == "mane2" ? 0.8 : 1));
  if (on == "ear" || on == "earIn") return void(p.set(on == "ear" ? c["coat"] : c["mark"]));
  if (p.cut == "mouth") return void(p.set(c["mouth"]));
  if (!p.cut.empty()) return void(p.set(c["line"]).tone(0.7));
  if (on == "lid") return void(p.set(c["coat"]).mix(c["back"], 0.5));
  const Shape& S = shapeOf(t);
  if (part == "trunk" || part == "neck" || part == "tail") paintBody(p, c, t, S);
  else if (part == "skull" || part == "muzzle" || part == "jaw" || part == "cheek" || part == "brow" || part == "nose" || part == "wart") paintHead(p, c, t, S);
  else paintLimb(p, c, t);
}

// ---- horns, crests, frills, teeth, fire --------------------------------------------------------------------------------------------------------
void horns(Kit& k, const Shape& S) {
  const Str kind = k.opt("horns");
  const double l = k.b("horns");
  if (kind == "none" || l < 0.05) return;
  const auto h = k.local("Head", S.hs);
  const Skin skin = k.on("Head");
  const double hs = S.hs, w = pow(l, 0.35) * hs, W = skullOf(k.traits).w;
  const auto root = [&](int s, double x, double y, double z) { return v3(h(s * x * (0.6 + 0.4 * W), y, z)); };
  const auto off = [&](const V3& p, int s) { return Vec3(p[0] * s, p[1], p[2]).multiplyScalar(l * hs).clone(); };
  const auto grow = [&](const Vec3& a, const List<V3>& pts, int s, double r, int rings, double tip = 0.08) {
    k.spike("horn", listOf<Vec3>(a, mapped(pts, [&](const V3& p) { return a.clone().add(off(p, s)); })), r * w, skin, {.tip = tip, .rings = rings, .deep = 0.1, .cols = k.n(9)});
  };
  k.sides([&](int s) {
    const Vec3 a = root(s, 0.044, 0.074, 0.008);
    if (kind == "swept") {
      grow(a, {{0.014, 0.034, -0.062}, {0.024, 0.05, -0.14}, {0.012, 0.09, -0.215}}, s, 0.0215, 12);
      grow(root(s, 0.056, 0.03, -0.004), {{0.026, 0.004, -0.05}, {0.04, 0.02, -0.1}}, s, 0.0125, 5);
    } else if (kind == "long") {
      grow(a, {{0.024, 0.05, -0.085}, {0.05, 0.075, -0.2}, {0.046, 0.14, -0.33}}, s, 0.021, 13);
      grow(root(s, 0.034, 0.08, 0.05), {{0.006, 0.03, -0.02}, {0.012, 0.06, -0.055}}, s, 0.0115, 4);
    } else if (kind == "curled") {
      grow(a, filled(9, [](int i) {
        const double q = double(i + 1) / 9, g = (0.62 - q * 1.62) * PI, r = lerp(0.068, 0.034, q);
        return V3{0.018 + 0.062 * q, r * sin(g) + 0.002 - 0.068 * sin(0.62 * PI) * 0.35, -0.052 + r * cos(g) + 0.02};
      }), s, 0.026, 12, 0.16);
    } else if (kind == "stub") grow(a, {{0.004, 0.022, -0.012}, {0.008, 0.042, -0.03}}, s, 0.0165, 3, 0.35);
    else if (kind == "crown") {
      struct Spike { V3 at, d; double r; };
      static constexpr Spike four[] = {{{0.03, 0.082, 0.02}, {0.02, 0.1, -0.11}, 0.015}, {{0.05, 0.07, -0.002}, {0.05, 0.08, -0.14}, 0.016}, {{0.058, 0.045, -0.012}, {0.075, 0.03, -0.11}, 0.013}, {{0.056, 0.016, -0.01}, {0.07, -0.01, -0.075}, 0.0105}};
      for (const auto& [at, d, r] : four) grow(root(s, at[0], at[1], at[2]), {{d[0] * 0.5, d[1] * 0.42, d[2] * 0.55}, d}, s, r, 0);
    } else if (kind == "antlers") {
      const List<V3> beam{{0.012, 0.045, -0.035}, {0.03, 0.075, -0.1}, {0.05, 0.135, -0.16}, {0.045, 0.2, -0.185}};
      grow(a, beam, s, 0.0165, 0, 0.2);
      const Curve c = curve(listOf<Vec3>(a, mapped(beam, [&](const V3& p) { return a.clone().add(off(p, s)); })));
      struct Tine { double f; V3 d; double r; };
      for (const auto& [f, d, r] : {Tine{0.2, {0.012, 0.055, 0.035}, 0.0095}, Tine{0.5, {0.028, 0.03, -0.085}, 0.01}, Tine{0.74, {0.0, 0.07, 0.03}, 0.0085}}) grow(c(f), {{d[0] * 0.5, d[1] * 0.4, d[2] * 0.6}, d}, s, r, 0, 0.2);
    }
  });
  // the horn on its nose
  const double nose = l * (kind == "swept" ? 0.8 : kind == "long" ? 1.1 : kind == "crown" ? 0.6 : 0);
  if (nose > 0) {
    const Vec3 p = v3(h(0, 0.046, snout(k.traits) - 0.045));
    k.spike("horn", {p, p.clone().add(Vec3(0, 0.022, 0.002).multiplyScalar(nose * hs)), p.clone().add(Vec3(0, 0.042, -0.012).multiplyScalar(nose * hs))}, 0.0095 * hs, skin, {.cols = 7, .steps = 5});
  }
}
/** How wide a leaf is along it: its widest near the root, its edge cut into teeth. */
Two leaf(double t) { return pow(sin(PI * pow(clamp(t * 0.98 + 0.02, 0, 1), 0.62)), 0.75) * (1 - 0.24 * mod(t * 5.2, 1)); }

/** The ridge of the whole animal by how far along its middle line: 0 the skull, 1 the end of the tail. */
struct Ridge {
  struct At { Vec3 p, up, d; };
  const Flesh& flesh;
  Curve c;
  /** Where each station of the line is on it. */
  Doubles f{0};
  Ridge(const Kit& k, const Shape& S) : flesh(k.flesh) {
    const List<Vec3> P = mapped(S.line, [](const Station& q) { return v3(q.p); });
    c = curve(P);
    for (size_t i = 1; i < P.size(); i++) f.push_back(f[i - 1] + P[i].distanceTo(P[i - 1]));
    const double all = f.back();
    for (double& l : f) l = l / all;
  }
  At at(double f) const {
    const Vec3 p = c(f), d = c(min(1, f + 0.012)).sub(c(max(0, f - 0.012))).normalize(), up(0, -d.z, d.y);
    return {flesh.hit(p, up, 0.4).value_or(p), up, d};
  }
};
/** Skin stretched over spines, both sides of it: `n` panels, `at(i, t, v)` a place in the `i`th, `t` across and `v` out along the spines. */
void stretched(Kit& k, int n, int sub, int rows, double cut, const V3& way, const Fn<Vec3(int i, double t, double v)>& at, const Fn<Skin(int i, double t)>& skin) {
  Sink& coat = k.sink("coat");
  const int cols = n * sub + 1, from = coat.count();
  Floats P(rows * cols * 3), H(P.size());
  List<V2> uv;
  List<Skin> skins;
  for (int c = 0; c < cols; c++) {
    const int i = min(n - 1, c / sub);
    skins.push_back(skin(i, double(c) / sub - i));
  }
  for (int r = 0; r < rows; r++) for (int c = 0; c < cols; c++) {
    const int i = min(n - 1, c / sub), m = (r * cols + c) * 3;
    const double t = double(c) / sub - i, v = (double(r) / (rows - 1)) * (1 - cut * sin(PI * t));
    const Vec3 q = at(i, t, v);
    for (int j = 0; j < 3; j++) P[m + j] = static_cast<float>(q.getComponent(j)), H[m + j] = static_cast<float>(way[j]);
    uv.push_back({v, t == 0 ? 0 : min(t, 1 - t) * 2});
  }
  addGrid(coat, rows, cols, P, [&](int, int c) -> const Skin& { return skins[c]; }, {.hint = &H});
  tagged(k, "frill", from, [&](int j) { const V2& q = uv[j % uv.size()]; return V3{0, q[0], q[1]}; });
}
void crest(Kit& k, const Shape& S) {
  const Str kind = k.opt("crest");
  const double l = k.b("crest");
  if (kind == "none" || l < 0.05) return;
  const Ridge R(k, S);
  const Doubles& F = R.f;
  const double n0 = lerp(F[1], F[2], 0.6), seat = lerp(F[S.neckTo], F[S.neckTo + 1], 0.1) - 0.02, back = lerp(F[S.neckTo], F[S.neckTo + 1], 1) + 0.03, tail = F[S.tailFrom], end = kind == "mane" ? 0.97 : 0.9;
  const double m = l * (0.6 + 0.4 * S.g) * (S.form == LONG ? 0.8 : 1);
  // (a gap before the wings, where a rider sits)
  const auto high = [&](double f) {
    if (f < seat) return 0.45 + 0.55 * sin(PI * pow((f - n0) / (seat - n0), 0.8)) - 0.35 * smoothstep(seat - 0.05, seat, f);
    if (f < back) return 0.0;
    return f < tail ? lerp(0.35, 0.95, smoothstep(back, lerp(back, tail, 0.6), f)) : lerp(0.95, 0.16, pow((f - tail) / (end - tail), 0.8));
  };
  const auto each = [&](double gap, auto draw) {
    double f = n0;
    int i = 0;
    while (f < end) {
      const double h = high(f);
      if (h > 0) draw(R.at(f), f, h, i++);
      f += (gap * (0.55 + 0.45 * max(0.3, h))) / S.length * max(0.8, sqrt(m));
    }
  };
  using At = Ridge::At;
  if (kind == "plates") each(0.062, [&](const At& q, double, double h, int i) {
    const double H = 0.083 * h * m * (i % 2 ? 0.86 : 1);
    blade(k.sink("crest"), q.p.clone().addScaledVector(q.up, -0.012), q.up.clone().multiplyScalar(H + 0.012).addScaledVector(q.d, H * 0.55), q.d, {.wide = 0.036 * sqrt(h * m), .thick = 0.0062 * sqrt(m), .shape = [](double t) { return Two(pow(1 - t, 0.75), (1 - t) * (0.85 + 0.5 * t)); }, .n = 6, .skin = k.skinAt(q.p)});
  });
  else if (kind == "leaves") each(0.05, [&](const At& q, double, double h, int i) {
    static constexpr double lean[] = {0, 0.5, -0.5};
    const double H = 0.115 * h * m, a = lean[i % 3];
    blade(k.sink("crest"), q.p.clone().addScaledVector(q.up, -0.01), q.up.clone().multiplyScalar(H * 0.75).addScaledVector(q.d, H * 0.7).add({a * H, 0, 0}), q.d.clone().add({a * 0.8, 0, 0}), {.wide = 0.026 * sqrt(h * m), .thick = 0.0035, .shape = leaf, .bend = q.d.clone().multiplyScalar(H * 0.25), .n = 11, .skin = k.skinAt(q.p)});
  });
  else if (kind == "spikes") each(0.056, [&](const At& q, double, double h, int i) {
    const double H = 0.078 * h * m * (i % 2 ? 0.7 : 1.05);
    k.spike("crest", {q.p.clone().addScaledVector(q.up, -0.012), q.p.clone().addScaledVector(q.up, H * 0.5).addScaledVector(q.d, H * 0.22), q.p.clone().addScaledVector(q.up, H * 0.92).addScaledVector(q.d, H * 0.8)}, 0.0135 * sqrt(h * m), k.skinAt(q.p), {.cols = 7, .steps = 5});
  });
  else if (kind == "ice") each(0.05, [&](const At& q, double, double h, int i) {
    const double H = 0.115 * h * m * (0.55 + 0.6 * hash(i * 3.7)), a = (hash(i * 5.3) - 0.5) * 0.7;
    blade(k.sink("crest"), q.p.clone().addScaledVector(q.up, -0.014), q.up.clone().multiplyScalar(H).addScaledVector(q.d, H * (0.25 + 0.4 * hash(i * 2.1))).add({a * H, 0, 0}), q.d, {.wide = 0.0165 * sqrt(m), .thick = 0.0125 * sqrt(m), .shape = [](double t) { return Two(t < 0.62 ? lerp(0.8, 1, t / 0.62) : (1 - t) / 0.38 + 0.02); }, .n = 5, .skin = k.skinAt(q.p)});
  });
  else if (kind == "sail") {
    // a fin on spines, one piece from the skull to the shoulders and another from the wings down the tail
    struct Piece { double a, b; int n; };
    struct Spine { Vec3 p, up, tip; Skin skin; };
    for (const Piece& s : {Piece{n0, seat, 9}, Piece{back, 0.86, 20}}) {
      const List<Spine> at = filled(s.n + 1, [&](int i) {
        const double f = lerp(s.a, s.b, double(i) / s.n);
        const At q = R.at(f);
        const double H = 0.095 * m * max(0.12, high(f)) * (i == 0 || i == s.n ? 0.35 : 1);
        return Spine{q.p, q.up, q.p.clone().addScaledVector(q.up, H).addScaledVector(q.d, H * 0.5), k.skinAt(q.p)};
      });
      for (const int g : {1, -1}) stretched(k, s.n, 4, 5, 0.24, {double(g), 0, 0}, [&](int i, double t, double v) {
        const Spine &a = at[i], &b = at[i + 1];
        return Vec3(a.p.clone().lerp(b.p, t).addScaledVector(a.up, -0.008).lerp(a.tip.clone().lerp(b.tip, t), v).add({g * 0.0018, 0, 0}));
      }, [&](int i, double t) {
        Skin w = at[i].skin;
        for (size_t j = 0; j < w.size(); j++) w[j] = static_cast<float>(lerp(w[j], at[i + 1].skin[j], t));
        return w;
      });
      for (const Spine& q : at) k.spike("crest", {q.p.clone().addScaledVector(q.up, -0.01), q.p.clone().lerp(q.tip, 0.55), q.tip.clone().addScaledVector(q.tip.clone().sub(q.p).normalize(), 0.012 * m)}, 0.0052 * sqrt(m), q.skin, {.cols = 6, .steps = 5});
    }
  } else if (kind == "mane") each(0.021, [&](const At& q, double f, double h, int i) {
    const double H = max(0.5, h) * m, wild = f < seat ? 1 : 0.6;
    for (const double a : f < seat ? Doubles{0, 0.9, -0.9, 0.45, -0.45} : Doubles{0, 0.7, -0.7})
      k.lock(q.p.clone().add({a * 0.024, -0.004 - 0.012 * a * a, 0}), q.up.clone().multiplyScalar(0.7 - 0.25 * abs(a)).addScaledVector(q.d, 0.75).add({a * 0.62 * wild, 0, 0}), {.len = 0.135 * H * (0.8 + 0.45 * hash(i * 3.1 + a)), .wide = 0.021 * sqrt(H), .thick = 0.45, .droop = 0.15, .curl = 0.4 * (hash(i * 7.7 + a) - 0.5), .flat = {1, 0, 0}, .points = 6, .on = (i + (a > 0 ? 1 : 0)) % 3 ? "mane" : "mane2"});
  });
}
void frill(Kit& k, const Shape& S) {
  const Str kind = k.opt("frill");
  const double hs = S.hs, W = 0.6 + 0.4 * skullOf(k.traits).w, big = lerp(0.8, 1.15, clamp(k.b("crest") / 1.6, 0, 1));
  const auto h = k.local("Head", hs);
  if (kind == "ears") return k.ear({.line = {h(0.05 * W, 0.034, 0.002), h(0.084 * W, 0.048, -0.03), h(0.118 * W, 0.048, -0.078)}, .face = {0.55, 0.1, 0.85}, .wide = 0.024 * hs, .cup = 0.65});
  k.sides([&](int s, const Str& side) {
    const Skin skin = k.on(side + "Ear");
    const auto P = [&](double x, double y, double z) { return v3(h(x * W * s, y, z)); };
    if (kind == "spikes") {
      struct Spike { double y, z, a, l, r; };
      for (const auto& [y, z, a, l, r] : {Spike{0.03, -0.012, 26, 0.07, 0.0105}, Spike{0.004, -0.008, 2, 0.078, 0.0115}, Spike{-0.02, 0.004, -24, 0.062, 0.0105}, Spike{-0.036, 0.022, -52, 0.042, 0.008}}) {
        const Vec3 p = P(0.052, y, z), d = Vec3(0.55 * s, sin((a * PI) / 180), -0.8).normalize().multiplyScalar(l * hs * big);
        k.spike("horn", {p, p.clone().addScaledVector(d, 0.55), p.clone().add(d).add({0, 0.01 * hs, 0})}, r * hs, k.on("Head"), {.cols = 7, .steps = 5});
      }
    } else if (kind == "fins" || kind == "leaves") {
      // [degrees over level, length] of each ray
      const bool fins = kind == "fins";
      const List<V2> rays = fins ? List<V2>{{74, 0.1}, {40, 0.128}, {6, 0.128}, {-28, 0.108}, {-58, 0.075}} : List<V2>{{66, 0.1}, {36, 0.135}, {6, 0.14}, {-24, 0.12}, {-54, 0.085}};
      const List<Vec3> root = filled(5, [&](int i) { return P(0.05, lerp(0.034, -0.026, double(i) / 4), lerp(-0.012, 0.016, abs(double(i) / 4 - 0.35))); });
      const List<Vec3> dir = mapped(rays, [&](const V2& r) { return Vec3(Vec3(0.6 * s, 0.9 * sin((r[0] * PI) / 180), -0.78 * cos((r[0] * PI) / 180) - 0.12).normalize().multiplyScalar(r[1] * hs * big)); });
      if (!fins) {
        for (int i = 0; i < 5; i++) blade(k.sink("crest"), root[i], dir[i], {0, 1, 0.2}, {.wide = 0.027 * hs * big, .thick = 0.0035 * hs, .shape = leaf, .bend = {0.012 * s, 0.01, -0.012}, .n = 11, .skin = skin});
        return;
      }
      const List<Vec3> ends = filled(5, [&](int i) { return root[i].clone().add(dir[i]).clone(); });
      for (const int g : {1, -1}) stretched(k, 4, 5, 6, 0.2, {double(g * s), 0, g * 0.8}, [&](int i, double t, double v) {
        return Vec3(root[i].clone().lerp(root[i + 1], t).lerp(ends[i].clone().lerp(ends[i + 1], t), v).add({g * s * 0.0014, 0, g * 0.0014}));
      }, [&](int, double) { return skin; });
      for (int i = 0; i < 5; i++) k.spike("horn", {root[i], root[i].clone().lerp(ends[i], 0.6), ends[i].clone().add(ends[i].clone().sub(root[i]).multiplyScalar(0.09))}, 0.0056 * hs, skin, {.cols = 6, .steps = 5});
    }
  });
}
void tailEnd(Kit& k, const Shape& S) {
  const Str kind = k.opt("tailEnd");
  const List<YZ>& T = S.J.tail;
  const size_t n = T.size();
  const Vec3 a(0, T[n - 1][0], T[n - 1][1]), d = a.clone().sub({0, T[n - 2][0], T[n - 2][1]}).normalize(), X(1, 0, 0), up(0, -d.z, d.y);
  const Skin skin = k.on("Tail" + text(double(n - 1)));
  const double m = sqrt(S.g) * (0.75 + 0.25 * k.b("crest"));
  if (kind == "spade") {
    blade(k.sink("crest"), a.clone().addScaledVector(d, -0.03), d.clone().multiplyScalar(0.185 * m), X, {.wide = 0.058 * m, .thick = 0.0125 * m, .shape = [](double t) { return Two(t < 0.24 ? lerp(0.22, 0.26, t / 0.24) : t < 0.36 ? lerp(0.26, 1, (t - 0.24) / 0.12) : pow((1 - t) / 0.64, 0.8)); }, .n = 11, .skin = skin});
  } else if (kind == "leaf") {
    blade(k.sink("crest"), a.clone().addScaledVector(d, -0.03), d.clone().multiplyScalar(0.24 * m), X, {.wide = 0.06 * m, .thick = 0.006 * m, .shape = [](double t) { return Two(pow(sin(PI * pow(clamp(t * 0.97 + 0.03, 0, 1), 0.62)), 0.8) * (1 - 0.2 * mod(t * 6.2, 1))); }, .bend = up.clone().multiplyScalar(0.03), .n = 15, .skin = skin});
  } else if (kind == "spikes") {
    for (const auto& [b, w, l, r] : {V4{0.05, 1, 0.115, 0.0125}, V4{0.05, -1, 0.115, 0.0125}, V4{0.0, 0.8, 0.1, 0.0115}, V4{0.0, -0.8, 0.1, 0.0115}, V4{-0.02, 0, 0.09, 0.0125}}) {
      const Vec3 p = a.clone().addScaledVector(d, -b), q = X.clone().multiplyScalar(w).addScaledVector(up, 0.35).addScaledVector(d, 0.85 - 0.35 * abs(w)).normalize();
      k.spike("horn", {p, p.clone().addScaledVector(q, l * 0.55 * m), p.clone().addScaledVector(q, l * m).addScaledVector(d, 0.018 * m)}, r * m, k.skinAt(p), {.cols = 7, .steps = 5});
    }
  } else if (kind == "ice") {
    for (int i = 0; i < 8; i++) {
      const double w = (double(i) / 8) * TAU;
      const Vec3 p = a.clone().addScaledVector(d, -0.03 + 0.012 * (i % 3)), q = d.clone().multiplyScalar(0.8).addScaledVector(X, 0.62 * cos(w)).addScaledVector(up, 0.62 * sin(w)).normalize();
      blade(k.sink("crest"), p, q.clone().multiplyScalar((0.09 + 0.06 * hash(i * 3.3)) * m), X, {.wide = 0.0135 * m, .thick = 0.011 * m, .shape = [](double t) { return Two(t < 0.62 ? 0.95 : (1 - t) / 0.38 + 0.02); }, .n = 5, .skin = skin});
    }
  } else if (kind == "tuft") {
    for (int i = 0; i < 11; i++) {
      const double w = i * 2.4;
      const Vec3 q = d.clone().addScaledVector(X, 0.42 * cos(w)).addScaledVector(up, 0.42 * sin(w) + 0.1), p = a.clone().addScaledVector(d, -0.075 + 0.085 * (double(i) / 11));
      k.lock(p, q, {.len = (0.15 + 0.07 * hash(i)) * m, .wide = 0.03 * m, .thick = 0.5, .droop = -0.1, .curl = 0.4 * (hash(i * 3) - 0.5), .points = 6, .on = i % 2 ? "mane" : "mane2"});
    }
  } else if (kind == "fin") {
    blade(k.sink("crest"), a.clone().addScaledVector(d, -0.1), d.clone().multiplyScalar(0.24 * m), up, {.wide = 0.055 * m, .thick = 0.005 * m, .shape = [](double t) { return Two(pow(sin(PI * pow(clamp(t * 0.96 + 0.04, 0, 1), 0.8)), 0.7) * (1 - 0.14 * mod(t * 5, 1))); }, .n = 11, .skin = skin});
  }
}
void mouthful(Kit& k, const Shape& S) {
  const double hs = S.hs, L = snout(k.traits);
  const auto h = k.local("Head", hs);
  const Skull& K = skullOf(k.traits);
  const Muzzle m{L};
  const bool blunt = k.opt("skull") == "blunt";
  const double small = K.teeth;
  const auto up = [](double z) { return -0.0125 + (z - 0.052) * 0.05; };
  const auto low = [](double z) { return -0.0205 - (z - 0.052) * 0.085; };
  k.teeth({h(0.0335 * K.w, up(m(0.17)), m(0.17)), h(0.038 * K.w, up(m(0.13)), m(0.13)), h(0.044 * K.w, up(0.08), 0.08)}, 6, [&](double f) { return (0.0155 - 0.007 * f) * hs * small; }, {0.08, -1, 0.05}, "Head");
  k.teeth({h(0.0275 * K.w, low(L - 0.04), L - 0.04), h(0.031 * K.w, low(m(0.17)), m(0.17)), h(0.038 * K.w, low(m(0.12)), m(0.12))}, 6, [&](double f) { return (0.0125 - 0.004 * f) * hs * small; }, {0.04, 1, 0}, "Jaw");
  k.teeth({h(0.026 * K.w, up(L) - 0.001, L - 0.013), h(0.0, up(L) - 0.001, L - 0.005)}, 3, 0.0105 * hs * min(1, small), {0, -1, 0.1}, "Head");
  if (small > 0.6) k.sides([&](int s) {
    const auto fang = [&](double x, double y, double z, double l, int dir, const Str& bone) {
      const Vec3 p = v3(h(x * s, y, z));
      k.spike("tooth", {p, p.clone().add(Vec3(0.004 * s, dir * l * 0.55, 0.003).multiplyScalar(hs)), p.clone().add(Vec3(0.003 * s, dir * l, -0.003).multiplyScalar(hs))}, 0.0062 * hs * (blunt && dir > 0 ? 1.35 : 1), k.on(bone), {.cols = 6, .steps = 4});
    };
    fang(0.0315 * K.w, up(L - 0.02) + 0.004, L - 0.024, 0.029 * small, -1, "Head");
    fang(0.0335 * K.w, low(L - 0.055) + 0.001, L - 0.055, blunt ? 0.046 : 0.026 * small, 1, "Jaw");
  });
  // a forked tongue
  const Skin T = k.on("Tongue");
  const Curve c = curve({h(0, -0.026, 0.052), h(0, -0.0215, 0.09), h(0, -0.024, m(0.15)), h(0, -0.028, L - 0.055)});
  sweep(k.sink("tongue"), filled(9, [&](int i) { return c(double(i) / 8); }), [&](double f) { return Girth(lerp(0.0165, 0.0095, f) * hs * K.w, 0.0042 * hs); }, T, {.cols = 8, .caps = true, .up = {1, 0, 0}});
  k.sides([&](int s) { k.spike("tongue", {h(0.004 * s, -0.028, L - 0.058), h(0.008 * s, -0.0285, L - 0.04), h(0.0125 * s, -0.026, L - 0.024)}, 0.0045 * hs, T, {.cols = 6, .steps = 4}); });
}
/** How many times bigger the breath is than the spark it is modelled as, at the back of the throat. */
constexpr double BLAZE = 22;
void breath(Kit& k, const Shape& S) {
  const Str kind = k.opt("breath");
  k.anchor("fire", {.bone = "Head", .at = k.local("Head", S.hs)(0, -0.014, snout(k.traits) + 0.01), .up = {0, 1, 0}, .ahead = {0, 0, 1}, .r = 0.03 * S.hs});
  if (kind == "none") return;
  const Vec3 o = v3(k.j("Flame"));
  const double u = S.hs / BLAZE;
  const auto skin = k.chain({"Flame", "Flame2", "Flame3"});
  const auto at = [&](double r, double a, double z) { return Vec3(o.clone().add(Vec3(r * cos(a), r * sin(a), z).multiplyScalar(u))); };
  const bool frost = kind == "frost", gas = kind == "gas";
  // a jet from the throat, a body round it that begins in teeth, and tongues that leave that: each shows where the next one ends
  const auto body = [&](std::string_view channel, double z0, double z1, double jag, auto r) {
    constexpr int n = 12, c = 15;
    Floats P((n + 1) * c * 3), H(P.size());
    List<Skin> skins;
    for (int i = 0; i <= n; i++) for (int j = 0; j < c; j++) {
      const double f = double(i) / n, a = (double(j) / c) * TAU, z = lerp(z0 + jag * (0.5 + 0.5 * cos(a * 5)), z1 * (0.86 + 0.14 * cos(a * 3 + 1)), f);
      const int m = (i * c + j) * 3;
      at(r(f) * (1 + 0.1 * f * cos(a * 5 + f * 5)), a, z).toArray(P, m);
      Vec3(cos(a), sin(a), 0).toArray(H, m);
      skins.push_back(skin({P[m], P[m + 1], P[m + 2]}));
    }
    addGrid(k.sink(channel), n + 1, c, P, [&](int i, int j) -> const Skin& { return skins[i * c + j]; }, {.closed = true, .hint = &H});
  };
  body("fireCore", 0, 0.6, 0, [](double f) { return 0.011 + 0.05 * pow(f, 1.1) * (f > 0.9 ? 0.3 : 1); });
  body("fireMid", 0.12, 0.98, 0.16, [](double f) { return 0.014 + 0.105 * pow(f, 0.85) * sqrt(max(0, 1 - pow(f, 4))); });
  struct Ring { double z; int n; double r, l, w; };
  static constexpr Ring FROST[] = {{0.2, 6, 0.04, 0.3, 0.024}, {0.42, 8, 0.08, 0.34, 0.032}, {0.66, 7, 0.09, 0.42, 0.034}}, FLAMES[] = {{0.24, 4, 0.03, 0.36, 0.036}, {0.42, 6, 0.062, 0.44, 0.05}, {0.64, 6, 0.085, 0.5, 0.055}};
  for (int ring = 0; ring < 3; ring++) for (int j = 0; j < (frost ? FROST : FLAMES)[ring].n; j++) {
    const auto& [z, n, r, l, w] = (frost ? FROST : FLAMES)[ring];
    const double a = ((j + 0.5 * (z > 0.4 && z < 0.6 ? 1 : 0)) / n) * TAU + z * 3, len = l * (0.7 + 0.55 * hash(j * 3.3 + z * 17)), turn = hash(j * 5.1 + z * 7) > 0.5 ? 1 : -1;
    const Vec3 d(cos(a), sin(a), 0), t(-sin(a), cos(a), 0);
    // (a flame leaves the rest in an S, its end thrown outward)
    BladeOptions b{.wide = w * u, .thick = 0.02 * u, .bend = d.clone().multiplyScalar(0.05 * u), .n = 9, .skin = skin};
    if (frost) b.shape = [](double f) { return Two(f < 0.5 ? 0.9 : (1 - f) * 1.8); };
    else {
      b.shape = [](double f) { return Two(pow(sin(PI * pow(clamp(f * 0.96 + 0.04, 0, 1), 0.55)), 0.9)); };
      b.sway = [&](double f) { return 0.045 * u * turn * sin(f * 5.2) * f; };
    }
    blade(k.sink("fire"), at(r * 0.85, a, z), Vec3(d.x * 0.2, d.y * 0.2 + (gas ? 0.1 : 0.05), 1).multiplyScalar(len * u), t, b);
  }
}
/** Whiskers, a beard, flames of hair at the elbows. */
void easternHair(Kit& k, const Shape& S) {
  const double hs = S.hs, L = snout(k.traits), wide = skullOf(k.traits).w, crest = k.b("crest");
  const auto h = k.local("Head", hs);
  k.sides([&](int s, const Str& side) {
    const List<Str> bones{side + "Whisker", side + "Whisker2", side + "Whisker3"};
    const Vec3 w1 = v3(k.j(bones[1])), w2 = v3(k.j(bones[2]));
    const Curve c = curve({h(0.026 * s, 0.004, L - 0.03), w1, w2, w2.clone().add(Vec3(0.045 * s, 0.02, -0.1).multiplyScalar(hs))});
    sweep(k.sink("whisker"), filled(17, [&](int i) { return c(double(i) / 16); }), [&](double f) { return Girth(lerp(0.0062, 0.0014, f) * hs); }, k.chain(bones), {.cols = 6, .caps = true});
    for (int i = 0; i < 9; i++) {
      const double a = double(i) / 8;
      k.lock(h(lerp(0.05, 0.056, a) * wide * s, lerp(-0.04, 0.05, a), lerp(0.03, -0.012, a) - 0.012 * (i % 2)), {0.55 * s, lerp(-0.6, 0.5, a), -0.75}, {.len = (0.115 + 0.04 * hash(i)) * hs * crest, .wide = 0.029 * hs, .thick = 0.4, .droop = 0.1, .curl = 0.4 * (hash(i * 3.3) - 0.5), .points = 6, .on = i % 2 ? "mane" : "mane2"});
    }
    for (const Str bone : {"Forearm", "Foot"}) {
      const Vec3 q = v3(k.j(side + bone));
      for (int i = 0; i < 2; i++) k.lock(q.clone().add({0.01 * s, 0.01 - 0.024 * i, -0.02}), {0.3 * s, 0.25 - 0.3 * i, -1}, {.len = 0.095 - 0.02 * i, .wide = 0.026, .thick = 0.5, .droop = 0.1, .points = 5, .on = i % 2 ? "mane2" : "mane"});
    }
  });
  for (int i = 0; i < 8; i++) {
    const int s = i % 2 ? 1 : -1;
    const double z = lerp(0.09, L - 0.035, double(i / 2) / 3);
    k.lock(h(0.011 * s, -0.046, z), {0.14 * s, -0.75, -0.65}, {.len = (0.085 + 0.03 * hash(i)) * hs, .wide = 0.0155 * hs, .thick = 0.5, .droop = -0.15, .points = 5, .on = i % 3 ? "mane" : "mane2"});
  }
}
/** Where the claws of a wing's knuckles grow. */
List<V3> knuckles(const Kit& k) {
  const V3 w = k.j("LeftWingHand");
  return mapped(Doubles{-0.02, 0.002, 0.024}, [&](double x) { return V3{w[0] + x, 0.022, w[2] + 0.05 - abs(x) * 0.4}; });
}
void parts(Kit& k) {
  const Shape& S = shapeOf(k.traits);
  const double hs = S.hs, big = k.b("claws");
  const Toes& t = *k.kept.find<Toes>();
  const bool child = k.opt("pupil") == "round";
  k.eye({.at = k.local("Head", hs)(0.05, 0.048, 0.088), .r = 0.0168 * hs * k.b("eyes"), .dir = child ? V3{0.74, 0.12, 0.7} : V3{0.85, 0.12, 0.55}, .iris = 0.95, .pupil = child ? 0.62 : 0.55, .shape = child ? "round" : "slit", .lid = child ? 8.0 : 24, .slant = child ? 0.0 : -9, .rim = 0.3});
  const double cy = S.J.chest[0], cz = S.J.chest[1];
  {
    // where a rider sits: before the wings, where the crest leaves room
    const double ny = S.J.neck[0][0], nz = S.J.neck[0][1];
    const Vec3 ax = Vec3(0, ny - cy, nz - cz).normalize(), at(0, lerp(cy, ny, 0.42), lerp(cz, nz, 0.42)), up(0, ax.z, -ax.y);
    const Vec3 top = k.flesh.hit(at, up, 0.5).value_or(at);
    const Vec3 side = k.flesh.hit(at, {1, 0, 0}, 0.5, true).value_or(at);
    k.anchor("seat", {.bone = "Chest", .at = top, .up = up, .ahead = ax, .r = side.x});
  }
  mouthful(k, S);
  horns(k, S);
  crest(k, S);
  frill(k, S);
  tailEnd(k, S);
  breath(k, S);
  if (!t.fore.empty()) k.claws("Paw", t.fore, 0.034 * big, 0.0112 * big, {.drop = 0.5});
  if (S.form == ON_TWO) k.claws("WingHand", knuckles(k), 0.036 * big, 0.0115 * big, {.drop = 0.4});
  k.claws("Toe", t.hind, 0.034 * big, 0.0112 * big, {.drop = 0.5});
  if (S.form == LONG) return easternHair(k, S);
  const double z1 = S.J.loin[1] - 0.03;
  webbed(k, {.flank = {{0.12 * S.g, cy + 0.03, cz - 0.1}, {0.12 * S.g, cy + 0.01, lerp(cz, z1, 0.6)}, {0.1 * S.g, cy, z1}}, .bone = {0.0125, 0.0045}, .scallop = 0.17, .sag = 0.018, .torn = k.opt("membrane") == "torn" ? 0.75 : 0, .seed = k.traits.seed, .thumb = 1, .nails = 0.8 * big});
}

// ---- what it does ------------------------------------------------------------------------------------------------------------------------------
/** The breath, `k` of its full size: it leaps out of the throat, flickers and swells. */
void blaze(APose& p, double k, double t) {
  if (k < 0.02) return;
  const double s = BLAZE * k, f = wave(t * 7.3), g = wave(t * 5.1 + 0.3);
  p.scales.set("Flame", {s * (0.94 + 0.07 * f), s * (0.94 + 0.07 * f), s * (0.97 + 0.05 * g)});
  p.scales.set("Flame2", {1 + 0.1 * g, 1 + 0.1 * g, 1 + 0.05 * f});
  p.scales.set("Flame3", {1 - 0.13 * f, 1 - 0.13 * f, 1 + 0.14 * g});
  p.turn("Flame", 6 + 1.5 * f, 2 * g).turn("Flame2", 3 * g, 5 * wave(t * 4.1)).turn("Flame3", 5 * f - 3, 7 * wave(t * 4.1 - 0.2));
  p.turn("Tongue", 14);
}
/** Its wings, where it does not stand on them. */
void lifted(APose& p, const Wings& o) {
  const WingRig* rig = rigOf(p.skel);
  if (!rig || !rig->plan.walks) wings(p, o);
}
OwnClips own() {
  return {
    {"Call", clip("Roar", "voice", 4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // a breath in with the neck drawn back, then the whole length of it thrown out and shaken; a grunt after
      const double inn = hold(t, 0, 0.65, 0.8, 1.1), out = hold(t, 0.85, 1.12, 2.5, 3.1), g = hold(t, 3.05, 3.2, 3.25, 3.5), w = hold(t, 0.6, 1.2, 2.5, 3.5), k = hold(t, 0, 0.55, 3.1, 3.95), n = small(a);
      stood(p, w);
      p.z += -0.07 * inn + 0.08 * out;
      p.y -= 0.07 * inn + 0.03 * out;
      p.up += -2 * inn + 4 * out;
      p.spine({.arch = 9 * inn - 9 * out});
      p.shift("FL", {.out = 0.05 * w, .ahead = 0.1 * out}).shift("FR", {.out = 0.05 * w, .ahead = -0.04 * out});
      neckWay(p, k, lerp(62, 34, out), lerp(48, 24 + 14 * n, out), {.left = 16 * out * wave((t - 0.85) * 0.42), .look = -14 * inn + 14 * out + 1.4 * out * wave(t * 11), .turn = 5 * out * wave((t - 0.8) * 0.42), .bow = 12 * inn});
      p.jaw(8 * inn + 44 * out + 22 * g + 2 * out * wave(t * 13));
      p.turn("Tongue", -12 * out);
      wings(p, {.spread = 0.92 * w, .raise = 112 * w + 5 * out * wave(t * 1.6), .pitch = -10 * w, .fold = 0.1 * w, .bend = 12 * w});
      p.tail({.up = 10 * out, .curl = 20 * out, .wave = 7 * w, .at = t * 0.7, .turns = 0.6});
      p.ears({.back = 26 * out - 8 * inn});
      p.blink(0.55 * out);
    }, {.marks = {{"roar", 1.05}}})},
    {"Attack", clip("Strike", "fight", 1.15, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // the neck drawn back into its S, and let go like a whip
      const double w = hold(t, 0, 0.36, 0.42, 0.58), s = hold(t, 0.42, 0.55, 0.64, 1.1), k = hold(t, 0, 0.3, 0.75, 1.15), n = small(a);
      p.z += -0.1 * w + 0.2 * s;
      p.y -= 0.08 * w + 0.05 * s;
      p.up += 3 * w - 4 * s;
      p.spine({.arch = 9 * w - 6 * s});
      neckWay(p, k, lerp(88, 26 + 12 * n, s), lerp(58, 2 + 10 * n, s), {.look = lerp(-22, 4, s), .tilt = 12 * s, .bow = 16 * w});
      p.jaw(40 * hold(t, 0.34, 0.5, 0.56, 0.61) + 7 * hold(t, 0.6, 0.66, 0.85, 1.05));
      p.leg("FL", {.up = 0.13 * hold(t, 0.42, 0.5, 0.5, 0.58), .ahead = 0.26 * s, .flex = 26 * hold(t, 0.42, 0.5, 0.5, 0.58)});
      p.leg("H", {.tip = 18 * s});
      lifted(p, {.spread = 0.3 * w + 0.16 * s, .raise = 34 * w + 46 * s, .sweep = -10 * s, .fold = 0.4});
      p.tail({.up = 8 * s, .curl = 14 * w});
      p.ears({.back = 34 * max(w, s)});
    }, {.marks = {{"bite", 0.58}}})},
    {"BreatheFire", clip("Breathe fire", "fight", 3.9, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // it swells, holds it, and lays it down from one side to the other; a cough of sparks at the end
      const double inn = hold(t, 0, 0.8, 1.0, 1.22), out = hold(t, 1.02, 1.24, 2.7, 3.05), k = hold(t, 0, 0.6, 3.05, 3.85), side = keys(t, {{1.2, 24}, {1.5, 22}, {2.55, -24}, {2.8, -20}}), n = small(a), cough = hold(t, 3.12, 3.2, 3.22, 3.36);
      p.z += -0.12 * inn + 0.07 * out;
      p.y -= 0.06 * inn + 0.06 * out;
      p.up += 6 * inn - 1 * out;
      p.spine({.arch = 10 * inn - 8 * out, .left = side * 0.2 * k});
      p.breathe(0.25, 7 * inn);
      p.shift("F", {.out = 0.07 * k, .ahead = 0.05 * out});
      neckWay(p, k, lerp(86, 40, out), lerp(66, 14 + 16 * n, out), {.left = side * out, .look = lerp(-18, -5 + 6 * n, out) + 1.2 * out * wave(t * 9), .turn = side * 0.4 * out, .bow = 14 * inn});
      p.jaw(10 * inn * hold(t, 0, 0.2, 0.5, 0.8) + 44 * out + 24 * cough + 1.6 * out * wave(t * 11));
      blaze(p, hold(t, 1.14, 1.34, 2.72, 2.98) + 0.2 * cough, t);
      lifted(p, {.spread = 0.5 * out + 0.2 * inn, .raise = 62 * out + 26 * inn + 3 * out * wave(t * 5), .sweep = -8 * out, .fold = 0.3, .bend = 6 * out});
      p.tail({.up = 6 * out, .curl = 16 * k, .wave = 5, .at = t * 0.6});
      p.ears({.back = -10 * inn + 30 * out});
      p.blink(0.5 * out + hold(t, 0.7, 0.8, 0.95, 1.05));
    }, {.marks = {{"fire", 1.2}, {"out", 2.85}}})},
    {"HoverAndBreathe", clip("Breathe fire in the air", "air", BEAT * 5, true, [hover = FLIGHT().at("Hover").fn](APose& p, double t, double u, const A& a) {
      hover(p, t, mod(u * 5, 1), a);
      const double out = hold(u, 0.24, 0.32, 0.74, 0.82), inn = hold(u, 0.06, 0.18, 0.24, 0.3), side = 26 * sin(TAU * (u - 0.3) * 1.1) * out;
      p.up += 5 * inn - 6 * out;
      p.neck({.up = 9 * inn - 15 * out, .left = side}).head({.up = 8 * inn - 6 * out, .left = side * 0.4});
      p.jaw(6 * inn + 44 * out);
      blaze(p, hold(u, 0.26, 0.33, 0.74, 0.8), t);
      p.ears({.back = 22 * out});
    }, {.marks = {{"fire", BEAT * 1.4}, {"out", BEAT * 3.9}}})},
    {"TailLash", clip("Lash with the tail", "fight", 1.7, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // drawn round to one side, then the hips throw it across; the head looks where it goes
      const double w = hold(t, 0, 0.45, 0.52, 0.8), s = keys(t, {{0.5, 0}, {0.84, 1.06}, {1.0, 1}, {1.62, 0}}), k = hold(t, 0, 0.35, 1.2, 1.7), turn = -14 * w + 22 * s;
      p.y -= 0.1 * k;
      p.left += turn;
      p.roll += 6 * s - 4 * w;
      p.spine({.left = -12 * w + 20 * s});
      p.hips(0, 12 * w - 24 * s);
      p.shift("H", {.out = 0.07 * k});
      const double over = keys(t, {{0.1, 0}, {0.5, 62}, {0.86, 70}, {1.1, 60}, {1.7, 0}});
      neckWay(p, k, 56, 30, {.left = over * 0.8, .look = -6, .turn = over * 0.4});
      p.tail({.up = 4 * k, .curl = 14 * k, .sweep = 105 * w - 150 * s, .wave = 12 * k, .at = t * 1.4, .turns = 0.7});
      lifted(p, {.spread = 0.18 * k, .raise = 24 * k, .fold = 0.5});
      p.jaw(16 * hold(t, 0.6, 0.8, 1, 1.4));
      p.ears({.back = 26 * k});
    }, {.marks = {{"hit", 0.84}}})},
    {"GuardHoard", clip("Lie on its hoard", "rest", 8, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // rolled round what is its own, chin on it, one eye open; something moves, and the head is up
      const double up = hold(t, 3.1, 3.5, 5.6, 6.7), l = up * keys(t, {{3.4, 0}, {3.9, 34}, {4.5, 30}, {5.1, -26}, {5.8, 0}}), n = small(a);
      lie(p, 1);
      folded(p);
      p.spine({.left = 24});
      p.shift("F", {.ahead = -0.1});
      p.shift("FR", {.ahead = 0.14 * hold(t, 6.2, 6.6, 6.9, 7.6)});
      neckWay(p, 1, lerp(-12, 48, up), lerp(-20 + 8 * n, 26, up), {.left = lerp(n != 0 ? 78 : 118, 46, up) + l, .look = lerp(-4, -10, up), .turn = 14 + l * 0.3, .tilt = -8 * (1 - up), .bow = 14 * (1 - up)});
      p.tail({.up = -4, .sweep = 160, .wave = 6 * hold(t, 5.4, 6, 6.8, 7.6), .at = t * 0.8});
      wings(p, {.spread = 0.14 + 0.1 * up, .raise = 14 + 12 * up + 2.4 * wave(u * 2), .fold = 0.6}, 'L');
      p.breathe(u * 2, 1.6);
      p.blink(max(0.55 * (1 - up), blinks(t, 2.2, 4.8, 7.2)));
      p.look(10 * up + l * 0.3);
      p.ears({.back = 8 - 22 * up});
      p.jaw(7 * hold(t, 3.8, 4.1, 5, 5.4));
    })},
  };
}
OwnClips clips() {
  Clips base = HUNTING();
  base.take(WINGED()).take(FLIGHT()).take(SHOWS());
  OwnClips all;
  for (const auto& [n, c] : base) all[n] = c;
  all.take(fights({"Bite", "Lunge", "Leap", "Spit"})).take(own());
  return all;
}
/** What the long one does: it has no wings to show, and a body to show instead. */
OwnClips easternClips() {
  return {
    {"SpreadWings", std::nullopt}, {"Rear", std::nullopt},
    {"Jump", clip("Leap", "move", 1.3, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double c = hold(t, 0, 0.26, 0.3, 0.4), k = hold(t, 0.39, 0.47, 0.95, 1.03), x = clamp((t - 0.41) / 0.58, 0, 1), h = hold(t, 1, 1.1, 1.14, 1.3);
      aloft(p, k, {.up = 9 * cos(PI * x), .high = 0});
      p.y += -0.22 * c + 3.4 * x * (1 - x) - 0.12 * h;
      p.spine({.arch = 12 * c - 8 * k + 9 * h});
      swims(p, x * 0.9, 13 * k * k, 0);
      p.ears({.back = 24 * k});
    }, {.marks = {{"leave", 0.42}, {"land", 1}}})},
    {"Stretch", clip("Stretch", "feel", 3.2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // the back let down, then a wave of it that runs out into the tail
      const double f = hold(t, 0.1, 0.8, 1.3, 1.9), g = hold(t, 1.2, 1.7, 2.3, 3);
      p.up -= 4 * f;
      p.y -= 0.16 * f;
      p.shift("F", {.ahead = 0.12 * f});
      p.spine({.arch = -20 * f + 16 * g});
      neckWay(p, max(f, g), 30, 34, {.look = 8 * f});
      p.tail({.up = 16 * f, .at = t * 0.8, .turns = 0.9, .dip = 7 * g});
      p.jaw(18 * hold(t, 0.6, 0.9, 1.3, 1.7));
      p.blink(hold(t, 0.5, 0.9, 1.3, 1.7));
      p.ears({.back = 14 * f});
    })},
    {"CoilUp", clip("Coil itself up", "tricks", 6, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      lie(p, 1);
      folded(p);
      p.sink -= 0.035;
      p.spine({.left = 118 + 4 * wave(u)});
      p.tail({.sweep = 150, .wave = 5, .at = u});
      neckWay(p, 1, 78 + 2 * wave(u), 26 + 3 * wave(u + 0.2), {.left = 46 + 10 * wave(u), .look = -8, .turn = 14 * wave(u + 0.1)});
      p.breathe(u * 2, 1.4);
      p.ears({.back = 6 * wave(u * 2)});
      p.blink(blinks(u * 6, 1.4, 4.1));
    })},
    {"Dance", clip("Dance in the air", "air", 4.8, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      // a figure of eight, the head always ahead of the rest
      aloft(p, 1, {.up = 12 * wave(u * 2), .bank = 26 * wave(u), .hang = 0.4, .swing = 10 * wave(u * 2), .high = HIGH + 0.35});
      p.left += 32 * wave(u);
      p.x += 0.5 * wave(u + 0.25);
      p.y += 0.24 * wave(u * 2 + 0.1);
      swims(p, u * 2, 14, 16);
      p.jaw(8 + 8 * wave(u * 2));
      p.ears({.back = 12});
    })},
  };
}

// ---- what it wears -----------------------------------------------------------------------------------------------------------------------------
const ChannelLook GOLD{.kind = "metal", .color = "#e0ac3a"}, STEEL{.kind = "metal", .color = "#b9c0c6"}, HIDE{.kind = "leather", .color = "#6d3f22"};
/** What a thing on the head is measured by. */
struct Head {
  double hs;
  Kit::Local h;
  Skin H;
  const Skull& K;
  double L;
  explicit Head(Kit& k) : hs(shapeOf(k.traits).hs), h(k.local("Head", hs)), H(k.on("Head")), K(skullOf(k.traits)), L(snout(k.traits)) {}
};
/** A direction `a` degrees round from the top, in the plane across `ax`. */
Vec3 spoke(const Vec3& ax, const Vec3& up, double a) {
  const Vec3 x = Vec3().crossVectors(up, ax).normalize();
  return up.clone().multiplyScalar(cos(a * DEG)).addScaledVector(x, sin(a * DEG));
}
/** The way a strap goes that lies before the shoulders and not over them. */
Vec3 before(const Vec3& ax) { return ax.clone().add({0, 0.55, 0}).normalize(); }
/** How what lies over the shoulders moves: with the chest, and `t` of it with the skin it is on. */
Fn<Skin(const Vec3& p)> chestAnd(const Kit& k, double t) {
  return [&k, t, chest = k.on("Chest")](const Vec3& p) {
    const Skin b = k.trunkAt(p);
    Skin a = chest;
    for (size_t i = 0; i < a.size(); i++) a[i] = static_cast<float>(lerp(a[i], b[i], t));
    return a;
  };
}
void lathed(Kit& k, std::string_view channel, const List<V2>& prof, const Mat4& m, const Skin& skin, int cols = 18) { lathe(k.sink(channel), prof, m, skin, {.cols = k.n(cols)}); }
/** The same about the way a place faces, not about its up. */
Mat4 onEnd(const Mat4& m) { return m.clone().multiply(Mat4().makeRotationX(PI / 2)); }
const RingPoint& atShare(const List<RingPoint>& ring, double f) { return ring[static_cast<size_t>(fx::round(ring.size() * f))]; }

void saddle(Kit& k) {
  const auto [c, ax, up, r, top] = seat(k);
  const double W = r / 0.115;
  const auto at = [&, c = c, ax = ax, up = up](double u, double a) { return Sight{c.clone().addScaledVector(ax, u * W), spoke(ax, up, a)}; };
  const auto sk = chestAnd(k, 0.55);
  const Skin C = k.on("Chest");
  // pad, quilted across; flaps; the seat between a grip and a back as high as a chair's
  laid(k, "pad", 12, 24, [&](double a, double b) { return at(lerp(-0.105, 0.1, a) - 0.02 * abs(2 * b - 1), lerp(-94, 94, b)); }, [](double a, double b) { return 0.0095 + 0.0028 * abs(sin(a * 6 * PI) * sin(b * 12 * PI)); }, 0.008, {.skin = sk, .hem = "hem", .hemWide = 0.0052, .trunk = true});
  for (const int s : {1, -1}) laid(k, "leather", 7, 9, [&](double a, double b) { return at(lerp(-0.052, 0.05, a) * (b > 0.8 ? sqrt(max(0.1, 1 - pow((b - 0.8) / 0.24, 2))) : 0.86 + 0.18 * b) + 0.012 * b, s * lerp(24, 86, b)); }, [](double, double) { return 0.0185; }, 0.0062, {.skin = sk, .trunk = true});
  const auto back = [](double a) { return keys(a, {{0, 0.105}, {0.1, 0.098}, {0.3, 0.04}, {0.55, 0.0235}, {0.8, 0.036}, {0.93, 0.056}, {1, 0.054}}); };
  const List<List<RingPoint>> sat = laid(k, "seat", 16, 12,
    [&](double a, double b) { return at(lerp(-0.083, 0.074, a) - (a < 0.2 ? 0.022 * (1 - a / 0.2) : 0), lerp(-1, 1, b) * keys(a, {{0, 27}, {0.25, 34}, {0.6, 33}, {1, 20}})); },
    [&](double a, double b) { return 0.019 + back(a) * min(1.05, W) * pow(1 - 0.8 * pow(2 * b - 1, 2), 0.55) * (a < 0.25 ? 1 : 0.9); },
    0.011, {.skin = sk, .hem = "leather", .hemWide = 0.0062, .trunk = true, .floor = 0.012});
  // the grip stands on the pommel, both its feet in the leather
  const RingPoint pom = sat[15][6];
  const Vec3 rise = pom.n.clone().lerp(up, 0.5).normalize();
  sweep(k.sink("metal"), mapped(List<V2>{{-0.03, -0.02}, {-0.031, 0.006}, {-0.025, 0.028}, {-0.012, 0.0385}, {0, 0.041}, {0.012, 0.0385}, {0.025, 0.028}, {0.031, 0.006}, {0.03, -0.02}}, [&](const V2& q) { return pom.p.clone().addScaledVector({1, 0, 0}, q[0] * W * 0.72).addScaledVector(rise, q[1] * W).clone(); }), Girth(0.0052 * W), C, {.cols = 8, .caps = true});
  // the girths: one round the root of the neck, one behind the forelegs
  const List<RingPoint> g1 = k.strap("leather", at(0.02, 0).from, before(ax), {.wide = 0.03 * W, .thick = 0.006, .off = 0.002, .limbs = true, .arc = V2{82, 278}, .skin = sk});
  for (const double i : {0.07, 0.93}) buckle(k, "metal", atShare(g1, i), 0.026 * W, spoke(ax, up, 180), sk(atShare(g1, i).p));
  if (k.anchors.find("girth")) {
    const List<RingPoint> q = k.strap("leather", k.need("girth").at, {0, 0, 1}, {.wide = 0.024 * W, .thick = 0.0055, .off = 0.002});
    const RingPoint& b = atShare(q, 0.36);
    buckle(k, "metal", b, 0.022 * W, {0, 1, 0}, k.trunkAt(b.p));
    for (const int s : {1, -1}) {
      const Sight from = at(-0.085, s * 60);
      const Vec3 p0 = *k.flesh.hit(from.from, from.dir, 0.5, true), f = atShare(q, s > 0 ? 0.24 : 0.76).p;
      k.cord("leather", mapped(Doubles{0, 0.25, 0.5, 0.75, 1}, [&](double t) {
        const Onto n = k.flesh.onto(p0.clone().lerp(f, t), true);
        return n.p.clone().addScaledVector(n.n, 0.006).clone();
      }), Girth(0.003, 0.0085 * W), sk, {.up = {double(s), 0.3, 0}});
    }
  }
  k.sides([&](int s, const Str& side) {
    const Sight e = at(0.018, s * 78);
    const Vec3 p = k.flesh.hit(e.from, e.dir, 0.5, true)->addScaledVector(e.dir, 0.021);
    /** How far out it has to hang there to be clear of the body. */
    const auto out = [&](double y) {
      const Opt<Vec3> f = k.flesh.hit(Vec3(p.x * 0.55, p.y + y * W, p.z), {double(s), 0, 0}, 0.5);
      return f && abs(f->x) > abs(p.x) ? f->x : p.x;
    };
    const Vec3 foot(out(-0.115) + 0.024 * s, p.y - 0.12 * W, p.z);
    const Skin skin = sk(p);
    const auto m = [&](double y, double z) { return Vec3(foot.clone().add({0, y * W, z * W})); };
    k.cord("leather", {p, Vec3(out(-0.035) + 0.012 * s, p.y - 0.035 * W, p.z), m(0.05, 0)}, Girth(0.0028, 0.0085 * W), skin, {.up = {double(s), 0, 0}});
    sweep(k.sink("metal"), {m(0, -0.026), m(0.024, -0.026), m(0.046, -0.015), m(0.054, 0), m(0.046, 0.015), m(0.024, 0.026), m(0, 0.026)}, Girth(0.0036 * W), skin, {.cols = 6, .caps = true, .up = {1, 0, 0}});
    box(k.sink("metal"), Mat4().setPosition(foot), {0.026 * W, 0.006, 0.056 * W}, skin);
    k.anchor("stirrup" + side, {.bone = "Chest", .at = foot, .r = 0.03});
  });
  k.anchor("rider", {.bone = "Chest", .at = top.clone().addScaledVector(up, 0.045 * W), .up = {0, 1, 0}, .ahead = {0, 0, 1}, .r = 0.1});
}
void chamfron(Kit& k) {
  const Head o(k);
  const double hs = o.hs, z1 = o.L - 0.075;
  const auto skin = [&](const Vec3&) { return o.H; };
  const auto half = [](double a) { return keys(a, {{0, 26}, {0.15, 44}, {0.4, 40}, {0.6, 60}, {0.85, 62}, {1, 30}}); };
  const List<List<RingPoint>> top = laid(k, "steel", 14, 12, [&](double a, double b) {
    // rays down on the skull from inside it: so many degrees from straight up
    const double side = lerp(-1, 1, b) * half(a);
    return Sight{v3(o.h(0, 0.028, lerp(0.036, z1, a))), {sin(side * DEG), cos(side * DEG), 0}};
  }, [&](double a, double b) { return (0.0085 + 0.011 * exp(-pow((b - 0.5) / 0.07, 2)) * (0.4 + 0.6 * sin(PI * a))) * hs; }, 0.005 * hs, {.skin = skin, .hem = "gold", .hemWide = 0.0034 * hs});
  for (const int b : {1, 11}) for (const int a : {2, 7, 12}) stud(k, "gold", top[a][b], 0.0042 * hs, o.H);
  gem(k, top[5][6], 0.0105 * hs, o.H, {.tall = 1.5});
  // two small wings of steel sweep back over the brows
  k.sides([&](int s) { blade(k.sink("steel"), top[2][s > 0 ? 11 : 1].p, Vec3(0.03 * s, 0.026, -0.055).multiplyScalar(hs), {0, 0.6, 1}, {.wide = 0.012 * hs, .thick = 0.0028 * hs, .shape = [](double f) { return Two(pow(1 - f, 0.7)); }, .bend = {0, 0.012 * hs, 0}, .n = 6, .skin = o.H}); });
  const List<RingPoint> q = k.strap("leather", o.h(0, 0.012, -0.012), {0, 0.45, 1}, {.wide = 0.0125 * hs, .thick = 0.0045 * hs, .off = 0.002, .arc = V2{40, 320}, .skin = skin});
  buckle(k, "gold", atShare(q, 0.14), 0.013 * hs, {0, 1, 0}, o.H);
  k.sides([&](int s) {
    const Vec3 a = top[1][s > 0 ? 11 : 1].p, b = q[s > 0 ? 0 : q.size() - 1].p;
    k.cord("leather", {a, a.clone().lerp(b, 0.5).add(Vec3(0.006 * s, 0.004, 0).multiplyScalar(hs)), b}, Girth(0.0025 * hs, 0.006 * hs), o.H, {.up = {double(s), 0.5, 0}});
  });
}
void peytral(Kit& k) {
  const Vec3 c0 = v3(k.j("Chest")), n0 = v3(k.j("Neck1")), c(0, lerp(c0.y, n0.y, 0.1) - k.need("girth").r * 0.5, c0.z - 0.01);
  const auto sk = chestAnd(k, 0.6);
  const auto dir = [](double az, double el) { return Vec3(sin(az * DEG) * cos(el * DEG), sin(el * DEG), cos(az * DEG) * cos(el * DEG)); };
  static constexpr double wide[] = {30, 38, 44, 46};
  List<RingPoint> last;
  // (from the lowest up, so that each covers the head of the one under it)
  for (int i = 0; i < 4; i++) {
    const double e0 = -48 + i * 15.5;
    const List<List<RingPoint>> rows = laid(k, "steel", 4, 14, [&](double a, double b) {
      const double u = 2 * b - 1;
      return Sight{c, dir(u * wide[i], e0 + a * 19 + 7 * u * u - 4 * (1 - u * u) * (1 - a))};
    }, [](double a, double b) { return 0.0075 + 0.0105 * (1 - a) + 0.007 * exp(-pow((b - 0.5) / 0.05, 2)); }, 0.0055, {.skin = sk, .trunk = true});
    const List<RingPoint>& low = rows[0];
    List<Vec3> rim = mapped(low, [](const RingPoint& q) { return q.p.clone().addScaledVector(q.n, -0.001).clone(); });
    for (auto q = low.rbegin(); q != low.rend(); ++q) rim.push_back(q->p.clone().addScaledVector(q->n, -0.004).add({0, 0.002, 0}));
    hoop(k, "gold", rim, 0.0028, sk);
    for (const int b : {1, 13}) stud(k, "gold", rows[1][b], 0.0055, sk(rows[1][b].p));
    if (i == 2) gem(k, rows[2][7], 0.0165, sk(rows[2][7].p), {.tall = 1.3});
    last = rows[4];
  }
  slung(k, "leather", "gold", c, {last[13], last[1]}, sk);
}
void hoardChain(Kit& k) {
  const Vec3 n0 = v3(k.j("Neck1")), n1 = v3(k.j("Neck2")), c = n0.clone().lerp(n1, 0.3), d = n1.clone().sub(n0).normalize().add({0, 0.55, 0.0}).normalize();
  const List<RingPoint> ring = k.ring(c, d, 48, 0, false);
  Doubles len{0};
  for (int i = 1; i <= 48; i++) len.push_back(len[i - 1] + ring[i % 48].p.distanceTo(ring[i - 1].p));
  const double all = len[48];
  const int count = 2 * static_cast<int>(fx::round(all / 0.052));
  const auto at = [&](double f) {
    const double s = mod(mod(f, 1) + 1, 1) * all;
    int i = 0;
    while (i < 47 && len[i + 1] < s) i++;
    const double t = (s - len[i]) / either(len[i + 1] - len[i], 1);
    const RingPoint &a = ring[i], &b = ring[(i + 1) % 48];
    return RingPoint{a.p.clone().lerp(b.p, t), a.n.clone().lerp(b.n, t).normalize()};
  };
  k.press(mapped(ring, [](const RingPoint& q) { return q.p; }), 0.026, {.band = true});
  for (int i = 0; i < count; i++) {
    const RingPoint q = at(double(i) / count);
    const Vec3 t = at((i + 0.5) / count).p.sub(at((i - 0.5) / count).p).normalize();
    const bool flat = i % 2 == 0;
    const Vec3 w = flat ? Vec3().crossVectors(t, q.n).normalize() : q.n, m = q.p.clone().addScaledVector(q.n, flat ? 0.0075 : 0.0125);
    const double l = (all / count) * 0.88;
    hoop(k, "gold", filled(12, [&](int j) { const double a = (double(j) / 12) * TAU; return m.clone().addScaledVector(t, cos(a) * l).addScaledVector(w, sin(a) * 0.0135).clone(); }), 0.0052, k.skinAt(q.p), 6, flat ? q.n : Vec3(0, 1, 0));
  }
  // coins on every fourth link of the breast, the stone in the middle
  for (const double f : {0.32, 0.39, 0.61, 0.68}) {
    const RingPoint q = at(f);
    const Skin s = k.skinAt(q.p);
    const Onto p = k.flesh.onto(q.p.clone().addScaledVector(d.clone().multiplyScalar(-1), 0.03), false);
    lathed(k, f < 0.36 || f > 0.64 ? "silver" : "gold", turned({{0, 0.003}, {0.013, 0.003}, {0.0165, 0.0045}, {0.0185, 0.0035}, {0.0185, -0.003}, {0, -0.003}}), onEnd(facing(p.p.clone().addScaledVector(p.n, 0.009), p.n)), s, 14);
  }
  const RingPoint q = at(0.5);
  const Onto p = k.flesh.onto(q.p.clone().addScaledVector(d, -0.044), false);
  const Skin s = k.skinAt(q.p);
  const Vec3 on = p.p.clone().addScaledVector(p.n, 0.01);
  gem(k, {on, p.n}, 0.0235, s, {.tall = 1.25});
  for (int i = 0; i < 8; i++) {
    const double a = (double(i) / 8) * TAU;
    k.bead("gold", Vec3(cos(a) * 0.031, sin(a) * 0.037, 0).applyMatrix4(facing(on, p.n)), 0.0056, s, {.rows = 5, .cols = 7});
  }
}
void key(Kit& k) {
  const Head o(k);
  const double u = o.hs, a = 0.075 * (0.5 + 0.5 * o.K.w);
  const Skin J = k.on("Jaw");
  const Vec3 mid = v3(o.h(0, -0.0165, o.L - 0.045));
  const auto p = [&](double x, double y, double dz = 0) { return Vec3(mid.clone().add(Vec3(x, y, dz).multiplyScalar(u))); };
  sweep(k.sink("iron"), {p(-a - 0.035, 0), p(-a, 0), p(0, 0), p(a, 0), p(a + 0.02, 0)}, [&](double f) { return Girth(0.0062 * u * (f < 0.06 ? 0.9 : 1)); }, J, {.cols = 9, .caps = true});
  for (const double x : {-a - 0.012, a - 0.004, a + 0.012}) hoop(k, "gold", filled(10, [&](int i) { return p(x, 0.0072 * cos((double(i) / 10) * TAU), 0.0072 * sin((double(i) / 10) * TAU)); }), 0.0026 * u, J);
  // the bow: three leaves of a clover; the bit: a comb of teeth
  for (const V2& at : {V2{0.046, 0}, V2{0.03, 0.02}, V2{0.03, -0.02}}) hoop(k, "iron", filled(14, [&](int i) { return p(a + at[0] + 0.0165 * cos((double(i) / 14) * TAU), at[1] + 0.0165 * sin((double(i) / 14) * TAU)); }), 0.0048 * u, J);
  for (const auto& [x, l] : {V2{-a - 0.029, 0.036}, V2{-a - 0.018, 0.026}, V2{-a - 0.007, 0.036}}) box(k.sink("iron"), Mat4().setPosition(p(x, -l / 2)), {0.0065 * u, l * u, 0.0055 * u}, J);
  k.cord("ribbon", {p(a + 0.032, -0.036), p(a + 0.036, -0.06, 0.004), p(a + 0.028, -0.085, -0.002), p(a + 0.038, -0.112, 0.003)}, Girth(0.0075 * u, 0.0015 * u), J, {.up = {1, 0, 0}});
}
void goblet(Kit& k) {
  const Head o(k);
  const double hs = o.hs, a = 0.036 * o.K.w + 0.008;
  const Skin J = k.on("Jaw");
  const Mat4 m = onEnd(facing(v3(o.h(0, -0.0165, o.L - 0.04)), {1, 0.1, 0}, hs));
  const List<V2> cup{{0.0001, a + 0.012}, {0.014, a + 0.013}, {0.03, a + 0.028}, {0.0355, a + 0.05}, {0.034, a + 0.07}, {0.0375, a + 0.082}};
  // (its stem along the mouth: the foot on one side, the cup on the other)
  lathed(k, "gold", {{0.0001, -a - 0.024}, {0.028, -a - 0.024}, {0.029, -a - 0.02}, {0.02, -a - 0.014}, {0.008, -a - 0.004}, {0.006, -0.012}, {0.0095, 0}, {0.006, 0.012}, {0.007, a + 0.002}, {0.012, a + 0.01}}, m, J, 18);
  lathed(k, "gold", cup, m, J, 20);
  lathed(k, "inside", turned(mapped(cup, [](const V2& q) { return V2{max(0.0001, q[0] - 0.003), q[1] + (q[0] < 0.01 ? 0.004 : 0.0005)}; })), m, J, 20);
  const auto at = [&](double r, double y, double i) { return Vec3(Vec3(r * cos(i), y, r * sin(i)).applyMatrix4(m)); };
  const Vec3 mid = at(0, a + 0.05, 0);
  hoop(k, "gold", filled(20, [&](int i) { return at(0.0365, a + 0.0825, (double(i) / 20) * TAU); }), 0.0026 * hs, J);
  for (int i = 0; i < 6; i++) {
    const Vec3 p = at(0.0352, a + 0.05, (double(i) / 6) * TAU);
    gem(k, {p, p.clone().sub(mid).normalize()}, 0.0068 * hs, J, {.tall = 1.3});
  }
}
void tailRings(Kit& k) {
  for (const double f : {0.5, 0.64, 0.77}) {
    const TailPlace q = tailAt(k, f, 20, 0.001);
    const double w = 0.03 * (1.35 - f);
    const Vec3 up(0, -q.d.z, q.d.y), x(1, 0, 0);
    const auto skin = [&](const Vec3&) { return q.skin; };
    k.strap("leather", q.p, q.d, {.wide = w * 1.5, .thick = 0.0045, .off = 0.001, .limbs = true, .skin = skin});
    k.strap("steel", q.p, q.d, {.wide = w, .thick = 0.0095, .off = 0.003, .limbs = true, .skin = skin});
    for (const double e : {-0.5, 0.5}) k.strap("gold", q.p.clone().addScaledVector(q.d, w * e), q.d, {.wide = 0.0055, .thick = 0.0125, .off = 0.003, .limbs = true, .round = true, .skin = skin});
    for (const int s : {1, -1}) {
      const Vec3 e = q.p.clone().addScaledVector(x, s * (q.r + 0.006));
      blade(k.sink("steel"), e, x.clone().multiplyScalar(s * 0.055 * (1.4 - f)).addScaledVector(q.d, 0.04 * (1.4 - f)), q.d, {.wide = 0.0165, .thick = 0.004, .shape = [](double t) { return Two(pow(1 - t, 0.6)); }, .bend = q.d.clone().multiplyScalar(0.016), .n = 7, .skin = q.skin});
      stud(k, "gold", {e.clone().addScaledVector(x, s * 0.004).addScaledVector(up, 0.003), Vec3(s, 0.3, 0)}, 0.006, q.skin);
    }
  }
}
void clawCaps(Kit& k) {
  const Toes& t = *k.kept.find<Toes>();
  const double big = k.b("claws"), l = 0.034 * big, r = 0.0112 * big;
  const auto capped = [&](const Str& bone, const List<V3>& at) {
    k.sides([&](int s, const Str& side) {
      const Skin skin = k.on(side + bone);
      for (const V3& p : at) {
        const Vec3 a(p[0] * s, p[1], p[2]);
        k.spike("gold", {a.clone().add({0, 0, 0.004}), a.clone().add({0, l * 0.13, l * 0.62}), a.clone().add({0, -l * 0.42, l * 1.1})}, r * 1.32, skin, {.tip = 0.3, .cols = 9, .steps = 5});
        hoop(k, "trim", filled(10, [&](int i) { return a.clone().add({cos((double(i) / 10) * TAU) * r * 1.34, sin((double(i) / 10) * TAU) * r * 1.34 + 0.0008, 0.0055}).clone(); }), 0.0026 * big, skin);
      }
    });
  };
  if (k.opt("form") == "wyvern") capped("WingHand", knuckles(k));
  else capped("Paw", t.fore);
  capped("Toe", t.hind);
}
void spectacles(Kit& k) {
  const Head o(k);
  const double hs = o.hs, z = lerp(0.105, o.L, 0.42), r = 0.0295 * hs, wide = 0.35 + 0.65 * o.K.w;
  const Vec3 top = *k.flesh.hit(o.h(0, 0.02, z), {0, 1, 0}, 0.3), beside = k.flesh.hit(o.h(0.03, 0.02, z), {0, 1, 0}, 0.3).value_or(top);
  const double y = max(top.y, beside.y) + r * 0.26;
  const auto ctr = [&](int s) { return Vec3(s * r * 1.13, y, top.z); };
  k.sides([&](int s) {
    const Mat4 m = facing(ctr(s), Vec3(0.16 * s, 0.14, 1).normalize());
    hoop(k, "rim", round(m, r, 1, 20), 0.0036 * hs, o.H, 7);
    lathed(k, "lens", turned({{0, 0.0014 * hs}, {r * 0.96, 0.0004 * hs}, {r * 0.96, -0.0006 * hs}, {0, -0.0012 * hs}}), onEnd(m), o.H, 18);
    // the arms go past the brow and hook behind the cheek
    const Vec3 a = ctr(s).add({s * r * 1.0, 0, 0}), e = v3(o.h(0.07 * wide * s, 0.066, 0.075)), f = v3(o.h(0.071 * wide * s, 0.052, 0.012)), g = v3(o.h(0.066 * wide * s, 0.022, -0.012));
    k.cord("rim", {a, a.clone().lerp(e, 0.55), e, f, g}, 0.0027 * hs, o.H, {.cols = 6});
    k.bead("metal", a, 0.0042 * hs, o.H, {.rows = 5, .cols = 7});
  });
  k.cord("metal", {ctr(1).add({-r * 0.93, r * 0.28, 0}), {0, y + r * 0.42, top.z + 0.002}, ctr(-1).add({r * 0.93, r * 0.28, 0})}, 0.003 * hs, o.H);
}
void knitCap(Kit& k) {
  const Head o(k);
  const double hs = o.hs, wide = o.K.w;
  const Skin& H = o.H;
  const Vec3 c = v3(o.h(0, 0.03, 0.036));
  const auto edgeAt = [](double az) { return (62 + 10 * cos(2 * az) + 12 * max(0, -cos(az))) * DEG; };
  constexpr int n = 26, m = 7;
  Sink& wool = k.sink("wool");
  Floats P((m + 1) * n * 3), out(P.size());
  List<Vec3> rim;
  for (int i = 0; i <= m; i++) for (int j = 0; j < n; j++) {
    const double az = (double(j) / n) * TAU, pol = edgeAt(az) * max(0.02, double(i) / m);
    const Vec3 d(sin(az) * sin(pol) * (0.9 + 0.1 * wide), cos(pol), cos(az) * sin(pol));
    const Vec3 q = k.flesh.hit(c, d, 0.4).value_or(c).addScaledVector(d, (0.0095 + 0.012 * (1 - double(i) / m) + 0.0011 * cos(j * PI)) * hs);
    q.toArray(P, (i * n + j) * 3);
    d.toArray(out, (i * n + j) * 3);
    if (i == m) rim.push_back(q);
  }
  addGrid(wool, m + 1, n, P, [&](int, int) -> const Skin& { return H; }, {.closed = true, .hint = &out});
  hoop(k, "rib", rim, {0.0075 * hs, 0.0105 * hs}, H, 8, {0, 1, 0});
  k.sides([&](int s) {
    const Vec3 a = rim[s > 0 ? 8 : n - 8];
    blade(k.sink("wool"), a.clone().add({0.004 * s * hs, 0, 0}), Vec3(0.014 * s, -0.062, -0.01).multiplyScalar(hs), {0, 0, 1}, {.wide = 0.021 * hs, .thick = 0.0055 * hs, .shape = [](double f) { return Two(sqrt(max(0, 1 - pow(f, 2.6)))); }, .n = 7, .skin = H});
    const Vec3 e = a.clone().add(Vec3(0.018 * s, -0.06, -0.01).multiplyScalar(hs));
    k.cord("rib", {e, e.clone().add(Vec3(0.003 * s, -0.024, 0.004).multiplyScalar(hs)), e.clone().add(Vec3(-0.002 * s, -0.05, 0).multiplyScalar(hs))}, 0.0034 * hs, H);
    k.bead("rib", e.clone().add(Vec3(-0.002 * s, -0.053, 0).multiplyScalar(hs)), 0.0075 * hs, H, {.rows = 5, .cols = 7});
  });
  // the edge of the hole round the root of each horn
  const double horned = k.b("horns");
  if (k.opt("horns") != "none" && horned > 0.05) k.sides([&](int s) { hoop(k, "rib", round(facing(v3(o.h(s * 0.044 * (0.6 + 0.4 * wide), 0.085, 0.004)), {0.25 * s, 0.62, -0.75}), 0.0235 * hs * pow(horned, 0.35), 1, 14), 0.0048 * hs, H); });
  k.bead("bobble", Vec3(P[0], P[1], P[2]).add({0, 0.012 * hs, 0}), 0.0195 * hs, H, {.rows = 7, .cols = 12, .warp = [](Vec3& p) { p.multiplyScalar(1 + 0.12 * sin(p.x * 11 + p.z * 7) * sin(p.y * 9)); }});
}
void topHat(Kit& k) {
  const Skin H = k.on(k.skel.roles.head);
  const double r = min(k.need("hat").r * 0.62, 0.052 * either(k.b("head"), 1));
  const Mat4 m = k.stand("hat", {.up = -r * 0.22, .tilt = -5, .scale = r});
  const auto dent = [](Vec3& p, double, int i) { if (i > 4) p.x += 0.1 * p.y * p.y * 0.28, p.z += 0.06 * sin(p.y * 2.6); };
  lathe(k.sink("silk"), {{0.0001, 0}, {0.9, 0.0}, {1.42, -0.02}, {1.62, 0.1}, {1.66, 0.16}, {1.6, 0.17}, {1.4, 0.08}, {1.0, 0.1}, {0.96, 0.3}, {0.93, 1.1}, {1.06, 1.95}, {1.1, 2.12}, {1.04, 2.2}, {0.0001, 2.16}}, m, H, {.cols = k.n(22), .warp = dent});
  lathe(k.sink("band"), {{0.97, 0.14}, {1.03, 0.16}, {1.02, 0.52}, {0.95, 0.54}}, m, H, {.cols = k.n(22), .warp = dent});
  const auto at = [&](double x, double y, double z) { return Vec3(Vec3(x, y, z).applyMatrix4(m)); };
  const Vec3 b0 = at(1.0, 0.05, 0.2), b1 = at(1.26, 1.7, 0.05);
  k.cord("wood", {b0, b0.clone().lerp(b1, 0.5), b1}, r * 0.06, H, {.cols = 6});
  for (int i = 0; i < 14; i++) {
    const double w = i * 2.4;
    const Vec3 d = at(1.26 + 0.42 * cos(w), 1.7 + 0.36 * sin(w) + 0.1, 0.05 + 0.42 * sin(w * 1.7));
    k.spike("bristle", {b1, b1.clone().lerp(d, 0.6), d}, r * 0.05, H, {.tip = 0.5, .cols = 5, .steps = 2});
  }
}
void eggshell(Kit& k) {
  const Head o(k);
  const double hs = o.hs, R = 0.086 * hs * (0.6 + 0.4 * o.K.w);
  const Mat4 m = Mat4().makeRotationFromEuler(Euler(-0.2, 0, 0.14)).setPosition(v3(o.h(0, 0.04, 0.03)));
  constexpr int n = 33, rows = 7;
  const auto jag = [](int j) { return 0.24 * (j % 3 == 0 ? 1 : j % 3 == 1 ? -0.15 : 0.35) * (0.6 + 0.7 * hash((j % n) * 7.7)); };
  const auto way = [](double q, double a) { return Vec3(sin(q) * cos(a), cos(q) * 1.12, sin(q) * sin(a)); };
  struct Face { const char* channel; double off; int g; };
  for (const Face& s : {Face{"shell", 0, 1}, Face{"inside", -0.045, -1}}) {
    Floats P((rows + 1) * n * 3), out(P.size());
    for (int i = 0; i <= rows; i++) for (int j = 0; j < n; j++) {
      Vec3 d = way((double(i) / rows) * (1.42 + jag(j)), (double(j) / n) * TAU);
      d.clone().multiplyScalar(R * (1 + s.off)).applyMatrix4(m).toArray(P, (i * n + j) * 3);
      d.transformDirection(m).multiplyScalar(s.g).toArray(out, (i * n + j) * 3);
    }
    addGrid(k.sink(s.channel), rows + 1, n, P, [&](int, int) -> const Skin& { return o.H; }, {.closed = true, .hint = &out});
  }
  for (int i = 0; i < 12; i++) {
    Vec3 d = way(0.25 + 0.95 * ((i + 0.5) / 12), i * 2.4);
    const Vec3 p = d.clone().multiplyScalar(R).applyMatrix4(m);
    d.transformDirection(m);
    ball(k.sink("spot"), facing(p, d, {0.0085 * hs * (0.6 + 0.8 * hash(i)), 0.007 * hs, 0.0016 * hs}), o.H, {.rows = 4, .cols = 8});
  }
  // (the horns have already come through it)
}
void hoardCrown(Kit& k) {
  const Skin H = k.on(k.skel.roles.head);
  const double r = min(k.need("hat").r * 0.66, 0.05 * either(k.b("head"), 1));
  const Mat4 m = k.stand("hat", {.up = -r * 0.2, .left = r * 0.12, .tilt = -4, .scale = r}).multiply(Mat4().makeRotationZ(-0.12));
  const auto at = [&](double x, double y, double z) { return Vec3(Vec3(x, y, z).applyMatrix4(m)); };
  const Vec3 c = at(0, 0.4, 0);
  constexpr int n = 40;
  static constexpr double wide[] = {0.94, 1.02, 1.12, 1.06, 0.94};
  Floats P(5 * n * 3), out(P.size());
  for (int i = 0; i < 5; i++) for (int j = 0; j < n; j++) {
    // (eight points, up on the outside and down on the inside)
    const double w = (double(j) / n) * TAU, f = mod((double(j) / n) * 8, 1), y = i == 2 || i == 3 ? 0.55 + 0.62 * pow(1 - abs(2 * f - 1), 1.3) : 0, far = i > 2 || i == 0 ? -2 : 2;
    at(cos(w) * wide[i], y, sin(w) * wide[i]).toArray(P, (i * n + j) * 3);
    at(cos(w) * far, 0.4, sin(w) * far).sub(c).toArray(out, (i * n + j) * 3);
  }
  addGrid(k.sink("gold"), 5, n, P, [&](int, int) -> const Skin& { return H; }, {.closed = true, .hint = &out});
  hoop(k, "gold", filled(24, [&](int i) { return at(cos((double(i) / 24) * TAU) * 1.04, 0.06, sin((double(i) / 24) * TAU) * 1.04); }), r * 0.085, H);
  ball(k.sink("velvet"), m.clone().multiply(Mat4().makeTranslation(0, 0.4, 0)).multiply(Mat4().makeScale(0.95, 0.46, 0.95)), H, {.rows = 7, .cols = k.n(14)});
  for (int i = 0; i < 8; i++) {
    const double w = ((i + 0.5) / 8) * TAU;
    const Vec3 q = at(cos(w) * 1.06, 0.36, sin(w) * 1.06);
    k.bead("gold", at(cos(w) * 1.13, 1.18, sin(w) * 1.13), r * 0.1, H, {.rows = 5, .cols = 7});
    if (i % 2) gem(k, {q, q.clone().sub(c).setY(0).normalize()}, r * 0.14, H, {.tall = 1.2});
  }
}
void bell(Kit& k) {
  const Anchor a = k.need("neck");
  const double w = a.r, R = w * 0.24;
  const List<RingPoint> out = k.strap("ribbon", a.at, a.ahead, {.wide = w * 0.36, .thick = w * 0.06, .skin = k.skinAt, .lie = true});
  const RingPoint q = atShare(out, 0.5);
  const Skin s = k.skinAt(q.p);
  const Vec3 dn = a.ahead.clone().multiplyScalar(-1), c = q.p.clone().addScaledVector(dn, w * 0.3).addScaledVector(q.n, R * 0.8);
  const Mat4 m = facing(c, q.n);
  k.bead("bell", c, R, s, {.rows = 9, .cols = 14});
  hoop(k, "bell", round(facing(c, dn.clone().addScaledVector(q.n, 0.1)), R * 1.03, 1, 18), R * 0.09, s);
  box(k.sink("slit"), m.clone().multiply(Mat4().makeTranslation(0, -R * 0.42, R * 0.82)), {R * 0.95, R * 0.13, R * 0.24}, s);
  for (const int x : {-1, 1}) k.bead("slit", Vec3(x * R * 0.48, -R * 0.42, R * 0.86).applyMatrix4(m), R * 0.14, s, {.rows = 5, .cols = 7});
  // the bow above it, two loops and two ends
  const Vec3 o = q.p.clone().addScaledVector(q.n, w * 0.1);
  for (const int x : {-1, 1}) {
    const Vec3 X = Vec3().crossVectors(a.ahead, q.n).normalize().multiplyScalar(x);
    blade(k.sink("ribbon"), o, X.clone().multiplyScalar(w * 0.62).addScaledVector(a.ahead, w * 0.1), a.ahead, {.wide = w * 0.24, .thick = w * 0.075, .shape = [](double f) { return Two(0.3 + 0.7 * sin(PI * min(1, 0.12 + 0.75 * f))); }, .bend = q.n.clone().multiplyScalar(-w * 0.12), .n = 8, .skin = s});
    blade(k.sink("ribbon"), o, X.clone().multiplyScalar(w * 0.36).addScaledVector(dn, w * 0.62), X, {.wide = w * 0.13, .thick = w * 0.02, .shape = [](double f) { return Two(0.65 + 0.5 * f); }, .bend = q.n.clone().multiplyScalar(-w * 0.1), .n = 6, .skin = s});
  }
  k.bead("ribbon", q.p.clone().addScaledVector(q.n, w * 0.11), {w * 0.13, w * 0.13, w * 0.1}, s);
}
void scarf(Kit& k) {
  const Curve c = curve(mapped(listOf<Str>(k.skel.roles.neck, "Head"), [&](const Str& b) { return v3(k.j(b)); }));
  const double low = min(0.42, 0.3 + 0.1 * (1.4 - k.b("neck")));
  const auto way = [&](double f) { return Vec3(c(f + 0.06).sub(c(f - 0.06)).normalize()); };
  const List<RingPoint> about = k.ring(c(low), way(low), 16);
  double r0 = 0;
  for (const RingPoint& q : about) r0 += q.p.distanceTo(c(low)) / about.size();
  for (const auto& [f, t, w] : {V3{low - 0.07, 0.5, 0.66}, V3{low + 0.075, -0.45, 0.58}}) k.strap("wool", c(f), way(f).add({0.16 * t, 0.2 * t, 0}).normalize(), {.wide = r0 * w * 1.4, .thick = r0 * 0.27, .round = true, .skin = k.skinAt, .lie = true});
  // the end down its left breast
  const Vec3 q = c(low - 0.06);
  List<Vec3> P, nn;
  for (int i = 0; i <= 8; i++) {
    const Onto e = k.flesh.onto(q.clone().add({r0 * (0.75 + 0.04 * i), -r0 * 0.32 * i, r0 * (0.9 - 0.02 * i)}), true);
    if (i > 3 && e.p.clone().addScaledVector(e.n, r0 * 0.14).sub(P[i - 1]).normalize().dot(P[i - 1].clone().sub(P[i - 2]).normalize()) < 0.75) break;
    P.push_back(e.p.clone().addScaledVector(e.n, r0 * (i < 2 ? 0.26 : 0.14)));
    nn.push_back(e.n);
  }
  const Curve L = curve(P);
  const double wide = r0 * 0.36;
  const Vec3 up = nn.at(4);
  sweep(k.sink("wool"), filled(15, [&](int i) { return L(double(i) / 14); }), Girth(wide, r0 * 0.075), k.trunkAt, {.cols = 10, .caps = true, .up = Vec3().crossVectors(up, L(0.6).sub(L(0.4))).normalize()});
  const Vec3 e = L(1), d = L(1).sub(L(0.94)).normalize(), x = Vec3().crossVectors(up, d).normalize();
  const Skin s = k.trunkAt(e);
  for (int i = 0; i < 7; i++) {
    const Vec3 a = e.clone().addScaledVector(x, wide * (double(i) / 3 - 1) * 0.88).addScaledVector(d, -r0 * 0.03);
    k.cord("end", {a, a.clone().addScaledVector(d, r0 * 0.16), a.clone().addScaledVector(d, r0 * 0.34).addScaledVector(x, r0 * 0.03 * sin(i * 2))}, r0 * 0.05, s, {.cols = 6});
  }
}
void banner(Kit& k) {
  const Seat on = seat(k);
  const Vec3 &ax = on.ax, &up = on.up;
  const double W = on.r / 0.115, S0 = sqrt(W);
  const Skin C = k.on("Chest");
  const auto sk = chestAnd(k, 0.55);
  const Vec3 d = Vec3(0, 1, -0.3).normalize(), foot = on.top.clone().addScaledVector(ax, -0.02);
  const auto at = [&](double f) { return Vec3(foot.clone().addScaledVector(d, 0.72 * f * sqrt(W))); };
  const List<RingPoint> g = k.strap("leather", on.c.clone().addScaledVector(ax, 0.01), before(ax), {.wide = 0.03 * W, .thick = 0.006, .off = 0.002, .limbs = true, .skin = sk});
  buckle(k, "metal", atShare(g, 0.3), 0.026 * W, {0, 1, 0}, sk(atShare(g, 0.3).p));
  laid(k, "leather", 6, 8, [&](double a, double b) { return Sight{on.c.clone().addScaledVector(ax, lerp(-0.07, 0.03, a) * W), spoke(ax, up, lerp(-34, 34, b))}; }, [](double, double) { return 0.012; }, 0.007, {.skin = sk, .trunk = true});
  lathed(k, "leather", {{0.024 * S0, 0}, {0.021 * S0, 0.02}, {0.0175 * S0, 0.08}, {0.02 * S0, 0.086}, {0.016 * S0, 0.09}, {0.0001, 0.09}}, Mat4().makeRotationX(-0.29).setPosition(foot), C, 12);
  sweep(k.sink("wood"), filled(9, [&](int i) { return at(double(i) / 8); }), Girth(0.0085 * S0), C, {.cols = 8, .caps = true});
  k.spike("metal", {at(1), at(1.05), at(1.1)}, 0.0145 * S0, C, {.cols = 6, .steps = 4});
  k.bead("metal", at(1), 0.0135 * S0, C, {.rows = 6, .cols = 9});
  // the cloth streams back from the pole in two waves
  constexpr int nu = 16, nv = 7;
  const double L = 0.46 * S0, T = 0.24 * S0;
  const auto pt = [&](double u, double v) {
    const double e = L * u * (1 - 0.3 * (1 - abs(2 * v - 1)) * (u > 0.0 ? u : 0));
    return Vec3(at(0.97).addScaledVector(d, -T * v).add({0.024 * S0 * sin(u * 7.5 - 0.4) * sqrt(u), -0.06 * S0 * u * u + 0.012 * sin(u * 6 + v), -e}));
  };
  for (const int s : {1, -1}) {
    Floats P((nu + 1) * (nv + 1) * 3), out(P.size());
    for (int i = 0; i <= nu; i++) for (int j = 0; j <= nv; j++) {
      const int o = (i * (nv + 1) + j) * 3;
      pt(double(i) / nu, double(j) / nv).add({s * 0.0016, 0, 0}).toArray(P, o);
      Vec3(s, 0, 0).toArray(out, o);
    }
    addGrid(k.sink("cloth"), nu + 1, nv + 1, P, [&](int, int) -> const Skin& { return C; }, {.hint = &out});
  }
  hoop(k, "sign", listOf<Vec3>(filled(nu + 1, [&](int i) { return pt(double(i) / nu, 0); }), filled(nv, [&](int j) { return pt(1, double(j + 1) / nv); }), filled(nu, [&](int i) { return pt(1 - double(i + 1) / nu, 1); })), 0.0042 * S0, C, 6);
  // the sun: eight rays and its face, on both sides
  const Vec3 o = pt(0.36, 0.5);
  const double rr = 0.026 * S0;
  for (const int s : {1, -1}) {
    for (int i = 0; i < 8; i++) {
      const double w = (double(i) / 8) * TAU;
      const Vec3 b = o.clone().addScaledVector({0, sin(w), cos(w)}, rr * 1.3).add({s * 0.0035, 0, 0}), e = pt(0.36 - (cos(w) * rr * 2.3) / L, 0.5 - (sin(w) * rr * 2.3) / T);
      blade(k.sink("sign"), b, e.clone().sub(b).add({s * 0.0045, 0, 0}), {0, cos(w), -sin(w)}, {.wide = rr * 0.42, .thick = 0.0012, .shape = [](double f) { return Two(1 - f); }, .n = 3, .skin = C});
    }
    ball(k.sink("sign"), facing(o.clone().add({s * 0.002, 0, 0}), Vec3(s, 0, 0), {rr, rr, 0.004}), C, {.rows = 4, .cols = 14});
  }
}
void satchel(Kit& k) {
  const Seat on = seat(k);
  const Vec3 &ax = on.ax, &up = on.up, mid = on.c.clone().addScaledVector(ax, 0.02);
  const double W = on.r / 0.115;
  const auto sk = chestAnd(k, 0.5);
  const List<RingPoint> g = k.strap("dark", mid, before(ax), {.wide = 0.026 * W, .thick = 0.006, .off = 0.002, .limbs = true, .skin = sk});
  const Vec3 p = *k.flesh.hit(mid, spoke(ax, up, 112), 0.6, true), n = Vec3(1, 0.02, 0.38).normalize();
  const Mat4 m = facing(p.clone().addScaledVector(n, 0.03 * W), n, W);
  const Skin skin = sk(p);
  const auto at = [&](double x, double y, double z) { return Vec3(Vec3(x, y, z).applyMatrix4(m)); };
  // the bag: a ball drawn out to a box with round corners
  ball(k.sink("leather"), m, skin, {.rows = 9, .cols = 20, .warp = [](Vec3& q) {
    const auto s = [](double v) { return sign(v) * pow(abs(v), 0.42); };
    q.set(s(q.x) * 0.058, lerp(-0.078, 0.012, (s(q.y) + 1) / 2), lerp(-0.024, 0.02, (s(q.z) + 1) / 2));
  }});
  // the flap over its front, a rim, a strap and a buckle on it
  constexpr int nu = 10, nv = 8;
  const auto F = [&](double x, double v) { return at(x * 0.061 * (1 - 0.12 * v * v), 0.0165 - 0.066 * max(0, v - 0.12) * (1 - 0.18 * pow(abs(x), 3)), v < 0.12 ? lerp(-0.024, 0.0235, v / 0.12) : 0.0245 + 0.002 * sin(v * 3)); };
  Floats P((nu + 1) * (nv + 1) * 3), out(P.size());
  for (int i = 0; i <= nu; i++) for (int j = 0; j <= nv; j++) {
    const int o = (i * (nv + 1) + j) * 3;
    F((double(i) / nu) * 2 - 1, double(j) / nv).toArray(P, o);
    (j < 2 ? up : n).toArray(out, o);
  }
  addGrid(k.sink("leather"), nu + 1, nv + 1, P, [&](int, int) -> const Skin& { return skin; }, {.hint = &out});
  sweep(k.sink("dark"), listOf<Vec3>(filled(nv, [&](int j) { return F(-1, double(j) / nv); }), filled(nu + 1, [&](int i) { return F((double(i) / nu) * 2 - 1, 1); }), filled(nv, [&](int j) { return F(1, 1 - double(j + 1) / nv); })), Girth(0.0028 * W), skin, {.cols = 6, .caps = true});
  k.cord("dark", {at(0, -0.01, 0.027), at(0, -0.035, 0.0285), at(0, -0.062, 0.026)}, Girth(0.0075 * W, 0.0022 * W), skin, {.up = {1, 0, 0}});
  buckle(k, "metal", {at(0, -0.043, 0.0305), n}, 0.018 * W, {0, 1, 0}, skin);
  for (const double x : {-0.05, 0.05}) {
    k.bead("metal", at(x, 0.008, 0.006), 0.0055 * W, skin, {.rows = 5, .cols = 7});
    const Vec3 over = at(x, 0.03, -0.01);
    const RingPoint& e = *std::min_element(g.begin(), g.end(), [&](const RingPoint& a, const RingPoint& b) { return a.p.distanceTo(over) < b.p.distanceTo(over); });
    k.cord("dark", {at(x, 0.008, 0.0), at(x, 0.03, -0.006).lerp(e.p, 0.4), e.p}, Girth(0.0024 * W, 0.0075 * W), skin, {.up = n});
  }
  const List<Vec3> roll{at(-0.034, -0.01, -0.006), at(-0.036, 0.03, -0.004), at(-0.042, 0.058, -0.002)};
  k.cord("paper", roll, 0.0105 * W, skin, {.cols = 10});
  hoop(k, "seal", round(facing(roll[1].clone().lerp(roll[2], 0.3), roll[2].clone().sub(roll[1])), 0.011 * W, 1, 12), 0.0022 * W, skin);
  box(k.sink("paper"), m.clone().multiply(Mat4().makeRotationZ(-0.16)).multiply(Mat4().makeTranslation(0.018, 0.016, -0.004)), {0.044, 0.042, 0.003}, skin);
}
List<WearDef> gear() {
  const auto cloth = [](const char* color) { return ChannelLook{.kind = "cloth", .color = color}; };
  const auto leather = [](const char* color) { return ChannelLook{.kind = "leather", .color = color}; };
  const auto plastic = [](const char* color) { return ChannelLook{.kind = "plastic", .color = color}; };
  const auto metal = [](const char* color) { return ChannelLook{.kind = "metal", .color = color}; };
  const auto knit = [](const char* color) { return ChannelLook{.kind = "knit", .color = color}; };
  const auto felt = [](const char* color) { return ChannelLook{.kind = "felt", .color = color}; };
  return {
    {.id = "dragon-saddle", .label = "Flying saddle", .about = "A high-backed saddle on a quilted pad before the wings, with a grip, two girths and stirrups.", .slot = "back",
     .channels = {{"leather", HIDE}, {"seat", leather("#8a4b2a")}, {"pad", cloth("#2f4d6b")}, {"hem", cloth("#d9b25a")}, {"metal", STEEL}}, .for_ = {"dragon", "griffin"}, .build = saddle},
    {.id = "dragon-chamfron", .label = "Brow plate", .about = "A ridged steel plate over the brow and the nose, rimmed in gold, a stone between the eyes.", .slot = "head",
     .channels = {{"steel", STEEL}, {"gold", GOLD}, {"leather", HIDE}, {"gem", plastic("#b3202c")}}, .for_ = {"dragon"}, .build = chamfron},
    {.id = "dragon-peytral", .label = "Breastplate", .about = "Four lames of steel over the breast, each on the next, hung from a collar strap and a girth.", .slot = "body",
     .channels = {{"steel", STEEL}, {"gold", GOLD}, {"leather", HIDE}, {"gem", plastic("#2456a8")}}, .for_ = {"dragon", "griffin"}, .build = peytral},
    {.id = "dragon-hoard-chain", .label = "Treasure chain", .about = "Heavy gold links round the root of the neck, with coins on them and a stone as big as a fist.", .slot = "neck",
     .channels = {{"gold", GOLD}, {"gem", plastic("#1f9a5b")}, {"silver", metal("#d3d6da")}}, .for_ = {"dragon", "griffin"}, .build = hoardChain},
    {.id = "dragon-key", .label = "Key to the treasury", .about = "An iron key as long as an arm, carried crosswise between its teeth.", .slot = "face",
     .channels = {{"iron", metal("#8a8478")}, {"gold", GOLD}, {"ribbon", cloth("#a8262e")}}, .for_ = {"dragon"}, .build = key},
    {.id = "dragon-goblet", .label = "Stolen goblet", .about = "A gold cup set with stones, held by the stem and not given back.", .slot = "face",
     .channels = {{"gold", GOLD}, {"gem", plastic("#c22a3a")}, {"inside", metal("#8f6a22")}}, .for_ = {"dragon"}, .build = goblet},
    {.id = "dragon-tailrings", .label = "Blades for the tail", .about = "Three rings of steel round the tail with a pair of short blades on each.", .slot = "tail",
     .channels = {{"steel", STEEL}, {"gold", GOLD}, {"leather", HIDE}}, .for_ = {"dragon"}, .build = tailRings},
    {.id = "dragon-clawcaps", .label = "Claw caps", .about = "Gold thimbles over every claw, so that the floor of the hall is not scratched.", .slot = "feet",
     .channels = {{"gold", GOLD}, {"trim", metal("#b4772a")}}, .for_ = {"dragon"}, .build = clawCaps},
    {.id = "dragon-spectacles", .label = "Reading glasses", .about = "Round lenses in horn rims, low on the nose, for the small print in old books.", .slot = "face",
     .channels = {{"rim", plastic("#3a2417")}, {"lens", {.kind = "glass", .color = "#9fc4d8", .opacity = 0.22}}, {"metal", GOLD}}, .for_ = {"dragon"}, .build = spectacles},
    {.id = "dragon-knitcap", .label = "Knitted cap", .about = "Knitted for a head with horns: a hole for each, a ribbed edge, flaps and a bobble.", .slot = "head",
     .channels = {{"wool", knit("#c8442f")}, {"rib", knit("#f0e3c4")}, {"bobble", {.kind = "fur", .color = "#f0e3c4"}}}, .for_ = {"dragon"}, .build = knitCap},
    {.id = "dragon-tophat", .label = "Sweep's top hat", .about = "A dented silk hat with soot on it and a brush in the band: somebody has to see to the chimneys.", .slot = "head",
     .channels = {{"silk", felt("#26252b")}, {"band", cloth("#8d2f35")}, {"bristle", {.kind = "straw", .color = "#5a4632"}}, {"wood", leather("#b08a58")}}, .for_ = {"dragon", "griffin"}, .build = topHat},
    {.id = "dragon-eggshell", .label = "The rest of the egg", .about = "Half a speckled shell that has not come off yet. For hatchlings.", .slot = "head",
     .channels = {{"shell", plastic("#efe6d0")}, {"inside", plastic("#fbf7ea")}, {"spot", plastic("#5f8f8a")}}, .for_ = {"dragon"}, .build = eggshell},
    {.id = "dragon-crown", .label = "Crown from the hoard", .about = "Somebody else’s crown, a size too small, worn over one brow.", .slot = "head",
     .channels = {{"gold", GOLD}, {"gem", plastic("#2456a8")}, {"velvet", felt("#7a1f38")}}, .for_ = {"dragon", "griffin"}, .build = hoardCrown},
    {.id = "dragon-bell", .label = "Bell on a ribbon", .about = "A silk ribbon with a bow and a round bell, so that one hears where the little one has got to.", .slot = "neck",
     .channels = {{"ribbon", cloth("#d8455a")}, {"bell", GOLD}, {"slit", plastic("#3a2a12")}}, .for_ = {"dragon", "griffin"}, .build = bell},
    {.id = "dragon-scarf", .label = "Long scarf", .about = "Wound twice round and thrown back over the shoulder; somebody knitted for a year.", .slot = "neck",
     .channels = {{"wool", {.kind = "stripe", .color = "#d98a2b"}}, {"end", knit("#7a2f3a")}}, .for_ = {"dragon", "griffin"}, .build = scarf},
    {.id = "dragon-banner", .label = "Banner on a pole", .about = "A swallow-tailed banner on a pole in a leather socket, with a sun on it.", .slot = "back",
     .channels = {{"cloth", cloth("#a3262f")}, {"sign", cloth("#ecc258")}, {"wood", leather("#8a6238")}, {"metal", GOLD}, {"leather", HIDE}}, .for_ = {"dragon", "griffin"}, .build = banner},
    {.id = "dragon-satchel", .label = "Messenger's satchel", .about = "A leather bag on a strap round the shoulders, a rolled map and a letter sticking out of it.", .slot = "body",
     .channels = {{"leather", leather("#8a5a32")}, {"dark", HIDE}, {"metal", GOLD}, {"paper", cloth("#efe3c2")}, {"seal", plastic("#a8232c")}}, .for_ = {"dragon", "griffin"}, .build = satchel},
  };
}

SpeciesDef dragon() {
  return {
    .id = "dragon",
    .label = "Dragon",
    .about = "The great worm of the old tales: scales, wings of skin, and a fire in its throat.",
    .group = "tales",
    .plan = "quadruped",
    .scale = 4,
    .sliders = {
      {"legs", {"Legs", 0.6, 1.3}},
      {"trunk", {"Body length", 0.75, 1.4}},
      {"girth", {"Girth", 0.72, 1.45}},
      {"waist", {"Belly", 0.75, 1.25}},
      {"neck", {"Neck length", 0.5, 1.4}},
      {"tail", {"Tail length", 0.5, 1.35}},
      {"head", {"Head", 0.8, 1.7}},
      {"muzzle", {"Muzzle", 0.5, 1.4}},
      {"eyes", {"Eyes", 0.8, 1.7}},
      {"wings", {"Wings", 0.5, 1.3}},
      {"horns", {"Horns", 0, 1.7}},
      {"crest", {"Crest", 0, 1.8}},
      {"claws", {"Feet and claws", 0.75, 1.4}},
    },
    .options = {
      {"form", {"Build", {"winged", "wyvern", "eastern"}}},
      {"skull", {"Skull", {"wedge", "narrow", "blunt", "long", "gaunt", "round"}}},
      {"horns", {"Horns", {"swept", "long", "curled", "crown", "antlers", "stub", "none"}}},
      {"crest", {"Crest", {"plates", "spikes", "leaves", "ice", "sail", "mane", "none"}}},
      {"frill", {"Cheeks", {"fins", "spikes", "leaves", "ears", "none"}}},
      {"tailEnd", {"End of the tail", {"spade", "spikes", "leaf", "ice", "fin", "tuft", "plain"}}},
      {"membrane", {"Wing skin", {"whole", "torn"}}},
      {"pupil", {"Pupils", {"slit", "round"}}},
      {"breath", {"Breath", {"fire", "frost", "gas", "none"}}},
    },
    .patterns = {"plain", "banded", "dappled", "blotched", "flamed", "eyed", "masked"},
    .shapedBy = {"seed"},
    .colors = {
      {"coat", "#b8392c"}, {"back", "#7c1f22"}, {"belly", "#e8b565"}, {"mark", "#e07a34"}, {"web", "#d4623c"}, {"frill", "#e07a34"}, {"crest", "#5a1a1f"}, {"mane", "#d9a441"}, {"claw", "#2e2622"}, {"horn", "#e0cda2"},
      {"eyes", "#f7c23c"}, {"mouth", "#5b1d22"}, {"tongue", "#d0606a"}, {"line", "#3a1213"}, {"fire", "#e65a00"}, {"fireMid", "#ffae00"}, {"fireCore", "#fff0a0"},
    },
    .breeds = {
      {"fire", {
        .label = "Fire dragon", .about = "Red as a forge and as hot: swept horns, a breast like a ship and the oldest temper in the book.", .pattern = "flamed",
      }},
      {"forest", {
        .label = "Forest dragon", .about = "Leaves for a crest and a frill, moss on its back; it stands among trees and is one more of them.", .body = {{"neck", 1.05}, {"girth", 0.92}, {"muzzle", 0.95}, {"legs", 1.02}, {"crest", 1.15}}, .options = {{"skull", "narrow"}, {"horns", "antlers"}, {"crest", "leaves"}, {"frill", "leaves"}, {"tailEnd", "leaf"}, {"breath", "gas"}}, .pattern = "blotched",
        .colors = {
          {"coat", "#6f8f3e"}, {"back", "#3d5a2b"}, {"belly", "#d9cf8e"}, {"mark", "#8fae4c"}, {"web", "#a7a24a"}, {"frill", "#b8c25a"}, {"crest", "#4f7a2f"}, {"horn", "#8a6a45"}, {"claw", "#3b2c1e"}, {"eyes", "#f0b13a"},
          {"line", "#1f2c17"}, {"mouth", "#5a2a2c"}, {"fire", "#4f8f1c"}, {"fireMid", "#a4cc24"}, {"fireCore", "#eaf78a"},
        },
      }},
      {"frost", {
        .label = "Frost dragon", .about = "Pale as a glacier, with ice for a crest; its breath is a snowstorm.", .body = {{"neck", 1.12}, {"girth", 0.95}, {"trunk", 1.05}, {"tail", 1.05}, {"crest", 1.25}, {"muzzle", 1.05}}, .options = {{"horns", "crown"}, {"crest", "ice"}, {"frill", "spikes"}, {"tailEnd", "ice"}, {"breath", "frost"}}, .pattern = "dappled",
        .colors = {
          {"coat", "#c4d8e4"}, {"back", "#7fa6c2"}, {"belly", "#f3f4ee"}, {"mark", "#eef6f8"}, {"web", "#9cc3da"}, {"frill", "#b8dcea"}, {"crest", "#d9f1f6"}, {"horn", "#e8f4f4"}, {"claw", "#4b6274"}, {"eyes", "#4fc3e8"},
          {"line", "#2d4358"}, {"mouth", "#4a5c80"}, {"tongue", "#8fa3d0"}, {"fire", "#4ba6e0"}, {"fireMid", "#a4def6"}, {"fireCore", "#ffffff"},
        },
      }},
      {"storm", {
        .label = "Storm dragon", .about = "Dark as a thunderhead, all horn and wing, and seldom lower than the clouds.", .body = {{"legs", 1.06}, {"girth", 0.86}, {"waist", 0.86}, {"neck", 1.1}, {"tail", 1.12}, {"wings", 1.22}, {"horns", 1.15}, {"muzzle", 1.15}, {"head", 1}}, .options = {{"skull", "narrow"}, {"horns", "long"}, {"crest", "spikes"}, {"frill", "spikes"}, {"tailEnd", "spikes"}}, .pattern = "banded",
        .colors = {
          {"coat", "#4a4f6b"}, {"back", "#262a40"}, {"belly", "#a9a7b8"}, {"mark", "#6d78a8"}, {"web", "#5d5a86"}, {"frill", "#7a78b0"}, {"crest", "#1f2234"}, {"horn", "#bfb9c9"}, {"claw", "#1a1a22"}, {"eyes", "#d7f04a"},
          {"line", "#12131f"}, {"mouth", "#3c2440"}, {"tongue", "#a35c86"}, {"fire", "#6238e0"}, {"fireMid", "#a79cff"}, {"fireCore", "#ffffff"},
        },
      }},
      {"wyvern", {
        .label = "Wyvern", .about = "Two legs, and wings for arms: on the ground it goes on its knuckles, in the air nothing is quicker.", .size = 0.8, .body = {{"neck", 0.95}, {"girth", 0.88}, {"tail", 1.08}, {"wings", 1.05}, {"horns", 0.85}, {"legs", 1.0}}, .options = {{"form", "wyvern"}, {"horns", "curled"}, {"crest", "spikes"}, {"frill", "fins"}, {"tailEnd", "spade"}}, .pattern = "banded",
        .colors = {
          {"coat", "#c08a3e"}, {"back", "#7a4a24"}, {"belly", "#f0dcae"}, {"mark", "#8c5426"}, {"web", "#d9a05a"}, {"frill", "#c4502c"}, {"crest", "#5a3018"}, {"horn", "#d8c6a4"}, {"claw", "#2c2019"}, {"eyes", "#e8452c"},
          {"line", "#38200f"},
        },
        .gaits = {{"trot", {.lift = {0.2, 0.2}, .flex = {40, 22}}}, {"canter", {.stride = 2.3, .lift = {0.2, 0.24}, .flex = {30, 30}}}, {"gallop", {.stride = 3.1, .lift = {0.2, 0.32}, .ahead = {-0.06, 0.1}, .flex = {16, 40}}}},
      }},
      {"eastern", {
        .label = "Eastern dragon", .about = "Long as a river and as old: whiskers, a mane and four short legs, and it needs no wings to fly.", .body = {{"legs", 0.95}, {"head", 1.12}, {"girth", 0.95}, {"horns", 1.05}}, .options = {{"form", "eastern"}, {"skull", "long"}, {"horns", "antlers"}, {"crest", "mane"}, {"frill", "ears"}, {"tailEnd", "tuft"}, {"breath", "fire"}}, .pattern = "plain",
        .colors = {
          {"coat", "#2f8a78"}, {"back", "#1c5a5c"}, {"belly", "#f0d48a"}, {"mark", "#58b394"}, {"web", "#58b394"}, {"frill", "#58b394"}, {"crest", "#d8482c"}, {"horn", "#c9a25e"}, {"claw", "#f0e2bc"}, {"eyes", "#f2b632"},
          {"line", "#0f2f33"}, {"mouth", "#8a2f2c"},
        },
        .manner = {.low = true}, .clips = easternClips(),
      }},
      {"swamp", {
        .label = "Swamp dragon", .about = "Squat, blunt and warty, with a sail on its back; it waits in the reeds with its eyes out of the water.", .size = 0.85, .body = {{"legs", 0.7}, {"girth", 1.32}, {"neck", 0.62}, {"head", 1.22}, {"muzzle", 0.9}, {"wings", 0.78}, {"tail", 0.85}, {"eyes", 1.15}, {"claws", 1.2}, {"trunk", 1.05}}, .options = {{"skull", "blunt"}, {"horns", "stub"}, {"crest", "sail"}, {"frill", "fins"}, {"tailEnd", "fin"}, {"breath", "gas"}, {"membrane", "torn"}}, .pattern = "blotched",
        .colors = {
          {"coat", "#7b8450"}, {"back", "#4a5636"}, {"belly", "#d8cb98"}, {"mark", "#5b6a3c"}, {"web", "#a4825a"}, {"frill", "#c98a4a"}, {"crest", "#3f4a30"}, {"horn", "#b0a07a"}, {"claw", "#3a3626"}, {"eyes", "#f08a2c"},
          {"line", "#23291a"}, {"mouth", "#7a3a44"}, {"tongue", "#c77a84"}, {"fire", "#66801c"}, {"fireMid", "#b4c234"}, {"fireCore", "#eef58c"},
        },
        .manner = {.low = true},
      }},
      {"bone", {
        .label = "Bone dragon", .about = "Pale, gaunt and very old, with holes in its wings; nobody remembers what it guards.", .body = {{"girth", 0.74}, {"waist", 0.76}, {"neck", 1.18}, {"tail", 1.1}, {"head", 1.04}, {"horns", 1.25}, {"legs", 1.08}, {"wings", 1.1}, {"crest", 0.9}, {"claws", 1.15}, {"muzzle", 1.1}}, .options = {{"skull", "gaunt"}, {"horns", "curled"}, {"crest", "spikes"}, {"frill", "spikes"}, {"tailEnd", "spikes"}, {"membrane", "torn"}}, .pattern = "plain",
        .colors = {
          {"coat", "#cfc4a6"}, {"back", "#a3967a"}, {"belly", "#eee6cf"}, {"mark", "#8d8168"}, {"web", "#8b7768"}, {"frill", "#8b7768"}, {"crest", "#ece4cc"}, {"horn", "#8c7c62"}, {"claw", "#3a3128"}, {"eyes", "#74e0b0"},
          {"line", "#3f3627"}, {"mouth", "#4a2c2a"}, {"tongue", "#8d5a5a"}, {"fire", "#169a6c"}, {"fireMid", "#6fe0a4"}, {"fireCore", "#eafff0"},
        },
      }},
      {"hatchling", {
        .label = "Hatchling", .about = "A week out of the egg: all head, feet and belly, and it sets fire to its own straw.", .size = 0.14, .body = {{"legs", 0.72}, {"girth", 1.14}, {"neck", 0.52}, {"head", 1.7}, {"muzzle", 0.58}, {"wings", 0.58}, {"tail", 0.56}, {"trunk", 0.8}, {"eyes", 1.5}, {"horns", 0.9}, {"crest", 0.62}, {"claws", 1.1}}, .options = {{"skull", "round"}, {"horns", "stub"}, {"crest", "plates"}, {"frill", "fins"}, {"tailEnd", "spade"}, {"pupil", "round"}}, .pattern = "dappled",
        .colors = {
          {"coat", "#6fae9a"}, {"back", "#3f7f7c"}, {"belly", "#f6dfae"}, {"mark", "#a8d8b4"}, {"web", "#f0a56a"}, {"frill", "#f0a56a"}, {"crest", "#e0703c"}, {"horn", "#f0e2c4"}, {"claw", "#5a4a3e"}, {"eyes", "#e8842c"},
          {"line", "#1f3f42"}, {"mouth", "#a24450"}, {"tongue", "#ef8d92"},
        },
        .manner = {.wag = 12, .wagRate = 0.9, .low = true, .tempo = 1.1},
      }},
    },
    .skeleton = skeleton,
    .jawOpen = GAPE,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = {
      {"crest", {.kind = "leather", .color = "crest"}}, {"claw", {.kind = "leather", .color = "claw"}}, {"horn", {.kind = "leather", .color = "horn"}}, {"tongue", {.kind = "skin", .color = "tongue"}}, {"whisker", {.kind = "leather", .color = "crest"}},
      {"fire", {.kind = "glow", .color = "fire"}}, {"fireMid", {.kind = "glow", .color = "fireMid"}}, {"fireCore", {.kind = "glow", .color = "fireCore"}},
    },
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] - 0.05 && y > k.j("Head")[1] - 0.1 ? 1.7 : 1; },
    .manner = {.neck = 0, .tail = 0, .wag = 5, .wagRate = 0.3, .graze = 68, .tempo = 0.9},
    // (long toes: a heel that comes up high would drive the claws into the ground)
    .gaits = {
      {"walk", {.stride = 1.38, .curl = 26, .tip = 12, .carry = -0.03}}, {"trot", {.stride = 1.95, .curl = 34, .tip = 13, .carry = -0.06}}, {"canter", {.stride = 2.6, .curl = 34, .tip = 14, .carry = -0.07}},
      {"gallop", {.stride = 3.9, .curl = 38, .tip = 15, .carry = -0.09}}, {"slink", {.time = 0.75, .curl = 28, .tip = 11}}, {"stalk", {.curl = 22, .tip = 8}},
    },
    .clips = clips(),
    .wear = gear(),
  };
}

}  // namespace
}  // namespace fx::animals

void fx::bring_animals_species_dragon() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::dragon());
}
