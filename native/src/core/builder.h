#pragma once
#include "../three/geometry.h"
#include "../three/math.h"
#include "bones.h"
#include "tube.h"

namespace fx {

/**
 * A weld left for after thinning: the limb's ring, the points made for the band at each of the ring's (one for each
 * side of a seam of the surface), the surface's points that are under the limb, and the surface's points as a range.
 */
struct Sew {
  List<int> ring;
  List<List<int>> twins;
  List<int> buried;
  int from = 0;
  int to = 0;
};

/** The weights of a run of points, the four strongest bones of each. */
struct Skins {
  std::vector<uint8_t> i;
  Doubles w;
};

/** Vertex streams for one material channel of a part. */
class Sink {
 public:
  Doubles pos, nor, uv;
  List<int> si;
  Doubles sw;
  List<int> idx;
  /** UVs are a unique 0..1 layout (a painted texture), not tiling metres. */
  bool uniqueUV = false;
  /** How much of the painted shading in hollows and on ridges this mesh takes (`paintShading`): under 1 for one that paints its own. */
  double relief = 1;
  /** Vertices whose hollows and ridges are not painted, and how much of them is not (0..1): where a skin tucks in under another, and it shows no fold. */
  List<std::pair<int, double>> even;
  /** The contact shadows between the pieces of a figure do not fall from this mesh on itself (`shadeOcclusion`): a face, which has its own paint under a nose and a brow. */
  bool ownShade = false;
  /** How light a vertex is painted, over what its hollows and ridges give it (by vertex; NaN where nothing is said, `tone`): the parting between two locks of hair. */
  Doubles tones;
  void tone(int vertex, double v) { if (static_cast<int>(tones.size()) <= vertex) tones.resize(vertex + 1, NaN); tones[vertex] = v; }
  /** Every grid drawn into this sink, as (first vertex, rows, columns) triples: what the game build thins row by row. */
  List<int> grids;
  /** Hair drawn into it is combed out into finer strands (`strand`). */
  bool combed = false;
  /** Vertex ranges (start, end) of cloth that hangs free of the body and so hides nothing for good: skirts, cloaks. */
  List<int> loose;
  /** Those that hang in folds (only in the faceted look; `Folds` in parts/folds.h): first corner, the one past the last, how many folds there is room for, and 1 where they go all the way round; and by corner where it is among them, across and down, and how much of them shows. */
  List<int> folds;
  Doubles among;
  /** Metal of a thing in the faceted look, where what is long and flat is ground as a blade is (`cut` in props/base.h): triangles that stay as they are drawn, each with three corners of its own, as (first corner, how light it is) pairs. */
  bool flat = false;
  Doubles planes;
  /** Says that corners from `first` on hang in `n` folds, and where each is. */
  void hang(int first, int n, bool round, const Fn<V3(int v)>& at);
  /** Vertex ranges (start, end) that are out of sight at rest and come to light when a face shape moves what is before them (the teeth): a build with a face keeps them. */
  List<int> shown;
  /** Lines as in `forms`, that only a build whose face moves has a use for: the edges of the lips and of the teeth. */
  Doubles moving;
  /**
   * For a build that thins its grids (the game build): lines that hold a feature together and never go, as
   * (grid, axis, line) triples with the grid's place in `grids`, axis 0 for a row and 1 for a column; and
   * `pockets`, (grid, axis, first, last) for two lines between which one at least stays, or the hollow
   * between them closes (the one an eyeball sits in).
   */
  List<int> frame, pockets;
  /**
   * Lines that hold the form of something small, as (grid, axis, line, size): they stay as `frame`'s do in a build
   * that shows things as small as `size` (reference metres, against `GameOptions.smallest`), and are lines like any
   * other in one that does not. A finger's corners and the ring before its tip: a line of a finger costs a
   * millimetre or two, so by cost alone a finger is a thorn before a thigh has lost a row.
   */
  Doubles forms;
  /** Grids that keep their form longest in such a build, by their place in `grids`: a palm, which goes to an arrowhead before a trunk loses a row it would miss. */
  List<int> firm;
  /**
   * Small stiff things worn for themselves (a jewel in an ear), as (grid, size) pairs: the grid's place in `grids` and
   * how big the thing reads, in metres on a figure of reference size. Such a build leaves a thing out whole where it
   * shows nothing that small (`GameOptions.smallest`), and keeps it otherwise: a wire of it is not taken for a line
   * drawn on the skin it touches, and the lines of it that `frame` names stay, so what is left is its plainest solid.
   */
  Doubles small;
  /** Welds that are made once the grids have been thinned, and not before (`weld`, `sewLater`). */
  List<Sew> sews;

  int count() const { return static_cast<int>(pos.size() / 3); }
  int vertex(const Vec3& p, const Vec3& n, double u, double v, const Skin& s);
  /** A vertex whose weights are worked out already: the `k`th of `s`. */
  int packed(const Vec3& p, const Vec3& n, double u, double v, const Skins& s, int k);
};

/** Weights that are the same all over, or asked for at each point: `Skin | ((p) => Skin)`, and `(p, f)` along a sweep. */
template <class... A> class SkinBy {
  std::variant<Skin, Fn<Skin(A...)>> v;
 public:
  SkinBy(const Skin& s) : v(s) {}
  template <class F> requires(!std::is_same_v<std::decay_t<F>, SkinBy> && !std::is_same_v<std::decay_t<F>, Skin> && std::is_constructible_v<Fn<Skin(A...)>, F>)
  SkinBy(F&& f) : v(std::in_place_index<1>, std::forward<F>(f)) {}
  bool isFn() const { return v.index() == 1; }
  Skin operator()(A... a) const { return v.index() == 1 ? std::get<1>(v)(a...) : std::get<0>(v); }
};
using SkinAt = SkinBy<const Vec3&>;
using SkinAlong = SkinBy<const Vec3&, double>;

struct GridOpts {
  /** Columns wrap around (a closed ring). */
  bool closed = false;
  /** Rough outward directions (rows*cols*3), used only to pick the facing. */
  const Floats* hint = nullptr;
  bool flip = false;
  /** Extra UV tiling on top of the real-size layout. */
  Opt<V2> uv;
  /** Explicit UVs (rows*cols*2) for uniquely painted surfaces. */
  const Floats* uvs = nullptr;
  /** Leave out the quad whose first corner is row i, column j (holes). */
  Fn<bool(int i, int j)> cut;
  /**
   * Split the quad from row i, column j to the next along its other diagonal (one half of a form that is the same on
   * both sides: a face; or a quad so slanted that its usual diagonal is the long one, and cuts across the curve).
   */
  Fn<bool(int j, int i)> turned;
};

/** UVs are laid out at real size: one UV unit is this many reference metres. */
inline constexpr double UV_UNIT = 0.25;
/** Texture places from here on (u) are not places on a tile but hairs on a sheet: see `combOut` in `parts/hair.h`. */
inline constexpr double HAIRS = 100;

/**
 * Append a rows×cols quad grid with smooth normals. Degenerate rows (poles)
 * are handled, and the facing is decided from the hint so callers never have
 * to think about winding or mirrored geometry.
 */
void addGrid(Sink& sink, int rows, int cols, const Floats& P, const Fn<const Skin&(int i, int j)>& skinAt, const GridOpts& opts = {});
void addGrid(Sink& sink, int rows, int cols, const Floats& P, const Skins& skins, const GridOpts& opts = {});

/** A hole in a loft: centred on (t, theta), `half(theta)` is its half-height in t at that angle (0 outside). */
struct LoftHole {
  double t = 0;
  Fn<double(double theta)> half;
};

struct LoftOpts {
  /** Range along the tube; may depend on theta (necklines, hairlines). */
  Of<double(double theta)> from;
  Of<double(double theta)> to;
  /** Rows per unit t when the range is constant (may vary with t), else the row count. */
  Of<double(double t)> rows;
  Opt<int> cols;
  /** Exact number of evenly spaced rows (short bands, cuffs). */
  Opt<double> steps;
  /** Explicit row positions, 0..1 across the range (overrides rows and steps). */
  Opt<Doubles> ks;
  /** Partial sweep in radians, e.g. an open-front jacket. */
  Opt<V2> theta;
  /** Distance from the skin (reference metres). k runs 0..1 along the range. */
  Of<double(double k, double theta, double t)> offset;
  /** Fold the open edges inward by this thickness so cloth looks solid. */
  double lipStart = 0;
  double lipEnd = 0;
  Fn<void(Vec3& p, double k, double theta, double t)> warp;
  /** Adjust weights after the tube's own (k, theta, t, position). */
  Fn<void(Skin& s, double k, double theta, double t, const Vec3& p)> skin;
  bool flip = false;
  Opt<V2> uv;
  /** Torn ends: how much of the range (in t) is missing at each angle, from the start and from the end. */
  Fn<double(double theta)> tearStart;
  Fn<double(double theta)> tearEnd;
  /** Holes torn through the cloth. */
  List<LoftHole> holes;
  /** Angles that get a column, and places along the tube that get a row, whatever the grid's own are: those of the cloth a trim lies on (`laid` in parts/floor.h). */
  Doubles across;
  Doubles through;
  /** Moves a finished point, `off` being how far over the tube it is meant to be, and sets its weights. */
  Fn<void(Vec3& p, double theta, double t, double off, Skin& skin)> lay;
  /** Parts only: false keeps this piece whole however worn the part is, true lets it tear in a slot that normally does not. */
  Opt<bool> tear;
};

/** The outer surface of a loft as it was drawn: its points in the sink (`vc` to a row) and where on the tube each is. */
struct LoftGrid {
  int base = 0;
  int rows = 0;
  int vc = 0;
  bool closed = false;
  Doubles thetas;
  Floats t;
};

/** Draw a tube, or a shell offset from it, into a sink. */
LoftGrid loft(Sink& sink, const Tube& tube, const LoftOpts& o = {});

struct SweepOpts {
  bool closed = false;
  int cols = 8;
  /** Close the ends with a rounded tip. */
  bool caps = false;
  /** Reference "up" used to orient elliptical cross-sections. */
  Vec3 up{0, 1, 0};
  bool flip = false;
};

/** The thickness of a sweep: one number, or two for an ellipse (the half width along `up`, and the one across it). */
struct Girth {
  double along = 0, across = 0;
  bool round = true;
  Girth() = default;
  Girth(double r) : along(r), across(r) {}
  Girth(int r) : along(r), across(r) {}
  Girth(double along, double across) : along(along), across(across), round(false) {}
  Girth(const V2& r) : along(r[0]), across(r[1]), round(false) {}
};

/**
 * Sweep a round or elliptical cross-section along a polyline: straps, rims,
 * ponytails, horns, cords. radius may vary along the path (f = 0..1).
 * Two numbers make it an ellipse: the first is the half width along `up`, the second across it.
 */
void sweep(Sink& sink, const List<Vec3>& pts, const Of<Girth(double f)>& radius, const SkinAlong& skinAt, const SweepOpts& o = {});

/** Append any geometry, transformed, with rigid or computed weights. */
void addGeometry(Sink& sink, Geometry geo, const Mat4* matrix, const SkinAt& skinAt);

const Skin& rigid(Bone bone);

/**
 * Painted shading, worked out from the shape and stored as vertex colours:
 * hollows and creases go dark, raised edges catch a worn highlight, and the
 * undersides of things sit in shadow. It is what a texture painter would put
 * in by hand, and it stays with the mesh in an export (COLOR_0).
 *
 * Positions are in reference metres. `amount` scales the whole effect.
 */
Floats paintShading(const double* pos, const double* nor, const List<int>& idx, int nv, double amount = 1, double relief = 1, const List<std::pair<int, double>>& even = {});

/** What one channel of a part comes to: its geometry, and the sink it was drawn into. */
struct Built {
  Str channel;
  Geometry geometry;
  Sink* sink = nullptr;
};

/** Collects the material channels of one part and bakes a skinned geometry. */
class MeshBuilder {
 public:
  /** (by pointer: a part keeps the sink of one channel while it asks for another) */
  Named<std::shared_ptr<Sink>> sinks;

  Sink& sink(std::string_view material);
  bool empty() const;
  /** Everything drawn so far the other way round, left for right: `bone` gives the bone on the other side. */
  void mirror(const Fn<int(int index)>& bone);
  /**
   * One geometry per material channel (one material per mesh keeps exports
   * clean in every engine). scale takes positions from reference space to
   * character size.
   */
  List<Built> build(double scale, const Fn<double(const Str& channel)>& uvRepeat = {}, const Fn<double(const Str& channel)>& paint = {});
};

}  // namespace fx
