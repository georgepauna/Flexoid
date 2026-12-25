#include "octopus.h"

#include "../clips/tentacled.h"
#include "../keep.h"
#include "../wear.h"

namespace fx::animals::octopus {

namespace {

using namespace tentacled;
using namespace tentacled_clips;

/** An octopus up on its arms; and its kin that hang in the water with their arms ahead. */
enum Form { OCTOPUS, SQUID, CUTTLEFISH, NAUTILUS };
Form formOf(const Rec<Str>& options) {
  const Str* said = options.find("form");
  return !said ? OCTOPUS : *said == "squid" ? SQUID : *said == "cuttlefish" ? CUTTLEFISH : *said == "nautilus" ? NAUTILUS : OCTOPUS;
}
/** A piece of the mantle: its middle, and how wide it is there. */
struct Lobe { V3 p; double r; };
/** The mantle's middle line, a sack that leans back and hangs over: how high, how far ahead, how wide; from its neck to its end. */
constexpr int LOBES = 6;
constexpr V3 SACK[LOBES] = {{0.42, 0.0, 0.112}, {0.52, -0.045, 0.158}, {0.635, -0.125, 0.208}, {0.745, -0.225, 0.214}, {0.815, -0.325, 0.168}, {0.845, -0.405, 0.086}};
/** The measures everything goes by. */
struct Plan {
  Form form;
  double h, y, eye, long_, R, sack, stout, web, clubs, fins, ears;

  /** An octopus' head and mantle: a place given about its middle as it is drawn, bigger or smaller with the head. */
  V3 on(double x, double u, double z) const { return {x * h, y + (u - 0.27) * h, z * h}; }
  Lobe lobe(int i) const {
    const auto& [u, z, r] = SACK[i];
    const double u0 = SACK[0][0], z0 = SACK[0][1];
    return {on(0, u0 + (u - u0) * sack, z0 + (z - z0) * sack), r * h * (0.8 + 0.2 * sack) * (i ? stout : 1)};
  }
  /** The left eye. */
  V3 eyeAt() const {
    switch (form) {
      case SQUID: return {0.07 * h, y + 0.008, 0.11};
      case CUTTLEFISH: return {0.084 * h, y + 0.032, 0.11};
      case NAUTILUS: return {0.1 * h, y + 0.04 * h, 0.15 * h};
      default: {
        const V3 p = on(0.098, 0.492, 0.062);
        return {p[0] + (eye - 0.058 * h) * 0.5, p[1] + (eye - 0.058 * h) * 0.5, p[2]};
      }
    }
  }
};
const Plan& planOf(const Traits& t) {
  return t.kept.get<Plan>([&] {
    const auto& b = t.body;
    const Form form = formOf(t.options);
    const double h = b["head"] * (1 + 0.08 * t.toon);
    return Plan{
      .form = form, .h = h, .y = form == OCTOPUS ? 0.27 * b["tall"] : form == SQUID ? 0.128 : form == CUTTLEFISH ? 0.125 : 0.153 * h,
      .eye = (form == OCTOPUS ? 0.058 : 0.056) * b["eyes"] * h, .long_ = b["arms"], .R = b["stout"], .sack = b["mantle"],
      .stout = b["stoutness"], .web = b["web"], .clubs = b["clubs"], .fins = b["fins"], .ears = b["ears"],
    };
  });
}

/** The edge of a cuttlefish's back: `v` 0 at its neck to 1 at the end of its tail, the left side. */
RingPoint rimOf(const Plan& q, double v, double out = 0) {
  const double L = 0.56 * q.sack, w = 0.168 * q.stout, z0 = -L * 0.28;
  // (half an egg: from beside the neck round to the point of the tail)
  const double g = lerp(0.42, PI, v);
  const Vec3 n = Vec3(sin(g) / w, 0, cos(g) / (L * 0.7)).normalize();
  return {Vec3(w * pow(max(0.0, sin(g)), 0.78), q.y - 0.008, z0 + cos(g) * (g < PI / 2 ? L * 0.36 : L * 0.74)).addScaledVector(n, out), n};
}
constexpr double SPIRAL = 0.175, DOOR = -1.05;
/** The middle of a nautilus' shell, and how far out its last whorl goes. */
struct House { double y, z, R; };
House house(const Plan& q) { return {q.y + 0.215 * q.h, -0.15 * q.h, 0.41 * q.h}; }
/** The tube it is, which winds round and grows as it goes: `v` 1 at its door. */
struct Whorl { Vec3 p; V2 r; };
Whorl whorl(const Plan& q, double v) {
  const House o = house(q);
  const double a = (1 - v) * 2.3 * TAU, R = o.R * exp(-SPIRAL * a), way = DOOR - a;
  return {Vec3(0, o.y + sin(way) * R * 0.6, o.z + cos(way) * R * 0.6), {R * 0.44, R * 0.5}};
}

// ---- what only some of them have --------------------------------------------------------------------------------------------------------------------
/** The ears of a dumbo: flat fins that beat. */
void flap(Moment& m) {
  const auto& [at, much, back] = m.fins;
  const double b = wave(at), l = wave(at - 0.18);
  for (const int s : {1, -1}) {
    const Str side = s > 0 ? "Left" : "Right";
    m.p.turn(side + "Ear", 10 * much * wave(at + 0.25), 26 * back * s, (6 + 34 * much * b) * s).turn(side + "Ear2", 0, 10 * back * s, 30 * much * l * s);
  }
}
void fins(Moment& m) {
  const auto& [at, much, back] = m.fins;
  for (const int s : {1, -1}) {
    const Str side = s > 0 ? "Left" : "Right";
    m.p.turn(side + "Fin", 9 * much * wave(at + 0.25), 0, (24 * much * wave(at) - 6 * max(0.0, back)) * s).turn(side + "Fin2", 0, 0, (26 * much * wave(at - 0.2) - 34 * max(0.0, back)) * s);
  }
}
/** The hem of a cuttlefish: a wave runs along it from its head to its tail. */
void skirts(Moment& m) {
  const auto& [at, much, back] = m.fins;
  for (const int s : {1, -1}) for (int i = 1; i <= 4; i++) m.p.turn((s > 0 ? "LeftSkirt" : "RightSkirt") + std::to_string(i), 0, 0, (30 * much * wave(at - i * 0.27) - 22 * back) * s);
}
/** Where along its edge the bones of that hem are. */
constexpr double SKIRTS[] = {0.08, 0.34, 0.62, 0.92};

// ---- its bones -------------------------------------------------------------------------------------------------------------------------------------
Skel standing(const Plan& q) {
  const double y = q.y, h = q.h, long_ = q.long_, R = q.R;
  const bool ears = q.ears > 0.05;
  TentStyle style = STANDING();
  style.low = 0.47 * y, style.hover = 0.55, style.arch = 34, style.land = 40, style.curl = 215, style.wind = 30;
  style.lumps = {{"Body", {0, y - 0.03, 0}, 0.1 * h}, {"Mantle", q.lobe(1).p, q.lobe(1).r * 0.97}, {"Mantle2", q.lobe(3).p, q.lobe(3).r * 0.97}, {"Mantle2", q.lobe(4).p, q.lobe(4).r * 0.97}};
  style.last = nullptr;
  if (ears) style.last = flap;
  Skel s = tentacled::tentacled({.body = {0, y, 0}, .style = style});
  s.bone("Head", "Body", q.on(0, 0.37, 0.02)).bone("Mantle", "Body", q.on(0, 0.45, -0.02)).bone("Mantle2", "Mantle", q.lobe(2).p).bone("Siphon", "Body", q.on(0.09, 0.36, -0.03));
  if (ears) {
    const Lobe m = q.lobe(1);
    const double l = q.ears * h;
    s.pair("Ear", "Mantle", {m.r * 0.8, m.p[1] + 0.07 * h, m.p[2] - 0.02 * h}).pair("Ear2", "Ear", {m.r * 0.8 + 0.13 * l, m.p[1] + 0.07 * h + 0.045 * l, m.p[2] - 0.03 * h});
  }
  const auto wide = [&](double f) { return 0.074 * R * (0.15 + 0.85 * pow(1 - f, 1.1)); };
  const auto lay = [&](double f) { return wide(f) * 0.92 + 0.004; };
  const List<double> ways = ring(8);
  for (int i = 0; i < 8; i++) {
    // a little longer or shorter each, and lying in bends of its own
    const double l = 0.92 * long_ * (0.93 + 0.14 * hash(i * 7.3 + 2)), ph = hash(i * 3.1), rise = y - 0.04, out = min(1.1, 0.75 + 0.25 * long_) * max(1.0, 0.55 + 0.45 * h);
    List<V2> pts{{0.045 * out, rise}, {0.13 * out, rise + 0.018}, {0.22 * out, rise * 0.88}, {0.31 * out, rise * 0.55}, {0.39 * out, max(lay(0.42), rise * 0.26)}};
    for (const double f : {0.52, 0.64, 0.76, 0.88, 1.0}) pts.push_back({0.39 * out + (f - 0.4) * l * 1.02, lay(f)});
    arm(s, {
      .way = ways[i], .line = spoke(ways[i], pts, {.bow = [&](double f) { return 0.06 * l * sin(TAU * (0.8 * f + ph)) * smoothstep(0.35, 0.75, f); }}), .n = 8,
      .girth = [&](double f) { const double w = wide(f); return Radius(w, w * 0.94, w * 0.86); }, .taper = 0.42, .foot = 0.48,
    });
  }
  return s;
}
/** A squid or a cuttlefish: level, the mantle behind, eight arms round the mouth and two long ones between them. */
Skel swimming(const Plan& q) {
  const double y = q.y, h = q.h, long_ = q.long_, R = q.R;
  const bool squid = q.form == SQUID;
  const double L = (squid ? 0.8 : 0.56) * q.sack;
  TentStyle style = LEVEL();
  style.low = y * 1.04, style.hover = 0.42, style.arch = 0, style.land = 0, style.curl = 60, style.wind = 0;
  style.lumps = {{"Body", {0, y, 0}, y * 0.7}, {"Mantle", {0, y, -L * 0.35}, y * 0.85}, {"Mantle2", {0, y, -L * 0.7}, y * 0.5}, {"Head", {0, y, 0.12}, 0.07}, {"Siphon", {0, y - 0.085, 0.08}, 0.028}};
  style.last = squid ? fins : skirts;
  Skel s = tentacled::tentacled({.body = {0, y, 0}, .crown = AHEAD, .style = style});
  s.bone("Head", "Body", {0, y, 0.05}).bone("Mantle", "Body", {0, y, -0.03}).bone("Mantle2", "Mantle", {0, y, -L * 0.52}).bone("Siphon", "Body", {0, y - 0.07, 0.03});
  if (squid) s.pair("Fin", "Mantle2", {0.045, y, -L * 0.74}).pair("Fin2", "Fin", {0.045 + 0.1 * q.fins, y, -L * 0.77});
  else for (int i = 0; i < 4; i++) s.pair("Skirt" + std::to_string(i + 1), SKIRTS[i] > 0.5 ? "Mantle2" : "Mantle", rimOf(q, SKIRTS[i]).p.toArray());
  const V3 c{0, y, squid ? 0.165 : 0.16};
  const double l8 = (squid ? 0.42 : 0.3) * long_, r8 = (squid ? 0.031 : 0.034) * R;
  const List<double> ways = ring(8);
  for (int i = 0; i < 8; i++) {
    const double way = ways[i], l = l8 * (0.92 + 0.16 * hash(i * 5.1)), low = abs(way) > 90 ? 0.75 : 1, o = (squid ? 1 : 0.95) * low;
    arm(s, {
      .way = way, .line = spoke(way, {{0.04 * h, 0.02}, {0.062 * o, -0.05}, {0.1 * o, -0.17 * long_}, {0.115 * o, -0.32 * l / 0.42}, {0.105 * o, -l}}, {.crown = AHEAD, .at = c}), .n = squid ? 5 : 4,
      .girth = [&](double f) { const double w = r8 * (0.2 + 0.8 * pow(1 - f, 0.9)); return squid ? Radius(w) : Radius(w * 1.2, w * 0.8); }, .on = "Head", .taper = 0.6, .foot = 0.5,
    });
  }
  for (const double way : {90.0, -90.0}) {
    const double l = (squid ? 0.98 : 0.58) * long_ * q.clubs, r = 0.016 * R;
    const auto girth = [&](double f) {
      const double w = r * (1 - 0.15 * f) + 0.021 * pow(max(0.0, sin(PI * clamp((f - 0.72) / 0.29, 0, 1))), 0.7);
      return f > 0.72 ? Radius(w, w * 0.6) : Radius(w);
    };
    arm(s, {
      .way = way, .line = spoke(way, {{0.046, 0.02}, {0.08, -0.06}, {0.135, -0.2 * l}, {0.15, -0.45 * l}, {0.13, -0.75 * l}, {0.12, -l}}, {.bow = [](double f) { return 0.03 * sin(TAU * f) * f; }, .crown = AHEAD, .at = c}),
      .n = squid ? 8 : 6, .girth = girth, .on = "Head", .kind = "club", .taper = 0.6, .foot = 0.6,
    });
  }
  return s;
}
/** In its shell: the hood at its door, and many short arms under it. */
Skel housed(const Plan& q) {
  const double y = q.y, h = q.h;
  TentStyle style = LEVEL();
  style.low = y, style.hover = 0.4, style.arch = 0, style.land = 0, style.curl = 80, style.wind = 0;
  style.lumps.clear();
  for (const double v : {0.72, 0.79, 0.86, 0.93, 1.0}) { const Whorl w = whorl(q, v); style.lumps.push_back({"Body", w.p.toArray(), w.r[0]}); }
  style.lumps.push_back({"Siphon", {0, y - 0.125 * h, 0.22 * h}, 0.036 * h});
  Skel s = tentacled::tentacled({.body = {0, y, 0}, .crown = AHEAD, .style = style});
  s.bone("Head", "Body", {0, y, 0.05 * h}).bone("Mantle", "Body", {0, y, 0}).bone("Siphon", "Head", {0, y - 0.09 * h, 0.12 * h});
  // two rings of them, the inner ones between the outer ones
  const V3 c{0, y - 0.03 * h, 0.19 * h};
  const List<double> ways = ring(15, 12);
  for (int i = 0; i < 15; i++) {
    const double l = (i % 2 ? 0.27 : 0.2) * q.long_ * h, o = i % 2 ? 0.7 : 1, w = 0.016 * q.R * h;
    arm(s, {
      .way = ways[i], .line = spoke(ways[i], {{0.05 * o * h, 0.03}, {0.062 * o * h, -0.02}, {0.085 * o * h, -0.45 * l}, {0.1 * o * h, -l}}, {.bow = [&](double f) { return 0.02 * sin(TAU * (f + hash(i))) * f; }, .crown = AHEAD, .at = c}),
      .n = 4, .girth = [&](double f) { return w * (0.42 + 0.58 * pow(1 - f, 0.8)); }, .on = "Head", .taper = 0.6, .foot = 0.6,
    });
  }
  return s;
}
Skel skeleton(const Traits& t) {
  const Plan& q = planOf(t);
  Skel s = q.form == OCTOPUS ? standing(q) : q.form == NAUTILUS ? housed(q) : swimming(q);
  s.pair("Eye", "Head", q.eyeAt()).pair("Lid", "Head", q.eyeAt());
  toss(s, {"Ball1", "Ball2", "Ball3", "Jar", "Cap", "Ink"});
  s.roles.head = "Head", s.roles.eye = "Eye", s.roles.lid = "Lid";
  return s;
}

// ---- its flesh -------------------------------------------------------------------------------------------------------------------------------------
void octopusFlesh(Kit& k, const Plan& q) {
  Flesh& f = k.flesh;
  const double h = q.h, eye = q.eye;
  const V3 e = q.eyeAt();
  // the hub the arms go out from, and the head on it
  f.ball({.part = "hub", .bone = "Body", .at = {0, q.y - 0.03, 0}, .r = {0.14 * h, 0.08, 0.14 * h}, .k = 0.06});
  f.tube({.part = "head", .bones = {"Body", "Head"}, .keys = {{q.on(0, 0.27, 0.0), 0.12 * h}, {q.on(0, 0.36, 0.015), {0.12 * h, 0.112 * h}}, {q.on(0, 0.45, 0.012), {0.126 * h, 0.108 * h}}}, .k = 0.05});
  f.both([&] { f.ball({.part = "brow", .bone = "Head", .at = {e[0] - eye * 0.26, e[1] + eye * 0.06, e[2] - eye * 0.3}, .r = {eye * 1.12, eye * 1.18, eye * 1.16}, .k = 0.035}); });
  f.tube({.part = "mantle", .bones = {"Head", "Mantle", "Mantle2"}, .keys = filled(LOBES, [&](int i) { const Lobe m = q.lobe(i); return TubeKey{m.p, {m.r, m.r * 0.93}}; }), .k = 0.05});
  // folds where the sack hangs on the neck
  const Lobe n = q.lobe(0), n1 = q.lobe(1);
  struct Fold { double v, w, deep; };
  for (const Fold& o : {Fold{0.35, 1.02, 0.006}, Fold{0.8, 1.0, 0.005}}) {
    const Vec3 c = v3(n.p).lerp(v3(n1.p), o.v);
    const double r = lerp(n.r, n1.r, o.v) * o.w * 1.02;
    f.crease(filled(9, [&](int i) {
      const double a = (i / 8.0) * 200 - 190;
      return V3{cos(a * 0.01745) * r, c.y + 0.5 * sin(a * 0.01745) * r * 0.4, c.z + sin(a * 0.01745) * r};
    }), 0.014, o.deep);
  }
  // (a limb: what goes round its neck goes round behind that)
  f.limb("siphon", 0.02, [&] {
    f.tube({.part = "siphon", .bones = {"Siphon"}, .keys = {{q.on(0.075, 0.365, -0.06), 0.036 * h}, {q.on(0.13, 0.352, -0.03), 0.034 * h}, {q.on(0.165, 0.337, 0.025), 0.027 * h}, {q.on(0.18, 0.33, 0.06), 0.035 * h}}, .k = 0.02});
  });
  f.dig({.cut = "siphon", .at = q.on(0.187, 0.327, 0.09), .r = {0.017 * h, 0.017 * h, 0.04 * h}});
  if (q.ears > 0.05) f.both([&] {
    f.limb("ear", 0.03, [&] {
      const V3 a = k.j("LeftEar"), g = k.j("LeftEar2"), d{g[0] - a[0], g[1] - a[1], g[2] - a[2]};
      const double l = q.ears * h;
      const auto p = [&](double v) { return V3{a[0] + d[0] * v, a[1] + d[1] * v + 0.02 * l * v * v, a[2] + d[2] * v}; };
      f.tube({.part = "ear", .bones = {"LeftEar", "LeftEar2"}, .keys = {{p(-0.3), {0.05 * l, 0.026}}, {p(0.3), {0.07 * l, 0.021}}, {p(1), {0.108 * l, 0.017}}, {p(1.7), {0.112 * l, 0.014}}, {p(2.2), {0.066 * l, 0.012}}}, .k = 0.02, .side = {0, 0.75, 0.66}});
    });
  });
  armFlesh(k, {.k = 0.05});
}
void nautilusFlesh(Kit& k, const Plan& q) {
  Flesh& f = k.flesh;
  const double y = q.y, h = q.h, eye = q.eye;
  const V3 e = q.eyeAt();
  f.tube({.part = "head", .bones = {"Head"}, .keys = {{{0, y - 0.01 * h, 0.0}, {0.13 * h, 0.13 * h}}, {{0, y, 0.09 * h}, {0.125 * h, 0.125 * h}}, {{0, y - 0.022 * h, 0.2 * h}, {0.092 * h, 0.085 * h}}}, .k = 0.03});
  // the hood: a leathery wedge that shuts the door
  f.tube({.part = "hood", .bones = {"Head"}, .keys = {{{0, y + 0.15 * h, 0.035 * h}, {0.128 * h, 0.05 * h}}, {{0, y + 0.115 * h, 0.14 * h}, {0.116 * h, 0.044 * h}}, {{0, y + 0.05 * h, 0.24 * h}, {0.07 * h, 0.03 * h}}}, .k = 0.012});
  f.both([&] { f.ball({.part = "brow", .bone = "Head", .at = {e[0] - eye * 0.42, e[1], e[2] - eye * 0.2}, .r = eye * 1.04, .k = 0.02}); });
  f.tube({.part = "siphon", .bones = {"Siphon"}, .keys = {{{0, y - 0.1 * h, 0.13 * h}, 0.036 * h}, {{0, y - 0.125 * h, 0.23 * h}, 0.03 * h}}, .k = 0.015});
  f.dig({.cut = "siphon", .at = {0, y - 0.128 * h, 0.265 * h}, .r = {0.02 * h, 0.02 * h, 0.036 * h}});
  armFlesh(k, {.k = 0.012});
}
void swimmerFlesh(Kit& k, const Plan& q) {
  Flesh& f = k.flesh;
  const double y = q.y, h = q.h, eye = q.eye;
  const V3 e = q.eyeAt();
  const bool squid = q.form == SQUID;
  const double L = (squid ? 0.8 : 0.56) * q.sack, W = q.stout;
  // (how far along it, and half its width to the side, up and down)
  static const List<V4> torpedo{{0, 0.1, 0.1, 0.1}, {0.1, 0.118, 0.116, 0.116}, {0.32, 0.128, 0.125, 0.125}, {0.58, 0.104, 0.1, 0.1}, {0.8, 0.054, 0.052, 0.052}, {0.98, 0.014, 0.014, 0.014}};
  static const List<V4> loaf{{0, 0.115, 0.082, 0.07}, {0.14, 0.15, 0.1, 0.082}, {0.4, 0.17, 0.112, 0.088}, {0.68, 0.142, 0.09, 0.074}, {0.88, 0.085, 0.055, 0.05}, {0.985, 0.03, 0.022, 0.022}};
  f.tube({.part = "mantle", .bones = {"Mantle", "Mantle2"}, .keys = mapped(squid ? torpedo : loaf, [&](const V4& m) { return TubeKey{{0, y, 0.03 - (L + 0.03) * m[0]}, {m[1] * W, m[2] * lerp(1, W, 0.5), m[3] * lerp(1, W, 0.5)}}; }), .k = 0.012});
  // its collar stands off the neck, with a point over the head
  f.ball({.part = "mantle", .bone = "Mantle", .at = {0, y + (squid ? 0.07 : 0.055), 0.035}, .r = {0.05, 0.03, 0.05}, .k = 0.03});
  f.tube({.part = "head", .bones = {"Body", "Head"}, .keys = {{{0, y, -0.03}, 0.07 * h}, {{0, y, 0.05}, {0.076 * h, 0.066 * h}}, {{0, y, 0.12}, {0.08 * h, 0.07 * h}}, {{0, y, 0.175}, {0.06 * h, 0.056 * h}}}, .k = 0.02});
  f.both([&] { f.ball({.part = "brow", .bone = "Head", .at = {e[0] - eye * 0.3, e[1], e[2] - eye * 0.12}, .r = eye * 1.1, .k = 0.02}); });
  f.tube({.part = "siphon", .bones = {"Siphon"}, .keys = {{{0, y - 0.07, 0.0}, 0.034}, {{0, y - 0.082, 0.06}, 0.03}, {{0, y - 0.088, 0.11}, 0.026}}, .k = 0.012});
  f.dig({.cut = "siphon", .at = {0, y - 0.088, 0.135}, .r = {0.016, 0.016, 0.03}});
  if (squid) f.both([&] {
    f.limb("fin", 0.02, [&] {
      const double s = q.fins, z1 = -L * 0.76;
      f.tube({.part = "fin", .bones = {"LeftFin", "LeftFin2"}, .keys = {{{0.02, y, z1}, {0.17 * s, 0.016}}, {{0.11 * s, y, z1 - 0.005}, {0.13 * s, 0.0125}}, {{0.2 * s, y, z1 - 0.015}, {0.07 * s, 0.0095}}, {{0.255 * s, y, z1 - 0.025}, {0.025 * s, 0.009}}}, .k = 0.02, .side = {0, 0, 1}});
    });
  });
  armFlesh(k, {.k = 0.02});
}
void flesh(Kit& k) {
  const Plan& q = planOf(k.traits);
  // (a big one's skin is drawn no finer than it is looked at)
  k.flesh.cell = q.form == OCTOPUS ? 0.0122 * lerp(1, max(1.0, q.R), 0.6) : 0.0095;
  if (q.form == OCTOPUS) octopusFlesh(k, q);
  else if (q.form == NAUTILUS) nautilusFlesh(k, q);
  else swimmerFlesh(k, q);
}

// ---- its skin --------------------------------------------------------------------------------------------------------------------------------------
/** A ring of a blue-ringed one: where it is and how big. (Kept by what draws the body, for the paint.) */
struct Ringlet { Vec3 p; double r; };
/** Places strewn over the mantle, evenly and in no rows: `n` of them, `from` and `to` along it. */
List<RingPoint> overMantle(Kit& k, int n, double from, double to) {
  const Plan& q = planOf(k.traits);
  List<RingPoint> out;
  if (q.form != OCTOPUS) return out;
  const Curve line = curve(filled(LOBES, [&](int i) { return q.lobe(i).p; }));
  for (int i = 0; i < n; i++) {
    const double v = lerp(from, to, (i + 0.5) / n), a = i * 2.39996 + 0.7;
    const Vec3 c = line(v), d = line(min(1.0, v + 0.05)).sub(line(max(0.0, v - 0.05))).normalize(), x(1, 0, 0), u = Vec3().crossVectors(d, x);
    const Vec3 way = x.clone().multiplyScalar(cos(a)).addScaledVector(u, sin(a)).addScaledVector(d, 1.6 * smoothstep(0.8, 1, v));
    if (const auto p = k.flesh.hit(c, way, 0.5, true)) out.push_back({*p, k.flesh.normal(*p)});
  }
  return out;
}
/** A knob of the skin, blunt or pointed (`sharp` 0 to 1), leaning `way`. */
void wart(Kit& k, const RingPoint& at, double r, double h, double sharp, const Pt& way, const Skin& skin) {
  Vec3 d = at.n;
  if (way) d.add(way).normalize();
  Vec3 x = Vec3(0, 1, 0).cross(d);
  if (x.lengthSq() < 1e-4) x.set(1, 0, 0);
  x.normalize();
  const Mat4 m = Mat4().makeBasis(x, d, Vec3().crossVectors(x, d)).setPosition(at.p.clone().addScaledVector(at.n, -r * 0.25));
  k.coat("wart", [&](Sink& sink) { lathe(sink, {{r * 1.15, 0}, {r * lerp(0.82, 0.62, sharp), h * 0.42}, {r * lerp(0.5, 0.26, sharp), h * 0.82}, {0.0001, h}}, m, skin, {.cols = k.n(6)}); }, at.p, 1.28);
}
void warts(Kit& k, const Plan& q, bool spiky) {
  const TentSkel& s = skelOf(k);
  const V3 e = q.eyeAt();
  const double sharp = spiky ? 1 : 0.35, z = (spiky ? 1.35 : 1) * q.h;
  const List<RingPoint> all = overMantle(k, spiky ? 46 : 74, 0.12, 0.97);
  for (int i = 0; i < int(all.size()); i++) {
    const double r = (0.007 + 0.008 * hash(i * 2.7)) * z;
    wart(k, all[i], r, r * (spiky ? 3.6 : 1.7), sharp, {0, 0.1, -0.35}, k.skinAt(all[i].p));
  }
  // two horns over each eye
  k.sides([&](int g) {
    for (const auto& [x, u, z1, l] : {V4{0.15, 1.1, -0.42, 1}, V4{-0.35, 1.2, -0.3, 0.7}}) {
      const Onto p = k.flesh.onto(Vec3((e[0] + x * q.eye) * g, e[1] + u * q.eye, e[2] + z1 * q.eye));
      wart(k, {p.p, p.n}, 0.015 * z, 0.052 * z * l * (0.8 + 0.5 * sharp), 0.7, {0.3 * g, 0.4, -0.3}, k.on("Head"));
    }
  });
  for (const ArmInfo& a : s.arms) for (int i = 0; i < (spiky ? 9 : 7); i++) {
    const double f = 0.14 + i * 0.08, r = s.wide(a, f)[0] * (0.13 + 0.07 * hash(i * 3 + a.i)) * (spiky ? 1.5 : 1);
    wart(k, s.on(a, f, (i % 2 ? 1 : -1) * (spiky ? 14 : 34 + 20 * hash(i + a.i))), r, r * (spiky ? 2.8 : 1.5), sharp, {}, s.skinOf(a, f));
  }
}
/** The rings of a blue-ringed one, strewn over it: what the paint draws, and lit from within where it is angry. */
void ringlets(Kit& k, const Plan& q) {
  /** One of them, and the arm it is on (null: the mantle), how far along that. */
  struct Spread { RingPoint at; double r; const ArmInfo* arm; double f; };
  const TentSkel& s = skelOf(k);
  const V3 e = q.eyeAt();
  List<Spread> all = mapped(overMantle(k, 34, 0.1, 0.96), [&](const RingPoint& w, int i) { return Spread{w, (0.026 + 0.012 * hash(i * 1.9)) * q.h, nullptr, 0}; });
  for (const ArmInfo& a : s.arms) for (int i = 0; i < 6; i++) { const double f = 0.15 + i * 0.115; all.push_back({s.on(a, f, (i % 2 ? 1 : -1) * 34), s.wide(a, f)[0] * 0.46, &a, f}); }
  // (none on an eye)
  std::erase_if(all, [&](const Spread& r) { return hypot(abs(r.at.p.x) - e[0], r.at.p.y - e[1], r.at.p.z - e[2]) < q.eye * 1.5 + r.r; });
  keep(k.traits, mapped(all, [](const Spread& r) { return Ringlet{r.at.p, r.r}; }));
  if (k.opt("mood") != "angry") return;
  for (const Spread& r : all) {
    const auto& [p, n] = r.at;
    Vec3 x = Vec3(0, 1, 0).cross(n);
    if (x.lengthSq() < 1e-4) x.set(1, 0, 0);
    x.normalize();
    const Vec3 u = Vec3().crossVectors(n, x);
    List<Vec3> pts;
    for (int i = 0; i < 10; i++) {
      const double a = (i / 10.0) * TAU;
      const Onto g = k.flesh.onto(p.clone().addScaledVector(x, cos(a) * r.r).addScaledVector(u, sin(a) * r.r));
      pts.push_back(g.p.clone().addScaledVector(g.n, 0.0025));
    }
    sweep(k.sink("lamp"), pts, r.r * 0.17, r.arm ? s.skinOf(*r.arm, r.f) : k.skinAt(p), {.closed = true, .cols = 5, .up = n});
  }
}

// ---- its other parts -------------------------------------------------------------------------------------------------------------------------------
/** The hem round a cuttlefish: in the coat's colours, ruffled, on bones that ripple. */
void hem(Kit& k, const Plan& q) {
  const int N = k.n(44), R = 4;
  const double w = 0.062 * q.fins;
  k.sides([&](int g, const Str& side) {
    const auto skinAt = [&](double v, double u) {
      int i = 0;
      while (i < 2 && v > SKIRTS[i + 1]) i++;
      const double f = clamp((v - SKIRTS[i]) / (SKIRTS[i + 1] - SKIRTS[i]), 0, 1), out = lerp(0.35, 1, u), m = smoothstep(0.35, 0.65, v);
      const Str skirt = side + "Skirt";
      return k.skel.skin({{skirt + std::to_string(i + 1), out * (1 - f)}, {skirt + std::to_string(i + 2), out * f}, {"Mantle", (1 - out) * (1 - m)}, {"Mantle2", (1 - out) * m}});
    };
    for (const int face : {1, -1}) k.coat(face > 0 ? "fin" : "finIn", [&](Sink& sink) {
      Floats P((R + 1) * (N + 1) * 3), H(P.size());
      List<Skin> skins;
      for (int i = 0; i <= R; i++) for (int j = 0; j <= N; j++) {
        const double v = double(j) / N, u = double(i) / R;
        const Vec3 e = rimOf(q, v, -0.014 + (w + 0.014) * u * (0.35 + 0.65 * pow(sin(PI * clamp(v * 0.92 + 0.08, 0, 1)), 0.4))).p;
        const int n = (i * (N + 1) + j) * 3;
        Vec3(e.x * g, e.y + 0.013 * u * sin(v * TAU * 6) + face * 0.005 * (1 - 0.6 * u), e.z).toArray(P, n);
        Vec3(0, face, 0).toArray(H, n);
        skins.push_back(skinAt(v, u));
      }
      addGrid(sink, R + 1, N + 1, P, [&](int i, int j) -> const Skin& { return skins[i * (N + 1) + j]; }, {.hint = &H});
    });
  });
}
void shell(Kit& k, const Plan& q) {
  constexpr int n = 96;
  const Skin skin = k.on("Body");
  const Vec3 X(1, 0, 0);
  k.coat("shell", [&](Sink& sink) {
    sweep(sink, filled(n + 1, [&](int i) { return whorl(q, double(i) / n).p; }), [&](double f) {
      const V2 r = whorl(q, f).r;
      const double lip = 1 + 0.05 * smoothstep(0.97, 1, f);
      return Girth(r[1] * lip, r[0] * lip);
    }, skin, {.cols = k.n(26), .up = X});
  });
  // the mouth of it is dark inside, and its lip is thick where it is free, and runs out where it lies on the whorl before it
  const Whorl d = whorl(q, 1), e = whorl(q, 0.99);
  const Vec3 way = d.p.clone().sub(e.p).normalize(), u = X.clone().cross(way).normalize();
  const House o = house(q);
  const double free = (d.p.y - o.y) * u.y + (d.p.z - o.z) * u.z > 0 ? 0.5 : -0.5;
  const int cols = k.n(30);
  sweep(k.sink("pearl"), filled(cols + 1, [&](int i) {
    const double a = lerp(-0.68, 0.68, double(i) / cols) * PI + free * PI;
    return d.p.clone().add({cos(a) * d.r[0] * 1.03, 0, 0}).addScaledVector(u, sin(a) * d.r[1] * 1.03);
  }), [&](double f) { return Girth(0.0115 * q.h * pow(sin(PI * clamp(f, 0.02, 0.98)), 0.4)); }, skin, {.cols = 6, .caps = true});
  // (a lid of dark a little way in, square to the way it goes)
  const Whorl m = whorl(q, 0.988);
  sweep(k.sink("inside"), {m.p.clone().addScaledVector(way, -0.02), m.p.clone().addScaledVector(way, -0.004)}, Girth(m.r[1] * 0.97, m.r[0] * 0.97), skin, {.cols = k.n(26), .caps = true, .up = X});
}
/** Where things are put on it: its neck is under the eyes, its hat on the highest place of the sack. */
void places(Kit& k, const Plan& q) {
  Roles& r = k.skel.roles;
  const double h = q.h, y = q.y;
  if (q.form == OCTOPUS) {
    const Lobe m2 = q.lobe(2), m4 = q.lobe(4);
    const Vec3 c = v3(m2.p).lerp(v3(q.lobe(3).p), 0.35), up = Vec3(0, 1, 0.16).normalize();
    k.anchor("hat", {.bone = "Mantle", .at = orElse(k.flesh.hit(c, up, 1.5, true), c), .up = up, .r = m2.r * 0.62});
    k.anchor("neck", {.bone = "Head", .at = q.on(0, 0.398, 0.012), .up = {0, 0.14, -1}, .ahead = {0, 1, 0.14}, .r = 0.125 * h});
    k.anchor("girth", {.bone = "Mantle", .at = m2.p, .r = m2.r});
    k.anchor("saddle", {.bone = "Mantle2", .at = orElse(k.flesh.hit(m4.p, {0, 1, -0.1}, 1, true), v3(m4.p)), .up = {0, 1, -0.3}, .r = m4.r});
    r.back = {"Mantle", "Mantle2"};
    return;
  }
  const bool shell = q.form == NAUTILUS;
  k.anchor("neck", {.bone = "Head", .at = {0, y, shell ? 0.075 * h : 0.062}, .up = {0, 1, 0}, .ahead = {0, 0, 1}, .r = shell ? 0.13 * h : 0.072 * h});
  if (shell) k.anchor("girth", {.bone = "Head", .at = {0, y, 0.1 * h}, .r = 0.128 * h});
  else k.anchor("girth", {.bone = "Mantle", .at = {0, y, -0.1}, .r = 0.12 * q.stout});
  r.back.clear();
  if (!shell) r.back = {"Mantle", "Mantle2"};
  r.front = {"Head"};
}
/** The things of its clips. */
void props(Kit& k) {
  const Vec3 Y(0, 1, 0);
  const auto part = [](const Mat4& m, double x, double y, double z, double a, double b, double c) { return m.clone().multiply(Mat4().makeTranslation(x, y, z)).multiply(Mat4().makeScale(a, b, c)); };
  const auto circle = [](const PropSpace& at, int n, double r, double y) { return filled(n, [&](int j) { return at(cos((double(j) / n) * TAU) * r, y, sin((double(j) / n) * TAU) * r); }); };
  for (const Str i : {"1", "2", "3"}) prop(k, "Ball" + i, [&](const PropSpace& at, const Mat4& m, const Skin& skin, double e) {
    ball(k.sink("ball" + i), m.clone().scale({0.05, 0.05, 0.05}), skin, {.rows = 8, .cols = k.n(12)});
    // (a band round it, for its turning to be seen)
    sweep(k.sink("pearl"), circle(at, 16, 0.0495, 0), Girth(0.0035 * e, 0.012 * e), skin, {.closed = true, .cols = 5, .up = Y});
  });
  prop(k, "Jar", [&](const PropSpace& at, const Mat4& m, const Skin& skin, double e) {
    lathe(k.sink("jar"), {{0.001, -0.1}, {0.075, -0.1}, {0.085, -0.088}, {0.086, 0.045}, {0.066, 0.072}, {0.062, 0.1}}, m, skin, {.cols = k.n(18)});
    sweep(k.sink("pearl"), circle(at, 18, 0.062, 0.098), 0.007 * e, skin, {.closed = true, .cols = 6});
    // what it is about: cockles
    for (int i = 0; i < 6; i++) {
      const double a = i * 2.4, r = i ? 0.042 : 0;
      ball(k.sink("ball" + std::to_string(1 + i % 3)), part(m, cos(a) * r, -0.07 + 0.017 * i, sin(a) * r, 0.032, 0.022, 0.028), skin, {.rows = 5, .cols = 8});
    }
  });
  prop(k, "Cap", [&](const PropSpace&, const Mat4& m, const Skin& skin, double) {
    lathe(k.sink("cap"), {{0.001, 0.022}, {0.066, 0.022}, {0.073, 0.014}, {0.074, -0.018}, {0.07, -0.022}, {0.066, -0.014}, {0.001, 0.01}}, m, skin, {.cols = k.n(20)});
    for (int i = 0; i < 14; i++) { const double a = (i / 14.0) * TAU; ball(k.sink("cap"), part(m, cos(a) * 0.074, 0, sin(a) * 0.074, 0.005, 0.017, 0.005), skin, {.rows = 4, .cols = 5}); }
  });
  // a cloud: puffs of all sizes in a heap
  prop(k, "Ink", [&](const PropSpace&, const Mat4& m, const Skin& skin, double) {
    for (int i = 0; i < 11; i++) {
      const double a = i * 2.39996, y = 1 - (2 * (i + 0.5)) / 11, r = sqrt(1 - y * y) * 0.2, z = 0.12 + 0.07 * hash(i * 3.3);
      ball(k.sink("ink"), part(m, cos(a) * r, y * 0.14, sin(a) * r, z, z * 0.9, z), skin, {.rows = 7, .cols = 10});
    }
  });
}

void parts(Kit& k) {
  props(k);
  const Traits& t = k.traits;
  const Plan& q = planOf(t);
  const Form form = q.form;
  const V3 e = q.eyeAt();
  const bool glow = k.opt("light") == "glow";
  const Str cups = glow ? "lamp" : "sucker";
  if (form == OCTOPUS) {
    // half shut, as if it had thought of it already
    const bool grim = k.opt("temper") == "grim", wide = k.opt("temper") == "wide";
    k.eye({.at = e, .r = q.eye, .dir = wide ? V3{0.26, 0.06, 0.96} : V3{0.56, 0.08, 0.82}, .iris = 0.8, .pupil = 0.62, .shape = "bar", .lid = grim ? 30.0 : wide ? 4 : 24, .slant = grim ? -20.0 : wide ? 8 : 4, .rim = 0.13});
    suckers(k, {.n = int(fx::round(24 * sqrt(q.long_))), .from = 0.12, .to = 0.97, .size = 0.44, .channel = cups});
    web(k, {.deep = [&](const ArmInfo& a) { return clamp(0.27 * q.web * (1 + 0.1 * cos(a.way * 0.01745)), 0.05, 0.93); }, .scallop = 0.36, .thick = 0.007});
  } else {
    const bool squid = form == SQUID;
    k.eye({.at = e, .r = q.eye, .dir = form == NAUTILUS ? V3{1, 0.05, 0.42} : V3{0.94, squid ? 0.06 : 0.3, 0.34}, .iris = 0.82, .pupil = squid ? 0.56 : 0.6, .shape = squid ? "round" : "bar", .lid = squid ? 12.0 : 26, .slant = 0, .rim = 0.13});
    if (form != NAUTILUS) {
      suckers(k, {.n = 11, .from = 0.12, .to = 0.95, .size = 0.5, .channel = cups, .only = [](const ArmInfo& a) { return a.kind == "arm"; }});
      suckers(k, {.n = 12, .from = 0.74, .to = 0.985, .size = 0.4, .channel = cups, .only = [](const ArmInfo& a) { return a.kind == "club"; }});
    }
  }
  if (form == CUTTLEFISH) hem(k, q);
  if (form == NAUTILUS) shell(k, q);
  places(k, q);
  if (form == OCTOPUS && k.opt("skin") != "smooth") warts(k, q, k.opt("skin") == "spiky");
  if (glow) {
    const List<RingPoint> all = overMantle(k, 26, 0.1, 0.95);
    for (int i = 0; i < int(all.size()); i++) k.bead("lamp", all[i].p, 0.008 + 0.006 * hash(i), k.skinAt(all[i].p), {.rows = 5, .cols = 8});
  }
  if (t.pattern == "rings" || !k.opt("mood").empty()) ringlets(k, q);
}

// ---- its coat --------------------------------------------------------------------------------------------------------------------------------------
/** Cream with flames of rust that run out from its middle, fewer towards the door. */
void shellPaint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const House o = house(planOf(t));
  const double y = p.y - o.y, z = p.z - o.z, r = hypot(y, z), a = atan2(y, z);
  // how far it has wound by here: the same spiral it is built on
  double w = DOOR - a;
  while (w < 0) w += TAU;
  while (r < o.R * exp(-SPIRAL * (w + TAU)) * 1.1 && w < 14) w += TAU;
  const double v = clamp((r / (o.R * exp(-SPIRAL * w)) - 0.1) / 0.98, 0, 1);
  p.set(c["shell"]);
  const double bend = a - 0.75 * v * v, fill = 0.56 * smoothstep(0.9, 1.9, w) * (0.72 + 0.6 * v);
  p.mix(c["stripe"], stripes(p, bend * 2.9, 1, fill, 0.7, t.seed, 0.09));
  p.mix(c["stripe"], 0.65 * (1 - edge(abs(p.x), 0.012, 0.012)) * smoothstep(1.2, 1.8, w));
  // the lines it grew by
  p.tone(1 - 0.1 * (1 - edge(abs(mod(mod(bend * 13, 1) + 1, 1) - 0.5), 0.1, 0.06)));
}
/** The patterns: `a` is the arm it is on, or -1. */
void pattern(Spot& p, const Rec<RGB>& c, const Traits& t, int a) {
  const Str& pat = t.pattern;
  const double seed = t.seed;
  const RGB &dark = c["dark"], &pale = c["pale"];
  if (pat == "mottled") {
    p.mix(dark, 0.9 * patches(p, 0.2, 0.42, seed, 0.03));
    p.mix(pale, 0.85 * patches(p, 0.13, 0.17, seed + 5, 0.03));
    p.mix(pale, spots(p, 0.05, 0.17, seed + 2));
  } else if (pat == "spotted") {
    p.mix(dark, 0.45 * patches(p, 0.3, 0.4, seed, 0.03));
    p.mix(dark, spots(p, 0.075, 0.3, seed + 2));
  } else if (pat == "flecked") {
    // the spots of colour a squid opens and shuts, big and small
    p.mix(pale, 1 - edge(p.ny, -0.25, 0.3));
    p.mix(dark, spots(p, 0.034, 0.27, seed) * (0.4 + 0.6 * edge(p.ny, 0.1, 0.5)));
    p.mix(dark, 0.75 * edge(p.ny + (noise(p.x, p.y, p.z, 0.05, seed) - 0.5) * 0.35, 0.8, 0.06));
  } else if (pat == "banded") {
    p.mix(dark, stripes(p, p.along / (a >= 0 ? 0.085 : 0.07), 1, 0.52, 0.22, seed, 0.07));
  } else if (pat == "zebra") {
    p.mix(pale, edge(p.ny, -0.05, 0.25) * stripes(p, p.z / 0.075 + 0.6 * abs(p.x) / 0.1, 1, 0.42, 1.5, seed, 0.1));
    p.mix(pale, 1 - edge(p.ny, -0.4, 0.15));
  } else if (pat == "rings") {
    p.mix(dark, 0.75 * patches(p, 0.13, 0.36, seed, 0.04));
    double m = 9;
    if (const auto* all = recall<List<Ringlet>>(t)) for (const Ringlet& r : *all) m = min(m, sqrt(pow(p.x - r.p.x, 2) + pow(p.y - r.p.y, 2) + pow(p.z - r.p.z, 2)) / r.r);
    if (m < 1.6 && p.on != "lid") p.mix(dark, 1 - edge(m, 1.42, 0.1)).mix(c["glow"], edge(m, 0.76, 0.1) * (1 - edge(m, 1.2, 0.1)));
  } else if (pat == "plain") p.mix(dark, 0.3 * patches(p, 0.26, 0.42, seed, 0.05));
}
void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  if (p.on == "shell") return shellPaint(p, c, t);
  const int a = armOf(p);
  const bool octopus = formOf(t.options) == OCTOPUS;
  const RGB &dark = c["dark"], &light = c["light"], &skin = c["skin"];
  // (the line where an arm's underside begins wanders)
  const double wild = a >= 0 ? noise(p.x, p.y, p.z, 0.05, 3) - 0.5 : 0, under = a >= 0 ? 1 - edge(p.round + wild * 16, -24, 7) : 0;
  p.set(skin);
  pattern(p, c, t, a);
  // the net of the skin, as the pen has it: a line round every little field of it
  if (p.on.empty() || p.on == "web") {
    if (octopus && under < 0.5) {
      const Cell e = cells(p.x, p.y, p.z, a >= 0 ? lerp(0.034, 0.02, p.s) : 0.036, 7, 0.85);
      p.tone(1 - (t.options["skin"] == "smooth" ? 0.07 : 0.2) * (1 - edge(e.d2 - e.d, 0.1, 0.08)) * edge(noise(p.x, p.y, p.z, 0.11, 21), 0.36, 0.2));
    }
    // along the back of an arm it is darker, and there is a line where its underside begins
    if (a >= 0) p.mix(dark, 0.5 * edge(p.round, 58, 8) * edge(cloud(p.x, p.y, p.z, 0.08, t.seed), 0.42, 0.06));
  }
  if (under > 0) p.mix(light, under).mix(dark, 0.5 * (1 - edge(abs(p.round + 24 + wild * -16), 3.2, 2)));
  if (p.on == "webIn") p.set(light).mix(skin, 0.35);
  if (p.on == "lid") p.tone(0.86);
  if (p.part == "siphon" && !octopus) p.mix(light, 0.5);
  if (p.on == "fin" || p.on == "finIn" || p.part == "fin") p.mix(light, 0.42);
  if (p.part == "hood") p.mix(dark, 0.35).mix(c["pale"], spots(p, 0.034, 0.26, t.seed));
}

// ---- its clips -----------------------------------------------------------------------------------------------------------------------------------------
using A = ClipContext;
bool swims(const Moment& m) { return m.style.hold == "hang"; }
bool clubbed(const Moment& m) { for (const Arm& a : m.arms) if (a.info.kind == "club") return true; return false; }
/** The place before it where it has something in hand (world): ahead of its face, or of its mouth. */
V3 bench(const Moment& m) {
  const double y = m.skel.body.y;
  if (!swims(m)) return {0, y * 1.02, 0.43};
  return clubbed(m) ? V3{0, y + m.style.hover - 0.05, 0.52} : V3{0, y + m.style.hover - 0.09, 0.44};
}
/** The arms it does things with, from the best one on, left and right by turns. */
std::array<Arm*, 4> hands(Moment& m) {
  if (!swims(m)) return {&m.near(22.5), &m.near(-22.5), &m.near(67.5), &m.near(-67.5)};
  if (clubbed(m)) return {&m.near(90, 0, "club"), &m.near(-90, 0, "club"), &m.near(112), &m.near(-112)};
  return {&m.near(84), &m.near(-84), &m.near(132), &m.near(-132)};
}
/** An arm that starts from nothing, for another to go over to. */
Arm fresh(const Moment& m, const Arm& a) { return Arm(m.skel, a.info); }
/** Balls in the air between two hands `w` to the sides of a place, thrown `high`: a hand has one for this share of a round. */
struct Cascade {
  static constexpr double OWN = 0.2;
  V3 at;
  double w, high;
  /** Where a hand is, `s` 1 the left one and -1 the right one, at `h` of its own round. */
  V3 hand(double s, double h) const {
    const bool full = h < OWN * 3;
    const double v = full ? h / (OWN * 3) : 1 - (h - OWN * 3) / (1 - OWN * 3), dip = full ? -sin(PI * v) * 0.05 : 0;
    return {at[0] + s * lerp(w * 1.25, w * 0.55, smoothstep(0, 1, v)), at[1] + dip, at[2]};
  }
  /** Where a ball is at `u` of its round: from a hand over to the other and back. */
  V3 ball(double u) const {
    const double v = u - floor(u), s = v < 0.5 ? 1 : -1, h = mod(v, 0.5);
    if (h < OWN) return hand(s, h * 3);
    const double f = (h - OWN) / (0.5 - OWN);
    const V3 a = hand(s, OWN * 3), b = hand(-s, 0);
    return {lerp(a[0], b[0], f), lerp(a[1], b[1], f) + 4 * high * f * (1 - f), a[2]};
  }
};

void walkOnTwo(APose& p, double, double u, const A& a, Moment& m) {
  const Pace g = gaitOf(a, "strut");
  if (swims(m)) {
    m.style.go(m, u, g, {.fast = 0.3, .turn = 0});
    p.up += 38;
    m.each([](Arm& x) { x.curl(-150 - 60 * x.h, 0.3); });
    return;
  }
  const double half = (g.stride * m.skel.high * g.down) / 2, bob = wave(u * 2 + 0.05);
  m.y += 0.11 + 0.02 * bob;
  // what is not walked on is rolled up beside it like so much rope
  m.each([&](Arm& x) { x.flat(-20 + 22 * x.h, 1).curl((x.ahead() > 0.6 ? 320 : 400) + 60 * x.h + 14 * wave(u * 2 + x.h), 0.1, 0.9); });
  for (const auto& [w, d] : {V2{112.5, 0}, V2{-112.5, 0.5}}) {
    const Step s = step(u + d, g.down);
    Arm& x = m.near(w);
    x.flat(0, 0).plant(1, {.spread = 0.52, .y = g.lift * s.up, .z = 0.12 + s.way * half, .arch = -48 + 40 * s.up, .land = 66}).curl(30 + 130 * s.up, 0.5);
    x.stand.x *= 0.8;
  }
  m.x += 0.035 * wave(u + 0.02);
  p.roll += 5 * wave(u);
  p.left += 6 * wave(u + 0.25);
  sack(p, 4 + 4 * wave(u * 2 - 0.15), 5 * wave(u - 0.12));
  gaze(p, -4 * wave(u + 0.25), 3);
  p.blink(hold(u, 0.4, 0.55, 0.57, 0.74));
}
void tap(APose& p, double t, double u, const A&, Moment& m) {
  m.ease(u, 0.5);
  m.sit(0.3);
  const bool level = swims(m);
  // one tip after the other comes down, from the outside in, twice over, and then nothing for a while
  constexpr double ways[] = {-67.5, -22.5, 22.5};
  for (int i = 0; i < 3; i++) {
    const double v = t - 0.13 * i;
    double up = 0;
    for (const double d : {0.1, 0.72}) up += hold(v, d - 0.1, d + 0.08, d + 0.1, d + 0.19);
    Arm& a = m.near(level ? ways[i] * 1.6 : ways[i]);
    if (level) a.curl(-90 + 70 * up, 0.3);
    else a.flat(0, 0).plant(1, {.spread = 1.02}).bend([](double f) { return -8 * f; }).lift([&](double f) { return 46 * smoothstep(0.42, 0.6, f) - 70 * smoothstep(0.66, 0.95, f) + 34 * up * smoothstep(0.45, 0.8, f); });
  }
  // its chin on another
  if (!level) m.near(67.5).flat(0, 0).grip(V3{0.09, m.skel.high * 1.12, 0.17}, {.k = 1, .f = 0.62, .on = "Body", .leave = {0.8, -0.35, 0.5}, .come = {-0.4, 0.9, -0.2}, .wrap = 60});
  p.roll += 5;
  if (!level) sack(p, 6 + 1.5 * wave(u), 8);
  gaze(p, -6, 7 * hold(t, 1.3, 1.45, 2, 2.2), 6);
  p.blink(max(0.34, blinks(t, 1.4)));
}
void juggle(APose& p, double t, double u, const A& a, Moment& m) {
  m.ease(u, 0.6);
  // (they are in the air as long as they take to fall, in the time this clip really takes on one of its size)
  constexpr double T = 1.5;
  const V3 at = bench(m);
  const double v = t / T, fast = clamp(pow(a.leg / 0.5, 0.25), 0.55, 1.5) / orElse(a.manner.tempo, 1);
  const Cascade c{{at[0], at[1] + 0.03, at[2]}, 0.15, (9.81 * pow(0.3 * T * fast, 2)) / 8 / (a.leg / a.L)};
  const auto both = hands(m);
  const bool level = swims(m);
  for (const int s : {1, -1}) {
    const V3 q = c.hand(s, mod(v * 3 + (s > 0 ? 0 : 1.5), 1));
    both[s > 0 ? 0 : 1]->flat(level ? -90 : 0, level ? 1 : 0).grip(V3{q[0], q[1] - 0.03, q[2]}, {
      .f = 0.7, .leave = level ? V3{s * 0.6, -0.4, 1} : V3{s * 0.7, 0.3, 0.8}, .come = {-s * 0.25, 0.75, 0.3}, .wrap = -110,
    });
  }
  // (caught from its left hand by its right: half a round apart, and three of them a third of a round)
  for (int i = 0; i < 3; i++) {
    const V3 q = c.ball(v + i / 3.0);
    m.toss("Ball" + std::to_string(i + 1), V3{q[0], q[1] + 0.035, q[2]}, 1, V3{t * 160 + i * 90, 0, t * 80 * (i - 1)});
  }
  const double beat = wave(v * 6);
  m.y += 0.008 * beat;
  p.roll += 2 * wave(v * 3);
  if (!level) sack(p, 3 + 1.4 * beat);
  // it looks where they turn over, not at its hands
  gaze(p, 7 * wave(v * 3 + 0.1), 14);
  p.blink(blinks(t, 2.3));
}
void openJar(APose& p, double t, double u, const A&, Moment& m) {
  m.ease(u, 0.6);
  const V3 at = bench(m);
  const auto [l, r, l2, r2] = hands(m);
  const bool level = swims(m);
  const double k = hold(t, 0.1, 0.7, 5.3, 5.9), y0 = at[1] - 0.05, z = at[2] - 0.03, there = ramp(t, 0, 0.35) * (1 - ramp(t, 5.65, 6));
  const double turn = keys(t, {{1, 0}, {1.4, 70}, {1.6, 50}, {2, 150}, {2.2, 130}, {2.6, 260}}), off = hold(t, 2.55, 3, 4.5, 4.95), tilt = 24 * hold(t, 3.1, 3.4, 4.1, 4.4), wob = 5 * wave(t * 1.2) * hold(t, 1, 1.3, 2.4, 2.6);
  m.toss("Jar", V3{0, y0, z}, there, V3{-tilt, wob, 0});
  // held from both sides, each going round it
  for (const int s : {1, -1}) {
    Arm& a = s > 0 ? *l : *r;
    a.to(k, fresh(m, a).flat(level ? -90 : 0, level ? 1 : 0).grip(V3{s * 0.105, y0 - 0.02 + s * 0.02, z - 0.03}, {
      .f = 0.55, .leave = level ? V3{s * 0.8, 0, 1} : V3{s * 0.8, 0.2, 0.7}, .come = {-s * 0.05, 0.05, 1}, .wrap = 20, .coil = -s * 46.0,
    }));
  }
  // a third has the lid
  const V3 cap{0.19 * off, y0 + 0.112 + 0.13 * off, z - 0.02 * off};
  m.toss("Cap", cap, there, V3{-50 * off, turn, 0});
  l2->to(ramp(t, 0.5, 1) * (1 - ramp(t, 5.1, 5.6)), fresh(m, *l2).flat(level ? -90 : 0, level ? 1 : 0).grip(V3{cap[0] + 0.03, cap[1] + 0.045, cap[2]}, {
    .f = 0.75, .leave = {0.9, 0.7, 0.4}, .come = {-0.7, -0.3, 0.2}, .wrap = 80, .coil = 20 + 0.1 * turn,
  }));
  m.y += 0.02 * off;
  p.up -= 5 * k + 9 * hold(t, 3.1, 3.4, 4.1, 4.4);
  if (!level) sack(p, 6 * k - 3 * abs(wave(t * 1.2)) * hold(t, 1, 1.3, 2.4, 2.6));
  gaze(p, 0, -12 * k);
  p.blink(max(0.5 * hold(t, 1.1, 1.4, 2.4, 2.6), blinks(t, 3.3, 4.8)));
}

OwnClips clips() {
  return {
    // three puffs through the siphon, held up like a trumpet
    {"Call", clip("Blow a raspberry", "voice", 1.8, false, [](APose& p, double t, double u, const A&, Moment& m) {
      m.ease(u, 0.5);
      const double k = keys(t, {{0, 0}, {0.4, 1}, {0.5, 1}, {0.62, 0.35}, {0.74, 0.62}, {0.86, 0.1}, {0.98, 0.34}, {1.15, -0.25}, {1.45, 0.05}, {1.8, 0}});
      const double up = hold(t, 0.1, 0.4, 1.2, 1.6), blow = hold(t, 0.5, 0.56, 1.12, 1.25);
      grow(p, "Mantle", 1 + 0.17 * k, 1 + 0.06 * k, 1 + (swims(m) ? 0.03 : 0.17) * k);
      p.turn("Siphon", -34 * up, 26 * up, 0);
      const double s = 1 + 0.25 * up + 0.2 * blow * (0.5 + 0.5 * sin(t * TAU * 9));
      grow(p, "Siphon", s, s, s);
      m.y += 0.03 * k;
      if (!swims(m)) sack(p, 8 * k);
      gaze(p, 10 * up, 4 * up);
      p.blink(0.75 * blow);
    }, {.marks = {{"call", 0.52}}})},
    {"WalkOnTwo", clip("Walk on two", "tricks", "strut", true, walkOnTwo)},
    {"Ink", clip("Gone in a cloud", "tricks", 2.6, false, [](APose& p, double t, double u, const A&, Moment& m) {
      m.ease(u, 0.5);
      const double fill = hold(t, 0.1, 0.45, 0.5, 0.62), away = keys(t, {{0.48, 0}, {0.98, 1}, {1.25, 1}, {2.3, 0}, {2.6, 0}});
      const V3 at = bench(m);
      m.z -= 0.05 * fill;
      grow(p, "Mantle", 1 + 0.14 * fill, 1 + 0.05 * fill, 1 + 0.12 * fill);
      if (away > 0) {
        const bool level = swims(m);
        m.to(away, [&](Moment& b) {
          b.style.swim(b, 0.62, 1);
          if (level) b.p.left -= 180, b.z -= 0.14;
          else b.y -= 0.6 * b.style.hover, b.z -= 0.24;
        });
        m.float_ = level;
      }
      // (it hangs where it was let go, spreads and thins)
      const double g = keys(t, {{0.5, 0}, {0.62, 0.45}, {0.95, 0.95}, {1.7, 1.15}, {2.2, 0.75}, {2.5, 0}});
      m.toss("Ink", V3{at[0], at[1] + 0.06 * ramp(t, 0.6, 2.2), at[2] * 0.62 + 0.08 * ramp(t, 0.5, 0.9)}, g, V3{18 * t, 40 * t, 0});
      p.blink(hold(t, 0.4, 0.52, 0.7, 0.9));
    }, {.marks = {{"puff", 0.52}}})},
    {"Flatten", clip("Flat as a rug", "tricks", 4, true, [](APose& p, double t, double u, const A&, Moment& m) {
      if (swims(m)) { m.hide(1, u); p.up -= 2; gaze(p, 16 * wave(u)); p.blink(0.35); return; }
      m.sit(1);
      m.each([&](Arm& a) {
        a.flat(0, 0).plant(0.8, {.spread = 1.16, .arch = 6, .land = 10}).bend([&](double f) { return 26 * sin(TAU * (0.8 * f + a.h)) * smoothstep(0.2, 0.6, f); });
        a.curl(26 * hold(mod(u + a.h, 1), 0.4, 0.45, 0.5, 0.6), 0.75);
      });
      grow(p, "Mantle", 1.12, 0.66, 1.1);
      breathe(m, u, 0.5);
      sack(p, 26, 0, 0.5);
      p.turn("Head", -13);
      // only the eyes go about
      p.look(24 * keys(t, {{0, 0}, {0.8, 0}, {0.95, 1}, {2, 1}, {2.15, -1}, {3.2, -1}, {3.35, 0}, {4, 0}}), 5);
      p.blink(max(0.12, blinks(t, 0.87, 2.07, 3.27)));
    })},
    {"ReachUp", clip("Reach for the top shelf", "tricks", 3.6, false, [](APose& p, double t, double u, const A&, Moment& m) {
      m.ease(u, 0.6);
      const double k = hold(t, 0.2, 1.1, 2.6, 3.4), feel = hold(t, 1, 1.3, 2.3, 2.6);
      const bool level = swims(m);
      Arm& a = *hands(m)[0];
      if (level) p.up += 34 * k;
      m.y += 0.08 * k;
      Arm b = fresh(m, a);
      b.flat(level ? -90 : 82, level ? 1 : 0);
      if (!level) b.bend([](double f) { return 16 * f; }).lift([](double f) { return -6 * f; });
      a.to(k, b.curl(-46 + 70 * wave(t * 0.9) * feel, 0.72).sweep(46 * wave(t * 0.65 + 0.2) * feel, 0.6));
      // (as good as on tiptoe)
      if (!level) m.each([&](Arm& x) { if (&x != &a) x.plant(1, {.spread = lerp(1, 0.86, k)}); });
      sack(p, 9 * k, -7 * k);
      gaze(p, 7 * k, 16 * k);
      p.roll -= 5 * k;
      p.blink(blinks(t, 0.4, 2.7));
    })},
    {"Wave", clip("Hello there", "tricks", 2.6, false, [](APose& p, double t, double u, const A&, Moment& m) {
      m.ease(u, 0.6);
      const double k = hold(t, 0.1, 0.6, 2, 2.5), w = wave(t * 1.55), late = wave(t * 1.55 - 0.16);
      const bool level = swims(m);
      Arm& a = level ? *hands(m)[0] : m.near(67.5);
      // (its tip comes after the rest of it)
      a.to(k, fresh(m, a).flat(level ? -58 : 66, level ? 1 : 0).lift([&](double f) { return level ? 60 * f : 8 * f; }).bend([&](double f) { return (level ? 0 : -22) + 24 * w * (0.3 + f) + 34 * late * f * f; }));
      p.roll -= 5 * k;
      m.y += 0.02 * k;
      if (!level) sack(p, 2, -6 * k + 2 * w * k);
      gaze(p, 9 * k, 3 * k, 5 * k);
      p.blink(max(0.22 * k, blinks(t, 0.8)));
    })},
    {"Tap", clip("Waiting", "tricks", 2.4, true, tap)},
    {"Juggle", clip("Juggle", "tricks", 4.5, true, juggle)},
    {"OpenJar", clip("Open a jar", "tricks", 6, false, openJar, {.marks = {{"pop", 2.6}}})},
  };
}

// ---- what it wears --------------------------------------------------------------------------------------------------------------------------------------
Vec3 at3(const Mat4& m, double x, double y, double z) { return Vec3(x, y, z).applyMatrix4(m); }
/** An outline `R` times as big. */
List<V2> sized(double R, const List<V2>& p) { return mapped(p, [&](const V2& q) { return V2{q[0] * R, q[1] * R}; }); }
/** The frame of a thing of length `l` that hangs from a place of the skin and lies on what is under it, arms and all: +Y back up to where it hangs, +Z out. */
Mat4 hang(Kit& k, const Vec3& p, const Vec3& down, double l, double off) {
  const Onto a = k.flesh.onto(p), half = k.flesh.onto(p.clone().addScaledVector(down, l * 0.5)), end = k.flesh.onto(p.clone().addScaledVector(down, l * 1));
  const Vec3 n = a.n.clone().add(half.n).add(end.n).normalize();
  Vec3 y = a.p.clone().sub(end.p);
  y.addScaledVector(n, -y.dot(n)).normalize();
  // (clear of a hill on the way)
  const double up = max(0.0, half.p.clone().sub(a.p).dot(n), end.p.clone().sub(a.p).dot(n));
  return Mat4().makeBasis(Vec3().crossVectors(y, n), y, n).setPosition(a.p.clone().addScaledVector(n, off + up));
}
/** The front of a ring round the neck (it starts at the back). */
template <class T> const T& front(const List<T>& ring) { return ring[int(fx::round(ring.size() / 2.0))]; }

/** What a tool is drawn with, along +Y of a frame with its grip about the origin, a hand long and `z` big. `end` is the channel of its business end, `handle` that of its handle. */
struct Bench {
  Kit& k;
  const Mat4& m;
  double z;
  const Skin& skin;
  Str end, handle;
  using Warp = Fn<void(Vec3& p, double a)>;

  Vec3 at(double x, double y, double zz) const { return at3(m, x * z, y * z, zz * z); }
  void turned(const Str& channel, const List<V2>& p, int cols = 10, const Warp& warp = {}) const { turned(channel, p, m, cols, warp); }
  void turned(const Str& channel, const List<V2>& p, const Mat4& q, int cols = 10, const Warp& warp = {}) const {
    LatheOpts o{.cols = k.n(cols)};
    if (warp) o.warp = [&](Vec3& v, double a) { warp(v, a); };
    lathe(k.sink(channel), sized(z, p), q, skin, o);
  }
  /** The same on a frame of its own: a place, and degrees about X. */
  Mat4 tipped(double x, double y, double zz, double a) const { return shift(m, x * z, y * z, zz * z, a, 0, 0); }
  void wire(const Str& channel, const List<V3>& p, double w) const { wired(channel, p, w * z); }
  void wire(const Str& channel, const List<V3>& p, double w, double across) const { wired(channel, p, {w * z, across * z}); }
  void grip(double l = 0.4) const { turned(handle, {{0.001, -0.3}, {0.045, -0.29}, {0.055, -0.2}, {0.042, -0.06}, {0.05, l - 0.33}, {0.03, l - 0.3}, {0.001, l - 0.3}}); }

 private:
  void wired(const Str& channel, const List<V3>& p, const Girth& r) const { k.cord(channel, mapped(p, [&](const V3& q) { return at(q[0], q[1], q[2]); }), r, skin, {.cols = 6}); }
};
void ladle(const Bench& b) {
  b.grip();
  b.wire(b.end, {{0, 0.08, 0}, {0, 0.4, 0}, {0, 0.62, 0.02}, {0, 0.7, 0.05}}, 0.02);
  b.turned(b.end, {{0.001, -0.13}, {0.09, -0.1}, {0.14, 0}, {0.15, 0.02}, {0.13, 0.0}, {0.08, -0.08}, {0.001, -0.105}}, b.tipped(0, 0.72, 0.18, 90), 14);
}
void whisk(const Bench& b) {
  b.grip();
  for (int i = 0; i < 3; i++) {
    const double a = (i / 3.0) * PI, x = cos(a) * 1.2, y = sin(a) * 1.2;
    b.wire(b.end, {{0, 0.08, 0}, {x * 0.09, 0.32, y * 0.09}, {x * 0.13, 0.55, y * 0.13}, {0, 0.72, 0}, {-x * 0.13, 0.55, -y * 0.13}, {-x * 0.09, 0.32, -y * 0.09}, {0, 0.08, 0}}, 0.016);
  }
}
void pan(const Bench& b) {
  b.grip(0.5);
  b.wire(b.end, {{0, 0.16, 0}, {0, 0.3, 0}, {0, 0.42, 0.01}}, 0.016, 0.035);
  b.turned(b.end, {{0.001, -0.02}, {0.2, -0.02}, {0.25, 0.05}, {0.262, 0.055}, {0.25, 0.062}, {0.19, 0.0}, {0.001, 0.0}}, b.tipped(0, 0.66, 0.0, 90), 20);
}
void spoon(const Bench& b) {
  b.turned(b.handle, {{0.001, -0.3}, {0.028, -0.28}, {0.022, 0.2}, {0.026, 0.44}, {0.07, 0.54}, {0.085, 0.64}, {0.06, 0.73}, {0.001, 0.76}}, 9, [&](Vec3& p) { p.z *= p.y > 0.42 * b.z ? 0.4 : 1; });
}
void rollingPin(const Bench& b) {
  b.turned(b.handle, {{0.001, -0.2}, {0.032, -0.18}, {0.036, -0.06}, {0.03, 0.02}, {0.03, 0.05}});
  b.turned(b.handle, {{0.03, 0.62}, {0.034, 0.7}, {0.036, 0.8}, {0.001, 0.86}});
  b.turned(b.end, {{0.001, 0.05}, {0.08, 0.05}, {0.09, 0.08}, {0.09, 0.59}, {0.08, 0.62}, {0.001, 0.62}}, 14);
}
void knife(const Bench& b) {
  b.grip(0.42);
  sheet(b.k.sink(b.end), 6, 8, [&](double u, double v, Vec3& p) {
    const double a = u < 0.5 ? u * 2 : 2 - u * 2, w = lerp(-0.02, 0.1 * pow(1 - v, 0.45) + 0.005, a);
    p.set((u < 0.5 ? 1 : -1) * 0.009 * b.z * (1 - a), (0.1 + 0.6 * v) * b.z, w * b.z).applyMatrix4(b.m);
  }, [&] { return b.skin; }, Vec3(1, 0, 0).transformDirection(b.m));
}
void spanner(const Bench& b) {
  b.wire(b.end, {{0, -0.28, 0}, {0, 0.1, 0}, {0, 0.46, 0}}, 0.022, 0.045);
  // (its jaws, one wider than the other)
  for (const V3& o : {V3{0.56, 1, 0.75}, V3{-0.36, -1, 0.95}}) b.wire(b.end, filled(9, [&](int i) {
    const double a = PI * (0.5 + 2 * o[2] * (i / 8.0 - 0.5) + 1);
    return V3{cos(a) * 0.09, o[0] + o[1] * sin(a) * 0.09, 0};
  }), 0.026, 0.036);
}
void hammer(const Bench& b) {
  b.turned(b.handle, {{0.001, -0.3}, {0.038, -0.29}, {0.044, -0.15}, {0.03, 0.1}, {0.032, 0.52}, {0.001, 0.53}});
  b.turned(b.end, {{0.001, -0.17}, {0.062, -0.17}, {0.068, -0.15}, {0.066, -0.08}, {0.042, -0.05}, {0.05, 0.05}, {0.036, 0.1}, {0.012, 0.19}, {0.001, 0.19}}, b.tipped(0, 0.46, 0, 90), 12);
}
void driver(const Bench& b) {
  b.turned(b.handle, {{0.001, -0.3}, {0.045, -0.29}, {0.062, -0.22}, {0.05, -0.14}, {0.06, -0.02}, {0.05, 0.06}, {0.026, 0.09}, {0.001, 0.09}}, 12, [](Vec3& p, double a) { const double w = 1 - 0.09 * (0.5 + 0.5 * cos(a * 6)); p.x *= w, p.z *= w; });
  b.turned(b.end, {{0.018, 0.08}, {0.018, 0.5}, {0.03, 0.58}, {0.028, 0.63}, {0.001, 0.64}}, 8, [&](Vec3& p) { if (p.y > 0.54 * b.z) p.z *= 0.3; });
}
void oilCan(const Bench& b) {
  b.turned(b.end, {{0.001, -0.08}, {0.14, -0.08}, {0.15, -0.05}, {0.13, 0.1}, {0.05, 0.22}, {0.035, 0.24}, {0.001, 0.24}}, 14);
  b.wire(b.end, {{0, 0.22, 0}, {0, 0.42, 0}, {0, 0.62, 0.08}, {0, 0.72, 0.18}}, 0.014);
  b.wire(b.handle, {{0, 0.16, -0.07}, {0, 0.14, -0.2}, {0, 0.0, -0.22}, {0, -0.05, -0.13}}, 0.018);
}
void saw(const Bench& b) {
  b.wire(b.handle, {{0, -0.05, 0.05}, {0, -0.22, 0.05}, {0, -0.25, -0.06}, {0, -0.08, -0.09}, {0, 0.0, -0.05}, {0, 0.0, 0.05}}, 0.028);
  for (const int g : {1, -1}) sheet(b.k.sink(b.end), 14, 3, [&](double u, double v, Vec3& p) {
    const double w = lerp(0.11, 0.05, v), tooth = u > 0.9 ? 0.028 * mod(fx::round(v * 14), 2) : 0;
    p.set(g * 0.006 * b.z, (-0.02 + 0.72 * v) * b.z, lerp(-0.07, w - 0.05 + tooth, u) * b.z).applyMatrix4(b.m);
  }, [&] { return b.skin; }, Vec3(g, 0, 0).transformDirection(b.m));
}
void drumstick(const Bench& b) { b.turned(b.handle, {{0.001, -0.3}, {0.024, -0.29}, {0.024, 0.3}, {0.015, 0.54}, {0.03, 0.6}, {0.026, 0.66}, {0.001, 0.68}}, 8); }
void maraca(const Bench& b) {
  b.turned(b.handle, {{0.001, -0.3}, {0.036, -0.29}, {0.026, -0.1}, {0.028, 0.22}});
  b.turned(b.end, {{0.026, 0.2}, {0.1, 0.28}, {0.145, 0.4}, {0.13, 0.53}, {0.06, 0.61}, {0.001, 0.62}}, 14);
  hoop(b.k, b.handle, b.m, 0.143 * b.z, 0.4 * b.z, {0.007 * b.z, 0.026 * b.z}, b.skin, 16);
}
void cymbal(const Bench& b) {
  b.wire(b.handle, {{0, -0.2, 0}, {0, 0.0, 0}, {0, 0.18, 0}}, 0.026);
  b.turned(b.end, {{0.001, 0.19}, {0.05, 0.2}, {0.075, 0.25}, {0.26, 0.285}, {0.262, 0.295}, {0.07, 0.27}, {0.045, 0.32}, {0.001, 0.33}}, 22);
}
void horn(const Bench& b) {
  b.wire(b.end, {{0, -0.28, 0}, {0, 0.1, 0}, {0, 0.4, 0}}, 0.02);
  b.turned(b.end, {{0.02, 0.36}, {0.03, 0.46}, {0.06, 0.58}, {0.13, 0.68}, {0.15, 0.7}, {0.12, 0.68}, {0.05, 0.58}, {0.001, 0.5}}, 16);
  b.turned(b.end, {{0.001, -0.34}, {0.03, -0.34}, {0.036, -0.32}, {0.018, -0.27}});
  b.wire(b.end, {{0, 0.3, 0}, {0, 0.32, 0.12}, {0, 0.1, 0.15}, {0, -0.1, 0.13}, {0, -0.1, 0.02}}, 0.018);
  for (const double y : {0.02, 0.09, 0.16}) b.wire(b.handle, {{0, y, -0.09}, {0, y, 0}, {0, y, 0.09}}, 0.024);
}
void handbell(const Bench& b) {
  b.turned(b.handle, {{0.001, -0.3}, {0.036, -0.29}, {0.042, -0.2}, {0.026, -0.08}, {0.03, 0.12}});
  b.turned(b.end, {{0.001, 0.12}, {0.05, 0.13}, {0.08, 0.22}, {0.09, 0.36}, {0.15, 0.48}, {0.155, 0.5}, {0.13, 0.48}, {0.08, 0.36}, {0.001, 0.2}}, 16);
  b.k.bead(b.end, b.at(0, 0.47, 0), 0.04 * b.z, b.skin, {.rows = 5, .cols = 8});
}
using Tool = void (*)(const Bench& b);
/** Something in every arm (eight at the most): along its end, on its back, tied on with a turn of `cord`. */
void armful(Kit& k, const std::array<Tool, 8>& tools, const Str& end, const Str& handle) {
  const TentSkel& s = skelOf(k);
  List<const ArmInfo*> all;
  for (const ArmInfo& a : s.arms) if (a.kind == "arm") all.push_back(&a);
  const int many = int(all.size());
  int next = 0;
  for (int i = 0; i < many; i++) {
    if (many > 8 && floor((i * 8.0) / many) == floor(((i - 1) * 8.0) / many)) continue;
    const ArmInfo& a = *all[i];
    constexpr double f = 0.9;
    const double z = 0.4 * clamp(a.long_ / 0.9, 0.42, 1.25);
    const V3 w = s.wide(a, f);
    const Mat4 m = held(k, a, f, w[1] + 0.03 * z);
    const Skin skin = s.skinOf(a, f);
    tools[next++ % 8]({k, m, z, skin, end, handle});
    // (two turns, round the grip and the arm)
    for (const double v : {-0.06, 0.06}) sweep(k.sink("cord"), filled(14, [&](int j) {
      const double q = (j / 14.0) * TAU;
      return at3(m, cos(q) * max(0.062 * z, w[0] * 1.12), v * z, sin(q) * (0.05 * z + w[1] + 0.004) - w[1]);
    }), 0.022 * z, skin, {.closed = true, .cols = 6});
  }
}
void cook(Kit& k) { armful(k, {ladle, whisk, pan, spoon, rollingPin, knife, spoon, pan}, "steel", "wood"); }
void mechanic(Kit& k) { armful(k, {spanner, hammer, driver, oilCan, saw, spanner, driver, hammer}, "steel", "grip"); }
void bandsman(Kit& k) { armful(k, {drumstick, drumstick, maraca, cymbal, horn, handbell, cymbal, maraca}, "brass", "wood"); }

void toque(Kit& k) {
  const Anchor& a = k.need("hat");
  const double R = a.r * 0.98;
  const Skin s = k.on(a.bone);
  const Mat4 m = shift(k.stand("hat", {.up = -R * 0.18}), 0, 0, 0, 4, 0, -7);
  lathe(k.sink("band"), sized(R, {{0.98, -0.2}, {1.03, -0.16}, {1.03, 0.44}, {0.99, 0.5}}), m, s, {.cols = k.n(28)});
  hoop(k, "band", m, R * 1.03, -R * 0.14, R * 0.04, s);
  // puffed out over the band, in pleats, and fallen to one side
  lathe(k.sink("cloth"), sized(R, {{1.0, 0.4}, {1.06, 0.54}, {1.36, 0.86}, {1.44, 1.2}, {1.26, 1.52}, {0.8, 1.68}, {0.3, 1.64}, {0, 1.62}}), m, s, {.cols = k.n(48), .warp = [&](Vec3& p, double q, int i) {
    const double w = 1 + 0.055 * cos(q * 12) * min(1.0, i / 2.0) * (i > 5 ? 0.4 : 1), e = min(1.0, i / 4.0);
    p.x = p.x * w + 0.16 * R * e;
    p.z = p.z * w + 0.05 * R * e;
    p.y -= 0.17 * e * max(0.0, p.x);
  }});
  k.bead("pin", at3(m, 0, R * 0.16, R * 1.05), {R * 0.12, R * 0.12, R * 0.06}, s, {.rows = 6, .cols = 10});
}
void diver(Kit& k) {
  const Anchor& a = k.need("hat");
  const double R = a.r * 1.12;
  const Skin s = k.on(a.bone);
  const Mat4 m = shift(k.stand("hat", {.up = -R * 0.36}), 0, 0, 0, 3, 0, 6);
  lathe(k.sink("brass"), sized(R, {{0.88, -0.1}, {0.92, 0.12}, {1.02, 0.4}, {1.0, 0.78}, {0.8, 1.14}, {0.42, 1.34}, {0, 1.38}}), m, s, {.cols = k.n(32)});
  // its collar, bolted down
  lathe(k.sink("dark"), sized(R, {{0.88, 0.1}, {1.2, 0.06}, {1.24, 0.0}, {1.2, -0.08}, {0.86, -0.12}}), m, s, {.cols = k.n(32)});
  const auto bolts = [&](int n, const Mat4& on, double r, double y, double size) {
    for (int i = 0; i < n; i++) { const double q = ((i + 0.5) / n) * TAU; k.bead("brass", at3(on, cos(q) * r, y, sin(q) * r), size, s, {.rows = 5, .cols = 7}); }
  };
  bolts(10, m, R * 1.09, R * 0.09, R * 0.065);
  hoop(k, "dark", m, R * 1.03, R * 0.42, R * 0.035, s);
  // a window ahead and one on each side, behind bars
  for (const auto& [way, size] : {V2{0, 1}, V2{78, 0.78}, V2{-78, 0.78}}) {
    const Mat4 f = shift(shift(m, 0, R * 0.7, 0, 0, way), 0, 0, R * 0.93, 84);
    const double r = R * 0.42 * size;
    lathe(k.sink("dark"), {{r * 1.24, -R * 0.14}, {r * 1.26, R * 0.06}, {r * 1.12, R * 0.12}, {r * 0.98, R * 0.08}, {r * 0.96, 0}}, f, s, {.cols = k.n(20)});
    lathe(k.sink("hose"), {{r, 0}, {0, 0}}, f, s, {.cols = k.n(14)});
    lathe(k.sink("glass"), {{r, R * 0.05}, {r * 0.7, R * 0.12}, {r * 0.3, R * 0.155}, {0, R * 0.16}}, f, s, {.cols = k.n(18)});
    if (way) for (const double e : {-0.35, 0.35}) k.cord("brass", {at3(f, e * r, R * 0.1, -r * 0.92), at3(f, e * r, R * 0.2, 0), at3(f, e * r, R * 0.1, r * 0.92)}, R * 0.026, s, {.cols = 6});
    else bolts(4, f, r * 1.16, R * 0.12, R * 0.05);
  }
  // where its air came from
  k.cord("brass", {at3(m, 0, R * 1.3, -R * 0.2), at3(m, 0, R * 1.52, -R * 0.26)}, R * 0.13, s);
  const Curve c = curve(mapped(List<V3>{{0, 1.5, -0.26}, {0, 1.72, -0.42}, {0.1, 1.66, -0.84}, {0.3, 1.3, -1.1}, {0.36, 0.95, -1.16}}, [&](const V3& h) { return at3(m, h[0] * R, h[1] * R, h[2] * R); }));
  sweep(k.sink("hose"), filled(34, [&](int i) { return c(i / 33.0); }), [&](double f) { return Girth(R * (0.085 + 0.018 * cos(f * 33 * PI))); }, s, {.cols = 8, .caps = true});
}
void topper(Kit& k) {
  const Anchor& a = k.need("hat");
  const double R = a.r * 0.86;
  const Skin s = k.on(a.bone);
  const Mat4 m = shift(k.stand("hat", {.up = -R * 0.12}), 0, 0, 0, 2, 0, -11);
  lathe(k.sink("silk"), sized(R, {{0.96, -0.12}, {1.02, 0}, {0.98, 0.5}, {0.99, 1.0}, {1.1, 1.5}, {1.12, 1.55}, {1.06, 1.59}, {0.5, 1.57}, {0, 1.56}}), m, s, {.cols = k.n(30)});
  // the brim, turned up at its sides
  lathe(k.sink("silk"), sized(R, {{0.94, 0.05}, {1.62, 0.04}, {1.67, 0.0}, {1.62, -0.045}, {0.94, -0.05}}), m, s, {.cols = k.n(36), .warp = [&](Vec3& p, double, int i) {
    constexpr double much[] = {0, 1, 1.08, 1, 0};
    p.y += (0.3 * pow(p.x / R, 2) - 0.1 * pow(p.z / R, 2)) * R * 0.5 * much[i];
  }});
  lathe(k.sink("band"), sized(R, {{1.0, 0.05}, {1.045, 0.07}, {1.02, 0.36}, {0.97, 0.38}}), m, s, {.cols = k.n(30)});
  box(k.sink("card"), shift(shift(m, 0, R * 0.42, 0, 0, 38), 0, 0, R * 1.04, -4, 0, 14), {R * 0.36, R * 0.5, R * 0.025}, s);
  // a bow at its side
  const Mat4 b = shift(shift(m, 0, R * 0.21, 0, 0, -72), 0, 0, R * 1.07);
  for (const int g : {1, -1}) k.lock(at3(b, 0, 0, 0), Vec3(0.1 * g, g, 0.1).transformDirection(b), {.len = R * 0.34, .wide = R * 0.13, .thick = 0.4, .skin = SkinAt(s), .sink = "band", .belly = 0.65});
  k.bead("band", at3(b, 0, 0, R * 0.02), R * 0.08, s, {.rows = 5, .cols = 8});
}
void monocle(Kit& k) {
  const Plan& q = planOf(k.traits);
  const bool octopus = q.form == OCTOPUS;
  const Vec3 e = v3(q.eyeAt()), d = (octopus ? Vec3(0.56, 0.08, 0.82) : q.form == NAUTILUS ? Vec3(1, 0.05, 0.42) : Vec3(0.94, 0.15, 0.34)).normalize();
  const double R = q.eye * (1 + 0.12 * k.traits.toon);
  const Skin s = k.on("Head");
  const Mat4 m = facing(e.clone().addScaledVector(d, R * 0.62), d), f = m.clone().multiply(xf({0, 0, 0}, {PI / 2, 0, 0}));
  hoop(k, "gold", f, R * 1.12, 0, {R * 0.12, R * 0.09}, s, 24);
  lathe(k.sink("glass"), {{R * 1.08, 0}, {R * 0.8, R * 0.33}, {R * 0.4, R * 0.47}, {0, R * 0.5}}, f, s, {.cols = k.n(20)});
  // a chain of links from its rim down to the neck
  const Vec3 a = at3(m, R * 0.8, -R * 0.86, 0);
  const Anchor& n = k.need("neck");
  const Onto b = k.flesh.onto(n.at.clone().add(octopus ? Vec3(0.9 * n.r, -0.1 * n.r, 0.5 * n.r) : Vec3(0.8 * n.r, -0.8 * n.r, 0)), true);
  const Vec3 end = b.p.clone().addScaledVector(b.n, R * 0.08);
  const Curve c = curve({a, a.clone().lerp(b.p, 0.5).add({R * 0.45, -R * 0.75, R * 0.2}), end});
  constexpr int N = 13;
  for (int i = 0; i < N; i++) {
    Vec3 p = c((i + 0.5) / N), t = c((i + 1.0) / N).sub(c(double(i) / N));
    const Onto g = k.flesh.onto(p, true);
    const double l = t.length();
    p.addScaledVector(g.n, max(0.0, R * 0.08 - p.clone().sub(g.p).dot(g.n)));
    t.normalize();
    const Vec3 u = Vec3().crossVectors(t, i % 2 ? Vec3(0, 0, 1) : Vec3(1, 0, 0.3)).normalize();
    sweep(k.sink("gold"), filled(8, [&](int j) { return p.clone().addScaledVector(t, cos((j / 8.0) * TAU) * l * 0.72).addScaledVector(u, sin((j / 8.0) * TAU) * l * 0.4); }), R * 0.035, s, {.closed = true, .cols = 5});
  }
  k.bead("gold", end, R * 0.13, s, {.rows = 5, .cols = 8});
}
void moustache(Kit& k) {
  // (under the eyes; those that go head first wear it on the brow, where it can be seen)
  const Plan& q = planOf(k.traits);
  const double h = q.h;
  const bool octopus = q.form == OCTOPUS, house = q.form == NAUTILUS;
  const Vec3 n = Vec3(0, octopus ? 0 : house ? 0.62 : 1, octopus ? 1 : house ? 1 : 0.3).normalize(), u(0, n.z, -n.y);
  const double z = (octopus ? 1 : house ? 0.8 : 0.6) * h;
  const Skin s = k.on("Head");
  const Vec3 o = orElse(k.flesh.hit(octopus ? q.on(0, 0.44, 0) : V3{0, q.y + (house ? 0.03 * h : 0), house ? 0.1 * h : 0.13}, n, 1, true), Vec3());
  const auto at = [&](double x, double y, double d) { return o.clone().add({x * z, 0, 0}).addScaledVector(u, y * z).addScaledVector(n, d * z); };
  k.sides([&](int g) {
    for (int i = 0; i < 5; i++) {
      const double v = i / 4.0, w = 0.017 * (1 - 0.35 * abs(v - 0.4));
      const Curve line = curve(mapped(List<V3>{{0.004, 0.012 - 0.018 * v, 0.01}, {0.05, 0.006 - 0.03 * v, 0.024}, {0.11, -0.022 - 0.014 * v, 0.02}, {0.165, -0.012 - 0.004 * v, 0.002}, {0.192 - 0.01 * v, 0.03 - 0.01 * v, -0.002}, {0.172, 0.052 - 0.012 * v, 0.006}, {0.156, 0.036, 0.01}}, [&](const V3& p) { return at(g * p[0], p[1], p[2]); }));
      sweep(k.sink("hair"), filled(22, [&](int j) { return line(j / 21.0); }), [&](double f) { return Girth(w * z * pow(sin(PI * clamp(0.16 + 0.82 * f, 0, 1)), 0.8) + 0.0012); }, s, {.cols = 6, .caps = true});
    }
  });
  k.bead("hair", at(0, 0.002, 0.018), 0.014 * z, s, {.rows = 5, .cols = 7});
}
void pearls(Kit& k) {
  const Anchor& a = k.need("neck");
  const double r = a.r * 0.1;
  constexpr int n = 30;
  // (how much of a place is at the front, `f` round from the back)
  const auto ahead = [](double f) { return max(0.0, -cos(f * TAU)); };
  struct Row { double d, off, low; };
  for (const Row& o : {Row{0.12, r * 0.7, 0}, Row{-0.12, r * 0.85, 0.3}}) {
    List<RingPoint> c = k.ring(a.at.clone().addScaledVector(a.ahead, o.d * a.r), a.ahead, 60, o.off);
    const double many = c.size();
    c.push_back(c[0]);
    const Curve pts = curve(mapped(c, [&](const RingPoint& q, int i) { return q.p.clone().addScaledVector(a.ahead, -o.low * a.r * pow(ahead(i / many), 2.2)); }));
    for (int i = 0; i < n; i++) {
      Vec3 p = pts(double(i) / n);
      const Onto e = k.flesh.onto(p, true);
      p.addScaledVector(e.n, max(0.0, r * 0.75 - p.clone().sub(e.p).dot(e.n)));
      k.bead("pearls", p, r * (0.86 + 0.34 * pow(ahead(double(i) / n), 2)), k.skinAt(p), {.rows = 6, .cols = 9});
      if (!o.low || i != n / 2) continue;
      // the drop under the longer one
      const Mat4 m = hang(k, p, a.ahead.clone().negate(), r * 3, r);
      const Skin w = k.skinAt(p);
      k.bead("gold", at3(m, 0, -r * 1.2, 0), r * 0.5, w, {.rows = 5, .cols = 8});
      k.bead("drop", at3(m, 0, -r * 2.7, 0), {r * 1.25, r * 1.5, r * 1.25}, w, {.rows = 8, .cols = 12, .warp = [](Vec3& v) { if (v.y > 0) { const double f = 1 - 0.55 * v.y * v.y; v.x *= f, v.z *= f; } }});
    }
  }
}
void key(Kit& k) {
  const Anchor& a = k.need("neck");
  const double r = a.r * 0.055;
  const List<RingPoint> c = k.ring(a.at, a.ahead, 36, r);
  const double n = c.size();
  const List<Vec3> pts = mapped(c, [&](const RingPoint& q, int i) {
    const double w = pow(max(0.0, -cos((i / n) * TAU)), 3);
    const Vec3 p = q.p.clone().addScaledVector(a.ahead, -0.3 * a.r * w);
    const Onto e = k.flesh.onto(p, true);
    return w > 0.02 ? e.p.clone().addScaledVector(e.n, r * 1.1) : p;
  });
  sweep(k.sink("cord"), pts, r, [&](const Vec3& p) { return k.trunkAt(p); }, {.closed = true, .cols = 6});
  const Vec3& low = front(pts);
  const Skin s = k.trunkAt(low);
  const double z = a.r * 0.72;
  const Mat4 m = shift(hang(k, low, a.ahead.clone().negate(), z, z * 0.12), 0, -z * 0.16, 0);
  // an old key: a bow of three rings, a collar, a bit with a notch
  for (const auto& [x, y] : {V2{0, 0.1}, V2{-0.15, -0.1}, V2{0.15, -0.1}}) hoop(k, "iron", m.clone().multiply(xf({x * z, y * z, 0}, {PI / 2, 0, 0})), 0.13 * z, 0, 0.042 * z, s, 14);
  k.cord("iron", {at3(m, 0, -0.18 * z, 0), at3(m, 0, -0.6 * z, 0), at3(m, 0, -1.02 * z, 0)}, 0.06 * z, s, {.cols = 7});
  for (const double y : {-0.24, -0.31, -1.0}) k.bead("iron", at3(m, 0, y * z, 0), {0.095 * z, 0.036 * z, 0.095 * z}, s, {.rows = 5, .cols = 10});
  for (const auto& [y, l] : {V2{-0.74, 0.26}, V2{-0.83, 0.17}, V2{-0.92, 0.26}}) box(k.sink("iron"), m.clone().multiply(xf({l * z * 0.5, y * z, 0})), {l * z, 0.1 * z, 0.06 * z}, s);
}
void bowtie(Kit& k) {
  const Anchor& a = k.need("neck");
  const double wide = a.r * 0.2, z = a.r * 0.78;
  const List<RingPoint> out = k.strap("silk", a.at, a.ahead, {.wide = wide, .thick = a.r * 0.05, .skin = k.skinAt});
  const RingPoint& c = front(out);
  const Skin s = k.skinAt(c.p);
  const Vec3 y = a.ahead.clone().addScaledVector(c.n, -a.ahead.dot(c.n)).normalize(), x = Vec3().crossVectors(y, c.n);
  const Mat4 m = Mat4().makeBasis(x, y, c.n).setPosition(c.p.clone().addScaledVector(c.n, z * 0.08));
  buckle(k, "clip", out[int(fx::round(out.size() * 0.12))], wide * 0.9, a.ahead, SkinAt(k.skinAt(out[0].p)));
  // two loops on each side one over the other, folded in where the knot has them
  struct Loop { double l, back, h; };
  for (const int g : {1, -1}) for (const Loop& o : {Loop{1.0, -0.1, 0.44}, Loop{0.86, 0.05, 0.38}}) {
    // (a place of its cloth: `f` 1 on its front, -1 on its back, 0 between them)
    const auto at = [&](double u, double v, double f) {
      const double H = lerp(0.1, o.h, pow(v, 0.7)) * (1 - 0.1 * smoothstep(0.85, 1, v)), pleat = 0.035 * cos((u - 0.5) * 19) * (1 - 0.75 * v);
      return at3(m, g * o.l * z * v, (u - 0.5) * 2 * H * z, (o.back + 0.12 * sin(PI * v) * (1 - pow(2 * u - 1, 2)) * f + pleat + f * 0.02) * z);
    };
    for (const int f : {1, -1}) sheet(k.sink("silk"), 8, 10, [&](double u, double v, Vec3& p) { p = at(u, v, f); }, [&] { return s; }, c.n.clone().multiplyScalar(f));
    k.cord("silk", mapped(List<V2>{{0, 0}, {0.5, 0}, {1, 0}, {1, 0.25}, {1, 0.5}, {1, 0.75}, {1, 1}, {0.5, 1}, {0, 1}}, [&](const V2& e) { return at(e[1], e[0], 0); }), z * 0.022, s, {.cols = 5});
    if (o.back > 0) for (const auto& [u, v] : {V2{0.5, 0.42}, V2{0.24, 0.66}, V2{0.76, 0.66}, V2{0.5, 0.84}}) k.bead("dots", at(u, v, 1), z * 0.05, s, {.rows = 4, .cols = 8});
  }
  k.bead("silk", at3(m, 0, 0, z * 0.05), {z * 0.15, z * 0.17, z * 0.13}, s, {.rows = 7, .cols = 12});
}
/** What is on every arm of the sort 'arm', with its number among them. */
template <class F> void eachArm(const TentSkel& s, F draw) { int i = 0; for (const ArmInfo& a : s.arms) if (a.kind == "arm") draw(a, i++); }
void socks(Kit& k) {
  const TentSkel& s = skelOf(k);
  eachArm(s, [&](const ArmInfo& a, int i) {
    constexpr double from = 0.6;
    const double off = max(0.004, s.wide(a, 0.7)[0] * 0.13);
    sleeve(k, a, i % 2 ? "other" : "wool", from, 1, off, {.end = true, .rows = k.n(14), .cols = 14});
    // a turned-down cuff, two hoops, and the toe
    sleeve(k, a, "heel", from - 0.012, from + 0.045, off * 1.75, {.rows = 3, .cols = 14});
    for (const double f : {0.72, 0.79}) sleeve(k, a, "heel", f, f + 0.026, off * 1.28, {.rows = 2, .cols = 14});
    sleeve(k, a, "heel", 0.93, 1, off * 1.3, {.end = true, .rows = 3, .cols = 14});
  });
}
void bangles(Kit& k) {
  const TentSkel& s = skelOf(k);
  eachArm(s, [&](const ArmInfo& a, int i) {
    const Doubles at = i % 3 == 1 ? Doubles{0.5, 0.545, 0.66} : i % 3 ? Doubles{0.56, 0.7} : Doubles{0.5, 0.6, 0.64};
    for (int j = 0; j < int(at.size()); j++) {
      const double f = at[j], r = max(0.0035, s.wide(a, f)[0] * (j % 2 ? 0.15 : 0.24));
      const List<RingPoint> pts = band(k, a, "gold", f, {.off = r * 0.7, .r = j % 2 ? Two(r) : Two(r * 0.75, r * 1.5), .cols = 16});
      // stones on the wide ones, little balls along the thin ones
      const Skin skin = s.skinOf(a, f);
      const int n = int(pts.size());
      const auto over = [&](int q, double up) { return pts[q].p.clone().addScaledVector(pts[q].n, up); };
      if (j % 2) for (int q = 0; q < n; q += 2) k.bead("gold", over(q, r), r * 0.7, skin, {.rows = 4, .cols = 6});
      else for (const double e : {0.0, 0.17, 0.83}) k.bead("stone", over(int(fx::round(n * e)) % n, r * 0.6), e ? r * 0.9 : r * 1.35, skin, {.rows = 5, .cols = 8});
    }
  });
}

List<WearDef> wardrobe() {
  return {
    {
      .id = "octopus-toque", .label = "Cook's toque", .about = "Eight arms, one kitchen, and nobody else is allowed in it.", .slot = "head",
      .channels = {{"cloth", {"cloth", "#f7f4ec"}}, {"band", {"cloth", "#e6e0d2"}}, {"pin", {"metal", "#d9a441"}}}, .build = toque,
    },
    {
      .id = "octopus-diver", .label = "Diver's helmet", .about = "Brass, with three windows. It has heard that people wear these to see octopuses.", .slot = "head",
      .channels = {{"brass", {"metal", "#c98f3c"}}, {"dark", {"metal", "#7a5630"}}, {"glass", {"glass", "#a9dbe2", 0.45}}, {"hose", {"leather", "#3a3434"}}}, .build = diver,
    },
    {
      .id = "octopus-topper", .label = "Top hat", .about = "Silk, brushed the right way, with a ticket in the band for a play it left early.", .slot = "head",
      .channels = {{"silk", {"cloth", "#26262e"}}, {"band", {"cloth", "#a83a3a"}}, {"card", {"cloth", "#f0e4c4"}}}, .build = topper,
    },
    {
      .id = "octopus-monocle", .label = "Monocle", .about = "For contracts. It has signed with five arms at once and regretted none of them.", .slot = "face",
      .channels = {{"gold", {"metal", "#d9b04a"}}, {"glass", {"glass", "#d6eef2", 0.35}}}, .build = monocle,
    },
    {
      .id = "octopus-moustache", .label = "Grand moustache", .about = "Waxed every morning by whichever two arms are up first.", .slot = "face",
      .channels = {{"hair", {"knit", "#4a2f22"}}}, .build = moustache,
    },
    {
      .id = "octopus-pearls", .label = "Pearl necklace", .about = "Two rows, from oysters that owed it a favour.", .slot = "neck",
      .channels = {{"pearls", {"plastic", "#f4ecdf"}}, {"gold", {"metal", "#d9b04a"}}, {"drop", {"plastic", "#e6b7b0"}}}, .build = pearls,
    },
    {
      .id = "octopus-key", .label = "Key on a cord", .about = "It fits a chest. The chest is not where the map says.", .slot = "neck",
      .channels = {{"cord", {"leather", "#5a3d28"}}, {"iron", {"metal", "#b98a3e"}}}, .build = key,
    },
    {
      .id = "octopus-bowtie", .label = "Bow tie", .about = "Tied by itself, in one second, behind its back.", .slot = "neck",
      .channels = {{"silk", {"cloth", "#2f5f8f"}}, {"dots", {"cloth", "#f2ead8"}}, {"clip", {"metal", "#c9b27a"}}}, .build = bowtie,
    },
    {
      .id = "octopus-socks", .label = "Eight socks", .about = "Knitted by its aunt, who can count to eight but has only the two colours.", .slot = "feet",
      .channels = {{"wool", {"knit", "#c8473c"}}, {"heel", {"knit", "#f1e6cf"}}, {"other", {"knit", "#3f7a8c"}}}, .for_ = {"octopus", "starfish"}, .build = socks,
    },
    {
      .id = "octopus-bangles", .label = "Bangles", .about = "Gold and turquoise, three to an arm on the side it shows to people.", .slot = "feet",
      .channels = {{"gold", {"metal", "#dcae45"}}, {"stone", {"plastic", "#35a89c"}}}, .for_ = {"octopus", "starfish"}, .build = bangles,
    },
    {
      .id = "octopus-cook", .label = "Everything a cook needs", .about = "Ladle, whisk, pan, spoon, pin, knife: dinner for forty, single-handed.", .slot = "back",
      .channels = {{"steel", {"metal", "#b9bec4"}}, {"wood", {"leather", "#a9713f"}}, {"cord", {"cloth", "#f0e4c8"}}}, .build = cook,
    },
    {
      .id = "octopus-mechanic", .label = "A tool in every arm", .about = "It does the brakes, the lamps and the oil at the same time, and hands itself the spanner.", .slot = "back",
      .channels = {{"steel", {"metal", "#aab3ba"}}, {"grip", {"plastic", "#d6502f"}}, {"cord", {"leather", "#3a3532"}}}, .build = mechanic,
    },
    {
      .id = "octopus-band", .label = "One-octopus band", .about = "Drumsticks, maracas, cymbals, a horn and a bell. It plays everything except quietly.", .slot = "back",
      .channels = {{"brass", {"metal", "#d9a93f"}}, {"wood", {"plastic", "#b8452f"}}, {"cord", {"cloth", "#33507a"}}}, .build = bandsman,
    },
  };
}

SpeciesDef species() {
  return {
    .id = "octopus",
    .label = "Octopus",
    .about = "Eight arms round a clever head, and its kin that swim: reef and deep-sea octopuses, squid, cuttlefish and the nautilus in its shell.",
    .group = "water",
    .plan = "tentacled",
    .scale = 0.62,
    .sliders = {
      {"head", {"Head and mantle", 0.7, 1.5}},
      {"mantle", {"Length of the mantle", 0.55, 1.5}},
      {"stoutness", {"Width of the mantle", 0.7, 1.4}},
      {"arms", {"Length of the arms", 0.5, 1.7}},
      {"stout", {"Thickness of the arms", 0.55, 1.8}},
      {"clubs", {"Its two long arms", 0.6, 1.5}},
      {"tall", {"How high it stands", 0.8, 1.6}},
      {"eyes", {"Eyes", 0.7, 1.8}},
      {"web", {"Web between the arms", 0.3, 3.3}},
      {"fins", {"Fins", 0.5, 1.6}},
      {"ears", {"Ear fins", 0, 1.6, 0}},
    },
    .options = {
      {"form", {"Kind", {"octopus", "squid", "cuttlefish", "nautilus"}}},
      {"skin", {"Skin", {"smooth", "warty", "spiky"}}},
      {"temper", {"Look", {"knowing", "wide", "grim"}}},
      {"mood", {"Mood of its rings", {"calm", "angry"}}},
      {"light", {"Lights", {"none", "glow"}}},
    },
    .patterns = {"mottled", "plain", "spotted", "rings", "banded", "zebra", "flecked"},
    .shapedBy = {"pattern"},
    .colors = {{"skin", "#c4552f"}, {"dark", "#7d2a24"}, {"pale", "#f0c08a"}, {"light", "#f3cfae"}, {"suckers", "#f7e2cb"}, {"eyes", "#e6b93e"}, {"siphon", "#3a1a1c"}, {"glow", "#35b6ff"}, {"shell", "#f2e4cc"}, {"stripe", "#b0472a"}, {"pearl", "#e9dcc8"}},
    .breeds = {
      {"reef", {.label = "Reef octopus", .about = "Brick red and mottled, with horns over its eyes when it feels like it.", .options = {{"skin", "warty"}}}},
      {"giant", {
        .label = "Giant octopus", .about = "As wide as a boat is long, and gentle.", .size = 3.4,
        .body = {{"head", 1.14}, {"mantle", 1.12}, {"stoutness", 1.18}, {"arms", 1.35}, {"stout", 1.35}, {"tall", 1.15}, {"eyes", 1.08}}, .options = {{"skin", "warty"}}, .pattern = "mottled",
        .colors = {{"skin", "#a8402f"}, {"dark", "#7c2a2c"}, {"pale", "#c9694c"}, {"light", "#f0c4b4"}, {"suckers", "#f5dcd4"}}, .manner = {.tempo = 0.75},
      }},
      {"bluering", {
        .label = "Blue-ringed octopus", .about = "As small as a hand and as polite, until its rings light up.", .size = 0.34,
        .body = {{"head", 1.06}, {"mantle", 0.92}, {"arms", 0.7}, {"stout", 0.86}, {"eyes", 1.1}}, .options = {{"skin", "warty"}}, .pattern = "rings",
        .colors = {{"skin", "#e3b04a"}, {"dark", "#6e4a22"}, {"pale", "#f4dc9a"}, {"light", "#f7e6bd"}, {"suckers", "#fbf0d6"}, {"eyes", "#f2d980"}},
      }},
      {"mimic", {
        .label = "Mimic octopus", .about = "Long thin arms in brown and white bands: it can be a snake, a sole or a star.", .size = 0.8,
        .body = {{"head", 0.78}, {"mantle", 0.9}, {"arms", 1.55}, {"stout", 0.68}, {"eyes", 1.05}, {"tall", 1.05}}, .options = {{"skin", "warty"}}, .pattern = "banded",
        .colors = {{"skin", "#f1e2c4"}, {"dark", "#6b3a22"}, {"pale", "#fff4dd"}, {"light", "#f8ecd4"}, {"suckers", "#fffaf0"}, {"eyes", "#d9b25a"}},
      }},
      {"dumbo", {
        .label = "Dumbo octopus", .about = "From the deep: it flies on two fins like ears, in a bell of its own web.", .size = 0.5,
        .body = {{"head", 1.12}, {"mantle", 0.72}, {"arms", 0.66}, {"stout", 0.9}, {"eyes", 1.2}, {"web", 2.9}, {"ears", 1.15}}, .options = {{"skin", "smooth"}, {"temper", "wide"}}, .pattern = "plain",
        .colors = {{"skin", "#f2a08e"}, {"dark", "#d8706e"}, {"pale", "#ffd6c2"}, {"light", "#ffe1cf"}, {"suckers", "#fff1e4"}, {"eyes", "#58b7c4"}},
      }},
      {"baby", {
        .label = "Baby octopus", .about = "All head and eyes, and not yet sure which arm is which.", .size = 0.24,
        .body = {{"head", 1.3}, {"mantle", 0.72}, {"arms", 0.55}, {"stout", 0.95}, {"eyes", 1.42}, {"tall", 0.95}}, .options = {{"skin", "smooth"}, {"temper", "wide"}}, .pattern = "spotted",
        .colors = {{"skin", "#f28a5c"}, {"dark", "#cf5a3c"}, {"pale", "#ffd3a8"}, {"light", "#ffe2c6"}, {"suckers", "#fff0df"}}, .manner = {.tempo = 1.25},
      }},
      {"kraken", {
        .label = "Kraken", .about = "The old one from the trench, thorned and lit from below.", .size = 9,
        .body = {{"head", 1.05}, {"mantle", 1.3}, {"arms", 1.5}, {"stout", 1.65}, {"stoutness", 1.12}, {"tall", 1.4}, {"eyes", 1.25}, {"web", 1.3}}, .options = {{"skin", "spiky"}, {"temper", "grim"}, {"light", "glow"}}, .pattern = "mottled",
        .colors = {{"skin", "#2f5a5c"}, {"dark", "#1c2f3c"}, {"pale", "#5f9a86"}, {"light", "#7fae98"}, {"eyes", "#ffd24a"}, {"glow", "#8dffcf"}}, .manner = {.tempo = 0.7},
      }},
      {"squid", {
        .label = "Reef squid", .about = "A torpedo with fins, two long arms and a big round eye.", .size = 0.75, .body = {{"fins", 1.3}}, .options = {{"form", "squid"}}, .pattern = "flecked",
        .colors = {{"skin", "#f0c2ae"}, {"dark", "#b8443c"}, {"pale", "#fbe9dc"}, {"light", "#fff2e8"}, {"suckers", "#fffaf2"}, {"eyes", "#7cc3c0"}},
      }},
      {"cuttlefish", {
        .label = "Cuttlefish", .about = "It hovers on a rippling hem and wears whatever pattern the day asks for.", .size = 0.7, .options = {{"form", "cuttlefish"}}, .pattern = "zebra",
        .colors = {{"skin", "#8a5a3c"}, {"dark", "#523222"}, {"pale", "#f3e2c4"}, {"light", "#e9d5b8"}, {"suckers", "#fff3df"}, {"eyes", "#d8c06a"}},
      }},
      {"nautilus", {
        .label = "Nautilus", .about = "A house in flames of rust, and somebody very old at its door.", .size = 0.55, .options = {{"form", "nautilus"}}, .pattern = "plain",
        .colors = {{"skin", "#e8b890"}, {"dark", "#a8553a"}, {"pale", "#fbe6cc"}, {"light", "#fbe6cc"}, {"eyes", "#f0ddb0"}}, .manner = {.tempo = 0.85},
      }},
    },
    .skeleton = skeleton,
    .lidShut = 104,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = {
      {"sucker", {"skin", "suckers"}}, {"lamp", {"glow", "glow"}}, {"pearl", {"plastic", "pearl"}}, {"inside", {"leather", "#4a2a22"}},
      {"ball1", {"plastic", "#d8433a"}}, {"ball2", {"plastic", "#3f8fc0"}}, {"ball3", {"plastic", "#eebf3a"}}, {"jar", {"glass", "#bfe6e2", 0.32}}, {"cap", {"metal", "#c9a24a"}}, {"ink", {"skin", "#2a2433"}},
    },
    .fine = [](double x, double y, double z, Kit& k) { const V3 e = planOf(k.traits).eyeAt(); return hypot(abs(x) - e[0], y - e[1], z - e[2]) < 0.16 ? 1.5 : 1; },
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

Mat4 shift(const Mat4& m, double x, double y, double z, double rx, double ry, double rz) { return m.clone().multiply(xf({x, y, z}, {(rx * PI) / 180, (ry * PI) / 180, (rz * PI) / 180})); }
void hoop(Kit& k, std::string_view channel, const Mat4& m, double R, double y, const Girth& r, const Skin& skin, int n) {
  const int c = k.n(n);
  sweep(k.sink(channel), filled(c, [&](int i) { return at3(m, cos((double(i) / c) * TAU) * R, y, sin((double(i) / c) * TAU) * R); }), r, skin, {.closed = true, .cols = 6, .up = Vec3(0, 1, 0).transformDirection(m)});
}

}  // namespace fx::animals::octopus

namespace fx {
void bring_animals_species_octopus() {
  bring_animals_clips_tentacled();
  animals::registerSpecies(animals::octopus::species());
}
}  // namespace fx
