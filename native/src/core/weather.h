#pragma once
#include "../three/geometry.h"

namespace fx {

/**
 * Dirt painted into a part's vertex colours: stains in patches the size of a
 * hand, and mud that climbs from the ground up the boots and trouser legs.
 * `level` is 1 (worn) to 3 (torn); it goes on top of the painted shading and
 * exports with it.
 */
void grime(Geometry& geometry, double K, double level, double seed);

}  // namespace fx
