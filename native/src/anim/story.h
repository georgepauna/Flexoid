#pragma once
#include "gait.h"
#include "living.h"

namespace fx::anim {

/** `{ ...base, … }`: a copy of something with a few of its fields changed: `but(REST, [&](ArmPose& a) { a.raise = -60; })`. */
template <class T, class F> T but(T base, F&& change) { change(base); return base; }

/** Arms hanging the way every one-shot starts and ends. */
inline constexpr ArmPose REST{.raise = -68, .swing = -5, .twist = -8, .elbow = 30};
/** `{ ...REST, … }`: the arm of `REST` with what is said here changed: `rest({.shrug = 5})`. */
struct RestBut { Opt<double> raise{}, swing{}, fwd{}, twist{}, elbow{}, shrug{}; Opt<V3> wrist{}; };
ArmPose armWith(ArmPose base, const RestBut& but);
inline ArmPose rest(const RestBut& but) { return armWith(REST, but); }

/** How much further out a hand before the belt is held by the heaviest trunk than by a slight one (reference metres; `Manner.heavy`). */
inline constexpr double BELLY = 0.07;

ArmPose mixArm(const ArmPose& a, const ArmPose& b, double k);
V3 mix3(const V3& a, const V3& b, double k);
/** 0 → 1 between a and b, back to 0 between c and d. */
double pulse(double t, double a, double b, double c, double d);
/** A tool swung round an axis: its head goes along `dir`, and its edge leads the way round. */
GripAim swung(const V3& dir, const V3& about, double mix = 1);
/** A foot picked up and put down again while k goes 0 → 1. */
double hopOver(double k, double h);
/** Standing easy: the pose a one-shot leaves from and comes back to. */
void stand(Pose& p);
// (`weigh`, what a body does while it waits, is in living.h; the clip files have it from here)

/**
 * Where the feet are under a body that sits down or gets up, in leg lengths ahead of the spot it sits over: under the
 * knees of the seated, where `Sit` has its left foot. The body stands over them before `SitDown` and after `StandUp`,
 * so a character is that far in front of its seat when the one begins and the other ends.
 */
inline constexpr double SEAT_FEET = 0.512 - 0.1;

const Named<ClipDef>& STORY();

/** Where the fists sit in the guard, from the chest joint, world axes. The rear one before the breastbone, well under the chin: a hilt in it is then clear of the face of someone who stoops. */
inline constexpr V3 GUARD_L = {0.1, 0.11, 0.38}, GUARD_R = {0.12, -0.02, 0.26};
/** The guard as it is stood in, and as a draw ends: a blade in the rear fist is carried up and forward, clear of the face. The blows from the guard are bare-handed. */
void guardArmed(Pose& p, double b = 0, double bounce = 0);
/** Fighting stance: side-on, lead foot and fist forward, rear fist under the chin, light on the feet. */
void guard(Pose& p, double b, double bounce);
/** A step taken between two moments: 0 to 1 for where the foot goes, and how high it is on the way (leg lengths). A foot moves only while it is up. */
V2 stepped(double t, double from, double to, double high = 0.05);
/** A drop that is caught: 0 to 1 over `time`, a fall for most of it and stopped `brake` times as hard at the end, as a body is that lets its legs go. */
double dropped(double t, double time, double brake = 2.5);

}  // namespace fx::anim
