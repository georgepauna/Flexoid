// (after three.js r187, MIT, © 2010-2026 three.js authors: native/src/three/LICENSE)
#include "scene.h"

namespace fx {

Object3D::~Object3D() { for (const auto& c : children) c->parent = nullptr; }

Object3D& Object3D::add(std::shared_ptr<Object3D> o) {
  o->removeFromParent();
  o->parent = this;
  children.push_back(std::move(o));
  return *this;
}
std::shared_ptr<Object3D> Object3D::remove(Object3D* o) {
  const auto at = std::find_if(children.begin(), children.end(), [&](const auto& c) { return c.get() == o; });
  if (at == children.end()) return nullptr;
  std::shared_ptr<Object3D> out = std::move(*at);
  children.erase(at);
  out->parent = nullptr;
  return out;
}
Object3D& Object3D::clear() {
  for (const auto& c : children) c->parent = nullptr;
  children.clear();
  return *this;
}
Object3D& Object3D::attach(std::shared_ptr<Object3D> o) {
  updateWorldMatrix(true, false);
  Mat4 m = matrixWorld.clone().invert();
  if (o->parent) {
    o->parent->updateWorldMatrix(true, false);
    m.multiply(o->parent->matrixWorld);
  }
  o->applyMatrix4(m);
  add(o);
  o->updateWorldMatrix(false, true);
  return *this;
}
Object3D* Object3D::getObjectByName(std::string_view called) {
  if (name == called) return this;
  for (const auto& c : children) if (Object3D* found = c->getObjectByName(called)) return found;
  return nullptr;
}
void Object3D::applyMatrix4(const Mat4& m) {
  updateMatrix();
  matrix.premultiply(m);
  matrix.decompose(position, quaternion, scale);
}
void Object3D::lookAt(const Vec3& target) {
  updateWorldMatrix(true, false);
  quaternion.setFromRotationMatrix(Mat4().lookAt(target, Vec3().setFromMatrixPosition(matrixWorld), {0, 1, 0}));
  if (parent) quaternion.premultiply(Quat().setFromRotationMatrix(Mat4().extractRotation(parent->matrixWorld)).invert());
}
void Object3D::place() {
  updateMatrix();
  if (parent) matrixWorld.multiplyMatrices(parent->matrixWorld, matrix);
  else matrixWorld = matrix;
}
void Object3D::updateMatrixWorld(bool) {
  place();
  for (const auto& c : children) c->updateMatrixWorld(true);
}
void Object3D::updateWorldMatrix(bool parents, bool under) {
  if (parents && parent) parent->updateWorldMatrix(true, false);
  place();
  if (under) for (const auto& c : children) c->updateWorldMatrix(false, true);
}

Skeleton::Skeleton(List<Joint*> all) : bones(std::move(all)) {
  for (const Joint* b : bones) boneInverses.push_back(b->matrixWorld.clone().invert());
}

void Mesh::updateMorphTargets() {
  if (!geometry || geometry->morphs.empty()) return;
  morphTargetInfluences.assign(geometry->morphs.size(), 0);
  morphTargetDictionary.clear();
  for (int i = 0; i < int(geometry->morphs.size()); i++) {
    const Str& called = geometry->morphs[i].name;
    morphTargetDictionary[called.empty() ? std::to_string(i) : called] = i;
  }
}

}  // namespace fx
