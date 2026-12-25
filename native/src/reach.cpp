#include "reach.h"

#include "three/scene.h"

namespace fx {

double reachOf(const SkinnedMesh& mesh, const Object3D* hips) {
  if (!mesh.skeleton) return INF;
  const auto& [bones, boneInverses] = *mesh.skeleton;
  const int n = static_cast<int>(bones.size());
  // where each joint was when the mesh was made, and how far from the hips the way through the bones is
  List<Vec3> at(n);
  Doubles far(n);
  for (int i = 0; i < n; i++) at[i].setFromMatrixPosition(boneInverses[i].clone().invert());
  std::unordered_map<const Object3D*, int> place;
  for (int i = 0; i < n; i++) place[bones[i]] = i;
  const auto hip = place.find(hips);
  const int h = hip == place.end() ? 0 : hip->second;
  for (int i = 0; i < n; i++)
    for (int b = i; b != h;) {
      const Object3D* up = bones[b]->parent;
      while (up && !place.contains(up)) up = up->parent;
      const int a = up ? place[up] : h;
      far[i] += hypot(at[b].x - at[a].x, at[b].y - at[a].y, at[b].z - at[a].z);
      b = a;
    }
  const Geometry& g = *mesh.geometry;
  if (!n || g.skinIndex.empty() || g.skinWeight.empty()) return INF;
  double most = 0;
  for (int i = 0; i < g.count(); i++) {
    const Vec3 v = Vec3().fromBufferAttribute(g.position, i).applyMatrix4(mesh.bindMatrix);
    for (int k = 0; k < 4; k++) {
      if (g.skinWeight[i * 4 + k] == 0) continue;
      const int b = g.skinIndex[i * 4 + k];
      const double x = v.x - at[b].x, y = v.y - at[b].y, z = v.z - at[b].z, d = far[b] + sqrt(x * x + y * y + z * z);
      if (d > most) most = d;
    }
  }
  // (and what a face shape or a pose that shifts a joint adds)
  return most * 1.08;
}

}  // namespace fx
