#pragma once
#include "../kit.h"

/** What the jellyfish and the starfish take over from the octopus. */
namespace fx::animals::octopus {

/** A frame moved and turned in its own space (degrees). */
Mat4 shift(const Mat4& m, double x, double y, double z, double rx = 0, double ry = 0, double rz = 0);
/** A ring of wire round +Y of a frame, `y` up it and `R` wide. */
void hoop(Kit& k, std::string_view channel, const Mat4& m, double R, double y, const Girth& r, const Skin& skin, int n = 26);

}  // namespace fx::animals::octopus
