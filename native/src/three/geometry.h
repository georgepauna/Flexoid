// Geometries: arrays of what each vertex is, and the little three.js r187 works out on them. (MIT, © 2010-2026 three.js
// authors: native/src/three/LICENSE)
#pragma once
#include "math.h"

namespace fx {

/** A shape a geometry can be moved into (three.js's morph target): how far each vertex goes there, how it turns and how its colour changes; empty where it does not. */
struct Morph { Str name; Floats position, normal, color; };

/**
 * What three.js keeps as attributes by name has a field each here; an empty one is one that is not there.
 * Three numbers a vertex, but `uv` two, `skinIndex` and `skinWeight` four, `shade` and `inkId` one.
 */
struct Geometry {
  Str name;
  Floats position, normal, uv, color;
  /** The colours once the shadows between the pieces are laid over them: bytes, and `color` is empty then (`shadeFrom`). */
  std::vector<uint8_t> color8;
  std::vector<uint16_t> skinIndex;
  Floats skinWeight;
  /** How much of the light from all round gets there, 255 all of it (`skyShade`). */
  std::vector<uint8_t> shade;
  /** Which way hair lies (`flowing`). */
  Floats flow;
  /** What the ink is drawn between (`InkRenderer`). */
  std::vector<uint8_t> inkId;
  std::vector<uint32_t> index;
  /** Whether the index is one of 32 bits in TypeScript (`Uint32Array`), not of 16: only its fingerprint asks. */
  bool wide = false;
  /** three.js's `morphAttributes`, each shape's together; always relative to the geometry as it is. */
  List<Morph> morphs;
  Opt<Box3> boundingBox;
  Opt<Sphere> boundingSphere;
  struct {
    /** Paints its own shadows: takes only those of the others (`shadeOcclusion`). */
    bool ownShade = false;
    /** Bare skin with its muscles drawn: shadows on it stay lighter. */
    bool bareSkin = false;
  } userData;

  /** How many vertices there are. */
  int count() const { return static_cast<int>(position.size() / 3); }
  bool hasColor() const { return !color.empty() || !color8.empty(); }
  /** Takes an index of any whole numbers; 32 bits only where one asks for it, as three.js chooses. */
  template <class I> Geometry& setIndex(const List<I>& ix) {
    index.assign(ix.begin(), ix.end());
    wide = std::any_of(index.begin(), index.end(), [](uint32_t i) { return i >= 65535; });
    return *this;
  }
  Geometry& applyMatrix4(const Mat4& matrix);
  Geometry& scale(double x, double y, double z) { return applyMatrix4(Mat4().makeScale(x, y, z)); }
  void computeBoundingBox();
  void computeBoundingSphere();
  void computeVertexNormals();
  /** A copy, without what bounds it (as three.js: that is worked out again). */
  Geometry clone() const;
};

}  // namespace fx
