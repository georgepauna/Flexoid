#pragma once
#include "../base.h"

namespace fx::facet {

/**
 * A fine mesh cut down to big triangles. Edges are drawn together one at a time, always onto a corner that was there:
 * so whatever a corner carries (its bones, what a face shape does to it) goes on being true of it, and nothing has to
 * be worked out again. Which edge goes next is told by how long it is against the length wanted there, and by how far
 * the surface would come away from where it was (the sum of the planes a corner stands for).
 *
 * This is the mesh, as it is however big its triangles are to be. The lists are somebody else's, and stay where they are for as long as it is cut.
 */
struct Whole {
  /** Corners, three numbers each, and triangles over them. */
  const Floats& pos;
  const List<int>& idx;
  /** By corner: which way the smooth surface faces there. A triangle never ends up facing away from it. */
  const Floats& nor;
  /** By triangle: what it is part of. The line between two of these holds, as an open edge does. */
  const List<int>& region;
  /** What is added up over the corners each one takes in (`parts` numbers a corner), by the surface they stand for. */
  const Doubles& sums;
  int parts = 0;
  /** By corner: 1 for cloth that hangs free of the body. */
  const List<uint8_t>& hangs;
  /** By corner: the four bones it hangs on, and how much on each. Two that move apart are not drawn together over one flat side. */
  const List<uint16_t>& si;
  const Floats& sw;
  /** By corner, 0 to 3: two that lie in one place and have different numbers are not one (the lips of a closed mouth, which opens). */
  const List<uint8_t>& apart;
  /** Corners inside a flat stretch may be put in the middle of those round them, so that sides come out alike (`Pieces.pos`). */
  const List<uint8_t>& even;
  /** By corner: which way hair runs there, one long, or nothing. Triangles are longer that way, by `STRETCH`. Empty where there are none. */
  const Floats& runs;
};
/** How it is to be cut this time. */
struct Wanted {
  /** By triangle: 1 for one that is not there. */
  const List<uint8_t>& out;
  /** By corner: how long an edge is to be there, and how far the surface may come away from where it was. */
  const Floats& size;
  const Floats& give;
  /** By corner: how thin a triangle may be made there, where that is thinner than usual (1 for even sides): what is narrow has room for no other. */
  const Floats& slim;
  /** By corner: 1 for one that stays whatever happens. */
  const List<uint8_t>& pin;
  /** By corner: 1 for one that is seen. A corner that takes in one that is seen is seen. */
  const List<uint8_t>& seen;
  /** For a figure further off: how many times bigger the triangles are to be made next, once they are as big as `size` says, and so on. The corners of each step are some of those of the one before. */
  const Doubles& steps;
  /** Whether what hangs together and has no corner that is seen is cut as well. */
  bool all = false;
};
struct Pieces {
  /** Triangles that are left, by the corners of the mesh that was given, and the region of each. What hangs together and has no corner that is seen is not among them, unless `all` was asked for. */
  List<int> tri;
  List<int> region;
  /** Where the corners are now, where any was put elsewhere. */
  Floats pos;
  /** What was added up, and what is seen, by the corners that are left. */
  Doubles sums;
  List<uint8_t> seen;
};

/**
 * Cuts one mesh as often as it is asked, and goes on from what it cut before: a level further off begins as the one
 * before it did, and so does one that came out with more triangles than there may be. What of the mesh hangs together
 * is cut by itself, whatever is beside it; where something was said otherwise than the last time (what is narrow may be
 * cut thinner further off, and a line falls away), that alone begins anew.
 */
class Cutter {
 public:
  explicit Cutter(const Whole& of);
  ~Cutter();
  Pieces to(const Wanted& how);

 private:
  struct Said;
  struct Stage;
  struct Kept;
  struct Work;
  Whole m;
  /** Every corner's own: the first that lies where it does. */
  List<int> same;
  /** The way each faces, and what is added up, with those that lie where it does. */
  Floats N;
  Doubles sums;
  /** The triangles over those, the place of each in the list that was given, and by corner which one of the stretches that hang together it is of. */
  List<int> T, R, id, of;
  int stretches = 0;
  List<Kept> kept;
  void begin(Stage& s, const Said& said, const List<uint8_t>& mine) const;
};

}  // namespace fx::facet
