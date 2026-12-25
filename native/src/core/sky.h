#pragma once
#include "../three/geometry.h"

namespace fx {

/**
 * How much of the light from all round is kept from each vertex about a head by the head itself, its hair and what is
 * worn: under a jaw, beside a nose, in an ear, between locks. The head is put into a grid of 3.5 mm cells and rays are
 * sent through it; 0 (nothing in the way) to 1 is an attribute (`shade`) that skin and hair in a realistic style take
 * off the light of the scene's environment (`flesh.ts`), which no shadow map does. `lo` and `hi` are the corners of the
 * place that counts, in the geometries' own lengths; what is `sheer` (hair) lets some of it through.
 */
void skyShade(const List<Geometry*>& all, const List<Geometry*>& lit, const V3& lo, const V3& hi, double K, const List<Geometry*>& sheer = {});

}  // namespace fx
