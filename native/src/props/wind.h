#pragma once
#include "base.h"

namespace fx {
class Object3D;
}
namespace fx::props {

/**
 * Cloth in the wind. A banner has three shapes beside the one it is made in: `blown`, how far the wind has it out of the
 * plumb, and the two halves of a ripple that runs down it, a quarter of a wave apart: turning from the one to the other the
 * ripple travels, and there is no joint and no thread to be worked out. How much there is of each is a rule of the wind, the
 * time and how the thing is held (`flown`), and one figure's banner or one that stands by itself costs three numbers.
 */
struct Wind {
  /** Metres a second: 1 is a day without wind, 5 a breeze, 12 a hard wind. */
  double speed = 1;
  /** The way it blows to, degrees to the left of straight ahead (0) in the space the thing is in. */
  double heading = 0;
};
inline constexpr std::string_view CLOTH[] = {"blown", "ripple", "ripple2"};

/** The shapes of a cloth that hangs `drop` metres from a bar at the height `top`, before what it hangs on (+Z), in the channels named. */
Named<PropMove> hanging(const List<Str>& channels, double top, double drop);
/**
 * How much there is of the three shapes `t` seconds on: `ahead` is how much of the wind goes the way the cloth faces (1 to -1), `lies`
 * how far that way is turned up (1: the cloth lies on its back, -1: on its face). What it hangs on is behind it: it is blown off that
 * and never through it.
 */
V3 flown(double wind, double ahead, double lies, double t);
/** The same of a thing that is somewhere: the way its +Z goes in the space the wind is told in. */
V3 flownAt(const V3& forward, const Wind& wind, double t);
/** Let the wind into a prop's cloth, `t` seconds on: once a frame, for one in a hand as for one that stands by itself. The wind is told in the world. Whether it has cloth that moves. */
bool blow(Object3D* prop, const Wind& wind, double t);

}  // namespace fx::props
