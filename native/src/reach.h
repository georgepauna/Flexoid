#pragma once
#include "base.h"

namespace fx {

struct Object3D;
struct SkinnedMesh;

/**
 * How far from its hips a skinned mesh can come in any pose. A bone turns and does not stretch, so a point stays as
 * near the joint it hangs on as it was made, and that joint as near the hips as the bones between them are long.
 */
double reachOf(const SkinnedMesh& mesh, const Object3D* hips);

}  // namespace fx
