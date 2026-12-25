#include "../../core/prims.h"
#include "../clips/quadruped.h"
#include "../gait.h"
#include "../pouched.h"
#include "../prowlers.h"
#include "../wear.h"

namespace fx::animals {

namespace {

using namespace quadruped_clips;
using namespace prowlers;
using pouched::frame;
using pouched::longer;

/** Low, long and broad, elbows out, the belly all but on the ground: a mole at one end, a beaver at the other, and something else in front. One unit is 58 cm. */
const QuadJoints& JOINTS() {
  static const QuadJoints q{
    .body = {0.158, 0}, .loin = {0.162, -0.1}, .hips = {0.146, -0.205}, .chest = {0.15, 0.1},
    .neck = {{0.15, 0.168}, {0.153, 0.203}}, .head = {0.156, 0.235}, .jaw = {0.146, 0.27},
    .fore = {.x = 0.084, .foot = 0.112, .blade = {0.196, 0.135}, .shoulder = {0.142, 0.168}, .elbow = {0.1, 0.108}, .wrist = {0.034, 0.142}, .ball = {0.013, 0.172}},
    .hind = {.x = 0.08, .foot = 0.106, .hip = {0.132, -0.212}, .knee = {0.1, -0.142}, .hock = {0.028, -0.252}, .ball = {0.014, -0.196}},
  };
  return q;
}
/** The paddle behind, against the hips [up, behind]. */
const List<YZ> TAIL{{0.0, -0.1}, {-0.014, -0.165}, {-0.03, -0.232}, {-0.046, -0.3}, {-0.058, -0.37}};
const Face& FACE() {
  static const Face f{
    .skull = {0.058, 0.043, 0.06}, .at = {0.03, 0.018}, .cheek = {.at = {0.032, 0.006, 0.026}, .r = {0.036, 0.036, 0.044}}, .brow = 0.45, .base = 0.062, .long_ = 0.128,
    .muzzle = {{-0.26, 0.013, 0.035, 0.022, 0.016}, {0.06, 0.0085, 0.036, 0.0145, 0.0108}, {0.4, 0.0045, 0.0535, 0.0092, 0.009}, {0.76, 0.003, 0.0625, 0.0078, 0.008}, {1, 0.0032, 0.0525, 0.0066, 0.0074}},
    .jaw = {{-0.6, -0.01, 0.031, 0.016}, {0.13, -0.0125, 0.03, 0.0084}, {0.5, -0.0125, 0.0435, 0.0066}, {0.88, -0.0115, 0.0445, 0.0056}}, .lips = {-0.02, -0.0035, -0.005},
    .eye = {0.035, 0.0475, 0.0475}, .eyeR = 0.0118, .dir = {0.82, 0.4, 1}, .lid = 8, .slant = 6,
    .ear = {.at = {0.045, 0.045, 0}, .way = {0, 1, 0}, .len = 0.01, .wide = 0.01, .face = {1, 0, 0}}, .nose = {0.01, 0.0045, 0},
  };
  return f;
}
/** What `made` keeps by an animal: the family's own `Build` is there as well. */
struct Billed { Build m; };
/** (it has no ears to be seen, and so no joints for them) */
const Build& made(const Traits& t) {
  static const Make make{
    .joints = [](const Traits&) {
      QuadJoints q = JOINTS();
      q.tail = mapped(TAIL, [&](const YZ& e) { return YZ{q.hips[0] + e[0], q.hips[1] + e[1]}; });
      return q;
    },
    // (the bill is as wide as its slider has it from where it leaves the face)
    .face = [](const Traits& t) {
      Face f = FACE();
      const auto wide = [&](double along, double w) { return lerp(w, w * t.body["bill"], smoothstep(0, 0.4, along)); };
      for (auto& e : f.muzzle) e.wide = wide(e.along, e.wide);
      for (auto& e : f.jaw) e.wide = wide(e.along, e.wide);
      return f;
    },
    .big = 1.16,
  };
  return t.kept.get<Billed>([&] {
    Traits eared = t;
    eared.body["ears"] = 1;
    Billed b{build(eared, make)};
    b.m.q.ear.clear();
    return b;
  }).m;
}

// ---- webbed feet -----------------------------------------------------------------------------------------------------------------------------------
/** Weights on the way from one place to another. */
Skin mixed(const Skin& a, const Skin& b, double f) {
  Skin s = a;
  for (size_t i = 0; i < s.size(); i++) s[i] = float(lerp(a[i], b[i], f));
  return s;
}
/** A skin from finger to finger, past their ends as only this animal has it, on the bones of the foot and of what is in front of it. */
void web(Kit& k, const Str& foot, double R, const Str& tip) {
  /** Where the five fingers of a webbed foot end, from the ball of it: degrees outward, and how far. */
  struct Finger { double deg, len; };
  static const Finger fan[] = {{-52, 0.82}, {-24, 0.98}, {4, 1}, {32, 0.92}, {62, 0.74}};
  constexpr int rows = 6, cols = 33;
  const double c = k.b("claws");
  k.sides([&](int s, const Str& side) {
    const V3 j0 = k.j(side + foot);
    const Skin base = k.on(side + foot), end = k.on(side + tip);
    const Vec3 o(j0[0], j0[1] * 0.8, j0[2]);
    const auto way = [&](double deg) { return Vec3(sin(deg * (PI / 180)) * s, 0, cos(deg * (PI / 180))); };
    // longest at the fingers, hollowed between them
    const auto far = [&](double deg) {
      double best = 0;
      for (const Finger& f : fan) { const double d = (deg - f.deg) / 15; best = max(best, f.len * (0.84 + 0.2 * exp(-d * d))); }
      return best * R * smoothstep(-100, -50, deg) * (1 - smoothstep(66, 112, deg));
    };
    const auto at = [&](int i, int j, double up) {
      const double deg = lerp(-68, 78, j / (cols - 1.0)), f = i / (rows - 1.0), r = lerp(0.14, 1, f) * far(deg);
      double rib = 0;
      for (const Finger& e : fan) rib = max(rib, exp(-pow((deg - e.deg) / 6, 2)));
      return Vec3(o.clone().addScaledVector(way(deg), r).add(Vec3(0, (0.0042 + 0.0035 * rib * (1 - 0.6 * f)) * up + 0.004 * sin(PI * f), 0)));
    };
    const auto skin = [&](double i) { return mixed(base, end, smoothstep(0.25, 0.75, i / (rows - 1))); };
    const List<Skin> skins = filled(rows, skin);
    for (double up : {1.0, -0.6}) {
      Floats P, H;
      for (int i = 0; i < rows; i++) for (int j = 0; j < cols; j++) {
        const Vec3 p = at(i, j, i == rows - 1 ? 0.12 * up : up);
        for (double v : {p.x, max(0.0015, p.y), p.z}) P.push_back(float(v));
        for (double v : {0.0, up, 0.0}) H.push_back(float(v));
      }
      addGrid(k.sink("web"), rows, cols, P, [&](int i, int) -> const Skin& { return skins[i]; }, {.hint = &H});
    }
    for (const Finger& e : fan) k.cord("finger", mapped(List<double>{0.16, 0.45, 0.8}, [&](double f) { return Vec3(o.clone().addScaledVector(way(e.deg), f * e.len * R).add(Vec3(0, 0.0055 + 0.003 * sin(PI * f), 0))); }), [&](double f) { return Girth(R * lerp(0.085, 0.055, f)); }, [&](const Vec3& p) { return skin((p.distanceTo(o) / R) * (rows - 1)); }, {.cols = 6});
    if (c > 0) for (const Finger& e : fan) {
      const Vec3 d = way(e.deg), a = o.clone().addScaledVector(d, 0.78 * e.len * R).add(Vec3(0, 0.0055, 0));
      k.spike("claw", {a, a.clone().addScaledVector(d, 0.011 * c).add(Vec3(0, 0.003, 0)), a.clone().addScaledVector(d, 0.021 * c).add(Vec3(0, -0.0035, 0))}, 0.0036, end, {.cols = 6, .steps = 4});
    }
  });
}

// ---- the four a species is made of -----------------------------------------------------------------------------------------------------------------
Skel skeleton(const Traits& t) { return bones(made(t)); }

void flesh(Kit& k) {
  const Build& m = made(k.traits);
  Flesh& f = k.flesh;
  const double hs = m.hs, F = k.b("fur"), pd = k.b("paddle");
  const auto wide = [&](double v) { return (0.04 + 0.038 * pow(sin(PI * clamp(0.1 + 0.76 * v, 0, 1)), 0.8)) * lerp(1, pd, smoothstep(0, 0.4, v)) * (v > 0.99 ? 0.55 : 1); };
  frame(k, m, {
    .bands = {{"Hips", -0.095, 0.014, 0.046, 0.06}, {"Hips", -0.025, 0.054, 0.098, 0.104}, {"Loin", 0, 0.062, 0.122, 0.124}, {"Body", 0.02, 0.062, 0.122, 0.124}, {"Chest", 0.03, 0.06, 0.108, 0.112}, {"Chest", 0.115, 0.05, 0.08, 0.088}},
    .neck = {{{0.078, 0.056, 0.064}, {0.07, 0.052, 0.056}, {0.06, 0.05, 0.044}}},
    .leg = 0.8,
    .muscle = 0.95,
    .fat = 0.009 * F,
    .paw = k.b("paws") * 0.9,
    .tail = [&](double v) { return Radius(wide(v), lerp(0.03, 0.0125, pow(v, 0.7))); },
    .cell = 0.0098,
  });
  // the leather goes back over the brow in a flap of its own, and there is a groove round it
  const V3 brow = m.h(0, 0.0325, m.F.base + 0.006);
  const double W = 0.041 * hs;
  f.tube({.part = "muzzle", .bones = {"Head"}, .keys = {
    {m.h(0, 0.017, m.z(0.16)), {0.03 * hs, 0.0075 * hs}},
    {{0, brow[1] - 0.004 * hs, brow[2]}, {W, 0.0068 * hs}},
    {m.h(0, 0.05, m.F.base - 0.0165), {W * 0.82, 0.0052 * hs}},
  }, .k = 0.006 * hs, .e = 2.2, .cap = 0.6});
  // (the two halves of the bill are thinner than a cell of the net)
  f.finer('y', m.h(0, -0.018, 0)[1], m.h(0, 0.014, 0)[1], clamp(3 / hs, 1.8, 3));
}

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Build& m = made(t);
  const QuadJoints& q = m.q;
  const V3 o = m.h(0, 0, 0), &E = m.F.eye;
  const double hy = o[1], hz = o[2], hs = m.hs, X = abs(p.x) / hs, Y = (p.y - hy) / hs, Z = (p.z - hz) / hs;
  const RGB &dark = c["dark"], &light = c["light"], &tan = c["tan"];
  const bool leg = p.part == "foreleg" || p.part == "hindleg", paw = p.part == "paw", muz = p.part == "muzzle" || p.part == "jaw", face = p.part == "head" || p.part == "cheek" || muz, tail = p.part == "tail", trunk = p.part == "trunk" || p.part == "neck";
  const double n = noise(p.x, p.y, p.z, 0.05, t.seed) - 0.5, j = face ? 0 : jag(p, 0.05, t.seed), ring = fringe(p, 9, t.seed), far = (Z - m.F.base) / m.long_, pen = strokes(p, 0.03, 0.0075, 0.7, 3);
  p.set(c["coat"]).mix(tan, 0.4 * pen).mix(dark, 0.5 * edge(p.round + 24 * j, 48, 14) * (leg || face ? 0 : 1)).mix(light, trunk ? 0.9 * p.under(-24 + 16 * j, 6) : leg ? 0.2 : 0);
  if (t.pattern == "banded" && trunk && p.round > -20) {
    const double v = (p.z - q.hips[1]) / 0.062, e = v - floor(v) + 0.1 * j;
    p.mix(dark, 0.6 * edge(e, 0.3, 0.1) * (1 - edge(e, 0.72, 0.1)) * edge(p.round, -8, 10));
  }
  if (t.pattern == "glow") p.mix(light, 0.75 * strokes(p, 0.05, 0.01, 0.42, 7)).mix(light, trunk || tail ? 0.8 * (1 - edge(cells(p.x, p.y, p.z, 0.04, 5, 0.6).d, 0.16, 0.04)) * edge(p.round, 0, 14) : 0);
  if (tail) p.mix(dark, 0.4 + 0.35 * strokes(p, 0.034, 0.011, 0.6, 5)).mix(tan, 0.6 * (1 - edge(p.ny, -0.2, 0.2)));
  if (paw) p.set(c["paws"]);
  // where the leather of the bill ends and the fur begins
  const double flap = hypot(X / 0.0445, (Y - 0.0235) / 0.0315);
  const bool bill = face && (far > 0.1 || (flap < 1 && far > -0.26 && Y > -0.002) || (muz && far > 0.04));
  if (face && !bill) {
    p.mix(light, 0.9 * (1 - edge(hypot((X - E[0]) * 1.1, (Y - E[1] + 0.013) * 1.4, (Z - E[2] - 0.004) * 0.8), 0.0185, 0.004))).mix(light, 0.7 * (1 - edge(Y + 0.2 * X, -0.006 + 0.0025 * ring, 0.005))).mix(dark, 0.4 * edge(p.ny + 0.2 * n, 0.6, 0.2));
    // the groove its eye and its ear lie in
    const double groove = p.from({m.h(E[0] + 0.004, E[1] + 0.002, E[2] - 0.006), m.h(E[0] + 0.013, E[1] - 0.003, E[2] - 0.03), m.h(E[0] + 0.016, E[1] - 0.012, E[2] - 0.046)}, true) / hs;
    p.mix(dark, 0.8 * (1 - edge(groove, 0.0042, 0.0018)));
  }
  if (bill) {
    p.set(p.part == "jaw" ? c["shield"] : c["bill"]).mix(c["shield"], 0.75 * (1 - edge(far, 0.12, 0.1)) + 0.35 * edge(X, 0.034, 0.012) * edge(far, 0.3, 0.1)).tone(1 + 0.16 * n);
    // full of pores, by which it feels a shrimp move in the dark
    if (far > 0.12 && cells(p.x, p.y, p.z, 0.009 * hs, 3, 0.5).d < 0.2) p.tone(0.72);
    p.mix(dark, far < 0.1 ? 0.75 * edge(flap, 0.9, 0.05) : 0);
    if (p.cut.empty()) p.mix(c["mouth"], 0.55 * (1 - edge(lipLine(p, m), 0.0032, 0.0016)));
  }
  if (p.cut == "mouth") p.set(c["mouth"]);
  if (!bill) combed(p, m);
}

void parts(Kit& k) {
  const Build& m = made(k.traits);
  const Face& F = m.F;
  const V3& L = F.lips;
  const double hs = m.hs, fu = k.b("fur"), w = k.b("web") * k.b("paws");
  const Skin hd = k.on("Head");
  const auto h = [&](double x, double y, double z) { return m.h(x, y, z); };
  const auto z = [&](double f) { return m.z(f); };
  k.eye({.at = k.j("LeftEye"), .r = F.eyeR * hs * k.b("eyes"), .dir = F.dir, .iris = 0.98, .pupil = 0.72, .lid = F.lid, .slant = F.slant, .glint = 0.32});
  k.anchor("nose", {.bone = "Head", .at = h(0, -0.003, z(1) + 0.002), .up = {0, 0.3, 1}, .ahead = {0, 0, 1}, .r = F.muzzle[4].wide * hs});
  k.anchor("mouth", {.bone = "Jaw", .at = h(0, L[2] - 0.004, z(0.8)), .r = F.muzzle[3].wide * hs});
  // (small, and behind the eyes: they lie so high that a hat as wide as the skull is pulled down over them)
  const Vec3 top = *k.flesh.hit(h(0, F.eye[1], F.eye[2] - 0.02), {0, 1, 0});
  k.anchor("hat", {.bone = "Head", .at = top, .r = 0.0365 * hs});
  // the nostrils on top, near the end
  k.sides([&](int s) {
    const Vec3 at = k.flesh.onto(h(s * 0.0105, lerp(L[1], L[2], 0.8) + 0.03, z(0.82))).p;
    k.bead("nose", at, {0.0038 * hs, 0.0022 * hs, 0.0062 * hs}, hd, {.rows = 6, .cols = 8, .turn = {0, s * 18.0, 0}});
  });
  const auto y = [&](double f) { return lerp(L[1], L[2], (f - L[0]) / (1 - L[0])); };
  const auto gap = [&](double f) { return 0.0787 * m.long_ * max(0.0, f - L[0]); };
  k.cord("tongue", {h(0, y(0) - 0.004, z(0.02)), h(0, y(0.4) - 0.005 - gap(0.4) * 0.45, z(0.4)), h(0, y(0.72) - 0.006 - gap(0.72) * 0.55, z(0.72))}, Girth(0.003 * hs, 0.02 * hs), k.chain({"Jaw", "Tongue"}));
  if (k.opt("teeth") == "yes") {
    const double b = k.b("bill");
    k.teeth({h(0.027 * b, y(0.6) + 0.0035, z(0.56)), h(0.028 * b, y(0.36) + 0.003, z(0.34)), h(0.023 * b, y(0.12) + 0.001, z(0.11))}, 5, [&](double f) { return hs * lerp(0.0085, 0.0065, f); }, {0, -1, 0}, "Head");
    k.teeth({h(0.023 * b, y(0.54) - 0.004 - gap(0.54) * 0.5, z(0.52)), h(0.024 * b, y(0.32) - 0.003, z(0.31)), h(0.02 * b, y(0.1) - 0.002, z(0.1))}, 5, [&](double f) { return hs * lerp(0.008, 0.006, f); }, {0, 1, 0}, "Jaw");
  }
  web(k, "Paw", 0.068 * w, "Fingers");
  web(k, "Toe", 0.047 * w, "Toe");
  // a spur on the inside of each heel, hollow, and a sore subject
  if (k.opt("spurs") == "yes") k.sides([&](int s, const Str& side) {
    const V3 heel = k.j(side + "Foot");
    const Skin skin = k.on(side + "Foot");
    const double l = 0.03 * k.b("spurs");
    const Vec3 a(heel[0] - s * 0.012, heel[1] + 0.014, heel[2] - 0.004), d = Vec3(-s * 0.72, 0.12, -0.7).normalize();
    k.bead("finger", a, 0.0095, skin, {.rows = 6, .cols = 8});
    k.spike("spur", {a, a.clone().addScaledVector(d, l * 0.55).add(Vec3(0, 0.1 * l, 0)), a.clone().addScaledVector(d, l).add(Vec3(0, 0.45 * l, 0))}, 0.0072, skin, {.cols = 7, .steps = 6});
  });
  fur(k, m, {.fur = 0.62 * fu, .cheeks = 0, .back = 0.9});
  // the tail is thatched with coarse hair above, and rubbed bare below
  longer(k, "lock", [](const ShagAt& q) { return q.part == "tail" && q.n.y > -0.15 ? 0.9 : 0; }, 0.04 * (0.4 + 0.6 * fu), {.gap = 0.026, .wide = 0.0095, .rise = 0.12, .seed = 9, .way = [](const Vec3& p, const Vec3& n) { return Vec3(p.x * 5 + n.x * 0.3, -0.05, -1); }});
  remember(k);
}

// ---- how it moves ----------------------------------------------------------------------------------------------------------------------------------
using A = ClipContext;

/** By leg, how far it is from its hip to the ball of its foot, drawn out straight. */
struct Spans { Named<double> of; };
double span(const APose& p, std::string_view id) {
  return p.skel.kept.get<Spans>([&] {
    Spans all;
    for (const LegDef& l : p.skel.legs) {
      const List<V3> j = mapped(listOf<Str>(l.bones, l.toe), [&](const Str& b) { return p.skel.j(b); });
      double n = 0;
      for (size_t i = 1; i < j.size(); i++) n += hypot(j[i][0] - j[i - 1][0], j[i][1] - j[i - 1][1], j[i][2] - j[i - 1][2]);
      all.of[l.id] = 0.96 * n;
    }
    return all;
  }).of.at(id);
}
/** Where it lies in the water, whose top is at nought: its back and its bill just out of it, or as deep as it is asked. */
constexpr double SURFACE = -0.158, UNDER = -0.95;
void afloat(APose& p, const A& a, double y) { p.through = true; p.y += y / a.L; }
/**
 * Its hands row, one after the other, out to the sides and back, the webs spread on the way back and folded on the way
 * ahead; the hind feet trail and steer. `u` in rounds, `much` how hard.
 */
void row(APose& p, const A& a, double u, double much = 1) {
  const Now now(p, a);
  for (const LegDef& l : p.skel.legs) {
    const bool fore = l.kind == "fore";
    const int s = l.side;
    const V3 j = p.skel.j(l.bones[0]);
    const double R = span(p, l.id), v = u + (s > 0 ? 0 : 0.5), c = cos(TAU * v), n = wave(v), push = max(0.0, n);
    if (fore) {
      // (ahead at nought, swept back until a half, and drawn ahead again close to the body)
      const Vec3 o = Vec3(s * (0.62 + 0.34 * n * much), -0.34 - 0.22 * n * much, 0.16 + 0.66 * c * much).clampLength(0, 0.8).multiplyScalar(R);
      reach(p, a, l.id, now.at("Chest", {j[0] + o.x, j[1] + o.y, j[2] + o.z}));
      p.leg(l.id, {.flat = 0, .curl = 26 + 44 * push * much, .lay = 0, .splay = 48});
      p.turn(s > 0 ? "LeftFingers" : "RightFingers", 12 - 30 * push + 58 * max(0.0, -n));
    } else {
      reach(p, a, l.id, now.at("Hips", {j[0] + s * R * (0.46 + 0.06 * n), j[1] - R * (0.18 + 0.14 * wave(v + 0.2) * 0.6), j[2] - R * (0.72 + 0.1 * c * 0.6)}));
      p.leg(l.id, {.flat = 0, .curl = 34, .lay = 0, .splay = 40});
    }
  }
}
/** Its elbows and knees stand out to the sides, as a lizard's do. */
AnimalClip sprawled(const AnimalClip& c) {
  return c.with({.fn = [first = c.fn](APose& p, double t, double u, const A& a) {
    first(p, t, u, a);
    if (!p.through) p.shift("F", {.splay = 26}).shift("H", {.splay = 13});
  }});
}

OwnClips clips() {
  // (all of the plan's as well, for its legs' sake)
  OwnClips all;
  for (const auto& [name, c] : QUADRUPED()) all[name] = c;
  all.take(CURLED());
  all.take(SITTING());
  all.take({
    {"Jump", JUMP()},
    {"Scared", SCARED()},
    {"Dig", DIG()},
    {"Swim", clip("Swim at the surface", "water", 1.5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      afloat(p, a, SURFACE + 0.006 * wave(u * 2));
      p.up += 3 + 1.2 * wave(u * 2 + 0.1);
      p.roll += 4 * wave(u + 0.1);
      p.spine({.left = 6 * wave(u + 0.2)});
      p.neck({.up = 7, .left = -4 * wave(u + 0.2)}).head({.up = 3, .left = -4 * wave(u + 0.2)});
      row(p, a, u);
      p.tail({.up = -4 + 5 * wave(u * 2), .sweep = 9 * wave(u + 0.4), .at = u, .dip = 3});
      p.blink(blinks(t, 0.9));
    }, {.speed = 0.6})},
    // eyes, ears and nose are shut under water: it finds its way by the bill alone, which it sweeps from side to side
    {"Paddle", clip("Swim under water, eyes shut", "water", 2.4, true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 1);
      afloat(p, a, UNDER + 0.03 * wave(u));
      p.up += 2 * wave(u * 2) - 2;
      p.roll += 8 * wave(u * 2 + 0.1);
      p.left += 3 * wave(u * 2);
      p.spine({.arch = 4 * wave(u * 2), .left = 11 * wave(u * 2 + 0.2)});
      p.neck({.left = 13 * wave(u * 2 - 0.1)}).head({.left = 17 * wave(u * 2 - 0.18), .tilt = 6 * wave(u * 2)});
      row(p, a, u * 2, 1.12);
      p.tail({.sweep = -20 * wave(u * 2 + 0.1), .at = u * 2, .turns = 0.6, .dip = 6});
      p.blink(1);
    }, {.speed = 1})},
    {"Dive", clip("Dive", "water", 2.1, false, [](APose& p, double t, double, const A& a) {
      carried(p, a, ramp(t, 0.3, 1));
      // a breath, a hump of the back, and the tail goes under last with a slap
      const double k = ramp(t, 0.45, 1.1), out = ramp(t, 1.35, 2.05), n = k * (1 - out), hump = hold(t, 0.3, 0.6, 0.75, 1.15);
      afloat(p, a, keys(t, {{0, SURFACE}, {0.3, SURFACE + 0.022}, {0.62, SURFACE + 0.012}, {1.1, -0.45}, {1.7, -0.88}, {2.1, UNDER}}));
      p.z += (0.05 * hump + 0.08 * k) / a.L;
      p.up += 3 * (1 - k) - 58 * n - 2 * out;
      p.spine({.arch = 34 * hump - 16 * hold(t, 1.2, 1.45, 1.6, 2)});
      p.neck({.up = 7 * (1 - k) - 20 * hump + 10 * hold(t, 1.2, 1.5, 1.6, 2)}).head({.up = 3 * (1 - k) + 6 * hold(t, 0.05, 0.2, 0.25, 0.4) - 14 * hump});
      row(p, a, ramp(t, 0.2, 2.1) * 2, lerp(1, 1.12, k));
      p.tail({.up = -4 * (1 - k) + 34 * hold(t, 0.62, 0.86, 0.9, 1.02) - 26 * hold(t, 0.98, 1.08, 1.12, 1.4), .at = 0, .turns = 0.6, .dip = 6 * k});
      p.jaw(9 * hold(t, 0.05, 0.17, 0.24, 0.36));
      p.blink(ramp(t, 0.42, 0.56));
    }, {.into = "Paddle", .marks = {{"under", 0.9}, {"slap", 1.05}}})},
    {"Surface", clip("Come up like a cork", "water", 1.9, false, [](APose& p, double t, double, const A& a) {
      carried(p, a, 1 - ramp(t, 0.8, 1.6));
      const double k = hold(t, 0, 0.5, 0.85, 1.2), bob = ramp(t, 0.95, 1.15);
      afloat(p, a, keys(t, {{0, UNDER}, {0.4, -0.74}, {1.04, SURFACE + 0.05}, {1.3, SURFACE - 0.03}, {1.58, SURFACE + 0.01}, {1.9, SURFACE}}));
      p.up += -2 * (1 - bob) + 52 * k + 3 * bob;
      p.spine({.arch = -12 * k});
      p.neck({.up = 7 * bob - 6 * k}).head({.up = 3 * bob, .left = 18 * hold(t, 1.05, 1.1, 1.14, 1.2) - 18 * hold(t, 1.16, 1.22, 1.26, 1.34) + 9 * hold(t, 1.3, 1.35, 1.4, 1.5)});
      row(p, a, ramp(t, 0, 1.9) * 2, 1.12 - 0.12 * bob);
      p.tail({.up = -4 * bob - 14 * k, .at = 0, .turns = 0.6, .dip = 6 * (1 - bob)});
      p.jaw(11 * hold(t, 0.98, 1.06, 1.2, 1.4));
      p.blink(1 - ramp(t, 1.15, 1.32));
    }, {.into = "Swim", .marks = {{"up", 0.98}}})},
    // the bottom of the brook, one stone after the other
    {"Rummage", clip("Rummage in the mud", "eat", 3.6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double chew = hold(t, 2.6, 2.8, 3.25, 3.5), dig = 1 - chew, w = wave(t * 2.5);
      p.up -= 7 * dig;
      p.y += 0.09 * dig;
      p.muzzle = {.k = 1, .y = 0.02 + 0.32 * chew, .pitch = -30 + 26 * chew, .bend = a.manner.bend};
      p.spine({.left = 6 * w * dig});
      p.neck({.left = 13 * w * dig}).head({.left = 17 * wave(t * 2.5 - 0.1) * dig, .tilt = 9 * w * dig});
      p.jaw((4 + 4 * wave(t * 7.5)) * dig + 7 * (0.5 + 0.5 * wave(t * 5)) * chew);
      // one hand after the other throws it out sideways
      struct Hand { const char* id; double at; };
      for (const Hand& e : {Hand{"FL", 0}, Hand{"FR", 0.5}}) {
        const double s = u * 5 + e.at, air = max(0.0, wave(s));
        p.shift(e.id, {.out = 0.22 * air * dig, .up = 0.2 * air * dig, .ahead = (0.18 - 0.2 * wave(s + 0.25)) * dig, .flex = 30 * air * dig});
        p.leg(e.id, {.flat = 1 - 0.6 * air * dig, .curl = 26 * air * dig});
      }
      p.shift("H", {.out = 0.12});
      p.hips(0, 7 * wave(u * 5 + 0.1) * dig);
      p.tail({.up = 10 * dig + 4, .sweep = 12 * wave(u * 5), .at = u});
      p.blink(max(dig, blinks(t, 3)));
    }, {.marks = {{"find", 2.6}}})},
    {"Spur", tidied(clip("Strike with both spurs", "fight", 2.1, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // round with the rump, up with it, and both heels driven together into whatever is behind
      const double wind = hold(t, 0.02, 0.3, 0.36, 0.52), up = hold(t, 0.38, 0.58, 1.35, 1.72), clap = hold(t, 0.62, 0.72, 1.3, 1.48), dig = clap * max(0.0, wave((t - 0.7) * 5)), back = hold(t, 0.4, 0.62, 0.7, 0.9);
      p.y += -0.12 * wind + 0.5 * up;
      p.z += 0.12 * wind - 0.22 * up;
      p.up += 3 * wind - 27 * up;
      p.spine({.arch = 14 * wind + 9 * up, .left = 16 * wind});
      p.hips(-12 * up - 8 * dig);
      p.neck({.up = 26 * up, .left = 12 * wind}).head({.up = 14 * up, .left = 20 * hold(t, 0.8, 0.95, 1.2, 1.4)});
      p.shift("F", {.out = 0.16 * up, .ahead = 0.05 * up});
      // (the heels thrown out wide and up behind the rump, and then clapped together)
      const Now now(p, a);
      for (const LegDef& l : p.skel.legs) if (l.kind == "hind") {
        const double R = span(p, l.id);
        const V3 j = p.skel.j(l.bones[0]);
        reach(p, a, l.id, now.at("Hips", {j[0] + l.side * R * (0.12 + 0.5 * back - 0.3 * clap), j[1] - R * (0.12 + 0.16 * dig), j[2] - R * (0.72 + 0.12 * clap)}), up, {.curl = 26 * up, .splay = 34 * up});
      }
      p.leg("H", {.flat = 1 - up});
      p.jaw(13 * hold(t, 0.55, 0.65, 1.2, 1.4));
      p.tail({.up = 24 * up + 8 * dig, .sweep = 16 * wind});
      p.blink(0.55 * hold(t, 0.55, 0.65, 1.3, 1.5));
    }, {.into = "Idle", .marks = {{"hit", 0.7}}}))},
    {"Growl", tidied(clip("Growl like a very small bear", "voice", 2.2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.05, 0.3, 1.75, 2.15), n = wave(t * 14) * hold(t, 0.35, 0.5, 1.55, 1.8);
      p.y -= 0.12 * k;
      p.up -= 3 * k;
      p.spine({.arch = 11 * k + 0.7 * n});
      p.shift("F", {.out = 0.12 * k});
      p.neck({.up = -9 * k + 0.7 * n, .left = 9 * k * wave((t - 0.05) * 0.48)}).head({.up = 11 * k + 1.3 * n, .tilt = 7 * k * wave((t - 0.05) * 0.48)});
      p.jaw(7 * hold(t, 0.3, 0.42, 1.5, 1.8) + 5 * hold(t, 1.1, 1.2, 1.35, 1.5) + 1.2 * n);
      p.tail({.up = 9 * k, .wave = 5 * k, .at = t * 1.5});
      p.blink(0.5 * k);
    }, {.marks = {{"call", 0.35}}}))},
    {"Call", clip("Clap its bill", "voice", 1.5, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.05, 0.25, 1.1, 1.45), c = hold(t, 0.22, 0.3, 1.02, 1.12);
      p.up += 6 * k;
      p.neck({.up = 14 * k}).head({.up = 9 * k + 3 * c * wave(t * 7)});
      p.jaw(13 * c * max(0.0, wave(t * 7)));
      p.turn("Tongue", -3 * c);
      p.tail({.up = 6 * k + 3 * c * wave(t * 7)});
      p.blink(0.3 * k);
    }, {.marks = {{"call", 0.26}}})},
    // on its knuckles, the webs folded away under them, and all of it goes from side to side
    {"Waddle", clip("Waddle home", "move", "walk", true, [](APose& p, double t, double u, const A& a) {
      carried(p, a, 0.3);
      const Gait& g = a.gaits["walk"];
      p.y += 0.1;
      stride(p, g.with({.lift = {0.34, 0.26}, .bob = {.much = 0.05, .times = 2, .at = 0.12}, .sway = 0.16, .roll = g.roll.value_or(0) * 1.7, .bend = g.bend.value_or(0) * 1.35}), u, {.much = 0.86});
      p.neck({.up = 9}).level(0.8);
      p.head({.up = 5 + 5 * wave(u * 2 + 0.2), .left = -9 * wave(u + 0.02), .tilt = 8 * wave(u + 0.05)});
      p.turn("LeftFingers", 26 * max(0.0, wave(u - 0.25 + 0.02)));
      p.turn("RightFingers", 26 * max(0.0, wave(u - 0.75 + 0.02)));
      p.tail({.up = 9 + 4 * wave(u * 2), .sweep = -22 * wave(u + 0.02)});
      p.blink(blinks(t, 0.42));
    }, {.strides = 2, .speed = 0.86})},
    {"Comb", clip("Comb its coat", "feel", 3.2, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // the hind foot reaches over its own flank, quick as a sewing machine, and the skin goes with it
      const double k = hold(t, 0.1, 0.5, 2.6, 3.05), w = wave(t * 5) * hold(t, 0.4, 0.6, 2.45, 2.7);
      p.x -= 0.1 * k;
      p.roll -= 13 * k;
      p.spine({.left = 25 * k, .twist = 7 * k});
      p.neck({.up = 3 * k, .left = 16 * k}).head({.left = 16 * k, .tilt = -12 * k + 2 * w});
      const V3 b = p.skel.j("Body");
      reach(p, a, "HL", Now(p, a).at("Body", {p.skel.j("LeftUpperArm")[0] * 2.05, b[1] - 0.02, b[2] - 0.075 + 0.02 * wave(t * 5)}), k, {.curl = 26 * k, .splay = 40 * k});
      p.leg("HL", {.flat = 1 - k});
      p.leg("HR", {.out = 0.1 * k});
      p.tail({.up = 4 * k, .sweep = 24 * k});
      p.jaw(5 * k);
      p.blink(0.75 * k);
      p.breathe(u * 2, 0.5);
    })},
  });
  for (auto& [name, c] : all) if (c && name != "Stand") c = sprawled(*c);
  return all;
}

// ---- what it wears ---------------------------------------------------------------------------------------------------------------------------------
void periscope(Kit& k) {
  const Build& m = made(k.traits);
  const Face& F = m.F;
  const double hs = m.hs, ey = F.eye[1], ez = F.eye[2], R = 0.0125 * hs;
  const Skin s = k.on("Head");
  const Vec3 o = k.flesh.hit(m.h(0, ey, ez + 0.004), {0, 1, 0})->clone().add(Vec3(0, 0.012 * hs, 0));
  const auto fr = [&](double x, double y, double z) { return Vec3(Vec3(x * hs, y * hs, z * hs).add(o)); };
  const auto up = [&](double y) { return Mat4().makeTranslation(fr(0, y, 0)); };
  // held on by a strap round the back of the skull and one under the chin
  const List<RingPoint> out = k.strap("strap", m.h(0, 0.004, ez - 0.022), {0, 0.18, 1}, {.wide = 0.013 * hs, .thick = 0.0032 * hs, .skin = [&](const Vec3&) { return s; }});
  buckle(k, "brass", out[int(round(out.size() * 0.3))], 0.0085 * hs, Vec3(0, -1, 0), s);
  k.sides([&](int d) {
    Vec3 brow = k.flesh.onto(fr(d * 0.014, 0, -0.02)).p;
    brow.y += 0.003 * hs;
    k.cord("strap", {fr(d * 0.014, -0.004, -0.004), brow, out[d > 0 ? 1 : out.size() - 1].p}, Girth(0.0052 * hs, 0.0018 * hs), s, {.up = UP});
  });
  // the box it looks into, a cup for each eye, a grip on either side
  pad(k, "steel", up(0.004), {0.021 * hs, 0.0115 * hs, 0.0135 * hs}, s, 0.6);
  k.sides([&](int d) {
    const V3 e = k.j("LeftEye");
    const Vec3 from = fr(d * 0.017, 0.004, 0.006), to(d * (e[0] + 0.006 * hs), e[1] + 0.013 * hs, e[2] + 0.012 * hs);
    k.cord("brass", {from, from.clone().lerp(to, 0.5).add(Vec3(d * 0.004 * hs, 0.004 * hs, 0.002 * hs)), to}, R * 0.42, s, {.cols = 8});
    turned(k, "rubber", frameAt(to, Vec3(d * F.dir[0], F.dir[1] - 0.4, F.dir[2])), sized(turned({{0.3, 0.12}, {0.85, -0.1}, {1.05, -0.5}, {0.95, -0.55}, {0.7, -0.2}, {0.001, 0}}), R), s, 16);
    k.cord("steel", {fr(d * 0.018, 0.002, -0.004), fr(d * 0.034, -0.001, -0.007), fr(d * 0.044, -0.002, -0.01)}, R * 0.2, s, {.cols = 6});
    k.cord("rubber", {fr(d * 0.031, 0, -0.0065), fr(d * 0.048, -0.003, -0.011)}, [&](double f) { return Girth(R * (0.34 + 0.05 * cos(f * 30))); }, s, {.cols = 8});
  });
  // the tube in three draws, each a little thinner, and the eye at the top of it
  constexpr double H = 0.15;
  const auto draw = [&](const List<V2>& prof) { return mapped(prof, [&](const V2& e) { return V2{e[0] * R, e[1] * hs}; }); };
  for (const V3& e : {V3{0.01, 0.075, 1}, V3{0.07, 0.12, 0.84}, V3{0.115, H, 0.7}}) {
    const double a = e[0], b = e[1], r = e[2];
    turned(k, "steel", up(0), draw({{0.001, a}, {r, a}, {r, b}, {0.001, b}}), s, 18);
    turned(k, "brass", up(0), draw({{r * 0.98, b - 0.007}, {r * 1.16, b - 0.006}, {r * 1.16, b - 0.001}, {r * 0.98, b}}), s, 18);
  }
  const Mat4 eye = frameAt(fr(0, H + 0.006, 0), {0, 0.06, 1}, UP);
  turned(k, "steel", eye, mapped(List<V2>{{0.001, -1.35}, {0.7, -1.3}, {1, -0.9}, {1, 1.3}, {0.001, 1.3}}, [&](const V2& e) { return V2{e[0] * R * 0.98, e[1] * R}; }), s, 20);
  turned(k, "brass", eye, sized({{0.98, 0.95}, {1.2, 1}, {1.24, 1.5}, {1.04, 1.6}, {0.9, 1.35}}, R), s, 20);
  k.bead("lens", in(eye, 0, R * 1.36, 0), {R * 0.92, R * 0.9, R * 0.3}, s, {.rows = 6, .cols = 14});
  // and a small shade over it, against the rain
  plate(k, "brass", moved(eye, 0, R * 1.7, R * 1.12).multiply(Mat4().makeRotationX(PI / 2 - 0.12)), [&](double a) { return R * (abs(sin(a)) * 0.72 + 0.62 * abs(cos(a)) + 0.1); }, R * 0.09, s, {.dome = -R * 0.12, .cols = 22});
}

void crayfish(Kit& k) {
  const Build& m = made(k.traits);
  const double S = 0.92 * m.hs;
  const Skin s = k.on("Jaw");
  const Vec3 o = v3(m.h(0, m.F.lips[2] + 0.004, m.z(1) + 0.004));
  const auto at = [&](double x, double y, double d) { return Vec3(Vec3(x * S, y * S, d * S).add(o)); };
  // it lies across the end of the bill: the head on the left with its claws up, the tail on the right and curling under
  struct Ring { double x, y, z, r; };
  static const Ring body[] = {{0.034, 0.003, 0.004, 0.0085}, {0.02, 0.003, 0.004, 0.0108}, {0.005, 0.002, 0.005, 0.0108}, {-0.008, 0.0015, 0.005, 0.0096}, {-0.0185, 0, 0.0055, 0.009}, {-0.028, -0.004, 0.006, 0.0082}, {-0.035, -0.0105, 0.006, 0.0072}};
  const auto mid = [&](int i) { return at(body[i].x, body[i].y, body[i].z); };
  /** As thick as is said at each of its points. */
  const auto thick = [&](List<double> r) { return [S, r](double f) { return Girth(S * r[int(round(f * (r.size() - 1.0)))]); }; };
  sweep(k.sink("shell"), {at(0.044, 0.005, 0.004), mid(0), mid(1), mid(2)}, thick({0.0016, 0.0082, 0.0112, 0.0102}), s, {.cols = 10, .caps = true});
  for (int i = 3; i < 7; i++) {
    const double r = body[i].r;
    const Vec3 way = mid(min(6, i + 1)).sub(mid(i - 1)).normalize();
    turned(k, "shell", frameAt(mid(i), way), mapped(List<V2>{{0.001, 0.8}, {0.6, 0.72}, {0.94, 0.3}, {1.02, -0.62}, {0.82, -0.78}, {0.001, -0.7}}, [&](const V2& e) { return V2{e[0] * r * S, -e[1] * r * 0.95 * S}; }), s, 14);
  }
  for (double a : {-52, -26, 0, 26, 52}) k.lock(at(-0.037, -0.013, 0.006), Vec3(-0.35, -1, a / 45), {.len = 0.02 * S, .wide = 0.0052 * S, .thick = 0.35, .flat = {1, 0, 0}, .skin = s, .points = 5, .sink = "shell", .belly = 0.75});
  for (int d : {1, -1}) {
    // a claw, open: the arm in two pieces, the hand, and a finger that shuts on it
    const double up = d > 0 ? 1 : 0.62;
    const Vec3 el = at(0.052, 0.012 * up, 0.004 + d * 0.017), wr = at(0.047 - 0.004 * d, 0.026 * up + 0.006, 0.006 + d * 0.021), tip = wr.clone().add(Vec3(0.006 * S, 0.026 * S, d * 0.004 * S));
    k.cord("joint", {at(0.033, 0.004, 0.004 + d * 0.007), at(0.044, 0.006, 0.004 + d * 0.014), el, wr}, 0.0024 * S, s, {.cols = 6});
    sweep(k.sink("shell"), {wr, wr.clone().lerp(tip, 0.32), wr.clone().lerp(tip, 0.66), tip}, thick({0.0034, 0.0078, 0.0046, 0.0012}), s, {.cols = 8, .caps = true});
    const Vec3 th = wr.clone().lerp(tip, 0.36).add(Vec3(-0.005 * S, 0, 0));
    sweep(k.sink("shell"), {th, th.clone().add(Vec3(-0.0062 * S, 0.0075 * S, 0)), th.clone().add(Vec3(-0.003 * S, 0.0165 * S, 0))}, thick({0.0036, 0.0032, 0.0008}), s, {.cols = 7, .caps = true});
    k.cord("joint", {at(0.042, 0.007, 0.004 + d * 0.003), at(0.056, 0.02, 0.006 + d * 0.012), at(0.052, 0.04, 0.012 + d * 0.022), at(0.036, 0.052, 0.016 + d * 0.026)}, [&](double f) { return Girth(S * lerp(0.0011, 0.0004, f)); }, s, {.cols = 5});
    k.cord("joint", {at(0.039, 0.008, 0.004 + d * 0.004), at(0.042, 0.0135, 0.004 + d * 0.006)}, 0.0012 * S, s, {.cols = 5});
    k.bead("bead", at(0.0425, 0.0145, 0.004 + d * 0.0062), 0.0028 * S, s, {.rows = 5, .cols = 8});
    for (double x : {0.026, 0.017, 0.008}) k.cord("joint", {at(x, -0.003, 0.004 + d * 0.005), at(x - 0.002, -0.0085, 0.004 + d * 0.015), at(x - 0.004, -0.019, 0.004 + d * 0.0175)}, [&](double f) { return Girth(S * lerp(0.0017, 0.0007, f)); }, s, {.cols = 5});
  }
}

void certificate(Kit& k) {
  const Anchor a = k.collar();
  const List<RingPoint> out = k.strap("ribbon", a.at, a.ahead, {.wide = a.r * 0.2, .thick = a.r * 0.035, .skin = k.trunkAt});
  const Vec3 z = a.ahead.clone().normalize();
  // (on its left shoulder: under the chin there is no room for a scroll above the ground)
  const int i = int(round(out.size() * 0.19));
  const RingPoint& q = out[i];
  const Skin s = k.trunkAt(q.p);
  const double r = a.r * 0.17, len = a.r * 0.62;
  const Vec3 t = out[i + 1].p.clone().sub(out[i - 1].p).normalize(), lean = z.clone().addScaledVector(t, 0.42).normalize();
  const Mat4 m = frameAt(q.p.clone().addScaledVector(q.n, r * 0.94), lean, q.n);
  const Vec3 ahead = Vec3().setFromMatrixColumn(m, 2);
  const auto at = [&](double x, double y, double d) { return in(m, x * r, y * len, d * r); };
  k.press(mapped(List<double>{-0.9, -0.45, 0, 0.45, 0.9}, [&](double f) { return at(0, f, -1); }), a.r * 0.24);
  turned(k, "paper", m, mapped(List<V2>{{0.5, -0.99}, {0.62, -1.02}, {1.02, -1.02}, {1.04, -0.98}, {0.98, -0.6}, {0.96, 0}, {0.98, 0.6}, {1.04, 0.98}, {1.02, 1.02}, {0.62, 1.02}, {0.5, 0.99}}, [&](const V2& e) { return V2{e[0] * r, e[1] * len}; }), s, 22);
  // its rolled end, seen from both sides, and the edge that has come a little loose
  for (int e : {1, -1}) sweep(k.sink("ink"), filled(22, [&](int j) { const double f = j / 21.0, b = f * 13, R = lerp(0.98, 0.2, f); return at(cos(b) * R, e * 1.01, sin(b) * R); }), Girth(r * 0.07), s, {.cols = 5});
  sweep(k.sink("paper"), mapped(List<double>{0, 0.35, 0.7, 1}, [&](double f) { return at(lerp(0.55, 1.5, f), 0, lerp(0.86, 1.02, f) + 0.12 * f * f); }), Girth(len, r * 0.05), s, {.cols = 10, .caps = true, .up = ahead});
  for (const V2& e : {V2{-0.62, 1.38}, V2{-0.36, 1.42}, V2{-0.1, 1.3}}) k.cord("ink", filled(4, [&](int j) { return at(lerp(0.75, e[1], j / 3.0), e[0] + 0.03 * sin(j * 4 + e[0] * 9), lerp(0.95, 1.2, j / 3.0) + 0.1); }), r * 0.035, s, {.cols = 4});
  // tied with a ribbon, and sealed: the wax ran a little, a paw was pressed into it
  for (double e : {-0.09, 0.09}) hoop(k, "edge", moved(m, 0, (0.42 + e) * len, 0), r * 1.02, r * 0.045, s);
  hoop(k, "ribbon", moved(m, 0, 0.42 * len, 0), r * 1.02, r * 0.13, s);
  const Mat4 w = frameAt(at(0.1, 0.42, 1.12), ahead, lean);
  const double R = r * 0.86;
  for (int e : {1, -1}) sweep(k.sink("ribbon"), mapped(List<double>{0, 0.5, 1}, [&](double f) { return in(w, e * R * (0.3 + 0.62 * f), R * (0.05 - 0.2 * f * f), -R * (0.4 + 2.1 * f)); }), Girth(R * 0.06, R * 0.42), s, {.cols = 8, .caps = true, .up = Vec3().setFromMatrixColumn(w, 1)});
  plate(k, "wax", w, [&](double b) { return R * (1 + 0.07 * sin(b * 5 + 1) + 0.05 * sin(b * 9)); }, R * 0.17, s, {.dome = R * 0.04, .cols = 36});
  hoop(k, "wax", moved(w, 0, R * 0.2, 0), R * 0.7, R * 0.09, s);
  k.bead("wax", in(w, 0, R * 0.2, -R * 0.14), {R * 0.24, R * 0.12, R * 0.2}, s, {.rows = 5, .cols = 10});
  for (double b : {-46, -15, 15, 46}) k.bead("wax", in(w, sin(b / 57.3) * R * 0.42, R * 0.2, cos(b / 57.3) * R * 0.42 - R * 0.08), {R * 0.1, R * 0.12, R * 0.13}, s, {.rows = 5, .cols = 8});
}

void bathingSuit(Kit& k) {
  const double r = k.need("girth").r, w = r * 0.36;
  const Anchor a = k.collar();
  const Vec3 z = a.ahead.clone().normalize(), c = a.at.clone().addScaledVector(z, -a.r * 0.24);
  const V3 hips = k.j("Hips");
  const double hy = hips[1], hz = hips[2], wrist = k.j("LeftForearm")[1], shin = k.j("LeftShin")[1], rear = hz - 0.052;
  const auto legs = [&](bool fore) {
    List<Str> all;
    for (const LegDef& e : k.skel.legs) if ((e.kind == "fore") == fore) all = listOf<Str>(all, e.bones, e.toe);
    return k.only(all);
  };
  const Forms Fo = legs(true), Hi = legs(false), tail = k.only(k.skel.roles.tail), head = k.only({k.skel.roles.head});
  const auto lines = k.shell("navy", r * 0.05, [&](const Vec3& p, std::string_view, const Prim& f) {
    if (head.includes(f) || tail.includes(f)) return -0.01;
    return min(c.clone().sub(p).dot(z), p.z - rear, Fo.includes(f) ? p.y - wrist - 0.002 : Hi.includes(f) ? p.y - shin + 0.004 : 9);
  }, {.even = 1, .also = {"white", [&](const Vec3& p, std::string_view, const Prim&) { return w * 0.25 - abs(mod(mod((p.z - hz) / w, 1) + 1, 1) - 0.5) * w; }}});
  for (const auto& l : lines) k.hem("trim", l, r * 0.055);
  // three buttons on its left shoulder, on a strip of their own
  const auto at = mapped(List<double>{0.3, 0.58, 0.86}, [&](double f) { return k.flesh.onto(Vec3(r * 0.62, hy + r * 1.0, c.z - f * r), true); });
  const List<Vec3> o = mapped(at, [&](const Onto& q) { return Vec3(q.p.clone().addScaledVector(q.n, r * 0.075)); });
  k.cord("trim", {o[0].clone().lerp(o[1], -0.7), o[0], o[1], o[2], o[2].clone().lerp(o[1], -0.4)}, Girth(r * 0.115, r * 0.03), k.trunkAt, {.up = at[1].n});
  for (int i = 0; i < 3; i++) turned(k, "button", frameAt(o[i], at[i].n), mapped(List<V2>{{1, 0.2}, {1.05, 0.9}, {0.8, 1.15}, {0.6, 0.95}, {0.001, 0.95}}, [&](const V2& e) { return V2{e[0] * r * 0.08, e[1] * r * 0.08}; }), k.trunkAt(o[i]), 14);
}

void nest(Kit& k) {
  const Anchor a = k.need("saddle");
  const double r = a.r * 0.98, top = a.at.y;
  const Skin s = k.trunkAt(a.at);
  const auto at = [&](double x, double y, double z) { return Vec3(x * r, top + y * r, a.at.z + z * r); };
  const auto chance = [](int i) { const double v = sin(i * 127.1 + 3.7) * 43758.5; return v - floor(v); };
  for (double f : {0.42, -0.42}) {
    const List<RingPoint> l = k.strap("strap", Vec3(0, top - a.r * 0.8, a.at.z + f * r), {0, 0, 1}, {.wide = r * 0.12, .thick = r * 0.04, .skin = k.trunkAt});
    const RingPoint& q = l[int(round(l.size() * 0.27))];
    buckle(k, "straw", q, r * 0.09, Vec3(0, -1, 0), k.trunkAt(q.p));
  }
  k.press(filled(20, [&](int i) { const double b = i * 2.4, q = 0.75 * sqrt(i / 20.0); return at(cos(b) * q, 0, sin(b) * q); }), r * 0.3);
  // twigs and straw, each a piece of the round, over and under each other
  const auto bowl = [&](double b, double q, double y) { return at(cos(b) * q, y - 0.16 * pow(cos(b), 2), sin(b) * q); };
  turned(k, "twig", Mat4().makeTranslation(0, top, a.at.z), sized(turned({{0.001, 0.02}, {0.4, 0.04}, {0.66, 0.2}, {0.82, 0.4}, {0.86, 0.3}, {0.8, 0.06}, {0.62, -0.14}, {0.001, -0.14}}), r), s, 30, [&](Vec3& p) { p.y -= 0.16 * r * min(1.0, pow(p.x / (0.8 * r), 2)); });
  for (int i = 0; i < 62; i++) {
    const double b0 = chance(i) * TAU, l = 0.5 + 0.7 * chance(i + 70), lay = chance(i + 140), q = 0.8 + 0.12 * sin(lay * 3.1) + 0.05 * chance(i + 9), y = -0.04 + 0.42 * lay, tilt = 0.16 * (chance(i + 210) - 0.5);
    const int round_ = chance(i + 5) > 0.5 ? 1 : -1;
    const auto twig = [&](double f) { return bowl(b0 + (f - 0.5) * l * round_, q + (f == 1 ? 0.13 : f ? 0 : 0.08) * chance(i + 31), y + tilt * (f * 2 - 1)); };
    k.cord(i % 3 ? "twig" : "straw", {twig(0), twig(0.33), twig(0.66), twig(1)}, [&](double f) { return Girth(r * lerp(0.035, 0.018, f)); }, s, {.cols = 5});
  }
  for (const V2& e : {V2{0.5, 0.36}, V2{2.3, 0.3}, V2{3.9, 0.38}, V2{5.5, 0.28}, V2{1.4, 0.12}, V2{4.7, 0.1}}) k.lock(bowl(e[0], 0.88, e[1]), Vec3(cos(e[0]), 0.5, sin(e[0])), {.len = r * 0.34, .wide = r * 0.11, .thick = 0.2, .droop = 0.4, .skin = s, .points = 5, .sink = "leaf", .belly = 0.5});
  // one egg that keeps quiet, one that is about to (what there is of a shell ends at `from`, with teeth so high)
  const auto egg = [&](const Vec3& c, const Vec3& way, double R, double from = -1, double teeth = 0) {
    constexpr int N = 10;
    List<V2> p{{0.001, 1}};
    for (int i = 1; i <= N; i++) { const double y = lerp(1, from, i / double(N)); p.push_back({sqrt(max(0.0, 1 - y * y)) * (1 + 0.12 * y), y}); }
    p[N][0] = max(0.001, p[N][0]);
    turned(k, "egg", frameAt(c, way), mapped(turned(p), [&](const V2& e) { return V2{e[0] * R, e[1] * R * 1.22}; }), s, 22, [&](Vec3& v, double b, int i) { if (teeth && i == 0) v.y += R * teeth * (int(round(b * 1.75)) % 2 ? 1 : -1); });
  };
  egg(at(0.27, 0.38, -0.2), {0.5, 0.8, -0.3}, r * 0.27);
  const double R = r * 0.29;
  const Vec3 o = at(-0.2, 0.36, 0.2), way = Vec3(-0.1, 1, 0.12).normalize();
  const Mat4 up = frameAt(o, way);
  egg(o, way.clone().negate(), R, -0.12, 0.1);
  k.bead("down", in(up, 0, R * 0.34, 0), {R * 0.84, R * 0.8, R * 0.84}, s, {.rows = 10, .cols = 16});
  // (the small one that has just made up its mind, a piece of the shell for a hat)
  plate(k, "bill", frameAt(in(up, 0, R * 0.42, R * 1.02), way), [&](double b) { return R * (0.4 + 0.22 * abs(sin(b)) + 0.12 * abs(cos(b))); }, R * 0.1, s, {.dome = R * 0.06, .cols = 24});
  k.sides([&](int d) {
    k.bead("eye", in(up, d * R * 0.42, R * 0.72, R * 0.66), R * 0.15, s, {.rows = 6, .cols = 10});
    k.bead("egg", in(up, d * R * 0.46, R * 0.79, R * 0.78), R * 0.045, s, {.rows = 4, .cols = 6});
  });
  egg(in(up, R * 0.1, R * 0.72, -R * 0.1), {0.2, 1, -0.16}, R * 0.8, 0.24, 0.1);
}

void flippers(Kit& k) {
  const double w = k.b("paws");
  struct Foot { Str bone, tip; double R, out, high; };
  static const Foot feet[] = {{"Paw", "Fingers", 0.068, 0.16, 1}, {"Toe", "Toe", 0.052, 0.3, 1.35}};
  for (const Foot& foot : feet) k.sides([&](int s, const Str& side) {
    const V3 j0 = k.j(side + foot.bone);
    const Skin base = k.on(side + foot.bone), end = k.on(side + foot.tip);
    const double r = foot.R * w * max(1.0, k.b("web")), hi = foot.high;
    const Vec3 way = Vec3(foot.out * s, 0, 1).normalize(), out(way.z, 0, -way.x), o(j0[0], 0, j0[2]);
    const auto at = [&](double u, double v, double h) { return Vec3(o.clone().addScaledVector(way, u * r).addScaledVector(out, v * r).setY(h * r)); };
    const auto skin = [&](double u) { return mixed(base, end, smoothstep(0.1, 0.7, u)); };
    const auto along = [&](const Vec3& p) { return skin(p.clone().sub(o).dot(way) / r); };
    // the blade: narrow at the foot, broad and cut in at the end
    constexpr int rows = 9, cols = 13;
    constexpr double L = 1.72;
    const auto half = [](double f) { return lerp(0.6, 1.02, smoothstep(0, 0.8, f)); };
    const auto high = [&](double f) { return hi * lerp(0.44, 0.13, smoothstep(0.35, 1, f)); };
    const List<Skin> skins = filled(rows, [&](int i) { return skin(lerp(-0.1, L, i / (rows - 1.0))); });
    for (int up : {1, -1}) {
      Floats P, N;
      for (int i = 0; i < rows; i++) for (int j = 0; j < cols; j++) {
        const bool last = i == rows - 1;
        const double f = i / (rows - 1.0), v = (j / (cols - 1.0)) * 2 - 1, u = lerp(-0.1, L * (1 - 0.13 * pow(1 - abs(v), 1.2) - 0.07 * v * v * v * v), f);
        const Vec3 p = at(u, v * half(f), up > 0 ? high(f) - (last ? 0.045 : 0) - 0.05 * v * v : 0.05 + (last ? 0.035 : 0));
        for (double e : {p.x, p.y, p.z}) P.push_back(float(e));
        for (int e : {0, up, 0}) N.push_back(float(e));
      }
      addGrid(k.sink("rubber"), rows, cols, P, [&](int i, int) -> const Skin& { return skins[i]; }, {.hint = &N});
    }
    for (double v : {-0.98, -0.36, 0.36, 0.98}) k.cord("rib", mapped(List<double>{0.02, 0.25, 0.5, 0.75, abs(v) > 0.9 ? 0.99 : 0.9}, [&](double f) { return at(lerp(0, L * 0.94, f), v * half(f), high(f) - 0.05 * v * v); }), [&](double f) { return Girth(r * lerp(0.075, 0.045, f)); }, along, {.cols = 6});
    // the shoe, open at the heel, and the strap behind it
    pad(k, "rubber", frameAt(at(-0.02, 0, 0.3), {0, 1, -0.1}, way), {0.56 * r, 0.32 * r, 0.6 * r}, along, 0.4, [](Vec3& p) { if (p.y < 0) p.y *= 0.9; });
    k.cord("strap", {at(-0.1, 0.46, 0.34), at(-0.62, 0.42, 0.4), at(-0.92, 0, 0.44), at(-0.62, -0.42, 0.4), at(-0.1, -0.46, 0.34)}, Girth(r * 0.085, r * 0.035), base, {.up = UP});
  });
}

List<WearDef> wardrobe() {
  return {
    {.id = "platypus-periscope", .label = "Periscope", .about = "For seeing who is on the bank without coming up. Two grips to turn it by, and nobody to turn them.", .slot = "head",
     .channels = {{"strap", {"leather", "#7a4a2c"}}, {"brass", {"metal", "#c9983c"}}, {"steel", {"metal", "#59707a"}}, {"rubber", {"rubber", "#2e2c30"}}, {"lens", {"glass", "#7fd0e6", 0.8}}}, .build = periscope},
    {.id = "platypus-crayfish", .label = "Crayfish", .about = "Caught by the smell of its electricity. It does not agree with this.", .slot = "face",
     .channels = {{"shell", {"plastic", "#d1452f"}}, {"joint", {"leather", "#f0a35a"}}, {"bead", {"plastic", "#1d1a1c"}}}, .build = crayfish},
    {.id = "platypus-certificate", .label = "Certificate", .about = "That it is genuine, not sewn together, and one animal. Signed by three professors, two of them under protest.", .slot = "neck",
     .channels = {{"ribbon", {"cloth", "#2f5f8f"}}, {"edge", {"cloth", "#e8c25a"}}, {"paper", {"leather", "#f2e6c6"}}, {"ink", {"cloth", "#4b3a34"}}, {"wax", {"plastic", "#b3262e"}}}, .build = certificate},
    {.id = "platypus-bathingsuit", .label = "Bathing suit", .about = "As worn at the seaside by gentlemen with moustaches. With legs, for decency, and buttons on the shoulder.", .slot = "body",
     .channels = {{"navy", {"knit", "#2c3f63"}}, {"white", {"knit", "#f3ecdc"}}, {"trim", {"cloth", "#c8402f"}}, {"button", {"plastic", "#f0c65a"}}}, .build = bathingSuit},
    {.id = "platypus-nest", .label = "Nest with eggs", .about = "Yes, eggs. Nobody believes it, so it carries them along.", .slot = "back",
     .channels = {{"strap", {"braid", "#7f8a4a"}}, {"twig", {"leather", "#7a5a38"}}, {"straw", {"leather", "#c9a55a"}}, {"leaf", {"cloth", "#6f9448"}}, {"egg", {"plastic", "#f3ead6"}}, {"bill", {"leather", "#6d6a78"}}, {"down", {"cloth", "#8a6a4c"}}, {"eye", {"plastic", "#161214"}}}, .build = nest},
    {.id = "platypus-flippers", .label = "Flippers", .about = "Over feet that have webs already. It read that one cannot be too careful.", .slot = "feet",
     .channels = {{"rubber", {"rubber", "#f0b429"}}, {"rib", {"rubber", "#d98a1c"}}, {"strap", {"rubber", "#2f3a44"}}}, .build = flippers},
  };
}

/** (no ears and no brush to be longer or shorter) */
Rec<SliderDef> ownSliders() {
  Rec<SliderDef> all;
  for (const auto& [name, s] : sliders()) if (name != "ears" && name != "brush") all[name] = s;
  all["muzzle"].label = "Bill";
  all["bill"] = {"Width of the bill", 0.7, 1.4};
  all["paddle"] = {"Breadth of the tail", 0.6, 1.5};
  all["web"] = {"Webs", 0.6, 1.4};
  all["spurs"] = {"Length of the spurs", 0.5, 2};
  return all;
}

SpeciesDef platypus() {
  Rec<ChannelLook> channels = PROWL_CHANNELS();
  channels["web"] = {"leather", "webs"};
  channels["spur"] = {"leather", "spur"};
  return {
    .id = "platypus",
    .label = "Platypus",
    .about = "A bill, a beaver's tail, webbed hands, poisoned spurs, and it lays eggs. The first one that came to a museum was taken for a joke.",
    .group = "water",
    .plan = "quadruped",
    .scale = 0.58,
    .sliders = ownSliders(),
    .options = {{"spurs", {"Spurs", {"no", "yes"}}}, {"teeth", {"Teeth", {"no", "yes"}}}},
    .patterns = {"furred", "banded", "glow", "plain"},
    .colors = {{"coat", "#6b4a32"}, {"dark", "#35241c"}, {"light", "#d8c3a0"}, {"tan", "#9a7450"}, {"bill", "#4d4f5c"}, {"shield", "#6a6472"}, {"eyes", "#17110f"}, {"nose", "#26242a"}, {"mouth", "#c98a86"}, {"paws", "#4a3b36"}, {"webs", "#3b3438"}, {"claws", "#d9cbb8"}, {"whisker", "#f4efe4"}, {"spur", "#e6d6b4"}},
    .breeds = {
      {"brown", {.label = "Platypus", .about = "The one from the brook behind the house. It is seen by those who keep quiet.", .options = {{"spurs", "yes"}}}},
      {"river", {.label = "River platypus", .about = "Almost black, half as long again, and as broad as a doormat.", .size = 1.25, .body = {{"bulk", 1.2}, {"trunk", 1.08}, {"paddle", 1.12}, {"bill", 1.08}, {"legs", 1.05}, {"web", 1.1}}, .options = {{"spurs", "yes"}}, .colors = {{"coat", "#40302a"}, {"dark", "#1d1716"}, {"light", "#b89f80"}, {"tan", "#6e5342"}, {"bill", "#33343f"}, {"shield", "#4c4853"}, {"paws", "#2c2526"}, {"webs", "#262226"}}}},
      {"golden", {.label = "Golden platypus", .about = "One in ten thousand, the colour of honey, with a bill like a shell.", .size = 0.94, .body = {{"fur", 1.15}, {"bill", 0.94}, {"bulk", 0.96}}, .pattern = "plain", .colors = {{"coat", "#e0b066"}, {"dark", "#a87436"}, {"light", "#fbeccb"}, {"tan", "#f0cd8c"}, {"bill", "#d99a8c"}, {"shield", "#c98578"}, {"eyes", "#5a2a24"}, {"nose", "#a85f58"}, {"paws", "#d9a088"}, {"webs", "#cf9484"}, {"claws", "#f4e6d0"}, {"mouth", "#d97a7a"}}}},
      {"puggle", {.label = "Puggle", .about = "Hatched, not born, the size of a bean. This one is as good as grown: four months, and all bill.", .size = 0.48, .body = {{"legs", 0.9}, {"trunk", 0.76}, {"neck", 0.8}, {"head", 1.42}, {"muzzle", 0.74}, {"bill", 0.92}, {"eyes", 1.6}, {"bulk", 1.02}, {"paws", 1.15}, {"web", 0.9}, {"tail", 0.8}, {"fur", 0.6}, {"claws", 0.6}, {"cheeks", 1.15}}, .colors = {{"coat", "#8a6a4c"}, {"dark", "#4a3628"}, {"light", "#ecdcbc"}, {"tan", "#b08c64"}, {"bill", "#6d6a78"}, {"shield", "#8d7f88"}, {"webs", "#6a5a5a"}, {"paws", "#6f5a50"}}}},
      {"old", {.label = "Tooth-billed platypus", .about = "Fifteen million years old, as long as a man's leg, and it still had its teeth.", .size = 1.9, .body = {{"muzzle", 1.32}, {"bill", 1.22}, {"head", 1.1}, {"bulk", 1.12}, {"tail", 1.1}, {"claws", 1.4}, {"eyes", 0.85}, {"fur", 1.1}}, .options = {{"teeth", "yes"}, {"spurs", "yes"}}, .pattern = "banded", .colors = {{"coat", "#75604a"}, {"dark", "#33291f"}, {"light", "#cdbb97"}, {"tan", "#a08660"}, {"bill", "#5b4c42"}, {"shield", "#7c6a56"}, {"paws", "#4b3d32"}, {"webs", "#43382f"}, {"mouth", "#a85c58"}}}},
      {"male", {.label = "Bull with spurs", .about = "August. He has poison in his heels, and he is in love.", .size = 1.12, .body = {{"bulk", 1.14}, {"head", 1.06}, {"legs", 1.08}, {"claws", 1.35}, {"paddle", 1.2}, {"spurs", 1.7}, {"cheeks", 1.2}}, .options = {{"spurs", "yes"}}, .colors = {{"coat", "#7a4a2e"}, {"dark", "#3a211a"}, {"light", "#d9b88c"}, {"tan", "#a86a40"}, {"bill", "#454450"}, {"shield", "#8a4f52"}, {"spur", "#f2e2b4"}}}},
      {"glowing", {.label = "By black light", .about = "Under the right lamp it shines, blue and green. Nobody knows what for, the platypus least of all.", .size = 0.96, .body = {{"fur", 0.9}, {"tail", 1.06}}, .pattern = "glow", .colors = {{"coat", "#2b4f6b"}, {"dark", "#16243c"}, {"light", "#7ff0c0"}, {"tan", "#3fa39c"}, {"bill", "#5a4a8a"}, {"shield", "#7a5fb0"}, {"eyes", "#0d1420"}, {"nose", "#2a2150"}, {"paws", "#3a4a86"}, {"webs", "#4a56a0"}, {"claws", "#c8ffe4"}, {"mouth", "#b070c0"}}}},
    },
    .skeleton = skeleton,
    .jawOpen = 9,
    .lidShut = 104,
    .flesh = flesh,
    .paint = paint,
    .parts = parts,
    .channels = channels,
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] - 0.01 && y > k.j("Head")[1] - 0.09 ? 2.0 : 1.0; },
    .manner = {.neck = 0, .head = -2, .tail = 0, .tailRun = 6, .wag = 3, .wagRate = 0.35, .graze = 34, .bend = 60, .low = true, .tempo = 1},
    .gaits = {
      {"walk", {.time = 1.35, .stride = 1.75, .lift = {0.24, 0.2}, .bob = {.much = 0.03, .times = 2, .at = 0.12}, .sway = 0.09, .roll = 5, .bend = 15}},
      {"trot", {.time = 1.05, .stride = 2.1, .flex = {40, 18}, .curl = 34, .roll = 4, .bend = 11}},
      {"canter", {.time = 1.0, .stride = 2.4, .flex = {40, 20}, .curl = 34, .arch = {.much = 13, .at = 0}}},
      {"gallop", {.time = 0.95, .stride = 3.1, .flex = {40, 24}, .curl = 36, .bob = {.much = 0.14, .times = 1, .at = 0.88}, .arch = {.much = 20, .at = 0.93}}},
    },
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_platypus() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::platypus());
}
}  // namespace fx
