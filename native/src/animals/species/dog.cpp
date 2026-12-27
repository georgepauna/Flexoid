#include "../../core/prims.h"
#include "../clips/quadruped.h"
#include "../gait.h"
#include "../kit.h"
#include "../paint.h"
#include "../wear.h"

namespace fx::animals {

namespace {

using namespace quadruped_clips;

/** A shepherd's bones as it stands, in metres: 61 cm at the withers. The other breeds are these with other proportions. */
const QuadJoints& JOINTS() {
  static const QuadJoints q{
    .body = {0.5, -0.02}, .loin = {0.515, -0.12}, .hips = {0.52, -0.235}, .chest = {0.49, 0.1},
    .neck = {{0.55, 0.195}, {0.615, 0.248}, {0.675, 0.29}}, .head = {0.727, 0.325}, .jaw = {0.712, 0.375},
    .fore = {.x = 0.084, .foot = 0.078, .blade = {0.58, 0.15}, .shoulder = {0.42, 0.235}, .elbow = {0.315, 0.15}, .wrist = {0.12, 0.165}, .ball = {0.028, 0.188}},
    .hind = {.x = 0.084, .foot = 0.09, .hip = {0.475, -0.235}, .knee = {0.305, -0.15}, .hock = {0.158, -0.322}, .ball = {0.028, -0.292}},
    .eye = {0.0365, 0.788, 0.43},
  };
  return q;
}
/** Tails as they are carried: hanging in a bow, in a ring over the back, or straight up. */
const List<YZ>& TAILS(std::string_view name) {
  static const Named<List<YZ>> all{
    {"sabre", {{0.545, -0.325}, {0.505, -0.39}, {0.44, -0.44}, {0.365, -0.47}, {0.29, -0.485}, {0.215, -0.48}}},
    {"curled", {{0.56, -0.315}, {0.625, -0.362}, {0.7, -0.357}, {0.747, -0.3}, {0.738, -0.232}, {0.682, -0.2}}},
    {"upright", {{0.555, -0.315}, {0.615, -0.35}, {0.68, -0.365}, {0.745, -0.365}, {0.805, -0.355}, {0.86, -0.335}}},
  };
  const auto* t = all.find(name);
  return t ? *t : all.at("sabre");
}
/** Where the bones of an ear lie, by how it is worn: from the head's joint, before the head has its size. */
const List<V3>& EARS(std::string_view name) {
  static const Named<List<V3>> all{
    {"pricked", {{0.042, 0.09, 0.012}, {0.052, 0.14, 0.006}, {0.056, 0.2, 0.012}}},
    {"folded", {{0.044, 0.092, 0.012}, {0.062, 0.12, 0.03}, {0.072, 0.09, 0.07}}},
    {"hanging", {{0.056, 0.088, 0.012}, {0.084, 0.03, 0.03}, {0.08, -0.06, 0.05}}},
    {"rose", {{0.046, 0.088, 0.008}, {0.064, 0.098, -0.025}, {0.068, 0.075, -0.06}}},
  };
  const auto* e = all.find(name);
  return e ? *e : all.at("pricked");
}

/** What the flesh, the coat and the parts of one dog all have to know: its joints, and how its head is made (lengths there are times `hs`, from the head's joint). */
struct Build { QuadJoints q; double hs; V3 nose; double base, long_, wide, deep, short_, lip; V3 corner; double under, back, breast; };
const Build& build(const Traits& t) {
  return t.kept.get<Build>([&] {
    const auto& b = t.body;
    const auto [hy, hz] = JOINTS().head;
    const double hs = 1.28 * b["head"] * (1 + 0.2 * t.toon), short_ = max(0.0, 1 - b["muzzle"]), long_ = 0.028 + 0.102 * b["muzzle"], base = 0.098 - 0.012 * short_;
    QuadJoints from = JOINTS();
    from.tail = TAILS(t.options["tail"]);
    for (const auto& [x, y, z] : EARS(t.options["ears"])) from.ear.push_back({x, hy + y, hz + z});
    QuadJoints q = shaped(from, {.legs = b["legs"], .trunk = b["trunk"], .neck = b["neck"], .tail = b["tail"], .head = hs, .wide = 0.7 + 0.3 * b["bulk"]});
    // (on short legs a tail hangs only as far as there is room for it)
    const double root = q.tail[0][0];
    double end = INF;
    for (const YZ& p : q.tail) end = min(end, p[0]);
    const double room = min(1.0, (root - 0.075) / max(0.01, root - end));
    for (YZ& p : q.tail) if (p[0] < root) p[0] = root + (p[0] - root) * room;
    // (a short nose sits high between the eyes, and the jaw comes out under it)
    return Build{.q = q, .hs = hs, .nose = {0, 0.02 + 0.036 * short_, base + long_}, .base = base, .long_ = long_, .wide = (0.8 + 0.2 * b["jowls"]) * (1 + 0.28 * short_), .deep = 0.98 + 0.16 * b["jowls"], .short_ = short_, .lip = 0.009 * b["jowls"], .corner = {0, -0.008, base - 0.006}, .under = max(0.0, b["jowls"] - 1.3) * short_ * 0.03, .back = q.chest[0] + 0.12, .breast = q.chest[0] - 0.045};
  });
}
/** Half as far as the lips are apart, so far ahead of the corner. */
double lips(double f) { return 0.00275 + 0.0787 * f; }
/** Where the slit of the mouth is at a place ahead on the head (`z`, from its joint): the middle of it, or its upper (1) and its lower (-1) lip as the dog is modelled. */
double slit(const Build& m, double z, int side = 0) {
  const double long_ = m.nose[2] - m.corner[2], f = max(0.0, z - m.corner[2]), u = f / (1.6 * long_);
  return m.corner[1] - (0.006 * f) / long_ - m.lip * 4 * u * (1 - u) + side * lips(f);
}
/** The coat's hair, by how long its slider has it. */
double furOf(const Kit& k) { const Str coat = k.opt("coat"); return coat == "short" || coat == "curly" ? 0 : k.b("fur"); }

/** The head: a skull, cheeks and brows, the step down to the muzzle, upper lips that hang over a jaw of its own. */
void face(Kit& k, const Build& m, const Kit::Local& h) {
  Flesh& f = k.flesh;
  const double hs = m.hs, base = m.base, long_ = m.long_, wide = m.wide, deep = m.deep, jw = k.b("jowls"), ny = m.nose[1], nz = m.nose[2];
  const auto S = [&](double x, double y, double z) { return Radius(x * hs, y * hs, z * hs); };
  f.ball({.part = "head", .bone = "Head", .at = h(0, 0.05, 0.043), .r = S(0.069, 0.062, 0.084), .k = 0.03 * hs});
  f.tube({.part = "muzzle", .bones = {"Head"}, .keys = {
    {.p = h(0, 0.024, base - 0.025), .r = S(0.052 * wide, 0.04, 0.036 * deep)},
    {.p = h(0, 0.4 * ny + 0.009, base + 0.4 * long_), .r = S(0.039 * wide, 0.033, 0.033 * deep)},
    {.p = h(0, ny - 0.011, nz - 0.013), .r = S(0.032 * wide, 0.027, 0.032 * deep)},
  }, .k = 0.022 * hs, .e = 2.7, .cap = 0.7});
  f.tube({.part = "jaw", .bones = {"Jaw"}, .keys = {
    {.p = h(0, -0.018, base - 0.04), .r = S(0.044 * wide, 0.018, 0.022)},
    {.p = h(0, slit(m, base + 0.45 * long_, -1) - 0.01, base + 0.45 * long_), .r = S(0.028 * wide, 0.016, 0.014 * deep)},
    {.p = h(0, slit(m, nz - 0.018, -1) - 0.008, nz - 0.018 + m.under), .r = S(0.0235 * wide, 0.015, 0.0115 * deep)},
  }, .k = 0.014 * hs, .e = 2.4, .cap = 0.8});
  f.both([&] {
    f.ball({.part = "head", .bone = "Head", .at = h(0.04, 0.016, 0.05), .r = S(0.032, 0.042, 0.046), .k = 0.028 * hs});
    // the upper lips: round at the nose, hanging at the corners
    f.ball({.part = "muzzle", .bone = "Head", .at = h(0.017 * wide, ny * 0.35 - 0.004, base + 0.72 * long_), .r = S(0.0195 * wide, 0.02 * deep, 0.02 + 0.2 * long_), .k = 0.01 * hs});
    if (jw > 1.1) f.ball({.part = "muzzle", .bone = "Head", .at = h(0.032 * wide, -0.008, base + 0.12 * long_), .r = S(0.014, 0.014 + 0.013 * (jw - 1), 0.024), .k = 0.014 * hs});
    // the brow, and the eye let in under it
    f.ball({.part = "head", .bone = "Head", .at = h(0.031, 0.09, 0.094), .r = S(0.023, 0.012, 0.022), .k = 0.022 * hs, .turn = {0, 0, -18}});
    const auto [ex, ey, ez] = k.j("LeftEye");
    f.dig({.cut = "socket", .at = {ex + 0.002 * hs, ey, ez + 0.004 * hs}, .r = 0.0185 * hs, .k = 0.01 * hs});
  });
  f.mouth({.corner = h(m.corner[0], m.corner[1], m.corner[2]), .tip = h(0, -0.014, nz), .open = 9, .gap = 0.0055 * hs, .sag = m.lip * hs});
  // the folds of a short face: a rope over the nose, frowns on the forehead
  if (m.short_ > 0.4) f.both([&] {
    f.crease({h(-0.004, 0.083, base + 0.014), h(0.022, 0.07, base + 0.022), h(0.043, 0.03, base + 0.008), h(0.062, -0.012, base - 0.014)}, 0.0085 * hs, 0.0075 * hs);
    f.crease({h(0.004, 0.1, 0.108), h(0.02, 0.112, 0.094), h(0.042, 0.106, 0.076)}, 0.006 * hs, 0.005 * hs);
    f.crease({h(0.054, 0.052, 0.082), h(0.066, 0.02, 0.066), h(0.06, -0.022, 0.05)}, 0.008 * hs, 0.005 * hs);
  });
}

constexpr V3 BRACELET{0.05, 0.055, 0.052};
/** A paw: a pad with four toes let into its front. */
void paw(Flesh& f, const V3& at, const Str& bone, double thin) {
  const auto [x, y, z] = at;
  f.ball({.part = "paw", .bone = bone, .at = {x, y - 0.001, z + 0.006}, .r = {0.036 * thin, 0.027, 0.042}, .k = 0.014});
  for (const auto& [dx, dz] : {V2{-0.027, 0.024}, V2{-0.0095, 0.036}, V2{0.0095, 0.036}, V2{0.027, 0.024}}) f.ball({.part = "paw", .bone = bone, .at = {x + dx * thin, y - 0.01, z + dz}, .r = {0.0118 * thin, 0.0165, 0.02}, .k = 0.004});
}
/** The four legs: a flat shoulder and a round haunch that run into the trunk, dry bones under them, big paws. */
void legs(Kit& k, double w, double thin, double fat) {
  Flesh& f = k.flesh;
  f.both([&] {
    const V3 sh = k.j("LeftUpperArm"), el = k.j("LeftForearm"), wr = k.j("LeftHand"), ba = k.j("LeftPaw"), hp = k.j("LeftThigh"), kn = k.j("LeftShin"), ho = k.j("LeftFoot"), bt = k.j("LeftToe");
    const auto mid = [](const V3& a, const V3& b, double v) { return V3{lerp(a[0], b[0], v), lerp(a[1], b[1], v), lerp(a[2], b[2], v)}; };
    const auto plus = [](const V3& a, double x, double y, double z) { return V3{a[0] + x, a[1] + y, a[2] + z}; };
    f.limb("fore", 0.04, [&] {
      f.tube({.part = "foreleg", .bones = {"LeftBlade", "LeftUpperArm", "LeftForearm", "LeftHand", "LeftPaw"}, .keys = {
        {.p = {sh[0] * 0.72, sh[1] + 0.115, sh[2] - 0.09}, .r = {0.034 * w + fat, 0.052}},
        {.p = {sh[0] * 0.96, sh[1] + 0.012, sh[2] - 0.035}, .r = {0.046 * w + fat, 0.06}},
        {.p = plus(el, 0, 0.012, 0.004), .r = {0.038 * thin + fat, 0.047, 0.05}},
        {.p = plus(mid(el, wr, 0.42), 0, 0, 0.004), .r = {0.031 * thin, 0.034 * thin, 0.036 * thin}},
        {.p = wr, .r = {0.0275 * thin, 0.028 * thin, 0.03 * thin}},
        {.p = plus(ba, 0, 0.034, -0.006), .r = 0.0255 * thin},
      }, .k = 0.02, .side = {1, 0, 0}});
      paw(f, ba, "LeftPaw", thin);
      if (k.opt("coat") == "curly") f.ball({.part = "curl", .bone = "LeftForearm", .at = plus(wr, 0, 0.035, 0), .r = BRACELET, .k = 0.004});
    });
    f.limb("hind", 0.045, [&] {
      f.tube({.part = "hindleg", .bones = {"LeftThigh", "LeftShin", "LeftFoot", "LeftToe"}, .keys = {
        {.p = {hp[0] * 0.78, hp[1] + 0.012, hp[2] + 0.005}, .r = {0.054 * w + fat, 0.088, 0.085}},
        {.p = plus(mid(hp, kn, 0.55), -0.006, 0, -0.014), .r = {0.054 * w + fat, 0.08, 0.088}},
        {.p = plus(kn, 0, 0.004, -0.024), .r = {0.042 * thin + fat, 0.056, 0.064}},
        {.p = plus(mid(kn, ho, 0.45), 0, 0, -0.004), .r = {0.032 * thin, 0.038 * thin, 0.046 * thin}},
        {.p = plus(ho, 0, 0.012, 0.004), .r = {0.0215 * thin, 0.024 * thin, 0.028 * thin}},
        {.p = mid(ho, bt, 0.55), .r = {0.0225 * thin, 0.0225 * thin, 0.024 * thin}},
        {.p = plus(bt, 0, 0.022, -0.004), .r = 0.0255 * thin},
      }, .k = 0.02, .side = {1, 0, 0}});
      paw(f, bt, "LeftToe", thin);
      if (k.opt("coat") == "curly") f.ball({.part = "curl", .bone = "LeftFoot", .at = plus(ho, 0, -0.002, 0.004), .r = BRACELET, .k = 0.004});
    });
    // the muscles are drawn in: the edge of the shoulder, the haunch, the fold of the flank
    f.crease({plus(sh, 0.0, 0.13, -0.115), plus(sh, 0.03, 0.03, -0.1), plus(el, 0.035, 0.035, -0.045)}, 0.012, 0.0075);
    f.crease({plus(sh, 0.0, 0.09, -0.0), plus(sh, 0.03, 0.0, 0.028), plus(el, 0.03, 0.03, 0.055)}, 0.011, 0.005);
    f.crease({plus(hp, 0.01, 0.07, 0.075), plus(hp, 0.03, -0.045, 0.092), plus(kn, 0.03, 0.06, 0.042)}, 0.013, 0.005);
    f.crease({plus(hp, 0.03, -0.01, -0.03), plus(mid(hp, kn, 0.6), 0.04, 0, -0.045), plus(kn, 0.02, 0.0, -0.05)}, 0.01, 0.0045);
  });
}
/** What fills the hollows between a poodle's curls, for what is worn over them. (One dog's, kept by its kit.) */
struct Wool { Fn<double(double x, double y, double z)> of; };
/** A poodle's clip: the mane, the topknot and the ears, rosettes on the hips, a pompon on the tail (the bracelets are drawn with the legs), all of them curled. */
void curls(Kit& k, const Build& m, const Kit::Local& h) {
  Flesh& f = k.flesh;
  const double hs = m.hs, w = k.b("bulk"), much = 0.7 + 0.5 * k.b("fur"), big = k.b("ears"), chest = k.b("chest");
  const V3 n[] = {k.j("Neck1"), k.j("Neck2"), k.j("Neck3")}, c = k.j("Chest"), b = k.j("Body"), hip = k.j("Hips");
  const List<Str>& tail = k.skel.roles.tail;
  const YZ last = m.q.tail[5];
  const List<TubeKey> mane{
    {.p = {0, lerp(b[1], c[1], 0.35) - 0.02, lerp(b[2], c[2], 0.35)}, .r = {0.1 * w + 0.045 * much, 0.115 + 0.03 * much, 0.13 * chest + 0.03 * much}},
    {.p = {0, c[1] - 0.02, c[2] + 0.05}, .r = {0.11 * w + 0.055 * much, 0.13 + 0.03 * much, 0.15 * chest + 0.035 * much}},
    {.p = {0, n[0][1] - 0.045, n[0][2] + 0.005}, .r = {0.1 * w + 0.055 * much, 0.11 + 0.03 * much, 0.13 + 0.045 * much}},
    {.p = {0, n[1][1], n[1][2] - 0.005}, .r = {0.076 * w + 0.05 * much, 0.085 + 0.03 * much, 0.1 + 0.05 * much}},
    {.p = {0, n[2][1], n[2][2] - 0.012}, .r = {0.066 * w + 0.04 * much, 0.07 + 0.02 * much, 0.08 + 0.04 * much}},
  };
  f.tube({.part = "curl", .bones = {"Body", "Chest", "Neck1", "Neck2", "Neck3"}, .keys = mane, .k = 0.012, .cap = 0.6});
  List<std::pair<V3, double>> round;
  const auto knot = [&](const Str& bone, const V3& at, const V3& r, double k2 = 0.01) { f.ball({.part = "curl", .bone = bone, .at = at, .r = r, .k = k2}), round.push_back({at, max(r[0], r[1], r[2])}); };
  knot("Head", h(0, 0.118, 0.028), {0.07 * hs * much, 0.055 * hs * much, 0.072 * hs * much});
  f.both([&] {
    knot("Hips", {0.05 * w, hip[1] + 0.045, hip[2] + 0.012}, {0.062 * much, 0.058 * much, 0.068 * much});
    const V3 ear[] = {h(0.058, 0.088, 0.004), h(0.082, 0.045, 0.014), h(0.088, 0.045 - 0.06 * big, 0.024), h(0.084, 0.045 - 0.105 * big, 0.032)};
    const auto wide = mapped(List<double>{0.024, 0.036, 0.043, 0.036}, [&](double v) { return v * hs * much; });
    f.limb("ear", 0.006, [&] { f.tube({.part = "curl", .bones = {"LeftEar", "LeftEar2"}, .keys = mapped(ear, [&](const V3& p, int i) { return TubeKey{p, {wide[i] * 0.55, wide[i]}}; }), .k = 0.006}); });
    for (int i = 0; i < 4; i++) round.push_back({ear[i], wide[i]});
  });
  f.limb("pompon", 0.004, [&] { knot(tail.back(), {0, last[0], last[1]}, {0.056 * much, 0.056 * much, 0.056 * much}); });
  for (const Str bone : {"Hand", "Foot"}) { const auto [x, y, z] = k.j("Left" + bone); round.push_back({{x, y + (bone == "Hand" ? 0.035 : 0), z}, 0.055}); }
  for (const TubeKey& q : mane) round.push_back({q.p, max(q.r.x, q.r.y, q.r.z)});
  // locks of wool, each a lump of its own, and none on what is shorn
  const auto on = [round](double x, double y, double z) {
    double on = 0;
    for (const auto& [c, r] : round) {
      const double d = hypot(abs(x) - c[0], y - c[1], z - c[2]) - r;
      if (d < 0.02) on = max(on, 1 - max(0.0, d) / 0.02);
      if (on == 1) break;
    }
    return on;
  };
  const auto lump = [](double x, double y, double z, double o) { return o ? 0.011 * o * (0.5 - smoothstep(0, 0.75, cells(x, y, z, 0.036, 5).d)) : 0; };
  f.relief([=](double x, double y, double z) { return lump(x, y, z, on(x, y, z)); }, 0.007);
  k.kept.set<Wool>({[=](double x, double y, double z) { const double o = on(x, y, z); return 0.0075 * o - lump(x, y, z, o); }});
}

/** The ears by how they are worn; an odd pair has one of each. */
void ears(Kit& k, const Build& m, const Kit::Local& h) {
  const Str kind = k.opt("ears");
  const double big = k.b("ears"), hs = m.hs;
  Flesh& f = k.flesh;
  const V3 r = EARS(kind)[0];
  const auto e = [&](double x, double y, double z) { return h(r[0] + x * big, r[1] + y * big, r[2] + z * big); };
  const auto pricked = [&](std::string_view only = "") { k.ear({.line = {e(-0.004, -0.02, 0), e(0.01, 0.05, -0.008), e(0.013, 0.112, 0)}, .face = {0.55, 0.1, 1}, .wide = 0.039 * big * hs, .cup = 0.75, .thick = 0.009}, only); };
  const auto folded = [&](std::string_view only = "") { k.ear({.line = {e(-0.006, -0.022, -0.003), e(0.008, 0.02, -0.001), e(0.018, 0.028, 0.022), e(0.027, 0.004, 0.044), e(0.031, -0.032, 0.056)}, .face = {-0.12, -1, 0.3}, .wide = 0.036 * big * hs, .cup = 0.12, .thick = 0.01}, only); };
  if (kind == "pricked") pricked();
  else if (kind == "folded") folded();
  else if (kind == "odd") pricked("Left"), folded("Right");
  else if (kind == "rose") k.ear({.line = {e(-0.01, -0.014, 0.01), e(0.012, 0.0, 0.002), e(0.028, -0.008, -0.016), e(0.035, -0.032, -0.036)}, .face = {0.35, 0.75, 0.7}, .wide = 0.026 * big * hs, .cup = 0.5, .thick = 0.008});
  else if (k.opt("coat") != "curly") {
    // it hangs from the side of the skull and lies on the cheek, wherever that is
    const auto on = [&](double y, double z, double off) { const V3 p = h(0, r[1] + y * big, r[2] + z * big); const auto q = f.hit(p, {1, 0, 0}, 0.3); return V3{(q ? q->x : 0.06 * hs) + off * hs, p[1], p[2]}; };
    const V3 top = on(-0.022, 0.004, -0.016), cheek = on(-0.05, 0.02, 0), above = on(-0.02, 0.012, 0);
    const double low = max(cheek[0], above[0]);
    const auto at = [&](double x, double y, double z) { V3 p = h(0, r[1] + y * big, r[2] + z * big); p[0] = x; return p; };
    k.ear({.line = {top, at(max(top[0], low) + 0.006 * hs, -0.008, 0.008), at(low + 0.011 * hs, -0.055, 0.02), at(low + 0.01 * hs, -0.105, 0.034), at(low + 0.004 * hs, -0.14, 0.046)}, .face = {-1, -0.15, 0}, .wide = [=](double v) { return 0.044 * big * hs * pow(sin(PI * (0.07 + 0.86 * pow(v, 0.85))), 0.62); }, .cup = 0.25, .thick = 0.009});
  }
}

/** Hair that stands off the skin, by the kind of coat: a long one's ruff, trousers and brush, a shaggy one's curtain, a wire one's beard and brows. */
void hair(Kit& k, const Build& m, const Kit::Local& h) {
  const double fur = furOf(k), hs = m.hs;
  const Str coat = k.opt("coat");
  const double hy = m.q.head[0], hz = m.q.head[1];
  const auto down = [](double back = -0.25) { return [back](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.35, -1, back); }; };
  const V3 eyes = h(0, 0.06, 0.1);
  using Q = const ShagAt&;
  if (coat == "long") {
    const ShagOptions o{.len = 0.058 * fur, .wide = 0.0175, .droop = 0.12, .gap = 0.031, .rise = 0.3};
    ShagOptions ruff = o, trousers = o, brush = o, cheeks = o;
    ruff.way = down();
    k.shag([](Q q) { return q.part == "neck" && q.s > 0.22 && q.s < 0.86 ? (q.round < 25 ? 0.9 : 0.4) : q.part == "trunk" && q.s > 0.86 && q.round < 15 ? 0.9 : 0; }, ruff);
    trousers.way = down(-0.4);
    k.shag([](Q q) { return q.part == "hindleg" && q.s < 0.46 && q.n.z < -0.4 ? 0.9 : q.part == "foreleg" && q.s > 0.3 && q.s < 0.66 && q.n.z < -0.55 ? 0.85 : q.part == "trunk" && q.s > 0.3 && q.s < 0.86 && q.round < -62 ? 0.8 : 0; }, trousers);
    brush.len = 0.066 * fur, brush.gap = 0.023, brush.rise = 0.24;
    k.shag([](Q q) { return q.part == "tail" && q.s > 0.12 ? 0.95 : 0; }, brush);
    cheeks.len = 0.045 * fur, cheeks.wide = 0.0135, cheeks.gap = 0.022, cheeks.way = [] { return Vec3(0, -1, -0.8); };
    k.shag([&](Q q) { return q.part == "head" && abs(q.n.x) > 0.55 && q.y < hy + 0.04 * hs && q.z < hz + 0.05 * hs ? 0.85 : 0; }, cheeks);
  } else if (coat == "shaggy") {
    const ShagOptions o{.len = 0.088 * fur, .wide = 0.03, .thick = 0.3, .droop = 0.2, .gap = 0.043, .rise = 0.24};
    ShagOptions back = o, limbs = o, head = o, fringe = o, beard = o, tail = o;
    back.way = [](const Vec3&, const Vec3& n) { return n.y > 0.6 ? Vec3(n.x * 1.6 + sign(n.x) * 0.3, -0.2, -0.7) : Vec3(n.x * 0.35, -1, -0.3); };
    k.shag([](Q q) { return q.part == "trunk" || q.part == "neck" ? 0.95 : 0; }, back);
    limbs.len = 0.06 * fur, limbs.wide = 0.024, limbs.gap = 0.036, limbs.way = down(-0.15);
    k.shag([](Q q) { return (q.part == "foreleg" || q.part == "hindleg") && q.y > 0.05 ? 0.95 : 0; }, limbs);
    // over the head it falls to all sides from the crown, and before the eyes
    const V3 crown = h(0, 0.12, 0.03);
    head.len = 0.086 * fur, head.wide = 0.022, head.gap = 0.025, head.rise = 0.42, head.droop = 0.75, head.way = [=](const Vec3& p) { return Vec3(p.x * 0.8, -0.03, p.z - crown[2] + 0.02 * hs); };
    k.shag([&](Q q) { return q.part == "head" && q.y > hy - 0.01 * hs && !(q.y < eyes[1] + 0.02 * hs && q.z > hz + 0.075 * hs) ? 0.95 : 0; }, head);
    fringe.len = 0.092 * fur, fringe.wide = 0.0175, fringe.gap = 0.0165, fringe.rise = 0.4, fringe.droop = 0.95, fringe.belly = 0.55, fringe.seed = 3, fringe.way = [](const Vec3& p) { return Vec3(p.x * 2.2, 0, 1); };
    k.shag([&](Q q) { return q.part == "head" && q.y > eyes[1] + 0.016 * hs && q.z > hz + 0.06 * hs && abs(q.x) < 0.062 * hs ? 1 : 0; }, fringe);
    beard.len = 0.052 * fur, beard.wide = 0.016, beard.gap = 0.022, beard.rise = 0.3, beard.way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.5, -1, -0.15); };
    k.shag([&](Q q) { return (q.part == "muzzle" && q.round < 40 && q.z < h(0, 0, m.nose[2] - 0.02)[2]) || q.part == "jaw" ? 0.9 : 0; }, beard);
    tail.len = 0.06 * fur, tail.gap = 0.03;
    k.shag([](Q q) { return q.part == "tail" ? 0.95 : 0; }, tail);
  } else if (coat == "wire") {
    const ShagOptions o{.len = 0.04 * fur, .wide = 0.0115, .droop = 0.05, .gap = 0.036, .rise = 0.34, .vary = 0.9};
    ShagOptions limbs = o, beard = o, brows = o;
    k.shag([](Q q) { return q.part == "trunk" || q.part == "neck" ? 0.6 : q.part == "hindleg" && q.s < 0.4 ? 0.5 : q.part == "tail" ? 0.8 : 0; }, o);
    limbs.len = 0.045 * fur, limbs.gap = 0.027, limbs.way = down(-0.3);
    k.shag([](Q q) { return (q.part == "foreleg" && q.s > 0.4) || (q.part == "hindleg" && q.s > 0.4) ? 0.8 : 0; }, limbs);
    // the beard, and brows like awnings
    beard.len = 0.062 * fur, beard.wide = 0.012, beard.gap = 0.0165, beard.rise = 0.25, beard.way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.4, -1, 0.35); };
    k.shag([&](Q q) { return q.part == "jaw" || (q.part == "muzzle" && q.round < 25 && q.y < h(0, 0.02, 0)[1]) ? 0.95 : 0; }, beard);
    brows.len = 0.05 * fur, brows.wide = 0.0105, brows.gap = 0.014, brows.rise = 0.4, brows.droop = 0.55, brows.way = [](const Vec3& p) { return Vec3(p.x * 3, 0.1, 1); };
    k.shag([&](Q q) { return q.part == "head" && q.z > eyes[2] - 0.035 * hs && q.y > eyes[1] + 0.022 * hs && abs(q.x) > 0.01 * hs && abs(q.x) < 0.055 * hs ? 0.95 : 0; }, brows);
  }
}

/** Which way the hair lies, for the pen's strokes: back over the head from the nose, and down the breast (a ball has no way of its own). */
void combed(Spot& p, const Build& m) {
  const auto [hy, hz] = m.q.head;
  const auto to = [&](double along, double across) { p.along = along, p.past = 0, p.girth = 1, p.round = (across * 180) / PI; };
  // (a curl has strokes of its own, and none along it)
  if (p.part == "curl") p.along = NaN;
  else if (p.part == "head") to(-(p.z - hz), atan2(p.y - hy - 0.03 * m.hs, abs(p.x)) * 0.07 * m.hs);
  // (on what faces ahead the hair falls, on the flews and on the breast: left to themselves the strokes run together in a star there)
  else if ((p.part == "trunk" || p.part == "neck" || p.part == "muzzle" || p.part == "jaw") && abs(p.nz) > 0.62) to(-p.y, abs(p.x));
  else if (p.part == "muzzle" || p.part == "jaw") to(-(p.z - hz), atan2(p.y - hy, abs(p.x)) * 0.05 * m.hs);
  else if (p.part == "paw") to(p.z + p.y, p.x);
}

// ---- the four a species is made of: its bones, its body, its coat, and whatever else is on it ---------------------------------------------------
Skel skeleton(const Traits& t) {
  const Build& m = build(t);
  Skel s = quadruped(m.q);
  const auto h = [&](double y, double z) { return V3{0, m.q.head[0] + y * m.hs, m.q.head[1] + z * m.hs}; };
  s.bone("Tongue", "Jaw", h(slit(m, m.base + 0.25 * m.long_, -1), m.base + 0.25 * m.long_)).bone("Tongue2", "Tongue", h(slit(m, m.base + 0.6 * m.long_, -1), m.base + 0.6 * m.long_));
  return s;
}

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const double w = k.b("bulk"), deep = k.b("chest"), up = k.b("waist") - 1, fat = 0.013 * furOf(k), thin = 0.45 + 0.55 * w;
  const Build& m = build(k.traits);
  f.cell = 0.0125;
  const V3 b = k.j("Body"), l = k.j("Loin"), hip = k.j("Hips"), c = k.j("Chest");
  const double by = b[1], bz = b[2], ly = l[1], lz = l[2], hy = hip[1], hz = hip[2], cy = c[1], cz = c[2], sz = k.j("LeftUpperArm")[2];
  // the trunk by its back and its underline, from the rump to the breast: deep between the forelegs, drawn up at the loin
  const auto band = [&](double z, double top, double low, double wide) { return TubeKey{{0, (top + low) / 2, z}, {wide * w + fat, (top - low) / 2 + fat}}; };
  f.tube({.part = "trunk", .bones = {"Hips", "Loin", "Body", "Chest"}, .keys = {
    band(hz - 0.092, hy + 0.034, hy - 0.07, 0.05),
    band(hz - 0.015, hy + 0.074, hy - 0.1, 0.088),
    band(lz - 0.01, ly + 0.084, ly - 0.09 + 0.032 * up, 0.08 - 0.008 * up),
    band(lerp(bz, lz, 0.1), by + 0.098, by - 0.135 * deep + 0.02 * up, 0.102),
    band(lerp(bz, cz, 0.75), cy + 0.122, cy - 0.182 * deep, 0.12),
    band(sz - 0.035, cy + 0.1, cy - 0.158 * deep, 0.104),
    band(sz + 0.03, cy + 0.02, cy - 0.09 * deep, 0.066),
  }, .k = 0.045});
  // the neck, wide where it leaves the shoulders
  const V3 n[] = {k.j("Neck1"), k.j("Neck2"), k.j("Neck3")};
  const auto h = k.local("Head", m.hs);
  f.tube({.part = "neck", .bones = {"Chest", "Neck1", "Neck2", "Neck3", "Head"}, .keys = {
    {.p = {0, n[0][1] - 0.05, n[0][2] - 0.055}, .r = {0.09 * w + fat, 0.1}},
    {.p = {0, n[1][1] - 0.015, n[1][2] - 0.008}, .r = {0.079 * w + fat * 1.5, 0.086 + fat, 0.094 + fat * 1.8}},
    {.p = {0, n[2][1], n[2][2]}, .r = {0.07 * w + fat * 1.5, 0.074 + fat, 0.08 + fat * 1.8}},
    {.p = h(0, 0.012, 0.01), .r = 0.057 * m.hs},
  }, .k = 0.045});
  face(k, m, h);
  legs(k, w, thin, fat);
  if (k.opt("coat") == "curly") curls(k, m, h);
  f.finer('y', 0, 0.07, 1.6);
  f.finer('y', h(0, -0.05, 0)[1], h(0, 0.11, 0)[1], 2.2);
  f.finer('z', h(0, 0, 0.07)[2], h(0, 0, m.nose[2])[2], 1.9);

  const List<Str>& tail = k.skel.roles.tail;
  const V3 end = k.j(tail.back());
  const YZ last = m.q.tail[5];
  const double thick = 0.6 + 0.4 * min(1.0, k.b("tail")), fur = furOf(k);
  f.limb("tail", 0.02, [&] {
    List<TubeKey> keys{{.p = {0, hy - 0.005, hz - 0.07}, .r = 0.036}};
    for (int i = 0; i < int(tail.size()); i++) keys.push_back({k.j(tail[i]), (0.027 - 0.0026 * i) * thick * (1 + 0.7 * fur * sin(min(1.0, (i + 1) / 4.0) * PI * 0.6))});
    keys.push_back({{0, lerp(end[1], last[0], 0.95), lerp(end[2], last[1], 0.95)}, 0.008 + 0.006 * fur});
    f.tube({.part = "tail", .bones = listOf<Str>("Hips", tail), .keys = keys, .k = 0.015});
  });
}

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Build& m = build(t);
  const Str& pat = t.pattern;
  const RGB &coat = c["coat"], &dark = c["dark"], &light = c["light"];
  const double hs = m.hs, n = noise(p.x, p.y, p.z, 0.05, t.seed) - 0.5, rough = 0.16 * n;
  const auto [hy, hz] = m.q.head;
  const bool legs = p.part == "foreleg" || p.part == "hindleg" || p.part == "paw", face = p.part == "head" || p.part == "muzzle" || p.part == "jaw", ear = p.on == "ear";
  // how high it is on the body: 0 at the elbow, 1 on the back; how far down a leg: 0 at the elbow, 1 on the ground; how far ahead on the head: 0 the eyes, 1 the nose; how far to its side
  const double elbow = m.q.fore.elbow[0], high = (p.y - elbow) / (m.back - elbow), low = 1 - p.y / elbow, fwd = (p.z - hz - m.base * hs) / (m.long_ * hs), out = abs(p.x) / hs, top = (p.y - hy) / hs, crown = 0.03 * smoothstep(0.075, 0.02, (p.z - hz) / hs);  // (a blaze runs out to a point on the crown)
  // how far up the neck, measured the same on the neck and on the trunk it grows out of
  const auto [ny, nz] = m.q.neck[0];
  const double ly = hy + 0.012 * hs - ny + 0.05, lz = hz + 0.01 * hs - nz + 0.055, nape = ((p.y - ny + 0.05) * ly + (p.z - nz + 0.055) * lz) / (ly * ly + lz * lz);
  const bool curl = p.part == "curl";
  const double belly = curl ? 0 : legs ? edge(-p.nx * p.side, 0.35, 0.5) * edge(-high, -0.75, 0.3) : p.under(-34, 26), under = face ? edge(-top - 0.35 * out + rough * 0.3, -0.012, 0.03) : belly;
  p.set(coat);
  if (pat == "saddle") {
    p.mix(light, 0.6 * belly).mix(light, 0.35 * edge(low, 0.25, 0.4));
    if (!legs || high > 0) p.mix(dark, p.part == "neck" ? edge(p.round + 90 * rough, 26, 14) : face ? 0 : p.part == "tail" ? edge(p.round + 90 * rough, -10, 20) : edge(high + rough, 0.6, 0.06) * edge(m.q.neck[1][1] - p.z + rough, 0.02, 0.03));
    if (face) p.mix(dark, 0.9 * edge(fwd - 0.6 * max(0.0, out - 0.03) * 10 + rough, 0.05, 0.3)).mix(dark, 0.5 * edge(top - 6 * abs(out - 0.03), 0.055, 0.02) * edge(-fwd, -0.1, 0.1));
    if (ear) p.mix(dark, 0.8);
  } else if (pat == "plain") {
    p.mix(light, 0.75 * belly).mix(dark, legs || face ? 0 : 0.35 * edge(p.round, 62, 40));
    if (face) p.mix(light, 0.4 * under);
    if (ear) p.mix(dark, 0.45);
  } else if (pat == "wolf") {
    // pale under and on the legs, and a face with a dark cap that runs to a point between the brows
    p.mix(dark, legs || face ? 0 : 0.7 * edge(p.round + 90 * rough, 38, 40)).mix(light, legs ? edge(low + rough, -0.12, 0.06) : belly);
    if (face) p.mix(dark, 0.7 * edge(top, 0.07, 0.04)).mix(light, max(edge(0.062 + 0.35 * abs(out - 0.03) - top, 0, 0.012) * edge(out - 0.45 * (top - 0.062), 0.004, 0.006), edge(fwd, 0.1, 0.1) * edge(out + 0.02 * fwd, 0.012, 0.01), under));
    if (ear) p.mix(dark, 0.75);
  } else if (pat == "mask") {
    p.mix(light, 0.7 * belly);
    if (face) p.mix(dark, max(edge(fwd * m.long_ + 0.06 * rough - 1.6 * max(0.0, top - 0.058) - 0.9 * max(0.0, out - 0.045), -0.014, 0.008), 0.85 * (1 - edge(hypot(out - 0.036, top - 0.058), 0.029, 0.008))));
    if (ear) p.mix(dark, 0.92);
  } else if (pat == "points") {
    // tan where a black dog has it: brows, muzzle, breast, feet, under the tail
    if (face) p.mix(light, max(edge(0.024 - top + rough * 0.1, 0, 0.01) * edge(fwd, -0.35, 0.1), 1 - edge(hypot(out - 0.024, top - 0.092), 0.0105, 0.005)));
    if (legs) p.mix(light, edge(low + rough, 0.28, 0.06));
    else if (!face) p.mix(light, max(edge(-p.round, 48, 12) * 0.9, p.part == "trunk" && p.s > 0.9 ? 1 - edge(hypot((abs(p.x) - 0.035) / 0.028, (p.y - m.breast) / 0.035), 1, 0.2) : 0));
    if (ear) p.mix(dark, 0.6);
  } else if (pat == "blaze" || pat == "tricolour") {
    // a white shirt: the breast and a collar, the legs, the belly, the tip of the tail, and a stripe down the face
    if (pat == "tricolour" && !face && (!legs || high > 0)) p.mix(dark, edge(high + rough, 0.35, 0.05));
    const double front = edge(p.z - m.q.fore.elbow[1] + 0.35 * (0.5 - high) * 0.4 + rough * 0.4, 0.07, 0.02), collar = max(belly, 1 - edge(abs(nape - 0.42) + rough * 0.5, 0.2, 0.05)), shirt = p.part == "neck" ? collar : p.part == "trunk" ? max(front, collar) : p.part == "tail" ? edge(p.s, 0.72, 0.05) : 0;
    p.mix(light, legs ? (p.part == "hindleg" ? edge(low + rough, 0.1, 0.06) : max(front * edge(high, 0, 0.1), edge(low + rough, -0.3, 0.06))) : shirt);  // (the shoulder is foreleg here and trunk beside it)
    if (face) p.mix(light, max(1 - edge(out - 0.022 * max(0.0, fwd) + crown, 0.0085, 0.006), edge(fwd - 2 * max(0.0, top - 0.02) + rough, 0.16, 0.08), under));
    if (ear) p.mix(dark, 0.25);
  } else if (pat == "cross") {
    // black, a white cross on the breast, a blaze and white toes, rust between the black and the white
    p.set(dark);
    if (legs) p.mix(coat, edge(low + rough, 0.02, 0.05)).mix(light, max(edge(low + rough, 0.62, 0.05), p.part == "foreleg" ? edge(high, 0, 0.1) * edge(p.nz - 1.2 * abs(p.x) + rough, 0.42, 0.06) : 0));
    else if (face) p.mix(coat, max(edge(0.03 - top + 0.1 * rough, 0, 0.01) * edge(fwd, -0.6, 0.1), 1 - edge(hypot(out - 0.026, top - 0.094), 0.011, 0.005))).mix(light, max(1 - edge(out - 0.018 * max(0.0, fwd) + crown, 0.009, 0.006), edge(fwd - 2 * max(0.0, top - 0.02) + rough, 0.05, 0.08), under * edge(fwd, -0.3, 0.1)));
    else p.mix(coat, p.part == "tail" ? 0 : 0.9 * edge(-p.round + 60 * rough, 30, 8) * edge(p.z - m.q.fore.elbow[1], 0, 0.04)).mix(light, p.part == "tail" ? edge(p.s, 0.8, 0.05) : p.part == "neck" ? edge(-p.round + 60 * rough, 48, 10) : max(belly, edge(p.nz - 1.2 * abs(p.x) + rough, 0.42, 0.06)));
  } else if (pat == "bobtail") {
    // white before, grey behind
    if (!legs || p.part == "hindleg") p.mix(dark, 0.45 * edge(n, 0.12, 0.1));
    p.mix(light, p.part == "foreleg" || p.part == "neck" || p.part == "paw" ? 1 : p.part == "hindleg" ? edge(low + rough, 0.35, 0.08) : face ? 1 - edge(top + rough * 0.3, 0.09, 0.02) * edge(out, 0.02, 0.01) : max(belly, edge(p.z - m.q.body[1] + rough * 0.6, 0.04, 0.03)));
  } else if (pat == "patches") p.mix(light, max(belly, legs ? edge(low + rough, 0.3, 0.06) : 0)).mix(dark, face ? 1 - edge(hypot(p.x / hs - 0.04, (top - 0.058) * 0.9), 0.04, 0.006) : patches(p, 0.2, 0.36, t.seed));
  else if (pat == "spotted") p.mix(dark, ear ? 0.8 : spots(p, face ? 0.045 : 0.062, 0.27, t.seed));
  else if (pat == "brindle") {
    p.mix(dark, 0.72 * stripes(p, p.z + 0.35 * p.y + (legs ? 1.2 * p.y : 0), 0.034, 0.34, 0.9, t.seed, 0.2));
    p.mix(light, legs ? edge(low + rough, 0.68, 0.05) : max(p.under(-58, 14), p.part == "tail" ? edge(p.s, 0.86, 0.04) : 0));
    if (face) p.mix(dark, 0.6 * edge(fwd + rough, 0.35, 0.3));
    if (ear) p.mix(dark, 0.6);
  } else if (pat == "merle") {
    p.mix(dark, patches(p, 0.06, 0.34, t.seed)).mix(light, max(belly, legs ? edge(low + rough, 0.35, 0.06) : 0, face ? max(1 - edge(out + crown, 0.009, 0.006), under) : p.part == "neck" || p.part == "trunk" ? 1 - edge(abs(nape - 0.45) + rough * 0.4, 0.16, 0.05) : 0));
    if (ear) p.mix(dark, 0.6);
  }
  if (p.on == "earIn") p.set(c["earIn"]).mix(dark, 0.15);
  if (t.options["coat"] == "curly") {
    if (!curl && p.on.empty()) p.mix(light, 0.5);
    // a stroke round every curl, open at one side
    else { const Cell q = cells(p.x, p.y, p.z, 0.036, 5); const double a = atan2(q.y, q.x + q.z) + 6 * q.id; if (abs(q.d - 0.4 + 0.03 * a) < 0.035 && sin(a) > -0.3) p.mix(dark, 0.75); }
  }
  // the pads, and the whiskers' roots
  if (p.part == "paw" && p.ny < -0.55) p.mix(c["nose"], 0.85);
  if (p.part == "muzzle" && p.on.empty() && fwd > 0.35 && fwd < 0.9 && abs(top - 0.006) < 0.016) { const Cell d = cells(p.x, p.y, p.z, 0.0125 * hs, 3, 0.35); if (d.d < 0.17) p.tone(0.45); }
  // dark lips along the slit of the mouth (that line shows when it is shut), and red only inside of them
  if (face && p.on.empty()) {
    const double z = (p.z - hz) / hs, f = z - m.corner[2], off = abs(top - slit(m, z)) - lips(f);
    if (f > 0 && off < 0.0035 && abs(p.ny) < 0.62) p.set(c["nose"]), p.cut = {};
    else if (p.cut == "mouth" && off > 0.0035) p.cut = {};
  }
  combed(p, m);
}

void parts(Kit& k) {
  const Build& m = build(k.traits);
  const auto h = k.local("Head", m.hs);
  const double hs = m.hs, base = m.base, long_ = m.long_;
  k.eye({.at = k.j("LeftEye"), .r = 0.0185 * hs, .dir = {0.44, 0.03, 1}, .iris = 1.02, .pupil = 0.56, .lid = 16, .slant = m.under > 0 ? -5.0 : 11.0});
  // a broad nose with its nostrils and the cleft under them
  k.bead("nose", h(0, m.nose[1] + 0.004, m.nose[2] + 0.002), {0.0185 * hs * (0.7 + 0.3 * m.wide), 0.0145 * hs, 0.0125 * hs}, k.on("Head"), {.rows = 10, .cols = 18, .warp = [](Vec3& p) {
    p.x *= 1 + 0.22 * p.y;
    if (p.z > 0.1) p.z -= 0.45 * exp(-pow((abs(p.x) - 0.5) / 0.2, 2) - pow((p.y + 0.1) / 0.3, 2)) + 0.2 * exp(-pow(p.x / 0.1, 2)) * (p.y < 0 ? 1 : 0);
  }});
  ears(k, m, h);
  // teeth and tongue lie along the slit, which is bowed down by the lips
  const double tip = base + long_, back = base + 0.25 * long_;
  const auto up = [&](double z) { return slit(m, z, 1) + 0.0015; };
  const auto low = [&](double z) { return slit(m, z, -1); };
  k.teeth({h(0.018 * m.wide, up(tip - 0.026), tip - 0.026), h(0.024 * m.wide, up(back), back)}, 5, [=](double f) { return hs * (f < 0.1 ? 0.0085 : 0.0045); }, {0, -1, 0}, "Head");
  k.teeth({h(0.0165 * m.wide, low(tip - 0.021) - 0.0015, tip - 0.021 + m.under), h(0.022 * m.wide, low(back) - 0.0015, back)}, 5, [&](double f) { return hs * (f < 0.1 ? (m.under ? 0.017 : 0.0085) : 0.0045); }, {0, 1, 0}, "Jaw");
  k.spike("tongue", mapped(List<double>{base - 0.012, base + 0.35 * long_, base + 0.65 * long_, tip - 0.022}, [&](double z) { return h(0, low(z) + 0.003, z); }), 0.0185 * hs * m.wide, k.chain({"Jaw", "Tongue", "Tongue2"}), {.tip = 0.55, .flat = 0.25, .steps = 9});
  for (const Str bone : {"Paw", "Toe"}) {
    const auto [x, y, z] = k.j("Left" + bone);
    List<V3> at;
    for (double d : {-0.027, -0.0095, 0.0095, 0.027}) at.push_back({x + d * (0.45 + 0.55 * k.b("bulk")), 0.0165, z + 0.052 - abs(d) * 0.42});
    k.claws(bone, at, 0.017, 0.0052);
  }
  hair(k, m, h);
  // what is carried lies between the teeth, behind the canines
  const double held = tip - 0.032;
  k.anchor("mouth", {.bone = "Head", .at = h(0, slit(m, held), held), .r = 0.03 * hs * m.wide});
  // what is worn lies on the hair and not on the skin under it (the skin is meshed by now)
  const Str coat = k.opt("coat");
  const double over = coat == "long" ? 0.017 : coat == "shaggy" ? 0.03 : coat == "wire" ? 0.01 : 0, stand = over * k.b("fur"), high = m.back;
  if (const Wool* wool = k.kept.find<Wool>()) k.flesh.relief(wool->of, 0.013);
  if (stand) k.flesh.relief([=](double, double y, double) { return stand * smoothstep(0.06, 0.16, y) * (1 - 0.55 * smoothstep(0.75, 1, y / high)); }, stand);  // (on the back it lies flat)
}

// ---- its clips ---------------------------------------------------------------------------------------------------------------------------------
using A = ClipContext;
double seat(APose& p, const A& a) { sit(p, 1, a); return low(p, 1); }
/** A plan's clip with something done to it after. */
AnimalClip after(const Str& id, const ClipFn& fn) {
  const AnimalClip& plan = QUADRUPED()[id];
  return plan.with({.fn = [first = plan.fn, fn](APose& p, double t, double u, const A& a) { first(p, t, u, a); fn(p, t, u, a); }});
}
/** The tongue out over the lips, `k` of the way. */
void loll(APose& p, double k, double swing = 0) { p.scales.set("Tongue", {1, 1, 1 + 0.75 * k}); p.turn("Tongue", 5 * k).turn("Tongue2", (62 + swing) * k); }
/** The tail pulled in between the legs, however it is carried. */
void tuck(APose& p, const A& a, double k) {
  const double m = orElse(a.manner.tail, 0.0);
  const Str& t = a.options["tail"];
  if (t == "sabre") p.tail({.up = (-m - 38) * k, .curl = -44 * k});
  else p.tail({.up = (-m - 105) * k, .curl = (t == "curled" ? -210 : -60) * k});
}
/** Asleep in a ring, the nose at the tail, `k` of the way. */
void ring(APose& p, double k, const A& a) {
  p.spine({.left = 34 * k});
  p.neck({.up = -(orElse(a.manner.neck, 0.0) + 92) * k, .left = 44 * k}).head({.up = 52 * k, .left = 26 * k, .tilt = 6 * k});
  if (a.options["tail"] == "sabre") p.tail({.up = -10 * k, .sweep = 95 * k});
  p.ears({.back = 16 * k, .out = 6 * k});
}
double one(double t, double at) { return hold(t, at - 0.08, at, at + 0.05, at + 0.2); }

/** What a dog does its own way, and what only a dog does. */
OwnClips clips() {
  constexpr auto act = clipOf;
  OwnClips all{
    {"Call", act("Bark", "voice", 1.7, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // two and then one: each is thrown out of the whole body, and lifts the forefeet off the ground
      const double on = hold(t, 0, 0.18, 1.25, 1.65), b = max(one(t, 0.24), 0.8 * one(t, 0.56), one(t, 1.04));
      p.z += -0.03 * on + 0.07 * b;
      p.y += -0.05 * on + 0.06 * b;
      p.up += 2 * on + 5 * b;
      p.spine({.arch = 7 * on - 12 * b});
      p.neck({.up = 8 * on + 8 * b}).head({.up = 3 * on + 11 * b});
      p.jaw(5 * on + 27 * b);
      p.leg("F", {.up = 0.08 * b, .tip = 14 * b, .flex = 22 * b}).shift("FL", {.ahead = 0.05 * b});
      p.ears({.back = -8 * on + 22 * b});
      p.tail({.up = 20 * on + 12 * b});
      wag(p, t, 7 * on, 3);
      p.blink(max(0.55 * b, blinks(t, 1.4)));
    }, {.marks = {{"bark", 0.22}, {"second", 0.54}, {"third", 1.02}}})},
    {"Howl", act("Howl", "voice", 4.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = keys(t, {{0.2, 0}, {1, 0.92}, {1.5, 1.03}, {3, 1}, {3.9, 0.05}, {4.4, 0}}), v = hold(t, 0.7, 1.1, 3, 3.4);
      p.up += 7 * k;
      p.y -= 0.03 * k;
      p.neck({.up = 40 * k, .left = 6 * v * wave(t * 0.35)}).head({.up = 32 * k, .tilt = 4 * v * wave(t * 0.4)});
      p.jaw(17 * v + 1.6 * v * wave(t * 5));
      p.spine({.arch = 6 * hold(t, 0.2, 0.7, 0.8, 1.2) - 7 * hold(t, 0.4, 0.9, 1, 1.6) + 8 * hold(t, 1.4, 3, 3.1, 3.8)});
      p.ears({.back = 30 * k, .out = 6 * k});
      p.tail({.up = -14 * k});
      p.blink(0.95 * v);
    }, {.marks = {{"howl", 0.9}}})},
    {"Pant", act("Pant", "feel", 2, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.breathe(t * 3, 0.9);
      p.neck({.up = 5, .left = 4 * wave(u)}).head({.up = 5 + 1.2 * wave(t * 3 + 0.2), .tilt = 3 * wave(u + 0.2)});
      p.jaw(17 + 2.5 * wave(t * 3 + 0.1));
      loll(p, 1, 7 * wave(t * 3));
      p.ears({.back = 12 + 2 * wave(t * 3)});
      p.blink(max(0.22, blinks(t, 0.9)));
      wag(p, t, orElse(a.manner.wag, 10.0), 1);
    }, {})},
    {"SitDown", after("SitDown", [](APose& p, double t) { low(p, keys(t, {{0, 0}, {0.8, 1.04}, {1.1, 1}})); })},
    {"Sit", after("Sit", [](APose& p) { low(p, 1); })},
    {"StandUp", after("StandUp", [](APose& p, double t) { low(p, keys(t, {{0, 1}, {0.7, -0.03}, {0.9, 0}})); })},
  };
  // an underjaw that comes out before the nose needs room under it
  for (const Str id : {"EatStart", "Eat", "EatEnd", "Drink", "Sniff"}) all.emplace_back(id, after(id, [](APose& p, double, double, const A& a) {
    if (p.muzzle) p.muzzle.y += 0.32 * max(0.0, a.body["jowls"] - 1.3) * max(0.0, 1 - a.body["muzzle"]);
  }));
  all.take({
    // what is a leap for a greyhound is a hop for a dachshund
    {"Jump", after("Jump", [](APose& p) { p.up *= 0.25 + 0.75 * frame(p).leggy; })},
    {"Attack", after("Attack", [](APose& p) { p.up *= frame(p).leggy; })},
    {"SneakFast", HUNTING()["SneakFast"]},
    {"Run", QUADRUPED()["Run"].with({.fn = [](APose& p, double t, double u, const A& a) {
      // (a long back that bends and rocks as a greyhound's does throws short legs further than they are long)
      Rec<Gait> gaits = a.gaits;
      Gait& g = gaits["gallop"];
      const double soft = pow(frame(p).leggy, 1.5);
      g.pitch.much *= soft, g.arch.much *= soft;
      g.curl = orElse(g.curl, 0.0) * (0.3 + 0.7 * soft);
      g.tip = orElse(g.tip, 0.0) * (0.4 + 0.6 * soft);
      QUADRUPED()["Run"].fn(p, t, u, {.leg = a.leg, .L = a.L, .manner = a.manner, .gaits = gaits, .length = a.length, .body = a.body, .options = a.options});
    }})},
    {"PlayBow", act("Play bow", "tricks", 2.8, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = keys(t, {{0.05, 0}, {0.4, 1.06}, {0.55, 0.97}, {0.7, 1}, {2.1, 1}, {2.5, 0}}), hop = hold(t, 1.25, 1.36, 1.36, 1.5) + hold(t, 1.6, 1.71, 1.71, 1.85), side = keys(t, {{1.2, 0}, {1.45, 1}, {1.6, 1}, {1.8, -1}, {2.1, -1}, {2.4, 0}});
      // elbows down and the rump up
      // (as deep as the breast is off the ground)
      const double deep = lerp(0.3, 1, smoothstep(0.3, 0.8, frame(p).leggy));
      p.up -= 31 * deep * k - 5 * hop;
      p.y -= 0.34 * deep * k - 0.07 * hop;
      p.z -= 0.16 * k;
      p.leg("F", {.out = 0.07 * k, .up = 0.09 * hop, .ahead = 0.36 * k, .lay = min(1.0, k)});
      p.hips(-6 * k, 9 * side * k);
      p.x += 0.04 * side;
      p.neck({.up = 26 * k, .left = 12 * side}).head({.up = 15 * k, .tilt = 9 * side});
      p.jaw(12 * k);
      loll(p, 0.5 * k);
      p.ears({.back = 10 * k - 18 * hop});
      if (a.options["tail"] == "sabre") p.tail({.up = 56 * k, .curl = 40 * k});
      else p.tail({.up = 8 * k});
      wag(p, t, 30 * k, 3.2);
    }, {.marks = {{"down", 0.4}, {"up", 2.2}}})},
    {"Greet", act("Jump up at somebody", "tricks", 2.8, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double w = hold(t, 0, 0.28, 0.32, 0.5), k = keys(t, {{0.3, 0}, {0.72, 1.05}, {0.95, 0.98}, {2, 1}, {2.35, 0.05}, {2.45, 0}}), land = hold(t, 2.25, 2.42, 2.45, 2.75), on = hold(t, 0.5, 0.75, 1.9, 2.2);
      p.up += 60 * k - 5 * w - 4 * land;
      p.y += max(0.36, (0.433 * frame(p).back - 0.0425) / a.L) * k - 0.16 * w - 0.12 * land;
      p.z -= 0.18 * k;
      p.leg("H", {.ahead = 0.12 * k, .tip = 8 * k}).leg("F", {.up = 0.9 * k * max(1.0, (0.95 * frame(p).back) / a.L)});
      for (const auto& [id, s] : {std::pair("FL", 0.0), std::pair("FR", 0.5)}) p.leg(id, {.free = hold(t, 0.32, 0.5, 2.05, 2.35), .joints = {12 + 10 * wave(t * 1.9 + s), 22 + 16 * wave(t * 1.9 + s + 0.1), -52 + 20 * wave(t * 1.9 + s + 0.15), -20}});
      p.level(0.75);
      p.head({.up = 12 * k, .tilt = 9 * on * wave(t * 0.9)}).neck({.left = 8 * on * wave(t * 0.9 + 0.1)});
      p.hips(0, 8 * on * wave(t * 2));
      p.jaw(15 * on);
      loll(p, 0.8 * on, 8 * wave(t * 3));
      p.ears({.back = 20 * k});
      p.tail({.up = (a.options["tail"] == "sabre" ? 24 : 0) * k});
      wag(p, t, 28 * on, 2.6);
    }, {.marks = {{"up", 0.72}, {"land", 2.35}}})},
    {"Beg", act("Sit up and beg", "tricks", 3, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double risen = seat(p, a);
      p.up += 66 - risen + 1.5 * wave(u);
      p.y -= 0.02;
      p.z -= 0.17;
      p.breathe(u * 2, 0.6);
      for (const auto& [id, s] : {std::pair("FL", 0.0), std::pair("FR", 0.08)}) p.leg(id, {.splay = -4, .free = 1, .joints = {4, 18 + 12 * wave(t * 1 + s) * hold(t, 0.2, 0.6, 2.2, 2.8), -64 + 10 * wave(t * 1 + s + 0.1), -24}});
      p.neck({.up = -14}).head({.up = -16 + 3 * wave(u * 2), .tilt = 9 * wave(u + 0.1)});
      p.ears({.back = 6, .turn = 6 * wave(u)});
      wag(p, t, orElse(a.manner.wag, 10.0), 2);
      p.jaw(5);
      p.blink(blinks(t, 0.7, 2.3));
    }, {})},
    {"GivePaw", act("Give a paw", "tricks", 2.8, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      seat(p, a);
      const double k = keys(t, {{0.2, 0}, {0.62, 1.06}, {0.8, 0.98}, {1.9, 1}, {2.4, 0}}), pat = hold(t, 0.9, 1, 1.5, 1.7) * wave(t * 2.4);
      p.x -= 0.06 * k;
      p.roll += 3 * k;
      // (past the breast, which stands out further than short legs are long)
      const double past = 1 - frame(p).leggy;
      p.leg("FL", {.out = (0.4 * past - 0.02) * k, .up = (0.62 - 0.1 * past) * k + 0.05 * pat, .ahead = (0.44 + 0.62 * past) * k, .flat = 1 - min(1.0, k * 1.4), .curl = 8 * k, .flex = 16 * hold(t, 0.2, 0.45, 0.5, 0.8)});
      p.neck({.up = 4 * k, .left = 7 * k}).head({.up = 4 * k, .tilt = 13 * k});
      p.jaw(7 * k);
      p.ears({.back = 8 * k});
      wag(p, t, orElse(a.manner.wag, 10.0) * 1.2, 1.5);
      p.blink(blinks(t, 0.5, 2.1));
    }, {.into = "Sit", .marks = {{"paw", 0.65}}})},
    {"RollOver", act("Roll over", "tricks", 3.2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = keys(t, {{0, 0}, {0.6, 1}, {2.35, 1}, {3.1, 0}}), v = keys(t, {{0.55, 0}, {0.8, 0.06}, {1.95, 0.97}, {2.25, 1}}), f = hold(t, 0.55, 0.85, 1.85, 2.2);
      lie(p, k);
      p.roll = 360 * v;
      p.sink -= 0.19 * f * smoothstep(0, 0.75, abs(wave(v))) + 0.09 * (hold(t, 0.55, 0.68, 0.8, 1) + hold(t, 1.8, 1.92, 2.08, 2.25));  // (over the shoulder and the thigh it has to come up)
      struct Kick { const char* id; double joints[4]; };
      for (const Kick& l : {Kick{"FL", {16, 40, -62, -30}}, Kick{"FR", {26, 34, -58, -30}}, Kick{"HL", {34, -46, 38, -20}}, Kick{"HR", {22, -40, 34, -20}}})
        p.leg(l.id, {.free = f, .joints = mapped(l.joints, [&](double j, int i) { return j + (i < 2 ? 10 : 6) * f * wave(t * 1.6 + i * 0.12 + (l.id[1] == 'L' ? 0 : 0.4)); })});
      p.spine({.arch = 8 * f, .left = 14 * f * wave(v)});
      p.neck({.up = 10 * k - 70 * f, .left = -14 * f * wave(v)}).head({.up = -6 * k + 30 * f});
      p.jaw(12 * f);
      loll(p, 0.6 * f);
      p.ears({.back = -12 * f});
      p.tail({.wave = 14 * f, .at = t * 1.5});
      p.blink(blinks(t, 0.8, 2.3));
    }, {.marks = {{"over", 1.4}}})},
    {"BellyUp", act("On its back, to be rubbed", "rest", 3, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.roll = 172 + 7 * wave(u);
      p.lie = 1;
      p.sink = 0.02;
      p.spine({.arch = -4, .left = 16 + 6 * wave(u + 0.2)});
      p.leg("FL", {.free = 1, .joints = {18 + 5 * wave(u), 52 + 8 * wave(u * 2), -84, -26}}).leg("FR", {.free = 1, .joints = {8, 40 + 8 * wave(u * 2 + 0.3), -70, -30}});
      // one hind leg kicks along with the hand that rubs
      p.leg("HL", {.splay = 20, .free = 1, .joints = {-26, 20 + 16 * wave(t * 4) * hold(t, 0.6, 0.8, 1.9, 2.2), -10 + 10 * wave(t * 4 + 0.2) * hold(t, 0.6, 0.8, 1.9, 2.2), -20}}).leg("HR", {.splay = 24, .free = 1, .joints = {-34, 26 + 4 * wave(u), -14, -20}});
      p.neck({.up = -66, .left = 16 + 6 * wave(u)}).head({.up = 26, .tilt = 10});
      p.jaw(14);
      loll(p, 0.7);
      p.ears({.back = -20, .out = 10});
      p.tail({.up = -10});
      wag(p, t, 14, 1);
      p.blink(max(0.5, blinks(t, 1.1)));
    }, {})},
    {"ScratchEar", act("Scratch its ear", "tricks", 2.4, true, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      seat(p, a);
      p.sink -= 0.07;
      const double s = wave(t * 5), much = 0.55 + 0.45 * hold(t, 0.1, 0.5, 1.9, 2.3);
      p.x -= 0.06;
      p.roll += 5;
      p.leg("HL", {.out = 0.24 + 0.02 * s, .up = 1.04 + 0.07 * much * s, .ahead = 1.06 + 0.09 * much * wave(t * 5 + 0.25), .flat = 0, .curl = 10, .lay = 0, .splay = 34});
      p.spine({.left = 16, .twist = -6});
      p.neck({.up = -58, .left = 44, .tilt = 12}).head({.up = 14, .left = -10, .tilt = 26 + 4 * much * wave(t * 5 + 0.1)});
      p.ears({.back = 14, .out = 14 + 12 * much * s}, 'L').ears({.back = 10}, 'R');
      p.jaw(6 + 2 * s);
      p.blink(max(0.65, blinks(t, 1)));
      p.tail({.wave = 3, .at = t * 5});
    }, {})},
    {"Dig", act("Dig", "tricks", 1, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double w = wave(t * 2);
      p.up -= 11 * frame(p).leggy;
      p.y -= 0.14 - 0.02 * wave(t * 4);
      p.z -= 0.05;
      p.shift("H", {.out = 0.06, .ahead = -0.02});
      // each forefoot reaches out, comes down, and throws the earth back under the belly
      for (const auto& [id, d] : {std::pair("FL", 0.0), std::pair("FR", 0.5)}) { const double v = t * 2 + d; p.leg(id, {.out = -0.04, .up = 0.03 + 0.24 * max(0.0, wave(v + 0.62)), .ahead = 0.24 + 0.34 * wave(v + 0.25), .flat = 0.35, .curl = 24, .flex = 34 * max(0.0, wave(v + 0.62))}); }
      p.spine({.arch = 5, .twist = 5 * w});
      p.neck({.up = -34, .left = 6 * wave(u)}).head({.up = -20 + 4 * wave(t * 4), .tilt = 3 * w});
      p.ears({.back = -6 + 5 * wave(t * 4)});
      p.tail({.up = a.options["tail"] == "sabre" ? 46.0 : 0.0});
      wag(p, t, 14, 2);
      p.blink(0.3);
    }, {})},
    {"Point", act("Point", "tricks", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // all of it one line from the nose to the tail, and a tremble in it
      p.z += 0.07;
      p.y -= 0.03;
      p.x += 0.02;
      p.neck({.up = -orElse(a.manner.neck, 0.0) - 24, .left = 1.5 * wave(u)}).head({.up = 22});
      p.leg("FL", {.up = 0.36, .ahead = 0.08, .flat = 0, .curl = 46 + 3 * wave(t * 6), .flex = 78});
      p.shift("HL", {.ahead = -0.16}).shift("HR", {.ahead = 0.05});
      if (a.options["tail"] == "sabre") p.tail({.up = 36 - orElse(a.manner.tail, 0.0), .curl = 52});
      else p.tail({.up = -26});
      p.tail({.wave = 0.8, .at = t * 6});
      p.ears({.back = -16});
      p.breathe(u * 3, 0.5);
      p.blink(blinks(t, 2.7));
    }, {})},
    {"Fetch", act("Carry something home", "move", "trot", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 0.8);
      stride(p, a.gaits["trot"].with({.lift = {0.32, 0.22}, .bob = {.much = 0.06, .times = 2, .at = 0.46}}), u);
      p.neck({.up = 14}).level(0.7).head({.up = 9, .tilt = 4 * wave(u)});
      p.jaw(10);
      p.tail({.up = a.options["tail"] == "sabre" ? 32.0 : 0.0});
      p.tail({.left = 22 * wave(u * 2), .wave = 9, .at = u * 2, .turns = 0.35});
      p.ears({.back = 8 + 9 * wave(u * 2 + 0.2)});
      p.blink(0.15);
    }, {})},
    {"LiftLeg", act("Mark its place", "tricks", 3, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = keys(t, {{0.15, 0}, {0.7, 1.04}, {0.9, 1}, {2.2, 1}, {2.7, 0}});
      p.x -= 0.1 * k;
      p.roll += 6 * k;
      p.hips(0, 0, 12 * k);
      p.leg("HL", {.splay = 58 * k, .free = min(1.0, k * 1.05), .joints = {30 * k, -46 * k, 34 * k, -10 * k}});
      p.neck({.up = 4 * k, .left = 20 * hold(t, 0.9, 1.3, 1.9, 2.4)}).head({.up = 6 * k, .left = 10 * hold(t, 0.9, 1.3, 1.9, 2.4)});
      p.tail({.up = (a.options["tail"] == "sabre" ? 36 : 0) * k});
      p.ears({.back = 10 * k});
      p.blink(max(0.35 * k, blinks(t, 1.6)));
    }, {})},
    {"Scared", act("Cower", "feel", 2.4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.y -= 0.2;
      p.z -= 0.08;
      p.up -= 2;
      p.spine({.arch = 20});
      p.hips(18);
      p.shift("H", {.ahead = 0.08});
      p.neck({.up = -orElse(a.manner.neck, 0.0) - 30}).head({.up = 16 + 1.2 * wave(t * 12.5), .left = 7 * wave(u)});
      p.x += 0.004 * wave(t * 12.5);
      p.leg("FL", {.up = 0.05 + 0.02 * wave(u), .flat = 0.4, .flex = 30});
      p.ears({.back = 46, .out = 12});
      tuck(p, a, 1);
      p.look(10 * wave(u));
      p.blink(0.1 + 0.5 * hold(t, 1.2, 1.3, 1.4, 1.6));
      p.breathe(u * 4);
    }, {})},
    {"FallAsleep", act("Fall asleep", "rest", 2.8, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      lie(p, 1);
      ring(p, keys(t, {{0, 0}, {0.8, 0.4}, {1.2, 0.3}, {2.4, 1}}), a);
      p.blink(keys(t, {{0, 0}, {0.7, 0.7}, {1.1, 0.35}, {2, 1}}));
    }, {.into = "Sleep"})},
    {"Sleep", act("Sleep", "rest", 5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      lie(p, 1);
      ring(p, 1, a);
      p.breathe(u, 2);
      p.blink(1);
      // it runs in its dream
      const double d = hold(t, 2.6, 2.7, 3.5, 3.7);
      p.shift("FL", {.up = 0.03 * d * max(0.0, wave(t * 5))});
      p.ears({.back = 10 * hold(t, 3, 3.05, 3.1, 3.25)}, 'R');
      p.jaw(3 * d * max(0.0, wave(t * 5)));
    }, {})},
  });
  return all;
}

// ---- what it wears: everything is measured on the body, so that it fits a pug and a mountain dog ----
constexpr Vec3 UP{0, 1, 0};
struct LashOptions { double wide = 0, thick = 0, off = 0.002; bool limbs = false; Opt<Skin> skin; int n = 16; };
/** A flat strap laid on the skin along a way (`limbs`: over the shoulders too); its points on top, with the way out. */
List<RingPoint> lash(Kit& k, std::string_view channel, const Pts& way, const LashOptions& o) {
  const Curve c = curve(way);
  const int n = o.n;
  const auto on = filled(n + 1, [&](int i) { return k.flesh.onto(c(double(i) / n), !o.limbs); });
  constexpr V2 prof[] = {{-1, -0.5}, {-1, 0.75}, {-0.8, 1}, {0.8, 1}, {1, 0.75}, {1, -0.5}};
  const int rows = int(std::size(prof));
  Floats P(rows * (n + 1) * 3), H(P.size());
  const auto skins = mapped(on, [&](const Onto& q) { return o.skin ? *o.skin : o.limbs ? k.skinAt(q.p) : k.trunkAt(q.p); });
  for (int j = 0; j <= n; j++) {
    const Onto& q = on[j];
    const Vec3 side = on[std::min(n, j + 1)].p.clone().sub(on[std::max(0, j - 1)].p).cross(q.n).normalize();
    for (int i = 0; i < rows; i++) {
      const auto [a, b] = prof[i];
      const Vec3 p = q.p.clone().addScaledVector(side, (a * o.wide) / 2).addScaledVector(q.n, o.off + b * o.thick);
      const int m = (i * (n + 1) + j) * 3;
      for (int e = 0; e < 3; e++) P[m + e] = float(p[e]), H[m + e] = float(q.n[e]);
    }
  }
  addGrid(k.sink(channel), rows, n + 1, P, [&](int, int j) -> const Skin& { return skins[j]; }, {.hint = &H});
  return mapped(on, [&](const Onto& q) { return RingPoint{q.p.clone().addScaledVector(q.n, o.off + o.thick), q.n}; });
}
struct PadOptions { double square = 0.6; Pt turn; Fn<void(Vec3& p)> warp; };
/** A cushion, a pouch, a box with round edges; `square` 0 is a ball. */
void pad(Kit& k, std::string_view channel, const Vec3& at, const V3& r, const SkinAt& skin, const PadOptions& o = {}) {
  const double e = 1 - o.square;
  k.bead(channel, at, r, skin, {.rows = 10, .cols = 16, .warp = [&](Vec3& p) {
    for (int a = 0; a < 3; a++) p[a] = sign(p[a]) * pow(abs(p[a]), e);
    p.divideScalar(max(1.0, hypot(p.x, p.y, p.z) / 1.35));
    if (o.warp) o.warp(p);
  }, .turn = o.turn});
}
/** A patch laid over a cloth (`Kit.cover`), from row to row and from column to column of it, 0 to 1. */
void patch(Kit& k, std::string_view channel, const Sheet& cloth, const V2& rows, const V2& cols, double lift) {
  const int R = int(cloth.size()) - 1, C = int(cloth[0].size()) - 1, nr = int(max(2.0, round((rows[1] - rows[0]) * R))), nc = int(max(2.0, round((cols[1] - cols[0]) * C)));
  const auto at = [&](double i, double j) {
    const double a = clamp(i, 0, R), b = clamp(j, 0, C);
    const int i0 = std::min(R - 1, int(floor(a))), j0 = std::min(C - 1, int(floor(b)));
    const double u = a - i0, v = b - j0;
    return cloth[i0][j0].clone().lerp(cloth[i0][j0 + 1], v).lerp(cloth[i0 + 1][j0].clone().lerp(cloth[i0 + 1][j0 + 1], v), u);
  };
  Floats P((nr + 1) * (nc + 1) * 3), H(P.size());
  List<Skin> skins;
  for (int i = 0; i <= nr; i++) for (int j = 0; j <= nc; j++) {
    const double a = lerp(rows[0], rows[1], double(i) / nr) * R, b = lerp(cols[0], cols[1], double(j) / nc) * C;
    Vec3 p = at(a, b), n = at(a, b + 0.5).sub(at(a, b - 0.5)).cross(at(a + 0.5, b).sub(at(a - 0.5, b))).normalize();
    // (out of the back is up, and off a side to that side)
    if (n.dot(Vec3(sign(p.x) * 0.7, 0.7, 0)) < 0) n.negate();
    p.addScaledVector(n, lift);
    const int m = (i * (nc + 1) + j) * 3;
    for (int e = 0; e < 3; e++) P[m + e] = float(p[e]), H[m + e] = float(n[e]);
    skins.push_back(k.trunkAt(p));
  }
  addGrid(k.sink(channel), nr + 1, nc + 1, P, [&](int i, int j) -> const Skin& { return skins[i * (nc + 1) + j]; }, {.hint = &H});
}
/** The root of the neck, as a yoke goes round it: over the withers and under the breast. */
struct Yoke { V3 at, way; };
Yoke yoke(const Kit& k) { const V3 n = k.j("Neck1"); return {{0, n[1] - 0.05, n[2] - 0.05}, {0, 0.5, 1}}; }
/** A grip that stands up on the back, from one point of it to another. */
void grip(Kit& k, std::string_view channel, const RingPoint& a, const RingPoint& b, double high, double thick) {
  k.cord(channel, {a.p.clone().addScaledVector(a.n, -thick), a.p.clone().lerp(b.p, 0.2).addScaledVector(UP, high * 0.85), a.p.clone().lerp(b.p, 0.5).addScaledVector(UP, high), a.p.clone().lerp(b.p, 0.8).addScaledVector(UP, high * 0.85), b.p.clone().addScaledVector(b.n, -thick)}, Girth(thick * 0.6, thick * 1.5), k.trunkAt(a.p.clone().lerp(b.p, 0.5)), {.up = {0, 0, 1}});
}
/** Points in a ring: `n` of them, each by its angle. */
template <class F> List<Vec3> round(int n, F at) { return filled(n, [&](int i) { return Vec3(at((double(i) / n) * PI * 2)); }); }
/** A bow: two loops, the knot, two ends. `x` is the way its loops lie. */
void bow(Kit& k, std::string_view channel, const Vec3& at, const Vec3& n, const Vec3& x, double size, const Skin& skin) {
  const Vec3 y = Vec3().crossVectors(n, x).normalize();
  for (double s : {1, -1}) {
    const Mat4 m = Mat4().makeBasis(x.clone().multiplyScalar(s), y.clone().multiplyScalar(s), n);
    // each loop is a band that goes out, round and back to the knot
    constexpr V2 loop[] = {{0, 0}, {0.35, 0.3}, {0.85, 0.42}, {1.05, 0.15}, {0.85, -0.12}, {0.4, -0.1}, {0, 0}};
    sweep(k.sink(channel), mapped(loop, [&](const V2& p) { return Vec3(Vec3(p[0] * size, 0, (p[1] + 0.16) * size * 0.9).applyMatrix4(m).add(at)); }), [&](double f) { return Girth(size * 0.05, size * (0.16 + 0.3 * sin(PI * f))); }, skin, {.cols = 8, .caps = true, .up = n});
    k.lock(at, x.clone().multiplyScalar(s * 0.55).addScaledVector(y, 1), {.len = size * 1.25, .wide = size * 0.24, .thick = 0.18, .droop = 0, .flat = x, .skin = skin, .sink = Str(channel), .belly = 0.75});
  }
  k.bead(channel, at.clone().addScaledVector(n, size * 0.14), {size * 0.2, size * 0.22, size * 0.2}, skin);
}
/** A flower with its heart, facing `n`. */
void flower(Kit& k, const Str& petal, std::string_view heart, const Vec3& at, const Vec3& n, double size, const Skin& skin, int petals = 6) {
  const Vec3 x = Vec3().crossVectors(abs(n.y) > 0.9 ? Vec3(0, 0, 1) : UP, n).normalize(), y = Vec3().crossVectors(n, x);
  for (int i = 0; i < petals; i++) {
    const double a = (double(i) / petals) * PI * 2;
    const Vec3 d = x.clone().multiplyScalar(cos(a)).addScaledVector(y, sin(a));
    k.lock(at, d.clone().addScaledVector(n, 0.45), {.len = size, .wide = size * 0.38, .thick = 0.3, .droop = 0, .flat = Vec3().crossVectors(n, d), .skin = skin, .points = 4, .sink = petal, .belly = 0.62});
  }
  k.bead(heart, at.clone().addScaledVector(n, size * 0.22), size * 0.3, skin, {.rows = 5, .cols = 8});
}
/** The point of a ring so far round it. */
const RingPoint& pick(const List<RingPoint>& ring, double f) { return ring[int(fx::round(double(ring.size()) * f))]; }
/** The same on a strap that is open, whose last point is its end. */
const RingPoint& along(const List<RingPoint>& strap, double f) { return strap[int(fx::round((double(strap.size()) - 1) * f))]; }

/** A strap round the neck with its buckle at the side; gives back its points, the lowest one, and how thick it is. */
struct Collar { Anchor a; List<RingPoint> ring; RingPoint low; double t, w; };
Collar collar(Kit& k, double wide, std::string_view channel = "strap") {
  const Anchor& a = k.need("neck");
  const double w = a.r * wide, t = a.r * 0.09;
  const auto ring = k.strap(channel, a.at, a.ahead, {.wide = w, .thick = t, .skin = k.skinAt});
  const RingPoint &low = pick(ring, 0.5), &side = pick(ring, 0.3);
  buckle(k, "metal", side, min(w, a.r * 0.4) * 0.95, Vec3().crossVectors(a.ahead, side.n));
  return {a, ring, low, t, w};
}
/** The two straps that hold a thing on the back: behind the forelegs, with a buckle on each side. */
List<RingPoint> girth(Kit& k, std::string_view channel, double wide, double off, double back = 0) {
  const Anchor& g = k.need("girth");
  auto ring = k.strap(channel, g.at.clone().add(Vec3(0, 0, -back)), {0, 0, 1}, {.wide = g.r * wide, .thick = g.r * 0.05, .off = off});
  for (double f : {0.32, 0.68}) { const RingPoint& b = pick(ring, f); buckle(k, "metal", b, g.r * wide * 1.05, {0, 1, 0}, k.trunkAt(b.p)); }
  return ring;
}

void harness(Kit& k) {
  const Anchor& g = k.need("girth");
  const double r = g.r;
  const Yoke y = yoke(k);
  const auto ring = k.strap("strap", y.at, y.way, {.wide = r * 0.34, .thick = r * 0.07, .off = r * 0.05, .limbs = true}), belly = girth(k, "strap", 0.32, r * 0.05);
  const RingPoint &top = ring[0], &low = pick(ring, 0.5), &b0 = belly[0], &b1 = pick(belly, 0.5);
  k.strap("pad", y.at, y.way, {.wide = r * 0.5, .thick = r * 0.05, .limbs = true});
  k.strap("pad", g.at, {0, 0, 1}, {.wide = r * 0.48, .thick = r * 0.05});
  // a plate along the back with the grip on it, the ring before it where the lead is clipped, and a strap under the breast
  const double z1 = top.p.z, z0 = min(b0.p.z - r * 0.35, z1 - r * 1.1);
  const auto on = [&](double f, double off) { const auto q = k.flesh.hit({0, g.at.y, lerp(z0, z1, f)}, {0, 1, 0}, 1, true); return RingPoint{(q ? *q : b0.p).clone().addScaledVector(UP, off), UP}; };
  const auto way = [&](double off, double from = 0, double to = 1) { return mapped(List<double>{0, 0.33, 0.67, 1}, [&](double f) { return on(lerp(from, to, f), off).p; }); };
  lash(k, "pad", way(0), {.wide = r * 0.62, .thick = r * 0.06, .off = r * 0.05});
  lash(k, "strap", way(0, 0.04, 0.96), {.wide = r * 0.3, .thick = r * 0.06, .off = r * 0.1});
  lash(k, "strap", {low.p, low.p.clone().lerp(b1.p, 0.5), b1.p}, {.wide = r * 0.32, .thick = r * 0.07, .off = r * 0.03});
  const double h = r * 0.16;
  const RingPoint from = on(0.08, h), to = on(0.7, h);
  grip(k, "strap", from, to, r * 0.4, r * 0.075);
  for (double f : {0.08, 0.7}) { const Vec3 at = on(f, h).p, under = on(f, 0).p; pad(k, "pad", at, {r * 0.19, r * 0.05, r * 0.1}, k.trunkAt(under), {.square = 0.7}); }
  const Vec3 at = on(0.86, h).p;
  const double R = r * 0.17;
  const Skin s = k.trunkAt(at);
  sweep(k.sink("metal"), round(14, [&](double a) { return at.clone().add(Vec3(cos(a) * R, sin(a) * R * 0.45 + R * 0.4, sin(a) * R * 0.85)); }), r * 0.032, s, {.closed = true, .cols = 6});
}

void sweater(Kit& k) {
  // rings from the loin to the neck: over the shoulders at the top, and on the trunk alone below, where the sleeves come out
  List<V3> line = backLine(k, 0.27, 0.98, 6);
  for (int i : {1, 2}) { const auto [x, y, z] = k.j("Neck" + text(i)); line.push_back({x, y - 0.045 + 0.022 * i, z - 0.045 + 0.02 * i}); }
  const Curve c = curve(line);
  constexpr int rows = 36, n = 32;
  const double lean = atan2(c(1).y - c(0.85).y, c(1).z - c(0.85).z), cut = lerp(k.j("LeftForearm")[1], k.j("LeftUpperArm")[1], 0.15), t = k.need("girth").r * 0.07;
  const Str coat = k.opt("coat");
  const double hang = (coat == "shaggy" ? 0.026 : coat == "long" ? 0.012 : coat == "wire" ? 0.006 : 0) * k.b("fur");
  Sheet rings, nor;
  List<List<Skin>> skins;
  for (int i = 0; i <= rows; i++) {
    // (before the shoulders they fan out from level to the lean of the neck, close to each other so that no breast shows between two)
    const double f = 1 - pow(1 - double(i) / rows, 1.5), a = lean * smoothstep(0.45, 1, f);
    const Vec3 z(0, sin(a), cos(a)), p = c(f);
    struct Way { double d; Vec3 way; double w; };
    const auto q = mapped(k.ring(p, z, n, 0), [&](const RingPoint& e) {
      // the shoulder goes under the wool too, as far down as the sleeve begins: from outside inwards, for there may be a hollow between it and the ribs
      const Vec3 way = e.p.clone().sub(p).normalize();
      const double least = e.p.distanceTo(p), most = min(least + 0.12, way.y < 0 ? (p.y - cut) / -way.y : 9), step = 0.008;
      const auto at = [&](double l) { return k.flesh.at(p.x + way.x * l, p.y + way.y * l, p.z + way.z * l); };
      double d = least;
      if (i > 8) for (double l = most, was = at(l); l > least; l -= step) {
        const double now = at(l - step);
        if (now < 0) { d = max(least, min(most, l - step + (step * -now) / max(1e-6, was - now))); break; }
        was = now;
      }
      return Way{d, way, i < 9 ? 1 : 1 - smoothstep(cut - 0.02, cut + 0.07, p.y + way.y * d)};
    });
    List<Vec3> ring, ways;
    for (int j = 0; j < n; j++) {
      const double d = hang * smoothstep(70, 130, abs(mod((double(j) / n) * 360 + 180, 360) - 180)) + max(q[j].d, 0.25 * q[(j + 1) % n].d + 0.5 * q[j].d + 0.25 * q[(j + n - 1) % n].d);
      ring.push_back(p.clone().addScaledVector(q[j].way, d + t));
      ways.push_back(q[j].way);
    }
    // (over the shoulder it goes with the shoulder, below that with the ribs)
    skins.push_back(mapped(ring, [&](const Vec3& e, int j) { Skin a = k.skinAt(e); const Skin b = k.trunkAt(e); for (int m = 0; m < BONE_COUNT; m++) a[m] = float(lerp(a[m], b[m], q[j].w)); return a; }));
    rings.push_back(std::move(ring)), nor.push_back(std::move(ways));
  }
  const auto part = [&](std::string_view channel, int a, int b, double lift) {
    const int R = b - a + 1;
    Floats P(R * n * 3), H(P.size());
    for (int i = 0; i < R; i++) for (int j = 0; j < n; j++) {
      const Vec3& out = nor[a + i][j];
      const Vec3 e = rings[a + i][j].clone().addScaledVector(out, lift * (i == 0 || i == R - 1 ? 0 : 1));
      for (int x = 0; x < 3; x++) P[(i * n + j) * 3 + x] = float(e[x]), H[(i * n + j) * 3 + x] = float(out[x]);
    }
    addGrid(k.sink(channel), R, n, P, [&](int i, int j) -> const Skin& { return skins[a + i][j]; }, {.closed = true, .hint = &H});
  };
  part("trim", 0, 3, t * 0.8);
  part("wool", 3, 6, 0);
  part("trim", 6, 8, t * 0.25);
  part("wool", 8, 9, 0);
  part("trim", 9, 11, t * 0.25);
  part("wool", 11, rows - 3, 0);
  part("trim", rows - 3, rows, t * 0.8);
  // the edges are rolled over
  for (const auto& end : {std::pair(0, 0.8), std::pair(rows, 1.9)}) {
    const int i = end.first;
    const auto& edge = skins[i];
    sweep(k.sink("trim"), mapped(rings[i], [&](const Vec3& e, int j) { return Vec3(e.clone().addScaledVector(nor[i][j], t * (i ? 0.7 : 0))); }), t * end.second, [&](const Vec3&, double f) { return edge[int(fx::round(f * n)) % n]; }, {.closed = true, .cols = 8});
  }
  k.sides([&](int s, const Str& side) {
    const Vec3 sh = v3(k.j(side + "UpperArm")), el = v3(k.j(side + "Forearm")), wr = v3(k.j(side + "Hand")), end = el.clone().lerp(wr, 0.38);
    const double w = k.b("bulk"), thin = 0.45 + 0.55 * w;
    const Curve way = curve({sh.clone().add(Vec3(0, -0.005, -0.045)), el.clone().add(Vec3(0, 0.012, 0)), end});
    const auto pts = filled(9, [&](int i) { return way(i / 8.0); });
    // as wide as the leg is there, measured from its middle
    const Vec3 ahead(0, 0, 1);
    const auto far = [&](const Vec3& p, const V3& d, double least, double most) { const auto q = k.flesh.hit(p, d, 0.3); return clamp((q ? *q : p).distanceTo(p), least, most) + t * 0.9; };
    const auto girths = mapped(pts, [&](const Vec3& p, int i) {
      const double f = smoothstep(0, 0.9, i / 8.0), a = lerp(0.064, 0.0365 * thin, f), b = lerp(0.047 * w, 0.0335 * thin, f);
      const double fore = far(p, {0, 0, 1}, a * 0.8, a * (i < 5 ? 2 : 1.35)), hind = far(p, {0, 0, -1}, a * 0.8, a * 1.35), out = far(p, {double(s), 0, 0}, b * 0.8, b * (i < 5 ? 2.4 : 1.5));
      return Girth(max(fore, hind), out);
    });
    sweep(k.sink("wool"), pts, [&](double f) { return girths[int(fx::round(f * 8))]; }, [&](const Vec3& p) { return k.skinAt(p); }, {.cols = 16, .up = ahead});
    const Girth& last = girths[8];
    sweep(k.sink("trim"), {end.clone().lerp(el, 0.18), end, end.clone().lerp(el, -0.12)}, Girth(last.along * 1.09, last.across * 1.09), k.skinAt(end), {.cols = 16, .caps = true, .up = ahead});
  });
}

void raincoat(Kit& k) {
  const Anchor& g = k.need("girth");
  const double r = g.r, t = r * 0.06;
  const Yoke y = yoke(k);
  List<V3> line = backLine(k, 0.13, 0.96, 6);
  line.push_back({0, y.at[1] + 0.012, y.at[2] - 0.01});
  const Sheet cloth = k.cover("shell", line, {.reach = [=](double f) { return r * (lerp(0.8, 1.75, smoothstep(0, 0.4, f)) + 0.35 * smoothstep(0.5, 1, f)); }, .off = t * 0.6, .thick = t, .rows = 20, .hem = "trim"});
  patch(k, "shine", cloth, {0.3, 0.38}, {0.04, 0.96}, t * 0.35);
  // the hood lies on the withers, its opening a dark roll
  const auto collar2 = k.strap("shell", y.at, y.way, {.wide = r * 0.5, .thick = t * 1.2, .off = t * 1.4, .limbs = true});
  const RingPoint& top = collar2[0];
  const Skin s = k.skinAt(top.p);
  k.strap("trim", v3(y.at).addScaledVector(v3(y.way).normalize(), r * 0.24), y.way, {.wide = r * 0.1, .thick = t * 1.7, .off = t * 1.4, .limbs = true, .round = true});
  pad(k, "shell", top.p.clone().add(Vec3(0, r * 0.08, -r * 0.18)), {r * 0.62, r * 0.17, r * 0.4}, s, {.square = 0.25, .turn = {14, 0, 0}, .warp = [](Vec3& p) { p.y -= 0.9 * p.x * p.x; }});
  k.cord("trim", mapped(List<double>{-1, -0.5, 0, 0.5, 1}, [&](double x) { return Vec3(top.p.clone().add(Vec3(x * r * 0.56, r * (0.2 - 0.3 * x * x), r * (0.06 + 0.05 * x * x)))); }), r * 0.05, s);
  const auto belt = k.strap("trim", g.at, {0, 0, 1}, {.wide = r * 0.24, .thick = t, .off = t * 0.5, .arc = V2{88, 272}});
  for (double f : {0.14, 0.86}) { const RingPoint& b = along(belt, f); buckle(k, "metal", b, r * 0.26, {0, 1, 0}, k.trunkAt(b.p)); }
  const int n = int(fx::round(collar2.size() / 2.0));
  for (int d : {-1, 1}) { const Vec3& q = collar2[n + d].p; k.bead("metal", q, {r * 0.055, r * 0.055, r * 0.055}, k.skinAt(q), {.rows = 5, .cols = 8}); }
}

void rescue(Kit& k) {
  const Anchor& g = k.need("girth");
  const double r = g.r, t = r * 0.07;
  const Yoke y = yoke(k);
  const Sheet cloth = k.cover("shell", backLine(k, 0.2, 1.0, 7), {.reach = r * 1.75, .off = t * 0.5, .thick = t, .rows = 18, .hem = "trim"});
  for (double a : {0.12, 0.8}) patch(k, "shine", cloth, {a, a + 0.09}, {0.03, 0.97}, t * 0.3);
  const auto ring = k.strap("trim", y.at, y.way, {.wide = r * 0.3, .thick = t, .off = t * 0.4, .limbs = true}), belt = k.strap("trim", g.at, {0, 0, 1}, {.wide = r * 0.3, .thick = t, .off = t * 0.4, .arc = V2{70, 290}});
  const RingPoint &low = pick(ring, 0.5), &under = pick(belt, 0.5);
  lash(k, "trim", {low.p, low.p.clone().lerp(under.p, 0.5), under.p}, {.wide = r * 0.3, .thick = t, .off = t * 0.3});
  for (double f : {0.18, 0.82}) { const RingPoint& b = along(belt, f); buckle(k, "metal", b, r * 0.32, {0, 1, 0}, k.trunkAt(b.p)); }
  const int R = int(cloth.size()) - 1, C = int(cloth[0].size()) - 1;
  const auto mid = [&](double a, double b) { return cloth[int(fx::round(a * R))][int(fx::round(b * C))]; };
  grip(k, "trim", {mid(0.38, 0.5), UP}, {mid(0.72, 0.5), UP}, r * 0.34, t);
  for (const auto& [s, c] : {V2{1, 0.17}, V2{-1, 0.83}}) {
    const Vec3 q = mid(0.5, c), at = q.clone().add(Vec3(s * r * 0.12, 0, 0));
    const Skin skin = k.trunkAt(q);
    pad(k, "trim", at, {r * 0.17, r * 0.34, r * 0.42}, skin, {.square = 0.7});
    pad(k, "shell", at.clone().add(Vec3(s * r * 0.035, r * 0.17, 0)), {r * 0.18, r * 0.2, r * 0.45}, skin, {.square = 0.7});
    k.bead("metal", at.clone().add(Vec3(s * r * 0.21, r * 0.05, 0)), r * 0.05, skin, {.rows = 5, .cols = 8});
  }
  const Vec3 back = mid(0.24, 0.5);
  const Skin sk = k.trunkAt(back);
  pad(k, "trim", back.clone().addScaledVector(UP, r * 0.04), {r * 0.16, r * 0.07, r * 0.16}, sk);
  k.bead("lamp", back.clone().addScaledVector(UP, r * 0.13), {r * 0.11, r * 0.1, r * 0.11}, sk);
}

void bags(Kit& k) {
  const Anchor& g = k.need("girth");
  const double r = g.r, t = r * 0.06, z = g.at.z - r * 0.55;
  girth(k, "strap", 0.22, t * 0.6, r * 0.15);
  k.strap("strap", {0, g.at.y, z - r * 0.35}, {0, 0, 1}, {.wide = r * 0.2, .thick = t, .off = t * 0.6, .arc = V2{-95, 95}});
  k.sides([&](int s) {
    const auto side = k.flesh.hit({0, g.at.y + r * 0.1, z}, {double(s), 0, 0}, 1, true);
    const Vec3 p = side ? *side : Vec3(s * r, g.at.y, z), at = p.clone().add(Vec3(s * r * 0.22, -r * 0.1, 0));
    const Skin skin = k.trunkAt(p);
    pad(k, "bag", at, {r * 0.3, r * 0.56, r * 0.62}, skin, {.square = 0.65, .warp = [](Vec3& q) { q.x *= 1 - 0.18 * q.y; }});
    pad(k, "flap", at.clone().add(Vec3(s * r * 0.02, r * 0.3, 0)), {r * 0.33, r * 0.32, r * 0.66}, skin, {.square = 0.65});
    pad(k, "bag", at.clone().add(Vec3(s * r * 0.24, -r * 0.24, 0)), {r * 0.14, r * 0.24, r * 0.36}, skin, {.square = 0.65});
    for (double d : {-0.3, 0.3}) {
      const double x = at.x + s * r * 0.345;
      k.cord("strap", {{at.x + s * r * 0.2, at.y + r * 0.64, z + d * r}, {x, at.y + r * 0.42, z + d * r}, {x + s * r * 0.03, at.y + r * 0.08, z + d * r}, {x + s * r * 0.03, at.y - r * 0.12, z + d * r}}, Girth(t * 0.45, r * 0.06), skin, {.up = Vec3(s, 0, 0)});
      buckle(k, "metal", {Vec3(x + s * r * 0.05, at.y + r * 0.06, z + d * r), Vec3(s, 0, 0)}, r * 0.14, UP, skin);
    }
  });
  // the roll across the back, tied with two thongs, and the mug on it
  const auto over = k.flesh.hit({0, g.at.y, z}, UP, 1, true);
  const Vec3 top = over ? *over : Vec3(0, g.at.y + r, z), at = top.clone().addScaledVector(UP, r * 0.24);
  const Skin skin = k.trunkAt(top);
  const auto sized = [&](const List<V2>& p) { return mapped(p, [&](const V2& e) { return V2{e[0] * r, e[1] * r}; }); };
  lathe(k.sink("roll"), sized({{0.001, -0.82}, {0.12, -0.83}, {0.13, -0.79}, {0.2, -0.82}, {0.245, -0.8}, {0.26, -0.7}, {0.26, 0.7}, {0.245, 0.8}, {0.2, 0.82}, {0.13, 0.79}, {0.12, 0.83}, {0.001, 0.82}}), Mat4().makeRotationZ(PI / 2).setPosition(at), skin, {.cols = 14});
  for (double x : {-0.42, 0.42}) sweep(k.sink("strap"), round(12, [&](double a) { return at.clone().add(Vec3(x * r, cos(a) * r * 0.27, sin(a) * r * 0.27)); }), Girth(t * 0.5, r * 0.06), skin, {.closed = true, .cols = 6, .up = {1, 0, 0}});
  const Vec3 mug = at.clone().add(Vec3(r * 0.92, -r * 0.16, r * 0.02));
  lathe(k.sink("metal"), sized({{0.001, -0.14}, {0.13, -0.14}, {0.14, -0.1}, {0.14, 0.14}, {0.155, 0.15}, {0.13, 0.14}, {0.125, -0.08}, {0.001, -0.08}}), Mat4().makeTranslation(mug.x, mug.y, mug.z), skin, {.cols = 12});
}

void boots(Kit& k) {
  k.sides([&](int s, const Str& side) {
    for (const auto& [toe, up] : {std::pair<Str, Str>("Paw", "Hand"), std::pair<Str, Str>("Toe", "Foot")}) {
      const Vec3 at = v3(k.j(side + toe)), leg = v3(k.j(side + up));
      const Skin foot = k.on(side + toe);
      const auto far = [&](const V3& d) { const auto q = k.flesh.hit(at, d, 0.3); return (q ? *q : at).distanceTo(at); };
      const double out = far({double(s), 0, 0}), in = far({double(-s), 0, 0}), wide = max(out, in) + 0.009, front = far({0, 0, 1}) + 0.02, back = far({0, 0, -1}) + 0.008, long_ = (front + back) / 2;
      const Vec3 mid(at.x, 0, at.z + (front - back) / 2);
      // the foot of it is flat below and round before; the shaft goes up the leg, which bends in it
      k.bead("boot", {mid.x, 0.034, mid.z}, {wide, 0.036, long_}, foot, {.rows = 12, .cols = 18, .warp = [](Vec3& p) {
        p.y = p.y < -0.6 ? -0.6 : p.y;
        const double e = 1 + 0.12 * (1 - p.y * p.y);
        p.x *= e;
        p.z *= 1 + 0.05 * (1 - p.y * p.y);
        if (p.z > 0) p.y *= 1 - 0.18 * p.z;
      }});
      k.bead("sole", {mid.x, 0.0095, mid.z}, {wide * 1.14, 0.0115, long_ * 1.07}, foot, {.rows = 8, .cols = 18, .warp = [](Vec3& p) { p.y = sign(p.y) * pow(abs(p.y), 0.4); }});
      const double high = min(0.062, (leg.y - at.y) * 0.62);
      const Vec3 top = at.clone().lerp(leg, high / max(0.01, leg.y - at.y));
      const auto edge = k.flesh.hit(top, {double(s), 0, 0}, 0.2);
      const double r = (edge ? *edge : top).distanceTo(top) + 0.009;
      const auto skin = k.chain({side + up, side + toe});
      sweep(k.sink("boot"), {Vec3(at.x, 0.03, at.z - 0.004), at.clone().lerp(top, 0.55), top}, [&](double f) { return Girth(lerp(wide * 0.86, r, smoothstep(0, 0.7, f))); }, [&](const Vec3& p) { return skin(p); }, {.cols = 14, .up = {0, 0, 1}});
      const Vec3 x(1, 0, 0), z = Vec3().crossVectors(x, top.clone().sub(at).normalize());
      const auto ring = [&](const Vec3& c, double R, double w, std::string_view channel) { sweep(k.sink(channel), round(14, [&](double a) { return c.clone().addScaledVector(x, cos(a) * R).addScaledVector(z, sin(a) * R); }), w, skin(c), {.closed = true, .cols = 6}); };
      ring(top, r, 0.0055, "boot");
      const Vec3 tie = at.clone().lerp(top, 0.62);
      ring(tie, r + 0.003, 0.0062, "strap");
      pad(k, "strap", tie.clone().add(Vec3(s * (r + 0.006), 0, 0.006)), {0.005, 0.0105, 0.014}, skin(tie), {.square = 0.7});
    }
  });
}

void cone(Kit& k) {
  const Anchor& a = k.need("neck");
  const Vec3 nose = k.need("nose").at, eye = v3(k.j("LeftEye")).setX(0), way = eye.clone().lerp(nose, 0.35).sub(a.at).normalize();
  const double high = nose.clone().sub(a.at).dot(way) * 0.82, r0 = a.r * 1.1, r1 = r0 + high * 0.6;
  const Vec3 x(1, 0, 0), z = Vec3().crossVectors(x, way);
  const Mat4 m = Mat4().makeBasis(x, way, z).setPosition(a.at);
  const Skin neck = k.skinAt(a.at), head = k.on("Head");
  // it goes with the head, and is held at the neck
  const auto skin = [&](const Vec3& p) {
    const double f = smoothstep(0, 0.35, p.clone().sub(a.at).dot(way) / high);
    Skin s;
    for (int i = 0; i < BONE_COUNT; i++) s[i] = float(lerp(neck[i], head[i], f));
    return s;
  };
  lathe(k.sink("cone"), filled(7, [&](int i) { return V2{lerp(r0, r1, i / 6.0), (high * i) / 6}; }), m, skin, {.cols = 28});
  const auto hoop = [&](double y, double r, double w, std::string_view channel) { sweep(k.sink(channel), round(32, [&](double q) { return Vec3(cos(q) * r, y, sin(q) * r).applyMatrix4(m); }), w, skin, {.closed = true, .cols = 8}); };
  hoop(high, r1, a.r * 0.07, "trim");
  hoop(0, r0, a.r * 0.1, "tie");
  // where its two ends lap over, with three snaps
  for (double f : {0.25, 0.52, 0.8}) { const double r = lerp(r0, r1, f); const Vec3 p = Vec3(cos(0.6) * r, high * f, sin(0.6) * r).applyMatrix4(m); k.bead("trim", p, a.r * 0.08, skin(p), {.rows = 5, .cols = 8}); }
  for (int s : {1, -1}) { const Vec3 p = Vec3(s * r0 * 0.2, 0, -r0 * 1.05).applyMatrix4(m); k.lock(p, {s * 0.8, -0.3, -0.5}, {.len = a.r * 0.6, .wide = a.r * 0.1, .thick = 0.25, .droop = 0.4, .skin = neck, .sink = "tie", .belly = 0.6}); }
}

void barrel(Kit& k) {
  const Collar c = collar(k, 0.42);
  const double r = c.a.r, R = r * 0.44, L = r * 0.62;
  const RingPoint& low = c.low;
  const Skin skin = k.skinAt(low.p);
  const Vec3 at = low.p.clone().addScaledVector(low.n, R * 0.72).add(Vec3(0, -R * 0.95, 0));
  const Mat4 m = Mat4().makeRotationZ(PI / 2).setPosition(at);
  constexpr V2 stave[] = {{0.001, -0.9}, {0.62, -0.9}, {0.68, -0.98}, {0.8, -1}, {0.84, -0.9}, {0.93, -0.5}, {1, 0}, {0.93, 0.5}, {0.84, 0.9}, {0.8, 1}, {0.68, 0.98}, {0.62, 0.9}, {0.001, 0.9}};
  lathe(k.sink("wood"), mapped(stave, [&](const V2& p) { return V2{p[0] * R, p[1] * L}; }), m, skin, {.cols = 18});
  for (double y : {-0.72, -0.4, 0.4, 0.72}) { const double h = R * (1 - 0.2 * y * y) * 1.015; lathe(k.sink("metal"), {{h * 0.97, y * L - R * 0.09}, {h * 1.05, y * L - R * 0.08}, {h * 1.05, y * L + R * 0.08}, {h * 0.97, y * L + R * 0.09}}, m, skin, {.cols = 18}); }
  k.bead("wood", at.clone().add(Vec3(0, R * 0.1, R * 1.02)), {R * 0.17, R * 0.17, R * 0.14}, skin);
  for (double s : {-0.55, 0.55}) k.cord("strap", {low.p.clone().add(Vec3(s * L, r * 0.06, -c.t)), low.p.clone().addScaledVector(low.n, c.t * 0.8).add(Vec3(s * L, -r * 0.06, 0)), at.clone().add(Vec3(s * L, R * 0.95, -R * 0.2))}, Girth(c.t * 0.4, r * 0.09), skin, {.up = {0, 0, 1}});
}

void spikes(Kit& k) {
  const Collar c = collar(k, 0.56);
  const double r = c.a.r;
  const int n = int(c.ring.size()), clasp = int(fx::round(n * 0.3));
  for (int i = 0; i < n; i++) {
    if (std::abs(i - clasp) < 2) continue;
    const RingPoint& q = c.ring[i];
    const Skin s = k.skinAt(q.p);
    if (i % 2) for (double d : {-0.32, 0.32}) k.bead("metal", q.p.clone().addScaledVector(c.a.ahead, d * c.w), r * 0.045, s, {.rows = 4, .cols = 7});
    else k.spike("metal", {q.p.clone().addScaledVector(q.n, -r * 0.03), q.p.clone().addScaledVector(q.n, r * 0.13), q.p.clone().addScaledVector(q.n, r * 0.3)}, r * 0.085, s, {.tip = 0.05, .cols = 8, .steps = 3});
  }
}

void bowtie(Kit& k) {
  const Collar c = collar(k, 0.24);
  const double r = c.a.r;
  const RingPoint& low = c.low;
  const Skin s = k.skinAt(low.p);
  const Vec3 at = low.p.clone().addScaledVector(low.n, r * 0.1);
  for (int x : {1, -1}) k.bead("bow", at.clone().add(Vec3(x * r * 0.44, 0, 0)), {r * 0.46, r * 0.36, r * 0.17}, s, {.rows = 10, .cols = 16, .warp = [&](Vec3& p) {
    const double f = clamp((p.x * x + 1) / 2, 0, 1);
    p.y = sign(p.y) * pow(abs(p.y), 0.7) * (0.35 + 0.75 * f);
    p.z *= 0.7 + 0.5 * f - 0.4 * exp(-pow(p.y / 0.25, 2)) * f;
  }, .turn = {(atan2(-low.n.y, low.n.z) * 180) / PI, 0, 0}});
  k.bead("bow", at.clone().addScaledVector(low.n, r * 0.06), {r * 0.14, r * 0.17, r * 0.17}, s);
}

void flowers(Kit& k) {
  const Anchor& a = k.need("hat");
  const Skin s = k.on(a.bone);
  constexpr int n = 27;
  const double brow = k.j("LeftEye")[1] + 0.036 * k.b("head");
  const auto ring = filled(n, [&](int i) {
    // a hoop laid down on the crown of the head: it lies where there is a head under it and hangs a little where there is none
    const double q = (double(i) / n) * PI * 2;
    const Vec3 d(sin(q), 0, cos(q)), p = a.at.clone().addScaledVector(a.ahead, -a.r * 0.2).addScaledVector(d, a.r * 0.92);
    const auto on = k.flesh.hit({p.x, a.at.y + a.r, p.z}, {0, -1, 0}, a.r * 3);
    return RingPoint{p.clone().setY(max(on ? on->y : -9, brow, a.at.y - a.r * 0.55) + a.r * 0.06), d};
  });
  for (double d : {0.0, PI}) sweep(k.sink("leaf"), mapped(ring, [&](const RingPoint& q, int i) { return Vec3(q.p.clone().addScaledVector(UP, a.r * 0.055 * sin(i * 1.4 + d)).addScaledVector(q.n, a.r * 0.045 * cos(i * 1.4 + d))); }), a.r * 0.055, s, {.closed = true, .cols = 6});
  for (int i = 0; i < n; i++) {
    const RingPoint& q = ring[i];
    const Vec3 out = q.n.clone().addScaledVector(UP, 0.55).normalize();
    if (i % 3 == 0) flower(k, i % 2 ? "red" : "white", "heart", q.p.clone().addScaledVector(out, a.r * 0.06), out, a.r * (i % 2 ? 0.27 : 0.24), s, i % 2 ? 5 : 8);
    else k.lock(q.p, ring[(i + 1) % n].p.clone().sub(q.p).normalize().multiplyScalar(i % 3 == 1 ? 1 : -1).addScaledVector(UP, i % 3 == 1 ? 0.7 : -0.5).addScaledVector(q.n, 0.6), {.len = a.r * 0.3, .wide = a.r * 0.085, .thick = 0.25, .droop = 0.1, .skin = s, .points = 4, .sink = "leaf", .belly = 0.4});
  }
}

void goggles(Kit& k) {
  const double hs = build(k.traits).hs, R = 0.031 * hs;
  const Skin s = k.on("Head");
  List<Vec3> out;
  k.sides([&](int g, const Str& side) {
    const Vec3 e = v3(k.j(side + "Eye")), d = Vec3(0.5 * g, 0.06, 1).normalize(), x = Vec3().crossVectors(d, UP).normalize();
    const Mat4 m = Mat4().makeBasis(x, d, Vec3().crossVectors(x, d)).setPosition(e);
    const auto turned = [&](std::string_view channel, const List<V2>& prof) { lathe(k.sink(channel), mapped(prof, [&](const V2& p) { return V2{p[0] * R, p[1] * R}; }), m, s, {.cols = 20}); };
    turned("cup", {{1.02, -0.75}, {1.2, -0.3}, {1.16, 0.25}, {1.06, 0.52}});
    turned("rim", {{1.0, 0.44}, {1.13, 0.46}, {1.15, 0.58}, {1.05, 0.68}, {0.94, 0.62}, {0.93, 0.5}});
    turned("lens", {{0.96, 0.54}, {0.5, 0.65}, {0.001, 0.68}});
    out.push_back(e.clone().addScaledVector(d, R * 0.05).add(Vec3(g * R * 0.85, 0, -R * 0.55)));
  });
  const auto inner = [&](const Vec3& e) { return Vec3(e.clone().add(Vec3(-sign(e.x) * R * 0.75, 0, R * 0.62))); };
  const Vec3 l = inner(v3(k.j("LeftEye"))), r = inner(v3(k.j("RightEye")));
  k.cord("rim", {l, l.clone().lerp(r, 0.5).add(Vec3(0, R * 0.16, R * 0.1)), r}, R * 0.13, s);
  // the strap goes under the ears and round the back of the skull
  const auto h = k.local("Head", hs);
  lash(k, "strap", {out[0], h(0.085, 0.045, 0.045), h(0.085, 0.03, 0.0), h(0, 0.03, -0.045), h(-0.085, 0.03, 0.0), h(-0.085, 0.045, 0.045), out[1]}, {.wide = R * 0.62, .thick = R * 0.13, .skin = s, .n = 26});
}

void ballInMouth(Kit& k) {
  const Anchor& a = k.need("mouth");
  const Build& m = build(k.traits);
  const double R = 0.034 * m.hs;
  const Skin s = k.on(a.bone);
  const Vec3 c(0, a.at.y - R * 0.1, k.local("Head", m.hs)(0, 0, m.nose[2])[2] - R * 0.4);
  k.bead("ball", c, R, s, {.rows = 14, .cols = 20});
  // the seam runs round it in one closed wave
  sweep(k.sink("seam"), round(40, [&](double q) { const double y = 0.62 * sin(2 * q), w = sqrt(1 - y * y); return Vec3(cos(q) * w, y, sin(q) * w).multiplyScalar(R * 1.004).add(c); }), R * 0.055, s, {.closed = true, .cols = 6});
}

void stick(Kit& k) {
  const Anchor& a = k.need("mouth");
  const double hs = build(k.traits).hs, L = 0.21 * hs, r = 0.0125 * hs;
  const Skin s = k.on(a.bone);
  const auto at = [&](double x, double y, double z) { return Vec3(a.at.clone().add(Vec3(x * L, y * L, z * L))); };
  const Curve line = curve({at(-1, 0.02, -0.1), at(-0.55, -0.05, 0.02), at(-0.1, 0, 0), at(0.4, 0.035, 0.03), at(1.05, -0.04, -0.08)});
  sweep(k.sink("bark"), filled(19, [&](int i) { return line(i / 18.0); }), [&](double f) { return Girth(r * (1.12 - 0.35 * f + 0.14 * sin(f * 23) * sin(f * 9))); }, s, {.cols = 9, .caps = true});
  for (const auto& [f, w] : {V2{0, 1.02}, V2{1, 0.72}}) k.bead("cut", line(f), {r * 0.3, r * w, r * w}, s, {.rows = 6, .cols = 10});
  const Vec3 fork = line(0.74), tip = fork.clone().add(Vec3(L * 0.26, L * 0.24, L * 0.06));
  k.spike("bark", {fork, fork.clone().lerp(tip, 0.5).add(Vec3(0, L * 0.02, 0)), tip}, r * 0.62, s, {.tip = 0.4});
  for (const V3& d : {V3{0.8, 0.8, 0.2}, V3{0.2, 1, -0.3}, V3{1, 0.1, 0.3}}) k.lock(tip, d, {.len = L * 0.24, .wide = L * 0.07, .thick = 0.18, .droop = 0.15, .skin = s, .points = 5, .sink = "leaf", .belly = 0.45});
}

void tailbow(Kit& k) {
  // a third of the way down, as wide as the tail is there: the least it measures, for the rump may be close by
  const auto T = mapped(k.skel.roles.tail, [&](const Str& b) { return v3(k.j(b)); });
  const Curve c0 = curve(T);
  const double f = 0.36;
  const Vec3 way = c0(f + 0.08).sub(c0(f - 0.08)).normalize(), c = c0(f);
  const Skin skin = k.skinAt(c);
  auto out = mapped(k.ring(c, way, 12, 0, true), [&](const RingPoint& q) { return q.p.distanceTo(c); });
  std::stable_sort(out.begin(), out.end());
  const double r = min(out[4], 0.05) + (furOf(k) ? 0.006 : 0.002), size = max(r * 1.9, 0.05 * k.b("head"));
  // the bow sits on the outside of the bend, or on top
  Vec3 n = c.clone().sub(T[0].clone().lerp(T.back(), 0.5));
  // (as it is before a step is taken, `n` says how far that step goes)
  const auto square = [&] { const double off = -n.dot(way); n.addScaledVector(way, off); };
  const double first = -n.clone().setX(0).dot(way);
  n.setX(0).addScaledVector(way, first).normalize().add(Vec3(0, 0.6, -0.4));
  square();
  square();
  n.normalize();
  const Vec3 x(1, 0, 0), y = Vec3().crossVectors(way, x).normalize();
  sweep(k.sink("ribbon"), round(16, [&](double a) { return c.clone().addScaledVector(x, cos(a) * r).addScaledVector(y, sin(a) * r); }), Girth(size * 0.17, size * 0.06), skin, {.closed = true, .cols = 8, .up = way});
  bow(k, "ribbon", c.clone().addScaledVector(n, r + size * 0.06), n, x, size, skin);
}

List<WearDef> wardrobe() {
  const ChannelLook strap{"leather", "#6b4128"}, metal{"metal", "#c4bba4"};
  return {
    {.id = "dog-harness", .label = "Harness", .about = "A padded harness with a grip on the back and a ring to clip a lead to.", .slot = "body",
     .channels = {{"strap", {"cloth", "#c2452d"}}, {"pad", {"felt", "#33363d"}}, {"metal", metal}}, .build = harness},
    {.id = "dog-sweater", .label = "Pullover", .about = "Knitted at home, with a rolled collar, short sleeves and two stripes.", .slot = "body",
     .channels = {{"wool", {"knit", "#3f6f7d"}}, {"trim", {"knit", "#e4d6b4"}}}, .build = sweater},
    {.id = "dog-raincoat", .label = "Raincoat", .about = "Yellow and waterproof, with the hood folded back and a band that shines.", .slot = "body",
     .channels = {{"shell", {"rubber", "#e2b32c"}}, {"trim", {"rubber", "#3d5a66"}}, {"shine", {"plastic", "#dfe5e6"}}, {"metal", metal}}, .build = raincoat},
    {.id = "dog-rescue", .label = "Rescue vest", .about = "Bright orange, with shining bands, two pouches, a grip and a lamp.", .slot = "body",
     .channels = {{"shell", {"cloth", "#e0632a"}}, {"trim", {"cloth", "#2f3a44"}}, {"shine", {"plastic", "#e8ecd8"}}, {"lamp", {"glow", "#ffdf6b"}}, {"metal", metal}}, .build = rescue},
    {.id = "dog-bags", .label = "Saddlebags", .about = "Two packs, a rolled blanket and a tin mug: it carries its own things.", .slot = "back",
     .channels = {{"bag", {"cloth", "#7a7447"}}, {"flap", {"cloth", "#5f5a37"}}, {"strap", strap}, {"roll", {"stripe", "#b0563a"}}, {"metal", metal}}, .build = bags},
    {.id = "dog-boots", .label = "Boots", .about = "Four rubber boots with thick soles, against salt and thorns.", .slot = "feet",
     .channels = {{"boot", {"rubber", "#c9402f"}}, {"sole", {"rubber", "#2d2b2e"}}, {"strap", {"cloth", "#3b3f48"}}}, .build = boots},
    {.id = "dog-cone", .label = "Cone", .about = "The collar nobody asked for, so that it leaves the bandage alone.", .slot = "neck",
     .channels = {{"cone", {"glass", "#dfeaee", 0.32}}, {"trim", {"plastic", "#5b93b4"}}, {"tie", {"cloth", "#efe9da"}}}, .build = cone},
    {.id = "dog-barrel", .label = "Barrel", .about = "A small oak barrel on a broad collar, for whoever is found in the snow.", .slot = "neck",
     .channels = {{"strap", strap}, {"wood", {"leather", "#a9713c"}}, {"metal", metal}}, .build = barrel},
    {.id = "dog-spikes", .label = "Studded collar", .about = "Broad black leather with a row of spikes, for a dog that would not hurt a fly.", .slot = "neck",
     .channels = {{"strap", {"leather", "#2b2626"}}, {"metal", metal}}, .build = spikes},
    {.id = "dog-bowtie", .label = "Bow tie", .about = "For weddings: a bow at the throat, and somewhere the rings.", .slot = "neck",
     .channels = {{"strap", {"cloth", "#f1ebdc"}}, {"bow", {"stripe", "#8d2f4a"}}, {"metal", metal}}, .build = bowtie},
    {.id = "dog-flowers", .label = "Flower crown", .about = "Daisies and poppies from the meadow, twined with ivy.", .slot = "head",
     .channels = {{"leaf", {"cloth", "#5b7a3a"}}, {"white", {"cloth", "#f4efe0"}}, {"red", {"cloth", "#d6503c"}}, {"heart", {"felt", "#e8b53a"}}}, .build = flowers},
    {.id = "dog-goggles", .label = "Goggles", .about = "For the sidecar: two round glasses in leather cups on a strap.", .slot = "face",
     .channels = {{"cup", {"leather", "#7a4a2a"}}, {"rim", {"metal", "#c9a24e"}}, {"lens", {"glass", "#e39a3c", 0.45}}, {"strap", {"leather", "#3b2a20"}}}, .build = goggles},
    {.id = "dog-ball", .label = "Ball", .about = "A felt ball, well chewed. It is yours if you throw it.", .slot = "face",
     .channels = {{"ball", {"felt", "#c9d24a"}}, {"seam", {"cloth", "#f3f1e2"}}}, .build = ballInMouth},
    {.id = "dog-stick", .label = "Stick", .about = "The best stick in the wood.", .slot = "face",
     .channels = {{"bark", {"leather", "#6d4c31"}}, {"cut", {"leather", "#d9b987"}}, {"leaf", {"cloth", "#6f8f3e"}}}, .build = stick},
    {.id = "dog-tailbow", .label = "Bow on the tail", .about = "A satin ribbon where the wagging is.", .slot = "tail",
     .channels = {{"ribbon", {"cloth", "#c94f7c"}}}, .build = tailbow},
  };
}

SpeciesDef dog() {
  return {
    .id = "dog",
    .label = "Dog",
    .about = "A friend on four legs, from a dachshund to a wolfish husky.",
    .group = "pets",
    .plan = "quadruped",
    .scale = 1,
    .sliders = {
      {"legs", {"Legs", 0.4, 1.25}},
      {"trunk", {"Length", 0.75, 1.4}},
      {"bulk", {"Bulk", 0.7, 1.5}},
      {"chest", {"Chest", 0.75, 1.3}},
      {"waist", {"Drawn-up waist", 0, 2, 1}},
      {"neck", {"Neck", 0.6, 1.3}},
      {"head", {"Head", 0.75, 1.45}},
      {"muzzle", {"Muzzle", 0.2, 1.4}},
      {"jowls", {"Jowls", 0.4, 2}},
      {"ears", {"Ears", 0.6, 1.6}},
      {"tail", {"Tail", 0.15, 1.3}},
      {"fur", {"Fur", 0.2, 1.6, 0.6}},
    },
    .options = {
      {"coat", {"Coat", {"short", "long", "shaggy", "wire", "curly"}}},
      {"ears", {"Ears", {"pricked", "folded", "hanging", "rose", "odd"}}},
      {"tail", {"Tail", {"sabre", "curled", "upright"}}},
    },
    .patterns = {"saddle", "plain", "wolf", "mask", "points", "blaze", "bobtail", "tricolour", "cross", "patches", "spotted", "brindle", "merle"},
    .colors = {{"coat", "#b98a56"}, {"dark", "#3a2d26"}, {"light", "#efe3cc"}, {"eyes", "#6b3f1d"}, {"nose", "#2a2120"}, {"earIn", "#c99a86"}, {"mouth", "#4e1d24"}},
    .breeds = {
      {"shepherd", {.label = "Shepherd", .about = "A herding dog with a black saddle and pricked ears.", .options = {{"coat", "long"}}}},
      {"husky", {.label = "Husky", .about = "Thick grey and white fur, a mask and a tail over its back.", .size = 0.94, .body = {{"fur", 1.2}, {"legs", 0.96}, {"bulk", 1.1}, {"muzzle", 0.85}, {"jowls", 0.9}, {"ears", 0.82}}, .options = {{"coat", "long"}, {"tail", "curled"}}, .pattern = "wolf", .colors = {{"coat", "#7d858f"}, {"dark", "#3c434d"}, {"light", "#f4f2ec"}, {"eyes", "#7fc0dc"}}, .manner = {.tail = 0, .tailRun = -25}}},
      {"retriever", {.label = "Retriever", .about = "Golden, soft-eared and good-tempered.", .size = 0.95, .body = {{"fur", 1}, {"muzzle", 0.88}, {"jowls", 1.3}, {"bulk", 1.12}, {"waist", 0.6}, {"ears", 1}, {"head", 1.06}}, .options = {{"coat", "long"}, {"ears", "hanging"}}, .pattern = "plain", .colors = {{"coat", "#d3a05a"}, {"dark", "#a87436"}, {"light", "#ecd3a0"}}}},
      {"dachshund", {.label = "Dachshund", .about = "Long, low and sure of itself.", .size = 0.62, .body = {{"legs", 0.44}, {"trunk", 1.36}, {"chest", 0.95}, {"muzzle", 1.12}, {"jowls", 0.8}, {"ears", 1.25}, {"head", 1.18}, {"bulk", 0.98}, {"waist", 0.6}, {"tail", 1.05}}, .options = {{"ears", "hanging"}}, .pattern = "points", .colors = {{"coat", "#6e351d"}, {"dark", "#4a2415"}, {"light", "#c17f4a"}}}},
      {"dalmatian", {.label = "Dalmatian", .about = "White with black spots, a carriage dog.", .size = 0.97, .body = {{"legs", 1.06}, {"jowls", 1.05}, {"ears", 0.95}, {"bulk", 0.98}}, .options = {{"ears", "hanging"}}, .pattern = "spotted", .colors = {{"coat", "#f3f0e8"}, {"dark", "#1f1c1b"}, {"light", "#f7f4ee"}}}},
      {"pug", {.label = "Pug", .about = "Small and square with a flat black face.", .size = 0.5, .body = {{"legs", 0.66}, {"trunk", 0.84}, {"bulk", 1.35}, {"chest", 1.05}, {"waist", 0.4}, {"neck", 0.7}, {"head", 1.4}, {"muzzle", 0.24}, {"jowls", 1.3}, {"tail", 0.6}, {"ears", 0.8}}, .options = {{"ears", "folded"}, {"tail", "curled"}}, .pattern = "mask", .colors = {{"coat", "#d9b98a"}, {"dark", "#2b2422"}, {"light", "#e6cda6"}}, .manner = {.tail = 0, .tailRun = -10, .wag = 8}}},
      {"bulldog", {.label = "Bulldog", .about = "Low, broad and bow-legged, with a face full of folds and an underbite.", .size = 0.62, .body = {{"legs", 0.58}, {"trunk", 0.92}, {"bulk", 1.5}, {"chest", 1.12}, {"waist", 1.3}, {"neck", 0.62}, {"head", 1.38}, {"muzzle", 0.34}, {"jowls", 2}, {"tail", 0.18}, {"ears", 0.75}}, .options = {{"ears", "rose"}}, .pattern = "blaze", .colors = {{"coat", "#b07a48"}, {"dark", "#4a2f22"}, {"light", "#f2ebdd"}}}},
      {"greyhound", {.label = "Greyhound", .about = "All chest, waist and legs: the quickest there is.", .size = 1.1, .body = {{"legs", 1.16}, {"trunk", 1.04}, {"bulk", 0.76}, {"chest", 1.12}, {"waist", 2}, {"neck", 1.18}, {"head", 0.86}, {"muzzle", 1.36}, {"jowls", 0.55}, {"tail", 1.15}, {"ears", 0.8}}, .options = {{"ears", "rose"}}, .pattern = "brindle", .colors = {{"coat", "#9c7a58"}, {"dark", "#3b2c25"}, {"light", "#e9dcc6"}}, .manner = {.tail = -8, .tailRun = 24, .wag = 10}}},
      {"poodle", {.label = "Poodle", .about = "Clipped into clouds: a mane, a topknot, bracelets and a pompon.", .size = 0.85, .body = {{"legs", 1.1}, {"trunk", 0.88}, {"bulk", 0.84}, {"waist", 1.5}, {"neck", 1.1}, {"head", 1.02}, {"muzzle", 1.02}, {"jowls", 0.7}, {"ears", 0.95}, {"tail", 0.75}}, .options = {{"coat", "curly"}, {"ears", "hanging"}, {"tail", "upright"}}, .pattern = "plain", .colors = {{"coat", "#ece4da"}, {"dark", "#a99a8c"}, {"light", "#efcdbf"}}, .manner = {.neck = 5, .tail = 0, .tailRun = -18, .wag = 10}}},
      {"corgi", {.label = "Corgi", .about = "A big dog on very short legs, with ears like sails.", .size = 0.58, .body = {{"legs", 0.42}, {"trunk", 1.18}, {"bulk", 1.18}, {"chest", 1}, {"waist", 0.4}, {"neck", 0.95}, {"head", 1.22}, {"muzzle", 0.8}, {"jowls", 0.75}, {"ears", 1.02}, {"tail", 0.2}, {"fur", 0.7}}, .options = {{"coat", "long"}}, .pattern = "blaze", .colors = {{"coat", "#cf8a45"}, {"dark", "#5a3a26"}, {"light", "#f6f0e4"}}}},
      {"sheepdog", {.label = "Sheepdog", .about = "A walking rug: nobody has seen its eyes.", .size = 0.98, .body = {{"bulk", 1.15}, {"waist", 0.4}, {"head", 1.08}, {"muzzle", 0.85}, {"jowls", 1.3}, {"ears", 0.9}, {"tail", 0.2}, {"fur", 1.1}}, .options = {{"coat", "shaggy"}, {"ears", "hanging"}}, .pattern = "bobtail", .colors = {{"coat", "#8b929b"}, {"dark", "#5c636d"}, {"light", "#f3f0e8"}}}},
      {"terrier", {.label = "Terrier", .about = "A beard, two eyebrows and an opinion.", .size = 0.56, .body = {{"legs", 0.84}, {"trunk", 0.86}, {"neck", 1.05}, {"head", 1.12}, {"muzzle", 0.95}, {"jowls", 1.1}, {"ears", 0.9}, {"tail", 0.5}, {"fur", 0.9}}, .options = {{"coat", "wire"}, {"ears", "folded"}, {"tail", "upright"}}, .pattern = "tricolour", .colors = {{"coat", "#c08a50"}, {"dark", "#2f2723"}, {"light", "#f1ebdd"}}, .manner = {.tail = 0, .tailRun = -12, .tempo = 1.15}}},
      {"mongrel", {.label = "Mongrel", .about = "A bit of everything, one ear up and one down.", .size = 0.78, .body = {{"legs", 0.9}, {"bulk", 0.95}, {"head", 1.12}, {"muzzle", 0.92}, {"ears", 0.85}, {"tail", 0.95}, {"fur", 0.75}}, .options = {{"coat", "wire"}, {"ears", "odd"}}, .pattern = "patches", .colors = {{"coat", "#cdb38a"}, {"dark", "#6b4a33"}, {"light", "#f3ebda"}}}},
      {"mountain", {.label = "Mountain dog", .about = "Huge, heavy and kind, for deep snow.", .size = 1.2, .body = {{"legs", 0.94}, {"bulk", 1.46}, {"chest", 1.14}, {"waist", 0.2}, {"neck", 0.85}, {"head", 1.24}, {"muzzle", 0.62}, {"jowls", 1.95}, {"ears", 0.85}, {"fur", 1.15}}, .options = {{"coat", "long"}, {"ears", "hanging"}}, .pattern = "cross", .colors = {{"coat", "#a85f30"}, {"dark", "#2c2624"}, {"light", "#f4ede0"}}}},
    },
    .skeleton = skeleton,
    .jawOpen = 8,
    .flesh = flesh,
    .paint = paint,
    .parts = parts,
    .under = {.options = {{"coat", "short"}}},
    .channels = {{"nose", {"rubber", "nose"}}},
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] - 0.01 && y > k.j("Head")[1] - 0.12 ? 2.0 : 1.0; },
    .manner = {.neck = 0, .head = -8, .tail = 10, .tailRun = 30, .wag = 16, .wagRate = 1.2, .graze = 68},
    .gaits = {{"gallop", {.arch = {.much = 30, .at = 0.93}}}},
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_dog() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::dog());
}
}  // namespace fx
