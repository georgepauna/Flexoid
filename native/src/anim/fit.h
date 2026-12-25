#pragma once
#include "../base.h"
#include "../core/rig.h"
#include "../three/mixer.h"

namespace fx::anim {

/** What a clip depends on in a body: see `Figure::stance` and `fitClip`. Lengths in metres. */
struct Stance {
  /** Rest height of the Hips bone. */
  double hips = 0;
  /** Hip joint to ankle. */
  double leg = 0;
  /** Hip joint to knee. */
  double thigh = 0;
  /** Rest height of the ankle. */
  double ankle = 0;
  /** The joint of the toes: its height, and how far ahead of the ankle it is. */
  V2 toes{};
  /** The hip joint, from the Hips bone: sideways and down. */
  V2 hip{};
  /**
   * Equal on two bodies exactly when their skeletons are, bone for bone (to a tenth of a millimetre). What hangs is
   * left out (`HANG_BONES`): it hangs from where a chest, a belt or a lobe is, and swings alike on a stout body and a slim one.
   */
  Str skeleton{};
};

/**
 * Somewhere clips can be had from for a body that is not baked for them itself (`Flexoid::clipsFrom`): the stance of
 * the body they are baked for, and the clip of a name, the other way round if asked (null where it has none).
 * A `Flexoid` gives one (`asSource`); a clips file that was loaded can be one, with the stance from its Root node.
 */
struct ClipSource {
  virtual ~ClipSource() = default;
  virtual Stance stance() const = 0;
  virtual std::shared_ptr<AnimationClip> getClip(const Str& name, bool mirror) const = 0;
};

Stance stanceOf(const Rig& rig);

/**
 * A copy of a clip baked for one body, for another, so one set of clips can
 * serve everybody (`exportClips`). Rotations are shared as they are but for the
 * legs. A clip moves the hips in leg lengths from their rest place, so the hips
 * track is carried over that way (`y' = to.hips + (y - from.hips) * to.leg /
 * from.leg`), and each leg is then solved again for the new body, from where
 * the old one put its foot down: planted feet land on the floor as in a clip
 * baked for that body. What is left: a foot in the air can be a centimetre or
 * two off, and a hand sent to a spot on the body (on the hips, to the mouth)
 * misses by a few centimetres when shoulders or arm length differ.
 *
 * Bodies with the same `Stance.skeleton` get the clip back unchanged; bodies
 * that differ in height or head size only are exact. The copy keeps what the
 * clip says of itself in `userData` but for a seated clip's `contacts`, which
 * are measured on one body: ask the other body for its own (`Flexoid::contacts`).
 */
std::shared_ptr<AnimationClip> fitClip(const std::shared_ptr<AnimationClip>& clip, const Stance& from, const Stance& to);

}  // namespace fx::anim
