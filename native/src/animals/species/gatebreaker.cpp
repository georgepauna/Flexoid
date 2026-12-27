#include "../../core/builder.h"
#include "../canids.h"
#include "../clips/fight.h"
#include "../clips/quadruped.h"
#include "../gait.h"
#include "../kit.h"
#include "../paint.h"

/**
 * A monster as large as a hut, that a whole company of people can stand round: a wall of a chest on four pillars, a brow like
 * an anvil with a horn at each end of it, and slabs of stone grown out of its back. How the fight stands is to be seen from
 * across a hall: a horn and a slab are gone once it is hurt, the other horn and more of the slabs once it is badly hurt, and
 * what was under them is raw.
 */
namespace fx::animals {

namespace {

using namespace canids;
using namespace quadruped_clips;
using A = ClipContext;

/** The bones of a grown one, 80 cm at the withers as they are modelled here: high in front, falling away behind, the head hung low before the chest. */
constexpr YZ HEAD{0.555, 0.5};
const QuadJoints& JOINTS() {
  static const QuadJoints q{
    .body = {0.62, 0}, .loin = {0.6, -0.17}, .hips = {0.55, -0.33}, .chest = {0.61, 0.17},
    .neck = {{0.625, 0.305}, {0.61, 0.375}, {0.585, 0.44}}, .head = HEAD, .jaw = {HEAD[0] - 0.045, HEAD[1] + 0.04},
    .tail = {{0.575, -0.475}, {0.51, -0.545}, {0.425, -0.58}, {0.335, -0.59}, {0.25, -0.585}},
    .fore = {.x = 0.17, .foot = 0.172, .blade = {0.7, 0.225}, .shoulder = {0.505, 0.325}, .elbow = {0.355, 0.24}, .wrist = {0.165, 0.262}, .ball = {0.04, 0.285}},
    .hind = {.x = 0.128, .foot = 0.132, .hip = {0.475, -0.33}, .knee = {0.31, -0.24}, .hock = {0.16, -0.35}, .ball = {0.04, -0.312}},
    .eye = {0.09, HEAD[0] + 0.012, HEAD[1] + 0.105}, .ear = {{0.1, HEAD[0] + 0.02, HEAD[1] + 0.0}, {0.15, HEAD[0] + 0.01, HEAD[1] - 0.025}, {0.2, HEAD[0] - 0.01, HEAD[1] - 0.05}},
  };
  return q;
}
double headOf(const Traits& t) { return 1.32 * t.body["head"] * (1 + 0.12 * t.toon); }
struct Placed { double hs; QuadJoints j; };
const Placed& placed(const Traits& t) {
  return t.kept.get<Placed>([&] {
    const auto& b = t.body;
    return Placed{headOf(t), shaped(JOINTS(), {.legs = b["legs"], .trunk = b["trunk"], .neck = b["neck"], .tail = b["tail"], .head = headOf(t), .wide = 0.6 + 0.4 * b["bulk"]})};
  });
}
/** Where the lips part, in the head's units: height and how far ahead. */
constexpr YZ LIP[2] = {{-0.052, 0.1}, {-0.06, 0.232}};

/** The slabs of its back, in pairs: the bone under each, how far along (from the hips, 0, to the withers, 1) and round (degrees from the top) it stands, how long, how wide and how thick it is, how far it leans back, and `left`, how long the one on its left is beside that: a pair that matched would look like ears from the front. */
struct Slab { const char* bone; double at, round, len, wide, thick, lean, left; };
constexpr Slab SLABS[] = {
  {"Chest", 0.99, 24, 0.25, 0.13, 0.05, 0.55, 0.56},
  {"Body", 0.62, 27, 0.215, 0.118, 0.045, 0.7, 1.24},
  {"Hips", 0.24, 25, 0.15, 0.094, 0.038, 0.85, 0.78},
};
/** Along its back at the height of the hips' bones: how far ahead a slab stands. */
double along(const QuadJoints& j, double f) { return lerp(j.hips[1], j.fore.blade[1] - 0.01, f); }
/** Where on the hide a slab is rooted, and which way is out. */
struct Root { Vec3 p, n; };
Root rooted(Kit& k, int i, int s) {
  const Slab& q = SLABS[i];
  const QuadJoints& j = placed(k.traits).j;
  const double z = along(j, q.at), a = (q.round * s * PI) / 180, y = lerp(j.hips[0], j.chest[0], q.at) - 0.03;
  const Vec3 n(sin(a), cos(a), 0);
  const Opt<Vec3> p = k.flesh.hit({0, y, z}, {n.x, n.y, 0}, 0.6);
  return {p ? *p : Vec3(0, y + 0.2, z).addScaledVector(n, 0.02), n};
}
/** A slab: broad and flat, broken off square at the top, with a step where a piece has come away; no two are alike. Under it, on the bone of the back, what is left when it has gone: the raw place it grew from, and splinters of it. */
void slab(Kit& k, int i, int s, const Str& side) {
  const double big = k.b("slabs");
  const Slab& q = SLABS[i];
  const auto [p, n] = rooted(k, i, s);
  const int no = i * 2 + (s > 0 ? 0 : 1);
  const auto own = [no](double m) { return hash(no * 3.7 + m + 5.1); };
  const double len = q.len * (0.12 + 0.88 * big) * (0.86 + 0.28 * own(1)) * (s > 0 ? q.left : 1), wide = q.wide * (0.45 + 0.55 * big) * (0.9 + 0.2 * own(2)), thick = q.thick * (0.7 + 0.3 * big), step = 0.5 + 0.2 * own(4);
  const Vec3 dir = Vec3(n.x * 0.75, n.y, -q.lean * (0.8 + 0.4 * own(3))).normalize(), across(n.y, -n.x, 0), from = Vec3(p).addScaledVector(dir, -0.05);
  List<Vec3> line;
  for (int m = 0; m < 8; m++) { const double f = m / 7.0; line.push_back(Vec3(from).addScaledVector(dir, f * (len + 0.05)).addScaledVector(across, 0.02 * wide * wave(f * 1.3 + own(5)))); }
  const Skin off = k.on(side + "Slab" + std::to_string(i + 1));
  sweep(k.sink("slab"), line, [&](double f) { const double w = wide * (0.9 + 0.16 * sin(PI * min(1, f * 1.4)) - 0.34 * f * f) * (f > step ? 0.84 : 1); return Girth(w, thick * (1.05 - 0.5 * f)); }, off, {.cols = 9, .caps = true, .up = across});
  if (big < 0.3) return;
  const Skin skin = k.on(q.bone);
  k.bead("core", Vec3(p).addScaledVector(dir, -0.012), {wide * 0.74, 0.022, thick * 0.78}, skin, {.rows = 6, .cols = 12, .turn = {0, 0, -q.round * s}});
  for (int m = 0; m < 4; m++) {
    const double x = (m - 1.5) * 0.4 * wide, l = 0.022 + 0.026 * own(6 + m);
    const Vec3 a = Vec3(p).addScaledVector(across, x);
    k.spike("slab", {Vec3(a).addScaledVector(dir, -0.03), Vec3(a).addScaledVector(dir, l * 0.5), Vec3(a).addScaledVector(dir, l).addScaledVector(across, 0.008 * (own(10 + m) - 0.5))}, 0.017 * (0.7 + 0.6 * own(14 + m)), skin, {.tip = 0.3, .cols = 5, .flat = 0.8, .steps = 3});
  }
}

/** A horn, the left one by the head's own measures: out from the end of the brow, down a little, and forward and up to its point. */
List<V3> hornWay(double far) {
  List<V3> way{{0.07, 0.052, 0.052}, {0.155, 0.058, 0.05}, {0.235, 0.034, 0.088}, {0.275, 0.036, 0.175}, {0.268, 0.084, 0.255}};
  for (size_t i = 1; i < way.size(); i++) way[i] = {0.07 + (way[i][0] - 0.07) * far, 0.052 + (way[i][1] - 0.052) * far, 0.052 + (way[i][2] - 0.052) * far};
  return way;
}

/** A foot like a drum: broad, flat and hard. */
void foot(Flesh& f, const V3& at, const char* bone, double r) {
  f.tube({.part = "foot", .bones = {bone}, .keys = {{{at[0], 0.062, at[2] + 0.002}, {r * 0.92, r * 0.98}}, {{at[0], 0.3 * r + 0.002, at[2] + 0.006}, {r, r * 1.08}}}, .k = 0.02, .side = {1, 0, 0}, .cap = 0.35, .straight = true});
}

const Named<Gait>& GOING() {
  static const Named<Gait> all{
    {"walk", {.time = 1.5, .stride = 1.5, .down = 0.66, .beats = {{"HL", 0}, {"FL", 0.22}, {"HR", 0.5}, {"FR", 0.72}}, .lift = {0.13, 0.1}, .flex = {50, 20}, .curl = 40, .tip = 20, .bob = {.much = 0.018, .times = 2, .at = 0.1}, .sway = 0.045, .roll = 3, .bend = 5, .nod = {.much = 4, .times = 2, .at = 0.05}}},
    {"trot", {.time = 0.86, .stride = 2.1, .down = 0.46, .lift = {0.2, 0.17}, .flex = {62, 28}, .curl = 52, .tip = 26, .carry = -0.02, .bob = {.much = 0.03, .times = 2, .at = 0.46}, .sway = 0.02, .roll = 2.2, .bend = 2.5, .nod = {.much = 2.4, .times = 2, .at = 0.4}}},
    {"canter", {.time = 0.72, .stride = 2.75, .down = 0.39, .lift = {0.24, 0.2}, .flex = {70, 32}, .curl = 54, .tip = 30, .carry = -0.03, .bob = {.much = 0.05, .times = 1, .at = 0.95}, .pitch = {.much = 5, .at = 0.05}, .arch = {.much = 4, .at = 0}, .nod = {.much = 5, .times = 1, .at = 0.6}}},
    // (its back is stone: it rocks, and hardly bends)
    {"gallop", {.time = 0.58, .stride = 3.5, .down = 0.28, .lift = {0.31, 0.26}, .ahead = {0.06, 0.08}, .flex = {72, 38}, .curl = 58, .tip = 34, .carry = -0.045, .bob = {.much = 0.055, .times = 1, .at = 0.88}, .pitch = {.much = 6, .at = 0.14}, .arch = {.much = 7, .at = 0.93}, .nod = {.much = 6, .times = 1, .at = 0.66}}},
  };
  return all;
}

/** Down on the knees of its forelegs with the haunches still up, `k` of the way. */
void kneel(APose& p, double k) {
  p.y -= 0.1 * k;
  p.up -= 17 * k;
  p.shift("F", {.out = 0.05 * k, .ahead = 0.1 * k});
  p.shift("H", {.out = 0.07 * k, .ahead = 0.05 * k});
  for (const char* id : {"FL", "FR"}) p.leg(id, {.lay = 0.94 * k});
}

/** Over on its side, `k` of the way: it is as broad as it is high, and what is left of its slabs keeps it off its back. */
void fallen(APose& p, double k) {
  if (k <= 0) return;
  down(p, k);
  p.sink -= 0.075 * ramp(k, 0.1, 0.8);
}

Skel skeleton(const Traits& t) {
  const auto& [hs, j] = placed(t);
  Skel s = quadruped(j);
  const double wide = 0.6 + 0.4 * t.body["bulk"];
  for (const auto& [side, g] : {std::pair{Str("Left"), 1}, std::pair{Str("Right"), -1}}) {
    s.bone(side + "Horn", "Head", {0.075 * hs * g, j.head[0] + 0.052 * hs, j.head[1] + 0.052 * hs});
    for (int i = 0; i < 3; i++) s.bone(side + "Slab" + std::to_string(i + 1), SLABS[i].bone, {0.08 * wide * g, lerp(j.hips[0], j.chest[0], SLABS[i].at) + 0.15, along(j, SLABS[i].at)});
  }
  return s;
}

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const double w = k.b("bulk"), fur = k.b("fur"), hs = headOf(k.traits), fat = 0.006 * fur;
  const auto h = k.local("Head", hs);
  f.cell = 0.0142;
  const V3 body = k.j("Body"), loin = k.j("Loin"), hip = k.j("Hips"), chest = k.j("Chest"), arm = k.j("LeftUpperArm"), n[] = {k.j("Neck1"), k.j("Neck2"), k.j("Neck3")};
  const double by = body[1], bz = body[2], ly = loin[1], lz = loin[2], hy = hip[1], hz = hip[2], cy = chest[1], cz = chest[2], sx = arm[0], sy = arm[1], sz = arm[2];
  // a barrel hung between the shoulders, that rises to a hump over them and falls away to the haunches
  f.tube({.part = "trunk", .bones = {"Hips", "Loin", "Body", "Chest"}, .keys = {
    {.p = {0, hy - 0.02, hz - 0.13}, .r = {0.1 * w, 0.1, 0.1}},
    {.p = {0, hy - 0.03, hz - 0.03}, .r = {0.155 * w + fat, 0.145 + fat, 0.15}},
    {.p = {0, ly - 0.05, lz}, .r = {0.186 * w + fat, 0.165 + fat, 0.186 * lerp(1, w, 0.6)}},
    {.p = {0, by - 0.065, bz + 0.02}, .r = {0.218 * w + fat, 0.195 + fat, 0.215 * lerp(1, w, 0.6)}},
    {.p = {0, cy - 0.04, cz + 0.05}, .r = {0.236 * w + fat, 0.245 + fat, 0.232 * lerp(1, w, 0.6)}},
    {.p = {0, cy - 0.04, cz + 0.15}, .r = {0.19 * w + fat, 0.205 + fat, 0.195}},
  }, .k = 0.06, .e = 2.3});
  f.tube({.part = "neck", .bones = {"Chest", "Neck1", "Neck2", "Neck3", "Head"}, .keys = {
    {.p = {0, n[0][1] - 0.02, n[0][2] - 0.05}, .r = {0.155 * w + fat, 0.165 + fat, 0.165}},
    {.p = {0, n[1][1] - 0.02, n[1][2] - 0.01}, .r = {0.13 * w + fat, 0.135 + fat, 0.145}},
    {.p = {0, n[2][1] - 0.02, n[2][2]}, .r = {0.112 * w + fat, 0.108, 0.122}},
    {.p = h(0, -0.005, 0.01), .r = {0.09 * hs, 0.076 * hs, 0.085 * hs}},
  }, .k = 0.055});
  // the head: a block, wide at the brow and square at the muzzle; the brow is one bar of bone from horn to horn
  f.tube({.part = "head", .bones = {"Head"}, .keys = {
    {.p = h(0, 0.0, 0.02), .r = {0.088 * hs, 0.068 * hs, 0.07 * hs}},
    {.p = h(0, -0.004, 0.085), .r = {0.082 * hs, 0.062 * hs, 0.066 * hs}},
    {.p = h(0, -0.016, 0.155), .r = {0.06 * hs, 0.046 * hs, 0.05 * hs}},
    {.p = h(0, -0.022, 0.215), .r = {0.059 * hs, 0.042 * hs, 0.044 * hs}},
  }, .k = 0.03 * hs, .e = 2.8, .cap = 0.7});
  f.tube({.part = "brow", .bones = {"Head"}, .keys = {
    {.p = h(-0.108, 0.052, 0.052), .r = {0.031 * hs, 0.034 * hs}},
    {.p = h(-0.05, 0.06, 0.064), .r = {0.034 * hs, 0.05 * hs}},
    {.p = h(0, 0.066, 0.07), .r = {0.037 * hs, 0.057 * hs}},
    {.p = h(0.05, 0.06, 0.064), .r = {0.034 * hs, 0.05 * hs}},
    {.p = h(0.108, 0.052, 0.052), .r = {0.031 * hs, 0.034 * hs}},
  }, .k = 0.012 * hs, .side = {0, 1, 0}, .e = 2.8, .cap = 0.6});
  f.tube({.part = "jaw", .bones = {"Jaw"}, .keys = {
    {.p = h(0, -0.06, 0.04), .r = {0.075 * hs, 0.044 * hs}},
    {.p = h(0, -0.085, 0.12), .r = {0.058 * hs, 0.034 * hs}},
    {.p = h(0, -0.092, 0.2), .r = {0.054 * hs, 0.029 * hs}},
  }, .k = 0.02 * hs, .e = 2.6, .cap = 0.75});
  f.both([&] {
    f.ball({.part = "head", .bone = "Head", .at = h(0.062, -0.03, 0.05), .r = {0.035 * hs, 0.055 * hs, 0.055 * hs}, .k = 0.03 * hs});
    f.dig({.cut = "socket", .at = h(0.079, 0.012, 0.105), .r = 0.0165 * hs, .k = 0.009 * hs});
    f.dig({.cut = "nostril", .at = h(0.036, -0.004, 0.262), .r = {0.013 * hs, 0.015 * hs, 0.016 * hs}, .k = 0.01 * hs});
    f.crease({h(0.075, -0.012, 0.13), h(0.062, -0.03, 0.17), h(0.058, -0.028, 0.22)}, 0.011 * hs, 0.005 * hs);
    // a crack in the brow
    f.crease({h(0.03, 0.105, 0.08), h(0.045, 0.085, 0.11), h(0.04, 0.05, 0.125)}, 0.008 * hs, 0.005 * hs, "brow");
    // the shoulder and the haunch stand out as great plates of muscle
    f.ball({.part = "trunk", .at = {sx * 0.98, sy + 0.1, sz - 0.06}, .r = {0.075 * w, 0.165, 0.105}, .k = 0.05, .turn = {-14, 0, 0}});
    f.ball({.part = "trunk", .at = {k.j("LeftThigh")[0] * 0.95, hy - 0.04, hz + 0.005}, .r = {0.062 * w, 0.13, 0.11}, .k = 0.05, .turn = {12, 0, 0}});
    for (int i = 0; i < 4; i++) {
      const double z = bz + 0.05 - 0.052 * i;
      f.crease({V3{0.16 * w, by + 0.04, z + 0.014}, V3{0.208 * w, by - 0.05, z}, V3{0.185 * w, by - 0.155, z - 0.02}}, 0.013, 0.0046);
    }
    f.crease({V3{sx * 0.6, sy + 0.24, sz - 0.14}, V3{sx * 1.25, sy + 0.1, sz - 0.165}, V3{sx * 1.2, sy - 0.05, sz - 0.12}}, 0.016, 0.008);
  });
  f.mouth({.corner = h(0, LIP[0][0], LIP[0][1]), .tip = h(0, LIP[1][0], LIP[1][1]), .open = 7, .gap = 0.006 * hs});

  // four pillars: no waist at the ankle, and the fore ones half as thick again
  const double t = 1.16 * (0.65 + 0.35 * w);
  f.both([&] {
    const V3 sh = k.j("LeftUpperArm"), el = k.j("LeftForearm"), wr = k.j("LeftHand"), ba = k.j("LeftPaw"), hp = k.j("LeftThigh"), kn = k.j("LeftShin"), ho = k.j("LeftFoot"), bt = k.j("LeftToe");
    f.limb("fore", 0.045, [&] {
      f.tube({.part = "foreleg", .bones = {"LeftBlade", "LeftUpperArm", "LeftForearm", "LeftHand", "LeftPaw"}, .keys = {
        {.p = {sh[0] * 0.8, sh[1] + 0.11, sh[2] - 0.06}, .r = {0.075 * w, 0.11}},
        {.p = {sh[0] * 0.98, sh[1] - 0.02, sh[2] - 0.035}, .r = {0.086 * w, 0.105}},
        {.p = {el[0], el[1], el[2] + 0.012}, .r = {0.076 * t, 0.088}},
        {.p = {el[0], lerp(el[1], wr[1], 0.55), lerp(el[2], wr[2], 0.55) + 0.004}, .r = {0.066 * t, 0.068}},
        {.p = {wr[0], wr[1], wr[2] + 0.004}, .r = {0.066 * t, 0.069, 0.065}},
        {.p = {ba[0], ba[1] + 0.045, ba[2] - 0.006}, .r = 0.062 * t},
      }, .k = 0.025, .side = {1, 0, 0}});
      foot(f, ba, "LeftPaw", 0.077 * t);
    });
    f.limb("hind", 0.045, [&] {
      f.tube({.part = "hindleg", .bones = {"LeftThigh", "LeftShin", "LeftFoot", "LeftToe"}, .keys = {
        {.p = {hp[0] * 0.8, hp[1] + 0.04, hp[2] - 0.005}, .r = {0.078 * w, 0.125}},
        {.p = {hp[0] * 0.98, lerp(hp[1], kn[1], 0.55), lerp(hp[2], kn[2], 0.55) - 0.02}, .r = {0.074 * w, 0.1}},
        {.p = {kn[0], kn[1] - 0.004, kn[2] - 0.022}, .r = {0.062 * t, 0.072}},
        {.p = {ho[0], lerp(kn[1], ho[1], 0.6), lerp(kn[2], ho[2], 0.6)}, .r = {0.051 * t, 0.057}},
        {.p = {ho[0], ho[1], ho[2] + 0.004}, .r = {0.05 * t, 0.055, 0.056}},
        {.p = {bt[0], bt[1] + 0.042, bt[2] - 0.006}, .r = 0.05 * t},
      }, .k = 0.025, .side = {1, 0, 0}});
      foot(f, bt, "LeftToe", 0.063 * t);
    });
  });
  f.finer('y', 0, 0.06, 1.2);
  f.finer('z', h(0, 0, 0.06)[2], h(0, 0, 0.28)[2], 1.7);

  // a tail like a root, thick to its end
  const List<Str>& tail = k.skel.roles.tail;
  const V3 first = k.j(tail[0]), te = k.j(tail.back());
  f.limb("tail", 0.03, [&] {
    List<TubeKey> keys{{.p = {0, first[1] - 0.005, first[2] + 0.055}, .r = 0.066}};
    for (int i = 0; i < int(tail.size()); i++) keys.push_back({k.j(tail[i]), 0.05 - 0.0052 * i});
    keys.push_back({{0, te[1] - 0.05 * k.b("tail"), te[2] + 0.002}, 0.024});
    f.tube({.part = "tail", .bones = listOf<Str>("Hips", tail), .keys = keys, .k = 0.025});
  });
}

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Placed& at = placed(t);
  const QuadJoints& j = at.j;
  const RGB &coat = c["coat"], &dark = c["dark"], &light = c["light"];
  const double hs = at.hs, hy = j.head[0], hz = j.head[1], X = abs(p.x) / hs, Y = (p.y - hy) / hs, Z = (p.z - hz) / hs, grain = cloud(p.x, p.y, p.z, 0.16, t.seed);
  const bool face = p.part == "head" || p.part == "jaw", leg = p.part == "foreleg" || p.part == "hindleg", trunk = p.part == "trunk" || p.part == "neck", foot = p.part == "foot";
  if (p.part == "brow") {
    // bone, scarred by every gate it went through
    const Cell q = cells(p.x, p.y * 1.6, p.z, 0.034 * hs, 4, 1);
    p.set(c["horn"]).mix(light, 0.35).mix(dark, 0.35 * edge(noise(p.x, p.y, p.z, 0.035 * hs, 8), 0.58, 0.1)).mix(dark, 0.6 * (1 - edge(q.d2 - q.d, 0.07, 0.04)) * edge(noise(p.x, p.y, p.z, 0.09 * hs, 2), 0.45, 0.1)).mix(dark, 0.7 * edge(-p.ny, 0.35, 0.3));
    return;
  }
  p.set(coat).mix(light, 0.5 * p.under(-24, 24)).mix(dark, 0.3 * edge(grain, 0.56, 0.05)).mix(light, 0.22 * edge(cloud(p.x, p.y, p.z, 0.13, t.seed + 7), 0.6, 0.05));
  // dark along the back and down the legs, as if it had been dipped twice
  if (trunk) p.mix(dark, 0.72 * edge(p.y + 0.1 * (grain - 0.5), lerp(j.hips[0] + 0.05, j.fore.blade[0] + 0.02, smoothstep(j.hips[1], j.fore.blade[1], p.z)), 0.05));
  if (leg) {
    p.mix(dark, 0.75 * (1 - edge(p.y + 0.12 * (noise(p.x, p.y * 0.3, p.z, 0.05, 6) - 0.5), 0.2, 0.05)));
    p.mix(dark, 0.5 * stripes(p, p.y, 0.034, 0.16 * edge(noise(p.x * 2, p.y, p.z * 2, 0.06, 8), 0.4, 0.2), 0.6, 5, 0.1));
  }
  if (foot) p.set(dark).mix(coat, 0.25);
  if (p.part == "tail") p.mix(dark, 0.6 * edge(p.s, 0.35, 0.2));
  if (face) {
    p.mix(dark, 0.6 * edge(Z, 0.13, 0.06)).mix(dark, 0.75 * (1 - edge(hypot(X - 0.079, Y - 0.012, Z - 0.105), 0.03, 0.008)));
    const double lip = lerp(LIP[0][0], LIP[1][0], (Z - LIP[0][1]) / (LIP[1][1] - LIP[0][1]));
    p.mix(c["mouth"], 0.9 * (1 - edge(abs(Y - lip), 0.007, 0.004)) * edge(Z, LIP[0][1] - 0.004, 0.012));
  }
  // the hide is cracked like a dry pond
  if (p.on.empty() && !foot) {
    const Cell q = cells(p.x, p.y, p.z, face ? 0.03 : 0.046, 3, 1);
    const double thin = noise(p.x, p.y, p.z, 0.06, 21);
    p.mix(dark, 0.5 * (1 - edge(q.d2 - q.d, 0.02 + 0.1 * thin * thin, 0.05)) * edge(cloud(p.x, p.y, p.z, 0.15, 5), 0.42, 0.08));
  }
  if (t.pattern == "mossy") p.mix(c["moss"], 0.75 * edge(p.ny + 0.9 * (grain - 0.5), 0.45, 0.1) * (trunk ? 1 : 0));
  if (t.pattern == "ashen") p.mix(light, 0.45 * edge(p.ny * 0.5 + grain, 0.62, 0.06));
  // raw where a slab is rooted: nothing of it is seen before the slab has gone
  if (p.part == "trunk" && p.on.empty() && t.body["slabs"] > 0.3) for (int i = 0; i < 3; i++) {
    const Slab& q = SLABS[i];
    const double z = along(j, q.at) - 0.012, a = atan2(abs(p.x), p.y - lerp(j.hips[0], j.chest[0], q.at) + 0.03) * 180 / PI, d = hypot(((a - q.round) * PI / 180) * 0.24 / (q.wide * 0.78), (p.z - z) / (q.thick * 1.05));
    p.mix(c["raw"], 0.95 * (1 - edge(d + 0.5 * (noise(p.x, p.y, p.z, 0.02, 30 + i) - 0.5), 0.72, 0.1)));
  }
  if (p.on == "ear") p.set(dark).mix(coat, 0.4);
  if (p.on == "earIn") p.set(c["earIn"]);
  if (p.on == "beard") p.set(c["fur"]);
}

void parts(Kit& k) {
  const double hs = headOf(k.traits), fur = k.b("fur"), far = k.b("horns"), t = 1.16 * (0.65 + 0.35 * k.b("bulk")), slabs = k.b("slabs");
  const auto h = k.local("Head", hs);
  k.eye({.at = h(0.0755, 0.012, 0.106), .r = 0.0175 * hs, .dir = {1, 0.02, 0.62}, .iris = 0.86, .pupil = 0.36, .lid = 30, .slant = 16});
  k.ear({.line = {h(0.086, 0.02, 0.0), h(0.128, 0.012, -0.022), h(0.17, -0.006, -0.045)}, .face = {0.3, -0.2, 1}, .wide = [=](double v) { return 0.024 * hs * pow(1 - v, 0.5) * (0.6 + 1.2 * v); }, .cup = 0.6, .thick = 0.012 * hs});
  // each horn is on a bone of its own, over the stump that is left of it
  const List<V3> way = hornWay(0.12 + 0.88 * far);
  const double r = 0.043 * hs * (0.6 + 0.4 * far);
  k.sides([&](int s, const Str& side) {
    List<Pt> line;
    for (const V3& p : way) line.push_back(h(p[0] * s, p[1], p[2]));
    const V3 a = h(way[0][0] * s, way[0][1], way[0][2]), b = h(way[1][0] * s, way[1][1], way[1][2]);
    k.spike("horn", line, r, k.on(side + "Horn"), {.tip = 0.1, .rings = int(round(5 + 4 * far)), .deep = 0.12, .cols = 10});
    if (far < 0.5) return;
    const auto at = [&](double f, double dy = 0, double dz = 0) { return V3{lerp(a[0], b[0], f), lerp(a[1], b[1], f) + dy * hs, lerp(a[2], b[2], f) + dz * hs}; };
    k.spike("horn", {at(0), at(0.4), at(0.72)}, r * 0.9, k.on("Head"), {.tip = 0.84, .cols = 9, .steps = 3});
    k.spike("core", {at(0.5), at(0.68), at(0.8, 0.002, 0.004)}, r * 0.62, k.on("Head"), {.tip = 0.7, .cols = 7, .steps = 2});
    for (const auto& [dy, dz, l] : {V3{0.019, 0.006, 1.02}, V3{-0.014, 0.014, 0.92}, V3{-0.004, -0.02, 0.96}}) k.spike("horn", {at(0.5, dy, dz), at(0.7, dy, dz), at(l, dy * 1.1, dz * 1.1)}, r * 0.34, k.on("Head"), {.tip = 0.12, .cols = 5, .steps = 3});
  });
  if (slabs > 0.05) for (int i = 0; i < 3; i++) k.sides([&](int s, const Str& side) { slab(k, i, s, side); });
  k.teeth({h(0.03, -0.058, 0.222), h(0.045, -0.057, 0.18), h(0.052, -0.054, 0.13)}, 6, 0.011 * hs, {0, -1, 0}, "Head");
  k.teeth({h(0.026, -0.069, 0.214), h(0.042, -0.067, 0.17), h(0.05, -0.063, 0.125)}, 6, [=](double f) { return hs * (f < 0.12 ? 0.036 : 0.012); }, {0, 1, 0}, "Jaw");
  k.cord("tongue", {h(0, -0.064, 0.08), h(0, -0.067, 0.15), h(0, -0.068, 0.205)}, Girth{0.006 * hs, 0.026 * hs}, k.on("Jaw"));
  // three nails to a foot, broad as shovels
  for (const auto& [bone, R] : {std::pair{"Paw", 0.077 * t}, std::pair{"Toe", 0.063 * t}}) k.sides([&, bone = bone, R = R](int, const Str& side) {
    const V3 at = k.j(side + bone);
    for (const double a : {-52.0, 0.0, 52.0}) {
      const double big = (a ? 0.9 : 1.1) * (R / 0.062), v = (a * PI) / 180;
      k.bead("nail", V3{at[0] + sin(v) * R * 0.88, 0.021 * big, at[2] + 0.006 + cos(v) * R * 0.98}, {0.025 * big, 0.022 * big, 0.015 * big}, k.on(side + bone), {.rows = 7, .cols = 10, .turn = {-18, a, 0}});
    }
  });
  if (fur > 0.1) {
    using Q = const ShagAt&;
    const auto L = [&](double v) { return v * (0.3 + 0.7 * fur); };
    const ShagOptions o{.wide = 0.034, .thick = 0.45, .droop = 0.3, .points = 4, .sink = "hair", .gap = 0.05, .rise = 0.18, .vary = 0.4};
    // a beard under the throat, and a mane that lies back to the first of the slabs
    ShagOptions throat = o, beard = o, mane = o;
    throat.len = L(0.13), throat.way = [] { return Vec3(0, -1, -0.15); };
    k.shag([](Q q) { return q.part == "neck" && abs(q.round) > 128 ? 0.9 : 0; }, throat);
    beard.len = L(0.09), beard.way = [] { return Vec3(0, -1, -0.2); };
    const double chin = h(0, 0, 0.17)[2];
    k.shag([chin](Q q) { return q.part == "jaw" && q.n.y < -0.5 && q.z < chin ? 0.9 : 0; }, beard);
    mane.len = L(0.085), mane.way = [] { return Vec3(0, -0.25, -1); };
    k.shag([](Q q) { return q.part == "neck" && abs(q.round) < 40 && q.s < 0.85 ? 0.75 : 0; }, mane);
  }
  const Str& l = k.skel.roles.tail.back();
  const double ty = k.j(l)[1], tz = k.j(l)[2], T = k.b("tail");
  for (int i = 0; i < 8; i++) {
    const double v = i / 7.0;
    for (const int s : {1, -1}) k.lock({0.013 * s, ty - 0.045 * v * T, tz}, {0.4 * s, -1, i % 2 ? 0.3 : -0.3}, {.len = 0.1 * T * (0.8 + 0.3 * ((i * 7) % 3) / 2), .wide = 0.016, .thick = 0.6, .skin = k.on(l), .points = 4, .sink = "hair"});
  }
  k.anchor("mouth", {.bone = "Jaw", .at = h(0, -0.066, 0.235), .r = 0.05 * hs});
}

OwnClips clips() {
  OwnClips all = fights({"Jab", "Kick", "Charge", "Stamp", "Sweep"});
  AttackDef jab = ATTACKS().at("Jab");
  jab.label = "Butt at who stands before it";
  // more than two seconds of it: a line of seventeen metres
  all.take(attack("Charge", charge(2.3))).take(attack("Jab", jab)).take({
    // as much as so heavy a thing gets off the ground: forefeet, hind feet, thud
    {"Jump", own("Hop", "move", 1.2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a, ramp(t, 0.1, 0.4));
      const double crouch = hold(t, 0, 0.28, 0.33, 0.46), v = clamp((t - 0.44) / 0.28, 0, 1), rise = 4 * v * (1 - v), land = hold(t, 0.68, 0.84, 0.9, 1.2), air = hold(t, 0.4, 0.48, 0.66, 0.74);
      p.y += -0.13 * crouch + 0.2 * rise - 0.13 * land;
      p.up += -4 * crouch + keys(t, {{0.3, 0}, {0.44, 10}, {0.6, 0}, {0.75, -8}, {0.92, -2}, {1.2, 0}});
      p.spine({.arch = 5 * crouch - 4 * air + 5 * land});
      p.leg("F", {.up = 0.2 * rise + 0.15 * hold(t, 0.35, 0.5, 0.56, 0.72), .ahead = keys(t, {{0.32, 0}, {0.52, 0.12}, {0.7, 0.16}, {0.86, 0.04}, {1.2, 0}}), .flat = 1 - air, .curl = 40 * air, .flex = 70 * hold(t, 0.36, 0.5, 0.56, 0.72)});
      p.leg("H", {.up = 0.2 * rise + 0.07 * hold(t, 0.52, 0.63, 0.66, 0.78), .ahead = keys(t, {{0, 0}, {0.28, 0.04}, {0.48, -0.18}, {0.65, -0.05}, {0.82, 0.1}, {1.2, 0}}), .flat = 1 - air, .tip = 28 * hold(t, 0.34, 0.44, 0.44, 0.52), .curl = 34 * air});
      p.neck({.up = 5 * land});
      p.jaw(8 * land);
      p.ears({.back = 20 * hold(t, 0.38, 0.5, 0.76, 1.1)});
    }, {.marks = {{"leap", 0.44}, {"land", 0.72}}})},
  });
  // (its jaw is deep: the muzzle stays so much higher over the ground)
  for (const char* n : {"EatStart", "Eat", "EatEnd", "Drink", "Sniff"}) all[n] = over(n, [](APose& p) { if (p.muzzle) p.muzzle.y += 0.11; });
  all.take({
    {"DieRunning", over("DieRunning", [](APose& p, double t) {
      p.sink -= 0.075 * ramp(t, 0.5, 0.9);
      for (const char* id : {"FL", "FR"}) p.legs[id].free *= 1 - 0.62 * hold(t, 0.2, 0.34, 0.6, 0.9);
    })},
    // in two moves: down onto its forelegs, where it stays and breathes for some seconds and tries once to get up again; then over
    {"Die", own("Fall and lie dead", "fight", 6.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double reel = hold(t, 0, 0.3, 0.45, 0.9), k = keys(t, {{0.45, 0}, {1, 1.04}, {1.2, 0.98}, {3, 1}, {3.45, 0.84}, {3.8, 1.02}, {4.1, 1}}), go = keys(t, {{4.3, 0}, {5.15, 1.02}, {5.35, 0.99}, {5.55, 1}}), up = hold(t, 2.9, 3.4, 3.45, 3.8), on = k * (1 - ramp(t, 4.3, 4.9));
      p.neck({.up = 16 * reel - 26 * k * clamp(2 - a.body["head"], 0.5, 1) + 12 * up, .left = 10 * reel}).head({.up = 8 * reel - 6 * k + 10 * up, .tilt = 6 * reel});
      kneel(p, on);
      p.breathe(t * 0.9, 1.8 * hold(t, 0.9, 1.3, 3.8, 4.3));
      p.x += 0.05 * reel;
      p.jaw(6 + 12 * hold(t, 0.1, 0.4, 4, 4.8));
      p.ears({.back = 24 * ramp(t, 0.2, 0.9)});
      p.tail({.up = -8 * ramp(t, 0.6, 1.2)});
      p.blink(0.45 * ramp(t, 1.2, 2) * (1 - up) + 0.55 * ramp(t, 4.6, 5.2));
      fallen(p, go);
    }, {.tempo = false, .into = "Dead", .marks = {{"knees", 0.96}, {"fall", 5.1}}})},
    {"Dead", own("Lie dead", "fight", 1, true, [](APose& p, double, double, const A& a) {
      carried(p, a);
      p.neck({.up = -26}).head({.up = -6});
      p.jaw(6);
      p.ears({.back = 24});
      p.tail({.up = -8});
      p.blink(1);
      fallen(p, 1);
    })},
  });
  return all;
}

SpeciesDef gatebreaker() {
  return {
    .id = "gatebreaker",
    .label = "Gatebreaker",
    .about = "A monster as large as a hut: a brow like an anvil with a horn at each end, and slabs of stone on its back that break away as it is hurt.",
    .group = "tales",
    .plan = "quadruped",
    .scale = 3.3,
    .sliders = {
      {"legs", {"Legs", 0.8, 1.2}},
      {"trunk", {"Length", 0.85, 1.2}},
      {"bulk", {"Bulk", 0.7, 1.35}},
      {"neck", {"Neck", 0.7, 1.4}},
      {"head", {"Head", 0.8, 1.3}},
      {"horns", {"Horns", 0.3, 1.5}},
      {"slabs", {"Slabs", 0, 1.6}},
      {"tail", {"Tail", 0.6, 1.3}},
      {"fur", {"Fur", 0, 1.6}},
    },
    .patterns = {"plain", "mossy", "ashen"},
    .colors = {{"coat", "#6d5f57"}, {"dark", "#352c2b"}, {"light", "#a08c78"}, {"raw", "#a63a30"}, {"stone", "#8f8b84"}, {"moss", "#6e7d3a"}, {"horn", "#d9c69c"}, {"eyes", "#f0a22c"}, {"fur", "#4a3b35"}, {"nail", "#2e2826"}, {"earIn", "#8a5a4e"}, {"mouth", "#54262a"}},
    .breeds = {
      {"grown", {.label = "Grown", .about = "Two and three quarter metres at the shoulder, and wider than a door."}},
      {"old", {.label = "Old", .about = "The largest of them, three metres at the shoulder: horns that have never stopped growing, and moss in the cracks of its slabs.", .size = 1.1, .body = {{"legs", 0.95}, {"bulk", 1.14}, {"neck", 0.95}, {"head", 1.04}, {"horns", 1.26}, {"slabs", 1.4}, {"fur", 1.3}}, .pattern = "mossy", .colors = {{"coat", "#5c5650"}, {"dark", "#2b2827"}, {"stone", "#7f807a"}, {"horn", "#c4b48f"}}}},
      {"cow", {.label = "Cow", .about = "Lighter, longer in the leg and quicker on her feet; her horns are short and her slabs low.", .size = 0.9, .body = {{"legs", 1.08}, {"bulk", 0.88}, {"head", 0.94}, {"horns", 0.72}, {"slabs", 0.62}, {"fur", 0.7}}, .colors = {{"coat", "#80695a"}, {"dark", "#40322d"}, {"stone", "#a1978a"}}}},
      {"calf", {.label = "Calf", .about = "As high as a man’s chest, woolly, with two knobs where the horns will be and a back that is still soft.", .size = 0.5, .body = {{"legs", 0.96}, {"trunk", 0.88}, {"bulk", 0.9}, {"neck", 0.85}, {"head", 1.2}, {"horns", 0.32}, {"slabs", 0.16}, {"tail", 0.8}, {"fur", 1.55}}, .colors = {{"coat", "#93775f"}, {"dark", "#4e3d33"}, {"fur", "#7a5f4a"}}}},
    },
    .skeleton = skeleton,
    .jawOpen = 7,
    .lidShut = 96,
    .flesh = flesh,
    .paint = paint,
    .fur = FurLook{.len = 0.05, .much = 0.6},
    .parts = parts,
    .breaks = {.hurt = {"RightHorn", "RightSlab1", "LeftSlab3"}, .badly = {"LeftHorn", "LeftSlab1", "RightSlab2"}},
    .channels = {{"horn", {"leather", "horn"}}, {"nail", {"leather", "nail"}}, {"slab", {"leather", "stone"}}, {"core", {"leather", "raw"}}, {"hair", {"hair", "fur"}}},
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] - 0.02 && y > 0 ? 1.8 : 1.0; },
    .manner = {.neck = -4, .head = 0, .tail = 0, .tailRun = 24, .wag = 5, .wagRate = 0.35, .graze = 34, .bow = 0.6, .tempo = 0.82},
    .gaits = GOING(),
    .clips = clips(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_gatebreaker() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::gatebreaker());
}
}  // namespace fx
