#include <charconv>
#include <cstdio>
#include "../../core/builder.h"
#include "../../core/prims.h"
#include "../cetaceans.h"
#include "../wear.h"

/**
 * A seahorse stands in the water. Its body is one line in the side view, from the nape down over the belly and out along
 * the tail, with a head set on it at a right angle; `Shape::near` says where on that line a place is, and everything
 * goes by it: the rings of its armour and the keels that cross them (relief, paint, thorns), its bones, what it wears.
 * The tail is modelled as an open hook and wound up or let go by `coil` (in the clips).
 *
 * Hidden in it, forty times smaller than they are shown: `Stem` (the twig it holds on to), `Brood` (its young) and
 * `Prey`.
 */
namespace fx::animals {

namespace {

using namespace swimmers;
using namespace swimmer_clips;
using cetaceans::shift, cetaceans::strand, cetaceans::times;
using swimmers::Place;

struct Build {
  /** From the nape to the root of the tail: half its width, how far its front and its back are from the line. */
  struct Slice { double y, z, w, f, b; };
  List<Slice> sp;
  /** How long, which way it sets out and how it ends (degrees from straight down towards the front), half as thick at both ends, how late it curls. */
  struct Tail { double l, from, to; V2 r; double late; } tail;
  /** The joint of the head, and how far the snout points down. */
  YZ head;
  double tilt, size;
  /** How long, half as thick. */
  V2 snout;
  double crown;
  /** The fin on its back: where along the line it begins and ends (0 the nape, 1 the root of the tail), how far it stands out. */
  V3 fin;
  double rings;
};
const Named<Build>& BUILDS() {
  static const Named<Build> all{
    {"classic", {
      .sp = {{0.3, 0.018, 0.03, 0.03, 0.032}, {0.253, -0.027, 0.037, 0.041, 0.036}, {0.2, -0.051, 0.044, 0.052, 0.04}, {0.135, -0.045, 0.057, 0.076, 0.046}, {0.06, -0.014, 0.07, 0.1, 0.054}, {-0.02, 0.004, 0.073, 0.106, 0.058}, {-0.09, -0.012, 0.06, 0.078, 0.053}, {-0.145, -0.036, 0.045, 0.048, 0.044}, {-0.19, -0.06, 0.036, 0.035, 0.036}},
      .tail = {0.64, -24, 232, {0.035, 0.0085}, 1.25}, .head = {0.315, -0.002}, .tilt = 19, .size = 1, .snout = {0.145, 0.0185}, .crown = 1, .fin = {0.66, 0.99, 0.085}, .rings = 1,
    }},
    // all belly, and a face like a pug's
    {"pot", {
      .sp = {{0.31, 0.01, 0.03, 0.03, 0.032}, {0.26, -0.026, 0.036, 0.04, 0.036}, {0.205, -0.046, 0.043, 0.05, 0.04}, {0.14, -0.054, 0.058, 0.08, 0.046}, {0.065, -0.034, 0.08, 0.128, 0.054}, {-0.02, -0.01, 0.096, 0.172, 0.064}, {-0.095, -0.006, 0.089, 0.158, 0.064}, {-0.157, -0.03, 0.06, 0.08, 0.052}, {-0.2, -0.06, 0.04, 0.038, 0.038}},
      .tail = {0.7, -26, 262, {0.038, 0.009}, 1.35}, .head = {0.325, -0.004}, .tilt = 13, .size = 1.06, .snout = {0.098, 0.021}, .crown = 0.62, .fin = {0.68, 0.98, 0.09}, .rings = 1.12,
    }},
    // a thumb with a tail
    {"stub", {
      .sp = {{0.215, 0.012, 0.045, 0.045, 0.045}, {0.165, -0.012, 0.055, 0.06, 0.048}, {0.11, -0.02, 0.068, 0.082, 0.054}, {0.045, -0.008, 0.086, 0.112, 0.064}, {-0.03, 0.002, 0.092, 0.122, 0.07}, {-0.1, -0.012, 0.078, 0.095, 0.064}, {-0.155, -0.038, 0.056, 0.057, 0.05}, {-0.195, -0.062, 0.043, 0.04, 0.041}},
      .tail = {0.56, -26, 250, {0.041, 0.0105}, 1.2}, .head = {0.235, 0.004}, .tilt = 10, .size = 1.22, .snout = {0.05, 0.024}, .crown = 0.75, .fin = {0.6, 0.93, 0.062}, .rings = 1.15,
    }},
    // no knight's horse but a drifting weed: it leans ahead, and what is behind it does not hold on to anything
    {"dragon", {
      .sp = {{0.2, 0.148, 0.021, 0.022, 0.022}, {0.175, 0.118, 0.023, 0.025, 0.023}, {0.135, 0.088, 0.027, 0.03, 0.027}, {0.085, 0.056, 0.036, 0.044, 0.035}, {0.035, 0.022, 0.046, 0.062, 0.042}, {-0.02, -0.018, 0.049, 0.066, 0.046}, {-0.07, -0.062, 0.041, 0.05, 0.041}, {-0.105, -0.104, 0.03, 0.031, 0.031}, {-0.128, -0.142, 0.025, 0.024, 0.025}},
      .tail = {0.56, -62, 12, {0.024, 0.0068}, 1.0}, .head = {0.222, 0.142}, .tilt = 24, .size = 0.84, .snout = {0.225, 0.0145}, .crown = 0.55, .fin = {0.86, 1.32, 0.062}, .rings = 0.92,
    }},
  };
  return all;
}

constexpr int TAILS = 14;
/** The keels its rings are broken by, degrees round it: seven on the trunk, four on the tail. */
constexpr int KEELS[] = {90, 36, -10, -52}, SQUARE[] = {44, -44};

struct On {
  /** How far along the line (units, from the nape), how many rings that is, and how far on the tail (0 to 1; under 0 on the trunk). */
  double u = 0, ring = 0, tail = -1;
  /** Off it to the front, and how thick it is there: to the side, to the front, to the back. */
  double d = 0, w = 0, f = 0, b = 0;
  double thick() const { return (w + f + b) / 3; }
};
/** A place of the line, the way it goes there, and the way to the front. */
struct Point : On { Vec3 p, t, n; };
struct Wart {
  /** The ring it is on; -1: on the head. */
  int ring;
  V3 at;
  double r;
};
struct Shape {
  const Build& b;
  List<Point> line{};
  /** Where the tail begins, and how long the line is. */
  double root = 0, length = 0;
  double size = 1;
  /** The joint of the head, and the turn it is tipped down by. */
  V3 J{};
  double ct = 1, st = 0;
  double er = 0, snout = 0;
  V3 eye{}, tip{}, nostril{};
  /** The edge of the gill's plate, and the slot of the mouth. */
  List<V3> gill{}, slot{};
  V3 chest{}, loin{};
  List<V3> neck{}, tail{};
  List<Fin> fins{};
  /** A pygmy's, by the ring they are on. */
  List<Wart> warts{};

  Point at(double u) const;
  On near(double y, double z) const;
  /** A place on the skin: `u` along the line, `round` in degrees (90 the front, 0 its left side, -90 the back), `out` from it. */
  Vec3 on(double u, double round, double out = 0) const;
  /** A place of the head: to its left, up and ahead of its joint, before it was tipped down. */
  V3 P(double x, double up, double ahead) const { return {x * size, J[1] + (up * ct - ahead * st) * size, J[2] + (ahead * ct + up * st) * size}; }
  Vec3 head(double x, double up, double ahead) const { return Vec3(P(x, up, ahead)); }
  /** A way in the head's own terms. */
  Vec3 way(double x, double up, double ahead) const { return head(x, up, ahead).sub(head(0, 0, 0)); }
};
Point mix(const Point& a, const Point& c, double g) {
  Point q;
  q.p = a.p.clone().lerp(c.p, g);
  q.t = a.t.clone().lerp(c.t, g).normalize();
  q.n = a.n.clone().lerp(c.n, g).normalize();
  q.u = lerp(a.u, c.u, g), q.ring = lerp(a.ring, c.ring, g);
  q.tail = a.tail < 0 && c.tail < 0 ? -1 : lerp(max(0, a.tail), max(0, c.tail), g);
  q.w = lerp(a.w, c.w, g), q.f = lerp(a.f, c.f, g), q.b = lerp(a.b, c.b, g);
  return q;
}
Point Shape::at(double u) const {
  size_t i = 0;
  while (i + 2 < line.size() && line[i + 1].u < u) i++;
  return mix(line[i], line[i + 1], clamp((u - line[i].u) / (line[i + 1].u - line[i].u), 0, 1));
}
On Shape::near(double y, double z) const {
  double best = INF, g = 0;
  size_t at = 0;
  for (size_t i = 0; i + 1 < line.size(); i++) {
    const Vec3 &p = line[i].p, &q = line[i + 1].p;
    const double dy = q.y - p.y, dz = q.z - p.z, a = y - p.y, c = z - p.z, v = clamp((a * dy + c * dz) / (dy * dy + dz * dz), 0, 1), e = pow(a - dy * v, 2) + pow(c - dz * v, 2);
    if (e < best) best = e, at = i, g = v;
  }
  const Point &a = line[at], &c = line[at + 1];
  On q;
  q.u = lerp(a.u, c.u, g), q.ring = lerp(a.ring, c.ring, g), q.tail = c.tail < 0 ? -1 : lerp(max(0, a.tail), c.tail, g);
  q.w = lerp(a.w, c.w, g), q.f = lerp(a.f, c.f, g), q.b = lerp(a.b, c.b, g);
  q.d = (y - lerp(a.p.y, c.p.y, g)) * lerp(a.n.y, c.n.y, g) + (z - lerp(a.p.z, c.p.z, g)) * lerp(a.n.z, c.n.z, g);
  return q;
}
Vec3 Shape::on(double u, double round, double out) const {
  const Point e = at(u);
  const double c = cos(round * DEG), d = sin(round * DEG), r = d > 0 ? e.f : e.b, k = 1 / pow(pow(abs(c), 2.5) + pow(abs(d), 2.5), 0.4);
  return e.p.clone().add(Vec3(c * (e.w * k + out), 0, 0)).addScaledVector(e.n, d * (r * k + out));
}
/** The first place of the line that lies on a ring or after it. */
const Point* ringAt(const Shape& s, int n) {
  for (const Point& q : s.line) if (q.ring >= n) return &q;
  return nullptr;
}

/** Where a pygmy has its warts, and how big. */
List<Wart> warts(const Shape& s, double much) {
  List<Wart> out;
  for (int n = 2;; n++) {
    const Point* e = ringAt(s, n);
    if (!e || e->tail > 0.8) break;
    const int step = e->tail < 0 ? 2 : 3;
    if (n % step) continue;
    const std::array<int, 3> round = (n / step) % 2 ? std::array{70, 14, -44} : std::array{42, -14, -74};
    for (int i = 0; i < 3; i++) for (int x : {1, -1}) {
      const double h = hash(n * 7 + i * 3 + x + 1), r = ((e->w + e->f) / 2) * (0.17 + 0.09 * h) * much;
      Vec3 q = s.on(e->u, round[i] + 14 * (h - 0.5), r * 0.2);
      q.x *= x;
      if (h > 0.1) out.push_back({n, q.toArray(), r});
    }
  }
  for (const V4& w : {V4{0.013, 0.094, 0.024, 0.0115}, V4{0.03, 0.089, -0.012, 0.0105}, V4{0, 0.082, 0.052, 0.0105}, V4{0.037, 0.008, 0.036, 0.0095}, V4{0.022, 0.066, 0.075, 0.0075}, V4{0.018, 0.075, -0.044, 0.01}})
    for (int g : {1, -1}) if (g > 0 || w[0]) out.push_back({-1, s.P(w[0] * g, w[1], w[2]), w[3] * s.size * much});
  return out;
}
/** The trunk's line, and the tail's as it bends. */
void outline(Shape& s, const Traits& t) {
  const Build& b = s.b;
  const double H = t.body["long"], fat = t.body["belly"], more = t.body["curl"];
  struct Slice { Vec3 p; double w, f, b; };
  const int last = int(b.sp.size()) - 1;
  const auto S = mapped(b.sp, [&](const Build::Slice& q, int i) {
    const double g = lerp(1, fat, pow(sin((PI * i) / last), 1.2));
    return Slice{Vec3(0, q.y * H, q.z), q.w * lerp(1, g, 0.6), q.f * g, q.b * lerp(1, g, 0.3)};
  });
  const Curve way = curve(mapped(S, [](const Slice& q) { return q.p; }));
  const int n0 = 32, n1 = 44;
  const auto put = [&](const Vec3& p, double w, double f, double k, double tail) {
    Point e;
    e.p = p, e.w = w, e.f = f, e.b = k, e.tail = tail;
    s.line.push_back(e);
  };
  for (int i = 0; i <= n0; i++) {
    const double v = double(i) / n0 * last;
    const int j = min(last - 1, toInt(floor(v)));
    const double g = v - j;
    put(way(double(i) / n0), lerp(S[j].w, S[j + 1].w, g), lerp(S[j].f, S[j + 1].f, g), lerp(S[j].b, S[j + 1].b, g), -1);
  }
  const Build::Tail& T = b.tail;
  const double l = T.l * t.body["tail"];
  Vec3 q = S.back().p;
  for (int i = 1; i <= n1; i++) {
    const double v = double(i) / n1, a = (T.from + (T.to - T.from) * more * pow(v, T.late)) * DEG, r = lerp(T.r[0], T.r[1], pow(v, 0.8));
    q.add(Vec3(0, -cos(a), sin(a)).multiplyScalar(l / n1));
    put(q, r * 0.96, r, r * 1.04, v);
  }
  double u = 0, ring = 0.4;
  const int n = int(s.line.size());
  for (int i = 0; i < n; i++) {
    Point& e = s.line[i];
    if (i) {
      const double d = e.p.distanceTo(s.line[i - 1].p);
      u += d;
      ring += d / clamp(0.39 * b.rings * e.thick(), 0.0115, 0.034);
    }
    e.u = u, e.ring = ring;
    e.t = s.line[min(n - 1, i + 1)].p.clone().sub(s.line[max(0, i - 1)].p).normalize();
    e.n.set(0, e.t.z, -e.t.y);
  }
  s.root = s.line[n0].u;
  s.length = u;
}
Shape shapeOf(const Traits& t) {
  const Build* const named = BUILDS().find(t.options["build"]);
  const Build& b = named ? *named : BUILDS().at("classic");
  Shape s{.b = b};
  outline(s, t);
  // the head, set on it like a chess knight's
  const double size = b.size * t.body["head"] * (1 + 0.07 * t.toon);
  s.size = size, s.J = {0, b.head[0] * t.body["long"], b.head[1]}, s.ct = cos(b.tilt * DEG), s.st = sin(b.tilt * DEG);
  s.er = 0.0225 * t.body["eyes"] * (1 + 0.15 * t.toon) * sqrt(size), s.snout = 0.075 + b.snout[0] * t.body["snout"];
  s.eye = s.P(0.0375, 0.056, 0.046), s.tip = s.P(0, 0.028, s.snout), s.nostril = s.P(0.0135, 0.062, 0.084);
  s.gill = {s.P(0.036, 0.058, -0.016), s.P(0.043, 0.034, -0.018), s.P(0.043, 0.012, -0.004), s.P(0.036, -0.006, 0.018)};
  s.slot = mapped(List<double>{-0.5, 0.5}, [&](double x) { return s.P(x * b.snout[1], 0.028 + b.snout[1] * 0.14, s.snout + 0.004); });
  // its joints: the root of all of it is the place of the line nearest to the origin
  double mid = 0;
  for (const Point& e : s.line) if (e.tail < 0 && e.p.lengthSq() < s.at(mid).p.lengthSq()) mid = e.u;
  const auto j = [&](double v) { return s.at(v).p.toArray(); };
  s.chest = j(mid * 0.64), s.neck = {j(mid * 0.38), j(mid * 0.16)}, s.loin = j(lerp(mid, s.root, 0.55));
  s.tail = filled(TAILS, [&](int i) { return j(lerp(s.root * 0.99, s.length, double(i) / TAILS)); });
  // the sail on its back that drives it, and the two small ones behind its cheeks that steer
  const auto [f0, f1, fo] = b.fin;
  const double tall[] = {0.62, 0.95, 1.05, 0.95, 0.55}, far = fo * t.body["fin"];
  List<List<V3>> sail;
  for (double v : {0.0, 0.35, 0.7, 1.0}) {
    List<V3>& l = sail.emplace_back();
    for (int i = 0; i < 5; i++) {
      const Point e = s.at(lerp(f0, f1, 0.5 + (i * 0.25 - 0.5) * (1 + 0.16 * v)) * s.root);
      l.push_back(e.p.clone().addScaledVector(e.n, -e.b * 0.86 - far * v * tall[i]).toArray());
    }
  }
  s.fins.push_back({.name = "Dorsal", .role = "back", .on = "Loin", .lines = sail, .rays = 13, .chains = 4, .joints = 2, .thick = 0.0042, .scallop = 0.09});
  s.fins.push_back(blade("Gill", "Head", "arm", {s.P(0.036, 0.004, 0.008), s.P(0.05, 0.006, -0.016), s.P(0.06, 0.012, -0.044)}, {0.034 * size, 0.052 * size, 0.056 * size}, {.pair = true, .rays = 8, .joints = 2, .thick = 0.0035, .scallop = 0.08, .ahead = {0, 1, 0.35}}));
  if (t.options["trim"] == "warts") s.warts = warts(s, t.body["trim"]);
  return s;
}
const Shape& shape(const Traits& t) { return t.kept.get<Shape>([&] { return shapeOf(t); }); }

/** How much a place is on a ring and on a keel (1: on it), how far off the ring it is, and where round the body, in degrees. */
struct Armour { On q; double ring, off, keel, round; };
Armour armour(const Shape& s, double x, double y, double z) {
  const On q = s.near(y, z);
  const double off = q.ring - round(q.ring), way = atan2(q.d / (q.d > 0 ? q.f : q.b), abs(x) / q.w) / DEG, tail = smoothstep(-0.02, 0.06, q.tail);
  double keel = 0;
  if (tail < 1) for (int k : KEELS) keel = max(keel, (1 - tail) * exp(-pow((way - k) / 7.5, 2)));
  if (tail > 0) for (int k : SQUARE) keel = max(keel, tail * exp(-pow((way - k) / 13, 2)));
  return {q, exp(-pow(off / 0.17, 2)), off, keel, way};
}

// ---- movement ---------------------------------------------------------------------------------------------------------------------------------
const Vec3 X1(1, 0, 0), Y1(0, 1, 0), Z1(0, 0, 1);
/** How many times smaller the hidden things are than they are shown. */
constexpr double HIDE = 40;
/** The way a bone of the tail goes, turned a quarter to its side. */
Vec3 across(const Skel& k, const Str& bone, const Str& next) { return k.where(next).clone().sub(k.where(bone)).normalize().cross(X1); }
/** The tail wound up by so many degrees more than it is modelled (under 0: let go), most of it towards its end; `aside` leads its end off to the left. */
void coil(APose& p, double deg, double late = 1.2, double aside = 0) {
  const List<Str>& t = p.skel.roles.tail;
  const int n = int(t.size());
  const Doubles w = filled(n, [&](int i) { return pow(double(i + 1) / n, late); });
  double sum = 0;
  for (double v : w) sum += v;
  for (int i = 0; i < n; i++) {
    p.turn(t[i], (-deg * w[i]) / sum);
    if (aside && i > n * 0.55) about(p, t[i], across(p.skel, t[min(n - 2, i)], t[min(n - 1, i + 1)]), aside / (n * 0.45));
  }
}
/** The fins that carry it, `at` in rounds: a ripple down the back one, the small ones fanning. */
void flutter(APose& p, double at, double much = 1) {
  moveFin(p, "Dorsal", {.wave = 17 * much, .at = at, .turns = 1.3});
  for (char side : {'L', 'R'}) {
    const double o = side == 'L' ? 0 : 0.4;
    moveFin(p, "Gill", {.flap = 5 + 15 * much * wave(at + o), .twist = 14 * much * wave(at + o + 0.25), .curl = 9 * much * wave(at + o - 0.2)}, side);
  }
}
/** Its eyes go each their own way: [left, up] of the left one and of the right one. */
void eyes(APose& p, const V2& l, const V2& r) { p.turn("LeftEye", -l[1], l[0]).turn("RightEye", -r[1], r[0]); }
/** Hanging upright in the water, up and down a little. */
void hover(APose& p, double u, double much = 1) {
  p.y += 0.014 * much * wave(u * 2);
  p.up += 2.4 * much * wave(u + 0.2);
  p.roll += 2.2 * much * wave(u + 0.45);
  p.neck({.up = 2.5 * much * wave(u * 2 - 0.15)}).head({.up = -2 * much * wave(u * 2 - 0.25)});
}
/** Where a joint is in this pose, and how it is turned: the solver's own sum, for what has to stay in its place. */
struct Joint { Vec3 p; Quat q; };
Joint where(const APose& p, std::string_view bone) {
  const Skel& k = p.skel;
  Quat q = Quat().setFromAxisAngle(Y1, p.left * DEG).multiply(Quat().setFromAxisAngle(X1, -p.up * DEG)).multiply(Quat().setFromAxisAngle(Z1, p.roll * DEG));
  Vec3 at = k.at[0].clone().add(Vec3(p.x, p.y, p.z));
  const auto turned = [&](int i) { if (const Quat* own = p.turns.get(k.names[i])) q.multiply(*own); };
  List<int> line;
  for (int i = k.index[bone]; i > 0; i = k.parent[i]) line.push_back(i);
  turned(0);
  for (auto i = line.rbegin(); i != line.rend(); ++i) {
    at.add(k.at[*i].clone().sub(k.at[k.parent[*i]]).applyQuaternion(q));
    turned(*i);
  }
  return {at, q};
}
/** So many degrees a bone from `GRIP` on is what goes once round a twig. */
constexpr int GRIP = 6, WRAP = 29;
/** Something hidden shown, `k` of its size. */
void show(APose& p, std::string_view bone, double k) {
  const double s = 1 + (HIDE - 1) * k;
  if (p.skel.has(bone) && k > 0) p.scales.set(bone, {s, s, s});
}
/**
 * It holds on: the end of its tail goes round a twig and stays there, whatever the body does (which must be posed before);
 * the piece between takes up the difference.
 */
void hang(APose& p) {
  const List<Str>& t = p.skel.roles.tail;
  const Quat q0 = where(p, "Loin").q;
  Quat was = q0;
  for (int i = 0; i < GRIP - 1; i++) {
    const Quat to = q0.clone().slerp(Quat(), smoothstep(0, 1, double(i + 1) / (GRIP - 1)));
    p.turns.set(t[i], was.clone().invert().multiply(to));
    was = to;
  }
  const Vec3 now = where(p, t[GRIP - 1]).p, home = p.skel.where(t[GRIP - 1]);
  p.x += home.x - now.x;
  p.y += home.y - now.y;
  p.z += home.z - now.z;
  for (size_t i = GRIP; i < t.size(); i++) p.turn(t[i], -WRAP);
  about(p, t[TAILS - 5], across(p.skel, t[TAILS - 5], t[TAILS - 4]), 11);
  show(p, "Stem", 1);
}
/** What several moments of a clip add up to. */
template <class F> double each(std::initializer_list<double> at, const F& f) {
  double sum = 0;
  for (double q : at) sum += f(q);
  return sum;
}

constexpr int BEATS = 7, REST = 70;
void veer(APose& p, double u, int way) {
  p.up -= 11;
  p.roll -= 10 * way;
  p.y += 0.011 * wave(u);
  p.spine({.left = 22.0 * way}).neck({.up = 6, .left = 14.0 * way}).head({.up = 5, .left = 16.0 * way});
  coil(p, REST + 14 * wave(u), 1.2, -26 * way);
  p.tail({.sweep = -16.0 * way});
  flutter(p, u * 4);
  moveFin(p, "Gill", {.flap = 22}, way > 0 ? 'R' : 'L');
  eyes(p, {18.0 * way, 0}, {18.0 * way, 0});
}
/** On its side, with nothing held any more. */
void dead(APose& p, double k, double limp) {
  p.roll += 84 * k;
  p.up += 12 * k;
  p.spine({.arch = -9 * limp}).neck({.up = 17 * limp}).head({.up = 13 * limp});
  coil(p, -60 * limp, 0.8);
  p.tail({.up = 14 * limp});
  moveFin(p, "Gill", {.flap = -6 * limp, .sweep = 14 * limp});
  p.blink(limp).jaw(9 * limp);
}
OwnClips clips() {
  return {
    {"Idle", clip("Hang in the water", "stand", 6, true, [](APose& p, double, double u, const ClipContext& a) {
      hover(p, u);
      coil(p, REST + 34 * wave(u + 0.1));
      flutter(p, u * rounds(a, 4));
      p.spine({.left = 5 * wave(u)}).head({.left = 5 * wave(u - 0.12)});
      const double l = hold(u, 0.12, 0.17, 0.4, 0.45), r = hold(u, 0.3, 0.35, 0.72, 0.77);
      eyes(p, {22 * l - 14 * hold(u, 0.6, 0.64, 0.85, 0.9), 12 * l}, {18 * r, -10 * r});
      p.blink(blinks(u * 6, 3.3)).jaw(3 * max(0, wave(u * 6)));
    })},
    {"LookAround", clip("Look about, one eye at a time", "stand", 7, true, [](APose& p, double t, double u, const ClipContext& a) {
      hover(p, u, 0.7);
      const double l = keys(t, {{0, 0}, {1, 0}, {1.8, 44}, {2.9, 40}, {4, -36}, {5.3, -42}, {6.4, 0}, {7, 0}}), v = keys(t, {{0, 0}, {1.6, 8}, {3.2, -6}, {4.8, 10}, {7, 0}});
      p.left += l * 0.5;
      p.spine({.left = l * 0.35}).neck({.up = v * 0.7, .left = l * 0.25}).head({.up = v, .left = l * 0.3, .tilt = l * 0.12});
      // (the eyes have been there long before the head comes)
      eyes(p, {28 * hold(t, 0.5, 0.65, 1.3, 1.9) - 20 * hold(t, 3, 3.2, 3.6, 4), 14 * hold(t, 2, 2.15, 2.6, 2.8)}, {26 * hold(t, 2.2, 2.4, 3.3, 3.8) + 18 * hold(t, 5, 5.2, 5.8, 6.2), -12 * hold(t, 4.3, 4.4, 5, 5.2)});
      coil(p, REST + 40 * wave(u - 0.1), 1.2, 0.3 * l);
      flutter(p, u * rounds(a, 4.4));
      p.blink(blinks(t, 2.05, 5.55));
    })},
    {"Alert", clip("Take notice", "stand", 4, true, [](APose& p, double t, double u, const ClipContext& a) {
      hover(p, u, 0.4);
      p.y += 0.02;
      p.up += 4;
      p.spine({.arch = -7}).neck({.up = 9}).head({.up = -4, .left = 14 * hold(t, 1.4, 1.55, 2.6, 2.9)});
      coil(p, REST + 90 + 6 * wave(u * 2));
      flutter(p, u * rounds(a, 7), 0.8);
      moveFin(p, "Gill", {.flap = 16});
      eyes(p, {18, 6}, {-18 + 30 * hold(t, 1.2, 1.3, 2.5, 2.7), 6});
      p.blink(blinks(t, 3.3));
    })},
    {"Swim", clip("Swim", "move", "swim", true, [](APose& p, double, double u) {
      // it leans into it a little, stays upright, and gets nowhere fast
      p.up -= 15 - 2.5 * wave(u + 0.1);
      p.y += 0.013 * wave(u);
      p.neck({.up = 6 + 2.5 * wave(u - 0.15)}).head({.up = 7 - 2.5 * wave(u - 0.25)});
      p.roll += 1.6 * wave(u + 0.3);
      coil(p, REST - 20 + 20 * wave(u - 0.2));
      p.tail({.up = -6, .sweep = 4 * wave(u)});
      flutter(p, u * 4, 1.15);
    })},
    {"SwimFast", clip("Swim as fast as it can", "move", "swimfast", true, [](APose& p, double, double u) {
      // nose ahead and the tail let out behind: this is all there is
      p.up -= 44 - 3 * wave(u + 0.1);
      p.y += 0.012 * wave(u);
      p.spine({.arch = -5 + 3 * wave(u)}).neck({.up = 20}).head({.up = 17 - 3 * wave(u - 0.2)});
      coil(p, -150 + 18 * wave(u - 0.25), 0.5);
      p.tail({.up = 16, .wave = 4, .at = u, .turns = 0.6});
      flutter(p, u * 3, 1.35);
      p.jaw(4);
      p.roll += 2.5 * wave(u + 0.3);
    })},
    {"Glide", clip("Glide", "move", 5, true, [](APose& p, double, double u) {
      hover(p, u, 1.4);
      p.up -= 9;
      p.neck({.up = 5}).head({.up = 4});
      coil(p, 10 + 22 * wave(u - 0.1));
      flutter(p, u * 5, 0.28);
      moveFin(p, "Gill", {.flap = 14});
      eyes(p, {8 * wave(u), 0}, {8 * wave(u + 0.5), 4});
      p.blink(blinks(u * 5, 3.1));
    }, {.speed = 0.07})},
    {"SwimBack", clip("Swim backward", "move", "swim", true, [](APose& p, double, double u) {
      p.up += 13 + 2 * wave(u);
      p.y += 0.01 * wave(u);
      p.neck({.up = -7}).head({.up = -9});
      coil(p, REST + 60 + 14 * wave(u));
      flutter(p, -u * 4, 1.1);
      eyes(p, {30, 0}, {-30, 0});
    }, {.speed = -0.05})},
    {"TurnLeft", clip("Turn to its left", "move", "swim", true, [](APose& p, double, double u) { veer(p, u, 1); }, {.speed = 0.05})},
    {"TurnRight", clip("Turn to its right", "move", "swim", true, [](APose& p, double, double u) { veer(p, u, -1); }, {.speed = 0.05})},
    {"Circle", clip("Swim in a circle", "move", "swim", true, [](APose& p, double t, double u, const ClipContext& a) {
      const double R = max(0.3, (BEATS * a.gaits["swim"].stride) / TAU), q = TAU * t;
      p.x += R * (1 - cos(q));
      p.z += R * sin(q);
      p.left += 360 * t;
      p.up -= 14;
      p.y += 0.013 * wave(u) + 0.02 * wave(t * 2);
      p.roll -= 9;
      p.spine({.left = 10}).neck({.up = 7, .left = 10}).head({.up = 6, .left = 10});
      coil(p, REST + 16 * wave(u), 1.2, -14);
      flutter(p, u * 4, 1.1);
    }, {.strides = BEATS, .speed = 0.0})},
    {"Dive", clip("Sink", "move", "swim", true, [](APose& p, double, double u) {
      // rolled up, chin on its chest: that is how a seahorse goes down
      p.up -= 30;
      p.spine({.arch = 16}).neck({.up = -13}).head({.up = -12});
      p.roll += 4 * wave(u);
      p.y += 0.008 * wave(u);
      coil(p, REST + 200 + 14 * wave(u));
      flutter(p, u * 3, 0.45);
    })},
    {"Rise", clip("Rise", "move", "swim", true, [](APose& p, double, double u) {
      // and stretched like a cork out of a bottle when it goes up
      p.up += 9;
      p.y += 0.014 * wave(u);
      p.spine({.arch = -8}).neck({.up = 10}).head({.up = 22 + 2 * wave(u - 0.2)});
      coil(p, -170 + 16 * wave(u - 0.2), 0.6);
      p.tail({.wave = 3, .at = u, .turns = 0.6});
      flutter(p, u * 5, 1.35);
      eyes(p, {8, 18}, {-8, 18});
    })},
    {"Dart", clip("Dart off", "move", 1.3, false, [](APose& p, double t) {
      // rolled up to a ball, and let go like a spring
      const double w = hold(t, 0, 0.18, 0.22, 0.34), go = hold(t, 0.22, 0.34, 0.6, 1.3);
      p.z += -0.05 * w + 0.3 * go;
      p.y += -0.03 * w + 0.03 * go;
      p.up += 10 * w - 46 * go;
      p.spine({.arch = 20 * w - 10 * go}).neck({.up = -16 * w + 20 * go}).head({.up = -12 * w + 20 * go});
      coil(p, REST + 210 * w - (REST + 140) * go, lerp(1.2, 0.5, go));
      flutter(p, t * 9, 1.4 * hold(t, 0.2, 0.3, 0.8, 1.3));
      p.blink(0.4 * w);
    }, {.marks = {{"go", 0.24}}})},
    {"Leap", std::nullopt},
    {"Eat", clip("Pick at the water", "eat", 4, true, [](APose& p, double t, double u, const ClipContext& a) {
      hover(p, u, 0.6);
      const auto at = {0.75, 1.75, 3.05};
      const double aim = each(at, [&](double q) { return hold(t, q - 0.45, q - 0.12, q - 0.03, q + 0.01); }), hit = each(at, [&](double q) { return hold(t, q - 0.02, q + 0.03, q + 0.08, q + 0.32); });
      p.left += keys(t, {{0, 0}, {0.4, 16}, {1, 16}, {1.5, -20}, {2.1, -20}, {2.7, 4}, {4, 0}});
      p.up -= 9 + 6 * aim - 3 * hit;
      p.neck({.up = -9 * aim + 6 * hit}).head({.up = -12 * aim + 15 * hit});
      p.z += 0.025 * hit;
      p.jaw(26 * hit);
      coil(p, REST + 24 * hit);
      flutter(p, u * rounds(a, 5));
      eyes(p, {30 * aim + 8 * wave(u), -10 * aim}, {-30 * aim + 8 * wave(u + 0.3), -10 * aim});
      p.blink(0.5 * hit);
    }, {.marks = {{"bite", 0.76}}})},
    {"Attack", clip("Butt with its crown", "fight", 1.15, false, [](APose& p, double t) {
      const double w = hold(t, 0, 0.26, 0.31, 0.42), s = hold(t, 0.31, 0.43, 0.52, 1.05);
      p.up += 20 * w - 34 * s;
      p.z += -0.07 * w + 0.17 * s;
      p.y += 0.02 * w;
      // the neck drawn back, the chin on the chest, and all of it let go at once
      p.spine({.arch = -14 * w + 16 * s}).neck({.up = 20 * w - 24 * s}).head({.up = -20 * w - 26 * s});
      coil(p, REST + 120 * w - 160 * s, lerp(1.2, 0.8, s));
      p.tail({.up = -14 * w + 26 * s});
      flutter(p, t * 8, 1.3);
      p.blink(0.8 * hold(t, 0.36, 0.43, 0.56, 0.75));
    }, {.marks = {{"hit", 0.45}}})},
    {"Threaten", clip("Rear up", "fight", 2.4, true, [](APose& p, double t, double u) {
      hover(p, u, 0.4);
      p.y += 0.02;
      p.up += 9;
      p.spine({.arch = -14}).neck({.up = 8}).head({.up = -24 + 3 * wave(u * 2), .left = 6 * wave(u)});
      coil(p, 20 + 60 * wave(u * 2), 1);
      p.tail({.sweep = 30 * wave(u * 2 + 0.2)});
      flutter(p, u * 14, 0.5);
      moveFin(p, "Dorsal", {.sweep = -14});
      moveFin(p, "Gill", {.flap = 34});
      p.jaw(12 * max(0, wave(t * 5))).blink(0.25);
      eyes(p, {26, -4}, {-26, -4});
    })},
    {"Hurt", clip("Hit", "fight", 0.9, false, [](APose& p, double t) {
      const double k = keys(t, {{0, 0}, {0.09, 1}, {0.26, 0.7}, {0.62, -0.1}, {0.9, 0}});
      p.x -= 0.05 * k;
      p.z -= 0.07 * k;
      p.up += 24 * k;
      p.roll += 13 * k;
      p.spine({.arch = 26 * k}).neck({.up = -12 * k}).head({.up = 24 * hold(t, 0, 0.07, 0.12, 0.3) - 8 * k});
      coil(p, REST + 200 * max(0, k));
      flutter(p, t * 8, 0.8);
      p.jaw(18 * hold(t, 0, 0.07, 0.2, 0.45)).blink(hold(t, 0, 0.13, 0.3, 0.46));
    })},
    {"Die", clip("Keel over", "fight", 3.4, false, [](APose& p, double t) {
      const double k = keys(t, {{0.5, 0}, {1.6, 1.05}, {2.1, 0.97}, {2.6, 1.01}, {3, 1}}), limp = ramp(t, 0.6, 2.4), hit = keys(t, {{0, 0}, {0.12, 1}, {0.5, 0.4}, {0.9, 0}});
      p.up += 16 * hit;
      p.spine({.arch = 20 * hit});
      coil(p, REST * (1 - limp) + 180 * hit);
      flutter(p, t * 6, 1 - limp);
      dead(p, k, limp);
      p.y += -0.05 * hold(t, 0.4, 1, 1.4, 2.6);
      p.jaw(14 * hold(t, 0, 0.1, 0.4, 0.8));
    }, {.into = "Dead", .marks = {{"over", 1.5}}})},
    {"Dead", clip("Float dead", "fight", 5, true, [](APose& p, double, double u) {
      dead(p, 1, 1);
      p.y += 0.013 * wave(u);
      p.roll += 4 * wave(u + 0.3);
      p.up += 2 * wave(u + 0.55);
      coil(p, 8 * wave(u));
    })},
    {"Sleep", clip("Sleep, holding on", "rest", 7, true, [](APose& p, double, double u) {
      p.up -= 8 - 3 * wave(u);
      p.roll += 7 * wave(u + 0.22);
      p.spine({.arch = 12}).neck({.up = -13 + 1.6 * wave(u * 2)}).head({.up = -21 + 1.6 * wave(u * 2 - 0.1), .tilt = 5 * wave(u)});
      flutter(p, u * 7, 0.16);
      p.jaw(2 + 2 * wave(u * 2)).blink(1);
      hang(p);
    })},
    {"Call", clip("Click its crown", "voice", 2.3, false, [](APose& p, double t, double u, const ClipContext& a) {
      // the back of its skull snaps against its crown: tk, tk-tk. Far-reaching, for the size of it
      const auto at = {0.55, 1.05, 1.3};
      const double wind = each(at, [&](double q) { return hold(t, q - 0.2, q - 0.05, q - 0.02, q); }), snap = each(at, [&](double q) { return hold(t, q - 0.015, q + 0.015, q + 0.05, q + 0.18); }), up = pow(sin(PI * clamp(u, 0, 1)), 0.7);
      p.y += 0.018 * snap;
      p.up += 5 * up;
      p.spine({.arch = -6 * up}).neck({.up = -9 * wind + 8 * snap}).head({.up = -13 * wind + 25 * snap});
      p.jaw(15 * snap);
      coil(p, REST - 60 * snap + 30 * wind);
      flutter(p, u * rounds(a, 5), 0.9);
      moveFin(p, "Gill", {.flap = 22 * snap});
      p.blink(0.6 * snap);
    }, {.marks = {{"call", 0.55}, {"call2", 1.05}, {"call3", 1.3}}})},
    {"Happy", clip("Bounce", "feel", 2.4, true, [](APose& p, double, double u) {
      // up on an unrolled tail, down on a rolled one, like a toy on a spring
      const double b = wave(u * 3);
      p.y += 0.05 * b;
      p.roll += 11 * wave(u + 0.1);
      p.left += 18 * wave(u);
      p.spine({.arch = -8 * b}).neck({.up = 7 * wave(u * 3 - 0.1)}).head({.up = 9 * wave(u * 3 - 0.2) + 4, .tilt = 9 * wave(u)});
      coil(p, REST - 110 * wave(u * 3 - 0.08));
      flutter(p, u * 12, 1.2);
      p.jaw(8 + 4 * b).blink(0.42);
    })},
    {"Scared", clip("Make itself small", "feel", 2.4, true, [](APose& p, double t, double u) {
      const double j = wave(t * 10);
      p.z -= 0.05;
      p.up -= 3;
      p.x += 0.0025 * j;
      p.spine({.arch = 27}).neck({.up = -19}).head({.up = -17 + 0.7 * j});
      coil(p, REST + 270 + 6 * wave(u));
      flutter(p, u * 12, 0.45);
      moveFin(p, "Gill", {.flap = -8, .sweep = 18});
      eyes(p, {24 * wave(u), 14}, {24 * wave(u + 0.35), 14});
      p.blink(0.7 * hold(t, 1.1, 1.18, 1.26, 1.4));
    })},
    {"Beached", clip("Flop on the shore", "feel", 2.4, true, [](APose& p, double t, double u) {
      // on its side, and the tail slaps the sand
      const double k = hold(t, 0.2, 0.34, 0.42, 0.75) + 0.8 * hold(t, 1.1, 1.22, 1.3, 1.6);
      p.lie = 1;
      p.sink = 0.006 - 0.02 * hold(t, 0.4, 0.48, 0.52, 0.62);
      p.roll += 86;
      p.left += 5 * wave(u);
      p.spine({.arch = 6 + 14 * k}).neck({.up = 8 * k}).head({.up = 12 * k});
      coil(p, 30 + 170 * k - 120 * (hold(t, 0.55, 0.72, 0.85, 1.05) + hold(t, 1.45, 1.6, 1.75, 2)));
      flutter(p, u * 8, 0.5);
      p.jaw(8 + 8 * wave(u * 3)).blink(blinks(t, 2));
    })},

    {"Drift", clip("Drift", "stand", 9, true, [](APose& p, double, double u) {
      // it lets the sea do it: round once, over to one side and to the other, the tail rolled in and out by nothing but water
      p.left += 360 * u;
      p.y += 0.03 * wave(u * 2) + 0.012 * wave(u * 3 + 0.2);
      p.x += 0.05 * wave(u);
      p.roll += 17 * wave(u * 2 + 0.1);
      p.up += 11 * wave(u + 0.3) - 6;
      p.spine({.arch = 7 * wave(u * 2 + 0.4), .left = 9 * wave(u + 0.2)}).neck({.up = 6 * wave(u * 2 + 0.2)}).head({.up = 6 * wave(u * 2 + 0.05), .tilt = 7 * wave(u * 2)});
      coil(p, 40 + 95 * wave(u * 2 - 0.1), 1, 16 * wave(u));
      p.tail({.sweep = 14 * wave(u + 0.1)});
      flutter(p, u * 9, 0.25);
      p.blink(0.45 + 0.2 * wave(u * 2));
    }, {.speed = 0.03})},
    {"HoldOn", clip("Hold on to a twig", "tricks", 6, true, [](APose& p, double t, double u) {
      // the current comes and goes, and everything it has gives way but the tail
      const double gust = 0.55 * wave(u) + 0.45 * wave(u * 2 + 0.15);
      p.up += 13 * gust;
      p.roll += 12 * wave(u + 0.3);
      p.left += 10 * wave(u + 0.55);
      p.spine({.arch = -9 * gust, .left = 6 * wave(u + 0.4)}).neck({.up = 5 * wave(u - 0.1)}).head({.up = -8 * wave(u - 0.18), .left = 8 * wave(u + 0.5)});
      flutter(p, u * 18, 0.7);
      eyes(p, {16 * wave(u), 6}, {16 * wave(u + 0.4), -4});
      p.blink(blinks(t, 2.4, 4.7));
      hang(p);
    })},
    {"Bow", clip("Bow", "tricks", 3, false, [](APose& p, double t, double u, const ClipContext& a) {
      // a courtier's: up first, a small one with the head, and then from the hips, one fin held out
      const double up = hold(t, 0, 0.4, 0.5, 0.8), b = keys(t, {{0.6, 0}, {1.25, 1.04}, {1.5, 0.98}, {2, 1}, {2.6, 0}});
      p.y += 0.02 * up - 0.02 * b;
      p.up += 7 * up - 30 * b;
      p.spine({.arch = -9 * up + 27 * b}).neck({.up = 9 * up - 23 * b}).head({.up = 5 * up - 26 * b, .tilt = 6 * b});
      coil(p, REST - 80 * up + 170 * b);
      p.tail({.up = 20 * b});
      flutter(p, u * rounds(a, 4.5), 0.8 - 0.4 * b);
      moveFin(p, "Gill", {.flap = 44 * b, .sweep = -10 * b}, 'L');
      moveFin(p, "Gill", {.flap = -8 * b, .sweep = 26 * b}, 'R');
      p.blink(0.85 * hold(t, 1, 1.3, 1.9, 2.3));
    }, {.marks = {{"low", 1.35}}})},
    {"CourtshipDance", clip("Dance at dawn", "tricks", 8, true, [](APose& p, double t, double u) {
      // a bow to each other, round and up on a stretched tail, a quiver at the top, and down again the other way round
      const double nod = hold(t, 0.1, 0.5, 0.75, 1.2), rise = keys(t, {{0.9, 0}, {3.2, 1}, {4.6, 1}, {7, 0}}), spin = keys(t, {{1, 0}, {3.3, 1}, {4.5, 1}, {7, 0}}), top = hold(t, 3, 3.4, 4.4, 4.9), sway = wave(t * 0.75) * hold(t, 1, 1.6, 6.4, 7);
      p.left += 720 * spin;
      p.y += 0.2 * rise - 0.04 * nod;
      p.x += 0.05 * sin(TAU * 2 * spin) * rise;
      p.up += -20 * nod + 7 * top;
      p.roll += 9 * sway;
      p.spine({.arch = 16 * nod - 14 * top}).neck({.up = -20 * nod + 12 * top}).head({.up = -26 * nod - 12 * top + 6 * sway});
      coil(p, REST + 110 * nod - (REST + 130) * rise * (1 - 0.35 * top), lerp(1.2, 0.7, rise));
      p.tail({.sweep = 16 * sway});
      p.x += 0.0035 * wave(t * 9) * top;
      p.roll += 1.6 * wave(t * 9) * top;
      flutter(p, u * 40, 1 + 0.4 * top);
      moveFin(p, "Gill", {.flap = 24 * top});
      p.blink(0.5 * top + 0.4 * nod);
    })},
    {"Snick", clip("Suck in a shrimp", "eat", 2.6, false, [](APose& p, double t, double u, const ClipContext& a) {
      // it comes nearer by a hair at a time, both eyes on it. Then it has already happened
      const double aim = hold(t, 0.1, 0.9, 1.36, 1.4), hit = hold(t, 1.38, 1.43, 1.5, 1.85), glad = hold(t, 1.8, 2, 2.2, 2.5);
      p.up -= 11 * aim - 5 * hit;
      p.z += 0.03 * aim + 0.02 * hit;
      p.spine({.arch = 5 * aim}).neck({.up = -13 * aim + 9 * hit}).head({.up = -15 * aim + 19 * hit + 8 * glad * wave(t * 2.6)});
      p.jaw(30 * hold(t, 1.37, 1.41, 1.47, 1.6) + 5 * max(0, wave(t * 3)) * glad);
      coil(p, REST + 50 * aim - 40 * hit + 40 * glad * wave(t * 2.6));
      flutter(p, u * rounds(a, 4), 1 - 0.75 * aim);
      eyes(p, {42 * aim, -8 * aim}, {-42 * aim, -8 * aim});
      p.blink(0.55 * hit + 0.5 * glad);
      // (into the mouth by growing small: its bone is there)
      show(p, "Prey", hold(t, 0.06, 0.24, 1.38, 1.45));
      p.turn("Prey", 0, 14 * wave(t * 1.7), 9 * wave(t * 2.3));
    }, {.marks = {{"snick", 1.4}}})},
    {"Brood", clip("Let the young out to play", "tricks", 7, false, [](APose& p, double t, double u, const ClipContext& a) {
      // the father carries them: he folds himself together three times, each time a handful shoots out of the pouch; they tumble about him, and at a click they are back in
      const auto at = {0.9, 1.7, 2.5};
      const double push = each(at, [&](double q) { return hold(t, q - 0.35, q, q + 0.08, q + 0.4); }), back = hold(t, 0, 0.4, 0.5, 0.7), call = hold(t, 5.35, 5.45, 5.55, 5.9), proud = hold(t, 3, 3.5, 5, 5.3);
      p.up += 7 * back - 12 * push + 5 * proud;
      p.spine({.arch = -8 * back + 26 * push - 7 * proud}).neck({.up = -9 * push + 5 * proud}).head({.up = -11 * push + 20 * call - 13 * proud, .left = 16 * wave(t * 0.4) * proud});
      p.tail({.up = -16 * push});
      coil(p, REST + 90 * push);
      p.jaw(12 * call);
      flutter(p, u * rounds(a, 4.5));
      eyes(p, {22 * wave(t * 0.5) * proud, -14 * proud}, {22 * wave(t * 0.5 + 0.3) * proud, -14 * proud});
      int i = 0;
      for (double q : at) {
        const Str some = "Brood" + text(i + 1);
        show(p, some, keys(t, {{q - 0.05, 0}, {q + 0.22, 0.95}, {q + 0.6, 1}, {5.45, 1}, {5.95 + 0.1 * i, 0}}));
        p.turn(some, 16 * wave(t * 0.37 + i * 0.3), (i % 2 ? -1 : 1) * 26 * (t - q) * hold(t, q, q + 0.2, 9, 10), 9 * wave(t * 0.6 + i * 0.4));
        i++;
      }
      p.blink(0.7 * push + 0.4 * proud);
    }, {.marks = {{"out", 0.95}, {"back", 5.5}}})},
    {"Gallop", clip("Gallop, as it has seen it done", "tricks", 0.9, true, [](APose& p, double, double u) {
      // a rocking horse without the rockers
      p.up += 19 * wave(u) - 8;
      p.y += 0.035 * wave(u + 0.28);
      p.z += 0.03 * wave(u + 0.5);
      p.spine({.arch = 9 * wave(u + 0.5)}).neck({.up = -13 * wave(u - 0.08)}).head({.up = -13 * wave(u - 0.16) - 6});
      coil(p, REST - 10 + 70 * wave(u + 0.35));
      p.tail({.up = 12 * wave(u + 0.45)});
      flutter(p, u * 4, 1.2);
      p.blink(0.2);
    }, {.speed = 0.12})},
  };
}

// ---- what it wears ----------------------------------------------------------------------------------------------------------------------------
// (`flank` and `rig` of the swimmers think of a body that lies along Z: here everything goes by the line it is built on)
/** A place on the skin itself, by where along the line it is and how far round (`Shape::on`), `out` from it; on its right side with `g` -1. */
Place skinOn(Kit& k, const Shape& s, double u, double round, double out = 0, int g = 1) {
  const Point e = s.at(u);
  const Vec3 on = s.on(u, round);
  Vec3 d = on.clone().sub(e.p);
  d.x *= g;
  d.normalize();
  const Vec3 p = orElse(k.flesh.hit(e.p, d), on).addScaledVector(d, out);
  return {p, d, k.skinAt(p)};
}
/** Degrees round it (`Shape::on`) for an angle that goes all the way round, and whether that is its left side. */
double roundOf(double w) { return atan2(sin(w), abs(cos(w))) / DEG; }
int sideOf(double w) { return cos(w) < 0 ? -1 : 1; }
/** How high in the head its middle is, so far ahead. */
double core(double ahead) { return lerp(0.046, 0.029, smoothstep(0.03, 0.1, ahead)); }
/** A place on the head: from a point inside it straight out, `a` degrees from the top to its left; `far` away, or on the skin there if that is no more than `most`. */
Place brow(Kit& k, const Shape& s, double ahead, double a, double out = 0, double most = 9, const Opt<double>& far = {}) {
  const double up = core(ahead);
  const Vec3 c = s.head(0, up, ahead), d = s.head(0, up + 1, ahead).sub(c).normalize().multiplyScalar(cos(a * DEG)).add(Vec3(sin(a * DEG), 0, 0));
  double l = 0.02;
  if (far) l = *far;
  else if (const auto h = k.flesh.hit(c, d)) l = h->distanceTo(c);
  return {c.clone().addScaledVector(d, min(l, most * s.size) + out), d, k.on("Head")};
}
/** `n` + 1 points of a smooth line through some. */
List<Vec3> curveOf(const List<Vec3>& pts, int n) { const Curve c = curve(pts); return filled(n + 1, [&](int i) { return c(double(i) / n); }); }
/** Between bones: `f` of the way along a row of them. */
Skin mixed(const List<Skin>& list, double f) {
  const int last = int(list.size()) - 1, i = min(last - 1, toInt(floor(f * last)));
  const double g = f * last - i;
  Skin out = list[i];
  for (size_t j = 0; j < out.size(); j++) out[j] = float(lerp(out[j], list[i + 1][j], g));
  return out;
}
/** Where a strap that goes round behind its eyes and under its throat is, `a` degrees round the head from the top. */
double throat(double a) { const double c = -cos(a * DEG); return c < 0 ? -0.013 * c : 0.05 * pow(c, 1.4); }
struct PlateOptions {
  /** The channel of the hem round it, and how much of `thick` that is. */
  Str hem;
  /** It closes on itself across. */
  bool ring = false;
  double fat = 0.72;
};
/** Cloth, leather or plate laid over places: `at(u, v)` across and along, `thick`. Its outside's places come back, [along][across]. */
template <class At> List<List<Place>> plate(Kit& k, std::string_view ch, int cols, int rows, double thick, const At& at, const PlateOptions& o = {}) {
  const int n = o.ring ? cols : cols + 1;
  auto G = filled(rows + 1, [&](int i) { return filled(n, [&](int j) { return at(double(j) / cols, double(i) / rows); }); });
  const auto skin = [&](int i, int j) -> const Skin& { return G[i][j].skin; };
  for (int side : {1, -1}) {
    Floats P, H;
    for (const auto& r : G) for (const Place& q : r) {
      const Vec3 p = q.p.clone().addScaledVector(q.n, side > 0 ? thick : 0);
      P.insert(P.end(), {float(p.x), float(p.y), float(p.z)});
      H.insert(H.end(), {float(q.n.x * side), float(q.n.y * side), float(q.n.z * side)});
    }
    addGrid(k.sink(ch), rows + 1, n, P, skin, {.closed = o.ring, .hint = &H});
  }
  List<List<Place>> edges;
  if (o.ring) edges = {G[0], G[rows]};
  else {
    List<Place> e = G[0];
    for (int i = 1; i < rows; i++) e.push_back(G[i].back());
    e.insert(e.end(), G[rows].rbegin(), G[rows].rend());
    for (int i = rows - 1; i > 0; i--) e.push_back(G[i][0]);
    edges.push_back(std::move(e));
  }
  for (const auto& e : edges)
    sweep(k.sink(o.hem.empty() ? ch : o.hem), mapped(e, [&](const Place& q) { return Vec3(q.p.clone().addScaledVector(q.n, thick * 0.5)); }), thick * (o.hem.empty() ? 0.56 : o.fat),
      [&](const Vec3&, double f) { return e[size_t(round(f * double(e.size()))) % e.size()].skin; }, {.closed = true, .cols = 6});
  for (auto& r : G) for (Place& q : r) q.p.addScaledVector(q.n, thick);
  return G;
}
/** One column of what `plate` gives back, from row `i0` to before `i1`. */
List<Place> column(const List<List<Place>>& G, int i0, int i1, int j) { return filled(i1 - i0, [&](int i) { return G[i0 + i][j]; }); }
/** A band round it at `u`. */
List<List<Place>> belt(Kit& k, const Shape& s, std::string_view ch, double u, double wide, double thick) {
  return plate(k, ch, k.n(30), 2, thick, [&](double a, double v) { const double w = a * TAU; return skinOn(k, s, u + (v - 0.5) * wide, roundOf(w), 0.0012, sideOf(w)); }, {.ring = true});
}
/** The shell of a scallop, its hinge at the origin of `m`, spread along +Z, its back up. */
void scallop(Kit& k, std::string_view ch, const Mat4& m, double r, const Skin& skin, int ribs = 7) {
  const Vec3 up = Vec3(0, 1, 0).transformDirection(m);
  sheet(k.sink(ch), 6, ribs * 4, [&](double u, double v, Vec3& p) {
    const double x = u * 2 - 1, a = x * 1.22, w = 0.5 + 0.5 * cos(u * ribs * TAU + PI), q = r * v * (1 + 0.055 * w * v) * (1 - 0.06 * pow(x, 2));
    p.set(sin(a) * q, r * (0.42 * sin(PI * min(1, v * 0.86 + 0.06)) * (1 - 0.55 * pow(x, 2)) + 0.07 * w * v), cos(a) * q).applyMatrix4(m);
  }, [&](const Vec3&) { return skin; }, up);
  k.cord(ch, {at3(m, -r * 0.3, r * 0.05, r * 0.02), at3(m, 0, r * 0.1, -r * 0.03), at3(m, r * 0.3, r * 0.05, r * 0.02)}, Girth(r * 0.05, r * 0.11), skin, {.cols = 6, .up = up});
}
/** A seam: short stitches along places. */
void stitches(Kit& k, std::string_view ch, const List<Place>& line, double r) {
  for (size_t i = 0; i + 1 < line.size(); i += 2) {
    const Place &a = line[i], &b = line[i + 1];
    k.cord(ch, {a.p, a.p.clone().lerp(b.p, 0.5).addScaledVector(a.n, r * 0.5), b.p}, r, a.skin, {.cols = 4});
  }
}
/** A place a little further out: where a buckle lies. */
RingPoint over(const Place& q, double up) { return {q.p.clone().addScaledVector(q.n, up), q.n}; }

void chanfron(Kit& k) {
  const Shape& s = shape(k.traits);
  const double z = s.size, t = 0.0034 * z, end = max(0.062, s.snout - 0.03), er = s.er / z;
  const Skin sk = k.on("Head");
  // it goes round the eyes: wide behind them, narrow between them, wide again over the nose
  const auto half = [&](double a) {
    const double wide = lerp(70, 84, smoothstep(0.02, 0.09, a));
    return wide - (wide - clamp(80 - (er * 1.42) / 0.041 / DEG, 14, 50)) * exp(-pow((a - 0.046) / (er * 1.12), 4));
  };
  constexpr int nu = 24, nv = 34;
  const auto on = [&](double u, double v, const Opt<double>& far = {}) {
    const double a = lerp(-0.03, end, v);
    return brow(k, s, a, (u * 2 - 1) * half(a) * (1 - 0.35 * smoothstep(0.86, 1, v)), 0.0036 * z, a < 0.03 ? 0.052 : 9, far);
  };
  // (it is beaten out over the highest of what is under it and near: a wart, the ridge over an eye)
  using Table = std::array<std::array<double, nu + 1>, nv + 1>;
  const auto around = [&](const Table& m, const auto& f) {
    Table to;
    for (int i = 0; i <= nv; i++) for (int j = 0; j <= nu; j++) {
      std::array<double, 9> l;
      for (int a = 0; a < 3; a++) for (int b = 0; b < 3; b++) l[a * 3 + b] = m[std::clamp(i + a - 1, 0, nv)][std::clamp(j + b - 1, 0, nu)];
      to[i][j] = f(l);
    }
    return to;
  };
  Table raw;
  for (int i = 0; i <= nv; i++) for (int j = 0; j <= nu; j++) {
    const double v = double(i) / nv, f = lerp(-0.03, end, v);
    raw[i][j] = on(double(j) / nu, v).p.distanceTo(s.head(0, core(f), f)) - 0.0036 * z;
  }
  const Table high = around(raw, [](const auto& l) { return *std::max_element(l.begin(), l.end()); });
  const Table far = around(high, [](const auto& l) { double sum = 0; for (double v : l) sum += v; return sum / 9; });
  const auto at = [&](double u, double v) {
    const double x = u * nu, y = v * nv;
    const int i = min(nv - 1, toInt(floor(y))), j = min(nu - 1, toInt(floor(x)));
    return on(u, v, lerp(lerp(far[i][j], far[i][j + 1], x - j), lerp(far[i + 1][j], far[i + 1][j + 1], x - j), y - i));
  };
  const auto lifted = [&](double u, double v, double up) { const Place q = at(u, v); return Vec3(q.p.clone().addScaledVector(q.n, up)); };
  const auto G = plate(k, "steel", 24, 34, t, at, {.hem = "brass", .fat = 0.95});
  // a ridge down the middle, with plates that overlap on the nose
  strand(k, "brass", filled(9, [&](int i) { return lifted(0.5, lerp(0.44, 0.98, i / 8.0), t + t * 0.3); }), [&](double f) { return Girth(t * lerp(1.3, 0.8, f), t * lerp(1.5, 0.9, f)); }, sk, {.cols = 6});
  for (double v : {0.66, 0.77, 0.88}) if (lerp(-0.03, end, v) > 0.07)
    sweep(k.sink("steel"), filled(11, [&](int i) { return lifted(lerp(0.03, 0.97, i / 10.0), v + 0.012 * cos((i / 10.0 - 0.5) * PI), t * 1.05); }), t * 0.6, sk, {.cols = 5, .caps = true});
  constexpr int rivets[][2] = {{1, 2}, {1, 22}, {9, 2}, {9, 22}, {29, 2}, {29, 22}, {33, 7}, {33, 17}};
  for (const auto& [i, j] : rivets) k.bead("brass", over(G[i][j], t * 0.2).p, t * 0.85, sk, {.rows = 4, .cols = 7});
  // the shell on its brow
  const Place q = at(0.5, 0.42);
  const Vec3 above = at(0.5, 0.3).p;
  scallop(k, "brass", stud(over(q, t * 1.3).p, q.n, above.clone().sub(q.p)), 0.025 * z, sk, 5);
  // a collar round the crown, and the strap under its chin with the buckle on the left
  if (k.b("crown") * s.b.crown > 0.05) hoop(k, "brass", stud(s.head(0, 0.1015, -0.0075), s.way(0, 1, -0.12)), 0.0245 * z, 0.001 * z, t * 1.05, sk);
  const auto chin = mapped(List<double>{68, 90, 110, 132, 156, 180, 204, 228, 250, 270, 292}, [&](double a) { return brow(k, s, throat(a), a, t * 0.7); });
  sweep(k.sink("strap"), curveOf(mapped(chin, [](const Place& e) { return e.p; }), 28), Girth(0.0052 * z, t * 0.6), sk, {.cols = 6, .caps = true, .up = s.way(0, 0, 1)});
  buckle(k, "brass", over(chin[2], t * 0.7), 0.0125 * z, chin[3].p.clone().sub(chin[1].p), sk);
  // the holder at the back, and five feathers out of it that nod backwards
  const Mat4 hm = stud(brow(k, s, -0.034, 0, 0, 0.052).p, s.way(0, 0.75, -0.65), {0, 0, 1});
  lathe(k.sink("brass"), times(z, {{0.0075, -0.012}, {0.0078, 0.004}, {0.0062, 0.009}, {0.0092, 0.018}, {0.0098, 0.02}, {0.007, 0.02}}), hm, sk, {.cols = 10});
  struct Feather { double a, len; bool pale; };
  constexpr Feather feathers[] = {{0, 0.125, false}, {-26, 0.105, true}, {26, 0.105, true}, {-13, 0.085, true}, {13, 0.085, false}};
  for (int i = 0; i < 5; i++) {
    const auto& [a, len, pale] = feathers[i];
    const double l = len * z;
    const Mat4 m = shift(hm, 0, 0.014 * z, i > 2 ? 0.003 * z : 0, i > 2 ? 14 : 0, 0, a);
    const auto way = [&](double f) { return at3(m, 0, l * sin(f * 1.75) * 0.62, -l * (1 - cos(f * 1.9)) * 0.62); };
    const Vec3 side = Vec3(1, 0, 0).transformDirection(m);
    const auto up = [&](double f, double by) { return Vec3(Vec3().crossVectors(side, way(f + by).sub(way(f - by))).normalize()); };
    strand(k, pale ? "pale" : "plume", mapped(List<double>{0, 0.2, 0.4, 0.6, 0.8, 1}, way), [&](double f) {
      const double w = l * 0.15 * pow(sin(PI * min(1, 0.1 + f * 0.82)), 0.7) * (1 + 0.13 * sin(f * 24));
      return Girth(w * 0.42, w);
    }, sk, {.cols = 9, .up = Vec3().crossVectors(side, way(0.6).sub(way(0.4))).normalize()});
    strand(k, pale ? "plume" : "pale", mapped(List<double>{0.05, 0.25, 0.45, 0.65, 0.82}, [&](double f) { return Vec3(way(f).addScaledVector(up(f, 0.05), -l * 0.055)); }), [&](double f) { return Girth(l * lerp(0.022, 0.008, f)); }, sk, {.cols = 5});
  }
}

void bridle(Kit& k) {
  const Shape& s = shape(k.traits);
  const double z = s.size, t = 0.0032 * z, w = 0.0115 * z, nose = max(0.071, 0.045 + (s.snout - 0.045) * 0.5);
  const Skin sk = k.on("Head");
  const auto N = plate(k, "strap", 26, 2, t, [&](double u, double v) { const double a = u * 360; return brow(k, s, nose + (v - 0.5) * w, a, 0.0012 * z); }, {.ring = true});
  sweep(k.sink("strap"), filled(24, [&](int i) { return brow(k, s, throat(i * 15), i * 15, t * 0.7).p; }), Girth(w * 0.42, t * 0.62), sk, {.closed = true, .cols = 6, .up = s.way(0, 0, 1)});
  stitches(k, "thread", N[1], 0.0009 * z);
  const V3 J = k.j("Neck1");
  const double u1 = s.near(J[1], J[2]).u;
  // the cheek straps under its eyes, the brass rings at the mouth, a rosette behind each eye, and the reins from the rings over its cheeks to its nape
  k.sides([&](int g) {
    const auto q = [&](double ahead, double a, double out) { return brow(k, s, ahead, g > 0 ? a : 360 - a, out); };
    const auto way = mapped(List<double>{0, 0.2, 0.4, 0.6, 0.8, 1}, [&](double f) { return q(lerp(nose, -0.002, f), lerp(98, 102, f) + 22 * pow(sin(PI * f), 0.8), t * 0.8); });
    sweep(k.sink("strap"), curveOf(mapped(way, [](const Place& e) { return e.p; }), 18), Girth(t * 0.55, w * 0.36), sk, {.cols = 6, .caps = true, .up = Vec3(g, -0.35, 0).normalize()});
    const Place r = q(nose, 100, t * 1.7);
    const Mat4 rm = stud(r, {0, 0, 1});
    const double R = 0.0088 * z;
    k.cord("brass", filled(15, [&](int i) { return at3(rm, cos((i / 14.0) * TAU) * R, 0, sin((i / 14.0) * TAU) * R); }), t * 0.62, sk, {.cols = 6});
    const Place o = q(-0.002, 98, t * 1.4);
    const Mat4 om = stud(o, {0, 1, 0});
    const int petals = 10;
    const double Q = 0.0145 * z;
    const auto rosette = [&](std::string_view ch, double f, double y, double lift) {
      sheet(k.sink(ch), 3, petals * 3, [&](double u, double v, Vec3& p) {
        const double a = u * TAU, e = cos(a * petals);
        p.set(cos(a) * Q * f * v * (1 + 0.09 * e), y * z + Q * (lift * v + 0.07 * v * e), sin(a) * Q * f * v * (1 + 0.09 * e)).applyMatrix4(om);
      }, [&](const Vec3&) { return sk; }, o.n);
    };
    rosette("blue", 1, 0, 0.1);
    rosette("rosette", 0.7, 0.0016, 0.16);
    k.bead("brass", at3(om, 0, Q * 0.2, 0), Q * 0.3, sk, {.rows = 5, .cols = 9});
    buckle(k, "brass", over(way[3], t * 0.4), w * 0.85, way[4].p.clone().sub(way[2].p), sk);
    // (over the small fin, not through it)
    const Place e0 = skinOn(k, s, u1 * 0.7, -30, 0.006 * z, g);
    const Place e1 = skinOn(k, s, u1 * 1.15, -62, 0.0035 * z, g);
    const Place e2 = skinOn(k, s, u1 * 1.35, -88, 0.0035 * z, g);
    const List<Skin> hs{sk, sk, sk, e0.skin, e1.skin, e2.skin};
    sweep(k.sink("strap"), curveOf({over(r, t * 0.4).p, s.head(0.05 * g, 0.022, 0.05), s.head(0.053 * g, 0.058, -0.008), e0.p, e1.p, e2.p}, 30), Girth(t * 0.5, w * 0.24), [&](const Vec3&, double f) { return mixed(hs, f); }, {.cols = 6, .caps = true, .up = Vec3(g, 0.2, 0).normalize()});
  });
  const Place knot = skinOn(k, s, u1 * 1.37, -90, 0.005 * z);
  k.bead("strap", knot.p, {0.007 * z, 0.0075 * z, 0.0065 * z}, knot.skin, {.rows = 6, .cols = 9});
  for (int g : {1, -1}) {
    const Place q = skinOn(k, s, u1 * 1.62, -84, 0.004 * z, g);
    const List<Skin> hs{knot.skin, q.skin};
    sweep(k.sink("strap"), curveOf({knot.p, knot.p.clone().lerp(q.p, 0.5).addScaledVector(knot.n, 0.004 * z), q.p}, 6), Girth(t * 0.45, w * 0.26), [&](const Vec3&, double f) { return mixed(hs, f); }, {.cols = 6, .caps = true, .up = knot.n});
  }
}

void saddle(Kit& k) {
  const Shape& s = shape(k.traits);
  const Skin sk = k.on(k.need("saddle").bone);
  const V3 C = k.j("Chest");
  const double u0 = s.near(C[1], C[2]).u * 0.98;
  const Point e = s.at(u0);
  const double R = e.thick(), t = R * 0.055, reach = 92, length = R * 1.42;
  // where a place of it is: `x` from the middle of its back round to a side, `v` along it
  const auto along = [&](double x, double v) { return u0 + (v - 0.5) * 2 * length * (1 - 0.13 * smoothstep(0.75, 1, abs(x))); };
  const auto firm = [&](double x, double v, double out) {
    const double u = along(x, v), a = -90 + abs(x) * reach;
    Vec3 q = s.on(u, a, R * 0.27 + out), n = s.on(u, a, 1).sub(s.on(u, a)).normalize();
    if (x < 0) q.x *= -1, n.x *= -1;
    return Place{q, n, sk};
  };
  const auto quilt = [&](double x, double v, double out) {
    const double u = along(x, v), a = -90 + abs(x) * reach;
    Place q = skinOn(k, s, u, a, 0, x < 0 ? -1 : 1);
    const Vec3 p = s.at(u).p;
    q.p = p.clone().addScaledVector(q.n, s.on(u, a, R * 0.09).distanceTo(p) + out);
    return q;
  };
  // the blanket: to the middle of its sides, with a border
  plate(k, "cloth", 24, 12, t, [&](double u, double v) { return quilt(u * 2 - 1, v, R * 0.02); }, {.hem = "trim", .fat = 1.1});
  for (int g : {1, -1}) for (double v : {0.1, 0.9}) sweep(k.sink("trim"), filled(12, [&](int i) { return quilt(g * lerp(0.05, 0.93, i / 11.0), v, R * 0.02 + t).p; }), t * 0.42, [&](const Vec3& p) { return k.skinAt(p); }, {.cols = 5, .caps = true});
  // two girths, buckled in front
  for (double v : {0.24, 0.76}) {
    const auto B = belt(k, s, "dark", u0 + (v - 0.5) * 2 * length * 0.86, R * 0.2, t * 0.8);
    const double n = double(B[1].size());
    const Place &q = B[1][size_t(round(n * 0.17))], &next = B[1][size_t(round(n * 0.2))];
    buckle(k, "brass", over(q, t * 0.4), R * 0.27, next.p.clone().sub(q.p));
  }
  // the flaps, cut round below, and the seat: hollow in the middle, a shelf at its lower end, a pommel at the upper one
  for (int g : {1, -1}) {
    const auto F = plate(k, "dark", 9, 12, t * 0.9, [&](double u, double v) {
      const double f = (v - 0.5) * 2, x = lerp(0.12, 0.2 + 0.6 * sqrt(max(0, 1 - pow(abs(f), 3.2))), u);
      return firm(g * x, 0.5 + f * 0.36, t * 0.5);
    }, {.hem = "dark"});
    stitches(k, "thread", column(F, 1, 12, 8), t * 0.2);
  }
  const auto S = plate(k, "leather", 14, 22, t * 0.5, [&](double u, double v) {
    const double x = u * 2 - 1, f = (v - 0.5) * 2, low = smoothstep(0.4, 0.95, f), high = smoothstep(0.55, 0.98, -f), wide = lerp(0.36, 0.5, smoothstep(-0.6, 0.8, f)), rim = (1 - pow(abs(x), 3.5)) * (1 - pow(abs(f), 14));
    Place q = firm(x * wide, 0.5 + f * 0.38, t * 0.6);
    q.p.addScaledVector(e.n, -rim * R * (0.17 + 0.95 * low * (1 - 0.3 * x * x) + 0.36 * high * (1 - 0.8 * x * x))).addScaledVector(e.t, -rim * R * 0.3 * low);
    return q;
  }, {.hem = "dark", .fat = 1.6});
  sweep(k.sink("dark"), filled(11, [&](int i) { return S[21][size_t(round(lerp(2, 12, i / 10.0)))].p; }), t * 0.5, sk, {.cols = 6, .caps = true});
  for (int j : {3, 11}) stitches(k, "thread", column(S, 5, 16, j), t * 0.2);
  // the horn, wound with cord
  const Mat4 hm = stud(S[2][7].p, e.n.clone().negate().addScaledVector(e.t, -0.55), {0, 1, 0});
  lathe(k.sink("dark"), times(R, {{0.1, -0.12}, {0.085, 0.1}, {0.08, 0.2}, {0.13, 0.27}, {0.145, 0.32}, {0.11, 0.37}, {0, 0.385}}), hm, sk, {.cols = 12});
  hoop(k, "brass", hm, R * 0.145, R * 0.315, t * 0.3, sk);
  // stirrups: they hang down the way everything does, whatever the horse is doing upright
  const Vec3 down = e.t.clone().lerp(Vec3(0, -1, 0), 0.5).normalize(), ahead(0, -down.z, down.y);
  k.sides([&](int g) {
    const Place q = firm(g * 0.6, 0.46, t * 1.6);
    const Vec3 side(g, 0, 0), foot = q.p.clone().addScaledVector(down, R).add(Vec3(g * R * 0.12, 0, 0));
    const double W = R * 0.31;
    for (int o : {-1, 1}) sweep(k.sink("leather"), curveOf({q.p, q.p.clone().lerp(foot, 0.5).addScaledVector(side, R * 0.05), foot}, 8), Girth(t * 0.4, R * 0.095), sk, {.cols = 6, .caps = true, .up = Vec3(g, 0, 0.01 * o).normalize()});
    const auto P = [&](double x, double y) { return Vec3(foot.clone().addScaledVector(ahead, x * W).addScaledVector(down, y * W)); };
    buckle(k, "brass", {q.p.clone().lerp(foot, 0.42).addScaledVector(side, R * 0.075), side}, R * 0.19, down, sk);
    k.cord("brass", {P(0, -0.12), P(0.42, 0.1), P(0.72, 0.62), P(0.82, 1.18), P(0.4, 1.26), P(-0.4, 1.26), P(-0.82, 1.18), P(-0.72, 0.62), P(-0.42, 0.1), P(0, -0.12)}, t * 0.62, sk, {.cols = 6});
    k.cord("brass", {P(-0.8, 1.24), P(0, 1.3), P(0.8, 1.24)}, Girth(t * 0.5, R * 0.1), sk, {.cols = 7, .up = down});
  });
}

void lance(Kit& k) {
  const Shape& s = shape(k.traits);
  const V3 C = k.j("Chest");
  const double u = lerp(s.near(C[1], C[2]).u, s.root, 0.3), R = s.at(u).thick(), t = R * 0.05;
  const Skin sk = k.on("Chest");
  const auto still = [&](const Vec3&) { return sk; };
  const auto belted = belt(k, s, "strap", u, R * 0.3, t);
  const List<Place>& B = belted[1];
  const double n = double(B.size());
  const Vec3 up(0, 1, 0);
  const size_t front = size_t(round(n * 0.25));
  buckle(k, "brass", over(B[front], t * 0.4), R * 0.34, B[front + 1].p.clone().sub(B[front].p));
  for (double f : {0.31, 0.34, 0.37}) { const Place& h = B[size_t(round(n * f))]; k.bead("brass", h.p, t * 0.55, h.skin, {.rows = 4, .cols = 6}); }
  // the lance along its right side, in a leather cup with a hook over it: couched, the tip a little up
  const Vec3 o = skinOn(k, s, u, 8, 0, -1).p.add(Vec3(-R * 0.36, 0, 0)), dir = Vec3(0.1, 0.15, 1).normalize();
  const Mat4 m = stud(o, dir, up);
  lathe(k.sink("wood"), times(R, {{0, -1.62}, {0.1, -1.6}, {0.15, -1.5}, {0.145, -1.3}, {0.1, -1.05}, {0.095, -0.5}, {0.095, 0.3}, {0.13, 0.62}, {0.17, 0.8}, {0.155, 1.3}, {0.11, 3}, {0.06, 4.7}, {0.05, 4.76}}), m, sk, {.cols = 14});
  // painted round in a spiral, from the hand guard to the tip
  for (const char* ch : {"paint", "pale"}) {
    const double from = ch == std::string_view("paint") ? 0 : 0.5;
    sheet(k.sink(ch), 4, 72, [&](double a, double v, Vec3& p) {
      const double y = lerp(1.0, 4.5, a), rr = lerp(0.176, 0.082, a) + 0.006, w = (a * 5 + from + (v - 0.5) * 0.34) * TAU;
      p.set(cos(w) * rr * R, y * R, sin(w) * rr * R).applyMatrix4(m);
    }, still, [&](const Vec3& p) { const Vec3 q = p.clone().sub(o); return Vec3(q.clone().addScaledVector(dir, -q.dot(dir))); });
  }
  lathe(k.sink("steel"), times(R, {{0.1, 0.34}, {0.36, 0.48}, {0.44, 0.64}, {0.46, 0.62}, {0.42, 0.82}, {0.17, 0.98}}), m, sk, {.cols = 18});
  hoop(k, "brass", m, R * 0.455, R * 0.64, t * 0.6, sk);
  lathe(k.sink("steel"), times(R, {{0.075, 4.62}, {0.085, 4.72}, {0.05, 4.86}, {0.035, 5.02}, {0, 5.12}}), m, sk, {.cols = 10});
  for (double y : {4.62, -1.08, 0.3}) hoop(k, "brass", m, R * (y > 4 ? 0.08 : 0.105), R * y, t * 0.42, sk);
  // the cup and the hook
  lathe(k.sink("strap"), times(R, {{0.13, -0.42}, {0.165, -0.42}, {0.175, 0}, {0.165, 0.2}, {0.125, 0.2}}), m, sk, {.cols = 12});
  for (double y : {-0.36, 0.14}) hoop(k, "brass", m, R * 0.17, R * y, t * 0.36, sk);
  for (double y : {-0.3, 0.08}) {
    const Vec3 c = at3(m, 0, y * R, 0), q = skinOn(k, s, u - (y + 0.1) * R * 0.02, 8 + 30 * y, 0, -1).p;
    k.cord("strap", {q.clone().add(Vec3(R * 0.06, 0, 0)), c.clone().add(Vec3(R * 0.13, 0, 0))}, Girth(R * 0.09, R * 0.05), sk, {.up = up});
  }
  // the pennon under the tip, blown back, cut like a swallow's tail
  const auto F = [&](double x, double y) { return Vec3(at3(m, 0, (4.42 - x * 1.9) * R, 0).addScaledVector(up, -0.06 * R - R * (y * 0.62 * (1 - 0.35 * x) + 0.16 * x)).add(Vec3(-R * 0.13 * sin(x * 6.5 + y) * x - R * 0.03, 0, 0))); };
  for (double y0 : {0.0, 0.5}) for (int g : {1, -1}) sheet(k.sink(y0 ? "pale" : "paint"), 4, 14, [&](double a, double v, Vec3& p) {
    const double y = lerp(y0, y0 + 0.5, v), cut = 1 - 0.42 * (1 - abs(y - 0.5) * 2);
    p = F(a * cut, y);
    p.x += g * t * 0.2;
  }, still, Vec3(g, 0, 0));
  for (int y : {0, 1}) k.cord("brass", filled(9, [&](int i) { return F(i / 8.0, y); }), t * 0.28, sk, {.cols = 5});
  // the shield before its left side: halved, a shell on it, rivets round the rim
  const Place g = skinOn(k, s, u, 40, R * 0.2);
  const Mat4 sm = stud(g.p, Vec3(g.n.x, 0, g.n.z).normalize(), up);
  const double H = R * 1.12;
  const auto wide = [](double y) { return 0.74 * (y > 0.1 ? 1 + 0.05 * smoothstep(0.5, 1, y) : sqrt(max(0, 1 - pow((0.1 - y) / 1.18, 2.1)))); };
  const auto D = [&](double x, double y, double lift = 0) { return at3(sm, x * wide(y) * H, H * (0.2 * (1 - 0.8 * x * x) - 0.08 * y * y) + lift, H * (y + (y > 0 ? 0.07 * (abs(x) - 0.5) * y : 0))); };
  for (int x0 : {0, -1}) sheet(k.sink(x0 ? "pale" : "paint"), 16, 7, [&](double a, double v, Vec3& p) { p = D(lerp(x0, x0 + 1, a), lerp(-1.07, 0.92, v)); }, still, g.n);
  sheet(k.sink("strap"), 16, 10, [&](double a, double v, Vec3& p) { p = D(a * 2 - 1, lerp(-1.07, 0.92, v), -t * 1.1); }, still, g.n.clone().negate());
  const auto rim = listOf<Vec3>(
    filled(17, [&](int i) { return D(1, lerp(0.92, -1.07, i / 16.0), -t * 0.4); }),
    filled(16, [&](int i) { return D(-1, lerp(-1.07, 0.92, (i + 1) / 16.0), -t * 0.4); }),
    filled(7, [&](int i) { return D(lerp(-1, 1, (i + 1) / 8.0), 0.92, -t * 0.4); }));
  sweep(k.sink("steel"), rim, t * 1.15, sk, {.closed = true, .cols = 6});
  for (int i = 1; i < 40; i += 3) k.bead("brass", rim[i].clone().addScaledVector(g.n, t * 0.95), t * 0.55, sk, {.rows = 4, .cols = 6});
  scallop(k, "brass", stud(D(0, -0.38, t * 0.4), g.n, up), H * 0.72, sk, 7);
  for (double y : {0.3, -0.3}) k.cord("strap", {D(0, y, -t), skinOn(k, s, u - y * R * 0.3, 40).p}, Girth(R * 0.12, R * 0.05), sk, {.up = up});
}

void garland(Kit& k) {
  const Shape& s = shape(k.traits);
  const Anchor& a = k.need("neck");
  const double u0 = s.near(a.at.y, a.at.z).u, r = max(a.r, 0.03) * 1.12;
  const int N = k.n(44);
  // (it hangs lower in front)
  const auto at = [&](double f, double out, double down = 0) { const double w = f * TAU; return skinOn(k, s, u0 + down + r * 0.9 * pow(max(0, sin(w)), 1.5), roundOf(w), out, sideOf(w)); };
  // two stems wound round each other
  const auto ring = filled(N, [&](int i) { return at(double(i) / N, r * 0.13); });
  for (double o : {0.0, PI}) sweep(k.sink("stem"), mapped(ring, [&](const Place& q, int i) {
    const double w = double(i) / N * TAU * 7 + o;
    return Vec3(q.p.clone().addScaledVector(q.n, r * 0.07 * cos(w)).add(Vec3(0, r * 0.07 * sin(w), 0)));
  }), r * 0.06, [&](const Vec3&, double f) { return ring[size_t(round(f * N)) % N].skin; }, {.closed = true, .cols = 5});
  // leaves of kelp that hang from it, ruffled at the edges
  for (int i = 0; i < 17; i++) {
    const Place q = at((i + 0.3 * hash(i * 3)) / 17, r * 0.13);
    const double len = r * (0.85 + 0.5 * hash(i * 1.7));
    const Vec3 d = q.n.clone().multiplyScalar(0.5).add(Vec3((hash(i * 7) - 0.5) * 0.6, -1, (hash(i * 9) - 0.5) * 0.5)).normalize(), side = Vec3().crossVectors(d, q.n).normalize();
    strand(k, "kelp", mapped(List<double>{0, 0.35, 0.7, 1}, [&](double v) { return Vec3(q.p.clone().addScaledVector(d, len * v).addScaledVector(q.n, r * 0.1 * sin(v * 5 + i)).addScaledVector(side, r * 0.06 * sin(v * 7 + i * 2))); }),
      [&](double v) { return Girth(r * 0.022, r * 0.17 * sin(PI * min(1, 0.12 + v * 0.8)) * (1 + 0.2 * sin(v * 25 + i))); }, q.skin, {.cols = 6, .up = q.n});
  }
  // and what is stuck in it: the big shell in front, then by turns
  enum Kind { SHELL, CREAM, BLOOM, STAR };
  const auto put = [&](double f, Kind kind, double g) {
    const Place q = at(f, r * 0.2);
    const Vec3 n = q.n.clone().add(Vec3(0, 0.12, 0)).normalize();
    const double R = r * g;
    const Mat4 m = stud(q.p, n, Vec3(0, -1, 0));
    /** Out from its middle at an angle: points of [how far, how high]. */
    const auto ray = [&](double w, const List<V2>& way) { return mapped(way, [&](const V2& e) { return at3(m, cos(w) * e[0] * R, e[1] * R, sin(w) * e[0] * R); }); };
    if (kind == SHELL || kind == CREAM) {
      scallop(k, kind == CREAM ? "cream" : "shell", shift(m, 0, 0, -R * 0.5), R, q.skin, 6);
      k.bead("pearl", at3(m, 0, R * 0.22, -R * 0.55), R * 0.17, q.skin, {.rows = 5, .cols = 8});
    } else if (kind == BLOOM) {
      for (int j = 0; j < 11; j++) {
        const double x = j % 2 ? 0.92 : 0.72;
        strand(k, "bloom", ray((j / 11.0) * TAU, {{0.12, 0.05}, {0.42 * x, 0.34}, {0.78 * x, 0.36}, {x, 0.16}}), [&](double v) { return Girth(R * lerp(0.13, 0.085, v)); }, q.skin, {.cols = 5});
      }
      k.bead("cream", at3(m, 0, R * 0.22, 0), {R * 0.24, R * 0.2, R * 0.24}, q.skin, {.rows = 5, .cols = 8});
    } else for (int j = 0; j < 5; j++) {
      const double w = (j / 5.0) * TAU + 0.3;
      strand(k, "star", ray(w, {{0, 0.12}, {0.45, 0.17}, {0.85, 0.1}, {1.05, 0.02 + 0.12 * (j % 2)}}), [&](double v) { return Girth(R * lerp(0.17, 0.06, v), R * lerp(0.27, 0.09, v)); }, q.skin, {.cols = 7, .up = n});
      for (double d : {0.25, 0.5, 0.75}) k.bead("cream", at3(m, cos(w) * d * R, R * (0.31 - 0.13 * d), sin(w) * d * R), R * 0.045, q.skin, {.rows = 3, .cols = 5});
    }
  };
  put(0.25, SHELL, 0.8);
  put(0.13, BLOOM, 0.52), put(0.375, STAR, 0.62), put(0.015, CREAM, 0.55), put(0.49, BLOOM, 0.5), put(0.9, SHELL, 0.5), put(0.61, CREAM, 0.52), put(0.755, BLOOM, 0.5);
  for (int i = 0; i < 16; i++) {
    const Place q = at((i + 0.5) / 16, r * 0.24, (hash(i) - 0.5) * r * 0.2);
    k.bead("pearl", q.p, r * (0.07 + 0.035 * hash(i * 5)), q.skin, {.rows = 5, .cols = 7});
  }
}

void tailRibbon(Kit& k) {
  const Shape& s = shape(k.traits);
  const double tail = s.length - s.root, turns = 4.5, wide = tail * 0.03;
  const auto u = [&](double v) { return s.root + tail * lerp(0.12, 0.76, v); };
  const auto wind = [&](double v, double w) {
    const double a = v * turns * 360 + 90, c = cos(a * DEG), d = sin(a * DEG);
    return skinOn(k, s, u(v) + (w - 0.5) * 2 * wide * clamp(s.at(u(v)).w / 0.028, 0.45, 1), atan2(d, abs(c)) / DEG, 0.001, c < 0 ? -1 : 1);
  };
  const Point first = s.at(u(0));
  const double thick = first.w * 0.055;
  plate(k, "ribbon", 3, 120, thick, [&](double w, double v) { return wind(v, w); }, {.hem = "edge", .fat = 0.85});
  // tied in front, above, and at its other end a bell
  const Place q = skinOn(k, s, u(0) - wide * 0.2, 90, thick);
  ribbon(k, "ribbon", q, X1, first.w * 2.3, first.t.clone().multiplyScalar(0.7).addScaledVector(first.n, 0.45));
  const Place z = wind(1, 0.5);
  const double R = first.w * 0.5;
  const Mat4 m = stud(over(z, R * 1.25).p, z.n.clone().negate(), {1, 0, 0});
  /** On the bell: `a` degrees round it, `f` from its lowest point upward. */
  const auto bell = [&](double a, double f, double r) { return at3(m, cos(a * DEG) * sin(f) * r, -cos(f) * r, sin(a * DEG) * sin(f) * r); };
  lathe(k.sink("brass"), times(R, {{0, -1}, {0.5, -0.86}, {0.87, -0.5}, {1, -0.06}, {1.08, -0.04}, {1.08, 0.06}, {1, 0.08}, {0.87, 0.5}, {0.5, 0.86}, {0.2, 0.98}, {0, 1}}), m, z.skin, {.cols = 16});
  hoop(k, "brass", shift(m, 0, R * 1.12, 0, 90), R * 0.22, 0, R * 0.08, z.skin);
  for (int a : {0, 90}) k.cord("dark", mapped(List<double>{-1, -0.5, 0, 0.5, 1}, [&](double f) { const double w = f * 0.85; return at3(m, cos(a * DEG) * sin(w) * R * 1.01, -cos(w) * R * 1.01, sin(a * DEG) * sin(w) * R * 1.01); }), R * 0.075, z.skin, {.cols = 5});
  for (int a : {0, 90, 180, 270}) k.bead("dark", bell(a, 0.9, R), R * 0.14, z.skin, {.rows = 4, .cols = 6});
  const Vec3 up = wind(0.985, 0.5).n;
  sweep(k.sink("edge"), curveOf(mapped(List<double>{-0.4, 0.5, 1.4}, [&](double w) { return Vec3(wind(0.985, w).p.addScaledVector(up, thick * 1.5)); }), 6), Girth(thick, first.w * 0.16), z.skin, {.cols = 6, .caps = true, .up = up});
}

List<WearDef> wardrobe() {
  const ChannelLook GOLD{"metal", "#d8a94a"}, THREAD{"cloth", "#ecd9ae"};
  return {
    {.id = "seahorse-chanfron", .label = "Tournament face plate", .about = "Steel for the brow and the nose, brass for the edges, and feathers, for the look of it. The crown stays out: it is a crown.", .slot = "head",
     .channels = {{"steel", {"metal", "#aeb9c0"}}, {"brass", GOLD}, {"plume", {"fur", "#c5343c"}}, {"pale", {"fur", "#f6ead2"}}, {"strap", {"leather", "#6b3a26"}}}, .build = chanfron},
    {.id = "seahorse-bridle", .label = "Bridle and reins", .about = "Red leather with brass at the cheeks. It may be led, it says, but not hurried.", .slot = "face",
     .channels = {{"strap", {"leather", "#8e2f2a"}}, {"brass", GOLD}, {"rosette", {"cloth", "#f0e2bd"}}, {"blue", {"cloth", "#2f6f8f"}}, {"thread", THREAD}}, .build = bridle},
    {.id = "seahorse-saddle", .label = "Saddle", .about = "For a rider the size of a thumb, who sits up straight because the horse does. The shelf behind is so that he stays on.", .slot = "back",
     .channels = {{"cloth", {"knit", "#2f5f86"}}, {"trim", {"cloth", "#f1dfae"}}, {"leather", {"leather", "#8a4a24"}}, {"dark", {"leather", "#55290f"}}, {"brass", GOLD}, {"thread", THREAD}}, .build = saddle},
    {.id = "seahorse-lance", .label = "Lance and shield", .about = "It has been in every tournament of the reef. Nobody has told it that the others were only standing about.", .slot = "body",
     .channels = {{"strap", {"leather", "#6b3a26"}}, {"brass", GOLD}, {"wood", {"straw", "#c98f4e"}}, {"paint", {"cloth", "#b8343a"}}, {"pale", {"cloth", "#f3e8cc"}}, {"steel", {"metal", "#aeb9c0"}}}, .build = lance},
    {.id = "seahorse-garland", .label = "Garland of shells", .about = "Kelp, anemones, scallops and a starfish that has not agreed to this.", .slot = "neck",
     .channels = {{"kelp", {"cloth", "#5d7f3c"}}, {"stem", {"cloth", "#3f5a2c"}}, {"shell", {"plastic", "#f2a58c"}}, {"cream", {"plastic", "#fbecd2"}}, {"pearl", {"plastic", "#f6f1ea"}}, {"star", {"felt", "#e0662f"}}, {"bloom", {"cloth", "#b04a8c"}}}, .build = garland},
    {.id = "seahorse-ribbon", .label = "Ribbon and bell", .about = "Wound round its tail like a barber's pole. The bell is so that you know when it lets go.", .slot = "tail",
     .channels = {{"ribbon", {"cloth", "#2f8a86"}}, {"edge", {"cloth", "#f3e3b4"}}, {"brass", GOLD}, {"dark", {"metal", "#4a3a22"}}}, .build = tailRibbon},
  };
}

// ---- the animal -------------------------------------------------------------------------------------------------------------------------------
Skel skeleton(const Traits& t) {
  const Shape& s = shape(t);
  Skel k;
  k.afloat = true;
  k.bone("Body", nullptr, {0, 0, 0}).bone("Chest", "Body", s.chest).bone("Neck1", "Chest", s.neck[0]).bone("Neck2", "Neck1", s.neck[1]).bone("Head", "Neck2", s.P(0, 0, 0)).bone("Jaw", "Head", s.P(0, 0.022, s.snout - 0.022));
  k.pair("Eye", "Head", s.eye).pair("Lid", "Head", s.eye).bone("Loin", "Body", s.loin);
  const List<Str> tails = filled(TAILS, [](int i) { return "Tail" + text(i + 1); });
  for (int i = 0; i < TAILS; i++) k.bone(tails[i], i ? tails[i - 1] : "Loin", s.tail[i]);
  k.roles = {.front = {"Chest"}, .back = {"Loin"}, .neck = {"Neck1", "Neck2"}, .head = "Head", .jaw = "Jaw", .tail = tails, .eye = "Eye", .lid = "Lid"};
  SwimSkel& own = skelOf(k);
  own.nose = Vec3(s.tip);
  own.end = s.line.back().p;
  own.style = {.axis = "side", .much = 0, .arms = 0.7, .armRate = 2.2, .soft = 1, .bank = 10, .gape = 0};
  for (const Fin& f : s.fins) addFin(k, f);
  // what is hidden in it: the twig, inside the tail that will hold it; its young, at the door of the pouch; and what it eats, in its mouth
  k.bone("Stem", tails[GRIP - 1], s.tail[GRIP - 1]);
  const V3 door = s.on(s.root * 0.74, 90, -0.02).toArray();
  for (const char* n : {"Brood1", "Brood2", "Brood3"}) k.bone(n, "Loin", door);
  k.bone("Prey", "Head", s.P(0, 0.034, s.snout - 0.012));
  return k;
}

void flesh(Kit& k) {
  const Shape& s = shape(k.traits);
  Flesh& f = k.flesh;
  const Build& b = s.b;
  const double size = s.size, er = s.er;
  const auto P = [&](double x, double up, double ahead) { return s.P(x, up, ahead); };
  const auto key = [&](double u) { const Point e = s.at(u); return TubeKey{e.p.toArray(), {e.w, e.f, e.b}}; };
  const List<Str>& tails = k.skel.roles.tail;
  f.cell = 0.0094;
  f.tube({.part = "trunk", .bones = {"Head", "Neck2", "Neck1", "Chest", "Body", "Loin", tails[0]}, .keys = filled(11, [&](int i) { return key((s.root * 1.06 * i) / 10); }), .k = 0.026, .e = 2.5});
  // (the tail in two lengths that overlap)
  const auto tail = [&](double a, double c, int n) { return filled(n, [&](int i) { return key(lerp(s.root, s.length, lerp(a, c, double(i) / (n - 1)))); }); };
  f.tube({.part = "tail", .bones = listOf<Str>("Loin", List<Str>(tails.begin(), tails.begin() + 8)), .keys = tail(0, 0.52, 7), .k = 0.02, .e = 2.8});
  f.tube({.part = "tail", .bones = List<Str>(tails.begin() + 5, tails.end()), .keys = tail(0.44, 1, 9), .k = 0.002, .e = 2.8});
  // the skull, the plate over its gills, the snout with a small trumpet at its end
  f.ball({.part = "head", .bone = "Head", .at = P(0, 0.047, 0.018), .r = {0.041 * size, 0.045 * size, 0.054 * size}, .k = 0.03, .turn = {b.tilt, 0, 0}});
  f.ball({.part = "head", .bone = "Head", .at = P(0, 0.058, -0.012), .r = {0.03 * size, 0.04 * size, 0.036 * size}, .k = 0.03});
  f.both([&] { f.ball({.part = "head", .bone = "Head", .at = P(0.017, 0.022, 0.026), .r = {0.028 * size, 0.034 * size, 0.043 * size}, .k = 0.02, .turn = {b.tilt, 0, 0}}); });
  const double r = b.snout[1] * size, L = s.snout, length = L - 0.045;
  f.tube({.part = "snout", .bones = {"Head"}, .keys = mapped(List<V4>{{0.042, 1.7, 1.75, 1.5}, {0.045 + length * 0.22, 1.12, 1.25, 1.1}, {0.045 + length * 0.55, 0.86, 0.92, 0.88}, {L - 0.02, 0.92, 0.9, 0.95}, {L, 1.1, 0.98, 1.1}}, [&](const V4& q) { return TubeKey{P(0, lerp(0.04, 0.028, q[0] / L), q[0]), {r * q[1], r * q[2], r * q[3]}}; }), .k = 0.026, .cap = 0.35});
  f.ball({.part = "snout", .bone = "Jaw", .at = P(0, 0.028 - b.snout[1] * 0.62, L - 0.006), .r = {r * 0.92, r * 0.62, r * 0.85}, .k = 0.006});
  // (its mouth is as small as a coin's slot, at the very end, and looks up)
  f.dig({.cut = "mouth", .k = 0.004, .keys = mapped(List<double>{-1, 0, 1}, [&](double x) { return TubeKey{P(x * b.snout[1] * 0.5, 0.028 + b.snout[1] * 0.14, L + 0.006 - abs(x) * 0.004), r * (x ? 0.24 : 0.32)}; })});
  f.both([&] {
    const V3 &eye = s.eye, z = P(0, 0, 0);
    const auto q = [&](double x, double up, double ahead) { const V3 o = P(0, up, ahead); return V3{eye[0] + x * er, eye[1] + (o[1] - z[1]) / size * er, eye[2] + (o[2] - z[2]) / size * er}; };
    f.ball({.part = "head", .bone = "Head", .at = q(-0.35, 0, 0), .r = {er * 0.95, er * 1.28, er * 1.32}, .k = 0.016});
    f.tube({.part = "head", .bones = {"Head"}, .keys = {{q(-0.05, 0.55, 1.25), er * 0.24}, {q(0.3, 1.05, 0.15), er * 0.36}, {q(-0.05, 0.55, -1.25), er * 0.24}}, .k = 0.01});
    f.dig({.cut = "socket", .at = {eye[0] + er * 0.28, eye[1], eye[2]}, .r = er, .k = 0.005});
    f.crease(s.gill, 0.0075, 0.0075);
    f.dig({.cut = "nostril", .at = s.nostril, .r = 0.0048 * size, .k = 0.003});
  });
  // the crown: a stalk that opens into points (`parts` draws them)
  const double C = k.b("crown") * b.crown;
  if (C > 0.05) f.tube({.part = "crown", .bones = {"Head"}, .keys = mapped(List<V2>{{-0.03, 0.021}, {0.012 * C, 0.0155}, {0.026 * C, 0.018}}, [&](const V2& q) { return TubeKey{P(0, 0.088 + q[0], -0.006 - q[0] * 0.25), q[1] * size * lerp(1, sqrt(C), 0.5)}; }), .k = 0.014});
  for (const Wart& w : s.warts) f.ball({.part = "wart", .at = w.at, .r = w.r, .k = 0.005});
  // rings and keels, a knob where they cross
  f.relief([s, much = k.opt("trim") == "warts" ? 0.6 : 1.0](double x, double y, double z) {
    const Armour a = armour(s, x, y, z);
    if (a.q.u < 0.004 || a.q.u > s.length - 0.004) return 0.0;
    const double g = a.q.thick() * smoothstep(0.0, 0.04, a.q.u) * much;
    return g * (0.055 * a.ring + 0.06 * a.keel + 0.15 * a.ring * a.keel - 0.03);
  }, 0.02);
  f.finer('y', P(0, 0, 0)[1] - 0.02, P(0, 0.1, 0)[1], 1.6);
  f.finer('z', P(0, 0.028, 0.1)[2], s.tip[2] + 0.02, 1.3);
}

/** What the paint of every pattern goes by: the place, its colours, and which part of the body it is on. */
struct Coat {
  Spot& p;
  const Traits& t;
  const Shape& s;
  const RGB &dark, &light, &mark;
  const Armour& a;
  bool head;
  /** Blots, and a little unevenness for an edge. */
  double n, wild;
  /** How far round to the front (0 on the head), and how far ahead of the head's joint. */
  double front, ahead;
  /** From the eye, in its own radii, and which way; the lines that run out from it. */
  double far, turn, rays;
  /** The snout; the belly, and on it what is between the rings. */
  double snout, belly, plate;
};
/** How far a number is from the nearest whole one, and how far along it is from one whole one to the next. */
double off(double v) { return abs(v - round(v)); }
double part(double v) { return mod(mod(v, 1) + 1, 1); }
void golden(const Coat& c) {
  const auto& [p, t, s, dark, light, mark, a, head, n, wild, front, ahead, far, turn, rays, snout, belly, plate] = c;
  p.mix(dark, 0.5 * edge(n, 0.57, 0.05)).mix(light, 0.8 * plate).mix(light, 0.65 * spots(p, 0.034, 0.2, t.seed + 4) * (1 - belly)).mix(light, 0.75 * rays).mix(light, 0.35 * snout);
}
void saddles(const Coat& c) {
  const auto& [p, t, s, dark, light, mark, a, head, n, wild, front, ahead, far, turn, rays, snout, belly, plate] = c;
  const double d = off(a.q.ring / 6 + 0.3 + 0.1 * wild);
  p.mix(light, 0.7 * plate).mix(dark, 0.35 * edge(n, 0.55, 0.05)).mix(dark, head ? 0 : 0.85 * (1 - edge(d, 0.16 - 0.0011 * (front + 90), 0.03)) * (1 - belly));
  p.mix(mark, 0.7 * spots(p, 0.03, 0.18, t.seed)).mix(light, 0.8 * rays).mix(light, 0.85 * snout * (1 - edge(abs(part(ahead / 0.052) - 0.5), 0.2, 0.06)));
}
void zebra(const Coat& c) {
  const auto& [p, t, s, dark, light, mark, a, head, n, wild, front, ahead, far, turn, rays, snout, belly, plate] = c;
  const double v = head ? (p.part == "snout" ? ahead / 0.034 : turn / 30) : a.q.ring / 2 + 0.0035 * abs(front - 20) + 0.5 * wild, d = abs(part(v) - 0.5) * 2, w = head && p.part != "snout" ? edge(far, 1.5, 0.2) : 1;
  p.mix(light, 0.6 * plate).mix(dark, 0.95 * w * edge(d, 0.5 + 0.4 * wild, 0.1));
}
void tiger(const Coat& c) {
  const auto& [p, t, s, dark, light, mark, a, head, n, wild, front, ahead, far, turn, rays, snout, belly, plate] = c;
  const double g = a.q.tail < 0 ? 0 : edge(a.q.tail, 0.03 + 0.1 * wild, 0.06), d = off(a.q.ring / 4.4) * 2;
  p.mix(light, 0.35 * edge(n, 0.6, 0.04)).mix(light, 0.95 * g * edge(d, 0.4, 0.06)).mix(dark, 0.6 * g * (1 - edge(d, 0.4, 0.06))).mix(light, 0.85 * plate * (1 - g)).mix(light, 0.9 * rays);
  p.mix(light, 0.9 * snout * edge(sin((ahead / 0.046) * TAU), 0.1, 0.3)).mix(mark, 0.6 * spots(p, 0.03, 0.16, t.seed) * (1 - g));
}
void freckles(const Coat& c) {
  const auto& [p, t, s, dark, light, mark, a, head, n, wild, front, ahead, far, turn, rays, snout, belly, plate] = c;
  const double d = off(a.q.ring / 5) * 2;
  p.mix(light, 0.75 * plate).mix(mark, 0.6 * edge(n, 0.55, 0.05) * (1 - belly)).mix(dark, 0.85 * spots(p, 0.034, 0.2, t.seed) * (1 - 0.6 * belly));
  p.mix(dark, head ? 0 : 0.65 * smoothstep(0.04, 0.1, a.q.tail) * (1 - edge(d, 0.4 + wild * 0.4, 0.07))).mix(dark, 0.6 * rays);
}
void plain(const Coat& c) {
  const auto& [p, t, s, dark, light, mark, a, head, n, wild, front, ahead, far, turn, rays, snout, belly, plate] = c;
  p.mix(dark, 0.35 * edge(n, 0.55, 0.05)).mix(light, 0.7 * plate).mix(dark, 0.35 * rays).mix(mark, 0.3 * snout);
}
void pearls(const Coat& c) {
  const auto& [p, t, s, dark, light, mark, a, head, n, wild, front, ahead, far, turn, rays, snout, belly, plate] = c;
  p.mix(dark, 0.55 * edge(n, 0.5, 0.05)).mix(light, 0.65 * plate).mix(light, 0.85 * rays).mix(mark, 0.9 * spots(p, 0.023, 0.22, t.seed + 2) * (head ? 0.8 : edge(a.ring, 0.3, 0.2))).mix(light, 0.4 * snout);
}
void dragon(const Coat& c) {
  const auto& [p, t, s, dark, light, mark, a, head, n, wild, front, ahead, far, turn, rays, snout, belly, plate] = c;
  // violet bars with a pale edge across the neck and the chest, and dots of light everywhere else
  const double d = off(a.q.ring / 2.6) * 2, z = a.q.tail < 0 && !head ? 1 - edge(front, 60, 20) * 0.4 : 0;
  p.mix(light, 0.75 * plate).mix(mark, 0.8 * z * (1 - edge(d, 0.62, 0.08))).mix(dark, 0.95 * z * (1 - edge(d, 0.42, 0.08))).mix(light, 0.8 * spots(p, 0.024, 0.2, t.seed) * (z ? edge(d, 0.6, 0.1) : 1)).mix(dark, 0.7 * rays).mix(light, 0.4 * snout);
}
/** Red caps with a dark foot. (What has no bones of its own has no name either: they are known by where they are.) */
void capped(const Coat& c) {
  Spot& p = c.p;
  double d = 9;
  const int n = c.head ? 0 : toInt(round(c.a.q.ring));
  for (const Wart& w : c.s.warts) if (c.head ? w.ring == -1 || w.ring == 1 : w.ring >= n - 1 && w.ring <= n + 1) d = min(d, hypot(p.x - w.at[0], p.y - w.at[1], p.z - w.at[2]) / w.r);
  p.mix(c.dark, 0.7 * (1 - edge(d, 1.32, 0.08))).mix(c.mark, 1 - edge(d, 1.16, 0.06)).mix(c.light, 0.45 * (1 - edge(d, 1.16, 0.06)) * edge(p.ny, 0.5, 0.15));
}

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Shape& s = shape(t);
  const Str &pat = t.pattern, &trim = t.options["trim"];
  const RGB &coat = c["coat"], &dark = c["dark"], &light = c["light"], &mark = c["mark"];
  if (const auto fin = finOf(p)) {
    p.set(c["fin"]);
    if (pat == "zebra" || pat == "tiger") p.mix(dark, 0.7 * edge(sin(fin->v * 15 + 0.6), 0.2, 0.2));
    else p.mix(dark, 0.55 * edge(fin->v, 0.8, 0.05) * (1 - edge(fin->v, 0.93, 0.03))).mix(coat, 0.6 * (1 - edge(fin->v, 0.2, 0.2)));
    rayed(p, *fin, dark, 0.5);
    return;
  }
  p.cut = {};
  if (startsWith(p.on, "leaf|")) {
    // (how far out on it, how far to its side, and how dark this one is: see `leaves`)
    double at[3] = {};
    const char *from = p.on.data() + 5, *end = p.on.data() + p.on.size();
    for (double& v : at) from = std::from_chars(from, end, v).ptr + 1;
    const auto [v, side, more] = at;
    p.set(coat).mix(c["leaf"], smoothstep(0.05, 0.6, v)).mix(dark, 0.45 * (1 - edge(abs(side), 0.1, 0.06)) * (1 - v) + 0.4 * more).mix(light, 0.5 * edge(abs(side), 0.72, 0.1));
    return;
  }
  const Armour a = armour(s, p.x, p.y, p.z);
  const bool onSnout = p.part == "snout", head = p.part == "head" || onSnout || p.part == "crown" || a.q.u < 0.012;
  const double n = cloud(p.x, p.y, p.z, 0.07, t.seed), wild = noise(p.x, p.y, p.z, 0.045, t.seed) - 0.5, front = head ? 0 : a.round, ahead = (p.z - s.P(0, 0, 0)[2]) / s.size;
  // the face: from the brow down the snout, and the lines that run out from its eye
  const V3& e = s.eye;
  const double dy = p.y - e[1], dz = p.z - e[2], far = hypot(dy, dz) / s.er, turn = atan2(dy, dz) / DEG;
  const double rays = head && p.part != "crown" ? edge(sin(turn * DEG * 9 + 0.7), 0.35, 0.25) * edge(far, 1.45, 0.1) * (1 - edge(far, 2.7 + wild * 1.4, 0.25)) : 0;
  const double belly = edge(front, 52 + wild * 26, 8);
  const Coat w{p, t, s, dark, light, mark, a, head, n, wild, front, ahead, far, turn, rays, onSnout ? edge(ahead, 0.07, 0.02) : 0, belly, belly * (0.55 + 0.45 * (1 - a.ring))};
  p.set(coat);
  if (pat == "golden") golden(w);
  else if (pat == "saddles") saddles(w);
  else if (pat == "zebra") zebra(w);
  else if (pat == "tiger") tiger(w);
  else if (pat == "freckles") freckles(w);
  else if (pat == "warts") plain(w);
  else if (pat == "pearls") pearls(w);
  else if (pat == "dragon") dragon(w);
  if (!s.warts.empty()) capped(w);
  if (p.on == "thorn" || p.on == "crown" || p.part == "crown") p.mix(light, p.on == "thorn" ? 0.45 : 0.3);
  // the rings, as a pen would have them: a line under each, light on the knobs, and where the keels run
  if (!head && p.on.empty()) {
    const double small = smoothstep(0.96, 0.6, a.q.tail), line = 1 - edge(abs(a.off - 0.31), 0.052, 0.05), knob = p.c[0] + p.c[1] + p.c[2] < 0.9 ? 0.32 : 0.5;
    p.tone(1 - 0.44 * line * small * (trim == "warts" ? 0.5 : 1)).mix(light, knob * a.ring * a.keel).mix(light, 0.13 * a.ring * (1 - belly));
  }
  if (p.on == "lid") p.tone(0.92);
  if (onSnout) {
    // the trumpet's rim, and the slot of the mouth
    const double thick = s.b.snout[1], o = hypot(p.x - s.tip[0], p.y - s.tip[1], p.z - s.tip[2]);
    p.tone(1 - 0.5 * (1 - edge(abs(o - thick * 2.1), 0.0016, 0.0014)));
    if (p.nz > -0.3) {
      const double d = p.from(s.slot, false) / (thick * s.size);
      p.tone(1 - 0.6 * (1 - edge(d, 0.5, 0.07))).mix(c["mouth"], 0.85 * (1 - edge(d, 0.36, 0.05)));
    }
  }
  const V3& no = s.nostril;
  p.tone(1 - 0.6 * (1 - edge(p.from(s.gill, true), 0.0042, 0.003))).tone(1 - 0.8 * max(p.near(no, 0.0075, 0.35), p.near({-no[0], no[1], no[2]}, 0.0075, 0.35)));
  p.tone(1 - 0.6 * max(p.near(e, s.er * 1.12, 0.1), p.near({-e[0], e[1], e[2]}, s.er * 1.12, 0.1)));
}

/** The middle of the ring its tail makes when it holds on (`hang`), as the skeleton stands, and how wide that is. */
struct Grasp { Vec3 at; double r; };
Grasp grasp(const Skel& k) {
  const auto at = [&](int i) { return k.where(k.roles.tail[i]); };
  Vec3 p = at(GRIP);
  Quat q;
  List<Vec3> pts{p};
  for (int i = GRIP; i < TAILS - 1; i++) {
    q.multiply(Quat().setFromAxisAngle(X1, (-WRAP * PI) / 180));
    p.add(at(i + 1).sub(at(i)).applyQuaternion(q));
    pts.push_back(p);
  }
  Vec3 c;
  for (const Vec3& e : pts) c.add(e);
  c.multiplyScalar(1 / double(pts.size()));
  double r = 0;
  for (const Vec3& e : pts) r += e.distanceTo(c);
  return {c, r / double(pts.size())};
}
/** A coral beside it with a twig of the right thickness, all of it hidden at the bone. */
void twig(Kit& k, const Shape& s) {
  const auto [mid, r] = grasp(k.skel);
  const Vec3 o = v3(k.j("Stem")), off = mid.clone().sub(o);
  const Skin sk = k.on("Stem");
  const double thick = max(0.011, r * 0.95 - s.at(lerp(s.root, s.length, 0.6)).w);
  const auto arm = [&](const List<V3>& pts, double a, double b) {
    const Curve way = curve(mapped(pts, [&](const V3& q) { return Vec3(o.clone().add(Vec3(q).add(off).multiplyScalar(1 / HIDE))); }));
    const int n = int(pts.size()) * 4;
    sweep(k.sink("coral"), filled(n + 1, [&](int i) { return way(double(i) / n); }), [&](double f) { return Girth((lerp(a, b, f) * (1 + 0.09 * sin(f * 23 + a * 900))) / HIDE); }, sk, {.cols = 7, .caps = true});
    for (int i = 1; i < n; i++) {
      const double w = i * 2.4 + a * 99, R = lerp(a, b, double(i) / n) / HIDE;
      k.bead("polyp", way(double(i) / n).add(Vec3(cos(w) * R * 0.35, sin(w) * R, cos(w) * R * 0.9)), R * 0.26, sk, {.rows = 3, .cols = 5});
    }
  };
  // (the held one runs from right to left, where the ring is open; the trunk stands off to its right)
  arm({{-0.2, -0.07, 0}, {-0.1, -0.012, 0}, {0, 0, 0}, {0.1, 0.012, 0}, {0.19, 0.055, -0.01}}, thick * 1.2, thick * 0.62);
  arm({{-0.17, -0.36, 0.02}, {-0.2, -0.22, 0}, {-0.2, -0.07, 0}, {-0.225, 0.08, -0.01}, {-0.2, 0.22, 0.0}, {-0.23, 0.33, 0.02}}, thick * 1.6, thick * 0.6);
  arm({{-0.21, 0.02, 0}, {-0.3, 0.1, 0.02}, {-0.32, 0.22, 0.01}}, thick * 0.9, thick * 0.5);
  arm({{-0.2, -0.2, 0}, {-0.29, -0.13, -0.02}, {-0.36, -0.02, -0.02}}, thick * 0.9, thick * 0.5);
  arm({{-0.215, 0.13, 0}, {-0.13, 0.2, 0.01}, {-0.11, 0.29, 0.0}}, thick * 0.75, thick * 0.45);
  arm({{0.12, 0.018, 0}, {0.17, -0.03, 0.02}, {0.24, -0.04, 0.03}}, thick * 0.6, thick * 0.4);
}
/** Its young, fifteen of them in three handfuls. */
void brood(Kit& k) {
  for (int g = 0; g < 3; g++) {
    const Str bone = "Brood" + text(g + 1);
    const Vec3 o = v3(k.j(bone));
    const Skin sk = k.on(bone);
    for (int i = 0; i < 5; i++) {
      const int n = g * 5 + i;
      const double a = (i / 5.0) * TAU + g * 0.42, far = 0.25 + 0.13 * hash(n * 3.1), L = 0.105 + 0.025 * hash(n), yaw = a + 1.2 * (hash(n * 7) - 0.5);
      const Vec3 c(sin(a) * far, 0.02 + 0.3 * (hash(n * 1.7) - 0.42), cos(a) * far * 0.85 + 0.05);
      const auto at = [&](double y, double z, double x = 0) { return Vec3(o.clone().add(c.clone().add(Vec3(x * cos(yaw) + z * sin(yaw), y, z * cos(yaw) - x * sin(yaw)).multiplyScalar(L)).multiplyScalar(1 / HIDE))); };
      const auto body = curveOf({at(0.34, 0.02), at(0.16, -0.05), at(0, 0.02), at(-0.2, 0), at(-0.38, -0.02), at(-0.5, 0.08), at(-0.42, 0.18), at(-0.34, 0.12)}, 14);
      sweep(k.sink("young"), body, [&](double f) { return Girth(((f < 0.35 ? lerp(0.05, 0.105, sin((f / 0.35) * PI) * 0.9) : lerp(0.075, 0.02, (f - 0.35) / 0.65)) * L) / HIDE); }, sk, {.cols = 6, .caps = true});
      k.bead("young", at(0.41, 0.05), {(0.1 * L) / HIDE, (0.11 * L) / HIDE, (0.12 * L) / HIDE}, sk, {.rows = 5, .cols = 8});
      sweep(k.sink("young"), {at(0.41, 0.1), at(0.385, 0.22), at(0.37, 0.31)}, (0.036 * L) / HIDE, sk, {.cols = 5, .caps = true});
      for (int x : {1, -1}) k.bead("pupil", at(0.43, 0.09, x * 0.085), (0.034 * L) / HIDE, sk, {.rows = 3, .cols = 6});
    }
  }
}
/** A shrimp that has not noticed anything. */
void prey(Kit& k) {
  const Vec3 o = v3(k.j("Prey"));
  const Skin sk = k.on("Prey");
  const double q = 1.45 / HIDE;
  const auto at = [&](double x, double y, double z) { return Vec3(o.clone().add(Vec3(x * 1.45, y * 1.45 - 0.012, z * 1.45 + 0.13).multiplyScalar(1 / HIDE))); };
  k.cord("prey", {at(0, 0.005, -0.018), at(0, 0.01, -0.002), at(0, 0.004, 0.014), at(0, -0.008, 0.02)}, 0.0068 * q, sk, {.cols = 6});
  k.bead("prey", at(0, 0.004, -0.02), 0.0082 * q, sk, {.rows = 5, .cols = 7});
  for (int x : {1, -1}) {
    k.cord("prey", {at(x * 0.004, 0.006, -0.024), at(x * 0.016, 0.02, -0.03), at(x * 0.03, 0.022, -0.012)}, 0.0014 * q, sk, {.cols = 4});
    k.bead("pupil", at(x * 0.007, 0.008, -0.022), 0.003 * q, sk, {.rows = 3, .cols = 5});
    for (int i = 0; i < 3; i++) k.cord("prey", {at(x * 0.003, 0, -0.012 + 0.01 * i), at(x * 0.01, -0.012, -0.014 + 0.01 * i)}, 0.0012 * q, sk, {.cols = 4});
  }
}
/** Where a hat, a collar, a harness, a saddle go on something that stands. */
void places(Kit& k, const Shape& s) {
  const auto ring = [&](std::string_view name, const Str& bone, double u) {
    const Point e = s.at(u);
    k.anchor(name, {.bone = bone, .at = e.p.clone().addScaledVector(e.n, (e.f - e.b) / 2), .up = e.n.clone().negate(), .ahead = e.t.clone().negate(), .r = (e.w + (e.f + e.b) / 2) / 2});
  };
  const auto J = [&](std::string_view n) { const V3 q = k.j(n); return s.near(q[1], q[2]).u; };
  // (before its crown, not over it)
  k.anchor("hat", {.bone = "Head", .at = s.P(0, 0.087, 0.026), .up = s.way(0, 1, 0.55), .ahead = {0, 0, 1}, .r = 0.036 * s.size});
  ring("neck", "Neck1", J("Neck1") * 0.92);
  ring("girth", "Chest", lerp(J("Chest"), 0, -0.12));
  const Point b = s.at(J("Chest") * 0.98);
  k.anchor("saddle", {.bone = "Chest", .at = s.on(b.u, -90), .up = b.n.clone().negate(), .ahead = b.t.clone().negate(), .r = b.w});
  ring("tail", "Tail5", J("Tail5"));
  k.anchor("nose", {.bone = "Head", .at = s.tip, .up = {0, 0.4, 1}, .ahead = {0, 0, 1}, .r = s.b.snout[1] * s.size});
}
/** A thorn on every knob of every other ring, long and short by turns; and over its eyes. */
void thorns(Kit& k, const Shape& s, double much) {
  const auto one = [&](const Vec3& p, const Vec3& d, double L, double r, const Skin& skin) {
    k.coat("thorn", [&](Sink& sink) {
      sweep(sink, {p.clone().addScaledVector(d, -r), p.clone().addScaledVector(d, L * 0.45), p.clone().addScaledVector(d, L).add(Vec3(0, L * 0.12, 0))}, [&](double f) { return Girth(r * (1 - 0.86 * f)); }, skin, {.cols = 6, .caps = true});
    }, p, 0.72);
  };
  for (int n = 1;; n++) {
    const Point* e = ringAt(s, n);
    if (!e || e->tail > 0.86) break;
    const double g = e->thick(), L = clamp(g * 0.62, 0.008, 0.038) * much * (n % 2 ? 1 : 0.5);
    for (int a : e->tail < 0 ? List<int>(std::begin(KEELS), std::end(KEELS)) : List<int>(std::begin(SQUARE), std::end(SQUARE))) {
      // (the keel in front has one in the middle, and only the long ones)
      const bool middle = a == 90;
      if (middle && n % 2 == 0) continue;
      for (int x : {1, -1}) if (x > 0 || !middle) {
        Vec3 p = s.on(e->u, a, g * 0.1), d = p.clone().sub(e->p).normalize().addScaledVector(e->t, -0.15);
        p.x *= x;
        d.x *= x;
        one(p, d.normalize(), L * (middle ? 0.7 : 1), clamp(L * 0.24, 0.0032, 0.0075), k.skinAt(p));
      }
    }
  }
  struct Horn { V3 at, way; double L; };
  k.sides([&](int x) {
    for (const auto& [a, d, L] : {Horn{s.P(0.04, 0.084, 0.044), {0.5, 0.85, 0.1}, 0.026}, Horn{s.P(0.04, 0.0, 0.04), {0.6, -0.75, 0.1}, 0.018}, Horn{s.P(0.016, 0.066, 0.09), {0.2, 0.9, 0.3}, 0.013}})
      one(Vec3(a[0] * x, a[1], a[2]), Vec3(d[0] * x, d[1], d[2]).normalize(), L * much * s.size, 0.0055, k.on("Head"));
  });
}
/** Tassels of skin on its crown, down its nape and its back. */
void mane(Kit& k, const Shape& s, double much) {
  const auto one = [&](const Vec3& p, const Vec3& d, double L, double r, const Skin& skin, int i) {
    for (int j = 0; j < 3; j++) {
      const Vec3 e = d.clone().add(Vec3((hash(i * 3 + j) - 0.5) * 0.9, 0.25 + 0.5 * hash(i * 5 + j), (hash(i * 7 + j) - 0.5) * 0.5)).normalize();
      const double l = L * (0.6 + 0.5 * hash(i + j * 9));
      k.coat("mane", [&](Sink& sink) {
        sweep(sink, {p.clone().addScaledVector(d, -r), p.clone().addScaledVector(e, l * 0.4), p.clone().addScaledVector(e, l * 0.75).add(Vec3(0, -l * 0.05, 0)), p.clone().addScaledVector(e, l).add(Vec3(0, -l * 0.25, -l * 0.08))},
          [&](double f) { return Girth(r * (0.9 - 0.45 * f + 0.3 * sin(f * 3))); }, skin, {.cols = 5, .caps = true});
      }, p, 1.35);
    }
  };
  for (int i = 0; i < 15; i++) {
    const double u = lerp(0.012, s.root * 1.25, i / 14.0);
    const Vec3 p = s.on(u, -90, 0);
    one(p, s.at(u).n.clone().negate(), lerp(0.078, 0.036, i / 14.0) * much, 0.0048, k.skinAt(p), i);
  }
  const Skin H = k.on("Head");
  for (int i = 0; i < 8; i++) {
    const double a = (i / 8.0) * TAU;
    one(s.head(sin(a) * 0.014, 0.1, -0.006 + cos(a) * 0.014), Vec3(sin(a) * 0.6, 0.8, cos(a) * 0.6).normalize(), 0.044 * much * s.size, 0.0042, H, i + 40);
  }
  const V3 cheek[] = {s.P(0.03, 0.09, 0.05), s.P(0.032, -0.012, 0.04), s.P(0.036, -0.012, 0.016)};
  k.sides([&](int x) { for (int i = 0; i < 3; i++) one(Vec3(cheek[i][0] * x, cheek[i][1], cheek[i][2]), Vec3(0.6 * x, i ? -0.7 : 0.7, 0).normalize(), 0.026 * much * s.size, 0.0036, H, i + 60 + x); });
}
/** A stalk, and a blade cut into lobes that is never quite flat; its colours come from how far out on it a place is (`paint`). */
void leaf(Kit& k, const Vec3& p, const Vec3& d, const Vec3& face, double L, double wide, const Skin& skin, int i) {
  const Vec3 x = Vec3().crossVectors(face, d).normalize(), n = Vec3().crossVectors(d, x).normalize();
  const int rows = 11, cols = 6;
  Sink& sink = k.sink("coat");
  const auto bend = [&](double v) { return Vec3(p.clone().addScaledVector(d, L * v).addScaledVector(n, L * 0.16 * sin(v * 3 + i)).add(Vec3(0, -L * 0.16 * v * v, 0))); };
  const auto w = [&](double v) { return wide * (v < 0.28 ? 0.085 : (0.12 + pow(sin(PI * pow((v - 0.28) / 0.72, 0.72)), 0.8)) * (0.78 + 0.3 * sin(v * 26 + i * 2))); };
  for (int g : {1, -1}) {
    Floats P, Q;
    const int from = sink.count();
    for (int r = 0; r <= rows; r++) for (int c = 0; c <= cols; c++) {
      const double v = double(r) / rows, u = (double(c) / cols) * 2 - 1;
      const Vec3 q = bend(v).addScaledVector(x, u * w(v)).addScaledVector(n, wide * 0.18 * abs(u) * sin(v * 9 + i) + g * 0.0028 * (1 - u * u) * (1 - 0.6 * v));
      P.insert(P.end(), {float(q.x), float(q.y), float(q.z)});
      Q.insert(Q.end(), {float(n.x * g), float(n.y * g), float(n.z * g)});
    }
    addGrid(sink, rows + 1, cols + 1, P, [&](int, int) -> const Skin& { return skin; }, {.hint = &Q});
    for (int m = from; m < sink.count(); m++) {
      const int r = (m - from) / (cols + 1), c = (m - from) % (cols + 1);
      char on[40];
      std::snprintf(on, sizeof on, "leaf|%.2f|%.2f|%.1f", double(r) / rows, (double(c) / cols) * 2 - 1, hash(i * 5.3));
      k.tags.push_back({"coat", m, m + 1, on, {}, 1});
    }
  }
}
/** The weeds it is dressed in: stalks that end in ragged leaves, on its head, its back, its belly and all along the tail. */
void leaves(Kit& k, const Shape& s, double much) {
  int i = 0;
  const Vec3 side(1, 0, 0);
  const auto put = [&](double u, double round, double L, double wide, double lean) {
    const Point e = s.at(u);
    const Vec3 p = s.on(u, round, -0.004);
    for (int x : {1, -1}) if (x > 0 || abs(round) != 90) {
      Vec3 d = p.clone().sub(e.p).normalize().addScaledVector(e.t, lean), q = p;
      q.x *= x;
      d.x *= x;
      d.normalize();
      leaf(k, q, d, abs(d.x) > 0.5 ? Vec3(0, 0, 1) : side, L * much, wide * much, k.skinAt(q), ++i);
    }
  };
  put(s.root * 0.1, -90, 0.1, 0.024, -0.2);
  put(s.root * 0.46, -90, 0.17, 0.034, 0.1);
  put(s.root * 0.6, 40, 0.13, 0.03, 0.3);
  put(s.root * 0.6, 90, 0.12, 0.03, 0.4);
  put(s.root * 0.93, 90, 0.16, 0.036, 0.2);
  put(s.root * 0.95, 20, 0.12, 0.028, 0.4);
  put(s.root * 0.84, -90, 0.13, 0.03, -0.35);
  for (int j = 0; j < 6; j++) {
    const double f = j / 5.0, u = lerp(s.root * 1.3, s.length * 0.97, f);
    put(u, j % 2 ? 90 : -90, lerp(0.13, 0.08, f), lerp(0.032, 0.022, f), 0.35);
    if (j % 2 == 0) put(u - 0.02, 0, lerp(0.09, 0.06, f), 0.022, 0.4);
  }
  // on the head: one over the brow, one under the chin, a small one on the nose
  const Skin H = k.on("Head");
  leaf(k, s.head(0, 0.09, 0.0), Vec3(0, 1, -0.25).normalize(), side, 0.11 * much, 0.026 * much, H, ++i);
  leaf(k, s.head(0, -0.012, 0.03), Vec3(0, -1, 0.1).normalize(), side, 0.09 * much, 0.024 * much, H, ++i);
  leaf(k, s.head(0, 0.05, 0.12), Vec3(0, 0.9, 0.35).normalize(), side, 0.05 * much, 0.013 * much, H, ++i);
  k.sides([&](int x) { leaf(k, s.head(0.036 * x, 0.075, 0.0), Vec3(0.6 * x, 0.75, -0.3).normalize(), side, 0.075 * much, 0.018 * much, H, ++i); });
}

void parts(Kit& k) {
  const Shape& s = shape(k.traits);
  const double size = s.size, much = k.b("trim"), C = k.b("crown") * s.b.crown;
  const Str& trim = k.opt("trim");
  k.eye({.at = s.eye, .r = s.er, .dir = {1, 0.05, 0.3}, .iris = 0.74, .pupil = 0.52, .lid = 17, .slant = 3, .rim = 0.15});
  drawFin(k, "Dorsal");
  drawFin(k, "Gill");
  // the points of the crown
  if (C > 0.05) {
    const Vec3 c = s.head(0, 0.088 + 0.024 * C, -0.006 - 0.006 * C), up = s.way(0, 1, -0.2).normalize(), fore(0, -up.z, up.y);
    const Skin H = k.on("Head");
    const double w = size * (0.6 + 0.4 * C), L = (trim == "thorns" ? 0.036 : trim == "warts" ? 0.012 : 0.024) * w;
    for (int i = 0; i < 5; i++) {
      const double q = (i / 5.0) * TAU;
      const Vec3 d = Vec3(1, 0, 0).multiplyScalar(sin(q)).addScaledVector(fore, cos(q));
      k.coat("crown", [&](Sink& sink) {
        sweep(sink, {c.clone().addScaledVector(d, 0.008 * w), c.clone().addScaledVector(d, 0.016 * w + L * 0.25).addScaledVector(up, L * 0.35), c.clone().addScaledVector(d, 0.02 * w + L * 0.42).addScaledVector(up, L)}, [&](double f) { return Girth(0.0074 * w * (1 - 0.8 * f)); }, H, {.cols = 6, .caps = true});
      });
    }
  }
  if (trim == "thorns") thorns(k, s, much);
  if (trim == "mane") mane(k, s, much);
  if (trim == "leaves") leaves(k, s, much);
  twig(k, s);
  brood(k);
  prey(k);
  places(k, s);
}

SpeciesDef seahorse() {
  return {
    .id = "seahorse",
    .label = "Seahorse",
    .about = "The front of a horse, the tail of a monkey, a suit of armour, and it is a fish.",
    .group = "water",
    .plan = "swimmer",
    .scale = 0.24,
    .sliders = {
      {"long", {"Height", 0.85, 1.22}},
      {"belly", {"Belly", 0.72, 1.4}},
      {"head", {"Head", 0.8, 1.3}},
      {"snout", {"Snout", 0.35, 1.6}},
      {"eyes", {"Eyes", 0.7, 1.6}},
      {"crown", {"Crown", 0, 2}},
      {"trim", {"Thorns and leaves", 0.4, 1.7}},
      {"fin", {"Back fin", 0.6, 1.7}},
      {"tail", {"Tail", 0.7, 1.35}},
      {"curl", {"Curl of the tail", 0.5, 1.25}},
    },
    .options = {{"build", {"Build", mapped(BUILDS(), [](const auto& e) { return e.first; })}}, {"trim", {"Trimmings", {"bumps", "thorns", "warts", "mane", "leaves"}}}},
    .patterns = {"golden", "saddles", "zebra", "tiger", "freckles", "warts", "pearls", "dragon"},
    .colors = {{"coat", "#e3a12f"}, {"dark", "#8a4a1c"}, {"light", "#f8e3a4"}, {"mark", "#fff3cf"}, {"fin", "#f3cf7a"}, {"eyes", "#d98a2b"}, {"mouth", "#8c4a3a"}, {"prey", "#f0a08a"}, {"stem", "#c4515a"}, {"leaf", "#7f9a3a"}},
    .breeds = {
      {"common", {.label = "Common seahorse", .about = "Gold, gallant, and a very bad swimmer."}},
      {"thorny", {.label = "Thorny seahorse", .about = "Nobody has swallowed one twice.", .size = 0.9, .body = {{"snout", 1.12}, {"crown", 1.35}, {"belly", 0.9}}, .options = {{"trim", "thorns"}}, .pattern = "saddles", .colors = {{"coat", "#a9b27a"}, {"dark", "#4c5534"}, {"light", "#e9e6bd"}, {"mark", "#f0ecd0"}, {"fin", "#cdd19b"}, {"eyes", "#c9b04a"}}}},
      {"bigbelly", {.label = "Big-bellied seahorse", .about = "The biggest of them, and most of it is in front.", .size = 1.7, .options = {{"build", "pot"}}, .pattern = "freckles", .colors = {{"coat", "#e2c47e"}, {"dark", "#5f4426"}, {"light", "#fbf1d2"}, {"mark", "#f6d56a"}, {"fin", "#ecd69c"}, {"eyes", "#b9772b"}}, .manner = {.tempo = 0.9}}},
      {"zebra", {.label = "Zebra seahorse", .about = "A horse in stripes. It has heard the joke.", .size = 0.6, .body = {{"belly", 0.88}, {"long", 1.05}}, .pattern = "zebra", .colors = {{"coat", "#f0e7c8"}, {"dark", "#2a2320"}, {"light", "#fbf6e2"}, {"mark", "#ffffff"}, {"fin", "#d8caa0"}, {"eyes", "#c7a53c"}}}},
      {"tigertail", {.label = "Tiger-tail seahorse", .about = "Black velvet above, and a yellow tail with rings to hold on with.", .size = 1.05, .body = {{"tail", 1.18}, {"curl", 1.08}}, .pattern = "tiger", .colors = {{"coat", "#3a332e"}, {"dark", "#17130f"}, {"light", "#e8b92f"}, {"mark", "#f7dc7c"}, {"fin", "#c99a2b"}, {"eyes", "#e0b63a"}}}},
      {"maned", {.label = "Maned seahorse", .about = "Short in the face, and it has never been to a barber.", .size = 0.6, .body = {{"belly", 0.86}, {"snout", 0.85}, {"crown", 1.1}}, .options = {{"build", "pot"}, {"trim", "mane"}}, .pattern = "pearls", .colors = {{"coat", "#8c5a8f"}, {"dark", "#46294f"}, {"light", "#e6b9cf"}, {"mark", "#fbe9f0"}, {"fin", "#d58fb1"}, {"eyes", "#d9b14a"}}}},
      {"pygmy", {.label = "Pygmy seahorse", .about = "As big as a grain of rice, and dressed up as the coral it sits on.", .size = 0.2, .body = {{"eyes", 1.05}}, .options = {{"build", "stub"}, {"trim", "warts"}}, .pattern = "warts", .colors = {{"coat", "#eccfcf"}, {"dark", "#b98a96"}, {"light", "#fbeeea"}, {"mark", "#e2405a"}, {"fin", "#f2dfdc"}, {"eyes", "#d8607a"}}, .manner = {.tempo = 1.1}}},
      {"leafy", {.label = "Leafy sea dragon", .about = "It is not a weed. It would like you to go on thinking so.", .size = 1.9, .body = {{"trim", 1.25}}, .options = {{"build", "dragon"}, {"trim", "leaves"}}, .pattern = "dragon", .colors = {{"coat", "#d98a2c"}, {"dark", "#6f3f63"}, {"light", "#f7dc8a"}, {"mark", "#f3e7a0"}, {"fin", "#e8c868"}, {"eyes", "#d8c04a"}, {"leaf", "#7f9a3a"}}, .manner = {.tempo = 0.85}}},
    },
    .skeleton = skeleton,
    .jawOpen = 0,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = {{"coral", {"felt", "stem"}}, {"polyp", {"cloth", "#f6dfa8"}}, {"young", {"plastic", "light"}}, {"prey", {"plastic", "prey"}}},
    .fine = [](double, double y, double z, Kit& k) {
      const V3 j = k.skel.j("Head");
      return y > j[1] - 0.05 && z > j[2] - 0.06 ? 1.9 : shape(k.traits).near(y, z).tail > 0.5 ? 1.25 : 1.0;
    },
    .gaits = {{"swim", {.time = 1.6, .stride = 0.26}}, {"swimfast", {.time = 0.95, .stride = 0.42}}},
    .clips = clips(),
    .wear = wardrobe(),
    .bare = {"feet"},
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_seahorse() {
  bring_animals_clips_swimmer();
  animals::registerSpecies(animals::seahorse());
}
}  // namespace fx
