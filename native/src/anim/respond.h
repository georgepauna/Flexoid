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

/** The other one of an act of two, seen from the one who plays the clip: what they play, where they stand (metres of two of 1.75 m to the left and ahead, and turned so many degrees to the left of the way the one faces), and how many seconds after the one they begin; under 0 they begin first. */
struct Partner { ClipName clip{}; double left = 0, ahead = 0, yaw = 0, after = 0; };
/** Whom a clip is done with, one for each clip the other may play: both halves of an act say it, and it is the same act from either. Empty for a clip that is done alone, whatever others answer to it (`RESPONSES`). */
List<Partner> partners(const ClipName& name);

/** The clips that bring something about in someone else, in the order of the clip list. */
const List<ClipName>& LEADS();

/** What a body does about a blow by the side it comes from: from in front, from behind, and on its right (mirrored: on its left). */
struct StruckBy { ClipName front{}, behind{}, side{}; };
/** By how hard it lands: "light", taken over whatever plays; "heavy", sent off balance; "down"; "dead". */
const Named<StruckBy>& STRUCK();
struct StruckAnswer {
  ClipName clip{};
  /** Whether it is played the other way round. */
  bool mirror = false;
  /** Whether it is laid over what plays (`gesture`), which goes on under it; else it is played, and breaks that off. */
  bool over = false;
  /** "front", "behind", "left" or "right". */
  Str side{};
};
/**
 * The answer to a blow that comes from `from`, degrees to the left of the way the one who is struck faces (0 in front, 90 on
 * the left, 180 behind). Each of them begins with the blow: start it on the blow's `strike`.
 */
StruckAnswer struckFrom(double from, std::string_view how = "light");

}  // namespace fx::anim
