#pragma once
#include "../expression.h"
#include "head.h"

namespace fx { struct Mesh; }
namespace fx::body {

/** The shapes of a face that moves (`expression.h` names them and drives them), laid over a built head, its eyes and what is worn on it. */

/** What each shape of the head adds to the grid's points (rows × cols × 3, in reference space), by `HeadShape`. */
std::array<Floats, HEAD_SHAPE_COUNT> headShapes(const HeadGrid& g);
/** What each shape of the eyes adds to the points of the eye mesh, by `EyeShape` counted from `lookLeft`: `pos` gives a point of the mesh, `K` its scale. */
std::array<Floats, EYE_SHAPE_COUNT> eyeShapes(const HeadGrid& g, double K, int count, const Fn<Vec3(int i)>& pos);

struct FaceMeshes {
  /** The head: "body_head". */
  Mesh* head = nullptr;
  /** The eyes: "body_eye". */
  Mesh* eye = nullptr;
  /** Brows and lashes, where they are hairs and not paint. */
  struct { Mesh* brow = nullptr; Mesh* lash = nullptr; } hairs;
  /** Hair on the jaw and the lips, which goes where they go. */
  List<Mesh*> beard;
  /** Hats and masks: what lies close on the jaw rides on it (a chin strap, a cloth mask); a shell that stands clear stays as it is. */
  List<Mesh*> worn;
};

/**
 * Lay the face shapes over a built character. `K` is the character's scale (geometry is reference space × K).
 * Returns how far the mouth opens: 1, or less when something covers it.
 */
double shapeFace(const HeadGrid& g, double K, const FaceMeshes& meshes);

}  // namespace fx::body
