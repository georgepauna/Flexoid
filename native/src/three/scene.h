// The tree of things a figure stands in, as three.js has it: what each is turned, moved and scaled by against its parent,
// and the meshes that hang on it. Nothing here draws. (after three.js r187, MIT: native/src/three/LICENSE)
//
// Whoever builds an object holds it by `std::shared_ptr` (`std::make_shared<Group>()`), and its parent holds it as long as it
// is a child; everybody else takes a plain pointer. Whether one is a mesh is asked with `dynamic_cast<Mesh*>(o)`.
#pragma once
#include "geometry.h"

namespace fx {

struct Material;  // materials.h
struct UserData;  // userdata.h

struct Object3D : std::enable_shared_from_this<Object3D> {
  Str name;
  Object3D* parent = nullptr;
  List<std::shared_ptr<Object3D>> children;
  Vec3 position;
  Quat quaternion;
  Vec3 scale{1, 1, 1};
  Mat4 matrix, matrixWorld;
  bool visible = true, castShadow = false, receiveShadow = false, frustumCulled = true;
  /** What it says of itself; null where it says nothing (`said(object)`). */
  std::shared_ptr<UserData> userData;

  Object3D() = default;
  Object3D(const Object3D&) = delete;
  Object3D& operator=(const Object3D&) = delete;
  virtual ~Object3D();

  /** Takes it from where it was. (A plain pointer has to be to one that is held by a `shared_ptr` somewhere.) */
  Object3D& add(std::shared_ptr<Object3D> o);
  Object3D& add(Object3D* o) { return add(o->shared_from_this()); }
  /** Gives back what was taken out, for whoever wants to keep it; null if it was no child. */
  std::shared_ptr<Object3D> remove(Object3D* o);
  std::shared_ptr<Object3D> removeFromParent() { return parent ? parent->remove(this) : nullptr; }
  Object3D& clear();
  /** Makes it this one's child and leaves it where it is in the world. */
  Object3D& attach(std::shared_ptr<Object3D> o);
  Object3D& attach(Object3D* o) { return attach(o->shared_from_this()); }
  /** Itself or the first under it by that name, or null. */
  Object3D* getObjectByName(std::string_view name);
  /** Itself, then all that is under it. */
  template <class F> void traverse(F&& callback) { callback(this); for (const auto& c : children) c->traverse(callback); }

  void applyMatrix4(const Mat4& m);
  Object3D& translateX(double distance) { return translate({1, 0, 0}, distance); }
  Object3D& translateY(double distance) { return translate({0, 1, 0}, distance); }
  Object3D& translateZ(double distance) { return translate({0, 0, 1}, distance); }
  /** These two change the place they are given and give it back. */
  Vec3& localToWorld(Vec3& v) { updateWorldMatrix(true, false); return v.applyMatrix4(matrixWorld); }
  Vec3& worldToLocal(Vec3& v) { updateWorldMatrix(true, false); return v.applyMatrix4(matrixWorld.clone().invert()); }
  Vec3 localToWorld(Vec3&& v) { return localToWorld(v); }
  Vec3 worldToLocal(Vec3&& v) { return worldToLocal(v); }
  void lookAt(const Vec3& target);
  Vec3 getWorldPosition() { updateWorldMatrix(true, false); return Vec3().setFromMatrixPosition(matrixWorld); }
  Vec3& getWorldPosition(Vec3& target) { return target = getWorldPosition(); }
  Quat getWorldQuaternion() { Quat q; return getWorldQuaternion(q); }
  Quat& getWorldQuaternion(Quat& target) { updateWorldMatrix(true, false); Vec3 p, s; matrixWorld.decompose(p, target, s); return target; }
  void updateMatrix() { matrix.compose(position, quaternion, scale); }
  void updateMatrixWorld(bool force = false);
  void updateWorldMatrix(bool parents, bool children);

 private:
  Object3D& translate(Vec3 axis, double distance) { position.add(axis.applyQuaternion(quaternion).multiplyScalar(distance)); return *this; }
  void place();
};

struct Group : Object3D {};
/** A bone of a skeleton (three.js's `Bone`, which here is the list of the figure's). */
struct Joint : Object3D {};

struct Skeleton {
  List<Joint*> bones;
  /** From the figure as it was made to each bone. */
  List<Mat4> boneInverses;
  Skeleton() = default;
  /** (without them: from where the bones are now) */
  explicit Skeleton(List<Joint*> bones);
  Skeleton(List<Joint*> bones, List<Mat4> inverses) : bones(std::move(bones)), boneInverses(std::move(inverses)) {}
};

struct Mesh : Object3D {
  std::shared_ptr<Geometry> geometry;
  std::shared_ptr<Material> material;
  /** How far the geometry is in each of its shapes, and which is which; both empty where it has none. */
  Doubles morphTargetInfluences;
  Named<int> morphTargetDictionary;
  Mesh() : geometry(std::make_shared<Geometry>()) {}
  Mesh(std::shared_ptr<Geometry> geometry, std::shared_ptr<Material> material) : geometry(std::move(geometry)), material(std::move(material)) { updateMorphTargets(); }
  /** Reads the geometry's shapes anew, all of them at 0. Where it has none, nothing is changed. */
  void updateMorphTargets();
};

struct SkinnedMesh : Mesh {
  std::shared_ptr<Skeleton> skeleton;
  Mat4 bindMatrix, bindMatrixInverse;
  Opt<Sphere> boundingSphere;
  using Mesh::Mesh;
  void bind(std::shared_ptr<Skeleton> s) { bind(std::move(s), matrixWorld); }
  void bind(std::shared_ptr<Skeleton> s, const Mat4& m) { skeleton = std::move(s), bindMatrix = m, bindMatrixInverse = m.clone().invert(); }
};

}  // namespace fx
