// What a colour channel is made of, as plain data for a bake and a renderer (src/materials.ts).
#pragma once
#include "style.h"
#include "textures.h"
#include "three/math.h"

namespace fx {

/** How a surface takes the light, where that is not as any other does: soft paint, flat colour with one hard shadow, or something alive; or as a flat triangle does, all of it alike (`facetLit`), `facetTold` on the mesh of a game build. */
enum class Shading : uint8_t { plain, painted, flat, skin, eye, hair, facet, facetTold };

struct Material {
  Str name;
  Color color{1, 1, 1};
  double roughness = 1;
  double metalness = 0;
  /** Seen from behind as well. */
  bool doubleSide = false;
  /** Its back throws a shadow as its front does: light that came in under a chin would be on the neck. */
  bool shadowBothSides = false;
  Texture map, normalMap, roughnessMap, metalnessMap, emissiveMap;
  Vec2 normalScale{1, 1};
  Color emissive{0, 0, 0};
  double emissiveIntensity = 1;
  /** How much of the light from all round it mirrors. */
  double envMapIntensity = 1;
  bool transparent = false;
  double opacity = 1;
  bool depthWrite = true;
  /** Drawn once, both faces together. */
  bool forceSinglePass = false;
  double alphaTest = 0;
  bool alphaToCoverage = false;
  /** Shading is painted into the vertices' colours. */
  bool vertexColors = false;
  Shading shading = Shading::plain;
  /** (of a faceted one) it gives light of its own, as much as the first number of `uv` says. */
  bool glows = false;
  /** (of an eye) how far out on it the iris goes. */
  double iris = 0;

  // what the library says of it
  /** The kind it was made of (`parts::MatKind`). */
  Str kind;
  int wear = 0;
  /** How strongly shading is painted onto it, 0 to 1. */
  double paint = 0;
  double uvRepeat = 1;
  /** Its hair runs somewhere, which a renderer wants to know (`flowing` in flesh.h). */
  bool flows = false;
};

/** The colour of fingernails that are not painted: the skin's own tone, paler and pinker. */
Str bareNails(std::string_view skin);

/**
 * What is left of a colour at a wear level (0 pristine … 3 torn): cloth fades
 * and takes on dust, metal dulls toward rust, lights go dim. Skin and hair are
 * left alone.
 */
Color weathered(std::string_view color, std::string_view kind, double level);

struct MaterialOptions {
  double opacity = 1;
  /** Wear level 0..3: fades the colour and swaps in a more scuffed and stained texture. */
  double wear = 0;
  /** `Style.surface`: what the tiles and the shading are (`surfaceKind`): what the material is made of (real.h), soft paint, ink, or flat colour. */
  double surface = STYLES.inked;
  /** False: without the shared detail textures (flat colour, smallest export). */
  bool textures = true;
};

/**
 * A material for one colour channel. The hand-inked look comes from a small
 * tiling texture shared per kind; the colour stays a plain material colour,
 * so recolouring never touches a texture.
 */
std::shared_ptr<Material> makeMaterial(std::string_view name, std::string_view kind, std::string_view color, const MaterialOptions& o = {});

}  // namespace fx
