#pragma once
#include "flesh.h"

namespace fx::animals {

/**
 * What edges are taken out of: a skin, or a wing. `dug`: what is dug into it, by number. `col`: painted colours, a step from
 * black to white of which counts as `shade`; it is then one surface wherever its points lie on each other, for a wing is laid of
 * patches as a window is of coloured panes, each with points of its own. What costs less than `flat` goes in any case.
 */
struct Surface {
  const Floats &pos, &nor;
  const std::vector<uint16_t>& si;
  const Floats& sw;
  const std::vector<uint32_t>& idx;
  const std::vector<uint8_t>* dug = nullptr;
  const Floats* col = nullptr;
  double shade = 0, flat = 0;
};

/**
 * A skin with fewer triangles: edges are taken out of it, cheapest first, until so many are left. It is done to the skin
 * while that is one closed surface, before its coat is laid out flat, so there is no seam to be careful of. One end of an
 * edge goes over to the other, which stays as it is: where it lies, how it faces and which bones it hangs on.
 *
 * An edge costs how far off the surface comes to lie (the mean over the faces that have gone into that point, so a thin
 * leg is as dear as a broad flank) and how much else the point would hang on, as a length. The rim of what is dug into the body
 * (a mouth, a nostril, the socket of an eye) stays a rim: along it an edge may go, across it none does.
 */
FleshMesh thinSkin(const FleshMesh& m, double triangles);
/**
 * The triangles that are left of a surface, in the order they were in and between the points it had. It may end somewhere, as
 * a wing does: its outline costs what it goes off its line, and keeps to itself. Where a corner goes to a place with
 * several points it takes the one that is nearest in colour, so the line between two colours costs as much as they differ.
 */
std::vector<uint32_t> thinSurface(const Surface& m, double triangles);
/** For each point that a list of triangles uses, the first of them that lies where it does, to a hundredth of a millimetre. */
List<int> joined(const Floats& P, const std::vector<uint32_t>& idx);

}  // namespace fx::animals
