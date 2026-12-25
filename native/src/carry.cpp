#include "carry.h"

#include "three/scene.h"
#include "userdata.h"

namespace fx {

Str carryName(std::string_view id) {
  for (const auto& [place, name] : CARRY_NAMES) if (place == id) return Str(name);
  return {};
}
const List<CarryId>& CARRY_IDS() {
  static const List<CarryId> ids = [] {
    List<CarryId> all;
    for (const auto& [place, name] : CARRY_NAMES) all.emplace_back(place);
    return all;
  }();
  return ids;
}

namespace {
/** Whether a place is one of a pair: "hipL", but not "chest". */
bool paired(std::string_view id) { return endsWith(id, "L") || endsWith(id, "R"); }
}  // namespace

Opt<Aside> underTails(const CarryId& id) {
  if (!paired(id)) return std::nullopt;
  const std::string_view place = std::string_view(id).substr(0, id.size() - 1);
  double by = 0;
  if (place == "thigh") by = 150;
  else if (place == "seat") by = 60;
  else if (place == "pocket" || place == "hip") by = 110;
  else return std::nullopt;
  const bool left = id.back() == 'L';
  return Aside{.bone = left ? LeftSkirt : RightSkirt, .to = {0, left ? by : -by, 0}};
}

CarryId mirrorCarry(const CarryId& id) { return paired(id) ? id.substr(0, id.size() - 1) + (id.back() == 'L' ? 'R' : 'L') : id; }

Quat carryTurn(const Vec3& y, const Vec3& z) {
  const Vec3 Y = y.clone().normalize();
  const Vec3 Z = z.clone().addScaledVector(Y, -z.dot(Y)).normalize();
  return Quat().setFromRotationMatrix(Mat4().makeBasis(Vec3().crossVectors(Y, Z), Y, Z));
}

Kept mirrorKept(const Kept& k) {
  const auto flip = [&](Vec3 v) {
    v.applyQuaternion(k.q);
    return v.setX(-v.x);
  };
  Kept out = k;
  out.id = mirrorCarry(k.id);
  out.bone = mirrorBone(k.bone);
  out.at.x = -k.at.x;
  out.q = carryTurn(flip({0, 1, 0}), flip({0, 0, 1}));
  return out;
}

const ClipTaken& carriedBy(const ClipCarried& use, Bone bone) {
  return use.other && std::string_view(boneName(bone)).starts_with(use.other->hand == Hand::L ? "Left" : "Right") ? *use.other : use;
}

ClipCarry mirrorUse(const ClipCarry& use) {
  ClipCarry out = use;
  out.hand = other(use.hand);
  for (CarryId& id : out.points) id = mirrorCarry(id);
  return out;
}

Named<Carry> carryPoints(Object3D* root) {
  Named<Carry> out;
  root->traverse([&](Object3D* node) {
    const Opt<CarryInfo>& info = saidBy(node).carry;
    if (!info || info->id.empty() || carryName(info->id) != node->name || !node->parent) return;
    Carry c;
    static_cast<CarryInfo&>(c) = *info;
    c.node = node;
    c.bone = findBone(node->parent->name);
    out[info->id] = std::move(c);
  });
  return out;
}

}  // namespace fx
