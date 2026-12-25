#include "bones.h"

namespace fx {

namespace {
const std::array<Str, BONE_COUNT> NAMES = {
  "Root", "Hips", "Spine", "Chest", "Neck", "Head", "LeftShoulder", "LeftUpperArm", "LeftLowerArm", "LeftHand", "RightShoulder", "RightUpperArm",
  "RightLowerArm", "RightHand", "LeftUpperLeg", "LeftLowerLeg", "LeftFoot", "LeftToes", "RightUpperLeg", "RightLowerLeg", "RightFoot", "RightToes",
  "Cape1", "Cape2", "Cape3", "Cape4", "LeftThumbProximal", "LeftThumbIntermediate", "LeftThumbDistal", "LeftIndexProximal", "LeftIndexIntermediate",
  "LeftIndexDistal", "LeftMiddleProximal", "LeftMiddleIntermediate", "LeftMiddleDistal", "LeftRingProximal", "LeftRingIntermediate", "LeftRingDistal",
  "LeftLittleProximal", "LeftLittleIntermediate", "LeftLittleDistal", "RightThumbProximal", "RightThumbIntermediate", "RightThumbDistal",
  "RightIndexProximal", "RightIndexIntermediate", "RightIndexDistal", "RightMiddleProximal", "RightMiddleIntermediate", "RightMiddleDistal",
  "RightRingProximal", "RightRingIntermediate", "RightRingDistal", "RightLittleProximal", "RightLittleIntermediate", "RightLittleDistal",
  "LeftHipGear", "RightHipGear", "LeftSkirt", "RightSkirt", "LeftLapel", "RightLapel", "BackGear", "LeftHem", "RightHem", "LeftBend", "RightBend",
  "LeftLap", "RightLap", "LeftBendLap", "RightBendLap", "LeftFall", "RightFall", "LeftDrape", "RightDrape", "LeftDeltoid", "RightDeltoid",
  "LeftArmTwist", "RightArmTwist", "Pendant", "PendantTip", "BeltFront", "LeftBelt", "RightBelt", "LeftEarring", "RightEarring", "Tail", "TailTip",
  "LeftTail", "RightTail",
};
constexpr Bone PARENTS[BONE_COUNT] = {
  NO_BONE, Root, Hips, Spine, Chest, Neck, Chest, LeftShoulder, LeftUpperArm, LeftLowerArm, Chest, RightShoulder, RightUpperArm, RightLowerArm, Hips,
  LeftUpperLeg, LeftLowerLeg, LeftFoot, Hips, RightUpperLeg, RightLowerLeg, RightFoot, Chest, Cape1, Cape2, Cape3, LeftHand, LeftThumbProximal,
  LeftThumbIntermediate, LeftHand, LeftIndexProximal, LeftIndexIntermediate, LeftHand, LeftMiddleProximal, LeftMiddleIntermediate, LeftHand,
  LeftRingProximal, LeftRingIntermediate, LeftHand, LeftLittleProximal, LeftLittleIntermediate, RightHand, RightThumbProximal, RightThumbIntermediate,
  RightHand, RightIndexProximal, RightIndexIntermediate, RightHand, RightMiddleProximal, RightMiddleIntermediate, RightHand, RightRingProximal,
  RightRingIntermediate, RightHand, RightLittleProximal, RightLittleIntermediate, Hips, Hips, LeftUpperLeg, RightUpperLeg, Chest, Chest, Chest,
  LeftLowerLeg, RightLowerLeg, LeftUpperLeg, RightUpperLeg, LeftUpperLeg, RightUpperLeg, LeftBend, RightBend, LeftHem, RightHem, LeftFall, RightFall,
  LeftShoulder, RightShoulder, LeftDeltoid, RightDeltoid, Chest, Pendant, Hips, Hips, Hips, Head, Head, Head, Tail, Head, Head,
};
Bone mirrored(Bone b) {
  const Str& n = NAMES[b];
  return startsWith(n, "Left") ? boneOf("Right" + n.substr(4)) : startsWith(n, "Right") ? boneOf("Left" + n.substr(5)) : b;
}
const std::array<Bone, BONE_COUNT>& MIRROR() {
  static const std::array<Bone, BONE_COUNT> all = [] { std::array<Bone, BONE_COUNT> m; for (int i = 0; i < BONE_COUNT; i++) m[i] = mirrored(static_cast<Bone>(i)); return m; }();
  return all;
}
}  // namespace

const Str& boneName(Bone b) { return NAMES.at(b); }

Bone findBone(std::string_view name) {
  static const std::unordered_map<std::string_view, Bone> all = [] { std::unordered_map<std::string_view, Bone> m; for (int i = 0; i < BONE_COUNT; i++) m[NAMES[i]] = static_cast<Bone>(i); return m; }();
  const auto at = all.find(name);
  return at == all.end() ? NO_BONE : at->second;
}
Bone boneOf(std::string_view name) {
  const Bone b = findBone(name);
  if (b == NO_BONE) throw Refused("no bone is called " + Str(name));
  return b;
}
const std::array<Bone, BONE_COUNT>& BONES() {
  static const std::array<Bone, BONE_COUNT> all = [] { std::array<Bone, BONE_COUNT> m; for (int i = 0; i < BONE_COUNT; i++) m[i] = static_cast<Bone>(i); return m; }();
  return all;
}
Bone parentOf(Bone b) { return PARENTS[b]; }

Skin skin(std::initializer_list<std::pair<Bone, double>> w) {
  Skin s{};
  for (const auto& [bone, k] : w) s[bone] = float(k);
  return s;
}

Skin& skinRamp(Skin& out, Bone a, Bone b, double w) {
  out.fill(0);
  out[a] = float(double(out[a]) + (1 - w));
  out[b] = float(double(out[b]) + w);
  return out;
}

Skin& skinMix(Skin& out, const Skin& a, const Skin& b, double w) {
  for (int i = 0; i < BONE_COUNT; i++) out[i] = float(double(a[i]) * (1 - w) + double(b[i]) * w);
  return out;
}

Skin& skinMirror(Skin& out, const Skin& a) {
  Skin tmp{};
  const auto& to = MIRROR();
  for (int i = 0; i < BONE_COUNT; i++) tmp[to[i]] = a[i];
  out = tmp;
  return out;
}

Bone mirrorBone(Bone b) { return MIRROR()[b]; }

}  // namespace fx
