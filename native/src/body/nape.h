#pragma once
#include "../core/bones.h"
#include "../core/tube.h"

namespace fx::parts {
struct Ctx;
}

namespace fx::body {
using parts::Ctx;

/** Lays a point of the neck itself at an angle and a `t` of the torso. */
using NapeBare = Fn<void(Vec3& p, double theta, double t)>;

/**
 * The neck runs out into the head in an arc tangent to both, instead of the head sitting on it like a lid on a
 * jar: wide behind, where the muscle of the back of the neck goes up onto the skull, and under the ear, closer under
 * the jaw, which keeps its edge. It is the smooth union of the two: a point of the neck goes straight out until it is
 * on the surface of that, or a little under the head's own skin.
 */
struct Nape {
  /**
   * Place a point of the neck's skin at `t` of the torso, from which each column's rows are laid out up to where it lands on the
   * head, with a last few that go on the same way under the head's skin. `bare` gives the neck itself there.
   */
  Fn<void(Vec3& p, double theta, double t, const NapeBare& bare)> place;
  /** Give the skin there to the head, the more so the nearer it is. */
  Fn<void(Skin& s, const Vec3& p)> skin;
  /** Turn the neck's normal `n` at `p` to the head's as it comes to it: the arc lands at a slant, and a bald head would have a step across its back in the light. The edge of the jaw stays. Gives how much it did so (0..1). */
  Fn<double(Vec3& n, const Vec3& p)> light;
};

/** How wide the arc is under the ear, by head size: a slender neck under a wide jaw, a child's most of all, has further to go. */
double napeSide(Ctx& c);

/** The bare skin of the neck where it runs into the head, from `from` (t on the torso) up. It looks at the rig. */
Nape napeBlend(Ctx& c, double from);

/**
 * How far the bare skin of the neck stands out from the line `x = 0, z = CZ` at a height, by the way it faces (`atan2(z - CZ, x)`):
 * hair that goes down over the nape lies on this, not on the skull, which is deep inside it there.
 */
inline constexpr double CZ = -0.011;
Fn<double(double y, double az)> napeSkin(Ctx& c);

}  // namespace fx::body
