#include "../clips/tentacled.h"
#include "../kit.h"
#include "octopus.h"

namespace fx::animals {

namespace {

using namespace tentacled;
using namespace tentacled_clips;
using octopus::hoop, octopus::shift;

/** A star with broad arms, a small disc with five snakes on it, or a ball of spines that walks on the lowest ten. */
enum Form { STAR, BRITTLE, URCHIN };
int armsIn(const Str& said) { return said == "six" ? 6 : said == "eight" ? 8 : said == "eleven" ? 11 : said == "eighteen" ? 18 : 5; }
/** The measures everything goes by. */
struct Plan {
  Form form;
  bool brittle, urchin;
  int n;
  /** Its middle's half width; how long, how wide, how high over the ground's side of it and how deep under that its arms are. */
  double D, R, W, H, B;
  double low, mid, top;
  /** How high it stands (the slider). */
  double high;

  /** How wide an arm is on its way out, and how much of `v`, its height or its depth, is left there. */
  double wide(double f) const { return W * (1 - (brittle ? 0.8 : 0.72) * pow(f, brittle ? 0.8 : 1.12)); }
  double deep(double v, double f) const { return max(0.35 * wide(f), v * (1 - 0.66 * pow(f, 1.2))); }
};
const Plan& planOf(const Traits& t) {
  return t.kept.get<Plan>([&] {
    const auto& b = t.body;
    const Str& said = t.options["form"];
    const Form form = said == "brittle" ? BRITTLE : said == "urchin" ? URCHIN : STAR;
    const bool brittle = form == BRITTLE, urchin = form == URCHIN;
    const int n = urchin ? 10 : brittle ? 5 : armsIn(t.options["arms"]);
    const double high = b["high"], D = (urchin ? 0.2 : brittle ? 0.105 : 0.118 + 0.0066 * (n - 5)) * b["disc"], H = (brittle ? 0.026 : 0.062) * high, B = (brittle ? 0.018 : 0.03) * high;
    // (it stands on its little feet, not on its skin)
    const double low = 0.011, mid = urchin ? low + 0.03 + D * 0.8 * high : low + B;
    return Plan{
      .form = form, .brittle = brittle, .urchin = urchin, .n = n, .D = D, .R = (brittle ? 0.8 : urchin ? 0.37 : 0.5) * b["arms"],
      .W = (brittle ? 0.037 : urchin ? 0.015 : 0.108 * pow(5.0 / n, 0.55)) * b["fat"], .H = H, .B = B, .low = low, .mid = mid, .top = urchin ? mid + D * 0.8 * high : low + B + H, .high = high,
    };
  });
}
constexpr double HIGH = 0.26;

/** A ball does not lie: it stands on its lowest spines, and goes on them. */
TentStyle standsOnSpines(TentStyle q) {
  q.ease = [](Moment& m, double at, double much) {
    m.each([&](Arm& a) { a.lift([&](double f) { return 5 * much * wave(at * 2 + a.h) * f; }).bend([&](double f) { return 7 * much * f * wave(at + a.h * 2); }); });
    m.y += 0.005 * much * wave(at * 2);
    m.p.turn("Disc", 1.6 * much * wave(at), 0, 1.6 * much * wave(at + 0.3));
  };
  q.go = [](Moment& m, double u, const Pace& g, const Going& o) {
    const double fast = o.fast, turn = o.turn;
    m.each([&](Arm& a, int i) {
      const Step s = step(u + 0.5 * (i % 2) + 0.06 * a.h, g.down);
      a.lift([&](double f) { return (24 + 14 * fast) * s.up * (0.5 + f); }).bend(turn ? 24 * turn * s.way : -(24 + 12 * fast) * a.left() * s.way).lift(turn ? 0 : (16 + 8 * fast) * a.ahead() * s.way);
    });
    m.y += 0.012 + 0.008 * (1 + fast) * wave(u * 2);
    m.p.turn("Disc", 4 * (1 + fast) * wave(u + 0.1), 0, 5 * (1 + fast) * wave(u + 0.35));
  };
  q.hide = [](Moment& m, double k, double at) {
    m.to(k, [&](Moment& b) {
      // down on its mouth with all its spines laid in
      b.y -= 0.026;
      b.each([&](Arm& a) { a.lift([&](double f) { return 44 + 24 * f + 3 * wave(at + a.h); }); });
      grow(b.p, "Disc", 1, 0.97 + 0.02 * wave(at), 1);
      b.p.blink(0.5);
    });
  };
  q.show = [](Moment& m, double k, double at) {
    m.to(k, [&](Moment& b) {
      b.y += 0.035;
      b.each([&](Arm& a) { a.lift(-12 + 6 * wave(at * 3 + a.h)); });
      grow(b.p, "Disc", 1.07 + 0.015 * wave(at * 4));
      b.p.turn("Disc", -9, 0, 2 * wave(at * 6));
    });
  };
  q.limp = [](Moment& m, double k) {
    m.to(k, [](Moment& b) {
      b.p.turn("Disc", 0, 0, 158);
      b.y += 0.06;
      b.each([](Arm& a) { a.lift([&](double f) { return -30 - 40 * a.h * f; }).bend(16 * (a.h - 0.5)); });
      b.p.blink(0.62);
    });
  };
  return q;
}

/** Its face, for a story, is on its back: read from ahead as it lies, and upright when it stands on two of its arms (the one behind it is then on top). A ball has it in front. */
V3 eyeAt(const Plan& q) {
  if (q.urchin) return {0.4 * q.D, q.mid + 0.32 * q.D * 0.8 * q.high, 0.8 * q.D};
  return {0.44 * q.D, q.top + 0.02 * q.D, -0.12 * q.D};
}
V3 lookOf(const Plan& q) { return q.urchin ? V3{0.28, 0.28, 0.95} : V3{0.12, 0.86, 0.42}; }

Skel skeleton(const Traits& t) {
  const Plan& q = planOf(t);
  const double D = q.D, R = q.R, B = q.B, low = q.low, mid = q.mid;
  TentStyle style = q.urchin ? standsOnSpines(LYING()) : LYING();
  // (as high off the bed as its arms hang down when it swims)
  style.low = HIGH, style.hover = max(0.4, 0.95 * R), style.arch = 0, style.land = 0;
  style.curl = q.brittle ? 10 : 14 * min(1.0, 5.0 / q.n + 0.2), style.wind = q.brittle ? 40 : 0;
  style.lumps = {{"Disc", {0, mid, 0}, mid - 0.004}};
  Skel s = tentacled::tentacled({.body = {0, HIGH, 0}, .style = style});
  s.bone("Disc", "Body", {0, mid, 0});
  const List<double> ways = ring(q.n, 180);
  for (int i = 0; i < q.n; i++) {
    const double way = ways[i], l = R * (1 + 0.07 * (hash(i * 3.3 + t.seed * 0.7) - 0.5) * (q.urchin ? 0 : 1));
    if (q.urchin) {
      const List<V2> pts{{0.8 * D, mid - 0.5 * D}, {lerp(0.8 * D, l, 0.5), lerp(mid - 0.5 * D, 0.03, 0.42)}, {l, 0.012}};
      arm(s, {.way = way, .line = spoke(way, pts), .n = 2, .girth = [&](double f) { return q.W * (1 - 0.6 * f); }, .on = "Disc", .taper = 1, .foot = 1});
      continue;
    }
    SpokeOptions winding;
    if (q.brittle) winding.bow = [i](double f) { return 0.05 * sin(TAU * (f * 0.8 + i * 0.37)) * f; };
    arm(s, {
      .way = way, .line = spoke(way, mapped(Doubles{0, 0.33, 0.66, 1}, [&](double f) { return V2{lerp(0.3 * D, l, f), low + q.deep(B, f)}; }), winding), .n = q.brittle ? 13 : q.n > 12 ? 4 : q.n > 7 ? 6 : 7,
      .girth = [&](double f) { return Radius(q.wide(f), q.deep(q.H, f), q.deep(B, f)); }, .on = "Disc", .taper = 0.62,
    });
  }
  if (t.options["face"] == "friendly") {
    const V3 e = eyeAt(q);
    s.pair("Eye", "Disc", e).pair("Lid", "Disc", e);
    s.roles.eye = "Eye", s.roles.lid = "Lid";
  }
  s.roles.head = "Disc";
  return s;
}

void flesh(Kit& k) {
  const Plan& q = planOf(k.traits);
  const double D = q.D, B = q.B, H = q.H, low = q.low, mid = q.mid;
  Flesh& f = k.flesh;
  f.cell = q.brittle ? 0.0098 : 0.0112;
  if (q.urchin) {
    f.ball({.part = "disc", .bone = "Disc", .at = {0, mid, 0}, .r = {D, D * 0.8 * q.high, D}, .k = 0.01});
    armFlesh(k, {.k = 0.012});
    return;
  }
  f.ball({.part = "disc", .bone = "Disc", .at = {0, low + (B + H) * 0.52, 0}, .r = {D * 1.06, (B + H) * (q.brittle ? 0.66 : 0.58), D * 1.06}, .k = 0.03});
  armFlesh(k, {.k = q.brittle ? 0.016 : 0.045});
}

// ---- what is on its skin ---------------------------------------------------------------------------------------------------------------------------------
/** A knob on the skin: half sunk in, its own height. */
void stud(Kit& k, std::string_view channel, const Vec3& p, const Vec3& n, double r, double high, const Skin& skin, int rows = 4) {
  const Vec3 x = Vec3(0.31, 0.2, 0.93).cross(n).normalize().multiplyScalar(r), z = Vec3().crossVectors(x, n).normalize().multiplyScalar(r);
  ball(k.sink(channel), Mat4().makeBasis(x, n.clone().multiplyScalar(r * high), z).setPosition(p.clone().addScaledVector(n, -r * 0.12)), skin, {.rows = rows, .cols = k.n(8)});
}
/** A place on its real skin (the arms run into each other at their roots). */
struct OnSkin { Vec3 p, n; Skin skin; };
OnSkin onSkin(const Kit& k, const ArmInfo& a, double f, double round) {
  const TentSkel& s = skelOf(k);
  const Onto o = k.flesh.onto(s.on(a, f, round).p);
  return {o.p, o.n, s.skinOf(a, f)};
}
/** Plates down the back of a snake, and three thorns on each side of every one. */
void plates(Kit& k, const Plan& q, const ArmInfo& a) {
  const TentSkel& s = skelOf(k);
  const double size = k.b("knobs");
  const int N = 22;
  for (int i = 0; i < N; i++) {
    const double f = 0.13 + (0.85 * i) / N, w = q.wide(f);
    const RingPoint c = s.on(a, f, 0, 0);
    const tentacled::Place d = s.place(a, f);
    const Skin skin = s.skinOf(a, f);
    stud(k, "thorn", c.p, c.n, w * 0.62, 0.35, skin, 3);
    for (const int g : {1, -1}) for (const auto& [e, z] : {V2{62, 1}, V2{96, 0.8}}) {
      const RingPoint h = s.on(a, f, g * e, 0);
      const Vec3 out = h.n.clone().addScaledVector(d.d, 0.45).normalize();
      k.spike("thorn", {h.p.clone().addScaledVector(h.n, -0.002), h.p.clone().addScaledVector(out, w * 0.7 * z * size), h.p.clone().addScaledVector(out, w * 1.35 * z * size)}, w * 0.2, skin, {.tip = 0.3, .cols = 4, .steps = 2});
    }
  }
}
/** What grows on the arms of a star, and the plates along their edges, with which it is laid out on the sand. */
void knobs(Kit& k, const Plan& q, const ArmInfo& a, const Fn<bool(const Vec3& p)>& free) {
  const Str& kind = k.traits.options["skin"];
  const double size = k.b("knobs"), few = q.n > 10 ? 0.62 : 1, long_ = a.long_;
  const auto put = [&](double f, double round, std::string_view channel, double r, double high) { const OnSkin c = onSkin(k, a, f, round); if (free(c.p)) stud(k, channel, c.p, c.n, r, high, c.skin); };
  if (kind == "horned") {
    // chips of chocolate: a few, big, and in a row
    for (int i = 0; i < 5; i++) {
      const double f = std::array{0.3, 0.45, 0.59, 0.72, 0.84}[i], r = 0.024 * size * (1 - 0.5 * f), h = r * 2;
      const OnSkin c = onSkin(k, a, f, i % 2 ? 7 : -7);
      if (free(c.p)) k.spike("knob", {c.p.clone().addScaledVector(c.n, -r * 0.3), c.p.clone().addScaledVector(c.n, h * 0.55), c.p.clone().addScaledVector(c.n, h)}, r, c.skin, {.tip = 0.42, .cols = 9, .steps = 4});
    }
    for (const int g : {1, -1}) for (int i = 0; i < 5; i++) put(0.34 + i * 0.13, g * (46 + 6 * (i % 2)), "knob", 0.0085 * size, 1);
  } else if (kind == "bristly") {
    const int N = int(fx::round(9 * few + 3));
    for (int i = 0; i < N; i++) for (const double r : i % 2 ? Doubles{-34, 34} : Doubles{0, -66, 66}) put(0.2 + (0.76 * i) / N, r + 14 * (hash(i * 3.1 + a.i) - 0.5), "knob", 0.0068 * size * (1.1 - 0.4 * (double(i) / N)), 1.7);
  } else if (kind == "knobbed") {
    // a chain down the middle, a net of smaller ones beside it
    const int N = int(fx::round((long_ / 0.036) * few));
    for (int i = 0; i < N; i++) { const double f = 0.14 + (0.84 * i) / N; put(f, 3 * sin(i * 2.3), "knob", 0.0142 * size * (1.1 - 0.5 * f) * pow(q.W / 0.108, 0.4), 1.05); }
    for (const auto& [g, m] : {V2{26, 0.5}, V2{-26, 0.5}, V2{50, 0}, V2{-50, 0}, V2{72, 0.5}, V2{-72, 0.5}}) for (int i = 0; i < N; i++) {
      const double f = 0.17 + (0.8 * (i + m)) / N, j = hash(i * 7.7 + g + a.i);
      if (j > 0.2) put(f, g + 9 * (j - 0.6), "knob", 0.0078 * size * (0.75 + 0.5 * j) * (1.12 - 0.5 * f), 1.15);
    }
  }
  const bool smooth = kind == "smooth";
  const int M = int(fx::round((long_ / (smooth ? 0.034 : 0.026)) * (q.n > 10 ? 0.7 : 1)));
  for (const int g : {1, -1}) for (int i = 0; i < M; i++) { const double f = 0.12 + (0.87 * i) / M; put(f, g * 97, "rim", 0.0115 * (1.15 - 0.55 * f) * (smooth ? 0.8 : 1) * (q.n > 10 ? 0.8 : 1), 0.95); }
}
/** On its middle: a ring of them, and one of another sort, a sieve that lets the water in. */
void middle(Kit& k, const Plan& q, bool face) {
  const Str& kind = k.traits.options["skin"];
  const double D = q.D, top = q.top, size = k.b("knobs");
  const Skin disc = k.on("Disc");
  if (kind != "smooth" && !face) for (int i = 0; i < 16; i++) {
    const double r = i < 6 ? 0.36 : 0.78, a = i * 2.39996 + 0.4;
    const Onto c = k.flesh.onto({sin(a) * r * D, top, cos(a) * r * D});
    if (kind != "horned") stud(k, "knob", c.p, c.n, (q.brittle ? 0.007 : kind == "bristly" ? 0.007 : 0.012) * size, 1.1, disc);
    else if (i < 6) k.spike("knob", {c.p.clone().addScaledVector(c.n, -0.006), c.p.clone().addScaledVector(c.n, 0.026 * size), c.p.clone().addScaledVector(c.n, 0.048 * size)}, 0.022 * size, disc, {.tip = 0.42, .cols = 9, .steps = 4});
  }
  const double w = ((q.n == 5 ? 144 : 150) * PI) / 180;
  const Onto c = k.flesh.onto({sin(w) * 0.94 * D, top, cos(w) * 0.94 * D});
  stud(k, "sieve", c.p, c.n, 0.02 * (q.brittle ? 0.6 : 1), 0.62, k.skinAt(c.p), 5);
  for (int i = 0; i < 5; i++) {
    const double a = i * 1.2566;
    Vec3 x = Vec3(cos(a), 0, sin(a));
    x.addScaledVector(c.n, -x.dot(c.n)).normalize();
    k.bead("rim", c.p.clone().addScaledVector(c.n, 0.009).addScaledVector(x, 0.01), 0.0032, k.skinAt(c.p), {.rows = 3, .cols = 5});
  }
}
/** One of its feet: a tube with a cup at its end. */
void foot(Kit& k, const Vec3& p, const Vec3& n, double l, double r, const Skin& skin) {
  const Vec3 x = Vec3(0.31, 0.2, 0.93).cross(n).normalize();
  lathe(k.sink("foot"), {{r * 0.75, 0}, {r * 0.6, l * 0.6}, {r * 1.15, l * 0.86}, {r * 1.05, l}, {0, l * 0.96}}, Mat4().makeBasis(x, n, Vec3().crossVectors(x, n)).setPosition(p.clone().addScaledVector(n, -0.004)), skin, {.cols = 6});
}
/** What is under it: a mouth in the middle, and two rows of little feet down every arm. */
void below(Kit& k, const Plan& q) {
  const TentSkel& s = skelOf(k);
  const Skin disc = k.on("Disc");
  const double y = q.urchin ? q.mid - 0.8 * q.D * q.high : q.low, z = q.brittle ? 0.03 : q.urchin ? 0.04 : 0.032;
  k.bead("dark", {0, y + 0.004, 0}, {z, 0.008, z}, disc, {.rows = 5, .cols = 14});
  for (int i = 0; i < 5; i++) {
    const double a = ((i + 0.5) / 5) * TAU;
    const auto at = [&](double e, double h) { return Vec3(sin(a) * e * z, y + h, cos(a) * e * z); };
    k.spike("tooth", {at(1.05, 0.004), at(0.7, -0.004), at(0.16, -0.003)}, z * 0.26, disc, {.tip = 0.2, .cols = 6, .flat = 0.6, .steps = 4});
  }
  if (q.brittle) return;
  if (q.urchin) {
    for (int i = 0; i < 40; i++) {
      const double a = i * 2.39996, e = 0.3 + 0.55 * sqrt(i / 40.0);
      const Onto c = k.flesh.onto({sin(a) * e * q.D, y, cos(a) * e * q.D});
      foot(k, c.p, c.n, clamp(c.p.y / max(0.3, -c.n.y), 0.012, 0.045), 0.0062, disc);
    }
    return;
  }
  // (short ones towards the tip, where a boot or a sock goes over them)
  for (const ArmInfo& a : s.arms) {
    const int N = int(max(5.0, fx::round((a.long_ / 0.034) * (q.n > 10 ? 0.7 : 1))));
    for (int i = 0; i < N; i++) for (const int g : {1, -1}) {
      const double f = 0.16 + (0.8 * (i + (g > 0 ? 0.25 : 0))) / N;
      const Onto e = k.flesh.onto(s.on(a, f, 180 + g * 24, 0).p);
      foot(k, e.p, e.n.clone().addScaledVector(Vec3(0, -1, 0), 1).normalize(), lerp(0.017, 0.008, smoothstep(0.5, 0.64, f)), 0.0068 * (1.15 - 0.5 * f), s.skinOf(a, f));
    }
  }
}
/** A ball's spines: the long ones all over it, short ones between. */
void spines(Kit& k, const Plan& q, bool face) {
  const double h = q.D * 0.8 * q.high, longest = 0.25 * k.b("knobs");
  const Vec3 c = Vec3(0, q.mid, 0), look = Vec3(0, 0.12, 1).normalize();
  const Skin skin = k.on("Disc");
  const int N = 104;
  for (int i = 0; i < N * 2; i++) {
    const bool big = i < N;
    const int j = big ? i : i - N;
    const double y = 1 - (2 * (j + (big ? 0.5 : 0.9))) / N, e = sqrt(1 - y * y), a = j * 2.39996 + (big ? 0 : 1.1);
    const Vec3 d = Vec3(sin(a) * e, y, cos(a) * e);
    if (y < (big ? -0.42 : -0.7) || (face && d.angleTo(look) < (big ? 0.86 : 0.74))) continue;
    const Vec3 p = c.clone().add({d.x * q.D, d.y * h, d.z * q.D}), n = Vec3(d.x / q.D, d.y / h, d.z / q.D).normalize();
    const double l = big ? longest * (0.72 + 0.42 * hash(j * 1.7)) * (y < 0 ? 1 + y * 0.9 : 1) : 0.052 * k.b("knobs");
    const Vec3 v = n.clone().add(Vec3(hash(j) - 0.5, hash(j * 2.3) - 0.5, hash(j * 3.1) - 0.5).multiplyScalar(0.34)).normalize();
    // (its joint is a ball the spine stands on)
    if (big) stud(k, "knob", p, n, 0.015, 0.8, skin);
    k.spike(big ? "spine" : "rim", {p.clone().addScaledVector(n, 0.002), p.clone().addScaledVector(v, l * 0.5), p.clone().addScaledVector(v, l)}, big ? 0.0115 : 0.0055, skin, {.tip = 0.12, .cols = big ? 6 : 4, .steps = big ? 4 : 2});
    if (big && l > 0.1) k.spike("knob", {p.clone().addScaledVector(v, l * 0.34), p.clone().addScaledVector(v, l * 0.44)}, 0.0118, skin, {.tip = 0.84, .cols = 6, .steps = 1});
  }
  if (!face) for (int i = 0; i < 5; i++) {
    const double a = (i / 5.0) * TAU, r = 0.24 * q.D;
    const Onto o = k.flesh.onto({sin(a) * r, q.top, cos(a) * r});
    k.bead("lamp", o.p, 0.0085, skin, {.rows = 5, .cols = 8});
  }
}
void smile(Kit& k, const Plan& q) {
  const double D = q.D;
  const Skin disc = k.on("Disc");
  k.eye({.at = eyeAt(q), .r = (q.urchin ? 0.21 : q.brittle ? 0.36 : 0.33) * D * k.b("eyes"), .dir = lookOf(q), .iris = 0.66, .pupil = 0.66, .lid = 8, .slant = 5, .rim = 0});
  const auto at = [&](double f) {
    const double x = lerp(-0.36, 0.36, f) * D, sag = 1 - pow(2 * f - 1, 2);
    const Onto c = k.flesh.onto(q.urchin ? V3{x, q.mid + (0.02 - 0.17 * sag) * D, D} : V3{x, q.top, (0.4 + 0.22 * sag) * D});
    return c.p.clone().addScaledVector(c.n, 0.002);
  };
  k.cord("dark", filled(11, [&](int i) { return at(i / 10.0); }), 0.034 * D, disc, {.cols = 6});
  for (const double f : {0.0, 1.0}) k.bead("dark", at(f), 0.05 * D, disc, {.rows = 5, .cols = 8});
  for (const int g : {1, -1}) {
    const Onto c = k.flesh.onto(q.urchin ? V3{g * 0.66 * D, q.mid - 0.04 * D, 0.8 * D} : V3{g * 0.72 * D, q.top, 0.28 * D});
    stud(k, "cheek", c.p, c.n, 0.12 * D, 0.22, disc, 4);
  }
}
void parts(Kit& k) {
  const Plan& q = planOf(k.traits);
  const double D = q.D, mid = q.mid, top = q.top;
  const bool face = k.opt("face") == "friendly";
  if (q.urchin) spines(k, q, face);
  else {
    // (nothing grows where the face is)
    const auto free = [&](const Vec3& p) { return !face || abs(p.x) > 0.86 * D || p.z < -0.72 * D || p.z > 0.78 * D || p.y < mid; };
    for (const ArmInfo& a : skelOf(k).arms) if (q.brittle) plates(k, q, a); else knobs(k, q, a, free);
    middle(k, q, face);
  }
  below(k, q);
  if (face) smile(k, q);
  // where things are put on it
  const Vec3 tip = q.urchin ? Vec3(0, top, 0) : k.flesh.onto({0, top, -0.95 * D}).p.add({0, 0.12 * D, -0.12 * D});
  k.anchor("hat", {.bone = "Disc", .at = tip, .up = q.urchin ? V3{0, 1, 0} : V3{0, 0.62, -0.78}, .r = q.urchin ? 0.62 * D : 0.7 * D * pow(5.0 / q.n, 0.25)});
  k.anchor("nose", {.bone = "Disc", .at = q.urchin ? V3{0, mid, D} : V3{0, top, 0.3 * D}, .up = lookOf(q)});
  k.anchor("mouth", {.bone = "Disc", .at = {0, q.low, 0}, .up = {0, -1, 0}});
  k.anchor("saddle", {.bone = "Disc", .at = {0, top, 0}, .r = D});
}

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Plan& q = planOf(t);
  const int a = armOf(p);
  const RGB &dark = c["dark"], &pale = c["pale"];
  p.set(c["skin"]);
  if (p.on == "lid") return void(p.tone(0.9));
  if (q.urchin) {
    p.mix(dark, 0.6 * edge(cloud(p.x, p.y, p.z, 0.05, t.seed), 0.5, 0.1));
    if (a >= 0) p.set(c["spine"]).mix(pale, 0.6 * edge(mod(mod(p.along / 0.05, 1) + 1, 1), 0.6, 0.1));
    return;
  }
  const double out = hypot(p.x, p.z), under = a >= 0 ? p.under(-34, 16) : edge(-p.ny, 0.35, 0.2);
  const auto rough = [&] { return noise(p.x, p.y, p.z, 0.03, t.seed) - 0.5; };
  const Str& pat = t.pattern;
  p.mix(pale, 0.3 * edge(noise(p.x, p.y, p.z, 0.035, t.seed + 2), 0.56, 0.2));
  if (pat == "netted") {
    const Cell w = cells(p.x, p.y * 0.4, p.z, 0.058, t.seed);
    p.mix(dark, 0.85 * (1 - edge(w.d2 - w.d, 0.13, 0.08)));
  } else if (pat == "mottled") p.mix(dark, 0.8 * patches(p, 0.09, 0.42, t.seed)).mix(pale, 0.7 * spots(p, 0.06, 0.2, t.seed + 5));
  else if (pat == "banded") {
    const double from = q.D * 0.6, in = mod(mod((out - from) / (q.brittle ? 0.085 : 0.1), 1) + 1, 1);
    p.mix(dark, 0.9 * (1 - edge(abs(in - 0.5) * 2 + 0.24 * rough(), 0.46, 0.08)) * (a >= 0 || out > from ? 1 : 0));
  } else if (pat == "rayed") p.mix(dark, 0.9 * (a >= 0 ? 1 - edge(abs(p.round - 90) + 26 * p.s + 14 * rough(), 46, 8) : 1 - edge(out / q.D, 0.9, 0.1)));
  else if (pat == "spotted") p.mix(dark, 0.9 * spots(p, 0.062, 0.27, t.seed));
  // its middle a shade deeper, the ends of its arms lighter
  if (a >= 0) p.mix(pale, 0.35 * edge(p.s, 0.86, 0.2));
  else p.mix(dark, 0.12);
  if (under > 0) {
    p.mix(c["belly"], under);
    if (a >= 0) p.mix(dark, 0.55 * (1 - edge(abs(p.round + 90), 9, 6)));
  }
}

// ---- its clips ------------------------------------------------------------------------------------------------------------------------------------------
using A = ClipContext;
bool isBall(const Moment& m) { return m.skel.arms[0].bones.size() < 3; }
/** How far out its arms go, and how high its middle is as it lies. */
double reachOf(const Moment& m) {
  double most = 0;
  for (const ArmInfo& a : m.skel.arms) most = max(most, a.long_ + hypot(a.joint[0].x, a.joint[0].z));
  return most;
}
double flatOf(const Moment& m) { return m.p.skel.at[m.p.skel.index["Disc"]].y; }
/** Up on the two arms ahead of it, its back (and its face) ahead; `spin` leans it, `tall` how high its middle is over the ends of them. */
void upright(Moment& m, double spin, double tall) {
  if (isBall(m)) { m.y += 0.03, m.p.turn("Disc", -6, 0, spin); return; }
  m.y += tall + 0.3 * m.skel.wide(m.skel.arms[0], 0.8)[0] + 0.012 - flatOf(m);
  edge(m, 84, spin);
  // (one that would stand straight under it is in the way, and held out)
  m.each([](Arm& a) { a.flat(0, 1).lift([&](double f) { return a.ahead() > 0.6 && abs(a.left()) < 0.45 ? 26 + 60 * f : 0; }); });
}
void upright(Moment& m, double spin) { upright(m, spin, cos(0.63) * reachOf(m) * 0.96); }
bool leg(const Arm& a) { return a.ahead() > 0.6 && abs(a.left()) >= 0.45; }
/** The one that is on top as it stands. */
bool topmost(const Arm& a) { return a.ahead() < -0.9; }
/** Which way is up for an arm at its side, as it stands: its own left on its left. */
double out(const Arm& a) { return a.left() >= 0 ? 1 : -1; }

/** Flipped by a wave, a good while of thinking, two arms under, and over. */
void turnOver(APose& p, double t, double u, const A&, Moment& m) {
  const double over = keys(t, {{0, 0}, {0.3, 0}, {2, 188}, {2.3, 175}, {2.5, 180}, {4.4, 180}, {5, 208}, {6, 330}, {6.4, 365}, {6.7, 360}, {7.2, 360}});
  const double r = isBall(m) ? 0.12 : min(0.3, reachOf(m) * 0.62), back = hold(t, 1.3, 2.1, 4.4, 6), side = abs(sin((over * PI) / 180));
  m.ease(u, 1 - back);
  m.y += r * side * (over > 200 ? 0.8 : 1.15) + 0.018 * back + 0.045 * hold(t, 3.9, 4.4, 4.9, 5.6) + 0.04 * hold(t, 0.25, 1, 1.1, 2);
  p.turn("Disc", 5 * wave(t * 0.7) * back, 0, over);
  // on its back it feels about for something to hold
  m.each([&](Arm& a) { a.lift([&](double f) { return -back * (22 + 62 * f * (0.6 + 0.4 * wave(t * 0.75 + a.h))); }).bend([&](double f) { return back * 34 * f * wave(t * 0.6 + a.h * 2); }); });
  const double dig = hold(t, 3.9, 4.5, 4.9, 5.8);
  m.each([&](Arm& a) {
    if (a.left() < -0.3) a.lift([&](double f) { return 60 * dig * f; });
    else if (a.left() > 0.3) a.lift([&](double f) { return -40 * dig * f; });
  });
  p.blink(max(0.9 * hold(t, 0.4, 0.8, 1.8, 2.3), hold(t, 3.1, 3.3, 3.35, 3.6)));
}
/** On a pane, belly to whoever looks in: it slides, catches itself, and goes up again. */
void cling(APose& p, double, double u, const A&, Moment& m) {
  m.float_ = true;
  const double y = keys(u, {{0, 0}, {0.3, -0.55}, {0.34, -0.58}, {0.38, -0.5}, {0.46, -0.5}, {0.94, 0}, {1, 0}}), climb = hold(u, 0.44, 0.52, 0.88, 0.95), s = reachOf(m);
  if (isBall(m)) p.turn("Disc", -90, 0, 0);
  else edge(m, -88, 180);
  m.y += s * 1.1 + 0.4 * s * y;
  m.each([&](Arm& a) {
    const Step w = step(u * 6 + a.info.i * 0.4, 0.55);
    a.flat(0, 1).bend([&](double f) { return (7 * wave(u + a.h) + 14 * climb * w.way * a.left()) * f; }).lift([&](double f) { return (4 * wave(u * 2 + a.h) + 40 * climb * w.up * f - 3) * smoothstep(0.1, 0.8, f); });
    // (what is above drags after as it slips)
    a.bend([&](double f) { return 24 * f * out(a) * -sign(either(a.ahead(), 1)) * hold(u, 0.02, 0.1, 0.28, 0.36) * abs(a.left()); });
  });
  p.turn("Disc", 0, 4 * wave(u) + 5 * hold(u, 0.3, 0.33, 0.35, 0.42), 0);
  p.blink(0.5 * hold(u, 0.05, 0.12, 0.3, 0.4));
}
void walkOnTwo(APose& p, double, double u, const A& a, Moment& m) {
  const Pace g = gaitOf(a, "waddle");
  if (isBall(m)) { m.style.go(m, u, g, {.fast = 0.6, .turn = 0}), m.y += 0.03, p.turn("Disc", 0, 0, 9 * wave(u)); return; }
  // (its middle goes over the leg it stands on, as over a stilt: the higher of the two is what counts)
  const double high = m.skel.high, swing = (atan2((g.stride * high * g.down) / 2, reachOf(m) * 0.8) * 180) / PI;
  const auto stilt = [&](double d) { const Step s = step(u + d, g.down); return cos(((swing * s.way + 6) * PI) / 180) * (1 - 0.2 * s.up); };
  m.float_ = true;
  upright(m, 7 * wave(u + 0.02), reachOf(m) * 0.93 * max(stilt(0), stilt(0.5)));
  m.x += 0.05 * high * wave(u + 0.02);
  p.left += 9 * wave(u + 0.25);
  m.each([&](Arm& x) {
    if (leg(x)) {
      const Step s = step(u + (x.left() > 0 ? 0 : 0.5), g.down);
      x.lift(swing * s.way + 6).bend(-out(x) * 12).lift([&](double f) { return 34 * s.up * f; });
    } else x.bend([&](double f) { return out(x) * (topmost(x) ? 8 * wave(u + 0.3) * f : -16 + 24 * f + 9 * wave(u * 2 + 0.1)); }).lift([&](double f) { return 16 * wave(u + (x.left() > 0 ? 0.5 : 0)) * (0.5 + f); });
  });
  p.blink(0.1);
}
OwnClips clips() {
  return {
    // no voice, but a thousand little feet that all let go at once
    {"Call", clip("Pop off", "voice", 2, false, [](APose& p, double t, double u, const A&, Moment& m) {
      m.ease(u, 0.4);
      const bool ball = isBall(m);
      const double pull = keys(t, {{0, 0}, {0.55, 1}, {0.66, 1}, {0.76, -0.25}, {0.95, 0.06}, {1.2, 0}, {2, 0}}), up = max(0.0, pull);
      m.each([&](Arm& a) { a.lift([&](double f) { return (ball ? -26 : -34) * up * sin(PI * min(1.0, f * 1.1)) + (ball ? 0 : 30 * up * f); }); });
      m.y += (ball ? 0.04 : 0.11) * up + 0.05 * hold(t, 0.66, 0.74, 0.76, 0.9);
      // (its arms hang on what is made bigger here, so only a little)
      grow(p, "Disc", 1 - 0.05 * up + 0.05 * max(0.0, -pull), 1 + 0.1 * up, 1 - 0.05 * up);
      m.each([&](Arm& a) { a.curl(70 * hold(t, 0.68, 0.8, 0.9, 1.5) * (0.6 + 0.6 * a.h), 0.5); });
      p.blink(0.8 * hold(t, 0.35, 0.55, 0.68, 0.9));
    }, {.marks = {{"call", 0.7}}})},
    {"TurnOver", clip("Land on its back", "tricks", 7.2, false, turnOver)},
    {"CartWheel", clip("Roll like a wheel", "tricks", "wheel", true, [](APose& p, double, double u, const A&, Moment& m) {
      m.float_ = true;
      if (isBall(m)) { p.turn("Disc", 360 * u, 0, 0), m.y += 0.18 + 0.02 * abs(wave(u * 5)), m.each([](Arm& a) { a.lift(40); }); return; }
      // (on the ends of its arms by turns: its middle goes up over each and down between two)
      double most = -INF;
      for (const ArmInfo& a : m.skel.arms) most = max(most, reachOf(m) * cos(((a.way - 90) / 360 + u) * TAU) + m.skel.wide(a, 1)[0]);
      m.y += most - flatOf(m);
      p.turn("Disc", 0, 0, -90).turn("Disc", 0, 360 * u, 0);
      m.each([&](Arm& a) { a.flat(3 * wave(u + a.h), 1); });
      p.blink(0.15);
    })},
    {"Cling", clip("On the glass", "tricks", 6, true, cling)},
    {"WalkOnTwo", clip("Walk upright", "tricks", "waddle", true, walkOnTwo)},
    {"Wave", clip("Hello, you", "tricks", 3.6, false, [](APose& p, double t, double, const A&, Moment& m) {
      const double k = hold(t, 0.1, 0.75, 2.8, 3.5), w = hold(t, 0.75, 1.1, 2.5, 2.8);
      m.ease(t / 3.6, 1 - k);
      m.to(k, [&](Moment& b) {
        upright(b, 5 * wave(t * 0.9) * w);
        b.each([&](Arm& a) { if (!leg(a)) a.bend([&](double f) { return out(a) * (topmost(a) ? 6 * wave(t) * f - 20 * w * f : -14 + 18 * f); }); });
        b.near(108).flat(8, 1).bend([&](double f) { return 6 * w + (18 + 22 * f) * w * wave(t * 1.9 - 0.12 * f); }).lift(10 * w);
      });
      m.y += 0.03 * hold(t, 0.55, 0.8, 0.85, 1.05);
      p.blink(0.5 * hold(t, 1.2, 1.4, 1.7, 1.9));
    })},
    {"StarJump", clip("Star jumps", "tricks", 1.5, true, [](APose& p, double, double u, const A&, Moment& m) {
      // the only one who has been at it all along
      const double o = smoothstep(0.14, 0.4, u) * (1 - smoothstep(0.64, 0.9, u)), hop = sin(PI * clamp((u - 0.12) / 0.3, 0, 1)) + sin(PI * clamp((u - 0.62) / 0.3, 0, 1));
      const double dip = hold(u, 0, 0.05, 0.06, 0.14) + hold(u, 0.4, 0.48, 0.52, 0.62) + hold(u, 0.9, 0.96, 0.98, 1);
      upright(m, 0);
      m.y += 0.14 * m.skel.high * 2 * hop - 0.03 * dip + (isBall(m) ? 0 : 0.15 * (1 - o) * reachOf(m));
      if (isBall(m)) { m.each([&](Arm& a) { a.lift(34 * o - 12 * (1 - o)); }); return; }
      m.each([&](Arm& a) {
        if (leg(a)) a.bend(out(a) * lerp(-24, 4, o));
        else if (topmost(a)) a.lift([&](double f) { return 14 * f * wave(u * 2 + 0.2); });
        else a.bend([&](double f) { return out(a) * (lerp(-44, 30, o) + 10 * f * wave(u * 2 - 0.1)); });
      });
      grow(p, "Disc", 1 + 0.05 * dip, 1, 1 - 0.06 * dip);
      p.blink(0.4 * dip);
    })},
  };
}

// ---- what it wears -------------------------------------------------------------------------------------------------------------------------------------
Vec3 at3(const Mat4& m, double x, double y, double z) { return Vec3(x, y, z).applyMatrix4(m); }
/** An outline so many times as big. */
List<V2> sized(double r, const List<V2>& p) { return mapped(p, [&](const V2& q) { return V2{q[0] * r, q[1] * r}; }); }
bool friendly(const Kit& k) { return k.opt("face") == "friendly"; }
/** The frame of its face, whether it has one or not: +Z out of it, +Y to its forehead. */
Mat4 faceOf(const Kit& k, const Plan& q) {
  const Vec3 z = (q.urchin ? Vec3(0, 0.28, 0.96) : Vec3(0, 0.94, 0.34)).normalize(), x = Vec3(1, 0, 0);
  const Onto at = k.flesh.onto(q.urchin ? V3{0, q.mid + 0.22 * q.D, q.D} : V3{0, q.top, -0.06 * q.D});
  return Mat4().makeBasis(x, Vec3().crossVectors(z, x), z).setPosition(at.p);
}
/** The frame of a thing that lies on its skin at a place, `off` over it: +Z out, +Y to its forehead. */
Mat4 lying(const Kit& k, const Plan& q, double x, double z, double off) {
  const Onto c = k.flesh.onto(q.urchin ? V3{x, q.mid - z, q.D} : V3{x, q.top, z});
  Vec3 y = q.urchin ? Vec3(0, 1, 0) : Vec3(0, 0, -1);
  y.addScaledVector(c.n, -y.dot(c.n)).normalize();
  return Mat4().makeBasis(Vec3().crossVectors(y, c.n), y, c.n).setPosition(c.p.clone().addScaledVector(c.n, off));
}

void sunglasses(Kit& k) {
  const Plan& q = planOf(k.traits);
  const double D = q.D, up = friendly(k) ? 0.33 * D * k.b("eyes") * (1 + 0.12 * k.traits.toon) : 0.12 * D, w = 0.4 * D, cx = 0.47 * D;
  const Skin s = k.on("Disc");
  const Mat4 m = shift(faceOf(k, q), 0, 0, up + 0.06 * D);
  const Vec3 ahead = Vec3(0, 0, 1).transformDirection(m);
  // each a rounded square, wider above than below
  const auto rim = [&](int g, double a, double e, double z) {
    const double c = cos(a), n = sin(a), r = pow(pow(abs(c), 3) + pow(abs(n), 3), -1 / 3.0) * w * e;
    return at3(m, g * (cx + c * r * (1 + 0.1 * n)), n * r * 0.84, z - 0.16 * pow(abs(cx + c * r), 2) / D);
  };
  for (const int g : {1, -1}) {
    const int N = k.n(28);
    sweep(k.sink("frame"), filled(N, [&](int i) { return rim(g, (double(i) / N) * TAU, 1, 0); }), Girth(0.05 * D, 0.062 * D), s, {.closed = true, .cols = 6, .up = ahead});
    sheet(k.sink("lens"), 4, N, [&](double u, double v, Vec3& o) { o = rim(g, u * TAU, max(0.001, v) * 0.98, 0.05 * D * (1 - v * v)); }, [&] { return s; }, ahead, true);
    // light on it, two strokes
    for (const auto& [x, l] : {V2{-0.3, 0.42}, V2{-0.08, 0.26}}) k.cord("shine", {at3(m, g * cx + (x - 0.1) * w, 0.1 * w - l * w * 0.5, 0.058 * D), at3(m, g * cx + (x + 0.14) * w, 0.1 * w + l * w * 0.5, 0.058 * D)}, Girth(0.004 * D, 0.032 * D), s, {.cols = 4, .up = ahead});
    k.bead("pin", at3(m, g * (cx + w * 1.02), w * 0.46, 0.035 * D), 0.035 * D, s, {.rows = 4, .cols = 7});
    // its side goes back over the skin to where an arm begins
    const Vec3 h = at3(m, g * (cx + w * 1.06), w * 0.46, -0.05 * D);
    const Onto e = k.flesh.onto(q.urchin ? V3{g * 1.05 * D, q.mid + 0.34 * D, 0} : V3{g * 1.12 * D, q.top, -0.52 * D});
    Vec3 f = h.clone().lerp(e.p, 0.55);
    const Onto on = k.flesh.onto(f);
    if (on.p.distanceTo(f) < 0.03 * D || f.clone().sub(on.p).dot(on.n) < 0.03 * D) f.copy(on.p).addScaledVector(on.n, 0.04 * D);
    k.cord("frame", {at3(m, g * (cx + w * 0.96), w * 0.46, -0.01 * D), h, f, e.p.clone().addScaledVector(e.n, 0.03 * D)}, Girth(0.028 * D, 0.045 * D), s, {.cols = 6});
  }
  k.cord("frame", {at3(m, -cx + w * 0.93, w * 0.2, 0), at3(m, 0, w * 0.34, 0.05 * D), at3(m, cx - w * 0.93, w * 0.2, 0)}, 0.045 * D, s, {.cols = 6});
}
void bucketHat(Kit& k) {
  const Anchor& a = k.need("hat");
  const double R = a.r;
  const Skin s = k.on(a.bone);
  const Mat4 m = k.stand("hat", {.up = -R * 0.16});
  lathe(k.sink("canvas"), sized(R, {{1.0, 0}, {0.97, 0.3}, {0.88, 0.72}, {0.8, 0.84}, {0.66, 0.89}, {0, 0.92}}), m, s, {.cols = k.n(28)});
  // the brim hangs, a wave in it
  const auto sag = [&](double v, double w) { return 0.07 * R * v * sin(w * 3 + 0.6); };
  lathe(k.sink("canvas"), sized(R, {{0.96, 0.1}, {1.32, -0.12}, {1.62, -0.37}, {1.6, -0.42}, {1.3, -0.18}, {0.95, 0.03}}), m, s, {.cols = k.n(36), .warp = [&](Vec3& p, double w, int i) { p.y += sag(std::array{0.0, 0.5, 1.0, 1.02, 0.5, 0.0}[i], w); }});
  lathe(k.sink("band"), sized(R, {{1.0, 0.07}, {1.035, 0.09}, {1.005, 0.32}, {0.96, 0.33}}), m, s, {.cols = k.n(28)});
  // stitches: rows round the brim and a seam round the crown
  for (const auto& [r, y, v] : {V3{1.22, -0.05, 0.36}, V3{1.36, -0.145, 0.56}, V3{1.5, -0.265, 0.8}}) for (int i = 0; i < 30; i++) {
    const double far = r, high = y, much = v;
    const auto e = [&](double d) { const double w = ((i + d) / 30) * TAU; return at3(m, cos(w) * far * R, high * R + sag(much, w) + 0.012 * R, sin(w) * far * R); };
    k.cord("thread", {e(0.1), e(0.62)}, 0.011 * R, s, {.cols = 4});
  }
  hoop(k, "thread", m, 0.81 * R, 0.825 * R, 0.022 * R, s, 28);
  for (const int g : {1, -1}) for (const double y : {0.42, 0.54}) hoop(k, "hook", shift(m, g * 0.95 * R - g * (y - 0.42) * 0.25 * R, y * R, 0, 0, 0, 90 + g * 12), 0.035 * R, 0, 0.012 * R, s, 10);
  // the fly
  const Mat4 f = shift(shift(m, 0, 0.21 * R, 0, 0, 32), 0, 0, 1.04 * R);
  k.cord("hook", mapped(List<V3>{{-0.14, 0.02, 0}, {0.06, 0.03, 0.03}, {0.17, -0.03, 0.04}, {0.12, -0.12, 0.05}, {0.04, -0.09, 0.06}}, [&](const V3& p) { return at3(f, p[0] * R, p[1] * R, p[2] * R); }), 0.014 * R, s, {.cols = 5});
  for (int i = 0; i < 7; i++) k.lock(at3(f, -0.1 * R, 0.02 * R, 0.01 * R), Vec3(-1 + 0.25 * i, 0.55 - 0.16 * i, 0.4 + 0.1 * (i % 3)).transformDirection(f), {.len = R * (0.24 + 0.05 * (i % 3)), .wide = R * 0.035, .skin = SkinAt(s), .sink = i % 2 ? "fly" : "thread", .belly = 0.5});
  k.bead("fly", at3(f, -0.05 * R, 0.025 * R, 0.03 * R), {0.08 * R, 0.045 * R, 0.045 * R}, s, {.rows = 5, .cols = 8});
}
/** One end of the scarf, `g` 1 the left one: it comes down beside the face, over whatever is there. */
void scarfEnd(Kit& k, const Plan& q, int g, double t) {
  const double D = q.D, w = 0.21 * D, z0 = q.urchin ? 0.34 : -0.36 - ((q.brittle ? 0.12 : 0.24) * skelOf(k).arms[0].long_) / D, long_ = (g > 0 ? 0.5 : 0.12) - (q.urchin ? -1.05 : z0);
  const bool face = friendly(k);
  const Skin disc = k.on("Disc");
  constexpr int N = 12;
  const List<Onto> line = filled(N + 1, [&](int i) {
    const double v = double(i) / N, z = (z0 + v * long_ * (q.urchin ? 0.72 : 1)) * D;
    const double aside = face ? lerp(z0 > -1 ? 0.8 : 0.3, 1.04, smoothstep(z0, max(z0 + 0.3, -0.7), z0 + v * long_)) : lerp(0.3, 0.98, smoothstep(0, 0.7, v));
    const double x = g * (q.urchin ? 0.2 + 0.05 * sin(v * 5) : aside + 0.05 * sin(v * 6)) * D;
    return k.flesh.onto(q.urchin ? V3{x, q.mid - z, D * 1.1} : V3{x, q.top + 0.02, z});
  });
  const auto at = [&](double u, double v, double h) {
    const double e = clamp(v, 0, 1) * N;
    const int i = int(min(N - 1.0, floor(e)));
    const double f = e - i;
    const Onto &a = line[i], &b = line[i + 1];
    const Vec3 n = a.n.clone().lerp(b.n, f).normalize(), d = b.p.clone().sub(a.p).normalize(), c = Vec3().crossVectors(n, d).normalize(), p = a.p.clone().lerp(b.p, f).addScaledVector(c, (u - 0.5) * 2 * w);
    const Onto on = k.flesh.onto(p);
    return p.clone().addScaledVector(n, max(0.0, on.p.clone().sub(p).dot(n)) + t * (0.35 + h) * (0.75 + 0.25 * sin(PI * u)));
  };
  const auto skin = [&](const Vec3& p) { return q.urchin ? disc : k.skinAt(p); };
  for (const int h : {1, 0}) sheet(k.sink("wool"), k.n(16), 6, [&](double u, double v, Vec3& o) { o = at(u, v, h); }, skin, line[5].n.clone().multiplyScalar(h ? 1 : -1));
  for (const double u : {0.0, 1.0}) k.cord("wool", filled(13, [&](int i) { return at(u, i / 12.0, 0.5); }), t * 0.5, SkinAt(skin), {.cols = 5});
  for (const double v : {0.72, 0.84}) sheet(k.sink("stripe"), 2, 6, [&](double u, double e, Vec3& o) { o = at(u, v + e * 0.06, 1.12); }, skin, line[9].n);
  // the fringe
  for (int i = 0; i < 6; i++) {
    const Vec3 p = at((i + 0.5) / 6, 1, 0.5), d = line[N].p.clone().sub(line[N - 1].p).normalize();
    k.lock(p, d.clone().addScaledVector(line[N].n, 0.12 * (i % 2 ? 1 : -0.4)), {.len = 0.24 * D, .wide = 0.04 * D, .thick = 0.8, .skin = SkinAt(skin(p)), .sink = i % 2 ? "stripe" : "wool", .belly = 0.6});
  }
}
void scarf(Kit& k) {
  const Plan& q = planOf(k.traits);
  const double D = q.D, t = 0.07 * D;
  const Skin disc = k.on("Disc");
  if (q.urchin) k.strap("wool", {0, q.mid - 0.36 * D, 0}, {0, 1, 0}, {.wide = 0.32 * D, .thick = 0.12 * D, .round = true, .skin = [disc](const Vec3&) { return disc; }});
  else {
    const ArmInfo& a = skelOf(k).arms[0];
    const double f0 = q.brittle ? 0.12 : 0.24, l = (0.34 * D) / a.long_;
    for (int i = 0; i < 2; i++) {
      const double f = i ? f0 + l * 0.85 : f0;
      sleeve(k, a, "wool", f, f + l, [&](double v) { return t * (0.6 + 0.9 * sin(PI * clamp(0.12 + v * 0.76, 0, 1)) + 0.2 * i); }, {.rows = k.n(6), .cols = 18});
    }
    for (const double f : {f0 + l * 0.24, f0 + l * 1.2}) band(k, a, "stripe", f, {.off = t * 1.25, .r = {t * 0.5, l * a.long_ * 0.13}, .cols = 18});
  }
  for (const int g : {1, -1}) scarfEnd(k, q, g, t);
  if (q.urchin) k.bead("wool", k.flesh.onto({0, q.mid - 0.36 * D, D}).p.addScaledVector(Vec3(0, 0, 1), t), {0.2 * D, 0.2 * D, 0.12 * D}, disc, {.rows = 7, .cols = 12});
}
void badge(Kit& k) {
  const Plan& q = planOf(k.traits);
  const double D = q.D, R = (q.urchin ? 0.4 : friendly(k) ? 0.46 : 0.62) * D;
  const Mat4 m = lying(k, q, 0, (q.urchin ? 0.52 : friendly(k) ? 0.98 : 0.5) * D, 0.045 * D);
  const Skin skin = k.on("Disc");
  const int N = 60;
  const Vec3 up = Vec3(0, 0, 1).transformDirection(m);
  // (`e` 0 in its middle to 1 on its edge, a star of five)
  const auto at = [&](double a, double e, double z) {
    const double v = abs(mod(mod((a / TAU) * 5, 1) + 1, 1) - 0.5) * 2, r = R * lerp(0.46, 1, pow(v, 1.25));
    return at3(m, sin(a) * r * e, cos(a) * r * e, z);
  };
  // a bit of ribbon behind it, notched
  for (const int g : {1, -1}) sheet(k.sink("ribbon"), 5, 4, [&](double u, double v, Vec3& o) {
    o = at3(m, (g * (0.2 + 0.22 * v) + (u - 0.5) * 0.3) * R, (-0.2 - 1.15 * v + 0.16 * v * abs(u - 0.5) * 2 * (v > 0.9 ? -1 : 0)) * R, -0.018 * D + 0.03 * D * sin(v * 4));
  }, [&] { return skin; }, up);
  sheet(k.sink("tin"), 5, N, [&](double u, double v, Vec3& o) { o = at(u * TAU, max(0.001, v), 0.055 * D + 0.1 * R * (1 - v)); }, [&] { return skin; }, up, true);
  k.cord("rim", filled(N, [&](int i) { return at((double(i) / N) * TAU, 1, 0.045 * D); }), 0.045 * R, skin, {.closed = true, .cols = 6});
  sheet(k.sink("rim"), 1, N, [&](double u, double v, Vec3& o) { o = at(u * TAU, max(0.001, v), 0.02 * D); }, [&] { return skin; }, up.clone().negate(), true);
  for (int i = 0; i < 5; i++) k.bead("rim", at((i / 5.0) * TAU, 1.05, 0.055 * D), 0.12 * R, skin, {.rows = 6, .cols = 10});
  // a ring pressed into it, with a smaller star
  hoop(k, "rim", shift(m, 0, 0, 0.055 * D + 0.07 * R, 90), 0.36 * R, 0, 0.022 * R, skin, 28);
  sheet(k.sink("rim"), 2, 40, [&](double u, double v, Vec3& o) { o = at(u * TAU, max(0.001, v) * 0.28, 0.055 * D + 0.13 * R - 0.03 * R * v); }, [&] { return skin; }, up, true);
}
/** A bauble on an arm, on a thread tied round it. */
void bauble(Kit& k, const Plan& q, const ArmInfo& a, double z) {
  const TentSkel& s = skelOf(k);
  const double f = q.urchin ? 0.5 : q.brittle ? 0.3 : 0.52, r = z * (q.brittle ? 0.2 : 0.27);
  const Onto c = q.urchin ? Onto{s.place(a, f).p, Vec3(0, 1, 0)} : k.flesh.onto(s.on(a, f, 0).p);
  const Skin skin = s.skinOf(a, f);
  const Vec3 p = c.p.clone().addScaledVector(c.n, r * 0.85), d = s.place(a, f).d.clone().negate(), x = Vec3().crossVectors(d, c.n).normalize();
  k.bead(a.i % 2 ? "green" : "red", p, r, skin, {.rows = 9, .cols = 14});
  const Mat4 m = Mat4().makeBasis(x, d, Vec3().crossVectors(x, d)).setPosition(p);
  lathe(k.sink("cap"), sized(r, {{0.34, 0.92}, {0.34, 1.12}, {0.28, 1.16}, {0, 1.16}}), m, skin, {.cols = 10});
  hoop(k, "cap", shift(m, 0, 1.27 * r, 0, 90), 0.13 * r, 0, 0.04 * r, skin, 10);
  band(k, a, "thread", max(0.02, f - (1.2 * r) / a.long_), {.off = 0.003, .r = 0.05 * z, .cols = 16});
}
void tinsel(Kit& k) {
  const Plan& q = planOf(k.traits);
  const double D = q.D, z = clamp(D, 0.08, 0.2);
  const int n = q.urchin ? 5 : q.n, N = k.n(110);
  // round the middle and a little way out on every arm
  const List<Onto> line = filled(N, [&](int i) {
    const double a = (double(i) / N) * TAU, out = 0.5 + 0.5 * cos((a - PI) * n), r = q.urchin ? 1 : lerp(0.98, q.brittle ? 1.7 : n > 8 ? 1.45 : 1.75, out);
    return k.flesh.onto(q.urchin ? V3{sin(a) * D, q.mid + (0.16 + 0.16 * cos(a * 5)) * D, cos(a) * D} : V3{sin(a) * r * D, q.top - 0.2 * q.H, cos(a) * r * D});
  });
  const List<Vec3> pts = mapped(line, [&](const Onto& c) { return c.p.clone().addScaledVector(c.n, 0.09 * z); });
  const List<Skin> skins = mapped(line, [&](const Onto& c) { return q.urchin ? k.on("Disc") : k.skinAt(c.p); });
  sweep(k.sink("thread"), pts, 0.05 * z, [&](const Vec3&, double f) { return skins[int(fx::round(f * N)) % N]; }, {.closed = true, .cols = 5});
  for (int i = 0; i < N * 3; i++) {
    const int j = i / 3;
    const double w = i * 2.39996;
    const Vec3 &n = line[j].n, p = pts[j].clone().lerp(pts[(j + 1) % N], (i % 3) / 3.0), along = Vec3(0, 1, 0).cross(n).normalize();
    const Vec3 d = n.clone().multiplyScalar(0.55 + 0.6 * max(0.0, sin(w))).addScaledVector(along, 1.1 * cos(w)).addScaledVector(Vec3(hash(i) - 0.5, hash(i * 1.7) - 0.5, hash(i * 2.9) - 0.5), 1.1);
    k.lock(p, d, {.len = z * (0.26 + 0.1 * hash(i * 3.3)), .wide = z * 0.034, .thick = 0.4, .skin = SkinAt(skins[j]), .points = 2, .sink = "tinsel", .belly = 0.4});
  }
  // a bauble on each arm (on every other one of many)
  for (const ArmInfo& a : skelOf(k).arms) if (!(a.i % 2) || !(q.urchin || n > 8)) bauble(k, q, a, z);
}
/** A boot for an arm it stands on: `z` half the arm's width, `off` how far it is from the skin. */
void boot(Kit& k, const Plan& q, const ArmInfo& a, double z, double off) {
  const TentSkel& s = skelOf(k);
  const double from = q.brittle ? 0.84 : q.urchin ? 0.45 : 0.6, h = z * 0.95;
  const tentacled::Place c = s.place(a, 1);
  const Skin g = s.skinOf(a, 1);
  sleeve(k, a, "rubber", from, 1, [&](double v) { return off * (1.5 - 0.4 * v); }, {.rows = k.n(8), .cols = 16});
  band(k, a, "lining", from + 0.004, {.off = off * 1.2, .r = off * 1.1, .cols = 16});
  band(k, a, "sole", from + (q.brittle ? 0.02 : 0.05), {.off = off * 1.55, .r = off * 0.42, .cols = 16});
  // the foot: toes to its back, which is ahead when it stands up
  const Mat4 m = Mat4().makeBasis(c.x, c.d, Vec3().crossVectors(c.x, c.d)).setPosition(c.p);
  const int t = Vec3(0, 0, 1).transformDirection(m).dot(c.u) > 0 ? 1 : -1;
  ball(k.sink("rubber"), shift(m, 0, h * 0.42, t * h * 0.52).scale({h * 0.98, h * 0.78, h * 1.5}), g, {.rows = 10, .cols = k.n(18), .warp = [](Vec3& p) { if (p.y > 0.55) p.y = 0.55 + (p.y - 0.55) * 0.2; }});
  k.cord("sole", filled(26, [&](int i) { const double w = (i / 26.0) * TAU; return at3(m, cos(w) * h * 0.99, h * 0.9, t * h * 0.52 + sin(w) * h * 1.5); }), Girth(h * 0.13, h * 0.1), g, {.closed = true, .cols = 6, .up = c.d});
  sheet(k.sink("sole"), 2, 26, [&](double u, double v, Vec3& o) { o = at3(m, cos(u * TAU) * h * 0.99 * v, h * 0.98, t * h * 0.52 + sin(u * TAU) * h * 1.5 * v); }, [&] { return g; }, c.d, true);
  for (int i = -2; i <= 2; i++) {
    const double w = h * 0.66 * sqrt(1 - pow(i / 3.0, 2)), ahead = t * h * 0.52 + i * h * 0.46;
    k.cord("sole", {at3(m, -w, h * 1.0, ahead), at3(m, w, h * 1.0, ahead)}, h * 0.07, g, {.cols = 5});
  }
}
/** And a mitten for one it does not, its thumb up. */
void mitten(Kit& k, const Plan& q, const ArmInfo& a, double z, double off) {
  const TentSkel& s = skelOf(k);
  const double from = q.brittle ? 0.86 : q.urchin ? 0.55 : 0.68, f = lerp(from, 1, 0.42);
  const RingPoint c = s.on(a, f, sin((a.way * PI) / 180) >= 0 || a.way == 180 ? 90 : -90, off * 0.4);
  sleeve(k, a, "wool", from, 1, [&](double v) { return off * (1.1 + 0.5 * sin(PI * v)); }, {.end = true, .rows = k.n(9), .cols = 16});
  sleeve(k, a, "cuff", from - 0.035, from + 0.055, off * 1.75, {.rows = 3, .cols = 16});
  for (int i = 0; i < 12; i++) k.cord("cuff", {s.on(a, from - 0.03, i * 30, off * 1.78).p, s.on(a, from + 0.05, i * 30, off * 1.78).p}, off * 0.34, s.skinOf(a, from), {.cols = 4});
  k.lock(c.p, c.n.clone().multiplyScalar(0.8).addScaledVector(s.place(a, f).d, 0.75), {.len = z * 1.25, .wide = z * 0.4, .thick = 0.9, .skin = SkinAt(s.skinOf(a, f)), .sink = "wool", .belly = 0.62});
}
void wellies(Kit& k) {
  const TentSkel& s = skelOf(k);
  const Plan& q = planOf(k.traits);
  for (const ArmInfo& a : s.arms) {
    if (q.urchin && a.i % 2) continue;
    const double z = max(s.wide(a, 0.8)[0], 0.022), off = max(q.brittle || q.urchin ? 0 : 0.0052, 0.16 * z);
    const bool stands = cos((a.way * PI) / 180) > 0.6 && abs(sin((a.way * PI) / 180)) >= 0.45;
    (stands ? boot : mitten)(k, q, a, z, off);
  }
}

List<WearDef> wardrobe() {
  return {
    {
      .id = "starfish-sunglasses", .label = "Sunglasses", .about = "For somebody who lies on the beach for a living.", .slot = "face",
      .channels = {{"frame", {"plastic", "#e8503c"}}, {"lens", {"glass", "#24303c", 0.86}}, {"shine", {"plastic", "#f4fbff"}}, {"pin", {"metal", "#e3d9b8"}}}, .build = sunglasses,
    },
    {
      .id = "starfish-buckethat", .label = "Bucket hat", .about = "Stitched all round, with a fly in the band that has caught nothing but the hat.", .slot = "head",
      .channels = {{"canvas", {"cloth", "#d8cba0"}}, {"band", {"cloth", "#4f7a5c"}}, {"thread", {"cloth", "#8a7a50"}}, {"fly", {"cloth", "#d8483c"}}, {"hook", {"metal", "#c9ced6"}}}, .build = bucketHat,
    },
    {
      .id = "starfish-scarf", .label = "Scarf", .about = "Wound about what it has decided is its neck.", .slot = "back",
      .channels = {{"wool", {"knit", "#2f7f86"}}, {"stripe", {"knit", "#f3dfa8"}}}, .build = scarf,
    },
    {
      .id = "starfish-badge", .label = "Deputy's badge", .about = "A star for a star. It has never arrested anything that was not already standing still.", .slot = "back",
      .channels = {{"tin", {"metal", "#e0b84a"}}, {"rim", {"metal", "#b88a2c"}}, {"ribbon", {"cloth", "#3a5f9a"}}}, .build = badge,
    },
    {
      .id = "starfish-tinsel", .label = "Tree-top tinsel", .about = "Eleven months a year it is just a starfish. Then the phone rings.", .slot = "back",
      .channels = {{"tinsel", {.kind = "metal", .color = "#f2cf5e", .ink = false}}, {"red", {"plastic", "#d23c3c"}}, {"green", {"plastic", "#3f9a5a"}}, {"cap", {"metal", "#c9ced6"}}, {"thread", {"cloth", "#c9a24a"}}}, .build = tinsel,
    },
    {
      .id = "starfish-wellies", .label = "Two wellies and the mittens", .about = "Boots for the arms it stands on, mittens for the rest. It says it can tell which are which.", .slot = "feet",
      .channels = {{"rubber", {"plastic", "#f0c43c"}}, {"sole", {"plastic", "#3f4a55"}}, {"lining", {"knit", "#f3ead6"}}, {"wool", {"knit", "#c8473c"}}, {"cuff", {"knit", "#f6e3c0"}}}, .build = wellies,
    },
  };
}

SpeciesDef starfish() {
  return {
    .id = "starfish",
    .label = "Starfish",
    .about = "Five arms, no brain and no hurry: common star, cushion, sunflower, sun star, brittle star, blue, chocolate-chip and a sea urchin.",
    .group = "water",
    .plan = "tentacled",
    .scale = 0.34,
    .sliders = {
      {"arms", {"Length of its arms", 0.62, 1.4}},
      {"fat", {"Width of its arms", 0.6, 1.7}},
      {"disc", {"Size of its middle", 0.7, 1.6}},
      {"high", {"How high it stands", 0.7, 1.8}},
      {"knobs", {"Knobs, horns and spines", 0.4, 1.7}},
      {"eyes", {"Eyes of a friendly one", 0.6, 1.4}},
    },
    .options = {
      {"form", {"Kind", {"star", "brittle", "urchin"}}},
      {"arms", {"How many arms", {"five", "six", "eight", "eleven", "eighteen"}}},
      {"skin", {"On its back", {"knobbed", "smooth", "horned", "bristly"}}},
      {"face", {"Face", {"none", "friendly"}}},
    },
    .patterns = {"plain", "netted", "mottled", "banded", "rayed", "spotted"},
    .shapedBy = {"seed"},
    .colors = {{"skin", "#e0823c"}, {"dark", "#a84a24"}, {"pale", "#f6b878"}, {"belly", "#f7dcb0"}, {"knob", "#fbe3b8"}, {"rim", "#f2b06c"}, {"foot", "#f8ead0"}, {"cheek", "#f08a7a"}, {"spine", "#8d62bd"}, {"eyes", "#3a2f28"}},
    .breeds = {
      {"common", {.label = "Common star", .about = "Orange, knobbly, and firmly attached to the pier.", .options = {{"skin", "knobbed"}}, .pattern = "netted"}},
      {"cushion", {
        .label = "Cushion star", .about = "All middle. Children sit on it once.", .size = 0.9,
        .body = {{"arms", 0.66}, {"fat", 1.6}, {"disc", 1.55}, {"high", 1.6}, {"knobs", 0.8}}, .options = {{"skin", "knobbed"}}, .pattern = "mottled",
        .colors = {{"skin", "#c8563c"}, {"dark", "#7e2c2c"}, {"pale", "#f0a070"}, {"belly", "#f4d3a8"}, {"knob", "#f7c98a"}, {"rim", "#e8a05c"}, {"foot", "#fbe8cc"}},
      }},
      {"sunflower", {
        .label = "Sunflower star", .about = "Eighteen arms and the only starfish anybody has had to run from.", .size = 2,
        .body = {{"fat", 0.95}, {"high", 0.95}, {"knobs", 1.1}}, .options = {{"arms", "eighteen"}, {"skin", "bristly"}}, .pattern = "plain",
        .colors = {{"skin", "#b0588e"}, {"dark", "#6f3a78"}, {"pale", "#e8a0b8"}, {"belly", "#f3d2d8"}, {"knob", "#fff0e8"}, {"rim", "#d88ab0"}, {"foot", "#f7e0dc"}},
      }},
      {"sunstar", {
        .label = "Sun star", .about = "Rings of red and white, as if somebody had to land on it.", .size = 1.2,
        .body = {{"arms", 0.9}, {"disc", 1.25}, {"fat", 0.95}}, .options = {{"arms", "eleven"}, {"skin", "bristly"}}, .pattern = "banded",
        .colors = {{"skin", "#f3dcc0"}, {"dark", "#c0392f"}, {"pale", "#fff3e0"}, {"belly", "#f8e6cc"}, {"knob", "#fff6ea"}, {"rim", "#e07a5c"}, {"foot", "#fbeedd"}},
      }},
      {"brittle", {
        .label = "Brittle star", .about = "A coin with five snakes on it, and it rows.", .size = 0.8, .options = {{"form", "brittle"}}, .pattern = "banded",
        .colors = {{"skin", "#d8b48a"}, {"dark", "#6b3f34"}, {"pale", "#f3e0bd"}, {"belly", "#efdcbc"}, {"knob", "#b87a5a"}, {"rim", "#c99a72"}, {"foot", "#f3e6cf"}},
      }},
      {"blue", {
        .label = "Blue star", .about = "Really that blue. Nobody has painted it.", .size = 1.1,
        .body = {{"arms", 1.18}, {"fat", 0.62}, {"disc", 0.86}, {"high", 1.05}}, .options = {{"skin", "smooth"}}, .pattern = "plain",
        .colors = {{"skin", "#2f6fd0"}, {"dark", "#1f3f9a"}, {"pale", "#6fb0f0"}, {"belly", "#a9cdea"}, {"knob", "#5f9ae8"}, {"rim", "#4f8fe0"}, {"foot", "#f0d89a"}},
      }},
      {"chocolatechip", {
        .label = "Chocolate-chip star", .about = "Do not eat it. It has been asked about this before.", .size = 0.9,
        .body = {{"fat", 1.15}, {"high", 1.2}, {"disc", 1.12}, {"arms", 0.92}}, .options = {{"skin", "horned"}}, .pattern = "plain",
        .colors = {{"skin", "#e6c08c"}, {"dark", "#b98a56"}, {"pale", "#f6deb4"}, {"belly", "#fbecd0"}, {"knob", "#4a2a20"}, {"rim", "#d8a468"}, {"foot", "#f3b8a8"}},
      }},
      {"urchin", {
        .label = "Sea urchin", .about = "The cousin nobody hugs. It walks on its spines and trusts no one.", .size = 0.7, .options = {{"form", "urchin"}},
        .colors = {{"skin", "#5a3a78"}, {"dark", "#2e1f4a"}, {"pale", "#a87fc8"}, {"belly", "#7a5a98"}, {"knob", "#d3aeea"}, {"rim", "#e8c8f4"}, {"foot", "#f0a8b8"}, {"spine", "#7d52ae"}},
      }},
    },
    .skeleton = skeleton,
    .lidShut = 104,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = {
      {"knob", {"skin", "knob"}}, {"rim", {"skin", "rim"}}, {"spine", {.kind = "skin", .color = "spine", .ink = false}}, {"thorn", {.kind = "skin", .color = "rim", .ink = false}},
      {"sieve", {"skin", "pale"}}, {"foot", {.kind = "skin", .color = "foot", .ink = false}}, {"dark", {"skin", "#2a1a1c"}}, {"tooth", {"skin", "#f6ead2"}},
      {"cheek", {.kind = "skin", .color = "cheek", .ink = false}}, {"lamp", {"glow", "#8fd8ff"}},
    },
    .manner = {.tempo = 0.72},
    .gaits = {
      {"amble", {.time = 3, .stride = 0.6, .down = 0.68}},
      {"scurry", {.time = 1.5, .stride = 0.95, .down = 0.58}},
      {"tiptoe", {.time = 4.2, .stride = 0.4, .down = 0.75}},
      {"pulse", {.time = 2.6, .stride = 0.8}},
      {"jet", {.time = 1.5, .stride = 1.4}},
    },
    .clips = clips(),
    .wear = wardrobe(),
    .bare = {"neck", "body", "tail"},
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_starfish() {
  bring_animals_clips_tentacled();
  animals::registerGaits({{"wheel", {.time = 1.7, .stride = 10.6, .down = 0.6, .lift = 0}}, {"waddle", {.time = 1.5, .stride = 1.5, .down = 0.6, .lift = 0}}});
  animals::registerSpecies(animals::starfish());
}
}  // namespace fx
