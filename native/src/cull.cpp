#include "cull.h"

#include "reach.h"

namespace fx {

Vec3 FigureSphere::center() const {
  Vec3 centre;
  return centre.setFromMatrixPosition(hips->matrixWorld).applyMatrix4(mesh->bindMatrixInverse);
}

double FigureSphere::radius() const {
  if (reach < 0) reach = reachOf(*mesh, hips);
  return reach + more;
}

List<FigureSphere> cullFigure(Object3D* object) {
  List<FigureSphere> all;
  object->traverse([&](Object3D* o) {
    auto* mesh = dynamic_cast<SkinnedMesh*>(o);
    if (!mesh || !mesh->skeleton) return;
    const auto& bones = mesh->skeleton->bones;
    const auto hips = std::find_if(bones.begin(), bones.end(), [](const Joint* b) { return b->name == "Hips"; });
    if (hips == bones.end()) return;
    all.emplace_back(mesh, *hips);
    mesh->frustumCulled = true;
  });
  return all;
}

}  // namespace fx
