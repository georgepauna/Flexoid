#pragma once
#include "builder.h"
#include "tube.h"

namespace fx {

/**
 * Whether a point is inside a limb as it is drawn: its tube, with the `warp` that shapes it, and `more` to spare (a
 * point that close outside counts as in). It looks at the tube, which has to be there for as long as it is asked.
 */
Fn<bool(const Vec3&)> within(const Tube& tube, Fn<void(Vec3& p, double k, double theta, double t)> warp, double more);

/**
 * One skin of two: the open end of a limb is sewn to the surface it comes out of. What of that surface is under
 * the limb goes, quad by quad (`hole`), and the hole's rim is joined to the limb's ring by a band of triangles. The
 * band is of the surface: at the ring it has the ring's points a second time, with the surface's own texture run on
 * to them, and the two have one normal, so nothing shows where one ends and the other begins. A build that thins
 * its grids keeps the lines the band hangs on (`Sink.frame`).
 *
 * `ring`: the limb's end, vertex by vertex round it. `from`, `to`: the triangles of the surface it stands on, as a
 * range of `sink.idx`; `under`: whether a point of that surface is inside the limb. Gives back how many indices of
 * the range went: 0, and nothing changed, where the hole is not one plain rim.
 *
 * `later`: the build is thinned to a budget of triangles, and lines that may not go would cost it. Then the points
 * are made and no triangle is touched: what the weld needs is kept in `sink.sews`, and it is made in what thinning
 * leaves of the two (`sewLater`).
 */
int weld(Sink& sink, const List<int>& ring, int from, int to, const Fn<bool(const Vec3&)>& under, bool later = false);

/**
 * A weld that was left for later, made in what thinning left of its mesh: `I`, the triangles; `P`, `G` and `uv` the
 * mesh's points, grids and texture. The ring is the points of it that are still drawn, the hole is whatever blocks
 * have a corner under the limb, and the band takes the points that were made for it. Gives back the triangles with
 * the weld made, or `I` itself where there is none to make.
 */
List<uint32_t> sewLater(const Floats& P, const List<int>& G, const Floats& uv, const List<uint32_t>& I, const Sew& s);

}  // namespace fx
