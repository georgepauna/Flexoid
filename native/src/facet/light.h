#pragma once
#include "../materials.h"

namespace fx::facet {

/**
 * Colours lie nearer each other here than as they are chosen, as paint on one canvas does: each has so much of its own
 * grey in it, and none is as dark as nothing.
 */
inline constexpr double GREY = 0.16, LEAST = 0.014;
/** How light a colour is, by its three shares of light. */
inline constexpr V3 LIGHT{0.2126, 0.7152, 0.0722};
/** A colour as it is drawn. */
inline V3 greyed(double r, double g, double b) {
  const double l = GREY * (r * LIGHT[0] + g * LIGHT[1] + b * LIGHT[2]) + LEAST;
  return {r * (1 - GREY) + l, g * (1 - GREY) + l, b * (1 - GREY) + l};
}
/** And back. */
inline V3 ungreyed(double r, double g, double b) {
  const double l = (r * LIGHT[0] + g * LIGHT[1] + b * LIGHT[2] - LEAST) * GREY + LEAST;
  return {(r - l) / (1 - GREY), (g - l) / (1 - GREY), (b - l) / (1 - GREY)};
}

// (How a triangle takes the light, all of it alike, is a renderer's: `Shading::facet` and `Shading::facetTold` say that it is to.)

}  // namespace fx::facet
