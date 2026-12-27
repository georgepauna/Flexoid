#include "../birds.h"
#include "../clips/fight.h"
#include "../fabled.h"
#include "../paint.h"
#include "../wear.h"

namespace fx { void bring_animals_species_griffin(); }

namespace fx::animals {

using namespace quadruped_clips;
using namespace fabled;
using birds::barb, birds::Barb, birds::feather, birds::scales, birds::scallops, birds::tufts;

namespace {

using A = ClipContext;
using RGBs = Rec<RGB>;

/** How far the mouth is open as it is modelled. */
constexpr double GAPE = 8;

// ---- its build ---------------------------------------------------------------------------------------------------------------------------------
/** A lion's body under an eagle's proud neck, 0.58 at the withers. */
const QuadJoints LION{
  .body = {0.5, -0.02}, .loin = {0.5, -0.155}, .hips = {0.485, -0.27}, .chest = {0.52, 0.1},
  .neck = {{0.578, 0.19}, {0.638, 0.238}, {0.694, 0.268}, {0.744, 0.292}}, .head = {0.79, 0.326}, .jaw = {0.778, 0.348},
  .tail = {{0.475, -0.345}, {0.44, -0.42}, {0.375, -0.47}, {0.3, -0.5}, {0.225, -0.525}, {0.16, -0.57}, {0.125, -0.64}, {0.13, -0.715}, {0.165, -0.775}},
  .fore = {.x = 0.098, .foot = 0.115, .blade = {0.575, 0.1}, .shoulder = {0.465, 0.17}, .elbow = {0.325, 0.1}, .wrist = {0.15, 0.135}, .ball = {0.04, 0.17}},
  .hind = {.x = 0.095, .foot = 0.112, .hip = {0.46, -0.275}, .knee = {0.3, -0.185}, .hock = {0.155, -0.33}, .ball = {0.035, -0.265}},
};
/** Legs that end in a hoof: straighter, on a long cannon bone. */
const QuadJoints::Fore HOOF_FORE{.x = 0.088, .foot = 0.084, .blade = {0.575, 0.1}, .shoulder = {0.465, 0.17}, .elbow = {0.35, 0.105}, .wrist = {0.2, 0.135}, .ball = {0.066, 0.13}};
const QuadJoints::Hind HOOF_HIND{.x = 0.092, .foot = 0.09, .hip = {0.46, -0.275}, .knee = {0.325, -0.19}, .hock = {0.212, -0.342}, .ball = {0.068, -0.322}};
const Named<List<YZ>> TAILS{
  {"horse", {{0.485, -0.345}, {0.475, -0.41}, {0.42, -0.455}, {0.35, -0.475}, {0.28, -0.485}, {0.21, -0.49}, {0.15, -0.495}, {0.095, -0.5}, {0.05, -0.505}}},
  {"train", {{0.475, -0.345}, {0.462, -0.42}, {0.42, -0.53}, {0.36, -0.65}, {0.3, -0.78}, {0.24, -0.92}, {0.185, -1.06}, {0.14, -1.2}, {0.11, -1.34}}},
};
enum Head { EAGLE, LIONS, CAT, HORSE };
Head headOf(const Traits& t) {
  const Str& name = t.options["head"];
  return name == "eagle" ? EAGLE : name == "lion" ? LIONS : name == "cat" ? CAT : HORSE;
}
/** The horse's head hangs forward and down: its places are given along it (`a`, from the poll to the lips) and off it (`b`, to the forehead). */
constexpr double HANG = 38;
V3 headAt(double x, double b, double a) { return {x, b * cos(HANG * DEG) - a * sin(HANG * DEG), b * sin(HANG * DEG) + a * cos(HANG * DEG)}; }
/** By the head: eagle, lion, cat, horse. */
const V3 EYES[] = {{0.044, 0.05, 0.07}, {0.036, 0.05, 0.086}, {0.033, 0.045, 0.076}, headAt(0.045, 0.026, 0.1)};
const List<V3> EARS[] = {
  {{0.034, 0.082, 0.028}, {0.05, 0.115, 0.004}, {0.066, 0.165, -0.04}},
  {{0.05, 0.078, 0.022}, {0.064, 0.1, 0.016}, {0.078, 0.126, 0.008}},
  {{0.036, 0.074, 0.03}, {0.05, 0.115, 0.022}, {0.058, 0.168, 0.01}},
  {headAt(0.026, 0.048, 0.0), headAt(0.037, 0.082, -0.016), headAt(0.034, 0.135, -0.04)},
};
struct Shape {
  QuadJoints J;
  /** How big the head is, and how stout the trunk. */
  double hs = 1, g = 1;
  Head head = EAGLE;
  bool plumed = false, talons = false;
  /** Whether it goes on hooves before, and behind. */
  bool hoofed[2] = {false, false};
};
const Shape& shapeOf(const Traits& t) {
  return t.kept.get<Shape>([&] {
    const auto& b = t.body;
    const Head head = headOf(t);
    const Str &fore = t.options["fore"], &hind = t.options["hind"];
    const double hs = 1.26 * b["head"] * (1 + 0.16 * t.toon);
    const auto H = [](const V3& p) { return V3{p[0], LION.head[0] + p[1], LION.head[1] + p[2]}; };
    QuadJoints base = LION;
    if (const List<YZ>* tail = TAILS.find(t.options["tail"])) base.tail = *tail;
    if (fore == "hooves") base.fore = HOOF_FORE;
    if (hind == "hooves") base.hind = HOOF_HIND;
    base.eye = H(EYES[head]);
    base.ear = mapped(EARS[head], H);
    QuadJoints J = shaped(base, {.legs = b["legs"], .trunk = b["trunk"], .neck = b["neck"], .tail = b["tail"], .head = hs, .wide = 0.4 + 0.6 * b["girth"]});
    // (a tail that would go into the ground lies along it)
    for (YZ& p : J.tail) if (p[0] < 0.075) p[0] = 0.03 + 0.045 * exp((p[0] - 0.075) / 0.045);
    return Shape{.J = J, .hs = hs, .g = b["girth"], .head = head, .plumed = head == EAGLE, .talons = fore == "talons", .hoofed = {fore == "hooves", hind == "hooves"}};
  });
}
/** The folded wing of an eagle: the arm back, the forearm forward, the hand back again, the long feathers along the flank. */
WingPlan wingPlan(const Traits& t, const Shape& S) {
  const double w = t.body["wings"], g = S.g;
  const V3 sh{0.09 * g, S.J.chest[0] + 0.045 * g, S.J.chest[1] - 0.012};
  const auto at = [&](double x, double y, double z) { return V3{0.09 * g + x * (0.5 + 0.5 * w) + 0.03 * g, sh[1] + y * w, sh[2] + z * w}; };
  return {
    .shoulder = sh, .elbow = at(0.03, 0.022, -0.165), .wrist = at(0.05, 0.085, 0.03), .tip = at(0.048, -0.005, -0.135), .open = {-12, 26, 6},
    .rays = {
      {.from = 3, .rest = {-74}, .open = {-4}, .len = {0.5 * w}},
      {.from = 2.5, .rest = {-76}, .open = {-32}, .len = {0.52 * w}},
      {.from = 2, .rest = {-78}, .open = {-62}, .len = {0.4 * w}},
      {.from = 1, .rest = {-82}, .open = {-84}, .len = {0.3 * w}},
      {.from = 0, .rest = {-88}, .open = {-94}, .len = {0.22 * w}},
    },
    .beat = {.up = 50, .down = 36, .fold = 0.6},
  };
}
Skel skeleton(const Traits& t) {
  const Shape& S = shapeOf(t);
  const QuadJoints::Fore& f = S.J.fore;
  Skel s = beast(S.J);
  const double foot = f.foot.value_or(f.x), y = f.ball[0], z = f.ball[1];
  if (S.talons) s.pair("Talon", "Paw", {foot, y - 0.004, z + 0.018}).pair("Spur", "Paw", {foot, y - 0.004, z - 0.016});
  return wingBones(std::move(s), wingPlan(t, S));
}

// ---- the flesh ---------------------------------------------------------------------------------------------------------------------------------
/** How far ahead of the skull's joint a cat's nose is. */
double snout(const Traits& t) { return 0.07 + (t.options["head"] == "cat" ? 0.05 : 0.082) * t.body["muzzle"]; }
void eagleHead(Kit& k, double hs) {
  Flesh& f = k.flesh;
  const auto h = k.local("Head", hs);
  const auto r = [&](double x, double y, double z) { return V3{x * hs, y * hs, z * hs}; };
  const double eye = k.b("eyes");
  f.ball({.part = "skull", .bone = "Head", .at = h(0, 0.042, 0.03), .r = r(0.056, 0.05, 0.066), .k = 0.03 * hs});
  f.tube({.part = "skull", .bones = {"Head"}, .keys = {{h(0, 0.05, 0.05), r(0.045, 0.034, 0.036)}, {h(0, 0.042, 0.092), r(0.031, 0.024, 0.026)}}, .k = 0.018 * hs});
  f.both([&] {
    f.ball({.part = "cheek", .bone = "Head", .at = h(0.026, 0.022, 0.05), .r = r(0.029, 0.034, 0.042), .k = 0.018 * hs});
    // the brow is what makes it look so stern
    f.tube({.part = "brow", .bones = {"Head"}, .keys = {{h(0.021, 0.06, 0.1), 0.0075 * hs}, {h(0.044, 0.071, 0.073), r(0.014, 0.0095, 0.011)}, {h(0.054, 0.066, 0.036), r(0.013, 0.012, 0.012)}}, .k = 0.009 * hs});
    f.dig({.cut = "socket", .at = h(0.05, 0.05, 0.075), .r = 0.0165 * hs * eye, .k = 0.008 * hs});
  });
  f.tube({.part = "chin", .bones = {"Jaw"}, .keys = {{h(0, 0.004, 0.012), r(0.043, 0.026, 0.028)}, {h(0, 0.0, 0.066), r(0.028, 0.015, 0.017)}}, .k = 0.016 * hs});
}
void horseHead(Kit& k, double hs) {
  Flesh& f = k.flesh;
  const auto h = k.local("Head", hs);
  const auto r = [&](double x, double y, double z) { return V3{x * hs, y * hs, z * hs}; };
  const double m = k.b("muzzle"), eye = k.b("eyes");
  const auto q = [&](double x, double b, double a) {
    const V3 p = headAt(x, b, a > 0.12 ? 0.12 + (a - 0.12) * (0.4 + 0.6 * m) : a);
    return h(p[0], p[1], p[2]);
  };
  f.ball({.part = "skull", .bone = "Head", .at = q(0, 0.012, 0.045), .r = r(0.048, 0.05, 0.068), .k = 0.024 * hs, .turn = {HANG, 0, 0}});
  f.tube({.part = "muzzle", .bones = {"Head"}, .keys = {{q(0, 0.016, 0.06), r(0.045, 0.042, 0.046)}, {q(0, 0.012, 0.13), r(0.034, 0.034, 0.034)}, {q(0, 0.005, 0.2), r(0.029, 0.031, 0.029)}, {q(0, 0.002, 0.25), r(0.0335, 0.031, 0.027)}}, .k = 0.02 * hs, .e = 2.3, .cap = 0.6});
  f.tube({.part = "jaw", .bones = {"Jaw"}, .keys = {{q(0, -0.034, 0.05), r(0.036, 0.036, 0.036)}, {q(0, -0.03, 0.13), r(0.026, 0.022, 0.024)}, {q(0, -0.026, 0.205), r(0.02, 0.014, 0.015)}, {q(0, -0.023, 0.24), r(0.022, 0.014, 0.015)}}, .k = 0.016 * hs, .cap = 0.6});
  f.both([&] {
    f.ball({.part = "cheek", .bone = "Head", .at = q(0.024, -0.026, 0.066), .r = r(0.022, 0.044, 0.046), .k = 0.014 * hs, .turn = {HANG, 0, 0}});
    f.tube({.part = "brow", .bones = {"Head"}, .keys = {{q(0.034, 0.038, 0.125), 0.006 * hs}, {q(0.045, 0.042, 0.098), 0.0095 * hs}, {q(0.043, 0.036, 0.07), 0.011 * hs}}, .k = 0.01 * hs});
    f.dig({.cut = "socket", .at = q(0.05, 0.026, 0.101), .r = 0.014 * hs * eye, .k = 0.008 * hs});
    f.dig({.cut = "nostril", .at = q(0.027, 0.013, 0.252), .r = r(0.0045, 0.008, 0.007), .k = 0.004 * hs, .turn = {HANG - 20, 25, 0}});
  });
  f.mouth({.corner = q(0, -0.013, 0.185), .tip = q(0, -0.015, 0.3), .open = GAPE, .gap = 0.0045 * hs, .k = 0.004});
  f.dig({.cut = "mouth", .at = q(0, -0.013, 0.215), .r = r(0.018, 0.009, 0.034), .k = 0.004, .turn = {HANG, 0, 0}});
}
/** A lion's or a cat's. */
void catHead(Kit& k, double hs, bool cat) {
  Flesh& f = k.flesh;
  const auto h = k.local("Head", hs);
  const auto r = [&](double x, double y, double z) { return V3{x * hs, y * hs, z * hs}; };
  const double eye = k.b("eyes"), L = snout(k.traits), w = cat ? 0.84 : 1;
  f.ball({.part = "skull", .bone = "Head", .at = h(0, 0.036, 0.034), .r = r(0.064 * w, cat ? 0.05 : 0.054, 0.066), .k = 0.025 * hs});
  f.tube({.part = "muzzle", .bones = {"Head"}, .keys = {{h(0, 0.03, 0.062), r(0.042 * w, 0.034, 0.036)}, {h(0, 0.02, lerp(0.07, L, 0.5)), r(0.036 * w, 0.029, 0.026)}, {h(0, 0.01, L - 0.014), r(0.031 * w, cat ? 0.019 : 0.026, 0.021)}}, .k = 0.017 * hs, .e = 2.4, .cap = 0.6});
  f.tube({.part = "jaw", .bones = {"Jaw"}, .keys = {{h(0, -0.016, 0.03), r(0.046 * w, 0.024, 0.026)}, {h(0, -0.024, lerp(0.07, L, 0.4)), r(0.033 * w, 0.016, 0.017)}, {h(0, -0.022, L - 0.024), r(0.022 * w, 0.0135, 0.0145)}}, .k = 0.013 * hs, .e = 2.3, .cap = 0.6});
  f.both([&] {
    f.ball({.part = "cheek", .bone = "Head", .at = h(0.041 * w, 0.012, 0.042), .r = r(0.027, 0.036, 0.04), .k = 0.02 * hs});
    f.ball({.part = "muzzle", .bone = "Head", .at = h(0.0155 * w, 0.003, L - 0.017), .r = r(0.0195 * w, cat ? 0.013 : 0.0175, 0.02), .k = 0.008 * hs});
    f.tube({.part = "brow", .bones = {"Head"}, .keys = {{h(0.014 * w, 0.058, 0.096), 0.008 * hs}, {h(0.037 * w, 0.071, 0.082), r(0.012, 0.0085, 0.01)}, {h(0.054 * w, 0.064, 0.055), 0.009 * hs}}, .k = 0.01 * hs});
    f.dig({.cut = "socket", .at = h(cat ? 0.036 : 0.039, cat ? 0.046 : 0.051, cat ? 0.082 : 0.092), .r = 0.0145 * hs * eye, .k = 0.008 * hs});
  });
  f.mouth({.corner = h(0, -0.006, 0.064), .tip = h(0, -0.0105, L + 0.02), .open = GAPE, .gap = 0.0045 * hs, .sag = -0.003 * hs, .k = 0.004});
  f.dig({.cut = "mouth", .at = h(0, -0.009, (0.06 + L - 0.02) / 2), .r = r(0.026 * w, 0.0125, (L - 0.075) / 2), .k = 0.004});
}

/** Where the left feet's claws grow: `parts` puts them there. */
struct Feet { List<V3> fore, hind; Opt<V3> spur; };
/** A lion's paw: a cushion and four round toes. */
List<V3> paw(Flesh& f, const V3& at, const Str& bone, double r) {
  const double x = at[0], z = at[2], floor = at[1] - 0.034;
  List<V3> ends;
  f.ball({.part = "paw", .bone = bone, .at = {x, floor + 0.031 * r, z - 0.01 * r}, .r = {0.042 * r, 0.031 * r, 0.046 * r}, .k = 0.016});
  struct Toe { int i; double a, l, s; };
  for (const auto& [i, a, l, s] : {Toe{-1, -24, 0.044, 0.94}, Toe{-1, -8, 0.056, 1}, Toe{1, 8, 0.056, 1}, Toe{1, 24, 0.045, 0.94}}) {
    const double q = a * DEG, w = 0.0168 * r * s, px = x + (sin(q) * l + 0.006 * i) * r, pz = z + cos(q) * l * r;
    f.ball({.part = "paw", .bone = bone, .at = {px, floor + w * 1.02, pz}, .r = {w * 0.94, w, w * 1.35}, .k = 0.006, .turn = {0, a, 0}});
    ends.push_back({px, floor + w * 1.0, pz + w * 1.05});
  }
  return ends;
}
/** An eagle's foot: long knuckled toes, three ahead and one behind, that shut on their own bones. */
void talon(Flesh& f, const V3& at, double r, Feet& feet) {
  const double x = at[0], z = at[2], floor = at[1] - 0.04;
  const auto toe = [&](double a, double l, double w, const Str& bone) {
    const double dx = sin(a * DEG), dz = cos(a * DEG);
    const auto p = [&](double q, double up) { return V3{x + dx * q * r, floor + up * r, z + dz * q * r}; };
    List<TubeKey> keys;
    for (const auto& [q, up, g] : {V3{0.006, 0.04, 1.12}, V3{0.3, 0.036, 0.98}, V3{0.4, 0.034, 1.16}, V3{0.62, 0.024, 0.92}, V3{0.72, 0.021, 1.08}, V3{1, 0.0145, 0.92}}) keys.push_back({p(q < 0.1 ? q : q * l, up), w * g * r});
    f.tube({.part = "toe", .bones = {"LeftPaw", bone}, .keys = keys, .k = 0.007});
    return p(l + w * 0.7, 0.0165);
  };
  f.ball({.part = "toe", .bone = "LeftPaw", .at = {x, floor + 0.036 * r, z}, .r = {0.027 * r, 0.026 * r, 0.029 * r}, .k = 0.012});
  feet.fore.clear();
  for (const auto& [a, l, w] : {V3{-34, 0.088, 0.0148}, V3{0, 0.108, 0.0158}, V3{32, 0.092, 0.0148}}) feet.fore.push_back(toe(a, l, w, "LeftTalon"));
  feet.spur = toe(184, 0.07, 0.0152, "LeftSpur");
}
V3 mix(const V3& a, const V3& b, double v, double dz = 0) { return {lerp(a[0], b[0], v), lerp(a[1], b[1], v), lerp(a[2], b[2], v) + dz}; }
/** (from afar the cells would be too big for a cannon bone: the leg grows with them) */
List<TubeKey> atLeast(double least, List<TubeKey> keys) {
  for (TubeKey& q : keys) q.r = {max(q.r.x, least), max(q.r.y, least)};
  return keys;
}
void foreleg(Kit& k, const Shape& S, double c, double least, double big, Feet& feet) {
  Flesh& f = k.flesh;
  const double g = S.g;
  const V3 sh = k.j("LeftUpperArm"), el = k.j("LeftForearm"), wr = k.j("LeftHand"), ba = k.j("LeftPaw");
  const auto [ax, ay, az] = ba;
  const List<TubeKey> top{{{sh[0] * 0.72, sh[1] + 0.085, sh[2] - 0.05}, {0.044 * g, 0.075 * c}}, {{sh[0], sh[1] + 0.01, sh[2] - 0.018}, {0.053 * c, 0.07 * c}}, {mix(sh, el, 0.55), {0.047 * c, 0.058 * c}}};
  const V3 elbow{el[0], el[1] - 0.004, el[2] + 0.008};
  List<TubeKey> low;
  // trousers of feathers over a scaly shank
  if (S.talons) low = {{elbow, {0.043 * c, 0.05 * c}}, {mix(el, wr, 0.38, 0.004), {0.036 * c, 0.04 * c}}, {mix(el, wr, 0.62), {0.025 * c, 0.026 * c}}, {wr, {0.0225 * c, 0.0225 * c}}, {mix(wr, ba, 0.55), {0.0205 * c, 0.0205 * c}}, {{ax, ay + 0.006, az - 0.004}, {0.023 * c, 0.023 * c}}};
  else if (S.hoofed[0]) low = {{elbow, {0.039 * c, 0.046 * c}}, {mix(el, wr, 0.4, 0.004), {0.032 * c, 0.036 * c}}, {mix(el, wr, 0.82), {0.0225 * c, 0.024 * c}}, {wr, {0.0255 * c, 0.027 * c}}, {mix(wr, ba, 0.45), {0.017 * c, 0.0195 * c}}, {ba, {0.022 * c, 0.024 * c}}, {{ax, ay * 0.62, az + 0.02}, {0.0205 * c, 0.021 * c}}, {{ax, 0.018, az + 0.026}, {0.018 * c, 0.02 * c}}};
  else low = {{elbow, {0.04 * c, 0.046 * c}}, {mix(el, wr, 0.35, 0.004), {0.039 * c, 0.042 * c}}, {mix(el, wr, 0.82), {0.031 * c, 0.031 * c}}, {wr, {0.0315 * c, 0.0315 * c}}, {{ax, ay + 0.024, az - 0.018}, {0.034 * c, 0.03 * c}}};
  f.tube({.part = "foreleg", .bones = {"LeftBlade", "LeftUpperArm", "LeftForearm", "LeftHand", "LeftPaw"}, .keys = listOf<TubeKey>(top, atLeast(least, low)), .k = 0.018, .side = {1, 0, 0}});
  if (S.talons) talon(f, ba, big, feet);
  else if (!S.hoofed[0]) feet.fore = paw(f, ba, "LeftPaw", big);
}
void hindleg(Kit& k, const Shape& S, double c, double least, double big, Feet& feet) {
  Flesh& f = k.flesh;
  const V3 hp = k.j("LeftThigh"), kn = k.j("LeftShin"), ho = k.j("LeftFoot"), bt = k.j("LeftToe");
  const auto [ax, ay, az] = bt;
  const bool hoof = S.hoofed[1];
  List<TubeKey> keys{
    {{hp[0] * 0.72, hp[1] + 0.028, hp[2] + 0.006}, {0.06 * c, 0.088 * c}},
    {mix(hp, kn, 0.45, -0.014), {0.058 * c, 0.08 * c}},
    {{kn[0] + 0.004, kn[1], kn[2] - 0.018}, {0.044 * c, 0.052 * c}},
    {mix(kn, ho, 0.45), {0.033 * c, 0.042 * c}},
    {{ho[0], ho[1] + 0.012, ho[2] + 0.006}, hoof ? Radius(0.024 * c, 0.031 * c) : Radius(0.0265 * c, 0.031 * c)},
  };
  const List<TubeKey> hooved{{mix(ho, bt, 0.5), {0.0175 * c, 0.021 * c}}, {bt, {0.0225 * c, 0.0245 * c}}, {{ax, ay * 0.62, az + 0.02}, {0.021 * c, 0.0215 * c}}, {{ax, 0.018, az + 0.026}, {0.018 * c, 0.02 * c}}};
  const List<TubeKey> pawed{{mix(ho, bt, 0.55), {0.0275 * c, 0.027 * c}}, {{ax, ay + 0.022, az - 0.014}, {0.032 * c, 0.028 * c}}};
  f.tube({.part = "hindleg", .bones = {"LeftThigh", "LeftShin", "LeftFoot", "LeftToe"}, .keys = atLeast(least, listOf<TubeKey>(keys, hoof ? hooved : pawed)), .k = 0.018, .side = {1, 0, 0}});
  if (!hoof) feet.hind = paw(f, bt, "LeftToe", big);
}
void flesh(Kit& k) {
  const Shape& S = shapeOf(k.traits);
  Flesh& f = k.flesh;
  const QuadJoints& J = S.J;
  const double g = S.g, hs = S.hs, c = 0.35 + 0.65 * g, mane = k.opt("mane") == "mane" ? k.b("ruff") : 0, thin = lerp(1, hs / 1.12, 0.5), big = k.b("claws") * (0.6 + 0.4 * c);
  const List<Str>&neck = k.skel.roles.neck, &tail = k.skel.roles.tail;
  const auto h = k.local("Head", hs);
  const Str kind = k.opt("tail");
  Feet feet;
  // (from afar the cells would be too big for a cannon bone: they grow more slowly, and the leg with them)
  f.cell = 0.0132 * pow(clamp(k.detail, 0.2, 1), 0.3);
  const double least = (0.66 * f.cell) / min(1, k.detail), cy = J.chest[0], cz = J.chest[1];
  const YZ n0 = J.neck[0];
  const bool horse = S.head == HORSE;
  f.tube({.part = "trunk", .bones = {"Neck1", "Chest", "Body", "Loin", "Hips", "Tail1"}, .keys = {
    {{0, n0[0] - 0.035, n0[1] + 0.012}, {0.08 * g, 0.08 * g, 0.085 * g}},
    {{0, cy - 0.028, cz + 0.03}, {0.128 * g, 0.108 * g, 0.15 * g}},
    {{0, cy - 0.034, cz - 0.05}, {0.132 * g, 0.108 * g, 0.148 * g}},
    {{0, J.body[0] - 0.02, J.body[1] - 0.03}, {0.122 * g, 0.1 * g, 0.128 * g}},
    {{0, J.loin[0] - 0.012, J.loin[1]}, {0.105 * g, 0.092 * g, 0.1 * g}},
    {{0, J.hips[0] - 0.012, J.hips[1]}, {0.1 * g, 0.092 * g, 0.092 * g}},
    {{0, J.tail[0][0] - 0.004, J.tail[0][1] + 0.004}, {0.055 * g, 0.052 * g, 0.06 * g}},
  }, .k = 0.01});
  // (the neck: as deep as broad, so that it does not matter to the paint which side of a steep one is its upper)
  const double e = horse ? 1.12 : 1;
  List<TubeKey> throat{{horse ? h(0, 0.0, 0.028) : h(0, 0.022, 0.012), {0.046 * hs, 0.047 * hs, 0.047 * hs}}};
  for (int i = static_cast<int>(J.neck.size()) - 1; i >= 0; i--) {
    const double wide[] = {0.098 * g, 0.076 * lerp(1, g, 0.7), 0.062 * lerp(1, g, 0.5) * thin, 0.055 * thin}, more[] = {0.5, 1, 1, 0.8}, deep[] = {1.12, 1.12, 1.06, 1}, under[] = {0.022, 0.012, 0.004, 0};
    const double q = wide[i] * (1 + 0.3 * mane * more[i]), d = q * e * deep[i];
    throat.push_back({{0, J.neck[i][0] - under[i], J.neck[i][1]}, {q, d, d}});
  }
  throat.push_back({{0, cy - 0.03, cz + 0.045}, {0.12 * g, 0.125 * g, 0.125 * g}});
  f.tube({.part = "neck", .bones = listOf<Str>("Head", List<Str>(neck.rbegin(), neck.rend()), "Chest"), .keys = throat, .k = 0.012});
  // the breast stands out before the legs
  f.ball({.part = "breast", .at = {0, cy - 0.045 * g, cz + 0.088}, .r = {0.098 * g, 0.108 * g, 0.082 * g}, .k = 0.05});
  const double dock = kind == "horse" || kind == "train" ? 0.85 : 1;
  f.limb("tail", 0.014, [&] {
    List<TubeKey> keys{{{0, J.hips[0] - 0.004, J.hips[1] - 0.02}, 0.055 * g}};
    for (size_t i = 0; i < J.tail.size(); i++) keys.push_back({{0, J.tail[i][0], J.tail[i][1]}, dock * lerp(0.031 * sqrt(g), kind == "train" ? 0.02 : 0.0125, pow(double(i) / (J.tail.size() - 1), 0.7))});
    f.tube({.part = "tail", .bones = listOf<Str>("Hips", tail), .keys = keys, .k = 0.01});
  });
  if (S.head == EAGLE) eagleHead(k, hs);
  else if (horse) horseHead(k, hs);
  else catHead(k, hs, S.head == CAT);
  f.both([&] {
    f.ball({.part = "trunk", .at = {0.062 * g, cy + 0.02 * g, cz - 0.01}, .r = {0.058 * g, 0.056 * g, 0.092}, .k = 0.04});
    const V3 sh = k.j("LeftUpperArm"), el = k.j("LeftForearm"), hp = k.j("LeftThigh"), kn = k.j("LeftShin");
    f.limb("fore", 0.04, [&] { foreleg(k, S, c, least, big, feet); });
    f.limb("hind", 0.045, [&] { hindleg(k, S, c, least, big, feet); });
    // (on a short fat one these two lines lie on the belly and would be a slit in it)
    const double lean = clamp(1 - 9 * (g / sqrt(k.b("trunk")) - 1.06), 0, 1);
    f.crease({{sh[0] + 0.02, sh[1] + 0.07, sh[2] - 0.095}, {sh[0] + 0.045 * c, sh[1], sh[2] - 0.075}, {el[0] + 0.03, el[1] + 0.05, el[2] - 0.045}}, 0.013, 0.007 * lean);
    f.crease({{hp[0] + 0.01, hp[1] + 0.05, hp[2] + 0.088}, {hp[0] + 0.04 * c, hp[1] - 0.045, hp[2] + 0.095}, {kn[0] + 0.034 * c, kn[1] + 0.03, kn[2] + 0.022}}, 0.013, 0.007 * lean);
    f.crease({{hp[0] + 0.05 * c, hp[1] - 0.03, hp[2] - 0.06}, {kn[0] + 0.05 * c, kn[1] + 0.05, kn[2] - 0.075}, {kn[0] + 0.036 * c, kn[1] - 0.03, kn[2] - 0.075}}, 0.012, 0.005);
  });
  k.kept.set<Feet>(feet);
  f.finer('y', -0.01, 0.06, 1.45);
  f.finer('y', h(0, -0.05, 0)[1], h(0, 0.1, 0)[1], 1.6);
  f.finer('z', h(0, 0, 0.0)[2], h(0, 0, 0.17)[2], 1.6);
}

// ---- the coat ----------------------------------------------------------------------------------------------------------------------------------
/** How far a place of the trunk is feathered, 1 on the breast and the shoulders, 0 behind them, with a ragged edge between. */
double plumedAt(const Shape& S, double x, double y, double z) { return smoothstep(-0.02, 0.05, z - (S.J.chest[1] - 0.045) - 0.12 * (y - S.J.chest[0]) + 0.05 * (noise(x, y, z, 0.05, 9) - 0.5)); }
double pied(const Spot& p, const Traits& t) { return patches(p, 0.13, 0.48, t.seed + 2, 0.014); }
/** A lion's, a cat's, a horse's face. */
void furFace(Spot& p, const RGBs& c, const Traits& t, const Shape& S, double x, double y, double z) {
  if (S.head == HORSE) {
    const double a = -y * sin(HANG * DEG) + z * cos(HANG * DEG), L = 0.12 + 0.14 * (0.4 + 0.6 * t.body["muzzle"]);
    p.mix(c["nose"], 0.8 * edge(a, L - 0.055, 0.05));
    if (t.pattern != "plain") p.mix(c["socks"], 0.95 * edge(a, 0.06, 0.03) * (1 - edge(x + 0.006 * sin(a * 60), 0.0135 + 0.006 * edge(a, 0.16, 0.05), 0.004)) * edge(y + 0.8 * a, 0.03, 0.02));
    return;
  }
  const double L = snout(t);
  const auto [ex, ey, ez] = EYES[S.head];
  p.mix(c["belly"], 0.9 * (p.part == "jaw" ? 1 : edge(z, L - 0.05, 0.02) * (1 - edge(y, 0.014, 0.01))));
  p.mix(c["belly"], 0.55 * (1 - edge(hypot(x - ex, (y - ey - 0.024) * 1.5), 0.016, 0.01)) * edge(z, 0.05, 0.02));
  // the line down beside the nose, the split under it, the lips
  p.mix(c["line"], 0.75 * (1 - edge(abs(x - lerp(ex - 0.012, 0.016, clamp((z - ez) / (L - ez), 0, 1))), 0.0035, 0.003)) * edge(z, ez + 0.004, 0.006) * (1 - edge(z, L - 0.02, 0.01)) * edge(y, 0.016, 0.006));
  p.mix(c["line"], 0.8 * (1 - edge(x, 0.002, 0.002)) * edge(z, L - 0.012, 0.004) * (1 - edge(y, 0.014, 0.004)));
  if (S.head == CAT) {
    // lines of paint back from the eye, and three bars on the brow
    p.mix(c["mark"], 0.95 * (1 - edge(abs(y - ey - 0.55 * (ez - z)), 0.0048, 0.003)) * edge(ez - z, 0.004, 0.006) * (1 - edge(ez - z, 0.052, 0.01)));
    p.mix(c["mark"], 0.85 * (1 - edge(abs(y - 0.014 - 0.28 * (0.06 - z)), 0.0038, 0.003)) * edge(0.066 - z, 0, 0.006) * (1 - edge(0.066 - z, 0.045, 0.01)));
    if (y > 0.07) p.mix(c["mark"], 0.85 * (1 - edge(abs(x - 0.013), 0.0035, 0.003)) + 0.85 * (1 - edge(x, 0.003, 0.003)));
  }
}
/** Every kind of feather. */
void quill(Spot& p, const Barb& b, const RGBs& c, const Traits& t, const Shape& S) {
  const Str &kind = b.kind, &pat = t.pattern;
  const double i = b.i, v = b.v, u = b.u, shaft = 1 - edge(abs(u), 0.12, 0.08), rim = max(edge(v, 0.88, 0.07), edge(abs(u), 0.8, 0.16)), own = hash(fx::round(i * 997) * 0.37);
  if (kind == "primary" || kind == "secondary" || kind == "tertial") {
    p.set(c["quill"]).mix(c["wing"], kind == "primary" ? 0.12 : kind == "secondary" ? 0.3 : 0.7).tone(0.94 + 0.12 * own);
    if (pat == "barred" || pat == "spotted") p.mix(c["under"], 0.55 * edge(sin(v * 24 + 2 * own), 0.35, 0.3) * (1 - edge(v, 0.86, 0.06)));
    p.mix(c["line"], 0.45 * edge(v, 0.86, 0.12)).mix(c["under"], 0.3 * edge(-u, 0.35, 0.2) * (1 - v)).mix(c["line"], 0.5 * shaft);
    return;
  }
  if (kind == "covert" || kind == "lesser" || kind == "arm") {
    static constexpr double dark[] = {0.4, 0.15, 0, 0};
    p.set(c["wing"]).mix(c["quill"], kind == "covert" ? dark[static_cast<int>(floor(i))] : 0).tone(0.93 + 0.14 * own);
    p.mix(c["tip"], (kind == "arm" ? 0 : 0.75) * rim).mix(c["line"], 0.45 * shaft * (1 - rim));
    if (kind == "arm") p.mix(c["tip"], 0.15);
    return;
  }
  if (kind == "under") return void(p.set(c["under"]).tone(0.94 + 0.12 * own).mix(c["wing"], 0.35 * rim).mix(c["line"], 0.3 * shaft));
  if (kind == "train" || kind == "eye") {
    // the peacock's: a heart, a ring of light round it, bronze and green, loose barbs below
    const double r = hypot((v - 0.9) * 8.5, u * 0.95), q = hypot((v - 0.915) * 11, u * 1.25);
    p.set(c["wing"]).mix(c["quill"], 0.5 * edge(sin(v * 60), 0.2, 0.5)).mix(c["line"], 0.55 * shaft);
    p.mix(c["tip"], 1 - edge(r, 0.92, 0.08)).mix(c["eyeB"], 1 - edge(r, 0.7, 0.06)).mix(c["eyeA"], 1 - edge(q, 0.5, 0.06));
    return;
  }
  if (kind == "crest") return void(p.set(c["crest"]).mix(c["line"], 0.4 * shaft).mix(c["eyeA"], S.plumed && t.options["tail"] == "train" ? edge(v, 0.7, 0.06) : 0));
  if (kind == "tuft") return void(p.set(c["hood"]).mix(c["mark"], 0.35 + 0.55 * edge(v, 0.35, 0.3)).mix(c["line"], 0.35 * shaft));
  // what lies on the neck, the breast and the legs
  p.set(c["hood"]).mix(c["plume"], smoothstep(0.12, 0.8, kind == "hackle" ? i : 1)).tone(0.9 + 0.2 * own);
  if (pat == "barred" && kind != "hackle") p.mix(c["mark"], 0.75 * edge(sin(v * 13), 0.4, 0.3));
  if (pat == "pied") p.mix(c["belly"], 0.9 * pied(p, t));
  if (pat == "spotted") p.mix(c["mark"], 0.85 * (1 - edge(hypot((v - 0.8) * 2.6, u * 0.8), 0.34, 0.1)));
  p.mix(c["tip"], 0.62 * rim).mix(c["mark"], 0.5 * shaft * (1 - rim) * edge(v, 0.25, 0.1)).tone(lerp(0.72, 1, smoothstep(0.1, 0.55, v)));
}
void paint(Spot& p, const RGBs& c, const Traits& t) {
  const Shape& S = shapeOf(t);
  const QuadJoints& J = S.J;
  const double hs = S.hs, wild = cloud(p.x, p.y, p.z, 0.16, 2);
  const Str& pat = t.pattern;
  const std::string_view on = p.on, part = p.part;
  if (const Barb* b = barb(p)) return quill(p, *b, c, t, S);
  if (on == "lid") return void(p.set(S.plumed ? c["beak"] : c["coat"]).tone(0.9));
  if (on == "earIn") return void(p.set(c["belly"]).mix(c["nose"], 0.35));
  if (on == "ear") return void(p.set(c["coat"]).mix(c["back"], 0.4));
  if (on == "mane1" || on == "mane2" || on == "mane3") return void(p.set(c["mane"]).mix(c["back"], on == "mane3" ? 0.5 : 0).tone(on == "mane1" ? 1.12 : on == "mane2" ? 0.95 : 0.8));
  if (on == "tuft") return void(p.set(c["tuft"]));
  const double x = abs(p.x) / hs, y = (p.y - J.head[0]) / hs, z = (p.z - J.head[1]) / hs, elbow = J.fore.elbow[0], wrist = J.fore.wrist[0];
  const bool face = part == "skull" || part == "cheek" || part == "brow" || part == "chin" || part == "muzzle" || part == "jaw";
  // scales on an eagle's shanks and toes
  if (S.talons && (part == "toe" || (part == "foreleg" && p.y < elbow - 0.42 * (elbow - wrist)))) {
    scales(p, c["legs"], c["line"], 0.0155);
    if (part != "toe") p.mix(c["back"], 0.35 * smoothstep(wrist, elbow, p.y));
    return;
  }
  if (S.plumed && (face || part == "neck" || part == "breast")) {
    // under the feathers, and small ones drawn on the face
    p.set(c["hood"]).mix(c["plume"], face ? 0 : smoothstep(0.1, 0.75, part == "neck" ? p.s : 1));
    const V3 row = scallops(p, face ? 0.021 * hs : 0.035, face ? 11 : 9, 3);
    p.tone(0.93 + 0.14 * row[1]).mix(c["plume"], (face ? 0.42 : 0.6) * row[0]);
    if (face) {
      // the bare skin before the eye, a dark line back from it
      const double ey = EYES[EAGLE][1], ez = EYES[EAGLE][2], d = hypot((y - ey + 0.004) * 1.25, (z - ez - 0.012) * 0.8);
      p.mix(c["beak"], 0.9 * (1 - edge(d, 0.021, 0.008)) * edge(x, 0.012, 0.01));
      p.mix(c["mark"], 0.7 * (1 - edge(abs(y - ey + 0.006 + 0.25 * max(0, ez - z)), 0.0085, 0.006)) * edge(ez - z, 0.012, 0.01) * (1 - edge(ez - z, 0.055, 0.03)));
    }
    return;
  }
  // the fur: dark along the back, pale below
  const double over = part == "trunk" || part == "neck" || part == "breast" ? smoothstep(20, 82, p.round) : part == "tail" ? smoothstep(30, 90, p.round) * 0.6 : 0;
  const double under = part == "trunk" || part == "breast" ? smoothstep(-28, -72, p.round + 18 * (wild - 0.5)) : part == "neck" ? 0.5 * smoothstep(0, -80, p.round) : 0;
  const bool limb = part == "hindleg" || part == "foreleg" || part == "paw";
  p.set(c["coat"]).tone(0.95 + 0.1 * wild).mix(c["back"], 0.75 * over).mix(c["belly"], under);
  if (limb) p.mix(c["belly"], 0.75 * smoothstep(0.004, -0.02, abs(p.x) - (p.z > -0.05 ? J.fore.x : J.hind.x)) * (S.hoofed[1] && p.z < 0 ? 0.3 : 1));
  if (part == "paw") p.mix(c["belly"], 0.45);
  if (pat == "spotted" || pat == "dappled") {
    const bool d = pat == "dappled";
    p.mix(d ? c["belly"] : c["mark"], (d ? 0.72 : 0.85) * spots(p, d ? 0.08 : 0.058, d ? 0.4 : 0.33, t.seed, d ? 0.22 : 0.06) * (1 - under) * (face ? 0.3 : 1));
  }
  if (pat == "barred" || pat == "tabby") p.mix(c["mark"], (pat == "tabby" ? 0.8 : 0.5) * stripes(p, limb || part == "tail" ? p.along : p.z + 0.12 * p.y, limb || part == "tail" ? 0.05 : 0.058, 0.36 * (1 - under), 0.8, t.seed, 0.12) * (face ? 0 : 1));
  if (pat == "pied") p.mix(c["belly"], pied(p, t));
  if (S.hoofed[p.z > 0 ? 0 : 1] && limb) p.mix(c["socks"], 1 - edge(p.y + 0.02 * (wild - 0.5), 0.17, 0.02));
  if (S.plumed && (part == "trunk" || part == "foreleg")) p.mix(c["plume"], part == "trunk" ? plumedAt(S, p.x, p.y, p.z) : 1);
  if (face) furFace(p, c, t, S, x, y, z);
  const double a = strokes(p, 0.05, 0.012, 0.34, 1), l = strokes(p, 0.04, 0.016, 0.2, 7);
  p.mix({1, 0.97, 0.9}, 0.18 * l).tone(1 - 0.34 * a);
}

// ---- beak, ears, feathers, hair ----------------------------------------------------------------------------------------------------------------
/** A beak of its own: broad and high at the root, with a cere over it and a hook that comes down over the lower half. Drawn open by GAPE, as the other mouths here are cut. */
void bill(Kit& k, const Shape& S) {
  const double hs = S.hs, m = k.b("muzzle"), z0 = 0.068;
  const auto h = k.local("Head", hs);
  const auto P = [&](double y, double z) { return v3(h(0, 0.022 + (y - 0.022) * (0.5 + 0.5 * m), z0 + (z - z0) * m)); };
  const auto line = [&](const List<V2>& p) { return curve(mapped(p, [&](const V2& q) { return P(q[0], q[1]); })); };
  const Curve over = line({{0.064, 0.074}, {0.0655, 0.096}, {0.062, 0.118}, {0.048, 0.141}, {0.024, 0.155}, {-0.004, 0.158}, {-0.022, 0.1525}}), lip = line({{0.02, 0.05}, {0.0205, 0.082}, {0.018, 0.105}, {0.0165, 0.122}, {0.013, 0.135}, {0.0, 0.1465}, {-0.0225, 0.152}});
  const Curve lowT = line({{0.013, 0.046}, {0.0145, 0.082}, {0.012, 0.106}, {0.0095, 0.124}, {0.0045, 0.1355}}), lowB = line({{-0.014, 0.05}, {-0.0125, 0.082}, {-0.0085, 0.106}, {-0.003, 0.124}, {0.0035, 0.1355}});
  const auto wide = [=](double f) { return hs * (0.031 - 0.004 * f) * pow(max(0, 1 - pow(f, 2.6)), 0.62) * (0.6 + 0.4 * m); };
  const auto narrow = [=](double f) { return hs * 0.0275 * pow(max(0, 1 - pow(f, 2.4)), 0.6) * (0.6 + 0.4 * m); };
  // (the lower half is drawn shut, and let down with the jaw)
  const Vec3 J = v3(k.j("Jaw"));
  const auto drop = [&](Vec3 q) { return Vec3(q.sub(J).applyAxisAngle({1, 0, 0}, GAPE * DEG).add(J)); };
  struct Part { const char* channel; double a, b; int n; bool jaw = false; double fat = 1; bool open = false; };
  const auto shell = [&](const Part& s) {
    const int cols = k.n(12), up = s.jaw ? -1 : 1;
    Floats G((s.n + 1) * (cols + 1) * 3), H(G.size());
    const Skin skin = k.on(s.jaw ? "Jaw" : "Head");
    for (int i = 0; i <= s.n; i++) {
      const double f = lerp(s.a, s.b, double(i) / s.n), W = (s.jaw ? narrow(f) : wide(f)) * s.fat;
      const Vec3 lo = (s.jaw ? lowT : lip)(f), hi = (s.jaw ? lowB : over)(f);
      for (int j = 0; j <= cols; j++) {
        const double q = (double(j) / cols) * PI, e = pow(sin(q), 0.72);
        Vec3 p = lo.clone().lerp(hi, s.open ? 0.42 * e : e);
        p.addScaledVector(lo.clone().sub(hi).normalize(), (1 - s.fat) * -0.4 * W * e);
        p.x = sign(cos(q)) * pow(abs(cos(q)), 0.85) * W;
        if (s.jaw) p = drop(p);
        const int o = (i * (cols + 1) + j) * 3;
        const Vec3 way(s.open ? 0 : cos(q), (s.open ? -up : up) * (sin(q) + 0.05), 0.12);
        for (int d = 0; d < 3; d++) G[o + d] = static_cast<float>(p[d]), H[o + d] = static_cast<float>(way[d]);
      }
    }
    addGrid(k.sink(s.channel), s.n + 1, cols + 1, G, [&](int, int) -> const Skin& { return skin; }, {.hint = &H});
  };
  for (const Part& s : {
    Part{"cere", 0, 0.36, 5, false, 1.05}, Part{"beak", 0.26, 0.72, 7}, Part{"beakTip", 0.72, 1, 7}, Part{"mouth", 0, 0.94, 9, false, 0.96, true},
    Part{"beak", 0, 0.7, 6, true}, Part{"beakTip", 0.7, 1, 4, true}, Part{"mouth", 0, 0.96, 7, true, 0.95, true},
  }) shell(s);
  k.cord("tongue", {drop(P(0.002, 0.05)), drop(P(0.006, 0.08)), drop(P(0.0065, 0.112))}, [&](double f) { return Girth(0.0035 * hs, lerp(0.013, 0.006, f) * hs); }, k.on("Jaw"));
  // the corner of the mouth runs back under the eye
  k.sides([&](int s) {
    k.cord("cere", {h(0.0315 * s, 0.0185, 0.082), h(0.041 * s, 0.0175, 0.062), h(0.0485 * s, 0.016, 0.044)}, Girth(0.0042 * hs, 0.003 * hs), k.on("Head"));
    k.bead("nostril", P(0.049, 0.094).add({s * wide(0.2) * 0.72, 0, 0}), {0.0032 * hs, 0.0042 * hs, 0.0075 * hs}, k.on("Head"), {.rows = 5, .cols = 7, .turn = {-25, 0, 0}});
  });
}
void ears(Kit& k, const Shape& S) {
  const Str kind = k.opt("ears");
  const double l = k.b("ears");
  const List<Str>& names = k.skel.roles.ears;
  if (kind == "none" || l < 0.05) return;
  const List<V3>& at = EARS[S.head];
  const V3 root = at[0];
  const auto h = k.local("Head", S.hs);
  const auto grow = [&](const V3& p) { return h(root[0] + (p[0] - root[0]) * l, root[1] + (p[1] - root[1]) * l, root[2] + (p[2] - root[2]) * l); };
  if (kind == "tufts") {
    // long feathers that stand up at the back of the brow, as an owl's
    static constexpr V3 four[] = {{0, 1, 0}, {0.012, 0.8, 0.014}, {-0.012, 0.74, 0.016}, {0.02, 0.55, -0.01}};
    k.sides([&](int s, const Str& side) {
      const auto skin = k.chain(mapped(names, [&](const Str& n) { return side + n; }));
      for (int i = 0; i < 4; i++) {
        const double dx = four[i][0], q = four[i][1], dz = four[i][2];
        const List<Vec3> line = mapped(at, [&](const V3& p) {
          const V3 g = grow({root[0] + (p[0] - root[0]) * q + dx, root[1] + (p[1] - root[1]) * q - 0.012, root[2] + (p[2] - root[2]) * q + dz});
          return Vec3(g[0] * s, g[1], g[2]);
        });
        feather(k, "tuft", {.line = line, .out = {0.35 * s, 0.25, 1}, .wide = 0.0135 * S.hs * (1 - 0.1 * i), .tip = 0.7, .cup = 0.35, .fine = 1, .skin = skin(line[1]), .i = double(i) / 4});
      }
    });
    return;
  }
  const bool cat = S.head == CAT, rounded = kind == "round" || S.head == LIONS;
  EarOptions o{.line = mapped(at, grow), .face = S.head == HORSE ? V3{0.45, 0.1, 1} : V3{0.35, 0.1, 1}, .cup = 0.62, .thick = 0.006 * S.hs};
  if (rounded) o.wide = [&](double v) { return 0.0285 * S.hs * sqrt(l) * sqrt(max(0.02, 1 - pow(v, 3.2))); };
  else o.wide = (cat ? 0.03 : 0.0185) * S.hs * sqrt(l);
  k.ear(o);
}
/** The feathers: long and pointed down the neck, broad on the breast, trousers on the forelegs. */
void plumage(Kit& k, const Shape& S, const Fn<Vec3(double y)>& down) {
  const QuadJoints& J = S.J;
  const double hs = S.hs, g = S.g, m = k.b("ruff"), q = 0.75 + 0.25 * m, el = J.fore.elbow[0], wr = J.fore.wrist[0], cy = J.chest[0], cz = J.chest[1], n0 = J.neck[0][0];
  const auto h = k.local("Head", hs);
  tufts(k, "hackle", [&](const ShagAt& p) {
    if (p.part != "neck" || p.y < n0 - 0.02) return 0.0;
    return p.z > h(0, 0, 0.012)[2] && p.y > h(0, 0.0, 0)[1] ? 0 : lerp(0.62, 1.1, smoothstep(0.1, 0.8, p.s));
  }, {.gap = 0.0245, .len = 0.074 * q, .wide = 0.0145, .tip = 0.72, .rise = 0.17 + 0.12 * (m - 1), .way = [&](const Vec3& p) { return down(p.y).add({0, 0, p.z < J.neck[1][1] - 0.02 ? -0.35 : 0}); }});
  tufts(k, "hackle", [&](const ShagAt& p) { return (p.part == "skull" || p.part == "cheek") && p.z < h(0, 0, 0.035)[2] ? 0.62 : 0; }, {.gap = 0.0165 * hs, .len = 0.058 * q, .wide = 0.0125, .tip = 0.6, .rise = 0.12, .way = [] { return Pt(0, -0.55, -1); }, .seed = 3});
  tufts(k, "body", [&](const ShagAt& p) {
    if (!(p.part == "breast" || p.part == "trunk" || (p.part == "neck" && p.y < n0))) return 0.0;
    return (p.part == "breast" ? 1 : plumedAt(S, p.x, p.y, p.z)) * (p.y > cy - 0.15 * g ? 1 : 0.75);
  }, {.gap = 0.032, .len = 0.085 * q, .wide = 0.0215, .tip = 0.25, .rise = 0.15, .way = [&](const Vec3& p) { return Pt(0, -1 + 0.75 * smoothstep(cy - 0.02, cy + 0.07, p.y), -0.45 - 1.0 * smoothstep(cz + 0.12, cz - 0.04, p.z)); }, .seed = 5});
  tufts(k, "fluff", [&](const ShagAt& p) { return p.part == "foreleg" && p.y > lerp(el, wr, 0.42) && p.y < cy + 0.02 ? lerp(0.75, 1, smoothstep(wr, el, p.y)) : 0; }, {.gap = 0.027, .len = 0.072 * q, .wide = 0.0165, .tip = 0.45, .rise = 0.17, .way = [&](const Vec3& p) { return Pt(0, -1, p.z < J.fore.elbow[1] ? -0.25 : -0.05); }, .seed = 7});
}
/** Feathers on the crown: standing up like a peacock's, or laid back over the nape. */
void crest(Kit& k, double hs, bool peak) {
  const Skin R = k.on("Head");
  const auto h = k.local("Head", hs);
  const int n = peak ? 9 : 7;
  for (int i = 0; i < n; i++) {
    const double f = double(i) / (n - 1), a = (f - 0.5) * 2;
    if (peak) {
      const Vec3 p = v3(h(0.012 * a, 0.09, 0.02 - 0.012 * abs(a))), d(0.42 * a, 1, -0.55 + 0.25 * abs(a));
      feather(k, "crest", {.line = {p, p.clone().addScaledVector(d, 0.06 * hs), p.clone().addScaledVector(d, 0.125 * hs).add({0, 0, 0.012})}, .out = {0.3 * a, 0.2, 1}, .wide = 0.0145 * hs, .tip = 0.15, .stalk = 0.16, .fine = 1, .skin = R, .i = f});
    } else {
      const Vec3 p = v3(h(0.03 * a, 0.083 - 0.012 * abs(a), -0.008 - 0.01 * (i % 2))), d(0.36 * a, 0.3 - 0.12 * (i % 2), -1);
      feather(k, "crest", {.line = {p, p.clone().addScaledVector(d, 0.05 * hs), p.clone().addScaledVector(d, 0.11 * hs).add({0, 0.018 * hs, 0})}, .out = {0.4 * a, 1, 0.3}, .wide = 0.014 * hs, .tip = 0.75, .fine = 1, .skin = R, .i = f});
    }
  }
}
void lionMane(Kit& k, const Shape& S, const Fn<Vec3(double y)>& down) {
  const double hs = S.hs, q = sqrt(k.b("ruff")), top = S.J.neck[0][0], cy = S.J.chest[0], cz = S.J.chest[1];
  const auto h = k.local("Head", hs);
  k.shag([&](const ShagAt& p) { return p.part == "neck" || (p.part == "breast" && p.y > cy - 0.09) || (p.part == "trunk" && p.z > cz + 0.0 && p.y > cy - 0.05) ? 1 : 0; }, {.len = 0.125 * q, .wide = 0.0265, .droop = 0.28, .points = 5, .on = "mane2", .gap = 0.034, .rise = 0.4, .way = [&](const Vec3& p) {
    const Vec3 d = down(p.y);
    return Vec3(sign(p.x) * 0.12, d.y * 1.1, p.y > top ? d.z - 0.55 : d.z - 0.2);
  }, .vary = 0.5});
  // the wreath round the face
  for (int r = 0; r < 2; r++) for (int i = 0; i < 24; i++) {
    const double a = ((i + 0.5 * r) / 24) * TAU;
    const Vec3 o = v3(h(0, 0.02, r ? 0.02 : -0.002)), d(sin(a), cos(a), 0);
    const Opt<Vec3> p = k.flesh.hit(o, d, 0.3);
    if (p) k.lock(p->clone().addScaledVector(d, -0.012), d.clone().multiplyScalar(0.8).add({0, -0.22, r ? -0.42 : -0.75}), {.len = (0.085 + 0.045 * max(0, -cos(a)) + 0.02 * hash(i * 3 + r)) * q * hs, .wide = 0.021 * hs, .thick = 0.42, .droop = 0.15, .curl = 0.3 * (hash(i * 7 + r) - 0.5), .points = 6, .on = r ? "mane1" : "mane2"});
  }
}
/** A horse's: it stands on the ridge of the neck and falls over to the right, some of it between the ears. */
void horseMane(Kit& k, double hs, const Curve& c) {
  const double m = k.b("ruff");
  const auto h = k.local("Head", hs);
  const auto side = [&](double f, double a, double off) {
    const double g = clamp(f, 0, 1);
    const Vec3 p = c(g), d = c(min(1, g + 0.03)).sub(c(max(0, g - 0.03))).normalize(), way = Vec3(0, d.z, -d.y).multiplyScalar(cos(a * DEG)).add({-sin(a * DEG), 0, 0});
    return k.flesh.hit(p, way, 0.3).value_or(p).addScaledVector(way, off).clone();
  };
  for (int r = 0; r < 2; r++) for (int i = 0; i < 24; i++) {
    const double f = 0.03 + (0.95 * (i + 0.5 * r)) / 24, len = (0.8 + 0.4 * hash(i * 3.3 + r)) * m * (r ? 0.72 : 1), to = 78 * min(1.5, len);
    const List<Vec3> pts = filled(8, [&](int j) { const double u = double(j) / 7; return side(f - 0.1 * u * u * len, lerp(r ? 10 : 4, to, u), 0.007 + 0.011 * sin(PI * min(1, u * 1.3)) + 0.012 * u + 0.008 * r); });
    k.coat(i % 3 ? "mane2" : "mane1", [&](Sink& sink) {
      sweep(sink, pts, [&](double u) { const double w = 0.027 * (1 - 0.25 * r) * pow(sin(PI * min(0.97, 0.3 + 0.67 * u)), 0.75) + 0.0015; return Girth(w * 0.34, w); }, k.skinAt, {.cols = k.n(7), .caps = true, .up = {-0.8, 0.6, 0}});
    });
  }
  for (int i = 0; i < 5; i++) {
    const V3 p = headAt(0.008 * (i - 2), 0.056, -0.002);
    k.lock(h(p[0], p[1], p[2]), headAt(0.1 * (i - 2), 0.5, 1), {.len = 0.095 * hs * (0.85 + 0.3 * hash(i)), .wide = 0.0145 * hs, .thick = 0.4, .droop = 0.15, .points = 5, .on = i % 2 ? "mane1" : "mane2"});
  }
}
void hair(Kit& k, const Shape& S) {
  const QuadJoints& J = S.J;
  const double hs = S.hs, m = k.b("ruff"), cy = J.chest[0];
  const Str mane = k.opt("mane"), top = k.opt("crest");
  const auto mid = [](const YZ& q) { return Vec3(0, q[0], q[1]); };
  const List<Vec3> N = mapped(J.neck, mid);
  const Curve all = curve(listOf<Vec3>(mid(J.chest), N, mid(J.head)));
  /** The way down along the neck at a height. */
  const auto down = [&](double y) {
    const double a = clamp((y - cy) / (J.head[0] - cy), 0.02, 0.98);
    return all(a - 0.02).sub(all(a + 0.02)).normalize().clone();
  };
  if (S.plumed && m > 0.05) plumage(k, S, down);
  if (S.plumed && top != "none") crest(k, hs, top == "plumes");
  if (mane == "mane" && m > 0.05) lionMane(k, S, down);
  else if (mane == "crest" && m > 0.05) horseMane(k, hs, curve(listOf<Vec3>(N, mid(J.head), v3(k.local("Head", hs)(0, 0.03, 0.005)))));
}
void tailEnd(Kit& k, const Shape& S) {
  const List<Vec3> T = mapped(S.J.tail, [](const YZ& q) { return Vec3(0, q[0], q[1]); });
  const int n = static_cast<int>(T.size());
  const Str kind = k.opt("tail");
  const List<Str>& bones = k.skel.roles.tail;
  const auto skin = k.chain(bones);
  const Curve c = curve(T);
  const double m = k.b("tail");
  if (kind == "tuft") {
    const Vec3 e = T[n - 1], d = e.clone().sub(T[n - 2]).normalize();
    for (int r = 0; r < 3; r++) for (int i = 0; i < 8; i++) {
      const double a = ((i + 0.5 * r) / 8) * TAU;
      k.lock(e.clone().addScaledVector(d, -0.062 + 0.026 * r), d.clone().add(Vec3(cos(a) * 0.62, sin(a) * 0.62, 0).multiplyScalar(1 - 0.22 * r)), {.len = 0.088 + 0.012 * r + 0.02 * hash(i + r * 9), .wide = 0.0205, .thick = 0.5, .droop = 0.12, .curl = 0.2 * (hash(i * 3 + r) - 0.5), .skin = k.on(bones.back()), .on = "tuft"});
    }
  } else if (kind == "horse") {
    // long hair from the dock down, each lock moved by the bones it passes
    for (int i = 0; i < 26; i++) {
      const double f0 = 0.04 + 0.3 * (double(i % 13) / 13), a = i * 2.4, w = 0.016 + 0.034 * sqrt(hash(i * 1.7)), len = 0.72 + 0.26 * hash(i * 2.9);
      const List<Vec3> pts = filled(11, [&](int j) {
        const double v = double(j) / 10, s = sin(PI * min(1, v * 1.1)) * (1 - 0.35 * v);
        return c(lerp(f0, min(1, f0 + len), v)).add({cos(a) * w * s * 1.1, 0.0, sin(a) * w * s - 0.02 * s}).clone();
      });
      k.coat(i % 3 ? "mane2" : "mane1", [&](Sink& sink) {
        sweep(sink, pts, [](double f) { const double r = 0.0165 * pow(sin(PI * min(0.96, 0.12 + 0.82 * f)), 0.7) + 0.001; return Girth(r * 0.5, r); }, skin, {.cols = 6, .caps = true, .up = {sin(a), 0, -cos(a)}});
      });
    }
  } else if (kind == "train") {
    // the train: rows of long feathers that leave the tail one after the other, an eye at the end of each
    struct Row { double f0; int count; double reach, fan; };
    static constexpr Row rows[] = {{0.02, 7, 0.42, 0.5}, {0.1, 8, 0.62, 0.62}, {0.2, 9, 0.82, 0.7}, {0.3, 9, 1.0, 0.76}};
    for (int r = 0; r < 4; r++) for (int i = 0; i < rows[r].count; i++) {
      const Row& row = rows[r];
      const double a = (double(i) / (row.count - 1)) * 2 - 1, f0 = row.f0, f1 = min(1, f0 + row.reach * (1 - 0.18 * a * a));
      const List<Vec3> pts = filled(6, [&](int j) {
        const double u = double(j) / 5;
        return c(lerp(f0, f1, u)).add({a * row.fan * 0.42 * pow(u, 1.25) * m, 0.034 - 0.006 * r + 0.045 * (1 - u) + 0.05 * u * (1 - a * a) - 0.01 * (3 - r) * u, 0}).clone();
      });
      feather(k, "train", {.line = pts, .out = {0.25 * a, 1, 0}, .wide = 0.034, .tip = 0.12, .cup = 0.12, .stalk = 0.36, .fine = 3, .skin = [&](double v) { return skin(c(lerp(f0, f1, v))); }, .i = double(i) / row.count});
    }
  } else if (kind == "fan") {
    const Vec3 e = T[static_cast<size_t>(fx::round(n * 0.3))], d = e.clone().sub(T[0]).normalize();
    const Skin R = k.on(bones[2]);
    for (int i = 0; i < 9; i++) {
      const double a = (double(i) / 8) * 2 - 1;
      feather(k, "primary", {.line = {e.clone().addScaledVector(d, -0.05), e.clone().addScaledVector(d, 0.05).add({a * 0.03, 0.012, 0}), e.clone().addScaledVector(d, 0.27 - 0.03 * a * a).add({a * 0.15, 0.006 * (4 - abs(i - 4)), 0})}, .out = {0, 1, 0.35}, .wide = 0.031, .tip = 0.15, .skin = R, .i = double(i) / 8});
    }
  }
}
/** Nose, teeth, tongue, whiskers. */
void catMuzzle(Kit& k, double hs, bool cat) {
  const double L = snout(k.traits), w = cat ? 0.84 : 1, mz = L - 0.014;
  const auto h = k.local("Head", hs);
  k.bead("nose", h(0, cat ? 0.022 : 0.029, L - 0.001), {(cat ? 0.0088 : 0.0145) * hs, (cat ? 0.0068 : 0.0098) * hs, 0.0085 * hs}, k.on("Head"), {.rows = 7, .cols = 12, .warp = [](Vec3& p) { if (p.y < 0) p.x *= 1 + 0.75 * p.y; }});
  struct Tooth { double x, y, z, l; int d; const char* bone; };
  k.sides([&](int s) {
    for (const auto& [x, y, z, l, d, bone] : {Tooth{0.0155 * w, -0.003, mz, cat ? 0.014 : 0.024, -1, "Head"}, Tooth{0.0125 * w, -0.016, mz - 0.007, cat ? 0.011 : 0.018, 1, "Jaw"}}) {
      const Vec3 p = v3(h(x * s, y, z));
      k.spike("tooth", {p, p.clone().add(Vec3(0.001 * s, d * l * 0.6, 0.002).multiplyScalar(hs)), p.clone().add(Vec3(0, d * l, -0.002).multiplyScalar(hs))}, 0.0042 * hs, k.on(bone), {.cols = 6, .steps = 4});
    }
    for (int i = 0; i < 4; i++) {
      const Vec3 p = v3(h(0.026 * w * s, 0.006 - 0.0055 * (i % 3), L - 0.02 - 0.004 * i));
      k.spike("whisker", {p, p.clone().add(Vec3(0.036 * s, 0.004 - 0.005 * i, -0.004).multiplyScalar(hs)), p.clone().add(Vec3(0.072 * s, -0.004 - 0.009 * i, -0.02).multiplyScalar(hs))}, 0.0011 * hs, k.on("Head"), {.cols = 4, .steps = 5});
    }
  });
  k.cord("tongue", {h(0, -0.012, 0.055), h(0, -0.01, lerp(0.06, L, 0.5)), h(0, -0.013, L - 0.024)}, Girth(0.0035 * hs, 0.015 * hs * w), k.on("Jaw"));
}
void parts(Kit& k) {
  const Shape& S = shapeOf(k.traits);
  const QuadJoints& J = S.J;
  const Feet& feet = *k.kept.find<Feet>();
  const double hs = S.hs, eye = k.b("eyes"), big = k.b("claws"), w = k.b("wings");
  const V3 look = EYES[S.head], at = k.local("Head", hs)(look[0], look[1], look[2]);
  if (S.head == EAGLE) {
    k.eye({.at = at, .r = 0.0178 * hs * eye, .dir = {1, 0.02, 0.62}, .iris = 0.9, .pupil = 0.46, .lid = eye > 1.2 ? 6.0 : 20, .slant = eye > 1.2 ? 0.0 : -14, .rim = 0.3});
    bill(k, S);
  } else if (S.head == HORSE) k.eye({.at = at, .r = 0.0172 * hs * eye, .dir = {1, 0.08, 0.6}, .iris = 0.86, .pupil = 0.6, .shape = "bar", .lid = 14, .slant = -5, .rim = 0.3});
  else {
    const bool cat = S.head == CAT;
    k.eye({.at = at, .r = (cat ? 0.0165 : 0.0152) * hs * eye, .dir = {0.42, 0.05, 1}, .iris = 0.88, .pupil = cat ? 0.6 : 0.42, .shape = cat ? "slit" : "round", .lid = cat ? 18.0 : 28, .slant = cat ? 14.0 : 10, .rim = 0.34});
    catMuzzle(k, hs, cat);
  }
  {
    const double cy = J.chest[0], cz = J.chest[1], ny = J.neck[0][0], nz = J.neck[0][1];
    const Vec3 ax = Vec3(0, ny - cy, nz - cz).normalize(), q(0, lerp(cy, ny, 0.3), lerp(cz, nz, 0.3)), up(0, ax.z, -ax.y);
    const Vec3 top = k.flesh.hit(q, up, 0.5).value_or(q);
    const Vec3 side = k.flesh.hit(q, {1, 0, 0}, 0.5, true).value_or(q);
    k.anchor("seat", {.bone = "Chest", .at = top, .up = up, .ahead = ax, .r = side.x});
  }
  ears(k, S);
  hair(k, S);
  tailEnd(k, S);
  const auto hoof = [&](const Str& bone) {
    const V3 b = k.j("Left" + bone);
    k.hoof(bone, {b[0], 0, b[2] + 0.026}, {0.0275 * big, 0.034 * big}, 0.05);
  };
  if (S.talons) {
    k.claws("Talon", feet.fore, 0.044 * big, 0.0125 * big, {.drop = 0.62, .channel = "talon"});
    if (feet.spur) k.claws("Spur", {*feet.spur}, 0.046 * big, 0.0135 * big, {.drop = 0.6, .channel = "talon", .ahead = {0, 0, -1}});
  } else if (S.hoofed[0]) hoof("Paw");
  else k.claws("Paw", feet.fore, 0.017 * big, 0.0062 * big, {.drop = 0.6});
  if (S.hoofed[1]) hoof("Toe");
  else k.claws("Toe", feet.hind, 0.017 * big, 0.0062 * big, {.drop = 0.6});
  feathered(k, {.long_ = {0.3 * w, 0.35 * w, 0.44 * w, 0.55 * w, 0.52 * w}, .wide = 0.037 * sqrt(w), .primaries = 10, .secondaries = 10, .tertials = 4, .tip = 0.3, .notch = S.head == EAGLE ? Opt<double>(0.52) : std::nullopt, .thick = 0.024 * sqrt(w)});
}

// ---- what it does ------------------------------------------------------------------------------------------------------------------------------
/** The toes of an eagle's foot shut, 0 to 1 (under 0: spread). */
void grip(APose& p, double k) {
  for (const Str n : {"Left", "Right"}) p.turn(n + "Talon", 46 * k).turn(n + "Spur", -40 * k);
}
double sizeOf(const A& a, std::string_view name) { const double* v = a.body.find(name); return v ? *v : 1; }
/** A foot in the air has its toes half shut, as far as there is room under it, and one that rolls off the ground leaves them lying: over every clip that does not say otherwise. */
AnimalClip shut(const AnimalClip& c) {
  return upon(c, [](APose& p, double, double, const A& a) {
    if (!p.skel.has("LeftTalon")) return;
    const double L = p.skel.j("LeftUpperArm")[1], high = clamp(p.y * 2.5 + p.up / 45, 0, 1), claws = sizeOf(a, "claws");
    for (const Str n : {"Left", "Right"}) {
      LegPose& l = *p.legs.find(Str("F") + n[0]);
      // (long toes on a short leg: level until there is room for them to hang)
      l.flat = max(l.flat, 1 - clamp((l.up * L) / (0.15 * claws) - 0.32, 0, 1));
      const double air = (asin(clamp((0.6 * l.up * L) / (0.14 * claws), 0, 0.48)) / DEG) * (1 - l.free) + 28 * l.free * high - 110 * l.free * (1 - l.free) * (1 - high);
      p.turn(n + "Talon", air - l.tip * l.flat * (1 - l.free)).turn(n + "Spur", -0.8 * air);
    }
  });
}
/** A look that goes from one place to the next as a bird's does: at once, and then still. `at`: [second, degrees]. */
double jerks(double t, std::initializer_list<V2> at) {
  double v = (*at.begin())[1];
  for (auto one = at.begin() + 1; one != at.end(); ++one) v = lerp(v, (*one)[1], smoothstep((*one)[0], (*one)[0] + 0.13, t));
  return v;
}
void crying(APose& p, const A& a, double k, double spread) {
  carried(p, a);
  wings(p, {.spread = spread * k, .raise = 122 * spread * k + 4 * k, .sweep = -8 * k, .fold = 0.3 * k, .bend = 8 * k});
}
OwnClips own() {
  return {
    // the head down on the breast, thrown up, and three cries, each longer than the last
    {"Call", clip("Scream", "voice", 3, false, [](APose& p, double t, double, const A& a) {
      const double inn = hold(t, 0, 0.42, 0.5, 0.74), k = hold(t, 0.48, 0.78, 2.3, 2.9), c = max(hold(t, 0.62, 0.7, 0.82, 0.93), max(hold(t, 1.0, 1.08, 1.26, 1.4), hold(t, 1.46, 1.56, 2.1, 2.36)));
      crying(p, a, k, 0.5);
      p.up += -4 * inn + 6 * k;
      p.y -= 0.04 * inn;
      p.spine({.arch = 7 * inn - 7 * k});
      p.shift("F", {.out = 0.03 * k});
      neckWay(p, max(inn, k), lerp(64, 72, k), lerp(-8, 52, k), {.look = lerp(-46, 30, k) + 1.6 * c * wave(t * 12), .bow = 10 * inn});
      p.jaw(3 * inn + 34 * c + 2 * c * wave(t * 14));
      p.tail({.up = 12 * k, .curl = 30 * k, .wave = 6 * k, .at = t * 0.7});
      p.ears({.back = 30 * k});
      p.blink(0.6 * hold(t, 1.4, 1.6, 2.1, 2.3) + blinks(t, 0.35));
    }, {.marks = {{"cry", 0.66}, {"long", 1.5}}})},
    // up on the hind legs for a moment, both feet out in front with the toes spread, and down with all it weighs
    {"Attack", clip("Rake with the talons", "fight", 1.25, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double c = hold(t, 0, 0.22, 0.26, 0.44), k = hold(t, 0.22, 0.46, 0.56, 0.78), out = hold(t, 0.4, 0.55, 0.6, 0.74), h = hold(t, 0.68, 0.8, 0.84, 1.2), w = hold(t, 0.1, 0.42, 0.7, 1.15);
      p.y += -0.14 * c + 0.1 * k - 0.1 * h;
      p.z += -0.12 * c + 0.16 * out + 0.06 * h;
      p.up += -5 * c + 34 * k - 7 * h;
      p.spine({.arch = 9 * c - 6 * k + 7 * h});
      p.hips(-8 * k);
      limbs(p, "FL", smoothstep(0.02, 0.4, k), {lerp(30, 74, out), lerp(118, 82, out), lerp(60, 100, out), lerp(96, 150, out)}, 7);
      limbs(p, "FR", smoothstep(0.02, 0.4, k), {lerp(20, 58, out), lerp(104, 74, out), lerp(48, 90, out), lerp(90, 140, out)}, 7);
      p.leg("H", {.tip = 10 * out});
      grip(p, -0.35 * out + 0.25 * h);
      neckWay(p, max(c, max(k, h)), lerp(70, 58, k), lerp(40, 16, h), {.look = lerp(-14, -30, max(k, h))});
      p.jaw(30 * hold(t, 0.3, 0.45, 0.7, 0.9));
      wings(p, {.spread = 0.75 * w, .raise = 112 * w, .sweep = -10 * w, .fold = 0.25 * w, .bend = 12 * w});
      p.tail({.up = 20 * k, .curl = 40 * k});
      p.ears({.back = 34 * w});
    }, {.marks = {{"hit", 0.72}}})},
    // the wing let down off the side, the beak drawn along a feather, three times further out, and all of it shaken straight
    {"Preen", clip("Preen", "feel", 6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.1, 0.9, 4.3, 5), n = keys(t, {{1, 0}, {1.9, 1}, {2.1, 0}, {3, 1}, {3.2, 0}, {4.1, 1}}), s = hold(t, 4.75, 4.95, 5.45, 5.8), nib = hold(t, 0.95, 1.1, 4.1, 4.3) * (0.5 + 0.5 * wave(t * 6.5));
      p.y -= 0.03 * k;
      p.spine({.left = 9 * k});
      p.shift("FR", {.out = 0.05 * k});
      neckWay(p, k, 48 - 6 * n, -4 - 10 * n, {.left = 116 + 10 * n, .look = -34 - 6 * n, .turn = 32, .tilt = -16});
      p.jaw(9 * nib);
      wings(p, {.spread = (0.27 + 0.05 * n) * k + 0.1 * s, .raise = 40 * k + (24 + 8 * wave(t * 7)) * s, .sweep = 10 * k, .bend = -8 * k}, 'L');
      wings(p, {.spread = 0.1 * s, .raise = (24 - 8 * wave(t * 7)) * s}, 'R');
      p.neck({.tilt = 9 * s * wave(t * 5.5)}).head({.tilt = 9 * s * wave(t * 5.5 + 0.15)});
      p.roll += 3 * s * wave(t * 5.5);
      p.tail({.sweep = -22 * k, .wave = 4, .at = t * 0.4});
      p.blink(max(0.65 * hold(t, 1, 1.4, 4, 4.3), blinks(t, 0.4, 5.6)));
      p.ears({.back = 14 * k + 20 * s});
    })},
    // all four feet under it as on the top of a column, the tail hanging down, the head from one place to the next
    {"Perch", clip("Sit up on a height", "rest", 7, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double look = jerks(t, {{0, 26}, {0.9, 8}, {1.5, -30}, {2.9, -44}, {4.1, -6}, {5.2, 38}, {6.2, 26}}), up = jerks(t, {{0, -14}, {0.9, 2}, {2.9, -20}, {4.1, 6}, {6.2, -14}}), f = hold(t, 3.3, 3.5, 3.75, 4.2);
      p.y -= 0.2 - 0.006 * wave(u * 3);
      p.z -= 0.02;
      p.up += 13;
      p.spine({.arch = 15});
      p.hips(12);
      p.leg("F", {.out = -0.04, .ahead = -0.2});
      p.leg("H", {.out = -0.05, .ahead = 0.3, .splay = 12});
      grip(p, 0.35);
      neckWay(p, 1, 76, 34, {.left = look * 0.55, .look = up, .turn = look * 0.55, .tilt = jerks(t, {{0, 0}, {2.9, 9}, {4.1, 0}})});
      wings(p, {.spread = 0.06 + 0.12 * f, .raise = 5 + 1.5 * wave(u * 3) + 15 * f});
      p.tail({.up = -26, .curl = 14, .wave = 9, .at = u * 2, .turns = 0.6});
      p.breathe(u * 3, 1.4);
      p.blink(blinks(t, 0.92, 2.92, 5.22));
      p.ears({.back = 4 * wave(u * 2)});
    })},
    // it hangs, tips over, comes down feet first with the wings thrown up behind it, and stands on what it has
    {"Pounce", clip("Fall on its prey", "air", 2.3, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double fall = 1 - smoothstep(0, 1, clamp((t - 0.28) / 0.6, 0, 1)), k = 1 - ramp(t, 0.72, 0.9), stoop = hold(t, 0.12, 0.42, 0.56, 0.76), reach = hold(t, 0.4, 0.62, 0.8, 0.92), hit = hold(t, 0.84, 0.96, 1.02, 1.42), held = hold(t, 0.9, 1.05, 1.75, 2.15), away = 1 - ramp(t, 1.55, 2.2);
      aloft(p, k, {.up = 10 - 34 * stoop + 16 * reach, .hang = 0.25 * ramp(t, 0.35, 0.7), .high = 0});
      p.y += HIGH * fall - 0.2 * hit - 0.05 * held + 0.27 * reach * k;
      p.shift("H", {.up = 0.16 * hold(t, 0.6, 0.76, 0.8, 0.94)});
      p.spine({.arch = 12 * hit});
      if (reach > 0) {
        limbs(p, "FL", max(k, 0), {lerp(12, 62, reach), lerp(80, 78, reach), lerp(-28, 88, reach), lerp(0, 136, reach)}, 6);
        limbs(p, "FR", max(k, 0), {lerp(12, 50, reach), lerp(84, 70, reach), lerp(-18, 80, reach), lerp(8, 128, reach)}, 6);
      }
      grip(p, 0.4 * (1 - ramp(t, 0.35, 0.5)) - 0.4 * reach + 0.25 * held);
      if (away < 1) wings(p, {.spread = 0.95 * away, .raise = 138 * away, .sweep = -14 * away, .pitch = -12 * away, .fold = 0.5 * away * (1 - away), .bend = 16 * away});
      else {
        const Wings stooped = between(beat(rigOf(p.skel)->beat, t / BEAT, 0.8), {.spread = 0.6, .raise = 70, .sweep = -30, .fold = 0.5, .bend = -8}, stoop);
        wings(p, between(stooped, {.spread = 0.95, .raise = 138, .sweep = -14, .pitch = -12, .bend = 16}, max(reach, ramp(t, 0.7, 0.8))));
      }
      neckWay(p, 1 - ramp(t, 1.7, 2.25), lerp(46, 62, held), lerp(4, -26, max(stoop, held)), {.look = -34 - 14 * held});
      p.jaw(26 * hold(t, 0.55, 0.7, 0.95, 1.2) + 20 * hold(t, 1.2, 1.3, 1.45, 1.6));
      p.tail({.up = 24 * reach + 10 * hit, .curl = 44 * max(reach, hit), .wave = 6 * held, .at = t});
      p.ears({.back = 32 * (1 - ramp(t, 1.2, 1.8))});
    }, {.into = "Idle", .marks = {{"hit", 0.88}}})},
    // low over what is under it, the wings let down round it like a tent; a look below, a look about, a hiss at somebody
    {"GuardNest", clip("Brood and keep watch", "rest", 8, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      lie(p, 1);
      folded(p);
      const double under = hold(t, 0.4, 0.9, 2.2, 2.7), w = hold(t, 5, 5.2, 6.1, 6.6), look = jerks(t, {{0, -20}, {2.8, 34}, {3.9, 48}, {4.95, -36}, {6.4, -14}, {7.4, -20}}) * (1 - under);
      p.sink -= 0.02;
      neckWay(p, 1, lerp(74, 44, under), lerp(34, -58, under), {.left = look * 0.6, .look = lerp(-4, -72, under) - 6 * w, .turn = look * 0.5, .tilt = 16 * under * wave(t * 0.6)});
      wings(p, {.spread = 0.42 + 0.14 * w, .raise = 45 + 12 * w + 1.5 * wave(u * 3), .pitch = 6, .fold = 0.3, .bend = -26});
      p.tail({.up = -4, .sweep = 130, .wave = 5, .at = u * 2});
      p.jaw(20 * hold(t, 5.1, 5.3, 5.8, 6.1) + 3 * under * (0.5 + 0.5 * wave(t * 5)));
      p.breathe(u * 2, 1.4);
      p.blink(blinks(t, 2.8, 4.95, 7.4));
      p.ears({.back = 24 * w});
    })},
  };
}
constexpr std::string_view MEALS[]{"Eat", "EatStart", "EatEnd", "Drink", "Sniff"};
/** With its short neck it lets its breast down between its feet to get the beak to the ground; and its tail is held up while it sits down on it. */
AnimalClip grazed(const Str& n, const AnimalClip& c) {
  if (includes(MEALS, std::string_view(n))) return upon(c, [](APose& p, double, double, const A& a) {
    const double k = (p.muzzle ? p.muzzle.k : 0) * smoothstep(1.35, 0.85, sizeOf(a, "neck"));
    p.shift("F", {.out = 0.09 * k, .ahead = 0.05 * k, .splay = 24 * k});
    p.up -= 13 * k;
    p.y -= 0.17 * k;
    p.z -= 0.05 * k;
  });
  if (n == "Sit" || n == "SitDown" || n == "StandUp") return upon(c, [n](APose& p, double t) {
    const double k = n == "Sit" ? 1 : n == "SitDown" ? ramp(t, 0, 0.5) : 1 - ramp(t, 0.4, 1);
    p.tail({.up = 15 * k, .curl = 22 * k});
  });
  return c;
}
const OwnClips& clips() {
  static const OwnClips done = [] {
    Clips base = QUADRUPED();
    base.take(HUNTING());
    for (const auto& [n, c] : fights({"Bite", "Lunge", "Leap"})) base[n] = *c;
    base.take(WINGED()).take(FLIGHT()).take(SHOWS());
    OwnClips all;
    for (const auto& [n, c] : base) all[n] = shut(grazed(n, c));
    all.take(own());
    return all;
  }();
  return done;
}

/** The others have the voices of their other halves, and what goes with those. */
OwnClips lions() {
  return {
    // it comes up from the belly: one long roar with the chin rising, two short ones after
    {"Call", clip("Roar", "voice", 3.6, false, [](APose& p, double t, double, const A& a) {
      const double inn = hold(t, 0, 0.5, 0.62, 0.86), c = max(hold(t, 0.7, 0.98, 1.7, 2.1), max(0.72 * hold(t, 2.2, 2.32, 2.42, 2.6), 0.6 * hold(t, 2.7, 2.8, 2.9, 3.1))), k = hold(t, 0.1, 0.8, 2.6, 3.5);
      crying(p, a, k, 0.42);
      p.y -= 0.05 * inn;
      p.up += -3 * inn + 3 * c;
      p.breathe(0.25, 5 * inn);
      p.spine({.arch = 8 * inn - 6 * c});
      p.shift("F", {.out = 0.04 * k});
      neckWay(p, k, 46 + 6 * c, 10 + 20 * c, {.look = -14 * inn + 16 * c + 1.5 * c * wave(t * 11)});
      p.jaw(5 * inn + 40 * c + 2 * c * wave(t * 13));
      p.tail({.up = 10 * k, .curl = 24 * k, .wave = 10 * k, .at = t * 0.8});
      p.ears({.back = 26 * c});
      p.blink(0.75 * c);
    }, {.marks = {{"roar", 0.9}}})},
    {"Attack", clip("Strike with the paw", "fight", 1.1, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double w = hold(t, 0, 0.3, 0.36, 0.52), s = hold(t, 0.38, 0.52, 0.58, 1), k = hold(t, 0.1, 0.32, 0.56, 0.8);
      p.y += -0.07 * w - 0.03 * s;
      p.z += -0.06 * w + 0.14 * s;
      p.up += 12 * k;
      p.roll += -5 * w + 7 * s;
      p.spine({.left = -8 * w + 12 * s, .twist = 6 * s});
      p.shift("H", {.out = 0.05});
      limbs(p, "FL", smoothstep(0.05, 0.6, k), {lerp(54, 78, s), lerp(128, 66, s), lerp(84, 30, s), lerp(120, 40, s)}, lerp(26, -16, s));
      neckWay(p, max(w, s), 44, 12, {.left = -10 * w + 12 * s, .look = -14});
      p.jaw(30 * hold(t, 0.25, 0.42, 0.62, 0.9));
      wings(p, {.spread = 0.3 * k, .raise = 40 * k, .fold = 0.4 * k});
      p.tail({.up = 10 * s, .sweep = 40 * w - 50 * s});
      p.ears({.back = 34 * max(w, s)});
    }, {.marks = {{"hit", 0.52}}})},
  };
}
OwnClips cats() {
  OwnClips all = lions();
  for (const Str n : {"Die", "Dead"}) all[n] = upon(*clips().at(n), [](APose& p) { p.sink -= 0.07 * p.lie; });
  return all.take({
    // a mew that ends as a question does, the head laid over; then it waits for the answer
    {"Call", clip("Ask a riddle", "voice", 3, false, [](APose& p, double t, double, const A& a) {
      const double c = max(hold(t, 0.4, 0.52, 0.72, 0.9), 0.8 * hold(t, 1.0, 1.12, 1.45, 1.7)), k = hold(t, 0.1, 0.5, 2.3, 2.9), q = hold(t, 1.05, 1.5, 2.4, 2.85);
      crying(p, a, k, 0.1);
      neckWay(p, k, 66, 38, {.left = 8 * q, .look = 4 + 12 * hold(t, 1, 1.4, 1.6, 2), .tilt = 20 * q});
      p.jaw(24 * c);
      p.tail({.up = 26 * k, .curl = 60 * k, .wave = 8, .at = t * 0.8});
      p.ears({.back = -10 * k, .turn = 14 * q});
      p.blink(max(blinks(t, 0.3), 0.5 * hold(t, 1.9, 2.1, 2.3, 2.5)));
    }, {.marks = {{"mew", 0.45}}})},
    // sitting: the paw licked, and drawn over the ear and the eye
    {"Groom", clip("Wash its face", "feel", 5, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      sit(p, 1, a);
      const double r = mod(u * 3, 1), wipe = hold(r, 0.45, 0.6, 0.68, 0.95), lick = 0.5 + 0.5 * wave(u * 15);
      p.tail({.sweep = 60, .wave = 6, .at = u});
      limbs(p, "FL", 1, {lerp(44, 76, wipe), lerp(138, 160, wipe), lerp(150, 172, wipe), lerp(108, 96, wipe)}, -14 - 6 * wipe);
      neckWay(p, 1, lerp(58, 62, wipe), lerp(4, 10, wipe), {.left = 14 + 10 * wipe, .look = lerp(-42, -38, wipe) + 7 * lick * (1 - wipe), .turn = 6, .tilt = -26 * wipe});
      p.jaw((7 + 5 * lick) * (1 - wipe));
      p.blink(0.8 * max(wipe, 0.4));
      p.ears({.back = 44 * wipe}, 'L');
      wings(p, {.raise = 2 + 1.5 * wave(u * 2)});
    })},
  }), all;
}
OwnClips horses() {
  OwnClips all{
    {"Call", clip("Neigh", "voice", 2.6, false, [](APose& p, double t, double, const A& a) {
      const double k = hold(t, 0, 0.35, 1.9, 2.5), c = hold(t, 0.3, 0.45, 1.6, 1.95), f = lerp(9, 4, clamp((t - 0.4) / 1.4, 0, 1));
      crying(p, a, k, 0.36);
      p.up += 5 * k;
      neckWay(p, k, 74 - 6 * c, 48, {.look = 24 * k + 2.4 * c * wave(t * f), .turn = 6 * wave(t * 0.9) * k});
      p.jaw((11 + 5 * wave(t * f)) * c);
      p.shift("FL", {.ahead = 0.05 * k});
      p.tail({.up = 26 * k, .wave = 8 * k, .at = t});
      p.ears({.back = -12 * k});
    }, {.marks = {{"neigh", 0.42}}})},
    {"Attack", clip("Strike out before it", "fight", 1.3, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double c = hold(t, 0, 0.2, 0.26, 0.42), k = hold(t, 0.22, 0.48, 0.74, 0.98), h = hold(t, 0.86, 0.98, 1.02, 1.3), b = wave((t - 0.4) / 0.32);
      p.y += -0.1 * c + 0.1 * k - 0.08 * h;
      p.z -= 0.24 * k;
      p.up += -5 * c + 42 * k - 4 * h;
      p.hips(-12 * k);
      limbs(p, "FL", smoothstep(0.02, 0.35, k), {62 + 18 * b, 84 + 40 * b, 40 + 50 * b, 50}, 5);
      limbs(p, "FR", smoothstep(0.02, 0.35, k), {62 - 18 * b, 84 - 40 * b, 40 - 50 * b, 50}, 5);
      neckWay(p, max(k, c), 70, 40, {.look = -12});
      p.jaw(14 * k);
      wings(p, {.spread = 0.7 * k, .raise = 108 * k, .fold = 0.3 * k, .bend = 10 * k});
      p.tail({.up = 24 * k});
      p.ears({.back = 42 * max(k, c)});
    }, {.marks = {{"hit", 0.62}}})},
    {"Preen", std::nullopt}, {"Perch", std::nullopt}, {"Pounce", std::nullopt}, {"GuardNest", std::nullopt},
  };
  // (its head hangs: what it eats with is lower than an eagle's beak)
  for (const std::string_view n : MEALS) all[n] = upon(*clips().at(n), [](APose& p) { if (p.muzzle) p.muzzle.y += 0.15 + 0.6 * p.muzzle.k * (1 - p.muzzle.k); });
  all["Jump"] = upon(*clips().at("Jump"), [](APose& p, double t) {
    p.y -= 0.07 * hold(t, 0.1, 0.3, 0.42, 0.5);
    p.leg("F", {.tip = 0});
  });
  all["Scrape"] = clip("Paw the ground", "feel", 2.6, true, [](APose& p, double t, double u, const A& a) {
    carried(p, a);
    const double r = mod(u * 2, 1), up = hold(r, 0.05, 0.28, 0.34, 0.52), back = keys(r, {{0, 0}, {0.3, 1}, {0.44, 1}, {0.86, -1}, {1, 0}});
    p.z += 0.02 * back;
    p.roll += 2.5;
    p.leg("FL", {.up = 0.2 * up + 0.012, .ahead = 0.24 * back, .tip = 16 * max(0, -back), .flex = 40 * up});
    neckWay(p, 1, 44 - 3 * back, 4 - 5 * back, {.look = -20 + 5 * back});
    wings(p, {.spread = 0.05, .raise = 6 + 3 * wave(u * 2)});
    p.tail({.up = 12, .wave = 8, .at = u});
    p.ears({.back = 12 * wave(u)});
    p.blink(blinks(t, 1.3));
  });
  return all;
}
OwnClips peacocks() {
  return {
    // the train up behind it and rustling, the wings let down and trembling, small steps on the spot
    {"Display", clip("Show its hundred eyes", "tricks", 5, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      const double f = wave(u * 40), s = sin(TAU * u * 4);
      p.left += 13 * wave(u);
      p.up += 4;
      p.leg("FL", {.up = 0.05 * max(0, s)}).leg("FR", {.up = 0.05 * max(0, -s)}).leg("HL", {.up = 0.04 * max(0, -s)}).leg("HR", {.up = 0.04 * max(0, s)});
      neckWay(p, 1, 86 + 2 * wave(u * 2), 58, {.look = -8, .turn = 10 * wave(u + 0.3)});
      p.tail({.up = 74, .curl = 46, .dip = 0.8 * f});
      p.scales.set("Tail1", {1.55, 1, 1});
      p.scales.set("Tail3", {1.5, 1, 1});
      wings(p, {.spread = 0.3, .raise = 22 + 1.4 * f, .sweep = 16, .fold = 0.3, .bend = -14});
      p.blink(blinks(u * 5, 1.4, 3.3));
    })},
  };
}
OwnClips chicks() {
  return {
    {"Call", clip("Peep", "voice", 1.8, false, [](APose& p, double t, double, const A& a) {
      const double c = max(hold(t, 0.2, 0.27, 0.32, 0.42), max(hold(t, 0.55, 0.62, 0.68, 0.78), hold(t, 0.95, 1.03, 1.2, 1.36))), k = hold(t, 0, 0.25, 1.35, 1.75);
      crying(p, a, k, 0.3);
      p.y += 0.05 * c;
      neckWay(p, k, 74, 50, {.look = 10 + 22 * c});
      p.jaw(36 * c);
      p.tail({.up = 20 * k, .wave = 10 * k, .at = t * 2});
    }, {.marks = {{"peep", 0.24}}})},
    // low, the beak wide open and up, the wings going as fast as they can
    {"Beg", clip("Beg for food", "feel", 2.4, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      const double f = wave(u * 14), s = wave(u * 2);
      p.y -= 0.14;
      p.up += 7;
      p.roll += 2.5 * s;
      neckWay(p, 1, 66, 60, {.look = 48 + 5 * wave(u * 4), .turn = 9 * s});
      p.jaw(38 + 6 * wave(u * 4));
      wings(p, {.spread = 0.34, .raise = 40 + 16 * f, .bend = 8 * f});
      p.tail({.up = 26, .wave = 13, .at = u * 4});
      p.ears({.back = 16});
    })},
  };
}

// ---- what it wears -----------------------------------------------------------------------------------------------------------------------------
const ChannelLook BRASS{.kind = "metal", .color = "#c9983a"}, HIDE{.kind = "leather", .color = "#6b3f24"};
/** How big an eye is and which way it looks, by the head. */
constexpr double EYE_R[] = {0.0178, 0.0152, 0.0165, 0.0172};
constexpr V3 GAZE[] = {{1, 0.02, 0.62}, {0.42, 0.05, 1}, {0.42, 0.05, 1}, {1, 0.08, 0.6}};
/** What a thing on the head is measured by. */
struct Skull {
  const Shape& S;
  double hs;
  Kit::Local h;
  Skin H;
  /** Half as wide as an eye is. */
  double r;
  struct Eye { Vec3 p, d; };
  explicit Skull(Kit& k) : S(shapeOf(k.traits)), hs(S.hs), h(k.local("Head", hs)), H(k.on("Head")), r(EYE_R[S.head] * hs * k.b("eyes")) {}
  Eye eye(int s) const {
    const auto [x, y, z] = EYES[S.head];
    const V3 g = GAZE[S.head];
    return {v3(h(x * s, y, z)), Vec3(g[0] * s, g[1], g[2]).normalize()};
  }
  Vec3 at(const V3& p) const { return v3(h(p[0], p[1], p[2])); }
};
using Ends = std::array<V3, 2>;
/** Round the head in the plane through two of its places, by degrees from the front one, over its left at 90. */
struct About {
  const Flesh& flesh;
  Vec3 c, d, n;
  About(Kit& k, const Skull& o, const Ends& e) : flesh(k.flesh) {
    const Vec3 a = o.at(e[0]), b = o.at(e[1]);
    c = a.clone().add(b).multiplyScalar(0.5);
    d = a.clone().sub(b).normalize();
    n = {0, d.z, -d.y};
  }
  RingPoint at(double deg, double off = 0) const {
    const Vec3 w = d.clone().multiplyScalar(cos(deg * DEG)).add({sin(deg * DEG), 0, 0});
    return {flesh.hit(c, w, 0.3).value_or(c.clone().addScaledVector(w, 0.05)).addScaledVector(w, off), w};
  }
};
/** The planes a band goes round a head in: past the eyes, and over the brow. A horse's hangs, so that they stand across it. */
const Ends BANDS[] = {{{{0, 0.052, 0.09}, {0, 0.05, -0.04}}}, {{{0, 0.052, 0.1}, {0, 0.044, -0.03}}}, {{{0, 0.047, 0.086}, {0, 0.04, -0.03}}}, {{headAt(0, 0.03, 0.12), headAt(0, -0.005, -0.04)}}};
const Ends BROWS[] = {{{{0, 0.078, 0.082}, {0, 0.056, -0.04}}}, {{{0, 0.086, 0.075}, {0, 0.066, -0.03}}}, {{{0, 0.08, 0.07}, {0, 0.056, -0.032}}}, {{headAt(0, 0.05, 0.062), headAt(0, -0.045, 0.045)}}};
void lathed(Kit& k, std::string_view channel, const List<V2>& prof, const Vec3& at, const Vec3& d, const Skin& skin, int cols = 20) { lathe(k.sink(channel), prof, facing(at, d).multiply(Mat4().makeRotationX(PI / 2)), skin, {.cols = k.n(cols)}); }
/** A bow: two loops, two ends and the knot, on `q`, across `ahead`, as wide as `w` to each side; the ends hang the way `dn` goes. */
void bow(Kit& k, std::string_view channel, const RingPoint& q, const Vec3& ahead, const Vec3& dn, double w, const Skin& skin) {
  const Vec3 X = Vec3().crossVectors(ahead, q.n).normalize();
  for (const int x : {-1, 1}) {
    blade(k.sink(channel), q.p, X.clone().multiplyScalar(x * w).addScaledVector(ahead, w * 0.16), ahead, {.wide = w * 0.4, .thick = w * 0.13, .shape = [](double f) { return Two(0.28 + 0.72 * sin(PI * min(1, 0.1 + 0.76 * f))); }, .bend = q.n.clone().multiplyScalar(w * 0.16), .n = 9, .skin = skin});
    blade(k.sink(channel), q.p, X.clone().multiplyScalar(x * w * 0.55).addScaledVector(dn, w * 1.15), X, {.wide = w * 0.22, .thick = w * 0.035, .shape = [](double f) { return Two(0.6 + 0.55 * f); }, .sway = [&](double f) { return w * 0.08 * sin(f * 6); }, .n = 7, .skin = skin});
  }
  k.bead(channel, q.p.clone().addScaledVector(q.n, w * 0.03), {w * 0.2, w * 0.2, w * 0.18}, skin);
}

void hood(Kit& k) {
  const Skull o(k);
  const auto& [S, hs, h, H, r] = o;
  const V3 head = k.j("Head");
  const double sn = sin(HANG * DEG), cs = cos(HANG * DEG);
  const Vec3 e = o.eye(1).p;
  const bool horse = S.head == HORSE;
  // cut round the root of the beak or the muzzle, under the cheek and at the nape
  const auto where = [head, sn, cs, size = o.hs, kind = S.head](const Vec3& p, std::string_view part) {
    if (part == "chin" || part == "jaw") return -0.02;
    const double x = abs(p.x) / size, y = (p.y - head[1]) / size, z = (p.z - head[2]) / size, a = z * cs - y * sn, b = y * cs + z * sn;
    if (kind == HORSE) return size * min(0.14 - a, min(b + 0.012 + 0.1 * a, a + 0.045));
    if (kind == EAGLE) return size * min(min(0.101 - z - 0.5 * max(0, 0.034 - y), y - 0.004 + 0.1 * z), min(z + 0.055, x - 0.022 + 3 * max(0, y - 0.022) + 3 * max(0, -z)));
    return size * min((kind == CAT ? 0.105 : 0.115) - z, min(y - 0.016 + 0.08 * z, z + 0.045));
  };
  k.shell("leather", [e, size = o.hs, eye = o.r](const Vec3& p) { return 0.0055 * size + 0.22 * eye * exp(-pow(hypot(abs(p.x) - e.x, p.y - e.y, p.z - e.z) / (1.5 * eye), 2)); }, where, {.even = 3, .hem = "thong", .edge = 0.003 * hs});
  // the panels that stand out before the eyes and do not touch them
  k.sides([&](int s) {
    const Skull::Eye at = o.eye(s);
    const double R = 1.5 * o.r;
    k.bead("panel", at.p, R, o.H, {.rows = 10, .cols = 16});
    hoop(k, "seam", round(facing(at.p.clone().addScaledVector(at.d, 0.72 * o.r), at.d), sqrt(R * R - pow(0.72 * o.r, 2)) * 1.01, 1, 18), 0.0019 * o.hs, o.H, 5);
  });
  const Vec3 up = horse ? Vec3(0, cs, sn) : Vec3(0, 1, -0.12).normalize(), c = horse ? o.at(headAt(0, 0, 0.055)) : v3(h(0, 0.035, 0.03)), ahead = Vec3(0, -up.z, up.y).normalize();
  /** A place over the crown, by degrees ahead of its top. */
  const auto mid = [&](double a) {
    const Vec3 w = up.clone().multiplyScalar(cos(a * DEG)).addScaledVector(ahead, sin(a * DEG));
    return k.flesh.hit(c, w, 0.3).value_or(c.clone().addScaledVector(w, 0.05 * o.hs)).addScaledVector(w, 0.0075 * o.hs).clone();
  };
  k.cord("seam", mapped(Doubles{horse ? 48.0 : 40, 24, 8, -10, -30, -50, -66}, mid), 0.0021 * hs, H, {.cols = 6});
  // the tuft: a brass cup, five feathers in two colours
  const Vec3 top = mid(-4);
  lathed(k, "brass", {{0.012 * hs, -0.004 * hs}, {0.0125 * hs, 0.003 * hs}, {0.0085 * hs, 0.009 * hs}, {0.0105 * hs, 0.017 * hs}, {0.007 * hs, 0.017 * hs}}, top, up, H, 14);
  for (int i = 0; i < 7; i++) {
    const double a = i * 0.898 * TAU, w = i ? 0.46 : 0;
    const Vec3 d = up.clone().add({sin(a) * w, 0, 0}).addScaledVector(ahead, cos(a) * w - 0.12).normalize(), x = abs(d.x) > 0.3 ? ahead : Vec3(1, 0, 0);
    blade(k.sink(i % 2 ? "plume2" : "plume"), top.clone().addScaledVector(up, 0.012 * hs), d.clone().multiplyScalar((i ? 0.078 : 0.1) * hs), x, {.wide = 0.0135 * hs, .thick = 0.0024 * hs, .shape = [](double f) { return Two(pow(sin(PI * min(0.97, 0.1 + 0.84 * f)), 0.7)); }, .bend = d.clone().sub(up).multiplyScalar(0.05 * hs).addScaledVector(up, -0.012 * hs), .n = 8, .skin = H});
  }
  // the braces that draw it shut at the nape
  const About B(k, o, BANDS[S.head]);
  const RingPoint nape = B.at(180, 0.008 * hs);
  k.sides([&](int s) {
    const double size = o.hs;
    const Vec3 a = B.at(180 - 26 * s, 0.0075 * size).p, q = nape.p.clone().add({0.006 * s * size, 0, 0}), end = q.clone().addScaledVector(nape.n, 0.02 * size).add(Vec3(0.014 * s, -0.05, -0.012).multiplyScalar(size));
    k.cord("thong", {a, a.clone().lerp(q, 0.5).addScaledVector(nape.n, 0.003 * size), q, q.clone().lerp(end, 0.5).add(Vec3(0.004 * s, 0.006, -0.008).multiplyScalar(size)), end}, 0.0028 * size, o.H, {.cols = 6});
    k.bead("brass", end, {0.0045 * size, 0.007 * size, 0.0045 * size}, o.H, {.rows = 6, .cols = 8});
  });
  k.bead("thong", nape.p, 0.0065 * hs, H, {.rows = 6, .cols = 8});
}
void laurel(Kit& k) {
  const Skull o(k);
  const double hs = o.hs, last = o.S.head == HORSE ? 112 : 168;
  const About B(k, o, BROWS[o.S.head]);
  constexpr int N = 10;
  k.sides([&](int s) {
    const auto at = [&](double f) { return B.at(s * lerp(last, 13, f), 0.004 * hs); };
    k.cord("stem", filled(11, [&](int i) { return at(double(i) / 10).p; }), [&](double f) { return Girth(lerp(0.0034, 0.0018, f) * hs); }, o.H, {.cols = 6});
    for (int i = 0; i < N; i++) {
      const double f = (i + 0.4) / N, l = (0.041 - 0.008 * f) * hs;
      const RingPoint q = at(f), on = at(min(1.08, f + 0.05)), was = at(f - 0.05);
      const Vec3 go = on.p.clone().sub(was.p).normalize();
      struct Leaf { int j; double w; };
      for (const auto& [j, w] : {Leaf{1, 0.52}, Leaf{-1, 0.52}, Leaf{0, 0.1}}) {
        const Vec3 d = go.clone().addScaledVector(B.n, j * w).addScaledVector(q.n, j ? 0.3 : 0.62).normalize().multiplyScalar(l * (j ? 1 : 0.85)), across = j ? B.n.clone().addScaledVector(go, -j) : B.n;
        blade(k.sink((i + j + 3) % 3 ? "leaf" : "leaf2"), q.p.clone().addScaledVector(B.n, j * 0.002 * hs), d, across, {.wide = 0.0098 * hs, .thick = 0.0022 * hs, .shape = [](double t) { return Two(pow(sin(PI * min(0.985, 0.07 + 0.9 * t)), 0.8)); }, .bend = q.n.clone().multiplyScalar(-0.005 * hs), .n = 7, .skin = o.H});
      }
      if (i % 3 == 1) k.bead("berry", q.p.clone().addScaledVector(q.n, 0.009 * hs).addScaledVector(B.n, 0.007 * hs * (i % 2 ? 1 : -1)), 0.0052 * hs, o.H, {.rows = 6, .cols = 8});
    }
  });
  // (a horse's stops at the cheeks, with the bow on the left one: behind them comes the neck)
  const RingPoint q = B.at(last < 120 ? last + 6 : 180, 0.006 * hs);
  bow(k, "ribbon", q, B.n, B.n.clone().multiplyScalar(-1).addScaledVector(q.n, 0.35), 0.04 * hs, o.H);
}
void goggles(Kit& k) {
  const Skull o(k);
  const double hs = o.hs, r = o.r;
  const Head head = o.S.head;
  const bool front = head == LIONS || head == CAT;
  const Skull::Eye e0 = o.eye(1);
  const double R = min(1.62 * r, front ? e0.p.x * 0.98 : 1), deep = r / pow(max(1, k.b("eyes")), 2.5);
  const About B(k, o, BANDS[head]);
  k.sides([&](int s) {
    const Skull::Eye e = o.eye(s);
    lathed(k, "pad", {{R * 1.02, -0.7 * deep}, {R * 1.1, -0.3 * deep}, {R * 1.12, 0.1 * r}, {R * 0.98, 0.2 * r}}, e.p, e.d, o.H);
    lathed(k, "brass", {{R * 1.0, -0.5 * r}, {R * 1.0, 0.72 * r}, {R * 1.06, 0.78 * r}, {R * 1.06, 1.02 * r}, {R * 0.97, 1.12 * r}, {R * 0.87, 1.02 * r}}, e.p, e.d, o.H);
    lathed(k, "lens", {{R * 0.89, 1.0 * r}, {R * 0.6, 1.24 * r}, {R * 0.3, 1.34 * r}, {0, 1.37 * r}}, e.p, e.d, o.H);
    for (int i = 0; i < 4; i++) k.bead("brass", e.p.clone().add(Vec3(cos((i + 0.5) * TAU / 4) * R * 1.03, sin((i + 0.5) * TAU / 4) * R * 1.03, 0.45 * r).applyMatrix4(facing({0, 0, 0}, e.d))), 0.0026 * hs, o.H, {.rows = 5, .cols = 6});
  });
  // from cup to cup over the root of the beak, and from each round the back of the head
  if (front) {
    const auto cup = [&](int s) { const Skull::Eye e = o.eye(s); return e.p.clone().addScaledVector(e.d, 0.5 * r).add({-s * R * 0.92, r * 0.25, 0}).clone(); };
    k.cord("strap", {cup(-1), e0.p.clone().setX(0).addScaledVector(e0.d.clone().setX(0), 0.62 * r).add({0, r * 0.45, 0}), cup(1)}, Girth(0.0062 * hs, 0.003 * hs), o.H, {.up = {0, 1, 0}});
  } else {
    const Vec3 c = v3(o.h(0, EYES[head][1] - 0.008, EYES[head][2] - 0.004)), up = v3(head == HORSE ? headAt(0, 1, 0) : V3{0, 1, 0.1});
    k.cord("strap", mapped(Doubles{58, 40, 20, 0, -20, -40, -58}, [&](double a) {
      const Vec3 w = up.clone().normalize().multiplyScalar(cos(a * DEG)).add({sin(a * DEG), 0, 0});
      return k.flesh.hit(c, w, 0.3).value_or(c).addScaledVector(w, 0.0045 * hs).clone();
    }), Girth(0.0026 * hs, 0.0085 * hs), o.H, {.up = up});
  }
  const double a0 = front ? 62 : atan2(e0.p.x, 0.045 * hs) / DEG + 26;
  const List<RingPoint> pts = filled(15, [&](int i) { return B.at(lerp(a0, 360 - a0, double(i) / 14), 0.0035 * hs); });
  const List<Vec3> line = mapped(pts, [](const RingPoint& q) { return q.p; }), nor = mapped(pts, [](const RingPoint& q) { return q.n; });
  k.press(line, 0.02 * hs, {.nor = &nor, .band = true});
  const auto from = [&](int s, const Vec3& to) { const Skull::Eye e = o.eye(s); return e.p.clone().addScaledVector(e.d, -0.1 * r).lerp(to, 0.6).clone(); };
  k.cord("strap", listOf<Vec3>(from(1, line[0]), line, from(-1, line[14])), Girth(0.0085 * hs, 0.0026 * hs), o.H, {.up = B.n});
  buckle(k, "brass", {pts[3].p.clone().addScaledVector(pts[3].n, 0.002 * hs), pts[3].n}, 0.02 * hs, B.n, o.H);
}
void scroll(Kit& k) {
  const Skull o(k);
  const double hs = o.hs, m = k.b("muzzle"), R = 0.0125 * hs, l = 0.082 * hs;
  const Skin J = k.on("Jaw");
  const V3 held = o.S.head == EAGLE ? V3{0, 0.022 - 0.0085 * (0.5 + 0.5 * m), 0.068 + 0.036 * m} : o.S.head == HORSE ? headAt(0, -0.0145, 0.12 + 0.095 * (0.4 + 0.6 * m)) : V3{0, -0.011, snout(k.traits) - 0.036};
  const Vec3 jaw = v3(k.j("Jaw")), mid = o.at(held).sub(jaw).applyAxisAngle({1, 0, 0}, GAPE * 0.6 * DEG).add(jaw);
  const auto p = [&](double x, double y = 0, double z = 0) { return Vec3(mid.clone().add({x, y, z})); };
  sweep(k.sink("paper"), filled(13, [&](int i) { return p(lerp(-l, l, double(i) / 12)); }), [&](double f) { return Girth(R * (1 + 0.05 * abs(2 * f - 1))); }, J, {.cols = k.n(12), .caps = true});
  // its end shows how it is rolled: a dark turn, and the inmost roll that has slipped out
  for (const int s : {1, -1}) {
    sweep(k.sink("inside"), {p(s * (l - 0.001)), p(s * (l + 0.0012 * hs))}, R * 0.8, J, {.cols = k.n(10), .caps = true});
    sweep(k.sink("paper"), {p(s * (l - 0.002)), p(s * (l + 0.0045 * hs))}, R * 0.52, J, {.cols = k.n(10), .caps = true});
    sweep(k.sink("inside"), {p(s * l), p(s * (l + 0.0052 * hs))}, R * 0.24, J, {.cols = 7, .caps = true});
  }
  sweep(k.sink("paper"), {p(-l * 0.98, R * 0.72, R * 0.9), p(l * 0.98, R * 0.72, R * 0.9)}, Girth(R * 0.12, R * 0.5), J, {.cols = 6, .caps = true, .up = {0, 0.62, 0.78}});
  const double x = l * 0.66;
  hoop(k, "ribbon", filled(14, [&](int i) { return p(x, cos((double(i) / 14) * TAU) * R * 1.12, sin((double(i) / 14) * TAU) * R * 1.12); }), {0.0058 * hs, 0.0016 * hs}, J, 6, {1, 0, 0});
  k.sides([&](int s) { k.cord("ribbon", {p(x, -R, R * 0.5), p(x + s * 0.004 * hs, -R - 0.024 * hs, R * 0.62), p(x + s * 0.0085 * hs, -R - (s > 0 ? 0.064 : 0.054) * hs, R * 0.4)}, Girth(0.001 * hs, 0.0048 * hs), J, {.up = {0, 0, 1}}); });
  const Vec3 seal = p(x, -R - 0.02 * hs, R * 0.78);
  k.bead("wax", seal, {0.0125 * hs, 0.012 * hs, 0.0034 * hs}, J, {.rows = 7, .cols = 14, .warp = [](Vec3& q) {
    const double a = atan2(q.y, q.x), w = 1 + 0.07 * sin(a * 5 + 1) + 0.04 * sin(a * 3);
    q.x *= w;
    q.y *= w;
  }});
  hoop(k, "wax", round(facing(seal.clone().add({0, 0, 0.003 * hs}), {0, 0, 1}), 0.0078 * hs, 1, 12), 0.0011 * hs, J, 5);
  for (int i = 0; i < 4; i++) {
    const double a = (double(i) / 4) * PI;
    k.cord("wax", mapped(Doubles{-1, 0, 1}, [&](double t) { return seal.clone().add(Vec3(cos(a) * 0.0048 * t, sin(a) * 0.0048 * t, 0.0033).multiplyScalar(hs)).clone(); }), 0.0009 * hs, J, {.cols = 5});
  }
}
void tabard(Kit& k) {
  const Vec3 c0 = v3(k.j("Chest")), n0 = v3(k.j("Neck1")), c(0, lerp(c0.y, n0.y, 0.1) - k.need("girth").r * 0.5, c0.z - 0.01);
  const Fn<Skin(const Vec3&)> sk = [&](const Vec3& p) {
    const Skin b = k.trunkAt(p);
    Skin a = k.on("Chest");
    for (size_t i = 0; i < a.size(); i++) a[i] = static_cast<float>(lerp(a[i], b[i], 0.6));
    return a;
  };
  const auto dir = [](double az, double el) { return Vec3(sin(az * DEG) * cos(el * DEG), sin(el * DEG), cos(az * DEG) * cos(el * DEG)); };
  const auto half = [&](int s) {
    return laid(k, s > 0 ? "field" : "other", 12, 9, [&](double a, double b) { return Sight{c, dir(s * lerp(44, 37, a) * b, lerp(40 - 9 * (1 - b * b), -56 + 15 * b * b, a))}; }, [](double a, double b) { return 0.0095 + 0.0035 * a * max(0, sin(b * 9 + 0.6)); }, 0.0065, {.skin = sk, .hem = "hem", .hemWide = 0.0042, .trunk = true});
  };
  const List<List<RingPoint>> L = half(1), Rr = half(-1);
  const RingPoint m = L[4][0];
  const Vec3 dn = L[6][0].p.clone().sub(L[2][0].p).normalize(), x = Vec3().crossVectors(dn, m.n).normalize(), at = m.p.clone().addScaledVector(m.n, 0.004);
  const Skin S0 = sk(m.p);
  for (int i = 0; i < 8; i++) {
    const double a = (double(i) / 8) * TAU;
    const Vec3 d = dn.clone().multiplyScalar(cos(a)).addScaledVector(x, sin(a));
    blade(k.sink("star"), at, d.clone().multiplyScalar(i % 2 ? 0.027 : 0.046), Vec3().crossVectors(d, m.n), {.wide = i % 2 ? 0.007 : 0.0105, .thick = 0.0045, .shape = [](double f) { return Two(pow(1 - f, 0.85)); }, .bend = m.n.clone().multiplyScalar(-0.004), .n = 5, .skin = S0});
  }
  ball(k.sink("star"), facing(at, m.n, {0.0125, 0.0125, 0.0085}), S0, {.rows = 6, .cols = 12});
  hoop(k, "hem", round(facing(at, m.n), 0.0135, 1, 14), 0.0018, S0, 5);
  // the fringe
  for (const List<RingPoint>* row : {&L[12], &Rr[12]}) for (int j = 0; j < 9; j++) for (const double t : {0.12, 0.62}) {
    const RingPoint& q = (*row)[j];
    const Vec3 p = q.p.clone().lerp((*row)[j + 1].p, t), n = q.n, d = Vec3(0, -1, 0).addScaledVector(n, 0.12 + n.y * 1).normalize();
    const double l = 0.026 + 0.005 * hash(j * 3 + t * 7);
    k.cord("hem", {p.clone().addScaledVector(n, -0.002), p.clone().addScaledVector(d, l * 0.5).addScaledVector(n, 0.001), p.clone().addScaledVector(d, l)}, [](double f) { return Girth(lerp(0.0042, 0.0026, f)); }, sk(p), {.cols = 5});
  }
  slung(k, "leather", "brass", c, {L[1][8], Rr[1][8]}, sk, -30);
}
void jesses(Kit& k) {
  k.sides([&](int s, const Str& side) {
    const Vec3 a = v3(k.j(side + "Hand")), b = v3(k.j(side + "Paw")), d = b.clone().sub(a).normalize(), c = a.clone().lerp(b, 0.36);
    const Skin skin = k.on(side + "Hand");
    const auto stiff = [&](const Vec3&) { return skin; };
    constexpr double w = 0.032, R = 0.0145;
    const List<RingPoint> q = k.strap("leather", c, d, {.wide = w, .thick = 0.0058, .off = 0.001, .limbs = true, .skin = stiff});
    for (const int e : {-1, 1}) k.strap("edge", c.clone().addScaledVector(d, (e * w) / 2), d, {.wide = 0.0052, .thick = 0.0082, .off = 0.001, .limbs = true, .round = true, .skin = stiff});
    /** The place of the strap that looks that way. */
    const auto near = [&](const Vec3& way) -> const RingPoint& { return *std::max_element(q.begin(), q.end(), [&](const RingPoint& u, const RingPoint& v) { return u.n.dot(way) < v.n.dot(way); }); };
    const RingPoint out = near({double(s), 0, 0.35}), back = near({0.25 * s, 0, -1});
    for (const double t : {-0.3, 0.3}) stud(k, "bell", {near({-0.2 * s, 0, 1}).p.clone().addScaledVector(d, t * w), {-0.2 * s, 0, 1}}, 0.0042, skin);
    // the bell on its loop, a slit across its lower half
    const Vec3 e = out.p.clone().addScaledVector(out.n, R * 0.85).add({0, -R * 1.05, 0});
    hoop(k, "edge", round(facing(e.clone().add({0, R * 1.05, 0}), {0.1, 0, 1}), R * 0.42, 1, 10), R * 0.13, skin, 5);
    k.bead("bell", e, R, skin, {.rows = 9, .cols = 14});
    hoop(k, "bell", round(facing(e, {0, 1, 0}), R * 1.03, 1, 16), R * 0.09, skin, 5);
    box(k.sink("slit"), facing(e, out.n).multiply(Mat4().makeTranslation(0, -R * 0.45, R * 0.8)), {R * 0.95, R * 0.13, R * 0.26}, skin);
    for (const int x : {-1, 1}) k.bead("slit", Vec3(x * R * 0.47, -R * 0.45, R * 0.84).applyMatrix4(facing(e, out.n)), R * 0.14, skin, {.rows = 5, .cols = 6});
    for (const int x : {-1, 1}) blade(k.sink("leather"), back.p.clone().add({x * 0.007, 0, 0}), {x * 0.012, x > 0 ? -0.075 : -0.062, -0.022}, {1, 0, 0}, {.wide = 0.0056, .thick = 0.0018, .shape = [](double t) { return Two(t > 0.86 ? sqrt(max(0.02, 1 - pow((t - 0.86) / 0.15, 2))) : 1); }, .bend = {0, 0, -0.012}, .n = 7, .skin = skin});
  });
}
void tailRibbon(Kit& k) {
  const Str kind = k.opt("tail");
  const bool hairy = kind == "horse", fan = kind == "train" || kind == "fan";
  const TailPlace q = tailAt(k, fan ? 0.04 : hairy ? 0.36 : kind == "plain" ? 0.72 : 0.62, 20);
  const double R = hairy ? 0.064 : q.r + 0.004, w = hairy ? 0.085 : fan ? 0.085 : 0.066;
  Vec3 up(0, -q.d.z, q.d.y);
  if (up.y < 0 && !hairy) up.negate();
  hoop(k, "ribbon", filled(18, [&](int i) { const double a = (double(i) / 18) * TAU; return q.p.clone().add({sin(a) * R, 0, 0}).addScaledVector(up, cos(a) * R).clone(); }), {hairy ? 0.016 : 0.0125, 0.0035}, q.skin, 6, q.d);
  const RingPoint e{q.p.clone().addScaledVector(up, (fan ? R + 0.03 : R) + 0.006), up};
  bow(k, "ribbon", e, q.d.clone().multiplyScalar(-1), q.d.clone().addScaledVector(up, -0.3), w, q.skin);
  gem(k, {e.p.clone().addScaledVector(up, w * 0.16), up}, w * 0.15, q.skin, {.set = "gold", .stone = "gold"});
}
List<WearDef> gear() {
  return {
    {.id = "griffin-hood", .label = "Falconer's hood", .about = "Stitched leather over the eyes, a tuft of feathers on top: under it even a griffin keeps still.", .slot = "head",
     .channels = {{"leather", {.kind = "leather", .color = "#7c2f2a"}}, {"panel", {.kind = "leather", .color = "#2f5a4a"}}, {"seam", {.kind = "cloth", .color = "#e2c27a"}}, {"thong", HIDE}, {"plume", {.kind = "cloth", .color = "#f0e6cf"}}, {"plume2", {.kind = "cloth", .color = "#d8542f"}}, {"brass", BRASS}}, .for_ = {"griffin"}, .build = hood},
    {.id = "griffin-laurel", .label = "Laurel wreath", .about = "Two branches with their berries, tied at the back with a ribbon, for the winner of whatever it was.", .slot = "head",
     .channels = {{"leaf", {.kind = "leather", .color = "#5d8a36"}}, {"leaf2", {.kind = "leather", .color = "#86ab4b"}}, {"stem", {.kind = "leather", .color = "#5b4326"}}, {"berry", {.kind = "plastic", .color = "#8e2436"}}, {"ribbon", {.kind = "cloth", .color = "#c8322f"}}}, .for_ = {"griffin"}, .build = laurel},
    {.id = "griffin-goggles", .label = "Flying goggles", .about = "Amber glass in brass, padded with leather. At that speed even an eagle’s eye waters.", .slot = "face",
     .channels = {{"pad", HIDE}, {"brass", BRASS}, {"lens", {.kind = "glass", .color = "#f0a63a", .opacity = 0.26}}, {"strap", {.kind = "leather", .color = "#3c2a20"}}}, .for_ = {"griffin"}, .build = goggles},
    {.id = "griffin-scroll", .label = "Sealed scroll", .about = "A letter that is not to get lost, carried crosswise in the beak, with a seal on a ribbon.", .slot = "face",
     .channels = {{"paper", {.kind = "cloth", .color = "#efe2bf"}}, {"inside", {.kind = "cloth", .color = "#b79a66"}}, {"ribbon", {.kind = "cloth", .color = "#a8242c"}}, {"wax", {.kind = "plastic", .color = "#b3202c"}}}, .for_ = {"griffin"}, .build = scroll},
    {.id = "griffin-tabard", .label = "Tabard with a star", .about = "A breast cloth parted in two colours, a gold star on the seam, and a fringe that has been in the rain.", .slot = "body",
     .channels = {{"field", {.kind = "cloth", .color = "#b3262e"}}, {"other", {.kind = "cloth", .color = "#f0e4c4"}}, {"hem", {.kind = "cloth", .color = "#d9a93a"}}, {"star", BRASS}, {"leather", HIDE}, {"brass", BRASS}}, .for_ = {"griffin"}, .build = tabard},
    {.id = "griffin-jesses", .label = "Jesses with bells", .about = "Soft leather round each foreleg, a bell on it, two straps to hold it by, if somebody dares.", .slot = "feet",
     .channels = {{"leather", {.kind = "leather", .color = "#8a4a2a"}}, {"edge", {.kind = "leather", .color = "#4a2817"}}, {"bell", BRASS}, {"slit", {.kind = "plastic", .color = "#3a2a12"}}}, .for_ = {"griffin"}, .build = jesses},
    {.id = "griffin-tailribbon", .label = "Bow on the tail", .about = "A broad silk bow with a gold clasp, tied by a child who was very quick, and quite brave.", .slot = "tail",
     .channels = {{"ribbon", {.kind = "cloth", .color = "#3f6fb5"}}, {"gold", BRASS}}, .for_ = {"griffin"}, .build = tailRibbon},
  };
}

SpeciesDef griffin() {
  return {
    .id = "griffin",
    .label = "Griffin",
    .about = "Eagle before and lion behind: king of the birds and of the beasts at once, and proud of both.",
    .group = "tales",
    .plan = "quadruped",
    .scale = 2.4,
    .sliders = {
      {"legs", {"Legs", 0.65, 1.35}},
      {"trunk", {"Body length", 0.75, 1.3}},
      {"girth", {"Girth", 0.75, 1.35}},
      {"neck", {"Neck length", 0.6, 1.7}},
      {"tail", {"Tail length", 0.5, 1.3}},
      {"head", {"Head", 0.8, 1.7}},
      {"muzzle", {"Beak or muzzle", 0.6, 1.35}},
      {"eyes", {"Eyes", 0.8, 1.6}},
      {"ears", {"Ears", 0, 1.6}},
      {"wings", {"Wings", 0.5, 1.3}},
      {"ruff", {"Ruff or mane", 0, 1.6}},
      {"claws", {"Feet", 0.75, 1.4}},
    },
    .options = {
      {"head", {"Head", {"eagle", "lion", "cat", "horse"}}},
      {"fore", {"Forefeet", {"talons", "paws", "hooves"}}},
      {"hind", {"Hind feet", {"paws", "hooves"}}},
      {"ears", {"Ears", {"tufts", "pointed", "round", "none"}}},
      {"crest", {"Crest", {"none", "nape", "plumes"}}},
      {"mane", {"Mane", {"none", "mane", "crest"}}},
      {"tail", {"Tail", {"tuft", "horse", "train", "fan", "plain"}}},
    },
    .patterns = {"plain", "barred", "spotted", "dappled", "tabby", "pied"},
    .colors = {
      {"coat", "#c88d42"}, {"back", "#96602c"}, {"belly", "#ecd2a0"}, {"mark", "#5e3a1f"}, {"hood", "#efc36a"}, {"plume", "#b06f2c"}, {"tip", "#f3d592"}, {"wing", "#8a5527"}, {"quill", "#4b2f1e"}, {"under", "#dfc194"},
      {"beak", "#e9ac2f"}, {"beakTip", "#3b2f2c"}, {"legs", "#e6ae3a"}, {"claw", "#2b2321"}, {"hoof", "#4d3c31"}, {"socks", "#f3ead8"}, {"tuft", "#6d3f1f"}, {"mane", "#7a4520"}, {"crest", "#d99f3f"}, {"eyes", "#f4a41c"},
      {"nose", "#3c2b27"}, {"mouth", "#a8484f"}, {"tongue", "#d9767a"}, {"line", "#2c1b10"}, {"eyeA", "#1c3f8f"}, {"eyeB", "#1fa39a"},
    },
    .breeds = {
      {"golden", {
        .label = "Golden griffin", .about = "The one on the shields: gold on the neck, bronze on the wing, and a temper to match.",
      }},
      {"white", {
        .label = "White griffin", .about = "Pale as the snow line it lives on, long in the leg, with a crest it lays back when it is cross.", .body = {{"legs", 1.1}, {"neck", 1.15}, {"head", 0.94}, {"girth", 0.92}, {"wings", 1.08}, {"ruff", 1.15}}, .options = {{"crest", "nape"}, {"ears", "none"}}, .pattern = "plain",
        .colors = {
          {"coat", "#e8e4da"}, {"back", "#c9c6c0"}, {"belly", "#fbf8f0"}, {"mark", "#8f959c"}, {"hood", "#fdfbf4"}, {"plume", "#e3e6e8"}, {"tip", "#ffffff"}, {"wing", "#cfd8df"}, {"quill", "#6b7b8c"}, {"under", "#f3f3ef"},
          {"beak", "#e2b45a"}, {"beakTip", "#4c5157"}, {"legs", "#d9b36a"}, {"claw", "#3a3f46"}, {"tuft", "#a9b3bc"}, {"crest", "#b9c7d2"}, {"eyes", "#4aa3d8"}, {"line", "#3f4a55"},
        },
      }},
      {"dark", {
        .label = "Dark griffin", .about = "Barred like a thundercloud, thick in the neck, and seldom seen by daylight.", .size = 1.1, .body = {{"girth", 1.15}, {"neck", 0.85}, {"muzzle", 1.15}, {"claws", 1.15}, {"ruff", 1.35}, {"ears", 1.3}, {"head", 1.06}, {"legs", 0.94}}, .pattern = "barred",
        .colors = {
          {"coat", "#4a4148"}, {"back", "#2b262d"}, {"belly", "#7d6f70"}, {"mark", "#1b181e"}, {"hood", "#5a4f58"}, {"plume", "#39323a"}, {"tip", "#a8949a"}, {"wing", "#4a414d"}, {"quill", "#1d1a21"}, {"under", "#77696c"},
          {"beak", "#8a7a5c"}, {"beakTip", "#1c191d"}, {"legs", "#9a8658"}, {"claw", "#131115"}, {"tuft", "#1a171c"}, {"crest", "#2b262d"}, {"eyes", "#f0622a"}, {"line", "#0e0c10"},
        },
      }},
      {"hippogriff", {
        .label = "Hippogriff", .about = "An eagle that ends in a horse: it kicks at one end and bites at the other.", .body = {{"legs", 1.18}, {"neck", 1.3}, {"trunk", 1.06}, {"girth", 0.95}, {"ears", 0.9}, {"head", 0.96}}, .options = {{"hind", "hooves"}, {"tail", "horse"}, {"ears", "none"}, {"crest", "nape"}}, .pattern = "dappled",
        .colors = {
          {"coat", "#8d8f98"}, {"back", "#5d616c"}, {"belly", "#d9dade"}, {"mark", "#474b56"}, {"hood", "#e6e4de"}, {"plume", "#9ea3ad"}, {"tip", "#f1efe9"}, {"wing", "#737986"}, {"quill", "#3b404c"}, {"under", "#d3d4d6"},
          {"beak", "#d99a35"}, {"beakTip", "#3a3533"}, {"legs", "#d8a23c"}, {"hoof", "#3c3532"}, {"socks", "#e9e7e2"}, {"mane", "#2f323b"}, {"tuft", "#2f323b"}, {"crest", "#6b707c"}, {"eyes", "#e8902a"}, {"line", "#22252d"},
        },
        .manner = {.tail = 0},
      }},
      {"lion", {
        .label = "Winged lion", .about = "All lion and a pair of wings: it sits on columns, and gets up when nobody looks.", .size = 1.05, .body = {{"girth", 1.08}, {"ruff", 1.1}, {"legs", 0.98}, {"neck", 0.85}, {"head", 1.16}}, .options = {{"head", "lion"}, {"fore", "paws"}, {"ears", "round"}, {"mane", "mane"}}, .pattern = "plain",
        .colors = {
          {"coat", "#d9a45c"}, {"back", "#b57c3c"}, {"belly", "#f3dfb6"}, {"mark", "#8a5a2c"}, {"hood", "#d9a45c"}, {"plume", "#d9a45c"}, {"tip", "#f7ecd2"}, {"wing", "#d8c2a0"}, {"quill", "#8b6a4c"}, {"under", "#f2e6cf"},
          {"tuft", "#5a2f1a"}, {"mane", "#8f4a20"}, {"eyes", "#d8902a"}, {"line", "#33200f"},
        },
        .clips = lions(),
      }},
      {"horse", {
        .label = "Winged horse", .about = "White, light on its feet and fond of clouds; springs are said to rise where it stamps.", .body = {{"legs", 1.26}, {"neck", 1.5}, {"trunk", 1.08}, {"girth", 0.92}, {"head", 1.1}, {"muzzle", 1.15}, {"wings", 1.12}, {"tail", 1.1}}, .options = {{"head", "horse"}, {"fore", "hooves"}, {"hind", "hooves"}, {"ears", "pointed"}, {"mane", "crest"}, {"tail", "horse"}}, .pattern = "plain",
        .colors = {
          {"coat", "#f0ebe2"}, {"back", "#ddd5ca"}, {"belly", "#fbf8f2"}, {"mark", "#b7aea4"}, {"hood", "#f0ebe2"}, {"plume", "#f0ebe2"}, {"tip", "#ffffff"}, {"wing", "#dfe4ea"}, {"quill", "#93a3b8"}, {"under", "#f7f7f5"},
          {"hoof", "#a08a6c"}, {"socks", "#fffdf8"}, {"mane", "#c9b896"}, {"tuft", "#c9b896"}, {"eyes", "#3e6d9e"}, {"nose", "#a58f8c"}, {"line", "#4d4a50"},
        },
        .manner = {.graze = 24}, .clips = horses(),
      }},
      {"sphinx", {
        .label = "Winged cat", .about = "Slender, sand-coloured, with painted eyes; it lies before doors and asks riddles with its tail.", .size = 0.85, .body = {{"girth", 0.8}, {"legs", 1.08}, {"neck", 0.85}, {"head", 1.04}, {"ears", 1.1}, {"tail", 1.1}, {"wings", 0.95}, {"claws", 0.88}, {"ruff", 0}}, .options = {{"head", "cat"}, {"fore", "paws"}, {"ears", "pointed"}, {"tail", "plain"}}, .pattern = "tabby",
        .colors = {
          {"coat", "#dcb27a"}, {"back", "#bd8a4e"}, {"belly", "#f6e6c6"}, {"mark", "#5a3a2a"}, {"hood", "#dcb27a"}, {"plume", "#dcb27a"}, {"tip", "#f0c85a"}, {"wing", "#2f7f8c"}, {"quill", "#1f3f66"}, {"under", "#e9cf9a"},
          {"tuft", "#5a3a2a"}, {"mane", "#5a3a2a"}, {"eyes", "#5cb85a"}, {"nose", "#7a4a40"}, {"line", "#33211a"},
        },
        .clips = cats(),
      }},
      {"peacock", {
        .label = "Peacock griffin", .about = "Kept for show in the gardens of the east; it knows, and drags a hundred eyes behind it.", .body = {{"neck", 1.35}, {"girth", 0.92}, {"ears", 0.8}, {"wings", 0.95}, {"tail", 1}, {"head", 0.86}, {"muzzle", 0.85}}, .options = {{"crest", "plumes"}, {"ears", "none"}, {"tail", "train"}}, .pattern = "plain",
        .colors = {
          {"coat", "#c79a5c"}, {"back", "#94683a"}, {"belly", "#ecd6ac"}, {"mark", "#143a4a"}, {"hood", "#1f5fb8"}, {"plume", "#157a86"}, {"tip", "#3fc0a4"}, {"wing", "#2f8a5e"}, {"quill", "#6a4a2a"}, {"under", "#cfa968"},
          {"beak", "#c9bfa8"}, {"beakTip", "#4a4540"}, {"legs", "#b8a68a"}, {"tuft", "#1f5fb8"}, {"crest", "#2a7fd0"}, {"eyes", "#c8782a"}, {"line", "#10242e"}, {"eyeA", "#1b2f86"}, {"eyeB", "#22b0b0"},
        },
        .clips = peacocks(),
      }},
      {"chick", {
        .label = "Griffin chick", .about = "Down, feet and appetite: half of it wants to pounce, the other half falls out of the nest.", .size = 0.24, .body = {{"legs", 0.7}, {"trunk", 0.8}, {"girth", 1.18}, {"neck", 0.62}, {"head", 1.62}, {"muzzle", 0.78}, {"eyes", 1.42}, {"ears", 0.7}, {"wings", 0.55}, {"tail", 0.6}, {"ruff", 0.9}, {"claws", 1.28}}, .pattern = "spotted",
        .colors = {
          {"coat", "#e6c48c"}, {"back", "#c79a5c"}, {"belly", "#f8ebcb"}, {"mark", "#a8743c"}, {"hood", "#f7e6bd"}, {"plume", "#ecd09a"}, {"tip", "#fdf5df"}, {"wing", "#c89a60"}, {"quill", "#8a623a"}, {"under", "#f3e2bd"},
          {"beak", "#f0b54a"}, {"beakTip", "#6a5a4c"}, {"legs", "#f0b750"}, {"claw", "#5a4a40"}, {"tuft", "#b07a40"}, {"eyes", "#d8862a"}, {"line", "#4a3420"},
        },
        .manner = {.low = true, .tempo = 1.15}, .clips = chicks(),
      }},
    },
    .skeleton = skeleton,
    .jawOpen = GAPE,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = {
      {"cere", {.kind = "leather", .color = "beak"}}, {"beak", {.kind = "leather", .color = "beak"}}, {"beakTip", {.kind = "leather", .color = "beakTip"}}, {"mouth", {.kind = "skin", .color = "mouth"}}, {"tongue", {.kind = "skin", .color = "tongue"}},
      {"nostril", {.kind = "rubber", .color = "#2b211c"}}, {"talon", {.kind = "leather", .color = "claw"}}, {"claw", {.kind = "leather", .color = "claw"}}, {"hoof", {.kind = "leather", .color = "hoof"}}, {"nose", {.kind = "leather", .color = "nose"}},
      {"whisker", {.kind = "plastic", .color = "#f4efe6", .ink = false}},
    },
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] - 0.03 && y > k.j("Head")[1] - 0.06 ? 1.8 : 1; },
    .manner = {.tail = 0, .wag = 7, .wagRate = 0.35, .graze = 46, .bow = 0.6},
    .gaits = {{"walk", {.curl = 28, .tip = 12}}, {"trot", {.curl = 34, .tip = 13}}, {"canter", {.curl = 34, .tip = 14}}, {"gallop", {.curl = 38, .tip = 16}}, {"slink", {.curl = 30, .tip = 11}}, {"stalk", {.curl = 22, .tip = 8}}},
    .clips = clips(),
    .wear = gear(),
  };
}

}  // namespace
}  // namespace fx::animals

void fx::bring_animals_species_griffin() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::griffin());
}
