#include "../../core/builder.h"
#include "../../core/prims.h"
#include "../clips/quadruped.h"
#include "../gait.h"
#include "../keep.h"
#include "../kit.h"
#include "../paint.h"
#include "../wear.h"

namespace fx::animals {

namespace {

using quadruped_clips::carried, quadruped_clips::graze, quadruped_clips::HUNTING, quadruped_clips::lean, quadruped_clips::lie, quadruped_clips::QUADRUPED;

/** A shorthair's bones as it stands, 1 unit = half a metre: 23 cm at the withers. */
const QuadJoints& JOINTS() {
  static const QuadJoints q{
    .body = {0.365, -0.02}, .loin = {0.374, -0.105}, .hips = {0.372, -0.225}, .chest = {0.346, 0.112},
    .neck = {{0.388, 0.172}, {0.422, 0.2}, {0.455, 0.222}}, .head = {0.486, 0.238}, .jaw = {0.478, 0.29},
    .tail = {{0.388, -0.302}, {0.374, -0.362}, {0.342, -0.413}, {0.302, -0.455}, {0.26, -0.495}, {0.224, -0.54}, {0.2, -0.592}, {0.194, -0.65}, {0.208, -0.706}, {0.24, -0.754}},
    .fore = {.x = 0.06, .foot = 0.05, .blade = {0.402, 0.104}, .shoulder = {0.297, 0.168}, .elbow = {0.212, 0.098}, .wrist = {0.074, 0.118}, .ball = {0.022, 0.138}},
    .hind = {.x = 0.062, .foot = 0.064, .hip = {0.345, -0.24}, .knee = {0.222, -0.152}, .hock = {0.11, -0.302}, .ball = {0.022, -0.252}},
    .eye = {0.0425, 0.53, 0.337}, .ear = {{0.05, 0.586, 0.28}, {0.064, 0.63, 0.275}, {0.08, 0.68, 0.275}},
  };
  return q;
}
double headOf(const Traits& t) { return 1.34 * t.body["head"] * (1 + 0.18 * t.toon); }
QuadJoints joints(const Traits& t) {
  return shaped(JOINTS(), {.legs = t.body["legs"], .trunk = t.body["trunk"], .neck = t.body["neck"], .tail = t.body["tail"], .head = headOf(t), .wide = 0.6 + 0.4 * t.body["bulk"]});
}

/** A supple back: one more joint in the ribs and one in the waist than an animal on four legs has. */
Skel supple(const Skel& s) {
  Skel out;
  for (int i = 0; i < static_cast<int>(s.names.size()); i++) {
    const Str& n = s.names[i];
    Str up = s.parent[i] < 0 ? Str() : s.names[s.parent[i]];
    if (n == "Chest" || n == "Hips") {
      const Str more = n == "Chest" ? "Ribs" : "Waist";
      out.bone(more, up, s.at[s.parent[i]].clone().lerp(s.at[i], 0.5).toArray());
      up = more;
    }
    out.bone(n, up, s.at[i].toArray());
  }
  out.legs = s.legs;
  out.roles = s.roles;
  out.roles.front = {"Ribs", "Chest"};
  out.roles.back = {"Loin", "Waist", "Hips"};
  return out;
}

/** Where the head is and how big, for the paint, and the flesh itself: worked out once for each animal. */
struct Frame { double hs, y, z; const Flesh* flesh = nullptr; };
Frame& frameOf(const Traits& t) {
  if (Frame* had = recall<Frame>(t)) return *had;
  const QuadJoints q = joints(t);
  return keep(t, Frame{headOf(t), q.head[0], q.head[1]});
}

// ---- how it moves ---------------------------------------------------------------------------------------------------------------------------------
/** The end of the tail, which is never quite still: `much` degrees, `at` in rounds. */
void tip(APose& p, double at, double much = 14) {
  const List<Str>& t = p.skel.roles.tail;
  const int n = static_cast<int>(t.size());
  for (int i = toInt(floor(n * 0.45)); i < n; i++) p.turn(t[i], 0, much * 0.4 * wave(at - 0.05 * i));
}
/** How a bone lies in the world, by what the pose has turned so far. */
Quat world(const APose& p, std::string_view bone) {
  Quat q;
  for (int i = p.skel.index[bone]; i >= 0; i = p.skel.parent[i]) if (const Quat* t = p.turns.get(p.skel.names[i])) q.premultiply(*t);
  return q.premultiply(Quat().setFromAxisAngle({0, 0, 1}, p.roll * DEG)).premultiply(Quat().setFromAxisAngle({1, 0, 0}, -p.up * DEG)).premultiply(Quat().setFromAxisAngle({0, 1, 0}, p.left * DEG));
}
/** A bone turned to where the world wants it, `k` of the way, whatever the bones before it do: round to its left, up, and tilted (its left side up). */
void aim(APose& p, std::string_view bone, double k, double left, double up, double tilt = 0) {
  const int i = p.skel.parent[p.skel.index[bone]];
  const Quat q = world(p, p.skel.names[i]).invert().multiply(Quat().setFromAxisAngle({0, 1, 0}, left * DEG)).multiply(Quat().setFromAxisAngle({1, 0, 0}, -up * DEG)).multiply(Quat().setFromAxisAngle({0, 0, 1}, tilt * DEG));
  const Quat* was = p.turns.get(bone);
  Quat now = was ? *was : Quat();
  now.slerp(q, k);
  p.turns.set(bone, now);
}
/**
 * The tail laid as the world has it and not as the hips do, `k` of the way from how it is: `way` is, for each bone of
 * it, the way it goes over the ground (degrees from straight behind, over 0 round to its left) and how steeply up.
 */
template <class Way> void trail(APose& p, double k, Way way) {
  if (k <= 0) return;
  const List<Str>& tail = p.skel.roles.tail;
  const auto at = [&](int i) -> const Vec3& { return p.skel.at[p.skel.index[tail[i]]]; };
  const Vec3 rear = Vec3(0, 0, -1).applyQuaternion(world(p, p.skel.roles.back.back()));
  const double head = atan2(-rear.x, -rear.z) / DEG;
  const int last = static_cast<int>(tail.size()) - 1;
  double rest = 0;
  for (int i = 0; i <= last; i++) {
    if (i < last) {
      const Vec3 d = at(i + 1) - at(i);
      rest = atan2(d.y, -d.z) / DEG;
    } else rest += 20;
    const V2 to = way(double(i) / last);
    aim(p, tail[i], k, head - to[0], rest - to[1]);
  }
}
/** Round the feet of a sitting cat, `end` the tip's own way: it is lifted and laid down again. */
void round(APose& p, double k, double end = 0, double lift = 0, double drop = -18) {
  static constexpr double ROUND[] = {48, 92, 130, 156, 168, 178, 190, 214, 244};
  constexpr int last = 8;
  trail(p, k, [&](double f) {
    const double i = f * last, late = max(0, f - 0.55) / 0.45;
    const int a = toInt(floor(i)), b = min(last, a + 1);
    return V2{ROUND[a] + (ROUND[b] - ROUND[a]) * (i - a) + end * late, (f < 0.2 ? drop : 0) + lift * late * late};
  });
}
/** How this cat is built: the leg length poses go by, where its joints are as it stands, and how far they are along the back. A munchkin has the back of the others on half their legs. */
struct Built { double L; Vec3 body, hips, chest, toe, paw; double rear, front, head; };
const Built& built(const APose& p) {
  const Skel& s = p.skel;
  return s.kept.get<Built>([&] {
    const auto at = [&](std::string_view b) -> const Vec3& { return s.at[s.index[b]]; };
    double L = 0;
    for (const LegDef& l : s.legs) L = L + at(l.bones[0]).y - at(l.toe).y;
    return Built{L / s.legs.size(), at("Body"), at("Hips"), at("Chest"), at("LeftToe"), at("LeftPaw"), at("Body").z - at("Hips").z, at("Chest").z - at("Body").z, at("LeftEye").x / 0.057};
  });
}
struct Sitting { double tail = 1, end = 0, lift = 0, up = 0; };
/** Sitting as a cat does: upright on folded haunches, the forepaws together before them and the tail round it all. As upright as its forelegs are long, or `up` degrees. */
void sit(APose& p, double k, const Sitting& o = {}) {
  const Built& b = built(p);
  const double seat = min(0.141, 0.5 * b.hips.y), s = o.up ? sin(o.up * DEG) : min(0.75, max(0.2, (b.chest.y + 0.06 * b.L - seat) / (1.05 * b.rear + 0.76 * b.front)));
  const double up = asin(s) / DEG, f = min(1, up / 45), z = b.body.z - 0.2 * b.L;
  p.y += k * (seat + 1.05 * b.rear * s - b.body.y) / b.L;
  p.z -= 0.2 * k;
  p.up += up * k;
  p.spine({.arch = 34 * f * k});
  p.hips(10 * k);
  p.leg("H", {.out = 0.1 * k, .ahead = k * min(0.5, (z - 0.94 * b.rear * cos(up * DEG) + 0.036 - b.toe.z) / b.L), .lay = k, .splay = 12 * k});
  p.leg("F", {.out = -0.04 * k, .ahead = (k * (z + b.front * (1 - 0.15 * f) - 0.017 * f - b.paw.z)) / b.L});
  p.neck({.up = (4 - 20 * f) * k}).head({.up = (-4 - 20 * f) * k});
  round(p, o.tail * k, o.end, o.lift);
}
/** Lying like bread: everything folded away under it. */
void loaf(APose& p, double k) {
  const double d = ramp(k, 0, 1);
  p.lie = d;
  p.sink = 0.02 * d;
  p.up += 9 * d;
  p.spine({.arch = 14 * d});
  p.leg("H", {.out = 0.06 * d, .ahead = 0.38 * d, .lay = d, .splay = 16 * d});
  p.leg("F", {.free = d, .joints = {-30, 106, -158, -10}});
  round(p, d, 10, 0, -40);
}
/** Curled up on its side, nose to tail (to its left): `k` of the way. */
void curl(APose& p, double k, double breath = 0) {
  const double d = ramp(k, 0, 1);
  p.lie = max(p.lie, d);
  p.sink = 0.03 * d - 0.2 * hold(k, 0.05, 0.4, 0.5, 0.95);
  p.roll += 42 * d;
  // (bent about the upright, whatever way up the body is)
  p.spine({.arch = 92 * d, .left = 112 * d});
  // the neck goes on round, and the head is laid down on its hind paws
  const List<Str>& n = p.skel.roles.neck;
  const Vec3 f = Vec3(0, 0, 1).applyQuaternion(world(p, "Chest"));
  const double way = atan2(f.x, f.z) / DEG;
  for (int i = 0; i < static_cast<int>(n.size()); i++) aim(p, n[i], d, way + 18 + 22 * i, -58, 20);
  aim(p, "Head", d, way + 84, -10 + 1.5 * breath, 22);
  p.leg("FL", {.free = d, .joints = {20, 40, -60, -10}});
  p.leg("FR", {.free = d, .joints = {6, 50, -80, -10}});
  p.leg("HL", {.free = d, .joints = {44, -50, 40, -10}});
  p.leg("HR", {.free = d, .joints = {40, -56, 44, -10}});
  trail(p, d, [](double f) { return V2{20 + 165 * f, f < 0.1 ? -10.0 : 0.0}; });
}
/** How high the muzzle is held over a thing on the ground: a big head on short legs has its chin further under its nose than those are long. */
double above(const APose& p, double over) { return over + 0.115 * ((built(p).head * 0.3) / built(p).L - 1); }
/** 1 for a cat whose legs go with its back, less the shorter they are: what is a leap for one is a hop for the other. */
double rangy(const APose& p) {
  const Built& b = built(p);
  return min(1, (b.L / (b.rear + b.front)) * 1.13);
}
/** Crouched over a bowl on all four, its tail on the ground: `k` of the way; the muzzle `over` leg lengths up. */
void dine(APose& p, const ClipContext& a, double k, double over = 0.09) {
  p.y -= 0.3 * k;
  p.z -= 0.05 * k;
  p.hips(14 * k);
  p.leg("H", {.ahead = 0.14 * k, .lay = 0.6 * k, .splay = 10 * k});
  graze(p, a, k, above(p, over));
  trail(p, k, [](double f) { return V2{22 + 70 * f, f < 0.5 ? -52.0 : 0.0}; });
}
/** On its back with its paws in the air, `k` of the way over. */
void belly(APose& p, double k, double u) {
  p.roll += 172 * k;
  p.lie = ramp(k, 0.1, 0.5);
  // (over its own legs, which are under it halfway)
  p.sink = 0.02 - 0.34 * hold(k, 0.02, 0.35, 0.6, 0.9);
  const double f = ramp(k, 0.1, 0.8), s = wave(u);
  p.spine({.arch = 14 * k, .left = 16 * k * s});
  p.leg("FL", {.splay = 14 * k, .free = f, .joints = {30 + 8 * s, 70, -75, -20}});
  p.leg("FR", {.splay = 14 * k, .free = f, .joints = {16 - 8 * s, 84, -85, -20}});
  p.leg("HL", {.splay = 14 * k, .free = f, .joints = {26 - 6 * s, -36, 30, -10}});
  p.leg("HR", {.splay = 14 * k, .free = f, .joints = {40 + 6 * s, -52, 40, -10}});
  p.neck({.up = -22 * k, .left = 14 * k * wave(u + 0.1)}).head({.up = -4 * k, .left = 16 * k * wave(u + 0.12), .tilt = 16 * k * s});
  trail(p, k, [&](double f) { return V2{f * 50 * wave(u + 0.2 - 0.2 * f), f > 0.7 ? 16.0 : 0.0}; });
}
/** The hair of the tail on end. (Its own bones only get thicker from the root on, so it is held straight from there.) */
void bristle(APose& p, double k) { p.scales.set("Tail1", {1 + 0.85 * k, 1 + 0.85 * k, 1}); }
struct Reach { double up = 0, ahead = 0, out = 0, flex = 40, curl = 30; };
/** One forepaw: from where it stands to a place before the face, `k` of the way. */
APose& reach(APose& p, std::string_view id, double k, const Reach& o) {
  const LegPose l = p.legs[id];
  return p.leg(id, {.out = l.out + o.out * k, .up = l.up + o.up * k, .ahead = l.ahead + o.ahead * k, .flat = 1 - ramp(k, 0, 0.35), .curl = o.curl * k, .flex = o.flex * k});
}

using A = ClipContext;

/** Standing about, going, eating, resting. */
OwnClips days() {
  return {
    {"SneakFast", HUNTING()["SneakFast"]},
    {"Idle", clipOf("Stand", "stand", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double s = wave(u);
      lean(p, 0.8 * s);
      p.breathe(u * 2);
      p.neck({.up = 2 * wave(u + 0.2), .left = 6 * wave(u + 0.05)}).head({.left = 8 * wave(u + 0.02), .tilt = 3 * wave(u * 2)});
      p.ears({.turn = 22 * hold(t, 1.2, 1.35, 2.1, 2.3)}, 'L').ears({.back = 10 * hold(t, 3.4, 3.5, 3.9, 4.1), .turn = 16 * hold(t, 3.4, 3.5, 3.9, 4.1)}, 'R');
      p.tail({.left = 9 * wave(u + 0.1), .wave = 3.5, .at = u * 2, .turns = 0.8});
      tip(p, u * 3, 16);
      p.blink(blinks(t, 0.9, 3.2, 5.1));
    })},
    {"Alert", clipOf("Prick up its ears", "stand", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.neck({.up = 16, .left = 3 * wave(u)}).head({.up = -8, .left = 5 * wave(u)});
      p.up += 3;
      p.ears({.back = -12, .turn = -10}).ears({.turn = 34 * hold(t, 1.6, 1.72, 2.3, 2.45)}, 'R');
      p.breathe(u * 4, 0.6);
      reach(p, "FR", 1, {.up = 0.16, .ahead = 0.02, .flex = 46, .curl = 50});
      p.x += 0.03;
      p.tail({.up = -6});
      tip(p, u * 4, 20);
      p.blink(blinks(t, 2.9));
    })},
    {"Sneak", clipOf("Stalk", "move", "stalk", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 0);
      stride(p, a.gaits["stalk"], u);
      p.neck({.up = -30}).level(0.95);
      p.head({.up = 3});
      p.ears({.back = -10, .turn = -8});
      p.tail({.up = -26, .wave = 2, .at = u});
      tip(p, u * 3, 24);
    })},
    {"Run", clipOf("Run", "move", "gallop", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 1);
      p.neck({.up = -10});
      const Gait& g = a.gaits["gallop"];
      const double soft = (0.35 + 0.65 * rangy(p)) / max(1, a.manner.tempo.value_or(1));
      const auto less = [&](const Two& v) { return v ? Two(v.a * soft, v.b * soft) : Two(0, 0); };
      stride(p, g.with({.lift = less(g.lift), .flex = less(g.flex), .arch = {46 * soft, 0.93}}), u);
      p.level(0.8);
      p.tail({.at = u, .turns = 0.5, .dip = 3.4});
      p.ears({.back = 24 + 8 * wave(u + 0.3)});
    })},
    {"Trot", clipOf("Trot", "move", "trot", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 0.7);
      stride(p, a.gaits["trot"], u);
      p.level(0.7);
      p.tail({.wave = 3, .at = u, .turns = 0.5, .dip = 1.4});
      p.ears({.back = 5 + 5 * wave(u * 2 + 0.2)});
    })},
    {"Canter", clipOf("Bound along", "move", "canter", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 0.8);
      stride(p, a.gaits["canter"], u);
      p.level(0.75);
      p.tail({.at = u, .turns = 0.5, .dip = 2.6});
      p.ears({.back = 10 + 8 * wave(u + 0.3)});
    })},
    {"Jump", QUADRUPED()["Jump"].with({.fn = [](APose& p, double t, double u, const A& a) {
      QUADRUPED()["Jump"].fn(p, t, u, a);
      p.up *= 0.45 + 0.55 * rangy(p);
    }})},
    {"EatStart", clipOf("Crouch to its bowl", "eat", 0.9, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      dine(p, a, ramp(t, 0, 0.9));
    }, {.into = "Eat"})},
    {"Eat", clipOf("Eat from a bowl", "eat", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double up = hold(t, 2.5, 2.75, 3.3, 3.7);
      dine(p, a, 1, 0.09 + 0.3 * up);
      // small quick bites with its head on one side, and it looks up to chew
      p.jaw(8 + 8 * wave(t * 3));
      p.head({.up = 3 * wave(t * 3 + 0.2) + 26 * up, .left = 14 * up, .tilt = 12 * wave(u) * (1 - up)});
      p.breathe(u * 2, 0.4);
      p.ears({.back = 8, .turn = 20 * hold(t, 1, 1.15, 1.7, 1.9)}, 'L').ears({.back = 8}, 'R');
      p.blink(max(0.35 * (1 - up), blinks(t, 0.6, 3)));
    })},
    {"EatEnd", clipOf("Head up again", "eat", 0.9, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      dine(p, a, 1 - ramp(t, 0, 0.9));
      p.turn("Tongue", 16 * hold(t, 0.2, 0.4, 0.5, 0.7));
      p.jaw(9 * hold(t, 0.15, 0.35, 0.55, 0.75));
    }, {.into = "Idle"})},
    {"Drink", clipOf("Lap", "eat", 3, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      dine(p, a, 1, 0.12);
      p.jaw(9 + 3 * wave(t * 4));
      p.turn("Tongue", 14 + 20 * wave(t * 4));
      p.head({.up = 1.5 * wave(t * 4)});
      p.breathe(u * 2, 0.5);
      p.ears({.back = 6, .turn = 18 * hold(t, 1.8, 1.95, 2.3, 2.5)});
      p.blink(max(0.3, blinks(t, 1.4)));
    })},
    {"Sniff", clipOf("Sniff at something", "eat", 3, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.y -= 0.12;
      p.z += 0.04;
      p.up -= 4;
      graze(p, a, 0.8, above(p, 0.15));
      p.neck({.left = 14 * wave(u)}).head({.up = 6 + 1.6 * wave(t * 4), .left = 8 * wave(u + 0.06)});
      p.breathe(t * 2, 0.4);
      p.ears({.back = -8});
      tip(p, u * 2, 18);
      p.blink(blinks(t, 1.8));
    })},
    {"SitDown", clipOf("Sit down", "rest", 1.1, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      sit(p, keys(t, {{0, 0}, {0.75, 1.015}, {1.1, 1}}), {.tail = ramp(t, 0.35, 1.05)});
    }, {.into = "Sit"})},
    {"Sit", clipOf("Sit, tail round its feet", "rest", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      sit(p, 1, {.end = 22 * wave(u * 3), .lift = 14 + 14 * wave(u * 3 + 0.2)});
      p.breathe(u * 2);
      p.neck({.left = 12 * wave(u)}).head({.up = 2 * wave(u * 2), .left = 10 * wave(u + 0.03), .tilt = 5 * wave(u + 0.3)});
      p.ears({.turn = 20 * hold(t, 2, 2.15, 2.8, 3)}, 'L').ears({.back = 9 * hold(t, 4.3, 4.4, 4.7, 4.9)}, 'R');
      // the slow blink of a cat that trusts you
      p.blink(max(blinks(t, 0.8, 5.2), hold(t, 2.8, 3.4, 3.8, 4.5)));
    })},
    {"StandUp", clipOf("Stand up from sitting", "rest", 0.9, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      sit(p, keys(t, {{0, 1}, {0.7, -0.03}, {0.9, 0}}), {.tail = 1 - ramp(t, 0, 0.5)});
    }, {.into = "Idle"})},
    {"Loaf", clipOf("Loaf", "rest", 7, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      loaf(p, 1);
      p.breathe(u * 2, 1.4);
      p.neck({.up = -10 + 3 * wave(u + 0.3), .left = 8 * wave(u)}).head({.up = -2, .tilt = 4 * wave(u + 0.2)});
      p.ears({.turn = 20 * hold(t, 2.4, 2.55, 3.3, 3.5)}, 'R');
      p.blink(0.55 + 0.45 * hold(t, 3.6, 4.4, 5.4, 6.4));
    })},
    {"FallAsleep", clipOf("Curl up", "rest", 2.8, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = keys(t, {{0.1, 0}, {2.3, 1.02}, {2.8, 1}});
      lie(p, 1 - 0.8 * ramp(t, 0.5, 1.7));
      p.lie = 1;
      curl(p, k);
      p.blink(ramp(t, 1.4, 2.4));
    }, {.into = "Sleep"})},
    {"Sleep", clipOf("Asleep, curled up", "rest", 5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      curl(p, 1, wave(u));
      p.breathe(u, 2.4);
      p.blink(1);
      p.ears({.back = 14 * hold(t, 3, 3.05, 3.1, 3.25)}, 'L').ears({.back = 8});
    })},
  };
}

/** What it says and feels, and how it fights. */
OwnClips moods() {
  return {
    {"Call", clipOf("Meow", "voice", 1.5, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.1, 0.36, 0.9, 1.3), m = keys(t, {{0.18, 0}, {0.34, 15}, {0.55, 33}, {0.8, 20}, {1.02, 0}});
      p.neck({.up = 14 * k}).head({.up = 12 * k, .tilt = 7 * k});
      p.up += 3 * k;
      p.jaw(m);
      p.turn("Chest", -4 * k);
      p.ears({.back = 7 * k, .out = 5 * k});
      p.tail({.up = 26 * k, .curl = 40 * k});
      p.blink(0.6 * hold(t, 0.3, 0.5, 0.7, 1));
    }, {.marks = {{"call", 0.24}}})},
    {"Purr", clipOf("Purr", "voice", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      sit(p, 1, {.end = 18 * wave(u * 2), .lift = 10 + 10 * wave(u * 2 + 0.2)});
      p.breathe(u * 2, 1.4);
      p.y += 0.004 * wave(t * 9);
      p.neck({.up = 8 + 0.8 * wave(t * 9), .left = 5 * wave(u)}).head({.up = 9 + 3 * wave(u), .tilt = 9 * wave(u + 0.1)});
      p.ears({.back = 7, .out = 6});
      p.blink(1);
    })},
    {"Happy", clipOf("Greet, tail up", "feel", 2.4, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      // it treads on the spot, its tail a hook in the air, and lays its cheek along a leg that is not there
      const double s = wave(u);
      p.tail({.up = 78 - a.manner.tail.value_or(0) + 4 * wave(u * 2), .curl = 66});
      tip(p, u * 4, 18);
      p.x += 0.05 * s;
      p.roll -= 5 * s;
      p.y += 0.012 * wave(u * 2);
      struct Tread { const char* id; double at; };
      for (const auto& [id, at] : {Tread{"FL", 0}, {"FR", 0.5}, {"HR", 0.1}, {"HL", 0.6}}) {
        const double l = max(0, wave(u * 2 + at));
        p.leg(id, {.up = 0.12 * l, .flat = 1 - 0.5 * l, .curl = 30 * l, .flex = 40 * l});
      }
      p.spine({.left = 16 * s});
      p.neck({.up = 8, .left = 20 * s, .tilt = 10 * s}).head({.up = 6, .left = 10 * wave(u + 0.04), .tilt = 24 * wave(u + 0.05)});
      p.ears({.back = 6 + 4 * wave(u * 2)});
      p.blink(0.35 + 0.65 * hold(abs(s), 0.4, 0.8, 1.1, 1.2));
    })},
    {"Arch", clipOf("Hunch its back and hiss", "fight", 2, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double j = 1.2 * wave(t * 9);
      p.y += 0.29 + 0.015 * wave(u * 2);
      p.left += 16;
      p.spine({.arch = 150 + 4 * wave(u * 2), .left = 14});
      p.leg("F", {.ahead = -0.3, .tip = 22}).leg("H", {.ahead = 0.36, .tip = 26});
      p.neck({.up = 42, .left = 22}).head({.up = 30 + j, .left = 16, .tilt = 6});
      p.jaw(30 + 3 * wave(t * 7));
      p.ears({.back = 52, .out = 34});
      trail(p, 1, [&](double f) { return V2{4 * wave(u * 2 - 0.1 * f), 82 + 10 * f}; });
      bristle(p, 1);
      p.blink(0.12);
    })},
    {"Threaten", clipOf("Hiss", "fight", 2.4, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      p.y -= 0.24;
      p.z -= 0.1;
      p.up -= 3;
      p.hips(16);
      p.spine({.arch = 24, .left = 10});
      p.neck({.up = -24, .left = 5 * wave(u)}).head({.up = 24 + 1.2 * wave(u * 22), .left = 4 * wave(u), .tilt = 8});
      p.jaw(26 + 3 * wave(u * 19));
      p.ears({.back = 56, .out = 40});
      reach(p, "FL", 1, {.up = 0.42 + 0.03 * wave(u * 3), .ahead = 0.24, .out = 0.1, .flex = 30, .curl = -10});
      p.tail({.up = -14 - a.manner.tail.value_or(0), .left = 26 * wave(u * 2), .wave = 14, .at = u * 2 - 0.1});
      p.breathe(u * 4);
      p.blink(0.15);
    })},
    {"Attack", clipOf("Box its ears", "fight", 1.15, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0, 0.18, 0.85, 1.15);
      const auto one = [&](double d) { return hold(t, 0.1 + d, 0.2 + d, 0.2 + d, 0.31 + d); };
      const auto hit = [&](double d) { return hold(t, 0.17 + d, 0.31 + d, 0.32 + d, 0.43 + d); };
      const double far = rangy(p), q = (0.35 + 0.65 * far) / pow(max(1, a.manner.tempo.value_or(1)), 2);
      p.up += 17 * far * k;
      p.z -= 0.06 * k;
      p.y -= 0.08 * k;
      p.hips(16 * k);
      p.x += -0.03 * k;
      p.leg("H", {.splay = 10 * k});
      // left, right, left again
      const double L = max(one(0), one(0.44)), R = one(0.22), l = max(hit(0), hit(0.44)), r = hit(0.22);
      reach(p, "FL", max(L, l), {.up = q * (1.25 * L + 0.85 * l), .ahead = q * (0.24 * L + 0.86 * l), .out = 0.3 * L - 0.16 * l, .flex = 40 * q * L, .curl = -40});
      reach(p, "FR", max(R, r), {.up = q * (1.25 * R + 0.85 * r), .ahead = q * (0.24 * R + 0.86 * r), .out = 0.3 * R - 0.16 * r, .flex = 40 * q * R, .curl = -40});
      p.spine({.left = 10 * (r - l), .twist = 9 * (r - l)});
      p.neck({.up = 6 * k}).level(0.7);
      p.head({.tilt = 8 * (l - r)});
      p.ears({.back = 50 * k, .out = 30 * k});
      p.jaw(18 * hold(t, 0.1, 0.25, 0.7, 0.9));
      p.tail({.up = -10 * k, .left = 24 * wave(t * 2) * k});
      p.blink(0.3 * max(l, r));
    }, {.marks = {{"hit", 0.3}, {"hit2", 0.52}, {"hit3", 0.74}}})},
    {"Scared", clipOf("Cower", "feel", 2.4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.y -= 0.42;
      p.z -= 0.08;
      p.spine({.arch = 20});
      p.hips(16);
      p.leg("H", {.ahead = 0.16, .lay = 0.6});
      p.neck({.up = -18}).head({.up = 10 + 0.8 * wave(u * 22), .left = 8 * wave(u)});
      p.x += 0.003 * wave(u * 22);
      p.ears({.back = 46, .out = 44});
      p.tail({.up = -20 - a.manner.tail.value_or(0), .sweep = 120});
      p.blink(blinks(t, 1.3));
      p.breathe(u * 4);
    })},
  };
}

/** Everything else a cat does all day. */
OwnClips tricks() {
  return {
    {"Groom", clipOf("Wash its face", "tricks", 5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      sit(p, 1, {.end = 16 * wave(u * 2), .lift = 8 + 8 * wave(u * 2 + 0.2)});
      p.breathe(u * 2, 0.6);
      // it licks the paw three times, and wipes with it twice from behind the ear down
      const double up = hold(t, 0.1, 0.6, 4.4, 4.9), lick = hold(t, 0.5, 0.7, 2, 2.2), w = hold(t, 2.1, 2.5, 4.1, 4.5), s = wave((t - 2.1) / 1 + 0.25) * w, tongue = max(0, wave(t * 2)) * lick;
      p.x -= 0.04 * up;
      reach(p, "FL", up, {.up = 1.33 + 0.05 * tongue + (0.36 + 0.24 * s) * w, .ahead = 1.0 - (0.28 + 0.2 * s) * w, .out = 0.04 + 0.16 * w, .flex = 30, .curl = 40 + 30 * tongue});
      p.neck({.up = -14 * up, .left = 10 * up}).head({.up = (-8 + 10 * tongue) * lick - (14 + 12 * s) * w, .left = 6 * up + 8 * w, .tilt = 6 * lick + (20 + 6 * s) * w});
      p.jaw(10 * lick + 4 * tongue);
      p.turn("Tongue", -26 * tongue + 6 * lick);
      p.ears({.back = 22 * w * (0.5 + 0.5 * s), .out = 20 * w}, 'L').ears({.back = 5 * up}, 'R');
      p.blink(max(0.6 * lick, w));
    })},
    {"Knead", clipOf("Knead", "tricks", 2.4, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      p.y -= 0.16;
      p.z -= 0.03;
      p.hips(14);
      p.leg("H", {.ahead = 0.1, .lay = 0.3});
      const double s = wave(u * 2);
      p.roll -= 3.5 * s;
      p.x += 0.025 * s;
      p.leg("FL", {.up = 0.16 * max(0, -s), .ahead = 0.22, .tip = 16 * max(0, s), .curl = 40 * max(0, -s), .flex = 46 * max(0, -s)});
      p.leg("FR", {.up = 0.16 * max(0, s), .ahead = 0.22, .tip = 16 * max(0, -s), .curl = 40 * max(0, s), .flex = 46 * max(0, s)});
      p.neck({.up = -12, .left = 6 * wave(u * 2 + 0.1)}).head({.up = 4, .tilt = 7 * wave(u * 2 + 0.15)});
      p.ears({.back = 10, .out = 10});
      p.blink(0.8 + 0.2 * wave(u));
      p.tail({.up = 20, .curl = 30});
      tip(p, u * 2, 16);
    })},
    {"Pounce", clipOf("Pounce", "tricks", 2.9, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // down flat, the hips dance from side to side, and off
      const double far = rangy(p), high = 0.56 / pow(max(1, a.manner.tempo.value_or(1)), 2) * (0.75 + 0.25 * far);
      const double c = hold(t, 0, 0.45, 1.44, 1.7), wig = hold(t, 0.5, 0.75, 1.3, 1.48) * wave(t * 4.5), v = min(1, max(0, (t - 1.6) / 0.44)), rise = 4 * v * (1 - v), air = hold(t, 1.55, 1.68, 1.94, 2.02), land = hold(t, 1.98, 2.16, 2.32, 2.85);
      p.y += (-0.42 * c - 0.26 * land) * (0.7 + 0.3 * far) + high * rise;
      p.z += -0.12 * c + 0.1 * land + 0.1 * rise;
      p.up += -5 * c + far * keys(t, {{1.48, 0}, {1.64, 27}, {1.8, 2}, {1.98, -26}, {2.2, -9}, {2.85, 0}});
      p.spine({.arch = 12 * c - 20 * hold(t, 1.55, 1.7, 1.74, 1.86) + 34 * hold(t, 1.8, 2, 2.2, 2.8)});
      p.hips(-8 * c, 20 * wig, 12 * wig);
      p.x += 0.07 * wig;
      p.leg("F", {.up = 0.6 * rise + 0.32 * hold(t, 1.5, 1.72, 1.8, 1.98), .ahead = (0.4 + 0.6 * far) * keys(t, {{0, 0}, {0.45, 0.1}, {1.5, 0.1}, {1.72, 0.42}, {1.98, 0.26}, {2.3, 0.24}, {2.85, 0}}), .flat = 1 - air, .curl = -30 * air, .flex = 70 * hold(t, 1.52, 1.68, 1.74, 1.94)});
      p.leg("H", {.up = 0.6 * rise + 0.1 * hold(t, 1.75, 1.88, 1.92, 2.04), .ahead = keys(t, {{0, 0}, {1.5, 0}, {1.68, -0.4}, {1.86, -0.1}, {2.04, 0.22}, {2.4, 0.2}, {2.85, 0}}), .flat = 1 - air, .tip = 40 * hold(t, 1.5, 1.6, 1.6, 1.7), .curl = 50 * air});
      p.shift("HL", {.up = 0.05 * max(0, wig)}).shift("HR", {.up = 0.05 * max(0, -wig)});
      p.neck({.up = -24 * c - 14 * land}).level(0.85);
      p.head({.up = -16 * land, .left = 14 * land * wave(t * 1.6)});
      p.ears({.back = -12 * c + 26 * air});
      p.tail({.up = -30 * c + 26 * air, .left = 26 * hold(t, 0.3, 0.5, 1.3, 1.5) * wave(t * 1.8)});
      p.jaw(8 * air);
      p.blink(blinks(t, 0.3));
    }, {.marks = {{"leap", 1.6}, {"land", 2.04}}})},
    {"ScratchPost", clipOf("Scratch a post", "tricks", 1.8, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      // up on its hind legs against a post before it, one paw after the other hauled down
      const double s = wave(u), l = 0.5 + 0.5 * s, r = 1 - l;
      const Built& b = built(p);
      const double y = 0.62 * b.hips.y + 0.83 * b.rear, z = b.toe.z - 0.16 * b.L + 0.04 + 0.556 * b.rear, ahead = (z + 0.6 * b.front + 0.92 * b.L - b.paw.z) / b.L;
      const auto paw = [&](double l) { return (y + 0.81 * b.front - 0.06 + 0.13 * l * (b.L / 0.3)) / b.L; };
      p.up += 60;
      p.y += (y - b.body.y) / b.L;
      p.z += (z - b.body.z) / b.L;
      p.hips(-16);
      p.spine({.arch = -14, .twist = 7 * s});
      p.roll += 3 * s;
      p.leg("H", {.out = 0.05, .ahead = -0.16});
      p.leg("FL", {.out = 0.02, .up = paw(l), .ahead = ahead, .flat = 0, .curl = -34 + 26 * r}).leg("FR", {.out = 0.02, .up = paw(r), .ahead = ahead, .flat = 0, .curl = -34 + 26 * l});
      p.neck({.up = -10}).head({.up = -42 + 4 * wave(u * 2), .tilt = 8 * s});
      p.ears({.back = 22 + 8 * wave(u * 2)});
      p.tail({.up = 10, .wave = 7, .at = u, .turns = 0.6});
      p.blink(0.3 + 0.3 * wave(u * 2));
    })},
    {"RollOver", clipOf("Roll over", "tricks", 1.8, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double down = ramp(t, 0, 0.8);
      lie(p, down);
      belly(p, keys(t, {{0.45, 0}, {1.35, 1.05}, {1.8, 1}}), 0);
      p.lie = max(p.lie, down);
      p.blink(0.5 * ramp(t, 0.8, 1.4));
    }, {.into = "BellyUp"})},
    {"BellyUp", clipOf("Belly up", "tricks", 3.2, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      belly(p, 1, u);
      p.breathe(u * 2);
      p.blink(max(0.35, hold(t, 1.8, 2.1, 2.5, 2.9)));
      p.ears({.out = 14});
      tip(p, u * 2, 16);
    })},
    {"RollBack", clipOf("Back onto its feet", "tricks", 1.5, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = keys(t, {{0.05, 1}, {0.8, -0.04}, {1, 0}});
      lie(p, 1 - ramp(t, 0.8, 1.45));
      belly(p, max(0, k), 0);
      p.lie = max(p.lie, 1 - ramp(t, 0.8, 1.45));
    }, {.into = "Idle"})},
    {"Nudge", clipOf("Push it off the table", "tricks", 4.4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      sit(p, 1, {.end = 30 * wave(u * 4), .lift = 20 + 16 * wave(u * 4 + 0.2)});
      // tap, tap, a look at you, and over it goes; then it looks after it
      const double up = hold(t, 0.2, 0.55, 2.9, 3.3), tap = hold(t, 0.6, 0.68, 0.72, 0.9) + hold(t, 1.05, 1.13, 1.17, 1.35), push = hold(t, 2.1, 2.7, 2.8, 3.2), you = hold(t, 1.4, 1.6, 1.95, 2.15), fall = hold(t, 2.7, 2.95, 3.5, 4.1);
      p.z += 0.05 * push;
      reach(p, "FR", up, {.up = 0.56 - 0.12 * tap - 0.06 * push, .ahead = 0.5 + 0.1 * tap + 0.32 * push, .out = 0.06, .flex = 24 - 20 * push, .curl = 10 - 30 * push});
      p.neck({.up = -14 * up + 8 * you - 12 * fall, .left = 16 * you - 5 * up}).head({.up = -18 * up + 22 * you - 14 * fall, .left = 34 * you, .tilt = 9 * tap - 12 * fall});
      p.ears({.back = -8 * up, .turn = 14 * you});
      p.breathe(u * 2, 0.7);
      p.blink(blinks(t, 1.75, 4.1));
    }, {.marks = {{"push", 2.75}}})},
    {"Play", clipOf("Bat at a string", "tricks", 2.4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // up on its haunches, both paws after something that swings above it
      const double s = wave(u * 2), at = 26 * wave(u);
      sit(p, 1, {.tail = 0.3, .up = 65});
      p.z -= 0.1;
      p.spine({.left = at * 0.4});
      for (const int g : {1, -1}) p.leg(g > 0 ? "FL" : "FR", {.splay = 8 + 8 * g * wave(u), .free = 1, .joints = {52 + 34 * g * s, 46 - 26 * g * s, -20 + 16 * g * s, 24}});
      p.neck({.up = 10, .left = at * 0.5}).head({.up = 12 + 4 * wave(u * 2), .left = at * 0.6, .tilt = 9 * wave(u + 0.1)});
      p.look(at * 0.3, 10);
      p.ears({.back = -10});
      p.jaw(5 + 4 * s);
      trail(p, 1, [&](double f) { return V2{20 + 130 * f + 44 * f * wave(u * 2 - 0.25 * f), f < 0.2 ? -14 : 20 * f * f}; });
      p.blink(blinks(t, 1.7));
    })},
    {"TailChase", clipOf("Chase its tail", "tricks", 1.3, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      const Vec3 root = p.skel.at[0];
      p.left += 360 * u;
      p.y -= 0.12 - 0.03 * wave(u * 4);
      p.spine({.left = 74});
      p.neck({.up = -14, .left = 44}).head({.left = 26, .tilt = 14 * wave(u * 2)});
      trail(p, 1, [&](double f) { return V2{30 + 76 * f + 8 * wave(u * 2 - f), 6}; });
      p.jaw(12 + 10 * wave(u * 4));
      p.ears({.back = 12});
      // each foot goes round with the body, one stride after the other
      for (const LegDef& l : p.skel.legs) {
        const Vec3& r = p.skel.at[p.skel.index[l.toe]];
        const bool fore = l.kind == "fore";
        const double beat = l.id == "FL" ? 0 : l.id == "HR" ? 0.1 : l.id == "FR" ? 0.5 : 0.6, f = mod(u * 4 + beat, 1), on = floor(u * 4 + beat) - beat, lift = f < 0.45 ? 0 : (f - 0.45) / 0.55;
        const double g = 90 * (on + 0.5 + ramp(lift, 0, 1)) - 45, x = r.x - root.x + (fore ? 0.1 : 0.12) * a.L * 2, z = (r.z - root.z) * 0.8, c = cos(g * DEG), s = sin(g * DEG);
        const double nx = root.x + x * c + z * s, nz = root.z - x * s + z * c;
        p.leg(l.id, {.out = ((nx - r.x) / a.L) * l.side, .up = 0.2 * sin(PI * lift), .ahead = (nz - r.z) / a.L, .curl = 30 * sin(PI * lift), .flex = 40 * sin(PI * lift), .toe = (mod((g + (fore ? 37 : -37)) + 540, 360) - 180) * l.side});
      }
    })},
  };
}

// ---- what it wears --------------------------------------------------------------------------------------------------------------------------------
/** The face's measures, for what is worn on it. */
struct Face { double hs; Kit::Local h; double pz; V3 eye; double er; };
Face face(const Kit& k) {
  const double hs = headOf(k.traits);
  const auto h = k.local("Head", hs);
  return {hs, h, 0.109 + 0.036 * k.b("muzzle"), h(0.0425, 0.044, 0.099), 0.0245 * k.b("eyes") * hs};
}
/**
 * Cloth that is the skin itself, `off` out from it, wherever `where` is over 0: it bends with the body as the skin does
 * and nothing comes through. Cut clean along the line where `where` is 0; returns those edges, each a closed line.
 */
List<List<Seam>> shell(Kit& k, std::string_view channel, const Fn<double(const Vec3& p, const Vec3& n)>& off, const Fn<double(const Vec3& p, std::string_view part)>& where) {
  const FleshMesh& m = *k.skinMesh;
  const int nv = static_cast<int>(m.pos.size() / 3);
  Sink& s = k.sink(channel);
  const auto P = [&](int i) { return Vec3().fromArray(m.pos, i * 3); };
  const auto N = [&](int i) { return Vec3().fromArray(m.nor, i * 3); };
  const List<double> f = filled(nv, [&](int i) {
    const double v = where(P(i), k.flesh.forms[m.form[i]]->part);
    return fround(v == 0 ? 1e-7 : v);
  });
  const int first = s.count();
  std::unordered_map<uint64_t, int> made;
  List<Seam> out;
  const auto put = [&](int a, int b) {
    const uint64_t key = uint64_t(min(a, b)) * nv + max(a, b);
    if (const auto was = made.find(key); was != made.end()) return was->second;
    const double t = a == b ? 0 : f[a] / (f[a] - f[b]);
    const Vec3 p = P(a).lerp(P(b), t), n = N(a).lerp(N(b), t).normalize();
    Skin skin{};
    const auto bones = [&](int i, double w) { for (int e = 0; e < 4; e++) { float& v = skin[m.si[i * 4 + e]]; v = float(v + w * m.sw[i * 4 + e]); } };
    bones(a, 1 - t);
    bones(b, t);
    const Vec3 q = p.clone().addScaledVector(n, off(p, n));
    const int i = s.vertex(q, n, (abs(n.x) > 0.55 ? q.y : q.x) * 5, q.z * 5, skin);
    made.emplace(key, i);
    out.push_back({q, skin});
    return i;
  };
  // (where the edge goes on from a point of it, and those points in the order they were found)
  std::unordered_map<int, int> next;
  List<int> starts;
  for (size_t t = 0; t < m.idx.size(); t += 3) {
    int poly[6], count = 0, cuts = 0, from = 0, to = 0;
    for (int e = 0; e < 3; e++) {
      const int a = static_cast<int>(m.idx[t + e]), b = static_cast<int>(m.idx[t + (e + 1) % 3]);
      const bool in = f[a] > 0;
      if (in) poly[count++] = put(a, a);
      if (in != (f[b] > 0)) {
        const int c = in ? put(a, b) : put(b, a);
        poly[count++] = c;
        cuts++;
        (in ? from : to) = c;
      }
    }
    for (int e = 1; e + 1 < count; e++) s.idx.insert(s.idx.end(), {poly[0], poly[e], poly[e + 1]});
    // (the edge runs from where the outline leaves the cloth to where it comes back)
    if (cuts == 2 && next.insert_or_assign(from, to).second) starts.push_back(from);
  }
  List<List<Seam>> lines;
  for (const int start : starts) {
    List<Seam> line;
    for (auto at = next.find(start); at != next.end();) {
      line.push_back(out[at->first - first]);
      const int on = at->second;
      next.erase(at);
      at = next.find(on);
    }
    if (line.size() > 8) lines.push_back(std::move(line));
  }
  return lines;
}
/** The coat of the cat that is being dressed, so that what is worn can lay the long hair under it. */
struct Coat { Sink* sink; };
/** No lock grows where `where` is over 0: it is under the cloth. */
void tuck(Kit& k, const Fn<double(const Vec3& p, std::string_view part)>& where) {
  const Coat* coat = k.kept.find<Coat>();
  if (!coat) return;
  Sink& s = *coat->sink;
  for (const Kit::Tag& t : k.tags) {
    if (t.on != "lock" || !t.at) continue;
    const Prim* form = k.flesh.weigh(t.at.x, t.at.y, t.at.z).form;
    if (where(t.at, form ? std::string_view(form->part) : "") > 0) for (int i = t.from; i < t.to; i++) Vec3(t.at.x * 0.8, t.at.y - 0.02, t.at.z).toArray(s.pos, i * 3);
  }
}
/** A hem along an edge of a `shell`: evened out, `r` thick. */
void hem(Kit& k, std::string_view channel, const List<Seam>& line, const Girth& r) {
  const int n = static_cast<int>(line.size()), w = max(2, toInt(fx::round(n / 40.0))), step = max(1, n / 48);
  const auto even = [&](int i) {
    Vec3 m;
    for (int d = -w; d <= w; d++) m.add(line[(i + d + n) % n].p);
    return m.multiplyScalar(1.0 / (2 * w + 1));
  };
  List<int> pick;
  for (int i = 0; i < n; i++) if (i % step == 0 && n - i >= step) pick.push_back(i);
  const int many = static_cast<int>(pick.size());
  sweep(k.sink(channel), mapped(pick, even), r, [&](const Vec3&, double f) { return line[pick[toInt(fx::round(f * many)) % many]].skin; }, {.closed = true, .cols = 8});
}
/** A bow of ribbon, standing out along `n`: two loops, two ends and a knot, `size` from its middle to a loop's end. */
void bow(Kit& k, const Str& channel, const Vec3& at, const Vec3& n, double size, const Skin& skin, double ends = 0.7) {
  const Vec3 x = Vec3(0, 1, 0).cross(n).normalize(), y = Vec3().crossVectors(n, x).normalize();
  for (const int s : {1, -1}) {
    for (const int side : {1, -1}) sheet(k.sink(channel), 8, 8, [&](double u, double v, Vec3& out) {
      // a loop seen from the front is wide at its end and pinched at the knot, with two folds running out of it
      const double a = u * 2 - 1, w = 0.2 + 0.42 * pow(v, 0.7) - 0.1 * pow(v, 6), deep = sin(PI * min(1, v * 0.96 + 0.04)) * 0.17 * (1 - a * a * 0.7) + 0.035 * (v < 0.98 ? 1 : 0), fold = 0.035 * cos(a * 7) * (1 - v * 0.6) * v * 2;
      out.copy(at).addScaledVector(x, s * size * (0.04 + v * (1 - 0.07 * a * a))).addScaledVector(y, a * w * size).addScaledVector(n, size * (0.1 + side * deep + fold));
    }, [&] { return skin; }, n.clone().multiplyScalar(side));
    if (ends) k.lock(at.clone().addScaledVector(n, size * 0.04), x.clone().multiplyScalar(s * 0.5).addScaledVector(y, -1).addScaledVector(n, 0.12), {.len = size * ends, .wide = size * 0.2, .thick = 0.18, .flat = x, .skin = skin, .sink = channel, .belly = 0.75});
  }
  k.bead(channel, at.clone().addScaledVector(n, size * 0.14), {size * 0.2, size * 0.23, size * 0.17}, skin, {.rows = 7, .cols = 10, .warp = [](Vec3& p) { p.x *= 1 - 0.18 * cos(p.y * 6); }});
}
struct Band { Vec3 p, n; List<RingPoint> ring; double r; };
/** The band that a collar, a bow tie and a cone hang on; `p` and `n` are its lowest place, in front. */
Band band(Kit& k, std::string_view channel, double wide = 0.24, double thick = 0.075) {
  const Anchor& a = k.need("neck");
  const List<RingPoint> ring = k.strap(channel, a.at, a.ahead, {.wide = a.r * wide, .thick = a.r * thick, .off = 0.004 + 0.008 * k.b("fur"), .skin = k.skinAt});
  const RingPoint& low = ring[toInt(fx::round(ring.size() / 2.0))];
  return {low.p, low.n, ring, a.r};
}
struct Hat { double ahead = 0, up = 0, tilt = 0, roll = 0; };
/** A thing turned round the axis of the hat's place: a profile of [radius, height] in half widths of the head. */
Mat4 onHead(const Kit& k, const Hat& o) { return k.stand("hat", {.up = o.up, .ahead = o.ahead, .tilt = o.tilt}).multiply(Mat4().makeRotationZ(o.roll * DEG)); }
/** A star of five points, flat on a surface. */
void star(Kit& k, std::string_view channel, const Vec3& at, const Vec3& n, double r, const Skin& skin) {
  const Vec3 x = Vec3(0, 1, 0).cross(n).normalize(), y = Vec3().crossVectors(n, x);
  Sink& s = k.sink(channel);
  const int base = s.count();
  s.vertex(at.clone().addScaledVector(n, r * 0.22), n, 0, 0, skin);
  for (int i = 0; i < 10; i++) {
    const double a = (i / 10.0) * PI * 2, q = i % 2 ? r * 0.45 : r;
    s.vertex(at.clone().addScaledVector(y, cos(a) * q).addScaledVector(x, -sin(a) * q), n, sin(a), cos(a), skin);
  }
  for (int i = 0; i < 10; i++) s.idx.insert(s.idx.end(), {base, base + 1 + i, base + 1 + ((i + 1) % 10)});
}

void bell(Kit& k) {
  const Band b = band(k, "strap", 0.26, 0.085);
  const double r = b.r;
  const int around = static_cast<int>(b.ring.size());
  const RingPoint& side = b.ring[toInt(fx::round(around * 0.3))];
  const Skin skin = k.skinAt(b.p);
  const Vec3 ahead = k.need("neck").ahead;
  buckle(k, "metal", side, r * 0.25, Vec3().crossVectors(ahead, side.n));
  // a line of stitches on both edges
  for (const int e : {-1, 1})
    for (int i = 0; i < around; i++) {
      const RingPoint &p = b.ring[i], &q = b.ring[(i + 1) % around];
      const auto at = [&](double f) { return p.p.clone().lerp(q.p, f).addScaledVector(ahead, e * r * 0.085).addScaledVector(p.n, r * 0.004); };
      k.cord("stitch", {at(0.2), at(0.5), at(0.8)}, r * 0.011, k.skinAt(p.p), {.cols = 4});
    }
  const Vec3 c = b.p.clone().addScaledVector(b.n, r * 0.12).add({0, -r * 0.33, 0});
  const double R = r * 0.27;
  k.cord("metal", filled(9, [&](int i) { return c.clone().add({0, R * 1.12, 0}).add({0, cos(i * 0.7) * R * 0.34, sin(i * 0.7) * R * 0.34}); }), R * 0.1, skin, {.cols = 6});
  k.bead("metal", c, R, skin, {.rows = 10, .cols = 16});
  k.cord("metal", filled(17, [&](int i) { return c.clone().add({cos((i / 16.0) * PI * 2) * R * 1.02, 0, sin((i / 16.0) * PI * 2) * R * 1.02}); }), Girth(R * 0.1, R * 0.07), skin, {.cols = 6});
  k.cord("slot", mapped(Doubles{-1, -0.5, 0, 0.5, 1}, [&](double f) { return c.clone().add({f * R * 0.62, -R * sqrt(1 - f * f * 0.384) * 0.8, R * sqrt(1 - f * f * 0.384) * 0.62}); }), R * 0.075, skin, {.cols = 6});
  for (const int f : {-1, 1}) k.bead("slot", c.clone().add({f * R * 0.62, -R * 0.64, R * 0.5}), R * 0.14, skin, {.rows = 5, .cols = 8});
}

void bowtie(Kit& k) {
  const Band b = band(k, "strap", 0.2, 0.06);
  const Vec3 n = b.n.clone().add({0, 0.35, 0.5}).normalize();
  bow(k, "bow", b.p.clone().addScaledVector(b.n, b.r * 0.02), n, b.r * 0.72, k.skinAt(b.p), 0);
}

void cone(Kit& k) {
  const Anchor& a = k.need("neck");
  const Face F = face(k);
  const double hs = F.hs;
  const Skin skin = k.on("Head");
  const Vec3 front = v3(F.h(0, 0.03, F.pz + 0.012)), from = a.at.clone().addScaledVector(a.ahead, a.r * 0.1);
  Vec3 ax = front - from;
  const double len = ax.length();
  ax.normalize();
  const Mat4 m = Mat4().lookAt(Vec3(), ax.clone().negate(), {0, 1, 0}).multiply(Mat4().makeRotationX(PI / 2)).setPosition(from);
  const double e = k.b("ears") * (k.opt("ears") == "folded" ? 0.3 : k.opt("ears") == "tufted" ? 1.2 : 1), r0 = a.r * 1.12 + 0.006, R = max(0.2 * hs, r0 + (hypot(0.058 + 0.078 * e, 0.052 + 0.02 * e) * hs + 0.012 - r0) / 0.7);
  const auto at = [&](double f) { return r0 + (R - r0) * (0.2 * f + 0.8 * pow(f, 0.3)); };
  for (const double g : {0.0, 0.003}) lathe(k.sink("cone"), mapped(Doubles{0, 0.05, 0.12, 0.22, 0.36, 0.55, 0.78, 1}, [&](double f) { return V2{at(f) + g, f * len}; }), m, skin, {.cols = 28, .flip = !g});
  const auto ring = [&](double f, double w, std::string_view ch) {
    sweep(k.sink(ch), filled(32, [&](int i) { return Vec3(cos((i / 32.0) * PI * 2) * at(f), f * len, sin((i / 32.0) * PI * 2) * at(f)).applyMatrix4(m); }), w, skin, {.closed = true, .cols = 7});
  };
  ring(1, 0.0046 * hs, "rim");
  ring(0, 0.0075 * hs, "strap");
  // where its ends lie over each other: a seam and three press studs
  const auto seam = [&](double f, double d) { return Vec3(sin(2.5 + d) * (at(f) + 0.004), f * len, cos(2.5 + d) * (at(f) + 0.004)).applyMatrix4(m); };
  k.cord("rim", {seam(0, 0), seam(0.33, 0), seam(0.66, 0), seam(1, 0)}, 0.0028 * hs, skin, {.cols = 5});
  for (const double f : {0.2, 0.5, 0.8}) k.bead("rim", seam(f, 0.1), 0.007 * hs, skin, {.rows = 5, .cols = 8});
}

void wizard(Kit& k) {
  const Anchor& a = k.need("hat");
  const double r = a.r * 0.6;
  const Mat4 m = onHead(k, {.ahead = -a.r * 0.06, .up = -r * 0.16, .tilt = -9, .roll = -5});
  const Skin s = k.on(a.bone);
  const auto P = [&](double x, double y, double z) { return Vec3(x * r, y * r, z * r).applyMatrix4(m); };
  // the crown, folded where it has been sat on, its tip hanging to one side
  const List<Vec3> line{P(0, 0, 0), P(0, 0.7, -0.02), P(0.02, 1.35, -0.1), P(0.12, 1.95, -0.3), P(0.3, 2.42, -0.6), P(0.62, 2.62, -0.88), P(0.98, 2.46, -1.06)};
  const auto at = [](double f) {
    static constexpr double wide[] = {1, 0.86, 0.7, 0.55, 0.38, 0.22, 0.05};
    const int i = min(5, toInt(floor(f * 6)));
    const double t = f * 6 - i;
    return wide[i] + (wide[i + 1] - wide[i]) * t;
  };
  const List<Vec3> c = filled(25, [&](int i) {
    const double f = (i / 24.0) * 6;
    const int j = min(5, toInt(floor(f)));
    const double t = f - j;
    const Vec3 &p0 = line[max(0, j - 1)], &p1 = line[j], &p2 = line[j + 1], &p3 = line[min(6, j + 2)];
    return Vec3().addScaledVector(p0, -0.5 * t + t * t - 0.5 * t * t * t).addScaledVector(p1, 1 - 2.5 * t * t + 1.5 * t * t * t).addScaledVector(p2, 0.5 * t + 2 * t * t - 1.5 * t * t * t).addScaledVector(p3, -0.5 * t * t + 0.5 * t * t * t);
  });
  sweep(k.sink("felt"), c, [&](double f) { return r * at(f) * (1 - 0.07 * exp(-pow((f - 0.36) / 0.025, 2)) - 0.09 * exp(-pow((f - 0.58) / 0.025, 2))); }, s, {.cols = 18, .caps = true, .up = {0, 0, 1}});
  // the brim waves, and lets the ears through
  const Mat4 big = m.clone().scale({r, r, r});
  lathe(k.sink("felt"), turned({{0.92, 0.02}, {1.3, 0.05}, {1.75, 0.03}, {2.12, -0.06}, {2.16, -0.1}, {2.1, -0.13}, {1.72, -0.05}, {1.3, -0.03}, {0.92, -0.06}}), big, s, {.cols = 32, .warp = [](Vec3& p, double q, int) { p.y += 0.13 * sin(q * 3 + 0.7) * max(0, hypot(p.x, p.z) - 1) - 0.1 * max(0, p.z - 0.8); }});
  lathe(k.sink("band"), {{1.0, 0.04}, {1.035, 0.06}, {1.0, 0.36}, {0.95, 0.37}}, big, s, {.cols = 24});
  const auto corner = [&](double x, double y) { return P(x, y, 1.07 - 0.12 * y); };
  const Vec3 b[4] = {corner(-0.2, 0.02), corner(0.2, 0.02), corner(0.2, 0.4), corner(-0.2, 0.4)};
  List<Vec3> frame;
  for (int i = 0; i < 4; i++) frame.push_back(b[i]), frame.push_back(b[i].clone().lerp(b[(i + 1) % 4], 0.5));
  sweep(k.sink("metal"), frame, r * 0.045, s, {.closed = true, .cols = 6});
  for (const auto& [f, q, z] : List<V3>{{0.17, 0.75, 0.2}, {0.3, -0.5, 0.17}, {0.22, 2.3, 0.2}, {0.42, 0.9, 0.13}, {0.2, -2, 0.19}, {0.36, 2.9, 0.15}}) {
    const Vec3 n = Vec3(sin(q), 0.22, cos(q)).transformDirection(m);
    star(k, "star", c[toInt(fx::round(f * 24))].clone().addScaledVector(n, r * at(f) * 1.0), n, r * z, s);
  }
}

void crown(Kit& k) {
  const Anchor& a = k.need("hat");
  const double r = a.r * 0.46;
  const Mat4 m = onHead(k, {.ahead = -a.r * 0.02, .up = -r * 0.12, .tilt = -6, .roll = 9});
  const Skin s = k.on(a.bone);
  const int n = 6;
  const auto y = [&](double q) {
    const double f = mod(mod((q * n) / (PI * 2), 1) + 1, 1);
    return 0.42 + 0.62 * pow(abs(f * 2 - 1), 1.3);
  };
  const auto wall = [&](double g, double sign) {
    sheet(k.sink("gold"), 5, 60, [&](double u, double v, Vec3& out) {
      const double q = u * PI * 2, R = r * (1 + 0.16 * v) + g;
      out.set(sin(q) * R, r * v * y(q), cos(q) * R).applyMatrix4(m);
    }, [&] { return s; }, [&](const Vec3& p) { return p.clone().sub(Vec3().applyMatrix4(m)).multiplyScalar(sign); }, true);
  };
  wall(0, 1);
  wall(-r * 0.07, -1);
  const auto ring = [&](double h, double w) {
    sweep(k.sink("gold"), filled(28, [&](int i) { return Vec3(sin((i / 28.0) * PI * 2) * r * (1 + 0.1 * h), r * h, cos((i / 28.0) * PI * 2) * r * (1 + 0.1 * h)).applyMatrix4(m); }), r * w, s, {.closed = true, .cols = 7});
  };
  ring(0.03, 0.085);
  ring(0.36, 0.05);
  k.bead("lining", Vec3(0, r * 0.1, 0).applyMatrix4(m), {r * 0.93, r * 0.52, r * 0.93}, s, {.rows = 8, .cols = 16});
  for (int i = 0; i < n; i++) {
    const double q = (double(i) / n) * PI * 2;
    const auto on = [&](double h, double o, double t) { return Vec3(sin(t) * r * (1 + 0.16 * h + o), r * h, cos(t) * r * (1 + 0.16 * h + o)).applyMatrix4(m); };
    k.bead("pearl", on(1.08, 0, q), r * 0.115, s, {.rows = 6, .cols = 9});
    k.bead("jewel", on(0.2, 0.03, q + PI / n), {r * 0.1, r * 0.1, r * 0.1}, s, {.rows = 5, .cols = 8});
  }
}

void jumper(Kit& k) {
  const Anchor &a = k.need("neck"), &g = k.need("girth");
  const double ly = k.j("Waist")[1], lz = k.j("Waist")[2], ey = k.j("LeftForearm")[1], ez = k.j("LeftForearm")[2], wy = k.j("LeftHand")[1], off = 0.0085 + 0.013 * k.b("fur"), cuff = ey + (wy - ey) * 0.28;
  const Vec3 neck = a.at.clone().addScaledVector(a.ahead, -a.r * 0.12);
  const auto inside = [&](const Vec3& p, std::string_view part) {
    if (part == "head" || part == "muzzle" || part == "tail" || part == "hindleg" || part == "paw") return -0.02;
    return min(-(p - neck).dot(a.ahead), p.z - (lz + 0.025 + 0.5 * (ly - p.y)), part == "foreleg" || p.y < ey ? p.y - cuff : 1);
  };
  // two light stripes let into it, their edges on the same cloth
  const double zs = g.at.z - 0.012;
  const auto stripe = [&](const Vec3& p) { return 0.011 - min(abs(p.z - zs), abs(p.z - zs + 0.05)); };
  const auto leg = [&](const Vec3& p) { return p.z > ez - 0.045 && p.y < g.at.y - 0.02; };
  const List<List<Seam>> lines = shell(k, "knit", [&](const Vec3&, const Vec3&) { return off; }, inside);
  tuck(k, [&](const Vec3& p, std::string_view part) { return inside(p, part) + (part == "neck" ? 0.04 : 0); });
  shell(k, "stripe", [&](const Vec3&, const Vec3&) { return off + 0.0014; }, [&](const Vec3& p, std::string_view part) { return min(inside(p, part), part == "foreleg" || leg(p) ? -0.01 : stripe(p)); });
  for (const List<Seam>& l : lines) {
    Vec3 c;
    for (const Seam& q : l) c.add(q.p);
    c.multiplyScalar(1.0 / l.size());
    const bool up = c.distanceTo(neck) < a.r * 0.9, low = c.y < ey + 0.02;
    hem(k, "rib", l, up ? a.r * 0.17 : low ? 0.0085 : 0.0095);
    if (up) hem(k, "rib", mapped(l, [&](const Seam& q) { return Seam{q.p.clone().addScaledVector(a.ahead, a.r * 0.2), q.skin}; }), a.r * 0.15);
  }
}

void socks(Kit& k) {
  const double top = 0.022 + (k.j("LeftHand")[1] - 0.022) * 0.92, middle = k.j("Body")[2], fore = k.j("LeftPaw")[2], hind = k.j("LeftToe")[2], thick = 0.006 + 0.005 * k.b("fur");
  const auto off = [&](const Vec3&, const Vec3& n) { return n.y < -0.5 ? 0.0022 : thick; };
  const auto leg = [](std::string_view part) { return part == "foreleg" || part == "hindleg" || part == "paw"; };
  const auto toe = [&](const Vec3& p) { return p.z - (p.z > middle ? fore : hind) - 0.018; };
  const auto sock = [&](const Vec3& p, std::string_view part) { return leg(part) ? top - p.y : -0.02; };
  tuck(k, sock);
  for (const List<Seam>& l : shell(k, "knit", off, sock)) hem(k, "rib", l, {0.0095, 0.0075});
  shell(k, "toe", [&](const Vec3& p, const Vec3& n) { return off(p, n) + 0.0012; }, [&](const Vec3& p, std::string_view part) { return leg(part) ? min(top - p.y, toe(p)) : -0.02; });
}

void cape(Kit& k) {
  const Anchor &a = k.need("neck"), &g = k.need("girth");
  const double t = g.r * 0.062, off = 0.007 + 0.016 * k.b("fur"), hy = k.j("Hips")[1], hz = k.j("Hips")[2], ky = k.j("LeftShin")[1], cy = k.j("Chest")[1];
  const Vec3 c = a.at.clone().addScaledVector(a.ahead, -a.r * 0.35);
  // from the collar over the back and the haunches, wider the further back; it stands off and falls in folds towards its edge
  const double end = hz - 0.088;
  const auto rim = [&](double z) {
    const double f = min(1, max(0, (z - end) / (c.z - end)));
    return ky + (hy - ky) * 0.12 + (cy + 0.042 - ky - (hy - ky) * 0.12) * pow(f, 0.75) + 0.007 * cos(z * 78);
  };
  const auto cloak = [&](const Vec3& p, std::string_view part) {
    if (part == "head" || part == "muzzle" || part == "tail" || part == "paw") return -0.02;
    return min(-(p - c).dot(a.ahead) + 0.004, p.z - end, p.y - rim(p.z));
  };
  const auto fall = [&](const Vec3& p, const Vec3&) {
    const double f = min(1, max(0, 1 - (p.y - rim(p.z)) / 0.085));
    return off + f * f * (0.016 + 0.007 * cos(p.z * 78 + 2.6));
  };
  tuck(k, cloak);
  for (const List<Seam>& l : shell(k, "cloth", fall, cloak)) hem(k, "hem", l, {t * 1.15, t * 0.9});
  // the collar, open under the chin and standing up at the back of the neck
  const List<RingPoint> ring = k.strap("cloth", c, a.ahead, {.wide = a.r * 0.3, .thick = t, .off = off, .skin = k.skinAt});
  const int n = static_cast<int>(ring.size());
  const auto flap = [&](double g2, double sign) {
    sheet(k.sink("cloth"), 4, 24, [&](double u, double v, Vec3& out) {
      const double q = mod((u - 0.5) * 0.72 * n + n, n);
      const int i = toInt(floor(q));
      const double e = q - i;
      const RingPoint &p = ring[i % n], &w = ring[(i + 1) % n];
      const Vec3 m = p.n.clone().lerp(w.n, e).normalize();
      out.copy(p.p).lerp(w.p, e).addScaledVector(a.ahead, a.r * (0.1 + 0.52 * v * pow(sin(PI * (0.06 + 0.88 * u)), 0.4))).addScaledVector(m, a.r * 0.32 * v * v + g2 - t * 0.3);
    }, [&](const Vec3& p) { return k.skinAt(p); }, [&](const Vec3& p) { return p.clone().sub(a.at).multiplyScalar(sign); });
  };
  flap(t * 0.7, 1);
  flap(0, -1);
  const RingPoint& low = ring[toInt(fx::round(n / 2.0))];
  const Skin s = k.skinAt(low.p);
  k.bead("clasp", low.p.clone().addScaledVector(low.n, t * 0.4), {a.r * 0.26, a.r * 0.26, a.r * 0.1}, s, {.cols = 16, .turn = {-15, 0, 0}});
  star(k, "hem", low.p.clone().addScaledVector(low.n, t * 0.4 + a.r * 0.095), low.n.clone().add({0, 0.1, 0}).normalize(), a.r * 0.18, s);
}

void backpack(Kit& k) {
  const Anchor &a = k.need("saddle"), &g = k.need("girth");
  const double r = a.r * 1.12, up = 0.004 + 0.012 * k.b("fur"), t = g.r * 0.05;
  const Skin s = k.on("Body");
  const auto boxy = [](Vec3& p) {
    const double m = either(max(abs(p.x), abs(p.y), abs(p.z)), 1), d = p.length();
    p.multiplyScalar((d / m) * 0.52 + 0.48);
  };
  const auto at = [&](double x, double y, double z) { return a.at.clone().addScaledVector(a.up, up + y * r).addScaledVector(a.ahead, z * r).add({x * r, 0, 0}); };
  k.bead("canvas", at(0, 0.42, 0.1), {r * 0.62, r * 0.46, r * 0.78}, s, {.rows = 12, .cols = 20, .warp = boxy});
  // the flap over its back end, two pockets, and the blanket rolled up on top
  k.bead("flap", at(0, 0.62, 0.02), {r * 0.66, r * 0.3, r * 0.74}, s, {.rows = 10, .cols = 20, .warp = [&](Vec3& p) { boxy(p); if (p.y < 0) p.y *= 0.4; }});
  k.sides([&](int x) {
    k.bead("canvas", at(x * 0.64, 0.32, 0.02), {r * 0.17, r * 0.28, r * 0.42}, s, {.rows = 8, .cols = 14, .warp = boxy});
    k.bead("flap", at(x * 0.68, 0.5, 0.02), {r * 0.17, r * 0.12, r * 0.45}, s, {.rows = 7, .cols = 14, .warp = boxy});
    k.bead("metal", at(x * 0.86, 0.44, 0.02), r * 0.05, s, {.rows = 5, .cols = 8});
  });
  k.cord("roll", {at(-0.8, 1.08, 0.1), at(0, 1.1, 0.1), at(0.8, 1.08, 0.1)}, r * 0.2, s, {.cols = 14});
  k.sides([&](int x) {
    sweep(k.sink("strap"), filled(16, [&](int i) { const double q = (i / 16.0) * PI * 2; return at(x * 0.42, 1.09 + cos(q) * 0.225, 0.1 + sin(q) * 0.225); }), Girth(r * 0.025, r * 0.06), s, {.closed = true, .cols = 6});
    k.cord("strap", {at(x * 0.42, 0.9, 0.3), at(x * 0.42, 0.88, 0.62), at(x * 0.42, 0.55, 0.88), at(x * 0.42, 0.3, 0.9)}, Girth(r * 0.025, r * 0.06), s);
    k.bead("metal", at(x * 0.42, 0.5, 0.9), {r * 0.09, r * 0.1, r * 0.03}, s, {.rows = 5, .cols = 8});
  });
  // straps: round the chest behind the forelegs, and before the shoulders
  const List<RingPoint> s1 = k.strap("strap", g.at, {0, 0, 1}, {.wide = g.r * 0.2, .thick = t, .off = up * 0.8});
  const Anchor& n = k.need("neck");
  const List<RingPoint> s2 = k.strap("strap", n.at.clone().addScaledVector(n.ahead, -n.r * 0.75), n.ahead.clone().add({0, 0, 0.5}), {.wide = g.r * 0.17, .thick = t, .off = up * 0.8, .skin = k.skinAt});
  const RingPoint& b = s1[toInt(fx::round(s1.size() * 0.3))];
  buckle(k, "metal", b, g.r * 0.24, {0, 1, 0}, k.trunkAt(b.p));
  k.sides([&](int x) {
    const RingPoint& f = s2[toInt(fx::round(s2.size() * (x > 0 ? 0.08 : 0.92)))];
    const auto on = [&](double e) {
      const Onto p = k.flesh.onto(f.p.clone().lerp(at(x * 0.36, 0.1, 0.5), e));
      return p.p.clone().addScaledVector(p.n, up * 0.8 + t * 0.6);
    };
    k.cord("strap", mapped(Doubles{0, 0.33, 0.66, 1}, on), Girth(t * 0.55, g.r * 0.09), k.trunkAt);
  });
}

void glasses(Kit& k) {
  const Face F = face(k);
  const double hs = F.hs, er = F.er, R = max(er * 1.32, 0.031 * hs), w = 0.0026 * hs;
  const Skin s = k.on("Head");
  const Vec3 n = Vec3(0.24, 0.02, 1).normalize(), c(F.eye[0] * 1.02, F.eye[1] - 0.002 * hs, F.eye[2] + er * 1.02 + 0.006 * hs);
  k.sides([&](int x) {
    const Vec3 m = n.clone().setX(n.x * x), o = c.clone().setX(c.x * x), a = Vec3(0, 1, 0).cross(m).normalize(), b = Vec3().crossVectors(m, a);
    const auto at = [&](double q, double r) { return o.clone().addScaledVector(a, cos(q) * r).addScaledVector(b, sin(q) * r); };
    sweep(k.sink("wire"), filled(28, [&](int i) { return at((i / 28.0) * PI * 2, R); }), w, s, {.closed = true, .cols = 7});
    sheet(k.sink("glass"), 3, 24, [&](double u, double v, Vec3& out) { out.copy(at(u * PI * 2, R * 0.97 * v)).addScaledVector(m, 0.004 * hs * (1 - v * v)); }, [&] { return s; }, m, true);
    // round the cheek and up to the root of the ear
    const Vec3 out = at(x > 0 ? 0.25 : PI - 0.25, R);
    const auto skin = [&](double u, double v, double z) {
      const Onto q = k.flesh.onto(F.h(u * x, v, z));
      return q.p.clone().addScaledVector(q.n, w * 1.6);
    };
    const Vec3 cheek = out.clone().lerp(skin(0.085, 0.052, 0.06), 0.5).add({x * 0.007 * hs, 0, 0});
    const Vec3 p2 = skin(0.088, 0.054, 0.052);
    const Vec3 p3 = skin(0.086, 0.062, 0.01);
    const Vec3 p4 = skin(0.075, 0.05, -0.02);
    k.cord("wire", {out, cheek, p2, p3, p4}, w * 0.8, s, {.cols = 6});
  });
  const auto top = [&](int x) { return c.clone().setX((c.x - R * 0.93) * x).add({0, R * 0.3, 0.004 * hs}); };
  const Vec3 on = *k.flesh.hit(F.h(0, 0.045, 0.05), {0, 0, 1});
  k.cord("wire", {top(1), Vec3(0, max(top(1).y, on.y) + 0.006 * hs, max(top(1).z, on.z + w * 1.5) + 0.003 * hs), top(-1)}, w, s, {.cols = 7});
}

void fish(Kit& k) {
  const Face F = face(k);
  const double hs = F.hs, L = 0.105;
  const Skin s = k.on("Head");
  const auto P = [&](double x, double y = 0, double z = 0) { return v3(F.h(x, -0.013 + y - 2.1 * x * x, F.pz + 0.021 + z - 1.3 * x * x)); };
  const List<Vec3> line = filled(19, [&](int i) { return P(L * (1 - (2 * i) / 18.0)); });
  // a fat body from its head (to the cat's left) to the root of its tail
  const auto w = [](double f) { return 0.0215 * pow(sin(PI * min(1, 0.09 + f * 0.85)), 0.75) + 0.0035; };
  sweep(k.sink("fish"), line, [&](double f) { return Girth(w(f) * hs, w(f) * 0.62 * hs); }, s, {.cols = 14, .caps = true, .up = {0, 1, 0}});
  sweep(k.sink("belly"), mapped(line, [&](const Vec3& p, int i) { return p.clone().add({0, -w(i / 18.0) * 0.3 * hs, 0.0008 * hs}); }), [&](double f) { return Girth(w(f) * 0.74 * hs, w(f) * 0.56 * hs); }, s, {.cols = 12, .caps = true, .up = {0, 1, 0}});
  const auto fin = [&](const Vec3& at, const Vec3& d, double len, double wide) { k.lock(at, d, {.len = len * hs, .wide = wide * hs, .thick = 0.16, .flat = d.clone().cross({0, 0, 1}), .skin = s, .sink = "fin", .belly = 0.6}); };
  fin(P(-L * 0.93), {-1, 0.62, 0}, 0.044, 0.0125);
  fin(P(-L * 0.93), {-1, -0.75, 0}, 0.044, 0.0125);
  for (const auto& [x, l] : {V2{0.035, 0.024}, V2{0.022, 0.028}, V2{0.008, 0.025}, V2{-0.006, 0.02}}) fin(P(x, 0.017), {-0.75, 1, 0}, l, 0.0065);
  fin(P(-0.02, -0.016), {-0.8, -1, 0}, 0.02, 0.006);
  fin(P(0.05, -0.004, 0.0125), {-1, -0.35, 0.3}, 0.026, 0.008);
  // the gill, the eye with nothing behind it, the mouth
  const auto gill = [&](double y, double back) { return P(0.066 - back, y, 0.0125 - abs(y) * 0.42); };
  k.cord("fin", {gill(0.014, 0), gill(0.007, 0.005), gill(0, 0.007), gill(-0.008, 0.005), gill(-0.014, 0)}, 0.0014 * hs, s, {.cols = 5});
  k.bead("eye", P(0.082, 0.004, 0.0095), {0.0058 * hs, 0.0058 * hs, 0.0032 * hs}, s, {.rows = 6, .cols = 10});
  k.bead("pupil", P(0.082, 0.004, 0.0122), {0.0027 * hs, 0.0027 * hs, 0.0014 * hs}, s, {.rows = 5, .cols = 8});
  k.cord("fin", {P(0.109, 0.0, 0.0035), P(0.103, -0.006, 0.0075), P(0.096, -0.008, 0.009)}, 0.0012 * hs, s, {.cols = 5});
}

void ribbon(Kit& k) {
  const List<Str>& t = k.skel.roles.tail;
  const int i = min(static_cast<int>(t.size()) - 2, 5);
  const Vec3 a = v3(k.j(t[i])), d = (v3(k.j(t[i + 1])) - a).normalize(), c = a.clone().addScaledVector(d, 0.02);
  const Opt<Vec3> side = k.flesh.hit(c, {1, 0, 0}, 0.3);
  const double r = (side ? side->x : 0.02) + 0.02 * k.b("fur");
  // (round its own bone: the tail's fur is thicker than its skin)
  const Skin skin = k.on(t[i]);
  Vec3 up = Vec3(1, 0, 0).cross(d).normalize();
  if (up.y < 0) up.negate();
  // (it sits a little to the left, or it is a line from the side)
  const Vec3 top = up.clone().add({0.7, 0, 0}).normalize();
  for (const int e : {-1, 0, 1})
    sweep(k.sink("ribbon"), filled(18, [&](int j) { const double q = (j / 18.0) * PI * 2; return c.clone().addScaledVector(d, e * r * 0.28).addScaledVector(up, cos(q) * r * 1.05).add({sin(q) * r * 1.05, 0, 0}); }), r * 0.17, skin, {.closed = true, .cols = 6});
  bow(k, "ribbon", c.clone().addScaledVector(top, r * 1.1), top, max(0.068, r * 2.2), skin, 0.8);
}

List<WearDef> wardrobe() {
  return {
    {.id = "cat-bell", .label = "Collar with a bell", .about = "A thin collar with a brass bell that warns the birds.", .slot = "neck",
     .channels = {{"strap", {"leather", "#b23a36"}}, {"stitch", {"cloth", "#f0dcae"}}, {"metal", {"metal", "#e0b23c"}}, {"slot", {"rubber", "#2a2018"}}}, .build = bell},
    {.id = "cat-bowtie", .label = "Bow tie", .about = "For a cat with somewhere to be.", .slot = "neck",
     .channels = {{"strap", {"cloth", "#23222a"}}, {"bow", {"cloth", "#a8283a"}}}, .build = bowtie},
    {.id = "cat-cone", .label = "The cone", .about = "The vet said ten days. It has been told, and does not agree.", .slot = "neck",
     .channels = {{"cone", {.kind = "glass", .color = "#dce8ee", .opacity = 0.38}}, {"rim", {"plastic", "#4d86a8"}}, {"strap", {"cloth", "#4d86a8"}}}, .build = cone},
    {.id = "cat-wizard", .label = "Wizard's hat", .about = "A tall hat with a bent tip, for a familiar that has been promoted.", .slot = "head",
     .channels = {{"felt", {"felt", "#3d3f86"}}, {"band", {"leather", "#6a4326"}}, {"metal", {"metal", "#d9b44a"}}, {"star", {"plastic", "#f0cf5c"}}}, .build = wizard},
    {.id = "cat-crown", .label = "Little crown", .about = "What every cat believes it is wearing.", .slot = "head",
     .channels = {{"gold", {"metal", "#e3b63f"}}, {"lining", {"cloth", "#8c2438"}}, {"jewel", {"plastic", "#c4304a"}}, {"pearl", {"plastic", "#f3ecdc"}}}, .build = crown},
    {.id = "cat-jumper", .label = "Knitted jumper", .about = "A roll-neck somebody's grandmother made, with short sleeves and a stripe.", .slot = "body",
     .channels = {{"knit", {"knit", "#b5483a"}}, {"stripe", {"knit", "#f0e2c4"}}, {"rib", {"knit", "#7e2c28"}}}, .build = jumper},
    {.id = "cat-socks", .label = "Knitted socks", .about = "Four of them. It walks as if the floor were wet.", .slot = "feet",
     .channels = {{"knit", {"knit", "#e8dcc2"}}, {"toe", {"knit", "#4f86a0"}}, {"rib", {"knit", "#4f86a0"}}}, .build = socks},
    {.id = "cat-cape", .label = "Hero's cape", .about = "A cape with a high collar and a clasp, for deeds done at four in the morning.", .slot = "back",
     .channels = {{"cloth", {"cloth", "#b02e3a"}}, {"hem", {"cloth", "#e0b140"}}, {"clasp", {"metal", "#e6bc4a"}}}, .build = cape},
    {.id = "cat-backpack", .label = "Little rucksack", .about = "A canvas rucksack with a rolled blanket: it is leaving, and will be back for supper.", .slot = "back",
     .channels = {{"canvas", {"cloth", "#7a8450"}}, {"flap", {"cloth", "#5f6a3c"}}, {"strap", {"leather", "#7b4a2a"}}, {"metal", {"metal", "#cdb368"}}, {"roll", {"stripe", "#c8623c"}}}, .build = backpack},
    {.id = "cat-glasses", .label = "Round spectacles", .about = "Wire spectacles for reading the paper by lying on it.", .slot = "face",
     .channels = {{"wire", {"metal", "#a87d3a"}}, {"glass", {.kind = "glass", .color = "#cfe6ee", .opacity = 0.2}}}, .build = glasses},
    {.id = "cat-fish", .label = "Stolen fish", .about = "A whole fish across its mouth. Nobody saw anything.", .slot = "face",
     .channels = {{"fish", {"plastic", "#8fb0bd"}}, {"belly", {"plastic", "#e6e3d2"}}, {"fin", {"cloth", "#5b7f92"}}, {"eye", {"eye", "#f4f0e0"}}, {"pupil", {"eye", "#17120f"}}}, .build = fish},
    {.id = "cat-ribbon", .label = "Ribbon on the tail", .about = "Tied there by a child who has since been forgiven.", .slot = "tail",
     .channels = {{"ribbon", {"cloth", "#d77a9b"}}}, .build = ribbon},
  };
}

// ---- the body -------------------------------------------------------------------------------------------------------------------------------------
Skel skeleton(const Traits& t) {
  Skel s = supple(quadruped(joints(t)));
  const V3 head = s.j("Head");
  const double hs = headOf(t);
  s.bone("Tongue", "Jaw", {0, head[1] - 0.0165 * hs, head[2] + 0.1 * hs});
  return s;
}

/** A round paw with four toes let into its front. */
void paw(Flesh& f, const V3& at, const Str& bone, double thin) {
  const double x = at[0], y = at[1], z = at[2];
  f.ball({.part = "paw", .bone = bone, .at = {x, y + 0.002, z + 0.002}, .r = {0.029 * thin, 0.022, 0.034}, .k = 0.012});
  for (const auto& [dx, dz] : {V2{-0.021, 0.018}, V2{-0.0076, 0.029}, V2{0.0076, 0.029}, V2{0.021, 0.018}}) f.ball({.part = "paw", .bone = bone, .at = {x + dx * thin, y - 0.006, z + dz}, .r = {0.0094 * thin, 0.0135, 0.0165}, .k = 0.0035});
}

void legs(Kit& k) {
  Flesh& f = k.flesh;
  const double w = k.b("bulk"), thin = 0.7 + 0.3 * w + 0.12 * k.b("fur");
  const V3 sh = k.j("LeftUpperArm"), el = k.j("LeftForearm"), wr = k.j("LeftHand"), ba = k.j("LeftPaw"), hp = k.j("LeftThigh"), kn = k.j("LeftShin"), ho = k.j("LeftFoot"), bt = k.j("LeftToe");
  f.limb("fore", 0.038, [&] {
    f.tube({.part = "foreleg", .bones = {"LeftBlade", "LeftUpperArm", "LeftForearm", "LeftHand", "LeftPaw"}, .keys = {
      {.p = {sh[0] * 0.72, sh[1] + 0.105, sh[2] - 0.06}, .r = {0.024 * w, 0.05}},
      {.p = {sh[0] * 0.95, sh[1] + 0.01, sh[2] - 0.022}, .r = {0.034 * w, 0.05}},
      {.p = {el[0] * 1.02, el[1] + 0.008, el[2] + 0.014}, .r = {0.028 * thin, 0.036}},
      {.p = {el[0], el[1] + (wr[1] - el[1]) * 0.45, el[2] + (wr[2] - el[2]) * 0.45 + 0.006}, .r = {0.022 * thin, 0.024 * thin}},
      {.p = wr, .r = {0.0175 * thin, 0.019 * thin}},
      {.p = {ba[0], ba[1] + 0.022, ba[2] - 0.008}, .r = 0.019 * thin},
    }, .k = 0.018, .side = {1, 0, 0}});
    paw(f, ba, "LeftPaw", thin);
  });
  f.limb("hind", 0.042, [&] {
    f.tube({.part = "hindleg", .bones = {"LeftThigh", "LeftShin", "LeftFoot", "LeftToe"}, .keys = {
      {.p = {hp[0] * 0.78, hp[1] + 0.005, hp[2] + 0.0}, .r = {0.044 * w, 0.074}},
      {.p = {kn[0] + 0.004, (hp[1] + kn[1]) / 2, (hp[2] + kn[2]) / 2 - 0.014}, .r = {0.046 * w, 0.071}},
      {.p = {kn[0] + 0.006, kn[1], kn[2] - 0.018}, .r = {0.034 * thin, 0.046}},
      {.p = {ho[0], (kn[1] + ho[1]) / 2, (kn[2] + ho[2]) / 2 - 0.004}, .r = {0.0195 * thin, 0.027}},
      {.p = {ho[0], ho[1] + 0.004, ho[2] + 0.002}, .r = {0.0155 * thin, 0.019}},
      {.p = {bt[0], (ho[1] + bt[1]) / 2, (ho[2] + bt[2]) / 2}, .r = {0.0165 * thin, 0.0165}},
      {.p = {bt[0], bt[1] + 0.014, bt[2] - 0.002}, .r = 0.0185 * thin},
    }, .k = 0.018, .side = {1, 0, 0}});
    paw(f, bt, "LeftToe", thin);
  });
  f.crease({{sh[0] * 0.8, sh[1] + 0.12, sh[2] - 0.105}, {sh[0] + 0.02, sh[1] + 0.03, sh[2] - 0.085}, {el[0] + 0.026, el[1] + 0.035, el[2] - 0.028}}, 0.011, 0.006);
  f.crease({{hp[0] * 0.8, hp[1] + 0.05, hp[2] + 0.07}, {hp[0] + 0.02, hp[1] - 0.045, hp[2] + 0.082}, {kn[0] + 0.024, kn[1] + 0.02, kn[2] + 0.028}}, 0.011, 0.006);
}

/** Folds of a skin a size too big: over the brow, round the neck, behind the elbow, before the knee. */
void folds(Kit& k) {
  Flesh& f = k.flesh;
  const double hs = headOf(k.traits);
  const auto h = k.local("Head", hs);
  const V3 n = k.j("Neck2"), e = k.j("LeftForearm"), s = k.j("LeftShin");
  for (const auto& [y, z] : {V2{0.072, 0.112}, V2{0.084, 0.103}, V2{0.095, 0.09}}) f.crease({h(-0.03, y - 0.006, z), h(0, y + 0.002, z + 0.004), h(0.03, y - 0.001, z - 0.004), h(0.052, y - 0.014, z - 0.02)}, 0.0045 * hs, 0.007 * hs);
  for (const double d : {0.0, 0.024, 0.048}) f.crease({{0, n[1] - 0.075 - d * 0.5, n[2] + 0.075 - d * 0.2}, {0.05, n[1] - 0.045 - d, n[2] + 0.045 - d * 0.3}, {0.068, n[1] + 0.0 - d, n[2] - 0.01 - d}, {0.03, n[1] + 0.05 - d * 0.9, n[2] - 0.045 - d}}, 0.007, 0.0075);
  for (const double d : {0.0, 0.02, 0.04}) {
    f.crease({{e[0] + 0.03, e[1] + 0.05 + d, e[2] - 0.04 - d * 0.6}, {e[0] + 0.036, e[1] + 0.085 + d * 0.8, e[2] - 0.055 - d}, {e[0] + 0.02, e[1] + 0.13, e[2] - 0.07 - d}}, 0.007, 0.01);
    f.crease({{s[0] + 0.02, s[1] + 0.035 + d, s[2] + 0.035 + d * 0.5}, {s[0] + 0.034, s[1] + 0.07 + d, s[2] + 0.02 + d * 0.6}}, 0.007, 0.01);
  }
}

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const double w = k.b("bulk"), fur = k.b("fur"), hs = headOf(k.traits), mz = k.b("muzzle"), fat = 0.012 * fur, big = max(0, w - 1), ey = k.b("eyes");
  f.cell = 0.0115;
  const V3 body = k.j("Body"), hips = k.j("Hips"), chest = k.j("Chest"), waist = k.j("Waist"), arm = k.j("LeftUpperArm");
  // the trunk: narrow and deep at the ribs, a tucked waist, a round rump; what a fat one has hangs under its belly
  f.tube({.part = "trunk", .bones = {"Hips", "Waist", "Loin", "Body", "Ribs", "Chest"}, .keys = {
    {.p = {0, hips[1] - 0.026, hips[2] - 0.098}, .r = {0.044 * w, 0.046}},
    {.p = {0, hips[1] - 0.03, hips[2] - 0.03}, .r = {0.086 * w + fat, 0.083 + fat, 0.08 * w + fat}},
    {.p = {0, waist[1] - 0.032, waist[2] + 0.012}, .r = {0.074 * w + fat + 0.03 * big, 0.066 + fat, 0.075 * w + fat + 0.09 * big}},
    {.p = {0, body[1] - 0.034, body[2] - 0.02}, .r = {0.086 * w + fat + 0.03 * big, 0.069 + fat, 0.093 * w + fat + 0.095 * big}},
    {.p = {0, chest[1] - 0.022, chest[2] - 0.045}, .r = {0.092 * w + fat, 0.08 + fat, 0.109 * w + fat + 0.02 * big}},
    {.p = {0, chest[1] - 0.022, chest[2] + 0.03}, .r = {0.082 * w + fat, 0.084 + fat, 0.096 * w + fat}},
    {.p = {0, arm[1] + 0.022, arm[2] + 0.022}, .r = {0.056 * w + fat, 0.062, 0.062 * w + fat}},
  }, .k = 0.045});
  const V3 n1 = k.j("Neck1"), n2 = k.j("Neck2"), n3 = k.j("Neck3");
  const auto h = k.local("Head", hs);
  f.tube({.part = "neck", .bones = {"Chest", "Neck1", "Neck2", "Neck3", "Head"}, .keys = {
    {.p = {0, n1[1] - 0.05, n1[2] - 0.045}, .r = {0.07 * w + fat, 0.075}},
    {.p = {0, n2[1] - 0.018, n2[2] - 0.01}, .r = {0.064 * w + fat * 1.5, 0.068 + fat, 0.07 + fat * 1.8}},
    {.p = {0, n3[1], n3[2]}, .r = {0.062 * w + fat * 1.5, 0.062 + fat, 0.064 + fat * 1.8}},
    {.p = h(0, 0.02, 0.03), .r = 0.05 * hs},
  }, .k = 0.045});
  // the head: a ball of a skull, wide cheeks, two round pads and a small chin
  const double pz = 0.109 + 0.036 * mz;
  f.ball({.part = "head", .bone = "Head", .at = h(0, 0.042, 0.044), .r = {0.088 * hs, 0.066 * hs, 0.081 * hs}, .k = 0.03 * hs});
  f.tube({.part = "muzzle", .bones = {"Head"}, .keys = {
    {.p = h(0, 0.058, 0.1), .r = {0.024 * hs, 0.02 * hs}},
    {.p = h(0, 0.024, pz - 0.001), .r = {0.0185 * hs, 0.0165 * hs, 0.02 * hs}},
  }, .k = 0.026 * hs});
  // (a muzzle that comes out of the face with its underside, not a beak set on it)
  f.tube({.part = "muzzle", .bones = {"Head"}, .keys = {
    {.p = h(0, 0.004, 0.075), .r = {0.042 * hs, 0.034 * hs}},
    {.p = h(0, 0.003, pz - 0.012), .r = {0.029 * hs, 0.0225 * hs, 0.026 * hs}},
  }, .k = 0.024 * hs});
  f.ball({.part = "muzzle", .bone = "Head", .at = h(0, -0.0225, pz - 0.009), .r = {0.0205 * hs, 0.0165 * hs, 0.0205 * hs}, .k = 0.012 * hs});
  f.both([&] {
    f.ball({.part = "head", .bone = "Head", .at = h(0.05, 0.01, 0.058), .r = {0.043 * hs, 0.041 * hs, 0.044 * hs}, .k = 0.028 * hs});
    f.ball({.part = "muzzle", .bone = "Head", .at = h(0.0185, 0.0055, pz), .r = {0.0225 * hs, 0.019 * hs, 0.0215 * hs}, .k = 0.01 * hs});
    f.dig({.cut = "socket", .at = h(0.0445, 0.044, 0.108), .r = {0.0225 * ey * hs, 0.0195 * ey * hs, 0.02 * hs}, .k = 0.012 * hs});
  });
  f.crease({h(0, 0.016, pz + 0.024), h(0, 0.004, pz + 0.024), h(0, -0.012, pz + 0.018)}, 0.0045 * hs, 0.006 * hs);
  f.mouth({.corner = h(0, -0.008, 0.111), .tip = h(0, -0.0125, pz + 0.03), .open = 8, .gap = 0.0036 * hs});
  // (called something else than the inside of the mouth, so that the paint has a say in it: how deep it is says what is lip and what is red)
  f.cutAs("lips");
  frameOf(k.traits).flesh = &f;

  f.both([&] { legs(k); });
  if (k.opt("coat") == "naked") f.both([&] { folds(k); });
  f.finer('y', 0, 0.05, 1.8);
  f.finer('y', h(0, -0.045, 0)[1], h(0, 0.1, 0)[1], 2);
  f.finer('z', h(0, 0, 0.08)[2], h(0, 0, 0.17)[2], 1.9);

  const List<Str>& tail = k.skel.roles.tail;
  const V3 end = k.j(tail.back());
  const double plume = 0.024 * fur;
  f.limb("tail", 0.016, [&] {
    f.tube({.part = "tail", .bones = listOf<Str>("Hips", tail), .keys = listOf<TubeKey>(
      TubeKey{{0, hips[1] - 0.004, hips[2] - 0.06}, 0.028},
      mapped(tail, [&](const Str& b, int i) { return TubeKey{k.j(b), 0.0215 - 0.0007 * i + plume * sin(min(1, (i + 1) / 5.0) * PI * 0.62)}; }),
      TubeKey{{0, end[1] + 0.029 * k.b("tail"), end[2] - 0.046 * k.b("tail")}, 0.0125 + 0.4 * plume}
    ), .k = 0.02});
  });
}

// ---- its coat -------------------------------------------------------------------------------------------------------------------------------------
/** A drawn line through points of the face, thick in its middle and thin at its ends: 1 on it, 0 beside it. */
double line(double a, double b, std::initializer_list<V2> pts, double wide) {
  const V2* q = pts.begin();
  const int n = static_cast<int>(pts.size());
  double m = 9, at = 0;
  for (int i = 0; i + 1 < n; i++) {
    const double x0 = q[i][0], y0 = q[i][1], dx = q[i + 1][0] - x0, dy = q[i + 1][1] - y0;
    const double k = min(1, max(0, ((a - x0) * dx + (b - y0) * dy) / (dx * dx + dy * dy))), d = hypot(a - x0 - dx * k, b - y0 - dy * k);
    if (d < m) m = d, at = (i + k) / (n - 1);
  }
  return 1 - edge(m, wide * (0.35 + 0.9 * sin(PI * min(1, 0.12 + 0.8 * at))), wide * 0.45);
}

/** The dark of a tabby, 0 to 1: bars down the flanks (or a whorl, or spots), rings round the legs and the tail, and on the head an M and the lines from the eyes. */
double tabby(const Spot& p, const Traits& t, double u, double v, double w, bool front, bool leg, bool head, double wild) {
  const double seed = t.seed;
  if (head) {
    const double m = front ? max(line(u, v, {{0.068, 0.07}, {0.048, 0.098}, {0.032, 0.103}, {0.02, 0.078}, {0.014, 0.066}}, 0.0042), line(u, v, {{0, 0.088}, {0, 0.116}}, 0.004)) : 0;
    const double crown = v > 0.07 && w < 0.09 ? max(line(u, w, {{0.016, 0.1}, {0.013, 0.05}, {0.012, -0.02}}, 0.005), line(u, w, {{0.042, 0.09}, {0.034, 0.05}, {0.032, -0.02}}, 0.005), line(u, w, {{0, 0.08}, {0, -0.03}}, 0.004)) : 0;
    // (and a dark line from the corners of the eye, down beside the nose and out: what makes it an almond)
    const double cheek = u > 0.045 ? max(line(w, v, {{0.108, 0.036}, {0.075, 0.024}, {0.04, 0.03}, {0.015, 0.04}}, 0.0044), line(w, v, {{0.098, 0.006}, {0.068, -0.006}, {0.035, 0.0}}, 0.0046), line(w, v, {{0.05, -0.03}, {0.02, -0.018}}, 0.005)) : 0;
    return max(m, crown, cheek);
  }
  if (p.part == "tail") return max(stripes(p, p.along, 0.062, 0.42, 0.12, seed), edge(p.s, 0.9, 0.02));
  if (p.part == "neck") return max(stripes(p, p.along, 0.05, 0.4 * (1 - p.under(-30, 40)), 0.35, seed) * (1 - edge(p.round, 62, 8)), edge(p.round, 76 + 6 * wild, 8));
  if (leg && (p.s > 0.36 || p.part == "paw")) return p.part == "paw" ? 0 : stripes(p, p.along, 0.042, 0.44 * edge(p.nx * p.side, -0.35, 0.5) * (1 - edge(p.s, 0.93, 0.08)), 0.3, seed);
  const double spine = leg ? 0 : edge(p.round, 74 + 7 * wild, 7), low = leg ? 1 : edge(p.round, -44 + 16 * wild, 24) * (1 - 0.85 * edge(p.nz, 0.5, 0.3));
  if (t.pattern == "spotted") return max(spine, spots(p, 0.058, 0.33, seed) * low);
  if (t.pattern == "marble") {
    const double d = hypot((p.z + 0.07) * 0.85, (p.y - 0.36) * 1.25) + 0.012 * wild;
    return max(spine, stripes(p, d + 0.02, 0.062, 0.52, 0.1, seed) * low);
  }
  return max(spine, stripes(p, p.z + 0.2 * p.y, 0.047, low * (0.2 + 0.52 * noise(p.x, p.y, p.z, 0.05, seed + 9)), 0.55, seed));
}

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Frame& F = frameOf(t);
  const Str& pat = t.pattern;
  const double hs = F.hs;
  const bool leg = p.part == "foreleg" || p.part == "hindleg" || p.part == "paw", head = p.part == "head" || p.part == "muzzle", ear = p.on == "ear";
  // the head has places of its own: out from the middle, up and ahead of its joint, whatever its size
  const double u = abs(p.x) / hs, v = (p.y - F.y) / hs, w = (p.z - F.z) / hs, wild = (noise(p.x, p.y, p.z, 0.03, t.seed) - 0.5) * 2;
  const bool front = head && w > 0.055;
  p.set(c["coat"]);
  const bool striped = pat == "tabby" || pat == "marble" || pat == "spotted", naked = t.options["coat"] == "naked";
  if (striped || pat == "solid") {
    const double k = pat == "solid" ? 0.35 : 0.8;
    if (!leg && !head && p.part != "tail") p.mix(c["light"], k * p.under(-38 + 14 * wild, 22));
    if (leg && p.nx * p.side < -0.35) p.mix(c["light"], 0.5 * k);
    if (head) p.mix(c["light"], k * max(1 - edge(v, 0.0 + 0.016 * edge(w, 0.09, 0.05) + 0.004 * wild, 0.008), front ? 0.75 * (1 - edge(hypot((u - 0.043) * 1.0, v - 0.05), 0.037 * t.body["eyes"], 0.005)) * edge(u, 0.012, 0.008) : 0));
  }
  const double dark = striped || pat == "calico" ? tabby(p, t, u, v, w, front, leg, head, wild) : 0;
  if (striped) p.mix(c["dark"], dark * (ear ? 0 : 0.92));
  if (ear && striped) p.mix(c["dark"], 0.35 + 0.5 * edge(p.y, F.y + 0.14 * hs, 0.02));
  if (pat == "solid") p.mix(c["dark"], 0.35 * edge(p.round, 58, 40) * (leg || head ? 0 : 1));
  if (naked) {
    const auto brow = [&](double b) { return line(u, v, {{0, b + 0.002}, {0.03, b - 0.002}, {0.055, b - 0.014}}, 0.0026); };
    const double fold = head ? (front ? max(brow(0.074), brow(0.086), brow(0.098)) : 0)
      : p.part == "neck" ? stripes(p, p.along, 0.03, 0.14, 0.6, t.seed)
      : p.part == "trunk" ? stripes(p, p.z + 0.5 * p.y, 0.046, 0.13, 0.5, t.seed) * edge(abs(p.s - 0.5), 0.27, 0.1)
      : leg && p.s < 0.5 ? stripes(p, p.along, 0.034, 0.12, 0.6, t.seed) : 0;
    p.mix(c["dark"], 0.55 * fold).mix(c["nose"], 0.35 * patches(p, 0.09, 0.4, t.seed));
  }
  if (pat == "points") {
    const double mask = 1 - edge(hypot(u * 1.05, v - 0.018, (w - 0.13) * 0.9) + 0.006 * wild, 0.068, 0.03), low = leg ? edge(p.s + (p.part == "paw" ? 1 : 0) + 0.05 * wild, 0.6, 0.22) : 0;
    p.mix(c["light"], 0.6 * p.under(-30, 30) * (leg || head ? 0 : 1)).mix(c["dark"], 0.95 * max(head ? mask : 0, ear ? 1 : 0, low, p.part == "tail" ? edge(p.s, 0.12, 0.2) : 0));
  }
  if (pat == "calico") {
    const double a = patches(p, 0.17, 0.48, t.seed + 3), b = patches(p, 0.15, 0.4, t.seed + 40), up = leg ? (p.part == "paw" ? 0 : 1 - edge(p.s, 0.45, 0.1)) : 1 - p.under(-30, 12);
    const double L = head && !(front && (u < 0.012 + 0.004 * wild || v < 0.012)) ? 1 : head ? 0 : up;
    p.mix(c["patch"], L * (head ? (p.x > 0 ? 1 : 0) : a)).mix(c["dark"], L * (head ? (p.x < 0 ? 1 : 0) : b));
    if (head && p.x > 0) p.mix(c["dark"], 0.3 * dark * L);
    if (p.part == "tail") p.mix(p.s > 0.5 ? c["dark"] : c["patch"], 1);
  }
  // white: a shirt front, gloves, a blaze up the nose
  const std::string_view white = pat == "tuxedo" ? std::string_view("bib") : std::string_view(t.options["white"]);
  if (white != "none" && pat != "calico" && !ear) {
    double k = leg ? 1 - edge(p.y, (p.part == "hindleg" ? 0.075 : 0.05) + 0.014 * wild, 0.004) : 0;
    if (white == "bib") {
      if (head) k = max(1 - edge(v, 0.016 * edge(w, 0.09, 0.06) + 0.003 * wild, 0.004), front ? 1 - edge(u, 0.026 - 0.36 * max(0, v - 0.012) + 0.002 * wild, 0.004) : 0);
      else if (p.part == "neck" || p.part == "trunk") k = max(p.part == "trunk" ? p.under(-46 + 16 * wild, 5) : 0, (p.part == "neck" || p.s > 0.7 ? 1 : 0) * edge(0.8 * p.nz - 0.5 * p.ny, 0.36 + 0.22 * wild, 0.05));
    }
    p.mix(c["light"], k);
  }
  if (p.part == "muzzle" && p.on.empty()) for (const auto& [a, b] : {V2{0.018, 0.01}, V2{0.027, 0.012}, V2{0.022, 0.003}, V2{0.031, 0.004}}) p.mix(c["dark"], 0.8 * (1 - edge(hypot(u - a, v - b), 0.0016, 0.0012)));
  // the lips: a dark line along both edges, and red behind it, ever darker down the throat
  if (p.on.empty() && head) {
    const double pz = 0.109 + 0.036 * t.body["muzzle"], f = w - 0.111, off = abs(v + 0.008 + (0.0045 * f) / (pz - 0.081)), d = f < 0 ? hypot(off, f) - 0.0018 : off - 0.0018 - 0.07 * f, deep = p.cut == "lips" || d < 0.0025 ? -F.flesh->at(p.x, p.y, p.z) / hs : 0;
    p.mix(c["lips"], 0.95 * max(1 - edge(d, 0.0034, 0.0008), edge(deep, 0.0022, 0.001)));
    if (deep > 0) p.mix(c["mouth"], edge(deep, 0.0075, 0.002)).tone(1 - 0.6 * edge(deep, 0.03, 0.02));
  }
  if (p.on == "earIn") p.set(c["earIn"]).mix(c["dark"], pat == "points" ? 0.35 : 0.08);
  if (p.on == "earFur") p.set(c["light"]).mix(c["coat"], 0.2);
  // (the pen leaves alone what has no way to go along: the ball of the head, the ends of the trunk)
  if (p.on.empty() && (head || p.part == "paw" || (p.part == "trunk" && (p.s > 0.95 || p.s < 0.04)) || (p.part == "neck" && p.s < 0.04) || naked)) p.on = "skin";
}

// ---- what is not its skin -------------------------------------------------------------------------------------------------------------------------
/** The lower lids, so that the ball of the eye comes out between two lids; over the upper ones a finer shell with a dark edge, which shuts without a gap; and a glint that lies flat, under them. */
void lids(Kit& k, const V3& at, double r, const V3& dir, double lid, double slant) {
  const int rows = 5, cols = k.n(14);
  const double R = r * 1.06;
  k.sides([&](int s, const Str& side) {
    const Vec3 c(at[0] * s, at[1], at[2]), z = Vec3(dir[0] * s, dir[1], dir[2]).normalize(), x = Vec3(0, 1, 0).cross(z).normalize(), y = Vec3().crossVectors(z, x);
    const Skin head = k.on("Head");
    k.coat("lid", [&](Sink& sink) {
      Floats P((rows + 1) * (cols + 1) * 3), H(P.size());
      for (int i = 0; i <= rows; i++)
        for (int j = 0; j <= cols; j++) {
          // (its edge is highest at the outer corner)
          const double a = ((double(j) / cols) * 2 - 1) * 86 * DEG, e = -(46 + 10 * cos(a) - 9 * sin(a) * s + (double(i) / rows) * 80) * DEG, q = i ? R : R * 0.97;
          const int n = (i * (cols + 1) + j) * 3;
          const Vec3 p = c.clone().addScaledVector(x, sin(a) * q).addScaledVector(z, cos(a) * cos(e) * q).addScaledVector(y, cos(a) * sin(e) * q);
          p.toArray(P, n);
          (p - c).toArray(H, n);
        }
      addGrid(sink, rows + 1, cols + 1, P, [&](int, int) -> const Skin& { return head; }, {.hint = &H});
    }, {c.x + z.x * r * 0.5, c.y - r * 1.5, c.z + z.z * r * 0.5});
    const Skin skin = k.on(side + "Lid"), eye = k.on(side + "Eye");
    const auto over = [&](double u, double v, double q) {
      const double a = (u * 2 - 1) * 88 * DEG, e = 62 - lid + (178 - 62 + lid) * v, t = (e - sin(a) * slant * s * (1 - v)) * DEG;
      return c.clone().addScaledVector(x, sin(a) * q).addScaledVector(z, cos(a) * cos(t) * q).addScaledVector(y, cos(a) * sin(t) * q);
    };
    k.coat("lid", [&](Sink& sink) { sheet(sink, 14, k.n(18), [&](double u, double v, Vec3& out) { out.copy(over(u, v, r * 1.1)); }, [&] { return skin; }, [&](const Vec3& q) { return q - c; }); }, {c.x + z.x * r * 0.5, c.y + r * 1.4, c.z + z.z * r * 0.5});
    sweep(k.sink("eyeWhite"), filled(15, [&](int i) { return over(0.02 + (i / 14.0) * 0.96, 0, r * 1.085); }), [&](double f) { return r * (0.02 + 0.05 * sin(PI * f)); }, skin, {.cols = 6});
    // (a ball of light would shine through a lid that is shut)
    const Vec3 g = Vec3().addScaledVector(z, cos(0.72)).addScaledVector(x, sin(0.72) * cos(118 * DEG)).addScaledVector(y, sin(0.72) * sin(118 * DEG)), gx = Vec3(0, 1, 0).cross(g).normalize(), gy = Vec3().crossVectors(g, gx);
    sheet(k.sink("glint"), 3, 14, [&](double u, double v, Vec3& out) {
      const double a = u * PI * 2, w = 0.25 * v;
      out.copy(c).addScaledVector(g, cos(w) * r * (1.05 - 0.015 * v * v)).addScaledVector(gx, sin(w) * cos(a) * r * 1.05).addScaledVector(gy, sin(w) * sin(a) * r * 1.05);
    }, [&] { return eye; }, g, true);
  });
}

/** Where the coat is long: whiskered cheeks, a shirt front, breeches, a brush of a tail; and on a Maine Coon or a Persian a ruff and skirts. */
void longCoat(Kit& k, double fur) {
  const double hs = headOf(k.traits), len = 0.024 + 0.036 * fur, more = max(0, fur - 0.6);
  const V3 at = k.j("Head");
  const ShagOptions o{.len = len, .wide = 0.0105 + 0.004 * fur, .thick = 0.3, .droop = 0.12, .points = fur > 0.8 ? 3 : 4, .gap = 0.021 + 0.004 * fur + (fur > 0.8 ? 0.002 : 0), .rise = 0.13 + 0.12 * min(1, fur)};
  const auto H = [&](double y) { return (y - at[1]) / hs; };
  const auto W = [&](double z) { return (z - at[2]) / hs; };
  ShagOptions cheeks = o;
  cheeks.len = len * 1.1;
  cheeks.way = [](const Vec3& p, const Vec3&) { return Vec3(sign(p.x) * 0.55, -0.75, -0.75); };
  k.shag([&](const ShagAt& q) { return q.part == "head" && abs(q.n.x) > 0.45 && H(q.y) < 0.03 && H(q.y) > -0.04 && W(q.z) < 0.062 && W(q.z) > 0 ? 0.9 : 0.0; }, cheeks);
  ShagOptions shirt = o;
  shirt.len = len * (1 + 0.5 * more);
  shirt.way = [more](const Vec3& p, const Vec3& n) { return Vec3(n.x * 0.35 + (more ? p.x * 2 : 0), -1, -0.3 + 0.3 * n.z); };
  k.shag([&](const ShagAt& q) { return q.part == "trunk" && q.s > 0.86 && q.round < 24 && q.n.y > -0.75 ? 0.85 : q.part == "neck" && q.s > 0.2 && q.s < 0.86 && q.round < 5 + 60 * more ? 0.75 + more : 0; }, shirt);
  ShagOptions breeches = o;
  breeches.way = [](const Vec3&, const Vec3&) { return Vec3(0, -1, -0.3); };
  k.shag([](const ShagAt& q) { return q.part == "hindleg" && q.s < 0.4 && q.n.z < -0.5 ? 0.9 : q.part == "foreleg" && q.s > 0.34 && q.s < 0.6 && q.n.z < -0.6 ? 0.7 : 0; }, breeches);
  if (fur <= 0.5) return;
  ShagOptions brush = o;
  brush.len = 0.05 * fur, brush.gap = 0.021, brush.rise = 0.25;
  k.shag([](const ShagAt& q) { return q.part == "tail" && q.s > 0.1 ? 0.95 : 0.0; }, brush);
  ShagOptions skirts = o;
  skirts.len = 0.052 * fur;
  skirts.way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.15, -1, -0.45); };
  k.shag([](const ShagAt& q) { return q.part == "trunk" && q.s > 0.12 && q.s < 0.9 && q.round < -4 && q.round > -72 ? 0.85 : 0.0; }, skirts);
  ShagOptions rump = o;
  rump.len = 0.045 * fur, rump.rise = 0.16;
  rump.way = [](const Vec3&, const Vec3&) { return Vec3(0, -1, -0.5); };
  k.shag([](const ShagAt& q) { return q.part == "hindleg" && q.s < 0.42 ? 0.6 : q.part == "trunk" && q.s < 0.12 ? 0.7 : 0; }, rump);
  // (the long-haired have cheeks like a lion's)
  ShagOptions ruff = o;
  ruff.len = 0.05 * fur, ruff.wide = 0.015, ruff.gap = 0.026, ruff.rise = 0.2;
  ruff.way = [](const Vec3& p, const Vec3&) { return Vec3(sign(p.x) * 0.3, -1, -0.6); };
  k.shag([&](const ShagAt& q) { return q.part == "head" && W(q.z) < (abs(q.n.x) > 0.6 ? 0.068 : 0.02) && H(q.y) < 0.09 && H(q.y) > -0.05 ? 0.85 : 0.0; }, ruff);
  ShagOptions toes = o;
  toes.len = 0.018 * fur, toes.wide = 0.007, toes.gap = 0.014;
  toes.way = [](const Vec3&, const Vec3&) { return Vec3(0, -0.35, 1); };
  k.shag([](const ShagAt& q) { return q.part == "paw" && q.y < 0.03 && q.n.z > 0.2 && q.n.y > -0.2 ? 0.5 : 0.0; }, toes);
}

void parts(Kit& k) {
  const double hs = headOf(k.traits), ey = k.b("eyes"), pz = 0.109 + 0.036 * k.b("muzzle");
  const auto h = k.local("Head", hs);
  const Skin head = k.on("Head");
  const Str pupils = k.opt("pupils");
  const double lid = pupils == "wide" ? 6 : 13, eye = 0.0245 * ey * hs;
  k.eye({.at = h(0.0425, 0.044, 0.099), .r = eye, .dir = {0.4, 0.03, 1}, .iris = 0.96, .pupil = pupils == "slit" ? 0.32 : pupils == "oval" ? 0.75 : 1.6, .shape = "slit", .lid = lid, .slant = 10, .rim = 0.2, .glint = 0});
  lids(k, h(0.0425, 0.044, 0.099), eye * (1 + 0.12 * k.traits.toon), {0.4, 0.03, 1}, lid, 10);
  k.cord("tongue", {h(0, -0.0155, 0.1), h(0, -0.0145, pz - 0.006), h(0, -0.0155, pz + 0.007)}, Girth(0.0032 * hs, 0.0105 * hs), k.on("Tongue"));
  k.teeth({h(0.0105, -0.004, pz + 0.0145), h(0.0135, -0.004, pz + 0.011)}, 1, 0.011 * hs, {0, -1, 0.1}, "Head");
  k.teeth({h(0.0085, -0.02, pz + 0.007), h(0.012, -0.02, pz + 0.004)}, 1, 0.008 * hs, {0, 1, 0}, "Jaw");
  k.bead("nose", h(0, 0.023, pz + 0.0165), {0.0105 * hs, 0.0072 * hs, 0.007 * hs}, head, {.warp = [](Vec3& p) { p.x *= 0.72 + 0.42 * p.y; }});
  const double e = k.b("ears"), fur = k.b("fur");
  const auto E = [&](double x, double y, double z) { return h(0.052 + x * e, 0.088 + y * e, 0.034 + z * e); };
  const bool folded = k.opt("ears") == "folded", tufted = k.opt("ears") == "tufted", naked = k.opt("coat") == "naked";
  if (folded) k.ear({.line = {h(0.045, 0.088, 0.012), h(0.056, 0.106, 0.03), h(0.066, 0.1, 0.06), h(0.071, 0.077, 0.084)}, .face = {-0.2, -1, 0}, .wide = [&](double v) { return 0.04 * e * hs * pow(1 - v, 0.55) * (0.8 + 0.6 * v) + 0.002; }, .cup = 0.5});
  else k.ear({.line = {E(-0.006, -0.022, 0.002), E(0.006, 0.026, -0.004), E(0.02, 0.078, -0.002)}, .face = {0.42, 0.05, 1}, .wide = [&](double v) { return 0.047 * e * hs * pow(1 - v, 0.62) * (0.62 + 1.6 * v * exp(-2.2 * v)) + 0.0025; }, .cup = 0.6});
  k.sides([&](int s, const Str& side) {
    const Skin skin = k.on(side + "Ear");
    // long hairs out of the ear from its inner edge, and the whiskers
    if (!folded && !naked) for (int i = 0; i < 5; i++) {
      const V3 p = E(-0.022 + 0.004 * i, 0.0 + 0.006 * i, 0.018);
      k.lock({p[0] * s, p[1], p[2]}, {(0.75 - 0.08 * i) * s, 1, 0.3}, {.len = 0.04 * e * hs * (1 - 0.08 * i), .wide = 0.0055 * hs, .thick = 0.3, .curl = 0.1 * s, .skin = skin, .on = "earFur"});
    }
    if (tufted) for (const auto& [a, l] : {V2{-0.12, 0.8}, V2{0.1, 1}, V2{0.3, 0.65}}) {
      const V3 p = E(0.0185, 0.07, -0.003);
      k.lock({p[0] * s, p[1], p[2]}, {(0.28 + a) * s, 1, -0.1 - a}, {.len = 0.042 * e * hs * l, .wide = 0.0058 * hs, .skin = k.on(k.skel.has(side + "Ear2") ? side + "Ear2" : side + "Ear"), .on = "ear"});
    }
    if (!naked) for (const V3& w : {V3{0.012, 0.34, 0.082}, V3{0.007, 0.08, 0.09}, V3{0.002, -0.2, 0.078}}) {
      const double y = w[0], up = w[1], len = w[2];
      const V3 a = h(0.034 * s, y, pz + 0.008);
      const auto d = [&](double f) {
        const double drop = -0.06 * sin(PI * f) + 0.06 * f * f;
        return Vec3(a[0] + s * len * hs * f, a[1] + len * hs * (up * f - drop), a[2] - len * hs * 0.22 * f * f + 0.012 * hs * f);
      };
      sweep(k.sink("whisker"), {d(0), d(0.2), d(0.4), d(0.6), d(0.8), d(1)}, [&](double f) { return (0.0018 - 0.0009 * f) * hs; }, head, {.cols = 4});
    }
  });
  if (fur > 0.12) longCoat(k, fur);
  // the beans under its feet
  k.sides([&](int s, const Str& side) {
    for (const char* b : {"Paw", "Toe"}) {
      const V3 p = k.j(side + b);
      const Skin skin = k.on(side + b);
      k.bead("pads", {p[0], p[1] - 0.0165, p[2] - 0.003}, {0.013, 0.0055, 0.011}, skin, {.rows = 5, .cols = 8});
      for (const auto& [dx, dz] : {V2{-0.02, 0.016}, V2{-0.0075, 0.027}, V2{0.0075, 0.027}, V2{0.02, 0.016}}) k.bead("pads", {p[0] + dx * s, p[1] - 0.0158, p[2] + dz}, {0.0062, 0.005, 0.0078}, skin, {.rows = 4, .cols = 7});
    }
  });
  k.kept.set(Coat{&k.sink("coat")});
}

OwnClips clips() {
  OwnClips all = days();
  return all.take(moods()).take(tricks());
}

SpeciesDef cat() {
  return {
    .id = "cat",
    .label = "Cat",
    .about = "The one who owns the house, from a naked sphynx to a Maine Coon with a ruff.",
    .group = "pets",
    .plan = "quadruped",
    .scale = 0.5,
    .sliders = {
      {"legs", {"Legs", 0.45, 1.25}},
      {"trunk", {"Length", 0.75, 1.3}},
      {"bulk", {"Bulk", 0.75, 1.6}},
      {"neck", {"Neck", 0.6, 1.5}},
      {"head", {"Head", 0.75, 1.5}},
      {"muzzle", {"Muzzle", 0.1, 1.8}},
      {"eyes", {"Eyes", 0.75, 1.3}},
      {"ears", {"Ears", 0.6, 1.7}},
      {"tail", {"Tail", 0.2, 1.25}},
      {"fur", {"Fur", 0, 1.6, 0.3}},
    },
    .options = {{"ears", {"Ears", {"pricked", "tufted", "folded"}}}, {"pupils", {"Pupils", {"oval", "slit", "wide"}}}, {"white", {"White", {"none", "socks", "bib"}}}, {"coat", {"Coat", {"furred", "naked"}}}},
    .patterns = {"tabby", "marble", "spotted", "solid", "tuxedo", "calico", "points"},
    .colors = {{"coat", "#a08a6c"}, {"dark", "#3b3029"}, {"light", "#efe6d4"}, {"patch", "#d98a3d"}, {"eyes", "#b9c24a"}, {"nose", "#c9786c"}, {"earIn", "#dba898"}, {"pads", "#c98a84"}, {"mouth", "#9c4048"}, {"lips", "#4a2a2a"}},
    .breeds = {
      {"tabby", {.label = "Tabby", .about = "A striped shorthair with an M on its brow."}},
      {"ginger", {.label = "Ginger", .about = "A fat orange tom with a white shirt front, king of the sofa.", .size = 1.12, .body = {{"bulk", 1.42}, {"legs", 0.85}, {"neck", 0.8}, {"head", 1.04}, {"muzzle", 1.15}, {"tail", 0.88}, {"ears", 0.88}, {"eyes", 0.92}}, .options = {{"white", "bib"}}, .pattern = "marble", .colors = {{"coat", "#e09a4c"}, {"dark", "#b5622a"}, {"light", "#f7ecd9"}, {"eyes", "#c9a43a"}, {"nose", "#d98a7c"}}, .manner = {.tempo = 0.85}}},
      {"tuxedo", {.label = "Tuxedo", .about = "Black, with a white shirt front and white gloves.", .body = {{"bulk", 1.06}}, .pattern = "tuxedo", .colors = {{"coat", "#34313a"}, {"dark", "#19171c"}, {"light", "#f3f0ea"}, {"eyes", "#d8c33c"}, {"nose", "#3a3033"}, {"pads", "#4a3c40"}}}},
      {"calico", {.label = "Calico", .about = "White, with patches of black and orange, and a temper.", .size = 0.95, .body = {{"fur", 0.45}, {"tail", 0.95}, {"muzzle", 0.85}}, .pattern = "calico", .colors = {{"coat", "#f3ede2"}, {"dark", "#3a2f31"}, {"light", "#fbf8f1"}, {"patch", "#d8863a"}, {"eyes", "#8fb046"}}}},
      {"black", {.label = "Black", .about = "A witch's cat: thin, black and all eyes.", .body = {{"bulk", 0.88}, {"legs", 1.1}, {"neck", 1.12}, {"eyes", 1.14}, {"ears", 1.12}, {"tail", 1.1}, {"fur", 0.15}}, .options = {{"pupils", "slit"}}, .pattern = "solid", .colors = {{"coat", "#2f2c36"}, {"dark", "#1b191f"}, {"light", "#4a4553"}, {"eyes", "#f0b52c"}, {"nose", "#2a2428"}, {"earIn", "#7d5f66"}, {"pads", "#4a3c44"}}, .manner = {.neck = 4, .tail = 24}}},
      {"siamese", {.label = "Siamese", .about = "Slender and loud, with a dark mask and blue eyes.", .size = 0.96, .body = {{"bulk", 0.8}, {"legs", 1.16}, {"neck", 1.3}, {"head", 0.93}, {"muzzle", 1.45}, {"ears", 1.32}, {"tail", 1.12}, {"fur", 0}}, .pattern = "points", .colors = {{"coat", "#eadfc9"}, {"dark", "#4a352c"}, {"light", "#f5eddc"}, {"eyes", "#58a6e2"}, {"nose", "#4a3531"}, {"earIn", "#8d6a5e"}, {"pads", "#6b4c44"}}, .manner = {.neck = 6}}},
      {"persian", {.label = "Persian", .about = "A flat face in an enormous amount of fur.", .size = 1, .body = {{"fur", 1.5}, {"legs", 0.68}, {"bulk", 1.12}, {"trunk", 0.9}, {"neck", 0.65}, {"head", 1.12}, {"muzzle", 0.12}, {"ears", 0.68}, {"eyes", 1.12}, {"tail", 0.72}}, .options = {{"pupils", "wide"}}, .pattern = "solid", .colors = {{"coat", "#e6ddd0"}, {"dark", "#a99a8d"}, {"light", "#f8f4ec"}, {"eyes", "#e08a34"}, {"nose", "#c98a80"}}, .manner = {.tail = 6, .tempo = 0.8}}},
      {"sphynx", {.label = "Sphynx", .about = "Naked, wrinkled, warm as a loaf, with ears like sails.", .body = {{"fur", 0}, {"bulk", 0.92}, {"legs", 1.04}, {"neck", 1.15}, {"head", 0.96}, {"muzzle", 0.95}, {"ears", 1.6}, {"eyes", 1.1}, {"tail", 1}}, .options = {{"coat", "naked"}}, .pattern = "solid", .colors = {{"coat", "#e0b39d"}, {"dark", "#a87466"}, {"light", "#efcdb9"}, {"eyes", "#7cc0a8"}, {"nose", "#c67f76"}, {"earIn", "#d98f82"}, {"pads", "#c97f76"}}, .manner = {.neck = 5}}},
      {"mainecoon", {.label = "Maine Coon", .about = "Twice the cat: a ruff, tufted ears and a tail like a fox's.", .size = 1.38, .body = {{"fur", 1.15}, {"legs", 1.04}, {"bulk", 1.16}, {"trunk", 1.12}, {"head", 1}, {"muzzle", 1.6}, {"ears", 1.2}, {"eyes", 0.88}, {"tail", 1.1}}, .options = {{"ears", "tufted"}}, .pattern = "tabby", .colors = {{"coat", "#9c8468"}, {"dark", "#3a2d26"}, {"light", "#e9dcc6"}, {"eyes", "#c2a942"}}, .manner = {.tempo = 0.9}}},
      {"munchkin", {.label = "Munchkin", .about = "A whole cat on half its legs.", .size = 0.92, .body = {{"legs", 0.5}, {"trunk", 1.12}, {"head", 1.08}, {"tail", 1.05}, {"eyes", 1.08}, {"fur", 0.4}}, .options = {{"white", "socks"}, {"pupils", "wide"}}, .pattern = "tabby", .colors = {{"coat", "#8f9094"}, {"dark", "#45464d"}, {"light", "#f1efea"}, {"eyes", "#9ec56a"}}}},
      {"fold", {.label = "Fold", .about = "Blue-grey and round as an owl, its ears folded down.", .body = {{"bulk", 1.18}, {"legs", 0.84}, {"neck", 0.75}, {"head", 1.18}, {"muzzle", 0.55}, {"eyes", 1.2}, {"tail", 0.9}, {"fur", 0.55}}, .options = {{"ears", "folded"}, {"pupils", "wide"}}, .pattern = "solid", .colors = {{"coat", "#8b93a1"}, {"dark", "#5b6270"}, {"light", "#aab1bd"}, {"eyes", "#d99a30"}, {"nose", "#59545c"}, {"pads", "#6b6670"}}}},
      {"kitten", {.label = "Kitten", .about = "All head and eyes, with a tail like an exclamation mark.", .size = 0.52, .body = {{"head", 1.45}, {"legs", 0.7}, {"trunk", 0.84}, {"bulk", 1.02}, {"neck", 0.65}, {"muzzle", 0.45}, {"eyes", 1.2}, {"ears", 0.92}, {"tail", 0.55}, {"fur", 0.5}}, .options = {{"white", "bib"}, {"pupils", "wide"}}, .pattern = "tabby", .colors = {{"coat", "#dba262"}, {"dark", "#b06a30"}, {"light", "#f9efdf"}, {"eyes", "#6fa6cc"}, {"nose", "#dd9488"}}, .manner = {.tail = 34, .tempo = 1.12}}},
    },
    .skeleton = skeleton,
    .jawOpen = 8,
    .lidShut = 100,
    .flesh = flesh,
    .paint = paint,
    .parts = parts,
    .channels = {{"eyeWhite", {"eye", "#2a211d"}}, {"whisker", {.kind = "hair", .color = "#fffaf0", .ink = false}}, {"pads", {"skin", "pads"}}},
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] - 0.01 && y > k.j("Head")[1] - 0.08 ? 2.2 : 1.0; },
    .manner = {.neck = 0, .head = 0, .tail = 22, .tailRun = 30, .wag = 3, .wagRate = 0.4, .graze = 40},
    .gaits = {
      // on a line, soft, and with the hips; and at a gallop bent and stretched like a spring
      {"walk", {.time = 1.6, .stride = 1.65, .lift = {0.13, 0.1}, .out = -0.05, .bob = {0.01, 2, 0.12}, .roll = 3, .bend = 9, .nod = {2, 2, 0.05}}},
      {"trot", {.time = 1, .flex = {60, 22}, .out = -0.03}},
      {"canter", {.time = 0.86, .flex = {60, 30}, .arch = {18, 0}}},
      {"gallop", {.time = 0.79, .stride = 4.9, .flex = {52, 36}, .bob = {0.1, 1, 0.88}, .arch = {46, 0.93}}},
      {"slink", {.time = 0.98, .out = -0.03}},
      {"stalk", {.time = 3.4, .stride = 1.05, .out = -0.04, .carry = -0.36}},
    },
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_cat() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::cat());
}
}  // namespace fx
