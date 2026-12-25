// Tileable comic-style textures, reckoned and not painted (src/textures.ts).
#pragma once
#include "base.h"

namespace fx {

/** A picture: four bytes a pixel, row by row. */
struct DataTexture {
  std::vector<uint8_t> data;
  int width = 0, height = 0;
  /** Its colours are written as a screen has them, not linear. */
  bool srgb = false;
  bool repeatS = true, repeatT = true;
  int anisotropy = 4;
  Str name;
};
/** One texture is shared by everything that is painted with it. */
using Texture = std::shared_ptr<DataTexture>;

/**
 * Procedural, tileable comic-style textures: one small hand-inked tile per material kind, shared by every material of
 * that kind and tinted by the material colour.
 *
 * Conventions: UVs are in units of 0.25 m (see `addGrid`) and each kind repeats `repeat` times per unit, baked into the UVs.
 */
struct TextureSet {
  /** Albedo multiplier (sRGB), tinted by the material's colour. */
  Texture map;
  /** The grain as normals, and how rough it is (green) and how much metal (blue): only a realistic surface has them. */
  Texture normalMap;
  Texture roughnessMap;
  /** Tiles per UV unit (0.25 m). Always even, so closed loops stay seamless. */
  double repeat = 1;
};

/** The side of a tile, in pixels. */
inline constexpr int TILE = 256;

// ---- tileable noise ----------------------------------------------------------
/** A number in 0 … 1 for a place on a grid. */
double h2(double x, double y, double seed);
/** Value noise with fx × fy cells per tile (u, v in 0..1). */
double noise(double u, double v, int fx, int fy, int seed);
double fbm(double u, double v, int f, int oct, int seed);
/** Worley noise: the distances to the nearest point and the next, in cell units, f cells per tile. */
V2 cells(double u, double v, int f, int seed);
inline double fr(double x) { return x - floor(x); }
inline double sat(double x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
inline double ss(double a, double b, double x) { const double t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); }

// ---- ink ---------------------------------------------------------------------
/**
 * Pen strokes, rasterised into a tile that wraps: clusters of roughly parallel
 * strokes (hatching), each one tapered like a brush-pen line.
 */
struct StrokeSpec {
  /** Clusters per tile. */
  double n = 0;
  /** Strokes per cluster. */
  V2 per{};
  /** Stroke length, pixels. */
  V2 len{};
  /** Widest half-width, pixels. */
  double width = 0;
  /** Mean direction (radians, 0 = along u) and how far clusters stray from it. */
  double angle = 0;
  double spread = 0;
  /** Distance between the strokes of a cluster, pixels. */
  double gap = 0;
  /** Sideways bow of a stroke as a fraction of its length. */
  double bow = 0.04;
};
Floats strokes(double seed, const StrokeSpec& sp, int size = TILE);

/** How dark a band woven on tablets is at a place of its tile (0 … 1): a net of lozenges, two to the tile either way, with a smaller lozenge in each, its edges in steps. */
double braided(double u, double v);

Texture tex(std::vector<uint8_t> data, bool srgb, int size = TILE);
/** height field → glTF-convention normal map (wraps at the edges). */
std::vector<uint8_t> normalsFromHeight(const Floats& h, int w, int hgt, double strength, bool wrap = true);
/** Linear 0 to 1 as an sRGB byte: `round(255 * pow(x, 1 / 2.2))`, looked up. */
uint8_t toSRGB(double x);

/**
 * The shared inked texture of a material kind (`parts::MatKind`), or null for smooth kinds (glass, plastic, eyes).
 * `wear` 1..3 gives the same drawing with use on it: scuffs, stains and frayed threads on cloth, scratches and rust on
 * metal. `hatch` is how strong the pen's hatching is, from 0 (none) to 1; hair and fur, which are drawn with the pen and
 * not shaded with it, keep theirs. What is given stays for good.
 */
const TextureSet* getTextures(std::string_view kind, double wear = 0, double hatch = 1);
/** The tile a texture of `getTextures` is of (told by its name) with its hatching as strong as `hatch`; null for a texture that is no such tile. */
const std::vector<uint8_t>* hatched(std::string_view name, double hatch);
/** Tiles per UV unit for a kind (1 when it has no texture). */
double uvRepeat(std::string_view kind);

}  // namespace fx
