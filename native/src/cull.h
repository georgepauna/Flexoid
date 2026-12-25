#pragma once
#include "three/scene.h"

namespace fx {

/**
 * The room a skinned mesh of a figure takes, wherever the figure has gone: a sphere about its hips as they are now, as
 * wide as the mesh can reach in any pose. A renderer asks for it to leave out what the camera (or a light's) does not
 * see. In three.js it is the mesh's `boundingSphere` and moves by itself; here it is asked each time (`now`), once the
 * bones are where they are to be drawn. The mesh and the hips have to outlive it.
 */
class FigureSphere {
  mutable double reach = -1;
 public:
  const SkinnedMesh* mesh;
  const Object3D* hips;
  /** How much further a bone that a clip stretches takes it (a spout, a tongue): `reachOf` counts on bones that only turn. */
  double more = 0;

  FigureSphere(const SkinnedMesh* mesh, const Object3D* hips) : mesh(mesh), hips(hips) {}
  /** In the mesh's own space, as three.js has it: `sphere.now().applyMatrix4(mesh->matrixWorld)` is where it is in the scene. */
  Vec3 center() const;
  /** (worked out when it is first asked for: a figure made and never drawn does without) */
  double radius() const;
  Sphere now() const { return {center(), radius()}; }
};

/**
 * What a renderer needs to leave out a figure that the camera does not see, whatever pose it is in: the sphere of each
 * skinned mesh of an object that has hips, a `Flexoid`'s `object` or one loaded from a file. Asked for once, and again
 * when the figure has other meshes.
 */
List<FigureSphere> cullFigure(Object3D* object);

}  // namespace fx
