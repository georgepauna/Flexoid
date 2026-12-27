#include "ursids.h"

#include <unordered_map>
#include <unordered_set>

#include "../core/builder.h"
#include "../core/prims.h"
#include "clips/quadruped.h"
#include "gait.h"

namespace fx::animals::ursids {

using quadruped_clips::carried, quadruped_clips::HUNTING, quadruped_clips::QUADRUPED;
using A = ClipContext;

const Rec<SliderDef>& URSID_SLIDERS() {
  static const Rec<SliderDef> all{
    {"legs", {"Legs", 0.65, 1.3}},
    {"trunk", {"Length", 0.75, 1.25}},
    {"bulk", {"Bulk", 0.65, 1.4}},
    {"belly", {"Belly", 0, 2.2}},
    {"hump", {"Hump", 0, 1.8}},
    {"neck", {"Neck", 0.6, 1.8}},
    {"head", {"Head", 0.7, 1.6}},
    {"muzzle", {"Muzzle", 0.5, 1.5}},
    {"cheeks", {"Cheeks", 0.5, 1.8}},
    {"brow", {"Forehead", 0, 2}},
    {"ears", {"Ears", 0.55, 2}},
    {"paws", {"Paws", 0.75, 1.4}},
    {"claws", {"Claws", 0.3, 1.7}},
    {"fur", {"Fur", 0, 1.8}},
  };
  return all;
}

double headOf(const Traits& t) { return 1.12 * t.body["head"] * (1 + 0.2 * t.toon); }

namespace {

double legOf(double w) { return 1.08 * (0.6 + 0.4 * w); }
/** The mouth: the same slit for `Flesh.mouth` and for the lips the paint lays round it, which is what keeps their edge clean. */
MouthForm mouthOf(const Kit::Local& h, double mz, double hs) { return {.corner = h(0, -0.016, 0.1), .tip = h(0, -0.024, 0.13 + 0.1 * mz), .open = 9, .gap = 0.0055 * hs}; }

}  // namespace

double lips(const Spot& p, const Kit::Local& h, double mz, double hs) {
  const MouthForm m = mouthOf(h, mz, hs);
  const double dy = m.tip[1] - m.corner[1], dz = m.tip[2] - m.corner[2], l = hypot(dy, dz), y = p.y - m.corner[1], z = p.z - m.corner[2], f = (y * dy + z * dz) / l, n = abs((y * dz - z * dy) / l), half = *m.gap / 2;
  const double d = f < 0 ? hypot(f * 0.6, n) - half : n - half - f * tan((m.open * PI) / 360);
  return 1 - smoothstep(0.003 * hs, 0.0055 * hs, d);
}
const Places& places(const QuadJoints& q, const Traits& t) {
  return t.kept.get<Places>([&] {
    Skel s = ursidSkeleton(q, t);
    const double hs = headOf(t);
    const V3 o = s.j("Head");
    return Places{hs, {o, hs}, std::move(s)};
  });
}

Skel ursidSkeleton(const QuadJoints& q, const Traits& t, double tail) {
  const auto& b = t.body;
  return quadruped(shaped(q, {.legs = b["legs"], .trunk = b["trunk"], .neck = b["neck"], .tail = tail, .head = headOf(t), .wide = 0.55 + 0.45 * b["bulk"]}));
}

namespace {

/** A broad foot with five toes in a shallow bow. */
void paw(Flesh& f, const V3& at, const Str& bone, double w, double long_) {
  const double x = at[0], z = at[2];
  f.ball({.part = "paw", .bone = bone, .at = {x, 0.036, z + 0.002}, .r = {0.057 * w, 0.034, 0.05 * long_}, .k = 0.018});
  for (const auto& [dx, dz, r] : {V3{-0.043, 0.02, 0.0135}, V3{-0.0225, 0.036, 0.0155}, V3{0, 0.041, 0.016}, V3{0.0225, 0.036, 0.0155}, V3{0.043, 0.02, 0.0135}})
    f.ball({.part = "paw", .bone = bone, .at = {x + dx * w, 0.024, z + dz * long_}, .r = {r * w, 0.0205, 0.0235}, .k = 0.005});
}

}  // namespace

void ursidFlesh(Kit& k, const Fn<void(Flesh& f)>& tail) {
  Flesh& f = k.flesh;
  const double w = k.b("bulk"), hs = headOf(k.traits), mz = k.b("muzzle"), brow = k.b("brow"), ck = k.b("cheeks"), hump = k.b("hump"), belly = k.b("belly"), fat = 0.012 * k.b("fur"), th = legOf(w), pw = k.b("paws");
  f.cell = 0.0142;
  const V3 body = k.j("Body"), chest = k.j("Chest");
  const double by = body[1], bz = body[2], hy = k.j("Hips")[1], cy = chest[1], cz = chest[2], tz = k.j("LeftThigh")[2];
  // the trunk: a barrel that is widest at the belly, a broad round rump, a deep breast
  f.tube({.part = "trunk", .bones = {"Hips", "Loin", "Body", "Chest"}, .keys = {
    {.p = {0, hy - 0.045, tz - 0.115}, .r = {0.08 * w, 0.085}},
    {.p = {0, hy - 0.05, tz - 0.03}, .r = {0.142 * w + fat, 0.125 + fat, 0.125 * w}},
    {.p = {0, by - 0.07, bz - 0.1}, .r = {(0.15 + 0.014 * belly) * w + fat, 0.125 + fat, (0.13 + 0.036 * belly) * w + fat}},
    {.p = {0, by - 0.075, bz + 0.03}, .r = {(0.154 + 0.012 * belly) * w + fat, 0.13 + fat, (0.137 + 0.034 * belly) * w + fat}},
    {.p = {0, cy - 0.065, cz + 0.05}, .r = {0.148 * w + fat, 0.135 + fat, 0.158 * w + fat}},
    {.p = {0, cy - 0.07, cz + 0.17}, .r = {0.115 * w + fat, 0.107 + fat, 0.132 * w + fat}},
  }, .k = 0.05});
  // the hump: muscle over the shoulder blades, the highest place of it
  if (hump > 0.02) f.tube({.part = "hump", .bones = {"Chest"}, .keys = {
    {.p = {0, cy + 0.03 + 0.038 * hump, cz + 0.105}, .r = {0.066 * w, 0.045 + 0.02 * hump}},
    {.p = {0, cy + 0.036 + 0.045 * hump, cz + 0.035}, .r = {0.088 * w, 0.055 + 0.022 * hump}},
    {.p = {0, cy + 0.02 + 0.026 * hump, cz - 0.045}, .r = {0.07 * w, 0.045 + 0.014 * hump}},
  }, .k = 0.07});
  // the neck, as wide as the head behind its cheeks
  const V3 n1 = k.j("Neck1"), n2 = k.j("Neck2"), n3 = k.j("Neck3");
  const auto h = k.local("Head", hs);
  const double nk = 0.55 + 0.45 * w, thin = 1 / sqrt(max(1, k.b("neck")));
  f.tube({.part = "neck", .bones = {"Chest", "Neck1", "Neck2", "Neck3", "Head"}, .keys = {
    {.p = {0, n1[1] - 0.05, n1[2] - 0.06}, .r = {0.118 * nk + fat, 0.12}},
    {.p = {0, n2[1] - 0.03, n2[2] - 0.01}, .r = {(0.1 * nk + fat) * thin, 0.092 * thin + fat, 0.105 * thin + fat}},
    {.p = {0, n3[1] - 0.012, n3[2]}, .r = {(0.088 * nk + fat) * thin, 0.08 * thin + fat, 0.09 * thin + fat}},
    {.p = h(0, 0.02, 0.015), .r = {0.074 * hs, 0.066 * hs}},
  }, .k = 0.055});
  // the head: a wide skull, a ruff of cheeks, a brow that drops to a square muzzle (tubes all, from the front back, as the fur lies)
  f.tube({.part = "head", .bones = {"Head"}, .keys = {
    {.p = h(0, 0.04, 0.085), .r = {0.07 * hs, 0.056 * hs}},
    {.p = h(0, 0.043, 0.04), .r = {0.092 * hs, 0.071 * hs}},
    {.p = h(0, 0.034, -0.01), .r = {0.078 * hs, 0.063 * hs}},
  }, .k = 0.03 * hs});
  if (brow > 0.02) f.tube({.part = "head", .bones = {"Head"}, .keys = {
    {.p = h(0, 0.055 + 0.016 * brow, 0.09), .r = {0.05 * hs, (0.024 + 0.01 * brow) * hs}},
    {.p = h(0, 0.055 + 0.016 * brow, 0.05), .r = {0.05 * hs, (0.024 + 0.01 * brow) * hs}},
  }, .k = 0.035 * hs});
  const double mw = 0.85 + 0.15 / max(0.5, mz);
  f.tube({.part = "muzzle", .bones = {"Head"}, .keys = {
    {.p = h(0, 0.022, 0.085), .r = {0.056 * hs * mw, 0.036 * hs, 0.046 * hs}},
    {.p = h(0, 0.011, 0.1 + 0.05 * mz), .r = {0.045 * hs * mw, 0.033 * hs, 0.037 * hs}},
    {.p = h(0, 0.008, 0.105 + 0.1 * mz), .r = {0.04 * hs * mw, 0.033 * hs, 0.03 * hs}},
  }, .k = 0.026 * hs, .e = 2.7, .cap = 0.75});
  f.tube({.part = "muzzle", .bones = {"Jaw"}, .keys = {
    {.p = h(0, -0.026, 0.06), .r = {0.05 * hs * mw, 0.026 * hs}},
    {.p = h(0, -0.036, 0.1 + 0.04 * mz), .r = {0.034 * hs * mw, 0.018 * hs}},
    {.p = h(0, -0.036, 0.1 + 0.083 * mz), .r = {0.026 * hs * mw, 0.0165 * hs}},
  }, .k = 0.02 * hs, .e = 2.4, .cap = 0.8});
  f.both([&] {
    f.tube({.part = "cheek", .bones = {"Head"}, .keys = {
      {.p = h(0.036 + 0.014 * ck, 0.012, 0.066), .r = {(0.022 + 0.018 * ck) * hs, 0.047 * hs}},
      {.p = h(0.038 + 0.021 * ck, 0.006, 0.026), .r = {(0.026 + 0.026 * ck) * hs + fat * 0.6, (0.05 + 0.01 * ck) * hs}},
    }, .k = 0.032 * hs, .side = {1, 0.3, 0.3}});
    // the brow over the eye, the hollow it lies in, the lips over the jaw
    f.ball({.part = "head", .bone = "Head", .at = h(0.042, 0.079, 0.1), .r = {0.027 * hs, 0.014 * hs, 0.022 * hs}, .k = 0.02 * hs, .turn = {0, 0, -14}});
    f.dig({.cut = "socket", .at = h(0.045, 0.056, 0.115), .r = 0.014 * hs, .k = 0.01 * hs});
    f.crease({h(0.05 * mw, 0.012, 0.088), h(0.041 * mw, -0.006, 0.1 + 0.05 * mz), h(0.028 * mw, -0.012, 0.1 + 0.105 * mz)}, 0.008 * hs, -0.004 * hs);
    f.crease({h(0.03, 0.045, 0.14), h(0.05, 0.02, 0.105), h(0.066, -0.01, 0.095)}, 0.009 * hs, 0.004 * hs);
  });
  f.mouth(mouthOf(h, mz, hs));
  f.crease({h(0, 0.125, 0.05), h(0, 0.1, 0.1), h(0, 0.06, 0.13)}, 0.01 * hs, 0.005 * hs);

  // the legs: thick from top to bottom, on broad flat feet
  f.both([&] {
    const V3 sh = k.j("LeftUpperArm"), el = k.j("LeftForearm"), wr = k.j("LeftHand"), ba = k.j("LeftPaw"), hp = k.j("LeftThigh"), kn = k.j("LeftShin"), ho = k.j("LeftFoot"), bt = k.j("LeftToe");
    f.limb("fore", 0.05, [&] {
      f.tube({.part = "foreleg", .bones = {"LeftBlade", "LeftUpperArm", "LeftForearm", "LeftHand", "LeftPaw"}, .keys = {
        {.p = {sh[0] * 0.7, sh[1] + 0.09, sh[2] - 0.05}, .r = {0.052 * w, 0.095}},
        {.p = {sh[0], sh[1], sh[2] - 0.035}, .r = {0.066 * w, 0.088}},
        {.p = {el[0] + 0.004, el[1] + 0.01, el[2] + 0.016}, .r = {0.06 * th, 0.066, 0.07}},
        {.p = {el[0] + 0.002, (el[1] + wr[1]) / 2, (el[2] + wr[2]) / 2 + 0.004}, .r = {0.053 * th, 0.054, 0.058}},
        {.p = {wr[0], wr[1] + 0.004, wr[2]}, .r = {0.048 * th, 0.047, 0.044}},
        {.p = {ba[0], ba[1] + 0.012, ba[2] - 0.02}, .r = {0.05 * th, 0.032}},
      }, .k = 0.02, .side = {1, 0, 0}});
      paw(f, ba, "LeftPaw", pw, 1);
    });
    f.limb("hind", 0.055, [&] {
      f.tube({.part = "hindleg", .bones = {"LeftThigh", "LeftShin", "LeftFoot"}, .keys = {
        {.p = {hp[0] * 0.8, hp[1] + 0.01, hp[2] + 0.005}, .r = {0.075 * w, 0.115}},
        {.p = {kn[0] - 0.002, (hp[1] + kn[1]) / 2, (hp[2] + kn[2]) / 2 - 0.02}, .r = {0.074 * w, 0.105}},
        {.p = {kn[0] + 0.004, kn[1] - 0.005, kn[2] - 0.045}, .r = {0.062 * th, 0.075}},
        {.p = {ho[0], (kn[1] + ho[1]) / 2 - 0.01, (kn[2] + ho[2]) / 2 - 0.015}, .r = {0.05 * th, 0.055}},
        {.p = {ho[0], ho[1] + 0.012, ho[2] + 0.012}, .r = {0.045 * th, 0.045}},
      }, .k = 0.02, .side = {1, 0, 0}});
      // the sole, from the heel to the toes
      f.tube({.part = "paw", .bones = {"LeftFoot", "LeftToe"}, .keys = {
        {.p = {ho[0], 0.036, ho[2] - 0.004}, .r = {0.038 * pw, 0.036}},
        {.p = {(ho[0] + bt[0]) / 2, 0.036, (ho[2] + bt[2]) / 2}, .r = {0.043 * pw, 0.038, 0.034}},
        {.p = {bt[0], 0.034, bt[2]}, .r = {0.05 * pw, 0.034, 0.032}},
      }, .k = 0.02, .side = {1, 0, 0}});
      paw(f, bt, "LeftToe", pw * 0.95, 0.85);
    });
    // the muscles are drawn in: the edge of the shoulder, the haunch, the fold of the elbow
    f.crease({{sh[0] + 0.02, sh[1] + 0.15, sh[2] - 0.13}, {sh[0] + 0.05, sh[1] + 0.03, sh[2] - 0.135}, {el[0] + 0.05, el[1] + 0.02, el[2] - 0.06}}, 0.016, 0.01);
    f.crease({{hp[0] + 0.02, hp[1] + 0.1, hp[2] + 0.1}, {hp[0] + 0.05, hp[1] - 0.03, hp[2] + 0.125}, {kn[0] + 0.05, kn[1] + 0.03, kn[2] + 0.035}}, 0.017, 0.01);
    f.crease({{sh[0] + 0.05, sh[1] - 0.03, sh[2] + 0.05}, {el[0] + 0.05, el[1] + 0.04, el[2] + 0.03}, {el[0] + 0.05, el[1] + 0.03, el[2] - 0.05}}, 0.014, 0.007);
  });
  f.finer('y', 0, 0.075, 1.5);
  f.finer('y', h(0, 0.08, 0)[1], h(0, 0.17, 0)[1], 1.6);
  f.finer('z', h(0, 0, 0.07)[2], h(0, 0, 0.24)[2], 1.7);
  if (tail) return tail(f);
  const V3 t0 = k.j("Tail1"), t1 = k.j("Tail2");
  f.tube({.part = "tail", .bones = {"Hips", "Tail1", "Tail2"}, .keys = {{.p = {0, t0[1], t0[2] + 0.02}, .r = 0.036}, {.p = t0, .r = 0.032}, {.p = {0, t1[1] - 0.012, t1[2] - 0.008}, .r = 0.024}}, .k = 0.03});
}

void roundEar(Kit& k, const V3& at, double r, double out, double thick) {
  Flesh& f = k.flesh;
  f.both([&] {
    f.ball({.part = "ear", .bone = "LeftEar", .at = at, .r = {r, r * 1.02, r * thick}, .k = 0.012, .turn = {-8, out, -14}});
    const double a = (out * PI) / 180;
    f.dig({.cut = "ear", .at = {at[0] + sin(a) * r * 0.5, at[1] + r * 0.02, at[2] + cos(a) * r * 0.52}, .r = {r * 0.62, r * 0.66, r * 0.42}, .k = 0.006, .turn = {-8, out, -14}});
  });
}

namespace {

/** The coat an animal of this family has, with the locks that `tuck` lays flat. */
struct Coat { Sink* sink; };
/** Points of the trunk's skin by animal, to know in a clip how low a body lies that sits up, rolls or stands on its head. */
struct Bulk {
  struct Point { Vec3 at; List<std::pair<int, double>> bones; };
  List<Point> skin;
  Vec3 nose;
};
void remember(Kit& k) {
  const FleshMesh& m = *k.skinMesh;
  std::unordered_set<int> limb;
  for (const LegDef& l : k.skel.legs) {
    for (const Str& b : l.bones) limb.insert(k.skel.index[b]);
    limb.insert(k.skel.index[l.toe]);
    if (!l.blade.empty()) limb.insert(k.skel.index[l.blade]);
  }
  for (const Str& b : k.skel.roles.tail) limb.insert(k.skel.index[b]);
  List<int> own;
  for (int v = 0; v < static_cast<int>(m.form.size()); v++) if (!limb.contains(m.si[v * 4])) own.push_back(v);
  Bulk bulk{.nose = v3(k.local("Head", headOf(k.traits))(0, -0.012, 0.118 + 0.1 * k.b("muzzle")))};
  const size_t step = std::max<size_t>(1, own.size() / 260);
  for (size_t i = 0; i < own.size(); i += step) {
    const int v = own[i];
    Bulk::Point q{Vec3(m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]), {}};
    for (int e = v * 4; e < v * 4 + 4; e++) if (m.sw[e] > 0) q.bones.emplace_back(m.si[e], m.sw[e]);
    bulk.skin.push_back(std::move(q));
  }
  k.kept.set<Coat>({&k.sink("coat")});
  k.skel.kept.set<Bulk>(std::move(bulk));
}

/** The fur where it is long: over all of the trunk in broad flat clumps, and in a fringe under the throat and the belly, behind the legs, round the cheeks and over the hump. */
void ursidFur(Kit& k) {
  const double fur = k.b("fur"), hs = headOf(k.traits);
  const V3 cheek = k.local("Head", hs)(0, 0.045, 0.075);
  if (fur < 0.15) return;
  struct Fringe { double len, wide, gap, rise, droop = 0, seed = 0; };
  const auto locks = [](const Fringe& f, Fn<Vec3(const Vec3& p, const Vec3& n)> way) { return ShagOptions{.len = f.len, .wide = f.wide, .thick = 0.3, .droop = f.droop, .points = 4, .belly = 0.4, .gap = f.gap, .rise = f.rise, .seed = f.seed, .way = std::move(way)}; };
  const auto down = [](double back) { return [back](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.2, -1, -back); }; };
  // clumps that lie flat, one over the next
  k.shag([](const ShagAt& q) {
    const bool there = (q.part == "trunk" && q.s > 0.04) || (q.part == "neck" && q.s < 0.8);
    return (there ? 0.85 : (q.part == "hindleg" && q.s < 0.45) || (q.part == "foreleg" && q.s < 0.42) ? 0.8 : 0) * (q.n.y < -0.5 ? 0 : 1);
  }, locks({.len = 0.085 * (0.6 + 0.4 * fur), .wide = 0.024, .gap = 0.05, .rise = 0.05, .droop = 0.05}, [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.2, -0.75 - 0.4 * abs(n.x), -0.55 - 1.4 * max(0, n.y)); }));
  k.shag([](const ShagAt& q) { return q.part == "hump" ? 0.9 : 0.0; },
    locks({.len = 0.06 * (0.6 + 0.4 * fur), .wide = 0.02, .gap = 0.04, .rise = 0.03, .droop = 0.22, .seed = 5}, [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.9, -0.35 * abs(n.x), -1); }));
  // and the fringes, that stand out
  const auto under = [](const ShagAt& q) { return (q.part == "trunk" || q.part == "neck") && q.n.y < -0.35 && q.s > 0.2 ? 0.85 : 0.0; };
  const auto breast = [](const ShagAt& q) { return q.n.z > 0.12 || q.part == "neck"; };
  k.shag([&](const ShagAt& q) { return breast(q) ? 0.0 : under(q); }, locks({.len = 0.06 * fur, .wide = 0.02, .gap = 0.034, .rise = 0.4, .seed = 1}, down(0.45)));
  // (flatter on the breast and the throat, where things are worn)
  k.shag([&](const ShagAt& q) { return breast(q) ? under(q) : 0.0; }, locks({.len = 0.06 * fur, .wide = 0.02, .gap = 0.036, .rise = 0.1, .seed = 7}, down(0.3)));
  k.shag([](const ShagAt& q) { return (q.part == "foreleg" && q.s > 0.35 && q.s < 0.78 && q.n.z < -0.3) || (q.part == "hindleg" && q.s < 0.75 && q.n.z < -0.45) ? 0.9 : 0.0; }, locks({.len = 0.055 * fur, .wide = 0.018, .gap = 0.03, .rise = 0.3, .seed = 2}, down(0.35)));
  k.shag([&](const ShagAt& q) { return (q.part == "head" || q.part == "cheek") && q.z < cheek[2] && q.y < cheek[1] + 0.01 && abs(q.n.x) > 0.25 ? 0.95 : 0.0; },
    locks({.len = 0.05 * hs * (0.5 + 0.5 * fur), .wide = 0.019 * hs, .gap = 0.027 * hs, .rise = 0.24, .seed = 3}, [](const Vec3&, const Vec3&) { return Vec3(0, -1, -0.75); }));
}

}  // namespace

void ursidParts(Kit& k) {
  const double hs = headOf(k.traits), mz = k.b("muzzle"), cl = k.b("claws"), pw = k.b("paws");
  const auto h = k.local("Head", hs);
  k.eye({.at = h(0.0435, 0.056, 0.114), .r = 0.0142 * hs, .dir = {0.34, 0.02, 1}, .iris = 0.84, .pupil = 0.56, .lid = 20, .slant = -9});
  k.bead("nose", h(0, 0.026, 0.123 + 0.1 * mz), {0.022 * hs, 0.0165 * hs, 0.0155 * hs}, k.on("Head"), {.rows = 9, .cols = 16, .warp = [](Vec3& p) {
    p.x *= 1 + 0.22 * p.y;
    if (p.z > 0.1) p.z -= 0.4 * exp(-pow((abs(p.x) - 0.52) / 0.22, 2) - pow((p.y + 0.05) / 0.32, 2));
    if (p.y < 0) p.x *= 1 - 0.25 * p.y * p.y;
  }});
  k.teeth({h(0.022, -0.009, 0.1 + 0.092 * mz), h(0.03, -0.008, 0.1 + 0.04 * mz)}, 5, [&](double f) { return hs * (f < 0.1 ? 0.0135 : 0.0045); }, {0, -1, 0}, "Head");
  k.teeth({h(0.018, -0.037, 0.1 + 0.084 * mz), h(0.026, -0.035, 0.1 + 0.04 * mz)}, 5, [&](double f) { return hs * (f < 0.1 ? 0.012 : 0.0045); }, {0, 1, 0}, "Jaw");
  k.cord("tongue", {h(0, -0.028, 0.085), h(0, -0.029, 0.1 + 0.05 * mz), h(0, -0.034, 0.1 + 0.09 * mz)}, Girth(0.006 * hs, 0.02 * hs), k.on("Jaw"));
  // long claws that do not draw in, the fore ones the longest
  const auto claws = [&](const Str& bone, double l, double len) {
    const V3 j = k.j("Left" + bone);
    k.claws(bone, mapped(List<V2>{{-0.043, 0.036}, {-0.0225, 0.053}, {0, 0.058}, {0.0225, 0.053}, {0.043, 0.036}}, [&](const V2& d) { return V3{j[0] + d[0] * pw, 0.026, j[2] + d[1] * l}; }), len * cl, 0.0072 * (0.7 + 0.3 * cl), {.drop = 0.42});
  };
  claws("Paw", 1, 0.046);
  claws("Toe", 0.85, 0.03);
  // where a hat stands (on the crown between the ears, a little ahead of them) and what it carries hangs
  if (const Opt<Vec3> top = k.flesh.hit(h(0, 0.05, 0.05), {0, 1, 0})) k.anchor("hat", {.bone = "Head", .at = *top, .up = {0, 1, 0.1}, .r = 0.066 * hs});
  k.anchor("mouth", {.bone = "Jaw", .at = h(0, -0.022, 0.1 + 0.062 * mz), .r = 0.036 * hs});
  // a collar goes round behind the ears and up to the throat: so thick a neck cut straight across would hang it between the forelegs
  const Vec3 n1 = v3(k.j("Neck1")), n2 = v3(k.j("Neck2")), n3 = v3(k.j("Neck3")), na = v3(k.j("Head")).sub(n1).normalize().add({0, 0.2, 0}).normalize();
  const auto round = k.ring(n2.clone().lerp(n3, 0.4), na, 16);
  Vec3 nc;
  for (const RingPoint& q : round) nc.add(q.p);
  nc.multiplyScalar(1 / 16.0).setX(0);
  double r = 0;
  for (const RingPoint& q : round) r += q.p.distanceTo(nc);
  k.anchor("neck", {.bone = "Neck2", .at = nc, .up = {0, na.z, -na.y}, .ahead = na, .r = r / 16});
  ursidFur(k);
  remember(k);
}

// ---- what they wear -----------------------------------------------------------------------------------------------------------------------------
void tuck(Kit& k, const List<Vec3>& pts, double near) {
  const Coat* coat = k.kept.find<Coat>();
  if (!coat) return;
  Doubles& pos = coat->sink->pos;
  const auto c = [&](double v) { return toInt(floor(v / near)); };
  const auto cell = [](int x, int y, int z) { return (int64_t(x + 0x100000) << 42) | (int64_t(y + 0x100000) << 21) | (z + 0x100000); };
  std::unordered_map<int64_t, List<Vec3>> cells;
  Vec3 low(INF, INF, INF), high(-INF, -INF, -INF);
  for (const Vec3& q : pts) {
    cells[cell(c(q.x), c(q.y), c(q.z))].push_back(q);
    low.min(q);
    high.max(q);
  }
  low.addScalar(-near);
  high.addScalar(near);
  const auto under = [&](const Vec3& p) {
    for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) for (int d = -1; d <= 1; d++) {
      const auto here = cells.find(cell(c(p.x) + a, c(p.y) + b, c(p.z) + d));
      if (here == cells.end()) continue;
      for (const Vec3& q : here->second) if (q.distanceTo(p) < near) return true;
    }
    return false;
  };
  for (const Kit::Tag& t : k.tags) {
    if (t.on != "lock" || t.sink != "coat") continue;
    for (int i = t.from; i < t.to; i++) {
      const Vec3 p(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
      if (p.x < low.x || p.y < low.y || p.z < low.z || p.x > high.x || p.y > high.y || p.z > high.z || !under(p)) continue;
      const Onto q = k.flesh.onto(p);
      q.p.clone().addScaledVector(q.n, -0.004).toArray(pos, i * 3);
    }
  }
}
List<RingPoint> belt(Kit& k, std::string_view channel, const Pt& at, const Pt& normal, const StrapOptions& o) {
  const List<RingPoint> out = k.strap(channel, at, normal, o);
  List<Vec3> pts;
  for (size_t i = 0; i < out.size(); i++) {
    pts.push_back(out[i].p);
    if (!o.arc || i + 1 < out.size()) pts.push_back(out[i].p.clone().lerp(out[(i + 1) % out.size()].p, 0.5));
  }
  tuck(k, pts, max(o.wide * 0.75, 0.022));
  return out;
}
Sheet cloth(Kit& k, std::string_view channel, const List<V3>& line, const CoverOptions& o) {
  const Sheet g = k.cover(channel, line, o);
  List<Vec3> pts;
  for (size_t i = 0; i < g.size(); i++) for (size_t j = 0; j < g[i].size(); j++) {
    const Vec3& p = g[i][j];
    pts.push_back(p);
    if (j + 1 < g[i].size()) pts.push_back(p.clone().lerp(g[i][j + 1], 0.5));
    if (i + 1 < g.size()) pts.push_back(p.clone().lerp(g[i + 1][j], 0.5));
  }
  tuck(k, pts, 0.03);
  return g;
}
List<V3> spine(Kit& k, double from, double to, int n) {
  const double z0 = k.j("LeftThigh")[2] - 0.1, z1 = k.j("Chest")[2] + 0.14, y = k.j("Body")[1] - 0.07;
  return filled(n, [&](int i) {
    const double z = lerp(z0, z1, lerp(from, to, double(i) / (n - 1)));
    const Opt<Vec3> top = k.flesh.hit({0, y, z}, {0, 1, 0}, 2, true);
    const Opt<Vec3> low = k.flesh.hit({0, y, z}, {0, -1, 0}, 2, true);
    return V3{0, top && low ? top->y * 0.52 + low->y * 0.48 : y, z};
  });
}
Patch::Patch(Kit& k, std::string_view channel, const Pt& at, const PatchOptions& o)
  : flesh(k.flesh), c(k.flesh.onto(at, o.trunk)), y(o.up), r(o.r), off(o.off + o.thick), bulge(o.bulge), trunk(o.trunk) {
  y.addScaledVector(c.n, -y.dot(c.n)).normalize();
  x = Vec3().crossVectors(y, c.n);
  const int cols = k.n(o.cols);
  const double e = 2 + 8 * o.square;
  const auto round = [&](double a) {
    const double p = cos(a), q = sin(a), l = pow(pow(abs(p), e) + pow(abs(q), e), -1 / e);
    return V2{p * l, q * l};
  };
  const SkinAt skin = o.skin ? *o.skin : SkinAt(k.skinAt);
  sheet(k.sink(channel), o.rows, cols, [&](double u, double v, Vec3& out) { const auto [p, q] = round(u * PI * 2); out = (*this)(p * max(0.01, v), q * max(0.01, v)).p; }, [&](const Vec3& p) { return skin(p); }, c.n, true);
  const double w = o.edge.value_or(o.thick * 0.8);
  const auto rim = filled(cols, [&](int i) {
    const auto [p, q] = round((double(i) / cols) * PI * 2);
    const RingPoint m = (*this)(p, q);
    return m.p.clone().addScaledVector(m.n, -w * 0.45);
  });
  sweep(k.sink(o.hem.empty() ? channel : std::string_view(o.hem)), rim, w, [&](const Vec3& p) { return skin(p); }, {.closed = true, .cols = 6});
}
RingPoint Patch::operator()(double u, double v, double lift) const {
  const Onto q = flesh.onto(c.p.clone().addScaledVector(x, u * r[0]).addScaledVector(y, v * r[1]), trunk);
  const Vec3 n = q.n.clone().lerp(c.n, 0.4).normalize();
  return {q.p.clone().addScaledVector(n, off + lift + bulge * max(0, 1 - (u * u + v * v) * 0.9)), n};
}
void ribbon(Kit& k, std::string_view channel, const Pts& pts, const Of<double(double f)>& wide, double thick, const Vec3& n, const SkinOpt& skin) {
  const Curve c = curve(pts);
  const int m = max(5, static_cast<int>(pts.size()) * 3);
  const SkinAt on = skin ? *skin : SkinAt(k.skinAt);
  sweep(k.sink(channel), filled(m + 1, [&](int i) { return c(double(i) / m); }), [&](double f) { return Girth(thick, wide(f)); }, [&](const Vec3& p) { return on(p); }, {.cols = 8, .caps = true, .up = n});
}
List<Vec3> hang(Kit& k, const Vec3& from, const Vec3& dir, double len, double off, int n, bool lay) {
  List<Vec3> out{from};
  const Vec3 d = dir.clone().normalize();
  for (int i = 1; i <= n; i++) {
    Vec3 p = out[i - 1].clone().addScaledVector(d, len / n);
    const Onto q = k.flesh.onto(p, !lay);
    const double high = (p - q.p).dot(q.n);
    if (lay || high < off) p.copy(q.p).addScaledVector(q.n, lay ? max(off, high * 0.35) : off);
    out.push_back(p);
  }
  return out;
}
Skull skull(Kit& k) {
  const double hs = headOf(k.traits);
  const auto h = k.local("Head", hs);
  const Vec3 c = v3(h(0, 0.062, 0.035));
  const Opt<Vec3> up = k.flesh.hit(c, {0, 1, 0});
  const Opt<Vec3> out = k.flesh.hit(c, {1, 0, 0});
  const Opt<Vec3> z = k.flesh.hit(h(0, 0.09, 0.04), {0, 0, 1});
  return {c, {(out ? out->x : 0.09 * hs) * 1.0, up ? up->y - c.y : 0.055 * hs, max(0.075 * hs, z ? z->z - c.z : 0.08 * hs)}, hs};
}
Vec3 Cap::at(double a, double v, double lift) const {
  const double f = min(1, v) * PI * 0.5, w = pow(cos(f), point);
  const Vec3 n(sin(a) * w, sin(f), cos(a) * w);
  return Vec3(sin(a) * w * size[0], sin(f) * size[1], cos(a) * w * size[2]).addScaledVector(n, lift).applyMatrix4(m);
}
Cap cap(Kit& k, std::string_view channel, const CapOptions& o) {
  const auto [c, r, hs] = skull(k);
  Cap out{.m = Mat4().makeRotationX((o.tilt * -PI) / 180).setPosition(c), .skin = k.on("Head"), .hs = hs, .size = {r[0] + o.off, r[1] * o.tall + o.off, r[2] + o.off}, .point = o.point};
  const int cols = k.n(o.cols);
  sheet(k.sink(channel), 9, cols, [&](double u, double v, Vec3& p) { p = out.at(u * PI * 2, v * 0.995); }, [&] { return out.skin; }, [middle = c](const Vec3& p) { return p - middle; }, true);
  out.rim = filled(cols, [&](int i) { return out.at((double(i) / cols) * PI * 2, 0); });
  return out;
}
void earholes(Kit& k, std::string_view channel, double wide, double down) {
  const double hs = headOf(k.traits), e = k.b("ears"), r = 0.032 * e * hs;
  const V3 at = k.local("Head", hs)(0.064 + 0.008 * e, 0.102 + 0.013 * e, 0.012);
  const Skin skin = k.on("Head");
  k.sides([&](int s) {
    const Vec3 d = Vec3(0.62 * s, 0.8, -0.05).normalize(), a(0.8 * s, -0.62, 0), b(0, 0, 1), c = Vec3(at[0] * s, at[1], at[2]).addScaledVector(d, -r * down);
    sweep(k.sink(channel), filled(20, [&](int i) { return c.clone().addScaledVector(a, cos((i / 10.0) * PI) * r * 1.03).addScaledVector(b, sin((i / 10.0) * PI) * r * 0.66); }), wide, skin, {.closed = true, .cols = 6, .up = d});
  });
}
List<RingPoint> chinstrap(Kit& k, std::string_view channel, double wide, double from) {
  const double hs = headOf(k.traits);
  return belt(k, channel, k.local("Head", hs)(0, 0.02, 0.046), {0, 0.12, 1}, {.wide = wide * hs, .thick = 0.004 * hs, .arc = V2{from, 360 - from}, .skin = k.skinAt});
}
void stud(Kit& k, std::string_view channel, const RingPoint& q, double r, const SkinOpt& skin) {
  k.bead(channel, q.p, {r, r, r * 0.55}, skin ? *skin : SkinAt(k.skinAt(q.p)), {.rows = 5, .cols = 9, .turn = {-asin(max(-1, min(1, q.n.y))) / DEG, atan2(q.n.x, q.n.z) / DEG, 0}});
}

// ---- how they move ------------------------------------------------------------------------------------------------------------------------------
namespace {

/** The bones of a pose as the solver will have them (all but the legs, which it brings to where their feet are asked). */
class Body {
  APose& p;
  const A& a;
  List<Quat> q;
  List<Vec3> o;
  Vec3 where(int i, const Vec3& place) const { return (place - p.skel.at[i]).applyQuaternion(q[i]).add(o[i]); }
 public:
  Body(APose& p, const A& a) : p(p), a(a) {
    const Skel& s = p.skel;
    Quat t;
    for (size_t i = 0; i < s.names.size(); i++) {
      const Quat* turned = p.turns.get(s.names[i]);
      Quat own = turned ? *turned : Quat();
      const int up = s.parent[i];
      if (up < 0) {
        own.premultiply(t.setFromAxisAngle({0, 0, 1}, p.roll * DEG)).premultiply(t.setFromAxisAngle({1, 0, 0}, -p.up * DEG)).premultiply(t.setFromAxisAngle({0, 1, 0}, p.left * DEG));
        q.push_back(own);
        o.push_back(s.at[i].clone().add(Vec3(p.x, p.y, p.z).multiplyScalar(a.L)));
      } else {
        q.push_back(q[up].clone().multiply(own));
        o.push_back((s.at[i] - s.at[up]).applyQuaternion(q[up]).add(o[up]));
      }
    }
  }
  /** Where a bone's joint is. */
  Vec3 at(std::string_view bone) const { return o[p.skel.index[bone]]; }
  /** Where a place of the standing animal is that moves with a bone. */
  Vec3 at(std::string_view bone, const Vec3& place) const { return where(p.skel.index[bone], place); }
  double lowest() const {
    const Bulk* bulk = p.skel.kept.find<Bulk>();
    double low = INF;
    if (bulk) for (const Bulk::Point& b : bulk->skin) {
      double y = 0;
      for (const auto& [i, w] : b.bones) y += w * where(i, b.at).y;
      low = min(low, y);
    }
    return std::isfinite(low) ? low : 0;
  }
  /** The end of the muzzle. */
  Vec3 nose() const {
    const Bulk* bulk = p.skel.kept.find<Bulk>();
    return bulk ? at("Head", bulk->nose) : at("Head");
  }
  /** The foot of a leg brought to a place, hanging from it as a hand does. */
  const Body& reach(std::string_view id, const Vec3& to, LegSet g = {}) const {
    const LegDef& l = *std::find_if(p.skel.legs.begin(), p.skel.legs.end(), [&](const LegDef& e) { return e.id == id; });
    const Vec3& r = p.skel.where(l.toe);
    g.out = ((to.x - r.x) * l.side) / a.L, g.up = (to.y - r.y) / a.L, g.ahead = (to.z - r.z) / a.L, g.flat = 0;
    if (!g.free) g.free = 0;
    p.leg(id, g);
    return *this;
  }
};
/** The trunk let down (or lifted) until its lowest place is on the ground, `k` of the way, and never further. */
void settle(APose& p, const A& a, double k = 1, double sink = 0.02) {
  const double y = -Body(p, a).lowest() / a.L - sink;
  p.y += max(k * y, y);
}
/** The muzzle brought down to `over` leg lengths off the ground, `k` of the way, pointing `pitch` degrees down: a short thick neck bends only so far, and the forehand comes down for the rest. */
void stoop(APose& p, const A& a, double k, double over = 0.04, double pitch = 48) {
  if (k <= 0) return;
  const auto put = [&](APose& q, double u, double m) {
    const double d = max(0, (u - 0.3) / 0.7) * m;
    q.y -= 0.42 * d;
    q.z -= 0.06 * d;
    q.up -= 17 * d;
    q.neck({.up = -72 * min(1, u / 0.7) * m});
    q.level(m);
    q.head({.up = -pitch * m});
  };
  double lo = 0, hi = 1;
  for (int i = 0; i < 10; i++) {
    const double u = (lo + hi) / 2;
    APose q(p.skel);
    q.x = p.x, q.y = p.y, q.z = p.z, q.up = p.up, q.left = p.left, q.roll = p.roll;
    q.turns = p.turns;
    put(q, u, 1);
    if (Body(q, a).nose().y > over * a.L) lo = u;
    else hi = u;
  }
  put(p, (lo + hi) / 2, k);
  p.shift("F", {.out = 0.16 * (max(0, (lo + hi) / 2 - 0.3) * k)}).shift("FL", {.ahead = 0.16 * k}).shift("FR", {.ahead = -0.04 * k});
}
/** Soles on the ground: a bear walks on all of its foot. The heel comes up last and is put down first; the forefeet point inward. */
void soles(APose& p) {
  for (const LegDef& l : p.skel.legs) {
    LegPose& g = p.legs[l.id];
    if (l.kind == "hind") g.lay = max(g.lay, (1 - smoothstep(4, 30, g.tip)) * lerp(smoothstep(-0.1, 0.2, g.ahead), 1, g.flat));
    else if (g.lay < 0.5) g.toe -= 13 * g.flat, g.lay = max(g.lay, 0.35 * smoothstep(0, 0.55, g.ahead) * g.flat);
  }
}
/** No leg is asked further than it is long: a paw that cannot stay where it was leaves the ground. */
void within(APose& p, const A& a) {
  if (p.lie > 0 || p.muzzle) return;
  const Body b(p, a);
  const Skel& s = p.skel;
  for (const LegDef& l : s.legs) {
    LegPose& g = p.legs[l.id];
    if (g.free >= 1 || (l.kind == "hind" && g.free == 0)) continue;
    const auto js = mapped(listOf<Str>(l.bones, l.toe), [&](const Str& n) { return v3(s.j(n)); });
    double way = 0;
    for (size_t i = 1; i < js.size(); i++) way += js[i].distanceTo(js[i - 1]);
    const double long_ = (l.kind == "hind" ? 0.82 : 0.9) * way;
    const Vec3 hang = b.at(l.bones[0]), r = js.back();
    Vec3 to = Vec3(r.x + g.out * l.side * a.L, r.y + g.up * a.L, r.z + g.ahead * a.L).sub(hang);
    const double far = to.length();
    if (far <= long_) continue;
    to.multiplyScalar(long_ / far).add(hang);
    g.out = ((to.x - r.x) * l.side) / a.L;
    g.up = (to.y - r.y) / a.L;
    g.ahead = (to.z - r.z) / a.L;
    g.flat *= 1 - smoothstep(1, 1.2, far / long_);
  }
}
AnimalClip own(const Str& label, const ClipKind& kind, const ClipLength& length, bool loop, ClipFn fn, const ClipMore& more = {}) {
  return clipOf(label, kind, length, loop, [fn = std::move(fn), timed = length.gait.empty()](APose& p, double t, double u, const A& a) {
    fn(p, t, u, a);
    soles(p);
    if (timed) within(p, a);
  }, more);
}

/** The forelegs hanging as arms do, `k` of the way: the left and the right one `[shoulder, elbow, wrist, paw]`, degrees; `out` away from the body. */
void arms(APose& p, double k, const List<double>& l, const List<double>& r, double out, double outR) { p.leg("FL", {.splay = out, .free = k, .joints = l}).leg("FR", {.splay = outR, .free = k, .joints = r}); }
void arms(APose& p, double k, const List<double>& l, const List<double>& r, double out) { arms(p, k, l, r, out, out); }

}  // namespace

void upright(APose& p, const A& a, double k, const UprightOptions& o) {
  const Skel& s = p.skel;
  const V3 hip = s.j("LeftThigh"), kn = s.j("LeftShin"), ho = s.j("LeftFoot"), bt = s.j("LeftToe");
  const double long_ = hypot(hip[1] - kn[1], hip[2] - kn[2]) + hypot(kn[1] - ho[1], kn[2] - ho[2]);
  p.up += (70 + o.lean) * k;
  p.spine({.arch = 16 * k});
  p.hips(12 * k);
  p.neck({.up = -30 * k});
  const Vec3 now = Body(p, a).at("LeftThigh");
  const double y = lerp(hip[1], ho[1] + 0.95 * long_, k) - o.bend * a.L * k, z = lerp(hip[2], lerp(ho[2], bt[2], 0.3), k) + o.ahead * a.L * k;
  p.y += (y - now.y) / a.L;
  p.z += (z - now.z) / a.L;
  p.shift("H", {.out = 0.1 * k, .toe = 10 * k});
  if (o.arms) arms(p, smoothstep(0.12, 0.55, k), {-28, 25, -45, -50}, {-22, 20, -42, -46}, 4);
}
void seated(APose& p, const A& a, double k, double up) {
  p.up += up * k;
  p.spine({.arch = 22 * k});
  p.hips(20 * k);
  p.neck({.up = -0.42 * up * k});
  // (thighs level, shins down to heels on the ground, toes up, however far the back leans)
  const double f = smoothstep(0.55, 1, k), pass = pow(4 * f * (1 - f), 0.5);
  p.leg("H", {.up = 0.16 * f, .ahead = 0.5 * k, .flat = 1 - f, .tip = -40 * f, .splay = 20 * k, .free = f, .joints = {22 - up + 62 * pass, 58 - 62 * pass, -46 + 24 * pass, 0}});
  settle(p, a, k);
  // (it drops the last bit onto its rump, as the legs shoot out from under it)
  p.y += 0.34 * pass;
}

namespace {

/** A foreleg stood on the ground under its shoulder. */
void propped(APose& p, const A& a, double k, double ahead = 0.1) {
  const Body b(p, a);
  for (const LegDef& l : p.skel.legs) if (l.kind == "fore") p.shift(l.id, {.ahead = k * ((b.at(l.bones[0]).z - p.skel.where(l.bones[0]).z) / a.L + ahead)});
}
template <class... T> void eyes(APose& p, double t, T... at) { p.blink(blinks(t, at...)); }

/** A roar out of an open throat, `k` of it: the head thrust out, shaking, the lips drawn back. */
void roar(APose& p, double t, double k) {
  p.jaw(46 * k + 3 * k * wave(t * 9)).head({.up = 1.5 * k * wave(t * 8.6), .left = 2.2 * k * wave(t * 7.3), .tilt = 5 * k * wave(t * 1.6)});
  p.turn("Tongue", -8 * k).ears({.back = 30 * k}).blink(0.35 * k);
}

OwnClips ownClips() {
  return {
    {"Call", own("Roar", "voice", 2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double w = hold(t, 0, 0.35, 0.42, 0.62), k = hold(t, 0.42, 0.6, 1.4, 1.8);
      p.z += -0.07 * w + 0.08 * k;
      p.y -= 0.06 * w + 0.03 * k;
      p.up += -3 * w + 3 * k;
      p.spine({.arch = 9 * w - 5 * k});
      p.neck({.up = -9 * w + 13 * k, .left = 9 * wave((t - 0.5) * 0.6) * k}).head({.up = -6 * w + 7 * k});
      p.shift("F", {.out = 0.05 * k});
      roar(p, t, hold(t, 0.46, 0.62, 1.3, 1.56));
      p.breathe(0.25 * k, 1.5);
    }, {.marks = {{"call", 0.5}}})},
    {"SitUpright", own("Sit like a person", "rest", 6, true, [](APose& p, double t, double u, const A& a) {
      lounge(p, t, u, a);
      eyes(p, t, 1.1, 3.4, 3.65, 5.3);
    })},
    {"Wave", own("Sit and wave", "tricks", 3, false, [](APose& p, double t, double u, const A& a) {
      const double k = hold(t, 0.1, 0.6, 2.2, 2.8);
      lounge(p, t, u, a, 1 - 0.7 * k);
      p.head({.left = 7 * k, .tilt = 9 * k});
      p.turn("LeftBlade", -20 * k, 0, 22 * k);
      p.leg("FL", {.splay = lerp(6, 24 + 12 * wave(t * 2.2 - 0.05), k), .free = 1, .joints = {lerp(-26, 69, k), lerp(30, 21 + 7 * wave(t * 2.2), k), lerp(-38, -28, k), lerp(-44, -26 + 14 * wave(t * 2.2 - 0.12), k)}});
      p.jaw(9 * k).ears({.back = -6 * k}).blink(0.2 * k);
      eyes(p, t, 1.5);
    }, {.into = "SitUpright", .marks = {{"wave", 0.6}}})},

    {"EatStart", own("Head down to eat", "eat", 0.9, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      stoop(p, a, ramp(t, 0, 0.9));
    }, {.into = "Eat"})},
    {"Eat", own("Eat off the ground", "eat", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.neck({.left = 9 * wave(u)});
      stoop(p, a, 1, 0.04 + 0.1 * hold(t, 2.4, 2.7, 3.3, 3.8));
      p.jaw(8 + 8 * wave(t * 2)).head({.up = 3 * wave(t * 2 + 0.2), .left = 8 * wave(u), .tilt = 5 * wave(u * 2)});
      p.breathe(u * 2, 0.5).ears({.turn = 14 * hold(t, 1, 1.2, 1.7, 2)}, 'L').ears({.back = 4 * wave(t * 1.5)}, 'R');
      eyes(p, t, 0.6, 2.5);
    })},
    {"EatEnd", own("Head up again", "eat", 0.9, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      stoop(p, a, 1 - ramp(t, 0, 0.9));
      p.jaw(8 * wave(t * 2.5) * (1 - ramp(t, 0.6, 0.9)));
    }, {.into = "Idle"})},
    {"Drink", own("Drink", "eat", 3, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      stoop(p, a, 1, 0.02, 40);
      p.jaw(8 + 6 * wave(t * 3)).head({.up = 1.5 * wave(t * 3)}).turn("Tongue", 14 * wave(t * 3)).breathe(u * 2, 0.6).ears({.back = 5 + 3 * wave(u)});
      eyes(p, t, 1.4);
    })},
    {"Sniff", own("Sniff the ground", "eat", 3, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.neck({.left = 16 * wave(u)});
      stoop(p, a, 1, 0.08 + 0.03 * wave(t), 40);
      p.head({.up = 2 * wave(t * 4), .left = 8 * wave(u + 0.06)}).breathe(t * 2, 0.45).ears({.back = -5});
      eyes(p, t, 1.8);
    })},

    {"StandOnHind", own("Get up on its hind legs", "tricks", 1.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // down in the haunches first, the forehand thrown up, and a last sway back
      const double w = hold(t, 0, 0.35, 0.4, 0.75), k = keys(t, {{0.3, 0}, {1.15, 1.04}, {1.38, 0.985}, {1.6, 1}});
      p.y -= 0.1 * w;
      p.up -= 7 * w;
      upright(p, a, max(0, k), {.bend = 0.16 * hold(t, 0.4, 0.7, 0.9, 1.4)});
      p.level(0.85);
      p.ears({.back = 12 * w});
    }, {.into = "Upright"})},
    {"Upright", own("Stand on its hind legs", "tricks", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double s = wave(u);
      upright(p, a, 1, {.bend = 0.02 + 0.015 * wave(u * 2), .arms = false});
      p.x += 0.05 * s;
      p.roll -= 2.5 * s;
      p.hips(0, 0, -3 * s);
      p.neck({.up = 4 * wave(u * 2), .left = 16 * wave(u + 0.06)}).level(0.85).head({.up = 4 * wave(u * 3), .left = 14 * wave(u + 0.03)});
      arms(p, 1, {-28 + 3 * wave(u * 2), 25 + 4 * wave(u * 2 + 0.1), -45, -50}, {-22 + 3 * wave(u * 2 + 0.2), 20 + 4 * wave(u * 2 + 0.3), -42, -46}, 4 + 2 * s, 4 - 2 * s);
      p.ears({.turn = 14 * hold(t, 1.2, 1.4, 2.1, 2.5)}, 'L');
      eyes(p, t, 0.9, 3.1, 5.2);
    })},
    {"WalkUpright", own("Walk on its hind legs", "tricks", "upright", true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      const double s = wave(u);
      upright(p, a, 1, {.bend = 0.1, .lean = -3, .arms = false});
      stride(p, a.gaits["upright"], u);
      p.neck({.up = 2 * wave(u * 2)}).level(0.85).head({.tilt = 4 * s});
      arms(p, 1, {-26 + 13 * wave(u + 0.5), 25 + 6 * wave(u * 2), -42, -46}, {-26 + 13 * s, 25 + 6 * wave(u * 2 + 0.2), -42, -46}, 8 + 3 * s, 8 - 3 * s);
    })},
    {"DropDown", own("Down onto all fours", "tricks", 1.1, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = keys(t, {{0, 1}, {0.12, 1.02}, {0.62, 0}}), land = hold(t, 0.58, 0.72, 0.76, 1.1);
      upright(p, a, max(0, k), {.bend = 0.1 * hold(t, 0, 0.2, 0.3, 0.6)});
      p.y -= 0.1 * land;
      p.up -= 5 * land;
      p.spine({.arch = 7 * land});
      p.neck({.up = -10 * land}).level(0.7);
    }, {.into = "Idle", .marks = {{"land", 0.62}}})},
    {"Rear", own("Rear up and roar", "fight", 3.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double w = hold(t, 0, 0.3, 0.35, 0.65), k = keys(t, {{0.25, 0}, {0.95, 1.05}, {1.15, 0.98}, {1.3, 1}, {2.3, 1}, {2.85, 0}}), r = hold(t, 0.95, 1.2, 2.05, 2.35), land = hold(t, 2.8, 2.94, 3, 3.4);
      p.y -= 0.1 * w + 0.12 * land;
      p.up -= 7 * w + 6 * land;
      upright(p, a, max(0, k), {.lean = 6 * r, .arms = false});
      p.x += 0.05 * wave((t - 1) * 0.8) * r;
      p.neck({.up = 16 * r, .left = 14 * wave((t - 1.1) * 0.7) * r}).level(0.8).head({.up = 9 * r});
      const double f = smoothstep(0.12, 0.5, k), s = 5 * wave(t * 2.3) * r;
      arms(p, f, {lerp(-28, 40, r) + s, lerp(25, 34, r), lerp(-45, -14, r), lerp(-50, -34, r)}, {lerp(-22, 48, r) - s, lerp(20, 30, r), lerp(-42, -12, r), lerp(-46, -30, r)}, 4 + 34 * r, 4 + 40 * r);
      roar(p, t, r);
      p.neck({.up = -10 * land});
    }, {.into = "Idle", .marks = {{"call", 1.1}, {"land", 2.85}}})},
    {"Swipe", own("Strike with a paw", "fight", 1.25, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double w = hold(t, 0, 0.36, 0.4, 0.54), s = hold(t, 0.4, 0.54, 0.6, 1.05), go = keys(t, {{0.36, 0}, {0.56, 1}, {0.66, 1.15}, {1.1, 1}}), lift = hold(t, 0.1, 0.38, 0.62, 0.98);
      p.z += -0.1 * w + 0.17 * s;
      p.x += -0.06 * lift;
      p.y += 0.05 * lift - 0.03 * s;
      p.up += 21 * w + 10 * s;
      p.roll += 9 * w - 8 * s;
      p.spine({.left = 16 * w - 20 * s, .twist = 12 * w - 14 * s});
      p.neck({.up = -4 * w - 6 * s, .left = 8 * w + 6 * s}).level(0.7).head({.tilt = 6 * w});
      p.leg("FL", {.out = lerp(0.62, -0.5, go) * lift, .up = 1.12 * lift * (1 - 0.42 * go), .ahead = lerp(0.34, 0.86, sin(min(1, go) * PI * 0.62)) * lift, .flat = 1 - lift, .curl = 30 * w - 30 * s, .flex = 24 * w, .splay = 34 * lift});
      p.leg("FR", {.ahead = 0.06 * s});
      p.jaw(24 * hold(t, 0.34, 0.5, 0.66, 0.95)).ears({.back = 30 * max(w, s)});
    }, {.marks = {{"hit", 0.55}}})},
    {"ScratchBack", own("Rub its back on a tree", "tricks", 2.4, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      // the tree stands behind it: up and down in the knees, and from side to side
      const double s = wave(u * 2);
      upright(p, a, 1, {.bend = 0.17 + 0.13 * s, .ahead = 0.22, .lean = 14, .arms = false});
      p.x += 0.07 * wave(u);
      p.spine({.arch = -8 + 5 * wave(u * 2 + 0.2), .left = 7 * wave(u + 0.15)}).hips(0, 0, 6 * wave(u));
      p.neck({.up = 20, .left = 9 * wave(u + 0.2)}).level(0.35).head({.up = 6 * wave(u * 2 + 0.1), .tilt = 11 * wave(u + 0.3)});
      arms(p, 1, {-34 + 12 * s, 40 + 10 * wave(u * 2 + 0.1), -40, -44}, {-20 + 12 * wave(u * 2 + 0.12), 32 + 10 * wave(u * 2 + 0.3), -36, -40}, 12, 18);
      p.jaw(8 + 4 * wave(u * 2 + 0.2)).blink(0.85).ears({.back = 14 + 8 * s});
    })},
    {"Hug", own("Hug", "tricks", 3.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = keys(t, {{0, 0}, {0.8, 1.03}, {1, 1}, {2.9, 1}, {3.6, 0}}), open = hold(t, 0.5, 0.95, 1, 1.45), h = hold(t, 1.05, 1.5, 2.5, 2.9), sway = wave((t - 1.4) * 0.85) * h;
      p.x += 0.05 * sway;
      p.roll -= 4 * sway;
      upright(p, a, max(0, k), {.bend = 0.06 * h, .lean = -6 * h, .arms = false});
      p.neck({.up = -4 * h, .left = 14 * h}).level(0.8).head({.tilt = 16 * h});
      p.turn("LeftBlade", -10 * h, -16 * h).turn("RightBlade", -10 * h, 16 * h);
      arms(p, smoothstep(0.12, 0.5, k) * (1 - 0.999 * h), {lerp(-28, 26, open), lerp(25, 30, open), lerp(-45, 4, open), lerp(-50, -14, open)}, {lerp(-22, 20, open), lerp(20, 30, open), lerp(-42, 4, open), lerp(-46, -14, open)}, 4 + 50 * open);
      if (h > 0) {
        // round whoever stands before it, one paw over the other
        const Body b(p, a);
        const Vec3 l = b.at("LeftUpperArm"), r = b.at("RightUpperArm");
        const double z = max(l.z, r.z) + 0.66 * a.L;
        b.reach("FL", {-0.02, l.y - 0.02 * a.L, z}, {.curl = 26, .splay = 46, .free = p.legs["FL"].free}).reach("FR", {0.03, r.y - 0.26 * a.L, z - 0.05}, {.curl = 26, .splay = 46, .free = p.legs["FR"].free});
      }
      p.blink(h).ears({.back = 10 * h});
    }, {.into = "Idle", .marks = {{"hold", 1.5}, {"release", 2.5}}})},
    {"Climb", own("Climb a trunk", "tricks", 1.8, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      // hugging a trunk before its breast: a foreleg reaches while the other holds, the hind legs push after them, crosswise
      const double s = wave(u);
      p.up += 82;
      p.spine({.arch = 6, .left = 7 * s});
      p.y += 1.15 + 0.05 * wave(u * 2);
      p.x += 0.03 * s;
      p.roll -= 3 * s;
      p.neck({.up = -26, .left = -5 * s}).level(0.55).head({.up = 8});
      const Body body(p, a);
      const Vec3 sh = body.at("Chest"), hp = body.at("Hips");
      const double belly = body.at("Body", {0, p.skel.j("Body")[1] - 0.25 * (0.6 + 0.4 * a.body["bulk"]), 0}).z + 0.02;
      const auto step = [](double v) { const double f = v - floor(v); return f < 0.62 ? 1 - (2 * f) / 0.62 : -1 + 2 * smoothstep(0.62, 1, f); };
      const auto off = [](double v) { const double f = v - floor(v); return f < 0.62 ? 0 : sin((PI * (f - 0.62)) / 0.38); };
      struct Paw { const char* id; double at; int side; };
      for (const auto& [id, c, sd] : {Paw{"FL", 0, 1}, Paw{"FR", 0.5, -1}, Paw{"HR", 0.12, -1}, Paw{"HL", 0.62, 1}}) {
        const bool fore = id[0] == 'F';
        const double v = u + c;
        body.reach(id, {sd * (fore ? 0.075 : 0.1), fore ? sh.y + (0.42 + 0.34 * step(v)) * a.L : hp.y - (0.52 - 0.24 * step(v)) * a.L, belly - 0.02 + (0.05 - 0.07 * off(v))}, {.curl = fore ? -20 : -34, .splay = fore ? 34 : 30});
      }
      p.ears({.back = 8});
    })},
    {"Dance", own("Dance", "tricks", 2.4, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      const double s = wave(u), c = wave(u + 0.25), v = 0.5 + 0.5 * wave(u * 2 - 0.12);
      upright(p, a, 1, {.bend = 0.06 + 0.05 * v, .arms = false});
      p.x += 0.13 * s;
      p.left += 16 * c;
      p.roll -= 7 * s;
      p.hips(0, 0, -9 * s);
      p.neck({.left = -8 * c}).level(0.85).head({.up = 5 * wave(u * 2), .tilt = 13 * wave(u - 0.06)});
      for (const auto& [id, g] : {std::pair{"HL", -s}, std::pair{"HR", s}}) {
        const double f = max(0, g);
        p.shift(id, {.out = 0.06 * f, .up = 0.26 * f * f});
        p.leg(id, {.flat = 1 - 0.5 * f});
      }
      const double L = 0.5 + 0.5 * wave(u + 0.02), R = 1 - L;
      arms(p, 1, {lerp(-24, 62, L), lerp(34, 24, L), lerp(-20, -20, L), -34}, {lerp(-24, 62, R), lerp(34, 24, R), -20, -34}, 14 + 18 * L, 14 + 18 * R);
      p.jaw(9).blink(0.15).ears({.back = 8 * wave(u * 2)});
    })},
    {"Hibernate", own("Sleep through the winter", "rest", 8, true, [](APose& p, double t, double u, const A& a) {
      // rolled up on its side with its nose on its paws; it breathes slowly and deep
      const double b = 0.5 - 0.5 * cos(2 * PI * keys(u, {{0, 0}, {0.4, 0.5}, {1, 1}}));
      p.roll = 66;
      p.spine({.arch = 50 - 5 * b, .left = -10});
      p.hips(34);
      p.neck({.up = -58 + 2 * b, .left = -8}).head({.up = -26, .tilt = 8});
      p.leg("FL", {.free = 1, .joints = {34 + 2 * b, 74, 0, -40}}).leg("FR", {.free = 1, .joints = {22, 86, 0, -40}});
      p.leg("HL", {.splay = 4, .free = 1, .joints = {44 + 2 * b, -6, 20, 0}}).leg("HR", {.splay = 8, .free = 1, .joints = {36, -2, 16, 0}});
      settle(p, a, 1, 0.03);
      p.blink(1).ears({.back = 16 + 14 * hold(t, 5.2, 5.25, 5.3, 5.5)}).tail({.curl = -20});
    })},
    {"RollAbout", own("Roll on its back", "tricks", 3.2, true, [](APose& p, double, double u, const A& a) {
      const double s = wave(u);
      p.roll = 180 + 30 * s;
      p.spine({.arch = 14, .left = 12 * wave(u * 2 + 0.1)});
      p.hips(16, 8 * wave(u * 2));
      p.neck({.up = -22, .left = 10 * wave(u + 0.1)}).head({.up = -8, .left = 14 * wave(u * 2 + 0.2), .tilt = 8 * s});
      const auto w = [&](double o) { return wave(u * 2 + o); };
      p.leg("FL", {.splay = 16, .free = 1, .joints = {18 + 16 * w(0), 50 + 14 * w(0.2), 16, -34 + 12 * w(0.3)}}).leg("FR", {.splay = 12, .free = 1, .joints = {26 + 16 * w(0.45), 42 + 14 * w(0.6), 16, -34 + 12 * w(0.7)}});
      p.leg("HL", {.splay = 24, .free = 1, .joints = {22 + 12 * w(0.25), 18 + 16 * w(0.4), -20, 0}}).leg("HR", {.splay = 26, .free = 1, .joints = {14 + 12 * w(0.7), 26 + 16 * w(0.9), -20, 0}});
      settle(p, a, 1, 0.01);
      p.jaw(12 + 4 * wave(u * 6)).blink(0.25).ears({.back = 10});
      p.through = true;
    })},
  };
}

}  // namespace

const OwnClips& URSID_CLIPS() {
  static const OwnClips all = [] {
    OwnClips out;
    Clips plan = QUADRUPED();
    plan.take(HUNTING());
    for (const auto& [name, clip] : plan) {
      if (name == "Stand") continue;
      out.emplace_back(name, clip.with({.fn = [fn = clip.fn, attack = name == "Attack", die = name == "Die"](APose& p, double t, double u, const A& a) {
        fn(p, t, u, a);
        soles(p);
        if (attack) within(p, a);
        if (die) p.shift("H", {.up = 0.12 * hold(t, 0.25, 0.5, 0.75, 1)});
      }}));
    }
    out.take(ownClips());
    return out;
  }();
  return all;
}
OwnClips sitting(double up) {
  const bool lap = up > 50;
  const auto go = [=](APose& p, const A& a, double k) {
    carried(p, a);
    seated(p, a, max(0, k), up);
    if (lap) arms(p, smoothstep(0.35, 0.95, k), {-26, 30, -38, -44}, {-20, 24, -36, -42}, 6);
    else propped(p, a, min(1, max(0, k)));
    p.level(0.9);
  };
  return {
    {"SitDown", own("Sit down", "rest", 1.5, false, [go](APose& p, double t, double, const A& a) { go(p, a, keys(t, {{0, 0}, {1.1, 1.03}, {1.5, 1}})); }, {.into = "Sit"})},
    {"Sit", own("Sit", "rest", 6, true, [=](APose& p, double t, double u, const A& a) {
      if (lap) {
        lounge(p, t, u, a, 1, up);
      } else {
        carried(p, a);
        p.spine({.arch = 1.4 * wave(u * 2), .left = 3 * wave(u)}).roll += 1.5 * wave(u);
        p.neck({.up = 3 * wave(u * 2), .left = 10 * wave(u + 0.05)});
        seated(p, a, 1, up);
        propped(p, a, 1);
        p.level(0.9).head({.left = 9 * wave(u), .tilt = 5 * wave(u + 0.3)});
      }
      p.ears({.turn = 16 * hold(t, 2, 2.2, 2.8, 3.1)}, 'L').ears({.back = 10 * hold(t, 4.1, 4.2, 4.6, 4.9)}, 'R');
      eyes(p, t, 0.8, 2.6, 5.1);
    })},
    {"StandUp", own("Stand up from sitting", "rest", 1.3, false, [go](APose& p, double t, double, const A& a) { go(p, a, keys(t, {{0, 1}, {1, -0.02}, {1.3, 0}})); }, {.into = "Idle"})},
  };
}
void lounge(APose& p, double, double u, const A& a, double much, double up) {
  carried(p, a);
  p.spine({.left = 4 * wave(u) * much}).roll += 2 * wave(u) * much;
  p.neck({.left = 12 * wave(u + 0.05) * much});
  seated(p, a, 1, up);
  p.level(0.9).head({.left = 10 * wave(u) * much, .tilt = 6 * wave(u + 0.3) * much});
  p.spine({.arch = 1.4 * wave(u * 2)});
  arms(p, 1, {-26, 30 + 2 * wave(u * 2), -38, -44}, {-20, 24 + 2 * wave(u * 2 + 0.2), -36, -42}, 6);
}
const Named<Gait>& URSID_GAITS() {
  static const Named<Gait> all{
    {"walk", {.time = 1.25, .stride = 1.62, .down = 0.66, .lift = {0.17, 0.13}, .flex = {58, 6}, .tip = 26, .out = -0.05, .bob = {.much = 0.02, .times = 2, .at = 0.12}, .sway = 0.065, .roll = 4.6, .bend = 8, .nod = {.much = 3.5, .times = 2, .at = 0.05}}},
    {"trot", {.time = 0.86, .stride = 2.1, .down = 0.46, .lift = {0.24, 0.18}, .tip = 30, .out = -0.03, .sway = 0.03, .roll = 3.4, .bend = 5}},
    {"canter", {.time = 0.62, .stride = 2.7, .tip = 32, .arch = {.much = 12, .at = 0}, .roll = 2.5}},
    {"gallop", {.time = 0.52, .stride = 3.6, .flex = {52, 26}, .curl = 55, .tip = 36, .bob = {.much = 0.085, .times = 1, .at = 0.88}, .pitch = {.much = 8, .at = 0.14}, .arch = {.much = 26, .at = 0.93}}},
    {"slink", {.time = 0.82, .carry = -0.3}},
    {"stalk", {.stride = 1.05, .carry = -0.16}},
    {"upright", {.time = 1.15, .stride = 0.86, .down = 0.64, .beats = {{"HL", 0}, {"HR", 0.5}, {"FL", 0.5}, {"FR", 0}}, .lift = 0.15, .flex = {0, 4}, .curl = 20, .tip = 20, .bob = {.much = 0.025, .times = 2, .at = 0.3}, .sway = 0.1, .roll = 6, .bend = 3}},
  };
  return all;
}
const OwnClips& FISHING() {
  static const OwnClips all{
    {"Fish", own("Watch for fish", "tricks", 5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // the head follows what goes by under it, and a paw is held ready
      const double l = keys(t, {{0, -10}, {0.9, 14}, {1.15, 20}, {2.3, 16}, {2.5, -4}, {3.6, -16}, {4.2, -14}, {5, -10}}), up = 0.5 + 0.5 * wave(u - 0.2);
      p.x -= 0.05 * up;
      p.neck({.left = l * 0.8});
      stoop(p, a, 1, 0.42 + 0.03 * wave(u * 2), 58);
      p.head({.left = l * 0.6, .tilt = l * 0.4}).breathe(u * 2, 0.6).ears({.back = -12});
      p.leg("FL", {.up = 0.2 * up, .flat = 1 - 0.8 * smoothstep(0, 0.4, up), .curl = 30 * up, .flex = 20 * up});
      eyes(p, t, 1.7, 3.9);
    })},
    {"FishStrike", own("Strike and catch", "tricks", 2.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double w = hold(t, 0, 0.42, 0.46, 0.62), s = hold(t, 0.46, 0.64, 0.95, 1.4), h = hold(t, 1.2, 1.6, 1.95, 2.35), sh = wave((t - 1.5) * 4.5) * hold(t, 1.5, 1.6, 1.8, 2.1);
      p.z += -0.1 * w + 0.22 * s;
      p.up += 20 * w;
      p.y += 0.1 * w;
      p.neck({.left = 14 * sh});
      stoop(p, a, 0.35 * w * (1 - s) + s, 0.02, 62);
      p.shift("F", {.ahead = 0.34 * s + 0.1 * w});
      p.leg("FL", {.up = 0.85 * hold(t, 0.1, 0.4, 0.5, 0.64), .flat = 1 - hold(t, 0.05, 0.3, 0.5, 0.66), .curl = 20 * w}).leg("FR", {.up = 0.6 * hold(t, 0.18, 0.44, 0.52, 0.66), .flat = 1 - hold(t, 0.1, 0.35, 0.52, 0.68), .curl = 20 * w});
      p.neck({.up = 14 * h}).head({.up = 12 * h, .tilt = 12 * sh});
      p.jaw(40 * hold(t, 0.4, 0.56, 0.62, 0.72) + 11 * hold(t, 0.7, 0.76, 1.9, 2.3)).ears({.back = 24 * s}).blink(0.6 * hold(t, 0.56, 0.62, 0.75, 0.9));
    }, {.marks = {{"splash", 0.62}, {"bite", 0.7}}})},
  };
  return all;
}
const OwnClips& BAMBOO() {
  static const OwnClips all{
    {"EatBamboo", own("Eat bamboo", "eat", 6, true, [](APose& p, double t, double u, const A& a) {
      lounge(p, t, u, a, 0.5, 66);
      // both paws bring the stalk to a corner of the mouth, pull at it, and go down with what is left while it chews
      const double up = hold(t, 0, 0.7, 3.2, 3.9), bite = hold(t, 0.8, 1, 1.15, 1.5) + hold(t, 2, 2.2, 2.35, 2.7), pull = hold(t, 1.1, 1.35, 1.5, 1.9) + hold(t, 2.3, 2.55, 2.7, 3.1);
      p.neck({.up = -8 * up, .left = 10 * pull}).head({.up = 5 * pull - 6 * up, .left = 9 * up, .tilt = 12 * up + 7 * pull});
      const Body b(p, a);
      const V3 body = p.skel.j("Body");
      const Vec3 m = b.nose(), low = b.at("Body", {0, body[1] - 0.2, body[2] + 0.12});
      const auto at = [&](double x, double y, double z, double lx, double ly, double lz) { return Vec3(lerp(low.x + lx, m.x + x, up), lerp(low.y + ly, m.y + y, up), lerp(low.z + lz, m.z + z, up)); };
      b.reach("FL", at(0.045, -0.045 - 0.07 * pull, 0.03 + 0.05 * pull, 0.07, 0.02, 0.07), {.curl = 34, .splay = 30}).reach("FR", at(-0.035, -0.11 - 0.07 * pull, 0.02 + 0.05 * pull, -0.06, -0.01, 0.075), {.curl = 34, .splay = 30});
      p.jaw(24 * bite + (1 - min(1, bite)) * (5 + 6 * wave(t * 2)) * smoothstep(0, 0.4, min(t, 6 - t) + 0.4)).ears({.back = 5 * wave(t * 2)});
      eyes(p, t, 1.4, 3.6, 5.2);
    })},
    {"Tumble", own("Somersault", "tricks", 2.8, false, [](APose& p, double t, double, const A& a) {
      // it goes as far as it rolls: `speed` carries it over the ground, and the pose makes good what a steady speed gets wrong
      const double D = 3.4, turn = keys(t, {{0.4, 0}, {1.15, 0.42}, {1.8, 0.95}, {2.05, 1.01}, {2.35, 1}}), slip = D * turn - (D / a.length) * t, c = hold(t, 0.1, 0.55, 1.5, 2.05), e = smoothstep(1.5, 2.1, t), w = hold(t, 0, 0.35, 0.4, 0.6);
      carried(p, a);
      p.z += slip;
      p.y -= 0.18 * w;
      p.up -= 10 * w + 360 * turn;
      p.spine({.arch = 46 * c}).hips(22 * c).neck({.up = -70 * c}).head({.up = -24 * c});
      p.up += 64 * e;
      p.spine({.arch = 22 * e}).hips(20 * e).neck({.up = -27 * e}).head({.up = -37 * e * 0.9});
      const double f = smoothstep(0.02, 0.14, turn), h = smoothstep(0.06, 0.2, turn);
      const auto j = [&](const V4& x, const V4& y) { return List<double>{lerp(x[0], y[0], e), lerp(x[1], y[1], e), lerp(x[2], y[2], e), lerp(x[3], y[3], e)}; };
      p.shift("*", {.ahead = slip});
      p.leg("FL", {.splay = 6, .free = h, .joints = j({36, 78, 6, -30}, {-26, 30, -38, -44})}).leg("FR", {.splay = 6, .free = h, .joints = j({28, 84, 6, -30}, {-20, 24, -36, -42})});
      p.leg("H", {.splay = 12 + 8 * e, .free = f, .joints = j({40, 34, -30, 0}, {-42, 58, -46, 0})});
      settle(p, a, max(e, smoothstep(0.06, 0.24, turn)));
      p.blink(0.9 * c).ears({.back = 10 * c});
    }, {.tempo = false, .speed = 3.4 / 2.8, .into = "Sit", .marks = {{"roll", 0.5}}})},
    {"Handstand", own("Handstand", "tricks", 3.8, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // forepaws planted, the hips thrown up over them, and there it stands with its hind legs in the air
      const double w = hold(t, 0, 0.38, 0.42, 0.7), k = max(0, keys(t, {{0.38, 0}, {1.05, 1.05}, {1.3, 0.97}, {1.55, 1}, {2.7, 1}, {3.35, 0}})), up = hold(t, 1, 1.4, 2.6, 2.9), land = hold(t, 3.25, 3.4, 3.45, 3.8), sway = wave((t - 1) * 0.9) * up;
      const Skel& s = p.skel;
      const V3 sh = s.j("LeftUpperArm"), el = s.j("LeftForearm"), wr = s.j("LeftHand"), ba = s.j("LeftPaw");
      p.y -= 0.14 * w + 0.1 * land;
      p.up -= 5 * w + 96 * k;
      p.spine({.arch = -14 * k + 4 * sway, .left = 4 * sway}).hips(-10 * k);
      p.neck({.up = 34 * k}).head({.up = 16 * k, .tilt = 6 * sway});
      const Vec3 now = Body(p, a).at("LeftUpperArm");
      const double long_ = hypot(sh[1] - el[1], sh[2] - el[2]) + hypot(el[1] - wr[1], el[2] - wr[2]) + (wr[1] - ba[1]);
      p.y += ((lerp(sh[1], ba[1] + 0.93 * long_, k) - now.y) / a.L) * smoothstep(0, 0.1, k);
      p.z += ((lerp(sh[2], ba[2] - 0.02, k) - now.z) / a.L) * smoothstep(0, 0.1, k);
      const double f = smoothstep(0.05, 0.4, k);
      p.leg("HL", {.splay = 16, .free = f, .joints = {-34 + 14 * sway, 26 + 10 * wave(t * 1.3) * up, -20, -10}}).leg("HR", {.splay = 20, .free = f, .joints = {10 - 14 * sway, 44 + 10 * wave(t * 1.3 + 0.3) * up, -20, -10}});
      p.shift("F", {.out = 0.06 * k});
      // (a cub's head is too big for its arms: it looks further up)
      const double low = Body(p, a).lowest();
      if (low < 0.03) p.neck({.up = 200 * (0.03 - low) * k}).head({.up = 120 * (0.03 - low) * k});
      p.jaw(8 * up).ears({.back = -8 * k});
      eyes(p, t, 1.6, 2.4);
    }, {.into = "Idle", .marks = {{"up", 1.1}, {"land", 3.3}}})},
  };
  return all;
}

}  // namespace fx::animals::ursids
