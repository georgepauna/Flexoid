#pragma once
#include "fit.h"

namespace fx::animals::wardrobe {

struct BandOptions {
  double wide = 0, thick = 0;
  /** Moves it along the neck, in half widths of it. */
  double down = 0;
  bool round = false;
  double off = 0.02;
  int cols = 28;
  /** Its place, if not the collar's. */
  const Anchor* a = nullptr;
};
/** A band laid round the neck (`Kit::strap`, lying on it), and where its front is. Its measures are in half widths of the neck. */
Neck band(Kit& k, std::string_view channel, const BandOptions& o);
/** The way out of a front place for a thing that is to be seen: not straight down under a neck that goes ahead. */
Vec3 outward(const RingPoint& e);

}  // namespace fx::animals::wardrobe
