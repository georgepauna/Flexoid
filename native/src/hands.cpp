#include "hands.h"

#include <charconv>
#include <iterator>

namespace fx {

double toFixed(double x, int digits) {
  if (!std::isfinite(x)) return x;
  // half way between two JavaScript takes the greater, C++ the even one: that is where a number is odd in units of 2^-(digits + 1)
  double size = abs(x);
  if (mod(std::ldexp(size, digits + 1), 2) == 1) size = std::nextafter(size, INF);
  char s[400];
  const char* end = std::to_chars(s, s + sizeof s, size, std::chars_format::fixed, digits).ptr;
  double out = 0;
  std::from_chars(s, end, out);
  return x < 0 ? -out : out;
}

FingerTurns fingerTurns(Hand hand, const anim::Frame& frame) {
  FingerTurns out;
  for (const Bone b : fingerBones(hand)) {
    const Quat& q = frame.q[b];
    out.push_back({b, {toFixed(q.x, 5), toFixed(q.y, 5), toFixed(q.z, 5), toFixed(q.w, 5)}});
  }
  return out;
}

BentFinger bentFinger(const Rig& rig, Hand hand, Finger finger, const anim::Frame& frame, int bones) {
  // (every bone rests along the world's axes)
  BentFinger out;
  Vec3 at, from = rig.joints[anim::sided(hand, LeftHand)];
  for (int i = 0; i < bones; i++) {
    const Bone bone = fingerBone(hand == Hand::L, finger, PHALANGES[i]);
    out.step.subVectors(rig.joints[bone], from);
    out.joints[i] = at.add(out.step.clone().applyQuaternion(out.turn));
    out.turn.multiply(frame.q[bone]);
    from = rig.joints[bone];
  }
  return out;
}

HandNumbers handNumbers(const Rig& rig) {
  HandNumbers out;
  int n = 0;
  const auto put = [&](const Vec3& v) { out[n++] = v.x, out[n++] = v.y, out[n++] = v.z; };
  for (const Hand hand : SIDES) {
    put(rig.joints[anim::sided(hand, LeftHand)]);
    for (const Finger f : FINGERS) for (const Phalanx p : PHALANGES) put(rig.joints[fingerBone(hand == Hand::L, f, p)]);
  }
  for (const FingerLayout& f : rig.fingers) {
    put(f.base), put(f.dir), put(Vec3(f.len));
    out[n++] = f.radius;
  }
  out[n++] = rig.K;
  out[n++] = rig.dims.handLen;
  return out;
}

}  // namespace fx
