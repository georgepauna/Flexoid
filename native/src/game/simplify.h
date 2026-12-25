#pragma once
#include "../base.h"

namespace fx::game {

/**
 * Per vertex, the grids that lie under it (or over it): each one's mesh by `id` (-1: no more), the grid's place
 * in that mesh's `grids`, where on the grid as a row and a column with their fractions, and how far off it is.
 */
struct Lie {
  /** How many of them a vertex has places for; those it has come first. */
  int per = 1;
  List<int> mesh;
  List<int> grid;
  Floats row;
  Floats col;
  Floats gap;
};

/** A picture a mesh is painted with, and where its vertices are on it. */
struct Painting {
  const Floats* uv = nullptr;
  const std::vector<uint8_t>* data = nullptr;
  int size = 0;
};

/**
 * Thinning for the game build. Nearly everything a character is made of is a
 * grid (a loft, a sweep, a ball, a sheet), so the mesh is thinned the way it
 * was made: whole rows and columns come out, cheapest first, until the figure
 * fits its triangle budget. What is left keeps its own vertices, so normals,
 * UVs, painted colours and skin weights need no interpolation, and a seam
 * stays a seam.
 *
 * The cost of taking a line out is how far the surface moves (the removed
 * points against the straight run between the lines either side) and how far
 * the skin weights would be off, as a distance: the rows that carry an elbow
 * are straight in the T-pose and would otherwise be the first to go.
 *
 * What is a pointer here is somebody else's, and only looked at.
 */
struct ThinMesh {
  const Floats* pos = nullptr;
  const List<uint16_t>* si = nullptr;
  const Floats* sw = nullptr;
  /** The vertices where they are in a few poses of the figure: a line costs as far as its points are out of place in any of them. */
  List<Floats> poses;
  const List<uint32_t>* idx = nullptr;
  /** (first vertex, rows, columns) per grid, as Sink records them. */
  const List<int>* grids = nullptr;
  /** Triangles to leave out before counting (hidden under something), one flag each. */
  const List<uint8_t>* hidden = nullptr;
  /** What a line's shape costs is multiplied by this: above 1 for what should keep its shape longest (the face). */
  double care = 1;
  /** The same grid by grid, on top of `care`: where some of a mesh matters more than the rest (what sheathes a thing). */
  Floats cares;
  /** The fewest sides a ring of each grid keeps, where it is more than three. */
  List<int> sides;
  /** Painted colours, three per vertex: with `shade`, a line whose shade its neighbours cannot stand in for costs as well. */
  const Floats* col = nullptr;
  /** Shapes laid over the mesh (a mouth that opens), three per vertex each: a line that a shape bends at is as dear as one the surface bends at. */
  List<const Floats*> moves;
  /**
   * A picture painted on the mesh (a face), where its vertices are on it, and its pixels (RGBA, `size` square).
   * Taking a line out slides what is painted between its neighbours over the surface: that costs as far as it
   * slides, where the picture changes along the way (a lash line, a lip) and nothing where it is plain skin.
   */
  Opt<Painting> paint;
  /** Lines that never go, as (grid, axis, line) with the grid's place in `grids`; and (grid, axis, first, last) for two lines that never come to lie next to each other. As `Sink` records them. */
  List<int> frame;
  List<int> pockets;
  /** None of its grids goes altogether: a hand is thinned to a wedge and never to nothing, which would leave its fingers in the air. */
  bool whole = false;
  /**
   * For layers that lie on each other, with a `room` to keep between them: a number the others name this mesh
   * by, its normals, and per vertex the grid straight under it and the one over it.
   */
  int id = -1;
  const Floats* nor = nullptr;
  Opt<Lie> under;
  Opt<Lie> over;
};

struct ThinResult {
  /** New triangle lists, one per mesh. */
  List<List<uint32_t>> idx;
  int triangles = 0;
  /** The largest cost paid, in the units of the positions. */
  double worst = 0;
};

/**
 * `target`: stop at this many triangles. `tolerance`: stop sooner, when the
 * cheapest line left would cost more than this (a length): with a target of 0
 * the figure is thinned by what is lost and not by a count. `shade` is the
 * length one whole step of painted colour (black to white) counts as. `bits`:
 * what is no grid (a box: a key, a stud, a fringe) may go as well, each whole
 * and at half its size, which is what a ball costs that is taken away; and a
 * rod that would be gone costs half its length, not its thickness. What a
 * thing's own length is measured to stays.
 */
/** The box round all of these points. */
struct Bounds {
  V3 lo{INF, INF, INF}, hi{-INF, -INF, -INF};
  void take(const Floats& p);
};
ThinResult thin(const List<const ThinMesh*>& meshes, double target, double lever, double tolerance = INF, double shade = 0, double room = 0, bool bits = false);

}  // namespace fx::game
