#include "motion.h"
#include <cstdio>
#include "../Flexoid.h"
#include "../core/math.h"
#include "clips.h"
#include "weight.h"

namespace fx::anim {

namespace {

constexpr double FPS = 30;
/** Frames either side over which speeding up is measured: a fifteenth of a second, so one frame's wobble of a thinned key does not count. */
constexpr int SPAN = 2;
constexpr double SOLE = 0.03;
constexpr double SLOW = 0.3;

/** A convex outline round points on the floor (x, z), anticlockwise. */
List<V2> hull(List<V2> p) {
  std::stable_sort(p.begin(), p.end());
  const auto cross = [](const V2& o, const V2& a, const V2& b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); };
  const auto half = [&](const List<V2>& list) {
    List<V2> h;
    for (const V2& q : list) {
      while (h.size() >= 2 && cross(h[h.size() - 2], h[h.size() - 1], q) <= 0) h.pop_back();
      h.push_back(q);
    }
    h.pop_back();
    return h;
  };
  List<V2> out = half(p);
  std::reverse(p.begin(), p.end());
  const List<V2> back = half(p);
  out.insert(out.end(), back.begin(), back.end());
  return out;
}

/** How far a point is outside a convex outline (0 inside). */
double outside(double x, double z, const List<V2>& h) {
  double far = -INF, near = INF;
  for (size_t i = 0; i < h.size(); i++) {
    const V2 &a = h[i], &b = h[(i + 1) % h.size()];
    const double ex = b[0] - a[0], ez = b[1] - a[1], len = either(hyp(ex, ez), 1);
    // anticlockwise: outside is to the right of each edge
    far = max(far, ((x - a[0]) * ez - (z - a[1]) * ex) / len);
    const double k = min(max(((x - a[0]) * ex + (z - a[1]) * ez) / (len * len), 0), 1);
    near = min(near, hyp(x - a[0] - k * ex, z - a[1] - k * ez));
  }
  return far <= 0 ? 0 : near;
}

/** The bones that are joints and turned by a clip (the shoulder's own are not: they are set from the upper arm, and where the arm points can turn faster than the arm does). */
const List<Bone>& turning() {
  static const List<Bone> all = [] {
    List<Bone> out;
    for (const Bone b : BONES()) {
      const Str& name = boneName(b);
      const auto has = [&](const char* word) { return name.find(word) != Str::npos; };
      constexpr const char* OTHERS[] = {"Thumb", "Index", "Middle", "Ring", "Little", "Gear", "Cape", "Root", "Grip", "Tail", "Skirt", "Coat", "Deltoid", "ArmTwist"};
      if (std::none_of(std::begin(OTHERS), std::end(OTHERS), has)) out.push_back(b);
    }
    return out;
  }();
  return all;
}

/** `toFixed`, for what is printed. */
Str fixed(double v, int places) {
  char out[64];
  std::snprintf(out, sizeof out, "%.*f", places, v);
  return out;
}

struct Foot { Vec3 ankle, toes; double sole; };
/** The body at one moment. */
struct Sample {
  Vec3 com;
  std::array<Foot, 2> feet;
  double low;
  List<Quat> q;
};

}  // namespace

const Named<Str>& HELD_UP() {
  static const Named<Str> all = {
    {"Sleep", "lies"}, {"Lie", "lies"}, {"AimProne", "lies"}, {"FireProne", "lies"}, {"Crawl", "on hands and knees"}, {"Swim", "in water"}, {"Tread", "in water"}, {"Hang", "hangs by the hands"}, {"Climb", "on a ladder"}, {"Mantle", "on a ledge"}, {"ClimbUp", "hands on what is climbed"}, {"Vault", "a hand on the thing vaulted"},
    {"DownFall", "ends on the ground"}, {"DownAim", "sits on the ground"}, {"DownFire", "sits on the ground"}, {"DownDrag", "sits on the ground"}, {"DownRise", "starts on the ground"}, {"ReviveTake", "pulled up off the ground"}, {"ReviveGive", "a knee down"},
    {"Fly", "flies"}, {"Float", "without weight"}, {"PushOff", "without weight"}, {"MagWalk", "held by its boots"}, {"JetHover", "hangs in a harness"}, {"JetDash", "hangs in a harness"}, {"Stasis", "held in a field"}, {"Levitate", "in the air"}, {"Lean", "against a wall"}, {"Push", "leans on what it pushes"}, {"Pull", "hangs back on what it pulls"}, {"Meditate", "sits"}, {"Roll", "over the ground"}, {"DodgeRoll", "over the ground"}, {"Slide", "on the ground"},
    {"Die", "ends lying"}, {"Knockdown", "ends lying"}, {"KnockdownFront", "ends lying"}, {"KnockdownSide", "ends lying"}, {"Slain", "ends lying"}, {"Fallen", "lies"}, {"FallenFront", "lies"}, {"FallenSide", "lies"}, {"Dragged", "held up by the collar"}, {"SitLap", "sits on a lap"}, {"OnArm", "sits on an arm"}, {"InArms", "lies in arms"}, {"BorneByTwo", "held up by two"}, {"GetUpSide", "starts lying"}, {"HelpUpGive", "both knees down"}, {"SkinReady", "ends on both knees"}, {"Skin", "both knees down"}, {"SkinEnd", "starts on both knees"}, {"MendReady", "ends on both knees"}, {"TendHold", "both knees down"}, {"StitchHold", "both knees down"}, {"GatherReady", "ends on a knee"}, {"GatherEnd", "starts on a knee"}, {"KneelArmedReady", "ends on a knee"}, {"KneelArmedHold", "a knee down"}, {"KneelArmedEnd", "starts on a knee"}, {"Fainted", "lies"}, {"FaintWalk", "ends lying"}, {"RiseWeak", "starts lying"}, {"LieStill", "lies"}, {"MendHold", "both knees down"}, {"MendEnd", "starts on both knees"}, {"Yield", "ends on both knees"}, {"YieldHold", "both knees down"}, {"YieldHard", "both knees down"}, {"YieldAfraid", "both knees down"}, {"YieldBound", "both knees down"}, {"YieldKept", "both knees down"}, {"YieldRise", "starts on both knees"}, {"StarvedEatDown", "ends on both knees"}, {"StarvedEat", "both knees down"}, {"StarvedEatUp", "starts on both knees"}, {"StarvedReturn", "both knees down"}, {"StarvedDazed", "both knees down"}, {"KneesUp", "starts on both knees"}, {"HandUpTake", "pulled up off the ground"}, {"HelpUpTake", "pulled up off the ground"}, {"HelpUpTakeFront", "pulled up off the ground"}, {"HelpUpTakeSide", "pulled up off the ground"}, {"GetUp", "starts lying"}, {"GetUpFront", "starts lying"}, {"DropProne", "ends lying"}, {"RiseProne", "starts lying"}, {"Kneel", "a knee down"}, {"KneelBoth", "both knees down"}, {"Hide", "a knee down"}, {"SitKnees", "sits"}, {"SitFloorCross", "sits"}, {"SetBeacon", "a knee down"}, {"CarriedBody", "over a shoulder"}, {"ClimbRope", "on a rope"}, {"Rappel", "on a rope"}, {"ZipLine", "hangs by the hands"}, {"Parachute", "hangs in a harness"}, {"Dive", "into water"}, {"Mount", "on a mount"}, {"Dismount", "on a mount"}, {"Faint", "ends lying"}, {"Wake", "starts lying"}, {"SearchBody", "both knees down"}, {"Kowtow", "both knees down"}, {"ScrubFloor", "both knees down"}, {"Drag", "hangs back on what it drags"}, {"Fall", "falls"}, {"SitDown", "onto a seat"}, {"StandUp", "off a seat"},
  };
  return all;
}

ClipMotion clipMotion(Flexoid& f, const Str& name) {
  const ClipInfo& info = CLIP_INFO().at(name);
  PlayOptions at;
  at.fade = 0;
  const auto action = f.play(name, at);
  const int n = static_cast<int>(round(info.duration * FPS));
  const double K = f.rig.K;
  const auto sample = [&](int i) {
    action->time = info.loop ? (((i % n) + n) % n) / FPS : min(max(i, 0) / FPS, info.duration - 1e-4);
    f.mixer.update(0);
    f.object->updateMatrixWorld(true);
    const auto place = [&](Bone b) { return f.bones[b]->getWorldPosition(); };
    Sample out;
    out.com = massCentre(place).multiplyScalar(1 / K);
    for (int s = 0; s < 2; s++) {
      const Vec3 ankle = place(s ? RightFoot : LeftFoot).multiplyScalar(1 / K), toes = place(s ? RightToes : LeftToes).multiplyScalar(1 / K);
      out.feet[s] = {ankle, toes, min(ankle.y - 0.085, toes.y - 0.03)};
    }
    out.low = INF;
    for (const Bone b : {LeftHand, RightHand, LeftLowerLeg, RightLowerLeg, Hips}) out.low = min(out.low, place(b).y / K);
    for (const Bone b : turning()) out.q.push_back(f.bones[b]->quaternion);
    return out;
  };
  List<Sample> raw;
  for (int i = 0; i < n + 1 + 2 * SPAN; i++) raw.push_back(sample(i - SPAN));
  double floor = 0;
  for (const Sample& r : raw) for (const Foot& ft : r.feet) floor = min(floor, ft.sole);
  ClipMotion out;
  // a gait is a fall caught at every step: its weight is not over its feet
  out.stands = !info.seat && !HELD_UP().has(name) && (info.speed.value_or(0) == 0 || info.travels);
  const double h = SPAN / FPS;
  auto& worst = out.worst;
  for (int i = 0; i <= n; i++) {
    const Sample &r = raw[i + SPAN], &a = raw[i], &b = raw[i + 2 * SPAN];
    const bool edge = !info.loop && (i < SPAN || i > n - SPAN);
    const Vec3 v = b.com.clone().sub(a.com).multiplyScalar(1 / (2 * h));
    const Vec3 acc = edge ? Vec3() : b.com.clone().add(a.com).addScaledVector(r.com, -2).multiplyScalar(1 / (h * h));
    const std::array<bool, 2> down = {r.feet[0].sole - floor < SOLE, r.feet[1].sole - floor < SOLE};
    double off = 0;
    // on its feet, nothing else near the ground, and nearly still: the weight is over what the feet cover
    if (out.stands && (info.speed.value_or(0) == 0 || i / FPS > *info.travels) && (down[0] || down[1]) && r.low > 0.2 && v.length() < SLOW) {
      List<V2> points;
      for (int s = 0; s < 2; s++) {
        if (!down[s]) continue;
        const Foot& ft = r.feet[s];
        const double dx = ft.toes.x - ft.ankle.x, dz = ft.toes.z - ft.ankle.z, len = either(hyp(dx, dz), 1);
        const double ux = dx / len, uz = dz / len;
        // heel to toe tips, the width of a sole
        for (const auto& [along, wide] : {V2{-0.07, 0.04}, V2{-0.07, -0.04}, V2{len + 0.08, 0.05}, V2{len + 0.08, -0.05}}) points.push_back({ft.ankle.x + ux * along + uz * wide, ft.ankle.z + uz * along - ux * wide});
      }
      off = outside(r.com.x, r.com.z, hull(points));
    }
    out.frames.push_back({i / FPS, r.com, v, acc, down, off});
    if (-acc.y > worst.fall) worst.fall = -acc.y;
    if (acc.y > worst.push) worst.push = acc.y;
    worst.side = max(worst.side, hyp(acc.x, acc.z));
    if (off > worst.off) worst.off = off, worst.offAt = i / FPS;
    if (i > 0) {
      const Sample& was = raw[i + SPAN - 1];
      for (size_t k = 0; k < turning().size(); k++) {
        const double turn = (2 * acos(min(1, abs(r.q[k].dot(was.q[k])))) * FPS * 180) / PI;
        if (turn > worst.turn) worst.turn = turn, worst.turnBone = turning()[k], worst.turnAt = i / FPS;
      }
    }
  }
  // the longest spell with no foot down, and how the weight falls through the middle of it
  const auto& frames = out.frames;
  for (int i = 0, from = -1; i <= n + 1; i++) {
    const bool up = i <= n && !frames[i].down[0] && !frames[i].down[1];
    if (up && from < 0) from = i;
    if (!up && from >= 0) {
      const double len = (i - from) / FPS;
      if (len > worst.air) {
        worst.air = len;
        const int first = from + 1, end = min(max(from + 2, i - 1), n + 1);
        double sum = 0;
        for (int m = first; m < end; m++) sum += frames[m].a.y;
        worst.airFall = -sum / (end - first);
      }
      from = -1;
    }
  }
  return out;
}

List<Str> weightFaults(Flexoid& f, const Str& name) {
  const ClipMotion motion = clipMotion(f, name);
  const auto& w = motion.worst;
  const auto g = [](double v) { return fixed(v / GRAVITY, 2) + " g"; };
  const ClipInfo& info = CLIP_INFO().at(name);
  const bool held = HELD_UP().has(name), water = name == "Swim" || name == "Tread" || name == "Fly" || info.seat;
  List<Str> out;
  if (w.fall > LIMITS.fall * GRAVITY) out.push_back("its weight drops at " + g(w.fall) + ": nothing falls faster than 1 g");
  if (!held && w.push > LIMITS.push * GRAVITY) out.push_back("its weight is pushed up at " + g(w.push) + ": legs manage about " + text(LIMITS.push) + " g");
  const double side = std::any_of(info.marks.begin(), info.marks.end(), [](const ClipMark& m) { return m.kind == "struck"; }) ? LIMITS.struck : LIMITS.side;
  if (w.side > side * GRAVITY) out.push_back("its weight is thrown sideways at " + g(w.side) + ": more than " + text(side) + " g");
  if (!water && !held && w.air >= 0.1 && w.airFall > LIMITS.air[1] * GRAVITY) out.push_back("in the air for " + fixed(w.air, 2) + " s it falls at " + g(w.airFall));
  if (!water && !held && w.air >= 0.25 && w.airFall < LIMITS.air[0] * GRAVITY) out.push_back("in the air for " + fixed(w.air, 2) + " s it falls at only " + g(w.airFall) + ": it hangs there");
  if (motion.stands && w.off > LIMITS.off) out.push_back("standing still at " + fixed(w.offAt, 2) + " s its weight is " + fixed(w.off * 100, 0) + " cm outside its feet");
  if (w.turn > LIMITS.turn) out.push_back(boneName(w.turnBone) + " turns at " + fixed(w.turn, 0) + " degrees a second at " + fixed(w.turnAt, 2) + " s");
  return out;
}

}  // namespace fx::anim
