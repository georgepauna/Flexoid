#pragma once
#include "types.h"

namespace fx::parts {

/**
 * Cloth laid round the neck and over both shoulders, in one piece: a pelt, a shawl, a yoke of plates. A place on it is
 * a direction from the neck (`phi`, as round the trunk: 0 the left shoulder, 90° the front) and how far down the cloth
 * it is from the neck (`s`, metres, along the cloth), so an edge that is `s(phi)` runs over the chest, the arm and the
 * back in one line.
 */
class Drape {
  Ctx* c;
  Floats line;
  Vec3 raw(double phi, double s) const;
 public:
  Drape(Ctx& c, double gap, double arm, double from);
  Vec3 at(double phi, double s, double extra = 0) const;
  Vec3 normal(double phi, double s) const;
  Skin skin(const Vec3& p) const;
};

/**
 * `gap` is how far it stands off the trunk, `arm` off the arms, `from` how far over the shoulder joints it starts (at the
 * neck). It lies on the body as it is (bust, blades and deltoids) and spans the hollows between chest and arm.
 */
Drape drape(Ctx& c, double gap, double arm, double from);

/** Where a column of a draped sheet is: closer together over the arms, where a hem turns sharply. */
inline double drapePhi(double u) { return u * TAU - 0.3 * sin(2 * u * TAU); }

struct DrapeOpts { double rows = 10; double cols = 64; double lip = 0.006; };
/** A sheet of it from `s0` to `s1` (by direction), its lower edge turned under by `lip`. `v` in `extra` runs from the neck (0) to the edge (1). */
void drapeSheet(Ctx& c, const Str& channel, const Drape& dr, const Fn<double(double phi)>& s0, const Fn<double(double phi)>& s1, const Fn<double(double phi, double v)>& extra, const DrapeOpts& o = {});

}  // namespace fx::parts
