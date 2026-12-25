#include <map>
#include <tuple>

#include "../../core/prims.h"
#include "../../hands.h"
#include "../clips/bird.h"
#include "../paint.h"
#include "duck.h"

// (a penguin wears what a duck does: `for_` both)
namespace fx { void bring_animals_species_duck(); }

namespace fx::animals {

namespace {

using namespace birds;
using namespace bird_clips;
// (and with it all that a duck has for both of them)
using namespace waterside;
using A = ClipContext;
using RGBs = Rec<RGB>;

// ---- how it is put together ------------------------------------------------------------------------------------------------------------------------
/** An emperor as he stands: a barrel on two feet, the knees somewhere inside it. The flipper hangs, and is a paddle, not a fan. */
const BirdJoints& JOINTS() {
  static const BirdJoints q{
    .body = {0.42, -0.012}, .hips = {0.25, -0.034}, .chest = {0.6, 0.012},
    .neck = {{0.735, 0.022}, {0.805, 0.024}}, .head = {0.868, 0.028}, .jaw = {0.876, 0.066}, .beak = {0.866, 0.2},
    .eye = {0.047, 0.906, 0.072},
    .tail = {{0.125, -0.125}, {0.035, -0.235}},
    .leg = {.x = 0.082, .foot = 0.092, .hip = {0.215, -0.005}, .knee = {0.165, 0.045}, .hock = {0.078, -0.035}, .ball = {0.022, 0.03}},
    .toes = {{"In", {0.12, -27}}, {"Mid", {0.142, 1}}, {"Out", {0.126, 29}}, {"Back", {0.028, 170}}},
    .wing = {.x = {0.14, 0.196, 0.215, 0.226}, .shoulder = {0.665, -0.004}, .elbow = {0.525, -0.016}, .wrist = {0.435, -0.02}, .tip = {0.3, -0.026}, .lie = Five{0, 0, 0, 0, 0}},
  };
  return q;
}
/** The trunk in its own frame, from the shoulders to the feet: [along, the axis' way to the back, half width, back, belly]. */
constexpr Five TRUNK[]{{0.285, 0.004, 0.1, 0.078, 0.082}, {0.195, -0.002, 0.141, 0.106, 0.128}, {0.07, -0.006, 0.168, 0.116, 0.166}, {-0.08, -0.01, 0.186, 0.122, 0.194}, {-0.205, -0.008, 0.178, 0.124, 0.178}, {-0.298, 0.004, 0.134, 0.106, 0.118}};
constexpr Five FLUFF[]{{0.27, 0.002, 0.108, 0.086, 0.09}, {0.16, -0.002, 0.15, 0.112, 0.13}, {0.02, -0.006, 0.178, 0.13, 0.162}, {-0.12, -0.012, 0.19, 0.134, 0.178}, {-0.22, -0.01, 0.182, 0.13, 0.166}, {-0.3, 0.004, 0.142, 0.112, 0.122}};
bool chick(const Traits& t) { return t.options["age"] == "chick"; }
/** How big the head is against the modelled one. */
double headOf(const Traits& t) { return (chick(t) ? 1.34 : 1.2) * t.body["head"] * (1 + 0.2 * t.toon); }
struct Bill { double len, wide, high, low, hook, bend, full, tip; V3 at{}; };
constexpr Bill SLIM{.len = 0.112, .wide = 0.0165, .high = 0.0135, .low = 0.0105, .hook = 0.05, .bend = 0.17, .full = 0.7, .tip = 1};
constexpr Bill STUB{.len = 0.07, .wide = 0.0185, .high = 0.0185, .low = 0.0135, .hook = 0.1, .bend = 0.04, .full = 0.62, .tip = 1};
constexpr Bill STOUT{.len = 0.082, .wide = 0.024, .high = 0.0265, .low = 0.0205, .hook = 0.12, .bend = 0.03, .full = 0.6, .tip = 1};
constexpr Bill HOOK{.len = 0.086, .wide = 0.0185, .high = 0.0205, .low = 0.0165, .hook = 0.17, .bend = 0.02, .full = 0.56, .tip = 0.72};
/** Its bill in its own size: where it leaves the face, and how long and thick it is. */
Bill billOf(const Traits& t, const YZ& head) {
  const Str& kind = t.options["bill"];
  Bill b = kind == "stub" ? STUB : kind == "stout" ? STOUT : kind == "hook" ? HOOK : SLIM;
  const double hs = headOf(t), size = t.body["bill"], q = hs * size;
  const YZ was = JOINTS().head;
  b.len = b.len * q;
  b.wide = b.wide * hs * (0.5 + 0.5 * size);
  b.high = b.high * hs * (0.5 + 0.5 * size);
  b.low = b.low * hs * (0.5 + 0.5 * size);
  b.at = {0, head[0] + (0.888 - was[0]) * hs, head[1] + (0.095 - was[1]) * hs};
  return b;
}
/** Its joints in its own proportions, and its bill. */
struct Made { BirdJoints joints; Bill bill; };
const Made& madeOf(const Traits& t) {
  return t.kept.get<Made>([&] {
    const auto& b = t.body;
    BirdJoints q = JOINTS();
    if (chick(t)) q.neck = {{0.7, 0.02}, {0.755, 0.026}}, q.head = {0.812, 0.032}, q.jaw = {0.82, 0.07}, q.beak = {0.81, 0.2}, q.eye = {0.05, 0.852, 0.078};
    BirdJoints j = shapedBird(q, {.legs = b["legs"], .trunk = b["length"], .neck = b["neck"], .tail = b["tail"], .wing = b["flippers"], .toes = b["feet"], .head = headOf(t), .wide = 0.12 + 0.88 * b["bulk"], .stance = b["stance"]});
    // (its bill is measured from its head, so that has to be there first)
    const Bill bill = billOf(t, j.head);
    j.beak = {bill.at[1] - bill.len * (bill.bend + bill.hook), bill.at[2] + bill.len};
    return Made{j, bill};
  });
}
const BirdJoints& jointsOf(const Traits& t) { return madeOf(t).joints; }
double eyeOf(const Traits& t) { return (chick(t) ? 0.0225 : t.pattern == "emperor" || t.pattern == "king" ? 0.0168 : 0.0186) * headOf(t); }
/** Where a place is on the trunk however it leans: how far along it (0 its middle, 0.3 the shoulders) and how far round, degrees (0 the belly's middle, 180 the back's). */
V2 onTrunk(double px, double py, double pz, const Traits& t) {
  const BirdJoints& q = jointsOf(t);
  const double a = atan2(q.chest[0] - q.hips[0], q.chest[1] - q.hips[1]), c = cos(a), s = sin(a), y = py - q.body[0], z = pz - q.body[1];
  return {(z * c + y * s) / t.body["length"], (atan2(abs(px), -(y * c - z * s)) * 180) / PI};
}

// ---- its clips -------------------------------------------------------------------------------------------------------------------------------------
/** A clip of the plan with something more to it. */
AnimalClip more(const Str& name, Fn<void(APose& p, double t, double u)> fn) {
  const AnimalClip& was = BIRD()[name];
  return was.with({.fn = [of = was.fn, fn](APose& p, double t, double u, const A& a) { of(p, t, u, a); fn(p, t, u); }});
}
double level(const A& a) { return orElse(a.manner.head, 0.0); }
/** The head where the leaning trunk takes it, and over that so many neck lengths `up` along the neck, `ahead` out of the breast and to its `left`. */
void nod(APose& p, const A& a, const HeadMove& o, const Gaze& look = {}, double k = 1) {
  const Skel& s = p.skel;
  const ChestAt c = chestOf(p, a.L);
  const double N = neckLength(s);
  neckTo(p, a.L, v3(s.j("Head")).add(Vec3(o.left * N, o.up * N, o.ahead * N)).sub(v3(s.j("Chest"))).applyQuaternion(c.q).add(c.at), look, k);
}
/** Both flippers, or one: lifted from the side (90 level), swept back, turned with the leading edge down. */
void flip(APose& p, double raise, Wings o = {}, char side = 0) { o.raise = raise; wings(p, o, side); }
/** Sunk down on its own feet, the head between its shoulders, `k` of the way. Penguins do not sit, they get shorter. */
void hunker(APose& p, const A& a, double k, const Gaze& look = {}, double head = 1) {
  p.y -= 0.2 * k;
  p.up -= 5 * k;
  p.z -= 0.05 * k;
  p.leg("*", {.out = 0.05 * k, .splay = 6 * k});
  nod(p, a, {.up = -0.38 * k * head, .ahead = 0.04 * k * head}, {.up = level(a) + look.up, .left = look.left, .tilt = look.tilt}, 1);
}
struct Down { double up = 0; Opt<double> legs; };
/** Down on its belly, `k` of the way: over the feet, that go out behind. */
void prone(APose& p, const A& a, double k, const Down& o = {}) {
  const double e = clamp(k, 0, 1);
  bow(p, a.L, (birdOf(p.skel).slope - 3) * k);
  p.up += o.up * e;
  p.lie = smoothstep(0.72, 1, e);
  p.sink = 0.05;
  dangling(p, "*", o.legs.value_or(smoothstep(0.6, 1, e)), {6, -76, -86, -80}, 8);
}
/** In the water: the trunk level, `up` degrees nose up, its middle `y` (reference units) over the surface, which is y = 0; the feet out behind for a rudder. */
void awash(APose& p, const A& a, double y, double up, double kick = 0) {
  p.through = true;
  p.up += 2 - birdOf(p.skel).slope + up;
  p.y += (y - p.skel.at[0].y) / a.L;
  for (const int g : {1, -1}) under(p, a, g > 0 ? 'L' : 'R', {4, -74 + 0.6 * g * kick, -78 + g * kick, -72 + g * kick});
  toes(p, {.grip = 8, .shut = 0.55});
  p.tail({.up = -32});
}
/** A stroke of the flippers under water at `u`: both ways give way, the blade turned over in between. */
void row(APose& p, double u, double much = 1, double mid = 74) { flip(p, mid + 40 * much * cos(TAU * u), {.sweep = 16 + 10 * much * wave(u + 0.05), .bend = -13 * much * cos(TAU * (u - 0.13)), .pitch = 24 * much * wave(u)}); }
/** The bill sunk on the breast and a little to one side, `k` of the way. */
void doze(APose& p, const A& a, double k) { nod(p, a, {.up = -0.38 - 0.1 * k, .ahead = 0.04 + 0.2 * k, .left = 0.1 * k}, {.up = level(a) - 44 * k, .left = 12 * k, .tilt = 7 * k, .arch = 0.6 * k}); }

/** The head on the breast, and then up out of it a trumpet that breaks twice. */
void courts(APose& p, double t, const A& a) {
  const double bowed = hold(t, 0.1, 0.6, 0.85, 1.25), k = hold(t, 0.85, 1.4, 2.5, 3.05), n = hold(t, 1.3, 1.42, 1.72, 1.8) + hold(t, 1.86, 1.94, 2.12, 2.2) + hold(t, 2.26, 2.34, 2.55, 2.75);
  p.up += 5 * k - 5 * bowed;
  p.y += 0.05 * k - 0.05 * bowed;
  nod(p, a, {.up = 0.24 * k - 0.16 * bowed, .ahead = 0.34 * bowed - 0.06 * k}, {.up = level(a) - 62 * bowed + 46 * k + 5 * n, .left = 4 * n * wave(t * 5), .arch = 0.8 * bowed});
  p.jaw(24 * n + 2 * n * wave(t * 13));
  flip(p, 8 * k + 5 * n, {.sweep = 10 * k});
  p.breathe(t * 1.2, 1.2 * n);
  p.blink(max(0.55 * n, 0.8 * bowed, blinks(t, 2.95)));
}
/** The bill to the sky and the flippers going, and a braying that shakes all of it. */
void brays(APose& p, double t, const A& a) {
  const double k = hold(t, 0.05, 0.5, 2.4, 3.0), last = hold(t, 2.02, 2.12, 2.42, 2.62);
  double pump = 0;
  for (const double b : {0.62, 0.92, 1.2, 1.46, 1.7, 1.93}) pump = pump + hold(t, b - 0.08, b, b + 0.07, b + 0.18);
  p.up += 7 * k + 2 * pump;
  p.y += 0.07 * k + 0.04 * pump;
  nod(p, a, {.up = 0.2 * k + 0.12 * pump + 0.16 * last, .ahead = -0.05 * k}, {.up = level(a) + 62 * k + 6 * last, .tilt = 5 * k * wave(t * 1.1)});
  p.jaw(17 * pump + 27 * last + 3 * last * wave(t * 12));
  flip(p, 52 * k + 22 * pump * k - 14 * k * wave(t * 3.4), {.sweep = 22 * k});
  p.tail({.up = 9 * k, .left = 6 * pump});
  p.breathe(t * 3, 1.4 * k);
  p.blink(max(0.6 * last, blinks(t, 2.9)));
}
/** Whistled, over and over, with all of its body behind it. */
void whistles(APose& p, double t, const A& a) {
  double n = 0;
  for (const double b : {0.3, 0.6, 0.9, 1.7, 2.0, 2.3}) n = n + hold(t, b - 0.08, b, b + 0.1, b + 0.2);
  const double left = darts(t, {{0, 0}, {0.15, 14}, {1.35, -20}, {2.75, 0}});
  p.up += 6 * n;
  p.y += 0.06 * n;
  p.roll += 2 * n * wave(t * 1.6);
  nod(p, a, {.up = 0.05 + 0.24 * n, .ahead = 0.05 * n}, {.up = 26 * n, .left = left});
  p.jaw(25 * n);
  flip(p, 16 * n + 6 * n * wave(t * 9), {.sweep = 12 * n});
  p.blink(max(0.35 * n, blinks(t, 1.4)));
}

OwnClips onLand() {
  // (the flippers held off it for the balance, and what the legs are too short for is done by the whole penguin)
  const auto rolling = [](double much, double late) {
    return [=](APose& p, double, double u) { p.both("Arm", 0, 0, 13), p.turn("LeftArm", 0, 0, much * wave(u + late)).turn("RightArm", 0, 0, much * wave(u + late)); };
  };
  return {
    {"Call", clipOf("Trumpet", "voice", 3.2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      (a.options["age"] == "chick" ? whistles : a.options["bill"] == "slim" ? courts : brays)(p, t, a);
    }, {.into = "Idle"})},

    {"Walk", more("Walk", rolling(7, 0.02))},
    {"WalkBack", more("WalkBack", rolling(5, 0))},
    {"Run", more("Run", [](APose& p, double, double u) { p.up += 3, p.both("Arm", 0, -22, 22 + 7 * wave(u * 2)); })},
    {"Sneak", more("Sneak", [](APose& p, double, double) { p.both("Arm", 0, -10, 8); })},
    {"Hop", more("Hop", [](APose& p, double, double u) { const double v = hold(u, 0.3, 0.55, 0.75, 0.98); p.both("Arm", 0, -14 * v, 12 + 26 * v), p.y += 0.04 * v; })},
    {"Scared", more("Scared", [](APose& p, double, double) { p.y += 0.3; })},
    {"Jump", more("Jump", [](APose& p, double, double u) { p.y += 0.12 * hold(u, 0.02, 0.15, 0.24, 0.4) + 0.12 * hold(u, 0.62, 0.72, 0.84, 0.98); })},
    {"Happy", more("Happy", [](APose& p, double, double) { p.y += 0.04, toes(p, {.grip = -9}); })},
    // (it is a long way down for the bill)
    {"Peck", BIRD()["Peck"].with({.length = 2.4, .fn = [of = BIRD()["Peck"].fn](APose& p, double t, double u, const A& a) { of(p, t * (1.7 / 2.4), u, a); }, .marks = {{"peck", 0.47}}})},
    {"Attack", more("Attack", [](APose& p, double t, double) { p.y += 0.16 * hold(t, 0.05, 0.2, 0.3, 0.45); })},

    // ---- rest: it gets shorter, and shuts its eyes
    {"SitDown", clipOf("Hunker down", "rest", 1.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = keys(t, {{0, 0}, {0.75, 1.06}, {1.0, 1}, {1.4, 1}}), w = hold(t, 0.55, 0.65, 1.0, 1.25);
      p.roll += 3.5 * w * wave(t * 2.8);
      hunker(p, a, k);
      flip(p, 11 * hold(t, 0.1, 0.4, 0.6, 1.1));
      p.tail({.left = 8 * w * wave(t * 2.8 - 0.2)});
      p.blink(blinks(t, 0.9));
    }, {.into = "Sit"})},
    {"Sit", clipOf("Stand hunkered", "rest", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double left = darts(t, {{0, 0}, {0.8, 20}, {2, 28}, {3, -20}, {4.4, -5}, {5.4, 0}}), tilt = darts(t, {{0, 0}, {2, 9}, {3, -7}, {4.4, 0}}), w = hold(t, 3.5, 3.6, 3.9, 4.1);
      p.roll += 1.4 * w * wave(t * 4);
      hunker(p, a, 1, {.left = left, .tilt = tilt});
      p.breathe(u * 3, 1.3);
      flip(p, wave(u * 3) + 6 * w);
      p.blink(max(blinks(t, 0.82, 3.02, 5.42), 0.85 * hold(t, 4.5, 4.75, 5, 5.3)));
    })},
    {"StandUp", clipOf("Draw itself up", "rest", 1.1, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = keys(t, {{0, 1}, {0.12, 1.05}, {0.6, -0.16}, {0.85, 0}});
      hunker(p, a, k);
      flip(p, 12 * hold(t, 0.1, 0.4, 0.5, 0.95));
      p.tail({.left = 9 * ring(t - 0.65, 5, 0.5)});
      p.blink(blinks(t, 0.15));
    }, {.into = "Idle"})},
    {"FallAsleep", clipOf("Nod off", "rest", 3.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // it goes down in three goes, and wakes up from the first two
      const double k = keys(t, {{0, 0}, {0.7, 0.42}, {0.85, 0.08}, {1.5, 0.7}, {1.68, 0.28}, {2.7, 1}, {3.4, 1}});
      hunker(p, a, 1, {}, 0);
      doze(p, a, k);
      p.breathe(t * 0.6, 1.2);
      p.blink(keys(t, {{0, 0}, {0.6, 0.9}, {0.8, 0.2}, {1.4, 1}, {1.64, 0.35}, {2.3, 1}, {3.4, 1}}));
    }, {.into = "Sleep"})},
    {"Sleep", clipOf("Sleep standing", "rest", 5, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      p.roll += 1.3 * wave(u);
      hunker(p, a, 1, {}, 0);
      doze(p, a, 1 + 0.05 * wave(u * 2));
      p.breathe(u * 2, 1.7);
      flip(p, 1.5 + 1.5 * wave(u * 2 - 0.2));
      p.blink(1);
    })},
    {"Bask", clipOf("Lie in the sun", "rest", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      prone(p, a, 1);
      const double left = darts(t, {{0, 0}, {1, 24}, {3.2, -14}, {4.6, 0}}, 0.3), nap = hold(t, 1.4, 2, 2.9, 3.2), kick = hold(t, 4.7, 4.85, 5.2, 5.45);
      nod(p, a, {.up = -0.2, .ahead = -0.2 - 0.14 * nap}, {.up = 2 - 6 * nap, .left = left});
      flip(p, 40 + 3 * wave(u * 2), {.sweep = 6, .pitch = 8});
      toes(p, {.shut = 0.4});
      p.leg("L", {.splay = 7 * kick * wave(t * 4)});
      p.tail({.up = -6, .left = 9 * kick * wave(t * 4)});
      p.breathe(u * 2, 1.5);
      p.blink(max(nap, blinks(t, 1.02, 3.3, 5.1)));
    })},
    {"Huddle", clipOf("Stand close in the cold", "rest", 6.4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // chin down, flippers in, and all of them one small step to the left
      const auto step = [&](double from) { return hold(t, from, from + 0.16, from + 0.2, from + 0.36); };
      const double l = step(1.0) + step(4.4), r = step(1.45) + step(4.85), go = ramp(t, 1.0, 1.8) - ramp(t, 4.4, 5.2), shiver = hold(t, 2.4, 2.6, 3.2, 3.6);
      p.x += 0.2 * go + 0.07 * (r - l);
      p.roll += 2.4 * (l - r) + 0.5 * shiver * wave(t * 12) + 1.4 * wave(u);
      hunker(p, a, 0.8, {}, 0);
      p.leg("L", {.out = 0.2 * (ramp(t, 1.05, 1.32) - ramp(t, 4.45, 4.72)), .up = 0.17 * l});
      p.leg("R", {.out = -0.2 * (ramp(t, 1.5, 1.77) - ramp(t, 4.9, 5.17)), .up = 0.17 * r});
      doze(p, a, 0.62 + 0.04 * wave(u * 2));
      flip(p, -3 + shiver * wave(t * 12 + 0.3));
      p.breathe(u * 3, 1.5);
      p.blink(0.55 + 0.35 * hold(t, 2.0, 2.4, 3.8, 4.2));
    })},
    {"EggOnFeet", clipOf("Keep an egg on its feet", "rest", 7, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // on its heels, the toes held up for a nest and the belly let down over it; a look below now and then
      const double look = hold(t, 1.0, 1.7, 3.3, 3.9), nudge = hold(t, 2.0, 2.15, 2.25, 2.4) + hold(t, 2.6, 2.75, 2.85, 3.0), shuffle = hold(t, 4.8, 4.95, 5.6, 5.8), s = wave(t * 2.5);
      p.y -= 0.2;
      p.up -= 3 + 9 * look;
      p.z -= 0.06 + 0.06 * look;
      p.roll += 3 * shuffle * s;
      p.x += 0.03 * shuffle * s;
      p.leg("L", {.out = -0.12, .up = 0.07 * shuffle * max(0, -s), .splay = -4}).leg("R", {.out = -0.12, .up = 0.07 * shuffle * max(0, s), .splay = -4});
      toes(p, {.grip = -13});
      nod(p, a, {.up = -0.12 - 0.5 * look, .ahead = 0.04 + 0.62 * look + 0.05 * nudge}, {.up = level(a) - 74 * look - 5 * nudge, .left = darts(t, {{0, 0}, {4.3, 18}, {5.9, -10}, {6.7, 0}}) * (1 - look), .arch = look});
      p.jaw(4 * nudge);
      flip(p, 5 + 2 * wave(u * 2) + 6 * shuffle);
      p.breathe(u * 3, 1);
      p.blink(max(0.35 * look, blinks(t, 0.95, 4.32, 5.92)));
    })},

    // ---- on the ice
    {"BellyFlop", clipOf("Throw itself on its belly", "tricks", 1.5, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double crouch = hold(t, 0, 0.24, 0.3, 0.44), k = keys(t, {{0.22, 0}, {0.78, 1.04}, {0.95, 0.99}, {1.1, 1}}), fly = max(0, 1 - pow((t - 0.54) / 0.26, 2)), e = clamp(k, 0, 1);
      p.y -= 0.24 * crouch;
      prone(p, a, k, {.up = 5 * ring(t - 0.8, 2.6, 0.5) * (t > 0.8 ? 1 : 0), .legs = ramp(t, 0.4, 0.62)});
      p.y += (0.36 + 0.16 * (1 - e)) * fly;
      p.leg("*", {.up = 0.34 * hold(t, 0.36, 0.48, 0.6, 0.7)});
      p.lie = pow(clamp((t - 0.46) / 0.36, 0, 1), 1.25);
      nod(p, a, {.up = -0.2 * e, .ahead = -0.2 * e}, {.up = level(a) * (1 - e) - 6 * hold(t, 0.3, 0.5, 0.6, 0.8)}, 1);
      flip(p, 66 * hold(t, 0.12, 0.4, 0.62, 0.95) + 24 * e, {.sweep = 38 * hold(t, 0.12, 0.42, 0.7, 1)});
      p.blink(hold(t, 0.66, 0.76, 0.86, 1.0));
    }, {.into = "Toboggan", .marks = {{"land", 0.78}}})},
    {"Toboggan", clipOf("Slide on its belly", "tricks", 2.4, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      // the flippers row, the feet kick in turn, and in between it only goes
      const auto pull = [&](double at) { return hold(mod(u - at + 1, 1), 0, 0.1, 0.16, 0.34); };
      const double l = pull(0.02) + pull(0.52), r = pull(0.06) + pull(0.56), kick = wave(u * 4), much = max(l, r);
      prone(p, a, 1);
      p.z += 0.06 * wave(u * 2 + 0.05);
      p.up += 2.2 * wave(u * 2 - 0.05);
      p.turn("Body", 0, 0, 3.5 * wave(u)).hips(0, 5 * wave(u * 2 + 0.1));
      nod(p, a, {.up = -0.2, .ahead = -0.2 + 0.05 * much}, {.up = 2 + 3 * wave(u * 2), .left = 5 * wave(u)});
      flip(p, 24 + 38 * l, {.sweep = 30 * l - 14 * pull(0.92) - 14 * pull(0.42), .pitch = 22 * l}, 'L');
      flip(p, 24 + 38 * r, {.sweep = 30 * r - 14 * pull(0.94) - 14 * pull(0.44), .pitch = 22 * r}, 'R');
      p.turn("LeftFoot", 11 * kick * much).turn("RightFoot", -11 * kick * much);
      p.tail({.up = -6, .left = 6 * wave(u * 2)});
      p.blink(blinks(u * 2.4, 1.3));
    }, {.speed = 9})},
    {"GetUp", clipOf("Get up from its belly", "tricks", 1.9, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // the bill for a third leg, a push of both flippers, and the feet come under it
      const double k = keys(t, {{0.1, 1}, {0.5, 0.9}, {1.15, 0.16}, {1.35, -0.06}, {1.6, 0}}), prop = hold(t, 0.05, 0.4, 0.55, 0.95), push = hold(t, 0.12, 0.45, 0.7, 1.15), curl = hold(t, 0.2, 0.38, 0.52, 0.76), e = clamp(k, 0, 1);
      prone(p, a, k, {.legs = 1 - ramp(t, 0.34, 0.66)});
      p.lie = 1 - ramp(t, 0.1, 0.5);
      p.y += 0.6 * hold(t, 0.06, 0.42, 0.58, 1.05);
      p.leg("*", {.up = 0.5 * hold(t, 0.2, 0.4, 0.6, 0.95)});
      toes(p, {.grip = 62 * curl, .shut = 0.8 * curl});
      nod(p, a, {.up = -0.2 * e + 0.2 * prop, .ahead = -0.2 * e + 0.5 * prop}, {.up = level(a) * (1 - e) - 58 * prop});
      flip(p, 24 * e + 34 * push, {.sweep = -34 * push, .pitch = -14 * push});
      p.tail({.left = 11 * ring(t - 1.35, 5, 0.6)});
      p.blink(blinks(t, 0.4, 1.4));
    }, {.into = "Idle"})},
    {"SlipAndRecover", clipOf("Slip, and it was nothing", "tricks", 4.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // one foot goes ahead without it; two turns of the flippers; down on the tail; did anybody see that; up, and on
      const double go = hold(t, 0.4, 0.62, 2.55, 3.1), fall = keys(t, {{0.42, 0}, {0.72, 0.38}, {0.98, 0.52}, {1.24, 1}, {1.38, 0.94}, {1.5, 1}, {2.5, 1}, {2.75, 1.02}, {3.25, 0}}), mill = hold(t, 0.5, 0.64, 1.1, 1.28), up = hold(t, 2.4, 2.65, 2.8, 3.2), proud = hold(t, 3.3, 3.6, 4.0, 4.5), legs = hold(t, 0.95, 1.2, 2.5, 2.8);
      p.up += 33 * fall - 30 * up + 5 * proud;
      p.y -= 0.42 * fall * (1 - ramp(t, 2.45, 2.75)) - 0.05 * proud - 0.12 * up;
      p.z -= 0.55 * fall - 0.2 * up;
      p.roll += 5 * mill * wave(t * 2.7);
      p.lie = hold(t, 1.02, 1.2, 2.5, 2.72);
      p.sink = 0.02;
      p.leg("L", {.up = 0.24 * hold(t, 0.4, 0.6, 1.0, 1.2), .ahead = 0.75 * go * (1 - legs), .tip = -10 * go});
      p.leg("R", {.up = 0.1 * hold(t, 0.8, 1.0, 1.1, 1.24), .ahead = 0.4 * hold(t, 0.8, 1.05, 2.55, 3.1) * (1 - legs)});
      dangling(p, "L", legs, {74, 52, 88, 158}, 16);
      dangling(p, "R", legs, {70, 48, 84, 154 - 14 * ring(t - 1.25, 3, 0.7)}, 16);
      for (const double o : {0.0, 0.5}) flip(p, 88 * mill + 52 * mill * wave(t * 2.7 + o) + 24 * hold(t, 1.15, 1.3, 2.4, 2.6) + 40 * up + 9 * proud, {.sweep = 26 * mill * cos(TAU * (t * 2.7 + o)) + 26 * hold(t, 1.2, 1.4, 2.6, 2.9), .bend = -10 * mill}, o ? 'R' : 'L');
      const double left = darts(t, {{0, 0}, {1.6, 46}, {2.05, -48}, {2.45, 0}, {3.7, 20}, {4.1, 0}}, 0.13);
      nod(p, a, {.up = -0.22 * hold(t, 1.2, 1.26, 1.4, 1.7) + 0.22 * proud + 0.1 * mill, .ahead = 0.24 * mill + 0.16 * hold(t, 1.2, 1.4, 2.5, 3)}, {.up = level(a) - 16 * fall + 14 * proud + 12 * mill, .left = left});
      p.jaw(16 * hold(t, 0.5, 0.6, 1.15, 1.3));
      p.tail({.up = 8 * fall, .left = 12 * ring(t - 3.3, 5.5, 0.8)});
      p.blink(max(hold(t, 1.2, 1.25, 1.38, 1.5), 0.7 * proud, blinks(t, 1.62, 2.08)));
    }, {.into = "Idle", .marks = {{"fall", 1.24}}})},
    {"LeapAshore", clipOf("Shoot out of the water", "water", 2.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // the head looks over the edge, goes down once for a run, and all of it comes up like a cork, on to both feet: y = 0 is the edge of the ice
      const double y = keys(t, {{0, -2.75}, {0.36, -2.7}, {0.62, -3.0}, {0.76, -2.55}, {1.2, -0.1}, {1.36, 0.34}, {1.5, 0}}), up = ramp(t, 0.75, 1.4), land = hold(t, 1.47, 1.6, 1.66, 1.95), air = 1 - ramp(t, 1.24, 1.46), look = hold(t, 0.05, 0.2, 0.36, 0.55);
      p.through = t < 1.4;
      p.y += y - 0.26 * land;
      p.z += -1.7 * (1 - ramp(t, 0.7, 1.5));
      p.up += 6 * hold(t, 0.6, 0.9, 1.1, 1.4) - 15 * hold(t, 1.2, 1.4, 1.5, 1.7) - 13 * land + 7 * hold(t, 1.8, 1.95, 2.0, 2.25);
      if (air > 0) for (const char id : {'L', 'R'}) {
        under(p, a, id, {lerp(-6, 16, up), lerp(-30, -26, up), lerp(-34, 6, up), lerp(-18, 84, up)});
        LegPose& l = p.legs[Str(1, id)];
        l.up *= air, l.ahead *= air, l.out *= air, l.tip *= air, l.splay *= air;
      }
      nod(p, a, {.up = 0.16 * look + 0.22 * hold(t, 0.7, 0.9, 1.2, 1.5) - 0.14 * land, .ahead = 0.14 * land}, {.up = level(a) + 22 * hold(t, 0.66, 0.85, 1.05, 1.3) - 12 * land, .left = 16 * look * wave(t * 2.2)});
      flip(p, 14 + 66 * hold(t, 1.0, 1.25, 1.6, 1.95), {.sweep = 32 * hold(t, 1.0, 1.25, 1.65, 2.0)});
      p.tail({.left = 14 * ring(t - 1.7, 6, 0.7)});
      p.blink(max(hold(t, 1.44, 1.5, 1.58, 1.7), blinks(t, 0.4, 2.0)));
    }, {.tempo = false, .into = "Idle", .marks = {{"land", 1.5}}})},
    {"TrumpetDuet", clipOf("Greet its mate", "tricks", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // for two, face to face: a deep bow, both up with their bills to the sky, swaying one against the other, and a bow again
      const double bowed = hold(t, 0.1, 0.8, 1.2, 1.8) + 0.45 * hold(t, 4.9, 5.2, 5.4, 5.9), k = hold(t, 1.4, 2.1, 4.4, 5.0), s = k * wave((t - 2.1) * 0.55);
      double n = 0;
      for (const double b : {2.2, 2.75, 3.3, 3.85}) n = n + hold(t, b, b + 0.08, b + 0.32, b + 0.46);
      p.up += 7 * k - 15 * bowed;
      p.y += 0.07 * k - 0.1 * bowed;
      p.z -= 0.12 * bowed;
      p.x += 0.12 * s;
      p.roll += 5 * s;
      nod(p, a, {.up = 0.26 * k - 0.28 * bowed, .ahead = 0.45 * bowed - 0.05 * k, .left = -0.28 * s}, {.up = level(a) - 70 * bowed + 56 * k + 5 * n, .left = -10 * s, .tilt = 12 * s, .arch = 0.8 * bowed});
      p.jaw(24 * n + 2 * n * wave(t * 12));
      flip(p, 20 * k + 12 * n + 10 * bowed, {.sweep = 20 * k});
      p.tail({.up = 6 * k, .left = 7 * s});
      p.breathe(u * 6, 1);
      p.blink(max(0.6 * n, 0.85 * bowed));
    })},
    {"Dance", clipOf("Dance on the spot", "tricks", 3.2, true, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // from foot to foot in fours, a flipper up on this side and on that, and twice round with the hips
      const double b = t / 0.8, s = wave(b / 2), hit = pow(abs(cos(PI * (b + 0.5))), 0.7), hips = hold(t, 1.6, 1.75, 3.0, 3.15), arms = 1 - hips;
      p.x += 0.3 * s;
      p.y += 0.07 * hit - 0.12 * (1 - hit) - 0.04 * hips;
      p.roll -= 9 * s;
      p.up += 2 + 4 * hips * wave(b);
      p.turn("Body", 0, 10 * wave(b / 2 - 0.08));
      p.hips(0, 9 * s, 5 * s).hips(5 * hips * cos(TAU * b), 8 * hips * wave(b));
      for (const int g : {1, -1}) {
        const char id = g > 0 ? 'L' : 'R';
        const double k = pow(max(0, -g * s), 1.3);
        p.leg(Str(1, id), {.out = 0.1 + 0.06 * k, .up = 0.34 * k, .ahead = 0.16 * k, .curl = -12 * k, .splay = 8});
        toes(p, {.grip = -8 * k}, id);
      }
      flip(p, 24 + 58 * arms * max(0, s) + hips * (32 + 16 * wave(b * 2)), {.sweep = 8 - 14 * hips * wave(b), .bend = -12 * arms * s}, 'L');
      flip(p, 24 + 58 * arms * max(0, -s) + hips * (32 + 16 * wave(b * 2)), {.sweep = 8 + 14 * hips * wave(b), .bend = 12 * arms * s}, 'R');
      nod(p, a, {.up = 0.1 - 0.12 * (1 - hit), .ahead = 0.08 * (1 - hit), .left = 0.18 * s}, {.up = level(a) + 6 * hit, .left = 14 * s, .tilt = 13 * s});
      p.tail({.up = 5, .left = -16 * s});
      p.jaw(6 * hips * hit);
      p.blink(max(0.5 * hips, blinks(t, 0.8)));
    })},
    {"Stretch", clipOf("Stretch its flippers", "feel", 3.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.15, 0.8, 1.2, 1.7), up = hold(t, 1.6, 2.15, 2.5, 3.05), side = hold(t, 0.1, 0.5, 1.3, 1.8), l = smoothstep(0, 0.5, k);
      over(p, a, -0.7 * side);
      p.y += 0.1 * up - 0.06 * k;
      p.up += 8 * up - 6 * k;
      p.leg("L", {.out = 0.12 * k, .up = 0.34 * l, .ahead = -0.5 * k, .flat = 1, .tip = 34 * k});
      toes(p, {.shut = 0.5 * k}, 'L');
      flip(p, 58 * k + 128 * up, {.sweep = 34 * k + 20 * up, .bend = -10 * k}, 'L');
      flip(p, 14 * k + 128 * up, {.sweep = 20 * up}, 'R');
      nod(p, a, {.up = 0.2 * up - 0.06 * k, .ahead = 0.1 * k}, {.up = level(a) + 34 * up, .tilt = -8 * k});
      p.jaw(18 * hold(t, 1.9, 2.15, 2.3, 2.6));
      p.tail({.up = 10 * up, .left = 12 * ring(t - 2.9, 6, 0.5)});
      p.blink(max(0.9 * up, 0.4 * k));
    })},
  };
}

/** In the water, which is y = 0; and the end of it. */
OwnClips onWater() {
  return {
    {"Swim", clipOf("Swim on the surface", "water", 1.6, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      // low in it: the head, and a line of back
      p.roll += 3 * wave(u);
      awash(p, a, -0.045 + 0.008 * wave(u * 2 + 0.2), 11 + 2 * wave(u * 2), 14 * wave(u * 2));
      nod(p, a, {.up = 0.02, .ahead = -0.42}, {.up = 4 + 2 * wave(u * 2 + 0.3), .left = 4 * wave(u)});
      row(p, u * 2, 0.55, 58);
      p.tail({.up = 4, .left = 5 * wave(u)});
      p.blink(blinks(u * 1.6, 1.1));
    }, {.speed = 4})},
    {"Float", clipOf("Drift and look about", "water", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.roll += 4 * wave(u + 0.1);
      awash(p, a, -0.05 + 0.012 * wave(u * 2), 16 + 3 * wave(u), 9 * wave(u * 3));
      const double left = darts(t, {{0, 0}, {0.8, 38}, {2.2, -30}, {3.6, -52}, {5, 0}}), dip = hold(t, 2.9, 3.1, 3.3, 3.5);
      nod(p, a, {.up = 0.1, .ahead = -0.42 + 0.3 * dip}, {.up = 6 - 34 * dip, .left = left * (1 - dip)});
      flip(p, 62 + 7 * wave(u * 3), {.sweep = 6, .pitch = 8 * wave(u * 3 + 0.2)});
      p.blink(max(dip, blinks(t, 0.82, 2.22, 5.02)));
    })},
    {"SwimUnder", clipOf("Fly under water", "water", 1.1, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      p.draft = submerged(p.skel, a.L);
      // both strokes drive it: down it is lifted, up it is pressed, and it shoots ahead twice
      const double c = cos(TAU * u);
      awash(p, a, p.skel.at[0].y + 0.02 - 0.02 * c, 2 + 4 * wave(u - 0.05));
      p.z += 0.07 * wave(u * 2 - 0.1);
      nod(p, a, {.up = -0.12 + 0.04 * c, .ahead = -0.1}, {.up = 2 - 3 * wave(u - 0.1)});
      row(p, u);
      p.hips(3 * wave(u - 0.2)).tail({.up = 7 * wave(u - 0.3)});
    }, {.speed = 13})},
    {"Porpoise", clipOf("Leap along", "water", 1.7, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      // out in a flat arc and in again with hardly a splash; the flippers work below and are laid back above
      const double s = wave(u), c = cos(TAU * u), below = smoothstep(0.15, -0.35, s), f = u * 3;
      awash(p, a, 0.02 + 0.32 * s, 40 * c);
      nod(p, a, {.up = -0.14, .ahead = -0.1}, {.up = 2 + 4 * c});
      flip(p, 26 + below * (44 + 34 * wave(f)), {.sweep = 26 - 12 * below, .bend = -10 * below * wave(f - 0.12), .pitch = 18 * below * cos(TAU * f)});
      p.hips(-6 * c).tail({.up = -5 * c});
    }, {.tempo = false, .speed = 16})},
    // it has no use for the air, nor for a branch
    {"Fly", std::nullopt}, {"TakeOff", std::nullopt}, {"Glide", std::nullopt}, {"Soar", std::nullopt}, {"Land", std::nullopt}, {"Perch", std::nullopt},
    {"Die", more("Die", [](APose& p, double t, double) {
      p.sink -= 0.26 * ramp(t, 0.45, 0.8) + 0.14 * hold(t, 0.55, 0.8, 0.9, 1.35);
      p.y += 0.14 * hold(t, 0.4, 0.7, 0.9, 1.1);
      flip(p, -74 * hold(t, 0.2, 0.42, 0.7, 1.0) * hold(t, 0, 0.16, 0.42, 0.85) - 16 * ramp(t, 0.35, 0.6), {}, 'R');
    })},
    {"Dead", more("Dead", [](APose& p, double, double) { p.sink -= 0.26; })},
  };
}
OwnClips clips() { OwnClips all = alive(onLand()); all.take(onWater()); return all; }

// ---- what it wears ---------------------------------------------------------------------------------------------------------------------------------
/** `n` points of something that goes round, by their angle. */
template <class F> List<Vec3> circle(int n, F at) { return filled(n, [&](int i) { return Vec3(at((double(i) / n) * TAU)); }); }

/**
 * Places on the trunk by how far along it they are (`v`, as in TRUNK) and how far round (`a` degrees, 0 the back's middle,
 * 180 the belly's, under 0 on its right): on what is there, `off` over it. Below the shoulders a flipper that hangs on it is not there.
 */
class Barrel {
  const Kit& k;
  TrunkFrame T;
  double L;
  Vec3 o;
  /** (looked up once for each hundredth of a degree: what lies there is wanted at several heights; -0.00 is not 0.00) */
  std::map<std::tuple<bool, double, bool, double>, Onto> seen;
 public:
  explicit Barrel(const Kit& k) : k(k), T(trunk(k)), L(k.b("length")), o(v3(T(0, 0, 0))) {}
  Vec3 operator()(double a, double v, double off) {
    const std::tuple key{a < 0, toFixed(a, 2), v < 0, toFixed(v, 4)};
    auto q = seen.find(key);
    if (q == seen.end()) {
      const double r = (a * PI) / 180;
      const Vec3 c = v3(T(0, 0, v * L)), d = v3(T(sin(r), cos(r), 0)).sub(o), p = k.flesh.hit(c, d, 1, v < 0.1).value_or(c.clone().addScaledVector(d, 0.1));
      q = seen.emplace(key, Onto{p, k.flesh.normal(p.x, p.y, p.z).lerp(d, 0.3).normalize()}).first;
    }
    return q->second.p.clone().addScaledVector(q->second.n, off);
  }
};
/** The foremost place of a ring round the neck, and the way out there. */
RingPoint foremost(Kit& k, const Vec3& at, const Vec3& n) {
  const List<RingPoint> all = k.ring(at, n, 24);
  const RingPoint* best = &all[0];
  for (const RingPoint& e : all) if (e.p.z > best->p.z) best = &e;
  return *best;
}

/** A flat band along points of the skin, `nor` the way out at each: rounded edges, `wide` half its width. */
void band(Kit& k, std::string_view channel, const List<Vec3>& pts, const List<Vec3>& nor, double wide, double thick, const Fn<Skin(const Vec3& p)>& skin) {
  constexpr V2 prof[]{{-1, -0.9}, {-1, 0.5}, {-0.8, 1}, {0, 1}, {0.8, 1}, {1, 0.5}, {1, -0.9}};
  const int n = static_cast<int>(pts.size()) - 1;
  const List<Vec3> side = filled(n + 1, [&](int i) { return Vec3(Vec3().crossVectors(pts[min(n, i + 1)].clone().sub(pts[max(0, i - 1)]), nor[i]).normalize()); });
  sheet(k.sink(channel), n, 6, [&](double u, double v, Vec3& o) {
    const int i = static_cast<int>(round(v * n));
    const V2& e = prof[static_cast<int>(round(u * 6))];
    o = pts[i].clone().addScaledVector(side[i], e[0] * wide).addScaledVector(nor[i], e[1] * thick * 0.55);
  }, [&](const Vec3&, double, double v) { return skin(pts[static_cast<int>(round(v * n))]); }, [&](const Vec3& p) {
    int b = 0;
    for (int i = 0; i <= n; i++) if (pts[i].distanceToSquared(p) < pts[b].distanceToSquared(p)) b = i;
    return nor[b];
  });
}
/**
 * The feathers under a coat, wherever `where` is over 0. One that is all under it is drawn into the skin whole (there are
 * thousands of them, and a look at the body for each corner of each takes longer than the penguin); one at an edge is laid flat.
 */
void tuckIn(Kit& k, const Fn<double(const Vec3& p, std::string_view part)>& where) {
  const auto* coat = k.fur ? k.fur->sinks.find("coat") : nullptr;
  if (!coat) return;
  Sink& s = **coat;
  Vec3 p;
  const auto read = [&](int i) -> const Vec3& { return p.fromArray(s.pos, i * 3); };
  const auto write = [&](int i) { p.toArray(s.pos, i * 3); };
  const auto sink = [&](double deep) { const double d = k.flesh.at(p); if (d > -deep) p.addScaledVector(k.flesh.normal(p), -deep - d); };
  for (const Kit::Tag& t : k.tags) {
    if (t.on != "lock" || t.sink != "coat") continue;
    read(t.from);
    const Weighed root = k.flesh.weigh(p.x, p.y, p.z);
    const std::string_view part = root.form ? std::string_view(root.form->part) : std::string_view();
    double lo = INF, hi = -INF;
    for (int i = t.from; i < t.to; i++) { const double w = where(read(i), part); lo = min(lo, w), hi = max(hi, w); }
    if (hi <= 0) continue;
    if (lo > 0.004) {
      read(t.from);
      sink(0.012);
      for (int i = t.from; i < t.to; i++) write(i);
    } else for (int i = t.from; i < t.to; i++) if (where(read(i), part) > 0) sink(0.006), write(i);
  }
}
/** A domed button with a rim, lying on something. */
void button(Kit& k, const Vec3& at, const Vec3& n, double r, const Skin& skin) {
  const Vec3 x = Vec3(0, 1, 0).cross(n).normalize();
  const Mat4 m = Mat4().makeBasis(x, n, x.clone().cross(n)).setPosition(at).scale(Vec3(r, r, r));
  lathe(k.sink("brass"), {{0.9, -0.1}, {1, 0.1}, {0.98, 0.28}, {0.82, 0.34}, {0.7, 0.24}, {0.6, 0.3}, {0.3, 0.46}, {0.001, 0.5}}, m, skin, {.cols = 14});
}

void bowtie(Kit& k) {
  const bool young = k.opt("age") == "chick";
  const NeckRing a = neckRing(k, young ? 0.55 : 0.46);
  const Vec3 n = a.ahead.clone().add(Vec3(0, 0, -0.16)).normalize();
  const double t = a.r * 0.07, tall = a.r * 0.5, R = a.r * (young ? 0.95 : 1.3);
  k.strap("collar", a.at, n, {.wide = tall, .thick = t, .cols = 44, .skin = k.skinAt});
  const RingPoint f = foremost(k, a.at, n);
  const Skin sk = k.skinAt(f.p);
  const auto same = [&] { return sk; };
  const Vec3 z = f.n.clone().add(Vec3(0, 0.12, 0)).normalize(), x = Vec3(0, 1, 0).cross(z).normalize(), y = Vec3().crossVectors(z, x), c = f.p.clone().addScaledVector(f.n, t * 1.2);
  const auto P = [&](double i, double j, double h) { return Vec3(c.clone().addScaledVector(x, i * R).addScaledVector(y, j * R).addScaledVector(z, h * R)); };
  // the corners of the collar, bent over the tie
  for (const int s : {1, -1}) for (const int g : {1, -1}) sheet(k.sink("collar"), 5, 5, [&](double u, double h, Vec3& o) {
    const double w = u * (1 - h);
    o = P(s * (0.03 + 0.42 * w + 0.1 * h), 0.33 - 0.36 * h - 0.04 * w, 0.03 + 0.17 * sin(PI * min(1, h * 0.75 + 0.12)) - 0.16 * w * w + g * 0.012);
  }, same, z.clone().multiplyScalar(g));
  // two wings gathered at the knot, with a fold down each, and the second pair of ends behind them
  const auto wing = [&](int s, double far, double h0, double tip, double lift, double turn) {
    const auto at = [=, &P](double e, double v, double g) {
      const double half = lerp(0.13, tip, pow(v, 0.75)) * (1 - 0.1 * pow(v, 8)), i = s * (0.05 + far * v * (1 - 0.07 * e * e * v)), j = h0 + e * half + turn * v, puff = sin(PI * min(1, 0.06 + v * 0.95));
      return P(i, j, lift + g * 0.105 * puff * (1 - pow(e, 4) * 0.85) + 0.035 * cos(e * 8.5) * (1 - v) * g + 0.05 * v * v - 0.16 * pow(v, 3));
    };
    for (const int g : {1, -1}) sheet(k.sink("tie"), 10, 12, [&](double u, double v, Vec3& o) { o = at(u * 2 - 1, v, g); }, same, z.clone().multiplyScalar(g));
    List<Vec3> rim;
    for (int i = 0; i < 6; i++) rim.push_back(at(-1, 0.4 + 0.12 * i, 0));
    for (int i = 0; i < 7; i++) rim.push_back(at(-0.8 + (double(i) / 6) * 1.6, 1, 0));
    for (int i = 0; i < 6; i++) rim.push_back(at(1, 1 - 0.12 * i, 0));
    sweep(k.sink("tie"), rim, R * 0.024, sk, {.cols = 6, .caps = true});
    return at;
  };
  for (const int s : {1, -1}) {
    wing(s, 0.62, -0.08, 0.3, 0.05, -0.05 * s);
    const auto at = wing(s, 0.76, 0, 0.42, 0.17, 0.02 * s);
    for (const V2& e : {V2{0.05, 0.36}, V2{-0.5, 0.52}, V2{0.58, 0.55}, V2{0.02, 0.7}, V2{-0.62, 0.84}, V2{0.5, 0.88}}) {
      const Vec3 p = at(e[0] * 0.9, e[1], 1), q = at(e[0] * 0.9 + 0.02, e[1], 1).sub(p), r = at(e[0] * 0.9, e[1] + 0.02, 1).sub(p);
      Vec3 m = Vec3().crossVectors(q, r).normalize();
      if (m.dot(z) < 0) m.negate();
      k.cord("dots", {p.clone().addScaledVector(m, -R * 0.012), p.clone().addScaledVector(m, R * 0.014)}, R * 0.052, sk, {.cols = 9, .caps = true});
    }
  }
  k.bead("tie", P(0, 0, 0.24), {R * 0.15, R * 0.17, R * 0.13}, sk, {.rows = 9, .cols = 14, .warp = [&](Vec3& p) { const double q = atan2(p.y, p.x); p.x *= 1 + 0.06 * cos(q * 4); p.z *= 1 - 0.1 * cos((p.x / (R * 0.15)) * 7); }});
  const List<RingPoint> round = k.ring(a.at, n, 24);
  const RingPoint* back = &round[0];
  for (const RingPoint& e : round) if (e.p.z < back->p.z) back = &e;
  k.bead("stud", back->p.clone().addScaledVector(back->n, t * 1.6), {t * 1.1, t * 1.1, t * 0.7}, k.skinAt(back->p), {.rows = 6, .cols = 10});
}

void tailcoat(Kit& k) {
  const Traits& t = k.traits;
  const BirdJoints& J = jointsOf(t);
  const TrunkFrame T = trunk(k);
  Barrel at(k);
  const bool young = chick(t);
  const double L = k.b("length"), off = 0.006, th = 0.005, r = 0.16 * (0.4 + 0.6 * k.b("bulk"));
  // open in front from the neck to one button, and cut off straight at the waist
  const auto front = [](double v) { return v > 0.06 ? lerp(156, 108, pow((v - 0.06) / 0.2, 0.85)) : 156 - 6 * smoothstep(0.02, -0.03, v); };
  const double waist = -0.035, neck = 0.262, sleeve = lerp(J.wing.elbow[0], J.wing.wrist[0], 0.12);
  const auto where = [&](const Vec3& p, std::string_view part) -> double {
    if (part == "flipper") return p.y - sleeve;
    if (part != "trunk" && part != "neck") return -1;
    const V2 e = onTrunk(p.x, p.y, p.z, t);
    const double v = e[0], a = e[1];
    return min((v - waist) * L, (neck - v) * L, (front(clamp(v, waist, neck)) - 180 + a) * 0.0175 * r);
  };
  const List<List<Seam>> seams = cloth(k, "cloth", off, where);
  // (each sleeve's end is an edge of its own: a white cuff looks out of it)
  for (const List<Seam>& line : seams) {
    double top = -INF;
    for (const Seam& e : line) top = max(top, e.p.y);
    const bool arm = line.size() < 120 && abs(line[0].p.x) > 0.1 && top < sleeve + 0.04;
    hem(k, arm ? "cuff" : "cloth", line, arm ? Girth(0.0055, 0.0105) : Girth(0.0045));
  }
  const auto& skin = k.trunkAt;
  // the tails hang from the waist, straight down from where the body is widest, and swing out a little at their ends
  const Vec3 mid = v3(T(0, 0, 0));
  const double v0 = waist + 0.008, end = -0.335;
  const auto hang = [&](double a, double v, double o) {
    const double b = max(v, -0.15);
    Vec3 q = at(a, b, off + o);
    const Vec3 d = v3(T(0, 0, (v - b) * L)).sub(mid), e = v3(T(sin((a * PI) / 180), cos((a * PI) / 180), 0)).sub(mid);
    return Vec3(q.add(d).addScaledVector(e, 0.03 * smoothstep(-0.17, end, v) - 0.012 * smoothstep(-0.12, -0.22, v)));
  };
  k.sides([&](int s) {
    const auto tail = [&](double u, double w, double o) {
      const double inn = lerp(2.5, 11, w), out = lerp(80, 42, pow(w, 0.62)), corner = pow(abs(u * 2 - 1), 3) * 0.028 * smoothstep(0.6, 1, w), a = lerp(inn, out, u);
      return hang(s * a, lerp(v0, end, w) + corner, o + 0.005 * sin(u * PI * 3) * w);
    };
    for (const int g : {1, 0}) sheet(k.sink("cloth"), 14, 9, [&](double u, double w, Vec3& o) { o = tail(u, w, g * th); }, skin, [&](const Vec3& p) { return p.clone().sub(mid).setY(0).multiplyScalar(g ? 1 : -1); });
    List<Vec3> rim;
    for (int i = 0; i < 15; i++) rim.push_back(tail(0, double(i) / 14, th / 2));
    for (int i = 0; i < 8; i++) rim.push_back(tail(double(i + 1) / 9, 1, th / 2));
    for (int i = 0; i < 15; i++) rim.push_back(tail(1, 1 - double(i) / 14, th / 2));
    sweep(k.sink("silk"), rim, 0.0042, skin, {.cols = 6, .caps = true});
    const Vec3 b = at(s * 13, waist + 0.014, off + 0.004);
    button(k, b, b.clone().sub(at(s * 13, waist + 0.014, 0)).normalize(), 0.0135, skin(b));
    for (const double v : {0.052, 0.014, -0.02}) {
      const double a = s * (front(v) - 12);
      const Vec3 p = at(a, v, off + 0.004);
      button(k, p, p.clone().sub(at(a, v, 0)).normalize(), 0.0125, skin(p));
    }
  });
  // the waist's seam, and the collar: once round the neck and down both fronts, widest over the breast
  sweep(k.sink("silk"), filled(33, [&](int i) { return at(lerp(-80, 80, double(i) / 32), waist + 0.004, off + th * 0.7); }), Girth(0.004, 0.0065), skin, {.cols = 6, .caps = true});
  const auto collar = [&](double q, double w, double o) {
    // where its inner edge runs, and which way and how far it lies out from there
    const double e = abs(q), s = either(sign(q), 1), f = clamp((e - 0.36) / 0.64, 0, 1), v = lerp(neck - 0.002, 0.075, f), turn = smoothstep(0.22, 0.5, e), wide = lerp(0.034, 0.056, smoothstep(0.3, 0.62, e)) * (1 - 0.86 * smoothstep(0.68, 1, e));
    const double a = s * front(neck - 0.004) * min(1, e / 0.36) + (f > 0 ? s * (front(v) - front(neck - 0.004)) : 0), da = (-s * turn * wide * 57.3) / r, dv = -(1 - turn) * wide - turn * wide * 0.25;
    return at(a + da * w, v + dv * w, off + 0.003 + o + 0.006 * sin(PI * min(1, w * 1.1)) * (1 - 0.5 * abs(q)));
  };
  for (const int g : {1, 0}) sheet(k.sink("silk"), 4, 56, [&](double u, double w, Vec3& o) { o = collar(u * 2 - 1, w, g * 0.0045); }, k.skinAt, [&](const Vec3& p) { Vec3 n = k.flesh.normal(p); return g ? n : n.negate(); });
  for (const int w : {0, 1}) sweep(k.sink("silk"), filled(57, [&](int i) { return collar((double(i) / 56) * 2 - 1, w, 0.002); }), 0.0042, k.skinAt, {.cols = 6, .caps = true});
  // what is under it lies flat
  tuckIn(k, [&](const Vec3& p, std::string_view part) {
    if (part != "trunk" && part != "thigh") return where(p, part) + (young ? 0.02 : 0.012);
    const V2 e = onTrunk(p.x, p.y, p.z, t);
    return e[0] > waist ? where(p, part) + 0.008 : e[1] - 104;
  });
}

void beanie(Kit& k) {
  const Hat P = hatOn(k, 0.93, {.up = -0.38, .tilt = -9, .roll = 4});
  const double r = P.r;
  const Skin& s = P.s;
  const auto rib = [](Vec3& p, double q, double d) { const double g = 1 + d * cos(q * 16); p.x *= g, p.z *= g; };
  // slack at the top, so that it leans over to one side
  const auto lean = [=](Vec3& p, double q) { rib(p, q, 0.012); const double h = smoothstep(0.5, 1.5, p.y); p.x += 0.12 * h, p.z -= 0.16 * h, p.y -= 0.05 * h * sin(q * 2); };
  const Curve c = curve({{1.0, 0.1, 0}, {1.08, 0.34, 0}, {1.09, 0.6, 0}, {1.03, 0.88, 0}, {0.88, 1.13, 0}, {0.64, 1.31, 0}, {0.34, 1.41, 0}, {0.001, 1.44, 0}});
  struct Stripe { double from, to; std::string_view channel; };
  for (const Stripe& e : {Stripe{0, 0.3, "wool"}, Stripe{0.3, 0.42, "stripe"}, Stripe{0.42, 0.52, "wool"}, Stripe{0.52, 0.6, "stripe"}, Stripe{0.6, 1, "wool"}})
    lathe(k.sink(e.channel), filled(6, [&](int i) { const Vec3 p = c(lerp(e.from, e.to, double(i) / 5)); return V2{p.x, p.y}; }), P.m, s, {.cols = 48, .warp = lean});
  // the cuff, turned up twice
  lathe(k.sink("wool"), {{1.0, 0.0}, {1.1, -0.05}, {1.19, 0.02}, {1.22, 0.2}, {1.2, 0.4}, {1.13, 0.46}, {1.05, 0.42}}, P.m, s, {.cols = 64, .warp = [=](Vec3& p, double q) { if (hypot(p.x, p.z) > 1.07) rib(p, q, 0.022); p.y += 0.02 * sin(q * 2 + 0.7); }});
  const Vec3 top = P(0.12, 1.5, -0.17);
  const double size = r * 0.46;
  for (int i = 0; i < 62; i++) {
    const double y = 1 - ((i + 0.5) / 62) * 1.75, q = i * 2.399, e = sqrt(1 - y * y);
    const Vec3 d(cos(q) * e, y, sin(q) * e);
    k.lock(top.clone().addScaledVector(d, size * 0.45), d, {.len = size * (0.66 + 0.14 * sin(i * 1.9)), .wide = size * 0.2, .thick = 0.75, .droop = 0.05, .skin = s, .points = 3, .sink = "bobble", .belly = 0.55});
  }
  k.bead("bobble", top, size * 0.62, s, {.rows = 8, .cols = 12});
}

void earmuffs(Kit& k) {
  const double hs = headOf(k.traits), size = k.need("hat").r * 0.56, y0 = 0.03, z0 = -0.014;
  const Skin s = k.on("Head");
  const auto h = k.local("Head", hs);
  const auto ear = [&](double g) { const Vec3 c = v3(h(0, y0, z0)); return k.flesh.hit(c, {g, 0, 0}, 1).value_or(c); };
  k.sides([&](int g) {
    const Vec3 p = ear(g), n = Vec3(g, 0.1, -0.12).normalize(), x = Vec3(0, 1, 0).cross(n).normalize(), y = Vec3().crossVectors(n, x), c = p.clone().addScaledVector(n, size * 0.12);
    // a ring of plush, two rows of it, round a hard shell with a button in it
    constexpr int R = 22;
    for (const V3& e : {V3{0.6, 0.35, 0.56}, V3{0.36, 0.72, 0.5}, V3{0.72, 0.02, 0.42}}) for (int i = 0; i < R; i++) {
      const double q = ((i + e[0] * 3) / R) * TAU;
      const Vec3 d = x.clone().multiplyScalar(cos(q)).addScaledVector(y, sin(q));
      k.lock(c.clone().addScaledVector(d, size * e[0]).addScaledVector(n, size * e[1] * 0.4), d.clone().addScaledVector(n, e[1] * 1.6), {.len = size * (e[2] + 0.08 * sin(i * 2.7)), .wide = size * 0.17, .thick = 0.75, .skin = s, .points = 3, .sink = "plush", .belly = 0.5});
    }
    sweep(k.sink("plush"), circle(20, [&](double q) { return c.clone().addScaledVector(x, cos(q) * size * 0.58).addScaledVector(y, sin(q) * size * 0.58).addScaledVector(n, size * 0.16); }), size * 0.3, s, {.closed = true, .cols = 9});
    const Mat4 m = Mat4().makeBasis(x, n, x.clone().cross(n)).setPosition(c).scale(Vec3(size, size, size));
    lathe(k.sink("shell"), {{0.5, 0.2}, {0.52, 0.5}, {0.44, 0.62}, {0.2, 0.68}, {0.001, 0.7}}, m, s, {.cols = 22});
    k.bead("band", c.clone().addScaledVector(n, size * 0.68), {size * 0.12, size * 0.12, size * 0.12}, s, {.rows = 6, .cols = 10});
  });
  // the spring over the crown, flat, with a pad where it lies on it
  const Vec3 l = ear(1), top = k.flesh.hit(h(0, y0, z0), {0, 1, 0}, 1).value_or(l), across = Vec3(0, 0, 1).cross(Vec3(-1, 0, 0));
  const double rise = top.y + size * 0.02 - l.y, wide = l.x + size * 0.5;
  const auto arc = [&](int from, int to, double o) { return filled(to - from, [&](int i) { const double q = lerp(-1.62, 1.62, double(from + i) / 20); return Vec3(sin(q) * wide * (1 + 0.04 * pow(cos(q), 2)), l.y + size * 0.1 + cos(q) * (rise + o), l.z - size * 0.02); }); };
  sweep(k.sink("band"), arc(0, 21, 0), Girth(size * 0.05, size * 0.13), s, {.cols = 8, .caps = true, .up = across});
  sweep(k.sink("shell"), arc(7, 14, -size * 0.02), Girth(size * 0.1, size * 0.2), s, {.cols = 9, .caps = true, .up = across});
}

void eggInCosy(Kit& k) {
  const Vec3 l = v3(k.j("LeftToe")), f = v3(k.j("LeftFoot"));
  const double r = 0.05 * (0.5 + 0.5 * k.b("feet"));
  const Skin s = k.skel.skin({{"LeftToe", 0.5}, {"RightToe", 0.5}});
  const Vec3 c(0, 0.02 + r * 0.98, l.z + 0.07);
  const Mat4 m = Mat4().makeRotationX(0.5).setPosition(c).multiply(Mat4().makeRotationZ(0.16)).scale(Vec3(r, r, r));
  const auto P = [&](double x, double y, double z) { return Vec3(Vec3(x, y, z).applyMatrix4(m)); };
  const auto half = [](double y) { return sqrt(max(0, 1 - pow(y / 1.24, 2))) * (1 - 0.13 * (y / 1.24)); };
  const auto prof = [&](double a, double b, double o, int n = 9) { return filled(n, [&](int i) { const double y = lerp(a, b, double(i) / (n - 1)); return V2{max(0.001, half(y) + (half(y) > 0.05 ? o : 0)), y + (y < -1.2 ? -o : 0)}; }); };
  lathe(k.sink("egg"), prof(-1.24, 1.24, 0, 17), m, s, {.cols = 24});
  // the cosy: ribbed, a stripe round it, rolled at the top, and two holes' worth of cord to the ankles
  const auto rib = [](Vec3& p, double q) { const double g = 1 + 0.016 * cos(q * 14); p.x *= g, p.z *= g; };
  struct Stripe { double from, to; std::string_view channel; };
  for (const Stripe& e : {Stripe{-1.24, -0.56, "wool"}, Stripe{-0.56, -0.32, "stripe"}, Stripe{-0.32, -0.08, "wool"}}) lathe(k.sink(e.channel), prof(e.from, e.to, 0.09), m, s, {.cols = 42, .warp = rib});
  sweep(k.sink("wool"), hoop(P, half(-0.06) + 0.09, [](double q) { return -0.06 + 0.03 * sin(q * 5); }, 32), r * 0.13, s, {.closed = true, .cols = 8});
  k.sides([&](int g, const Str& side) {
    const Vec3 ankle = f.clone().setX(f.x * g).lerp(l.clone().setX(l.x * g), 0.45), up = f.clone().sub(l).normalize(), x(1, 0, 0), y = Vec3().crossVectors(up, x).normalize();
    const Skin a = k.skel.skin({{side + "Foot", 1}});
    const double R = 0.034;
    for (const double o : {0.0, 0.011}) sweep(k.sink("cord"), circle(18, [&](double q) { return ankle.clone().addScaledVector(up, o).addScaledVector(x, cos(q) * R).addScaledVector(y, sin(q) * R); }), 0.0052, a, {.closed = true, .cols = 6});
    const Vec3 from = P(g * (half(-0.06) + 0.1) * 0.86, -0.06, -(half(-0.06) + 0.1) * 0.5), to = ankle.clone().add(Vec3(-g * R * 0.8, 0.005, R * 0.62)), mid = from.clone().lerp(to, 0.5).add(Vec3(0, -0.012, 0));
    const auto mix = [&](double e) { Skin z = s; for (size_t i = 0; i < z.size(); i++) z[i] = float(s[i] * (1 - e) + a[i] * e); return z; };
    const Curve pts = curve({from, mid, to});
    k.cord("cord", filled(7, [&](int i) { return pts(double(i) / 6); }), 0.0048, [&](const Vec3& p) { return mix(clamp(p.distanceTo(from) / from.distanceTo(to), 0, 1)); }, {.cols = 6, .caps = true});
    k.bead("cord", to, 0.0095, a, {.rows = 6, .cols = 8});
  });
}

void creel(Kit& k) {
  Barrel at(k);
  const TrunkFrame T = trunk(k);
  const Vec3 o = v3(T(0, 0, 0)), Y = v3(T(0, 1, 0)).sub(o), Z = v3(T(0, 0, 1)).sub(o), X(1, 0, 0), base = at(0, 0.07, 0);
  const double g = 0.1 * (0.4 + 0.6 * k.b("bulk"));
  const Skin s = k.on("Body");
  const auto same = [&] { return s; };
  const auto P = [&](double x, double y, double z) { return Vec3(base.clone().addScaledVector(X, x * g).addScaledVector(Y, y * g).addScaledVector(Z, z * g)); };
  // flat against the back and round outside, wider at the top
  const auto wall = [&](double q, double h, double e = 0) {
    const double c = cos(q), n = sin(q), w = lerp(0.82, 1.06, h) + 0.05 * sin(h * PI) + e, y = n > 0 ? pow(n, 0.8) * (1.12 + 0.22 * h + e) : -0.12 * pow(-n, 0.6);
    return P(sign(c) * pow(abs(c), 0.72) * w, 0.12 + y, lerp(-1.05, 0.62, h));
  };
  sheet(k.sink("willow"), 8, 48, [&](double u, double v, Vec3& p) { p = wall(u * TAU, v); }, same, [&](const Vec3& p) { return p - P(0, 0.6, p.clone().sub(base).dot(Z) / g); }, true);
  // woven: rods round it, over and under the uprights, row by row
  constexpr int rows = 13, up = 22;
  for (int i = 0; i < rows; i++) sweep(k.sink("willow"), filled(up * 2, [&](int j) { return wall((double(j) / (up * 2)) * TAU, (i + 0.5) / rows, 0.045 + 0.04 * cos((j + (i % 2) * 2) * PI * 0.5)); }), g * 0.062, s, {.closed = true, .cols = 5});
  for (const int h : {0, 1}) for (const double e : {0.03, 0.1}) sweep(k.sink("rim"), filled(44, [&](int j) { return Vec3(wall((double(j) / 44) * TAU, h, e + 0.03 * sin(j * 1.57 + e * 40)).addScaledVector(Z, (h ? 1 : -1) * g * (e - 0.03))); }), g * 0.07, s, {.closed = true, .cols = 6});
  sheet(k.sink("rim"), 3, 32, [&](double u, double v, Vec3& p) { p = P(0, 0.6, -1.06).lerp(wall(u * TAU, 0), v); }, same, Z.clone().negate(), true);
  // the lid, hinged at the back, standing a hand open, a strap and a peg on it
  const double lift = 0.34;
  const auto lid = [&](double q, double e, double z) {
    const Vec3 d = wall(q, 1, 0.12 * e).sub(P(0, 0.0, 0.62));
    const double y = d.dot(Y) * e, x = d.dot(X) * e;
    return P(x / g, (y / g) * cos(lift), 0.68 + (max(0, y) / g) * sin(lift) + z + 0.1 * (1 - e * e));
  };
  for (const V2& e : {V2{0.1, 1}, V2{0, -1}}) sheet(k.sink("willow"), 5, 40, [&](double u, double v, Vec3& p) { p = lid(u * TAU, max(0.02, v), e[0]); }, same, Z.clone().multiplyScalar(e[1]), true);
  for (const double e : {0.34, 0.62, 0.86}) sweep(k.sink("willow"), filled(40, [&](int j) { return lid((double(j) / 40) * TAU, e, 0.11 + 0.02 * cos(j * PI)); }), g * 0.05, s, {.closed = true, .cols = 5});
  sweep(k.sink("rim"), circle(40, [&](double q) { return lid(q, 1.02, 0.05); }), g * 0.085, s, {.closed = true, .cols = 7});
  k.cord("strap", {lid(PI / 2, 0.55, 0.17), lid(PI / 2, 0.85, 0.17), lid(PI / 2, 1.1, 0.1), P(0, 1.56, 0.42), P(0, 1.52, 0.1)}, Girth(g * 0.04, g * 0.13), s, {.cols = 6, .caps = true, .up = Y});
  k.cord("rim", {P(-0.24, 1.58, 0.28), P(0.24, 1.58, 0.28)}, g * 0.065, s, {.cols = 7, .caps = true});
  // what is in it: a tail and a bit of back, sideways out under the lid
  const Curve body = curve({P(0.1, 0.55, 0.35), P(0.45, 0.85, 0.66), P(0.95, 1.02, 0.86), P(1.38, 1.1, 1.0)});
  sweep(k.sink("fish"), filled(12, [&](int i) { return body(double(i) / 11); }), [&](double f) { return Girth(g * lerp(0.26, 0.075, smoothstep(0.1, 0.95, f)), g * lerp(0.17, 0.05, smoothstep(0.1, 0.95, f))); }, s, {.cols = 10, .caps = true, .up = Z});
  for (const int d : {1, -1}) k.lock(body(0.96), Vec3().addScaledVector(X, 1).addScaledVector(Z, 0.3 + d * 0.85).addScaledVector(Y, 0.1), {.len = g * 0.62, .wide = g * 0.17, .thick = 0.28, .droop = 0.12 * d, .flat = Y, .skin = s, .sink = "fin", .belly = 0.55});
  // the straps: over the shoulder in front of the flipper, back under it; and one round the middle
  const double th = 0.0055, wide = 0.0135;
  List<Vec3> covered;
  k.sides([&](int e) {
    const List<V2> places{{13, 0.13}, {16, 0.19}, {32, 0.245}, {62, 0.268}, {98, 0.258}, {128, 0.2}, {139, 0.13}, {134, 0.06}, {118, 0.01}, {92, -0.015}, {60, -0.02}, {30, -0.012}};
    const Curve c = curve(mapped(places, [&](const V2& q) { return at(e * q[0], q[1], th * 0.9); }));
    List<Vec3> pts = filled(34, [&](int i) { return c(double(i) / 33); }), nor = mapped(pts, [&](const Vec3& p) { return k.flesh.normal(p); });
    for (int i = 0; i < 34; i++) {
      const Onto q = k.flesh.onto(pts[i], i > 21);
      if (q.p.distanceTo(pts[i]) < 0.03) pts[i] = q.p.clone().addScaledVector(q.n, th * 0.9), nor[i] = q.n;
    }
    band(k, "strap", pts, nor, wide, th, [&](const Vec3& p) { return p.y < pts[21].y ? k.trunkAt(p) : k.skinAt(p); });
    const Vec3 &p = pts[15], &n = nor[15], d = pts[16].clone().sub(pts[14]).normalize(), x = Vec3().crossVectors(d, n).normalize();
    const Skin on = k.skinAt(p);
    const auto q = [&](double u, double v) { return Vec3(p.clone().addScaledVector(x, u * wide * 1.35).addScaledVector(d, v * wide * 1.1).addScaledVector(n, th * 0.9)); };
    sweep(k.sink("brass"), {q(-1, -1), q(0, -1), q(1, -1), q(1, 0), q(1, 1), q(0, 1), q(-1, 1), q(-1, 0)}, 0.0034, on, {.closed = true, .cols = 6});
    k.cord("brass", {q(-1, 0), q(0.75, 0.05)}, 0.0026, on, {.cols = 5, .caps = true});
    covered.insert(covered.end(), pts.begin(), pts.end());
  });
  // (not those of the flipper that hangs over it)
  for (const double h : {0.0, 0.33, 0.66, 1.0}) for (int i = 0; i < 9; i++) covered.push_back(at(lerp(-38, 38, double(i) / 8), lerp(-0.03, 0.13, h), 0));
  tuckIn(k, [&](const Vec3& p, std::string_view part) {
    if (part == "flipper") return -1.0;
    double m = 1;
    for (const Vec3& q : covered) m = min(m, q.distanceToSquared(p));
    return 0.024 - sqrt(m);
  });
}

List<WearDef> wardrobe() {
  return {
    {.id = "penguin-bowtie", .label = "Bow tie and collar", .about = "A starched collar with its corners turned down and a bow that took three tries. The rest of the suit he was born in.", .slot = "neck",
     .channels = {{"collar", cloth_("#f8f5ec")}, {"tie", cloth_("#a8242f")}, {"dots", cloth_("#f6ead0")}, {"stud", metal("#d9b04a")}}, .build = bowtie},
    {.id = "penguin-tailcoat", .label = "Tailcoat", .about = "Midnight blue, a collar of silk, eight buttons and a split behind that a tail fits through. He was dressed for it anyway.", .slot = "body",
     .channels = {{"cloth", felt("#27314f")}, {"silk", cloth_("#12141f")}, {"brass", metal("#d8ad4c")}, {"cuff", cloth_("#f5f1e6")}}, .build = tailcoat},
    {.id = "penguin-beanie", .label = "Bobble hat", .about = "Knitted by someone who had wool left over, with a bobble that took the rest of it.", .slot = "head",
     .channels = {{"wool", knit("#2f6f8f")}, {"stripe", knit("#f0e6cf")}, {"bobble", {"fur", "#d9503f"}}}, .for_ = {"duck", "penguin"}, .build = beanie},
    {.id = "penguin-earmuffs", .label = "Earmuffs", .about = "Plush, on a spring. The colony has forty thousand members and they all talk at once.", .slot = "head",
     .channels = {{"plush", {"fur", "#e58aa0"}}, {"shell", {"plastic", "#f4efe4"}}, {"band", metal("#c9ccd4")}}, .build = earmuffs},
    {.id = "penguin-egg", .label = "Egg in its cosy", .about = "For fathers who have to be somewhere: a warm egg in a knitted cosy, tied to both ankles.", .slot = "feet",
     .channels = {{"egg", {"plastic", "#efe6cf"}}, {"wool", knit("#c9553f")}, {"stripe", knit("#f0e2c0")}, {"cord", straw("#8a6a45")}}, .build = eggInCosy},
    {.id = "penguin-creel", .label = "Fishing basket", .about = "Willow, with a lid that does not quite shut, because of the fish. Two straps over the shoulders and one round the middle.", .slot = "back",
     .channels = {{"willow", straw("#b98d52")}, {"rim", straw("#8a6235")}, {"strap", leather("#6b4126")}, {"brass", metal("#cfa650")}, {"fish", {"plastic", "#7fa3b5"}}, {"fin", {"plastic", "#5b8196"}}}, .build = creel},
  };
}

// ---- its colours -----------------------------------------------------------------------------------------------------------------------------------
/** Tiny feathers lying on each other like scales: seen on the dark of it, hardly on the white. */
void coatOf(Spot& p, double dark, bool young) {
  if (young || p.part == "head" || p.on == "lid") return void(p.tone(0.96 + 0.1 * cloud(p.x, p.y, p.z, 0.03, 4)));
  const V3 row = scallops(p, 0.026, 13);
  p.tone(1 - (0.05 + 0.17 * dark) * row[0]).tone(1 + (row[1] - 0.5) * (0.04 + 0.13 * dark));
}
void paintCoat(Spot& p, const RGBs& c, const Traits& t) {
  const Str& pat = t.pattern;
  const double hs = headOf(t);
  const BirdJoints& J = jointsOf(t);
  const double x = abs(p.x) / hs, y = (p.y - J.head[0]) / hs, z = (p.z - J.head[1]) / hs, ey = (J.eye[1] - J.head[0]) / hs, ez = (J.eye[2] - J.head[1]) / hs;
  const bool head = p.part == "head" || p.on == "lid", neck = p.part == "neck", king = pat == "king", big = pat == "emperor" || king, young = chick(t);
  const V2 on = onTrunk(p.x, p.y, p.z, t);
  const double v = on[0], a = on[1], wob = 5 * (noise(p.x, p.y, p.z, 0.05, 3) - 0.5);
  if (p.part == "flipper") {
    const double out = edge(p.nx * sign(p.x) + 0.25 * (noise(p.x, p.y, p.z, 0.03, 5) - 0.5), young ? -2 : -0.12, 0.22), tail = J.wing.elbow[1] - (young ? 1 : 0.043);
    p.set(c["lining"]).mix(c["flipper"], out);
    // a white hem on the trailing edge, a dark one inside at the leading edge and the tip
    if (!young) {
      p.mix(c["light"], 0.95 * out * (1 - edge(p.z, tail + (J.wing.tip[1] - J.wing.elbow[1]) * clamp((J.wing.elbow[0] - p.y) / 0.22, 0, 1), 0.006)) * (big ? 0 : 1));
      p.mix(c["flipper"], (1 - out) * max(edge(p.z, J.wing.elbow[1] + 0.034, 0.012), 1 - edge(p.y, J.wing.tip[0] + 0.045 + wob * 0.002, 0.012)));
    }
    return coatOf(p, out, young);
  }
  if (young && pat == "woolly") {
    p.set(c["belly"]).mix(c["back"], 0.75 * edge(a, 95 + wob * 3, 30));
    if (head) p.set(c["head"]).mix(c["dark"], 0.5 * edge(z, ez + 0.02, 0.03));
    return coatOf(p, 0.6, true);
  }
  if (young) {
    p.set(c["belly"]).mix(c["back"], 0.8 * edge(a, 82 + wob * 3, 40));
    if (head || (neck && p.s > 0.42)) {
      // a white mask on a black hood
      const double m = min(hypot((y - 0.018) / 0.05, (z - 0.04) / 0.056), hypot((y + 0.008) / 0.036, (z - 0.05) / 0.05));
      p.set(c["head"]).mix(c["light"], 1 - edge(m + (y > ey + 0.03 ? 0.2 : 0), 1, 0.08));
      if (neck) p.mix(c["back"], 1 - edge(p.s, 0.5 + 0.03 * sin(p.round * 0.09), 0.05));
    }
    return coatOf(p, 0.5, true);
  }
  // white in front, dark behind: the line between them runs in at the shoulders and out over the thighs
  const double side = lerp(lerp(104, 86, smoothstep(-0.28, -0.1, v)), 70, smoothstep(0.05, 0.27, v)) + wob * (big ? 0.5 : 1), dark = edge(a, side, 3);
  const bool thigh = p.part == "thigh";
  p.set(c["belly"]).mix(c["back"], thigh ? edge(a, 112, 8) : dark);
  if (big) {
    // a black line between the two, and the yellow of the breast from the neck down
    const double sun = smoothstep(king ? 0.1 : 0.06, 0.36, neck ? 0.36 : v), black = (1 - edge(abs(a - side), 5, 4)) * smoothstep(-0.3, -0.18, v);
    p.mix(c["breast"], (king ? 1 : 0.8) * sun * (1 - dark)).mix(c["dark"], 0.95 * black * (neck ? 0 : 1));
    if (neck || head) {
      const YZ j0 = J.neck[0];
      const double f = clamp((p.y - j0[0]) / (J.head[0] - j0[0]), -1, 1.4);
      // the hood comes to a point on the throat; behind it goes over into the back
      const double hood = head ? 1 : a < 90 ? edge(f, 0.62 - 0.46 * pow(clamp(1 - a / 48, 0, 1), 0.8), 0.03) : edge(f, 0.35, 0.5);
      if (neck) p.set(c["belly"]).mix(c["breast"], (king ? 1 : 0.85) * smoothstep(-0.6, 0.2, f)).mix(c["back"], edge(a, 98 + 10 * (1 - clamp(f, 0, 1)), 10));
      p.mix(c["head"], hood);
      // the patch behind the ear: open below on an emperor, a drop with a black edge on a king
      const double pz = z + 0.02 + (king ? 0.1 * max(0, -0.02 - y) : 0.0), d = hypot((y + 0.026) / (y > -0.026 ? 0.045 : king ? 0.062 : 0.09), pz / lerp(king ? 0.021 : 0.03, 0.036, smoothstep(0.02, -0.06, y)));
      if (x > 0.012) {
        p.mix(c["dark"], king ? 1 - edge(d, 1.22, 0.08) : 0);
        p.mix(c["patch"], 1 - edge(d, 1, king ? 0.08 : 0.3));
        if (!king) p.mix(c["breast"], 0.8 * (1 - edge(d, 1, 0.3)) * smoothstep(0.0, -0.09, y));
      }
    }
    return coatOf(p, dark, false);
  }
  const double hood = head ? 1 : neck ? edge(p.s, pat == "hooded" || pat == "bonnet" ? 0.24 + 0.1 * sin((a * PI) / 180) : 0.4 + 0.12 * cos((a * PI) / 180), 0.02) : 0;
  if (neck) p.set(c["belly"]).mix(c["back"], dark);
  if (pat == "blue") {
    // slate over white, the line between them through the eye
    if (head) p.set(c["belly"]).mix(c["head"], edge(y + 0.0025 * wob, ey - 0.012 + max(0, ez - z) * -0.5, 0.012));
    if (neck) p.set(c["belly"]).mix(c["head"], edge(a, 74 + 14 * (1 - p.s), 7));
    p.mix(c["dark"], 0.45 * edge(noise(p.x * 1.6, p.y * 0.5, p.z * 1.6, 0.012, 7), 0.66, 0.1) * (head ? edge(y, ey, 0.01) : dark));
    return coatOf(p, dark, false);
  }
  p.mix(c["head"], hood);
  if (pat == "hooded" && (head || neck)) {
    const double d = hypot(x - J.eye[0] / hs, y - ey, z - ez) * hs;
    p.mix(c["light"], 1 - edge(d, eyeOf(t) * 1.62, 0.003));
  }
  if (pat == "bonnet" && head) {
    // from over one eye to the other across the crown, wide at the eye, and a sprinkling behind it
    const double up = clamp((y - ey) / 0.045, 0, 1), d = abs(z - ez + 0.012 + 0.03 * up) - lerp(0.031, 0.019, up);
    p.mix(c["light"], (1 - edge(d, 0, 0.006)) * edge(y, ey - 0.004, 0.008));
    p.mix(c["light"], 0.8 * edge(1 - cells(p.x, p.y, p.z, 0.016, 3).d, 0.82, 0.08) * (y > ey - 0.01 && z < ez ? 1 : 0));
  }
  if (pat == "crested" && head) p.mix(c["skin"], 0.9 * (1 - edge(hypot((y - 0.004) / 0.027, (z - 0.092) / 0.03), 1, 0.12)));
  if (pat == "banded") {
    // white from the bill over the eye, round behind the cheek and down to the throat; bare pink round the bill
    if (head || neck) {
      const double d = hypot((y + 0.004) / 0.052, (z - 0.05) / 0.066), w = 0.1 + 0.05 * edge(-y, 0.02, 0.05);
      if (x > 0.006) p.mix(c["light"], (1 - edge(abs(d - 1), w, 0.05)) * (z < 0.085 ? 1 : 0));
      if (neck && a < 70 && p.s < 0.62) p.mix(c["belly"], 1 - hood);
      const double g = hypot((y - 0.012) / 0.026, (z - 0.092) / 0.036, x / 0.05);
      p.mix(c["skin"], 1 - edge(g + 0.3 * (noise(p.x, p.y, p.z, 0.014, 2) - 0.5), 1, 0.1));
    }
    // the horseshoe: across the breast and down both flanks
    if (!neck && !head && !thigh) {
      const double arch = 0.215 - 0.00001 * a * a, over = 1 - edge(abs(v - arch), 0.017, 0.006), down = (1 - edge(abs(a - (side - 17)), 5.5, 2.5)) * (v < arch && v > -0.24 ? 1 : 0);
      p.mix(c["dark"], max(a < side ? over : 0, down));
      p.mix(c["dark"], 0.9 * (a < side - 26 && v < 0.16 && v > -0.2 ? edge(1 - cells(p.x, p.y, p.z, 0.05, 8).d, 0.86, 0.05) : 0));
    }
  }
  coatOf(p, max(dark, hood), false);
}
void paint(Spot& p, const RGBs& c, const Traits& t) {
  if (p.part == "shank" || p.part == "toe") { scales(p, c["legs"], c["scale"], 0.016); p.on = "skin"; return; }
  if (const Barb* b = barb(p)) p.set(c["back"]).tone(b->kind == "tail" ? 0.78 : 0.9).tone(abs(b->u) < 0.06 ? 1.3 : 1 - 0.2 * edge(abs(b->u), 0.75, 0.15));
  else paintCoat(p, c, t);
}

// ---- its body --------------------------------------------------------------------------------------------------------------------------------------
Skel skeleton(const Traits& t) {
  const BirdJoints& j = jointsOf(t);
  const auto& w = j.wing;
  const auto to = [](const YZ& a, const YZ& b) { return (atan2(b[1] - a[1], -(b[0] - a[0])) * 180) / PI; };
  // (a flipper has nothing to unfold: stretched is as it hangs, and `raise` lifts all of it)
  return bird(j, {.bob = 0, .waddle = chick(t) ? 3.6 : 4, .legs = "behind", .neck = 0.4,
    .open = {.arm = to(w.shoulder, w.elbow), .fore = to(w.elbow, w.wrist), .hand = to(w.wrist, w.tip), .quills = w.lie.value_or(Five{0, 0, 0, 0, 0})},
    .beat = {.up = 50, .down = 46, .fold = 0, .rate = 2.4}, .droop = 7, .fan = 8});
}

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const Traits& t = k.traits;
  const double w = k.b("bulk"), deep = 0.35 + 0.65 * w, L = k.b("length"), hs = headOf(t), nk = 0.5 + 0.5 * w;
  const TrunkFrame T = trunk(k);
  const auto h = k.local("Head", hs);
  const bool young = chick(t);
  const auto& necks = k.skel.roles.neck;
  const V3 n0 = k.j(necks[0]), n1 = k.j(necks[1]), tr = k.j("Tail1"), chest = k.j("Chest");
  f.cell = 0.0135;
  List<TubeKey> barrel;
  for (const Five& e : young ? FLUFF : TRUNK) barrel.push_back({T(0, e[1], e[0] * L), {e[2] * w, e[4] * deep, e[3] * deep}});
  f.tube({.part = "trunk", .bones = {"Chest", "Body", "Hips"}, .keys = barrel, .k = 0.05});
  // the tail's root, a wedge
  f.tube({.part = "trunk", .bones = {"Hips"}, .keys = {{T(0, 0.04, -0.2 * L), {0.085 * w, 0.07, 0.06}}, {{0, tr[1] - 0.002, tr[2] + 0.01}, {0.042, 0.026}}}, .k = 0.04});
  List<Str> along{"Chest"};
  along.insert(along.end(), necks.begin(), necks.end());
  along.push_back("Head");
  const double thick = 0.063 * (young ? 1.25 : 1);
  f.tube({.part = "neck", .bones = along, .keys = {
    {{0, lerp(chest[1], n0[1], 0.45), lerp(chest[2], n0[2], 0.4)}, {0.112 * nk, 0.098 * nk}},
    {n0, {0.081 * nk, 0.077 * nk}},
    {n1, {thick, thick}},
    {h(0, 0.006, 0.006), {0.056 * hs, 0.06 * hs}},
  }, .k = 0.05});
  f.ball({.part = "head", .bone = "Head", .at = h(0, 0.034, 0.014), .r = {0.0555 * hs, 0.052 * hs, 0.069 * hs}, .k = 0.03 * hs, .turn = {6, 0, 0}});
  // it runs out to the bill, and has cheeks
  f.ball({.part = "head", .bone = "Head", .at = h(0, 0.02, 0.058), .r = {0.031 * hs, 0.028 * hs, 0.046 * hs}, .k = 0.03 * hs, .turn = {8, 0, 0}});
  f.both([&] { f.ball({.part = "head", .bone = "Head", .at = h(0.024, 0.012, 0.026), .r = {0.026 * hs, 0.027 * hs, 0.036 * hs}, .k = 0.022 * hs}); });
  const V3 e = k.j("LeftEye");
  const double r = eyeOf(t);
  if (!young) f.both([&] { f.ball({.part = "head", .bone = "Head", .at = {e[0] * 0.88, e[1] + r * 0.95, e[2] - r * 0.1}, .r = {r * 0.55, r * 0.42, r * 1.3}, .k = r * 0.9, .turn = {t.options["crest"] == "none" ? 4.0 : 16.0, 0, 0}}); });
  // the flippers: flat blades, thick at the leading edge, bent a little at the elbow
  const auto& wing = birdOf(k.skel).joints.wing;
  const Vec3 a = v3(k.j("LeftArm")), b = v3(k.j("LeftForearm")), c = v3(k.j("LeftHand")), d(wing.x[3], wing.tip[0], wing.tip[1]);
  const double fl = 0.4 + 0.6 * k.b("flippers"), fat = young ? 1.7 : 1;
  f.both([&] { f.limb("flipper", 0.03, [&] {
    f.tube({.part = "flipper", .bones = {"LeftArm", "LeftForearm", "LeftHand"}, .keys = {
      {{a.x - 0.012, a.y + 0.012, a.z}, {0.026 * fat, 0.044 * fl}},
      {{lerp(a.x, b.x, 0.5) + 0.004, lerp(a.y, b.y, 0.5), lerp(a.z, b.z, 0.5) - 0.004}, {0.0175 * fat, 0.049 * fl}},
      {{b.x, b.y, b.z - 0.006}, {0.0145 * fat, 0.056 * fl}},
      {{c.x, c.y, c.z - 0.008}, {0.0125 * fat, 0.052 * fl}},
      {{lerp(c.x, d.x, 0.6), lerp(c.y, d.y, 0.6), lerp(c.z, d.z, 0.6) - 0.01}, {0.0105 * fat, 0.041 * fl}},
      {{d.x, d.y, d.z - 0.014}, {0.0085 * fat, 0.021 * fl}},
    }, .k = 0.03, .side = {1, 0, 0.12}, .cap = 0.7});
  }); });
  legs(k, {.thigh = {0.066 * (0.5 + 0.5 * w), 0.07}, .drum = V2{0.04, 0.045}, .shank = 0.0245, .toe = 0.0152});
  f.finer('y', h(0, -0.03, 0)[1], h(0, 0.1, 0)[1], 1.4);
}

// ---- what only some have --------------------------------------------------------------------------------------------------------------------------
/** A rockhopper's: a yellow line over each eye that ends in long loose feathers out behind it, and black spikes on the crown. */
void brows(Kit& k, const Kit::Local& h, double hs) {
  const Skin s0 = k.on("Head");
  k.sides([&](int s) {
    for (int i = 0; i < 6; i++) {
      const double f = double(i) / 5;
      const Onto p = k.flesh.onto(h(s * lerp(0.03, 0.05, f), lerp(0.055, 0.068, f), lerp(0.085, 0.03, f)));
      k.lock(p.p, {s * 0.25, 0.22, -1}, {.len = 0.032 * hs, .wide = 0.0068 * hs, .thick = 0.7, .skin = s0, .sink = "crest"});
    }
    for (int i = 0; i < 9; i++) {
      const double f = double(i) / 8;
      const Onto p = k.flesh.onto(h(s * 0.052, 0.062 + 0.012 * sin(i * 2.1), 0.022 - 0.02 * f));
      k.lock(p.p, {s * (1.15 - 0.4 * f), 0.75 - 0.95 * f + 0.2 * sin(i * 3.3), -0.95 - 0.3 * f}, {.len = (0.078 + 0.034 * sin(i * 1.9)) * hs, .wide = 0.0062 * hs, .thick = 0.55, .droop = 0.42, .skin = s0, .points = 6, .sink = "crest"});
    }
  });
  for (int i = 0; i < 26; i++) {
    const double q = i * 2.399, r = 0.034 * sqrt((i + 0.5) / 26);
    const Onto p = k.flesh.onto(h(sin(q) * r * 1.2, 0.09, 0.006 + cos(q) * r));
    k.lock(p.p, {sin(q) * 0.5, 1, -0.55 + 0.25 * cos(q)}, {.len = (0.034 + 0.012 * sin(i * 1.7)) * hs, .wide = 0.0068 * hs, .thick = 0.7, .skin = s0});
  }
}
/** A macaroni's: orange plumes from the middle of the forehead, combed back over the eyes and drooping. */
void plumes(Kit& k, const Kit::Local& h, double hs) {
  const Skin s0 = k.on("Head");
  k.sides([&](int s) {
    for (int i = 0; i < 24; i++) {
      const double f = double(i) / 23;
      const int row = i % 3;
      const Onto p = k.flesh.onto(h(s * (0.006 + 0.034 * f), 0.075 + 0.004 * row, 0.07 - 0.034 * f));
      k.lock(p.p, {s * (0.35 + 0.65 * f), 0.5 - 0.3 * f + 0.1 * row, -1}, {.len = (0.105 + 0.034 * sin(i * 1.7)) * hs, .wide = 0.0084 * hs, .thick = 0.55, .droop = 0.4 + 0.2 * f, .curl = 0.06 * sin(i * 2.3), .skin = s0, .points = 6, .sink = "crest"});
    }
  });
}

void parts(Kit& k) {
  const Traits& t = k.traits;
  const double hs = headOf(t), r = eyeOf(t), L = k.b("length");
  const auto h = k.local("Head", hs);
  const bool young = chick(t), crested = t.pattern == "crested", plain = t.options["crest"] == "none";
  const Bill& b = madeOf(t).bill;
  const V3 e = k.j("LeftEye");
  const TrunkFrame T = trunk(k);
  const double low = T(0, 0, -0.24 * L)[1];
  k.eye({.at = e, .r = r, .dir = {1, 0.02, young ? 0.62 : 0.5}, .iris = young ? 0.98 : crested || t.pattern == "blue" ? 0.86 : 0.92, .pupil = young ? 0.82 : crested ? 0.46 : 0.56, .lid = young ? 6.0 : crested ? 22.0 : 12.0, .slant = plain ? 2.0 : 14.0, .rim = t.pattern == "hooded" ? 0.1 : 0.24, .glint = 0.28});
  beak(k, {.at = b.at, .len = b.len, .wide = b.wide, .high = b.high, .low = b.low, .full = b.full, .hook = b.hook, .bend = b.bend, .lower = 0.92, .tip = b.tip, .nostril = 0.3});
  // the coloured plate along the lower half of the bill
  k.sides([&](int s) {
    const auto w = [&](double f) { return b.wide * pow(max(0, 1 - pow(f, 1.7 / b.full)), b.full) * 0.86; };
    k.cord("stripe", mapped(List<double>{-0.12, 0.1, 0.38, 0.64}, [&](double f) { return Vec3(s * w(max(0, f)), b.at[1] - b.low * 0.42 * (1 - 0.4 * f) - b.len * b.bend * f * f, b.at[2] + b.len * f); }), Girth(b.wide * 0.13, b.low * 0.4), k.on("Jaw"), {.cols = 6});
  });
  if (young) {
    ShagOptions o{.len = 0.05, .wide = 0.0165, .thick = 0.6, .droop = 0.12, .gap = 0.03, .rise = 0.36, .way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.25, -1, n.z * 0.1); }, .vary = 0.8};
    k.shag([](const ShagAt& q) { return q.part == "trunk" || (q.part == "neck" && q.s < 0.86) ? 1 : q.part == "thigh" ? 0.8 : 0; }, o);
    o.len = 0.034, o.wide = 0.012, o.gap = 0.027;
    o.way = [](const Vec3&, const Vec3&) { return Vec3(0, -1, -0.25); };
    k.shag([](const ShagAt& q) { return q.part == "flipper" && q.s > 0.12 ? 0.9 : 0; }, o);
    o.len = 0.026, o.wide = 0.0105, o.gap = 0.022, o.rise = 0.26;
    o.way = [ear = h(0, 0.045, 0)[1]](const Vec3& p, const Vec3& n) { return Vec3(n.x * 0.2, p.y < ear ? -0.9 : 0.1, -0.7); };
    k.shag([&](const ShagAt& q) { return q.part == "head" && hypot(abs(q.x) - e[0], q.y - e[1], q.z - e[2]) > r * 1.7 && q.z < b.at[2] - 0.012 ? 1 : 0; }, o);
  } else {
    // so dense and so short that it only frays where it turns: round the feet, under the flippers, at the nape
    k.shag([=](const ShagAt& q) { return q.part == "trunk" || q.part == "thigh" ? (q.y < low ? 0.95 : 0.16) : q.part == "neck" ? 0.24 : 0; }, {.len = 0.03, .wide = 0.0085, .thick = 0.5, .droop = 0.1, .gap = 0.024, .rise = 0.2, .way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.2, -1, -0.12); }});
    const double back = birdOf(k.skel).joints.wing.elbow[1] - 0.03;
    k.shag([=](const ShagAt& q) { return q.part == "flipper" && q.s > 0.2 && q.z < back ? 0.7 : 0; }, {.len = 0.02, .wide = 0.007, .thick = 0.5, .droop = 0.1, .gap = 0.016, .rise = 0.05, .way = [](const Vec3&, const Vec3&) { return Vec3(0, -1, -0.5); }});
  }
  const double tl = 0.15 * k.b("tail");
  tailFan(k, {.n = young ? 7.0 : 11.0, .len = [=](double m) { return tl * (1 - 0.42 * m); }, .wide = 0.0125, .open = 13, .tent = 34, .tip = 0.18, .droop = -0.03, .coverts = 1, .root = 0.032});
  if (t.options["crest"] == "brows") brows(k, h, hs);
  if (t.options["crest"] == "plumes") plumes(k, h, hs);
  claws(k, 0.024, 0.0072);
  webs(k, 0.9, 0.007);
  places(k, young ? V2{0.034, 0.028} : V2{0.006, 0.004});
  const V3 mid = k.j("Body");
  k.anchor("water", {.bone = "Body", .at = {0, mid[1], mid[2] - 0.09}, .up = {0, 0, -1}, .ahead = {0, 1, 0}, .r = 0.17});
}

SpeciesDef penguin() {
  Rec<ChannelLook> channels = BIRD_CHANNELS();
  channels["stripe"] = {"leather", "stripe"};
  channels["crest"] = {"hair", "crest"};
  return {
    .id = "penguin",
    .label = "Penguin",
    .about = "A bird that gave up the air for the water and has never looked back: emperors, brush-tails, crested ones, and their woolly young.",
    .group = "cold",
    .plan = "bird",
    .scale = 1.1,
    .sliders = {
      {"bulk", {"Bulk", 0.7, 1.35}},
      {"length", {"Height", 0.8, 1.2}},
      {"neck", {"Neck", 0.6, 1.6}},
      {"head", {"Head", 0.75, 1.6}},
      {"bill", {"Bill", 0.6, 1.5}},
      {"flippers", {"Flippers", 0.7, 1.35}},
      {"legs", {"Legs", 0.75, 1.4}},
      {"feet", {"Feet", 0.75, 1.4}},
      {"tail", {"Tail", 0.5, 2}},
      {"stance", {"Stance", -26, 6, 0}},
    },
    .options = {
      {"age", {"Age", {"grown", "chick"}}},
      {"bill", {"Bill", {"slim", "stub", "stout", "hook"}}},
      {"crest", {"Crest", {"none", "brows", "plumes"}}},
    },
    .patterns = {"emperor", "king", "hooded", "bonnet", "crested", "blue", "banded", "mask", "woolly"},
    .shapedBy = {"pattern"},
    .colors = {{"back", "#4b5563"}, {"belly", "#f6f1e3"}, {"head", "#22242b"}, {"dark", "#1d1f25"}, {"breast", "#f3d57a"}, {"patch", "#f0a62c"}, {"flipper", "#3a4250"}, {"lining", "#f3eee2"}, {"skin", "#d88a90"}, {"light", "#fbf8ef"}, {"crest", "#f2c531"}, {"eyes", "#4a2d1c"}, {"beak", "#2b2a2f"}, {"beakTip", "#2b2a2f"}, {"stripe", "#e5794f"}, {"mouth", "#b5615e"}, {"tongue", "#d98a86"}, {"legs", "#37353a"}, {"scale", "#1f1d21"}, {"claws", "#17161a"}},
    .breeds = {
      {"emperor", {.label = "Emperor", .about = "The biggest and the calmest: he has stood through a winter with an egg on his feet.", .pattern = "emperor"}},
      {"king", {.label = "King", .about = "Slimmer than an emperor, louder in his colours, and aware of both.", .size = 0.84, .body = {{"bulk", 0.86}, {"neck", 1.2}, {"bill", 1.28}, {"flippers", 1.08}, {"head", 0.98}, {"length", 1.02}}, .pattern = "king", .colors = {{"back", "#7d8997"}, {"head", "#1e2026"}, {"breast", "#f5a93a"}, {"patch", "#f08418"}, {"flipper", "#6b7785"}, {"stripe", "#ee6f32"}}}},
      {"adelie", {.label = "Adelie", .about = "Black tie, white rings round the eyes, and a temper out of all proportion.", .size = 0.62, .body = {{"bulk", 0.98}, {"neck", 0.82}, {"head", 1.26}, {"tail", 1.65}, {"feet", 1.05}, {"flippers", 1.06}, {"bill", 0.9}}, .options = {{"bill", "stub"}}, .pattern = "hooded", .colors = {{"back", "#23262e"}, {"head", "#1c1e25"}, {"flipper", "#23262e"}, {"eyes", "#2a1d18"}, {"beak", "#3a2723"}, {"stripe", "#6d3a2c"}, {"legs", "#e3a79c"}, {"scale", "#b06a62"}}}},
      {"gentoo", {.label = "Bonnet penguin", .about = "A white band from eye to eye over the top of his head, an orange bill, and a broom for a tail.", .size = 0.7, .body = {{"neck", 1.02}, {"head", 1.12}, {"tail", 2}, {"bill", 1.02}, {"feet", 1.12}, {"bulk", 0.95}}, .options = {{"bill", "stub"}}, .pattern = "bonnet", .colors = {{"back", "#2f343d"}, {"head", "#25282f"}, {"flipper", "#2f343d"}, {"beak", "#e8662b"}, {"stripe", "#e8662b"}, {"eyes", "#4a2a18"}, {"legs", "#ef9440"}, {"scale", "#b8561d"}}}},
      {"rockhopper", {.label = "Rockhopper", .about = "Red eyes, yellow eyebrows and no patience. He goes up the cliff in jumps, feet together.", .size = 0.52, .body = {{"neck", 0.72}, {"head", 1.4}, {"tail", 1.3}, {"bulk", 1.02}, {"feet", 1.12}, {"legs", 1.08}, {"flippers", 1.05}}, .options = {{"bill", "stout"}, {"crest", "brows"}}, .pattern = "crested", .colors = {{"back", "#2b323d"}, {"head", "#1e222a"}, {"flipper", "#2b323d"}, {"eyes", "#d02a1e"}, {"beak", "#c2481f"}, {"stripe", "#d8622b"}, {"skin", "#e3a39a"}, {"legs", "#eda59b"}, {"scale", "#b0665f"}}}},
      {"macaroni", {.label = "Macaroni", .about = "His orange plumes meet over the bill, and he combs them with his foot.", .size = 0.66, .body = {{"neck", 0.84}, {"head", 1.28}, {"tail", 1.2}, {"bulk", 1.08}, {"bill", 1.15}}, .options = {{"bill", "stout"}, {"crest", "plumes"}}, .pattern = "crested", .colors = {{"back", "#262b35"}, {"head", "#17191f"}, {"flipper", "#262b35"}, {"crest", "#f29a1f"}, {"eyes", "#8f2f22"}, {"beak", "#a04a24"}, {"stripe", "#b95d2c"}, {"skin", "#e88f92"}, {"legs", "#e89b95"}, {"scale", "#a85f5b"}}}},
      {"little", {.label = "Little blue", .about = "Knee-high, slate blue, and home by dark with all the others.", .size = 0.34, .body = {{"neck", 0.62}, {"head", 1.42}, {"bulk", 0.97}, {"tail", 0.7}, {"stance", -14}, {"legs", 1.12}, {"feet", 1.05}, {"flippers", 1.1}, {"length", 0.94}}, .options = {{"bill", "hook"}}, .pattern = "blue", .colors = {{"back", "#4f7396"}, {"head", "#567a9c"}, {"flipper", "#4a6c8f"}, {"dark", "#34506d"}, {"eyes", "#9aa7ab"}, {"beak", "#2f3238"}, {"beakTip", "#24262b"}, {"stripe", "#4a4a4c"}, {"legs", "#ecd2c6"}, {"scale", "#b58b80"}}, .manner = {.tempo = 1.12}}},
      {"banded", {.label = "Banded", .about = "From an island where it is warm: pink about the bill, a black horseshoe on the breast, and usually in the shade.", .size = 0.54, .body = {{"neck", 0.86}, {"head", 1.2}, {"bulk", 0.9}, {"tail", 0.95}, {"bill", 1.12}, {"flippers", 1.08}}, .options = {{"bill", "hook"}}, .pattern = "banded", .colors = {{"back", "#33343a"}, {"head", "#26262b"}, {"flipper", "#33343a"}, {"eyes", "#5e2f22"}, {"beak", "#35333a"}, {"beakTip", "#22212a"}, {"stripe", "#c98f86"}, {"skin", "#e79a92"}, {"legs", "#4a4246"}, {"scale", "#2a2427"}}}},
      {"chick", {.label = "Emperor chick", .about = "Grey flannel with a white mask. He is cold, he is hungry, and he says so.", .size = 0.4, .body = {{"bulk", 1}, {"flippers", 0.8}, {"tail", 0.6}, {"bill", 0.82}, {"feet", 1.05}}, .options = {{"age", "chick"}, {"bill", "stub"}}, .pattern = "mask", .colors = {{"back", "#a9adb3"}, {"belly", "#d3d4d4"}, {"head", "#25262b"}, {"dark", "#25262b"}, {"flipper", "#9a9fa6"}, {"lining", "#c3c5c7"}, {"light", "#f7f5ef"}, {"eyes", "#1f1917"}, {"beak", "#26262a"}, {"stripe", "#3a3a40"}, {"legs", "#3d3c42"}}, .manner = {.tempo = 1.18}}},
      {"woolly", {.label = "King chick", .about = "A brown fur coat, too big for him, and bigger than his mother in it.", .size = 0.78, .body = {{"bulk", 1.18}, {"legs", 1.14}, {"flippers", 0.92}, {"head", 0.86}, {"tail", 0.6}, {"neck", 1.18}, {"bill", 1.12}, {"feet", 1}}, .options = {{"age", "chick"}, {"bill", "slim"}}, .pattern = "woolly", .colors = {{"back", "#76533a"}, {"belly", "#8a6445"}, {"head", "#6e4d36"}, {"dark", "#543826"}, {"flipper", "#6a4932"}, {"lining", "#7e5a3f"}, {"light", "#a67c58"}, {"eyes", "#1f1613"}, {"beak", "#2c2624"}, {"stripe", "#4a3b35"}, {"legs", "#3f3835"}}, .manner = {.tempo = 0.95}}},
    },
    .skeleton = skeleton,
    .flesh = flesh,
    .paint = paint,
    .fur = FurLook{.len = 0.021, .gap = 0.0062, .much = 0.34, .dark = 0.15, .light = 0.12},
    .parts = parts,
    .channels = channels,
    .manner = {.tail = 0, .graze = 60},
    .gaits = {
      {"walk", {.time = 1.0, .stride = 1.15, .down = 0.6, .lift = 0.26, .curl = 8, .tip = 8, .sway = 0.05}},
      {"trot", {.time = 0.62, .stride = 1.75, .lift = 0.3, .curl = 8, .tip = 10}},
      {"stalk", {.lift = 0.24, .curl = 8, .tip = 8}},
      {"bound", {.time = 0.62, .stride = 1.5, .lift = 0.3}},
    },
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_penguin() {
  // (what a duck wears on its feet and its neck a penguin wears too)
  bring_animals_species_duck();
  animals::registerSpecies(animals::penguin());
}
}  // namespace fx
