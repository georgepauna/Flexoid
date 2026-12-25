#pragma once
#include "fit.h"

namespace fx::animals::wardrobe {

struct Trunk { Anchor g; double hips = 0, chest = 0, top = 0, t = 0; };
/** The measures of a trunk that lies level: the girth, where its hips are and where the neck leaves the chest (along it), how high the back is. */
Trunk trunk(Kit& k);
/** Where a coat closes round the base of the neck: in the plane that holds the back at `z` and the front of the breast. */
Anchor breast(Kit& k, double z);

}  // namespace fx::animals::wardrobe
