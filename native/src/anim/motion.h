#pragma once
#include "../base.h"
#include "../core/bones.h"
#include "../three/math.h"

namespace fx { class Flexoid; }

namespace fx::anim {

struct MotionFrame {
  double t = 0;
  /** The centre of the weight, its speed and what speeds it up or slows it, in metres as for a figure of 1.75 m. */
  Vec3 com, v, a;
  /** Which foot is on the ground, left and right. */
  std::array<bool, 2> down{};
  /** How far the weight is outside what the feet stand on, seen from above (metres; 0 inside), where the body stands on its feet and is nearly still. */
  double off = 0;
};

struct ClipMotion {
  List<MotionFrame> frames;
  /** The body is on its feet in this clip, so `off` means something: not sat, lain, hung, swum or leant on a thing. */
  bool stands = false;
  struct {
    /** The fastest the weight is let fall, and the hardest it is pushed up and sideways (m/s²). */
    double fall = 0, push = 0, side = 0;
    /** The longest both feet are off the ground (s), and how the weight falls meanwhile (m/s², `GRAVITY` for a thing thrown). */
    double air = 0, airFall = 0;
    /** The furthest the weight is outside the feet while the body stands still (m), and when. */
    double off = 0, offAt = 0;
    /** The fastest a joint turns (degrees a second), which and when. */
    double turn = 0;
    Bone turnBone = Hips;
    double turnAt = 0;
  } worst;
};

/**
 * What a body can do, with a comic's licence: how fast its weight may fall and be pushed up or sideways (in `GRAVITY`s;
 * sideways more for a clip that takes a blow, which something else pushes), how it falls while no foot is down, how far
 * the weight may be outside the feet where it stands still (metres), and how fast a joint may turn (degrees a second).
 */
inline constexpr struct { double fall = 1.3, push = 4, side = 2, struck = 4; V2 air{0.6, 1.4}; double off = 0.06, turn = 2400; } LIMITS;

/** Clips whose body is held by something besides its own feet on flat ground, and by what: the weight need not be over the feet. */
const Named<Str>& HELD_UP();

/**
 * Plays a clip on a character and measures what it asks of a body with weight: see `ClipMotion`. Lengths are divided
 * by the character's scale, so the figures are those of the reference body whoever is measured.
 */
ClipMotion clipMotion(Flexoid& f, const Str& name);

/** Where a clip asks more of a body than `LIMITS` allows, in words; nothing for a clip that moves as a body can. */
List<Str> weightFaults(Flexoid& f, const Str& name);

}  // namespace fx::anim
