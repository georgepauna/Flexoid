#pragma once
#include "../base.h"
#include "../core/bones.h"
#include "../three/mixer.h"

namespace fx::anim {

/**
 * Which of a clip is laid over another: one arm or both, each with the neck and the head; the neck and the head alone;
 * or everything above the hips ('upper': both arms, the head, the spine and the chest, and what hangs on the body
 * for a hand to move, `HELPER_BONES`), for a hand that has to find a place on the body itself, a hilt at the hip,
 * whatever the gait does with the trunk. One of the words "L", "R", "both", "head" and "upper"; empty where nothing was said.
 */
using GesturePart = Str;

struct GestureOptions {
  /** Seconds to come in and to go out. Default 0.25. */
  Opt<double> fade{};
  /** Default: as the clip says (`ClipData.loop`). A gesture that does not loop lets go by itself as it ends. */
  Opt<bool> loop{};
  Opt<double> speed{};
  /** Default: as the clip says (`ClipData.gesture`), or both arms and the head. */
  GesturePart part{};
  /**
   * Seconds into the clip at which it stays as it is until it is let go (`gesture(null)`): a salute held until it is
   * returned, a hand kept up, a finger that goes on pointing. Let go, it plays out from there: the arm comes down the
   * way the clip takes it down (dropped at once with `fade: 0`, or by a gesture that takes its arm).
   */
  Opt<double> hold{};
};

/** The bones and grip points a gesture of that part takes over: the hips, the legs and the cape are never among them, and the spine and the chest only for 'upper'. */
const List<Str>& gestureBones(const GesturePart& part = "both");

using ClipPtr = std::shared_ptr<three::AnimationClip>;

/**
 * The arms and the head of a clip as a clip of their own: what is laid over a gait. `part` picks one arm, both, or
 * the head alone (the neck and the head come with an arm); by default what the clip says of itself (`ClipData.gesture`),
 * or both arms. Works on a baked clip and on one loaded from a file; asked twice, it gives the same clip.
 */
ClipPtr upperBody(const ClipPtr& clip, GesturePart part = {});
/** The rest of a clip: the trunk, the hips, the legs and the cape, and whatever arm the part leaves out. */
ClipPtr lowerBody(const ClipPtr& clip, const GesturePart& part = "both");
/** The halves made of a clip so far, to uncache them with it. */
List<ClipPtr> halvesOf(const ClipPtr& clip);

/** Two gestures that cannot be laid over a body together: they want the same arm, or the trunk, or both are of the head alone. */
bool gesturesClash(const GesturePart& a, const GesturePart& b);

}  // namespace fx::anim
