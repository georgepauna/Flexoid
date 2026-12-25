#include "../clips/tentacled.h"
#include "../kit.h"
#include "octopus.h"

namespace fx::animals {

namespace {

using namespace tentacled;
using namespace tentacled_clips;
using octopus::hoop, octopus::shift;

/** A bell, a box with a thread at each corner, or a bladder that sails. */
enum Form { BELL, BOX, FLOAT };
struct Plan {
  Form form;
  double R, H, long_, lips, rim, y;
  double dome, stout, crest, lift;
};
const Plan& planOf(const Traits& t) {
  return t.kept.get<Plan>([&] {
    const auto& b = t.body;
    const Str& said = t.options["form"];
    const Form form = said == "box" ? BOX : said == "float" ? FLOAT : BELL;
    const double H = (form == BOX ? 0.36 : 0.25) * b["dome"], long_ = 0.62 * b["threads"] * (form == FLOAT ? 1.05 : 1), lips = (form == BELL ? 0.44 : 0) * b["lips"];
    // the rim is as high as what hangs from it is long
    const double rim = max(long_, lips) * 1.04 + 0.008;
    return Plan{
      .form = form, .R = (form == BOX ? 0.2 : 0.3) * b["bell"], .H = H, .long_ = long_, .lips = lips, .rim = rim, .y = rim + (form == FLOAT ? 0.1 * b["dome"] : 0.45 * H),
      .dome = b["dome"], .stout = b["stout"], .crest = b["crest"], .lift = 0.05 + 0.05 * b["threads"],
    };
  });
}
/** How much further out a box is at its corners than a bell is all round. */
double square(const Plan& q, double a) { return q.form == BOX ? pow(pow(abs(cos(a - PI / 4)), 5) + pow(abs(sin(a - PI / 4)), 5), -0.2) * 0.9 : 1; }
/** The bell: `a` round it (radians, 0 ahead, on to its left), `v` 0 on its top to 1 at its rim, `out` from its skin. */
Vec3 bellAt(const Plan& q, int lobes, double a, double v, double out = 0) {
  const double w = v * PI * 0.5, s = lerp(1, square(q, a), smoothstep(0.15, 0.6, v));
  const double r = q.R * pow(sin(w), q.form == BOX ? 0.46 : 0.86) * s * (1 - 0.06 * smoothstep(0.9, 1, v)) + out * sin(w), lobe = lobes ? pow(abs(sin((a * lobes) / 2)), 0.8) : 0;
  return Vec3(sin(a) * r, q.rim + q.H * pow(cos(w), q.form == BOX ? 0.62 : 0.94) + out * cos(w) + (lobes > 9 ? 0.085 : 0.15) * q.R * (1 - lobe) * smoothstep(0.8, 1, v) * (lobes ? 1 : 0), cos(a) * r);
}
/** Into how many lobes its rim is cut. */
int lobesOf(const Traits& t) { const Str& rim = t.options["rim"]; return rim == "scalloped" ? 16 : rim == "cleft" ? 8 : 0; }
/** Where a bladder's middle goes, and how thick it is (up and down, to its sides): `f` 0 its blunt end behind to 1 its point ahead. */
struct Section { Vec3 p; V2 r; };
Section bladder(const Plan& q, double f) {
  const double R = q.R, u = pow(max(0.0, sin(PI * pow(f, 0.82))), 0.62);
  return {Vec3(0, q.y + 0.24 * R * pow(smoothstep(0.55, 1, f), 1.5) + 0.05 * R * f, lerp(-0.92, 1.12, f) * R), {0.44 * R * u * q.dome + 0.004, 0.4 * R * u + 0.004}};
}

/** On the water, not in it: the wind takes it, its threads drag behind. */
void sail(Moment& m, double u, const Pace&, const Going& o) {
  const auto& [fast, turn] = o;
  const double drag = 20 + 26 * fast;
  m.float_ = true;
  hangs(m, u, 0.9, 5, 0);
  m.each([&](Arm& a) { a.lift([&](double f) { return -drag * a.ahead() * (0.4 + 0.6 * f); }).bend([&](double f) { return drag * a.left() * (0.4 + 0.6 * f); }); }, "arm");
  m.y += 0.03 * wave(u) + 0.012 * wave(u * 2 + 0.2);
  m.p.roll += 7 * wave(u + 0.2) + (9 + 6 * fast);
  m.p.up += 5 * wave(u + 0.42) - 3 * fast;
  m.p.left += 14 * turn * hold(u, 0, 0.4, 0.6, 1);
}

constexpr double FACE = 0.36;
/** The left eye, for a story: low on the front of it. */
Vec3 eyeAt(const Plan& q) {
  if (q.form != FLOAT) return bellAt(q, 0, FACE, 0.64, -0.01);
  const Section c = bladder(q, 0.72);
  return c.p.clone().add({c.r[1] * 0.82, c.r[0] * 0.3, 0});
}

/** (Its arms in this order: the eight its bell shuts with, but for a bladder; what hangs from the rim; the frills round its mouth.) */
Skel skeleton(const Traits& t) {
  const Plan& q = planOf(t);
  const double R = q.R, H = q.H, y = q.y, rim = q.rim;
  const bool over = t.options["home"] == "garden", box = q.form == BOX, sails = q.form == FLOAT;
  TentStyle style = HANGING();
  if (sails) style.go = sail, style.swim = [](Moment& m, double u, double fast) { sail(m, u, {}, {.fast = 0.4 + 0.6 * fast, .turn = 0}); };
  style.low = over ? 0.55 * H + 0.012 : sails ? 0.4 * R : 0.45 * H + 0.05, style.hover = sails ? 0 : q.lift;
  style.arch = 0, style.land = 0, style.curl = 0, style.wind = 0, style.over = over;
  style.lumps = {{"Body", {0, y, 0}, sails ? 0.34 * R : 0.45 * H}};
  Skel s = tentacled::tentacled({.body = {0, y, 0}, .style = style});
  s.bone("Crown", "Body", {0, sails ? y + 0.1 * R : y + 0.1 * H, 0});
  if (!sails) for (const double way : ring(8, 0)) {
    const Doubles down = box ? Doubles{0.84, 0.9, 0.95, 1} : Doubles{0.52, 0.68, 0.82, 1};
    arm(s, {.way = way, .line = spoke(way, mapped(down, [&](double v) { const Vec3 p = bellAt(q, 0, (way * PI) / 180, v); return V2{hypot(p.x, p.z), p.y}; })), .n = 2, .girth = [](double) { return 0.02; }, .kind = "rim"});
  }
  const List<double> ways = box ? ring(4, 45) : ring(8, 0);
  for (int i = 0; i < int(ways.size()); i++) {
    const double way = ways[i], l = q.long_ * (i ? 0.92 + 0.12 * hash(i * 3.7) : 1.04), ph = hash(i * 5.3), r = sails ? 0.05 : R * square(q, (way * PI) / 180) * 0.95, h = sails ? y - 0.26 * R : rim;
    // (a box lets its one thread out of a paddle that stands off the corner)
    const List<V2> pts = box ? List<V2>{{r * 0.94, h + 0.03}, {r * 1.24, h - 0.04}, {r * 1.36, h - 0.15}, {r * 1.3, h - 0.5 * l}, {r * 1.24, h - l}}
                             : List<V2>{{r, h}, {r * 1.02, h - 0.18 * l}, {r, h - 0.45 * l}, {r * 0.97, h - 0.72 * l}, {r * 0.95, h - l}};
    const auto girth = [&](double f) {
      if (box) return (0.012 + 0.02 * pow(max(0.0, 1 - f / 0.22), 0.7)) * q.stout;
      if (sails) return (0.0115 + 0.0045 * sin(f * l * 150)) * pow(q.stout, 0.6);
      return 0.0125 * (1 - 0.45 * f) * pow(q.stout, 0.6) * pow(R / 0.3, 0.5);
    };
    arm(s, {
      .way = way, .line = spoke(way, pts, {.bow = [&](double f) { return 0.03 * sin(TAU * (f * 0.8 + ph)) * f; }, .at = {0, 0, sails ? (hash(i * 2.3) - 0.5) * 0.9 * R : 0}}), .n = box ? 7 : 5, .girth = girth,
      .on = sails ? Str("Body") : "Arm" + std::to_string((box ? 2 * i + 1 : i) + 1) + "_2", .kind = "arm", .taper = 1, .foot = 0.6,
    });
  }
  if (q.lips > 0) {
    const List<double> four = ring(4, 45);
    for (int i = 0; i < 4; i++) {
      const double l = q.lips * (i ? 0.94 + 0.1 * hash(i * 1.7) : 1.04), h = rim + 0.34 * H;
      arm(s, {
        .way = four[i], .line = spoke(four[i], {{0.06 * R, h}, {0.13 * R, h - 0.2 * l}, {0.18 * R, h - 0.45 * l}, {0.2 * R, rim - 0.68 * l}, {0.17 * R, rim - l}}, {.bow = [&](double f) { return 0.02 * sin(TAU * (f + i * 0.3)) * f; }}),
        .n = 5, .girth = [](double f) { return 0.016 * (1 - 0.7 * f); }, .kind = "lip", .taper = 0.9,
      });
    }
  }
  if (t.options["face"] == "friendly") {
    const V3 e = eyeAt(q).toArray();
    s.pair("Eye", "Crown", e).pair("Lid", "Crown", e);
    s.roles.eye = "Eye", s.roles.lid = "Lid";
  }
  toss(s, {"Bubble", "Bubble2"});
  s.roles.head = "Crown";
  return s;
}

/** What of it is flesh and not a thread: a box's four, the core of each frill, and here and there a thread that is the thickest where they are what is longest. */
bool stout(const Plan& q, const ArmInfo& a) { return a.kind == "lip" || (a.kind == "arm" && (q.form == BOX || (q.long_ > q.lips && a.i % (q.form == FLOAT ? 3 : 2) == 0))); }
void flesh(Kit& k) {
  const Plan& q = planOf(k.traits);
  const double R = q.R, H = q.H, y = q.y, rim = q.rim;
  Flesh& f = k.flesh;
  const auto solid = [&](const ArmInfo& a) { return stout(q, a); };
  f.cell = 0.0105;
  if (q.form == FLOAT) {
    // what lives under the bladder
    f.tube({.part = "stomach", .bones = {"Body"}, .keys = {
      {{0, y - 0.2 * R, -0.55 * R}, {0.09 * R, 0.05 * R}}, {{0, y - 0.2 * R, -0.2 * R}, {0.15 * R, 0.09 * R}}, {{0, y - 0.2 * R, 0.2 * R}, {0.15 * R, 0.09 * R}}, {{0, y - 0.2 * R, 0.5 * R}, {0.08 * R, 0.05 * R}},
    }, .k = 0.02});
    for (int i = 0; i < 12; i++) f.ball({.part = "stomach", .bone = "Body", .at = {(hash(i * 1.7) - 0.5) * 0.2 * R, y - (0.27 + 0.09 * hash(i * 2.9)) * R, lerp(-0.6, 0.62, i / 11.0) * R}, .r = {0.05 * R, 0.075 * R, 0.05 * R}, .k = 0.012});
    armFlesh(k, {.k = 0.015, .keys = 40, .only = solid});
    return;
  }
  const bool box = q.form == BOX;
  const double w = box ? 0.4 : 0.42;
  f.ball({.part = "stomach", .bone = "Crown", .at = {0, rim + 0.6 * H, 0}, .r = {w * R, 0.17 * H, w * R}, .k = 0.02});
  f.tube({.part = "stalk", .bones = {"Crown", "Body"}, .keys = {{{0, rim + 0.52 * H, 0}, min(0.13 * R, 0.14 * H)}, {{0, rim + (box ? 0.22 : 0.3) * H, 0}, 0.1 * R}, {{0, rim + (box ? 0.08 : 0.2) * H, 0}, 0.13 * R}}, .k = 0.02});
  armFlesh(k, {.k = 0.015, .only = solid});
}

// ---- the bell --------------------------------------------------------------------------------------------------------------------------------------
/** The bones that move a place of the bell: the crown its top, the eight rims what is below, by turns. */
Skin bellSkin(const Kit& k, double a, double v) {
  const TentSkel& s = skelOf(k);
  const bool box = planOf(k.traits).form == BOX;
  const double w = box ? smoothstep(0.66, 0.92, v) : smoothstep(0.38, 0.74, v), tip = smoothstep(box ? 0.88 : 0.72, 0.99, v), low = smoothstep(0.12, 0.5, v);
  const double at = mod(mod((a / TAU) * 8, 8) + 8, 8), t = smoothstep(0.1, 0.9, at - floor(at));
  const int i = int(at) % 8;
  Skin out{};
  const auto add = [&](int bone, double much) { out[bone] = float(out[bone] + much); };
  add(k.skel.index["Crown"], (1 - w) * (1 - low));
  add(k.skel.index["Body"], (1 - w) * low);
  const auto rim = [&](int n, double g) { const ArmInfo& r = s.arms[n]; add(r.bone[0], w * g * (1 - tip)), add(r.bone[1], w * g * tip); };
  rim(i, 1 - t);
  rim((i + 1) % 8, t);
  return out;
}
/** What is drawn on one bell. */
struct Bell {
  Kit& k;
  const Plan& q;
  int lobes;
  /** Which rows and columns a piece has, how far it is from the skin, and whether it is seen from inside. */
  struct Grid { int rows, cols; double out = 0; bool flip = false; };
  /** A piece of its skin from `a0` to `a1` round it: `v` says how far down each place is, `i` 0 to 1 over its rows and `u` over its columns. */
  void piece(std::string_view channel, double a0, double a1, const Fn<double(double i, double u)>& v, const Grid& o) const {
    const bool closed = a1 - a0 > TAU - 1e-3;
    const int n = o.cols, nc = closed ? n : n + 1, g = o.flip ? -1 : 1;
    Floats P((o.rows + 1) * nc * 3), N(P.size());
    List<Skin> skins;
    for (int i = 0; i <= o.rows; i++) for (int j = 0; j < nc; j++) {
      const double a = lerp(a0, a1, double(j) / n), w = v(double(i) / o.rows, double(j) / n), s = w * PI * 0.5;
      const int e = (i * nc + j) * 3;
      bellAt(q, lobes, a, w, o.out).toArray(P, e);
      Vec3(sin(a) * sin(s) * g, cos(s) * g + 1e-4, cos(a) * sin(s) * g).toArray(N, e);
      skins.push_back(bellSkin(k, a, w));
    }
    addGrid(k.sink(channel), o.rows + 1, nc, P, [&](int i, int j) -> const Skin& { return skins[i * nc + j]; }, {.closed = closed, .hint = &N});
  }
  /** A line over it, `at` from 0 to 1 along it: [round it, down it]. */
  void trail(std::string_view channel, int n, const Fn<V2(double f)>& at, double out, const Of<Girth(double f)>& r, const SweepOpts& o) const {
    List<Vec3> pts = filled(o.closed ? n : n + 1, [&](int i) { const V2 e = at(double(i) / n); return bellAt(q, lobes, e[0], e[1], out); });
    sweep(k.sink(channel), pts, r, [&](const Vec3&, double f) { const V2 e = at(f); return bellSkin(k, e[0], e[1]); }, o);
  }
};
/** The patterns: what is painted on glass is glass over it. */
void pattern(const Bell& b, int C) {
  Kit& k = b.k;
  const Plan& q = b.q;
  const double R = q.R;
  const Str& pat = k.traits.pattern;
  if (pat == "striped") for (int i = 0; i < 16; i++) {
    const double a = ((i + 0.5) / 16) * TAU;
    b.piece("mark", a - 0.062, a + 0.062, [](double v, double u) { const double e = 2 * u - 1; return lerp(0.24 + 0.1 * e * e, 0.93 - 0.05 * e * e, v); }, {.rows = k.n(9), .cols = 2, .out = 0.004});
  } else if (pat == "rayed") for (int i = 0; i < 8; i++) {
    const double a = (i / 8.0) * TAU, w = 0.27;
    b.piece("mark", a - w, a + w, [](double v, double u) { const double e = abs(2 * u - 1); return lerp(0.1 + 0.42 * e, 0.62 + 0.36 * pow(e, 1.6), v); }, {.rows = k.n(8), .cols = k.n(6), .out = 0.004});
  } else if (pat == "spotted") for (int i = 0; i < 46; i++) {
    const double v = sqrt((i + 0.6) / 46) * 0.94, a = i * 2.39996, z = R * (0.022 + 0.026 * hash(i * 3.1));
    const Vec3 p = bellAt(q, b.lobes, a, v, 0.002), n = bellAt(q, 0, a, v, 0.05).sub(bellAt(q, 0, a, v, 0)).normalize();
    Vec3 x = Vec3(0, 1, 0).cross(n);
    if (x.lengthSq() < 1e-4) x.set(1, 0, 0);
    x.normalize();
    ball(k.sink("mark"), Mat4().makeBasis(x, n, Vec3().crossVectors(x, n)).scale({z, z * 0.3, z}).setPosition(p), bellSkin(k, a, v), {.rows = 4, .cols = 8});
  } else if (pat == "veined") for (int i = 0; i < 24; i++) {
    const double a = (i / 24.0) * TAU;
    b.trail("lamp", 10, [&](double f) { return V2{a + 0.03 * sin(f * 9 + i), lerp(0.2, 0.985, f)}; }, -0.03 * R, [&](double f) { return Girth(R * lerp(0.007, 0.012, f)); }, {.cols = 5, .caps = true});
  } else if (pat == "ringed") for (const double v : {0.4, 0.62, 0.8}) b.piece("mark", 0, TAU, [&](double i) { return v + 0.075 * (i - 0.5); }, {.rows = 2, .cols = C, .out = 0.004});
}
void bell(Kit& k, const Plan& q) {
  const Traits& t = k.traits;
  const int lobes = lobesOf(t), C = k.n(lobes ? 112 : 44);
  const Bell b{k, q, lobes};
  const double R = q.R, H = q.H;
  const bool box = q.form == BOX;
  b.piece("bell", 0, TAU, [](double i) { return pow(i, 0.9); }, {.rows = k.n(14), .cols = C});
  // its inside is a second skin: jelly is thick
  b.piece("bell", 0, TAU, [](double i) { return lerp(1, 0.02, i); }, {.rows = k.n(9), .cols = C, .out = -0.05 * R, .flip = true});
  b.trail("mark", C, [](double f) { return V2{f * TAU, 1}; }, -0.012 * R, 0.021 * R, {.closed = true, .cols = 6});
  if (box) for (int i = 0; i < 4; i++) Bell{k, q, 0}.trail("mark", 14, [&](double f) { return V2{(i + 0.5) * PI * 0.5, lerp(0.3, 0.98, f)}; }, 0.004 * R, 0.022 * R, {.cols = 6, .caps = true});
  pattern(b, C);
  // lights along the rim: or what sees with, one between every two threads
  if (t.options["light"] == "glow") for (int i = 0; i < 24; i++) {
    const double a = ((i + 0.5) / 24) * TAU;
    k.bead("lamp", bellAt(q, lobes, a, 0.985, 0.012 * R), R * (i % 3 ? 0.022 : 0.036), bellSkin(k, a, 0.985), {.rows = 5, .cols = 8});
  }
  if (box) for (int i = t.options["face"] == "friendly" ? 1 : 0; i < 4; i++) {
    const double a = i * PI * 0.5;
    k.bead("gaze", bellAt(q, 0, a, 0.88, 0.004), R * 0.05, bellSkin(k, a, 0.88), {.rows = 6, .cols = 9});
  }
  // four horseshoes on its stomach
  const double hearts = k.b("hearts"), r = 0.125 * R * hearts;
  for (int i = 0; i < 4; i++) {
    const double w = (i + 0.5) * PI * 0.5;
    const Vec3 c = Vec3(sin(w), 0, cos(w)).multiplyScalar((box ? 0.24 : 0.25) * R);
    sweep(k.sink("heart"), filled(15, [&](int j) {
      const double a = w + PI + lerp(0.62, TAU - 0.62, j / 14.0);
      Vec3 p = c.clone().add({sin(a) * r, 0, cos(a) * r});
      return p.setY(q.rim + 0.6 * H + 0.17 * H * sqrt(max(0.04, 1 - (p.x * p.x + p.z * p.z) / pow(0.42 * R, 2))) + 0.02 * R);
    }), [&](double f) { return Girth(0.034 * R * hearts * (0.75 + 0.25 * sin(f * 40))); }, k.on("Crown"), {.cols = 7, .caps = true});
  }
}
/** A bladder with a sail on it, pleated, its edge in another colour. */
void sailor(Kit& k, const Plan& q) {
  const int n = k.n(22), C = k.n(76), rows = 5;
  const double R = q.R;
  const Skin skin = k.on("Crown");
  for (const double z : {1.0, 0.93}) sweep(k.sink("bell"), filled(n + 1, [&](int i) { return bladder(q, clamp(double(i) / n, 0.004, 0.996)).p; }), [&](double f) {
    const V2 r = bladder(q, clamp(f, 0.004, 0.996)).r;
    return Girth(r[0] * z, r[1] * z);
  }, skin, {.cols = k.n(24), .caps = true, .up = {0, 1, 0}});
  // (a place of the sail: `u` along it, `v` up it)
  const auto at = [&](double u, double v) {
    const Section b = bladder(q, lerp(0.1, 0.86, u));
    const double h = 0.3 * R * q.crest * pow(sin(PI * pow(u, 0.9)), 0.7);
    return b.p.clone().add({0.05 * R * sin(u * TAU * 7) * v * v, b.r[0] * 0.97 + h * v, 0.05 * R * v});
  };
  for (const int g : {1, -1}) {
    Floats P((rows + 1) * (C + 1) * 3), H(P.size());
    for (int i = 0; i <= rows; i++) for (int j = 0; j <= C; j++) {
      const int e = (i * (C + 1) + j) * 3;
      at(double(j) / C, double(i) / rows).add({g * 0.004, 0, 0}).toArray(P, e);
      H[e] = float(g);
    }
    addGrid(k.sink("bell"), rows + 1, C + 1, P, [&](int, int) -> const Skin& { return skin; }, {.hint = &H});
  }
  sweep(k.sink("mark"), filled(C + 1, [&](int j) { return at(double(j) / C, 1); }), 0.026 * R, skin, {.cols = 6, .caps = true});
  // (its pleats)
  for (int i = 1; i < 13; i++) sweep(k.sink("mark"), filled(6, [&](int j) { return at(i / 13.0, j / 5.0); }), 0.009 * R, skin, {.cols = 5});
  if (k.opt("light") == "glow") for (const double f : {0.2, 0.36, 0.52, 0.68}) {
    const Section b = bladder(q, f);
    for (const int g : {1, -1}) k.bead("lamp", b.p.clone().add({g * b.r[1] * 0.98, -b.r[0] * 0.1, 0}), 0.03 * R, skin, {.rows = 5, .cols = 8});
  }
}

// ---- what hangs from it ------------------------------------------------------------------------------------------------------------------------------
/** Its arms of one kind. */
List<const ArmInfo*> armsOf(const Kit& k, std::string_view kind) {
  List<const ArmInfo*> out;
  for (const ArmInfo& a : skelOf(k).arms) if (a.kind == kind) out.push_back(&a);
  return out;
}
/** What hangs from the rim: `mane` times as many threads as it has bones for, each going with the two chains it hangs between. */
void strands(Kit& k, const Plan& q) {
  if (q.form == BOX) return;
  const TentSkel& s = skelOf(k);
  const List<const ArmInfo*> chains = armsOf(k, "arm");
  const int many = int(chains.size()), per = int(max(1.0, fx::round(3 * k.b("mane"))));
  const bool sails = q.form == FLOAT, curly = k.opt("threads") == "coiled", bunch = k.b("mane") > 2.5;
  const double R = q.R, thick = q.stout * (curly ? 1.1 : 1);
  const int N = curly ? 46 : 14;
  for (int i = 0; i < many; i++) for (int j = 0; j < per; j++) {
    const ArmInfo &a = *chains[i], &b = *chains[(i + 1) % many];
    const int id = i * 31 + j;
    const double u = clamp((j + 0.5) / per + 0.3 * (hash(id * 1.3) - 0.5) / per, 0, 1), g = bunch ? lerp(0.5, u, 0.72) : u, w = sails ? 0.5 * g : g;
    const double l = (0.72 + 0.36 * hash(id * 2.1)) * (j % 3 == 1 ? 0.78 : 1), inset = bunch ? 0.72 + 0.3 * hash(id * 4.7) : 0.99, way = lerp(a.way, a.way + 360.0 / many, g) * DEG;
    List<Vec3> pts;
    List<Skin> skins;
    for (int e = 0; e <= N; e++) {
      const double f = (double(e) / N) * min(1.0, l);
      const Vec3 A = s.place(a, f).p, B = s.place(b, f).p;
      Vec3 p;
      if (sails) p = A.clone().lerp(B, w);
      else {
        const double r = lerp(hypot(A.x, A.z), hypot(B.x, B.z), g) * inset;
        p.set(sin(way) * r, lerp(A.y, B.y, g) + (f < 0.001 ? 0.01 : 0) + 0.25 * q.H * (1 - inset) * (1 - f), cos(way) * r);
      }
      // (each with a way of its own)
      p.x += 0.022 * sin(f * (5 + 4 * hash(id)) + id) * min(1.0, f * 5);
      p.z += 0.022 * cos(f * (4 + 5 * hash(id * 1.9)) + id * 2) * min(1.0, f * 5);
      if (curly) { const double c = f * TAU * 9 + id, z = 0.017 * min(1.0, f * 8) * (1 - 0.5 * f); p.x += cos(c) * z, p.z += sin(c) * z; }
      pts.push_back(p);
      Skin& o = skins.emplace_back(Skin{});
      s.skinOf(a, f, o, 1 - w);
      s.skinOf(b, f, o, w);
    }
    sweep(k.sink("thread"), pts, [&](double f) { return Girth(thick * lerp(0.0066, 0.0026, f) * (bunch ? 1.25 : 1) * pow(R / 0.3, 0.5)); }, [&](const Vec3&, double f) { return skins[int(fx::round(f * N))]; }, {.cols = 5, .caps = true});
  }
}
/** Its arms where it lies on its back and grows a garden: florets on a stalk, thick with what lives in them. */
void florets(Kit& k, const Plan& q) {
  const TentSkel& s = skelOf(k);
  const double R = q.R, z = pow(k.b("frill"), 0.5);
  for (const ArmInfo* arm : armsOf(k, "lip")) for (int i = 0; i < 17; i++) {
    const ArmInfo& a = *arm;
    const double f = lerp(0.16, 1, (i + 0.4 * hash(i * 1.9)) / 16.6), g = i % 3 == 2 ? 0 : i % 3 ? 1 : -1, off = (g ? 0.115 : 0.07) * R * z * (1.15 - 0.5 * f);
    const double r = 0.074 * R * z * (0.85 + 0.45 * hash(i * 3.3 + a.i)) * (1.1 - 0.3 * f);
    const tentacled::Place c = s.place(a, f);
    const Skin skin = s.skinOf(a, f);
    const Vec3 at = c.p.clone().addScaledVector(c.x, g * off).addScaledVector(c.u, g ? 0.015 * R : off);
    k.coat(i % 4 == 1 ? "lipIn" : "lip", [&](Sink& sink) { ball(sink, Mat4().makeScale(r, r, r).setPosition(at), skin, {.rows = 7, .cols = k.n(10)}); });
    // (a tip or two on each, pale: the arm's own mouths)
    for (int j = 0; j < 4; j++) {
      const double w = j * 2.4 + i, e = 0.5 * hash(i + j * 2.7);
      const Vec3 n = c.x.clone().multiplyScalar(either(g, 0.2) * 0.8).addScaledVector(c.u, 0.5 + e).addScaledVector(c.d, 0.7 * sin(w)).addScaledVector(c.x, 0.5 * cos(w)).normalize();
      ball(k.sink("frill"), Mat4().makeScale(r * 0.3, r * 0.3, r * 0.3).setPosition(at.clone().addScaledVector(n, r * 0.95)), skin, {.rows = 4, .cols = 6});
    }
  }
}
/** The four long frills round its mouth: a ribbon ruffled down both its edges, narrower to its end. */
void ribbons(Kit& k, const Plan& q) {
  if (k.opt("home") == "garden") return florets(k, q);
  const TentSkel& s = skelOf(k);
  const double R = q.R, wide = 0.2 * R * k.b("frill"), turns = 4 + 3.4 * k.b("lips");
  const int rows = k.n(96), cols = 10;
  for (const ArmInfo* arm : armsOf(k, "lip")) {
    const ArmInfo& a = *arm;
    const auto at = [&](double f, double u) {
      const tentacled::Place c = s.place(a, f);
      const double e = 2 * u - 1, w = wide * (0.55 + 0.45 * sin(PI * min(1.0, f * 1.5 + 0.12))) * (1 - 0.72 * f * f), th = TAU * turns * f + (e > 0 ? 0 : 2.1) + a.i, much = pow(abs(e), 1.7) * wide * 0.26 * min(1.0, f * 6);
      // (its edge goes round in loops, as lace does, and not up and down)
      return c.p.clone().addScaledVector(c.x, e * w * (0.86 + 0.12 * sin(TAU * 1.7 * f + a.i)) + sign(e) * much * 0.5 * cos(th * 2 + 0.7)).addScaledVector(c.u, much * sin(th) + wide * 0.34 * (1 - e * e));
    };
    const Sheet grid = filled(rows + 1, [&](int i) { return filled(cols + 1, [&](int j) { return at(double(i) / rows, double(j) / cols); }); });
    const Sheet nor = filled(rows + 1, [&](int i) {
      return filled(cols + 1, [&](int j) { return grid[min(rows, i + 1)][j].clone().sub(grid[max(0, i - 1)][j]).cross(grid[i][min(cols, j + 1)].clone().sub(grid[i][max(0, j - 1)])).normalize(); });
    });
    const List<Skin> skins = filled(rows + 1, [&](int i) { return s.skinOf(a, double(i) / rows); });
    for (const int g : {1, -1}) k.coat(g > 0 ? "lip" : "lipIn", [&](Sink& sink) {
      Floats P((rows + 1) * (cols + 1) * 3), H(P.size());
      for (int i = 0; i <= rows; i++) for (int j = 0; j <= cols; j++) {
        const Vec3 &p = grid[i][j], &n = nor[i][j];
        const int e = (i * (cols + 1) + j) * 3;
        Vec3(p.x + n.x * g * 0.003, p.y + n.y * g * 0.003, p.z + n.z * g * 0.003).toArray(P, e);
        Vec3(n.x * g, n.y * g, n.z * g).toArray(H, e);
      }
      addGrid(sink, rows + 1, cols + 1, P, [&](int i, int) -> const Skin& { return skins[i]; }, {.hint = &H});
    });
    for (const int j : {0, cols}) sweep(k.sink("frill"), mapped(grid, [&](const List<Vec3>& r) { return r[j]; }), [&](double f) { return Girth(0.02 * R * (1 - 0.4 * f)); }, [&](const Vec3&, double f) { return s.skinOf(a, f); }, {.cols = 5, .caps = true});
    if (k.opt("light") == "glow") for (int i = 0; i < 7; i++) k.bead("lamp", at(0.1 + i * 0.13, 0.5), 0.022 * R, s.skinOf(a, 0.1 + i * 0.13), {.rows = 5, .cols = 7});
  }
}
/** For a story: two eyes, a smile, and it is somebody. */
void face(Kit& k, const Plan& q) {
  const bool sails = q.form == FLOAT;
  k.eye({.at = eyeAt(q).toArray(), .r = (sails ? 0.095 : q.form == BOX ? 0.17 : 0.125) * q.R, .dir = sails ? V3{0.86, 0.1, 0.5} : V3{0.3, 0.05, 0.95}, .iris = 0.86, .pupil = 0.66, .lid = 6, .slant = 6, .rim = 0});
  if (sails) return;
  Bell{k, q, 0}.trail("gaze", 12, [](double f) { return V2{lerp(-0.17, 0.17, f), 0.77 + 0.05 * sin(PI * f)}; }, 0.006, [&](double f) { return Girth(q.R * 0.017 * (0.5 + sin(PI * f))); }, {.cols = 6, .caps = true});
}
void parts(Kit& k) {
  const Plan& q = planOf(k.traits);
  const double R = q.R, H = q.H, rim = q.rim;
  const bool sails = q.form == FLOAT;
  if (sails) sailor(k, q);
  else bell(k, q);
  strands(k, q);
  ribbons(k, q);
  if (k.opt("face") == "friendly") face(k, q);
  for (const char* name : {"Bubble", "Bubble2"}) prop(k, name, [&](const PropSpace&, const Mat4& m, const Skin& skin, double) {
    ball(k.sink("bubble"), m.clone().scale({0.05, 0.05, 0.05}), skin, {.rows = 9, .cols = k.n(14)});
    ball(k.sink("glint"), m.clone().multiply(xf({-0.017, 0.022, 0.034}, {0.5, -0.4, 0}, {0.011, 0.007, 0.003})), skin, {.rows = 4, .cols = 7});
  });
  // where things are put on it: its hat goes on top; one that lives on its back has it on the end of an arm, held up (a box has none of those)
  const Section top = bladder(q, 0.42);
  const List<const ArmInfo*> lips = armsOf(k, "lip");
  if (k.opt("home") == "garden" && !lips.empty()) {
    const tentacled::Place tip = skelOf(k).place(*lips[0], 0.99);
    k.anchor("hat", {.bone = lips[0]->bones.back(), .at = tip.p.clone().addScaledVector(tip.d, 0.05 * R), .up = tip.d, .r = 0.2 * R});
  } else k.anchor("hat", {.bone = "Crown", .at = sails ? Pt(0, top.p.y + top.r[0] * 0.97, top.p.z) : Pt(0, rim + H * 0.985, 0), .r = (sails ? 0.24 : q.form == BOX ? 0.5 : 0.4) * R});
  k.anchor("nose", {.bone = "Crown", .at = sails ? Vec3(0, q.y + 0.2 * R, 1.05 * R) : bellAt(q, 0, 0, 0.72), .up = {0, 0.4, 1}});
  k.anchor("mouth", {.bone = "Body", .at = {0, rim + 0.1 * H, 0}});
  k.anchor("saddle", {.bone = "Crown", .at = {0, sails ? top.p.y + top.r[0] : rim + H, 0}, .r = 0.5 * R});
}

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Plan& q = planOf(t);
  const int a = armOf(p);
  const RGB &dark = c["dark"], &pale = c["pale"], &lips = c["lips"];
  // (bands along a thread, `gap` apart: how far in one this is)
  const auto band = [&](double gap) { return mod(mod(p.along / gap, 1) + 1, 1); };
  if (p.on == "lid") return void(p.set(c["bell"]).mix(pale, 0.25));
  if (p.on == "lip" || p.on == "lipIn") {
    p.set(lips).mix(pale, 0.55 * edge(noise(p.x, p.y, p.z, 0.05, t.seed), 0.5, 0.25)).tone(p.on == "lip" ? 1 : 0.86);
    p.mix(dark, 0.3 * (1 - edge(p.y - q.rim, -0.25 * q.lips, 0.1)));
    return;
  }
  p.set(c["skin"]);
  if (a >= 0 && q.form != BOX) {
    // (the first sixteen are its rim and its threads, the others the cores of its frills)
    if (q.form == BELL && a >= 16) p.set(lips).mix(dark, 0.35).mix(pale, 0.5 * edge(band(0.05), 0.5, 0.12));
    else p.set(c["thread"]).mix(dark, 0.55 * edge(band(0.05), 0.52, 0.1));
    return;
  }
  if (a >= 0) return void(p.mix(dark, 0.6 * edge(band(0.045), 0.5, 0.12) * edge(p.s, 0.2, 0.06)));
  p.mix(dark, 0.5 * edge(cloud(p.x, p.y, p.z, 0.09, t.seed), 0.5, 0.08)).mix(pale, spots(p, 0.04, 0.24, t.seed + 3));
  if (p.part == "stalk") p.mix(lips, 0.6);
}

// ---- its clips -----------------------------------------------------------------------------------------------------------------------------------------
using A = ClipContext;
/** In the water, its bell up, whatever it does at home. */
void afloat(Moment& m, double at, double much) { m.float_ = true; m.y += m.style.hover; hangs(m, at, much); }
OwnClips clips() {
  return {
    // it has no voice: it fills up, and there is a bubble
    {"Call", clip("Bloop", "voice", 2.4, false, [](APose& p, double t, double u, const A&, Moment& m) {
      m.ease(u, 0.5);
      const bool over = m.style.over;
      const double k = keys(t, {{0, 0}, {0.55, 1}, {0.66, 1.05}, {0.82, -0.3}, {1.2, 0.08}, {1.6, 0}, {2.4, 0}}), top = over ? m.skel.high * 0.3 : m.skel.high + m.style.hover + 0.1, z = over ? 0.1 : 0.3;
      m.each([&](Arm& a) { a.lift([&](double f) { return 14 * k * f + 6 * k; }); }, "rim");
      grow(p, "Crown", 1 + 0.07 * k, 1 + 0.14 * k, 1 + 0.07 * k);
      m.y -= 0.02 * k;
      const double g = hold(t, 0.62, 0.8, 1.9, 2.05), g2 = hold(t, 0.8, 0.95, 2.1, 2.3);
      m.toss("Bubble", V3{0.02 * wave(t * 1.3), top + 0.34 * ramp(t, 0.6, 2.4), z}, g * 1.2);
      m.toss("Bubble2", V3{0.09 + 0.02 * wave(t * 1.7), top + 0.02 + 0.26 * ramp(t, 0.8, 2.4), z - 0.04}, g2 * 0.6);
      p.blink(0.7 * hold(t, 0.5, 0.62, 0.75, 0.95));
    }, {.marks = {{"call", 0.64}}})},
    {"Pulse", clip("Beat", "water", 2.2, true, [](APose& p, double, double u, const A&, Moment& m) {
      afloat(m, u, 0.6);
      beat(m, u, 1.15);
      m.y += 0.05 * keys(u, {{0, -0.5}, {0.12, -0.45}, {0.36, 0.5}, {0.52, 0.55}, {1, -0.5}});
      p.roll += 2.5 * wave(u + 0.3);
    })},
    {"Drift", clip("Let the tide do it", "water", 9, true, [](APose& p, double t, double u, const A&, Moment& m) {
      afloat(m, u * 2, 1.35);
      beat(m, u * 3, 0.22);
      p.up += 9 * wave(u) + 4;
      p.roll += 11 * wave(u + 0.27);
      p.left += 12 * wave(u + 0.5);
      m.x += 0.06 * wave(u + 0.1);
      m.y += 0.05 * wave(u * 2 + 0.3);
      // (all of it leaning the same way, as weed does)
      m.each([&](Arm& a) { a.lift([&](double f) { return -(16 + 9 * wave(u - 0.2 * f)) * a.ahead() * f; }).bend([&](double f) { return 22 * a.left() * f; }); }, "arm");
      p.blink(max(0.35, blinks(t, 2.4, 6.1)));
    })},
    {"Sink", clip("Sink like a parachute", "water", 4, false, [](APose& p, double t, double, const A&, Moment& m) {
      const double k = ramp(t, 0.5, 3.6), open = hold(t, 0.1, 0.7, 3, 3.9);
      afloat(m, t * 0.4, 1);
      m.each([&](Arm& a) { a.lift([&](double f) { return (15 + 14 * f) * open; }); }, "rim");
      grow(p, "Crown", 1 + 0.05 * open, 1 - 0.1 * open, 1 + 0.05 * open);
      // what hangs from it stays up a little longer than it does
      m.each([&](Arm& a) { a.lift([&](double f) { return 42 * open * (1 - k) * f; }); }, "arm");
      p.roll += 7 * wave(t * 0.55) * open;
      p.up += 5 * wave(t * 0.4 + 0.2) * open;
      if (!m.style.over) m.hide(k, 0);
      if (k > 0.5) m.float_ = false;
      p.blink(0.4 * open);
    })},
    {"Wobble", clip("Like a pudding", "tricks", 2.6, false, [](APose& p, double t, double u, const A&, Moment& m) {
      m.ease(u, 0.3);
      // somebody has poked it
      const double k = hold(t, 0.2, 0.28, 0.34, 0.5), die = 1 - ramp(t, 2, 2.6);
      const double w = t > 0.3 ? ring(t - 0.3, 2.6, 1.5) * ramp(t, 0.3, 0.42) * die : 0, v = t > 0.3 ? ring(t - 0.42, 2.6, 1.5) * ramp(t, 0.3, 0.5) * die : 0;
      p.roll += 9 * w - 8 * k;
      p.turn("Crown", 0, 0, 20 * w - 18 * k);
      grow(p, "Crown", 1 - 0.13 * v + 0.05 * k, 1 + 0.2 * v - 0.18 * k, 1 - 0.13 * v + 0.05 * k);
      m.each([&](Arm& a) { a.lift([&](double f) { return (12 + 16 * f) * v; }).bend([&](double f) { return 14 * w * f * a.ahead(); }); }, "rim");
      m.each([&](Arm& a) { a.sweep(30 * v * (a.h > 0.5 ? 1 : 0.7), 0.1); }, "arm");
      p.blink(0.9 * hold(t, 0.22, 0.32, 0.5, 0.8));
    })},
    {"Parasol", clip("Twirl like a parasol", "tricks", 3, true, [](APose& p, double, double u, const A&, Moment& m) {
      afloat(m, u * 2, 0.35);
      // everything it has wrung to a handle, the bell open over it and tipped a little, for show
      p.roll += 13;
      p.turn("Body", 0, 360 * u, 0);
      m.each([&](Arm& a) { a.lift([&](double f) { return 20 + 12 * f + 4 * wave(u * 3); }); }, "rim");
      m.each([](Arm& a) { a.flat(-104, 1).lift([](double f) { return 14 * smoothstep(0.35, 0.9, f); }).bend([](double f) { return 34 * (1 - f); }); }, "arm");
      m.each([](Arm& a) { a.flat(-92, 1).bend(20); }, "lip");
      m.y += 0.03 * wave(u * 2);
      p.blink(0.3);
    })},
    {"Somersault", clip("Head over nothing", "tricks", 3.2, false, [](APose& p, double t, double u, const A&, Moment& m) {
      m.ease(u, 0.7 * (1 - hold(t, 0.2, 0.5, 2.4, 3)));
      const double s = keys(t, {{0, 0}, {0.45, 10}, {0.7, -20}, {1.4, -200}, {2, -330}, {2.35, -368}, {2.7, -358}, {3.2, -360}}), k = hold(t, 0.4, 0.8, 2, 2.6);
      if (m.style.over) m.to(hold(t, 0, 0.45, 2.4, 3.1), [&](Moment& b) { b.float_ = true; b.y += 0.08; b.p.roll += 180; hangs(b, u * 2, 0.6, 7, 1); });
      m.float_ = true;
      p.up += s;
      m.y += 0.14 * hold(t, 0.45, 1.1, 1.5, 2.4);
      m.z += 0.07 * wave(clamp((t - 0.6) / 1.7, 0, 1)) * k;
      m.each([&](Arm& a) { a.lift([&](double f) { return -(18 + 34 * f) * (squeeze((t - 0.45) / 0.9) * hold(t, 0.4, 0.5, 2, 2.3)); }); }, "rim");
      // (its threads come round after it)
      m.each([&](Arm& a) { a.lift([&](double f) { return -46 * k * f * a.ahead(); }).bend([&](double f) { return 40 * k * f * a.left(); }); }, "arm");
      p.blink(0.5 * k);
    })},
  };
}

// ---- what it wears -------------------------------------------------------------------------------------------------------------------------------------
Vec3 at3(const Mat4& m, double x, double y, double z) { return Vec3(x, y, z).applyMatrix4(m); }
/** An outline so many times as big: across, and up. */
List<V2> sized(double x, double y, const List<V2>& p) { return mapped(p, [&](const V2& q) { return V2{q[0] * x, q[1] * y}; }); }
List<V2> sized(double R, const List<V2>& p) { return sized(R, R, p); }
/** Whatever its form, the outside of it: `a` round it (0 ahead, on to its left), `v` 0 on top to 1 at its edge. */
Vec3 hull(const Plan& q, double a, double v, double out = 0) {
  if (q.form != FLOAT) return bellAt(q, 0, a, v, out);
  const Section b = bladder(q, clamp(0.5 + 0.5 * cos(a), 0.004, 0.996));
  const double e = lerp(1.35, -0.75, v), s = clamp(sin(a) * 5, -1, 1);
  return Vec3((b.r[1] + out) * cos(e) * s, b.p.y + (b.r[0] + out) * sin(e), b.p.z + out * cos(a));
}
Skin hullSkin(const Kit& k, const Plan& q, double a, double v) { return q.form == FLOAT ? k.on("Crown") : bellSkin(k, a, v); }
/** The frame of a thing laid on it there: +Z out, +Y up along it. */
Mat4 seat(const Plan& q, double a, double v) {
  const Vec3 x = hull(q, a + 0.06, v).sub(hull(q, a - 0.06, v)).normalize();
  Vec3 y = hull(q, a, v - 0.03).sub(hull(q, a, min(1.0, v + 0.03)));
  y.addScaledVector(x, -y.dot(x)).normalize();
  return Mat4().makeBasis(x, y, Vec3().crossVectors(x, y)).setPosition(hull(q, a, v));
}
/** A scallop's shell of height `z` on a frame: its hinge at the origin, its fan up +Y, its ribs on +Z. */
void shell(Kit& k, std::string_view channel, const Mat4& m, double z, const Skin& skin) {
  const Vec3 n = Vec3(0, 0, 1).transformDirection(m);
  for (const int f : {1, -1}) sheet(k.sink(channel), f > 0 ? 6 : 2, k.n(f > 0 ? 30 : 16), [&](double u, double down, Vec3& o) {
    const double v = max(0.03, down), a = (u - 0.5) * 2.45, rib = abs(cos(a * 5.2)), l = z * v * (0.86 + 0.14 * cos(a) + 0.09 * rib * v);
    o.set(sin(a) * l * 1.02, cos(a) * l, f > 0 ? z * (0.3 * sin(PI * min(1.0, 0.12 + v * 0.88)) * cos(a * 0.9) + 0.085 * rib * v) : -0.02 * z).applyMatrix4(m);
  }, [&] { return skin; }, n.clone().multiplyScalar(f));
  // the two ears at its hinge
  box(k.sink(channel), shift(m, 0, z * 0.04, z * 0.07), {z * 0.62, z * 0.16, z * 0.14}, skin);
}
/** A bow on a frame, `z` from its knot to its end, two loops and two tails. */
void bow(Kit& k, std::string_view silk, std::string_view trim, const Mat4& m, double z, const Skin& skin) {
  const Vec3 out = Vec3(0, 0, 1).transformDirection(m);
  // (`at` a place of its cloth: `f` 1 on its front, -1 on its back, 0 between them)
  const auto wing = [&](const Fn<Vec3(double u, double v, double f)>& at) {
    for (const int f : {1, -1}) sheet(k.sink(silk), 7, 10, [&](double u, double v, Vec3& o) { o = at(u, v, f); }, [&] { return skin; }, out.clone().multiplyScalar(f));
    k.cord(trim, mapped(List<V2>{{0, 0}, {0.5, 0}, {0.94, 0}, {1, 0.08}, {1, 0.3}, {1, 0.5}, {1, 0.7}, {1, 0.92}, {0.94, 1}, {0.5, 1}, {0, 1}}, [&](const V2& e) { return at(e[1], e[0], 0); }), z * 0.03, skin, {.cols = 5});
  };
  for (const int g : {1, -1}) {
    wing([&](double u, double v, double f) {
      const double H = lerp(0.1, 0.45, pow(v, 0.7)), pleat = 0.035 * cos((u - 0.5) * 19) * (1 - 0.75 * v);
      return at3(m, g * z * v, (u - 0.5) * 2 * H * z + 0.05 * z * v, (0.17 * sin(PI * v) * (1 - pow(2 * u - 1, 2)) * f + pleat + f * 0.02) * z);
    });
    wing([&](double u, double v, double f) {
      return at3(m, (g * (0.1 + 0.42 * v) + (u - 0.5) * lerp(0.16, 0.34, v)) * z, (-0.05 - 0.86 * v - 0.1 * v * (g > 0 ? 1 : 0.2) + 0.1 * v * abs(u - 0.5)) * z, (-0.03 + 0.05 * sin(v * 7 + g) + f * 0.012) * z);
    });
  }
  k.bead(silk, at3(m, 0, 0, z * 0.06), {z * 0.15, z * 0.18, z * 0.14}, skin, {.rows = 7, .cols = 12});
}

void lights(Kit& k) {
  static constexpr const char* BULBS[] = {"red", "gold", "green", "blue"};
  const Plan& q = planOf(k.traits);
  const double R = q.R, v = q.form == FLOAT ? 0.7 : 0.8, sag = 0.12 * R;
  const int n = 12, N = k.n(96);
  const auto at = [&](double f) { const double u = mod(f * n, 1); return hull(q, f * TAU, v, 0.02 * R + 0.025 * R * sin(PI * u)).add({0, -sag * sin(PI * u), 0}); };
  const auto skin = [&](double f) { return hullSkin(k, q, f * TAU, v + 0.05); };
  sweep(k.sink("cable"), filled(N, [&](int i) { return at(double(i) / N); }), 0.011 * R, [&](const Vec3&, double f) { return skin(f); }, {.closed = true, .cols = 6});
  for (int i = 0; i < n; i++) k.bead("cap", at(double(i) / n), 0.024 * R, skin(double(i) / n), {.rows = 5, .cols = 7});
  for (int i = 0; i < n * 2; i++) {
    const double f = (i / 2 + (i % 2 ? 0.7 : 0.3)) / n;
    const Skin s = skin(f);
    const Mat4 d = shift(seat(q, f * TAU, v).setPosition(at(f)), 0, 0, 0.012 * R, 0, 0, i % 2 ? 7 : -7);
    lathe(k.sink("cap"), sized(R, {{0.026, -0.055}, {0.03, -0.012}, {0.02, 0.012}, {0, 0.016}}), d, s, {.cols = 8});
    lathe(k.sink(BULBS[i % 4]), sized(R, {{0, -0.165}, {0.02, -0.15}, {0.041, -0.105}, {0.036, -0.068}, {0.022, -0.045}}), d, s, {.cols = 10});
  }
  // its end, with the plug, trails behind
  const Skin s = skin(0.5);
  const Vec3 e = at(0.5), end = e.clone().add({0.02 * R, -0.5 * R, -0.06 * R});
  k.cord("cable", {e, e.clone().add({0.02 * R, -0.16 * R, -0.05 * R}), e.clone().add({-0.03 * R, -0.34 * R, -0.08 * R}), end}, 0.011 * R, s, {.cols = 6});
  const Mat4 m = Mat4().setPosition(end);
  lathe(k.sink("cap"), sized(R, {{0, -0.11}, {0.05, -0.11}, {0.056, -0.09}, {0.05, -0.02}, {0.022, 0.01}, {0.016, 0.05}, {0, 0.05}}), m, s, {.cols = 10});
  for (const int g : {1, -1}) box(k.sink("pin"), shift(m, g * 0.024 * R, -0.14 * R, 0), {0.012 * R, 0.07 * R, 0.022 * R}, s);
}
void lampshade(Kit& k) {
  const Plan& q = planOf(k.traits);
  const double R = q.R, v0 = 0.3, v1 = q.form == FLOAT ? 0.86 : 0.94;
  const int ribs = 12, N = k.n(ribs * 6), rows = 8;
  const auto at = [&](double a, double v, double off = 0) {
    const double pane = abs(sin((a * ribs) / 2)), low = smoothstep(0.7, 1, (v - v0) / (v1 - v0));
    return hull(q, a, v, (0.045 + off) * R + 0.02 * R * (1 - pane) + 0.05 * R * low).add({0, -0.05 * R * pane * low, 0});
  };
  for (const double f : {0.0, -0.02}) {
    Floats P((rows + 1) * N * 3), H(P.size());
    List<Skin> skins;
    for (int i = 0; i <= rows; i++) for (int j = 0; j < N; j++) {
      const double a = (double(j) / N) * TAU, v = lerp(v0, v1, double(i) / rows);
      const Vec3 p = at(a, v, f), o = at(a, v, f + 0.1).sub(p).multiplyScalar(f ? -1 : 1);
      const int e = (i * N + j) * 3;
      p.toArray(P, e);
      Vec3(o.x, o.y + 1e-5, o.z).toArray(H, e);
      skins.push_back(hullSkin(k, q, a, v));
    }
    addGrid(k.sink("shade"), rows + 1, N, P, [&](int i, int j) -> const Skin& { return skins[i * N + j]; }, {.closed = true, .hint = &H});
  }
  const auto hem = [&](double v, double r, std::string_view channel, double off = 0) {
    sweep(k.sink(channel), filled(N, [&](int j) { return at((double(j) / N) * TAU, v, off); }), r * R, [&](const Vec3&, double f) { return hullSkin(k, q, f * TAU, v); }, {.closed = true, .cols = 6});
  };
  hem(v0, 0.026, "braid");
  hem(v0 + 0.05, 0.012, "tassel", 0.008);
  hem(v1, 0.028, "braid");
  hem(v1 - 0.05, 0.012, "tassel", 0.008);
  // the wires under the cloth, sewn over with braid
  for (int i = 0; i < ribs; i++) {
    const double a = (double(i) / ribs) * TAU;
    sweep(k.sink("braid"), filled(9, [&](int j) { return at(a, lerp(v0, v1, j / 8.0), 0.006); }), 0.012 * R, [&](const Vec3&, double f) { return hullSkin(k, q, a, lerp(v0, v1, f)); }, {.cols = 5});
  }
  for (int i = 0; i < ribs * 2; i++) {
    const double a = ((i + 0.5) / (ribs * 2)) * TAU, z = R * (i % 2 ? 0.8 : 1);
    const Mat4 m = Mat4().setPosition(at(a, v1));
    const Skin s = hullSkin(k, q, a, v1);
    k.bead("braid", at3(m, 0, -0.045 * R, 0), 0.024 * R, s, {.rows = 5, .cols = 7});
    lathe(k.sink("tassel"), sized(z, {{0, -0.2}, {0.032, -0.2}, {0.028, -0.13}, {0.02, -0.085}, {0.024, -0.07}, {0.012, -0.05}, {0, -0.05}}), m, s, {.cols = 9, .warp = [](Vec3& p, double w, int j) { if (j < 3) p.multiplyScalar(1 + (j < 2 ? 0.07 : 0.03) * sin(w * 4)); }});
  }
  // the chain that turns it on
  const Skin s = hullSkin(k, q, 0.3, v1);
  const Vec3 p = at(0.3, v1, -0.05);
  const int n = 11;
  const auto link = [&](int i) { return p.clone().add({0, -(0.03 + i * 0.034) * R, 0}); };
  for (int i = 0; i < n; i++) k.bead("brass", link(i), 0.014 * R, s, {.rows = 4, .cols = 6});
  lathe(k.sink("brass"), sized(R, {{0, -0.1}, {0.03, -0.09}, {0.036, -0.06}, {0.014, 0}, {0, 0.005}}), Mat4().setPosition(link(n)), s, {.cols = 10});
}
void crown(Kit& k) {
  const Anchor& a = k.need("hat");
  const double R = a.r * 0.82;
  const Skin s = k.on(a.bone);
  const Mat4 m = k.stand("hat", {.up = -R * 0.06});
  lathe(k.sink("band"), sized(R, {{0.96, -0.1}, {1.04, -0.08}, {1.07, 0}, {1.05, 0.2}, {0.98, 0.22}, {0.95, 0.1}, {0.96, -0.1}}), m, s, {.cols = k.n(34)});
  hoop(k, "band", m, R * 1.06, R * 0.2, R * 0.035, s, 34);
  hoop(k, "band", m, R * 1.07, R * -0.05, R * 0.035, s, 34);
  for (int i = 0; i < 7; i++) {
    const double w = (i / 7.0) * 360, big = i == 0 ? 1.22 : 1;
    shell(k, i % 2 ? "pale" : "shell", shift(shift(m, 0, R * 0.17, 0, 0, w), 0, 0, R * 1.0, 9), R * 0.62 * big, s);
    k.bead("pearl", at3(shift(m, 0, R * 0.08, 0, 0, w), 0, 0, R * 1.1), R * 0.085, s, {.rows = 6, .cols = 9});
    const Mat4 g = shift(m, 0, R * 0.3, 0, 0, w + 180.0 / 7);
    k.spike("band", {at3(g, 0, -R * 0.1, R * 1.03), at3(g, 0, R * 0.12, R * 1.08), at3(g, 0, R * 0.3, R * 1.14)}, R * 0.035, s, {.tip = 0.6, .cols = 6});
    k.bead("pearl", at3(g, 0, R * 0.36, R * 1.16), R * 0.1, s, {.rows = 6, .cols = 9});
  }
}
void silkBow(Kit& k) {
  const Plan& q = planOf(k.traits);
  const double v = q.form == FLOAT ? 0.55 : q.form == BOX ? 0.95 : 0.97;
  bow(k, "silk", "trim", shift(seat(q, 0, v), 0, 0, 0.05 * q.R, q.form == FLOAT ? -14 : -4), q.R * (q.form == BOX ? 0.42 : 0.27), hullSkin(k, q, 0, v));
}
void charms(Kit& k) {
  const TentSkel& s = skelOf(k);
  const Plan& q = planOf(k.traits);
  const bool boxy = q.form == BOX;
  const double z = clamp(q.R, 0.16, 0.34);
  const List<const ArmInfo*> all = armsOf(k, "arm");
  for (int i = 0; i < int(all.size()); i++) {
    const ArmInfo& a = *all[i];
    const double end = boxy ? 0.9 : 0.62 + 0.3 * hash(i * 1.7);
    const auto skin = [&](double f) { return s.skinOf(a, f); };
    if (!boxy) k.cord("ribbon", filled(13, [&](int j) { return s.place(a, (j / 12.0) * end).p; }), 0.012 * z, SkinAt([&](const Vec3& p) { return skin(clamp(p.distanceTo(a.joint[0]) / a.long_, 0, 1)); }), {.cols = 5});
    for (int j = 0; j < 3; j++) {
      const double f = std::array{0.42, 0.5, 0.58}[j];
      k.bead(j == 1 ? "bell" : "glass", s.place(a, f * end).p, z * (j == 1 ? 0.05 : 0.065) * (boxy ? 1.5 : 1), skin(f * end), {.rows = 6, .cols = 9});
    }
    const tentacled::Place c = s.place(a, end);
    const Vec3 y = c.d.clone().negate(), out = c.u.clone().addScaledVector(y, -c.u.dot(y)).normalize();
    const Mat4 m = Mat4().makeBasis(Vec3().crossVectors(y, out), y, out).setPosition(c.p);
    const Skin g = skin(end);
    if (i % 3 == 0) shell(k, "shell", shift(m, 0, 0, 0, 180, 180), z * 0.27, g);
    else if (i % 3 == 1) {
      lathe(k.sink("bell"), sized(z, {{0.128, -0.235}, {0.135, -0.22}, {0.1, -0.16}, {0.085, -0.07}, {0.05, -0.025}, {0, -0.015}}), m, g, {.cols = k.n(18)});
      lathe(k.sink("bell"), sized(z, {{0, -0.05}, {0.075, -0.08}, {0.09, -0.16}, {0.128, -0.235}}), m, g, {.cols = k.n(18)});
      k.bead("glass", at3(m, 0, -0.235 * z, 0), 0.04 * z, g, {.rows = 5, .cols = 8});
      hoop(k, "bell", shift(m, 0, 0.012 * z, 0, 90), 0.03 * z, 0, 0.011 * z, g, 12);
    } else for (const auto& [e, r] : {V2{0.02, 0.07}, V2{0.13, 0.095}, V2{0.27, 0.075}}) k.bead("glass", at3(m, 0, -e * z, 0), {r * z, r * z * 0.85, r * z * 0.6}, g, {.rows = 6, .cols = 10, .turn = {0, e * 400, 20}});
  }
}
void handle(Kit& k) {
  const Plan& q = planOf(k.traits);
  const bool sails = q.form == FLOAT;
  const double R = q.R, z = clamp(R, 0.18, 0.34), top = sails ? q.y - 0.1 * R : q.rim + 0.3 * q.H, h = 0.17 * z, low = h + 0.05 * z, r = 0.052 * z;
  const Skin s = k.on("Body");
  k.cord("wood", {{0, top, 0}, {0, lerp(top, low, 0.5), 0}, {0, low + 0.12 * z, 0}, {0, low, 0}, {0, low - 0.75 * h, 0.3 * h}, {0, low - h, h}, {0, low - 0.75 * h, 1.7 * h}, {0, low, 2 * h}, {0, low + 0.4 * h, 2.04 * h}}, r, s, {.cols = 9});
  k.bead("brass", {0, low + 0.42 * h, 2.04 * h}, r * 1.25, s, {.rows = 6, .cols = 10});
  for (const double y : {low + 0.16 * z, low + 0.3 * z}) lathe(k.sink("brass"), sized(r, z, {{1.05, -0.05}, {1.3, -0.03}, {1.3, 0.03}, {1.05, 0.05}}), Mat4().setPosition(0, y, 0), s, {.cols = 12});
  // a loop of ribbon to hang it up by, and the tip that comes out on top
  const double t = low + 0.3 * z;
  k.cord("tie", {{0, t, r}, {0.05 * z, t - 0.12 * z, r + 0.05 * z}, {0.03 * z, t - 0.3 * z, r + 0.06 * z}, {-0.03 * z, t - 0.3 * z, r + 0.06 * z}, {-0.05 * z, t - 0.12 * z, r + 0.05 * z}, {0, t, r}}, Girth(0.022 * z, 0.007 * z), s, {.cols = 6});
  if (sails) return;
  lathe(k.sink("brass"), sized(r, z, {{1.9, -0.06}, {2, 0}, {1.2, 0.05}, {0.9, 0.12}, {0.75, 0.42}, {0, 0.46}}), Mat4().setPosition(0, q.rim + q.H, 0), k.on("Crown"), {.cols = 12});
}

List<WearDef> wardrobe() {
  return {
    {
      .id = "jellyfish-lights", .label = "Fairy lights", .about = "Twelve hooks, twenty-four bulbs, and a plug it has never found a hole for.", .slot = "back",
      .channels = {{"cable", {"plastic", "#2f4a3a"}}, {"cap", {"plastic", "#24332c"}}, {"red", {"glow", "#ff6a5c"}}, {"gold", {"glow", "#ffd25c"}}, {"green", {"glow", "#7df08a"}}, {"blue", {"glow", "#6cc4ff"}}, {"pin", {"metal", "#c9ced6"}}}, .build = lights,
    },
    {
      .id = "jellyfish-lampshade", .label = "Lampshade", .about = "From a parlour that sank. It has kept the tassels and the chain that turns it on.", .slot = "back",
      .channels = {{"shade", {"cloth", "#d8a24a"}}, {"braid", {"cloth", "#8a3b2e"}}, {"tassel", {"cloth", "#f0dca8"}}, {"brass", {"metal", "#c9a24a"}}}, .build = lampshade,
    },
    {
      .id = "jellyfish-crown", .label = "Crown of shells", .about = "Seven scallops, seven pearls. Queen of everything between here and the buoy.", .slot = "head",
      .channels = {{"band", {"metal", "#d9b04a"}}, {"shell", {"plastic", "#f2b8a6"}}, {"pale", {"plastic", "#fbe9d2"}}, {"pearl", {"plastic", "#f4f1ec"}}}, .for_ = {"jellyfish", "octopus", "starfish"}, .build = crown,
    },
    {
      .id = "jellyfish-bow", .label = "Silk bow", .about = "So that everybody knows which side is the front.", .slot = "face",
      .channels = {{"silk", {"cloth", "#d8486a"}}, {"trim", {"cloth", "#ffe3ea"}}}, .build = silkBow,
    },
    {
      .id = "jellyfish-charms", .label = "Wind chimes", .about = "Shells, bells and sea glass on ribbons. You hear it coming, which is only fair.", .slot = "feet",
      .channels = {{"ribbon", {"cloth", "#f0e2c0"}}, {"shell", {"plastic", "#f2b8a6"}}, {"bell", {"metal", "#d9b04a"}}, {"glass", {"plastic", "#6cc0b0"}}}, .build = charms,
    },
    {
      .id = "jellyfish-handle", .label = "Umbrella handle", .about = "A stick up the middle, a hook at the end of it, and nobody on the beach looks twice.", .slot = "tail",
      .channels = {{"wood", {"leather", "#9a5a30"}}, {"brass", {"metal", "#d9b04a"}}, {"tie", {"cloth", "#c8473c"}}}, .build = handle,
    },
  };
}

SpeciesDef jellyfish() {
  return {
    .id = "jellyfish",
    .label = "Jellyfish",
    .about = "A bell of nothing much, lit from inside: moon jelly, lion's mane, sea nettle, box jelly, the upside-down one, crystal and man-of-war.",
    .group = "water",
    .plan = "tentacled",
    .scale = 0.8,
    .sliders = {
      {"bell", {"Width of the bell", 0.6, 1.6}},
      {"dome", {"Height of the bell", 0.45, 1.7}},
      {"threads", {"Length of the threads", 0.3, 1.8}},
      {"mane", {"How many threads", 0.34, 3}},
      {"stout", {"Thickness of the threads", 0.6, 2}},
      {"lips", {"Length of its frills", 0.3, 1.9}},
      {"frill", {"Width of its frills", 0.4, 2.2}},
      {"hearts", {"Rings in its middle", 0.4, 1.4}},
      {"crest", {"Height of the sail", 0.4, 1.8}},
    },
    .options = {
      {"form", {"Kind", {"bell", "box", "float"}}},
      {"rim", {"Edge of the bell", {"smooth", "scalloped", "cleft"}}},
      {"threads", {"Threads", {"straight", "coiled"}}},
      {"home", {"At home", {"adrift", "garden"}}},
      {"light", {"Lights", {"none", "glow"}}},
      {"face", {"Face", {"none", "friendly"}}},
    },
    .patterns = {"plain", "striped", "rayed", "spotted", "veined", "ringed"},
    .shapedBy = {"pattern"},
    .colors = {{"skin", "#e8b7d8"}, {"dark", "#b06aa8"}, {"pale", "#fbeaf6"}, {"lips", "#f0cfe6"}, {"bell", "#bcd8f2"}, {"mark", "#e9f3ff"}, {"thread", "#dfe9fb"}, {"heart", "#f08fd0"}, {"glow", "#8ff0ff"}, {"eyes", "#3a4a7a"}},
    .breeds = {
      {"moon", {
        .label = "Moon jelly", .about = "A saucer of moonlight with four rings in it and a short fringe.",
        .body = {{"bell", 1.08}, {"dome", 0.66}, {"threads", 0.36}, {"mane", 2.4}, {"stout", 0.6}, {"lips", 0.72}, {"frill", 1.05}}, .options = {{"rim", "scalloped"}},
      }},
      {"lionsmane", {
        .label = "Lion's mane", .about = "A rug of fire: more hair than anything on land.", .size = 2.6,
        .body = {{"bell", 1.3}, {"dome", 0.68}, {"threads", 1.35}, {"mane", 3}, {"stout", 1.2}, {"lips", 1.2}, {"frill", 1.9}}, .options = {{"rim", "cleft"}}, .pattern = "rayed",
        .colors = {{"skin", "#c4482c"}, {"dark", "#8e2a22"}, {"pale", "#f0a05c"}, {"lips", "#d96a3a"}, {"bell", "#e8925a"}, {"mark", "#a83426"}, {"thread", "#e08a4c"}, {"heart", "#ffb35c"}},
      }},
      {"nettle", {
        .label = "Sea nettle", .about = "Gold with sixteen stripes, and frills as long as a train.", .size = 1.2,
        .body = {{"dome", 1.05}, {"threads", 1.35}, {"mane", 1}, {"stout", 1.15}, {"lips", 1.75}, {"frill", 1.25}}, .options = {{"rim", "scalloped"}}, .pattern = "striped",
        .colors = {{"skin", "#e0913a"}, {"dark", "#a8501f"}, {"pale", "#ffe0a0"}, {"lips", "#fbe3bd"}, {"bell", "#f0b85a"}, {"mark", "#9c3f22"}, {"thread", "#8e2f24"}, {"heart", "#ffc766"}},
      }},
      {"box", {
        .label = "Box jelly", .about = "Four corners, four paddles, four eyes on each side of the question. Keep your distance.", .size = 0.8,
        .body = {{"threads", 1.4}, {"stout", 1}, {"hearts", 0.8}}, .options = {{"form", "box"}},
        .colors = {{"skin", "#a9c6e8"}, {"dark", "#5f7fc0"}, {"pale", "#eef6ff"}, {"lips", "#cfe0f5"}, {"bell", "#a8d4ec"}, {"mark", "#dff2ff"}, {"thread", "#b9a6e0"}, {"heart", "#ffd98a"}},
      }},
      {"upsidedown", {
        .label = "Upside-down jelly", .about = "It lies on its back and lets a garden grow on its arms.", .size = 0.7,
        .body = {{"bell", 1.15}, {"dome", 0.5}, {"threads", 0.34}, {"mane", 1.34}, {"stout", 1.3}, {"lips", 0.85}, {"frill", 2}}, .options = {{"home", "garden"}, {"rim", "scalloped"}}, .pattern = "spotted",
        .colors = {{"skin", "#6f8a4e"}, {"dark", "#4a5f38"}, {"pale", "#e8f0c0"}, {"lips", "#7fa05a"}, {"bell", "#c9b98a"}, {"mark", "#f4ecd0"}, {"thread", "#5fa0a0"}, {"heart", "#d8e08a"}},
      }},
      {"crystal", {
        .label = "Crystal jelly", .about = "Clear as a glass and hardly there, until somebody turns off the light.", .size = 0.7,
        .body = {{"bell", 0.95}, {"dome", 1.1}, {"threads", 0.7}, {"mane", 1.67}, {"stout", 0.65}, {"lips", 1.02}, {"frill", 0.5}, {"hearts", 0.6}}, .options = {{"light", "glow"}}, .pattern = "veined",
        .colors = {{"skin", "#cfeee8"}, {"dark", "#8fd0c8"}, {"pale", "#ffffff"}, {"lips", "#e4fbf6"}, {"bell", "#d8f2f4"}, {"mark", "#f2ffff"}, {"thread", "#d4f4f0"}, {"heart", "#b8fff0"}, {"glow", "#6effc8"}},
      }},
      {"manofwar", {
        .label = "Man-of-war", .about = "A purple sail with a mile of trouble under it. Not one animal but a crew.", .size = 1.1,
        .body = {{"bell", 1.05}, {"threads", 1.45}, {"mane", 1}, {"stout", 1.3}}, .options = {{"form", "float"}, {"threads", "coiled"}},
        .colors = {{"skin", "#5a54c0"}, {"dark", "#3a2f8a"}, {"pale", "#c08fe0"}, {"lips", "#8f6fd8"}, {"bell", "#b9a4ec"}, {"mark", "#f07fc4"}, {"thread", "#4f7fe0"}, {"heart", "#ff9ad8"}},
      }},
    },
    .skeleton = skeleton,
    .lidShut = 104,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = {
      {"bell", {"glass", "bell", 0.27}}, {"mark", {"glass", "mark", 0.8}}, {"heart", {"glow", "heart"}}, {"lamp", {"glow", "glow"}}, {"gaze", {"skin", "#241d33"}},
      {"thread", {.kind = "skin", .color = "thread", .ink = false}}, {"frill", {.kind = "skin", .color = "lips", .ink = false}}, {"bubble", {"glass", "#e6f7ff", 0.35}},
    },
    .manner = {.tempo = 0.85},
    .gaits = {
      {"amble", {.time = 3.2, .stride = 0.55, .down = 1}},
      {"scurry", {.time = 2, .stride = 0.9, .down = 1}},
      {"tiptoe", {.time = 4.4, .stride = 0.35, .down = 1}},
      {"pulse", {.time = 3, .stride = 0.8}},
      {"jet", {.time = 1.9, .stride = 1.2}},
    },
    .clips = clips(),
    .wear = wardrobe(),
    .bare = {"neck", "body"},
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_jellyfish() {
  bring_animals_clips_tentacled();
  animals::registerSpecies(animals::jellyfish());
}
}  // namespace fx
