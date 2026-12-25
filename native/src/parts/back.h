// What is carried on the back (src/parts/back.ts), and the straps and buckles of other files that are slung over the trunk.
//
// `back::stand`, `back::smooth` and `back::buckle` share their names with those of other files and are in `back`; the rest is in
// `parts` itself, and can be said either way.
#pragma once
#include "types.h"
#include "util.h"

namespace fx::parts {

/** Width of the back relative to the reference body, for sizing what hangs on it. */
double backScale(Ctx& c);

/** A point on the clothed torso, `off` metres above the top; over a shoulder it lies on that as the cloth there does. */
Pt onTorso(Ctx& c, double theta, double y, double off);

/** A flat strap lying on a surface: `pts` carry the surface normal it lies against. */
void ribbon(Sink& sink, const List<Pt>& pts, const Of<double(double f)>& halfW, const Of<double(double f)>& thick, const SkinAt& skinAt, bool closed = false);

/** Skin of the torso at a point's height, so straps stay on a bending body, and on a shoulder that the collar bone lifts. */
Fn<Skin(const Vec3& p)> torsoSkin(Ctx& c);

/**
 * A strap slung from the right shoulder to the left hip and round the back,
 * with a buckle on the chest: what quivers, scabbards and shields hang from.
 */
Fn<Pt(double th)> baldric(Ctx& c, const Str& channel, const Str& metal, double halfW = 0.015);

/** Local frame of something lying diagonally across the back: +Y runs up towards the right shoulder. */
Mat4 slung(Ctx& c, double depth, double lift, double angle, double x = 0);

/** One feathered wing, `sgn` +1 the left, its root `z0` behind the spine and `k` times the usual size. */
void wing(Ctx& c, double sgn, double z0, double k);

namespace back {

/** How far behind the spine things carried on the back sit: on the top, and outside a cape. */
double stand(Ctx& c);

/** Smooth a row of keys into a curve (Catmull-Rom), `per` samples per span. */
List<V2> smooth(const List<V2>& keys, int per);
List<V3> smooth(const List<V3>& keys, int per);

/** A rectangular buckle frame with its bar, lying on a strap. */
void buckle(Sink& sink, const Pt& at, const Vec3& along, double w, double h, const Skin& skin);

using parts::backScale, parts::Pt, parts::onTorso, parts::ribbon, parts::torsoSkin, parts::baldric, parts::slung, parts::wing;

}  // namespace back

}  // namespace fx::parts
