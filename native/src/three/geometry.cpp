// (after three.js r187, MIT, © 2010-2026 three.js authors: native/src/three/LICENSE)
#include "geometry.h"

namespace fx {

Geometry& Geometry::applyMatrix4(const Mat4& matrix) {
  Vec3 v;
  for (int i = 0, n = count(); i < n; i++) v.fromArray(position, i * 3).applyMatrix4(matrix).toArray(position, i * 3);
  if (!normal.empty()) {
    const Mat3 m = Mat3().getNormalMatrix(matrix);
    for (int i = 0, n = int(normal.size() / 3); i < n; i++) v.fromArray(normal, i * 3).applyMatrix3(m).normalize().toArray(normal, i * 3);
  }
  if (boundingBox) computeBoundingBox();
  if (boundingSphere) computeBoundingSphere();
  return *this;
}
void Geometry::computeBoundingBox() {
  if (!boundingBox) boundingBox.emplace();
  if (!position.empty()) boundingBox->setFromBufferAttribute(position);
}
void Geometry::computeBoundingSphere() {
  if (!boundingSphere) boundingSphere.emplace();
  if (position.empty()) return;
  Vec3& center = boundingSphere->center;
  center = Box3().setFromBufferAttribute(position).getCenter();
  double most = 0;
  for (int i = 0, n = count(); i < n; i++) most = max(most, center.distanceToSquared(Vec3().fromArray(position, i * 3)));
  boundingSphere->radius = fx::sqrt(most);
}
void Geometry::computeVertexNormals() {
  if (position.empty()) return;
  normal.assign(position.size(), 0);
  const bool indexed = !index.empty();
  for (int i = 0, n = indexed ? int(index.size()) : count(); i < n; i += 3) {
    const int a = indexed ? index[i] : i, b = indexed ? index[i + 1] : i + 1, c = indexed ? index[i + 2] : i + 2;
    const Vec3 pB = Vec3().fromArray(position, b * 3);
    Vec3 cb = Vec3().fromArray(position, c * 3) - pB;
    cb.cross(Vec3().fromArray(position, a * 3) - pB);
    // (corners nobody shares take the normal as it is: added to a nought, a minus nought would lose its sign)
    if (!indexed) { for (int k = 0; k < 3; k++) cb.toArray(normal, (i + k) * 3); continue; }
    const Vec3 nA = Vec3().fromArray(normal, a * 3) + cb, nB = Vec3().fromArray(normal, b * 3) + cb, nC = Vec3().fromArray(normal, c * 3) + cb;
    nA.toArray(normal, a * 3);
    nB.toArray(normal, b * 3);
    nC.toArray(normal, c * 3);
  }
  for (int i = 0, n = count(); i < n; i++) Vec3().fromArray(normal, i * 3).normalize().toArray(normal, i * 3);
}
Geometry Geometry::clone() const {
  Geometry g = *this;
  g.boundingBox.reset(), g.boundingSphere.reset();
  return g;
}

}  // namespace fx
