#include "../../core/prims.h"
#include "../cervids.h"
#include "../paint.h"
#include "../wear.h"

namespace fx::animals {

namespace {

using namespace quadruped_clips;
using namespace cervids;
using cervids::M;

/** A red deer's bones as it stands, 1.6 m to a unit: 0.76 at the withers. What a leg stands on is the fetlock: the pastern and the hoof are one piece under it. */
const Joints& JOINTS() {
  static const Joints q{
    .body = {0.625, -0.03}, .loin = {0.64, -0.14}, .hips = {0.65, -0.235}, .chest = {0.625, 0.085},
    .neck = {{0.665, 0.2}, {0.752, 0.262}, {0.838, 0.308}, {0.918, 0.34}}, .head = {0.985, 0.36},
    .tail = {{0.702, -0.345}, {0.664, -0.392}, {0.612, -0.412}},
    .fore = {.x = 0.062, .foot = 0.05, .blade = {0.71, 0.165}, .shoulder = {0.53, 0.262}, .elbow = {0.462, 0.172}, .wrist = {0.262, 0.182}, .ball = {0.082, 0.172}},
    .hind = {.x = 0.062, .foot = 0.053, .hip = {0.615, -0.262}, .knee = {0.478, -0.182}, .hock = {0.302, -0.365}, .ball = {0.085, -0.35}},
  };
  return q;
}
Look lookOf(const Traits& t) {
  const auto& b = t.body;
  const Str& antlers = t.options["antlers"];
  return {
    .legs = b["legs"], .trunk = b["trunk"], .neck = b["neck"] * (1 + 0.02 * t.toon), .tail = b["tail"],
    .head = 1.12 * b["head"] * (1 + 0.16 * t.toon), .hang = 36 + 26 * (1 - b["poise"]), .long_ = 0.86 * b["muzzle"], .droop = max(0.0, b["lip"]), .snout = 1 + 0.55 * max(0.0, b["lip"]), .roman = b["lip"],
    .lean = 55 * (b["poise"] - 1), .throat = b["throat"],
    .bulk = b["bulk"], .deep = 0.5 + 0.5 * b["bulk"], .belly = b["belly"], .hump = 0.105 * b["hump"], .croup = 0.035 * b["rump"],
    .bone = 0.45 + 0.55 * b["bone"], .hoof = b["hooves"],
    .ears = b["ears"], .perk = antlers == "none" || antlers == "spikes" ? 1 : antlers == "roe" ? 0.6 : 0.25, .eyes = b["eyes"],
  };
}

// ---- antlers --------------------------------------------------------------------------------------------------------------------------------------
struct Spur { double flat = 0; Vec3 front{0, 0, 1}; int only = 0; };
/** What is grown on one head, and with what: how big (`S` along it, `T` across), and from where. */
class Antlers {
  Kit& k;
  double size, S, T, seed;
  Vec3 root;

  /** From the pedicle, the left one's. */
  Vec3 off(double x, double y, double z) const { return root + Vec3(x * S, y * S, z * S); }
  /** A tine from `a` (`f` along what it grows on) the way `d`, `len` long, its tip bent the way `bend`. */
  void spur(const Vec3& a, double f, const Vec3& d, double len, double r, const Vec3& bend, const V2& pale, const Spur& o) {
    const Vec3 w = d.clone().normalize();
    const double L = len * S;
    bough(k, {.line = mapped(List<double>{0, 0.22, 0.45, 0.7, 1}, [&](double v) { return a.clone().addScaledVector(w, L * v).addScaledVector(bend, L * v * v); }), .r = [r, T = T, flat = o.flat](double v) {
      const double q = r * T * (1.12 * (1 - smoothstep(0, 0.25, v)) * 0.25 + 1 - 0.93 * pow(v, 1.5));
      return flat ? Girth(q * flat, q) : Girth(q);
    }, .front = o.front, .furrow = 0.05, .steps = 7, .cols = 8, .pale = pale, .seed = seed + f * 40}, o.only);
  }
  /** The same off a beam. */
  void tine(const Curve& c, double f, const Vec3& d, double len, double r, const Vec3& bend = {0, 0.4, 0}, const V2& pale = {0.45, 1}, const Spur& o = {}) { spur(c(f), f, d, len, r, bend, pale, o); }
  struct Beam { int steps = 22; V2 pale{0.05, 0.85}; int pearls = 34; };
  Curve beam(const List<Vec3>& pts, const Fn<double(double f)>& r, const Beam& o) {
    const Curve c = curve(pts);
    bough(k, {.line = pts, .r = r, .furrow = 0.07, .furrows = 5, .steps = o.steps, .cols = 11, .pale = o.pale, .seed = seed});
    burr(k, c(0.02), c(0.06).sub(c(0)), 0.021 * T);
    // pearls, thick at the root and thinner up the beam
    for (int i = 0; i < o.pearls; i++) {
      const double v = 0.04 + 0.5 * pow(hash(i * 3.3 + seed), 1.3), a = hash(i * 9.1 + seed) * PI * 2, w = r(v), q = (0.0032 + 0.0022 * hash(i * 5.7)) * T;
      const Vec3 t = c(v + 0.03).sub(c(v)).normalize(), x = Vec3().crossVectors(t, {0, 0, 1}).normalize(), y = Vec3().crossVectors(t, x);
      pearl(k, c(v).addScaledVector(x, cos(a) * w * 0.98).addScaledVector(y, sin(a) * w * 0.98), q, 0.3 + 0.25 * hash(i));
    }
    return c;
  }

  void spikes() {
    beam({off(0, 0, 0), off(0.012, 0.05, -0.012), off(0.03, 0.12, -0.02), off(0.034, 0.2, -0.004)}, [T = T](double f) { return 0.014 * T * (1 - 0.86 * pow(f, 1.4)); }, {.steps = 12, .pearls = 20});
  }
  void roe() {
    const Curve c = beam({off(0, 0, 0), off(0.012, 0.06, -0.006), off(0.032, 0.135, -0.012), off(0.03, 0.2, -0.016), off(0.018, 0.255, -0.012)}, [T = T](double f) { return 0.0185 * T * (1 - 0.4 * f) * (1 - 0.75 * smoothstep(0.7, 1, f)); }, {.steps = 16, .pearls = 64});
    tine(c, 0.46, {0.1, 0.62, 1}, 0.105, 0.0115, {0, 0.45, 0});
    tine(c, 0.68, {0.12, 0.7, -1}, 0.082, 0.0105, {0, 0.4, 0});
  }
  void stag() {
    const Curve c = beam({off(0, 0, 0), off(0.035, 0.05, -0.03), off(0.1, 0.13, -0.07), off(0.165, 0.235, -0.085), off(0.195, 0.345, -0.06), off(0.185, 0.45, -0.015)}, [T = T](double f) { return 0.0215 * T * (1 - 0.5 * f); }, {.steps = 26});
    tine(c, 0.035, {0.28, 0.12, 1}, 0.165, 0.0145, {0.05, 0.62, -0.05});
    if (size > 0.55) tine(c, 0.13, {0.52, 0.2, 1}, 0.13, 0.0125, {0, 0.6, 0});
    tine(c, 0.43, {0.35, 0.18, 1}, 0.15, 0.0135, {-0.05, 0.55, 0});
    // the crown, a cup of points at the top
    tine(c, 0.8, {0.95, 0.75, 0.1}, 0.115, 0.0118, {-0.25, 0.4, 0});
    if (size > 0.7) tine(c, 0.88, {-0.25, 0.8, 0.85}, 0.115, 0.0108, {0, 0.3, 0});
    tine(c, 0.985, {-0.3, 1, -0.55}, 0.125, 0.0112, {0, 0.2, 0.1});
    if (size > 0.85) tine(c, 0.98, {0.45, 1, 0.3}, 0.14, 0.0112, {-0.2, 0.2, 0});
  }
  /** The beam of a stag below, and above it a blade that stands fore and aft with fingers down its back edge. */
  void palms() {
    const Curve c = beam({off(0, 0, 0), off(0.035, 0.055, -0.03), off(0.105, 0.135, -0.075), off(0.165, 0.225, -0.1)}, [T = T](double f) { return 0.0185 * T * (1 - 0.18 * f); }, {.steps = 14, .pale = {0.05, 0.4}});
    tine(c, 0.05, {0.25, 0.12, 1}, 0.145, 0.013, {0, 0.6, 0});
    tine(c, 0.72, {0.25, 0.25, 1}, 0.12, 0.012, {0, 0.5, 0});
    const List<Vec3> b{off(0.15, 0.205, -0.094), off(0.19, 0.275, -0.1), off(0.215, 0.35, -0.1), off(0.225, 0.425, -0.085), off(0.215, 0.485, -0.055)};
    const Curve q = curve(b);
    const auto wide = [S = S](double f) { return S * lerp(0.018, 0.092, smoothstep(0, 0.45, f)) * (1 - 0.35 * smoothstep(0.75, 1, f)) * (1 + 0.09 * sin(f * 24)); };
    const Vec3 front = Vec3(0.42, 0, 1).normalize();
    bough(k, {.line = b, .r = [wide, T = T](double f) { return Girth(0.0085 * T * (1 - 0.35 * f), wide(f)); }, .front = front, .furrow = 0.03, .steps = 20, .cols = 14, .pale = {0.35, 0.95}, .seed = seed});
    for (int i = 0; i < 6; i++) {
      const double f = 0.26 + 0.148 * i;
      const Vec3 t = q(min(1, f + 0.05)).sub(q(f - 0.05)).normalize(), back = front.clone().addScaledVector(t, -front.dot(t)).normalize();
      spur(q(f).addScaledVector(back, -wide(f) * 0.72), 0, back.clone().multiplyScalar(-1).addScaledVector(t, 0.35 + 0.28 * i), 0.052 + 0.022 * sin(i * 2.4 + 1) + (i == 0 ? 0.03 : 0), 0.0105, {0, 0.35, 0}, {0.7, 1}, {.flat = 0.6, .front = t});
    }
    tine(q, 0.96, {-0.05, 0.8, 0.6}, 0.07, 0.012, {0, 0.1, 0}, {0.75, 1}, {.flat = 0.6});
  }
  /** Straight out to the sides, and then a great open hand. */
  void shovels() {
    const List<Vec3> b{off(-0.004, 0, 0), off(0.05, 0.004, 0.004), off(0.11, 0.022, -0.004), off(0.185, 0.07, -0.03), off(0.255, 0.145, -0.065), off(0.3, 0.235, -0.105), off(0.315, 0.31, -0.14)};
    const Curve q = curve(b);
    const Vec3 front = Vec3(-0.12, 0.28, 1).normalize();
    const auto wide = [S = S](double f) { return S * lerp(0.019, 0.108, smoothstep(0.16, 0.62, f)) * (1 - 0.5 * smoothstep(0.76, 1, f)) * (1 + 0.05 * sin(f * 30)); };
    bough(k, {.line = b, .r = [wide, T = T](double f) { return Girth(T * lerp(0.0195, 0.0085, smoothstep(0.1, 0.5, f)), wide(f)); }, .front = front, .furrow = 0.035, .steps = 26, .cols = 16, .pale = {0.08, 0.85}, .seed = seed});
    burr(k, q(0.05), q(0.1).sub(q(0)), 0.0185 * T);
    struct Edge { Vec3 a, t, n; };
    const auto edgeAt = [&](double f, int way) {
      const Vec3 t = q(min(1, f + 0.04)).sub(q(max(0, f - 0.04))).normalize(), n = front.clone().addScaledVector(t, -front.dot(t)).normalize();
      return Edge{q(f).addScaledVector(n, way * wide(f) * 0.78), t, n};
    };
    for (int i = 0; i < 6; i++) {
      const Edge e = edgeAt(0.42 + 0.108 * i, 1);
      spur(e.a, 0, e.n.clone().addScaledVector(e.t, 0.25 + 0.2 * i), 0.1 - 0.008 * abs(i - 2) + 0.012 * sin(i * 2.1), 0.0135, {0.02, 0.42, 0}, {0.6, 1}, {.flat = 0.65, .front = e.t});
    }
    for (int i = 0; i < 3; i++) {
      const Edge e = edgeAt(0.8 + 0.09 * i, -1);
      spur(e.a, 0, e.n.clone().multiplyScalar(-0.75).addScaledVector(e.t, 0.6 + 0.35 * i), 0.07, 0.0125, {0, 0.3, 0}, {0.65, 1}, {.flat = 0.65, .front = e.t});
    }
    // the small hand before the brow
    const Vec3 m = q(0.2), fw = Vec3(0.32, 0.12, 1).normalize();
    const List<Vec3> h{m, m.clone().addScaledVector(fw, 0.05 * S), m.clone().addScaledVector(fw, 0.1 * S).add({0, 0.02 * S, 0}), m.clone().addScaledVector(fw, 0.14 * S).add({0, 0.045 * S, 0})};
    const Curve g = curve(h);
    bough(k, {.line = h, .r = [S = S, T = T](double f) { return Girth(0.0105 * T * (1 - 0.3 * f), S * lerp(0.013, 0.031, smoothstep(0.1, 0.75, f))); }, .front = {1, 0, -0.3}, .furrow = 0.04, .steps = 9, .cols = 10, .pale = {0.35, 0.85}, .seed = seed});
    tine(g, 0.9, {-0.35, 0.35, 1}, 0.085, 0.0115, {0, 0.4, 0}, {0.7, 1});
    tine(g, 0.9, {0.25, 0.35, 1}, 0.1, 0.0115, {0, 0.4, 0}, {0.7, 1});
    tine(g, 0.9, {0.85, 0.3, 0.6}, 0.085, 0.0115, {0, 0.4, 0}, {0.7, 1});
  }
  void reindeer() {
    const Curve c = beam({off(0, 0, 0), off(0.025, 0.045, -0.045), off(0.08, 0.12, -0.12), off(0.14, 0.225, -0.165), off(0.18, 0.345, -0.15), off(0.185, 0.45, -0.085), off(0.16, 0.52, 0.0)}, [T = T](double f) { return 0.0165 * T * (1 - 0.4 * f); }, {.steps = 30, .pearls = 14});
    // the shovel over the face, on the one side only; a plain point on the other
    const Vec3 m = c(0.02);
    const List<Vec3> h{m, m + Vec3(-0.004 * S, 0.028 * S, 0.055 * S), m + Vec3(-0.012 * S, 0.04 * S, 0.115 * S), m + Vec3(-0.014 * S, 0.05 * S, 0.165 * S)};
    const Curve g = curve(h);
    bough(k, {.line = h, .r = [S = S, T = T](double f) { return Girth(0.0078 * T, S * lerp(0.0125, 0.046, smoothstep(0.25, 0.92, f))); }, .front = {0, 1, 0}, .furrow = 0.04, .steps = 12, .cols = 12, .pale = {0.3, 0.85}, .seed = seed}, 1);
    const auto finger = [&](double y, double z, double d, double n) { spur(g(0.96).add({0, y * S, z * S - 0.006 * S}), 0, {0, d, 1}, n, 0.0098, {0, 0.2, 0}, {0.75, 1}, {.flat = 0.7, .front = {0, 1, 0}, .only = 1}); };
    finger(0.036, 0, 1.0, 0.06);
    finger(0.014, 0.01, 0.3, 0.07);
    finger(-0.012, 0.01, -0.15, 0.065);
    finger(-0.034, 0, -0.7, 0.05);
    tine(c, 0.02, {0.05, 0.4, 1}, 0.115, 0.0115, {0, 0.4, 0}, {0.4, 1}, {.only = -1});
    // the second, a hand reached out ahead
    const Vec3 n0 = c(0.13), hw = Vec3(0.42, 0.28, 1).normalize();
    const List<Vec3> b2{n0, n0.clone().addScaledVector(hw, 0.075 * S), n0.clone().addScaledVector(hw, 0.15 * S).add({0, 0.018 * S, 0}), n0.clone().addScaledVector(hw, 0.2 * S).add({0, 0.045 * S, 0})};
    const Curve g2 = curve(b2);
    bough(k, {.line = b2, .r = [S = S, T = T](double f) { return Girth(0.0075 * T, S * lerp(0.0125, 0.028, smoothstep(0.4, 0.95, f))); }, .front = {0, 1, -0.2}, .furrow = 0.04, .steps = 12, .cols = 10, .pale = {0.35, 0.85}, .seed = seed});
    tine(g2, 0.92, {0.2, 1.1, 0.6}, 0.075, 0.0098, {0, 0.25, 0}, {0.75, 1});
    tine(g2, 0.92, {0.2, 0.45, 1}, 0.085, 0.0098, {0, 0.25, 0}, {0.75, 1});
    tine(g2, 0.92, {0.25, -0.2, 1}, 0.06, 0.0098, {0, 0.25, 0}, {0.75, 1});
    tine(c, 0.47, {0.1, 0.35, -1}, 0.075, 0.0105, {0, 0.4, 0});
    // the top: points along the back of the bow, the last ones broad
    for (int i = 0; i < 4; i++) tine(c, 0.66 + 0.1 * i, {0.05, 0.9 + 0.1 * i, -0.75 + 0.3 * i}, 0.095 + 0.02 * sin(i * 1.9 + 1), 0.0105, {0, 0.1, 0.25}, {0.6, 1}, {.flat = 0.75});
    tine(c, 0.98, {-0.15, 0.25, 1}, 0.085, 0.0105, {0, 0.35, 0}, {0.75, 1});
  }

 public:
  Antlers(Kit& k, const Look& l) : k(k), size(k.b("antlers")), S(size * l.head), T(1.32 * pow(size, 0.65) * l.head), seed(k.traits.seed), root(v3(headOf(k.skel, l)(0.0195, 0.034, 0.03))) {}
  void draw() {
    const Str kind = k.opt("antlers");
    if (kind == "none" || size < 0.12) return;
    if (kind == "spikes") spikes();
    if (kind == "roe") roe();
    if (kind == "stag") stag();
    if (kind == "palms") palms();
    if (kind == "shovels") shovels();
    if (kind == "reindeer") reindeer();
  }
};

// ---- the coat --------------------------------------------------------------------------------------------------------------------------------------
/** What the paint asks of a body it does not see. */
struct Seat { Look look; double knee, hock, axis, rump; YZ tail; double withers, top; Vec3 throat, neck, root; double long_; Fn<V2(double y, double z)> face; };
const Seat& seat(const Traits& t) {
  return t.kept.get<Seat>([&] {
    const Look l = lookOf(t);
    const Skel S = graceful(JOINTS(), l);
    const auto at = [&](std::string_view n) -> const Vec3& { return S.where(n); };
    const Vec3 neck = at("Head") - at("Neck1"), way = neck.clone().normalize();
    return Seat{.look = l, .knee = at("LeftHand").y, .hock = at("LeftFoot").y, .axis = at("Body").y, .rump = at("Hips").z, .tail = {at("Tail1").y, at("Tail1").z}, .withers = at("Chest").z + 0.04, .top = at("Chest").y + 0.12, .throat = {0, -way.z, way.y}, .neck = way, .root = at("Neck1"), .long_ = neck.length(), .face = headBack(S, l)};
  });
}
/** Spots in rows along the body, as on a fawn: how much of one a place is. */
double dapples(const Spot& p, const Seat& s, double size, double seed) {
  const double u = p.z / size + 0.4 * (noise(p.x, p.y, p.z, 0.14, seed) - 0.5), arc = (atan2(p.y - s.axis + 0.02, abs(p.x) * 1.5) * 0.14) / size, i0 = floor(u), j0 = floor(arc);
  double m = 9;
  for (double i = i0 - 1; i <= i0 + 1; i++) for (double j = j0 - 1; j <= j0 + 1; j++) {
    const double h = hash(i * 17.3 + j * 5.9 + seed + p.side * 3), g = hash(i * 7.1 + j * 23.3 + seed + p.side);
    if (h < 0.1) continue;
    m = min(m, hypot(u - i - 0.5 - (h - 0.5) * 0.45, (arc - j - 0.5 - (g - 0.5) * 0.3) * 1.1) / (0.75 + 0.5 * g));
  }
  return 1 - edge(m + 0.12 * (noise(p.x, p.y, p.z, 0.012, seed) - 0.5), 0.27, 0.05);
}
/** Antler or horn: dark in the root and its furrows, ivory at the tips, or all of it in velvet. */
bool paintBone(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const auto v = paled(p.on);
  if (!v) return false;
  const double n = noise(p.x, p.y, p.z, 0.012, 3) - 0.5;
  if (t.options["velvet"] == "velvet") p.set(c["velvet"]).tone(0.92 + 0.22 * *v + 0.2 * n);
  else p.set(c["antler"]).tone(0.82 + 0.5 * *v).mix(c["tine"], edge(*v + 0.35 * n, 0.72, 0.25));
  return true;
}

/** The long hair of the neck: a stag's mane, a reindeer's white beard. And a moose's bell. */
void ruff(Kit& k, const Look& l) {
  const double much = k.b("ruff");
  const Seat& s = seat(k.traits);
  const bool tundra = k.traits.pattern == "tundra";
  const OnHead P = headOf(k.skel, l);
  if (much > 0.08) k.shag([&](const ShagAt& q) {
    if (q.part != "neck" && !(q.part == "trunk" && q.z > s.root.z + 0.02)) return 0.0;
    const double f = ((q.y - s.root.y) * s.neck.y + (q.z - s.root.z) * s.neck.z) / s.long_, th = q.n.y * s.throat.y + q.n.z * s.throat.z;
    return f < 0.86 && f > (th > 0.2 ? -0.4 : -0.12) && th > (tundra ? -0.2 : -0.75) + 0.8 * max(0.0, f - 0.5) ? 0.95 : 0.0;
  }, {.len = (tundra ? 0.075 : 0.058) * (0.5 + 0.5 * much), .wide = 0.0135, .droop = 0.12, .on = "lock", .gap = 0.0225, .rise = 0.24, .way = [&](const Vec3&, const Vec3& n) {
    const double th = max(0.0, n.y * s.throat.y + n.z * s.throat.z);
    return Vec3(n.x * 0.3, -1, -0.45 + 0.3 * th);
  }, .vary = 0.7});
  if (k.opt("bell") != "yes") return;
  for (int i = 0; i < 12; i++) {
    // (its light is that of the cheek beside it: under the chin it would be night)
    const double v = double(i) / 11, x = ((i % 3) - 1) * 0.008;
    const Vec3 a = v3(P(x, -0.055 - 0.008 * hash(i), 0.03 + 0.055 * v));
    k.coat("mane", [&](Sink& sink) { strand(k, sink, a, {x * 4, -1, -0.12}, (0.1 + 0.07 * sin(PI * (0.2 + 0.7 * v))) * l.head * 0.95, 0.0165 * l.head, k.on("Bell")); }, P(x >= 0 ? 0.035 : -0.035, -0.03, 0.06));
  }
}

// ---- what only a deer does ---------------------------------------------------------------------------------------------------------------------------
using A = ClipContext;

bool grand(const A& a) { return includes(List<Str>{"stag", "palms", "shovels", "reindeer"}, a.options["antlers"]); }
OwnClips clips() {
  return clipsOf({
    {"Call", clip("Roar", "voice", 3.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      if (grand(a)) roar(p, t, a);
      else bark(p, t, {0.5, 1.15, 2.1});
    }, {.marks = {{"call", 0.7}}})},
    {"Rut", CERVID().at("Clash")->with({.label = "Lock antlers and push", .kind = "tricks"})},
    {"Clash", std::nullopt},
    {"RubAntlers", clip("Rub its antlers on a tree", "tricks", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // the brow against the bark, up and down with the whole neck, and round it with a twist
      const double s = wave(u * 4), c = wave(u * 4 + 0.2), side = wave(u), g = armed(a) > 0.2 ? 1 : 0.7;
      present(p, a, 0.72 * g, 0.75);
      p.neck({.up = 11 * s, .left = 15 + 5 * side}).head({.up = -3 + 7 * c, .left = 6 * c, .tilt = 17 * wave(u * 2 + 0.1)});
      p.z += 0.03 * s;
      p.x += 0.025 * side;
      p.y += 0.012 * s;
      p.spine({.arch = 4 * s, .left = 5 + 3 * side});
      p.leg("FL", {.out = 0.05, .ahead = 0.16}).leg("FR", {.out = 0.04, .ahead = -0.05}).leg("HL", {.ahead = -0.13, .tip = 8}).leg("HR", {.ahead = 0.02});
      p.ears({.back = 30, .out = 8});
      listen(p, t, 'R', 36, 2.2, 3.1);
      flick(p, t, 1.1), flick(p, t, 3.0);
      p.blink(0.55 + 0.35 * s);
    }, {})},
    {"FlagTail", clip("Flee with the flag up", "tricks", "flee", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 1);
      // bound after bound with a sail in each, the white tail swung from side to side for the rest to follow
      p.neck({.up = 9}).head({.up = 2 + 4 * armed(a), .left = 7});
      go(p, a, "flee", u, {.drop = 26});
      p.level(0.72);
      p.tail({.up = 104 - M(a).tail, .left = 30 * wave(u * 2 + 0.1), .at = u, .dip = 6});
      p.ears({.back = 18 + 14 * wave(u + 0.3)}).ears({.back = 10, .turn = 40}, 'L');
      p.look(12);
      p.jaw(5);
    }, {.strides = 1})},
    {"Prance", clip("Prance", "tricks", "prance", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 0.5);
      p.neck({.up = 14}).head({.up = -13});
      go(p, a, "prance", u);
      p.level(0.85);
      p.neck({.left = 3 * wave(u)}).head({.tilt = 4 * wave(u + 0.1)});
      p.tail({.up = 56, .wave = 6, .at = u * 2});
      p.ears({.back = -6 + 9 * wave(u * 2)});
    }, {})},
    {"PullSleigh", clip("Pull a sleigh", "tricks", "haul", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 0.2);
      // all of it leans into the harness, and each step is won
      p.up -= 5;
      p.z += 0.07;
      p.y -= 0.03;
      p.neck({.up = -15 - 0.3 * M(a).neck}).head({.up = -8});
      go(p, a, "haul", u);
      p.spine({.arch = 5 + 3 * wave(u * 2 + 0.1)});
      p.level(0.6);
      p.jaw(3 + 3 * wave(u));
      p.ears({.back = 18 + 5 * wave(u * 2)});
      p.tail({.up = 4, .wave = 5, .at = u});
      p.blink(0.15);
    }, {})},
    {"SkyRun", clip("Gallop through the air", "air", 1.5, true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 1);
      // nothing under its hooves but the night: the legs reach and gather in their own time, and all of it rises and sinks
      p.y += 0.85 + 0.09 * wave(u + 0.2);
      p.up += 7 + 6 * wave(u + 0.05);
      p.roll += 3 * wave(u);
      p.spine({.arch = 9 * wave(u + 0.55)});
      const auto leg = [&](const char* id, bool fore, double at) {
        const double q = u - at, s = wave(q), up = max(0.0, wave(q + 0.27));
        fly(p, a, id, 1, {.up = 0.1 + 0.27 * up, .ahead = (fore ? 0.42 : 0.4) * s + (fore ? 0.12 : -0.05), .curl = 34 + 34 * up, .flex = (fore ? 92 : 26) * up});
      };
      leg("HL", false, 0), leg("HR", false, 0.13), leg("FR", true, 0.42), leg("FL", true, 0.58);
      p.neck({.up = 7 + 3 * wave(u + 0.3)}).head({.up = 6});
      p.level(0.7);
      p.tail({.up = 62, .wave = 9, .at = u, .turns = 0.5});
      p.ears({.back = 24 + 8 * wave(u + 0.4)});
      p.jaw(4);
    }, {.speed = 5.5})},
    {"Bow", clip("Bow for a cracker", "tricks", 2.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // twice, the second time lower, and it looks up to see whether that was enough
      const double b = max(0.72 * hold(t, 0.25, 0.6, 0.68, 0.98), hold(t, 1.05, 1.45, 1.6, 2.0)), up = hold(t, 1.9, 2.15, 2.35, 2.6);
      p.neck({.up = (-58 - 0.6 * M(a).neck) * b + 6 * up}).head({.up = -22 * b + 8 * up, .tilt = 13 * up});
      p.up -= 7 * b;
      p.y -= 0.04 * b;
      p.leg("FL", {.ahead = 0.08 * b});
      p.ears({.back = 24 * b - 10 * up});
      p.blink(0.85 * b);
      p.jaw(5 * hold(t, 2.05, 2.15, 2.3, 2.45));
      p.tail({.up = 40 * hold(t, 1.8, 2, 2.3, 2.6), .left = 24 * wave(t * 4) * hold(t, 1.8, 2, 2.3, 2.6)});
    }, {})},
  });
}

// ---- what it wears --------------------------------------------------------------------------------------------------------------------------------
/** The head that is being dressed, and the places its straps go by. */
struct Heads {
  Look l;
  OnHead on;
  Vec3 along, up;
  double hs;
  Skin H;
  explicit Heads(const Kit& k) : l(lookAt(k)), on(headOf(k.skel, l)), along(headWays(l).along), up(headWays(l).up), hs(l.head), H(k.on("Head")) {}
  Vec3 P(double x, double b, double a) const { return v3(on(x, b, a)); }
};
/** A place in the neck, `f` of the way up it: which way it goes there, and how thick it is. */
struct NeckAt { Vec3 c, way; double r; };
NeckAt neckAt(const Kit& k, double f) {
  const Curve c = curve({k.j("Neck1"), k.j("Neck2"), k.j("Neck3"), k.j("Neck4")});
  const Vec3 p = c(f), way = c(min(1, f + 0.05)).sub(c(max(0, f - 0.05))).normalize();
  const auto side = k.flesh.hit(p, {1, 0, 0}, 0.5, true);
  return {p, way, side ? side->x : 0.05};
}
/** The place on a strap a share `f` of the way round it. */
const On& part(const List<On>& strap, double f) { return strap[toInt(round(double(strap.size()) * f))]; }

void harness(Kit& k) {
  const Anchor g = k.need("girth");
  const double W = g.r / 0.1;
  const V3 sh = k.j("LeftUpperArm");
  const double hz = k.j("Hips")[2];
  const Back m = backMap(k, hz - 0.11, sh[2] + 0.02, 12);
  const NeckAt n = neckAt(k, 0);
  const double T = 0.0075 * W;
  const auto trunk = [&](const Vec3& p) { return k.trunkAt(p); };
  const auto soft = loose(k);
  // the breast collar: a padded ring round the root of the neck, edged on both sides
  const Vec3 c = n.c.clone().addScaledVector(n.way, -0.03).add({0, -0.012, 0}), way = (n.way + Vec3(0, 0.15, 0)).normalize();
  const double wide = 0.05 * W;
  const List<On> pad = k.strap("pad", c, way, {.wide = wide * 1.25, .thick = T * 1.3, .cols = 34, .round = true, .skin = soft});
  const List<On> top = k.strap("strap", c, way, {.wide = wide * 0.8, .thick = T, .off = T * 1.45, .cols = 34, .skin = soft});
  for (const int e : {-1, 1}) sweep(k.sink("trim"), mapped(pad, [&](const On& q) { return q.p.clone().addScaledVector(way, e * wide * 0.4).addScaledVector(q.n, T * 0.55); }), Girth(0.0028 * W), [&](const Vec3& p, double) { return soft(p); }, {.closed = true, .cols = 6});
  const int N = static_cast<int>(top.size());
  constexpr int bells = 9;
  for (int i = 0; i < bells; i++) {
    const double v = (double(i) / (bells - 1)) * 2 - 1;
    const On& q = top[toInt(round(mod(N * (0.5 + 0.34 * v), N))) % N];
    bell(k, "metal", "slit", {q.p, (q.n + Vec3(0, -0.35, 0)).normalize()}, 0.0145 * W * (1.15 - 0.3 * abs(v)), soft(q.p));
  }
  // the girth with its saddle pad, a row of bells over the back
  const double z = g.at.z - 0.005;
  const List<On> belt = k.strap("strap", Vec3(0, g.at.y, z), {0, 0, 1}, {.wide = 0.032 * W, .thick = T * 0.8, .off = 0.002, .cols = 40});
  buckle(k, "metal", part(belt, 0.32), 0.034 * W, {0, 1, 0}, SkinAt(trunk(part(belt, 0.32).p)));
  panel(k, m, "pad", [&](double a, double b) -> V3 { return {z + lerp(-0.034, 0.034, a) * W, lerp(-1, 1, b) * 0.115 * W, T * 1.7}; }, 4, 14, T, {.hem = "trim", .hemWide = 0.003 * W});
  for (int i = -3; i <= 3; i++) {
    const On q = m.at(z, i * 0.031 * W);
    const Vec3 p = q.p.clone().addScaledVector(q.n, T * 1.7);
    bell(k, "metal", "slit", {p, q.n}, 0.0125 * W, trunk(p));
  }
  // the ridge strap to the tail, a hip strap over the rump, and on each side the trace that pulls, with its rings
  const auto back = [&](double z0, double z1, double s, int num = 7) { return filled(num, [&](int i) { return m.at(lerp(z0, z1, double(i) / (num - 1)), s).p; }); };
  const double rump = hz - 0.055, down = 0.21 * W;
  tape(k, "strap", back(sh[2] - 0.05, hz - 0.1, 0), {.wide = 0.02 * W, .thick = T * 0.7, .off = 0.003, .n = 30, .skin = trunk});
  const List<On> hip = tape(k, "strap", filled(11, [&](int i) { return m.at(rump, ((double(i) / 10) * 2 - 1) * (down + 0.012)).p; }), {.wide = 0.02 * W, .thick = T * 0.7, .off = 0.004, .n = 34, .skin = soft, .trunk = false});
  stud(k, "metal", part(hip, 0.5), 0.016 * W, trunk(part(hip, 0.5).p), 0.45);
  k.sides([&](int s, const Str&) {
    const On* side = &pad[0];
    for (const On& q : pad) if (q.p.x * s > side->p.x * s) side = &q;
    const Vec3 from = m.at(sh[2] - 0.045, s * down * 0.98).p;
    List<Vec3> line{side->p.clone().lerp(from, 0.35), from};
    for (const Vec3& p : back(sh[2] - 0.08, rump - 0.02, s * down, 8)) line.push_back(p);
    const List<On> t = tape(k, "strap", line, {.wide = 0.024 * W, .thick = T * 0.8, .off = 0.006, .n = 40, .skin = soft, .trunk = false});
    for (const On* q : {&part(t, 0.3), &t.back()}) hoop(k, "metal", q->p.clone().addScaledVector(q->n, 0.003), q->n, 0.0165 * W, 0.0032 * W, soft(q->p));
    for (const double f : {0.45, 0.6, 0.75}) stud(k, "metal", part(t, f), 0.0058 * W, soft(part(t, f).p));
  });
}
/** A place on something round, and the way out there. */
struct Out { Vec3 p, o; };
void wreath(Kit& k) {
  // it goes round what it has on its head: low behind, over the brow before, above the eyes
  const Heads h(k);
  const double hs = h.hs;
  const auto ring = [&](double a) {
    const double x = cos(a), z = sin(a);
    const Vec3 c = h.P(0, 0.018, 0.034), o = Vec3(x, 0, 0).addScaledVector(h.along, z * (z > 0 ? 0.72 : 0.85)).addScaledVector(h.up, 0.42 + (z > 0 ? 0.5 * z : 0)).normalize();
    const auto on = k.flesh.hit(c, o, 0.2);
    return Out{(on ? *on : c.clone().addScaledVector(o, 0.045 * hs)).clone().addScaledVector(o, 0.004 * hs), o};
  };
  constexpr int n = 40;
  const List<Out> at = filled(n, [&](int i) { return ring((double(i) / n) * PI * 2); });
  for (const double e : {0.0, PI}) sweep(k.sink("twig"), filled(n, [&](int i) { return at[i].p.clone().addScaledVector(h.up, 0.004 * sin(i * 1.1 + e)).addScaledVector(at[i].o, 0.004 * cos(i * 1.1 + e)); }), Girth(0.0042 * hs), h.H, {.closed = true, .cols = 6});
  for (int i = 0; i < 40; i++) {
    const Out q = ring(i * 2.39996);
    const Vec3 t = h.along.clone().multiplyScalar(-cos(i * 2.39996)).add({sin(i * 2.39996), 0, 0});
    const double r = hash(i * 3.7);
    const Vec3 d = q.o.clone().multiplyScalar(0.7 + 0.4 * r).addScaledVector(h.up, 0.25 - 0.55 * hash(i * 5.1)).addScaledVector(t, i % 2 ? 0.9 : -0.9);
    leaf(k, i % 7 == 3 ? "fall" : i % 3 ? "leaf" : "young", q.p.clone().addScaledVector(q.o, 0.003), d, (0.044 + 0.02 * r) * hs, 0.0155 * hs, h.H, q.o);
  }
  for (int i = 0; i < 7; i++) {
    const Out q = ring(i * 0.9 + 0.4);
    for (int j = 0; j < 3; j++) k.bead("berry", q.p.clone().addScaledVector(q.o, 0.0115 * hs).add(Vec3(0.008 * cos(j * 2.1 + i), 0.008 * sin(j * 2.1 + i), 0.005 * j - 0.005).multiplyScalar(hs)), 0.0068 * hs, h.H, {.rows = 5, .cols = 8});
  }
  // and a vine round each beam
  for (const int s : {1, -1}) {
    const auto& all = boughs(k);
    const auto b = std::find_if(all.begin(), all.end(), [&](const Grown& q) { return q.side == s; });
    if (b == all.end()) continue;
    const double far = h.l.head * 0.36, f1 = min(0.62, far / max(0.1, b->line(0).distanceTo(b->line(1))));
    const auto pt = [&](double v) {
      const double f = v * f1, a = v * 15;
      const Vec3 t = b->line(f + 0.02).sub(b->line(max(0, f - 0.02))).normalize(), x = Vec3(0, 0, 1).cross(t).normalize(), y = Vec3().crossVectors(t, x), o = x.clone().multiplyScalar(cos(a)).addScaledVector(y, sin(a));
      return Out{b->line(f).addScaledVector(o, min(b->r(f), 0.026 * hs) + 0.003 * hs), o};
    };
    sweep(k.sink("twig"), filled(34, [&](int i) { return pt(double(i) / 33).p; }), Girth(0.0034 * hs), h.H, {.cols = 5, .caps = true});
    for (int i = 0; i < 12; i++) {
      const Out q = pt(0.06 + (0.94 * i) / 11);
      const double r = hash(i * 9.3 + s);
      leaf(k, i % 5 == 2 ? "fall" : i % 2 ? "leaf" : "young", q.p, q.o + Vec3(0.5 * (r - 0.5), 0.5 - 0.9 * hash(i * 4.1), 0.5 * (hash(i) - 0.5)), (0.038 + 0.018 * r) * hs, 0.0135 * hs, h.H);
    }
  }
}
void lanterns(Kit& k) {
  const Heads h(k);
  const double hs = h.hs;
  const Skin& H = h.H;
  const auto lamp = [&](const Vec3& p, double r0, const Vec3& way, double drop, double size) {
    hoop(k, "cord", p, way, r0 * 1.06 + 0.001, 0.0034 * hs, H);
    const Vec3 a = p + Vec3(0, -r0, 0), b = a + Vec3(0, -drop, 0);
    k.cord("cord", {a, a.clone().lerp(b, 0.5), b}, 0.0026 * hs, H, {.cols = 5});
    lantern(k, b, size, H, {"metal", "light"});
  };
  int hung = 0;
  for (const int s : {1, -1}) {
    List<const Grown*> mine;
    for (const Grown& b : boughs(k)) if (b.side == s) mine.push_back(&b);
    // from the ends of what reaches out furthest, not two in one place and none against the head
    struct Place { Vec3 p; double r; Vec3 way; };
    List<Place> spots;
    for (size_t i = 0; i < mine.size(); i++) for (const double f : i ? List<double>{0.55} : List<double>{0.42, 0.72}) {
      const Grown& b = *mine[i];
      const Place q{b.line(f), b.r(f), b.line(f + 0.03).sub(b.line(f - 0.03))};
      if (q.r < 0.03 * hs && abs(q.p.x) > 0.045 * hs) spots.push_back(q);
    }
    std::stable_sort(spots.begin(), spots.end(), [](const Place& a, const Place& b) { return abs(a.p.x) > abs(b.p.x); });
    List<Vec3> done;
    const double R = 0.029 * hs;
    for (const Place& q : spots) {
      if (done.size() >= 3) break;
      if (std::any_of(done.begin(), done.end(), [&](const Vec3& d) { return hypot(d.x - q.p.x, d.z - q.p.z) < 0.075 * hs && abs(d.y - q.p.y) < 0.19 * hs; })) continue;
      const double nth = double(done.size());
      lamp(q.p, q.r, q.way, (0.02 + 0.016 * nth) * hs, R * (1 - 0.12 * nth));
      done.push_back(q.p);
      hung++;
    }
    // a ribbon tied to the beam, its two ends loose
    if (!mine.empty()) for (const double f : {0.2, 0.58}) {
      const Grown& b = *mine[0];
      const Vec3 c = b.line(f), w = b.line(f + 0.03).sub(b.line(max(0, f - 0.03)));
      const double r0 = min(b.r(f), 0.03 * hs);
      const Vec3 a = c + Vec3(s * r0, 0, r0 * 0.6);
      hoop(k, "ribbon", c, w, r0 + 0.002, {0.003 * hs, 0.0085 * hs}, H);
      k.bead("ribbon", a, 0.0105 * hs, H, {.rows = 5, .cols = 8});
      for (const double e : {-1, 1}) {
        k.lock(a, Vec3(s * 0.6, 0.35, e), {.len = 0.042 * hs, .wide = 0.0155 * hs, .thick = 0.4, .skin = H, .sink = "ribbon", .belly = 0.65});
        k.lock(a, Vec3(s * 0.35, -1, e * 0.4), {.len = (0.105 + 0.026 * e) * hs, .wide = 0.0105 * hs, .thick = 0.2, .curl = 0.16 * e, .skin = H, .sink = "ribbon", .belly = 0.7});
      }
    }
  }
  // on a head with nothing on it: a strap behind the ears, a lantern at each cheek
  if (hung) return;
  const List<On> st = k.strap("strap", h.P(0, 0, 0.036), h.along, {.wide = 0.016 * hs, .thick = 0.004 * hs, .off = 0.002, .skin = [&](const Vec3&) { return H; }});
  k.sides([&](int s, const Str&) {
    const On* q = &st[0];
    for (const On& b : st) if (b.p.x * s > q->p.x * s) q = &b;
    lamp(q->p + Vec3(s * 0.008 * hs, 0, 0), 0.004, {1, 0, 0}, 0.018 * hs, 0.0225 * hs);
  });
}
void blanket(Kit& k) {
  const Anchor g = k.need("girth"), saddle = k.need("saddle");
  const double W = saddle.r / 0.1, z0 = saddle.at.z, H = 0.175 * W, L = 0.2, z1 = z0 - 0.105 - 0.03, T = 0.0085 * W;
  const Back m = backMap(k, z1 - 0.02, z1 + L + 0.05, 10);
  const auto skin = drape(k);
  const auto lay = [&](double u, double s, double up) -> V3 { return {z1 + u * L, s * H, up}; };
  panel(k, m, "wool", [&](double a, double b) { return lay(a, lerp(-1, 1, b), T + 0.0025 * sin(b * 60)); }, 16, 34, T, {.hang = true, .hem = "gold", .hemWide = 0.0042 * W, .skin = skin});
  for (const int s : {1, -1}) {
    // across it, from the spine down: a red band between two white lines, a row of stars, and a zigzag over the hem
    panel(k, m, "band", [&](double a, double b) { return lay(a, s * lerp(0.7, 0.9, b), T * 1.45); }, 14, 4, T * 0.7, {.hang = true, .skin = skin});
    for (const double at : {0.66, 0.94}) panel(k, m, "snow", [&](double a, double b) { return lay(a, s * lerp(at - 0.013, at + 0.013, b), T * 1.6); }, 14, 1, T * 0.7, {.hang = true, .skin = skin});
    const List<Vec3> zig = filled(17, [&](int i) {
      const V3 l = lay(0.03 + (0.94 * i) / 16, s * (i % 2 ? 0.75 : 0.85), 0);
      const On q = m.at(l[0], l[1], true);
      return q.p.clone().addScaledVector(q.n, T * 1.5);
    });
    for (int i = 0; i < 16; i++) tape(k, "snow", {zig[i], zig[i].clone().lerp(zig[i + 1], 0.5), zig[i + 1]}, {.wide = 0.0062 * W, .thick = 0.002, .off = 0, .n = 2, .skin = skin, .trunk = false, .free = true});
    // a star of eight points: four long lozenges crossed
    const auto star = [&](double u, double at, double big) {
      for (int q = 0; q < 4; q++) {
        const double an = (double(q) / 4) * PI, c = cos(an), n = sin(an), R = 0.021 * W * big * (q % 2 ? 0.8 : 1), r = 0.0062 * W * big;
        panel(k, m, q % 2 ? "gold" : "snow", [&](double a, double b) -> V3 { const double x = (a + b - 1) * R, y = (a - b) * r; return {z1 + u * L + x * c - y * n, s * (at * H) + x * n + y * c, T * (1.35 + 0.12 * q) + 0.0008}; }, 3, 3, T * 0.6, {.hang = true, .skin = skin});
      }
    };
    star(0.18, 0.46, 1), star(0.5, 0.46, 1.25), star(0.82, 0.46, 1), star(0.34, 0.2, 0.8), star(0.66, 0.2, 0.8);
  }
  // fringes before and behind
  for (const int u : {0, 1}) for (int i = 0; i <= 38; i++) {
    const V3 l = lay(u, (double(i) / 38) * 2 - 1, 0);
    const On q = m.at(l[0], l[1], true);
    strand(k, k.sink(i % 4 == 1 ? "gold" : "snow"), q.p.clone().addScaledVector(q.n, T * 0.7), Vec3(0, 0, u ? 1 : -1).addScaledVector(q.n, 0.16).add({0, -0.55, 0}), 0.027 * W, 0.0042 * W, skin(q.p));
  }
  const List<On> belt = k.strap("girth", Vec3(0, g.at.y, z1 + L * 0.72), {0, 0, 1}, {.wide = 0.03 * W, .thick = T * 0.7, .off = 0.003, .arc = V2{96, 264}});
  k.sides([&](int s, const Str&) {
    const On& q = belt[s > 0 ? 1 : belt.size() - 2];
    hoop(k, "metal", q.p.clone().addScaledVector(q.n, 0.002), q.n, 0.017 * W, 0.0032 * W, k.trunkAt(q.p));
  });
}
/** Moss as it grows over a back: how far down it comes, how thick it is, and what grows in it. */
void moss(Kit& k) {
  const double W = k.need("saddle").r / 0.1, sh = k.j("LeftUpperArm")[2], z1 = k.j("Hips")[2] - 0.085, z2 = sh - 0.02, D = 0.19 * W, T = 0.01 * W;
  const Back m = backMap(k, z1 - 0.01, z2 + 0.03, 12);
  const auto skin = drape(k);
  const auto edgeAt = [&](double u, int s) { return D * (0.86 + 0.16 * sin(u * 17 + s * 2) + 0.1 * sin(u * 41 + s) + 0.1 * sin(PI * u)); };
  const auto deep = [&](double u, double v) { return T * (0.75 + 0.35 * sin(u * 23 + v * 9) * sin(v * 13 - u * 5)); };
  const auto at = [&](double u, double v) {
    const On q = m.at(lerp(z1, z2, u), v * edgeAt(u, v < 0 ? -1 : 1), true);
    return On{q.p.clone().addScaledVector(q.n, deep(u, v)), q.n};
  };
  panel(k, m, "deep", [&](double a, double b) -> V3 { const double v = lerp(-1, 1, b); return {lerp(z1, z2, a), v * edgeAt(a, v < 0 ? -1 : 1), deep(a, v)}; }, 22, 34, T, {.hang = true, .skin = skin});
  // the moss itself: tufts that lie over one another down the sides, longer at the hem
  for (int i = 0; i < 330; i++) {
    const double u = 0.02 + 0.96 * hash(i * 1.7), v = (hash(i * 2.9) * 2 - 1) * (i < 90 ? 1 : 0.97), low = i < 90 ? 0.94 + 0.05 * hash(i) : abs(v);
    const On q = at(u, (v < 0 ? -1 : 1) * low);
    const Vec3 d = Vec3(q.n.x * 0.5, -0.8, (hash(i * 5.3) - 0.62) * 0.9).addScaledVector(q.n, 0.42);
    strand(k, k.sink(i % 5 == 0 ? "bright" : i % 3 ? "moss" : "deep"), q.p.clone().addScaledVector(q.n, -0.003), d, (0.026 + 0.022 * hash(i * 7.7) + (i < 90 ? 0.022 : 0)) * W, 0.0115 * W, skin(q.p));
  }
  const auto frond = [&](double u, double v, const Vec3& way, double len) {
    const On q = at(u, v);
    const Vec3 a = way.clone().addScaledVector(q.n, 0.9).normalize();
    const Skin sk = skin(q.p);
    const Curve c = curve({q.p, q.p.clone().addScaledVector(a, len * 0.5), q.p.clone().addScaledVector(a, len * 0.9).add({0, -len * 0.12, 0}), q.p.clone().addScaledVector(a, len * 1.1).add({0, -len * 0.4, 0})});
    sweep(k.sink("fern"), filled(10, [&](int i) { return c(double(i) / 9); }), [&](double f) { return Girth(0.0024 * W * (1 - 0.7 * f)); }, sk, {.cols = 5, .caps = true});
    for (int i = 1; i < 11; i++) for (const int e : {1, -1}) {
      const double f = 0.12 + 0.085 * i;
      const Vec3 t = c(min(1, f + 0.04)).sub(c(f - 0.04)).normalize(), x = Vec3().crossVectors(t, q.n).normalize();
      leaf(k, "fern", c(f), x.clone().multiplyScalar(e).addScaledVector(t, 0.6), len * 0.34 * sin(PI * (0.22 + 0.7 * f)), len * 0.062, sk, q.n);
    }
  };
  for (const auto& [u, v, x, z, n] : {std::array<double, 5>{0.94, 0.3, 0.5, 0.5, 0.105}, {0.95, -0.34, -0.5, 0.35, 0.095}, {0.2, 0.42, 0.4, -0.7, 0.1}, {0.16, -0.36, -0.4, -0.8, 0.11}, {0.55, 0.66, 0.6, -0.2, 0.085}, {0.6, -0.6, -0.6, 0.1, 0.085}})
    for (const double t : {-0.45, 0.35}) frond(u, v, {x, 0.25, z + t}, n * W * (t < 0 ? 0.8 : 1));
  // toadstools with spots on their caps
  for (const auto& [u, v, n] : {V3{0.5, 0.12, 1.15}, {0.44, 0.2, 0.8}, {0.56, 0.02, 0.65}, {0.78, -0.22, 1}, {0.72, -0.3, 0.7}, {0.3, -0.16, 0.8}}) {
    const On q = at(u, v);
    const Skin sk = skin(q.p);
    const double h = 0.036 * W * n, R = 0.0195 * W * n;
    const Vec3 w = q.n.clone().multiplyScalar(0.55).add({0, 0.7, 0}).normalize(), tip = q.p.clone().addScaledVector(w, h);
    k.spike("stem", {q.p, q.p.clone().lerp(tip, 0.5), tip}, 0.0062 * W * n, sk, {.tip = 0.7, .cols = 8});
    const Mat4 M4 = Mat4().makeRotationFromQuaternion(Quat().setFromUnitVectors({0, 1, 0}, w)).setPosition(tip);
    lathe(k.sink("cap"), {{R * 0.9, -R * 0.18}, {R, -R * 0.1}, {R * 0.88, R * 0.24}, {R * 0.5, R * 0.6}, {0.001, R * 0.72}}, M4, sk, {.cols = 14});
    lathe(k.sink("stem"), {{0.001, 0}, {R * 0.5, -R * 0.04}, {R * 0.92, -R * 0.17}}, M4, sk, {.cols = 14});
    for (int i = 0; i < 6; i++) { const double a = i * 2.4, f = i ? 0.62 : 0; k.bead("stem", Vec3(cos(a) * R * f, R * (0.72 - 0.42 * f), sin(a) * R * f).applyMatrix4(M4), R * 0.15, sk, {.rows = 4, .cols = 6}); }
  }
  // and white flowers
  for (int i = 0; i < 13; i++) {
    const On q = at(0.08 + 0.85 * hash(i * 3.1 + 2), (hash(i * 6.7) * 2 - 1) * 0.8);
    const Skin sk = skin(q.p);
    const Vec3 c = q.p.clone().addScaledVector(q.n, 0.011 * W), x = Vec3(0, 0, 1).cross(q.n).normalize(), y = Vec3().crossVectors(q.n, x);
    for (int j = 0; j < 5; j++) { const double a = (double(j) / 5) * PI * 2 + i; leaf(k, "petal", c, x.clone().multiplyScalar(cos(a)).addScaledVector(y, sin(a)).addScaledVector(q.n, 0.35), 0.0125 * W, 0.0055 * W, sk, q.n); }
    k.bead("heart", c.clone().addScaledVector(q.n, 0.003), 0.0036 * W, sk, {.rows = 4, .cols = 6});
  }
}
void nose(Kit& k) {
  const Heads h(k);
  const Anchor n = k.need("nose");
  const double r = max(0.0245 * h.l.head, n.r * 0.92), hs = h.l.head;
  const Vec3 c = n.at.clone().addScaledVector(h.along, r * 0.42).addScaledVector(h.up, r * 0.18);
  k.bead("bobble", c, r, h.H, {.rows = 14, .cols = 22});
  const auto shine = [&](const Vec3& way, double out, double size) { stud(k, "shine", {c + way.clone().multiplyScalar(r * out), way.clone().normalize()}, r * size, h.H, 0.2); };
  shine({0.42, 0.62, 0.62}, 0.98, 0.2);
  shine({0.62, 0.3, 0.68}, 0.99, 0.09);
  k.sides([&](int s, const Str&) {
    tape(k, "elastic", {h.P(0.018 * s * h.l.snout, 0.004, 0.272), h.P(0.03 * s, 0.002, 0.23), h.P(0.034 * s, -0.004, 0.17), h.P(0.043 * s, -0.004, 0.115), h.P(0.044 * s, -0.004, 0.06), h.P(0.04 * s, 0.004, 0.02), h.P(0.028 * s, 0.026, -0.008), h.P(0, 0.034, -0.014)}, {.wide = 0.0058 * hs, .thick = 0.0022 * hs, .off = 0.001, .n = 34, .skin = h.H, .trunk = false});
  });
}
void scarf(Kit& k) {
  const double S = k.need("neck").r / 0.05, wide = 0.052 * sqrt(S), T = 0.0155 * sqrt(S);
  struct Round { Vec3 way; List<On> ring; };
  const auto roundAt = [&](double f, double tilt, int i) {
    const NeckAt n = neckAt(k, f);
    const Vec3 way = (n.way + Vec3(0.05, tilt, 0)).normalize();
    return Round{way, k.strap("wool", n.c, way, {.wide = wide, .thick = T * (1 + 0.15 * i), .off = 0.002, .cols = 30, .round = true, .skin = k.skinAt})};
  };
  const Round first = roundAt(0.2, 0.12, 0), second = roundAt(0.36, -0.14, 1);
  // knitted ribs round it, the stripes of the pattern
  for (const Round* r : {&first, &second}) for (const double e : {-0.27, 0.27})
    sweep(k.sink("stripe"), mapped(r->ring, [&](const On& q) { return q.p.clone().addScaledVector(r->way, e * wide).addScaledVector(q.n, -T * 0.08); }), Girth(0.0022, wide * 0.085), [&](const Vec3& p, double) { return k.skinAt(p); }, {.closed = true, .cols = 6, .up = r->way});
  // the knot at the side of the throat, and the ends down over the breast
  const On& knot = part(first.ring, 0.36);
  const Skin sk = k.skinAt(knot.p);
  k.bead("wool", knot.p.clone().addScaledVector(knot.n, T * 0.15), {wide * 0.42, wide * 0.5, wide * 0.42}, sk, {.rows = 9, .cols = 14});
  const auto end = [&](double len, double dz, double off) {
    const double L = len * sqrt(S);
    const auto skin = [&](const Vec3& p) { return mixSkin(sk, k.trunkAt(p), 0.75); };
    constexpr int n = 9;
    const Curve c = curve(filled(n + 1, [&](int i) {
      const Onto q = k.flesh.onto(knot.p + Vec3(-0.012 * (double(i) / n), (-L * i) / n, dz * (1 + (2.0 * i) / n)));
      return q.p.clone().addScaledVector(q.n, off * (0.7 + (0.3 * i) / n));
    }));
    for (int i = 0; i < 9; i++) tape(k, i % 3 == 1 ? "stripe" : "wool", {c(double(i) / 9), c((i + 0.5) / 9), c(double(i + 1) / 9)}, {.wide = wide * 0.95, .thick = 0.0075, .off = 0, .n = 4, .skin = skin, .trunk = false, .free = true, .round = true});
    const Vec3 e = c(1), t = c(1).sub(c(0.9)).normalize();
    const Onto q = k.flesh.onto(e);
    const Vec3 x = Vec3().crossVectors(q.n, t).normalize();
    for (int i = 0; i < 8; i++) strand(k, k.sink("fringe"), e.clone().addScaledVector(x, ((double(i) / 7) * 2 - 1) * wide * 0.42).addScaledVector(q.n, 0.004), t.clone().addScaledVector(q.n, 0.12).addScaledVector(x, (hash(i) - 0.5) * 0.2), 0.034 * sqrt(S), 0.0052, skin(e));
  };
  end(0.17, 0.006, 0.016);
  end(0.125, -0.022, 0.008);
}
void saddle(Kit& k) {
  const Anchor g = k.need("girth"), seatAt = k.need("saddle");
  const double W = seatAt.r / 0.1, z0 = seatAt.at.z + 0.01, T = 0.0075 * W;
  const Back m = backMap(k, z0 - 0.12, z0 + 0.13, 9);
  const Skin b = k.on("Body");
  const double y = m.at(z0, 0).p.y;
  panel(k, m, "felt", [&](double a, double c) -> V3 { const double s = lerp(-1, 1, c); return {z0 + lerp(-0.095, 0.092, a) + 0.012 * s * s * (a - 0.5), s * 0.15 * W, T}; }, 12, 22, T, {.hem = "trim", .hemWide = 0.0042 * W});
  // boards along the back carry the bows
  for (const int s : {1, -1}) panel(k, m, "wood", [&](double a, double c) -> V3 { return {z0 + lerp(-0.075, 0.075, a), s * lerp(0.042, 0.092, c) * W, T * 2.1 + 0.003}; }, 9, 4, T * 0.9);
  const auto bow = [&](double z, double h, double tilt) {
    const On foot = m.at(z, 0.088 * W);
    const Vec3 f = foot.p.clone().addScaledVector(foot.n, T * 2.2);
    const double top = m.at(z, 0).p.y + h * W;
    const List<Vec3> line = filled(15, [&](int i) { const double a = lerp(-1, 1, double(i) / 14), u = 1 - pow(abs(a), 2.3); return Vec3(-a * f.x * (1 + 0.1 * u), lerp(f.y, top, u), z + tilt * h * W * u); });
    sweep(k.sink("wood"), line, [&](double v) { const double u = sin(PI * v); return Girth(0.0072 * W, (0.012 + 0.009 * u) * W); }, b, {.cols = 10, .caps = true, .up = {0, 0, 1}});
    // carved: a pale line along it, and a knob on its crown
    for (const int e : {-1, 1}) sweep(k.sink("carving"), mapped(line, [&](const Vec3& p) { return p + Vec3(0, 0, e * 0.0078 * W); }), Girth(0.0022 * W), b, {.cols = 5, .caps = true});
    k.bead("carving", line[7] + Vec3(0, 0.018 * W, 0), {0.011 * W, 0.013 * W, 0.011 * W}, b, {.rows = 7, .cols = 10});
    for (const int i : {3, 11}) stud(k, "metal", {line[i] + Vec3(0, 0, sign(tilt) * 0.008 * W), {0, 0, sign(tilt)}}, 0.0062 * W, b);
  };
  bow(z0 + 0.058, 0.052, 0.2);
  bow(z0 - 0.062, 0.07, -0.34);
  panel(k, m, "fleece", [&](double a, double c) -> V3 { const double s = lerp(-1, 1, c); return {z0 + lerp(-0.05, 0.046, a), s * 0.112 * W, T * 2.6 + (0.016 + 0.005 * sin(a * 21 + s * 9) + 0.004 * sin(s * 25)) * W * (1 - 0.5 * pow(s, 4))}; }, 14, 26, 0.012 * W);
  for (int i = 0; i < 70; i++) {
    const double u = hash(i * 1.9), v = hash(i * 4.3) * 2 - 1;
    const On q = m.at(z0 + lerp(-0.05, 0.046, u), v * 0.113 * W);
    k.lock(q.p.clone().addScaledVector(q.n, T * 2.6 + 0.012 * W), Vec3(v * 0.8, -0.35, u - 0.5).addScaledVector(q.n, 0.4), {.len = 0.02 * W, .wide = 0.0088 * W, .thick = 0.6, .curl = 0.3 * (hash(i) - 0.5), .skin = b, .sink = "fleece", .belly = 0.4});
  }
  const List<On> belt = k.strap("leather", Vec3(0, g.at.y, z0 + 0.012), {0, 0, 1}, {.wide = 0.026 * W, .thick = T * 0.7, .off = 0.003, .arc = V2{62, 298}});
  for (const double f : {0.12, 0.88}) buckle(k, "metal", part(belt, f), 0.026 * W, {0, 1, 0}, SkinAt(k.trunkAt(part(belt, f).p)));
  k.anchor("rider", {.bone = "Body", .at = Vec3(0, y + T * 2.6 + 0.018 * W, z0), .r = 0.09 * W});
}
List<WearDef> wardrobe() {
  return {
    {.id = "deer-harness", .label = "Sleigh harness", .about = "Red leather with a padded breast collar, brass rings for the traces, and a bell for every step.", .slot = "body", .channels = {{"strap", {"leather", "#a3262a"}}, {"pad", {"felt", "#f1e6cf"}}, {"trim", {"leather", "#3c2320"}}, {"metal", {"metal", "#c9a24e"}}, {"slit", {"leather", "#2a1a14"}}}, .for_ = {"deer", "antelope"}, .build = harness},
    {.id = "deer-wreath", .label = "Wreath of leaves", .about = "Oak leaves, ivy and red berries, woven round the brow and up into the antlers.", .slot = "head", .channels = {{"leaf", {"felt", "#5f7f3a"}}, {"young", {"felt", "#9aa648"}}, {"fall", {"felt", "#c4722c"}}, {"berry", {"plastic", "#c22f2a"}}, {"twig", {"leather", "#5a4028"}}}, .for_ = {"deer", "antelope"}, .build = wreath},
    {.id = "deer-lanterns", .label = "Lanterns and ribbons", .about = "Small brass lanterns on the tines, and ribbons between them, to light the last mile home.", .slot = "head", .channels = {{"metal", {"metal", "#a8833e"}}, {"light", {"glow", "#ffc45a"}}, {"cord", {"leather", "#4a2f22"}}, {"ribbon", {"cloth", "#c23a35"}}, {"strap", {"leather", "#7a4a2c"}}}, .for_ = {"deer", "antelope"}, .build = lanterns},
    {.id = "deer-blanket", .label = "Northern blanket", .about = "Thick wool with stars and zigzags woven in, a fringe at both ends, and a braided girth.", .slot = "back", .channels = {{"wool", {"knit", "#2f4a6b"}}, {"band", {"knit", "#b8332f"}}, {"snow", {"felt", "#f3ead8"}}, {"gold", {"felt", "#dca93f"}}, {"girth", {"braid", "#8a5a36"}}, {"metal", {"metal", "#c9a24e"}}}, .for_ = {"deer", "antelope"}, .build = blanket},
    {.id = "deer-moss", .label = "Cloak of the forest", .about = "Moss as thick as a hand, ferns, toadstools and white flowers: it slept too long in one place.", .slot = "back", .channels = {{"moss", {"felt", "#5d7a35"}}, {"bright", {"felt", "#8fa445"}}, {"deep", {"felt", "#3d5a34"}}, {"fern", {"felt", "#6d9a3f"}}, {"cap", {"plastic", "#c5452f"}}, {"stem", {"felt", "#efe4c8"}}, {"petal", {"felt", "#f6f3ea"}}, {"heart", {"plastic", "#e6b437"}}}, .for_ = {"deer", "antelope"}, .build = moss},
    {.id = "deer-nose", .label = "Red nose", .about = "A shining red bobble on an elastic. Somebody has to go in front.", .slot = "face", .channels = {{"bobble", {"plastic", "#d8231f"}}, {"shine", {"glow", "#ffd9cf"}}, {"elastic", {"cloth", "#5a2a26"}}}, .for_ = {"deer", "antelope"}, .build = nose},
    {.id = "deer-scarf", .label = "Knitted scarf", .about = "Twice round the neck and still two long ends, in stripes, with a fringe.", .slot = "neck", .channels = {{"wool", {"knit", "#2f7a6a"}}, {"stripe", {"knit", "#f0e4c6"}}, {"fringe", {"knit", "#d9a03c"}}}, .for_ = {"deer", "antelope"}, .build = scarf},
    {.id = "deer-saddle", .label = "Bow saddle", .about = "Two carved wooden bows with a sheepskin between them: how the north rides, light and without stirrups.", .slot = "back", .channels = {{"wood", {"leather", "#9a6a3a"}}, {"carving", {"leather", "#e6c98c"}}, {"fleece", {"fur", "#efe6d4"}}, {"felt", {"felt", "#7d3b33"}}, {"trim", {"braid", "#d9a441"}}, {"leather", {"leather", "#5a3725"}}, {"metal", {"metal", "#c9a24e"}}}, .for_ = {"deer", "antelope"}, .build = saddle},
  };
}

// ---- the species ----------------------------------------------------------------------------------------------------------------------------------
Skel skeleton(const Traits& t) {
  const Look l = lookOf(t);
  Skel s = graceful(JOINTS(), l);
  if (t.options["bell"] == "yes") s.bone("Bell", "Head", headOf(s, l)(0, -0.045, 0.055));
  return s;
}
void flesh(Kit& k) {
  const Look l = lookOf(k.traits);
  frame(k, l);
  skull(k, l);
  scut(k, l, 0.02);
  finer(k, l);
}
void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  if (paintBone(p, c, t)) return;
  const Seat& s = seat(t);
  const Str &pat = t.pattern, &rump = t.options["rump"];
  const bool mane = p.on == "mane" || p.on == "lock", fore = p.part == "foreleg", leg = fore || p.part == "hindleg", head = p.part == "head" || p.part == "muzzle", neck = p.part == "neck", tail = p.part == "tail", body = !leg && !head && !neck && !tail;
  const bool red = pat == "red", spotted = pat == "spotted", tundra = pat == "tundra", dark = pat == "dark", maned = t.body["ruff"] > 0.4;
  const double wild = noise(p.x, p.y, p.z, 0.045, t.seed + 5) - 0.5, rough = noise(p.x, p.y, p.z, 0.016, t.seed + 8) - 0.5;
  const V2 onHead = head ? s.face(p.y, p.z) : V2{0, 0};
  const double b = onHead[0], a = onHead[1];
  // how far down a leg (0 at the knee or the hock, 1 at the fetlock), how much of a place faces the ground, or the throat; how far up the neck
  const double low = leg ? (fore ? (s.knee - p.y) / (s.knee - 0.085) : (s.hock - p.y) / (s.hock - 0.088)) : -9, inner = -p.nx * p.side, throat = p.ny * s.throat.y + p.nz * s.throat.z, along = ((p.y - s.root.y) * s.neck.y + (p.z - s.root.z) * s.neck.z) / s.long_, pale = dark ? 0.35 : 1;
  p.set(c["coat"]);
  // darker along the back, and one dark line on the ridge of it; pale under the belly and inside the legs
  if (body || neck) p.mix(c["dark"], 0.32 * edge(p.ny + 0.4 * wild, neck ? 0.45 : 0.8, 0.35) * (neck ? 1 - along : 1)).mix(c["light"], pale * (neck ? 0 : edge(-p.ny - 0.45 * max(0.0, p.nz) + 0.35 * wild + 0.2 * rough, 0.42, 0.06)));
  if (leg || p.part == "haunch" || p.part == "shoulder") p.mix(c["light"], 0.85 * pale * edge(inner + 0.3 * wild, 0.45, 0.08) * (1 - edge(low, 0.1, 0.5)));
  const double ridge = (body || neck) && abs(p.x) < 0.02 && p.ny > 0.3 ? 1 - edge(abs(p.x) + 0.012 * rough, 0.0085, 0.004) : 0;
  if (red) {
    if (leg) p.mix(c["dark"], 0.5 * edge(low + 0.6 * wild, -0.1, 0.35));
    p.mix(c["dark"], 0.6 * ridge);
    if (neck || p.part == "shoulder") p.mix(c["dark"], maned ? 0.8 * edge(along * 0.9 + 0.55 * throat + 0.5 * wild, 0.35, 0.3) * edge(p.z, s.withers - 0.02, 0.1) : 0);
  } else if (spotted) {
    const double where = (body || (neck && along < 0.45)) && p.ny > -0.35 && p.nz < 0.5 ? 1 : 0;
    p.mix(c["dark"], 0.75 * ridge);
    p.mix(c["mark"], 0.95 * where * dapples(p, s, 0.047 * (0.6 + 0.4 * t.body["head"]), t.seed));
    if (leg) p.mix(c["light"], 0.35 * edge(low + 0.4 * wild, 0.1, 0.3));
  } else if (tundra) {
    // the neck and the shoulders white, a pale band along the flank, dark legs with white over the hooves
    if (neck || p.part == "shoulder" || mane) p.mix(c["mark"], edge((p.z - s.withers) / 0.3 + 0.55 * throat + 0.7 * wild + 0.3 * rough, 0.42, 0.12));
    if (body) p.mix(c["light"], 0.75 * edge(-p.ny + 0.4 * wild, -0.02, 0.07) * (1 - edge(-p.ny + 0.4 * wild, 0.24, 0.07))).mix(c["dark"], 0.45 * edge(-p.ny + 0.4 * wild, 0.24, 0.07) * (1 - edge(-p.ny + 0.35 * wild, 0.5, 0.1)));
    if (leg) p.mix(c["dark"], 0.75 * edge(low + 0.6 * wild, -0.6, 0.3)).mix(c["mark"], 0.9 * edge(low + 0.12 * rough, 0.98, 0.06));
  } else if (dark) {
    // (a moose stands in grey stockings)
    if (body || neck) p.mix(c["dark"], 0.55 * edge(p.y + 0.12 * wild, s.axis - 0.08, 0.16) * (1 - edge(p.y, s.top + 0.02, 0.1))).mix(c["light"], 0.18 * edge(p.y + 0.06 * wild, s.top + 0.03, 0.06));
    if (leg) p.mix(c["light"], 0.75 * edge(low + 0.5 * wild, -0.35, 0.25));
  } else {
    p.mix(c["dark"], 0.3 * ridge);
    if (leg) p.mix(c["dark"], 0.18 * edge(low + 0.5 * wild, 0.2, 0.4));
  }
  // the flag behind: a pale rump with a dark line round it where it is white, and the tail over it
  const bool none = rump == "none", white = rump == "white";
  if (!none && (body || (leg && !fore))) {
    const double d = hypot(p.x * 0.95, (p.y - s.tail[0] + 0.045) * (p.y > s.tail[0] - 0.045 ? 1.15 : 0.72), (p.z - s.tail[1]) * 1.15) + 0.02 * wild + 0.012 * rough, R = white ? 0.088 : 0.1;
    if (p.nz < 0.35) {
      if (white) p.mix(c["dark"], 0.8 * (1 - edge(d, R + 0.014, 0.006)) * edge(p.y, s.tail[0] - 0.13, 0.03));
      p.mix(white ? c["mark"] : c["light"], 1 - edge(d, R, 0.006));
    }
  }
  if (tail || p.on == "flag") p.set(none && pat != "plain" ? c["coat"] : p.ny < 0.05 && !none ? c["mark"] : c["coat"]).mix(c["dark"], p.ny > 0.25 ? (white ? 0.9 : 0.4) : 0);
  if (head) {
    const double x = abs(p.x) / s.look.head;
    // a dark saddle on the nose, white round the mouth and the eye, a pale throat
    if (dark) p.mix(c["light"], 0.42 * edge(a + 0.05 * wild, 0.2, 0.07));
    else {
      p.mix(c["dark"], 0.5 * edge(b * 1.0 + 0.012 * wild - abs(a - 0.17) * 0.1, 0.019, 0.007) * edge(a, 0.1, 0.05));
      p.mix(c["light"], 0.9 * edge(-b + 0.02 * wild + (a - 0.1) * 0.05, 0.029, 0.006));
      p.mix(c["mark"], 0.95 * edge(a - 0.55 * max(0.0, b) + 0.012 * wild, 0.236, 0.006) * (1 - edge(b, 0.024, 0.006)));
      if (tundra) p.mix(c["mark"], 0.8 * edge(a + 0.03 * wild, 0.222, 0.01));
    }
    p.mix(dark ? c["light"] : c["mark"], (dark ? 0.35 : 0.85) * (1 - edge(hypot(a - EYE[2] + 0.002, b - EYE[1] - 0.002, (x - EYE[0]) * (x < EYE[0] ? 1.15 : 0.5)) + 0.006 * wild, 0.0295 * s.look.eyes, 0.004)));
    if (t.options["tusks"] == "yes" && b > 0.012) p.mix(c["dark"], 0.9 * (1 - edge(abs(x - 0.0195 * smoothstep(0.17, 0.05, a)) + 0.004 * wild, 0.0052, 0.0025)) * (1 - edge(a, 0.165, 0.01)));
    p.mix(c["nose"], edge(a - 0.35 * max(0.0, -b - 0.004) + 0.01 * wild, 0.2645, 0.005) * edge(b, -0.016, 0.004));
    if (p.on.empty() && a > 0.2) p.mix(c["nose"], 0.9 * (1 - edge(abs(b + 0.0185 + 0.06 * (a - 0.226)), 0.0022, 0.002)) * edge(a, 0.222, 0.008));
  }
  if (neck && !tundra && !dark) p.mix(c["light"], 0.75 * edge(throat + 0.3 * wild + 1.2 * (along - 1), 0.62, 0.08) * (maned ? edge(along, 0.8, 0.1) : 1));
  if (p.on == "ear") p.mix(c["dark"], 0.35 + 0.4 * edge(abs(p.x), 9, 1));
  if (p.on == "earIn") p.set(c["earIn"]);
  if (p.on == "earHair") p.set(c["earIn"]).mix(c["mark"], 0.45);
  if (p.on == "lid") p.set(c["coat"]).mix(c["dark"], 0.25);
  // the pen leaves parts of the coat alone, and elsewhere follows the way the hair lies
  if (p.on.empty() && !leg && !tail && (cloud(p.x, p.y, p.z, 0.15, 31) > (head ? 0.42 : 0.52) || (head && a < 0.16))) p.on = "calm";
  if (mane && dark) p.set(c["coat"]).mix(c["dark"], 0.45);
  if (mane && red) p.tone(0.9 + 0.2 * noise(p.x, p.y, p.z, 0.02, 3));
}
void parts(Kit& k) {
  const Look l = lookOf(k.traits);
  face(k, l, {.horned = k.opt("antlers") != "none"});
  hooves(k, l);
  Antlers(k, l).draw();
  const double t = k.b("tail");
  brush(k, {.n = 26, .from = 0.06, .len = 0.0625 * (0.6 + 0.4 * t), .wide = 0.0125 * (0.7 + 0.3 * t), .spread = 0.42});
  ruff(k, l);
  if (k.opt("tusks") != "yes") return;
  const OnHead P = headOf(k.skel, l);
  k.sides([&](int s, const Str&) { k.spike("tooth", {P(0.021 * s, -0.012, 0.218), P(0.0265 * s, -0.03, 0.213), P(0.0275 * s, -0.052, 0.2)}, 0.0046 * l.head, k.on("Head"), {.cols = 7, .steps = 6}); });
}
/** `{ ...GOING, haul: { ...GOING.walk, … } }` */
Named<Gait> gaits() {
  Named<Gait> all = GOING();
  all["haul"] = GOING().at("walk").with({.time = 1.35, .stride = 1.35, .down = 0.68, .lift = {0.15, 0.1}, .ahead = {-0.02, -0.12}, .tip = 44, .bob = {.much = 0.014, .times = 2, .at = 0.2}});
  return all;
}
SpeciesDef deer() {
  return {
    .id = "deer",
    .label = "Deer",
    .about = "From the royal stag and the spotted fawn to the reindeer and the moose.",
    .group = "forest",
    .plan = "quadruped",
    .scale = 1.6,
    .sliders = {
      {"antlers", {"Antlers", 0.3, 1.5}},
      {"legs", {"Legs", 0.7, 1.3}},
      {"trunk", {"Length", 0.8, 1.2}},
      {"bulk", {"Bulk", 0.75, 1.5}},
      {"belly", {"Belly", 0.8, 1.4}},
      {"neck", {"Neck", 0.65, 1.25}},
      {"throat", {"Neck, thick", 0.75, 1.6}},
      {"poise", {"Head carried", 0.3, 1.2}},
      {"head", {"Head", 0.8, 1.45}},
      {"muzzle", {"Muzzle", 0.65, 1.5}},
      {"lip", {"Upper lip", 0, 1.3, 0}},
      {"ears", {"Ears", 0.6, 1.6}},
      {"eyes", {"Eyes", 0.75, 1.3}},
      {"hump", {"Hump", 0, 1.3, 0}},
      {"rump", {"Rump", 0, 1.5, 0}},
      {"bone", {"Bones", 0.7, 1.6}},
      {"hooves", {"Hooves", 0.75, 1.8}},
      {"ruff", {"Mane", 0, 1.5, 0}},
      {"tail", {"Tail", 0.5, 1.6}},
    },
    .options = {
      {"antlers", {"Antlers", {"stag", "none", "spikes", "roe", "palms", "shovels", "reindeer"}}},
      {"velvet", {"Antlers are", {"clean", "velvet"}}},
      {"rump", {"Rump", {"cream", "white", "none"}}},
      {"bell", {"Bell under the chin", {"no", "yes"}}},
      {"tusks", {"Tusks", {"no", "yes"}}},
    },
    .patterns = {"red", "spotted", "tundra", "dark", "plain"},
    .shapedBy = {"pattern", "seed"},
    .colors = {{"coat", "#9c5a30"}, {"dark", "#4a2a1b"}, {"light", "#e3c39a"}, {"mark", "#f5ecd8"}, {"eyes", "#3a2115"}, {"nose", "#241d1c"}, {"earIn", "#d9b99a"}, {"hoof", "#2f2824"}, {"mouth", "#7a3a3c"}, {"antler", "#6d4c30"}, {"tine", "#efe2c2"}, {"velvet", "#7b5a44"}},
    .breeds = {
      {"stag", {.label = "Red stag", .about = "The king of the glen, twelve points and a mane.", .body = {{"throat", 1.5}, {"ruff", 1.3}, {"bulk", 1.34}, {"antlers", 1.02}, {"neck", 1}, {"bone", 1.08}}, .colors = {{"coat", "#8d5533"}}}},
      {"hind", {.label = "Hind", .about = "Slender and never off her guard.", .size = 0.86, .body = {{"throat", 0.92}, {"bulk", 0.94}, {"ears", 1.12}, {"head", 0.96}, {"neck", 1.06}}, .options = {{"antlers", "none"}}, .colors = {{"coat", "#9c6a42"}}, .clips = {{"Rut", std::nullopt}, {"RubAntlers", std::nullopt}}}},
      {"fallow", {.label = "Fallow buck", .about = "Spotted like the light under trees, with antlers like open hands.", .size = 0.78, .body = {{"throat", 1.1}, {"legs", 0.94}, {"head", 0.98}, {"antlers", 1.05}, {"tail", 1.35}, {"muzzle", 0.92}}, .options = {{"antlers", "palms"}, {"rump", "white"}}, .pattern = "spotted", .colors = {{"coat", "#a86f3f"}, {"dark", "#33221a"}, {"light", "#ecd9b6"}}}},
      {"roe", {.label = "Roebuck", .about = "Small, high behind, all ears, and gone in one bound.", .size = 0.56, .body = {{"legs", 1.02}, {"trunk", 0.9}, {"bulk", 0.92}, {"neck", 0.95}, {"head", 1.12}, {"muzzle", 0.8}, {"ears", 1.22}, {"eyes", 1.12}, {"rump", 0.8}, {"throat", 0.88}, {"tail", 0.5}, {"bone", 0.95}}, .options = {{"antlers", "roe"}, {"rump", "white"}}, .pattern = "plain", .colors = {{"coat", "#a86136"}, {"dark", "#5a3825"}, {"light", "#e6c79c"}, {"nose", "#1f1a19"}}}},
      {"reindeer", {.label = "Reindeer", .about = "Grey as the tundra, a white collar, and hooves like snowshoes.", .size = 0.92, .body = {{"legs", 0.84}, {"bulk", 1.2}, {"belly", 1.15}, {"neck", 0.8}, {"throat", 1.35}, {"poise", 0.55}, {"head", 1.12}, {"muzzle", 1.02}, {"lip", 0.22}, {"ears", 0.68}, {"hooves", 1.6}, {"bone", 1.3}, {"ruff", 1.5}, {"tail", 0.8}, {"eyes", 0.95}}, .options = {{"antlers", "reindeer"}, {"rump", "white"}}, .pattern = "tundra", .colors = {{"coat", "#77685c"}, {"dark", "#463b35"}, {"light", "#cfc4b4"}, {"mark", "#efe8da"}, {"antler", "#7a5c42"}, {"nose", "#3a302c"}, {"earIn", "#b9a898"}, {"hoof", "#2b2624"}}, .manner = {.graze = 26}}},
      {"moose", {.label = "Moose", .about = "Two metres at the hump, on stilts, with shovels for a crown.", .size = 1.32, .body = {{"legs", 1.2}, {"trunk", 0.98}, {"bulk", 1.2}, {"neck", 0.68}, {"throat", 1.35}, {"poise", 0.52}, {"head", 1.28}, {"muzzle", 1.42}, {"lip", 1.25}, {"ears", 1.1}, {"eyes", 0.8}, {"hump", 1.15}, {"bone", 1.3}, {"hooves", 1.25}, {"tail", 0.55}, {"antlers", 1.12}, {"ruff", 0.25}}, .options = {{"antlers", "shovels"}, {"rump", "none"}, {"bell", "yes"}}, .pattern = "dark", .colors = {{"coat", "#4b362b"}, {"dark", "#241a17"}, {"light", "#a18d7a"}, {"antler", "#8b6a45"}, {"nose", "#3c302b"}, {"earIn", "#8d7866"}}, .manner = {.graze = 18}}},
      {"fawn", {.label = "Fawn", .about = "A week old, mostly legs and eyes.", .size = 0.5, .body = {{"legs", 1.12}, {"trunk", 0.82}, {"bulk", 0.86}, {"neck", 0.82}, {"throat", 0.82}, {"head", 1.42}, {"muzzle", 0.68}, {"ears", 1.18}, {"eyes", 1.28}, {"bone", 1.1}, {"hooves", 0.9}, {"belly", 0.9}, {"tail", 1.1}}, .options = {{"antlers", "none"}}, .pattern = "spotted", .colors = {{"coat", "#a86d42"}, {"dark", "#6b4028"}, {"light", "#f0d6b0"}, {"earIn", "#e8c0a8"}}, .manner = {.tempo = 1.3}, .clips = {{"Rut", std::nullopt}, {"RubAntlers", std::nullopt}}}},
      {"muntjac", {.label = "Muntjac", .about = "Knee-high, hunched, tusked, and it barks.", .size = 0.4, .body = {{"legs", 0.74}, {"trunk", 0.94}, {"bulk", 1.05}, {"neck", 0.74}, {"poise", 0.72}, {"head", 1.32}, {"muzzle", 0.84}, {"ears", 0.85}, {"eyes", 1.1}, {"rump", 1.3}, {"belly", 1.15}, {"tail", 1.3}, {"antlers", 0.5}, {"throat", 1.05}}, .options = {{"antlers", "spikes"}, {"rump", "none"}, {"tusks", "yes"}}, .pattern = "plain", .colors = {{"coat", "#925331"}, {"dark", "#40271c"}, {"light", "#dfb98c"}}}},
      {"white", {.label = "White stag", .about = "The one in the story, seen once and followed for ever.", .size = 1.06, .body = {{"throat", 1.2}, {"neck", 1.1}, {"legs", 1.06}, {"ruff", 1.15}, {"antlers", 1.35}, {"ears", 1.05}}, .options = {{"rump", "none"}}, .pattern = "plain", .colors = {{"coat", "#ece7dd"}, {"dark", "#b7afae"}, {"light", "#faf7f0"}, {"antler", "#b99a62"}, {"tine", "#fdf3d0"}, {"eyes", "#46629a"}, {"nose", "#8d6c6a"}, {"earIn", "#e8c9bf"}, {"hoof", "#a78d5c"}}}},
    },
    .skeleton = skeleton,
    .jawOpen = 6,
    .flesh = flesh,
    .paint = paint,
    .fur = FurLook{.len = 0.05, .gap = 0.0092, .much = 0.26, .dark = 0.32, .light = 0.16},
    .parts = parts,
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] - 0.02 && y > k.j("Head")[1] - 0.3 ? 1.9 : 1.0; },
    .manner = {.graze = 44, .bend = 125},
    .gaits = gaits(),
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_deer() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::deer());
}
}  // namespace fx
