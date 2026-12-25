#include "fit.h"
#include "../core/math.h"
#include "clips.h"
#include "pose.h"

namespace fx::anim {

namespace {

const Vec3 X(1, 0, 0), Y(0, 1, 0);

/** A track at a time, as a player has it: 32-bit floats, a turn the short way round between two keys. */
class Sampler {
  const KeyframeTrack& t;
  int size, i = 0;
 public:
  explicit Sampler(const KeyframeTrack& t) : t(t), size(t.getValueSize()) {}
  /** Called with times that only go up. */
  std::array<float, 4> operator()(double time) {
    std::array<float, 4> out{};
    const int last = static_cast<int>(t.times.size()) - 1;
    while (i <= last && time >= t.times[i]) i++;
    // (before the first key and after the last there is nothing to go to)
    if (i == 0 || i > last) {
      std::copy_n(t.values.begin() + (i ? last : 0) * size, size, out.begin());
      return out;
    }
    const double t0 = t.times[i - 1], t1 = t.times[i], k = (time - t0) / (t1 - t0);
    if (size == 4) Quat::slerpFlat(out, 0, t.values, (i - 1) * 4, t.values, i * 4, k);
    else for (int s = 0; s < size; s++) out[s] = static_cast<float>(double(t.values[(i - 1) * size + s]) * (1 - k) + double(t.values[i * size + s]) * k);
    return out;
  }
};

/** What the foot rolls over, from the spot on the floor under the ankle: the joint of the toes, or the heel. */
Vec3 pivot(const Stance& st, bool toesDown) { return toesDown ? Vec3(0, st.toes[0], st.toes[1]) : Vec3(0, 0, (-st.toes[1] * 6) / 11); }

}  // namespace

Stance stanceOf(const Rig& rig) {
  const Dims& d = rig.dims;
  const auto& j = rig.joints;
  const double K = rig.K;
  auto h = static_cast<int32_t>(2166136261u);
  for (const Bone n : BONES()) {
    if (includes(HANG_BONES, n)) continue;
    for (const double v : {j[n].x, j[n].y, j[n].z}) {
      h ^= toInt(round(v * K * 1e4));
      h = imul(h, 16777619);
    }
  }
  Str skeleton;
  for (auto rest = static_cast<uint32_t>(h); rest || skeleton.empty(); rest /= 36) skeleton.insert(skeleton.begin(), "0123456789abcdefghijklmnopqrstuvwxyz"[rest % 36]);
  const auto m = [&](double v) { return round(v * K * 1e5) / 1e5; };
  return {.hips = m(j[Hips].y), .leg = m(d.legU + d.legL), .thigh = m(d.legU), .ankle = m(d.ankleY), .toes = {m(j[LeftToes].y), m(d.toesZ)}, .hip = {m(d.hipX), m(j[Hips].y - d.hipY)}, .skeleton = skeleton};
}

ClipPtr fitClip(const ClipPtr& clip, const Stance& from, const Stance& to) {
  if (from.skeleton == to.skeleton) return clip;
  const double k = to.leg / from.leg;
  List<KeyframeTrack> tracks = clip->tracks;
  const auto find = [&](const Str& name) {
    for (size_t i = 0; i < tracks.size(); i++) if (tracks[i].name == name) return static_cast<int>(i);
    return -1;
  };
  const int hp = find("Hips.position"), hq = find("Hips.quaternion");
  if (hp < 0) return clip;
  const KeyframeTrack& was = clip->tracks[hp];
  KeyframeTrack& now = tracks[hp];
  for (size_t i = 0; i < now.values.size(); i += 3) {
    now.values[i] = static_cast<float>(now.values[i] * k);
    now.values[i + 1] = static_cast<float>(to.hips + (now.values[i + 1] - from.hips) * k);
    now.values[i + 2] = static_cast<float>(now.values[i + 2] * k);
  }
  if (hq >= 0) for (const Str side : {"Left", "Right"}) {
    const double s = side == "Left" ? 1 : -1;
    const std::array<int, 3> at = {find(side + "UpperLeg.quaternion"), find(side + "LowerLeg.quaternion"), find(side + "Foot.quaternion")};
    if (includes(at, -1)) continue;
    const std::array<const KeyframeTrack*, 6> src = {&was, &now, &tracks[hq], &tracks[at[0]], &tracks[at[1]], &tracks[at[2]]};
    List<Sampler> read;
    Floats times;
    for (const KeyframeTrack* t : src) read.emplace_back(*t), times.insert(times.end(), t->times.begin(), t->times.end());
    std::sort(times.begin(), times.end());
    times.erase(std::unique(times.begin(), times.end()), times.end());
    std::array<Floats, 3> out;
    for (Floats& o : out) o.resize(times.size() * 4);
    std::array<Quat, 3> prev;
    for (size_t n = 0; n < times.size(); n++) {
      const double time = times[n];
      const Vec3 p0 = Vec3().fromArray(read[0](time)), p1 = Vec3().fromArray(read[1](time));
      const Quat qh = Quat().fromArray(read[2](time));
      Quat upper = Quat().fromArray(read[3](time)).premultiply(qh);
      Quat lower = Quat().fromArray(read[4](time)).premultiply(upper);
      const Quat foot = Quat().fromArray(read[5](time)).premultiply(lower);
      // where the old body's foot is: its ankle, and from that the spot on the floor it was sent to
      Vec3 ankle = Vec3(s * from.hip[0], -from.hip[1], 0).applyQuaternion(qh).add(p0);
      ankle.add(Vec3(0, -from.thigh, 0).applyQuaternion(upper)).add(Vec3(0, from.thigh - from.leg, 0).applyQuaternion(lower));
      const Vec3 across = X.clone().applyQuaternion(foot);
      const double yaw = atan2(-across.z, across.x);
      const bool toesDown = Vec3(0, 0, 1).applyQuaternion(foot).y <= 0;
      const Quat yawQ = Quat().setFromAxisAngle(Y, yaw);
      const Vec3 old = pivot(from, toesDown);
      Vec3 ground = ankle.clone().sub(old.clone().applyQuaternion(yawQ)).sub(Vec3(0, from.ankle, 0).sub(old).applyQuaternion(foot));
      // the same spot in the new body's leg lengths, and its ankle over it: as the pose solver does
      ground.set((ground.x - s * from.hip[0]) * k + s * to.hip[0], ground.y * k, ground.z * k);
      const Vec3 its = pivot(to, toesDown);
      ankle.copy(ground).add(its.clone().applyQuaternion(yawQ)).add(Vec3(0, to.ankle, 0).sub(its).applyQuaternion(foot));
      const Vec3 hip = Vec3(s * to.hip[0], -to.hip[1], 0).applyQuaternion(qh).add(p1);
      const double L1 = to.thigh, L2 = to.leg - to.thigh;
      Vec3 dir = ankle.clone().sub(hip);
      const double dist = clamp(dir.length(), 0.03 * to.leg, (L1 + L2) * 0.9995);
      dir.normalize();
      Vec3 pole = Vec3(0, 0, 1).applyQuaternion(Quat().setFromAxisAngle(Y, yaw * 0.6)).applyQuaternion(qh);
      pole.addScaledVector(dir, -pole.dot(dir));
      if (pole.lengthSq() < 1e-6) pole.set(0, 0, 1);
      pole.normalize();
      const double aHip = acos(clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1));
      const double flex = PI - acos(clamp((L1 * L1 + L2 * L2 - dist * dist) / (2 * L1 * L2), -1, 1));
      const Vec3 y = dir.clone().multiplyScalar(-cos(aHip)).addScaledVector(pole, -sin(aHip));
      const Vec3 z = pole.clone().addScaledVector(y, -pole.dot(y)).normalize();
      const Vec3 x = Vec3().crossVectors(y, z).normalize();
      upper = basisQuat(x, y, z);
      lower.setFromAxisAngle(X, flex);
      std::array<Quat, 3> q = {qh.clone().invert().multiply(upper), lower, upper.clone().multiply(lower).invert().multiply(foot)};
      for (int i = 0; i < 3; i++) {
        Quat& v = q[i];
        if (n > 0 && prev[i].dot(v) < 0) v.set(-v.x, -v.y, -v.z, -v.w);
        prev[i] = v;
        v.toArray(out[i], static_cast<int>(n) * 4);
      }
    }
    for (int j = 0; j < 3; j++) tracks[at[j]] = {tracks[at[j]].name, times, std::move(out[j])};
  }
  auto out = std::make_shared<AnimationClip>(clip->name, clip->duration, std::move(tracks));
  // what the clip says of itself goes along (its moments, its hands); where it sits is the body's own it was baked for
  if (clip->userData) {
    out->userData = std::make_shared<ClipData>(*clip->userData);
    out->userData->contacts.reset();
  }
  return out;
}

}  // namespace fx::anim
