#pragma once
#include "flesh.h"

namespace fx::animals {

/** A colour as paint is mixed: red, green, blue, 0 to 1, as on the screen. */
using RGB = V3;
RGB rgb(std::string_view hex);
Str hexOf(const RGB& c);

/** One place of the coat, as the paint is asked about it: where on a form it is (`Place`), and the rest. */
struct Spot : Place {
  /** Where it is on the animal as it stands, and the way out. */
  double x = 0, y = 0, z = 0;
  double nx = 0, ny = 1, nz = 0;
  /** What is dug out here (`mouth`, `nostril`), or "" for nothing (`p.cut = {}`). */
  std::string_view cut;
  /** Something that is not the skin itself but has the coat's colour: a lock of hair, an ear's shell ('ear', 'earIn', 'lock', 'lid' …). '' for the skin. */
  std::string_view on;
  /** The colour so far. */
  RGB c{1, 1, 1};

  /** All of it this colour. */
  Spot& set(const RGB& v) { c = v; return *this; }
  /** So much of another colour over it (0 to 1). */
  Spot& mix(const RGB& v, double w = 1) {
    if (w > 0) { const double k = w > 1 ? 1 : w; for (int i = 0; i < 3; i++) c[i] += (v[i] - c[i]) * k; }
    return *this;
  }
  /** Darker (under 1) or lighter. */
  Spot& tone(double v) { for (double& e : c) e *= v; return *this; }
  /** How near it is to a point, 1 at it and 0 from `r` on. */
  double near(const V3& p, double r, double soft = 1) const { return 1 - smoothstep(r * (1 - soft), r, hyp(x - p[0], y - p[1], z - p[2])); }
  /** How far it is from a line through points. `mirrored`: from the same line on the other side as well. */
  double from(const List<V3>& line, bool mirrored = false) const;
  /** How much this place is underneath: 1 under the belly, 0 on the back. `at` is the angle where it changes (0: halfway up the side; -40: well under), `soft` over how many degrees. */
  double under(double at = -20, double soft = 30) const { return 1 - smoothstep(at - soft / 2, at + soft / 2, round); }
};

// ---- patterns: all of them of a place in space, so they run on from the trunk to a leg and an ear without a seam ------------------------------
/** Smooth noise, 0 to 1; `size` is how big a blob of it is, reference units. */
double noise(double x, double y, double z, double size, double seed = 0);
/** Noise with finer noise on it. */
double cloud(double x, double y, double z, double size, double seed = 0);
struct Cell { double d = 0, d2 = 0, id = 0, x = 0, y = 0, z = 0; };
/**
 * The nearest of points strewn through space, one to a cell of `size`: how far it is (`d`, in cells), how far the next
 * is (`d2`), a number of its own (`id`, 0 to 1) and where it is from here (`x`, `y`, `z`). Spots, rosettes, scales, a
 * giraffe's patches (`d2 - d` is small on the lines between them).
 */
Cell cells(double x, double y, double z, double size, double seed = 0, double jitter = 0.8);
/** An edge as a brush leaves it: 0 below `at`, 1 above, over `soft`. */
inline double edge(double v, double at, double soft = 0.04) { return smoothstep(at - soft / 2, at + soft / 2, v); }
/** Round spots strewn over the coat, 0 to 1: `size` from one to the next, `fill` how much of that a spot is (0.3), no two alike. */
double spots(const Spot& p, double size, double fill = 0.32, double seed = 0, double soft = 0.06);
/** A leopard's rosettes: [the broken ring, the middle of it], each 0 to 1. */
V2 rosettes(const Spot& p, double size, double seed = 0);
/** Patches with a wandering edge, as on a cow or a cat: `much` of the coat (0 to 1) at blobs of `size`. */
double patches(const Spot& p, double size, double much = 0.5, double seed = 0, double soft = 0.02);
/** Stripes across a coordinate `v` (any: `p.z`, `p.along`), one every `gap`, `fill` of it dark, wandering by `wild`. They run to a point where `fill` goes to 0. */
double stripes(const Spot& p, double v, double gap, double fill = 0.45, double wild = 0.5, double seed = 0, double soft = 0.08);
/**
 * Pen strokes that lie along the fur, 0 to 1: `len` long and `gap` apart (reference units), `much` of the places that
 * could have one. They follow the form the place is on, from its first key to its last.
 */
double strokes(const Spot& p, double len = 0.05, double gap = 0.012, double much = 0.4, double seed = 0);

// ---- the coat's own texture --------------------------------------------------------------------------------------------------------------------
struct Atlas {
  /** The mesh again with its vertices apart where two pieces of the texture meet, and where each is on it. */
  Floats pos, nor, uv;
  std::vector<uint16_t> si;
  Floats sw;
  std::vector<uint32_t> idx;
  /** For each vertex, the one of the flesh mesh it is. */
  std::vector<uint32_t> of;
  /** Side of the texture, pixels. */
  int size = 0;
};

/**
 * The skin laid out flat: pieces of it that face one of six ways, each seen from there, packed into a square. `fine`
 * says how many times more room a place gets than the rest (the head).
 */
Atlas layOut(const FleshMesh& m, int size, const Fn<double(double x, double y, double z)>& fine = {});

using Paint = Fn<void(Spot& p)>;

/** The coat painted: every pixel of the texture that is skin is asked for once. Four bytes to a pixel, sRGB, its rows from below. */
std::vector<uint8_t> paintCoat(const Flesh& flesh, const FleshMesh& m, const Atlas& a, const Paint& paint);

}  // namespace fx::animals
