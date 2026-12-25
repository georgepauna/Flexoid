#pragma once
#include "../base.h"
#include "../core/bones.h"
#include "../three/math.h"

namespace fx::anim {

/**
 * The centre of a body's weight, from where its joints are (`at` gives a joint's place, in any one space). It is this
 * point that gravity and the ground act on: it cannot fall faster than a dropped stone, it flies in an arc while no
 * foot is down, and a body that stands still has it over its feet. `clipMotion` and `weightFaults` (motion.h) hold a clip to that.
 */
Vec3 massCentre(const Fn<Vec3(Bone)>& at);

/** Metres a second squared. A clip is timed for a figure of 1.75 m: in its own lengths (leg lengths) a fall is 9.81 / 0.88 a second squared. */
inline constexpr double GRAVITY = 9.81;
/** The length of the reference figure's leg, hip joint to ankle, in metres: what the hips' and the feet's offsets are counted in. */
inline constexpr double LEG = 0.88;

/**
 * The height of a body thrown into the air, in the units of `y0` and `y1` (leg lengths, for `p.hips`): it leaves the
 * ground at `t0` and height `y0`, comes down at `t1` and `y1`, and between them falls as everything does. How high it
 * gets is not a choice: it follows from how long it is up. `slow` under 1 stretches the hang (a comic leap), over 1
 * would be a heavier world.
 */
double flight(double t, double t0, double t1, double y0, double y1, double slow = 1);

/** How high a body gets that is in the air for `time` seconds, in leg lengths: a tenth of a second is a centimetre and a half, half a second 36 cm. */
inline double rise(double time, double slow = 1) { return ((GRAVITY * slow) / LEG) * time * time / 8; }

/**
 * What a limb does once it has been stopped: on a little past the place, back, and still; 0 before `t` is 0, and its
 * first swing is the largest, about 0.6 of 1. Add it, times a few degrees, to whatever came to rest at that moment.
 */
inline double settle(double t, double rate = 2.2, double fade = 5) { return t <= 0 ? 0 : exp(-fade * t) * sin(2 * PI * rate * t); }

/** The same move a moment later: what is further from the trunk follows what is nearer (chest, then head; upper arm, forearm, hand). */
template <class F> auto late(F move, double by) { return [=](double t) -> double { return move(t - by); }; }

}  // namespace fx::anim
