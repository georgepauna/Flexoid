#include "aid.h"

#include "../core/math.h"

namespace fx::anim {

namespace {

/** A gait slower than this (its own speed, m/s) sets the aid's foot down with each stride; a faster one carries it. */
constexpr double PLANTS = 2;
/** How near its place in `Idle` the wrist stays in a clip that leaves that arm hanging (metres): there an aid held by a handle is kept standing on its spot. */
constexpr double REST = 0.13;
/** How far from where it is in `Idle` the chest may go in a clip that acts with the other hand, for an aid held by a handle to be kept standing all the same (metres). */
constexpr double STAYS = 0.12;
/** A gait that goes this much lower than `Idle` stands (a sneak) has no room for the aid under the hand, and carries it too. */
constexpr double CROUCH = 0.1;
/** How far over its own place the fist on a staff may be before the staff leans instead (metres): a forearm that rises steeper has no wrist left to hold a shaft upright. */
constexpr double STAFF_UP = 0.14;
constexpr Vec3 UP(0, 1, 0);

/** The arm that has the aid, on the body it is on and in the pose that is written. */
struct AidArm {
  Aid aid;
  AidBake b;
  double K;
  /** Which way out is on its side, and how long the aid is from the wrist to its foot. */
  double s, reach;
  /** The wrist's place at home, from the chest joint and square to the world, and the aid's foot on the floor there. */
  Vec3 home, foot;

  bool staff() const { return aid.how == Aid::staff; }
  /** A place in the scene from the aid's own side, and back. */
  Vec3 own(Vec3 v) const { return v.setX(v.x * s); }
  Vec3 chestOf(const Frame& f) const { return f.chestP.clone().multiplyScalar(1 / K); }
  Vec3 tipOf(const Placed& h) const { return Vec3(aid.tip[0] * s, aid.tip[1], aid.tip[2]).applyQuaternion(h.q).add(h.at); }

  void closed() const { b.pose.fingers(aid.hand, GRIP_CURL, {}, GRIP_THUMB).hand(aid.hand, smoothstep(0.3, 0.7, GRIP_CURL)); }
  void send(const Reach& r) const {
    closed();
    b.pose.over[aid.hand].clear();
    b.pose.reach(aid.hand, r);
  }
  void hold(const Vec3& at, const Vec3& spot, bool rel = false) const {
    Reach r{.at = at.toArray(), .space = Space::body, .plant = Reach::Plant{.tip = aid.tip, .at = spot.toArray(), .fwd = aid.fwd, .rel = rel}};
    if (staff()) r.elbow = {0.45, -1, -0.2};
    send(r);
  }
};

/** Carried: the hand up from home, going with the other leg; the foot trails behind, clear of the ground. */
Fn<void(int)> carried(const AidArm& arm, int N, double up) {
  const double lean = (arm.staff() ? 52 : 36) * DEG;
  return [=](int i) {
    const auto& [aid, b, K, s, len, home, foot] = arm;
    // (as far back as keeps its foot off the ground, however low the body goes)
    const double a = max(lean, acos(clamp((arm.chestOf(b.solve()).y + home.y + up - 0.14) / len, 0, 1)));
    b.write(i);
    arm.hold({home.x, home.y + up, home.z + 0.04 * sin(TAU * (double(i) / N + (aid.foot == L ? 0.25 : 0.75)))}, {0, -len * cos(a), -len * sin(a)}, true);
  };
}

/** Where the aid's foot is in each frame of the cycle with a layer laid on. */
List<Vec3> feet(const AidArm& arm, int N, const Fn<void(int)>& lay) {
  List<Vec3> out;
  for (int i = 0; i < N; i++) {
    arm.b.write(i);
    lay(i);
    out.push_back(arm.own(arm.tipOf(arm.b.hand(arm.b.solve(), arm.aid.hand))));
  }
  return out;
}

/** The hand is lifted until the foot is clear all the way round (a sneak has the body low over it). */
Fn<void(int)> carry(const AidArm& arm, int N) {
  for (double up = arm.staff() ? 0.02 : 0.06;; up += 0.07) {
    const Fn<void(int)> lay = carried(arm, N, up);
    if (up > 0.33) return lay;
    double low = INF;
    for (const Vec3& t : feet(arm, N, lay)) low = min(low, t.y);
    if (low > 0.05) return lay;
  }
}

/** A gait on foot. */
Fn<void(int)> walk(const AidArm& arm, const Rig& rig, double speed, double chest0y, double chest0z, int N) {
  const AidBake& b = arm.b;
  const bool staff = arm.staff();
  const auto& d = rig.dims;
  const Vec3 &upper = rig.joints[sided(arm.aid.hand, LeftUpperArm)], &lower = rig.joints[sided(arm.aid.hand, LeftLowerArm)], &wrist = rig.joints[sided(arm.aid.hand, LeftHand)];
  const Vec3& foot = arm.foot;
  b.write(0);
  if (speed >= PLANTS || arm.chestOf(b.solve()).y < chest0y - CROUCH) return carry(arm, N);
  // the foot it goes with, through the cycle
  const double legLen = d.legU + d.legL;
  List<Vec3> steps;
  for (int i = 0; i < N; i++) {
    b.write(i);
    const FootPose& f = arm.aid.foot == L ? b.pose.footL : b.pose.footR;
    steps.push_back({f.x * legLen * arm.s, f.free > 0.5 ? 1 : f.y * legLen, f.z * legLen});
  }
  const auto down = [&](int i) { return steps[i].y < 0.006; };
  int k0 = 0;
  while (k0 < N && !(down(k0) && !down((k0 + N - 1) % N))) k0++;
  if (k0 == N) return carry(arm, N);
  int stance = 0;
  while (stance < N && down((k0 + stance) % N)) stance++;
  const auto step = [&](int k) -> const Vec3& { return steps[(k0 + k) % N]; };
  // It stands for most of that foot's time on the ground, and no further ahead of the shoulder or behind it than the
  // arm and the aid reach with the elbow still bent: ahead first, where the body is low between two steps.
  const double armLen = lower.distanceTo(upper) + wrist.distanceTo(lower);
  const double ease = sqrt(max(0, pow(arm.reach + armLen * 0.93, 2) - pow(chest0y + upper.y - rig.joints[Chest].y - 0.02, 2)));
  const Vec3 under(d.shX + 0.02, 0, chest0z);
  // (a staff is stiff in a fist held up: it leans only as far as that arm can take the fist along)
  const double ahead = staff ? foot.z - under.z + 0.34 : ease, behind = staff ? 0.3 - (foot.z - under.z) : 0.7 * ease;
  int np = max(2, toInt(round(stance * (staff ? 0.66 : 0.58))));
  const auto gone = [&](int k) { return hyp(step(k).x - step(0).x, step(k).z - step(0).z); };
  while (np > 2 && gone(np) > ahead + behind) np--;
  const int nsw = N - np;
  const Vec3 travel = Vec3().subVectors(step(np), step(0)).setY(0);
  const double len = travel.length();
  const Vec3 from = travel.clone().multiplyScalar(-1 / max(len, 1e-6));
  const double a0 = foot.clone().sub(under).dot(from);
  const Vec3 p0 = foot.clone().addScaledVector(from, min(ahead, a0 + 0.62 * len) - a0), p1 = p0.clone().add(travel);
  const double lift = clamp(0.22 * len, 0.025, staff ? 0.1 : 0.075);
  const Vec3 m = travel.clone().multiplyScalar((0.55 * nsw) / np);
  // where its foot is in each frame
  List<Vec3> path(N);
  for (int k = 0; k < N; k++) {
    Vec3& p = path[(k0 + k) % N];
    if (k <= np) p = p0.clone().add(step(k)).sub(step(0)).setY(0);
    else {
      // swung forward: it goes on back as it leaves the ground, and comes down going back with it
      const double t = double(k - np) / nsw;
      p = p1.clone().lerp(p0, 3 * t * t - 2 * t * t * t).addScaledVector(m, t * (2 * t - 1) * (t - 1)).setY(lift * pow(sin(PI * t), 2));
    }
  }
  const double follow = staff ? 0.62 : 0.5;
  const Fn<void(int)> walked = [=](int i) {
    const Vec3 &t = path[i % N], &home = arm.home, &foot = arm.foot;
    // the hand goes half the way with it, and further with a staff
    arm.hold({home.x + follow * (t.x - foot.x), home.y, home.z + follow * (t.z - foot.z)}, t);
  };
  // where the hand cannot keep it on its spot (a wrist turns so far and no further, under a trunk that leans to push), it is carried
  const List<Vec3> had = feet(arm, N, walked);
  double off = -INF;
  for (int i = 0; i < N; i++) off = max(off, path[i].y > 0 ? 0 : had[i].distanceTo(path[i]));
  return off > 0.015 ? carry(arm, N) : walked;
}

/**
 * A staff in a clip that is no gait. The fist stays before its shoulder, which turns with the chest, and the foot where it
 * stands for as long as that leaves the fist no more than a little under its place or a hand over it. A body that goes away
 * takes the foot along; one that goes down leans the staff back to the fist, its foot further out ahead the lower the fist is.
 */
Fn<void(int)> stood(const AidArm& arm, const Rig& rig, double chest0z) {
  const Vec3 &upper = rig.joints[sided(arm.aid.hand, LeftUpperArm)], &chestAt = rig.joints[Chest];
  const Vec3 shoulder(rig.dims.shX * arm.s, upper.y - chestAt.y, upper.z - chestAt.z);
  const double drop = shoulder.y - arm.home.y;
  Vec3 last;
  double yaw = 0, lift = 0;
  bool begun = false;
  return [=](int i) mutable {
    const auto& [aid, b, K, s, len, home, foot] = arm;
    const Frame f = b.solve();
    const Vec3 chest = arm.chestOf(f);
    b.write(i);
    // (by the chest's side, which a bow leaves level)
    const Vec3 across = Vec3(1, 0, 0).applyQuaternion(f.chestQ);
    if (hyp(across.x, across.z) > 0.35) yaw = atan2(-across.z, across.x);
    Vec3 at = Vec3(home.x * s, home.y, home.z).applyAxisAngle(UP, yaw);
    const Vec3 under = chest.clone().add(at).setY(0);
    // how high the fist would be: under a chest that is bowed, no higher than its own shoulder lets it
    const double h = min(chest.y + home.y, shoulder.clone().applyQuaternion(f.chestQ).y + chest.y - drop);
    const double lo = sqrt(max(0, len * len - pow(h + STAFF_UP, 2))), hi = sqrt(max(0, len * len - pow(max(0, h - 0.03), 2)));
    const Vec3 ahead = Vec3(0.3 * s, 0, 0.95).applyAxisAngle(UP, yaw);
    if (!begun) last = under.clone().addScaledVector(ahead, foot.z - chest0z - home.z);
    const Vec3 was = last;
    Vec3 way = last.clone().sub(under);
    double gone = way.length();
    // (pushed out, it goes ahead of the fist rather than behind it)
    if (gone < lo) gone = way.addScaledVector(ahead, lo - gone).length();
    last = under.clone().addScaledVector(gone < 1e-4 ? ahead : way.multiplyScalar(1 / gone), clamp(gone, lo, hi));
    const double g = last.distanceTo(under);
    // taken along it is off the ground, and a fist higher than the staff is long has it hanging
    lift += ((begun ? clamp(2.5 * was.distanceTo(last) - 0.01, 0, 0.05) : 0) - lift) * 0.5;
    begun = true;
    const Vec3 spot = last.clone().setY(max(lift, h - 0.03 - len));
    at.y = spot.y + sqrt(max(0, len * len - g * g)) - chest.y;
    arm.hold(arm.own(at), arm.own(spot));
  };
}

}  // namespace

Fn<void(int i)> aidLayer(const ClipDef& def, const Rig& rig, const Aid& aid, const AidBake& b) {
  if (b.name == "TPose") return {};
  const Hand side = aid.hand;
  AidArm arm{.aid = aid, .b = b, .K = rig.K, .s = side == L ? 1.0 : -1.0, .reach = hypot(aid.tip[0], aid.tip[1], aid.tip[2]), .home = {}, .foot = {}};
  const int N = def.loop ? b.frames - 1 : b.frames;
  b.idle();
  const Frame idle = b.solve();
  const Vec3 chest0 = arm.chestOf(idle);
  Vec3 wrist0;
  if (arm.staff()) {
    const auto& d = rig.dims;
    const double hd = d.handLen / 0.172, k = (abs(rig.joints[sided(side, LeftHand)].x) + GRIP_AT[0] * hd - d.shX) / 0.604;
    const Vec3 fist(d.shX + STAFF_HOLD.out * k, rig.joints[sided(side, LeftUpperArm)].y - rig.joints[Chest].y - STAFF_HOLD.down * k, STAFF_HOLD.fwd * k);
    // (the wrist is behind and under the grip point of a fist on an upright shaft)
    arm.home = fist.clone().add(Vec3(0, -0.03 * hd, -0.078 * hd));
    arm.foot.set(chest0.x * arm.s + fist.x, 0, chest0.z + fist.z);
  } else {
    const Placed h = b.hand(idle, side);
    arm.foot = arm.own(arm.tipOf(h)).setY(0);
    arm.home = arm.own(h.at.clone().sub(chest0));
    wrist0 = h.at;
  }

  if (def.group == "Move" && def.loop && def.speed && *def.speed != 0) return walk(arm, rig, *def.speed, chest0.y, chest0.z, N);

  if (arm.staff()) {
    Fn<void(int)> step = stood(arm, rig, chest0.z);
    // (once round a loop first, so that it ends as it begins)
    if (def.loop) for (int i = 0; i < N; i++) b.write(i), step(i);
    return step;
  }

  // By a handle. Where the clip leaves the arm hanging, the foot stays on its spot and the wrist is as the clip has it.
  // Where the body stays over its feet and this hand neither acts nor has a thing in it, the arm is as in `Idle`.
  List<Vec3> rel, wrists, tips;
  bool rests = true, stays = true;
  double low = 0;
  for (int i = 0; i < b.frames; i++) {
    b.write(i);
    const Frame f = b.solve();
    const Placed h = b.hand(f, side);
    const Vec3 c = arm.chestOf(f);
    if (h.at.distanceTo(wrist0) > REST) rests = false;
    if (hyp(c.x - chest0.x, c.z - chest0.z) > STAYS || abs(c.y - chest0.y) > STAYS) stays = false;
    tips.push_back(arm.own(arm.tipOf(h)));
    low = min(low, tips[i].y);
    wrists.push_back(arm.own(h.at));
    rel.push_back(arm.own(h.at.clone().sub(c)));
  }
  if (rests) return [=](int i) { arm.hold(rel[i], arm.foot); };
  if (stays && b.acts != side && !b.uses) return [=](int) { arm.hold(arm.home, arm.foot); };
  // In any other clip the arm does what the clip says and the aid goes with it, in a closed hand. Where that would
  // have its foot under the floor (a body that sits or kneels), it is tilted to stand on it instead, out the way it
  // already leans.
  if (low > -0.005) return [=](int) { arm.closed(); };
  return [=](int i) {
    const Vec3& w = wrists[i];
    Vec3 spot = tips[i];
    if (spot.y < 0) {
      Vec3 off = spot.clone().sub(w).setY(0);
      const double out = max(0, 0.08 - off.length());
      off.add(Vec3(0.5, 0, 0.87).multiplyScalar(out)).normalize();
      spot = w.clone().setY(0).addScaledVector(off, sqrt(max(0, arm.reach * arm.reach - w.y * w.y)));
    }
    arm.send({.at = rel[i].toArray(), .space = Space::body, .plant = Reach::Plant{.tip = arm.aid.tip, .at = spot.toArray()}});
  };
}

}  // namespace fx::anim
