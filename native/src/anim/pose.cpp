#include "pose.h"
#include "../core/face.h"
#include "gait.h"
#include "limits.h"

namespace fx::anim {
namespace {

const Vec3 AX(1, 0, 0), AY(0, 1, 0), AZ(0, 0, 1);

Vec3 vec(const Toward& v) { return {v[0], v[1], v[2]}; }
/** How much of an arm a reach has where it takes any. */
bool takes(const Reach& r) { return r.mix > 0; }

/** Which way the elbow points where a reach does not say, in the chest's frame: down, a little out and back. */
constexpr V3 ELBOW{0.35, -1, -0.3};
/** How far the forearm turns, and the wrist bends, to lay a hand along a handle (radians). */
constexpr double ROLL = 2;
constexpr double WRIST = 1.2;
/** How far the grip point may come off its place when a hand is turned to the thing it has (`Solver.holds`), reference metres. */
constexpr double LAY_OFF = 0.004;
/** The least bend such a turn leaves an elbow that had as much (radians). */
constexpr double LAY_BENT = 0.45;
/** The most the upper arm is turned for it (radians): the hand is turned to the thing, the arm is not swung round for the hand. */
constexpr double LAY_ARM = 0.7;
/** And the furthest the wrist is moved for it, round the grip point that stays (reference metres). */
constexpr double LAY_WRIST = 0.09;
/** How far the forearm's share of a turn may be moved to ease the wrist of a hand that is turned to its thing (radians). */
constexpr double LAY_SHARE = 0.5;
/** The turn up to which a hand follows the thing it has all the way, and the turn from which it does not follow at all (radians). */
constexpr V2 LAY_MOST{140 * DEG, 175 * DEG};
/** How fast a hand comes round to the thing it has (radians a second). */
constexpr double LAY_RATE = 480 * DEG;
/** And in a blow, with a fist that keeps hold (`GripAim.firm`): a wrist and a forearm that throw a blade round do that. */
constexpr double LAY_BLOW = 1500 * DEG;
/** How often a hand that cannot turn far enough to stand its thing on a spot is moved towards where it can (`Reach.plant`), and how far each time (reference metres). */
constexpr int PLANT_PASSES = 6;
constexpr double PLANT_STEP = 0.04;
/** The curl of fingers hooked into a mouth the hand lies over. */
constexpr double HOOK = 0.6;
/** From where the hand takes a kept thing to the mouth of what keeps it, and how far past its way out it goes before it is all the hand's (metres). */
constexpr double MOUTH = 0.07;
constexpr double CLEAR = 0.3;

/** The two points at which two segments are nearest each other. */
std::pair<Vec3, Vec3> nearest(const Vec3& p1, const Vec3& q1, const Vec3& p2, const Vec3& q2) {
  Vec3 d1 = q1.clone().sub(p1), d2 = q2.clone().sub(p2), r = p1.clone().sub(p2);
  const double a = d1.lengthSq(), e = d2.lengthSq(), f = d2.dot(r), c = d1.dot(r), b = d1.dot(d2), den = a * e - b * b;
  double s = den > 1e-12 && a > 1e-12 ? clamp((b * f - c * e) / den, 0, 1) : 0;
  double t = e > 1e-12 ? (b * s + f) / e : 0;
  if (t < 0) t = 0, s = a > 1e-12 ? clamp(-c / a, 0, 1) : 0;
  else if (t > 1) t = 1, s = a > 1e-12 ? clamp((b - c) / a, 0, 1) : 0;
  return {d1.multiplyScalar(s).add(p1), d2.multiplyScalar(t).add(p2)};
}

}  // namespace

Quat rx(double deg) { return Quat().setFromAxisAngle(AX, deg * DEG); }
Quat ry(double deg) { return Quat().setFromAxisAngle(AY, deg * DEG); }
Quat rz(double deg) { return Quat().setFromAxisAngle(AZ, deg * DEG); }
Quat ypr(double pitch, double yaw, double roll) { return ry(yaw).multiply(rx(pitch)).multiply(rz(roll)); }

const Workplace& Pose::work() const {
  static const Workplace none;
  return workplace ? *workplace : none;
}

Pose& Pose::reset() {
  for (Quat& r : q) r.identity();
  hipsOffset.set(0, 0, 0);
  footL = {}, footR = {};
  curl.L = curl.R = 0.26;
  hook.L = hook.R = 0;
  reachL.reset(), reachR.reset();
  over.L.clear();
  over.R.clear();
  grips.L.reset(), grips.R.reset();
  index.L.reset(), index.R.reset();
  thumb.L.reset(), thumb.R.reset();
  oppose.L = oppose.R = flat.L = flat.R = span.L = span.R = 0;
  carryTurn.reset();
  aside = 0;
  headLevel = 0;
  written.reset();
  return *this;
}

Pose& Pose::keep() {
  if (!written) written = Written{hipsOffset, q[Hips], q[Spine], q[Chest]};
  return *this;
}
Pose& Pose::settleOver() {
  if (!written) return *this;
  const Written& w = *written;
  // (the turn of the chest since, in its own frame: what stands on it takes it back)
  const Quat undo = q[Hips].clone().multiply(q[Spine]).multiply(q[Chest]).invert().multiply(w.Hips.clone().multiply(w.Spine).multiply(w.Chest));
  q[Neck].premultiply(undo);
  for (const Hand s : {L, R}) {
    const Quat& shoulder = q[sided(s, LeftShoulder)];
    q[sided(s, LeftUpperArm)].premultiply(shoulder.clone().invert().multiply(undo).multiply(shoulder));
  }
  return *this;
}

Pose& Pose::fingers(Hands side, double c, Opt<double> i, Opt<double> t) {
  if (side.l) curl.L = c, index.L = i, thumb.L = t;
  if (side.r) curl.R = c, index.R = i, thumb.R = t;
  return *this;
}
Pose& Pose::hand(Hands side, double o, double f, double s) {
  if (side.l) oppose.L = o, flat.L = f, span.L = s;
  if (side.r) oppose.R = o, flat.R = f, span.R = s;
  return *this;
}
Pose& Pose::grip(Hand side, const GripAim& aim) {
  grips[side] = aim;
  return *this;
}

Pose& Pose::hips(double x, double y, double z, double pitch, double yaw, double roll) {
  hipsOffset.set(x, y, z);
  q[Hips] = ypr(pitch, yaw, roll);
  return *this;
}
Pose& Pose::spine(double pitch, double yaw, double roll) {
  q[Spine] = q[Chest] = ypr(pitch * 0.5, yaw * 0.5, roll * 0.5);
  return *this;
}
Pose& Pose::head(double pitch, double yaw, double roll) {
  q[Neck] = ypr(pitch * 0.4, yaw * 0.4, roll * 0.4);
  q[Head] = ypr(pitch * 0.6, yaw * 0.6, roll * 0.6);
  return *this;
}
Pose& Pose::arm(Hand side, const ArmPose& a) {
  const double s = side == L ? 1 : -1;
  q[sided(side, LeftUpperArm)] = ry(-s * a.fwd).multiply(rx(-a.swing)).multiply(rz(s * a.raise)).multiply(rx(-a.twist));
  q[sided(side, LeftLowerArm)] = ry(-s * a.elbow);
  q[sided(side, LeftShoulder)] = rz(s * a.shrug);
  const V3& w = a.wrist;
  q[sided(side, LeftHand)] = rz(-s * w[0]).multiply(ry(-s * w[1])).multiply(rx(-w[2]));
  return *this;
}
Pose& Pose::reach(Hand side, const Reach& r) {
  reachOf(side) = r;
  return *this;
}
Pose& Pose::reachOver(Hand side, const Reach& r) {
  over[side].push_back(r);
  return *this;
}
Pose& Pose::foot(Hand side, const FootPose& f) {
  footOf(side) = f;
  return *this;
}

Pose& Pose::mirror() {
  const auto flip = [](Quat r) { return Quat(r.x, -r.y, -r.z, r.w); };
  for (int i = 0; i < BONE_COUNT; i++) {
    const Bone b = static_cast<Bone>(i), twin = mirrorBone(b);
    if (twin == b) q[b] = flip(q[b]);
    else if (startsWith(boneName(b), "Left")) {
      const Quat was = q[b];
      q[b] = flip(q[twin]);
      q[twin] = flip(was);
    }
  }
  hipsOffset.x = -hipsOffset.x;
  std::swap(footL, footR);
  footL.x = -footL.x;
  footR.x = -footR.x;
  const auto change = [](auto& o) { std::swap(o.L, o.R); };
  change(curl), change(hook), change(index), change(thumb), change(oppose), change(flat), change(span), change(over), change(grips);
  std::swap(reachL, reachR);
  // a place in a kept thing's own axes: the thing is not mirrored, so its own left changes sides
  const auto there = [](Reach& r) {
    if (r.space == Space::carry) r.at[0] = -r.at[0];
    else if (r.tip) r.tip[0] = -r.tip[0];
  };
  if (reachL) there(*reachL);
  if (reachR) there(*reachR);
  for (Reach& r : over.L) there(r);
  for (Reach& r : over.R) there(r);
  if (carryTurn) carryTurn = CarryTurn{mirrorBone(carryTurn->bone), flip(carryTurn->q)};
  const auto way = [](Toward& v) { if (v.isAt()) v[0] = -v[0]; };
  for (const Hand side : {L, R}) if (Opt<GripAim>& g = grips[side]) way(g->up), way(g->fwd), way(g->free), way(g->face);
  return *this;
}

Threaded threaded(const Vec3& at, const Quat& q, const V3& pull, const Vec3& g, double K) {
  Vec3 back(-pull[0], -pull[1], -pull[2]);
  const double len = back.length() * K;
  Vec3 to = at.clone().sub(g);
  if (len < 1e-6) return {q, 1 - smoothstep(MOUTH * K, (MOUTH + CLEAR) * K, to.length())};
  back.normalize().applyQuaternion(q);
  const double far = to.addScaledVector(back, MOUTH * K).length();
  const Quat lie = far > 1e-6 ? Quat().setFromUnitVectors(back, to.multiplyScalar(1 / far)).multiply(q) : q;
  return {lie, 1 - smoothstep(len + MOUTH * K, len + (MOUTH + CLEAR) * K, far)};
}

Quat basisQuat(const Vec3& x, const Vec3& y, const Vec3& z) {
  // rotation matrix columns → quaternion
  const double m00 = x.x, m01 = y.x, m02 = z.x, m10 = x.y, m11 = y.y, m12 = z.y, m20 = x.z, m21 = y.z, m22 = z.z;
  const double tr = m00 + m11 + m22;
  Quat q;
  if (tr > 0) {
    const double s = 0.5 / sqrt(tr + 1);
    q.set((m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s);
  } else if (m00 > m11 && m00 > m22) {
    const double s = 2 * sqrt(1 + m00 - m11 - m22);
    q.set(0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s);
  } else if (m11 > m22) {
    const double s = 2 * sqrt(1 + m11 - m00 - m22);
    q.set((m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s);
  } else {
    const double s = 2 * sqrt(1 + m22 - m00 - m11);
    q.set((m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s);
  }
  return q.normalize();
}

Quat aimGrip(const GripAim& aim, const Quat& held, const Vec3& other, Hand side, const Vec3* eye) {
  // (on the flat of the hand a thing is a quarter turn round from how a fist has it: its face where the palm faces)
  const Quat nat = aim.flat != 0 ? held.clone().multiply(Quat().setFromAxisAngle(AY, (side == L ? -1 : 1) * (PI / 2) * clamp(aim.flat, 0, 1))) : held;
  const auto turned = [&](const Vec3* to) -> Quat {
    const auto freed = [&](Vec3 v) { return v.lerp(vec(aim.free).normalize(), clamp(aim.freed, 0, 1)).normalize(); };
    const auto dir = [&](const Toward& v) -> Opt<Vec3> {
      switch (v.word) {
        case Toward::none: return {};
        case Toward::eye: case Toward::mouth:
          if (!to) return {};
          return aim.free ? freed(to->clone().normalize()) : to->clone().normalize();
        case Toward::other: return aim.free ? freed(other) : other;
        default: return vec(v).normalize();
      }
    };
    Opt<Vec3> up = dir(aim.up), fwd = dir(aim.fwd);
    Quat q = nat;
    if (up && fwd) {
      if (aim.lead == "fwd") up->addScaledVector(*fwd, -up->dot(*fwd)).normalize();
      else fwd->addScaledVector(*up, -fwd->dot(*up)).normalize();
      q.setFromRotationMatrix(Mat4().makeBasis(Vec3().crossVectors(*up, *fwd), *up, *fwd));
    } else if (up) q.setFromUnitVectors(AY.clone().applyQuaternion(nat), *up).multiply(nat);
    else if (fwd) q.setFromUnitVectors(AZ.clone().applyQuaternion(nat), *fwd).multiply(nat);
    return q;
  };
  Quat q = turned(eye);
  // a dial over the fist: it is the dial that faces the eye, and where the dial is depends on how the thing is turned
  // (only what the dial is off to the side of the line that is turned to the eye is taken from the way there: how far along that line it is
  // changes nothing of where the line points, and taken off as well it leaves next to nothing to aim by where the dial is at the eye)
  const bool yEye = aim.up.word == Toward::eye || aim.up.word == Toward::mouth;
  if (eye && aim.face) for (int i = 0; i < 6; i++) {
    const Vec3 to = Vec3(aim.face[0], yEye ? 0 : aim.face[1], yEye ? aim.face[2] : 0).applyQuaternion(q).negate().add(*eye);
    q = turned(&to);
  }
  return nat.clone().slerp(q, clamp(aim.mix, 0, 1));
}

Quat& firmly(Quat& q, const Quat& held) {
  const Quat off = held.clone().invert().multiply(q);
  const Quat lean = Quat().setFromUnitVectors(AY, AY.clone().applyQuaternion(off)), about = lean.clone().invert().multiply(off);
  const auto less = [](Quat a, double most) {
    const double by = a.angleTo(Quat());
    return by > most ? a.slerp(Quat(), 1 - most / by) : a;
  };
  return q.copy(held).multiply(less(lean, FIRM.lean)).multiply(less(about, FIRM.turn));
}

Solver::Solver(const Rig& rig, bool posture, Opt<CarryPlace> carry) : rig(rig), carry(std::move(carry)) {
  stoop = posture ? clamp(rig.params.stoop, 0, 1) : 0;
  K = rig.K;
  legLen = rig.dims.legU + rig.dims.legL;
  toesY = rig.joints[LeftToes].y;
  for (int i = 0; i < BONE_COUNT; i++) {
    const Bone parent = parentOf(static_cast<Bone>(i));
    off[i] = rig.joints[i];
    if (parent != NO_BONE) off[i].sub(rig.joints[parent]);
  }
  eye = eyeOf(rig).sub(rig.joints[Head]);
  lips = mouthOf(rig).sub(rig.joints[Head]);
}

/** A point of a hand from its wrist, on the hand bone and in the solver's lengths: its grip point, or where it pinches a thing, and `tip` on from there. */
Vec3 Solver::handPoint(Hand side, bool pinch, const Toward& tip) {
  Opt<Points>& h = points[side];
  if (!h) {
    GripFrame g = gripFrame(rig, side);
    h = Points{g.position.multiplyScalar(1 / K), g.quaternion, {}};
  }
  if (pinch && !h->pinch) h->pinch = Vec3(pinchedHand(rig, side).at).multiplyScalar(1 / K);
  Vec3 from = pinch ? *h->pinch : Vec3();
  if (tip) from.add(vec(tip).multiplyScalar(1 / K));
  return from.applyQuaternion(h->turn).add(h->grip);
}

namespace {

/** The turn of the upper arm and the bend of the elbow that put a wrist at a point, and where the wrist then is. */
struct Bent { Quat upperW; double flex; Vec3 wrist; };
/** An arm bent for a hand that has a turn of its own, and how far the forearm is turned under it. */
struct Turned { Bent got; Quat handW; double roll; };
/** A turn shared between the elbow's bone and the wrist's, and what is left that no wrist does. */
struct Shared { Quat ql, qh; double strain; };
/** An arm as it is posed by now: its joints and its grip point. */
struct ArmAt { Vec3 root, elbow, wrist; Quat handW; Vec3 grip; };

/** What the arms are solved against: the trunk, which is final by then. */
struct Trunk {
  Vec3 hipsP;
  Quat hipsQ, chestQ;
  Vec3 chestP;
  /** The chest as the clip wrote it, for hands that are out at something, and how far they are that. */
  Opt<Placed> was;
  double away = 0;
  /** Where the clip's thing is kept, and the other hand's own. */
  Opt<Placed> kept, keptToo;
};

}  // namespace

/** Arms sent to a point: two-bone IK from the shoulder to the wrist. One arm in one frame. */
struct Solver::Arm {
  Solver& solver;
  Pose& p;
  const Trunk& in;
  const Hand side;
  const double s;
  const bool right;
  /** The hand's grips are on something: turned by a thing, and not to be turned again. */
  bool took = false;
  /** How much of the hand is still at what is kept, of a reach that went there. */
  double still = 1;
  Quat posed, shoulderW;
  Vec3 root;
  double L1, L2;

  Quat& q(Bone left) const { return p.q[sided(side, left)]; }
  const Vec3& off(Bone left) const { return solver.off[sided(side, left)]; }

  Arm(Solver& solver, Pose& p, const Trunk& in, Hand side) : solver(solver), p(p), in(in), side(side), s(side == L ? 1 : -1), right(side == R) {
    posed = q(LeftHand);  // the wrist as `arm` gave it
    shoulderW = in.chestQ.clone().multiply(q(LeftShoulder));
    root = in.chestP.clone().add(off(LeftShoulder).clone().applyQuaternion(in.chestQ)).add(off(LeftUpperArm).clone().applyQuaternion(shoulderW));
    L1 = off(LeftLowerArm).length();
    L2 = off(LeftHand).length();
  }

  ArmAt now() const {
    const Quat shoulderW = in.chestQ.clone().multiply(q(LeftShoulder));
    const Vec3 root = in.chestP.clone().add(off(LeftShoulder).clone().applyQuaternion(in.chestQ)).add(off(LeftUpperArm).clone().applyQuaternion(shoulderW));
    const Quat upperW = shoulderW.clone().multiply(q(LeftUpperArm)), lowerW = upperW.clone().multiply(q(LeftLowerArm)), handW = lowerW.clone().multiply(q(LeftHand));
    const Vec3 elbow = root.clone().add(off(LeftLowerArm).clone().applyQuaternion(upperW)), wrist = elbow.clone().add(off(LeftHand).clone().applyQuaternion(lowerW));
    return {root, elbow, wrist, handW, wrist.clone().add(solver.handPoint(side, false).applyQuaternion(handW))};
  }

  Vec3 point(const Reach& r) const {
    Vec3 target(r.at[0] * s, r.at[1], r.at[2]);
    switch (r.space.name) {
      case Space::hips: target.applyQuaternion(in.hipsQ).add(in.hipsP); break;
      case Space::chest: case Space::body: {
        const bool chest = r.space == Space::chest;
        Opt<Vec3> then;
        if (in.was && in.away > 0) then = target.clone().applyQuaternion(chest ? in.was->q : Quat()).add(in.was->at);
        if (chest) target.applyQuaternion(in.chestQ);
        target.add(in.chestP);
        if (then) target.lerp(*then, in.away);
        break;
      }
      case Space::head: case Space::eye: case Space::mouth: case Space::view: {
        const Quat neckW = in.chestQ.clone().multiply(p.q[Neck]);
        const Quat headW = neckW.clone().multiply(p.q[Head]);
        const Vec3 headP = in.chestP.clone().add(solver.off[Neck].clone().applyQuaternion(in.chestQ)).add(solver.off[Head].clone().applyQuaternion(neckW));
        if (r.space == Space::eye) target.add(solver.eye.clone().setX(solver.eye.x * s));
        else if (r.space == Space::mouth) target.add(solver.lips);
        if (r.space == Space::view) target.add(solver.eye.clone().setX(0).applyQuaternion(headW)).add(headP);
        else target.applyQuaternion(headW).add(headP);
        break;
      }
      default: break;
    }
    return target;
  }

  /** The turn of the upper arm and the bend of the elbow that put the wrist at a point. */
  Bent bend(const Vec3& goal, const V3& e) const {
    const Vec3 to = goal.clone().sub(root);
    // (an elbow folds so far and no further)
    const double dist = clamp(to.length(), limiting.on ? leastReach(L1, L2, rangeOf("elbow", "flex").max) : abs(L1 - L2) + 0.02, (L1 + L2) * 0.999);
    const Vec3 dir = to.clone().normalize();
    const Quat chestInv = in.chestQ.clone().invert();
    // the elbow is where the reach says, swung round the line from shoulder to wrist as far as the upper arm would otherwise be wrung in its socket
    double swivel = 0;
    for (int pass = 0;; pass++) {
      Vec3 pole = Vec3(e[0] * s, e[1], e[2]).applyQuaternion(in.chestQ);
      pole.addScaledVector(dir, -pole.dot(dir));
      if (pole.lengthSq() < 1e-6) pole.set(0, -1, 0).addScaledVector(dir, dir.y);
      pole.normalize();
      if (swivel != 0) pole.applyAxisAngle(dir, swivel);
      const double cosA = clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1);
      const Vec3 upper = dir.clone().multiplyScalar(cosA).addScaledVector(pole, sqrt(1 - cosA * cosA));
      const Vec3 fore = dir.clone().multiplyScalar(dist).addScaledVector(upper, -L1).normalize();
      // the arm runs along its own x; the elbow folds the forearm towards z
      const Vec3 x = upper.clone().multiplyScalar(s);
      Vec3 z = fore.clone().addScaledVector(upper, -fore.dot(upper));
      if (z.lengthSq() < 1e-8) z.copy(pole).negate();
      z.normalize();
      const Vec3 y = Vec3().crossVectors(z, x).normalize();
      const Quat upperW = basisQuat(x, y, z);
      const double wrung = limiting.on && pass < 3 ? shoulderWrung(chestInv.clone().multiply(upperW), right) : 0;
      if (abs(wrung) > 0.05) {
        swivel += s * wrung * DEG;
        continue;
      }
      return {upperW, acos(clamp(upper.dot(fore), -1, 1)), root.clone().addScaledVector(upper, L1).addScaledVector(fore, L2)};
    }
  }
  static V3 elbowOf(const Reach& r) { return r.elbow ? r.elbow.v : ELBOW; }
  Bent bend(const Vec3& goal, const Reach& r) const { return bend(goal, elbowOf(r)); }
  Quat flexed(const Bent& got) const { return Quat().setFromAxisAngle(AY, -s * got.flex); }

  /**
   * Where the wrist goes: where the reach says, or where that leaves the hand's grip point or its pinch on the spot. The hand turns
   * with the forearm, so the arm is solved again with the wrist moved by what the point was off, until it is there.
   */
  Vec3 wristOf(const Reach& r) const {
    const Vec3 goal = point(r);
    if (r.point == HandPoint::wrist) return goal;
    const Vec3 local = solver.handPoint(side, r.point == HandPoint::pinch, r.tip);
    Vec3 wrist = goal;
    for (int i = 0; i < 8; i++) {
      const Bent got = bend(wrist, r);
      const Quat handW = got.upperW.clone().multiply(flexed(got)).multiply(rx(-r.roll)).multiply(posed);
      wrist.copy(goal).sub(local.clone().applyQuaternion(handW));
    }
    return wrist;
  }
  /** How far a reach turns the hand to the handle of the clip's thing. */
  double turnOf(const Reach& r) const { return in.kept && solver.carry ? clamp(orElse(r.hand, r.space == Space::carry ? 1 : 0), -1, 1) : 0; }

  /** What of a turn is one about a forearm that lies along `along`. */
  static double about(Quat& all, const Vec3& along) {
    if (all.w < 0) all.set(-all.x, -all.y, -all.z, -all.w);
    return 2 * atan2(all.x * along.x + all.y * along.y + all.z * along.z, all.w);
  }

  /**
   * A hand that takes the handle: the forearm turns it round to it and the wrist bends the rest of the way, as
   * far as each goes. At the thing's place it is the grip point that goes to the spot, so the wrist is moved
   * by what the grip point is off.
   */
  Turned taking(const Reach& r, double hand) {
    took = true;
    // (each hand to its own, of a clip that takes two)
    const auto& other = solver.carry->other;
    const bool too = other && other->hand == side;
    const Placed& kept = too ? *in.keptToo : *in.kept;
    const Kept& own = too ? other->kept : solver.carry->kept;
    const GripFrame& g = solver.carry->grips[side];
    const V3& pull = own.pull;
    const bool inside = own.inside && hand > 0;
    const double turn = abs(hand);
    Opt<Vec3> base;
    if (r.space == Space::carry) base = Vec3(r.at[0], r.at[1], r.at[2]).applyQuaternion(kept.q).add(kept.at);
    const Vec3 way = Vec3(pull).applyQuaternion(kept.q);
    Vec3 off;
    Quat handW;
    Bent got = bend(base ? *base : point(r), r);
    double roll = 0;
    const auto offOf = [&] { return g.position.clone().multiplyScalar(1 / solver.K).applyQuaternion(handW); };
    for (int i = 0; i < 6; i++) {
      const Quat lowerW = got.upperW.clone().multiply(flexed(got));
      handW = lowerW.clone().multiply(posed);
      if (i == 0) off = offOf();
      const Threaded lie = threaded(kept.at, kept.q, pull, got.wrist.clone().add(off));
      const Vec3 want = Vec3(0, either(sign(hand), 1), 0).applyQuaternion(lie.q);
      // the whole turn wanted of the hand: the handle along the fist, and the wrist on the side it is to come from
      Quat all = Quat().setFromUnitVectors(AY.clone().applyQuaternion(handW.clone().multiply(g.quaternion)), want);
      if (r.from || inside) {
        // in a pocket the place says which way the palm faces too: the wrist is where a hand lying in it has it
        Vec3 from = r.from.word == Toward::arm ? Vec3(-s, 0, 0).applyQuaternion(lowerW)
          : r.from ? Vec3(r.from[0] * s, r.from[1], r.from[2]).applyQuaternion(in.chestQ)
          : g.position.clone().negate().applyQuaternion(g.quaternion.clone().invert().premultiply(lie.q));
        from.addScaledVector(want, -from.dot(want));
        Vec3 has = g.position.clone().negate().applyQuaternion(all.clone().multiply(handW));
        has.addScaledVector(want, -has.dot(want));
        if (from.lengthSq() > 1e-8 && has.lengthSq() > 1e-12) all.premultiply(Quat().setFromAxisAngle(want, atan2(Vec3().crossVectors(has, from).dot(want), has.dot(from))));
      }
      all.slerp(Quat(), 1 - turn * lie.near);
      // the forearm takes what of it is a turn about itself, the wrist the rest
      const Vec3 along = AX.clone().applyQuaternion(lowerW);
      const double round = about(all, along);
      roll = clamp(round, -ROLL, ROLL);
      const Quat turned = Quat().setFromAxisAngle(along, roll);
      Quat rest = all.multiply(turned.clone().invert());
      const double angle = 2 * acos(clamp(abs(rest.w), 0, 1));
      if (angle > WRIST) rest.slerp(Quat(), 1 - WRIST / angle);
      handW.premultiply(turned).premultiply(rest);
      // no further than a forearm turns and a wrist bends: the hand is then not quite along the handle, and the wrist is solved for where that leaves the grip
      if (limiting.on) hold(got, handW, roll);
      off = offOf();
      if (!base) continue;
      // no further out than the arm can follow
      double out = clamp(r.out, 0, 1);
      if (out > 0 && way.lengthSq() > 1e-8) {
        const Vec3 from = base->clone().sub(off).sub(root);
        const double far = (L1 + L2) * 0.985;
        const double a = way.lengthSq(), b = 2 * from.dot(way), c = from.lengthSq() - far * far;
        // where its way leaves the arm's reach, or, should it never come within it, where it passes nearest
        const double disc = b * b - 4 * a * c;
        out = min(out, max(0, (disc > 0 ? -b + sqrt(disc) : -b) / (2 * a)));
      }
      got = bend(base->clone().addScaledVector(way, out).sub(off), r);
    }
    return {got, handW, roll};
  }
  /** A hand held to what a forearm turns and a wrist bends; tells whether that moved it. */
  bool hold(const Bent& got, Quat& handW, double& roll) const {
    Quat ql = flexed(got).multiply(Quat().setFromAxisAngle(AX, roll / 2));
    Quat local = got.upperW.clone().multiply(ql).invert().multiply(handW);
    if (!clampForearm(right, ql, local)) return false;
    roll = 2 * forearmTurn(ql) * DEG;
    handW = got.upperW.clone().multiply(ql).multiply(local);
    return true;
  }

  /** A hand whose own line is laid along a way (`Reach.along`): turned to it as far as forearm and wrist go, the wrist solved again for the point that is sent. */
  Turned aiming(const Reach& r) {
    took = true;
    const Vec3 goal = point(r), local = solver.handPoint(side, r.point == HandPoint::pinch, r.tip);
    const Quat turn = solver.points[side]->turn;
    Vec3 want = Vec3(r.along[0] * s, r.along[1], r.along[2]).normalize();
    switch (r.space.name) {
      case Space::hips: want.applyQuaternion(in.hipsQ); break;
      case Space::head: case Space::eye: case Space::mouth: want.applyQuaternion(in.chestQ.clone().multiply(p.q[Neck]).multiply(p.q[Head])); break;
      case Space::world: case Space::body: break;
      default: want.applyQuaternion(in.chestQ);
    }
    Quat handW;
    Bent got = bend(goal, r);
    double roll = 0;
    for (int i = 0; i < 8; i++) {
      const Quat lowerW = got.upperW.clone().multiply(flexed(got));
      handW = lowerW.clone().multiply(rx(-r.roll)).multiply(posed);
      Quat all = Quat().setFromUnitVectors(AY.clone().applyQuaternion(handW.clone().multiply(turn)), want);
      // the forearm takes what of it is a turn about itself, the wrist the rest
      const double round = about(all, AX.clone().applyQuaternion(lowerW));
      roll = clamp(round - r.roll * DEG, -ROLL, ROLL);
      handW.premultiply(all);
      if (limiting.on) hold(got, handW, roll);
      got = bend(goal.clone().sub(local.clone().applyQuaternion(handW)), r);
    }
    return {got, handW, roll};
  }

  /** A hand with a thing stiff in it whose foot stands on a spot (`Reach.plant`): the wrist a fixed way from the spot, the hand turned to point the thing at it. */
  Turned planting(const Reach& r) {
    took = true;
    const Reach::Plant& plant = *r.plant;
    const Vec3 tip(plant.tip[0] * s, plant.tip[1], plant.tip[2]);
    Vec3 spot(plant.at[0] * s, plant.at[1], plant.at[2]);
    if (plant.rel) spot.add(point(r));
    const double length = tip.length(), far = (L1 + L2) * 0.997;
    Vec3 wrist = point(r).sub(spot);
    if (wrist.lengthSq() < 1e-8) wrist.set(0, 1, 0);
    wrist.setLength(length).add(spot);
    for (int pass = 0;; pass++) {
      if (wrist.distanceTo(root) > far) {
        // further than the arm goes: the nearest place on the circle where the arm at its length and the thing on its spot meet
        Vec3 axis = spot.clone().sub(root);
        const double D = axis.length();
        axis.normalize();
        const double a = clamp((far * far - length * length + D * D) / (2 * D), -far, far);
        Vec3 out = wrist.clone().sub(root);
        out.addScaledVector(axis, -out.dot(axis));
        if (out.lengthSq() < 1e-10) out.set(0, 0, 1).addScaledVector(axis, -axis.z);
        wrist.copy(root).addScaledVector(axis, a).addScaledVector(out.normalize(), sqrt(max(0, far * far - a * a)));
      }
      const Bent got = bend(wrist, r);
      const Quat lowerW = got.upperW.clone().multiply(flexed(got));
      Quat handW = lowerW.clone().multiply(rx(-r.roll)).multiply(posed);
      const Vec3 want = spot.clone().sub(got.wrist).normalize();
      Quat all = Quat().setFromUnitVectors(tip.clone().applyQuaternion(handW).normalize(), want);
      if (plant.fwd) {
        // and about itself, its front to where the chest faces
        Vec3 has = Vec3(plant.fwd[0] * s, plant.fwd[1], plant.fwd[2]).applyQuaternion(handW).applyQuaternion(all);
        Vec3 to = AZ.clone().applyQuaternion(in.chestQ);
        has.addScaledVector(want, -has.dot(want));
        to.addScaledVector(want, -to.dot(want));
        if (has.lengthSq() > 1e-8 && to.lengthSq() > 1e-8) all.premultiply(Quat().setFromAxisAngle(want, atan2(Vec3().crossVectors(has, to).dot(want), has.dot(to))));
      }
      // the forearm takes what of it is a turn about itself, the wrist the rest
      const double round = about(all, AX.clone().applyQuaternion(lowerW));
      double roll = clamp(round - r.roll * DEG, -ROLL, ROLL);
      handW.premultiply(all);
      // No further than a forearm turns and a wrist bends. The thing stays on its spot and the hand gives: the
      // wrist goes to where the thing stands there as the hand can hold it, and the arm is bent to that.
      if (!limiting.on || !hold(got, handW, roll) || pass == PLANT_PASSES) return {got, handW, roll};
      // (a little at a time: a long thing has the wrist far off for a small turn)
      const Vec3 way = spot.clone().sub(tip.clone().applyQuaternion(handW)).sub(got.wrist);
      wrist.copy(got.wrist).addScaledVector(way, min(1, PLANT_STEP / max(way.length(), 1e-6))).sub(spot).setLength(length).add(spot);
    }
  }

  /**
   * A hand that is turned as it is in the world, on an arm that is bent as it is: how much of the forearm's turn
   * the elbow's bone has and how much the wrist's. The hand is the same for any share, the wrist is not: the
   * forearm under it is turned, from the turn it would have had, as far as leaves the wrist a bend a wrist has.
   */
  Shared shared(const Bent& got, const Quat& handW, double roll) const {
    Quat ql, qh;
    const auto split = [&](double r) {
      ql = flexed(got).multiply(Quat().setFromAxisAngle(AX, r / 2));
      qh = got.upperW.clone().multiply(ql).invert().multiply(handW);
    };
    split(roll);
    double strain = limiting.on ? wristStrain(right, ql, qh) : 0;
    // (a hundredth of a degree is none: a wrist that has been eased to the end of its range is at it, not past it)
    for (double step = 0.4; strain > 0.01 && step > 0.0005;) {
      Opt<V2> best;
      for (const double r : {roll - step, roll + step}) {
        if (!(abs(r) <= ROLL)) continue;
        split(r);
        const V2 now{wristStrain(right, ql, qh), r};
        if (!best || now[0] < (*best)[0] || (now[0] == (*best)[0] && abs(now[1]) < abs((*best)[1]))) best = now;
      }
      if (best && (*best)[0] < strain - 0.01) strain = (*best)[0], roll = (*best)[1];
      else step /= 2;
    }
    split(roll);
    return {ql, qh, strain > 0.01 ? strain : 0};
  }
  void set(const Quat& upperW, const Quat& ql, const Quat& qh, double mix) const {
    q(LeftUpperArm).slerp(shoulderW.clone().invert().multiply(upperW), mix);
    q(LeftLowerArm).slerp(ql, mix);
    q(LeftHand).slerp(qh, mix);
  }
  void set(const Turned& t, double mix) const {
    const Shared h = shared(t.got, t.handW, t.roll);
    set(t.got.upperW, h.ql, h.qh, mix);
  }

  /** The reaches of the clip, solved: the wrist where they send it. */
  void send() {
    List<Reach> list;
    if (const Opt<Reach>& first = p.reachOf(side); first && takes(*first)) list.push_back(*first);
    for (const Reach& r : p.over[side]) if (takes(r)) list.push_back(r);
    if (list.empty()) return;
    const auto lies = [](const Reach& r) { return r.along && r.point != HandPoint::wrist; };
    if (list.size() == 1) {
      const Reach& r = list[0];
      if (r.plant) return set(planting(r), 1);
      const double mix = clamp(r.mix, 0, 1), hand = turnOf(r);
      if (r.space == Space::carry || hand != 0) {
        if (in.kept && solver.carry) set(taking(r, hand), mix);
        return;
      }
      if (lies(r)) return set(aiming(r), mix);
      const Bent got = bend(wristOf(r), r);
      const Quat qu = shoulderW.clone().invert().multiply(got.upperW);
      // the turn of the forearm is shared between the elbow and the wrist, as the two bones in there share it
      const Quat half = rx(-r.roll * 0.5 * mix);
      const Quat ql = flexed(got).multiply(half);
      q(LeftUpperArm).slerp(qu, mix);
      q(LeftLowerArm).slerp(ql, mix);
      q(LeftHand).premultiply(half);
      return;
    }
    // one reach laid over another: the wrist goes from the one's place to the other's, and the arm is solved once
    // for where it is between them (turning the joints from one answer to the other would swing the elbow about)
    Vec3 goal, pole;
    struct Had { Opt<Quat> handW; double roll, t; };
    List<Had> hands;
    double weight = 0, there = 0;
    bool any = false;
    for (const Reach& r : list) {
      const double mix = clamp(r.mix, 0, 1), hand = turnOf(r);
      const bool handle = r.space == Space::carry || hand != 0;
      if (handle && !(in.kept && solver.carry)) continue;
      Opt<Turned> got;
      if (handle) got = taking(r, hand);
      else if (lies(r)) got = aiming(r);
      weight += mix - weight * mix;
      there += ((r.space == Space::carry ? 1 : abs(hand)) - there) * mix;
      any = any || handle;
      const double t = mix / weight;
      goal.lerp(got ? got->got.wrist : wristOf(r), t);
      pole.lerp(Vec3(elbowOf(r)), t);
      hands.push_back({got ? Opt<Quat>(got->handW) : Opt<Quat>(), r.roll, t});
    }
    if (weight <= 0) return;
    if (any) still = there;
    const Bent got = bend(goal, pole.toArray());
    const Quat lowerW = got.upperW.clone().multiply(flexed(got));
    Quat handW;
    for (const Had& h : hands) handW.slerp(h.handW ? *h.handW : lowerW.clone().multiply(rx(-h.roll)).multiply(posed), h.t);
    const Quat rel = lowerW.clone().invert().multiply(handW).multiply(posed.clone().invert());
    Shared h = shared(got, handW, clamp(2 * atan2(rel.x * sign(either(rel.w, 1)), abs(rel.w)), -ROLL, ROLL));
    // what is left is taken off the wrist: the hand is then not quite as the places had it (it is between them, on nothing)
    if (h.strain > 0) clampForearm(right, h.ql, h.qh);
    set(got.upperW, h.ql, h.qh, weight);
  }

  /**
   * A hand with a thing the clip aims is turned to it, once both arms are where the clip has them (`holds`)
   * (not one that has the thing on its flat: there the clip has laid the palm under it).
   */
  bool lays() const { return solver.holds[side] && (aims() || solver.laid[side]); }
  bool aims() const { return p.grips[side] && p.grips[side]->flat == 0; }
  void lay(const Arm& otherArm) {
    const Opt<Quat> was = solver.laid[side];
    solver.laid[side].reset();
    if (took && !(p.grips[side] && p.grips[side]->firm && still < 1)) return;
    GripAim aim;
    if (aims()) aim = *p.grips[side];
    else aim.mix = 0;
    const Vec3 local = solver.handPoint(side, false);
    const Quat turn = solver.points[side]->turn;
    const ArmAt now = this->now();
    const Vec3 other = otherArm.now().grip.sub(now.grip).normalize();
    const auto to = [&](Toward::Word word) { return aim.up.word == word || aim.fwd.word == word; };
    Opt<Vec3> face;
    if (to(Toward::eye) || to(Toward::mouth)) {
      const Quat neckW = in.chestQ.clone().multiply(p.q[Neck]), headW = neckW.clone().multiply(p.q[Head]);
      face = to(Toward::eye) ? solver.eye.clone().setX(solver.eye.x * s) : solver.lips;
      face->applyQuaternion(headW).add(in.chestP).add(solver.off[Neck].clone().applyQuaternion(in.chestQ)).add(solver.off[Head].clone().applyQuaternion(neckW)).sub(now.grip).multiplyScalar(solver.K);
    }
    // the hand that has the thing as the clip wants it, in the fist or on the flat of the hand
    Quat want = aimGrip(aim, now.handW.clone().multiply(turn), other, side, face ? &*face : nullptr);
    if (aim.flat != 0) want.multiply(Quat().setFromAxisAngle(AY, s * (PI / 2) * clamp(aim.flat, 0, 1)));
    want.multiply(turn.clone().invert());
    // a turn a hand can make is made whole; one it cannot (half way round and more: a blade swung back over the shoulder,
    // a thing still in what keeps it) is left to the fist, and between the two it is shared, so that nothing jumps
    const double far = now.handW.angleTo(want);
    // (and on an arm that is nearly straight the hand is left as it is: see `LAY_BENT`)
    const double bent = now.elbow.clone().sub(now.root).angleTo(now.wrist.clone().sub(now.elbow));
    want = now.handW.clone().slerp(want, (took ? 1 - still : 1) * (1 - clamp(aim.stowed, 0, 1)) * (1 - smoothstep(LAY_MOST[0], LAY_MOST[1], far)) * smoothstep(LAY_BENT * 0.6, LAY_BENT * 1.4, bent));
    // the elbow stays on the side it is
    const Vec3 e = now.elbow.clone().sub(now.root).applyQuaternion(in.chestQ.clone().invert());
    const V3 pole{e.x * s, e.y, e.z};
    const Quat handInv = now.handW.clone().invert(), lowerNow = now.handW.clone().multiply(q(LeftHand).clone().invert()), lowerInv = lowerNow.clone().invert();
    const Quat upperNow = shoulderW.clone().multiply(q(LeftUpperArm));
    struct Lain { Bent got; Quat ql, qh; bool over; };
    const auto lie = [&](const Quat& to, double k) -> Lain {
      const Quat hand = now.handW.clone().slerp(to, k);
      Quat handW = hand, ql, qh;
      // (the forearm's turn goes on from the one it has by what the hand is turned about it: worked out afresh it would
      // come out the other way round where the hand is half a turn from the forearm)
      const Quat more = lowerInv.clone().multiply(hand).multiply(handInv).multiply(lowerNow);
      const double near = 2 * forearmTurn(q(LeftLowerArm)) * DEG + 2 * atan2(more.x * sign(either(more.w, 1)), abs(more.w));
      Bent got;
      bool over = false;
      for (int i = 0; i < 4; i++) {
        got = bend(now.grip.clone().sub(local.clone().applyQuaternion(handW)), pole);
        // (the hand's turn about the forearm as the arm is bent now, on the side of the whole turn that `near` is)
        const Quat rel = got.upperW.clone().multiply(flexed(got)).invert().multiply(hand);
        const double turn = 2 * atan2(rel.x, rel.w);
        const double roll = clamp(turn + 2 * PI * round((near - turn) / (2 * PI)), -ROLL, ROLL);
        const Shared part = shared(got, hand, roll);
        ql = part.ql, qh = part.qh;
        // (a wrist eased by turning the forearm a long way round under the hand is another hold of the thing, not this one come further)
        over = limiting.on && (clampForearm(right, ql, qh, true, 0) || abs(2 * forearmTurn(part.ql) * DEG - roll) > LAY_SHARE);
        handW = got.upperW.clone().multiply(ql).multiply(qh);
      }
      // (nor is the arm drawn out straight for it: a straight arm has no side for its elbow, and turns over at a touch)
      over = over || got.flex < min(bent, LAY_BENT) - 0.01 || got.upperW.angleTo(upperNow) > LAY_ARM || got.wrist.distanceTo(now.wrist) > LAY_WRIST || got.wrist.clone().add(local.clone().applyQuaternion(handW)).distanceTo(now.grip) > LAY_OFF;
      return {got, ql, qh, over};
    };
    // and no faster than a wrist turns: the clip may flick the thing round in a frame, the hand comes after it
    // (the turn it is given, in the forearm's own frame, from the one it was given the frame before)
    Quat given = lowerInv.clone().multiply(want).multiply(handInv).multiply(lowerNow);
    if (solver.step > 0 && !solver.fresh) {
      Quat from = was ? *was : Quat();
      const double gap = from.angleTo(given);
      given = from.slerp(given, min(1, ((aim.firm ? LAY_BLOW : LAY_RATE) * solver.step) / max(gap, 1e-6)));
    }
    // as far as a forearm turns and a wrist bends, and as leaves the thing where it is (an arm at its length cannot
    // bring the wrist round): what is past that is not held at the end of the range, it is left to the fist
    const auto held = [&](double j) { return lie(lowerNow.clone().multiply(Quat().slerp(given, j)).multiply(lowerInv).multiply(now.handW), 1); };
    Lain laid = held(1);
    if (laid.over) {
      double j = 0, hi = 1;
      for (int i = 0; i < 8; i++) held((j + hi) / 2).over ? (hi = (j + hi) / 2) : (j = (j + hi) / 2);
      given = Quat().slerp(given, j);
      laid = held(1);
    }
    if (2 * acos(min(1, abs(given.w))) < 0.01) return;
    solver.laid[side] = given;
    set(laid.got.upperW, laid.ql, laid.qh, 1);
    took = true;
  }
};

Frame Solver::solve(Pose& p) {
  const Dims& d = rig.dims;
  const Vec3& hipsRest = rig.joints[Hips];
  const double st = stoop;
  if (st > 0) {
    // an old back, laid over whatever the clip does: the upper spine curls forward, the head is carried in
    // front of the chest and tips back to look ahead, the shoulders roll in, the knees give a little
    const double back = 7 * st, upper = 17 * st;
    p.q[Spine].premultiply(rx(back));
    p.q[Chest].premultiply(rx(upper));
    if (p.written) p.written->Spine.premultiply(rx(back)), p.written->Chest.premultiply(rx(upper));
    // a head lifted to something (`headLevel`) straightens the neck and tips back the rest of what the back bends
    const double up = clamp(p.headLevel, 0, 1);
    p.q[Neck].premultiply(rx(15 * st * (1 - up)));
    p.q[Head].premultiply(rx((-21 - 3 * up) * st));
    p.q[LeftShoulder].premultiply(ry(-9 * st));
    p.q[RightShoulder].premultiply(ry(9 * st));
    // arms keep hanging from the shoulders, not from the leaning chest (an arm sent to a point is solved below anyway)
    p.q[LeftUpperArm].premultiply(rx(-(back + upper) * 0.85));
    p.q[RightUpperArm].premultiply(rx(-(back + upper) * 0.85));
    p.hipsOffset.y -= 0.03 * st;
    p.hipsOffset.z -= 0.018 * st;
    if (p.written) p.written->hips.y -= 0.03 * st, p.written->hips.z -= 0.018 * st;
  }
  // no back and no neck bends further than they do, whatever the clip and the stoop add up to (before anything hangs on where the chest is)
  if (limiting.on) clampSpine(p.q[Spine], p.q[Chest]), clampNeck(p.q[Neck], p.q[Head]);
  if (limiting.on && p.written) clampSpine(p.written->Spine, p.written->Chest);
  // cloth over the place the clip goes to, held back on its own bone
  if (carry && carry->under && p.aside > 0) {
    const V3& to = carry->under->to;
    p.q[carry->under->bone] = ypr(to[0] * p.aside, to[1] * p.aside, to[2] * p.aside);
  }
  Trunk trunk;
  const Vec3 hipsP = trunk.hipsP = hipsRest.clone().addScaledVector(p.hipsOffset, legLen);
  const Quat hipsQ = trunk.hipsQ = p.q[Hips];

  for (const Hand side : {L, R}) {
    const double s = side == L ? 1 : -1;
    const auto q = [&](Bone left) -> Quat& { return p.q[sided(side, left)]; };
    const FootPose& f = p.footOf(side);
    const Vec3 hip = hipsP.clone().add(off[sided(side, LeftUpperLeg)].clone().applyQuaternion(hipsQ));
    // ankle position from the sole target; pivot on the joint of the toes (toes down: they stay
    // flat on the floor) or on the heel (toes up)
    const Vec3 ground(d.hipX * s + f.x * legLen, f.y * legLen, f.z * legLen);
    const Quat yawQ = ry(s * f.yaw);
    // an ankle folds no further than it does: where the shin comes too far over the foot the heel is let up (and
    // a foot pointed past what it points is let back), about the same point of the sole, and the leg is solved again
    double lift = 0, swivel = s * f.knee * DEG;
    const Quat lying = f.along != 0 ? Quat().slerp(hipsQ, f.along) : Quat();
    for (int pass = 0;; pass++) {
      const double pitch = f.pitch + lift;
      Quat footQ = yawQ.clone().multiply(rx(pitch));
      if (f.along != 0) footQ.premultiply(lying);
      const double ft = d.footLen / 0.272;
      // the heel's edge, where a foot with its toes up meets the floor
      const double heelZ = 0.06 * ft;
      const Vec3 pivot = pitch >= 0 ? Vec3(0, toesY, d.toesZ) : Vec3(0, 0, -heelZ);
      Vec3 ankle = ground.clone().add(pivot.clone().applyQuaternion(yawQ)).add(Vec3(0, d.ankleY, 0).sub(pivot).applyQuaternion(footQ));
      const double free = clamp(f.free, 0, 1);
      if (free > 0) ankle.lerp(f.along != 0 ? Vec3(0, d.ankleY, 0).applyQuaternion(lying).add(ground) : ground.clone().setY(ground.y + d.ankleY), free);
      // two-bone IK, knee pointing forward (following the foot's yaw a little)
      const double L1 = d.legU, L2 = d.legL;
      const Vec3 to = ankle.clone().sub(hip);
      // (nor a knee: 160 degrees is sat on the heels)
      const double dist = clamp(to.length(), limiting.on ? leastReach(L1, L2, 160) : 0.05, (L1 + L2) * 0.9995);
      const Vec3 dir = to.clone().normalize();
      Vec3 pole = AZ.clone().applyQuaternion(ry(s * f.yaw * 0.6)).applyQuaternion(hipsQ);
      if (f.along != 0) pole.lerp(Vec3(sin(s * f.yaw * 0.6 * DEG), 0, cos(s * f.yaw * 0.6 * DEG)).applyQuaternion(hipsQ), f.along);
      pole.addScaledVector(dir, -pole.dot(dir));
      if (pole.lengthSq() < 1e-6) pole.set(0, 0, 1);
      pole.normalize();
      // (the knee swung round the line from hip to ankle, as far as the thigh would otherwise be wrung in its socket)
      if (swivel != 0) pole.applyAxisAngle(dir, -swivel);
      const double cosHip = clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1);
      const double cosKnee = clamp((L1 * L1 + L2 * L2 - dist * dist) / (2 * L1 * L2), -1, 1);
      const double aHip = acos(cosHip);
      const double flex = PI - acos(cosKnee);
      const Vec3 thigh = dir.clone().multiplyScalar(cos(aHip)).addScaledVector(pole, sin(aHip));
      const Vec3 y = thigh.clone().negate();
      const Vec3 z = pole.clone().addScaledVector(y, -pole.dot(y)).normalize();
      const Vec3 x = Vec3().crossVectors(y, z).normalize();
      const Quat upperW = basisQuat(x, y, z);
      const Quat lowerLocal = Quat().setFromAxisAngle(AX, flex);
      const Quat lowerW = upperW.clone().multiply(lowerLocal);
      q(LeftUpperLeg) = hipsQ.clone().invert().multiply(upperW);
      q(LeftLowerLeg) = lowerLocal;
      q(LeftFoot) = lowerW.clone().invert().multiply(footQ);
      // toes stay flat while the heel peels off the ground, and straighten only as far as
      // the height of the ball lets them: their tips never dip into the floor
      const double up = max(0, pitch);
      const double droop = asin(clamp((f.y * legLen) / (0.17 * ft), 0, 1)) / DEG;  // long enough for a pointed boot
      q(LeftToes) = rx(-max(0, up - droop) * (1 - free));
      if (!limiting.on || pass == 5) break;
      const Range& range = rangeOf("ankle", "point");
      const double point = anklePoint(q(LeftFoot)), want = eased(point, range.min, range.max);
      const Range& turn = rangeOf("hip", "roll");
      const double roll = hipRoll(q(LeftUpperLeg), side == R), out = f.knee != 0 ? rollMost(hipFlex(q(LeftUpperLeg)), flex / DEG) : turn.max, back = eased(roll, turn.min, out) - roll;
      // a foot turned further from its knee than an ankle turns: the thigh turns in its socket after it, as far as the hip goes
      const double round = ankleTurn(q(LeftFoot));
      // (no further than where the hip begins to ease to its own end, or the two would take turns)
      // (a foot turned right over, lying or kneeling, says nothing of where its knee should be)
      const double after = abs(back) < 0.05 ? (1 - smoothstep(45, 75, abs(round))) * (1 - clamp(f.free, 0, 1)) * s * (clamp(roll + s * (round - clamp(round, -ANKLE_TURN, ANKLE_TURN)), min(roll, turn.min + 10), max(roll, turn.max - 10)) - roll) : 0;
      if (abs(want - point) < 0.05 && abs(back) < 0.05 && abs(after) < 0.05) break;
      lift += want - point;
      swivel += (s * back + after) * DEG;
    }
    // and what is left (a foot rolled or turned on its shin as no ankle goes) is taken off the foot itself
    // (twice: a foot turned back a long way is rolled a little by it)
    if (limiting.on && clampFoot(q(LeftFoot), q(LeftToes))) clampFoot(q(LeftFoot), q(LeftToes));
  }

  // over a mouth it leaves across its own length a hand has its fingers hooked in: all the way where the place's way out is 45 degrees or more from back along the hand
  double hooked = 0;
  if (carry && carry->kept.inside) {
    const V3& way = carry->kept.pull;
    hooked = smoothstep(0.02, 0.3, 1 + (way[1] * sin(GRIP_LEAN * DEG) + way[2] * cos(GRIP_LEAN * DEG)) / either(hyp(way[0], way[1], way[2]), 1));
  }
  // fingers: each joint bends about the axis that takes the finger towards the palm
  for (const Hand side : {L, R}) {
    const double s = side == L ? 1 : -1;
    const double c = clamp(lerp(p.curl[side], HOOK, p.hook[side] * hooked), 0, 1.1);
    for (const Finger f : FINGERS) {
      Vec3 dir = rig.fingers[f].dir;
      dir.x *= s;
      const auto set = [&](Phalanx seg, const Vec3& towards, double angle) -> Quat& {
        const Vec3 axis = Vec3().crossVectors(dir, towards).normalize();
        return p.q[fingerBone(side == L, f, seg)].setFromAxisAngle(axis, angle * DEG);
      };
      if (f == Finger::Thumb) {
        const Opt<double> own = p.thumb[side];
        // a fist lays its thumb over the fingers: left to the hand's own curl, the thumb comes round as the hand closes
        const double fist = !own ? smoothstep(0.62, 0.95, c) : 0, o = clamp(max(p.oppose[side], fist), 0, 1);
        // (its own curl under 0 lays it back instead: at rest it stands a little to the palm's side of the hand, and through a thing that lies on the palm)
        const double ask = !own ? lerp(c, min(c, FIST_THUMB), fist) : clamp(*own, -1, 1.1), ct = max(ask, 0);
        Quat& q = set(Phalanx::Proximal, Vec3(0.5 * s, -0.85, 0), 26 * ct * (1 - OPPOSE.less * o)).premultiply(ry(s * 22 * ct * (1 - o)));
        if (ask < 0) q.premultiply(Quat().setFromAxisAngle(Vec3().crossVectors(dir, AY).normalize(), -ask * THUMB_BACK * DEG));
        // opposed: its first bone swings round under the palm, about the hand's own length and a little forward, and turns about itself until the pad faces the fingers'
        if (o > 0)
          q.premultiply(Quat().setFromAxisAngle(AX, OPPOSE.swing * o * DEG))
            .premultiply(Quat().setFromAxisAngle(AZ, -s * OPPOSE.out * o * clamp(p.span[side], 0, 1) * DEG))
            .multiply(Quat().setFromAxisAngle(dir, s * OPPOSE.turn * o * DEG));
        set(Phalanx::Intermediate, Vec3(0.3 * s, -0.6, -0.74), 34 * ct);
        set(Phalanx::Distal, Vec3(0.3 * s, -0.6, -0.74), 46 * ct);
      } else {
        const double k = f == Finger::Index ? 0.92 : f == Finger::Little ? 1.1 : f == Finger::Ring ? 1.05 : 1;
        const Opt<double> own = f == Finger::Index ? p.index[side] : Opt<double>();
        const double fl = clamp(p.flat[side], 0, 1), cf = !own ? c : clamp(*own, 0, 1.1);
        // (laid flat, fingers bend back at the knuckles too, a curl under 0: pressed on a thing from above)
        const double back = !own && fl > 0 ? FLAT.knuckle * fl * clamp(p.curl[side], FLAT.back, 0) : 0;
        const Vec3 down(0, -1, 0);
        set(Phalanx::Proximal, down, (lerp(76 * cf, min(FLAT.most, FLAT.knuckle * cf), fl) + back) * k);
        set(Phalanx::Intermediate, down, lerp(100 * pow(cf, 0.9), FLAT.mid * cf, fl) * k);
        set(Phalanx::Distal, down, lerp(62 * cf, FLAT.tip * cf, fl) * k);
      }
    }
  }

  const Quat spineW = hipsQ.clone().multiply(p.q[Spine]);
  const Quat chestQ = trunk.chestQ = spineW.clone().multiply(p.q[Chest]);
  const Vec3 spineP = hipsP.clone().add(off[Spine].clone().applyQuaternion(hipsQ));
  const Vec3 chestP = trunk.chestP = spineP.clone().add(off[Chest].clone().applyQuaternion(spineW));
  // the chest as the clip wrote it, for hands that are out at something: the trunk was moved under them. Hands laid on the body go with the body, and two hands go alike
  if (p.written) {
    const Pose::Written& w = *p.written;
    const Quat sq = w.Hips.clone().multiply(w.Spine);
    const Vec3 hp = hipsRest.clone().addScaledVector(w.hips, legLen);
    trunk.was = Placed{hp.clone().add(off[Spine].clone().applyQuaternion(w.Hips)).add(off[Chest].clone().applyQuaternion(sq)), sq.clone().multiply(w.Chest)};
    const auto out = [&](const Reach& r) {
      if (r.space == Space::chest || r.space == Space::body) trunk.away = max(trunk.away, r.mix * smoothstep(0.24, 0.4, hyp(max(0, r.at[0]) * 0.8, r.at[2])));
    };
    for (const Hand side : {L, R}) {
      if (const Opt<Reach>& r = p.reachOf(side)) out(*r);
      for (const Reach& r : p.over[side]) out(r);
    }
  }

  // where the clip's thing is kept, carried by its bone (trunk and legs are final; a place on an arm would not be)
  const auto lies = [&](const Kept& k) {
    List<Bone> chain;
    for (Bone bone = k.bone; bone != NO_BONE && bone != Hips; bone = parentOf(bone)) chain.push_back(bone);
    Vec3 at = hipsP;
    Quat q = hipsQ;
    for (auto bone = chain.rbegin(); bone != chain.rend(); ++bone) {
      at.add(off[*bone].clone().applyQuaternion(q));
      q.multiply(p.carryTurn && p.carryTurn->bone == *bone ? p.carryTurn->q : p.q[*bone]);
    }
    at.add(k.at.clone().sub(rig.joints[k.bone]).applyQuaternion(q));
    return Placed{at, q.multiply(k.q)};
  };
  if (carry) trunk.kept = lies(carry->kept);
  if (carry && carry->other) trunk.keptToo = lies(carry->other->kept);

  Arm left(*this, p, trunk, L);
  left.send();
  Arm right(*this, p, trunk, R);
  right.send();
  // (which hands are turned to their things is known before either is)
  const bool layL = left.lays(), layR = right.lays();
  if (layL) left.lay(right);
  if (layR) right.lay(left);
  fresh = false;
  apart(p, chestQ, chestP);
  if (limiting.on)
    for (const Arm* a : {&left, &right}) {
      // an arm posed by its angles is brought into what a shoulder does; one sent to a point keeps its wrist there, and only its elbow and wrist are seen to
      bool sent = p.reachOf(a->side) && takes(*p.reachOf(a->side));
      for (const Reach& r : p.over[a->side]) sent = sent || takes(r);
      if (!sent) clampShoulder(a->right, a->q(LeftShoulder), a->q(LeftUpperArm));
      // (a hand solved onto a handle has had its wrist seen to there: turned now, its grip would come off the thing)
      clampForearm(a->right, a->q(LeftLowerArm), a->q(LeftHand), !a->took);
    }
  Frame out{p.q, hipsP.clone().multiplyScalar(K), chestQ, chestP.clone().multiplyScalar(K), {}};
  if (trunk.kept) out.carry = Placed{trunk.kept->at.clone().multiplyScalar(K), trunk.kept->q};
  if (trunk.keptToo) out.carryToo = Placed{trunk.keptToo->at.clone().multiplyScalar(K), trunk.keptToo->q};
  return out;
}

/**
 * One arm kept out of the other and out of the chest, whatever the clip asked: where a forearm is inside the other
 * arm, both are turned at the shoulder, a little each, until they only touch, and a forearm or a hand inside the ribs
 * is turned out onto them. It makes room and no more: an arm is turned a few degrees at most, and where the hands
 * are in relation to each other is left to the clip.
 */
void Solver::apart(Pose& p, const Quat& chestQ, const Vec3& chestP) {
  // a hand taken to where a thing is kept stays there to the millimetre, and so does one whose staff stands on its spot: the other arm makes all the room
  const auto stays = [](const Reach& r) { return (r.space == Space::carry || r.plant) && r.mix > 0.5; };
  const auto held = [&](Hand side) {
    if (p.reachOf(side) && stays(*p.reachOf(side))) return true;
    for (const Reach& r : p.over[side]) if (stays(r)) return true;
    return false;
  };
  const PerHand<bool> fixed{held(L), held(R)};
  // and no arm is turned far: this makes room, it does not make the pose
  PerHand<double> turned;
  const auto give = [&](Hand side, double angle) {
    const double a = min(angle, 0.12 - turned[side]);
    turned[side] += a;
    return a;
  };
  for (int turn = 0; turn < 8; turn++) {
    struct Bones { Quat upperQ; Vec3 root, elbow, wrist, knuckle; };
    /** From, to, half its thickness, which piece. */
    struct Piece { Vec3 from, to; double r; int i; };
    struct Limb { Quat up; Vec3 root; std::array<Piece, 3> pieces; };
    const auto arm = [&](Hand side) -> Limb {
      const auto on = [&](const Placed& up, Bone left) -> Placed {
        const Bone bone = sided(side, left);
        return {off[bone].clone().applyQuaternion(up.q).add(up.at), up.q.clone().multiply(p.q[bone])};
      };
      const Placed shoulder = on({chestP, chestQ}, LeftShoulder), upper = on(shoulder, LeftUpperArm), lower = on(upper, LeftLowerArm), hand = on(lower, LeftHand), knuckle = on(hand, LeftMiddleProximal);
      // The fingers are left out: they lie between fingers and round things, and hands whose fingers cross are parted
      // by turning the hands, which is the clip's to do
      return {shoulder.q, upper.at, {{{upper.at, lower.at, 0.042, 0}, {lower.at, hand.at, 0.034, 1}, {hand.at, knuckle.at, 0.016, 2}}}};
    };
    const PerHand<Limb> arms{arm(L), arm(R)};
    // a turn about the shoulder in the room the chest is in, written into the upper arm's own
    const auto swing = [&](Hand side, Vec3 axis, double len, double angle) {
      const Quat& up = arms[side].up;
      p.q[sided(side, LeftUpperArm)].premultiply(up.clone().invert().multiply(Quat().setFromAxisAngle(axis.divideScalar(len), angle)).multiply(up));
    };
    // and out of the chest: a forearm or a hand laid across it lies on it. The ribs as a barrel in the chest's own
    // frame, from the waist to the shoulders; a hand may press a finger's depth into what is worn there.
    const double wide = rig.dims.shX * 0.86, thick = 0.105 * rig.params.chest + 0.03 * rig.params.bust;
    const Quat back = chestQ.clone().invert();
    bool pressed = false;
    for (const Hand side : {L, R}) {
      if (fixed[side]) continue;
      double deep = 0;
      Opt<Vec3> where, out;
      for (const auto& [from, to, r, i] : arms[side].pieces) {
        if (i == 0) continue;
        for (const double k : {0.0, 0.5, 1.0}) {
          const Vec3 c = from.clone().lerp(to, k), q = c.clone().sub(chestP).applyQuaternion(back);
          if (q.y < -0.2 || q.y > 0.16 || q.z < 0) continue;
          const double ex = q.x / (wide + r), ez = q.z / (thick + r), e = hyp(ex, ez);
          const double into = (1 - e) * (thick + r) - 0.012;
          if (e < 1 && into > deep) deep = into, where = c, out = Vec3(ex / (wide + r), 0, ez / (thick + r)).normalize().applyQuaternion(chestQ);
        }
      }
      if (!where || !out || deep < 0.001) continue;
      const Vec3 lever = where->clone().sub(arms[side].root), axis = lever.clone().cross(*out);
      const double len = axis.length();
      if (len < 1e-5) continue;
      swing(side, axis, len, give(side, deep / max(lever.length(), 0.08)));
      pressed = true;
    }
    // the arms are somewhere else now: look again before they are set against each other
    if (pressed) continue;
    double deep = 0;
    Opt<Vec3> cl, cr;
    for (const auto& [a0, a1, ra, ia] : arms.L.pieces) {
      for (const auto& [b0, b1, rb, ib] : arms.R.pieces) {
        // arm against arm; hands are the clip's own business (a clap, a grip, fingers laced)
        if ((ia == 0 && ib == 0) || ia == 2 || ib == 2) continue;
        const auto [x, y] = nearest(a0, a1, b0, b1);
        // a touch is let be
        const double into = ra + rb - x.distanceTo(y) - 0.005;
        if (into > deep) deep = into, cl = x, cr = y;
      }
    }
    if (!cl || !cr || deep < 0.001) return;
    Vec3 n = cl->clone().sub(*cr);
    // gone right through, the nearest points say nothing of the way out: each to its own side
    if (n.lengthSq() < pow(0.008, 2)) n.set(1, 0, 0).applyQuaternion(chestQ);
    n.normalize();
    if (fixed.L && fixed.R) return;
    const double share = fixed.L || fixed.R ? 1.05 : 0.55;
    for (const Hand side : {L, R}) {
      if (fixed[side]) continue;
      const Vec3 lever = (side == L ? *cl : *cr).clone().sub(arms[side].root), axis = lever.clone().cross(n).multiplyScalar(side == L ? 1 : -1);
      const double len = axis.length();
      if (len < 1e-5) continue;
      swing(side, axis, len, give(side, (deep * share) / max(lever.length(), 0.08)));
    }
  }
}

double Curve::operator()(double t) const {
  const List<V2>& keys = *this->keys;
  const int n = static_cast<int>(keys.size());
  if (periodic) t = t - floor(t);
  const auto key = [&](int i) -> V2 {
    if (!periodic) return keys[i < 0 ? 0 : i > n - 1 ? n - 1 : i];
    const double w = floor(static_cast<double>(i) / n);
    const V2& k = keys[((i % n) + n) % n];
    return {k[0] + w, k[1]};
  };
  int i = 0;
  if (periodic) {
    i = -1;
    while (i < n - 1 && t >= key(i + 1)[0]) i++;
  } else {
    if (t <= keys[0][0]) return keys[0][1];
    if (t >= keys[n - 1][0]) return keys[n - 1][1];
    while (i < n - 2 && t >= keys[i + 1][0]) i++;
  }
  const auto [t0, v0] = key(i);
  const auto [t1, v1] = key(i + 1);
  const auto [tm, vm] = key(i - 1);
  const auto [tp, vp] = key(i + 2);
  const double h = t1 - t0;
  const double u = (t - t0) / h;
  // monotone-limited tangents: easing without overshoot
  const auto slope = [](double ta, double va, double tb, double vb, double tc, double vc) -> double {
    if (tb == ta || tc == tb) return 0;
    const double d0 = (vb - va) / (tb - ta);
    const double d1 = (vc - vb) / (tc - tb);
    return d0 * d1 <= 0 ? 0 : (2 * d0 * d1) / (d0 + d1);
  };
  const double m0 = slope(tm, vm, t0, v0, t1, v1);
  const double m1 = slope(t0, v0, t1, v1, tp, vp);
  const double u2 = u * u;
  const double u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * v0 + (u3 - 2 * u2 + u) * h * m0 + (-2 * u3 + 3 * u2) * v1 + (u3 - u2) * h * m1;
}
Curve curve(List<V2> keys, bool periodic) { return {std::move(keys), periodic}; }

}  // namespace fx::anim
