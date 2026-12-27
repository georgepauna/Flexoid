#include "../../core/prims.h"
#include "../clips/fight.h"
#include "../dinosaurs.h"

namespace fx::animals {

using namespace dinosaurs;
using quadruped_clips::down, quadruped_clips::QUADRUPED;

namespace {

// ---- its shape ----------------------------------------------------------------------------------------------------------------------------------
const Rec<Skull>& SKULLS() {
  static const Rec<Skull> all{
      // a box to break bones with
      {"heavy", {.top = {P(-0.012, 0.004, 0.056, 0.05, 0.05), P(0.045, 0.01, 0.079, 0.056, 0.052), P(0.105, 0.008, 0.066, 0.05, 0.045), P(0.165, 0.004, 0.051, 0.044, 0.04), P(0.225, -0.002, 0.045, 0.038, 0.034), P(0.272, -0.01, 0.036, 0.028, 0.025)}, .low = {P(0.012, -0.07, 0.061, 0.03, 0.036), P(0.09, -0.074, 0.058, 0.032, 0.033), P(0.17, -0.067, 0.046, 0.028, 0.028), P(0.232, -0.061, 0.038, 0.024, 0.025), P(0.262, -0.056, 0.029, 0.018, 0.02)},
                 .corner = 0.05, .eye = {0.0595, 0.034, 0.098}, .eyeR = 0.0165, .look = {0.86, 0.1, 0.62}, .nostril = {0.027, 0.012, 0.272}, .nr = 0.0085, .hinge = {-0.04, 0.0}, .teeth = {0.078, 0.272, 11, 0.034}, .brow = 1, .cheek = 1}},
      // long, low and quick
      {"slim", {.top = {P(-0.008, 0.006, 0.042, 0.04, 0.036), P(0.04, 0.012, 0.052, 0.042, 0.038), P(0.09, 0.006, 0.041, 0.035, 0.032), P(0.15, 0.0, 0.029, 0.026, 0.024), P(0.205, -0.004, 0.024, 0.021, 0.019), P(0.245, -0.008, 0.018, 0.016, 0.014)}, .low = {P(0.012, -0.05, 0.041, 0.022, 0.023), P(0.08, -0.048, 0.035, 0.02, 0.02), P(0.15, -0.04, 0.025, 0.016, 0.016), P(0.205, -0.036, 0.021, 0.014, 0.014), P(0.236, -0.034, 0.015, 0.011, 0.011)},
                .corner = 0.055, .eye = {0.041, 0.024, 0.082}, .eyeR = 0.0175, .look = {0.84, 0.06, 0.62}, .nostril = {0.0155, 0.003, 0.24}, .nr = 0.0055, .hinge = {-0.028, 0.004}, .teeth = {0.085, 0.236, 12, 0.017}, .brow = 0.7, .cheek = 0.6}},
      // short and high, a bulldog's
      {"short", {.top = {P(-0.012, 0.004, 0.056, 0.052, 0.05), P(0.04, 0.014, 0.072, 0.062, 0.056), P(0.095, 0.014, 0.062, 0.058, 0.052), P(0.145, 0.008, 0.05, 0.052, 0.046), P(0.19, -0.004, 0.041, 0.042, 0.034), P(0.215, -0.014, 0.032, 0.03, 0.024)}, .low = {P(0.012, -0.068, 0.054, 0.026, 0.028), P(0.08, -0.07, 0.048, 0.026, 0.024), P(0.15, -0.062, 0.038, 0.022, 0.02), P(0.198, -0.052, 0.029, 0.017, 0.016)},
                 .corner = 0.045, .eye = {0.056, 0.036, 0.082}, .eyeR = 0.0165, .look = {0.86, 0.06, 0.62}, .nostril = {0.027, 0.012, 0.212}, .nr = 0.0075, .hinge = {-0.042, 0.0}, .teeth = {0.07, 0.205, 10, 0.024}, .brow = 0.5, .cheek = 0.8}},
      // a crocodile's, for fish
      {"long", {.top = {P(-0.012, 0.004, 0.048, 0.045, 0.042), P(0.045, 0.01, 0.058, 0.045, 0.042), P(0.105, 0.0, 0.043, 0.034, 0.034), P(0.18, -0.01, 0.0285, 0.024, 0.025), P(0.26, -0.018, 0.0225, 0.019, 0.02), P(0.315, -0.022, 0.026, 0.02, 0.0215), P(0.36, -0.027, 0.022, 0.016, 0.0165)}, .low = {P(0.012, -0.058, 0.047, 0.024, 0.026), P(0.1, -0.058, 0.038, 0.023, 0.023), P(0.18, -0.054, 0.025, 0.0165, 0.018), P(0.26, -0.053, 0.0205, 0.014, 0.0155), P(0.315, -0.057, 0.024, 0.014, 0.017), P(0.35, -0.056, 0.0195, 0.012, 0.0135)},
                .corner = 0.05, .eye = {0.046, 0.03, 0.09}, .eyeR = 0.015, .look = {0.86, 0.14, 0.58}, .nostril = {0.021, 0.004, 0.232}, .nr = 0.0055, .hinge = {-0.034, 0.0}, .teeth = {0.09, 0.352, 17, 0.0215}, .brow = 0.6, .cheek = 0.7}},
      // a small toothless one with a beak
      {"beaked", {.top = {P(-0.006, 0.006, 0.037, 0.037, 0.034), P(0.035, 0.014, 0.046, 0.041, 0.038), P(0.075, 0.008, 0.038, 0.034, 0.032), P(0.12, 0.0, 0.0245, 0.022, 0.021), P(0.165, -0.008, 0.019, 0.015, 0.0125), P(0.19, -0.0135, 0.0125, 0.009, 0.007)}, .low = {P(0.012, -0.042, 0.034, 0.018, 0.017), P(0.07, -0.038, 0.027, 0.015, 0.014), P(0.12, -0.03, 0.019, 0.011, 0.011), P(0.165, -0.0275, 0.015, 0.008, 0.0085), P(0.183, -0.026, 0.0105, 0.0065, 0.007)},
                  .corner = 0.062, .eye = {0.0355, 0.022, 0.066}, .eyeR = 0.0215, .look = {0.94, 0.05, 0.42}, .nostril = {0.0145, 0.005, 0.142}, .nr = 0.005, .hinge = {-0.022, 0.004}, .brow = 0.35, .cheek = 0.3}},
      // a skull as thick as a fist is wide
      {"domed", {.top = {P(-0.012, 0.01, 0.055, 0.05, 0.045), P(0.04, 0.02, 0.064, 0.056, 0.05), P(0.085, 0.01, 0.053, 0.046, 0.044), P(0.13, -0.006, 0.037, 0.03, 0.03), P(0.17, -0.016, 0.028, 0.022, 0.021), P(0.192, -0.022, 0.0205, 0.015, 0.014)}, .low = {P(0.012, -0.052, 0.045, 0.021, 0.021), P(0.07, -0.05, 0.038, 0.019, 0.018), P(0.13, -0.045, 0.027, 0.014, 0.015), P(0.17, -0.043, 0.021, 0.011, 0.012), P(0.184, -0.042, 0.0155, 0.009, 0.0095)},
                 .corner = 0.07, .eye = {0.051, 0.014, 0.078}, .eyeR = 0.018, .look = {0.88, 0.02, 0.55}, .nostril = {0.021, -0.006, 0.166}, .nr = 0.0055, .hinge = {-0.028, 0.0}, .teeth = {0.16, 0.18, 2, 0.01}, .brow = 0.45, .cheek = 0.7}},
      // a duck's bill on a horse's face
      {"billed", {.top = {P(-0.012, 0.004, 0.046, 0.045, 0.043), P(0.045, 0.01, 0.058, 0.048, 0.048), P(0.105, 0.0, 0.045, 0.043, 0.042), P(0.17, -0.014, 0.036, 0.031, 0.028), P(0.228, -0.028, 0.046, 0.022, 0.0175), P(0.27, -0.038, 0.049, 0.0145, 0.0125), P(0.292, -0.045, 0.04, 0.009, 0.0085)}, .low = {P(0.012, -0.062, 0.045, 0.022, 0.026), P(0.09, -0.063, 0.036, 0.02, 0.022), P(0.17, -0.058, 0.028, 0.0145, 0.0165), P(0.225, -0.058, 0.037, 0.011, 0.0125), P(0.265, -0.0605, 0.039, 0.009, 0.0095)},
                  .corner = 0.105, .eye = {0.048, 0.026, 0.082}, .eyeR = 0.0185, .look = {0.92, 0.05, 0.44}, .nostril = {0.02, -0.004, 0.222}, .nr = 0.007, .hinge = {-0.036, 0.0}, .brow = 0.4, .cheek = 1.1}},
  };
  return all;
}
struct Body : Head {
  bool four = false;
  V3 ball{};
  List<Toe> toes, fingers;
  double w = 1, slim = 1;
  Line L;
  double toe = 0;
  /** How high the sail is over a place on the middle line. */
  Fn<double(double s)> fin;
  double eyes = 1;
  bool sickle = false;
  Str kind;
  double perch = 0;
};
const Body& bodyOf(const Skel& s) { return *s.kept.find<Body>(); }
bool has(const Str& name, const char* what) { return name.find(what) != Str::npos; }

Skel skeleton(const Traits& t) {
  const Rec<double>& b = t.body;
  const bool four = t.options["stance"] == "four";
  const Str kind = t.options["skull"];
  const double w = b["bulk"], l = b["legs"], hipY = 0.034 + 0.436 * l, up = hipY - 0.47, tr = b["trunk"], hs = 1.22 * b["head"] * (1 + 0.15 * t.toon), rise = b["rise"], depth = b["depth"], sail = b["sail"];
  const auto Q = [&](double y, double z) { return YZ{y + up, z * tr}; };
  // the neck in a bow: how steeply it leaves the chest, how steeply it comes to the head
  constexpr int n = 5, tailN = 9;
  const double long_ = 0.056 * b["neck"];
  List<YZ> neck{Q(0.542, 0.205)};
  for (int i = 0; i < n; i++) {
    const double f = double(i) / (n - 1), a = lerp(18, 58, pow(f, 0.7)) * (0.45 + 0.55 * rise) + (rise > 1 ? 26 * (rise - 1) * (1 - f) : 0);
    const YZ at = neck[i];
    neck.push_back({at[0] + sin(a * D) * long_, at[1] + cos(a * D) * long_});
  }
  const YZ head = neck.back();
  neck.pop_back();
  const List<YZ> tail = filled(tailN + 1, [&](int i) { const double f = double(i) / tailN; return YZ{hipY + 0.045 - 0.012 * sin(PI * min(1, f * 1.3)) + 0.03 * f * f, -0.185 * tr - 0.79 * b["tail"] * f}; });
  const auto z = [&](double v) { return v < 0.1 ? v : 0.1 + (v - 0.1) * b["snout"]; };
  Skull skull = SKULLS()[kind];
  for (Prof& q : skull.top) {
    q.up = q.up * (q.z > 0.1 ? lerp(1, depth, 0.8) : lerp(1, depth, 0.5));
    q.dn = q.dn * lerp(1, depth, 0.4);
    q.z = z(q.z);
  }
  for (Prof& q : skull.low) {
    q.z = z(q.z);
    q.dn = q.dn * lerp(1, depth, 0.7);
  }
  skull.eyeR = skull.eyeR * 1.12 * b["eyes"];
  skull.brow = skull.brow * (1 - 0.75 * smoothstep(1.05, 1.3, b["eyes"]));
  if (skull.teeth.n) skull.teeth.from = z(skull.teeth.from), skull.teeth.to = z(skull.teeth.to);
  skull.nostril = {skull.nostril[0], skull.nostril[1] * lerp(1, depth, 0.5), z(skull.nostril[2])};
  const dinosaurs::Place H = headFrame({0, head[0], head[1]}, hs, NOD), J = jawFrame(H, skull.hinge, OPEN);
  const V3 hinge = H(0, skull.hinge[0], skull.hinge[1]);
  const auto leg = [&](double y, double zz) { return YZ{0.034 + (y - 0.034) * l, -0.085 * tr + (zz + 0.085)}; };
  const YZ sh = Q(0.45, 0.2);
  const double ax = 0.052 + 0.024 * w, A = b["arms"], hx = 0.04 + 0.044 * w, tall = sh[0];
  const auto arm = [&](double y, double zz) { return YZ{sh[0] + y * A, sh[1] + zz * A}; };
  Skel s = quadruped({
      .body = Q(0.515, 0.045), .loin = Q(0.512, -0.025), .hips = Q(0.505, -0.1), .chest = Q(0.515, 0.14), .neck = neck, .head = head, .jaw = {hinge[1], hinge[2]}, .tail = tail,
      // (forelegs that carry it are as long as it takes)
      .fore = four ? QuadJoints::Fore{.x = ax * 1.08, .foot = ax, .blade = Q(0.53, 0.15), .shoulder = sh, .elbow = {0.034 + 0.62 * (tall - 0.034), sh[1] - 0.045}, .wrist = {0.034 + 0.23 * (tall - 0.034), sh[1] - 0.012}, .ball = {0.034, sh[1] + 0.008}}
                   : QuadJoints::Fore{.x = ax, .blade = Q(0.53, 0.165), .shoulder = sh, .elbow = arm(-0.066, -0.04), .wrist = arm(-0.094, 0.022), .ball = arm(-0.104, 0.045)},
      .hind = {.x = hx, .foot = hx * 0.94, .hip = leg(0.47, -0.085), .knee = leg(0.345, 0.03), .hock = leg(0.152, -0.108), .ball = leg(0.034, -0.012)},
      .eye = H(skull.eye),
  });
  if (!four) std::erase_if(s.legs, [](const LegDef& q) { return q.kind != "hind"; });
  for (LegDef& q : s.legs) if (q.kind == "hind") q.fold = {1, 0.8};
  s.bone("Tongue", "Jaw", J(0, -0.045, 0.06)).bone("Tongue2", "Tongue", J(0, -0.045, z(0.13)));
  // three toes ahead, one small one behind; on the hatchet-foot the inner one is held up off the ground
  const double f = lerp(0.78, 1, w) * (0.7 + 0.3 * l);
  const bool sickle = t.options["claw"] == "sickle";
  const V3 ball = s.j("LeftToe");
  List<Toe> list{{"ToeMid", 2, 0.118 * f, 0.0215 * f}, {"ToeOut", 33, 0.094 * f, 0.0195 * f}, {"ToeIn", -30, (sickle ? 0.05 : 0.094) * f, (sickle ? 0.0165 : 0.0195) * f}};
  // (the inner one turns in only as far as it keeps clear of the other foot: on a narrow one the two would melt into one skin)
  list[2].way = max(-30, -asin(max(0.1, min(1, (ball[0] - list[2].r * 1.1 - 0.012) / list[2].long_))) / D);
  for (const Toe& q : list) { const double a = q.way * D; s.pair(q.name, "Toe", {ball[0] + sin(a) * q.long_ * 0.5, 0.026, ball[2] + cos(a) * q.long_ * 0.5}); }
  const double fr = 0.0092 * sqrt(A) * lerp(0.75, 1, w);
  Body o;
  o.hs = hs, o.H = H, o.J = J, o.skull = skull;
  o.four = four, o.ball = ball, o.toes = list, o.w = w, o.slim = lerp(0.62, 1, w), o.toe = list[0].long_, o.eyes = b["eyes"], o.sickle = sickle, o.kind = kind;
  o.fingers = t.options["hand"] == "two" ? List<Toe>{{"A", -14, 0.042 * A, fr * 1.1}, {"B", 16, 0.036 * A, fr}} : List<Toe>{{"A", -34, 0.03 * A, fr * 1.1}, {"B", -4, 0.042 * A, fr}, {"C", 18, 0.034 * A, fr * 0.9}};
  o.perch = max(0, 0.42 * l - 0.36 * lerp(1, w, 0.92));
  o.L = Line(s, [&](const Str& n) { return has(n, "Neck") || has(n, "Head") ? 0.004 : has(n, "Tail") ? 0 : 0.03 * w; });
  const double from = o.L.at["Tail3"], to = o.L.at["Neck1"];
  o.fin = [=](double v) { return sail > 0.05 && v > from && v < to ? 0.24 * sail * pow(sin(PI * pow((v - from) / (to - from), 0.86)), 0.62) : 0; };
  s.kept.set(std::move(o));
  if (t.options["egg"] == "shell") eggBones(s, {.r = 0.3 * tr + 0.04, .h = 0.39, .rim = 10});
  s.kept.set(Mouth{v3(H(0, -0.03, skull.top.back().z))});
  return s;
}

// ---- its flesh --------------------------------------------------------------------------------------------------------------------------------------
List<Toe> twoOf(const List<Toe>& toes) { return {toes.begin(), toes.begin() + 2}; }
using Three = std::array<V3, 3>;
/** The toe with the sickle: up off the ground and back over itself. */
Three sickle(const Body& b) {
  const double x = b.ball[0], z = b.ball[2], r = b.toes[2].r / 0.0165;
  return {{{x - 0.012 * r, 0.03 * r, z + 0.008 * r}, {x - 0.026 * r, 0.047 * r, z + 0.03 * r}, {x - 0.031 * r, 0.071 * r, z + 0.041 * r}}};
}
/** A finger goes on from the hand and curls down and in. */
Three finger(const V3& ba, const V3& wr, const Toe& g) {
  const Vec3 d = Vec3(0, ba[1] - wr[1], ba[2] - wr[2]).normalize(), dn(0, -d.z, d.y);
  const double a = g.way * D;
  const auto at = [&](double u, double v) { return V3{ba[0] + sin(a) * u * 0.8 - v * 0.12, ba[1] + d.y * u * cos(a) + dn.y * v, ba[2] + d.z * u * cos(a) + dn.z * v}; };
  return {at(g.long_ * 0.05, 0), at(g.long_ * 0.62, g.long_ * 0.12), at(g.long_, g.long_ * 0.42)};
}
void arm(Kit& k, const Body& b) {
  Flesh& f = k.flesh;
  const V3 sh = k.j("LeftUpperArm"), el = k.j("LeftForearm"), wr = k.j("LeftHand"), ba = k.j("LeftPaw"), out{1, 0, 0};
  const double t = pow(k.b("arms"), 0.45) * lerp(0.72, 1, b.w);
  const List<Str> bones{"LeftBlade", "LeftUpperArm", "LeftForearm", "LeftHand", "LeftPaw"};
  f.limb("fore", b.four ? 0.04 : 0.026, [&] {
    if (b.four) {
      f.tube({.part = "arm", .bones = bones, .keys = {
        {{sh[0] * 0.8, sh[1] + 0.04, sh[2] - 0.02}, {0.032, 0.056}}, {{sh[0], sh[1] - 0.01, sh[2] - 0.01}, {0.035, 0.05}}, {el, {0.027, 0.034}}, {mix3(el, wr, 0.5), {0.0225, 0.027}}, {wr, {0.019, 0.023}}, {{ba[0], ba[1] + 0.012, ba[2]}, {0.022, 0.023}}, {{ba[0], 0.022, ba[2] + 0.004}, {0.025, 0.026}},
      }, .k = 0.016, .side = out});
      for (double a : {-24, 4, 32}) f.ball({.part = "toe", .bone = "LeftPaw", .at = {ba[0] + sin(a * D) * 0.022, 0.016, ba[2] + 0.004 + cos(a * D) * 0.024}, .r = {0.013, 0.0145, 0.02}, .k = 0.007, .turn = {0, a, 0}});
      return;
    }
    f.tube({.part = "arm", .bones = bones, .keys = {
      {{sh[0] * 0.8, sh[1] + 0.02, sh[2] - 0.008}, {0.024 * t, 0.037 * t}}, {mix3(sh, el, 0.35), {0.0215 * t, 0.028 * t}}, {el, {0.0165 * t, 0.02 * t}}, {mix3(el, wr, 0.4), {0.0165 * t, 0.018 * t}}, {wr, {0.012 * t, 0.013 * t}}, {ba, {0.0125 * t, 0.0135 * t}},
    }, .k = 0.012, .side = out});
    for (const Toe& g : b.fingers) { const Three q = finger(ba, wr, g); f.tube({.part = "finger", .bones = {"LeftPaw"}, .keys = {{q[0], g.r * 1.05}, {q[1], g.r}, {q[2], g.r * 0.8}}, .k = 0.006}); }
  });
}
/** What a skull carries, as far as it is skin and bone: the dome, the hollow crest, the two fans, bosses for the horns to stand on. */
void crests(Kit& k) {
  Flesh& f = k.flesh;
  const Body& b = bodyOf(k.skel);
  const dinosaurs::Place& H = b.H;
  const double hs = b.hs, c = k.b("crest");
  const Str kind = k.opt("crest");
  if (kind == "dome") {
    f.ball({.part = "dome", .bone = "Head", .at = H(0, 0.044 + 0.012 * c, 0.036), .r = {0.057 * hs, (0.042 + 0.03 * c) * hs, 0.07 * hs}, .k = 0.016 * hs, .turn = {10, 0, 0}});
    f.tube({.part = "shelf", .bones = {"Head"}, .keys = mapped(List<V3>{H(-0.056, 0.034, 0.05), H(-0.052, 0.034, -0.004), H(0, 0.036, -0.038), H(0.052, 0.034, -0.004), H(0.056, 0.034, 0.05)}, [&](const V3& p) { return TubeKey{p, {0.0115 * hs, 0.0125 * hs}}; }), .k = 0.01 * hs, .side = {0, 1, 0}});
  }
  // a tube from the nostrils over the brow and out behind, to blow through
  if (kind == "tube") f.tube({.part = "crest", .bones = {"Head"}, .keys = {{H(0, 0.012, 0.165), {0.014 * hs, 0.012 * hs}}, {H(0, 0.052, 0.09), {0.0185 * hs, 0.017 * hs}}, {H(0, 0.085 + 0.012 * c, 0.02), {0.019 * hs, 0.022 * hs}}, {H(0, 0.105 + 0.045 * c, -0.05 * c - 0.02), {0.0175 * hs, 0.0235 * hs}}, {H(0, 0.108 + 0.075 * c, -0.13 * c - 0.02), {0.0155 * hs, 0.022 * hs}}, {H(0, 0.1 + 0.09 * c, -0.21 * c - 0.02), {0.011 * hs, 0.0145 * hs}}}, .k = 0.014 * hs});
  if (kind == "horned") f.both([&] { f.ball({.part = "brow", .bone = "Head", .at = H(0.043, 0.07, 0.064), .r = {0.022 * hs, 0.024 * hs, 0.026 * hs}, .k = 0.014 * hs}); });
  if (kind == "bumps") for (int i = 0; i < 6; i++) { const double z = lerp(0.13, 0.255, i / 5.0); const Prof o = wide(b.skull.top, z); f.ball({.part = "brow", .bone = "Head", .at = H(0, o.y + o.up * 0.96, z), .r = {0.013 * hs, (0.0085 + 0.004 * (i % 2)) * hs * c, 0.0115 * hs}, .k = 0.006 * hs}); }
}
void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const Body& b = bodyOf(k.skel);
  const dinosaurs::Place& H = b.H;
  const Str kind = k.opt("skull");
  const V3 body = k.j("Body"), loin = k.j("Loin"), hips = k.j("Hips"), chest = k.j("Chest");
  const double w = b.w, hs = b.hs, g = b.slim, by = body[1], bz = body[2], ly = loin[1], lz = loin[2], hy = hips[1], hz = hips[2], cy = chest[1], cz = chest[2], belly = kind == "billed" || kind == "domed" ? 1.16 : 1, G = lerp(1, w, 0.92);
  f.cell = 0.0118;
  f.tube({.part = "trunk", .bones = {"Hips", "Loin", "Body", "Chest"}, .keys = {
    {{0, hy - 0.015, hz - 0.095}, {0.076 * G, 0.076 * G, 0.092 * G}},
    {{0, hy - 0.02, hz - 0.015}, {0.1 * G, 0.096 * G, 0.118 * G}},
    {{0, ly - 0.03, lz}, {0.112 * G * belly, 0.094 * G, 0.13 * G * belly}},
    {{0, by - 0.036, bz + 0.012}, {0.124 * G * belly, 0.102 * G, 0.146 * G * belly}},
    {{0, cy - 0.034, cz - 0.01}, {0.118 * G, 0.104 * G, 0.146 * G}},
    {{0, cy - 0.018, cz + 0.066}, {0.09 * G, 0.094 * G, 0.114 * G}},
  }, .k = 0.05});
  // the neck: thick muscle that hangs the head from the shoulders
  const List<Str>& names = k.skel.roles.neck;
  const List<V3> nk = mapped(names, [&](const Str& n) { return k.j(n); });
  const size_t N = nk.size();
  const double r0 = 0.093 * G, r1 = lerp(0.056 * hs * (0.55 + 0.45 * b.skull.top[1].w / 0.079), 0.056 * G, 0.35);
  f.tube({.part = "neck", .bones = listOf<Str>("Chest", names, "Head"), .keys = listOf<TubeKey>(
    TubeKey{{0, cy - 0.01, cz + 0.045}, {0.096 * G, 0.096 * G, 0.112 * G}},
    mapped(nk, [&](const V3& p, int i) { const double v = double(i) / double(N), r = lerp(r0, r1, pow(v, 0.72)); return TubeKey{{0, p[1] - 0.004, p[2]}, {r * 0.86, r * 1.02, r * 1.06}}; }),
    TubeKey{H(0, 0.0, 0.004), {r1 * 0.9, r1 * 0.98, r1}}), .k = 0.045});
  // the tail: as thick as the hips at its root, and long enough to weigh as much as all that is ahead of them
  const List<Str>& tail = k.skel.roles.tail;
  const size_t tn = tail.size();
  const V3 end = k.j(tail[tn - 1]), last = k.j(tail[tn - 2]);
  f.tube({.part = "tail", .bones = listOf<Str>("Hips", tail), .keys = listOf<TubeKey>(
    TubeKey{{0, hy - 0.012, hz - 0.055}, {0.086 * G, 0.088 * G, 0.105 * G}},
    mapped(tail, [&](const Str& n, int i) { const double v = (i + 0.35) / double(tn), e = 0.08 * G * pow(1 - v, 1.12) + 0.0115 * lerp(0.7, 1, w); return TubeKey{k.j(n), {e * 0.88, e * 1.04, e * 1.08}}; }),
    TubeKey{{0, 2 * end[1] - last[1], 2 * end[2] - last[2]}, 0.0075}), .k = 0.045});

  skullFlesh(k, b, kind == "heavy" ? 0.006 : 0.002);
  crests(k);

  // ribs, the edge of the haunch, the folds of the neck
  f.both([&] {
    for (int i = 0; i < 4; i++) { const double z = bz + 0.075 - 0.038 * i; f.crease({{0.085 * G, by + 0.02, z + 0.016}, {0.113 * G * belly, by - 0.05, z}, {0.095 * G * belly, by - 0.13, z - 0.02}}, 0.0105, -0.0028); }
    f.crease({{0.05 * G, by + 0.062, cz + 0.02}, {0.09 * G, by + 0.01, cz + 0.045}, {0.088 * G, by - 0.07, cz + 0.035}}, 0.013, 0.005);
    const V3 &e = nk[1], &u = nk[min(3, int(N) - 1)];
    f.crease({{r0 * 0.75, e[1] - r0 * 0.4, e[2] + r0 * 0.7}, {r1 * 0.9, lerp(e[1], u[1], 0.6) - r1 * 0.55, lerp(e[2], u[2], 0.6) + r1 * 0.6}, H(0.03, -0.055, -0.004)}, 0.011, 0.0045);
  });

  // the legs: a drumstick of a thigh, a dry shank, and three toes
  const double t2 = lerp(0.7, 1, w);
  const V3 out{1, 0, 0};
  f.both([&] {
    const V3 hp = k.j("LeftThigh"), kn = k.j("LeftShin"), ho = k.j("LeftFoot"), bt = k.j("LeftToe");
    f.limb("hind", 0.05, [&] {
      f.tube({.part = "thigh", .bones = {"Hips", "LeftThigh", "LeftShin"}, .keys = {
        {{hp[0] * 0.72, hp[1] + 0.035, hp[2] - 0.008}, {0.054 * g, 0.094 * g}},
        {mix3(hp, kn, 0.28, 0, -0.012), {0.066 * g, 0.112 * g}},
        {mix3(hp, kn, 0.68, 0, -0.012), {0.06 * g, 0.086 * g}},
        {{kn[0], kn[1] + 0.004, kn[2] - 0.006}, {0.043 * t2, 0.056 * t2, 0.052 * t2}},
      }, .k = 0.02, .side = out});
      f.tube({.part = "shin", .bones = {"LeftThigh", "LeftShin", "LeftFoot"}, .keys = {
        {{kn[0], kn[1] - 0.002, kn[2] - 0.008}, {0.042 * t2, 0.052 * t2}},
        {mix3(kn, ho, 0.3, 0, -0.012), {0.042 * t2, 0.056 * t2}},
        {mix3(kn, ho, 0.68, 0, -0.003), {0.031 * t2, 0.038 * t2}},
        {ho, {0.0285 * t2, 0.034 * t2}},
      }, .k = 0.018, .side = out});
      f.tube({.part = "foot", .bones = {"LeftShin", "LeftFoot", "LeftToe"}, .keys = {
        {{ho[0], ho[1] + 0.003, ho[2] - 0.003}, {0.0285 * t2, 0.035 * t2}},
        {mix3(ho, bt, 0.45), {0.027 * t2, 0.0295 * t2}},
        {{bt[0], bt[1] + 0.012, bt[2] - 0.004}, {0.029 * t2, 0.026 * t2}},
        {{bt[0], 0.024 * t2, bt[2] + 0.012}, {0.032 * t2, 0.023 * t2}},
      }, .k = 0.014, .side = out});
      // the heel's knob and its tendon, the hind toe
      f.ball({.part = "foot", .bone = "LeftFoot", .at = {ho[0], ho[1] + 0.004, ho[2] - 0.018 * t2}, .r = {0.014 * t2, 0.022 * t2, 0.015 * t2}, .k = 0.014, .turn = {20, 0, 0}});
      const bool up = k.opt("claw") == "sickle";
      toes(k, f, bt, "LeftToe", up ? twoOf(b.toes) : b.toes);
      if (up) { const Three v = sickle(b); const double r = b.toes[2].r; f.tube({.part = "toe", .bones = {"LeftToe", "LeftToeIn"}, .keys = {{v[0], r * 1.1}, {v[1], r * 1}, {v[2], r * 1.12}}, .k = 0.008}); }
      f.tube({.part = "toe", .bones = {"LeftToe"}, .keys = {{{bt[0] - 0.012, 0.045, bt[2] - 0.024}, 0.0105 * t2}, {{bt[0] - 0.024, 0.024, bt[2] - 0.045}, 0.0095 * t2}}, .k = 0.006});
    });
    f.crease({{hp[0] * 1.2, hp[1] + 0.06, hp[2] + 0.072 * g}, {hp[0] + 0.035 * g, hp[1] - 0.03, hp[2] + 0.092 * g}, {kn[0] + 0.03, kn[1] + 0.03, kn[2] + 0.03}}, 0.014, 0.0062);
    f.crease({{hp[0] * 1.1, hp[1] + 0.04, hp[2] - 0.09 * g}, {hp[0] + 0.03, hp[1] - 0.06, hp[2] - 0.075 * g}, {kn[0] + 0.02, kn[1] + 0.02, kn[2] - 0.06}}, 0.014, 0.005);
    f.crease({{kn[0] + 0.03, kn[1] - 0.02, kn[2] - 0.035}, {ho[0] + 0.02, lerp(kn[1], ho[1], 0.55), lerp(kn[2], ho[2], 0.55) - 0.018}, {ho[0] + 0.02, ho[1] + 0.03, ho[2] - 0.012}}, 0.009, 0.004);
    arm(k, b);
  });
  f.finer('y', -0.01, 0.05, 1.3);
  f.finer('z', H(0, 0, 0.05)[2], H(0, 0, b.skull.top.back().z + 0.02)[2], b.four ? 1.25 : 1.45);
}

constexpr double FIN = 0.048;
/** Horns, plates and spines: what stands on the skin. */
void horns(Kit& k, const Body& b) {
  const dinosaurs::Place& H = b.H;
  const List<Prof>& top = b.skull.top;
  const double hs = b.hs, c = k.b("crest");
  const Str kind = k.opt("crest");
  const Skin head = k.on("Head");
  if (kind == "horned") k.sides([&](int s) { k.spike("horn", {H(0.041 * s, 0.076, 0.064), H(0.056 * s, 0.076 + 0.036 * c, 0.068), H(0.076 * s, 0.078 + 0.066 * c, 0.09), H(0.084 * s, 0.078 + 0.078 * c, 0.09 + 0.032 * c)}, 0.0195 * hs, head, {.rings = 4, .deep = 0.12, .cols = 10}); });
  if (kind == "two") k.sides([&](int s) {
    static const List<V2> outline{{0.1, -0.004}, {0.086, 0.024}, {0.045, 0.052}, {-0.015, 0.07}, {-0.075, 0.066}, {-0.115, 0.04}, {-0.112, 0.0}};
    const Vec3 o = v3(H(0, 0, 0));
    plate(k, "crest", v3(H(0.02 * s, wide(top, 0.08).y + wide(top, 0.08).up * 0.82, 0.085)), v3(H(0.32 * s, 1, 0)).sub(o).normalize(), v3(H(0.05 * s, -0.12, 1)).sub(o).normalize(), mapped(outline, [&](const V2& e) { return V2{e[0] * hs, e[1] * hs * (0.3 + 0.7 * c)}; }), 0.0085 * hs, head);
  });
  if (kind == "dome") {
    // a crown of knobs round the back of the dome, and warts on the nose
    struct Knob { double x, y, z, r; };
    k.sides([&](int s) {
      for (const Knob& e : {Knob{0.03, 0.05, -0.036, 0.0125}, Knob{0.052, 0.046, -0.012, 0.013}, Knob{0.061, 0.042, 0.02, 0.0115}}) {
        const Vec3 a = v3(H(e.x * s, e.y, e.z)), d = v3(H(e.x * s * 1.1, e.y - 0.008, e.z - 0.03)).sub(v3(H(0, 0.03, 0.03))).normalize();
        k.spike("horn", {a, a.clone().addScaledVector(d, e.r * 1.5 * hs), a.clone().addScaledVector(d, e.r * 2.6 * hs)}, e.r * hs, head, {.tip = 0.25, .cols = 8, .steps = 4});
      }
    });
    for (int i = 0; i < 4; i++) { const double z = 0.115 + 0.018 * i; const Prof o = wide(top, z); k.spike("horn", {H(0, o.y + o.up * 0.85, z), H(0, o.y + o.up + 0.008, z), H(0, o.y + o.up + 0.0165, z - 0.003)}, 0.0075 * hs, head, {.tip = 0.3, .cols = 7, .steps = 3}); }
  }
  // a row of flat spines from the nape to the middle of the tail
  const double n = k.b("spines");
  if (n > 0.08 && k.b("sail") < 0.1) {
    const Backbone line = backbone(k);
    const Rec<double>& f = line.f;
    const double a = f["Tail7"], e = f["Head"] - 0.02;
    constexpr int count = 26;
    for (int i = 0; i <= count; i++) {
      const double v = lerp(a, e, double(i) / count);
      const Vec3 z = line.c(v), d = line.way(v);
      const auto q = onHide(k, z, d, 90, 1, true);
      if (!q) continue;
      const double big = n * lerp(0.013, 0.027, sin(PI * clamp(double(i) / count, 0.04, 0.96))) * (i % 2 ? 0.82 : 1.1);
      k.lock(q->p.clone().addScaledVector(q->n, -0.004), q->n.clone().addScaledVector(d, -0.75), {.len = big * 1.5, .wide = big * 0.62, .thick = 0.42, .droop = 0, .flat = d, .points = 3, .on = "spine", .belly = 0.05});
    }
    // and a second row of bosses down each side of the back
    if (n > 0.9) k.sides([&](int s) { for (int i = 0; i < 9; i++) { const double v = lerp(f["Tail2"], f["Neck2"], (i + 0.5) / 9); if (const auto o = onHide(k, line.c(v), line.way(v), 48 + 6 * (i % 2), s, true)) thorn(k, "horn", *o, 0.017 * n, 0.0085, 0.5, {.cols = 6, .tip = 0.2}); } });
  }
  if (k.b("sail") > 0.05) fin(k, "sail", {"Tail3", "Tail2", "Tail1", "Hips", "Loin", "Body", "Chest", "Neck1"}, [&](const Vec3& p) { return b.fin(b.L.behind(p.z)); }, {.thick = 0.0085, .gap = FIN, .from = b.L.at["Tail3"], .on = [&](const Vec3& p) { return b.L.behind(p.z); }});
}
/** Down on the body; and from `much` two thirds on, long feathers on the arms and at the end of the tail, and a crest. */
void feathers(Kit& k, const Body& b, double much) {
  const double hs = b.hs, w = lerp(0.7, 1, b.w), full = smoothstep(0.5, 0.8, much);
  const auto down = [](const ShagAt& p) {
    if (p.part == "neck") return p.round > -10 || p.s < 0.75 ? 0.95 : 0.4;
    if (p.part == "trunk") return p.n.y > -0.35 ? 0.9 : 0.25;
    if (p.part == "tail") return p.s < 0.8 ? 0.8 : 0;
    if (p.part == "thigh") return p.s < 0.75 && abs(p.n.x) > 0.35 ? 0.85 : 0;
    return p.part == "arm" && p.s < 0.4 ? 0.7 : 0;
  };
  k.shag(down, {.len = 0.045 * lerp(0.8, 1.15, much), .wide = 0.0135, .thick = 0.3, .points = 3, .belly = 0.55, .gap = 0.031, .rise = 0.2, .seed = 3, .vary = 0.35});
  if (full <= 0) return;
  const V3 el = k.j("LeftForearm"), wr = k.j("LeftHand"), ba = k.j("LeftPaw");
  const double A = pow(k.b("arms"), 0.6);
  struct Row { const char* on; int n; double len, wide, up; };
  k.sides([&](int s, const Str& side) {
    const auto m = [&](const V3& p) { return Vec3(p[0] * s, p[1], p[2]); };
    const Vec3 e = m(el), h = m(wr), f = m(ba), tip = f.clone().add(f.clone().sub(h).multiplyScalar(0.7));
    const Curve c = curve({e, h, f, tip});
    const auto skin = k.chain({side + "Forearm", side + "Hand", side + "Paw"});
    for (const Row& r : {Row{"quill", 11, 0.15, 0.0155, 0}, Row{"covert", 8, 0.074, 0.014, 0.005}})
      row(k, r.on, [&](double v) { return Vec3(c(v * 0.96).add(Vec3((0.007 + r.up) * s, 0.002, -0.004))); }, r.n, {.way = [&](double v) { return Vec3(lerp(0.34, 0.12, v) * s, lerp(-0.62, -0.34, v), lerp(-0.7, -1, v) * lerp(1, 0.9, v)); }, .len = [&](double v) { return r.len * full * A * lerp(0.62, 1.08, sin(PI * clamp(0.12 + 0.76 * v, 0, 1))) * lerp(0.8, 1.1, much); }, .wide = r.wide * lerp(0.8, 1, A), .flat = [&](double) { return Vec3(h.clone().sub(e).normalize()); }, .skin = [&](const Vec3& p, double) { return skin(p); }, .droop = 0.08, .thick = 0.14});
  });
  const List<Str>& tail = k.skel.roles.tail;
  const size_t tn = tail.size();
  const Vec3 n0 = v3(k.j(tail[tn - 4])), n1 = v3(k.j(tail[tn - 1])), end = n1.clone().multiplyScalar(2).sub(v3(k.j(tail[tn - 2])));
  const Curve tc = curve({n0, n1, end});
  const auto ts = k.chain(List<Str>(tail.end() - 5, tail.end()));
  k.sides([&](int s) {
    for (const Row& r : {Row{"quill", 12, 0.2, 0.0225, 0}, Row{"covert", 9, 0.095, 0.019, 0.007}}) {
      const double to = r.up ? 0.86 : 1;
      row(k, r.on, [&](double v) { return Vec3(tc(v * to).add(Vec3(0.004 * s, 0.003 + r.up, 0))); }, r.n, {.way = [&](double v) { return Vec3(lerp(0.95, 0.16, pow(v, 0.8)) * s, 0.03, -1); }, .len = [&](double v) { return r.len * full * w * lerp(0.62, 1.12, v); }, .wide = [&](double v) { return r.wide * lerp(0.8, 1.05, v) * w; }, .flat = [&](double v) { return Vec3(1, 0, lerp(0.95, 0.16, v) * s); }, .skin = [&](const Vec3& p, double) { return ts(p); }, .droop = 0.06, .thick = 0.12});
    }
  });
  // a crest that it raises, or would if it could
  for (int i = 0; i < 9; i++) {
    const double v = i / 8.0, z = lerp(0.068, -0.045, v), x = ((i % 3) - 1) * 0.012;
    const auto o = k.flesh.hit(b.H(x, 0, z), {0, 1, 0});
    if (o) k.lock(o->clone().addScaledVector(Vec3(0, -1, 0), 0.003), V3{x * 9, lerp(0.85, 0.5, v), -1}, {.len = 0.062 * hs * lerp(0.75, 1.25, sin(PI * (0.2 + 0.7 * v))) * full, .wide = 0.0125 * hs, .thick = 0.3, .droop = -0.12, .flat = {0, 1, 0.6}, .skin = k.on("Head"), .points = 4, .on = "quill2", .belly = 0.6});
  }
}

// ---- its coat ------------------------------------------------------------------------------------------------------------------------------------------
/** The sail: skin between tall spines, light at its edge, with an eye spot or bars as the pattern goes. */
void paintSail(Spot& p, const Rec<RGB>& c, const Traits& t, const Body& b) {
  const double over = b.L.on(p.x, p.y, p.z).over, s = b.L.behind(p.z + 0.12 * max(0, over - 0.08)), h = either(b.fin(s), 1), v = clamp((over - 0.08 * b.w) / h, 0, 1), rib = tri((s - b.L.at["Tail3"]) / FIN + 0.5), w = v + 0.1 * (noise(s, v * 0.2, 0, 0.06, t.seed) - 0.5);
  p.set(c["back"]).mix(c["sail"], edge(w, 0.2, 0.05)).mix(c["crest"], edge(w, 0.52, 0.04) * (1 - edge(w, 0.82, 0.04)) * (rib < 0.72 ? 1 : 0.35)).mix(c["mark"], edge(w, 0.88, 0.03));
  p.mix(c["ink"], 0.3 * edge(rib, 0.8, 0.1)).tone(0.9 + 0.16 * noise(p.x, p.y, p.z, 0.05, 4));
}
void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Body& b = chart(t, [](const Traits& u) { return Body(bodyOf(skeleton(u))); });
  const bool feathered = t.body["feathers"] > 0.3;
  const std::string_view part = p.part;
  if (p.on == "sail") return paintSail(p, c, t, b);
  if (p.on == "quill") { const double v = tri(p.z / 0.036 + 0.5 * p.y / 0.036); p.set(c["quill"]).mix(c["vane"], v > 0.62 ? 0.9 : 0).tone(0.94 + 0.12 * noise(p.x, p.y, p.z, 0.02, 3)); return; }
  if (p.on == "quill2") return void(p.set(c["crest"]));
  if (p.on == "covert") return void(p.set(c["vane"]).mix(c["quill"], 0.25));
  if (p.on == "spine") return void(p.set(c["mark"]).mix(c["crest"], 0.75 * (t.pattern == "plain" ? 0 : 1)));
  if (p.on == "crest" || p.on == "crestRim") {
    const V3 h = b.H(0, 0.046, 0.075);
    const double v = hypot(p.y - h[1], p.z - h[2]) / b.hs;
    p.set(c["crest"]).mix(c["mark"], edge(v, 0.058, 0.004)).mix(c["rim"], edge(v, 0.053, 0.004) * (1 - edge(v, 0.058, 0.004))).mix(c["mark"], 0.55 * edge(tri(atan2(p.y - h[1], p.z - h[2]) * 2.2), 0.78, 0.08));
    return;
  }
  const bool head = p.on == "lid" || part == "head" || part == "jaw" || part == "brow" || part == "cheek" || part == "crest" || part == "dome" || part == "shelf", leg = part == "thigh" || part == "shin" || part == "foot" || part == "toe" || part == "arm" || part == "finger";
  if (head) return face(p, c, b, {.band = t.options["mask"] != "none", .beak = b.kind == "billed" ? 0.17 * t.body["snout"] : b.kind == "beaked" ? 0.088 : 0});
  const Scale scale = hide(p, c, b.L, t, {.size = leg ? 0.02 : 0.0235, .back = part == "neck" ? 50.0 : 56.0, .ink = feathered ? 0.4 : 1}, {}, leg);
  if (part == "thigh") {
    const double g = smoothstep(0.55, 0.05, p.s);
    if (g > 0 && t.pattern != "plain") {
      const double f = fieldOf(t.pattern)(scale.s, scale.round + 26, p.side, t.seed);
      if (f > -0.16 && p.side * p.nx > 0.1) p.mix(f > 0 ? c["mark"] : c["rim"], edge(g, 0.3, 0.1));
    }
  }
  if (part == "shin" || part == "thigh") legBars(p, scale, c, t, 0.075, 0.12, b.ball[1] + 0.3 * t.body["legs"]);
  if (part == "foot" || part == "toe") {
    p.set(c["foot"]).tone(0.93 + 0.1 * scale.id);
    if (p.nz > -0.2 && p.ny > -0.4) shingles(p, c, part == "toe" ? p.along : p.y, 0.0145);
    if (p.y < 0.008) p.mix(c["ink"], 0.4);
  }
  if (part == "finger") p.mix(c["foot"], 0.8);
}

// ---- what is not skin ------------------------------------------------------------------------------------------------------------------------------
void parts(Kit& k) {
  const Body& b = bodyOf(k.skel);
  const V3 chest = k.j("Chest");
  // (a girth goes round behind the arms)
  k.anchor("girth", {.bone = "Body", .at = {0, chest[1] - 0.03, chest[2] - (b.four ? 0.03 : 0.005)}, .r = 0.12 * b.w});
  skullParts(k, b, {.round = k.opt("pupil") == "round", .teeth = k.b("teeth")});
  // claws
  const bool up = k.opt("claw") == "sickle", hook = k.opt("hand") == "hook";
  const double big = k.b("claws"), f = b.toes[0].r / 0.0215;
  claws(k, "Toe", b.ball, up ? twoOf(b.toes) : b.toes, 0.036 * f * big);
  if (up) {
    const V3 e = sickle(b)[2];
    const double l = 0.062 * f * big;
    k.sides([&](int s, const Str& side) { k.spike("claw", {{e[0] * s, e[1] - 0.002, e[2]}, {(e[0] - 0.002) * s, e[1] + l * 0.28, e[2] + l * 0.42}, {(e[0] - 0.002) * s, e[1] - l * 0.02, e[2] + l * 0.95}, {(e[0] - 0.002) * s, e[1] - l * 0.42, e[2] + l * 1.08}}, 0.0105 * f, k.on(side + "ToeIn"), {.tip = 0.05, .cols = 7, .flat = 0.6, .steps = 8}); });
  }
  k.sides([&](int s, const Str& side) {
    const V3 ba = k.j("LeftPaw"), wr = k.j("LeftHand");
    const Skin skin = k.on(side + "Paw");
    if (b.four) { for (double a : {-24, 4, 32}) k.bead("claw", {(ba[0] + sin(a * D) * 0.032) * s, 0.012, ba[2] + 0.004 + cos(a * D) * 0.041}, {0.0095, 0.0095, 0.0115}, skin, {.rows = 6, .cols = 9, .turn = {0, a * s, 0}}); return; }
    for (size_t i = 0; i < b.fingers.size(); i++) {
      const Toe& g = b.fingers[i];
      const Three q = finger(ba, wr, g);
      const bool hooked = i == 0 && hook;
      const Vec3 a(q[2][0] * s, q[2][1], q[2][2]), d = a.clone().sub(Vec3(q[1][0] * s, q[1][1], q[1][2])).normalize();
      const double l = g.r * (hooked ? 6.6 : 3.4) * big;
      const Vec3 dn = Vec3(0, -1, -0.35).addScaledVector(d, 0.35).normalize();
      k.spike("claw", {a.clone().addScaledVector(d, -g.r * 0.3), a.clone().addScaledVector(d, l * 0.5), a.clone().addScaledVector(d, l * 0.72).addScaledVector(dn, l * 0.42)}, g.r * 0.78 * (hooked ? 1.5 : 1), skin, {.cols = 7, .steps = 6});
    }
    const double bx = b.ball[0], bz = b.ball[2], t2 = lerp(0.7, 1, b.w);
    k.spike("claw", {{(bx - 0.023) * s, 0.024, bz - 0.044}, {(bx - 0.029) * s, 0.021, bz - 0.058}, {(bx - 0.033) * s, 0.01, bz - 0.066}}, 0.007 * t2, k.on(side + "Toe"), {.cols = 6, .steps = 4});
  });
  horns(k, b);
  eggShell(k);
  if (k.b("feathers") > 0.3) feathers(k, b, k.b("feathers"));
}

// ---- how it moves ------------------------------------------------------------------------------------------------------------------------------------
const Body& B(const APose& p) { return bodyOf(p.skel); }
bool legged(const APose& p) { return B(p).four; }
/** 0 for a heavy one, 1 for one that goes about as a bird does, in darts and stops. */
double quick(const APose& p) { return smoothstep(1, 0.62, B(p).w); }
struct Arms { double swing = 0, out = 0, elbow = 0, hand = 0, turn = 0; };
/** The arms, degrees: `swing` forward from the shoulder, `out` to the side, `elbow` and `hand` folded up; of one side (1 its left, -1 its right) or of both. One that stands on them has none to spare. */
void arms(APose& p, const Arms& o, int side = 0) {
  if (legged(p)) return;
  for (int g : {1, -1}) if (!side || g == side) { const Str s = g > 0 ? "Left" : "Right"; p.turn(s + "UpperArm", -o.swing, o.turn * g, o.out * g).turn(s + "Forearm", -o.elbow).turn(s + "Hand", -o.hand); }
}
/** The forelegs of one that walks on four, off the ground and folded to its chest, `k` of the way. */
void tuck(APose& p, double k, double swing = 0) { if (legged(p) && k > 0) p.leg("F", {.free = k, .joints = {18 + swing, 62, -34, -26}}); }
/** The toes: they stay on the ground as the heel comes up, and close as the foot is lifted. The one with the sickle is held up. */
void feet(APose& p) {
  const Body& b = B(p);
  for (const LegDef& l : p.skel.legs) if (l.kind == "hind") {
    LegPose& g = p.legs[l.id];
    // (a foot that is hardly off the ground does not hang yet)
    if (g.free < 0.5 && g.up < 0.17) g.flat = max(g.flat, 1 - clamp(g.up / 0.17, 0, 1));
    const double air = max(1 - g.flat, g.free), x = air * (0.4 * g.curl + 14) - g.tip * g.flat * (1 - g.lay) * (1 - g.free);
    const Str s = l.side > 0 ? "Left" : "Right";
    for (const Toe& n : b.toes) if (!(n.name == "ToeIn" && b.sickle)) p.turn(s + n.name, x);
  }
  roll(p, b.toe * 0.5, "hind");
}
/** How it carries itself, `run` of the way from standing to going flat out: head, spine and tail in one line. */
void carry(APose& p, const ClipContext& a, double run = 0) {
  p.neck({.up = orElse(a.manner.neck, 0.0) - 14 * run}).head({.up = 9 * run}).tail({.up = orElse(a.manner.tail, 0.0) + 3 * run});
}
/** Its weight over one leg (its left over 0): the hips go over, the tail stays behind, the feet where they are. */
void over(APose& p, double side) {
  p.x += 0.13 * side;
  p.roll -= 3 * side;
  p.neck({.tilt = -2 * side});
  p.tail({.sweep = -10 * side});
}
struct Pace { double much = 1; double turn = 0; };
/** A way of going on two legs: the weight from one foot over the other, the tail against the hips, and the head still over it all. */
void pace(APose& p, double u, const Gait& g, const Pace& o = {}) {
  const double much = o.much, s = sin(TAU * (u + 0.02)) * much, c = cos(TAU * u) * much, roll0 = p.roll, x0 = p.x;
  stride(p, g, u, {.much = much, .turn = o.turn});
  // the hips are taken round by the leg that comes forward, and what is ahead of them goes the other way
  const double bends = orElse(g.bend, 0.0), bend = bends * c;
  p.neck({.left = -0.75 * bend - 26 * (p.x - x0), .tilt = (p.roll - roll0) * 0.8});
  p.tail({.sweep = 1.5 * bend, .wave = 0.9 * bends * much, .at = u + 0.15, .turns = 0.45});
  p.level(0.9);
  // it leans into every step a little before the foot is down
  p.neck({.up = -2.2 * cos(TAU * 2 * (u - 0.08)) * much}).head({.up = 1.6 * cos(TAU * 2 * (u - 0.05)) * much});
  arms(p, {.swing = 5 * s, .elbow = 4 * cos(TAU * 2 * u) * much}, 1);
  arms(p, {.swing = -5 * s, .elbow = 4 * cos(TAU * 2 * u) * much}, -1);
}
/** How much lower a body that lies is than its pose has it: its belly is on the ground, or its heels under it. */
double belly(const APose& p) { return p.skel.at[0].y + p.y * legOf(p.skel) - 0.187 * lerp(0.2, 1, B(p).w); }
double under(const APose& p) { return belly(p) + (0.02 - B(p).perch) * clamp(p.lie, 0, 1) * legOf(p.skel); }
/** Its tail let down, and the chin of one that sits on its heels lower than its belly is (the solver lays down whatever is lowest). */
void settled(APose& p) {
  const Body& b = B(p);
  drape(p, clamp(p.lie, 0, 1), under(p), [&](double f) { return 0.07 * b.slim * (1 - f) + 0.034; });
  if (b.perch > 0) p.sink += max(0, belly(p) - point(p, "Head", p.skel.kept.find<Mouth>()->at).y + 0.045 * b.hs - 0.042) / legOf(p.skel);
}
/** Down on its haunches, `k` of the way, with the shank laid on the ground and the trunk `up` degrees. */
void squat(APose& p, double k, double up) {
  const double d = clamp(k, 0, 1);
  tilt(p, up * k);
  p.lie = d;
  // (long shanks under a slight body: it sits on its heels and not on the ground, or its knees would stand over its back)
  p.sink = (0.02 - B(p).perch) * d;
  p.leg("H", {.out = 0.08 * k, .ahead = 0.2 * k, .lay = d, .splay = 22 * k, .toe = 8 * k});
  if (legged(p)) p.leg("F", up > 12 ? LegSet{.ahead = -0.16 * k} : LegSet{.out = 0.05 * k, .ahead = 0.4 * k, .lay = d});
  arms(p, {.swing = 8 * k, .elbow = 12 * k});
}
/** The mouth brought down to `y` leg lengths over the ground, `k` of the way: knees, hips and neck each do some of it, and the tail goes up behind. */
void stoop(APose& p, double k, double y, double left = 0, double pitch = 0) {
  if (k <= 0) return;
  seek(p, k, y + (B(p).kind == "long" ? 0.12 : B(p).eyes > 1.2 ? 0.04 : 0), [&](double v) {
    p.y -= 0.2 * v;
    p.z -= 0.05 * v;
    tilt(p, -36 * v);
    p.neck({.up = -62 * v, .left = left});
    p.head({.up = (2 + pitch) * v, .left = left * 0.3});
  });
  p.tail({.up = -12 * k});
  arms(p, {.swing = 16 * k, .elbow = 10 * k});
}
/** What two legs do one way and four another: `name` is the plan's own clip, for one that stands on four. */
ClipFn orOnFour(const char* name, ClipFn fn) {
  return [four = QUADRUPED()[name].fn, fn = std::move(fn)](APose& p, double t, double u, const ClipContext& a) {
    if (!legged(p)) return fn(p, t, u, a);
    p.y -= 0.05;
    four(p, t, u, a);
  };
}
bool toothless(const APose& p) { return !B(p).skull.teeth.n || B(p).kind == "domed"; }
void circle(APose& p, double u, const ClipContext& a, int way) {
  carry(p, a);
  pace(p, u, a.gaits["walk"], {.much = 0.5, .turn = double(way)});
  p.spine({.left = 12.0 * way});
  p.neck({.left = 20.0 * way}).head({.left = 12.0 * way});
  p.tail({.sweep = -26.0 * way});
}
void asleep(APose& p, double k) {
  // (the chin on the ground, or as near to it as the neck comes)
  const Body& b = B(p);
  seek(p, k, (0.02 + 0.045 * b.hs + under(p)) / legOf(p.skel), [&](double v) {
    p.neck({.up = -(92 + 170 * b.perch) * v, .left = 34 * v});
    p.head({.up = (62 + 130 * b.perch) * v, .left = 12 * v, .tilt = 7 * v});
  });
  p.tail({.sweep = 30 + 60 * k});
}
/** On its side, `k` of the way over; the neck and the tail let go after it by `limp`. */
void fallen(APose& p, double k, double limp) {
  down(p, k);
  p.neck({.up = -10 * limp, .left = 16 * limp}).head({.up = -12 * limp, .left = 8 * limp});
  p.tail({.up = -4 * limp, .sweep = 12 * limp});
  arms(p, {.swing = 14 * k, .out = -6 * k, .elbow = 12 * k});
}
// ---- its voices ----
/** The breath drawn with the head back, and let go from the hips with the head low and ahead. */
void roar(APose& p, double t) {
  const double w = hold(t, 0.05, 0.55, 0.65, 0.95), s = hold(t, 0.68, 0.95, 1.8, 2.45), jit = wave(t * 10) * hold(t, 0.85, 1, 1.7, 2);
  p.z += -0.08 * w + 0.14 * s;
  p.y += 0.02 * w - 0.13 * s;
  tilt(p, 13 * w - 11 * s + 0.5 * jit);
  p.neck({.up = 16 * w - 15 * s, .left = 8 * s * wave((t - 0.9) * 0.9)}).head({.up = -10 * w + 25 * s + 0.8 * jit, .left = 6 * s * wave((t - 0.95) * 0.9), .tilt = 4 * jit * 0.4});
  p.jaw(8 * w + 54 * hold(t, 0.72, 0.95, 1.7, 2.1) + 1.6 * jit);
  p.turn("Tongue", 7 * jit * 0.6 - 5 * s).turn("Tongue2", -9 * s);
  p.tail({.up = 9 * s - 6 * w, .curl = 8 * s, .wave = 4 * s, .at = t * 1.4});
  arms(p, {.swing = 22 * s - 10 * w, .out = 22 * s, .elbow = 16 * w - 6 * s, .hand = -22 * s + 4 * jit});
  p.blink(0.35 * s);
}
/** Three sharp barks, each from the hips. */
void bark(APose& p, double t) {
  const double k = hold(t, 0.1, 0.5, 2, 2.5), y = max(hold(t, 0.62, 0.74, 0.84, 1.04), hold(t, 1.08, 1.2, 1.3, 1.5), hold(t, 1.54, 1.66, 1.86, 2.1));
  tilt(p, 10 * k - 5 * y);
  p.y -= 0.05 * y;
  p.neck({.up = 8 * k - 9 * y, .left = 10 * wave(t * 0.4) * k}).head({.up = 16 * y - 7 * k});
  p.jaw(40 * y + 4 * k);
  p.tail({.up = 7 * k, .curl = 14 * y});
  arms(p, {.swing = 10 * k, .out = 18 * y, .elbow = 20 * k - 16 * y});
}
/** The neck bowed, the chin down, and a drum in the throat. */
void boom(APose& p, double t) {
  const double k = hold(t, 0.1, 0.55, 2, 2.5), y = max(hold(t, 0.62, 0.8, 1, 1.25), hold(t, 1.35, 1.52, 1.75, 2.05));
  tilt(p, 8 * k + 4 * y);
  p.neck({.up = 6 * k}).head({.up = -26 * k - 8 * y});
  // (its throat swells with it)
  const List<Str>& n = p.skel.roles.neck;
  const double s = 1 + 0.2 * y;
  p.scales.set(n[1], {s, s, 1});
  p.scales.set(n[2], {1 / s, 1 / s, 1});
  p.jaw(3 + 4 * y);
  p.tail({.up = 9 * y, .sweep = 8 * wave(t * 0.7) * k});
  arms(p, {.out = 12 * y, .elbow = 16 * k});
  p.blink(0.6 * k);
}
/** One long note through the pipe on its head. */
void honk(APose& p, double t) {
  const double w = hold(t, 0.05, 0.55, 0.65, 0.9), k = hold(t, 0.62, 0.95, 1.9, 2.5), jit = wave(t * 8) * k;
  p.neck({.up = -9 * w + 20 * k}).head({.up = -8 * w + 6 * k + 0.7 * jit});
  p.up += -2 * w + 5 * k;
  p.jaw(10 * w + 21 * k);
  p.scales.set(p.skel.roles.neck[2], {1 + 0.05 * k, 1, 1});
  p.tail({.up = 7 * k, .wave = 3 * k, .at = t});
  p.blink(0.7 * k);
}
/** A small one that wants something: up on its toes at every peep. */
void peep(APose& p, double t) {
  const double k = hold(t, 0.05, 0.4, 2.1, 2.5), y = max(hold(t, 0.6, 0.7, 0.86, 1), hold(t, 1.02, 1.12, 1.28, 1.42), hold(t, 1.44, 1.54, 1.9, 2.1));
  tilt(p, 12 * k + 4 * y);
  p.y += 0.06 * y;
  p.leg("H", {.tip = 20 * y});
  p.neck({.up = 8 * k + 5 * y, .left = 9 * wave(t * 0.9) * k}).head({.up = 8 * y});
  p.jaw(34 * y + 3 * k);
  p.tail({.up = 7 * k, .sweep = 20 * wave(t * 1.4) * k});
  arms(p, {.swing = 12 * k, .out = 40 * y + 8 * k, .elbow = 10 * k});
}
void voice(APose& p, double t) {
  const Body& b = B(p);
  const Str& o = b.kind;
  return b.eyes > 1.2 ? peep(p, t) : o == "billed" ? honk(p, t) : o == "beaked" || o == "domed" ? boom(p, t) : o == "slim" ? bark(p, t) : roar(p, t);
}

Named<AnimalClip> own() {
  struct Of { const char* leg; double at; };
  return {
      {"Idle", clip("Stand", "stand", 6, true, orOnFour("Idle", [](APose& p, double t, double u, const ClipContext& a) {
         const double q = quick(p), s = wave(u), dart = keys(t, {{0, 0}, {1.1, 0}, {1.22, 1}, {2.3, 1}, {2.42, -0.6}, {3.9, -0.6}, {4.02, 0.3}, {5.2, 0.3}, {5.34, 0}, {6, 0}});
         carry(p, a);
         over(p, 0.85 * s);
         p.breathe(u * 2, 1.1);
         p.neck({.up = 2 * wave(u + 0.2), .left = lerp(8 * wave(u + 0.1), 15 * dart, q)}).head({.left = lerp(7 * wave(u + 0.05), 12 * dart, q), .tilt = 9 * q * dart + 2 * wave(u * 2)});
         p.tail({.curl = 5 * wave(u + 0.4), .sweep = 16 * wave(u - 0.12), .wave = 3, .at = u * 2});
         // the hands open and close; the one with the sickle taps it
         arms(p, {.elbow = 9 * hold(t, 2.1, 2.3, 2.5, 2.8) + 3 * wave(u * 2), .hand = -14 * hold(t, 2.2, 2.35, 2.5, 2.75)});
         if (B(p).sickle) p.turn("LeftToeIn", 24 * (hold(t, 3, 3.08, 3.1, 3.2) + hold(t, 3.3, 3.38, 3.4, 3.5)));
         p.jaw(3 * hold(t, 4.2, 4.5, 5, 5.5));
         p.blink(blinks(t, 0.9, 2.36, 3.1, 5.2));
       }))},
      {"LookAround", clip("Look about", "stand", 7, true, orOnFour("LookAround", [](APose& p, double t, double u, const ClipContext& a) {
         carry(p, a);
         const double l = keys(t, {{0, 0}, {0.6, 0}, {1.4, 46}, {2.8, 40}, {3.7, -32}, {5, -48}, {6, 0}, {7, 0}}), up = keys(t, {{0, 0}, {1.3, 9}, {3.2, -3}, {4.8, 11}, {7, 0}});
         over(p, -l / 60);
         swivel(p, l * 0.2);
         p.neck({.up = up * 0.8, .left = l * 0.55}).head({.up = up * 0.4, .left = l * 0.4, .tilt = l * 0.14});
         p.tail({.sweep = l * 0.55, .wave = 3, .at = u * 2});
         p.look(l * 0.25 * hold(t, 0.7, 1, 1.5, 2));
         p.breathe(u * 3, 0.8);
         p.blink(blinks(t, 1.05, 3.2, 5.6));
       }))},
      {"Alert", clip("Prick up", "stand", 4, true, orOnFour("Alert", [](APose& p, double t, double u, const ClipContext& a) {
         carry(p, a);
         tilt(p, 9);
         p.y += 0.03;
         const double d = keys(t, {{0, 0}, {1.3, 0}, {1.42, 1}, {2.5, 1}, {2.62, 0}, {4, 0}});
         p.neck({.up = 10, .left = 12 * d}).head({.up = -14, .left = 16 * d, .tilt = 12 * d * quick(p)});
         p.tail({.up = 4, .sweep = 8 * d, .wave = 1.5, .at = u * 2});
         arms(p, {.swing = 10, .elbow = 14});
         p.breathe(u * 4, 0.6);
         p.blink(blinks(t, 1.36, 3.2));
       }))},

      {"Walk", clip("Walk", "move", "walk", true, orOnFour("Walk", [](APose& p, double, double u, const ClipContext& a) { carry(p, a, 0.15); pace(p, u, a.gaits["walk"]); }))},
      {"Trot", clip("Jog", "move", "trot", true, orOnFour("Trot", [](APose& p, double, double u, const ClipContext& a) { carry(p, a, 0.5); pace(p, u, a.gaits["trot"]); arms(p, {.elbow = 12}); }))},
      {"Run", clip("Run", "move", "gallop", true, [](APose& p, double, double u, const ClipContext& a) {
         carry(p, a, 1);
         pace(p, u, a.gaits["gallop"]);
         p.jaw(7 + 4 * wave(u * 2));
         arms(p, {.swing = -6, .elbow = 26, .hand = -10});
         if (legged(p)) { tilt(p, 9); p.neck({.up = 8}).head({.up = -14}); tuck(p, 1, 8 * wave(u)); }
         p.tail({.at = u * 2, .turns = 0.5, .dip = 2.5});
       })},
      {"WalkBack", clip("Walk backward", "move", "walk", true, orOnFour("WalkBack", [](APose& p, double, double u, const ClipContext& a) {
         carry(p, a);
         p.neck({.up = 6}).head({.up = -4});
         pace(p, 1 - u, a.gaits["walk"], {.much = 0.55});
       }), {.speed = -0.55})},
      {"TurnLeft", clip("Turn on the spot, left", "move", "walk", true, orOnFour("TurnLeft", [](APose& p, double, double u, const ClipContext& a) { circle(p, u, a, 1); }))},
      {"TurnRight", clip("Turn on the spot, right", "move", "walk", true, orOnFour("TurnRight", [](APose& p, double, double u, const ClipContext& a) { circle(p, u, a, -1); }))},
      {"Sneak", clip("Stalk", "move", "stalk", true, orOnFour("Sneak", [](APose& p, double, double u, const ClipContext& a) {
         // flat out and low, the head as still as if it hung on a line
         carry(p, a, 0.8);
         tilt(p, -7);
         p.neck({.up = -16}).head({.up = 12});
         pace(p, u, a.gaits["stalk"]);
         p.tail({.up = 6, .wave = 3, .at = u * 2, .turns = 0.7});
         arms(p, {.swing = 18, .out = 8, .elbow = 18, .hand = -14});
         p.look(6 * wave(u));
       }))},
      {"Jump", clip("Jump", "move", 1.15, false, [](APose& p, double t, double, const ClipContext& a) {
         const double run = ramp(t, 0.2, 0.45) * (1 - ramp(t, 0.85, 1.1)), crouch = hold(t, 0, 0.26, 0.3, 0.42), air = hold(t, 0.36, 0.46, 0.74, 0.84), land = hold(t, 0.78, 0.9, 0.96, 1.15), v = clamp((t - 0.4) / 0.42, 0, 1), up = min(0.55, rise(a, 0.42)) * 4 * v * (1 - v);
         carry(p, a, run);
         p.y += -0.27 * crouch + up - 0.22 * land;
         tilt(p, -12 * crouch + 10 * hold(t, 0.34, 0.48, 0.56, 0.74) - 12 * land);
         p.leg("H", {.up = up + 0.12 * hold(t, 0.44, 0.6, 0.66, 0.84), .ahead = keys(t, {{0, 0}, {0.26, 0.02}, {0.44, -0.26}, {0.64, 0.12}, {0.84, 0.16}, {1.15, 0}}), .flat = 1 - air, .tip = 40 * hold(t, 0.3, 0.41, 0.41, 0.5), .curl = 60 * air});
         p.level(0.85);
         p.neck({.up = 7 * land});
         p.tail({.up = 3 * crouch - 6 * hold(t, 0.4, 0.55, 0.6, 0.8) + 3 * land, .curl = 10 * hold(t, 0.45, 0.6, 0.8, 1.05)});
         arms(p, {.swing = 26 * air - 12 * crouch, .out = 22 * air, .elbow = 14 * crouch});
         tuck(p, hold(t, 0.28, 0.42, 0.7, 0.86));
       }, {.marks = {{"leap", 0.4}, {"land", 0.82}}})},
      {"Swim", clip("Swim", "water", 0.9, true, [](APose& p, double, double u, const ClipContext& a) {
         p.through = true;
         p.draft = waterline(p.skel, a.L, 2.2);  // the back is hardly lower than the neck's root: higher in the water, or the hips are awash
         carry(p, a, 0.3);
         p.up += 6;
         p.y += 0.02 * wave(u * 2);
         p.neck({.up = 14}).level(0.95);
         for (const Of& e : {Of{"HL", 0}, Of{"HR", 0.5}}) p.leg(e.leg, {.up = 0.26 + 0.14 * wave(u + e.at + 0.25), .ahead = -0.16 + 0.32 * wave(u + e.at), .flat = 0, .curl = 30 + 26 * wave(u + e.at)});
         // it is the tail that pushes
         p.tail({.up = -3, .wave = 13, .at = u, .turns = 0.9});
         p.spine({.left = 5 * wave(u + 0.2)});
         p.neck({.left = -5 * wave(u + 0.2)});
         arms(p, {.swing = -16 + 5 * wave(u), .elbow = -8});
         if (legged(p)) for (const Of& e : {Of{"FL", 0.5}, Of{"FR", 0}}) p.leg(e.leg, {.up = 0.24 + 0.1 * wave(u + e.at + 0.25), .ahead = 0.12 + 0.24 * wave(u + e.at), .flat = 0, .curl = 30, .flex = 40});
       }, {.speed = 1})},

      {"SitDown", clip("Sit down on its haunches", "rest", 1.1, false, [](APose& p, double t, double, const ClipContext& a) { carry(p, a); squat(p, keys(t, {{0, 0}, {0.8, 1.02}, {1.1, 1}}), 22); p.level(0.7 * ramp(t, 0, 0.8)); }, {.into = "Sit"})},
      {"Sit", clip("Sit on its haunches", "rest", 5, true, [](APose& p, double t, double u, const ClipContext& a) {
         carry(p, a);
         squat(p, 1, 22);
         p.level(0.7);
         p.breathe(u * 2);
         p.neck({.left = 11 * wave(u)}).head({.left = 9 * wave(u), .tilt = 5 * wave(u + 0.3)});
         p.tail({.sweep = 22 + 8 * wave(u - 0.1), .wave = 3, .at = u});
         arms(p, {.hand = -12 * hold(t, 2.6, 2.8, 3, 3.3)});
         p.blink(blinks(t, 0.8, 2.6, 4.1));
       })},
      {"StandUp", clip("Stand up from sitting", "rest", 0.9, false, [](APose& p, double t, double, const ClipContext& a) {
         const double k = keys(t, {{0, 1}, {0.7, -0.02}, {0.9, 0}});
         carry(p, a);
         squat(p, k, 22);
         p.level(0.7 * clamp(k, 0, 1));
         tilt(p, -9 * hold(t, 0.05, 0.3, 0.4, 0.75));
         p.tail({.sweep = 22 * clamp(k, 0, 1)});
       }, {.into = "Idle"})},
      {"LieDown", clip("Lie down", "rest", 1.8, false, [](APose& p, double t, double, const ClipContext& a) {
         carry(p, a);
         squat(p, keys(t, {{0, 0}, {1.3, 1.02}, {1.8, 1}}), 3);
         tilt(p, 13 * hold(t, 0.3, 0.9, 1, 1.6));
         p.level(0.7);
         p.tail({.sweep = 30 * ramp(t, 0.5, 1.7)});
       }, {.into = "Lie"})},
      {"Lie", clip("Lie", "rest", 6, true, [](APose& p, double t, double u, const ClipContext& a) {
         carry(p, a);
         squat(p, 1, 3);
         p.level(0.7);
         p.breathe(u * 2, 1.2);
         p.neck({.up = 3 * wave(u + 0.3), .left = 12 * wave(u)}).head({.left = 9 * wave(u), .tilt = 4 * wave(u + 0.2)});
         p.tail({.sweep = 30 + 6 * wave(u - 0.2), .wave = 3, .at = u});
         p.blink(blinks(t, 0.7, 2.9, 4.8));
       })},
      {"FallAsleep", clip("Fall asleep", "rest", 2.6, false, [](APose& p, double t, double, const ClipContext& a) {
         const double k = keys(t, {{0, 0}, {0.7, 0.35}, {1.1, 0.2}, {2.2, 1}});
         carry(p, a);
         squat(p, 1, 3);
         p.level(0.7 * (1 - k));
         asleep(p, k);
         p.blink(keys(t, {{0, 0}, {0.6, 0.7}, {1, 0.3}, {1.8, 1}}));
       }, {.into = "Sleep"})},
      {"Sleep", clip("Sleep", "rest", 5, true, [](APose& p, double t, double u, const ClipContext& a) {
         carry(p, a);
         squat(p, 1, 3);
         asleep(p, 1);
         p.breathe(u, 2);
         p.jaw(2 + 1.5 * wave(u));
         arms(p, {.hand = 12 * hold(t, 3, 3.05, 3.1, 3.25)}, 1);
         p.blink(1);
       })},
      {"GetUp", clip("Get up", "rest", 1.5, false, [](APose& p, double t, double, const ClipContext& a) {
         const double k = 1 - ramp(t, 0.15, 1.2);
         carry(p, a);
         squat(p, k, 3);
         tilt(p, 10 * hold(t, 0.05, 0.4, 0.45, 0.9) - 8 * hold(t, 0.6, 0.9, 1, 1.4));
         p.level(0.7);
         p.tail({.sweep = 30 * k});
       }, {.into = "Idle"})},

      {"EatStart", clip("Head down to eat", "eat", 0.9, false, orOnFour("EatStart", [](APose& p, double t, double, const ClipContext& a) { carry(p, a); stoop(p, ramp(t, 0, 0.9), 0.08); p.jaw(16 * hold(t, 0.4, 0.8, 0.85, 1.2)); }), {.into = "Eat"})},
      {"Eat", clip("Eat off the ground", "eat", 4, true, orOnFour("Eat", [](APose& p, double t, double u, const ClipContext& a) {
         carry(p, a);
         p.breathe(u * 2, 0.5);
         if (toothless(p)) {
           // it picks: down, up, a look, down
           const double k = 0.62 + 0.38 * max(hold(t, 0, 0.12, 0.2, 0.4), hold(t, 0.7, 0.86, 0.94, 1.14), hold(t, 2.4, 2.56, 2.64, 2.84), hold(t, 3.86, 4, 4.1, 4.2));
           stoop(p, t < 0.1 || t > 3.9 ? 1 : k, 0.06, 10 * wave(u));
           p.jaw(9 * abs(wave(t * 2.5)));
           p.head({.left = 10 * hold(t, 1.3, 1.45, 2, 2.2), .tilt = 14 * hold(t, 1.3, 1.45, 2, 2.2)});
         } else {
           // it tears: pulls, shakes the piece off, throws it back and swallows
           const double pull = hold(t, 0.9, 1.35, 1.6, 1.8), up = hold(t, 1.5, 2.1, 3, 3.8), shake = hold(t, 1.0, 1.2, 1.6, 1.85) * wave(t * 4);
           stoop(p, 1 - 0.55 * up - 0.1 * pull, 0.08, 6 * wave(u * 2) * (1 - up));
           p.neck({.left = 9 * shake}).head({.up = 26 * hold(t, 2, 2.3, 2.7, 3.3) + 10 * pull, .tilt = 16 * shake});
           p.tail({.sweep = -14 * shake});
           p.jaw(max(20 * hold(t, 0.2, 0.42, 0.5, 0.62), 22 * hold(t, 2.05, 2.2, 2.25, 2.4), 16 * hold(t, 2.5, 2.62, 2.66, 2.8), 18 * hold(t, 3.4, 3.7, 3.8, 4.0)) + 3);
           over(p, 0.5 * pull);
         }
         p.blink(blinks(t, 0.6, 2.5));
       }))},
      {"EatEnd", clip("Head up again", "eat", 0.9, false, orOnFour("EatEnd", [](APose& p, double t, double, const ClipContext& a) { carry(p, a); stoop(p, 1 - ramp(t, 0, 0.9), 0.08); p.jaw(3 * (1 - t / 0.9) + 9 * abs(wave(t * 2.2)) * (1 - ramp(t, 0.6, 0.9))); }), {.into = "Idle"})},
      {"Drink", clip("Drink", "eat", 3, true, orOnFour("Drink", [](APose& p, double t, double u, const ClipContext& a) {
         // a mouthful, and the head up to let it run down
         carry(p, a);
         const double up = hold(t, 1.3, 1.75, 2.2, 2.75);
         stoop(p, 1 - 0.5 * up, 0.03);
         p.head({.up = 38 * up});
         p.jaw(8 + 4 * wave(t * 4) * (1 - up) - 3 * up);
         p.breathe(u * 2, 0.6);
         p.tail({.sweep = 9 * wave(u)});
         p.blink(blinks(t, 0.4, 1.9));
       }))},
      {"Sniff", clip("Sniff the ground", "eat", 3, true, orOnFour("Sniff", [](APose& p, double t, double u, const ClipContext& a) {
         carry(p, a);
         stoop(p, 1, 0.12 + 0.03 * wave(t), 20 * wave(u));
         p.head({.up = 3 * wave(t * 4), .tilt = 6 * wave(u + 0.1)});
         p.breathe(t * 2, 0.5);
         p.tail({.sweep = 12 * wave(u + 0.5)});
         p.blink(blinks(t, 1.8));
       }))},

      {"Call", clip("Call", "voice", 2.6, false, [](APose& p, double t, double, const ClipContext& a) { carry(p, a); voice(p, t); }, {.marks = {{"call", 0.75}}})},
      {"Yawn", clip("Yawn", "voice", 2.6, false, orOnFour("Yawn", [](APose& p, double t, double, const ClipContext& a) {
         carry(p, a);
         const double k = hold(t, 0.3, 1.1, 1.6, 2.2);
         tilt(p, 5 * k);
         p.neck({.up = 10 * k}).head({.up = 12 * k, .tilt = 9 * k});
         p.jaw(48 * hold(t, 0.4, 1.1, 1.6, 1.95));
         p.turn("Tongue", -12 * k).turn("Tongue2", -16 * k);
         arms(p, {.swing = 24 * k, .out = 10 * k, .elbow = -26 * k, .hand = -20 * k});
         p.tail({.curl = 14 * k});
         p.blink(hold(t, 0.6, 1, 1.7, 2.3));
       }))},

      {"Happy", clip("Hop from foot to foot", "feel", 1.6, true, orOnFour("Happy", [](APose& p, double, double u, const ClipContext& a) {
         carry(p, a);
         const double s = wave(u), l = max(0, -s), r = max(0, s);
         over(p, 1.15 * s);
         p.y += 0.05 * abs(s) - 0.03;
         p.leg("HL", {.up = 0.2 * pow(l, 1.3), .flat = 1 - 0.8 * l, .curl = 50 * l}).leg("HR", {.up = 0.2 * pow(r, 1.3), .flat = 1 - 0.8 * r, .curl = 50 * r});
         p.neck({.up = 8 + 5 * wave(u * 2 + 0.1), .left = 8 * s}).head({.up = -3, .tilt = 11 * wave(u + 0.08)});
         p.tail({.up = 9, .sweep = -26 * wave(u - 0.1), .wave = 6, .at = u});
         arms(p, {.swing = 16, .out = 10, .elbow = 22 + 18 * wave(u * 2)});
         p.jaw(11 + 3 * wave(u * 4));
         p.blink(0.22);
       }))},
      {"Scared", clip("Cower", "feel", 2.4, true, orOnFour("Scared", [](APose& p, double t, double u, const ClipContext&) {
         const double jit = wave(t * 12.5);
         p.y -= 0.34;
         p.z -= 0.1;
         tilt(p, -4);
         p.leg("H", {.splay = 8});
         p.neck({.up = -30, .left = 6 * wave(u)}).head({.up = 22 + 1.2 * jit, .left = 9 * wave(u + 0.05)});
         p.x += 0.004 * jit;
         p.tail({.up = -16, .curl = -26, .sweep = 40, .wave = 1.2, .at = t * 5});
         arms(p, {.swing = 24, .elbow = 34 + 2 * jit, .hand = 14});
         p.breathe(u * 4);
         p.jaw(5);
         p.blink(0.1 + 0.5 * hold(t, 1.2, 1.3, 1.4, 1.6));
       }))},
      {"ShakeOff", clip("Shake itself", "feel", 1.5, false, orOnFour("ShakeOff", [](APose& p, double t, double, const ClipContext& a) {
         carry(p, a);
         const auto f = [&](double d) { return hold(t, 0.12 + d, 0.3 + d, 0.8 + d, 1.05 + d) * wave(t * 6 - d * 2.2); };
         const double k = hold(t, 0, 0.2, 1.1, 1.4);
         p.y -= 0.08 * k;
         p.leg("H", {.out = 0.06 * k});
         p.head({.tilt = 26 * f(0)}).neck({.up = -10 * k, .tilt = 20 * f(0.05)});
         p.turn("Chest", 0, 0, 7 * f(0.13)).turn("Loin", 0, 0, 5 * f(0.22)).hips(0, 0, 6 * f(0.28));
         p.tail({.left = 9 * f(0.34), .wave = 13 * hold(t, 0.4, 0.6, 1.1, 1.4), .at = t * 5, .turns = 0.9});
         arms(p, {.out = 14 * abs(f(0.1)), .elbow = 12 * f(0.15)});
         p.blink(hold(t, 0.1, 0.2, 0.9, 1.05));
       }))},
      {"Stretch", clip("Stretch", "feel", 2.8, false, orOnFour("Stretch", [](APose& p, double t, double, const ClipContext& a) {
         carry(p, a);
         // the arms out before and the neck along the ground, and then one leg and the tail out behind
         const double f = hold(t, 0.1, 0.8, 1.2, 1.7), g = hold(t, 1.5, 2, 2.2, 2.7);
         p.y -= 0.16 * f;
         p.z -= 0.08 * f;
         tilt(p, -20 * f - 6 * g);
         p.neck({.up = -14 * f + 6 * g}).level(0.6 * max(f, g));
         p.tail({.up = 10 * f - 4 * g, .curl = 12 * f});
         arms(p, {.swing = 40 * f, .out = 12 * f, .elbow = -22 * f, .hand = -16 * f});
         p.jaw(26 * hold(t, 0.5, 0.8, 1, 1.4));
         over(p, 1.25 * hold(t, 1.4, 1.8, 2.3, 2.8));
         p.shift("HR", {.up = 0.14 * g, .ahead = -0.52 * g, .tip = 34 * g});
         p.blink(hold(t, 0.4, 0.8, 1.2, 1.6));
       }))},

      {"Threaten", clip("Threaten", "fight", 2.4, true, orOnFour("Threaten", [](APose& p, double t, double u, const ClipContext& a) {
         carry(p, a, 0.4);
         const double jit = wave(t * 10);
         p.y -= 0.12;
         tilt(p, -5);
         over(p, 0.7 * wave(u));
         p.neck({.up = -12, .left = 12 * wave(u + 0.1)}).head({.up = 13 + jit, .left = 8 * wave(u + 0.05), .tilt = 7 * wave(u)});
         p.jaw(26 + 3 * jit);
         p.turn("Tongue", -5);
         p.tail({.up = 9, .sweep = -20 * wave(u), .wave = 7, .at = u * 2});
         arms(p, {.swing = 22, .out = 20 + 4 * wave(u * 2), .elbow = 10, .hand = -18});
         p.breathe(u * 3);
         p.blink(0.15);
       }))},
      {"Attack", clip("Lunge and bite", "fight", 0.95, false, [](APose& p, double t, double, const ClipContext& a) {
         carry(p, a);
         const double w = hold(t, 0, 0.24, 0.27, 0.4), s = hold(t, 0.28, 0.42, 0.5, 0.92);
         p.z += -0.16 * w + 0.3 * s;
         p.y += -0.13 * w - 0.12 * s;
         tilt(p, 9 * w - 15 * s);
         p.neck({.up = 17 * w - 20 * s}).head({.up = -10 * w + 24 * s, .tilt = 13 * s});
         p.jaw(52 * hold(t, 0.18, 0.36, 0.41, 0.46) + 5 * hold(t, 0.44, 0.5, 0.7, 0.9));
         p.leg("HL", {.up = 0.12 * hold(t, 0.27, 0.35, 0.35, 0.43) + 0.07 * hold(t, 0.56, 0.7, 0.74, 0.9), .ahead = 0.44 * s, .curl = 20 * hold(t, 0.27, 0.35, 0.35, 0.43)});
         p.leg("HR", {.tip = 30 * s});
         if (legged(p)) p.leg("F", {.up = 0.1 * hold(t, 0.28, 0.36, 0.36, 0.46) + 0.06 * hold(t, 0.56, 0.7, 0.74, 0.9), .ahead = 0.3 * s});
         p.tail({.up = 10 * s - 7 * w, .sweep = 12 * s});
         arms(p, {.swing = 26 * s - 12 * w, .out = 14 * s, .elbow = 12 * w, .hand = -14 * s});
       }, {.marks = {{"bite", 0.43}}})},
      {"Hurt", clip("Hit", "fight", 0.75, false, orOnFour("Hurt", [](APose& p, double t, double, const ClipContext& a) {
         carry(p, a);
         const double k = keys(t, {{0, 0}, {0.09, 1}, {0.24, 0.7}, {0.6, -0.06}, {0.75, 0}});
         p.x -= 0.1 * k;
         p.y -= 0.12 * k;
         p.roll += 7 * k;
         tilt(p, 6 * k);
         p.spine({.left = 14 * k});
         p.neck({.up = 14 * k, .left = 15 * k}).head({.up = 8 * k, .tilt = 14 * k});
         p.jaw(30 * hold(t, 0, 0.08, 0.22, 0.42));
         p.tail({.up = -8 * k, .sweep = 30 * k});
         arms(p, {.out = 18 * k, .elbow = 20 * k});
         p.blink(hold(t, 0, 0.06, 0.25, 0.4));
       }))},
      {"Die", clip("Fall and lie dead", "fight", 1.9, false, [](APose& p, double t, double, const ClipContext& a) {
         carry(p, a);
         const double b = hold(t, 0, 0.4, 0.55, 0.95), k = keys(t, {{0.35, 0}, {1.05, 1.02}, {1.25, 0.99}, {1.4, 1}});
         p.y -= 0.36 * b;
         tilt(p, 9 * hold(t, 0, 0.3, 0.35, 0.8));
         fallen(p, max(0, k), ramp(t, 0.8, 1.5));
         p.neck({.up = 14 * hold(t, 0, 0.25, 0.35, 0.8)}).head({.tilt = 5 * ring(t - 1.1, 2, 0.5)});
         p.jaw(14 * ramp(t, 0.1, 0.4));
         p.blink(ramp(t, 1.1, 1.5));
       }, {.into = "Dead", .marks = {{"fall", 1.02}}})},
      {"Dead", clip("Lie dead", "fight", 1, true, [](APose& p, double, double, const ClipContext& a) { carry(p, a); fallen(p, 1, 1); p.jaw(14); p.blink(1); })},

      // ---- what only this one does ----
      {"RoarAtSky", clip("Roar at the sky", "tricks", 4.2, false, [](APose& p, double t, double, const ClipContext& a) {
         carry(p, a);
         const double wind = hold(t, 0.1, 0.8, 1, 1.5), k = hold(t, 0.9, 1.6, 3.1, 3.9), jit = wave(t * 9) * hold(t, 1.5, 1.8, 2.9, 3.2);
         p.y += -0.14 * wind + 0.02 * k;
         tilt(p, -12 * wind + 30 * k + 0.7 * jit);
         p.neck({.up = -16 * wind + 16 * k, .left = 7 * wave(t * 0.5) * k}).head({.up = 10 * wind + 14 * k + 0.8 * jit});
         p.jaw(54 * hold(t, 1.2, 1.6, 2.9, 3.3) + 2 * jit);
         p.turn("Tongue", -8 * k + 4 * jit).turn("Tongue2", -8 * k);
         p.tail({.up = -4 * k, .curl = 20 * k, .sweep = 10 * k * wave(t * 0.5), .wave = 4 * k, .at = t});
         arms(p, {.swing = 20 * k - 10 * wind, .out = 34 * k, .elbow = -12 * k + 14 * wind, .hand = -24 * k});
         tuck(p, ramp(t, 0.7, 1.2) * (1 - ramp(t, 3.3, 3.8)), 10 * k);
         p.leg("H", {.ahead = -0.02 * k});
         p.blink(0.45 * k);
       }, {.marks = {{"call", 1.3}}})},
      {"Stomp", clip("Stamp its foot", "tricks", 2.2, false, [](APose& p, double t, double, const ClipContext& a) {
         carry(p, a);
         const double k = hold(t, 0, 0.4, 1.35, 2), up = keys(t, {{0.25, 0}, {0.75, 0.46}, {0.92, 0.5}, {1.06, 0}}), r = ring(t - 1.06, 3.2, 0.6);
         over(p, 1.45 * k);
         p.y += 0.02 * k * (t < 1.06 ? 1 : 0) - 0.09 * hold(t, 1.02, 1.12, 1.2, 1.6) + 0.02 * r;
         p.leg("HR", {.up = up + 0.07 * hold(t, 1.5, 1.7, 1.75, 1.95), .ahead = keys(t, {{0.25, 0}, {0.85, 0.3}, {1.06, 0.2}, {1.5, 0.2}, {1.95, 0}}), .flat = 1 - 0.75 * hold(t, 0.3, 0.5, 0.85, 1.0), .tip = -10 * hold(t, 0.5, 0.8, 0.9, 1.04), .curl = 40 * hold(t, 0.3, 0.6, 0.8, 1)});
         tilt(p, 6 * hold(t, 0.3, 0.8, 0.95, 1.1) - 9 * hold(t, 1.0, 1.1, 1.2, 1.7));
         p.neck({.up = 11 * hold(t, 0.3, 0.8, 0.95, 1.12) - 12 * hold(t, 1.02, 1.14, 1.25, 1.8)}).head({.up = 12 * hold(t, 1.02, 1.14, 1.25, 1.8) + 3 * r});
         p.jaw(30 * hold(t, 1.0, 1.1, 1.3, 1.6));
         p.tail({.curl = 14 * hold(t, 0.4, 0.8, 0.9, 1.1) - 6 * r, .at = t * 3, .dip = 3 * hold(t, 1.05, 1.1, 1.3, 1.8)});
         arms(p, {.out = 10 * hold(t, 1, 1.1, 1.3, 1.7), .elbow = 20 * hold(t, 0.3, 0.8, 0.95, 1.1)});
       }, {.marks = {{"stomp", 1.06}}})},
      {"BiteAndShake", clip("Bite, shake and toss", "fight", 3, false, [](APose& p, double t, double, const ClipContext& a) {
         carry(p, a);
         const double d = hold(t, 0.1, 0.5, 1.6, 2.0), s = hold(t, 0.55, 0.75, 1.35, 1.6), sh = s * wave(t * 3.6), toss = hold(t, 1.65, 1.95, 2.1, 2.6);
         stoop(p, d * (1 - 0.35 * s), 0.1);
         over(p, 0.5 * sh);
         p.neck({.up = 16 * toss, .left = 26 * sh}).head({.up = 30 * toss, .left = 12 * sh, .tilt = 24 * s * wave(t * 3.6 - 0.12)});
         p.spine({.left = 6 * sh});
         p.tail({.up = 5 * s, .sweep = -34 * s * wave(t * 3.6 - 0.2)});
         tilt(p, 10 * toss);
         p.jaw(max(42 * hold(t, 0.15, 0.38, 0.42, 0.52), 10 * s, 40 * hold(t, 1.85, 2, 2.08, 2.22), 20 * hold(t, 2.3, 2.42, 2.46, 2.6)));
         arms(p, {.swing = 18 * d, .out = 12 * s, .hand = -18 * s});
       }, {.marks = {{"bite", 0.5}, {"gulp", 2.2}}})},
      {"SniffAir", clip("Sniff the air", "tricks", 4, false, [](APose& p, double t, double, const ClipContext& a) {
         carry(p, a);
         const double k = hold(t, 0, 0.6, 3.2, 3.9), l = keys(t, {{0.4, 0}, {1, 24}, {1.9, 18}, {2.6, -26}, {3.2, -20}, {3.9, 0}}), sn = hold(t, 0.6, 0.8, 2.9, 3.1) * wave(t * 3.5);
         tilt(p, 9 * k);
         p.neck({.up = 8 * k + 1.5 * sn, .left = l * 0.6}).head({.up = 10 * k + 4 * sn, .left = l * 0.5, .tilt = -l * 0.2});
         over(p, -l / 40);
         p.tail({.curl = 6 * k, .sweep = l * 0.6});
         p.breathe(t * 3.5, 0.6 * k);
         p.jaw(5 * k + 2 * sn);
         arms(p, {.elbow = 12 * k, .hand = 8 * sn});
         p.blink(hold(t, 1.1, 1.25, 1.6, 1.75));
       })},
      {"Ambush", clip("Lie in wait and leap out", "fight", 3.6, false, [](APose& p, double t, double, const ClipContext& a) {
         const double low = hold(t, 0, 0.7, 2.0, 2.24), wig = hold(t, 1.2, 1.4, 1.85, 2.05) * wave(t * 2.6), v = clamp((t - 2.2) / 0.44, 0, 1), up = min(0.5, rise(a, 0.44)) * 4 * v * (1 - v), air = hold(t, 2.16, 2.26, 2.56, 2.66), land = hold(t, 2.6, 2.74, 2.84, 3.4), z = keys(t, {{2.05, 0}, {2.64, 1}, {2.9, 1}, {3.6, 1}}), back = ramp(t, 3.0, 3.55);
         carry(p, a, 0.7 * low);
         const double g = 0.62 * z * (1 - back);
         p.z += g - 0.12 * low;
         p.y += -0.36 * low + up - 0.24 * land;
         tilt(p, -8 * low + 12 * hold(t, 2.16, 2.3, 2.4, 2.6) - 12 * land);
         p.hips(0, 7 * wig, 0);
         p.x += 0.04 * wig;
         p.neck({.up = -18 * low - 10 * land}).head({.up = 20 * low + 16 * land});
         // it springs with both feet and comes down on them, one a little ahead; and steps back to where it was
         const auto st = [&](double o) { return LegSet{.up = up + 0.16 * hold(t, 2.26, 2.42, 2.5, 2.66) + 0.09 * hold(t, 3.0 + o, 3.14 + o, 3.18 + o, 3.32 + o), .ahead = keys(t, {{2.14, 0}, {2.24, -0.1}, {2.64, 0.72 - o * 0.5}, {3.0 + o, 0.72 - o * 0.5}, {3.32 + o, 0}}), .flat = 1 - air, .tip = 36 * hold(t, 2.08, 2.2, 2.2, 2.28), .curl = 60 * air}; };
         p.leg("HL", st(0)).leg("HR", st(0.2));
         p.tail({.up = 4 * low, .sweep = -16 * wig, .wave = 8 * hold(t, 0.6, 0.9, 1.9, 2.1), .at = t * 1.2, .turns = 0.9});
         arms(p, {.swing = 30 * low + 44 * air + 20 * land, .out = 26 * air + 18 * land, .elbow = 20 * low, .hand = -24 * (air + land)});
         if (legged(p)) { tuck(p, 0.999 * hold(t, 2.1, 2.24, 2.5, 2.7)); p.leg("F", {.ahead = 0.6 * z * (1 - back)}); }
         p.jaw(40 * hold(t, 2.2, 2.4, 2.62, 2.74));
         p.look(8 * wave(t * 0.6) * low);
       }, {.marks = {{"leap", 2.2}, {"land", 2.64}}})},
      {"SickleKick", clip("Leap and kick", "fight", 1.5, false, [](APose& p, double t, double, const ClipContext& a) {
         const double crouch = hold(t, 0, 0.3, 0.34, 0.48), v = clamp((t - 0.42) / 0.5, 0, 1), up = min(0.75, rise(a, 0.5)) * 4 * v * (1 - v), air = hold(t, 0.38, 0.5, 0.86, 0.94), kick = hold(t, 0.44, 0.6, 0.7, 0.86), land = hold(t, 0.88, 1, 1.06, 1.45);
         carry(p, a);
         p.y += -0.3 * crouch + up - 0.24 * land;
         tilt(p, -8 * crouch + 34 * hold(t, 0.4, 0.58, 0.7, 0.94) - 9 * land);
         p.neck({.up = 8 * kick - 6 * crouch}).level(0.85);
         p.leg("H", {.up = up + 0.3 * kick, .ahead = 0.52 * kick - 0.06 * crouch, .flat = 1 - air, .tip = 34 * hold(t, 0.34, 0.42, 0.42, 0.5), .curl = 40 * hold(t, 0.42, 0.5, 0.52, 0.6) - 30 * kick});
         p.leg("HR", {.up = up + 0.18 * kick, .ahead = 0.36 * kick - 0.06 * crouch});
         if (B(p).sickle) p.both("ToeIn", 74 * hold(t, 0.52, 0.62, 0.7, 0.84) - 10 * crouch);
         p.tail({.up = -4 * air + 10 * land, .curl = 16 * air, .wave = 6 * air, .at = t * 2});
         arms(p, {.swing = 30 * air - 10 * crouch, .out = 62 * air, .elbow = -20 * air, .turn = 20 * air});
         tuck(p, hold(t, 0.32, 0.46, 0.84, 0.98));
         p.jaw(34 * hold(t, 0.4, 0.55, 0.8, 1));
       }, {.marks = {{"leap", 0.42}, {"kick", 0.62}, {"land", 0.92}}})},
      {"FlapArms", clip("Dance and flap", "tricks", 2.4, true, [](APose& p, double, double u, const ClipContext& a) {
         carry(p, a);
         // two hops to a side with the arms going, the tail spread and the head bobbing against it
         const double s = sin(TAU * u), f = wave(u * 4), l = max(0, -s), r = max(0, s);
         over(p, 1.1 * s);
         p.y += -0.08 + 0.05 * wave(u * 4 + 0.1);
         tilt(p, 12 + 3 * f);
         p.leg("HL", {.up = 0.2 * pow(l, 1.4), .flat = 1 - 0.8 * l, .curl = 50 * l}).leg("HR", {.up = 0.2 * pow(r, 1.4), .flat = 1 - 0.8 * r, .curl = 50 * r});
         p.neck({.up = 6 + 8 * wave(u * 4 + 0.3), .left = 10 * s}).level(0.8);
         p.head({.tilt = 14 * wave(u + 0.06)});
         p.tail({.up = 16, .curl = 14 + 5 * f, .sweep = -16 * s});
         arms(p, {.swing = 20, .out = 46 + 30 * f, .elbow = -14, .turn = 26});
         if (legged(p)) { tuck(p, 1, 12 * f); tilt(p, 12); }
         p.jaw(8 + 6 * f);
       })},
      {"Butt", clip("Butt with its head", "fight", 1.7, false, [](APose& p, double t, double, const ClipContext& a) {
         carry(p, a);
         const double w = hold(t, 0, 0.5, 0.62, 0.8), s = hold(t, 0.64, 0.82, 0.92, 1.5), r = ring(t - 0.84, 4, 0.5);
         p.z += -0.2 * w + 0.36 * s;
         p.y += -0.14 * w - 0.1 * s;
         tilt(p, 8 * w - 13 * s);
         // the forehead first, the neck and the back one line behind it
         p.neck({.up = 12 * w - 26 * s}).head({.up = -26 * w - 40 * s + 4 * r});
         p.leg("HL", {.up = 0.12 * hold(t, 0.62, 0.71, 0.71, 0.81) + 0.07 * hold(t, 1, 1.2, 1.25, 1.45), .ahead = 0.42 * s}).leg("HR", {.up = 0.07 * hold(t, 0.1, 0.25, 0.27, 0.42), .ahead = -0.12 * w, .tip = 30 * s});
         if (legged(p)) p.leg("F", {.ahead = 0.3 * s});
         p.tail({.up = 9 * s, .curl = 9 * w, .sweep = 6 * r});
         arms(p, {.swing = -14 * s, .elbow = 26 * max(w, s)});
         p.blink(hold(t, 0.72, 0.8, 0.95, 1.1));
       }, {.marks = {{"hit", 0.84}}})},
      {"Fish", clip("Fish", "eat", 4.2, false, [](APose& p, double t, double, const ClipContext& a) {
         carry(p, a);
         // it stands over the water without a breath; and has it
         const double k = hold(t, 0, 0.9, 2.5, 3.0), stab = hold(t, 1.72, 1.86, 2.0, 2.25), up = hold(t, 2.3, 2.75, 3.3, 4.1);
         p.through = true;
         stoop(p, k * (0.62 + 0.38 * stab), 0.085, 5 * hold(t, 1.0, 1.3, 1.6, 1.75), 8);
         p.neck({.up = 8 * up}).head({.up = 30 * up, .tilt = 10 * up});
         p.jaw(max(30 * hold(t, 1.68, 1.8, 1.84, 1.94), 5 * k, 24 * hold(t, 2.75, 2.87, 2.92, 3.04), 18 * hold(t, 3.2, 3.32, 3.36, 3.5)));
         p.neck({.left = 9 * hold(t, 2.3, 2.45, 2.7, 2.9) * wave(t * 5)});
         p.tail({.up = 6 * stab, .sweep = 8 * wave(t * 0.4) * k});
         arms(p, {.swing = 20 * k, .out = 8 * k, .elbow = 10 * k, .hand = -20 * stab});
         p.blink(blinks(t, 0.7, 3.5));
       }, {.marks = {{"stab", 1.86}}})},
      {"Nestle", clip("Curl up in the nest", "rest", 5, true, [](APose& p, double t, double u, const ClipContext& a) {
         carry(p, a);
         squat(p, 1, 2);
         // the head laid back along its own side, and the tail round to meet it
         p.spine({.left = 26});
         p.neck({.up = -26, .left = 78}).head({.up = 8 + 3 * wave(u), .left = 34, .tilt = 10});
         p.tail({.sweep = 128, .wave = 1.5, .at = u});
         p.breathe(u, 1.8);
         arms(p, {.swing = 6, .elbow = 20});
         p.blink(1 - 0.55 * hold(t, 2.4, 2.6, 3.6, 4.4));
       })},
  };
}
/** Those that end or begin with its belly on the ground: the tail lies there too. */
bool lying(const Str& name) { return name == "LieDown" || name == "Lie" || name == "FallAsleep" || name == "Sleep" || name == "GetUp"; }
OwnClips clips() {
  Clips every = quadruped_clips::FIGHTING();
  for (const auto& [n, c] : quadruped_clips::fights({"Bite", "Lunge", "Charge"})) every[n] = *c;
  for (const auto& [n, c] : own()) every[n] = c;
  OwnClips out;
  for (const auto& e : every) {
    const AnimalClip& c = e.second;
    out[e.first] = c.with({.fn = [fn = c.fn, low = lying(e.first)](APose& p, double t, double u, const ClipContext& a) {
      fn(p, t, u, a);
      if (low) settled(p);
      feet(p);
      chin(p, B(p));
    }});
  }
  out["Canter"] = std::nullopt;
  return out;
}
OwnClips eggs() {
  return hatching({
      .curl = [](APose& p, double k) {
        p.y -= 0.6 * k;
        p.z -= 0.16 * k;
        p.leg("H", {.ahead = 0.16 * k, .lay = 0.8 * k, .splay = 12 * k});
        tilt(p, 34 * k);
        p.neck({.up = -112 * k, .left = 16 * k}).head({.up = -30 * k, .left = 18 * k});
        arms(p, {.elbow = 20 * k});
      },
      .leap = [](APose& p, double air, double crouch) {
        p.leg("H", {.up = 0});
        for (const char* id : {"HL", "HR"}) {
          LegPose& g = p.legs[id];
          g.up += 0.12 * air;
          g.flat = min(g.flat, 1 - air);
          g.curl += 40 * air;
        }
        arms(p, {.swing = 20 * air, .out = 46 * air, .elbow = 16 * crouch});
      },
      .jaw = [](APose& p, double open) { p.jaw(open); },
      .after = feet,
  });
}
/** On two legs at any speed: one foot and the other, never both together. */
Named<Gait> gaits() {
  return {
      {"walk", {.time = 1.12, .stride = 1.62, .down = 0.62, .beats = {{"HL", 0}, {"FL", 0.25}, {"HR", 0.5}, {"FR", 0.75}}, .lift = {0.15, 0.24}, .flex = {55, 22}, .curl = 62, .tip = 36, .out = -0.045, .bob = {.much = 0.028, .times = 2, .at = 0.3}, .sway = 0.075, .roll = 3.2, .bend = 7, .nod = {.much = 1.5, .times = 2, .at = 0.05}}},
      {"trot", {.time = 0.72, .stride = 2.2, .down = 0.46, .beats = {{"HL", 0}, {"FR", 0.01}, {"HR", 0.5}, {"FL", 0.51}}, .lift = {0.26, 0.28}, .flex = {75, 26}, .curl = 70, .tip = 40, .out = -0.05, .carry = -0.03, .bob = {.much = 0.035, .times = 2, .at = 0.44}, .sway = 0.04, .roll = 2.4, .bend = 6, .nod = {.much = 1.5, .times = 2, .at = 0.4}}},
      {"gallop", {.time = 0.52, .stride = 3.3, .down = 0.32, .beats = {{"HL", 0}, {"HR", 0.5}, {"FL", 0}, {"FR", 0.5}}, .lift = {0.3, 0.4}, .ahead = {0, 0.02}, .flex = {70, 34}, .curl = 80, .tip = 44, .out = -0.07, .carry = -0.07, .bob = {.much = 0.045, .times = 2, .at = 0.42}, .pitch = {.much = 0, .at = 0}, .arch = {.much = 0, .at = 0}, .sway = 0.025, .roll = 2, .bend = 7, .nod = {.much = 1, .times = 2, .at = 0.3}}},
      {"stalk", {.time = 2.2, .stride = 1.3, .down = 0.72, .beats = {{"HL", 0}, {"FL", 0.25}, {"HR", 0.5}, {"FR", 0.75}}, .lift = {0.17, 0.26}, .flex = {50, 20}, .curl = 60, .tip = 22, .out = -0.045, .carry = -0.24, .bob = {.much = 0.012, .times = 2, .at = 0.3}, .sway = 0.09, .roll = 3, .bend = 8, .nod = {.much = 0, .times = 2, .at = 0}}},
  };
}

// ---- what it wears ---------------------------------------------------------------------------------------------------------------------------------
/** Skin for what goes round both jaws: `low` 0 goes with the head, 1 with the jaw. */
struct Jaws {
  Skin a, b;
  explicit Jaws(const Kit& k) : a(k.on("Head")), b(k.on("Jaw")) {}
  Skin operator()(double low) const { Skin out{}; return skinMix(out, a, b, low); }
};
struct SeatAt { double z = 0, r = 0; Pt girth; double long_ = 1; };
/** Where a seat has room: just behind the shoulders, or, where a sail stands there, before it at the root of the neck. */
SeatAt seatAt(Kit& k) {
  const Body& b = bodyOf(k.skel);
  const Anchor g = k.need("girth");
  const auto high = [&](double z) { return b.fin(b.L.behind(z)); };
  if (high(g.at.z) < 0.02) return {.z = g.at.z - g.r * 0.28, .r = g.r * 0.84, .long_ = 1};
  double z = k.j("Neck3")[2];
  while (high(z) < 0.02) z -= 0.004;
  const double r = g.r * 0.6, m = z + r * 0.95;
  const Vec3 c = v3(k.j("Neck1")).lerp(v3(k.j("Chest")), 0.4);
  return {.z = m, .r = r, .girth = Vec3(0, c.y - 0.01, m - r * 0.1), .long_ = 0.82};
}
/** How far over the plain outline of the skull a place on top of it is: a dome, a crest. */
double raised(const Head& b, double z, const Vec3& p) { const Prof o = wide(b.skull.top, z); return (p.y - b.H(0, o.y + o.up, z)[1]) / b.hs; }

void saddle(Kit& k) {
  const SeatAt a = seatAt(k);
  const Seat s = seat(k, a.z, a.r, {.pad = "pad", .trim = "trim", .leather = "leather", .dark = "dark", .brass = "brass", .iron = "iron"}, {.long_ = a.long_, .girth = a.girth, .high = 1.25});
  const auto& S = s.S;
  const double r = s.r, t = s.t;
  // two teeth for a pommel, and a blanket rolled up behind it
  for (int q : {1, -1}) k.spike("bone", {S(0.2 * q, 0.2, 0.84), S(0.33 * q, 0.42, 1.0), S(0.36 * q, 0.62, 1.22)}, r * 0.066, s.skin, {.cols = 8, .steps = 5});
  if (!a.girth) {
    const double z = s.z0 + r * 0.12;
    const Vec3 c = *k.flesh.hit({0, s.top.y - r * 0.6, z}, {0, 1, 0}, 2, true);
    const double R = r * 0.17, y = c.y + t * 2 + R, W = r * 0.72;
    const Skin rs = k.trunkAt(c);
    const auto x = [&](double f) { return Vec3(f * W, y - f * f * R * 0.8, z); };
    k.spike("roll", {x(-1), x(-0.5), x(0), x(0.5), x(1)}, R, rs, {.tip = 1, .cols = 14, .steps = 10});
    struct Coil { double q; const char* color; };
    for (int e : {-1, 1}) {
      for (const Coil& o : {Coil{0.98, "dark"}, Coil{0.66, "roll"}, Coil{0.34, "dark"}}) k.bead(o.color, x(e).add(Vec3(e * r * 0.02 * (1 - o.q), 0, 0)), {r * (0.012 + 0.03 * (1 - o.q)), R * o.q, R * o.q}, rs, {.rows = 5, .cols = 14});
      hoop(k, "dark", x(e * 0.52), X, R * 1.07, Girth(r * 0.045, r * 0.014), rs, 16);
      buckle(k, "brass", {x(e * 0.52).add(Vec3(0, R * 0.76, -R * 0.8)), Vec3(0, 0.7, -0.7)}, r * 0.13, X, SkinAt(rs));
    }
  }
  // a strap before the chest keeps it from going back
  const double f = s.z1 - r * 0.35, h = r * 1.5;
  const Vec3 c(0, s.top.y - h * 0.75, f + h * 0.42), n = Vec3(0, 0.62, 1).normalize();
  const List<RingPoint> b = k.strap("dark", c, n, {.wide = r * 0.15, .thick = t * 0.8, .off = [&](const Vec3& p) { return p.y > s.low ? t * 2 : t * 0.4; }, .lie = true});
  const RingPoint& m = b[b.size() / 2];
  const double d = r * 0.13;
  ball(k.sink("brass"), facingTo(m.p, m.n, {d, d, d * 0.35}), k.trunkAt(m.p), {.rows = 6, .cols = 16});
  ball(k.sink("bone"), facingTo(m.p.clone().addScaledVector(m.n, d * 0.2), m.n, {d * 0.55, d * 0.55, d * 0.35}), k.trunkAt(m.p), {.rows = 6, .cols = 12});
}
void muzzle(Kit& k) {
  const Body& b = bodyOf(k.skel);
  const dinosaurs::Place& H = b.H;
  const Jaws on(k);
  const Skull& q = b.skull;
  constexpr int N = 32;
  const double hs = b.hs, zt = q.top.back().z, z1 = lerp(q.eye[2], zt, 0.7), z0 = lerp(q.eye[2], zt, 0.3), big = wide(q.top, z0).w / 0.05, W = 0.0125 * hs * sqrt(big), t = 0.0028 * hs;
  const List<List<MuzzlePoint>> rings{muzzleRing(b, z0, t, N), muzzleRing(b, z1, t, N)};
  const auto band = [&](const List<MuzzlePoint>& r, double w) {
    const auto skin = [&](const Vec3&, double f) { return on(r[int(round(f * N)) % N].low); };
    sweep(k.sink("strap"), mapped(r, [](const MuzzlePoint& e) { return e.p; }), Girth(w, t), skin, {.closed = true, .cols = 8, .up = Z});
    for (int e : {-1, 1}) sweep(k.sink("edge"), mapped(r, [&](const MuzzlePoint& v) { return Vec3(v.p.clone().addScaledVector(v.n, t * 0.5).add(Vec3(0, 0, e * w * 0.93))); }), t * 0.7, skin, {.closed = true, .cols = 5});
  };
  band(rings[0], W);
  band(rings[1], W * 0.9);
  const auto rivet = [&](const Vec3& p, const Vec3& n, double low, double r) { stud(k, "brass", {p, n}, r, r * 0.6, on(low)); };
  // four bars between them: over the snout, under the chin, and one down each side, where the lips meet
  const int lip = int(round(N * 0.21)), chinAt = int(round(N * 0.36));
  struct Bar { int i; double w; };
  for (const Bar& e : {Bar{0, 1}, Bar{N / 2, 1}, Bar{lip, 0.72}, Bar{N - lip, 0.72}, Bar{chinAt, 0.72}, Bar{N - chinAt, 0.72}}) {
    const List<MuzzlePoint> l = mapped(Doubles{0, 0.25, 0.5, 0.75, 1}, [&](double f) { return muzzleRing(b, lerp(z0, z1, f), t * (1 + 2 * (f == 0 || f == 1 ? 1 : 0.4)), N)[e.i]; });
    k.cord("strap", mapped(l, [](const MuzzlePoint& v) { return v.p; }), Girth(t, W * 0.8 * e.w), SkinAt(on(l[2].low)), {.cols = 6, .up = l[2].n});
    for (int i : {0, 4}) rivet(l[i].p.clone().addScaledVector(l[i].n, t), l[i].n, l[i].low, W * 0.34);
  }
  // up between the eyes to the crown, and round behind the jaw to a buckle
  List<Vec3> top;
  bool clear = true;
  for (int i = 0; i <= 9; i++) {
    const double z = lerp(z0, 0.012, i / 9.0);
    auto p = k.flesh.hit(H(0, 0, z), {0, 1, 0});
    if (!p) continue;
    if (raised(b, z, *p) > 0.022) clear = false;
    const Vec3 n = k.flesh.normal(*p);
    top.push_back(p->addScaledVector(n, t));
  }
  // (not over a dome or a crest)
  if (clear) k.cord("strap", top, Girth(t, W * 0.8), SkinAt(on(0)), {.cols = 6, .up = Y});
  const Vec3 c = v3(H(0, -0.012, 0.004)), way = Vec3(0, 0.26, 1).normalize();
  const List<RingPoint> s = k.strap("strap", c, way, {.wide = W * 1.7, .thick = t * 1.6, .off = t * 0.3, .limbs = true, .skin = [&](const Vec3& p) { return on(smoothstep(H(0, -0.03, 0)[1], H(0, -0.075, 0)[1], p.y) * 0.8); }, .lie = true, .of = k.only({"Head", "Jaw"})});
  const double n = double(s.size());
  const RingPoint& e = s[int(round(n * 0.27))];
  buckle(k, "brass", e, W * 1.75, Vec3().crossVectors(way, e.n), SkinAt(on(0.2)));
  for (double f : {0.0, 0.14, 0.86}) { const RingPoint& v = s[int(round(n * f)) % s.size()]; rivet(v.p, v.n, 0, W * 0.4); }
  k.sides([&](int d) {
    const Vec3 a = rings[0][d > 0 ? lip : N - lip].p, z = s[int(round(n * (d > 0 ? 0.33 : 0.67)))].p;
    Vec3 m = a.clone().lerp(z, 0.5);
    if (const auto l = k.flesh.hit({0, m.y, m.z}, {double(d), 0, 0})) m.x = l->x + d * t;
    const Vec3 out(d * t * 2, 0, 0);
    k.cord("strap", {a, a.clone().lerp(m, 0.5).add(out), m, m.clone().lerp(z, 0.5).add(out), z}, Girth(t, W * 0.72), SkinAt(on(0.35)), {.cols = 6, .up = Vec3(d, 0, 0)});
  });
}
void goggles(Kit& k) {
  const Body& b = bodyOf(k.skel);
  const Skull& q = b.skull;
  const Skin skin = k.on("Head");
  const double hs = b.hs, R = q.eyeR * 1.28 * hs;
  const Vec3 look = v3(q.look).normalize();
  const V3 eye = b.H(q.eye);
  k.sides([&](int s) {
    const Vec3 d(look.x * s, look.y, look.z), c(eye[0] * s, eye[1], eye[2]), side = Vec3().crossVectors(Y, d).normalize(), up = Vec3().crossVectors(d, side);
    const auto at = [&](double f) { return Vec3(c.clone().addScaledVector(d, f * q.eyeR * hs)); };
    const auto rim = [&](double f, double r) { return filled(22, [&](int i) { return Vec3(at(f).addScaledVector(side, cos((i / 22.0) * TAU) * r).addScaledVector(up, sin((i / 22.0) * TAU) * r)); }); };
    // a cup of leather to the skin, two rings and the glass between them
    const List<List<Vec3>> cup{rim(-0.55, R * 1.3), rim(0.1, R * 1.2), rim(0.72, R * 1.06)};
    Floats pts(3 * 22 * 3), hint(pts.size());
    for (int i = 0; i < 3; i++) for (int j = 0; j < 22; j++) { const Vec3& p = cup[i][j]; const int o = (i * 22 + j) * 3; p.toArray(pts, o); p.clone().sub(at(0)).toArray(hint, o); }
    addGrid(k.sink("leather"), 3, 22, pts, [&](int, int) -> const Skin& { return skin; }, {.closed = true, .hint = &hint});
    hoop(k, "brass", at(0.76), d, R * 1.06, Girth(R * 0.13, R * 0.12), skin, 22);
    hoop(k, "brass", at(0.98), d, R * 0.96, R * 0.07, skin, 22);
    for (int i = 0; i < 6; i++) { const double a = (i / 6.0) * TAU + 0.3; k.bead("brass", at(0.9).addScaledVector(side, cos(a) * R * 1.12).addScaledVector(up, sin(a) * R * 1.12), R * 0.085, skin, {.rows = 5, .cols = 7}); }
    ball(k.sink("glass"), facingTo(at(0.86), d, {R * 0.98, R * 0.98, R * 0.42}), skin, {.rows = 7, .cols = 20});
  });
  // over the snout from one to the other, and round the back of the head
  double zb = q.eye[2] + q.eyeR * 0.9;
  for (int i = 0; i < 14; i++) { const auto p = k.flesh.hit(b.H(0, 0, zb), {0, 1, 0}); if (p && raised(b, zb, *p) < 0.014) break; zb += 0.005; }
  const double xb = q.eye[0] * 0.72;
  List<Vec3> line{Vec3(-eye[0] * 1.02, eye[1] + R * 0.2, eye[2] + R * 0.95)};
  for (double x : {-1.0, -0.5, 0.0, 0.5, 1.0}) { const V3 o = b.H(x * xb, 0, zb); const auto p = k.flesh.hit(o, {0, 1, 0}); Vec3 on = p ? *p : v3(o); line.push_back(on.addScaledVector(Y, 0.002 * hs)); }
  line.push_back(Vec3(eye[0] * 1.02, eye[1] + R * 0.2, eye[2] + R * 0.95));
  k.cord("leather", line, Girth(0.0032 * hs, R * 0.3), SkinAt(skin), {.cols = 6, .up = Y});
  const Vec3 back = v3(b.H(0, q.top[0].y + q.top[0].up * 0.55, -0.02)), e = v3(eye).setX(0), way = back.clone().sub(e).normalize(), across(0, way.z, -way.y);
  const List<RingPoint> s = k.strap("band", e.clone().lerp(back, 0.45), across, {.wide = R * 0.62, .thick = 0.003 * hs, .off = 0.001, .limbs = true, .arc = V2{-112, 112}, .skin = [&](const Vec3&) { return skin; }, .lie = true});
  const RingPoint& m = s[int(round(double(s.size()) * 0.24))];
  buckle(k, "brass", m, R * 0.62, Vec3().crossVectors(across, m.n), SkinAt(skin));
}
void satchel(Kit& k) {
  const Anchor g = k.need("girth");
  const double r = g.r, t = r * 0.055, z = g.at.z - r * 0.35;
  const Vec3 n = Vec3(-0.34, 0.1, 1).normalize(), c(0, g.at.y, z);
  clearAway(k, [&](const Vec3& p) { return abs(p.clone().sub(c).dot(n)) < r * 0.16; });
  const List<RingPoint> s = k.strap("strap", c, n, {.wide = r * 0.17, .thick = t, .off = t * 0.3, .lie = true});
  const int N = int(s.size());
  for (int e : {-1, 1}) sweep(k.sink("stitch"), mapped(s, [&](const RingPoint& q) { return Vec3(q.p.clone().addScaledVector(n, e * r * 0.062)); }), r * 0.009, [&](const Vec3&, double f) { return k.trunkAt(s[int(round(f * N)) % N].p); }, {.closed = true, .cols = 4});
  const RingPoint& b0 = s[int(round(N * 0.1))];
  buckle(k, "brass", b0, r * 0.22, Vec3().crossVectors(n, b0.n), SkinAt(k.trunkAt(b0.p)));
  // the bag on its left flank, lying against the ribs
  const RingPoint& h = s[int(round(N * 0.245))];
  const Vec3 up = Vec3(0, 1, 0).addScaledVector(h.n, -h.n.y).normalize();
  Vec3 a = Vec3().crossVectors(up, h.n).normalize();
  const Skin skin = k.trunkAt(h.p);
  const double W = r * 0.52, H = r * 0.42, T = r * 0.17;
  const Mat4 M = Mat4().makeBasis(a, up, h.n).setPosition(h.p.clone().addScaledVector(h.n, T * 0.95 + t));
  const auto P2 = [&](double x, double y, double q) { return Vec3(Vec3(x * W, y * H, q * T).applyMatrix4(M)); };
  const auto soft = [](Vec3& v, double f) { const double m = either(max(abs(v.x), abs(v.y), abs(v.z)), 1); v.multiplyScalar(lerp(1, 1 / m, f)); };
  if (a.z < 0) a.negate();
  ball(k.sink("bag"), M.clone().multiply(Mat4().makeScale(W, H, T)), skin, {.rows = 14, .cols = 24, .warp = [&](Vec3& v) { soft(v, 0.68); v.x *= 1 - 0.1 * v.y; }});
  ball(k.sink("flap"), M.clone().multiply(Mat4().makeTranslation(0, H * 0.42, T * 0.16)).multiply(Mat4().makeScale(W * 1.02, H * 0.64, T * 1.04)), skin, {.rows = 14, .cols = 24, .warp = [&](Vec3& v) { soft(v, 0.68); v.x *= 1 - 0.07 * v.y; if (v.y < 0) v.y *= 1.25 - 0.5 * v.x * v.x; }});
  k.cord("stitch", mapped(Doubles{-1, -0.72, -0.36, 0, 0.36, 0.72, 1}, [&](double x) { return P2(x * 0.9, 0.42 - 0.64 * (1.0 - 0.34 * x * x) + 0.02, 1.02); }), r * 0.012, SkinAt(skin), {.cols = 5});
  k.cord("strap", {P2(0, 0.7, 1.1), P2(0, 0.2, 1.22), P2(0, -0.34, 1.14)}, Girth(t * 0.4, W * 0.12), SkinAt(skin), {.cols = 6, .up = h.n});
  buckle(k, "brass", {P2(0, -0.05, 1.27), h.n}, W * 0.3, up, SkinAt(skin));
  for (int x : {-1, 1}) for (double y : {-0.74, 0.5}) k.bead("brass", P2(x * 0.72, y, y > 0 ? 1.2 : 0.86), r * 0.026, skin, {.rows = 5, .cols = 8});
  // a rolled map and a feather look out of it
  const Vec3 m0 = P2(0.42, 0.55, 0), m1 = P2(0.62, 1.75, 0.1);
  k.spike("paper", {m0, m0.clone().lerp(m1, 0.5), m1}, r * 0.075, skin, {.tip = 1, .cols = 12, .steps = 3});
  hoop(k, "feather", m0.clone().lerp(m1, 0.72), m1.clone().sub(m0), r * 0.08, r * 0.014, skin, 12);
  k.bead("strap", m1.clone().addScaledVector(m1.clone().sub(m0).normalize(), r * 0.001), {r * 0.045, r * 0.008, r * 0.045}, skin, {.rows = 4, .cols = 10});
  plume(k, "feather", "tip", P2(-0.42, 0.6, 0), up.clone().addScaledVector(a, -0.45).normalize(), a, r * 0.62, r * 0.085, skin);
}
void armour(Kit& k) {
  const Anchor g = k.need("girth");
  const Body& b = bodyOf(k.skel);
  constexpr int n = 5, M = 9;
  const double r = g.r, t = r * 0.05, hipZ = k.j("Hips")[2], neckZ = k.j("Neck1")[2], tr = neckZ - hipZ, z0 = hipZ - tr * 0.08, z1 = neckZ + tr * 0.04, long_ = (z1 - z0) / n;
  const auto line = [&](double z) { return v3(backBetween(k, z, z + 0.001, 2)[0]); };
  List<Sheet> grids;
  // from behind forward, each with its hind edge over the front of the one behind it
  for (int i = 0; i < n; i++) {
    const double a = z0 + i * long_, f = (i + 0.5) / n, to = lerp(74, 58, abs(f - 0.45) * 2);
    const Sheet rows = filled(7, [&](int u) {
      const double v = u / 6.0, z = lerp(a - long_ * 0.3, a + long_ * 0.98, v);
      return filled(M * 2 + 1, [&](int j) {
        const double w = double(j) / M - 1, back = z - long_ * 0.2 * (1 - w * w) * (1 - v);
        const auto q = onHide(k, line(back), Z, 90 - abs(w) * to, either(sign(w), 1));
        const Vec3 p = q ? q->p : line(back), out = q ? q->n : Y;
        return Vec3(p.clone().addScaledVector(out, t * lerp(2.6, 0.7, pow(v, 0.7))));
      });
    });
    grids.push_back(k.cloth("iron", rows, {.off = t * 0.6, .thick = t * 0.8, .even = 1, .hem = "rim", .skin = k.trunkAt}));
  }
  clearAway(k, [&](const Vec3& p) {
    if (!(p.z > z0 - long_ * 0.35 && p.z < z1)) return false;
    for (const Sheet& q : grids) if (p.y > min(q[3][0].y, q[3][M * 2].y) && p.z > q[0][M].z && p.z < q[6][M].z) return true;
    return false;
  });
  const auto sail = [&](double z) { return b.fin(b.L.behind(z)) > 0.02; };
  for (int i = 0; i < n; i++) {
    const Sheet& q = grids[i];
    for (double w : {-0.82, -0.42, 0.0, 0.42, 0.82}) {
      const int j = int(round((w + 1) * M));
      const Vec3 p = q[2][j];
      Vec3 e = Vec3().crossVectors(q[3][j].clone().sub(q[1][j]), q[2][min(M * 2, j + 1)].clone().sub(q[2][max(0, j - 1)])).normalize();
      const Skin skin = k.trunkAt(p);
      const double l = r * lerp(0.42, 0.2, abs(w)) * (0.8 + 0.35 * sin(PI * ((i + 0.6) / n)));
      if (e.y < 0) e.negate();
      if (w == 0 && sail(p.z)) continue;
      stud(k, "rim", {p, e}, r * 0.088, r * 0.04, skin);
      const Vec3 a = p.clone().addScaledVector(e, -t);
      k.spike("spike", {a, a.clone().addScaledVector(e, l * 0.55), a.clone().addScaledVector(e, l * 0.96).addScaledVector(Z, -l * 0.3)}, r * 0.066, skin, {.cols = 8, .steps = 5});
    }
  }
  // it is buckled on behind the arms and before the haunches
  for (const Vec3& c : {g.at, Vec3(0, line(z0 + long_ * 1.6).y, z0 + long_ * 1.6)}) {
    const List<RingPoint> s = k.strap("strap", c, Z, {.wide = r * 0.16, .thick = t * 0.8, .off = t * 0.2, .arc = V2{66, 294}, .lie = true});
    for (double f : {0.14, 0.86}) { const RingPoint& e = s[int(round((double(s.size()) - 1) * f))]; buckle(k, "rim", e, r * 0.2, Vec3().crossVectors(Z, e.n), SkinAt(k.trunkAt(e.p))); }
  }
}

List<WearDef> wardrobe() {
  return {
      {.id = "tyrant-saddle", .label = "Tyrant saddle", .about = "A high-backed saddle with a grip for both hands. The grip is worn. So is the rider.", .slot = "back",
       .channels = {{"pad", {.kind = "felt", .color = "#2f6b6b"}}, {"trim", {.kind = "braid", .color = "#e0b04e"}}, {"leather", {.kind = "leather", .color = "#8a4f2c"}}, {"dark", {.kind = "leather", .color = "#4a2a1c"}}, {"brass", {.kind = "metal", .color = "#c9973f"}}, {"iron", {.kind = "metal", .color = "#6d7278"}}, {"bone", {.kind = "plastic", .color = "#efe4c8"}}, {"roll", {.kind = "stripe", .color = "#b8452f"}}},
       .build = saddle},
      {.id = "tyrant-muzzle", .label = "Muzzle", .about = "Strong leather, brass rivets, and a small sign: it is only being polite.", .slot = "face",
       .channels = {{"strap", {.kind = "leather", .color = "#7a3f28"}}, {"edge", {.kind = "leather", .color = "#3c2117"}}, {"brass", {.kind = "metal", .color = "#c9973f"}}},
       .build = muzzle},
      {.id = "tyrant-goggles", .label = "Goggles", .about = "Brass, leather and amber glass. At its speed a fly in the eye is no joke.", .slot = "face",
       .channels = {{"brass", {.kind = "metal", .color = "#b98a3e"}}, {"leather", {.kind = "leather", .color = "#6b3a24"}}, {"band", {.kind = "braid", .color = "#3a2a26"}}, {"glass", {.kind = "glass", .color = "#ffb84a", .opacity = 0.38}}},
       .build = goggles},
      {.id = "tyrant-satchel", .label = "Satchel", .about = "For letters, maps and half a sandwich. The feather is somebody else's.", .slot = "body",
       .channels = {{"strap", {.kind = "leather", .color = "#5a3320"}}, {"bag", {.kind = "leather", .color = "#a5672f"}}, {"flap", {.kind = "leather", .color = "#8a4f28"}}, {"stitch", {.kind = "braid", .color = "#e6c98a"}}, {"brass", {.kind = "metal", .color = "#c9973f"}}, {"paper", {.kind = "cloth", .color = "#efe3c2"}}, {"feather", {.kind = "cloth", .color = "#c8452e"}}, {"tip", {.kind = "cloth", .color = "#f0b04a"}}},
       .build = satchel},
      {.id = "tyrant-armour", .label = "Spiked plates", .about = "Five plates of black iron over the back, each with a row of spikes. As if it needed them.", .slot = "body",
       .channels = {{"iron", {.kind = "metal", .color = "#5b6068"}}, {"rim", {.kind = "metal", .color = "#b98a3e"}}, {"spike", {.kind = "metal", .color = "#d5d8d6"}}, {"strap", {.kind = "leather", .color = "#4a2a1c"}}},
       .build = armour},
  };
}

SpeciesDef tyrant() {
  const auto none = [](std::initializer_list<const char*> names) { OwnClips out; for (const char* n : names) out[n] = std::nullopt; return out; };
  return {
    .id = "tyrant",
    .label = "Tyrant and other hunters",
    .about = "Dinosaurs on two legs: the biggest mouth that ever walked, and its quicker, feathered, crested and toothless kin.",
    .group = "old",
    .plan = "quadruped",
    .scale = 7,
    .sliders = {
        {"head", {.label = "Head", .min = 0.4, .max = 1.6}},
        {"eyes", {.label = "Eyes", .min = 0.8, .max = 1.5}},
        {"snout", {.label = "Snout", .min = 0.6, .max = 1.4}},
        {"depth", {.label = "Depth of the snout", .min = 0.7, .max = 1.35}},
        {"neck", {.label = "Neck", .min = 0.7, .max = 2.4}},
        {"rise", {.label = "How upright the neck is", .min = 0.4, .max = 1.8}},
        {"trunk", {.label = "Length", .min = 0.75, .max = 1.3}},
        {"bulk", {.label = "Bulk", .min = 0.45, .max = 1.3}},
        {"legs", {.label = "Legs", .min = 0.7, .max = 1.35}},
        {"arms", {.label = "Arms", .min = 0.5, .max = 2}},
        {"tail", {.label = "Tail", .min = 0.6, .max = 1.35}},
        {"teeth", {.label = "Teeth", .min = 0, .max = 1.6}},
        {"claws", {.label = "Claws", .min = 0.5, .max = 1.7}},
        {"crest", {.label = "Crest", .min = 0, .max = 1.6}},
        {"spines", {.label = "Spines", .min = 0, .max = 1.8}},
        {"sail", {.label = "Sail", .min = 0, .max = 1.4, .def = 0}},
        {"feathers", {.label = "Feathers", .min = 0, .max = 1.5, .def = 0}},
    },
    .options = {
        {"skull", {.label = "Skull", .values = {"heavy", "slim", "short", "long", "beaked", "domed", "billed"}}},
        {"crest", {.label = "Crest", .values = {"bumps", "none", "horned", "two", "tube", "dome"}}},
        {"stance", {.label = "Stands on", .values = {"two", "four"}}},
        {"hand", {.label = "Hands", .values = {"two", "three", "hook"}}},
        {"claw", {.label = "Foot claw", .values = {"plain", "sickle"}}},
        {"mask", {.label = "Mask", .values = {"band", "none"}}},
        {"pupil", {.label = "Pupil", .values = {"slit", "round"}}},
        {"egg", {.label = "Egg to hatch from", .values = {"none", "shell"}}},
    },
    .patterns = {"banded", "barred", "saddled", "toothed", "spotted", "plain"},
    .colors = {{"coat", "#a8693c"}, {"back", "#7a3f2a"}, {"light", "#d9a866"}, {"belly", "#ecd3a0"}, {"mark", "#3f2a28"}, {"rim", "#d98a4a"}, {"ink", "#2a1a18"}, {"foot", "#6b4a3a"}, {"crest", "#c8452e"}, {"quill", "#3f5a78"}, {"vane", "#d9c08a"}, {"dome", "#d9a866"}, {"beak", "#4a3a30"}, {"sail", "#c25a34"}, {"egg", "#efe2c4"}, {"speck", "#9a7a5a"}, {"horn", "#b9a684"}, {"eyes", "#f0b428"}, {"mouth", "#a8433f"}, {"throat", "#4a1a20"}},
    .breeds = {
        {"tyrant", {.label = "Tyrant", .about = "A head as long as a man is tall, teeth like bananas, and two arms it would rather not talk about.", .clips = none({"SickleKick"})}},
        {"raptor", {.label = "Raptor", .about = "Feathered to the wrists, quick as a cat, with a sickle on each foot that never touches the ground.", .size = 0.2, .body = {{"head", 0.86}, {"neck", 1.35}, {"rise", 1.25}, {"bulk", 0.6}, {"legs", 1.02}, {"arms", 1.55}, {"tail", 1.05}, {"trunk", 0.86}, {"feathers", 1}, {"spines", 0}, {"claws", 1.1}}, .options = {{"skull", "slim"}, {"crest", "none"}, {"hand", "three"}, {"claw", "sickle"}}, .pattern = "barred", .colors = {{"coat", "#5f8792"}, {"back", "#2f4f63"}, {"light", "#d8b987"}, {"belly", "#f2e4bd"}, {"mark", "#1c2a38"}, {"rim", "#a9c4b4"}, {"foot", "#c98f3a"}, {"crest", "#d2472c"}, {"quill", "#24425a"}, {"vane", "#d8e0d0"}, {"eyes", "#f4c431"}}, .clips = none({"Butt"})}},
        {"horned", {.label = "Horned hunter", .about = "A bulldog's face under two bull's horns, and studs down its back.", .size = 0.72, .body = {{"head", 0.92}, {"bulk", 0.86}, {"legs", 1.08}, {"arms", 0.62}, {"neck", 1.1}, {"tail", 1.08}, {"spines", 1.2}}, .options = {{"skull", "short"}, {"crest", "horned"}, {"hand", "three"}}, .pattern = "saddled", .colors = {{"coat", "#9c3f34"}, {"back", "#5c2230"}, {"light", "#d98452"}, {"belly", "#eec795"}, {"mark", "#2a1822"}, {"rim", "#e8a552"}, {"foot", "#4a2f34"}, {"crest", "#e8a552"}, {"horn", "#e6d3a4"}, {"eyes", "#f7d23c"}}, .clips = none({"SickleKick", "Fish"})}},
        {"sailback", {.label = "Sail-back", .about = "It stands in the river to its knees and waits for fish as long as you are.", .size = 1.12, .body = {{"head", 0.98}, {"bulk", 0.92}, {"legs", 0.78}, {"arms", 1.35}, {"neck", 1.35}, {"trunk", 1.16}, {"tail", 1.1}, {"sail", 1}}, .options = {{"skull", "long"}, {"crest", "none"}, {"hand", "hook"}}, .pattern = "banded", .colors = {{"coat", "#5e8272"}, {"back", "#355650"}, {"light", "#a9bb8c"}, {"belly", "#e8e0b2"}, {"mark", "#203438"}, {"rim", "#a8c792"}, {"foot", "#3c4e4a"}, {"crest", "#f0b23c"}, {"sail", "#cf5a34"}, {"eyes", "#e8b52a"}}, .clips = none({"SickleKick", "Butt"})}},
        {"crested", {.label = "Crested runner", .about = "Two thin crests like the halves of a plate, and very proud of them.", .size = 0.55, .body = {{"head", 0.8}, {"bulk", 0.7}, {"legs", 1.06}, {"arms", 1.15}, {"neck", 1.35}, {"rise", 1.15}, {"tail", 1.12}}, .options = {{"skull", "slim"}, {"crest", "two"}, {"hand", "three"}}, .pattern = "toothed", .colors = {{"coat", "#d9ab3f"}, {"back", "#3f7049"}, {"light", "#ecd07a"}, {"belly", "#f6e9bd"}, {"mark", "#27452f"}, {"rim", "#8fb04e"}, {"foot", "#54604a"}, {"crest", "#d63f33"}, {"eyes", "#e4572a"}}, .clips = none({"Butt"})}},
        {"runner", {.label = "Ostrich-like runner", .about = "Big eyes, no teeth, and nobody behind it for long.", .size = 0.45, .body = {{"head", 0.74}, {"bulk", 0.62}, {"legs", 1.3}, {"arms", 1.45}, {"neck", 1.95}, {"rise", 1.6}, {"tail", 0.92}, {"trunk", 0.88}, {"feathers", 0.7}, {"claws", 0.7}, {"spines", 0}}, .options = {{"skull", "beaked"}, {"crest", "none"}, {"hand", "three"}, {"pupil", "round"}, {"mask", "none"}}, .pattern = "plain", .colors = {{"coat", "#b79a7d"}, {"back", "#6a5247"}, {"light", "#e0c7a6"}, {"belly", "#f3e6cf"}, {"mark", "#3a2d2a"}, {"rim", "#d8a79a"}, {"foot", "#a08a78"}, {"crest", "#c96a5a"}, {"quill", "#2e2a2e"}, {"vane", "#f3eee0"}, {"beak", "#54443c"}, {"eyes", "#b5672a"}}, .clips = none({"Butt", "BiteAndShake"})}},
        {"butter", {.label = "Thick-skulled butter", .about = "A crash helmet of solid bone with a crown of knobs, and one way of settling an argument.", .size = 0.42, .body = {{"head", 0.98}, {"bulk", 0.78}, {"legs", 0.94}, {"arms", 0.95}, {"neck", 1.1}, {"rise", 1.2}, {"tail", 0.98}, {"trunk", 0.94}}, .options = {{"skull", "domed"}, {"crest", "dome"}, {"hand", "three"}, {"pupil", "round"}, {"mask", "none"}}, .pattern = "spotted", .colors = {{"coat", "#7f9a4c"}, {"back", "#4d6a3a"}, {"light", "#c9c878"}, {"belly", "#efe8b8"}, {"mark", "#5a3a2a"}, {"rim", "#c79a4a"}, {"foot", "#5a5a3a"}, {"crest", "#c79a4a"}, {"dome", "#4f86a8"}, {"eyes", "#d8472c"}}, .clips = none({"SickleKick", "Fish", "BiteAndShake", "Ambush"})}},
        {"duckbill", {.label = "Duckbill", .about = "A duck's bill, a horse's patience and a trombone on its head. Walks on four legs and runs on two.", .size = 0.95, .body = {{"head", 0.98}, {"bulk", 1.0}, {"legs", 0.96}, {"neck", 1.35}, {"rise", 1.0}, {"tail", 1.02}, {"trunk", 1.12}}, .options = {{"skull", "billed"}, {"crest", "tube"}, {"stance", "four"}, {"pupil", "round"}, {"mask", "none"}}, .pattern = "banded", .colors = {{"coat", "#c07a48"}, {"back", "#6d4a56"}, {"light", "#e8b777"}, {"belly", "#f5deae"}, {"mark", "#4a3350"}, {"rim", "#e6955a"}, {"foot", "#6e5550"}, {"crest", "#3f8f98"}, {"beak", "#e2b45a"}, {"eyes", "#8a4a22"}}, .clips = none({"SickleKick", "Fish", "BiteAndShake", "Ambush"})}},
        {"hatchling", {.label = "Hatchling", .about = "All head, all eyes and all appetite, with down on its back and shell behind its ears.", .size = 0.12, .body = {{"head", 1.32}, {"snout", 0.66}, {"depth", 0.94}, {"bulk", 0.9}, {"legs", 0.86}, {"arms", 1.1}, {"neck", 0.95}, {"rise", 1.25}, {"tail", 0.72}, {"trunk", 0.8}, {"teeth", 0.4}, {"claws", 0.7}, {"feathers", 0.45}, {"spines", 0}, {"eyes", 1.42}}, .options = {{"crest", "none"}, {"pupil", "round"}, {"mask", "none"}, {"egg", "shell"}}, .pattern = "saddled", .colors = {{"coat", "#dc9a4c"}, {"back", "#a3583a"}, {"light", "#f0c98a"}, {"belly", "#faeccb"}, {"mark", "#7a3a2c"}, {"rim", "#f0b468"}, {"foot", "#a8704a"}, {"eyes", "#f2a81e"}}, .clips = eggs()}},
    },
    .skeleton = skeleton,
    .jawOpen = OPEN,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = EGG_LOOKS(),
    .fine = [](double, double, double z, Kit& k) { return z > k.j("Head")[2] - 0.02 ? 1.8 : 1.0; },
    .manner = {.neck = 0, .head = 0, .tail = 0, .tailRun = 0, .wag = 5, .wagRate = 0.35},
    .gaits = gaits(),
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace
}  // namespace fx::animals

namespace fx {
void bring_animals_species_tyrant() {
  bring_animals_clips_quadruped();
  bring_animals_dinosaurs();
  animals::registerSpecies(animals::tyrant());
}
}  // namespace fx
