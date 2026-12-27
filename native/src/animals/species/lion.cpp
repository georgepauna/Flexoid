#include "../../core/prims.h"
#include "../clips/quadruped.h"
#include "../felids.h"
#include "../gait.h"
#include "../kit.h"
#include "../paint.h"
#include "../wear.h"

namespace fx::animals {

namespace {

using namespace quadruped_clips;
using namespace felids;

CatForm formOf(const Traits& t) { return formed(t, {.tail = {1, 0.9}}); }
/** How much mane there is, 0 for a lioness. */
double maneOf(const Traits& t) { return t.options["mane"] == "none" ? 0 : t.body["mane"]; }
/** A number by chance, 0 to 1. */
double rnd(double i) {
  const double v = sin(i * 127.1 + 11.7) * 43758.5453;
  return v - floor(v);
}

/** What the mane is drawn on: a body of hair round the neck, open at the face. */
void maneFlesh(Kit& k, const CatForm& F) {
  const double m = maneOf(k.traits);
  if (m < 0.05) return;
  const Str kind = k.opt("mane");
  const double hs = headOf(k.traits, F), thin = kind == "ruff" ? 0.62 : 1, low = kind == "crest" ? 0.35 : 1, g = sqrt(m) * thin;
  const V3 n1 = k.j("Neck1"), n2 = k.j("Neck2"), n3 = k.j("Neck3");
  k.flesh.tube({.part = "mane", .bones = {"Chest", "Neck1", "Neck2", "Neck3", "Head"}, .keys = {
    {.p = {0, n1[1] - 0.055, n1[2] - 0.085}, .r = {0.1 + 0.02 * g, 0.105 + 0.012 * g, 0.12 + 0.02 * g}},
    {.p = {0, n1[1] - 0.05, n1[2] - 0.01}, .r = {0.105 + 0.06 * g * low, 0.1 + 0.045 * g, 0.125 + 0.05 * g * low}},
    {.p = {0, n2[1] - 0.03, n2[2]}, .r = {0.1 + 0.074 * g * low, 0.09 + 0.06 * g, 0.115 + 0.062 * g * low}},
    {.p = {0, n3[1] - 0.012, n3[2]}, .r = {0.095 + 0.075 * g * low, 0.082 + 0.066 * g, 0.1 + 0.06 * g * low}},
    {.p = k.local("Head", hs)(0, 0.03, 0.012), .r = {0.086 * hs + 0.034 * g * low, 0.07 * hs + 0.038 * g, 0.07 * hs + 0.036 * g * low}},
  }, .k = 0.03});
}
/** The mane itself, lock by lock: from the shoulders forward, each row over the one behind it, the last a wreath round the face. */
void maneLocks(Kit& k, const CatForm& F) {
  const double m = maneOf(k.traits);
  if (m < 0.05) return;
  const Str kind = k.opt("mane");
  const auto h = k.local("Head", headOf(k.traits, F));
  const Vec3 n1 = v3(k.j("Neck1")), n2 = v3(k.j("Neck2")), n3 = v3(k.j("Neck3"));
  const bool top = kind == "crest", ruff = kind == "ruff";
  const double g = sqrt(m) * (ruff ? 0.75 : 1);
  struct Row { Vec3 c, axis; int count; double len, wide, out; Str on; };
  const List<Row> rows{
    {n1.clone().add({0, -0.05, -0.03}), {0, 0.35, 1}, 17, 0.115, 0.03, 0.3, "mane3"},
    {n1.clone().lerp(n2, 0.7).add({0, -0.035, 0}), {0, 0.4, 1}, 18, 0.125, 0.031, 0.38, "mane3"},
    {n2.clone().lerp(n3, 0.5).add({0, -0.02, 0}), {0, 0.4, 1}, 19, 0.12, 0.03, 0.46, "mane2"},
    {n3.clone().lerp(v3(h(0, 0.02, 0)), 0.5).add({0, -0.004, 0}), {0, 0.3, 1}, 20, 0.115, 0.029, 0.6, "mane2"},
    {v3(h(0, 0.026, 0.012)), {0, 0.12, 1}, 22, 0.105, 0.026, 0.74, "mane2"},
    {v3(h(0, 0.026, 0.052)), {0, 0.08, 1}, 23, 0.088, 0.022, 0.86, "mane1"},
  };
  for (int i = 0; i < static_cast<int>(rows.size()); i++) {
    const Row& r = rows[i];
    const Vec3 z = r.axis.clone().normalize(), up = Vec3(0, 1, 0).addScaledVector(z, -z.y).normalize(), x = Vec3().crossVectors(up, z).normalize();
    for (int j = 0; j < r.count; j++) {
      const double q = (j + (i % 2) * 0.5 + 0.35 * (rnd(i * 31 + j) - 0.5)) / r.count, a = q * PI * 2, below = -cos(a);
      const Vec3 d = up.clone().multiplyScalar(cos(a)).addScaledVector(x, sin(a));
      if (top && cos(a) < 0.55) continue;
      if (ruff && cos(a) > 0.5 && i != 2) continue;
      const Opt<Vec3> p = k.flesh.hit(r.c, d, 0.6);
      if (!p) continue;
      const double len = r.len * g * (1 + 0.45 * smoothstep(0.2, 1, below)) * (0.82 + 0.4 * rnd(i * 17 + j * 3)), out = r.out * (top ? 0.8 : 1);
      const Vec3 way = d.clone().multiplyScalar(out).addScaledVector(z, -(1 - out) - 0.12).add({0, -0.34 + 0.2 * max(0, -below), 0});
      k.lock(p->clone().addScaledVector(d, -0.014), way, {.len = len, .wide = r.wide * (0.75 + 0.25 * g) * (0.85 + 0.35 * rnd(i * 7 + j)), .thick = 0.42, .droop = 0.22 + 0.25 * max(0, d.x * d.x), .curl = 0.3 * (rnd(i * 5 + j * 11) - 0.5), .flat = Vec3().crossVectors(d, z), .points = 6, .on = r.on, .belly = 0.38});
    }
  }
  // what hangs from the chest, and of a barbary lion all the way along the belly
  const double cz = k.j("Chest")[2];
  if (!top && !ruff) k.shag([&](const ShagAt& q) { return (q.part == "mane" && q.n.y < -0.1 && q.n.z > -0.4) || (q.part == "trunk" && q.n.y < -0.2 && q.z > cz + 0.05) ? 0.8 : 0.0; },
    {.len = 0.1 * g, .wide = 0.024, .droop = 0.2, .points = 5, .on = "mane3", .gap = 0.042, .rise = 0.4, .way = [](const Vec3&, const Vec3&) { return Vec3(0, -1, -0.25); }});
  if (kind == "long") {
    k.shag([&](const ShagAt& q) { return q.part == "trunk" && q.round < -38 && q.z <= cz + 0.06 ? 0.95 : 0.0; },
      {.len = 0.1 * g, .wide = 0.024, .droop = 0.15, .points = 5, .on = "mane3", .gap = 0.036, .rise = 0.3, .way = [](const Vec3&, const Vec3& w) { return Vec3(w.x * 0.2, -1, -0.5); }});
    k.shag([](const ShagAt& q) { return q.part == "foreleg" && q.s < 0.5 && q.s > 0.12 && q.n.z < -0.3 ? 0.8 : 0.0; },
      {.len = 0.07 * g, .wide = 0.018, .on = "mane3", .gap = 0.032, .rise = 0.25, .way = [](const Vec3&, const Vec3&) { return Vec3(0, -1, -0.35); }});
  }
}

void flesh(Kit& k) {
  const CatForm F = formOf(k.traits);
  catFlesh(k, F);
  maneFlesh(k, F);
}

void parts(Kit& k) {
  const CatForm F = formOf(k.traits);
  catParts(k, F);
  maneLocks(k, F);
  catFur(k, F, (k.b("fur") - 0.3) * (k.opt("mane") == "long" ? 0 : 0.75));
  // the tuft at the end of the tail
  const List<Str>& tail = k.skel.roles.tail;
  const Str& tip = tail[tail.size() - 1];
  const Vec3 a = v3(k.j(tail[tail.size() - 2])), b = v3(k.j(tip)), d = (b - a).normalize(), end = b.clone().addScaledVector(d, 0.03 * k.b("tail"));
  for (int i = 0; i < 12; i++) {
    const double q = i * 2.4;
    Vec3 r(cos(q), sin(q), 0);
    r.addScaledVector(d, -r.dot(d)).normalize();
    k.lock(end.clone().addScaledVector(d, -0.05 * (i / 12.0)).addScaledVector(r, 0.008), d.clone().addScaledVector(r, 0.28 + 0.2 * (i % 3) * 0.5), {.len = 0.085 * (0.8 + 0.4 * rnd(i)), .wide = 0.02, .thick = 0.6, .droop = 0.1, .skin = k.on(tip), .on = "tuft"});
  }
  combed(k);
}

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const CatForm F = formOf(t);
  const HeadSpace& at = headSpace(t, F);
  const bool leg = p.part == "foreleg" || p.part == "hindleg" || p.part == "paw", face = p.part == "head" || p.part == "muzzle";
  const double wob = 24 * (noise(p.x, p.y, p.z, 0.06, t.seed) - 0.5);
  if (p.on == "mane1" || p.on == "mane2" || p.on == "mane3") {
    const double v = noise(p.x, p.y, p.z, 0.022, 9);
    p.set(c["mane"]).mix(c["maneDark"], p.on == "mane1" ? 0.1 : p.on == "mane2" ? 0.42 : 0.85).mix(c["coat"], (p.on == "mane1" ? 0.75 : 0.2) * edge(v, 0.58, 0.1)).tone(0.86 + 0.26 * v);
    return;
  }
  if (p.on == "fur") return void(p.set(c["light"]).mix(c["coat"], p.y > layOf(t, F).low + 0.075 ? 1 : 0.2));
  if (p.on == "tuft") return void(p.set(c["maneDark"]).mix(c["dark"], 0.4));
  if (catTags(p, c)) return;
  p.set(c["coat"]);
  // darker along the back, pale underneath, inside the legs and at the paws
  if (!leg && !face) p.mix(c["back"], 0.55 * edge(p.round + wob, 58, 16)).mix(c["light"], 0.85 * p.under(-34 + wob * 0.5, 14));
  if (leg) p.mix(c["light"], 0.6 * edge(-p.nx * p.side + wob * 0.012, 0.42, 0.3)).mix(c["light"], p.part == "paw" ? 0.35 : 0);
  if (t.pattern == "cub") p.mix(c["back"], 0.7 * spots(p, 0.042, 0.3, t.seed) * (leg ? 1 : p.part == "trunk" ? 1 - 0.6 * edge(p.round, 20, 30) : 0.5));
  // (as they were painted on the walls of caves: a dark mantle over the back with a clean lower edge)
  if (t.pattern == "mantle" && !face) p.mix(c["back"], 0.75 * edge(p.y + wob * 0.0009 + 0.03 * sin(p.z * 11), layOf(t, F).low + 0.115, 0.012) * (p.part == "tail" || p.part == "mane" ? 0 : 1));
  if (p.part == "mane" && (t.options["mane"] != "crest" || p.round > 52 + wob)) p.set(c["mane"]).mix(c["maneDark"], lerp(0.8, 0.25, p.s)).mix(c["coat"], edge(p.z + 0.03 * (noise(p.x, p.y, 0, 0.012, 2) - 0.5), at.h(0, 0, 0.052)[2], 0.006));
  if (p.part == "tail") p.mix(c["dark"], edge(p.s, 0.9, 0.05));
  catFace(p, c, at, F);
  if (p.on == "ear") p.mix(c["dark"], 0.9 * edge(noise(p.x, p.y, p.z, 0.02, 3) * 0.1 + 0.3, 0.2, 0.1));
}

OwnClips clips() {
  const Clips own{
    {"Call", clipOf("Roar", "voice", 5.2, false, [](APose& p, double t, double, const ClipContext& a) {
      carried(p, a);
      // a long breath in with the head down, the roar thrown out ahead, then the grunts, each shorter than the one before
      const double inn = hold(t, 0, 0.55, 0.7, 1.0), roar = hold(t, 0.72, 1.05, 2.35, 2.8), all = hold(t, 0.6, 1.05, 4.2, 5);
      double g = 0, loud = 1;
      for (const double s : {2.95, 3.4, 3.8, 4.15}) g += loud * hold(t, s, s + 0.11, s + 0.16, s + 0.36), loud -= 0.16;
      const double out = max(roar, g * 0.8);
      p.z += -0.05 * inn + 0.08 * roar + 0.03 * g;
      p.y -= 0.04 * all;
      p.up += -3 * inn + 4 * roar + 1.5 * g;
      p.spine({.arch = -9 * inn + 12 * roar + 9 * g});
      p.shift("FL", {.out = 0.05 * all, .ahead = 0.09 * all}).shift("FR", {.out = 0.05 * all, .ahead = -0.03 * all});
      p.neck({.up = -14 * inn - 5 * all + 8 * out}).head({.up = -8 * inn + 17 * roar + 11 * g + 0.7 * roar * wave(t * 11), .left = 5 * roar * wave((t - 0.8) * 0.45)});
      p.jaw(7 * inn + 45 * roar + 30 * g + 2.2 * roar * wave(t * 13));
      p.turn("Tongue", -14 * out);
      p.ears({.back = 30 * max(roar, g), .out = 12 * roar});
      p.blink(0.7 * roar + 0.4 * g);
      p.tail({.up = 12 * all, .sweep = 10 * all * wave(t * 0.6), .wave = 3, .at = t * 0.6});
      flick(p, 26 * g, 0);
    }, {.marks = {{"call", 0.85}}})},
    {"ShakeMane", clipOf("Shake its mane", "tricks", 1.9, false, [](APose& p, double t, double, const ClipContext& a) {
      carried(p, a);
      // from the head back along the neck to the shoulders, the hair always a little late
      const auto at = [&](double late) { return hold(t - late, 0.15, 0.4, 1, 1.5) * wave((t - late) * 4.2); };
      p.neck({.up = -12 * hold(t, 0, 0.3, 1.1, 1.6), .tilt = 26 * at(0.05)}).head({.up = 5 * hold(t, 0.1, 0.4, 1, 1.5), .tilt = 34 * at(0)});
      p.turn("Chest", 0, 0, 8 * at(0.11));
      p.x += 0.02 * at(0.1);
      p.shift("F", {.out = 0.06 * hold(t, 0, 0.25, 1.2, 1.7)});
      p.ears({.back = 24 * hold(t, 0.1, 0.35, 1.1, 1.5), .out = 20 * at(0.06)});
      p.blink(hold(t, 0.1, 0.25, 1.1, 1.4));
      p.jaw(6 * hold(t, 0.2, 0.4, 1, 1.3));
      p.tail({.sweep = 24 * at(0.2)});
    })},
    {"Parade", clipOf("Walk like a king", "move", "parade", true, [](APose& p, double, double u, const ClipContext& a) {
      carried(p, a, 0.15);
      p.neck({.up = 11});
      stride(p, a.gaits["parade"], u);
      p.hips(0, 4 * wave(u + 0.02), 3 * wave(u + 0.02));
      // the head rides level and turns slowly from one side to the other, over his land
      p.level(0.9).head({.left = 9 * wave(u)});
      p.spine({.twist = 3 * wave(u + 0.2)});
      p.tail({.up = 26, .curl = 16, .sweep = 20 * wave(u + 0.1), .wave = 7, .at = u, .turns = 0.5});
      p.ears({.back = -4});
      p.blink(0.22);
    })},
  };
  OwnClips all = CAT_CLIPS();
  all.take(bigCat());
  for (const auto& [name, clip] : own) all[name] = withBlades(clip);
  return all;
}

// ---- what it wears ----------------------------------------------------------------------------------------------------------------------------
void crown(Kit& k) {
  const Anchor& a = k.need("hat");
  const double r = a.r * 0.66, h = r * 0.52;
  const Mat4 m = seat(k, r * 0.92, {.ahead = -a.r * 0.06, .tilt = -9, .up = -r * 0.03});
  const Skin s = k.on(a.bone);
  const auto at = [&](double q, double y, double out = 0) { return Vec3(sin(q) * (r * (1 + 0.1 * y) + out), y * h, cos(q) * (r * (1 + 0.1 * y) + out)).applyMatrix4(m); };
  const auto out = [&](double q) { return Vec3(sin(q), -0.12, cos(q)).transformDirection(m); };
  lathe(k.sink("gold"), {{0.93 * r, 0 * h}, {1 * r, 0 * h}, {1.05 * r, 0.5 * h}, {1.1 * r, 1 * h}, {1.02 * r, 1 * h}, {0.97 * r, 0.5 * h}, {0.93 * r, 0 * h}}, m, s, {.cols = k.n(32)});
  for (const auto& [y, w] : {V2{0.05, 0.075}, V2{0.98, 0.055}}) hoop(k, "gold", filled(30, [&, y = y](int i) { return at((i / 30.0) * PI * 2, y, r * 0.02); }), r * w, s);
  k.bead("velvet", Vec3(0, h * 0.55, 0).applyMatrix4(m), {r * 0.96, r * 0.62, r * 0.96}, s, {.rows = 8, .cols = 16});
  const int n = 16;
  for (int i = 0; i < n; i++) {
    const bool long_ = i % 2 == 0;
    const double q = (double(i) / n) * PI * 2, len = r * (long_ ? (i == 0 ? 1.25 : 1) : 0.42);
    const Vec3 e = out(q), b = at(q, 0.8, -r * 0.02), up = Vec3(0, 1, 0).transformDirection(m), tip = b.clone().addScaledVector(up, len).addScaledVector(e, len * 0.3), mid = b.clone().lerp(tip, 0.5).addScaledVector(e, -len * 0.05);
    k.spike("gold", {b, mid, tip}, r * (long_ ? 0.27 : 0.15), s, {.tip = 0.24, .cols = 6, .flat = 0.45, .up = e, .steps = 5});
    if (long_) k.bead("pearl", tip, r * 0.125, s, {.rows = 5, .cols = 8});
    else gem(k, {at(q, 0.52, r * 0.05), e}, r * 0.09, s, {.stone = "pearl"});
  }
  gem(k, {at(0, 0.6, r * 0.07), out(0)}, r * 0.21, s, {.tall = 1.3});
}

void gorget(Kit& k) {
  const Anchor& a = k.need("neck");
  const double w = a.r * 0.58, t = a.r * 0.07;
  const auto skin = k.skinAt;
  k.strap("leather", a.at, a.ahead, {.wide = w * 1.14, .thick = t * 0.5, .skin = skin});
  const List<RingPoint> ring = rimmed(k, "enamel", "gold", a.at, a.ahead, {.wide = w, .thick = t, .off = t * 0.4, .skin = skin}, t * 0.8);
  const Vec3 z = a.ahead;
  const int n = 14;
  for (int i = 0; i < n; i++) {
    const RingPoint q = ringAt(ring, (i + 0.5) / n);
    const Skin s = skin(q.p);
    if (i == 6 || i == 7) continue;
    gem(k, {q.p.clone().addScaledVector(q.n, -t * 0.1), q.n}, w * 0.17, s, {.tall = 1.25});
  }
  // the medal on the breast: an eye with a slit of black enamel, rays round it
  const RingPoint low = ringAt(ring, 0.5);
  const Skin s = skin(low.p);
  const Vec3 c = low.p.clone().addScaledVector(low.n, t * 0.4);
  const Mat4 m = facing(c, low.n);
  const double R = w * 0.62;
  lathe(k.sink("gold"), turned(mapped(List<V2>{{0, 0.3}, {0.7, 0.34}, {0.95, 0.2}, {1, 0}, {0.9, -0.25}, {0, -0.25}}, [&](const V2& p) { return V2{p[0] * R, p[1] * R * 0.7}; })), m.clone().multiply(Mat4().makeRotationX(PI / 2)), s, {.cols = k.n(18)});
  for (int i = 0; i < 12; i++) {
    const double q = (i / 12.0) * PI * 2;
    const Vec3 d(cos(q), sin(q), 0);
    const auto ray = [&](double far) { return d.clone().multiplyScalar(far).applyMatrix4(m); };
    k.spike("gold", {ray(R * 0.8), ray(R * 1.1), ray(R * (i % 2 ? 1.28 : 1.45))}, R * 0.2, s, {.cols = 6, .flat = 0.45, .up = low.n, .steps = 3});
  }
  ball(k.sink("gem"), facing(c.clone().addScaledVector(low.n, R * 0.2), low.n, {R * 0.52, R * 0.52, R * 0.3}), s, {.rows = 7, .cols = k.n(12)});
  ball(k.sink("leather"), facing(c.clone().addScaledVector(low.n, R * 0.42), low.n, {R * 0.09, R * 0.4, R * 0.12}), s, {.rows = 6, .cols = 6});
  // drops along the lower edge, over the breast
  for (int i = -5; i <= 5; i++) {
    if (abs(i) < 2) continue;
    const RingPoint q = ringAt(ring, 0.5 + i * 0.043);
    const Vec3 e = q.p.clone().addScaledVector(z, -w * 0.5), d = z.clone().multiplyScalar(-0.75).add({0, -0.6, 0}).addScaledVector(q.n, 0.25).normalize();
    const Skin there = skin(q.p);
    k.cord("gold", {e, e.clone().addScaledVector(d, w * 0.16)}, t * 0.2, there, {.cols = 5});
    k.bead("gold", e.clone().addScaledVector(d, w * 0.27), {w * 0.075, w * 0.13, w * 0.075}, there, {.rows = 5, .cols = 7});
  }
}

void mantle(Kit& k) {
  const Anchor& g = k.need("girth");
  const double t = g.r * 0.05, fat = g.r * 0.12;
  const auto by = draped(k);
  const auto line = topLine(k, 0.02, 0.86, 9);
  const auto len = [&](double f) { return g.r * (2.95 - 0.5 * f - 0.7 * (1 - smoothstep(0, 0.22, f))); };
  const Sheet grid = over(k, [&] { return k.cover("velvet", line, {.reach = len, .off = t * 2.6 + 0.009 * k.b("fur"), .thick = t * 0.7, .rows = 18, .cols = 28, .flare = 0.16, .hem = "lining"}); }, 0.027);
  const int R = static_cast<int>(grid.size()) - 1, C = static_cast<int>(grid[0].size()) - 1;
  // the fur all round: a roll, with a black tail in it here and there
  List<Vec3> rim;
  for (int i = 0; i <= R; i++) rim.push_back(grid[i][0]);
  for (int j = 1; j <= C; j++) rim.push_back(grid[R][j]);
  for (int i = R - 1; i >= 0; i--) rim.push_back(grid[i][C]);
  for (int j = C - 1; j > 0; j--) rim.push_back(grid[0][j]);
  const int around = static_cast<int>(rim.size());
  sweep(k.sink("fur"), rim, [&](double f) {
    const double e = f * around, front = smoothstep(R - 1, R + 1, e) * smoothstep(R + C + 1, R + C - 1, e);
    return fat * (0.92 + 0.16 * rnd(floor(e * 1.7))) * (1 + 0.5 * front);
  }, by, {.closed = true, .cols = 8});
  for (int i = 0; i < around; i += 3) {
    const Vec3 p = rim[i], c = (rim[(i + 1) % around] - p).normalize();
    const Onto on = k.flesh.onto(p, true);
    const Vec3 n = (p - on.p).lengthSq() > 1e-7 ? (p - on.p).normalize() : on.n;
    const double big = i > R && i < R + C ? 1.45 : 1;
    k.lock(p.clone().addScaledVector(n, fat * 0.72 * big), Vec3(0, -1, 0).addScaledVector(c, 0.2).addScaledVector(n, 0.12), {.len = fat * 1.5, .wide = fat * 0.3, .thick = 0.5, .skin = by(p), .points = 4, .sink = "spot"});
  }
  // the clasps on the shoulders and a chain of rings from one to the other
  const Vec3 L = grid[R][toInt(fx::round(C * 0.12))], Rr = grid[R][toInt(fx::round(C * 0.88))];
  const auto nx = [](const Vec3& p) { return Vec3(sign(p.x), 0.15, 0.45).normalize(); };
  for (const Vec3& p : {L, Rr}) {
    const Vec3 n = nx(p);
    gem(k, {p.clone().addScaledVector(n, fat * 1.1), n}, fat * 1.0, k.trunkAt(p), {.stone = "velvet"});
  }
  const Vec3 from = L.clone().addScaledVector(nx(L), fat * 0.9), to = Rr.clone().addScaledVector(nx(Rr), fat * 0.9);
  const int links = 19;
  const double cy = k.j("Chest")[1], cz = k.j("Chest")[2];
  List<Vec3> pts;
  for (int i = 0; i <= links; i++) {
    const double f = double(i) / links, q = lerp(-1, 1, f), y = lerp(from.y, to.y, f) - g.r * 0.42 * (1 - q * q), a = -q * PI * 0.5;
    const Vec3 dir(sin(a), 0, cos(a));
    const Opt<Vec3> p = k.flesh.hit({0, min(y, cy + 0.02), cz + 0.05}, dir, 0.6);
    Vec3 v = p ? p->clone().addScaledVector(dir, t * 1.2) : from.clone().lerp(to, f);
    v.y = y;
    pts.push_back(i == 0 ? from : i == links ? to : v.lerp(f < 0.5 ? from : to, pow(abs(q), 6)));
  }
  const Curve w = curve(pts);
  const double size = w(0).distanceTo(w(1.0 / links)) * 0.62;
  for (int i = 0; i < links; i++) {
    const double f = (i + 0.5) / links;
    const Vec3 p = w(f), d = w(min(1, f + 0.02)).sub(w(max(0, f - 0.02))).normalize();
    const Onto on = k.flesh.onto(p);
    const Vec3 side = i % 2 ? on.n : Vec3().crossVectors(d, on.n).normalize();
    const auto link = filled(10, [&](int j) { const double q = (j / 10.0) * PI * 2; return p.clone().addScaledVector(d, cos(q) * size).addScaledVector(side, sin(q) * size * 0.62); });
    hoop(k, "gold", link, size * 0.2, k.trunkAt(p), 5);
  }
}

void armour(Kit& k) {
  const Anchor& g = k.need("girth");
  const double t = g.r * 0.045, fur = 0.004 * k.b("fur");
  const auto line = topLine(k, 0.1, 0.84, 9);
  const Curve way = curve(line);
  const int n = 7;
  over(k, [&] { return k.cover("quilt", line, {.reach = [&](double f) { return g.r * (2.1 - 0.5 * f); }, .off = t * 0.6 + fur, .thick = t, .rows = 16, .flare = 0.1, .hem = "leather"}); });
  const auto rivet = [&](std::string_view channel, const Vec3& p, const Vec3& dir, const Size3& size, const Vec3& on, int rows, int cols) { ball(k.sink(channel), facing(p, dir, size), k.trunkAt(on), {.rows = rows, .cols = cols}); };
  // from the hips forward, so that each lies over the one behind it
  constexpr double arcs[n]{66, 76, 84, 88, 88, 80, 66};
  for (int i = 0; i < n; i++) {
    const double f = (i + 0.5) / n, wide = (way(0).distanceTo(way(1)) / n) * 1.4;
    const Vec3 p = way(f), z = way(min(1, f + 0.05)).sub(way(max(0, f - 0.05))).normalize();
    const auto e = lame(k, "steel", p, z, {.wide = wide, .thick = t * 0.85, .arc = {-arcs[i], arcs[i]}, .off = t * 2.3 + fur, .lift = t * 1.7, .limbs = true, .rim = "gold", .skin = k.trunkAt});
    for (const double q : {0.05, 0.5, 0.95}) {
      const RingPoint& v = e[toInt(fx::round(q * (double(e.size()) - 1)))];
      rivet("gold", v.p.clone().addScaledVector(v.n, t * 0.7), v.n, {t * 1.25, t * 1.25, t * 0.8}, v.p, 4, 7);
    }
  }
  // a peytral before the breast, from shoulder to shoulder
  const auto breast = breastband(k, "leather", k.j("Chest")[1] - g.r * 0.12, 112, {.wide = g.r * 0.36, .thick = t, .off = t * 0.5 + fur});
  for (const double f : {0.2, 0.32, 0.44, 0.56, 0.68, 0.8}) {
    const RingPoint& q = breast[toInt(fx::round(f * (double(breast.size()) - 1)))];
    rivet("steel", q.p, q.n, {g.r * 0.15, g.r * 0.17, t * 1.1}, q.p, 5, 9);
    rivet("gold", q.p.clone().addScaledVector(q.n, t), q.n, {t * 1.1, t * 1.1, t * 0.7}, q.p, 4, 7);
  }
  // two girths, with their buckles on the left
  for (const auto& [z, y] : {V2{g.at.z - 0.02, 0}, V2{k.j("Loin")[2] + 0.02, 0.01}}) {
    const RingPoint b = ringAt(k.strap("leather", {0, g.at.y + y, z}, {0, 0, 1}, {.wide = g.r * 0.24, .thick = t, .off = t * 1.4}), 0.36);
    buckle(k, "gold", b, g.r * 0.27, {0, 1, 0}, k.trunkAt(b.p));
  }
  // the shoulder guards: three scales, the upper over the lower
  k.sides([&](int x, const Str& side) {
    const V3 arm = k.j("LeftUpperArm");
    const Vec3 top(arm[0] * x, arm[1] + g.r * 0.36, arm[2] - 0.045);
    for (int i = 2; i >= 0; i--) {
      const Vec3 c = top.clone().add({0, -g.r * 0.4 * i, 0.006 * i}), p = k.flesh.hit({0, c.y, c.z}, {double(x), 0, 0.12}, 0.6).value_or(c), nrm = Vec3(x, 0.32 - 0.2 * i, 0.14).normalize();
      const Skin s = k.on(side + (i == 2 ? "UpperArm" : "Blade"));
      const double w = g.r * (0.72 - 0.1 * i);
      const Mat4 m = facing(p.clone().addScaledVector(nrm, t * (1.6 + 1.5 * (2 - i))), nrm);
      sheet(k.sink("steel"), 6, k.n(16), [&](double u, double v, Vec3& o) { const double q = u * PI * 2; o.set(cos(q) * w * v, sin(q) * w * 0.86 * v, g.r * 0.2 * (1 - v * v)).applyMatrix4(m); }, [&] { return s; }, nrm, true);
      hoop(k, "gold", round(m, w, 0.86, 20), t * 0.7, s, 6);
      if (!i) gem(k, {Vec3(0, 0, g.r * 0.2).applyMatrix4(m), nrm}, t * 3, s, {.stone = "gold"});
    }
  });
}

void tailrings(Kit& k) {
  const double w = 0.026;
  OnTail q;
  int i = 0;
  for (const double f : k.b("tail") < 0.5 ? List<double>{0.62, 0.8} : List<double>{0.42, 0.54, 0.66}) {
    q = tailBand(k, "gold", f, i == 1 ? w * 1.5 : w, 0.0065);
    if (i++ == 1) for (const double a : {0.0, 0.25, 0.5, 0.75}) gem(k, ringAt(q.ring, a), 0.0095, q.skin);
  }
  // a little chain with a bell
  const RingPoint last = ringAt(q.ring, 0.5);
  for (int l = 0; l < 4; l++) {
    const Vec3 p = last.p.clone().add({0, -0.009 * (l + 0.5), 0}), x = l % 2 ? Vec3(1, 0, 0) : Vec3(0, 0, 1);
    hoop(k, "gold", filled(8, [&](int j) { const double a = (j / 8.0) * PI * 2; return p.clone().add({0, cos(a) * 0.0065, 0}).addScaledVector(x, sin(a) * 0.004); }), 0.0016, q.skin, 5);
  }
  const Vec3 b = last.p.clone().add({0, -0.049, 0});
  k.bead("gold", b, 0.0125, q.skin, {.rows = 7, .cols = 10});
  k.bead("gem", b.clone().add({0, -0.011, 0}), 0.0042, q.skin, {.rows = 4, .cols = 6});
}

List<WearDef> wardrobe() {
  const ChannelLook gold{"metal", "#dcab37"};
  return {
    {.id = "lion-crown", .label = "Sun crown", .about = "A hoop of beaten gold with long and short rays, a red stone over the brow and velvet inside.", .slot = "head",
     .channels = {{"gold", gold}, {"velvet", {"cloth", "#7c1f33"}}, {"gem", {"plastic", "#c22a3a"}}, {"pearl", {"plastic", "#f2e9d8"}}}, .for_ = CATS(), .build = crown},
    {.id = "lion-gorget", .label = "Royal collar", .about = "A broad gold collar in three bands, set with blue stones, a lion's-eye medal and drops of gold at its lower edge.", .slot = "neck",
     .channels = {{"gold", gold}, {"enamel", {"plastic", "#23577f"}}, {"gem", {"plastic", "#e08a2c"}}, {"leather", {"leather", "#5a2c22"}}}, .for_ = CATS(), .build = gorget},
    {.id = "lion-mantle", .label = "King's mantle", .about = "A heavy velvet cloak edged with spotted white fur, lying from the shoulders over the rump, a chain across the breast.", .slot = "back",
     .channels = {{"velvet", {"cloth", "#8a2036"}}, {"lining", {"cloth", "#d9b45c"}}, {"fur", {"fur", "#f3eee2"}}, {"spot", {"fur", "#2a2224"}}, {"gold", gold}}, .for_ = CATS(), .build = mantle},
    {.id = "lion-armour", .label = "War plates", .about = "Six plates of steel over the back that slide over one another, shoulder guards with a gold rim, all on a quilted cloth with two girths.", .slot = "body",
     .channels = {{"steel", {"metal", "#8f979e"}}, {"gold", {"metal", "#c99a3a"}}, {"quilt", {"cloth", "#6b2a2a"}}, {"leather", {"leather", "#4c3122"}}}, .for_ = CATS(), .build = armour},
    {.id = "lion-tailrings", .label = "Rings on the tail", .about = "Three gold bands on the tail, the middle one with a stone, and a little chain with a bell.", .slot = "tail",
     .channels = {{"gold", gold}, {"gem", {"plastic", "#2f8f83"}}}, .for_ = CATS(), .build = tailrings},
  };
}

SpeciesDef lion() {
  Rec<SliderDef> sliders = CAT_SLIDERS();
  sliders["mane"] = {"Mane", 0, 1.6};
  Rec<Gait> gaits = CAT_GAITS();
  gaits["parade"] = gaits["walk"].with({.time = 1.5, .stride = 1.5, .lift = {0.2, 0.12}, .carry = 0.01, .sway = 0.05, .roll = 4.5, .bend = 7.5});
  return {
    .id = "lion",
    .label = "Lion",
    .about = "The great cat of the open plain, with a mane and a voice.",
    .group = "savanna",
    .plan = "quadruped",
    .scale = 2,
    .sliders = sliders,
    .options = {{"mane", {"Mane", {"full", "long", "ruff", "crest", "none"}}}},
    .patterns = {"plain", "cub", "mantle"},
    .colors = {{"coat", "#cf9f5a"}, {"back", "#a8763c"}, {"dark", "#33211a"}, {"light", "#f3e4c4"}, {"mane", "#a4622a"}, {"maneDark", "#4d2a1a"}, {"eyes", "#e0a033"}, {"nose", "#7a453c"}, {"earIn", "#d8b592"}, {"mouth", "#7a2a30"}, {"tongue", "#d9737a"}},
    .breeds = {
      {"lion", {.label = "Lion", .about = "A male in his best years, with a full mane.", .body = {{"bulk", 1.12}, {"head", 1.05}, {"withers", 1.15}}}},
      {"lioness", {.label = "Lioness", .about = "Lean and quick, the hunter of the pride.", .size = 0.88, .options = {{"mane", "none"}}}},
      {"cub", {.label = "Lion cub", .about = "All paws and ears.", .size = 0.38, .body = {{"head", 1.38}, {"legs", 0.76}, {"trunk", 0.78}, {"neck", 0.72}, {"muzzle", 0.58}, {"paws", 1.3}, {"eyes", 1.25}, {"tail", 0.72}, {"fur", 0.8}, {"bulk", 1.05}, {"withers", 0.85}}, .options = {{"mane", "none"}}, .pattern = "cub", .colors = {{"eyes", "#a98a4a"}}}},
      {"young", {.label = "Young male", .about = "Not yet a king: a crest where the mane will be.", .size = 0.92, .body = {{"mane", 0.75}, {"bulk", 0.96}, {"legs", 1.05}, {"paws", 1.1}}, .options = {{"mane", "crest"}}, .colors = {{"mane", "#b57a3c"}, {"maneDark", "#7a4a28"}}}},
      {"white", {.label = "White lion", .about = "Cream and ivory, with pale blue eyes.", .body = {{"bulk", 1.08}, {"head", 1.05}, {"withers", 1.12}, {"mane", 0.9}}, .colors = {{"coat", "#f0e5cf"}, {"back", "#d9c8a8"}, {"light", "#fffaf0"}, {"mane", "#e9d6b0"}, {"maneDark", "#bfa277"}, {"dark", "#5a4636"}, {"eyes", "#86b9dc"}, {"nose", "#c98a7e"}, {"earIn", "#ecd0bd"}}}},
      {"barbary", {.label = "Barbary lion", .about = "The great dark mane of the north, down over the shoulders and along the belly.", .size = 1.1, .body = {{"bulk", 1.26}, {"mane", 1.38}, {"head", 1.08}, {"withers", 1.2}, {"legs", 0.95}, {"fur", 0.7}}, .options = {{"mane", "long"}}, .colors = {{"coat", "#b9874c"}, {"back", "#8f6233"}, {"mane", "#6d4022"}, {"maneDark", "#241712"}, {"eyes", "#d99a36"}}}},
      {"cave", {.label = "Cave lion", .about = "Taller and leaner than any alive, pale as winter, with a ruff for a mane.", .size = 1.18, .body = {{"legs", 1.16}, {"bulk", 1.02}, {"mane", 0.7}, {"fur", 1.4}, {"head", 1.04}, {"withers", 1.3}, {"muzzle", 1.12}, {"waist", 0.9}, {"ears", 0.85}, {"paws", 1.1}}, .options = {{"mane", "ruff"}}, .pattern = "mantle", .colors = {{"coat", "#cbb893"}, {"back", "#8f7a5a"}, {"light", "#f2ead6"}, {"mane", "#a08a66"}, {"maneDark", "#6d5a40"}, {"dark", "#3a2f26"}, {"eyes", "#cfa95a"}}}},
    },
    .skeleton = [](const Traits& t) { return catSkeleton(t, formOf(t)); },
    .jawOpen = 8,
    .flesh = flesh,
    .paint = paint,
    .fur = FurLook{.len = 0.045, .gap = 0.012, .much = 0.16, .dark = 0.32, .light = 0.16},
    .parts = parts,
    .under = {.options = {{"mane", "none"}}},
    .channels = CAT_CHANNELS(),
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] - 0.02 && y > k.j("Head")[1] - 0.12 ? 2.0 : 1.0; },
    .manner = {.neck = 2, .head = -4, .tail = -4, .tailRun = 30, .wag = 8, .wagRate = 0.4, .graze = 42},
    .gaits = gaits,
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_lion() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::lion());
}
}  // namespace fx
