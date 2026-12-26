#pragma once
#include "../base.h"
#include "../core/bones.h"
#include "../three/mixer.h"
#include "gait.h"

namespace fx::anim {

/*
 * `GesturePart` (gait.h): which of a clip is laid over another: one arm or both, each with the neck and the head; the
 * neck and the head alone; or everything above the hips ('upper': both arms, the head, the spine and the chest, and
 * what hangs on the body for a hand to move, `HELPER_BONES`), for a hand that has to find a place on the body itself, a
 * hilt at the hip, whatever the gait does with the trunk. One of the words "L", "R", "both", "head" and "upper"; empty
 * where nothing was said.
 */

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

using ClipPtr = std::shared_ptr<AnimationClip>;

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

/**
 * Lays gestures over whatever a mixer plays: a wave over a walk, a phone at the ear over a run. The gesture's arms and
 * head take the place of the gait's, and the trunk and the legs go on as they were.
 *
 *   Gestures gestures(mixer);
 *   gestures.play(wave);                // over the walk that is playing
 *   gestures.play(nod);                 // and a nod with it: the two want nothing of each other's
 *   gestures.update(dt);                // every frame, before mixer.update(dt)
 *
 * Several go together where each has its own arm: one arm and the other, an arm and the head. One that wants an arm
 * that is taken (or the trunk, with 'upper') sends the one that has it away (`gesturesClash`). The neck and the head
 * come with an arm, and there is one head: it goes with the gesture that came last, and back to the one before when
 * that ends.
 *
 * It works by weight: a gesture's actions play only their own bones, far heavier than what is under them, so nothing
 * about the actions under them has to change, and they may cross-fade as they like meanwhile.
 */
class Gestures {
 public:
  using ActionPtr = std::shared_ptr<AnimationAction>;
  AnimationMixer& mixer;
  explicit Gestures(AnimationMixer& mixer) : mixer(mixer) {}

  /** A gesture that plays: its whole clip, its action (of the arms, or of the head alone) and its part. */
  struct Playing { ClipPtr clip; ActionPtr action; GesturePart part; };
  /** The gesture that came last and is not yet letting go. */
  Opt<Playing> current() const;
  /** How much of the trunk is with gestures that face where the figure does, 0 to 1 (`ClipInfo.squares`). */
  double square() const;
  /** Every gesture playing and not yet letting go, the oldest first. */
  List<Playing> all() const;

  /** Lay a clip's arms and head over what plays. A gesture that was playing lets go as this one comes in if the two clash, and stays if they do not. */
  ActionPtr play(const ClipPtr& clip, const GestureOptions& opts = {});
  /** Those that play go on at another speed from where they are. With a `part`, only the gestures that have something of it. False where there is none. */
  bool pace(double speed, const GesturePart& part = {});
  /** Let go: the arms and the head go back to what plays under the gesture. `fade` 0 drops it at once. With a `part`, only the gestures that have something of it. */
  void stop(Opt<double> fade = {}, const GesturePart& part = {});
  /** Call every frame before the mixer's own update. */
  void update(double dt);

 private:
  struct Layer {
    ClipPtr clip;
    ActionPtr action, arms, head;
    GesturePart part;
    double fade = 0, level = 0, nod = 0;
    bool out = false;
    /** Where in the clip it stays until it is let go, seconds. */
    Opt<double> hold{};
    /** The last moment the clip marks on a bone of its part, seconds: it does not let go before that (the stone leaves a hand that is still the gesture's). */
    double last = 0;
  };
  List<std::shared_ptr<Layer>> layers;
  void weigh(Layer& l);
  static double weight(double level);
};

}  // namespace fx::anim
