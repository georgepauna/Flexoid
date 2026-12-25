#include "contact.h"
#include "../body/hip.h"
#include "../core/turn.h"
#include "../hold.h"
#include "../works.h"

namespace fx::anim {

void turnArms(std::array<Quat, BONE_COUNT>& q) {
  for (const auto& [cap, half, arm] : TURN_BONES) armTurn(q[arm], arm == RightUpperArm, q[cap], q[half]);
}

BoneFrames boneFrames(Frame& frame, const Rig& rig) {
  BoneFrames out;
  auto& [at, q] = out;
  turnArms(frame.q);
  for (int i = 0; i < BONE_COUNT; i++) {
    const Bone p = parentOf(static_cast<Bone>(i));
    if (p == NO_BONE) continue;
    if (i == Hips) { at[i] = frame.hips, q[i] = frame.q[i]; continue; }
    at[i] = rig.joints[i].clone().sub(rig.joints[p]).multiplyScalar(rig.K).applyQuaternion(q[p]).add(at[p]);
    q[i] = q[p].clone().multiply(frame.q[i]);
  }
  return out;
}

List<List<TossWay>> tossWays(const List<ClipToss>& tossed, const Rig& rig, List<Frame>& frames, const Floats& times, const PerHand<List<Opt<Quat>>>& grips, double duration) {
  const int last = static_cast<int>(times.size()) - 1;
  const auto at = [&](Hand hand, double t) -> std::array<double, 7> {
    const double when = t > duration + 1e-6 ? t - duration : t;
    int i = 0;
    while (i < last && times[i + 1] <= when + 1e-6) i++;
    const double f = i < static_cast<int>(frames.size()) - 1 ? min(max((when - times[i]) / (double(times[i + 1]) - times[i]), 0), 1) : 0;
    const GripFrame rest = gripFrame(rig, hand);
    const Bone h = hand == L ? LeftHand : RightHand;
    const auto one = [&](int k) {
      const BoneFrames b = boneFrames(frames[k], rig);
      const auto& own = grips[hand];
      return Placed{
        .at = rest.position.clone().multiplyScalar(rig.K).applyQuaternion(b.q[h]).add(b.at[h]),
        .q = b.q[h].clone().multiply(k < static_cast<int>(own.size()) && own[k] ? *own[k] : rest.quaternion),
      };
    };
    Placed a = one(i);
    const Placed b = f > 0 ? one(i + 1) : a;
    a.at.lerp(b.at, f), a.q.slerp(b.q, f);
    return {a.at.x, a.at.y, a.at.z, a.q.x, a.q.y, a.q.z, a.q.w};
  };
  List<List<TossWay>> out;
  for (const ClipToss& toss : tossed) {
    // (the hand that lets go is the one that had it last)
    Hand hand = toss.hand;
    List<TossWay> ways;
    for (const auto& w : toss.ways) {
      ways.push_back({.from = w.from, .to = w.to, .into = w.into, .bounce = w.bounce, .spin = w.spin, .a = at(hand, w.from), .b = at(w.into, w.to)});
      hand = w.into;
    }
    out.push_back(std::move(ways));
  }
  return out;
}

namespace {

/** A point of a body tube's surface, carried by its bones to where the frame puts it: at the hips partly by the thighs, as the skin is (`hip`). */
Vec3 carried(const Tube& tube, double t, double theta, const Rig& rig, const BoneFrames& bones, const body::HipSkin& hip) {
  const Vec3 p = tube.pos(t, theta);
  Skin skin;
  tube.skin(t, skin);
  if (&tube == &rig.tubes.torso) hip.torso(skin, p);
  else if (&tube == &rig.tubes.legL || &tube == &rig.tubes.legR) hip.leg(skin, p);
  Vec3 out;
  double sum = 0;
  for (int b = 0; b < BONE_COUNT; b++) {
    const double w = skin[b];
    if (w == 0) continue;
    out.addScaledVector(p.clone().sub(rig.joints[b]).multiplyScalar(rig.K).applyQuaternion(bones.q[b]).add(bones.at[b]), w);
    sum += w;
  }
  return out.multiplyScalar(1 / sum);
}

/** To four places, as `toFixed(4)` writes it (what is just half way goes away from nought), and no minus zero in a file. */
double num(double x) {
  if (x < 0) return -num(-x) + 0.0;
  // (what a double cannot hold of the product counts as well: whether it is half way is asked of the number itself)
  const double p = x * 1e4, more = std::fma(x, 1e4, -p), n = floor(p), over = (p - n) - 0.5;
  return (over > 0 || (over == 0 && more >= 0) ? n + 1 : n) / 1e4;
}
V3 rounded(const Vec3& v) { return {num(v.x), num(v.y), num(v.z)}; }

}  // namespace

ClipContacts seatContacts(const SeatInfo& seat, const Rig& rig, List<Frame>& frames) {
  const double K = rig.K;
  const BoneFrames bones = boneFrames(frames[0], rig);
  const Vec3 hips = bones.at[Hips];
  const PerHand<Vec3> knee{bones.at[LeftLowerLeg], bones.at[RightLowerLeg]};
  const std::array<const Tube*, 2> legs = {&rig.tubes.legL, &rig.tubes.legR};
  const Tube& torso = rig.tubes.torso;
  const double BACK = -PI / 2;
  const body::HipSkin hip = body::hipSkin(rig.dims, torso);
  const bool saddle = seat.on == "saddle", chair = seat.on == "chair", ground = seat.on == "ground";

  // what the seat holds up: the lowest of the trunk's underside and, where the thighs lie on the seat, of theirs from behind the hips to short of the knees.
  // Astride, the thighs go down the mount's flanks, and the saddle is under the trunk alone.
  const auto under = [&](Frame& frame) {
    Opt<BoneFrames> own;
    if (&frame != &frames[0]) own = boneFrames(frame, rig);
    const BoneFrames& b = own ? *own : bones;
    double low = INF;
    for (int i = 0; i <= 12; i++) for (int k = 0; k < 24; k++) low = min(low, carried(torso, torso.m("crotch") + (i / 12.0) * (torso.m("hips") - torso.m("crotch")), (k / 24.0) * PI * 2, rig, b, hip).y);
    if (saddle) return low;
    for (const Tube* leg : legs) for (int i = 0; i <= 8; i++) for (int k = -4; k <= 4; k++) low = min(low, carried(*leg, leg->m("hip") + (i / 8.0) * 0.6 * (leg->m("knee") - leg->m("hip")), BACK + k * 0.2, rig, b, hip).y);
    return low;
  };
  const double top = ground ? 0 : under(frames[0]);
  ClipContacts out;
  out.seat = rounded({hips.x, top, hips.z});
  for (const Hand side : SIDES) {
    const Bone foot = sided(side, LeftFoot), toes = sided(side, LeftToes), hand = sided(side, LeftHand);
    // straight down from the ankle and from the toe joint, in the foot's own frame, by as much as they stand off the ground at rest
    out.feet[side].heel = rounded(Vec3(0, -rig.joints[foot].y * K, 0).applyQuaternion(bones.q[foot]).add(bones.at[foot]));
    out.feet[side].ball = rounded(Vec3(0, -rig.joints[toes].y * K, 0).applyQuaternion(bones.q[foot]).add(bones.at[toes]));
    Vec3 p = gripFrame(rig, side).position.applyQuaternion(bones.q[hand]).add(bones.at[hand]);
    if (ground) p.y = 0;  // the spot of the floor under the palm: the hand itself is a little over or under it, by the body
    out.hands[side] = rounded(p);
  }
  if (chair) {
    // the seat may come forward as far as the back of the calves
    const auto back = [&](Hand side, const Tube& leg) { return knee[side].z - rig.tubes.legL.ring(leg.m("calf")).r[3] * K; };
    const double calf = min(back(L, *legs[0]), back(R, *legs[1]));
    out.depth = num(calf - hips.z);
    Vec3 hind(0, 0, INF);
    for (int i = 0; i <= 24; i++) {
      const Vec3 p = carried(torso, torso.m("hips") + (i / 24.0) * (torso.m("shoulder") - torso.m("hips")), BACK, rig, bones, hip);
      if (p.z < hind.z) hind = p;
    }
    out.back = rounded(hind);
  }
  if (saddle) {
    double highest = -INF, lowest = INF;
    for (Frame& f : frames) {
      const double y = under(f);
      highest = max(highest, y), lowest = min(lowest, y);
    }
    out.bounce = num((highest - lowest) / 2);
    // the room between the legs at the knees, where they grip a mount: inner side to inner side, a fifth of the way up the thigh and down the calf
    V2 inner = {INF, -INF};
    for (int s = 0; s < 2; s++) {
      const Tube& leg = *legs[s];
      const double at = leg.m("knee");
      for (int i = -5; i <= 5; i++) for (int k = 0; k < 24; k++) {
        const Vec3 p = carried(leg, at + (i / 25.0) * (i < 0 ? at - leg.m("hip") : leg.m("ankle") - at), (k / 24.0) * PI * 2, rig, bones, hip);
        inner[s] = s ? max(inner[s], p.x) : min(inner[s], p.x);
      }
    }
    out.girth = num(inner[0] - inner[1]);
  }
  if (seat.desk) out.desk = rounded(Vec3(*seat.desk).multiplyScalar(K));  // a desk is as big as its seat, and that as who sits on it
  if (seat.wheel) {
    // the rim goes through both grip points all the way round the loop: the circle that fits them best, in the upright plane they keep to
    List<Vec3> pts;
    for (Frame& frame : frames) {
      const BoneFrames b = boneFrames(frame, rig);
      for (const Hand side : SIDES) {
        const Bone hand = sided(side, LeftHand);
        pts.push_back(gripFrame(rig, side).position.applyQuaternion(b.q[hand]).add(b.at[hand]));
      }
    }
    Vec3 mean;
    for (const Vec3& q : pts) mean.add(q);
    mean.multiplyScalar(1.0 / pts.size());
    // least squares for x² + y² = 2ax + 2by + c, about the mean
    double sxx = 0, sxy = 0, syy = 0, sxz = 0, syz = 0, szz = 0;
    for (const Vec3& q : pts) {
      const double x = q.x - mean.x, y = q.y - mean.y, z = x * x + y * y;
      sxx += x * x;
      sxy += x * y;
      syy += y * y;
      sxz += x * z;
      syz += y * z;
      szz += z;
    }
    const double det = sxx * syy - sxy * sxy;
    const double a = (sxz * syy - syz * sxy) / (2 * det), b = (syz * sxx - sxz * sxy) / (2 * det);
    out.wheel = ClipContacts::Wheel{rounded({mean.x + a, mean.y + b, mean.z}), num(sqrt(a * a + b * b + szz / pts.size()))};
  }
  return out;
}

}  // namespace fx::anim
