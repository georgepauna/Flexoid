#pragma once
#include "clips.h"

namespace fx::anim {

/**
 * What a second flexoid can do when the first plays a clip at it: be struck, keep the blow off, get out of its way,
 * do its half of something done together, or answer.
 *
 * EVERY clip has an entry in `RESPONSES`, and it refuses a clip without one: when a clip is added,
 * decide in respond.cpp what it can bring about in someone else, `none` if nothing, and add the clips that are missing.
 */
struct Response {
  /** The clip the other one plays. */
  ClipName clip{};
  /**
   * "struck": the blow lands, on `at`. "guard": it is kept off with the arms. "evade": it meets nothing.
   * "join": the other half of something two do together, hands meeting. "answer": a reply, nothing touching.
   */
  Str as{};
  /** Where a blow lands on the one who is struck: `Head`, `Chest` or `Hips`. */
  Opt<Bone> at{};
  /** How far apart the two stand, between the spots under them, facing each other: reference metres, as for two figures of 1.75 m. */
  double apart = 0;
  /** Seconds from the start of the clip to the start of the response; under 0 the response starts first. */
  double after = 0;
  /**
   * The hand that reaches is laid on the other one, not on a hand: on the near "shoulder", or round onto the "back". Empty: neither.
   * In an "answer" it is the hand of the one who responds; in a "join" both do it to each other.
   */
  Str touch{};
  /** The one who responds walks up while the response plays, and stops this far away (as `apart`). */
  Opt<double> comes{};
};

/** For every clip, what it can bring about in a second flexoid; an empty list where it takes nobody else. */
const Named<List<Response>>& RESPONSES();

/** The clips that bring something about in someone else, in the order of the clip list. */
const List<ClipName>& LEADS();

}  // namespace fx::anim
