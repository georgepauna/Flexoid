// A photographer's studio as what stands round a figure in a realistic style (src/studio.ts), for a renderer to make its light of.
#pragma once
#include "base.h"

namespace fx {

/** A window of light: where it stands (it looks at the middle), how big it is in metres, how bright, and its tint. */
struct StudioLamp {
  V3 at;
  double w = 0, h = 0;
  double power = 0;
  std::string_view tint;
};

/**
 * A dark room with a large soft window of light ahead to one side, a weaker one opposite, two strips behind for the
 * edges of the hair and a pale floor. It is what eyes and wet lips mirror and what fills the shadows on a face.
 */
inline constexpr StudioLamp STUDIO_LAMPS[] = {
  {{5.5, 4.5, 6.5}, 5, 6, 9, "#fff4e6"},
  {{-8, 1.5, 5}, 5, 7, 1.6, "#dfe9ff"},
  {{-6, 4, -7}, 1.6, 8, 7, "#eef3ff"},
  {{7, 3, -7}, 1.6, 8, 5, "#fff1e0"},
  {{0, 11, 0}, 7, 7, 1.4, "#ffffff"},
};
/** The room itself in a direction whose height is `y` (-1 straight down … 1 straight up), linear: the walls, lighter upwards, and the floor. */
V3 studioRoom(double y);
/** The light that comes to the middle from a direction (as long as 1): a lamp where one stands in it, else the room. */
V3 studioLight(const V3& dir);

}  // namespace fx
