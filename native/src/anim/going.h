#pragma once
#include "gait.h"

namespace fx::anim {

/**
 * Going on foot at any speed, from a slow amble to a run and on. It is one function of the speed: how long the step
 * is, how long the foot stays down, how far the thigh is driven and the heel comes up, the lean, the arms and the
 * time in the air all follow from it, through a table for each way of going (`WAYS`): a walk, a run, a run that opens into leaps.
 *
 * A stride is made of four things, each from what rules it:
 * - The foot on the ground goes back at the speed of the ground, and nothing else: it cannot slide.
 * - The leg in the air is posed by its joints, as a body swings it (the thigh thrown through, the shin folding and
 *   unfolding after it), and only joined to the ground's path at both ends, in place and in speed.
 * - The hips give over the foot like a spring and fly as a thrown thing does.
 * - The trunk turns against itself (pelvis with the leg, chest with the arm) and the arms hang from that, the
 *   forearm and the hand each a moment later.
 */

/** What a way of going is made of at one speed. Lengths in leg lengths, angles in degrees; `s` is the moment the foot leaves the ground, `0.5` the other one's landing. */
struct Going {
  /** Metres a second at 1.75 m, seconds a stride (two steps), and the share of it each foot is down: over a half a walk, under it a run. */
  double speed = 0;
  double time = 0;
  double down = 0;
  /** Of the way the foot goes back while it is down, the share that is ahead of the hips. */
  double ahead = 0;
  /** The thigh from the vertical (+ ahead), `{land, leave, far, other, pass, top, late}`: as the foot lands, as it leaves, at its furthest back, as the other foot lands, passing the standing leg, driven up, and just before landing. */
  std::array<double, 7> thigh{};
  /** The bend of the knee at the same moments (landing, leaving, trailing, the other foot's landing, folded most, driven up, reaching). */
  std::array<double, 7> knee{};
  /** The foot, `{land, lift, leave, point}`: toes up as it lands, how far through its time on the ground the heel lifts, the heel's pitch as it leaves, and how far the ankle is pointed in the air behind. */
  V4 heel{};
  /** The hips: how high they ride as the foot leaves, how much lower as it lands; a walk's rise and fall. */
  double ride = 0;
  double sink = 0;
  /** The lean of the pelvis and of the back over it. */
  V2 lean{};
  /** The pelvis turned with the leg and the chest against it (`{pelvis, chest}`), the pelvis let down on the side of the leg in the air, the sway to the standing foot. */
  V2 turn{};
  double list = 0;
  double sway = 0;
  /** The upper arm from the vertical at its furthest ahead and behind, the bend of the elbow at the same two, how far in the forearm comes ahead, how far the arm stands off the body, the curl of the fingers. */
  V2 arm{};
  V2 elbow{};
  double inward = 0;
  double off = 0;
  double curl = 0;
};

/** The ways of going, each a table by speed (metres a second at 1.75 m); between two rows everything is between. (Times are in whole, even frames, so that both landings are on one.) */
enum class Way : uint8_t { walk, run, leap };
/** The slowest and the fastest a way of going is drawn for. */
V2 span(Way way);

/** A way of going at a speed. */
Going goingAt(Way way, double speed);

/** The hips at a moment of the stride: everything about them that the legs hang from. (`Hips` in TypeScript: that is a bone here.) */
struct HipsAt { double y, pitch, yaw, roll, x; };

/**
 * The pose of a way of going, from its numbers. The body's `Manner` shortens the stride of the old and the heavy
 * (`paceOf`, and the speed with it), keeps an old one's knees, arms and turns down, and sets a heavy one's feet wider and rolls it more.
 */
PoseFn going(const Going& g);

struct Stepping;
/** The hips and a foot through the stride, for one pace. */
struct Moves {
  std::shared_ptr<const Stepping> of;
  HipsAt hips(double u) const;
  /** The foot's height, place and pitch; the other is half a stride on. */
  V3 foot(double u) const;
};
/** Where the hips and a foot are through the stride (the foot's height, place and pitch; the other is half a stride on), for a pace (`paceOf`). `z` is how far ahead of their place on the ground the hips are held (a pull leans back, a push into it). */
Fn<Moves(double)> legs(const Going& g, double z = 0);

/** A row whose leg is on the ground at both ends of its swing, whatever the height of the hips: the thigh and the knee as the foot lands and as it leaves, worked out from where the hips are. For the ways of going that are not upright. */
Going fitted(const Going& g, double z = 0);

/** The clips of going on foot: a way of going at a speed, each (`Locomotion` blends the two next to the speed it is at). */
struct GaitAt { std::string_view name; Way way; double speed; std::string_view label; };
inline constexpr GaitAt GAITS_AT[] = {
  {"Amble", Way::walk, 0.4, "Amble"}, {"Saunter", Way::walk, 0.8, "Saunter"}, {"Walk", Way::walk, 1.3, "Walk"}, {"Stride", Way::walk, 1.95, "Stride out"},
  {"Jog", Way::run, 2.4, "Jog"}, {"Run", Way::run, 3.7, "Run"}, {"Dash", Way::run, 5.1, "Dash"}, {"Sprint", Way::run, 6.8, "Sprint"},
  {"Bounding", Way::leap, 6.6, "Bounding"}, {"Soaring", Way::leap, 8.6, "Bounding far"},
};
/** Their names (a `GaitName` is one of them). */
const List<Str>& GAIT_NAMES();
/** What each of them is made of. */
const Named<Going>& GAIT();
const Named<ClipDef>& GAITS();

}  // namespace fx::anim
