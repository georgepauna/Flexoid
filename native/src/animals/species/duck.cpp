#include "duck.h"

#include "../../core/prims.h"
#include "../clips/bird.h"
#include "../gait.h"
#include "../paint.h"

namespace fx::animals {

namespace waterside {

Hat hatOn(Kit& k, double c, const HatWay& o) {
  const Anchor& a = k.need("hat");
  const double r = a.r * c;
  Mat4 m = k.stand("hat", {.up = o.up * r, .ahead = o.ahead * r, .tilt = o.tilt});
  m.multiply(Mat4().makeRotationZ((o.roll * PI) / 180)).scale(Vec3(r, r, r));
  return {r, m, k.on(a.bone)};
}
List<Vec3> hoop(const Fn<Vec3(double x, double y, double z)>& P, double r, const Of<double(double q)>& y, int n, double wide) {
  return filled(n, [&](int i) { const double q = (double(i) / n) * TAU; return P(sin(q) * r * wide, y(q), cos(q) * r); });
}
NeckRing neckRing(Kit& k, double f) {
  const Curve c = curve(mapped(listOf<Str>(k.skel.roles.neck, "Head"), [&](const Str& b) { return v3(k.j(b)); }));
  const Vec3 p = c(f), d = c(min(1, f + 0.12)).sub(c(max(0, f - 0.12))).normalize();
  const List<RingPoint> q = k.ring(p, d, 14);
  Vec3 at;
  for (const RingPoint& e : q) at.add(e.p);
  at.multiplyScalar(1.0 / 14);
  double r = 0;
  for (const RingPoint& e : q) r = r + e.p.distanceTo(at);
  return {at, d, r / 14};
}
void chinStrap(Kit& k, std::string_view channel, const Vec3& from, double r, std::string_view slider) {
  // (the throat: where the head goes over into the neck in front)
  const Vec3 j = v3(k.j("Jaw"));
  const Skin h = k.on("Head");
  const Vec3 low = k.flesh.hit({0, j.y - r * 0.6, k.j("Head")[2]}, {0, -0.75, 1}, 1).value_or(j);
  k.sides([&](int s) {
    const Vec3 a = from.clone().setX(from.x * s);
    Pts pts{a};
    for (const double f : {0.35, 0.7}) {
      Vec3 g = k.flesh.hit({0, lerp(a.y, low.y, f), lerp(a.z, low.z, f)}, {double(s), 0, 0.05}, 1).value_or(a.clone().lerp(low, f));
      pts.push_back(g.add(Vec3(s * r * 0.9, 0, 0)));
    }
    pts.push_back(low.clone().add(Vec3(s * r * 1.5, -r * 0.8, 0)));
    pts.push_back(low.clone().add(Vec3(0, -r * 1.1, 0)));
    k.cord(channel, pts, Girth(r * 0.45, r), h, {.cols = 6});
  });
  if (!slider.empty()) k.bead(slider, low.clone().add(Vec3(0, -r * 1.4, 0)), {r * 1.7, r * 1.2, r * 1.7}, h, {.rows = 6, .cols = 9});
}

void under(APose& p, const ClipContext& a, char id, const V4& to, double out) {
  const Skel& s = p.skel;
  const int g = id == 'L' ? 1 : -1;
  const Str side = g > 0 ? "Left" : "Right";
  const Vec3 J[] = {v3(s.j(side + "Thigh")), v3(s.j(side + "Shin")), v3(s.j(side + "Foot")), v3(s.j(side + "Toe"))};
  const birds::ChestAt c = birds::chestOf(p, a.L);
  Vec3 at = J[0].clone().sub(s.at[0]).applyQuaternion(c.rootQ).add(c.root);
  for (int i = 0; i < 3; i++) { const double l = J[i].distanceTo(J[i + 1]), r = (to[i] * PI) / 180; at.y -= cos(r) * l, at.z += sin(r) * l; }
  p.leg(Str(1, id), {.out = (g * (at.x - J[3].x)) / a.L + out, .up = (at.y - J[3].y) / a.L, .ahead = (at.z - J[3].z) / a.L, .flat = 1, .tip = 90 - to[3], .splay = 5});
}

}  // namespace waterside

namespace {

using namespace birds;
using namespace bird_clips;
using namespace waterside;
using A = ClipContext;
using RGBs = Rec<RGB>;

// ---- three builds and their young ------------------------------------------------------------------------------------------------------------------
enum class Kind { duck, goose, swan, young };
Kind kindOf(const Rec<Str>& o) {
  if (o["age"] == "young") return Kind::young;
  const Str& kind = o["kind"];
  return kind == "goose" ? Kind::goose : kind == "swan" ? Kind::swan : Kind::duck;
}
/** One number for each of them. */
double by(Kind kind, double duck, double goose, double swan, double young) { return kind == Kind::duck ? duck : kind == Kind::goose ? goose : kind == Kind::swan ? swan : young; }

struct Build {
  BirdJoints joints;
  /** The trunk in its own frame, from the breast to the stern: along, up, half width, over the axis, under it. */
  List<Five> trunk;
  V2 stern;
  /** Half widths of the neck where it leaves the breast, at its joints and under the skull. */
  Doubles neck;
  /** The skull and the cheeks, from the head's joint: up, ahead, half width, half height, half length. */
  Five skull, cheek;
  double eye;
  V2 thigh;
  double shank, toe;
  Five wing;
  double tail;
};
const Build& BUILD(Kind kind) {
  // a mallard on dry land, bill to tail 1 unit: a boat with a head on it
  static const Build duck{
    .joints = {
      .body = {0.285, -0.02}, .hips = {0.272, -0.15}, .chest = {0.302, 0.11},
      .neck = {{0.385, 0.195}, {0.445, 0.222}, {0.505, 0.226}}, .head = {0.56, 0.226}, .jaw = {0.556, 0.276}, .beak = {0.53, 0.468},
      .eye = {0.041, 0.62, 0.283},
      .tail = {{0.315, -0.3}, {0.345, -0.43}},
      .leg = {.x = 0.076, .foot = 0.088, .hip = {0.225, -0.055}, .knee = {0.178, 0.022}, .hock = {0.098, -0.058}, .ball = {0.019, 0.004}},
      .toes = {{"In", {0.122, -32}}, {"Mid", {0.142, 0}}, {"Out", {0.128, 31}}, {"Back", {0.032, 172}}},
      .wing = {.x = {0.1, 0.148, 0.156, 0.14}, .shoulder = {0.385, 0.135}, .elbow = {0.362, -0.1}, .wrist = {0.302, 0.115}, .tip = {0.312, -0.055}, .lie = Five{-94, -91, -88, -90, -92}},
    },
    .trunk = {{0.255, 0.03, 0.078, 0.07, 0.078}, {0.175, 0.005, 0.13, 0.11, 0.128}, {0.04, -0.01, 0.16, 0.108, 0.142}, {-0.11, 0, 0.145, 0.092, 0.124}, {-0.23, 0.02, 0.09, 0.062, 0.082}},
    .stern = {0.05, 0.036}, .neck = {0.098, 0.066, 0.05, 0.045, 0.044}, .skull = {0.05, 0.034, 0.053, 0.054, 0.069}, .cheek = {0.02, 0.05, 0.048, 0.037, 0.05},
    .eye = 0.0185, .thigh = {0.06, 0.068}, .shank = 0.0165, .toe = 0.0118, .wing = {0.17, 0.195, 0.205, 0.25, 0.25}, .tail = 0.135,
  };
  // longer in the leg, the trunk carried up, the neck a post
  static const Build goose{
    .joints = {
      .body = {0.42, -0.03}, .hips = {0.385, -0.16}, .chest = {0.457, 0.1},
      .neck = {{0.55, 0.178}, {0.63, 0.206}, {0.708, 0.212}, {0.785, 0.206}}, .head = {0.855, 0.206}, .jaw = {0.85, 0.248}, .beak = {0.822, 0.386},
      .eye = {0.0385, 0.9, 0.256},
      .tail = {{0.388, -0.32}, {0.398, -0.47}},
      .leg = {.x = 0.082, .foot = 0.09, .hip = {0.34, -0.055}, .knee = {0.268, 0.034}, .hock = {0.148, -0.05}, .ball = {0.022, 0.004}},
      .toes = {{"In", {0.112, -32}}, {"Mid", {0.132, 0}}, {"Out", {0.118, 31}}, {"Back", {0.032, 172}}},
      .wing = {.x = {0.1, 0.15, 0.156, 0.138}, .shoulder = {0.545, 0.115}, .elbow = {0.485, -0.12}, .wrist = {0.44, 0.105}, .tip = {0.42, -0.07}, .lie = Five{-82, -79, -76, -78, -80}},
    },
    .trunk = {{0.25, 0.03, 0.072, 0.07, 0.078}, {0.17, 0.01, 0.124, 0.112, 0.13}, {0.03, -0.015, 0.158, 0.115, 0.156}, {-0.12, -0.005, 0.146, 0.1, 0.142}, {-0.24, 0.015, 0.088, 0.066, 0.092}},
    .stern = {0.05, 0.036}, .neck = {0.095, 0.062, 0.049, 0.044, 0.042, 0.041}, .skull = {0.045, 0.036, 0.046, 0.046, 0.06}, .cheek = {0.02, 0.055, 0.04, 0.032, 0.042},
    .eye = 0.0148, .thigh = {0.066, 0.08}, .shank = 0.0175, .toe = 0.0125, .wing = {0.19, 0.215, 0.225, 0.27, 0.26}, .tail = 0.15,
  };
  // all neck: up out of the breast, back over it, and forward again at the top with the bill let down
  static const Build swan{
    .joints = {
      .body = {0.335, -0.07}, .hips = {0.322, -0.22}, .chest = {0.352, 0.09},
      .neck = {{0.44, 0.2}, {0.505, 0.27}, {0.585, 0.296}, {0.67, 0.28}, {0.75, 0.244}, {0.83, 0.214}, {0.91, 0.206}, {0.98, 0.226}}, .head = {1.03, 0.268}, .jaw = {1.018, 0.306}, .beak = {0.93, 0.422},
      .eye = {0.031, 1.045, 0.32},
      .tail = {{0.345, -0.42}, {0.365, -0.56}},
      .leg = {.x = 0.09, .foot = 0.1, .hip = {0.26, -0.08}, .knee = {0.205, 0.015}, .hock = {0.115, -0.075}, .ball = {0.022, 0.004}},
      .toes = {{"In", {0.138, -32}}, {"Mid", {0.162, 0}}, {"Out", {0.146, 31}}, {"Back", {0.036, 172}}},
      .wing = {.x = {0.115, 0.172, 0.182, 0.16}, .shoulder = {0.455, 0.125}, .elbow = {0.44, -0.165}, .wrist = {0.36, 0.1}, .tip = {0.385, -0.13}, .lie = Five{-96, -93, -90, -93, -97}},
    },
    .trunk = {{0.27, 0.035, 0.085, 0.078, 0.085}, {0.185, 0.01, 0.148, 0.125, 0.142}, {0.03, -0.01, 0.186, 0.13, 0.165}, {-0.15, 0, 0.168, 0.11, 0.145}, {-0.29, 0.025, 0.105, 0.072, 0.095}},
    .stern = {0.055, 0.04}, .neck = {0.108, 0.07, 0.054, 0.046, 0.042, 0.0395, 0.038, 0.0375, 0.031}, .skull = {0.022, 0.044, 0.038, 0.037, 0.055}, .cheek = {0.0, 0.066, 0.033, 0.026, 0.04},
    .eye = 0.0138, .thigh = {0.066, 0.08}, .shank = 0.0178, .toe = 0.0128, .wing = {0.23, 0.265, 0.28, 0.33, 0.31}, .tail = 0.16,
  };
  // a few days old: a ball of down with a bill
  static const Build young{
    .joints = {
      .body = {0.33, -0.03}, .hips = {0.322, -0.13}, .chest = {0.342, 0.06},
      .neck = {{0.45, 0.092}, {0.51, 0.098}}, .head = {0.565, 0.125}, .jaw = {0.558, 0.205}, .beak = {0.535, 0.372},
      .eye = {0.077, 0.635, 0.21},
      .tail = {{0.36, -0.25}, {0.4, -0.34}},
      .leg = {.x = 0.08, .foot = 0.092, .hip = {0.245, -0.045}, .knee = {0.19, 0.025}, .hock = {0.105, -0.05}, .ball = {0.02, 0.01}},
      .toes = {{"In", {0.12, -32}}, {"Mid", {0.142, 0}}, {"Out", {0.126, 31}}, {"Back", {0.03, 172}}},
      .wing = {.x = {0.125, 0.165, 0.168, 0.16}, .shoulder = {0.42, 0.06}, .elbow = {0.39, -0.07}, .wrist = {0.335, 0.045}, .tip = {0.32, -0.04}, .lie = Five{-86, -82, -78, -76, -74}},
    },
    .trunk = {{0.2, 0.02, 0.1, 0.09, 0.1}, {0.1, 0.0, 0.165, 0.14, 0.16}, {-0.04, -0.005, 0.178, 0.14, 0.17}, {-0.17, 0.02, 0.12, 0.1, 0.12}},
    .stern = {0.06, 0.05}, .neck = {0.13, 0.1, 0.09, 0.088}, .skull = {0.065, 0.055, 0.1, 0.094, 0.108}, .cheek = {0.032, 0.09, 0.082, 0.058, 0.074},
    .eye = 0.0275, .thigh = {0.062, 0.068}, .shank = 0.0185, .toe = 0.0135, .wing = {0.07, 0.085, 0.09, 0.09, 0.065}, .tail = 0.07,
  };
  return kind == Kind::duck ? duck : kind == Kind::goose ? goose : kind == Kind::swan ? swan : young;
}

/** A bill: where its middle line is and how it is shaped, `f` 0 at its root and 1 at its end. */
struct Bill {
  /** The middle of the line between its corners, and its end, both on the middle line. */
  V3 at{}, tip{};
  /** Half its width at the root, and how many times that near its end. */
  double wide = 0, spoon = 1;
  /** How high it is over the lips at the root and how much of that is left where it is flat; how deep the lower one. */
  double high = 0, flat = 0, low = 0;
  /** How far the corners of the lips are drawn up. */
  double smile = 0;
  double nostril = 0.3;
  /** Little teeth along its edge: a goose grazes with them. */
  bool comb = false;

  double len = hypot(tip[1] - at[1], tip[2] - at[2]), dz = (tip[2] - at[2]) / len, dy = (tip[1] - at[1]) / len;
  double w(double f) const { return wide * lerp(1, spoon, smoothstep(0.05, 0.72, f)) * pow(max(0, 1 - pow(clamp((f - 0.72) / 0.28, 0, 1), 2.3)), 0.5); }
  /** (its back is hollow, and runs out flat) */
  double h(double f) const { return high * lerp(flat, 1, pow(clamp(1 - f, 0, 1.2), 1.9)) * pow(max(0, 1 - pow(clamp((f - 0.8) / 0.2, 0, 1), 2)), 0.5); }
  double lip(double f) const { return smile * (pow(clamp(1 - f / 0.55, 0, 1.4), 2) + 0.35 * smoothstep(0.55, 1, f)); }
  V3 p(double f, double x, double up) const { return {x, at[1] + dy * len * f + up * dz, at[2] + dz * len * f - up * dy}; }
  /** How far along it a place is and how far over its line, in units. */
  V2 of(const Spot& q) const { const double y = q.y - at[1], z = q.z - at[2]; return {y * dy + z * dz, y * dz - z * dy}; }
};
Bill billOf(const Traits& t, Kind kind, const BirdJoints& q, double hs) {
  const auto [hy, hz] = q.head;
  const V3 tip{0, q.beak[0], q.beak[1]};
  const double b = t.body["bill"], ry = hy, rz = hz;
  const auto at = [&](double y, double z) { return V3{0, ry + y * hs, rz + z * hs}; };
  const auto far = [&](const V3& a) { return V3{0, lerp(a[1], tip[1], b), lerp(a[2], tip[2], b)}; };
  if (kind == Kind::goose) { const V3 a = at(0.006, 0.082); return {.at = a, .tip = far(a), .wide = 0.03 * hs, .spoon = 0.94, .high = 0.047 * hs, .flat = 0.24, .low = 0.02 * hs, .smile = 0.004 * hs, .nostril = 0.34, .comb = true}; }
  if (kind == Kind::swan) { const V3 a = at(-0.008, 0.09); return {.at = a, .tip = far(a), .wide = 0.022 * hs, .spoon = 1.12, .high = 0.034 * hs, .flat = 0.27, .low = 0.013 * hs, .smile = 0.003 * hs, .nostril = 0.42}; }
  if (kind == Kind::young) { const V3 a = at(0.02, 0.145); return {.at = a, .tip = far(a), .wide = 0.043 * hs, .spoon = t.options["kind"] == "swan" ? 1.0 : 1.12, .high = 0.04 * hs, .flat = 0.32, .low = 0.017 * hs, .smile = 0.009 * hs, .nostril = 0.34}; }
  const V3 a = at(0.008, 0.088);
  return {.at = a, .tip = far(a), .wide = 0.03 * hs, .spoon = 1.3, .high = 0.04 * hs, .flat = 0.24, .low = 0.015 * hs, .smile = 0.012 * hs, .nostril = 0.24};
}

/** What the flesh, the coat and the parts of one of them all have to know: its joints in its own proportions, how big its head is, its bill. */
struct Bird { Kind kind; const Build& B; double hs; BirdJoints q; Bill bill; };
const Bird& birdOf(const Traits& t) {
  return t.kept.get<Bird>([&] {
    const auto& b = t.body;
    const Kind kind = kindOf(t.options);
    const double hs = by(kind, 1.22, 1.16, 1.45, 1.06) * b["head"] * (1 + 0.2 * t.toon);
    const BirdJoints q = shapedBird(BUILD(kind).joints, {.legs = b["legs"], .trunk = b["length"], .neck = b["neck"], .tail = b["tail"], .wing = b["wings"], .toes = b["feet"], .head = hs, .wide = 0.5 + 0.5 * b["bulk"], .stance = b["stance"]});
    return Bird{kind, BUILD(kind), hs, q, billOf(t, kind, q, hs)};
  });
}
using birds::birdOf;

// ---- the bill --------------------------------------------------------------------------------------------------------------------------------------
/** A flat bill with a nail at its end: the upper half on the head, the lower on the jaw. Painted as `bill`. */
void bill(Kit& k, const Bill& o) {
  const Skin H = k.on("Head"), J = k.on("Jaw");
  constexpr int rows = 22, cols = 16;
  for (const int s : {1, -1}) {
    const Skin& skin = s > 0 ? H : J;
    const double end = s > 0 ? 1 : 0.965, wide = s > 0 ? 1 : 0.86, first = s > 0 ? -0.3 : -0.2;
    Floats P((rows + 1) * (cols + 1) * 3), N(P.size());
    for (int i = 0; i <= rows; i++) {
      const double f = lerp(first, end, pow(double(i) / rows, 0.8)), g = max(0, f) / end, w = max(0.0006, o.w(min(1, g)) * wide);
      const double h = s > 0 ? max(0.0006, o.h(min(1, g))) : max(0.0006, o.low * lerp(0.55, 1, 1 - g) * pow(max(0, 1 - pow(g, 7)), 0.5));
      for (int j = 0; j <= cols; j++) {
        // a ridge along the top at the root, flat with rolled edges at the end
        const double q = (double(j) / cols) * PI, c = cos(q), n = sin(q), e = lerp(1.15, 0.55, smoothstep(0, 0.6, g));
        const int m = (i * (cols + 1) + j) * 3;
        Vec3(o.p(f, sign(c) * pow(abs(c), 0.85) * w, o.lip(max(0, f)) + s * pow(n, e) * h)).toArray(P, m);
        three::put(N, m, {c, s * n + 0.001, 0.1});
      }
    }
    k.coat("bill", [&](Sink& sink) { addGrid(sink, rows + 1, cols + 1, P, [&]() -> const Skin& { return skin; }, {.hint = &N}); });
    // what is seen when it opens
    Floats M((rows + 1) * 5 * 3), Mn(M.size());
    for (int i = 0; i <= rows; i++) {
      const double f = lerp(first, end * 0.985, double(i) / rows), g = max(0, f), w = max(0.0005, o.w(g / end) * wide * 0.95), h = s > 0 ? o.h(g) : o.low * 0.8;
      for (int j = 0; j < 5; j++) {
        const double u = double(j) / 2 - 1;
        Vec3(o.p(f, u * w, o.lip(g) + s * (0.1 + 0.4 * (1 - u * u)) * h)).toArray(M, (i * 5 + j) * 3);
        three::put(Mn, (i * 5 + j) * 3, {0, double(-s), 0});
      }
    }
    addGrid(k.sink("mouth"), rows + 1, 5, M, [&]() -> const Skin& { return skin; }, {.hint = &Mn});
  }
  k.cord("tongue", mapped(List<double>{0.02, 0.35, 0.7, 0.86}, [&](double f) { return o.p(f, 0, o.lip(f) - o.low * 0.1); }), Girth(o.low * 0.16, o.wide * 0.5), J);
  // the nail, bent a little over the end
  k.bead("beakTip", o.p(0.955, 0, o.lip(1) + o.h(0.86) * 0.62), {o.wide * o.spoon * 0.36, o.h(0.8) * 0.85, o.len * 0.055}, H, {.rows = 7, .cols = 10, .turn = {28, 0, 0}});
  const double ns = o.nostril;
  k.sides([&](int s) { k.bead("nostril", o.p(ns, s * o.w(ns) * 0.56, o.lip(ns) + o.h(ns) * 0.8), {o.wide * 0.07, o.h(ns) * 0.16, o.len * 0.045}, H, {.rows = 5, .cols = 8, .turn = {12, 0, 0}}); });
  if (o.comb) for (const int s : {-1, 1}) k.teeth(mapped(List<double>{0.12, 0.3, 0.5, 0.7}, [&](double f) { return o.p(f, o.w(f) * 0.78, o.lip(f) + (s < 0 ? 0.001 : -0.001)); }), 11, o.high * 0.16, {0, double(s), 0}, s < 0 ? "Head" : "Jaw");
}

// ---- its own ways ----------------------------------------------------------------------------------------------------------------------------------
constexpr auto act = clipOf;
/** A clip of the plan with something more to it. */
AnimalClip more(const Str& name, Fn<void(APose& p, double t, const A& a)> fn) {
  const AnimalClip& was = BIRD()[name];
  return was.with({.fn = [of = was.fn, fn](APose& p, double t, double u, const A& a) { of(p, t, u, a); fn(p, t, a); }});
}
double level(const A& a) { return orElse(a.manner.head, 0.0); }
/** How far under the middle of the trunk the water stands. */
double draft(Kind kind) { return by(kind, 0.055, 0.065, 0.06, 0.06); }
/** Where the head is when the trunk is moved and the neck goes along with it, in neck lengths over that. */
Vec3 headOn(const APose& p, const A& a, const HeadMove& o = {}, double much = 1) { return headAt(p, o).add(Vec3(p.x, p.y * much, p.z).multiplyScalar(a.L)); }
struct BillWay { double y = 0, ahead = 0, left = 0, pitch = 0, look = 0; Opt<double> arch; };
/** The end of the bill brought to a place, `y` over the ground or the water and `ahead` of where the neck leaves the breast (reference units), pointing `pitch` down and `look` to its left. */
void billTo(APose& p, const A& a, const BillWay& o) {
  const Skel& s = p.skel;
  const V3 beak = birdOf(s).beak, h = s.j(s.roles.head);
  const double q = (o.pitch * PI) / 180, l = (o.look * PI) / 180, by = beak[1] - h[1], bz = beak[2] - h[2], y = by * cos(q) - bz * sin(q), z = bz * cos(q) + by * sin(q);
  const ChestAt c = chestOf(p, a.L);
  const Vec3 root = v3(s.j(s.roles.neck[0])).sub(v3(s.j("Chest"))).applyQuaternion(c.q).add(c.at);
  neckTo(p, a.L, {root.x + o.left - sin(l) * z, o.y - y, root.z + o.ahead - cos(l) * z}, {.up = -o.pitch, .left = o.look, .arch = o.arch});
}
/** Afloat: the water is at y = 0, the trunk lies level in it. */
void afloat(APose& p, const A& a, double u) {
  p.through = true;
  p.up += (4 - birdOf(p.skel).slope) * 0.85 + 1.1 * wave(u * 2);
  p.y += (draft(kindOf(a.options)) - p.skel.at[0].y) / a.L + 0.012 * wave(u * 2 + 0.2);
  p.roll += 1.4 * wave(u + 0.05);
}
/** One foot under water at `v` of its round: pushed back with its toes spread, brought ahead with them shut. */
void paddle(APose& p, const A& a, char id, double v, double much = 1) {
  const double w = v - floor(v);
  const bool push = w < 0.42;
  const double e = push ? smoothstep(0, 0.42, w) : 1 - smoothstep(0.42, 1, w), up = push ? 0 : sin((PI * (w - 0.42)) / 0.58);
  const auto m = [&](double x, double y, double z) { return lerp(z, lerp(x, y, e), much); };
  under(p, a, id, {m(48, 28, 40), m(-34, -56, -44), m(58, -40, 20) + 10 * up * much, m(112, 22, 70) - 50 * up * much}, 0.06);
  toes(p, {.grip = 24 * up * much - 4, .shut = 0.85 * up * much}, id);
}
/** The tail wagged from side to side, `k` of it: after every bath, every quack and every thought. */
void wag(APose& p, double t, double k, double hz = 6.5) {
  p.tail({.left = 17 * k * wave(t * hz)});
  p.hips(0, 3.2 * k * wave(t * hz - 0.1), 0);
}
/** The bill put away among the feathers of the back, `k` of the way there. */
void snug(APose& p, const A& a, double k) {
  if (k <= 0) return;
  const Skel& s = p.skel;
  const ChestAt c = chestOf(p, a.L);
  const V3 sh = s.j("LeftArm");
  const bool far = a.options["kind"] == "swan" || a.options["kind"] == "goose";
  const double e = smoothstep(0, 1, k);
  // (high over the back, or the cheek would be in it; the bill goes in slantwise)
  const Vec3 to = Vec3(sh[0] * 0.3, sh[1] + (far ? 0.055 : 0.075), sh[2] - (far ? 0.13 : 0.045)).sub(s.at[s.index["Chest"]]).applyQuaternion(c.q).add(c.at), mid = headOn(p, a, {.up = 0.02, .ahead = -0.22, .left = 0.4});
  neckTo(p, a.L, e < 0.5 ? headOn(p, a).lerp(mid, e * 2) : mid.clone().lerp(to, e * 2 - 1), {.up = -33 * e, .left = 170 * e, .tilt = -6 * e, .arch = -e}, min(1, k * 4));
}
/** One quack at `t` = 0. */
double quack(double t, double far = 0.16) { return hold(t, -0.05, 0.02, far * 0.6, far + 0.09); }

/** One loud and drawn out, and then the others after it, each a little less. */
void quacks(APose& p, double t, const A& a) {
  const double n = 1.2 * quack(t - 0.4, 0.34) + quack(t - 0.95) + 0.85 * quack(t - 1.27) + 0.7 * quack(t - 1.57) + 0.55 * quack(t - 1.85), k = hold(t, 0.1, 0.35, 1.9, 2.3);
  p.up += 4 * k + 5 * n;
  p.y += 0.04 * n;
  neckTo(p, a.L, headOn(p, a, {.up = 0.06 * k + 0.12 * n, .ahead = 0.05 * k + 0.13 * n}, 0.7), {.up = level(a) + 5 * k + 9 * n, .left = darts(t, {{0, 0}, {0.2, 8}, {1.15, -10}, {2.2, 0}})});
  p.jaw(27 * n + 2 * n * wave(t * 14));
  p.tail({.up = 9 * n});
  wag(p, t, hold(t, 2.05, 2.15, 2.7, 2.9));
  p.blink(max(0.3 * n, blinks(t, 2.35)));
}
/** The neck thrown up and ahead, a-HONK, twice, and the whole goose after it. */
void honks(APose& p, double t, const A& a) {
  const double pre = quack(t - 0.35, 0.08) + quack(t - 1.35, 0.08), big = hold(t, 0.5, 0.62, 0.95, 1.15) + hold(t, 1.5, 1.62, 2.0, 2.25), k = hold(t, 0.05, 0.35, 2.1, 2.7);
  p.up += 5 * k - 3 * big;
  p.y += 0.04 * k;
  neckTo(p, a.L, headOn(p, a, {.up = 0.1 * k - 0.06 * pre - 0.04 * big, .ahead = 0.05 * pre + 0.34 * big}, 0.7), {.up = level(a) + 14 * k + 12 * big});
  p.jaw(11 * pre + 30 * big + 2 * big * wave(t * 10));
  wings(p, a, {.spread = 0.1 * big, .raise = 5 * pre + 17 * big});
  p.tail({.up = 5 * pre + 8 * big});
  wag(p, t, hold(t, 2.3, 2.4, 2.75, 2.95), 5.5);
  p.blink(max(0.5 * big, blinks(t, 2.5)));
}
/** Drawn up as tall as it can be, a trumpet with a crack in it. */
void trumpets(APose& p, double t, const A& a) {
  const double k = hold(t, 0.05, 0.6, 2.0, 2.7), n = hold(t, 0.62, 0.72, 1.02, 1.16) + 1.15 * hold(t, 1.3, 1.42, 1.86, 2.02);
  p.up += 7 * k;
  neckTo(p, a.L, headOn(p, a, {.up = 0.12 * k + 0.02 * n, .ahead = -0.08 * k + 0.1 * n}, 0.7), {.up = level(a) + 24 * k + 8 * n, .tilt = 2 * n * wave(t * 8)});
  p.jaw(26 * n + 2 * n * wave(t * 11));
  wings(p, a, {.spread = 0.04 * k, .raise = 12 * k + 9 * n});
  p.tail({.up = 6 * k});
  p.breathe(t * 1.5, 1.3 * k);
  p.blink(max(0.5 * n, blinks(t, 2.45)));
}
void peeps(APose& p, double t, const A& a) {
  double n = 0;
  for (const double b : {0.3, 0.62, 0.94, 1.62, 1.94, 2.26}) n = n + hold(t, b - 0.07, b, b + 0.09, b + 0.2);
  p.up += 9 * n;
  p.y += 0.05 * n;
  neckTo(p, a.L, headOn(p, a, {.up = 0.05 + 0.18 * n, .ahead = 0.06 * n}, 0.7), {.up = 15 * n, .left = darts(t, {{0, 0}, {0.5, 18}, {1.4, -22}, {2.5, 0}})});
  p.jaw(26 * n);
  wings(p, a, {.spread = 0.3 * n, .raise = 30 * n});
  p.tail({.up = 10 * n});
  p.blink(0.3 * n);
}

/** A foot, and when in the round it has its turn. */
struct Foot { char id; double o; };

OwnClips onLand() {
  return {
    {"Call", act("Call", "voice", 3, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const Kind kind = kindOf(a.options);
      (kind == Kind::duck ? quacks : kind == Kind::goose ? honks : kind == Kind::swan ? trumpets : peeps)(p, t, a);
    }, {.into = "Idle", .marks = {{"call", 0.5}}})},
    {"WagTail", act("Wag its tail", "feel", 2.4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.15, 0.3, 0.75, 0.95) + hold(t, 1.15, 1.3, 1.95, 2.2);
      p.y -= 0.03 * k;
      p.roll += 2.4 * k * wave(t * 6.5 - 0.2);
      wag(p, t, 1.25 * k);
      fan(p, 12 * k);
      p.breathe(u * 2, 0.7);
      neckTo(p, a.L, headOn(p, a, {.up = -0.03 * k, .ahead = 0.03 * k + 0.02 * k * wave(t * 6.5)}, 0.6), {.up = level(a) + 4 * k, .tilt = 7 * wave(u)});
      p.jaw(5 * k);
      p.blink(0.35 * k);
    }, {})},
    {"HeadPump", act("Nod to one another", "feel", 2.4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // up and down with the whole neck, the bill kept level: come along, shall we?
      const double n = 0.5 - 0.5 * cos(TAU * u * 3), v = wave(u * 3);
      p.up += 3 - 5 * n;
      p.y -= 0.05 * n;
      neckTo(p, a.L, headOn(p, a, {.up = 0.12 - 0.44 * n, .ahead = 0.02 + 0.17 * n}, 0.7), {.up = level(a) + 7 - 12 * n + 4 * v, .left = 8 * wave(u)});
      p.tail({.up = 5 * n, .left = 5 * wave(u * 2)});
      p.jaw(4 * n);
      p.blink(blinks(t, 0.9, 2.0));
    }, {})},
    {"OneLeg", act("Doze on one leg", "rest", 7, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      over(p, a, 1);
      p.roll += 0.8 * wave(u * 2 + 0.1);
      p.x += 0.012 * wave(u * 2);
      p.y -= 0.04;
      p.up -= 2;
      // (its other leg is drawn up into the feathers of the belly)
      dangling(p, "R", 1, {78, -58, 74, 40}, 2);
      toes(p, {.grip = 34, .shut = 0.9}, 'R');
      snug(p, a, 1);
      p.breathe(u * 2, 1.2);
      p.tail({.up = wave(u * 2)});
      wag(p, t, 0.6 * hold(t, 4.4, 4.5, 4.8, 5.1));
      wings(p, a, {.raise = 3 + 1.2 * wave(u * 2)});
      p.blink(1 - 0.75 * hold(t, 1.5, 1.65, 2.3, 2.8) - 0.6 * hold(t, 4.4, 4.5, 5, 5.5));
    }, {})},
    {"FallAsleep", act("Put its bill in its back", "rest", 2.8, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double nod = hold(t, 0.1, 0.8, 0.86, 1), k = ramp(t, 1.2, 2.5);
      brood(p, a, 1, 1 - smoothstep(0, 0.15, k));
      p.neck({.up = -14 * nod}).head({.up = -10 * nod});
      snug(p, a, k);
      wings(p, a, {.raise = 4 + 7 * hold(t, 1.7, 2.2, 2.35, 2.7)});
      wag(p, t, 0.6 * hold(t, 2.2, 2.3, 2.5, 2.7));
      p.blink(keys(t, {{0, 0}, {0.7, 0.9}, {1, 0.1}, {2.2, 1}}));
    }, {.into = "Sleep"})},
    {"Sleep", act("Sleep with its bill in its back", "rest", 5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      brood(p, a, 1, 0);
      snug(p, a, 1);
      p.breathe(u, 1.8);
      wings(p, a, {.raise = 4 + 1.5 * wave(u) + 3 * hold(t, 3.4, 3.5, 3.55, 3.8)});
      p.tail({.up = 1.5 * wave(u), .left = 6 * hold(t, 3.4, 3.45, 3.7, 3.9) * wave(t * 6)});
      p.blink(1);
    }, {})},
    {"Hiss", act("Hiss", "fight", 2.8, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // the neck laid out along the ground and drawn like a bow, a snake with a goose behind it
      const double lunge = hold(t, 1.0, 1.16, 1.35, 1.8), s = wave(u);
      p.y -= 0.16 + 0.05 * lunge;
      p.up -= birdOf(p.skel).slope * 0.6 + 5 + 4 * lunge;
      p.z += 0.14 * lunge;
      p.leg("L", {.ahead = 0.16 + 0.12 * lunge}).leg("R", {.ahead = -0.12});
      reach(p, a, lerp(4, -5, lunge) + 5 * wave(u * 2 + 0.1), 0.8 + 0.14 * lunge, 1, {.up = 4 + 3 * lunge, .left = 14 * s * (1 - lunge), .tilt = 7 * wave(u + 0.2)});
      p.jaw(17 + 9 * lunge + 1.5 * wave(t * 12.5));
      wings(p, a, {.spread = 0.34 + 0.1 * lunge, .raise = 30 + 9 * lunge + 2 * wave(t * 5), .sweep = -8, .bend = -4, .pitch = -12});
      p.tail({.up = 12, .left = 5 * wave(u * 2)});
      fan(p, 30);
      p.breathe(u * 3, 1.3);
      p.blink(0.14);
    }, {.marks = {{"lunge", 1.12}}})},
    {"Chase", act("Chase somebody off", "fight", "trot", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 1);
      // flat out, the neck a lance and the wings beating the grass
      p.up -= birdOf(p.skel).slope * 0.7 + 5;
      Gait g = a.gaits["trot"].with({.carry = -0.13, .sway = 0.05, .roll = 7, .bend = 2});
      g.nod = {};
      stride(p, g, u);
      tread(p);
      p.turn("Body", 0, 4 * wave(u + 0.25));
      reach(p, a, -2 + 4 * wave(u * 2), 0.93, 1, {.up = 3 - 3 * wave(u * 2), .left = 6 * wave(u + 0.3)});
      p.jaw(20 + 6 * wave(u * 2));
      Wings w = beat(u * 2 + 0.1, {.up = 24, .down = 20, .fold = 0.5}, 1, 60);
      w.spread = 0.72;
      wings(p, a, w);
      p.tail({.up = 10 + 4 * wave(u * 2)});
      fan(p, 32);
      p.blink(0.1);
    }, {})},
    {"March", act("March", "tricks", "march", true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      Gait g = a.gaits["march"];
      g.nod = {};
      p.up += 9 - birdOf(p.skel).slope * 0.15;
      stride(p, g, u);
      // the leg goes up straight, the web turned to those who look on, and is set down with a smack
      for (const auto& [id, o] : {Foot{'L', 0}, Foot{'R', 0.5}}) {
        const double v = mod(u - o + 1, 1), air = hold(v, g.down, g.down + 0.14, 0.86, 1), high = hold(v, g.down, g.down + 0.2, 0.8, 0.99);
        const Str leg(1, id);
        const LegPose was = p.legs[leg];
        p.leg(leg, {.up = was.up + 0.34 * high, .ahead = was.ahead + 0.5 * high, .curl = -34 * hold(v, g.down + 0.12, g.down + 0.26, 0.88, 0.99) + 22 * hold(v, g.down, g.down + 0.05, g.down + 0.08, g.down + 0.18)});
        toes(p, {.grip = -7 * air}, id);
      }
      neckTo(p, a.L, headOn(p, a, {.up = 0.1 + 0.02 * wave(u * 2), .ahead = -0.03 + 0.03 * wave(u * 2 + 0.2)}, 0.5), {.up = level(a) + 8});
      wings(p, a, {.raise = 4});
      p.tail({.up = 14 + 3 * wave(u * 2), .left = 8 * wave(u)});
      p.blink(0.22);
    }, {})},
  };
}

/** On the water, which is y = 0 (not through `alive`, which lays the toes of a tipped foot flat on a ground that is not there); and the plan's own. */
OwnClips onWater() {
  return {
    {"Swim", act("Swim", "water", 1.4, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      afloat(p, a, u);
      p.turn("Body", 0, 2.4 * wave(u + 0.3));
      paddle(p, a, 'L', u);
      paddle(p, a, 'R', u + 0.5);
      neckTo(p, a.L, headOn(p, a, {.up = -0.03, .ahead = 0.02 + 0.035 * wave(u * 2 + 0.1)}), {.up = level(a) - 1.5 * wave(u * 2 + 0.1)});
      p.tail({.up = 4 + 2 * wave(u * 2), .left = 6 * wave(u + 0.55)});
    }, {.speed = 3.6})},
    {"Float", act("Rest on the water", "water", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      afloat(p, a, u);
      const double row = hold(t, 2.6, 2.9, 3.9, 4.3);
      paddle(p, a, 'L', t * 0.5, 0.25 + 0.5 * row);
      paddle(p, a, 'R', t * 0.5 + 0.5, 0.25);
      p.turn("Body", 0, 5 * wave(u));
      const double left = darts(t, {{0, 0}, {0.7, 24}, {2.1, -16}, {3.6, -34}, {4.9, 6}, {5.6, 0}});
      neckTo(p, a.L, headOn(p, a, {.up = -0.05, .left = left * 0.002}), {.up = level(a), .left = left, .tilt = darts(t, {{0, 0}, {0.7, 9}, {2.1, 0}, {3.6, -10}, {4.9, 0}})});
      p.tail({.up = 4});
      wag(p, t, hold(t, 5, 5.1, 5.6, 5.8));
      p.breathe(u * 2, 0.8);
      p.blink(blinks(t, 0.72, 2.12, 3.62, 5.2));
    }, {})},
    {"Dabble", act("Dabble", "water", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      afloat(p, a, u);
      p.up -= 4;
      paddle(p, a, 'L', u * 3);
      paddle(p, a, 'R', u * 3 + 0.5);
      // the bill runs along the top of the water and sieves it, now to one side and now to the other
      const double s = wave(u), up = hold(t, 2.9, 3.1, 3.4, 3.65), N = headAt(p, {.up = 1}).y - headAt(p).y;
      billTo(p, a, {.y = 0.004 + 0.12 * N * up + 0.004 * wave(t * 4), .ahead = 1.0 * N + 0.05 * N * wave(u * 2) + (a.options["age"] == "young" ? 0.12 : 0.13), .left = 0.3 * N * s, .pitch = 12 - 20 * up, .look = 13 * s, .arch = 0.7});
      p.jaw((5 + 5 * wave(t * 9)) * (1 - 0.4 * up));
      p.tail({.up = 9, .left = 6 * wave(u * 3 + 0.2)});
      p.blink(blinks(t, 0.8, 3.15));
    }, {.speed = 1.2})},
    {"Upend", act("Upend", "water", 5.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // a nod, over it goes, the tail points at the sky and the feet keep it there; and back with a shake
      const double pre = hold(t, 0, 0.3, 0.36, 0.55), k = clamp(keys(t, {{0.35, 0}, {0.95, 1.06}, {1.25, 1}, {4.1, 1}, {4.65, -0.08}, {4.95, 0}}), -0.1, 1.1);
      const double down = keys(t, {{0.3, 0}, {0.8, 1}, {4.15, 1}, {4.6, 0}}), sway = k * wave(t * 0.62), dig = k * wave(t * 1.45);
      afloat(p, a, t / 2.8);
      const double lvl = p.up;
      p.up += 5 * pre - (80 + 6 * dig + lvl) * k;
      p.y += (0.05 + 0.015 * dig) * k / a.L;
      p.z -= 0.05 * k / a.L;
      p.roll += 5 * sway;
      p.turn("Body", 0, 9 * sway);
      for (const auto& [id, o] : {Foot{'L', 0}, Foot{'R', 0.5}}) {
        const double s = wave(t * 2.3 + o), q = clamp(k, 0, 1);
        const auto m = [&](double x, double y, double z) { return lerp(x, y, q) + s * z; };
        under(p, a, id, {m(38, -24, 10), m(-45, -96, 14), m(10, -66, 32), m(66, -34, 40)}, 0.06 + 0.2 * q);
        toes(p, {.grip = -5, .shut = 0.35 - 0.35 * s}, id);
      }
      neckTo(p, a.L, headOn(p, a, {.up = 0.12 * pre, .ahead = -0.05 * pre}), {.up = level(a)}, 1 - smoothstep(0, 0.3, down));
      reach(p, a, lerp(20, -84 + 14 * dig, down), 0.95, smoothstep(0, 0.35, down), {.up = -76 * down, .left = 26 * sway});
      p.jaw((6 + 6 * wave(t * 7)) * k);
      wag(p, t, 0.55 * hold(t, 1.3, 1.5, 1.9, 2.1) + 0.55 * hold(t, 2.9, 3.0, 3.4, 3.6) + hold(t, 4.75, 4.85, 5.25, 5.5));
      p.tail({.up = 8 * k});
      const double shake = hold(t, 4.7, 4.8, 5.05, 5.25) * wave(t * 7);
      p.head({.left = 9 * shake, .tilt = 22 * shake});
      p.neck({.tilt = 12 * shake});
      p.blink(max(0.6 * clamp(down, 0, 1), hold(t, 4.65, 4.72, 5.1, 5.25)));
    }, {.into = "Float", .marks = {{"under", 0.75}, {"up", 4.55}}})},
    {"Busk", act("Raise its wings like sails", "water", 2.6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      afloat(p, a, u);
      // both feet at once: it comes on in surges, the neck laid back between the wings
      const double push = 0.5 + 0.5 * wave(u * 2 - 0.1), w = 0.5 + 0.5 * wave(u * 2 + 0.12);
      const bool far = a.options["kind"] == "swan";
      p.up += 4 + 3 * push;
      p.z += 0.06 * wave(u * 2 + 0.2);
      p.y += 0.02 * push;
      paddle(p, a, 'L', u * 2);
      paddle(p, a, 'R', u * 2 + 0.06);
      neckTo(p, a.L, headOn(p, a, {.up = far ? -0.3 : -0.16, .ahead = (far ? -0.17 : -0.1) + 0.05 * w}), {.up = level(a) - (far ? 16 : 8), .left = 7 * wave(u)});
      // (the folded wing turned up about the shoulder: its tip stands over the back)
      wings(p, a, {.spread = 0.07, .raise = 60 + 9 * w, .pitch = 38 + 5 * w});
      p.tail({.up = 12 + 3 * w});
      fan(p, 16);
      p.breathe(u * 2, 1);
      p.jaw(3 * hold(t, 1, 1.1, 1.3, 1.5));
      p.blink(0.12 + blinks(t, 1.9));
    }, {.speed = 3.4})},
    {"RearUp", act("Rear up and flap", "water", 2.9, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const BirdInfo& info = birdOf(p.skel);
      const auto& b = info.ways.beat;
      const double k = hold(t, 0.2, 0.55, 1.65, 2.1), dip = hold(t, 0, 0.18, 0.2, 0.42) + 0.8 * hold(t, 1.95, 2.12, 2.16, 2.4), n = max(0, t - 0.4) * min(b.rate, 4.2);
      afloat(p, a, t / 2.9);
      p.up += (54 - info.slope * 0.3) * k - 5 * dip;
      p.y += (0.13 * k - 0.02 * dip + 0.012 * k * wave(n)) / a.L;
      paddle(p, a, 'L', t * 2.6);
      paddle(p, a, 'R', t * 2.6 + 0.5);
      neckTo(p, a.L, headOn(p, a, {.up = 0.12 * k, .ahead = -0.1 * k}, 1).add(Vec3(0, 0.02 * k, 0)), {.up = level(a) + 9 * k});
      Wings f = beat(n, b, 0.95, 86);
      const Wings s = settle(p, t - 2.05);
      f.raise = f.raise * k + s.raise;
      f.spread = 0.96 * k + s.spread;
      wings(p, a, f);
      fan(p, 26 * k);
      wag(p, t, hold(t, 2.15, 2.25, 2.65, 2.85));
      p.blink(blinks(t, 2.05));
    }, {.into = "Float"})},
    {"Patter", act("Run over the water", "water", 0.62, true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 1);
      // two beats of the wings to a stride, the feet slap the water by turns
      const BirdInfo& info = birdOf(p.skel);
      const auto& b = info.ways.beat;
      p.through = true;
      p.up += 17 - info.slope;
      p.y += (-0.02 + 0.014 * wave(u * 2 + 0.3)) / a.L;
      p.roll += 4 * wave(u + 0.25);
      for (const auto& [id, o] : {Foot{'L', 0}, Foot{'R', 0.5}}) {
        const double v = mod(u + o, 1);
        const bool down = v < 0.45;
        const double e = down ? v / 0.45 : 1 - smoothstep(0, 1, (v - 0.45) / 0.55), up = down ? 0 : sin((PI * (v - 0.45)) / 0.55);
        under(p, a, id, {lerp(62, 2, e) + 18 * up, lerp(-6, -40, e) - 34 * up, lerp(30, -32, e) + 24 * up, lerp(104, 52, e) - 30 * up}, 0.05);
        toes(p, {.grip = 22 * up - 5, .shut = 0.6 * up}, id);
      }
      reach(p, a, 26 + 3 * wave(u * 2), 0.93, 1, {.up = 4 - 3 * wave(u * 2)});
      Wings w = beat(u * 2, {.up = b.up, .down = b.down * 0.7, .fold = b.fold}, 1, 96);
      w.spread = 1;
      wings(p, a, w);
      p.tail({.up = 4});
      fan(p, 26);
    }, {.speed = 9})},
    {"SplashLand", act("Come down on the water", "water", 2.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // the feet ahead like two skis, the wings against the air, the breast into the wave it makes, and all of it put away
      const BirdInfo& info = birdOf(p.skel);
      const Kind kind = kindOf(a.options);
      const double sit = ramp(t, 0.75, 1.35), ski = 1 - ramp(t, 0.85, 1.3), shut = 1 - ramp(t, 1.25, 1.6), dip = hold(t, 1.05, 1.28, 1.34, 1.75);
      p.through = true;
      const double from = 0.17 + (kind == Kind::young ? 0.2 : 0.42) * (1 - ramp(t, 0, 0.62));
      afloat(p, a, t / 2.4);
      p.y = lerp((from + draft(kind) - p.skel.at[0].y) / a.L, p.y, sit) - (0.022 * dip) / a.L;
      p.up += lerp(34, 0, sit) - 6 * dip - info.slope * 0.1 * (1 - sit);
      for (const auto& [id, o] : {Foot{'L', 0}, Foot{'R', 0.4}}) {
        const double w = wave(t * 1.4 + o), j = 5 * wave(t * 7 + o) * hold(t, 0.45, 0.6, 0.9, 1.1);
        const auto m = [&](double x, double y) { return lerp(y, x + j, ski); };
        under(p, a, id, {m(74, 38 + 8 * w), m(24, -44 - 8 * w), m(62, 14 + 34 * w), m(122, 66 + 34 * w)}, 0.1);
      }
      toes(p, {.grip = -7 * ski});
      Wings f = beat(t / 0.26, info.ways.beat, 0.75, 88);
      const Wings s = settle(p, t - 1.6);
      f.raise = f.raise * shut + s.raise;
      f.spread = shut + s.spread;
      f.sweep = 20 * shut;
      wings(p, a, f);
      fan(p, 40 * shut);
      neckTo(p, a.L, headOn(p, a, {.up = -0.06 * dip, .ahead = 0.14 * ski}), {.up = level(a) - 8 * ski});
      wag(p, t, hold(t, 1.65, 1.75, 2.1, 2.3));
      p.blink(blinks(t, 1.3));
    }, {.into = "Float", .marks = {{"touch", 0.62}}})},
    // the plan's own, with room under it for so big a foot
    {"Stretch", more("Stretch", [](APose& p, double t) {
      // (the leg by where its foot is, not by its bones: held up well as the toes come round under it)
      const double k = hold(t, 0.15, 0.9, 1.4, 1.9), b = smoothstep(0.35, 1, k), l = smoothstep(0, 0.4, k), mid = 4 * b * (1 - b);
      toes(p, {.grip = -200 * b * (1 - b) + 8 * b}, 'L');
      p.y += 0.12 * mid;
      p.legs["L"].free = 0;
      p.leg("L", {.out = 0.18 * b, .up = 0.62 * l + 0.22 * mid - 0.02 * b, .ahead = -0.95 * b + 0.05 * mid, .flat = 1, .tip = 26 * l * (1 - b) + 146 * b, .curl = 0});
      toes(p, {.grip = 46 * mid}, 'L');
    })},
    {"TakeOff", more("TakeOff", [](APose& p, double t) { p.y += 0.3 * hold(t, 0.42, 0.6, 0.75, 1.12); })},
    {"Land", more("Land", [](APose& p, double t) { p.y += 0.62 * hold(t, 0, 0.16, 0.36, 0.6) + 0.15 * hold(t, 0.06, 0.2, 0.3, 0.5), toes(p, {.grip = -17 * hold(t, 0.06, 0.2, 0.52, 0.66)}); })},
    {"Die", more("Die", [](APose& p, double t) { p.y += 0.22 * hold(t, 0.4, 0.62, 0.78, 1.05); })},
    // (a flat foot is no use on a branch, and they beat their wings from the pond to the south)
    {"Perch", std::nullopt},
    {"Soar", std::nullopt},
  };
}
OwnClips clips() { OwnClips all = alive(onLand()); all.take(onWater()); return all; }

// ---- its colours -----------------------------------------------------------------------------------------------------------------------------------
/** Where a place is on the head, in head sizes from its joint. */
V3 onHead(const Spot& p, const Bird& m) { return {abs(p.x) / m.hs, (p.y - m.q.head[0]) / m.hs, (p.z - m.q.head[1]) / m.hs}; }
/** What is not feathered in the round: the head and the neck, in short velvet, and what is under the feathers. */
void paintSkin(Spot& p, const RGBs& c, const Traits& t) {
  const Bird& m = birdOf(t);
  const Str &pat = t.pattern, &face = t.options["face"];
  const bool neck = p.part == "neck", head = p.part == "head" || p.on == "lid";
  const auto [x, y, z] = onHead(p, m);
  if (p.part == "trunk") p.set(p.s < 0.27 ? c["breast"] : p.ny > 0.4 ? c["back"] : pat == "drake" && p.s > 0.84 ? c["dark"] : c["coat"]);
  else p.set(p.part == "thigh" ? c["coat"] : c["head"]);
  if (!neck && !head) return void(p.tone(0.9));
  const BirdJoints& e = m.B.joints;
  const double ey = e.eye[1] - e.head[0], ez = e.eye[2] - e.head[1];
  if (pat == "drake") {
    if (neck && p.s < 0.3) p.set(c["breast"]);
    else if (neck && p.s < 0.42) p.set(c["ring"]);
    else p.mix(c["sheen"], 0.55 * edge(cloud(p.x, p.y, p.z, 0.07, 3) + 0.25 * (z < 0.02 ? 1 : 0) - 0.2 * (y > 0.05 ? 1 : 0), 0.62, 0.12));
  } else if (pat == "scalloped") {
    // a dark cap and a dark line through the eye
    p.mix(c["dark"], 0.6 * edge(noise(p.x, p.y, p.z, 0.013, 5), 0.62, 0.1));
    if (head || (neck && p.s > 0.8)) p.mix(c["dark"], 0.85 * max(edge(y, ey + 0.026 - (z - ez) * 0.12, 0.008), (1 - edge(abs(y - ey + 0.004 + (z - ez) * 0.12), 0.0085, 0.005)) * edge(x, 0.02, 0.01)));
  } else if (pat == "mandarin") {
    if (neck && p.s < 0.34) p.set(c["breast"]);
    else {
      // orange whiskers over the neck, a white sweep round the eye to the nape, a green and copper cap
      p.set(c["ring"]);
      const double sweep = hypot((y - ey + 0.002) / 0.033, (z - ez + 0.026) / 0.062), cap = edge(y, ey + 0.026 + max(0, ez - z) * 0.1 - max(0, z - ez - 0.008) * 1.5, 0.006);
      if (head) p.mix(c["head"], 1 - edge(sweep, 1, 0.08)).mix(c["crest"], cap).mix(c["sheen"], cap * edge(z, ez + 0.01, 0.01));
      if (neck) p.mix(c["light"], 0.35 * edge(noise(p.x, p.y * 0.3, p.z, 0.02, 2), 0.6, 0.1));
    }
  } else if (pat == "darkneck") {
    if (neck) p.mix(c["breast"], 1 - edge(p.s, 0.23 + 0.012 * sin(p.round * 0.09), 0.012));
    // the strap: from behind the eye down under the chin
    const double strap = hypot((z - ez + 0.017) / lerp(0.03, 0.019, clamp((y + 0.02) / 0.06, 0, 1)), (y - 0.012) / 0.046);
    if (head || (neck && p.s > 0.75)) p.mix(c["light"], 1 - edge(strap, 1, 0.09));
  } else if (pat == "pied") {
    if (neck) p.mix(c["light"], patches(p, 0.09, 0.42, t.seed, 0.03));
    p.mix(c["light"], head ? 0.9 * patches(p, 0.05, 0.3, t.seed + 3, 0.03) : 0);
  } else if (pat == "edged") {
    if (m.kind == Kind::duck && neck) p.mix(c["ring"], 1 - edge(p.s, 0.62 + 0.03 * sin(p.round * 0.04), 0.014)).mix(c["breast"], 1 - edge(p.s, 0.2, 0.012));
    else if (neck) p.mix(c["dark"], 0.16 * edge(noise(p.x, p.y, p.z, 0.03, 4), 0.55, 0.1));
  }
  if (face == "warts" && hypot((y - 0.045) / 0.052, (z - 0.075) / 0.06) < 1) {
    p.set(c["face"]).tone(0.82 + 0.34 * max(0, 1 - cells(p.x, p.y, p.z, 0.021 * m.hs, 3).d * 1.6));
    if (p.on.empty()) p.on = "skin";
  }
  // a swan's bare face, black from the bill to the eye
  if (m.kind == Kind::swan) {
    const V2 at = m.bill.of(p);
    const double f = at[0] / m.hs, up = at[1] / m.hs, far = clamp((f + 0.05) / 0.05, 0, 1);
    p.mix(face == "knob" ? c["beakMark"] : c["beak"], edge(f, -0.05, 0.005) * (1 - edge(abs(up - 0.018), lerp(0.001, 0.023, far), 0.004)));
  }
  if (p.on == "lid") p.tone(0.86);
}
/** The down of the young. */
void paintDown(Spot& p, const RGBs& c, const Traits& t) {
  const Bird& m = birdOf(t);
  const auto [x, y, z] = onHead(p, m);
  const BirdJoints& e = m.B.joints;
  const double ey = e.eye[1] - e.head[0], ez = e.eye[2] - e.head[1];
  const bool head = p.part == "head" || p.on == "lid";
  p.set(head || p.part == "neck" ? c["head"] : c["coat"]);
  if (!head) p.mix(c["breast"], 0.9 * p.under(-8, 34));
  if (t.pattern == "plain") { if (!head) p.mix(c["back"], 0.7 * edge(p.ny, 0.35, 0.3)); return; }
  // a wild duck's: a dark back with four yellow spots, a cap, and a line through the eye
  if (p.part == "trunk") {
    p.mix(c["back"], edge(p.ny + 0.14 * noise(p.x, p.y, p.z, 0.05, 2) - 1.4 * max(0, p.nz - 0.1), 0.2, 0.08));
    for (const double at : {0.045, -0.17}) p.mix(c["light"], 1 - edge(hypot(abs(p.x) - 0.105, (p.z - at) * 0.9), 0.042, 0.015));
  }
  if (p.part == "neck") p.mix(c["back"], edge(p.round, 40, 14) * (p.nz < 0.1 ? 1 : 0));
  if (head) p.mix(c["back"], max(edge(y, ey + 0.046 - (z - ez) * 0.1, 0.012), (1 - edge(abs(y - ey + 0.002), 0.012, 0.006)) * edge(x, 0.03, 0.01) * (z > ez ? 0.9 : 1)));
}
void paintBill(Spot& p, const RGBs& c, const Traits& t) {
  const Bird& m = birdOf(t);
  const Bill& o = m.bill;
  const V2 at = o.of(p);
  const double f = at[0] / o.len, h = max(1e-4, o.h(clamp(f, 0, 1))), v = (at[1] - o.lip(clamp(f, 0, 1))) / h;
  const RGB& mark = c["beakMark"];
  p.set(c["beak"]);
  if (m.kind == Kind::swan) {
    // orange between black: the root, the edges and the slits of the nose; a black swan has a white bar instead
    if (t.options["face"] == "knob") p.mix(mark, max(1 - edge(f, 0.1 + 0.1 * max(0, v), 0.03), 1 - edge(v, 0.12, 0.08)));
    else p.mix(mark, edge(f, 0.7, 0.03) * (1 - edge(f, 0.8, 0.03)) * edge(v, 0.0, 0.05));
  } else if (t.pattern == "scalloped") p.mix(mark, 0.85 * edge(v, 0.42 + 0.3 * noise(p.x, p.y, p.z, 0.02, 2), 0.1) * edge(f, 0.16, 0.05) * (1 - edge(f, 0.74, 0.08)));
  else if (t.pattern == "pied") p.mix(mark, max(1 - edge(f, 0.17, 0.04), edge(f, 0.5, 0.05) * (1 - edge(f, 0.72, 0.05))));
  else if (t.pattern != "plain" && t.pattern != "mandarin" && m.kind == Kind::duck) p.mix(mark, 0.35 * edge(v, 0.6, 0.12) * (1 - edge(f, 0.62, 0.2)));
  // (a darker edge where it lies on the lower one, and a light along its back)
  p.tone(1 - 0.2 * (1 - edge(abs(v), 0.16, 0.12))).tone(v < -0.1 ? 0.86 : 1);
}
/** Ahead of the wings along the trunk (a feather on the flank of a long-legged one may count itself to the first rows). */
bool onBreast(const Spot& p, const Traits& t) {
  const BirdJoints& q = birdOf(t).q;
  const YZ b = q.body, c = q.chest;
  const double y = c[0] - b[0], z = c[1] - b[1];
  return ((p.y - b[0]) * y + (p.z - b[1]) * z) / (y * y + z * z) > 0.35;
}
/** One feather's colours. */
void plume(Spot& p, const Barb& b, const RGBs& c, const Traits& t) {
  const Str& pat = t.pattern;
  const Kind kind = birdOf(t).kind;
  const std::string_view k = b.kind;
  const double u = abs(b.u), v = b.v;
  const bool under = k == "undertail" || k == "uppertail";
  const bool small = k == "body" || k == "collar" || k == "covert" || k == "lesser" || k == "fluff" || k == "under" || k == "crest" || under;
  const double rim = small ? max(edge(u, 0.65, 0.06), edge(v, 0.83, 0.04)) : max(edge(u, 0.76, 0.12), edge(v, 0.93, 0.05)), tip = edge(v, 0.83, 0.04);
  const bool shaft = u < 0.05, onWing = k == "covert" || k == "lesser" || k == "wing" || k == "tertial", body = k == "body" || k == "collar" || k == "fluff", tail = k == "tail" || under, up = p.ny > 0.42;
  const RGB &light = c["light"], &dark = c["dark"], &back = c["back"], &coat = c["coat"];
  p.set(coat);
  if (kind == Kind::young) return void(p.set(pat == "plain" ? c["wing"] : back).tone(1 - 0.16 * edge(u, 0.85, 0.1)));
  if (body) {
    if (k == "collar" || (b.i < 0.3 && onBreast(p, t))) p.set(c["breast"]);
    else if (k != "fluff" && up) p.set(back);
  }
  if (onWing) p.set(c["wing"]);
  if (tail) p.set(c["tail"]);
  if (k == "primary") p.set(c["primary"]);
  if (k == "under") p.set(light).mix(c["wing"], 0.35);
  if (k == "crest") p.set(c["crest"]);
  if (k == "whisker") return void(p.set(c["ring"]).mix(light, 0.45 * edge(v, 0.5, 0.5) * mod(floor(b.i * 5), 2)).tone(shaft ? 0.8 : 1));
  if (k == "curl") return void(p.set(pat == "plain" ? c["tail"] : dark).tone(shaft ? 1.3 : 1 - 0.2 * rim));
  if (k == "ruffle") return void(p.set(back).mix(light, 0.5 * edge(v, 0.8, 0.12) + 0.35 * edge(u, 0.75, 0.1)).tone(shaft ? 0.8 : 1));
  if (k == "sail") return void(p.set(c["sail"]).mix(light, 0.8 * edge(v, 0.86, 0.04)).mix(dark, edge(v, 0.93, 0.03) + 0.8 * edge(-b.u, 0.8, 0.1)).tone(shaft ? 0.7 : 1));
  if (k == "secondary") {
    p.set(c["wing"]);
    // the mirror: a bar of light on the wing, shut in between black and white
    if (kind == Kind::duck) p.mix(light, 0.95 * edge(v, 0.36, 0.03)).mix(dark, 0.95 * edge(v, 0.44, 0.03)).mix(c["mirror"], edge(v, 0.5, 0.03)).mix(dark, 0.95 * edge(v, 0.84, 0.03)).mix(light, edge(v, 0.93, 0.03));
    else p.mix(c["mirror"], 0.8 * edge(v, 0.3, 0.3)).mix(light, 0.75 * edge(v, 0.945, 0.03));
    if (shaft) p.tone(1.2);
    return;
  }
  const bool plain = pat == "plain" || pat == "mandarin" || pat == "pied" || pat == "drake";
  if (pat == "drake") {
    if (tail) p.set(k == "tail" ? c["tail"] : dark);
    if (k == "body" && b.i > 0.8) p.set(dark);
    // (the light flank is drawn over with waves finer than a pen can follow)
    else if (body && b.i >= 0.3 && !up) p.tone(1 - 0.09 * (v > 0.3 && v < 0.66 ? 1 : 0));
  } else if (pat == "scalloped") {
    // a dark leaf in every feather
    if (small) p.set(light).mix(coat, 0.35).mix(up || onWing ? back : coat, 1 - rim).mix(dark, 0.85 * (1 - edge(u + (v > 0.7 ? 0.4 : 0), 0.5, 0.2)) * edge(v, 0.25, 0.1));
    else p.mix(light, 0.7 * rim).mix(dark, k == "tail" ? 0.6 * edge(cos(v * 26), 0.2, 0.3) : 0);
  } else if (pat == "edged" || pat == "darkneck") {
    if (small || k == "tertial") p.mix(dark, 0.38 * edge(v, 0.45, 0.2) * (1 - tip)).mix(light, (k == "collar" || b.i < 0.2 ? 0.3 : 0.7) * max(tip, 0.45 * rim));
    // white under the tail, and a white band round it
    if (body && b.i > 0.84 && !up && kind == Kind::goose) p.set(light).tone(1 - 0.1 * rim);
    if (kind == Kind::goose && under) p.set(light).tone(1 - 0.12 * rim);
    if (k == "tail") p.mix(light, 0.9 * edge(v, 0.93, 0.04)).mix(dark, kind == Kind::goose && pat == "edged" ? 0.7 * edge(v, 0.3, 0.1) * (1 - edge(v, 0.86, 0.04)) : 0);
  } else if (pat == "mandarin") {
    // purple breast, two white bars and two black, golden flanks, a white belly
    if (body && p.ny < -0.45) p.set(light);
    else if (body && !up) {
      p.set(b.i < 0.24 ? c["breast"] : coat);
      if (b.i >= 0.24 && b.i < 0.42) p.set(toInt((b.i - 0.24) / 0.045) % 2 ? dark : light);
      if (b.i > 0.72 && v > 0.5) p.set(v > 0.8 ? dark : light);
    }
    if (k == "collar") p.set(c["breast"]);
    if (k == "primary") p.mix(light, 0.8 * edge(u, 0.8, 0.1));
  } else if (pat == "pied") {
    if (body && !up) p.mix(light, b.i < 0.45 ? patches(p, 0.16, 0.5, t.seed, 0.01) : 0);
    if (k == "lesser" || (k == "covert" && b.i < 0.6 && b.i > 0.3)) p.set(light);
    else if (onWing || up) p.mix(c["sheen"], 0.45 * (1 - rim) * edge(v, 0.3, 0.2));
  }
  if (plain) p.tone(1 - (coat[0] > 0.85 ? (onWing ? 0.2 : 0.12) : 0.22) * rim * (k == "collar" ? 0.7 : 1));
  if (k == "primary") p.tone(1 - 0.18 * rim);
  if (shaft && !body) p.tone(p.c[0] > 0.8 ? 0.9 : 1.22);
}
void paint(Spot& p, const RGBs& c, const Traits& t) {
  if ((p.part == "shank" || p.part == "toe") && p.on.empty()) { scales(p, c["legs"], c["scale"]); p.on = "skin"; return; }
  if (p.on == "bill") return paintBill(p, c, t);
  if (const Barb* b = barb(p)) return plume(p, *b, c, t);
  if (birdOf(t).kind == Kind::young) return paintDown(p, c, t);
  paintSkin(p, c, t);
}

// ---- the body --------------------------------------------------------------------------------------------------------------------------------------
Skel skeleton(const Traits& t) {
  const Bird& m = birdOf(t);
  return bird(m.q, {.bob = 0.06, .waddle = by(m.kind, 3.8, 2.6, 3, 3.8), .legs = "behind", .neck = 1, .open = {.arm = -14, .fore = 26, .hand = -24, .quills = {-98, -94, -84, -66, -36}}, .beat = {.up = 52, .down = 40, .fold = 0.6, .rate = by(m.kind, 6, 3.6, 2.6, 6)}, .fan = 26});
}

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const Bird& m = birdOf(k.traits);
  const Build& B = m.B;
  const Kind kind = m.kind;
  const double w = k.b("bulk"), deep = 0.45 + 0.55 * w, L = k.b("length"), hs = m.hs;
  const TrunkFrame T = trunk(k);
  const auto h = k.local("Head", hs);
  const List<Str>& names = k.skel.roles.neck;
  const List<V3> n = mapped(names, [&](const Str& b) { return k.j(b); });
  const V3 tr = k.j("Tail1"), chest = k.j("Chest");
  f.cell = kind == Kind::young ? 0.0135 : 0.0125;
  List<TubeKey> keys;
  for (const auto& [z, y, s, u, d] : B.trunk) keys.push_back({T(0, y * deep, z * L), {s * w, u * (0.6 + 0.4 * w), d * deep}});
  keys.push_back({{0, tr[1] - 0.006, tr[2] + 0.004}, B.stern});
  f.tube({.part = "trunk", .bones = {"Chest", "Body", "Hips"}, .keys = keys, .k = 0.05});
  const double thick = 0.75 + 0.25 * w;
  keys = {{{0, lerp(n[0][1], chest[1], 0.35), lerp(n[0][2], chest[2], 0.3)}, B.neck[0] * thick}};
  for (size_t i = 0; i < n.size(); i++) keys.push_back({n[i], B.neck[i + 1] * (i ? 0.5 + 0.5 * thick : thick)});
  keys.push_back({h(0, kind == Kind::swan ? -0.002 : 0.008, 0.012), B.neck.back() * hs * 0.92});
  f.tube({.part = "neck", .bones = listOf<Str>("Chest", names, "Head"), .keys = keys, .k = 0.045});
  const auto ball = [&](const Five& b, double kk, double turn) { f.ball({.part = "head", .bone = "Head", .at = h(0, b[0], b[1]), .r = {b[2] * hs, b[3] * hs, b[4] * hs}, .k = kk * hs, .turn = {turn, 0, 0}}); };
  ball(B.skull, 0.03, kind == Kind::swan ? 26 : 6);
  ball(B.cheek, 0.028, kind == Kind::swan ? 34 : 10);
  // a brow over the eye, that gives it its look
  const V3 e = k.j("LeftEye");
  const double r = B.eye * hs;
  if (kind != Kind::young) f.both([&] { f.ball({.part = "head", .bone = "Head", .at = {e[0] * 0.86, e[1] + r * 0.98, e[2] - r * 0.1}, .r = {r * 0.55, r * 0.42, r * 1.25}, .k = r * 0.9, .turn = {8, 0, 0}}); });
  if (k.opt("face") == "warts") {
    // bare lumpy skin from the bill back past the eye
    const V3 c = h(0, 0.045, 0.075);
    f.relief([=](double x, double y, double z) {
      const double d = hypot((y - c[1]) / 0.052, (z - c[2]) / 0.06) / hs;
      return d > 1.15 || abs(x) < 0.006 ? 0 : (1 - smoothstep(0.75, 1.1, d)) * (0.002 + 0.008 * max(0, 1 - cells(x, y, z, 0.021 * hs, 3).d * 2.1)) * hs;
    }, 0.011 * hs);
  }
  if (kind == Kind::goose && k.traits.pattern != "darkneck") {
    // the feathers of a goose's neck lie in slanting furrows
    const Curve c = curve(listOf<V3>(n, k.j("Head")));
    const double y0 = n[0][1], y1 = k.j("Head")[1];
    f.relief([=](double x, double y, double z) {
      const double v = (y - y0) / (y1 - y0);
      if (v < 0.02 || v > 1) return 0.0;
      const double a = atan2(x, z - c(v).z);
      return -0.0042 * (0.5 + 0.5 * cos(abs(a) * 11 + v * 16)) * smoothstep(0.02, 0.16, v) * (1 - smoothstep(0.84, 1, v));
    }, 0.001);
  }
  legs(k, {.thigh = {B.thigh[0] * (0.6 + 0.4 * w), B.thigh[1]}, .drum = V2{B.shank * 1.6, B.shank * 1.8}, .shank = B.shank, .toe = B.toe});
  f.finer('y', h(0, -0.04, 0)[1], h(0, 0.12, 0)[1], by(kind, 1.6, 1.6, 1.9, 1.3));
}

/** A folded wing is no board: what `draw` puts into the coat is bent in over the back and round the stern, as the trunk under it goes. */
template <class F> void hug(Kit& k, double w, F draw) {
  Sink& s = k.sink("coat");
  const int from = s.count();
  const Build& B = birdOf(k.traits).B;
  const V3 at = k.j("Body");
  const double L = k.b("length"), a = (birdOf(k.skel).slope * PI) / 180, C = cos(a), S = sin(a), wide = B.trunk[2][2] * w, high = B.trunk[2][3];
  const auto g = [&](double y, double z) {
    const double u = (y - at[1]) * C - (z - at[2]) * S, v = ((z - at[2]) * C + (y - at[1]) * S) / L;
    return wide * (0.52 * smoothstep(-0.02, -0.38, v) + 0.24 * smoothstep(0.05, 0.17, v) + 0.42 * smoothstep(0.1 * high, 1.35 * high, u));
  };
  draw();
  for (int i = from * 3; i < s.count() * 3; i += 3) {
    const double x = s.pos[i], y = s.pos[i + 1], z = s.pos[i + 2], v = g(y, z), e = 0.004;
    const int sg = x > 0 ? 1 : -1;
    const Vec3 n = Vec3(s.nor[i], s.nor[i + 1] + (sg * s.nor[i] * (g(y + e, z) - v)) / e, s.nor[i + 2] + (sg * s.nor[i] * (g(y, z + e) - v)) / e).normalize();
    s.pos[i] = x - sg * v;
    n.toArray(s.nor, i);
  }
}

// ---- what only some have --------------------------------------------------------------------------------------------------------------------------
/** The last feathers of a black swan's wings, each curled up at its end: a frill over the whole back. */
void ruffles(Kit& k) {
  const TrunkFrame T = trunk(k);
  const double L = k.b("length"), w = k.b("bulk");
  for (int i = 0; i < 7; i++) for (int j = 0; j < 6; j++) {
    const double z = lerp(0.0, -0.27, double(i) / 6) * L, x = (j - 2.5 + (i % 2 ? 0.25 : -0.25)) * 0.04 * w * (1 - 0.05 * i);
    const V3 on = T(0, 0, z);
    const Opt<Vec3> p = k.flesh.hit({x, on[1], on[2]}, {0, 1, 0}, 1, true);
    if (!p) continue;
    const Vec3 n = k.flesh.normal(p->x, p->y, p->z);
    const int v = (i * 5 + j * 3) % 7;
    const double l = 0.082 + 0.004 * v, side = sign(x) * 0.3 + (v - 3) * 0.05;
    const Vec3 B = Vec3(side, 0, -1).addScaledVector(n, Vec3(side, 0, -1).dot(n) * -1).normalize();
    const auto q = [&](double b, double u) { return p->clone().addScaledVector(B, b * l).addScaledVector(n, 0.036 + u * l); };
    feather(k, "ruffle", {.line = {q(0, 0), q(0.42, 0.12), q(0.78, 0.36), q(0.86, 0.66), q(0.62, 0.8)}, .out = n, .wide = 0.0155, .tip = 0.5, .cup = 0.18, .skin = k.skinAt(*p), .i = double(i) / 6, .flat = 0.6});
  }
}
/** The curled feathers over a drake's tail. */
void curls(Kit& k, double tl) {
  const Vec3 a = v3(k.j("Tail1"));
  const YZ end = birdOf(k.skel).joints.tail[1];
  const Vec3 d = Vec3(0, end[0], end[1]).sub(a).normalize();
  Vec3 up(0, -d.z, d.y);
  const Skin skin = k.on("Tail1");
  if (up.y < 0) up.negate();
  for (const auto& [s, R, from, i] : {V4{1, 0.036, 0.32, 0}, V4{-1, 0.03, 0.2, 1}, V4{1, 0.026, 0.08, 0.5}}) {
    const Vec3 root = a.clone().addScaledVector(d, tl * from).addScaledVector(up, 0.024).add(Vec3(s * 0.012, 0, 0));
    Pts pts{root};
    for (int j = 0; j <= 9; j++) {
      const double q = lerp(-0.35, 3.9, double(j) / 9), r = R * lerp(1.25, 0.72, double(j) / 9);
      pts.push_back(root.clone().addScaledVector(d, tl * 0.2 + sin(q) * r * 1.15).addScaledVector(up, R * 1.3 - cos(q) * r).add(Vec3(s * 0.008 * (double(j) / 9), 0, 0)));
    }
    feather(k, "curl", {.line = pts, .out = {s * 0.25, 0.3, 1}, .wide = 0.0135, .tip = 0.35, .cup = 0.2, .fine = 3, .skin = skin, .i = i});
  }
}
/** Two orange sails that stand up from the wings of a mandarin. */
void sails(Kit& k) {
  k.sides([&](int s, const Str& side) {
    const Vec3 e = v3(k.j(side + "Forearm")), a = v3(k.j(side + "Arm")), root = a.clone().lerp(e, 0.72).add(Vec3(-s * 0.012, 0.018, 0)), out(s, 0.1, 0.15);
    const Skin skin = k.on(side + "Arm");
    const List<Vec3> pts = mapped(List<V3>{{0, 0, 0}, {0.004, 0.035, -0.035}, {0.002, 0.082, -0.058}, {-0.004, 0.128, -0.06}, {-0.012, 0.165, -0.038}}, [&](const V3& p) { return Vec3(root.clone().add(Vec3(p[0] * s, p[1], p[2]))); });
    feather(k, "sail", {.line = pts, .out = out, .wide = 0.044, .tip = 0.5, .cup = 0.12, .fine = 2, .skin = skin, .i = 0});
    feather(k, "sail", {.line = mapped(pts, [&](const Vec3& p, int i) { return Vec3(p.clone().add(Vec3(-s * 0.006, -0.012 * i * 0.4, -0.022 - 0.004 * i))); }), .out = out, .wide = 0.034, .tip = 0.5, .cup = 0.12, .fine = 2, .skin = skin, .i = 1});
  });
}
/** A mandarin's mane: long feathers back from the crown, and orange whiskers down over the cheeks. */
void mane(Kit& k, const Kit::Local& h, double hs) {
  const Skin H = k.on("Head"), W = k.skel.skin({{"Head", 0.65}, {k.skel.roles.neck.back(), 0.35}});
  for (int i = 0; i < 15; i++) {
    const double t = double(i) / 14, x = ((i % 3) - 1) * 0.016, l = (0.115 - 0.03 * t) * hs;
    const Vec3 root = v3(h(x, 0.09 - 0.045 * t * t, 0.045 - 0.075 * t));
    feather(k, "crest", {.line = {root, root.clone().add(Vec3(x * 0.3, 0.012 * hs * (1 - t), -l * 0.5)), root.clone().add(Vec3(x * 0.6, -0.024 * hs, -l))}, .out = {x * 22, 1, -0.15}, .wide = 0.017 * hs, .tip = 0.55, .cup = 0.3, .fine = 0, .skin = t > 0.6 ? W : H, .i = t, .flat = 0.4});
  }
  k.sides([&](int s) {
    for (int r = 0; r < 3; r++) for (int i = 0; i < 6; i++) {
      const double t = double(i) / 5, l = (0.062 + 0.02 * t) * hs;
      const Onto root = k.flesh.onto(h(0.05 * s, 0.022 - 0.02 * r - 0.012 * t, 0.056 - 0.07 * t - 0.008 * r));
      feather(k, "whisker", {.line = {root.p, root.p.clone().addScaledVector(root.n, 0.009).add(Vec3(0, -l * 0.45, -l * 0.4)), root.p.clone().addScaledVector(root.n, 0.012).add(Vec3(0, -l * 0.95, -l * 0.72))}, .out = root.n, .wide = 0.0085 * hs, .tip = 0.9, .cup = 0.15, .fine = 4, .skin = W, .i = t, .flat = 0.5});
    }
  });
}
/** The knob on the bill: round and black over a swan's, a lump over a farm goose's. */
void knob(Kit& k, const Bird& m) {
  const Bill& o = m.bill;
  const Skin H = k.on("Head");
  const double r = o.high;
  if (m.kind == Kind::swan) k.bead("knob", o.p(0.02, 0, o.h(0) * 1.02), {r * 0.52, r * 0.62, r * 0.66}, H, {.rows = 10, .cols = 14});
  else k.bead("knob", o.p(0.0, 0, o.h(0) * 0.98), {o.wide * 0.72, r * 0.5, r * 0.62}, H, {.rows = 10, .cols = 14, .turn = {-18, 0, 0}});
}

void parts(Kit& k) {
  const Bird& m = birdOf(k.traits);
  const Build& B = m.B;
  const Kind kind = m.kind;
  const bool young = kind == Kind::young;
  const double hs = m.hs, L = k.b("length"), w = k.b("bulk"), wl = k.b("wings"), r = B.eye * hs;
  const auto h = k.local("Head", hs);
  const TrunkFrame T = trunk(k);
  const List<Str>& names = k.skel.roles.neck;
  const V3 n0 = k.j(names[0]), eye = k.j("LeftEye");
  k.eye({.at = eye, .r = r, .dir = {1, 0.04, young ? 0.55 : 0.42}, .iris = young ? 0.98 : 0.9, .pupil = young ? 0.8 : 0.56, .lid = by(kind, 15, 20, 15, 10), .slant = by(kind, 2, 12, 16, 2), .rim = kind == Kind::swan ? 0.2 : 0.28, .glint = young ? 0.3 : 0.26});
  bill(k, m.bill);
  Five wide;
  for (int i = 0; i < 5; i++) wide[i] = B.wing[i] * wl;
  if (young) {
    const double front = m.bill.at[2] - 0.01, brow = h(0, 0.04, 0)[1];
    k.shag([](const ShagAt& q) { return q.part == "trunk" || (q.part == "neck" && q.s < 0.9) ? 1 : q.part == "thigh" ? 0.8 : 0; },
      {.len = 0.046, .wide = 0.0155, .thick = 0.6, .droop = 0.12, .gap = 0.0275, .rise = 0.38, .way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.2, -0.45, -0.9); }, .vary = 0.8});
    k.shag([=](const ShagAt& q) { return q.part == "head" && hypot(abs(q.x) - eye[0], q.y - eye[1], q.z - eye[2]) > r * 1.55 && q.z < front ? 1 : 0; },
      {.len = 0.036, .wide = 0.0125, .thick = 0.6, .droop = 0.12, .gap = 0.025, .rise = 0.3, .way = [=](const Vec3& p, const Vec3& n) { return Vec3(n.x * 0.2, p.y < brow ? -0.6 : 0, -0.9); }, .vary = 0.8});
    wing(k, {.primaries = 6, .secondaries = 6, .tertials = 2, .long_ = wide, .wide = 0.02, .coverts = 2, .thick = 0.022, .off = 0.016});
    tailFan(k, {.n = 7, .len = B.tail * k.b("tail"), .wide = 0.016, .open = 26, .tent = 10, .coverts = 1});
  } else {
    const double g = by(kind, 0.049, 0.05, 0.058, 0), low = k.j("LeftShin")[1];
    plumage(k, {.line = {T(0, 0.01, 0.31 * L), T(0, 0, 0.2 * L), T(0, 0, 0.05 * L), T(0, 0, -0.1 * L), T(0, 0.015, -0.22 * L), k.j("Tail1")}, .gap = g, .len = g * 2, .wide = g * 0.7, .rise = 0.13, .where = [&](const PlumageAt& q) {
      return q.part == "head" ? 0 : q.part == "neck" ? (q.p.y > n0[1] + 0.012 ? 0 : 0.55) : (q.p.y < low ? 0.85 : 1) * lerp(0.62, 1.06, smoothstep(0.02, 0.3, q.s));
    }});
    // from the breast into the neck they get smaller and smaller
    const V3 nl = k.j(names.size() > 1 ? names[1] : "Head");
    plumage(k, {.line = {{0, lerp(n0[1], nl[1], 0.55), lerp(n0[2], nl[2], 0.55)}, n0, {0, n0[1] - 0.045, n0[2] - 0.03}}, .gap = g * 0.48, .len = g * 0.95, .wide = g * 0.33, .kind = "collar", .rise = 0.1, .way = [](const Vec3&, const Vec3& q) { return V3{q.x * 0.3, -1, -0.35}; }, .fine = 0});
    tufts(k, "fluff", [](const ShagAt& q) { return q.part == "thigh" && q.s > 0.12 ? (q.s > 0.86 ? 0.65 : 1) : 0; }, {.gap = 0.034, .len = 0.066, .wide = 0.022, .rise = 0.18, .way = [](const Vec3&, const Vec3& q) { return V3{q.x * 0.2, -1, -0.4}; }});
    hug(k, w, [&] { wing(k, {.primaries = 10, .secondaries = kind == Kind::swan ? 13 : 11, .long_ = wide, .wide = kind == Kind::swan ? 0.036 : 0.031, .tip = kind == Kind::duck ? 0.5 : 0.35, .coverts = 3, .thick = 0.02, .camber = 0.09, .off = 0.012 + 0.01 * (w - 1)}); });
    const double tl = B.tail * k.b("tail");
    tailFan(k, {.n = 12, .len = [=](double t) { return tl * (1.12 - 0.34 * t * t); }, .wide = 0.026 * (0.8 + 0.2 * k.b("tail")), .open = 20, .tent = 14, .tip = 0.25, .droop = 0.02, .coverts = 2});
    if (k.opt("tail") == "curls") curls(k, tl);
    if (k.opt("sails") == "sails") sails(k);
    if (k.opt("sails") == "ruffles") ruffles(k);
    if (k.opt("crest") == "pompon") globe(k, h(0, 0.082, 0.002), 0.05 * hs, 0.016 * hs);
    if (k.opt("crest") == "mane") mane(k, h, hs);
    if (k.opt("face") == "knob") knob(k, m);
    claws(k, 0.017, 0.0052);
  }
  webs(k, 0.93, 0.005);
  places(k, young ? V2{0.034, 0.03} : V2{0.018, 0.012});
  const V3 body = k.j("Body");
  // how deep it lies in the water, for its clips and for a game
  k.anchor("water", {.bone = "Body", .at = {0, body[1] - draft(kind), body[2]}, .r = B.trunk[2][2] * w});
}

// ---- what it wears ---------------------------------------------------------------------------------------------------------------------------------
/** `n` points of something that goes round, by their angle. */
template <class F> List<Vec3> circle(int n, F at) { return filled(n, [&](int i) { return Vec3(at((double(i) / n) * TAU)); }); }
/** Four corners, and the four rods of a frame between them. */
constexpr V2 CORNERS[]{{-1, -1}, {1, -1}, {1, 1}, {-1, 1}};
template <class F> void frame(Kit& k, std::string_view channel, double r, const Skin& s, F corner) {
  const List<Vec3> e = mapped(CORNERS, [&](const V2& c) { return Vec3(corner(c[0], c[1])); });
  for (int i = 0; i < 4; i++) k.cord(channel, {e[i], e[i].clone().lerp(e[(i + 1) % 4], 0.5), e[(i + 1) % 4]}, r, s, {.cols = 6});
}

/** One end of a scarf down over the breast: a band that lies on it, striped across, with a fringe. */
void scarfEnd(Kit& k, const Vec3& from, const Vec3& way, double len, double w, double t, std::string_view main, std::string_view other) {
  constexpr int n = 12;
  List<Vec3> pts, nor;
  const Vec3 d = way.clone().normalize();
  for (int i = 0; i <= n; i++) {
    const Onto on = k.flesh.onto(from.clone().addScaledVector(d, (len * i) / n), true);
    pts.push_back(on.p.clone().addScaledVector(on.n, t * (0.9 + 0.5 * (double(i) / n))));
    nor.push_back(on.n);
  }
  pts[0].lerp(from, 0.8);
  const Curve c = curve(pts);
  const auto out = [&](double f) -> const Vec3& { return nor[static_cast<int>(round(f * n))]; };
  const auto side = [&](double f) { return Vec3(Vec3().crossVectors(c(min(1, f + 0.05)).sub(c(max(0, f - 0.05))), out(f)).normalize()); };
  const auto W = [&](double f) { return w * (0.62 + 0.38 * smoothstep(0, 0.35, f)); };
  const auto piece = [&](std::string_view channel, double a, double b, double thick) {
    const int m = static_cast<int>(max(3, round((b - a) * 16)));
    for (const int g : {1, -1}) sheet(k.sink(channel), m, 6, [&](double u, double v, Vec3& p) {
      const double f = lerp(a, b, v), e = u * 2 - 1;
      p = c(f).addScaledVector(side(f), e * W(f)).addScaledVector(out(f), g * thick * sqrt(max(0, 1 - pow(e, 4))) + 0.12 * w * cos(e * 5 + f * 6));
    }, k.trunkAt, out((a + b) / 2).clone().multiplyScalar(g));
  };
  piece(main, 0, 1, t * 0.5);
  for (const V2& f : {V2{0.34, 0.45}, V2{0.58, 0.69}, V2{0.82, 0.93}}) piece(other, f[0], f[1], t * 0.62);
  const Vec3 e = c(1), x = side(1), dn = c(1).sub(c(0.93)).normalize();
  const Skin sk = k.trunkAt(e);
  for (int i = -3; i <= 3; i++) k.lock(e.clone().addScaledVector(x, (double(i) / 3) * W(1) * 0.86), dn.clone().addScaledVector(x, i * 0.06), {.len = w * 0.95, .wide = w * 0.15, .thick = 0.8, .skin = sk, .points = 3, .sink = Str(i % 2 ? other : main)});
}

void sailor(Kit& k) {
  const Hat P = hatOn(k, 0.86, {.up = -0.2, .tilt = -5, .roll = -13});
  const double r = P.r;
  // a crown of eight gores, a little sunk in the middle, and the brim stiff with stitching
  lathe(k.sink("canvas"), {{1.0, -0.05}, {1.04, 0.3}, {1.0, 0.66}, {0.84, 0.92}, {0.5, 1.03}, {0.18, 1.0}, {0.001, 0.98}}, P.m, P.s, {.cols = k.n(40), .warp = [](Vec3& p, double q) {
    const double g = pow(abs(cos(q * 4)), 0.4);
    if (p.y > 0.5) p.y -= 0.05 * (1 - g);
    p.x *= 0.97 + 0.03 * g, p.z *= 0.97 + 0.03 * g;
  }});
  lathe(k.sink("canvas"), {{1.02, -0.02}, {1.12, -0.08}, {1.2, 0.02}, {1.3, 0.52}, {1.29, 0.58}, {1.23, 0.57}, {1.12, 0.12}, {1.03, 0.06}}, P.m, P.s, {.cols = k.n(40), .warp = [](Vec3& p, double q) { if (p.y > 0.3) p.y += 0.035 * sin(q * 3 + 1) + 0.03 * sin(q * 2); }});
  for (const double h : {0.12, 0.27, 0.42}) sweep(k.sink("thread"), hoop(P, 1.2 + 0.2 * h + 0.012, h, 48), r * 0.012, P.s, {.closed = true, .cols = 5});
  k.bead("canvas", P(0, 1.0, 0), {r * 0.12, r * 0.07, r * 0.12}, P.s, {.rows = 6, .cols = 10});
  // the anchor, on the side that is up
  const auto on = [&](double x, double y) { const double q = 0.62 + x * 0.8, R = 1.27 + 0.2 * (0.28 + y); return P(sin(q) * R, 0.28 + y, cos(q) * R); };
  const double w = r * 0.032;
  k.cord("thread", {on(0, 0.15), on(0, 0), on(0, -0.17)}, w, P.s, {.cols = 6});
  k.cord("thread", {on(-0.09, 0.09), on(0, 0.095), on(0.09, 0.09)}, w, P.s, {.cols = 6});
  k.cord("thread", {on(-0.17, -0.02), on(-0.12, -0.14), on(0, -0.19), on(0.12, -0.14), on(0.17, -0.02)}, w, P.s, {.cols = 6});
  sweep(k.sink("thread"), circle(10, [&](double a) { return on(cos(a) * 0.045, 0.2 + sin(a) * 0.045); }), w * 0.7, P.s, {.closed = true, .cols = 5});
}

void rainhat(Kit& k) {
  const Hat P = hatOn(k, 0.92, {.up = -0.24, .tilt = -3});
  const double r = P.r;
  const Skin& s = P.s;
  const auto droop = [](Vec3& p, double q) {
    const double e = hypot(p.x, p.z);
    if (e < 1.06) return;
    const double f = (e - 1.05) / 0.55, b = 0.5 - 0.5 * sin(q), l = 1.05 + (e - 1.05) * (0.78 + 1.0 * b * b), u = l / e;
    p.x *= u * (1 - 0.1 * b);
    p.z *= u;
    p.y -= f * f * 0.2 + f * (0.1 + 0.42 * b * b) - 0.17 * f * pow(1 - b, 2) - 0.05 * sin(q * 3 + 0.5) * f;
  };
  lathe(k.sink("oilskin"), {{1.6, 0.0}, {1.62, 0.035}, {1.45, 0.06}, {1.05, 0.08}, {1.02, 0.3}, {0.95, 0.62}, {0.72, 0.9}, {0.36, 1.03}, {0.001, 1.06}}, P.m, s, {.cols = k.n(44), .warp = [&](Vec3& p, double q) {
    droop(p, q);
    if (p.y > 0.2 && hypot(p.x, p.z) < 1.04) { const double g = 0.965 + 0.035 * abs(sin(q * 3)); p.x *= g, p.z *= g; }
  }});
  lathe(k.sink("lining"), {{1.6, 0.0}, {1.3, 0.02}, {1.04, 0.03}, {0.96, 0.3}}, P.m, s, {.cols = k.n(44), .warp = droop, .flip = true});
  // taped seams over the crown and two rows of stitching round the brim
  for (int i = 0; i < 6; i++) {
    const double q = (double(i) / 6) * TAU;
    k.cord("oilskin", mapped(List<V2>{{1.03, 0.1}, {1.02, 0.32}, {0.95, 0.63}, {0.7, 0.93}, {0.36, 1.05}, {0.05, 1.08}}, [&](const V2& e) { return P(sin(q) * e[0], e[1], cos(q) * e[0]); }), Girth(r * 0.02, r * 0.055), s, {.cols = 6, .up = Vec3(cos(q), 0, -sin(q))});
  }
  for (const double e : {1.24, 1.44}) sweep(k.sink("strap"), circle(48, [&](double q) { Vec3 p(cos(q) * e, 0.075, sin(q) * e); droop(p, q); return P(p.x, p.y, p.z); }), r * 0.011, s, {.closed = true, .cols = 5});
  sweep(k.sink("oilskin"), hoop(P, 1.05, 0.1), r * 0.05, s, {.closed = true, .cols = 7});
  k.bead("oilskin", P(0, 1.08, 0), {r * 0.13, r * 0.08, r * 0.13}, s, {.rows = 6, .cols = 10});
  k.sides([&](int g) { k.bead("metal", P(1.05 * g, 0.03, 0.05), {r * 0.05, r * 0.09, r * 0.09}, s, {.rows = 6, .cols = 9}); });
  chinStrap(k, "strap", P(1.02, 0.0, 0.05), r * 0.05, "metal");
}

void topper(Kit& k) {
  const Hat P = hatOn(k, 0.8, {.up = -0.16, .tilt = -6, .roll = 7});
  const double r = P.r;
  const Skin& s = P.s;
  const auto curl = [](Vec3& p) { const double e = hypot(p.x, p.z); if (e > 1.05) p.y += (e - 1.05) * (0.75 * pow(p.x / e, 2) - 0.22 * pow(p.z / e, 2)); };
  lathe(k.sink("silk"), {{1.0, 0.0}, {1.3, 0.0}, {1.58, 0.01}, {1.62, 0.05}, {1.58, 0.09}, {1.3, 0.08}, {1.03, 0.09}, {0.99, 0.2}, {0.96, 0.9}, {1.03, 1.55}, {1.1, 1.86}, {1.09, 1.92}, {1.02, 1.94}, {0.6, 1.92}, {0.001, 1.92}}, P.m, s, {.cols = k.n(36), .warp = curl});
  lathe(k.sink("ribbon"), {{1.0, 0.1}, {1.045, 0.12}, {1.02, 0.5}, {0.97, 0.52}}, P.m, s, {.cols = k.n(36)});
  // the rose, in the ribbon on one side
  const Vec3 at = P(0.88, 0.42, 0.62), n = at.clone().sub(P(0, 0.42, 0)).normalize(), x = Vec3(0, 1, 0).cross(n).normalize(), y = Vec3().crossVectors(n, x);
  for (const auto& [many, R, len, up] : {V4{6, 0.13, 0.24, 0.35}, V4{5, 0.07, 0.2, 0.9}, V4{3, 0.02, 0.15, 2}}) for (int i = 0; i < many; i++) {
    const double q = (i / many) * TAU + R * 9;
    const Vec3 d = x.clone().multiplyScalar(cos(q)).addScaledVector(y, sin(q));
    k.lock(at.clone().addScaledVector(d, r * R * 0.5).addScaledVector(n, r * 0.05), d.clone().addScaledVector(n, up), {.len = r * len, .wide = r * 0.12, .thick = 0.35, .droop = -0.1, .flat = n.clone().cross(d), .skin = s, .sink = "rose", .belly = 0.65});
  }
  for (const double q : {0.5, 2.6, 4.4}) {
    const Vec3 d = x.clone().multiplyScalar(cos(q)).addScaledVector(y, sin(q));
    k.lock(at.clone().addScaledVector(d, r * 0.1), d.clone().addScaledVector(n, 0.12), {.len = r * 0.34, .wide = r * 0.1, .thick = 0.3, .flat = n.clone().cross(d), .skin = s, .sink = "leaf"});
  }
}

void crown(Kit& k) {
  const Hat P = hatOn(k, 0.84, {.ahead = 0.06, .up = -0.1, .tilt = -8});
  const double r = P.r;
  const Skin& s = P.s;
  constexpr int n = 7;
  for (const V2& e : {V2{0.02, 0.055}, V2{0.2, 0.035}}) sweep(k.sink("silver"), hoop(P, 1.02 + e[0] * 0.16, e[0], 42), r * e[1], s, {.closed = true, .cols = 7});
  for (int i = 0; i < n; i++) {
    const double q = (double(i) / n) * TAU, tall = lerp(0.62, 1.05, 0.5 + 0.5 * cos(q)), W = 0.23, o = PI / n;
    const auto C = [&](double dq, double y, double off = 0) { const double R = 1.03 + 0.17 * y + off; return P(sin(q + dq) * R, y, cos(q + dq) * R); };
    // a leaf bent out at its tip, two tendrils beside it, and a pearl on top
    for (const int g : {1, -1}) sheet(k.sink("silver"), 9, 6, [&](double u, double v, Vec3& out) {
      const double a = u * 2 - 1;
      out = C(a * W * sin(PI * pow(v, 0.8)) * 0.9 + 0.0001 * a, 0.16 + v * tall, 0.12 * v * v + (g > 0 ? 0.03 : -0.01) * (1 - a * a) + 0.035 * pow(1 - abs(a), 3));
    }, [&] { return s; }, C(0, 0.4).sub(P(0, 0.4, 0)).multiplyScalar(g));
    k.bead("pearl", C(0, 0.2 + tall, 0.13), r * 0.075, s, {.rows = 6, .cols = 9});
    for (const int g : {1, -1}) k.cord("silver", {C(o, 0.18), C(o + g * 0.04, 0.42), C(o + g * 0.13, 0.5), C(o + g * 0.14, 0.39), C(o + g * 0.08, 0.38)}, r * 0.028, s, {.cols = 6});
    k.bead("stone", C(o, 0.11, 0.03), {r * 0.07, r * 0.07, r * 0.07}, s, {.rows = 6, .cols = 9});
  }
}

void monocle(Kit& k) {
  const Vec3 e = v3(k.j("LeftEye")), out = k.flesh.normal(e.x + 0.02, e.y, e.z).normalize();
  const Skin s = k.on("Head");
  const double q = k.need("hat").r * 0.44;
  const Vec3 hi = k.flesh.hit({0, e.y, e.z}, {out.x, 0, out.z}, 1).value_or(e), c = e.clone().addScaledVector(out, max(0, hi.clone().sub(e).dot(out)) + q * 0.42);
  const Vec3 x = Vec3(0, 1, 0).cross(out).normalize(), y = Vec3().crossVectors(out, x);
  const auto at = [&](double a, double r, double f = 0) { return Vec3(c.clone().addScaledVector(x, cos(a) * r).addScaledVector(y, sin(a) * r).addScaledVector(out, f)); };
  sweep(k.sink("gold"), circle(28, [&](double a) { return at(a, q); }), q * 0.12, s, {.closed = true, .cols = 8});
  // (a pane would hide what the eye does behind it: only the light on it is there)
  for (const V3& g : {V3{1.9, 2.75, 0.075}, V3{2.92, 3.1, 0.06}}) sheet(k.sink("glint"), 2, 10, [&](double u, double v, Vec3& o) { o = at(lerp(g[0], g[1], u), q * (0.8 + (v - 0.5) * 2 * g[2] * pow(sin(PI * u), 0.6)), q * 0.2); }, [&] { return s; }, out);
  // the rim it is held by, and the chain down to the neck
  const Vec3 low = at(-1.9, q * 1.1);
  const NeckRing n = neckRing(k, k.opt("kind") == "swan" ? 0.68 : 0.3);
  const Vec3 end = k.flesh.hit(n.at, {0.9, 0, 0.35}, 1).value_or(n.at);
  k.bead("gold", low, q * 0.14, s, {.rows = 5, .cols = 8});
  const Curve p = curve({low, low.clone().lerp(end, 0.35).add(Vec3(q * 0.5, -q * 0.5, q * 0.1)), low.clone().lerp(end, 0.75).add(Vec3(q * 0.55, -q * 0.5, q * 0.2)), end.clone().addScaledVector(out, q * 0.12)});
  const double len = low.distanceTo(end);
  const int m = static_cast<int>(round(clamp(len / (q * 0.2), 8, 40)));
  const Skin b = k.skinAt(end);
  const auto mix = [&](double f) { const double w = smoothstep(0.1, 0.95, f); Skin z{}; for (size_t i = 0; i < z.size(); i++) z[i] = float(s[i] * (1 - w) + b[i] * w); return z; };
  for (int i = 0; i <= m; i++) {
    const double f = double(i) / m, l = (len / m) * 0.78;
    const Vec3 a = p(max(0, f - 0.02)), d = p(min(1, f + 0.02)).sub(a).normalize(), g = Vec3(i % 2, 0, 1 - (i % 2)).cross(d).normalize(), z = p(f);
    sweep(k.sink("gold"), circle(8, [&](double j) { return z.clone().addScaledVector(d, cos(j) * l).addScaledVector(g, sin(j) * l * 0.55); }), q * 0.035, mix(f), {.closed = true, .cols = 4});
  }
  k.bead("gold", p(1), q * 0.16, b, {.rows = 5, .cols = 8});
}

void bowAndBell(Kit& k) {
  const bool young = k.opt("age") == "young";
  const NeckRing a = neckRing(k, young ? 0.55 : k.opt("kind") == "swan" ? 0.22 : 0.3);
  const double t = a.r * 0.08, b = a.r * 0.24;
  const List<RingPoint> out = k.strap("ribbon", a.at, a.ahead, {.wide = a.r * 0.42, .thick = t, .skin = k.skinAt});
  const RingPoint& q = out[static_cast<int>(round(out.size() * 0.5))];
  const Skin s = k.skinAt(q.p);
  const Vec3 n = q.n.clone().add(Vec3(0, 0.15, 0)).normalize(), c = q.p.clone().addScaledVector(q.n, t * 0.4);
  ribbon(k, "ribbon", c, n, a.r * (young ? 0.82 : 1.15), s, 1.0);
  const Vec3 w = c.clone().addScaledVector(n, a.r * 0.3).add(Vec3(0, -a.r * 0.5, 0));
  lathe(k.sink("bell"), turned({{0.001, 1.0}, {0.4, 0.95}, {0.62, 0.6}, {0.7, 0.1}, {0.92, -0.3}, {1.0, -0.42}, {0.9, -0.46}, {0.6, -0.3}}), Mat4().makeScale(b, b, b).setPosition(w), s, {.cols = 16});
  k.bead("bell", w.clone().add(Vec3(0, -b * 0.5, 0)), b * 0.26, s, {.rows = 6, .cols = 8});
  sweep(k.sink("bell"), circle(10, [&](double i) { return w.clone().add(Vec3(cos(i) * b * 0.26, b * (1.15 + 0.26 * sin(i)), 0)); }), b * 0.08, s, {.closed = true, .cols = 5});
}

void scarf(Kit& k) {
  const bool young = k.opt("age") != "grown";
  const NeckRing a = neckRing(k, young ? 0.62 : k.opt("kind") == "swan" ? 0.16 : 0.26);
  const double r = a.r * (young ? 0.8 : 1), t = r * 0.17;
  const auto lean = [&](double d) { return Vec3(a.ahead.clone().add(Vec3(0, 0, d)).normalize()); };
  MeshBuilder* const fur = k.fur;
  // (the feathers are laid flat once, not for each of its twenty pieces)
  k.fur = nullptr;
  // two turns that cross, striped as they go round
  // (a ring begins at its top; on a neck that stands upright that may be the front)
  const auto turn = [&](const Vec3& at, const Vec3& n, double off, double w) {
    const List<RingPoint> o = k.ring(at, n, 2);
    const int front = o[0].n.z > o[1].n.z ? 0 : 4;
    List<RingPoint> out;
    for (int i = 0; i < 10; i++) {
      List<RingPoint> e = k.strap(i % 2 ? "stripe" : "wool", at, n, {.wide = w * (i % 2 ? 0.97 : 1), .thick = t * (i % 2 ? 0.95 : 1), .off = off, .cols = 40, .arc = i % 2 ? V2{i * 36.0 + 9, i * 36.0 + 27} : V2{i * 36.0 - 10, i * 36.0 + 46}, .round = true, .skin = k.skinAt});
      if (i == front) out = std::move(e);
    }
    return out;
  };
  List<Vec3> rings;
  for (const V2& o : {V2{-0.24, 0.2}, V2{0.14, -0.2}}) for (const RingPoint& e : k.ring(a.at.clone().addScaledVector(a.ahead, r * o[0]), lean(o[1]), 28)) for (const double f : {-0.22, 0.22}) rings.push_back(e.p.clone().addScaledVector(a.ahead, r * f));
  turn(a.at.clone().addScaledVector(a.ahead, -r * 0.24), lean(0.2), 0.004, r * 0.6);
  const List<RingPoint> e = turn(a.at.clone().addScaledVector(a.ahead, r * 0.14), lean(-0.2), 0.004 + t * 0.3, r * 0.56);
  const RingPoint& q = e[static_cast<int>(round(e.size() * 0.5))];
  const Skin sk = k.skinAt(q.p);
  const Vec3 kn = q.p.clone().addScaledVector(q.n, t * 0.15).add(Vec3(0, -r * 0.18, 0));
  scarfEnd(k, kn, {0.1, -1, 0.05}, r * 1.85, r * 0.36, t * 0.7, "wool", "stripe");
  scarfEnd(k, kn, {0.62, -1, -0.12}, r * 1.45, r * 0.34, t * 0.9, "wool", "stripe");
  k.bead("wool", kn, {r * 0.3, r * 0.3, r * 0.24}, sk, {.rows = 9, .cols = 14, .warp = [](Vec3& p) { p.x *= 1 - 0.12 * cos(p.y * 9); }});
  k.fur = fur;
  k.press(rings, max(r * 0.36, 0.02));
}

void daisies(Kit& k) {
  const NeckRing a = neckRing(k, k.opt("age") != "grown" ? 0.45 : k.opt("kind") == "swan" ? 0.1 : 0.16);
  const Vec3 n = a.ahead.clone().add(Vec3(0, 0.1, -0.5)).normalize();
  const int count = k.opt("kind") == "swan" ? 9 : 11;
  const List<RingPoint> q = k.ring(a.at.clone().addScaledVector(a.ahead, -a.r * 0.1), n, count * 4, a.r * 0.1);
  const double size = a.r * 0.34;
  sweep(k.sink("stalk"), mapped(q, [&](const RingPoint& e, int i) { return Vec3(e.p.clone().addScaledVector(n, sin(i * 1.9) * a.r * 0.05)); }), a.r * 0.045, [&](const Vec3& p) { return k.skinAt(p); }, {.closed = true, .cols = 6});
  k.press(mapped(q, [](const RingPoint& e) { return e.p; }), size * 0.9);
  for (int i = 0; i < count; i++) {
    const RingPoint& e = q[i * 4 + 2];
    const Skin s = k.skinAt(e.p);
    const Vec3 z = e.n.clone().add(Vec3(0, 0.25, 0)).normalize(), x = n.clone().cross(z).normalize(), y = Vec3().crossVectors(z, x), c = e.p.clone().addScaledVector(e.n, a.r * 0.09).addScaledVector(n, (i % 2 ? 1 : -1) * a.r * 0.07);
    const double m = size * (0.86 + 0.24 * mod(i * 0.618, 1));
    for (int j = 0; j < 11; j++) {
      const double w = (double(j) / 11) * TAU + i;
      const Vec3 d = x.clone().multiplyScalar(cos(w)).addScaledVector(y, sin(w));
      k.lock(c.clone().addScaledVector(d, m * 0.1), d.clone().addScaledVector(z, 0.16 + 0.1 * (j % 2)), {.len = m * 0.92, .wide = m * 0.17, .thick = 0.34, .droop = 0.06, .flat = z.clone().cross(d), .skin = s, .sink = "petal", .belly = 0.72});
    }
    k.bead("middle", c.clone().addScaledVector(z, m * 0.1), {m * 0.27, m * 0.27, m * 0.27}, s, {.rows = 6, .cols = 10});
    k.lock(e.p, x.clone().addScaledVector(z, 0.2), {.len = m * 0.8, .wide = m * 0.14, .thick = 0.4, .skin = s, .sink = "stalk"});
  }
}

void lifering(Kit& k) {
  // round the breast before the wings, on a slant, and as round as a ring has to be
  const TrunkFrame T = trunk(k);
  const double L = k.b("length");
  const bool young = birdOf(k.traits).kind == Kind::young;
  const Vec3 n(0, 0.52, 0.86), c = v3(T(0, young ? 0.04 : 0.03, (young ? 0.1 : 0.17) * L)), up = Vec3(0, 1, 0).addScaledVector(n, -n.y).normalize(), x(1, 0, 0);
  double wide = -INF, hi = -INF, lo = INF;
  for (const RingPoint& e : k.ring(c, n, 48)) {
    const Vec3 d = e.p - c;
    wide = max(wide, abs(d.dot(x))), hi = max(hi, d.dot(up)), lo = min(lo, d.dot(up));
  }
  const double t = wide * 0.3, H = (hi - lo) / 2 + t * 0.72, W = wide + t * 0.72;
  const Vec3 mid = c.clone().addScaledVector(up, (hi + lo) / 2);
  const Skin s = k.on("Chest");
  const auto at = [&](double a, double R = 1) { return Vec3(mid.clone().addScaledVector(up, cos(a) * H * R).addScaledVector(x, sin(a) * W * R)); };
  const auto out = [&](double a) { return Vec3(up.clone().multiplyScalar(cos(a) * W).addScaledVector(x, sin(a) * H).normalize()); };
  sweep(k.sink("ring"), circle(56, [&](double a) { return at(a); }), t, s, {.closed = true, .cols = 14});
  k.press(circle(56, [&](double a) { return at(a, 0.82); }), t * 1.15);
  const double bands[]{0.25 * PI, 0.75 * PI, 1.25 * PI, 1.75 * PI};
  for (const double b : bands) {
    const List<Vec3> arc = filled(9, [&](int i) { return at(b + (double(i) / 8 - 0.5) * 0.42); });
    sweep(k.sink("band"), arc, t * 1.045, s, {.cols = 14, .caps = true});
    for (const int e : {0, 8}) {
      const Vec3 d = arc[min(8, e + 1)].clone().sub(arc[max(0, e - 1)]).normalize(), o = out(b), y = Vec3().crossVectors(d, o);
      sweep(k.sink("rope"), circle(16, [&](double a) { return arc[e].clone().addScaledVector(o, cos(a) * t * 1.07).addScaledVector(y, sin(a) * t * 1.07); }), t * 0.07, s, {.closed = true, .cols = 5});
    }
  }
  // the rope hangs in slack loops from band to band
  List<Vec3> rope;
  for (const double b : bands) for (int j = 0; j < 10; j++) {
    const double f = double(j) / 10, a = b + f * PI * 0.5;
    const bool over = out(a).y > 0.4;
    rope.push_back(at(a).addScaledVector(out(a), t * (1.13 + (over ? -0.02 : 0.24) * sin(PI * f))).addScaledVector(n, t * (over ? -0.5 : 0.3) * sin(PI * f)));
  }
  for (const double o : {0.0, PI}) sweep(k.sink("rope"), mapped(rope, [&](const Vec3& p, int i) { return Vec3(p.clone().addScaledVector(out(bands[0] + (double(i) / 40) * TAU), cos(i * 1.7 + o) * t * 0.045).addScaledVector(n, sin(i * 1.7 + o) * t * 0.045)); }), t * 0.075, s, {.closed = true, .cols = 6});
}

void satchel(Kit& k) {
  const Anchor& g = k.need("girth");
  const TrunkFrame T = trunk(k);
  const bool young = birdOf(k.traits).kind == Kind::young;
  const double L = k.b("length"), q = ((birdOf(k.skel).slope - 4) * PI) / 180, r = g.r * (young ? 0.62 : 0.5);
  const Opt<Vec3> hit = k.flesh.hit(T(0, 0, (young ? -0.03 : -0.02) * L), {0, 1, 0}, 1, true);
  const Vec3 top = hit ? *hit : k.need("saddle").at, U(0, cos(q), -sin(q)), Z(0, sin(q), cos(q)), X(1, 0, 0), c = top.clone().addScaledVector(U, r * 0.2);
  const Skin s = k.on("Body");
  const auto same = [&] { return s; };
  const auto P = [&](double x, double y, double z) { return Vec3(c.clone().add(Vec3(x * r, 0, 0)).addScaledVector(U, y * r).addScaledVector(Z, z * r)); };
  // a soft box, fuller at the bottom, lying on the back with its flap behind
  const auto body = [&](double u, double h) {
    const double a = u * TAU, e = pow(abs(cos(a)), 0.5) * sign(cos(a)), f = pow(abs(sin(a)), 0.5) * sign(sin(a)), w = 1.12 - 0.1 * h + 0.05 * sin(h * 3);
    return P(e * w, h * 1.0, f * 0.82 * (1.02 - 0.12 * h));
  };
  sheet(k.sink("leather"), 8, 40, [&](double u, double v, Vec3& o) { o = body(u, v); }, same, [&](const Vec3& p) { return p - P(0, 0.5, 0); }, true);
  for (const V2& e : {V2{0.0, 0.09}, V2{0.97, 0.07}}) sweep(k.sink("strap"), filled(40, [&](int i) { return body(double(i) / 40, e[0]); }), r * e[1], s, {.closed = true, .cols = 7});
  // the flap over it, with a stitched edge and two straps
  const auto flap = [&](double u, double v, double l) {
    const double a = u * 2 - 1, over = smoothstep(0, 0.5, v), dn = max(0, v - 0.42) / 0.58, x = a * (1.12 - 0.12 * dn * dn * abs(a)), z = lerp(0.8, -0.84, min(1, v / 0.45)) - 0.1 * smoothstep(0.4, 0.6, v) + 0.02 * dn;
    const double y = 1.0 + 0.12 * sin(PI * min(1, v / 0.45)) - dn * (0.72 - 0.16 * a * a) + 0.02 * over;
    return P(x, y + l * (1 - dn), z - l * smoothstep(0.35, 0.5, v));
  };
  for (const double e : {0.06, 0.0}) sheet(k.sink("leather"), 14, 10, [&](double u, double v, Vec3& o) { o = flap(u, v, e); }, same, [&](const Vec3& p) { return e ? p - P(0, 0.3, 0) : P(0, 0.3, 0) - p; });
  List<Vec3> rim;
  for (int i = 0; i <= 12; i++) rim.push_back(flap(0, 0.2 + (double(i) / 12) * 0.8, 0.03));
  for (int i = 1; i < 12; i++) rim.push_back(flap(double(i) / 12, 1, 0.03));
  for (int i = 12; i >= 0; i--) rim.push_back(flap(1, 0.2 + (double(i) / 12) * 0.8, 0.03));
  sweep(k.sink("strap"), rim, r * 0.045, s, {.cols = 6, .caps = true});
  for (const double u : {0.24, 0.76}) {
    List<Vec3> w = filled(8, [&](int i) { return flap(u, 0.42 + (double(i) / 7) * 0.6, 0.1); });
    w.push_back(w[7].clone().addScaledVector(U, -r * 0.14));
    sweep(k.sink("strap"), w, Girth(r * 0.035, r * 0.1), s, {.cols = 6, .caps = true, .up = Vec3(1, 0, 0).cross(U).normalize()});
    const Vec3 b = w[6];
    frame(k, "brass", r * 0.026, s, [&](double i, double j) { return b.clone().addScaledVector(X, i * r * 0.14).addScaledVector(U, j * r * 0.12).addScaledVector(Z, -r * 0.06); });
    k.cord("brass", {b.clone().addScaledVector(Z, -r * 0.07).addScaledVector(X, -r * 0.13), b.clone().addScaledVector(Z, -r * 0.08).addScaledVector(X, r * 0.02)}, r * 0.02, s, {.cols = 5});
  }
  // letters looking out at the side
  for (const V3& e : {V3{1.02, 0.25, -0.5}, V3{1.0, -0.2, -0.28}}) {
    const double a = e[2];
    const Vec3 ax = Vec3(cos(a), 0, 0).addScaledVector(U, -sin(a)), ay = Vec3(sin(a), 0, 0).addScaledVector(U, cos(a)), o = P(e[0] - 0.25, 0.78, e[1]);
    for (const int g2 : {1, -1}) sheet(k.sink("paper"), 1, 1, [&](double u, double v, Vec3& out) { out = o.clone().addScaledVector(ax, u * r * 0.75).addScaledVector(ay, (v - 0.3) * r * 0.62).addScaledVector(Z, g2 * r * 0.012); }, same, Z.clone().multiplyScalar(g2));
    if (e[1] > 0) k.bead("seal", o.clone().addScaledVector(ax, r * 0.55).addScaledVector(ay, r * 0.12).addScaledVector(Z, r * 0.02), {r * 0.08, r * 0.08, r * 0.03}, s, {.rows = 5, .cols = 9});
  }
  // one strap before the wings, one under the belly behind the legs' feathers
  const Vec3 n = Z.clone().add(Vec3(0, 0.62, 0));
  const double t = r * 0.055, w = r * 0.24;
  const List<RingPoint> f = k.strap("strap", T(0, 0, (young ? 0.09 : 0.155) * L), n, {.wide = w, .thick = t, .off = 0.004});
  const RingPoint& m = f[static_cast<int>(round(f.size() * 0.5))];
  const Vec3 y = Vec3().crossVectors(m.n, X).normalize();
  frame(k, "brass", w * 0.1, k.skinAt(m.p), [&](double i, double j) { return m.p.clone().addScaledVector(m.n, t * 0.4).add(Vec3(i * w * 0.5, 0, 0)).addScaledVector(y, j * w * 0.68); });
  for (const int g2 : {1, -1}) {
    const Vec3 a = f[static_cast<int>(round(f.size() * (g2 > 0 ? 0.07 : 0.93))) % f.size()].p, b = P(0.55 * g2, 0.1, 0.84);
    k.cord("strap", {a, a.clone().lerp(b, 0.5).addScaledVector(U, r * 0.1), b}, Girth(t * 0.7, w * 0.42), k.trunkAt);
  }
}

void boots(Kit& k) {
  const Named<V2>& all = birdOf(k.skel).joints.toes;
  const auto toe = [&](std::string_view n) { const V2* t = all.find(n); return t ? *t : V2{0.1, 0}; };
  k.sides([&](int s, const Str& side) {
    const Vec3 b = v3(k.j(side + "Toe")), h = v3(k.j(side + "Foot"));
    const double len = toe("Mid")[0] + 0.03, heel = 0.036, R0 = 0.034, kIn = abs(tan((toe("In")[1] * PI) / 180)), kOut = abs(tan((toe("Out")[1] * PI) / 180));
    // its outline is the web's, rounded: how far it goes to both sides, and how high it stands there
    const auto wideAt = [&](double z, double e) { return R0 * lerp(1, 0.7, clamp(z / len, 0, 1)) + max(0, z) * e * 0.93; };
    const auto line = [&](double v) {
      const double z = lerp(-heel, len, v), q = pow(max(0, 1 - pow(clamp((v - 0.74) / 0.26, 0, 1), 2.6)), 0.5) * sqrt(clamp(v / 0.1, 0, 1));
      return V4{z, wideAt(z, kIn) * q, wideAt(z, kOut) * q, lerp(0.05, 0.03, smoothstep(0.25, 0.8, v)) * pow(q, 0.8)};
    };
    const auto skin = [&](double x, double z) {
      const double w = smoothstep(0.18, 0.4, z / len), e = smoothstep(0.52, 0.78, z / len), o = clamp((x * s) / max(0.02, z * (x * s > 0 ? kOut : kIn)), -1, 1), mid = 1 - abs(o);
      Named<double> all{{side + "Toe", 1 - w}};
      const auto along = [&](const Str& n, double q) { if (q > 0) all.push_back({side + "Toe" + n, w * q * (1 - e)}), all.push_back({side + "Tip" + n, w * q * e}); };
      along("Mid", mid);
      along(o > 0 ? "Out" : "In", 1 - mid);
      return k.skel.skin(all);
    };
    constexpr int rows = 20, cols = 18;
    Floats P((rows + 1) * cols * 3), H(P.size());
    List<Skin> sk;
    for (int i = 0; i <= rows; i++) {
      const V4 l = line(double(i) / rows);
      for (int j = 0; j < cols; j++) {
        const double q = (double(j) / cols) * TAU, c = cos(q), n = sin(q), wide = c * s > 0 ? l[2] : l[1], px = sign(c) * pow(abs(c), 0.7) * wide;
        const double rib = 1 + 0.16 * cos(clamp(px * s / max(0.01, wide), -1, 1) * TAU) * smoothstep(0.35, 0.8, double(i) / rows), py = 0.008 + (n > 0 ? pow(n, 0.75) * l[3] * rib : 0);
        three::put(P, (i * cols + j) * 3, {b.x + px, py, b.z + l[0]});
        three::put(H, (i * cols + j) * 3, {c, n > 0 ? n : -0.4, i < 2 ? -0.6 : i > rows - 3 ? 0.8 : 0});
        sk.push_back(skin(px, l[0]));
      }
    }
    addGrid(k.sink("rubber"), rows + 1, cols, P, [&](int i, int j) -> const Skin& { return sk[i * cols + j]; }, {.closed = true, .hint = &H});
    const List<Vec3> edge = filled(48, [&](int i) {
      const double f = (double(i) / 48) * 2, v = f < 1 ? f : 2 - f;
      const V4 l = line(clamp(v, 0.012, 0.988));
      return Vec3(b.x + (f < 1 ? l[2] * s : -l[1] * s) * 1.03, 0.0068, b.z + l[0]);
    });
    sweep(k.sink("sole"), edge, Girth(0.0068, 0.0068), [&](const Vec3& p) { return skin(p.x - b.x, p.z - b.z); }, {.closed = true, .cols = 6});
    // the leg of it, wide at the top, with a turned rim
    const Vec3 up = h.clone().sub(b).setLength(1);
    const auto at = [&](double f) { return Vec3(b.clone().add(Vec3(0, 0.014, 0.002)).lerp(h.clone().addScaledVector(up, 0.012), f)); };
    const auto R = [&](double f) { return lerp(R0 + 0.001, 0.045, f) - 0.006 * exp(-pow((f - 0.36) / 0.18, 2)); };
    const auto leg = [&](double f) { const double w = smoothstep(0.02, 0.34, f); return k.skel.skin({{side + "Toe", 1 - w}, {side + "Foot", w}}); };
    sweep(k.sink("rubber"), filled(13, [&](int i) { return at(0.1 + (double(i) / 12) * 0.9); }), [&](double f) { return R(0.1 + f * 0.9); }, [&](const Vec3&, double f) { return leg(0.1 + f * 0.9); }, {.cols = 16, .up = {0, 0, 1}});
    const Vec3 top = at(1), x(1, 0, 0), y = Vec3().crossVectors(up, x).normalize();
    const auto rim = [&](const Vec3& c, double r) { return circle(24, [&](double a) { return c.clone().addScaledVector(x, cos(a) * r).addScaledVector(y, sin(a) * r); }); };
    sweep(k.sink("band"), rim(top, R(1) + 0.001), Girth(0.0045, 0.0085), leg(1), {.closed = true, .cols = 7, .up = up});
    sweep(k.sink("band"), rim(at(0.78), R(0.78) + 0.0005), 0.0022, leg(0.78), {.closed = true, .cols = 5, .up = up});
    Sink& sole = k.sink("sole");
    const int n0 = sole.count();
    const Skin on = leg(1);
    sole.vertex(top.clone().addScaledVector(up, -0.008), up, 0, 0, on);
    for (const Vec3& p : rim(top.clone().addScaledVector(up, -0.004), R(1))) sole.vertex(p, up, p.x * 4, p.z * 4, on);
    for (int i = 0; i < 24; i++) sole.idx.insert(sole.idx.end(), {n0, n0 + 1 + ((i + 1) % 24), n0 + 1 + i});
  });
}

List<WearDef> wardrobe() {
  const List<Str> both{"duck", "penguin"};
  return {
    {.id = "duck-sailor", .label = "Sailor's hat", .about = "White canvas with its brim turned up all round and an anchor sewn on: he has been to the other side of the pond.", .slot = "head",
     .channels = {{"canvas", cloth_("#f3efe3")}, {"thread", cloth_("#2f4a78")}}, .for_ = both, .build = sailor},
    {.id = "duck-rainhat", .label = "Rain hat", .about = "Yellow oilskin with a long brim behind, so that the rain runs down the back it was made for.", .slot = "head",
     .channels = {{"oilskin", rubber("#e9b52c")}, {"lining", cloth_("#7d8a5a")}, {"strap", leather("#5b4a35")}, {"metal", metal("#c9b27a")}}, .for_ = both, .build = rainhat},
    {.id = "duck-topper", .label = "Top hat", .about = "Silk, brushed the right way round, with a ribbon and a white rose: he is expected somewhere.", .slot = "head",
     .channels = {{"silk", felt("#26242b")}, {"ribbon", cloth_("#7d2338")}, {"rose", cloth_("#f3ece0")}, {"leaf", felt("#4d7a4a")}}, .for_ = both, .build = topper},
    {.id = "duck-crown", .label = "Lake crown", .about = "A thin silver crown of reed leaves and pearls. The lake has to belong to somebody.", .slot = "head",
     .channels = {{"silver", metal("#d9dbe0")}, {"pearl", {"plastic", "#f7f1e4"}}, {"stone", {"plastic", "#3f86b8"}}}, .build = crown},
    {.id = "duck-monocle", .label = "Monocle", .about = "For the small print on the bread bag. It hangs on a chain, for when he is surprised.", .slot = "face",
     .channels = {{"gold", metal("#d8ab3f")}, {"glint", cloth_("#f4fbfb")}}, .for_ = both, .build = monocle},
    {.id = "duck-bow", .label = "Bow and bell", .about = "A wide satin ribbon with a bow at the breast and a small bell, for the goose that has been invited.", .slot = "neck",
     .channels = {{"ribbon", cloth_("#3f74b5")}, {"bell", metal("#e0b64a")}}, .build = bowAndBell},
    {.id = "duck-scarf", .label = "Striped scarf", .about = "Wool, wound twice round, with a fringe. The pond is freezing over and somebody has to stay.", .slot = "neck",
     .channels = {{"wool", knit("#c4492f")}, {"stripe", knit("#efe3c8")}}, .for_ = both, .build = scarf},
    {.id = "duck-daisies", .label = "Daisy chain", .about = "Eleven daisies, each through the stalk of the last. Not to be eaten before the photograph.", .slot = "neck",
     .channels = {{"petal", cloth_("#fbf7ec")}, {"middle", cloth_("#eab42f")}, {"stalk", felt("#5b8a45")}}, .for_ = both, .build = daisies},
    {.id = "duck-lifering", .label = "Life ring", .about = "Cork and canvas, with a rope round it. He says it is only for the look of it.", .slot = "body",
     .channels = {{"ring", rubber("#d8452e")}, {"band", cloth_("#f4eee0")}, {"rope", straw("#d8bd85")}}, .build = lifering},
    {.id = "duck-satchel", .label = "Post satchel", .about = "A leather bag between the wings with a letter looking out of it. Air mail, or, in a headwind, not.", .slot = "back",
     .channels = {{"leather", leather("#8a5530")}, {"strap", leather("#5f3a22")}, {"brass", metal("#d3ab53")}, {"paper", cloth_("#f4ecd6")}, {"seal", {"plastic", "#b0322b"}}}, .build = satchel},
    {.id = "duck-boots", .label = "Puddle boots", .about = "Red rubber boots, made on a last nobody else could use: wide enough for a web. She likes the noise they make.", .slot = "feet",
     .channels = {{"rubber", rubber("#c23a35")}, {"sole", rubber("#35302e")}, {"band", rubber("#f1e4c4")}}, .for_ = both, .build = boots},
  };
}

SpeciesDef duck() {
  Rec<ChannelLook> channels = BIRD_CHANNELS();
  channels["knob"] = {"leather", "face"};
  return {
    .id = "duck",
    .label = "Duck, goose and swan",
    .about = "Whatever has a flat bill, webbed feet and an opinion: ducks, geese and swans, and their young.",
    .group = "water",
    .plan = "bird",
    .scale = 0.56,
    .sliders = {
      {"neck", {"Neck", 0.7, 1.6}},
      {"bulk", {"Bulk", 0.65, 1.45}},
      {"length", {"Length", 0.8, 1.25}},
      {"legs", {"Legs", 0.7, 1.6}},
      {"head", {"Head", 0.8, 1.5}},
      {"bill", {"Bill", 0.6, 1.4}},
      {"stance", {"Stance", -4, 52, 0}},
      {"wings", {"Wings", 0.7, 1.35}},
      {"tail", {"Tail", 0.6, 1.8}},
      {"feet", {"Feet", 0.75, 1.4}},
    },
    .options = {
      {"kind", {"Kind", {"duck", "goose", "swan"}}},
      {"age", {"Age", {"grown", "young"}}},
      {"tail", {"Tail", {"plain", "curls"}}},
      {"face", {"Face", {"smooth", "knob", "warts"}}},
      {"crest", {"Crest", {"none", "pompon", "mane"}}},
      {"sails", {"On the back", {"none", "sails", "ruffles"}}},
    },
    .patterns = {"plain", "drake", "scalloped", "edged", "darkneck", "mandarin", "pied"},
    .shapedBy = {"pattern"},
    .colors = {{"coat", "#cbc6ba"}, {"back", "#8d7f6f"}, {"breast", "#7a3c28"}, {"head", "#1f6b4c"}, {"sheen", "#3c4f8f"}, {"ring", "#f4efe2"}, {"tail", "#e9e4d8"}, {"wing", "#8f8274"}, {"primary", "#4f463d"}, {"mirror", "#2f58b5"}, {"dark", "#2a2624"}, {"light", "#f3eee1"}, {"crest", "#1f6b4c"}, {"sail", "#e0812c"}, {"face", "#c8322b"}, {"eyes", "#4a2a1a"}, {"beak", "#d9b53c"}, {"beakMark", "#2b2723"}, {"beakTip", "#2f2a24"}, {"mouth", "#a3554a"}, {"tongue", "#d98a80"}, {"legs", "#e8792c"}, {"scale", "#a34c18"}, {"claws", "#3a2f28"}},
    .breeds = {
      {"mallard", {.label = "Mallard drake", .about = "A green head, a white collar and two curls in his tail: he knows how he looks.", .options = {{"tail", "curls"}}, .pattern = "drake"}},
      {"mallardduck", {.label = "Mallard duck", .about = "Brown as last year's reeds, every feather edged, and the loudest quack on the pond.", .size = 0.94, .pattern = "scalloped", .colors = {{"coat", "#a9794c"}, {"back", "#8a5f3b"}, {"breast", "#ab7a4a"}, {"head", "#c39c6c"}, {"ring", "#c39c6c"}, {"tail", "#b58c5c"}, {"wing", "#94694a"}, {"primary", "#5a4535"}, {"dark", "#46301f"}, {"light", "#dcbb8a"}, {"beak", "#dd8a3a"}, {"beakMark", "#5a4030"}, {"beakTip", "#4a3a2c"}}}},
      {"farm", {.label = "White farm duck", .about = "Broad, white and always hungry.", .size = 1.15, .body = {{"bulk", 1.2}, {"stance", 12}, {"length", 0.98}, {"neck", 1.12}, {"head", 1.05}, {"tail", 1.05}}, .options = {{"tail", "curls"}}, .colors = {{"coat", "#f4f0e6"}, {"back", "#f4f0e6"}, {"breast", "#f6f2e8"}, {"head", "#f8f5ec"}, {"ring", "#f8f5ec"}, {"tail", "#f4f0e6"}, {"wing", "#efeade"}, {"primary", "#ebe6d9"}, {"mirror", "#efeade"}, {"dark", "#c9c2b2"}, {"light", "#fdfbf4"}, {"crest", "#f8f5ec"}, {"eyes", "#3b5f8c"}, {"beak", "#f0a23a"}, {"beakTip", "#e8b765"}, {"beakMark", "#f0a23a"}, {"legs", "#ee7f2b"}}}},
      {"mandarin", {.label = "Mandarin", .about = "Dressed for a wedding from October to June.", .size = 0.82, .body = {{"bill", 0.72}, {"head", 1.14}, {"length", 0.93}, {"neck", 0.9}, {"tail", 1.1}}, .options = {{"crest", "mane"}, {"sails", "sails"}}, .pattern = "mandarin", .colors = {{"coat", "#c98f4a"}, {"back", "#6a5a45"}, {"breast", "#5b2d59"}, {"head", "#f3ead8"}, {"ring", "#c4632b"}, {"tail", "#6b5c48"}, {"wing", "#6d5e4b"}, {"primary", "#54493c"}, {"mirror", "#2d6f86"}, {"crest", "#2f6a57"}, {"sheen", "#7a3b2c"}, {"sail", "#e2822d"}, {"beak", "#d1343a"}, {"beakMark", "#d1343a"}, {"beakTip", "#f0dcc6"}, {"legs", "#d9a43c"}, {"scale", "#94681d"}, {"eyes", "#2c1a14"}}}},
      {"muscovy", {.label = "Muscovy", .about = "Heavy, warty and wagging his tail: he hisses where the others quack.", .size = 1.3, .body = {{"bulk", 1.18}, {"length", 1.14}, {"neck", 1.02}, {"tail", 1.6}, {"head", 1.04}, {"legs", 0.95}, {"bill", 0.94}}, .options = {{"face", "warts"}}, .pattern = "pied", .colors = {{"coat", "#232826"}, {"back", "#1f2926"}, {"breast", "#2b2c2a"}, {"head", "#262a29"}, {"ring", "#262a29"}, {"tail", "#1e2624"}, {"wing", "#22302b"}, {"primary", "#20302b"}, {"mirror", "#2f6a55"}, {"dark", "#16191a"}, {"light", "#f3efe5"}, {"sheen", "#2f6a55"}, {"eyes", "#c79a3a"}, {"beak", "#d98d86"}, {"beakMark", "#3a2c2c"}, {"beakTip", "#e6b0a2"}, {"legs", "#5c5a50"}, {"scale", "#33322c"}}}},
      {"runner", {.label = "Runner", .about = "A bottle on two legs, that never flies and never walks if it can run.", .size = 1.02, .body = {{"stance", 46}, {"neck", 1.42}, {"bulk", 0.76}, {"length", 1.06}, {"legs", 1.25}, {"head", 0.96}, {"tail", 0.9}, {"wings", 0.86}}, .options = {{"tail", "curls"}}, .pattern = "edged", .colors = {{"coat", "#d9a566"}, {"back", "#c98f52"}, {"breast", "#dcae74"}, {"head", "#8a5c38"}, {"ring", "#f5eee0"}, {"tail", "#a26d40"}, {"wing", "#cc955a"}, {"primary", "#f1e8d6"}, {"mirror", "#8a5c38"}, {"dark", "#8f5f36"}, {"light", "#f5ead4"}, {"crest", "#8a5c38"}, {"beak", "#8a9a5a"}, {"beakMark", "#5e6b3a"}, {"beakTip", "#3b3a28"}, {"legs", "#df7d34"}}, .manner = {.neck = 4}}},
      {"greylag", {.label = "Greylag goose", .about = "Grey, wild and sure of where south is.", .size = 1.5, .options = {{"kind", "goose"}}, .pattern = "edged", .colors = {{"coat", "#9a8d7d"}, {"back", "#7d7063"}, {"breast", "#a99c8b"}, {"head", "#8a7b6a"}, {"ring", "#8a7b6a"}, {"tail", "#efe9dc"}, {"wing", "#857a70"}, {"primary", "#4c443d"}, {"mirror", "#5b5047"}, {"dark", "#584c42"}, {"light", "#dcd2c0"}, {"eyes", "#4a2c1c"}, {"beak", "#e78a45"}, {"beakMark", "#e78a45"}, {"beakTip", "#f0e2cc"}, {"legs", "#e39a86"}, {"scale", "#a55e4c"}}}},
      {"farmgoose", {.label = "White goose", .about = "Better than any dog at the gate.", .size = 1.62, .body = {{"bulk", 1.24}, {"neck", 1.08}, {"legs", 0.86}, {"length", 1.02}}, .options = {{"kind", "goose"}, {"face", "knob"}}, .colors = {{"coat", "#f3efe5"}, {"back", "#efeadf"}, {"breast", "#f5f1e8"}, {"head", "#f7f4eb"}, {"ring", "#f7f4eb"}, {"tail", "#f3efe5"}, {"wing", "#eee9dd"}, {"primary", "#e9e3d5"}, {"mirror", "#eee9dd"}, {"dark", "#c6bfae"}, {"light", "#fdfbf4"}, {"eyes", "#5b86b4"}, {"beak", "#ee8a2e"}, {"beakMark", "#ee8a2e"}, {"beakTip", "#f3cf9b"}, {"face", "#ee8a2e"}, {"legs", "#ec8030"}}}},
      {"darkneck", {.label = "Dark-necked goose", .about = "A black stocking over the neck and a white strap under the chin.", .size = 1.58, .body = {{"neck", 1.2}, {"bulk", 1.02}, {"length", 1.04}, {"bill", 0.86}}, .options = {{"kind", "goose"}}, .pattern = "darkneck", .colors = {{"coat", "#8f7a62"}, {"back", "#6d5a48"}, {"breast", "#cdbfa8"}, {"head", "#242222"}, {"ring", "#242222"}, {"tail", "#262322"}, {"wing", "#75624e"}, {"primary", "#3b332c"}, {"mirror", "#5a4a3b"}, {"dark", "#4e4033"}, {"light", "#efe6d4"}, {"eyes", "#3a2418"}, {"beak", "#2a2725"}, {"beakMark", "#2a2725"}, {"beakTip", "#3b3733"}, {"legs", "#37332f"}, {"scale", "#151312"}, {"claws", "#1e1b19"}}}},
      {"swan", {.label = "Mute swan", .about = "White, silent and not to be crossed: the pond is his.", .size = 2.1, .options = {{"kind", "swan"}, {"face", "knob"}}, .colors = {{"coat", "#f7f5ee"}, {"back", "#f7f5ee"}, {"breast", "#faf8f2"}, {"head", "#fbf9f3"}, {"ring", "#fbf9f3"}, {"tail", "#f7f5ee"}, {"wing", "#f5f2ea"}, {"primary", "#f1ede3"}, {"mirror", "#f5f2ea"}, {"dark", "#c9c5ba"}, {"light", "#ffffff"}, {"eyes", "#3a2418"}, {"beak", "#ea7a2e"}, {"beakMark", "#231f1d"}, {"beakTip", "#2a2522"}, {"face", "#231f1d"}, {"legs", "#46423e"}, {"scale", "#211e1c"}, {"claws", "#1e1b19"}}}},
      {"blackswan", {.label = "Black swan", .about = "Curled feathers over the back, a red bill, and nobody believes in him until they meet him.", .size = 1.9, .body = {{"neck", 1.18}, {"bulk", 0.95}, {"length", 0.95}, {"head", 0.96}}, .options = {{"kind", "swan"}, {"sails", "ruffles"}}, .pattern = "edged", .colors = {{"coat", "#2b2a2e"}, {"back", "#26252a"}, {"breast", "#2f2e33"}, {"head", "#29282c"}, {"ring", "#29282c"}, {"tail", "#242327"}, {"wing", "#2d2c31"}, {"primary", "#f1ece2"}, {"mirror", "#2d2c31"}, {"dark", "#17161a"}, {"light", "#6d6a72"}, {"eyes", "#c8352c"}, {"beak", "#c9302f"}, {"beakMark", "#f3e6dc"}, {"beakTip", "#e8c7ba"}, {"legs", "#3b3836"}, {"scale", "#1b1918"}, {"claws", "#171514"}}}},
      {"duckling", {.label = "Duckling", .about = "Yellow, brown and in a hurry not to be last.", .size = 0.42, .options = {{"age", "young"}}, .pattern = "drake", .colors = {{"coat", "#f0cb55"}, {"back", "#7a5a2f"}, {"breast", "#f5d871"}, {"head", "#f5d364"}, {"ring", "#f5d364"}, {"tail", "#8a6635"}, {"wing", "#8f6d3a"}, {"primary", "#8f6d3a"}, {"dark", "#5f4423"}, {"light", "#fbe99c"}, {"eyes", "#2a1a12"}, {"beak", "#c98f4c"}, {"beakMark", "#a97038"}, {"beakTip", "#8b5a2b"}, {"legs", "#d58a3c"}, {"scale", "#93571c"}, {"claws", "#6b4520"}}, .manner = {.tempo = 1.3}}},
      {"cygnet", {.label = "Cygnet", .about = "Grey, fluffy, and told once too often what he is not.", .size = 0.72, .body = {{"neck", 1.75}, {"length", 1.06}, {"head", 0.84}, {"feet", 1.05}}, .options = {{"kind", "swan"}, {"age", "young"}}, .colors = {{"coat", "#b9b4ad"}, {"back", "#a49e97"}, {"breast", "#d9d4cb"}, {"head", "#c4beb6"}, {"ring", "#c4beb6"}, {"tail", "#a8a29a"}, {"wing", "#ada79f"}, {"primary", "#a59f97"}, {"dark", "#6f6a64"}, {"light", "#efebe2"}, {"eyes", "#241814"}, {"beak", "#4d4a4c"}, {"beakMark", "#3a373a"}, {"beakTip", "#6b6668"}, {"legs", "#5a5753"}, {"scale", "#2f2c2a"}, {"claws", "#35312e"}}, .manner = {.tempo = 1.15}}},
    },
    .skeleton = skeleton,
    .flesh = flesh,
    .paint = paint,
    .fur = FurLook{.len = 0.036, .gap = 0.0078, .much = 0.3, .dark = 0.17, .light = 0.14},
    .parts = parts,
    .channels = channels,
    .fine = [](double, double y, double, Kit& k) { return y > k.j("Head")[1] - 0.05 ? 2.4 : y < 0.12 ? 1.3 : 1; },
    .manner = {.tail = 0, .graze = 52},
    .gaits = {
      {"walk", {.time = 1.1, .stride = 1.35, .down = 0.6, .lift = 0.34, .curl = 17, .tip = 13, .sway = 0.05}},
      {"trot", {.time = 0.74, .stride = 2.2, .lift = 0.4, .curl = 20, .tip = 16}},
      {"stalk", {.lift = 0.3, .curl = 15, .tip = 10}},
      {"bound", {.time = 0.62, .stride = 1.7, .lift = 0.3}},
      {"march", {.time = 1.5, .stride = 1.45, .down = 0.54, .lift = 0.5, .ahead = {0, 0.06}, .curl = 0, .tip = 18, .bob = {.much = 0.03, .times = 2, .at = 0.25}, .sway = 0.05, .roll = 5, .bend = 2}},
    },
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_duck() {
  bring_animals_clips_bird();
  // (a penguin asks for it too, for the clothes)
  static const bool once = [] { animals::registerSpecies(animals::duck()); return true; }();
  (void)once;
}
}  // namespace fx
