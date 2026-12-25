#include "../../core/prims.h"
#include "../clips/quadruped.h"
#include "../gait.h"
#include "../kit.h"
#include "../paint.h"
#include "../wear.h"

namespace fx::animals {

namespace {

using namespace quadruped_clips;

/** The head hangs forward and down, so many degrees; its forms are given along it (`a`, from the poll to the lips) and off it (`b`, to the forehead). */
constexpr double HANG = 47;
const double HS = sin(HANG * DEG), HC = cos(HANG * DEG);
V3 headAt(double x, double b, double a) { return {x, b * HC - a * HS, b * HS + a * HC}; }

/** A riding horse's bones as it stands, two metres to a unit: 0.8 at the withers. What a leg stands on is the fetlock: the pastern and the hoof are one piece under it. */
const QuadJoints& JOINTS() {
  constexpr YZ HEAD{1.0, 0.5};
  const auto onHead = [&](double x, double b, double a) -> V3 { const V3 p = headAt(x, b, a); return {p[0], p[1] + HEAD[0], p[2] + HEAD[1]}; };
  static const QuadJoints q{
    .body = {0.655, -0.03}, .loin = {0.675, -0.15}, .hips = {0.68, -0.26}, .chest = {0.64, 0.1},
    .neck = {{0.665, 0.26}, {0.765, 0.36}, {0.865, 0.425}, {0.95, 0.465}}, .head = HEAD, .jaw = {onHead(0, -0.03, 0.075)[1], onHead(0, -0.03, 0.075)[2]},
    .tail = {{0.755, -0.415}, {0.715, -0.475}, {0.64, -0.505}, {0.545, -0.515}, {0.445, -0.515}, {0.345, -0.51}, {0.25, -0.505}},
    .fore = {.x = 0.088, .foot = 0.072, .blade = {0.735, 0.2}, .shoulder = {0.535, 0.315}, .elbow = {0.445, 0.205}, .wrist = {0.25, 0.217}, .ball = {0.112, 0.205}},
    .hind = {.x = 0.085, .foot = 0.076, .hip = {0.635, -0.3}, .knee = {0.485, -0.215}, .hock = {0.32, -0.41}, .ball = {0.115, -0.4}},
    .eye = onHead(0.05, 0.034, 0.112), .ear = {onHead(0.031, 0.05, 0.008), onHead(0.043, 0.088, -0.014), onHead(0.036, 0.15, -0.044)},
  };
  return q;
}
double headOf(const Traits& t) { return 1.12 * t.body["head"] * (1 + 0.16 * t.toon); }
/** Places of the head, to its size: to the side, off it, along it; what is ahead of the eyes goes with the length of its muzzle. */
struct HeadPlace {
  V3 j;
  double hs, m;
  HeadPlace(const Skel& s, const Traits& t) : j(s.j("Head")), hs(headOf(t)), m(t.body["muzzle"]) {}
  explicit HeadPlace(const Kit& k) : HeadPlace(k.skel, k.traits) {}
  V3 operator()(double x, double b, double a) const {
    const V3 p = headAt(x, b, a > 0.13 ? 0.13 + (a - 0.13) * (0.45 + 0.55 * m) : a);
    return {j[0] + p[0] * hs, j[1] + p[1] * hs, j[2] + p[2] * hs};
  }
};
/** How thick its bones are. */
double boneOf(const Kit& k) { return 0.36 + 0.64 * k.b("bulk"); }

// ---- how it goes ------------------------------------------------------------------------------------------------------------------------------
using A = ClipContext;

/** By so many degrees round the side axis, in the side view. */
YZ tipped(const YZ& p, double deg) { const double s = sin(deg * DEG), c = cos(deg * DEG); return {p[0] * c - p[1] * s, p[0] * s + p[1] * c}; }
/**
 * What stands on the ground in a pose is the fetlock; the hoof is under it on a pastern that gives. Weight on a leg
 * (`tip` under 0) lets the fetlock down with the hoof flat; as a leg leaves (`tip` over 0) pastern and hoof roll over
 * the toe, which stays where it is. Done last in every clip, on whatever the clip has asked.
 */
void hoofs(APose& p, double L) {
  for (const LegDef& l : p.skel.legs) {
    LegPose& g = p.legs[l.id];
    const Str hoof = Str(l.side > 0 ? "Left" : "Right") + (l.kind == "fore" ? "Hoof" : "HindHoof");
    const V3 f = p.skel.j(l.toe), c = p.skel.j(hoof);
    const double own = clamp(g.flat, 0, 1) * (1 - clamp(g.free, 0, 1)), roll = g.tip > 0 ? g.tip * 0.72 : 0;
    const YZ v1{c[1] - f[1], c[2] - f[2]}, v2{-c[1], 0.055}, a = tipped(v1, g.tip), b = tipped(v2, roll);
    g.up += ((v1[0] + v2[0] - a[0] - b[0]) / L) * own;
    g.ahead += ((v1[1] + v2[1] - a[1] - b[1]) / L) * own;
    p.turn(hoof, (roll - g.tip) * own + 0.3 * g.curl * (1 - own));
  }
}
/** How far some bones are turned together about one of their axes, degrees. */
double angle(const APose& p, const List<Str>& names, double Quat::*axis) {
  double a = 0;
  for (const Str& n : names) { const Quat* q = p.turns.get(n); a += q ? (2 * atan2(q->*axis, q->w)) / DEG : 0; }
  return a;
}
/** The mane, the forelock and the tail come after what they hang on: `q` is the pose a moment ago. */
void follow(APose& p, const APose& q) {
  const List<Str> back{"Loin", "Hips"}, head{"Head"};
  List<Str> neck{"Chest"};
  neck.insert(neck.end(), p.skel.roles.neck.begin(), p.skel.roles.neck.end());
  const auto d = [&](const List<Str>& names, double Quat::*axis) { return clamp(angle(p, names, axis) - angle(q, names, axis), -30, 30); };
  const double up = clamp(p.up - q.up, -25, 25), left = p.left - q.left, roll = clamp(p.roll - q.roll, -30, 30), dy = clamp(p.y - q.y, -0.2, 0.2);
  const double x = d(neck, &Quat::x) - up, y = d(neck, &Quat::y) + left, z = d(neck, &Quat::z) + roll, lift = max(0.0, -dy * 120 + max(0.0, x) * 0.5);
  for (int i = 1; i <= 4; i++) {
    const double k = 0.4 + 0.2 * i;
    p.turn("Mane" + text(i), -0.8 * x * k, 0, -0.9 * z * k + lift * 0.8 + max(-3, -y * 0.8 * k));
  }
  p.turn("Forelock", -clamp(lift * 1.2 + abs(d(head, &Quat::x)) * 0.7, 0, 45), 0, -(d(head, &Quat::z) + z) * 0.8 - d(head, &Quat::y) * 0.6);
  const double hx = d(back, &Quat::x) - up, hy = d(back, &Quat::y) + left;
  const List<Str>& tail = p.skel.roles.tail;
  for (size_t i = 0; i < tail.size(); i++) p.turn(tail[i], (-0.16 * hx + dy * 26) * (i ? 1 : 0.6), -0.2 * hy, 0);
}
/** Any clip on this body. */
AnimalClip own(const AnimalClip& c) {
  return c.with({.fn = [c](APose& p, double t, double u, const A& a) {
    c.fn(p, t, u, a);
    APose q(p.skel);
    const bool gait = c.length.isGait();
    const double long_ = gait ? gaitTime(a.gaits[c.length.gait], a.leg) * (c.strides ? c.strides : 1) : a.length, du = 0.11 / long_, v = c.loop ? mod(u - du + 1, 1) : max(0.0, u - du);
    c.fn(q, gait ? v : v * a.length, v, a);
    follow(p, q);
    hoofs(p, a.L);
  }});
}
struct GoWay { double much = 1; Opt<double> drop; };
/** A gait with the weight coming down through it: each fetlock gives under its load, and the forehand and the croup rise in turn. */
void go(APose& p, const A& a, std::string_view name, double u, const GoWay& o = {}) {
  static const Named<double> gives{{"walk", 11}, {"trot", 20}, {"canter", 23}, {"gallop", 27}};
  const Gait& g = a.gaits[name];
  const double* usual = gives.find(name);
  const double drop = orElse(o.drop, usual ? *usual : 12) * o.much;
  stride(p, g, u, {.much = o.much});
  for (const LegDef& l : p.skel.legs) {
    const double* beat = g.beats.find(l.id);
    const double at = mod(mod(u - (beat ? *beat : 0), 1) + 1, 1) / g.down;
    if (at < 1) p.legs[l.id].tip -= drop * sin(PI * min(1, at * 1.15)) * (1 - smoothstep(0.6, 0.85, at));
  }
}
struct Own { double neck, head, tail, wag; };
Own M(const A& a) { return {orElse(a.manner.neck, 0), orElse(a.manner.head, 0), orElse(a.manner.tail, 0), orElse(a.manner.wag, 5)}; }
/** The tail thrown to a side and back, as at a fly: `at` seconds, to its left or its right. */
APose& swish(APose& p, double t, double at, double side, double much = 1) {
  const double k = hold(t, at, at + 0.22, at + 0.26, at + 0.85) * side * much, l = hold(t, at + 0.1, at + 0.36, at + 0.4, at + 1.05) * side * much;
  return p.tail({.up = 7 * abs(k), .left = 24 * k, .sweep = 62 * l});
}
/** A leg that is off the ground goes with the trunk, `k` of the way: call it when the trunk is where it will be. `o` is where the foot is from where it hangs under a standing body. */
void fly(APose& p, const A& a, std::string_view id, double k, const LegSet& o = {}) {
  for (const LegDef& l : p.skel.legs) {
    if (l.id != id && !(id.size() == 1 && (id == "F") == (l.kind == "fore"))) continue;
    const V3 hip = p.skel.j(l.bones[0]);
    const Vec3& root = p.skel.at[0];
    const double dz = (hip[2] - root.z) / a.L, dy = (hip[1] - root.y) / a.L, s = sin(p.up * DEG), c = cos(p.up * DEG);
    LegSet said = o;
    said.flat = 1 - k;
    said.up = orElse(o.up, 0) + k * (p.y + dz * s + dy * (c - 1));
    said.ahead = orElse(o.ahead, 0) + k * (p.z + dz * (c - 1) - dy * s);
    p.leg(l.id, said);
  }
}
/** A hind leg let rest on the tip of its hoof, the hip over it sunk, `k` of the way. */
void cocked(APose& p, std::string_view id, double k) {
  const int s = id == "HL" ? 1 : -1;
  p.leg(id, {.up = -0.01 * k, .ahead = 0.1 * k, .tip = 44 * k});
  p.hips(0, 0, -4.5 * s * k);
  p.x -= 0.035 * s * k;
}
/** Down on its breast with the legs folded, over on its left haunch, `f` of the forelegs and `h` of the hind ones. */
void couch(APose& p, double f, double h) {
  const double k = min(f, h), a = smoothstep(0, 1, f), b = smoothstep(0, 1, h);
  p.lie = smoothstep(0.55, 1, k);
  p.sink = 0.03 * p.lie;
  p.roll += 7 * k;
  // (one foreleg stretched out before it, the other folded back under its own forearm)
  p.leg("FL", {.out = 0.04 * a, .up = -0.1 * a + 0.2 * sin(PI * a), .ahead = 0.74 * a, .flat = 1 - a, .curl = 30 * a, .flex = 70 * sin(PI * a)});
  p.leg("FR", {.out = 0.04 * a, .flat = 1 - a, .splay = 6 * a, .free = a, .joints = {-4, 82, -158, -24}});
  p.leg("HL", {.out = 0.24 * b, .up = -0.15 * b, .ahead = 0.44 * b, .flat = 1 - b, .lay = b, .splay = 34 * b});
  p.leg("HR", {.out = -0.02 * b, .up = -0.15 * b, .ahead = 0.62 * b, .flat = 1 - b, .lay = b, .splay = 10 * b});
}
/** Up on its hind legs, `k` of the way; the forelegs folded before it. */
void rear(APose& p, double k, double up = 46) {
  const double d = smoothstep(0, 1, k);
  p.up += up * k;
  p.y += 0.2 * k;
  p.z -= 0.3 * k;
  p.hips(16 * k);
  p.spine({.arch = 8 * k});
  p.leg("H", {.out = 0.05 * k, .ahead = 0.1 * k});
  p.leg("F", {.free = smoothstep(0.02, 0.3, k), .joints = {lerp(4, 38, d), lerp(6, 32, d), lerp(-30, -88, d), -46}});
}
/** Asleep on its feet, `k` of the way: the head sunk, one hind leg at rest, the lip hanging. */
void doze(APose& p, double k, const A& a) {
  cocked(p, "HR", clamp(k, 0, 1));
  p.neck({.up = -(38 + M(a).neck) * k, .left = 3 * k}).head({.up = (9 - M(a).head) * k});
  p.ears({.back = 14 * k, .out = 30 * k, .turn = 26 * k});
  p.jaw(3 * k);
  p.turn("Lip", 6 * k);
  p.tail({.up = -4 * k});
}
constexpr auto clip = clipOf;

/** Standing, going and leaping. */
Named<Opt<AnimalClip>> going() {
  return {
    {"Idle", clip("Stand", "stand", 8, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // it rests one hind leg and then the other, and is never without an ear on something
      const double l = hold(t, 0.6, 1.5, 3.4, 4.2), r = hold(t, 4.6, 5.5, 7.2, 7.95);
      cocked(p, "HL", l);
      cocked(p, "HR", r);
      p.breathe(u * 3);
      p.neck({.up = 2 * wave(u + 0.2) - 2 * (l + r), .left = 5 * wave(u + 0.1)}).head({.left = 6 * wave(u + 0.04), .tilt = 2 * wave(u * 2)});
      p.ears({.back = 14 * hold(t, 1.2, 1.4, 2.6, 2.9), .turn = 34 * hold(t, 1.2, 1.4, 2.6, 2.9)}, 'L').ears({.back = 18 * hold(t, 4.3, 4.45, 5.6, 5.9), .turn = 40 * hold(t, 4.3, 4.45, 5.6, 5.9)}, 'R');
      p.tail({.wave = M(a).wag * 0.4, .at = u * 2, .turns = 0.35});
      swish(p, t, 2.9, 1);
      swish(p, t, 6.1, -1, 0.8);
      p.turn("Lip", 5 * hold(t, 3.6, 3.7, 3.9, 4.1));
      p.blink(blinks(t, 0.9, 3.3, 3.6, 6.4));
    }, {})},
    {"Walk", clip("Walk", "move", "walk", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 0.15);
      p.neck({.up = -5});
      go(p, a, "walk", u);
      p.up += 0.9 * cos(TAU * 2 * (u - 0.06));
      p.level(0.55);
      p.tail({.wave = 7, .at = u, .turns = 0.4});
      p.ears({.back = 4 + 4 * wave(u * 2 + 0.1)});
    }, {})},
    {"Trot", clip("Trot", "move", "trot", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 0.6);
      p.neck({.up = 5}).head({.up = -5});
      go(p, a, "trot", u);
      p.level(0.7);
      p.tail({.wave = 5, .at = u, .turns = 0.4, .dip = 1.5});
      p.ears({.back = 4 + 5 * wave(u * 2 + 0.2)});
    }, {})},
    {"Canter", clip("Canter", "move", "canter", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 0.8);
      go(p, a, "canter", u);
      p.level(0.6);
      // the leading side goes a little ahead
      p.spine({.left = -4});
      p.tail({.at = u, .turns = 0.4, .dip = 2.5});
      p.ears({.back = 8 + 8 * wave(u + 0.3)});
    }, {})},
    {"Run", clip("Gallop", "move", "gallop", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 1);
      p.neck({.up = -17 - M(a).neck * 0.5}).head({.up = 16});
      go(p, a, "gallop", u);
      p.level(0.55);
      p.spine({.left = -3});
      p.tail({.at = u, .turns = 0.45, .dip = 3});
      for (int i = 1; i <= 4; i++) p.turn("Mane" + text(i), 26 + 7 * wave(u + 0.1 * i), 0, 9);
      p.turn("Forelock", -14);
      p.ears({.back = 30 + 8 * wave(u + 0.3)});
      p.jaw(5);
    }, {})},
    {"WalkBack", clip("Walk backward", "move", "walk", true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      p.neck({.up = 7}).head({.up = -9});
      // in pairs, across, as a horse backs
      Gait g = a.gaits["walk"];
      g.beats = {{"HL", 0}, {"FR", 0.04}, {"HR", 0.5}, {"FL", 0.54}};
      g.bob = {.much = 0.01, .times = 2, .at = 0};
      g.tip = 12;
      stride(p, g, 1 - u, {.much = 0.5});
      p.level(0.7);
      p.ears({.back = 20});
    }, {.speed = -0.5})},
    {"Sneak", std::nullopt},
    {"SitDown", std::nullopt},
    {"Sit", std::nullopt},
    {"StandUp", std::nullopt},
    {"Leap", clip("Jump over in the canter", "move", 1.24, false, [](APose& p, double t, double, const A& a) {
      carried(p, a, 0.8);
      // off both hind legs at 0.34, over it round-backed, and down on one foreleg and then the other at 0.94
      const double v = clamp((t - 0.34) / 0.6, 0, 1), rise = 4 * v * (1 - v), gather = hold(t, 0, 0.24, 0.28, 0.4), land = hold(t, 0.9, 1.02, 1.06, 1.24);
      p.y += -0.1 * gather + 0.98 * rise - 0.12 * land;
      p.up += keys(t, {{0, 0}, {0.24, 15}, {0.4, 26}, {0.64, 2}, {0.9, -23}, {1.06, -6}, {1.24, 0}});
      p.spine({.arch = 10 * gather + 12 * hold(t, 0.4, 0.6, 0.68, 0.9)});
      p.neck({.up = keys(t, {{0, 0}, {0.24, 7}, {0.55, -24}, {0.8, -12}, {1.02, 10}, {1.24, 0}})}).head({.up = 9 * hold(t, 0.4, 0.55, 0.7, 0.95)});
      const double f = hold(t, 0.16, 0.4, 0.68, 0.86), h = hold(t, 0.42, 0.62, 0.8, 1.02);
      fly(p, a, "FL", hold(t, 0.14, 0.28, 0.86, 0.96), {.up = 0.23 * f, .ahead = keys(t, {{0, 0}, {0.4, 0.1}, {0.64, 0.12}, {0.9, 0.3}, {1.02, 0.12}, {1.24, 0}}), .curl = 62 * f, .flex = 118 * f});
      fly(p, a, "FR", hold(t, 0.16, 0.3, 0.95, 1.05), {.up = 0.21 * f + 0.17 * hold(t, 0.8, 0.94, 0.95, 1.05), .ahead = keys(t, {{0, 0}, {0.4, 0.14}, {0.64, 0.16}, {0.92, 0.42}, {1.04, 0.36}, {1.24, 0}}), .curl = 62 * f, .flex = 112 * f});
      fly(p, a, "H", hold(t, 0.36, 0.5, 0.98, 1.1), {.up = 0.2 * h, .ahead = keys(t, {{0, 0}, {0.22, 0.24}, {0.42, -0.5}, {0.62, -0.42}, {0.86, -0.3}, {1.1, 0.34}, {1.24, 0}}), .tip = 40 * hold(t, 0.28, 0.36, 0.36, 0.44), .curl = 56 * h});
      p.tail({.up = 22 * hold(t, 0.3, 0.5, 0.8, 1.2)});
      p.ears({.back = -12 + 34 * hold(t, 0.4, 0.6, 0.9, 1.2)});
    }, {.tempo = false, .speed = 5, .marks = {{"leap", 0.34}, {"land", 0.94}}})},
    {"Jump", clip("Jump", "move", 1.3, false, [](APose& p, double t, double, const A& a) {
      carried(p, a, ramp(t, 0.2, 0.5));
      const double v = clamp((t - 0.46) / 0.46, 0, 1), rise = 4 * v * (1 - v), crouch = hold(t, 0, 0.3, 0.36, 0.5), air = hold(t, 0.4, 0.52, 0.84, 0.93), land = hold(t, 0.88, 1.0, 1.05, 1.3), H = 0.56;
      p.y += -0.16 * crouch + H * rise - 0.13 * land;
      p.up += keys(t, {{0, 0}, {0.3, 10}, {0.48, 20}, {0.7, 0}, {0.9, -15}, {1.06, -4}, {1.3, 0}});
      p.spine({.arch = 12 * crouch + 8 * land});
      p.neck({.up = 8 * crouch - 14 * hold(t, 0.46, 0.62, 0.72, 0.9) + 6 * land});
      const double f = hold(t, 0.3, 0.54, 0.72, 0.88);
      fly(p, a, "F", air, {.up = 0.19 * f, .ahead = keys(t, {{0.3, 0}, {0.56, 0.1}, {0.86, 0.16}, {1, 0.05}, {1.3, 0}}), .curl = 56 * air, .flex = 105 * f});
      fly(p, a, "H", air, {.up = 0.1 * hold(t, 0.6, 0.74, 0.8, 0.94), .ahead = keys(t, {{0, 0}, {0.3, 0.12}, {0.52, -0.38}, {0.76, -0.14}, {0.94, 0.16}, {1.3, 0}}), .tip = 40 * hold(t, 0.38, 0.47, 0.47, 0.54), .curl = 46 * air});
      p.level(0.4);
      p.tail({.up = 18 * hold(t, 0.44, 0.66, 0.8, 1.2)});
      p.ears({.back = -10 + 26 * hold(t, 0.4, 0.55, 0.9, 1.2)});
    }, {.tempo = false, .marks = {{"leap", 0.46}, {"land", 0.92}}})},
  };
}
/** Lying, sleeping, eating, drinking. */
Named<Opt<AnimalClip>> resting() {
  return {
    {"LieDown", clip("Lie down", "rest", 2.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // the feet drawn together, the knees first, and the hindquarters let fall over to a side
      const double f = ramp(t, 0.55, 1.5), h = ramp(t, 1.15, 2.2), g = hold(t, 0, 0.5, 0.6, 1.2);
      couch(p, f, h);
      p.shift("F", {.ahead = -0.14 * g});
      p.shift("H", {.ahead = 0.16 * g});
      p.y -= 0.1 * g + 0.62 * f;
      p.up -= 15 * hold(t, 0.6, 1.25, 1.35, 2.1);
      p.neck({.up = -16 * hold(t, 0.1, 0.8, 1.3, 2.2)}).level(0.6);
      p.ears({.back = 16 * hold(t, 0.4, 0.8, 1.8, 2.4)});
    }, {.into = "Lie"})},
    {"Lie", clip("Lie", "rest", 7, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.y -= 0.62;
      couch(p, 1, 1);
      p.breathe(u * 2, 1.2);
      p.neck({.up = -6 + 3 * wave(u + 0.3), .left = 10 * wave(u)}).head({.left = 8 * wave(u), .tilt = 4 * wave(u + 0.2)});
      p.tail({.sweep = 34, .wave = 3, .at = u});
      p.ears({.back = 12 * hold(t, 1.4, 1.6, 2.6, 2.9), .turn = 30 * hold(t, 1.4, 1.6, 2.6, 2.9)}, 'R');
      p.blink(max(0.2, blinks(t, 0.7, 2.9, 4.8)));
    }, {})},
    {"GetUp", clip("Get up", "rest", 2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // the forelegs out before it first, a swing of the head, and then the whole weight heaved up behind
      const double f = 1 - ramp(t, 0.1, 0.75), h = 1 - ramp(t, 0.75, 1.5);
      couch(p, f, h);
      p.y -= 0.62 * (1 - ramp(t, 0.35, 1.45));
      p.shift("F", {.ahead = 0.3 * hold(t, 0.3, 0.75, 1, 1.6)});
      p.up += 17 * hold(t, 0.2, 0.75, 0.9, 1.45);
      p.neck({.up = keys(t, {{0, -6}, {0.35, -20}, {0.8, 14}, {1.2, -8}, {1.7, 3}, {2, 0}})}).level(0.4);
      p.ears({.back = 18 * hold(t, 0.1, 0.4, 1.2, 1.7)});
    }, {.into = "Idle"})},
    {"FallAsleep", clip("Doze off on its feet", "rest", 3, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      doze(p, keys(t, {{0, 0}, {0.8, 0.45}, {1.2, 0.3}, {2.4, 1.03}, {3, 1}}), a);
      p.blink(keys(t, {{0, 0}, {0.6, 0.7}, {1.1, 0.35}, {2, 1}}));
    }, {.into = "Sleep"})},
    {"Sleep", clip("Sleep on its feet", "rest", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      doze(p, 1, a);
      p.breathe(u * 2, 1.4);
      p.neck({.up = 1.5 * wave(u) - 5 * hold(t, 3.4, 4, 4.05, 4.4)});
      p.ears({.turn = 20 * hold(t, 2, 2.1, 2.3, 2.6)}, 'L');
      swish(p, t, 4.4, 1, 0.5);
      p.blink(1 - 0.35 * hold(t, 4, 4.2, 4.3, 4.8));
    }, {})},
    {"EatStart", clip("Head down to graze", "eat", 1.1, false, [](APose& p, double t, double, const A& a) { carried(p, a), graze(p, a, ramp(t, 0, 1.1)); }, {.into = "Eat"})},
    {"Eat", clip("Graze", "eat", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // it gathers the grass with its lip, tears it off with a jerk, and moves on a step of its muzzle
      const double pull = max(hold(t, 0.9, 1, 1.02, 1.3), hold(t, 2.4, 2.5, 2.52, 2.8), hold(t, 4.7, 4.8, 4.82, 5.1));
      graze(p, a, 1, 0.025 + 0.05 * pull);
      p.jaw(4 + 4 * wave(t * 1.5));
      p.turn("Lip", 9 * wave(t * 2.5) * (1 - pull));
      p.head({.up = 5 * pull, .left = 6 * wave(u), .tilt = 3 * wave(u * 2)});
      p.neck({.left = 12 * wave(u)});
      p.breathe(u * 3, 0.5);
      p.ears({.turn = 24 * hold(t, 1, 1.2, 1.9, 2.2)}, 'L').ears({.back = 14 * hold(t, 3.4, 3.5, 4, 4.3)}, 'R');
      swish(p, t, 0.8, 1);
      swish(p, t, 3.7, -1);
      p.blink(blinks(t, 0.6, 2.5, 4.4));
    }, {})},
    {"EatEnd", clip("Head up again", "eat", 1.1, false, [](APose& p, double t, double, const A& a) { carried(p, a), graze(p, a, 1 - ramp(t, 0, 1.1)), p.jaw(6 * wave(t * 1.8) * (1 - ramp(t, 0.8, 1.1))); }, {.into = "Idle"})},
    {"Drink", clip("Drink", "eat", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // sucked in between closed lips; the ears go with every gulp
      graze(p, a, 1, 0.03);
      const double gulp = 0.5 + 0.5 * wave(t * 1.5);
      p.jaw(2 + 2.5 * gulp);
      p.head({.up = 1.4 * gulp});
      p.ears({.back = 3 + 13 * gulp});
      p.neck({.up = 1.2 * wave(t * 1.5 + 0.2)});
      p.breathe(u * 2, 0.6);
      p.tail({.wave = 3, .at = u});
      swish(p, t, 2.2, -1, 0.7);
      p.blink(blinks(t, 1.4, 3.1));
    }, {})},
  };
}
/** What it says and feels. */
Named<Opt<AnimalClip>> feeling() {
  return {
    {"Call", clip("Neigh", "voice", 2.1, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // the head thrown up, and the whole of it shaken by the voice as it runs down
      const double k = hold(t, 0.1, 0.42, 1.35, 1.9), shake = hold(t, 0.4, 0.55, 1.2, 1.6) * wave(t * 8.5);
      p.neck({.up = 15 * k + 1.2 * shake}).head({.up = 19 * k + 1.5 * shake});
      p.up += 3.5 * k;
      p.jaw(21 * hold(t, 0.32, 0.5, 1.1, 1.55) + 3 * shake);
      p.turn("Lip", -12 * k);
      p.spine({.arch = -4 * hold(t, 0.1, 0.35, 0.4, 0.7) + 5 * hold(t, 0.5, 1.1, 1.2, 1.8)});
      p.ears({.back = -8 + 24 * hold(t, 0.4, 0.6, 1.2, 1.6)});
      p.tail({.up = 16 * k});
      p.leg("FR", {.ahead = -0.06 * k});
      p.blink(0.35 * k);
    }, {.marks = {{"call", 0.4}}})},
    {"Snort", clip("Snort", "voice", 1.5, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double b = hold(t, 0, 0.45, 0.5, 0.62), k = hold(t, 0.5, 0.58, 0.9, 1.3), r = k * wave(t * 13);
      p.breathe(0.25 * b, 2.5);
      p.neck({.up = 5 * b - 11 * k}).head({.up = 6 * b - 8 * k, .tilt = 1.6 * r});
      p.turn("Lip", -7 * r - 5 * k);
      p.jaw(3 * k + 2 * r);
      p.spine({.arch = 5 * k});
      p.ears({.back = 20 * k});
      p.blink(0.7 * hold(t, 0.5, 0.56, 0.8, 1));
    }, {.marks = {{"call", 0.52}}})},
    {"Happy", clip("Toss its head and prance", "feel", 1.7, true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 0.7);
      const double l = max(0.0, wave(u)), r = max(0.0, -wave(u));
      p.y += 0.035 * abs(wave(u));
      p.up += 5 + 2.5 * wave(u * 2 + 0.1);
      p.leg("FL", {.up = 0.32 * l, .ahead = 0.1 * l, .flat = 1 - l, .curl = 50 * l, .flex = 86 * l}).leg("FR", {.up = 0.32 * r, .ahead = 0.1 * r, .flat = 1 - r, .curl = 50 * r, .flex = 86 * r});
      p.leg("HR", {.up = 0.07 * l, .tip = 30 * l}).leg("HL", {.up = 0.07 * r, .tip = 30 * r});
      p.neck({.up = 7 + 9 * wave(u * 2 + 0.2), .left = 7 * wave(u)}).head({.up = -9 + 13 * wave(u * 2 + 0.1), .tilt = 6 * wave(u + 0.1)});
      p.tail({.up = 14, .wave = 9, .at = u * 2});
      p.ears({.back = -5 + 7 * wave(u * 2)});
    }, {})},
    {"Scared", clip("Shy at something", "feel", 2.4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a, 0.5);
      // back on its haunches with its head high, all of it trembling, ready to go
      p.z -= 0.13;
      p.y -= 0.1;
      p.up += 7;
      p.hips(9);
      p.x += 0.004 * wave(t * 12.5);
      p.leg("F", {.out = 0.06, .ahead = 0.2});
      p.leg("FR", {.up = 0.1 * hold(t, 1, 1.12, 1.2, 1.36), .ahead = 0.08, .flex = 40 * hold(t, 1, 1.12, 1.2, 1.36)});
      p.neck({.up = 14 - M(a).neck * 0.4, .left = 9 + 5 * wave(u)}).head({.up = 8 + 1.1 * wave(t * 12), .left = -14 - 4 * wave(u)});
      p.look(-9);
      p.ears({.back = -14 + 30 * hold(t, 1.5, 1.6, 1.9, 2.1)});
      p.tail({.up = -16 - M(a).tail});
      p.turn("Lip", -6);
      p.jaw(3);
      p.breathe(u * 4, 1.2);
    }, {})},
    {"Threaten", clip("Ears back and neck out", "fight", 2, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.up -= 3;
      p.neck({.up = -24 - M(a).neck, .left = 13 * wave(u)}).head({.up = 21, .left = 7 * wave(u + 0.06), .tilt = 5 * wave(u + 0.12)});
      p.jaw(5 + 5 * hold(t, 0.8, 0.9, 1, 1.15));
      p.turn("Lip", -13);
      p.ears({.back = 62});
      p.leg("FL", {.ahead = 0.08});
      p.tail({.up = 8});
      swish(p, t, 0.1, 1);
      swish(p, t, 1, -1);
      p.blink(0.25);
      p.breathe(u * 2);
    }, {})},
  };
}
/** What it does by itself and what it has learnt, and how it fights. */
Named<Opt<AnimalClip>> tricks() {
  return {
    {"Nod", clip("Nod", "tricks", 1.5, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.05, 0.3, 1.1, 1.45), n = cos(TAU * 2.1 * (t - 0.1));
      p.neck({.up = k * (2 + 13 * n)}).head({.up = k * (-4 + 12 * cos(TAU * 2.1 * (t - 0.17)))});
      p.up += 1.2 * k * n;
      p.ears({.back = 8 * k});
      p.blink(blinks(t, 0.35, 1.2));
    }, {})},
    {"PawGround", clip("Paw the ground", "tricks", 2.4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // the foot lifted, thrown out and dragged back over the ground, three times
      const double s = mod(t / 0.8, 1), up = hold(s, 0, 0.22, 0.34, 0.5), fw = keys(s, {{0, -0.16}, {0.36, 0.42}, {0.5, 0.4}, {0.86, -0.22}, {1, -0.16}});
      p.x -= 0.05;
      p.z -= 0.04;
      p.up += 2;
      p.leg("FL", {.up = 0.2 * up + 0.012, .ahead = fw, .flat = 1 - 0.8 * up, .tip = 20 * hold(s, 0.45, 0.6, 0.85, 1), .curl = 40 * up, .flex = 74 * up});
      p.neck({.up = -9 + 2.5 * wave(t / 0.8), .left = -5}).head({.up = -5 + 3 * wave(t / 0.8 + 0.2)});
      p.ears({.back = -4 + 14 * hold(t, 1.2, 1.4, 1.9, 2.1)});
      p.tail({.wave = 5, .at = u * 2});
      p.breathe(u * 2);
      p.blink(blinks(t, 1.3));
    }, {})},
    {"Kick", clip("Kick out behind", "fight", 1.25, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double w = hold(t, 0, 0.3, 0.32, 0.46), k = hold(t, 0.34, 0.46, 0.54, 0.82), land = hold(t, 0.8, 0.92, 0.96, 1.2);
      p.y += -0.07 * w + 0.1 * k - 0.06 * land;
      p.z += 0.1 * w + 0.12 * k;
      p.up += -3 * w - 21 * k;
      p.spine({.arch = 13 * w - 12 * k});
      p.neck({.up = -18 * max(w, k), .left = 12 * max(w, k)}).head({.up = 6 * k, .left = 16 * max(w, k)});
      const double s = hold(t, 0.38, 0.47, 0.5, 0.64);
      p.leg("H", {.up = 0.42 * hold(t, 0.32, 0.42, 0.62, 0.88), .ahead = 0.12 * w - 0.1 * k, .flat = 1 - k, .free = k, .joints = {lerp(2, -78, s), lerp(-34, 58, s), lerp(30, -52, s), lerp(-60, -20, s)}});
      p.ears({.back = 56 * max(w, k)});
      p.tail({.up = 34 * k});
      p.jaw(4 * k);
    }, {.marks = {{"hit", 0.48}}})},
    {"Buck", clip("Buck", "tricks", 1.5, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // a leap off all four with the back up and the head down, the heels thrown out over it, and down on stiff forelegs
      const double v = clamp((t - 0.36) / 0.44, 0, 1), rise = 0.5 * 4 * v * (1 - v), w = hold(t, 0, 0.26, 0.3, 0.42), k = hold(t, 0.46, 0.62, 0.72, 0.95), land = hold(t, 0.78, 0.9, 0.96, 1.4), air = hold(t, 0.32, 0.42, 0.74, 0.82);
      p.y += -0.14 * w + rise + 0.06 * k - 0.1 * land;
      p.up += keys(t, {{0, 0}, {0.28, 4}, {0.44, 7}, {0.68, -27}, {0.86, -14}, {1.1, 2}, {1.5, 0}});
      p.spine({.arch = 16 * w + 18 * hold(t, 0.34, 0.5, 0.8, 1.2), .left = 7 * k});
      p.neck({.up = -34 * hold(t, 0.1, 0.5, 0.8, 1.35)}).head({.up = -16 * hold(t, 0.1, 0.5, 0.8, 1.35), .tilt = 10 * k});
      fly(p, a, "F", air, {.up = 0.12 * hold(t, 0.6, 0.74, 0.77, 0.88), .ahead = 0.06 * k, .curl = 30 * air, .flex = 34 * hold(t, 0.36, 0.5, 0.55, 0.74)});
      fly(p, a, "H", max(air, hold(t, 0.4, 0.5, 0.78, 0.92)), {.ahead = 0.16 * w, .free = k, .joints = {-66, 46, -46, -24}});
      p.tail({.up = 40 * k, .sweep = 30 * k});
      p.ears({.back = 48 * hold(t, 0.1, 0.3, 0.9, 1.3)});
      p.blink(0.3 * k);
    }, {.tempo = false, .marks = {{"kick", 0.64}, {"land", 0.8}}})},
    {"Rear", clip("Rear", "fight", 2.5, false, [](APose& p, double t, double, const A& a) {
      carried(p, a, 0.4);
      const double w = hold(t, 0, 0.32, 0.36, 0.6), k = keys(t, {{0.3, 0}, {0.95, 1.04}, {1.2, 0.98}, {1.45, 1}, {2.05, 0}, {2.5, 0}}), land = hold(t, 1.98, 2.1, 2.16, 2.45), s = hold(t, 0.8, 1, 1.45, 1.7);
      p.y -= 0.12 * w + 0.09 * land;
      p.up -= 5 * w;
      p.hips(12 * w);
      p.shift("H", {.ahead = 0.14 * w});
      rear(p, k);
      // the forelegs beat the air (both have the joints that `rear` gave them in common, so what is said of one goes for the other as well)
      List<double> beat = p.legs["FL"].joints;
      beat[1] += 30 * s * wave(t * 1.9), beat[2] += 34 * s * wave(t * 1.9 - 0.15), beat[0] += 10 * s * wave(t * 1.9 + 0.1);
      beat[1] += 30 * s * wave(t * 1.9 + 0.45), beat[2] += 34 * s * wave(t * 1.9 + 0.3), beat[0] += 10 * s * wave(t * 1.9 + 0.55);
      p.leg("F", {.joints = beat});
      p.neck({.up = -8 * w - 16 * k}).head({.up = -14 * k + 8 * s, .tilt = 5 * s * wave(t)});
      p.jaw(15 * hold(t, 0.7, 0.9, 1.3, 1.6));
      p.ears({.back = 34 * hold(t, 0.2, 0.5, 1.6, 2.1)});
      p.tail({.up = 14 * k, .wave = 6, .at = t});
      p.leg("H", {.tip = 0});
    }, {.marks = {{"top", 0.95}, {"land", 2.02}}})},
    {"SwishTail", clip("Swish at the flies", "tricks", 3, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      for (const auto& [at, s] : {V2{0, 1}, {0.7, -1}, {1.5, 1.1}}) swish(p, t, at + 0.05, s, 1.15);
      p.breathe(u * 2);
      // the skin of the shoulder twitches, a hind foot stamps
      const double st = hold(t, 1.7, 1.84, 1.86, 1.95);
      p.leg("HR", {.up = 0.2 * st, .ahead = 0.05 * st, .flat = 1 - st, .curl = 30 * st});
      p.turn("LeftBlade", 0, 0, 1.6 * hold(t, 0.6, 0.65, 0.9, 1) * wave(t * 9));
      p.neck({.up = -7 * hold(t, 1.9, 2.2, 2.4, 2.9), .left = 24 * hold(t, 1.9, 2.2, 2.4, 2.9)}).head({.left = 22 * hold(t, 1.95, 2.25, 2.45, 2.9), .tilt = 9 * hold(t, 0.3, 0.4, 0.6, 0.8) * wave(t * 5)});
      p.ears({.back = 26 * hold(t, 0.2, 0.3, 0.9, 1.1), .out = 16 * hold(t, 0.3, 0.4, 0.6, 0.8) * abs(wave(t * 5))});
      p.blink(blinks(t, 0.5, 1.8));
    }, {})},
    {"Flehmen", clip("Curl its lip at a scent", "tricks", 3.2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.3, 0.95, 2.3, 2.9), s = 1 + 0.12 * wave(t * 2.4);
      p.neck({.up = 7 * k, .left = 5 * k * wave(t * 0.5)}).head({.up = 40 * k, .tilt = 5 * k});
      p.turn("Lip", -62 * hold(t, 0.55, 1, 2.2, 2.6) * s);
      p.jaw(5 * k);
      p.ears({.back = 18 * k, .out = 22 * k});
      p.blink(0.45 * k);
      p.breathe(0.6 * t, 1);
    }, {})},
    {"Roll", clip("Roll on the ground", "tricks", 5, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // down, over onto its back with its legs in the air, rubbing from side to side, and back
      const double d = hold(t, 0, 0.9, 4.1, 5), over = keys(t, {{0.7, 0}, {1.5, 95}, {1.9, 180}, {2.3, 160}, {2.7, 196}, {3.1, 164}, {3.6, 90}, {4.3, 0}}), k = smoothstep(20, 90, over);
      p.y -= 0.62 * d;
      couch(p, d, d);
      p.lie = smoothstep(0.7, 1, d);
      p.roll += over;
      // (its shoulder and its haunch stand out of the trunk it lies on)
      p.sink = 0.03 * p.lie - 0.2 * sin(clamp(over * 1.5, 0, 180) * DEG);
      p.spine({.arch = -5 * k, .left = 13 * k * wave(t * 1.25)});
      const auto q = [&](double n, double x) { return x + 13 * wave(t * 1.3 + n); };
      struct Leg { const char* id; bool fore; double n; };
      for (const auto& [id, fore, n] : {Leg{"FL", true, 0}, {"FR", true, 0.45}, {"HL", false, 0.25}, {"HR", false, 0.7}}) {
        List<double> to = fore ? List<double>{q(n, 14), q(n + 0.1, 40), q(n + 0.2, -92), -40} : List<double>{q(n, 24), q(n + 0.1, -46), q(n + 0.2, 52), -46};
        const LegPose& g = p.legs[id];
        if (g.free) for (size_t i = 0; i < to.size(); i++) to[i] = lerp(g.joints[i], to[i], k);
        p.leg(id, {.splay = g.splay * (1 - k), .free = max(k, g.free), .joints = to});
      }
      p.neck({.up = -8 * k, .left = 11 * k * wave(t * 1.25 + 0.2)}).head({.up = 9 * k});
      p.jaw(4 * k);
      p.tail({.sweep = 26 * k * wave(t * 1.25)});
      p.ears({.back = 26 * d});
      p.blink(0.6 * k);
    }, {.into = "Idle"})},
    {"Piaffe", clip("Piaffe", "tricks", "piaffe", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 0.5);
      p.y -= 0.05;
      p.up += 5;
      p.hips(11);
      p.neck({.up = 7}).head({.up = -17});
      go(p, a, "piaffe", u, {.drop = 16});
      p.shift("H", {.ahead = 0.12});
      p.tail({.wave = 7, .at = u * 2});
      p.ears({.back = 6 + 5 * wave(u * 2)});
    }, {.speed = 0})},
    {"SpanishWalk", clip("Spanish walk", "tricks", "spanish", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 0.5);
      p.neck({.up = 8}).head({.up = -11});
      go(p, a, "spanish", u);
      p.up += 4;
      // each foreleg thrown out straight and high before it is set down
      for (const char* id : {"FL", "FR"}) {
        const double at = mod(mod(u - a.gaits["spanish"].beats.at(id), 1) + 1, 1), v = clamp((at - 0.6) / 0.4, 0, 1), k = hold(v, 0.1, 0.5, 0.62, 0.98);
        LegPose& g = p.legs[id];
        g.up += 0.62 * k;
        g.ahead += 0.5 * k;
        g.flex = 80 * hold(v, 0, 0.2, 0.25, 0.5);
        g.curl *= 1 - k;
      }
      p.level(0.7);
      p.tail({.wave = 7, .at = u});
      p.ears({.back = -4});
    }, {})},
    {"Bow", clip("Bow", "tricks", 3, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // one knee under it and the other leg out ahead
      const double k = keys(t, {{0, 0}, {1, 1.04}, {1.3, 1}, {2, 1}, {2.8, 0}});
      p.up -= 21 * k;
      p.y -= 0.24 * k;
      p.z -= 0.16 * k;
      p.leg("FL", {.ahead = 0.42 * k});
      p.leg("FR", {.up = -0.04 * k + 0.12 * hold(t, 0.1, 0.4, 0.5, 0.9), .ahead = -0.16 * k, .flat = 1 - max(0.0, min(1, k)), .curl = 40 * k, .flex = 82 * max(0.0, k)});
      p.neck({.up = -10 * k}).head({.up = -24 * k});
      p.ears({.back = 10 * k});
      p.tail({.up = 10 * k});
      p.blink(0.8 * hold(t, 0.8, 1.2, 1.9, 2.2));
    }, {})},
    {"Pull", clip("Pull a load", "move", "walk", true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      // leaning into the collar: low before, the hind legs pushing from far behind
      p.y -= 0.07;
      p.up -= 5;
      p.z += 0.07;
      p.neck({.up = -15}).head({.up = -5});
      go(p, a, "walk", u, {.much = 0.72, .drop = 14});
      p.shift("*", {.ahead = -0.09});
      p.spine({.arch = 5});
      p.neck({.up = 4 * cos(TAU * 2 * (u - 0.31))});
      p.tail({.wave = 4, .at = u});
      p.ears({.back = 13});
    }, {.speed = 0.72})},
  };
}
/** Its plan's clips and its own over them, each with the hoofs under it and the hair coming after. */
Named<Opt<AnimalClip>> clips() {
  Named<Opt<AnimalClip>> all;
  for (const auto& [name, c] : QUADRUPED()) all[name] = c;
  for (const auto& some : {going(), resting(), feeling(), tricks()}) for (const auto& [name, c] : some) all[name] = c;
  for (auto& [name, c] : all) if (c) c = own(*c);
  return all;
}

// ---- its hair ---------------------------------------------------------------------------------------------------------------------------------
Skin mixSkin(const Skin& a, const Skin& b, double t) {
  Skin o = a;
  for (size_t i = 0; i < o.size(); i++) o[i] = float(o[i] * (1 - t) + b[i] * t);
  return o;
}
struct RibbonLook { double belly = 0.4, root = 0.7, thick = 0.36; };
/** One lock of a mane or a tail, a flat ribbon through points that ends in a point. */
void ribbon(Kit& k, const List<Vec3>& pts, double wide, const Vec3& out, const SkinAlong& skin, double tip, const RibbonLook& o = {}) {
  const Curve c = curve(pts);
  constexpr int n = 7;
  const List<Vec3> line = filled(n + 1, [&](int i) { return c(double(i) / n); });
  k.coat("mane", [&](Sink& sink) {
    sweep(sink, line, [&](double f) {
      const double w = wide * max(0.04, f < o.belly ? lerp(o.root, 1, sin((f / o.belly) * PI * 0.5)) : pow(1 - (f - o.belly) / (1 - o.belly), 0.75));
      return Girth(w * o.thick, w);
    }, skin, {.cols = k.n(6), .caps = true, .up = out});
  }, pts[0], tip);
}
/** The crest of the neck, from the withers (0) to the poll (1): a point of it, the way out, the way on. */
struct Ridge { Vec3 p, up, on; };
Fn<Ridge(double f)> crest(Kit& k) {
  List<Vec3> line;
  for (const char* n : {"Neck1", "Neck2", "Neck3", "Neck4"}) line.push_back(v3(k.j(n)));
  line.push_back(v3(HeadPlace(k)(0, 0.004, 0.012)));
  line.insert(line.begin(), line[0] + Vec3(0, -0.03, -0.055));
  return [&k, c = curve(line)](double f) {
    const Vec3 m = c(f), on = c(min(1, f + 0.03)).sub(c(max(0, f - 0.03))).normalize(), up(0, on.z, -on.y);
    const auto p = k.flesh.hit(m, up, 0.6, true);
    return Ridge{p ? *p : m.clone().addScaledVector(up, 0.1), up, on};
  };
}
/** A stiff brush, highest in the middle of the neck. */
void brush(Kit& k, double seed) {
  const auto at = crest(k);
  const auto neck = k.chain({"Neck1", "Neck2", "Neck3", "Neck4", "Head"});
  constexpr int n = 30;
  for (int i = 0; i < n; i++) {
    const double f = 0.06 + 0.94 * (double(i) / (n - 1));
    const auto [p, up, on] = at(f);
    const double len = 0.075 * k.b("mane") * (0.62 + 0.38 * sin(PI * clamp(f * 0.95, 0, 1))) * (0.9 + 0.2 * hash(i + seed));
    const Vec3 d = up.clone().addScaledVector(on, 0.1 + 0.12 * hash(i * 3 + seed));
    for (const double x : {-0.006, 0.006}) {
      const Vec3 a = p.clone().addScaledVector(up, -0.012).add({x, 0, 0});
      ribbon(k, {a, a.clone().addScaledVector(d, len * 0.55), a.clone().addScaledVector(d, len)}, 0.0165, {1, 0, 0}, neck(p), 0.92 + 0.25 * hash(i * 7 + x * 99), {.belly = 0.55, .thick = 0.5});
    }
  }
}
/** It falls to the left, some locks to the right, over the skin of the neck. */
void fallingMane(Kit& k, double seed) {
  const auto at = crest(k);
  const auto neck = k.chain({"Neck1", "Neck2", "Neck3", "Neck4", "Head"}), hang = k.chain({"Mane1", "Mane2", "Mane3", "Mane4"});
  const double much = k.b("mane");
  const auto lay = [&](double f, int side, double len, double wide, double lift, int i) {
    const Ridge r = at(f);
    const Vec3 &p = r.p, &up = r.up;
    constexpr int n = 6;
    const double step = len / n, back = 0.1 + 0.35 * hash(i * 1.7 + seed), sway = (hash(i * 5.1 + seed) - 0.5) * 0.5;
    const Skin w = neck(p), h = hang(p);
    List<Vec3> pts{p.clone().addScaledVector(up, -0.008)};
    Vec3 q = p.clone().addScaledVector(up, 0.006 + lift * 0.6);
    q.x += side * 0.012;
    for (int m = 0; m < n; m++) {
      pts.push_back(q);
      const double v = double(m + 1) / n;
      q.addScaledVector(Vec3(side * (m == 0 ? 0.8 : 0.12), -1, -back + sway * sin(v * 5)).normalize(), step);
      const Onto s = k.flesh.onto(q, false);
      const double off = (q - s.p).dot(s.n), want = lift + 0.005 + 0.012 * v * v;
      if (off < want || m < 3) q.copy(s.p).addScaledVector(s.n, want);
    }
    ribbon(k, pts, wide, {double(side), 0.25, 0}, [&](const Vec3& z, double u) { return mixSkin(mixSkin(w, neck(z), 0.5 * u), h, 0.75 * smoothstep(0.02, 0.32, f) * smoothstep(0.15, 1, u)); }, 0.8 + 0.55 * hash(i * 9.3 + seed));
  };
  constexpr int n = 15;
  for (int i = 0; i < n; i++) { const double f = 0.05 + 0.9 * (double(i) / (n - 1)); lay(f, 1, 0.235 * much * (0.72 + 0.4 * hash(i * 2.3 + seed)) * (0.72 + 0.28 * sin(PI * f)), 0.027, 0.002, i); }
  for (int i = 0; i < n; i++) { const bool left = hash(i * 4.1 + seed) < 0.3; lay(0.08 + 0.88 * ((i + 0.5) / n), left ? -1 : 1, (left ? 0.12 : 0.15) * much * (0.7 + 0.5 * hash(i * 6.7 + seed)), 0.02, left ? 0.002 : 0.012, i + 50); }
  for (int i = 0; i < 9; i++) lay(0.1 + 0.85 * (double(i) / 8), -1, 0.075 * much * (0.8 + 0.4 * hash(i + seed)), 0.02, 0.001, i + 90);
}
/** A unicorn's: straight, with two cords wound round it. */
void horn(Kit& k) {
  const HeadPlace P(k);
  const double hs = P.hs, L = 0.27 * hs, r = 0.0185 * hs;
  const Skin s = k.on("Head");
  const Vec3 a = v3(P(0, 0.052, 0.082)), d = v3(headAt(0, 1, 0.12)).normalize(), x{1, 0, 0}, y = Vec3().crossVectors(d, x);
  const auto at = [&](double f) { return a.clone().addScaledVector(d, L * f); };
  k.spike("horn", {a, at(0.5), at(1)}, r, s, {.tip = 0.1, .cols = 10});
  for (const double o : {0.0, PI}) sweep(k.sink("horn"), filled(61, [&](int i) {
    const double f = double(i) / 60, q = f * 26 + o, w = r * lerp(1, 0.12, pow(f, 1.25));
    return at(f).addScaledVector(x, cos(q) * w).addScaledVector(y, sin(q) * w);
  }), [&](double f) { return Girth(r * lerp(0.4, 0.06, f)); }, s, {.cols = 6, .caps = true, .up = {0, 0, 1}});
  k.anchor("hornTip", {.bone = "Head", .at = at(1), .up = d, .ahead = headAt(0, 0, 1), .r = 0.01});
}
void mane(Kit& k) {
  const HeadPlace P(k);
  const double hs = P.hs, much = k.b("mane"), seed = 40 + k.traits.seed;
  const bool upright = k.opt("mane") == "upright";
  if (upright) brush(k, seed);
  else fallingMane(k, seed);
  if (k.opt("horn") == "spiral") horn(k);
  // the forelock, between the ears down the forehead
  const double fl = upright ? 0.35 : 1;
  const Skin s0 = k.on("Head"), s1 = k.on("Forelock");
  const Vec3 up = v3(headAt(0, 1, 0));
  constexpr double xs[] = {-0.014, 0.013, -0.004, 0.005, 0.0};
  for (int i = 0; i < 5; i++) {
    const double x = xs[i], len = 0.15 * fl * min(1.25, much) * (0.75 + 0.35 * hash(i * 3 + seed)), end = x * 2.6 + (i == 4 ? 0.012 : 0);
    List<Vec3> pts{v3(P(x * 0.8, 0.05, -0.012)), v3(P(x, 0.071, 0.012))};
    for (int m = 1; m <= 4; m++)
      if (const auto q = k.flesh.hit(P(lerp(x, end, double(m) / 4), 0.01, 0.02 + (len * m) / 4), up, 0.4)) pts.push_back(q->clone().addScaledVector(up, 0.006 + 0.002 * i + 0.004 * (double(m) / 4)));
    ribbon(k, pts, 0.016 * hs * (0.8 + 0.2 * fl), up, [&](const Vec3&, double u) { return mixSkin(s0, s1, 0.8 * smoothstep(0.2, 1, u)); }, 0.85 + 0.4 * hash(i * 9 + seed));
  }
}
void tailHair(Kit& k) {
  const List<Str>& names = k.skel.roles.tail;
  const auto skin = k.chain(names);
  List<Vec3> line = mapped(names, [&](const Str& n) { return v3(k.j(n)); });
  line.push_back(line.back() + Vec3(0, -0.13 * k.b("tail"), 0.004));
  const Curve c = curve(line);
  const double seed = 70 + k.traits.seed, B = sqrt(k.b("tail"));
  const auto strand = [&](double f0, double f1, double an, double R, double wide, int i) {
    const auto out = [&](double f) {
      const Vec3 on = c(min(1, f + 0.03)).sub(c(max(0, f - 0.03))).normalize(), x{1, 0, 0}, y = Vec3().crossVectors(on, x).normalize();
      return x.clone().multiplyScalar(cos(an)).addScaledVector(y, -sin(an));
    };
    const List<Vec3> pts = filled(7, [&](int m) {
      const double u = double(m) / 6, f = lerp(f0, f1, u), r = R * (0.45 + 0.75 * sin(PI * pow(u, 0.8) * 0.72)) * (1 - 0.35 * u * u);
      return c(f).addScaledVector(out(f), r).add(Vec3(0.012 * sin(u * 5 + i * 2), 0, 0.01 * sin(u * 4 + i)).multiplyScalar(u * B));
    });
    ribbon(k, pts, wide, out(0.5), [&](const Vec3& p, double) { return skin(p); }, 0.8 + 0.5 * hash(i * 5.3 + seed), {.belly = 0.55, .root = 0.5});
  };
  if (k.opt("tail") == "tufted") {
    for (int i = 0; i < 12; i++) strand(0.5 + 0.15 * hash(i + seed), 0.86 + 0.16 * hash(i * 3 + seed), i * 2.4, 0.016 * B, 0.014 * B, i);
    return;
  }
  for (int i = 0; i < 16; i++) strand(0.02 + 0.2 * hash(i + seed), 0.82 + 0.18 * hash(i * 3 + seed), i * 2.4, 0.05 * B, 0.027 * B, i);
  for (int i = 0; i < 9; i++) strand(0.03 + 0.09 * i, 0.55 + 0.4 * hash(i * 7 + seed), i * 2.4 + 1, 0.047 * B, 0.021 * B, i + 30);
}

// ---- what it wears ----------------------------------------------------------------------------------------------------------------------------
using On = RingPoint;
struct TapeOptions { double wide = 0, thick = 0, off = 0.002; int n = 0; SkinOpt skin; bool trunk = true, free = false; };
/** A strap that lies flat on the skin along a line of places near it. Returns its points, for buckles and rings. */
List<On> tape(Kit& k, std::string_view channel, const Pts& pts, const TapeOptions& o) {
  const Curve c = curve(pts);
  const int n = o.n ? o.n : k.n(double(pts.size()) * 5);
  constexpr int count = 6;
  constexpr double prof[count][2] = {{-1, 0}, {-1, 0.75}, {-0.84, 1}, {0.84, 1}, {1, 0.75}, {1, 0}};
  const List<On> on = filled(n + 1, [&](int i) {
    const Vec3 p = c(double(i) / n);
    const Onto s = k.flesh.onto(p, o.trunk);
    return On{o.free ? p : s.p, s.n};
  });
  Floats P(count * (n + 1) * 3), H(count * (n + 1) * 3);
  List<Skin> skins;
  for (int i = 0; i <= n; i++) {
    const On& q = on[i];
    const Vec3 t = (on[min(n, i + 1)].p - on[max(0, i - 1)].p).normalize(), side = Vec3().crossVectors(q.n, t).normalize();
    for (int r = 0; r < count; r++) {
      const int m = (r * (n + 1) + i) * 3;
      q.p.clone().addScaledVector(side, (prof[r][0] * o.wide) / 2).addScaledVector(q.n, o.off + prof[r][1] * o.thick).toArray(P, m);
      q.n.toArray(H, m);
    }
    skins.push_back(o.skin ? (*o.skin)(q.p) : k.skinAt(q.p));
  }
  addGrid(k.sink(channel), count, n + 1, P, [&](int, int i) -> const Skin& { return skins[i]; }, {.hint = &H});
  return mapped(on, [&](const On& q) { return On{q.p.clone().addScaledVector(q.n, o.off + o.thick), q.n}; });
}
/** A ring of wire. */
void hoop(Kit& k, std::string_view channel, const Vec3& at, const Vec3& axis, double r, double wire, const Skin& skin) {
  const Vec3 z = axis.clone().normalize(), x = Vec3(0, 1, 0).cross(z).normalize(), y = Vec3().crossVectors(z, x);
  sweep(k.sink(channel), filled(16, [&](int i) { const double a = (double(i) / 16) * TAU; return at.clone().addScaledVector(x, cos(a) * r).addScaledVector(y, sin(a) * r); }), Girth(wire), skin, {.closed = true, .cols = 6, .up = z});
}
/** A round-headed stud. */
void stud(Kit& k, std::string_view channel, const On& q, double r, const Skin& skin, double high = 0.5) { ball(k.sink(channel), facing(q.p, q.n, {r, r, r * high}), skin, {.rows = 5, .cols = 8}); }

using SkinOf = Fn<Skin(const Vec3& p)>;
/** What lies over the haunch and the shoulder goes with them a little, or they come out through it. */
SkinOf loose(Kit& k) { return [&k](const Vec3& p) { return mixSkin(k.trunkAt(p), k.skinAt(p), 0.35); }; }
/** The same for a cloth that hangs over them: the lower, the more, most of all behind, where the thigh comes forward under it. */
SkinOf drape(Kit& k) {
  const Vec3 at = k.need("saddle").at;
  return [&k, at](const Vec3& p) { return mixSkin(k.trunkAt(p), k.skinAt(p), lerp(0.3, p.z < at.z ? 0.85 : 0.6, smoothstep(at.y - 0.05, at.y - 0.2, p.y))); };
}
/** The outline of the trunk, with its shoulders and haunches, laid flat: how far along it (`z`) and how far down from the ridge of the back (`s`, over 0 on its left); past its widest place it hangs straight down. */
class Back {
  struct Side { List<On> path; Doubles len{0}; int wide = 0; };
  double from, to;
  int n;
  List<std::array<Side, 2>> slices;

  On one(int i, double s, bool hang) const {
    const auto& [path, len, wide] = slices[i][s < 0 ? 1 : 0];
    const double d = abs(s), g = s < 0 ? -1 : 1;
    if (hang && d > len[wide]) {
      const On& e = path[wide];
      const double y = d - len[wide];
      return {e.p + Vec3(0.05 * y * g, -y, 0), Vec3(g, 0, 0).lerp(e.n, max(0.0, 1 - y * 12)).normalize()};
    }
    size_t j = 0;
    while (j + 2 < len.size() && len[j + 1] < d) j++;
    const double t = clamp((d - len[j]) / either(len[j + 1] - len[j], 1), 0, 1);
    return {path[j].p.clone().lerp(path[j + 1].p, t), path[j].n.clone().lerp(path[j + 1].n, t).normalize()};
  }

 public:
  Back(Kit& k, double from, double to, int n = 9) : from(from), to(to), n(n) {
    const List<V3> line = backLine(k, 0, 1, 12);
    constexpr int N = 44;
    for (int i = 0; i <= n; i++) {
      const double z = lerp(from, to, double(i) / n);
      size_t m = 0;
      while (m + 2 < line.size() && z > line[m + 1][2]) m++;
      const double mid = lerp(line[m][1], line[m + 1][1], clamp((z - line[m][2]) / (line[m + 1][2] - line[m][2]), 0, 1));
      const List<On> ring = k.ring({0, mid, z}, {0, 0, 1}, N, 0, true);
      std::array<Side, 2> both;
      for (const int s : {1, -1}) {
        Side& b = both[s < 0 ? 1 : 0];
        for (int j = 0; j <= N / 2; j++) b.path.push_back(ring[(N + s * j) % N]);
        for (int j = 1; j <= N / 2; j++) {
          b.len.push_back(b.len[j - 1] + b.path[j].p.distanceTo(b.path[j - 1].p));
          if (b.path[j].p.x * s > b.path[b.wide].p.x * s + 1e-5) b.wide = j;
        }
      }
      slices.push_back(both);
    }
  }
  double z(double f) const { return lerp(from, to, f); }
  On at(double z, double s, bool hang = false) const {
    const double f = clamp((z - from) / (to - from), 0, 1) * n;
    const int i = min(n - 1, toInt(floor(f)));
    On a = one(i, s, hang);
    const On b = one(i + 1, s, hang);
    a.p.lerp(b.p, f - i);
    a.p.z = z;
    a.n.lerp(b.n, f - i).normalize();
    return a;
  }
};
struct PanelOptions { bool hang = false; Str hem; double hemWide = 0; SkinOf skin; };
/** A piece of leather, cloth or plate on the back: `fn` says for its two ways (0 to 1 each) where it lies (`z`, `s`) and how high over the skin; its edges go down by `thick`. Returns its points. */
List<List<On>> panel(Kit& k, const Back& m, std::string_view channel, const Fn<V3(double a, double b)>& fn, int na, int nb, double thick, const PanelOptions& o = {}) {
  const int R = na + 3, C = nb + 3;
  const SkinOf w = o.skin ? o.skin : loose(k);
  Floats P(R * C * 3), H(R * C * 3);
  List<Skin> skins;
  List<List<On>> out;
  for (int i = 0; i < R; i++) {
    List<On> row;
    for (int j = 0; j < C; j++) {
      const bool rim = i == 0 || j == 0 || i == R - 1 || j == C - 1;
      const auto [z, s, up] = fn(clamp(double(i - 1) / na, 0, 1), clamp(double(j - 1) / nb, 0, 1));
      const On q = m.at(z, s, o.hang);
      const Vec3 p = q.p.clone().addScaledVector(q.n, rim ? up - thick : up);
      p.toArray(P, (i * C + j) * 3);
      q.n.toArray(H, (i * C + j) * 3);
      skins.push_back(w(q.p));
      if (!rim) row.push_back({p, q.n});
    }
    if (!row.empty()) out.push_back(row);
  }
  addGrid(k.sink(channel), R, C, P, [&](int i, int j) -> const Skin& { return skins[i * C + j]; }, {.hint = &H});
  if (!o.hem.empty()) {
    // round it: along its first row, down its far side, back along the last row and up again
    List<Vec3> edge;
    const auto put = [&](const On& q) { edge.push_back(q.p.clone().addScaledVector(q.n, -thick * 0.4)); };
    for (const On& q : out[0]) put(q);
    for (size_t i = 1; i < out.size(); i++) put(out[i][nb]);
    for (int j = nb - 1; j >= 0; j--) put(out[na][j]);
    for (int i = na - 1; i >= 1; i--) put(out[i][0]);
    sweep(k.sink(o.hem), edge, Girth(o.hemWide), [&](const Vec3& p, double) { return w(p); }, {.closed = true, .cols = 6});
  }
  return out;
}
/** Stirrups on their leathers, and where a rider's feet are. */
void stirrups(Kit& k, const Back& m, double z, double from, double off, double wide, const Fn<void(const Vec3& at, const Skin& skin)>& draw) {
  k.sides([&](int s, const Str& side) {
    const Anchor& g = k.need("girth");
    const double low = g.at.y - g.r * 0.95;
    List<Vec3> pts;
    On last = m.at(z, from * s);
    for (int i = 0; i <= 5; i++) {
      const On q = m.at(z - 0.012 * (double(i) / 5), s * (from + 0.055 * i), true);
      if (q.p.y < low + 0.05) break;
      last = q;
      pts.push_back(q.p.clone().addScaledVector(q.n, off));
    }
    const Vec3 foot(last.p.x + s * (off + 0.012), low, z - 0.012);
    const Skin skin = k.on("Body");
    pts.push_back(foot + Vec3(0, 0.05, 0));
    tape(k, "leather", pts, {.wide = wide, .thick = 0.005, .off = 0, .n = 12, .skin = skin, .free = true});
    draw(foot, skin);
    k.anchor("stirrup" + side, {.bone = "Body", .at = foot, .up = {0, 1, 0}, .r = 0.03});
  });
}
/** A line of places, one after another. */
List<V3> joined(std::initializer_list<List<V3>> all) {
  List<V3> out;
  for (const List<V3>& l : all) out.insert(out.end(), l.begin(), l.end());
  return out;
}
/** The places of the head all its straps go by: under the cheek to the bit, behind the ears, before them. */
struct Headstall {
  HeadPlace P;
  Vec3 along, up;
  double hs;
  Skin H;
  explicit Headstall(const Kit& k) : P(k), along(headAt(0, 0, 1)), up(headAt(0, 1, 0)), hs(P.hs), H(k.on("Head")) {}
  /** From ear to ear over the poll. */
  List<V3> poll() const { return {P(0.045, 0.02, -0.012), P(0.03, 0.06, -0.024), P(0, 0.075, -0.03), P(-0.03, 0.06, -0.024), P(-0.045, 0.02, -0.012)}; }
  List<V3> cheek(int s, double end = 0.272) const { return {P(0.036 * s, -0.018, end), P(0.042 * s, -0.014, 0.2), P(0.056 * s, -0.012, 0.12), P(0.055 * s, -0.004, 0.05), P(0.048 * s, 0.012, 0.004)}; }
  /** From one cheek over the poll to the other. */
  List<V3> over(double end = 0.272) const {
    List<V3> back = cheek(-1, end);
    std::reverse(back.begin(), back.end());
    return joined({cheek(1, end), poll(), back});
  }
};
/** The strap round the throat, from ear to ear. */
void lash(Kit& k, std::string_view channel, double wide, double thick) {
  const Headstall h(k);
  k.strap(channel, h.P(0, -0.03, 0.03), h.along.clone().addScaledVector(h.up, 0.95), {.wide = wide, .thick = thick, .off = 0.003, .arc = V2{42, 318}, .skin = [&](const Vec3& p) { return mixSkin(h.H, k.trunkAt(p), 0.4); }});
}
/** A cloth's hem cut into scallops: how far in from it at `u`. */
double scallop(double u, double n, double deep) { return deep * (1 - abs(sin(u * n * PI))); }
/** The place on a strap a share `f` of the way round it. */
const On& part(const List<On>& strap, double f) { return strap[toInt(round(double(strap.size()) * f))]; }

void saddle(Kit& k) {
  const double z0 = k.need("saddle").at.z, W = k.need("saddle").r / 0.14, D = 0.34 * W, padT = 0.009;
  const Back m(k, z0 - 0.17, z0 + 0.16);
  panel(k, m, "pad", [&](double a, double b) -> V3 { const double s = lerp(-1, 1, b), f = abs(s); return {z0 + lerp(-0.14, 0.13, a) + 0.03 * f * f, s * D * 0.86, padT + 0.003 * sin(a * 30) * sin(f * 26)}; }, 14, 26, padT, {.hem = "hem", .hemWide = 0.0065});
  // the flaps, cut forward for the knee
  for (const int s : {1, -1}) panel(k, m, "leather", [&](double a, double b) -> V3 {
    const double w = sqrt(sin(PI * clamp(0.12 + 0.76 * b, 0, 1)));
    return {z0 + 0.022 * W + 0.035 * b * W + (a - 0.5) * 0.185 * W * (0.78 + 0.32 * w) * (b > 0.75 ? sqrt(max(0.12, 1 - pow((b - 0.75) / 0.25, 2))) : 1), s * lerp(0.05, 0.28, b) * W, padT + 0.009 + 0.006 * smoothstep(0.75, 0.95, a) * smoothstep(0.35, 0.6, b)};
  }, 9, 12, 0.007);
  // the seat: a dip between the pommel and the cantle
  panel(k, m, "seat", [&](double a, double b) -> V3 {
    const double s = lerp(-1, 1, b), high = keys(a, {{0, 0.068}, {0.14, 0.066}, {0.5, 0.026}, {0.86, 0.044}, {1, 0.05}}), half = W * keys(a, {{0, 0.055}, {0.18, 0.112}, {0.4, 0.1}, {0.75, 0.05}, {1, 0.034}});
    return {z0 + W * lerp(-0.135, 0.115, a) + W * 0.02 * s * s * (a < 0.5 ? 1 : -0.6), s * half, padT + 0.004 + high * pow(1 - 0.86 * s * s, 0.6)};
  }, 16, 12, 0.012);
  const List<On> belt = k.strap("leather", Vec3(0, k.need("girth").at.y, z0 + 0.045 * W), {0, 0, 1}, {.wide = 0.044, .thick = 0.007, .off = 0.002, .arc = V2{66, 294}});
  for (const double f : {0.09, 0.91}) buckle(k, "metal", part(belt, f), 0.032, {0, 1, 0}, SkinAt(k.trunkAt(part(belt, f).p)));
  stirrups(k, m, z0 + 0.03 * W, 0.075 * W, padT + 0.02, 0.018, [&](const Vec3& at, const Skin& skin) {
    const auto o = [&](double x, double y) { return at + Vec3(0, y, x); };
    sweep(k.sink("metal"), {o(-0.029, 0), o(-0.028, 0.022), o(-0.018, 0.046), o(0, 0.056), o(0.018, 0.046), o(0.028, 0.022), o(0.029, 0)}, Girth(0.0036), skin, {.cols = 6, .caps = true, .up = {1, 0, 0}});
    box(k.sink("metal"), Mat4().setPosition(at), {0.03, 0.006, 0.062}, skin);
  });
  k.anchor("rider", {.bone = "Body", .at = m.at(z0 - 0.005, 0).p + Vec3(0, padT + 0.03, 0), .r = 0.1});
}
void western(Kit& k) {
  const double z0 = k.need("saddle").at.z - 0.01, W = k.need("saddle").r / 0.14, T = 0.01;
  const Back m(k, z0 - 0.2, z0 + 0.17);
  panel(k, m, "blanket", [&](double a, double b) -> V3 { return {z0 + lerp(-0.18, 0.145, a), lerp(-1, 1, b) * 0.28 * W, T}; }, 14, 24, T, {.hem = "hem", .hemWide = 0.0075});
  const auto skirt = panel(k, m, "leather", [&](double a, double b) -> V3 { const double s = lerp(-1, 1, b), e = smoothstep(0.8, 1, abs(s)); return {z0 + lerp(-0.165 + 0.03 * e, 0.12 - 0.03 * e, a), s * 0.215 * W, T + 0.009}; }, 14, 20, 0.008);
  for (size_t i = 1; i + 1 < skirt.size(); i += 2) for (const size_t j : {size_t(1), skirt[0].size() - 2}) stud(k, "metal", skirt[i][j], 0.0036, k.trunkAt(skirt[i][j].p));
  panel(k, m, "seat", [&](double a, double b) -> V3 {
    const double s = lerp(-1, 1, b), high = keys(a, {{0, 0.105}, {0.1, 0.1}, {0.36, 0.036}, {0.62, 0.03}, {0.86, 0.066}, {1, 0.06}}), half = W * keys(a, {{0, 0.09}, {0.16, 0.118}, {0.45, 0.098}, {0.8, 0.08}, {1, 0.066}});
    return {z0 + W * lerp(-0.135, 0.1, a) + W * 0.022 * s * s * (a < 0.5 ? 1 : -0.8), s * half, T + 0.01 + high * pow(1 - 0.86 * s * s, 0.55)};
  }, 18, 12, 0.014);
  // the horn
  const Skin b = k.on("Body");
  const Vec3 h0 = m.at(z0 + W * 0.082, 0).p + Vec3(0, T + 0.07, 0), h1 = h0 + Vec3(0, 0.05, 0.012);
  k.spike("leather", {h0, h0.clone().lerp(h1, 0.5), h1}, 0.0135, b, {.tip = 0.8, .cols = 10});
  ball(k.sink("seat"), facing(h1, {0, 1, 0.22}, {0.026, 0.026, 0.009}), b, {.rows = 6, .cols = 14});
  // the fenders, wide leather for the rider's leg, and stirrups of bent wood
  for (const int s : {1, -1}) panel(k, m, "leather", [&](double a, double c) -> V3 { return {z0 + 0.012 + (a - 0.5) * 0.1 * W * (0.55 + 0.55 * sin(PI * clamp(0.1 + c * 0.85, 0, 1))), s * lerp(0.08, 0.3, c) * W, T + 0.021}; }, 6, 12, 0.007, {.hang = true});
  stirrups(k, m, z0 + 0.024, 0.1 * W, T + 0.026, 0.026, [&](const Vec3& at, const Skin& skin) {
    const auto o = [&](double x, double y) { return at + Vec3(0, y, x); };
    sweep(k.sink("wood"), {o(-0.028, 0.004), o(-0.034, 0.028), o(-0.022, 0.054), o(0, 0.06), o(0.022, 0.054), o(0.034, 0.028), o(0.028, 0.004)}, Girth(0.0045, 0.02), skin, {.cols = 8, .caps = true, .up = {0, 1, 0}});
    box(k.sink("wood"), Mat4().setPosition(at), {0.044, 0.011, 0.066}, skin);
  });
  const List<On> belt = k.strap("hem", Vec3(0, k.need("girth").at.y, z0 + 0.075 * W), {0, 0, 1}, {.wide = 0.05, .thick = 0.009, .off = 0.002, .arc = V2{74, 286}});
  for (const On* q : {&belt[1], &belt[belt.size() - 2]}) hoop(k, "metal", (q->p + Vec3(0, 0.012, 0)).addScaledVector(q->n, 0.012), q->n, 0.02, 0.0035, k.trunkAt(q->p));
  // a coil of rope by the horn
  const On c = m.at(z0 + 0.075 * W, -0.14 * W);
  const Vec3 x{0, 0, 1}, y = Vec3().crossVectors(c.n, x);
  sweep(k.sink("hem"), filled(61, [&](int i) {
    const double q = (double(i) / 60) * TAU * 4, r = 0.04 + 0.0035 * sin(i * 1.7);
    return c.p.clone().addScaledVector(c.n, 0.034 + 0.0025 * (double(i) / 15)).addScaledVector(x, cos(q) * r).addScaledVector(y, sin(q) * r * 1.15 - 0.035);
  }), Girth(0.0042), b, {.cols = 6, .caps = true, .up = c.n});
  k.anchor("rider", {.bone = "Body", .at = m.at(z0 - 0.01, 0).p + Vec3(0, T + 0.042, 0), .r = 0.1});
}
void panniers(Kit& k) {
  const double z0 = k.need("saddle").at.z - 0.02, W = k.need("saddle").r / 0.14, T = 0.012;
  const Back m(k, z0 - 0.17, z0 + 0.15);
  const Skin b = k.on("Body");
  panel(k, m, "blanket", [&](double a, double c) -> V3 { return {z0 + lerp(-0.155, 0.13, a), lerp(-1, 1, c) * 0.26 * W, T}; }, 12, 22, T, {.hem = "hem", .hemWide = 0.007});
  // two pairs of crossed boards on two long ones
  for (const double z : {z0 + 0.085, z0 - 0.105}) for (const int e : {-1, 1}) {
    const On a = m.at(z, -e * 0.13 * W);
    const Vec3 from = a.p.clone().addScaledVector(a.n, T + 0.008), d(e * 0.055 * W, m.at(z, 0).p.y + 0.068, z);
    sweep(k.sink("wood"), {from, from.clone().lerp(d, 0.5), d}, Girth(0.0075, 0.017), b, {.cols = 8, .caps = true, .up = {0, 0, double(e)}});
  }
  for (const int s : {1, -1}) panel(k, m, "wood", [&](double a, double c) -> V3 { return {z0 - 0.01 + lerp(-0.13, 0.125, a), s * lerp(0.075, 0.13, c) * W, T + 0.011}; }, 8, 3, 0.01);
  k.sides([&](int s) {
    const On h = m.at(z0 - 0.01, s * 0.24 * W, true);
    const double R = 0.078 * sqrt(W), H = 0.19;
    const Vec3 c(h.p.x + s * (R + 0.018), h.p.y - 0.035, z0 - 0.01);
    lathe(k.sink("wicker"), {{0.001, -H * 0.5}, {R * 0.74, -H * 0.5}, {R * 0.8, -H * 0.44}, {R * 0.9, -H * 0.1}, {R, H * 0.3}, {R * 1.04, H * 0.5}, {R * 0.94, H * 0.5}, {R * 0.86, H * 0.2}, {0.001, H * 0.16}}, Mat4().makeScale(1, 1, 1.42).setPosition(c), b, {.cols = k.n(22)});
    for (const auto& [y, f, w] : {V3{0.5, 1.0, 0.0095}, {0.16, 0.985, 0.0055}, {-0.2, 0.9, 0.0055}, {-0.47, 0.79, 0.007}}) {
      List<Vec3> rim;
      for (int i = 0; i < 24; i++) rim.push_back({c.x + cos((double(i) / 24) * TAU) * R * f, c.y + H * y, c.z + sin((double(i) / 24) * TAU) * R * f * 1.42});
      sweep(k.sink("rim"), rim, Girth(w), b, {.closed = true, .cols = 6});
    }
    // apples
    for (int i = 0; i < 9; i++) {
      const double q = i * 2.4, f = i ? 0.62 * R * sqrt(double(i % 5) / 5 + 0.2) : 0;
      k.bead("load", Vec3(c.x + cos(q) * f, c.y + H * 0.36 + 0.014 * (i % 3), c.z + sin(q) * f * 1.35), 0.0245, b, {.rows = 7, .cols = 10});
    }
    for (const double z : {z0 + 0.085, z0 - 0.105}) {
      const Vec3 top = m.at(z, 0).p + Vec3(s * 0.03 * W, 0.055, 0), out(c.x + s * R * 0.55, c.y + H * 0.5, z), low(c.x + s * R * 1.0, c.y - H * 0.1, z * 0.9 + c.z * 0.1);
      sweep(k.sink("leather"), {top, Vec3((top.x + out.x) / 2, (top.y + out.y) / 2 + 0.012, z), out, low}, Girth(0.0035, 0.011), b, {.cols = 8, .caps = true, .up = {double(s), 0.4, 0}});
    }
  });
  const List<On> belt = k.strap("leather", Vec3(0, k.need("girth").at.y, z0 + 0.075), {0, 0, 1}, {.wide = 0.036, .thick = 0.006, .off = 0.002, .arc = V2{60, 300}});
  buckle(k, "metal", belt[2], 0.03, {0, 1, 0}, SkinAt(k.trunkAt(belt[2].p)));
}
void saddlebags(Kit& k) {
  const double z1 = k.need("saddle").at.z - 0.225, W = k.need("saddle").r / 0.14;
  const Back m(k, z1 - 0.09, z1 + 0.09, 5);
  panel(k, m, "leather", [&](double a, double b) -> V3 { return {z1 + lerp(-0.045, 0.05, a), lerp(-1, 1, b) * 0.19 * W, 0.006}; }, 5, 20, 0.006);
  // the bag swells out of its own back; the flap lies over it
  const auto bulge = [](double a, double b) { return 0.012 + 0.052 * pow(sin(PI * clamp(a, 0, 1)), 0.45) * pow(sin(PI * clamp(0.1 + 0.86 * b, 0, 1)), 0.5); };
  for (const int s : {1, -1}) {
    panel(k, m, "leather", [&](double a, double b) -> V3 { return {z1 + (a - 0.5) * 0.155, s * lerp(0.12, 0.31, b) * W, bulge(a, b)}; }, 10, 12, 0.02, {.hang = true});
    panel(k, m, "strap", [&](double a, double b) -> V3 { return {z1 + (a - 0.5) * 0.162, s * (lerp(0.112, 0.225, b) - 0.03 * b * pow(2 * a - 1, 2)) * W, bulge(lerp(0.03, 0.97, a), 0.6 * b + 0.02) + 0.006}; }, 10, 8, 0.006, {.hang = true});
    for (const double a : {0.24, 0.76}) {
      const List<Vec3> pts = mapped(List<double>{0.42, 0.55, 0.68, 0.8}, [&](double b) { const On q = m.at(z1 + (a - 0.5) * 0.155, s * lerp(0.12, 0.31, b) * W, true); return q.p.clone().addScaledVector(q.n, bulge(a, b) + 0.009); });
      const Vec3 at = tape(k, "strap", pts, {.wide = 0.015, .thick = 0.004, .off = 0, .n = 6, .skin = k.trunkAt, .free = true})[3].p;
      buckle(k, "metal", {at, {double(s), 0, 0}}, 0.019, {0, 1, 0}, SkinAt(k.trunkAt(at)));
    }
  }
  const Vec3 c = m.at(z1 + 0.0, 0).p + Vec3(0, 0.04, 0);
  const Skin b = k.trunkAt(c);
  sweep(k.sink("roll"), filled(9, [&](int i) { const double x = ((double(i) / 8) * 2 - 1) * 0.15 * W; return Vec3(c.x + x, c.y - 1.6 * x * x / W, c.z); }), Girth(0.034), b, {.cols = 14, .caps = true, .up = {0, 1, 0}});
  for (const double x : {-0.075, 0.075}) sweep(k.sink("strap"), filled(16, [&](int i) { return Vec3(x * W, c.y - 1.6 * x * x * W + cos((double(i) / 16) * TAU) * 0.0365, c.z + sin((double(i) / 16) * TAU) * 0.0365); }), Girth(0.003, 0.008), b, {.closed = true, .cols = 6, .up = {1, 0, 0}});
  k.strap("strap", Vec3(0, k.need("girth").at.y + 0.02, z1 + 0.03), {0, 0, 1}, {.wide = 0.024, .thick = 0.005, .arc = V2{85, 275}});
}
void rug(Kit& k) {
  const V3 sh = k.j("LeftUpperArm");
  const Back m(k, k.j("Hips")[2] - 0.13, sh[2] - 0.0, 14);
  const double D = 0.44 * min(1.25, k.need("girth").r / 0.13), T = 0.011;
  const auto out = panel(k, m, "cloth", [&](double a, double b) -> V3 {
    const double s = lerp(-1, 1, b), f = abs(s);
    return {m.z(a) + 0.02 * f * (a > 0.9 ? 1 : 0), s * D * (1 - 0.1 * smoothstep(0.82, 1, a) * 1), T + 0.003 * max(cos(a * 38), cos(f * 24)) + 0.03 * exp(-pow((a - 0.32) / 0.22, 2)) * smoothstep(0.3, 0.6, f)};
  }, 26, 32, T, {.hang = true, .hem = "hem", .hemWide = 0.008, .skin = drape(k)});
  // over the breast, two straps
  const List<On>& last = out.back();
  const double nb = double(last.size()) - 1;
  for (const double u : {0.24, 0.4}) {
    const Vec3 &a = last[toInt(round(nb * (1 - u * 0.62)))].p, &b = last[toInt(round(nb * u * 0.62))].p;
    const double y = (a.y + b.y) / 2;
    const auto f = k.flesh.hit({0, y - 0.01, sh[2] - 0.05}, {0, 0, 1}, 0.6, true);
    if (!f) continue;
    const List<On> t = tape(k, "strap", {a, Vec3(a.x * 0.72, y - 0.004, lerp(a.z, f->z, 0.72)), *f + Vec3(0, 0, 0.004), Vec3(b.x * 0.72, y - 0.004, lerp(b.z, f->z, 0.72)), b}, {.wide = 0.026, .thick = 0.006, .off = 0.006, .skin = k.trunkAt});
    buckle(k, "metal", part(t, 0.4), 0.03, {1, 0, 0}, SkinAt(k.trunkAt(part(t, 0.4).p)));
  }
  const Anchor g = k.need("girth");
  for (const double dz : {-0.02, -0.17}) k.strap("strap", Vec3(0, g.at.y + 0.01, g.at.z + dz), {0, 0, 1}, {.wide = 0.026, .thick = 0.005, .off = T + 0.006, .arc = V2{128, 232}});
}
void caparison(Kit& k) {
  const V3 sh = k.j("LeftUpperArm");
  const double z1 = k.j("Hips")[2] - 0.155, z2 = sh[2] + 0.03, long_ = k.need("saddle").at.y - 0.24, T = 0.015, mid = lerp(z1, z2, 0.5);
  const Back m(k, z1, z2, 14);
  const SkinOf hangs = drape(k);
  // four quarters, each a piece of its own, their hems in scallops
  for (const int s : {1, -1}) for (const int h : {0, 1}) panel(k, m, (s > 0) == (h == 0) ? "cloth" : "other", [&](double a, double b) -> V3 {
    const double z = h ? lerp(mid, z2, a) : lerp(z1, mid, a), u = (z - z1) / (z2 - z1);
    return {z, s * (b * (long_ - scallop(u, 9, 0.045)) + 0.0004), T + 0.02 * smoothstep(0.5, 1, b) + 0.008 * sin(u * 40) * smoothstep(0.4, 1, b) + 0.014 * h * exp(-pow((a - 0.9) / 0.14, 2)) * smoothstep(0.2, 0.5, b) + 0.034 * h * smoothstep(0.3, 0.62, a) * (1 - smoothstep(0.25, 0.5, b)) + 0.034 * (1 - h) * exp(-pow((a - 0.6) / 0.35, 2)) * smoothstep(0.15, 0.5, b)};
  }, 18, 18, T, {.hang = true, .skin = hangs});
  sweep(k.sink("hem"), filled(24, [&](int i) { const On q = m.at(m.z(double(i) / 23), 0); return q.p.clone().addScaledVector(q.n, T + 0.002); }), Girth(0.0055), [&](const Vec3& p, double) { return k.trunkAt(p); }, {.cols = 6, .caps = true});
  for (const int s : {1, -1}) sweep(k.sink("hem"), filled(73, [&](int i) { const double u = double(i) / 72; const On q = m.at(m.z(u), s * (long_ - scallop(u, 9, 0.045)), true); return q.p.clone().addScaledVector(q.n, T + 0.02 + 0.008 * sin(u * 40)); }), Girth(0.006), [&](const Vec3& p, double) { return hangs(p); }, {.cols = 6, .caps = true});
  // the neck, its own two halves, and a bib over the breast
  const auto at = crest(k);
  const auto neck = k.chain({"Chest", "Neck1", "Neck2", "Neck3", "Neck4", "Head"});
  constexpr int nb = 12, rows = 14;
  for (const int s : {1, -1}) {
    Floats P((rows + 1) * (nb + 1) * 3), H((rows + 1) * (nb + 1) * 3);
    List<Skin> skins;
    List<Vec3> hem;
    for (int i = 0; i <= rows; i++) {
      const double f = -0.02 + 0.88 * (double(i) / rows), far = lerp(0.3, 0.115, f);
      const Ridge c = at(f);
      const Vec3 under = c.p.clone().addScaledVector(c.up, -0.1);
      for (int j = 0; j <= nb; j++) {
        const double v = double(j) / nb, an = v * PI;
        const Vec3 d = c.up.clone().multiplyScalar(cos(an)).add({s * sin(an), 0, 0});
        const auto on = k.flesh.hit(under, d, 0.6, true);
        const Vec3 at0 = on ? *on : under;
        const bool out = at0.distanceTo(under) > far;
        const Vec3 q = out ? under.clone().addScaledVector(d, far) : at0, n = out ? d : k.flesh.normal(q, {}, true);
        const Vec3 p = q.clone().addScaledVector(n, T + 0.012 + 0.022 * sin(PI * clamp(v * 1.25, 0, 1)) + (s > 0 ? 0.014 * (1 - smoothstep(0.25, 0.5, v)) : 0)).addScaledVector(c.up, 0.012 * (1 - v));
        const int o = (i * (nb + 1) + j) * 3;
        p.toArray(P, o);
        n.toArray(H, o);
        skins.push_back(neck(q));
        if (i == rows) hem.push_back(p);
      }
    }
    addGrid(k.sink(s > 0 ? "other" : "cloth"), rows + 1, nb + 1, P, [&](int i, int j) -> const Skin& { return skins[i * (nb + 1) + j]; }, {.hint = &H});
    sweep(k.sink("hem"), hem, Girth(0.006), [&](const Vec3& p, double) { return neck(p); }, {.cols = 6, .caps = true});
  }
  for (const int s : {1, -1}) {
    constexpr int R = 12, C = 10;
    Floats P((R + 1) * (C + 1) * 3), H((R + 1) * (C + 1) * 3);
    List<Skin> skins;
    List<Vec3> hem;
    for (int i = 0; i <= R; i++) for (int j = 0; j <= C; j++) {
      const double u = double(i) / R, v = double(j) / C, y = lerp(sh[1] + 0.25, sh[1] - 0.13 + scallop(v + 0.0, 1.5, 0.03), u), an = v * 112 * DEG;
      const Vec3 d(s * sin(an), 0, cos(an)), c(0, max(y, sh[1] - 0.03), sh[2] - 0.1);
      const auto on = k.flesh.hit(c, d, 0.6);
      const Vec3 q = on ? *on : c;
      Vec3 p = q.clone().addScaledVector(d, T + (0.014 + 0.012 * u) * smoothstep(0, 0.4, u) - 0.02 * smoothstep(0.86, 1, v));
      p.y = y;
      const int o = (i * (C + 1) + j) * 3;
      p.toArray(P, o);
      d.toArray(H, o);
      skins.push_back(k.trunkAt(q));
      if (i == R && j < C * 0.75) hem.push_back(p);
    }
    addGrid(k.sink(s > 0 ? "other" : "cloth"), R + 1, C + 1, P, [&](int i, int j) -> const Skin& { return skins[i * (C + 1) + j]; }, {.hint = &H});
    sweep(k.sink("hem"), hem, Girth(0.006), [&](const Vec3& p, double) { return k.trunkAt(p); }, {.cols = 6, .caps = true});
  }
}
void barding(Kit& k) {
  const double z1 = k.j("Hips")[2] - 0.15, zs = k.need("saddle").at.z, W = k.need("saddle").r / 0.14;
  const Back m(k, z1, zs + 0.14, 12);
  const auto trunk = [&](const Vec3& p, double) { return k.trunkAt(p); };
  // the crupper: five lames from the loin to the tail, each over the next
  constexpr int N = 5;
  const double z0 = zs - 0.165, band = (z0 - z1) / N;
  for (int i = 0; i < N; i++) {
    const double a0 = z0 - i * band, reach = (0.36 + 0.05 * sin((double(i) / (N - 1)) * PI)) * W;
    const auto out = panel(k, m, "steel", [&](double a, double b) -> V3 { const double s = lerp(-1, 1, b); return {a0 - band * 1.18 * a + 0.018 * s * s, s * reach, 0.013 + 0.007 * (1 - a) + 0.005 * pow(1 - abs(s), 8)}; }, 4, 24, 0.006, {.hang = true});
    for (size_t j = 2; j < out[0].size(); j += 5) stud(k, "brass", out[1][j], 0.0052, k.trunkAt(out[1][j].p));
    for (const size_t e : {size_t(0), out[0].size() - 1}) sweep(k.sink("brass"), mapped(out, [&](const List<On>& r) { return r[e].p; }), Girth(0.005), trunk, {.cols = 6, .caps = true});
  }
  // the peytral: plates round the breast from one shoulder to the other
  const V3 sh = k.j("LeftUpperArm");
  const auto ring = [&](double y, double an, double off) {
    const Vec3 d(sin(an), 0, cos(an)), c(0, y, sh[2] - 0.12);
    const auto on = k.flesh.hit(c, d, 0.6);
    const Vec3 q = on ? *on : c, n = k.flesh.normal(q).setY(0).lerp(d, 0.35).normalize();
    return On{q.clone().addScaledVector(n, off), n};
  };
  for (int i = 0; i < 4; i++) {
    const double y0 = sh[1] + 0.085 - i * 0.052;
    constexpr int C = 26;
    Floats P(4 * (C + 1) * 3), H(4 * (C + 1) * 3);
    List<Skin> skins;
    List<On> line;
    const V2 rows[] = {{y0, 0.012}, {y0, 0.018}, {y0 - 0.06, 0.028}, {y0 - 0.06, 0.02}};
    for (int r = 0; r < 4; r++) for (int j = 0; j <= C; j++) {
      const double an = lerp(-1, 1, double(j) / C) * (104 - 6 * i) * DEG;
      const On q = ring(rows[r][0], an, rows[r][1] + 0.01 * exp(-pow(an / 0.12, 2)));
      const int o = (r * (C + 1) + j) * 3;
      Vec3(q.p.x, q.p.y - 0.012 * cos(an), q.p.z).toArray(P, o);
      q.n.toArray(H, o);
      skins.push_back(k.trunkAt(q.p));
      if (r == 1 && j % 4 == 1) line.push_back({(q.p + Vec3(0, -0.016, 0)).addScaledVector(q.n, 0.002), q.n});
    }
    addGrid(k.sink("steel"), 4, C + 1, P, [&](int r, int j) -> const Skin& { return skins[r * (C + 1) + j]; }, {.hint = &H});
    for (const On& q : line) stud(k, "brass", q, 0.0052, k.trunkAt(q.p));
  }
  const On boss = ring(sh[1] + 0.03, 0, 0.034);
  stud(k, "brass", boss, 0.03, k.trunkAt(boss.p), 0.55);
  stud(k, "leather", {boss.p.clone().addScaledVector(boss.n, 0.012), boss.n}, 0.0125, k.trunkAt(boss.p), 0.6);
  // straps from one to the other along the flank, and over the withers
  for (const int s : {1, -1}) {
    List<Vec3> line{ring(sh[1] + 0.05, s * 100 * DEG, 0.006).p};
    for (const double z : {0.13, 0.03, -0.08, -0.17}) line.push_back(m.at(zs + z, s * 0.235 * W).p);
    tape(k, "leather", line, {.wide = 0.024, .thick = 0.006, .off = 0.004, .skin = k.trunkAt, .trunk = false});
  }
  const double w = k.need("withers").at.z;
  List<Vec3> line{ring(sh[1] + 0.08, 98 * DEG, 0.006).p};
  for (const double s : {0.16, 0.08, 0.0, -0.08, -0.16}) line.push_back(m.at(w, s).p);
  line.push_back(ring(sh[1] + 0.08, -98 * DEG, 0.006).p);
  tape(k, "leather", line, {.wide = 0.024, .thick = 0.006, .off = 0.004, .n = 30, .skin = k.trunkAt, .trunk = false});
}
void bridle(Kit& k) {
  const Headstall h(k);
  const HeadPlace& P = h.P;
  const Skin& H = h.H;
  const double hs = h.hs, t = 0.0045 * hs, w = 0.0125 * hs;
  const List<On> nose = k.strap("leather", P(0, -0.004, 0.205), h.along, {.wide = 0.0155 * hs, .thick = t, .skin = [&](const Vec3&) { return H; }});
  buckle(k, "metal", part(nose, 0.42), 0.014 * hs, h.along, H);
  tape(k, "leather", h.over(), {.wide = w, .thick = t, .n = 44, .skin = H});
  // the brow band, and the lash under the throat
  const List<On> brow = tape(k, "brow", {P(0.05, 0.02, 0.03), P(0.044, 0.05, 0.036), P(0.022, 0.07, 0.044), P(0, 0.074, 0.046), P(-0.022, 0.07, 0.044), P(-0.044, 0.05, 0.036), P(-0.05, 0.02, 0.03)}, {.wide = 0.0145 * hs, .thick = t * 1.1, .n = 22, .skin = H});
  lash(k, "leather", 0.0095 * hs, t * 0.8);
  for (const On* e : {&brow[1], &brow[brow.size() - 2]}) stud(k, "metal", *e, 0.0125 * hs, H, 0.4);
  const Anchor g = k.need("withers");
  List<Vec3> rings;
  k.sides([&](int s) {
    const Vec3 at = v3(P(0.041 * s, -0.024, 0.277)), n{double(s), 0, 0};
    hoop(k, "metal", at, n, 0.0175 * hs, 0.0028 * hs, H);
    rings.push_back(at);
    // the rein: slack from the ring, then along the neck to before the saddle
    const V3 j1 = k.j("Neck1"), j2 = k.j("Neck2");
    const Onto n1 = k.flesh.onto({s * 0.1, j2[1] - 0.03, j2[2] + 0.035}, true);
    const Onto n2 = k.flesh.onto({s * 0.1, j1[1] + 0.05, j1[2] - 0.05}, true);
    const auto off = [](const Onto& o, double d) { return o.p.clone().addScaledVector(o.n, d); };
    const Vec3 end = g.at + Vec3(s * 0.012, 0.012, 0.015);
    const Curve c = curve({at + Vec3(0, -0.012 * hs, -0.008), at.clone().lerp(off(n1, 0.02), 0.45).add({0, -0.035, 0}), off(n1, 0.014), off(n2, 0.014), end});
    List<Vec3> line = filled(25, [&](int i) { return c(double(i) / 24); });
    for (int i = 12; i < 24; i++) {
      const Onto o = k.flesh.onto(line[i], true);
      if ((line[i] - o.p).dot(o.n) < 0.012) line[i].copy(o.p).addScaledVector(o.n, 0.012);
    }
    sweep(k.sink("leather"), line, Girth(0.0032, 0.008), [&](const Vec3& p, double f) { return mixSkin(H, k.trunkAt(p), smoothstep(0.02, 0.42, f)); }, {.cols = 6, .caps = true, .up = {double(s), 0.2, 0}});
  });
  // the bit itself, through the mouth
  sweep(k.sink("metal"), {rings[0], rings[0].clone().lerp(rings[1], 0.5), rings[1]}, Girth(0.0042 * hs), H, {.cols = 6, .caps = true});
}
void halter(Kit& k) {
  const Headstall h(k);
  const HeadPlace& P = h.P;
  const Skin& H = h.H;
  const double hs = h.hs, t = 0.0055 * hs, w = 0.0175 * hs;
  k.strap("web", P(0, -0.004, 0.19), h.along, {.wide = w, .thick = t, .skin = [&](const Vec3&) { return H; }});
  tape(k, "web", h.over(0.19), {.wide = w, .thick = t, .off = 0.003, .n = 40, .skin = H});
  tape(k, "web", {P(0.056, -0.012, 0.075), P(0.04, -0.085, 0.085), P(0, -0.112, 0.09), P(-0.04, -0.085, 0.085), P(-0.056, -0.012, 0.075)}, {.wide = w * 0.85, .thick = t, .n = 20, .skin = H});
  k.sides([&](int s) {
    for (const V3& p : {P(0.044 * s, -0.012, 0.19), P(0.056 * s, -0.012, 0.075)}) {
      const Onto q = k.flesh.onto(p, true);
      hoop(k, "metal", q.p.clone().addScaledVector(q.n, t + 0.004), q.n, 0.0125 * hs, 0.003 * hs, H);
    }
  });
  const Vec3 ring = *k.flesh.hit(P(0, -0.01, 0.19), headAt(0, -1, 0), 0.3) + Vec3(0, -0.018 * hs, -0.004);
  hoop(k, "metal", ring, {1, 0, 0}, 0.0125 * hs, 0.003 * hs, H);
  // the lead rope: up round the neck and down on its other side
  const V3 j = k.j("Neck1");
  const Onto n1 = k.flesh.onto({0.1, j[1] + 0.04, j[2] + 0.02}, true);
  const Vec3 n2 = *k.flesh.hit(j, V3{0, 1, -0.7}, 0.5, true);
  const Onto n3 = k.flesh.onto({-0.1, j[1] + 0.02, j[2]}, true);
  const auto off = [](const Onto& o, double d) { return o.p.clone().addScaledVector(o.n, d); };
  const List<Vec3> pts{ring, ring + Vec3(0.012, -0.05, -0.04), ring.clone().lerp(off(n1, 0.03), 0.6).add({0, -0.06, 0}), off(n1, 0.014), n2 + Vec3(0, 0.016, 0), off(n3, 0.014), off(n3, 0.014).add({-0.004, -0.09, 0.012}), off(n3, 0.016).add({-0.012, -0.19, 0.018})};
  k.cord("rope", pts, Girth(0.0085), SkinAt([&](const Vec3& p) { return mixSkin(H, k.trunkAt(p), smoothstep(0.02, 0.24, p.distanceTo(ring))); }), {.cols = 8});
  const Vec3& end = pts.back();
  const Skin s1 = k.trunkAt(end);
  k.bead("rope", end, 0.0135, s1);
  for (int i = 0; i < 5; i++) k.lock(end, V3{cos(i * 1.26) * 0.3, -1, sin(i * 1.26) * 0.3}, {.len = 0.035, .wide = 0.006, .skin = s1, .sink = "rope"});
}
void nosebag(Kit& k) {
  const Headstall h(k);
  const HeadPlace& P = h.P;
  const Vec3 &along = h.along, &up = h.up, x{1, 0, 0};
  const Skin& H = h.H;
  const double hs = h.hs;
  const int C = k.n(22);
  // how wide it is along the head; the first of them is its inside
  const List<V2> prof{{0.21, 0.98}, {0.19, 1.16}, {0.2, 1.24}, {0.235, 1.3}, {0.29, 1.5}, {0.345, 1.62}, {0.395, 1.5}, {0.42, 1.05}, {0.428, 0.02}};
  const int R = int(prof.size());
  Floats at(R * C * 3), out(R * C * 3);
  List<Vec3> rim;
  for (int i = 0; i < R; i++) {
    const auto [a, f] = prof[i];
    const Vec3 c = v3(P(0, -0.004 - 0.05 * max(0.0, a - 0.25), a));
    for (int j = 0; j < C; j++) {
      const double q = (double(j) / C) * TAU, r = (0.041 + 0.0025 * sin(q * 5) * smoothstep(0.24, 0.3, a)) * hs * f;
      const Vec3 d = x.clone().multiplyScalar(cos(q) * r * 0.92).addScaledVector(up, sin(q) * r), p = c + d;
      const int o = (i * C + j) * 3;
      p.toArray(at, o);
      d.clone().addScaledVector(along, i > 6 ? 0.03 : 0).toArray(out, o);
      if (i == 1) rim.push_back(p);
    }
  }
  addGrid(k.sink("canvas"), R, C, at, [&](int, int) -> const Skin& { return H; }, {.closed = true, .hint = &out});
  sweep(k.sink("strap"), rim, Girth(0.0055 * hs), H, {.closed = true, .cols = 6});
  const auto side = [&](int s) { return List<V3>{P(0.047 * s, -0.008, 0.2), P(0.056 * s, -0.01, 0.12), P(0.055 * s, -0.002, 0.05), P(0.048 * s, 0.012, 0.004)}; };
  List<V3> back = side(-1);
  std::reverse(back.begin(), back.end());
  const List<On> t = tape(k, "strap", joined({side(1), h.poll(), back}), {.wide = 0.0145 * hs, .thick = 0.005 * hs, .n = 40, .skin = H});
  buckle(k, "metal", t[7], 0.017 * hs, along, H);
  for (int i = 0; i < 12; i++) {
    const double q = i * 0.52, r = 0.043 * hs;
    k.lock(v3(P(0, -0.004, 0.196)).addScaledVector(x, cos(q) * r).addScaledVector(up, sin(q) * r), along.clone().multiplyScalar(-1).addScaledVector(x, cos(q) * 0.5).addScaledVector(up, 0.3 * sin(q)), {.len = 0.02 * hs, .wide = 0.0035 * hs, .skin = H, .sink = "oats"});
  }
  // a patch, sewn on
  box(k.sink("strap"), facing(v3(P(0, -0.006, 0.33)).addScaledVector(x, 0.0595 * hs), {1, -0.06, 0.03}), {0.036 * hs, 0.03 * hs, 0.004 * hs}, H);
}
void chanfron(Kit& k) {
  const Headstall h(k);
  const HeadPlace& P = h.P;
  const Vec3 &along = h.along, &up = h.up, x{1, 0, 0};
  const Skin& H = h.H;
  const double hs = h.hs;
  constexpr int R = 22, C = 16;
  const auto wide = [](double a) { return keys(a, {{-0.02, 40}, {0.03, 74}, {0.075, 82}, {0.105, 48}, {0.125, 47}, {0.16, 82}, {0.24, 78}, {0.31, 44}}); };
  const auto at = [&](double a, double an, double lift) {
    const Vec3 c = v3(P(0, -0.006, a)), d = up.clone().multiplyScalar(cos(an)).addScaledVector(x, sin(an));
    const auto on = k.flesh.hit(c, d, 0.3, true);
    const Vec3 q = on ? *on : c.clone().addScaledVector(d, 0.04), n = k.flesh.normal(q, {}, true).lerp(d, 0.5).normalize();
    return On{q.clone().addScaledVector(n, lift), n};
  };
  Floats pos((R + 1) * (C + 3) * 3), out((R + 1) * (C + 3) * 3);
  std::array<List<On>, 2> edges;
  for (int i = 0; i <= R; i++) {
    const double a = lerp(-0.015, 0.31, double(i) / R);
    for (int j = 0; j < C + 3; j++) {
      const double u = clamp((double(j - 1) / C) * 2 - 1, -1, 1);
      const bool rim = j == 0 || j == C + 2;
      const On q = at(a, u * wide(a) * DEG, (rim ? 0.002 : 0.0075 + 0.0075 * exp(-pow(u / 0.13, 2))) * hs);
      const int o = (i * (C + 3) + j) * 3;
      q.p.toArray(pos, o);
      q.n.toArray(out, o);
      if (j == 1) edges[0].push_back(q);
      if (j == C + 1) edges[1].push_back(q);
    }
  }
  addGrid(k.sink("steel"), R + 1, C + 3, pos, [&](int, int) -> const Skin& { return H; }, {.hint = &out});
  for (const List<On>& e : edges) {
    sweep(k.sink("brass"), mapped(e, [](const On& q) { return q.p; }), Girth(0.0034 * hs), H, {.cols = 6, .caps = true});
    for (const int i : {3, 6, 14, 17, 20}) stud(k, "brass", {e[i].p.clone().addScaledVector(up, 0.006 * hs).addScaledVector(e[i].n, 0.0015), e[i].n}, 0.0042 * hs, H);
  }
  // raised rims round the eyes
  k.sides([&](int s) {
    const Vec3 e = v3(P(0.05 * s, 0.034, 0.112));
    const List<Vec3> line = filled(9, [&](int i) {
      const double q = lerp(-25, 205, double(i) / 8) * DEG;
      const Onto o = k.flesh.onto(e.clone().addScaledVector(along, cos(q) * 0.034 * hs).addScaledVector(up, sin(q) * 0.028 * hs), true);
      return o.p.clone().addScaledVector(o.n, 0.008 * hs);
    });
    sweep(k.sink("steel"), line, [&](double f) { return Girth(0.0035 * hs, (0.004 + 0.011 * sin(PI * f)) * hs); }, H, {.cols = 8, .caps = true, .up = {0, 0, 1}});
  });
  const On f = at(0.07, 0, 0.013 * hs);
  stud(k, "brass", f, 0.021 * hs, H, 0.35);
  k.spike("steel", {f.p, f.p.clone().addScaledVector(f.n, 0.05 * hs), f.p.clone().addScaledVector(f.n, 0.1 * hs)}, 0.0095 * hs, H, {.tip = 0.05, .cols = 8});
  lash(k, "leather", 0.0125 * hs, 0.004 * hs);
  for (const double a : {0.18, 0.27}) k.strap("leather", P(0, -0.006, a), along, {.wide = 0.0125 * hs, .thick = 0.004 * hs, .off = 0.001, .arc = V2{wide(a) - 6, 366 - wide(a)}, .skin = [&](const Vec3&) { return H; }});
}
void plume(Kit& k) {
  const Headstall h(k);
  const HeadPlace& P = h.P;
  const Vec3& up = h.up;
  const Skin& H = h.H;
  const double hs = h.hs;
  const Vec3 top = v3(P(0, 0.078, 0.004));
  tape(k, "leather", joined({{P(0.052, -0.03, 0.03), P(0.052, 0.01, 0.0)}, h.poll(), {P(-0.052, 0.01, 0.0), P(-0.052, -0.03, 0.03)}}), {.wide = 0.013 * hs, .thick = 0.005 * hs, .off = 0.003, .n = 30, .skin = H});
  lash(k, "leather", 0.012 * hs, 0.005 * hs);
  const List<V2> cup{{0.001, 0}, {0.021, 0}, {0.023, 0.006}, {0.014, 0.013}, {0.0105, 0.03}, {0.015, 0.04}, {0.012, 0.045}, {0.001, 0.045}};
  lathe(k.sink("brass"), mapped(cup, [&](const V2& p) { return V2{p[0] * hs, p[1] * hs}; }), Mat4().makeRotationX(12 * DEG).setPosition(top.clone().addScaledVector(up, -0.006)), H, {.cols = 14});
  // each plume a quill with its barbs hanging off both sides, curled over at the end
  const V3 plumes[] = {{0, 1, -8}, {0.55, 0.84, 18}, {-0.55, 0.84, 18}};
  for (int n = 0; n < 3; n++) {
    const double x = plumes[n][0], big = plumes[n][1], back = plumes[n][2], L = 0.21 * hs * big;
    const Vec3 root = top + Vec3(0, 0.04 * hs, 0.004);
    const List<Vec3> line = filled(13, [&](int i) {
      const double u = double(i) / 12, bend = u * u;
      return root + Vec3(x * L * (0.35 * u + 0.35 * bend), L * (u * 1.05 - 0.42 * bend * u), -L * (0.12 * u + 0.62 * bend * (1 - 0.1 * n)) - back * 0.0001 * u);
    });
    sweep(k.sink("tip"), line, [&](double f) { return Girth(0.0026 * hs * (1 - 0.6 * f)); }, H, {.cols = 5, .caps = true});
    for (int i = 1; i <= 12; i++) {
      const Vec3 t = (line[min(12, i + 1)] - line[i - 1]).normalize(), side = Vec3().crossVectors(t, {0, 0.3, 1}).normalize();
      const double f = double(i) / 12, len = 0.062 * hs * sin(PI * (0.2 + 0.72 * f)) * big;
      for (const int s : {1, -1, 0}) k.lock(line[i], t.clone().multiplyScalar(0.8).addScaledVector(side, s * 0.95), {.len = len * (s ? 1 : 1.15), .wide = 0.0115 * hs, .thick = 0.4, .droop = 0.42, .skin = H, .points = 4, .sink = i > 9 ? "tip" : "feather", .belly = 0.55});
    }
  }
}
void strawhat(Kit& k) {
  const Headstall h(k);
  const Skin& H = h.H;
  const double hs = h.hs, r = 0.062 * hs;
  const Vec3 c = v3(h.P(0, 0.082, 0.024));
  const Mat4 on = Mat4().makeRotationX(16 * DEG).multiply(Mat4().makeScale(1, 1, 1.12)).setPosition(c);
  const auto waves = [&](Vec3& p, double a, int i) { if (i < 4) p.y += (0.012 * sin(a * 3 + 0.6) - 0.014 * abs(cos(a))) * hs * (i < 3 ? 1 : 0.4); };
  lathe(k.sink("straw"), {{2.05 * r, -0.006}, {2.1 * r, 0.0}, {2.0 * r, 0.003}, {1.3 * r, 0.004}, {r, 0.008}, {0.96 * r, 0.7 * r}, {0.82 * r, 1.0 * r}, {0.4 * r, 1.13 * r}, {0.001, 1.14 * r}}, on, H, {.cols = k.n(28), .warp = waves});
  lathe(k.sink("straw"), {{2.05 * r, -0.006}, {1.3 * r, -0.004}, {0.98 * r, -0.002}}, on, H, {.cols = k.n(28), .warp = [&](Vec3& p, double a, int i) { waves(p, a, i ? 3 : 0); }, .flip = true});
  lathe(k.sink("ribbon"), {{1.0 * r, 0.006}, {1.05 * r, 0.01}, {1.03 * r, 0.32 * r}, {0.97 * r, 0.34 * r}}, on, H, {.cols = k.n(24)});
  // the ribbon's bow and its two ends
  const Vec3 q = c + Vec3(r * 0.98, 0.17 * r, 0.0), n{1, 0.1, -0.1};
  for (const auto& [y, z, l] : {V3{0.5, -1, 0.032}, {0.35, 1, 0.032}, {-0.9, -0.7, 0.045}, {-1, 0.35, 0.042}})
    k.lock(q, V3{0.35, y, z}, {.len = l * hs, .wide = 0.0115 * hs, .thick = 0.35, .droop = 0.2, .flat = Vec3().crossVectors(n, {0, y, z}), .skin = H, .sink = "ribbon", .belly = 0.7});
  k.bead("ribbon", q.clone().addScaledVector(n, 0.004), 0.0085 * hs, H);
}
void collar(Kit& k) {
  const Vec3 n1 = v3(k.j("Neck1")), n2 = v3(k.j("Neck2")), d = (n2 - n1).normalize(), c = n1.clone().addScaledVector(d, -0.018), ax = d.clone().lerp({0, 0, 1}, 0.35).normalize();
  const int R = k.n(34);
  const double T = 0.034 * (0.6 + 0.4 * k.b("bulk"));
  const auto trunk = [&](const Vec3& p, double) { return k.trunkAt(p); };
  const List<On> ring = k.ring(c, ax, R, T * 0.72);
  const auto pull = [&](const On& q, double a, double b) { return q.p.clone().addScaledVector(q.n, a).addScaledVector(ax, b); };
  sweep(k.sink("leather"), mapped(ring, [&](const On& q) { return pull(q, 0, 0.012); }), [&](double f) { const double low = 0.5 - 0.5 * cos(f * TAU); return Girth(T * (0.82 + 0.35 * low), T * (0.95 + 0.25 * low)); }, trunk, {.closed = true, .cols = 12, .up = ax});
  sweep(k.sink("pad"), mapped(ring, [&](const On& q) { return pull(q, -T * 0.35, -T * 0.95); }), Girth(T * 0.7), trunk, {.closed = true, .cols = 10, .up = ax});
  // the hames, up either side, with balls on their ends
  const Anchor g = k.need("girth");
  const double z0 = g.at.z - 0.16;
  k.sides([&](int s, const Str& name) {
    List<Vec3> line = filled(13, [&](int i) { const double f = lerp(0.035, 0.46, double(i) / 12); return pull(ring[toInt(round((s > 0 ? f : 1 - f) * R)) % R], T * 0.95, 0.018); });
    const Vec3 first = line[0], from = line[7], tip = first.clone().addScaledVector(ring[0].n, 0.055).add({s * 0.022, 0, 0});
    List<Vec3> hame{tip, first.clone().lerp(tip, 0.35)};
    hame.insert(hame.end(), line.begin() + 1, line.end());
    sweep(k.sink("wood"), hame, [](double f) { return Girth(0.0095 + 0.004 * sin(PI * f)); }, trunk, {.cols = 8, .caps = true});
    k.bead("brass", tip, 0.0165, k.trunkAt(tip));
    for (const int i : {2, 9}) k.bead("brass", line[i], 0.014, k.trunkAt(line[i]));
    // the trace: from the hame back along the flank, with a ring to hook a cart on
    const double y = from.y - 0.02;
    List<Vec3> side = mapped(List<double>{0.12, 0, -0.12, -0.24}, [&](double z) {
      const double zz = lerp(z0 + 0.16, k.j("Hips")[2], (0.12 - z) / 0.36);
      const auto q = k.flesh.hit({0, y, zz}, {double(s), 0, 0}, 0.6);
      return Vec3((q ? *q : from).x + s * 0.012, y - 0.01, zz);
    });
    for (int i = 1; i < 4; i++) side[i].x = s * max(abs(side[i].x), abs(side[i - 1].x) - 0.01);
    List<Vec3> trace{from};
    trace.insert(trace.end(), side.begin(), side.end());
    tape(k, "leather", trace, {.wide = 0.024, .thick = 0.007, .off = 0, .n = 26, .skin = k.trunkAt, .free = true});
    const Vec3 end = side[3] + Vec3(s * 0.006, -0.002, -0.022);
    const Skin last = k.trunkAt(side[3]);
    hoop(k, "chain", end, {1, 0, 0}, 0.02, 0.0052, last);
    stud(k, "brass", {side[3] + Vec3(s * 0.006, 0, 0.012), {double(s), 0, 0}}, 0.0075, last);
    k.anchor("trace" + name, {.bone = "Hips", .at = end, .r = 0.01});
  });
  const List<On> b = k.strap("leather", Vec3(0, g.at.y, g.at.z - 0.02), {0, 0, 1}, {.wide = 0.03, .thick = 0.007});
  buckle(k, "brass", part(b, 0.34), 0.03, {0, 1, 0}, SkinAt(k.trunkAt(part(b, 0.34).p)));
  stud(k, "brass", b[0], 0.02, k.trunkAt(b[0].p), 0.8);
}
void ribbons(Kit& k) {
  const auto at = crest(k);
  const bool upright = k.opt("mane") == "upright";
  const double h = (k.need("neck").r / 0.1) * 0.9;
  const auto neck = k.chain({"Neck1", "Neck2", "Neck3", "Neck4", "Head"});
  for (int i = 0; i < 5; i++) {
    constexpr double places[] = {0.1, 0.3, 0.5, 0.7, 0.9};
    const Ridge r = at(places[i]);
    const Onto o = k.flesh.onto(r.p + Vec3(0.045, upright ? -0.01 : -0.03, 0), true);
    const Vec3 c = o.p.clone().addScaledVector(o.n, upright ? 0.012 : 0.026), z = r.on.clone().addScaledVector(o.n, -r.on.dot(o.n)).normalize(), down = Vec3(0, -1, 0).addScaledVector(o.n, o.n.y).normalize();
    const Skin s = neck(o.p);
    const Str channel = i % 2 ? "other" : "ribbon";
    // two loops and two ends
    for (const auto& [a, b, l, w] : {V4{1, 0.35, 0.034, 0.0135}, {-1, 0.35, 0.034, 0.0135}, {0.35, -1, 0.062, 0.0095}, {-0.3, -1, 0.054, 0.0095}}) {
      const Vec3 way = z.clone().multiplyScalar(a).addScaledVector(down, -b);
      k.lock(c, way.clone().addScaledVector(o.n, 0.25), {.len = l * h, .wide = w * h, .thick = 0.4, .droop = b < 0 ? 0.12 : 0.25, .flat = Vec3().crossVectors(o.n, way), .skin = s, .sink = channel, .belly = b < 0 ? 0.8 : 0.72});
    }
    k.bead(channel, c.clone().addScaledVector(o.n, 0.004), 0.0095 * h, s);
  }
}
void garland(Kit& k) {
  const Vec3 n1 = v3(k.j("Neck1")), n2 = v3(k.j("Neck2")), d = (n2 - n1).normalize(), ax = d.clone().lerp({0, 0, 1}, 0.5).normalize();
  const List<On> ring = k.ring(n1.clone().addScaledVector(d, 0.022), ax, 26, 0.02, true);
  const SkinOf skin = loose(k);
  sweep(k.sink("leaf"), mapped(ring, [](const On& q) { return q.p; }), Girth(0.0135), [&](const Vec3& p, double) { return skin(p); }, {.closed = true, .cols = 7, .up = ax});
  for (int i = 0; i < int(ring.size()); i++) {
    const On& q = ring[i];
    // (the flowers look out and ahead, to be seen from the front as well)
    const Vec3 m = q.n.clone().addScaledVector(ax, 0.9).normalize(), x = ax.clone().addScaledVector(m, -ax.dot(m)).normalize(), y = Vec3().crossVectors(x, m).normalize();
    const Skin s = skin(q.p);
    const Vec3 side = ax.clone().multiplyScalar(i % 2 ? 0.011 : -0.011), c = (q.p + side).addScaledVector(m, 0.014);
    const int petals = i % 3 == 0 ? 6 : 5;
    const double big = i % 3 == 0 ? 0.033 : 0.026;
    for (int j = 0; j < petals; j++) {
      const double a = (double(j) / petals) * TAU + i;
      const Vec3 e = x.clone().multiplyScalar(cos(a)).addScaledVector(y, sin(a));
      k.lock(c, e.clone().addScaledVector(m, 0.3), {.len = big, .wide = big * 0.42, .thick = 0.35, .droop = 0, .flat = Vec3().crossVectors(m, e), .skin = s, .points = 3, .sink = i % 3 == 1 ? "pink" : "white", .belly = 0.65});
    }
    k.bead("heart", c.clone().addScaledVector(m, 0.006), big * 0.3, s, {.rows = 5, .cols = 8});
    for (const int g : {1, -1}) k.lock(q.p, ax.clone().multiplyScalar(g).addScaledVector(y, 0.6 * (hash(i + g) - 0.5) * 2).addScaledVector(q.n, 0.25), {.len = 0.05, .wide = 0.013, .thick = 0.3, .skin = s, .points = 3, .sink = "leaf", .belly = 0.5});
  }
}
void wraps(Kit& k) {
  struct Cannon { Str up, low; };
  k.sides([&](int s, const Str& side) {
    for (const Cannon& leg : {Cannon{"Hand", "Paw"}, Cannon{"Foot", "Toe"}}) {
      const Vec3 a = v3(k.j(side + leg.up)), b = v3(k.j(side + leg.low)), d = (b - a).normalize();
      const Skin sk = k.on(side + leg.up);
      const auto skin = [&](const Vec3&) { return sk; };
      constexpr int N = 6;
      const int C = k.n(16);
      // each turn over the one below it, on the slant
      for (int i = N - 1; i >= 0; i--) k.strap("wrap", a.clone().lerp(b, lerp(0.2, 0.86, double(i) / (N - 1))), (d + Vec3(0.16 * s, 0, 0.12)).normalize(), {.wide = 0.034, .thick = 0.0055 + 0.0012 * (i % 2), .off = 0.001, .cols = C, .limbs = true, .skin = skin});
      const List<On> t = k.strap("tape", a.clone().lerp(b, 0.24), d, {.wide = 0.011, .thick = 0.004, .off = 0.0065, .cols = C, .limbs = true, .skin = skin});
      k.lock(part(t, s > 0 ? 0.25 : 0.75).p, V3{0.2 * s, -1, 0.2}, {.len = 0.032, .wide = 0.0055, .thick = 0.4, .flat = V3{0, 0, 1}, .skin = sk, .sink = "tape", .belly = 0.8});
    }
  });
}
void tailbow(Kit& k) {
  const List<Str>& t = k.skel.roles.tail;
  const Vec3 a = v3(k.j(t[1])), b = v3(k.j(t[2])), d = (b - a).normalize(), c = a.clone().lerp(b, 0.35), x{1, 0, 0}, y = Vec3().crossVectors(x, d).normalize(), back = y.z < 0 ? y : y.clone().negate();
  const double r = k.opt("tail") == "full" ? 0.034 * sqrt(k.b("tail")) : 0.02;
  const Skin s = k.on(t[1]);
  struct Band { double at; const char* channel; double wide; };
  for (const Band& e : {Band{0, "ribbon", 0.0125}, Band{-0.017, "edge", 0.004}, Band{0.017, "edge", 0.004}})
    sweep(k.sink(e.channel), filled(18, [&](int i) { const double q = (double(i) / 18) * TAU; return c.clone().addScaledVector(d, e.at).addScaledVector(x, cos(q) * r * 1.04).addScaledVector(y, sin(q) * r * 1.04); }), Girth(0.0045, e.wide), s, {.closed = true, .cols = 6, .up = d});
  const Vec3 n = c.clone().addScaledVector(back, r * 1.15);
  for (const auto& [px, py, l, w] : {V4{1, 0.35, 0.085, 0.03}, {-1, 0.35, 0.085, 0.03}, {0.42, -1, 0.15, 0.0185}, {-0.42, -1, 0.135, 0.0185}})
    k.lock(n, x.clone().multiplyScalar(px).addScaledVector(d, -py).addScaledVector(back, 0.35), {.len = l, .wide = w, .thick = 0.32, .droop = py < 0 ? 0.1 : 0.22, .flat = x.clone().multiplyScalar(-py).addScaledVector(d, -px), .skin = s, .sink = "ribbon", .belly = py < 0 ? 0.85 : 0.72});
  k.bead("ribbon", n.clone().addScaledVector(back, 0.006), 0.0165, s);
}
List<WearDef> wardrobe() {
  return {
    {.id = "horse-saddle", .label = "Saddle", .about = "A riding saddle on a quilted pad, with a girth and steel stirrups.", .slot = "back", .channels = {{"leather", {"leather", "#6b3a20"}}, {"seat", {"leather", "#7d4726"}}, {"pad", {"cloth", "#e9e2d2"}}, {"hem", {"cloth", "#33506e"}}, {"metal", {"metal", "#c4c6c6"}}}, .build = saddle},
    {.id = "horse-western", .label = "Stock saddle", .about = "A working saddle with a horn, square skirts, wooden stirrups and a woven blanket under it.", .slot = "back", .channels = {{"leather", {"leather", "#8a5a30"}}, {"seat", {"leather", "#5d3a22"}}, {"blanket", {"stripe", "#b5492f"}}, {"hem", {"cloth", "#ead8ac"}}, {"wood", {"leather", "#a37a4a"}}, {"metal", {"metal", "#c9b27a"}}}, .build = western},
    {.id = "horse-panniers", .label = "Panniers", .about = "Two wicker baskets on a wooden pack saddle, for a load of anything.", .slot = "back", .channels = {{"wicker", {"braid", "#b98d50"}}, {"rim", {"braid", "#8f6834"}}, {"wood", {"leather", "#8a6238"}}, {"blanket", {"felt", "#7a6a58"}}, {"hem", {"cloth", "#4f4237"}}, {"leather", {"leather", "#5a3a24"}}, {"metal", {"metal", "#b0a58c"}}, {"load", {"plastic", "#c2412f"}}}, .build = panniers},
    {.id = "horse-saddlebags", .label = "Saddlebags", .about = "Two buckled bags behind the saddle and a blanket rolled on top.", .slot = "body", .channels = {{"leather", {"leather", "#7a4f2c"}}, {"strap", {"leather", "#4a2e1c"}}, {"roll", {"stripe", "#5f7a5c"}}, {"metal", {"metal", "#c9b27a"}}}, .build = saddlebags},
    {.id = "horse-rug", .label = "Stable rug", .about = "A quilted rug from the withers to the tail, buckled over the breast.", .slot = "body", .channels = {{"cloth", {"check", "#4f6b53"}}, {"hem", {"cloth", "#d8b456"}}, {"strap", {"cloth", "#d8b456"}}, {"metal", {"metal", "#b9b3a4"}}}, .build = rug},
    {.id = "horse-caparison", .label = "Caparison", .about = "A knight's horse in cloth from the ears to the hocks, in two colours by halves.", .slot = "body", .channels = {{"cloth", {"cloth", "#a8322d"}}, {"other", {"cloth", "#e8c04a"}}, {"hem", {"cloth", "#2f2a3a"}}}, .build = caparison},
    {.id = "horse-barding", .label = "Barding", .about = "Steel over the haunches and the breast, riveted in lames on red leather.", .slot = "body", .channels = {{"steel", {"metal", "#a9b0b8"}}, {"brass", {"metal", "#c79a45"}}, {"leather", {"leather", "#7a2a24"}}}, .build = barding},
    {.id = "horse-bridle", .label = "Bridle", .about = "A headstall with a brow band and a ring bit, the reins lying over the neck.", .slot = "face", .channels = {{"leather", {"leather", "#4a2a1a"}}, {"brow", {"leather", "#8c2f2a"}}, {"metal", {"metal", "#cfcfc6"}}}, .build = bridle},
    {.id = "horse-halter", .label = "Halter", .about = "A webbing halter with brass fittings and a lead rope thrown over the neck.", .slot = "face", .channels = {{"web", {"cloth", "#2f6f8f"}}, {"rope", {"braid", "#e4d9bd"}}, {"metal", {"metal", "#c9a24e"}}}, .build = halter},
    {.id = "horse-nosebag", .label = "Nosebag", .about = "A canvas bag of oats hung from the poll.", .slot = "face", .channels = {{"canvas", {"cloth", "#b9a67c"}}, {"strap", {"leather", "#6a4126"}}, {"oats", {"straw", "#d9b75c"}}, {"metal", {"metal", "#b9b3a4"}}}, .build = nosebag},
    {.id = "horse-chanfron", .label = "Chanfron", .about = "A steel mask for the lists, ridged, with guards over the eyes and a spike.", .slot = "face", .channels = {{"steel", {"metal", "#a9b0b8"}}, {"brass", {"metal", "#c79a45"}}, {"leather", {"leather", "#7a2a24"}}}, .build = chanfron},
    {.id = "horse-plume", .label = "Plume", .about = "Three ostrich feathers on a jewelled band between the ears, for a parade.", .slot = "head", .channels = {{"feather", {"fur", "#c23b48"}}, {"tip", {"fur", "#f3e6cf"}}, {"leather", {"leather", "#33262b"}}, {"brass", {"metal", "#d2a94a"}}}, .build = plume},
    {.id = "horse-strawhat", .label = "Straw hat", .about = "A sun hat with the ears through it and a ribbon round the crown.", .slot = "head", .channels = {{"straw", {"straw", "#d9b866"}}, {"ribbon", {"cloth", "#b8392f"}}}, .build = strawhat},
    {.id = "horse-collar", .label = "Draught collar", .about = "A stuffed collar with brass-topped hames and the traces of a cart.", .slot = "neck", .channels = {{"leather", {"leather", "#3e2a20"}}, {"pad", {"check", "#a8553a"}}, {"wood", {"metal", "#7d3b2c"}}, {"brass", {"metal", "#d2a94a"}}, {"chain", {"metal", "#8d9094"}}}, .build = collar},
    {.id = "horse-ribbons", .label = "Ribbons", .about = "Bows tied in the mane for a fair.", .slot = "neck", .channels = {{"ribbon", {"cloth", "#d8485a"}}, {"other", {"cloth", "#f2d06a"}}}, .build = ribbons},
    {.id = "horse-garland", .label = "Garland", .about = "Meadow flowers and leaves wound round its neck.", .slot = "neck", .channels = {{"leaf", {"cloth", "#5f8a45"}}, {"white", {"cloth", "#f4efe0"}}, {"pink", {"cloth", "#e07a96"}}, {"heart", {"felt", "#e6b33c"}}}, .build = garland},
    {.id = "horse-wraps", .label = "Leg wraps", .about = "Bandages wound round all four cannons and closed with a tape.", .slot = "feet", .channels = {{"wrap", {"knit", "#f0ece2"}}, {"tape", {"cloth", "#b8392f"}}}, .build = wraps},
    {.id = "horse-tailbow", .label = "Tail bow", .about = "The tail bound at the root and tied with a wide bow.", .slot = "tail", .channels = {{"ribbon", {"cloth", "#3d5f9e"}}, {"edge", {"cloth", "#f0e2b8"}}}, .build = tailbow},
  };
}

// ---- the species ----------------------------------------------------------------------------------------------------------------------------------
Skel skeleton(const Traits& t) {
  const auto& b = t.body;
  Skel s = quadruped(shaped(JOINTS(), {.legs = b["legs"], .trunk = b["trunk"], .neck = b["neck"], .tail = b["tail"], .head = headOf(t), .wide = 0.6 + 0.4 * b["bulk"]}));
  const HeadPlace P(s, t);
  s.bone("Lip", "Head", P(0, 0.006, 0.31)).bone("Forelock", "Head", P(0, 0.06, 0.02));
  const V3 paw = s.j("LeftPaw"), toe = s.j("LeftToe");
  s.pair("Hoof", "Paw", {paw[0], 0.052, paw[2] + 0.037});
  s.pair("HindHoof", "Toe", {toe[0], 0.052, toe[2] + 0.037});
  // (the mane hangs on the neck and swings after it)
  for (int i = 0; i < 4; i++) {
    const Str n = "Neck" + text(i + 1);
    const V3 j = s.j(n);
    const double c = 0.1 - 0.01 * i;
    s.bone("Mane" + text(i + 1), n, {0, j[1] + c * 0.75, j[2] - c * 0.7});
  }
  return s;
}

/** The trunk: a long level back over a deep girth, drawn up at the flank, and a round croup; the neck on it, deep at the shoulders, its crest arched. */
void trunkAndNeck(Kit& k) {
  Flesh& f = k.flesh;
  const double w = k.b("bulk"), bl = k.b("belly"), dp = 0.62 + 0.38 * w;
  const V3 body = k.j("Body"), hips = k.j("Hips"), chest = k.j("Chest"), sh = k.j("LeftUpperArm");
  const double by = body[1], bz = body[2], hy = hips[1], hz = hips[2], cy = chest[1], cz = chest[2];
  f.tube({.part = "trunk", .bones = {"Hips", "Loin", "Body", "Chest"}, .keys = {
    {{0, hy - 0.03, hz - 0.06}, {0.118 * w, 0.125, 0.12 * dp}},
    {{0, lerp(hy, by, 0.5) - 0.035, lerp(hz, bz, 0.5)}, {0.123 * w, 0.115, 0.13 * bl * dp}},
    {{0, by - 0.05, bz + 0.03}, {0.14 * w * (0.4 + 0.6 * bl), 0.145, 0.165 * bl * dp}},
    {{0, cy - 0.042, cz + 0.06}, {0.13 * w, 0.165, 0.178 * dp}},
    {{0, sh[1] + 0.045, cz + 0.155}, {0.108 * w, 0.118, 0.118 * dp}},
  }, .k = 0.05, .cap = 1.6});
  // the withers, and the two halves of the croup
  f.ball({.part = "trunk", .at = {0, cy + 0.105, cz + 0.06}, .r = {0.04 * w, 0.045, 0.12}, .k = 0.05});
  f.both([&] { f.ball({.part = "trunk", .at = {0.055 * w, hy + 0.035, hz - 0.045}, .r = {0.07 * w, 0.062, 0.115}, .k = 0.035}); });
  const V3 n0 = k.j("Neck1"), n1 = k.j("Neck2"), n2 = k.j("Neck3"), n3 = k.j("Neck4");
  const HeadPlace P(k);
  const double hs = P.hs, cr = 0.05 * (w - 1), ny = n1[1] - n0[1], nz = n1[2] - n0[2];
  f.tube({.part = "neck", .bones = {"Chest", "Neck1", "Neck2", "Neck3", "Neck4", "Head"}, .keys = {
    {{0, n0[1] - 1.1 * ny, n0[2] - 1.1 * nz}, {0.06 * w, 0.08, 0.08}},
    {{0, n0[1] - 0.45 * ny, n0[2] - 0.45 * nz}, {0.078 * w, 0.115 + cr, 0.125 + cr}},
    {{0, n0[1] + 0.15 * ny, n0[2] + 0.15 * nz}, {0.075 * w, 0.125 + cr, 0.138 + cr}},
    {{0, n1[1], n1[2]}, {0.06 * w, 0.112 + cr, 0.108}},
    {{0, n2[1] - 0.004, n2[2]}, {0.052 * w, 0.1 + cr, 0.09}},
    {{0, n3[1] - 0.006, n3[2]}, {0.046 * (0.5 + 0.5 * w), 0.082 + cr * 0.5, 0.072}},
    {P(0, 0.004, 0.0), {0.044 * hs, 0.052 * hs, 0.052 * hs}},
  }, .k = 0.05, .cap = 0.5});
}
/** The head: a long dry wedge, with a flat round cheek behind and a soft square muzzle ahead. */
void skull(Kit& k) {
  Flesh& f = k.flesh;
  const HeadPlace P(k);
  const double hs = P.hs, pf = k.b("profile") - 1;
  const V3 t{HANG, 0, 0};
  const auto S = [&](double x, double y, double z) { return Radius(x * hs, y * hs, z * hs); };
  f.tube({.part = "head", .bones = {"Head"}, .keys = {
    {P(0, 0.008, 0.015), S(0.044, 0.05, 0.05)},
    {P(0, 0.008, 0.095), S(0.05, 0.054 + 0.004 * pf, 0.06)},
    {P(0, 0.002, 0.17), S(0.037, 0.044 + 0.009 * pf, 0.055)},
    {P(0, -0.003, 0.235), S(0.03, 0.036 + 0.013 * pf, 0.041)},
    {P(0, -0.005, 0.295), S(0.033, 0.037 + 0.006 * pf, 0.039)},
    {P(0, -0.01, 0.335), S(0.031, 0.029, 0.032)},
  }, .k = 0.018 * hs, .e = 2.3, .cap = 0.6});
  f.both([&] {
    f.ball({.part = "head", .at = P(0.026, -0.04, 0.08), .r = S(0.026, 0.063, 0.07), .k = 0.014 * hs, .turn = t});
    f.ball({.part = "head", .at = P(0.04, 0.037, 0.106), .r = S(0.018, 0.021, 0.032), .k = 0.014 * hs, .turn = t});
    f.ball({.part = "muzzle", .at = P(0.024, 0.008, 0.314), .r = S(0.019, 0.023, 0.028), .k = 0.012 * hs, .turn = t});
    f.dig({.cut = "nostril", .at = P(0.0405, 0.012, 0.324), .r = S(0.0115, 0.0105, 0.018), .k = 0.005 * hs, .turn = V3{HANG + 38, 0, 0}});
    f.dig({.cut = "socket", .at = P(0.053, 0.034, 0.112), .r = 0.0145 * hs, .k = 0.008 * hs});
    f.crease({P(0.05, 0.002, 0.135), P(0.042, -0.004, 0.18), P(0.034, -0.006, 0.225)}, 0.012 * hs, -0.0038 * hs);
    // the edge of the cheek, the hollow over the eye
    f.crease({P(0.045, -0.012, 0.152), P(0.044, -0.055, 0.147), P(0.036, -0.09, 0.118)}, 0.007 * hs, 0.0035 * hs);
    f.crease({P(0.04, 0.05, 0.062), P(0.043, 0.046, 0.082)}, 0.009 * hs, 0.004 * hs);
  });
  f.ball({.part = "muzzle", .bone = "Lip", .at = P(0, -0.004, 0.342), .r = S(0.031, 0.024, 0.021), .k = 0.014 * hs, .turn = t});
  f.ball({.part = "muzzle", .bone = "Jaw", .at = P(0, -0.043, 0.312), .r = S(0.024, 0.015, 0.026), .k = 0.012 * hs, .turn = t});
  f.mouth({.corner = P(0, -0.024, 0.272), .tip = P(0, -0.03, 0.35), .open = 6, .gap = 0.0045 * hs, .k = 0.007});
}
/** The left legs and the muscles over them; `Flesh.both` makes the right ones of it. */
void legs(Kit& k) {
  Flesh& f = k.flesh;
  const double w = k.b("bulk"), thin = boneOf(k), deep = 0.45 + 0.55 * thin;
  const V3 sh = k.j("LeftUpperArm"), el = k.j("LeftForearm"), wr = k.j("LeftHand"), ba = k.j("LeftPaw"), hp = k.j("LeftThigh"), kn = k.j("LeftShin"), ho = k.j("LeftFoot"), bt = k.j("LeftToe");
  const auto at = [](const V3& a, const V3& b, double u, double dz = 0, double dx = 0) -> V3 { return {lerp(a[0], b[0], u) + dx, lerp(a[1], b[1], u), lerp(a[2], b[2], u) + dz}; };
  const V3 side{1, 0, 0};
  f.limb("fore", 0.04, [&] {
    // the shoulder and the upper arm, a flat slab on the ribs; the leg is let into it
    f.tube({.part = "shoulder", .bones = {"LeftBlade", "LeftUpperArm"}, .keys = {
      {{sh[0] * 0.7, sh[1] + 0.185, sh[2] - 0.115}, {0.033 * w, 0.05}},
      {{sh[0] * 0.92, sh[1] + 0.08, sh[2] - 0.055}, {0.045 * w, 0.075}},
      {{sh[0], sh[1], sh[2] - 0.025}, {0.046 * w, 0.062}},
    }, .k = 0.02, .side = side, .cap = 0.55});
    f.ball({.part = "shoulder", .bone = "LeftUpperArm", .at = {el[0] + 0.004, el[1] + 0.055, el[2] + 0.005}, .r = {0.05 * w, 0.075, 0.07}, .k = 0.03, .turn = V3{-35, 0, 0}});
    f.tube({.part = "foreleg", .bones = {"LeftUpperArm", "LeftForearm", "LeftHand", "LeftPaw", "LeftHoof"}, .keys = {
      {{el[0] + 0.002, el[1] + 0.05, el[2] + 0.018}, {0.045 * w, 0.06}},
      {at(el, wr, 0.14, 0.012), {0.041 * thin, 0.055 * deep, 0.052 * deep}},
      {at(el, wr, 0.36, 0.007), {0.0355 * thin, 0.043 * deep, 0.041 * deep}},
      {at(el, wr, 0.64, 0.003), {0.0275 * thin, 0.031 * deep, 0.03 * deep}},
      {at(el, wr, 0.87, 0.001), {0.0235 * thin, 0.0245 * deep}},
      {at(el, wr, 1, 0.002), {0.0285 * thin, 0.03 * deep, 0.029 * deep}},
      {at(wr, ba, 0.24, -0.002), {0.02 * thin, 0.022 * deep, 0.0235 * deep}},
      {at(wr, ba, 0.6, -0.002), {0.0165 * thin, 0.0195 * deep, 0.022 * deep}},
      {ba, {0.0245 * thin, 0.0245 * deep, 0.029 * deep}},
      {{ba[0], 0.08, ba[2] + 0.021}, {0.0195 * thin, 0.0205 * deep}},
      {{ba[0], 0.056, ba[2] + 0.036}, {0.028 * thin, 0.031 * deep}},
      {{ba[0], 0.034, ba[2] + 0.044}, {0.029 * thin, 0.033 * deep}},
      {{ba[0], 0.012, ba[2] + 0.046}, {0.024 * thin, 0.028 * deep}},
    }, .k = 0.025, .side = side, .cap = 0.55});
  });
  f.limb("hind", 0.04, [&] {
    // (balls and no tube: the steps of a short thick tube that leans show on the round of it)
    f.ball({.part = "haunch", .bone = "LeftThigh", .at = at(hp, kn, 0.16, -0.012, -0.008), .r = {0.069 * w, 0.12, 0.118}, .k = 0.04, .turn = V3{-14, 0, 0}});
    f.ball({.part = "haunch", .bone = "LeftThigh", .at = at(hp, kn, 0.68, -0.032, 0.006), .r = {0.064 * w, 0.115, 0.1}, .k = 0.045, .turn = V3{-20, 0, 0}});
    // the stifle
    f.ball({.part = "haunch", .bone = "LeftThigh", .at = at(hp, kn, 1.02, 0.0, 0.012), .r = {0.042 * w, 0.055, 0.045}, .k = 0.03});
    f.tube({.part = "hindleg", .bones = {"LeftShin", "LeftFoot", "LeftToe", "LeftHindHoof"}, .keys = {
      {at(kn, ho, 0.02, -0.015, 0.008), {0.05 * thin, 0.068 * deep}},
      {at(kn, ho, 0.36, -0.006, 0.006), {0.041 * thin, 0.054 * deep}},
      {at(kn, ho, 0.76, 0, 0.002), {0.0255 * thin, 0.034 * deep}},
      {at(kn, ho, 1, 0.002, 0), {0.029 * thin, 0.035 * deep}},
      {at(ho, bt, 0.24, 0), {0.021 * thin, 0.026 * deep, 0.027 * deep}},
      {at(ho, bt, 0.62, -0.001), {0.0175 * thin, 0.021 * deep, 0.023 * deep}},
      {bt, {0.025 * thin, 0.025 * deep, 0.03 * deep}},
      {{bt[0], 0.082, bt[2] + 0.02}, {0.02 * thin, 0.021 * deep}},
      {{bt[0], 0.056, bt[2] + 0.034}, {0.028 * thin, 0.031 * deep}},
      {{bt[0], 0.034, bt[2] + 0.042}, {0.029 * thin, 0.033 * deep}},
      {{bt[0], 0.012, bt[2] + 0.044}, {0.024 * thin, 0.028 * deep}},
    }, .k = 0.03, .side = side, .cap = 0.55});
    // the point of the hock
    f.ball({.part = "hindleg", .bone = "LeftFoot", .at = {ho[0], ho[1] + 0.012, ho[2] - 0.027}, .r = {0.0135 * thin, 0.024, 0.017}, .k = 0.016});
  });
  // the muscles drawn in: the shoulder's edge and its ridge, the arm, the haunch, the string of the flank
  f.crease({{sh[0] * 0.8, sh[1] + 0.2, sh[2] - 0.2}, {sh[0], sh[1] + 0.09, sh[2] - 0.17}, {el[0] + 0.03, el[1] + 0.07, el[2] - 0.055}, {el[0] + 0.04, el[1] + 0.0, el[2] - 0.05}}, 0.018, 0.0065);
  f.crease({{sh[0], sh[1] + 0.15, sh[2] - 0.09}, {sh[0] + 0.03, sh[1] + 0.05, sh[2] - 0.04}, {sh[0] + 0.03, sh[1] - 0.02, sh[2] - 0.0}}, 0.012, 0.0045);
  f.crease({{sh[0] - 0.03, sh[1] + 0.15, sh[2] + 0.02}, {sh[0], sh[1] + 0.06, sh[2] + 0.045}, {sh[0] - 0.01, sh[1] - 0.04, sh[2] + 0.04}}, 0.018, 0.006);
  f.crease({{el[0] + 0.045, el[1] + 0.02, el[2] + 0.04}, {el[0] + 0.035, el[1] - 0.05, el[2] + 0.035}, {el[0] + 0.025, lerp(el[1], wr[1], 0.62), el[2] + 0.018}}, 0.009, 0.004);
  f.crease({{hp[0], hp[1] + 0.09, hp[2] + 0.1}, {hp[0] + 0.04, hp[1] - 0.02, hp[2] + 0.105}, {kn[0] + 0.035, kn[1] + 0.04, kn[2] + 0.055}}, 0.016, 0.009);
  f.crease({{hp[0] + 0.03, hp[1] + 0.07, hp[2] - 0.07}, {hp[0] + 0.06, hp[1] - 0.04, hp[2] - 0.06}, {hp[0] + 0.05, hp[1] - 0.13, hp[2] - 0.035}, {ho[0] + 0.02, lerp(kn[1], ho[1], 0.4), lerp(kn[2], ho[2], 0.45) - 0.015}}, 0.013, 0.006);
  // the tendon behind the cannon bones
  f.crease({{wr[0] + 0.016 * thin, wr[1] - 0.025, wr[2] - 0.012}, {ba[0] + 0.015 * thin, ba[1] + 0.02, ba[2] - 0.011}}, 0.006, 0.0035);
  f.crease({{ho[0] + 0.017 * thin, ho[1] - 0.02, ho[2] - 0.012}, {bt[0] + 0.016 * thin, bt[1] + 0.02, bt[2] - 0.011}}, 0.006, 0.0035);
}
void flesh(Kit& k) {
  Flesh& f = k.flesh;
  f.cell = 0.0125;
  trunkAndNeck(k);
  skull(k);
  f.both([&] { legs(k); });
  // the breast in two halves, and the gutter of the throat
  const HeadPlace P(k);
  const V3 hips = k.j("Hips"), sh = k.j("LeftUpperArm");
  const double cz = k.j("Chest")[2];
  f.crease({{0, sh[1] + 0.09, cz + 0.33}, {0, sh[1] - 0.02, cz + 0.31}, {0, sh[1] - 0.09, cz + 0.25}}, 0.014, 0.01);
  f.finer('y', 0, 0.13, 1.5);
  f.finer('y', P(0, -0.05, 0.33)[1] - 0.02, P(0, 0.07, 0.02)[1], 1.6);
  f.finer('z', P(0, 0, 0.05)[2], P(0, 0, 0.36)[2], 1.6);
  // the dock; the hair hangs from it
  const List<Str>& tail = k.skel.roles.tail;
  const V3 end = k.j(tail.back());
  const bool tuft = k.opt("tail") == "tufted";
  constexpr double R[] = {0.032, 0.026, 0.021, 0.018, 0.016, 0.013};
  List<TubeKey> dock{{{0, hips[1] + 0.045, hips[2] - 0.13}, 0.034}};
  for (size_t i = 0; i < tail.size(); i++) dock.push_back({k.j(tail[i]), tuft ? R[i] * 0.72 : 0.026 + 0.012 * sin((double(i) / 5) * PI)});
  dock.push_back({{0, end[1] - 0.06 * k.b("tail"), end[2]}, 0.007});
  f.limb("tail", 0.02, [&] { f.tube({.part = "tail", .bones = listOf<Str>("Hips", tail), .keys = dock, .k = 0.015, .cap = 0.4}); });
}

const double HALF = sqrt(0.5);
/** What the paint asks of a body it does not see: where its knees are, how the head lies, how a zebra's stripes run over it. */
struct Seat {
  double knee, hock, loin, withers, top, hs;

  explicit Seat(const Traits& t) : hs(headOf(t)), m(0.45 + 0.55 * t.body["muzzle"]) {
    const Skel s = skeleton(t);
    const V3 head = s.j("Head"), chest = s.j("Chest"), l = s.j("Loin");
    hy = head[1], hz = head[2], wy = chest[1];
    knee = s.j("LeftHand")[1], hock = s.j("LeftFoot")[1], loin = l[2] + 0.06, withers = chest[2] + 0.05, top = wy + 0.15;
    Qy = l[1] - 0.17, Qz = l[2] + 0.02, Wz = withers - 0.01;
  }
  /** Where on the head a place is: off it, and along it. */
  V2 head(double y, double z) const {
    const double dy = (y - hy) / hs, dz = (z - hz) / hs, a = dz * HC - dy * HS;
    return {dy * HC + dz * HS, a > 0.13 ? 0.13 + (a - 0.13) / m : a};
  }
  /** Upright on the barrel; over the haunch they fan out from the flank until they lie level, and go on as rings down the leg; ahead they fan out from the withers and cross the neck. */
  double stripe(double y, double z, std::string_view part) const {
    constexpr double G = 0.047, R = 0.2;
    if (part == "tail") return (y * 1.6) / G;
    if (part == "foreleg" || part == "shoulder") {
      const double k = smoothstep(wy - 0.1, wy - 0.24, y);
      if (k > 0) return lerp((z - Qz) / G, 20 - y / (G * 0.8), k);
    }
    const double down = -((PI / 2) * R + (Qy - y) * 1.25) / G;
    if (part == "hindleg" && y < Qy) return down;
    if (z < Qz) return y > Qy ? -(atan2(Qz - z, max(1e-4, y - Qy)) * R) / G : down;
    const double base = (Wz - Qz) / G;
    if (z > Wz && y < top) {
      const double an = atan2(z - Wz, top - y);
      if (an < PI / 4) return base + (an * 0.24) / G;
    }
    const double along = (y - top) * HALF + (z - Wz) * HALF;
    if (part == "neck" || part == "head") return base + ((PI / 4) * 0.24 + max(0.0, along)) / G;
    return (z - Qz) / G;
  }

 private:
  double m, hy = 0, hz = 0, wy = 0, Qy = 0, Qz = 0, Wz = 0;
};

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Seat& at = t.kept.get<Seat>([&] { return Seat(t); });
  const Str& pat = t.pattern;
  const bool fore = p.part == "foreleg", leg = fore || p.part == "hindleg", head = p.part == "head" || p.part == "muzzle", neck = p.part == "neck", tail = p.part == "tail", hair = p.on == "mane" || (tail && t.options["tail"] == "full");
  // where on the head it is, and how far down a leg: 0 above the knee or the hock, 1 at the fetlock, over 1 at the pastern
  const V2 onHead = head ? at.head(p.y, p.z) : V2{0, 0};
  const double b = onHead[0], a = onHead[1];
  const double low = leg ? (fore ? (at.knee - p.y) / (at.knee - 0.112) : (at.hock - p.y) / (at.hock - 0.115)) : -9, wild = noise(p.x, p.y, p.z, 0.05, t.seed + 5) - 0.5, rough = noise(p.x, p.y, p.z, 0.018, t.seed + 8) - 0.5;
  p.set(c["coat"]);
  const double throat = smoothstep(at.top - 0.2, at.top - 0.02, p.y) * smoothstep(at.withers, at.withers + 0.12, p.z), belly = leg || head || tail ? 0 : edge(lerp(-p.ny, (p.nz - p.ny) * HALF, throat), 0.62, 0.3);
  RGB mane = c["mane"];
  const auto points = [&](double from) { if (leg) p.mix(c["dark"], edge(low + wild * 0.5 + rough * 0.2, from, 0.2)); };
  if (pat == "bay") {
    p.mix(c["light"], 0.5 * belly);
    points(-0.2);
    if (head) p.mix(c["dark"], 0.8 * edge(a + 0.05 * wild, 0.25, 0.08));
  } else if (pat == "plain") {
    p.mix(c["light"], 0.6 * belly);
    if (leg) p.mix(c["light"], 0.25 * edge(low + wild * 0.5, 0.1, 0.3));
    if (head) p.mix(c["light"], 0.4 * edge(a + 0.05 * wild, 0.24, 0.1));
  } else if (pat == "dapple") {
    // (pale rings of light on a darker coat, most of them on the barrel and the haunch)
    const Cell o = cells(p.x * 1.2, p.y, p.z, 0.062, t.seed, 0.75);
    const double on = leg || head ? 0 : 1, much = on * (0.35 + 0.65 * edge(cloud(p.x, p.y, p.z, 0.3, t.seed), 0.42, 0.2));
    p.mix(c["dark"], 0.3 * on * (1 - 0.6 * belly)).mix(c["light"], much * (1 - edge(o.d, 0.24 + 0.24 * o.id, 0.12)) * 0.5);
    if (head) p.mix(c["light"], 0.55 * edge(0.2 - a, -0.06, 0.2));
    p.mix(c["light"], 0.5 * belly);
    points(-0.1);
    if (neck) p.mix(c["light"], 0.3 * edge(p.s, 0.5, 0.4));
  } else if (pat == "pinto") {
    const double w = head ? 0 : leg ? max(edge(low + wild, -0.35, 0.06), patches(p, 0.3, 0.5, t.seed)) : patches(p, 0.3, 0.52, t.seed);
    p.mix(c["mark"], w);
    if (p.on == "mane" && w > 0.5) mane = c["mark"];
  } else if (pat == "spotted") {
    // a white blanket over the hindquarters with the coat's own spots showing through
    const double w = head || neck ? 0 : edge(at.loin - p.z + 0.16 * wild + 0.06 * rough - (fore || p.part == "shoulder" ? 0.4 : 0), 0, 0.03) * (leg ? 1 - edge(low + wild * 0.4, -0.5, 0.2) : 1);
    p.mix(c["light"], 0.3 * belly).mix(c["mark"], w).mix(c["coat"], w * spots(p, 0.062, 0.3, t.seed));
    if (w == 0 && !head) p.mix(c["mark"], 0.7 * spots(p, 0.05, 0.12 * edge(at.withers - p.z, -0.1, 0.2), t.seed + 3));
    points(0.1);
  } else if (pat == "stripes") {
    const double v = at.stripe(p.y, p.z, p.part), g = head ? 0.55 : p.part == "haunch" || p.z < at.loin ? 1.15 : 1, fill = tail ? 0.5 : (0.56 - (head ? 0.06 : 0)) * (1 - 0.8 * belly);
    p.mix(c["dark"], head ? 0 : stripes(p, v * 0.047, 0.047 * g, fill, 0.5, t.seed, 0.1));
    if (head) p.mix(c["dark"], stripes(p, lerp(p.round / 30, a / 0.021, edge(0.1 - a + b * 0.6, 0, 0.05)), 1, 0.5, 0, 1, 0.12) * (1 - edge(a, 0.26, 0.02))).mix(c["dark"], edge(a + 0.03 * wild, 0.265, 0.02));
    if (!leg && !head && !neck && abs(p.x) < 0.012 && p.ny > 0.5) p.set(c["dark"]);
    if (leg) p.mix(c["dark"], edge(low, 1.25, 0.08));
    if (p.on == "mane") mane = p.c;
  } else if (pat == "dun") {
    p.mix(c["light"], belly);
    if (leg) p.mix(c["light"], 0.55 * edge(low + wild * 0.4, -0.5, 0.5)).mix(c["dark"], 0.6 * stripes(p, p.y, 0.05, 0.3 * edge(low, -1.1, 0.3) * (1 - edge(low, 0.5, 0.3)), 0.7, t.seed, 0.12));
    if (head) p.mix(c["light"], max(edge(a + 0.02 * wild, 0.235, 0.02), 1 - edge(hypot(a - 0.112, b - 0.034), 0.034 + 0.01 * wild, 0.008)));
    // the cross: along the back, and down both shoulders
    if (!leg && !head && !tail) p.mix(c["dark"], max(1 - edge(abs(p.x) + 0.012 * wild, 0.013, 0.005), (1 - edge(abs(p.z - at.withers + 0.02 + 0.25 * (at.top - p.y) * 0.4) + 0.012 * wild, 0.013, 0.005)) * edge(p.y, at.top - 0.2, 0.05) * (neck ? 0 : 1)));
  }
  // white on the legs and on the face
  const Str& socks = t.options["socks"];
  const bool which = socks == "four" || (socks == "two" && !fore) || (socks == "one" && !fore && p.side > 0);
  if (leg && which) p.mix(c["mark"], edge(low + wild * 0.35 + rough * 0.12 + (p.side > 0 ? 0.12 : -0.06), 0.42, 0.05));
  if (head) {
    if (p.part == "muzzle" && pat != "stripes" && pat != "dun") p.mix(c["nose"], 0.85 * edge(a + 0.03 * wild, 0.305, 0.025));
    const Str& m = t.options["marks"];
    const double x = abs(p.x + 0.012 * wild);
    const bool up = b > 0.004 || a > 0.31;
    if (m == "star" && up) p.mix(c["mark"], 1 - edge(hypot(x, (a - 0.085) * 0.75), 0.0165 + 0.012 * wild, 0.004));
    if (m == "blaze" && up) p.mix(c["mark"], (1 - edge(x, 0.0125 + 0.008 * smoothstep(0.16, 0.05, a) + 0.004 * wild, 0.004)) * edge(a, 0.05 + 0.02 * wild, 0.006) * (1 - edge(a, 0.335, 0.01)));
    if (m == "bald" && up) p.mix(c["mark"], (1 - edge(x, 0.036 + 0.012 * wild, 0.005)) * edge(a, 0.045 + 0.02 * wild, 0.006));
  }
  if (head && p.on.empty() && a > 0.262) p.mix(c["dark"], 0.85 * (1 - edge(abs(b + 0.0235 + 0.07 * (a - 0.268)), 0.0022, 0.002)));
  if (p.on == "ear") p.mix(c["dark"], pat == "plain" || pat == "pinto" ? 0.15 : pat == "stripes" ? 0.4 : 0.35);
  if (p.on == "earIn") p.set(c["earIn"]);
  // the hair lies one way all over the body, whatever form it is on: the pen follows that
  if (p.on.empty() && !leg && !tail) {
    const double run = head ? a * at.hs : neck ? -(p.y + p.z) * HALF : -p.z * 0.94 - p.y * 0.34, off = head ? b * at.hs + abs(p.x) : neck ? (p.z - p.y) * HALF : p.y * 0.94 - p.z * 0.34;
    if (cloud(p.x, p.y, p.z, 0.16, 31) + 0.16 * edge(p.round, 10, 60) > 0.5 || (head ? a < 0.17 && b < 0.02 : neck && p.s > 0.72)) p.on = "calm";
    p.along = run + 5, p.past = 0, p.wide = p.girth = 1, p.round = ((off + 3) * 180) / PI - 180;
  }
  if (hair) p.set(mane).tone(0.86 + 0.34 * noise(p.x, p.y, p.z, 0.02, 3));
}

void parts(Kit& k) {
  const HeadPlace P(k);
  const double hs = P.hs, big = k.b("ears"), th = 0.25 + 0.75 * boneOf(k), er = 0.0195 * hs;
  const V3 eye = P(0.05, 0.034, 0.112);
  k.eye({.at = eye, .r = er, .dir = {1, 0.08, 0.62}, .iris = 0.84, .pupil = 0.6, .shape = "bar", .lid = 16, .slant = -6, .rim = 0.3, .glint = 0});
  // (the light in the eye lies flat on it, or it shows through the lid when that shuts)
  k.sides([&](int s, const Str& side) {
    for (const auto& [x, y, z, r] : {V4{0.62, 0.5, 0.62, 0.27}, {0.82, -0.28, 0.42, 0.12}}) {
      const Vec3 d = Vec3(x * s, y, z).normalize(), c = Vec3(eye[0] * s, eye[1], eye[2]).addScaledVector(d, er * (1 + 0.12 * k.traits.toon));
      ball(k.sink("glint"), facing(c, d, {er * r, er * r, er * 0.05}), k.on(side + "Eye"), {.rows = 6, .cols = 10});
    }
  });
  const auto e = [&](double x, double b, double a) { return P(0.031 + x * big, 0.05 + b * big, 0.008 + a * big); };
  k.ear({.line = {P(0.03, 0.034, 0.016), e(0.012, 0.03, -0.016), e(0.015, 0.068, -0.036), e(0.002, 0.108, -0.05)}, .face = {0.42, -0.1, 1}, .wide = [&](double v) { return 0.0245 * hs * (0.55 + 0.45 * big) * pow(sin(PI * (0.2 + 0.78 * pow(v, 0.92))), 0.8); }, .cup = 1.0, .thick = 0.007});
  const V3 paw = k.j("LeftPaw"), toe = k.j("LeftToe");
  k.hoof("Hoof", {paw[0], 0, paw[2] + 0.049}, {0.04 * th, 0.044 * th}, 0.056);
  k.hoof("HindHoof", {toe[0], 0, toe[2] + 0.049}, {0.04 * th, 0.044 * th}, 0.056);
  k.anchor("nose", {.bone = "Head", .at = P(0, -0.004, 0.36), .up = headAt(0, 0, 1), .ahead = headAt(0, 1, 0), .r = 0.03 * hs});
  // where things go: a seat behind the withers, the feet under it, the bit in the corner of the mouth
  const V3 body = k.j("Body"), chest = k.j("Chest");
  const double by = body[1], cz = chest[2], zs = lerp(body[2], cz, 0.3);
  const Vec3 top = *k.flesh.hit({0, by, zs}, {0, 1, 0}, 1, true);
  const double half = k.flesh.hit({0, by - 0.04, zs}, {1, 0, 0}, 1, true)->x;
  const Vec3 low = *k.flesh.hit({0, by, zs + 0.04}, {0, -1, 0}, 1, true);
  const Vec3 wi = *k.flesh.hit({0, chest[1], cz + 0.07}, {0, 1, 0}, 1, true);
  k.anchor("saddle", {.bone = "Body", .at = top, .r = half});
  k.anchor("rider", {.bone = "Body", .at = top, .r = half});
  k.anchor("withers", {.bone = "Chest", .at = wi, .r = half * 0.5});
  k.sides([&](int s, const Str& side) { k.anchor("stirrup" + side, {.bone = "Body", .at = {s * (half + 0.03), low.y + 0.02, zs + 0.03}, .r = 0.03}); });
  k.anchor("bit", {.bone = "Head", .at = P(0, -0.024, 0.277), .up = headAt(0, 1, 0), .ahead = headAt(0, 0, 1), .r = 0.04 * hs});
  k.anchor("mouth", {.bone = "Jaw", .at = P(0, -0.028, 0.335), .r = 0.028 * hs});
  k.anchor("hat", {.bone = "Head", .at = P(0, 0.064, 0.022), .up = headAt(0, 0.9, -0.42), .r = 0.058 * hs});
  mane(k);
  tailHair(k);
  const double fe = k.b("feather");
  if (fe > 0.05) k.shag([](const ShagAt& q) { return (q.part == "foreleg" || q.part == "hindleg") && q.y < 0.175 && q.y > 0.05 ? (q.n.z < 0.5 ? 0.95 : 0.6) : 0; }, {.len = 0.085 * fe, .wide = 0.0145, .droop = 0.12, .gap = 0.021, .rise = 0.3, .way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.55, -1, n.z * 0.55 - 0.12); }});
}
SpeciesDef horse() {
  return {
    .id = "horse",
    .label = "Horse",
    .about = "From a racehorse to a donkey, a zebra and a unicorn.",
    .group = "farm",
    .plan = "quadruped",
    .scale = 2,
    .sliders = {
      {"legs", {"Legs", 0.65, 1.25}},
      {"trunk", {"Length", 0.8, 1.2}},
      {"bulk", {"Bulk", 0.75, 1.45}},
      {"belly", {"Belly", 0.8, 1.5}},
      {"neck", {"Neck", 0.7, 1.25}},
      {"head", {"Head", 0.8, 1.35}},
      {"profile", {"Profile", 0, 2}},
      {"muzzle", {"Muzzle", 0.75, 1.25}},
      {"ears", {"Ears", 0.7, 2.2}},
      {"mane", {"Mane", 0.4, 1.6}},
      {"tail", {"Tail", 0.5, 1.25}},
      {"feather", {"Feather", 0, 1.5, 0}},
    },
    .options = {
      {"mane", {"Mane", {"falling", "upright"}}},
      {"tail", {"Tail", {"full", "tufted"}}},
      {"marks", {"White on the face", {"none", "star", "blaze", "bald"}}},
      {"horn", {"Horn", {"none", "spiral"}}},
      {"socks", {"White socks", {"none", "one", "two", "four"}}},
    },
    .patterns = {"bay", "plain", "dapple", "pinto", "spotted", "stripes", "dun"},
    .shapedBy = {"seed"},
    .colors = {{"coat", "#8a4f2a"}, {"dark", "#2b211e"}, {"light", "#c79a6b"}, {"mark", "#f3eee3"}, {"mane", "#1a1312"}, {"eyes", "#4a2a18"}, {"nose", "#4b3a36"}, {"earIn", "#a37d68"}, {"hoof", "#4a3d34"}, {"mouth", "#7a3a3c"}},
    .breeds = {
      {"riding", {.label = "Riding horse", .about = "A bay with black points, easy in all its paces.", .options = {{"marks", "star"}, {"socks", "one"}}}},
      {"arabian", {.label = "Arabian", .about = "Fine-boned and fiery, a dished face and a high tail.", .size = 0.94, .body = {{"profile", 0}, {"muzzle", 0.86}, {"head", 0.94}, {"bulk", 0.92}, {"neck", 1.06}, {"trunk", 0.95}, {"ears", 0.88}, {"mane", 1.2}, {"tail", 1.1}}, .pattern = "dapple", .colors = {{"coat", "#a3a6ab"}, {"dark", "#53575f"}, {"light", "#e3e4e4"}, {"mane", "#e9e7e2"}, {"nose", "#4c4a4e"}, {"earIn", "#8d8488"}, {"hoof", "#48423e"}}, .manner = {.neck = 7, .tail = 58, .tailRun = 72, .curl = -58}}},
      {"draft", {.label = "Draft horse", .about = "A ton of patience with feathered feet.", .size = 1.1, .body = {{"bulk", 1.45}, {"legs", 0.93}, {"belly", 1.06}, {"feather", 1.15}, {"profile", 1.8}, {"neck", 0.95}, {"head", 1.04}, {"mane", 1.15}}, .options = {{"marks", "blaze"}, {"socks", "four"}}, .pattern = "plain", .colors = {{"coat", "#3f302c"}, {"dark", "#1f1917"}, {"light", "#5b463d"}, {"mane", "#1c1716"}, {"nose", "#6b5350"}, {"hoof", "#8b7a62"}}, .manner = {.neck = -2, .tempo = 0.85}}},
      {"pony", {.label = "Pony", .about = "Round, short-legged, all mane and its own mind.", .size = 0.72, .body = {{"bulk", 1.3}, {"belly", 1.32}, {"legs", 0.7}, {"trunk", 0.94}, {"neck", 0.85}, {"head", 1.16}, {"muzzle", 0.88}, {"ears", 0.8}, {"mane", 1.5}, {"tail", 1.05}, {"feather", 0.35}}, .options = {{"socks", "two"}}, .pattern = "plain", .colors = {{"coat", "#b9713a"}, {"dark", "#7a4420"}, {"light", "#dcae74"}, {"mane", "#f0ddb4"}, {"nose", "#7d5a4c"}, {"hoof", "#6b5644"}}}},
      {"mustang", {.label = "Mustang", .about = "Wild-born, tough, and painted in patches.", .size = 0.92, .body = {{"bulk", 1.05}, {"legs", 0.95}, {"head", 1.06}, {"profile", 1.2}, {"mane", 1.25}}, .options = {{"marks", "bald"}}, .pattern = "pinto", .colors = {{"coat", "#9a5a30"}, {"dark", "#4a2c1c"}, {"mane", "#3a2620"}, {"nose", "#8a625a"}}}},
      {"racer", {.label = "Racehorse", .about = "Long legs, a deep chest, and not an ounce too much.", .size = 1.04, .body = {{"legs", 1.12}, {"bulk", 0.88}, {"belly", 0.86}, {"trunk", 1.04}, {"neck", 1.1}, {"head", 0.92}, {"mane", 0.6}, {"tail", 0.92}, {"profile", 0.9}}, .options = {{"marks", "blaze"}, {"socks", "one"}}, .pattern = "plain", .colors = {{"coat", "#a2512a"}, {"dark", "#6b2f18"}, {"light", "#c98352"}, {"mane", "#8a4222"}, {"nose", "#6d4a40"}}, .manner = {.neck = 3}}},
      {"donkey", {.label = "Donkey", .about = "Big ears, a cross on its back, and a point of view.", .size = 0.74, .body = {{"ears", 2.05}, {"legs", 0.86}, {"bulk", 0.98}, {"belly", 1.2}, {"neck", 0.8}, {"head", 1.22}, {"profile", 1.5}, {"mane", 0.62}, {"tail", 0.85}}, .options = {{"mane", "upright"}, {"tail", "tufted"}}, .pattern = "dun", .colors = {{"coat", "#8d8279"}, {"dark", "#3b312c"}, {"light", "#e8dfcf"}, {"mane", "#4b3f38"}, {"nose", "#4b3a36"}, {"earIn", "#d9c8b4"}, {"hoof", "#453a33"}}, .manner = {.neck = -10, .head = 4, .tail = -4}}},
      {"zebra", {.label = "Zebra", .about = "No two striped alike, and none of them for riding.", .size = 0.84, .body = {{"ears", 1.25}, {"legs", 0.92}, {"bulk", 1.1}, {"belly", 1.16}, {"neck", 0.85}, {"head", 1.1}, {"profile", 1.25}, {"mane", 1.05}, {"tail", 0.95}}, .options = {{"mane", "upright"}, {"tail", "tufted"}}, .pattern = "stripes", .colors = {{"coat", "#f3ecdc"}, {"dark", "#231d1b"}, {"light", "#f7f2e6"}, {"mane", "#231d1b"}, {"nose", "#2b2321"}, {"earIn", "#d8c9b4"}, {"hoof", "#37302b"}}, .manner = {.neck = -3}}},
      {"unicorn", {.label = "Unicorn", .about = "Out of a tapestry: white, with one spiral horn.", .size = 0.98, .body = {{"profile", 0.35}, {"head", 0.98}, {"neck", 1.1}, {"legs", 1.05}, {"bulk", 0.95}, {"mane", 1.6}, {"tail", 1.2}}, .options = {{"horn", "spiral"}}, .pattern = "plain", .colors = {{"coat", "#f2eee6"}, {"dark", "#c9c3cc"}, {"light", "#fbf8f2"}, {"mane", "#c7d3ea"}, {"nose", "#c89c9f"}, {"eyes", "#3f5e9c"}, {"earIn", "#e2b9b6"}, {"hoof", "#c4a65a"}}, .manner = {.neck = 8, .tail = 26}}},
    },
    .skeleton = skeleton,
    .jawOpen = 6,
    .flesh = flesh,
    .paint = paint,
    .fur = FurLook{.len = 0.062, .gap = 0.0095, .much = 0.2, .dark = 0.3, .light = 0.12},
    .parts = parts,
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] + 0.02 && y > k.j("Head")[1] - 0.36 ? 1.8 : 1.0; },
    .manner = {.tail = 4, .tailRun = 34, .curl = -4, .graze = 40, .bend = 116},
    .gaits = {{"walk", {.time = 1.18, .stride = 1.86, .down = 0.62, .lift = {0.15, 0.11}, .ahead = {0.05, 0.03}, .flex = {52, 10}, .curl = 44, .tip = 36, .bob = {.much = 0.012, .times = 2, .at = 0.31}, .sway = 0.022, .roll = 2.2, .bend = 3.5, .nod = {.much = 4.5, .times = 2, .at = 0.31}}}, {"trot", {.time = 0.76, .stride = 2.75, .down = 0.4, .beats = {{"HL", 0}, {"FR", 0}, {"HR", 0.5}, {"FL", 0.5}}, .lift = {0.26, 0.2}, .ahead = {0.13, 0.05}, .flex = {84, 26}, .curl = 62, .tip = 40, .carry = -0.01, .bob = {.much = 0.042, .times = 2, .at = 0.46}, .sway = 0.008, .roll = 1.2, .bend = 2, .nod = {.much = 1.2, .times = 2, .at = 0.4}}}, {"canter", {.time = 0.62, .stride = 3.5, .down = 0.34, .beats = {{"HL", 0}, {"HR", 0.22}, {"FL", 0.24}, {"FR", 0.47}}, .lift = {0.3, 0.24}, .ahead = {0.14, 0.05}, .flex = {88, 30}, .curl = 64, .tip = 42, .carry = -0.03, .bob = {.much = 0.055, .times = 1, .at = 0.9}, .pitch = {.much = 5.5, .at = 0.06}, .arch = {.much = 5, .at = 0.95}, .roll = 1, .bend = 1, .nod = {.much = 7, .times = 1, .at = 0.08}}}, {"gallop", {.time = 0.46, .stride = 5.1, .down = 0.225, .beats = {{"HL", 0}, {"HR", 0.13}, {"FL", 0.36}, {"FR", 0.52}}, .lift = {0.4, 0.32}, .ahead = {0.14, 0.06}, .flex = {70, 34}, .curl = 72, .tip = 46, .carry = -0.07, .bob = {.much = 0.05, .times = 1, .at = 0.88}, .pitch = {.much = 4.5, .at = 0.05}, .arch = {.much = 10, .at = 0.9}, .roll = 0.8, .bend = 0.8, .nod = {.much = 8, .times = 1, .at = 0.06}}}, {"piaffe", {.time = 0.86, .stride = 0.02, .down = 0.52, .beats = {{"HL", 0}, {"FR", 0}, {"HR", 0.5}, {"FL", 0.5}}, .lift = {0.3, 0.17}, .flex = {82, 24}, .curl = 54, .tip = 22, .bob = {.much = 0.022, .times = 2, .at = 0.42}, .sway = 0.01, .roll = 1.2, .bend = 1, .nod = {.much = 1, .times = 2, .at = 0.4}}}, {"spanish", {.time = 1.7, .stride = 1.15, .down = 0.6, .beats = {{"HL", 0}, {"FL", 0.25}, {"HR", 0.5}, {"FR", 0.75}}, .lift = {0.1, 0.1}, .flex = {40, 10}, .curl = 40, .tip = 24, .bob = {.much = 0.012, .times = 2, .at = 0.3}, .sway = 0.03, .roll = 2, .bend = 3, .nod = {.much = 2, .times = 2, .at = 0.3}}}},
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_horse() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::horse());
}
}  // namespace fx
