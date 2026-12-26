#include "skirmish.h"

#include "../core/math.h"
#include "chores.h"
#include "combat.h"
#include "soldier.h"
#include "story.h"
#include "strikes.h"
#include "view.h"

namespace fx::anim {
namespace {

using blows::fights;
using blows::from;
using blows::next;
using view::fr;
using view::on;
using view::path;

constexpr auto S = SKIRMISHED;

// ---- the crossbow --------------------------------------------------------------------------------------------------------------

/** A tiller is held as a carbine is: the grip, the fore-end and the butt are where that has them. */
constexpr const char* BOW = "carbine";
/** What the string and the bolt do as it is shot. */
List<GunWork> loosed(double end) {
  return {
    {.prop = "crossbow", .part = "slack", .keys = {{0, 0}, {S.Shot, 0}, {S.Shot + 0.02, 1}, {end, 1}}},
    {.prop = "crossbow", .part = "bolt", .gone = {{S.Shot, end}}},
  };
}
/** The jolt of a shot, and how far the bow comes down afterwards for a look at where the bolt went. */
Curve jolt() { return curve({{0, 0}, {S.Shot, 0}, {S.Shot + 0.05, 1}, {S.Shot + 0.18, 0.3}, {S.Shot + 0.34, 0}}); }
Curve sinks() { return curve({{0, 0}, {0.24, 0}, {0.5, 1}, {0.62, 1}, {0.95, 0}}); }

// ---- the tall shield -----------------------------------------------------------------------------------------------------------

/** How a pavise stands (`props/pastimes.cpp`): where its grip is, its foot some centimetres in the ground and its top leant to whoever is behind it; and how high its top is then. */
Frame3 STANDS() { return fr({0, 0.564, 0.66}, {0, 0.174, 0.985}, {0, 1, 0}); }
constexpr double RIM = 1.09;
/** The crossbow over it: the tiller lies on the rim. */
Frame3 OVER_RIM(double k = 0, double b = 0) { return fr({-0.07, RIM - 0.018 + 0.012 * k + 0.0015 * b, 0.17 - 0.035 * k}, {0, 0.05 * k, 1}, {0.06, 1, 0}); }
/** Held off to its side by one hand while the other has the shield. */
Frame3 ASIDE() { return fr({-0.47, 0.66, 0.12}, {-0.6, -0.2, 0.78}, {0, 1, 0}); }
Frame3 OFF() { return fr({0.17, 0.86, 0.46}, {-0.5, 0.4, 0.75}, {0.2, 0.6, 0.75}); }

/** The body as it comes behind the shield: down on the back leg, that knee just off the ground, the chest turned to the stock. */
constexpr double DOWN = -0.4;
/** How much further down somebody tall goes, and how much less somebody small, to have the eyes over the rim (leg lengths); `k` 0..1 how far behind it they are. */
void stoop(Pose& p, double k) { p.hipsOffset.y -= k * clamp(1.4 * (p.size - 1), -0.32, 0.14); }

const Moved& PLANT() {
  static const Moved m = [] {
    Moved carried = from(LOW_BLADE);
    carried.blow.trunk = {{0, 2, 0, -2}};
    return next(carried, {
    .hips = {{0.14, 0.03, -0.04, -0.01, 1, 0}, {0.36, 0.01, -0.13, 0.12, 8, 8}, {0.57, 0.02, -0.35, 0.19, 19, -4}, {0.8, 0.03, -0.355, 0.18, 19, -8}, {1.12, 0.03, -0.32, -0.02, 9, 0}, {1.5, 0, DOWN, -0.13, 6, 0}},
    .trunk = {{0.16, -2, -4, -2}, {0.36, 6, 10, 0}, {0.57, 31, -8, 0}, {0.8, 32, -12, 0}, {1.14, 10, -18, 0}, {1.5, 8, -33, 0}},
    .steps = {{R, 0.12, 0.4, -0.12, 0.34, 10}, {R, 0.84, 1.18, -0.1, -0.42, 24}},
    .heels = {{0.8, 0, 0}, {1.2, 0, 52}, {1.5, 0, 58}},
    });
  }();
  return m;
}
Moved TAKEN_UP() {
  return next(PLANT(), {
    .hips = {{0.2, 0.04, -0.27, 0.0, 10, 0}, {0.43, 0.03, -0.355, 0.17, 19, -8}, {0.62, 0.02, -0.35, 0.17, 19, -4}, {0.84, 0.06, -0.13, 0.05, 6, 4}, {1.02, 0.09, -0.06, 0.03, 3, 1}, {1.2, 0.03, -0.045, 0.0, 2, 0}, {1.5, 0, -0.036, 0, 1, 0}},
    .trunk = {{0.22, 12, -14, 0}, {0.43, 32, -12, 0}, {0.62, 31, -8, 0}, {0.86, 2, 8, -2}, {1.2, 1, 0, -3}, {1.5, 2, 0, -2}},
    .steps = {{R, 0.06, 0.36, -0.12, 0.34, 10}, {R, 0.84, 1.08, -0.06, -0.02, 14}},
    .heels = {{0.08, 0, 58}, {0.3, 0, 0}, {1.5, 0, 0}},
  });
}
Frame3 TILLER(const Frame3& g) { return on(g, handOn(BOW, "fore")); }
/** Which way the board is turned on its arm (`CarryShield`), and before the breast on its way to the ground and out of it. */
Frame3 ARMED() { return fr({0, 0, 0}, ON_ARM.edge, ON_ARM.blade); }
Frame3 BEFORE() { return fr({0.1, 1.02, 0.5}, {0.2, 0.02, 1}, {0, 1, 0}); }

/** Which way a thing's +Y and +Z go. */
V3 upOf(const Frame3& f) { const Vec3 v = Vec3(0, 1, 0).applyQuaternion(f.q); return {v.x, v.y, v.z}; }
V3 fwdOf(const Frame3& f) { const Vec3 v = Vec3(0, 0, 1).applyQuaternion(f.q); return {v.x, v.y, v.z}; }
/** Both hands with their things, in the world: `board` the left one's way, with the shield and then the tiller; `bow` the right one's; `own` how far each is still as its arm has it when it carries a shield. */
void manned(Pose& p, const Frame3& board, const Frame3& bow, const PerHand<double>& own, double k) {
  const double K = p.size;
  strikes(p, L, ON_ARM);
  p.reachOver(L, {.at = at(L, {board.p.x, board.p.y, board.p.z}, K), .space = "world", .point = "grip", .elbow = mix3({0.6, -0.9, -0.2}, {0.5, -1, 0}, k), .roll = 60 * k, .mix = 1 - own.L});
  p.grip(L, {.up = upOf(board), .fwd = fwdOf(board), .mix = 1 - k});
  p.reachOver(R, {.at = at(R, {bow.p.x, bow.p.y, bow.p.z}, K), .space = "world", .point = "grip", .elbow = V3{0.9, -0.8, -0.3}, .mix = 1 - own.R});
  p.grip(R, {.up = upOf(bow), .fwd = fwdOf(bow), .lead = "fwd", .mix = 1 - own.R});
  p.fingers(R, 0.9, 0.3);
}
/** The head goes to the stock with the bow, `k` 0..1. */
void cheek(Pose& p, double k, double low, double j = 0) { p.head(lerp(lerp(-2, -16, low), -4 + 2 * j, k), lerp(0, 32, k), -7 * k); }

PoseFn planted() {
  const auto board = path({{0, ARMED()}, {0.32, BEFORE()}, {S.Plant.in, STANDS()}, {S.Plant.stands, STANDS()}, {1.02, OFF()}, {1.4, TILLER(OVER_RIM())}, {1.5, TILLER(OVER_RIM())}});
  const auto bow = path({{0, ASIDE()}, {0.9, ASIDE()}, {1.4, OVER_RIM()}, {1.5, OVER_RIM()}});
  return fights(PLANT(), [=](Pose& p, const Struck&, double t) {
    const double k = smoothstep(1, 1.4, t);
    stoop(p, k), cheek(p, k, smoothstep(0.1, 0.5, t)), manned(p, board(t), bow(t), {.L = 1 - smoothstep(0, 0.3, t), .R = 1 - smoothstep(0.05, 0.4, t)}, k);
    p.fingers(L, lerp(lerp(1, 0.4, smoothstep(S.Plant.stands, S.Plant.stands + 0.1, t)), 0.72, k));
  });
}
PoseFn takenUp() {
  const auto board = path({{0, TILLER(OVER_RIM())}, {0.2, OFF()}, {S.TakeUp.on, STANDS()}, {S.TakeUp.out, STANDS()}, {0.92, BEFORE()}, {1.4, ARMED()}, {1.5, ARMED()}});
  const auto bow = path({{0, OVER_RIM()}, {0.4, ASIDE()}, {1.5, ASIDE()}});
  return fights(TAKEN_UP(), [=](Pose& p, const Struck&, double t) {
    const double k = 1 - smoothstep(0, 0.3, t);
    stoop(p, k), cheek(p, k, 1 - smoothstep(0.62, 1.1, t)), manned(p, board(t), bow(t), {.L = smoothstep(0.92, 1.4, t), .R = smoothstep(0.95, 1.4, t)}, k);
    p.fingers(L, lerp(lerp(0.4, 1, smoothstep(S.TakeUp.on - 0.12, S.TakeUp.on, t)), 0.72, k));
  });
}
template <class Kick> PoseFn behindIt(const Kick& kick) {
  return [=, down = fights(PLANT(), [](Pose&, const Struck&, double) {})](Pose& p, double t, double u) {
    const double k = kick(t), b = sin(u * TAU * 2);
    down(p, 1.5, 1), stoop(p, 1);
    p.spine(8 - 3 * k + 0.4 * b, -33 - 2 * k, 0);
    cheek(p, 1, 1, k);
    const Frame3 g = OVER_RIM(k, b);
    view::hand(p, R, g, {0.9, -0.8, -0.3}, 0, "world");
    view::hand(p, L, TILLER(g), {0.5, -1, 0}, 60, "world");
    p.fingers(R, 0.9, 0.46).fingers(L, 0.72);
  };
}

// ---- the sling and the flask --------------------------------------------------------------------------------------------------

/** Once round over the head and away. */
const ClipWhirl& QUICK_WHIRL() {
  static const ClipWhirl w{.cord = "strings", .from = 0.16, .to = S.Sling, .turns = {1.2, 2.7, 0.5}, .round = "over", .leaves = -12};
  return w;
}

/** A flask by its neck, low at the side: what a throw comes out of. */
constexpr Struck LOW_FLASK{.fist = {-0.3, -0.36, 0.14}, .blade = {0.12, 0.86, 0.5}, .edge = {0.2, -0.5, 0.84}, .elbow = {-0.5, -0.8, -1}};
/** Thrown high over whoever is before one: the chest is wound up and comes round, and the arm after it, for the legs may be running. (The other arm points the way, and is pulled in as the throw comes through.) */
Moved LOBBED() {
  return next(from(LOW_FLASK), {
    .hips = {{0.2, -0.02, -0.045, -0.04, -1, -14}, {0.42, 0.01, -0.08, 0.13, 6, 10}, {0.56, 0.01, -0.1, 0.17, 8, 16}, {0.76, 0.0, -0.08, 0.13, 6, 10}, {1.1, 0, -0.036, 0, 1, 0}},
    .trunk = {{0.24, -9, -34, 5}, {0.43, 8, 20, -3}, {0.56, 16, 32, -5}, {0.74, 12, 24, -4}, {1.1, 2, 0, 1}},
    .arm = {
      {0.13, {-0.42, -0.04, 0.04}, {0.1, 0.98, 0.1}, {0.1, -0.1, 0.98}, V3{-1, -0.5, -0.4}},
      {0.25, {-0.32, 0.25, -0.12}, {0.2, 0.62, -0.76}, {0.05, 0.76, 0.64}, V3{-1, -0.1, 0}},
      {0.35, {-0.27, 0.38, 0.04}, {0.12, 0.8, -0.58}, {0.05, 0.58, 0.81}, V3{-1, -0.1, 0.2}},
      {S.Lob, {-0.12, 0.44, 0.48}, {0.05, 0.98, 0.2}, {0.05, -0.2, 0.98}, V3{-0.9, -0.4, 0.1}},
      {0.5, {-0.02, 0.3, 0.64}, {0.12, 0.82, 0.56}, {0.1, -0.56, 0.82}, V3{-0.8, -0.6, 0.1}},
      {0.6, {0.08, 0.0, 0.6}, {0.24, 0.45, 0.86}, {0.2, -0.88, 0.42}, V3{-0.7, -0.8, 0}},
      {0.74, {0.08, -0.2, 0.42}, {0.4, 0.2, 0.9}, {0.1, -0.97, 0.2}},
      {1.1, LOW_FLASK.fist, LOW_FLASK.blade, LOW_FLASK.edge, LOW_FLASK.elbow},
    },
    .free = {{0.24, -34, 62, 30, 0, 4}, {0.46, -54, -14, 66, -10, 2}, {0.62, -56, -30, 58, -10, 0}, {1.1, -68, -5, 26, -8, 0}},
    .steps = {{L, 0.18, 0.41, 0.07, 0.36, 8}, {L, 0.72, 0.95, 0.06, 0.02, 18}},
    .heels = {{0.18, 0, 4}, {0.44, 0, 30}, {0.72, 0, 22}, {0.92, 0, 0}},
  });
}

/** Where the snare is set: its peg in the ground and its loop upright beside it. */
constexpr V3 SET{-0.06, 0.052, 0.44};

}  // namespace

const Named<ClipDef>& SKIRMISH() {
  static const Named<ClipDef> defs = [] {
    Named<ClipDef> d;
    d["BraceShield"] = {.label = "Brace behind a shield", .group = "Fight", .duration = 1.3, .loop = false,
      .fn = [] {
        // from the guard: down behind the board and into it, the rear foot dug in; the blow drives it to the chest and the hips
        // back over that leg, the knees give under the weight and the heel comes down; then the legs push it all out again
        constexpr double H = S.Brace.hit;
        const Curve set = curve({{0, 0}, {0.22, 1}, {H, 1}, {0.62, 0.8}, {1.3, 0}});
        const Curve push = curve({{0, 0}, {H - 0.01, 0}, {H + 0.15, 1}, {H + 0.22, 1.03}, {0.7, 0.72}, {1.02, 0.1}, {1.3, 0}});
        const Curve board = curve({{0, 0}, {H - 0.02, 0}, {H + 0.06, 1}, {0.54, 0.86}, {0.95, 0.1}, {1.3, 0}});
        return [=](Pose& p, double t) {
          const double s = clamp(set(t), 0, 1), d = push(t), b = board(t);
          guard(p, 0, 0);
          shielded(p, 0, {.L = {0, 0.05 * s, 0.02 * s - 0.13 * b}, .R = {0, 0.03 * s, -0.04 * s}});
          p.hips(0, -0.1 - 0.075 * s - 0.125 * d, 0.045 * s - 0.17 * d, 6 + 8 * s - 3 * d, -28 - 4 * d, 0);
          p.spine(10 + 7 * s + 8 * d, -10 - 3 * d, 3 * d);
          p.head(4 + 5 * s + 5 * d, 34 + 5 * d, -3 * d);
          // the rear foot takes it, the toes of the front one come up
          p.foot(L, {.x = 0.04, .z = 0.22, .pitch = -9 * pulse(t, H + 0.02, H + 0.12, 0.6, 0.86), .yaw = 0});
          p.foot(R, {.x = -0.06, .z = -0.24, .pitch = clamp(16 + 10 * s - 27 * d, 0, 30), .yaw = 50});
        };
      }()};

    d["AimCrossbow"] = {.label = "Aim a crossbow", .group = "Ranged", .duration = 3, .loop = true, .sized = true,
      .fn = [](Pose& p, double, double u) { soldier::ready(p), soldier::aim(p, 0, sin(u * TAU * 2), BOW); }, .body = 0};
    d["ShootCrossbow"] = {.label = "Shoot a crossbow", .group = "Ranged", .duration = 1, .loop = false, .sized = true, .works = loosed(1),
      .fn = [kick = jolt(), down = sinks()](Pose& p, double t) { soldier::ready(p, kick(t)), soldier::aim(p, kick(t), 0, BOW, down(t)); }, .body = 0};
    // from its arm before the breast, and down with the weight behind it; a hand sweeps its stay out; then back behind it and down, the bow over the rim
    d["PlantShield"] = {.label = "Plant a tall shield", .group = "Fight", .duration = 1.5, .loop = false, .sized = true,
      .works = {{.prop = "pavise", .part = "stay", .keys = {{0, 0}, {S.Plant.in + 0.02, 0}, {S.Plant.stands - 0.04, 1}, {1.5, 1}}}}, .fn = planted(), .body = 0};
    d["AimBehind"] = {.label = "Aim over a tall shield", .group = "Ranged", .duration = 3, .loop = true, .sized = true,
      .works = {{.prop = "pavise", .part = "stay", .keys = {{0, 1}, {3, 1}}}}, .fn = behindIt([](double) { return 0.0; }), .body = 0};
    List<GunWork> shot = loosed(0.8);
    shot.push_back({.prop = "pavise", .part = "stay", .keys = {{0, 1}, {0.8, 1}}});
    d["ShootBehind"] = {.label = "Shoot over a tall shield", .group = "Ranged", .duration = 0.8, .loop = false, .sized = true, .works = shot, .fn = behindIt(jolt()), .body = 0};
    d["TakeUpShield"] = {.label = "Take up a tall shield", .group = "Fight", .duration = 1.5, .loop = false, .sized = true,
      .works = {{.prop = "pavise", .part = "stay", .keys = {{0, 1}, {S.TakeUp.on + 0.02, 1}, {S.TakeUp.out - 0.02, 0}, {1.5, 0}}}}, .fn = takenUp(), .body = 0};

    d["SlingQuick"] = {.label = "Sling a stone, quickly", .group = "Ranged", .duration = 1.3, .loop = false, .whirl = QUICK_WHIRL(),
      .fn = [] {
        // once round over the head on a step, and the arm goes through at the mark
        constexpr double REL = S.Sling;
        const Curve up = curve({{0, 0}, {0.32, 1}, {REL + 0.06, 1}, {REL + 0.3, 0.2}, {1.3, 0}}), mark = curve({{0, 0}, {0.26, 1}, {REL - 0.2, 1}, {REL + 0.08, 0.1}, {1.3, 0}});
        const Curve go = curve({{0, 0}, {REL - 0.36, -0.7}, {REL - 0.24, -0.5}, {REL + 0.04, 1}, {REL + 0.16, 0.95}, {1.3, 0}});
        return [=](Pose& p, double t) {
          const double k = clamp(up(t), 0, 1), m = clamp(mark(t), 0, 1), g = go(t), f = clamp(g, 0, 1), b = clamp(-g, 0, 1), done = smoothstep(REL + 0.12, 1.28, t);
          const double turn = whirlTurn(QUICK_WHIRL(), min(t, REL)) + 0.9, r = 0.1 * k * (1 - smoothstep(REL - 0.02, REL + 0.08, t));
          stand(p);
          p.hips(0.012 * cos(turn) * k, -0.036 - 0.06 * f, 0.14 * f - 0.05 * b, 2 + 5 * f, lerp(-26 * m, 16, f) * (1 - done), 0);
          p.spine(2 + 8 * f - 4 * b, lerp(-22 * m, 28, f) * (1 - done), 1.5 * sin(turn) * k);
          p.head(-6 * m, lerp(44 * m, -36, f) * (1 - done), 0);
          const V3 ring = {-0.2 - r * cos(turn), 1.84 + 0.02 * sin(turn), 0.06 + r * sin(turn)}, low = {-0.33, 0.86, 0.1}, out = {-0.02, 1.42, 0.6};
          const double thru = smoothstep(REL - 0.05, REL + 0.12, t) * (1 - done);
          p.arm(R, rest({.shrug = 9 * k}));
          p.reach(R, {.at = at(R, mix3(mix3(low, ring, k), out, thru), p.size), .space = "world", .point = "grip", .elbow = {lerp(0.7, 0.9, k), lerp(-1, -0.4, k), lerp(-0.4, -0.1, k)}});
          // the thumb's side leans out the way the stone is
          p.grip(R, {.up = unit(mix3({-0.1, -0.35, 1}, {-0.4 * cos(turn - 0.9) * (1 - thru), lerp(0.8, 0.35, thru), 0.3 * sin(turn - 0.9) + 0.1 + thru}, k)), .fwd = unit({0.2, -0.3, 1}), .mix = 0.75});
          p.arm(L, mixArm(REST, {.raise = 2, .fwd = 74, .twist = 0, .elbow = 12}, m));
          p.fingers(L, lerp(0.45, 0.2, m)).fingers(R, lerp(1, 0.7, thru));
          const double step = smoothstep(REL - 0.26, REL - 0.02, t) * (1 - smoothstep(1.0, 1.22, t));
          p.foot(L, {.x = 0.08, .y = hopOver((t - REL + 0.26) / 0.24, 0.055) + hopOver((t - 1.0) / 0.22, 0.045), .z = 0.04 + 0.32 * step, .yaw = 14});
          p.foot(R, {.x = -0.09, .z = -0.08, .pitch = 32 * f, .yaw = 30});
        };
      }()};
    d["Lob"] = {.label = "Throw a flask", .group = "Fight", .duration = 1.1, .loop = false,
      .fn = fights(LOBBED(), [](Pose& p, const Struck& b, double t) { strikes(p, R, b), p.fingers(R, lerp(lerp(1, 0.1, smoothstep(S.Lob - 0.02, S.Lob + 0.03, t)), 0.6, smoothstep(0.7, 1.1, t))); })};

    d["SetSnare"] = {.label = "Set a snare quickly", .group = "Work", .duration = 1.6, .loop = false, .sized = true,
      .fn = [] {
        // down over the front leg, its peg pressed into the ground with one hand while the other opens the loop, a look, and up
        const Curve low = curve({{0, 0}, {0.58, 1}, {S.Snare + 0.02, 1}, {1.5, 0}, {1.6, 0}}), step = curve({{0, 0}, {0.06, 0}, {0.34, 1}, {1.12, 1}, {1.42, 0}, {1.6, 0}});
        return [=](Pose& p, double t) {
          stand(p);
          const double K = p.size, k = clamp(low(t), 0, 1), s = clamp(step(t), 0, 1), r = pulse(t, 0.14, 0.56, S.Snare + 0.02, 1.34), l = pulse(t, 0.3, S.Loop[0], S.Loop[1], 1.24), press = pulse(t, 0.58, 0.68, 0.74, 0.86);
          p.hips(lerp(0, -0.03, pulse(t, 0, 0.1, 0.3, 0.5) + pulse(t, 0.98, 1.14, 1.36, 1.54)), -0.036 - 0.5 * k - 0.015 * press, 0.01 * k, 2 + 37 * k, 0, 0);
          p.spine(2 + 48 * k + 4 * press, 4 * l + 6 * r, 0);
          p.head(2 - 14 * k, 2 * k, 0);
          p.arm(R, rest({.elbow = 34, .shrug = 3 * k})).arm(L, rest({.shrug = 3 * k}));
          p.reachOver(R, {.at = at(R, {SET[0], SET[1] + 0.1 * (1 - smoothstep(0.44, 0.7, t)) + 0.14 * smoothstep(S.Snare, S.Snare + 0.4, t), SET[2]}, K), .space = "world", .point = "grip", .elbow = V3{0.9, 0, -0.5}, .mix = r});
          p.grip(R, {.up = {0, 1, 0}, .fwd = {0, 0, 1}, .mix = pulse(t, 0.1, 0.44, S.Snare + 0.04, 1.3)});
          p.reachOver(L, {.at = at(L, {SET[0] + 0.05, SET[1] + 0.05 + 0.1 * smoothstep(S.Snare - 0.08, S.Snare + 0.3, t), SET[2] + 0.06}, K), .space = "world", .point = "pinch", .elbow = V3{0.9, 0, -0.5}, .roll = -20.0, .mix = l});
          p.fingers(R, lerp(0.35, 0.15, smoothstep(S.Snare - 0.04, S.Snare + 0.06, t))).fingers(L, lerp(0.4, 0.6, l));
          p.foot(L, {.x = 0.09, .y = hopOver((t - 0.06) / 0.28, 0.05) + hopOver((t - 1.12) / 0.3, 0.05), .z = 0.02 + 0.24 * s, .yaw = 12});
          p.foot(R, {.x = -0.09, .z = -0.08, .pitch = 52 * k, .yaw = 18});
        };
      }()};
    return d;
  }();
  return defs;
}

const Named<List<ClipMark>>& SKIRMISH_MARKS() {
  static const Named<List<ClipMark>> all{
    {"BraceShield", {{S.Brace.hit, "struck", LeftLowerArm}}},
    {"ShootCrossbow", {{S.Shot, "launch", RightHand}}},
    {"ShootBehind", {{S.Shot, "launch", RightHand}}},
    {"PlantShield", {{0.4, "step", RightFoot}, {S.Plant.stands, "release", LeftHand}, {1.18, "step", RightFoot}}},
    {"TakeUpShield", {{0.36, "step", RightFoot}, {S.TakeUp.on, "reach", LeftHand}, {1.08, "step", RightFoot}}},
    {"SlingQuick", {{S.Sling - 0.02, "step", LeftFoot}, {S.Sling, "launch", RightHand}, {1.22, "step", LeftFoot}}},
    {"Lob", {{0.41, "step", LeftFoot}, {S.Lob, "launch", RightHand}, {0.95, "step", LeftFoot}}},
    {"SetSnare", {{0.34, "step", LeftFoot}, {S.Loop[0], "reach", LeftHand}, {S.Loop[1], "release", LeftHand}, {S.Snare, "release", RightHand}, {1.42, "step", LeftFoot}}},
  };
  return all;
}

const Named<List<ClipPlace>>& SKIRMISH_PLACES() {
  static const Named<List<ClipPlace>> all = [] {
    const ClipPlace stood{.thing = "ground: a tall shield stands here by itself, by its grip: its foot in the ground, its top leant to whoever is behind it", .at = {0, 0.564, 0.66}, .prop = "pavise", .up = V3{0, 0.985, -0.174}, .fwd = V3{0, 0.174, 0.985}};
    return Named<List<ClipPlace>>{
      {"PlantShield", {stood}}, {"AimBehind", {stood}}, {"ShootBehind", {stood}}, {"TakeUpShield", {stood}},
      {"SlingQuick", {{.thing = "the mark: any way ahead, this is ten metres off", .at = {0, 1.4, 10}, .end = "strings", .from = S.Sling, .lets = true}}},
      {"SetSnare", {{.thing = "ground: the snare is set here, its peg in the ground, its loop upright beside it", .at = SET, .prop = "snare", .up = V3{0, 1, 0}, .fwd = V3{0, 0, 1}}}},
    };
  }();
  return all;
}

}  // namespace fx::anim
