#pragma once
#include "../core/bones.h"
#include "../three/math.h"

namespace fx::parts { struct Ctx; }
namespace fx::body {

/**
 * The front of a bare foot. In a fine build it is one skin with its toes, modelled as the hand is: a coarse cage (a
 * ring of twenty-four round the forefoot that parts into five toes of eight at the webs) smoothed once into the
 * surface. Its near end is inside the foot, which stops short for it (`toeCut`) and is sewn to it (`weld`). A coarse
 * build (`HAND_FINE`) has the foot's tube to a blunt end and the toes as tubes of their own on that.
 */

/**
 * Reshapes the foot tube for bare skin: a flatter forefoot, and with `blunt` a blunt front for the toes to grow from.
 * That front fits the toes: the foot is as high over each toe's root as the toe is, so none comes out through it,
 * and where it ends it stands only just over them, so they leave it without a step.
 */
Fn<void(Vec3&)> bareFoot(parts::Ctx& c, double sgn, bool blunt = true);

/** Five toes as tubes of their own, weighted to the foot and toe bones like the foot under them: those of a coarse build. */
void toes(parts::Ctx& c, const Str& channel, Side side, double sgn);

/** Where a bare foot's own skin stops for `toeBox` (t on the foot), and whether a point is behind that. */
struct ToeCut {
  double t = 0;
  Fn<bool(const Vec3&)> behind;
};
ToeCut toeCut(parts::Ctx& c);

/** A stretch of a mesh's list of corners: whose triangles are whose. */
struct Stretch {
  int from = 0, to = 0;
};
/**
 * The front of the bare foot of one side, toes and all, as one skin. Says which of the channel's triangles
 * are its own: what of them is behind `toeCut` is inside the foot, whose last ring is sewn into them there.
 */
Stretch toeBox(parts::Ctx& c, const Str& channel, Side side);

}  // namespace fx::body
