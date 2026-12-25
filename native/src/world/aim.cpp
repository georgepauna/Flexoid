#include "aim.h"

#include "../anim/limits.h"
#include "legs.h"

namespace fx::world {

void Aimer::update() {
  Object3D *spine = f.getBone(Spine), *chest = f.getBone(Chest), *grip = f.grips[hand];
  clipsOwn(spine);
  clipsOwn(chest);
  shortBy = 0;
  if (weight <= 0) return forget(spine), forget(chest);
  f.object->updateWorldMatrix(true, true);
  // the way it should lie, in the scene: along the line asked for, upright but for the lean
  const Quat root = f.object->getWorldQuaternion();
  constexpr double D = PI / 180;
  const double y = yaw * D, p = pitch * D, l = -lean * D;
  const Vec3 fwd(sin(y) * cos(p), sin(p), cos(y) * cos(p)), side(cos(y), 0, -sin(y)), up = Vec3().crossVectors(fwd, side);
  Quat want = Quat().setFromRotationMatrix(Mat4().makeBasis(side, up, fwd)).multiply(Quat().setFromAxisAngle({0, 0, 1}, l)).premultiply(root);
  // the way it lies: its barrel, and upright about it (how the clip has the gun laid over is the clip's)
  const Vec3 now = Vec3(0, 0, 1).applyQuaternion(grip->getWorldQuaternion()).applyQuaternion(root.clone().invert());
  const Vec3 left = Vec3(now.z, 0, -now.x).normalize(), over = Vec3().crossVectors(now, left);
  const Quat lies = Quat().setFromRotationMatrix(Mat4().makeBasis(left, over, now)).premultiply(root);
  Quat delta = want.multiply(lies.clone().invert());
  if (weight < 1) delta.slerp(Quat(), 1 - weight);
  // the waist takes half of the turn and the chest the rest of it, and all that hangs on the chest goes along
  const Quat spineWas = spine->quaternion, chestWas = chest->quaternion;
  const Quat hips = spine->parent->getWorldQuaternion();
  want = delta.clone().multiply(hips.clone().multiply(spine->quaternion).multiply(chest->quaternion));
  const Quat waist = hips.clone().multiply(spine->quaternion);
  spine->quaternion = delta.slerp(Quat(), 0.5).multiply(waist).premultiply(hips.clone().invert());
  chest->quaternion = hips.clone().multiply(spine->quaternion).invert().multiply(want);
  if (anim::limiting.on) anim::clampSpine(spine->quaternion, chest->quaternion);
  // what a back would not do
  shortBy = hips.clone().multiply(spine->quaternion).multiply(chest->quaternion).angleTo(want) / D;
  if (shortBy < 0.01) shortBy = 0;
  spine->updateWorldMatrix(false, true);
  madeOf(spine, spineWas);
  madeOf(chest, chestWas);
}

void Aimer::release() {
  for (const Bone b : {Spine, Chest}) clipsOwn(f.getBone(b)), forget(f.getBone(b));
}

}  // namespace fx::world
