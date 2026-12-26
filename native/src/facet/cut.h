#pragma once
#include "../base.h"

namespace fx::facet {

/**
 * A fine mesh cut down to big triangles. Edges are drawn together one at a time, always onto a corner that was there:
 * so whatever a corner carries (its bones, what a face shape does to it) goes on being true of it, and nothing has to
 * be worked out again. Which edge goes next is told by how long it is against the length wanted there, and by how far
 * the surface would come away from where it was (the sum of the planes a corner stands for).
 */
struct Cut {
  /** Corners, three numbers each, and triangles over them. */
  const Floats& pos;
  const List<int>& idx;
  /** By corner: which way the smooth surface faces there. A triangle never ends up facing away from it. */
  const Floats& nor;
  /** By corner: how long an edge is to be there, and how far the surface may come away from where it was. */
  Floats& size;
  Floats& give;
  /** By corner: 1 for one that stays whatever happens. */
  List<uint8_t>& pin;
  /** By triangle: what it is part of. The line between two of these holds, as an open edge does. */
  const List<int>& region;
  /** By corner: 1 for one that is seen. A corner that takes in one that is seen is seen. */
  List<uint8_t>& seen;
  /** What is added up over the corners each one takes in (`parts` numbers a corner), by the surface they stand for. */
  Doubles& sums;
  int parts = 0;
  /** By corner: 1 for cloth that hangs free of the body. */
  const List<uint8_t>& hangs;
  /** By corner: the four bones it hangs on, and how much on each. Two that move apart are not drawn together over one flat side. */
  const List<uint16_t>& si;
  const Floats& sw;
  /** By corner: how thin a triangle may be made there, where that is thinner than usual (1 for even sides): what is narrow has room for no other. */
  Floats& slim;
  /** By corner, 0 to 3: two that lie in one place and have different numbers are not one (the lips of a closed mouth, which opens). */
  const List<uint8_t>& apart;
  /** For a figure further off: how many times bigger the triangles are to be made next, once they are as big as `size` says, and so on. The corners of each step are some of those of the one before. */
  Doubles steps;
  /** Corners inside a flat stretch may be put in the middle of those round them, so that sides come out alike (`Pieces.pos`). */
  List<uint8_t> even = {};
  /** By corner: which way the folds of the cloth run there, one long, or nothing. Triangles are longer that way, by `STRETCH`. Empty where there are none. */
  Floats runs = {};
};
struct Pieces {
  /** Triangles that are left, by the corners of the mesh that was given, and the region of each. */
  List<int> tri;
  List<int> region;
  /** Where the corners are now, where any was put elsewhere. */
  Floats pos;
};

/** A number from 0 to 1 that is always the same for the same place. */
double chance(double x, double y, double z, double n);

Pieces cut(const Cut& m);

}  // namespace fx::facet
