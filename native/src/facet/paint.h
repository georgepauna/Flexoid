#pragma once
#include "../base.h"

namespace fx::facet {

/**
 * What is inside a triangle of the faceted look: a slow change of lightness from one side to the other, soft blots with
 * fine short dabs in them, as of a nearly dry brush, and along one side a thin line, as of a crease in paper. No picture is loaded for it. One number to a
 * triangle says how its first side lies, how big it is and how much of the paint shows on what it is made of; the rest
 * is drawn from that where the pixels are, by where they lie on the body as it was modelled. So it belongs to the
 * triangle, goes where the body goes, and has nothing to do with the screen but this: the dabs go before they are finer than two
 * pixels, a triangle twenty pixels broad has half of it, and one of less than sixteen none. (Its two halves in GLSL are in native/vulkan/glsl/paint.glsl.)
 */

/** How much of it shows: none (an eye), and on skin, on metal, and on cloth, leather and hair. */
inline constexpr double MUCH[] = {0, 0.5, 0.75, 1};

/** The number, from 0 to 1, of the triangle a, b, c, which faces (x, y, z); `much` counts in `MUCH`. */
double told(const Floats& p, int a, int b, int c, double x, double y, double z, int much);

}  // namespace fx::facet
