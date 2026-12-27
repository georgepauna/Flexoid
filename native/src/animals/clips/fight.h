#pragma once
#include "stance.h"

/**
 * What an animal on four legs has for a fight, over what it can do anyway. An attack is three clips, as `EatStart`, `Eat` and `EatEnd`
 * are: `…Ready` goes from standing into the wind-up, `…Hold` stays in it for as long as a game likes, `…Strike` is the blow and
 * what it costs. The three weights are told apart by the wind-up alone: the quick one stands high with the head drawn back, the heavy one
 * sinks between its shoulders, and each big one has a shape no other has.
 */
namespace fx::animals::quadruped_clips {

/** One attack: how it winds up (`k` of the way) and how it lands. `strike` begins wound up, at `t` 0. */
struct AttackDef {
  Str label;
  /** "quick", "heavy", "big" */
  Str weight;
  /** Seconds into the wind-up. */
  double ready = 0.4;
  /** Seconds of the strike and what it costs, and from when it can turn and go again. */
  double length = 1, free = 1;
  /** What lands and with which bone; how far ahead of its place it gets as it does (leg lengths), over how many degrees. */
  Str by, bone;
  double reach = 0, arc = 0;
  /** Which way it goes, degrees to its left (0: ahead); 180 for a kick at whoever is behind it. */
  Opt<double> to;
  Named<double> marks;
  /** It goes over the ground: leg lengths a second, or as fast as the clip of that name (`speedOf`), for so many seconds. */
  Opt<double> speed, travels;
  Str speedOf;
  Fn<void(APose& p, double k, const ClipContext& a)> wind;
  Fn<void(APose& p, double t, const ClipContext& a)> strike;
  /** What goes on while it is held, over the breath and the tremble that all have; `u` is 0 to 1 round a loop of two seconds. */
  Fn<void(APose& p, double u, const ClipContext& a)> held;
};
/** The three clips of an attack, by its name. */
OwnClips attack(const Str& name, const AttackDef& d);
/** Every attack there is on four legs, by its name: Bite, Lunge, Leap, Charge, Butt, Jab, Swipe, Stamp, Spit, Kick, Sweep. */
const Named<AttackDef>& ATTACKS();
/** A big one: chest and head down, the hind legs dug in, a forefoot that tears at the ground; then straight on, as fast as it can, and no way to turn. `far`: for so many seconds. */
AttackDef charge(double far = 1.4);
/** What an animal fights with, in place of `Bite` and `Lunge`, which all of the plan have; `by` is what lands of one that has horns ("horn"), if it is something else. */
OwnClips fights(const List<Str>& names, const Str& by = {});
/** All else a fight needs. */
const Clips& FIGHTING();

}  // namespace fx::animals::quadruped_clips
