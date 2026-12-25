#pragma once
#include "../limbs.h"
#include "gait.h"
#include "pose.h"

namespace fx::anim {

/** What `bakeClip` lends the aid's layer: the clip as written, a solve of it, and a hand in a solved frame (reference metres). */
struct AidBake {
  Str name;
  /** Frames baked; in a loop the last is the first again. */
  int frames;
  Pose& pose;
  /** Writes frame `i` of the clip as it is without the aid; `idle`: `Idle` at its start, which the aid was drawn for (never mirrored). */
  Fn<void(int i)> write;
  Fn<void()> idle;
  Fn<Frame()> solve;
  Fn<Placed(const Frame& frame, Hand side)> hand;
  /** The hand the clip acts with as it is baked (`actingHand`), if it is one hand's. */
  Opt<Hand> acts;
  /** The clip has a thing in the aid's own hand (`ClipInfo.hands`). */
  bool uses = false;
};

/**
 * The arm of a walking aid, laid over a clip as it is baked for someone who has one (`Aid`): what makes the aid stand
 * on the ground, which a clip written for an empty hand knows nothing of. It gives a function to call on each frame,
 * in order, once the clip has written the pose (none for the T-pose, which is left as it is). That one goes on using
 * what `b` was lent.
 *
 * - **A gait on foot** (group Move, looping, with a speed): the aid is walked. Its foot comes down as the foot it
 *   goes with does (the other side's for a cane or a staff, its own for a crutch), stays on that spot of the ground
 *   while the body goes over it, is lifted before that foot is and swung forward. The hand goes half the way with it
 *   and the aid leans for the rest. In a jog and faster it is carried, its foot trailing clear of the ground.
 * - **A staff** in any other clip: the fist stays up before its shoulder and the staff's foot on the floor beside the
 *   feet for as long as the body stays over it; where the body goes away, turns or goes down, the foot is dragged
 *   after it, and stands further out the lower the fist is.
 * - **An aid with a handle** in a clip that leaves its arm hanging: the foot stays on its spot and the hand gives.
 *   So it does where the body stays over its feet and the aid's hand neither acts (`AidBake.acts`) nor has a thing
 *   in it: a wave or a drink with the other hand, talk. In any other clip the arm does what the clip says and the
 *   aid goes with it, tilted where a body that goes down would have its foot under the floor.
 *
 * Lengths here are reference metres, and x is towards the aid's own side.
 */
Fn<void(int i)> aidLayer(const ClipDef& def, const Rig& rig, const Aid& aid, const AidBake& b);

}  // namespace fx::anim
