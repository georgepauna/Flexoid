#include "../../core/prims.h"
#include "../cervids.h"
#include "../paint.h"

namespace fx::animals {

namespace {

using namespace quadruped_clips;
using namespace cervids;
using cervids::M;

/** An impala's bones as it stands, 1.2 m to a unit: 0.77 at the withers. What a leg stands on is the fetlock. */
const Joints& JOINTS() {
  static const Joints q{
    .body = {0.64, -0.03}, .loin = {0.65, -0.135}, .hips = {0.655, -0.225}, .chest = {0.64, 0.08},
    .neck = {{0.68, 0.188}, {0.768, 0.244}, {0.855, 0.285}, {0.936, 0.312}}, .head = {1.002, 0.33},
    .tail = {{0.71, -0.336}, {0.676, -0.39}, {0.612, -0.417}, {0.536, -0.425}, {0.46, -0.426}},
    .fore = {.x = 0.058, .foot = 0.046, .blade = {0.72, 0.155}, .shoulder = {0.545, 0.25}, .elbow = {0.478, 0.162}, .wrist = {0.274, 0.171}, .ball = {0.082, 0.162}},
    .hind = {.x = 0.06, .foot = 0.05, .hip = {0.625, -0.252}, .knee = {0.49, -0.174}, .hock = {0.312, -0.35}, .ball = {0.085, -0.336}},
  };
  return q;
}
Look lookOf(const Traits& t) {
  const auto& b = t.body;
  return {
    .legs = b["legs"], .trunk = b["trunk"], .neck = b["neck"], .tail = b["tail"],
    .head = 1.06 * b["head"] * (1 + 0.16 * t.toon), .hang = 38 + 26 * (1 - b["poise"]), .long_ = 0.86 * b["muzzle"], .droop = 0.55 * b["nose"], .snout = (1 + 0.5 * max(0.0, b["nose"])) * b["snout"], .roman = b["nose"],
    .lean = 55 * (b["poise"] - 1), .throat = b["throat"],
    .bulk = b["bulk"], .deep = (0.5 + 0.5 * b["bulk"]) * (1 + 0.12 * b["hump"]), .belly = b["belly"], .hump = 0.075 * b["hump"], .croup = 0.035 * b["rump"],
    .bone = 0.45 + 0.55 * b["bone"], .hoof = b["hooves"],
    .ears = b["ears"], .perk = b["perk"], .eyes = b["eyes"],
  };
}

// ---- horns ----------------------------------------------------------------------------------------------------------------------------------------
void horns(Kit& k) {
  const Str kind = k.opt("horns");
  const double size = k.b("horns");
  if (kind == "none" || size < 0.12) return;
  const Look l = lookOf(k.traits);
  const Vec3 root = v3(headOf(k.skel, l)(kind == "hooks" ? 0.012 : 0.0175, 0.03, kind == "spears" ? 0.05 : 0.046));
  const double S = size * l.head, T = 1.18 * pow(size, 0.6) * l.head;
  const auto off = [&](double x, double y, double z) { return root + Vec3(x * S, y * S, z * S); };
  const auto grown = [&](double r, double tip = 0.12, double power = 1.4) { return [=](double f) { return Girth(r * T * lerp(1, tip, pow(f, power))); }; };
  if (kind == "lyre") bough(k, {.line = {off(0, -0.01, 0), off(0.016, 0.05, -0.036), off(0.062, 0.125, -0.092), off(0.118, 0.215, -0.122), off(0.128, 0.305, -0.105), off(0.104, 0.39, -0.062), off(0.088, 0.44, -0.035)}, .r = grown(0.0185), .rings = 15, .deep = 0.2, .steps = 60, .cols = 10, .pale = {0.25, 0}, .on = "horn"});
  if (kind == "ringed") bough(k, {.line = {off(0, -0.01, 0), off(0.008, 0.075, -0.036), off(0.024, 0.16, -0.085), off(0.042, 0.245, -0.115), off(0.046, 0.32, -0.112), off(0.038, 0.365, -0.095)}, .r = grown(0.0178), .rings = 16, .deep = 0.24, .steps = 64, .cols = 10, .pale = {0.25, 0}, .on = "horn"});
  if (kind == "spears") bough(k, {.line = {off(0, -0.01, 0), off(0.022, 0.15, -0.115), off(0.05, 0.31, -0.225), off(0.084, 0.48, -0.325), off(0.105, 0.58, -0.375)}, .r = grown(0.0165, 0.14, 1.6), .rings = 24, .deep = 0.17, .steps = 84, .cols = 9, .pale = {0.3, 0.05}, .on = "horn"});
  if (kind == "corkscrew" || kind == "twist") {
    // a screw that climbs back and out, wide open: two and a half rounds of it, or one
    const bool big = kind == "corkscrew";
    const double turns = big ? 2.35 : 1.05, len = (big ? 0.56 : 0.4) * S, wind = (big ? 0.062 : 0.045) * S;
    const Vec3 d = Vec3(big ? 0.36 : 0.22, 1, big ? -0.5 : -0.72).normalize(), x = Vec3(1, 0, 0).addScaledVector(d, -d.x).normalize(), y = Vec3().crossVectors(d, x);
    const int n = toInt(round(turns * 14));
    const List<Vec3> line = filled(n + 1, [&](int i) {
      const double v = double(i) / n, q = v * turns * PI * 2 + (big ? 2.6 : 2.4), w = wind * smoothstep(0, 0.22, v) * (1 - 0.45 * v);
      return root.clone().addScaledVector(d, len * v - 0.01 * S).addScaledVector(x, cos(q) * w).addScaledVector(y, sin(q) * w);
    });
    bough(k, {.line = line, .r = grown(big ? 0.0225 : 0.0215, 0.1, 1.25), .furrow = 0.03, .screw = turns, .keel = 0.32, .steps = n * 2, .cols = 12, .pale = {0.35, big ? 0.75 : 1}, .on = "horn"});
  }
  // a boss over the brow, out to the sides, down, and up again in a hook
  if (kind == "hooks") bough(k, {.line = {off(-0.006, 0.006, -0.004), off(0.04, 0.012, 0.004), off(0.095, -0.012, 0.012), off(0.15, -0.012, 0.016), off(0.182, 0.035, 0.014), off(0.17, 0.095, 0.006), off(0.138, 0.13, -0.002)}, .r = [T](double f) { return Girth(T * 0.0305 * lerp(1, 0.1, pow(f, 0.85))); }, .furrow = 0.05, .furrows = 4, .steps = 26, .cols = 11, .pale = {0.4, 0}, .on = "horn"});
  if (kind == "prongs") {
    // a flat blade with a prong ahead and a hook at its end
    const List<Vec3> line{off(0, -0.01, 0), off(0.012, 0.06, -0.002), off(0.028, 0.13, -0.004), off(0.036, 0.2, -0.016), off(0.03, 0.255, -0.048), off(0.02, 0.268, -0.075)};
    bough(k, {.line = line, .r = [T](double f) { const double w = T * lerp(0.0215, 0.0045, pow(f, 1.2)); return Girth(w * lerp(0.62, 1, f), w * (1 + 0.45 * exp(-pow((f - 0.4) / 0.14, 2)))); }, .furrow = 0.05, .steps = 22, .cols = 11, .pale = {0.15, 0.35}, .on = "horn"});
    const Vec3 a = curve(line)(0.4), d = Vec3(0.12, 0.55, 1).normalize();
    bough(k, {.line = mapped(List<double>{0, 0.35, 0.7, 1}, [&](double v) { return a.clone().addScaledVector(d, 0.062 * S * v).add({0, 0.03 * S * v * v, 0}); }), .r = [T](double f) { const double w = T * 0.0155 * (1 - 0.86 * pow(f, 1.3)); return Girth(w * 0.62, w); }, .steps = 6, .cols = 9, .pale = {0.2, 0.4}, .on = "horn"});
  }
  if (kind == "curls") bough(k, {.line = {off(0, -0.01, 0), off(0.012, 0.05, -0.016), off(0.042, 0.112, -0.05), off(0.074, 0.172, -0.07), off(0.07, 0.226, -0.056), off(0.034, 0.25, -0.03), off(0.006, 0.236, -0.014)}, .r = grown(0.0175, 0.12, 1.3), .rings = 11, .deep = 0.22, .steps = 48, .cols = 10, .pale = {0.25, 0}, .on = "horn"});
  if (kind == "spikes") bough(k, {.line = {off(0, -0.01, 0), off(0.004, 0.05, -0.022), off(0.008, 0.115, -0.044)}, .r = grown(0.0125, 0.12, 1.3), .rings = 5, .deep = 0.18, .steps = 22, .cols = 9, .pale = {0.25, 0.05}, .on = "horn"});
}

// ---- the coat --------------------------------------------------------------------------------------------------------------------------------------
/** What the paint asks of a body it does not see. */
struct Seat { Look look; double knee, hock, axis, rump, flank; YZ tail; double withers, elbow, top; Vec3 throat, neck, root; double long_; Fn<V2(double y, double z)> face; };
const Seat& seat(const Traits& t) {
  return t.kept.get<Seat>([&] {
    const Look l = lookOf(t);
    const Skel S = graceful(JOINTS(), l);
    const auto at = [&](std::string_view n) -> const Vec3& { return S.where(n); };
    const Vec3 neck = at("Head") - at("Neck1"), way = neck.clone().normalize();
    return Seat{.look = l, .knee = at("LeftHand").y, .hock = at("LeftFoot").y, .axis = at("Body").y - 0.02, .rump = at("Hips").z, .flank = at("LeftShin").z + 0.03, .tail = {at("Tail1").y, at("Tail1").z}, .withers = at("Chest").z + 0.04, .elbow = at("LeftForearm").z, .top = at("Chest").y + 0.12, .throat = {0, -way.z, way.y}, .neck = way, .root = at("Neck1"), .long_ = neck.length(), .face = headBack(S, l)};
  });
}

// ---- its hair --------------------------------------------------------------------------------------------------------------------------------------
/** A tuft at the end of a thin tail, a horse's tail on an oryx, a flick of black on a gazelle. */
void tailHair(Kit& k) {
  const Str kind = k.opt("tail");
  const double L = 0.55 + 0.45 * k.b("tail");
  if (kind == "flowing") brush(k, {.n = 34, .from = 0.3, .len = 0.17 * L, .wide = 0.0135, .spread = 0.24, .thin = 0.15});
  else if (kind == "tufted") brush(k, {.n = 22, .from = 0.68, .len = 0.1 * L, .wide = 0.0125, .spread = 0.3});
  else brush(k, {.n = 22, .from = 0.15, .len = 0.05 * L, .wide = 0.0105, .spread = 0.34});
}
/** The mane: a brush that stands on the ridge of the neck, or (a gnu's) one so long that it falls to both sides. */
void mane(Kit& k, const Look& l) {
  const double much = k.b("mane"), hang = smoothstep(0.8, 1.2, much);
  const auto c = crest(k, l);
  const SkinAt skin = neckSkin(k), trunk = k.chain({"Chest", "Neck1"});
  const int n = toInt(round(26 + 34 * hang));
  if (much > 0.05) for (int i = 0; i < n; i++) for (const int s : hang > 0.3 ? List<int>{1, -1} : List<int>{0}) {
    const double f = lerp(-0.02, 0.985, (i + 0.4 * hash(i * 3.1)) / n);
    const Ridge r = c(max(0.0, f));
    const double side = s ? s : i % 2 ? 0.35 : -0.35, len = (0.022 + 0.04 * much) * (0.55 + 0.45 * sin(PI * min(1, f * 0.8 + 0.22))) * (1 + 0.9 * hang) * (0.8 + 0.4 * hash(i * 7.7 + s));
    const Vec3 at = r.p.clone().addScaledVector(r.up, -0.004).add({side * 0.006, 0, 0}), d = r.up.clone().multiplyScalar(lerp(1, 0.42, hang)).add({side * lerp(0.2, 0.85, hang), 0, 0}).addScaledVector(r.on, -0.42).add({0, -0.55 * hang, 0});
    k.coat("mane", [&](Sink& sink) { strand(k, sink, at, d, len, 0.0125, f < 0.03 ? trunk : skin, 0.35 * hang); }, r.p + Vec3(side * 0.01, 0, 0), 1.25);
  }
  // hair under the neck, from the chin down
  const double b = k.b("beard");
  const auto g = gullet(k, l);
  const bool long_ = k.opt("horns") == "hooks";
  const OnHead P = headOf(k.skel, l);
  const Vec3 up = headWays(l).up, under = up.clone().negate();
  const int rows = long_ ? 40 : 26;
  const auto tuft = [&](int i, const Vec3& p, const Vec3& out, double s, double len, const SkinAt& on) {
    k.coat("beard", [&](Sink& sink) { strand(k, sink, p.clone().addScaledVector(out, -0.005).add({s * 0.014, 0, 0}), Vec3(s * 0.25, -1, -0.12).addScaledVector(out, 0.35), len * (0.8 + 0.4 * hash(i * 9.1)), long_ ? 0.0165 : 0.0125, on); }, p + Vec3(s > 0 ? 0.035 : -0.035, 0.02, 0), 1.2);
  };
  if (b > 0.05) for (int i = 0; i < rows; i++) {
    const double f = lerp(long_ ? 0.1 : -0.05, 0.92, (i + 0.5 * hash(i * 5.3)) / rows);
    if (const auto h = g(max(0.0, f))) tuft(i, h->p, h->out, ((i % 3) - 1) * 0.5, (0.03 + 0.055 * b) * (0.65 + 0.35 * sin(PI * f)), skin);
  }
  if (b > 0.05 && long_) for (int i = 0; i < 16; i++) {
    const double v = lerp(0.035, 0.17, double(i) / 15);
    if (const auto p = k.flesh.hit(P(0, -0.01, v), under, 0.2)) tuft(i + 60, *p, under, ((i % 3) - 1) * 0.6, (0.025 + 0.045 * b) * (1.1 - 2.6 * v), k.on("Head"));
  }
  // a dik-dik raises a tuft between its horns
  if (k.opt("horns") == "spikes") for (int i = 0; i < 14; i++) {
    const double x = ((i % 5) - 2) * 0.0052;
    const Vec3 a = v3(P(x, 0.03, 0.02 + 0.0032 * i));
    k.coat("mane", [&](Sink& sink) { strand(k, sink, a, up + Vec3(x * 26, 0.2, -0.45), 0.055 * l.head * (0.75 + 0.5 * hash(i)), 0.0088 * l.head, k.on("Head")); }, a, 1.3);
  }
}
/** The bones of the fan on a springbok's back, on the ridge from the loin to the tail: made taller they raise it. */
struct FanBone { Str name, parent; double dz, height, width; };
const std::array<FanBone, 3>& FAN() {
  static const std::array<FanBone, 3> all{{{"Fan1", "Loin", 0.045, 0.073, 0.018}, {"Fan2", "Loin", -0.03, 0.08, 0.027}, {"Fan3", "Hips", -0.02, 0.086, 0.034}}};
  return all;
}
void fan(Kit& k) {
  if (k.opt("fan") != "yes") return;
  // (each hair starts at the height of its bone, in the skin: what is stretched from there stays rooted)
  const std::array<V3, 3> bones{k.j(FAN()[0].name), k.j(FAN()[1].name), k.j(FAN()[2].name)};
  constexpr int rows = 20;
  for (int i = 0; i < rows; i++) for (const int s : {-1, 0, 1}) {
    const double z = lerp(bones[0][2] + 0.035, bones[2][2] - 0.05, (i + (s ? 0.5 : 0)) / rows);
    size_t b = 0;
    for (size_t j = 1; j < 3; j++) if (abs(bones[j][2] - z) < abs(bones[b][2] - z)) b = j;
    k.coat("fan", [&](Sink& sink) { strand(k, sink, {s * 0.008, bones[b][1] - 0.001, z}, {s * 0.08, 0.26, -1}, 0.05 * (0.62 + 0.38 * sin((PI * (i + 1)) / (rows + 1))), 0.0105, k.on(FAN()[b].name)); }, Vec3(s * 0.02, bones[b][1], z), 1.05);
  }
}

// ---- what only antelopes do --------------------------------------------------------------------------------------------------------------------------
using A = ClipContext;

/** The fan raised, `k` of the way. */
void spread(APose& p, double k) {
  for (const FanBone& f : FAN()) if (p.skel.has(f.name)) p.scales.set(f.name, {1 + 1.1 * k, 1 + 6 * k, 1 + 0.2 * k});
}
OwnClips clips() {
  return clipsOf({
    {"Call", clip("Call", "voice", 2.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const Str& horns = a.options["horns"];
      if (horns == "lyre") { roar(p, t * (3.4 / 2.6), a); return; }
      if (horns == "hooks") {
        // a gnu says its own name, over and over, with a nod for each
        double v = 0, w = 0;
        for (const double s : {0.35, 0.85, 1.35, 1.85}) v = max(v, hold(t, s, s + 0.07, s + 0.18, s + 0.36)), w = max(w, hold(t, s - 0.22, s - 0.08, s - 0.05, s + 0.06));
        const double k = hold(t, 0, 0.3, 2.1, 2.6);
        p.neck({.up = 10 * k - 7 * w + 10 * v}).head({.up = 12 * k + 13 * v - 6 * w});
        p.jaw(18 * v);
        p.spine({.arch = 4 * w - 5 * v});
        p.y += 0.012 * v;
        p.ears({.back = 14 * v});
        p.tail({.up = 14 * k, .left = 24 * wave(t * 1.2) * k});
        p.blink(0.3 * v);
        return;
      }
      // the others whistle through the nose, as an alarm: short, and with the whole body
      bark(p, t, {0.45, 0.95, 1.7}, 11);
      spread(p, hold(t, 0.3, 0.5, 2, 2.5));
    }, {.marks = {{"call", 0.4}}})},
    {"Pronk", clip("Bounce on stiff legs", "tricks", 1.15, true, [](APose& p, double t, double, const A& a) {
      carried(p, a, 0.8);
      // all four feet down together and up together, the back round, the head low, the legs like stilts; the higher, the less any cat will try
      constexpr double down = 0.25;
      const double g = t < down ? sin((PI * t) / down) : 0, r = thrown(t, down, 1.15), k = hold(t, down - 0.02, down + 0.06, 1.09, 1.15), v = clamp((t - down) / 0.9, 0, 1), top = hold(t, 0.32, 0.55, 0.88, 1.08);
      p.y += -0.13 * g + flight(a, 0.9, 1.7) * r;
      p.up += t < down ? lerp(-5, 5, smoothstep(0, down, t)) : 5 * cos(PI * v);
      p.spine({.arch = 6 * g + 17 * top});
      p.neck({.up = 5 - 24 * top}).head({.up = 4 - 8 * top});
      for (const auto& l : p.skel.legs) {
        const bool fore = l.kind == "fore";
        const double reach = t < down ? lerp(0.2, -0.2, t / down) : keys(t, {{down, -0.2}, {0.42, -0.17}, {0.7, fore ? -0.1 : 0.02}, {1.0, 0.18}, {1.15, 0.2}});
        fly(p, a, l.id, k, {.up = (fore ? 0.02 : -0.05) * top, .ahead = reach, .tip = t < 0.6 ? 34 * smoothstep(0.16, down, t) - 16 * g : 0, .curl = 44 * k});
      }
      spread(p, 0.45 + 0.55 * top);
      p.tail({.up = 48 + 30 * top});
      p.ears({.back = 12 + 22 * top});
    }, {.speed = 1.6, .marks = {{"land", 0}, {"leap", 0.25}}})},
    {"Cavort", clip("Buck and kick", "tricks", 2.4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a, 0.5);
      // the heels thrown up behind, one way and the other, and the head shaken at the world
      for (const auto& [t0, s] : {V2{0.15, 1}, {1.35, -1}}) {
        const double w = hold(t, t0 - 0.14, t0, t0 + 0.04, t0 + 0.16), k = hold(t, t0 + 0.04, t0 + 0.24, t0 + 0.34, t0 + 0.62), kick = hold(t, t0 + 0.14, t0 + 0.28, t0 + 0.33, t0 + 0.5), land = hold(t, t0 + 0.54, t0 + 0.64, t0 + 0.68, t0 + 0.9);
        p.y += -0.08 * w + 0.13 * k - 0.05 * land;
        p.up += 5 * w - 27 * k + 3 * land;
        p.left += 11 * s * k;
        p.x += 0.05 * s * k;
        p.spine({.arch = 11 * w - 5 * k, .left = -11 * s * k, .twist = 7 * s * k});
        p.hips(-9 * kick, 0, 10 * s * k);
        p.neck({.up = 8 * w - 15 * k, .left = 18 * s * k}).head({.up = -13 * k, .left = 8 * s * k, .tilt = 24 * s * hold(t, t0 + 0.1, t0 + 0.3, t0 + 0.4, t0 + 0.75)});
        if (k > 0) {
          fly(p, a, "H", k, {.up = 0.1 * k + 0.22 * kick, .ahead = 0.12 * k - 0.62 * kick, .curl = 40 * k, .flex = 30 * (k - kick) * (k > kick ? 1 : 0)});
          p.leg("F", {.ahead = 0.16 * k});
        }
        p.jaw(8 * k);
      }
      p.tail({.up = 70 * hold(t, 0.1, 0.3, 2.1, 2.4), .left = 30 * wave(u * 3), .wave = 14, .at = u * 3});
      p.ears({.back = 24});
      spread(p, 0.8 * hold(t, 0.1, 0.35, 2, 2.35));
    }, {})},
    {"HornSpar", clip("Fence with horns, on its knees", "tricks", 3.2, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      // down on the wrists, horn against horn along the ground, a shove and a wrench
      const double s = 0.5 + 0.5 * wave(u * 2), w = wave(u);
      kneel(p, a, 1);
      p.z += 0.03 + 0.06 * s;
      p.neck({.up = -26 - 0.7 * M(a).neck - 5 * s, .left = 11 * w}).head({.up = -26 + 6 * s, .left = -7 * w, .tilt = 26 * wave(u + 0.06)});
      p.x += 0.04 * w;
      p.spine({.arch = 5 * s, .left = 6 * w});
      p.shift("HL", {.out = 0.05, .ahead = -0.1 + 0.03 * s, .tip = 14 * s}).shift("HR", {.out = 0.06, .ahead = 0.06});
      p.ears({.back = 44});
      p.tail({.up = 26, .left = 24 * wave(u * 3), .wave = 8, .at = u * 2});
      p.jaw(4 * s);
      p.blink(0.45);
    }, {})},
    {"Jink", clip("Flee in zigzags", "tricks", "gallop", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 1);
      // four strides: hard over to one side, and hard over to the other, before anything can follow
      const double v = mod(u * 4, 1), s = wave(u), lead = wave(u + 0.06);
      p.neck({.up = -8 - M(a).neck * 0.4}).head({.up = 11});
      go(p, a, "gallop", v);
      p.roll += -15 * s;
      p.left += 13 * lead;
      p.y -= 0.05 * abs(s);
      for (const auto& l : p.skel.legs) p.legs[l.id].out += -0.11 * s * l.side;
      p.spine({.left = 9 * lead});
      p.neck({.left = 15 * lead}).head({.left = 6 * lead, .tilt = 9 * s});
      p.level(0.72);
      p.tail({.up = 70, .left = -26 * lead});
      p.ears({.back = 34});
      p.jaw(6);
      spread(p, 0.5);
    }, {.strides = 4})},
  });
}

// ---- what it wears --------------------------------------------------------------------------------------------------------------------------------
/** The head that is being dressed, and the places its straps go by. */
struct Heads {
  Look l;
  OnHead on;
  Vec3 along;
  double hs;
  Skin H;
  explicit Heads(const Kit& k) : l(lookAt(k)), on(headOf(k.skel, l)), along(headWays(l).along), hs(l.head), H(k.on("Head")) {}
  Vec3 P(double x, double b, double a) const { return v3(on(x, b, a)); }
};
/** Beads side by side on a line of places: `pick` names the channel of each. */
void string(Kit& k, const List<Vec3>& pts, double r, const Fn<Str(int i, int n)>& pick, const SkinAt& skin, bool closed = false) {
  List<Vec3> line = pts;
  if (closed) line.push_back(pts[0]);
  double long_ = 0;
  Doubles at;
  for (size_t i = 0; i < line.size(); i++) at.push_back(long_ += i ? line[i].distanceTo(line[i - 1]) : 0);
  const int n = toInt(max(3, round(long_ / (r * 1.9))));
  size_t j = 0;
  for (int i = 0; i < n; i++) {
    const double d = (long_ * (i + (closed ? 0 : 0.5))) / n;
    while (j + 2 < line.size() && at[j + 1] < d) j++;
    const Vec3 p = line[j].clone().lerp(line[j + 1], (d - at[j]) / either(at[j + 1] - at[j], 1));
    k.bead(pick(i, n), p, r, skin(p), {.rows = 4, .cols = 6});
  }
}
List<Vec3> placesOf(const List<On>& ring) { return mapped(ring, [](const On& q) { return q.p; }); }

void beads(Kit& k) {
  const Curve c = curve({k.j("Neck1"), k.j("Neck2"), k.j("Neck3"), k.j("Neck4")});
  const double S = sqrt(k.need("neck").r / 0.045), r = 0.0058 * S;
  constexpr int rows = 6;
  const SkinAt& skin = k.skinAt;
  const List<Str> name{"red", "white", "blue", "sun", "red", "white"}, other{"white", "dark", "sun", "red", "dark", "blue"};
  const Vec3 way = c(0.5).sub(c(0.3)).normalize().add({0, 0.1, 0}).normalize();
  const auto at = [&](double i) { return c(0.42).addScaledVector(way, -i * r * 1.72); };
  const auto all = filled(rows, [&](int i) { return k.ring(at(i), way, 32, r * 0.75 + 0.0045 * S); });
  for (const double i : {0.5, 2.5, 4.5}) k.strap("band", at(i), way, {.wide = r * 3.5, .thick = 0.003 * S, .off = 0.001, .cols = 32, .skin = skin});
  for (int i = 0; i < rows; i++) string(k, placesOf(all[i]), r, [&](int j, int) { return (j + (i % 2)) % 6 < (i % 3 ? 2 : 3) ? other[i] : name[i]; }, skin, true);
  // the sun under the throat, and threads that hang from the last row
  const List<On>& last = all[rows - 1];
  const On& mid = last[16];
  const Skin sk = skin(mid.p);
  const Vec3 sun = mid.p.clone().addScaledVector(mid.n, r * 0.7).add({0, -0.012 * S, 0});
  stud(k, "brass", {sun, mid.n}, 0.0165 * S, sk, 0.35);
  hoop(k, "brass", sun, mid.n, 0.0205 * S, 0.0026 * S, sk);
  const Vec3 x{1, 0, 0}, y = Vec3().crossVectors(mid.n, x).normalize();
  for (int i = 0; i < 12; i++) {
    const double a = (double(i) / 12) * PI * 2;
    k.bead(i % 2 ? "red" : "white", sun.clone().addScaledVector(x, cos(a) * 0.0265 * S).addScaledVector(y, sin(a) * 0.0265 * S), 0.0042 * S, sk, {.rows = 4, .cols = 6});
  }
  for (int i = -6; i <= 6; i++) {
    if (abs(i) < 2) continue;
    const On& q = last[(16 + i + 32) % 32];
    const double len = (0.046 - 0.0035 * abs(i)) * S;
    const Skin s0 = skin(q.p);
    const auto p = [&](double v) {
      const Vec3 e = q.p + Vec3(0, -r - len * v, 0);
      const Onto o = k.flesh.onto(e);
      return (e - o.p).dot(o.n) < 0.007 ? o.p.clone().addScaledVector(o.n, 0.007) : e;
    };
    for (int j = 0; j < 5; j++) k.bead(List<Str>{"white", "blue", "white", "red", "sun"}[j], p(double(j) / 4), r * (j == 4 ? 1.05 : 0.62), s0, {.rows = 4, .cols = 6});
  }
}
void cloth(Kit& k) {
  const double W = k.need("saddle").r / 0.1, z1 = k.j("Hips")[2] - 0.02, z2 = k.j("Chest")[2] + 0.035;
  const Back m = backMap(k, z1 - 0.02, z2 + 0.03, 12);
  const double H = 0.2 * W, T = 0.0068 * W, u0 = 0.5;
  const auto skin = drape(k);
  // (it falls lower in the middle, in one long curve)
  const auto low = [&](double u) { return H * (0.72 + 0.34 * sin(PI * u)); };
  const auto lay = [&](double u, double v, double up) -> V3 { return {lerp(z1, z2, u), v * low(u), up + 0.0016 * sin(u * 26) * abs(v)}; };
  const auto on = [&](double u, double v, double up) {
    const V3 l = lay(u, v, up);
    const On q = m.at(l[0], l[1], true);
    return On{q.p.clone().addScaledVector(q.n, l[2]), q.n};
  };
  panel(k, m, "cloth", [&](double a, double b) { return lay(a, lerp(-1, 1, b), T); }, 20, 34, T, {.hang = true, .hem = "dark", .hemWide = 0.0038 * W, .skin = skin});
  for (const int s : {1, -1}) {
    panel(k, m, "dark", [&](double a, double b) { return lay(a, s * lerp(0.8, 0.97, b), T * 1.3); }, 20, 4, T * 0.6, {.hang = true, .skin = skin});
    // lozenges of pale and red in the dark band
    for (int i = 0; i < 11; i++) {
      const double c = (i + 0.5) / 11;
      panel(k, m, i % 2 ? "red" : "pale", [&](double a, double b) { const double x = (a + b - 1) * 0.036, y = (a - b) * 0.062; return lay(c + x, s * (0.885 + y), T * 1.55); }, 3, 3, T * 0.5, {.hang = true, .skin = skin});
    }
    // the sun: a disc, a ring, twelve rays; waves on both sides of it
    const double v0 = 0.46, R = 0.026 * W;
    const auto sun = [&](double x, double y, double up) -> V3 { return {lerp(z1, z2, u0) + x, s * v0 * low(u0) + s * y, up}; };
    panel(k, m, "red", [&](double a, double b) { const double f = b * R, q = a * PI * 2; return sun(cos(q) * f, sin(q) * f, T * 1.5); }, 16, 3, 0.0004, {.hang = true, .skin = skin});
    panel(k, m, "pale", [&](double a, double b) { const double f = lerp(0.42, 0.62, b) * R, q = a * PI * 2; return sun(cos(q) * f, sin(q) * f, T * 1.72); }, 16, 1, 0.0004, {.hang = true, .skin = skin});
    for (int i = 0; i < 12; i++) {
      const double q = (double(i) / 12) * PI * 2;
      panel(k, m, i % 2 ? "red" : "dark", [&](double a, double b) { const double f = lerp(1.18, i % 2 ? 1.85 : 1.6, a) * R, w = (b - 0.5) * 0.42 * R * (1 - a * 0.92); return sun(cos(q) * f - sin(q) * w, sin(q) * f + cos(q) * w, T * 1.5); }, 3, 2, 0.0006, {.hang = true, .skin = skin});
    }
    for (const int e : {-1, 1}) for (int j = 0; j < 3; j++)
      tape(k, j == 1 ? "red" : "dark", filled(11, [&](int i) { return on(u0 + e * (0.27 + 0.075 * j) + 0.017 * sin(i * 1.55), s * lerp(0.1, 0.72, double(i) / 10), T * 1.35).p; }), {.wide = 0.0068 * W, .thick = 0.0016, .off = 0, .n = 24, .skin = skin, .trunk = false, .free = true});
    // cowries along the hem, and threads between them
    const auto hem = [&](double u) { return on(u, s * 1.0, T * 1.05); };
    for (int i = 0; i < 13; i++) {
      const On q = hem((i + 0.5) / 13);
      const Skin sk = skin(q.p);
      const Vec3 c = q.p.clone().addScaledVector(q.n, 0.003 * W);
      ball(k.sink("shell"), facing(c, q.n, {0.0068 * W, 0.0098 * W, 0.0052 * W}), sk, {.rows = 6, .cols = 9});
      ball(k.sink("slit"), facing(c.clone().addScaledVector(q.n, 0.0046 * W), q.n, {0.0014 * W, 0.0072 * W, 0.0012 * W}), sk, {.rows = 4, .cols = 6});
    }
    for (int i = 0; i < 40; i++) {
      const On q = hem((i + 0.5) / 40);
      strand(k, k.sink("thread"), q.p.clone().addScaledVector(q.n, -T * 0.4), {0.1 * s, -1, 0.1 * sin(i * 2.3)}, (0.03 + 0.006 * hash(i)) * W, 0.0042 * W, skin(q.p));
    }
  }
  // a twisted cord round the breast, tied to its two front corners, and one under the belly
  const V3 sh = k.j("LeftUpperArm");
  const double y = sh[1] + 0.035;
  if (const auto f = k.flesh.hit(V3{0, y, sh[2]}, V3{0, 0, 1}, 0.5, true)) {
    const Vec3 a = on(0.985, 0.62, T).p, b = on(0.985, -0.62, T).p;
    const auto mid = [&](const Vec3& q) {
      const Onto o = k.flesh.onto(Vec3(q.x * 0.9, lerp(q.y, y, 0.6), lerp(q.z, f->z, 0.55)));
      return o.p.clone().addScaledVector(o.n, 0.007);
    };
    const Vec3 ma = mid(a), mb = mid(b);
    const Curve line = curve({a, ma, *f + Vec3(0, 0, 0.007), mb, b});
    const auto sk = loose(k);
    constexpr int N = 60;
    for (const int e : {0, 1}) sweep(k.sink("cord"), filled(N + 1, [&](int i) {
      const Vec3 p = line(double(i) / N), n = k.flesh.normal(p.x, p.y, p.z);
      return p.clone().addScaledVector(n, 0.0022 * W * cos(i * 1.2 + e * PI)).add({0, 0.0022 * W * sin(i * 1.2 + e * PI), 0});
    }), Girth(0.0034 * W), [&](const Vec3& p, double) { return sk(p); }, {.cols = 6, .caps = true});
    k.bead("shell", *f + Vec3(0, 0, 0.013 * W), {0.0105 * W, 0.013 * W, 0.008 * W}, sk(*f), {.rows = 7, .cols = 10});
    for (const double e : {-1, 1}) strand(k, k.sink("thread"), *f + Vec3(e * 0.004, -0.01 * W, 0.013 * W), {e * 0.3, -1, 0.15}, 0.05 * W, 0.0062 * W, sk(*f));
  }
  k.strap("cord", Vec3(0, k.need("girth").at.y, lerp(z1, z2, 0.62)), {0, 0, 1}, {.wide = 0.013 * W, .thick = 0.0062 * W, .off = 0.001, .arc = V2{112, 248}, .round = true});
}
void rings(Kit& k) {
  const Heads h(k);
  const double hs = h.hs;
  const Skin& H = h.H;
  const auto& all = boughs(k);
  const auto one = [&](int s) -> const Grown* {
    for (const Grown& b : all) if (b.side == s) return &b;
    return nullptr;
  };
  if (all.empty()) {
    // no horns: rings in the ears
    k.sides([&](int s, const Str& side) {
      const Vec3 e = v3(k.j(side + "Ear")), t = v3(k.j(side + "Ear2")), w = (t - e).normalize();
      const Skin sk = k.on(side + "Ear");
      for (const double f : {0.05, 0.3}) hoop(k, "gold", e.clone().lerp(t, f + 0.12), w, (0.0175 + 0.007 * f * 3) * hs * h.l.ears, 0.0034 * hs, sk, 0.72);
      tassel(k, "tassel", "gold", e + Vec3(s * 0.012 * hs, -0.018 * hs, 0.004), 0.05 * hs, 0.0085 * hs, sk);
    });
    stud(k, "gold", {h.P(0, 0.047, 0.066), headWays(h.l).up}, 0.0125 * hs, H, 0.35);
    return;
  }
  k.sides([&](int s) {
    const Grown* b = one(s);
    if (!b) return;
    const double long_ = b->line(0).distanceTo(b->line(0.5)) * 2;
    const auto at = [&](double d) { return min(0.7, (d * hs) / max(0.05, long_)); };
    const auto way = [&](double f) { return b->line(f + 0.02).sub(b->line(max(0, f - 0.02))).normalize(); };
    // three broad ones at the root, two fine ones further up, a stone set in the middle one
    for (const auto& [d, w] : {V2{0.03, 0.0052}, {0.046, 0.0062}, {0.062, 0.0052}, {0.115, 0.0036}, {0.128, 0.0036}}) {
      const double f = at(d), r = min(b->r(f), 0.034 * hs);
      hoop(k, "gold", b->line(f), way(f), r + 0.0022 * hs, {0.0034 * hs, w * hs}, H);
    }
    const double f = at(0.046), g = at(0.115);
    const Vec3 n = Vec3(0, 0.15, 1).addScaledVector(way(f), -way(f).dot({0, 0.15, 1})).normalize();
    stud(k, "stone", {b->line(f).addScaledVector(n, min(b->r(f), 0.034 * hs) + 0.004 * hs), n}, 0.0075 * hs, H, 0.6);
    tassel(k, "tassel", "gold", b->line(g).add({s * (min(b->r(g), 0.03 * hs) + 0.004 * hs), -0.004 * hs, 0}), 0.06 * hs, 0.0092 * hs, H);
  });
  const Grown *a = one(1), *b = one(-1);
  if (!a || !b) return;
  // the chain hangs in a bow from one to the other
  const double f = min(0.5, (0.062 * hs) / max(0.05, a->line(0).distanceTo(a->line(0.5)) * 2));
  const Vec3 p = a->line(f).add({0, 0, a->r(f) * 0.9}), q = b->line(f).add({0, 0, b->r(f) * 0.9});
  const double w = p.x - q.x, sag = min(0.04 * hs, w * 0.42);
  constexpr int N = 26;
  const List<Vec3> line = filled(N + 1, [&](int i) {
    const double u = double(i) / N;
    Vec3 e = p.clone().lerp(q, u);
    e.y -= sag * 4 * u * (1 - u);
    const Onto on = k.flesh.onto(e);
    return (e - on.p).dot(on.n) < 0.006 * hs ? on.p.clone().addScaledVector(on.n, 0.006 * hs) : e;
  });
  sweep(k.sink("gold"), line, Girth(0.0018 * hs), H, {.cols = 5, .caps = true});
  for (int i = 3; i < N; i += 4) stud(k, "gold", {line[i] + Vec3(0, -0.008 * hs, 0.002), Vec3(0, 0.35, 1).normalize()}, 0.0072 * hs * (i == 13 ? 1.6 : 1), H, 0.25);
}
void anklets(Kit& k) {
  struct Joint { Str up, low; double f; };
  const List<std::array<Str, 2>> rows{{"red", "white"}, {"sun", "dark"}, {"blue", "white"}, {"red", "sun"}};
  k.sides([&](int, const Str& side) {
    for (const Joint& j : {Joint{"Hand", "Paw", 0.2}, Joint{"Foot", "Toe", 0.26}}) {
      const Vec3 a = v3(k.j(side + j.up)), b = v3(k.j(side + j.low)), way = (a - b).normalize(), c = a.clone().lerp(b, j.f);
      const Skin skin = k.on(side + j.up);
      const double S = clamp(lookAt(k).bone, 0.8, 1.4), r = 0.0048 * S;
      const auto ring = [&](double d, double off) {
        return mapped(k.ring(c.clone().addScaledVector(way, d), way, 16, off, true), [&](const On& q) { return q.p.distanceTo(c) > 0.06 * S ? On{c.clone().addScaledVector(q.n, 0.02), q.n} : q; });
      };
      for (int i = 0; i < 4; i++) string(k, placesOf(ring(-i * r * 1.8, r * 0.7)), r, [&](int n, int) { return rows[i][n % 3 ? 0 : 1]; }, skin, true);
      const List<On> e = ring(-3.6 * r * 1.8, 0.002);
      for (int i = 0; i < 30; i++) {
        const On& q = e[i % 16];
        strand(k, k.sink("raffia"), q.p.clone().addScaledVector(way, 0.008), q.n.clone().multiplyScalar(0.34 + 0.16 * hash(i)).addScaledVector(way, -1), (0.052 + 0.02 * hash(i * 3.1)) * S, 0.0058 * S, skin);
      }
      for (const int i : {1, 6, 11}) bell(k, "brass", "slit", {e[i].p.clone().addScaledVector(e[i].n, 0.004), (e[i].n + Vec3(0, -0.3, 0)).normalize()}, 0.0088 * S, skin);
    }
  });
}
void browband(Kit& k) {
  const Heads h(k);
  const double hs = h.hs, t = 0.0038 * hs, w = 0.0125 * hs;
  const Skin& H = h.H;
  const auto P = [&](double x, double b, double a) { return h.P(x, b, a); };
  const List<On> brow = tape(k, "leather", {P(-0.042, 0.004, 0.05), P(-0.036, 0.034, 0.052), P(-0.016, 0.047, 0.056), P(0, 0.048, 0.058), P(0.016, 0.047, 0.056), P(0.036, 0.034, 0.052), P(0.042, 0.004, 0.05)}, {.wide = w, .thick = t, .off = 0.001, .n = 34, .skin = H, .trunk = false});
  string(k, mapped(List<On>(brow.begin() + 3, brow.end() - 3), [&](const On& q) { return q.p.clone().addScaledVector(q.n, 0.0018 * hs); }), 0.0046 * hs, [](int i, int n) -> Str {
    const double q = mod(abs(i - double(n - 1) / 2), 4);
    return q < 1 ? "sun" : q < 2 ? "red" : q < 3 ? "white" : "blue";
  }, H);
  // the noseband, and the cheek straps that carry it
  const List<On> nose = k.strap("leather", P(0, -0.004, 0.186), h.along, {.wide = w * 0.9, .thick = t, .off = 0.001, .arc = V2{-112, 112}, .skin = [&](const Vec3&) { return H; }});
  string(k, mapped(List<On>(nose.begin() + 3, nose.end() - 3), [&](const On& q) { return q.p.clone().addScaledVector(q.n, t + 0.002 * hs); }), 0.004 * hs, [](int i, int) -> Str { return i % 3 ? "white" : "red"; }, H);
  k.sides([&](int s) {
    const List<On> c = tape(k, "leather", {P(0.044 * s, -0.002, 0.052), P(0.0445 * s, -0.018, 0.09), P(0.036 * s, -0.014, 0.14), P(0.0275 * s * lerp(1, h.l.snout, 0.7), -0.008, 0.184)}, {.wide = w * 0.75, .thick = t, .off = 0.001, .n = 22, .skin = H, .trunk = false});
    const On& end = c.front();
    stud(k, "brass", end, 0.0115 * hs, H, 0.45);
    stud(k, "brass", c.back(), 0.0078 * hs, H, 0.5);
    for (const auto& [d, len] : {V2{-0.35, 0.056}, {0.35, 0.07}}) tassel(k, "tassel", "brass", end.p.clone().addScaledVector(end.n, 0.004 * hs), len * hs, 0.0072 * hs, H, {s * 0.12, -1, d});
    // behind the ears it is held by a strap over the poll
    tape(k, "leather", {P(0.043 * s, 0.0, 0.046), P(0.041 * s, 0.006, 0.02), P(0.028 * s, 0.026, -0.006), P(0, 0.035, -0.012)}, {.wide = w * 0.75, .thick = t, .off = 0.001, .n = 16, .skin = H, .trunk = false});
  });
  // the drop on the forehead: a chain of beads, a disc, three small ones under it
  const auto at = [&](double a) { const Onto q = k.flesh.onto(P(0, 0.046, a)); return On{q.p.clone().addScaledVector(q.n, 0.004 * hs), q.n}; };
  for (int i = 0; i < 3; i++) k.bead(i % 2 ? "white" : "red", at(0.07 + 0.0085 * i).p, 0.0042 * hs, H, {.rows = 4, .cols = 6});
  const On d = at(0.106);
  stud(k, "brass", d, 0.0125 * hs, H, 0.35);
  stud(k, "blue", {d.p.clone().addScaledVector(d.n, 0.0035 * hs), d.n}, 0.0062 * hs, H, 0.6);
  for (const int x : {-1, 0, 1}) {
    const Onto q = k.flesh.onto(P(0.0085 * x, 0.044, 0.122 - 0.003 * abs(x)));
    k.bead(x ? "white" : "sun", q.p.clone().addScaledVector(q.n, 0.0035 * hs), {0.0036 * hs, 0.0036 * hs, 0.0056 * hs}, H, {.rows = 4, .cols = 6});
  }
}
void feathers(Kit& k) {
  // where the tail has left the rump: a third of the way down it, sewn into the hair
  const List<Str>& t = k.skel.roles.tail;
  const Vec3 j0 = v3(k.j(t[0])), j1 = v3(k.j(t[1])), e = t.size() > 2 ? v3(k.j(t[2])) : j1.clone().multiplyScalar(2).sub(j0), way = (e - j1).normalize(), c = j1.clone().lerp(e, 0.3);
  const double S = sqrt(k.need("saddle").r / 0.1), r = 0.0046 * S;
  const Skin sk = k.on(t[1]);
  const auto ring = [&](double d) {
    const Vec3 x{1, 0, 0}, y = Vec3().crossVectors(way, x).normalize();
    return filled(16, [&](int i) {
      const double q = (double(i) / 16) * PI * 2;
      return c.clone().addScaledVector(way, d).add(x.clone().multiplyScalar(cos(q) * 0.0245).addScaledVector(y, sin(q) * 0.0195));
    });
  };
  for (int i = 0; i < 3; i++) string(k, ring((i - 1) * r * 1.8), r, [i](int j, int) -> Str { return i == 1 ? (j % 4 < 2 ? "sun" : "dark") : j % 3 ? "red" : "white"; }, sk, true);
  for (const auto& [x, len, d] : {V3{0.55, 0.17, 0.3}, {-0.45, 0.145, 0.55}, {0.05, 0.12, 0.9}}) {
    // each: a quill, two vanes cut into barbs, dark bars across
    const Vec3 b = c + Vec3(x * 0.024, 0.004, -0.0175), dir = Vec3(x * 0.62, 0.12 - d * 0.5, -0.8).normalize(), n = Vec3(x * 0.8, 1, 0.2).normalize();
    const double L = len * S;
    const Curve line = curve({b, b.clone().addScaledVector(dir, L * 0.5), b.clone().addScaledVector(dir, L * 0.85).add({0, -L * 0.06, 0}), b.clone().addScaledVector(dir, L).add({0, -L * 0.2, 0})});
    sweep(k.sink("quill"), filled(12, [&](int i) { return line(double(i) / 11); }), [&](double f) { return Girth(0.0026 * S * (1 - 0.7 * f)); }, sk, {.cols = 5, .caps = true});
    for (int i = 0; i < 15; i++) for (const int side : {1, -1}) {
      const double f = 0.14 + (0.84 * i) / 14;
      const Vec3 w = line(min(1, f + 0.03)).sub(line(f - 0.03)).normalize(), y = Vec3().crossVectors(w, n).normalize();
      leaf(k, i % 4 == 2 ? "bar" : "vane", line(f), y.clone().multiplyScalar(side).addScaledVector(w, 1.15), 0.034 * S * pow(sin(PI * (0.14 + 0.72 * f)), 0.7), 0.0072 * S, sk, n);
    }
  }
}
List<WearDef> wardrobe() {
  return {
    {.id = "antelope-beads", .label = "Beaded collar", .about = "Six rows of glass beads that widen towards the breast, with a brass sun and drops on threads.", .slot = "neck", .channels = {{"red", {"plastic", "#c8322b"}}, {"white", {"plastic", "#f3ecdc"}}, {"blue", {"plastic", "#2c62a8"}}, {"sun", {"plastic", "#e9a92f"}}, {"dark", {"plastic", "#28211f"}}, {"brass", {"metal", "#c9a24e"}}, {"band", {"leather", "#6b3a24"}}}, .for_ = {"antelope", "deer"}, .build = beads},
    {.id = "antelope-cloth", .label = "Painted cloth", .about = "Bark cloth painted with a sun and its waves, cowries along the hem, held by a cord round the breast.", .slot = "back", .channels = {{"cloth", {"cloth", "#d99a3c"}}, {"dark", {"cloth", "#3a2320"}}, {"red", {"cloth", "#b23a26"}}, {"pale", {"cloth", "#f3e6c8"}}, {"shell", {"plastic", "#f6efe2"}}, {"slit", {"leather", "#6d5243"}}, {"cord", {"braid", "#8a5a34"}}, {"thread", {"felt", "#7a2a20"}}}, .for_ = {"antelope", "deer"}, .build = cloth},
    {.id = "antelope-rings", .label = "Horn rings", .about = "Gold on both horns, a chain of small discs between them, and a red tassel at each side.", .slot = "head", .channels = {{"gold", {"metal", "#dfb04a"}}, {"stone", {"plastic", "#2f8f8a"}}, {"tassel", {"felt", "#b8302a"}}}, .for_ = {"antelope", "deer"}, .build = rings},
    {.id = "antelope-anklets", .label = "Dancer's anklets", .about = "Beads, bells and a skirt of raffia round every leg: it sounds before it is seen.", .slot = "feet", .channels = {{"red", {"plastic", "#c8322b"}}, {"white", {"plastic", "#f3ecdc"}}, {"blue", {"plastic", "#2c62a8"}}, {"sun", {"plastic", "#e9a92f"}}, {"dark", {"plastic", "#28211f"}}, {"raffia", {"straw", "#d8b866"}}, {"brass", {"metal", "#c9a24e"}}, {"slit", {"leather", "#2a1a14"}}}, .for_ = {"antelope", "deer"}, .build = anklets},
    {.id = "antelope-browband", .label = "Browband and cheek tassels", .about = "A headstall for a feast day: beads over the brow, a brass drop on the forehead, tassels at the cheeks.", .slot = "face", .channels = {{"red", {"plastic", "#c8322b"}}, {"white", {"plastic", "#f3ecdc"}}, {"blue", {"plastic", "#2c62a8"}}, {"sun", {"plastic", "#e9a92f"}}, {"dark", {"plastic", "#28211f"}}, {"leather", {"leather", "#7a3f26"}}, {"brass", {"metal", "#c9a24e"}}, {"tassel", {"felt", "#c0392b"}}}, .for_ = {"antelope", "deer"}, .build = browband},
    {.id = "antelope-tail", .label = "Feathers for the tail", .about = "Two long striped feathers in a beaded ring at the root of the tail.", .slot = "tail", .channels = {{"red", {"plastic", "#c8322b"}}, {"white", {"plastic", "#f3ecdc"}}, {"blue", {"plastic", "#2c62a8"}}, {"sun", {"plastic", "#e9a92f"}}, {"dark", {"plastic", "#28211f"}}, {"vane", {"felt", "#efe7d6"}}, {"bar", {"felt", "#4a3226"}}, {"quill", {"plastic", "#d9c9a4"}}}, .for_ = {"antelope", "deer"}, .build = feathers},
  };
}

// ---- the species ----------------------------------------------------------------------------------------------------------------------------------
Skel skeleton(const Traits& t) {
  Skel s = graceful(JOINTS(), lookOf(t));
  if (t.options["fan"] == "yes") for (const FanBone& f : FAN()) {
    const V3 on = s.j(f.parent);
    s.bone(f.name, f.parent, {0, on[1] + f.height + f.width * t.body["rump"], on[2] + f.dz});
  }
  return s;
}
void flesh(Kit& k) {
  const Look l = lookOf(k.traits);
  const bool brief = k.opt("tail") == "short";
  frame(k, l);
  skull(k, l);
  scut(k, l, brief ? 0.017 : 0.019, brief ? 0.012 : 0.007, brief ? 0.2 : 0.62);
  finer(k, l);
}
void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  if (const auto v = paled(p.on)) {
    p.set(c["horn"]).tone(0.75 + 0.5 * max(0.0, *v) + 0.25 * (noise(p.x, p.y, p.z, 0.012, 3) - 0.5)).mix(c["tine"], edge(*v, 0.7, 0.2));
    return;
  }
  const Seat& s = seat(t);
  const Look& L = s.look;
  const Str &pat = t.pattern, &fc = t.options["face"];
  const bool fore = p.part == "foreleg", leg = fore || p.part == "hindleg", head = p.part == "head" || p.part == "muzzle", neck = p.part == "neck", tail = p.part == "tail" || p.on == "flag", body = !leg && !head && !neck && !tail;
  const double wild = noise(p.x, p.y, p.z, 0.045, t.seed + 5) - 0.5, rough = noise(p.x, p.y, p.z, 0.016, t.seed + 8) - 0.5;
  const V2 onHead = head ? s.face(p.y, p.z) : V2{0, 0};
  const double b = onHead[0], a = onHead[1];
  const double low = leg ? (fore ? (s.knee - p.y) / (s.knee - 0.085) : (s.hock - p.y) / (s.hock - 0.088)) : -9, inner = -p.nx * p.side, throat = p.ny * s.throat.y + p.nz * s.throat.z, along = ((p.y - s.root.y) * s.neck.y + (p.z - s.root.z) * s.neck.z) / s.long_;
  // round the barrel, degrees: 90 the ridge of the back, 0 halfway down the side, under 0 below that
  const double round = (atan2(p.y - s.axis - 0.1 * (s.withers - p.z) * 0.25, abs(p.x) * 1.35) * 180) / PI + 16 * wild + 5 * rough;
  const bool barrel = body && p.part != "haunch";
  const double ridge = (body || neck) && abs(p.x) < 0.024 && p.ny > 0.2 ? 1 - edge(abs(p.x) + 0.012 * rough, 0.0105, 0.004) : 0;
  const double belly = body ? edge(-p.ny - 0.4 * max(0.0, p.nz) + 0.3 * wild + 0.15 * rough, 0.42, 0.05) : 0, inside = leg || p.part == "haunch" || p.part == "shoulder" ? edge(inner + 0.3 * wild, 0.42, 0.07) : 0;
  p.set(c["coat"]);
  const auto white = [&] { p.mix(c["mark"], max(belly, 0.95 * inside * (1 - edge(low, 0.5, 0.2)))); };
  if (pat == "sidestripe") {
    p.mix(c["light"], body ? 1 - edge(round, 12, 7) : leg ? 0.55 * edge(low, -0.6, 0.5) : 0);
    // the stripe from the elbow to the flank, white under it
    const double from = -26, to = -4, on = barrel ? edge(p.z, s.flank - 0.045 + 0.03 * wild, 0.02) * (1 - edge(p.z, s.elbow + 0.075, 0.03)) : 0;
    if (barrel) p.mix(c["mark"], (1 - edge(round, from + 3, 4)) * (p.nz > 0.5 ? edge(-p.ny, 0.35, 0.1) : 1));
    p.mix(c["dark"], 0.95 * on * edge(round, from, 4) * (1 - edge(round, to, 4)));
    white();
  } else if (pat == "twotone") {
    p.mix(c["light"], body ? 1 - edge(round, 6, 5) : leg ? 0.7 * edge(low + 0.4 * wild, -0.7, 0.4) : neck ? 0.5 * edge(throat, 0.2, 0.2) : 0);
    white();
    if (leg && !fore) p.mix(c["dark"], 0.9 * edge(-p.nz, 0.2, 0.2) * edge(low, 0.62, 0.05) * (1 - edge(low, 0.98, 0.05)));
  } else if (pat == "mask") {
    p.mix(c["light"], body ? 0.6 * (1 - edge(round, 14, 20)) : 0);
    white();
    if (barrel) p.mix(c["dark"], edge(p.z, s.flank - 0.05, 0.02) * edge(round, -40, 4) * (1 - edge(round, -24, 4)));
    if (leg) p.mix(c["mark"], edge(low + 0.2 * wild, -0.15, 0.08)).mix(c["dark"], 0.95 * edge(low + 0.2 * wild, -0.75, 0.06) * (1 - edge(low + 0.2 * wild, fore ? -0.12 : -0.2, 0.06))).mix(c["dark"], 0.9 * edge(p.nz, 0.2, 0.15) * edge(low, 0.2, 0.06) * (1 - edge(low, 0.85, 0.06)));
    p.mix(c["dark"], 0.95 * ridge);
    if (neck) p.mix(c["dark"], edge(throat + 0.2 * wild, 0.9, 0.04) * (1 - edge(along, 0.82, 0.05)));
  } else if (pat == "stripes") {
    p.mix(c["light"], 0.6 * belly).mix(c["dark"], body ? 0.2 * edge(round, 50, 40) : 0);
    // chalk lines over the back and down the sides, some of them broken off
    const double gap = 0.052, u = (p.z - 0.16 * (p.y - s.axis)) / gap + 0.7 * (noise(p.x, p.y, p.z, 0.12, t.seed) - 0.5), id = floor(u), far = -30 - 28 * hash(id * 3.3 + t.seed + (p.side > 0 ? 5 : 0));
    if (body && p.z < s.withers + 0.03 && p.z > s.tail[1] + 0.05) p.mix(c["mark"], 0.95 * (1 - edge(abs(u - id - 0.5), 0.085 + 0.045 * hash(id * 7.7), 0.05)) * edge(round, far, 5));
    p.mix(c["mark"], 0.8 * ridge * (neck ? 0 : 1));
    const bool forest = t.options["horns"] == "twist";
    if (leg && forest) p.mix(c["dark"], edge(low + 0.3 * wild, -0.7, 0.2)).mix(c["mark"], edge(inner + 0.3 * edge(p.nz, 0.2, 0.3), 0.1, 0.1) * edge(low, -0.6, 0.1) * (1 - edge(low, -0.1, 0.05)) + edge(low, 0.8, 0.05) * (1 - edge(low, 1.02, 0.05)));
    else if (leg) p.mix(c["light"], 0.7 * edge(low, -0.4, 0.4));
    if (neck || p.part == "trunk") p.mix(forest ? c["mark"] : c["light"], (forest ? 0.95 : 0.4) * edge(throat, 0.55, 0.06) * edge(along, -0.18, 0.03) * (1 - edge(along, -0.02, 0.03)));
  } else if (pat == "brindle") {
    p.mix(c["light"], body ? 0.45 * (1 - edge(round, 8, 30)) : 0).mix(c["dark"], body ? 0.3 * edge(round, 48, 30) : 0);
    // dark bars down the neck and the shoulders
    const double u = (p.z - 0.35 * (p.y - s.axis)) / 0.034 + 1.1 * (noise(p.x, p.y, p.z, 0.09, t.seed) - 0.5), id = floor(u);
    if ((body || neck) && p.z > s.flank + 0.05) p.mix(c["dark"], 0.85 * (1 - edge(abs(u - id - 0.5), 0.2 * edge(p.z, s.flank + 0.05, 0.12) * (0.6 + 0.6 * hash(id * 5.1)), 0.08)) * edge(round, -42 - 20 * hash(id), 6));
    if (leg) p.mix(c["light"], 0.35 * edge(low, -0.3, 0.4));
  } else if (pat == "patches") {
    p.mix(c["light"], body ? 0.55 * (1 - edge(round, 20, 24)) : leg ? 0.4 : 0);
    if (barrel) p.mix(c["mark"], (1 - edge(round, -9, 3)) * edge(p.z, s.flank - 0.02 + 0.03 * wild, 0.015) * (1 - edge(p.z, s.elbow + 0.02, 0.02)));
    white();
    // two white bands across the throat
    if (neck || (p.part == "trunk" && p.z > s.root.z)) for (const auto& [at, w] : {V2{0.62, 0.085}, {0.24, 0.1}}) p.mix(c["mark"], (1 - edge(abs(along - at + 0.12 * (1 - throat) + 0.1 * wild), w * smoothstep(-0.1, 0.75, throat), 0.02)) * edge(throat, 0.0, 0.05));
  } else {
    p.mix(c["light"], 0.85 * max(belly, inside * (1 - edge(low, 0.4, 0.3)))).mix(c["dark"], 0.18 * edge(round, 52, 30));
    if (leg) p.mix(c["light"], 0.35 * edge(low, -0.3, 0.4));
  }
  // the fold a fan lies in, a white line down the back
  if (t.options["fan"] == "yes" && body && p.ny > 0.3) p.mix(c["mark"], (1 - edge(abs(p.x) + 0.006 * wild, 0.0165, 0.003)) * (1 - edge(p.z, s.rump + 0.15, 0.012)));
  // behind
  const bool light = pat == "sidestripe" || pat == "twotone" || pat == "patches" || pat == "mask" || pat == "plain", brief = t.options["tail"] == "short";
  if (light && (body || (leg && !fore)) && p.nz < 0.3) {
    const double R = pat == "patches" ? 0.115 : pat == "plain" ? 0.06 : 0.088, d = hypot(p.x * 0.95, (p.y - s.tail[0] + 0.05) * (p.y > s.tail[0] - 0.05 ? 1.2 : 0.62), (p.z - s.tail[1]) * 1.15) + 0.016 * wild + 0.01 * rough;
    if (pat == "twotone" || pat == "sidestripe") p.mix(c["dark"], 0.95 * (1 - edge(abs(d - R - 0.004), 0.0075, 0.004)) * edge(abs(p.x), 0.022, 0.006) * (1 - edge(p.y, s.tail[0] + 0.015, 0.015)));
    p.mix(c["mark"], 1 - edge(d, R, 0.005));
  }
  if (tail) p.set(p.ny < 0.05 && light ? c["mark"] : c["coat"]).mix(c["dark"], !brief ? edge(p.s, 0.55, 0.1) : pat == "patches" ? 0 : 0.85 * edge(p.ny, 0.2, 0.1));
  if (!brief && p.on == "flag") p.set(c["mane"]);
  if (head) {
    const double x = abs(p.x) / L.head, under = edge(-b + 0.02 * wild + (a - 0.1) * 0.05, 0.027, 0.006), chin = edge(a - 0.55 * max(0.0, b) + 0.012 * wild, 0.236, 0.006) * (1 - edge(b, 0.024, 0.006));
    const auto ring = [&](double r) { return 1 - edge(hypot(a - EYE[2] + 0.002, b - EYE[1] - 0.002, (x - EYE[0]) * (x < EYE[0] ? 1.15 : 0.5)) + 0.006 * wild, r * L.eyes, 0.004); };
    // a stripe from the eye down to the corner of the mouth
    const double tear = 1 - edge(abs(b - lerp(EYE[1] - 0.012, -0.012, clamp((a - 0.11) / 0.12, 0, 1))) + 0.004 * wild, 0.0065 * (1 - 0.35 * clamp((a - 0.11) / 0.12, 0, 1)), 0.0025), t0 = edge(a, 0.106, 0.006) * (1 - edge(a, 0.232, 0.006));
    if (fc == "plain") {
      p.mix(c["light"], 0.9 * under).mix(c["dark"], 0.35 * edge(b, 0.024, 0.008) * edge(a, 0.12, 0.05)).mix(c["mark"], 0.9 * chin).mix(c["mark"], 0.9 * ring(0.031));
      if (pat == "plain") p.mix(c["mane"], 0.6 * edge(b, 0.022, 0.01) * edge(a, 0.05, 0.03));
    }
    if (fc == "lines") p.mix(c["mark"], 0.92 * under).mix(c["mark"], 0.92 * (1 - edge(abs(b - 0.028 + (a - 0.1) * 0.12), 0.0085, 0.004)) * edge(a, 0.03, 0.02) * (1 - edge(a, 0.225, 0.02)) * edge(x, 0.011, 0.004)).mix(c["mark"], 0.9 * max(chin, ring(0.031))).mix(c["dark"], 0.95 * tear * t0).mix(c["dark"], 0.7 * edge(b, 0.022, 0.006) * edge(a, 0.19, 0.015) * (1 - edge(a, 0.236, 0.01)));
    if (fc == "white") p.mix(c["mark"], edge(a + 0.03 * wild, 0.055, 0.02)).mix(c["dark"], 0.9 * tear * t0).mix(c["coat"], edge(b, 0.026, 0.006) * (1 - edge(a, 0.075, 0.02)));
    if (fc == "mask") {
      // white, with a black blaze, a black bar through the eye and a black bridle
      p.mix(c["mark"], edge(a + 0.02 * wild, 0.0, 0.01)).mix(c["dark"], edge(b, 0.017, 0.004) * (1 - edge(x, 0.0205 - 0.012 * edge(a, 0.12, 0.03) * (1 - edge(a, 0.16, 0.02)), 0.004)) * (1 - edge(a, 0.215, 0.008)));
      p.mix(c["dark"], (1 - edge(abs(b - lerp(0.05, -0.034, clamp((a - 0.055) / 0.11, 0, 1))) * 0.8 + 0.003 * wild, 0.0105, 0.003)) * edge(a, 0.045, 0.01) * (1 - edge(a, 0.19, 0.008)) * edge(x, 0.012, 0.004));
      p.mix(c["dark"], edge(-b, 0.03, 0.005) * (1 - edge(a, 0.075, 0.01)));
    }
    if (fc == "chevron") p.mix(c["dark"], 0.25 * edge(b, 0.018, 0.01) * edge(a, 0.1, 0.05)).mix(c["mark"], 0.95 * (1 - edge(abs(a - 0.122 - x * -0.85) + 0.004 * wild, 0.0068, 0.003)) * edge(b, 0.012, 0.005) * (1 - edge(x, 0.0315, 0.004)) * edge(x, 0.0035, 0.002)).mix(c["mark"], 0.95 * chin).mix(c["mark"], 0.95 * max(1 - edge(hypot(a - 0.155, b + 0.01), 0.0088, 0.003), 1 - edge(hypot(a - 0.135, b + 0.028), 0.0075, 0.003)));
    if (fc == "black" && pat == "brindle") p.mix(c["dark"], 0.92 * edge(b * 0.8 + a * 0.35 + 0.02 * wild, 0.044, 0.01));
    else if (fc == "black") p.mix(c["mark"], 0.92 * max(under, chin)).mix(c["dark"], 0.9 * edge(b, 0.018, 0.006) * edge(a, 0.09, 0.03)).mix(c["dark"], 0.95 * (1 - edge(hypot((a - 0.045) * 0.8, b + 0.03) + 0.006 * wild, 0.0215, 0.003))).mix(c["mark"], 0.7 * ring(0.029));
    p.mix(c["nose"], edge(a - 0.35 * max(0.0, -b - 0.004) + 0.01 * wild, 0.2645, 0.005) * edge(b, -0.016, 0.004));
    if (p.on.empty() && a > 0.2) p.mix(c["nose"], 0.9 * (1 - edge(abs(b + 0.0185 + 0.06 * (a - 0.226)), 0.0022, 0.002)) * edge(a, 0.222, 0.008));
  }
  if (neck && pat != "mask" && pat != "brindle" && pat != "patches" && pat != "stripes") p.mix(c["mark"], 0.9 * edge(throat + 0.3 * wild + 1.6 * (along - 1), 0.6, 0.06));
  if (p.on == "ear") p.mix(c["dark"], 0.25 + 0.5 * edge(abs(p.x), 0.09 * L.head * L.ears + 0.02, 0.012));
  if (p.on == "earIn") p.set(c["earIn"]);
  if (p.on == "earHair") p.set(c["earIn"]).mix(c["mark"], 0.45);
  if (p.on == "fan") p.set(c["mark"]);
  if (p.on == "lid") p.set(fc == "mask" || fc == "black" ? c["dark"] : c["coat"]).mix(c["dark"], 0.25);
  if (p.on == "mane" || p.on == "beard") p.set(p.on == "beard" && pat != "brindle" ? c["light"] : c["mane"]).tone(0.85 + 0.4 * noise(p.x, p.y, p.z, 0.02, 3));
  if (p.on.empty() && !leg && !tail && (cloud(p.x, p.y, p.z, 0.15, 31) > (head ? 0.4 : 0.5) || (head && a < 0.16))) p.on = "calm";
}
void parts(Kit& k) {
  const Look l = lookOf(k.traits);
  const Str kind = k.opt("horns");
  face(k, l, {.pad = 1 - 0.32 * max(0.0, k.b("nose")), .horned = kind != "hooks" && kind != "none"});
  hooves(k, l);
  horns(k);
  tailHair(k);
  mane(k, l);
  fan(k);
}
SpeciesDef antelope() {
  return {
    .id = "antelope",
    .label = "Antelope",
    .about = "From the knee-high dik-dik to the spiral-horned kudu and the bearded gnu.",
    .group = "savanna",
    .plan = "quadruped",
    .scale = 1.2,
    .sliders = {
      {"horns", {"Horns", 0.3, 1.6}},
      {"legs", {"Legs", 0.75, 1.25}},
      {"trunk", {"Length", 0.8, 1.2}},
      {"bulk", {"Bulk", 0.75, 1.5}},
      {"belly", {"Belly", 0.8, 1.4}},
      {"neck", {"Neck", 0.65, 1.25}},
      {"throat", {"Neck, thick", 0.75, 1.7}},
      {"poise", {"Head carried", 0.3, 1.2}},
      {"head", {"Head", 0.8, 1.4}},
      {"muzzle", {"Muzzle", 0.7, 1.4}},
      {"nose", {"Bowed nose", -0.3, 1.3, 0}},
      {"snout", {"Muzzle, wide", 0.8, 1.5}},
      {"ears", {"Ears", 0.6, 1.7}},
      {"perk", {"Ears held up", 0, 1.2}},
      {"eyes", {"Eyes", 0.75, 1.35}},
      {"hump", {"Withers", 0, 1.4, 0}},
      {"rump", {"Rump", 0, 1.5, 0}},
      {"bone", {"Bones", 0.7, 1.6}},
      {"hooves", {"Hooves", 0.75, 1.5}},
      {"mane", {"Mane", 0, 1.5, 0}},
      {"beard", {"Beard", 0, 1.5, 0}},
      {"tail", {"Tail", 0.35, 1.7}},
    },
    .options = {
      {"horns", {"Horns", {"lyre", "none", "ringed", "spears", "corkscrew", "twist", "hooks", "prongs", "curls", "spikes"}}},
      {"tail", {"Tail", {"short", "tufted", "flowing"}}},
      {"face", {"Face", {"plain", "lines", "white", "mask", "chevron", "black"}}},
      {"fan", {"White fan on the back", {"no", "yes"}}},
    },
    .patterns = {"twotone", "sidestripe", "mask", "stripes", "brindle", "patches", "plain"},
    .colors = {{"coat", "#a5653a"}, {"dark", "#2c211d"}, {"light", "#d9a977"}, {"mark", "#f6efdf"}, {"eyes", "#33201a"}, {"nose", "#231d1d"}, {"earIn", "#e2cdb2"}, {"hoof", "#2b2523"}, {"mouth", "#7a3a3c"}, {"mane", "#2a211f"}, {"horn", "#3a302b"}, {"tine", "#d8c8a4"}},
    .breeds = {
      {"gazelle", {.label = "Gazelle", .about = "Light as a leaf, a dark stripe along each side, ringed horns.", .size = 0.74, .body = {{"legs", 1.05}, {"trunk", 0.95}, {"bulk", 0.9}, {"neck", 1}, {"head", 1.12}, {"muzzle", 0.88}, {"ears", 1.05}, {"eyes", 1.15}, {"horns", 1.05}, {"bone", 0.92}, {"tail", 0.5}}, .options = {{"horns", "ringed"}, {"face", "lines"}}, .pattern = "sidestripe", .colors = {{"coat", "#b7793f"}, {"light", "#dcaa6c"}}}},
      {"springbok", {.label = "Springbok", .about = "A white face, a fan of white hair down its back, and springs for legs.", .size = 0.84, .body = {{"legs", 1}, {"trunk", 0.94}, {"bulk", 0.98}, {"head", 1.1}, {"muzzle", 0.94}, {"ears", 1.2}, {"perk", 1.15}, {"eyes", 1.1}, {"rump", 0.5}, {"tail", 0.55}}, .options = {{"horns", "curls"}, {"face", "white"}, {"fan", "yes"}}, .pattern = "sidestripe", .colors = {{"coat", "#a8622f"}, {"light", "#d79f64"}, {"dark", "#4a2718"}}}},
      {"impala", {.label = "Impala", .about = "Two shades of red over white, and a lyre on its head.", .body = {{"neck", 1.06}, {"tail", 0.6}, {"ears", 1.05}}, .options = {{"horns", "lyre"}, {"face", "plain"}}}},
      {"pronghorn", {.label = "Pronghorn", .about = "The fastest long-distance runner on hooves, with blades for horns.", .size = 0.94, .body = {{"bulk", 1.12}, {"legs", 0.98}, {"throat", 1.18}, {"neck", 0.92}, {"head", 1.12}, {"muzzle", 1.02}, {"nose", 0.25}, {"eyes", 1.2}, {"ears", 0.92}, {"tail", 0.38}, {"mane", 0.45}, {"horns", 1.05}}, .options = {{"horns", "prongs"}, {"face", "black"}}, .pattern = "patches", .colors = {{"coat", "#b07a45"}, {"light", "#dcb27e"}}}},
      {"oryx", {.label = "Oryx", .about = "Two spears a metre long and a face painted for war.", .size = 1.32, .body = {{"bulk", 1.2}, {"throat", 1.3}, {"legs", 0.92}, {"neck", 0.9}, {"head", 1.04}, {"muzzle", 1.08}, {"ears", 0.95}, {"perk", 0.7}, {"eyes", 0.95}, {"bone", 1.15}, {"mane", 0.3}, {"tail", 1.25}, {"hump", 0.25}}, .options = {{"horns", "spears"}, {"face", "mask"}, {"tail", "flowing"}}, .pattern = "mask", .colors = {{"coat", "#a99a8c"}, {"light", "#cbbfae"}, {"dark", "#241f1f"}, {"mane", "#2a2424"}, {"horn", "#2f2b2a"}}}},
      {"kudu", {.label = "Kudu", .about = "Tall and grey, chalk stripes, and horns like corkscrews.", .size = 1.52, .body = {{"bulk", 1.08}, {"legs", 1.08}, {"neck", 1.02}, {"throat", 1.18}, {"head", 0.98}, {"muzzle", 1.04}, {"ears", 1.5}, {"perk", 0.75}, {"eyes", 0.95}, {"hump", 0.55}, {"mane", 0.7}, {"beard", 0.8}, {"tail", 0.95}, {"horns", 1.12}}, .options = {{"horns", "corkscrew"}, {"face", "chevron"}, {"tail", "tufted"}}, .pattern = "stripes", .colors = {{"coat", "#8d7a68"}, {"light", "#b09a83"}, {"dark", "#3a2f2a"}, {"mane", "#4a3b32"}, {"horn", "#4a3a2c"}, {"earIn", "#d9bfae"}}}},
      {"gnu", {.label = "Gnu", .about = "All shoulders, beard and bad temper; the rest follows.", .size = 1.4, .body = {{"bulk", 1.3}, {"belly", 0.88}, {"legs", 0.96}, {"neck", 0.72}, {"throat", 1.35}, {"poise", 0.52}, {"head", 1.22}, {"muzzle", 1.3}, {"nose", 0.75}, {"snout", 1.12}, {"ears", 0.85}, {"perk", 0.1}, {"eyes", 0.8}, {"hump", 1.15}, {"bone", 1.1}, {"mane", 1.2}, {"beard", 1.25}, {"tail", 1.45}, {"horns", 1.15}}, .options = {{"horns", "hooks"}, {"face", "black"}, {"tail", "flowing"}}, .pattern = "brindle", .colors = {{"coat", "#6d6462"}, {"light", "#8d8480"}, {"dark", "#241f20"}, {"mane", "#1d1a1b"}, {"nose", "#1b1819"}, {"horn", "#3b3431"}, {"earIn", "#8a7b74"}}}},
      {"bongo", {.label = "Bongo", .about = "Out of the deep forest: chestnut, with a dozen white stripes.", .size = 1.3, .body = {{"bulk", 1.28}, {"legs", 0.88}, {"belly", 1.1}, {"neck", 0.86}, {"throat", 1.2}, {"head", 1.08}, {"ears", 1.45}, {"perk", 0.55}, {"bone", 1.15}, {"mane", 0.5}, {"tail", 1.1}, {"rump", 0.4}}, .options = {{"horns", "twist"}, {"face", "chevron"}, {"tail", "tufted"}}, .pattern = "stripes", .colors = {{"coat", "#96431f"}, {"light", "#b8622f"}, {"dark", "#2a1a16"}, {"mane", "#3a2018"}, {"horn", "#3f3027"}, {"tine", "#efdcae"}, {"earIn", "#d9a489"}}}},
      {"dikdik", {.label = "Dik-dik", .about = "No higher than a knee, all eyes, with a nose like a small trunk.", .size = 0.42, .body = {{"legs", 1}, {"trunk", 0.84}, {"bulk", 0.86}, {"belly", 1}, {"neck", 0.84}, {"throat", 0.88}, {"head", 1.36}, {"muzzle", 0.84}, {"nose", 0.95}, {"snout", 0.74}, {"ears", 0.92}, {"eyes", 1.3}, {"rump", 1.2}, {"bone", 0.86}, {"tail", 0.35}, {"horns", 0.95}}, .options = {{"horns", "spikes"}, {"face", "plain"}}, .pattern = "plain", .colors = {{"coat", "#a08463"}, {"light", "#d8c3a0"}, {"dark", "#4c3a2c"}, {"mane", "#a4683a"}}, .manner = {.tempo = 1.35}}},
    },
    .skeleton = skeleton,
    .jawOpen = 6,
    .flesh = flesh,
    .paint = paint,
    .fur = FurLook{.len = 0.045, .gap = 0.0092, .much = 0.2, .dark = 0.26, .light = 0.14},
    .parts = parts,
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] - 0.02 && y > k.j("Head")[1] - 0.3 ? 1.9 : 1.0; },
    .manner = {.graze = 44, .bend = 125},
    .gaits = GOING(),
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_antelope() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::antelope());
}
}  // namespace fx
