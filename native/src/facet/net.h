#pragma once
#include "../base.h"

namespace fx::facet {

/**
 * The one picture of the faceted look, drawn once for all figures. Its left half is sixteen uneven nets: a triangle of cloth is laid
 * over one of them, corner on corner, and is of three to fourteen smaller triangles then, each in a tone of its own, which its mesh
 * need not have. Its right half is the dabs of a nearly dry brush alone, for what has no net; in the nets they are drawn in already.
 * So all a pixel does for its paint is to read one place. What it reads is a share of the colour, lighter over a half and darker under it.
 */
inline constexpr int WIDE = 512, HIGH = 256;
/** A net's square, and how far within it the triangle lies: what is past its sides is as at them. */
inline constexpr int CELL = 128, EDGE = 4;
/** How broad the triangles are that take a net of each kind (metres, a side). */
inline constexpr double KINDS[] = {0.036, 0.049, 0.064, 0.085};

/** The picture: four numbers to a pixel, 0 to 255, each of a net or a field of dabs of its own; its first row is where the second number of a place is 0. (Drawn once, and kept.) */
const List<uint8_t>& netPicture();

}  // namespace fx::facet
