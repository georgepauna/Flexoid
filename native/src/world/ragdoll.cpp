#include "ragdoll.h"

#include "../anim/limits.h"
#include "../core/math.h"
#include "../Flexoid.h"
#include "../limbs.h"
#include "contact.h"
#include "legs.h"

namespace fx::world {

using anim::clampFoot, anim::clampForearm, anim::clampNeck, anim::clampShoulder, anim::clampSpine, anim::eased, anim::rangeOf;

namespace {

/**
 * The points of the doll: each on a joint of the rig, with the size of the ball that lies on the ground there
 * (reference metres) and its share of the weight. The head's is the middle of the head, above its bone.
 */
struct Joined { Bone bone; double radius, mass; };
constexpr Joined POINTS[Ragdoll::COUNT] = {
  {Hips, 0.11, 12}, {Chest, 0.125, 16}, {Neck, 0.06, 2}, {Head, 0.1, 5},
  {LeftUpperArm, 0.06, 2}, {LeftLowerArm, 0.045, 1.5}, {LeftHand, 0.04, 1},
  {RightUpperArm, 0.06, 2}, {RightLowerArm, 0.045, 1.5}, {RightHand, 0.04, 1},
  {LeftUpperLeg, 0.085, 6}, {LeftLowerLeg, 0.055, 4}, {LeftFoot, 0.045, 2}, {LeftToes, 0.03, 0.7},
  {RightUpperLeg, 0.085, 6}, {RightLowerLeg, 0.055, 4}, {RightFoot, 0.045, 2}, {RightToes, 0.03, 0.7},
};
constexpr int COUNT = Ragdoll::COUNT;
constexpr int HIPS = 0, CHEST = 1, NECK = 2, HEAD = 3, SH[] = {4, 7}, EL[] = {5, 8}, WR[] = {6, 9}, HJ[] = {10, 14}, KN[] = {11, 15}, AN[] = {12, 16}, TOE[] = {13, 17};

/** Sticks: the two points and how hard the length between them is held (1 a bone, less a brace that gives). */
struct Held { int i, j; double hard; };
constexpr Held STICKS[] = {
  // the pelvis and the shoulder girdle, each one stiff piece
  {HIPS, HJ[0], 1}, {HIPS, HJ[1], 1}, {HJ[0], HJ[1], 1},
  {CHEST, SH[0], 1}, {CHEST, SH[1], 1}, {SH[0], SH[1], 1}, {CHEST, NECK, 1}, {NECK, SH[0], 1}, {NECK, SH[1], 1},
  // the spine between them, and what keeps the trunk from folding or wringing far
  {HIPS, CHEST, 1}, {HJ[0], SH[0], 0.12}, {HJ[1], SH[1], 0.12}, {HJ[0], SH[1], 0.08}, {HJ[1], SH[0], 0.08}, {HIPS, NECK, 0.12},
  {NECK, HEAD, 1}, {HEAD, CHEST, 0.3}, {HEAD, SH[0], 0.25}, {HEAD, SH[1], 0.25},
  {SH[0], EL[0], 1}, {EL[0], WR[0], 1}, {HJ[0], KN[0], 1}, {KN[0], AN[0], 1}, {AN[0], TOE[0], 1},
  {SH[1], EL[1], 1}, {EL[1], WR[1], 1}, {HJ[1], KN[1], 1}, {KN[1], AN[1], 1}, {AN[1], TOE[1], 1},
};
/** Pairs kept apart by at least the sum of their balls times this: a limb out of the other limb. */
constexpr int APART[][2] = {
  {KN[0], KN[1]}, {AN[0], AN[1]}, {KN[0], AN[1]}, {KN[1], AN[0]}, {WR[0], WR[1]}, {EL[0], HJ[0]}, {EL[1], HJ[1]}, {WR[0], HJ[0]}, {WR[1], HJ[1]},
  {WR[0], HEAD}, {WR[1], HEAD}, {EL[0], HEAD}, {EL[1], HEAD}, {KN[0], HEAD}, {KN[1], HEAD}, {KN[0], CHEST}, {KN[1], CHEST}, {AN[0], HIPS}, {AN[1], HIPS},
};
/** The bones the doll turns, parent first; fingers, the cape and the gear bones go on with whatever has them. */
constexpr Bone DRIVEN[] = {
  Hips, Spine, Chest, Neck, Head, LeftShoulder, LeftUpperArm, LeftLowerArm, LeftHand, RightShoulder, RightUpperArm, RightLowerArm, RightHand,
  LeftUpperLeg, LeftLowerLeg, LeftFoot, LeftToes, RightUpperLeg, RightLowerLeg, RightFoot, RightToes,
};

constexpr double STEP = 1.0 / 120, GRAVITY = 9.81;
constexpr int ROUNDS = 10;
/** A blow is taken up to this (m/s, reference), a point goes no faster than `FASTEST`, and what a clip was doing counts up to `CARRIED`. */
constexpr double HARDEST = 8, FASTEST = 14, CARRIED = 6;
constexpr double STILL = 0.15, STILL_FOR = 0.4, GRIP = 0.9;
/** What is more than this above a point is a wall to it, not ground (reference metres). */
constexpr double WALL = 0.36;
/** A body on its side is tipped onto its back or its front: this hard (m/s², at the upper shoulder), for this long at most. */
constexpr double TIP = 13, TIP_FOR = 2, FLAT_ENOUGH = 0.6;
/** A shin or a forearm left standing on its knee or its elbow is tipped over with this, m/s², for no longer than this. */
constexpr double TOPPLE = 4, TOPPLE_FOR = 1.5;
constexpr int LOWER[][3] = {{SH[0], EL[0], WR[0]}, {SH[1], EL[1], WR[1]}, {HJ[0], KN[0], AN[0]}, {HJ[1], KN[1], AN[1]}};

const List<int> TRUNK = {HIPS, CHEST, NECK, HEAD, SH[0], SH[1], HJ[0], HJ[1]};
constexpr double DEG = 180 / PI;
constexpr Vec3 AX{1, 0, 0};

double smooth(double lo, double hi, double x) {
  const double k = min(max((x - lo) / (hi - lo), 0), 1);
  return k * k * (3 - 2 * k);
}

/** The turn of a body piece with `x` to its left and `up` roughly up it. */
Quat frame(const Vec3& x, const Vec3& up) {
  const Vec3 X = x.clone().normalize();
  const Vec3 Z = Vec3().crossVectors(X, up).normalize();
  const Vec3 Y = Vec3().crossVectors(Z, X);
  return Quat().setFromRotationMatrix(Mat4().makeBasis(X, Y, Z));
}

/** A knee or an elbow folds no further than it folds: `flex` degrees, held to the end of its range. */
double folded(double flex, std::string_view joint) { return min(flex, eased(flex, -1e3, rangeOf(joint, "flex").max)); }

/** The four bones of an arm and of a leg, by side. */
constexpr Bone CLAVICLE[] = {LeftShoulder, RightShoulder}, UPPER_ARM[] = {LeftUpperArm, RightUpperArm}, LOWER_ARM[] = {LeftLowerArm, RightLowerArm}, HAND[] = {LeftHand, RightHand};
constexpr Bone THIGH[] = {LeftUpperLeg, RightUpperLeg}, SHIN[] = {LeftLowerLeg, RightLowerLeg}, FOOT[] = {LeftFoot, RightFoot}, TOES[] = {LeftToes, RightToes};

}  // namespace

Ragdoll::Ragdoll(Flexoid& flex) : Ragdoll(flex, FLAT()) {}

Ragdoll::Ragdoll(Flexoid& flex, const Terrain& terrain) : flex(flex), terrain(std::make_shared<const Terrain>(terrain)) {
  s = flex.rig.params.height / 1.75;
  for (int i = 0; i < COUNT; i++) {
    points[i] = {POINTS[i].bone, Vec3(), POINTS[i].radius * s};
    w[i] = 1 / POINTS[i].mass;
  }
  headAt.set(0, 0.42 * flex.rig.dims.hh * flex.rig.K, 0);
}

/** Where the joints are now, as the clip (or whatever posed the body) has them. */
void Ragdoll::read(Each<Vec3>& out) {
  flex.object->updateWorldMatrix(true, true);
  for (int i = 0; i < COUNT; i++) {
    Joint* o = flex.getBone(POINTS[i].bone);
    if (i == HEAD) o->localToWorld(out[i].copy(headAt));
    else out[i].setFromMatrixPosition(o->matrixWorld);
  }
}

void Ragdoll::start(const FallOptions& opts) {
  auto& P = points;
  for (Bone bone : DRIVEN) clipsOwn(flex.getBone(bone));
  read(prev);
  // the pose's own motion, if this is the frame after the one seen last
  bool carried = seenDt > 0;
  for (int i = 0; carried && i < COUNT; i++) carried = prev[i].distanceToSquared(seen[i]) < 1e-10;
  for (int i = 0; i < COUNT; i++) {
    P[i].at = prev[i];
    Vec3 a;
    if (carried) a.copy(seen[i]).sub(was[i]).divideScalar(seenDt).clampLength(0, CARRIED * s);
    if (opts.velocity) a.add(*opts.velocity);
    was[i] = a;
  }
  stumps();
  if (opts.blow) {
    int at = -1;
    for (Bone bone = opts.blow->bone; bone != NO_BONE && at < 0; bone = parentOf(bone))
      for (int i = 0; i < COUNT && at < 0; i++) if (POINTS[i].bone == bone) at = i;
    const Vec3 b = opts.blow->dir.clone().normalize().multiplyScalar(min(abs(opts.blow->speed), HARDEST * s));
    for (int i = 0; i < COUNT; i++) was[i].addScaledVector(b, i == max(at, 0) ? 1 : 0.33);
  }
  for (int i = 0; i < COUNT; i++) {
    Point& p = P[i];
    prev[i].copy(p.at).addScaledVector(was[i].clampLength(0, FASTEST * s), -STEP);
    // a ball no bigger than the room the pose gave it: a foot that stands is on the ground, not in it
    const double room = p.at.y - terrain->ground(p.at.x, p.at.z, p.at.y);
    p.radius = min(max(room, 0.012 * s), size[i] * s);
    free[i].set(0, 0, 0);
  }
  rest.clear();
  for (const Held& h : STICKS) rest.push_back(P[h.i].at.distanceTo(P[h.j].at));
  const auto len = [&](int i, int j) { return P[i].at.distanceTo(P[j].at); };
  least.clear();
  for (const auto& [i, j] : APART) least.push_back({i, j, min(0.85 * (P[i].radius + P[j].radius), len(i, j))});
  // the head not into the chest, a limb not folded quite shut, the thigh not through the belly
  least.push_back({HEAD, CHEST, 0.85 * len(HEAD, CHEST)});
  for (int k : {0, 1}) {
    least.push_back({SH[k], WR[k], min(0.3 * (len(SH[k], EL[k]) + len(EL[k], WR[k])), len(SH[k], WR[k]))});
    least.push_back({HJ[k], AN[k], min(0.42 * (len(HJ[k], KN[k]) + len(KN[k], AN[k])), len(HJ[k], AN[k]))});
    least.push_back({KN[k], SH[k], min(0.28 * s, len(KN[k], SH[k]))});
  }
  // what the bones were, to turn them on from
  for (Bone bone : DRIVEN) local[bone] = flex.getBone(bone)->quaternion;
  frames(pelvis0, chest0);
  pelvis0.invert().multiply(flex.getBone(Hips)->getWorldQuaternion());
  chest0.invert().multiply(flex.getBone(Chest)->getWorldQuaternion());
  for (int k : {0, 1}) {
    const Quat& lower = local[LOWER_ARM[k]];
    fore[k] = 2 * atan2(lower.x, lower.w) * DEG;
    if (fore[k] > 180) fore[k] -= 360;
    else if (fore[k] < -180) fore[k] += 360;
  }
  state = State::on;
  frozen = false;
  left = age = still = faded = tipped = toppled = bowed = speed = 0;
  sits = false;
  pose();
}

/**
 * A limb that ends in a stump: the doll's ends there too. The point past the cut is drawn in to the stump's end and
 * weighs little, and what was beyond it is held on it. A false leg or hand that is worn is a limb like any.
 */
void Ragdoll::stumps() {
  auto& P = points;
  const auto& J = flex.rig.joints;
  for (int i = 0; i < COUNT; i++) w[i] = 1 / POINTS[i].mass, size[i] = POINTS[i].radius;
  pins.clear();
  cut = {0, 0};
  shortened.fill(false);
  for (const Stump& st : stumpsOf(flex.rig, flex.getMissing())) {
    if (flex.getPart(st.limb == "leg" ? "falseleg" : "falsehand")) continue;
    const int k = st.side == Hand::L ? 0 : 1;
    const bool thigh = st.at == "thigh";
    // the stick the cut is on, and how far along it
    const int from = st.limb == "hand" ? EL[k] : thigh ? HJ[k] : KN[k], end = st.limb == "hand" ? WR[k] : thigh ? KN[k] : AN[k];
    const double along = min(max(st.centre.distanceTo(J[POINTS[from].bone]) / J[POINTS[end].bone].distanceTo(J[POINTS[from].bone]), 0.15), 1);
    P[end].at.lerpVectors(P[from].at, P[end].at, along);
    was[end].lerpVectors(was[from], was[end], along);
    w[end] = 1 / (POINTS[end].mass * 0.3);
    shortened[end] = true;
    size[end] = POINTS[from].radius;
    if (st.limb == "leg") {
      cut[k] = thigh ? 2 : 1;
      for (int i : {AN[k], TOE[k]}) {
        if (i == end) continue;
        pins.push_back({i, end});
        shortened[i] = true;
        P[i].at = P[end].at;
        was[i] = was[end];
        w[i] = 100;
        size[i] = 0.012;
      }
    }
  }
}
void Ragdoll::pinned() {
  for (const Pin& pin : pins) points[pin.i].at = points[pin.to].at, prev[pin.i] = prev[pin.to];
}

/**
 * On its side, low and all but still: tipped over onto the nearer of its back and its front, so that it gets up
 * from a way of lying there is a clip for. Gives true while it is at it.
 */
bool Ragdoll::tip() {
  auto& P = points;
  if (tipped >= TIP_FOR || age < 0.3 || speed > 0.9 * s) return false;
  for (int i : {CHEST, HIPS}) if (P[i].at.y - terrain->ground(P[i].at.x, P[i].at.z, P[i].at.y) > 0.45 * s) return false;
  const Vec3 a = P[SH[0]].at.clone().sub(P[SH[1]].at);
  const Vec3 n = Vec3().crossVectors(a, P[NECK].at.clone().sub(P[CHEST].at)).normalize();
  const double flat = abs(n.y);
  if (flat >= FLAT_ENOUGH) return false;
  tipped += STEP;
  // the upper shoulder and hip go over backwards for the back, forwards for the front; the middle goes half as far
  const Vec3 d = n.clone().setY(0).normalize().multiplyScalar((n.y >= 0 ? -1 : 1) * TIP * s * STEP * STEP * (1 - flat / FLAT_ENOUGH));
  const int sh = a.y > 0 ? 0 : 1, hj = P[HJ[0]].at.y > P[HJ[1]].at.y ? 0 : 1;
  P[SH[sh]].at.add(d);
  P[HJ[hj]].at.add(d);
  for (int i : {CHEST, NECK, HEAD, HIPS}) P[i].at.addScaledVector(d, 0.5);
  return true;
}

/** The turn of the pelvis and of the chest, from the points. */
void Ragdoll::frames(Quat& pelvis, Quat& chest) const {
  const auto& P = points;
  pelvis = frame(P[HJ[0]].at.clone().sub(P[HJ[1]].at), P[CHEST].at.clone().sub(P[HIPS].at));
  chest = frame(P[SH[0]].at.clone().sub(P[SH[1]].at), P[NECK].at.clone().sub(P[CHEST].at));
}

void Ragdoll::update(double dt) {
  if (state == State::off) {
    // only watching: where the joints were a frame ago is how fast they are going when it starts
    was = seen;
    read(seen);
    seenDt = dt;
    return;
  }
  keep();
  if (state == State::on && !frozen) {
    left = min(left + dt, 8 * STEP);
    for (; left >= STEP; left -= STEP) step();
  }
  turns();
  give();
  if (state == State::out) {
    faded += dt;
    const double k = fade > 0 ? smooth(0, 1, faded / fade) : 1;
    for (Bone b : DRIVEN) {
      Joint* bone = flex.getBone(b);
      if (k < 1) bone->quaternion.slerp(clip[b], k), madeOf(bone, clip[b]);
      else forget(bone);
    }
    Joint* hips = flex.getBone(Hips);
    if (k < 1) hips->position.lerp(hipsClip, k), madeOf(hips, hipsClip);
    flex.object->updateWorldMatrix(false, true);
    if (k >= 1) state = State::off, seenDt = 0;
  }
}

/** What motion there is in it, by weight. */
double Ragdoll::energy() const {
  double sum = 0;
  for (int i = 0; i < COUNT; i++) sum = sum + points[i].at.distanceToSquared(prev[i]) / w[i];
  return sum;
}

void Ragdoll::step() {
  auto& P = points;
  const Terrain& ground = *terrain;
  age += STEP;
  const bool tipping = tip();
  // the air takes a little; what lies on the ground is soft, and what is left of its motion goes into it
  const double soft = 0.985 - 0.1 * smooth(0.6, 2.4, age);
  double had = 0;
  for (int i = 0; i < COUNT; i++) {
    Point& p = P[i];
    const bool down = p.at.y - ground.ground(p.at.x, p.at.z, p.at.y) < p.radius + 0.01 * s;
    const Vec3 a = p.at.clone().sub(prev[i]).multiplyScalar(down ? soft : 0.998).clampLength(0, FASTEST * s * STEP);
    had += (a.lengthSq() + 2 * GRAVITY * STEP * STEP * p.at.y) / w[i];
    prev[i] = p.at;
    p.at.add(a).y -= GRAVITY * STEP * STEP;
  }
  // nothing limp is left balanced on end: a shin or a forearm that stands on its knee or its elbow goes over, opening
  // the joint (the one way a hinge always lets it down), or the way it leans where the bone above it stands too
  bool standing = false;
  if (toppled < TOPPLE_FOR && age > 0.3) for (const auto& [root, mid, end] : LOWER) {
    if (shortened[end]) continue;
    Vec3 up = P[end].at.clone().sub(P[mid].at);
    const double tall = up.y / up.length();
    const Vec3 b = P[mid].at.clone().sub(P[root].at);
    if (hyp(b.x, b.z) > 0.4 * b.length()) up = b;
    const double flat = hyp(up.x, up.z);
    if (tall < 0.75 || flat < 1e-6 || P[mid].at.y - ground.ground(P[mid].at.x, P[mid].at.z, P[mid].at.y) > P[mid].radius + 0.03 * s) continue;
    standing = true;
    P[end].at.x += (up.x / flat) * TOPPLE * s * STEP * STEP;
    P[end].at.z += (up.z / flat) * TOPPLE * s * STEP * STEP;
  }
  // and a trunk that has come to a halt upright on its hips goes over too, the way it leans (against a wall it stays, once the time is up)
  if (still >= STILL_FOR / 2) sits = true;
  if (sits && bowed < TOPPLE_FOR) {
    const Vec3 up = P[CHEST].at.clone().sub(P[HIPS].at);
    const double flat = hyp(up.x, up.z);
    const Vec3& hips = P[HIPS].at;
    if (up.y > 0.7 * up.length() && flat > 1e-6 && hips.y - ground.ground(hips.x, hips.z, hips.y) < P[HIPS].radius + 0.05 * s) {
      still = 0;
      bowed += STEP;
      for (int i : {CHEST, HEAD}) P[i].at.x += (up.x / flat) * TOPPLE * s * STEP * STEP, P[i].at.z += (up.z / flat) * TOPPLE * s * STEP * STEP;
    }
  }
  if (standing) toppled += STEP;
  pinned();
  Quat pelvis, chest;
  frames(pelvis, chest);
  const Vec3 hy = Vec3(0, 1, 0).applyQuaternion(pelvis), hz = Vec3(0, 0, 1).applyQuaternion(pelvis);
  const Vec3 cx = Vec3(1, 0, 0).applyQuaternion(chest), cz = Vec3(0, 0, 1).applyQuaternion(chest);
  for (int round = 0; round < ROUNDS; round++) {
    for (size_t k = 0; k < std::size(STICKS); k++) hold(STICKS[k].i, STICKS[k].j, rest[k], STICKS[k].hard, false);
    for (const Stick& l : least) hold(l.i, l.j, l.len, 1, true);
    for (int k : {0, 1}) {
      const int out = k ? -1 : 1;
      // a knee folds forward of the line from the hip to the ankle (up, with the thigh raised), an elbow back and out of its line
      fold(HJ[k], KN[k], AN[k], hz.clone().addScaledVector(hy, 0.7));
      fold(SH[k], EL[k], WR[k], cz.clone().multiplyScalar(-1).addScaledVector(cx, 0.6 * out));
      // an arm out of the trunk
      for (int i : {EL[k], WR[k]}) outOf(i, HIPS, CHEST, 0.11 * s + P[i].radius);
    }
    contacts(round % 3 == 0);
    pinned();
  }
  // the skeleton's say, and then the ground's again: it is the last word
  // (and it does not rub out what the skeleton asked for: how deep that left a point is not how hard it presses)
  settle();
  contacts(true, false);
  pinned();
  // sticks and limits pressed against each other would keep the body churning: it may not end a step with more
  // motion than it came with and its weight gave it by coming down
  const double has = energy();
  for (int i = 0; i < COUNT; i++) had -= (2 * GRAVITY * STEP * STEP * P[i].at.y) / w[i];
  if (has > max(had, 0)) {
    const double k = sqrt(max(had, 0) / has);
    for (int i = 0; i < COUNT; i++) prev[i].lerpVectors(P[i].at, prev[i], k);
  }
  // still: by the motion of its weight, so that a hand that twitches does not keep a body awake
  double weight = 0;
  for (double k : w) weight += 1 / k;
  speed = sqrt(energy() / weight) / STEP;
  // (not while it is being tipped off its side: it is not lying yet)
  // and one that has lain a good while is let be with a little more motion left in it: a heap can go on creeping
  still = speed < STILL * s * (1 + 3 * smooth(3, 5, age)) && !tipping && !standing ? still + STEP : 0;
  if (still >= STILL_FOR) {
    frozen = true;
    // and it lies as its skeleton does, out of the ground: what the last steps left between the two is taken up here
    for (int i = 0; i < 24; i++) settle(), contacts(false, false), pinned();
    for (int i = 0; i < COUNT; i++) prev[i] = P[i].at;
  }
}

/** Every point out of the ground and out of what stands on it. */
void Ragdoll::contacts(bool walls, bool rub) {
  for (int i = 0; i < COUNT; i++) {
    Point& p = points[i];
    // (the walls every third round: the ground is asked five times a point for them)
    if (walls) wall(i);
    for (const auto& solid : solids) keepOut(i, *solid);
    const double y = terrain->ground(p.at.x, p.at.z, p.at.y) + p.radius;
    if (p.at.y >= y) continue;
    // it is rubbed to a stop as hard as it is pressed down, and does not spring back up
    Vec3& before = prev[i];
    const double slid = hyp(p.at.x - before.x, p.at.z - before.z);
    const double held = rub && slid > 1e-9 ? min((GRIP * (y - p.at.y)) / slid, 1) : 0;
    p.at.x -= (p.at.x - before.x) * held;
    p.at.z -= (p.at.z - before.z) * held;
    p.at.y = y;
    if (before.y < y) before.y = y;
  }
}

/**
 * The terrain as a wall: where the ground stands more than a step above a point's ball, the point has come up
 * against something (an overhang counts: the ground is a height and no more). It is put back beside it, to the last
 * place it was clear, along the one way that does it: so it slides along a wall and is not stuck to it. What is lower
 * than a step it lands on; a point that started inside is left until it is out.
 */
void Ragdoll::wall(int i) {
  Vec3 &at = points[i].at, &last = free[i];
  const double r = points[i].radius, top = at.y + WALL * s - r;
  const auto clear = [&](double x, double z) {
    const auto under = [&](double x, double z) { return terrain->ground(x, z, INF) <= top; };
    return under(x, z) && under(x + r, z) && under(x - r, z) && under(x, z + r) && under(x, z - r);
  };
  if (clear(at.x, at.z)) return void(last.set(at.x, 1, at.z));
  if (last.y == 0) return;
  if (clear(last.x, at.z)) at.x = last.x;
  else if (clear(at.x, last.z)) at.z = last.z;
  else at.x = last.x, at.z = last.z;
}

/** A point put out of a solid by the shortest way, rubbed on it as on the ground, and not sprung back off it. */
void Ragdoll::keepOut(int i, const Solid& solid) {
  Vec3& at = points[i].at;
  const double r = points[i].radius;
  const Vec3& o = solid.at;
  const double h = solid.tall(), y = at.y - o.y;
  if (y <= -r || y >= h + r) return;
  const double dx = at.x - o.x, dz = at.z - o.z, top = h + r - y;
  double depth;
  Vec3 n;
  if (solid.size) {
    const double cs = cos(solid.yaw), sn = sin(solid.yaw);
    const double lx = dx * cs - dz * sn, lz = dx * sn + dz * cs, ex = solid.size->x / 2 + r - abs(lx), ez = solid.size->z / 2 + r - abs(lz);
    if (ex <= 0 || ez <= 0) return;
    if (top <= ex && top <= ez) n.set(0, 1, 0), depth = top;
    else if (ex < ez) n.set(cs, 0, -sn).multiplyScalar(lx < 0 ? -1 : 1), depth = ex;
    else n.set(sn, 0, cs).multiplyScalar(lz < 0 ? -1 : 1), depth = ez;
  } else {
    const double far = hyp(dx, dz), side = solid.radius + r - far;
    if (side <= 0) return;
    if (top <= side) n.set(0, 1, 0), depth = top;
    else (far > 1e-6 ? n.set(dx / far, 0, dz / far) : n.set(1, 0, 0)), depth = side;
  }
  at.addScaledVector(n, depth);
  Vec3 c = at.clone().sub(prev[i]);
  const double off = c.dot(n), slid = c.addScaledVector(n, -off).length();
  if (slid > 1e-9) at.addScaledVector(c, -min((GRIP * depth) / slid, 1));
  if (off > 0) prev[i].addScaledVector(n, off);
}

/** Two points held `len` apart, or (`least`) no nearer than it; each gives way as it is light. */
void Ragdoll::hold(int i, int j, double len, double hard, bool least) {
  Vec3 &A = points[i].at, &B = points[j].at;
  const Vec3 d = B.clone().sub(A);
  const double now = d.length();
  if (now < 1e-6 || (least && now >= len)) return;
  const double by = (hard * (now - len)) / now / (w[i] + w[j]);
  A.addScaledVector(d, by * w[i]);
  B.addScaledVector(d, -by * w[j]);
}

/** The middle joint of a limb kept to the side of the line between its ends that `toward` is on. */
void Ragdoll::fold(int i, int j, int k, const Vec3& toward) {
  Vec3 &A = points[i].at, &B = points[j].at, &C = points[k].at;
  const Vec3 d = C.clone().sub(A);
  const double along = d.lengthSq();
  if (along < 1e-8) return;
  // the way that is `toward`, square to the limb's line
  Vec3 e = toward.clone().addScaledVector(d, -toward.dot(d) / along);
  if (e.lengthSq() < 0.04) return;
  e.normalize();
  Vec3 c = B.clone().sub(A);
  const double t = min(max(c.dot(d) / along, 0), 1);
  const double off = c.addScaledVector(d, -t).dot(e);
  if (off >= 0) return;
  const double wj = w[j], we = (1 - t) * w[i] + t * w[k];
  B.addScaledVector(e, (-off * wj) / (wj + we));
  A.addScaledVector(e, (off * (1 - t) * w[i]) / (wj + we));
  C.addScaledVector(e, (off * t * w[k]) / (wj + we));
}

/** A point pushed out of the trunk: a rod from `i0` to `i1`, `r` thick. */
void Ragdoll::outOf(int i, int i0, int i1, double r) {
  Vec3 &p = points[i].at, &A = points[i0].at, &B = points[i1].at;
  const Vec3 d = B.clone().sub(A);
  Vec3 c = p.clone().sub(A);
  const double t = min(max(c.dot(d) / d.lengthSq(), 0), 1);
  c.addScaledVector(d, -t);
  const double now = c.length();
  if (now >= r || now < 1e-6) return;
  const double wt = (1 - t) * w[i0] + t * w[i1], by = (r - now) / now / (w[i] + wt);
  p.addScaledVector(c, by * w[i]);
  A.addScaledVector(c, -by * (1 - t) * w[i0]);
  B.addScaledVector(c, -by * t * w[i1]);
}

/** `bone`, turned on from where its parent has carried it so that `child` (a place in it) is toward `to`. */
Quat& Ragdoll::aim(Bone bone, const Vec3& child, const Vec3& to) {
  Quat& out = turned[bone];
  out.copy(turned[parentOf(bone)]).multiply(local[bone]);
  const Joint* joint = flex.getBone(bone);
  Vec3 a = joint->position;
  joint->parent->localToWorld(a);
  const Vec3 b = child.clone().normalize().applyQuaternion(out);
  const Vec3 c = to.clone().sub(a).normalize();
  return out.premultiply(Quat().setFromUnitVectors(b, c));
}

/** Writes a bone's turn from its turn in the scene. */
void Ragdoll::put(Bone bone) {
  const Quat parent = bone == Hips ? flex.getBone(Root)->getWorldQuaternion() : turned[parentOf(bone)];
  Joint* joint = flex.getBone(bone);
  joint->quaternion = parent.clone().invert().multiply(turned[bone]);
  joint->updateWorldMatrix(false, false);
}

/** The bones as the clip has them, noted before anything here turns them: once a frame. */
void Ragdoll::keep() {
  for (Bone b : DRIVEN) {
    Joint* bone = flex.getBone(b);
    clipsOwn(bone);
    clip[b] = bone->quaternion;
  }
  hipsClip = flex.getBone(Hips)->position;
}
/** And what was made of them noted, for the next frame's `keep`. */
void Ragdoll::give() {
  for (Bone bone : DRIVEN) madeOf(flex.getBone(bone), clip[bone]);
  madeOf(flex.getBone(Hips), hipsClip);
  flex.object->updateWorldMatrix(false, true);
}
/** Turns the bones after the points, over whatever the clip has made of them. */
void Ragdoll::pose() {
  keep();
  turns();
  give();
}

/**
 * The points drawn to where the skeleton has its joints. `turns` lays the bones on the points no further than each
 * joint goes, so where the points ask for more (a back folded double, a thigh up along the spine, a foot turned
 * round) the joints are somewhere else, and the points go there: the trunk, then each limb from its root, then each
 * foot from its ankle. What moves and what gives way is by weight, within each of those: a limit pushes a limb and
 * the trunk apart and carries neither off.
 */
void Ragdoll::settle() {
  auto& P = points;
  turns();
  for (int i = 0; i < COUNT; i++) {
    Joint* o = flex.getBone(POINTS[i].bone);
    if (i == HEAD) o->localToWorld(joints[i].copy(headAt));
    else joints[i].setFromMatrixPosition(o->matrixWorld);
    from[i] = P[i].at;
  }
  drawn(TRUNK, 1, HIPS);
  for (int k : {0, 1}) {
    drawn({CHEST, NECK, SH[0], SH[1], EL[k], WR[k]}, 4, SH[k]);
    // (the toes go with the ankle here: what the foot itself has to say comes after)
    drawn({HIPS, CHEST, HJ[0], HJ[1], KN[k], AN[k], TOE[k]}, 4, HJ[k], AN[k]);
    drawn({KN[k], AN[k], TOE[k]}, 2, AN[k]);
  }
  // a limit stops what was going into it and throws nothing back: the way a point was put is taken from its motion
  // as far as it was going against it, and adds none to it (it is put right, not sent off)
  for (int i = 0; i < COUNT; i++) {
    Vec3 u = P[i].at.clone().sub(from[i]);
    const double by = u.length();
    if (shortened[i] || by < 1e-7) continue;
    u.divideScalar(by);
    Vec3 v = from[i].clone().sub(prev[i]);
    v.addScaledVector(u, min(by, max(-v.dot(u), 0)));
    prev[i].copy(P[i].at).sub(v);
  }
  pinned();
}
/**
 * The points `ids[from]` and on taken to where their joints are from the joint at `root` (the last of them as the
 * point `last` is, if given), and the whole set then moved and turned back as one so that its weight has gone nowhere.
 */
void Ragdoll::drawn(const List<int>& ids, int from, int root, int last) {
  auto& P = points;
  const auto& J = joints;
  auto& U = pull;
  double mass = 0, any = 0;
  Vec3 c, d;
  for (int at = 0; at < int(ids.size()); at++) {
    const int i = ids[at];
    if (shortened[i]) continue;
    const int as = last >= 0 && at == int(ids.size()) - 1 ? last : i;
    Vec3& u = U[i];
    if (at < from) u.set(0, 0, 0);
    else u.copy(J[as]).sub(J[root]).sub(P[as].at).add(P[root].at);
    any = max(any, u.lengthSq());
    const double k = 1 / w[i];
    mass += k;
    c.addScaledVector(P[i].at, k);
    d.addScaledVector(u, k);
  }
  if (any < 1e-10) return;
  c.divideScalar(mass), d.divideScalar(mass);
  // the turn the pull would give the set, about the middle of its weight
  double xx = 0, yy = 0, zz = 0, xy = 0, xz = 0, yz = 0;
  Vec3 e;
  for (int i : ids) {
    if (shortened[i]) continue;
    const double k = 1 / w[i];
    const Vec3 r = P[i].at.clone().sub(c);
    xx += k * (r.y * r.y + r.z * r.z), yy += k * (r.x * r.x + r.z * r.z), zz += k * (r.x * r.x + r.y * r.y);
    xy -= k * r.x * r.y, xz -= k * r.x * r.z, yz -= k * r.y * r.z;
    e.addScaledVector(r.clone().cross(U[i].clone().sub(d)), k);
  }
  Mat3 inertia(xx, xy, xz, xy, yy, yz, xz, yz, zz);
  // (points all but in a line have no turn about it to speak of)
  if (inertia.determinant() > 1e-6 * pow((xx + yy + zz) / 3, 3)) e.applyMatrix3(inertia.invert());
  else e.set(0, 0, 0);
  for (int i : ids) {
    if (shortened[i]) continue;
    const Vec3 a = P[i].at.clone().sub(c);
    P[i].at.add(U[i]).sub(d).sub(Vec3().crossVectors(e, a));
  }
}

/** The bones laid on the points, each joint no further than it goes. */
void Ragdoll::turns() {
  auto& P = points;
  auto &W = turned, &L = local;
  const auto place = [&](Bone bone) -> const Vec3& { return flex.getBone(bone)->position; };
  Joint *root = flex.getBone(Root), *hips = flex.getBone(Hips);
  root->updateWorldMatrix(true, false);
  Quat pelvisQ, chestQ;
  frames(pelvisQ, chestQ);
  hips->position = root->worldToLocal(P[HIPS].at.clone());
  W[Hips] = pelvisQ.multiply(pelvis0);
  put(Hips);
  chestQ.multiply(chest0);
  // the waist: half of the turn between the two, then bent so that the chest is where its point is
  Quat& spineQ = W[Spine];
  for (int pass = 0; pass < 2; pass++) {
    spineQ.copy(W[Hips]).multiply(L[Spine]).slerp(L[Chest].clone().invert().premultiply(chestQ), 0.5);
    const Vec3 a = hips->localToWorld(place(Spine).clone());
    const Vec3 b = place(Chest).clone().normalize().applyQuaternion(spineQ);
    const Vec3 c = P[CHEST].at.clone().sub(a).normalize();
    spineQ.premultiply(Quat().setFromUnitVectors(b, c));
    if (pass) break;
    // and the chest no further bent, leant or wrung against the pelvis than a back is: it is the chest that gives,
    // about its own joint (the pelvis looks to that joint for its own turn), and the waist is laid between them again
    Quat l1 = W[Hips].clone().invert().multiply(spineQ);
    Quat l2 = spineQ.clone().invert().multiply(chestQ);
    if (!clampSpine(l1, l2)) break;
    chestQ.copy(W[Hips]).multiply(l1).multiply(l2);
  }
  put(Spine);
  W[Chest] = chestQ;
  put(Chest);
  // the neck and the head share the way to the head's point
  Quat& neckQ = aim(Neck, place(Head).clone().add(headAt), P[HEAD].at);
  put(Neck);
  Quat& headQ = aim(Head, headAt, P[HEAD].at);
  Quat l1 = chestQ.clone().invert().multiply(neckQ);
  Quat l2 = neckQ.clone().invert().multiply(headQ);
  if (clampNeck(l1, l2)) neckQ.copy(chestQ).multiply(l1), headQ.copy(neckQ).multiply(l2), put(Neck);
  put(Head);
  for (int k : {0, 1}) {
    const bool right = k == 1;
    const Bone clav = CLAVICLE[k], upper = UPPER_ARM[k], lower = LOWER_ARM[k], hand = HAND[k];
    const Quat& clavQ = W[clav].copy(chestQ).multiply(L[clav]);
    put(clav);
    // the upper arm along its stick, rolled until the elbow folds on its own axis, and no further round the shoulder than it goes
    Quat& U = rolled(upper, place(lower), P[SH[k]].at, P[EL[k]].at, P[WR[k]].at, hinge[k]);
    // (the collar bone stays as the pose had it: the chest's own turn is read off the shoulders)
    l1 = L[clav];
    l2 = clavQ.clone().invert().multiply(U);
    if (clampShoulder(right, l1, l2)) U.copy(chestQ).multiply(l1).multiply(l2);
    put(upper);
    // the elbow a hinge, the forearm turned as it was, the wrist as it was
    Bent elbow = hinged(upper, lower, place(hand), P[WR[k]].at, hinge[k], Hinge::elbow);
    elbow.bent.multiply(Quat().setFromAxisAngle(AX, fore[k] / DEG));
    l2 = L[hand];
    clampForearm(right, elbow.bent, l2);
    W[lower].copy(U).multiply(elbow.tilt).multiply(elbow.bent);
    put(lower);
    W[hand].copy(W[lower]).multiply(l2);
    put(hand);
    const Bone thigh = THIGH[k], shin = SHIN[k], foot = FOOT[k], toes = TOES[k];
    // (what is past a stump goes on as its bone had it: there is nothing of it to see)
    Quat& T = cut[k] == 2 ? aim(thigh, place(shin), P[KN[k]].at)
      : rolled(thigh, place(shin), P[HJ[k]].at, P[KN[k]].at, P[AN[k]].at, hinge[2 + k], cut[k] ? nullptr : &P[TOE[k]].at);
    const double knee = cut[k] == 2 ? 90 : bend;
    l1 = W[Hips].clone().invert().multiply(T);
    if (clampHip(right, l1, knee)) T.copy(W[Hips]).multiply(l1);
    put(thigh);
    // the knee a hinge
    Quat& S = W[shin];
    if (cut[k] == 2) S.copy(T).multiply(L[shin]);
    else {
      const Bent at = hinged(thigh, shin, place(foot), P[AN[k]].at, hinge[2 + k], Hinge::knee);
      S.copy(T).multiply(at.tilt).multiply(at.bent);
    }
    put(shin);
    Quat& F = W[foot];
    if (cut[k]) F.copy(S).multiply(L[foot]);
    else {
      aim(foot, place(toes), P[TOE[k]].at);
      l1 = S.clone().invert().multiply(F);
      l2 = L[toes];
      if (clampFoot(l1, l2)) F.copy(S).multiply(l1);
    }
    put(foot);
    W[toes].copy(F).multiply(cut[k] ? L[toes] : l2);
    put(toes);
  }
}
/**
 * The bone under a hinge laid towards `to`: folded on the hinge's axis (`axis`, in the bone above, which is laid
 * already) as far as the joint folds (`bent`), and off that axis by no more than the joint has of play (`tilt`).
 * A limb all but straight says little of which way its hinge lies; the play is what lets its lower
 * bone be on its point all the same.
 */
Ragdoll::Bent Ragdoll::hinged(Bone upper, Bone lower, const Vec3& child, const Vec3& to, const Vec3& axis, Hinge joint) {
  const bool knee = joint == Hinge::knee;
  const std::string_view name = knee ? "knee" : "elbow";
  const Vec3 a = flex.getBone(upper)->localToWorld(flex.getBone(lower)->position.clone());
  // where it would point, in the upper bone
  const Vec3 v = Vec3().subVectors(to, a).normalize().applyQuaternion(turned[upper].clone().invert());
  const Vec3 along = child.clone().normalize(), h = axis.clone().addScaledVector(along, -axis.dot(along)).normalize(), t = Vec3().crossVectors(h, along);
  const double flexed = min(max(atan2(v.dot(t), v.dot(along)) * DEG, knee ? -2.5 : -7), folded(180, name) - 0.01);
  const double bent = folded(flexed, name) / DEG, play = rangeOf(name, "side").max * 0.85;
  // (an elbow's play is read as a turn of the whole forearm, which is the more the further it is folded)
  const double most = (knee || abs(bent) < 1e-3 ? play : (play * sin(abs(bent))) / abs(bent)) / DEG;
  const double off = min(max(asin(min(1, max(-1, v.dot(h)))), -most), most);
  const Vec3 e = along.clone().multiplyScalar(cos(bent)).addScaledVector(t, sin(bent));
  const Vec3 n = e.clone().multiplyScalar(cos(off)).addScaledVector(h, sin(off));
  return {Quat().setFromAxisAngle(h, bent), Quat().setFromUnitVectors(e, n)};
}

/**
 * An upper bone laid along its stick and rolled until the joint under it folds on its own axis (`hinge`, in the
 * bone): the less the limb is folded, the less the fold says, and the more the bone is left as it lay.
 */
Quat& Ragdoll::rolled(Bone upper, const Vec3& child, const Vec3& from, const Vec3& mid, const Vec3& tip, const Vec3& hinge, const Vec3* toes) {
  Quat& U = aim(upper, child, mid);
  Vec3 d = mid.clone().sub(from).normalize();
  Vec3 e = tip.clone().sub(mid).normalize();
  Vec3 n = Vec3().crossVectors(d, e);
  const double bent = n.length(), by = smooth(0.04, 0.16, bent);
  bend = atan2(bent, d.dot(e)) * DEG;
  // (about the way the bone itself lies, which is all but the stick's)
  const Joint* joint = flex.getBone(upper);
  const Vec3 a = joint->parent->localToWorld(joint->position.clone());
  d.copy(mid).sub(a).normalize();
  double roll = 0;
  if (bent > 0.03) {
    n.divideScalar(bent);
    Vec3 b = hinge.clone().applyQuaternion(U);
    b.addScaledVector(d, -b.dot(d)).normalize();
    roll = atan2(Vec3().crossVectors(b, n).dot(d), b.dot(n)) * by;
  }
  // a leg out straight is turned as its foot is: the hip gives most of that
  if (toes && by < 1) {
    e.copy(*toes).sub(tip);
    e.addScaledVector(d, -e.dot(d));
    Vec3 b = Vec3(0, 0, 1).applyQuaternion(U);
    b.addScaledVector(d, -b.dot(d));
    const double flat = min(e.length() / either(toes->distanceTo(tip), 1), b.length());
    if (flat > 0.05) roll += atan2(Vec3().crossVectors(b, e).dot(d), b.dot(e)) * 0.7 * (1 - by) * smooth(0.05, 0.4, flat);
  }
  if (either(roll, 0) != 0) U.premultiply(Quat().setFromAxisAngle(d, roll));
  return U;
}

Lying Ragdoll::lies() {
  auto& P = points;
  if (state == State::off) {
    Each<Vec3> now;
    read(now);
    for (int i = 0; i < COUNT; i++) P[i].at = now[i];
  }
  // the way the chest faces: up, it is on its back
  const Vec3 n = Vec3().crossVectors(P[SH[0]].at.clone().sub(P[SH[1]].at), P[NECK].at.clone().sub(P[CHEST].at));
  const Lying::On on = n.y > 0 ? Lying::back : Lying::front;
  const Str clip = on == Lying::back ? "GetUp" : "GetUpFront";
  // both clips start with the feet where they will stand: on the back the head is behind that spot, on the front ahead of it
  Vec3 d = P[CHEST].at.clone().sub(P[HIPS].at).setY(0);
  if (d.lengthSq() < 1e-6) d.copy(n).setY(0);
  d.normalize().multiplyScalar(on == Lying::back ? -1 : 1);
  const double yaw = atan2(d.x, d.z);
  const ClipPtr up = flex.getClip(clip);
  const KeyframeTrack& track = *std::find_if(up->tracks.begin(), up->tracks.end(), [](const KeyframeTrack& t) { return t.name == "Hips.position"; });
  const V3 hips{track.values[0], track.values[1], track.values[2]};
  Vec3 at(P[HIPS].at.x - (hips[0] * cos(yaw) + hips[2] * sin(yaw)), 0, P[HIPS].at.z - (-hips[0] * sin(yaw) + hips[2] * cos(yaw)));
  at.y = terrain->ground(at.x, at.z, P[HIPS].at.y);
  return {on, at, yaw, clip};
}

void Ragdoll::release(double fade) {
  if (state == State::off) return;
  state = State::out;
  this->fade = fade;
  faded = 0;
  if (fade <= 0) update(0);
}

}  // namespace fx::world
