#include "../../core/builder.h"
#include "../../core/prims.h"
#include "../clips/swimmer.h"
#include "../kit.h"
#include "../paint.h"
#include "../swimmers.h"
#include "../wear.h"

namespace fx::animals {

namespace {

using namespace swimmers;
using namespace swimmer_clips;
using swimmers::Place;

/**
 * The long ones of the water. A `Build` is an outline with a head on it; what is behind `neck` is made longer by `long`,
 * what is ahead of it bigger by `head`. The fin on the back and the one under it are one hem that ends at the tip of the tail.
 */
struct Build {
  List<Station> st;
  /** The joint of the head. */
  double neck;
  struct Eye { double z, round, r, lid, slant = 0, iris = 0.66, pupil = 0.5; } eye;
  /** How far the mouth is cut back from the nose, the height of its corner and of its tip, how it hangs, and how thick the lips are. None: a sucker. */
  struct Maw { double back, corner, tip, sag = 0, lip, chin = 0; };
  Opt<Maw> mouth;
  /** Where the hem begins on the back and under the belly, how high it is there. */
  struct Hem { double from; Opt<double> to; double high; Opt<double> end; };
  Opt<Hem> back, low;
  struct Gill { double z, round; } gill;
  double girth;
  struct Style { double much = 0.115, head = 0.26, from = 0.1, arms = 0.6, gape = 0; } style{};
};
Station S(double z, double w, double up, double down, double y = 0) { return {z, y, w, up, down}; }
Station S(double z, double w, double up) { return {z, 0, w, up, up}; }
const Named<Build>& BUILDS() {
  using Hem = Build::Hem;
  using Maw = Build::Maw;
  static const Named<Build> all{
    // a neck like a bull's behind a small face
    {"moray", {
      .st = {S(0.55, 0.02, 0.018, 0.018, 0.004), S(0.52, 0.036, 0.036, 0.034, 0.002), S(0.455, 0.052, 0.06, 0.056), S(0.385, 0.066, 0.094, 0.076), S(0.29, 0.067, 0.122, 0.09), S(0.15, 0.062, 0.112, 0.092), S(-0.07, 0.056, 0.088, 0.086), S(-0.32, 0.044, 0.066, 0.066), S(-0.56, 0.03, 0.046, 0.045), S(-0.74, 0.016, 0.027, 0.027), S(-0.84, 0.006, 0.01, 0.01)},
      .neck = 0.31, .eye = {.z = 0.478, .round = 40, .r = 0.0205, .lid = 16, .slant = 8}, .mouth = Maw{.back = 0.165, .corner = -0.018, .tip = -0.002, .sag = 0.006, .lip = 0.0095},
      .back = Hem{.from = 0.27, .high = 0.052}, .low = Hem{.from = -0.12, .high = 0.036}, .gill = {.z = 0.245, .round = -4}, .girth = 0.1,
    }},
    // thin as a strap, all fin, with a jaw like tweezers
    {"ribbon", {
      .st = {S(0.62, 0.0085, 0.009, 0.009, 0.004), S(0.585, 0.016, 0.017, 0.016, 0.002), S(0.53, 0.026, 0.032, 0.03), S(0.46, 0.029, 0.043, 0.038), S(0.36, 0.027, 0.041, 0.039), S(0.1, 0.026, 0.041, 0.04), S(-0.3, 0.024, 0.038, 0.037), S(-0.65, 0.018, 0.03, 0.029), S(-0.86, 0.01, 0.017, 0.016), S(-0.95, 0.005, 0.008, 0.008)},
      .neck = 0.44, .eye = {.z = 0.548, .round = 32, .r = 0.0165, .lid = 6, .iris = 0.62}, .mouth = Maw{.back = 0.115, .corner = -0.006, .tip = 0.004, .sag = 0.003, .lip = 0.0058},
      .back = Hem{.from = 0.43, .high = 0.066, .end = 0.04}, .low = Hem{.from = 0.1, .high = 0.03}, .gill = {.z = 0.4, .round = -10}, .girth = 0.24,
    }},
    // blunt and broad, with nothing on its back and one long fin under it
    {"electric", {
      .st = {S(0.5, 0.05, 0.026, 0.03, 0.002), S(0.465, 0.078, 0.048, 0.05), S(0.39, 0.092, 0.066, 0.07), S(0.28, 0.092, 0.085, 0.09), S(0.12, 0.086, 0.094, 0.098), S(-0.1, 0.072, 0.086, 0.09), S(-0.34, 0.052, 0.07, 0.074), S(-0.58, 0.032, 0.05, 0.052), S(-0.76, 0.016, 0.031, 0.032), S(-0.86, 0.007, 0.013, 0.013)},
      .neck = 0.26, .eye = {.z = 0.432, .round = 46, .r = 0.0145, .lid = 8, .iris = 0.5}, .mouth = Maw{.back = 0.1, .corner = -0.004, .tip = 0.008, .sag = -0.006, .lip = 0.0125, .chin = 0.01},
      .low = Hem{.from = 0.12, .high = 0.072, .end = 0.04}, .gill = {.z = 0.255, .round = -8}, .girth = 0.08, .style = {.much = 0.05, .from = 0.35, .arms = 0.8},
    }},
    // a pencil with eyes
    {"garden", {
      .st = {S(0.59, 0.017, 0.013, 0.015, -0.004), S(0.565, 0.029, 0.026, 0.026, -0.002), S(0.515, 0.036, 0.038, 0.036), S(0.44, 0.031, 0.034, 0.033), S(0.32, 0.027, 0.029, 0.029), S(0, 0.026, 0.028, 0.028), S(-0.4, 0.024, 0.026, 0.026), S(-0.7, 0.017, 0.02, 0.02), S(-0.86, 0.009, 0.012, 0.012), S(-0.92, 0.005, 0.007, 0.007)},
      .neck = 0.45, .eye = {.z = 0.538, .round = 28, .r = 0.0255, .lid = 8, .iris = 0.62}, .mouth = Maw{.back = 0.045, .corner = -0.012, .tip = 0.002, .lip = 0.0072, .chin = 0.006},
      .back = Hem{.from = 0.4, .high = 0.016}, .low = Hem{.from = -0.1, .high = 0.013}, .gill = {.z = 0.415, .round = -4}, .girth = 0.24,
    }},
    // a mouth that has grown a tail
    {"gulper", {
      .st = {S(0.6, 0.03, 0.022, 0.024, 0.03), S(0.56, 0.054, 0.038, 0.062, 0.028), S(0.47, 0.086, 0.05, 0.12, 0.022), S(0.35, 0.106, 0.062, 0.165, 0.014), S(0.22, 0.09, 0.066, 0.14, 0.008), S(0.1, 0.055, 0.06, 0.074, 0.002), S(-0.04, 0.036, 0.046, 0.046), S(-0.3, 0.023, 0.03, 0.03), S(-0.6, 0.0135, 0.018, 0.018), S(-0.9, 0.008, 0.0105, 0.0105), S(-1.08, 0.0055, 0.007, 0.007)},
      .neck = 0.13, .eye = {.z = 0.555, .round = 62, .r = 0.0125, .lid = 4, .iris = 0.5}, .mouth = Maw{.back = 0.385, .corner = -0.016, .tip = 0.018, .sag = -0.01, .lip = 0.0105},
      .back = Hem{.from = 0.02, .to = -0.78, .high = 0.03}, .low = Hem{.from = -0.08, .to = -0.72, .high = 0.022}, .gill = {.z = 0.09, .round = -22}, .girth = 0.0, .style = {.gape = 13},
    }},
    // no jaw at all: a round mouth to hold on with
    {"lamprey", {
      .st = {S(0.535, 0.064, 0.064, 0.06, -0.006), S(0.5, 0.068, 0.07, 0.066, -0.004), S(0.43, 0.05, 0.057, 0.053), S(0.35, 0.047, 0.057, 0.052), S(0.2, 0.052, 0.062, 0.06), S(-0.05, 0.051, 0.062, 0.061), S(-0.32, 0.041, 0.054, 0.053), S(-0.56, 0.026, 0.042, 0.041), S(-0.74, 0.013, 0.028, 0.027), S(-0.84, 0.006, 0.012, 0.012)},
      .neck = 0.28, .eye = {.z = 0.405, .round = 26, .r = 0.02, .lid = 6, .iris = 0.66},
      .back = Hem{.from = -0.3, .high = 0.062, .end = 0.05}, .low = Hem{.from = -0.52, .high = 0.034, .end = 0.046}, .gill = {.z = 0.33, .round = 2}, .girth = 0.06, .style = {.much = 0.1},
    }},
    // a silver strap with a red plume, taller than it is wide by four
    {"oar", {
      .st = {S(0.62, 0.01, 0.014, 0.02, -0.012), S(0.595, 0.018, 0.04, 0.034, -0.006), S(0.55, 0.026, 0.076, 0.054), S(0.47, 0.03, 0.088, 0.072), S(0.32, 0.03, 0.09, 0.082), S(0.05, 0.028, 0.086, 0.082), S(-0.3, 0.024, 0.07, 0.068), S(-0.62, 0.017, 0.048, 0.046), S(-0.84, 0.01, 0.026, 0.025), S(-0.98, 0.005, 0.01, 0.01)},
      .neck = 0.46, .eye = {.z = 0.55, .round = 12, .r = 0.03, .lid = 4, .iris = 0.7}, .mouth = Maw{.back = 0.045, .corner = -0.034, .tip = -0.008, .lip = 0.0075},
      .back = Hem{.from = 0.5, .high = 0.056, .end = 0.03}, .gill = {.z = 0.462, .round = -10}, .girth = 0.26, .style = {.much = 0.05, .head = 0.2, .from = 0.3},
    }},
    // clear as water, and nearly all eyes
    {"elver", {
      .st = {S(0.47, 0.013, 0.013, 0.014), S(0.445, 0.024, 0.029, 0.027), S(0.385, 0.041, 0.056, 0.05), S(0.29, 0.046, 0.056, 0.052), S(0.17, 0.036, 0.054, 0.05), S(-0.02, 0.032, 0.054, 0.052), S(-0.22, 0.025, 0.044, 0.043), S(-0.4, 0.016, 0.03, 0.03), S(-0.52, 0.008, 0.015, 0.015), S(-0.58, 0.005, 0.007, 0.007)},
      .neck = 0.27, .eye = {.z = 0.392, .round = 22, .r = 0.0345, .lid = 2, .iris = 0.78, .pupil = 0.72}, .mouth = Maw{.back = 0.06, .corner = -0.014, .tip = -0.006, .sag = 0.002, .lip = 0.0085},
      .back = Hem{.from = 0.08, .high = 0.05, .end = 0.05}, .low = Hem{.from = -0.04, .high = 0.04, .end = 0.05}, .gill = {.z = 0.255, .round = -8}, .girth = 0.1, .style = {.much = 0.12},
    }},
  };
  return all;
}

constexpr double OPEN = 9;
const List<Str>& SPINE() {
  static const List<Str> all{"Head", "Chest4", "Chest3", "Chest2", "Chest", "Body", "Loin", "Hips", "Hips2", "Hips3", "Hips4", "Tail1", "Tail2", "Tail3", "Tail4", "Tail5", "Tail6", "Tail7", "Tail8", "Tail9", "Tail10"};
  return all;
}

struct Shape {
  Build b;
  Hull h;
  V3 eye;
  double er;
  Opt<Mouth> mouth;
  V3 gill;
  List<Fin> fins;
  SwimJoints joints;
  /** How long it is and how big its head: `Z` lays a place of the build along this one. */
  double long_, H;
  /** Where the joints of the spine are, as `SPINE` has them. */
  Doubles run;
  double Z(double z) const { return z > b.neck ? b.neck * long_ + (z - b.neck) * H : z * long_; }
};
List<Fin> finsOf(const Traits& t, const Shape& s);
/** (Kept for every animal: the paint asks for it at every point.) */
const Shape& shapeOf(const Traits& t) {
  return t.kept.get<Shape>([&] {
    const Build* named = BUILDS().find(t.options["build"]);
    const Build& b = named ? *named : BUILDS().at("moray");
    const double thick = t.body["thick"], nape = t.body["nape"], n = b.neck;
    Shape s{.b = b, .long_ = t.body["long"], .H = t.body["head"] * (1 + 0.1 * t.toon)};
    const double H = s.H;
    const auto fat = [&](double z) { return lerp(thick, H * lerp(1, thick, 0.3), smoothstep(n - 0.1, n + 0.12, z)); };
    s.h = Hull(mapped(b.st, [&](const Station& q) { const double f = fat(q.z); return Station{s.Z(q.z), q.y * H, q.w * f, q.up * f * lerp(1, nape, exp(-pow((q.z - n + 0.02) / 0.13, 2))), *q.down * f}; }));
    const Hull& h = s.h;
    s.er = b.eye.r * t.body["eyes"] * H * (1 + 0.1 * t.toon);
    s.eye = h.on(s.Z(b.eye.z), b.eye.round, -s.er * 0.4);
    const double y0 = h.at(h.nose()).y;
    if (const auto& M = b.mouth) s.mouth = Mouth{.corner = {0, y0 + (M->corner - b.st[0].y) * H, h.nose() - M->back * H * t.body["mouth"]}, .tip = {0, y0 + (M->tip - b.st[0].y) * H, h.snout() - 0.004}, .open = OPEN, .gap = 0.007, .sag = M->sag * H};
    const double last = h.end(), neck = s.Z(n);
    const Doubles chest = filled(4, [&](int i) { return (neck * (i + 1)) / 5; }), back = filled(5, [&](int i) { return (last * 0.42 * (i + 1)) / 6; }), tail = filled(10, [&](int i) { return lerp(last * 0.42, last * 0.97, i / 10.0); });
    s.gill = h.on(s.Z(b.gill.z), b.gill.round);
    s.run = listOf<double>(neck, Doubles(chest.rbegin(), chest.rend()), 0.0, back, tail);
    s.fins = finsOf(t, s);
    s.joints = {.hull = h, .head = neck, .chest = chest, .back = back, .tail = tail, .jaw = s.mouth ? YZ{s.mouth->corner[1], s.mouth->corner[2] - 0.01} : YZ{y0, h.nose() - 0.035}, .eye = s.eye, .fins = s.fins,
      .style = {.much = b.style.much, .head = b.style.head, .from = b.style.from, .arms = b.style.arms, .soft = 1.2, .bank = 8, .gape = b.style.gape}};
    return s;
  });
}
struct HemOptions { bool low = false; double lean = 0.5; int chains = 8; };
/** A hem along the back (or, `low`, the belly), `high(f)` units out; one that ends with the body goes round to the tip of its tail, where the two of them meet. */
Fin hem(const Shape& s, const Str& name, double from, const Opt<double>& to, const Fn<double(double f)>& high, const HemOptions& o) {
  const Hull& h = s.h;
  const double z0 = s.Z(from), z1 = to ? s.Z(*to) : h.end();
  const int n = 18, g = o.low ? -1 : 1, C = o.chains;
  List<V3> root, rim;
  for (int i = 0; i < n; i++) {
    const double f = double(i) / (n - 1), z = lerp(z0, z1, f), turn = to ? 0 : smoothstep(0.84, 1, f), a = lerp(atan(o.lean), PI / 2, turn), u = high(f);
    V3 p = o.low ? h.low(z, -0.01) : h.top(z, -0.01);
    if (!to && i == n - 1) p[1] = h.at(h.end()).y;
    root.push_back(p);
    rim.push_back({0, p[1] + g * (cos(a) * u + 0.01 * (1 - turn)), p[2] - sin(a) * u});
  }
  // (each chain of its bones on the bone of the back that is under it)
  const auto on = filled(C, [&](int c) {
    const double z = lerp(z0, z1, (c + 0.5) / C);
    size_t k = 0;
    while (k + 1 < s.run.size() && s.run[k + 1] > z) k++;
    return SPINE()[k];
  });
  return {.name = name, .role = "other", .on = on, .lines = {root, rim}, .rays = int(max(6.0, round((z0 - z1) / 0.034))), .chains = C, .joints = 1, .thick = 0.0042, .scallop = 0.1};
}
List<Fin> finsOf(const Traits& t, const Shape& s) {
  const Build& b = s.b;
  const Hull& h = s.h;
  const double F = t.body["fins"], H = s.H;
  const Str& build = t.options["build"];
  List<Fin> out;
  const auto rise = [F](const Build::Hem& e) {
    return [F, e](double f) {
      const double u = F * lerp(e.high, e.end ? *e.end : e.high * 0.8, smoothstep(0.5, 1, f)) * (0.15 + 0.85 * smoothstep(0, 0.12, f)) * (e.end ? 1 - 0.2 * smoothstep(0.75, 0.9, f) : 1);
      return u * (e.to ? 1 - 0.9 * smoothstep(0.7, 1, f) : 1);
    };
  };
  if (b.back) out.push_back(hem(s, "Dorsal", b.back->from, b.back->to, rise(*b.back), {.lean = build == "oar" ? 0.25 : 0.5, .chains = b.back->from < 0 ? 6 : 8}));
  if (build == "lamprey") out.push_back(hem(s, "Fore", -0.02, -0.25, [=](double f) { return F * 0.056 * pow(sin(PI * pow(f, 0.8)), 0.8); }, {.chains = 2}));
  if (b.low) out.push_back(hem(s, "Anal", b.low->from, b.low->to, rise(*b.low), {.low = true, .chains = 6}));
  if (build == "electric") out.push_back(arm(h, "Pectoral", "Chest4", {.z0 = s.Z(0.235), .r0 = -4, .z1 = s.Z(0.205), .r1 = -30}, {{0.04 * F, 0.02 * F, -0.055 * F}, {0.058 * F, -0.008 * F, -0.075 * F}, {0.05 * F, -0.04 * F, -0.066 * F}, {0.028 * F, -0.052 * F, -0.035 * F}}, {.rays = 8, .joints = 2}));
  if (build == "elver") out.push_back(arm(h, "Pectoral", "Chest4", {.z0 = s.Z(0.235), .r0 = -6, .z1 = s.Z(0.22), .r1 = -34}, {{0.03 * F, 0.012 * F, -0.035 * F}, {0.042 * F, -0.008 * F, -0.045 * F}, {0.028 * F, -0.034 * F, -0.034 * F}}, {.rays = 6, .joints = 1}));
  if (build == "oar") {
    // a plume on the forehead, and two oars nobody has ever seen it row with
    const V3 a = h.top(s.Z(0.578)), c = h.top(s.Z(0.5)), p = h.low(s.Z(0.41));
    out.push_back({.name = "Crest", .role = "other", .on = "Head", .lines = {{{0, a[1] - 0.012, a[2]}, {0, c[1] - 0.012, c[2]}}, {{0, a[1] + 0.14 * F, a[2] - 0.01}, {0, c[1] + 0.11 * F, c[2] - 0.06}}, {{0, a[1] + 0.26 * F, a[2] - 0.13}, {0, c[1] + 0.2 * F, c[2] - 0.17}}}, .rays = 6, .chains = 3, .joints = 3, .thick = 0.0075, .scallop = 0.13});
    out.push_back(blade("Oar", "Chest4", "other", mapped(List<V3>{{0.014, -0.004, 0}, {0.05, -0.09, -0.01}, {0.075, -0.19, -0.09}, {0.085, -0.26, -0.2}, {0.09, -0.3, -0.31}, {0.092, -0.32, -0.4}}, [&](const V3& q) { return V3{q[0] * F, p[1] + q[1] * F, p[2] + q[2] * F}; }),
      mapped(Doubles{0.026, 0.016, 0.014, 0.018, 0.085, 0.02}, [&](double w) { return w * F; }), {.pair = true, .rays = 5, .joints = 4, .thick = 0.006, .ahead = {0, 0.55, 0.84}}));
  }
  if (t.options["nose"] == "leaves") {
    const double nose = t.body["nose"], L = 0.085 * H * nose;
    const V3 p = h.on(h.nose() - 0.012, 58, -0.002);
    out.push_back(blade("Leaf", "Head", "other", mapped(List<V3>{{0, 0, 0}, {0.12, 0.42, 0.3}, {0.38, 0.82, 0.62}, {0.72, 1.12, 0.62}}, [&](const V3& q) { return V3{p[0] + q[0] * L, p[1] + q[1] * L, p[2] + q[2] * L}; }),
      mapped(Doubles{0.012, 0.022, 0.075, 0.03}, [&](double w) { return w * H * nose; }), {.pair = true, .rays = 7, .joints = 2, .thick = 0.004, .scallop = 0.12, .ahead = {0.5, -0.35, 0.8}}));
  }
  return out;
}
/**
 * A hem's bones hold only the outer half of it, and what is under it the rest: an eel bends so tightly that eight stiff
 * pieces side by side would leave its back. (At the tip of the tail, where the two hems meet, neither has a say.)
 */
void hug(Kit& k, const Str& name) {
  const FinSurface at = finSurface(*skelOf(k).fin(name));
  Sink& s = k.sink("coat");
  Named<Skin> roots;
  const Str mine = "fin|" + name + "|";
  for (const Kit::Tag& g : k.tags) {
    if (!startsWith(g.on, mine)) continue;
    const Str f = g.on.substr(mine.size(), g.on.find('|', mine.size()) - mine.size());
    const double along = std::stod(f), own = 0.6 * (1 - smoothstep(0.86, 1, along));
    if (!roots.has(f)) roots[f] = k.trunkAt(at(along)(0));
    const Skin& b = roots.at(f);
    const int o = g.from * 4;
    List<std::pair<int, double>> w;
    const auto more = [&](int bone, double v) {
      for (auto& [i, sum] : w) if (i == bone) { sum += v; return; }
      w.push_back({bone, v});
    };
    for (int i = 0; i < 4; i++) more(s.si[o + i], s.sw[o + i] * own);
    for (int i = 0; i < int(b.size()); i++) if (b[i] > 0.001) more(i, double(b[i]) * (1 - own));
    std::stable_sort(w.begin(), w.end(), [](const auto& x, const auto& y) { return x.second > y.second; });
    w.resize(4);
    double sum = 0;
    for (const auto& x : w) sum += x.second;
    for (int i = 0; i < 4; i++) s.si[o + i] = w[i].first, s.sw[o + i] = w[i].second / sum;
  }
}
/** Teeth as thin as pins, leaning back, along a line and its mirror image. */
void needles(Kit& k, const List<V3>& line, int n, const Fn<double(double f)>& long_, double g, std::string_view bone) {
  const Curve c = curve(line);
  const Skin skin = k.on(bone);
  k.sides([&](int s) {
    for (int i = 0; i < n; i++) {
      const double f = double(i) / (n - 1), l = long_(f);
      const Vec3 q = c(f);
      const double x = q.x * s;
      k.spike("tooth", {{x, q.y - g * l * 0.35, q.z}, {x, q.y + g * l * 0.45, q.z + l * 0.08}, {x * 0.97, q.y + g * l, q.z - l * 0.16}}, l * 0.23, skin, {.cols = 6, .steps = 3});
    }
  });
}
/** The line of a lip on the left side, from the corner of the mouth to the nose: `g` 1 the upper one, -1 the lower, `off` from the cut. */
List<V3> lipLine(const Shape& s, double g, double off, int n = 6, double out = 0) {
  const Hull& h = s.h;
  const V3 &c = s.mouth->corner, &tip = s.mouth->tip;
  const double l = tip[2] - c[2], open = tan((OPEN * PI) / 360);
  return filled(n, [&](int i) {
    const double f = sin((double(i) / (n - 1)) * PI * 0.5), z = lerp(c[2] - 0.004, h.nose(), f), u = clamp((z - c[2]) / (l * 1.6), 0, 1), y = lerp(c[1], tip[1], clamp((z - c[2]) / l, 0, 1)) + s.mouth->sag * 4 * u * (1 - u) + g * (off + max(0.0, z - c[2]) * open);
    const Outline e = h.at(z);
    const double v = y > e.y ? e.up : e.down;
    return V3{e.w * sqrt(max(0.04, 1 - pow((y - e.y) / v, 2))) + out, y, z};
  });
}

// ---- how it moves ------------------------------------------------------------------------------------------------------------------------------
const Vec3 Z1(0, 0, 1);
/** One of the two halves of the spine, from the root outward: its bones, how far along the body the middle of each is, how long each is (the root's own reach first), and which way it goes. */
struct Half { List<Str> bones; Doubles at, long_; int way; };
struct Run { std::array<Half, 2> halves; double len, front; };
/** How far along the body, from the nose (0) to the tip of the tail (1), the middle of every bone is; and how long each of them is. */
const Run& runOf(const APose& p) {
  return p.skel.kept.get<Run>([&] {
    const SwimSkel& s = skelOf(p.skel);
    const double len = s.nose.z - s.end.z;
    const auto z = [&](const Str& n) { return p.skel.where(n).z; };
    const auto half = [&](const List<Str>& bones, double end, int way) {
      const Doubles next = filled(int(bones.size()), [&](int i) { return i + 1 < int(bones.size()) ? z(bones[i + 1]) : end; });
      return Half{bones, mapped(next, [&](double e, int i) { return (s.nose.z - (z(bones[i]) + e) / 2) / len; }), listOf<double>(abs(z(bones[0])), mapped(next, [&](double e, int i) { return abs(e - z(bones[i])); })), way};
    };
    return Run{{half({"Chest", "Chest2", "Chest3", "Chest4", "Head"}, s.nose.z, 1), half(List<Str>(SPINE().begin() + 6, SPINE().end()), s.end.z, -1)}, len, s.nose.z / len};
  });
}
/** Laid along a curve: which way it points at a place along it (0 the nose, 1 the tip of its tail), degrees to its left and up. Lies on top of the stroke. */
template <class F> void wind(APose& p, F way) {
  const Run& r = runOf(p);
  const V2 root = way(r.front);
  p.left += root[0];
  p.up += root[1];
  for (const Half& h : r.halves) {
    V2 was = root;
    for (size_t i = 0; i < h.bones.size(); i++) {
      const V2 now = way(h.at[i]);
      p.turn(h.bones[i], was[1] - now[1], now[0] - was[0]);
      was = now;
    }
  }
}
/** At rest: an S on its side, its front a little up; `k` how much of it. */
void ease(APose& p, double k) {
  if (k) wind(p, [&](double x) { return V2{k * 42 * sin(TAU * (0.95 * x + 0.1)) * (0.3 + 0.7 * smoothstep(0.02, 0.45, x)), k * (6 + 27 * sin(TAU * (1.15 * x + 0.96)) * smoothstep(1.25, 0.2, x))}; });
}

/** A way through the water that a body can go along: by its length, with a frame that turns as little as it can (its own back stays up where the way begins and ends). */
class Way {
  List<Vec3> P, T;
  List<Quat> F;
  Doubles run{0};
  std::pair<int, double> spot(double s) const {
    int i = 0, j = int(run.size()) - 1;
    while (j - i > 1) { const int m = (i + j) >> 1; if (run[m] <= s) i = m; else j = m; }
    return {i, (s - run[i]) / (run[j] - run[i])};
  }
 public:
  double long_ = 0;
  /** `back` says which way the back looks at a place of it, `f` of the way along. */
  explicit Way(const List<V3>& pts, int n = 260, const Fn<Vec3(const Vec3& p, double f)>& back = {}) {
    const Curve c = curve(pts);
    P = filled(n + 1, [&](int i) { return c(double(i) / n); });
    for (int i = 1; i <= n; i++) run.push_back(run[i - 1] + P[i].distanceTo(P[i - 1]));
    T = filled(n + 1, [&](int i) { return Vec3(P[min(n, i + 1)].clone().sub(P[max(0, i - 1)]).normalize()); });
    F = {Quat().setFromUnitVectors(Z1, T[0])};
    for (int i = 1; i <= n; i++) F.push_back(Quat().setFromUnitVectors(T[i - 1], T[i]).multiply(F[i - 1]));
    // (what it has rolled by at the end is taken out again on the way)
    const Quat flat = Quat().setFromUnitVectors(Z1, T[n]), off = flat.clone().invert().multiply(F[n]);
    const double roll = 2 * atan2(off.z, off.w), spun = roll > PI ? roll - TAU : roll < -PI ? roll + TAU : roll;
    for (int i = 0; i <= n; i++) {
      if (back) {
        const Vec3 &z = T[i], x = back(P[i], double(i) / n).cross(z).normalize();
        F[i].setFromRotationMatrix(Mat4().makeBasis(x, z.clone().cross(x), z));
      } else F[i].multiply(Quat().setFromAxisAngle(Z1, (-spun * run[i]) / run[n]));
    }
    long_ = run[n];
  }
  // (it goes on straight at both ends)
  Vec3 at(double s) const {
    if (s <= 0) return P[0].clone().addScaledVector(T[0], s);
    if (s >= long_) return P.back().clone().addScaledVector(T.back(), s - long_);
    const auto [i, f] = spot(s);
    return P[i].clone().lerp(P[i + 1], f);
  }
  Quat frame(double s) const {
    if (s <= 0) return F[0];
    if (s >= long_) return F.back();
    const auto [i, f] = spot(s);
    return F[i].clone().slerp(F[i + 1], f);
  }
};
/** Every joint of it on a way, its nose at `nose` along it; `still` keeps the middle of the animal where that is when it lies straight, whatever way it goes. */
void follow(APose& p, const Way& w, double nose, double still = 1) {
  const Run& r = runOf(p);
  const double s0 = nose - r.front * r.len;
  const Vec3 root = w.at(s0);
  const Quat q0 = w.frame(s0);
  Vec3 mid = root, rest;
  int n = 1;
  const auto turned = [&](std::string_view bone) { const Quat* q = p.turns.get(bone); return q ? *q : Quat(); };
  p.turns.set("Body", q0.clone().multiply(turned("Body")));
  for (const Half& h : r.halves) {
    const double g = h.way;
    // (the first bone hangs on the root's, which reaches as far as its joint)
    Vec3 at = root.clone().add(Vec3(0, 0, g * h.long_[0]).applyQuaternion(q0));
    double s = s0 + g * h.long_[0], z = g * h.long_[0];
    Quat up = q0;
    for (size_t i = 0; i < h.bones.size(); i++) {
      const double l = h.long_[i + 1], was = s;
      mid.add(at);
      rest.z += z;
      n++;
      double a = s + g * l;
      for (int j = 0; j < 4; j++) { const double d = w.at(a).distanceTo(at); a += g * (l - d); }
      s = a;
      const Vec3 d = w.at(a).sub(at).multiplyScalar(g).normalize();
      Quat q = w.frame((was + s) / 2);
      const Vec3 f = Vec3(0, 0, 1).applyQuaternion(q);
      q.premultiply(Quat().setFromUnitVectors(f, d));
      p.turns.set(h.bones[i], up.clone().invert().multiply(q).multiply(turned(h.bones[i])));
      up = q;
      at.addScaledVector(d, g * l);
      z += g * l;
    }
  }
  mid.multiplyScalar(1.0 / n);
  rest.multiplyScalar(1.0 / n);
  p.x += root.x - (mid.x - rest.x) * still;
  p.y += root.y - (mid.y - rest.y) * still;
  p.z += root.z - (mid.z - rest.z) * still;
}
/** Something it has swallowed on its way down: the body `much` thicker round a place along it (0 the nose). */
void bulge(APose& p, double at, double much, double wide = 0.07) {
  const Run& r = runOf(p);
  const auto size = [&](double x) { return 1 + much * exp(-pow((x - at) / wide, 2)); };
  const auto put = [&](std::string_view b, double v) { p.scales.set(b, {v, v, v}); p.turn(b, 0.05); };
  const double root = size(r.front);
  put("Body", root);
  for (const Half& h : r.halves) {
    double was = root;
    for (size_t i = 0; i < h.bones.size(); i++) { const double v = size(h.at[i]); put(h.bones[i], v / was); was = v; }
  }
}
/** Something hidden in it brought out: `k` 0 to 1 of the size it is drawn for. */
constexpr double HIDE = 60;
void out(APose& p, std::string_view bone, double k) {
  if (!p.skel.has(bone) || k <= 0) return;
  const double s = lerp(1, HIDE, k);
  p.scales.set(bone, {s, s, s});
  p.turn(bone, 0.3);
}

/** How much the hem of a build ripples, degrees: what holds its body stiff swims with nothing else. */
double rippleOf(const Str& build) {
  static const Named<double> all{{"moray", 13}, {"ribbon", 26}, {"electric", 34}, {"garden", 7}, {"gulper", 11}, {"lamprey", 11}, {"oar", 32}, {"elver", 16}};
  const double* w = all.find(build);
  return w ? *w : 12;
}
struct Trim { double rest = 0, dance = 0, rip = 1, rate = 0.9, lean = 0; };
/** What comes on top of every clip: the S it lies in, its hem, its plumes, and a sucker for a jaw. */
void trim(APose& p, double t, double u, const ClipContext& a, bool loop, const Trim& o) {
  const Str& b = a.options["build"];
  const double w = rippleOf(b) * o.rip, at = loop ? u * rounds(a, o.rate) : t * o.rate, lean = o.lean;
  ease(p, o.rest * (b == "oar" || b == "electric" ? 0.7 : 1));
  // (some up and down in the wave as well, or from the side nobody sees that it swims)
  if (o.dance) wind(p, [&](double x) { return V2{0, o.dance * sin(TAU * (1.35 * x - at)) * smoothstep(-0.05, 0.35, x)}; });
  moveFin(p, "Dorsal", {.wave = w, .at = at, .turns = 2.4});
  moveFin(p, "Fore", {.wave = w, .at = at, .turns = 0.6});
  moveFin(p, "Anal", {.wave = w * (b == "electric" ? 1 : 0.8), .at = at + 0.3, .turns = b == "electric" ? 2.7 : 1.7});
  moveFin(p, "Crest", {.flap = 5 * wave(at + 0.4), .sweep = 30 * lean + 5 * wave(at), .curl = 16 * lean + 9 * wave(at - 0.2)});
  moveFin(p, "Oar", {.flap = 5 * wave(at + 0.2), .sweep = 34 * lean + 5 * wave(at * 1), .curl = 12 * wave(at - 0.25)});
  moveFin(p, "Leaf", {.flap = 7 * wave(at * 2) - 8 * lean, .sweep = 24 * lean, .curl = 14 * wave(at * 2 - 0.2)});
  if (b == "lamprey") {
    const double v = 0.84 + 0.0105 * clamp(p.gape, 0, 50);
    p.scales.set("Jaw", {v, v, 1});
    p.gape = OPEN;
    p.turn("Jaw", 0.2);
  }
}
AnimalClip mine(const AnimalClip& c, const Trim& o = {}) {
  AnimalClip m = c;
  m.fn = [fn = c.fn, loop = c.loop, o](APose& p, double t, double u, const ClipContext& a) { fn(p, t, u, a); trim(p, t, u, a, loop, o); };
  return m;
}
AnimalClip own(const Str& label, const ClipKind& kind, const ClipLength& length, bool loop, ClipFn fn, const Trim& o = {}, const ClipMore& more = {}) { return mine(clip(label, kind, length, loop, std::move(fn), more), o); }

/** Lying in wait: the body in folds behind, the head held out of them. `k` how far drawn together. */
void lurk(APose& p, double k, double sway = 0) {
  wind(p, [&](double x) { return V2{k * (72 * sin(TAU * (1.5 * x - 0.3)) * smoothstep(0.16, 0.42, x) + sway * (1 - smoothstep(0, 0.35, x))), k * (30 * exp(-pow((x - 0.24) / 0.12, 2)) - 6 * smoothstep(0.35, 0.7, x) + 2)}; });
}
/** An overhand knot, about one length of an eel, with `LEAD` of straight way before and behind it. It is laid in a plane that leans, and the back looks out of that plane: an eel bends to its sides. */
constexpr double LEAD = 0.86;
const Way& KNOT() {
  static const Way knot = [] {
    const double A = 0.07, D = 0.08, tip = 0.95;
    const auto deep = [&](double t) { return keys(t, {{-2.1, -D * 0.6}, {-1.93, -D}, {-1.66, D}, {-0.55, -D}, {0.55, D}, {1.66, -D}, {1.93, D}, {2.1, D * 0.6}}); };
    const V3 N{sin(tip), cos(tip), 0}, M{-cos(tip), sin(tip), 0};
    List<V3> pts;
    const auto put = [&](double n, double m, double z) { pts.push_back({N[0] * n + M[0] * m, N[1] * n + M[1] * m, z}); };
    for (double z : {-1.0, -0.8, -0.6, -0.42}) put(-D * 0.4 * smoothstep(-0.7, -0.4, z), 0.045, z);
    for (int i = 0; i <= 22; i++) { const double t = lerp(-2, 2, i / 22.0); put(deep(t), A * (0.86 * (pow(t, 4) - 4 * t * t) + 1.4), A * (pow(t, 3) - 3 * t)); }
    for (double z : {0.42, 0.6, 0.8, 1.0}) put(D * 0.4 * smoothstep(0.7, 0.4, z), 0.045, z);
    return Way(pts, 460, [=](const Vec3&, double f) { return Vec3(0, 1, 0).lerp(Vec3(N), smoothstep(0.08, 0.3, f) * (1 - smoothstep(0.7, 0.92, f))); });
  }();
  return knot;
}
/** Once round a corkscrew: how far it goes ahead in a turn, and how wide it is. */
constexpr struct { double step, r; } SCREW{0.78, 0.13};
const Way& SPIRAL() {
  static const Way spiral(filled(73, [](int i) { const double a = (i / 12.0) * TAU; return V3{SCREW.r * cos(a), SCREW.r * sin(a), (i / 12.0) * SCREW.step}; }), 900, [](const Vec3& q, double) { return Vec3(q.x, q.y, 0); });
  return spiral;
}

OwnClips clips() {
  OwnClips all;
  const Named<Trim> trims{
    {"Idle", {.rest = 0.85}}, {"LookAround", {.rest = 0.7}}, {"Glide", {.rest = 0.45, .rip = 0.8}}, {"Eat", {.rest = 0.6}}, {"Happy", {.rest = 0.5, .dance = 24, .rip = 1.4, .rate = 1.6}}, {"Scared", {.rest = 1.1, .rip = 0.6, .rate = 2}},
    {"SwimFast", {.dance = 6, .rip = 0.6, .rate = 2, .lean = 1}}, {"Dart", {.lean = 0.6}}, {"Attack", {.lean = 0.4}}, {"Leap", {.rip = 0.4, .lean = 0.6}}, {"Dive", {.lean = 0.5}}, {"Rise", {.lean = 0.4}}, {"Dead", {.rest = 0.6, .rip = 0.4, .rate = 0.3}}, {"Beached", {.rip = 0.4}},
  };
  for (const auto& [name, c] : SWIMMER()) { const Trim* o = trims.find(name); all[name] = mine(c, o ? *o : Trim{}); }
  return all.take({
    {"Stand", own("As it lies in the water", "stand", 1, true, [](APose& p, double, double, const ClipContext&) { ease(p, 1); }, {.rip = 0})},
    {"Alert", own("Raise its head", "stand", 4, true, [](APose& p, double t, double u, const ClipContext& a) {
      // the front third goes up like a snake's
      const double l = 24 * hold(t, 1.2, 1.4, 2.4, 2.8);
      float_(p, u, 0.4);
      wind(p, [&](double x) { return V2{34 * sin(TAU * (0.95 * x + 0.05)) * smoothstep(0.2, 0.6, x) + l * (1 - smoothstep(0, 0.4, x)), 44 * exp(-pow((x - 0.27) / 0.13, 2)) + 4}; });
      p.head({.tilt = 7 * hold(t, 1.3, 1.5, 2.4, 2.7)});
      undulate(p, u * 2, {.stride = a.gaits["swim"].stride, .much = 0.22, .from = 0.5, .head = 0.02});
      breathe(p, u * 5);
      p.blink(blinks(t, 0.9, 3.2));
    })},
    {"Swim", own("Swim", "move", "swim", true, [](APose& p, double, double u, const ClipContext& a) {
      undulate(p, u, {.stride = a.gaits["swim"].stride});
      fold(p, 0.35);
      scull(p, u, 0.35);
      p.head({.left = 3 * wave(u + 0.2)});
      p.roll += 3 * wave(u + 0.1);
      breathe(p, u, 0.8);
    }, {.dance = 8, .rip = 1.1, .rate = 1})},
    // the wave run the other way: no fish with a tail fin can do this
    {"SwimBack", own("Swim backward", "move", "swim", true, [](APose& p, double, double u, const ClipContext& a) {
      undulate(p, -u, {.stride = a.gaits["swim"].stride * 1.1, .much = 0.85, .from = 0.05, .head = 0.5});
      p.up += 7;
      p.head({.up = -4});
      fold(p, -0.4);
      breathe(p, u);
    }, {.rate = -1}, {.speed = -0.3})},
    {"Threaten", own("Gape and sway", "fight", 2.6, true, [](APose& p, double t, double u, const ClipContext& a) {
      float_(p, u, 0.5);
      lurk(p, 0.9, 13 * wave(u));
      p.head({.up = 10, .tilt = 6 * wave(u + 0.2)}).jaw(38 + 5 * wave(t * 5) * hold(u, 0.1, 0.3, 0.7, 0.9));
      undulate(p, u * 2, {.stride = a.gaits["swim"].stride, .much = 0.3, .from = 0.45, .head = 0.03});
      fold(p, -1);
      p.look(-9 * wave(u));
      p.blink(0.22);
    }, {.rip = 1.4, .rate = 1.6})},
    {"Sleep", own("Sleep curled up", "rest", 7, true, [](APose& p, double, double u, const ClipContext&) {
      // round itself, its chin on its tail
      float_(p, u, 0.8);
      p.y -= 0.03;
      wind(p, [&](double x) { return V2{270 * (x - 0.12) + 14 * sin(TAU * x) + 2 * wave(u + x), -13 * (1 - x) + 9 * smoothstep(0.1, 0.5, x)}; });
      p.roll += 4 + 2 * wave(u);
      fold(p, 0.4);
      breathe(p, u * 3, 0.7);
      p.blink(1);
    }, {.rip = 0.35, .rate = 0.3})},
    // it has no voice, so it says it with air: three notes, each one a bubble
    {"Call", own("Glug", "voice", 2.2, false, [](APose& p, double t, double u, const ClipContext& a) {
      constexpr double at[] = {0.4, 0.78, 1.25};
      constexpr const char* bubble[] = {"BubbleA", "BubbleB", "BubbleC"};
      const auto glug = mapped(at, [&](double q) { return hold(t, q - 0.1, q, q + 0.05, q + 0.24); });
      const double k = max(glug[0], glug[1], glug[2]), up = hold(t, 0, 0.34, 1.5, 2.1);
      ease(p, 0.85);
      wind(p, [&](double x) { return V2{0, up * (30 * exp(-pow((x - 0.2) / 0.12, 2)))}; });
      p.head({.up = 12 * up + 6 * k, .tilt = 7 * (glug[0] - glug[1] + glug[2])}).jaw(34 * k + 4 * up);
      for (int i = 0; i < 3; i++) {
        const double f = clamp((t - at[i]) / (0.62 + 0.1 * i), 0, 1);
        if (f > 0 && f < 1) out(p, bubble[i], (0.12 + 0.88 * pow(f, 0.8)) * (f > 0.96 ? 0 : 1));
      }
      undulate(p, t * 0.9, {.stride = a.gaits["swim"].stride, .much = 0.3 * up, .from = 0.4});
      scull(p, u * 2, 0.6);
      p.blink(0.5 * k);
    }, {}, {.marks = {{"call", 0.4}}})},

    {"LurkGape", own("Lurk with its mouth open", "tricks", 5.2, true, [](APose& p, double t, double u, const ClipContext& a) {
      // it breathes through its mouth, that is all; it only looks as if it had plans
      const double b = 0.5 - 0.5 * cos(TAU * u * 4), l = keys(t, {{0, 0}, {1.1, 0}, {1.5, 16}, {2.7, 13}, {3.2, -12}, {4.4, -9}, {5.2, 0}});
      float_(p, u, 0.35);
      lurk(p, 1, l);
      p.head({.up = 3 + 5 * b, .left = l * 0.35, .tilt = 5 * wave(u)}).jaw(9 + 19 * b);
      undulate(p, u * 2, {.stride = a.gaits["swim"].stride, .much = 0.13, .from = 0.45, .head = 0.02});
      p.scales.set("Chest4", {1 + 0.05 * b, 1 + 0.035 * b, 1});
      p.scales.set("Chest3", {1 / (1 + 0.05 * b), 1 / (1 + 0.035 * b), 1});
      p.look(l * 0.5, 2);
      p.blink(blinks(t, 0.8, 3.0));
    }, {.rate = 0.8})},
    {"BackAway", own("Draw back into its hole", "tricks", 2.2, false, [](APose& p, double t, double, const ClipContext& a) {
      // tail first and in folds, with its eyes on you and its mouth open all the way
      const double k = keys(t, {{0.1, 0}, {0.3, -0.08}, {1.4, 1.05}, {1.8, 1}}), go = hold(t, 0.2, 0.5, 1.1, 1.7);
      ease(p, 0.85 * (1 - ramp(t, 0.2, 1.3)));
      lurk(p, k);
      p.z += 0.09 * hold(t, 0.1, 0.32, 0.36, 0.7) - 0.16 * k;
      p.head({.up = 3 * k - 8 * go, .tilt = 9 * hold(t, 0.3, 0.6, 0.9, 1.4)}).jaw(9 * k + 26 * go);
      undulate(p, -t * 2.2, {.stride = a.gaits["swimfast"].stride, .much = 0.7 * go, .from = 0.25, .head = 0.08});
      p.blink(blinks(t, 0.16));
    }, {}, {.into = "LurkGape"})},
    {"Strike", own("Strike from its folds", "fight", 1.5, false, [](APose& p, double t, double, const ClipContext& a) {
      const double cock = hold(t, 0, 0.42, 0.5, 0.62), go = hold(t, 0.5, 0.62, 0.72, 1.4), shake = hold(t, 0.72, 0.8, 0.98, 1.2);
      lurk(p, 1.2 * cock);
      ease(p, 0.5 * ramp(t, 0.9, 1.5));
      p.z += -0.1 * cock + 0.44 * go;
      p.y += 0.05 * go;
      p.head({.up = 14 * hold(t, 0.4, 0.58, 0.64, 0.72), .left = 22 * shake * wave(t * 5), .tilt = 14 * shake * wave(t * 5 + 0.2)});
      p.jaw(12 * cock + 58 * hold(t, 0.46, 0.6, 0.65, 0.7) + 7 * shake);
      undulate(p, t * 3, {.stride = a.gaits["swimfast"].stride, .much = 0.8 * hold(t, 0.6, 0.75, 0.9, 1.4), .from = 0.3, .head = 0.1});
      p.blink(0.6 * hold(t, 0.6, 0.66, 0.85, 1));
    }, {.lean = 0.5}, {.marks = {{"bite", 0.69}}})},
    {"KnotSelf", own("Tie itself in a knot", "tricks", 6.4, false, [](APose& p, double t, double u, const ClipContext& a) {
      // in at one end of a knot and out at the other: that is all there is to it, if one has no arms and no bones to speak of
      const double long_ = KNOT().long_, tied = long_ - LEAD + 0.1, nose = keys(t, {{0.1, LEAD - 0.1}, {2.7, tied - 0.05}, {3.0, tied}, {4.1, tied + 0.03}, {4.4, tied + 0.1}, {6.2, long_ - LEAD + runOf(p).len + 0.15}}), stuck = hold(t, 2.8, 3.1, 4.0, 4.3);
      follow(p, KNOT(), nose);
      p.head({.up = 10 * stuck, .left = 26 * stuck * wave((t - 2.8) * 0.8), .tilt = 10 * stuck * wave((t - 2.8) * 0.8 + 0.2)}).look(16 * stuck * wave((t - 2.8) * 0.8));
      p.jaw(3 + 7 * stuck);
      undulate(p, u * 6, {.stride = a.gaits["swim"].stride, .much = 0.16 * (1 - stuck) * sin(PI * u)});
      p.blink(blinks(t, 3.15, 3.4, 4.05));
    }, {.rip = 0.8})},
    {"Corkscrew", own("Swim in a corkscrew", "tricks", 2.4, true, [](APose& p, double, double u, const ClipContext&) {
      // two turns of the screw in a round of the clip; it goes ahead, the screw stays
      const double one = SPIRAL().long_ / 6, s = 3 * one + 2 * one * u, z = 2 * SCREW.step * u;
      follow(p, SPIRAL(), s, 0);
      p.z -= 3 * SCREW.step + z - (runOf(p).front * runOf(p).len * SCREW.step) / one;
      p.jaw(6);
      fold(p, 0.8);
    }, {.rip = 0.7, .rate = 1.7, .lean = 0.7}, {.speed = 0.62})},
    {"Gulp", own("Swallow something big", "eat", 3.6, false, [](APose& p, double t, double u, const ClipContext& a) {
      // and then it has to get past everything there is of it
      const double snap = hold(t, 0.35, 0.6, 0.72, 0.86), chew = hold(t, 0.95, 1.1, 1.25, 1.4), at = keys(t, {{0.8, 0.02}, {1.3, 0.13}, {3.2, 0.82}}), much = 0.62 * hold(t, 0.72, 0.95, 2.3, 3.25);
      ease(p, 0.8 * (1 - hold(t, 0.2, 0.55, 0.9, 1.4)));
      p.up += 10 * hold(t, 0.1, 0.5, 0.8, 1.5);
      p.z += 0.16 * hold(t, 0.4, 0.66, 0.8, 1.6);
      p.jaw(60 * snap + 10 * chew);
      p.head({.up = 20 * snap + 11 * hold(t, 0.9, 1.15, 1.4, 1.8), .tilt = 8 * chew * wave(t * 4)});
      wind(p, [&](double x) { return V2{0, much * 13 * sin(TAU * 1.6 * (x - at))}; });
      if (much > 0.01) bulge(p, at, much);
      undulate(p, u * 4, {.stride = a.gaits["swim"].stride, .much = 0.25, .from = 0.4, .head = 0.05});
      p.blink(max(0.8 * hold(t, 0.9, 1.05, 1.4, 1.6), blinks(t, 2.9)));
    }, {}, {.marks = {{"bite", 0.8}}})},
  });
}

// ---- what only some of them do -----------------------------------------------------------------------------------------------------------------
struct Planted {
  /** 1 lets it down until only its eyes look out. */
  double low = 0;
  double crook = 86;
  /** Bends it further, from the sand (0) to the nose (1). */
  Fn<V2(double f)> way;
};
/**
 * Standing in the sand: the root of the bones is where the sand is and points up, what lies behind it is in the hole (made too small to see), and the
 * front bends over like the crook of a stick.
 */
void planted(APose& p, const Planted& o = {}) {
  const double front = runOf(p).front, low = min(1, o.low), s = 1 - 0.97 * low;
  const auto hid = [&](std::string_view b, double v) { p.scales.set(b, {v, v, v}); p.turn(b, 0.05); };
  wind(p, [&](double x) {
    const double f = clamp(1 - x / front, 0, 1), g = smoothstep(0, 0.25, f);
    const V2 more = o.way ? o.way(f) : V2{0, 0};
    return V2{more[0] * g, 90 + g * (more[1] + 9 * sin(TAU * f) * (1 - low)) - o.crook * smoothstep(0.52, 0.94, f)};
  });
  hid("Loin", 0.03);
  hid("Chest", s);
  p.scales.set("Head", {1 / s, 1 / s, 1 / s});
  out(p, "Sand", 1);
}
/** A garden eel at home: all it does it does from its hole. */
OwnClips garden() {
  OwnClips all{
    {"Stand", own("As it stands in the sand", "stand", 1, true, [](APose& p, double, double, const ClipContext&) { planted(p); }, {.rip = 0})},
    {"Idle", own("Stand in the sand", "stand", 6, true, [](APose& p, double, double u, const ClipContext&) {
      // it leans with the water, the head last
      planted(p, {.way = [&](double f) { return V2{16 * wave(u - 0.18 * f) * f + 9 * wave(2 * u) * f * f, 11 * wave(u + 0.25 - 0.2 * f) * f}; }});
      p.head({.left = 9 * wave(u + 0.3), .tilt = 5 * wave(u)}).look(10 * wave(u + 0.4));
      breathe(p, u * 5);
      p.blink(blinks(u * 6, 1.6, 4.4));
    }, {.rate = 0.5})},
    {"LookAround", own("Look round from its hole", "stand", 6, true, [](APose& p, double t, double u, const ClipContext&) {
      const double l = keys(t, {{0, 0}, {0.5, 0}, {1.1, 74}, {2.2, 66}, {3.1, -70}, {4.6, -78}, {5.4, 0}, {6, 0}});
      planted(p, {.way = [&](double f) { return V2{l * smoothstep(0.1, 0.9, f), 7 * wave(u * 2 - 0.2 * f)}; }});
      p.head({.up = 9 * hold(t, 1.2, 1.4, 1.9, 2.2) - 7 * hold(t, 3.4, 3.6, 4.2, 4.6)}).look(l * 0.2);
      breathe(p, u * 5);
      p.blink(blinks(t, 0.8, 2.6, 5));
    })},
    {"Alert", own("Stretch out of the sand", "stand", 4, true, [](APose& p, double t, double u, const ClipContext&) {
      planted(p, {.crook = 78, .way = [&](double f) { return V2{12 * hold(t, 1.4, 1.55, 2.6, 2.8) * f, 6 + 2 * wave(u - 0.2 * f)}; }});
      p.head({.up = 5}).look(14 * hold(t, 1.2, 1.3, 2.6, 2.75));
      p.jaw(4);
      p.blink(blinks(t, 3.2));
    })},
    {"Eat", own("Pick crumbs out of the current", "eat", 4, true, [](APose& p, double t, double u, const ClipContext&) {
      constexpr double at[] = {0.5, 1.2, 2.5, 3.1};
      const auto peck = mapped(at, [&](double q) { return hold(t, q, q + 0.16, q + 0.22, q + 0.5); });
      const double l = 26 * (peck[0] - peck[1]) + 40 * (peck[2] - 0.6 * peck[3]), k = max(peck[0], peck[1], peck[2], peck[3]);
      double bite = 0;
      for (double q : at) bite = max(bite, hold(t, q + 0.02, q + 0.13, q + 0.17, q + 0.24));
      planted(p, {.way = [&](double f) { return V2{(l + 8 * wave(u)) * f, (peck[1] * 16 - peck[0] * 20 - peck[3] * 14) * smoothstep(0.2, 0.9, f)}; }});
      p.head({.up = 10 * k}).jaw(30 * bite + 5 * max(0.0, wave(t * 3)) * (1 - k));
      p.look(l * 0.4);
      p.blink(blinks(t, 2.1));
    }, {}, {.marks = {{"bite", 0.68}}})},
    {"StandInSand", own("Dance with the current", "tricks", 3.6, true, [](APose& p, double, double u, const ClipContext&) {
      // a whole garden of them does this at once
      planted(p, {.crook = 70, .way = [&](double f) { return V2{38 * wave(u - 0.42 * f) * smoothstep(0, 0.5, f), 26 * wave(2 * u - 0.5 * f) * smoothstep(0, 0.6, f)}; }});
      p.head({.up = 6 * wave(2 * u), .tilt = 14 * wave(u + 0.1)});
      p.jaw(5 + 4 * wave(u * 2));
      p.blink(0.35 + 0.2 * wave(u));
    }, {.rate = 1})},
    {"DuckIn", own("Duck into its hole", "tricks", 0.9, false, [](APose& p, double t, double, const ClipContext&) {
      const double k = keys(t, {{0.12, 0}, {0.42, 1.05}, {0.6, 0.98}, {0.75, 1}});
      planted(p, {.low = clamp(k, 0, 1.04), .crook = 86 - 34 * k, .way = [&](double f) { return V2{10 * wave(t * 3) * f * (1 - k), 8 * hold(t, 0, 0.1, 0.14, 0.3)}; }});
      p.blink(0.9 * hold(t, 0.1, 0.25, 0.42, 0.7)).jaw(6 * hold(t, 0, 0.1, 0.2, 0.35));
    }, {.rate = 2}, {.into = "Peek"})},
    {"Peek", own("Peek out of its hole", "tricks", 4, true, [](APose& p, double t, double, const ClipContext&) {
      const double l = keys(t, {{0, 0}, {0.9, 0}, {1.2, 34}, {1.9, 34}, {2.3, -36}, {3.1, -36}, {3.6, 0}, {4, 0}});
      planted(p, {.low = 1 - 0.05 * hold(t, 0.8, 1.3, 3, 3.6), .crook = 52, .way = [&](double f) { return V2{l * f, 0}; }});
      p.look(l * 0.4);
      p.blink(blinks(t, 0.6, 2.1, 3.3));
    })},
    {"ComeOut", own("Come out of its hole", "tricks", 2.2, false, [](APose& p, double t, double u, const ClipContext&) {
      const double k = keys(t, {{0.1, 1}, {0.6, 0.72}, {0.9, 0.78}, {1.7, -0.02}, {2.1, 0}});
      planted(p, {.low = clamp(k, 0, 1), .crook = 52 + 34 * (1 - k), .way = [&](double f) { return V2{22 * wave(u * 1.5) * f * sin(PI * u), 0}; }});
      p.look(18 * wave(u * 2) * sin(PI * u));
      p.blink(blinks(t, 0.7, 1.5));
    }, {}, {.into = "Idle"})},
  };
  // (without `adrift` before them, as the others have it)
  const AnimalClip peek = *all.at("Peek"), idle = *all.at("Idle");
  all["Scared"] = peek.with({.label = "Shiver in its hole", .kind = "feel", .length = 2, .fn = [](APose& p, double t, double u, const ClipContext& a) {
    planted(p, {.low = 1.02, .crook = 50, .way = [&](double f) { return V2{5 * wave(u * 2) * f, 1.5 * wave(u * 18) * f}; }});
    p.blink(0.35 + 0.65 * hold(t, 0.9, 1, 1.1, 1.3));
    trim(p, t, u, a, true, {.rate = 2});
  }});
  all["Sleep"] = idle.with({.label = "Sleep in the sand", .kind = "rest", .length = 7, .fn = [](APose& p, double t, double u, const ClipContext& a) {
    planted(p, {.crook = 142, .way = [&](double f) { return V2{6 * wave(u - 0.2 * f) * f, 2 * wave(u) * f}; }});
    p.blink(1);
    p.jaw(2);
    trim(p, t, u, a, true, {.rip = 0.4, .rate = 0.3});
  }});
  return all;
}

OwnClips shock() {
  return {{"Shock", own("Give a shock", "fight", 2.6, false, [](APose& p, double t, double u, const ClipContext&) {
    // it bends round what it wants, so that its two ends (which are its two poles) are on either side of it; and then
    const double bend = keys(t, {{0.1, 0}, {0.75, 1.04}, {0.95, 1}, {1.75, 1}, {2.5, 0}}), on = hold(t, 0.92, 0.95, 1.7, 1.78), j = on * wave(t * 13);
    ease(p, 0.6 * (1 - bend));
    wind(p, [&](double x) { return V2{bend * (250 * (x - 0.5) * smoothstep(0, 0.2, x) + 2.5 * j * (x > 0.5 ? 1 : -1)), 5 * bend}; });
    p.x += 0.003 * on * wave(t * 17);
    p.up += 1.4 * j;
    p.head({.up = 8 * on, .left = -20 * bend}).jaw(20 * on + 6 * on * wave(t * 9));
    fold(p, -1.2 * bend);
    // no two flashes in one place
    constexpr const char* bolts[] = {"BoltA", "BoltB", "BoltC", "BoltD"};
    for (int i = 0; i < 4; i++) {
      const int n = int(floor((t - 0.92) * 15));
      if (!(on > 0.5 && (n * 7 + i * 5) % 4 < 2)) continue;
      out(p, bolts[i], 0.7 + 0.3 * ((n * 3 + i) % 3) * 0.5);
      p.turn(bolts[i], 0, 0, ((n * 5 + i * 3) % 3 - 1) * 24);
    }
    scull(p, u * 3, 0.5);
    p.blink(0.55 * on);
  }, {.rate = 2.4}, {.marks = {{"shock", 0.93}}})}};
}
OwnClips holding() {
  return {{"HoldOn", own("Hold on to a stone", "tricks", 4, true, [](APose& p, double, double u, const ClipContext& a) {
    // the mouth does it all; the rest of it hangs in the stream
    out(p, "Stone", 1);
    p.jaw(46 + 3 * wave(u * 6));
    p.z -= 0.05;
    wind(p, [&](double x) { return V2{15 * smoothstep(0.1, 0.5, x) * wave(u), 12 * smoothstep(0.05, 0.4, x) + 7 * x * wave(u + 0.3)}; });
    undulate(p, u * 5, {.stride = a.gaits["swim"].stride, .much = 0.7, .from = 0.3, .head = 0.0});
    p.scales.set("Chest4", {1 + 0.045 * wave(u * 6), 1 + 0.03 * wave(u * 6), 1});
    p.scales.set("Chest3", {1 / (1 + 0.045 * wave(u * 6)), 1 / (1 + 0.03 * wave(u * 6)), 1});
    p.blink(blinks(u * 4, 1.2, 3.1));
  }, {.rate = 1.2})}};
}
OwnClips hanging() {
  return {{"HangUpright", own("Hang upright in the deep", "tricks", 6, true, [](APose& p, double, double u, const ClipContext&) {
    // nothing moves but the red fin: so it was filmed, and nobody knows why
    p.up += 76 + 3 * wave(u);
    p.y += 0.03 * wave(u);
    wind(p, [&](double x) { return V2{6 * sin(TAU * (x - u)), 10 * (0.5 - x) + 4 * wave(u + 0.3 - x * 0.5)}; });
    p.head({.up = -34, .left = 7 * wave(u)});
    moveFin(p, "Oar", {.flap = 26 + 6 * wave(u * 2), .sweep = -34});
    breathe(p, u * 5);
    p.blink(blinks(u * 6, 2.4, 5));
  }, {.rip = 1.15, .rate = 1.7})}};
}
OwnClips pouch() {
  return {
    {"Gulp", own("Swallow a piece of the sea", "eat", 3.4, false, [](APose& p, double t, double u, const ClipContext& a) {
      // the mouth opens like an umbrella; what was in front of it is in it; then the water has to go
      const double wide = hold(t, 0.3, 0.75, 0.95, 1.2), full = keys(t, {{0.7, 0}, {1.2, 1}, {1.7, 0.94}, {2.9, 0.04}, {3.2, 0}}), go = hold(t, 0.35, 0.9, 1.1, 2.6);
      ease(p, 0.75 * (1 - go));
      p.z += 0.2 * go;
      p.up += 9 * wide;
      p.head({.up = 34 * wide, .left = 5 * full * wave(t * 2)});
      p.jaw(66 * wide + 3 * full);
      const double w = 1 + 0.42 * max(full, 0.6 * wide), h = 1 + 0.85 * full;
      p.scales.set("Jaw", {w, h, 1 + 0.05 * full});
      undulate(p, u * 6, {.stride = a.gaits["swim"].stride, .much = 0.7 * hold(t, 0, 0.3, 0.8, 1.4), .from = 0.35, .head = 0.04});
      p.blink(0.8 * hold(t, 1.15, 1.3, 2.3, 2.7));
    }, {}, {.marks = {{"bite", 1.1}}})},
    {"Lure", own("Wave the light on its tail", "tricks", 5, true, [](APose& p, double t, double u, const ClipContext&) {
      // the end of the tail comes round in front of its own mouth, which is open
      wind(p, [&](double x) { return V2{-20 + 330 * smoothstep(0.2, 0.95, x) + 6 * wave(u - x), 7 + 26 * smoothstep(0.35, 0.8, x) * (1 - smoothstep(0.8, 1, x)) + 5 * wave(u * 2 - x)}; });
      p.tail({.wave = 9, .at = t * 1.2, .turns = 1});
      p.left += 40;
      p.head({.up = 9}).jaw(20 + 4 * wave(u * 3)).look(10 * wave(u * 2), 4);
      p.blink(blinks(t, 2.2));
    }, {.rate = 1})},
  };
}
OwnClips silk() {
  return {{"Streamer", own("Flow like a ribbon", "tricks", 2.4, true, [](APose& p, double, double u, const ClipContext&) {
    float_(p, u, 0.6);
    wind(p, [&](double x) { return V2{50 * sin(TAU * (1.5 * x - u)) * smoothstep(-0.1, 0.4, x), 32 * sin(TAU * (1.5 * x - u) + 1.7) * smoothstep(-0.1, 0.5, x)}; });
    p.jaw(12 + 5 * wave(u * 2));
  }, {.rip = 1.1, .rate = 2})}};
}
OwnClips drift() {
  return {{"Drift", own("Drift with the ocean", "tricks", 6, true, [](APose& p, double, double u, const ClipContext&) {
    // three years like this, and it has only to lie flat
    float_(p, u, 2.4);
    p.roll += 34 * wave(u) + 8 * wave(u * 2);
    p.left += 16 * wave(u + 0.2);
    wind(p, [&](double x) { return V2{26 * sin(TAU * (0.7 * x - u)), 14 * wave(u - 0.4 * x)}; });
    fold(p, -0.6);
    p.blink(0.3 + 0.3 * wave(u));
  }, {.rate = 0.6})}};
}
/** Some clips, and those of all of them that this one has not. */
OwnClips without(OwnClips all, std::initializer_list<const char*> names) {
  for (const char* n : names) all[n] = std::nullopt;
  return all;
}

// ---- what they wear ----------------------------------------------------------------------------------------------------------------------------
void cap(Kit& k) {
  const Anchor& a = k.need("hat");
  const double r = max(a.r, 0.036) * 0.98;
  const Skin s = k.on(a.bone);
  const Mat4 m = k.stand("hat", {.up = -r * 0.3, .ahead = r * 0.1});
  const int cols = k.n(30);
  const auto by = [&](List<V2> p) { for (V2& q : p) q = {q[0] * r, q[1] * r}; return p; };
  // the band, the plate of the top that stands up in front, and the piping round it
  lathe(k.sink("band"), by({{0.92, -0.06}, {1.02, -0.04}, {1.03, 0.4}, {1.0, 0.44}}), m, s, {.cols = cols});
  lathe(k.sink("felt"), by({{1.0, 0.38}, {1.1, 0.5}, {1.38, 0.82}, {1.42, 0.94}, {1.34, 1.04}, {0.9, 1.08}, {0.4, 1.02}, {0, 0.98}}), m, s, {.cols = cols, .warp = [&](Vec3& p, double, int) {
    const double f = clamp(p.z / r, -1, 1), up = smoothstep(0.42 * r, 0.95 * r, p.y);
    p.y += up * r * (0.24 * f + 0.05);
    p.z += up * r * 0.1 * f;
  }});
  k.cord("gold", filled(33, [&](int i) {
    const double q = (i / 32.0) * TAU, x = cos(q) * 1.43 * r, z = sin(q) * 1.43 * r, f = clamp(z / r, -1, 1);
    return at3(m, x, 0.92 * r + r * (0.24 * f + 0.05), z + r * 0.1 * f);
  }), r * 0.045, s, {.cols = 6});
  for (double y : {0.05, 0.35}) hoop(k, "gold", m, r * 1.04, y * r, r * 0.03, s);
  // laurel on the band: a row of leaves to each side of the badge
  for (int g : {1, -1}) for (int i = 0; i < 6; i++) {
    const double q = 0.36 + i * 0.27;
    const Vec3 c = at3(m, g * sin(q) * r * 1.05, r * 0.2, cos(q) * r * 1.05), d = Vec3(g * cos(q), i % 2 ? 0.55 : -0.55, -sin(q)).transformDirection(m);
    k.lock(c, d, {.len = r * 0.27, .wide = r * 0.07, .thick = 0.35, .flat = Vec3(g * sin(q), 0, cos(q)).transformDirection(m), .skin = s, .points = 5, .sink = "gold"});
  }
  // the peak, down over the eyes
  const int n = 14;
  const auto P = [&](int i, double j, double low) {
    const double q = (-1 + (2.0 * i) / n) * 0.96, f = j / 5, out = 1.02 + 0.62 * f * pow(cos(q * 0.82), 0.6);
    return at3(m, sin(q) * out * r, r * (0.04 - 0.3 * f * f - 0.05 * f - 0.1 * (1 - cos(q)) * f) - low, cos(q) * out * r);
  };
  for (double low : {0.0, r * 0.05}) {
    Floats A, H;
    const Vec3 up = Vec3(0, low ? -1 : 1, 0.3).transformDirection(m);
    for (int j = 0; j < 6; j++) for (int i = 0; i <= n; i++) {
      const Vec3 p = P(i, j, low);
      A.insert(A.end(), {float(p.x), float(p.y), float(p.z)});
      H.insert(H.end(), {float(up.x), float(up.y), float(up.z)});
    }
    addGrid(k.sink("peak"), 6, n + 1, A, [&](int, int) -> const Skin& { return s; }, {.hint = &H});
  }
  k.cord("peak", filled(n + 1, [&](int i) { return P(i, 5, r * 0.025); }), r * 0.05, s, {.cols = 6});
  k.cord("gold", filled(n + 1, [&](int i) { return P(i, 0.4, -r * 0.05); }), r * 0.05, s, {.cols = 6});
  for (int g : {0, n}) k.bead("gold", P(g, 0.2, -r * 0.05), r * 0.1, s, {.rows = 6, .cols = 10});
  // the badge: a key on a shield
  const Mat4 b = m.clone().multiply(Mat4().makeTranslation(0, r * 0.72, r * 1.3)).multiply(Mat4().makeRotationX(1.0));
  lathe(k.sink("gold"), by({{0, -0.05}, {0.26, -0.03}, {0.27, 0.05}, {0.2, 0.09}, {0, 0.1}}), b, s, {.cols = 16});
  hoop(k, "band", b, r * 0.075, r * 0.1, r * 0.028, s);
  k.cord("band", {at3(b, 0, r * 0.1, r * 0.06), at3(b, 0, r * 0.1, r * 0.12), at3(b, 0, r * 0.1, r * 0.19)}, r * 0.026, s, {.cols = 5});
}

void braces(Kit& k) {
  const Shape& s = shapeOf(k.traits);
  const Hull& h = s.h;
  const double H = s.H;
  const Skin head = k.on("Head"), jaw = k.on("Jaw");
  // a wire along the teeth with a bracket on each, and a loop of elastic on every other one; `along` from the one before to the one after
  const auto row = [&](const List<RingPoint>& line, const Skin& skin, const auto& along, bool closed = false) {
    k.cord("steel", mapped(line, [&](const RingPoint& q) { return Vec3(q.p.clone().addScaledVector(q.n, 0.0036 * H)); }), 0.0016 * H, skin, {.closed = closed, .cols = 5, .caps = !closed});
    for (int i = 0; i < int(line.size()); i++) {
      const RingPoint& q = line[i];
      const Vec3 y = q.n.clone().normalize(), way = along(i), x = way.clone().addScaledVector(y, -way.dot(y)).normalize(), z = Vec3().crossVectors(x, y);
      const Mat4 m = Mat4().makeBasis(x, y, z).setPosition(q.p.clone().addScaledVector(y, 0.0018 * H));
      box(k.sink("steel"), m, {0.0085 * H, 0.0042 * H, 0.0078 * H}, skin);
      if (i % 2) k.cord("elastic", filled(9, [&](int j) { const double a = (j / 8.0) * TAU; return at3(m, cos(a) * 0.0036 * H, 0.0034 * H, sin(a) * 0.0036 * H); }), 0.0013 * H, skin, {.cols = 5});
    }
  };
  if (s.mouth) for (int g : {1, -1}) {
    const double T = s.b.mouth->lip * H;
    const auto l = lipLine(s, g, T * 0.75, 12, T);
    List<RingPoint> all;
    for (size_t i = 3; i < l.size(); i++) { const Onto q = k.flesh.onto(Vec3(l[i])); all.push_back({q.p, q.n}); }
    for (int i = int(all.size()) - 2; i >= 0; i--) { const RingPoint q = all[i]; all.push_back({q.p.clone().setX(-q.p.x), q.n.clone().setX(-q.n.x)}); }
    const int n = int(all.size());
    row(all, g > 0 ? head : jaw, [&](int i) { return Vec3(all[min(n - 1, i + 1)].p.clone().sub(all[max(0, i - 1)].p)); });
  } else {
    const Outline e = h.at(h.nose());
    const int n = 14;
    const auto ring = filled(n, [&](int i) { const double a = (double(i) / n) * TAU; return RingPoint{Vec3(cos(a) * e.w * 1.06, e.y + sin(a) * e.up * 1.06, h.nose() - 0.012 * H), Vec3(cos(a), sin(a), 0)}; });
    row(ring, jaw, [&](int i) { return Vec3(ring[(i + 1) % n].p.clone().sub(ring[(i + n - 1) % n].p)); }, true);
  }
  // what holds it at night: a bow of wire out in front, hooked to a strap round the head
  const double z = lerp(s.eye[2], s.Z(s.b.neck), 0.42), t = 0.004 * H;
  const Outline c = h.at(z);
  auto ring = k.strap("strap", {0, c.y, z}, {0, 0.22, 1}, {.wide = 0.026 * H, .thick = t, .skin = [&](const Vec3&) { return head; }});
  std::erase_if(ring, [](const RingPoint& q) { return !(q.p.x > 0); });
  const RingPoint e = *std::min_element(ring.begin(), ring.end(), [&](const RingPoint& a, const RingPoint& b) { return abs(a.p.y - c.y) < abs(b.p.y - c.y); });
  for (int g : {1, -1}) {
    const Vec3 p = e.p.clone().setX(e.p.x * g), n = e.n.clone().setX(e.n.x * g);
    buckle(k, "steel", {p.clone().addScaledVector(n, t), n}, 0.026 * H, Vec3(0, 0, 1).addScaledVector(n, -n.z), head);
  }
  const double wide = max(h.at(h.nose() - 0.04).w, h.at(z).w), front = h.snout() + 0.026 * H, y = s.mouth ? s.mouth->tip[1] + 0.012 * H : c.y, x0 = max(e.p.x + 0.006, wide + 0.006);
  k.cord("steel", {{x0, e.p.y, e.p.z}, {x0 * 0.98, lerp(e.p.y, y, 0.6), lerp(e.p.z, front, 0.5)}, {x0 * 0.62, y, front - 0.02 * H}, {0, y, front}, {-x0 * 0.62, y, front - 0.02 * H}, {-x0 * 0.98, lerp(e.p.y, y, 0.6), lerp(e.p.z, front, 0.5)}, {-x0, e.p.y, e.p.z}}, 0.0024 * H, head, {.cols = 7});
  k.bead("pad", {0, y, front + 0.001}, {0.011 * H, 0.0075 * H, 0.0065 * H}, head);
  for (int g : {1, -1}) k.cord("steel", {{g * 0.007 * H, y, front - 0.001}, {g * 0.006 * H, y + 0.002, lerp(front, h.snout(), 0.5)}, {g * 0.005 * H, y, h.snout() - 0.012}}, 0.0018 * H, head, {.cols = 5});
}

/** A letter for the scarf, in strokes: u along the body to the tail, v up, both -1 to 1. */
const List<List<V2>>& letter(char c) {
  static const List<List<V2>> E{{{0.7, 0.9}, {-0.7, 0.9}, {-0.7, -0.9}, {0.7, -0.9}}, {{-0.7, 0}, {0.5, 0}}}, L{{{-0.6, 0.9}, {-0.6, -0.9}, {0.7, -0.9}}};
  return c == 'E' ? E : L;
}
void scarf(Kit& k) {
  const Anchor& a = k.need("neck");
  const Shape& s = shapeOf(k.traits);
  const double w = max(a.r * 0.5, 0.024), t = a.r * 0.11;
  const auto& skin = k.trunkAt;
  // three times round, no turn lying quite on the last
  struct Turn { double d, tip; const char* ch; double x; };
  for (const Turn& o : {Turn{0.42, 0.16, "night", 0}, Turn{-0.42, -0.14, "wool", 0.4}, Turn{0, 0.04, "wool", 1.1}})
    k.strap(o.ch, a.at.clone().addScaledVector(a.ahead, o.d * w * 2), a.ahead.clone().add(Vec3(0.07 - o.tip * 0.4, o.tip, 0)), {.wide = w * 1.15, .thick = t * 1.2, .off = t * o.x, .round = true, .skin = skin});
  // the long end, along the left side to where the wool gave out; a tile for every letter
  const std::string_view text = "EEEEEL";
  const int n = int(text.size());
  const double H2 = min(a.r * 0.62, 0.05), z0 = a.at.z - w * 0.4, z1 = max(s.Z(-0.56), s.h.end() * 0.72), step = (z0 - z1) / n;
  const auto put = [&](double z, double v, double up) {
    const double g = min(H2, s.h.at(z).up * 0.72);
    Place q = flank(k, z, 16 + 7 * sin((z - z0) * 14));
    const Vec3 y = Vec3(0, 1, 0).addScaledVector(q.n, -q.n.y).normalize();
    return lay(k, q.p.addScaledVector(y, v * g), up);
  };
  for (int i = 0; i < n; i++) {
    const double a0 = z0 - i * step, a1 = a0 - step;
    const int cols = 7;
    const Sheet grid = filled(8, [&](int r) { return filled(cols, [&](int c) { return put(lerp(a0, a1, r / 7.0), 1 - (2.0 * c) / (cols - 1), t * 0.4).p; }); });
    k.cloth(i % 2 ? "night" : "wool", grid, {.off = t * 0.4, .thick = t * 0.7, .even = 1, .skin = skin});
    for (const auto& l : letter(text[i])) {
      List<Vec3> pts;
      Vec3 up(1, 0, 0);
      for (size_t j = 0; j + 1 < l.size(); j++) for (int e = 0; e < 5; e++) {
        const double f = e / 4.0;
        const Place q = put(lerp(a0, a1, 0.5 + 0.3 * lerp(l[j][0], l[j + 1][0], f)), 0.62 * lerp(l[j][1], l[j + 1][1], f), t * 1.4);
        if (!e && j) continue;
        pts.push_back(q.p);
        up = q.n;
      }
      for (size_t j = 0; j + 1 < pts.size(); j++) k.cord("pale", {pts[j], pts[j].clone().lerp(pts[j + 1], 0.5), pts[j + 1]}, Girth(t * 0.35, H2 * 0.115), skin, {.cols = 6, .up = up});
    }
    // a stripe where two tiles are sewn together
    const auto stripe = mapped(List<double>{-1, -0.5, 0, 0.5, 1}, [&](double v) { return put(a1, v, t * 1.1).p; });
    k.cord("pale", stripe, Girth(t * 0.3, 0.0045), skin, {.cols = 6, .up = put(a1, 0, 0).n});
  }
  for (int i = 0; i < 7; i++) {
    const double v = -0.9 + 0.3 * i;
    const auto q = mapped(List<double>{0, 0.5, 1}, [&](double f) { return put(z1 - 0.045 * f, v * (1 + 0.12 * f), t * (0.9 - 0.4 * f)).p; });
    k.cord(i % 2 ? "night" : "wool", q, [](double f) { return Girth(0.0042 * (1 + 0.35 * f)); }, skin, {.cols = 6});
  }
  // the short end, thrown over the other shoulder
  const auto e = mapped(List<double>{0, 0.33, 0.66, 1}, [&](double f) { return flank(k, a.at.z - w * 0.6 - 0.13 * f, 150 + 22 * f, t * 1.0); });
  k.cord("wool", mapped(e, [](const Place& q) { return q.p; }), Girth(t * 0.6, w * 0.62), skin, {.cols = 8, .up = e[1].n});
  for (int i = 0; i < 5; i++) {
    const double v = (i - 2) * 0.24 * w;
    const Place& q = e[3];
    const Vec3 d = q.p.clone().sub(e[2].p).normalize(), x = Vec3().crossVectors(q.n, d);
    k.cord("pale", {q.p.clone().addScaledVector(x, v), q.p.clone().addScaledVector(x, v * 1.15).addScaledVector(d, 0.018), lay(k, q.p.clone().addScaledVector(x, v * 1.3).addScaledVector(d, 0.036), t * 0.5).p}, 0.0045, skin, {.cols = 6});
  }
}

void sleeve(Kit& k) {
  const Anchor& g = k.need("girth");
  const Shape& s = shapeOf(k.traits);
  const int n = 6;
  const double z0 = min(g.at.z + 0.07, k.need("neck").at.z - 0.03), z1 = z0 - 0.4 * k.b("long"), t = g.r * 0.075, gap = (z0 - z1) / (n * 2 + 1);
  const auto& skin = k.trunkAt;
  const auto tube = [&](const Vec3& p, std::string_view part, const Prim&) { return part == "trunk" ? min(z0 - p.z, p.z - z1) : -1; };
  const auto band = [&](const Vec3& p, std::string_view part, const Prim&) {
    const double v = (z0 - p.z) / gap, i = floor(v);
    return part == "trunk" && int(i) % 2 == 1 && v > 0 && v < n * 2 + 1 ? min(v - i, i + 1 - v) * gap : -max(0.0005, min(abs(v - floor(v)), 1)) * gap;
  };
  k.shell("wool", t, tube, {.even = 3, .also = {.channel = "ring", .where = band}});
  // cuffs, ribbed; at the end where the hand would be it has been turned up
  for (const V2& e : {V2{z0, 0.028}, V2{z1, 0.044}}) {
    const double w = e[1];
    Vec3 c = flank(k, e[0], 90).p;
    c.add(flank(k, e[0], -90).p).multiplyScalar(0.5);
    const auto out = k.strap("cuff", c, {0, 0, 1}, {.wide = w, .thick = t * 1.3, .off = t * 0.6, .skin = skin});
    const int m = int(round(double(out.size()) * 0.9));
    for (int i = 0; i < m; i++) {
      const RingPoint& q = out[size_t(floor((double(i) / m) * double(out.size())))];
      const Vec3 p = q.p.clone().addScaledVector(q.n, t * 0.35);
      k.cord("cuff", mapped(List<double>{-0.44, 0, 0.44}, [&](double f) { return Vec3(p.clone().add(Vec3(0, 0, f * w))); }), t * 0.42, skin(q.p), {.cols = 5});
    }
  }
  // the elbow
  const double ze = lerp(z0, z1, 0.47), R = min(g.r * 0.62, s.h.at(ze).up * 0.6);
  const Place at = flank(k, ze, 6);
  const PatchAt on = patch(k, "patch", at, {R, R * 1.25}, {.off = t * 1.5, .thick = t * 0.6});
  for (int i = 0; i < 18; i++) {
    const double a = (i / 18.0) * TAU;
    const auto f = [&](double v, double u) { return on(cos(a) * v, sin(a) * v, u).p; };
    k.cord("thread", {f(0.86, 0.0005), f(0.95, 0.002), f(1.06, 0)}, 0.0019, at.skin, {.cols = 5});
  }
  for (int i = 0; i < 3; i++) {
    const Place q = flank(k, z1 + 0.016 + i * 0.022, -28, t * 2.4);
    const Mat4 m = stud(q);
    lathe(k.sink("button"), {{0.0072, -0.002}, {0.0085, 0.001}, {0.0072, 0.0034}, {0.004, 0.0024}, {0, 0.002}}, m, q.skin, {.cols = 12});
    for (int x : {-1, 1}) k.bead("thread", at3(m, x * 0.0022, 0.0028, 0), 0.0012, q.skin, {.rows = 3, .cols = 5});
  }
}

void bunting(Kit& k) {
  const Shape& s = shapeOf(k.traits);
  const double z0 = min(k.need("neck").at.z - 0.06, s.Z(0.2)), z1 = max(s.h.end() + 0.16, s.Z(-0.62)), tall = 0.15;
  const int n = 3;
  const auto& skin = k.trunkAt;
  constexpr const char* flags[] = {"red", "blue", "yellow", "green"};
  List<Vec3> tops;
  for (int i = 0; i < n; i++) {
    const double z = lerp(z0, z1, double(i) / (n - 1));
    const Place q = flank(k, z, 90);
    const Outline r = s.h.at(z);
    const double t = max(0.0035, r.w * 0.07);
    const auto out = k.strap("strap", {0, r.y + (r.up - r.down) / 2, z}, {0, 0, 1}, {.wide = max(0.016, r.w * 0.34), .thick = t, .skin = skin});
    const RingPoint& b = out[size_t(round(double(out.size()) * 0.2))];
    const Mat4 m = Mat4().setPosition(q.p.x, q.p.y, z);
    buckle(k, "pole", b, max(0.018, r.w * 0.36), Vec3(0, 1, 0).addScaledVector(b.n, -b.n.y), skin(b.p));
    // a foot, a pole with a knob, and rings for the string (it stands beside the fin, not in it)
    lathe(k.sink("pole"), {{0.016, 0}, {0.018, 0.006}, {0.009, 0.014}, {0.0066, 0.02}, {0.006, tall}, {0.0088, tall + 0.002}, {0.0088, tall + 0.007}, {0.004, tall + 0.01}}, m.clone().multiply(Mat4().makeTranslation(0.004, t * 0.5, 0)), q.skin, {.cols = 10});
    k.bead("pole", at3(m, 0.004, tall + 0.021, 0), 0.014, q.skin);
    tops.push_back(at3(m, 0.004, tall - 0.006, 0));
  }
  const auto under = [&](const Vec3& p) { return skin(Vec3(0, s.h.at(p.z).y, p.z)); };
  for (int i = 0; i + 1 < n; i++) {
    const Vec3 &a = tops[i], &b = tops[i + 1];
    const int N = 6;
    const auto on = [&](double f) { return Vec3(a.clone().lerp(b, f).add(Vec3(0, -0.03 * 4 * f * (1 - f), 0))); };
    k.cord("string", filled(13, [&](int j) { return on(j / 12.0); }), 0.0026, under, {.cols = 6});
    for (int j = 0; j < N; j++) {
      const double f = (j + 0.5) / N, l = 0.078, w = ((a.z - b.z) / N) * 0.46, sway = 0.006 * sin((i * N + j) * 2.1);
      const Vec3 p = on(f), d = on(f + 0.02).sub(on(f - 0.02)).normalize();
      k.cord(flags[(i * N + j) % 4], {p, p.clone().add(Vec3(sway, -l * 0.5, 0)), p.clone().add(Vec3(-sway * 0.6, -l, 0))}, [&](double v) { return Girth(0.0016, w * (1 - v) + 0.0008); }, under(p), {.cols = 6, .up = Vec3().crossVectors(d, Vec3(0, -1, 0)).normalize()});
      k.cord("string", {p.clone().addScaledVector(d, -w), p, p.clone().addScaledVector(d, w)}, 0.0036, under(p), {.cols = 6});
    }
  }
  // and a little cord left over behind
  const Vec3& e = tops[n - 1];
  k.cord("string", {e, e.clone().add(Vec3(0.012, -0.03, -0.018)), e.clone().add(Vec3(0.004, -0.062, -0.012))}, 0.0024, under(e), {.cols = 6});
}

void bulb(Kit& k) {
  const Anchor& a = k.need("tail");
  const Shape& s = shapeOf(k.traits);
  const auto& skin = k.trunkAt;
  const double z = a.at.z, r = clamp(a.r * 0.85, 0.024, 0.044), t = r * 0.16;
  const Outline e = s.h.at(z);
  const auto out = k.strap("strap", {0, e.y + (e.up - e.down) / 2, z}, {0, 0, 1}, {.wide = r * 1.3, .thick = t, .skin = skin});
  const RingPoint& b = out[size_t(round(double(out.size()) * 0.3))];
  buckle(k, "brass", b, r * 1.5, Vec3(0, 1, 0).addScaledVector(b.n, -b.n.y), skin(b.p));
  const Place q = flank(k, z, 90);
  const Skin& under = q.skin;
  const double high = 0.05, f = high / r;
  const Mat4 m = Mat4().setPosition(0, q.p.y, z).multiply(Mat4().makeRotationX(-0.2));
  const auto L = [&](List<V2> p) { for (V2& v : p) v = {v[0] * r, v[1] * r}; return p; };
  // a china foot, the socket with its thread, the glass, and in it the wire that glows
  lathe(k.sink("china"), L({{1.25, 0}, {1.3, 0.2}, {0.95, 0.5}, {0.72, f - 0.1}, {0.9, f + 0.05}, {0.9, f + 0.3}, {0.6, f + 0.36}}), m, under, {.cols = 18});
  lathe(k.sink("brass"), L({{0.62, f + 0.2}, {0.74, f + 0.3}, {0.68, f + 0.42}, {0.78, f + 0.54}, {0.7, f + 0.66}, {0.8, f + 0.78}, {0.7, f + 0.92}, {0.5, f + 0.98}}), m, under, {.cols = 18});
  lathe(k.sink("glass"), L({{0.6, f + 0.9}, {0.72, f + 1.15}, {1.15, f + 1.7}, {1.5, f + 2.35}, {1.5, f + 2.9}, {1.2, f + 3.45}, {0.65, f + 3.78}, {0, f + 3.88}}), m, under, {.cols = 22});
  const auto g = [&](double x, double y) { return at3(m, x * r, (f + y) * r, 0); };
  for (int x : {-1, 1}) k.cord("brass", {g(x * 0.25, 0.9), g(x * 0.32, 1.5), g(x * 0.62, 2.35)}, r * 0.05, under, {.cols = 5});
  k.cord("wire", filled(13, [&](int i) { return g(-0.62 + (1.24 * i) / 12, 2.35 + (i % 2 ? 0.36 : 0) + 0.25 * sin((i / 12.0) * PI)); }), r * 0.085, under, {.cols = 6});
  k.bead("wire", g(0, 2.5), r * 0.34, under, {.rows = 6, .cols = 10});
  // the switch on a round plate, and its flex wound round the tail to a plug that is in nothing
  const Place w = flank(k, z + r * 2.7, 28, t * 0.6);
  const Mat4 sm = stud(w);
  lathe(k.sink("china"), L({{0.72, -0.1}, {0.74, 0.16}, {0.5, 0.3}, {0, 0.32}}), sm, w.skin, {.cols = 16});
  k.cord("brass", {at3(sm, 0, r * 0.26, 0), at3(sm, 0, r * 0.46, r * 0.1), at3(sm, 0, r * 0.66, r * 0.26)}, [&](double v) { return Girth(r * (0.1 + 0.05 * v)); }, w.skin, {.cols = 6});
  const auto run = filled(30, [&](int i) { const double v = i / 29.0; return flank(k, z + r * lerp(2.9, 7.4, v), 28 + 360 * 1.6 * v, r * 0.13); });
  List<Vec3> flex{flank(k, z + r * 0.8, 60, r * 0.2).p};
  flex.push_back(flank(k, z + r * 1.8, 40, r * 0.25).p);
  for (const Place& v : run) flex.push_back(v.p);
  k.cord("flex", flex, r * 0.13, skin, {.cols = 6});
  const Place& p = run[29];
  const Vec3 d = p.p.clone().sub(run[27].p).normalize();
  const Mat4 pm = Mat4().makeBasis(p.n.clone().cross(d).normalize(), d, p.n.clone().negate()).setPosition(p.p.clone().addScaledVector(p.n, r * 0.2));
  lathe(k.sink("china"), L({{0.16, -0.3}, {0.34, -0.1}, {0.48, 0.25}, {0.5, 0.7}, {0, 0.72}}), pm, p.skin, {.cols = 14});
  for (int x : {-1, 1}) k.cord("brass", {at3(pm, x * r * 0.22, r * 0.68, 0), at3(pm, x * r * 0.22, r * 0.95, 0), at3(pm, x * r * 0.22, r * 1.25, 0)}, r * 0.075, p.skin, {.cols = 6});
}

List<WearDef> wardrobe() {
  return {
    {.id = "eel-cap", .label = "Doorman's cap", .about = "Wine-red, with gold braid and a polished peak. It has been standing in the same door for eleven years.", .slot = "head",
     .channels = {{"felt", {"felt", "#8c2338"}}, {"band", {"cloth", "#2a2230"}}, {"peak", {"plastic", "#1b1a20"}}, {"gold", {"metal", "#e2b444"}}}, .build = cap},
    {.id = "eel-braces", .label = "Braces", .about = "It keeps its mouth open all day anyway, so its teeth may as well be straight. Three more years.", .slot = "face",
     .channels = {{"steel", {"metal", "#c9d2d8"}}, {"elastic", {"rubber", "#ff6fa3"}}, {"strap", {"cloth", "#3f8fc4"}}, {"pad", {"cloth", "#f3efe4"}}}, .build = braces},
    {.id = "eel-scarf", .label = "Endless scarf", .about = "Knitted for somebody with no shoulders and all the time in the world. It says what it says for as long as the wool lasted.", .slot = "neck",
     .channels = {{"wool", {"knit", "#c8432f"}}, {"pale", {"knit", "#f2e3c4"}}, {"night", {"knit", "#2f5a7d"}}}, .build = scarf},
    {.id = "eel-sleeve", .label = "A sleeve", .about = "It asked for a pullover. Whoever knitted it began with an arm, saw that it fitted, and stopped.", .slot = "body",
     .channels = {{"wool", {"knit", "#e9b23c"}}, {"ring", {"knit", "#3f7f78"}}, {"cuff", {"knit", "#f3e8d0"}}, {"patch", {"leather", "#8a5230"}}, {"thread", {"cloth", "#f3e8d0"}}, {"button", {"plastic", "#a8432f"}}}, .build = sleeve},
    {.id = "eel-bunting", .label = "Bunting", .about = "Flags from one end to the other. It is always somebody's birthday, and nobody else is long enough.", .slot = "back",
     .channels = {{"strap", {"leather", "#6b4630"}}, {"pole", {"metal", "#d3a848"}}, {"string", {"braid", "#f0e6cf"}}, {"red", {"cloth", "#d9452f"}}, {"blue", {"cloth", "#3c7fc0"}}, {"yellow", {"cloth", "#f2c032"}}, {"green", {"cloth", "#4f9a58"}}}, .build = bunting},
    {.id = "eel-bulb", .label = "Light bulb", .about = "Screwed into a brass socket on the tail, with a switch it cannot reach. On some of them it even works.", .slot = "tail",
     .channels = {{"brass", {"metal", "#cf9f3f"}}, {"strap", {"rubber", "#2f2b30"}}, {"glass", {"glass", "#ffe9a8", 0.42}}, {"wire", {"glow", "#ffd24a"}}, {"flex", {"braid", "#b8433a"}}, {"china", {"plastic", "#f0eadc"}}}, .build = bulb},
  };
}

// ---- what they have with them, drawn so small that it does not show until a clip brings it out (`out`) ----------------------------------------
/** A heap of sand with a hole in it; up is where the garden eel's nose points. */
void heap(Kit& k) {
  const Skin s = k.on("Sand");
  const Mat4 m = Mat4().makeScale(1 / HIDE, 1 / HIDE, 1 / HIDE).multiply(Mat4().makeRotationX(PI / 2));
  lathe(k.sink("sand"), {{0, -0.045}, {0.12, -0.04}, {0.19, -0.018}, {0.2, 0.0}, {0.165, 0.018}, {0.115, 0.046}, {0.072, 0.08}, {0.05, 0.088}, {0.037, 0.078}, {0.03, 0.03}, {0, 0.02}}, m, s, {.cols = k.n(40), .warp = [](Vec3& p, double q, int) {
    const double f = 1 + 0.06 * sin(q * 3 + 1) + 0.045 * sin(q * 5);
    p.x *= f;
    p.z *= f;
    if (p.y > 0) p.y *= 1 + 0.14 * sin(q * 4 + 2);
    p.y += 0.004 * sin(hypot(p.x, p.z) * 150) * smoothstep(0.05, 0.1, hypot(p.x, p.z));
  }});
  for (int i = 0; i < 26; i++) {
    const double a = i * 2.4, r = 0.075 + 0.105 * mod(i * 0.618, 1), y = lerp(0.082, 0.012, smoothstep(0.07, 0.18, r));
    k.bead("grit", Vec3(cos(a) * r, y, sin(a) * r).applyMatrix4(m), (0.004 + 0.005 * mod(i * 0.37, 1)) / HIDE, s, {.rows = 4, .cols = 6});
  }
  // a shell somebody has left
  const Vec3 c(0.135, 0.02, 0.05);
  for (int i = 0; i < 7; i++) {
    const double a = -1.05 + (i / 6.0) * 2.1;
    const Vec3 d(-0.42 * cos(a), cos(a), sin(a) * 0.9);
    k.cord("shell", {c.clone().applyMatrix4(m), c.clone().addScaledVector(d, 0.026).add(Vec3(0.008, 0.002, 0)).applyMatrix4(m), c.clone().addScaledVector(d, 0.046).applyMatrix4(m)}, [](double f) { return Girth((0.0035 + 0.0058 * f) / HIDE); }, s, {.cols = 6});
  }
  k.bead("shell", c.clone().add(Vec3(0.003, -0.002, 0)).applyMatrix4(m), {0.007 / HIDE, 0.006 / HIDE, 0.015 / HIDE}, s, {.rows = 5, .cols = 8});
}
/** Flashes: three jagged ones out from the body, round the bone they stand on. */
void bolt(Kit& k, const Str& bone) {
  const auto at = k.local(bone, 1 / HIDE);
  const Skin s = k.on(bone);
  for (int i = 0; i < 3; i++) {
    const double a = (i / 3.0) * TAU + 0.6, ux = cos(a), uy = sin(a), z0 = 0.02 * (i - 1);
    const auto pts = mapped(List<V3>{{0.1, 0, 0}, {0.145, 0.03, 0.03}, {0.15, -0.022, 0.005}, {0.205, 0.016, 0.045}, {0.21, -0.02, 0.02}, {0.275, 0.01, 0.055}}, [&](const V3& q) { return at(ux * q[0] - uy * q[1], uy * q[0] + ux * q[1], z0 + q[2] * (i % 2 ? -1 : 1)); });
    for (size_t j = 0; j + 1 < pts.size(); j++) {
      const V3 &p = pts[j], &q = pts[j + 1];
      k.cord("bolt", {p, {(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2}, q}, (0.0135 - 0.002 * double(j)) / HIDE, s, {.cols = 5});
    }
  }
}
/** A stone with weed on it, for a mouth to hold on to. */
void stone(Kit& k) {
  const auto at = k.local("Stone", 1 / HIDE);
  const Skin s = k.on("Stone");
  k.bead("stone", at(0.01, -0.03, 0.215), {0.17 / HIDE, 0.15 / HIDE, 0.16 / HIDE}, s, {.rows = 14, .cols = 22, .warp = [](Vec3& p) {
    p.multiplyScalar(1 + 0.16 * sin(p.x * 3 + 1) * cos(p.y * 2.6) + 0.1 * sin(p.z * 5 + p.x * 3 + p.y * 2));
    if (p.y < -0.62) p.y = -0.62 + (p.y + 0.62) * 0.3;
    if (p.z < -0.86) p.z = -0.86;
  }});
  for (int i = 0; i < 7; i++) {
    const double a = i * 2.1;
    if (mod(a, TAU) > 3.6 && mod(a, TAU) < 5.8) continue;
    k.bead("barnacle", at(0.01 + 0.16 * cos(a), -0.02 + 0.05 * sin(i * 2), 0.215 + 0.14 * sin(a) * 0.9), {0.022 / HIDE, 0.022 / HIDE, 0.022 / HIDE}, s, {.rows = 5, .cols = 9});
  }
  for (int i = 0; i < 7; i++) {
    const double a = -0.5 + i * 0.55, r = 0.1 + 0.03 * sin(i * 3), x = cos(a) * r, z = 0.22 + sin(a) * r * 0.8, l = 0.09 + 0.05 * mod(i * 0.618, 1);
    k.cord("weed", {at(x * 0.9, 0.06, z), at(x * 1.02, 0.1 + l * 0.4, z - 0.02), at(x * 0.95, 0.1 + l * 0.8, z - 0.06), at(x * 1.05, 0.1 + l, z - 0.11)}, [](double f) { return Girth(0.0028 / HIDE, (0.009 * (1 - 0.7 * f)) / HIDE); }, s, {.cols = 6});
  }
}

// ---- its coat ----------------------------------------------------------------------------------------------------------------------------------
/** Where on the trunk a place is: how high (-1 to 1), how much of the face it is, and a wandering number for edges. */
struct Where {
  double hi, wild, face;
  double over(double at, double soft = 0.1) const { return edge(hi, at, soft); }
  double under(double at, double soft = 0.1) const { return 1 - edge(hi, at, soft); }
};
/** Rows of dots along the body, one every `gap`, at these heights (-1 to 1). */
double dots(const Spot& p, double hi, double gap, std::initializer_list<double> at) {
  double m = 0;
  int i = 0;
  for (double y : at) {
    const double v = p.z / gap + i++ * 0.5, f = abs(v - floor(v) - 0.5) * gap;
    m = max(m, 1 - edge(hypot(f, (hi - y) * 0.07), 0.0062, 0.003));
  }
  return m;
}
/** The patterns. */
void coat(Spot& p, const Rec<RGB>& c, const Traits& t, const Shape& s, const Where& w) {
  const double hi = w.hi, wild = w.wild, face = w.face, seed = t.seed;
  const Str& pat = t.pattern;
  const RGB &dark = c["dark"], &light = c["light"], &mark = c["mark"];
  if (pat == "leopard") {
    // dark plates with pale lines between them, small on the face
    const auto plate = [&](double size, double line, double big) { const Cell e = cells(p.x, p.y, p.z, size, seed, 0.75); return edge(e.d2 - e.d, line, 0.06) * (1 - edge(e.d, big, 0.06)); };
    const double m = edge(face, 0.45, 0.2);
    p.mix(light, 0.6 * w.under(-0.4 + wild, 0.2)).mix(dark, (m < 1 ? plate(0.054, lerp(0.13, 0.22, w.under(0, 0.8)), 0.52) * (1 - m) : 0) * (0.95 - 0.2 * w.under(-0.7, 0.2))).mix(dark, m > 0 ? 0.9 * plate(0.027, 0.24, 0.42) * m : 0);
  } else if (pat == "moss") {
    p.mix(dark, 0.55 * w.over(0.45 + wild, 0.4)).mix(light, 0.55 * w.under(-0.35 + wild, 0.4)).mix(dark, 0.4 * patches(p, 0.05, 0.36, seed)).mix(mark, 0.6 * patches(p, 0.035, 0.3, seed + 4)).mix(dark, 0.5 * spots(p, 0.022, 0.2, seed + 2));
  } else if (pat == "maze") {
    const Cell e = cells(p.x, p.y, p.z, 0.046, seed, 0.7);
    const double r = (0.27 + 0.1 * e.id) * (1 - 0.35 * face);
    p.mix(dark, 0.55 * w.over(0.35 + wild, 0.3)).mix(dark, 0.9 * (1 - edge(e.d, r + 0.13, 0.05))).mix(light, 1 - edge(e.d, r, 0.05));
    p.mix(mark, 0.65 * w.under(-0.62 + wild, 0.15));
    if (face > 0.2) p.mix(dark, 0.85 * stripes(p, p.z + 0.3 * abs(p.y), 0.05, 0.3, 0.25, seed) * edge(face, 0.55, 0.2));
  } else if (pat == "snowflake") {
    const double b = patches(p, 0.06, 0.44, seed + 1), e = spots(p, 0.045, 0.2, seed + 6);
    p.set(light).mix(c["coat"], 0.5 * w.over(0.1 + wild, 0.4)).mix(dark, 0.92 * b).mix(mark, e * edge(b, 0.6, 0.2)).mix(dark, 0.7 * spots(p, 0.02, 0.2, seed) * (1 - b));
  } else if (pat == "zebra") {
    const double v = stripes(p, p.z + 0.03 * face * hi, 0.056, 0.3, 0.35, seed, 0.07);
    p.set(dark).mix(light, v * (0.55 + 0.45 * edge(noise(p.x, p.y, p.z, 0.05, seed), 0.3, 0.1)));
  } else if (pat == "ribbon") {
    const double z = p.z + 0.05 * hi + wild * 0.05, nose = s.Z(0.545);
    p.mix(dark, 0.55 * w.under(-0.2 + wild, 0.5)).mix(light, 0.45 * (1 - edge(abs(hi - 0.35), 0.12, 0.12)));
    p.mix(mark, edge(z, nose, 0.014) * edge(hi, -0.9, 0.1)).mix(dark, 0.9 * (1 - edge(abs(z - nose), 0.004, 0.004)));
  } else if (pat == "throat") {
    // red under the chin, in tongues that run up its side
    const double line = -0.18 + wild * 0.8 + 0.12 * sin(p.z * 60) * 0.5 - 1.1 * smoothstep(0.3, -0.25, p.z / t.body["long"]);
    p.mix(dark, 0.45 * patches(p, 0.06, 0.42, seed)).mix(dark, 0.35 * w.over(0.45 + wild, 0.3)).mix(mark, w.under(line, 0.14)).mix(light, 0.8 * w.under(line - 0.22, 0.2));
    // the pits it feels a current with
    p.mix(light, 0.75 * dots(p, hi, 0.032, {0.55, 0.12}) * (1 - w.under(line + 0.1, 0.1)));
  } else if (pat == "banded") {
    const double v = p.z + 0.012 * wild, g = 0.082, f = abs(v / g - floor(v / g) - 0.5) * 2, e = 0.44 + 0.08 * sin(floor(v / g) * 5);
    p.mix(mark, 1 - edge(f, e, 0.05)).mix(dark, 0.9 * (1 - edge(abs(f - e), 0.05, 0.04))).mix(light, 0.5 * w.under(-0.6, 0.2));
  } else if (pat == "velvet") {
    p.mix(dark, 0.6 * w.over(0.3 + wild, 0.6)).mix(light, 0.4 * w.under(-0.45 + wild, 0.5) * smoothstep(0.05, 0.3, p.z)).mix(mark, 0.55 * edge(sin(p.round * 0.28 + p.z * 7 + wild * 2), 0.86, 0.12) * smoothstep(0.08, 0.2, p.z) * w.under(-0.05, 0.2));
    p.mix(mark, 0.9 * dots(p, hi, 0.05, {0.42}));
  } else if (pat == "marbled") {
    p.mix(light, 0.9 * w.under(-0.32 + wild, 0.16)).mix(dark, 0.8 * edge(cloud(p.x, p.y * 1.4, p.z, 0.075, seed), 0.52, 0.05) * w.over(-0.22 + wild, 0.1)).mix(mark, 0.6 * edge(cloud(p.x, p.y, p.z, 0.04, seed + 6), 0.6, 0.04) * w.over(-0.1, 0.2)).mix(dark, 0.4 * w.over(0.65, 0.2));
  } else if (pat == "waves") {
    // brushmarks, slanting, no two of a length
    const double row = p.z / 0.042 + hi * 0.55, i = floor(row), f = abs(row - i - 0.5 + 0.12 * sin(hi * 5 + i)), from = sin(i * 12.9) * 0.35;
    p.mix(light, 0.75 * w.under(-0.2 + wild, 0.6)).mix(mark, 0.5 * w.over(0.5 + wild, 0.4));
    p.mix(dark, 0.85 * (1 - edge(f, 0.13, 0.06)) * edge(hi, from - 0.45, 0.12) * (1 - edge(hi, from + 0.25, 0.12)) * (1 - face)).mix(dark, 0.7 * spots(p, 0.034, 0.17, seed) * (1 - face));
    p.mix(mark, 0.85 * edge(p.z - 0.05 * hi, s.Z(0.55), 0.03) * w.over(-0.1, 0.4));
  } else if (pat == "glass") {
    // what is inside it: the spine, the gut, the heart
    const double z = p.z / t.body["long"], body = 1 - face, b = p.z / 0.02, bone = abs(b - floor(b) - 0.5);
    p.mix(light, 0.7 * (1 - edge(abs(hi), 0.6, 0.5))).mix(dark, 0.32 * edge(abs(hi), 0.8, 0.25));
    p.mix(dark, 0.6 * (1 - edge(abs(hi - 0.1), 0.085 * (0.55 + 0.9 * edge(bone, 0.25, 0.1)), 0.04)) * body);
    p.mix(mark, 0.5 * (1 - edge(abs(hi + 0.42 + 0.05 * sin(p.z * 70)), 0.1, 0.06)) * body * edge(z, -0.08, 0.04));
    p.mix(mark, 0.95 * (1 - edge(hypot((p.z - s.Z(0.21)) * 1, (hi + 0.38) * 0.05), 0.02, 0.008)));
  }
}
void finPaint(Spot& p, const FinSpot& q, const Rec<RGB>& c, const Traits& t) {
  const Str& pat = t.pattern;
  const RGB &dark = c["dark"], &light = c["light"], &mark = c["mark"], &fin = c["fin"];
  const auto rim = [&](double w) { return edge(q.v, 1 - w, 0.06); };
  p.set(c["coat"]).mix(fin, edge(q.v, 0.2, 0.3));
  if (pat == "leopard") {
    p.mix(dark, 0.9 * spots(p, 0.034, 0.34, t.seed));
    rayed(p, q, mark, 0.35).mix(light, 0.85 * rim(0.12));
  } else if (pat == "moss") rayed(p, q, dark, 0.5).mix(dark, 0.5 * patches(p, 0.05, 0.4, t.seed)).mix(light, 0.6 * rim(0.12));
  else if (pat == "maze") p.mix(dark, 0.8 * stripes(p, p.z, 0.04, 0.5, 0.3, t.seed)).mix(light, 0.95 * rim(0.2));
  else if (pat == "snowflake") rayed(p.set(light).mix(dark, 0.9 * patches(p, 0.05, 0.4, t.seed)), q, mark, 0.3);
  else if (pat == "zebra") p.set(dark).mix(light, stripes(p, p.z, 0.062, 0.3, 0.35, t.seed, 0.07));
  else if (pat == "ribbon") {
    p.set(c["coat"]).mix(fin, edge(q.v, 0.12, 0.08));
    if (q.name == "Leaf") p.set(mark);
    rayed(p, q, {0.86, 0.5, 0.06}, 0.4).mix(light, 0.8 * rim(0.1));
  } else if (pat == "throat") {
    p.mix(dark, 0.5 * patches(p, 0.05, 0.5, t.seed));
    rayed(p, q, dark, 0.6).mix(mark, 0.35 * rim(0.2));
  } else if (pat == "banded") {
    const double g = 0.082, v = p.z / g, f = abs(v - floor(v) - 0.5) * 2;
    rayed(p.set(fin).mix(mark, 1 - edge(f, 0.44, 0.06)), q, dark, 0.25);
  } else if (pat == "velvet") rayed(p, q, mark, 0.6);
  else if (pat == "marbled") rayed(p, q, dark, 0.5).mix(dark, 0.5 * patches(p, 0.05, 0.4, t.seed)).mix(light, 0.4 * rim(0.15));
  else if (pat == "waves") rayed(p.set(fin), q, {0.55, 0.08, 0.08}, 0.55).mix({1, 0.62, 0.42}, 0.6 * rim(0.14));
  else if (pat == "glass") rayed(p.set(fin), q, dark, 0.35);
}
void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  if (const auto q = finOf(p)) return finPaint(p, *q, c, t);
  const Shape& s = shapeOf(t);
  const Hull& h = s.h;
  const Str& pat = t.pattern;
  const Outline mid = h.at(clamp(p.z, h.end(), h.nose()));
  const double hi = (p.y - mid.y) / (p.y > mid.y ? mid.up : mid.down), neck = s.Z(s.b.neck), face = smoothstep(neck, neck + 0.12, p.z);
  const bool lip = p.part == "lip";
  p.set(c["coat"]);
  coat(p, c, t, s, {.hi = hi, .wild = (noise(p.x, p.y, p.z, 0.07, t.seed) - 0.5) * 0.3, .face = face});
  // the muscles under a skin without scales: chevrons all along it, and wet light on the back
  if (!lip && pat != "velvet") {
    const double v = p.z / 0.036 + 1.15 * abs(abs(hi) - 0.4), d = abs(v - floor(v) - 0.5);
    p.tone(1 - (pat == "glass" ? 0.12 : 0.075) * (1 - edge(d, 0.07, 0.07)) * (1 - face));
  }
  const double wet = (1 - edge(abs(hi - 0.62 - 0.06 * sin(p.z * 23)), 0.07, 0.05)) * edge(noise(0, 0, p.z, 0.05, t.seed + 9), 0.42, 0.12);
  p.mix({1, 1, 0.97}, 0.2 * wet * (lip ? 0 : 1));
  if (t.options["build"] != "lamprey") p.tone(1 - 0.35 * lateral(p, [&](double z) { const Outline e = h.at(z); return e.y + e.up * 0.08; }, 0.003, 0.03) * (1 - face));
  if (lip) p.set(c["lip"]).tone(1 - 0.12 * edge(noise(p.x, p.y, p.z, 0.02, 3), 0.6, 0.1));
  if (p.cut == "mouth") p.set(c["mouth"]).tone(1 - 0.45 * smoothstep(0.02, 0.12, h.snout() - p.z));
  else if (p.cut == "nostril" || p.cut == "gill") p.set(c["dark"]).tone(0.6);
  else if (p.cut == "socket") p.set(c["dark"]);
}

// ---- the animal -------------------------------------------------------------------------------------------------------------------------------
Skel skeleton(const Traits& t) {
  const Shape& s = shapeOf(t);
  const Str& build = t.options["build"];
  Skel sk = swimmer(s.joints);
  const V3 m = s.mouth ? V3{0, s.mouth->tip[1], s.mouth->tip[2] - 0.02} : V3{0, 0, s.h.nose()};
  for (const char* n : {"BubbleA", "BubbleB", "BubbleC"}) sk.bone(n, "Head", m);
  if (build == "garden") sk.bone("Sand", "Body", {0, 0, 0});
  if (build == "lamprey") sk.bone("Stone", "Head", m);
  if (build == "electric") for (const auto& [n, on] : {std::pair("BoltA", "Chest4"), {"BoltB", "Chest"}, {"BoltC", "Hips2"}, {"BoltD", "Tail4"}}) sk.bone(n, on, sk.j(on));
  return sk;
}

void flesh(Kit& k) {
  const Shape& s = shapeOf(k.traits);
  const Hull& h = s.h;
  const Build& b = s.b;
  const double H = s.H;
  Flesh& f = k.flesh;
  const Str& build = k.traits.options["build"];
  const auto Z = [&](double z) { return s.Z(z); };
  f.cell = 0.0092;
  f.tube({.part = "trunk", .bones = along(k), .keys = h.keys(22), .k = 0.03});
  if (s.mouth) {
    const double T = b.mouth->lip * H;
    for (int g : {1, -1}) {
      const auto l = lipLine(s, g, T * 0.55, 6, -T * 0.35);
      List<V3> bow = l;
      bow.push_back({0, l[5][1], h.snout() - T * 0.55 + (g < 0 ? b.mouth->chin * H : 0)});
      for (int i = 5; i >= 0; i--) bow.push_back({-l[i][0], l[i][1], l[i][2]});
      const int n = int(bow.size());
      f.tube({.part = "lip", .bones = {g > 0 ? "Head" : "Jaw"}, .keys = mapped(bow, [&](const V3& p, int i) { return TubeKey{p, T * (0.72 + 0.28 * min(1, min(i, n - 1 - i) / 3.0))}; }), .k = 0.008});
    }
    f.mouth(*s.mouth);
  } else {
    // the sucker: a rim that flares (on the bone others have for a jaw), and a funnel in it
    const Outline e = h.at(h.nose()), g = h.at(h.nose() - 0.03);
    f.tube({.part = "trunk", .bones = {"Jaw"}, .keys = {{{0, g.y, h.nose() - 0.03}, {g.w * 0.97, g.up * 0.97}}, {{0, e.y, h.nose() + 0.005}, {e.w * 1.01, e.up * 1.01}}, {{0, e.y, h.nose() + 0.02}, {e.w * 1.0, e.up * 1.0}}}, .k = 0.016, .cap = 0.5});
    f.dig({.cut = "mouth", .at = {0, e.y + 0.001, h.snout() + 0.012}, .r = {e.w * 0.86, e.up * 0.86, 0.085 * H}, .k = 0.01});
    f.both([&] { f.crease(mapped(List<double>{90, 60, 30, 0, -30, -60, -90}, [&](double r) { return h.on(Z(0.468), r); }), 0.014, 0.008); });
  }
  f.both([&] {
    const auto [ex, ey, ez] = s.eye;
    const double r = s.er;
    f.ball({.part = "trunk", .at = {ex * 0.92, ey, ez}, .r = {r * 0.95, r * 1.3, r * 1.4}, .k = 0.016});
    f.dig({.cut = "socket", .at = {ex + r * 0.25, ey, ez + r * 0.04}, .r = r * 1.03, .k = 0.005});
    if (build == "moray") {
      // the muscles that shut the jaw, the brow, the folds behind the corner of the mouth and round the gill
      f.ball({.part = "trunk", .at = h.on(Z(0.365), 24, -0.034 * H), .r = {0.032 * H, 0.05 * H, 0.062 * H}, .k = 0.03});
      f.crease({h.on(Z(0.44), 12), h.on(Z(0.4), 38), h.on(Z(0.35), 58)}, 0.013, 0.005, "trunk");
      for (const auto& [z, a, c] : {V3{0.345, -18, -74}, V3{0.322, -24, -82}, V3{0.298, -32, -84}}) f.crease({h.on(Z(z), a), h.on(Z(z - 0.014), (a + c) / 2), h.on(Z(z), c)}, 0.008, 0.0045, "trunk");
    }
    if (build == "lamprey") {
      for (int i = 0; i < 7; i++) f.dig({.cut = "gill", .at = h.on(Z(0.366 - 0.0255 * i), 4 - i * 0.6, 0.001), .r = {0.009, 0.0068, 0.0068}, .k = 0.004});
    } else if (build == "moray" || build == "garden") {
      f.ball({.part = "trunk", .at = {s.gill[0] - 0.008, s.gill[1], s.gill[2]}, .r = 0.016 * H, .k = 0.012});
      f.dig({.cut = "gill", .at = s.gill, .r = {0.016 * H, 0.0105 * H, 0.0095 * H}, .k = 0.004});
    } else f.crease({h.on(Z(b.gill.z + 0.018), b.gill.round + 34), h.on(Z(b.gill.z), b.gill.round), h.on(Z(b.gill.z + 0.02), b.gill.round - 34)}, 0.01, 0.009, "trunk");
  });
  if (build == "gulper") f.both([&] { for (double a : {-20, -38, -56, -74}) f.crease(mapped(List<double>{0.5, 0.42, 0.34, 0.26, 0.18}, [&](double z) { return h.on(Z(z), a - (0.5 - z) * 20); }), 0.013, 0.006, "trunk"); });
  if (build == "electric") f.both([&] { f.crease(mapped(List<double>{0.36, 0.2, 0, -0.2, -0.4, -0.6}, [&](double z) { return h.on(Z(z), 8); }), 0.014, 0.004, "trunk"); });
  f.finer('z', min(s.mouth ? s.mouth->corner[2] : 9, s.eye[2] - 0.03, s.gill[2]) - 0.03, h.nose() + 0.05, 1.55);
}

void parts(Kit& k) {
  const Shape& s = shapeOf(k.traits);
  const Hull& h = s.h;
  const Build& b = s.b;
  const double H = s.H;
  const auto Z = [&](double z) { return s.Z(z); };
  const Str &build = k.traits.options["build"], &nose = k.traits.options["nose"], &teeth = k.traits.options["teeth"];
  const Skin head = k.on("Head");
  k.eye({.at = s.eye, .r = s.er, .dir = {1, 0.12, 0.42}, .iris = b.eye.iris, .pupil = b.eye.pupil, .lid = b.eye.lid, .slant = b.eye.slant, .rim = 0.16});
  for (const Fin& f : s.fins) {
    drawFin(k, f.name, {.channel = f.name == "Oar" ? "plume" : ""});
    if (f.chains > 4) hug(k, f.name);
  }
  if (nose == "tubes" || nose == "horns") k.sides([&](int g) {
    const double N = k.b("nose") * H, l = 0.026 * N, r = 0.0062 * N;
    const V3 a = h.on(h.nose() - 0.004, 42, -0.003), d{0.5, 0.45, 0.74};
    const auto at = [&](double f) { return V3{g * (a[0] + d[0] * l * f), a[1] + d[1] * l * f, a[2] + d[2] * l * f}; };
    k.cord("nostril", {at(0), at(0.5), at(1)}, [&](double f) { return Girth(r * (1.05 - 0.25 * sin(PI * f) + 0.2 * f)); }, head, {.cols = 8});
    k.bead("hole", at(1.01), {r * 0.66, r * 0.66, r * 0.3}, head, {.rows = 4, .cols = 8, .turn = {-20, g * 30.0, 0}});
    if (nose == "horns") {
      const V3 e = h.on(s.eye[2] + 0.012, 62, -0.004);
      k.spike("horn", {{g * e[0], e[1], e[2]}, {g * (e[0] + 0.012 * N), e[1] + 0.045 * N, e[2] + 0.01 * N}, {g * (e[0] + 0.022 * N), e[1] + 0.088 * N, e[2] - 0.004 * N}, {g * (e[0] + 0.02 * N), e[1] + 0.12 * N, e[2] - 0.028 * N}}, 0.0115 * N, head, {.tip = 0.45, .cols = 8, .steps = 8});
    }
  });
  if (s.mouth && teeth != "none") {
    const bool deep = build == "gulper", fangs = teeth == "fangs";
    const double big = fangs ? 1.75 : 1;
    const int n = deep ? 13 : fangs ? 9 : 11;
    const auto line = [&](int g) { auto l = lipLine(s, g, 0.001, 6, -0.007); l.erase(l.begin()); return l; };
    const auto long_ = [&](double f) { return (deep ? 0.019 : 0.0165 * big * (0.6 + 0.6 * f) * (int(round(f * n)) % 2 ? 1 : 0.72)) * H; };
    needles(k, line(1), n, long_, -1, "Head");
    needles(k, line(-1), n - 1, long_, 1, "Jaw");
  }
  if (!s.mouth) {
    // rings of horn in the funnel, and a rasp for a tongue
    const Outline e = h.at(h.nose());
    const double y = e.y + 0.001;
    const Skin disc = k.on("Jaw");
    struct Ring { double r, z; int n; double l; };
    for (const Ring& o : {Ring{0.047, 0.018, 16, 0.013}, Ring{0.034, -0.002, 11, 0.015}, Ring{0.021, -0.02, 7, 0.017}}) for (int i = 0; i < o.n; i++) {
      const double a = ((i + (o.n % 2) * 0.5) / o.n) * TAU, x = cos(a) * o.r * H, v = sin(a) * o.r * H, w = h.nose() + o.z * H, l = o.l;
      k.spike("fang", {{x * 1.12, y + v * 1.12, w - 0.006}, {x, y + v, w + l * 0.5}, {x * 0.8, y + v * 0.8, w + l}}, 0.0046 * H, disc, {.cols = 6, .steps = 3});
    }
    for (int i = 0; i < 26; i++) {
      const double a = (i / 26.0) * TAU;
      const auto q = [&](double f, double z) { return V3{cos(a) * e.w * f, e.y + sin(a) * e.up * f, h.nose() + z * H}; };
      k.spike("fringe", {q(0.93, 0.008), q(0.99, 0.026), q(1.1, 0.044)}, 0.0068 * H, disc, {.tip = 0.5, .cols = 6, .steps = 3});
    }
    k.bead("tongue", {0, y - 0.004, h.nose() - 0.028 * H}, {0.012, 0.01, 0.012}, disc);
  }
  if (build == "gulper") {
    const double e = h.end();
    k.bead("glow", {0, h.at(e).y, e - 0.014}, {0.0125, 0.0145, 0.024}, k.on("Tail10"));
    for (double f : {0.03, 0.052, 0.07}) k.bead("glow", {0, h.at(e + f).y + h.at(e + f).up * 0.9, e + f}, 0.0055, k.trunkAt);
  }
  const auto bubbles = [&](const Str& bone, const List<V4>& list) {
    const auto at = k.local(bone, 1 / HIDE);
    const Skin on = k.on(bone);
    for (const auto& [x, y, z, r] : list) {
      k.bead("bubble", at(x, y, z), r / HIDE, on, {.rows = 7, .cols = 12});
      k.bead("glint", at(x + r * 0.35, y + r * 0.55, z + r * 0.75), (r * 0.17) / HIDE, on, {.rows = 4, .cols = 6});
    }
  };
  bubbles("BubbleA", {{0.01, 0.2, 0.1, 0.036}, {0.04, 0.13, 0.08, 0.017}});
  bubbles("BubbleB", {{-0.03, 0.23, 0.07, 0.028}, {0.02, 0.16, 0.1, 0.02}, {-0.02, 0.11, 0.06, 0.011}});
  bubbles("BubbleC", {{0.02, 0.26, 0.09, 0.046}, {-0.035, 0.17, 0.07, 0.019}});
  if (build == "garden") heap(k);
  if (build == "electric") for (const char* n : {"BoltA", "BoltB", "BoltC", "BoltD"}) bolt(k, n);
  if (build == "lamprey") stone(k);
  places(k, h, {.hat = lerp(s.eye[2], Z(b.neck), 0.45), .collar = Z(b.gill.z) - 0.03, .girth = Z(b.girth), .saddle = Z(b.girth) + 0.02, .tail = lerp(h.end(), 0, 0.3)});
  // (looked for from between open jaws, a nose is not found)
  if (!k.anchors.has("nose")) k.anchor("nose", {.bone = "Head", .at = {0, h.at(h.nose()).y + h.at(h.nose()).up * 0.6, h.snout() - 0.006}, .up = {0, 0.3, 1}, .ahead = {0, 0, 1}, .r = h.at(h.nose() - 0.03).w});
  if (!k.anchors.has("mouth") && s.mouth) k.anchor("mouth", {.bone = "Jaw", .at = {0, s.mouth->tip[1] - 0.02, s.mouth->tip[2] - 0.03}});
}

SpeciesDef eel() {
  return {
    .id = "eel",
    .label = "Eel",
    .about = "The long ones of the water: morays, ribbons, electric ones and a few who only look like it.",
    .group = "water",
    .plan = "swimmer",
    .scale = 0.7,
    .sliders = {
      {"long", {"Length", 0.7, 1.35}},
      {"thick", {"Thickness", 0.65, 1.5}},
      {"head", {"Head", 0.75, 1.4}},
      {"nape", {"Nape", 0.7, 1.4}},
      {"eyes", {"Eyes", 0.6, 1.7}},
      {"mouth", {"Mouth", 0.7, 1.35}},
      {"fins", {"Fins", 0.4, 1.8}},
      {"nose", {"Nostrils", 0.5, 1.8}},
    },
    .options = {
      {"build", {"Build", mapped(BUILDS(), [](const auto& e) { return e.first; })}},
      {"nose", {"Nostrils", {"tubes", "horns", "leaves", "none"}}},
      {"teeth", {"Teeth", {"needles", "fangs", "none"}}},
    },
    .patterns = {"leopard", "moss", "maze", "snowflake", "zebra", "ribbon", "throat", "banded", "velvet", "marbled", "waves", "glass"},
    .colors = {{"coat", "#efe2bd"}, {"dark", "#3a2a22"}, {"light", "#fbf4dc"}, {"fin", "#e6d4a4"}, {"mark", "#7a5a34"}, {"eyes", "#e3c65a"}, {"mouth", "#c9787a"}, {"lip", "#e9d6a6"}, {"glow", "#ff7aa8"}},
    .breeds = {
      {"spotted", {.label = "Spotted moray", .about = "Lives in a hole, with its mouth open. It is not angry, it is breathing.", .size = 1.2}},
      {"green", {.label = "Green moray", .about = "As thick as a leg and as old as the wreck it lives in.", .size = 2.1, .body = {{"thick", 1.26}, {"nape", 1.18}, {"head", 1.06}, {"eyes", 0.8}, {"long", 0.94}, {"fins", 1.25}}, .pattern = "moss", .colors = {{"coat", "#6f8f2e"}, {"dark", "#2f4a1c"}, {"light", "#b9c65a"}, {"fin", "#5f7f2a"}, {"mark", "#8fa83c"}, {"eyes", "#d8a63a"}, {"mouth", "#a8606a"}, {"lip", "#7e9a38"}}}},
      {"dragon", {.label = "Dragon moray", .about = "Horns that are nostrils, and jaws too crooked to shut.", .size = 0.9, .body = {{"thick", 0.86}, {"nape", 0.86}, {"head", 1.12}, {"mouth", 1.12}, {"long", 0.95}}, .options = {{"nose", "horns"}, {"teeth", "fangs"}}, .pattern = "maze", .colors = {{"coat", "#c4562a"}, {"dark", "#3c1d17"}, {"light", "#fdf3df"}, {"fin", "#a8431f"}, {"mark", "#f2a03c"}, {"eyes", "#f4e6c0"}, {"mouth", "#e8a08c"}, {"lip", "#e07a34"}}}},
      {"ribbon", {.label = "Ribbon eel", .about = "Blue silk with a yellow hem, and two leaves on its nose to smell with.", .size = 1.3, .body = {{"head", 1.3}, {"eyes", 1.05}}, .options = {{"build", "ribbon"}, {"nose", "leaves"}}, .pattern = "ribbon", .colors = {{"coat", "#1f5fd0"}, {"dark", "#0f2a78"}, {"light", "#7fb8f5"}, {"fin", "#f7d21e"}, {"mark", "#f7d21e"}, {"eyes", "#f6e27a"}, {"mouth", "#f0b04a"}, {"lip", "#f7d21e"}}, .clips = silk()}},
      {"electric", {.label = "Electric eel", .about = "Six hundred volts and very bad eyes.", .size = 2.2, .options = {{"build", "electric"}, {"nose", "tubes"}, {"teeth", "none"}}, .pattern = "throat", .colors = {{"coat", "#5d5640"}, {"dark", "#2e2a26"}, {"light", "#e8893a"}, {"fin", "#6b5f4a"}, {"mark", "#d9592a"}, {"eyes", "#8fb4d8"}, {"mouth", "#c65a3a"}, {"lip", "#8a7450"}, {"glow", "#bff4ff"}}, .clips = shock()}},
      {"garden", {.label = "Garden eel", .about = "Stands in the sand like an umbrella and leaves home for nobody.", .size = 0.5, .options = {{"build", "garden"}, {"nose", "none"}, {"teeth", "none"}}, .pattern = "banded", .colors = {{"coat", "#fbf3e2"}, {"dark", "#c9641e"}, {"light", "#ffffff"}, {"fin", "#fbe9cc"}, {"mark", "#f08a2c"}, {"eyes", "#f3d37a"}, {"mouth", "#d9836a"}, {"lip", "#f6d2a2"}}, .clips = without(garden(), {"Gulp", "KnotSelf"})}},
      {"gulper", {.label = "Gulper", .about = "A mouth from the deep sea that has kept a little tail, with a light on its end.", .size = 1, .options = {{"build", "gulper"}, {"nose", "none"}, {"teeth", "needles"}}, .pattern = "velvet", .colors = {{"coat", "#40344c"}, {"dark", "#211a2c"}, {"light", "#6d5876"}, {"fin", "#3b3144"}, {"mark", "#8d7a99"}, {"eyes", "#cfe9e4"}, {"mouth", "#7c3a55"}, {"lip", "#544560"}, {"glow", "#ff6fa8"}}, .clips = without(pouch(), {"KnotSelf"})}},
      {"lamprey", {.label = "Lamprey", .about = "Older than jaws. It holds on.", .size = 0.8, .options = {{"build", "lamprey"}, {"nose", "none"}, {"teeth", "fangs"}}, .pattern = "marbled", .colors = {{"coat", "#8f7d4e"}, {"dark", "#40351f"}, {"light", "#e6d9ac"}, {"fin", "#a8935c"}, {"mark", "#6a5a34"}, {"eyes", "#d9c06a"}, {"mouth", "#d0705c"}, {"lip", "#c8a878"}}, .clips = holding()}},
      {"oarfish", {.label = "Oarfish", .about = "The sea serpent of every old map: eight metres of silver with a red plume.", .size = 7, .options = {{"build", "oar"}, {"nose", "none"}, {"teeth", "none"}}, .pattern = "waves", .colors = {{"coat", "#c3d3dc"}, {"dark", "#2c4a68"}, {"light", "#f2f7f6"}, {"fin", "#e2402c"}, {"mark", "#5f8fb4"}, {"eyes", "#f2f4ea"}, {"mouth", "#b8505a"}, {"lip", "#8fb0c4"}}, .clips = without(hanging(), {"KnotSelf", "LurkGape", "BackAway"})}},
      {"elver", {.label = "Elver", .about = "A baby made of glass, on its way from the middle of the ocean.", .size = 0.16, .options = {{"build", "elver"}, {"nose", "none"}, {"teeth", "none"}}, .pattern = "glass", .colors = {{"coat", "#cfe6ea"}, {"dark", "#4a6f86"}, {"light", "#f4fcfb"}, {"fin", "#dff2f2"}, {"mark", "#e0584a"}, {"eyes", "#3c5a78"}, {"mouth", "#e58e86"}, {"lip", "#e6f3f2"}}, .clips = drift()}},
    },
    .skeleton = skeleton,
    .jawOpen = OPEN,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = {
      {"nostril", {"skin", "lip"}}, {"hole", {.kind = "skin", .color = "dark", .ink = false}}, {"horn", {"skin", "mark"}}, {"fang", {"plastic", "#e8a33a"}}, {"glow", {"glow", "glow"}}, {"fringe", {"skin", "lip"}}, {"bubble", {"glass", "#e6f7ff", 0.35}}, {"sand", {"felt", "#e6cf9c"}}, {"grit", {"plastic", "#b98f5c"}},
      {"shell", {"plastic", "#f3a58c"}}, {"bolt", {.kind = "glow", .color = "glow", .ink = false}}, {"plume", {.kind = "skin", .color = "fin", .ink = false}}, {"stone", {"felt", "#8b8f92"}}, {"barnacle", {"plastic", "#e2d8c4"}}, {"weed", {.kind = "skin", .color = "#4f8a4a", .ink = false}},
    },
    .fine = [](double, double, double z, Kit& k) { return z > k.j("Head")[2] ? 1.7 : 1.0; },
    .gaits = {{"swim", {.time = 1.15, .stride = 0.56}}, {"swimfast", {.time = 0.56, .stride = 0.66}}},
    .clips = clips(),
    .wear = listOf<WearDef>(wardrobe(), swimwear("eel", {"fish-number"})),
    .bare = {"feet"},
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_eel() {
  bring_animals_clips_swimmer();
  animals::registerSpecies(animals::eel());
}
}  // namespace fx
